/**
 * OAuth authorization-code + PKCE flow, driven by the BFF. The browser only
 * ever performs top-level navigations here; the BFF holds the verifier/state in
 * memory, exchanges the code, and issues the local session.
 *
 * Routes:
 *   GET  /oauth/login    -> 302 to the Xano authorize URL (with PKCE)
 *   GET  /oauth/callback -> validate state, exchange code, set session, 302 SPA
 *   POST /oauth/logout   -> revoke refresh token, clear store + session
 *   GET  /api/session    -> { authenticated, user? } for the SPA
 */
import type { Express, Request, Response } from 'express';
import type { AppConfig } from '../config';
import { redirectUri } from '../config';
import type { AppDeps } from '../deps';
import { randomBase64Url, s256Challenge } from './pkce';
import { ensureClient, reRegister } from './dcr';
import { ReauthRequiredError } from './tokens';
import { requireCsrfHeader } from '../security/csrf';
import { DEFAULT_SCOPE_STRING } from './scopes';
import type { UserInfo } from '../session/session';

const DEFAULT_SCOPE = DEFAULT_SCOPE_STRING;
// Optional explicit override; otherwise the resource defaults to the issuer
// (the master API audience) so tokens are minted for the master, not an
// instance. Without a master-audience token, /api:master/* rejects it.
const RESOURCE_OVERRIDE = process.env.XANO_OAUTH_RESOURCE ?? '';

/** Where to send the browser after a successful login. */
function spaHome(config: AppConfig): string {
  return config.isProduction ? '/' : 'http://127.0.0.1:5173/';
}

function loginError(config: AppConfig, code: string): string {
  const base = config.isProduction ? '/' : 'http://127.0.0.1:5173/';
  return `${base}?error=${encodeURIComponent(code)}`;
}

function buildAuthorizeUrl(
  config: AppConfig,
  authorizationEndpoint: string,
  params: { clientId: string; challenge: string; state: string; resource: string },
): string {
  const qs = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: redirectUri(config),
    response_type: 'code',
    code_challenge: params.challenge,
    code_challenge_method: 'S256',
    state: params.state,
  });
  if (DEFAULT_SCOPE) qs.set('scope', DEFAULT_SCOPE);
  if (params.resource) qs.set('resource', params.resource);
  return `${authorizationEndpoint}?${qs.toString()}`;
}

async function fetchUserInfo(
  deps: AppDeps,
  clientId: string,
): Promise<UserInfo> {
  const accessToken = await deps.tokens.getFreshAccessToken(clientId);
  const { userinfo_endpoint } = await deps.discovery.get();
  const res = await deps.fetchImpl(userinfo_endpoint, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`userinfo failed (${res.status})`);
  return (await res.json()) as UserInfo;
}

export function registerOAuthRoutes(app: Express, deps: AppDeps): void {
  // Debounce automatic re-registration to avoid tight invalid_client loops.
  let lastReRegisterAt = 0;

  app.get('/oauth/login', async (_req: Request, res: Response) => {
    try {
      const clientId = await ensureClient({
        config: deps.config,
        store: deps.store,
        discovery: deps.discovery,
        fetchImpl: deps.fetchImpl,
      });
      const meta = await deps.discovery.get();
      const resource = RESOURCE_OVERRIDE || meta.issuer;
      const verifier = randomBase64Url(64);
      const challenge = await s256Challenge(verifier);
      const state = deps.pending.create(verifier);
      res.redirect(
        buildAuthorizeUrl(deps.config, meta.authorization_endpoint, {
          clientId,
          challenge,
          state,
          resource,
        }),
      );
    } catch {
      res.redirect(loginError(deps.config, 'registration_failed'));
    }
  });

  app.get('/oauth/callback', async (req: Request, res: Response) => {
    const { code, state, error } = req.query as Record<string, string>;
    if (error) {
      res.redirect(loginError(deps.config, error));
      return;
    }
    if (!code || !state) {
      res.redirect(loginError(deps.config, 'invalid_callback'));
      return;
    }
    const verifier = deps.pending.take(state);
    if (!verifier) {
      res.redirect(loginError(deps.config, 'state_mismatch'));
      return;
    }

    const clientId = (await deps.store.load()).client_id;
    if (!clientId) {
      res.redirect(loginError(deps.config, 'no_client'));
      return;
    }

    const resource = RESOURCE_OVERRIDE || (await deps.discovery.get()).issuer;
    try {
      await deps.tokens.exchangeCode(code, verifier, clientId, resource);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      // A revoked/expired dynamic client can't be salvaged mid-flight (the code
      // is bound to the old client) — re-register and restart the flow once.
      if (message.includes('invalid_client') && Date.now() - lastReRegisterAt > 30_000) {
        lastReRegisterAt = Date.now();
        await reRegister({
          config: deps.config,
          store: deps.store,
          discovery: deps.discovery,
          fetchImpl: deps.fetchImpl,
        }).catch(() => {});
        res.redirect('/oauth/login');
        return;
      }
      res.redirect(loginError(deps.config, 'exchange_failed'));
      return;
    }

    const sessionId = deps.sessions.create();
    // Best-effort identity cache; the dashboard can also fetch it via proxy.
    try {
      deps.sessions.setUser(sessionId, await fetchUserInfo(deps, clientId));
      // eslint-disable-next-line no-console
      console.log('oauth callback: token exchange + userinfo OK; session issued');
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('oauth callback: userinfo failed (session still issued):', String(err));
    }
    deps.sessions.setCookie(res, sessionId);
    res.redirect(spaHome(deps.config));
  });

  app.post('/oauth/logout', requireCsrfHeader, async (req: Request, res: Response) => {
    const session = deps.sessions.fromRequest(req);
    const clientId = (await deps.store.load()).client_id;
    if (clientId) await deps.tokens.revoke(clientId);
    await deps.store.clear();
    if (session) deps.sessions.destroy(session.id);
    deps.sessions.clearCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/session', async (req: Request, res: Response) => {
    const session = deps.sessions.fromRequest(req);
    if (!session) {
      // eslint-disable-next-line no-console
      console.log('/api/session: no valid session cookie present');
      res.json({ authenticated: false });
      return;
    }
    if (session.data.user) {
      res.json({ authenticated: true, user: session.data.user });
      return;
    }
    // Resolve identity lazily. Only a genuine re-auth condition (missing client
    // or a rejected refresh) marks the session dead — a transient userinfo
    // failure must NOT log the user out; they still hold valid tokens.
    const clientId = (await deps.store.load()).client_id;
    if (!clientId) {
      deps.sessions.destroy(session.id);
      deps.sessions.clearCookie(res);
      res.json({ authenticated: false });
      return;
    }
    try {
      const user = await fetchUserInfo(deps, clientId);
      deps.sessions.setUser(session.id, user);
      res.json({ authenticated: true, user });
    } catch (err) {
      if (err instanceof ReauthRequiredError) {
        deps.sessions.destroy(session.id);
        deps.sessions.clearCookie(res);
        res.json({ authenticated: false });
        return;
      }
      // Authenticated, but identity couldn't be fetched right now.
      // eslint-disable-next-line no-console
      console.warn('/api/session: userinfo failed but session is valid:', String(err));
      res.json({ authenticated: true, user: null });
    }
  });
}
