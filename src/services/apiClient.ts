import type {
  ActivityEvent,
  AnalysisJob,
  AnalysisStatus,
  ChatMessage,
  ConnectionState,
  ContributionOpportunity,
  DocSectionId,
  DocumentationDraft,
  LanguageStat,
  Repository,
  RuntimeStatus,
  SourceCitation,
} from '@/src/types';
import type {
  ArchDependencyEdge,
  ArchModuleNode,
  ArchSymbol,
  ArchSymbolKind,
  ArchitectureGraph,
  EnrichedArchNode,
} from '@/src/types/architecture';

const DEFAULT_TIMEOUT_MS = 8000;

export function getDefaultApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return normalizeBaseUrl(envUrl && envUrl.trim() ? envUrl : 'http://127.0.0.1:8765');
}

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(message: string, status = 0, detail = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  const base = normalizeBaseUrl(baseUrl) || getDefaultApiBaseUrl();
  let res: Response;
  try {
    res = await fetchWithTimeout(`${base}${path}`, options, timeoutMs);
  } catch (err) {
    const message =
      err instanceof DOMException && err.name === 'AbortError'
        ? `Request to ${path} timed out after ${Math.round(timeoutMs / 1000)}s.`
        : `Unable to reach RepoPilot backend at ${base}.`;
    throw new ApiError(message, 0, String(err));
  }

  if (!res.ok) {
    let detail = '';
    try {
      const errBody = (await res.json()) as { detail?: string };
      detail = errBody.detail ?? '';
    } catch {
      detail = await res.text().catch(() => '');
    }
    throw new ApiError(
      detail || `Backend returned HTTP ${res.status} for ${path}`,
      res.status,
      detail
    );
  }

  return (await res.json()) as T;
}

export interface ApiProbeResult {
  state: ConnectionState;
  message: string;
}

interface BackendAIHealthDto {
  ai_enabled: boolean;
  ollama_reachable: boolean;
  ollama_base_url: string;
  configured_chat_model: string;
  configured_embed_model: string;
  available_models: string[];
  message: string;
}

interface BackendRepositoryDto {
  id: string;
  name: string;
  local_path: string;
  description: string;
  default_branch: string;
  primary_language: string;
  status: string;
  origin: 'backend';
  last_indexed_at: string | null;
  added_at: string | null;
  indexed_files: number;
  extracted_symbols: number;
  detected_dependencies: number;
  languages: LanguageStat[];
}

interface BackendJobDto {
  id: string;
  repository_id: string;
  repository_name: string;
  task: AnalysisJob['task'];
  status: AnalysisJob['status'];
  duration_sec: number | null;
  started_at: string;
  origin: 'backend';
  error_message: string | null;
}

interface BackendActivityDto {
  id: string;
  repository_id: string;
  repository_name: string;
  kind: ActivityEvent['kind'];
  summary: string;
  timestamp: string;
  origin: 'backend';
}

interface BackendGraphDto {
  repository_id: string;
  origin: 'backend';
  last_analyzed_at: string | null;
  nodes: Array<{
    id: string;
    label: string;
    file_path: string;
    kind: ArchModuleNode['kind'];
    language: string;
    layer: number;
    line_count: number;
    exports: string[];
    imports: string[];
    symbols: Array<{
      name: string;
      kind: string;
      signature: string;
      line: number;
    }>;
    symbol_count: number;
    position: { x: number; y: number };
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    kind: 'internal' | 'external' | 'entry';
    label: string | null;
  }>;
}

interface BackendSymbolsDto {
  repository_id: string;
  symbols: Array<{
    name: string;
    kind: string;
    file_path: string;
    start_line: number;
    end_line: number;
    signature: string;
  }>;
}

interface BackendAskDto {
  answer: string;
  sources: SourceCitation[];
  model: string;
  role: string;
  mode: 'ai' | 'deterministic_fallback';
  rejected_citations: number;
  error: {
    code: string;
    message: string;
    fallback_used: boolean;
  } | null;
}

interface BackendContributionDto {
  summary: string;
  recommended_tasks: string[];
  suggested_tests: string[];
  sources: SourceCitation[];
  model: string;
  mode: 'ai' | 'deterministic_fallback';
  error: {
    code: string;
    message: string;
    fallback_used: boolean;
  } | null;
}

interface BackendDocumentationDto {
  section: DocSectionId;
  title: string;
  content: string;
  sources: SourceCitation[];
  model: string;
  mode: 'ai' | 'deterministic_fallback';
  error: {
    code: string;
    message: string;
    fallback_used: boolean;
  } | null;
}

