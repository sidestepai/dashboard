/**
 * In-memory store for pending authorization attempts. Holds the PKCE verifier
 * between `/oauth/login` and `/oauth/callback`. The opaque entry id doubles as
 * the OAuth `state` parameter: it round-trips through the AS and is validated on
 * callback, giving CSRF protection and verifier lookup in one. Entries are
 * single-use and short-lived (~10 min) and never touch disk.
 */
import { randomBytes } from 'node:crypto';

interface PendingAuth {
  verifier: string;
  createdAt: number;
}

const TTL_MS = 10 * 60 * 1000;

export class PendingAuthStore {
  private readonly entries = new Map<string, PendingAuth>();
  private readonly ttl: number;
  private readonly now: () => number;

  constructor(opts: { ttlMs?: number; now?: () => number } = {}) {
    this.ttl = opts.ttlMs ?? TTL_MS;
    this.now = opts.now ?? Date.now;
  }

  /** Store a verifier and return the state id to send to the AS. */
  create(verifier: string): string {
    this.sweep();
    const state = randomBytes(16).toString('base64url');
    this.entries.set(state, { verifier, createdAt: this.now() });
    return state;
  }

  /** Drop expired entries so abandoned login attempts don't accumulate. */
  private sweep(): void {
    const cutoff = this.now() - this.ttl;
    for (const [state, entry] of this.entries) {
      if (entry.createdAt <= cutoff) this.entries.delete(state);
    }
  }

  /** Consume (single-use) the verifier for a state, if present and unexpired. */
  take(state: string): string | null {
    const entry = this.entries.get(state);
    if (!entry) return null;
    this.entries.delete(state);
    if (this.now() - entry.createdAt > this.ttl) return null;
    return entry.verifier;
  }
}
