import type {
  ActivityEvent,
  AnalysisJob,
  AppSettings,
  ChatMessage,
  ContributionOpportunity,
  DocumentationDraft,
  Repository,
} from '@/src/types';

export const DEFAULT_SETTINGS: AppSettings = {
  backendApiUrl:
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ||
    'http://127.0.0.1:8765',
  ollamaBaseUrl: 'http://127.0.0.1:11434',
  chatModel: 'qwen2.5-coder:7b',
  embeddingModel: 'embeddinggemma',
  excludedDirectories: ['node_modules', '.git', 'dist', 'build', 'target', '.venv', 'coverage'],
  excludedFiles: ['*.lock', '*.min.js', '*.map', '*.wasm', '.env', '.env.*'],
  privacy: {
    localOnlyMode: true,
    disableTelemetry: true,
    stripSecretsBeforeEmbedding: true,
    confirmExternalRequests: true,
  },
  theme: 'dark',
  useSampleDataWhenOffline: true,
};

export const MOCK_REPOSITORIES: Repository[] = [
  {
    id: 'repo-traceql',
    name: 'traceql-core',
    localPath: '~/workspace/oss/traceql-core',
    description: 'Streaming query planner and span indexer for OpenTelemetry trace files.',
    defaultBranch: 'main',
    primaryLanguage: 'TypeScript',
    languages: [
      { language: 'TypeScript', percentage: 68, files: 142, lines: 18420 },
      { language: 'Rust', percentage: 19, files: 28, lines: 5140 },
      { language: 'SQL', percentage: 7, files: 14, lines: 1890 },
      { language: 'Markdown', percentage: 6, files: 19, lines: 1620 },
    ],
    status: 'indexed',
    origin: 'mock',
    lastIndexedAt: '2026-12-20T05:18:00Z',
    indexedFiles: 203,
    extractedSymbols: 1842,
    detectedDependencies: 47,
    commitHash: 'a94c2e1',
    addedAt: '2026-12-12T10:20:00Z',
    statusNote: 'Sample workspace data (not verified against a local backend)',
  },
  {
    id: 'repo-kestrel',
    name: 'kestrel-http',
    localPath: '~/workspace/oss/kestrel-http',
    description: 'Zero-allocation HTTP/2 router and connection pool written in Go.',
    defaultBranch: 'main',
    primaryLanguage: 'Go',
    languages: [
      { language: 'Go', percentage: 84, files: 96, lines: 14930 },
      { language: 'Shell', percentage: 9, files: 12, lines: 1120 },
      { language: 'YAML', percentage: 4, files: 8, lines: 480 },
      { language: 'Markdown', percentage: 3, files: 7, lines: 690 },
    ],
    status: 'indexed',
    origin: 'mock',
    lastIndexedAt: '2026-12-19T22:40:00Z',
    indexedFiles: 123,
    extractedSymbols: 964,
    detectedDependencies: 18,
    commitHash: '5f1b8d4',
    addedAt: '2026-12-14T15:05:00Z',
    statusNote: 'Sample workspace data (not verified against a local backend)',
  },
  {
    id: 'repo-pgdrift',
    name: 'pg-drift',
    localPath: '~/workspace/oss/pg-drift',
    description: 'CLI schema diff detector and safe migration verifier for PostgreSQL.',
    defaultBranch: 'develop',
    primaryLanguage: 'Python',
    languages: [
      { language: 'Python', percentage: 76, files: 68, lines: 9240 },
      { language: 'SQL', percentage: 16, files: 24, lines: 1960 },
      { language: 'YAML', percentage: 5, files: 6, lines: 420 },
      { language: 'Markdown', percentage: 3, files: 5, lines: 510 },
    ],
    status: 'stale',
    origin: 'mock',
    lastIndexedAt: '2026-12-10T11:12:00Z',
    indexedFiles: 103,
    extractedSymbols: 718,
    detectedDependencies: 29,
    commitHash: '3c07ae9',
    addedAt: '2026-12-08T08:45:00Z',
    statusNote: 'Sample workspace data — mock snapshot marked stale',
  },
];

