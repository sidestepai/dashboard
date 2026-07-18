/**
 * Resolves and validates BFF configuration from the environment. Fails fast
 * with a descriptive message so a misconfigured target surfaces at boot rather
 * than as an opaque request failure later.
 */

export type StoreMode = 'file';

export interface AppConfig {
  /** Base origin of the Xano master OAuth server, no trailing slash. */
  xanoMasterUrl: string;
  /** Fixed loopback port the BFF listens on; also the registered redirect port. */
  appPort: number;
  /** Credential storage backend. */
  storeMode: StoreMode;
  /** Secret used to sign the session cookie (random per-process if unset). */
  sessionSecret: string;
  /** True when serving the built SPA from disk (production single-process). */
  isProduction: boolean;
}

export class ConfigError extends Error {}

function parseUrl(raw: string | undefined): string {
  const value = (raw ?? 'https://app.xano.com').trim();
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new ConfigError(
      `XANO_MASTER_URL is not a valid URL: ${JSON.stringify(raw)}`,
    );
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ConfigError(
      `XANO_MASTER_URL must be an http(s) URL, got ${parsed.protocol}`,
    );
  }
  // Normalize: strip any trailing slash so callers concatenate predictably.
  return value.replace(/\/+$/, '');
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return 4000;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError(
      `APP_PORT must be an integer between 1 and 65535, got ${JSON.stringify(raw)}`,
    );
  }
  return port;
}

function parseStoreMode(raw: string | undefined): StoreMode {
  const value = (raw ?? 'file').trim().toLowerCase();
  if (value !== 'file') {
    throw new ConfigError(
      `SIDESTEP_STORE_MODE must be 'file' (got ${JSON.stringify(raw)})`,
    );
  }
  return 'file';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    xanoMasterUrl: parseUrl(env.XANO_MASTER_URL),
    appPort: parsePort(env.APP_PORT),
    storeMode: parseStoreMode(env.SIDESTEP_STORE_MODE),
    sessionSecret:
      env.SIDESTEP_SESSION_SECRET?.trim() ||
      // Random fallback: sessions are single-machine and short-lived, so a
      // per-process secret is acceptable (a BFF restart simply forces re-login).
      crypto.randomUUID() + crypto.randomUUID(),
    isProduction: env.NODE_ENV === 'production',
  };
}

/** The loopback redirect URI registered with Xano for this install. */
export function redirectUri(config: AppConfig): string {
  return `http://127.0.0.1:${config.appPort}/oauth/callback`;
}
