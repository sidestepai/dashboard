/**
 * Token lifecycle: authorization-code exchange, refresh with rotation, and
 * revocation. Access/refresh tokens are persisted via the credential store and
 * never returned to the browser.
 *
 * Rotation safety (plan KTD-5): refreshes are single-flighted in-process and
 * the read-modify-write is serialized through the store's cross-process lock,
 * so a rotated refresh token is never replayed (which would trigger family
 * revocation at the AS).
 */
import type { AppConfig } from '../config';
import { redirectUri } from '../config';
import type { CredentialStore, StoredTokens } from '../store/credentials';
import type { Discovery } from './discovery';

/** Refresh this many ms before the access token's absolute expiry. */
const EXPIRY_SKEW_MS = 30_000;

export class ReauthRequiredError extends Error {
  constructor(message = 'reauthentication required') {
    super(message);
  }
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope?: string;
  refresh_token?: string;
  id_token?: string;
}

export interface TokenDeps {
  config: AppConfig;
  store: CredentialStore;
  discovery: Discovery;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export class TokenManager {
  private readonly config: AppConfig;
  private readonly store: CredentialStore;
  private readonly discovery: Discovery;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private refreshInFlight: Promise<string> | null = null;

  constructor(deps: TokenDeps) {
    this.config = deps.config;
    this.store = deps.store;
    this.discovery = deps.discovery;
    this.fetchImpl = deps.fetchImpl ?? fetch;
    this.now = deps.now ?? Date.now;
  }

  private toStored(res: TokenResponse, previousRefresh?: string): StoredTokens {
    return {
      access_token: res.access_token,
      // Rotation may omit a new refresh token; fall back to the previous one.
      refresh_token: res.refresh_token ?? previousRefresh ?? '',
      expires_at: this.now() + res.expires_in * 1000,
      scope: res.scope ?? '',
    };
  }

  /** Exchange an authorization code for tokens and persist them. */
  async exchangeCode(
    code: string,
    verifier: string,
    clientId: string,
    resource?: string,
  ): Promise<StoredTokens> {
    const res = await this.post({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri(this.config),
      ...(resource ? { resource } : {}),
    });
    if ('error' in res) {
      throw new Error(`token exchange failed: ${res.error}`);
    }
    const tokens = this.toStored(res);
    await this.store.saveTokens(tokens);
    return tokens;
  }

  /**
   * Return a valid access token, refreshing (once, single-flighted) if the
   * current one is expired. Throws ReauthRequiredError when there is no usable
   * refresh path.
   */
  async getFreshAccessToken(clientId: string): Promise<string> {
    const creds = await this.store.load();
    if (!creds.tokens?.access_token) throw new ReauthRequiredError();
    if (this.now() < creds.tokens.expires_at - EXPIRY_SKEW_MS) {
      return creds.tokens.access_token;
    }
    return this.refresh(clientId);
  }

  /** Single-flight refresh: concurrent callers share one in-flight request. */
  refresh(clientId: string): Promise<string> {
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = this.doRefresh(clientId).finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  private async doRefresh(clientId: string): Promise<string> {
    // Single lock for the whole read-modify-write; uses non-locking store
    // primitives inside to avoid a nested-lock deadlock.
    return this.store.withLock(async () => {
      const creds = await this.store.load();
      const refreshToken = creds.tokens?.refresh_token;
      if (!refreshToken) throw new ReauthRequiredError();

      // Re-assert the master audience so the rotated token stays valid for
      // /api:master/* (same resource the code was granted for).
      const { issuer } = await this.discovery.get();
      const res = await this.post({
        grant_type: 'refresh_token',
        client_id: clientId,
        refresh_token: refreshToken,
        ...(issuer ? { resource: issuer } : {}),
      });
      if ('error' in res) {
        if (res.error === 'invalid_grant') {
          // Replay/expiry/revocation: drop tokens and force re-auth.
          await this.store.writeUnlocked({
            client_id: creds.client_id,
            software_id: creds.software_id,
          });
          throw new ReauthRequiredError('refresh token rejected');
        }
        throw new Error(`token refresh failed: ${res.error}`);
      }
      const rotated = this.toStored(res, refreshToken);
      await this.store.writeUnlocked({ ...creds, tokens: rotated });
      return rotated.access_token;
    });
  }

  /** Revoke the refresh token at the AS (RFC 7009). Best-effort. */
  async revoke(clientId: string): Promise<void> {
    const creds = await this.store.load();
    const refreshToken = creds.tokens?.refresh_token;
    if (!refreshToken) return;
    const { revocation_endpoint } = await this.discovery.get();
    await this.fetchImpl(revocation_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token: refreshToken,
        client_id: clientId,
        token_type_hint: 'refresh_token',
      }),
    }).catch(() => {
      /* revocation is best-effort; local clear still happens */
    });
  }

  private async post(
    body: Record<string, string>,
  ): Promise<TokenResponse | { error: string }> {
    const { token_endpoint } = await this.discovery.get();
    const res = await this.fetchImpl(token_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as
      | TokenResponse
      | { error?: string };
    if (!res.ok) {
      return { error: (json as { error?: string }).error ?? `http_${res.status}` };
    }
    return json as TokenResponse;
  }
}
