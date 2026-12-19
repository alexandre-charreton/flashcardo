/**
 * Deck notes → Lessons words (ADR-006 "Content rules applied at build time"; R28, R31, R32, R34, R35, R36, R49). Pure:
 * the input is the already-read `ApkgContents`.
 */
import type { RubySegment } from '../../../src/domain/items';
import { LESSON_MAX, LESSON_MIN } from '../../../src/domain/items';
import type { ApkgContents } from '../apkg-reader';
import { cleanText, hasSlotDecoration, splitHint, splitMeanings } from './clean';
import { PackBuildError } from './errors';
import { parseRubyHtml } from './ruby';

export const DECK_FIELDS = ['English', 'Japanese', 'UKanji', 'Part', 'Audio', 'JpSentence', 'EnSentence'] as const;
export type DeckField = (typeof DECK_FIELDS)[number];

export interface DeckNote {
  readonly id: number;
  readonly tags: readonly string[];
  /** Raw field HTML. */
  readonly fields: Readonly<Record<DeckField, string>>;
}

export interface DeckWord {
  readonly noteId: number;
  readonly lesson: number;
  readonly audioIndex: number | null;
  readonly subtype: 'vocab' | 'expression';
  readonly written: string;
  readonly reading: string;
  readonly meanings: readonly string[];
  readonly hints: readonly string[];
  readonly transitivity?: 'tr' | 'intr';
  readonly pos?: string;
  readonly example?: { readonly jp: readonly RubySegment[]; readonly en: string };
}

const LESSON_TAG = /^genki-L(\d{2})$/i;
const AUDIO_INDEX = /\[sound:mds_(?:L\d+|G)_(\d+)/;
const INTRANSITIVE_CLASS = 'class="intransitive"';
const LINE_BREAK = /<br\s*\/?\s*>/i;

/** Picks the note type that has every DECK_FIELDS name and maps its notes by field name. Throws PackBuildError if no
 *  note type has them. Notes of other note types are ignored (and counted in `ignored`). */
export function deckNotesOf(apkg: ApkgContents): { readonly notes: DeckNote[]; readonly ignored: number } {
  const noteType = apkg.noteTypes.find((nt) => DECK_FIELDS.every((name) => nt.fields.some((f) => f.name === name)));
  if (!noteType) {
    throw new PackBuildError(`no note type of the deck has the fields ${DECK_FIELDS.join(', ')}`);
  }
  const deckFields = noteType.fields.filter((f): f is { ord: number; name: DeckField } =>
    (DECK_FIELDS as readonly string[]).includes(f.name),
  );
  const notes: DeckNote[] = [];
  let ignored = 0;
  for (const row of apkg.notes) {
    if (row.noteTypeId !== noteType.id) {
      ignored++;
      continue;
    }
    const fields = Object.fromEntries(DECK_FIELDS.map((name) => [name, ''])) as Record<DeckField, string>;
    for (const { ord, name } of deckFields) fields[name] = row.fields[ord] ?? '';
    notes.push({ id: row.id, tags: row.tags, fields });
  }
  return { notes, ignored };
}

function lessonOf(note: DeckNote, ref: string): number {
  const lessons = note.tags.flatMap((tag) => {
    const m = LESSON_TAG.exec(tag);
    return m ? [Number(m[1])] : [];
  });
  if (lessons.length > 1) throw new PackBuildError('several lesson tags', ref);
  const [lesson] = lessons;
  if (lesson === undefined) throw new PackBuildError('no lesson tag', ref);
  if (lesson < LESSON_MIN || lesson > LESSON_MAX) throw new PackBuildError(`lesson ${lesson} out of range`, ref);
  return lesson;
}

function audioIndexOf(audio: string): number | null {
  const m = AUDIO_INDEX.exec(audio);
  return m ? Number(m[1]) : null;
}

function distinct(values: readonly (string | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => v !== undefined && v.length > 0))];
}

/** Turns one deck note into a Lessons word. Throws PackBuildError (ref 'note <id>'). */
export function parseDeckNote(note: DeckNote): DeckWord {
  const ref = `note ${note.id}`;
  const f = note.fields;
  const lesson = lessonOf(note, ref);
  const audioIndex = audioIndexOf(f.Audio);

  // Written form and reading: decorations kept (R34), usage hints split off.
  const reading = splitHint(cleanText(f.Japanese));
  if (!reading.text) throw new PackBuildError('empty reading', ref);
  const writtenParts = splitHint(cleanText(f.UKanji));
  const written = writtenParts.text || reading.text; // R36: kana when there is no kanji spelling

  // English gloss: senses before the first <br>, a usage note after it (R28, R34).
  let transitivity: 'tr' | 'intr' | undefined = f.English.includes(INTRANSITIVE_CLASS) ? 'intr' : undefined;
  const [head = '', ...rest] = f.English.split(LINE_BREAK);
  const senses = splitMeanings(cleanText(head)).map(splitHint);
  const meanings = senses.map((s) => s.text).filter((s) => s.length > 0);
  if (meanings.length === 0) throw new PackBuildError('no English meaning', ref);
  const tail = cleanText(rest.join(' '));

  // Part of speech: transitivity markers win over the gloss marker (R35).
  if (f.Part.includes(INTRANSITIVE_CLASS)) transitivity = 'intr';
  let part = cleanText(f.Part).toLowerCase();
  if (part.includes('(transitive)')) transitivity = 'tr';
  if (part.includes('(intransitive)')) transitivity = 'intr';
  part = part
    .replace(/\((?:in)?transitive\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const pos = part || undefined;

  const hints = distinct([reading.hint, writtenParts.hint, ...senses.map((s) => s.hint), tail]);

  // R31: expression heuristic.
  const firstMeaning = meanings[0] ?? '';
  const isExpression =
    pos === 'simple phrase' ||
    (pos === undefined && (hasSlotDecoration(written) || hints.length > 0 || /[.!?]$/.test(firstMeaning)));

  // R49: example sentence, when both sides have text.
  const jpText = cleanText(f.JpSentence);
  const en = cleanText(f.EnSentence);
  const jp = jpText && en ? parseRubyHtml(f.JpSentence) : [];

  return {
    noteId: note.id,
    lesson,
    audioIndex,
    subtype: isExpression ? 'expression' : 'vocab',
    written,
    reading: reading.text,
    meanings,
    hints,
    ...(transitivity ? { transitivity } : {}),
    ...(pos ? { pos } : {}),
    ...(jp.length > 0 ? { example: { jp, en } } : {}),
  };
}

/** Sort by (lesson, audioIndex ?? +Infinity, noteId). Returns a new array. */
export function orderDeckWords(words: readonly DeckWord[]): DeckWord[] {
  const index = (w: DeckWord): number => w.audioIndex ?? Number.POSITIVE_INFINITY;
  return [...words].sort((a, b) => {
    if (a.lesson !== b.lesson) return a.lesson - b.lesson;
    const ia = index(a);
    const ib = index(b);
    if (ia !== ib) return ia < ib ? -1 : 1;
    return a.noteId - b.noteId;
  });
}
