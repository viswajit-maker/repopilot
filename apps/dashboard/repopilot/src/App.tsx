import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/src/components/layout/AppShell';
import { ToastProvider } from '@/src/components/ui/toast';
import { AppProvider } from '@/src/context/AppContext';
import { ArchitecturePage } from '@/src/pages/ArchitecturePage';
import { AssistantPage } from '@/src/pages/AssistantPage';
import { ContributionPage } from '@/src/pages/ContributionPage';
import { DocsStudioPage } from '@/src/pages/DocsStudioPage';
import { OverviewPage } from '@/src/pages/OverviewPage';
import { RepositoriesPage } from '@/src/pages/RepositoriesPage';
import { SettingsPage } from '@/src/pages/SettingsPage';

export default function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<OverviewPage />} />
              <Route path="repositories" element={<RepositoriesPage />} />
              <Route path="architecture" element={<ArchitecturePage />} />
              <Route path="assistant" element={<AssistantPage />} />
              <Route path="contributions" element={<ContributionPage />} />
              <Route path="docs" element={<DocsStudioPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </ToastProvider>
  );
}
