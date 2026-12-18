/**
 * Phase 0 discovery: inspects the Genki Study Resources clone (3rd edition) and writes
 * docs/discovery/gsr-report.md.
 *
 * Usage: npm run inspect-gsr [-- --gsr content-src/gsr] [--apkg <deck.apkg>] [--out <report.md>]
 *
 * COPYRIGHT GUARDRAIL: the report is committed. It contains only counts, file paths, textbook page
 * numbers, structural descriptions, GSR code identifiers and synthetic examples. No passage, question,
 * gloss or word list is reproduced. Reading pages are identified by path, never by title.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import kuromoji from 'kuromoji';
import { listLessonPages, readJisho, blanksOf, blocksWithClass, getAlts, type GsrPage } from './lib/gsr.js';
import { readApkg, type ApkgContents } from './lib/apkg-reader.js';
import {
  stripHtml,
  kanjiOf,
  frEnVote,
  kanjiOutsideRuby,
  kanjiInsideRuby,
  katakanaToHiragana,
  scriptOf,
  guessLatinLanguage,
  countBy,
  sortedEntries,
  mdTable,
  pct,
  RE_JAPANESE,
} from './lib/text.js';

// ---------- CLI ----------
function parseArgs(argv: string[]): { gsr: string; apkg: string | null; out: string; debug: boolean } {
  let gsr = 'content-src/gsr';
  let apkg: string | null = null;
  let out = 'docs/discovery/gsr-report.md';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    if (a === '--gsr') gsr = argv[++i] ?? gsr;
    else if (a === '--apkg') apkg = argv[++i] ?? null;
    else if (a === '--out') out = argv[++i] ?? out;
  }
  if (!apkg && existsSync('content-src/decks')) {
    const f = readdirSync('content-src/decks').find((x) => x.endsWith('.apkg'));
    if (f) apkg = join('content-src/decks', f);
  }
  return { gsr, apkg, out, debug: argv.includes('--debug') };
}

// ---------- page families ----------
function family(p: GsrPage): string {
  if (/^Reading Exerci/.test(p.title)) return 'reading';
  if (/^literacy-wb/.test(p.slug)) return 'literacy-workbook';
  if (/^literacy/.test(p.slug)) {
    if (p.quiz?.format === 'kanji' && p.quiz.readings) return 'kanji-readings';
    if (p.quiz?.format === 'kanji' && p.quiz.meanings) return 'kanji-meanings';
    if (/^Kanji Vocab/.test(p.title)) return 'kanji-vocab';
    if (/^(Hiragana|Katakana)/.test(p.title)) return 'kana-literacy';
    return 'kanji-other';
  }
  if (/^vocab/.test(p.slug))
    return /Useful Expressions|Expressions utiles/.test(p.title) ? 'vocab-expressions' : 'vocab';
  if (/^grammar/.test(p.slug)) return 'grammar';
  if (/^workbook/.test(p.slug)) return 'workbook';
  if (/^culture/.test(p.slug)) return 'culture';
  return 'lesson-0-misc';
}

const typeStr = (p: GsrPage): string => {
  const t = p.quiz?.type;
  return Array.isArray(t) ? `[${t.join(', ')}]` : (t ?? '-');
};

const quizletString = (p: GsrPage): string => {
  const q = p.quiz?.quizlet;
  if (typeof q === 'string') return q;
  if (Array.isArray(q)) return q.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n');
  return q ? JSON.stringify(q) : '';
};

const infoString = (p: GsrPage): string => {
  const i = p.quiz?.info;
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- keeps the Phase 0 report output byte-identical (objects print as before)
  return Array.isArray(i) ? i.map(String).join(' ') : String(i ?? '');
};

// ---------- reading analysis ----------
interface ReadingInfo {
  page: GsrPage;
  textbookPage: string;
  passageMethod: 'text-passage' | 'sub-section' | 'whole quizlet';
  passageHtml: string;
  passageBlocks: number;
  jpChars: number;
  rubyCount: number;
  kanjiOutside: string[];
  kanjiInside: string[];
  glossaryWords: string[];
  images: number;
  blanks: string[][];
  answerKinds: Map<string, number>;
  /** character length of Japanese answers (first alternative) */
  jpAnswerLens: number[];
  promptLang: string;
  selfCheckNote: boolean;
  usesAltSyntax: number;
  vertical: boolean;
  jpInstructions: boolean;
}

function choiceKind(answer: string): string {
  const t = stripHtml(answer.replace(/%\(([^)]*)\)/g, (_m, g: string) => g.split('/')[0] ?? ''));
  if (/^[A-Za-z]$/.test(t)) return 'letter choice (a-d)';
  if (/^[OX○×◯✕]$/i.test(t)) return 'O/X (true/false)';
  const k = scriptOf(t);
  return k === 'empty' ? 'no answer (ungraded free input)' : k === 'latin' ? 'english (latin)' : k;
}

function analyseReading(p: GsrPage): ReadingInfo {
  const html = quizletString(p);
  let blocks = blocksWithClass(html, 'text-passage');
  let method: ReadingInfo['passageMethod'] = 'text-passage';
  if (blocks.length === 0) {
    blocks = blocksWithClass(html, 'sub-section').filter((b) => RE_JAPANESE.test(stripHtml(b)));
    method = 'sub-section';
  }
  if (blocks.length === 0) {
    blocks = [html];
    method = 'whole quizlet';
  }
  // passage without blanks and without glossary
  const passageHtml = blocks.join('\n').replace(/\{[^{}]*\}/g, '');
  const glossary = blocksWithClass(html, 'vocab-key')
    .flatMap((b) => b.split(/<br\s*\/?>|<\/div>/))
    .map(
      (line) =>
        stripHtml(line)
          .split(/[\u3000]| {2,}/)[0]
          ?.trim() ?? '',
    )
    .filter((w) => RE_JAPANESE.test(w));
  const blanks = blanksOf(html);
  const answerKinds = countBy(blanks, (b) => choiceKind(b[0] ?? ''));
  const outside = stripHtml(html.replace(/\{[^{}]*\}/g, ' ').replace(/<rt>[\s\S]*?<\/rt>/g, ''))
    .replace(/[\u3040-\u30ff\u3400-\u9fff々ー]/g, ' ')
    .trim();
  return {
    page: p,
    textbookPage: /page (\d+)/.exec(p.keywords)?.[1] ?? '?',
    passageMethod: method,
    passageHtml,
    passageBlocks: blocks.length,
    jpChars: (stripHtml(passageHtml).match(/[\u3040-\u30ff\u3400-\u9fff々ー]/g) ?? []).length,
    rubyCount: (passageHtml.match(/<ruby>/g) ?? []).length,
    kanjiOutside: kanjiOutsideRuby(passageHtml),
    kanjiInside: kanjiInsideRuby(passageHtml),
    glossaryWords: glossary,
    images: (html.match(/\{!IMG\|/g) ?? []).length,
    blanks,
    answerKinds,
    jpAnswerLens: blanks
      .map((b) => stripHtml((b[0] ?? '').replace(/%\(([^)]*)\)/g, (_m, g: string) => g.split('/')[0] ?? '')))
      .filter((t) => RE_JAPANESE.test(t))
      .map((t) => t.length),
    promptLang: guessLatinLanguage(`${outside} ${infoString(p)}`),
    selfCheckNote: /do not have to be the same|don't have to be the same/i.test(html),
    usesAltSyntax: blanks.filter((b) => b.length > 1 || /%\(/.test(b[0] ?? '')).length,
    vertical: /vertical-text/.test(html),
    jpInstructions: /sectionDesc3rd/.test(html),
  };
}

// ---------- known-word sets (for the R8 feasibility estimate) ----------
function formsOf(raw: string): string[] {
  const t = stripHtml(raw).replace(/\s+/g, '');
  if (!t) return [];
  const out = new Set<string>();
  for (const alt of t.split(/[／/]/)) {
    const noTilde = alt
      .replace(/[～〜~]/g, '')
      .replace(/＋.*$/, '')
      .replace(/_+/g, '');
    out.add(noTilde.replace(/[（(][^）)]*[）)]/g, '')); // without optional part
    out.add(noTilde.replace(/[（()）]/g, '')); // with optional part
    const s = noTilde.replace(/[（(][^）)]*[）)]/g, '');
    if (/する$/.test(s) && s.length > 2) out.add(s.replace(/する$/, '')); // 勉強する → 勉強 (+ する token)
    if (/をする$/.test(s)) out.add(s.replace(/をする$/, ''));
  }
  return [...out].filter(Boolean).flatMap((x) => [x, katakanaToHiragana(x)]);
}

