---
title: "feat: xanots dashboard — OAuth login + authenticated shell"
status: completed
type: feat
created: 2026-07-18
depth: standard
---

# feat: xanots dashboard — OAuth login + authenticated shell

A local-first developer dashboard for Xano. It runs entirely on the developer's
own machine as a small Node backend-for-frontend (BFF) paired with a React +
Vite + Tailwind single-page UI. The BFF drives Xano's hosted OAuth 2.1 + PKCE
authorization-code flow (self-registering as a public client via Dynamic Client
Registration), holds the resulting tokens on local disk, hands the browser only
an opaque session cookie, and proxies authenticated Xano API calls so the
refresh token never reaches the browser.

This plan covers the **first slice only**: a "Sign in with Xano" login page (no
signup) and an authenticated dashboard shell that proves the auth + API
round-trip end to end. Feature-specific dashboard panels are deferred until the
product details firm up.

---

## Problem Frame

There is no standalone, local, code-first surface for a developer to
authenticate against Xano and make authenticated API calls from their own
machine. The existing web UI (`cloud-frontend`, Angular 20) is a large hosted
SSR app; its OAuth login service ([oauth-login.service.ts](../../../cloud-frontend/src/app/auth/services/oauth-login.service.ts))
is feature-flagged off and models a browser-SPA public client, not a local tool.

We want a lightweight tool that:
- Runs locally (`npm run dev` / a single `npm start` process), never hosted.
- Logs the developer in through Xano's real OAuth server without ever handling
  Xano credentials directly (login and consent are hosted by Xano).
- Persists credentials on the machine so the developer stays logged in across
  restarts.
- Makes authenticated Xano API calls on the developer's behalf.
- Looks and feels like a Xano developer surface (Tailwind, dark developer
  aesthetic).

The first slice must establish the auth spine and a minimal authenticated shell.
Everything the tool eventually does hangs off that spine, so it must be correct
and secure before feature work begins.

---

## Requirements

### Authentication & credentials

- R1. The developer signs in via a single "Sign in with Xano" action; the app
  presents no signup and no password fields (login and consent are hosted by
  Xano).
- R2. The app authenticates using OAuth 2.1 authorization-code flow with PKCE
  (S256), as a public client (`token_endpoint_auth_method=none`).
- R3. The app self-registers as an OAuth client via Dynamic Client Registration
  (DCR) on first run, then reuses the minted `client_id` on every subsequent
  launch.
- R4. Access and refresh tokens are stored on the local machine and reused
  across restarts so the developer stays signed in.
- R5. The browser never receives Xano access or refresh tokens — it holds only
  an opaque, `HttpOnly` local session cookie; the BFF holds tokens server-side.
- R6. When the access token expires, the BFF transparently refreshes it
  (refresh-token rotation), and on unrecoverable refresh failure prompts a
  one-click re-sign-in.
- R7. An explicit "Sign out" revokes the refresh token at Xano (RFC 7009) and
  deletes the local credential file and session.

### Configuration

- R8. The Xano OAuth/base URL is configurable (environment/config) so the tool
  can target production `app.xano.com` or a local `cloud-master` dev instance
  without code changes.

### Dashboard shell

- R9. Unauthenticated users landing on any route are shown the login page;
  authenticated users reach the dashboard.
- R10. The dashboard shell shows the signed-in identity (name/email from
  `oauth/userinfo`) and the list of instances the developer can access (from the
  master `instance` endpoint), proving the authenticated proxy works.

### Look & feel

- R11. The UI uses Tailwind and mirrors xano.com's developer aesthetic (dark
  slate surfaces, sky accent, Inter display + JetBrains Mono).

---

## Scope Boundaries

### In scope

The auth spine (DCR → PKCE authorization-code → on-disk token store → session →
authenticated API proxy → refresh/rotation → revoke-on-logout), a login page, and
a dashboard shell rendering identity + instance list. Configurable target URL.

### Deferred to Follow-Up Work

- **Instance/workspace-scoped tokens** via RFC 8693 token-exchange (the endpoint
  supports it; deferred until a feature needs instance-scoped calls). See
  [oauth.yaml token endpoint](../../../cloud-master/extensions/Master/includes/xano/app/workspace/master/app/master/oauth.yaml).
- **OS-keychain credential storage** as an alternative to the `0600` file (see
  KTD-6 and Risks); the store is designed with a pluggable backend so this drops
  in later.