function mapStatus(raw: string): AnalysisStatus {
  if (
    raw === 'indexed' ||
    raw === 'indexing' ||
    raw === 'pending_verification' ||
    raw === 'failed' ||
    raw === 'stale'
  ) {
    return raw;
  }
  return 'pending_verification';
}

function mapSymbolKind(raw: string): ArchSymbolKind {
  if (raw === 'function' || raw === 'class' || raw === 'interface' || raw === 'const' || raw === 'type') {
    return raw;
  }
  return 'function';
}

function mapRepository(dto: BackendRepositoryDto): Repository {
  return {
    id: dto.id,
    name: dto.name,
    localPath: dto.local_path,
    description: dto.description,
    defaultBranch: dto.default_branch,
    primaryLanguage: dto.primary_language || 'Unknown',
    languages: dto.languages ?? [],
    status: mapStatus(dto.status),
    origin: 'backend',
    lastIndexedAt: dto.last_indexed_at,
    indexedFiles: dto.indexed_files,
    extractedSymbols: dto.extracted_symbols,
    detectedDependencies: dto.detected_dependencies,
    commitHash: null,
    addedAt: dto.added_at ?? new Date().toISOString(),
  };
}

export async function probeBackend(backendApiUrl: string): Promise<ApiProbeResult> {
  const base = normalizeBaseUrl(backendApiUrl);
  if (!base) {
    return { state: 'disconnected', message: 'No backend API address configured.' };
  }
  try {
    await requestJson<{ status: string }>(base, '/health', { method: 'GET' }, 3500);
    return { state: 'connected', message: `Connected to ${base}` };
  } catch (err) {
    return {
      state: 'disconnected',
      message:
        err instanceof Error
          ? err.message
          : `Unreachable at ${base}. Enable demo mode or start the backend.`,
    };
  }
}

/**
 * Checks both backend liveness and Ollama availability via the backend's /api/v1/ai/health
 * endpoint so the browser never calls Ollama directly.
 */
export async function checkRuntimeStatus(
  backendApiUrl: string,
  _ollamaBaseUrl?: string
): Promise<RuntimeStatus> {
  const backend = await probeBackend(backendApiUrl);
  if (backend.state !== 'connected') {
    return {
      backend: 'disconnected',
      backendMessage: backend.message,
      ollama: 'disconnected',
      ollamaMessage: 'Backend offline — Ollama status checked through backend API.',
      availableModels: [],
      lastCheckedAt: new Date().toISOString(),
    };
  }

  try {
    const aiHealth = await requestJson<BackendAIHealthDto>(
      backendApiUrl,
      '/api/v1/ai/health',
      { method: 'GET' },
      4000
    );
    return {
      backend: 'connected',
      backendMessage: backend.message,
      ollama: aiHealth.ollama_reachable ? 'connected' : 'disconnected',
      ollamaMessage: aiHealth.ollama_reachable
        ? `Connected via backend · ${aiHealth.available_models.length} model(s)`
        : aiHealth.message,
      availableModels: aiHealth.available_models,
      lastCheckedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      backend: 'connected',
      backendMessage: backend.message,
      ollama: 'disconnected',
      ollamaMessage: err instanceof Error ? err.message : 'Unable to query /api/v1/ai/health.',
      availableModels: [],
      lastCheckedAt: new Date().toISOString(),
    };
  }
}

export async function listRepositoriesApi(backendApiUrl: string): Promise<Repository[]> {
  const rows = await requestJson<BackendRepositoryDto[]>(backendApiUrl, '/api/v1/repositories');
  return rows.map(mapRepository);
}

export async function registerRepositoryApi(
  backendApiUrl: string,
  input: {
    name?: string;
    localPath: string;
    description: string;
    defaultBranch: string;
  }
): Promise<Repository> {
  const dto = await requestJson<BackendRepositoryDto>(backendApiUrl, '/api/v1/repositories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: input.name || undefined,
      local_path: input.localPath,
      description: input.description,
      default_branch: input.defaultBranch || 'main',
    }),
  });
  return mapRepository(dto);
}

export async function deleteRepositoryApi(
  backendApiUrl: string,
  repositoryId: string
): Promise<void> {
  await requestJson<{ status: string }>(
    backendApiUrl,
    `/api/v1/repositories/${encodeURIComponent(repositoryId)}`,
    { method: 'DELETE' }
  );
}

