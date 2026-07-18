// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthProvider } from '../lib/auth-context';
import { DashboardPage } from './DashboardPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function mockSession(session: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => (url.includes('/api/session') ? json(session) : json({}, 404))),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('DashboardPage', () => {
  it('shows the selected instance, workspace, role, and identity', async () => {
    mockSession({
      authenticated: true,
      user: { sub: 42, name: 'Dev', email: 'dev@xano.com' },
      connection: {
        instanceOrigin: 'https://inst.xano.io',
        instanceId: 6670,
        workspaceId: 3,
        workspaceGuid: 'ws-guid',
        role: 'owner',
        sub: '42',
      },
    });
    render(
      <AuthProvider>
        <DashboardPage />
      </AuthProvider>,
    );
    expect(await screen.findByText('inst.xano.io')).toBeInTheDocument();
    expect(screen.getByText('6670')).toBeInTheDocument();
    expect(screen.getByText('owner')).toBeInTheDocument();
    expect(screen.getByText('dev@xano.com')).toBeInTheDocument();
  });

  it('shows a fallback when the connection is missing', async () => {
    mockSession({ authenticated: true, user: { sub: 1 }, connection: null });
    render(
      <AuthProvider>
        <DashboardPage />
      </AuthProvider>,
    );
    expect(await screen.findByText(/couldn't read the connected instance/i)).toBeInTheDocument();
  });
});
