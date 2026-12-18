/**
 * Minimal, read-only .apkg reader for discovery (Phase 0).
 *
 * An .apkg is a zip containing:
 *  - `collection.anki21b` (zstd-compressed SQLite, schema 18, newest exports), or
 *  - `collection.anki21`  (plain SQLite, schema 11, "Anki 2.1" legacy export), or
 *  - `collection.anki2`   (plain SQLite, schema 11, oldest exports).
 * When a newer collection is present, `collection.anki2` is usually a one-note dummy
 * telling old clients to upgrade. Media blobs are zip entries named "0", "1", ...;
 * the `media` entry maps those numbers to file names (JSON in legacy exports,
 * zstd-compressed protobuf in anki21b exports).
 *
 * Media blobs are never decompressed: the zip filter only keeps the small entries we need.
 */
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { decompress as zstdDecompress } from 'fzstd';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';

export type CollectionKind = 'anki21b' | 'anki21' | 'anki2';

export interface ZipEntryInfo {
  name: string;
  size: number;
}

export interface FieldDef {
  ord: number;
  name: string;
}

export interface TemplateDef {
  ord: number;
  name: string;
  qfmt: string;
  afmt: string;
}

export interface NoteType {
  id: string;
  name: string;
  /** 0 = standard, 1 = cloze */
  kind: number;
  fields: FieldDef[];
  templates: TemplateDef[];
}

export interface DeckDef {
  id: string;
  name: string;
}

export interface NoteRow {
  id: number;
  noteTypeId: string;
  fields: string[];
  tags: string[];
}

export interface CardRow {
  noteId: number;
  deckId: string;
  ord: number;
}

export interface MediaManifest {
  /** 'json' (legacy), 'zstd-protobuf' (anki21b), 'unknown' */
  encoding: 'json' | 'zstd-protobuf' | 'unknown';
  /** file names, when decodable */
  fileNames: string[];
}

export interface ApkgContents {
  path: string;
  fileSize: number;
  zipEntries: ZipEntryInfo[];
  mediaBlobCount: number;
  metaBytes: number[];
  /** which collection file actually holds the data */
  activeCollection: CollectionKind;
  /** collections present in the zip, with whether each one is a dummy */
  collections: { kind: CollectionKind; size: number; noteCount: number; isDummy: boolean }[];
  schemaVersion: number;
  noteTypes: NoteType[];
  decks: DeckDef[];
  notes: NoteRow[];
  cards: CardRow[];
  media: MediaManifest;
}

const COLLECTION_FILES: Record<CollectionKind, string> = {
  anki21b: 'collection.anki21b',
  anki21: 'collection.anki21',
  anki2: 'collection.anki2',
};

const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];

function isZstd(bytes: Uint8Array): boolean {
  return ZSTD_MAGIC.every((b, i) => bytes[i] === b);
}

function rows(db: Database, sql: string): SqlValue[][] {
  return db.exec(sql)[0]?.values ?? [];
}

function scalar(db: Database, sql: string): SqlValue {
  return rows(db, sql)[0]?.[0] ?? null;
}

function hasTable(db: Database, name: string): boolean {
  return rows(db, `select name from sqlite_master where type='table' and name='${name}'`).length > 0;
}

/** Heuristic: a dummy collection has <= 1 note whose text asks the user to upgrade Anki. */
function isDummyCollection(db: Database): boolean {
  const count = Number(scalar(db, 'select count(*) from notes'));
  if (count > 1) return false;
  const flds = String(scalar(db, 'select flds from notes limit 1') ?? '');
  return count === 0 || /update to the latest Anki/i.test(flds);
}

/** Legacy schema 11: note types and decks are JSON blobs in the `col` table. */
function readLegacyMeta(db: Database): { noteTypes: NoteType[]; decks: DeckDef[] } {
  const colRow = rows(db, 'select models, decks from col')[0];
  if (!colRow) throw new Error('col table is empty');
  const modelsJson = JSON.parse(String(colRow[0])) as Record<
    string,
    {
      name: string;
      type: number;
      flds: { ord: number; name: string }[];
      tmpls: { ord: number; name: string; qfmt: string; afmt: string }[];
    }
  >;
  const decksJson = JSON.parse(String(colRow[1])) as Record<string, { name: string }>;
  const noteTypes: NoteType[] = Object.entries(modelsJson).map(([id, m]) => ({
    id,
    name: m.name,
    kind: m.type,
    fields: m.flds.map((f) => ({ ord: f.ord, name: f.name })),
    templates: m.tmpls.map((t) => ({ ord: t.ord, name: t.name, qfmt: t.qfmt, afmt: t.afmt })),
  }));
  const decks: DeckDef[] = Object.entries(decksJson).map(([id, d]) => ({ id, name: d.name }));
  return { noteTypes, decks };
}

/**
 * Schema 18 (anki21b): note types, fields, templates and decks live in their own tables.
 * Template q/a formats are inside a protobuf `config` blob; we only extract field and
 * template names here (enough for discovery). Deck names use \x1f as the hierarchy separator.
 */
