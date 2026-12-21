/**
 * KANJIDIC2 reader (ADR-007, docs/architecture.md §10.3). KANJIDIC2 (EDRDG, CC BY-SA 4.0) gives the meaning fallback
 * for a kanji the GSR fork gives no meaning, and on/kun readings used only to split furigana (ADR-010).
 *
 * The file is parsed with regular expressions over `<character>…</character>` blocks: no XML library.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { katakanaToHiragana } from '../text';

export interface KanjidicEntry {
  readonly literal: string;
  /** English `<meaning>` (no m_lang attribute), file order, entity-decoded, trimmed. */
  readonly meanings: readonly string[];
  /** ja_on readings → hiragana, distinct. */
  readonly on: readonly string[];
  /** ja_kun → stem before '.', leading/trailing '-' removed, distinct. */
  readonly kun: readonly string[];
  /** ja_kun with its okurigana ('あたら.しい' → 'あたらしい'), dashes removed, distinct. */
  readonly kunWhole: readonly string[];
}

export interface Kanjidic {
  readonly created: string | null;
  readonly entries: ReadonlyMap<string, KanjidicEntry>;
}

const XML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function decodeXml(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|apos);/g, (_m, name: string) => XML_ENTITIES[name] ?? '');
}

function distinct(values: readonly string[]): string[] {
  return [...new Set(values.filter((v) => v.length > 0))];
}

function textsOf(block: string, re: RegExp): string[] {
  return [...block.matchAll(re)].map((m) => decodeXml(m[1] ?? '').trim());
}

/** Kun'yomi stem: '-' removed at both ends, the part before '.' kept (e.g. 'あたら.しい' → 'あたら', '-や' → 'や'). */
function kunStem(reading: string): string {
  return (reading.replace(/^-+|-+$/g, '').split('.')[0] ?? '').trim();
}

const kunWhole = (reading: string): string => reading.replace(/^-+|-+$/g, '').replace('.', '');

export function parseKanjidic(xml: string): Kanjidic {
  const createdMatch = /<date_of_creation>(.*?)<\/date_of_creation>/s.exec(xml);
  const created = createdMatch ? decodeXml(createdMatch[1] ?? '').trim() || null : null;
  const entries = new Map<string, KanjidicEntry>();
  for (const m of xml.matchAll(/<character>([\s\S]*?)<\/character>/g)) {
    const block = m[1] ?? '';
    const kun = textsOf(block, /<reading r_type="ja_kun">([\s\S]*?)<\/reading>/g);
    const literal = decodeXml(/<literal>([\s\S]*?)<\/literal>/.exec(block)?.[1] ?? '').trim();
    if (!literal || entries.has(literal)) continue;
    entries.set(literal, {
      literal,
      meanings: distinct(textsOf(block, /<meaning>([\s\S]*?)<\/meaning>/g)),
      on: distinct(textsOf(block, /<reading r_type="ja_on">([\s\S]*?)<\/reading>/g).map(katakanaToHiragana)),
      kun: distinct(kun.map(kunStem)),
      kunWhole: distinct(kun.map(kunWhole)),
    });
  }
  return { created, entries };
}

/** Reads a gzipped KANJIDIC2 file. `sha256` is the hex digest of the file as stored (gzipped). */
export function readKanjidicGz(path: string): { readonly kanjidic: Kanjidic; readonly sha256: string } {
  const gz = readFileSync(path);
  const sha256 = createHash('sha256').update(gz).digest('hex');
  return { kanjidic: parseKanjidic(gunzipSync(gz).toString('utf8')), sha256 };
}

/** Saves a downloaded KANJIDIC2 body (T-2-05 fetch tool). Refuses a body that is not gzip, and an existing file
 *  unless `force`. Returns what the tool prints: size, SHA-256, creation date and entry count. */
export function saveKanjidicGz(
  bytes: Uint8Array,
  dest: string,
  force: boolean,
): { readonly size: number; readonly sha256: string; readonly created: string | null; readonly entries: number } {
  if (existsSync(dest) && !force) throw new Error(`${dest} already exists; use --force to replace it`);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw new Error('the download is not a gzip file');
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, bytes);
  const { kanjidic, sha256 } = readKanjidicGz(dest);
  return { size: bytes.length, sha256, created: kanjidic.created, entries: kanjidic.entries.size };
}
