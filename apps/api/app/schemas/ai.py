"""Pydantic request and response schemas for the RepoPilot AI subsystem."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AgentRole = Literal[
    "repository_analyst",
    "code_navigator",
    "issue_analyst",
    "contribution_advisor",
    "documentation_agent",
    "codebase_assistant",
]


class SourceCitation(BaseModel):
    """Verified citation pointing to a real file, line range, and optional symbol."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    file_path: str = Field(alias="filePath")
    start_line: int = Field(alias="startLine", ge=1)
    end_line: int = Field(alias="endLine", ge=1)
    symbol_name: str | None = Field(default=None, alias="symbolName")
    snippet: str
    relevance_note: str = Field(alias="relevanceNote")
    origin: Literal["backend"] = "backend"


class ToolCallRecord(BaseModel):
    """Audit record of a read-only tool invocation during orchestration."""

    tool_name: str
    arguments: dict[str, object] = Field(default_factory=dict)
    success: bool = True


class AIErrorDetail(BaseModel):
    """Structured error metadata when AI generation degrades or fails."""

    code: Literal[
        "ollama_unavailable",
        "model_unavailable",
        "timeout",
        "empty_output",
        "invalid_json",
        "missing_answer",
        "invalid_action",
        "malformed_output",
        "ai_disabled",
    ]
    message: str
    fallback_used: bool = False


class ChatTurn(BaseModel):
    """Single conversation turn passed as history to the assistant."""

    role: Literal["user", "assistant"]
    content: str


class AskRequest(BaseModel):
    """Request payload for POST /api/v1/repositories/{id}/ask."""

    question: str = Field(min_length=1)
    model: str | None = None
    embed_model: str | None = None
    history: list[ChatTurn] = Field(default_factory=list)
    role: AgentRole = "codebase_assistant"


class AskResponse(BaseModel):
    """Structured response for repository Q&A and assistant queries."""

    answer: str
    sources: list[SourceCitation] = Field(default_factory=list)
    model: str
    role: AgentRole
    mode: Literal["ai", "deterministic_fallback"] = "ai"
    tool_calls: list[ToolCallRecord] = Field(default_factory=list)
    rejected_citations: int = 0
    error: AIErrorDetail | None = None


class NavigateRequest(BaseModel):
    """Request payload for Code Navigator."""

    query: str = Field(min_length=1)
    model: str | None = None


class NavigateResponse(BaseModel):
    """Structured response for Code Navigator."""

    summary: str
    entry_points: list[str] = Field(default_factory=list)
    sources: list[SourceCitation] = Field(default_factory=list)
    model: str
    mode: Literal["ai", "deterministic_fallback"] = "ai"
    tool_calls: list[ToolCallRecord] = Field(default_factory=list)
    rejected_citations: int = 0
    error: AIErrorDetail | None = None


class IssueAnalysisRequest(BaseModel):
    """Request payload for Issue Analyst."""

    issue_title: str = Field(min_length=1)
    issue_description: str = ""
    model: str | None = None


class IssueAnalysisResponse(BaseModel):
    """Structured response for Issue Analyst."""

    summary: str
    suspected_areas: list[str] = Field(default_factory=list)
    investigation_steps: list[str] = Field(default_factory=list)
    sources: list[SourceCitation] = Field(default_factory=list)
    model: str
    mode: Literal["ai", "deterministic_fallback"] = "ai"
    tool_calls: list[ToolCallRecord] = Field(default_factory=list)
    rejected_citations: int = 0
    error: AIErrorDetail | None = None


class ContributionRequest(BaseModel):
    """Request payload for Contribution Advisor."""

    focus_area: str = ""
    difficulty: Literal["beginner", "intermediate", "advanced", "any"] = "any"
    model: str | None = None


class ContributionResponse(BaseModel):
    """Structured response for Contribution Advisor."""

    summary: str
    recommended_tasks: list[str] = Field(default_factory=list)
    suggested_tests: list[str] = Field(default_factory=list)
    sources: list[SourceCitation] = Field(default_factory=list)
    model: str
    mode: Literal["ai", "deterministic_fallback"] = "ai"
    tool_calls: list[ToolCallRecord] = Field(default_factory=list)
    rejected_citations: int = 0
    error: AIErrorDetail | None = None


class DocumentationRequest(BaseModel):
    """Request payload for Documentation Agent."""

    section: Literal["readme", "architecture", "setup", "onboarding"] = "architecture"
    model: str | None = None


class DocumentationResponse(BaseModel):
    """Structured response for Documentation Agent."""

    section: Literal["readme", "architecture", "setup", "onboarding"]
    title: str
    content: str
    sources: list[SourceCitation] = Field(default_factory=list)
    model: str
    mode: Literal["ai", "deterministic_fallback"] = "ai"
    tool_calls: list[ToolCallRecord] = Field(default_factory=list)
    rejected_citations: int = 0
    error: AIErrorDetail | None = None


class AIHealthResponse(BaseModel):
    """Status of the AI subsystem and local Ollama runtime."""

    ai_enabled: bool
    ollama_reachable: bool
    ollama_base_url: str
    configured_chat_model: str
    configured_embed_model: str
    available_models: list[str] = Field(default_factory=list)
    message: str
