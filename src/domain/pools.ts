/** Revision and Quiz pools and session plans (R11, R12, R17, R18, R44, R45, R46; architecture §12.3). */
import type { Category } from './items';
import { isLearned, recentlyAskedItems, scoreOf, type Progress } from './progress';
import { weightedSample } from './random';
import { isKnown, SCORE_MAX } from './score';
import type { EngineSettings } from './settings';
import type { Rng } from './types';

export interface Candidate {
  readonly itemId: string;
  readonly weight: number;
}

/** R45 3:1 weights for Revision (R17). */
const LOW_SCORE_WEIGHT = 3;
const HIGH_SCORE_WEIGHT = 1;

/** R18/R44: a known item asked in the recent sessions rests. */
const rests = (progress: Progress, itemId: string, recent: ReadonlySet<string>): boolean =>
  isKnown(scoreOf(progress, itemId)) && recent.has(itemId);

/** R11, R17, R45: learned, score < 10; weight 3 when score ≤ 7, 1 when 8 or 9; resting items left out. */
export function revisionCandidates(
  categoryItemIds: readonly string[],
  progress: Progress,
  recent: ReadonlySet<string>,
): Candidate[] {
  return categoryItemIds
    .filter((id) => isLearned(progress, id) && scoreOf(progress, id) < SCORE_MAX && !rests(progress, id, recent))
    .map((itemId) => ({
      itemId,
      weight: isKnown(scoreOf(progress, itemId)) ? HIGH_SCORE_WEIGHT : LOW_SCORE_WEIGHT,
    }));
}

/** R12, R45: every learned item, weight 1; resting items left out. */
export function quizCandidates(
  categoryItemIds: readonly string[],
  progress: Progress,
  recent: ReadonlySet<string>,
): Candidate[] {
  return categoryItemIds
    .filter((id) => isLearned(progress, id) && !rests(progress, id, recent))
    .map((itemId) => ({ itemId, weight: 1 }));
}

export type PracticePlan = { readonly kind: 'empty' } | { readonly kind: 'ready'; readonly itemIds: readonly string[] };

/** The items of one Revision or Quiz session, each at most once, up to the configured size (R46). */
export function planPractice(
  mode: 'revise' | 'quiz',
  category: Category,
  categoryItemIds: readonly string[],
  progress: Progress,
  settings: EngineSettings,
  rng: Rng,
): PracticePlan {
  const recent = recentlyAskedItems(progress, category);
  const candidates =
    mode === 'revise'
      ? revisionCandidates(categoryItemIds, progress, recent)
      : quizCandidates(categoryItemIds, progress, recent);
  if (candidates.length === 0) return { kind: 'empty' };
  const size = mode === 'revise' ? settings.reviseSize : settings.quizSize;
  const itemIds = weightedSample(
    rng,
    candidates.map((c) => ({ value: c.itemId, weight: c.weight })),
    size,
  );
  return { kind: 'ready', itemIds };
}
