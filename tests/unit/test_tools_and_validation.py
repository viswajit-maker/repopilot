"""Unit tests for ReadOnlyToolRegistry and strict citation validation."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.services.ai.exceptions import ToolExecutionError
from app.services.ai.tools import ReadOnlyToolRegistry
from app.services.ai.validation import validate_citations
from repopilot_core.indexer import index_repository


def test_read_only_tool_registry_enforces_allowlist_and_bounds(tmp_path: Path) -> None:
    (tmp_path / "service.py").write_text(
        "def process_item(x: int) -> int:\n    return x + 1\n",
        encoding="utf-8",
    )
    index = index_repository("repo-1", "demo", tmp_path)
    registry = ReadOnlyToolRegistry(index)

    res = registry.execute("get_symbol_definition", {"symbol_name": "process_item"})
    assert len(res["matches"]) == 1
    assert res["matches"][0]["file_path"] == "service.py"

    with pytest.raises(ToolExecutionError):
        registry.execute("run_shell_command", {"cmd": "ls"})

    with pytest.raises(ToolExecutionError):
        registry.execute("read_file_lines", {"file_path": "service.py"}, allowed_names={"search_symbols"})

    with pytest.raises(ToolExecutionError):
        registry.execute("read_file_lines", {"file_path": "../../etc/passwd"})


def test_validate_citations_rejects_fabricated_paths_lines_and_symbols(tmp_path: Path) -> None:
    (tmp_path / "math_ops.py").write_text(
        "def add(a: int, b: int) -> int:\n    return a + b\n",
        encoding="utf-8",
    )
    index = index_repository("repo-1", "demo", tmp_path)

    raw_citations = [
        # Valid citation
        {
            "filePath": "math_ops.py",
            "startLine": 1,
            "endLine": 2,
            "symbolName": "add",
            "relevanceNote": "Defines add",
        },
        # Fabricated file path
        {
            "filePath": "nonexistent.py",
            "startLine": 1,
            "endLine": 2,
            "relevanceNote": "Fake file",
        },
        # Out-of-bounds line range
        {
            "filePath": "math_ops.py",
            "startLine": 1,
            "endLine": 99,
            "relevanceNote": "Out of range",
        },
        # Fabricated symbol name
        {
            "filePath": "math_ops.py",
            "startLine": 1,
            "endLine": 2,
            "symbolName": "subtract",
            "relevanceNote": "Wrong symbol",
        },
    ]

    result = validate_citations(raw_citations, index)
    assert len(result.valid_citations) == 1
    assert result.rejected_count == 3
    assert result.valid_citations[0].file_path == "math_ops.py"
    assert "def add(a: int, b: int) -> int:" in result.valid_citations[0].snippet