export const MOCK_ACTIVITY: ActivityEvent[] = [
  {
    id: 'act-1',
    repositoryId: 'repo-traceql',
    repositoryName: 'traceql-core',
    kind: 'index',
    summary: 'Indexed 203 files and extracted 1,842 exported and internal symbols.',
    timestamp: '2026-12-20T05:18:00Z',
    origin: 'mock',
  },
  {
    id: 'act-2',
    repositoryId: 'repo-traceql',
    repositoryName: 'traceql-core',
    kind: 'graph',
    summary: 'Rebuilt dependency graph across 14 modules and 3 external packages.',
    timestamp: '2026-12-20T05:16:00Z',
    origin: 'mock',
  },
  {
    id: 'act-3',
    repositoryId: 'repo-kestrel',
    repositoryName: 'kestrel-http',
    kind: 'docs',
    summary: 'Generated contributor onboarding draft from Makefile and cmd/server.',
    timestamp: '2026-12-19T22:45:00Z',
    origin: 'mock',
  },
  {
    id: 'act-4',
    repositoryId: 'repo-kestrel',
    repositoryName: 'kestrel-http',
    kind: 'index',
    summary: 'Completed AST pass across 96 Go source files on branch main.',
    timestamp: '2026-12-19T22:40:00Z',
    origin: 'mock',
  },
  {
    id: 'act-5',
    repositoryId: 'repo-pgdrift',
    repositoryName: 'pg-drift',
    kind: 'scan',
    summary: 'Flagged index as stale after 10 days without a backend sync.',
    timestamp: '2026-12-18T09:00:00Z',
    origin: 'mock',
  },
];

export const MOCK_ANALYSIS_JOBS: AnalysisJob[] = [
  {
    id: 'job-101',
    repositoryId: 'repo-traceql',
    repositoryName: 'traceql-core',
    task: 'Full AST index',
    status: 'completed',
    durationSec: 18.4,
    startedAt: '2026-12-20T05:17:40Z',
    origin: 'mock',
  },
  {
    id: 'job-102',
    repositoryId: 'repo-traceql',
    repositoryName: 'traceql-core',
    task: 'Dependency graph',
    status: 'completed',
    durationSec: 4.1,
    startedAt: '2026-12-20T05:15:56Z',
    origin: 'mock',
  },
  {
    id: 'job-103',
    repositoryId: 'repo-kestrel',
    repositoryName: 'kestrel-http',
    task: 'Incremental re-index',
    status: 'completed',
    durationSec: 6.7,
    startedAt: '2026-12-19T22:39:52Z',
    origin: 'mock',
  },
  {
    id: 'job-104',
    repositoryId: 'repo-pgdrift',
    repositoryName: 'pg-drift',
    task: 'Embedding generation',
    status: 'failed',
    durationSec: 2.3,
    startedAt: '2026-12-17T14:22:10Z',
    origin: 'mock',
    errorMessage: 'Sample error: Ollama embedding endpoint was unreachable at 127.0.0.1:11434.',
  },
];

export const MOCK_SUGGESTED_QUESTIONS: Record<string, string[]> = {
  'repo-traceql': [
    'How does a TraceQL query move from HTTP ingestion to execution?',
    'Where does predicate pushdown happen in the query planner?',
    'Which module handles tenant isolation and bearer token checks?',
    'How does the Rust codec integrate with storage?',
  ],
  'repo-kestrel': [
    'How does the radix-tree router avoid allocations?',
    'Where are idle upstream connections evicted?',
    'How is graceful shutdown wired in main.go?',
  ],
  'repo-pgdrift': [
    'How does pg-drift detect unsafe PostgreSQL locks?',
    'Which catalog queries are executed during snapshot_schema?',
    'How do I add a new safety rule in rules.py?',
  ],
};

