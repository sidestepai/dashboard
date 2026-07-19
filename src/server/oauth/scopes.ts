/**
 * OAuth scopes this app registers for and requests. The token is instance-
 * scoped (the user selects an instance at consent); identity comes from the
 * instance's `api:meta/auth/me`, so we don't need the OIDC identity scopes.
 *
 *  - offline_access          -> refresh token
 *  - workspace:read          -> list the selected instance's workspaces
 *  - workspace:api:read      -> read API groups + APIs (verb, auth state, inputs)
 *  - workspace:database:read -> read tables + their schema
 *  - workspace:content:read  -> browse table row content (read-only)
 *
 * The meta API enforces these per-endpoint (`mvp:require_scope`), so the read-
 * only object browser needs the three granular read scopes above in addition to
 * `workspace:read`. The exact scope vocabulary is the server's
 * (`OauthAsMetadata::scopesSupported()`); adjust here if a target advertises
 * different strings.
 *
 * Note: the scope set is baked into the registered client (see `provider.ts`
 * `register()`), so *widening* scopes on an existing install requires a fresh
 * client registration + consent — sign out (which clears the stored client) and
 * back in, or delete `~/.sidestep/credentials.json`.
 *
 * Override the whole set with the XANO_OAUTH_SCOPE env var (space-separated).
 */
const DEFAULT = [
  'offline_access',
  'workspace:read',
  'workspace:api:read',
  'workspace:database:read',
  'workspace:content:read',
].join(' ');

export const DEFAULT_SCOPES: string[] = (process.env.XANO_OAUTH_SCOPE ?? DEFAULT)
  .split(/\s+/)
  .filter(Boolean);

export const DEFAULT_SCOPE_STRING = DEFAULT_SCOPES.join(' ');
