"""FastAPI application factory for RepoPilot."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import Settings, get_settings
from app.database.session import create_db_engine, init_db, make_session_factory
from app.routers import ai, health, repositories
from app.services.ai.orchestrator import AgentOrchestrator
from app.services.ai.provider import LLMProvider, OllamaProvider
from app.services.ai.retrieval import RepositoryRetriever


def create_app(
    settings: Settings | None = None,
    ai_provider: LLMProvider | None = None,
) -> FastAPI:
    """Create and configure the RepoPilot FastAPI application."""
    cfg = settings or get_settings()
    engine = create_db_engine(cfg.database_url)
    init_db(engine)

    provider = ai_provider or OllamaProvider(
        base_url=cfg.ollama_base_url,
        default_chat_model=cfg.ollama_chat_model,
        default_embed_model=cfg.ollama_embed_model,
        timeout_seconds=cfg.ollama_timeout_seconds,
    )
    retriever = RepositoryRetriever(provider=provider)
    orchestrator = AgentOrchestrator(
        provider=provider,
        retriever=retriever,
        default_chat_model=cfg.ollama_chat_model,
        default_embed_model=cfg.ollama_embed_model,
        max_steps=cfg.ai_max_agent_steps,
        enable_ai=cfg.enable_ai,
    )

    app = FastAPI(title="RepoPilot API", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.state.settings = cfg
    app.state.db_engine = engine
    app.state.session_factory = make_session_factory(engine)
    app.state.ai_provider = provider
    app.state.ai_retriever = retriever
    app.state.ai_orchestrator = orchestrator

    app.include_router(health.router)
    app.include_router(repositories.router)
    app.include_router(repositories.workspace_router)
    app.include_router(ai.router)

    return app


app = create_app()
