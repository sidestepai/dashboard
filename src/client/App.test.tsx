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
            : json({ authenticated: true, user: { sub: 1, email: 'dev@xano.com' } });
        }
        if (url.includes('/api/xano/instance')) return json([{ id: 1, display: 'inst-a' }]);
        void init;
        return json({}, 404);
      }),
    );
    render(<App />);

    // Dashboard renders with identity + instances.
    expect(await screen.findByText('inst-a')).toBeInTheDocument();
    expect(screen.getByText('dev@xano.com')).toBeInTheDocument();

    // Sign out returns to the login page.
    await userEvent.click(screen.getByRole('button', { name: /sign out/i }));
    expect(await screen.findByRole('button', { name: /sign in with xano/i })).toBeInTheDocument();
  });
});
