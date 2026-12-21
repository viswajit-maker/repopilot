import {
  Check,
  Copy,
  FileSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import * as React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CitationCard } from '@/src/components/assistant/CitationCard';
import { cn, formatShortDate } from '@/src/lib/utils';
import type { ChatMessage, SourceCitation } from '@/src/types';

interface ChatMessageItemProps {
  message: ChatMessage;
  isStreaming?: boolean;
  selectedCitationId?: string | null;
  onSelectCitation: (citation: SourceCitation) => void;
  onJumpToModule: (filePath: string) => void;
}

export function ChatMessageItem({
  message,
  isStreaming = false,
  selectedCitationId,
  onSelectCitation,
  onJumpToModule,
}: ChatMessageItemProps) {
  const [copiedAnswer, setCopiedAnswer] = React.useState(false);

  const handleCopyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedAnswer(true);
      window.setTimeout(() => setCopiedAnswer(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  if (message.role === 'user') {
    return (
      <article className="ml-auto max-w-[85%] rounded-lg border border-accent/30 bg-accent-subtle px-5 py-3.5">
        <div className="mb-1.5 flex items-center justify-between gap-4 text-[11px] text-ink-muted">
          <span className="font-medium text-ink">You</span>
          <time dateTime={message.timestamp} className="font-mono tabular-nums">
            {formatShortDate(message.timestamp)}
          </time>
        </div>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
          {message.content}
        </p>
      </article>
    );
  }

  const sources = message.sources ?? [];
  const hasVerifiedSources = message.origin === 'backend' && sources.length > 0;
  const hasSampleSources = message.origin !== 'backend' && sources.length > 0;

  return (
    <article className="overflow-hidden rounded-lg border border-line bg-surface">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-elevated/60 px-5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-semibold text-ink">RepoPilot Assistant</span>
          {message.modelName && (
            <>
              <span className="text-ink-muted" aria-hidden="true">
                ·
              </span>
              <span className="truncate font-mono text-[11px] text-ink-muted">
                {message.modelName}
              </span>
            </>
          )}
          {isStreaming && (
            <>
              <span className="text-ink-muted" aria-hidden="true">
                ·
              </span>
              <span className="text-[11px] font-medium text-accent">Streaming</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <time
            dateTime={message.timestamp}
            className="font-mono text-[11px] text-ink-muted tabular-nums"
          >
            {formatShortDate(message.timestamp)}
          </time>
          {!isStreaming && message.content && (
            <button
              type="button"
              onClick={() => void handleCopyAnswer()}
              aria-label="Copy explanation"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-muted hover:bg-surface-hover hover:text-ink transition-colors cursor-pointer"
            >
              {copiedAnswer ? (
                <>
                  <Check className="h-3 w-3 text-ok" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Zone 1: AI Explanation */}
      <div className="px-5 py-4">
        <p className="mb-2 text-[11px] font-medium text-ink-muted">AI explanation</p>
        <div className="rp-prose text-sm">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
          {isStreaming && (
            <span
              className="ml-0.5 inline-block h-4 w-1.5 align-middle bg-accent animate-pulse"
              aria-hidden="true"
            />
          )}
        </div>
      </div>

      {/* Zone 2: Dedicated Source Evidence (clearly separated from explanation) */}
      <div
        className={cn(
          'border-t border-line px-5 py-4',
          hasVerifiedSources ? 'bg-surface-elevated/35' : 'bg-canvas/50'
        )}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            {hasVerifiedSources ? (
              <ShieldCheck className="h-4 w-4 text-ok shrink-0" />
            ) : hasSampleSources ? (
              <ShieldAlert className="h-4 w-4 text-warn shrink-0" />
            ) : (
              <FileSearch className="h-4 w-4 text-ink-muted shrink-0" />
            )}
            <span>Source evidence ({sources.length})</span>
          </div>

          <span
            className={cn(
              'text-[11px] font-medium',
              hasVerifiedSources
                ? 'text-ok'
                : hasSampleSources
                ? 'text-warn'
                : 'text-ink-muted'
            )}
          >
            {hasVerifiedSources
              ? 'Verified from indexed repository'
              : hasSampleSources
              ? 'Sample UI preview — not verified from disk'
              : 'No verified citations attached'}
          </span>
        </div>

        {sources.length > 0 ? (
          <div className="space-y-2">
            {sources.map((citation, idx) => (
              <CitationCard
                key={citation.id}
                index={idx + 1}
                citation={citation}
                isSelected={selectedCitationId === citation.id}
                onSelect={onSelectCitation}
                onJumpToModule={onJumpToModule}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-line-strong bg-surface/60 px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
            {isStreaming
              ? 'Waiting for source evidence from the repository index…'
              : 'No file paths, line ranges, or code snippets were cited for this message. RepoPilot never fabricates citations when the backend index is offline or has no verified match.'}
          </p>
        )}
      </div>
    </article>
  );
}
