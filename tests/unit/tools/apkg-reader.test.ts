import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readApkg } from '../../../tools/lib/apkg-reader';
import { GENKI_FIELD_NAMES, makeApkg, writeApkg, type ApkgKind, type SyntheticNote } from '../../support/make-apkg';

// Synthetic notes only: common dictionary words with invented glosses and invented media names (R24).
const MOUNTAIN: SyntheticNote = {
  id: 1_700_000_000_300,
  tags: ['L03', 'noun'],
  fields: { English: 'mountain', Japanese: 'やま', UKanji: '山', Audio: '[sound:syn_L03_1.mp3]', Part: 'noun' },
};
const RIVER: SyntheticNote = {
  id: 1_700_000_000_100,
  tags: [],
  fields: { English: 'river', Japanese: 'かわ', UKanji: '川', Part: 'noun' },
};
const TO_EAT: SyntheticNote = {
  id: 1_700_000_000_200,
  tags: ['L04', 'verb', 'ru-verb'],
  fields: {
    English: 'to eat (syn)',
    Japanese: 'たべる',
    Part: 'ru-verb',
    JpSentence: 'ごはんをたべる。',
    EnSentence: 'I eat rice (syn).',
    Note: '',
  },
};
// Deliberately not in id order.
const NOTES: readonly SyntheticNote[] = [MOUNTAIN, RIVER, TO_EAT];
const KINDS: readonly ApkgKind[] = ['anki2', 'anki21', 'anki21b'];

let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'flashcardo-apkg-'));
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

const readKind = async (kind: ApkgKind, name: string = kind): Promise<Awaited<ReturnType<typeof readApkg>>> =>
  readApkg(await writeApkg(dir, name, { kind, notes: NOTES }));

/** Rewrites one zip entry of a generated .apkg (for reader paths the generator does not produce). */
async function writeWithEntry(name: string, entry: string, bytes: Uint8Array | null): Promise<string> {
  const files = unzipSync(await makeApkg({ kind: 'anki21b', notes: NOTES }));
  if (bytes) files[entry] = new Uint8Array(bytes);
  else delete files[entry];
  const path = join(dir, `${name}.apkg`);
  writeFileSync(path, zipSync(files));
  return path;
}

/** Protobuf length-delimited field 1 (string). */
function pbString(value: string): number[] {
  const bytes = Array.from(strToU8(value));
  return [0x0a, bytes.length, ...bytes];
}

