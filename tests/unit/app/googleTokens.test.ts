// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { GoogleTokenClientConfig, GoogleTokenResponse } from '../../../src/app/gis';
import { createGisTokenSource, DRIVE_SCOPE, GIS_SCRIPT } from '../../../src/app/googleTokens';
import { TokenPopupError } from '../../../src/sync/controller';

type TokenClientConfig = GoogleTokenClientConfig;
const observers: MutationObserver[] = [];

/** A stand-in for google.accounts.oauth2 whose popup answers with `answer`. */
function fakeOauth2(answer: (config: TokenClientConfig, prompt: string) => void) {
  const seen: { configs: TokenClientConfig[]; prompts: string[]; revoked: string[] } = {
    configs: [],
    prompts: [],
    revoked: [],
  };
  const oauth2 = {
    initTokenClient(config: TokenClientConfig) {
      seen.configs.push(config);
      return {
        requestAccessToken(overrides?: { prompt?: string }) {
          const prompt = overrides?.prompt ?? 'none';
          seen.prompts.push(prompt);
          answer(config, prompt);
        },
      };
    },
    hasGrantedAllScopes: (response: GoogleTokenResponse, scope: string) =>
      (response.scope ?? '').split(' ').includes(scope),
    revoke(token: string, done: () => void) {
      seen.revoked.push(token);
      done();
    },
  };
  return { oauth2, seen };
}

/** Answers the script tag the source adds by installing `google` on the window and firing load. */
function serveScript(oauth2: unknown): () => HTMLScriptElement[] {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLScriptElement) {
          (window as unknown as { google: unknown }).google = { accounts: { oauth2 } };
          node.dispatchEvent(new Event('load'));
        }
      }
    }
  });
  observer.observe(document.head, { childList: true });
  observers.push(observer);
  return () => [...document.head.querySelectorAll('script')];
}

afterEach(() => {
  for (const observer of observers.splice(0)) observer.disconnect();
  document.head.innerHTML = '';
  delete (window as unknown as { google?: unknown }).google;
});

describe('Google Identity Services token source', () => {
  it('D4: the GIS script is loaded once from Google, and a grant without the Drive scope is refused', async () => {
    let scope = DRIVE_SCOPE;
    const { oauth2, seen } = fakeOauth2((config) => {
      config.callback({ access_token: 'abc', expires_in: 3599, scope });
    });
    const scripts = serveScript(oauth2);
    const source = createGisTokenSource(window, 'client-1.apps.googleusercontent.com');
    source.preload();
    expect(await source.request('consent')).toEqual({ accessToken: 'abc', expiresInSeconds: 3599 });
    expect(await source.request('auto')).toEqual({ accessToken: 'abc', expiresInSeconds: 3599 });
    expect(scripts().map((s) => s.src)).toEqual([GIS_SCRIPT]);
    expect(seen.configs[0]).toMatchObject({ client_id: 'client-1.apps.googleusercontent.com', scope: DRIVE_SCOPE });
    expect(seen.prompts).toEqual(['consent', '']);
    scope = 'email';
    await expect(source.request('auto')).rejects.toThrow('Google Drive access was not granted.');
    await source.revoke('abc');
    expect(seen.revoked).toEqual(['abc']);
  });

  it('D4: a blocked or closed Google window is a TokenPopupError; other Google errors keep their message', async () => {
    let type = 'popup_failed_to_open';
    const { oauth2 } = fakeOauth2((config) => {
      if (type === 'denied') config.callback({ error: 'access_denied', error_description: 'The user said no.' });
      else config.error_callback?.({ type, message: 'Popup window failed to open' });
    });
    serveScript(oauth2);
    const source = createGisTokenSource(window, 'client-1');
    await expect(source.request('consent')).rejects.toBeInstanceOf(TokenPopupError);
    type = 'popup_closed';
    await expect(source.request('consent')).rejects.toBeInstanceOf(TokenPopupError);
    type = 'unknown';
    await expect(source.request('consent')).rejects.toThrow('Popup window failed to open');
    type = 'denied';
    await expect(source.request('consent')).rejects.toThrow('Google sign-in failed: The user said no.');
  });

  it('D4: a Google script that cannot load is reported, and the next request tries again', async () => {
    const source = createGisTokenSource(window, 'client-1');
    const failing = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) node.dispatchEvent(new Event('error'));
    });
    failing.observe(document.head, { childList: true });
    observers.push(failing);
    await expect(source.request('consent')).rejects.toThrow(
      'Google sign-in could not be loaded. Check the connection.',
    );
    failing.disconnect();
    const { oauth2 } = fakeOauth2((config) => {
      config.callback({ access_token: 'x', expires_in: 10, scope: DRIVE_SCOPE });
    });
    serveScript(oauth2);
    expect(await source.request('consent')).toEqual({ accessToken: 'x', expiresInSeconds: 10 });
  });

  it('D4: a Google script already on the page is used without loading it again', async () => {
    const { oauth2 } = fakeOauth2((config) => {
      config.callback({ access_token: 'ready', expires_in: '60', scope: DRIVE_SCOPE });
    });
    (window as unknown as { google: unknown }).google = { accounts: { oauth2 } };
    const source = createGisTokenSource(window, 'client-1');
    expect(await source.request('auto')).toEqual({ accessToken: 'ready', expiresInSeconds: 60 });
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
  });

  it('D4: a script that loads without Google sign-in in it is reported as not loaded', async () => {
    const empty = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) node.dispatchEvent(new Event('load'));
    });
    empty.observe(document.head, { childList: true });
    observers.push(empty);
    const source = createGisTokenSource(window, 'client-1');
    await expect(source.request('consent')).rejects.toThrow(
      'Google sign-in could not be loaded. Check the connection.',
    );
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
  });
});