function readModernMeta(db: Database): { noteTypes: NoteType[]; decks: DeckDef[] } {
  const noteTypes: NoteType[] = rows(db, 'select id, name from notetypes').map((r) => {
    const id = String(r[0]);
    return {
      id,
      name: String(r[1]),
      kind: 0,
      fields: rows(db, `select ord, name from fields where ntid=${id} order by ord`).map((f) => ({
        ord: Number(f[0]),
        name: String(f[1]),
      })),
      templates: rows(db, `select ord, name from templates where ntid=${id} order by ord`).map((t) => ({
        ord: Number(t[0]),
        name: String(t[1]),
        qfmt: '(protobuf config, not decoded)',
        afmt: '(protobuf config, not decoded)',
      })),
    };
  });
  const decks: DeckDef[] = rows(db, 'select id, name from decks').map((r) => ({
    id: String(r[0]),
    name: String(r[1]).split('\x1f').join('::'),
  }));
  return { noteTypes, decks };
}

/** Protobuf base-128 varint. Returns [value, nextPosition]. */
function readVarint(buf: Uint8Array, pos: number): [number, number] {
  let result = 0;
  let shift = 0;
  let p = pos;
  for (;;) {
    const b = buf[p++] ?? 0;
    result += (b & 0x7f) * 2 ** shift;
    if ((b & 0x80) === 0 || p >= buf.length) break;
    shift += 7;
  }
  return [result, p];
}

function readMedia(bytes: Uint8Array | undefined): MediaManifest {
  if (!bytes || bytes.length === 0) return { encoding: 'unknown', fileNames: [] };
  if (isZstd(bytes)) {
    // anki21b: zstd(protobuf MediaEntries{ repeated MediaEntry{ string name = 1; ... } }).
    // Extract field-1 length-delimited strings of each entry without a protobuf dependency.
    const raw = zstdDecompress(bytes);
    const names: string[] = [];
    let p = 0;
    while (p < raw.length) {
      const [key, p1] = readVarint(raw, p);
      if (key >> 3 !== 1 || (key & 7) !== 2) break;
      const [len, p2] = readVarint(raw, p1);
      const entry = raw.subarray(p2, p2 + len);
      const [ekey, e1] = readVarint(entry, 0);
      if (ekey >> 3 === 1 && (ekey & 7) === 2) {
        const [nameLen, e2] = readVarint(entry, e1);
        names.push(strFromU8(entry.subarray(e2, e2 + nameLen)));
      }
      p = p2 + len;
    }
    return { encoding: 'zstd-protobuf', fileNames: names };
  }
  try {
    const json = JSON.parse(strFromU8(bytes)) as Record<string, string>;
    return { encoding: 'json', fileNames: Object.values(json) };
  } catch {
    return { encoding: 'unknown', fileNames: [] };
  }
}

export async function readApkg(path: string): Promise<ApkgContents> {
  const buf = readFileSync(path);
  const zipEntries: ZipEntryInfo[] = [];
  const wanted = new Set(['meta', 'media', ...Object.values(COLLECTION_FILES)]);
  const files = unzipSync(new Uint8Array(buf), {
    filter: (f) => {
      zipEntries.push({ name: f.name, size: f.originalSize });
      return wanted.has(f.name);
    },
  });

  const SQL = await initSqlJs();
  const collections: ApkgContents['collections'] = [];
  const dbs = new Map<CollectionKind, Database>();
  for (const kind of ['anki21b', 'anki21', 'anki2'] as const) {
    const stored = files[COLLECTION_FILES[kind]];
    if (!stored) continue;
    const bytes: Uint8Array = kind === 'anki21b' || isZstd(stored) ? zstdDecompress(stored) : stored;
    const db = new SQL.Database(bytes as Uint8Array<ArrayBuffer>); // sql.js types demand a non-shared buffer; fflate/fzstd never return shared ones
    dbs.set(kind, db);
    collections.push({
      kind,
      size: bytes.length,
      noteCount: Number(scalar(db, 'select count(*) from notes')),
      isDummy: isDummyCollection(db),
    });
  }
  const active = collections.find((c) => !c.isDummy) ?? collections[0];
  if (!active) throw new Error('No collection file found in the .apkg');
  const db = dbs.get(active.kind);
  if (!db) throw new Error('unreachable');

  const schemaVersion = Number(scalar(db, 'select ver from col'));
  const meta = hasTable(db, 'notetypes') ? readModernMeta(db) : readLegacyMeta(db);
  const notes: NoteRow[] = rows(db, 'select id, mid, flds, tags from notes order by id').map((r) => ({
    id: Number(r[0]),
    noteTypeId: String(r[1]),
    fields: String(r[2]).split('\x1f'),
    tags: String(r[3]).trim().split(/\s+/).filter(Boolean),
  }));
  const cards: CardRow[] = rows(db, 'select nid, did, ord from cards').map((r) => ({
    noteId: Number(r[0]),
    deckId: String(r[1]),
    ord: Number(r[2]),
  }));
  for (const d of dbs.values()) d.close();

  return {
    path,
    fileSize: buf.length,
    zipEntries,
    mediaBlobCount: zipEntries.filter((e) => /^\d+$/.test(e.name)).length,
    metaBytes: Array.from(files['meta'] ?? []),
    activeCollection: active.kind,
    collections,
    schemaVersion,
    noteTypes: meta.noteTypes,
    decks: meta.decks,
    notes,
    cards,
    media: readMedia(files['media']),
  };
}
