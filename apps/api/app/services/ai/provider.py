"""Provider abstraction for local LLM chat and embedding runtimes (Ollama)."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.services.ai.exceptions import (
    MalformedModelOutputError,
    ModelNotFoundError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)


class ProviderMessage(BaseModel):
    """A single chat message exchanged with an LLM provider."""

    role: str
    content: str


class ProviderHealth(BaseModel):
    """Health and model inventory reported by an LLM provider."""

    reachable: bool
    models: list[str] = Field(default_factory=list)
    message: str


class LLMProvider(ABC):
    """Abstract interface for configurable local chat and embedding providers."""

    @abstractmethod
    async def list_models(self) -> list[str]:
        """Return the list of locally available model names."""

    @abstractmethod
    async def check_health(self) -> ProviderHealth:
        """Check whether the provider is reachable and list available models."""

    @abstractmethod
    async def chat(
        self,
        messages: list[ProviderMessage],
        model: str | None = None,
        json_mode: bool = False,
        temperature: float = 0.1,
    ) -> str:
        """Run a chat completion and return the assistant text content."""

    @abstractmethod
    async def embed(
        self,
        texts: list[str],
        model: str | None = None,
    ) -> list[list[float]]:
        """Generate embedding vectors for the given input texts."""


class OllamaProvider(LLMProvider):
    """Ollama HTTP API provider with timeouts, model checks, and error mapping."""

    def __init__(
        self,
        base_url: str = "http://localhost:11434",
        default_chat_model: str = "qwen2.5-coder:7b",
        default_embed_model: str = "embeddinggemma",
        timeout_seconds: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.default_chat_model = default_chat_model
        self.default_embed_model = default_embed_model
        self.timeout_seconds = timeout_seconds
        self._transport = transport

    def _build_client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            base_url=self.base_url,
            timeout=httpx.Timeout(self.timeout_seconds),
            transport=self._transport,
        )

    async def _request_json(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
        requested_model: str | None = None,
    ) -> dict[str, Any]:
        try:
            async with self._build_client() as client:
                response = await client.request(method, path, json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderTimeoutError(
                f"Ollama request to {path} timed out after {self.timeout_seconds}s"
            ) from exc
        except httpx.HTTPError as exc:
            raise ProviderUnavailableError(
                f"Ollama is unreachable at {self.base_url}: {exc}"
            ) from exc

        if response.status_code == 404:
            detail = response.text
            if requested_model:
                raise ModelNotFoundError(
                    f"Model '{requested_model}' is not available in Ollama: {detail}"
                )
            raise ProviderUnavailableError(f"Ollama endpoint {path} returned HTTP 404")

        if response.status_code >= 400:
            body_text = response.text
            if "not found" in body_text.lower() and requested_model:
                raise ModelNotFoundError(
                    f"Model '{requested_model}' was not found in Ollama: {body_text}"
                )
            raise ProviderUnavailableError(
                f"Ollama returned HTTP {response.status_code} for {path}: {body_text}"
            )

        try:
            data = response.json()
        except ValueError as exc:
            raise MalformedModelOutputError(
                f"Ollama returned invalid JSON from {path}"
            ) from exc

        if not isinstance(data, dict):
            raise MalformedModelOutputError(
                f"Ollama returned unexpected payload type from {path}: {type(data).__name__}"
            )
        return data

    async def list_models(self) -> list[str]:
        data = await self._request_json("GET", "/api/tags")
        raw_models = data.get("models")
        if not isinstance(raw_models, list):
            raise MalformedModelOutputError("Ollama /api/tags missing 'models' list")
        names: list[str] = []
        for item in raw_models:
            if isinstance(item, dict):
                name = item.get("name")
                if isinstance(name, str) and name:
                    names.append(name)
        return names

    async def check_health(self) -> ProviderHealth:
        try:
            models = await self.list_models()
            return ProviderHealth(
                reachable=True,
                models=models,
                message=f"Connected ({len(models)} model(s) available)",
            )
        except ProviderUnavailableError as exc:
            return ProviderHealth(reachable=False, models=[], message=str(exc))
        except ProviderTimeoutError as exc:
            return ProviderHealth(reachable=False, models=[], message=str(exc))
        except MalformedModelOutputError as exc:
            return ProviderHealth(reachable=False, models=[], message=str(exc))

    async def chat(
        self,
        messages: list[ProviderMessage],
        model: str | None = None,
        json_mode: bool = False,
        temperature: float = 0.1,
    ) -> str:
        target_model = model or self.default_chat_model
        payload: dict[str, Any] = {
            "model": target_model,
            "messages": [m.model_dump() for m in messages],
            "stream": False,
            "options": {"temperature": temperature},
        }
        if json_mode:
            payload["format"] = "json"

        data = await self._request_json(
            "POST",
            "/api/chat",
            payload=payload,
            requested_model=target_model,
        )
        message_obj = data.get("message")
        if not isinstance(message_obj, dict) or not isinstance(message_obj.get("content"), str):
            raise MalformedModelOutputError(
                "Ollama /api/chat response missing 'message.content' string"
            )
        return message_obj["content"]

    async def embed(
        self,
        texts: list[str],
        model: str | None = None,
    ) -> list[list[float]]:
        if not texts:
            return []
        target_model = model or self.default_embed_model
        data = await self._request_json(
            "POST",
            "/api/embed",
            payload={"model": target_model, "input": texts},
            requested_model=target_model,
        )
        embeddings = data.get("embeddings")
        if not isinstance(embeddings, list) or len(embeddings) != len(texts):
            raise MalformedModelOutputError(
                "Ollama /api/embed response missing matching 'embeddings' list"
            )
        validated: list[list[float]] = []
        for vec in embeddings:
            if not isinstance(vec, list) or not all(isinstance(x, (int, float)) for x in vec):
                raise MalformedModelOutputError("Ollama /api/embed returned non-numeric vector")
            validated.append([float(x) for x in vec])
        return validated
