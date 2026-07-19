/**
 * Root component: wraps the app in the auth provider and routes on auth state.
 * Anonymous users always land on the login page; the OAuth callback (which
 * returns to `/`) and login errors (`/?error=…`) resolve there too. Once
 * authenticated, the shell hosts a nested route table for the object browser.
 */
import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './lib/auth-context';
import { createQueryClient } from './lib/query-client';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Loading } from './components/Loading';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ApisPage } from './pages/ApisPage';
import { ApiDetailPage } from './pages/ApiDetailPage';
import { TablesPage } from './pages/TablesPage';
import { TableDetailPage } from './pages/TableDetailPage';

function AuthenticatedApp() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/apis" element={<ApisPage />} />
        <Route path="/apis/:groupId/:apiId" element={<ApiDetailPage />} />
        <Route path="/tables" element={<TablesPage />} />
        <Route path="/tables/:tableId" element={<TableDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

function Gate() {
  const { status } = useAuth();
  if (status === 'loading') return <Loading label="Checking session…" />;
  if (status === 'anonymous') return <LoginPage />;
  return <AuthenticatedApp />;
}

export function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <AuthProvider>
          <BrowserRouter>
            <Gate />
          </BrowserRouter>
        </AuthProvider>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}
