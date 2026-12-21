"""Explicitly registered, read-only repository tools for AI agents."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field

from app.services.ai.exceptions import ToolExecutionError
from repopilot_core.models import IndexedFile, RepositoryIndex


class ToolDefinition(BaseModel):
    """Metadata describing a registered read-only tool."""

    name: str
    description: str
    parameters_schema: dict[str, Any] = Field(default_factory=dict)


class ReadOnlyToolRegistry:
    """Registry of strictly read-only repository inspection tools.

    Never executes repository scripts, shell commands, or file writes.
    """

    def __init__(self, index: RepositoryIndex) -> None:
        self._index = index
        self._files_by_path: dict[str, IndexedFile] = {
            f.file_path: f for f in index.files
        }
        self._root = Path(index.root_path).resolve()
        self._handlers: dict[str, Callable[..., dict[str, Any]]] = {
            "list_indexed_files": self._list_indexed_files,
            "get_file_metadata": self._get_file_metadata,
            "read_file_lines": self._read_file_lines,
            "search_symbols": self._search_symbols,
            "get_symbol_definition": self._get_symbol_definition,
            "get_dependency_neighbors": self._get_dependency_neighbors,
        }
        self._definitions: dict[str, ToolDefinition] = {
            "list_indexed_files": ToolDefinition(
                name="list_indexed_files",
                description="List indexed repository files with language and line counts.",
                parameters_schema={"language": "optional string", "prefix": "optional string"},
            ),
            "get_file_metadata": ToolDefinition(
                name="get_file_metadata",
                description="Get imports, exports, and Tree-sitter symbols for an indexed file.",
                parameters_schema={"file_path": "required string"},
            ),
            "read_file_lines": ToolDefinition(
                name="read_file_lines",
                description="Read a bounded line range from an indexed repository file.",
                parameters_schema={
                    "file_path": "required string",
                    "start_line": "int >= 1",
                    "end_line": "int >= start_line",
                },
            ),
            "search_symbols": ToolDefinition(
                name="search_symbols",
                description="Search extracted Tree-sitter symbols by name substring or kind.",
                parameters_schema={"query": "required string", "kind": "optional string"},
            ),
            "get_symbol_definition": ToolDefinition(
                name="get_symbol_definition",
                description="Locate exact file path and line range for a symbol name.",
                parameters_schema={"symbol_name": "required string"},
            ),
            "get_dependency_neighbors": ToolDefinition(
                name="get_dependency_neighbors",
                description="Get incoming and outgoing dependency edges for an indexed file.",
                parameters_schema={"file_path": "required string"},
            ),
        }

    def list_tools(self, allowed_names: set[str] | None = None) -> list[ToolDefinition]:
        """Return tool definitions, optionally filtered to an agent's allowlist."""
        if allowed_names is None:
            return list(self._definitions.values())
        return [
            defn for name, defn in self._definitions.items() if name in allowed_names
        ]

    def execute(
        self,
        tool_name: str,
        arguments: dict[str, Any] | None = None,
        allowed_names: set[str] | None = None,
    ) -> dict[str, Any]:
        """Execute a registered read-only tool if permitted."""
        if tool_name not in self._handlers:
            raise ToolExecutionError(f"Unregistered tool requested: '{tool_name}'")
        if allowed_names is not None and tool_name not in allowed_names:
            raise ToolExecutionError(
                f"Tool '{tool_name}' is not permitted for this agent role"
            )
        kwargs = arguments or {}
        try:
            return self._handlers[tool_name](**kwargs)
        except TypeError as exc:
            raise ToolExecutionError(
                f"Invalid arguments for tool '{tool_name}': {exc}"
            ) from exc

    def _require_indexed_file(self, file_path: str) -> IndexedFile:
        indexed = self._files_by_path.get(file_path)
        if indexed is None:
            raise ToolExecutionError(f"File is not in repository index: '{file_path}'")
        return indexed

    def _list_indexed_files(
        self,
        language: str | None = None,
        prefix: str | None = None,
        limit: int = 50,
    ) -> dict[str, Any]:
        matches = []
        for f in self._index.files:
            if language and f.language.lower() != language.lower():
                continue
            if prefix and not f.file_path.startswith(prefix):
                continue
            matches.append(
                {
                    "file_path": f.file_path,
                    "language": f.language,
                    "line_count": f.line_count,
                    "symbol_count": len(f.symbols),
                }
            )
            if len(matches) >= limit:
                break
        return {"files": matches, "total_indexed": self._index.total_files}

    def _get_file_metadata(self, file_path: str) -> dict[str, Any]:
        f = self._require_indexed_file(file_path)
        return {
            "file_path": f.file_path,
            "language": f.language,
            "line_count": f.line_count,
            "imports": f.imports,
            "exports": f.exports,
            "symbols": [s.model_dump() for s in f.symbols],
        }

    def _read_file_lines(
        self,
        file_path: str,
        start_line: int = 1,
        end_line: int = 60,
    ) -> dict[str, Any]:
        indexed = self._require_indexed_file(file_path)
        if start_line < 1 or end_line < start_line:
            raise ToolExecutionError(
                f"Invalid line range {start_line}-{end_line} for '{file_path}'"
            )

        target = (self._root / file_path).resolve()
        if not target.is_relative_to(self._root) or not target.is_file():
            raise ToolExecutionError(f"Cannot safely read indexed file '{file_path}'")

        lines = target.read_text(encoding="utf-8", errors="replace").splitlines()
        if not lines:
            return {"file_path": file_path, "start_line": 1, "end_line": 1, "content": ""}

        clamped_start = min(start_line, len(lines))
        clamped_end = min(end_line, len(lines), clamped_start + 120)
        excerpt = "\n".join(lines[clamped_start - 1 : clamped_end])
        return {
            "file_path": indexed.file_path,
            "start_line": clamped_start,
            "end_line": clamped_end,
            "total_lines": len(lines),
            "content": excerpt,
        }

    def _search_symbols(
        self,
        query: str,
        kind: str | None = None,
        limit: int = 25,
    ) -> dict[str, Any]:
        q = query.strip().lower()
        results = []
        for f in self._index.files:
            for sym in f.symbols:
                if kind and sym.kind != kind:
                    continue
                if q and q not in sym.name.lower():
                    continue
                results.append(sym.model_dump())
                if len(results) >= limit:
                    return {"symbols": results}
        return {"symbols": results}

    def _get_symbol_definition(self, symbol_name: str) -> dict[str, Any]:
        target = symbol_name.strip()
        matches = [
            sym.model_dump()
            for f in self._index.files
            for sym in f.symbols
            if sym.name == target
        ]
        return {"symbol_name": target, "matches": matches}

    def _get_dependency_neighbors(self, file_path: str) -> dict[str, Any]:
        self._require_indexed_file(file_path)
        outgoing = [e.model_dump() for e in self._index.edges if e.source == file_path]
        incoming = [e.model_dump() for e in self._index.edges if e.target == file_path]
        return {"file_path": file_path, "outgoing": outgoing, "incoming": incoming}
