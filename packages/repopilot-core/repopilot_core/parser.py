"""Deterministic Tree-sitter AST parser for Python, JavaScript, and TypeScript."""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

import tree_sitter_javascript as ts_javascript
import tree_sitter_python as ts_python
import tree_sitter_typescript as ts_typescript
from tree_sitter import Language, Parser

from repopilot_core.models import ExtractedSymbol, IndexedFile, SymbolKind

_EXTENSION_LANGUAGE_MAP: dict[str, str] = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".json": "JSON",
    ".md": "Markdown",
    ".yml": "YAML",
    ".yaml": "YAML",
    ".toml": "TOML",
    ".html": "HTML",
    ".css": "CSS",
    ".sql": "SQL",
    ".sh": "Shell",
}

_PARSERS: dict[str, Parser] = {}


def _get_parser(language_key: str) -> Parser | None:
    """Return a cached Tree-sitter parser for supported AST languages."""
    if language_key in _PARSERS:
        return _PARSERS[language_key]

    lang_obj: Language | None = None
    if language_key == "python":
        lang_obj = Language(ts_python.language())
    elif language_key == "javascript":
        lang_obj = Language(ts_javascript.language())
    elif language_key == "typescript":
        lang_obj = Language(ts_typescript.language_typescript())
    elif language_key == "tsx":
        lang_obj = Language(ts_typescript.language_tsx())

    if lang_obj is None:
        return None

    parser = Parser(lang_obj)
    _PARSERS[language_key] = parser
    return parser


def detect_language(file_path: str) -> str:
    """Detect human-readable language name from a file extension."""
    ext = Path(file_path).suffix.lower()
    return _EXTENSION_LANGUAGE_MAP.get(ext, "Text")


def _parser_key_for_path(file_path: str) -> str | None:
    """Map a file extension to a Tree-sitter parser key."""
    ext = Path(file_path).suffix.lower()
    if ext == ".py":
        return "python"
    if ext in {".js", ".jsx", ".mjs", ".cjs"}:
        return "javascript"
    if ext == ".ts":
        return "typescript"
    if ext == ".tsx":
        return "tsx"
    return None


def _node_text(node: Any, source_bytes: bytes) -> str:
    """Decode UTF-8 text for a Tree-sitter AST node."""
    return source_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def _first_line(text: str) -> str:
    """Extract a clean single-line signature from a node's source text."""
    return text.splitlines()[0].strip() if text else ""


def _extract_python_ast(
    root: Any, source_bytes: bytes, file_path: str
) -> tuple[list[ExtractedSymbol], list[str], list[str]]:
    """Extract symbols, imports, and top-level exports from a Python AST."""
    symbols: list[ExtractedSymbol] = []
    imports: list[str] = []
    exports: list[str] = []

    def walk(node: Any, current_class: str | None = None) -> None:
        if node.type == "class_definition":
            name_node = node.child_by_field_name("name")
            if name_node is not None:
                class_name = _node_text(name_node, source_bytes)
                symbols.append(
                    ExtractedSymbol(
                        name=class_name,
                        kind="class",
                        file_path=file_path,
                        start_line=node.start_point[0] + 1,
                        end_line=node.end_point[0] + 1,
                        signature=_first_line(_node_text(node, source_bytes)),
                    )
                )
                if current_class is None and not class_name.startswith("_"):
                    exports.append(class_name)
                body = node.child_by_field_name("body")
                if body is not None:
                    for child in body.children:
                        walk(child, current_class=class_name)
                return

        if node.type == "function_definition":
            name_node = node.child_by_field_name("name")
            if name_node is not None:
                fn_name = _node_text(name_node, source_bytes)
                kind: SymbolKind = "method" if current_class else "function"
                symbols.append(
                    ExtractedSymbol(
                        name=fn_name,
                        kind=kind,
                        file_path=file_path,
                        start_line=node.start_point[0] + 1,
                        end_line=node.end_point[0] + 1,
                        signature=_first_line(_node_text(node, source_bytes)),
                        parent_symbol=current_class,
                    )
                )
                if current_class is None and not fn_name.startswith("_"):
                    exports.append(fn_name)
            return

        if node.type == "import_statement":
            for child in node.children:
                if child.type == "dotted_name":
                    imports.append(_node_text(child, source_bytes))
                elif child.type == "aliased_import":
                    name_child = child.child_by_field_name("name")
                    if name_child is not None:
                        imports.append(_node_text(name_child, source_bytes))
            return

        if node.type == "import_from_statement":
            module_node = node.child_by_field_name("module_name")
            if module_node is not None:
                imports.append(_node_text(module_node, source_bytes))
            else:
                for child in node.children:
                    if child.type == "relative_import":
                        imports.append(_node_text(child, source_bytes))
                        break
            return

        for child in node.children:
            walk(child, current_class=current_class)

    walk(root)
    return symbols, sorted(set(imports)), sorted(set(exports))


