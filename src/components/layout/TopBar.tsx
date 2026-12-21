import { ChevronDown, FolderGit2, Menu, RefreshCw, Search, Settings, Sun, Moon } from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/src/context/AppContext';
import { cn } from '@/src/lib/utils';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const {
    repositories,
    activeRepo,
    setActiveRepoId,
    runtime,
    refreshRuntime,
    settings,
    updateSettings,
    setSearchOpen,
  } = useApp();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const toggleTheme = () => {
    updateSettings({
      ...settings,
      theme: settings.theme === 'dark' ? 'light' : 'dark',
    });
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line text-ink-secondary hover:bg-surface-hover hover:text-ink lg:hidden cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        {/* Repository selector */}
        <div className="relative flex min-w-0 items-center">
          <FolderGit2 className="pointer-events-none absolute left-2.5 h-4 w-4 text-ink-muted" />
          <select
            aria-label="Active repository"
            value={activeRepo?.id ?? ''}
            onChange={(e) => setActiveRepoId(e.target.value || null)}
            className="h-9 max-w-[180px] sm:max-w-[230px] appearance-none truncate rounded-md border border-line bg-surface-elevated pl-8 pr-8 text-sm font-medium text-ink transition-colors hover:border-line-strong focus:border-accent focus:outline-none cursor-pointer"
          >
            {repositories.length === 0 ? (
              <option value="">No repositories</option>
            ) : (
              repositories.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.name}
                </option>
              ))
            )}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted" />
        </div>

        {/* Global search trigger */}
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="hidden h-9 w-52 items-center justify-between gap-2 rounded-md border border-line bg-surface-elevated px-3 text-xs text-ink-muted transition-colors hover:border-line-strong hover:text-ink-secondary md:flex xl:w-64 cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span>Search workspace…</span>
          </span>
          <kbd className="font-mono text-[10px] text-ink-muted">⌘K</kbd>
        </button>
      </div>

      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search workspace"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line text-ink-secondary hover:bg-surface-hover hover:text-ink md:hidden cursor-pointer"
        >
          <Search className="h-4 w-4" />
        </button>

        {/* Backend connection indicator (real probe result) */}
        <button
          type="button"
          onClick={() => navigate('/settings')}
          title={runtime.backendMessage}
          className="hidden items-center gap-2 text-xs text-ink-secondary transition-colors hover:text-ink lg:flex whitespace-nowrap cursor-pointer"
        >
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              runtime.backend === 'connected'
                ? 'bg-ok'
                : runtime.backend === 'checking'
                ? 'bg-warn'
                : 'bg-ink-muted/60'
            )}
          />
          <span>
            Backend:{' '}
            <strong className="font-medium text-ink">
              {runtime.backend === 'connected'
                ? 'Connected'
                : runtime.backend === 'checking'
                ? 'Checking'
                : 'Offline'}
            </strong>
          </span>
        </button>

        <span className="hidden h-4 w-px bg-line lg:block" aria-hidden="true" />

        {/* Ollama model status */}
        <button
          type="button"
          onClick={() => navigate('/settings')}
          title={runtime.ollamaMessage}
          className="hidden items-center gap-2 text-xs text-ink-secondary transition-colors hover:text-ink xl:flex whitespace-nowrap cursor-pointer"
        >
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              runtime.ollama === 'connected'
                ? 'bg-ok'
                : runtime.ollama === 'checking'
                ? 'bg-warn'
                : 'bg-ink-muted/60'
            )}
          />
          <span className="font-mono text-[11px]">{settings.chatModel}</span>
        </button>

        {/* User / settings dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Workspace menu"
            aria-expanded={menuOpen}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line bg-surface-elevated px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
          >
            <span className="flex h-5 w-5 items-center justify-center rounded bg-violet-subtle font-mono text-[10px] font-semibold text-violet">
              LP
            </span>
            <span className="hidden sm:inline whitespace-nowrap">Local Profile</span>
            <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Workspace actions"
              className="absolute right-0 mt-1.5 w-60 rounded-lg border border-line-strong bg-surface p-1.5 z-40"
            >
              <div className="border-b border-line px-3 py-2">
                <p className="text-xs font-medium text-ink">Local Developer Workspace</p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Backend: {runtime.backend === 'connected' ? 'Connected' : 'Preview mode'}
                  {' · '}
                  Ollama: {runtime.ollama === 'connected' ? 'Online' : 'Offline'}
                </p>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void refreshRuntime();
                  setMenuOpen(false);
                }}
                className="mt-1 flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs text-ink-secondary hover:bg-surface-hover hover:text-ink cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Recheck runtime status</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  toggleTheme();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs text-ink-secondary hover:bg-surface-hover hover:text-ink cursor-pointer"
              >
                {settings.theme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
                <span>Switch to {settings.theme === 'dark' ? 'light' : 'dark'} theme</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/settings');
                }}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs text-ink-secondary hover:bg-surface-hover hover:text-ink cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Open Settings</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
