import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { cn } from '@/src/lib/utils';
import type { ArchEdgeKind } from '@/src/types/architecture';

export interface DependencyEdgeData {
  kind: ArchEdgeKind;
  label?: string;
  isConnected?: boolean;
  isDimmed?: boolean;
  showAllLabels?: boolean;
  [key: string]: unknown;
}

const EDGE_COLOR: Record<ArchEdgeKind, string> = {
  entry: 'var(--rp-accent)',
  runtime: 'var(--rp-ok)',
  internal: 'var(--rp-line-strong)',
  type: 'var(--rp-violet)',
  external: 'var(--rp-warn)',
};

export function DependencyEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
}: EdgeProps) {
  const edgeData = (data ?? { kind: 'internal' }) as DependencyEdgeData;
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
  });

  const baseColor = edgeData.isConnected
    ? 'var(--rp-accent)'
    : EDGE_COLOR[edgeData.kind] ?? 'var(--rp-line-strong)';

  const dashArray =
    edgeData.kind === 'external'
      ? '6 4'
      : edgeData.kind === 'type'
      ? '2 4'
      : undefined;

  const shouldShowLabel =
    Boolean(edgeData.label) &&
    !edgeData.isDimmed &&
    (Boolean(edgeData.isConnected) || Boolean(edgeData.showAllLabels));

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: baseColor,
          strokeWidth: edgeData.isConnected ? 2.1 : 1.35,
          strokeDasharray: dashArray,
          opacity: edgeData.isDimmed ? 0.14 : edgeData.isConnected ? 1 : 0.78,
          transition: 'opacity 150ms ease, stroke-width 150ms ease',
        }}
      />
      {shouldShowLabel && (
        <EdgeLabelRenderer>
          <div
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            }}
            className={cn(
              'nodrag nopan pointer-events-none absolute rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none',
              edgeData.isConnected
                ? 'border-accent/50 bg-surface text-ink'
                : 'border-line bg-surface/95 text-ink-muted'
            )}
          >
            {edgeData.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
