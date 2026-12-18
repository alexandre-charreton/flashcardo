/**
 * Phase 0 discovery: inspects an Anki .apkg and writes docs/discovery/apkg-report.md.
 *
 * Usage: npm run inspect-apkg [-- <path-to.apkg>] [--out <report.md>]
 * Default input: the first *.apkg in content-src/decks/.
 *
 * COPYRIGHT GUARDRAIL: the report is committed to git. It must only contain counts, field names,
 * tag names, structural descriptions and synthetic examples — never field values from the deck.
 * Every value printed below is either a count, a schema name (field/template/deck/tag), a label
 * from a closed taxonomy (part-of-speech labels), or a hand-written synthetic example.
 */
import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, basename, resolve } from 'node:path';
import { readApkg, type NoteRow, type NoteType, type ApkgContents } from './lib/apkg-reader.js';
import {
  stripHtml,
  tagNames,
  kanjiOf,
  kanjiOutsideRuby,
  kanjiInsideRuby,
  RE_KANJI,
  RE_HIRAGANA,
  RE_KATAKANA,
  RE_LATIN,
  RE_DIGIT,
  countBy,
  sortedEntries,
  mdTable,
  pct,
} from './lib/text.js';

// ---------- CLI ----------
function parseArgs(argv: string[]): { input: string; out: string } {
  let input = '';
  let out = 'docs/discovery/apkg-report.md';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    if (a === '--out') out = argv[++i] ?? out;
    else if (!a.startsWith('--')) input = a;
  }
  if (!input) {
    const dir = 'content-src/decks';
    const found = readdirSync(dir).filter((f) => f.endsWith('.apkg'));
    if (found.length === 0) throw new Error(`No .apkg found in ${dir}`);
    input = join(dir, found[0] ?? '');
  }
  return { input, out };
}

// ---------- helpers ----------
const LESSON_TAG = /^genki-L(\d+)$/;

function lessonOf(n: NoteRow): number[] {
  return n.tags
    .map((t) => LESSON_TAG.exec(t)?.[1])
    .filter((x): x is string => x !== undefined)
    .map(Number);
}

function field(nt: NoteType, n: NoteRow, name: string): string {
  const f = nt.fields.find((x) => x.name === name);
  return f ? (n.fields[f.ord] ?? '') : '';
}

