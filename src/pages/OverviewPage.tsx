import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  BotMessageSquare,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Database,
  FileCode2,
  FolderGit2,
  FolderPlus,
  GitBranch,
  GitPullRequest,
  Loader2,
  Network,
  Package,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  Settings,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import { EmptyState, Skeleton } from '@/src/components/ui/feedback';
import { useToast } from '@/src/components/ui/toast';
import { useApp } from '@/src/context/AppContext';
import {
  cn,
  formatNumber,
  formatRelativeTime,
  formatShortDate,
  getLanguageColor,
} from '@/src/lib/utils';
import { useAnalysisJobsQuery } from '@/src/hooks/useRepoPilotQueries';
import { computeDashboardSummary } from '@/src/services/repoService';
import type { ActivityEvent, AnalysisJob, LanguageStat } from '@/src/types';

type ActivityFilter = 'all' | ActivityEvent['kind'];
type JobFilter = 'all' | AnalysisJob['status'];

const ACTIVITY_KIND_META: Record<
  ActivityEvent['kind'],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  index: { label: 'Index', icon: Database },
  graph: { label: 'Graph', icon: Network },
  docs: { label: 'Docs', icon: BookOpen },
  scan: { label: 'Scan', icon: ScanSearch },
  register: { label: 'Registered', icon: FolderPlus },
};

const JOB_STATUS_META: Record<
  AnalysisJob['status'],
  {
    label: string;
    textClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  completed: { label: 'Completed', textClass: 'text-ok', icon: CheckCircle2 },
  running: { label: 'Running', textClass: 'text-accent', icon: Loader2 },
  queued: { label: 'Queued', textClass: 'text-warn', icon: Clock },
  failed: { label: 'Failed', textClass: 'text-err', icon: AlertCircle },
};

