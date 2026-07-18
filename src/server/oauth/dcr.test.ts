import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileCredentialStore } from '../store/credentials';
import {
  ensureClient,
  reRegister,
  DcrError,
  DcrRateLimitedError,
  type DcrDeps,
} from './dcr';
import { Discovery, type AsMetadata } from './discovery';
import { loadConfig } from '../config';

const META: AsMetadata = {
  issuer: 'https://app.xano.com',
  authorization_endpoint: 'https://app.xano.com/oauth2/authorize',
  token_endpoint: 'https://app.xano.com/api:master/oauth/token',
  registration_endpoint: 'https://app.xano.com/api:master/oauth/register',
  revocation_endpoint: 'https://app.xano.com/api:master/oauth/revoke',
  userinfo_endpoint: 'https://app.xano.com/api:master/oauth/userinfo',
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('DCR', () => {
  let dir: string;
  let store: FileCredentialStore;

  const baseDeps = (fetchImpl: typeof fetch): DcrDeps => {
    const config = loadConfig({ XANO_MASTER_URL: 'https://app.xano.com', APP_PORT: '4000' });
    return {
      config,
      store,
      discovery: new Discovery(config, fetchImpl, META),
      fetchImpl,
      sleep: () => Promise.resolve(), // no real backoff delay in tests
      maxAttempts: 3,
    };
  };

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'xanots-dcr-'));
    store = new FileCredentialStore(dir);
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('registers and persists a client_id when none is stored', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { client_id: 'c1' }));
    const id = await ensureClient(baseDeps(fetchImpl as unknown as typeof fetch));
    expect(id).toBe('c1');
    expect((await store.load()).client_id).toBe('c1');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reuses a stored client_id without calling register', async () => {
    await store.saveClient('existing', 'xanots-dashboard');
    const fetchImpl = vi.fn(async () => jsonResponse(200, { client_id: 'new' }));
    const id = await ensureClient(baseDeps(fetchImpl as unknown as typeof fetch));
    expect(id).toBe('existing');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('surfaces a rate-limit error without persisting, bounded by maxAttempts', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(429, { error: 'slow_down' }));
    await expect(
      ensureClient(baseDeps(fetchImpl as unknown as typeof fetch)),
    ).rejects.toBeInstanceOf(DcrRateLimitedError);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect((await store.load()).client_id).toBeUndefined();
  });

  it('sends token_endpoint_auth_method=none and the exact loopback redirect_uri', async () => {
    let captured: Record<string, unknown> = {};
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      captured = JSON.parse(init.body as string);
      return jsonResponse(200, { client_id: 'c1' });
    });
    await ensureClient(baseDeps(fetchImpl as unknown as typeof fetch));
    expect(captured.token_endpoint_auth_method).toBe('none');
    expect(captured.redirect_uris).toEqual(['http://127.0.0.1:4000/oauth/callback']);
    expect(captured.grant_types).toContain('refresh_token');
    // Requested scopes must be declared at registration (authorize validates
    // requested scopes against the client's registered whitelist).
    expect(captured.scopes).toContain('offline_access');
    expect(captured.scopes).toContain('profile');
    expect(captured.scopes).toContain('master:read');
  });

  it('reRegister discards the old id and mints a new one', async () => {
    await store.saveClient('stale', 'xanots-dashboard');
    const fetchImpl = vi.fn(async () => jsonResponse(200, { client_id: 'fresh' }));
    const id = await reRegister(baseDeps(fetchImpl as unknown as typeof fetch));
    expect(id).toBe('fresh');
    expect((await store.load()).client_id).toBe('fresh');
  });

  it('reRegister registers once and does not loop on a hard failure', async () => {
    await store.saveClient('stale', 'xanots-dashboard');
    const fetchImpl = vi.fn(async () => jsonResponse(500, { error: 'boom' }));
    await expect(
      reRegister(baseDeps(fetchImpl as unknown as typeof fetch)),
    ).rejects.toBeInstanceOf(DcrError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    // Stale id was cleared even though re-registration failed.
    expect((await store.load()).client_id).toBeUndefined();
  });
});
