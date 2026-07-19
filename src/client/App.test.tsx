// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const AUTHED_SESSION = {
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
};

/** Mock an authenticated session; instance meta calls return empty lists. */
function mockAuthed() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/api/session')) return json(AUTHED_SESSION);
      if (url.includes('/api/instance/'))
        return json({ curPage: 1, nextPage: null, prevPage: null, items: [] });
      return json({}, 404);
    }),
  );
}

beforeEach(() => window.history.pushState({}, '', '/'));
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
      vi.fn(async (url: string) => {
        if (url.includes('/oauth/logout')) {
          loggedOut = true;
          return json({ ok: true });
        }
        if (url.includes('/api/session')) {
          return loggedOut ? json({ authenticated: false }) : json(AUTHED_SESSION);
        }
        if (url.includes('/api/instance/'))
          return json({ curPage: 1, nextPage: null, prevPage: null, items: [] });
        return json({}, 404);
      }),
    );
    render(<App />);

    expect(await screen.findByText('inst.xano.io')).toBeInTheDocument();
    expect(screen.getAllByText('dev@xano.com').length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('button', { name: /sign out/i }));
    expect(await screen.findByRole('button', { name: /sign in with xano/i })).toBeInTheDocument();
  });

  it('exposes sidebar navigation and switches panes on click', async () => {
    mockAuthed();
    render(<App />);
    // Wait for the authenticated shell.
    await screen.findByText('inst.xano.io');

    const nav = screen.getByRole('navigation', { name: /primary/i });
    expect(nav).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'APIs' }));
    expect(await screen.findByRole('heading', { name: 'APIs', level: 1 })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Tables' }));
    expect(await screen.findByRole('heading', { name: 'Tables', level: 1 })).toBeInTheDocument();
  });

  it('deep-links to a nested route and survives an unknown route', async () => {
    mockAuthed();
    window.history.pushState({}, '', '/tables/5');
    const { unmount } = render(<App />);
    // The table detail pane renders its Schema/Content tabs and back link.
    expect(await screen.findByRole('button', { name: 'Schema' })).toBeInTheDocument();
    expect(screen.getByText('← Tables')).toBeInTheDocument();
    unmount();

    // Unknown authenticated route redirects to Overview (the dashboard at `/`).
    mockAuthed();
    window.history.pushState({}, '', '/nonsense');
    render(<App />);
    expect(await screen.findByText('inst.xano.io')).toBeInTheDocument();
  });
});
