/**
 * Root component: wraps the app in the auth provider and routes on auth state.
 * A single index route gates between the login page and the dashboard so the
 * OAuth callback (which returns to `/`) and login errors (`/?error=…`) land in
 * the right place.
 */
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth-context';
import { Loading } from './components/Loading';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';

function Gate() {
  const { status } = useAuth();
  if (status === 'loading') return <Loading label="Checking session…" />;
  if (status === 'anonymous') return <LoginPage />;
  return (
    <AppShell>
      <DashboardPage />
    </AppShell>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<Gate />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
