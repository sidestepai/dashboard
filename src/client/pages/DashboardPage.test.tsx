// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from '../lib/auth-context';
import { DashboardPage } from './DashboardPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Route the session call and the proxied instance call independently. */
function mockApi(instanceResponder: () => Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/api/session')) {
        return json({ authenticated: true, user: { sub: 1, name: 'Dev' } });
      }
      if (url.includes('/api/xano/instance')) return instanceResponder();
      return json({}, 404);
    }),
  );
}

function StatusProbe() {
  const { status } = useAuth();
  return <span data-testid="status">{status}</span>;
}

afterEach(() => vi.unstubAllGlobals());

describe('DashboardPage', () => {
  it('renders the developer instances fetched through the proxy', async () => {
    mockApi(() => json([{ id: 7, display: 'inst-a', region: 'us-east', status: 'running' }]));
    render(
      <AuthProvider>
        <DashboardPage />
      </AuthProvider>,
    );
    expect(await screen.findByText('inst-a')).toBeInTheDocument();
    expect(screen.getByText('us-east')).toBeInTheDocument();
    expect(screen.getByText('running')).toBeInTheDocument();
  });

  it('shows an explicit empty state when there are no instances', async () => {
    mockApi(() => json([]));
    render(
      <AuthProvider>
        <DashboardPage />
      </AuthProvider>,
    );
    expect(await screen.findByText(/no instances found/i)).toBeInTheDocument();
  });

  it('shows a retry-able error state on a proxy failure', async () => {
    mockApi(() => json({ error: 'upstream_error' }, 502));
    render(
      <AuthProvider>
        <DashboardPage />
      </AuthProvider>,
    );
    expect(await screen.findByText(/couldn't load your instances/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });

  it('flips to anonymous when the proxy reports reauth_required', async () => {
    mockApi(() => json({ error: 'reauth_required' }, 401));
    render(
      <AuthProvider>
        <StatusProbe />
        <DashboardPage />
      </AuthProvider>,
    );
    // Starts authenticated (session ok), then the instance 401 forces sign-out.
    await screen.findByTestId('status');
    await vi.waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('anonymous'),
    );
  });
});

describe('DashboardPage error retry', () => {
  it('retries the fetch when Retry is clicked', async () => {
    let attempt = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/api/session')) {
          return json({ authenticated: true, user: { sub: 1 } });
        }
        attempt += 1;
        return attempt === 1 ? json({}, 502) : json([{ id: 1, display: 'back' }]);
      }),
    );
    render(
      <AuthProvider>
        <DashboardPage />
      </AuthProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: /retry/i }));
    expect(await screen.findByText('back')).toBeInTheDocument();
  });
});
