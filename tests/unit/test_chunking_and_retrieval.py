"""Unit tests for repository-aware chunking and hybrid/deterministic retrieval."""

from __future__ import annotations

import asyncio
from pathlib import Path

from app.services.ai.chunking import chunk_repository
from app.services.ai.exceptions import ProviderUnavailableError
from app.services.ai.provider import LLMProvider, ProviderHealth, ProviderMessage
from app.services.ai.retrieval import RepositoryRetriever
from repopilot_core.indexer import index_repository


class _OfflineProvider(LLMProvider):
    async def list_models(self) -> list[str]:
        raise ProviderUnavailableError("offline")

    async def check_health(self) -> ProviderHealth:
        return ProviderHealth(reachable=False, models=[], message="offline")

    async def chat(self, messages: list[ProviderMessage], model: str | None = None, json_mode: bool = False, temperature: float = 0.1) -> str:
        raise ProviderUnavailableError("offline")

    async def embed(self, texts: list[str], model: str | None = None) -> list[list[float]]:
        raise ProviderUnavailableError("offline")


def test_chunk_repository_aligns_to_symbols_and_strips_secrets(tmp_path: Path) -> None:
    (tmp_path / "auth.py").write_text(
        'API_KEY = "super_secret_value"\n\n'
        "def verify_token(token: str) -> bool:\n"
        "    return bool(token)\n",
        encoding="utf-8",
    )
    index = index_repository("repo-1", "demo", tmp_path)
    chunks = chunk_repository(index, strip_secrets_flag=True)

    assert len(chunks) == 1
    assert chunks[0].symbol_names == ["verify_token"]
    assert chunks[0].start_line == 3
    assert chunks[0].end_line == 4


def test_retriever_falls_back_deterministically_when_ollama_offline(tmp_path: Path) -> None:
    (tmp_path / "billing.py").write_text(
        "def calculate_invoice(amount: int) -> int:\n    return amount * 2\n",
        encoding="utf-8",
    )
    (tmp_path / "readme.md").write_text("# General Notes\nNothing about math.\n", encoding="utf-8")

    index = index_repository("repo-1", "demo", tmp_path)
    chunks = chunk_repository(index)

    retriever = RepositoryRetriever(provider=_OfflineProvider())
    attached = asyncio.run(retriever.attach_embeddings(chunks))
    assert attached is False

    results = asyncio.run(retriever.retrieve("calculate_invoice billing", chunks, top_k=2))
    assert len(results) == 2
    assert results[0].chunk.file_path == "billing.py"
    assert results[0].used_embeddings is False
