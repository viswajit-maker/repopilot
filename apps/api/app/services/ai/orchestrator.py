"""Single controlled agent orchestrator for the RepoPilot AI subsystem."""

from __future__ import annotations

import json
import logging
from typing import Any

from pydantic import BaseModel

from app.schemas.ai import AIErrorDetail, ToolCallRecord
from app.services.ai.agents import BaseAgentHandler
from app.services.ai.chunking import RepositoryChunk, strip_secrets
from app.services.ai.exceptions import (
    EmptyModelOutputError,
    InvalidActionError,
    InvalidJSONOutputError,
    MalformedModelOutputError,
    MissingAnswerError,
    ModelNotFoundError,
    ProviderTimeoutError,
    ProviderUnavailableError,
    ToolExecutionError,
)
from app.services.ai.provider import LLMProvider, ProviderMessage
from app.services.ai.retrieval import RepositoryRetriever
from app.services.ai.tools import ReadOnlyToolRegistry
from app.services.ai.validation import validate_citations
from repopilot_core.models import RepositoryIndex

logger = logging.getLogger("repopilot.ai.orchestrator")


def _strip_markdown_fences(text: str) -> str:
    """Remove outer Markdown code fences if present without fragile regexes."""
    stripped = text.strip()
    if not stripped.startswith("```"):
        return stripped

    lines = stripped.splitlines()
    if lines and lines[0].lstrip().startswith("```"):
        lines = lines[1:]
    if lines and lines[-1].strip() == "```":
        lines = lines[:-1]
    return "\n".join(lines).strip()


def _find_balanced_json_object(text: str) -> str | None:
    """Extract the first balanced top-level JSON object while respecting string escapes."""
    start = text.find("{")
    if start == -1:
        return None

    depth = 0
    in_string = False
    escaped = False

    for idx in range(start, len(text)):
        ch = text[idx]
        if in_string:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_string = False
            continue

        if ch == '"':
            in_string = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return text[start : idx + 1]
    return None


def extract_json_object(raw_text: str) -> dict[str, Any]:
    """Parse a JSON object from plain text, Markdown fences, or mixed prose."""
    if not isinstance(raw_text, str) or not raw_text.strip():
        raise EmptyModelOutputError("Model returned an empty response")

    candidate = _strip_markdown_fences(raw_text)
    if not candidate:
        raise EmptyModelOutputError("Model returned an empty code fence")

    parsed: Any = None
    try:
        parsed = json.loads(candidate)
    except ValueError:
        balanced = _find_balanced_json_object(candidate)
        if balanced is None:
            raise InvalidJSONOutputError("Model output did not contain a valid JSON object")
        try:
            parsed = json.loads(balanced)
        except ValueError as exc:
            raise InvalidJSONOutputError(f"Model returned invalid JSON: {exc}") from exc

    if not isinstance(parsed, dict):
        raise InvalidJSONOutputError(
            f"Expected JSON object from model, got {type(parsed).__name__}"
        )
    return parsed


def normalize_model_response(parsed: dict[str, Any]) -> dict[str, Any]:
    """Normalize and validate the parsed JSON object against the agent action contract.

    - action == 'tool_call': requires valid tool name and dict arguments (if provided).
    - action == 'final': preserved for downstream citation & payload validation.
    - action is None: safely normalized to 'final' ONLY when a non-empty 'answer'
      (or 'summary'/'content') exists and no tool-call keys are present.
    - Any other action value or invalid tool call is rejected with InvalidActionError.
    """
    action = parsed.get("action")

    if action == "tool_call":
        tool_name = parsed.get("tool")
        arguments = parsed.get("arguments")
        if not isinstance(tool_name, str) or not tool_name.strip():
            raise InvalidActionError("tool_call missing non-empty string 'tool' name")
        if arguments is not None and not isinstance(arguments, dict):
            raise InvalidActionError("tool_call 'arguments' must be a JSON object")
        return parsed

    if action == "final":
        return parsed

    if action is None:
        # Never convert an invalid or untyped tool call into a final answer.
        if "tool" in parsed or "tool_call" in parsed or "arguments" in parsed:
            raise InvalidActionError(
                "Missing 'action' on tool-call-like response; expected action='tool_call'"
            )
        answer_val = parsed.get("answer")
        summary_val = parsed.get("summary")
        content_val = parsed.get("content")
        has_answer = isinstance(answer_val, str) and bool(answer_val.strip())
        has_summary = isinstance(summary_val, str) and bool(summary_val.strip())
        has_content = isinstance(content_val, str) and bool(content_val.strip())
        if has_answer or has_summary or has_content:
            normalized = dict(parsed)
            normalized["action"] = "final"
            return normalized
        raise InvalidActionError(
            "Missing 'action' field and no non-empty 'answer' provided"
        )

    raise InvalidActionError(
        f"Unsupported action value {action!r}; expected 'tool_call' or 'final'"
    )


