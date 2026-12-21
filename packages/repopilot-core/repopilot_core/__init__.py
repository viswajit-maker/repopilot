"""Deterministic repository analysis core for RepoPilot."""

from repopilot_core.indexer import DEFAULT_EXCLUDED_DIRS, DEFAULT_EXCLUDED_FILES, index_repository
from repopilot_core.models import (
    DependencyEdge,
    ExtractedSymbol,
    IndexedFile,
    LanguageStat,
    RepositoryIndex,
    SymbolKind,
)
from repopilot_core.parser import detect_language, parse_source_file

__all__ = [
    "DEFAULT_EXCLUDED_DIRS",
    "DEFAULT_EXCLUDED_FILES",
    "DependencyEdge",
    "ExtractedSymbol",
    "IndexedFile",
    "LanguageStat",
    "RepositoryIndex",
    "SymbolKind",
    "detect_language",
    "index_repository",
    "parse_source_file",
]
