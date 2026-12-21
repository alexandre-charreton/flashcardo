/** Phase 7 grammar flow in the built app (T-7-06), on the phone and desktop projects. Synthetic pack only (R24). */
import type { Page } from '@playwright/test';
import type { ContentPack } from '../../src/content/schema';
import { isGrammar, isWord } from '../../src/domain/items';
import { makeSyntheticPack } from '../support/make-pack';
import { expect, test } from './fixtures';
import { expectNoHorizontalOverflow } from './helpers';
import { importSyntheticPack, learnedEvents, pauseClock, seedEvents } from './study-helpers';

/** The synthetic pack, its one explanation made longer than any screen. */
function packWithLongExplanation(): ContentPack {
  const [point] = makeSyntheticPack().grammarPoints ?? [];
  if (!point) throw new Error('fixture has no grammar point');
  const more = Array.from({ length: 60 }, (_, n) => ({
    t: 'p' as const,
    c: [`More about it, line ${String(n + 1)}.`],
  }));
  return makeSyntheticPack({ grammarPoints: [{ ...point, body: [...point.body, ...more] }] });
}

/** The synthetic pack, its first grammar page with a table larger than a phone's screen. */
function packWithLargeTable(): ContentPack {
  const pack = makeSyntheticPack();
  const cells = ['Synthetic', 'nationality', 'description', 'occupation', 'handwriting', 'conversation'];
  const table = {
    t: 'table' as const,
    c: Array.from({ length: 16 }, () => ({
      t: 'tr' as const,
      c: cells.map((text) => ({ t: 'td' as const, c: [text] })),
    })),
  };
  return makeSyntheticPack({
    lessons: pack.lessons.map((item) =>
      isGrammar(item) && item.id === 'lesson:gr:4-grammar-1'
        ? { ...item, instruction: ['Use the table.', table] }
        : item,
    ),
  });
}

/** The cues of 'lesson:gr:4-grammar-1' by the prompt's text (a ruby shows its reading in the text). */
const CUES: Readonly<Record<string, { readonly options: readonly string[]; readonly right: string }>> = {
  みる: {
    options: ['みてください。', 'みるください。', 'ごらんください。', 'みください。'],
    right: 'ごらんください。',
  },
  たべる: { options: ['たべるください。', 'たべてください。', 'たべください。'], right: 'たべてください。' },
  書かく: { options: ['かいてください。', 'かくてください。'], right: 'かいてください。' },
};

const question = (page: Page) => page.getByRole('region', { name: 'Question' });
const options = (page: Page) => question(page).getByRole('list', { name: 'Options' }).getByRole('button');

/** Answers with the first option and goes on, whatever the outcome. */
async function answerAnyhow(page: Page): Promise<void> {
  await options(page).first().click();
  const status = page.getByRole('status');
  await expect(status).not.toBeEmpty();
  if ((await status.textContent()) === 'Correct!') await page.clock.runFor(1200);
  else await page.getByRole('button', { name: 'Continue' }).click();
}

/** The total of the counter 'Check 1 of 7' or 'Question 1 of 8'. */
async function totalOf(page: Page, word: 'Check' | 'Question'): Promise<number> {
  const text = (await page.getByText(new RegExp(`^${word} 1 of \\d+$`)).textContent()) ?? '';
  return Number(text.split(' of ')[1]);
}

