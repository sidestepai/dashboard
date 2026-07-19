import { describe, it, expect, afterEach, vi } from 'vitest';

/**
 * DEFAULT_SCOPES is resolved from process.env at module load, so each case
 * resets the module registry and re-imports with the env it wants.
 */
async function loadScopes(scopeEnv?: string) {
  vi.resetModules();
  if (scopeEnv === undefined) delete process.env.XANO_OAUTH_SCOPE;
  else process.env.XANO_OAUTH_SCOPE = scopeEnv;
  return import('./scopes');
}

afterEach(() => {
  delete process.env.XANO_OAUTH_SCOPE;
  vi.resetModules();
});

describe('DEFAULT_SCOPES', () => {
  it('includes offline_access plus the API, database, and content read scopes', async () => {
    const { DEFAULT_SCOPES } = await loadScopes();
    expect(DEFAULT_SCOPES).toEqual(
      expect.arrayContaining([
        'offline_access',
        'workspace:api:read',
        'workspace:database:read',
        'workspace:content:read',
      ]),
    );
  });

  it('is fully replaced by the XANO_OAUTH_SCOPE override', async () => {
    const { DEFAULT_SCOPES } = await loadScopes('offline_access workspace:read');
    expect(DEFAULT_SCOPES).toEqual(['offline_access', 'workspace:read']);
  });

  it('splits on whitespace and drops empty entries', async () => {
    const { DEFAULT_SCOPES } = await loadScopes('  offline_access   workspace:content:read  ');
    expect(DEFAULT_SCOPES).toEqual(['offline_access', 'workspace:content:read']);
  });

  it('round-trips the parsed set back to a space-joined string', async () => {
    const { DEFAULT_SCOPES, DEFAULT_SCOPE_STRING } = await loadScopes();
    expect(DEFAULT_SCOPE_STRING).toBe(DEFAULT_SCOPES.join(' '));
  });
});
