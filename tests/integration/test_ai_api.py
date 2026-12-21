"""Integration tests for FastAPI repository indexing and AI subsystem endpoints."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.services.ai.provider import OllamaProvider


def _create_sample_project(root: Path) -> None:
    (root / "src").mkdir(parents=True, exist_ok=True)
    (root / "src" / "auth.py").write_text(
        "def authenticate(user: str) -> bool:\n"
        "    return len(user) > 0\n",
        encoding="utf-8",
    )
    (root / "src" / "app.py").write_text(
        "from src.auth import authenticate\n\n"
        "def handle_login(username: str) -> str:\n"
        "    if authenticate(username):\n"
        "        return 'ok'\n"
        "    return 'denied'\n",
        encoding="utf-8",
    )


def test_full_api_flow_with_mocked_ollama(tmp_path: Path) -> None:
    repo_dir = tmp_path / "sample_repo"
    _create_sample_project(repo_dir)
    db_path = tmp_path / "test.db"

    def ollama_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": "qwen2.5-coder:7b"}, {"name": "embeddinggemma"}]})
        if request.url.path == "/api/embed":
            body = json.loads(request.content)
            inputs = body["input"]
            return httpx.Response(200, json={"embeddings": [[0.5, 0.5] for _ in inputs]})
        if request.url.path == "/api/chat":
            return httpx.Response(
                200,
                json={
                    "message": {
                        "content": json.dumps(
                            {
                                "action": "final",
                                "answer": "`handle_login` delegates credential checks to `authenticate`.",
                                "summary": "Login flow enters at `handle_login`.",
                                "entry_points": ["src/app.py:3-6 (handle_login)"],
                                "suspected_areas": ["src/auth.py"],
                                "investigation_steps": ["Check `authenticate` in `src/auth.py`."],
                                "recommended_tasks": ["Add unit tests for empty username in `src/auth.py`."],
                                "suggested_tests": ["test_authenticate_empty_user"],
                                "title": "Sample Repo Architecture",
                                "content": "# Architecture\n`handle_login` calls `authenticate`.",
                                "citations": [
                                    {
                                        "filePath": "src/app.py",
                                        "startLine": 3,
                                        "endLine": 6,
                                        "symbolName": "handle_login",
                                        "relevanceNote": "Handles login",
                                    }
                                ],
                            }
                        )
                    }
                },
            )
        return httpx.Response(404)

    settings = Settings(database_url=f"sqlite:///{db_path}")
    provider = OllamaProvider(transport=httpx.MockTransport(ollama_handler))
    app = create_app(settings=settings, ai_provider=provider)
    client = TestClient(app)

    assert client.get("/health").status_code == 200
    ai_health = client.get("/api/v1/ai/health")
    assert ai_health.status_code == 200
    assert ai_health.json()["ollama_reachable"] is True

    reg = client.post(
        "/api/v1/repositories",
        json={"id": "repo-test", "name": "sample_repo", "local_path": str(repo_dir)},
    )
    assert reg.status_code == 200
    assert reg.json()["status"] == "pending_verification"

    idx = client.post("/api/v1/repositories/repo-test/index")
    assert idx.status_code == 200
    assert idx.json()["status"] == "indexed"
    assert idx.json()["indexed_files"] == 2
    assert idx.json()["extracted_symbols"] == 2

    graph = client.get("/api/v1/repositories/repo-test/graph")
    assert graph.status_code == 200
    assert len(graph.json()["nodes"]) == 2
    assert any(len(n["symbols"]) > 0 for n in graph.json()["nodes"])

    repos_list = client.get("/api/v1/repositories")
    assert repos_list.status_code == 200
    assert len(repos_list.json()) == 1
    assert repos_list.json()[0]["primary_language"] == "Python"

    symbols_res = client.get("/api/v1/repositories/repo-test/symbols")
    assert symbols_res.status_code == 200
    assert len(symbols_res.json()["symbols"]) == 2

    jobs_res = client.get("/api/v1/jobs?repository_id=repo-test")
    assert jobs_res.status_code == 200
    assert len(jobs_res.json()) == 1
    assert jobs_res.json()[0]["status"] == "completed"

    act_res = client.get("/api/v1/activity?repository_id=repo-test")
    assert act_res.status_code == 200
    assert len(act_res.json()) >= 2

    enqueue_res = client.post("/api/v1/repositories/repo-test/jobs")
    assert enqueue_res.status_code == 200
    assert enqueue_res.json()["repository_id"] == "repo-test"

    ask = client.post(
        "/api/v1/repositories/repo-test/ask",
        json={"question": "How does handle_login work?", "model": "qwen2.5-coder:7b", "history": []},
    )
    assert ask.status_code == 200
    ask_data = ask.json()
    assert ask_data["mode"] == "ai"
    assert len(ask_data["sources"]) == 1
    assert ask_data["sources"][0]["filePath"] == "src/app.py"
    assert ask_data["sources"][0]["symbolName"] == "handle_login"

    nav = client.post("/api/v1/repositories/repo-test/navigate", json={"query": "handle_login"})
    assert nav.status_code == 200
    assert nav.json()["mode"] == "ai"

    issue = client.post(
        "/api/v1/repositories/repo-test/analyze-issue",
        json={"issue_title": "Empty username allowed", "issue_description": "Check authenticate"},
    )
    assert issue.status_code == 200
    assert issue.json()["mode"] == "ai"

    contrib = client.post(
        "/api/v1/repositories/repo-test/contributions",
        json={"focus_area": "auth", "difficulty": "beginner"},
    )
    assert contrib.status_code == 200
    assert contrib.json()["mode"] == "ai"

    docs = client.post(
        "/api/v1/repositories/repo-test/documentation",
        json={"section": "architecture"},
    )
    assert docs.status_code == 200
    assert docs.json()["mode"] == "ai"

    del_res = client.delete("/api/v1/repositories/repo-test")
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "deleted"


def test_api_stays_functional_deterministically_when_ollama_down(tmp_path: Path) -> None:
    repo_dir = tmp_path / "offline_repo"
    _create_sample_project(repo_dir)
    db_path = tmp_path / "offline.db"

    def down_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    settings = Settings(database_url=f"sqlite:///{db_path}")
    provider = OllamaProvider(transport=httpx.MockTransport(down_handler))
    app = create_app(settings=settings, ai_provider=provider)
    client = TestClient(app)

    ai_health = client.get("/api/v1/ai/health")
    assert ai_health.status_code == 200
    assert ai_health.json()["ollama_reachable"] is False

    client.post(
        "/api/v1/repositories",
        json={"id": "repo-off", "name": "offline_repo", "local_path": str(repo_dir)},
    )
    idx = client.post("/api/v1/repositories/repo-off/index")
    assert idx.status_code == 200
    assert idx.json()["status"] == "indexed"

    ask = client.post(
        "/api/v1/repositories/repo-off/ask",
        json={"question": "Where is authenticate defined?"},
    )
    assert ask.status_code == 200
    body = ask.json()
    assert body["mode"] == "deterministic_fallback"
    assert body["error"]["code"] == "ollama_unavailable"
    assert any(src["filePath"] == "src/auth.py" for src in body["sources"])


def test_api_ask_executes_read_file_lines_tool_then_final_answer(tmp_path: Path) -> None:
    repo_dir = tmp_path / "doc_repo"
    (repo_dir / "docs").mkdir(parents=True)
    (repo_dir / "docs" / "README.md").write_text(
        "# Payments ML\n"
        "This service scores card transactions in real time using ONNX models.\n"
        "Latency target is under 15ms p99.\n",
        encoding="utf-8",
    )
    db_path = tmp_path / "tool_flow.db"
    chat_calls = {"count": 0}

    def ollama_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": "qwen2.5-coder:7b"}]})
        if request.url.path == "/api/embed":
            body = json.loads(request.content)
            return httpx.Response(200, json={"embeddings": [[0.5, 0.5] for _ in body["input"]]})
        if request.url.path == "/api/chat":
            chat_calls["count"] += 1
            if chat_calls["count"] == 1:
                return httpx.Response(
                    200,
                    json={
                        "message": {
                            "content": json.dumps(
                                {
                                    "action": "tool_call",
                                    "tool": "read_file_lines",
                                    "arguments": {
                                        "file_path": "docs/README.md",
                                        "start_line": 1,
                                        "end_line": 3,
                                    },
                                }
                            )
                        }
                    },
                )
            return httpx.Response(
                200,
                json={
                    "message": {
                        "content": json.dumps(
                            {
                                "action": "final",
                                "answer": "Payments ML scores card transactions in real time using ONNX models with a 15ms p99 latency target.",
                                "citations": [
                                    {
                                        "filePath": "docs/README.md",
                                        "startLine": 1,
                                        "endLine": 3,
                                        "symbolName": None,
                                        "relevanceNote": "States service purpose and latency target",
                                    }
                                ],
                            }
                        )
                    }
                },
            )
        return httpx.Response(404)

    settings = Settings(database_url=f"sqlite:///{db_path}")
    provider = OllamaProvider(transport=httpx.MockTransport(ollama_handler))
    app = create_app(settings=settings, ai_provider=provider)
    client = TestClient(app)

    client.post(
        "/api/v1/repositories",
        json={"id": "repo-doc", "name": "doc_repo", "local_path": str(repo_dir)},
    )
    client.post("/api/v1/repositories/repo-doc/index")

    res = client.post(
        "/api/v1/repositories/repo-doc/ask",
        json={"question": "What does Payments ML do and what is its latency target?"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["mode"] == "ai"
    assert len(data["tool_calls"]) == 1
    assert data["tool_calls"][0]["tool_name"] == "read_file_lines"
    assert data["tool_calls"][0]["success"] is True
    assert "ONNX" in data["answer"]
    assert data["sources"][0]["filePath"] == "docs/README.md"
