import { describe, expect, it } from 'vitest';
import { planPractice, quizCandidates, revisionCandidates } from '../../../src/domain/pools';
import { seededRng } from '../../../src/domain/random';
import { DEFAULT_SETTINGS } from '../../../src/domain/settings';
import { askedIn, makeProgress } from '../../support/make-progress';

const NONE: ReadonlySet<string> = new Set();
const ids = ['k0', 'k3', 'k7', 'k8', 'k9', 'k10', 'new'];
const progress = makeProgress({
  k0: { score: 0 },
  k3: { score: 3 },
  k7: { score: 7 },
  k8: { score: 8 },
  k9: { score: 9 },
  k10: { score: 10 },
  new: { score: 0, learned: false },
});
const settings = (size: number) => ({ ...DEFAULT_SETTINGS, reviseSize: size, quizSize: size });

describe('pools', () => {
  it('R11: Revision asks only learned items whose score is below 10', () => {
    expect(revisionCandidates(ids, progress, NONE).map((c) => c.itemId)).toEqual(['k0', 'k3', 'k7', 'k8', 'k9']);
  });

  it('R12: Quiz asks every learned item, perfect scores included', () => {
    expect(quizCandidates(ids, progress, NONE)).toEqual(
      ['k0', 'k3', 'k7', 'k8', 'k9', 'k10'].map((itemId) => ({ itemId, weight: 1 })),
    );
  });

  it('R17: in Revision an item with score 7 or less is 3 times as likely as one with score 8 or 9', () => {
    expect(revisionCandidates(ids, progress, NONE).map((c) => c.weight)).toEqual([3, 3, 3, 1, 1]);
    const two = makeProgress({ low: { score: 7 }, high: { score: 8 } });
    const rng = seededRng(17);
    let low = 0;
    const n = 20_000;
    for (let i = 0; i < n; i++) {
      const plan = planPractice('revise', 'kanji', ['low', 'high'], two, settings(1), rng);
      if (plan.kind === 'ready' && plan.itemIds[0] === 'low') low++;
    }
    const ratio = low / (n - low);
    expect(ratio).toBeGreaterThan(2.7);
    expect(ratio).toBeLessThan(3.3);
  });

  it('R18: a known item asked in one of the last 4 sessions of its category is not asked again', () => {
    const recent = new Set(['k8', 'k10']);
    expect(revisionCandidates(ids, progress, recent).map((c) => c.itemId)).toEqual(['k0', 'k3', 'k7', 'k9']);
    expect(quizCandidates(ids, progress, recent).map((c) => c.itemId)).toEqual(['k0', 'k3', 'k7', 'k9']);
    // Through planPractice, with the recent sessions read from the progress.
    const withSessions = makeProgress({ a: { score: 9 }, b: { score: 9 } }, [askedIn('kanji', ['a'], 'revise')]);
    for (const mode of ['revise', 'quiz'] as const) {
      expect(planPractice(mode, 'kanji', ['a', 'b'], withSessions, settings(5), seededRng(1))).toEqual({
        kind: 'ready',
        itemIds: ['b'],
      });
    }
    // Sessions of another category do not count.
    const otherCategory = makeProgress({ a: { score: 9 } }, [askedIn('kana', ['a'])]);
    expect(planPractice('quiz', 'kanji', ['a'], otherCategory, settings(5), seededRng(1))).toEqual({
      kind: 'ready',
      itemIds: ['a'],
    });
  });

  it('R44: an item with score 7 or less is asked even when it was asked recently', () => {
    const recent = new Set(['k0', 'k7']);
    expect(revisionCandidates(ids, progress, recent).map((c) => c.itemId)).toContain('k7');
    expect(quizCandidates(ids, progress, recent).map((c) => c.itemId)).toContain('k0');
  });

  it('R45: an item is asked at most once per session', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const mode of ['revise', 'quiz'] as const) {
        const plan = planPractice(mode, 'kanji', ids, progress, settings(50), seededRng(seed));
        if (plan.kind !== 'ready') throw new Error('expected a plan');
        expect(new Set(plan.itemIds).size).toBe(plan.itemIds.length);
      }
    }
  });

  it('R46: a session asks the configured number of questions, or fewer when the pool is smaller', () => {
    const plan = (mode: 'revise' | 'quiz', size: number) =>
      planPractice(mode, 'kanji', ids, progress, settings(size), seededRng(3));
    expect(plan('revise', 3)).toMatchObject({ kind: 'ready', itemIds: expect.any(Array) as unknown });
    const lengths = (['revise', 'quiz'] as const).flatMap((mode) =>
      [3, 50].map((size) => {
        const p = plan(mode, size);
        return p.kind === 'ready' ? p.itemIds.length : -1;
      }),
    );
    expect(lengths).toEqual([3, 5, 3, 6]);
    const defaults = planPractice('quiz', 'kanji', ids, progress, DEFAULT_SETTINGS, seededRng(3));
    expect(defaults.kind === 'ready' && defaults.itemIds.length).toBe(6);
  });

  it('R45: a pool with no eligible item gives an empty plan', () => {
    const nothingLearned = makeProgress({ a: { score: 0, learned: false } });
    expect(planPractice('quiz', 'kanji', ['a'], nothingLearned, DEFAULT_SETTINGS, seededRng(1))).toEqual({
      kind: 'empty',
    });
    const allRestingOrPerfect = makeProgress({ a: { score: 10 }, b: { score: 8 } }, [askedIn('kanji', ['a', 'b'])]);
    for (const mode of ['revise', 'quiz'] as const) {
      expect(planPractice(mode, 'kanji', ['a', 'b'], allRestingOrPerfect, DEFAULT_SETTINGS, seededRng(1))).toEqual({
        kind: 'empty',
      });
    }
  });
});
