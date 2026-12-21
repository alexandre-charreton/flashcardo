# ADR-017 — Google sign-in, sync runtime and the Content-Security-Policy

Status: accepted (2026-12-20, Phase 5) · Requirements: D3, D4, R24 · Builds on ADR-005, ADR-014, ADR-016 ·
Decisions: decisions.md 2026-12-20 "Phase 5 sync"

## Context
The app is static: there is no server to hold a refresh token or a client secret. Drive calls need an OAuth access
token for the user's account. The user created an OAuth Web client ID; CI gets it from the GitHub repository variable
`VITE_GOOGLE_CLIENT_ID`. Browsers block popups that no tap opened. Sync must never block studying, and it must work
when the network comes and goes (the phone).

## Decision
1. **Google Identity Services (GIS) token client**, loaded from `https://accounts.google.com/gsi/client` on first use
   (a `<script>` added by `src/app/googleTokens.ts`). It is an external script, not an npm package, and it cannot be
   pinned: Google serves one current version and gives no integrity hash. That is acceptable because it is loaded only
   when sync is used, only from Google's origin, and only under the CSP below. Scope:
   `https://www.googleapis.com/auth/drive.appdata` only, checked with `hasGrantedAllScopes` after each grant. Our own
   small type declarations are used, not `@types/google.accounts` (no new dependency).
2. **Drive REST v3 through `fetch`**, without the gapi client: list (`spaces=appDataFolder`, paged), download
   (`alt=media`), create and update (multipart up to 4 MiB, resumable above that, for a big pack). The token goes in the
   `Authorization` header, never in a URL. A 401 becomes `SyncAuthError`, and other failures become `SyncRemoteError`
   with the HTTP status (0 when the network is down).
3. **Tokens**: kept in memory and in the `sync` row with `expiresAt`. A token with less than 60 s left counts as
   expired. Storing it lets a reload within the hour sync with no tap, which matters on the PC. The risk is small: the
   token can reach only the app's own Drive folder, and script running in the page could use Drive from the page
   anyway. "Disconnect" asks for a revoke (`google.accounts.oauth2.revoke`) without waiting for Google's answer, and
   clears the row. A refresh token is never held: GIS gives none to a browser app.
4. **Controller** (`src/sync/controller.ts`, framework-free, `subscribe`/`getStatus` for `useSyncExternalStore`):
   - States: `off` (no client id), `disconnected` (with the reason the last connect failed, or none), `needs-tap`,
     `syncing`, `ok`, `error`. A device that was never connected stays `disconnected` when a connect fails (offline,
     access refused), so the Connect button stays. A `revision` counter goes up when a run changed local data.
   - `prepareConnect()` is called when the Connect button is shown: it loads the GIS script, so the tap opens the
     popup with no network wait (a popup opened after the user activation expires is blocked, notably on iOS Safari).
     A device that is already connected loads it at `start()`.
   - `start()` (app start) and `requestSync()` (session end, import, settings saved, browser online) run only with a
     valid token. Otherwise the status is `needs-tap`, because asking GIS without a tap only gets a blocked popup.
   - `connect()` and `syncNow()` are called from a tap: they ask GIS (`prompt: 'consent'` the first time, `''` after
     that), then run.
   - One run at a time. A trigger during a run queues exactly one more run. A failed run sets `error` and keeps the
     last sync time. The next trigger tries again; nothing is lost, because the push compares counts (ADR-016 §3).
   - While `navigator.onLine` is false, background triggers do nothing, and "Sync now" says the device is offline.
   - A run never leaves the controller stuck: every failure, a failed state write included, ends in a status.
   - "Disconnect" raises a connection generation. A grant that arrives after it is revoked and dropped, and a run in
     progress is waited for before the `sync` row is cleared, so its writes cannot come back after the reset.
5. **Content-Security-Policy** as a `<meta http-equiv>` in the built `index.html` (GitHub Pages cannot set headers). A
   Vite plugin adds it with `apply: 'build'`, so the dev server keeps its inline HMR preamble:
   `default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; connect-src 'self'
   https://www.googleapis.com https://accounts.google.com/gsi/ https://oauth2.googleapis.com;
   frame-src https://accounts.google.com/gsi/; img-src 'self' data:; style-src 'self'; object-src 'none';
   base-uri 'self'; form-action 'none'`. `https://oauth2.googleapis.com` is Google's token revoke endpoint
   (`/revoke`), added after the Phase 5 review: the GIS client script (read on 2026-12-20) sends
   `google.accounts.oauth2.revoke` there, so without it the CSP blocked Disconnect's revoke.
   The published-app check (ADR-004) gets a rule that the built `index.html` carries exactly this policy. The e2e
   console-error fixture fails on any CSP violation.
6. **Tests never reach Google**: unit tests inject a fake `fetch` and a fake token source. E2E uses Playwright routes
   for the GIS script and the Drive API, with two browser contexts as two devices sharing one in-memory Drive. The e2e
   builds use a fake client id. The production code has no test switch.

## Alternatives
- The gapi JavaScript client: a second large external script for what four `fetch` calls do. Rejected.
- Authorization-code flow with PKCE and refresh tokens: Google requires a client secret for its web-client token
  exchange, and a static app cannot keep a secret. Rejected.
- Token in memory only: every reload would need a tap before it could sync, so "sync at app start" would never run
  without one. Rejected for the PC case; the phone usually needs a tap anyway (the app is reopened after hours).
- Committing the client id (`.env.production`): simpler, but the user chose the repository variable.

## Consequences
- The user adds the repository variable once. Until then the deployed app shows sync as not set up, and nothing else
  changes.
- On the phone, the first sync of the day takes one tap on "Sync now" (Google's popup may flash and close).
- The CSP also guards against injected scripts in the rest of the app. Any new external origin needs an ADR and a
  policy change.
- Known limitation (user's phone, 2026-12-21): opened from a Firefox "Add to home screen" shortcut, the login succeeds but
  Google's window stays white; from the normal web page it works. Likely reason: the popup cannot reach the app's window to
  hand over the token. The user accepts it. If it must work there, the way is a full-page redirect to Google instead of a
  popup, which needs an authorised redirect URI in the user's Google console.
