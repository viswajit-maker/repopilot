"""Pytest configuration adding repopilot-core and apps/api to sys.path."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CORE_PATH = ROOT / "packages" / "repopilot-core"
SDK_PATH = ROOT / "packages" / "repopilot-sdk"
CLI_PATH = ROOT / "packages" / "repopilot-cli"
API_PATH = ROOT / "apps" / "api"

for path in (CORE_PATH, SDK_PATH, CLI_PATH, API_PATH):
    path_str = str(path)
    if path_str not in sys.path:
        sys.path.insert(0, path_str)
