# RepoPilot Engineering Rules

## Product
RepoPilot is a local-first open-source repository intelligence platform.

## Architecture
- Frontend: React, TypeScript, Vite, Tailwind.
- Backend: Python 3.12+, FastAPI, Pydantic.
- Core: independent Python analysis engine.
- Database: SQLite and SQLAlchemy.
- Parsing: Tree-sitter.
- Graphs: NetworkX.
- AI: Ollama local runtime.

## Mandatory rules
1. Inspect the existing repository before modifying it.
2. Never rebuild working modules unnecessarily.
3. Never duplicate core analysis logic.
4. All API responses must use defined Pydantic schemas.
5. AI output must cite real source locations.
6. Never invent files, symbols, dependencies or statistics.
7. Never execute repository scripts automatically.
8. Never expose secrets or environment variables.
9. Add tests for every new backend feature.
10. Keep changes small and independently testable.
11. Do not replace working frontend components without a reason.
12. Preserve existing API contracts unless explicitly approved.

## Workflow
- Explain the intended changes first.
- Implement one module at a time.
- Run relevant tests.
- Report changed files and test results.
- Do not continue to the next phase if acceptance tests fail.