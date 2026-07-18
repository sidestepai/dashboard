/**
 * Reads the Xano-specific claims out of an instance-scoped access token. The
 * token is an `at+jwt` we received from the token endpoint over TLS; we decode
 * (without re-verifying — the instance API verifies it) purely to show the
 * connected instance/workspace. `aud` is the instance's API origin.
 */
export interface Connection {
  /** Instance API origin (token `aud`) — the base for proxied calls. */
  instanceOrigin: string | null;
  instanceId: number | null;
  workspaceId: number | null;
  workspaceGuid: string | null;
  role: string | null;
  sub: string | null;
}

const EMPTY: Connection = {
  instanceOrigin: null,
  instanceId: null,
  workspaceId: null,
  workspaceGuid: null,
  role: null,
  sub: null,
};

export function decodeConnection(accessToken: string): Connection {
  const parts = accessToken.split('.');
  if (parts.length !== 3) return EMPTY;
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return EMPTY;
  }
  const aud = payload.aud;
  return {
    instanceOrigin: typeof aud === 'string' ? aud : Array.isArray(aud) ? String(aud[0]) : null,
    instanceId: numeric(payload['xano:instance_id']),
    workspaceId: numeric(payload['xano:workspace_id']),
    workspaceGuid: str(payload['xano:workspace']),
    role: str(payload['xano:role']),
    sub: str(payload.sub),
  };
}

function numeric(v: unknown): number | null {
  return typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? Number(v) : null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' ? v : v == null ? null : String(v);
}
