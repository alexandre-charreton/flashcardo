/**
 * Accessibility of the main screens (T-7-06; decisions.md 2026-12-20, Phase 7 scope): every control has an accessible
 * name, there is one `h1`, and the keyboard focus is visible. Phone and desktop projects, synthetic pack only (R24).
 */
import type { Page, TestInfo } from '@playwright/test';
import { KANA_ITEMS } from '../../src/content/kana';
import { isWord } from '../../src/domain/items';
import { makeSyntheticPack } from '../support/make-pack';
import { expect, test } from './fixtures';
import type { PagesServer } from './server';
import { importSyntheticPack, learnedEvents, pauseClock, seedEvents } from './study-helpers';

const CONTROLS = 'button|link|textbox|searchbox|combobox|listbox|checkbox|radio|spinbutton|slider|switch|img';

/** The lines of the page's accessibility tree with a control, and those whose control has no name. */
async function controlsOf(page: Page): Promise<{ readonly all: string[]; readonly unnamed: string[] }> {
  const lines = (await page.locator('body').ariaSnapshot()).split('\n');
  const all = lines.filter((line) => new RegExp(`^\\s*- '?(${CONTROLS})\\b`).test(line));
  return { all, unnamed: all.filter((line) => !new RegExp(`^\\s*- '?(${CONTROLS}) "[^"]`).test(line)) };
}

/** Tabs through the page (at most `max` stops) and returns the stops, and those without a visible outline. */
async function tabStops(page: Page, max = 40): Promise<{ readonly count: number; readonly invisible: string[] }> {
  const seen = new Set<string>();
  const invisible: string[] = [];
  // The walk may start in the middle (after a click) and passes the page's end once, so the end does not stop it.
  for (let presses = 0; presses <= max + 1 && seen.size < max; presses++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const element = document.activeElement;
      if (element === null || element === document.body) return null;
      const index = [...document.querySelectorAll('*')].indexOf(element);
      const { outlineStyle, outlineWidth, outlineOffset, outlineColor, backgroundColor } = getComputedStyle(element);
      // An ancestor that clips its overflow (a scrolling tab bar) can cut the outline off.
      const reach = parseFloat(outlineOffset) + parseFloat(outlineWidth);
      const box = element.getBoundingClientRect();
      let clipped = false;
      for (let up = element.parentElement; up !== null && up !== document.body; up = up.parentElement) {
        if (getComputedStyle(up).overflow === 'visible') continue;
        const clip = up.getBoundingClientRect();
        clipped ||=
          box.left - reach < clip.left - 0.5 ||
          box.top - reach < clip.top - 0.5 ||
          box.right + reach > clip.right + 0.5 ||
          box.bottom + reach > clip.bottom + 0.5;
      }
      // An outline drawn inside the element needs another colour than its background.
      const hidden = reach <= 0 && outlineColor === backgroundColor;
      return {
        key: `${String(index)} ${element.tagName.toLowerCase()} ${(element.textContent ?? '').slice(0, 30)}`,
        visible:
          outlineStyle !== 'none' &&
          parseFloat(outlineWidth) >= 2 &&
          outlineColor !== 'rgba(0, 0, 0, 0)' &&
          !clipped &&
          !hidden,
      };
    });
    if (stop === null) continue;
    if (seen.has(stop.key)) break;
    seen.add(stop.key);
    if (!stop.visible) invisible.push(stop.key);
  }
  return { count: seen.size, invisible };
}

const WORDS = makeSyntheticPack()
  .lessons.filter(isWord)
  .map((item) => item.id);
const ALL_LESSONS = makeSyntheticPack().lessons.map((item) => item.id);

interface Screen {
  readonly name: string;
  readonly open: (page: Page, app: PagesServer) => Promise<void>;
}

/** Opens a hash address in the loaded app: the screen reads the seeded events when it opens. No reload, because page
 *  loads are what stalls on the dev PC (ADR-003). */
async function load(page: Page, app: PagesServer, hash: string): Promise<void> {
  await page.goto(`${app.appUrl}#${hash}`);
}

const SCREENS: readonly Screen[] = [
  {
    name: 'Home',
    open: async (page, app) => {
      await load(page, app, '/');
      await expect(page.getByRole('list', { name: 'Categories' })).toBeVisible();
    },
  },
  {
    name: 'Browse',
    open: async (page, app) => {
      await load(page, app, '/browse/lesson');
      await expect(page.getByRole('list', { name: 'Items' })).toBeVisible();
    },
  },
  {
    name: 'the kana chart',
    open: async (page, app) => {
      await load(page, app, '/browse/kana');
      await expect(page.getByRole('navigation', { name: 'Script' })).toBeVisible();
    },
  },
  {
    name: 'a Learn card',
    open: async (page, app) => {
      await seedEvents(page, learnedEvents({ lesson: WORDS }));
      await load(page, app, '/learn/lesson');
      await expect(page.getByRole('region', { name: 'Explanation' })).toBeVisible();
    },
  },
  {
    name: 'a question',
    open: async (page, app) => {
      await seedEvents(page, learnedEvents({ lesson: ALL_LESSONS }));
      await load(page, app, '/quiz/lesson');
      await expect(page.getByRole('region', { name: 'Question' })).toBeVisible();
    },
  },
  {
    name: 'a reading',
    open: async (page, app) => {
      await seedEvents(page, learnedEvents({ kana: KANA_ITEMS.map((k) => k.id), lesson: ALL_LESSONS }));
      await load(page, app, '/');
      await page.getByRole('article', { name: 'Reading' }).getByRole('link', { name: 'New reading' }).click();
      await expect(page.getByLabel('Answer 1')).toBeVisible();
    },
  },
  {
    name: 'Settings',
    open: async (page, app) => {
      await load(page, app, '/settings');
      await expect(page.getByRole('button', { name: 'Save settings' })).toBeVisible();
    },
  },
  {
    name: 'Scores',
    open: async (page, app) => {
      await load(page, app, '/scores/lesson');
      await expect(page.getByRole('list', { name: 'Items' })).toBeVisible();
    },
  },
];

async function setUp(page: Page, app: PagesServer, testInfo: TestInfo): Promise<void> {
  await pauseClock(page);
  await importSyntheticPack(page, app, testInfo);
}

test.describe('accessibility', () => {
  for (const { name, open } of SCREENS) {
    test(`Phase 7 accessibility: every control on the main screens has an accessible name and the focus is visible (${name})`, async ({
      page,
      app,
    }, testInfo) => {
      await setUp(page, app, testInfo);
      await open(page, app);
      const { all, unnamed } = await controlsOf(page);
      expect(all.length, 'controls found').toBeGreaterThan(4); // more than the main navigation
      expect(unnamed, 'controls without an accessible name').toEqual([]);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      const stops = await tabStops(page);
      expect(stops.count, 'tab stops').toBeGreaterThan(4);
      expect(stops.invisible, 'tab stops without a visible outline').toEqual([]);
    });
  }

  test('Phase 7 accessibility: the check itself finds an unnamed control and a hidden focus', async ({ page }) => {
    await page.setContent(
      '<a href="#a">Named</a><a href="#b"></a><button style="outline: none">x</button><button></button><input>',
    );
    const { all, unnamed } = await controlsOf(page);
    expect(all).toHaveLength(5);
    expect(unnamed).toHaveLength(3);
    expect((await tabStops(page)).invisible.some((stop) => stop.endsWith('button x'))).toBe(true);
  });
});
