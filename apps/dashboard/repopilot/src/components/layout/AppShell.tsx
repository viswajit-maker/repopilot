import * as React from 'react';
import { Outlet } from 'react-router-dom';
import { GlobalSearchModal } from '@/src/components/layout/GlobalSearchModal';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { TopBar } from '@/src/components/layout/TopBar';
import { AddRepositoryModal } from '@/src/components/repositories/AddRepositoryModal';

export function AppShell() {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-canvas text-ink">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
      <GlobalSearchModal />
      <AddRepositoryModal />
    </div>
  );
}
