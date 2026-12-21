import * as React from 'react';
import {
  useActivityQuery,
  useBackendRepositoriesQuery,
  useRepositoryMutations,
  useRuntimeHealthQuery,
} from '@/src/hooks/useRepoPilotQueries';
import {
  appendActivityEvent,
  clearAllRepositories,
  createPendingRepository,
  loadActiveRepoId,
  loadRepositories,
  loadSampleRepositories,
  loadSettings,
  saveActiveRepoId,
  saveRepositories,
  saveSettings,
} from '@/src/services/repoService';
import type { ActivityEvent, AppSettings, Repository, RuntimeStatus } from '@/src/types';

interface AppContextValue {
  repositories: Repository[];
  activeRepo: Repository | null;
  activeRepoId: string | null;
  setActiveRepoId: (id: string | null) => void;
  addRepository: (input: {
    name: string;
    localPath: string;
    description: string;
    defaultBranch: string;
    primaryLanguage: string;
  }) => Promise<Repository>;
  startIndexing: (repositoryId: string) => Promise<void>;
  removeRepository: (id: string) => Promise<void>;
  restoreSampleWorkspace: () => void;
  clearWorkspace: () => void;
  activity: ActivityEvent[];
  settings: AppSettings;
  updateSettings: (next: AppSettings) => void;
  runtime: RuntimeStatus;
  refreshRuntime: () => Promise<RuntimeStatus>;
  isLoadingInitial: boolean;
  repositoriesError: string | null;
  retryRepositories: () => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  addRepoModalOpen: boolean;
  setAddRepoModalOpen: (open: boolean) => void;
}

