/**
 * Dynamic Client Registration (RFC 7591). Registers this install as a public
 * OAuth client once, persists the minted client_id, and reuses it thereafter.
 *
 * The client_id varies per install; `software_id` is the stable identifier for
 * "the xanots dashboard" across all installs (RFC 7591 §2). On loss or an
 * `invalid_client` rejection, `reRegister` mints a fresh one — callers guard
 * against re-register loops (see the OAuth flow's single-retry).
 */
import type { AppConfig } from '../config';
import { redirectUri } from '../config';
import type { CredentialStore } from '../store/credentials';
import type { Discovery } from './discovery';
import { DEFAULT_SCOPES } from './scopes';

export const SOFTWARE_ID = 'xanots-dashboard';
const SOFTWARE_VERSION = '0.1.0';

export class DcrError extends Error {}
export class DcrRateLimitedError extends DcrError {
  constructor() {
    super('OAuth client registration is rate limited; try again shortly');
  }
}

export interface DcrDeps {
  config: AppConfig;
  store: CredentialStore;
  discovery: Discovery;
  fetchImpl?: typeof fetch;
  /** Injectable delay for backoff (real timers in prod, no-op in tests). */
  sleep?: (ms: number) => Promise<void>;
  /** Max registration attempts when rate limited. */
  maxAttempts?: number;
}

function registrationPayload(config: AppConfig) {
  return {
    client_name: 'xanots dashboard',
    software_id: SOFTWARE_ID,
    software_version: SOFTWARE_VERSION,
    redirect_uris: [redirectUri(config)],
    client_type: 'public',
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    // Register the scopes we'll request: authorize validates requested scopes
    // against this client whitelist, so they must be declared here.
    scopes: DEFAULT_SCOPES,
    token_endpoint_auth_method: 'none',
    client_uri: `http://127.0.0.1:${config.appPort}`,
  };
}

async function register(deps: DcrDeps): Promise<string> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const maxAttempts = deps.maxAttempts ?? 3;
  const { registration_endpoint: url } = await deps.discovery.get();

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(registrationPayload(deps.config)),
    });

    if (res.status === 429) {
      if (attempt === maxAttempts) throw new DcrRateLimitedError();
      // Exponential backoff with jitter (bounded by maxAttempts).
      await sleep(200 * 2 ** (attempt - 1) + Math.floor(Math.random() * 100));
      continue;
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new DcrError(`client registration failed (${res.status}): ${body}`);
    }

    const data = (await res.json()) as { client_id?: string };
    if (!data.client_id) {
      throw new DcrError('client registration response missing client_id');
    }
    await deps.store.saveClient(data.client_id, SOFTWARE_ID);
    return data.client_id;
  }
  // Unreachable (loop either returns or throws), but satisfies the type.
  throw new DcrRateLimitedError();
}

/** Return the stored client_id, registering once if none exists. */
export async function ensureClient(deps: DcrDeps): Promise<string> {
  const existing = (await deps.store.load()).client_id;
  if (existing) return existing;
  return register(deps);
}

/**
 * Discard the stored client_id and register a fresh one. Registers exactly
 * once per call — it does not loop; the caller decides whether to retry the
 * dependent flow after a successful re-registration.
 */
export async function reRegister(deps: DcrDeps): Promise<string> {
  // Drop the stale client identity so a failed re-registration doesn't leave
  // an invalid client_id behind for the next boot. Token material is kept.
  await deps.store.clearClient();
  return register(deps);
}
