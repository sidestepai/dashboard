import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { loadConfig } from '../config';
import { FileCredentialStore } from '../store/credentials';
import { buildDeps } from '../deps';
import { createApp } from '../app';
import type { RawTokens, TokenProvider } from './provider';

const HOST = '127.0.0.1:4000';
const INSTANCE = 'https://inst.xano.io';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Unsigned JWT carrying instance claims; the BFF only decodes (never verifies). */
function fakeJwt(): string {
  const h = Buffer.from(JSON.stringify({ alg: 'none', typ: 'at+jwt' })).toString('base64url');
  const p = Buffer.from(
    JSON.stringify({
      aud: INSTANCE,
      sub: 42,
      'xano:instance_id': 6670,
      'xano:workspace_id': 3,
      'xano:workspace': 'ws-guid',
      'xano:role': 'owner',
    }),
  ).toString('base64url');
  return `${h}.${p}.`;
}

class FakeProvider implements TokenProvider {
  async buildAuthUrl({ state }: { verifier: string; state: string }): Promise<string> {
    return `${INSTANCE.replace('inst', 'app.dev')}/oauth2/authorize?state=${state}`;
  }
  async exchange(): Promise<RawTokens> {
    return { access_token: fakeJwt(), refresh_token: 'r1', expires_in: 3600 };
  }
  async refresh(): Promise<RawTokens> {
    return { access_token: fakeJwt(), refresh_token: 'r2', expires_in: 3600 };
  }
  async revoke(): Promise<void> {}
  async reset(): Promise<void> {}
}

/** Fake instance meta API: auth/me. */
function instanceApi() {
  const calls: string[] = [];
  const impl = vi.fn(async (url: string) => {
    calls.push(url);
    if (url.endsWith('/api:meta/auth/me')) {
      return json({ id: 42, name: 'Dev', email: 'dev@xano.com' });
    }
    return json({ error: 'unexpected' }, 500);
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

describe('OAuth flow', () => {
  let dir: string;
  let store: FileCredentialStore;
  const config = loadConfig({
    XANO_MASTER_URL: 'https://app.dev.xano.com',
    APP_PORT: '4000',
    SIDESTEP_SESSION_SECRET: 'test-secret',
  });

  const app = () => {
    const { impl } = instanceApi();
    return createApp(buildDeps(config, { store, provider: new FakeProvider(), fetchImpl: impl }));
  };

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sidestep-flow-'));
    store = new FileCredentialStore(dir);
    await store.saveClient('c1', 'sidestep-dashboard');
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('redirects /oauth/login to the authorize URL carrying state', async () => {
    const res = await request(app()).get('/oauth/login').set('Host', HOST);
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.location);
    expect(loc.pathname).toContain('/oauth2/authorize');
    expect(loc.searchParams.get('state')).toBeTruthy();
  });

  it('exchanges the code on callback and sets a session cookie', async () => {
    const a = app();
    const login = await request(a).get('/oauth/login').set('Host', HOST);
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const cb = await request(a)
      .get(`/oauth/callback?code=abc&state=${encodeURIComponent(state)}`)
      .set('Host', HOST);
    expect(cb.status).toBe(302);
    const setCookie = cb.headers['set-cookie'][0];
    expect(setCookie).toMatch(/sidestep_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect((await store.load()).tokens?.access_token).toBeTruthy();
  });

  it('rejects a state mismatch', async () => {
    const cb = await request(app())
      .get('/oauth/callback?code=abc&state=bogus')
      .set('Host', HOST);
    expect(cb.status).toBe(302);
    expect(cb.headers.location).toContain('error=state_mismatch');
  });

  it('logout requires the CSRF header, then clears the store', async () => {
    const a = app();
    const login = await request(a).get('/oauth/login').set('Host', HOST);
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const cb = await request(a).get(`/oauth/callback?code=a&state=${state}`).set('Host', HOST);
    const cookie = cb.headers['set-cookie'][0].split(';')[0];

    const noHeader = await request(a).post('/oauth/logout').set('Host', HOST).set('Cookie', cookie);
    expect(noHeader.status).toBe(403);

    const out = await request(a)
      .post('/oauth/logout')
      .set('Host', HOST)
      .set('Cookie', cookie)
      .set('x-sidestep', '1');
    expect(out.status).toBe(200);
    expect((await store.load()).tokens).toBeUndefined();
  });

  it('/api/session reports identity + connection after login', async () => {
    const a = app();
    const login = await request(a).get('/oauth/login').set('Host', HOST);
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const cb = await request(a).get(`/oauth/callback?code=a&state=${state}`).set('Host', HOST);
    const cookie = cb.headers['set-cookie'][0].split(';')[0];

    const session = await request(a).get('/api/session').set('Host', HOST).set('Cookie', cookie);
    expect(session.body.authenticated).toBe(true);
    expect(session.body.user.email).toBe('dev@xano.com');
    expect(session.body.connection.instanceOrigin).toBe(INSTANCE);
    expect(session.body.connection.workspaceId).toBe(3);

    const anon = await request(a).get('/api/session').set('Host', HOST);
    expect(anon.body.authenticated).toBe(false);
  });
});
