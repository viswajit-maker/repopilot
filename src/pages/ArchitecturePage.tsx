import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useViewport,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertCircle,
  ChevronsDownUp,
  ChevronsUpDown,
  Loader2,
  Map as MapIcon,
  Maximize2,
  Network,
  RotateCcw,
  Search,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  DependencyEdge,
  type DependencyEdgeData,
} from '@/src/components/architecture/DependencyEdge';
import { ModuleNode, type ModuleNodeData } from '@/src/components/architecture/ModuleNode';
import {
  PackageGroupNode,
  type PackageGroupNodeData,
} from '@/src/components/architecture/PackageGroupNode';
import { SelectedModulePanel } from '@/src/components/architecture/SelectedModulePanel';
import { Button } from '@/src/components/ui/button';
import { EmptyState } from '@/src/components/ui/feedback';
import { Input, Select } from '@/src/components/ui/input';
import { useApp } from '@/src/context/AppContext';
import { cn } from '@/src/lib/utils';
import { useRepositoryGraphQuery } from '@/src/hooks/useRepoPilotQueries';
import {
  buildProgressiveGraphView,
  derivePackageGroup,
} from '@/src/services/architectureLayout';
import {
  getMatchingNodeIds,
  getNodeNeighborhood,
  hasActiveFilters,
} from '@/src/services/architectureService';
import type { ArchNodeKind } from '@/src/types';
import type { ArchEdgeKind, ArchitectureFilterState } from '@/src/types/architecture';

const nodeTypes = {
  moduleNode: ModuleNode,
  groupNode: PackageGroupNode,
};

const edgeTypes = {
  dependencyEdge: DependencyEdge,
};

const NODE_KIND_FILTERS: Array<{ key: 'all' | ArchNodeKind; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'entry', label: 'Entry points' },
  { key: 'package', label: 'Packages' },
  { key: 'module', label: 'Modules' },
  { key: 'service', label: 'Services' },
  { key: 'external', label: 'External' },
];

const INITIAL_FILTERS: ArchitectureFilterState = {
  query: '',
  nodeKind: 'all',
  edgeKind: 'all',
  entryOnly: false,
  layer: 'all',
};

