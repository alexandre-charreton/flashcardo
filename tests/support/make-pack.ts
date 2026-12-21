/**
 * Synthetic content pack for tests (docs/architecture.md §10.7). Every word and gloss here is invented or a common
 * dictionary word with an invented gloss. Nothing is copied from the deck, the book or GSR (R24).
 */
import { createHash } from 'node:crypto';
import {
  PACK_FORMAT,
  PACK_SCHEMA_VERSION,
  packIdInput,
  type ContentPack,
  type ReadingEntry,
} from '../../src/content/schema';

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
    alsoRead: [],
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
    alsoRead: [],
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
    alsoRead: [],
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

/** A 1×1 transparent PNG (a generic test image, not from any source). */
export const SYNTHETIC_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

/**
 * Two invented grammar items of lesson 4 (ADR-020), after the lesson's words: the first links a grammar point and has
 * an instruction table and 3 cues (4, 3 and 2 options); the second has no link, no instruction and one cue with a
 * picture and 6 options.
 */
const GRAMMAR: ContentPack['lessons'] = [
  {
    id: 'lesson:gr:4-grammar-1',
    category: 'lesson',
    subtype: 'grammar',
    lesson: 4,
    order: 6,
    title: 'Xてください',
    pointId: 'l4-p1',
    ref: 'page 1, problem I',
    instruction: [
      'Ask politely, using the form Xてください.',
      {
        t: 'table',
        c: [
          {
            t: 'tr',
            c: [
              { t: 'td', c: ['みる'] },
              { t: 'td', c: ['to look'] },
            ],
          },
        ],
      },
    ],
    cues: [
      {
        prompt: ['みる'],
        options: [['みてください。'], ['みるください。'], ['ごらんください。'], ['みください。']],
        correct: [0, 2],
      },
      { prompt: ['たべる'], options: [['たべるください。'], ['たべてください。'], ['たべください。']], correct: [1] },
      {
        prompt: [{ t: 'ruby', base: '書', rt: 'か' }, 'く'],
        options: [['かいてください。'], ['かくてください。']],
        correct: [0],
      },
    ],
    images: {},
  },
  {
    id: 'lesson:gr:4-grammar-2',
    category: 'lesson',
    subtype: 'grammar',
    lesson: 4,
    order: 7,
    title: 'Counting things',
    ref: 'page 2, problem II',
    instruction: [],
    cues: [
      {
        prompt: ['How many?', { t: 'img', file: 'grammar.png', alt: 'three dots' }],
        options: [['ひとつ'], ['ふたつ'], ['みっつ'], ['よっつ'], ['いつつ'], ['むっつ']],
        correct: [2],
      },
    ],
    images: { 'grammar.png': SYNTHETIC_PNG },
  },
];

/** One invented grammar point (ADR-020 §3), linked by the first grammar item. */
const GRAMMAR_POINTS: NonNullable<ContentPack['grammarPoints']> = [
  {
    id: 'l4-p1',
    lesson: 4,
    title: 'Xてください',
    ref: 'Genki I: p.1',
    body: [
      { t: 'div', roles: ['example'], c: ['みて', { t: 'b', roles: ['emphasis'], c: ['ください'] }, '。'] },
      { t: 'ol', c: [{ t: 'li', c: ['A polite request.'] }] },
    ],
  },
];

/** Two invented readings (ADR-018): lesson 1 (kana) and lesson 3 (ruby, vertical text, glossary, a picture). */
const READINGS: ReadingEntry[] = [
  {
    id: 'reading:1-literacy-7',
    lesson: 1,
    order: 0,
    title: 'A synthetic self-introduction',
    ref: 'page 1, problem I',
    instructions: ['Read the text and answer the questions.'],
    body: [
      { t: 'div', roles: ['passage'], c: ['わたしは もりです。', { t: 'br' }, 'がくせいです。'] },
      { t: 'div', roles: ['problem'], c: ['1. What is the name? ', { t: 'blank', n: 0 }] },
      { t: 'div', roles: ['problem'], c: ['2. Pick a, b or c: ', { t: 'blank', n: 1 }] },
    ],
    blanks: [
      { kind: 'auto', accepted: ['もり', 'モリ'] },
      { kind: 'auto', accepted: ['b'] },
    ],
    images: {},
  },
  {
    id: 'reading:3-literacy-10',
    lesson: 3,
    order: 1,
    title: 'A synthetic walk by the river',
    ref: 'page 3, problem II',
    instructions: ['Read the passage.', { t: 'br' }, 'Answer in Japanese.'],
    body: [
      { t: 'h', c: ['かわ'] },
      {
        t: 'div',
        roles: ['passage', 'vertical'],
        c: [{ t: 'ruby', base: '山', rt: 'やま' }, 'のちかくに', { t: 'ruby', base: '川', rt: 'かわ' }, 'があります。'],
      },
      { t: 'div', roles: ['glossary'], c: [{ t: 'ruby', base: '近く', rt: 'ちかく' }, '　near'] },
      { t: 'img', file: 'synthetic.png', alt: 'a synthetic picture' },
      { t: 'div', roles: ['problem'], c: ['1. How many? ', { t: 'blank', n: 0 }] },
      { t: 'div', roles: ['problem'], c: ['2. Write a sentence: ', { t: 'blank', n: 1 }] },
      { t: 'div', roles: ['problem'], c: ['3. Notes: ', { t: 'blank', n: 2 }] },
    ],
    blanks: [
      { kind: 'auto', accepted: ['3', 'みっつ'] },
      { kind: 'self', accepted: ['やまのちかくにかわがありますよ。'], hint: 'a sentence' },
      { kind: 'free', accepted: [] },
    ],
    images: { 'synthetic.png': SYNTHETIC_PNG },
  },
];

/** A valid synthetic pack (the current schema version). `packId` and `counts` follow the items and readings unless overridden. */
export function makeSyntheticPack(overrides?: Partial<ContentPack>): ContentPack {
  const kanji = overrides?.kanji ?? structuredClone(KANJI);
  const lessons = overrides?.lessons ?? structuredClone([...LESSONS, ...GRAMMAR]);
  const readings = overrides?.readings ?? structuredClone(READINGS);
  const grammarPoints = overrides?.grammarPoints ?? structuredClone(GRAMMAR_POINTS);
  return {
    format: PACK_FORMAT,
    schemaVersion: PACK_SCHEMA_VERSION,
    packId: sha256(packIdInput({ kanji, lessons, readings, grammarPoints })),
    builtAt: '2026-12-19T10:00:00.000Z',
    sources: {
      deck: { file: 'synthetic-deck.apkg', sha256: sha256('synthetic deck'), notes: 4 },
      gsr: { commit: '0123456789abcdef0123456789abcdef01234567' },
      kanjidic: { sha256: sha256('synthetic kanjidic'), created: '2026-01-01' },
    },
    counts: {
      kanji: kanji.length,
      lessonItems: lessons.length,
      readings: readings.length,
      grammarItems: lessons.filter((i) => i.subtype === 'grammar').length,
      grammarPoints: grammarPoints.length,
    },
    ...overrides,
    kanji,
    lessons,
    readings,
    grammarPoints,
  };
}
