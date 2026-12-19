/**
 * Synthetic .apkg generator for tests (docs/architecture.md §10.7, T-2-03).
 *
 * Builds tiny Anki packages in memory with exactly the tables and columns that `tools/lib/apkg-reader.ts` queries:
 *  - `anki2` / `anki21` (legacy schema 11): `col` (ver, models, decks JSON), `notes`, `cards`.
 *  - `anki21b` (schema 18): `col` (ver), `notetypes`, `fields`, `templates`, `decks`, `notes`, `cards`; the collection is
 *    zstd-compressed with `node:zlib`.
 * Newer kinds also carry a dummy `collection.anki2` asking old clients to upgrade, as real Anki exports do.
 *
 * Callers pass synthetic notes only (invented glosses, common dictionary words). No generated file is ever committed:
 * tests write into a temp dir (R24).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { strToU8, zipSync } from 'fflate';
import initSqlJs, { type Database } from 'sql.js';

export type ApkgKind = 'anki2' | 'anki21' | 'anki21b';

export interface SyntheticNote {
  readonly id: number; // also used as the note's mod/guid seed
  readonly tags: readonly string[]; // stored as ' tag1 tag2 ' (leading/trailing space, Anki style)
  readonly fields: Readonly<Record<string, string>>; // by field name; missing names → ''
}

export interface MakeApkgOptions {
  readonly kind: ApkgKind;
  readonly notes: readonly SyntheticNote[];
  readonly noteTypeName?: string; // default 'Synthetic Genki'
  readonly fieldNames?: readonly string[]; // default GENKI_FIELD_NAMES
  readonly deckName?: string; // default 'Synthetic::Vocabulary'
}

/** The 11 field names of the user's note type, in order (apkg-report §3; names are not content). */
export const GENKI_FIELD_NAMES: readonly string[] = [
  'English',
  'Japanese',
  'Conjugation',
  'UKanji',
  'Picture',
  'Audio',
  'Part',
  'JpSentence',
  'EnSentence',
  'SentenceAudio',
  'Note',
];

const NOTE_TYPE_ID = 1_600_000_000_001;
const DECK_ID = 1_600_000_000_002;
const DUMMY_NOTE_TYPE_ID = 1_600_000_000_101;
const DUMMY_DECK_ID = 1;
const DUMMY_NOTE_ID = 1_600_000_000_201;
const DUMMY_TEXT = 'Please update to the latest Anki version, then import the .colpkg/.apkg file again.';

const FIELD_SEPARATOR = '\x1f';

const LEGACY_SCHEMA = `
  create table col (ver integer not null, models text not null, decks text not null);
  create table notes (id integer primary key, mid integer not null, flds text not null, tags text not null);
  create table cards (nid integer not null, did integer not null, ord integer not null);
`;

const MODERN_SCHEMA = `
  create table col (ver integer not null);
  create table notetypes (id integer primary key, name text not null);
  create table fields (ntid integer not null, ord integer not null, name text not null);
  create table templates (ntid integer not null, ord integer not null, name text not null);
  create table decks (id integer primary key, name text not null);
  create table notes (id integer primary key, mid integer not null, flds text not null, tags text not null);
  create table cards (nid integer not null, did integer not null, ord integer not null);
`;

interface Collection {
  readonly noteTypeId: number;
  readonly noteTypeName: string;
  readonly fieldNames: readonly string[];
  readonly deckId: number;
  readonly deckName: string;
  readonly notes: readonly SyntheticNote[];
}

type SqlJs = Awaited<ReturnType<typeof initSqlJs>>;

let sqlJs: Promise<SqlJs> | undefined;
const loadSqlJs = (): Promise<SqlJs> => (sqlJs ??= initSqlJs());

const ankiTags = (tags: readonly string[]): string => (tags.length > 0 ? ` ${tags.join(' ')} ` : '');

const joinFields = (fieldNames: readonly string[], fields: SyntheticNote['fields']): string =>
  fieldNames.map((name) => fields[name] ?? '').join(FIELD_SEPARATOR);

