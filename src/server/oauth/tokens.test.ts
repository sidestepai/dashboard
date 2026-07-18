import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileCredentialStore, type StoredTokens } from '../store/credentials';
import { TokenManager, ReauthRequiredError } from './tokens';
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

function tokenResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const config = loadConfig({ XANO_MASTER_URL: 'https://app.xano.com', APP_PORT: '4000' });

describe('TokenManager', () => {
  let dir: string;
  let store: FileCredentialStore;
  let clock: number;

  const seedTokens = (t: Partial<StoredTokens>) =>
    store.saveTokens({
      access_token: 'at',
      refresh_token: 'rt',
      expires_at: clock + 3600_000,
      scope: 'openid',
      ...t,
    });

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'xanots-tok-'));
    store = new FileCredentialStore(dir);
    clock = 1_000_000;
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('exchanges a code and persists tokens with an absolute expiry', async () => {
    const fetchImpl = vi.fn(async () =>
      tokenResponse({ access_token: 'a1', refresh_token: 'r1', expires_in: 3600, scope: 's' }),
    );
    const tm = new TokenManager({ config, store, discovery: new Discovery(config, fetchImpl as never, META), fetchImpl: fetchImpl as never, now: () => clock });
    const tokens = await tm.exchangeCode('code', 'verifier', 'c1');
    expect(tokens.access_token).toBe('a1');
    expect(tokens.expires_at).toBe(clock + 3600_000);
    expect((await store.load()).tokens?.refresh_token).toBe('r1');
  });

  it('returns the cached token when unexpired (no network)', async () => {
    await seedTokens({ access_token: 'cached' });
    const fetchImpl = vi.fn();
    const tm = new TokenManager({ config, store, discovery: new Discovery(config, fetchImpl as never, META), fetchImpl: fetchImpl as never, now: () => clock });
    expect(await tm.getFreshAccessToken('c1')).toBe('cached');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refreshes and rotates when the token is expired', async () => {
    await seedTokens({ access_token: 'old', refresh_token: 'oldR', expires_at: clock - 1 });
    const fetchImpl = vi.fn(async () =>
      tokenResponse({ access_token: 'newA', refresh_token: 'newR', expires_in: 3600 }),
    );
    const tm = new TokenManager({ config, store, discovery: new Discovery(config, fetchImpl as never, META), fetchImpl: fetchImpl as never, now: () => clock });
    expect(await tm.getFreshAccessToken('c1')).toBe('newA');
    const stored = (await store.load()).tokens;
    expect(stored?.refresh_token).toBe('newR');
    expect(stored?.access_token).toBe('newA');
  });

  it('single-flights concurrent refreshes into one network call', async () => {
    await seedTokens({ expires_at: clock - 1 });
    let resolveFetch: (r: Response) => void = () => {};
    const fetchImpl = vi.fn(
      () =>
        new Promise<Response>((r) => {
          resolveFetch = r;
        }),
    );
    const tm = new TokenManager({ config, store, discovery: new Discovery(config, fetchImpl as never, META), fetchImpl: fetchImpl as never, now: () => clock });
    // Call refresh() synchronously in one tick: the single-flight guard is
    // synchronous, so all three share one in-flight promise regardless of I/O
    // timing.
    const calls = Promise.all([tm.refresh('c1'), tm.refresh('c1'), tm.refresh('c1')]);
    // Deterministically wait until the one network call has actually fired
    // before resolving it (no fixed sleep -> no load-dependent flake).
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    resolveFetch(tokenResponse({ access_token: 'once', refresh_token: 'r', expires_in: 3600 }));
    const results = await calls;
    expect(results).toEqual(['once', 'once', 'once']);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('clears tokens and signals re-auth on invalid_grant', async () => {
    await seedTokens({ expires_at: clock - 1 });
    const fetchImpl = vi.fn(async () => tokenResponse({ error: 'invalid_grant' }, 400));
    const tm = new TokenManager({ config, store, discovery: new Discovery(config, fetchImpl as never, META), fetchImpl: fetchImpl as never, now: () => clock });
    await expect(tm.getFreshAccessToken('c1')).rejects.toBeInstanceOf(ReauthRequiredError);
    expect((await store.load()).tokens).toBeUndefined();
  });
});
