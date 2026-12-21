import { ARCHITECTURE_GRAPHS } from '@/src/services/architectureData';
import type {
  ArchitectureFilterState,
  ArchitectureGraph,
  EnrichedArchNode,
  NodeNeighborhood,
} from '@/src/types/architecture';

/**
 * Computes exact upstream/downstream edge relationships and degrees from raw edges
 * so node metrics never drift out of sync with the rendered graph.
 */
export function getArchitectureGraph(repositoryId: string): ArchitectureGraph | null {
  const raw = ARCHITECTURE_GRAPHS[repositoryId];
  if (!raw) return null;

  const upstreamMap = new Map<string, Set<string>>();
  const downstreamMap = new Map<string, Set<string>>();

  for (const node of raw.nodes) {
    upstreamMap.set(node.id, new Set());
    downstreamMap.set(node.id, new Set());
  }

  for (const edge of raw.edges) {
    downstreamMap.get(edge.source)?.add(edge.target);
    upstreamMap.get(edge.target)?.add(edge.source);
  }

  const enrichedNodes: EnrichedArchNode[] = raw.nodes.map((node) => {
    const upstreamIds = Array.from(upstreamMap.get(node.id) ?? []);
    const downstreamIds = Array.from(downstreamMap.get(node.id) ?? []);
    return {
      ...node,
      upstreamIds,
      downstreamIds,
      dependentsCount: upstreamIds.length,
      dependenciesCount: downstreamIds.length,
    };
  });

  return {
    ...raw,
    nodes: enrichedNodes,
  };
}

export function getMatchingNodeIds(
  graph: ArchitectureGraph,
  filters: ArchitectureFilterState
): Set<string> {
  const q = filters.query.trim().toLowerCase();
  const matched = new Set<string>();

  for (const node of graph.nodes) {
    if (filters.entryOnly && !node.isEntryPoint) continue;
    if (filters.nodeKind !== 'all' && node.kind !== filters.nodeKind) continue;
    if (filters.layer !== 'all' && node.layer !== filters.layer) continue;

    if (q) {
      const hay = [
        node.label,
        node.filePath,
        node.language,
        node.responsibility,
        node.description,
        ...node.exports,
        ...node.symbols.map((s) => s.name),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) continue;
    }

    matched.add(node.id);
  }

  return matched;
}

export function getNodeNeighborhood(
  graph: ArchitectureGraph,
  nodeId: string
): NodeNeighborhood | null {
  const node = graph.nodes.find((n) => n.id === nodeId);
  if (!node) return null;

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const incomingEdges = graph.edges.filter((e) => e.target === nodeId);
  const outgoingEdges = graph.edges.filter((e) => e.source === nodeId);

  const upstreamNodes = node.upstreamIds
    .map((id) => nodeMap.get(id))
    .filter((n): n is EnrichedArchNode => Boolean(n));
  const downstreamNodes = node.downstreamIds
    .map((id) => nodeMap.get(id))
    .filter((n): n is EnrichedArchNode => Boolean(n));

  return {
    node,
    upstreamNodes,
    downstreamNodes,
    incomingEdges,
    outgoingEdges,
  };
}

export function hasActiveFilters(filters: ArchitectureFilterState): boolean {
  return (
    filters.query.trim().length > 0 ||
    filters.nodeKind !== 'all' ||
    filters.edgeKind !== 'all' ||
    filters.entryOnly ||
    filters.layer !== 'all'
  );
}
