/**
 * The few Google Identity Services types Flashcardo uses (ADR-017 §1). Written here instead of adding
 * @types/google.accounts: no new dependency for five members.
 */
export interface GoogleTokenResponse {
  readonly access_token?: string;
  readonly expires_in?: number | string;
  readonly scope?: string;
  readonly error?: string;
  readonly error_description?: string;
}

export interface GoogleTokenClientConfig {
  client_id: string;
  scope: string;
  callback: (response: GoogleTokenResponse) => void;
  error_callback?: (error: { type: string; message?: string }) => void;
}

export interface GoogleOAuth2 {
  initTokenClient(config: GoogleTokenClientConfig): { requestAccessToken(overrides?: { prompt?: string }): void };
  hasGrantedAllScopes(response: GoogleTokenResponse, scope: string): boolean;
  revoke(accessToken: string, done: () => void): void;
}

/** The window once Google's script has run. */
export type GisWindow = Window & { google?: { accounts?: { oauth2?: GoogleOAuth2 } } };
