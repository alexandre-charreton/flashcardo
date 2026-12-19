/**
 * Synthetic content pack for tests (docs/architecture.md §10.7). Every word and gloss here is invented or a common
 * dictionary word with an invented gloss. Nothing is copied from the deck, the book or GSR (R24).
 */
import { createHash } from 'node:crypto';
import { PACK_FORMAT, PACK_SCHEMA_VERSION, packIdInput, type ContentPack } from '../../src/content/schema';

const sha256 = (s: string): string => createHash('sha256').update(s, 'utf8').digest('hex');
const extraId = (source: 'ue' | 'rw', written: string, reading: string): string =>
  `lesson:${source}:${createHash('sha1').update(`${written}|${reading}`, 'utf8').digest('hex').slice(0, 12)}`;

const KANJI: ContentPack['kanji'] = [
  {
    id: 'kanji:山',
    category: 'kanji',
    subtype: 'kanji',
    lesson: 3,
    order: 0,
    kanji: '山',
    on: ['さん'],
    kun: ['やま'],
    meanings: ['mountain'],
  },
  {
    id: 'kanji:川',
    category: 'kanji',
    subtype: 'kanji',
    lesson: 3,
    order: 1,
    kanji: '川',
    on: ['せん'],
    kun: ['かわ'],
    meanings: ['river', 'stream'],
  },
  {
    id: 'kanji:田',
    category: 'kanji',
    subtype: 'kanji',
    lesson: 4,
    order: 2,
    kanji: '田',
    on: ['でん'],
    kun: ['た'],
    meanings: ['rice field'],
  },
];

const LESSONS: ContentPack['lessons'] = [
  // Kana-only deck word.
  {
    id: 'lesson:deck:1000',
    category: 'lesson',
    subtype: 'vocab',
    lesson: 1,
    order: 0,
    source: 'deck',
    written: 'りんご',
    reading: 'りんご',
    meanings: ['apple'],
    hints: [],
    pos: 'noun',
    kanji: [],
    furigana: [{ text: 'りんご', kanji: [] }],
  },
  // Deck expression with a hint.
  {
    id: 'lesson:deck:1002',
    category: 'lesson',
    subtype: 'expression',
    lesson: 2,
    order: 1,
    source: 'deck',
    written: '～をどうぞ',
    reading: '～をどうぞ',
    meanings: ['here is ～'],
    hints: ['+ noun'],
    kanji: [],
    furigana: [{ text: '～をどうぞ', kanji: [] }],
  },
  // Deck vocab with kanji, per-kanji furigana and an example sentence (ruby + marked target word).
  {
    id: 'lesson:deck:1001',
    category: 'lesson',
    subtype: 'vocab',
    lesson: 3,
    order: 2,
    source: 'deck',
    written: '山川',
    reading: 'やまかわ',
    meanings: ['hills and streams'],
    hints: [],
    pos: 'noun',
    kanji: ['山', '川'],
    furigana: [
      { text: '山', reading: 'やま', kanji: ['山'] },
      { text: '川', reading: 'かわ', kanji: ['川'] },
    ],
    example: {
      jp: [{ text: 'きれいな' }, { text: '山川', ruby: 'やまかわ', mark: true }, { text: 'ですね。' }],
      en: 'Lovely hills and streams, right?',
    },
  },
  // Intransitive verb.
  {
    id: 'lesson:deck:1003',
    category: 'lesson',
    subtype: 'vocab',
    lesson: 3,
    order: 3,
    source: 'deck',
    written: 'おきる',
    reading: 'おきる',
    meanings: ['to wake up'],
    hints: [],
    transitivity: 'intr',
    pos: 'ru-verb',
    kanji: [],
    furigana: [{ text: 'おきる', kanji: [] }],
  },
  // Useful Expression.
  {
    id: extraId('ue', 'またね', 'またね'),
    category: 'lesson',
    subtype: 'expression',
    lesson: 4,
    order: 4,
    source: 'ue',
    written: 'またね',
    reading: 'またね',
    meanings: ['See you.'],
    hints: [],
    kanji: [],
    furigana: [{ text: 'またね', kanji: [] }],
  },
  // Reading-passage word.
  {
    id: extraId('rw', '田', 'た'),
    category: 'lesson',
    subtype: 'vocab',
    lesson: 4,
    order: 5,
    source: 'rw',
    written: '田',
    reading: 'た',
    meanings: ['paddy'],
    hints: [],
    kanji: ['田'],
    furigana: [{ text: '田', reading: 'た', kanji: ['田'] }],
  },
];

/** A valid synthetic pack. `packId` and `counts` follow `kanji`/`lessons` unless they are overridden. */
export function makeSyntheticPack(overrides?: Partial<ContentPack>): ContentPack {
  const kanji = overrides?.kanji ?? structuredClone(KANJI);
  const lessons = overrides?.lessons ?? structuredClone(LESSONS);
  return {
    format: PACK_FORMAT,
    schemaVersion: PACK_SCHEMA_VERSION,
    packId: sha256(packIdInput({ kanji, lessons })),
    builtAt: '2026-12-19T10:00:00.000Z',
    sources: {
      deck: { file: 'synthetic-deck.apkg', sha256: sha256('synthetic deck'), notes: 4 },
      gsr: { commit: '0123456789abcdef0123456789abcdef01234567' },
      kanjidic: { sha256: sha256('synthetic kanjidic'), created: '2026-01-01' },
    },
    counts: { kanji: kanji.length, lessonItems: lessons.length },
    ...overrides,
    kanji,
    lessons,
  };
}
