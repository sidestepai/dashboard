/**
 * OAuth authorization-code + PKCE flow, driven by the BFF via openid-client.
 * The browser only performs top-level navigations; the BFF holds the PKCE
 * verifier/state in memory, exchanges the code, resolves the connected
 * instance/workspace, and issues the local session.
 *
 * Routes:
 *   GET  /oauth/login    -> 302 to the Xano authorize URL (PKCE)
 *   GET  /oauth/callback -> exchange code, resolve identity, set session, 302 SPA
 *   POST /oauth/logout   -> revoke refresh token, clear store + session
 *   GET  /api/session    -> { authenticated, user?, connection? } for the SPA
 */
import { randomBytes } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import type { AppConfig } from '../config';
import { redirectUri } from '../config';
import type { AppDeps } from '../deps';
import { ReauthRequiredError, oauthErrorCode } from './tokens';
import { decodeConnection, type Connection } from './claims';
import { requireCsrfHeader } from '../security/csrf';
import type { UserInfo } from '../session/session';

function spaHome(config: AppConfig): string {
  return config.isProduction ? '/' : 'http://127.0.0.1:5173/';
}

function loginError(config: AppConfig, code: string): string {
  const base = config.isProduction ? '/' : 'http://127.0.0.1:5173/';
  return `${base}?error=${encodeURIComponent(code)}`;
}

interface Identity {
  user: UserInfo;
  connection: Connection;
}

/**
 * Resolve the connected instance/workspace (from token claims) and the user's
 * identity (from the instance meta API's auth/me). Throws ReauthRequiredError
 * when there are no usable tokens.
 */
async function resolveIdentity(deps: AppDeps): Promise<Identity> {
  const accessToken = await deps.tokens.getFreshAccessToken();
  const connection = decodeConnection(accessToken);
  if (!connection.instanceOrigin) {
    throw new Error('token has no instance audience');
  }
  const res = await deps.fetchImpl(`${connection.instanceOrigin}/api:meta/auth/me`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`auth/me failed (${res.status})`);
  const me = (await res.json()) as { id: string | number; name?: string; email?: string };
  return { user: { sub: me.id, name: me.name, email: me.email }, connection };
}

export function registerOAuthRoutes(app: Express, deps: AppDeps): void {
  // Debounce automatic re-registration to avoid tight invalid_client loops.
  let lastReRegisterAt = 0;

  app.get('/oauth/login', async (_req: Request, res: Response) => {
    try {
      const verifier = randomBytes(64).toString('base64url');
      const state = deps.pending.create(verifier);
      const url = await deps.provider.buildAuthUrl({ verifier, state });
      res.redirect(url);
    } catch {
      res.redirect(loginError(deps.config, 'registration_failed'));
    }
  });

  app.get('/oauth/callback', async (req: Request, res: Response) => {
    const { state, error } = req.query as Record<string, string>;
    if (error) {
      res.redirect(loginError(deps.config, error));
      return;
    }
    if (!state) {
      res.redirect(loginError(deps.config, 'invalid_callback'));
      return;
    }
    const verifier = deps.pending.take(state);
    if (!verifier) {
      res.redirect(loginError(deps.config, 'state_mismatch'));
      return;
    }

    // Reconstruct the full callback URL (with code/state/iss) for openid-client.
    const qIndex = req.originalUrl.indexOf('?');
    const callbackUrl = redirectUri(deps.config) + (qIndex >= 0 ? req.originalUrl.slice(qIndex) : '');

    try {
      await deps.tokens.exchangeCode(callbackUrl, { verifier, state });
    } catch (err) {
      // A revoked/expired dynamic client can't be salvaged mid-flight — reset
      // the registration and restart the flow once.
      if (oauthErrorCode(err) === 'invalid_client' && Date.now() - lastReRegisterAt > 30_000) {
        lastReRegisterAt = Date.now();
        await deps.provider.reset().catch(() => {});
        res.redirect('/oauth/login');
        return;
      }
      res.redirect(loginError(deps.config, 'exchange_failed'));
      return;
    }

    const sessionId = deps.sessions.create();
    try {
      const identity = await resolveIdentity(deps);
      deps.sessions.setProfile(sessionId, identity.user, identity.connection);
      // eslint-disable-next-line no-console
      console.log('oauth callback: token exchange + identity OK; session issued');
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('oauth callback: identity resolution failed (session still issued):', String(err));
    }
    deps.sessions.setCookie(res, sessionId);
    res.redirect(spaHome(deps.config));
  });

  app.post('/oauth/logout', requireCsrfHeader, async (req: Request, res: Response) => {
    const session = deps.sessions.fromRequest(req);
    await deps.tokens.revoke();
    await deps.store.clear();
    if (session) deps.sessions.destroy(session.id);
    deps.sessions.clearCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/session', async (req: Request, res: Response) => {
    const session = deps.sessions.fromRequest(req);
    if (!session) {
      res.json({ authenticated: false });
      return;
    }
    if (session.data.user) {
      res.json({
        authenticated: true,
        user: session.data.user,
        connection: session.data.connection ?? null,
      });
      return;
    }
    // Resolve lazily. Only a genuine re-auth condition marks the session dead —
    // a transient identity failure must NOT log the user out.
    try {
      const identity = await resolveIdentity(deps);
      deps.sessions.setProfile(session.id, identity.user, identity.connection);
      res.json({ authenticated: true, user: identity.user, connection: identity.connection });
    } catch (err) {
      if (err instanceof ReauthRequiredError) {
        deps.sessions.destroy(session.id);
        deps.sessions.clearCookie(res);
        res.json({ authenticated: false });
        return;
      }
      // eslint-disable-next-line no-console
      console.warn('/api/session: identity failed but session is valid:', String(err));
      res.json({ authenticated: true, user: null, connection: null });
    }
  });
}
