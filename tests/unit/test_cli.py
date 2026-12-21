"""Unit tests for the RepoPilot Typer CLI (repopilot-cli)."""

from __future__ import annotations

import json
from pathlib import Path
from unittest.mock import patch

from typer.testing import CliRunner

from repopilot_cli.main import app

runner = CliRunner()


def _create_repo(root: Path) -> None:
    (root / "app.py").write_text(
        "def hello(name: str) -> str:\n    return f'Hello {name}'\n",
        encoding="utf-8",
    )


def test_cli_init_analyze_status_and_report(tmp_path: Path) -> None:
    _create_repo(tmp_path)

    res_init = runner.invoke(app, ["init", str(tmp_path), "--name", "cli-demo"])
    assert res_init.exit_code == 0, res_init.output
    assert "Initialized RepoPilot for 'cli-demo'" in res_init.output
    assert (tmp_path / ".repopilot" / "config.json").is_file()

    res_analyze = runner.invoke(app, ["analyze", str(tmp_path)])
    assert res_analyze.exit_code == 0, res_analyze.output
    assert "Analyzed 'cli-demo': 1 files, 1 symbols" in res_analyze.output

    res_status = runner.invoke(app, ["status", str(tmp_path)])
    assert res_status.exit_code == 0, res_status.output
    assert "Analyzed   : yes" in res_status.output

    res_report_md = runner.invoke(app, ["report", str(tmp_path), "--format", "markdown"])
    assert res_report_md.exit_code == 0, res_report_md.output
    assert "# RepoPilot Analysis Report: cli-demo" in res_report_md.output

    out_file = tmp_path / "out.json"
    res_report_json = runner.invoke(
        app, ["report", str(tmp_path), "--format", "json", "--output", str(out_file)]
    )
    assert res_report_json.exit_code == 0, res_report_json.output
    assert out_file.is_file()
    parsed = json.loads(out_file.read_text(encoding="utf-8"))
    assert parsed["name"] == "cli-demo"


def test_cli_status_fails_when_not_initialized(tmp_path: Path) -> None:
    res = runner.invoke(app, ["status", str(tmp_path)])
    assert res.exit_code == 1
    assert "No repository initialized" in res.output


def test_cli_serve_invokes_uvicorn() -> None:
    with patch("uvicorn.run") as mock_run:
        res = runner.invoke(app, ["serve", "--host", "127.0.0.1", "--port", "9001"])
        assert res.exit_code == 0, res.output
        mock_run.assert_called_once_with(
            "app.main:app", host="127.0.0.1", port=9001, reload=False
        )
