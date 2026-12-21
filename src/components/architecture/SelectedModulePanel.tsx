import {
  ArrowDownLeft,
  ArrowUpRight,
  BotMessageSquare,
  Check,
  Copy,
  Focus,
  X,
} from 'lucide-react';
import * as React from 'react';
import { Button } from '@/src/components/ui/button';
import { cn, formatNumber, getLanguageColor } from '@/src/lib/utils';
import type { ArchEdgeKind, NodeNeighborhood } from '@/src/types/architecture';

interface SelectedModulePanelProps {
  neighborhood: NodeNeighborhood;
  isolateMode: boolean;
  onToggleIsolate: () => void;
  onSelectNode: (nodeId: string) => void;
  onAskAssistant: (filePath: string) => void;
  onClose: () => void;
}

const EDGE_KIND_LABEL: Record<ArchEdgeKind, string> = {
  entry: 'entry',
  runtime: 'runtime',
  internal: 'internal',
  type: 'type-only',
  external: 'external',
};

type PanelTab = 'overview' | 'symbols' | 'deps';

export function SelectedModulePanel({
  neighborhood,
  isolateMode,
  onToggleIsolate,
  onSelectNode,
  onAskAssistant,
  onClose,
}: SelectedModulePanelProps) {
  const { node, upstreamNodes, downstreamNodes, incomingEdges, outgoingEdges } = neighborhood;
  const [tab, setTab] = React.useState<PanelTab>('overview');
  const [copiedPath, setCopiedPath] = React.useState(false);

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(node.filePath);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <aside
      aria-label="Selected module details"
      className="flex h-full w-full flex-col border-l border-line bg-surface sm:w-[340px] lg:w-[360px] shrink-0"
    >
      {/* Header */}
      <div className="border-b border-line px-5 py-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <span className="capitalize font-medium text-accent">
                {node.kind === 'entry'
                  ? 'Entry point'
                  : node.kind === 'external'
                  ? 'External dependency'
                  : node.kind}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-1.5 w-1.5 rounded-sm"
                  style={{ backgroundColor: getLanguageColor(node.language) }}
                  aria-hidden="true"
                />
                {node.language}
              </span>
            </div>
            <h2 className="mt-1 break-words font-mono text-sm font-semibold text-ink">
              {node.label}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close module panel"
            className="rounded-md p-1 text-ink-muted hover:bg-surface-hover hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Copyable path */}
        <button
          type="button"
          onClick={() => void handleCopyPath()}
          className="mt-2 flex w-full items-center justify-between gap-2 rounded-md border border-line bg-surface-elevated px-2.5 py-1.5 text-left font-mono text-[11px] text-ink-muted hover:border-line-strong hover:text-ink transition-colors cursor-pointer"
          title="Copy file path"
        >
          <span className="truncate">{node.filePath}</span>
          {copiedPath ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-ok" />
          ) : (
            <Copy className="h-3.5 w-3.5 shrink-0" />
          )}
        </button>

        {/* Metrics strip */}
        <div className="mt-4 grid grid-cols-3 divide-x divide-line rounded-md border border-line bg-surface-elevated py-2 text-center">
          <div>
            <p className="font-mono text-sm font-semibold text-ink tabular-nums">
              {node.dependentsCount}
            </p>
            <p className="text-[11px] text-ink-muted">Dependents</p>
          </div>
          <div>
            <p className="font-mono text-sm font-semibold text-ink tabular-nums">
              {node.dependenciesCount}
            </p>
            <p className="text-[11px] text-ink-muted">Imports</p>
          </div>
          <div>
            <p className="font-mono text-sm font-semibold text-ink tabular-nums">
              {node.linesOfCode > 0 ? formatNumber(node.linesOfCode) : '—'}
            </p>
            <p className="text-[11px] text-ink-muted">Lines</p>
          </div>
        </div>
      </div>

      {/* Section tabs */}
      <div className="flex items-center gap-1 border-b border-line px-4 py-2">
        {(
          [
            { key: 'overview', label: 'Overview' },
            { key: 'symbols', label: `Symbols (${node.symbols.length})` },
            {
              key: 'deps',
              label: `Edges (${upstreamNodes.length + downstreamNodes.length})`,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              'rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
              tab === item.key
                ? 'bg-accent-subtle text-accent'
                : 'text-ink-muted hover:text-ink'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Scrollable body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {tab === 'overview' && (
          <>
            <div>
              <h3 className="text-xs font-semibold text-ink">Responsibility</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                {node.description}
              </p>
            </div>

            {node.notes && (
              <div className="rounded-md border border-line bg-surface-elevated px-3.5 py-2.5 text-xs text-ink-secondary">
                <p className="font-semibold text-ink">Architectural note</p>
                <p className="mt-1 leading-relaxed">{node.notes}</p>
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold text-ink">Exports ({node.exports.length})</h3>
              {node.exports.length === 0 ? (
                <p className="mt-1 text-xs text-ink-muted">No exported symbols recorded.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {node.exports.map((exp) => (
                    <code
                      key={exp}
                      className="rounded border border-line bg-surface-elevated px-2 py-1 font-mono text-[11px] text-ink-secondary"
                    >
                      {exp}
                    </code>
                  ))}
                </div>
              )}
            </div>

            <div className="text-xs text-ink-muted space-y-1 border-t border-line pt-4">
              <div className="flex items-center justify-between">
                <span>Layer index</span>
                <span className="font-mono text-ink-secondary tabular-nums">
                  Layer {node.layer + 1}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Public package API</span>
                <span className="text-ink-secondary">{node.isPublicApi ? 'Yes' : 'No'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Entry point</span>
                <span className="text-ink-secondary">{node.isEntryPoint ? 'Yes' : 'No'}</span>
              </div>
            </div>
          </>
        )}

        {tab === 'symbols' && (
          <div className="space-y-2.5">
            {node.symbols.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-muted">
                No extracted symbols in this snapshot.
              </p>
            ) : (
              node.symbols.map((sym) => (
                <div
                  key={`${sym.name}-${sym.line}`}
                  className="rounded-md border border-line bg-surface-elevated px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-ink">{sym.name}</span>
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {sym.kind} · L{sym.line}
                    </span>
                  </div>
                  <p className="mt-1 break-all font-mono text-[11px] text-ink-secondary">
                    {sym.signature}
                  </p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'deps' && (
          <div className="space-y-5">
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <ArrowDownLeft className="h-3.5 w-3.5 text-violet" />
                Upstream dependents ({upstreamNodes.length})
              </h3>
              {upstreamNodes.length === 0 ? (
                <p className="mt-1.5 text-xs text-ink-muted">
                  Nothing in this graph imports this module.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {upstreamNodes.map((up) => {
                    const edge = incomingEdges.find((e) => e.source === up.id);
                    return (
                      <li key={up.id}>
                        <button
                          type="button"
                          onClick={() => onSelectNode(up.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-md border border-line bg-surface-elevated px-3 py-2 text-left transition-colors hover:border-accent cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-mono text-xs font-medium text-ink">
                              {up.label}
                            </p>
                            {edge && (
                              <p className="truncate text-[11px] text-ink-muted">
                                {EDGE_KIND_LABEL[edge.kind]}
                                {edge.label ? ` · ${edge.label}` : ''}
                              </p>
                            )}
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <ArrowUpRight className="h-3.5 w-3.5 text-accent" />
                Downstream imports ({downstreamNodes.length})
              </h3>
              {downstreamNodes.length === 0 ? (
                <p className="mt-1.5 text-xs text-ink-muted">
                  Leaf module with zero outbound edges in this graph.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {downstreamNodes.map((down) => {
                    const edge = outgoingEdges.find((e) => e.target === down.id);
                    return (
                      <li key={down.id}>
                        <button
                          type="button"
                          onClick={() => onSelectNode(down.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-md border border-line bg-surface-elevated px-3 py-2 text-left transition-colors hover:border-accent cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-mono text-xs font-medium text-ink">
                              {down.label}
                            </p>
                            {edge && (
                              <p className="truncate text-[11px] text-ink-muted">
                                {EDGE_KIND_LABEL[edge.kind]}
                                {edge.label ? ` · ${edge.label}` : ''}
                              </p>
                            )}
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="space-y-2 border-t border-line p-4">
        <Button
          variant={isolateMode ? 'primary' : 'secondary'}
          size="sm"
          className="w-full"
          onClick={onToggleIsolate}
        >
          <Focus className="h-3.5 w-3.5" />
          {isolateMode ? 'Showing direct neighborhood' : 'Isolate direct neighborhood'}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          className="w-full"
          onClick={() => onAskAssistant(node.filePath)}
        >
          <BotMessageSquare className="h-3.5 w-3.5" />
          Ask AI Assistant about module
        </Button>
      </div>
    </aside>
  );
}
