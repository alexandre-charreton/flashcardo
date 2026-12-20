/**
 * Phase 5 sync between two devices (T-5-07): two browser contexts share one stand-in Google Drive (fake-google.ts).
 * Projects pixel7 and desktop; Playwright's paused clock, no real waits; the console-error fixture also catches any
 * Content-Security-Policy violation.
 */
import { writeFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import { makeSyntheticPack } from '../support/make-pack';
import type { FakeDriveServer } from '../support/fake-drive-server';
import { createFakeDriveStore, fakeGoogle } from './fake-google';
import { expect, test } from './fixtures';
import { learnKanas, pauseClock } from './study-helpers';

// The service worker is not under test here; blocking it keeps every request visible to the routes.
test.use({ serviceWorkers: 'block' });

async function deviceOn(context: BrowserContext, drive: FakeDriveServer, page?: Page): Promise<Page> {
  await fakeGoogle(context, drive);
  const opened = page ?? (await context.newPage());
  await pauseClock(opened);
  return opened;
}

const panel = (page: Page) => page.getByRole('region', { name: 'Google Drive sync' });

async function connect(page: Page, appUrl: string): Promise<void> {
  await page.goto(`${appUrl}#/settings`);
  await panel(page).getByRole('button', { name: 'Connect Google Drive' }).click();
  await expect(panel(page).getByText('Last synced: just now.')).toBeVisible();
}

/** Events on Drive, summed over every device's month files. */
const eventsOnDrive = (drive: FakeDriveServer): number =>
  drive
    .files()
    .filter((f) => f.name.startsWith('events.'))
    .reduce((n, f) => n + Number(f.appProperties.count ?? 0), 0);

test.describe('sync between two devices', () => {
  test('D3: Kanas learned on device A show as learned on device B after Sync now', async ({
    page,
    context,
    newContext,
    app,
  }) => {
    const drive = createFakeDriveStore();
    const a = await deviceOn(context, drive, page);
    await connect(a, app.appUrl);
    await learnKanas(a, app.appUrl);
    // sessionStarted, 5 check answers, learned: sent by the sync that the end of the session asks for.
    await expect.poll(() => eventsOnDrive(drive)).toBe(7);

    const b = await deviceOn(await newContext({ serviceWorkers: 'block' }), drive);
    await connect(b, app.appUrl);
    await b.goto(app.appUrl);
    await expect(b.getByRole('article', { name: 'Kanas' }).getByText('Last activity: just now')).toBeVisible();
    await b.goto(`${app.appUrl}#/learn/kana`);
    await expect(b.getByTestId('card-glyph')).toHaveText('か');
  });

  test('R24: the content pack imported on device A is downloaded by device B', async ({
    page,
    context,
    newContext,
    app,
  }, testInfo) => {
    const drive = createFakeDriveStore();
    const a = await deviceOn(context, drive, page);
    await connect(a, app.appUrl);
    // Written under test-results/ (git-ignored); the name avoids the content-pack*.json pattern.
    const file = testInfo.outputPath('synthetic-pack.json');
    writeFileSync(file, JSON.stringify(makeSyntheticPack()));
    await a.goto(`${app.appUrl}#/import`);
    await a.getByLabel('Content pack file').setInputFiles(file);
    await a.getByRole('button', { name: 'Import' }).click();
    await expect(a.getByRole('status')).toHaveText('Content pack imported.');
    await expect.poll(() => drive.files().some((f) => f.name === 'content-pack.json')).toBe(true);

    const b = await deviceOn(await newContext({ serviceWorkers: 'block' }), drive);
    await connect(b, app.appUrl);
    await b.goto(app.appUrl);
    await expect(b.getByText('Content pack: 3 kanji, 6 Lessons items · built 2026-12-19')).toBeVisible();
    await expect(b.getByRole('article', { name: 'Kanjis' }).getByText('0 / 3 known')).toBeVisible();
  });

  test('R46: settings saved on device A are used on device B after a sync', async ({
    page,
    context,
    newContext,
    app,
  }) => {
    const drive = createFakeDriveStore();
    const a = await deviceOn(context, drive, page);
    await connect(a, app.appUrl);
    await a.getByLabel('New items per Learning session').fill('3');
    await a.getByRole('button', { name: 'Save settings' }).click();
    await expect(a.getByText('Settings saved.')).toBeVisible();
    await expect.poll(() => drive.files().some((f) => f.name.startsWith('settings.'))).toBe(true);

    const b = await deviceOn(await newContext({ serviceWorkers: 'block' }), drive);
    await connect(b, app.appUrl);
    await b.goto(`${app.appUrl}#/learn/kana`);
    await expect(b.getByText('Card 1 of 3')).toBeVisible();
  });

  test('D3: Disconnect on a device stops sync there and keeps its progress', async ({ page, context, app }) => {
    const drive = createFakeDriveStore();
    const a = await deviceOn(context, drive, page);
    let driveCalls = 0;
    context.on('request', (request) => {
      if (request.url().startsWith('https://www.googleapis.com/') && request.method() !== 'OPTIONS') driveCalls += 1;
    });
    await connect(a, app.appUrl);
    await panel(a).getByRole('button', { name: 'Disconnect' }).click();
    await expect(panel(a).getByRole('button', { name: 'Connect Google Drive' })).toBeVisible();
    const before = driveCalls;
    await learnKanas(a, app.appUrl);
    await a.getByRole('main').getByRole('link', { name: 'Home' }).click();
    await expect(a.getByRole('link', { name: 'Sync your devices with Google Drive' })).toBeVisible();
    await expect(a.getByRole('article', { name: 'Kanas' }).getByText('Last activity: just now')).toBeVisible();
    expect(driveCalls).toBe(before);
    expect(eventsOnDrive(drive)).toBe(0);
  });
});