- **DPoP sender-constrained tokens** (RFC 9449) — not observed in the Xano OAuth
  server today; revisit if/when Xano advertises support.
- Feature-specific dashboard panels (data browser, function runner, logs, etc.).

### Outside this product's identity

- Signup / account creation / password reset — permanently hosted by Xano, never
  reimplemented here.
- Multi-user / shared-server operation — this is a single-developer local tool;
  it binds to loopback only.

---

## High-Level Technical Design

### Component shape

```mermaid
flowchart TB
  subgraph Machine["Developer machine (loopback only)"]
    subgraph SPA["React SPA (Vite)"]
      UI["Login page + Dashboard shell<br/>opaque session cookie only"]
    end
    subgraph BFF["Node BFF (Express)"]
      OAUTH["OAuth: DCR, PKCE flow,<br/>refresh/rotation, revoke"]
      SESS["Session + CSRF + Host check"]
      PROXY["Authenticated API proxy"]
    end
    STORE["~/.xanots/credentials.json<br/>(0600) — client_id + tokens"]
  end
  XANO["Xano OAuth server<br/>api:master/oauth/* + api:master/*"]

  UI -->|"/api, /oauth (same-origin)"| SESS
  SESS --> OAUTH
  SESS --> PROXY
  OAUTH <-->|"register / authorize / token / revoke"| XANO
  PROXY -->|"Bearer access token"| XANO
  OAUTH <--> STORE
  PROXY -.reads token.-> STORE
```

The browser only ever talks to the BFF (same-origin in prod; via Vite dev proxy
in dev). Tokens live in the BFF and on disk. Xano hosts login + consent.

### OAuth authorization-code + PKCE flow (BFF-driven)

```mermaid
sequenceDiagram
  participant B as Browser (SPA)
  participant S as BFF (Node)
  participant D as ~/.xanots store
  participant X as Xano OAuth server

  Note over S,D: On boot: ensure DCR client_id (register once, else reuse)
  B->>S: GET /oauth/login
  S->>D: load client_id
  S->>S: mint code_verifier + state (in-memory, TTL ~5m)
  S-->>B: 302 to X /oauth/authorize?client_id&redirect_uri&code_challenge&state
  B->>X: authorize (user's Xano session; hosted login+consent if needed)
  X-->>B: 302 to http://127.0.0.1:PORT/oauth/callback?code&state
  B->>S: GET /oauth/callback?code&state
  S->>S: validate state (reject mismatch)
  S->>X: POST /oauth/token (authorization_code + code_verifier)
  X-->>S: access_token, refresh_token, expires_in
  S->>D: atomically persist tokens (0600)
  S-->>B: Set-Cookie (__Host- session) + 302 to SPA "/"
  B->>S: GET /api/session -> authenticated
```

The `redirect_uri` is a **fixed loopback URL at the BFF port** so DCR
registration stays stable (KTD-3). The BFF's own listener receives the callback,
then bounces the browser to the SPA origin. Session cookies are host-scoped (not
port-scoped per RFC 6265), so the dev cross-port hop (BFF → Vite) still shares
the cookie.

---

## Output Structure

```text
xanots-dashboard/
├── package.json                 # single package; dev via concurrently, prod single process
├── vite.config.ts               # dev proxy: /api + /oauth -> BFF; build -> dist/client
├── tsconfig.json / tsconfig.server.json
├── index.html
├── .env.example                 # XANO_MASTER_URL, APP_PORT, XANOTS_STORE_MODE
├── src/
│   ├── client/                  # React SPA
│   │   ├── main.tsx
│   │   ├── App.tsx              # router + auth guard
│   │   ├── lib/
│   │   │   ├── api.ts           # fetch wrapper (adds CSRF header, credentials: include)
│   │   │   └── auth-context.tsx # session state, useAuth()
│   │   ├── pages/
│   │   │   ├── LoginPage.tsx
│   │   │   └── DashboardPage.tsx
│   │   ├── components/          # shell layout, header, instance list
│   │   └── styles/theme.css     # Tailwind v4 theme tokens (xano.com palette)
│   └── server/                  # Node BFF
│       ├── index.ts            # express app, loopback bind, static serve (prod), boot DCR
│       ├── config.ts           # env resolution + validation
│       ├── xano.ts             # base URL + api:master path builder
│       ├── oauth/
│       │   ├── pkce.ts         # verifier/challenge/state (Node webcrypto)
│       │   ├── dcr.ts          # register-or-reuse client
│       │   ├── flow.ts         # /oauth/login, /oauth/callback, /oauth/logout
│       │   └── tokens.ts       # refresh + rotation + revoke, single-flight
│       ├── store/
│       │   └── credentials.ts  # disk store (0600) + file lock, pluggable backend
│       ├── session/
│       │   ├── session.ts      # opaque session id -> in-memory map keyed to store
│       │   └── middleware.ts   # require-auth, ensure-fresh-token
│       ├── proxy/
│       │   └── api-proxy.ts    # forward /api/xano/* to Xano with Bearer
│       └── security/
│           ├── host-guard.ts   # DNS-rebind: reject non-loopback Host
│           └── csrf.ts         # require static custom header on state-changing routes
└── docs/plans/…
```

