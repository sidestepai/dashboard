import { describe, it, expect } from 'vitest';
import { decodeConnection } from './claims';

function jwt(claims: Record<string, unknown>): string {
  const h = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${h}.${p}.`;
}

describe('decodeConnection', () => {
  it('extracts instance/workspace/role from an instance-scoped token', () => {
    const c = decodeConnection(
      jwt({
        aud: 'https://inst.xano.io',
        sub: 42,
        'xano:instance_id': 6670,
        'xano:workspace_id': 3,
        'xano:workspace': 'ws-guid',
        'xano:role': 'owner',
      }),
    );
    expect(c.instanceOrigin).toBe('https://inst.xano.io');
    expect(c.instanceId).toBe(6670);
    expect(c.workspaceId).toBe(3);
    expect(c.workspaceGuid).toBe('ws-guid');
    expect(c.role).toBe('owner');
    expect(c.sub).toBe('42');
  });

  it('takes the first audience when aud is an array', () => {
    expect(decodeConnection(jwt({ aud: ['https://a.xano.io', 'https://b'] })).instanceOrigin).toBe(
      'https://a.xano.io',
    );
  });

  it('returns empty fields for a malformed token', () => {
    expect(decodeConnection('not-a-jwt').instanceOrigin).toBeNull();
    expect(decodeConnection('a.b.c').instanceId).toBeNull();
  });
});
