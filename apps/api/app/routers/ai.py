"""AI subsystem endpoints backed by the controlled AgentOrchestrator."""

from __future__ import annotations

import json

from fastapi import APIRouter, HTTPException, Request

from app.database.models import CodeChunkRecord
from app.database.session import load_repository_index
from app.schemas.ai import (
    AskRequest,
    AskResponse,
    ContributionRequest,
    ContributionResponse,
    DocumentationRequest,
    DocumentationResponse,
    IssueAnalysisRequest,
    IssueAnalysisResponse,
    NavigateRequest,
    NavigateResponse,
)
from app.services.ai.agents import AGENT_HANDLERS
from app.services.ai.chunking import RepositoryChunk, chunk_repository
from repopilot_core.models import RepositoryIndex

router = APIRouter(prefix="/api/v1/repositories", tags=["ai"])


def _load_index_and_chunks(
    request: Request, repository_id: str
) -> tuple[RepositoryIndex, list[RepositoryChunk]]:
    with request.app.state.session_factory() as session:
        repo_index = load_repository_index(session, repository_id)
        if repo_index is None:
            raise HTTPException(
                status_code=404,
                detail=f"Repository '{repository_id}' is not registered or not yet indexed.",
            )

        chunk_rows = (
            session.query(CodeChunkRecord)
            .filter(CodeChunkRecord.repository_id == repository_id)
            .all()
        )
        if chunk_rows:
            files_by_path = {f.file_path: f for f in repo_index.files}
            chunks = [
                RepositoryChunk(
                    chunk_id=row.id,
                    repository_id=row.repository_id,
                    file_path=row.file_path,
                    language=row.language,
                    start_line=row.start_line,
                    end_line=row.end_line,
                    symbol_names=json.loads(row.symbol_names_json),
                    imports=json.loads(row.imports_json),
                    exports=files_by_path[row.file_path].exports
                    if row.file_path in files_by_path
                    else [],
                    content=row.content,
                    embedding=json.loads(row.embedding_json) if row.embedding_json else None,
                )
                for row in chunk_rows
            ]
        else:
            chunks = chunk_repository(repo_index)

        return repo_index, chunks


@router.post("/{repository_id}/ask", response_model=AskResponse)
async def ask_repository(
    repository_id: str,
    payload: AskRequest,
    request: Request,
) -> AskResponse:
    """Query the Codebase Assistant or Repository Analyst for a repository."""
    repo_index, chunks = _load_index_and_chunks(request, repository_id)
    role = payload.role if payload.role in {"codebase_assistant", "repository_analyst"} else "codebase_assistant"
    handler = AGENT_HANDLERS[role]
    result = await request.app.state.ai_orchestrator.run(
        handler=handler,
        payload=payload,
        query_text=payload.question,
        index=repo_index,
        chunks=chunks,
        chat_model=payload.model,
        embed_model=payload.embed_model,
    )
    assert isinstance(result, AskResponse)
    return result


@router.post("/{repository_id}/navigate", response_model=NavigateResponse)
async def navigate_repository(
    repository_id: str,
    payload: NavigateRequest,
    request: Request,
) -> NavigateResponse:
    """Run the Code Navigator agent to locate entry points and symbols."""
    repo_index, chunks = _load_index_and_chunks(request, repository_id)
    handler = AGENT_HANDLERS["code_navigator"]
    result = await request.app.state.ai_orchestrator.run(
        handler=handler,
        payload=payload,
        query_text=payload.query,
        index=repo_index,
        chunks=chunks,
        chat_model=payload.model,
    )
    assert isinstance(result, NavigateResponse)
    return result


@router.post("/{repository_id}/analyze-issue", response_model=IssueAnalysisResponse)
async def analyze_issue(
    repository_id: str,
    payload: IssueAnalysisRequest,
    request: Request,
) -> IssueAnalysisResponse:
    """Run the Issue Analyst agent to map an issue to indexed repository code."""
    repo_index, chunks = _load_index_and_chunks(request, repository_id)
    handler = AGENT_HANDLERS["issue_analyst"]
    query = f"{payload.issue_title} {payload.issue_description}".strip()
    result = await request.app.state.ai_orchestrator.run(
        handler=handler,
        payload=payload,
        query_text=query,
        index=repo_index,
        chunks=chunks,
        chat_model=payload.model,
    )
    assert isinstance(result, IssueAnalysisResponse)
    return result


@router.post("/{repository_id}/contributions", response_model=ContributionResponse)
async def advise_contributions(
    repository_id: str,
    payload: ContributionRequest,
    request: Request,
) -> ContributionResponse:
    """Run the Contribution Advisor agent for grounded task and test suggestions."""
    repo_index, chunks = _load_index_and_chunks(request, repository_id)
    handler = AGENT_HANDLERS["contribution_advisor"]
    query = payload.focus_area or "entry points tests documentation"
    result = await request.app.state.ai_orchestrator.run(
        handler=handler,
        payload=payload,
        query_text=query,
        index=repo_index,
        chunks=chunks,
        chat_model=payload.model,
    )
    assert isinstance(result, ContributionResponse)
    return result


@router.post("/{repository_id}/documentation", response_model=DocumentationResponse)
async def generate_documentation(
    repository_id: str,
    payload: DocumentationRequest,
    request: Request,
) -> DocumentationResponse:
    """Run the Documentation Agent to draft grounded repository documentation."""
    repo_index, chunks = _load_index_and_chunks(request, repository_id)
    handler = AGENT_HANDLERS["documentation_agent"]
    result = await request.app.state.ai_orchestrator.run(
        handler=handler,
        payload=payload,
        query_text=f"{payload.section} architecture setup overview",
        index=repo_index,
        chunks=chunks,
        chat_model=payload.model,
    )
    assert isinstance(result, DocumentationResponse)
    return result
