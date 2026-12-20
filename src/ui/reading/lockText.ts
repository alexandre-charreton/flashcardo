/** What a locked reading still needs (R39, ADR-019 §4). */
import type { ItemsLeft } from '../../domain/readingRules';

export function lockText(lesson: number, left: ItemsLeft): string {
  return `Lesson ${String(lesson)}: Kanas: ${String(left.kana)}, Kanjis: ${String(left.kanji)}, Lessons: ${String(left.lesson)} to learn.`;
}