test.describe('grammar flow', () => {
  test.beforeEach(async ({ page }) => {
    await pauseClock(page);
  });

  test('R22, R30: with a large table in the instruction, the cue and the first options are on screen when the time starts', async ({
    page,
    app,
  }, testInfo) => {
    await importSyntheticPack(page, app, testInfo, packWithLargeTable());
    await seedEvents(page, learnedEvents({ lesson: ['lesson:gr:4-grammar-1'] }));
    await page.goto(`${app.appUrl}#/quiz/lesson`);
    await expect(page.getByRole('timer', { name: 'Time left' })).toHaveText('24 s');
    await expect(question(page).getByTestId('prompt')).toBeInViewport({ ratio: 1 });
    await expect(options(page).nth(0)).toBeInViewport({ ratio: 1 });
    await expect(options(page).nth(1)).toBeInViewport({ ratio: 1 });
    // The whole table is still there to read: it scrolls inside its box, and no word is broken in the middle.
    const instruction = question(page).getByTestId('instruction');
    const box = await instruction.evaluate((e) => ({
      client: e.clientHeight,
      scroll: e.scrollHeight,
      linesPerCell: Math.max(
        ...[...e.querySelectorAll('td')].map((td) => {
          const range = document.createRange();
          range.selectNodeContents(td);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        }),
      ),
    }));
    expect(box.scroll).toBeGreaterThan(box.client);
    expect(box.linesPerCell).toBe(1);
    await expectNoHorizontalOverflow(page, 'main section, main button');
    // The keyboard can scroll it.
    await instruction.focus();
    await page.keyboard.press('End');
    await page.clock.runFor(500);
    await expect.poll(() => instruction.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  });

  test('R30, R52: a grammar item is learned with its card and asked with its instruction, options and doubled timer', async ({
    page,
    app,
  }, testInfo) => {
    await importSyntheticPack(page, app, testInfo, packWithLongExplanation());
    // Every word is learned, so the next new Lessons items are the two grammar pages.
    const words = makeSyntheticPack().lessons.filter(isWord);
    await seedEvents(page, learnedEvents({ lesson: words.map((item) => item.id) }));
    await page.goto(`${app.appUrl}#/learn/lesson`);

    await expect(page.getByText('Card 1 of 2')).toBeVisible();
    const card = page.getByRole('article', { name: 'Learn card' });
    await expect(card.getByRole('heading', { level: 2 })).toHaveText('Xてください');
    const explanation = card.getByRole('region', { name: 'Explanation' });
    await expect(explanation).toContainText('A polite request.');
    await expect(card.getByRole('list', { name: 'Examples' }).getByRole('listitem')).toHaveText([
      'みる → みてください。',
      'たべる → たべてください。',
    ]);
    // R52.4: a long explanation scrolls inside its box, so Next stays within a short scroll of the card's top.
    const box = await explanation.evaluate((e) => ({
      client: e.clientHeight,
      scroll: e.scrollHeight,
      page: document.documentElement.scrollHeight,
      window: window.innerHeight,
    }));
    expect(box.scroll).toBeGreaterThan(2 * box.client);
    expect(box.client).toBeLessThanOrEqual(0.45 * box.window);
    expect(box.page).toBeLessThan(1.5 * box.window);
    await expectNoHorizontalOverflow(page, 'main article, main section, main button');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(card.getByRole('heading', { level: 2 })).toHaveText('Counting things');
    await expect(explanation).toHaveCount(0);
    await page.getByRole('button', { name: 'Start the checks' }).click();
    const checks = await totalOf(page, 'Check');
    for (let n = 1; n <= checks; n++) {
      await expect(page.getByText(`Check ${String(n)} of ${String(checks)}`)).toBeVisible();
      await answerAnyhow(page);
    }
    await expect(page.getByText('You learned 2 new items.')).toBeVisible();

    await page.goto(`${app.appUrl}#/quiz/lesson`);
    const total = await totalOf(page, 'Question');
    let asked = false;
    for (let n = 1; n <= total && !asked; n++) {
      await expect(page.getByText(`Question ${String(n)} of ${String(total)}`)).toBeVisible();
      const timer = page.getByRole('timer', { name: 'Time left' });
      const isGrammar = (await question(page).getAttribute('data-format')) === 'grammar-cue';
      // R30.1: double the time of a word at the same score.
      await expect(timer).toHaveText(isGrammar ? '24 s' : '12 s');
      if (isGrammar && (await question(page).getByTestId('instruction').count()) === 1) {
        asked = true;
        await expect(question(page).getByTestId('instruction')).toContainText('Ask politely');
        await expect(question(page).getByTestId('instruction').getByRole('table')).toBeVisible();
        const prompt = (await question(page).getByTestId('prompt').textContent()) ?? '';
        // A cue is often a whole sentence: text size, not glyph size, so the options stay near on a phone.
        const size = await question(page)
          .getByTestId('prompt')
          .locator('span')
          .first()
          .evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
        expect(size).toBeLessThanOrEqual(24);
        const cue = CUES[prompt];
        if (!cue) throw new Error(`unknown cue "${prompt}"`);
        const texts = (await options(page).allTextContents()).map((t) => t.replace(/^\d/, ''));
        expect([...texts].sort()).toEqual([...cue.options].sort());
        await expectNoHorizontalOverflow(page, 'main section, main button');
        await options(page).nth(texts.indexOf(cue.right)).click();
        await expect(page.getByRole('status')).toHaveText('Correct!');
      } else await answerAnyhow(page);
    }
    expect(asked, 'the grammar page was asked in the Quiz').toBe(true);

    await page.goto(`${app.appUrl}#/browse/lesson?lesson=4`);
    await page.getByRole('link', { name: /^Xてください.*page 1, problem I.*grammar.*L4$/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Grammar' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Explanation' })).toContainText('A polite request.');
    await expectNoHorizontalOverflow(page, 'main section, main ol, main dl');
  });
});
