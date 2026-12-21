import type { ChatMessage, ConnectionState, RuntimeStatus } from '@/src/types';

const DEFAULT_TIMEOUT_MS = 3500;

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

export interface ApiProbeResult {
  state: ConnectionState;
  message: string;
}

export interface OllamaProbeResult extends ApiProbeResult {
  models: string[];
}

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export async function probeBackend(backendApiUrl: string): Promise<ApiProbeResult> {
  const base = normalizeBaseUrl(backendApiUrl);
  if (!base) {
    return { state: 'disconnected', message: 'No backend API address configured.' };
  }
  try {
    const res = await fetchWithTimeout(`${base}/health`, { method: 'GET' });
    if (!res.ok) {
      return {
        state: 'disconnected',
        message: `Backend returned HTTP ${res.status} at ${base}/health.`,
      };
    }
    return { state: 'connected', message: `Connected to ${base}` };
  } catch {
    return {
      state: 'disconnected',
      message: `Unreachable at ${base}. Running in local preview mode.`,
    };
  }
}

export async function probeOllama(ollamaBaseUrl: string): Promise<OllamaProbeResult> {
  const base = normalizeBaseUrl(ollamaBaseUrl);
  if (!base) {
    return { state: 'disconnected', message: 'No Ollama address configured.', models: [] };
  }
  try {
    const res = await fetchWithTimeout(`${base}/api/tags`, { method: 'GET' });
    if (!res.ok) {
      return {
        state: 'disconnected',
        message: `Ollama returned HTTP ${res.status}.`,
        models: [],
      };
    }
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const models = (data.models ?? [])
      .map((m) => m.name)
      .filter((name): name is string => typeof name === 'string' && name.length > 0);
    return {
      state: 'connected',
      message:
        models.length > 0
          ? `Connected · ${models.length} local model${models.length === 1 ? '' : 's'} detected`
          : 'Connected · No models pulled yet',
      models,
    };
  } catch {
    return {
      state: 'disconnected',
      message: `Not detected at ${base}.`,
      models: [],
    };
  }
}

export async function checkRuntimeStatus(
  backendApiUrl: string,
  ollamaBaseUrl: string
): Promise<RuntimeStatus> {
  const [backend, ollama] = await Promise.all([
    probeBackend(backendApiUrl),
    probeOllama(ollamaBaseUrl),
  ]);
  return {
    backend: backend.state,
    backendMessage: backend.message,
    ollama: ollama.state,
    ollamaMessage: ollama.message,
    availableModels: ollama.models,
    lastCheckedAt: new Date().toISOString(),
  };
}

export async function sendChatToBackend(params: {
  backendApiUrl: string;
  repositoryId: string;
  question: string;
  model: string;
  history: ChatMessage[];
}): Promise<ChatMessage> {
  const base = normalizeBaseUrl(params.backendApiUrl);
  const res = await fetchWithTimeout(
    `${base}/api/v1/repositories/${encodeURIComponent(params.repositoryId)}/ask`,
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
    30000
  );

  if (!res.ok) {
    throw new Error(`Backend query failed with HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    answer: string;
    sources?: ChatMessage['sources'];
    model?: string;
  };

  return {
    id: `msg-${Date.now()}`,
    role: 'assistant',
    content: data.answer,
    timestamp: new Date().toISOString(),
    sources: (data.sources ?? []).map((src) => ({ ...src, origin: 'backend' as const })),
    origin: 'backend',
    modelName: data.model ?? params.model,
  };
}