The per-unit **Files** lists remain authoritative; this tree shows the intended
shape and may be adjusted during implementation.

---

## Key Technical Decisions

- KTD-1. **BFF token-handler, public client.** Because the tool ships to many
  machines it cannot protect a client secret, so it is architecturally a public
  client that also acts as a token-handler. Tokens stay server-side and on disk;
  the browser gets only an opaque `__Host-` session cookie (`HttpOnly`, `Secure`
  — valid on the loopback secure context — `SameSite=Strict`). We get the
  browser-boundary token isolation of the BFF pattern but **not** the "attacker
  can't run the flow" guarantee of a hosted confidential BFF; the OS boundary is
  an accepted risk (see Risks). Basis: IETF `oauth-browser-based-apps` draft,
  RFC 9700.
- KTD-2. **Stack: React 19 + Vite + Tailwind v4 client, Express BFF, single npm
  package.** Dev runs Vite + BFF concurrently with a Vite proxy (`/api`,
  `/oauth` → BFF) to stay same-origin and avoid CORS; prod is a single Node
  process serving `dist/client` with a history fallback plus the API routes.
  Express chosen for ubiquity; the BFF surface is small enough that Fastify is an
  even trade — not worth the divergence from the most familiar option.
- KTD-3. **Fixed loopback redirect at the BFF port.** Xano's authorize
  validation requires the `redirect_uri` to be an **exact** match of a registered
  URI ([OauthAuthorizeValidate.php:93](../../../cloud-master/extensions/Master/includes/xano/xs/statement/master/OauthAuthorizeValidate.php)) —
  it does not implement RFC 8252's loopback any-port relaxation. So we run the
  BFF on a fixed `APP_PORT` (default 4000) and register exactly
  `http://127.0.0.1:${APP_PORT}/oauth/callback`. Changing the port forces a
  re-registration (handled in KTD-4). We use `127.0.0.1`, not `localhost`
  (RFC 8252 §8.3 `/etc/hosts` hijack risk; also matches Xano's seeded first-party
  clients at [OauthFirstPartyClients.php:69](../../../cloud-master/extensions/Master/includes/xano/installer/master/OauthFirstPartyClients.php)).
- KTD-4. **DCR once per install, reuse thereafter.** Register a public/native
  client (`grant_types: [authorization_code, refresh_token]`,
  `response_types: [code]`, `token_endpoint_auth_method: none`, a stable
  hardcoded `software_id`) via [oauth/register](../../../cloud-master/extensions/Master/includes/xano/app/workspace/master/app/master/oauth.yaml).
  Persist the minted `client_id` in the store and reuse it every launch. On
  `invalid_client` at authorize/token, or a missing/corrupt registration,
  transparently re-register **once** (guarded against loops, with backoff). DCR
  is rate-limited 10/hr/IP, so cache a "registered" flag and never re-register on
  every boot.
- KTD-5. **Refresh-token rotation with serialized, atomic persistence.** Every
  refresh may return a new refresh token; persist the new pair atomically
  (temp-file + `fchmod 0600` + `rename`) and discard the old, serialized through
  an in-process mutex **and** an on-disk lock (`~/.xanots/lock`) so a second
  `xanots` process can't replay a rotated token and trigger family revocation.
  Single-flight concurrent API calls behind one in-flight refresh. On
  `invalid_grant`, clear tokens and signal re-auth. Basis: RFC 9700 §4.14.
- KTD-6. **On-disk store: `0600` plaintext JSON, pluggable for keychain later.**
  Per the confirmed call-out, the default is a plaintext JSON file under
  `~/.xanots/` (dir `0700`, file `0600`, perms set atomically and re-verified on
  read). This matches `gh`/`aws`/`wrangler` real-world behavior and works
  headless. The store exposes a small backend interface so an OS-keychain-first
  tiered strategy can drop in as follow-up work without touching callers. The
  long-lived refresh token on disk is the headline residual risk (see Risks).
