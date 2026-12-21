"""Example usage of the RepoPilot Python SDK on top of repopilot-core."""

from __future__ import annotations

from pathlib import Path

from repopilot_sdk import RepoPilotClient


def main() -> None:
    repo_path = Path(".").resolve()
    client = RepoPilotClient(state_dir=repo_path / ".repopilot")

    repo = client.register_repository(repo_path)
    index = client.analyze(repo.repository_id)
    print(f"Analyzed {index.name}: {index.total_files} files, {index.total_symbols} symbols")

    arch = client.get_architecture(repo.repository_id)
    print(f"Architecture nodes: {len(arch.nodes)}, edges: {len(arch.edges)}")

    symbols = client.get_symbols(repo.repository_id, kind="function")
    print(f"Extracted functions: {len(symbols)}")

    answer = client.ask(repo.repository_id, "Where is index_repository defined?")
    print(answer.answer)

    report = client.generate_report(repo.repository_id, format="markdown")
    print(report[:300])


if __name__ == "__main__":
    main()
