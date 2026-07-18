// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../lib/auth-context';
import { LoginPage } from './LoginPage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function renderAt(path: string) {
  vi.stubGlobal('fetch', vi.fn(async () => json({ authenticated: false })));
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <LoginPage />
      </MemoryRouter>
    </AuthProvider>,
  );
}

let originalLocation: Location;
beforeEach(() => {
  originalLocation = window.location;
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { href: '' },
  });
});
afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  vi.unstubAllGlobals();
});

describe('LoginPage', () => {
  it('renders a single sign-in action and no signup or password fields', () => {
    renderAt('/');
    expect(screen.getByRole('button', { name: /sign in with xano/i })).toBeInTheDocument();
    expect(screen.queryByText(/sign up/i)).not.toBeInTheDocument();
    expect(document.querySelector('input[type="password"]')).toBeNull();
  });

  it('navigates to /oauth/login when the button is clicked', async () => {
    renderAt('/');
    await userEvent.click(screen.getByRole('button', { name: /sign in with xano/i }));
    expect(window.location.href).toBe('/oauth/login');
  });

  it('shows a readable error when redirected back with ?error', () => {
    renderAt('/?error=state_mismatch');
    expect(screen.getByRole('alert')).toHaveTextContent(/session expired/i);
  });
});