function ArchitectureCanvas() {
  const { activeRepo, settings, runtime, setAddRepoModalOpen } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { fitView, zoomIn, zoomOut, setCenter } = useReactFlow();
  const { zoom } = useViewport();

  const [filters, setFilters] = React.useState<ArchitectureFilterState>(INITIAL_FILTERS);
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>(
    searchParams.get('node')
  );
  const [isolateMode, setIsolateMode] = React.useState(false);
  const [showEdgeLabels, setShowEdgeLabels] = React.useState(false);
  const [showMiniMap, setShowMiniMap] = React.useState(true);
  const [layoutVersion, setLayoutVersion] = React.useState(0);
  const [expandedGroups, setExpandedGroups] = React.useState<Set<string>>(new Set());

  const graphQuery = useRepositoryGraphQuery({
    backendApiUrl: settings.backendApiUrl,
    backendConnected: runtime.backend === 'connected',
    demoMode: settings.useSampleDataWhenOffline,
    repository: activeRepo,
  });
  const graph = graphQuery.data ?? null;

  const [nodes, setNodes, onNodesChange] = useNodesState<
    Node<ModuleNodeData | PackageGroupNodeData>
  >([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<DependencyEdgeData>>([]);
  const positionsRef = React.useRef<Map<string, { x: number; y: number }>>(new Map());

  const handleNodesChange = React.useCallback<typeof onNodesChange>(
    (changes) => {
      for (const change of changes) {
        if (change.type === 'position' && change.position) {
          positionsRef.current.set(change.id, change.position);
        }
      }
      onNodesChange(changes);
    },
    [onNodesChange]
  );

  const matchedIds = React.useMemo(() => {
    if (!graph) return new Set<string>();
    return getMatchingNodeIds(graph, filters);
  }, [graph, filters]);

  const neighborhood = React.useMemo(() => {
    if (!graph || !selectedNodeId) return null;
    return getNodeNeighborhood(graph, selectedNodeId);
  }, [graph, selectedNodeId]);

  const filtersActive = hasActiveFilters(filters);

  // Default to Level 1 System Overview for large repos (>20 modules), or expanded for small repos
  React.useEffect(() => {
    if (!graph) {
      setExpandedGroups(new Set());
      return;
    }
    const paramNode = searchParams.get('node');
    if (graph.nodes.length <= 20) {
      setExpandedGroups(new Set(graph.nodes.map((n) => derivePackageGroup(n.filePath))));
    } else if (paramNode) {
      const target = graph.nodes.find((n) => n.id === paramNode);
      setExpandedGroups(target ? new Set([derivePackageGroup(target.filePath)]) : new Set());
    } else {
      setExpandedGroups(new Set());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph?.repositoryId]);

  const progressiveView = React.useMemo(() => {
    if (!graph) return null;
    let isolateIds: Set<string> | null = null;
    if (isolateMode && selectedNodeId) {
      isolateIds = new Set<string>([selectedNodeId]);
      for (const e of graph.edges) {
        if (e.source === selectedNodeId) isolateIds.add(e.target);
        if (e.target === selectedNodeId) isolateIds.add(e.source);
      }
    }
    return buildProgressiveGraphView(graph, expandedGroups, isolateIds);
  }, [graph, expandedGroups, isolateMode, selectedNodeId]);

  // Build React Flow nodes & edges whenever graph data, filters, selection, or layout resets
  React.useEffect(() => {
    if (!graph || !progressiveView) {
      setNodes([]);
      setEdges([]);
      return;
    }

    const neighborIds = new Set<string>();
    if (selectedNodeId) {
      neighborIds.add(selectedNodeId);
      for (const e of graph.edges) {
        if (e.source === selectedNodeId) neighborIds.add(e.target);
        if (e.target === selectedNodeId) neighborIds.add(e.source);
      }
    }

    const groupFlowNodes: Node<PackageGroupNodeData>[] = progressiveView.collapsedGroups.map(
      (grp) => {
        const nodeId = `group:${grp.id}`;
        const preservedPos = layoutVersion === 0 ? positionsRef.current.get(nodeId) : undefined;
        const hasMatchedChild = grp.moduleIds.some((mid) => matchedIds.has(mid));
        return {
          id: nodeId,
          type: 'groupNode',
          position: preservedPos ?? grp.position,
          data: {
            groupId: grp.id,
            label: grp.label,
            moduleCount: grp.moduleCount,
            symbolCount: grp.symbolCount,
            totalLinesOfCode: grp.totalLinesOfCode,
            primaryLanguage: grp.primaryLanguage,
            inboundGroupCount: grp.inboundGroupCount,
            outboundGroupCount: grp.outboundGroupCount,
            isDimmed: filtersActive && !hasMatchedChild,
            isHighlighted: filtersActive && hasMatchedChild,
          },
        };
      }
    );

    const moduleFlowNodes: Node<ModuleNodeData>[] = progressiveView.visibleModules.map((n) => {
      const preservedPos = layoutVersion === 0 ? positionsRef.current.get(n.id) : undefined;
      const isMatch = matchedIds.has(n.id);
      const isSelected = n.id === selectedNodeId;
      const isNeighbor = Boolean(selectedNodeId) && !isSelected && neighborIds.has(n.id);

      return {
        id: n.id,
        type: 'moduleNode',
        position: preservedPos ?? n.position,
        selected: isSelected,
        data: {
          ...n,
          isDimmed:
            (filtersActive && !isMatch && !isSelected) ||
            (Boolean(selectedNodeId) && !isolateMode && !isSelected && !isNeighbor),
          isHighlighted: filtersActive && isMatch && !isSelected,
          isNeighbor,
        },
      };
    });

    const flowNodes: Node<ModuleNodeData | PackageGroupNodeData>[] = [
      ...groupFlowNodes,
      ...moduleFlowNodes,
    ];

    const flowEdges: Edge<DependencyEdgeData>[] = progressiveView.edges
      .filter((e) => filters.edgeKind === 'all' || e.kind === filters.edgeKind)
      .map((e) => {
        const isConnected =
          Boolean(selectedNodeId) &&
          (e.source === selectedNodeId || e.target === selectedNodeId);
        const isEdgeFilteredOut =
          filtersActive &&
          !e.source.startsWith('group:') &&
          !e.target.startsWith('group:') &&
          !matchedIds.has(e.source) &&
          !matchedIds.has(e.target);
        const isDimmed = isEdgeFilteredOut || (Boolean(selectedNodeId) && !isConnected);

        return {
          id: e.id,
          source: e.source,
          target: e.target,
          type: 'dependencyEdge',
          data: {
            kind: e.kind,
            label: e.label,
            isConnected,
            isDimmed,
            showAllLabels: showEdgeLabels,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: isConnected
              ? 'var(--rp-accent)'
              : e.kind === 'external'
              ? 'var(--rp-warn)'
              : e.kind === 'type'
              ? 'var(--rp-violet)'
              : e.kind === 'runtime'
              ? 'var(--rp-ok)'
              : e.kind === 'entry'
              ? 'var(--rp-accent)'
              : 'var(--rp-line-strong)',
            width: 15,
            height: 15,
          },
        };
      });

    setNodes(flowNodes);
    setEdges(flowEdges);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    graph,
    progressiveView,
    matchedIds,
    filters.edgeKind,
    filtersActive,
    selectedNodeId,
    isolateMode,
    showEdgeLabels,
    layoutVersion,
    setNodes,
    setEdges,
  ]);

  // Clear cached dragged positions on repository change and refit view
  React.useEffect(() => {
    positionsRef.current.clear();
    const paramNode = searchParams.get('node');
    if (paramNode && graph?.nodes.some((n) => n.id === paramNode)) {
      setSelectedNodeId(paramNode);
    } else if (!graph?.nodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(null);
      setIsolateMode(false);
    }
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.16, duration: 200 });
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRepo?.id]);

  // Reset layout positions cleanly
  const handleResetLayout = () => {
    positionsRef.current.clear();
    setLayoutVersion((v) => v + 1);
    window.setTimeout(() => {
      setLayoutVersion(0);
      void fitView({ padding: 0.16, duration: 220 });
    }, 40);
  };

  const handleSelectNode = (nodeId: string | null, centerOnNode = false) => {
    if (nodeId && nodeId.startsWith('group:')) {
      const groupId = nodeId.slice('group:'.length);
      setExpandedGroups((prev) => {
        const next = new Set(prev);
        next.add(groupId);
        return next;
      });
      window.setTimeout(() => void fitView({ padding: 0.16, duration: 220 }), 60);
      return;
    }

    setSelectedNodeId(nodeId);
    if (!nodeId) {
      setIsolateMode(false);
      setSearchParams({}, { replace: true });
      return;
    }

    if (graph) {
      const target = graph.nodes.find((n) => n.id === nodeId);
      if (target) {
        const grp = derivePackageGroup(target.filePath);
        setExpandedGroups((prev) => {
          if (prev.has(grp)) return prev;
          const next = new Set(prev);
          next.add(grp);
          return next;
        });
      }
    }

    setSearchParams({ node: nodeId }, { replace: true });

    if (centerOnNode && progressiveView) {
      const target = progressiveView.visibleModules.find((n) => n.id === nodeId);
      if (target) {
        void setCenter(target.position.x + 122, target.position.y + 58, {
          zoom: Math.max(zoom, 0.9),
          duration: 240,
        });
      }
    }
  };

  const resetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setIsolateMode(false);
  };

  if (!activeRepo) {
    return (
      <div className="p-6 lg:p-8">
        <EmptyState
          icon={<Network className="h-5 w-5" />}
          title="No active repository selected"
          description="Select or register a repository to explore its layered module and dependency graph."
          action={<Button onClick={() => setAddRepoModalOpen(true)}>Add repository</Button>}
        />
      </div>
    );
  }

  if (graphQuery.isPending) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading architecture graph and extracted symbols…
      </div>
    );
  }

  if (graphQuery.error) {
    return (
      <div className="p-6 lg:p-8">
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-err" />}
          title={`Failed to load architecture graph for ${activeRepo.name}`}
          description={graphQuery.error.message}
          action={
            <Button variant="secondary" onClick={() => void graphQuery.refetch()}>
              <RotateCcw className="h-4 w-4" />
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  if (!graph) {
    return (
      <div className="p-6 lg:p-8">
        <EmptyState
          icon={<Network className="h-5 w-5" />}
          title={`No architecture graph for ${activeRepo.name}`}
          description="Architecture graphs are generated after a connected RepoPilot backend parses AST imports and exports. Index this repository from Repositories to inspect its graph."
          action={
            <Button variant="secondary" onClick={() => navigate('/repositories')}>
              Back to Repositories
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header & Controls Bar */}
      <div className="space-y-3 border-b border-line bg-surface px-5 py-3.5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="text-lg font-semibold tracking-tight text-ink">
                Architecture Explorer
              </h1>
              <span className="text-xs text-ink-muted tabular-nums">
                <span className="font-mono text-ink-secondary">{graph.repositoryName}</span>
                {graph.commitHash && (
                  <>
                    {' · '}
                    <span className="font-mono">{graph.commitHash}</span>
                  </>
                )}
                {' · '}
                {graph.nodes.length} modules · {graph.edges.length} edges ·{' '}
                {graph.origin === 'backend' ? 'Live AST graph' : 'Sample preview (demo)'}
              </span>
            </div>
          </div>

          {/* Search + viewport controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <Input
                value={filters.query}
                onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
                placeholder="Search modules, paths, symbols…"
                className="h-8 pl-8 pr-7 text-xs"
              />
              {filters.query && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, query: '' }))}
                  aria-label="Clear search"
                  className="absolute right-2 top-2 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 rounded-md border border-line bg-surface-elevated p-0.5">
              <Button
                variant="ghost"
                size="icon-sm"
                className="h-7 w-7"
                onClick={() => void zoomOut({ duration: 150 })}
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="w-11 text-center font-mono text-[11px] text-ink-secondary tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                className="h-7 w-7"
                onClick={() => void zoomIn({ duration: 150 })}
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
            </div>

            <Button
              variant="secondary"
              size="sm"
              className="h-8"
              onClick={() => void fitView({ padding: 0.16, duration: 200 })}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Fit view
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="h-8"
              onClick={handleResetLayout}
              title="Restore default layered layout"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        </div>

        {/* Second compact toolbar row: Node kind tabs + Layer / Edge dropdowns + toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <div
              className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-md border border-line bg-surface-elevated p-0.5"
              role="group"
              aria-label="Filter node type"
            >
              {NODE_KIND_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, nodeKind: f.key }))}
                  className={cn(
                    'rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                    filters.nodeKind === f.key
                      ? 'bg-accent-subtle text-accent'
                      : 'text-ink-muted hover:text-ink'
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <Select
              aria-label="Filter by architecture layer"
              value={filters.layer === 'all' ? 'all' : String(filters.layer)}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  layer: e.target.value === 'all' ? 'all' : Number(e.target.value),
                }))
              }
              className="h-8 w-auto min-w-[136px] text-xs"
            >
              <option value="all">All layers ({graph.layers.length})</option>
              {graph.layers.map((layer) => (
                <option key={layer.index} value={layer.index}>
                  L{layer.index + 1}: {layer.label}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by edge type"
              value={filters.edgeKind}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  edgeKind: e.target.value as 'all' | ArchEdgeKind,
                }))
              }
              className="h-8 w-auto min-w-[130px] text-xs"
            >
              <option value="all">All edge types</option>
              <option value="entry">Entry calls</option>
              <option value="runtime">Runtime deps</option>
              <option value="internal">Internal imports</option>
              <option value="type">Type-only imports</option>
              <option value="external">External packages</option>
            </Select>

            {filtersActive && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-accent hover:underline whitespace-nowrap cursor-pointer px-1"
              >
                Clear filters ({matchedIds.size} match{matchedIds.size === 1 ? '' : 'es'})
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setExpandedGroups(new Set());
                setSelectedNodeId(null);
                window.setTimeout(() => void fitView({ padding: 0.16, duration: 220 }), 60);
              }}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                expandedGroups.size === 0
                  ? 'border-accent/40 bg-accent-subtle text-accent'
                  : 'border-line bg-surface-elevated text-ink-muted hover:text-ink'
              )}
              title="Collapse all packages to System Overview (Level 1)"
            >
              <ChevronsDownUp className="h-3.5 w-3.5" />
              System overview
            </button>
            <button
              type="button"
              onClick={() => {
                if (!graph) return;
                setExpandedGroups(
                  new Set(graph.nodes.map((n) => derivePackageGroup(n.filePath)))
                );
                window.setTimeout(() => void fitView({ padding: 0.16, duration: 220 }), 60);
              }}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                expandedGroups.size > 0
                  ? 'border-accent/40 bg-accent-subtle text-accent'
                  : 'border-line bg-surface-elevated text-ink-muted hover:text-ink'
              )}
              title="Expand all package groups (Level 2)"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" />
              Expand all
            </button>
            <button
              type="button"
              onClick={() => setShowEdgeLabels((prev) => !prev)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                showEdgeLabels
                  ? 'border-accent/40 bg-accent-subtle text-accent'
                  : 'border-line bg-surface-elevated text-ink-muted hover:text-ink'
              )}
            >
              <Tag className="h-3.5 w-3.5" />
              Edge labels
            </button>
            <button
              type="button"
              onClick={() => setShowMiniMap((prev) => !prev)}
              className={cn(
                'hidden sm:inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                showMiniMap
                  ? 'border-accent/40 bg-accent-subtle text-accent'
                  : 'border-line bg-surface-elevated text-ink-muted hover:text-ink'
              )}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Minimap
            </button>
          </div>
        </div>
      </div>

      {/* Main Canvas + Selected Module Panel */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="repopilot-flow relative min-h-[420px] flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={handleNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodeClick={(_, node) => handleSelectNode(node.id)}
            onPaneClick={() => handleSelectNode(null)}
            fitView
            fitViewOptions={{ padding: 0.16 }}
            minZoom={0.25}
            maxZoom={1.75}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1}
              color="var(--rp-line-strong)"
            />
            <Controls showInteractive={false} />
            {showMiniMap && (
              <MiniMap
                nodeColor={(n) => {
                  const data = n.data as ModuleNodeData | PackageGroupNodeData;
                  if ('groupId' in data && !('filePath' in data)) return 'var(--rp-accent)';
                  const kind = (data as ModuleNodeData).kind;
                  if (kind === 'entry') return 'var(--rp-accent)';
                  if (kind === 'package') return 'var(--rp-violet)';
                  if (kind === 'external') return 'var(--rp-warn)';
                  if (kind === 'service') return 'var(--rp-ok)';
                  return 'var(--rp-ink-muted)';
                }}
                maskColor="rgba(11, 15, 23, 0.52)"
              />
            )}
          </ReactFlow>

          {/* Compact Legend Overlay */}
          <div className="pointer-events-none absolute bottom-4 left-14 hidden rounded-md border border-line bg-surface/95 px-3 py-2 text-[11px] text-ink-muted md:flex md:items-center md:gap-4">
            <LegendLine label="Entry" className="border-t-2 border-accent" />
            <LegendLine label="Runtime" className="border-t-2 border-ok" />
            <LegendLine label="Internal" className="border-t-2 border-line-strong" />
            <LegendLine label="Type-only" className="border-t-2 border-dotted border-violet" />
            <LegendLine label="External" className="border-t-2 border-dashed border-warn" />
          </div>

          {/* Non-blocking zero-match notice */}
          {filtersActive && matchedIds.size === 0 && (
            <div className="absolute left-1/2 top-5 z-10 -translate-x-1/2 rounded-lg border border-line-strong bg-surface px-4 py-2.5 text-xs text-ink-secondary">
              <span>No modules match the active filters.</span>
              <button
                type="button"
                onClick={resetFilters}
                className="ml-2.5 font-medium text-accent hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          )}

          {/* Subtle selection hint when nothing is selected */}
          {!selectedNodeId && (
            <div className="pointer-events-none absolute right-4 top-4 hidden rounded-md border border-line bg-surface/90 px-3 py-1.5 text-xs text-ink-muted lg:block">
              Click any module node to inspect symbols and edges
            </div>
          )}
        </div>

        {/* Selected module inspector panel */}
        {neighborhood && (
          <div className="absolute inset-y-0 right-0 z-20 flex w-full sm:static sm:w-auto">
            <SelectedModulePanel
              neighborhood={neighborhood}
              isolateMode={isolateMode}
              onToggleIsolate={() => setIsolateMode((prev) => !prev)}
              onSelectNode={(id) => handleSelectNode(id, true)}
              onAskAssistant={(filePath) =>
                navigate(
                  `/assistant?q=${encodeURIComponent(
                    `Explain the responsibilities, exports, and dependencies of ${filePath}`
                  )}`
                )
              }
              onClose={() => handleSelectNode(null)}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function LegendLine({ label, className }: { label: string; className: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={cn('inline-block w-4', className)} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function ArchitecturePage() {
  return (
    <ReactFlowProvider>
      <ArchitectureCanvas />
    </ReactFlowProvider>
  );
}