function insertNotesAndCards(db: Database, c: Collection): void {
  for (const note of c.notes) {
    db.run('insert into notes (id, mid, flds, tags) values (?, ?, ?, ?)', [
      note.id,
      c.noteTypeId,
      joinFields(c.fieldNames, note.fields),
      ankiTags(note.tags),
    ]);
    db.run('insert into cards (nid, did, ord) values (?, ?, 0)', [note.id, c.deckId]);
  }
}

function legacyCollection(SQL: SqlJs, c: Collection): Uint8Array {
  const db = new SQL.Database();
  try {
    db.exec(LEGACY_SCHEMA);
    const models = {
      [String(c.noteTypeId)]: {
        name: c.noteTypeName,
        type: 0,
        flds: c.fieldNames.map((name, ord) => ({ ord, name })),
        tmpls: [{ ord: 0, name: 'Card 1', qfmt: `{{${c.fieldNames[0] ?? ''}}}`, afmt: `{{${c.fieldNames[1] ?? ''}}}` }],
      },
    };
    const decks = { [String(c.deckId)]: { name: c.deckName } };
    db.run('insert into col (ver, models, decks) values (11, ?, ?)', [JSON.stringify(models), JSON.stringify(decks)]);
    insertNotesAndCards(db, c);
    return db.export();
  } finally {
    db.close();
  }
}

function modernCollection(SQL: SqlJs, c: Collection): Uint8Array {
  const db = new SQL.Database();
  try {
    db.exec(MODERN_SCHEMA);
    db.run('insert into col (ver) values (18)');
    db.run('insert into notetypes (id, name) values (?, ?)', [c.noteTypeId, c.noteTypeName]);
    c.fieldNames.forEach((name, ord) => {
      db.run('insert into fields (ntid, ord, name) values (?, ?, ?)', [c.noteTypeId, ord, name]);
    });
    db.run("insert into templates (ntid, ord, name) values (?, 0, 'Card 1')", [c.noteTypeId]);
    // Schema 18 stores the deck hierarchy with \x1f instead of '::'.
    db.run('insert into decks (id, name) values (?, ?)', [c.deckId, c.deckName.split('::').join(FIELD_SEPARATOR)]);
    insertNotesAndCards(db, c);
    return db.export();
  } finally {
    db.close();
  }
}

/** The one-note collection.anki2 that newer exports include for old clients. */
const dummyCollection = (SQL: SqlJs): Uint8Array =>
  legacyCollection(SQL, {
    noteTypeId: DUMMY_NOTE_TYPE_ID,
    noteTypeName: 'Basic',
    fieldNames: ['Front', 'Back'],
    deckId: DUMMY_DECK_ID,
    deckName: 'Default',
    notes: [{ id: DUMMY_NOTE_ID, tags: [], fields: { Front: DUMMY_TEXT } }],
  });

/** Builds the .apkg bytes in memory (sql.js + fflate zipSync; anki21b collection zstd-compressed with node:zlib). */
export async function makeApkg(options: MakeApkgOptions): Promise<Uint8Array> {
  const SQL = await loadSqlJs();
  const collection: Collection = {
    noteTypeId: NOTE_TYPE_ID,
    noteTypeName: options.noteTypeName ?? 'Synthetic Genki',
    fieldNames: options.fieldNames ?? GENKI_FIELD_NAMES,
    deckId: DECK_ID,
    deckName: options.deckName ?? 'Synthetic::Vocabulary',
    notes: options.notes,
  };
  const legacyMedia = strToU8('{}');
  switch (options.kind) {
    case 'anki2':
      return zipSync({ 'collection.anki2': legacyCollection(SQL, collection), media: legacyMedia });
    case 'anki21':
      return zipSync({
        'collection.anki2': dummyCollection(SQL),
        'collection.anki21': legacyCollection(SQL, collection),
        media: legacyMedia,
      });
    case 'anki21b':
      return zipSync({
        'collection.anki2': dummyCollection(SQL),
        'collection.anki21b': new Uint8Array(zstdCompressSync(modernCollection(SQL, collection))),
        media: new Uint8Array(zstdCompressSync(new Uint8Array(0))),
      });
  }
}

/** Writes makeApkg(options) to `<dir>/<name>.apkg` and returns the path. */
export async function writeApkg(dir: string, name: string, options: MakeApkgOptions): Promise<string> {
  const path = join(dir, `${name}.apkg`);
  writeFileSync(path, await makeApkg(options));
  return path;
}
