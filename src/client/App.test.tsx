// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('App', () => {
  it('shows the login page when anonymous', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ authenticated: false })));
    render(<App />);
    expect(await screen.findByRole('button', { name: /sign in with xano/i })).toBeInTheDocument();
  });

  it('renders the dashboard when authenticated and signs out to login', async () => {
    let loggedOut = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/oauth/logout')) {
          loggedOut = true;
          return json({ ok: true });
        }
        if (url.includes('/api/session')) {
          return loggedOut
            ? json({ authenticated: false })
            : json({
                authenticated: true,
                user: { sub: 1, email: 'dev@xano.com' },
                connection: {
                  instanceOrigin: 'https://inst.xano.io',
                  instanceId: 6670,
                  workspaceId: 3,
                  workspaceGuid: 'ws-guid',
                  role: 'owner',
                  sub: '1',
                },
              });
        }
        void init;
        return json({}, 404);
      }),
    );
    render(<App />);

    // Dashboard renders with identity + connected instance (email appears in
    // both the header and the dashboard body).
    expect(await screen.findByText('inst.xano.io')).toBeInTheDocument();
    expect(screen.getAllByText('dev@xano.com').length).toBeGreaterThan(0);

    // Sign out returns to the login page.
    await userEvent.click(screen.getByRole('button', { name: /sign out/i }));
    expect(await screen.findByRole('button', { name: /sign in with xano/i })).toBeInTheDocument();
  });
});