- KTD-7. **Local-server hardening.** Bind the listener to `127.0.0.1` only
  (never `0.0.0.0`); reject requests whose `Host` header isn't
  `127.0.0.1:${APP_PORT}` (DNS-rebinding guard); require a static custom header
  (e.g. `X-Xanots: 1`) on all state-changing routes (CORS-preflight-gated CSRF
  defense) in addition to `SameSite=Strict`.
- KTD-8. **Configurable Xano target.** `XANO_MASTER_URL` (default the production
  master backend) plus the `api:master` group path build every endpoint URL. The
  exact base origin + group canonical is confirmed against the reference service
  and flagged in Open Questions for final verification.

---

## Implementation Units

### U1. Project scaffold, config, and dev/prod wiring

- **Goal:** A runnable skeleton: Vite + React + TS + Tailwind v4 client and an
  Express BFF in one package, with dev proxy and single-process prod serving, and
  validated configuration.
- **Requirements:** R8, R11 (foundation)
- **Dependencies:** none
- **Files:** `package.json`, `vite.config.ts`, `tsconfig.json`,
  `tsconfig.server.json`, `index.html`, `.env.example`,
  `src/server/index.ts`, `src/server/config.ts`, `src/server/xano.ts`,
  `src/client/main.tsx`, `src/client/App.tsx`, `src/client/styles/theme.css`,
  `src/server/config.test.ts`
- **Approach:** Single package; `dev` runs Vite and the BFF concurrently. Vite
  proxies `/api` and `/oauth` to `http://127.0.0.1:${APP_PORT}` (`changeOrigin`).
  Prod: `vite build` → `dist/client`; BFF serves it statically with an SPA
  history fallback for non-API routes. `config.ts` resolves and validates
  `XANO_MASTER_URL`, `APP_PORT` (default 4000), and `XANOTS_STORE_MODE`
  (default `file`), failing fast with a clear message on bad values. `xano.ts`
  centralizes base-URL + `api:master` path construction. Tailwind v4 theme tokens
  mirror the xano.com palette (slate surfaces, sky `#38bdf8` accent, Inter +
  JetBrains Mono).
- **Patterns to follow:** Vite proxy config and single-process prod serving from
  the research synthesis; PKCE/token response typings mirror
  [oauth-login.service.ts](../../../cloud-frontend/src/app/auth/services/oauth-login.service.ts).
- **Test scenarios:**
  - `config.ts` returns defaults when env is unset (`APP_PORT=4000`,
    `XANOTS_STORE_MODE=file`).
  - `config.ts` throws a descriptive error when `XANO_MASTER_URL` is missing or
    not a valid `http(s)` URL.
  - `config.ts` throws when `APP_PORT` is non-numeric or out of range.
  - `xano.ts` builds `${XANO_MASTER_URL}/api:master/oauth/token` correctly for a
    base URL with and without a trailing slash.
- **Verification:** `npm run dev` serves the SPA through the Vite proxy and the
  BFF health route responds; `npm run build && npm start` serves the built SPA
  and API from one loopback process.

### U2. On-disk credential store

- **Goal:** A durable, permission-hardened local store for the DCR `client_id`
  and token set, with a pluggable backend and safe concurrent access.
- **Requirements:** R3, R4
- **Dependencies:** U1
- **Files:** `src/server/store/credentials.ts`,
  `src/server/store/credentials.test.ts`
- **Approach:** JSON document at `~/.xanots/credentials.json`
  (`{ client_id, software_id, tokens: { access_token, refresh_token, expires_at,
  scope }, updated_at }`). Create dir `0700`, file `0600`. Writes are atomic
  (temp file in same dir → `fchmod 0600` → `rename`). Reads verify perms and
  repair/refuse if loosened. An advisory lock file (`~/.xanots/lock`, `O_EXCL` or
  `proper-lockfile`) guards read-modify-write. Expose a `CredentialStore`
  interface (`load`, `saveTokens`, `saveClient`, `clear`, `withLock`) so a
  keychain backend can replace the file backend later.
- **Execution note:** Security-critical; write the perm/atomicity/lock tests
  first.
- **Patterns to follow:** `gh`/`wrangler` tiered-storage behavior described in
  the research synthesis.
