import * as React from 'react';
import { checkRuntimeStatus } from '@/src/services/apiClient';
import {
  appendActivityEvent,
  clearAllRepositories,
  createPendingRepository,
  loadActiveRepoId,
  loadActivityEvents,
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
  }) => Repository;
  removeRepository: (id: string) => void;
  restoreSampleWorkspace: () => void;
  clearWorkspace: () => void;
  activity: ActivityEvent[];
  settings: AppSettings;
  updateSettings: (next: AppSettings) => void;
  runtime: RuntimeStatus;
  refreshRuntime: () => Promise<RuntimeStatus>;
  isLoadingInitial: boolean;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  addRepoModalOpen: boolean;
  setAddRepoModalOpen: (open: boolean) => void;
}

const AppContext = React.createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = React.useState<AppSettings>(() => loadSettings());
  const [repositories, setRepositories] = React.useState<Repository[]>([]);
  const [activity, setActivity] = React.useState<ActivityEvent[]>([]);
  const [activeRepoId, setActiveRepoIdState] = React.useState<string | null>(null);
  const [isLoadingInitial, setIsLoadingInitial] = React.useState(true);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [addRepoModalOpen, setAddRepoModalOpen] = React.useState(false);
  const [runtime, setRuntime] = React.useState<RuntimeStatus>({
    backend: 'disconnected',
    backendMessage: 'Checking backend connection…',
    ollama: 'disconnected',
    ollamaMessage: 'Checking Ollama runtime…',
    availableModels: [],
    lastCheckedAt: null,
  });

  // Apply light / dark theme class cleanly on <html>
  React.useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Initial local hydration with subtle loading skeleton window
  React.useEffect(() => {
    const repos = loadRepositories(settings.useSampleDataWhenOffline);
    const savedActive = loadActiveRepoId();
    const resolvedActive =
      savedActive && repos.some((r) => r.id === savedActive)
        ? savedActive
        : repos[0]?.id ?? null;
    setRepositories(repos);
    setActivity(loadActivityEvents());
    setActiveRepoIdState(resolvedActive);
    const timer = window.setTimeout(() => setIsLoadingInitial(false), 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    setRuntime((prev) => ({
      ...prev,
      backend: 'checking',
      ollama: 'checking',
      backendMessage: `Checking ${settings.backendApiUrl}…`,
      ollamaMessage: `Checking ${settings.ollamaBaseUrl}…`,
    }));
    const result = await checkRuntimeStatus(settings.backendApiUrl, settings.ollamaBaseUrl);
    setRuntime(result);
    return result;
  }, [settings.backendApiUrl, settings.ollamaBaseUrl]);

  // Probe local runtime once on mount (honest disconnected state when offline)
  React.useEffect(() => {
    void refreshRuntime();
  }, [refreshRuntime]);

  const setActiveRepoId = React.useCallback((id: string | null) => {
    setActiveRepoIdState(id);
    saveActiveRepoId(id);
  }, []);

  const addRepository = React.useCallback(
    (input: {
      name: string;
      localPath: string;
      description: string;
      defaultBranch: string;
      primaryLanguage: string;
    }) => {
      const repo = createPendingRepository(input);
      setRepositories((prev) => {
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
        summary: `Registered local path ${repo.localPath} (awaiting backend verification).`,
        timestamp: new Date().toISOString(),
        origin: 'mock',
      });
      setActivity(nextActivity);
      return repo;
    },
    [setActiveRepoId]
  );

  const removeRepository = React.useCallback(
    (id: string) => {
      setRepositories((prev) => {
        const next = prev.filter((r) => r.id !== id);
        saveRepositories(next);
        if (activeRepoId === id) {
          const fallback = next[0]?.id ?? null;
          setActiveRepoId(fallback);
        }
        return next;
      });
    },
    [activeRepoId, setActiveRepoId]
  );

  const restoreSampleWorkspace = React.useCallback(() => {
    const sample = loadSampleRepositories();
    setRepositories(sample);
    setActivity(loadActivityEvents());
    setActiveRepoId(sample[0]?.id ?? null);
  }, [setActiveRepoId]);

  const clearWorkspace = React.useCallback(() => {
    clearAllRepositories();
    setRepositories([]);
    setActivity([]);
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

  const value = React.useMemo<AppContextValue>(
    () => ({
      repositories,
      activeRepo,
      activeRepoId,
      setActiveRepoId,
      addRepository,
      removeRepository,
      restoreSampleWorkspace,
      clearWorkspace,
      activity,
      settings,
      updateSettings,
      runtime,
      refreshRuntime,
      isLoadingInitial,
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
      removeRepository,
      restoreSampleWorkspace,
      clearWorkspace,
      activity,
      settings,
      updateSettings,
      runtime,
      refreshRuntime,
      isLoadingInitial,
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