export const MOCK_INITIAL_CONVERSATIONS: Record<string, ChatMessage[]> = {
  'repo-traceql': [
    {
      id: 'msg-1',
      role: 'user',
      content: 'How does a TraceQL query move from HTTP ingestion to execution?',
      timestamp: '2026-12-20T06:10:00Z',
    },
    {
      id: 'msg-2',
      role: 'assistant',
      origin: 'mock',
      modelName: 'Preview (sample response)',
      timestamp: '2026-12-20T06:10:04Z',
      content: `In this sample preview of **traceql-core**, queries follow a four-stage pipeline:

1. **HTTP Entry & Auth** — \`packages/server/src/index.ts\` receives \`POST /v1/query\` and validates tenant scope via \`verifyBearerToken\`.
2. **Tokenization** — \`packages/query-engine/src/parser/lexer.ts\` converts the raw TraceQL expression into typed tokens.
3. **Optimization** — \`packages/query-engine/src/planner/optimizer.ts\` rewrites filters and pushes predicates down to block statistics in \`storage\`.
4. **Vectorized Execution** — \`packages/query-engine/src/runtime/executor.ts\` reads matching blocks through \`BlockReader\` and decodes span batches via the native Rust codec.

*Note: This response and its citations are simulated sample data because no live RepoPilot backend is connected.*`,
      sources: [
        {
          id: 'cit-1',
          filePath: 'packages/server/src/index.ts',
          startLine: 84,
          endLine: 112,
          symbolName: 'createServer',
          relevanceNote: 'Registers /v1/query route and calls verifyBearerToken before invoking executePlan.',
          origin: 'mock',
          snippet: `app.post('/v1/query', async (req, res) => {
  const scope = await verifyBearerToken(req.headers.authorization);
  const plan = compileQuery(req.body.query, { tenantId: scope.tenantId });
  const cursor = await executePlan(plan, store);
  res.json({ batches: await cursor.collect() });
});`,
        },
        {
          id: 'cit-2',
          filePath: 'packages/query-engine/src/planner/optimizer.ts',
          startLine: 41,
          endLine: 68,
          symbolName: 'pushDownPredicates',
          relevanceNote: 'Pushes span attribute equality checks down to bloom filter lookups.',
          origin: 'mock',
          snippet: `export function pushDownPredicates(plan: LogicalPlan, stats: BlockStats): LogicalPlan {
  const filterable = plan.predicates.filter((p) => stats.supportsBloomLookup(p.field));
  return {
    ...plan,
    scanFilter: combineAnd(filterable),
    residualFilter: plan.predicates.filter((p) => !filterable.includes(p)),
  };
}`,
        },
        {
          id: 'cit-3',
          filePath: 'packages/query-engine/src/runtime/executor.ts',
          startLine: 129,
          endLine: 148,
          symbolName: 'runOperators',
          relevanceNote: 'Streams decoded Arrow/Parquet record batches using the Rust trace-codec crate.',
          origin: 'mock',
          snippet: `for await (const rawBlock of reader.scan(plan.scanFilter)) {
  const batch = decodeBatch(rawBlock.bytes);
  yield evaluateResidual(batch, plan.residualFilter);
}`,
        },
      ],
    },
  ],
};

