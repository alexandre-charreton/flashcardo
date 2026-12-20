import { describe, expect, it } from 'vitest';
import { packInfoOf } from '../../../src/data/kanaPages';
import { summarizePack, summarizePackInfo } from '../../../src/ui/packSummary';
import { makeSyntheticPack } from '../../support/make-pack';

describe('packSummary', () => {
  it('R31: the summary splits Lessons items into words and expressions', () => {
    const summary = summarizePack(makeSyntheticPack());
    expect(summary.vocab).toBe(4);
    expect(summary.expressions).toBe(2);
  });

  it('R29: the summary counts every Lessons item of the pack', () => {
    const pack = makeSyntheticPack();
    expect(summarizePack(pack)).toEqual({
      kanji: 3,
      lessonItems: 6,
      vocab: 4,
      expressions: 2,
      builtOn: '2026-12-19',
      shortId: pack.packId.slice(0, 8),
    });
  });

  it('R24: the build date is the UTC calendar day of builtAt', () => {
    expect(summarizePack(makeSyntheticPack({ builtAt: '2026-12-31T23:30:00.000Z' })).builtOn).toBe('2026-12-31');
  });

  it('R24: the stored pack info gives the same counts, date and short id', () => {
    const pack = makeSyntheticPack();
    expect(summarizePackInfo(packInfoOf(pack, '2026-12-20T09:00:00.000Z'))).toEqual({
      kanji: 3,
      lessonItems: 6,
      builtOn: '2026-12-19',
      shortId: pack.packId.slice(0, 8),
    });
  });
});
