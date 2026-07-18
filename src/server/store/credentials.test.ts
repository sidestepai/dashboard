import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileCredentialStore, type StoredTokens } from './credentials';

const tokens = (overrides: Partial<StoredTokens> = {}): StoredTokens => ({
  access_token: 'at',
  refresh_token: 'rt',
  expires_at: Date.now() + 3600_000,
  scope: 'openid',
  ...overrides,
});

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('FileCredentialStore', () => {
  let dir: string;
  let store: FileCredentialStore;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sidestep-test-'));
    store = new FileCredentialStore(dir);
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('returns empty credentials on a fresh machine', async () => {
    expect(await store.load()).toEqual({});
  });

  it('round-trips the client_id and software_id', async () => {
    await store.saveClient('client-123', 'sidestep-dashboard');
    const c = await store.load();
    expect(c.client_id).toBe('client-123');
    expect(c.software_id).toBe('sidestep-dashboard');
  });

  it('writes the file 0600 and the dir 0700', async () => {
    await store.saveTokens(tokens());
    const fileStat = await fs.stat(path.join(dir, 'credentials.json'));
    const dirStat = await fs.stat(dir);
    expect(fileStat.mode & 0o777).toBe(0o600);
    expect(dirStat.mode & 0o777).toBe(0o700);
  });

  it('persists tokens across a new store instance (restart)', async () => {
    await store.saveTokens(tokens({ access_token: 'persisted' }));
    const reopened = new FileCredentialStore(dir);
    expect((await reopened.load()).tokens?.access_token).toBe('persisted');
  });

  it('leaves a valid file with no leftover temp files after write', async () => {
    await store.saveTokens(tokens());
    const entries = await fs.readdir(dir);
    expect(entries.some((e) => e.endsWith('.tmp'))).toBe(false);
    const raw = await fs.readFile(path.join(dir, 'credentials.json'), 'utf8');
    expect(() => JSON.parse(raw)).not.toThrow();
  });

  it('treats a corrupt file as signed-out instead of throwing', async () => {
    await fs.writeFile(path.join(dir, 'credentials.json'), '{ not json', {
      mode: 0o600,
    });
    expect(await store.load()).toEqual({});
  });

  it('repairs loosened permissions on read', async () => {
    await store.saveTokens(tokens());
    const file = path.join(dir, 'credentials.json');
    await fs.chmod(file, 0o644);
    await store.load();
    const st = await fs.stat(file);
    expect(st.mode & 0o777).toBe(0o600);
  });

  it('serializes concurrent withLock cycles (no overlap, no lost update)', async () => {
    let active = 0;
    let maxActive = 0;
    const op = () =>
      store.withLock(async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await delay(25);
        active -= 1;
      });
    await Promise.all([op(), op(), op()]);
    expect(maxActive).toBe(1);
  });

  it('clear() drops tokens but keeps the client registration', async () => {
    await store.saveClient('client-123', 'sidestep-dashboard');
    await store.saveTokens(tokens());
    await store.clear();
    const c = await store.load();
    expect(c.tokens).toBeUndefined();
    expect(c.client_id).toBe('client-123');
  });
});
