import { AlertCircle, BookOpen, Check, Copy, Download, Eye, FileEdit, Loader2, RotateCcw } from 'lucide-react';
import * as React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/feedback';
import { useToast } from '@/src/components/ui/toast';
import { useApp } from '@/src/context/AppContext';
import { useDocumentationQuery } from '@/src/hooks/useRepoPilotQueries';
import { cn, formatShortDate } from '@/src/lib/utils';
import type { DocSectionId } from '@/src/types';

const DOC_SECTIONS: Array<{ id: DocSectionId; title: string; filename: string }> = [
  { id: 'readme', title: 'Project Overview', filename: 'README.md' },
  { id: 'architecture', title: 'Architecture Guide', filename: 'ARCHITECTURE.md' },
  { id: 'setup', title: 'Setup & Environment', filename: 'SETUP.md' },
  { id: 'onboarding', title: 'Contributor Onboarding', filename: 'CONTRIBUTING.md' },
];

export function DocsStudioPage() {
  const { activeRepo, settings, runtime, setAddRepoModalOpen } = useApp();
  const { notify } = useToast();

  const [activeDocId, setActiveDocId] = React.useState<DocSectionId>('architecture');
  const [viewMode, setViewMode] = React.useState<'preview' | 'split' | 'edit'>('preview');
  const [editedContent, setEditedContent] = React.useState<Record<string, string>>({});
  const [copied, setCopied] = React.useState(false);

  const docQuery = useDocumentationQuery({
    backendApiUrl: settings.backendApiUrl,
    backendConnected: runtime.backend === 'connected',
    demoMode: settings.useSampleDataWhenOffline,
    repository: activeRepo,
    section: activeDocId,
    chatModel: settings.chatModel,
  });

  const activeDraft = docQuery.data ?? null;
  const contentKey = activeRepo && activeDraft ? `${activeRepo.id}:${activeDraft.id}` : '';
  const currentMarkdown = activeDraft
    ? editedContent[contentKey] ?? activeDraft.content
    : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentMarkdown);
      setCopied(true);
      notify({
        variant: 'success',
        title: 'Copied Markdown',
        description: `${activeDraft?.filename ?? 'Document'} copied to clipboard.`,
      });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      notify({
        variant: 'error',
        title: 'Clipboard unavailable',
        description: 'Use the Export button to download the Markdown file instead.',
      });
    }
  };

  const handleExport = () => {
    if (!activeDraft || !activeRepo) return;
    const blob = new Blob([currentMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeRepo.name}-${activeDraft.filename}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    notify({
      variant: 'success',
      title: `Exported ${activeDraft.filename}`,
      description: 'Downloaded Markdown file to your device.',
    });
  };

  if (!activeRepo) {
    return (
      <div className="p-6 lg:p-8">
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No active repository selected"
          description="Select or add a repository to preview and export README, architecture, setup, and contributor docs."
          action={<Button onClick={() => setAddRepoModalOpen(true)}>Add repository</Button>}
        />
      </div>
    );
  }

  if (docQuery.isPending) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Generating {activeDocId} documentation…
      </div>
    );
  }

  if (docQuery.error) {
    return (
      <div className="p-6 lg:p-8">
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-err" />}
          title={`Failed to load documentation for ${activeRepo.name}`}
          description={docQuery.error.message}
          action={
            <Button variant="secondary" onClick={() => void docQuery.refetch()}>
              <RotateCcw className="h-4 w-4" />
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  if (!activeDraft) {
    return (
      <div className="p-6 lg:p-8">
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title={`No documentation drafts for ${activeRepo.name}`}
          description="Index this repository in a connected RepoPilot backend to generate README, architecture, setup, and onboarding documentation from indexed repository files."
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Studio toolbar */}
      <div className="flex flex-col gap-3 border-b border-line bg-surface px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            Documentation Studio
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            {activeRepo.name} · {activeDraft.filename} · Updated{' '}
            {formatShortDate(activeDraft.lastUpdated)} ·{' '}
            {activeDraft.origin === 'backend' ? 'Backend draft' : 'Sample draft'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-elevated p-0.5">
            {(
              [
                { key: 'preview', label: 'Preview', icon: Eye },
                { key: 'split', label: 'Split', icon: BookOpen },
                { key: 'edit', label: 'Markdown', icon: FileEdit },
              ] as const
            ).map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setViewMode(key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                  viewMode === key
                    ? 'bg-accent-subtle text-accent'
                    : 'text-ink-muted hover:text-ink'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
            {copied ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button size="sm" onClick={handleExport}>
            <Download className="h-3.5 w-3.5" />
            Export .md
          </Button>
        </div>
      </div>

      {/* Document selector + editor/preview area */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-line bg-sidebar p-3 lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
          {DOC_SECTIONS.map((doc) => {
            const isActive = doc.id === activeDraft.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setActiveDocId(doc.id)}
                className={cn(
                  'shrink-0 rounded-md px-3 py-2.5 text-left transition-colors cursor-pointer lg:w-full',
                  isActive
                    ? 'bg-accent-subtle text-accent'
                    : 'text-ink-secondary hover:bg-surface-hover hover:text-ink'
                )}
              >
                <p className="text-sm font-medium whitespace-nowrap">{doc.title}</p>
                <p className="mt-0.5 hidden font-mono text-[11px] text-ink-muted lg:block">
                  {doc.filename}
                </p>
              </button>
            );
          })}
        </aside>

        <div
          className={cn(
            'grid min-h-0 flex-1 overflow-hidden',
            viewMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'
          )}
        >
          {(viewMode === 'edit' || viewMode === 'split') && (
            <div
              className={cn(
                'flex min-h-[260px] flex-col bg-canvas',
                viewMode === 'split' && 'border-b border-line lg:border-b-0 lg:border-r'
              )}
            >
              <div className="border-b border-line bg-surface-elevated px-4 py-2 text-xs text-ink-muted font-mono">
                {activeDraft.filename} (local draft editor)
              </div>
              <textarea
                aria-label={`Edit ${activeDraft.title} Markdown`}
                value={currentMarkdown}
                onChange={(e) =>
                  setEditedContent((prev) => ({
                    ...prev,
                    [contentKey]: e.target.value,
                  }))
                }
                spellCheck={false}
                className="flex-1 resize-none bg-transparent p-5 font-mono text-xs leading-relaxed text-ink focus:outline-none"
              />
            </div>
          )}

          {(viewMode === 'preview' || viewMode === 'split') && (
            <div className="overflow-y-auto bg-canvas p-6 sm:p-8 lg:p-10">
              <div className="mx-auto max-w-3xl rounded-lg border border-line bg-surface p-6 sm:p-8">
                <div className="rp-prose">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{currentMarkdown}</ReactMarkdown>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
