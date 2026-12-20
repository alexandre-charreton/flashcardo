/**
 * The app's Content-Security-Policy (ADR-017 §5). The build puts it in index.html as a <meta> (GitHub Pages cannot set
 * headers), and the published-app check (tools/lib/dist-check.ts) refuses a build without exactly this policy.
 * A new external origin needs an ADR and a change here.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  // oauth2.googleapis.com: the token revoke that Disconnect asks GIS for.
  "connect-src 'self' https://www.googleapis.com https://accounts.google.com/gsi/ https://oauth2.googleapis.com",
  'frame-src https://accounts.google.com/gsi/',
  "img-src 'self' data:",
  "style-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

export function cspMetaTag(): string {
  return `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`;
}