export const MOCK_CONTRIBUTIONS: ContributionOpportunity[] = [
  {
    id: 'contrib-1',
    repositoryId: 'repo-traceql',
    title: 'Add duration unit validation for sub-millisecond literals',
    category: 'good_first_issue',
    difficulty: 'beginner',
    difficultyExplanation:
      'Scoped strictly to the lexer and its unit test suite. No changes to query planning, storage format, or Rust bindings are required.',
    summary:
      'Support microsecond (us) and nanosecond (ns) literals cleanly and return a clear positional error for unknown suffixes.',
    verifiedFacts: {
      issueRef: 'Sample #214',
      relatedFiles: [
        'packages/query-engine/src/parser/lexer.ts',
        'packages/query-engine/src/parser/__tests__/lexer.test.ts',
      ],
      relatedFunctions: ['tokenize', 'readDurationLiteral', 'LexerError'],
      evidenceNote:
        'Mock snapshot lists tokenize and LexerError as exported symbols in packages/query-engine/src/parser/lexer.ts.',
    },
    aiSuggestions: {
      implementationSteps: [
        'Inspect the suffix lookup map in readDurationLiteral and confirm whether us/ns branches exist.',
        'Add explicit suffix matching with a fallback LexerError reporting line and column offsets.',
        'Document accepted duration suffixes in the parser error message helper.',
      ],
      suggestedTests: [
        'Tokenize 250us, 1200ns, 42ms, and 3s into expected duration tokens.',
        'Assert unknown suffixes like 10xs throw LexerError with exact column index.',
      ],
      potentialRisks:
        'Verify downstream planner comparisons normalize durations to nanoseconds to avoid unit mismatches.',
    },
    estimatedEffort: '1–2 hours',
    origin: 'mock',
  },
  {
    id: 'contrib-2',
    repositoryId: 'repo-traceql',
    title: 'Add unit tests for empty bloom filter stats in optimizer',
    category: 'testing',
    difficulty: 'beginner',
    difficultyExplanation:
      'Pure test addition covering an edge case when querying newly initialized stores with zero indexed blocks.',
    summary:
      'Ensure pushDownPredicates preserves all predicates as residual filters when BlockStats reports zero blocks.',
    verifiedFacts: {
      issueRef: 'Sample #229',
      relatedFiles: [
        'packages/query-engine/src/planner/optimizer.ts',
        'packages/storage/src/index.ts',
      ],
      relatedFunctions: ['pushDownPredicates', 'optimizePlan'],
      evidenceNote:
        'Mock dependency graph confirms optimizer.ts depends on storage/index.ts for block stats.',
    },
    aiSuggestions: {
      implementationSteps: [
        'Create a minimal BlockStats fixture returning false for supportsBloomLookup on every field.',
        'Pass a multi-predicate LogicalPlan into pushDownPredicates and inspect scanFilter and residualFilter.',
      ],
      suggestedTests: [
        'Empty stats fixture keeps every predicate in residualFilter without dropping filters.',
        'Mixed fixture pushes only indexed attributes down to scanFilter.',
      ],
      potentialRisks: 'Low risk. Only test files are added.',
    },
    estimatedEffort: '1 hour',
    origin: 'mock',
  },
  {
    id: 'contrib-3',
    repositoryId: 'repo-traceql',
    title: 'Document TOML configuration options and environment overrides',
    category: 'docs',
    difficulty: 'beginner',
    difficultyExplanation:
      'Requires reading RepoPilotConfigSchema and writing clear Markdown reference tables without touching runtime code.',
    summary:
      'Add a complete configuration reference detailing defaults, types, and precedence between CLI flags and env vars.',
    verifiedFacts: {
      relatedFiles: ['packages/config/src/loader.ts', 'docs/configuration.md'],
      relatedFunctions: ['loadConfig', 'RepoPilotConfigSchema'],
      evidenceNote:
        'Mock graph maps packages/config/src/loader.ts as a shared dependency of both CLI and server entry points.',
    },
    aiSuggestions: {
      implementationSteps: [
        'Extract each field from RepoPilotConfigSchema into a Markdown table.',
        'Include one minimal TOML example for local development.',
      ],
      suggestedTests: [
        'Verify documented defaults match schema parsing output with an empty config file.',
      ],
      potentialRisks: 'Keep secret-bearing env var names clearly marked as placeholders only.',
    },
    estimatedEffort: '1–2 hours',
    origin: 'mock',
  },
  {
    id: 'contrib-4',
    repositoryId: 'repo-traceql',
    title: 'Split residual filter evaluation into composable operator stages',
    category: 'refactor',
    difficulty: 'intermediate',
    difficultyExplanation:
      'Touches the hot execution loop and requires keeping benchmark throughput steady across batch sizes.',
    summary:
      'Separate string regex evaluation from numeric range filters inside executor.ts to improve readability and profiling clarity.',
    verifiedFacts: {
      issueRef: 'Sample #198',
      relatedFiles: [
        'packages/query-engine/src/runtime/executor.ts',
        'crates/trace-codec/src/lib.rs',
      ],
      relatedFunctions: ['runOperators', 'SpanBatchCursor'],
      evidenceNote:
        'Mock architecture graph places executor.ts at 710 lines with direct dependency on trace-codec.',
    },
    aiSuggestions: {
      implementationSteps: [
        'Introduce a small BatchOperator interface accepting a decoded batch and returning a filtered batch.',
        'Move numeric comparison logic into its own helper before chaining regex filters.',
      ],
      suggestedTests: [
        'Differential test verifying identical result sets before and after refactor.',
        'Run micro-benchmark with 50k synthetic spans to confirm no allocation regression.',
      ],
      potentialRisks:
        'Adding intermediate array allocations inside the cursor loop can regress latency.',
    },
    estimatedEffort: '4–6 hours',
    origin: 'mock',
  },
  {
    id: 'contrib-5',
    repositoryId: 'repo-kestrel',
    title: 'Add regression test for trailing slash normalization in radix router',
    category: 'testing',
    difficulty: 'beginner',
    difficultyExplanation:
      'Isolated to internal/router with clear existing table-driven Go test patterns.',
    summary:
      'Verify Match behaves consistently for /health and /health/ when strict trailing slashes are disabled.',
    verifiedFacts: {
      issueRef: 'Sample #88',
      relatedFiles: ['internal/router/radix.go', 'internal/router/radix_test.go'],
      relatedFunctions: ['Match', 'Register'],
      evidenceNote:
        'Mock graph lists radix.go as the core route matching module with no upstream internal dependencies other than middleware.',
    },
    aiSuggestions: {
      implementationSteps: [
        'Extend the table-driven test cases in radix_test.go.',
        'Check both static and parameterized routes (e.g., /items/:id/).',
      ],
      suggestedTests: [
        'Test root path /, nested path /api/v1/, and parameter path /users/:id/.',
      ],
      potentialRisks: 'Low risk; test-only change.',
    },
    estimatedEffort: '1 hour',
    origin: 'mock',
  },
  {
    id: 'contrib-6',
    repositoryId: 'repo-pgdrift',
    title: 'Add rule warning for CREATE INDEX without CONCURRENTLY',
    category: 'bug_fix',
    difficulty: 'intermediate',
    difficultyExplanation:
      'Requires understanding PostgreSQL DDL lock modes and matching AST statement variants cleanly in rules.py.',
    summary:
      'Emit a high-severity lock warning when a migration creates an index on an existing table without CONCURRENTLY.',
    verifiedFacts: {
      issueRef: 'Sample #52',
      relatedFiles: ['src/pgdrift/rules.py', 'src/pgdrift/diff.py'],
      relatedFunctions: ['evaluate_safety', 'LOCK_RISK_RULES'],
      evidenceNote:
        'Mock graph shows diff.py delegates safety evaluation directly to rules.py.',
    },
    aiSuggestions: {
      implementationSteps: [
        'Add a new rule entry inside LOCK_RISK_RULES checking index DDL flags.',
        'Include an actionable remediation message recommending CREATE INDEX CONCURRENTLY.',
      ],
      suggestedTests: [
        'Flag standard CREATE INDEX on existing table.',
        'Allow CREATE INDEX CONCURRENTLY and indexes on newly created tables.',
      ],
      potentialRisks:
        'Avoid false positives inside multi-statement transactions creating brand-new tables.',
    },
    estimatedEffort: '2–3 hours',
    origin: 'mock',
  },
];

