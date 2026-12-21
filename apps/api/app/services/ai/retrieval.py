"""Hybrid repository retriever using embeddings + deterministic symbol/metadata scoring."""

from __future__ import annotations

import math
import re

from pydantic import BaseModel

from app.services.ai.chunking import RepositoryChunk
from app.services.ai.exceptions import AIServiceError
from app.services.ai.provider import LLMProvider

_TOKEN_RE = re.compile(r"[A-Za-z0-9_]+")


def _tokenize(text: str) -> set[str]:
    return {tok.lower() for tok in _TOKEN_RE.findall(text) if len(tok) >= 2}


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def _deterministic_score(query_tokens: set[str], chunk: RepositoryChunk) -> float:
    """Compute a deterministic relevance score from symbols, file path, imports, and content."""
    if not query_tokens:
        return 0.0

    path_tokens = _tokenize(chunk.file_path)
    symbol_tokens = _tokenize(" ".join(chunk.symbol_names))
    import_tokens = _tokenize(" ".join(chunk.imports))
    content_tokens = _tokenize(chunk.content)

    path_hits = len(query_tokens & path_tokens)
    symbol_hits = len(query_tokens & symbol_tokens)
    import_hits = len(query_tokens & import_tokens)
    content_hits = len(query_tokens & content_tokens)

    weighted = (symbol_hits * 3.0) + (path_hits * 2.5) + (import_hits * 1.5) + (content_hits * 1.0)
    return weighted / (len(query_tokens) * 3.0)


class RetrievedChunk(BaseModel):
    """A retrieved chunk paired with its combined relevance score."""

    chunk: RepositoryChunk
    score: float
    used_embeddings: bool = False


class RepositoryRetriever:
    """Retrieves relevant repository chunks using embeddings when available, or deterministic fallback."""

    def __init__(self, provider: LLMProvider | None = None) -> None:
        self.provider = provider

    async def attach_embeddings(
        self,
        chunks: list[RepositoryChunk],
        embed_model: str | None = None,
    ) -> bool:
        """Attempt to populate embeddings on chunks; returns False if Ollama is unavailable."""
        if self.provider is None or not chunks:
            return False
        texts = [
            f"File: {c.file_path}\nLanguage: {c.language}\nSymbols: {', '.join(c.symbol_names)}\n{c.content}"
            for c in chunks
        ]
        try:
            vectors = await self.provider.embed(texts, model=embed_model)
        except AIServiceError:
            return False

        for chunk, vec in zip(chunks, vectors):
            chunk.embedding = vec
        return True

    async def retrieve(
        self,
        query: str,
        chunks: list[RepositoryChunk],
        top_k: int = 6,
        embed_model: str | None = None,
    ) -> list[RetrievedChunk]:
        """Rank chunks using hybrid embedding + deterministic symbol/metadata scoring."""
        if not chunks:
            return []

        query_tokens = _tokenize(query)
        query_vector: list[float] | None = None
        if self.provider is not None and any(c.embedding is not None for c in chunks):
            try:
                vectors = await self.provider.embed([query], model=embed_model)
                if vectors:
                    query_vector = vectors[0]
            except AIServiceError:
                query_vector = None

        scored: list[RetrievedChunk] = []
        for chunk in chunks:
            det_score = _deterministic_score(query_tokens, chunk)
            used_emb = False
            final_score = det_score
            if query_vector is not None and chunk.embedding is not None:
                emb_score = max(0.0, _cosine_similarity(query_vector, chunk.embedding))
                final_score = (0.6 * emb_score) + (0.4 * det_score)
                used_emb = True
            scored.append(
                RetrievedChunk(chunk=chunk, score=round(final_score, 4), used_embeddings=used_emb)
            )

        scored.sort(key=lambda item: item.score, reverse=True)
        return scored[:top_k]
