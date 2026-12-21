"""Unit tests for deterministic Tree-sitter parsing and repository indexing."""

from __future__ import annotations

from pathlib import Path

from repopilot_core.indexer import index_repository
from repopilot_core.parser import parse_source_file


def test_parse_python_symbols_and_imports() -> None:
    code = (
        "import os\n"
        "from typing import Any\n\n"
        "class Calculator:\n"
        "    def add(self, a: int, b: int) -> int:\n"
        "        return a + b\n\n"
        "def helper(x: Any) -> str:\n"
        "    return str(x)\n"
    )
    indexed = parse_source_file("src/calc.py", code)
    assert indexed.language == "Python"
    assert indexed.line_count == 9
    assert "os" in indexed.imports
    assert "typing" in indexed.imports
    names = {s.name: s for s in indexed.symbols}
    assert names["Calculator"].kind == "class"
    assert names["add"].kind == "method"
    assert names["add"].parent_symbol == "Calculator"
    assert names["helper"].kind == "function"
    assert names["helper"].start_line == 8


def test_parse_typescript_symbols_and_imports() -> None:
    code = (
        "import { foo } from './utils';\n\n"
        "export interface User {\n"
        "  id: string;\n"
        "}\n\n"
        "export function greet(u: User): string {\n"
        "  return u.id;\n"
        "}\n"
    )
    indexed = parse_source_file("src/greet.ts", code)
    assert indexed.language == "TypeScript"
    assert "./utils" in indexed.imports
    assert "User" in indexed.exports
    assert "greet" in indexed.exports
    names = {s.name: s for s in indexed.symbols}
    assert names["User"].kind == "interface"
    assert names["greet"].kind == "function"


def test_index_repository_builds_graph_and_skips_excluded(tmp_path: Path) -> None:
    (tmp_path / "app").mkdir()
    (tmp_path / "app" / "utils.py").write_text("def slugify(s: str) -> str:\n    return s.lower()\n", encoding="utf-8")
    (tmp_path / "app" / "main.py").write_text("from app.utils import slugify\n\ndef run() -> str:\n    return slugify('A')\n", encoding="utf-8")
    (tmp_path / "node_modules").mkdir()
    (tmp_path / "node_modules" / "ignored.js").write_text("function x() {}", encoding="utf-8")

    index = index_repository("repo-1", "sample", tmp_path)
    paths = {f.file_path for f in index.files}
    assert paths == {"app/main.py", "app/utils.py"}
    assert index.total_symbols == 2
    assert any(
        e.source == "app/main.py" and e.target == "app/utils.py" and e.kind == "internal"
        for e in index.edges
    )


def test_index_repository_resolves_ts_aliases_and_monorepo_python(tmp_path: Path) -> None:
    (tmp_path / "src" / "types").mkdir(parents=True)
    (tmp_path / "src" / "types" / "index.ts").write_text("export interface Repo { id: string }\n", encoding="utf-8")
    (tmp_path / "src" / "App.tsx").write_text(
        "import type { Repo } from '@/src/types';\nexport function App() { return null; }\n",
        encoding="utf-8",
    )

    (tmp_path / "apps" / "api" / "app" / "core").mkdir(parents=True)
    (tmp_path / "apps" / "api" / "app" / "core" / "config.py").write_text("def get_cfg(): return {}\n", encoding="utf-8")
    (tmp_path / "apps" / "api" / "app" / "main.py").write_text(
        "from app.core.config import get_cfg\n", encoding="utf-8"
    )

    index = index_repository("repo-2", "monorepo", tmp_path)
    internal = {(e.source, e.target) for e in index.edges if e.kind == "internal"}
    assert ("src/App.tsx", "src/types/index.ts") in internal
    assert ("apps/api/app/main.py", "apps/api/app/core/config.py") in internal
