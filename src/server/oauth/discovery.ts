/**
 * RFC 8414 authorization-server discovery. The OAuth endpoints are NOT all on
 * the API origin: the `authorization_endpoint` is a hosted web page (handles
 * login + consent), while token/register/revoke/userinfo live under the API
 * issuer. Rather than hardcode these, fetch the server's own metadata from
 * `<XANO_MASTER_URL>/.well-known/oauth-authorization-server` and use what it
 * declares. This also yields the supported scope vocabulary.
 */
import type { AppConfig } from '../config';

export interface AsMetadata {
  /** OAuth issuer; also the resource/audience for master-scoped tokens. */
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
  revocation_endpoint: string;
  userinfo_endpoint: string;
  scopes_supported?: string[];
}

const WELL_KNOWN = '/.well-known/oauth-authorization-server';

/** Fallback endpoints if discovery is unreachable (assumes single-origin). */
function fallback(config: AppConfig): AsMetadata {
  const base = config.xanoMasterUrl;
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth2/authorize`,
    token_endpoint: `${base}/api:master/oauth/token`,
    registration_endpoint: `${base}/api:master/oauth/register`,
    revocation_endpoint: `${base}/api:master/oauth/revoke`,
    userinfo_endpoint: `${base}/api:master/oauth/userinfo`,
  };
}

export class Discovery {
  private cached?: AsMetadata;

  constructor(
    private readonly config: AppConfig,
    private readonly fetchImpl: typeof fetch = fetch,
    preset?: AsMetadata,
  ) {
    this.cached = preset;
  }

  /** Resolve (and cache) the AS metadata, falling back on network failure. */
  async get(): Promise<AsMetadata> {
    if (this.cached) return this.cached;
    try {
      const res = await this.fetchImpl(`${this.config.xanoMasterUrl}${WELL_KNOWN}`);
      if (!res.ok) throw new Error(`discovery failed (${res.status})`);
      const doc = (await res.json()) as Partial<AsMetadata>;
      this.cached = {
        ...fallback(this.config),
        ...pickDefined(doc),
      };
    } catch {
      // Non-fatal: fall back to single-origin conventional paths.
      this.cached = fallback(this.config);
    }
    return this.cached;
  }
}

function pickDefined(doc: Partial<AsMetadata>): Partial<AsMetadata> {
  const keys: (keyof AsMetadata)[] = [
    'issuer',
    'authorization_endpoint',
    'token_endpoint',
    'registration_endpoint',
    'revocation_endpoint',
    'userinfo_endpoint',
    'scopes_supported',
  ];
  const out: Partial<AsMetadata> = {};
  for (const k of keys) {
    if (doc[k] != null) (out as Record<string, unknown>)[k] = doc[k];
  }
  return out;
}
