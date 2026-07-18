/**
 * OAuth scopes this app registers for and requests. The token is instance-
 * scoped (the user selects an instance at consent); identity comes from the
 * instance's `api:meta/auth/me`, so we don't need the OIDC identity scopes.
 *
 *  - offline_access -> refresh token
 *  - workspace:read -> read the selected instance's workspaces
 *
 * Override the whole set with the XANO_OAUTH_SCOPE env var (space-separated).
 */
const DEFAULT = 'offline_access workspace:read';

export const DEFAULT_SCOPES: string[] = (process.env.XANO_OAUTH_SCOPE ?? DEFAULT)
  .split(/\s+/)
  .filter(Boolean);

export const DEFAULT_SCOPE_STRING = DEFAULT_SCOPES.join(' ');
