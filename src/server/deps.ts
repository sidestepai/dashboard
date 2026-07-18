/**
 * Shared server dependencies, constructed once and threaded through the app
 * factory and route registrars. Tests build this with a stubbed `fetchImpl` to
 * drive the OAuth flow without a network.
 */
import type { AppConfig } from './config';
import { FileCredentialStore, type CredentialStore } from './store/credentials';
import { SessionManager } from './session/session';
import { PendingAuthStore } from './oauth/pending';
import { TokenManager } from './oauth/tokens';
import { Discovery } from './oauth/discovery';

export interface AppDeps {
  config: AppConfig;
  store: CredentialStore;
  sessions: SessionManager;
  pending: PendingAuthStore;
  tokens: TokenManager;
  discovery: Discovery;
  /** Injected HTTP client (defaults to global fetch); used by DCR + proxy. */
  fetchImpl: typeof fetch;
}

export function buildDeps(
  config: AppConfig,
  overrides: Partial<AppDeps> = {},
): AppDeps {
  const fetchImpl = overrides.fetchImpl ?? fetch;
  const store = overrides.store ?? new FileCredentialStore();
  const discovery = overrides.discovery ?? new Discovery(config, fetchImpl);
  return {
    config,
    store,
    fetchImpl,
    discovery,
    sessions: overrides.sessions ?? new SessionManager(config.sessionSecret),
    pending: overrides.pending ?? new PendingAuthStore(),
    tokens:
      overrides.tokens ?? new TokenManager({ config, store, fetchImpl, discovery }),
  };
}
