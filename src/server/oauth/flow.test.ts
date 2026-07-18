import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { loadConfig } from '../config';
import { FileCredentialStore } from '../store/credentials';
import { buildDeps } from '../deps';
import { createApp } from '../app';

const HOST = '127.0.0.1:4000';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Routes fake Xano responses by URL + parsed grant_type. */
function fakeXano() {
  const calls: string[] = [];
  const impl = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(url);
    if (url.endsWith('/oauth/token')) {
      const body = JSON.parse((init?.body as string) ?? '{}');
      if (body.grant_type === 'authorization_code') {
        return json({ access_token: 'a1', refresh_token: 'r1', expires_in: 3600, scope: 's' });
      }
      return json({ access_token: 'a2', refresh_token: 'r2', expires_in: 3600 });
    }
    if (url.endsWith('/oauth/userinfo')) {
      return json({ sub: 42, name: 'Dev', email: 'dev@xano.com' });
    }
    if (url.endsWith('/oauth/revoke')) return json({ ok: true });
    return json({ error: 'unexpected' }, 500);
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

describe('OAuth flow', () => {
  let dir: string;
  let store: FileCredentialStore;
  const config = loadConfig({
    XANO_MASTER_URL: 'https://app.xano.com',
    APP_PORT: '4000',
    XANOTS_SESSION_SECRET: 'test-secret',
  });

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'xanots-flow-'));
    store = new FileCredentialStore(dir);
    await store.saveClient('c1', 'xanots-dashboard');
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('redirects /oauth/login to the Xano authorize URL with PKCE params', async () => {
    const { impl } = fakeXano();
    const app = createApp(buildDeps(config, { store, fetchImpl: impl }));
    const res = await request(app).get('/oauth/login').set('Host', HOST);
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.location);
    expect(loc.pathname).toContain('/oauth2/authorize');
    expect(loc.searchParams.get('client_id')).toBe('c1');
    expect(loc.searchParams.get('code_challenge_method')).toBe('S256');
    expect(loc.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:4000/oauth/callback');
    expect(loc.searchParams.get('code_challenge')).toBeTruthy();
    expect(loc.searchParams.get('state')).toBeTruthy();
    // Master audience: resource must be the issuer so the token is accepted by
    // /api:master/* (not minted for an instance).
    expect(loc.searchParams.get('resource')).toBe('https://app.xano.com');
  });

  it('exchanges the code on callback and sets a hardened session cookie', async () => {
    const { impl, calls } = fakeXano();
    const app = createApp(buildDeps(config, { store, fetchImpl: impl }));
    const login = await request(app).get('/oauth/login').set('Host', HOST);
    const state = new URL(login.headers.location).searchParams.get('state')!;

    const cb = await request(app)
      .get(`/oauth/callback?code=abc&state=${encodeURIComponent(state)}`)
      .set('Host', HOST);

    expect(cb.status).toBe(302);
    const setCookie = cb.headers['set-cookie'][0];
    expect(setCookie).toMatch(/xanots_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Strict/i);
    expect(calls.some((u) => u.endsWith('/oauth/token'))).toBe(true);
    expect((await store.load()).tokens?.access_token).toBe('a1');
  });

  it('rejects a state mismatch without exchanging a code', async () => {
    const { impl, calls } = fakeXano();
    const app = createApp(buildDeps(config, { store, fetchImpl: impl }));
    const cb = await request(app)
      .get('/oauth/callback?code=abc&state=bogus')
      .set('Host', HOST);
    expect(cb.status).toBe(302);
    expect(cb.headers.location).toContain('error=state_mismatch');
    expect(calls.some((u) => u.endsWith('/oauth/token'))).toBe(false);
  });

  it('a replayed callback with the same state fails (single-use)', async () => {
    const { impl } = fakeXano();
    const app = createApp(buildDeps(config, { store, fetchImpl: impl }));
    const login = await request(app).get('/oauth/login').set('Host', HOST);
    const state = new URL(login.headers.location).searchParams.get('state')!;
    await request(app).get(`/oauth/callback?code=a&state=${state}`).set('Host', HOST);
    const replay = await request(app)
      .get(`/oauth/callback?code=a&state=${state}`)
      .set('Host', HOST);
    expect(replay.headers.location).toContain('error=state_mismatch');
  });

  it('logout revokes, clears the store, and requires the CSRF header', async () => {
    const { impl, calls } = fakeXano();
    const deps = buildDeps(config, { store, fetchImpl: impl });
    const app = createApp(deps);
    // Establish a session first.
    const login = await request(app).get('/oauth/login').set('Host', HOST);
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const cb = await request(app).get(`/oauth/callback?code=a&state=${state}`).set('Host', HOST);
    const cookie = cb.headers['set-cookie'][0].split(';')[0];

    // Without CSRF header -> rejected.
    const noHeader = await request(app).post('/oauth/logout').set('Host', HOST).set('Cookie', cookie);
    expect(noHeader.status).toBe(403);

    const out = await request(app)
      .post('/oauth/logout')
      .set('Host', HOST)
      .set('Cookie', cookie)
      .set('x-xanots', '1');
    expect(out.status).toBe(200);
    expect(calls.some((u) => u.endsWith('/oauth/revoke'))).toBe(true);
    expect((await store.load()).tokens).toBeUndefined();
  });

  it('/api/session reports authenticated with identity after login', async () => {
    const { impl } = fakeXano();
    const app = createApp(buildDeps(config, { store, fetchImpl: impl }));
    const login = await request(app).get('/oauth/login').set('Host', HOST);
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const cb = await request(app).get(`/oauth/callback?code=a&state=${state}`).set('Host', HOST);
    const cookie = cb.headers['set-cookie'][0].split(';')[0];

    const session = await request(app).get('/api/session').set('Host', HOST).set('Cookie', cookie);
    expect(session.body.authenticated).toBe(true);
    expect(session.body.user.email).toBe('dev@xano.com');

    const anon = await request(app).get('/api/session').set('Host', HOST);
    expect(anon.body.authenticated).toBe(false);
  });
});
