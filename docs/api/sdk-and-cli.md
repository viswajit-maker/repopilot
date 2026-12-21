# RepoPilot Python SDK & CLI

Both `repopilot-sdk` and `repopilot-cli` are built directly on `repopilot-core` and do not require FastAPI or the React dashboard for deterministic repository analysis.

## Package Installation

Install the local packages in editable mode in dependency order:

```bash
pip install -e packages/repopilot-core
pip install -e packages/repopilot-sdk
pip install -e packages/repopilot-cli
```

## Python SDK Usage

```python
from repopilot_sdk import RepoPilotClient

client = RepoPilotClient(state_dir=".repopilot")
repo = client.register_repository("./my-project")
index = client.analyze(repo.repository_id)

arch = client.get_architecture(repo.repository_id)
symbols = client.get_symbols(repo.repository_id, query="parse")
graph = client.get_dependency_graph(repo.repository_id, include_external=False)
answer = client.ask(repo.repository_id, "Where is parse_source_file defined?")
markdown_report = client.generate_report(repo.repository_id, format="markdown")
```

See [sdk_usage.py](../../examples/sdk_usage.py) for a complete runnable script.

## Typer CLI Usage

```bash
# 1. Initialize and register the current repository
repopilot init .

# 2. Run deterministic Tree-sitter + NetworkX analysis
repopilot analyze .

# 3. Inspect registration and analysis status
repopilot status .

# 4. Generate a Markdown or JSON report
repopilot report . --format markdown
repopilot report . --format json --output repopilot-report.json

# 5. Start the optional FastAPI backend server
repopilot serve --host 127.0.0.1 --port 8765
```
