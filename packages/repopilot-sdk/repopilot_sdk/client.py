"""RepoPilot Python SDK client built directly on repopilot-core."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

import httpx

from repopilot_core.indexer import index_repository
from repopilot_core.models import ExtractedSymbol, RepositoryIndex, SymbolKind
from repopilot_sdk.exceptions import (
    RemoteAPIError,
    ReportGenerationError,
    RepositoryNotAnalyzedError,
    RepositoryNotFoundError,
)
from repopilot_sdk.models import (
    AnswerCitation,
    ArchitectureNode,
    ArchitectureSummary,
    DependencyGraph,
    RegisteredRepository,
    RepositoryAnswer,
)

_TOKEN_RE = re.compile(r"[A-Za-z0-9_]+")


class RepoPilotClient:
    """High-level typed SDK for registering, analyzing, and querying repositories.

    Uses ``repopilot-core`` directly for all deterministic parsing and graph
    construction without requiring FastAPI or the React dashboard.
    """

    def __init__(
        self,
        state_dir: str | Path | None = None,
        base_url: str | None = None,
        timeout_seconds: float = 15.0,
    ) -> None:
        self._base_url = base_url.rstrip("/") if base_url else None
        self._timeout_seconds = timeout_seconds
        self._state_dir = Path(state_dir).resolve() if state_dir else None
        self._registry: dict[str, RegisteredRepository] = {}
        self._indices: dict[str, RepositoryIndex] = {}

        if self._state_dir is not None:
            self._load_state()

    def _state_file(self) -> Path | None:
        if self._state_dir is None:
            return None
        return self._state_dir / "state.json"

    def _save_state(self) -> None:
        state_file = self._state_file()
        if state_file is None:
            return
        state_file.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "repositories": {
                repo_id: repo.model_dump(mode="json")
                for repo_id, repo in self._registry.items()
            },
            "indices": {
                repo_id: idx.model_dump(mode="json")
                for repo_id, idx in self._indices.items()
            },
        }
        state_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def _load_state(self) -> None:
        state_file = self._state_file()
        if state_file is None or not state_file.is_file():
            return
        raw = json.loads(state_file.read_text(encoding="utf-8"))
        for repo_id, item in raw.get("repositories", {}).items():
            self._registry[repo_id] = RegisteredRepository(**item)
        for repo_id, item in raw.get("indices", {}).items():
            self._indices[repo_id] = RepositoryIndex(**item)

    def register_repository(
        self,
        path: str | Path,
        *,
        repository_id: str | None = None,
        name: str | None = None,
        default_branch: str = "main",
    ) -> RegisteredRepository:
        """Register a local repository directory for analysis."""
        root = Path(path).resolve()
        if not root.exists() or not root.is_dir():
            raise RepositoryNotFoundError(
                f"Repository path does not exist or is not a directory: '{root}'"
            )

        repo_id = repository_id or f"repo-{uuid.uuid4().hex[:10]}"
        if repo_id in self._registry:
            return self._registry[repo_id]

        record = RegisteredRepository(
            repository_id=repo_id,
            name=name or root.name,
            root_path=str(root),
            default_branch=default_branch,
            registered_at=datetime.now(timezone.utc),
        )
        self._registry[repo_id] = record
        self._save_state()
        return record

    def list_repositories(self) -> list[RegisteredRepository]:
        """Return all registered repositories."""
        return list(self._registry.values())

    def get_repository(self, repository_id: str) -> RegisteredRepository:
        """Return metadata for a registered repository."""
        record = self._registry.get(repository_id)
        if record is None:
            raise RepositoryNotFoundError(
                f"Repository '{repository_id}' is not registered."
            )
        return record

    def analyze(
        self,
        repository_id_or_path: str | Path,
        *,
        excluded_dirs: set[str] | frozenset[str] | None = None,
        excluded_files: set[str] | frozenset[str] | None = None,
    ) -> RepositoryIndex:
        """Run deterministic Tree-sitter and NetworkX analysis via repopilot-core."""
        key = str(repository_id_or_path)
        if key in self._registry:
            record = self._registry[key]
        else:
            candidate = Path(repository_id_or_path).resolve()
            if not candidate.exists() or not candidate.is_dir():
                raise RepositoryNotFoundError(
                    f"Neither a registered repository ID nor a valid directory: '{repository_id_or_path}'"
                )
            existing = next(
                (r for r in self._registry.values() if Path(r.root_path).resolve() == candidate),
                None,
            )
            record = existing or self.register_repository(candidate)

        index = index_repository(
            repository_id=record.repository_id,
            name=record.name,
            root_path=record.root_path,
            excluded_dirs=excluded_dirs,
            excluded_files=excluded_files,
        )
        self._indices[record.repository_id] = index
        self._registry[record.repository_id] = record.model_copy(
            update={
                "analyzed": True,
                "last_analyzed_at": index.indexed_at,
                "total_files": index.total_files,
                "total_symbols": index.total_symbols,
                "total_dependencies": index.total_dependencies,
            }
        )
        self._save_state()
        return index

    def _require_index(self, repository_id: str) -> RepositoryIndex:
        if repository_id not in self._registry:
            raise RepositoryNotFoundError(f"Repository '{repository_id}' is not registered.")
        index = self._indices.get(repository_id)
        if index is None:
            raise RepositoryNotAnalyzedError(
                f"Repository '{repository_id}' has not been analyzed yet. Call analyze('{repository_id}') first."
            )
        return index

    def get_architecture(self, repository_id: str) -> ArchitectureSummary:
        """Return a structured architecture summary for an analyzed repository."""
        index = self._require_index(repository_id)

        dependents: dict[str, int] = {f.file_path: 0 for f in index.files}
        dependencies: dict[str, int] = {f.file_path: 0 for f in index.files}
        for edge in index.edges:
            if edge.source in dependencies:
                dependencies[edge.source] += 1
            if edge.target in dependents:
                dependents[edge.target] += 1

        nodes = [
            ArchitectureNode(
                id=f.file_path,
                label=Path(f.file_path).name,
                file_path=f.file_path,
                language=f.language,
                line_count=f.line_count,
                exports=f.exports,
                imports=f.imports,
                symbol_count=len(f.symbols),
                dependents_count=dependents.get(f.file_path, 0),
                dependencies_count=dependencies.get(f.file_path, 0),
            )
            for f in index.files
        ]

        return ArchitectureSummary(
            repository_id=index.repository_id,
            name=index.name,
            total_files=index.total_files,
            total_symbols=index.total_symbols,
            total_dependencies=index.total_dependencies,
            languages=index.languages,
            nodes=nodes,
            edges=index.edges,
        )

    def get_symbols(
        self,
        repository_id: str,
        *,
        query: str | None = None,
        kind: SymbolKind | None = None,
        file_path: str | None = None,
    ) -> list[ExtractedSymbol]:
        """Return extracted Tree-sitter symbols with optional filtering."""
        index = self._require_index(repository_id)
        q = query.strip().lower() if query else None
        results: list[ExtractedSymbol] = []
        for f in index.files:
            if file_path and f.file_path != file_path:
                continue
            for sym in f.symbols:
                if kind and sym.kind != kind:
                    continue
                if q and q not in sym.name.lower():
                    continue
                results.append(sym)
        return results

    def get_dependency_graph(
        self,
        repository_id: str,
        *,
        include_external: bool = True,
    ) -> DependencyGraph:
        """Return directed dependency edges and adjacency mapping."""
        index = self._require_index(repository_id)
        edges = [
            e for e in index.edges if include_external or e.kind == "internal"
        ]
        adjacency: dict[str, list[str]] = {f.file_path: [] for f in index.files}
        for edge in edges:
            adjacency.setdefault(edge.source, []).append(edge.target)

        return DependencyGraph(
            repository_id=index.repository_id,
            nodes=[f.file_path for f in index.files],
            edges=edges,
            adjacency=adjacency,
        )

    def ask(
        self,
        repository_id: str,
        question: str,
        *,
        model: str | None = None,
    ) -> RepositoryAnswer:
        """Answer a repository question using remote API (if base_url set) or local grounded search."""
        if not question.strip():
            raise ValueError("Question must not be empty.")

        index = self._require_index(repository_id)

        if self._base_url is not None:
            try:
                response = httpx.post(
                    f"{self._base_url}/api/v1/repositories/{repository_id}/ask",
                    json={"question": question, "model": model, "history": []},
                    timeout=self._timeout_seconds,
                )
                response.raise_for_status()
                data = response.json()
            except httpx.HTTPError as exc:
                raise RemoteAPIError(
                    f"Failed to query RepoPilot API at {self._base_url}: {exc}"
                ) from exc

            citations = [
                AnswerCitation(
                    file_path=src["filePath"],
                    start_line=src["startLine"],
                    end_line=src["endLine"],
                    symbol_name=src.get("symbolName"),
                    snippet=src["snippet"],
                )
                for src in data.get("sources", [])
            ]
            return RepositoryAnswer(
                question=question,
                answer=data["answer"],
                citations=citations,
                mode="remote_api",
            )

        # Local deterministic grounded retrieval over Tree-sitter symbols & indexed files
        tokens = {t.lower() for t in _TOKEN_RE.findall(question) if len(t) >= 2}
        root = Path(index.root_path)
        scored: list[tuple[int, AnswerCitation]] = []

        for f in index.files:
            full_path = root / f.file_path
            lines = (
                full_path.read_text(encoding="utf-8", errors="replace").splitlines()
                if full_path.is_file()
                else []
            )
            for sym in f.symbols:
                score = 0
                if sym.name.lower() in tokens:
                    score += 5
                elif any(tok in sym.name.lower() for tok in tokens):
                    score += 3
                if any(tok in f.file_path.lower() for tok in tokens):
                    score += 2
                if score > 0 and lines:
                    start = max(1, sym.start_line)
                    end = min(len(lines), sym.end_line)
                    snippet = "\n".join(lines[start - 1 : end])
                    scored.append(
                        (
                            score,
                            AnswerCitation(
                                file_path=f.file_path,
                                start_line=start,
                                end_line=end,
                                symbol_name=sym.name,
                                snippet=snippet,
                            ),
                        )
                    )

        scored.sort(key=lambda item: item[0], reverse=True)
        top_citations = [c for _, c in scored[:4]]
        if top_citations:
            refs = "; ".join(
                f"{c.file_path}:{c.start_line}-{c.end_line} ({c.symbol_name})"
                for c in top_citations
            )
            answer = f"Matched {len(top_citations)} verified symbol location(s) in '{index.name}': {refs}."
        else:
            answer = (
                f"No indexed symbols matched '{question}' in '{index.name}' "
                f"({index.total_files} files, {index.total_symbols} symbols)."
            )

        return RepositoryAnswer(
            question=question,
            answer=answer,
            citations=top_citations,
            mode="local_deterministic",
        )

    def generate_report(
        self,
        repository_id: str,
        *,
        format: Literal["markdown", "json"] = "markdown",
        output_path: str | Path | None = None,
    ) -> str:
        """Generate a Markdown or JSON analysis report for an analyzed repository."""
        index = self._require_index(repository_id)
        arch = self.get_architecture(repository_id)

        if format == "json":
            rendered = arch.model_dump_json(indent=2)
        elif format == "markdown":
            lang_lines = "\n".join(
                f"- **{lang.language}**: {lang.files} file(s), {lang.lines} line(s) ({lang.percentage}%)"
                for lang in arch.languages
            ) or "- None detected"
            module_lines = "\n".join(
                f"- `{node.file_path}` ({node.language}, {node.line_count} lines, {node.symbol_count} symbols)"
                for node in arch.nodes[:25]
            ) or "- No indexed files"
            rendered = (
                f"# RepoPilot Analysis Report: {index.name}\n\n"
                f"- **Repository ID**: `{index.repository_id}`\n"
                f"- **Root Path**: `{index.root_path}`\n"
                f"- **Indexed Files**: {index.total_files}\n"
                f"- **Extracted Symbols**: {index.total_symbols}\n"
                f"- **Dependency Edges**: {index.total_dependencies}\n\n"
                f"## Languages\n{lang_lines}\n\n"
                f"## Indexed Modules\n{module_lines}\n"
            )
        else:
            raise ReportGenerationError(
                f"Unsupported report format '{format}'. Expected 'markdown' or 'json'."
            )

        if output_path is not None:
            try:
                out = Path(output_path)
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(rendered, encoding="utf-8")
            except OSError as exc:
                raise ReportGenerationError(
                    f"Failed to write report to '{output_path}': {exc}"
                ) from exc

        return rendered
