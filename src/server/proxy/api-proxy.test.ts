import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import type { Response as ExpressResponse } from 'express';
import { loadConfig } from '../config';
import { FileCredentialStore } from '../store/credentials';
import { buildDeps, type AppDeps } from '../deps';
import { createApp } from '../app';
import type { RawTokens, TokenProvider } from '../oauth/provider';

const HOST = '127.0.0.1:4000';
const INSTANCE = 'https://inst.xano.io';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function fakeJwt(marker = 'a'): string {
  const h = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
  const p = Buffer.from(JSON.stringify({ aud: INSTANCE, sub: 42, marker })).toString('base64url');
  return `${h}.${p}.`;
}

class FakeProvider implements TokenProvider {
  async buildAuthUrl(): Promise<string> {
    return 'https://as/authorize';
  }
  async exchange(): Promise<RawTokens> {
    return { access_token: fakeJwt(), expires_in: 3600 };
  }
  async refresh(): Promise<RawTokens> {
    return { access_token: fakeJwt('fresh'), refresh_token: 'rt2', expires_in: 3600 };
  }
  async revoke(): Promise<void> {}
  async reset(): Promise<void> {}
}

function cookieFor(deps: AppDeps): string {
  const id = deps.sessions.create();
  let header = '';
  deps.sessions.setCookie(
    { setHeader: (_k: string, v: string) => (header = v) } as unknown as ExpressResponse,
    id,
  );
  return header.split(';')[0];
}

describe('API proxy', () => {
  let dir: string;
  let store: FileCredentialStore;
  const config = loadConfig({
    XANO_MASTER_URL: 'https://app.dev.xano.com',
    APP_PORT: '4000',
    SIDESTEP_SESSION_SECRET: 'test-secret',
  });

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sidestep-proxy-'));
    store = new FileCredentialStore(dir);
    await store.saveClient('c1', 'sidestep-dashboard');
    await store.saveTokens({
      access_token: fakeJwt(),
      refresh_token: 'rt',
      expires_at: Date.now() + 3600_000,
      scope: 's',
    });
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('forwards an authenticated GET to the instance meta API with the Bearer token', async () => {
    let sentAuth = '';
    let sentUrl = '';
    const impl = vi.fn(async (url: string, init?: RequestInit) => {
      sentUrl = url;
      sentAuth = (init?.headers as Record<string, string>).authorization;
      return json([{ id: 1, name: 'ws-a' }]);
    });
    const deps = buildDeps(config, { store, provider: new FakeProvider(), fetchImpl: impl as never });
    const app = createApp(deps);
    const res = await request(app)
      .get('/api/instance/workspace')
      .set('Host', HOST)
      .set('Cookie', cookieFor(deps));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ id: 1, name: 'ws-a' }]);
    expect(sentUrl).toBe(`${INSTANCE}/api:meta/workspace`);
    expect(sentAuth).toMatch(/^Bearer /);
  });

  it('rejects an unauthenticated request with reauth_required', async () => {
    const impl = vi.fn();
    const app = createApp(buildDeps(config, { store, provider: new FakeProvider(), fetchImpl: impl as never }));
    const res = await request(app).get('/api/instance/workspace').set('Host', HOST);
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('reauth_required');
    expect(impl).not.toHaveBeenCalled();
  });

  it('refreshes once and retries on an upstream 401', async () => {
    await store.saveTokens({
      access_token: fakeJwt('stale'),
      refresh_token: 'rt',
      expires_at: Date.now() - 1,
      scope: 's',
    });
    const impl = vi.fn(async (_url: string, init?: RequestInit) => {
      const auth = (init?.headers as Record<string, string>).authorization ?? '';
      // The refreshed token's payload carries marker "fresh"; the stale one doesn't.
      return decode(auth).includes('fresh')
        ? json({ ok: true })
        : json({ error: 'unauthorized' }, 401);
    });
    const deps = buildDeps(config, { store, provider: new FakeProvider(), fetchImpl: impl as never });
    const app = createApp(deps);
    const res = await request(app)
      .get('/api/instance/auth/me')
      .set('Host', HOST)
      .set('Cookie', cookieFor(deps));
    expect(res.status).toBe(200);
  });

  it('requires the CSRF header on state-changing proxied calls', async () => {
    const impl = vi.fn(async () => json({ ok: true }));
    const deps = buildDeps(config, { store, provider: new FakeProvider(), fetchImpl: impl as never });
    const app = createApp(deps);
    const cookie = cookieFor(deps);
    const blocked = await request(app)
      .post('/api/instance/workspace/1/table')
      .set('Host', HOST)
      .set('Cookie', cookie)
      .send({});
    expect(blocked.status).toBe(403);
    const ok = await request(app)
      .post('/api/instance/workspace/1/table')
      .set('Host', HOST)
      .set('Cookie', cookie)
      .set('x-sidestep', '1')
      .send({});
    expect(ok.status).toBe(200);
  });

  it('rejects a request with a non-loopback Host (DNS rebind)', async () => {
    const impl = vi.fn();
    const app = createApp(buildDeps(config, { store, provider: new FakeProvider(), fetchImpl: impl as never }));
    const res = await request(app).get('/api/instance/workspace').set('Host', 'evil.com');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('forbidden_host');
  });
});

/** Decode a Bearer JWT's payload segment for the retry assertion. */
function decode(auth: string): string {
  const tok = auth.replace(/^Bearer /, '');
  const parts = tok.split('.');
  if (parts.length !== 3) return '';
  try {
    return Buffer.from(parts[1], 'base64url').toString('utf8');
  } catch {
    return '';
  }
}
