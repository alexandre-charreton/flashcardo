/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />
interface ImportMetaEnv {
  /** The Google OAuth Web client id (ADR-017 §1): CI repository variable, or .env.local. Absent: sync is off. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}
declare const __BUILD_INFO__: import('./domain/version').BuildInfo;
