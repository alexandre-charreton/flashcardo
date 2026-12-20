/**
 * One engine scenario across the modules (T-3-09): learn → quiz to known → spacing → revision. Only public functions;
 * the event log is the single source of progress (ADR-011), replayed after every session.
 */
import { describe, expect, it } from 'vitest';
import type { KanjiItem } from '../../../src/domain/items';
import { nextItemsToLearn, planLearningChecks, weakOlderItems } from '../../../src/domain/learning';
import { planPractice, revisionCandidates } from '../../../src/domain/pools';
import {
  categoryStatus,
  projectProgress,
  recentlyAskedItems,
  scoreOf,
  type Progress,
} from '../../../src/domain/progress';
import { buildQuestion } from '../../../src/domain/questions';
import { seededRng } from '../../../src/domain/random';
import { isKnown, type AnswerOutcome } from '../../../src/domain/score';
import { DEFAULT_SETTINGS } from '../../../src/domain/settings';
import type { Rng } from '../../../src/domain/types';
import { EventLog } from '../../support/make-events';
import { kanjiItem } from '../../support/make-items';

const READINGS = ['いち', 'に', 'さん', 'し', 'ご', 'ろく', 'しち', 'はち', 'きゅう', 'じゅう'];
const MEANINGS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const KANJI: KanjiItem[] = [...'一二三四五六七八九十'].map((kanji, i) =>
  kanjiItem(kanji, {
    lesson: 3 + Math.floor(i / 3),
    on: [READINGS[i] as string],
    kun: [],
    meanings: [MEANINGS[i] as string],
  }),
);
const IDS = KANJI.map((k) => k.id);
const FIRST_FIVE = IDS.slice(0, 5);
const NEXT_FIVE = IDS.slice(5);

class Scenario {
  readonly log = new EventLog();
  readonly rng: Rng = seededRng(2026);
  progress(): Progress {
    return projectProgress(this.log.events);
  }

  /** A Learning session that reaches its result screen: the cards, then every check answered right (R48). */
  learn(): string[] {
    const progress = this.progress();
    const fresh = nextItemsToLearn(KANJI, progress, DEFAULT_SETTINGS.learnSize, null).map((k) => k.id);
    const weak = weakOlderItems(KANJI, progress).map((k) => k.id);
    const checks = planLearningChecks(fresh, weak, this.rng);
    const session = this.log.start('kanji', 'learn');
    for (const id of checks) {
      this.ask(id);
      this.log.answer(session, id, 'correct');
    }
    this.log.learned(session, fresh);
    return fresh;
  }

  /** A Quiz session on its plan; `outcome` decides each answer (default: right). */
  quiz(outcome: (itemId: string) => AnswerOutcome = () => 'correct'): readonly string[] {
    const progress = this.progress();
    const plan = planPractice('quiz', 'kanji', IDS, progress, DEFAULT_SETTINGS, this.rng);
    if (plan.kind === 'empty') return [];
    const session = this.log.start('kanji', 'quiz');
    for (const id of plan.itemIds) {
      this.ask(id);
      this.log.answer(session, id, outcome(id));
    }
    return plan.itemIds;
  }

  /** Every asked item gets a full question (R50) from the same items. */
  private ask(itemId: string): void {
    const item = KANJI.find((k) => k.id === itemId) as KanjiItem;
    const question = buildQuestion(item, { categoryItems: KANJI, isKanjiLearned: () => true }, this.rng);
    expect(question?.options).toHaveLength(4);
  }
}

/** Learn the first five, then quiz them to known (8 sessions). */
function knownFive(): Scenario {
  const s = new Scenario();
  s.learn();
  for (let i = 0; i < 8; i++) s.quiz();
  return s;
}

describe('engine scenario', () => {
  it('R48, R43: learning five kanji makes them learned with score 0', () => {
    const s = new Scenario();
    expect(s.learn()).toEqual(FIRST_FIVE);
    const progress = s.progress();
    expect(FIRST_FIVE.map((id) => scoreOf(progress, id))).toEqual([0, 0, 0, 0, 0]);
    expect(categoryStatus(progress, IDS)).toEqual({ known: 0, learned: 5, total: 10 });
    // The next Learning session offers the following five.
    expect(nextItemsToLearn(KANJI, progress, 5, null).map((k) => k.id)).toEqual(NEXT_FIVE);
  });

  it('R14, R4: eight correct quiz answers make an item known', () => {
    const s = new Scenario();
    s.learn();
    for (let session = 1; session <= 8; session++) {
      expect([...s.quiz()].sort()).toEqual([...FIRST_FIVE].sort());
      const scores = FIRST_FIVE.map((id) => scoreOf(s.progress(), id));
      expect(scores).toEqual(Array(5).fill(session));
      expect(scores.every(isKnown)).toBe(session >= 8);
    }
    expect(categoryStatus(s.progress(), IDS).known).toBe(5);
  });

  it('R18, R44: a known item rests for 4 sessions, then comes back', () => {
    const s = knownFive();
    expect(s.learn()).toEqual(NEXT_FIVE);
    for (let rest = 1; rest <= 4; rest++) {
      expect(recentlyAskedItems(s.progress(), 'kanji').has(IDS[0] as string)).toBe(true);
      expect([...s.quiz()].sort()).toEqual([...NEXT_FIVE].sort());
    }
    expect([...s.quiz()].sort()).toEqual([...IDS].sort());
  });

  it('R17: after a wrong answer the item is favoured in revision', () => {
    const s = knownFive();
    s.learn();
    for (let rest = 1; rest <= 4; rest++) s.quiz();
    const weightOf = (progress: Progress, id: string) =>
      revisionCandidates(IDS, progress, recentlyAskedItems(progress, 'kanji')).find((c) => c.itemId === id)?.weight;
    const target = IDS[0] as string;
    // Known (8) and no longer resting: weight 1.
    expect(weightOf(s.progress(), target)).toBe(1);
    s.quiz((id) => (id === target ? 'wrong' : 'correct'));
    const after = s.progress();
    expect(scoreOf(after, target)).toBe(6);
    expect(weightOf(after, target)).toBe(3);
  });
});