describe('apkg reader: format-specific', () => {
  it('R28: reads notes, field names, tags and note type from a legacy anki2 deck', async () => {
    const apkg = await readKind('anki2');
    expect(apkg.activeCollection).toBe('anki2');
    expect(apkg.collections.map(({ kind, noteCount, isDummy }) => ({ kind, noteCount, isDummy }))).toEqual([
      { kind: 'anki2', noteCount: 3, isDummy: false },
    ]);
    expect(apkg.collections[0]?.size).toBeGreaterThan(0);
    expect(apkg.schemaVersion).toBe(11);
    expect(apkg.noteTypes).toHaveLength(1);
    const [noteType] = apkg.noteTypes;
    expect(noteType?.name).toBe('Synthetic Genki');
    expect(noteType?.kind).toBe(0);
    expect(noteType?.fields.map((f) => f.name)).toEqual(GENKI_FIELD_NAMES);
    expect(noteType?.fields.map((f) => f.ord)).toEqual(GENKI_FIELD_NAMES.map((_, i) => i));
    expect(noteType?.templates).toEqual([{ ord: 0, name: 'Card 1', qfmt: '{{English}}', afmt: '{{Japanese}}' }]);
    expect(apkg.decks.map((d) => d.name)).toEqual(['Synthetic::Vocabulary']);
    const mountain = apkg.notes.find((n) => n.id === MOUNTAIN.id);
    expect(mountain?.noteTypeId).toBe(noteType?.id);
    expect(mountain?.tags).toEqual(['L03', 'noun']);
    expect(mountain?.fields[GENKI_FIELD_NAMES.indexOf('UKanji')]).toBe('山');
    expect(apkg.cards).toHaveLength(3);
    expect(apkg.cards.every((c) => c.deckId === apkg.decks[0]?.id && c.ord === 0)).toBe(true);
    expect(apkg.media).toEqual({ encoding: 'json', fileNames: [] });
    expect(apkg.zipEntries.map((e) => e.name).sort()).toEqual(['collection.anki2', 'media']);
    expect(apkg.mediaBlobCount).toBe(0);
  });

  it('R28: reads an anki21 deck and skips the dummy anki2 collection', async () => {
    const apkg = await readKind('anki21');
    expect(apkg.activeCollection).toBe('anki21');
    expect(apkg.collections.map(({ kind, noteCount, isDummy }) => ({ kind, noteCount, isDummy }))).toEqual([
      { kind: 'anki21', noteCount: 3, isDummy: false },
      { kind: 'anki2', noteCount: 1, isDummy: true },
    ]);
    expect(apkg.schemaVersion).toBe(11);
    expect(apkg.noteTypes.map((t) => t.name)).toEqual(['Synthetic Genki']);
    expect(apkg.decks.map((d) => d.name)).toEqual(['Synthetic::Vocabulary']);
    expect(apkg.notes.map((n) => n.id)).not.toContain(1_600_000_000_201);
    expect(apkg.notes.flatMap((n) => n.fields).join(' ')).not.toMatch(/update to the latest Anki/);
    expect(apkg.media).toEqual({ encoding: 'json', fileNames: [] });
  });

  it('R28: reads a zstd-compressed anki21b deck with separate notetypes, fields and decks tables', async () => {
    const path = await writeApkg(dir, 'anki21b-raw', { kind: 'anki21b', notes: NOTES });
    const stored = unzipSync(new Uint8Array(readFileSync(path)))['collection.anki21b'];
    expect(Array.from(stored?.subarray(0, 4) ?? [])).toEqual([0x28, 0xb5, 0x2f, 0xfd]); // zstd magic

    const apkg = await readApkg(path);
    expect(apkg.activeCollection).toBe('anki21b');
    expect(apkg.collections.map(({ kind, isDummy }) => ({ kind, isDummy }))).toEqual([
      { kind: 'anki21b', isDummy: false },
      { kind: 'anki2', isDummy: true },
    ]);
    expect(apkg.schemaVersion).toBe(18);
    const [noteType] = apkg.noteTypes;
    expect(apkg.noteTypes).toHaveLength(1);
    expect(noteType?.name).toBe('Synthetic Genki');
    expect(noteType?.fields.map((f) => f.name)).toEqual(GENKI_FIELD_NAMES);
    expect(noteType?.templates.map((t) => ({ ord: t.ord, name: t.name }))).toEqual([{ ord: 0, name: 'Card 1' }]);
    // Schema 18 stores the hierarchy with \x1f; the reader shows it as '::'.
    expect(apkg.decks.map((d) => d.name)).toEqual(['Synthetic::Vocabulary']);
    expect(apkg.notes.every((n) => n.noteTypeId === noteType?.id)).toBe(true);
    expect(apkg.cards.map((c) => c.noteId).sort()).toEqual(NOTES.map((n) => n.id).sort());
    expect(apkg.media).toEqual({ encoding: 'zstd-protobuf', fileNames: [] });
  });
});

describe.each(KINDS)('apkg reader: %s', (kind) => {
  let apkg: Awaited<ReturnType<typeof readApkg>>;

  beforeAll(async () => {
    apkg = await readKind(kind, `common-${kind}`);
  });

  it('R28: keeps field order and splits fields on the unit separator, including empty fields', () => {
    const eat = apkg.notes.find((n) => n.id === TO_EAT.id);
    expect(eat?.fields).toHaveLength(GENKI_FIELD_NAMES.length);
    expect(eat?.fields).toEqual(GENKI_FIELD_NAMES.map((name) => TO_EAT.fields[name] ?? ''));
    expect(eat?.fields[GENKI_FIELD_NAMES.indexOf('Conjugation')]).toBe('');
    expect(eat?.fields[GENKI_FIELD_NAMES.length - 1]).toBe(''); // trailing empty field survives the split
    const mountain = apkg.notes.find((n) => n.id === MOUNTAIN.id);
    expect(mountain?.fields[GENKI_FIELD_NAMES.indexOf('Audio')]).toBe('[sound:syn_L03_1.mp3]');
  });

  it('R28: tags are trimmed and split on spaces', () => {
    const tagsById = new Map(apkg.notes.map((n) => [n.id, n.tags]));
    expect(tagsById.get(TO_EAT.id)).toEqual(['L04', 'verb', 'ru-verb']);
    expect(tagsById.get(MOUNTAIN.id)).toEqual(['L03', 'noun']);
    expect(tagsById.get(RIVER.id)).toEqual([]);
  });

  it('R28: notes come back ordered by id', () => {
    expect(apkg.notes.map((n) => n.id)).toEqual([RIVER.id, TO_EAT.id, MOUNTAIN.id]);
  });
});

