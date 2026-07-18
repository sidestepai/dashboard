/**
 * Shared server dependencies, constructed once and threaded through the app
 * factory and route registrars. Tests build this with a fake TokenProvider to
 * drive the OAuth flow without a network or a real authorization server.
 */
import type { AppConfig } from './config';
import { FileCredentialStore, type CredentialStore } from './store/credentials';
import { SessionManager } from './session/session';
import { PendingAuthStore } from './oauth/pending';
import { TokenManager } from './oauth/tokens';
import { OpenIdProvider, type TokenProvider } from './oauth/provider';

export interface AppDeps {
  config: AppConfig;
  store: CredentialStore;
  sessions: SessionManager;
  pending: PendingAuthStore;
  provider: TokenProvider;
  tokens: TokenManager;
  /** HTTP client for the instance API proxy + auth/me (defaults to fetch). */
  fetchImpl: typeof fetch;
}

export function buildDeps(
  config: AppConfig,
  overrides: Partial<AppDeps> = {},
): AppDeps {
  const store = overrides.store ?? new FileCredentialStore();
  const provider = overrides.provider ?? new OpenIdProvider(config, store);
  return {
    config,
    store,
    provider,
    fetchImpl: overrides.fetchImpl ?? fetch,
    sessions: overrides.sessions ?? new SessionManager(config.sessionSecret),
    pending: overrides.pending ?? new PendingAuthStore(),
    tokens: overrides.tokens ?? new TokenManager({ store, provider }),
  };
}
