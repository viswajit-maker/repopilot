import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  Box,
  FileCode2,
  Package,
  Play,
  Server,
} from 'lucide-react';
import { cn, formatNumber, getLanguageColor } from '@/src/lib/utils';
import type { EnrichedArchNode } from '@/src/types/architecture';

export interface ModuleNodeData extends EnrichedArchNode {
  isDimmed?: boolean;
  isHighlighted?: boolean;
  isNeighbor?: boolean;
  [key: string]: unknown;
}

const KIND_META: Record<
  EnrichedArchNode['kind'],
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    textClass: string;
  }
> = {
  entry: { label: 'Entry point', icon: Play, textClass: 'text-accent' },
  package: { label: 'Package', icon: Package, textClass: 'text-violet' },
  module: { label: 'Module', icon: FileCode2, textClass: 'text-ink-muted' },
  service: { label: 'Service', icon: Server, textClass: 'text-ok' },
  external: { label: 'External', icon: Box, textClass: 'text-warn' },
};

export function ModuleNode({ data, selected }: NodeProps) {
  const nodeData = data as ModuleNodeData;
  const meta = KIND_META[nodeData.kind];
  const KindIcon = meta.icon;

  return (
    <div
      className={cn(
        'w-[244px] rounded-lg border bg-surface px-3.5 py-3 text-left transition-all duration-150',
        selected
          ? 'border-accent bg-surface-elevated ring-2 ring-accent/25'
          : nodeData.isHighlighted
          ? 'border-violet bg-surface-elevated'
          : nodeData.isNeighbor
          ? 'border-line-strong bg-surface-elevated'
          : nodeData.kind === 'external'
          ? 'border-dashed border-line-strong bg-surface/90'
          : 'border-line hover:border-line-strong',
        nodeData.isDimmed && 'opacity-25'
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-surface !bg-line-strong"
      />

      {/* Top metadata row: kind icon + language */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className={cn('inline-flex items-center gap-1.5 font-medium', meta.textClass)}>
          <KindIcon className="h-3 w-3 shrink-0" />
          <span>{meta.label}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-ink-muted">
          <span
            className="h-1.5 w-1.5 rounded-sm shrink-0"
            style={{ backgroundColor: getLanguageColor(nodeData.language) }}
            aria-hidden="true"
          />
          {nodeData.language}
        </span>
      </div>

      {/* Primary module title + concise responsibility */}
      <p className="mt-1.5 truncate font-mono text-[13px] font-semibold tracking-tight text-ink">
        {nodeData.label}
      </p>
      <p className="mt-0.5 truncate text-xs text-ink-muted">
        {nodeData.responsibility}
      </p>

      {/* Bottom degree & size footer */}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2 font-mono text-[11px] text-ink-muted tabular-nums">
        <span>
          {nodeData.dependentsCount} in · {nodeData.dependenciesCount} out
        </span>
        <span>
          {nodeData.linesOfCode > 0
            ? `${formatNumber(nodeData.linesOfCode)} LOC`
            : `${nodeData.exports.length} exp`}
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-surface !bg-accent"
      />
    </div>
  );
}
