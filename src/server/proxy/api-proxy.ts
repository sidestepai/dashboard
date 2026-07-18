/**
 * Authenticated instance-API proxy. Forwards `/api/instance/<path>` to the
 * connected instance's meta API (`<instance-origin>/api:meta/<path>`) with the
 * access token attached, so the browser makes authenticated Xano calls without
 * ever holding a token. The instance origin comes from the token's `aud` claim.
 *
 * On a 401 from the instance it refreshes once and retries; if refresh fails it
 * clears the session and returns `reauth_required`.
 */
import type { Express, Request, Response } from 'express';
import type { AppDeps } from '../deps';
import { requireAuth } from '../session/middleware';
import { ReauthRequiredError } from '../oauth/tokens';
import { decodeConnection } from '../oauth/claims';
import { CSRF_HEADER } from '../security/csrf';

const SAFE_METHODS = new Set(['GET', 'HEAD']);

export function registerApiRoutes(app: Express, deps: AppDeps): void {
  app.use('/api/instance', requireAuth(deps.sessions), async (req: Request, res: Response) => {
    if (!SAFE_METHODS.has(req.method) && req.get(CSRF_HEADER) !== '1') {
      res.status(403).json({ error: 'missing_csrf_header' });
      return;
    }

    const hasBody = !SAFE_METHODS.has(req.method) && req.body != null;
    const body = hasBody ? JSON.stringify(req.body) : undefined;
    // req.url is the path after the /api/instance mount, incl. query string.
    const targetPath = req.url.replace(/^\/+/, '');

    const call = async (token: string): Promise<globalThis.Response> => {
      const origin = decodeConnection(token).instanceOrigin;
      if (!origin) throw new ReauthRequiredError('token has no instance audience');
      return deps.fetchImpl(`${origin}/api:meta/${targetPath}`, {
        method: req.method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(hasBody ? { 'content-type': 'application/json' } : {}),
        },
        body,
      });
    };

    try {
      let token = await deps.tokens.getFreshAccessToken();
      let upstream = await call(token);
      if (upstream.status === 401) {
        token = await deps.tokens.refresh();
        upstream = await call(token);
      }
      const text = await upstream.text();
      res
        .status(upstream.status)
        .set('content-type', upstream.headers.get('content-type') ?? 'application/json')
        .send(text);
    } catch (err) {
      if (err instanceof ReauthRequiredError) {
        const sessionId = (res.locals as { sessionId?: string }).sessionId;
        if (sessionId) deps.sessions.destroy(sessionId);
        deps.sessions.clearCookie(res);
        res.status(401).json({ error: 'reauth_required' });
        return;
      }
      res.status(502).json({ error: 'upstream_error' });
    }
  });
}
