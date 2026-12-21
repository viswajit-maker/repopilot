import type { ArchNodeKind, DataOrigin } from '@/src/types';

export type ArchEdgeKind = 'entry' | 'internal' | 'runtime' | 'type' | 'external';

export type ArchSymbolKind = 'function' | 'class' | 'interface' | 'const' | 'type';

export interface ArchSymbol {
  name: string;
  kind: ArchSymbolKind;
  signature: string;
  line: number;
}

export interface ArchLayerMeta {
  index: number;
  label: string;
  description: string;
}

export interface ArchModuleNode {
  id: string;
  label: string;
  filePath: string;
  kind: ArchNodeKind;
  language: string;
  layer: number;
  linesOfCode: number;
  description: string;
  responsibility: string;
  notes?: string;
  exports: string[];
  symbols: ArchSymbol[];
  imports: string[];
  isEntryPoint?: boolean;
  isPublicApi?: boolean;
  position: { x: number; y: number };
}

export interface ArchDependencyEdge {
  id: string;
  source: string;
  target: string;
  kind: ArchEdgeKind;
  label?: string;
  importedSymbols?: string[];
  description?: string;
}

export interface ArchitectureGraphData {
  repositoryId: string;
  repositoryName: string;
  origin: DataOrigin;
  commitHash: string | null;
  lastAnalyzedAt: string;
  layers: ArchLayerMeta[];
  nodes: ArchModuleNode[];
  edges: ArchDependencyEdge[];
}

export interface EnrichedArchNode extends ArchModuleNode {
  dependentsCount: number;
  dependenciesCount: number;
  upstreamIds: string[];
  downstreamIds: string[];
}

export interface ArchitectureGraph {
  repositoryId: string;
  repositoryName: string;
  origin: DataOrigin;
  commitHash: string | null;
  lastAnalyzedAt: string;
  layers: ArchLayerMeta[];
  nodes: EnrichedArchNode[];
  edges: ArchDependencyEdge[];
}

export interface ArchitectureFilterState {
  query: string;
  nodeKind: 'all' | ArchNodeKind;
  edgeKind: 'all' | ArchEdgeKind;
  entryOnly: boolean;
  layer: 'all' | number;
}

export interface NodeNeighborhood {
  node: EnrichedArchNode;
  upstreamNodes: EnrichedArchNode[];
  downstreamNodes: EnrichedArchNode[];
  incomingEdges: ArchDependencyEdge[];
  outgoingEdges: ArchDependencyEdge[];
}
