import {
  BookOpen,
  BotMessageSquare,
  FolderGit2,
  GitPullRequest,
  LayoutDashboard,
  Network,
  Settings,
  X,
} from 'lucide-react';
import * as React from 'react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/src/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/repositories', label: 'Repositories', icon: FolderGit2 },
  { to: '/architecture', label: 'Architecture Explorer', icon: Network },
  { to: '/assistant', label: 'AI Assistant', icon: BotMessageSquare },
  { to: '/contributions', label: 'Contribution Explorer', icon: GitPullRequest },
  { to: '/docs', label: 'Documentation Studio', icon: BookOpen },
  { to: '/settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  React.useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const navContent = (
    <div className="flex h-full flex-col bg-sidebar border-r border-line">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
        <NavLink
          to="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent/15 border border-accent/30 text-accent">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="6" cy="6" r="2.5" />
              <circle cx="18" cy="6" r="2.5" />
              <circle cx="12" cy="18" r="2.5" />
              <path d="M8.2 7.2 11 15.6" />
              <path d="M15.8 7.2 13 15.6" />
              <path d="M8.5 6h7" />
            </svg>
          </span>
          <span className="font-display text-base font-semibold tracking-tight text-ink">
            RepoPilot
          </span>
        </NavLink>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink lg:hidden cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onCloseMobile}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap',
                isActive
                  ? 'bg-accent-subtle text-accent'
                  : 'text-ink-secondary hover:bg-surface-hover hover:text-ink'
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-line px-5 py-3.5">
        <p className="text-xs font-medium text-ink-secondary">Understand. Navigate. Contribute.</p>
        <p className="mt-0.5 text-xs text-ink-muted">Local-first workspace</p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-60 shrink-0 lg:block">{navContent}</aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64 max-w-[82vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
}
