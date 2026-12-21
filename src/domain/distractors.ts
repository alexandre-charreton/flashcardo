/** Wrong options (R25, R27, R33, R50; ADR-012 §3–5). */
import { faceKey, normalizeKey, SIDES, sideFace, sideKeys, sideTexts, type Face } from './faces';
import type { WordFormat } from './formats';
import { isWord, type Item } from './items';
import { pickOne, shuffle } from './random';
import type { Rng } from './types';

export interface Distractor {
  readonly itemId: string;
  readonly face: Face;
}

/** R50: same subtype (kana: same script; basic and extended katakana share the subtype). Kanji are all one group. */
const sameGroup = (a: Item, b: Item): boolean => a.category === b.category && a.subtype === b.subtype;

const lessonDistance = (a: Item, b: Item): number =>
  a.lesson === null || b.lesson === null ? 0 : Math.abs(a.lesson - b.lesson);

/** R33 for words: the same written form, the same reading or a shared sense with the target. */
function sharesWithTarget(target: Item, candidate: Item): boolean {
  if (!isWord(target) || !isWord(candidate)) return false;
  if (normalizeKey(target.written) === normalizeKey(candidate.written)) return true;
  if (normalizeKey(target.reading) === normalizeKey(candidate.reading)) return true;
  const senses = new Set(sideKeys(target, 'meaning'));
  return sideKeys(candidate, 'meaning').some((s) => senses.has(s));
}

export function pickDistractors(
  target: Item,
  format: WordFormat,
  correct: Face,
  categoryItems: readonly Item[],
  rng: Rng,
  count = 3,
): Distractor[] {
  const [promptSide, answerSide] = SIDES[format];
  // Every answer that is right for the prompt: the target's, and those of any item whose prompt meets the target's.
  const prompt = new Set(sideKeys(target, promptSide));
  const right = new Set(sideKeys(target, answerSide));
  for (const item of categoryItems) {
    if (sideKeys(item, promptSide).some((k) => prompt.has(k))) for (const k of sideKeys(item, answerSide)) right.add(k);
  }
  // R27: a valid reading that Genki does not teach is no wrong option either.
  if (answerSide === 'reading' && target.category === 'kanji')
    for (const reading of target.alsoRead ?? []) right.add(normalizeKey(reading));
  const used = new Set([faceKey(correct)]);

  // Nearest lessons first; random order inside a lesson distance (shuffle, then a stable sort).
  const candidates = shuffle(
    rng,
    categoryItems.filter((item) => item.id !== target.id && sameGroup(item, target)),
  ).sort((a, b) => lessonDistance(a, target) - lessonDistance(b, target));

  const out: Distractor[] = [];
  for (const candidate of candidates) {
    if (out.length >= count) break;
    if (sharesWithTarget(target, candidate)) continue;
    let face: Face;
    if (answerSide === 'reading' && candidate.category === 'kanji') {
      // R27: one reading of the other kanji that is not a reading of the prompt kanji.
      const allowed = sideTexts(candidate, 'reading').filter(
        (r) => !right.has(normalizeKey(r)) && !used.has(normalizeKey(r)),
      );
      if (allowed.length === 0) continue;
      face = { kind: 'reading', text: pickOne(rng, allowed) };
    } else {
      if (sideKeys(candidate, answerSide).some((k) => right.has(k))) continue;
      face = sideFace(candidate, answerSide);
      if (used.has(faceKey(face))) continue;
    }
    used.add(faceKey(face));
    out.push({ itemId: candidate.id, face });
  }
  return out;
}
