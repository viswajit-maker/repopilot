"""Pydantic schemas for repository registration, indexing, and dependency graphs."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from repopilot_core.models import DependencyEdge, ExtractedSymbol, LanguageStat


class RepositoryCreateRequest(BaseModel):
    """Request payload to register a local repository."""

    id: str | None = None
    name: str | None = None
    local_path: str = Field(min_length=1)
    description: str = ""
    default_branch: str = "main"


class RepositoryResponse(BaseModel):
    """Serialized repository metadata returned by the API."""

    id: str
    name: str
    local_path: str
    description: str
    default_branch: str
    primary_language: str = "Unknown"
    status: str
    origin: Literal["backend"] = "backend"
    last_indexed_at: datetime | None = None
    added_at: datetime | None = None
    indexed_files: int = 0
    extracted_symbols: int = 0
    detected_dependencies: int = 0
    languages: list[LanguageStat] = Field(default_factory=list)


class GraphSymbolSummary(BaseModel):
    """Symbol metadata attached to a graph node."""

    name: str
    kind: str
    signature: str
    line: int


class RepositoryGraphNode(BaseModel):
    """Graph node representing an indexed repository file."""

    id: str
    label: str
    file_path: str
    kind: Literal["entry", "package", "module", "service", "external"] = "module"
    language: str
    layer: int = 1
    line_count: int
    exports: list[str] = Field(default_factory=list)
    imports: list[str] = Field(default_factory=list)
    symbols: list[GraphSymbolSummary] = Field(default_factory=list)
    symbol_count: int = 0
    position: dict[str, float] = Field(default_factory=lambda: {"x": 0.0, "y": 0.0})


class RepositoryGraphEdge(BaseModel):
    """Graph edge with stable id for React Flow."""

    id: str
    source: str
    target: str
    kind: Literal["internal", "external", "entry"] = "internal"
    label: str | None = None


class RepositoryGraphResponse(BaseModel):
    """Deterministic dependency graph for an indexed repository."""

    repository_id: str
    origin: Literal["backend"] = "backend"
    last_analyzed_at: datetime | None = None
    nodes: list[RepositoryGraphNode] = Field(default_factory=list)
    edges: list[RepositoryGraphEdge] = Field(default_factory=list)


class AnalysisJobResponse(BaseModel):
    """Serialized analysis job for progress polling."""

    id: str
    repository_id: str
    repository_name: str
    task: str
    status: Literal["completed", "running", "queued", "failed"]
    duration_sec: float | None = None
    started_at: datetime
    origin: Literal["backend"] = "backend"
    error_message: str | None = None


class ActivityEventResponse(BaseModel):
    """Serialized activity event."""

    id: str
    repository_id: str
    repository_name: str
    kind: str
    summary: str
    timestamp: datetime
    origin: Literal["backend"] = "backend"


class SymbolListResponse(BaseModel):
    """Extracted Tree-sitter symbols for a repository."""

    repository_id: str
    symbols: list[ExtractedSymbol] = Field(default_factory=list)
