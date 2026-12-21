import { useMutation, useQuery, useQueryClient } from '@/src/lib/queryClient';
import {
  checkRuntimeStatus,
  deleteRepositoryApi,
  fetchContributionsApi,
  fetchDocumentationSectionApi,
  getRepositoryGraphApi,
  getRepositorySymbolsApi,
  listActivityApi,
  listAnalysisJobsApi,
  listRepositoriesApi,
  registerRepositoryApi,
  startIndexingJobApi,
} from '@/src/services/apiClient';
import { getArchitectureGraph } from '@/src/services/architectureService';
import {
  getAnalysisJobs,
  getContributions,
  getDocumentationDrafts,
  loadActivityEvents,
} from '@/src/services/repoService';
import type { DocSectionId, Repository } from '@/src/types';

export const queryKeys = {
  runtime: (apiUrl: string) => ['runtime', apiUrl] as const,
  repositories: (apiUrl: string, demoMode: boolean) => ['repositories', apiUrl, demoMode] as const,
  jobs: (apiUrl: string, repoId?: string) => ['jobs', apiUrl, repoId ?? 'all'] as const,
  activity: (apiUrl: string, repoId?: string) => ['activity', apiUrl, repoId ?? 'all'] as const,
  graph: (apiUrl: string, repoId: string) => ['graph', apiUrl, repoId] as const,
  symbols: (apiUrl: string, repoId: string) => ['symbols', apiUrl, repoId] as const,
  contributions: (apiUrl: string, repoId: string) => ['contributions', apiUrl, repoId] as const,
  docs: (apiUrl: string, repoId: string, section: DocSectionId) =>
    ['docs', apiUrl, repoId, section] as const,
};

export function useRuntimeHealthQuery(backendApiUrl: string) {
  return useQuery({
    queryKey: queryKeys.runtime(backendApiUrl),
    queryFn: () => checkRuntimeStatus(backendApiUrl),
    refetchInterval: 30_000,
    staleTime: 10_000,
  });
}

export function useBackendRepositoriesQuery(
  backendApiUrl: string,
  enabled: boolean
) {
  return useQuery({
    queryKey: queryKeys.repositories(backendApiUrl, false),
    queryFn: () => listRepositoriesApi(backendApiUrl),
    enabled,
    retry: 1,
  });
}

export function useAnalysisJobsQuery(params: {
  backendApiUrl: string;
  backendConnected: boolean;
  demoMode: boolean;
  repositoryIds: string[];
}) {
  return useQuery({
    queryKey: queryKeys.jobs(params.backendApiUrl),
    queryFn: async () => {
      if (params.backendConnected) {
        return listAnalysisJobsApi(params.backendApiUrl);
      }
      if (params.demoMode) {
        return getAnalysisJobs(params.repositoryIds);
      }
      return [];
    },
    refetchInterval: (query) => {
      const jobs = query.state.data ?? [];
      const hasActive = jobs.some((j) => j.status === 'queued' || j.status === 'running');
      return hasActive ? 2000 : false;
    },
  });
}

export function useActivityQuery(params: {
  backendApiUrl: string;
  backendConnected: boolean;
  demoMode: boolean;
}) {
  return useQuery({
    queryKey: queryKeys.activity(params.backendApiUrl),
    queryFn: async () => {
      if (params.backendConnected) {
        return listActivityApi(params.backendApiUrl);
      }
      if (params.demoMode) {
        return loadActivityEvents();
      }
      return [];
    },
  });
}

