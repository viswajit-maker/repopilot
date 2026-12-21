"""Repository-aware code chunking using Tree-sitter symbols and file metadata."""

from __future__ import annotations

import re
from pathlib import Path

from pydantic import BaseModel, Field

from repopilot_core.models import IndexedFile, RepositoryIndex

_SECRET_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"(?i)(api[_-]?key|secret|token|password)\s*[:=]\s*['\"][^'\"]+['\"]"), r"\1='[REDACTED]'"),
    (re.compile(r"\bghp_[A-Za-z0-9]{20,}\b"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"\bsk-[A-Za-z0-9]{20,}\b"), "[REDACTED_API_KEY]"),
)


def strip_secrets(text: str) -> str:
    """Redact common credential patterns before chunking or embedding."""
    cleaned = text
    for pattern, replacement in _SECRET_PATTERNS:
        cleaned = pattern.sub(replacement, cleaned)
    return cleaned


class RepositoryChunk(BaseModel):
    """A symbol-aware or line-windowed chunk enriched with repository metadata."""

    chunk_id: str
    repository_id: str
    file_path: str
    language: str
    start_line: int = Field(ge=1)
    end_line: int = Field(ge=1)
    symbol_names: list[str] = Field(default_factory=list)
    symbol_signatures: list[str] = Field(default_factory=list)
    imports: list[str] = Field(default_factory=list)
    exports: list[str] = Field(default_factory=list)
    content: str
    embedding: list[float] | None = None


def _chunk_file_lines(
    repository_id: str,
    indexed_file: IndexedFile,
    lines: list[str],
    max_window_lines: int = 80,
    overlap_lines: int = 10,
) -> list[RepositoryChunk]:
    """Create chunks aligned to Tree-sitter symbols, falling back to line windows."""
    if not lines:
        return []

    chunks: list[RepositoryChunk] = []
    covered_ranges: list[tuple[int, int]] = []

    top_symbols = [s for s in indexed_file.symbols if s.parent_symbol is None]
    for idx, sym in enumerate(top_symbols):
        start = max(1, sym.start_line)
        end = min(len(lines), sym.end_line)
        if start > end:
            continue
        snippet = "\n".join(lines[start - 1 : end])
        nested_names = [
            s.name
            for s in indexed_file.symbols
            if s.parent_symbol == sym.name and s.start_line >= start and s.end_line <= end
        ]
        symbol_names = [sym.name, *nested_names]
        chunks.append(
            RepositoryChunk(
                chunk_id=f"{repository_id}:{indexed_file.file_path}:sym:{idx}:{start}-{end}",
                repository_id=repository_id,
                file_path=indexed_file.file_path,
                language=indexed_file.language,
                start_line=start,
                end_line=end,
                symbol_names=symbol_names,
                symbol_signatures=[sym.signature] if sym.signature else [],
                imports=indexed_file.imports,
                exports=indexed_file.exports,
                content=snippet,
            )
        )
        covered_ranges.append((start, end))

    # If no symbols were extracted (e.g. Markdown, JSON, config, or script without top-level defs),
    # fall back to overlapping line windows.
    if not chunks:
        step = max(1, max_window_lines - overlap_lines)
        for win_idx, start_idx in enumerate(range(0, len(lines), step)):
            end_idx = min(len(lines), start_idx + max_window_lines)
            start_line = start_idx + 1
            end_line = end_idx
            snippet = "\n".join(lines[start_idx:end_idx])
            chunks.append(
                RepositoryChunk(
                    chunk_id=f"{repository_id}:{indexed_file.file_path}:win:{win_idx}:{start_line}-{end_line}",
                    repository_id=repository_id,
                    file_path=indexed_file.file_path,
                    language=indexed_file.language,
                    start_line=start_line,
                    end_line=end_line,
                    symbol_names=[],
                    symbol_signatures=[],
                    imports=indexed_file.imports,
                    exports=indexed_file.exports,
                    content=snippet,
                )
            )
            if end_idx >= len(lines):
                break

    return chunks


def chunk_repository(
    index: RepositoryIndex,
    strip_secrets_flag: bool = True,
    max_window_lines: int = 80,
) -> list[RepositoryChunk]:
    """Chunk all indexed files in a repository using Tree-sitter symbols and metadata."""
    root = Path(index.root_path)
    all_chunks: list[RepositoryChunk] = []

    for indexed_file in index.files:
        full_path = root / indexed_file.file_path
        if not full_path.is_file():
            continue
        raw_text = full_path.read_text(encoding="utf-8", errors="replace")
        if strip_secrets_flag:
            raw_text = strip_secrets(raw_text)
        lines = raw_text.splitlines()
        all_chunks.extend(
            _chunk_file_lines(
                repository_id=index.repository_id,
                indexed_file=indexed_file,
                lines=lines,
                max_window_lines=max_window_lines,
            )
        )
    return all_chunks
