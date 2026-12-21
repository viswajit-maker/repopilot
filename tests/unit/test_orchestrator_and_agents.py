"""Unit tests for AgentOrchestrator and all six agent handlers."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

from app.schemas.ai import (
    AskRequest,
    ContributionRequest,
    DocumentationRequest,
    IssueAnalysisRequest,
    NavigateRequest,
)
from app.services.ai.agents import AGENT_HANDLERS
from app.services.ai.chunking import chunk_repository
from app.services.ai.exceptions import ProviderTimeoutError, ProviderUnavailableError
from app.services.ai.orchestrator import AgentOrchestrator
from app.services.ai.provider import LLMProvider, ProviderHealth, ProviderMessage
from app.services.ai.retrieval import RepositoryRetriever
from repopilot_core.indexer import index_repository


class _ScriptedProvider(LLMProvider):
    def __init__(self, responses: list[str] | Exception) -> None:
        self._responses = responses
        self._idx = 0

    async def list_models(self) -> list[str]:
        return ["qwen2.5-coder:7b"]

    async def check_health(self) -> ProviderHealth:
        return ProviderHealth(reachable=True, models=["qwen2.5-coder:7b"], message="ok")

    async def chat(
        self,
        messages: list[ProviderMessage],
        model: str | None = None,
        json_mode: bool = False,
        temperature: float = 0.1,
    ) -> str:
        if isinstance(self._responses, Exception):
            raise self._responses
        reply = self._responses[min(self._idx, len(self._responses) - 1)]
        self._idx += 1
        return reply

    async def embed(self, texts: list[str], model: str | None = None) -> list[list[float]]:
        return [[1.0, 0.0] for _ in texts]


def _make_sample_repo(tmp_path: Path):
    (tmp_path / "engine.py").write_text(
        "def start_engine(port: int) -> str:\n    return f'listening:{port}'\n",
        encoding="utf-8",
    )
    index = index_repository("repo-1", "demo", tmp_path)
    chunks = chunk_repository(index)
    return index, chunks


def test_orchestrator_executes_read_only_tool_and_validates_citations(tmp_path: Path) -> None:
    index, chunks = _make_sample_repo(tmp_path)
    tool_step = json.dumps(
        {
            "action": "tool_call",
            "tool": "get_symbol_definition",
            "arguments": {"symbol_name": "start_engine"},
        }
    )
    final_step = json.dumps(
        {
            "action": "final",
            "answer": "The entry point is `start_engine` in `engine.py`.",
            "citations": [
                {
                    "filePath": "engine.py",
                    "startLine": 1,
                    "endLine": 2,
                    "symbolName": "start_engine",
                    "relevanceNote": "Entry point definition",
                },
                {
                    "filePath": "fake_hallucinated.py",
                    "startLine": 1,
                    "endLine": 5,
                    "relevanceNote": "Hallucinated file",
                },
            ],
        }
    )

    provider = _ScriptedProvider([tool_step, final_step])
    orchestrator = AgentOrchestrator(provider=provider, retriever=RepositoryRetriever(provider))
    result = asyncio.run(
        orchestrator.run(
            handler=AGENT_HANDLERS["codebase_assistant"],
            payload=AskRequest(question="Where is start_engine?"),
            query_text="start_engine",
            index=index,
            chunks=chunks,
        )
    )

    assert result.mode == "ai"
    assert len(result.tool_calls) == 1
    assert result.tool_calls[0].tool_name == "get_symbol_definition"
    assert result.tool_calls[0].success is True
    assert result.rejected_citations == 1
    assert len(result.sources) == 1
    assert result.sources[0].file_path == "engine.py"


def test_orchestrator_handles_malformed_output_gracefully(tmp_path: Path) -> None:
    index, chunks = _make_sample_repo(tmp_path)
    provider = _ScriptedProvider(["not valid json at all"])
    orchestrator = AgentOrchestrator(provider=provider, retriever=RepositoryRetriever(provider))
    res = asyncio.run(
        orchestrator.run(
            handler=AGENT_HANDLERS["repository_analyst"],
            payload=AskRequest(question="Summarize repo", role="repository_analyst"),
            query_text="Summarize repo",
            index=index,
            chunks=chunks,
        )
    )

    assert res.mode == "deterministic_fallback"
    assert res.error is not None
    assert res.error.code == "invalid_json"
    assert res.error.fallback_used is True


def test_orchestrator_parses_markdown_fenced_nested_json(tmp_path: Path) -> None:
    index, chunks = _make_sample_repo(tmp_path)
    fenced = (
        "Here is the response:\n"
        "```json\n"
        "{\n"
        '  "action": "final",\n'
        '  "answer": "`start_engine` initializes the server on the given port.",\n'
        '  "citations": [\n'
        "    {\n"
        '      "filePath": "engine.py",\n'
        '      "startLine": 1,\n'
        '      "endLine": 2,\n'
        '      "symbolName": "start_engine",\n'
        '      "relevanceNote": "Defines start_engine"\n'
        "    }\n"
        "  ]\n"
        "}\n"
        "```"
    )
    provider = _ScriptedProvider([fenced])
    orchestrator = AgentOrchestrator(provider=provider, retriever=RepositoryRetriever(provider))
    res = asyncio.run(
        orchestrator.run(
            handler=AGENT_HANDLERS["codebase_assistant"],
            payload=AskRequest(question="What does start_engine do?"),
            query_text="start_engine",
            index=index,
            chunks=chunks,
        )
    )
    assert res.mode == "ai"
    assert "start_engine" in res.answer
    assert len(res.sources) == 1
    assert res.sources[0].symbol_name == "start_engine"


def test_orchestrator_distinguishes_empty_missing_answer_and_invalid_action(tmp_path: Path) -> None:
    index, chunks = _make_sample_repo(tmp_path)

    # 1. Empty model response
    empty_orch = AgentOrchestrator(
        provider=_ScriptedProvider(["   "]),
        retriever=RepositoryRetriever(_ScriptedProvider(["   "])),
    )
    empty_res = asyncio.run(
        empty_orch.run(
            handler=AGENT_HANDLERS["codebase_assistant"],
            payload=AskRequest(question="Hello"),
            query_text="Hello",
            index=index,
            chunks=chunks,
        )
    )
    assert empty_res.mode == "deterministic_fallback"
    assert empty_res.error is not None
    assert empty_res.error.code == "empty_output"
    assert "Ollama runtime is unavailable" not in empty_res.answer

    # 2. Missing answer in action=final
    missing_payload = json.dumps({"action": "final", "answer": "   ", "citations": []})
    missing_orch = AgentOrchestrator(
        provider=_ScriptedProvider([missing_payload]),
        retriever=RepositoryRetriever(_ScriptedProvider([missing_payload])),
    )
    missing_res = asyncio.run(
        missing_orch.run(
            handler=AGENT_HANDLERS["codebase_assistant"],
            payload=AskRequest(question="Hello"),
            query_text="Hello",
            index=index,
            chunks=chunks,
        )
    )
    assert missing_res.mode == "deterministic_fallback"
    assert missing_res.error is not None
    assert missing_res.error.code == "missing_answer"
    assert "Ollama runtime is unavailable" not in missing_res.answer

    # 3. Unknown action value
    bad_action_payload = json.dumps({"action": "unknown_op", "answer": "hi", "citations": []})
    action_orch = AgentOrchestrator(
        provider=_ScriptedProvider([bad_action_payload]),
        retriever=RepositoryRetriever(_ScriptedProvider([bad_action_payload])),
    )
    action_res = asyncio.run(
        action_orch.run(
            handler=AGENT_HANDLERS["codebase_assistant"],
            payload=AskRequest(question="Hello"),
            query_text="Hello",
            index=index,
            chunks=chunks,
        )
    )
    assert action_res.mode == "deterministic_fallback"
    assert action_res.error is not None
    assert action_res.error.code == "invalid_action"
    assert "Ollama runtime is unavailable" not in action_res.answer


def test_orchestrator_normalizes_missing_action_with_valid_answer_and_rejects_untyped_tool(tmp_path: Path) -> None:
    index, chunks = _make_sample_repo(tmp_path)

    # Missing action but valid non-empty answer -> safely normalized to action="final"
    no_action_payload = json.dumps(
        {
            "answer": "`start_engine` binds to the specified port.",
            "citations": [
                {
                    "filePath": "engine.py",
                    "startLine": 1,
                    "endLine": 2,
                    "symbolName": "start_engine",
                    "relevanceNote": "Engine startup",
                }
            ],
        }
    )
    provider = _ScriptedProvider([no_action_payload])
    orch = AgentOrchestrator(provider=provider, retriever=RepositoryRetriever(provider))
    res = asyncio.run(
        orch.run(
            handler=AGENT_HANDLERS["codebase_assistant"],
            payload=AskRequest(question="What does start_engine do?"),
            query_text="start_engine",
            index=index,
            chunks=chunks,
        )
    )
    assert res.mode == "ai"
    assert "start_engine" in res.answer
    assert len(res.sources) == 1

    # Untyped tool-call-like object without action -> never converted to final answer
    untyped_tool = json.dumps({"tool": "read_file_lines", "arguments": {"file_path": "engine.py"}, "answer": "partial"})
    bad_orch = AgentOrchestrator(
        provider=_ScriptedProvider([untyped_tool]),
        retriever=RepositoryRetriever(_ScriptedProvider([untyped_tool])),
    )
    bad_res = asyncio.run(
        bad_orch.run(
            handler=AGENT_HANDLERS["codebase_assistant"],
            payload=AskRequest(question="Read engine.py"),
            query_text="engine.py",
            index=index,
            chunks=chunks,
        )
    )
    assert bad_res.mode == "deterministic_fallback"
    assert bad_res.error is not None
    assert bad_res.error.code == "invalid_action"


def test_orchestrator_rejects_tool_name_in_action_and_missing_tool_property(tmp_path: Path) -> None:
    index, chunks = _make_sample_repo(tmp_path)

    # Regression 1: tool name placed in 'action' instead of top-level 'tool'
    tool_in_action = json.dumps(
        {
            "action": "read_file_lines",
            "arguments": {"file_path": "engine.py", "start_line": 1, "end_line": 2},
        }
    )
    orch_1 = AgentOrchestrator(
        provider=_ScriptedProvider([tool_in_action]),
        retriever=RepositoryRetriever(_ScriptedProvider([tool_in_action])),
    )
    res_1 = asyncio.run(
        orch_1.run(
            handler=AGENT_HANDLERS["codebase_assistant"],
            payload=AskRequest(question="Read engine.py"),
            query_text="engine.py",
            index=index,
            chunks=chunks,
        )
    )
    assert res_1.mode == "deterministic_fallback"
    assert res_1.error is not None
    assert res_1.error.code == "invalid_action"
    assert "read_file_lines" in res_1.error.message

    # Regression 2: action='tool_call' but missing top-level 'tool' property
    missing_tool_prop = json.dumps(
        {
            "action": "tool_call",
            "arguments": {"file_path": "engine.py", "start_line": 1, "end_line": 2},
        }
    )
    orch_2 = AgentOrchestrator(
        provider=_ScriptedProvider([missing_tool_prop]),
        retriever=RepositoryRetriever(_ScriptedProvider([missing_tool_prop])),
    )
    res_2 = asyncio.run(
        orch_2.run(
            handler=AGENT_HANDLERS["codebase_assistant"],
            payload=AskRequest(question="Read engine.py"),
            query_text="engine.py",
            index=index,
            chunks=chunks,
        )
    )
    assert res_2.mode == "deterministic_fallback"
    assert res_2.error is not None
    assert res_2.error.code == "invalid_action"
    assert "missing non-empty string 'tool' name" in res_2.error.message


def test_all_six_handlers_work_deterministically_when_ollama_unavailable(tmp_path: Path) -> None:
    index, chunks = _make_sample_repo(tmp_path)
    provider = _ScriptedProvider(ProviderUnavailableError("connection refused"))
    orchestrator = AgentOrchestrator(provider=provider, retriever=RepositoryRetriever(provider))

    cases = [
        ("repository_analyst", AskRequest(question="Overview", role="repository_analyst"), "Overview"),
        ("code_navigator", NavigateRequest(query="start_engine"), "start_engine"),
        ("issue_analyst", IssueAnalysisRequest(issue_title="Engine fails on port 0"), "Engine port"),
        ("contribution_advisor", ContributionRequest(focus_area="testing"), "testing"),
        ("documentation_agent", DocumentationRequest(section="architecture"), "architecture"),
        ("codebase_assistant", AskRequest(question="How does start_engine work?"), "start_engine"),
    ]

    for role, payload, query in cases:
        res = asyncio.run(
            orchestrator.run(
                handler=AGENT_HANDLERS[role],  # type: ignore[index]
                payload=payload,
                query_text=query,
                index=index,
                chunks=chunks,
            )
        )
        assert res.mode == "deterministic_fallback"
        assert res.error is not None
        assert res.error.code == "ollama_unavailable"
        assert len(res.sources) >= 1
        assert res.sources[0].file_path == "engine.py"


def test_orchestrator_handles_timeout_with_fallback(tmp_path: Path) -> None:
    index, chunks = _make_sample_repo(tmp_path)
    provider = _ScriptedProvider(ProviderTimeoutError("timed out"))
    orchestrator = AgentOrchestrator(provider=provider, retriever=RepositoryRetriever(provider))
    res = asyncio.run(
        orchestrator.run(
            handler=AGENT_HANDLERS["code_navigator"],
            payload=NavigateRequest(query="start_engine"),
            query_text="start_engine",
            index=index,
            chunks=chunks,
        )
    )
    assert res.mode == "deterministic_fallback"
    assert res.error is not None
    assert res.error.code == "timeout"
