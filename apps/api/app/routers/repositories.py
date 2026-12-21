"""Repository registration, deterministic indexing, jobs, activity, symbols, and graph endpoints."""

from __future__ import annotations

import json
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request

from app.database.models import (
    ActivityEventRecord,
    AnalysisJobRecord,
    CodeChunkRecord,
    RepositoryRecord,
)
from app.database.session import load_repository_index, save_repository_index
from app.schemas.repository import (
    ActivityEventResponse,
    AnalysisJobResponse,
    GraphSymbolSummary,
    RepositoryCreateRequest,
    RepositoryGraphEdge,
    RepositoryGraphNode,
    RepositoryGraphResponse,
    RepositoryResponse,
    SymbolListResponse,
)
from app.services.ai.chunking import chunk_repository
from repopilot_core.indexer import index_repository
from repopilot_core.models import LanguageStat

router = APIRouter(prefix="/api/v1/repositories", tags=["repositories"])
workspace_router = APIRouter(prefix="/api/v1", tags=["workspace"])


def _to_repo_response(record: RepositoryRecord) -> RepositoryResponse:
    languages = [LanguageStat(**item) for item in json.loads(record.languages_json)]
    primary_language = languages[0].language if languages else "Unknown"
    return RepositoryResponse(
        id=record.id,
        name=record.name,
        local_path=record.local_path,
        description=record.description,
        default_branch=record.default_branch,
        primary_language=primary_language,
        status=record.status,
        last_indexed_at=record.last_indexed_at,
        added_at=record.created_at,
        indexed_files=record.indexed_files_count,
        extracted_symbols=record.extracted_symbols_count,
        detected_dependencies=record.detected_dependencies_count,
        languages=languages,
    )


def _record_activity(
    session,
    repository_id: str,
    repository_name: str,
    kind: str,
    summary: str,
) -> None:
    session.add(
        ActivityEventRecord(
            id=f"act-{uuid.uuid4().hex[:10]}",
            repository_id=repository_id,
            repository_name=repository_name,
            kind=kind,
            summary=summary,
        )
    )


