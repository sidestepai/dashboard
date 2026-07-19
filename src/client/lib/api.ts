/**
 * Thin fetch wrapper for the local BFF. Same-origin in prod, via the Vite proxy
 * in dev, so requests carry the session cookie automatically. The browser holds
 * no Xano tokens — there is nothing to attach here but the CSRF header.
 */

/** Custom header the BFF requires on state-changing routes (CSRF defense). */
const CSRF_HEADERS = { 'x-sidestep': '1' } as const;

/** Thrown when the BFF signals the session is dead and re-auth is needed. */
export class ReauthError extends Error {
  constructor() {
    super('reauth_required');
  }
}

/** Thrown for a non-OK response, carrying the HTTP status so callers can react
 * to it (e.g. 403 → insufficient scope) without sniffing the message. */
export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`request failed (${status})`);
    this.name = 'ApiError';
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (body.error === 'reauth_required') throw new ReauthError();
  }
  if (!res.ok) {
    throw new ApiError(res.status);
  }
  return (await res.json()) as T;
}

export async function apiGet<T>(path: string): Promise<T> {
  return parse<T>(await fetch(path, { credentials: 'include' }));
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return parse<T>(
    await fetch(path, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', ...CSRF_HEADERS },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

/** Proxied instance meta-API GET (forwarded by the BFF with the token attached). */
export function instanceGet<T>(path: string): Promise<T> {
  return apiGet<T>(`/api/instance/${path.replace(/^\/+/, '')}`);
}

/**
 * Proxied instance meta-API POST. Reserved for read-only endpoints that take a
 * body (the deferred `table/{id}/content/search` filter/sort slice); forwarded
 * by the BFF with the token and CSRF header attached.
 */
export function instancePost<T>(path: string, body?: unknown): Promise<T> {
  return apiPost<T>(`/api/instance/${path.replace(/^\/+/, '')}`, body);
}