def _extract_js_ts_ast(
    root: Any, source_bytes: bytes, file_path: str
) -> tuple[list[ExtractedSymbol], list[str], list[str]]:
    """Extract symbols, imports, and exports from a JS/TS/TSX AST."""
    symbols: list[ExtractedSymbol] = []
    imports: list[str] = []
    exports: list[str] = []

    def walk(node: Any, current_class: str | None = None, is_exported: bool = False) -> None:
        if node.type == "export_statement":
            source_node = node.child_by_field_name("source")
            if source_node is not None:
                raw_source = _node_text(source_node, source_bytes).strip("'\"")
                if raw_source:
                    imports.append(raw_source)
            for child in node.children:
                walk(child, current_class=current_class, is_exported=True)
            return

        if node.type == "import_statement":
            source_node = node.child_by_field_name("source")
            if source_node is not None:
                raw_source = _node_text(source_node, source_bytes).strip("'\"")
                if raw_source:
                    imports.append(raw_source)
            return

        if node.type == "class_declaration":
            name_node = node.child_by_field_name("name")
            if name_node is not None:
                class_name = _node_text(name_node, source_bytes)
                symbols.append(
                    ExtractedSymbol(
                        name=class_name,
                        kind="class",
                        file_path=file_path,
                        start_line=node.start_point[0] + 1,
                        end_line=node.end_point[0] + 1,
                        signature=_first_line(_node_text(node, source_bytes)),
                    )
                )
                if is_exported:
                    exports.append(class_name)
                body = node.child_by_field_name("body")
                if body is not None:
                    for child in body.children:
                        walk(child, current_class=class_name)
                return

        if node.type in {"function_declaration", "method_definition"}:
            name_node = node.child_by_field_name("name")
            if name_node is not None:
                fn_name = _node_text(name_node, source_bytes)
                kind: SymbolKind = "method" if current_class or node.type == "method_definition" else "function"
                symbols.append(
                    ExtractedSymbol(
                        name=fn_name,
                        kind=kind,
                        file_path=file_path,
                        start_line=node.start_point[0] + 1,
                        end_line=node.end_point[0] + 1,
                        signature=_first_line(_node_text(node, source_bytes)),
                        parent_symbol=current_class,
                    )
                )
                if is_exported and current_class is None:
                    exports.append(fn_name)
            return

        if node.type == "interface_declaration":
            name_node = node.child_by_field_name("name")
            if name_node is not None:
                iface_name = _node_text(name_node, source_bytes)
                symbols.append(
                    ExtractedSymbol(
                        name=iface_name,
                        kind="interface",
                        file_path=file_path,
                        start_line=node.start_point[0] + 1,
                        end_line=node.end_point[0] + 1,
                        signature=_first_line(_node_text(node, source_bytes)),
                    )
                )
                if is_exported:
                    exports.append(iface_name)
            return

        if node.type == "type_alias_declaration":
            name_node = node.child_by_field_name("name")
            if name_node is not None:
                type_name = _node_text(name_node, source_bytes)
                symbols.append(
                    ExtractedSymbol(
                        name=type_name,
                        kind="type",
                        file_path=file_path,
                        start_line=node.start_point[0] + 1,
                        end_line=node.end_point[0] + 1,
                        signature=_first_line(_node_text(node, source_bytes)),
                    )
                )
                if is_exported:
                    exports.append(type_name)
            return

        if node.type == "lexical_declaration" and is_exported:
            for child in node.children:
                if child.type == "variable_declarator":
                    name_node = child.child_by_field_name("name")
                    if name_node is not None:
                        const_name = _node_text(name_node, source_bytes)
                        symbols.append(
                            ExtractedSymbol(
                                name=const_name,
                                kind="const",
                                file_path=file_path,
                                start_line=node.start_point[0] + 1,
                                end_line=node.end_point[0] + 1,
                                signature=_first_line(_node_text(node, source_bytes)),
                            )
                        )
                        exports.append(const_name)
            return

        for child in node.children:
            walk(child, current_class=current_class, is_exported=is_exported)

    walk(root)
    return symbols, sorted(set(imports)), sorted(set(exports))


def parse_source_file(file_path: str, content: str) -> IndexedFile:
    """Parse source text into an IndexedFile with Tree-sitter symbols when supported."""
    source_bytes = content.encode("utf-8", errors="replace")
    line_count = len(content.splitlines())
    sha256 = hashlib.sha256(source_bytes).hexdigest()
    language = detect_language(file_path)

    symbols: list[ExtractedSymbol] = []
    imports: list[str] = []
    exports: list[str] = []

    parser_key = _parser_key_for_path(file_path)
    if parser_key is not None:
        parser = _get_parser(parser_key)
        if parser is not None:
            tree = parser.parse(source_bytes)
            if parser_key == "python":
                symbols, imports, exports = _extract_python_ast(
                    tree.root_node, source_bytes, file_path
                )
            else:
                symbols, imports, exports = _extract_js_ts_ast(
                    tree.root_node, source_bytes, file_path
                )

    return IndexedFile(
        file_path=file_path,
        language=language,
        line_count=line_count,
        size_bytes=len(source_bytes),
        sha256=sha256,
        symbols=symbols,
        imports=imports,
        exports=exports,
    )
