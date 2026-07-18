import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileCredentialStore, type StoredTokens } from '../store/credentials';
import { TokenManager, ReauthRequiredError } from './tokens';
import type { RawTokens, TokenProvider } from './provider';

/** Minimal fake provider; only exchange/refresh are exercised here. */
class FakeProvider implements TokenProvider {
  refreshImpl: (rt: string) => Promise<RawTokens> = async () => ({ access_token: 'x' });
  async buildAuthUrl(): Promise<string> {
    return 'https://as/authorize';
  }
  async exchange(): Promise<RawTokens> {
    return { access_token: 'a1', refresh_token: 'r1', expires_in: 3600, scope: 's' };
  }
  refresh(rt: string): Promise<RawTokens> {
    return this.refreshImpl(rt);
  }
  async revoke(): Promise<void> {}
  async reset(): Promise<void> {}
}

const invalidGrant = () => Object.assign(new Error('bad'), { error: 'invalid_grant' });

describe('TokenManager', () => {
  let dir: string;
  let store: FileCredentialStore;
  let provider: FakeProvider;
  let clock: number;

  const seedTokens = (t: Partial<StoredTokens>) =>
    store.saveTokens({
      access_token: 'at',
      refresh_token: 'rt',
      expires_at: clock + 3600_000,
      scope: 'openid',
      ...t,
    });

  const manager = () => new TokenManager({ store, provider, now: () => clock });

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sidestep-tok-'));
    store = new FileCredentialStore(dir);
    provider = new FakeProvider();
    clock = 1_000_000;
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('exchanges a code and persists tokens with an absolute expiry', async () => {
    const tokens = await manager().exchangeCode('https://cb?code=x&state=y', {
      verifier: 'v',
      state: 'y',
    });
    expect(tokens.access_token).toBe('a1');
    expect(tokens.expires_at).toBe(clock + 3600_000);
    expect((await store.load()).tokens?.refresh_token).toBe('r1');
  });

  it('returns the cached token when unexpired (no refresh)', async () => {
    await seedTokens({ access_token: 'cached' });
    provider.refreshImpl = vi.fn(async () => ({ access_token: 'should-not-run' }));
    expect(await manager().getFreshAccessToken()).toBe('cached');
    expect(provider.refreshImpl).not.toHaveBeenCalled();
  });

  it('refreshes and rotates when the token is expired', async () => {
    await seedTokens({ access_token: 'old', refresh_token: 'oldR', expires_at: clock - 1 });
    provider.refreshImpl = async () => ({
      access_token: 'newA',
      refresh_token: 'newR',
      expires_in: 3600,
    });
    expect(await manager().getFreshAccessToken()).toBe('newA');
    const stored = (await store.load()).tokens;
    expect(stored?.refresh_token).toBe('newR');
    expect(stored?.access_token).toBe('newA');
  });

  it('single-flights concurrent refreshes into one provider call', async () => {
    await seedTokens({ expires_at: clock - 1 });
    let resolve: (t: RawTokens) => void = () => {};
    const spy = vi.fn(() => new Promise<RawTokens>((r) => (resolve = r)));
    provider.refreshImpl = spy;
    const tm = manager();
    const calls = Promise.all([tm.refresh(), tm.refresh(), tm.refresh()]);
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    resolve({ access_token: 'once', refresh_token: 'r', expires_in: 3600 });
    expect(await calls).toEqual(['once', 'once', 'once']);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('clears tokens and signals re-auth on invalid_grant', async () => {
    await seedTokens({ expires_at: clock - 1 });
    provider.refreshImpl = async () => {
      throw invalidGrant();
    };
    await expect(manager().getFreshAccessToken()).rejects.toBeInstanceOf(ReauthRequiredError);
    expect((await store.load()).tokens).toBeUndefined();
  });
});
