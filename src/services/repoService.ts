import { sendChatToBackend } from '@/src/services/apiClient';
import { getArchitectureGraph } from '@/src/services/architectureService';
import {
  DEFAULT_SETTINGS,
  MOCK_ACTIVITY,
  MOCK_ANALYSIS_JOBS,
  MOCK_CONTRIBUTIONS,
  MOCK_DOCS,
  MOCK_INITIAL_CONVERSATIONS,
  MOCK_REPOSITORIES,
  MOCK_SUGGESTED_QUESTIONS,
} from '@/src/services/mockData';
import type {
  ActivityEvent,
  AnalysisJob,
  AppSettings,
  ChatMessage,
  ContributionOpportunity,
  DashboardSummary,
  DocumentationDraft,
  LanguageStat,
  Repository,
  RepositoryGraph,
} from '@/src/types';

const STORAGE_KEYS = {
  REPOS: 'repopilot.repositories.v1',
  SETTINGS: 'repopilot.settings.v1',
  ACTIVE_REPO: 'repopilot.active_repo.v1',
  ACTIVITY: 'repopilot.activity.v1',
  CONVERSATIONS: 'repopilot.conversations.v1',
  SEEDED: 'repopilot.seeded.v1',
} as const;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully
  }
}

export function loadSettings(): AppSettings {
  const stored = safeReadJson<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS, {});
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    privacy: {
      ...DEFAULT_SETTINGS.privacy,
      ...(stored.privacy ?? {}),
    },
  };
}

export function saveSettings(settings: AppSettings): void {
  safeWriteJson(STORAGE_KEYS.SETTINGS, settings);
}

export function loadRepositories(seedIfFirstVisit = true): Repository[] {
  const hasSeeded = window.localStorage.getItem(STORAGE_KEYS.SEEDED);
  if (!hasSeeded) {
    if (seedIfFirstVisit) {
      safeWriteJson(STORAGE_KEYS.REPOS, MOCK_REPOSITORIES);
      safeWriteJson(STORAGE_KEYS.ACTIVITY, MOCK_ACTIVITY);
      window.localStorage.setItem(STORAGE_KEYS.SEEDED, 'true');
      return MOCK_REPOSITORIES;
    }
    return [];
  }
  return safeReadJson<Repository[]>(STORAGE_KEYS.REPOS, []);
}

export function saveRepositories(repos: Repository[]): void {
  window.localStorage.setItem(STORAGE_KEYS.SEEDED, 'true');
  safeWriteJson(STORAGE_KEYS.REPOS, repos);
}

export function loadSampleRepositories(): Repository[] {
  saveRepositories(MOCK_REPOSITORIES);
  safeWriteJson(STORAGE_KEYS.ACTIVITY, MOCK_ACTIVITY);
  return MOCK_REPOSITORIES;
}

export function clearAllRepositories(): void {
  saveRepositories([]);
  safeWriteJson(STORAGE_KEYS.ACTIVITY, []);
  window.localStorage.removeItem(STORAGE_KEYS.ACTIVE_REPO);
}

export function loadActiveRepoId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.ACTIVE_REPO);
  } catch {
    return null;
  }
}

export function saveActiveRepoId(id: string | null): void {
  try {
    if (id) {
      window.localStorage.setItem(STORAGE_KEYS.ACTIVE_REPO, id);
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.ACTIVE_REPO);
    }
  } catch {
    // Ignore storage failures
  }
}

export function loadActivityEvents(): ActivityEvent[] {
  return safeReadJson<ActivityEvent[]>(STORAGE_KEYS.ACTIVITY, []);
}

export function appendActivityEvent(event: ActivityEvent): ActivityEvent[] {
  const current = loadActivityEvents();
  const next = [event, ...current].slice(0, 40);
  safeWriteJson(STORAGE_KEYS.ACTIVITY, next);
  return next;
}

export function getAnalysisJobs(repositoryIds: string[]): AnalysisJob[] {
  const set = new Set(repositoryIds);
  return MOCK_ANALYSIS_JOBS.filter((job) => set.has(job.repositoryId));
}

