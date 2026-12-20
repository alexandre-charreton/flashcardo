# Security review: Phase 5 (sync), range 7fa40e3^..e9bfd53

Date: 2026-12-20. Done by hand in the main session: the /security-review skill could not run here (it diffs against
`origin/HEAD`, which this clone does not have, and the phase was already pushed).

## Scope
Google sign-in (`src/app/googleTokens.ts`, `gis.ts`), the Drive adapter (`src/sync/driveAdapter.ts`), the engine,
controller, file formats and event schema (`src/sync/`), the stored token (`src/data/syncStateRepository.ts`,
`dexieSyncStateRepository.ts`), the CSP (`src/app/csp.ts`, `vite.config.ts`, `tools/lib/dist-check.ts`), the sync UI and
the wiring (`src/ui/Sync*.tsx`, `src/main.tsx`).

## Checked, no finding
- **Token handling**: only in the `Authorization` header, never in a URL or a log (grep: no `console.log`/`info` in
  `src`). A resumable upload address must have origin `https://www.googleapis.com` before the token is sent there.
  The scope is `drive.appdata` only, checked with `hasGrantedAllScopes` after each grant. No refresh token exists.
- **Stored token** (IndexedDB `sync` row, about 1 h of life): an accepted risk (ADR-017 §3). It reaches only the app's
  own Drive folder, and script running in the page could use Drive from the page anyway.
- **CSP**: no `'unsafe-inline'` or `'unsafe-eval'`. Scripts come only from `'self'` and the one GIS URL. `connect-src`
  allows the Drive API, GIS and the revoke endpoint. `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`. The
  published-app check refuses a build without exactly this policy.
- **Data read from Drive**: every event line goes through the zod schema, and its device must match the file name.
  Settings must have the right format, version and valid values. A pack goes through `parseContentPack`. Size limits
  are checked before download. File ids are URL-encoded. Other names are ignored.
- **Rendering**: no `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function` in `src`. Google's error messages
  are shown as React text.
- **Client id**: public by design. It is a repository variable, not a secret, and it is not in git.
- **Tests**: no test reaches Google. Unit tests use fakes. Every e2e context stubs Google's origins
  (`tests/e2e/fixtures.ts`), and `fakeGoogle` replaces them in the sync flows.

## Found and fixed in the Phase 5 review (e9bfd53)
- The CSP blocked the token revoke (`https://oauth2.googleapis.com/revoke`, the target of GIS `oauth2.revoke`). The
  token stayed valid at Google after Disconnect. The origin is now allowed, and Disconnect no longer waits for the
  answer.
- A Google grant that arrived after Disconnect connected the device again. Late grants are now revoked and dropped.

## Noted, not changed
- A device whose clock is far in the future gives its settings a `savedAt` that wins until a later save. Robustness,
  not security: every file in the folder comes from the user's own devices (`appDataFolder` is private to the app).
