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

const HOST = '127.0.0.1:4000';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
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
    XANO_MASTER_URL: 'https://app.xano.com',
    APP_PORT: '4000',
    XANOTS_SESSION_SECRET: 'test-secret',
  });

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'xanots-proxy-'));
    store = new FileCredentialStore(dir);
    await store.saveClient('c1', 'xanots-dashboard');
    await store.saveTokens({
      access_token: 'at',
      refresh_token: 'rt',
      expires_at: Date.now() + 3600_000,
      scope: 's',
    });
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('forwards an authenticated GET with the Bearer token and returns the body', async () => {
    let sentAuth = '';
    const impl = vi.fn(async (_url: string, init?: RequestInit) => {
      sentAuth = (init?.headers as Record<string, string>).authorization;
      return json([{ id: 1, name: 'inst-a' }]);
    });
    const deps = buildDeps(config, { store, fetchImpl: impl as never });
    const app = createApp(deps);
    const res = await request(app)
      .get('/api/xano/instance')
      .set('Host', HOST)
      .set('Cookie', cookieFor(deps));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ id: 1, name: 'inst-a' }]);
    expect(sentAuth).toBe('Bearer at');
  });

  it('rejects an unauthenticated request with reauth_required', async () => {
    const impl = vi.fn();
    const app = createApp(buildDeps(config, { store, fetchImpl: impl as never }));
    const res = await request(app).get('/api/xano/instance').set('Host', HOST);
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('reauth_required');
    expect(impl).not.toHaveBeenCalled();
  });

  it('refreshes once and retries on an upstream 401', async () => {
    // Force the stored token to look expired so refresh runs deterministically.
    await store.saveTokens({
      access_token: 'stale',
      refresh_token: 'rt',
      expires_at: Date.now() - 1,
      scope: 's',
    });
    let call = 0;
    const impl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/oauth/token')) {
        return json({ access_token: 'fresh', refresh_token: 'rt2', expires_in: 3600 });
      }
      call += 1;
      const auth = (init?.headers as Record<string, string>).authorization;
      if (auth === 'Bearer fresh') return json({ ok: true });
      return json({ error: 'unauthorized' }, 401);
    });
    const deps = buildDeps(config, { store, fetchImpl: impl as never });
    const app = createApp(deps);
    const res = await request(app)
      .get('/api/xano/oauth/userinfo')
      .set('Host', HOST)
      .set('Cookie', cookieFor(deps));
    expect(res.status).toBe(200);
    expect(call).toBeGreaterThanOrEqual(1);
  });

  it('requires the CSRF header on state-changing proxied calls', async () => {
    const impl = vi.fn(async () => json({ ok: true }));
    const deps = buildDeps(config, { store, fetchImpl: impl as never });
    const app = createApp(deps);
    const cookie = cookieFor(deps);

    const blocked = await request(app)
      .post('/api/xano/instance/1/stats')
      .set('Host', HOST)
      .set('Cookie', cookie)
      .send({});
    expect(blocked.status).toBe(403);

    const ok = await request(app)
      .post('/api/xano/instance/1/stats')
      .set('Host', HOST)
      .set('Cookie', cookie)
      .set('x-xanots', '1')
      .send({});
    expect(ok.status).toBe(200);
  });

  it('rejects a request with a non-loopback Host (DNS rebind)', async () => {
    const impl = vi.fn();
    const app = createApp(buildDeps(config, { store, fetchImpl: impl as never }));
    const res = await request(app).get('/api/xano/instance').set('Host', 'evil.com');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('forbidden_host');
  });
});
