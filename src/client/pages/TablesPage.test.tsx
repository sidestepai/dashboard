// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../lib/auth-context';
import { TablesPage } from './TablesPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const SESSION = {
  authenticated: true,
  user: { sub: 1 },
  connection: {
    instanceOrigin: 'https://inst.xano.io',
    instanceId: 1,
    workspaceId: 3,
    workspaceGuid: 'g',
    role: 'owner',
    sub: '1',
  },
};

function mockTables(make: () => Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/api/session')) return json(SESSION);
      if (url.includes('/table')) return make();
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
          <TablesPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('TablesPage', () => {
  it('lists tables and flags auth tables', async () => {
    mockTables(() =>
      json({
        curPage: 1,
        nextPage: null,
        prevPage: null,
        items: [
          { id: 2, name: 'user', auth: true },
          { id: 3, name: 'post', auth: false },
        ],
      }),
    );
    renderPage();
    expect(await screen.findByText('user')).toBeInTheDocument();
    expect(screen.getByText('post')).toBeInTheDocument();
    expect(screen.getByText('Auth table')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /user/ })).toHaveAttribute('href', '/tables/2');
  });

  it('shows an empty state when there are no tables', async () => {
    mockTables(() => json({ curPage: 1, nextPage: null, prevPage: null, items: [] }));
    renderPage();
    expect(await screen.findByText(/no tables/i)).toBeInTheDocument();
  });

  it('shows a reconnect-oriented error on a 403', async () => {
    mockTables(() => json({ error: 'forbidden' }, 403));
    renderPage();
    expect(await screen.findByText(/access denied/i)).toBeInTheDocument();
  });
});
