import { Handle, Position, type NodeProps } from '@xyflow/react';
import { ChevronRight, FolderTree } from 'lucide-react';
import { cn, formatNumber, getLanguageColor } from '@/src/lib/utils';

export interface PackageGroupNodeData {
  groupId: string;
  label: string;
  moduleCount: number;
  symbolCount: number;
  totalLinesOfCode: number;
  primaryLanguage: string;
  inboundGroupCount: number;
  outboundGroupCount: number;
  isDimmed?: boolean;
  isHighlighted?: boolean;
  [key: string]: unknown;
}

export function PackageGroupNode({ data }: NodeProps) {
  const grp = data as PackageGroupNodeData;

  return (
    <div
      className={cn(
        'w-[260px] rounded-lg border border-line-strong bg-surface-elevated px-3.5 py-3 text-left transition-all duration-150 hover:border-accent cursor-pointer',
        grp.isHighlighted && 'border-violet ring-2 ring-violet/25',
        grp.isDimmed && 'opacity-25'
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-surface !bg-line-strong"
      />

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-accent">
          <FolderTree className="h-3.5 w-3.5 shrink-0" />
          <span>Package group</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-ink-muted">
          <span
            className="h-1.5 w-1.5 rounded-sm shrink-0"
            style={{ backgroundColor: getLanguageColor(grp.primaryLanguage) }}
            aria-hidden="true"
          />
          {grp.primaryLanguage}
        </span>
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="truncate font-mono text-[13px] font-semibold text-ink">
          {grp.label}
        </p>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
      </div>

      <p className="mt-0.5 text-xs text-ink-muted">
        {grp.moduleCount} module{grp.moduleCount === 1 ? '' : 's'} · {formatNumber(grp.symbolCount)} symbols · Click to expand
      </p>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2 font-mono text-[11px] text-ink-muted tabular-nums">
        <span>
          {grp.inboundGroupCount} in · {grp.outboundGroupCount} out
        </span>
        <span>{formatNumber(grp.totalLinesOfCode)} LOC</span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-surface !bg-accent"
      />
    </div>
  );
}