const AppContext = React.createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = React.useState<AppSettings>(() => loadSettings());
  const [localRepos, setLocalRepos] = React.useState<Repository[]>(() =>
    loadRepositories(loadSettings().useSampleDataWhenOffline)
  );
  const [localActivity, setLocalActivity] = React.useState<ActivityEvent[]>([]);
  const [activeRepoId, setActiveRepoIdState] = React.useState<string | null>(() =>
    loadActiveRepoId()
  );
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [addRepoModalOpen, setAddRepoModalOpen] = React.useState(false);

  const runtimeQuery = useRuntimeHealthQuery(settings.backendApiUrl);
  const runtime: RuntimeStatus = React.useMemo(() => {
    if (runtimeQuery.isPending && !runtimeQuery.data) {
      return {
        backend: 'checking',
        backendMessage: `Checking ${settings.backendApiUrl}…`,
        ollama: 'checking',
        ollamaMessage: 'Checking Ollama runtime via backend…',
        availableModels: [],
        lastCheckedAt: null,
      };
    }
    if (runtimeQuery.data) {
      return runtimeQuery.data;
    }
    return {
      backend: 'disconnected',
      backendMessage: `Unreachable at ${settings.backendApiUrl}.`,
      ollama: 'disconnected',
      ollamaMessage: 'Backend offline.',
      availableModels: [],
      lastCheckedAt: new Date().toISOString(),
    };
  }, [runtimeQuery.isPending, runtimeQuery.data, settings.backendApiUrl]);

  const backendConnected = runtime.backend === 'connected';

  const backendReposQuery = useBackendRepositoriesQuery(
    settings.backendApiUrl,
    backendConnected
  );

  const activityQuery = useActivityQuery({
    backendApiUrl: settings.backendApiUrl,
    backendConnected,
    demoMode: settings.useSampleDataWhenOffline,
  });

  const { registerMutation, indexMutation, deleteMutation } = useRepositoryMutations(
    settings.backendApiUrl
  );

  const repositories = React.useMemo(() => {
    if (backendConnected && backendReposQuery.data) {
      return backendReposQuery.data;
    }
    if (!backendConnected && settings.useSampleDataWhenOffline) {
      return localRepos;
    }
    return [];
  }, [
    backendConnected,
    backendReposQuery.data,
    localRepos,
    settings.useSampleDataWhenOffline,
  ]);

  const activity = React.useMemo(() => {
    if (backendConnected && activityQuery.data) {
      return activityQuery.data;
    }
    if (!backendConnected && settings.useSampleDataWhenOffline) {
      return activityQuery.data ?? localActivity;
    }
    return [];
  }, [
    backendConnected,
    activityQuery.data,
    localActivity,
    settings.useSampleDataWhenOffline,
  ]);

  // Ensure activeRepoId always points to a valid repository when list updates
  React.useEffect(() => {
    if (repositories.length === 0) {
      return;
    }
    if (!activeRepoId || !repositories.some((r) => r.id === activeRepoId)) {
      const nextId = repositories[0].id;
      setActiveRepoIdState(nextId);
      saveActiveRepoId(nextId);
    }
  }, [repositories, activeRepoId]);

  // Apply light / dark theme class cleanly on <html>
  React.useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Keyboard shortcut Cmd/Ctrl+K for global search
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshRuntime = React.useCallback(async () => {
    const res = await runtimeQuery.refetch();
    return (
      res.data ?? {
        backend: 'disconnected',
        backendMessage: `Unreachable at ${settings.backendApiUrl}.`,
        ollama: 'disconnected',
        ollamaMessage: 'Backend offline.',
        availableModels: [],
        lastCheckedAt: new Date().toISOString(),
      }
    );
  }, [runtimeQuery, settings.backendApiUrl]);

  const setActiveRepoId = React.useCallback((id: string | null) => {
    setActiveRepoIdState(id);
    saveActiveRepoId(id);
  }, []);

  const addRepository = React.useCallback(
    async (input: {
      name: string;
      localPath: string;
      description: string;
      defaultBranch: string;
      primaryLanguage: string;
    }) => {
      if (backendConnected) {
        const created = await registerMutation.mutateAsync({
          name: input.name,
          localPath: input.localPath,
          description: input.description,
          defaultBranch: input.defaultBranch,
        });
        setActiveRepoId(created.id);
        return created;
      }

      const repo = createPendingRepository(input);
      setLocalRepos((prev) => {
        const next = [repo, ...prev];
        saveRepositories(next);
        return next;
      });
      setActiveRepoId(repo.id);
      const nextActivity = appendActivityEvent({
        id: `act-${Date.now()}`,
        repositoryId: repo.id,
        repositoryName: repo.name,
        kind: 'register',
        summary: `Registered local path ${repo.localPath} (demo mode — awaiting backend verification).`,
        timestamp: new Date().toISOString(),
        origin: 'mock',
      });
      setLocalActivity(nextActivity);
      return repo;
    },
    [backendConnected, registerMutation, setActiveRepoId]
  );

  const startIndexing = React.useCallback(
    async (repositoryId: string) => {
      await indexMutation.mutateAsync(repositoryId);
    },
    [indexMutation]
  );

  const removeRepository = React.useCallback(
    async (id: string) => {
      if (backendConnected) {
        await deleteMutation.mutateAsync(id);
        if (activeRepoId === id) {
          setActiveRepoId(null);
        }
        return;
      }

      setLocalRepos((prev) => {
        const next = prev.filter((r) => r.id !== id);
        saveRepositories(next);
        if (activeRepoId === id) {
          setActiveRepoId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [backendConnected, deleteMutation, activeRepoId, setActiveRepoId]
  );

  const restoreSampleWorkspace = React.useCallback(() => {
    const sample = loadSampleRepositories();
    setLocalRepos(sample);
    setActiveRepoId(sample[0]?.id ?? null);
  }, [setActiveRepoId]);

  const clearWorkspace = React.useCallback(() => {
    clearAllRepositories();
    setLocalRepos([]);
    setLocalActivity([]);
    setActiveRepoId(null);
  }, [setActiveRepoId]);

  const updateSettings = React.useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const activeRepo = React.useMemo(
    () => repositories.find((r) => r.id === activeRepoId) ?? null,
    [repositories, activeRepoId]
  );

  const isLoadingInitial =
    runtimeQuery.isPending || (backendConnected && backendReposQuery.isPending);

  const repositoriesError =
    backendConnected && backendReposQuery.error
      ? backendReposQuery.error instanceof Error
        ? backendReposQuery.error.message
        : 'Failed to load repositories from backend.'
      : null;

  const value = React.useMemo<AppContextValue>(
    () => ({
      repositories,
      activeRepo,
      activeRepoId,
      setActiveRepoId,
      addRepository,
      startIndexing,
      removeRepository,
      restoreSampleWorkspace,
      clearWorkspace,
      activity,
      settings,
      updateSettings,
      runtime,
      refreshRuntime,
      isLoadingInitial,
      repositoriesError,
      retryRepositories: () => {
        void backendReposQuery.refetch();
      },
      searchOpen,
      setSearchOpen,
      addRepoModalOpen,
      setAddRepoModalOpen,
    }),
    [
      repositories,
      activeRepo,
      activeRepoId,
      setActiveRepoId,
      addRepository,
      startIndexing,
      removeRepository,
      restoreSampleWorkspace,
      clearWorkspace,
      activity,
      settings,
      updateSettings,
      runtime,
      refreshRuntime,
      isLoadingInitial,
      repositoriesError,
      backendReposQuery,
      searchOpen,
      addRepoModalOpen,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = React.useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider');
  }
  return ctx;
}