export function useRepositoryGraphQuery(params: {
  backendApiUrl: string;
  backendConnected: boolean;
  demoMode: boolean;
  repository: Repository | null;
}) {
  return useQuery({
    queryKey: queryKeys.graph(params.backendApiUrl, params.repository?.id ?? 'none'),
    enabled: Boolean(params.repository),
    queryFn: async () => {
      const repo = params.repository;
      if (!repo) return null;
      if (repo.origin === 'backend' && params.backendConnected) {
        if (repo.status !== 'indexed' && repo.status !== 'stale') {
          return null;
        }
        return getRepositoryGraphApi(params.backendApiUrl, repo.name, repo.id);
      }
      if (params.demoMode || repo.origin === 'mock') {
        return getArchitectureGraph(repo.id);
      }
      return null;
    },
    retry: 1,
  });
}

export function useRepositorySymbolsQuery(params: {
  backendApiUrl: string;
  backendConnected: boolean;
  repository: Repository | null;
}) {
  return useQuery({
    queryKey: queryKeys.symbols(params.backendApiUrl, params.repository?.id ?? 'none'),
    enabled: Boolean(
      params.repository &&
        params.repository.origin === 'backend' &&
        params.backendConnected &&
        (params.repository.status === 'indexed' || params.repository.status === 'stale')
    ),
    queryFn: () =>
      getRepositorySymbolsApi(params.backendApiUrl, params.repository!.id),
    retry: 1,
  });
}

export function useContributionsQuery(params: {
  backendApiUrl: string;
  backendConnected: boolean;
  demoMode: boolean;
  repository: Repository | null;
  chatModel: string;
}) {
  return useQuery({
    queryKey: queryKeys.contributions(params.backendApiUrl, params.repository?.id ?? 'none'),
    enabled: Boolean(params.repository),
    queryFn: async () => {
      const repo = params.repository;
      if (!repo) return [];
      if (repo.origin === 'backend' && params.backendConnected) {
        if (repo.status !== 'indexed' && repo.status !== 'stale') {
          return [];
        }
        return fetchContributionsApi({
          backendApiUrl: params.backendApiUrl,
          repositoryId: repo.id,
          model: params.chatModel,
        });
      }
      if (params.demoMode || repo.origin === 'mock') {
        return getContributions(repo.id);
      }
      return [];
    },
    retry: 1,
  });
}

export function useDocumentationQuery(params: {
  backendApiUrl: string;
  backendConnected: boolean;
  demoMode: boolean;
  repository: Repository | null;
  section: DocSectionId;
  chatModel: string;
}) {
  return useQuery({
    queryKey: queryKeys.docs(
      params.backendApiUrl,
      params.repository?.id ?? 'none',
      params.section
    ),
    enabled: Boolean(params.repository),
    queryFn: async () => {
      const repo = params.repository;
      if (!repo) return null;
      if (repo.origin === 'backend' && params.backendConnected) {
        if (repo.status !== 'indexed' && repo.status !== 'stale') {
          return null;
        }
        return fetchDocumentationSectionApi({
          backendApiUrl: params.backendApiUrl,
          repositoryId: repo.id,
          section: params.section,
          model: params.chatModel,
        });
      }
      if (params.demoMode || repo.origin === 'mock') {
        const drafts = getDocumentationDrafts(repo.id);
        return drafts.find((d) => d.id === params.section) ?? drafts[0] ?? null;
      }
      return null;
    },
    retry: 1,
  });
}

export function useRepositoryMutations(backendApiUrl: string) {
  const queryClient = useQueryClient();

  const registerMutation = useMutation({
    mutationFn: (input: {
      name?: string;
      localPath: string;
      description: string;
      defaultBranch: string;
    }) => registerRepositoryApi(backendApiUrl, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repositories'] });
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });

  const indexMutation = useMutation({
    mutationFn: (repositoryId: string) =>
      startIndexingJobApi(backendApiUrl, repositoryId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['repositories'] });
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
      void queryClient.invalidateQueries({ queryKey: ['graph'] });
      void queryClient.invalidateQueries({ queryKey: ['symbols'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (repositoryId: string) =>
      deleteRepositoryApi(backendApiUrl, repositoryId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['repositories'] });
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });

  return {
    registerMutation,
    indexMutation,
    deleteMutation,
  };
}
