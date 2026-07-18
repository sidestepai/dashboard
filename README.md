# sidestep dashboard

A local-first, developer-oriented dashboard for [Xano](https://www.xano.com).
It runs entirely on your machine: a small Node **backend-for-frontend (BFF)**
paired with a React + Vite + Tailwind UI. You sign in through Xano's hosted
OAuth 2.1 + PKCE flow (via [`openid-client`](https://github.com/panva/node-openid-client));
the BFF holds your tokens on local disk and proxies authenticated calls to your
Xano instance, so no token ever reaches the browser.

This is the first slice: **sign in with Xano** and an **authenticated shell**
showing the instance and workspace you selected, plus your identity.

## Quickstart

```bash
npm install
cp .env.example .env      # then edit XANO_MASTER_URL if needed
npm run dev               # Vite on http://127.0.0.1:5173, BFF on http://127.0.0.1:4000
```

Open http://127.0.0.1:5173 and click **Sign in with Xano**. You'll be redirected
to Xano to sign in and pick an instance; on return you land on the dashboard.

Production single-process mode:

```bash
npm run build             # builds the SPA to dist/client
npm start                 # BFF serves the built app + API on http://127.0.0.1:4000
```

## Configuration

Set via environment (see [.env.example](.env.example)):

| Variable | Default | Purpose |
| --- | --- | --- |
| `XANO_MASTER_URL` | `https://app.xano.com` | Base origin of the Xano OAuth server. Its `/.well-known/oauth-authorization-server` document is fetched for the real endpoints. Point at production or a local dev instance. |
| `APP_PORT` | `4000` | Fixed BFF port. The OAuth `redirect_uri` is registered as `http://127.0.0.1:${APP_PORT}/oauth/callback`, so **changing this forces a re-registration** on next launch. |
| `SIDESTEP_STORE_MODE` | `file` | Credential storage backend. |
| `SIDESTEP_SESSION_SECRET` | random per-process | Secret used to sign the local session cookie. Set it to keep sessions across BFF restarts. |
| `XANO_OAUTH_SCOPE` | `offline_access workspace:read` | Scopes requested (and registered) for the connection. |

## How auth works

1. On first sign-in the BFF **self-registers** as a public OAuth client
   (RFC 7591 Dynamic Client Registration) and stores the minted `client_id`.
2. `GET /oauth/login` builds a PKCE (S256) authorize URL and redirects your
   browser to Xano's hosted login + consent, where you pick an instance.
3. Xano redirects back to `http://127.0.0.1:${APP_PORT}/oauth/callback`; the BFF
   exchanges the code for tokens (audience = the selected instance), stores them,
   and issues an opaque session cookie.
4. The SPA calls the BFF; the BFF attaches the access token and proxies to the
   instance's meta API (`<instance-origin>/api:meta/…`), refreshing with rotation
   as needed. On unrecoverable refresh failure you're prompted to sign in again.

The connected instance/workspace comes from the token's own claims (`aud`,
`xano:instance_id`, `xano:workspace_id`, `xano:role`); your name/email comes from
the instance's `api:meta/auth/me`.

## Security notes

- **Tokens live on disk**, by default at `~/.sidestep/credentials.json` (dir
  `0700`, file `0600`, atomic writes, cross-process locking). The **refresh
  token is long-lived** — treat this file as a sensitive credential (it can be
  read by any process running as you and ends up in home-dir backups). An
  OS-keychain backend is planned; the store already has a pluggable seam for it.
- The browser never receives Xano tokens — only the opaque session cookie
  (`HttpOnly`, `Secure`, `SameSite=Strict`).
- The BFF binds to loopback only, rejects non-loopback `Host` headers
  (DNS-rebind guard), and requires a custom header on state-changing routes
  (CSRF defense).
- **Sign out** revokes the refresh token at Xano (RFC 7009) and deletes the
  local token material.

## Development

```bash
npm test         # vitest (server + client)
npm run typecheck
npm run build
```

## Scope

First slice only. Not included yet: signup (hosted by Xano, never
reimplemented), multi-user operation, and feature-specific instance panels (the
proxy at `/api/instance/*` → `api:meta/*` is the seam for those).
