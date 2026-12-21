import { ArrowUpRight, BotMessageSquare, FileCode2, ShieldCheck } from 'lucide-react';
import type { Repository } from '@/src/types';

interface AssistantEmptyStateProps {
  repository: Repository;
  suggestions: string[];
  backendConnected: boolean;
  onSelectQuestion: (question: string) => void;
}

export function AssistantEmptyState({
  repository,
  suggestions,
  backendConnected,
  onSelectQuestion,
}: AssistantEmptyStateProps) {
  return (
    <div className="mx-auto max-w-2xl py-8 sm:py-12">
      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface-elevated text-accent">
        <BotMessageSquare className="h-5 w-5" />
      </div>
      <h2 className="mt-4 text-xl font-semibold tracking-tight text-ink">
        Ask about {repository.name}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
        {backendConnected
          ? 'Answers are grounded in the indexed AST and embeddings, with verified file paths, line ranges, and code excerpts kept separate from AI explanations.'
          : 'No local backend is currently connected. You can preview the conversation workflow below, and RepoPilot will not fabricate file citations or line numbers.'}
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 text-xs text-ink-secondary">
        <div className="flex items-start gap-2.5 rounded-md border border-line bg-surface px-3.5 py-3">
          <FileCode2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <div>
            <p className="font-medium text-ink">Separate source evidence</p>
            <p className="mt-0.5 text-ink-muted">
              Every file path, line range, and code snippet sits in its own evidence block.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-md border border-line bg-surface px-3.5 py-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
          <div>
            <p className="font-medium text-ink">No fabricated citations</p>
            <p className="mt-0.5 text-ink-muted">
              Offline or unindexed queries explicitly report zero verified citations.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-7">
        <p className="mb-2.5 text-xs font-medium text-ink-muted">Suggested questions</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {suggestions.map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => onSelectQuestion(question)}
              className="group flex items-start justify-between gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-left text-sm text-ink-secondary transition-colors hover:border-accent hover:text-ink cursor-pointer"
            >
              <span className="leading-snug">{question}</span>
              <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted group-hover:text-accent" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