/** Field references used by a template, e.g. {{English}}, {{#UKanji}}, {{^UKanji}}. */
function fieldRefs(tmpl: string, fieldNames: string[]): string[] {
  const refs = new Set<string>();
  for (const m of tmpl.matchAll(/\{\{([#^/]?)([^}]+)\}\}/g)) {
    const name = (m[2] ?? '').trim().replace(/^.*:/, '');
    if (fieldNames.includes(name) && m[1] !== '/') refs.add(name);
    if (name === 'FrontSide') refs.add('FrontSide');
  }
  return [...refs];
}

/** Normalises a part-of-speech label: strips HTML/nbsp, lower-cases, separates transitivity. */
function normalisePart(raw: string): { pos: string; transitivity: '' | 'transitive' | 'intransitive' } {
  const t = stripHtml(raw).toLowerCase().replace(/\s+/g, ' ').trim();
  const transitivity = /\bintransitive\b/.test(t) ? 'intransitive' : /\btransitive\b/.test(t) ? 'transitive' : '';
  const pos = t
    .replace(/\(\s*(in)?transitive\s*\)?/g, '')
    .replace(/\)/g, '')
    .trim();
  return { pos, transitivity };
}

const CLOSED_POS = new Set([
  'noun',
  'u-verb',
  'ru-verb',
  'irregular-verb',
  'い-adjective',
  'な-adjective',
  'adverb',
  'simple phrase',
  'conjunction',
  'particle',
  'noun/adverb',
  'filler word',
  '',
]);

interface FieldShape {
  name: string;
  nonEmpty: number;
  withHtml: number;
  tags: Map<string, number>;
  nbsp: number;
  sound: number;
  img: number;
  kanji: number;
  hiragana: number;
  katakana: number;
  latin: number;
  digits: number;
  kanaOnly: number;
  latinOnly: number;
  semicolon: number;
  comma: number;
  slash: number;
  parens: number;
  tilde: number;
  multiline: number;
  edgeSpace: number;
  avgLen: number;
  maxLen: number;
}

function shapeOf(name: string, values: string[]): FieldShape {
  const s: FieldShape = {
    name,
    nonEmpty: 0,
    withHtml: 0,
    tags: new Map(),
    nbsp: 0,
    sound: 0,
    img: 0,
    kanji: 0,
    hiragana: 0,
    katakana: 0,
    latin: 0,
    digits: 0,
    kanaOnly: 0,
    latinOnly: 0,
    semicolon: 0,
    comma: 0,
    slash: 0,
    parens: 0,
    tilde: 0,
    multiline: 0,
    edgeSpace: 0,
    avgLen: 0,
    maxLen: 0,
  };
  let total = 0;
  for (const raw of values) {
    if (raw.trim() === '') continue;
    s.nonEmpty++;
    const tags = tagNames(raw);
    if (tags.length) s.withHtml++;
    for (const t of new Set(tags)) s.tags.set(t, (s.tags.get(t) ?? 0) + 1);
    if (raw.includes('&nbsp;')) s.nbsp++;
    if (/\[sound:/.test(raw)) s.sound++;
    if (/<img\b/.test(raw)) s.img++;
    if (/\n/.test(raw)) s.multiline++;
    if (/^\s|\s$/.test(raw.replace(/&nbsp;/g, ' '))) s.edgeSpace++;
    const t = stripHtml(raw.replace(/\[sound:[^\]]*\]/g, ''));
    total += t.length;
    s.maxLen = Math.max(s.maxLen, t.length);
    if (RE_KANJI.test(t)) s.kanji++;
    if (RE_HIRAGANA.test(t)) s.hiragana++;
    if (RE_KATAKANA.test(t)) s.katakana++;
    if (RE_LATIN.test(t)) s.latin++;
    if (RE_DIGIT.test(t)) s.digits++;
    if (t && /^[\u3040-\u30ffー〜～・\s（）()／]+$/.test(t)) s.kanaOnly++;
    if (t && !/[\u3040-\u30ff\u3400-\u9fff]/.test(t) && RE_LATIN.test(t)) s.latinOnly++;
    if (/[;；]/.test(t)) s.semicolon++;
    if (/[,，、]/.test(t)) s.comma++;
    if (/[/／]/.test(t)) s.slash++;
    if (/[()（）]/.test(t)) s.parens++;
    if (/[～〜~]/.test(t)) s.tilde++;
  }
  s.avgLen = s.nonEmpty ? Math.round((10 * total) / s.nonEmpty) / 10 : 0;
  return s;
}

// ---------- analysis ----------
interface Analysis {
  apkg: ApkgContents;
  nt: NoteType;
  notes: NoteRow[];
  shapes: FieldShape[];
  lessons: Map<number, NoteRow[]>;
  noLesson: number;
  multiLesson: number;
}

function analyse(apkg: ApkgContents): Analysis {
  // The report is written for the dominant note type; others are listed in the note-type table.
  const byType = countBy(apkg.notes, (n) => n.noteTypeId);
  const mainId = sortedEntries(byType)[0]?.[0] ?? '';
  const nt = apkg.noteTypes.find((t) => t.id === mainId);
  if (!nt) throw new Error('No note type found');
  const notes = apkg.notes.filter((n) => n.noteTypeId === mainId);
  const shapes = nt.fields.map((f) =>
    shapeOf(
      f.name,
      notes.map((n) => n.fields[f.ord] ?? ''),
    ),
  );
  const lessons = new Map<number, NoteRow[]>();
  let noLesson = 0;
  let multiLesson = 0;
  for (const n of notes) {
    const ls = lessonOf(n);
    if (ls.length === 0) noLesson++;
    if (ls.length > 1) multiLesson++;
    for (const l of ls) lessons.set(l, [...(lessons.get(l) ?? []), n]);
  }
  return { apkg, nt, notes, shapes, lessons, noLesson, multiLesson };
}

// ---------- report ----------
function render(a: Analysis): string {
  const { apkg, nt, notes } = a;
  const f = (n: NoteRow, name: string): string => field(nt, n, name);
  const hasField = (name: string): boolean => nt.fields.some((x) => x.name === name);
  const N = notes.length;
  const out: string[] = [];
  const p = (...lines: string[]): void => {
    out.push(...lines);
  };

  // --- derived facts used in several sections ---
  const deckName = new Map(apkg.decks.map((d) => [d.id, d.name]));
  const parts = notes.map((n) => ({ n, ...normalisePart(f(n, 'Part')) }));
  const posCounts = countBy(parts, (x) => (CLOSED_POS.has(x.pos) ? x.pos || '(empty)' : '(other free-text label)'));
  const transCounts = countBy(
    parts.filter((x) => x.transitivity),
    (x) => x.transitivity,
  );
  const freeTextParts = parts.filter((x) => !CLOSED_POS.has(x.pos));
  const withKanjiForm = notes.filter((n) => stripHtml(f(n, 'UKanji')) !== '');
  const jpIsKanaOnly = notes.filter((n) => !RE_KANJI.test(stripHtml(f(n, 'Japanese'))));
  const audioRe = /\[sound:mds_(?:L(\d+)|G)_(\d+)_voice\.mp3\]/;
  const audioIdx = notes.map((n) => {
    const m = audioRe.exec(f(n, 'Audio'));
    return m ? { n, lesson: m[1] === undefined ? 0 : Number(m[1]), idx: Number(m[2]) } : null;
  });
  const audioOk = audioIdx.filter((x): x is NonNullable<typeof x> => x !== null);
  const audioLessonAgree = audioOk.filter((x) => lessonOf(x.n).includes(x.lesson)).length;
  // order: for each lesson, are audio indices unique & contiguous, and does note-id order follow them?
  const orderRows: (string | number)[][] = [];
  let contiguousLessons = 0;
  let idOrderLessons = 0;
  const lessonNums = [...a.lessons.keys()].sort((x, y) => x - y);
  for (const l of lessonNums) {
    const items = audioOk.filter((x) => x.lesson === l && lessonOf(x.n).includes(l));
    const idxs = items.map((x) => x.idx).sort((x, y) => x - y);
    const uniq = new Set(idxs).size === idxs.length;
    const max = idxs[idxs.length - 1] ?? 0;
    const missing: number[] = [];
    for (let i = 1; i <= max; i++) if (!idxs.includes(i)) missing.push(i);
    if (uniq && missing.length === 0) contiguousLessons++;
    const byId = [...items].sort((x, y) => x.n.id - y.n.id).map((x) => x.idx);
    const monotone = byId.every((v, i) => i === 0 || v > (byId[i - 1] ?? 0));
    if (monotone) idOrderLessons++;
    orderRows.push([
      l,
      idxs.length,
      uniq ? 'yes' : 'no',
      max,
      missing.length ? missing.join(', ') : '-',
      monotone ? 'yes' : 'no',
    ]);
  }

  // decks per lesson (volume split)
  const firstCardDeck = new Map<number, string>();
  for (const c of apkg.cards)
    if (c.ord === 0 && !firstCardDeck.has(c.noteId)) firstCardDeck.set(c.noteId, deckName.get(c.deckId) ?? c.deckId);
  const volumeOf = (n: NoteRow): string => (firstCardDeck.get(n.id) ?? '').split('::').pop() ?? '';
  const volumeMismatch = notes.filter((n) => {
    const l = lessonOf(n)[0];
    const v = volumeOf(n);
    if (l === undefined || !v) return false;
    return l <= 12 !== /1$/.test(v);
  }).length;

  // POS tag vs Part field consistency
  const posTags = new Set(['noun', 'u-verb', 'ru-verb', 'irregular-verb', 'い-adjective', 'な-adjective']);
  const tagPos = (n: NoteRow): string => n.tags.find((t) => posTags.has(t)) ?? '';
  const posDisagree = parts.filter((x) => {
    const t = tagPos(x.n);
    return t !== '' && t !== x.pos;
  }).length;
  const posTagMissingButPart = parts.filter((x) => tagPos(x.n) === '' && posTags.has(x.pos)).length;

  // Japanese headword decorations
  const jp = notes.map((n) => stripHtml(f(n, 'Japanese')));
  const jpTilde = jp.filter((s) => /[～〜~]/.test(s)).length;
  const jpOptional = jp.filter((s) => /[（(][^）)]*[）)]/.test(s)).length;
  const jpAlt = jp.filter((s) => /[／/]/.test(s)).length;
  const jpPlus = jp.filter((s) => /[＋+]/.test(s)).length;
  const jpLatin = jp.filter((s) => RE_LATIN.test(s)).length;
  const jpBlank = jp.filter((s) => /_{2,}/.test(s)).length;
  const jpKata = jp.filter((s) => RE_KATAKANA.test(s)).length;
  const ukEqualsJp = notes.filter(
    (n) => stripHtml(f(n, 'UKanji')) !== '' && stripHtml(f(n, 'UKanji')) === stripHtml(f(n, 'Japanese')),
  ).length;
  const ukKanaMixed = withKanjiForm.filter(
    (n) => RE_HIRAGANA.test(stripHtml(f(n, 'UKanji'))) || RE_KATAKANA.test(stripHtml(f(n, 'UKanji'))),
  ).length;
  const ukNoKanji = withKanjiForm.filter((n) => !RE_KANJI.test(stripHtml(f(n, 'UKanji')))).length;

  // English gloss shapes
  const en = notes.map((n) => f(n, 'English'));
  const enIntrans = en.filter((s) => /class="intransitive"/.test(s)).length;
  const enPlain = en.map((s) => stripHtml(s));
  const enSemi = enPlain.filter((s) => s.includes(';')).length;
  const enComma = enPlain.filter((s) => s.includes(',')).length;
  const enSlash = enPlain.filter((s) => s.includes('/')).length;
  const enParen = enPlain.filter((s) => /\(.*\)/.test(s)).length;
  const enEllipsis = enPlain.filter((s) => /\. \. \.|\.\.\.|…/.test(s)).length;
  const enBr = en.filter((s) => /<br/i.test(s)).length;
  const enPeriodEnd = enPlain.filter((s) => /[.!?]$/.test(s) && !/\. \. \.$/.test(s)).length;

  // Conjugation
  const conj = notes.map((n) => f(n, 'Conjugation')).filter((s) => s.trim() !== '');
  const conjTwo = conj.filter(
    (s) =>
      stripHtml(s)
        .split(/[\s\u3000]+/)
        .filter(Boolean).length === 2,
  ).length;
  const conjByPos = countBy(
    parts.filter((x) => f(x.n, 'Conjugation').trim() !== ''),
    (x) => x.pos || '(empty)',
  );
  const verbs = parts.filter((x) => /verb/.test(x.pos));
  const conjTable = conj.filter((s) => /<td/.test(s)).length;
  const conjByLesson = countBy(
    notes.filter((n) => f(n, 'Conjugation').trim() !== ''),
    (n) => `L${lessonOf(n)[0] ?? '?'}`,
  );
  const transTotal = [...transCounts.values()].reduce((x, y) => x + y, 0);

  // Sentences
  const jps = notes.map((n) => f(n, 'JpSentence'));
  const jpsNonEmpty = jps.filter((s) => s.trim() !== '');
  const jpsRuby = jpsNonEmpty.filter((s) => /<ruby>/.test(s)).length;
  const jpsHighlight = jpsNonEmpty.filter((s) => /<font color="red">/i.test(s)).length;
  const jpsBareKanjiSentences = jpsNonEmpty.filter((s) => kanjiOutsideRuby(s).length > 0).length;
  const jpsBareKanji = jpsNonEmpty.reduce((acc, s) => acc + kanjiOutsideRuby(s).length, 0);
  const jpsRubyKanji = jpsNonEmpty.reduce((acc, s) => acc + kanjiInsideRuby(s).length, 0);
  const jpsMulti = jpsNonEmpty.filter((s) => /／/.test(stripHtml(s))).length;

  // Kanji inventory (from written forms only — there are no per-kanji notes)
  const kanjiFirstLesson = new Map<string, number>();
  for (const l of lessonNums)
    for (const n of a.lessons.get(l) ?? [])
      for (const k of kanjiOf(stripHtml(f(n, 'UKanji')))) if (!kanjiFirstLesson.has(k)) kanjiFirstLesson.set(k, l);
  const sentenceKanji = new Set(jpsNonEmpty.flatMap((s) => kanjiOf(stripHtml(s))));
  const looksLikeKanjiNotes = notes.filter((n) => {
    const w = stripHtml(f(n, 'UKanji') || f(n, 'Japanese'));
    return w.length === 1 && RE_KANJI.test(w);
  }).length;
  const hasOnKunFields = nt.fields.some((x) => /^(on|kun)(yomi)?$|yomi|^readings?$/i.test(x.name));

  // Expressions vs vocab candidates
  const emptyPart = parts.filter((x) => x.pos === '');
  const emptyAffix = emptyPart.filter((x) => /^[～〜]|[～〜]$/.test(stripHtml(f(x.n, 'Japanese')))).length;
  const emptyFrame = emptyPart.filter((x) =>
    /[（(]～|～[をにがは]|_{2,}|＋/.test(stripHtml(f(x.n, 'Japanese'))),
  ).length;
  const emptyPartByLesson = countBy(emptyPart, (x) => String(lessonOf(x.n)[0] ?? '-'));

  // Duplicates
  const keyJpKanji = countBy(notes, (n) => `${stripHtml(f(n, 'Japanese'))}\u0000${stripHtml(f(n, 'UKanji'))}`);
  const dupJpKanji = [...keyJpKanji.entries()].filter(([, c]) => c > 1);
  const dupLessonPairs = dupJpKanji.map(([k]) => {
    const ls = notes
      .filter((n) => `${stripHtml(f(n, 'Japanese'))}\u0000${stripHtml(f(n, 'UKanji'))}` === k)
      .map((n) => `L${lessonOf(n)[0] ?? '?'}`);
    return ls.join(' + ');
  });
  const dupEn = [...countBy(notes, (n) => stripHtml(f(n, 'English')).toLowerCase()).entries()].filter(
    ([, c]) => c > 1,
  ).length;
  const dupFirstField = [...countBy(notes, (n) => n.fields[0] ?? '').entries()].filter(([, c]) => c > 1).length;
  const keyJpOnly = countBy(notes, (n) => stripHtml(f(n, 'Japanese')));
  const homographKana = [...keyJpOnly.entries()].filter(([, c]) => c > 1).length;

  // Media
  const mediaExt = countBy(apkg.media.fileNames, (nm) => nm.split('.').pop()?.toLowerCase() ?? '');
  const mediaPrefix = countBy(apkg.media.fileNames, (nm) => {
    if (/^mds_/.test(nm)) return 'mds_* (word audio)';
    if (/^rei_/.test(nm)) return 'rei_* (sentence audio)';
    if (/^ill_/.test(nm)) return 'ill_* (illustration)';
    return 'other (stock illustrations)';
  });

  // ================== write ==================
  p(
    '# Discovery report: Anki deck (.apkg)',
    '',
    `> Generated by \`tools/inspect-apkg.ts\` (\`npm run inspect-apkg\`). Input: \`content-src/decks/${basename(apkg.path)}\`.`,
    '> This file is committed: it contains only counts, schema names (fields, templates, decks, tags), closed-set labels',
    '> and synthetic examples. No deck content is reproduced.',
    '',
    '## 1. Key facts',
    '',
    `- **Container:** zip with \`${apkg.collections.map((c) => `collection.${c.kind}`).join('`, `')}\`; the real data is in **\`collection.${apkg.activeCollection}\`** (SQLite, schema version ${apkg.schemaVersion}, legacy JSON-in-\`col\` layout). ${
      apkg.collections
        .filter((c) => c.isDummy)
        .map((c) => `\`collection.${c.kind}\``)
        .join(', ') || 'No collection'
    } is a dummy ("please update Anki"). No \`collection.anki21b\` (zstd) is present.`,
    `- **Note types:** ${apkg.noteTypes.length} — \`${nt.name}\` with ${nt.fields.length} fields and ${nt.templates.length} card templates. ${N} notes, ${apkg.cards.length} cards.`,
    `- **Lessons:** every note carries exactly one \`genki-LNN\` tag (L00–L23); notes without a lesson: ${a.noLesson}; with several: ${a.multiLesson}. The audio file name encodes the same lesson in ${audioLessonAgree}/${N} notes and gives a per-lesson index (Genki list order).`,
    `- **Content kind:** vocabulary and set phrases from the main lesson vocabulary lists (the "会話・文法" side of Genki). **No grammar notes. No per-kanji notes** (no on/kun fields; ${looksLikeKanjiNotes} notes whose written form happens to be a single kanji are ordinary words).`,
    `- **Written forms:** ${withKanjiForm.length} notes (${pct(withKanjiForm.length, N)}) have a kanji spelling in \`UKanji\`; ${N - withKanjiForm.length} are kana-only words (incl. katakana loanwords). These spellings use ${kanjiFirstLesson.size} distinct kanji, independent of when Genki teaches each kanji.`,
    `- **Genki I / II:** ${notes.filter((n) => (lessonOf(n)[0] ?? 99) <= 12).length} notes in L0–L12 (deck \`…::Genki 1\`), ${notes.filter((n) => (lessonOf(n)[0] ?? -1) >= 13).length} in L13–L23 (deck \`…::Genki 2\`). Volume/lesson mismatches: ${volumeMismatch}.`,
    `- **Media:** ${apkg.mediaBlobCount} media blobs (not extracted). Every note has word audio, most have a picture, an example sentence pair and sentence audio.`,
    '',
    '## 2. Container format',
    '',
    mdTable(
      ['Zip entry', 'Uncompressed size', 'Role'],
      apkg.zipEntries
        .filter((e) => !/^\d+$/.test(e.name))
        .map((e) => [
          e.name,
          `${e.size.toLocaleString('en-US')} B`,
          e.name === 'meta'
            ? `protobuf PackageMetadata, bytes [${apkg.metaBytes.join(', ')}] = version field 1 → value ${apkg.metaBytes[1] ?? '?'} (LEGACY_2 export, "support older Anki versions" style)`
            : e.name === 'media'
              ? `media manifest, encoding: ${apkg.media.encoding}`
              : (() => {
                  const c = apkg.collections.find((x) => `collection.${x.kind}` === e.name);
                  return c ? `SQLite, ${c.noteCount} notes${c.isDummy ? ' — dummy' : ' — **active**'}` : '';
                })(),
        ]),
    ),
    '',
    `Plus ${apkg.mediaBlobCount} numbered media entries (\`0\` … \`${apkg.mediaBlobCount - 1}\`). Total file size ${(apkg.fileSize / 1e6).toFixed(1)} MB.`,
    '',
    'Consequences for the Phase 2 parser:',
    '- Detection order must be `collection.anki21b` (zstd magic `28 B5 2F FD`, schema 18, separate `notetypes`/`fields`/`templates`/`decks` tables) → `collection.anki21` → `collection.anki2`, skipping a collection that is a dummy (≤ 1 note asking to upgrade). This file exercises the `anki21` path; the `anki21b` path is implemented in `tools/lib/apkg-reader.ts` but only testable with a synthetic fixture.',
    '- Use the zip `filter` so the media blobs are never inflated: the parser only needs `collection.*` and `media` (~1.7 MB of the 163 MB).',
    '- In this legacy export, note types and decks are JSON in `col.models` / `col.decks`; fields are split on `\\x1f`; tags are space-separated with leading/trailing spaces.',
    '',
    '## 3. Media manifest',
    '',
    `Encoding: **${apkg.media.encoding}** (a JSON object \`{ "<blob number>": "<file name>" }\` in this export). ${apkg.media.fileNames.length} entries.`,
    '',
    mdTable(['Extension', 'Files'], sortedEntries(mediaExt)),
    '',
    mdTable(['File-name family', 'Files'], sortedEntries(mediaPrefix)),
    '',
    'Audio file names follow `mds_L<lesson>_<index>_voice.mp3` (word) and `rei_L<lesson>_<index>_voice.mp3` (sentence); greetings use `G` instead of `L<lesson>`. Media are **out of scope** for v1 (PLAN.md §5 Q12: no audio); pictures are not required by any R-number.',
    '',
    '## 4. Note types and card templates',
    '',
    mdTable(
      ['Note type', 'Kind', 'Notes', 'Fields (in order)'],
      apkg.noteTypes.map((t) => [
        t.name,
        t.kind === 1 ? 'cloze' : 'standard',
        apkg.notes.filter((n) => n.noteTypeId === t.id).length,
        t.fields.map((x) => x.name).join(', '),
      ]),
    ),
    '',
    `Templates of \`${nt.name}\` (front/back = the fields each side references):`,
    '',
    mdTable(
      ['#', 'Template', 'Front shows', 'Back adds', 'Purpose', 'Cards'],
      nt.templates.map((t) => {
        const names = nt.fields.map((x) => x.name);
        const q = fieldRefs(t.qfmt, names);
        const ans = fieldRefs(t.afmt, names).filter((x) => x !== 'FrontSide' && !q.includes(x));
        const purpose: Record<string, string> = {
          Reading: 'meaning → Japanese (recall the word from the English gloss)',
          English: 'Japanese → meaning (recognise the word)',
          Kanji: 'written form → reading/meaning (show the kanji spelling, falls back to kana)',
          JpSentence: 'example sentence JP → EN',
          EnSentence: 'example sentence EN → JP',
        };
        return [
          t.ord,
          t.name,
          q.join(', '),
          ans.join(', '),
          purpose[t.name] ?? '(see template)',
          apkg.cards.filter((c) => c.ord === t.ord).length,
        ];
      }),
    ),
    '',
    'Templates contain inline `<script>` for a furigana toggle (word furigana is rendered by putting the kana `Japanese` field in an `<rt class="word-furigana">` above `UKanji`). The template names are misleading: "Reading" asks for the Japanese from the English, "Kanji" is a word-recognition card, not a kanji card.',
    '',
    '## 5. Decks',
    '',
    mdTable(
      ['Deck', 'Cards', 'Templates used'],
      apkg.decks
        .map((d) => {
          const cs = apkg.cards.filter((c) => c.deckId === d.id);
          const ords = [...new Set(cs.map((c) => nt.templates.find((t) => t.ord === c.ord)?.name ?? String(c.ord)))];
          return [d.name, cs.length, ords.join(', ') || '-'] as (string | number)[];
        })
        .sort((x, y) => String(x[0]).localeCompare(String(y[0]))),
    ),
    '',
    'Deck names split the vocabulary only by **volume** (Genki 1 / Genki 2), not by lesson. Lesson numbers must come from tags.',
    '',
    '## 6. Tag taxonomy',
    '',
    mdTable(
      ['Tag', 'Notes', 'Meaning'],
      sortedEntries(
        countBy(
          notes.flatMap((n) => n.tags),
          (t) => t,
        ),
        'key',
      ).map(([t, c]) => [
        t,
        c,
        LESSON_TAG.test(t)
          ? 'Genki lesson number'
          : posTags.has(t)
            ? 'part of speech (mirrors the `Part` field)'
            : t === 'excelvocab'
              ? 'provenance (present on every note — carries no information)'
              : t === 'Irasutoya'
                ? 'picture comes from a stock-illustration site instead of the official app'
                : '',
      ]),
    ),
    '',
    `POS tags vs the \`Part\` field: ${posDisagree} disagreements; ${posTagMissingButPart} notes have a word-class POS in \`Part\` but no POS tag. Adverbs, phrases, particles, conjunctions have **no** POS tag. → \`Part\` is the better POS source, after normalisation.`,
    '',
    '## 7. Lessons',
    '',
    mdTable(
      [
        'Lesson',
        'Notes',
        'With kanji form',
        'Kana-only',
        'Nouns',
        'Verbs',
        'Adjectives',
        'Other / empty POS',
        'Volume deck',
      ],
      lessonNums.map((l) => {
        const ns = a.lessons.get(l) ?? [];
        const ps = ns.map((n) => normalisePart(f(n, 'Part')).pos);
        return [
          `L${l}`,
          ns.length,
          ns.filter((n) => stripHtml(f(n, 'UKanji')) !== '').length,
          ns.filter((n) => stripHtml(f(n, 'UKanji')) === '').length,
          ps.filter((x) => x === 'noun').length,
          ps.filter((x) => /verb/.test(x)).length,
          ps.filter((x) => /adjective/.test(x)).length,
          ps.filter((x) => x !== 'noun' && !/verb|adjective/.test(x)).length,
          [...new Set(ns.map(volumeOf))].join(', '),
        ];
      }),
    ),
    '',
    `Total ${N}. Notes without lesson tag: **${a.noLesson}**. Notes with more than one lesson tag: **${a.multiLesson}**.`,
    '',
    '### 7.1 Learning order within a lesson',
    '',
    `The word-audio file name holds the entry's index in the lesson list. ${contiguousLessons}/${lessonNums.length} lessons have unique, gap-free indices 1..n; in ${idOrderLessons}/${lessonNums.length} lessons the note-id (creation) order follows the audio index exactly.`,
    '',
    mdTable(
      ['Lesson', 'Indexed notes', 'Unique', 'Max index', 'Missing indices', 'Note-id order = index order'],
      orderRows,
    ),
    '',
    '→ A stable **Genki order** key is `(lesson, audioIndex)`; fall back to note id where the index is missing or duplicated.',
    '',
    '## 8. Field shapes (all notes)',
    '',
    mdTable(
      [
        'Field',
        'Non-empty',
        'HTML',
        'Tags seen',
        '&nbsp;',
        'Kanji',
        'Hiragana',
        'Katakana',
        'Latin',
        'Avg len',
        'Max len',
      ],
      a.shapes.map((s) => [
        s.name,
        s.nonEmpty,
        s.withHtml,
        sortedEntries(s.tags)
          .map(([t, c]) => `${t}×${c}`)
          .join(' ') || '-',
        s.nbsp,
        s.kanji,
        s.hiragana,
        s.katakana,
        s.latin,
        s.avgLen,
        s.maxLen,
      ]),
    ),
    '',
    mdTable(
      [
        'Field',
        '`;`',
        '`,`/`、`',
        '`/`/`／`',
        'parens',
        '`～`',
        'line breaks',
        'leading/trailing space',
        '[sound:]',
        '<img>',
      ],
      a.shapes.map((s) => [
        s.name,
        s.semicolon,
        s.comma,
        s.slash,
        s.parens,
        s.tilde,
        s.multiline,
        s.edgeSpace,
        s.sound,
        s.img,
      ]),
    ),
    '',
    '### 8.1 Field-by-field description',
    '',
  );

  if (hasField('English')) {
    p(
      `- **English** (the gloss; becomes \`meanings[]\`). Plain English, mostly lower-case phrases; ${enSemi} contain \`;\` separating senses (e.g. synthetic "cat; kitty"), ${enComma} contain \`,\`, ${enSlash} contain \`/\`, ${enParen} a parenthetical qualifier ("(polite)", "(something) …"), ${enEllipsis} the textbook placeholder "\`. . .\`" for an argument slot, ${enPeriodEnd} end with sentence punctuation (greetings and set phrases). ${enIntrans} glosses are wrapped in \`<ruby class="intransitive">…<rt></rt></ruby>\` — an HTML hack that marks **intransitive verbs** (not furigana). ${enBr} contain \`<br>\` with an extra note. **Splitting rule proposal:** split on \`;\` only; keep \`,\` and \`/\` inside a sense; strip HTML and the intransitive wrapper (keep it as a flag).`,
    );
  }
  if (hasField('Japanese')) {
    p(
      `- **Japanese** (the kana reading of the headword; becomes \`reading\`, or \`jp\` when there is no kanji form). ${jpIsKanaOnly.length}/${N} contain no kanji. Decorations: ${jpTilde} contain \`～\` (affix/counter or slot, shape "～<kana>"), ${jpOptional} contain an optional part in full-width parentheses (synthetic shape "ねこ（ちゃん）" = "ねこ" or "ねこちゃん"), ${jpAlt} list alternatives with \`／\`, ${jpPlus} a usage hint with \`＋\` (e.g. "+ negative"), ${jpBlank} a blank slot \`____\`, ${jpLatin} contain Latin letters, ${jpKata} contain katakana. ${a.shapes.find((s) => s.name === 'Japanese')?.withHtml ?? 0} have stray HTML / \`&nbsp;\`. → Needs a normaliser that produces a canonical answer plus accepted variants (with and without the optional part, each \`／\` alternative).`,
    );
  }
  if (hasField('UKanji')) {
    p(
      `- **UKanji** (the written form with kanji; empty when the word is written in kana). Non-empty for ${withKanjiForm.length} notes; ${ukKanaMixed} of those mix kanji and kana (okurigana, particles),${ukNoKanji} contain no kanji at all, ${ukEqualsJp} are identical to \`Japanese\`. Uses the same \`～\`/\`（）\` decorations as \`Japanese\`. No ruby markup: the per-character reading split is **not** available (only whole-word reading).`,
    );
  }
  if (hasField('Part')) {
    p(
      `- **Part** (part of speech). A small closed vocabulary with inconsistent spelling (case, \`&nbsp;\`, trailing spaces) and transitivity in parentheses, partly wrapped in the same \`<ruby class="intransitive">\` hack. After normalisation: ${sortedEntries(
        posCounts,
      )
        .map(([k, c]) => `${k} ${c}`)
        .join(
          ', ',
        )}. Transitivity annotated on ${[...transCounts.values()].reduce((x, y) => x + y, 0)} verbs (${sortedEntries(
        transCounts,
      )
        .map(([k, c]) => `${k} ${c}`)
        .join(
          ', ',
        )}). ${freeTextParts.length} notes have a free-text description of a conjugated form instead of a POS.`,
    );
  }
  if (hasField('Conjugation')) {
    p(
      `- **Conjugation**: ${conj.length} non-empty (of ${verbs.length} verbs), by POS: ${sortedEntries(conjByPos)
        .map(([k, c]) => `${k} ${c}`)
        .join(
          ', ',
        )}. ${conjTwo} hold exactly two forms separated by ideographic spaces — the **te-form and the negative short form**, written with kanji (synthetic shape: "<te-form>\u3000\u3000<nai-form>"); ${conjTable} wrap them in an HTML \`<table>\`. By lesson: ${sortedEntries(
        conjByLesson,
        'key',
      )
        .map(([k, c]) => `${k}: ${c}`)
        .join(', ')} — mostly Genki I. Useful as display info, not as an item source.`,
    );
  }
  if (hasField('Picture')) {
    p(
      `- **Picture**: one \`<img src="….webp">\` per note (${a.shapes.find((s) => s.name === 'Picture')?.img ?? 0}/${N}). Not used in v1.`,
    );
  }
  if (hasField('Audio')) {
    p(
      `- **Audio**: one \`[sound:mds_….mp3]\` per note (${a.shapes.find((s) => s.name === 'Audio')?.sound ?? 0}/${N}); the file name encodes lesson and list index (see §7.1). Not played in v1, but used for ordering.`,
    );
  }
  if (hasField('JpSentence')) {
    p(
      `- **JpSentence**: example sentence in HTML, ${jpsNonEmpty.length}/${N} non-empty. ${jpsRuby} use \`<ruby>base<rt>reading</rt></ruby>\` furigana, ${jpsHighlight} highlight the target word with \`<font color="red">\`. Furigana is (almost) exhaustive: ${jpsRubyKanji} kanji occurrences carry ruby, only ${jpsBareKanji} kanji occurrences (in ${jpsBareKanjiSentences} sentences) carry none — so the sentences are readable without kanji knowledge. ${jpsMulti} contain two variants separated by \`／\`. Sentences use ${sentenceKanji.size} distinct kanji.`,
      `- **EnSentence**: the English translation of \`JpSentence\` (plain text). **SentenceAudio**: \`[sound:rei_….mp3]\`.`,
    );
  }
  if (hasField('Note')) {
    p(
      `- **Note**: free-text English usage note (sometimes with \`<br>\` and \`<ruby>\`), ${a.shapes.find((s) => s.name === 'Note')?.nonEmpty ?? 0}/${N} non-empty. Written by the deck author (not from the book).`,
    );
  }

  p(
    '',
    '## 9. Vocabulary vs expressions vs grammar',
    '',
    `- **Vocabulary:** notes whose \`Part\` is a word class (noun, verbs, adjectives, adverb, conjunction, particle…): ${parts.filter((x) => x.pos !== '' && x.pos !== 'simple phrase').length}.`,
    `- **Expressions:** \`Part\` = "simple phrase" (${posCounts.get('simple phrase') ?? 0}, mostly L0 greetings) plus most of the ${emptyPart.length} notes with an **empty** \`Part\`. Empty-\`Part\` notes by lesson: ${sortedEntries(
      emptyPartByLesson,
      'key',
    )
      .map(([k, c]) => `L${k}: ${c}`)
      .join(
        ', ',
      )}. Among them ${emptyAffix} are affixes/counters starting or ending with \`～\` and ${emptyFrame} are frames with a slot (\`（～を）\`, \`____\`, \`＋ …\`). The rest are set phrases, interjections, question words, pronouns, time words, etc.`,
    '- There is **no field or tag that says "expression"**: a reliable vocab/expression split needs a heuristic (empty or "simple phrase" `Part` → expression candidate) plus a manual override file. GSR does not help here: its dictionary (`jisho.js`) labels all deck words as the main list `会L<n>`; its `会L<n>(e)` label is Genki\'s separate "Useful Expressions" list, which is **not** in the deck (gsr-report §8.2).',
    '- **Grammar:** the deck contains **no grammar items** at all. Grammar must come from another source (GSR grammar exercises, gsr-report §9) or be dropped/deferred.',
    '',
    '## 10. Kanji',
    '',
    `- **No kanji notes.** No note type or field holds a single kanji with on'yomi/kun'yomi/meaning (${hasOnKunFields ? 'a reading-like field name exists — check' : 'no field name like on/kun/yomi exists'}). ${looksLikeKanjiNotes} vocabulary notes have a one-character written form; they are words (whole-word reading only).`,
    `- The written forms use **${kanjiFirstLesson.size} distinct kanji**. Distinct kanji first appearing per lesson (by word spelling, not by Genki's kanji curriculum): ${lessonNums.map((l) => `L${l}: ${[...kanjiFirstLesson.values()].filter((x) => x === l).length}`).join(', ')}.`,
    "- Genki's vocabulary lists print kanji spellings for words long before the Reading-and-Writing section teaches those kanji. So the `UKanji` field **cannot** define the Kanjis category and cannot tell which kanji a learner has studied. The Kanjis category (R6) needs a separate source: the GSR per-lesson kanji pages (317 kanji, L3–L23, on/kun readings; meanings French or English depending on the lesson) — gsr-report §7.",
    '',
    '## 11. Duplicates and anomalies',
    '',
    `- Same kana + same kanji spelling in more than one note: **${dupJpKanji.length}** pairs (lessons: ${dupLessonPairs.join('; ') || '-'}). Mostly the same word re-introduced in a later lesson with another sense or usage (one pair sits twice in the same lesson). Same English gloss: ${dupEn} pairs. Same first field (Anki's duplicate key): ${dupFirstField}.`,
    `- Same kana reading in several notes (homophones or re-introductions): ${homographKana} readings.`,
    `- ${N - jpsNonEmpty.length} notes without example sentence; ${N - (a.shapes.find((s) => s.name === 'Picture')?.nonEmpty ?? 0)} without picture.`,
    `- Stray HTML/whitespace in short fields (\`&nbsp;\`, trailing spaces, \`<br>\`, the intransitive \`<ruby>\` hack): see §8. A cleaning step is mandatory.`,
    '- Item ids must not be `vocab:L<n>:<kana>`: kana collide (homophones, re-introduced words). Proposal: `vocab:<anki note id>` (stable across re-exports of the same deck) or `vocab:L<n>:<audioIndex>`.',
    '',
    '## 12. Impact on the data model (PLAN.md §2.3)',
    '',
    '- `Item.jp` ← `UKanji` if non-empty, else `Japanese` (both cleaned). `Item.reading` ← `Japanese` (cleaned); absent when equal to `jp`.',
    '- `Item.meanings` ← `English` split on `;`, cleaned. Add optional `Item.notes` (deck `Note` field) and `Item.pos` (normalised `Part`, plus `transitivity`).',
    '- `Item.subtype` for lesson items: `vocab` | `expression` from the heuristic + overrides. `grammar` has no deck source.',
    '- `Item.lesson` ← `genki-LNN` tag (100 % coverage). `Item.order` ← `(lesson, audioIndex)`.',
    '- `Item.romaji` is not in the deck; generate with wanakana if needed.',
    '- Accepted answers: the `Japanese`/`UKanji` decorations (`（optional）`, `／` alternatives, `～`, `＋ negative`) must be turned into a canonical display form plus a set of accepted variants, and the display form must hide hint text.',
    '- Kanji items (`kanji:<char>`) cannot come from this deck; `onyomi`/`kunyomi`/`meanings` need the GSR (or another) source.',
    '- Example sentences (JP with ruby + EN) are available for almost every word and could enrich Learn cards (not required by any R-number).',
    '- The deck uses some kanji spellings that the learner may not have studied; R8 ("no unseen kanji") must be computed against the **Kanjis** category, not against `UKanji`.',
    '',
    '## 13. Findings that need a product decision',
    '',
    '1. **Grammar source (R7).** The deck has no grammar. Options: (a) build grammar items from the GSR grammar exercises (authored 4-option MCQs and fill-in sentences per grammar point, gsr-report §9), (b) defer grammar to after v1, (c) drop it. Recommendation: (a) in Phase 7 as planned, or (b).',
    '2. **Kanji source (R6).** The deck has no kanji notes. Options: (a) GSR per-lesson kanji lists (on/kun readings in hiragana; meanings **French for L3–L12**, English for most of L13–L23 in this fork), (b) the same lists from the upstream English GSR repo, (c) a public kanji dictionary (KANJIDIC2, CC BY-SA) for English meanings, keyed by the GSR lesson lists. See gsr-report §7 and finding 5.',
    `3. **Expressions vs vocabulary.** There is no explicit marker. Should "expression" be a separate subtype at all (it only matters for distractor pools and display), and is a heuristic + manual override file acceptable? (${emptyPart.length + (posCounts.get('simple phrase') ?? 0)} candidates.)`,
    '4. **Counters/affixes and frames** (`～` entries, `____` slots, "+ negative" hints): keep them as quiz items (with the slot shown as "～"), or exclude them from Meaning→Japanese questions where the answer is ambiguous?',
    `5. **Duplicates** (${dupJpKanji.length} re-introduced words): keep both as separate items (one per lesson/sense) or merge into one item with the earliest lesson?`,
    "6. **Written form shown in questions (Q8).** The deck's kanji spellings are not tied to kanji study. Show `UKanji` only when all its kanji are already learned in the Kanjis category, otherwise kana? (This is PLAN.md Q8's default, now confirmed feasible: computable per item.)",
    '7. **Example sentences and pictures.** Available for almost every word. Use example sentences on Learn cards (text only, no audio)? Pictures are media (163 MB) — keep out of the content pack?',
    `8. **Intransitive/transitive marking.** The deck flags it for ${transTotal} verbs. Show it in the meaning (e.g. "(intr.)") so that distractors like 'to open' vs 'to be opened' are distinguishable?`,
    '',
    '### Effect on PLAN.md §5 questions',
    '',
    '- **Q7 (kanji item)** — still open, but now depends on the kanji source decision above; the deck cannot supply on/kun readings.',
    '- **Q8 (Meaning → Japanese form)** — the default ("kanji if taught, otherwise kana") is implementable but requires the kanji curriculum from GSR, not from the deck.',
    '- **Q11 (grammar)** — the deck answers "nothing"; the question becomes "use GSR grammar exercises or defer".',
    '- **R7 "expressions"** — the deck holds the set phrases of the main lists, but not Genki\'s "Useful Expressions" lists (gsr-report finding 4).',
    '- **Q12 (audio)** — the deck *does* contain audio for every word and sentence; out-of-scope stays the default, but the user should know it exists.',
    '- **Q6 (kana scope)** — unaffected (kana come from the built-in table).',
    '',
  );
  return out.join('\n');
}

async function main(): Promise<void> {
  const { input, out } = parseArgs(process.argv.slice(2));
  const apkg = await readApkg(resolve(input));
  const report = render(analyse(apkg));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, report, 'utf8');
  console.log(`Wrote ${out} (${apkg.notes.length} notes, active collection: ${apkg.activeCollection})`);
}

await main();
