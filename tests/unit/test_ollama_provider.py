"""Unit tests for OllamaProvider with mocked HTTP transport."""

from __future__ import annotations

import asyncio
import json

import httpx
import pytest

from app.services.ai.exceptions import (
    MalformedModelOutputError,
    ModelNotFoundError,
    ProviderTimeoutError,
    ProviderUnavailableError,
)
from app.services.ai.provider import OllamaProvider, ProviderMessage


def test_ollama_chat_and_embed_success() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": "qwen2.5-coder:7b"}]})
        if request.url.path == "/api/chat":
            body = json.loads(request.content)
            assert body["model"] == "custom-coder:7b"
            return httpx.Response(200, json={"message": {"content": '{"answer": "ok"}'}})
        if request.url.path == "/api/embed":
            return httpx.Response(200, json={"embeddings": [[0.1, 0.2], [0.3, 0.4]]})
        return httpx.Response(404)

    provider = OllamaProvider(transport=httpx.MockTransport(handler))
    models = asyncio.run(provider.list_models())
    assert models == ["qwen2.5-coder:7b"]

    reply = asyncio.run(
        provider.chat([ProviderMessage(role="user", content="hi")], model="custom-coder:7b")
    )
    assert reply == '{"answer": "ok"}'

    vectors = asyncio.run(provider.embed(["a", "b"], model="embeddinggemma"))
    assert vectors == [[0.1, 0.2], [0.3, 0.4]]


def test_ollama_model_not_found_and_malformed_json() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/chat":
            return httpx.Response(404, text="model 'missing:latest' not found")
        if request.url.path == "/api/embed":
            return httpx.Response(200, text="not-json")
        return httpx.Response(500)

    provider = OllamaProvider(transport=httpx.MockTransport(handler))
    with pytest.raises(ModelNotFoundError):
        asyncio.run(provider.chat([ProviderMessage(role="user", content="hi")], model="missing:latest"))

    with pytest.raises(MalformedModelOutputError):
        asyncio.run(provider.embed(["hello"]))


def test_ollama_timeout_and_connection_error() -> None:
    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    def connect_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    timeout_provider = OllamaProvider(transport=httpx.MockTransport(timeout_handler))
    with pytest.raises(ProviderTimeoutError):
        asyncio.run(timeout_provider.chat([ProviderMessage(role="user", content="hi")]))

    down_provider = OllamaProvider(transport=httpx.MockTransport(connect_handler))
    with pytest.raises(ProviderUnavailableError):
        asyncio.run(down_provider.list_models())

    health = asyncio.run(down_provider.check_health())
    assert health.reachable is False
    assert health.models == []
