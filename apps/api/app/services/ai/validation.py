"""Strict validator for file paths, line ranges, and Tree-sitter symbol citations."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.ai import SourceCitation
from repopilot_core.models import IndexedFile, RepositoryIndex


class CitationValidationResult(BaseModel):
    """Outcome of validating model-proposed citations against indexed repository data."""

    valid_citations: list[SourceCitation] = Field(default_factory=list)
    rejected_count: int = 0
    rejection_reasons: list[str] = Field(default_factory=list)


def _read_verified_snippet(
    root: Path,
    file_path: str,
    start_line: int,
    end_line: int,
) -> str | None:
    target = (root / file_path).resolve()
    if not target.is_relative_to(root) or not target.is_file():
        return None
    lines = target.read_text(encoding="utf-8", errors="replace").splitlines()
    if start_line < 1 or end_line < start_line or end_line > len(lines):
        return None
    return "\n".join(lines[start_line - 1 : end_line])


def validate_citations(
    raw_citations: list[dict[str, Any]],
    index: RepositoryIndex,
) -> CitationValidationResult:
    """Validate every citation against indexed files, line bounds, and extracted symbols.

    Any fabricated file path, out-of-range line number, or nonexistent symbol is rejected.
    Snippets are loaded directly from the verified file on disk.
    """
    files_by_path: dict[str, IndexedFile] = {f.file_path: f for f in index.files}
    root = Path(index.root_path).resolve()

    valid: list[SourceCitation] = []
    reasons: list[str] = []
    seen_keys: set[tuple[str, int, int, str | None]] = set()

    for idx, item in enumerate(raw_citations):
        if not isinstance(item, dict):
            reasons.append(f"Citation #{idx} is not an object")
            continue

        file_path = item.get("filePath") or item.get("file_path")
        if not isinstance(file_path, str) or file_path not in files_by_path:
            reasons.append(f"Unindexed file path: {file_path!r}")
            continue

        indexed_file = files_by_path[file_path]
        start_line = item.get("startLine") or item.get("start_line")
        end_line = item.get("endLine") or item.get("end_line")
        if not isinstance(start_line, int) or not isinstance(end_line, int):
            reasons.append(f"Non-integer line range for {file_path}")
            continue

        if indexed_file.line_count <= 0 or start_line < 1 or end_line < start_line or end_line > indexed_file.line_count:
            reasons.append(
                f"Out-of-bounds line range {start_line}-{end_line} for {file_path} (lines={indexed_file.line_count})"
            )
            continue

        symbol_name = item.get("symbolName") or item.get("symbol_name")
        if symbol_name is not None:
            if not isinstance(symbol_name, str) or not symbol_name.strip():
                reasons.append(f"Invalid symbolName for {file_path}")
                continue
            symbol_name = symbol_name.strip()
            matching_symbol = next(
                (
                    s
                    for s in indexed_file.symbols
                    if s.name == symbol_name
                    and not (end_line < s.start_line or start_line > s.end_line)
                ),
                None,
            )
            if matching_symbol is None:
                reasons.append(
                    f"Symbol '{symbol_name}' not found at {file_path}:{start_line}-{end_line}"
                )
                continue

        snippet = _read_verified_snippet(root, file_path, start_line, end_line)
        if snippet is None:
            reasons.append(f"Unable to verify source lines on disk for {file_path}:{start_line}-{end_line}")
            continue

        dedup_key = (file_path, start_line, end_line, symbol_name)
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        relevance_note = item.get("relevanceNote") or item.get("relevance_note") or "Verified repository reference."
        if not isinstance(relevance_note, str) or not relevance_note.strip():
            relevance_note = "Verified repository reference."

        valid.append(
            SourceCitation(
                id=f"src-{len(valid) + 1}",
                filePath=file_path,
                startLine=start_line,
                endLine=end_line,
                symbolName=symbol_name,
                snippet=snippet,
                relevanceNote=relevance_note.strip(),
                origin="backend",
            )
        )

    return CitationValidationResult(
        valid_citations=valid,
        rejected_count=len(reasons),
        rejection_reasons=reasons,
    )