interface DeckWord {
  lesson: number;
  forms: string[];
  /** kanji used in the written form (UKanji) */
  kanji: string[];
}

function deckWords(apkg: ApkgContents): DeckWord[] {
  const nt = apkg.noteTypes[0];
  if (!nt) return [];
  const idx = (name: string): number => nt.fields.find((f) => f.name === name)?.ord ?? -1;
  const iJp = idx('Japanese');
  const iK = idx('UKanji');
  return apkg.notes.map((n) => ({
    lesson: Number(/genki-L(\d+)/.exec(n.tags.join(' '))?.[1] ?? 99),
    forms: [...formsOf(n.fields[iJp] ?? ''), ...formsOf(n.fields[iK] ?? '')],
    kanji: kanjiOf(stripHtml(n.fields[iK] ?? '')),
  }));
}

/** jisho label like "読L12-II, 会L14" → [{section:'読', lesson:12, part:'II'}, {section:'会', lesson:14, part:''}] */
function jishoLabels(l: string): { section: string; lesson: number; part: string }[] {
  return l
    .split(/[,;]\s*/)
    .map((x) => x.trim())
    .map((x) => {
      const m = /^(会|読|ワークブック読|ワークブック)L?(\d+)?(?:\((\w)\)|-(.+))?$/.exec(x);
      if (!m)
        return {
          section: x === '会G' ? '会' : 'other',
          lesson: x === '会G' ? 0 : -1,
          part: x === '会G' ? 'greetings' : x,
        };
      return { section: m[1] ?? '', lesson: m[2] ? Number(m[2]) : -1, part: m[3] ? `(${m[3]})` : (m[4] ?? '') };
    });
}

const CONTENT_POS = new Set(['名詞', '動詞', '形容詞', '副詞', '連体詞', '感動詞', '接続詞']);

interface Coverage {
  lemmas: number;
  properNouns: number;
  byDeckUpToLesson: number;
  plusGlossary: number;
  plusReadingVocab: number;
  byDeckAnyLesson: number;
  unmatched: number;
  untaughtBareKanji: number;
  untaughtLater: number;
  untaughtNever: number;
  untaughtRubyElsewhere: number;
}

async function buildTokenizer(): Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures>> {
  return new Promise((res, rej) => {
    kuromoji.builder({ dicPath: 'node_modules/kuromoji/dict' }).build((err, tk) => (err ? rej(err) : res(tk)));
  });
}

