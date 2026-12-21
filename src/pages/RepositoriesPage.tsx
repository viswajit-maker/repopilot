import {
  AlertCircle,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  Loader2,
  Play,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { Dialog } from '@/src/components/ui/dialog';
import { EmptyState } from '@/src/components/ui/feedback';
import { Input } from '@/src/components/ui/input';
import { useToast } from '@/src/components/ui/toast';
import { useApp } from '@/src/context/AppContext';
import {
  cn,
  formatNumber,
  formatRelativeTime,
  getLanguageColor,
} from '@/src/lib/utils';
import type { AnalysisStatus, Repository } from '@/src/types';

const STATUS_META: Record<AnalysisStatus, { label: string; colorClass: string }> = {
  indexed: { label: 'Sample snapshot indexed', colorClass: 'text-ok' },
  indexing: { label: 'Indexing', colorClass: 'text-accent' },
  pending_verification: { label: 'Pending backend verification', colorClass: 'text-warn' },
  stale: { label: 'Snapshot stale', colorClass: 'text-warn' },
  failed: { label: 'Index failed', colorClass: 'text-err' },
};

export function RepositoriesPage() {
  const {
    repositories,
    activeRepoId,
    setActiveRepoId,
    startIndexing,
    removeRepository,
    restoreSampleWorkspace,
    setAddRepoModalOpen,
    isLoadingInitial,
    repositoriesError,
    retryRepositories,
  } = useApp();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [query, setQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'indexed' | 'pending'>('all');
  const [repoToDelete, setRepoToDelete] = React.useState<Repository | null>(null);
  const [indexingRepoId, setIndexingRepoId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return repositories.filter((repo) => {
      if (statusFilter === 'indexed' && repo.status !== 'indexed' && repo.status !== 'stale') {
        return false;
      }
      if (statusFilter === 'pending' && repo.status !== 'pending_verification') {
        return false;
      }
      if (!q) return true;
      return (
        repo.name.toLowerCase().includes(q) ||
        repo.localPath.toLowerCase().includes(q) ||
        repo.primaryLanguage.toLowerCase().includes(q) ||
        repo.description.toLowerCase().includes(q)
      );
    });
  }, [repositories, query, statusFilter]);

  const handleOpenRepo = (repo: Repository) => {
    setActiveRepoId(repo.id);
    navigate('/architecture');
  };

  const handleIndexRepo = async (repo: Repository) => {
    setIndexingRepoId(repo.id);
    try {
      await startIndexing(repo.id);
      notify({
        variant: 'success',
        title: `Indexing started for ${repo.name}`,
        description: 'AST parsing and symbol extraction queued in the backend.',
      });
    } catch (err) {
      notify({
        variant: 'error',
        title: `Failed to index ${repo.name}`,
        description: err instanceof Error ? err.message : 'Backend indexing request failed.',
      });
    } finally {
      setIndexingRepoId(null);
    }
  };

  const confirmDelete = async () => {
    if (!repoToDelete) return;
    try {
      await removeRepository(repoToDelete.id);
      notify({
        variant: 'info',
        title: `Removed ${repoToDelete.name}`,
        description: 'Removed from RepoPilot workspace. Local files on disk were not modified.',
      });
      setRepoToDelete(null);
    } catch (err) {
      notify({
        variant: 'error',
        title: `Failed to remove ${repoToDelete.name}`,
        description: err instanceof Error ? err.message : 'Backend delete request failed.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 p-5 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Repositories</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Register local Git directories and inspect verification status before querying.
          </p>
        </div>
        <Button onClick={() => setAddRepoModalOpen(true)}>
          <FolderPlus className="h-4 w-4" />
          Add repository
        </Button>
      </div>

      {repositoriesError && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-err/30 bg-err/10 px-4 py-3 text-sm text-err">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{repositoriesError}</span>
          </span>
          <Button size="sm" variant="secondary" onClick={retryRepositories}>
            <RotateCcw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      {isLoadingInitial && (
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading repositories…</span>
        </div>
      )}

      {/* Filters bar */}
      {repositories.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by name, path, or language…"
              className="pl-9"
            />
          </div>

          <div
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-md border border-line bg-surface p-1 self-start"
            role="group"
            aria-label="Filter by status"
          >
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'indexed', label: 'With snapshots' },
                { key: 'pending', label: 'Pending verification' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={cn(
                  'rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                  statusFilter === tab.key
                    ? 'bg-accent-subtle text-accent'
                    : 'text-ink-muted hover:text-ink'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Repository grid */}
      {repositories.length === 0 ? (
        <EmptyState
          icon={<FolderGit2 className="h-5 w-5" />}
          title="No repositories in your workspace"
          description="Register a local directory path to track it in RepoPilot. Indexing status only turns verified after a connected backend completes analysis."
          action={
            <>
              <Button onClick={() => setAddRepoModalOpen(true)}>
                <FolderPlus className="h-4 w-4" />
                Add repository
              </Button>
              <Button variant="secondary" onClick={restoreSampleWorkspace}>
                <RotateCcw className="h-4 w-4" />
                Load sample workspace
              </Button>
            </>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No matching repositories"
          description="Adjust your search query or status filter to view registered repositories."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((repo) => {
            const statusInfo = STATUS_META[repo.status];
            const isSelected = repo.id === activeRepoId;
            return (
              <Card
                key={repo.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() => setActiveRepoId(repo.id)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveRepoId(repo.id);
                  }
                }}
                className={cn(
                  'flex flex-col transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-accent',
                  isSelected
                    ? 'border-accent bg-surface-elevated/40'
                    : 'hover:border-line-strong'
                )}
              >
                <CardContent className="flex flex-1 flex-col p-5">
                  {/* Quiet 1-line metadata kicker */}
                  <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-2 w-2 shrink-0 rounded-sm"
                        style={{ backgroundColor: getLanguageColor(repo.primaryLanguage) }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{repo.primaryLanguage}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{repo.defaultBranch}</span>
                    </span>
                    {isSelected && (
                      <span className="text-xs font-medium text-accent shrink-0">Active</span>
                    )}
                  </div>

                  {/* Title & path */}
                  <h2 className="mt-2.5 text-base font-semibold tracking-tight text-ink">
                    {repo.name}
                  </h2>
                  <p className="mt-0.5 truncate font-mono text-xs text-ink-muted">
                    {repo.localPath}
                  </p>

                  <p className="mt-3 line-clamp-2 text-sm text-ink-secondary">
                    {repo.description}
                  </p>

                  {/* Honest analysis state */}
                  <div className="mt-4 border-t border-line pt-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted">Status</span>
                      <span className={cn('font-medium', statusInfo.colorClass)}>
                        {repo.origin === 'backend' && repo.status === 'indexed'
                          ? 'Indexed (Backend)'
                          : statusInfo.label}
                        {repo.origin === 'mock' ? ' · Demo' : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted">Last indexed</span>
                      <span className="font-mono text-ink-secondary tabular-nums">
                        {formatRelativeTime(repo.lastIndexedAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-muted">Files / Symbols</span>
                      <span className="font-mono text-ink-secondary tabular-nums">
                        {repo.indexedFiles !== null ? formatNumber(repo.indexedFiles) : 'Not indexed'}
                        {' / '}
                        {repo.extractedSymbols !== null ? formatNumber(repo.extractedSymbols) : '—'}
                      </span>
                    </div>
                  </div>

                  {repo.status === 'pending_verification' && (
                    <p className="mt-3 rounded-md border border-line bg-surface-elevated px-3 py-2 text-xs text-ink-muted">
                      Not indexed yet. Connect a local backend to verify this path and extract AST symbols.
                    </p>
                  )}

                  {/* Actions */}
                  <div
                    className="mt-5 flex items-center justify-between gap-2 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant={isSelected ? 'primary' : 'secondary'}
                        onClick={() => handleOpenRepo(repo)}
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Open
                      </Button>
                      {repo.origin === 'backend' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={indexingRepoId === repo.id || repo.status === 'indexing'}
                          onClick={() => void handleIndexRepo(repo)}
                        >
                          {indexingRepoId === repo.id || repo.status === 'indexing' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          {repo.status === 'indexed' ? 'Re-index' : 'Index'}
                        </Button>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-ink-muted hover:text-err"
                      onClick={() => setRepoToDelete(repo)}
                      aria-label={`Remove ${repo.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Confirmation dialog */}
      <Dialog
        open={Boolean(repoToDelete)}
        onClose={() => setRepoToDelete(null)}
        title="Remove repository"
        description="This only removes the repository record from RepoPilot. Your files on disk remain untouched."
        maxWidthClass="max-w-md"
      >
        {repoToDelete && (
          <div className="space-y-4">
            <p className="text-sm text-ink-secondary">
              Remove <strong className="font-medium text-ink">{repoToDelete.name}</strong> (
              <code className="font-mono text-xs text-ink">{repoToDelete.localPath}</code>) from your
              workspace?
            </p>
            <div className="flex justify-end gap-2.5">
              <Button variant="secondary" onClick={() => setRepoToDelete(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={confirmDelete}>
                Remove repository
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
