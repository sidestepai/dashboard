// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../lib/auth-context';
import { ApisPage } from './ApisPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const page = (items: unknown[]) => json({ curPage: 1, nextPage: null, prevPage: null, items });

const SESSION = {
  authenticated: true,
  user: { sub: 1, email: 'dev@xano.com' },
  connection: {
    instanceOrigin: 'https://inst.xano.io',
    instanceId: 1,
    workspaceId: 3,
    workspaceGuid: 'g',
    role: 'owner',
    sub: '1',
  },
};

/** Route the fetch mock by URL suffix. `routes` maps a substring to a Response factory. */
function mockRoutes(routes: Array<[string, () => Response]>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/api/session')) return json(SESSION);
      for (const [needle, make] of routes) if (url.includes(needle)) return make();
      return json({}, 404);
    }),
  );
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter>
          <ApisPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('ApisPage', () => {
  it('lists API groups and endpoints with public/authenticated badges', async () => {
    mockRoutes([
      ['/apigroup/7/api', () =>
        page([
          { id: 11, name: 'getUser', verb: 'GET', auth: 2 },
          { id: 12, name: 'ping', verb: 'GET', auth: false },
        ])],
      ['/apigroup', () => page([{ id: 7, name: 'public' }])],
      ['/table', () => page([{ id: 2, name: 'user', auth: true }])],
    ]);
    renderPage();

    expect(await screen.findByText('getUser')).toBeInTheDocument();
    expect(screen.getByText('ping')).toBeInTheDocument();
    // getUser (auth: 2) resolves to the `user` table; ping is public.
    expect(screen.getByText('Auth · user')).toBeInTheDocument();
    expect(screen.getByText('Public')).toBeInTheDocument();
    // Row links to the detail route.
    expect(screen.getByRole('link', { name: /getUser/ })).toHaveAttribute('href', '/apis/7/11');
  });

  it('renders Authenticated without a name when the auth table is unresolved', async () => {
    mockRoutes([
      ['/apigroup/7/api', () => page([{ id: 11, name: 'secret', verb: 'POST', auth: 99 }])],
      ['/apigroup', () => page([{ id: 7, name: 'grp' }])],
      ['/table', () => page([{ id: 2, name: 'user', auth: true }])],
    ]);
    renderPage();
    expect(await screen.findByText('Authenticated')).toBeInTheDocument();
  });

  it('shows an empty state when there are no API groups', async () => {
    mockRoutes([
      ['/apigroup', () => page([])],
      ['/table', () => page([])],
    ]);
    renderPage();
    expect(await screen.findByText(/no api groups/i)).toBeInTheDocument();
  });

  it('shows a reconnect-oriented error on a 403', async () => {
    mockRoutes([
      ['/apigroup', () => json({ error: 'forbidden' }, 403)],
      ['/table', () => page([])],
    ]);
    renderPage();
    expect(await screen.findByText(/access denied/i)).toBeInTheDocument();
  });
});
