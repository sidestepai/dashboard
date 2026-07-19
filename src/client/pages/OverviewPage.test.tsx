// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../lib/auth-context';
import { OverviewPage } from './OverviewPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const page = (items: unknown[]) => json({ curPage: 1, nextPage: null, prevPage: null, items });

const SESSION = {
  authenticated: true,
  user: { sub: 1, name: 'Dev', email: 'dev@xano.com' },
  connection: {
    instanceOrigin: 'https://inst.xano.io',
    instanceId: 1,
    workspaceId: 3,
    workspaceGuid: 'g',
    role: 'owner',
    sub: '1',
  },
};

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
          <OverviewPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

/** The value shown in the stat tile whose label matches. */
function tileValue(label: string): string {
  const tile = screen.getByText(label).closest('div') as HTMLElement;
  return tile.querySelector('.text-3xl')?.textContent ?? '';
}

afterEach(() => vi.unstubAllGlobals());

describe('OverviewPage', () => {
  it('computes API, auth, and table counts', async () => {
    mockRoutes([
      ['/apigroup/7/api', () => page([{ id: 1, verb: 'GET', auth: 2 }, { id: 2, verb: 'GET', auth: false }])],
      ['/apigroup/8/api', () => page([{ id: 3, verb: 'POST', auth: false }])],
      ['/apigroup', () => page([{ id: 7, name: 'a' }, { id: 8, name: 'b' }])],
      ['/table', () => page([{ id: 2, name: 'user', auth: true }, { id: 3, name: 'post' }])],
    ]);
    renderPage();

    // Wait for both sections to settle (API split + table auth count).
    expect(await screen.findByText('2 public')).toBeInTheDocument();
    expect(await screen.findByText('1 auth')).toBeInTheDocument();
    expect(tileValue('API groups')).toBe('2');
    expect(tileValue('APIs')).toBe('3');
    expect(tileValue('Authenticated')).toBe('1');
    expect(tileValue('Tables')).toBe('2');
    // Connection identity still renders.
    expect(screen.getByText('inst.xano.io')).toBeInTheDocument();
  });

  it('renders zeros for an empty workspace', async () => {
    mockRoutes([
      ['/apigroup', () => page([])],
      ['/table', () => page([])],
    ]);
    renderPage();
    await waitFor(() => {
      expect(tileValue('API groups')).toBe('0');
      expect(tileValue('Tables')).toBe('0');
    });
  });

  it('shows "—" for the API tiles when a per-group API query fails (no silent undercount)', async () => {
    // Two groups; one group's API list 403s. The APIs/Authenticated tiles must
    // not report a confident undercount from the surviving group.
    mockRoutes([
      ['/apigroup/7/api', () => page([{ id: 1, verb: 'GET', auth: false }])],
      ['/apigroup/8/api', () => json({ error: 'forbidden' }, 403)],
      ['/apigroup', () => page([{ id: 7, name: 'a' }, { id: 8, name: 'b' }])],
      ['/table', () => page([])],
    ]);
    renderPage();
    // Groups + Tables still resolve; APIs/Authenticated show the em dash.
    await waitFor(() => expect(tileValue('API groups')).toBe('2'));
    await waitFor(() => {
      const apisTile = screen.getByText('APIs').closest('div') as HTMLElement;
      expect(within(apisTile).getByText('—')).toBeInTheDocument();
      const authTile = screen.getByText('Authenticated').closest('div') as HTMLElement;
      expect(within(authTile).getByText('—')).toBeInTheDocument();
    });
  });

  it('degrades a failed table read without blanking the API tiles', async () => {
    mockRoutes([
      ['/apigroup/7/api', () => page([{ id: 1, verb: 'GET', auth: false }])],
      ['/apigroup', () => page([{ id: 7, name: 'a' }])],
      ['/table', () => json({ error: 'forbidden' }, 403)],
    ]);
    renderPage();
    expect(await screen.findByText('1 public')).toBeInTheDocument();
    expect(tileValue('API groups')).toBe('1');
    // Tables tile shows the em dash placeholder, not a number.
    const tablesTile = screen.getByText('Tables').closest('div') as HTMLElement;
    expect(within(tablesTile).getByText('—')).toBeInTheDocument();
  });
});