- **Test scenarios:**
  - Fresh machine: `load()` returns an empty/absent state without throwing.
  - `saveClient()` then `load()` round-trips the `client_id` and `software_id`.
  - `saveTokens()` writes the file with mode `0600` and the dir with `0700`
    (assert actual perms).
  - Atomic write: a simulated crash between temp-write and rename leaves the
    previous valid file intact (no truncated/partial JSON observable).
  - Corrupt/invalid JSON on disk is detected and surfaced as a recoverable
    "re-auth" state, not an unhandled throw.
  - Loosened perms (e.g. `0644`) on read are detected and repaired to `0600` (or
    refused) per policy.
  - `withLock()` serializes two concurrent read-modify-write cycles (second waits
    for the first; no lost update).
  - `clear()` removes the token material.
- **Verification:** Store survives process restart (tokens reused); perms are
  `0600`/`0700` on a real run.

### U3. Dynamic Client Registration (register-or-reuse)

- **Goal:** Ensure a valid OAuth `client_id` exists before any auth flow,
  registering once and reusing thereafter.
- **Requirements:** R3
- **Dependencies:** U1, U2
- **Files:** `src/server/oauth/dcr.ts`, `src/server/oauth/dcr.test.ts`
- **Approach:** `ensureClient()` loads the stored `client_id`; if absent, POST
  [oauth/register](../../../cloud-master/extensions/Master/includes/xano/app/workspace/master/app/master/oauth.yaml)
  with `client_name`, stable `software_id`, `redirect_uris:
  ["http://127.0.0.1:${APP_PORT}/oauth/callback"]`, `client_type: public`,
  `grant_types: [authorization_code, refresh_token]`,
  `response_types: [code]`, `token_endpoint_auth_method: none`; persist the
  returned `client_id`. Called once on boot and reused. Expose
  `reRegister()` for the `invalid_client` recovery path (KTD-4), guarded so it
  runs at most once per flow attempt, with backoff+jitter on rate-limit (429).
- **Patterns to follow:** DCR field set from RFC 7591 and the register endpoint's
  input contract; loop-guard/backoff from research synthesis §4.
- **Test scenarios:**
  - No stored client: `ensureClient()` POSTs register and persists the returned
    `client_id`.
  - Stored client present: `ensureClient()` does **not** call register and
    returns the stored id.
  - Register returns 429: backs off and surfaces a clear error rather than
    hammering; does not persist a partial state.
  - `reRegister()` discards the old id, registers once, and refuses to loop on a
    second consecutive failure.
  - Registration payload asserts `token_endpoint_auth_method: none` and the exact
    loopback `redirect_uri`.
- **Verification:** First boot registers and writes a `client_id`; subsequent
  boots reuse it with no register call (observable in logs / request mocks).

### U4. PKCE authorization-code flow (login / callback / logout)

- **Goal:** The BFF-driven browser round-trip that turns "Sign in with Xano" into
  stored tokens and an authenticated session.
- **Requirements:** R1, R2, R5, R7
- **Dependencies:** U2, U3, and U5's session primitives (co-develop; session
  issuance happens here)
- **Files:** `src/server/oauth/pkce.ts`, `src/server/oauth/flow.ts`,
  `src/server/oauth/pkce.test.ts`, `src/server/oauth/flow.test.ts`
- **Approach:** `pkce.ts` ports the reference helpers to Node webcrypto
  (`randomBase64Url`, `s256Challenge`) — verified against RFC 7636 Appendix B
  vectors. `flow.ts` exposes:
  - `GET /oauth/login`: mint `code_verifier` + `state` (held in BFF memory,
    keyed to a short-lived pending id, ~5–10 min TTL, one-time), build the
    authorize URL against `api:master/oauth/authorize`, 302 the browser.
  - `GET /oauth/callback`: validate `state` (reject mismatch as CSRF), exchange
    `code` + `code_verifier` at `api:master/oauth/token`
    (`grant_type=authorization_code`, `client_id`, `redirect_uri`), persist
    tokens via the store, issue the session cookie (U5), and 302 to the SPA. On
    OAuth error params, render a clear error state.
  - `POST /oauth/logout`: revoke the refresh token at `api:master/oauth/revoke`
    (RFC 7009), clear the store, and destroy the session.
- **Execution note:** Start with the PKCE vector tests and a failing
  state-mismatch test for the callback.
