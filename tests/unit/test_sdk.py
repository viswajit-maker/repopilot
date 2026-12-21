"""Unit tests for the RepoPilot Python SDK (repopilot-sdk)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from repopilot_sdk import (
    RepoPilotClient,
    ReportGenerationError,
    RepositoryNotAnalyzedError,
    RepositoryNotFoundError,
)


def _create_sample_repo(root: Path) -> None:
    (root / "pkg").mkdir(parents=True, exist_ok=True)
    (root / "pkg" / "math_utils.py").write_text(
        "def add(a: int, b: int) -> int:\n"
        "    return a + b\n",
        encoding="utf-8",
    )
    (root / "pkg" / "runner.py").write_text(
        "from pkg.math_utils import add\n\n"
        "class Runner:\n"
        "    def execute(self) -> int:\n"
        "        return add(1, 2)\n",
        encoding="utf-8",
    )


def test_sdk_register_analyze_and_retrieve(tmp_path: Path) -> None:
    repo_dir = tmp_path / "repo"
    _create_sample_repo(repo_dir)
    state_dir = tmp_path / ".repopilot"

    client = RepoPilotClient(state_dir=state_dir)
    reg = client.register_repository(repo_dir, repository_id="demo-1", name="demo-repo")
    assert reg.repository_id == "demo-1"
    assert reg.analyzed is False
    assert len(client.list_repositories()) == 1

    index = client.analyze("demo-1")
    assert index.total_files == 2
    assert index.total_symbols == 3

    arch = client.get_architecture("demo-1")
    assert arch.total_files == 2
    assert any(n.file_path == "pkg/runner.py" for n in arch.nodes)

    symbols = client.get_symbols("demo-1", query="add")
    assert len(symbols) == 1
    assert symbols[0].name == "add"
    assert symbols[0].file_path == "pkg/math_utils.py"

    graph = client.get_dependency_graph("demo-1", include_external=False)
    assert any(
        e.source == "pkg/runner.py" and e.target == "pkg/math_utils.py"
        for e in graph.edges
    )

    answer = client.ask("demo-1", "Where is add defined?")
    assert answer.mode == "local_deterministic"
    assert len(answer.citations) >= 1
    assert answer.citations[0].file_path == "pkg/math_utils.py"

    md_report = client.generate_report("demo-1", format="markdown")
    assert "# RepoPilot Analysis Report: demo-repo" in md_report
    assert "pkg/runner.py" in md_report

    out_json = tmp_path / "report.json"
    json_report = client.generate_report("demo-1", format="json", output_path=out_json)
    parsed = json.loads(json_report)
    assert parsed["repository_id"] == "demo-1"
    assert out_json.is_file()

    # Verify state persistence across client instances
    reloaded = RepoPilotClient(state_dir=state_dir)
    assert reloaded.get_repository("demo-1").analyzed is True


def test_sdk_exceptions(tmp_path: Path) -> None:
    client = RepoPilotClient()

    with pytest.raises(RepositoryNotFoundError):
        client.register_repository(tmp_path / "missing_dir")

    with pytest.raises(RepositoryNotFoundError):
        client.get_architecture("unknown-id")

    repo_dir = tmp_path / "un_analyzed"
    _create_sample_repo(repo_dir)
    reg = client.register_repository(repo_dir, repository_id="r-raw")

    with pytest.raises(RepositoryNotAnalyzedError):
        client.get_symbols(reg.repository_id)

    client.analyze(reg.repository_id)
    with pytest.raises(ReportGenerationError):
        client.generate_report(reg.repository_id, format="xml")  # type: ignore[arg-type]
