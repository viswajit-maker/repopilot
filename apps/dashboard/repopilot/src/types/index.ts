export type AnalysisStatus =
  | 'indexed'
  | 'indexing'
  | 'pending_verification'
  | 'failed'
  | 'stale';

export type DataOrigin = 'mock' | 'backend';

export interface LanguageStat {
  language: string;
  percentage: number;
  files: number;
  lines: number;
}

export interface Repository {
  id: string;
  name: string;
  localPath: string;
  description: string;
  defaultBranch: string;
  primaryLanguage: string;
  languages: LanguageStat[];
  status: AnalysisStatus;
  origin: DataOrigin;
  lastIndexedAt: string | null;
  indexedFiles: number | null;
  extractedSymbols: number | null;
  detectedDependencies: number | null;
  commitHash: string | null;
  addedAt: string;
  statusNote?: string;
}

export interface ActivityEvent {
  id: string;
  repositoryId: string;
  repositoryName: string;
  kind: 'index' | 'graph' | 'docs' | 'scan' | 'register';
  summary: string;
  timestamp: string;
  origin: DataOrigin;
}

export interface AnalysisJob {
  id: string;
  repositoryId: string;
  repositoryName: string;
  task: 'Full AST index' | 'Incremental re-index' | 'Dependency graph' | 'Embedding generation';
  status: 'completed' | 'running' | 'queued' | 'failed';
  durationSec: number | null;
  startedAt: string;
  origin: DataOrigin;
  errorMessage?: string;
}

export type ArchNodeKind = 'entry' | 'package' | 'module' | 'service' | 'external';

export interface ArchNodeDetails {
  id: string;
  label: string;
  filePath: string;
  kind: ArchNodeKind;
  language: string;
  linesOfCode: number;
  exports: string[];
  imports: string[];
  description: string;
  dependentsCount: number;
  dependenciesCount: number;
  isEntryPoint?: boolean;
  layer: number;
}

export interface ArchGraphEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  kind: 'internal' | 'external' | 'entry';
}

export interface ArchGraphPosition {
  id: string;
  x: number;
  y: number;
}

export interface RepositoryGraph {
  repositoryId: string;
  origin: DataOrigin;
  nodes: (ArchNodeDetails & { position: { x: number; y: number } })[];
  edges: ArchGraphEdge[];
}

export interface SourceCitation {
  id: string;
  filePath: string;
  startLine: number;
  endLine: number;
  symbolName?: string;
  snippet: string;
  relevanceNote: string;
  origin: DataOrigin;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  sources?: SourceCitation[];
  origin?: DataOrigin;
  isError?: boolean;
  errorDetail?: string;
  modelName?: string;
}

export type ContributionDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type ContributionCategory = 'good_first_issue' | 'testing' | 'docs' | 'refactor' | 'bug_fix';

export interface ContributionOpportunity {
  id: string;
  repositoryId: string;
  title: string;
  category: ContributionCategory;
  difficulty: ContributionDifficulty;
  difficultyExplanation: string;
  summary: string;
  verifiedFacts: {
    issueRef?: string;
    relatedFiles: string[];
    relatedFunctions: string[];
    evidenceNote: string;
  };
  aiSuggestions: {
    implementationSteps: string[];
    suggestedTests: string[];
    potentialRisks: string;
  };
  estimatedEffort: string;
  origin: DataOrigin;
}

export type DocSectionId = 'readme' | 'architecture' | 'setup' | 'onboarding';

export interface DocumentationDraft {
  id: DocSectionId;
  title: string;
  filename: string;
  description: string;
  content: string;
  lastUpdated: string;
  origin: DataOrigin;
}

export interface AppSettings {
  backendApiUrl: string;
  ollamaBaseUrl: string;
  chatModel: string;
  embeddingModel: string;
  excludedDirectories: string[];
  excludedFiles: string[];
  privacy: {
    localOnlyMode: boolean;
    disableTelemetry: boolean;
    stripSecretsBeforeEmbedding: boolean;
    confirmExternalRequests: boolean;
  };
  theme: 'dark' | 'light';
  useSampleDataWhenOffline: boolean;
}

export type ConnectionState = 'connected' | 'disconnected' | 'checking';

export interface RuntimeStatus {
  backend: ConnectionState;
  backendMessage: string;
  ollama: ConnectionState;
  ollamaMessage: string;
  availableModels: string[];
  lastCheckedAt: string | null;
}

export interface DashboardSummary {
  totalRepositories: number;
  indexedRepositories: number;
  indexedFiles: number;
  extractedSymbols: number;
  detectedDependencies: number;
  languageDistribution: LanguageStat[];
}
