// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthProvider, useAuth } from './auth-context';

function Probe() {
  const { status, user } = useAuth();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="email">{user?.email ?? ''}</span>
    </div>
  );
}

function mockFetch(handler: (url: string) => Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => handler(url)),
  );
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('AuthProvider', () => {
  it('resolves to authenticated with the returned user', async () => {
    mockFetch(() => json({ authenticated: true, user: { sub: 1, email: 'dev@xano.com' } }));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(await screen.findByText('authenticated')).toBeInTheDocument();
    expect(screen.getByTestId('email')).toHaveTextContent('dev@xano.com');
  });

  it('resolves to anonymous when the session is not authenticated', async () => {
    mockFetch(() => json({ authenticated: false }));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
  });

  it('resolves to anonymous when the session request fails', async () => {
    mockFetch(() => json({ error: 'reauth_required' }, 401));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
  });
});
