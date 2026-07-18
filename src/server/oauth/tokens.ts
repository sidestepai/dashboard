/**
 * Token lifecycle: stores the token set on disk, keeps a valid access token
 * available (refresh with rotation, single-flighted), and revokes on logout.
 * The OAuth protocol itself is delegated to the TokenProvider (openid-client);
 * this class owns persistence and freshness, which are the app's concerns.
 */
import type { CredentialStore, StoredTokens } from '../store/credentials';
import type { RawTokens, TokenProvider } from './provider';

/** Refresh this many ms before the access token's absolute expiry. */
const EXPIRY_SKEW_MS = 30_000;
/** Fallback lifetime if the server omits expires_in. */
const DEFAULT_EXPIRES_IN = 3600;

export class ReauthRequiredError extends Error {
  constructor(message = 'reauthentication required') {
    super(message);
  }
}

/** Extract the OAuth error code from an openid-client error, if any. */
export function oauthErrorCode(err: unknown): string | undefined {
  if (err && typeof err === 'object' && 'error' in err) {
    const code = (err as { error?: unknown }).error;
    if (typeof code === 'string') return code;
  }
  return undefined;
}

export interface TokenDeps {
  store: CredentialStore;
  provider: TokenProvider;
  now?: () => number;
}

export class TokenManager {
  private readonly store: CredentialStore;
  private readonly provider: TokenProvider;
  private readonly now: () => number;
  private refreshInFlight: Promise<string> | null = null;

  constructor(deps: TokenDeps) {
    this.store = deps.store;
    this.provider = deps.provider;
    this.now = deps.now ?? Date.now;
  }

  private toStored(raw: RawTokens, previousRefresh?: string): StoredTokens {
    return {
      access_token: raw.access_token,
      refresh_token: raw.refresh_token ?? previousRefresh ?? '',
      expires_at: this.now() + (raw.expires_in ?? DEFAULT_EXPIRES_IN) * 1000,
      scope: raw.scope ?? '',
    };
  }

  /** Exchange the callback for tokens and persist them. */
  async exchangeCode(
    callbackUrl: string,
    checks: { verifier: string; state: string },
  ): Promise<StoredTokens> {
    const raw = await this.provider.exchange(callbackUrl, checks);
    const tokens = this.toStored(raw);
    await this.store.saveTokens(tokens);
    return tokens;
  }

  /** Return a valid access token, refreshing once (single-flighted) if expired. */
  async getFreshAccessToken(): Promise<string> {
    const creds = await this.store.load();
    if (!creds.tokens?.access_token) throw new ReauthRequiredError();
    if (this.now() < creds.tokens.expires_at - EXPIRY_SKEW_MS) {
      return creds.tokens.access_token;
    }
    return this.refresh();
  }

  /** Single-flight refresh: concurrent callers share one in-flight request. */
  refresh(): Promise<string> {
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = this.doRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  private async doRefresh(): Promise<string> {
    return this.store.withLock(async () => {
      const creds = await this.store.load();
      const refreshToken = creds.tokens?.refresh_token;
      if (!refreshToken) throw new ReauthRequiredError();

      let raw: RawTokens;
      try {
        raw = await this.provider.refresh(refreshToken);
      } catch (err) {
        if (oauthErrorCode(err) === 'invalid_grant') {
          // Replay/expiry/revocation: drop tokens and force re-auth.
          await this.store.writeUnlocked({
            client_id: creds.client_id,
            software_id: creds.software_id,
          });
          throw new ReauthRequiredError('refresh token rejected');
        }
        throw err;
      }
      const rotated = this.toStored(raw, refreshToken);
      await this.store.writeUnlocked({ ...creds, tokens: rotated });
      return rotated.access_token;
    });
  }

  /** Revoke the refresh token at the AS (best-effort). */
  async revoke(): Promise<void> {
    const refreshToken = (await this.store.load()).tokens?.refresh_token;
    if (!refreshToken) return;
    await this.provider.revoke(refreshToken).catch(() => {
      /* best-effort; local clear still happens */
    });
  }
}