- **Patterns to follow:** [pkce.util.ts](../../../cloud-frontend/src/app/auth/services/pkce.util.ts),
  the authorize/exchange/revoke calls in
  [oauth-login.service.ts](../../../cloud-frontend/src/app/auth/services/oauth-login.service.ts).
- **Test scenarios:**
  - `s256Challenge` matches RFC 7636 Appendix B (`dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk`).
  - `randomBase64Url` output is URL-safe (no `+`, `/`, `=`) and of expected
    length.
  - Covers R1. `GET /oauth/login` redirects (302) to the Xano authorize URL with
    `code_challenge`, `code_challenge_method=S256`, `state`, the registered
    `redirect_uri`, and the stored `client_id`.
  - Covers R2. Callback exchanges `code` + `code_verifier` and persists the
    returned tokens.
  - State mismatch on callback is rejected (no token exchange attempted).
  - Missing/expired pending id (verifier gone) on callback yields a clean
    "start over" error, not a crash.
  - Pending auth is single-use: a replayed callback with the same `state` fails.
  - Covers R7. `POST /oauth/logout` calls revoke, clears the store, and destroys
    the session.
  - `invalid_client` from token exchange triggers a single `reRegister()` + retry
    (integration with U3).
- **Verification:** A real sign-in against a configured Xano target lands back on
  the dashboard authenticated; sign-out returns to the login page and the token
  file is gone.

### U5. Session, token lifecycle, and authenticated API proxy

- **Goal:** Keep the developer signed in with a valid access token and forward
  authenticated calls to Xano without exposing tokens to the browser.
- **Requirements:** R5, R6, R10
- **Dependencies:** U2, U4
- **Files:** `src/server/session/session.ts`,
  `src/server/session/middleware.ts`, `src/server/oauth/tokens.ts`,
  `src/server/proxy/api-proxy.ts`, `src/server/security/host-guard.ts`,
  `src/server/security/csrf.ts`, `src/server/session/session.test.ts`,
  `src/server/oauth/tokens.test.ts`, `src/server/proxy/api-proxy.test.ts`
- **Approach:** Opaque high-entropy session id in a `__Host-` cookie
  (`HttpOnly`, `Secure`, `SameSite=Strict`), mapping to server-side session
  state keyed to the store. `tokens.ts` implements `getFreshAccessToken()`:
  return the cached access token if unexpired; otherwise refresh
  (`grant_type=refresh_token`), rotate + persist atomically (KTD-5), single-flight
  concurrent callers; on `invalid_grant` clear tokens and mark re-auth required.
  `middleware.ts` provides `requireAuth` (401 `reauth_required` when no valid
  session/token). `api-proxy.ts` forwards `POST/GET /api/xano/*` to the
  corresponding `api:master/*` endpoint with the Bearer access token, streaming
  the response. `host-guard.ts` and `csrf.ts` enforce KTD-7 on all routes.
  Also expose `GET /api/session` returning `{ authenticated, user? }` for the SPA.
- **Execution note:** Test the rotation race and single-flight behavior
  explicitly.
- **Patterns to follow:** refresh/rotation/revoke semantics from
  [oauth-login.service.ts](../../../cloud-frontend/src/app/auth/services/oauth-login.service.ts)
  and research synthesis §5.
- **Test scenarios:**
  - Covers R5. Response to the SPA never contains `access_token`/`refresh_token`;
    only the opaque session cookie is set, with `HttpOnly` + `Secure` +
    `SameSite=Strict` + `__Host-` attributes.
  - Unexpired token: `getFreshAccessToken()` returns cached token without a
    network refresh.
  - Covers R6. Expired token: one refresh occurs, the rotated refresh token is
    persisted atomically, and the old one is discarded.
  - Single-flight: N concurrent calls during an expired-token window trigger
    exactly one refresh; all N then proceed.
  - `invalid_grant` on refresh clears tokens and causes `requireAuth` to return
    401 `reauth_required`.
  - Proxy forwards the Bearer token and returns Xano's status/body faithfully;
    a Xano 401 propagates (and triggers refresh-then-retry once).
  - Host guard rejects a request with a non-loopback `Host` header (DNS-rebind).
  - CSRF: a state-changing route without the custom header is rejected; with it,
    accepted.
- **Verification:** After the access token's lifetime elapses, the dashboard
  keeps working via a silent refresh; tampering the `Host` header is rejected.

### U6. React app shell: routing, auth context, theme

