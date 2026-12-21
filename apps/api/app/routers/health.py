"""Health and AI runtime status endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.schemas.ai import AIHealthResponse

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check() -> dict[str, str]:
    """Basic backend liveness check matching frontend apiClient.ts."""
    return {"status": "ok"}


@router.get("/api/v1/ai/health", response_model=AIHealthResponse)
async def ai_health_check(request: Request) -> AIHealthResponse:
    """Report AI enablement, Ollama reachability, and available local models."""
    settings = request.app.state.settings
    provider = request.app.state.ai_provider
    if not settings.enable_ai:
        return AIHealthResponse(
            ai_enabled=False,
            ollama_reachable=False,
            ollama_base_url=settings.ollama_base_url,
            configured_chat_model=settings.ollama_chat_model,
            configured_embed_model=settings.ollama_embed_model,
            available_models=[],
            message="AI subsystem is disabled via ENABLE_AI=false.",
        )

    health = await provider.check_health()
    return AIHealthResponse(
        ai_enabled=True,
        ollama_reachable=health.reachable,
        ollama_base_url=settings.ollama_base_url,
        configured_chat_model=settings.ollama_chat_model,
        configured_embed_model=settings.ollama_embed_model,
        available_models=health.models,
        message=health.message,
    )
