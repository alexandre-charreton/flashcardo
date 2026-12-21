import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseKanjidic, readKanjidicGz, saveKanjidicGz } from '../../../../tools/lib/pack/kanjidic';
import { makeKanjidicXml, writeKanjidicGz, type SyntheticKanjidicChar } from '../../../support/make-kanjidic';

// Synthetic entries only: common kanji with invented meanings (R24).
const CHARS: readonly SyntheticKanjidicChar[] = [
  {
    literal: '山',
    meanings: ['syn hill', 'syn peak & ridge', '  syn summit  '],
    frenchMeanings: ['colline inventée'],
    on: ['サン', 'セン', 'サン'],
    kun: ['やま', '-やま', 'やま.しい'],
  },
  {
    literal: '日',
    meanings: ['syn "sun"', "syn day's light"],
    on: ['ニチ', 'ジツ'],
    kun: ['ひ', '-び', '-か', 'ひ-'],
  },
  { literal: '本', meanings: [], frenchMeanings: ['livre inventé'], on: ['ホン'] },
];

describe('parseKanjidic', () => {
  const dic = parseKanjidic(makeKanjidicXml(CHARS, '2026-02-03'));

  it('R26: English meanings are read and meanings in other languages are ignored', () => {
    expect(dic.entries.size).toBe(3);
    expect(dic.entries.get('山')?.meanings).toEqual(['syn hill', 'syn peak & ridge', 'syn summit']);
    expect(dic.entries.get('日')?.meanings).toEqual(['syn "sun"', "syn day's light"]);
    expect(dic.entries.get('本')?.meanings).toEqual([]);
    expect(dic.entries.get('山')?.literal).toBe('山');
  });

  it("R27: on'yomi are converted to hiragana", () => {
    expect(dic.entries.get('山')?.on).toEqual(['さん', 'せん']);
    expect(dic.entries.get('日')?.on).toEqual(['にち', 'じつ']);
    expect(dic.entries.get('本')?.on).toEqual(['ほん']);
  });

  it("R27: kun'yomi are cut to their stem and lose the prefix and suffix dashes", () => {
    expect(dic.entries.get('山')?.kun).toEqual(['やま']);
    expect(dic.entries.get('日')?.kun).toEqual(['ひ', 'び', 'か']);
    expect(dic.entries.get('本')?.kun).toEqual([]);
  });

  it("R27: whole kun'yomi keep their okurigana, for the readings a wrong option must avoid", () => {
    expect(dic.entries.get('山')?.kunWhole).toEqual(['やま', 'やましい']);
    expect(dic.entries.get('日')?.kunWhole).toEqual(['ひ', 'び', 'か']);
  });

  it('R26: the creation date is read from the header', () => {
    expect(dic.created).toBe('2026-02-03');
    expect(parseKanjidic('<kanjidic2><header></header></kanjidic2>').created).toBeNull();
    // A character without a literal is skipped; a repeated literal keeps the first entry.
    const odd = parseKanjidic(
      '<character><meaning>x</meaning></character>' +
        '<character><literal>川</literal><meaning>syn first</meaning></character>' +
        '<character><literal>川</literal><meaning>syn second</meaning></character>',
    );
    expect([...odd.entries.keys()]).toEqual(['川']);
    expect(odd.entries.get('川')?.meanings).toEqual(['syn first']);
  });
});

describe('readKanjidicGz', () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'flashcardo-kanjidic-'));
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('R26: a gzipped file is read and its SHA-256 reported', () => {
    const path = writeKanjidicGz(dir, CHARS);
    const { kanjidic, sha256 } = readKanjidicGz(path);
    expect(sha256).toBe(createHash('sha256').update(readFileSync(path)).digest('hex'));
    expect(sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(kanjidic.created).toBe('2026-01-01');
    expect(kanjidic.entries.get('山')?.on).toEqual(['さん', 'せん']);
  });

  it('R26: the downloaded file is saved only if it is gzip, and never overwritten without --force', () => {
    const source = readFileSync(writeKanjidicGz(dir, CHARS));
    const dest = join(dir, 'kanjidic', 'kanjidic2.xml.gz');
    const saved = saveKanjidicGz(source, dest, false);
    expect(saved).toEqual({
      size: source.length,
      sha256: createHash('sha256').update(source).digest('hex'),
      created: '2026-01-01',
      entries: 3,
    });
    expect(readFileSync(dest)).toEqual(source);
    // A second download is refused unless forced, and the file stays as it was.
    expect(() => saveKanjidicGz(Buffer.from([0x1f, 0x8b, 0]), dest, false)).toThrow(/already exists.*--force/);
    expect(readFileSync(dest)).toEqual(source);
    expect(saveKanjidicGz(source, dest, true).size).toBe(source.length);
    // A body that is not gzip (e.g. an HTML error page) is refused and nothing is written.
    const other = join(dir, 'other', 'kanjidic2.xml.gz');
    expect(() => saveKanjidicGz(Buffer.from('<html>error</html>'), other, false)).toThrow(/not a gzip file/);
    expect(existsSync(other)).toBe(false);
  });
});
