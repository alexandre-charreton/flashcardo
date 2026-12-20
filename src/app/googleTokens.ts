/** TokenSource over Google Identity Services, loaded from Google on first use (ADR-017 §1, §3). */
import { TokenPopupError, type TokenSource } from '../sync/controller';
import type { GisWindow, GoogleOAuth2 } from './gis';

export const GIS_SCRIPT = 'https://accounts.google.com/gsi/client';
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

export function createGisTokenSource(win: GisWindow, clientId: string): TokenSource {
  let loading: Promise<GoogleOAuth2> | null = null;

  const load = (): Promise<GoogleOAuth2> => {
    loading ??= new Promise<GoogleOAuth2>((resolve, reject) => {
      const ready = win.google?.accounts?.oauth2;
      if (ready) {
        resolve(ready);
        return;
      }
      const script = win.document.createElement('script');
      script.src = GIS_SCRIPT;
      script.async = true;
      script.addEventListener('load', () => {
        const oauth2 = win.google?.accounts?.oauth2;
        if (oauth2) resolve(oauth2);
        else fail();
      });
      const fail = (): void => {
        loading = null; // the next request tries again
        script.remove();
        reject(new Error('Google sign-in could not be loaded. Check the connection.'));
      };
      script.addEventListener('error', fail);
      win.document.head.append(script);
    });
    return loading;
  };

  return {
    preload() {
      load().catch(() => undefined); // a failure shows at the next request
    },

    async request(prompt) {
      const oauth2 = await load();
      return new Promise((resolve, reject) => {
        const client = oauth2.initTokenClient({
          client_id: clientId,
          scope: DRIVE_SCOPE,
          callback: (response) => {
            if (response.error !== undefined || response.access_token === undefined) {
              reject(new Error(`Google sign-in failed: ${response.error_description ?? response.error ?? 'no token'}`));
            } else if (!oauth2.hasGrantedAllScopes(response, DRIVE_SCOPE)) {
              reject(new Error('Google Drive access was not granted.'));
            } else {
              resolve({ accessToken: response.access_token, expiresInSeconds: Number(response.expires_in ?? 0) });
            }
          },
          error_callback: (error) => {
            if (error.type === 'popup_failed_to_open' || error.type === 'popup_closed') {
              reject(new TokenPopupError('The Google window was blocked or closed.'));
            } else {
              reject(new Error(error.message ?? 'Google sign-in failed.'));
            }
          },
        });
        client.requestAccessToken({ prompt: prompt === 'consent' ? 'consent' : '' });
      });
    },

    async revoke(accessToken) {
      const oauth2 = await load();
      await new Promise<void>((resolve) => {
        oauth2.revoke(accessToken, resolve);
      });
    },
  };
}
