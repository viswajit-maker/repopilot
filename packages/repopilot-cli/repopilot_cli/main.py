"""Typer CLI for RepoPilot built on repopilot-sdk and repopilot-core."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Literal, Optional

import typer

from repopilot_sdk import RepoPilotClient, RepoPilotSDKError

app = typer.Typer(
    name="repopilot",
    help="Local-first repository intelligence CLI powered by repopilot-core.",
    no_args_is_help=True,
)

_STATE_DIR_NAME = ".repopilot"
_CONFIG_FILE_NAME = "config.json"


def _workspace_client(target_path: Path) -> tuple[RepoPilotClient, Path]:
    root = target_path.resolve()
    state_dir = root / _STATE_DIR_NAME
    return RepoPilotClient(state_dir=state_dir), state_dir


def _resolve_active_repo_id(client: RepoPilotClient, state_dir: Path) -> str:
    config_path = state_dir / _CONFIG_FILE_NAME
    if config_path.is_file():
        cfg = json.loads(config_path.read_text(encoding="utf-8"))
        repo_id = cfg.get("repository_id")
        if isinstance(repo_id, str) and repo_id:
            return repo_id
    repos = client.list_repositories()
    if repos:
        return repos[0].repository_id
    raise RepoPilotSDKError(
        "No repository initialized in this directory. Run 'repopilot init' first."
    )


@app.command()
def init(
    path: Path = typer.Argument(
        Path("."),
        help="Path to the local repository directory to initialize.",
    ),
    name: Optional[str] = typer.Option(
        None, "--name", "-n", help="Optional display name for the repository."
    ),
    branch: str = typer.Option(
        "main", "--branch", "-b", help="Default branch name."
    ),
) -> None:
    """Initialize RepoPilot configuration and register the repository."""
    try:
        client, state_dir = _workspace_client(path)
        repo = client.register_repository(path, name=name, default_branch=branch)
        state_dir.mkdir(parents=True, exist_ok=True)
        config_file = state_dir / _CONFIG_FILE_NAME
        config_file.write_text(
            json.dumps(
                {
                    "repository_id": repo.repository_id,
                    "name": repo.name,
                    "root_path": repo.root_path,
                    "default_branch": repo.default_branch,
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        typer.echo(f"Initialized RepoPilot for '{repo.name}' (id={repo.repository_id})")
        typer.echo(f"Config saved to {config_file}")
    except RepoPilotSDKError as exc:
        typer.secho(f"Error: {exc}", fg=typer.colors.RED, err=True)
        raise typer.Exit(code=1)


@app.command()
def analyze(
    path: Path = typer.Argument(
        Path("."),
        help="Path to the local repository directory to analyze.",
    ),
) -> None:
    """Run deterministic Tree-sitter and NetworkX analysis on the repository."""
    try:
        client, state_dir = _workspace_client(path)
        repos = client.list_repositories()
        target = repos[0].repository_id if repos else path
        index = client.analyze(target)
        if not (state_dir / _CONFIG_FILE_NAME).is_file():
            state_dir.mkdir(parents=True, exist_ok=True)
            (state_dir / _CONFIG_FILE_NAME).write_text(
                json.dumps(
                    {
                        "repository_id": index.repository_id,
                        "name": index.name,
                        "root_path": index.root_path,
                    },
                    indent=2,
                ),
                encoding="utf-8",
            )
        typer.echo(
            f"Analyzed '{index.name}': {index.total_files} files, "
            f"{index.total_symbols} symbols, {index.total_dependencies} dependencies."
        )
    except RepoPilotSDKError as exc:
        typer.secho(f"Error: {exc}", fg=typer.colors.RED, err=True)
        raise typer.Exit(code=1)


@app.command()
def status(
    path: Path = typer.Argument(
        Path("."),
        help="Path to the initialized repository directory.",
    ),
) -> None:
    """Show registration and deterministic analysis status for a repository."""
    try:
        client, state_dir = _workspace_client(path)
        repo_id = _resolve_active_repo_id(client, state_dir)
        repo = client.get_repository(repo_id)
        typer.echo(f"Repository : {repo.name} ({repo.repository_id})")
        typer.echo(f"Root Path  : {repo.root_path}")
        typer.echo(f"Analyzed   : {'yes' if repo.analyzed else 'no'}")
        typer.echo(f"Files      : {repo.total_files}")
        typer.echo(f"Symbols    : {repo.total_symbols}")
        typer.echo(f"Edges      : {repo.total_dependencies}")
        if repo.last_analyzed_at:
            typer.echo(f"Last Run   : {repo.last_analyzed_at.isoformat()}")
    except RepoPilotSDKError as exc:
        typer.secho(f"Error: {exc}", fg=typer.colors.RED, err=True)
        raise typer.Exit(code=1)


@app.command()
def report(
    path: Path = typer.Argument(
        Path("."),
        help="Path to the analyzed repository directory.",
    ),
    format: Literal["markdown", "json"] = typer.Option(
        "markdown", "--format", "-f", help="Output report format (markdown or json)."
    ),
    output: Optional[Path] = typer.Option(
        None, "--output", "-o", help="Optional file path to write the report to."
    ),
) -> None:
    """Generate a Markdown or JSON repository intelligence report."""
    try:
        client, state_dir = _workspace_client(path)
        repo_id = _resolve_active_repo_id(client, state_dir)
        rendered = client.generate_report(repo_id, format=format, output_path=output)
        if output is not None:
            typer.echo(f"Report written to {output}")
        else:
            typer.echo(rendered)
    except RepoPilotSDKError as exc:
        typer.secho(f"Error: {exc}", fg=typer.colors.RED, err=True)
        raise typer.Exit(code=1)


@app.command()
def serve(
    host: str = typer.Option("127.0.0.1", "--host", help="Bind host."),
    port: int = typer.Option(8765, "--port", help="Bind port."),
    reload: bool = typer.Option(False, "--reload", help="Enable auto-reload."),
) -> None:
    """Start the RepoPilot FastAPI backend server."""
    import uvicorn

    api_dir = Path(__file__).resolve().parents[3] / "apps" / "api"
    if api_dir.is_dir() and str(api_dir) not in sys.path:
        sys.path.insert(0, str(api_dir))

    typer.echo(f"Starting RepoPilot API on http://{host}:{port}")
    uvicorn.run("app.main:app", host=host, port=port, reload=reload)
