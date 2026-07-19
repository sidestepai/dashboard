/**
 * OAuth protocol layer, backed by `openid-client` (OpenID-certified). Handles
 * RFC 8414 discovery, RFC 7591 dynamic client registration, PKCE, the
 * authorization-code grant, refresh, and revocation — everything the app used
 * to hand-roll. The rest of the BFF (storage, session, proxy) talks to it
 * through the small `TokenProvider` interface, which is trivially faked in
 * tests so we don't have to simulate a whole authorization server.
 */
import * as client from 'openid-client';
import type { AppConfig } from '../config';
import { redirectUri } from '../config';
import type { CredentialStore } from '../store/credentials';
import { DEFAULT_SCOPE_STRING, DEFAULT_SCOPES } from './scopes';

export const SOFTWARE_ID = 'sidestep-dashboard';

export interface RawTokens {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

export interface TokenProvider {
  /** Build the authorization URL for a login attempt (browser navigates to it). */
  buildAuthUrl(checks: { verifier: string; state: string }): Promise<string>;
  /** Exchange the callback URL's code for tokens. */
  exchange(callbackUrl: string, checks: { verifier: string; state: string }): Promise<RawTokens>;
  refresh(refreshToken: string): Promise<RawTokens>;
  revoke(refreshToken: string): Promise<void>;
  /** Drop the cached config + client registration (e.g. after invalid_client). */
  reset(): Promise<void>;
}

export class OpenIdProvider implements TokenProvider {
  private configPromise?: Promise<client.Configuration>;

  constructor(
    private readonly appConfig: AppConfig,
    private readonly store: CredentialStore,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async build(): Promise<client.Configuration> {
    const server = new URL(this.appConfig.xanoMasterUrl);
    // Allow plain-HTTP only when the target itself is http (local cloud-master).
    const options = server.protocol === 'http:'
      ? { execute: [client.allowInsecureRequests] }
      : undefined;

    let clientId = (await this.store.load()).client_id;
    if (!clientId) {
      clientId = await this.register(server);
      await this.store.saveClient(clientId, SOFTWARE_ID);
    }
    return client.discovery(
      server,
      clientId,
      { token_endpoint_auth_method: 'none' },
      client.None(),
      options,
    );
  }

  /**
   * Dynamic Client Registration done directly (not via openid-client): Xano's
   * register endpoint returns 200, but openid-client requires RFC 7591's 201,
   * and Xano reads a `scopes` array rather than the `scope` string. A plain
   * POST is both compatible and lets us declare our scopes correctly.
   */
  private async register(server: URL): Promise<string> {
    const meta = await this.fetchImpl(
      `${server.origin}/.well-known/oauth-authorization-server`,
    );
    if (!meta.ok) throw new Error(`discovery failed (${meta.status})`);
    const registrationEndpoint = (await meta.json()).registration_endpoint as string;

    const res = await this.fetchImpl(registrationEndpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_name: 'SideStep Dashboard',
        redirect_uris: [redirectUri(this.appConfig)],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        scopes: DEFAULT_SCOPES,
        token_endpoint_auth_method: 'none',
        software_id: SOFTWARE_ID,
      }),
    });
    if (!res.ok) throw new Error(`client registration failed (${res.status})`);
    const data = (await res.json()) as { client_id?: string };
    if (!data.client_id) throw new Error('registration response missing client_id');
    return data.client_id;
  }

  private config(): Promise<client.Configuration> {
    return (this.configPromise ??= this.build());
  }

  async reset(): Promise<void> {
    this.configPromise = undefined;
    await this.store.clearClient();
  }

  async buildAuthUrl({ verifier, state }: { verifier: string; state: string }): Promise<string> {
    const config = await this.config();
    const code_challenge = await client.calculatePKCECodeChallenge(verifier);
    return client
      .buildAuthorizationUrl(config, {
        redirect_uri: redirectUri(this.appConfig),
        scope: DEFAULT_SCOPE_STRING,
        code_challenge,
        code_challenge_method: 'S256',
        state,
      })
      .href;
  }

  async exchange(
    callbackUrl: string,
    checks: { verifier: string; state: string },
  ): Promise<RawTokens> {
    const config = await this.config();
    const tokens = await client.authorizationCodeGrant(config, new URL(callbackUrl), {
      pkceCodeVerifier: checks.verifier,
      expectedState: checks.state,
      // We don't request `openid`, so no ID Token is expected.
      idTokenExpected: false,
    });
    return pick(tokens);
  }

  async refresh(refreshToken: string): Promise<RawTokens> {
    const config = await this.config();
    return pick(await client.refreshTokenGrant(config, refreshToken));
  }

  async revoke(refreshToken: string): Promise<void> {
    const config = await this.config();
    await client.tokenRevocation(config, refreshToken, { token_type_hint: 'refresh_token' });
  }
}

function pick(t: {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}): RawTokens {
  return {
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_in: t.expires_in,
    scope: t.scope,
  };
}
