import {
  AlertCircle,
  CheckCircle2,
  FileCode2,
  GitPullRequest,
  Lightbulb,
  Loader2,
  Network,
  RotateCcw,
  Search,
} from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';
import { EmptyState } from '@/src/components/ui/feedback';
import { Input } from '@/src/components/ui/input';
import { useApp } from '@/src/context/AppContext';
import { useContributionsQuery } from '@/src/hooks/useRepoPilotQueries';
import { cn } from '@/src/lib/utils';
import { getArchitectureGraph } from '@/src/services/architectureService';
import type { ContributionCategory, ContributionDifficulty } from '@/src/types';

const DIFFICULTY_LABEL: Record<ContributionDifficulty, string> = {
  beginner: 'Beginner-friendly',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

const CATEGORY_LABEL: Record<ContributionCategory, string> = {
  good_first_issue: 'Good first issue',
  testing: 'Testing',
  docs: 'Documentation',
  refactor: 'Refactor',
  bug_fix: 'Bug fix',
};

export function ContributionPage() {
  const { activeRepo, settings, runtime, setAddRepoModalOpen } = useApp();
  const navigate = useNavigate();

  const [difficultyFilter, setDifficultyFilter] = React.useState<
    'all' | ContributionDifficulty
  >('all');
  const [query, setQuery] = React.useState('');

  const contributionsQuery = useContributionsQuery({
    backendApiUrl: settings.backendApiUrl,
    backendConnected: runtime.backend === 'connected',
    demoMode: settings.useSampleDataWhenOffline,
    repository: activeRepo,
    chatModel: settings.chatModel,
  });
  const allForRepo = contributionsQuery.data ?? [];

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return allForRepo.filter((item) => {
      if (difficultyFilter !== 'all' && item.difficulty !== difficultyFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.verifiedFacts.relatedFiles.some((f) => f.toLowerCase().includes(q)) ||
        item.verifiedFacts.relatedFunctions.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [allForRepo, difficultyFilter, query]);

  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (filtered.length > 0 && !filtered.some((i) => i.id === selectedId)) {
      setSelectedId(filtered[0].id);
    } else if (filtered.length === 0) {
      setSelectedId(null);
    }
  }, [filtered, selectedId]);

  const selected = filtered.find((i) => i.id === selectedId) ?? null;

  const jumpToFile = (filePath: string) => {
    if (!activeRepo) return;
    const graph = getArchitectureGraph(activeRepo.id);
    const match = graph?.nodes.find(
      (n) => n.filePath === filePath || filePath.includes(n.label)
    );
    navigate(match ? `/architecture?node=${encodeURIComponent(match.id)}` : '/architecture');
  };

  if (!activeRepo) {
    return (
      <div className="p-6 lg:p-8">
        <EmptyState
          icon={<GitPullRequest className="h-5 w-5" />}
          title="No active repository selected"
          description="Select or add a repository to explore issue-to-file mappings and contribution opportunities."
          action={<Button onClick={() => setAddRepoModalOpen(true)}>Add repository</Button>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] space-y-6 p-5 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Contribution Explorer
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {activeRepo.name} · Issue-to-file mapping separating repository facts from AI-generated
            guidance.
          </p>
        </div>
        <span className="text-xs text-ink-muted">
          {activeRepo.origin === 'backend'
            ? 'Live backend contribution analysis'
            : 'Showing sample preview records'}
        </span>
      </div>

      {contributionsQuery.isPending && (
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Analyzing contribution opportunities…</span>
        </div>
      )}

      {contributionsQuery.error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-err/30 bg-err/10 px-4 py-3 text-sm text-err">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{contributionsQuery.error.message}</span>
          </span>
          <Button size="sm" variant="secondary" onClick={() => void contributionsQuery.refetch()}>
            <RotateCcw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      {/* Filters */}
      {allForRepo.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks, files, or functions…"
              className="pl-9"
            />
          </div>

          <div
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-md border border-line bg-surface p-1 self-start"
            role="group"
            aria-label="Filter by difficulty"
          >
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'beginner', label: 'Beginner' },
                { key: 'intermediate', label: 'Intermediate' },
                { key: 'advanced', label: 'Advanced' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDifficultyFilter(opt.key)}
                className={cn(
                  'rounded px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                  difficultyFilter === opt.key
                    ? 'bg-accent-subtle text-accent'
                    : 'text-ink-muted hover:text-ink'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {allForRepo.length === 0 ? (
        <EmptyState
          icon={<GitPullRequest className="h-5 w-5" />}
          title={`No contribution opportunities mapped for ${activeRepo.name}`}
          description="Opportunities and issue-to-file mappings will appear once a connected RepoPilot backend analyzes this repository and its issue tracker."
          action={
            <Button variant="secondary" onClick={() => navigate('/repositories')}>
              View Repositories
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No matching contribution opportunities"
          description="Try clearing your search or selecting a different difficulty filter."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery('');
                setDifficultyFilter('all');
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Task list */}
          <div className="space-y-3 lg:col-span-5">
            {filtered.map((item) => {
              const isSelected = item.id === selected?.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={cn(
                    'block w-full rounded-lg border p-4 text-left transition-colors cursor-pointer',
                    isSelected
                      ? 'border-accent bg-surface-elevated'
                      : 'border-line bg-surface hover:border-line-strong'
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <span
                      className={cn(
                        'font-medium',
                        item.difficulty === 'beginner'
                          ? 'text-ok'
                          : item.difficulty === 'intermediate'
                          ? 'text-warn'
                          : 'text-err'
                      )}
                    >
                      {DIFFICULTY_LABEL[item.difficulty]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{CATEGORY_LABEL[item.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.estimatedEffort}</span>
                  </div>
                  <h2 className="mt-2 text-sm font-semibold text-ink">{item.title}</h2>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                    {item.summary}
                  </p>
                  {item.verifiedFacts.issueRef && (
                    <p className="mt-2.5 font-mono text-[11px] text-ink-secondary">
                      Ref: {item.verifiedFacts.issueRef}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Detail pane clearly distinguishing verified facts vs AI suggestions */}
          {selected && (
            <div className="space-y-5 lg:col-span-7">
              <Card>
                <CardContent className="p-6 space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <span
                      className={cn(
                        'font-medium',
                        selected.difficulty === 'beginner'
                          ? 'text-ok'
                          : selected.difficulty === 'intermediate'
                          ? 'text-warn'
                          : 'text-err'
                      )}
                    >
                      {DIFFICULTY_LABEL[selected.difficulty]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{CATEGORY_LABEL[selected.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span>Est. {selected.estimatedEffort}</span>
                    {selected.verifiedFacts.issueRef && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{selected.verifiedFacts.issueRef}</span>
                      </>
                    )}
                  </div>

                  <div>
                    <h2 className="text-xl font-semibold tracking-tight text-ink">
                      {selected.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                      {selected.summary}
                    </p>
                  </div>

                  <div className="rounded-md border border-line bg-surface-elevated p-3.5 text-xs">
                    <p className="font-semibold text-ink">Difficulty rationale</p>
                    <p className="mt-1 leading-relaxed text-ink-secondary">
                      {selected.difficultyExplanation}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Section A: Repository Facts */}
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-ok shrink-0" />
                    <div>
                      <CardTitle>Repository facts (sample snapshot)</CardTitle>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Mapped issue-to-file pointers and symbols recorded in the repository index.
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold text-ink">Mapped files</h3>
                    <ul className="mt-2 space-y-1.5">
                      {selected.verifiedFacts.relatedFiles.map((file) => (
                        <li key={file}>
                          <button
                            type="button"
                            onClick={() => jumpToFile(file)}
                            className="flex w-full items-center justify-between gap-2 rounded-md border border-line bg-surface-elevated px-3 py-2 text-left font-mono text-xs text-ink-secondary transition-colors hover:border-accent hover:text-ink cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                              <span className="truncate">{file}</span>
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 font-sans text-[11px] text-accent">
                              <Network className="h-3 w-3" />
                              Graph
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-ink">Related functions & symbols</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {selected.verifiedFacts.relatedFunctions.map((fn) => (
                        <code
                          key={fn}
                          className="rounded border border-line bg-surface-elevated px-2.5 py-1 font-mono text-xs text-ink"
                        >
                          {fn}
                        </code>
                      ))}
                    </div>
                  </div>

                  <p className="text-xs text-ink-muted">
                    <strong className="font-medium text-ink-secondary">Evidence note:</strong>{' '}
                    {selected.verifiedFacts.evidenceNote}
                  </p>
                </CardContent>
              </Card>

              {/* Section B: AI-Generated Suggestions */}
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-violet shrink-0" />
                    <div>
                      <CardTitle>AI-generated suggestions</CardTitle>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Advisory guidance — review carefully against repository conventions before
                        implementing.
                      </p>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div>
                    <h3 className="text-xs font-semibold text-ink">Implementation guidance</h3>
                    <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-ink-secondary">
                      {selected.aiSuggestions.implementationSteps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-ink">Suggested tests</h3>
                    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-ink-secondary">
                      {selected.aiSuggestions.suggestedTests.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-md border border-line bg-surface-elevated px-3.5 py-2.5 text-xs text-ink-secondary">
                    <strong className="font-medium text-ink">Watch out for:</strong>{' '}
                    {selected.aiSuggestions.potentialRisks}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
