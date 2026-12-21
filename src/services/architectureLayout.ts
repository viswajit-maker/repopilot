import type {
  ArchDependencyEdge,
  ArchitectureGraph,
  EnrichedArchNode,
} from '@/src/types/architecture';

export interface PackageGroupSummary {
  id: string;
  label: string;
  moduleIds: string[];
  moduleCount: number;
  symbolCount: number;
  totalLinesOfCode: number;
  primaryLanguage: string;
  layer: number;
  inboundGroupCount: number;
  outboundGroupCount: number;
  position: { x: number; y: number };
}

export interface GroupAggregateEdge {
  id: string;
  source: string;
  target: string;
  count: number;
  kind: ArchDependencyEdge['kind'];
  label: string;
}

/**
 * Derives a concise, meaningful architectural package/service group from a file path.
 */
export function derivePackageGroup(filePath: string): string {
  const clean = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length <= 1) return '(root)';
  if (parts[0] === 'packages' && parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  if (parts[0] === 'apps' && parts.length >= 4) {
    return parts.slice(0, 4).join('/');
  }
  if (parts[0] === 'apps' && parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  if (parts[0] === 'src' && parts.length >= 3) {
    return parts.slice(0, 3).join('/');
  }
  return parts.slice(0, 2).join('/');
}

/**
 * Assigns topological layers (0..k) using longest-path propagation with cycle protection,
 * then orders nodes within each layer by neighbor barycenter to reduce edge crossings.
 */
function assignLayeredGridPositions(
  ids: string[],
  edges: Array<{ source: string; target: string }>,
  nodeWidth: number,
  nodeHeight: number,
  maxRowsPerCol = 6
): Map<string, { x: number; y: number; layer: number }> {
  const idSet = new Set(ids);
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  for (const id of ids) {
    outgoing.set(id, []);
    incoming.set(id, []);
  }
  for (const e of edges) {
    if (idSet.has(e.source) && idSet.has(e.target) && e.source !== e.target) {
      outgoing.get(e.source)!.push(e.target);
      incoming.get(e.target)!.push(e.source);
    }
  }

  // Kahn's topological layering with bounded relaxation for cycles
  const inDegree = new Map<string, number>();
  for (const id of ids) {
    inDegree.set(id, incoming.get(id)!.length);
  }

  const layerOf = new Map<string, number>();
  const queue: string[] = [];
  for (const id of ids) {
    if ((inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
      layerOf.set(id, 0);
    }
  }

  const visited = new Set<string>();
  while (queue.length > 0) {
    const curr = queue.shift()!;
    visited.add(curr);
    const currLayer = layerOf.get(curr) ?? 0;
    for (const next of outgoing.get(curr) ?? []) {
      const candidateLayer = Math.min(currLayer + 1, 8);
      if ((layerOf.get(next) ?? 0) < candidateLayer) {
        layerOf.set(next, candidateLayer);
      }
      const deg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, deg);
      if (deg <= 0 && !visited.has(next)) {
        queue.push(next);
      }
    }
  }

  // Any remaining nodes (cycles or isolated) get placed cleanly by degree
  for (const id of ids) {
    if (!layerOf.has(id)) {
      const inc = incoming.get(id)!.length;
      const out = outgoing.get(id)!.length;
      layerOf.set(id, inc === 0 && out === 0 ? 1 : inc > 0 && out === 0 ? 2 : 1);
    }
  }

  const byLayer = new Map<number, string[]>();
  for (const id of ids) {
    const l = layerOf.get(id) ?? 0;
    const list = byLayer.get(l) ?? [];
    list.push(id);
    byLayer.set(l, list);
  }

  // Single-pass barycenter sort to keep connected nodes visually close
  const sortedLayers = Array.from(byLayer.keys()).sort((a, b) => a - b);
  const indexInLayer = new Map<string, number>();
  for (const l of sortedLayers) {
    const list = byLayer.get(l)!;
    list.sort((a, b) => {
      const score = (nodeId: string) => {
        const neighbors = [...(incoming.get(nodeId) ?? []), ...(outgoing.get(nodeId) ?? [])];
        const coords = neighbors
          .map((n) => indexInLayer.get(n))
          .filter((v): v is number => v !== undefined);
        if (coords.length === 0) return Number.MAX_SAFE_INTEGER;
        return coords.reduce((s, v) => s + v, 0) / coords.length;
      };
      const diff = score(a) - score(b);
      return diff !== 0 ? diff : a.localeCompare(b);
    });
    list.forEach((id, idx) => indexInLayer.set(id, idx));
  }

  const positions = new Map<string, { x: number; y: number; layer: number }>();
  let cursorX = 0;
  const colGap = nodeWidth + 70;
  const rowGap = nodeHeight + 36;
  const layerGap = 110;

  for (const l of sortedLayers) {
    const list = byLayer.get(l)!;
    const numCols = Math.max(1, Math.ceil(list.length / maxRowsPerCol));
    list.forEach((id, idx) => {
      const col = Math.floor(idx / maxRowsPerCol);
      const row = idx % maxRowsPerCol;
      positions.set(id, {
        x: cursorX + col * colGap,
        y: row * rowGap,
        layer: l,
      });
    });
    cursorX += numCols * colGap + layerGap;
  }

  return positions;
}

export interface ProgressiveGraphView {
  groups: PackageGroupSummary[];
  visibleModules: Array<EnrichedArchNode & { groupId: string }>;
  collapsedGroups: PackageGroupSummary[];
  edges: Array<{
    id: string;
    source: string;
    target: string;
    kind: ArchDependencyEdge['kind'];
    label?: string;
  }>;
  moduleToGroup: Map<string, string>;
}

/**
 * Builds a progressive 3-level view of the repository graph:
 * - Level 1 (System Overview): Collapsed package groups with real aggregated edges.
 * - Level 2 (Package Exploration): Expanded groups reveal internal modules in compact clusters.
 * - Level 3 (Module Exploration): Individual module inspection via SelectedModulePanel.
 */
export function buildProgressiveGraphView(
  graph: ArchitectureGraph,
  expandedGroups: Set<string>,
  isolateNodeIds?: Set<string> | null
): ProgressiveGraphView {
  const activeNodes = isolateNodeIds
    ? graph.nodes.filter((n) => isolateNodeIds.has(n.id))
    : graph.nodes;

  const moduleToGroup = new Map<string, string>();
  const groupModules = new Map<string, EnrichedArchNode[]>();

  for (const node of activeNodes) {
    const grp = derivePackageGroup(node.filePath);
    moduleToGroup.set(node.id, grp);
    const list = groupModules.get(grp) ?? [];
    list.push(node);
    groupModules.set(grp, list);
  }

  const groupIds = Array.from(groupModules.keys()).sort();

  // Compute real inter-group edges
  const interGroupCounts = new Map<string, { source: string; target: string; count: number; kind: ArchDependencyEdge['kind'] }>();
  for (const e of graph.edges) {
    const sg = moduleToGroup.get(e.source);
    const tg = moduleToGroup.get(e.target);
    if (!sg || !tg || sg === tg) continue;
    const key = `${sg}->${tg}`;
    const existing = interGroupCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      interGroupCounts.set(key, { source: sg, target: tg, count: 1, kind: e.kind });
    }
  }

  const groupPositions = assignLayeredGridPositions(
    groupIds,
    Array.from(interGroupCounts.values()),
    260,
    126,
    5
  );

  const inboundGroups = new Map<string, number>();
  const outboundGroups = new Map<string, number>();
  for (const edge of interGroupCounts.values()) {
    outboundGroups.set(edge.source, (outboundGroups.get(edge.source) ?? 0) + 1);
    inboundGroups.set(edge.target, (inboundGroups.get(edge.target) ?? 0) + 1);
  }

  const groups: PackageGroupSummary[] = groupIds.map((gid) => {
    const mods = groupModules.get(gid) ?? [];
    const langCounts = new Map<string, number>();
    let symbolCount = 0;
    let totalLinesOfCode = 0;
    for (const m of mods) {
      symbolCount += m.symbols.length;
      totalLinesOfCode += m.linesOfCode;
      langCounts.set(m.language, (langCounts.get(m.language) ?? 0) + 1);
    }
    const primaryLanguage =
      Array.from(langCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Unknown';
    const pos = groupPositions.get(gid) ?? { x: 0, y: 0, layer: 0 };

    return {
      id: gid,
      label: gid,
      moduleIds: mods.map((m) => m.id),
      moduleCount: mods.length,
      symbolCount,
      totalLinesOfCode,
      primaryLanguage,
      layer: pos.layer,
      inboundGroupCount: inboundGroups.get(gid) ?? 0,
      outboundGroupCount: outboundGroups.get(gid) ?? 0,
      position: { x: pos.x, y: pos.y },
    };
  });

  const collapsedGroups: PackageGroupSummary[] = [];
  const visibleModules: Array<EnrichedArchNode & { groupId: string }> = [];

  for (const grp of groups) {
    if (!expandedGroups.has(grp.id)) {
      collapsedGroups.push(grp);
      continue;
    }

    const mods = groupModules.get(grp.id) ?? [];
    const modIds = mods.map((m) => m.id);
    const modIdSet = new Set(modIds);
    const internalEdges = graph.edges.filter(
      (e) => modIdSet.has(e.source) && modIdSet.has(e.target)
    );
    const localPos = assignLayeredGridPositions(modIds, internalEdges, 244, 118, 4);

    for (const mod of mods) {
      const offset = localPos.get(mod.id) ?? { x: 0, y: 0, layer: mod.layer };
      visibleModules.push({
        ...mod,
        groupId: grp.id,
        position: {
          x: grp.position.x + offset.x * 0.92,
          y: grp.position.y + offset.y * 0.95,
        },
      });
    }
  }

  // Build visible edges between collapsed group nodes and/or expanded module nodes
  const visibleModuleSet = new Set(visibleModules.map((m) => m.id));
  const collapsedGroupSet = new Set(collapsedGroups.map((g) => `group:${g.id}`));

  const edgeMap = new Map<
    string,
    { id: string; source: string; target: string; kind: ArchDependencyEdge['kind']; label?: string; count: number }
  >();

  for (const e of graph.edges) {
    const srcGroup = moduleToGroup.get(e.source);
    const tgtGroup = moduleToGroup.get(e.target);
    if (!srcGroup || !tgtGroup) continue;

    const srcId = visibleModuleSet.has(e.source) ? e.source : `group:${srcGroup}`;
    const tgtId = visibleModuleSet.has(e.target) ? e.target : `group:${tgtGroup}`;
    if (srcId === tgtId) continue;

    const srcVisible = visibleModuleSet.has(srcId) || collapsedGroupSet.has(srcId);
    const tgtVisible = visibleModuleSet.has(tgtId) || collapsedGroupSet.has(tgtId);
    if (!srcVisible || !tgtVisible) continue;

    const aggKey = `${srcId}->${tgtId}`;
    const existing = edgeMap.get(aggKey);
    if (existing) {
      existing.count += 1;
      existing.label = `${existing.count} deps`;
    } else {
      edgeMap.set(aggKey, {
        id: `e:${aggKey}`,
        source: srcId,
        target: tgtId,
        kind: e.kind,
        label: e.label,
        count: 1,
      });
    }
  }

  return {
    groups,
    visibleModules,
    collapsedGroups,
    edges: Array.from(edgeMap.values()).map(({ count: _c, ...rest }) => rest),
    moduleToGroup,
  };
}