export async function startIndexingJobApi(
  backendApiUrl: string,
  repositoryId: string
): Promise<AnalysisJob> {
  const dto = await requestJson<BackendJobDto>(
    backendApiUrl,
    `/api/v1/repositories/${encodeURIComponent(repositoryId)}/jobs`,
    { method: 'POST' }
  );
  return {
    id: dto.id,
    repositoryId: dto.repository_id,
    repositoryName: dto.repository_name,
    task: dto.task,
    status: dto.status,
    durationSec: dto.duration_sec,
    startedAt: dto.started_at,
    origin: 'backend',
    errorMessage: dto.error_message ?? undefined,
  };
}

export async function listAnalysisJobsApi(
  backendApiUrl: string,
  repositoryId?: string
): Promise<AnalysisJob[]> {
  const qs = repositoryId ? `?repository_id=${encodeURIComponent(repositoryId)}` : '';
  const rows = await requestJson<BackendJobDto[]>(backendApiUrl, `/api/v1/jobs${qs}`);
  return rows.map((dto) => ({
    id: dto.id,
    repositoryId: dto.repository_id,
    repositoryName: dto.repository_name,
    task: dto.task,
    status: dto.status,
    durationSec: dto.duration_sec,
    startedAt: dto.started_at,
    origin: 'backend',
    errorMessage: dto.error_message ?? undefined,
  }));
}

export async function listActivityApi(
  backendApiUrl: string,
  repositoryId?: string
): Promise<ActivityEvent[]> {
  const qs = repositoryId ? `?repository_id=${encodeURIComponent(repositoryId)}` : '';
  const rows = await requestJson<BackendActivityDto[]>(backendApiUrl, `/api/v1/activity${qs}`);
  return rows.map((dto) => ({
    id: dto.id,
    repositoryId: dto.repository_id,
    repositoryName: dto.repository_name,
    kind: dto.kind,
    summary: dto.summary,
    timestamp: dto.timestamp,
    origin: 'backend',
  }));
}

export async function getRepositoryGraphApi(
  backendApiUrl: string,
  repositoryName: string,
  repositoryId: string
): Promise<ArchitectureGraph> {
  const dto = await requestJson<BackendGraphDto>(
    backendApiUrl,
    `/api/v1/repositories/${encodeURIComponent(repositoryId)}/graph`
  );

  const upstreamMap = new Map<string, Set<string>>();
  const downstreamMap = new Map<string, Set<string>>();
  for (const node of dto.nodes) {
    upstreamMap.set(node.id, new Set());
    downstreamMap.set(node.id, new Set());
  }
  for (const edge of dto.edges) {
    downstreamMap.get(edge.source)?.add(edge.target);
    upstreamMap.get(edge.target)?.add(edge.source);
  }

  const enrichedNodes: EnrichedArchNode[] = dto.nodes.map((node) => {
    const upstreamIds = Array.from(upstreamMap.get(node.id) ?? []);
    const downstreamIds = Array.from(downstreamMap.get(node.id) ?? []);
    const symbols: ArchSymbol[] = node.symbols.map((s) => ({
      name: s.name,
      kind: mapSymbolKind(s.kind),
      signature: s.signature,
      line: s.line,
    }));
    return {
      id: node.id,
      label: node.label,
      filePath: node.file_path,
      kind: node.kind,
      language: node.language,
      layer: node.layer,
      linesOfCode: node.line_count,
      description: `${node.language} module with ${node.symbol_count} extracted Tree-sitter symbol(s).`,
      responsibility: `Exports ${node.exports.length} symbol(s) and imports ${node.imports.length} module(s).`,
      exports: node.exports,
      symbols,
      imports: node.imports,
      isEntryPoint: node.kind === 'entry',
      position: node.position,
      upstreamIds,
      downstreamIds,
      dependentsCount: upstreamIds.length,
      dependenciesCount: downstreamIds.length,
    };
  });

  const edges: ArchDependencyEdge[] = dto.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    kind: e.kind,
    label: e.label ?? undefined,
  }));

  return {
    repositoryId: dto.repository_id,
    repositoryName,
    origin: 'backend',
    commitHash: null,
    lastAnalyzedAt: dto.last_analyzed_at ?? new Date().toISOString(),
    layers: [
      { index: 0, label: 'Entry Points', description: 'Top-level entry modules' },
      { index: 1, label: 'Services & Modules', description: 'Core application modules' },
      { index: 2, label: 'Leaf Packages', description: 'Shared utilities and leaf dependencies' },
    ],
    nodes: enrichedNodes,
    edges,
  };
}

