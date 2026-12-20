/** Phase 6 reading flows in the built app (T-6-06), on the phone and desktop projects. Synthetic pack only (R24). */
import { KANA_ITEMS } from '../../src/content/kana';
import type { ProgressEvent } from '../../src/domain/events';
import { makeSyntheticPack } from '../support/make-pack';
import { expect, test } from './fixtures';
import { expectNoHorizontalOverflow } from './helpers';
import { E2E_NOW, importSyntheticPack, pauseClock, seedEvents } from './study-helpers';

const FIRST = 'reading:1-literacy-7';
const SECOND = 'reading:3-literacy-10';
const SEEDED_AT = E2E_NOW.getTime() - 86_400_000;

/** Every kana and the lesson 1 Lessons item learned: what the lesson 1 reading needs (R39). */
function learnedForLessonOne(): ProgressEvent[] {
  const lessonOne = makeSyntheticPack()
    .lessons.filter((item) => item.lesson === 1)
    .map((item) => item.id);
  const base = { device: 'seed', ts: SEEDED_AT } as const;
  return [
    { ...base, id: 'seed-1', kind: 'sessionStarted', sessionId: 'seed-kana', category: 'kana', mode: 'learn' },
    { ...base, id: 'seed-2', kind: 'learned', sessionId: 'seed-kana', itemIds: KANA_ITEMS.map((k) => k.id) },
    { ...base, id: 'seed-3', kind: 'sessionStarted', sessionId: 'seed-lesson', category: 'lesson', mode: 'learn' },
    { ...base, id: 'seed-4', kind: 'learned', sessionId: 'seed-lesson', itemIds: lessonOne },
  ];
}

test.describe('reading flows', () => {
  test.beforeEach(async ({ page }) => {
    await pauseClock(page);
  });

  test('R8, R39, R42: a reading unlocks after its lessons are learned, is answered, and shows in Redo with its percent', async ({
    page,
    app,
  }, testInfo) => {
    await importSyntheticPack(page, app, testInfo);
    await page.goto(app.appUrl);
    const tile = page.getByRole('article', { name: 'Reading' });
    await expect(tile.getByText('0 / 2 known')).toBeVisible();
    await tile.getByRole('link', { name: 'New reading' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'No new reading yet' })).toBeVisible();
    await expect(page.getByText('Lesson 1: Kanas: 228, Kanjis: 0, Lessons: 1 to learn.')).toBeVisible();

    // One load after the seed: a second navigation could cut the unlock write of the first one short.
    await seedEvents(page, learnedForLessonOne());
    await page.reload();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' }).click();
    await page.getByRole('article', { name: 'Reading' }).getByRole('link', { name: 'New reading' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'A synthetic self-introduction' })).toBeVisible();
    await page.getByLabel('Answer 1').fill('モリ');
    await page.getByLabel('Answer 2').fill('Ｂ');
    await page.getByRole('button', { name: 'Check answers' }).click();
    await expect(page.getByText('Result: 100 % (2 of 2)')).toBeVisible();
    await expect(page.getByLabel('Answer 1')).not.toBeEditable();
    await expectNoHorizontalOverflow(page, 'main div, main input, main p');

    await page.getByRole('main').getByRole('link', { name: 'Go to the home page' }).click();
    const after = page.getByRole('article', { name: 'Reading' });
    await expect(after.getByText('1 / 2 known')).toBeVisible();
    await expect(after.getByText('Last activity: just now')).toBeVisible();
    await after.getByRole('link', { name: 'Redo' }).click();
    const done = page.getByRole('list', { name: 'Done readings' }).getByRole('link');
    await expect(done).toHaveText(['A synthetic self-introductionLesson 1, 100 %']);

    await page.goto(`${app.appUrl}#/reading/next`);
    await expect(page.getByText('Lesson 3: Kanas: 0, Kanjis: 2, Lessons: 3 to learn.')).toBeVisible();
  });

  test('R9, R38, R41: a self-marked answer is marked by the user and counted', async ({ page, app }, testInfo) => {
    await importSyntheticPack(page, app, testInfo);
    await seedEvents(page, [
      { id: 'seed-u', ts: SEEDED_AT, device: 'seed', kind: 'readingUnlocked', readingIds: [FIRST, SECOND] },
    ]);
    await page.goto(`${app.appUrl}#/reading/${encodeURIComponent(SECOND)}`);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'A synthetic walk by the river' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'a synthetic picture' })).toHaveAttribute('src', /^data:image\/png/);
    await expect(page.getByLabel('Answer 1')).toHaveAttribute('lang', 'ja');
    await page.getByLabel('Answer 1').fill('みっつ');
    await page.getByLabel('Answer 2').fill('やまのそばにかわがある');
    await page.getByLabel('Answer 3').fill('a note that is not counted');
    await page.getByRole('button', { name: 'Check answers' }).click();
    const self = page.getByRole('group', { name: 'Answer 2: mark it yourself' });
    await expect(self.getByText('やまのちかくにかわがありますよ。')).toBeVisible();
    await expect(page.getByText(/Result:/)).toHaveCount(0);
    await self.getByRole('button', { name: 'I was right' }).click();
    await expect(page.getByText('Result: 100 % (2 of 2)')).toBeVisible();
    await expectNoHorizontalOverflow(page, 'main div, main textarea, main p, main button');

    await page.goto(`${app.appUrl}#/browse/reading`);
    const rows = page.getByRole('list', { name: 'Readings' }).getByRole('listitem');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Lesson 1: New');
    await expect(rows.nth(1)).toContainText('Lesson 3: 100 %, known');
  });
});