describe('apkg reader: generator and edge cases', () => {
  it('R24: the generator writes only to a temporary directory', async () => {
    const path = await writeApkg(dir, 'location', { kind: 'anki2', notes: NOTES });
    const fromTmp = relative(resolve(tmpdir()), resolve(path));
    expect(fromTmp.startsWith('..')).toBe(false);
    expect(isAbsolute(fromTmp)).toBe(false);
    expect(fromTmp).toMatch(/^flashcardo-apkg-/);
    const fromRepo = relative(resolve(process.cwd()), resolve(path));
    expect(fromRepo.startsWith('..') || isAbsolute(fromRepo)).toBe(true);
  });

  it('R28: the generator honours a custom note type, field names and deck name', async () => {
    const path = await writeApkg(dir, 'custom', {
      kind: 'anki21b',
      noteTypeName: 'Synthetic Basic',
      fieldNames: ['Front', 'Back'],
      deckName: 'Synthetic::Lesson 1::Words',
      notes: [{ id: 5, tags: ['syn'], fields: { Front: 'tree', Back: 'き' } }],
    });
    const apkg = await readApkg(path);
    expect(apkg.noteTypes.map((t) => [t.name, t.fields.map((f) => f.name)])).toEqual([
      ['Synthetic Basic', ['Front', 'Back']],
    ]);
    expect(apkg.decks.map((d) => d.name)).toEqual(['Synthetic::Lesson 1::Words']);
    expect(apkg.notes).toEqual([{ id: 5, noteTypeId: apkg.noteTypes[0]?.id, fields: ['tree', 'き'], tags: ['syn'] }]);
  });

  it('R28: reads media file names from an anki21b zstd protobuf manifest', async () => {
    // MediaEntries { repeated MediaEntry entries = 1 }, each MediaEntry { string name = 1 }.
    const first = pbString('syn_a.mp3');
    const second = pbString('syn_b.png');
    const raw = new Uint8Array([0x0a, first.length, ...first, 0x0a, second.length, ...second]);
    const path = await writeWithEntry('media-names', 'media', new Uint8Array(zstdCompressSync(raw)));
    expect((await readApkg(path)).media).toEqual({ encoding: 'zstd-protobuf', fileNames: ['syn_a.mp3', 'syn_b.png'] });
  });

  it('R28: an undecodable or missing media entry is reported as unknown', async () => {
    const garbage = await writeWithEntry('media-garbage', 'media', strToU8('not json'));
    expect((await readApkg(garbage)).media).toEqual({ encoding: 'unknown', fileNames: [] });
    const missing = await writeWithEntry('media-missing', 'media', null);
    expect((await readApkg(missing)).media).toEqual({ encoding: 'unknown', fileNames: [] });
  });

  it('R28: a package without any collection file is rejected', async () => {
    const path = join(dir, 'empty.apkg');
    writeFileSync(path, zipSync({ media: strToU8('{}') }));
    await expect(readApkg(path)).rejects.toThrow('No collection file found in the .apkg');
  });

  it('R28: counts numbered media blobs and keeps the meta entry bytes', async () => {
    const files = unzipSync(await makeApkg({ kind: 'anki21', notes: NOTES }));
    files['0'] = strToU8('syn-blob-0');
    files['1'] = strToU8('syn-blob-1');
    files['meta'] = new Uint8Array([0x08, 0x02]);
    const path = join(dir, 'blobs.apkg');
    writeFileSync(path, zipSync(files));
    const apkg = await readApkg(path);
    expect(apkg.mediaBlobCount).toBe(2);
    expect(apkg.metaBytes).toEqual([0x08, 0x02]);
    expect(apkg.fileSize).toBe(readFileSync(path).length);
  });
});
