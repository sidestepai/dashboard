// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../lib/auth-context';
import { ApiDetailPage } from './ApiDetailPage';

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

function renderAt(path = '/apis/7/11') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/apis/:groupId/:apiId" element={<ApiDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('ApiDetailPage', () => {
  it('renders verb, name, description, inputs, auth, and cache — with no edit controls', async () => {
    mockRoutes([
      ['/apigroup/7/api/11', () =>
        json({
          id: 11,
          name: 'getUser',
          verb: 'GET',
          description: 'Fetch a user',
          auth: 2,
          input: [{ name: 'id', type: 'int', required: true }],
          cache: { active: true, ttl: 60 },
        })],
      ['/table', () => json({ curPage: 1, nextPage: null, prevPage: null, items: [{ id: 2, name: 'user', auth: true }] })],
    ]);
    renderAt();

    expect(await screen.findByRole('heading', { name: 'getUser', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Fetch a user')).toBeInTheDocument();
    expect(screen.getByText('id')).toBeInTheDocument();
    expect(screen.getByText('Auth · user')).toBeInTheDocument();
    expect(screen.getByText(/enabled · ttl 60s/)).toBeInTheDocument();
    // R10: no mutation affordances (the only interactive element is the back link).
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders an empty-inputs state when the endpoint has no inputs', async () => {
    mockRoutes([
      ['/apigroup/7/api/11', () => json({ id: 11, name: 'ping', verb: 'GET', input: [] })],
      ['/table', () => json({ curPage: 1, nextPage: null, prevPage: null, items: [] })],
    ]);
    renderAt();
    expect(await screen.findByText(/no declared inputs/i)).toBeInTheDocument();
  });

  it('shows an error state for a bad api id (not a crash)', async () => {
    mockRoutes([
      ['/apigroup/7/api/999', () => json({ error: 'not found' }, 404)],
      ['/table', () => json({ curPage: 1, nextPage: null, prevPage: null, items: [] })],
    ]);
    renderAt('/apis/7/999');
    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
  });
});
