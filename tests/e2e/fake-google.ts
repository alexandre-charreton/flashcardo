/**
 * Google stand-ins for the e2e flows (ADR-017 §6): the Identity Services script and the Drive REST API, served through
 * Playwright routes. Two contexts that share one fake Drive are two devices of one Google account. The production code
 * runs unchanged.
 */
import type { BrowserContext } from '@playwright/test';
import { createFakeDriveServer, type FakeDriveServer } from '../support/fake-drive-server';

export const E2E_TOKEN = 'e2e-token';

/** One Drive for every device of a test. */
export const createFakeDriveStore = (): FakeDriveServer => createFakeDriveServer({ token: E2E_TOKEN });

/** google.accounts.oauth2 that grants the asked scope at once (a microtask: the tests pause the clock). */
const GIS_STUB = `
window.google = { accounts: { oauth2: {
  initTokenClient: (config) => ({
    requestAccessToken: () => {
      Promise.resolve().then(() => config.callback({ access_token: '${E2E_TOKEN}', expires_in: 3599, scope: config.scope }));
    },
  }),
  hasGrantedAllScopes: (response, scope) => (response.scope || '').split(' ').includes(scope),
  revoke: (token, done) => { done(); },
} } };
`;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, PUT, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, x-upload-content-type',
  'access-control-expose-headers': 'location',
};

export async function fakeGoogle(context: BrowserContext, drive: FakeDriveServer): Promise<void> {
  await context.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: GIS_STUB }),
  );
  await context.route('https://www.googleapis.com/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    const answer = drive.handle({
      method: request.method(),
      url: request.url(),
      headers: await request.allHeaders(),
      body: request.postDataBuffer()?.toString('utf8') ?? '',
    });
    await route.fulfill({ status: answer.status, headers: { ...answer.headers, ...CORS }, body: answer.body });
  });
}
