import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { assertInsideContentSrc, findDeck, parseBuildArgs } from '../../../../tools/lib/pack/cli';

const ROOT = resolve(tmpdir(), 'flashcardo-repo');

describe('build-content-pack CLI', () => {
  const made: string[] = [];
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });

  it('R24: the output folder must be inside content-src', () => {
    for (const ok of [
      join(ROOT, 'content-src', 'build'),
      'content-src/build',
      join(ROOT, 'content-src'),
      'content-src/a/b',
    ]) {
      expect(() => assertInsideContentSrc(ok, ROOT)).not.toThrow();
    }
    for (const bad of [
      ROOT,
      join(ROOT, 'src'),
      join(ROOT, 'content-src-x'),
      'content-src/../docs',
      '../elsewhere',
      tmpdir(),
    ]) {
      expect(() => assertInsideContentSrc(bad, ROOT)).toThrow(/must be inside .*content-src/);
    }
  });

  it('R24: unknown arguments are rejected', () => {
    expect(parseBuildArgs([], ROOT)).toEqual({ out: join(ROOT, 'content-src', 'build') });
    expect(parseBuildArgs(['--deck', 'decks/x.apkg', '--out', 'content-src/tmp'], ROOT)).toEqual({
      deck: resolve(ROOT, 'decks/x.apkg'),
      out: resolve(ROOT, 'content-src/tmp'),
    });
    expect(() => parseBuildArgs(['--force'], ROOT)).toThrow(/unknown argument "--force"/);
    expect(() => parseBuildArgs(['stray'], ROOT)).toThrow(/unknown argument "stray"/);
    expect(() => parseBuildArgs(['--deck'], ROOT)).toThrow(/--deck needs a value/);
    expect(() => parseBuildArgs(['--out', '--deck', 'x'], ROOT)).toThrow(/--out needs a value/);
  });

  it('R24: the deck is the only .apkg in content-src/decks', () => {
    const root = mkdtempSync(join(tmpdir(), 'flashcardo-cli-'));
    made.push(root);
    expect(() => findDeck(root)).toThrow(/no \.apkg file in .*decks/);
    const decks = join(root, 'content-src', 'decks');
    mkdirSync(decks, { recursive: true });
    writeFileSync(join(decks, 'notes.txt'), '');
    expect(() => findDeck(root)).toThrow(/no \.apkg file in .*decks/);
    writeFileSync(join(decks, 'Genki.APKG'), '');
    expect(findDeck(root)).toBe(join(decks, 'Genki.APKG'));
    writeFileSync(join(decks, 'other.apkg'), '');
    expect(() => findDeck(root)).toThrow(/several \.apkg files in .*decks.*--deck/);
  });
});