export const MOCK_DOCS: Record<string, DocumentationDraft[]> = {
  'repo-traceql': [
    {
      id: 'readme',
      title: 'README Overview',
      filename: 'README.md',
      description: 'High-level project purpose, architecture summary, and quick start commands.',
      lastUpdated: '2026-12-20T05:20:00Z',
      origin: 'mock',
      content: `# traceql-core

Streaming query planner and span indexer for OpenTelemetry trace files.

> **Sample Preview:** This documentation draft is generated from mock workspace metadata. Connect a local RepoPilot backend to regenerate from your actual repository files.

## Core Capabilities

- **TraceQL Lexer & Planner** — Tokenizes duration literals, tag filters, and pipeline expressions with predicate pushdown.
- **Vectorized Execution** — Streams decoded span batches from immutable block files without loading entire datasets into memory.
- **Native Rust Codec** — Zero-copy protobuf and zstd decoding exposed via N-API in \`crates/trace-codec\`.

## Workspace Layout

| Package | Responsibility |
| --- | --- |
| \`packages/cli\` | Command-line runner for local trace queries |
| \`packages/server\` | HTTP API exposing \`/v1/query\` and \`/v1/ingest\` |
| \`packages/query-engine\` | Lexer, optimizer, and vectorized runtime executor |
| \`packages/storage\` | Block readers, bloom indices, and SQLite catalog |
| \`crates/trace-codec\` | Native span decoding and compression crate |

## Quick Start

\`\`\`bash
pnpm install
pnpm build:native
pnpm test
pnpm --filter @traceql/cli start -- --query '{ status = error }'
\`\`\`
`,
    },
    {
      id: 'architecture',
      title: 'Architecture Documentation',
      filename: 'ARCHITECTURE.md',
      description: 'Module boundaries, request lifecycle, and key storage invariants.',
      lastUpdated: '2026-12-20T05:19:00Z',
      origin: 'mock',
      content: `# Architecture

\`traceql-core\` separates query compilation from block storage so both the CLI and HTTP server share identical execution semantics.

## Query Execution Flow

1. **Entry layer** (\`cli/main.ts\` or \`server/index.ts\`) loads validated configuration via \`packages/config/src/loader.ts\`.
2. **Authentication** (\`server/src/auth/verifier.ts\`) enforces tenant scope for HTTP requests.
3. **Parsing** (\`query-engine/src/parser/lexer.ts\`) transforms raw query strings into typed tokens.
4. **Planning** (\`query-engine/src/planner/optimizer.ts\`) consults \`storage\` bloom statistics to push down eligible filters.
5. **Execution** (\`query-engine/src/runtime/executor.ts\`) decodes raw blocks with \`trace-codec\` and streams matching spans.

## Dependency Rules

- \`parser/lexer.ts\` must remain pure with zero filesystem or network imports.
- \`packages/config\` is the single source of truth for environment parsing.
- Native decoding lives strictly behind \`crates/trace-codec\` bindings.
`,
    },
    {
      id: 'setup',
      title: 'Setup Instructions',
      filename: 'SETUP.md',
      description: 'Local toolchain prerequisites, build steps, and test commands.',
      lastUpdated: '2026-12-19T18:10:00Z',
      origin: 'mock',
      content: `# Local Development Setup

## Prerequisites

- **Node.js** 22+
- **pnpm** 9+
- **Rust** stable toolchain (only required when modifying \`crates/trace-codec\`)

## Installation

\`\`\`bash
git clone <repository-url>
cd traceql-core
pnpm install
\`\`\`

## Running Checks

\`\`\`bash
# Run TypeScript type checks
pnpm typecheck

# Run parser and optimizer unit tests
pnpm test

# Start HTTP server against sample fixtures
pnpm --filter @traceql/server dev
\`\`\`

## Troubleshooting

- If native bindings fail to load, rebuild with \`cargo build --release --manifest-path crates/trace-codec/Cargo.toml\`.
- Ensure your Node.js architecture matches the compiled \`.node\` binary.
`,
    },
    {
      id: 'onboarding',
      title: 'Contributor Onboarding Guide',
      filename: 'CONTRIBUTING.md',
      description: 'First-PR checklist, code conventions, and recommended starter modules.',
      lastUpdated: '2026-12-18T12:00:00Z',
      origin: 'mock',
      content: `# Contributing to traceql-core

Welcome! Thank you for helping improve open-source trace tooling.

## Best Modules for Your First PR

1. **\`packages/query-engine/src/parser/lexer.ts\`** — Pure TypeScript with thorough unit tests and zero external dependencies.
2. **\`packages/query-engine/src/planner/optimizer.ts\`** — Clear predicate pushdown transforms that are easy to test with fixtures.
3. **\`packages/config/src/loader.ts\`** — Small schema module ideal for documentation and validation improvements.

## Pull Request Checklist

- Keep changes focused on a single module or issue whenever possible.
- Add or update unit tests alongside behavioral changes.
- Run \`pnpm typecheck && pnpm test\` before opening a pull request.
- Clearly note whether benchmarks were run if modifying \`executor.ts\` or \`trace-codec\`.
`,
    },
  ],
  'repo-kestrel': [
    {
      id: 'readme',
      title: 'README Overview',
      filename: 'README.md',
      description: 'Overview of kestrel-http goals, packages, and local run instructions.',
      lastUpdated: '2026-12-19T22:45:00Z',
      origin: 'mock',
      content: `# kestrel-http

Zero-allocation HTTP/2 router and connection pool written in Go.

> **Sample Preview:** Generated from mock metadata for kestrel-http.

## Packages

- \`cmd/kestrel/main.go\` — CLI entrypoint and signal handling.
- \`internal/server\` — HTTP/2 listener and idle connection timeouts.
- \`internal/router\` — Radix-tree matcher for zero-allocation dispatch.
- \`internal/pool\` — Sharded upstream connection pool.

\`\`\`bash
go test ./...
go run ./cmd/kestrel
\`\`\`
`,
    },
    {
      id: 'architecture',
      title: 'Architecture Documentation',
      filename: 'ARCHITECTURE.md',
      description: 'Listener lifecycle, router internals, and pool sharding notes.',
      lastUpdated: '2026-12-19T22:45:00Z',
      origin: 'mock',
      content: `# Architecture

\`kestrel-http\` isolates request routing from connection pooling to minimize lock contention under concurrent HTTP/2 streams.

- Requests enter through \`internal/server/listener.go\`.
- Paths match against the immutable radix tree in \`internal/router/radix.go\`.
- Upstream sockets are leased and returned via \`internal/pool/conn_pool.go\`.
`,
    },
    {
      id: 'setup',
      title: 'Setup Instructions',
      filename: 'SETUP.md',
      description: 'Go version requirements and benchmark invocation.',
      lastUpdated: '2026-12-19T22:45:00Z',
      origin: 'mock',
      content: `# Setup

## Requirements

- Go 1.23+

\`\`\`bash
go test -race ./...
go test -bench=. ./internal/router
\`\`\`
`,
    },
    {
      id: 'onboarding',
      title: 'Contributor Onboarding Guide',
      filename: 'CONTRIBUTING.md',
      description: 'Starter guide for Go contributors.',
      lastUpdated: '2026-12-19T22:45:00Z',
      origin: 'mock',
      content: `# Contributing

Start with table-driven tests inside \`internal/router/radix_test.go\` or middleware helpers in \`internal/middleware/chain.go\`. Run \`go test -race ./...\` before submitting changes.
`,
    },
  ],
  'repo-pgdrift': [
    {
      id: 'readme',
      title: 'README Overview',
      filename: 'README.md',
      description: 'CLI usage and schema snapshot design.',
      lastUpdated: '2026-12-10T11:12:00Z',
      origin: 'mock',
      content: `# pg-drift

CLI schema diff detector and safe migration verifier for PostgreSQL.

\`\`\`bash
uv run pgdrift diff --source postgres://... --target postgres://...
\`\`\`
`,
    },
    {
      id: 'architecture',
      title: 'Architecture Documentation',
      filename: 'ARCHITECTURE.md',
      description: 'Catalog introspection and lock-risk evaluation flow.',
      lastUpdated: '2026-12-10T11:12:00Z',
      origin: 'mock',
      content: `# Architecture

\`pgdrift/introspect.py\` snapshots catalog tables in read-only mode, \`diff.py\` produces normalized structural deltas, and \`rules.py\` flags lock-heavy DDL operations.
`,
    },
    {
      id: 'setup',
      title: 'Setup Instructions',
      filename: 'SETUP.md',
      description: 'Python environment and pytest commands.',
      lastUpdated: '2026-12-10T11:12:00Z',
      origin: 'mock',
      content: `# Setup

\`\`\`bash
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
pytest
\`\`\`
`,
    },
    {
      id: 'onboarding',
      title: 'Contributor Onboarding Guide',
      filename: 'CONTRIBUTING.md',
      description: 'How to add safety rules and fixtures.',
      lastUpdated: '2026-12-10T11:12:00Z',
      origin: 'mock',
      content: `# Contributing

New lock-safety checks belong in \`src/pgdrift/rules.py\` with corresponding unit tests demonstrating both flagged and safe DDL statements.
`,
    },
  ],
};