export function computeDashboardSummary(repos: Repository[]): DashboardSummary {
  const indexed = repos.filter((r) => r.status === 'indexed' || r.status === 'stale');
  const indexedFiles = indexed.reduce((sum, r) => sum + (r.indexedFiles ?? 0), 0);
  const extractedSymbols = indexed.reduce((sum, r) => sum + (r.extractedSymbols ?? 0), 0);
  const detectedDependencies = indexed.reduce(
    (sum, r) => sum + (r.detectedDependencies ?? 0),
    0
  );

  const langMap = new Map<string, { files: number; lines: number }>();
  for (const repo of repos) {
    for (const lang of repo.languages) {
      const prev = langMap.get(lang.language) ?? { files: 0, lines: 0 };
      langMap.set(lang.language, {
        files: prev.files + lang.files,
        lines: prev.lines + lang.lines,
      });
    }
  }

  const totalLines = Array.from(langMap.values()).reduce((s, l) => s + l.lines, 0);
  const languageDistribution: LanguageStat[] = Array.from(langMap.entries())
    .map(([language, stats]) => ({
      language,
      files: stats.files,
      lines: stats.lines,
      percentage: totalLines > 0 ? Math.round((stats.lines / totalLines) * 100) : 0,
    }))
    .sort((a, b) => b.lines - a.lines);

  return {
    totalRepositories: repos.length,
    indexedRepositories: indexed.length,
    indexedFiles,
    extractedSymbols,
    detectedDependencies,
    languageDistribution,
  };
}

export function createPendingRepository(input: {
  name: string;
  localPath: string;
  description: string;
  defaultBranch: string;
  primaryLanguage: string;
}): Repository {
  const normalizedPath = input.localPath.trim();
  const inferredName =
    input.name.trim() ||
    normalizedPath.split(/[\\/]/).filter(Boolean).pop() ||
    'untitled-repo';

  return {
    id: `repo-${Date.now()}`,
    name: inferredName,
    localPath: normalizedPath,
    description: input.description.trim() || 'Local repository registered for backend indexing.',
    defaultBranch: input.defaultBranch.trim() || 'main',
    primaryLanguage: input.primaryLanguage || 'Unknown',
    languages: [],
    status: 'pending_verification',
    origin: 'mock',
    lastIndexedAt: null,
    indexedFiles: null,
    extractedSymbols: null,
    detectedDependencies: null,
    commitHash: null,
    addedAt: new Date().toISOString(),
    statusNote:
      'Path registered locally in the UI. Not indexed — connect a RepoPilot backend to verify and scan files.',
  };
}

export function getRepositoryGraph(repositoryId: string): RepositoryGraph | null {
  const graph = getArchitectureGraph(repositoryId);
  if (!graph) return null;
  return {
    repositoryId: graph.repositoryId,
    origin: graph.origin,
    nodes: graph.nodes.map((node) => ({
      id: node.id,
      label: node.label,
      filePath: node.filePath,
      kind: node.kind,
      language: node.language,
      linesOfCode: node.linesOfCode,
      exports: node.exports,
      imports: node.imports,
      description: node.description,
      dependentsCount: node.dependentsCount,
      dependenciesCount: node.dependenciesCount,
      isEntryPoint: node.isEntryPoint,
      layer: node.layer,
      position: node.position,
    })),
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.label,
      kind:
        edge.kind === 'entry' || edge.kind === 'external' ? edge.kind : 'internal',
    })),
  };
}

export function getSuggestedQuestions(repositoryId: string): string[] {
  return MOCK_SUGGESTED_QUESTIONS[repositoryId] ?? [
    'What are the main entry points once this repository is indexed?',
    'How should I configure RepoPilot exclusions for this project?',
  ];
}

export function loadConversation(repositoryId: string): ChatMessage[] {
  const all = safeReadJson<Record<string, ChatMessage[]>>(STORAGE_KEYS.CONVERSATIONS, {});
  if (all[repositoryId]) return all[repositoryId];
  return MOCK_INITIAL_CONVERSATIONS[repositoryId] ?? [];
}

export function saveConversation(repositoryId: string, messages: ChatMessage[]): void {
  const all = safeReadJson<Record<string, ChatMessage[]>>(STORAGE_KEYS.CONVERSATIONS, {});
  all[repositoryId] = messages;
  safeWriteJson(STORAGE_KEYS.CONVERSATIONS, all);
}

export function clearConversation(repositoryId: string): void {
  const all = safeReadJson<Record<string, ChatMessage[]>>(STORAGE_KEYS.CONVERSATIONS, {});
  delete all[repositoryId];
  safeWriteJson(STORAGE_KEYS.CONVERSATIONS, all);
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Generation stopped by user.', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Generation stopped by user.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function streamPreviewText(
  fullText: string,
  onChunk: ((partialText: string) => void) | undefined,
  signal: AbortSignal | undefined
): Promise<void> {
  if (!onChunk) return;
  const words = fullText.split(/(\s+)/);
  let built = '';
  const step = 4;
  for (let i = 0; i < words.length; i += step) {
    if (signal?.aborted) {
      throw new DOMException('Generation stopped by user.', 'AbortError');
    }
    built += words.slice(i, i + step).join('');
    onChunk(built);
    await abortableDelay(24, signal);
  }
}

