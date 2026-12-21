"""Deterministic repository scanner and NetworkX dependency graph builder."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import networkx as nx

from repopilot_core.models import (
    DependencyEdge,
    IndexedFile,
    LanguageStat,
    RepositoryIndex,
)
from repopilot_core.parser import parse_source_file

DEFAULT_EXCLUDED_DIRS: frozenset[str] = frozenset(
    {
        ".git",
        ".hg",
        ".svn",
        ".repopilot",
        "node_modules",
        "__pycache__",
        ".venv",
        "venv",
        "dist",
        "build",
        ".pytest_cache",
        ".mypy_cache",
        ".ruff_cache",
    }
)

DEFAULT_EXCLUDED_FILES: frozenset[str] = frozenset(
    {
        ".DS_Store",
        "package-lock.json",
        "bun.lock",
        "yarn.lock",
        "pnpm-lock.yaml",
    }
)

_BINARY_EXTENSIONS: frozenset[str] = frozenset(
    {
        ".png",
        ".jpg",
        ".jpeg",
        ".gif",
        ".webp",
        ".ico",
        ".pdf",
        ".zip",
        ".gz",
        ".tar",
        ".exe",
        ".dll",
        ".so",
        ".dylib",
        ".pyc",
        ".db",
        ".sqlite",
    }
)

MAX_INDEXED_FILE_BYTES = 512_000


def _normalize_posix_parts(parts_in: list[str]) -> str:
    parts: list[str] = []
    for segment in parts_in:
        if segment in {"", "."}:
            continue
        if segment == "..":
            if parts:
                parts.pop()
        else:
            parts.append(segment)
    return "/".join(parts)


def _match_with_extensions(base: str, indexed_paths: set[str]) -> str | None:
    for ext in (
        "",
        ".ts",
        ".tsx",
        ".js",
        ".jsx",
        ".mjs",
        ".cjs",
        ".py",
        "/index.ts",
        "/index.tsx",
        "/index.js",
        "/index.jsx",
        "/__init__.py",
    ):
        candidate = f"{base}{ext}"
        if candidate in indexed_paths:
            return candidate
    return None


def _shared_prefix_len(a: str, b: str) -> int:
    a_parts = a.split("/")
    b_parts = b.split("/")
    count = 0
    for pa, pb in zip(a_parts, b_parts):
        if pa != pb:
            break
        count += 1
    return count


def _resolve_internal_import(
    source_file: str,
    import_target: str,
    indexed_paths: set[str],
) -> str | None:
    """Resolve relative, aliased (@/, ~/), and package/monorepo imports to indexed paths."""
    if not import_target:
        return None

    # 1. Relative JS/TS ('./foo', '../bar') or Python ('.models', '..core.config')
    if import_target.startswith("."):
        source_dir = Path(source_file).parent
        if "/" in import_target or import_target in {".", ".."}:
            candidate_base = (source_dir / import_target).as_posix()
            normalized = _normalize_posix_parts(candidate_base.split("/"))
            return _match_with_extensions(normalized, indexed_paths)

        # Python relative import like '.models' or '..core.config'
        leading_dots = len(import_target) - len(import_target.lstrip("."))
        remainder = import_target[leading_dots:].replace(".", "/")
        base_parts = list(source_dir.parts)
        up_levels = max(0, leading_dots - 1)
        if up_levels > 0:
            base_parts = base_parts[: max(0, len(base_parts) - up_levels)]
        if remainder:
            base_parts.extend(remainder.split("/"))
        normalized = _normalize_posix_parts(base_parts)
        return _match_with_extensions(normalized, indexed_paths)

    # 2. TypeScript / Vite path aliases ('@/src/...', '~/...')
    if import_target.startswith(("@/", "~/")):
        alias_rel = import_target[2:]
        # Try direct match from repo root first, or scoped to source_file's subproject root
        candidates: list[str] = []
        direct = _match_with_extensions(alias_rel, indexed_paths)
        if direct is not None:
            candidates.append(direct)

        source_parts = source_file.split("/")
        for depth in range(1, len(source_parts)):
            prefix = "/".join(source_parts[:depth])
            scoped = _match_with_extensions(f"{prefix}/{alias_rel}", indexed_paths)
            if scoped is not None:
                candidates.append(scoped)

        if candidates:
            candidates.sort(key=lambda c: _shared_prefix_len(source_file, c), reverse=True)
            return candidates[0]
        return None

    # 3. Dotted Python / package imports (including monorepo subpackages like apps/api/app/...)
    dotted_as_path = import_target.replace(".", "/")
    direct_py = _match_with_extensions(dotted_as_path, indexed_paths)
    if direct_py is not None:
        return direct_py

    src_py = _match_with_extensions(f"src/{dotted_as_path}", indexed_paths)
    if src_py is not None:
        return src_py

    # Suffix match for monorepo packages (e.g. 'app.core.config' -> 'apps/api/app/core/config.py')
    suffix_candidates: list[str] = []
    for ext in (".py", "/__init__.py", ".ts", ".tsx", ".js"):
        suffix = f"/{dotted_as_path}{ext}"
        for path in indexed_paths:
            if path.endswith(suffix):
                suffix_candidates.append(path)
    if suffix_candidates:
        suffix_candidates.sort(key=lambda c: _shared_prefix_len(source_file, c), reverse=True)
        return suffix_candidates[0]

    return None


def _build_dependency_edges(files: list[IndexedFile]) -> list[DependencyEdge]:
    """Build directed dependency edges using NetworkX for deduplication."""
    indexed_paths = {f.file_path for f in files}
    graph = nx.DiGraph()
    for f in files:
        graph.add_node(f.file_path)

    edges: list[DependencyEdge] = []
    seen: set[tuple[str, str, str]] = set()

    for indexed_file in files:
        for imp in indexed_file.imports:
            resolved = _resolve_internal_import(indexed_file.file_path, imp, indexed_paths)
            target = resolved if resolved is not None else imp
            kind = "internal" if resolved is not None else "external"
            key = (indexed_file.file_path, target, kind)
            if key in seen:
                continue
            seen.add(key)
            graph.add_edge(indexed_file.file_path, target, kind=kind)
            edges.append(
                DependencyEdge(
                    source=indexed_file.file_path,
                    target=target,
                    kind=kind,
                    imported_symbol=imp if resolved is not None else None,
                )
            )
    return edges


def index_repository(
    repository_id: str,
    name: str,
    root_path: str | Path,
    excluded_dirs: set[str] | frozenset[str] | None = None,
    excluded_files: set[str] | frozenset[str] | None = None,
) -> RepositoryIndex:
    """Deterministically scan and parse a local repository into a RepositoryIndex."""
    root = Path(root_path).resolve()
    if not root.exists() or not root.is_dir():
        raise FileNotFoundError(f"Repository path does not exist or is not a directory: {root}")

    skip_dirs = set(DEFAULT_EXCLUDED_DIRS)
    if excluded_dirs:
        skip_dirs.update(excluded_dirs)

    skip_files = set(DEFAULT_EXCLUDED_FILES)
    if excluded_files:
        skip_files.update(excluded_files)

    indexed_files: list[IndexedFile] = []
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        rel_parts = path.relative_to(root).parts
        if any(part in skip_dirs for part in rel_parts[:-1]):
            continue
        if path.name in skip_files:
            continue
        if path.suffix.lower() in _BINARY_EXTENSIONS:
            continue
        if path.stat().st_size > MAX_INDEXED_FILE_BYTES:
            continue

        rel_posix = path.relative_to(root).as_posix()
        content = path.read_text(encoding="utf-8", errors="replace")
        indexed_files.append(parse_source_file(rel_posix, content))

    edges = _build_dependency_edges(indexed_files)

    lang_counts: dict[str, dict[str, int]] = defaultdict(lambda: {"files": 0, "lines": 0})
    total_lines = 0
    total_symbols = 0
    for f in indexed_files:
        lang_counts[f.language]["files"] += 1
        lang_counts[f.language]["lines"] += f.line_count
        total_lines += f.line_count
        total_symbols += len(f.symbols)

    languages = [
        LanguageStat(
            language=lang,
            files=stats["files"],
            lines=stats["lines"],
            percentage=round((stats["lines"] / total_lines) * 100.0, 2) if total_lines > 0 else 0.0,
        )
        for lang, stats in sorted(lang_counts.items(), key=lambda kv: kv[1]["lines"], reverse=True)
    ]

    return RepositoryIndex(
        repository_id=repository_id,
        name=name,
        root_path=str(root),
        indexed_at=datetime.now(timezone.utc),
        files=indexed_files,
        edges=edges,
        languages=languages,
        total_files=len(indexed_files),
        total_symbols=total_symbols,
        total_dependencies=len(edges),
    )
