"""Separate, dedicated handlers for the six RepoPilot AI agent roles."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from pydantic import BaseModel

from app.schemas.ai import (
    AIErrorDetail,
    AgentRole,
    AskRequest,
    AskResponse,
    ContributionRequest,
    ContributionResponse,
    DocumentationRequest,
    DocumentationResponse,
    IssueAnalysisRequest,
    IssueAnalysisResponse,
    NavigateRequest,
    NavigateResponse,
    SourceCitation,
    ToolCallRecord,
)
from app.services.ai.exceptions import MalformedModelOutputError, MissingAnswerError
from app.services.ai.retrieval import RetrievedChunk
from app.services.ai.validation import validate_citations
from repopilot_core.models import RepositoryIndex


def _format_fallback_reason(error: AIErrorDetail) -> str:
    """Return an accurate diagnostic prefix without mislabeling model errors as Ollama offline."""
    labels: dict[str, str] = {
        "ollama_unavailable": "Ollama runtime is unavailable",
        "model_unavailable": "Requested Ollama model is not available",
        "timeout": "Ollama request timed out",
        "empty_output": "Model returned an empty response",
        "invalid_json": "Model returned invalid JSON",
        "missing_answer": "Model output was missing a non-empty answer",
        "invalid_action": "Model returned an unsupported action",
        "malformed_output": "Model output failed schema validation",
        "ai_disabled": "AI subsystem is disabled",
    }
    label = labels.get(error.code, "AI generation fell back to deterministic analysis")
    return f"{label} ({error.message})"


def _citations_from_retrieved(
    retrieved: list[RetrievedChunk],
    index: RepositoryIndex,
    limit: int = 4,
) -> list[SourceCitation]:
    """Convert top retrieved chunks into verified SourceCitations."""
    raw = [
        {
            "filePath": item.chunk.file_path,
            "startLine": item.chunk.start_line,
            "endLine": item.chunk.end_line,
            "symbolName": item.chunk.symbol_names[0] if item.chunk.symbol_names else None,
            "relevanceNote": f"Matched repository retrieval (score={item.score}).",
        }
        for item in retrieved[:limit]
    ]
    return validate_citations(raw, index).valid_citations


class BaseAgentHandler(ABC):
    """Base contract for a controlled, read-only RepoPilot agent handler."""

    role: AgentRole
    allowed_tools: set[str]
    system_prompt: str

    @abstractmethod
    def build_user_prompt(
        self,
        payload: BaseModel,
        index: RepositoryIndex,
        retrieved: list[RetrievedChunk],
    ) -> str:
        """Build the task-specific prompt with retrieved Tree-sitter context."""

    @abstractmethod
    def build_response(
        self,
        parsed: dict[str, Any],
        citations: list[SourceCitation],
        model_name: str,
        tool_calls: list[ToolCallRecord],
        rejected_citations: int,
    ) -> BaseModel:
        """Construct the structured Pydantic response from validated model output."""

    @abstractmethod
    def build_deterministic_fallback(
        self,
        payload: BaseModel,
        index: RepositoryIndex,
        retrieved: list[RetrievedChunk],
        model_name: str,
        error: AIErrorDetail,
        tool_calls: list[ToolCallRecord],
    ) -> BaseModel:
        """Construct a deterministic, citation-verified response when Ollama is unavailable."""


def _format_context_block(index: RepositoryIndex, retrieved: list[RetrievedChunk]) -> str:
    """Format repository metadata and retrieved chunks into prompt context."""
    lang_summary = ", ".join(f"{l.language} ({l.files} files)" for l in index.languages[:5])
    lines = [
        f"Repository: {index.name} (files={index.total_files}, symbols={index.total_symbols}, dependencies={index.total_dependencies})",
        f"Languages: {lang_summary or 'Unknown'}",
        "",
        "Retrieved repository context (Tree-sitter symbols + file metadata):",
    ]
    for item in retrieved:
        c = item.chunk
        syms = ", ".join(c.symbol_names) if c.symbol_names else "none"
        imps = ", ".join(c.imports[:6]) if c.imports else "none"
        snippet_lines = c.content.splitlines()[:45]
        snippet = "\n".join(snippet_lines)
        if len(c.content.splitlines()) > 45:
            snippet += "\n... (truncated; use read_file_lines to inspect more)"
        lines.append(
            f"--- {c.file_path}:{c.start_line}-{c.end_line} [lang={c.language}; symbols={syms}; imports={imps}] ---\n{snippet}"
        )
    return "\n".join(lines)


class RepositoryAnalystHandler(BaseAgentHandler):
    """Analyzes repository architecture, modules, languages, and dependencies."""

    role: AgentRole = "repository_analyst"
    allowed_tools = {
        "list_indexed_files",
        "get_file_metadata",
        "get_dependency_neighbors",
        "search_symbols",
    }
    system_prompt = (
        "You are the RepoPilot Repository Analyst. Analyze repository structure, "
        "languages, and dependencies using only verified repository data. "
        "Respond with JSON: {\"action\": \"final\", \"answer\": string, \"citations\": "
        "[{\"filePath\": string, \"startLine\": int, \"endLine\": int, \"symbolName\": string|null, \"relevanceNote\": string}]}. "
        "Or request a read-only tool with {\"action\": \"tool_call\", \"tool\": string, \"arguments\": object}."
    )

    def build_user_prompt(
        self, payload: BaseModel, index: RepositoryIndex, retrieved: list[RetrievedChunk]
    ) -> str:
        req = payload if isinstance(payload, AskRequest) else AskRequest(question=str(payload))
        return f"{_format_context_block(index, retrieved)}\n\nQuestion: {req.question}"

    def build_response(
        self,
        parsed: dict[str, Any],
        citations: list[SourceCitation],
        model_name: str,
        tool_calls: list[ToolCallRecord],
        rejected_citations: int,
    ) -> AskResponse:
        answer = parsed.get("answer")
        if not isinstance(answer, str) or not answer.strip():
            raise MissingAnswerError("RepositoryAnalyst output missing non-empty 'answer'")
        return AskResponse(
            answer=answer.strip(),
            sources=citations,
            model=model_name,
            role=self.role,
            mode="ai",
            tool_calls=tool_calls,
            rejected_citations=rejected_citations,
        )

    def build_deterministic_fallback(
        self,
        payload: BaseModel,
        index: RepositoryIndex,
        retrieved: list[RetrievedChunk],
        model_name: str,
        error: AIErrorDetail,
        tool_calls: list[ToolCallRecord],
    ) -> AskResponse:
        citations = _citations_from_retrieved(retrieved, index)
        langs = ", ".join(f"{l.language} ({l.files} files, {l.lines} lines)" for l in index.languages)
        top_files = ", ".join(f"`{c.file_path}`" for c in citations) or "none matched"
        answer = (
            f"Deterministic repository analysis for **{index.name}** ({_format_fallback_reason(error)}):\n"
            f"- Indexed files: {index.total_files}, extracted Tree-sitter symbols: {index.total_symbols}, "
            f"dependency edges: {index.total_dependencies}.\n"
            f"- Languages: {langs or 'None'}.\n"
            f"- Relevant indexed files: {top_files}."
        )
        return AskResponse(
            answer=answer,
            sources=citations,
            model=model_name,
            role=self.role,
            mode="deterministic_fallback",
            tool_calls=tool_calls,
            error=error,
        )


class CodeNavigatorHandler(BaseAgentHandler):
    """Locates entry points, symbols, and call paths across the codebase."""

    role: AgentRole = "code_navigator"
    allowed_tools = {
        "search_symbols",
        "get_symbol_definition",
        "read_file_lines",
        "get_file_metadata",
        "get_dependency_neighbors",
    }
    system_prompt = (
        "You are the RepoPilot Code Navigator. Locate relevant files, entry points, and symbols. "
        "Respond with JSON: {\"action\": \"final\", \"summary\": string, \"entry_points\": [string], "
        "\"citations\": [{\"filePath\": string, \"startLine\": int, \"endLine\": int, \"symbolName\": string|null, \"relevanceNote\": string}]}."
    )

    def build_user_prompt(
        self, payload: BaseModel, index: RepositoryIndex, retrieved: list[RetrievedChunk]
    ) -> str:
        req = payload if isinstance(payload, NavigateRequest) else NavigateRequest(query=str(payload))
        return f"{_format_context_block(index, retrieved)}\n\nNavigation target: {req.query}"

    def build_response(
        self,
        parsed: dict[str, Any],
        citations: list[SourceCitation],
        model_name: str,
        tool_calls: list[ToolCallRecord],
        rejected_citations: int,
    ) -> NavigateResponse:
        summary = parsed.get("summary")
        if not isinstance(summary, str) or not summary.strip():
            raise MalformedModelOutputError("CodeNavigator output missing 'summary'")
        entry_points = parsed.get("entry_points", [])
        if not isinstance(entry_points, list):
            entry_points = []
        return NavigateResponse(
            summary=summary.strip(),
            entry_points=[str(x) for x in entry_points if isinstance(x, str)],
            sources=citations,
            model=model_name,
            mode="ai",
            tool_calls=tool_calls,
            rejected_citations=rejected_citations,
        )

    def build_deterministic_fallback(
        self,
        payload: BaseModel,
        index: RepositoryIndex,
        retrieved: list[RetrievedChunk],
        model_name: str,
        error: AIErrorDetail,
        tool_calls: list[ToolCallRecord],
    ) -> NavigateResponse:
        citations = _citations_from_retrieved(retrieved, index)
        entry_points = [
            f"{c.file_path}:{c.start_line}-{c.end_line}"
            + (f" ({c.symbol_name})" if c.symbol_name else "")
            for c in citations
        ]
        summary = (
            f"Deterministic navigation results for **{index.name}** ({len(citations)} verified location(s))."
        )
        return NavigateResponse(
            summary=summary,
            entry_points=entry_points,
            sources=citations,
            model=model_name,
            mode="deterministic_fallback",
            tool_calls=tool_calls,
            error=error,
        )


class IssueAnalystHandler(BaseAgentHandler):
    """Maps issue descriptions to suspected indexed files and investigation steps."""

    role: AgentRole = "issue_analyst"
    allowed_tools = {
        "search_symbols",
        "read_file_lines",
        "get_file_metadata",
        "get_dependency_neighbors",
    }
    system_prompt = (
        "You are the RepoPilot Issue Analyst. Map the reported issue to real indexed files and symbols. "
        "Respond with JSON: {\"action\": \"final\", \"summary\": string, \"suspected_areas\": [string], "
        "\"investigation_steps\": [string], \"citations\": [{\"filePath\": string, \"startLine\": int, \"endLine\": int, \"symbolName\": string|null, \"relevanceNote\": string}]}."
    )

    def build_user_prompt(
        self, payload: BaseModel, index: RepositoryIndex, retrieved: list[RetrievedChunk]
    ) -> str:
        assert isinstance(payload, IssueAnalysisRequest)
        return (
            f"{_format_context_block(index, retrieved)}\n\n"
            f"Issue Title: {payload.issue_title}\nIssue Description: {payload.issue_description}"
        )

    def build_response(
        self,
        parsed: dict[str, Any],
        citations: list[SourceCitation],
        model_name: str,
        tool_calls: list[ToolCallRecord],
        rejected_citations: int,
    ) -> IssueAnalysisResponse:
        summary = parsed.get("summary")
        if not isinstance(summary, str) or not summary.strip():
            raise MalformedModelOutputError("IssueAnalyst output missing 'summary'")
        suspected = [str(x) for x in parsed.get("suspected_areas", []) if isinstance(x, str)]
        steps = [str(x) for x in parsed.get("investigation_steps", []) if isinstance(x, str)]
        return IssueAnalysisResponse(
            summary=summary.strip(),
            suspected_areas=suspected,
            investigation_steps=steps,
            sources=citations,
            model=model_name,
            mode="ai",
            tool_calls=tool_calls,
            rejected_citations=rejected_citations,
        )

    def build_deterministic_fallback(
        self,
        payload: BaseModel,
        index: RepositoryIndex,
        retrieved: list[RetrievedChunk],
        model_name: str,
        error: AIErrorDetail,
        tool_calls: list[ToolCallRecord],
    ) -> IssueAnalysisResponse:
        assert isinstance(payload, IssueAnalysisRequest)
        citations = _citations_from_retrieved(retrieved, index)
        suspected = [c.file_path for c in citations]
        steps = [
            f"Inspect `{c.file_path}` lines {c.start_line}-{c.end_line}"
            + (f" around `{c.symbol_name}`" if c.symbol_name else "")
            for c in citations
        ]
        return IssueAnalysisResponse(
            summary=f"Deterministic issue triage for '{payload.issue_title}' in **{index.name}**.",
            suspected_areas=suspected,
            investigation_steps=steps,
            sources=citations,
            model=model_name,
            mode="deterministic_fallback",
            tool_calls=tool_calls,
            error=error,
        )


class ContributionAdvisorHandler(BaseAgentHandler):
    """Suggests grounded contribution tasks and test targets."""

    role: AgentRole = "contribution_advisor"
    allowed_tools = {
        "list_indexed_files",
        "get_file_metadata",
        "search_symbols",
        "read_file_lines",
    }
    system_prompt = (
        "You are the RepoPilot Contribution Advisor. Recommend realistic contribution tasks grounded in indexed files. "
        "Respond with JSON: {\"action\": \"final\", \"summary\": string, \"recommended_tasks\": [string], "
        "\"suggested_tests\": [string], \"citations\": [{\"filePath\": string, \"startLine\": int, \"endLine\": int, \"symbolName\": string|null, \"relevanceNote\": string}]}."
    )

    def build_user_prompt(
        self, payload: BaseModel, index: RepositoryIndex, retrieved: list[RetrievedChunk]
    ) -> str:
        assert isinstance(payload, ContributionRequest)
        return (
            f"{_format_context_block(index, retrieved)}\n\n"
            f"Focus Area: {payload.focus_area or 'General'}\nDifficulty: {payload.difficulty}"
        )

    def build_response(
        self,
        parsed: dict[str, Any],
        citations: list[SourceCitation],
        model_name: str,
        tool_calls: list[ToolCallRecord],
        rejected_citations: int,
    ) -> ContributionResponse:
        summary = parsed.get("summary")
        if not isinstance(summary, str) or not summary.strip():
            raise MalformedModelOutputError("ContributionAdvisor output missing 'summary'")
        tasks = [str(x) for x in parsed.get("recommended_tasks", []) if isinstance(x, str)]
        tests = [str(x) for x in parsed.get("suggested_tests", []) if isinstance(x, str)]
        return ContributionResponse(
            summary=summary.strip(),
            recommended_tasks=tasks,
            suggested_tests=tests,
            sources=citations,
            model=model_name,
            mode="ai",
            tool_calls=tool_calls,
            rejected_citations=rejected_citations,
        )

    def build_deterministic_fallback(
        self,
        payload: BaseModel,
        index: RepositoryIndex,
        retrieved: list[RetrievedChunk],
        model_name: str,
        error: AIErrorDetail,
        tool_calls: list[ToolCallRecord],
    ) -> ContributionResponse:
        citations = _citations_from_retrieved(retrieved, index)
        tasks = [
            f"Review and add unit tests or docstrings for `{c.file_path}` (lines {c.start_line}-{c.end_line})."
            for c in citations
        ]
        return ContributionResponse(
            summary=f"Deterministic contribution suggestions for **{index.name}** based on indexed modules.",
            recommended_tasks=tasks,
            suggested_tests=[f"Add targeted unit tests covering `{c.symbol_name or c.file_path}`." for c in citations],
            sources=citations,
            model=model_name,
            mode="deterministic_fallback",
            tool_calls=tool_calls,
            error=error,
        )


class DocumentationAgentHandler(BaseAgentHandler):
    """Generates documentation drafts grounded in indexed files and symbols."""

    role: AgentRole = "documentation_agent"
    allowed_tools = {
        "list_indexed_files",
        "get_file_metadata",
        "read_file_lines",
        "get_dependency_neighbors",
    }
    system_prompt = (
        "You are the RepoPilot Documentation Agent. Draft accurate technical documentation grounded in indexed files. "
        "Respond with JSON: {\"action\": \"final\", \"title\": string, \"content\": string, "
        "\"citations\": [{\"filePath\": string, \"startLine\": int, \"endLine\": int, \"symbolName\": string|null, \"relevanceNote\": string}]}."
    )

    def build_user_prompt(
        self, payload: BaseModel, index: RepositoryIndex, retrieved: list[RetrievedChunk]
    ) -> str:
        assert isinstance(payload, DocumentationRequest)
        return (
            f"{_format_context_block(index, retrieved)}\n\n"
            f"Requested Documentation Section: {payload.section}"
        )

    def build_response(
        self,
        parsed: dict[str, Any],
        citations: list[SourceCitation],
        model_name: str,
        tool_calls: list[ToolCallRecord],
        rejected_citations: int,
    ) -> DocumentationResponse:
        title = parsed.get("title")
        content = parsed.get("content")
        section = parsed.get("section", "architecture")
        if section not in {"readme", "architecture", "setup", "onboarding"}:
            section = "architecture"
        if not isinstance(title, str) or not isinstance(content, str) or not content.strip():
            raise MalformedModelOutputError("DocumentationAgent output missing 'title' or 'content'")
        return DocumentationResponse(
            section=section,  # type: ignore[arg-type]
            title=title.strip(),
            content=content.strip(),
            sources=citations,
            model=model_name,
            mode="ai",
            tool_calls=tool_calls,
            rejected_citations=rejected_citations,
        )

    def build_deterministic_fallback(
        self,
        payload: BaseModel,
        index: RepositoryIndex,
        retrieved: list[RetrievedChunk],
        model_name: str,
        error: AIErrorDetail,
        tool_calls: list[ToolCallRecord],
    ) -> DocumentationResponse:
        assert isinstance(payload, DocumentationRequest)
        citations = _citations_from_retrieved(retrieved, index)
        file_bullets = "\n".join(
            f"- `{f.file_path}` ({f.language}, {f.line_count} lines, {len(f.symbols)} symbols)"
            for f in index.files[:10]
        )
        content = (
            f"# {index.name} — {payload.section.title()} Overview\n\n"
            f"Generated deterministically from {index.total_files} indexed files and {index.total_symbols} Tree-sitter symbols.\n\n"
            f"## Indexed Modules\n{file_bullets or '- No files indexed.'}"
        )
        return DocumentationResponse(
            section=payload.section,
            title=f"{index.name} {payload.section.title()} Draft",
            content=content,
            sources=citations,
            model=model_name,
            mode="deterministic_fallback",
            tool_calls=tool_calls,
            error=error,
        )


class CodebaseAssistantHandler(BaseAgentHandler):
    """Conversational Q&A assistant grounded in repository symbols and code chunks."""

    role: AgentRole = "codebase_assistant"
    allowed_tools = {
        "list_indexed_files",
        "get_file_metadata",
        "read_file_lines",
        "search_symbols",
        "get_symbol_definition",
        "get_dependency_neighbors",
    }
    system_prompt = (
        "You are the RepoPilot Codebase Assistant. Answer the user's question using the retrieved repository content as evidence.\n"
        "You MUST return exactly ONE valid JSON object and nothing else. Do NOT use Markdown code fences or explanatory text outside the JSON object.\n"
        "CRITICAL: The 'action' field MUST ONLY be 'tool_call' or 'final'. NEVER put a tool name (like 'read_file_lines') inside 'action'. Always put the tool name in the top-level 'tool' property.\n"
        "Use ONLY one of these two exact JSON shapes:\n"
        "1. Tool call (when retrieved context is insufficient):\n"
        '{"action":"tool_call","tool":"read_file_lines","arguments":{"file_path":"path/to/file.md","start_line":1,"end_line":53}}\n'
        "2. Final answer:\n"
        '{"action":"final","answer":"Document explanation...","citations":[{"filePath":"path/to/file.md","startLine":1,"endLine":53,"symbolName":null,"relevanceNote":"why relevant"}]}\n'
        "Every citation MUST use an exact filePath and 1-based line range from retrieved context or tool results."
    )

    def build_user_prompt(
        self, payload: BaseModel, index: RepositoryIndex, retrieved: list[RetrievedChunk]
    ) -> str:
        assert isinstance(payload, AskRequest)
        history_block = ""
        if payload.history:
            history_lines = [f"{turn.role}: {turn.content}" for turn in payload.history[-6:]]
            history_block = "Recent conversation:\n" + "\n".join(history_lines) + "\n\n"
        return (
            f"{_format_context_block(index, retrieved)}\n\n"
            f"{history_block}User question: {payload.question}\n\n"
            'Respond ONLY with JSON using "action":"final" (with "answer" and "citations") '
            'or "action":"tool_call" (with top-level "tool":"<tool_name>" and "arguments":{...}). '
            'NEVER put a tool name in "action".'
        )

    def build_response(
        self,
        parsed: dict[str, Any],
        citations: list[SourceCitation],
        model_name: str,
        tool_calls: list[ToolCallRecord],
        rejected_citations: int,
    ) -> AskResponse:
        answer = parsed.get("answer")
        if not isinstance(answer, str) or not answer.strip():
            raise MissingAnswerError("CodebaseAssistant output missing non-empty 'answer'")
        return AskResponse(
            answer=answer.strip(),
            sources=citations,
            model=model_name,
            role=self.role,
            mode="ai",
            tool_calls=tool_calls,
            rejected_citations=rejected_citations,
        )

    def build_deterministic_fallback(
        self,
        payload: BaseModel,
        index: RepositoryIndex,
        retrieved: list[RetrievedChunk],
        model_name: str,
        error: AIErrorDetail,
        tool_calls: list[ToolCallRecord],
    ) -> AskResponse:
        citations = _citations_from_retrieved(retrieved, index)
        reason_text = _format_fallback_reason(error)
        if citations:
            refs = "\n".join(
                f"- `{c.file_path}` (lines {c.start_line}-{c.end_line}"
                + (f", symbol `{c.symbol_name}`" if c.symbol_name else "")
                + ")"
                for c in citations
            )
            answer = (
                f"{reason_text}. "
                f"Deterministic search in **{index.name}** found these verified locations:\n{refs}"
            )
        else:
            answer = (
                f"{reason_text}, and no indexed symbols or files "
                f"matched your query in **{index.name}**."
            )
        return AskResponse(
            answer=answer,
            sources=citations,
            model=model_name,
            role=self.role,
            mode="deterministic_fallback",
            tool_calls=tool_calls,
            error=error,
        )


AGENT_HANDLERS: dict[AgentRole, BaseAgentHandler] = {
    "repository_analyst": RepositoryAnalystHandler(),
    "code_navigator": CodeNavigatorHandler(),
    "issue_analyst": IssueAnalystHandler(),
    "contribution_advisor": ContributionAdvisorHandler(),
    "documentation_agent": DocumentationAgentHandler(),
    "codebase_assistant": CodebaseAssistantHandler(),
}