- **Goal:** The SPA scaffold that gates routes on auth state and applies the
  xano.com-flavored Tailwind theme.
- **Requirements:** R9, R11
- **Dependencies:** U1, U5
- **Files:** `src/client/App.tsx`, `src/client/lib/auth-context.tsx`,
  `src/client/lib/api.ts`, `src/client/components/` (shell layout, header),
  `src/client/lib/auth-context.test.tsx`
- **Approach:** React Router with a route guard: `auth-context` calls
  `GET /api/session` on load; unauthenticated → login page, authenticated →
  dashboard. `api.ts` is a fetch wrapper that sends `credentials: 'include'` and
  the custom CSRF header on state-changing calls, and treats a 401
  `reauth_required` response by flipping auth state to signed-out. Shell layout +
  header carry the Tailwind theme (dark slate, sky accent, Inter/JetBrains Mono).
- **Patterns to follow:** Tailwind v4 CSS-token theme seeded from the xano.com
  palette (see U1 `theme.css`).
- **Test scenarios:**
  - Unauthenticated session response routes to the login page.
  - Authenticated session response routes to the dashboard and exposes user info
    via `useAuth()`.
  - A 401 `reauth_required` from any API call flips context to signed-out and
    routes to login.
  - `api.ts` attaches the custom CSRF header on POST and omits Xano tokens
    entirely (there are none client-side to attach).
- **Verification:** Loading the app while signed out shows login; while signed in
  shows the shell; a forced 401 bounces to login.

### U7. Login page (no signup)

- **Goal:** The single-action "Sign in with Xano" entry surface.
- **Requirements:** R1, R11
- **Dependencies:** U4, U6
- **Files:** `src/client/pages/LoginPage.tsx`,
  `src/client/pages/LoginPage.test.tsx`
- **Approach:** A styled page with product mark, a one-line value statement, and
  a single primary "Sign in with Xano" button that navigates to
  `/oauth/login` (top-level navigation so the BFF can 302 to Xano). No signup
  link, no email/password fields. Shows an inline error state if redirected back
  with an OAuth error.
- **Patterns to follow:** Tailwind theme from U6; xano.com developer aesthetic.
- **Test scenarios:**
  - Covers R1. Renders exactly one primary action ("Sign in with Xano") and no
    signup/password controls.
  - Clicking the button navigates the browser to `/oauth/login`.
  - An `?error=...` return param renders a readable error message.
- **Verification:** The page matches the intended dark developer aesthetic and
  the button initiates the hosted OAuth flow.

### U8. Dashboard shell (identity + instances)

- **Goal:** The authenticated landing that proves the auth + proxy loop by
  rendering the signed-in identity and accessible instances.
- **Requirements:** R10, R7, R11
- **Dependencies:** U5, U6
- **Files:** `src/client/pages/DashboardPage.tsx`,
  `src/client/components/InstanceList.tsx`,
  `src/client/pages/DashboardPage.test.tsx`
- **Approach:** On mount, fetch identity via the proxy
  (`/api/xano/oauth/userinfo` → `api:master/oauth/userinfo`) and the instance
  list (`/api/xano/instance` → `api:master/instance`). Render the user's
  name/email in the header and the instances as a scannable list (name + region
  + status). Include a "Sign out" action wired to `POST /oauth/logout`. Handle
  loading, empty (no instances), and error states.
- **Patterns to follow:** instance list shape from
  [instance.yaml `instance|GET`](../../../cloud-master/extensions/Master/includes/xano/app/workspace/master/app/master/instance.yaml);
  identity from [oauth/userinfo](../../../cloud-master/extensions/Master/includes/xano/app/workspace/master/app/master/oauth.yaml).
- **Test scenarios:**
  - Covers R10. Given a mocked `userinfo` + `instance` response, renders the
    name/email and each instance row.
  - Empty instance list renders an explicit empty state (not a blank panel).
  - A proxy error renders a retry-able error state.
  - Covers R7. "Sign out" calls `/oauth/logout` and returns to the login page.
  - Loading state renders while requests are in flight.
- **Verification:** After a real sign-in, the dashboard shows the developer's
  identity and their real instances fetched through the BFF proxy.

---

## Risks & Mitigations

- **Long-lived refresh token in plaintext on a developer laptop** (highest
  residual risk). It's a durable, portable, high-value credential — exposed via
  backups (Time Machine), malware, or a shared machine. Mitigations: `0600`
  perms set atomically + verified on read; rotation (KTD-5); real revocation on
  logout (R7); a pluggable store so keychain-first becomes a follow-up; document
  the risk in the README. Downscoping via token-exchange (deferred) will further
  limit blast radius.
