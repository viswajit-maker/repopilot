import { BookOpen, FolderGit2, GitPullRequest, Network, Search } from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog } from '@/src/components/ui/dialog';
import { useApp } from '@/src/context/AppContext';
import { getContributions, getRepositoryGraph } from '@/src/services/repoService';

interface SearchResultItem {
  id: string;
  group: 'Repositories' | 'Architecture Modules' | 'Contribution Opportunities' | 'Pages';
  title: string;
  subtitle: string;
  action: () => void;
}

export function GlobalSearchModal() {
  const { searchOpen, setSearchOpen, repositories, setActiveRepoId } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = React.useState('');

  React.useEffect(() => {
    if (!searchOpen) setQuery('');
  }, [searchOpen]);

  const results = React.useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];

    for (const repo of repositories) {
      items.push({
        id: `r-${repo.id}`,
        group: 'Repositories',
        title: repo.name,
        subtitle: `${repo.primaryLanguage} · ${repo.localPath}`,
        action: () => {
          setActiveRepoId(repo.id);
          navigate('/architecture');
        },
      });

      const graph = getRepositoryGraph(repo.id);
      if (graph) {
        for (const node of graph.nodes) {
          items.push({
            id: `m-${repo.id}-${node.id}`,
            group: 'Architecture Modules',
            title: node.label,
            subtitle: `${repo.name} · ${node.filePath}`,
            action: () => {
              setActiveRepoId(repo.id);
              navigate(`/architecture?node=${encodeURIComponent(node.id)}`);
            },
          });
        }
      }
    }

    for (const contrib of getContributions()) {
      items.push({
        id: `c-${contrib.id}`,
        group: 'Contribution Opportunities',
        title: contrib.title,
        subtitle: `${contrib.difficulty} · ${contrib.verifiedFacts.relatedFiles[0] ?? ''}`,
        action: () => {
          setActiveRepoId(contrib.repositoryId);
          navigate('/contributions');
        },
      });
    }

    const pages = [
      { label: 'Overview', path: '/', desc: 'Workspace metrics and runtime summary' },
      { label: 'Repositories', path: '/repositories', desc: 'Manage local Git repositories' },
      { label: 'Architecture Explorer', path: '/architecture', desc: 'Interactive dependency graph' },
      { label: 'AI Assistant', path: '/assistant', desc: 'Repository-aware Q&A with citations' },
      { label: 'Contribution Explorer', path: '/contributions', desc: 'Starter tasks and issue mapping' },
      { label: 'Documentation Studio', path: '/docs', desc: 'Markdown previews and export' },
      { label: 'Settings', path: '/settings', desc: 'Backend URL, Ollama models, privacy, theme' },
    ];
    for (const p of pages) {
      items.push({
        id: `p-${p.path}`,
        group: 'Pages',
        title: p.label,
        subtitle: p.desc,
        action: () => navigate(p.path),
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [query, repositories, navigate, setActiveRepoId]);

  const iconForGroup = (group: SearchResultItem['group']) => {
    switch (group) {
      case 'Repositories':
        return <FolderGit2 className="h-4 w-4 text-accent" />;
      case 'Architecture Modules':
        return <Network className="h-4 w-4 text-violet" />;
      case 'Contribution Opportunities':
        return <GitPullRequest className="h-4 w-4 text-ok" />;
      default:
        return <BookOpen className="h-4 w-4 text-ink-muted" />;
    }
  };

  return (
    <Dialog
      open={searchOpen}
      onClose={() => setSearchOpen(false)}
      title="Global Search"
      description="Jump to repositories, architecture modules, contribution tasks, or pages."
      maxWidthClass="max-w-xl"
    >
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search files, modules, repositories, tasks…"
          className="h-10 w-full rounded-md border border-line bg-surface-elevated pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        />
      </div>

      <div className="mt-4 max-h-80 space-y-1 overflow-y-auto">
        {results.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-muted">
            No matching results for “{query}”.
          </p>
        ) : (
          results.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                item.action();
                setSearchOpen(false);
              }}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-surface-hover cursor-pointer"
            >
              <span className="shrink-0">{iconForGroup(item.group)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">
                  {item.title}
                </span>
                <span className="block truncate text-xs text-ink-muted">
                  {item.group} · {item.subtitle}
                </span>
              </span>
            </button>
          ))
        )}
      </div>
    </Dialog>
  );
}
