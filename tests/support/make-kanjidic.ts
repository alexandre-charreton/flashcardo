/**
 * Synthetic KANJIDIC2 file for tests (docs/architecture.md §10.7, T-2-05).
 *
 * Writes the elements `tools/lib/pack/kanjidic.ts` reads (header date, literal, ja_on / ja_kun readings, English and
 * French meanings) plus a few it must skip (codepoint, pinyin, nanori). Meanings are invented by the caller (R24).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export interface SyntheticKanjidicChar {
  readonly literal: string;
  readonly meanings: readonly string[];
  readonly frenchMeanings?: readonly string[];
  readonly on?: readonly string[];
  readonly kun?: readonly string[];
}

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function characterXml(c: SyntheticKanjidicChar): string {
  const cp = c.literal.codePointAt(0)?.toString(16) ?? '0';
  const lines = [
    '<character>',
    `<literal>${esc(c.literal)}</literal>`,
    '<codepoint>',
    `<cp_value cp_type="ucs">${cp}</cp_value>`,
    '</codepoint>',
    '<reading_meaning>',
    '<rmgroup>',
    '<reading r_type="pinyin">syn</reading>',
    ...(c.on ?? []).map((r) => `<reading r_type="ja_on">${esc(r)}</reading>`),
    ...(c.kun ?? []).map((r) => `<reading r_type="ja_kun">${esc(r)}</reading>`),
    ...c.meanings.map((m) => `<meaning>${esc(m)}</meaning>`),
    ...(c.frenchMeanings ?? []).map((m) => `<meaning m_lang="fr">${esc(m)}</meaning>`),
    '</rmgroup>',
    '<nanori>のり</nanori>',
    '</reading_meaning>',
    '</character>',
  ];
  return lines.join('\n');
}

export function makeKanjidicXml(chars: readonly SyntheticKanjidicChar[], created = '2026-01-01'): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE kanjidic2 [ <!ELEMENT kanjidic2 (header,character*)> ]>',
    '<kanjidic2>',
    '<header>',
    '<file_version>4</file_version>',
    '<database_version>2026-001</database_version>',
    `<date_of_creation>${esc(created)}</date_of_creation>`,
    '</header>',
    '<!-- Entry for Kanji: synthetic -->',
    ...chars.map(characterXml),
    '</kanjidic2>',
    '',
  ].join('\n');
}

/** Writes `<dir>/kanjidic2.xml.gz` and returns its path. */
export function writeKanjidicGz(dir: string, chars: readonly SyntheticKanjidicChar[]): string {
  const path = join(dir, 'kanjidic2.xml.gz');
  writeFileSync(path, gzipSync(Buffer.from(makeKanjidicXml(chars), 'utf8')));
  return path;
}