- **Local BFF reachable by any same-user process / any browser tab.** Because
  the BFF is a public client on loopback, the token-isolation guarantee protects
  the browser boundary, not the OS boundary — an attacker running as the user can
  ask the BFF to proxy. Accepted risk; reduced by loopback-only bind, `Host`
  DNS-rebind guard, `SameSite=Strict` + custom-header CSRF (KTD-7).
- **Refresh-token rotation race → surprise logout.** Concurrent refreshes or a
  crash mid-rotation can replay a rotated token and trigger family revocation.
  Mitigation: in-process mutex + on-disk lock + atomic persist + single-flight
  (KTD-5), with dedicated tests.
- **Fixed-port redirect coupling.** Exact-match redirect validation means a port
  change breaks auth until re-registration. Mitigation: default fixed port,
  detect `invalid_client`/redirect mismatch and re-register once (KTD-3/4);
  document the port setting.
- **DCR abuse / rate limiting.** Register endpoint is unauthenticated and
  rate-limited (10/hr/IP). Mitigation: register once and cache the flag; backoff
  on 429; never re-register on every boot.
- **`localhost` `/etc/hosts` hijack.** Avoided by using `127.0.0.1` throughout
  (KTD-3).

---

## Open Questions (verify at implementation, non-blocking)

- Exact **authorize entry URL** and the unauthenticated-user handoff: the
  reference navigates the browser to `${masterBackendUrl}/api:master/oauth/authorize`
  and the web layer 302s to the hosted consent/login. Confirm the exact URL the
  browser should be sent to and how an unauthenticated developer is routed to
  Xano's hosted login before consent.
- Exact **`XANO_MASTER_URL` default** and the `api:master` group canonical for
  production vs local `cloud-master`.
- **Scope strings** to request for the MVP (enough for `oauth/userinfo` +
  `instance`); confirm against the OAuth server's supported-scope vocabulary
  (`OauthAsMetadata::scopesSupported()`).
- **`resource`/audience** value for master-scoped tokens (authorize/token accept
  a `resource` param; the reference passes a target resource).
- Whether Xano's DCR requires anything beyond the observed public fields (e.g.
  an initial access token) in the target environment.
- **Exact brand values** (hex, fonts, logo/mark) for xano.com — this plan seeds a
  slate + sky developer palette as the direction; confirm before final polish and
  do not reuse the distinct `mesh0` mark.

---

## Sources & Research

- Reference OAuth client (dormant, models the flow): [oauth-login.service.ts](../../../cloud-frontend/src/app/auth/services/oauth-login.service.ts),
  [pkce.util.ts](../../../cloud-frontend/src/app/auth/services/pkce.util.ts).
- Xano OAuth server contract: [master/oauth.yaml](../../../cloud-master/extensions/Master/includes/xano/app/workspace/master/app/master/oauth.yaml)
  (authorize, token, register, revoke, userinfo, consent/*),
  [OauthAuthorizeValidate.php](../../../cloud-master/extensions/Master/includes/xano/xs/statement/master/OauthAuthorizeValidate.php)
  (exact redirect match), [OauthClientRegister.php](../../../cloud-master/extensions/Master/includes/xano/xs/statement/master/OauthClientRegister.php)
  (DCR validation), [OauthFirstPartyClients.php](../../../cloud-master/extensions/Master/includes/xano/installer/master/OauthFirstPartyClients.php)
  (`127.0.0.1` loopback precedent), [instance.yaml](../../../cloud-master/extensions/Master/includes/xano/app/workspace/master/app/master/instance.yaml)
  (`instance|GET` list).
- Styling direction: [mesh0 brand tokens](../../../cloud-frontend/branding/mesh0/mesh0-tokens.css)
  (palette/typography direction only — not the mesh0 mark).
- External best practices (2026): RFC 9700 (OAuth 2.0 Security BCP), RFC 8252
  (Native Apps — loopback, `127.0.0.1`, PKCE MUST), RFC 7591 (DCR), RFC 7009
  (Revocation), RFC 8693 (Token Exchange), IETF `oauth-browser-based-apps` draft
  (BFF token-handler), OWASP; CLI precedents `gh` / `aws` / `wrangler` for on-disk
  token storage; Vite dev-proxy + single-process prod serving.
