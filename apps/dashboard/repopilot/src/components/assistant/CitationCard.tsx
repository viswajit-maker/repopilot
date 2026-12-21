import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileCode2,
} from 'lucide-react';
import * as React from 'react';
import { cn } from '@/src/lib/utils';
import type { SourceCitation } from '@/src/types';

interface CitationCardProps {
  index: number;
  citation: SourceCitation;
  defaultExpanded?: boolean;
  isSelected?: boolean;
  onSelect?: (citation: SourceCitation) => void;
  onJumpToModule: (filePath: string) => void;
}

export function CitationCard({
  index,
  citation,
  defaultExpanded = false,
  isSelected = false,
  onSelect,
  onJumpToModule,
}: CitationCardProps) {
  const [expanded, setExpanded] = React.useState(defaultExpanded);
  const [copiedRef, setCopiedRef] = React.useState(false);
  const [copiedCode, setCopiedCode] = React.useState(false);

  const lineRange = `L${citation.startLine}–L${citation.endLine}`;
  const fullRef = `${citation.filePath}:${citation.startLine}-${citation.endLine}`;
  const snippetLines = React.useMemo(
    () => citation.snippet.split('\n'),
    [citation.snippet]
  );

  const handleCopyRef = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(fullRef);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(citation.snippet);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      className={cn(
        'overflow-hidden rounded-md border transition-colors',
        isSelected
          ? 'border-accent bg-surface-elevated'
          : 'border-line bg-surface-elevated/70 hover:border-line-strong'
      )}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={() => {
          setExpanded((prev) => !prev);
          onSelect?.(citation);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded((prev) => !prev);
            onSelect?.(citation);
          }
        }}
        className="flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-hover/70 cursor-pointer"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-line-strong bg-surface font-mono text-[10px] font-semibold text-ink-secondary tabular-nums">
            {index}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <FileCode2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span className="break-all font-mono text-xs font-medium text-ink">
                  {citation.filePath}
                </span>
              </span>
              <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                {lineRange}
              </span>
              {citation.symbolName && (
                <span className="font-mono text-[11px] text-violet">
                  {citation.symbolName}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-muted">{citation.relevanceNote}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          <span
            className={cn(
              'hidden text-[11px] font-medium sm:inline',
              citation.origin === 'backend' ? 'text-ok' : 'text-warn'
            )}
          >
            {citation.origin === 'backend' ? 'Verified' : 'Sample preview'}
          </span>
          <button
            type="button"
            onClick={(e) => void handleCopyRef(e)}
            onKeyDown={(e) => e.stopPropagation()}
            title={`Copy ${fullRef}`}
            aria-label={`Copy reference ${fullRef}`}
            className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink transition-colors cursor-pointer"
          >
            {copiedRef ? (
              <Check className="h-3.5 w-3.5 text-ok" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
          )}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-line bg-canvas/80">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3.5 py-2 text-[11px] text-ink-muted">
            <span>
              {citation.origin === 'backend'
                ? `Source excerpt returned by backend (${lineRange})`
                : `Illustrative preview excerpt (${lineRange}) — not read from disk`}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1 text-ink-secondary hover:text-ink cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3 w-3 text-ok" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy code
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onJumpToModule(citation.filePath)}
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline cursor-pointer"
              >
                View in graph
                <ExternalLink className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono text-xs leading-relaxed">
              <tbody>
                {snippetLines.map((line, i) => (
                  <tr key={i} className="hover:bg-surface-hover/40">
                    <td className="select-none w-12 border-r border-line px-3 py-0.5 text-right text-[11px] text-ink-muted tabular-nums">
                      {citation.startLine + i}
                    </td>
                    <td className="whitespace-pre px-3.5 py-0.5 text-ink-secondary">
                      {line || ' '}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
