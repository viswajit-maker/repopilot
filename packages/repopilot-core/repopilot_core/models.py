"""Core Pydantic data models for deterministic repository indexing."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

SymbolKind = Literal["function", "class", "method", "interface", "type", "const"]


class ExtractedSymbol(BaseModel):
    """A code symbol extracted deterministically via Tree-sitter."""

    name: str
    kind: SymbolKind
    file_path: str
    start_line: int = Field(ge=1)
    end_line: int = Field(ge=1)
    signature: str = ""
    parent_symbol: str | None = None


class IndexedFile(BaseModel):
    """Metadata and extracted symbols for a single indexed repository file."""

    file_path: str
    language: str
    line_count: int = Field(ge=0)
    size_bytes: int = Field(ge=0)
    sha256: str
    symbols: list[ExtractedSymbol] = Field(default_factory=list)
    imports: list[str] = Field(default_factory=list)
    exports: list[str] = Field(default_factory=list)


class DependencyEdge(BaseModel):
    """A directed dependency edge between indexed files or external packages."""

    source: str
    target: str
    kind: Literal["internal", "external"]
    imported_symbol: str | None = None


class LanguageStat(BaseModel):
    """Aggregated language statistics for an indexed repository."""

    language: str
    files: int = Field(ge=0)
    lines: int = Field(ge=0)
    percentage: float = Field(ge=0.0, le=100.0)


class RepositoryIndex(BaseModel):
    """Complete deterministic snapshot of an indexed repository."""

    repository_id: str
    name: str
    root_path: str
    indexed_at: datetime
    commit_hash: str | None = None
    files: list[IndexedFile] = Field(default_factory=list)
    edges: list[DependencyEdge] = Field(default_factory=list)
    languages: list[LanguageStat] = Field(default_factory=list)
    total_files: int = Field(ge=0)
    total_symbols: int = Field(ge=0)
    total_dependencies: int = Field(ge=0)