export async function getRepositorySymbolsApi(
  backendApiUrl: string,
  repositoryId: string
): Promise<Array<ArchSymbol & { filePath: string }>> {
  const dto = await requestJson<BackendSymbolsDto>(
    backendApiUrl,
    `/api/v1/repositories/${encodeURIComponent(repositoryId)}/symbols`
  );
  return dto.symbols.map((s) => ({
    name: s.name,
    kind: mapSymbolKind(s.kind),
    signature: s.signature,
    line: s.start_line,
    filePath: s.file_path,
  }));
}

export async function sendChatToBackend(params: {
  backendApiUrl: string;
  repositoryId: string;
  question: string;
  model: string;
  history: ChatMessage[];
}): Promise<ChatMessage> {
  const data = await requestJson<BackendAskDto>(
    params.backendApiUrl,
    `/api/v1/repositories/${encodeURIComponent(params.repositoryId)}/ask`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: params.question,
        model: params.model,
        history: params.history.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      }),
    },
    35000
  );

  return {
    id: `msg-${Date.now()}`,
    role: 'assistant',
    content: data.answer,
    timestamp: new Date().toISOString(),
    sources: (data.sources ?? []).map((src) => ({ ...src, origin: 'backend' as const })),
    origin: 'backend',
    modelName:
      data.mode === 'deterministic_fallback'
        ? `${data.model} (deterministic fallback)`
        : data.model ?? params.model,
    errorDetail: data.error?.message,
  };
}

export async function fetchContributionsApi(params: {
  backendApiUrl: string;
  repositoryId: string;
  focusArea?: string;
  difficulty?: 'beginner' | 'intermediate' | 'advanced' | 'any';
  model?: string;
}): Promise<ContributionOpportunity[]> {
  const data = await requestJson<BackendContributionDto>(
    params.backendApiUrl,
    `/api/v1/repositories/${encodeURIComponent(params.repositoryId)}/contributions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        focus_area: params.focusArea ?? '',
        difficulty: params.difficulty ?? 'any',
        model: params.model,
      }),
    },
    35000
  );

  const relatedFiles = Array.from(new Set(data.sources.map((s) => s.filePath)));
  const relatedFunctions = Array.from(
    new Set(data.sources.map((s) => s.symbolName).filter((s): s is string => Boolean(s)))
  );
  const diff: ContributionOpportunity['difficulty'] =
    params.difficulty && params.difficulty !== 'any' ? params.difficulty : 'beginner';

  return [
    {
      id: `contrib-${params.repositoryId}-${Date.now()}`,
      repositoryId: params.repositoryId,
      title: data.recommended_tasks[0] || 'Repository contribution guidance',
      category: 'good_first_issue',
      difficulty: diff,
      difficultyExplanation:
        data.mode === 'deterministic_fallback'
          ? `Generated deterministically from indexed files (${data.error?.message ?? 'Ollama offline'}).`
          : `Generated by Contribution Advisor (${data.model}).`,
      summary: data.summary,
      verifiedFacts: {
        relatedFiles,
        relatedFunctions,
        evidenceNote: `${data.sources.length} verified source citation(s) attached.`,
      },
      aiSuggestions: {
        implementationSteps: data.recommended_tasks,
        suggestedTests: data.suggested_tests,
        potentialRisks:
          data.error?.message || 'Verify edge cases and run the repository test suite.',
      },
      estimatedEffort: '1–3 hours',
      origin: 'backend',
    },
  ];
}

export async function fetchDocumentationSectionApi(params: {
  backendApiUrl: string;
  repositoryId: string;
  section: DocSectionId;
  model?: string;
}): Promise<DocumentationDraft> {
  const data = await requestJson<BackendDocumentationDto>(
    params.backendApiUrl,
    `/api/v1/repositories/${encodeURIComponent(params.repositoryId)}/documentation`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        section: params.section,
        model: params.model,
      }),
    },
    35000
  );

  const filenameMap: Record<DocSectionId, string> = {
    readme: 'README.md',
    architecture: 'ARCHITECTURE.md',
    setup: 'SETUP.md',
    onboarding: 'CONTRIBUTING.md',
  };

  return {
    id: data.section,
    title: data.title,
    filename: filenameMap[data.section] ?? 'DOC.md',
    description:
      data.mode === 'deterministic_fallback'
        ? `Deterministic draft (${data.error?.message ?? 'Ollama offline'})`
        : `Generated by ${data.model}`,
    content: data.content,
    lastUpdated: new Date().toISOString(),
    origin: 'backend',
  };
}
