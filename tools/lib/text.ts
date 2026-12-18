/** Character-class and HTML helpers shared by the discovery tools. */

export const RE_KANJI = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々]/u;
export const RE_KANJI_G = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々]/gu;
export const RE_HIRAGANA = /[\u3041-\u309f]/u;
export const RE_KATAKANA = /[\u30a0-\u30ff\u31f0-\u31ff\uff66-\uff9f]/u;
export const RE_LATIN = /[A-Za-z]/;
export const RE_DIGIT = /[0-9０-９]/;
export const RE_JAPANESE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々ー]/u;

/** Removes tags, decodes the few entities that occur, collapses whitespace. */
export function stripHtml(html: string): string {
  return html
    .replace(/<rt>[\s\S]*?<\/rt>/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function tagNames(html: string): string[] {
  return [...html.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)\b/g)].map((m) => (m[1] ?? '').toLowerCase());
}

export function kanjiOf(text: string): string[] {
  return text.match(RE_KANJI_G) ?? [];
}

/** Kanji that appear outside any <ruby>…</ruby> block (i.e. printed without furigana). */
export function kanjiOutsideRuby(html: string): string[] {
  const withoutRuby = html.replace(/<ruby>[\s\S]*?<\/ruby>/g, '');
  return kanjiOf(stripHtml(withoutRuby));
}

/** Kanji that appear inside <ruby> base text (i.e. printed with furigana). */
export function kanjiInsideRuby(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<ruby>([\s\S]*?)<\/ruby>/g)) {
    out.push(...kanjiOf((m[1] ?? '').replace(/<rt>[\s\S]*?<\/rt>/g, '')));
  }
  return out;
}

export function katakanaToHiragana(s: string): string {
  return s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

export type Script = 'japanese' | 'latin' | 'numeric' | 'mixed' | 'empty';

/** Classifies a short answer string by the scripts it uses. */
export function scriptOf(s: string): Script {
  const t = stripHtml(s);
  if (!t) return 'empty';
  const jp = RE_JAPANESE.test(t);
  const latin = RE_LATIN.test(t);
  if (jp && latin) return 'mixed';
  if (jp) return 'japanese';
  if (latin) return 'latin';
  if (RE_DIGIT.test(t)) return 'numeric';
  return 'mixed';
}

/** Rough language guess for non-Japanese prose: counts French vs English marker words. */
export function guessLatinLanguage(s: string): 'en' | 'fr' | 'none' | 'unclear' {
  const t = ` ${stripHtml(s).toLowerCase()} `;
  if (!RE_LATIN.test(t)) return 'none';
  const fr = (
    t.match(
      /[éèêàçùœ]| le | la | les | des | du | une | est | et | pour | avec | qui | que | dans | sur | vous | votre | suivant/g,
    ) ?? []
  ).length;
  const en = (
    t.match(
      / the | and | of | is | are | what | who | where | when | which | how | why | to | you | your | following | read | answer | write /g,
    ) ?? []
  ).length;
  if (fr === 0 && en === 0) return 'unclear';
  if (fr > en) return 'fr';
  if (en > fr) return 'en';
  return 'unclear';
}

/**
 * Votes French vs English over many short glosses (single words are rarely decisive on their own).
 * Returns the number of values with French-only markers and with English-only markers.
 */
export function frEnVote(values: string[]): {
  fr: number;
  en: number;
  verdict: 'French' | 'English' | 'mixed' | 'unknown';
} {
  let fr = 0;
  let en = 0;
  for (const v of values) {
    const t = ` ${stripHtml(v).toLowerCase()} `;
    const isFr =
      /[éèêëàâîïôûùçœ]|\s(le|la|les|un|une|des|du|de|et|pour|avec|qui|se|être|faire|aller|quelque|chose|quelqu'un)\s|\s[ldsn]'/.test(
        t,
      ) || /^\s*\w+(er|ir)\s*$/.test(t);
    const isEn = /\s(to|the|of|and|for|with|someone|something|be|do|go|a|an|is)\s|\.\.\.|ing\s/.test(t);
    if (isFr && !isEn) fr++;
    if (isEn && !isFr) en++;
  }
  const verdict = fr + en === 0 ? 'unknown' : fr > 2 * en ? 'French' : en > 2 * fr ? 'English' : 'mixed';
  return { fr, en, verdict };
}

export function countBy<T>(items: Iterable<T>, key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function sortedEntries(m: Map<string, number>, by: 'key' | 'count' = 'count'): [string, number][] {
  return [...m.entries()].sort((a, b) =>
    by === 'count' ? b[1] - a[1] || a[0].localeCompare(b[0]) : a[0].localeCompare(b[0], 'en', { numeric: true }),
  );
}

export function mdTable(header: string[], body: (string | number)[][]): string {
  const esc = (v: string | number): string => String(v).replace(/\|/g, '\\|');
  return [
    `| ${header.map(esc).join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...body.map((r) => `| ${r.map(esc).join(' | ')} |`),
  ].join('\n');
}

export function pct(n: number, d: number): string {
  return d === 0 ? '0 %' : `${((100 * n) / d).toFixed(1)} %`;
}
