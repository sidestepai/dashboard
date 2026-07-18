/**
 * Authenticated API proxy. Forwards `/api/xano/<path>` to the corresponding
 * `api:master/<path>` endpoint with the current access token attached, so the
 * browser makes authenticated Xano calls without ever holding a token.
 *
 * On a 401 from Xano it refreshes once and retries; if refresh fails, it clears
 * the session and returns `reauth_required` so the SPA bounces to login.
 */
import type { Express, Request, Response } from 'express';
import { masterUrl } from '../xano';
import type { AppDeps } from '../deps';
import { requireAuth } from '../session/middleware';
import { ReauthRequiredError } from '../oauth/tokens';
import { CSRF_HEADER } from '../security/csrf';

const SAFE_METHODS = new Set(['GET', 'HEAD']);

export function registerApiRoutes(app: Express, deps: AppDeps): void {
  app.use('/api/xano', requireAuth(deps.sessions), async (req: Request, res: Response) => {
    // State-changing proxied calls require the custom CSRF header.
    if (!SAFE_METHODS.has(req.method) && req.get(CSRF_HEADER) !== '1') {
      res.status(403).json({ error: 'missing_csrf_header' });
      return;
    }

    const clientId = (await deps.store.load()).client_id;
    if (!clientId) {
      failReauth(deps, res);
      return;
    }

    // req.url is the path after the /api/xano mount, including query string.
    // Path traversal can't escape api:master here: Express normalizes decoded
    // `..` to a non-matching route (404), and any residual percent-encoding is
    // forwarded to Xano literally rather than decoded to a traversal.
    const targetPath = req.url.replace(/^\/+/, '');
    const url = masterUrl(deps.config, targetPath);
    const hasBody = !SAFE_METHODS.has(req.method) && req.body != null;
    const body = hasBody ? JSON.stringify(req.body) : undefined;

    const call = async (token: string): Promise<globalThis.Response> =>
      deps.fetchImpl(url, {
        method: req.method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(hasBody ? { 'content-type': 'application/json' } : {}),
        },
        body,
      });

    try {
      let token = await deps.tokens.getFreshAccessToken(clientId);
      let upstream = await call(token);

      // Access token rejected despite our freshness check: refresh once, retry.
      if (upstream.status === 401) {
        token = await deps.tokens.refresh(clientId);
        upstream = await call(token);
      }

      const text = await upstream.text();
      res
        .status(upstream.status)
        .set('content-type', upstream.headers.get('content-type') ?? 'application/json')
        .send(text);
    } catch (err) {
      if (err instanceof ReauthRequiredError) {
        failReauth(deps, res);
        return;
      }
      res.status(502).json({ error: 'upstream_error' });
    }
  });
}

function failReauth(deps: AppDeps, res: Response): void {
  const sessionId = (res.locals as { sessionId?: string }).sessionId;
  if (sessionId) deps.sessions.destroy(sessionId);
  deps.sessions.clearCookie(res);
  res.status(401).json({ error: 'reauth_required' });
}