export async function askRepositoryAssistant(params: {
  repository: Repository;
  question: string;
  history: ChatMessage[];
  settings: AppSettings;
  backendConnected: boolean;
  simulateError?: boolean;
  onChunk?: (partialText: string) => void;
  signal?: AbortSignal;
}): Promise<ChatMessage> {
  if (params.simulateError) {
    await abortableDelay(450, params.signal);
    throw new Error(
      `Unable to reach RepoPilot backend at ${params.settings.backendApiUrl}. Check Settings or verify the local service is running.`
    );
  }

  if (params.backendConnected) {
    const res = await sendChatToBackend({
      backendApiUrl: params.settings.backendApiUrl,
      repositoryId: params.repository.id,
      question: params.question,
      model: params.settings.chatModel,
      history: params.history,
    });
    params.onChunk?.(res.content);
    return res;
  }

  if (!params.settings.useSampleDataWhenOffline) {
    throw new Error(
      `RepoPilot backend is disconnected (${params.settings.backendApiUrl}). Connect the backend or enable Demo Mode in Settings.`
    );
  }

  // Offline preview mode: strictly zero fabricated citations, line ranges, or snippets.
  await abortableDelay(420, params.signal);

  let answer = '';
  let modelLabel = 'Offline preview (no citations)';

  if (params.repository.status === 'pending_verification') {
    modelLabel = 'Offline preview (unindexed repository)';
    answer = `**${params.repository.name}** is registered locally at \`${params.repository.localPath}\`, but it has not been indexed by a RepoPilot backend yet.

Because no verified AST index or embeddings exist for this path, **no file citations, line ranges, or code snippets are attached**.

To enable repository-grounded answers:
1. Start the local RepoPilot backend at \`${params.settings.backendApiUrl}\`.
2. Ensure Ollama is running with \`${params.settings.chatModel}\` and \`${params.settings.embeddingModel}\`.
3. Verify and index this repository from **Repositories**.`;
  } else {
    const graph = getArchitectureGraph(params.repository.id);
    const qLower = params.question.toLowerCase();
    const matchedNode = graph?.nodes.find((node) => {
      return (
        qLower.includes(node.label.toLowerCase().split('/')[0]) ||
        qLower.includes(node.filePath.toLowerCase()) ||
        node.exports.some((exp) => qLower.includes(exp.toLowerCase()))
      );
    });

    if (matchedNode) {
      answer = `No live backend is connected, so I cannot read files or verify line ranges from disk for **${params.repository.name}**.

From the bundled **sample architecture graph** only, you may want to inspect:
- **Module:** \`${matchedNode.filePath}\`
- **Role:** ${matchedNode.description}
- **Sample exports:** ${matchedNode.exports.map((e) => `\`${e}\``).join(', ') || 'None recorded'}

No verified source citation was fabricated for this response. Connect a RepoPilot backend and Ollama runtime in **Settings** to retrieve real file paths, exact line ranges, and code excerpts.`;
    } else {
      answer = `No live RepoPilot backend is reachable at \`${params.settings.backendApiUrl}\`, so I cannot search source files or verify code for **${params.repository.name}**.

To protect accuracy, **zero citations, line numbers, or code snippets were attached** to this reply.

Next steps:
1. Configure your backend endpoint and Ollama models in **Settings**.
2. Once connected, re-run this question to stream answers backed by verified file excerpts.`;
    }
  }

  await streamPreviewText(answer, params.onChunk, params.signal);

  return {
    id: `msg-${Date.now()}`,
    role: 'assistant',
    origin: 'mock',
    modelName: modelLabel,
    timestamp: new Date().toISOString(),
    content: answer,
    sources: [],
  };
}

export function getContributions(repositoryId?: string): ContributionOpportunity[] {
  if (!repositoryId) return MOCK_CONTRIBUTIONS;
  return MOCK_CONTRIBUTIONS.filter((c) => c.repositoryId === repositoryId);
}

export function getDocumentationDrafts(repositoryId: string): DocumentationDraft[] {
  return MOCK_DOCS[repositoryId] ?? [];
}