// ---------- report ----------
async function main(): Promise<void> {
  const { gsr, apkg: apkgPath, out, debug } = parseArgs(process.argv.slice(2));
  const root = join(gsr, 'lessons-3rd');
  const pages = listLessonPages(root);
  const fam = new Map<GsrPage, string>(pages.map((p) => [p, family(p)]));
  const famOf = (p: GsrPage): string => fam.get(p) ?? '';
  const lessons = Array.from({ length: 24 }, (_, i) => i);
  const readings = pages.filter((p) => famOf(p) === 'reading').map(analyseReading);
  const jisho = readJisho(join(gsr, 'resources/javascript/jisho.js'));
  const apkg = apkgPath ? await readApkg(resolve(apkgPath)) : null;

  // kanji curriculum
  const kanjiReadings = new Map<number, Map<string, string>>();
  const kanjiMeanings = new Map<number, Map<string, string>>();
  for (const p of pages) {
    const q = p.quiz?.quizlet;
    if (!q || typeof q !== 'object' || Array.isArray(q)) continue;
    const target = famOf(p) === 'kanji-readings' ? kanjiReadings : famOf(p) === 'kanji-meanings' ? kanjiMeanings : null;
    if (!target) continue;
    const m = target.get(p.lesson) ?? new Map<string, string>();
    for (const [k, v] of Object.entries(q as Record<string, string>)) m.set(k, String(v));
    target.set(p.lesson, m);
  }
  const kanjiLessonOf = new Map<string, number>();
  for (const l of lessons)
    for (const k of kanjiReadings.get(l)?.keys() ?? []) if (!kanjiLessonOf.has(k)) kanjiLessonOf.set(k, l);
  const allKanji = [...kanjiLessonOf.keys()];
  const readingShapes = { both: 0, onOnly: 0, kunOnly: 0, multiOn: 0, multiKun: 0 };
  for (const m of kanjiReadings.values())
    for (const v of m.values()) {
      const [on = '', kun = ''] = v.split('|');
      if (on && kun) readingShapes.both++;
      else if (on) readingShapes.onOnly++;
      else readingShapes.kunOnly++;
      if (/、/.test(on)) readingShapes.multiOn++;
      if (/、/.test(kun)) readingShapes.multiKun++;
    }
  const meaningLangByLesson = lessons
    .filter((l) => kanjiMeanings.has(l))
    .map((l) => ({ l, ...frEnVote([...(kanjiMeanings.get(l)?.values() ?? [])]) }));
  const kanjiMismatch = lessons.filter((l) => {
    const a = [...(kanjiReadings.get(l)?.keys() ?? [])].sort().join('');
    const b = [...(kanjiMeanings.get(l)?.keys() ?? [])].sort().join('');
    return a !== b;
  });
  const kanjiOkurigana = [...kanjiReadings.values()]
    .flatMap((m) => [...m.values()])
    .filter((v) => /[（(]/.test(v)).length;

  // vocab pages
  const vocabEntries = new Map<number, { key: string; def: string }[]>();
  for (const p of pages) {
    if (!['vocab', 'vocab-expressions'].includes(famOf(p)) || p.quiz?.format !== 'vocab') continue;
    const q = p.quiz.quizlet;
    if (!q || typeof q !== 'object' || Array.isArray(q)) continue;
    const list = vocabEntries.get(p.lesson) ?? [];
    for (const [k, v] of Object.entries(q as Record<string, string>)) list.push({ key: k, def: String(v) });
    vocabEntries.set(p.lesson, list);
  }
  const vocabLangByLesson = lessons
    .filter((l) => vocabEntries.has(l))
    .map((l) => ({ l, ...frEnVote((vocabEntries.get(l) ?? []).map((e) => e.def)) }));
  const expressionEntries = pages
    .filter((p) => famOf(p) === 'vocab-expressions' && p.quiz?.format === 'vocab')
    .reduce((s, p) => s + Object.keys(p.quiz?.quizlet ?? {}).length, 0);

  // deck ↔ GSR vocab / jisho cross-checks
  const dw = apkg ? deckWords(apkg) : [];
  const gsrVocabForms = new Map<number, Set<string>>();
  for (const [l, es] of vocabEntries)
    gsrVocabForms.set(l, new Set(es.flatMap((e) => e.key.split('|').flatMap(formsOf))));
  const deckInGsrSameLesson = dw.filter((w) => w.forms.some((f) => gsrVocabForms.get(w.lesson)?.has(f))).length;
  const deckInGsrAnyLesson = dw.filter((w) =>
    w.forms.some((f) => [...gsrVocabForms.values()].some((s) => s.has(f))),
  ).length;

  const jishoParsed = jisho.map((e) => ({ e, labels: jishoLabels(e.l), forms: e.ja.split('|').flatMap(formsOf) }));
  const labelFamily = countBy(
    jishoParsed.flatMap((x) => x.labels),
    (lb) =>
      `${lb.section}${lb.lesson >= 0 ? 'L<n>' : ''}${lb.part ? (lb.part.startsWith('(') ? lb.part : `-${lb.part.replace(/\d+/g, '<n>')}`) : ''}`,
  );
  const jishoConv = new Map<number, Set<string>>();
  const jishoConvE = new Map<number, Set<string>>();
  const jishoRead = new Map<number, Set<string>>();
  const jishoKanjiTable = new Map<number, Set<string>>();
  for (const x of jishoParsed)
    for (const lb of x.labels) {
      const target =
        lb.section === '会'
          ? lb.part === '(e)'
            ? jishoConvE
            : jishoConv
          : lb.section === '読' && /^(I|II|III)$/.test(lb.part)
            ? jishoRead
            : lb.section === '読' && lb.part === '漢字表'
              ? jishoKanjiTable
              : null;
      if (!target || lb.lesson < 0) continue;
      const s = target.get(lb.lesson) ?? new Set<string>();
      for (const f of x.forms) s.add(f);
      target.set(lb.lesson, s);
    }
  const deckInJishoSame = dw.filter((w) =>
    w.forms.some((f) => jishoConv.get(w.lesson)?.has(f) || jishoConvE.get(w.lesson)?.has(f)),
  ).length;
  const jishoEnLang = frEnVote(jisho.map((e) => e.en));
  const deckInJishoEAny = dw.filter((w) => w.forms.some((f) => jishoConvE.get(w.lesson)?.has(f))).length;
  const jishoEOnly = jishoParsed.filter(
    (x) => x.labels.some((lb) => lb.part === '(e)') && !dw.some((w) => w.forms.some((f) => x.forms.includes(f))),
  ).length;
  const jishoETotal = jishoParsed.filter((x) => x.labels.some((lb) => lb.part === '(e)')).length;
  const deckKanji = new Set(dw.flatMap((w) => w.kanji));
  const deckKanjiInCurr = [...deckKanji].filter((k) => kanjiLessonOf.has(k)).length;
  const deckWithKanji = dw.filter((w) => w.kanji.length > 0);
  const deckAllCurr = deckWithKanji.filter((w) => w.kanji.every((k) => kanjiLessonOf.has(k))).length;
  const deckTaughtByOwnLesson = deckWithKanji.filter((w) =>
    w.kanji.every((k) => (kanjiLessonOf.get(k) ?? 99) <= w.lesson),
  ).length;
  const curriculumInDeck = allKanji.filter((k) => deckKanji.has(k)).length;
  const jishoReadCount = lessons.map((l) => jishoRead.get(l)?.size ?? 0);

  // grammar pages
  const grammarPages = pages.filter((p) => famOf(p) === 'grammar');
  const grammarStats = lessons.map((l) => {
    const gp = grammarPages.filter((p) => p.lesson === l);
    let mcq = 0;
    let fill = 0;
    for (const p of gp) {
      const q = p.quiz?.quizlet;
      if (Array.isArray(q)) {
        for (const variant of q) {
          if (Array.isArray(variant))
            mcq += variant.filter((x) => typeof x === 'object' && x !== null && 'answers' in x).length;
          else if (typeof variant === 'string') fill += blanksOf(variant).length;
        }
        if (!Array.isArray(q[0])) mcq += q.filter((x) => typeof x === 'object' && x !== null && 'answers' in x).length;
      } else if (typeof q === 'string') fill += blanksOf(q).length;
    }
    return { l, pages: gp.length, mcq, fill, getAlts: gp.filter((p) => p.usesGetAlts).length };
  });
  const griIds = new Set(
    grammarPages.flatMap((p) => [...p.source.matchAll(/!GRI\|[^|]*\|([a-z0-9-]+)/g)].map((m) => m[1] ?? '')),
  );
  const gIndexIds = (() => {
    const p = join(root, 'appendix/grammar-index/index.html');
    if (!existsSync(p)) return [] as string[];
    return [...readFileSync(p, 'utf8').matchAll(/<h3 id="(l\d+-p\d+)"/g)].map((m) => m[1] ?? '');
  })();

  // language of page-specific instructions
  const langByFamily = new Map<string, Map<string, number>>();
  for (const p of pages) {
    const f = famOf(p);
    const raw = infoString(p).replace(/\[Genki\.lang\.[^\]]*\]/g, '');
    const lang = raw.trim() ? guessLatinLanguage(raw) : 'shared Genki.lang string';
    const m = langByFamily.get(f) ?? new Map<string, number>();
    m.set(lang, (m.get(lang) ?? 0) + 1);
    langByFamily.set(f, m);
  }

  // R8 feasibility estimate
  const tokenizer = await buildTokenizer();
  const coverage = new Map<ReadingInfo, Coverage>();
  if (apkg) {
    for (const r of readings) {
      const L = r.page.lesson;
      const deckUpTo = new Set(dw.filter((w) => w.lesson <= L).flatMap((w) => w.forms));
      const deckAll = new Set(dw.flatMap((w) => w.forms));
      const gloss = new Set(r.glossaryWords.flatMap(formsOf));
      const readVocab = new Set(
        lessons.filter((l) => l <= L).flatMap((l) => [...(jishoRead.get(l) ?? []), ...(jishoKanjiTable.get(l) ?? [])]),
      );
      const text = stripHtml(r.passageHtml);
      const tokens = tokenizer.tokenize(text);
      const lemmas = new Map<string, string[]>();
      let proper = 0;
      const properSeen = new Set<string>();
      for (const t of tokens) {
        if (!CONTENT_POS.has(t.pos)) continue;
        if (['数', '非自立', '接尾'].includes(t.pos_detail_1)) continue;
        if (t.pos === '動詞' && t.pos_detail_1 === '非自立') continue;
        if (t.pos_detail_1 === '固有名詞') {
          if (!properSeen.has(t.surface_form)) proper++;
          properSeen.add(t.surface_form);
          continue;
        }
        const base = t.basic_form === '*' ? t.surface_form : t.basic_form;
        if (!RE_JAPANESE.test(base)) continue; // ASCII, symbols, e-mail addresses
        const keys = [base, katakanaToHiragana(base)];
        if (t.surface_form === base && t.reading) keys.push(katakanaToHiragana(t.reading));
        lemmas.set(base, keys);
      }
      const hit = (keys: string[], s: Set<string>): boolean => keys.some((k) => s.has(k));
      let a = 0;
      let b = 0;
      let c = 0;
      let d = 0;
      for (const keys of lemmas.values()) {
        const inDeck = hit(keys, deckUpTo);
        const inGloss = hit(keys, gloss);
        const inRead = hit(keys, readVocab);
        if (inDeck) a++;
        if (inDeck || inGloss) b++;
        if (inDeck || inGloss || inRead) c++;
        if (hit(keys, deckAll)) d++;
      }
      const taughtUpTo = new Set(allKanji.filter((k) => (kanjiLessonOf.get(k) ?? 99) <= L));
      const untaught = [...new Set(r.kanjiOutside.filter((k) => !taughtUpTo.has(k)))];
      const rubySet = new Set(r.kanjiInside);
      if (debug) {
        const um = [...lemmas.entries()]
          .filter(([, keys]) => !hit(keys, deckUpTo) && !hit(keys, gloss) && !hit(keys, readVocab))
          .map(([k]) => k);
        console.log(
          `[debug] L${L} ${r.page.slug} unmatched: ${um.join(' ')} | untaught bare kanji: ${untaught.join('')}`,
        );
      }
      coverage.set(r, {
        lemmas: lemmas.size,
        properNouns: proper,
        byDeckUpToLesson: a,
        plusGlossary: b,
        plusReadingVocab: c,
        byDeckAnyLesson: d,
        unmatched: lemmas.size - c,
        untaughtBareKanji: untaught.length,
        untaughtLater: untaught.filter((k) => kanjiLessonOf.has(k)).length,
        untaughtNever: untaught.filter((k) => !kanjiLessonOf.has(k)).length,
        untaughtRubyElsewhere: untaught.filter((k) => rubySet.has(k)).length,
      });
    }
  }

  // ================= render =================
  const o: string[] = [];
  const p = (...l: string[]): void => {
    o.push(...l);
  };
  const famCounts = countBy(pages, famOf);
  const readingLessons = [...new Set(readings.map((r) => r.page.lesson))].sort((x, y) => x - y);
  const totalBlanks = readings.reduce((s, r) => s + r.blanks.length, 0);
  const answerKindsAll = new Map<string, number>();
  for (const r of readings) for (const [k, v] of r.answerKinds) answerKindsAll.set(k, (answerKindsAll.get(k) ?? 0) + v);
  const cov = [...coverage.values()];
  const sum = (f: (c: Coverage) => number): number => cov.reduce((s, c) => s + f(c), 0);
  const zeroUnmatchedDeckOnly = cov.filter((c) => c.byDeckUpToLesson === c.lemmas).length;
  const zeroUnmatchedAll = cov.filter((c) => c.unmatched === 0).length;
  const zeroBareKanji = cov.filter((c) => c.untaughtBareKanji === 0).length;
  const jpLens = readings.flatMap((r) => r.jpAnswerLens);
  const lenBuckets = [
    ['1–5 chars (word, name, time)', jpLens.filter((n) => n <= 5).length],
    ['6–15 chars (phrase / short sentence)', jpLens.filter((n) => n > 5 && n <= 15).length],
    ['16+ chars (full sentence)', jpLens.filter((n) => n > 15).length],
  ] as const;
  const kindCount = (k: string): number => answerKindsAll.get(k) ?? 0;
  const englishBlanks = kindCount('english (latin)');
  const letterBlanks = kindCount('letter choice (a-d)') + kindCount('O/X (true/false)');
  const jpBlanks = kindCount('japanese');
  const langRange = (rows: { l: number; verdict: string }[]): string => {
    const groups: { verdict: string; from: number; to: number }[] = [];
    for (const r of rows) {
      const g = groups[groups.length - 1];
      if (g && g.verdict === r.verdict) g.to = r.l;
      else groups.push({ verdict: r.verdict, from: r.l, to: r.l });
    }
    return groups.map((g) => `L${g.from}${g.to !== g.from ? `–L${g.to}` : ''}: ${g.verdict}`).join('; ');
  };
  const untaughtPages = cov.filter((c) => c.untaughtBareKanji > 0).length;

  p(
    '# Discovery report: Genki Study Resources (FR fork, 3rd edition)',
    '',
    `> Generated by \`tools/inspect-gsr.ts\` (\`npm run inspect-gsr\`). Input: \`content-src/gsr/lessons-3rd/\` (${pages.length} exercise pages, lessons 0–23)${apkg ? ' and the deck for cross-checks' : ''}.`,
    '> This file is committed: only counts, paths, textbook page numbers, code identifiers and synthetic examples. No passage,',
    '> question, gloss or word list is reproduced. Reading pages are referred to by path, never by title.',
    '',
    '## 1. Key facts',
    '',
    `- Every exercise page is \`lessons-3rd/lesson-<N>/<slug>/index.html\` with one inline script calling \`Genki.generateQuiz({...})\` (a JS object literal; ${pages.filter((p) => /\(function/.test(p.source)).length} pages wrap it in an IIFE). All ${pages.length} pages evaluate in a sandbox with a stub \`Genki\` (${pages.filter((p) => p.evalError).length} failures).`,
    `- **${readings.length} reading pages** (title "Reading Exercice: …", slug \`literacy-<n>\`) in **${readingLessons.length} lessons: ${readingLessons.map((l) => `L${l}`).join(', ')}**. Lesson 0 has none. ${readings.filter((r) => r.page.lesson <= 2).length} of them (L1–L2) are kana-only.`,
    `- All reading pages are **type \`fill\`** (typed answers, no MCQ). ${totalBlanks} blanks in total; answer kinds: ${sortedEntries(
      answerKindsAll,
    )
      .map(([k, v]) => `${k} ${v}`)
      .join(
        ', ',
      )}. So **${pct(jpBlanks, totalBlanks)} expect Japanese** (often a whole sentence: ${lenBuckets[2][1]} of ${jpLens.length} Japanese answers are 16+ characters), **${pct(letterBlanks, totalBlanks)} a letter** (picture/option choice typed as a letter), and only **${pct(englishBlanks, totalBlanks)} English** free text (${readings.filter((r) => (r.answerKinds.get('english (latin)') ?? 0) > 0).length} pages; ${readings.filter((r) => r.selfCheckNote).length} page explicitly says to self-check). Questions/instructions are English.`,
    `- Furigana is \`<ruby>base<rt>reading</rt></ruby>\` (word-level). In passages, ruby marks kanji the learner is not expected to know, usually **on the first occurrence only**: ${zeroBareKanji}/${readings.length} pages print only taught kanji bare; in the other ${untaughtPages}, ${sum((c) => c.untaughtRubyElsewhere)} of ${sum((c) => c.untaughtBareKanji)} untaught bare kanji carry ruby at another occurrence in the same passage.`,
    `- **Kanji curriculum is available:** per-lesson kanji pages (\`format: 'kanji'\`) for L${Math.min(...kanjiReadings.keys())}–L${Math.max(...kanjiReadings.keys())}, **${allKanji.length} kanji** in Genki order, readings as \`"on1、on2|kun1、kun2"\` (hiragana), meanings partly translated (${langRange(meaningLangByLesson)}).`,
    `- **Vocabulary lists per lesson** exist (vocab pages; definitions ${langRange(vocabLangByLesson)}) and an **English dictionary** \`resources/javascript/jisho.js\` (${jisho.length} entries) labelling each word with its Genki lesson and section, including the Reading-and-Writing vocabulary (\`読L<n>-I/II/III\`) and the "Useful Expressions" lists (\`会L<n>(e)\`) that the deck does not contain.`,
    `- **Grammar exercises exist:** ${grammarPages.length} grammar pages, mostly \`format: 'practice'\` with an MCQ variant and a typed variant per grammar point.`,
    `- **Language:** the fork is **partly translated**: shared instructions (\`Genki.lang\`) are French; kanji meanings and vocab definitions are French for Genki I and mostly still English for Genki II; reading pages, grammar pages and most page-specific instructions are English (upstream text). jisho.js is English. Japanese-language section instructions appear in Genki II readings.`,
    '',
    '## 2. Page families',
    '',
    mdTable(
      ['Family', 'Pages', 'Typical slug', 'Typical `type`', 'Lessons'],
      sortedEntries(famCounts).map(([f, c]) => {
        const ps = pages.filter((x) => famOf(x) === f);
        return [
          f,
          c,
          [...new Set(ps.map((x) => x.slug.replace(/-\d+$/, '-<n>')))].slice(0, 3).join(', '),
          sortedEntries(countBy(ps, typeStr))[0]?.[0] ?? '-',
          (() => {
            const ls = [...new Set(ps.map((x) => x.lesson))].sort((x, y) => x - y);
            return ls.length > 3 ? `L${ls[0]}–L${ls[ls.length - 1]} (${ls.length})` : ls.map((x) => `L${x}`).join(', ');
          })(),
        ];
      }),
    ),
    '',
    'Family is derived from the slug and the title prefix. `literacy-<n>` pages mix kanji drills, kanji vocabulary, and the reading exercise (usually the last `literacy-<n>` of the lesson). `literacy-wb-<n>` are workbook kanji writing/usage drills, not readings.',
    '',
    '## 3. Anatomy of an exercise page and the `Genki.generateQuiz` call',
    '',
    '```html',
    '<head> … <meta name="description" content="(English instructions)"> <meta name="keywords" content="Genki I, Reading and Writing, page 307, problem II, …"> …',
    '<div id="quiz-zone"></div>            <!-- filled by genki.js -->',
    '<script src="…/exercises/3rd-ed.min.js"></script> <script src="…/genki.min.js"></script> …',
    '<script>Genki.generateQuiz({',
    "  format : 'vocab' | 'kanji' | 'kana' | 'numbers' | 'practice' | 'hirakata',   // optional; enables type conversion",
    "  type   : 'fill' | 'multi' | 'drag' | 'kana' | 'writing' | 'stroke' | 'drawing' | [ …variants ],",
    '  info   : string | string[],           // instructions, one per variant; often Genki.lang.<key>',
    '  quizlet: …,                           // shape depends on type/format (below)',
    '  readings?: true, meanings?: true,     // kanji pages',
    '  columns?, questionsAlignLeft?, …',
    '});</script>',
    '```',
    '',
    `The \`keywords\` meta gives the **textbook page and problem number** (e.g. "page 307, problem II") on ${pages.filter((x) => /page \d+/.test(x.keywords)).length}/${pages.length} pages — useful as a stable reference to the book.`,
    '',
    'When `type` is an array, the user picks a variant in a modal, and `generateQuiz` converts `quizlet` to that variant:',
    '',
    '| `format` | `quizlet` shape | Converted to |',
    '| --- | --- | --- |',
    "| `vocab` / `numbers` | object `{ 'kanji\\|kana' or 'kana' : 'definition' }` | `multi` (4 options: the answer + 3 random other definitions, never identical), `writing`, `fill` (typed Japanese from the definition), `drag` |",
    "| `kanji` | object `{ '<kanji>' : 'on1、on2\\|kun1、kun2' }` (readings) or `{ '<kanji>' : 'meaning' }` (meanings) | `multi` or `drag`; readings are shown with ▶ on'yomi / ▷ kun'yomi markers |",
    "| `kana` | object of rows `{ row: { 'あ' : 'a', … } }`, plus `chart` for fill | `kana` (drag), `multi`, `fill`, `writing` |",
    '| `practice` | array `[ multiVariant[], fillVariantString ]` (hand-written per variant) | picks index = chosen variant |',
    '| `hirakata` | array of per-variant quizlets | picks index |',
    '',
    'Shapes per `type` once resolved:',
    "- `multi`: `[{ question: html, answers: ['A<correct>', '<wrong>', …] }]` — the correct option is prefixed `A`; a wrong option that genuinely starts with \"A\" is prefixed `!`. Options are shuffled. An item `{ text: html }` is a read-only block with a NEXT button (excluded from the score).",
    '- `fill`: one HTML string with inline `{…}` blanks (syntax in §4). Directives in braces: `{!IMG|file|alt}`, `{!AUDIO|track}`, `{!PLAY|track|seconds}`, `{!GRI|label|grammar-id}` (link into the grammar index).',
    '- `drag`: object `{ question : answer }` (drag-and-drop matching). `stroke` / `drawing`: `[{ kanji, order }]` stroke-order canvases.',
    '',
    '## 4. The `{answer|alt}` blank syntax and answer checking',
    '',
    'From `genki.js` (fill-in-the-blanks branch and `Genki.check.answers`):',
    '',
    '```',
    '{ANSWER}                         one accepted answer',
    '{ANSWER|HINT}                    HINT is displayed next to the field (not accepted)',
    '{ANSWER|HINT|furigana}           HINT is shown as furigana to help reading (not accepted)',
    '{ANSWER|ANSWER2|answer}          last segment = flag; with flag "answer" every earlier segment is accepted',
    '{A1|A2|A3|…|A10|answer}          up to 10 accepted answers',
    '{ANSWER||width:200}              flag may carry options separated by ";": width:N, placeholder:TEXT, hint:TEXT',
    '{A1|A2|answer;hint:TEXT}         accepted alternates plus a visible hint',
    'ANSWER may contain %(x/y/z)      one group of alternatives inside an answer: "%(x/y)z" accepts "xz" and "yz";',
    '                                 an empty alternative ("%(x/)z") makes the part optional',
    '```',
    '',
    'Synthetic example: `{ねこ|猫|answer}` accepts "ねこ" or "猫"; `{%(あの/この/)いぬ}` accepts "あのいぬ", "このいぬ", "いぬ".',
    '',
    'Checking (`Genki.check.answers`): both the typed value and each answer are normalised by **full-width ASCII → half-width (U+FF01–FF5E), lower-case, removal of `。` and `、`, newlines and surrounding spaces**, then compared for **exact equality**. Only the **first** `%(…)` group of an answer is expanded. There is **no** kana/kanji equivalence, no katakana↔hiragana folding, no NFKC beyond the ASCII range, no fuzzy matching. Wrong fields show the expected answer(s) after checking; the whole page is checked at once.',
    '',
    `In the reading pages: ${readings.reduce((s, r) => s + r.usesAltSyntax, 0)} of ${totalBlanks} blanks use alternates (\`|answer\` or \`%()\`), ${readings.filter((r) => r.page.usesGetAlts).length} reading pages use \`getAlts\`. Alternates and \`getAlts\` are used far more on grammar/workbook pages (${pages.filter((x) => x.usesGetAlts).length} pages in total).`,
    '',
    '## 5. `Genki.getAlts(str, alt, arrayOnly)`',
    '',
    'Source: `resources/javascript/genki.js` (~line 2734). Purpose: accept every mix of kanji and kana spellings in a typed answer.',
    '',
    '1. `subs = alt.split("|")`; `n = subs.length` (must equal the number of `{…}` groups in `str`).',
    "2. For each `i` in `0 … 2^n − 1`: replace the k-th `{…}` group (k = 0 … n−1, left to right) by `subs[k]` if bit `(n − 1 − k)` of `i` is set, otherwise by the group's own text (braces removed).",
    '3. Collect all 2^n strings (duplicates possible, none removed). `i = 0` is the all-original form; `i = 2^n − 1` is the all-substituted form.',
    '4. Return the array if `arrayOnly`, else the string `"%(" + results.join("/") + ")|"`, which is spliced into a blank as one alternative group, typically as `{<kana answer>|<kanji answer>|` followed by the getAlts output and `answer}`, so the alternative group becomes one more accepted answer.',
    '',
    (() => {
      const ex = getAlts('{犬}が{好}き', 'いぬ|す', true);
      return `Synthetic example: \`getAlts('{犬}が{好}き', 'いぬ|す', true)\` → ${Array.isArray(ex) ? ex.map((x) => `"${x}"`).join(', ') : ex} (4 = 2² forms). Ported 1:1 in \`tools/lib/gsr.ts\` (\`getAlts\`), so the build tool can expand accepted answers ahead of time.`;
    })(),
    '',
    '## 6. Reading pages by lesson',
    '',
    mdTable(
      [
        'Lesson',
        'Page',
        'Book p.',
        'Passage found via',
        'Blocks',
        'JP chars',
        '<ruby>',
        'Bare kanji (distinct)',
        'Glossary entries',
        'Images',
        'Blanks',
        'Answer kinds',
        'Prompt lang',
        'Self-check note',
        'JP instructions',
      ],
      readings.map((r) => [
        `L${r.page.lesson}`,
        r.page.slug,
        r.textbookPage,
        r.passageMethod,
        r.passageBlocks,
        r.jpChars,
        r.rubyCount,
        new Set(r.kanjiOutside).size,
        r.glossaryWords.length,
        r.images,
        r.blanks.length,
        sortedEntries(r.answerKinds)
          .map(([k, v]) => `${k.replace(/ \(.*\)/, '')} ${v}`)
          .join(', '),
        r.promptLang,
        r.selfCheckNote ? 'yes' : '',
        r.jpInstructions ? 'yes' : '',
      ]),
    ),
    '',
    'Per lesson: ' +
      lessons.map((l) => `L${l}: ${readings.filter((r) => r.page.lesson === l).length}`).join(', ') +
      '.',
    '',
    `Structure of a typical reading page (\`type: 'fill'\`): \`info\` = English instructions; \`quizlet\` = HTML string containing (1) optionally a Japanese section heading \`<p class="sectionDesc3rd">\` (Genki II), (2) one or more passages in \`<div|p class="sub-section text-passage">\` (Genki II passages often have an \`<h3>\` heading per part), (3) optionally a glossary \`<div class="vocab-key">\` listing passage-specific words with ruby and an English gloss, (4) problems in \`<div class="count-problems">\` / \`<div class="problem">\` with \`{…}\` blanks, (5) often a note that answers are free-form. ${readings.filter((r) => r.passageMethod !== 'text-passage').length} pages do not use \`text-passage\` (kana self-introduction bubbles, a picture-matching page, a graph/bulletin page where part of the text is an image: ${readings.filter((r) => r.images > 0).length} pages contain \`{!IMG}\`). ${readings.filter((r) => r.vertical).length} use vertical text.`,
    '',
    '### 6.1 Furigana / ruby markup',
    '',
    `- Markup is always \`<ruby>BASE<rt>READING</rt></ruby>\`, BASE may span several kanji (word-level ruby). ${readings.reduce((s, r) => s + r.rubyCount, 0)} ruby groups in passages; ${readings.reduce((s, r) => s + r.kanjiInside.length, 0)} kanji occurrences under ruby vs ${readings.reduce((s, r) => s + r.kanjiOutside.length, 0)} bare.`,
    '- Convention (checked in §11): kanji taught in the current or earlier lessons are printed **without** ruby; kanji not yet taught get ruby. Ruby is typically given only at the first occurrence; later occurrences are bare. So "exempt" must mean "kanji that carry ruby anywhere in the passage", not "this occurrence has ruby".',
    '- Glossary (`vocab-key`) entries are `<ruby>word<rt>reading</rt></ruby>　English gloss` separated by `<br>` in one or two columns.',
    '- Some blanks carry a reading aid via the `furigana` flag. Kanji/vocab exercise keys use `kanji|kana` instead of ruby.',
    '',
    '### 6.2 Question types present',
    '',
    `- Reading pages: **typed only** (\`fill\`). Answer kinds over all ${totalBlanks} blanks: ${sortedEntries(
      answerKindsAll,
    )
      .map(([k, v]) => `${k}: ${v} (${pct(v, totalBlanks)})`)
      .join('; ')}.`,
    `- Length of the ${jpLens.length} Japanese answers (first accepted form): ${lenBuckets.map(([k, v]) => `${k}: ${v}`).join('; ')}. Long answers are sentences built from the passage; GSR supplies alternates for most of them (\`|answer\` and \`getAlts\` kanji/kana mixes), but exact-match grading of free sentences stays brittle.`,
    '- "english" answers are English phrases or sentences (comprehension in English), "letter choice" answers pick a picture or listed option by its letter, "O/X" are true/false marks, "numeric" are times/prices typed as digits, "no answer" blanks are free inputs with no expected value.',
    `- No reading page uses \`multi\`. Prompts are mostly English (${readings.filter((r) => r.promptLang === 'en').length}/${readings.length} pages detected as English), with Japanese section instructions in ${readings.filter((r) => r.jpInstructions).length} Genki II pages.`,
    '- Elsewhere in GSR: `multi` (vocab, kanji, grammar, culture), `drag`, `writing`, `stroke`, `drawing`, `kana`.',
    '',
    '## 7. Kanji curriculum (lesson-number source for the Kanjis category)',
    '',
    mdTable(
      ['Lesson', 'Kanji (readings page)', 'Kanji (meanings page)'],
      lessons
        .filter((l) => kanjiReadings.has(l) || kanjiMeanings.has(l))
        .map((l) => [`L${l}`, kanjiReadings.get(l)?.size ?? 0, kanjiMeanings.get(l)?.size ?? 0]),
    ),
    '',
    `- Total **${allKanji.length} distinct kanji** in L3–L23 (Genki 3rd ed.). Lessons where the readings and meanings pages list different kanji: ${kanjiMismatch.length ? kanjiMismatch.map((l) => `L${l}`).join(', ') : 'none'}.`,
    `- Readings value shape: \`"<on'yomi list>|<kun'yomi list>"\`, lists separated by \`、\`, all in **hiragana** (on'yomi not in katakana). Both on and kun: ${readingShapes.both}; on only: ${readingShapes.onOnly}; kun only: ${readingShapes.kunOnly}; several on: ${readingShapes.multiOn}; several kun: ${readingShapes.multiKun}; ${kanjiOkurigana} values contain parentheses. Kun'yomi are given **without okurigana** (the stem only). Genki lists only the readings taught in the book, including sound-change variants (small っ, voiced forms).`,
    apkg
      ? `- Deck vs curriculum: the deck's written forms use ${deckKanji.size} distinct kanji, of which ${deckKanjiInCurr} are in the Genki curriculum; ${curriculumInDeck}/${allKanji.length} curriculum kanji occur in some deck spelling. Of ${deckWithKanji.length} deck words with a kanji spelling, ${deckAllCurr} use only curriculum kanji (the rest can never be shown fully in "taught" kanji), and only ${deckTaughtByOwnLesson} have all their kanji taught by the word's own lesson. → With the Q8 default, most words would be displayed in kana when first learned.`
      : '',
    `- Meanings value shape: short gloss, several senses separated by \`,\` or \`;\`. Language by lesson (vote over French/English markers; spot-checked manually): ${langRange(meaningLangByLesson)}. The French fork translated Genki I and left most of Genki II in English, so neither language is consistent. Complete English meanings must come from elsewhere (the upstream English GSR repository has the same files; or KANJIDIC2).`,
    `- "Kanji Vocabulaire" pages (\`kanji-vocab\`, ${famCounts.get('kanji-vocab') ?? 0} pages) list example words per kanji (key \`word|kana\`; definition French or English depending on the lesson, as above), grouped by a \`// <kanji>\` comment. These are the textbook kanji-table words (\`読L<n>-漢字表\` in jisho.js, English there).`,
    '',
    '## 8. Vocabulary sources (lesson-number fallback)',
    '',
    `### 8.1 Vocab pages (\`lesson-<N>/vocab-<n>\`)`,
    '',
    `${[...vocabEntries.values()].flat().length} entries over ${vocabEntries.size} lessons, key \`kanji|kana\` or \`kana\`. Definition language by lesson: ${langRange(vocabLangByLesson)}. Includes ${famCounts.get('vocab-expressions') ?? 0} "Useful Expressions" pages (${expressionEntries} entries).`,
    '',
    apkg
      ? `Cross-check with the deck: ${deckInGsrSameLesson}/${dw.length} deck notes (${pct(deckInGsrSameLesson, dw.length)}) are found in the GSR vocab pages of the **same** lesson; ${deckInGsrAnyLesson}/${dw.length} in any lesson. → Usable as a lesson-number fallback/sanity check, but the deck's own \`genki-LNN\` tags are complete, so it is not needed.`
      : '(deck not available for cross-check)',
    '',
    '### 8.2 `resources/javascript/jisho.js` (English Genki dictionary)',
    '',
    `- ${jisho.length} entries \`{ ja: 'word|kana', en: 'English', v?: verb class, l: 'label' }\`. Definitions: ${jishoEnLang.verdict} (${jishoEnLang.en} English-marked vs ${jishoEnLang.fr} French-marked values; not translated in the fork).`,
    '- Label families (lesson numbers replaced by `<n>`; an entry may carry several labels):',
    '',
    mdTable(
      ['Label', 'Occurrences', 'Meaning (inferred)'],
      sortedEntries(labelFamily)
        .slice(0, 14)
        .map(([k, v]) => [k, v, labelMeaning(k)]),
    ),
    '',
    apkg
      ? `- Cross-check: ${deckInJishoSame}/${dw.length} deck notes (${pct(deckInJishoSame, dw.length)}) match a \`会L<same lesson>\` entry → the deck **is** the main lesson vocabulary list. Only ${deckInJishoEAny} deck notes match a \`会L<n>(e)\` (Useful Expressions) entry; ${jishoEOnly} of ${jishoETotal} \`(e)\` entries are **not in the deck**. Reading-section vocabulary (\`読L<n>-I/II/III\`, distinct forms per lesson): ${jishoReadCount
          .map((c, l) => (c ? `L${l}: ${c}` : ''))
          .filter(Boolean)
          .join(', ')} — **not in the deck** either.`
      : '',
    '',
    '## 9. Grammar exercises',
    '',
    mdTable(
      ['Lesson', 'Grammar pages', 'MCQ questions', 'Typed blanks', 'Pages using getAlts'],
      grammarStats.filter((g) => g.pages > 0).map((g) => [`L${g.l}`, g.pages, g.mcq, g.fill, g.getAlts]),
    ),
    '',
    `- ${grammarPages.length} pages; ${grammarPages.filter((x) => x.quiz?.format === 'practice').length} are \`format: 'practice'\` with \`type: ['multi', 'fill']\`: the same cues authored twice — an MCQ variant (4 hand-written options: one correct, three plausible wrong conjugations/particles/word orders) and a typed variant (\`{…}\` blanks, alternates via \`getAlts\`).`,
    `- Cue shape (synthetic): question \`"ねこ／みる"\` → correct option \`"Aねこをみます。"\`, wrong options with a wrong particle, wrong conjugation or wrong order.`,
    `- Grammar points: pages link to ${griIds.size} grammar-index ids (\`{!GRI|label|l<lesson>-p<n>}\`); the grammar index (\`lessons-3rd/appendix/grammar-index\`) has ${gIndexIds.length} grammar-point sections (\`<h3 id="l<n>-p<nn>">\`) written by GSR contributors (explanations, not exercises).`,
    '- Instructions on grammar pages are English. A grammar item could be "one GSR grammar page = one item" or "one cue = one item"; both are MCQ-ready.',
    '',
    '## 10. Language of the fork',
    '',
    mdTable(
      ['Family', 'Instruction language (page-specific `info`)'],
      [...langByFamily.entries()]
        .sort((x, y) => x[0].localeCompare(y[0]))
        .map(([f, m]) => [
          f,
          sortedEntries(m)
            .map(([k, v]) => `${k} ${v}`)
            .join(', '),
        ]),
    ),
    '',
    '- `Genki.lang` (shared instructions, button labels) is French with Japanese spans; titles mix French prefixes ("Exercices sur les Kanjis", "Vocabulaire", "Leçon") with English remainders.',
    '- Kanji meanings and vocab definitions: French (Genki I) / English (most of Genki II). jisho.js: English. Reading passages: Japanese; reading questions: English; reading answers: mostly Japanese or letters. Grammar: English instructions, Japanese answers.',
    "- The app UI is English (D5), so nothing French may be shown: the fork's kanji meanings and vocab definitions cannot be used as-is; reading and grammar pages can.",
    '',
    '## 11. R8 feasibility estimate ("a reading must not use unseen kanji or vocabulary")',
    '',
    apkg
      ? [
          'Method: passage text (blanks and glossary removed) tokenised with kuromoji 0.1.2 (IPADIC); content lemmas = Japanese-script nouns, verbs, adjectives, adverbs, adnominals, interjections, conjunctions, excluding numbers, suffixes, dependent words and proper nouns (counted separately). A lemma counts as known if its dictionary form or kana reading matches a deck form (kana or kanji, with/without optional parts). Kanji check: bare (non-ruby) kanji not in the GSR kanji curriculum up to that lesson.',
          '',
          mdTable(
            [
              'Lesson',
              'Page',
              'Content lemmas',
              'Proper nouns',
              'Known by deck ≤ L',
              '+ passage glossary',
              '+ R&W vocab ≤ L (jisho 読L)',
              'Unmatched',
              'Known by deck (any lesson)',
              'Bare kanji not yet taught',
            ],
            readings.map((r) => {
              const c = coverage.get(r);
              return c
                ? [
                    `L${r.page.lesson}`,
                    r.page.slug,
                    c.lemmas,
                    c.properNouns,
                    `${c.byDeckUpToLesson} (${pct(c.byDeckUpToLesson, c.lemmas)})`,
                    c.plusGlossary,
                    c.plusReadingVocab,
                    c.unmatched,
                    c.byDeckAnyLesson,
                    c.untaughtBareKanji,
                  ]
                : [`L${r.page.lesson}`, r.page.slug, '-', '-', '-', '-', '-', '-', '-', '-'];
            }),
          ),
          '',
          `Totals: ${sum((c) => c.lemmas)} distinct-per-reading lemmas; deck ≤ L covers ${pct(
            sum((c) => c.byDeckUpToLesson),
            sum((c) => c.lemmas),
          )}; + glossary ${pct(
            sum((c) => c.plusGlossary),
            sum((c) => c.lemmas),
          )}; + Reading-and-Writing vocabulary (jisho \`読L<n>-I/II/III\` and \`読L<n>-漢字表\`) ${pct(
            sum((c) => c.plusReadingVocab),
            sum((c) => c.lemmas),
          )}.`,
          '',
          `- Readings with **every** content lemma in the deck (≤ lesson): **${zeroUnmatchedDeckOnly}/${readings.length}**. With glossary + reading vocabulary also counted as "seen": **${zeroUnmatchedAll}/${readings.length}**.`,
          `- Readings whose bare kanji are all taught by their lesson: ${zeroBareKanji}/${readings.length}. The other ${untaughtPages} pages print ${sum((c) => c.untaughtBareKanji)} distinct untaught kanji bare: ${sum((c) => c.untaughtNever)} are **never taught in Genki**, ${sum((c) => c.untaughtLater)} are taught in a later lesson; ${sum((c) => c.untaughtRubyElsewhere)} of them carry ruby at another occurrence in the same passage (furigana on first occurrence), leaving ${sum((c) => c.untaughtBareKanji - c.untaughtRubyElsewhere)} that never carry ruby.`,
          '- **The coverage figures are a lower bound.** Inspection of the unmatched lemmas (run `npm run inspect-gsr -- --debug`; console only) shows mostly tokenizer artefacts: all-hiragana passages (L1–L5) are mis-segmented by kuromoji, number+counter compounds (months, times) are not split, single-kanji words of the kanji tables, katakana loanwords and names written in katakana, and kana vs kanji spelling differences. Genuinely unseen words are a minority. Any build-time check needs an overrides file and a per-reading report (PLAN.md §7).',
          '- **Conclusion:** a strict word-by-word R8 against the deck alone would lock every reading. A workable rule treats kanji that carry ruby anywhere in the passage, the passage glossary and proper nouns as allowed, counts the Reading-and-Writing vocabulary as part of the lesson, and unlocks per lesson (or per reading with a tolerance), with manual overrides.',
        ].join('\n')
      : '(deck not available — skipped)',
    '',
    '## 12. Findings that need a product decision',
    '',
    `1. **How are reading answers graded? (R9, Q9)** All reading questions are typed, as R9 assumes, but the answers are of four kinds: Japanese (${pct(jpBlanks, totalBlanks)}, ${lenBuckets[2][1]} of them full sentences), a letter choice (${pct(letterBlanks, totalBlanks)}), English free text (${pct(englishBlanks, totalBlanks)}) and a few numbers or ungraded inputs. Exact matching (even with GSR's alternates and our normalisation) will reject many correct sentence answers. Options: (a) auto-grade short answers (words, names, letters, numbers), and for sentence/English answers show the reference answer and let the learner **self-mark** right/wrong; (b) auto-grade everything with GSR's alternates only; (c) self-mark everything. Recommendation: (a).`,
    '2. **What does "no unseen word or kanji" (R8) mean in practice?** The strict version is infeasible (§11). Proposed rule: reading N unlocks when all kanji of the passage that never carry ruby there are learned in Kanjis **and** the Lessons vocabulary of lessons ≤ N is learned (or ≥ X % of it); ruby-annotated kanji, the passage glossary and proper nouns are exempt; an overrides file fixes the rest. Simpler alternative: reading N unlocks when lessons ≤ N are fully learned in Kanjis and Lessons.',
    `3. **Reading-and-Writing vocabulary.** The deck has only the main lesson lists. The vocabulary of the reading passages and kanji tables (\`読L<n>-…\` in jisho.js, English glosses, ${jishoReadCount.reduce((x, y) => x + y, 0)} reading-passage forms) is absent. Add it to Lessons (subtype "reading vocab") so readings can be prepared and R8 can count it, or treat it as exempt?`,
    `4. **Useful Expressions.** Genki's "Useful Expressions" lists (\`会L<n>(e)\`, ${jishoEOnly} entries not in the deck; GSR vocab-expressions pages) are part of the lessons (R7: "expressions") but missing from the deck. Add them as Lessons items of subtype "expression" from jisho.js (English)?`,
    '5. **English kanji meanings (R6, D5).** The fork has French meanings for Genki I kanji and English for most of Genki II. Options: (a) take the per-lesson kanji files from the upstream English GSR repository (SethClydesdale/genki-study-resources, same structure, user clones it into `content-src/`); (b) KANJIDIC2 English meanings (CC BY-SA 4.0) for the 317 kanji; (c) a hand-written overrides file. Recommendation: (a) with (b) as fallback. The same applies to vocab definitions if ever needed (the deck already has English glosses).',
    "6. **Kanji item content (Q7).** GSR gives exactly the readings Genki teaches (on and kun, hiragana, kun without okurigana). Show on'yomi in katakana (dictionary convention) or hiragana (Genki/GSR)? For kanji → reading MCQ: options = the full on/kun set as one string (as GSR does), or one reading at a time (the item keeps one score)?",
    '7. **Grammar (R7, Q11).** GSR grammar pages offer authored 4-option MCQs (and typed variants) for every grammar point of lessons 1–23. Use the MCQ variant as grammar items (timed, scored like other items; "item" = one cue or one page)?',
    `8. **Readings with images.** ${readings.filter((r) => r.images > 0).length} reading pages reference pictures/graphs (\`{!IMG}\`). Bundle those GSR images into the local content pack, or skip the questions that need them?`,
    '9. **Kana-only readings (L1–L2).** Keep them in Reading (unlocked by the Kanas category and L1–L2 vocabulary) or skip them?',
    `10. **Reading granularity.** ${readings.length} pages, 1–3 per lesson. Is one page one "item" for the Reading tile's known/total (Q9: known = ≥ 80 % correct), or one question?`,
    '11. **Q8 consequence.** With "kanji only if taught", most deck words will first appear in kana, because Genki teaches their kanji later or never (§7). Accept that, or show the deck spelling with furigana regardless?',
    '',
    '### Effect on PLAN.md §5 questions',
    '',
    '- **Q9 (Reading category)** — must now also settle grading/self-marking (finding 1), the unlock rule (finding 2) and granularity (finding 10); "untimed, no item-score impact" still fits.',
    "- **Q7 (kanji item)** — partially answered: Genki's own on/kun readings are available per kanji; meanings need an English source.",
    '- **Q11 (grammar)** — answered in principle: GSR has MCQ-ready grammar exercises per lesson.',
    '- **Q8 (Meaning → Japanese form)** — the kanji curriculum (§7) makes "kanji if taught, otherwise kana" computable, with the consequence in finding 11.',
    '- **Q10 (learning order)** — Genki order for kanji is available (lesson + order of the GSR list).',
    '- Q1–Q6, Q12 — unaffected.',
    '',
  );

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, o.join('\n'), 'utf8');
  console.log(`Wrote ${out} (${pages.length} pages, ${readings.length} readings, ${allKanji.length} kanji)`);
}

function labelMeaning(k: string): string {
  const m: Record<string, string> = {
    '会L<n>': 'main vocabulary list of lesson n (conversation & grammar part) — the deck',
    '会L<n>(e)': 'Useful Expressions / extra words of lesson n (not in the deck)',
    '会L<n>(c)': 'culture-note words of lesson n',
    '読L<n>-漢字表': 'example words of the kanji table of lesson n (Reading & Writing)',
    '読L<n>-I': 'vocabulary of reading passage I of lesson n',
    '読L<n>-II': 'vocabulary of reading passage II of lesson n',
    '読L<n>-III': 'vocabulary of reading passage III of lesson n',
    'ワークブックL<n>': 'workbook (conversation part) of lesson n',
    'ワークブック読L<n>': 'workbook (reading part) of lesson n',
    '会L<n>-greetings': 'greetings (lesson 0, label 会G)',
    'other-Grammar Index': 'cited in the grammar index only',
    'other-巻末': 'appendix',
  };
  return m[k] ?? '';
}

await main();
