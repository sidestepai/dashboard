/**
 * The OAuth scopes this app registers for and requests. They must match: the
 * authorize endpoint validates each requested scope against the *client's own
 * registered whitelist* (not the AS-wide vocabulary), so a scope we request
 * must also be in the DCR registration.
 *
 *  - openid / profile / email  -> identity via userinfo
 *  - offline_access            -> refresh token
 *  - master:read               -> read master data (e.g. the instance list)
 *
 * Override the whole set with the XANO_OAUTH_SCOPE env var (space-separated).
 */
const DEFAULT = 'openid profile email offline_access master:read';

export const DEFAULT_SCOPES: string[] = (process.env.XANO_OAUTH_SCOPE ?? DEFAULT)
  .split(/\s+/)
  .filter(Boolean);

export const DEFAULT_SCOPE_STRING = DEFAULT_SCOPES.join(' ');
