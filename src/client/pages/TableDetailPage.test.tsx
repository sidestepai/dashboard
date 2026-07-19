// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../lib/auth-context';
import { TableDetailPage } from './TableDetailPage';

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

function renderAt(path = '/tables/2') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/tables/:tableId" element={<TableDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('TableDetailPage — schema', () => {
  it('renders columns with type, nullability, required, default, and indexes', async () => {
    mockRoutes([
      ['/table/2', () =>
        json({
          id: 2,
          name: 'user',
          auth: true,
          schema: [
            { name: 'id', type: 'int', nullable: false, required: true },
            { name: 'role', type: 'enum', values: ['admin', 'member'], nullable: true },
          ],
          index: [{ type: 'btree', fields: [{ name: 'id' }] }],
        })],
    ]);
    renderAt();

    expect(await screen.findByRole('heading', { name: 'user', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'id' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'role' })).toBeInTheDocument();
    expect(screen.getByText('admin, member')).toBeInTheDocument();
    expect(screen.getAllByText('Auth table').length).toBeGreaterThan(0);
    // Index rendered.
    expect(screen.getByText(/btree/)).toBeInTheDocument();
  });

  it('shows empty states for a table with no columns or indexes', async () => {
    mockRoutes([
      ['/table/2', () => json({ id: 2, name: 'empty', schema: [], index: [] })],
    ]);
    renderAt();
    expect(await screen.findByText(/no columns/i)).toBeInTheDocument();
    expect(screen.getByText(/no indexes/i)).toBeInTheDocument();
  });

  it('shows an error state for a bad table id', async () => {
    mockRoutes([['/table/999', () => json({ error: 'not found' }, 404)]]);
    renderAt('/tables/999');
    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
  });

  it('switches to the Content tab and renders paginated rows', async () => {
    mockRoutes([
      ['/table/2/content', () =>
        json({
          curPage: 1,
          nextPage: null,
          prevPage: null,
          itemsTotal: 1,
          items: [{ id: 1, name: 'Ada' }],
        })],
      ['/table/2', () =>
        json({ id: 2, name: 'user', schema: [{ name: 'id', type: 'int' }, { name: 'name', type: 'text' }] })],
    ]);
    renderAt();
    await screen.findByRole('heading', { name: 'user', level: 1 });

    await userEvent.click(screen.getByRole('button', { name: 'Content' }));
    expect(await screen.findByText('Ada')).toBeInTheDocument();
    // Schema-derived column header is present in the content grid.
    expect(screen.getByRole('columnheader', { name: 'name' })).toBeInTheDocument();
  });
});