class AgentOrchestrator:
    """Controlled orchestrator managing retrieval, read-only tools, and citation validation."""

    def __init__(
        self,
        provider: LLMProvider,
        retriever: RepositoryRetriever,
        default_chat_model: str = "qwen2.5-coder:7b",
        default_embed_model: str = "embeddinggemma",
        max_steps: int = 4,
        enable_ai: bool = True,
    ) -> None:
        self.provider = provider
        self.retriever = retriever
        self.default_chat_model = default_chat_model
        self.default_embed_model = default_embed_model
        self.max_steps = max(1, max_steps)
        self.enable_ai = enable_ai

    async def run(
        self,
        handler: BaseAgentHandler,
        payload: BaseModel,
        query_text: str,
        index: RepositoryIndex,
        chunks: list[RepositoryChunk],
        chat_model: str | None = None,
        embed_model: str | None = None,
    ) -> BaseModel:
        """Execute an agent handler with bounded tool steps and strict citation validation."""
        target_model = chat_model or self.default_chat_model
        target_embed_model = embed_model or self.default_embed_model

        retrieved = await self.retriever.retrieve(
            query=query_text,
            chunks=chunks,
            top_k=6,
            embed_model=target_embed_model,
        )
        tool_calls: list[ToolCallRecord] = []

        if not self.enable_ai:
            error = AIErrorDetail(
                code="ai_disabled",
                message="AI runtime is disabled by configuration.",
                fallback_used=True,
            )
            logger.info(
                "ai_fallback role=%s model=%s reason=%s",
                handler.role,
                target_model,
                error.code,
            )
            return handler.build_deterministic_fallback(
                payload=payload,
                index=index,
                retrieved=retrieved,
                model_name=target_model,
                error=error,
                tool_calls=tool_calls,
            )

        registry = ReadOnlyToolRegistry(index)
        allowed_tool_list = [
            {"name": t.name, "description": t.description, "parameters": t.parameters_schema}
            for t in registry.list_tools(handler.allowed_tools)
        ]

        messages: list[ProviderMessage] = [
            ProviderMessage(
                role="system",
                content=(
                    f"{handler.system_prompt}\n\n"
                    f"Available read-only tools: {json.dumps(allowed_tool_list)}"
                ),
            ),
            ProviderMessage(
                role="user",
                content=handler.build_user_prompt(payload, index, retrieved),
            ),
        ]

        def _fallback(code: AIErrorDetail["code"], message: str) -> BaseModel:
            logger.warning(
                "ai_fallback role=%s model=%s fallback_reason=%s detail=%s",
                handler.role,
                target_model,
                code,
                message,
            )
            return handler.build_deterministic_fallback(
                payload=payload,
                index=index,
                retrieved=retrieved,
                model_name=target_model,
                error=AIErrorDetail(code=code, message=message, fallback_used=True),
                tool_calls=tool_calls,
            )

        try:
            for step in range(self.max_steps):
                raw_output = await self.provider.chat(
                    messages=messages,
                    model=target_model,
                    json_mode=True,
                )
                logger.debug(
                    "ollama_chat_returned role=%s model=%s step=%d chat_ok=True raw_len=%d",
                    handler.role,
                    target_model,
                    step,
                    len(raw_output) if isinstance(raw_output, str) else 0,
                )

                try:
                    parsed = extract_json_object(raw_output)
                    normalized = normalize_model_response(parsed)
                except MalformedModelOutputError as exc:
                    redacted_preview = strip_secrets(raw_output[:300]) if isinstance(raw_output, str) else ""
                    logger.warning(
                        "model_output_rejected role=%s model=%s step=%d error=%s raw_preview=%r",
                        handler.role,
                        target_model,
                        step,
                        exc,
                        redacted_preview,
                    )
                    if step == 0 and self.max_steps > 1:
                        messages.append(ProviderMessage(role="assistant", content=raw_output or ""))
                        messages.append(
                            ProviderMessage(
                                role="user",
                                content=(
                                    f"Schema error: {exc}. "
                                    'Return ONLY a single JSON object matching one of these exact shapes:\n'
                                    'Tool call: {"action":"tool_call","tool":"read_file_lines","arguments":{"file_path":"...","start_line":1,"end_line":53}}\n'
                                    'Final answer: {"action":"final","answer":"...","citations":[]}'
                                ),
                            )
                        )
                        continue
                    raise

                action = normalized.get("action")
                answer_val = normalized.get("answer")
                has_non_empty_answer = isinstance(answer_val, str) and bool(answer_val.strip())
                requested_tool = action == "tool_call"

                logger.debug(
                    "parsed_model_output role=%s model=%s step=%d json_ok=True keys=%s action=%r has_answer=%s tool_call=%s",
                    handler.role,
                    target_model,
                    step,
                    sorted(normalized.keys()),
                    action,
                    has_non_empty_answer,
                    requested_tool,
                )

                if action == "tool_call":
                    tool_name = normalized["tool"]
                    arguments = normalized.get("arguments")

                    try:
                        tool_result = registry.execute(
                            tool_name=tool_name,
                            arguments=arguments,
                            allowed_names=handler.allowed_tools,
                        )
                        tool_calls.append(
                            ToolCallRecord(
                                tool_name=tool_name,
                                arguments=arguments or {},
                                success=True,
                            )
                        )
                        messages.append(ProviderMessage(role="assistant", content=raw_output))
                        messages.append(
                            ProviderMessage(
                                role="user",
                                content=(
                                    f"Tool '{tool_name}' result:\n{json.dumps(tool_result)}\n\n"
                                    "Now respond with your final JSON object containing action='final', a thorough non-empty answer/summary, and verified citations."
                                ),
                            )
                        )
                        continue
                    except ToolExecutionError as exc:
                        tool_calls.append(
                            ToolCallRecord(
                                tool_name=tool_name,
                                arguments=arguments or {},
                                success=False,
                            )
                        )
                        messages.append(ProviderMessage(role="assistant", content=raw_output))
                        messages.append(
                            ProviderMessage(
                                role="user",
                                content=(
                                    f"Tool '{tool_name}' rejected: {exc}. "
                                    "Provide a final JSON response with action='final'."
                                ),
                            )
                        )
                        continue

                raw_citations = normalized.get("citations", [])
                if not isinstance(raw_citations, list):
                    raise MalformedModelOutputError("Model 'citations' field must be a list")

                validation = validate_citations(raw_citations, index)
                return handler.build_response(
                    parsed=normalized,
                    citations=validation.valid_citations,
                    model_name=target_model,
                    tool_calls=tool_calls,
                    rejected_citations=validation.rejected_count,
                )

            raise MalformedModelOutputError(
                f"Agent exceeded maximum allowed steps ({self.max_steps}) without a final response"
            )

        except ProviderUnavailableError as exc:
            return _fallback("ollama_unavailable", str(exc))
        except ModelNotFoundError as exc:
            return _fallback("model_unavailable", str(exc))
        except ProviderTimeoutError as exc:
            return _fallback("timeout", str(exc))
        except EmptyModelOutputError as exc:
            return _fallback("empty_output", str(exc))
        except InvalidJSONOutputError as exc:
            return _fallback("invalid_json", str(exc))
        except MissingAnswerError as exc:
            return _fallback("missing_answer", str(exc))
        except InvalidActionError as exc:
            return _fallback("invalid_action", str(exc))
        except MalformedModelOutputError as exc:
            return _fallback("malformed_output", str(exc))