async def _execute_indexing_for_repo(app_state, repository_id: str, job_id: str | None = None) -> RepositoryResponse:
    started = time.perf_counter()
    with app_state.session_factory() as session:
        record = session.get(RepositoryRecord, repository_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Repository '{repository_id}' not found")
        if job_id:
            job = session.get(AnalysisJobRecord, job_id)
            if job is not None:
                job.status = "running"
                session.commit()

        try:
            repo_index = index_repository(
                repository_id=record.id,
                name=record.name,
                root_path=record.local_path,
            )
            updated = save_repository_index(
                session=session,
                index=repo_index,
                description=record.description,
                default_branch=record.default_branch,
            )

            chunks = chunk_repository(repo_index)
            settings = app_state.settings
            if settings.enable_ai:
                await app_state.ai_retriever.attach_embeddings(
                    chunks, embed_model=settings.ollama_embed_model
                )

            for chunk in chunks:
                session.add(
                    CodeChunkRecord(
                        id=chunk.chunk_id,
                        repository_id=chunk.repository_id,
                        file_path=chunk.file_path,
                        language=chunk.language,
                        start_line=chunk.start_line,
                        end_line=chunk.end_line,
                        symbol_names_json=json.dumps(chunk.symbol_names),
                        imports_json=json.dumps(chunk.imports),
                        content=chunk.content,
                        embedding_json=json.dumps(chunk.embedding) if chunk.embedding is not None else None,
                        embedding_model=settings.ollama_embed_model if chunk.embedding is not None else None,
                    )
                )

            _record_activity(
                session,
                repository_id=record.id,
                repository_name=record.name,
                kind="index",
                summary=(
                    f"Indexed {repo_index.total_files} files, "
                    f"{repo_index.total_symbols} symbols, and "
                    f"{repo_index.total_dependencies} dependencies."
                ),
            )

            if job_id:
                job = session.get(AnalysisJobRecord, job_id)
                if job is not None:
                    job.status = "completed"
                    job.duration_sec = round(time.perf_counter() - started, 2)

            session.commit()
            session.refresh(updated)
            return _to_repo_response(updated)
        except Exception as exc:
            if job_id:
                job = session.get(AnalysisJobRecord, job_id)
                if job is not None:
                    job.status = "failed"
                    job.error_message = str(exc)
                    job.duration_sec = round(time.perf_counter() - started, 2)
                    session.commit()
            if isinstance(exc, FileNotFoundError):
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            raise


@router.get("", response_model=list[RepositoryResponse])
def list_repositories(request: Request) -> list[RepositoryResponse]:
    """List all registered repositories ordered by creation date descending."""
    with request.app.state.session_factory() as session:
        rows = (
            session.query(RepositoryRecord)
            .order_by(RepositoryRecord.created_at.desc())
            .all()
        )
        return [_to_repo_response(row) for row in rows]


@router.post("", response_model=RepositoryResponse)
def register_repository(payload: RepositoryCreateRequest, request: Request) -> RepositoryResponse:
    """Register a local repository path for deterministic indexing."""
    root = Path(payload.local_path).resolve()
    if not root.exists() or not root.is_dir():
        raise HTTPException(status_code=400, detail=f"Invalid local repository path: {payload.local_path}")

    repo_id = payload.id or f"repo-{uuid.uuid4().hex[:10]}"
    repo_name = payload.name or root.name

    with request.app.state.session_factory() as session:
        existing = session.get(RepositoryRecord, repo_id)
        if existing is not None:
            return _to_repo_response(existing)

        record = RepositoryRecord(
            id=repo_id,
            name=repo_name,
            local_path=str(root),
            description=payload.description,
            default_branch=payload.default_branch,
            status="pending_verification",
        )
        session.add(record)
        _record_activity(
            session,
            repository_id=repo_id,
            repository_name=repo_name,
            kind="register",
            summary=f"Registered local repository at {root}.",
        )
        session.commit()
        session.refresh(record)
        return _to_repo_response(record)


@router.delete("/{repository_id}")
def delete_repository(repository_id: str, request: Request) -> dict[str, str]:
    """Remove a registered repository and its indexed metadata from SQLite."""
    with request.app.state.session_factory() as session:
        record = session.get(RepositoryRecord, repository_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Repository '{repository_id}' not found")
        session.delete(record)
        session.commit()
        return {"status": "deleted", "id": repository_id}


@router.post("/{repository_id}/index", response_model=RepositoryResponse)
async def index_registered_repository(repository_id: str, request: Request) -> RepositoryResponse:
    """Run deterministic Tree-sitter indexing synchronously and record a completed job."""
    job_id = f"job-{uuid.uuid4().hex[:10]}"
    with request.app.state.session_factory() as session:
        record = session.get(RepositoryRecord, repository_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Repository '{repository_id}' not found")
        session.add(
            AnalysisJobRecord(
                id=job_id,
                repository_id=record.id,
                repository_name=record.name,
                task="Full AST index",
                status="queued",
                started_at=datetime.now(timezone.utc),
            )
        )
        session.commit()
    return await _execute_indexing_for_repo(request.app.state, repository_id, job_id=job_id)


@router.post("/{repository_id}/jobs", response_model=AnalysisJobResponse)
async def enqueue_indexing_job(
    repository_id: str,
    background_tasks: BackgroundTasks,
    request: Request,
) -> AnalysisJobResponse:
    """Enqueue an asynchronous repository indexing job for progress polling."""
    job_id = f"job-{uuid.uuid4().hex[:10]}"
    with request.app.state.session_factory() as session:
        record = session.get(RepositoryRecord, repository_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Repository '{repository_id}' not found")
        job = AnalysisJobRecord(
            id=job_id,
            repository_id=record.id,
            repository_name=record.name,
            task="Full AST index",
            status="queued",
            started_at=datetime.now(timezone.utc),
        )
        record.status = "indexing"
        session.add(job)
        session.commit()
        session.refresh(job)
        background_tasks.add_task(_execute_indexing_for_repo, request.app.state, repository_id, job_id)
        return AnalysisJobResponse(
            id=job.id,
            repository_id=job.repository_id,
            repository_name=job.repository_name,
            task=job.task,
            status="queued",
            duration_sec=job.duration_sec,
            started_at=job.started_at,
            error_message=job.error_message,
        )


@router.get("/{repository_id}", response_model=RepositoryResponse)
def get_repository(repository_id: str, request: Request) -> RepositoryResponse:
    """Get metadata and indexing status for a registered repository."""
    with request.app.state.session_factory() as session:
        record = session.get(RepositoryRecord, repository_id)
        if record is None:
            raise HTTPException(status_code=404, detail=f"Repository '{repository_id}' not found")
        return _to_repo_response(record)


@router.get("/{repository_id}/symbols", response_model=SymbolListResponse)
def get_repository_symbols(repository_id: str, request: Request) -> SymbolListResponse:
    """Return all Tree-sitter extracted symbols for an indexed repository."""
    with request.app.state.session_factory() as session:
        repo_index = load_repository_index(session, repository_id)
        if repo_index is None:
            raise HTTPException(
                status_code=404,
                detail=f"Repository '{repository_id}' is not registered or not yet indexed",
            )
        symbols = [sym for f in repo_index.files for sym in f.symbols]
        return SymbolListResponse(repository_id=repository_id, symbols=symbols)


@router.get("/{repository_id}/graph", response_model=RepositoryGraphResponse)
def get_repository_graph(repository_id: str, request: Request) -> RepositoryGraphResponse:
    """Return the deterministic file dependency graph with symbols and layout positions."""
    with request.app.state.session_factory() as session:
        repo_index = load_repository_index(session, repository_id)
        if repo_index is None:
            raise HTTPException(
                status_code=404,
                detail=f"Repository '{repository_id}' is not registered or not yet indexed",
            )

        incoming_counts: dict[str, int] = {f.file_path: 0 for f in repo_index.files}
        outgoing_counts: dict[str, int] = {f.file_path: 0 for f in repo_index.files}
        for edge in repo_index.edges:
            if edge.source in outgoing_counts:
                outgoing_counts[edge.source] += 1
            if edge.target in incoming_counts:
                incoming_counts[edge.target] += 1

        layer_buckets: dict[int, int] = {0: 0, 1: 0, 2: 0}
        nodes: list[RepositoryGraphNode] = []
        for f in repo_index.files:
            inc = incoming_counts.get(f.file_path, 0)
            out = outgoing_counts.get(f.file_path, 0)
            lower = f.file_path.lower()
            if inc == 0 and out > 0 or Path(f.file_path).name in {"main.py", "App.tsx", "main.tsx", "index.ts"}:
                layer = 0
                kind = "entry"
            elif any(seg in lower for seg in ("/services/", "/routers/", "orchestrator", "agent", "client.py")):
                layer = 1
                kind = "service"
            elif inc > 0 and out == 0 or any(seg in lower for seg in ("/types", "/models", "/schemas", "/ui/", "/lib/")):
                layer = 2
                kind = "package"
            else:
                layer = 1
                kind = "module"

            col_idx = layer_buckets[layer]
            layer_buckets[layer] += 1
            # Wrap within each layer into sub-columns of 6 to avoid tall linear stacks
            sub_col = col_idx // 6
            row_idx = col_idx % 6
            pos_x = float(layer * 640 + sub_col * 290)
            pos_y = float(row_idx * 155)

            nodes.append(
                RepositoryGraphNode(
                    id=f.file_path,
                    label=Path(f.file_path).name,
                    file_path=f.file_path,
                    kind=kind,  # type: ignore[arg-type]
                    language=f.language,
                    layer=layer,
                    line_count=f.line_count,
                    exports=f.exports,
                    imports=f.imports,
                    symbols=[
                        GraphSymbolSummary(
                            name=s.name,
                            kind=s.kind,
                            signature=s.signature,
                            line=s.start_line,
                        )
                        for s in f.symbols
                    ],
                    symbol_count=len(f.symbols),
                    position={"x": pos_x, "y": pos_y},
                )
            )

        edges = [
            RepositoryGraphEdge(
                id=f"edge-{idx}-{edge.source}->{edge.target}",
                source=edge.source,
                target=edge.target,
                kind="internal" if edge.kind == "internal" else "external",
                label=edge.imported_symbol,
            )
            for idx, edge in enumerate(repo_index.edges)
            if edge.kind == "internal"
        ]

        return RepositoryGraphResponse(
            repository_id=repo_index.repository_id,
            last_analyzed_at=repo_index.indexed_at,
            nodes=nodes,
            edges=edges,
        )


@workspace_router.get("/jobs", response_model=list[AnalysisJobResponse])
def list_analysis_jobs(
    request: Request,
    repository_id: str | None = Query(default=None),
) -> list[AnalysisJobResponse]:
    """List analysis jobs, optionally filtered by repository_id."""
    with request.app.state.session_factory() as session:
        query = session.query(AnalysisJobRecord).order_by(AnalysisJobRecord.started_at.desc())
        if repository_id:
            query = query.filter(AnalysisJobRecord.repository_id == repository_id)
        rows = query.limit(50).all()
        return [
            AnalysisJobResponse(
                id=r.id,
                repository_id=r.repository_id,
                repository_name=r.repository_name,
                task=r.task,
                status=r.status,  # type: ignore[arg-type]
                duration_sec=r.duration_sec,
                started_at=r.started_at,
                error_message=r.error_message,
            )
            for r in rows
        ]


@workspace_router.get("/activity", response_model=list[ActivityEventResponse])
def list_activity_events(
    request: Request,
    repository_id: str | None = Query(default=None),
) -> list[ActivityEventResponse]:
    """List recent workspace activity events."""
    with request.app.state.session_factory() as session:
        query = session.query(ActivityEventRecord).order_by(ActivityEventRecord.timestamp.desc())
        if repository_id:
            query = query.filter(ActivityEventRecord.repository_id == repository_id)
        rows = query.limit(40).all()
        return [
            ActivityEventResponse(
                id=r.id,
                repository_id=r.repository_id,
                repository_name=r.repository_name,
                kind=r.kind,
                summary=r.summary,
                timestamp=r.timestamp,
            )
            for r in rows
        ]