export function OverviewPage() {
  const {
    repositories,
    activeRepo,
    setActiveRepoId,
    activity,
    runtime,
    refreshRuntime,
    settings,
    isLoadingInitial,
    setAddRepoModalOpen,
    restoreSampleWorkspace,
    clearWorkspace,
  } = useApp();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [activityFilter, setActivityFilter] = React.useState<ActivityFilter>('all');
  const [activityScope, setActivityScope] = React.useState<'all' | 'active'>('all');
  const [jobFilter, setJobFilter] = React.useState<JobFilter>('all');
  const [expandedJobId, setExpandedJobId] = React.useState<string | null>(null);
  const [focusedLanguage, setFocusedLanguage] = React.useState<string | null>(null);

  const summary = React.useMemo(
    () => computeDashboardSummary(repositories),
    [repositories]
  );

  const repoCounts = React.useMemo(() => {
    const indexed = repositories.filter((r) => r.status === 'indexed').length;
    const stale = repositories.filter((r) => r.status === 'stale').length;
    const pending = repositories.filter((r) => r.status === 'pending_verification').length;
    const failed = repositories.filter((r) => r.status === 'failed').length;
    const verified = repositories.filter((r) => r.origin === 'backend').length;
    return { indexed, stale, pending, failed, verified };
  }, [repositories]);

  const jobsQuery = useAnalysisJobsQuery({
    backendApiUrl: settings.backendApiUrl,
    backendConnected: runtime.backend === 'connected',
    demoMode: settings.useSampleDataWhenOffline,
    repositoryIds: repositories.map((r) => r.id),
  });
  const allJobs = jobsQuery.data ?? [];

  const jobCounts = React.useMemo(
    () => ({
      completed: allJobs.filter((j) => j.status === 'completed').length,
      running: allJobs.filter((j) => j.status === 'running').length,
      queued: allJobs.filter((j) => j.status === 'queued').length,
      failed: allJobs.filter((j) => j.status === 'failed').length,
    }),
    [allJobs]
  );

  const filteredJobs = React.useMemo(() => {
    if (jobFilter === 'all') return allJobs;
    return allJobs.filter((job) => job.status === jobFilter);
  }, [allJobs, jobFilter]);

  const filteredActivity = React.useMemo(() => {
    return activity.filter((item) => {
      if (activityScope === 'active' && activeRepo && item.repositoryId !== activeRepo.id) {
        return false;
      }
      if (activityFilter !== 'all' && item.kind !== activityFilter) return false;
      return true;
    });
  }, [activity, activityFilter, activityScope, activeRepo]);

  const handleRecheck = async () => {
    const result = await refreshRuntime();
    notify({
      variant: result.backend === 'connected' ? 'success' : 'info',
      title: 'Runtime check complete',
      description: `Backend ${result.backend === 'connected' ? 'connected' : 'offline'} · Ollama ${
        result.ollama === 'connected' ? 'connected' : 'offline'
      }`,
    });
  };

  if (isLoadingInitial) {
    return (
      <div className="mx-auto max-w-[1380px] space-y-6 p-5 sm:p-6 lg:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="h-9 w-36" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[120px] w-full rounded-lg" />
          ))}
        </div>
        <div className="grid gap-6 xl:grid-cols-12">
          <Skeleton className="h-[340px] rounded-lg xl:col-span-7" />
          <Skeleton className="h-[340px] rounded-lg xl:col-span-5" />
        </div>
        <div className="grid gap-6 xl:grid-cols-12">
          <Skeleton className="h-[280px] rounded-lg xl:col-span-8" />
          <Skeleton className="h-[280px] rounded-lg xl:col-span-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1380px] space-y-6 p-5 sm:p-6 lg:p-8">
      {/* Header & Workspace Context */}
      <header className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <span>Workspace</span>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-ink-secondary">
              {runtime.backend === 'connected' ? 'Live backend' : 'Local preview mode'}
            </span>
            {activeRepo && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-ink-secondary">{activeRepo.name}</span>
              </>
            )}
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">Overview</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            {repositories.length === 0
              ? 'Register your first local Git repository to track AST indices, architecture graphs, and analysis jobs.'
              : runtime.backend !== 'connected'
              ? 'Inspecting sample workspace metrics while offline. Connect a local backend in Settings to verify repositories and run live indexing.'
              : 'Repository inventory, indexing throughput, language makeup, and local AI runtime health.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {repositories.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                clearWorkspace();
                notify({
                  variant: 'info',
                  title: 'Workspace cleared',
                  description: 'Viewing the fresh-installation empty state.',
                });
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Preview empty state
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                restoreSampleWorkspace();
                notify({
                  variant: 'success',
                  title: 'Sample workspace loaded',
                  description: 'Loaded 3 sample repositories marked as preview mock data.',
                });
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Load sample workspace
            </Button>
          )}
          <Button size="md" onClick={() => setAddRepoModalOpen(true)}>
            <FolderPlus className="h-4 w-4" />
            Add repository
          </Button>
        </div>
      </header>

      {/* Active fresh-installation empty state */}
      {repositories.length === 0 ? (
        <div className="space-y-6">
          {/* Zeroed KPI row preserves dashboard structure on first launch */}
          <section
            aria-label="Workspace metrics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <KpiCard
              icon={FolderGit2}
              label="Total repositories"
              value="0"
              subtitle="No local paths registered"
              muted
            />
            <KpiCard
              icon={FileCode2}
              label="Indexed files"
              value="0"
              subtitle="Waiting for first scan"
              muted
            />
            <KpiCard
              icon={GitBranch}
              label="Extracted symbols"
              value="0"
              subtitle="Exports, functions, types"
              muted
            />
            <KpiCard
              icon={Package}
              label="Detected dependencies"
              value="0"
              subtitle="Internal & external packages"
              muted
            />
          </section>

          {/* Primary onboarding empty state */}
          <EmptyState
            icon={<FolderGit2 className="h-5 w-5" />}
            title="Start by registering a local repository"
            description="Point RepoPilot at a Git directory on disk to inspect its architecture graph, language footprint, analysis jobs, and documentation drafts. Or load a sample workspace to explore the interface immediately."
            className="py-14"
            action={
              <>
                <Button onClick={() => setAddRepoModalOpen(true)}>
                  <FolderPlus className="h-4 w-4" />
                  Add local repository
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    restoreSampleWorkspace();
                    notify({
                      variant: 'success',
                      title: 'Sample workspace loaded',
                      description: 'Loaded 3 sample repositories marked as preview mock data.',
                    });
                  }}
                >
                  <RotateCcw className="h-4 w-4" />
                  Load sample workspace
                </Button>
              </>
            }
          />

          {/* Secondary empty-state panels + live runtime check */}
          <div className="grid gap-6 xl:grid-cols-12">
            <Card className="xl:col-span-4">
              <CardHeader>
                <div>
                  <CardTitle>First-time setup</CardTitle>
                  <CardDescription>Recommended steps for local analysis.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-ink-secondary">
                <ChecklistItem
                  step="01"
                  title="Connect local backend"
                  detail={`Default endpoint: ${settings.backendApiUrl}`}
                  actionLabel="Open Settings"
                  onAction={() => navigate('/settings')}
                />
                <ChecklistItem
                  step="02"
                  title="Verify Ollama models"
                  detail={`${settings.chatModel} · ${settings.embeddingModel}`}
                  actionLabel="Recheck"
                  onAction={() => void handleRecheck()}
                />
                <ChecklistItem
                  step="03"
                  title="Register a repository"
                  detail="Local paths remain unverified until backend confirms indexing."
                  actionLabel="Add repo"
                  onAction={() => setAddRepoModalOpen(true)}
                />
              </CardContent>
            </Card>

            <Card className="xl:col-span-4">
              <CardHeader>
                <div>
                  <CardTitle>Analysis job queue</CardTitle>
                  <CardDescription>Indexing runs appear here once triggered.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-line py-10 text-center">
                  <Clock className="h-5 w-5 text-ink-muted" />
                  <p className="mt-2.5 text-sm font-medium text-ink">No analysis jobs yet</p>
                  <p className="mt-1 max-w-xs text-xs text-ink-muted">
                    AST parsing, dependency graph builds, and embedding runs will stream into this
                    table after adding a repository.
                  </p>
                </div>
              </CardContent>
            </Card>

            <div className="xl:col-span-4">
              <RuntimeStatusCard
                runtime={runtime}
                settings={settings}
                onRecheck={handleRecheck}
                onOpenSettings={() => navigate('/settings')}
              />
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* KPI Summary Strip */}
          <section
            aria-label="Workspace metrics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <KpiCard
              icon={FolderGit2}
              label="Total repositories"
              value={formatNumber(summary.totalRepositories)}
              subtitle={
                repoCounts.verified > 0
                  ? `${repoCounts.verified} backend verified · ${repoCounts.pending} pending`
                  : `${repoCounts.indexed} indexed · ${repoCounts.stale} stale · ${repoCounts.pending} pending`
              }
              to="/repositories"
              linkLabel="Manage"
              accent
              breakdown={[
                { count: repoCounts.indexed, color: 'bg-ok', label: 'Indexed' },
                { count: repoCounts.stale, color: 'bg-warn', label: 'Stale' },
                { count: repoCounts.pending, color: 'bg-line-strong', label: 'Pending' },
                { count: repoCounts.failed, color: 'bg-err', label: 'Failed' },
              ]}
            />
            <KpiCard
              icon={FileCode2}
              label="Indexed files"
              value={formatNumber(summary.indexedFiles)}
              subtitle={
                summary.indexedRepositories > 0
                  ? `Across ${summary.indexedRepositories} repo snapshot${
                      summary.indexedRepositories === 1 ? '' : 's'
                    }`
                  : 'Awaiting first backend scan'
              }
              to="/repositories"
              linkLabel="Inspect"
              muted={summary.indexedFiles === 0}
            />
            <KpiCard
              icon={GitBranch}
              label="Extracted symbols"
              value={formatNumber(summary.extractedSymbols)}
              subtitle={
                summary.indexedFiles > 0
                  ? `Avg ${Math.round(summary.extractedSymbols / summary.indexedFiles)} symbols / file`
                  : 'Exports, functions, types'
              }
              to="/architecture"
              linkLabel="Explore"
              muted={summary.extractedSymbols === 0}
            />
            <KpiCard
              icon={Package}
              label="Detected dependencies"
              value={formatNumber(summary.detectedDependencies)}
              subtitle={
                summary.indexedRepositories > 0
                  ? `Across ${summary.languageDistribution.length} detected language${
                      summary.languageDistribution.length === 1 ? '' : 's'
                    }`
                  : 'Internal & external packages'
              }
              to="/architecture"
              linkLabel="Graph"
              muted={summary.detectedDependencies === 0}
            />
          </section>

          {/* Active repository quick-jump bar */}
          {activeRepo && (
            <section
              aria-label="Active repository shortcuts"
              className="flex flex-col gap-3 rounded-lg border border-line bg-surface px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                <span className="text-xs text-ink-muted">Active repo</span>
                <span className="font-mono text-sm font-semibold text-ink">
                  {activeRepo.name}
                </span>
                <span className="text-xs text-ink-muted" aria-hidden="true">
                  ·
                </span>
                <span className="truncate font-mono text-xs text-ink-muted">
                  {activeRepo.localPath}
                </span>
                <span className="text-xs text-ink-muted" aria-hidden="true">
                  ·
                </span>
                <span
                  className={cn(
                    'text-xs font-medium',
                    activeRepo.status === 'indexed'
                      ? 'text-ok'
                      : activeRepo.status === 'stale' || activeRepo.status === 'pending_verification'
                      ? 'text-warn'
                      : 'text-err'
                  )}
                >
                  {activeRepo.status === 'indexed'
                    ? 'Sample snapshot'
                    : activeRepo.status === 'stale'
                    ? 'Snapshot stale'
                    : activeRepo.status === 'pending_verification'
                    ? 'Pending verification'
                    : 'Index failed'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/architecture')}
                >
                  <Network className="h-3.5 w-3.5" />
                  Architecture
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/assistant')}
                >
                  <BotMessageSquare className="h-3.5 w-3.5" />
                  Ask AI
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/contributions')}
                >
                  <GitPullRequest className="h-3.5 w-3.5" />
                  Contributions
                </Button>
              </div>
            </section>
          )}

          {/* Middle Tier: Repository Activity (7 cols) + Language Distribution (5 cols) */}
          <div className="grid gap-6 xl:grid-cols-12">
            {/* Repository Activity */}
            <Card className="flex flex-col xl:col-span-7">
              <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Repository activity</CardTitle>
                  <CardDescription>
                    Recent indexing passes, graph rebuilds, docs drafts, and path registrations.
                  </CardDescription>
                </div>

                {activeRepo && activity.length > 0 && (
                  <div
                    className="inline-flex items-center rounded-md border border-line bg-surface-elevated p-0.5 self-start sm:self-auto"
                    role="group"
                    aria-label="Activity scope"
                  >
                    <button
                      type="button"
                      onClick={() => setActivityScope('all')}
                      className={cn(
                        'rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                        activityScope === 'all'
                          ? 'bg-accent-subtle text-accent'
                          : 'text-ink-muted hover:text-ink'
                      )}
                    >
                      All repos
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivityScope('active')}
                      className={cn(
                        'rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                        activityScope === 'active'
                          ? 'bg-accent-subtle text-accent'
                          : 'text-ink-muted hover:text-ink'
                      )}
                    >
                      {activeRepo.name}
                    </button>
                  </div>
                )}
              </CardHeader>

              {/* Category filter strip */}
              {activity.length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto border-b border-line px-5 py-2">
                  {(
                    [
                      { key: 'all', label: 'All events' },
                      { key: 'index', label: 'Index' },
                      { key: 'graph', label: 'Graph' },
                      { key: 'docs', label: 'Docs' },
                      { key: 'scan', label: 'Scan' },
                      { key: 'register', label: 'Registered' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActivityFilter(tab.key)}
                      className={cn(
                        'rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                        activityFilter === tab.key
                          ? 'bg-surface-elevated text-ink'
                          : 'text-ink-muted hover:text-ink-secondary'
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}

              <CardContent className="flex-1 p-0">
                {activity.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                    <Database className="h-5 w-5 text-ink-muted" />
                    <p className="mt-2.5 text-sm font-medium text-ink">No activity recorded</p>
                    <p className="mt-1 max-w-sm text-xs text-ink-muted">
                      Activity events will appear here when repositories are registered or indexed.
                    </p>
                  </div>
                ) : filteredActivity.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                    <ScanSearch className="h-5 w-5 text-ink-muted" />
                    <p className="mt-2.5 text-sm font-medium text-ink">No matching events</p>
                    <p className="mt-1 text-xs text-ink-muted">
                      No {activityFilter === 'all' ? '' : `${activityFilter} `}events found for the
                      selected repository filter.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-4"
                      onClick={() => {
                        setActivityFilter('all');
                        setActivityScope('all');
                      }}
                    >
                      Reset filters
                    </Button>
                  </div>
                ) : (
                  <ul className="divide-y divide-line">
                    {filteredActivity.slice(0, 7).map((item) => {
                      const meta = ACTIVITY_KIND_META[item.kind];
                      const Icon = meta.icon;
                      return (
                        <li
                          key={item.id}
                          className="flex items-start gap-3.5 px-5 py-3.5 transition-colors hover:bg-surface-hover/50"
                        >
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface-elevated text-ink-muted">
                            <Icon className="h-3.5 w-3.5" />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveRepoId(item.repositoryId);
                                    navigate('/architecture');
                                  }}
                                  className="font-mono font-medium text-ink hover:text-accent transition-colors cursor-pointer"
                                >
                                  {item.repositoryName}
                                </button>
                                <span aria-hidden="true">·</span>
                                <span>{meta.label}</span>
                                {item.origin === 'mock' && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Sample</span>
                                  </>
                                )}
                              </div>
                              <time
                                dateTime={item.timestamp}
                                title={formatShortDate(item.timestamp)}
                                className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums"
                              >
                                {formatRelativeTime(item.timestamp)}
                              </time>
                            </div>
                            <p className="mt-1 text-sm leading-snug text-ink-secondary">
                              {item.summary}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Language Distribution */}
            <Card className="flex flex-col xl:col-span-5">
              <CardHeader>
                <div>
                  <CardTitle>Language distribution</CardTitle>
                  <CardDescription>
                    Weighted share of source lines across indexed repositories.
                  </CardDescription>
                </div>
                {summary.languageDistribution.length > 0 && (
                  <span className="font-mono text-xs text-ink-muted tabular-nums shrink-0">
                    {formatNumber(
                      summary.languageDistribution.reduce((s, l) => s + l.lines, 0)
                    )}{' '}
                    LOC
                  </span>
                )}
              </CardHeader>
              <CardContent className="flex-1">
                {summary.languageDistribution.length === 0 ? (
                  <div className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-md border border-dashed border-line px-6 py-10 text-center">
                    <FileCode2 className="h-5 w-5 text-ink-muted" />
                    <p className="mt-2.5 text-sm font-medium text-ink">
                      No language metrics yet
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-ink-muted">
                      Your registered repositories are awaiting backend indexing. Language shares
                      appear after the first AST scan completes.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-4"
                      onClick={() => navigate('/repositories')}
                    >
                      Inspect repositories
                    </Button>
                  </div>
                ) : (
                  <LanguageDistributionPanel
                    languages={summary.languageDistribution}
                    focusedLanguage={focusedLanguage}
                    onFocusLanguage={setFocusedLanguage}
                  />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Bottom Tier: Analysis Jobs (8 cols) + AI Runtime Status (4 cols) */}
          <div className="grid gap-6 xl:grid-cols-12">
            {/* Analysis Job Status */}
            <Card className="flex flex-col xl:col-span-8">
              <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Analysis jobs</CardTitle>
                  <CardDescription>
                    {allJobs.length > 0
                      ? `${jobCounts.completed} completed · ${jobCounts.running} running · ${jobCounts.failed} failed (sample log)`
                      : 'Historical indexing, graph, and embedding jobs.'}
                  </CardDescription>
                </div>

                {allJobs.length > 0 && (
                  <div
                    className="inline-flex items-center gap-0.5 rounded-md border border-line bg-surface-elevated p-0.5 self-start sm:self-auto"
                    role="group"
                    aria-label="Filter jobs by status"
                  >
                    {(
                      [
                        { key: 'all', label: `All (${allJobs.length})` },
                        { key: 'completed', label: 'Completed' },
                        { key: 'running', label: 'Running' },
                        { key: 'failed', label: 'Failed' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setJobFilter(tab.key)}
                        className={cn(
                          'rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                          jobFilter === tab.key
                            ? 'bg-accent-subtle text-accent'
                            : 'text-ink-muted hover:text-ink'
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}
              </CardHeader>

              <CardContent className="flex-1 p-0">
                {allJobs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                    <Clock className="h-5 w-5 text-ink-muted" />
                    <p className="mt-2.5 text-sm font-medium text-ink">
                      No analysis jobs recorded
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-ink-muted">
                      Newly registered repositories do not run indexing until connected to a live
                      RepoPilot backend.
                    </p>
                  </div>
                ) : filteredJobs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                    <CheckCircle2 className="h-5 w-5 text-ink-muted" />
                    <p className="mt-2.5 text-sm font-medium text-ink">
                      No {jobFilter} jobs
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      There are currently no analysis jobs in the {jobFilter} state.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-4"
                      onClick={() => setJobFilter('all')}
                    >
                      Show all jobs
                    </Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-line bg-surface-elevated text-xs text-ink-muted">
                        <tr>
                          <th className="w-8 pl-4 pr-1 py-2.5" aria-label="Expand details" />
                          <th className="px-3 py-2.5 font-medium">Repository</th>
                          <th className="px-4 py-2.5 font-medium">Task</th>
                          <th className="px-4 py-2.5 font-medium">Status</th>
                          <th className="px-4 py-2.5 font-medium text-right">Duration</th>
                          <th className="px-5 py-2.5 font-medium text-right">Started</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {filteredJobs.map((job) => {
                          const status = JOB_STATUS_META[job.status];
                          const StatusIcon = status.icon;
                          const isExpanded = expandedJobId === job.id;
                          const hasDetails = Boolean(job.errorMessage) || job.status === 'failed';

                          return (
                            <React.Fragment key={job.id}>
                              <tr
                                tabIndex={0}
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedJobId((prev) => (prev === job.id ? null : job.id))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setExpandedJobId((prev) => (prev === job.id ? null : job.id));
                                  }
                                }}
                                className={cn(
                                  'h-11 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent',
                                  isExpanded
                                    ? 'bg-surface-elevated/80'
                                    : 'hover:bg-surface-hover/60'
                                )}
                              >
                                <td className="pl-4 pr-1 py-2.5 text-ink-muted">
                                  {isExpanded ? (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  )}
                                </td>
                                <td className="px-3 py-2.5 font-mono text-xs font-medium text-ink whitespace-nowrap">
                                  {job.repositoryName}
                                </td>
                                <td className="px-4 py-2.5 text-ink-secondary whitespace-nowrap">
                                  {job.task}
                                </td>
                                <td className="px-4 py-2.5 whitespace-nowrap">
                                  <span
                                    className={cn(
                                      'inline-flex items-center gap-1.5 text-xs font-medium',
                                      status.textClass
                                    )}
                                  >
                                    <StatusIcon
                                      className={cn(
                                        'h-3.5 w-3.5 shrink-0',
                                        job.status === 'running' && 'animate-spin'
                                      )}
                                    />
                                    <span>{status.label}</span>
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                                  {job.durationSec !== null
                                    ? `${job.durationSec.toFixed(1)}s`
                                    : '—'}
                                </td>
                                <td className="px-5 py-2.5 text-right font-mono text-xs text-ink-muted tabular-nums whitespace-nowrap">
                                  {formatRelativeTime(job.startedAt)}
                                </td>
                              </tr>

                              {isExpanded && (
                                <tr className="bg-surface-elevated/50">
                                  <td colSpan={6} className="px-5 py-3.5">
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                      <div className="space-y-1 text-xs">
                                        <p className="text-ink-muted">
                                          Started{' '}
                                          <span className="font-mono text-ink-secondary tabular-nums">
                                            {formatShortDate(job.startedAt)}
                                          </span>
                                          {' · '}
                                          Source:{' '}
                                          <span className="text-ink-secondary">
                                            {job.origin === 'backend'
                                              ? 'Verified backend worker'
                                              : 'Sample mock log'}
                                          </span>
                                        </p>
                                        {job.errorMessage ? (
                                          <p className="text-err">{job.errorMessage}</p>
                                        ) : (
                                          <p className="text-ink-secondary">
                                            {job.task} completed cleanly for {job.repositoryName}.
                                          </p>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-2 shrink-0">
                                        {hasDetails ? (
                                          <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              navigate('/settings');
                                            }}
                                          >
                                            <Settings className="h-3.5 w-3.5" />
                                            Check Ollama settings
                                          </Button>
                                        ) : (
                                          <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setActiveRepoId(job.repositoryId);
                                              navigate('/architecture');
                                            }}
                                          >
                                            Open graph
                                            <ArrowRight className="h-3.5 w-3.5" />
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* AI Runtime Status */}
            <div className="xl:col-span-4">
              <RuntimeStatusCard
                runtime={runtime}
                settings={settings}
                onRecheck={handleRecheck}
                onOpenSettings={() => navigate('/settings')}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  subtitle,
  to,
  linkLabel,
  accent,
  muted,
  breakdown,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  subtitle: string;
  to?: string;
  linkLabel?: string;
  accent?: boolean;
  muted?: boolean;
  breakdown?: Array<{ count: number; color: string; label: string }>;
}) {
  const totalBreakdown = breakdown?.reduce((sum, item) => sum + item.count, 0) ?? 0;

  return (
    <Card className="flex flex-col justify-between transition-colors hover:border-line-strong">
      <CardContent className="flex h-full flex-col justify-between p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border',
                accent
                  ? 'border-accent/30 bg-accent-subtle text-accent'
                  : 'border-line bg-surface-elevated text-ink-muted'
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
            <p className="truncate text-xs font-medium text-ink-muted">{label}</p>
          </div>
          {to && linkLabel && (
            <Link
              to={to}
              className="inline-flex items-center gap-0.5 text-xs font-medium text-ink-muted transition-colors hover:text-accent whitespace-nowrap shrink-0"
            >
              <span>{linkLabel}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>

        <div className="mt-4">
          <p
            className={cn(
              'font-mono text-[28px] font-semibold leading-none tracking-tight tabular-nums',
              muted ? 'text-ink-muted' : 'text-ink'
            )}
          >
            {value}
          </p>
          <p className="mt-2 truncate text-xs text-ink-muted">{subtitle}</p>

          {breakdown && totalBreakdown > 0 && (
            <div
              className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated"
              aria-label="Repository status breakdown"
            >
              {breakdown.map(
                (seg) =>
                  seg.count > 0 && (
                    <span
                      key={seg.label}
                      style={{ width: `${(seg.count / totalBreakdown) * 100}%` }}
                      className={cn('h-full', seg.color)}
                      title={`${seg.label}: ${seg.count}`}
                    />
                  )
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function LanguageDistributionPanel({
  languages,
  focusedLanguage,
  onFocusLanguage,
}: {
  languages: LanguageStat[];
  focusedLanguage: string | null;
  onFocusLanguage: (lang: string | null) => void;
}) {
  const active = focusedLanguage
    ? languages.find((l) => l.language === focusedLanguage) ?? null
    : null;

  return (
    <div className="space-y-5">
      {/* Proportional stacked bar */}
      <div>
        <div
          className="flex h-3 w-full gap-0.5 overflow-hidden rounded-md bg-surface-elevated p-0.5"
          role="group"
          aria-label="Language distribution bar"
        >
          {languages.slice(0, 7).map((lang) => {
            const isDimmed = Boolean(focusedLanguage) && focusedLanguage !== lang.language;
            return (
              <button
                key={lang.language}
                type="button"
                aria-label={`${lang.language}: ${lang.percentage}% (${formatNumber(lang.lines)} lines)`}
                onMouseEnter={() => onFocusLanguage(lang.language)}
                onMouseLeave={() => onFocusLanguage(null)}
                onClick={() =>
                  onFocusLanguage(focusedLanguage === lang.language ? null : lang.language)
                }
                style={{
                  width: `${Math.max(lang.percentage, 3)}%`,
                  backgroundColor: getLanguageColor(lang.language),
                }}
                className={cn(
                  'h-full rounded-[2px] transition-opacity duration-150 cursor-pointer',
                  isDimmed ? 'opacity-25' : 'opacity-100'
                )}
                title={`${lang.language}: ${lang.percentage}% (${formatNumber(lang.lines)} lines)`}
              />
            );
          })}
        </div>

        <p className="mt-2 h-4 text-xs text-ink-muted tabular-nums">
          {active ? (
            <>
              <span className="font-medium text-ink">{active.language}</span>
              {' · '}
              {formatNumber(active.files)} files · {formatNumber(active.lines)} lines ·{' '}
              {active.percentage}% share
            </>
          ) : (
            'Hover or click a language to inspect its share.'
          )}
        </p>
      </div>

      {/* Detailed rows with quiet progress tracks */}
      <div className="space-y-3">
        {languages.map((lang) => {
          const isFocused = focusedLanguage === lang.language;
          const isDimmed = Boolean(focusedLanguage) && !isFocused;
          return (
            <button
              key={lang.language}
              type="button"
              onMouseEnter={() => onFocusLanguage(lang.language)}
              onMouseLeave={() => onFocusLanguage(null)}
              onClick={() => onFocusLanguage(isFocused ? null : lang.language)}
              className={cn(
                'block w-full rounded-md px-2.5 py-2 text-left transition-all duration-150 cursor-pointer',
                isFocused ? 'bg-surface-elevated' : 'hover:bg-surface-elevated/60',
                isDimmed && 'opacity-50'
              )}
            >
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                    style={{ backgroundColor: getLanguageColor(lang.language) }}
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-ink">{lang.language}</span>
                </span>
                <span className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
                  <span className="hidden text-ink-muted sm:inline">
                    {formatNumber(lang.lines)} LOC
                  </span>
                  <span className="text-ink-muted">{formatNumber(lang.files)} files</span>
                  <span className="w-9 text-right font-medium text-ink">
                    {lang.percentage}%
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-elevated">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${Math.max(lang.percentage, 2)}%`,
                    backgroundColor: getLanguageColor(lang.language),
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ChecklistItem({
  step,
  title,
  detail,
  actionLabel,
  onAction,
}: {
  step: string;
  title: string;
  detail: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5 last:border-b-0 last:pb-0">
      <div className="flex items-start gap-3 min-w-0">
        <span className="font-mono text-xs font-medium text-ink-muted pt-0.5 tabular-nums">
          {step}
        </span>
        <div className="min-w-0">
          <p className="font-medium text-ink">{title}</p>
          <p className="mt-0.5 break-all text-xs text-ink-muted">{detail}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onAction}
        className="shrink-0 text-xs font-medium text-accent hover:underline whitespace-nowrap cursor-pointer pt-0.5"
      >
        {actionLabel}
      </button>
    </div>
  );
}

function RuntimeStatusCard({
  runtime,
  settings,
  onRecheck,
  onOpenSettings,
}: {
  runtime: ReturnType<typeof useApp>['runtime'];
  settings: ReturnType<typeof useApp>['settings'];
  onRecheck: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <div>
          <CardTitle>AI runtime status</CardTitle>
          <CardDescription>
            {runtime.lastCheckedAt
              ? `Checked ${formatRelativeTime(runtime.lastCheckedAt)}`
              : 'Live probe of configured local endpoints.'}
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onRecheck}
          aria-label="Recheck runtime status"
        >
          <RefreshCw
            className={cn(
              'h-3.5 w-3.5',
              (runtime.backend === 'checking' || runtime.ollama === 'checking') && 'animate-spin'
            )}
          />
        </Button>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium text-ink">RepoPilot backend</span>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 text-xs font-medium',
                  runtime.backend === 'connected' ? 'text-ok' : 'text-ink-muted'
                )}
              >
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    runtime.backend === 'connected'
                      ? 'bg-ok'
                      : runtime.backend === 'checking'
                      ? 'bg-warn'
                      : 'bg-ink-muted/60'
                  )}
                />
                {runtime.backend === 'connected'
                  ? 'Connected'
                  : runtime.backend === 'checking'
                  ? 'Checking'
                  : 'Offline'}
              </span>
            </div>
            <p className="truncate font-mono text-xs text-ink-muted">
              {settings.backendApiUrl}
            </p>
            <p className="text-xs text-ink-muted">{runtime.backendMessage}</p>
          </div>

          <div className="border-t border-line pt-4 space-y-1">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium text-ink">Ollama runtime</span>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 text-xs font-medium',
                  runtime.ollama === 'connected' ? 'text-ok' : 'text-ink-muted'
                )}
              >
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    runtime.ollama === 'connected'
                      ? 'bg-ok'
                      : runtime.ollama === 'checking'
                      ? 'bg-warn'
                      : 'bg-ink-muted/60'
                  )}
                />
                {runtime.ollama === 'connected'
                  ? 'Connected'
                  : runtime.ollama === 'checking'
                  ? 'Checking'
                  : 'Offline'}
              </span>
            </div>
            <p className="truncate font-mono text-xs text-ink-muted">
              {settings.ollamaBaseUrl}
            </p>
            <p className="text-xs text-ink-muted">{runtime.ollamaMessage}</p>
          </div>

          <div className="border-t border-line pt-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Chat model</span>
              <span className="truncate font-mono text-ink-secondary">
                {settings.chatModel}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">Embedding model</span>
              <span className="truncate font-mono text-ink-secondary">
                {settings.embeddingModel}
              </span>
            </div>
          </div>
        </div>

        <Button variant="secondary" size="sm" className="w-full" onClick={onOpenSettings}>
          <Settings className="h-3.5 w-3.5" />
          Configure runtime
        </Button>
      </CardContent>
    </Card>
  );
}
