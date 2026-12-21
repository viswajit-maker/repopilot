"""Typed public Pydantic models for the RepoPilot Python SDK."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from repopilot_core.models import DependencyEdge, LanguageStat


class RegisteredRepository(BaseModel):
    """Metadata for a repository registered with RepoPilotClient."""

    repository_id: str
    name: str
    root_path: str
    default_branch: str = "main"
    registered_at: datetime
    analyzed: bool = False
    last_analyzed_at: datetime | None = None
    total_files: int = 0
    total_symbols: int = 0
    total_dependencies: int = 0


class ArchitectureNode(BaseModel):
    """A module node in the repository architecture summary."""

    id: str
    label: str
    file_path: str
    language: str
    line_count: int = Field(ge=0)
    exports: list[str] = Field(default_factory=list)
    imports: list[str] = Field(default_factory=list)
    symbol_count: int = Field(ge=0)
    dependents_count: int = Field(ge=0)
    dependencies_count: int = Field(ge=0)


class ArchitectureSummary(BaseModel):
    """Structured architecture overview derived from deterministic core analysis."""

    repository_id: str
    name: str
    total_files: int = Field(ge=0)
    total_symbols: int = Field(ge=0)
    total_dependencies: int = Field(ge=0)
    languages: list[LanguageStat] = Field(default_factory=list)
    nodes: list[ArchitectureNode] = Field(default_factory=list)
    edges: list[DependencyEdge] = Field(default_factory=list)


class DependencyGraph(BaseModel):
    """Directed dependency graph and adjacency lookup for an analyzed repository."""

    repository_id: str
    nodes: list[str] = Field(default_factory=list)
    edges: list[DependencyEdge] = Field(default_factory=list)
    adjacency: dict[str, list[str]] = Field(default_factory=dict)


class AnswerCitation(BaseModel):
    """Verified source location supporting a RepositoryAnswer."""

    file_path: str
    start_line: int = Field(ge=1)
    end_line: int = Field(ge=1)
    symbol_name: str | None = None
    snippet: str


class RepositoryAnswer(BaseModel):
    """Structured Q&A response grounded in verified repository files and symbols."""

    question: str
    answer: str
    citations: list[AnswerCitation] = Field(default_factory=list)
    mode: Literal["local_deterministic", "remote_api"] = "local_deterministic"
