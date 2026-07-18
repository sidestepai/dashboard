/**
 * Local credential store. Persists the DCR client_id and the OAuth token set on
 * disk so the developer stays signed in across restarts.
 *
 * Security posture (see plan KTD-6):
 *  - Directory created 0700, file created 0600, perms set atomically and
 *    re-verified/repaired on every read.
 *  - Writes are atomic (temp file in the same dir -> fchmod -> rename) so a
 *    crash never leaves a truncated file.
 *  - Read-modify-write is serialized through an in-process mutex AND a
 *    cross-process advisory lock, so a second `sidestep` process can't replay a
 *    rotated refresh token.
 *
 * The `CredentialStore` interface is the seam an OS-keychain backend can drop
 * into later without touching callers.
 */
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import lockfile from 'proper-lockfile';

export interface StoredTokens {
  access_token: string;
  refresh_token: string;
  /** Absolute expiry as epoch milliseconds. */
  expires_at: number;
  scope: string;
}

export interface Credentials {
  client_id?: string;
  software_id?: string;
  tokens?: StoredTokens;
  updated_at?: string;
}

export interface CredentialStore {
  load(): Promise<Credentials>;
  saveClient(client_id: string, software_id: string): Promise<void>;
  saveTokens(tokens: StoredTokens): Promise<void>;
  /** Remove the stored client registration (e.g. after `invalid_client`). */
  clearClient(): Promise<void>;
  clear(): Promise<void>;
  /** Non-locking atomic write of a full credential document. Callers that need
   *  a read-modify-write cycle wrap `load()` + `writeUnlocked()` in `withLock`. */
  writeUnlocked(creds: Credentials): Promise<void>;
  /** Serialize a read-modify-write cycle across processes and callers. */
  withLock<T>(fn: () => Promise<T>): Promise<T>;
}

const FILE_MODE = 0o600;
const DIR_MODE = 0o700;

export class FileCredentialStore implements CredentialStore {
  private readonly dir: string;
  private readonly file: string;
  private readonly lockPath: string;
  /** In-process mutex chain; complements the cross-process file lock. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(baseDir: string = path.join(os.homedir(), '.sidestep')) {
    this.dir = baseDir;
    this.file = path.join(baseDir, 'credentials.json');
    this.lockPath = path.join(baseDir, 'lock');
  }

  private async ensureDir(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true, mode: DIR_MODE });
    // mkdir's mode is subject to umask; enforce it explicitly.
    await fs.chmod(this.dir, DIR_MODE).catch(() => {});
  }

  async load(): Promise<Credentials> {
    let raw: string;
    try {
      raw = await fs.readFile(this.file, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw err;
    }
    // Repair loosened permissions on read.
    try {
      const st = await fs.stat(this.file);
      if ((st.mode & 0o777) !== FILE_MODE) {
        await fs.chmod(this.file, FILE_MODE);
      }
    } catch {
      /* best-effort */
    }
    try {
      return JSON.parse(raw) as Credentials;
    } catch {
      // Corrupt file: treat as "no credentials" so the app falls back to
      // re-auth rather than crashing. Do not delete it — leave for inspection.
      // eslint-disable-next-line no-console
      console.warn(`sidestep: ${this.file} is corrupt; treating as signed-out`);
      return {};
    }
  }

  private async writeAtomic(data: Credentials): Promise<void> {
    await this.ensureDir();
    const tmp = path.join(
      this.dir,
      `.credentials.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`,
    );
    const fh = await fs.open(tmp, 'w', FILE_MODE);
    try {
      await fh.writeFile(JSON.stringify(data, null, 2));
      await fh.chmod(FILE_MODE);
    } finally {
      await fh.close();
    }
    await fs.rename(tmp, this.file);
  }

  async writeUnlocked(creds: Credentials): Promise<void> {
    await this.writeAtomic({ ...creds, updated_at: new Date().toISOString() });
  }

  private async merge(patch: Partial<Credentials>): Promise<void> {
    const current = await this.load();
    await this.writeAtomic({
      ...current,
      ...patch,
      updated_at: new Date().toISOString(),
    });
  }

  async saveClient(client_id: string, software_id: string): Promise<void> {
    await this.withLock(() => this.merge({ client_id, software_id }));
  }

  async saveTokens(tokens: StoredTokens): Promise<void> {
    await this.withLock(() => this.merge({ tokens }));
  }

  async clearClient(): Promise<void> {
    await this.withLock(async () => {
      const current = await this.load();
      await this.writeAtomic({
        software_id: current.software_id,
        tokens: current.tokens,
        updated_at: new Date().toISOString(),
      });
    });
  }

  async clear(): Promise<void> {
    await this.withLock(async () => {
      const current = await this.load();
      // Drop token material; keep the client registration so we don't have to
      // re-register on the next sign-in.
      await this.writeAtomic({
        client_id: current.client_id,
        software_id: current.software_id,
        updated_at: new Date().toISOString(),
      });
    });
  }

  async withLock<T>(fn: () => Promise<T>): Promise<T> {
    // Chain on the in-process queue first, then take the cross-process lock.
    const run = this.queue.then(async () => {
      await this.ensureDir();
      const release = await lockfile.lock(this.lockPath, {
        realpath: false,
        retries: { retries: 50, minTimeout: 20, maxTimeout: 200 },
        stale: 10_000,
      });
      try {
        return await fn();
      } finally {
        await release();
      }
    });
    // Keep the queue alive regardless of this run's outcome.
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
