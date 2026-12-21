import { describe, expect, it } from 'vitest';
import {
  ContentPackSchema,
  MAX_READING_DEPTH,
  packIdInput,
  type ContentPack,
  type ReadingEntry,
  type ReadingNode,
} from '../../../src/content/schema';
import { parseContentPack } from '../../../src/content/parsePack';
import { isWord } from '../../../src/domain/items';
import { makeSyntheticPack, SYNTHETIC_PNG } from '../../support/make-pack';

/** Messages of all issues found in a pack, as `path: message`. */
function problems(value: unknown): string[] {
  const result = ContentPackSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
}

function withReading(patch: Partial<ReadingEntry>, index = 0): ContentPack {
  const p = makeSyntheticPack();
  const readings = [...(p.readings ?? [])];
  readings[index] = { ...(readings[index] as ReadingEntry), ...patch };
  return { ...p, readings };
}

/** A chain of `levels` levels: divs around one text. */
const nested = (levels: number): ReadingNode => (levels <= 1 ? 'x' : { t: 'div', c: [nested(levels - 1)] });

describe('content pack schema: readings', () => {
  it("R38: a reading's passage, glossary, questions and pictures are stored as a checked node tree", () => {
    const pack = makeSyntheticPack();
    expect(pack.schemaVersion).toBe(4);
    expect(problems(pack)).toEqual([]);
    const reading = pack.readings?.[1] as ReadingEntry;
    const roles = JSON.stringify(reading.body);
    for (const role of ['passage', 'vertical', 'glossary', 'problem']) expect(roles).toContain(`"${role}"`);
    expect(reading.images['synthetic.png']).toBe(SYNTHETIC_PNG);
    expect(reading.blanks.map((b) => b.kind)).toEqual(['auto', 'self', 'free']);
  });

  it('R24: a reading node tree with an unknown tag or role is refused at import', () => {
    const script = { t: 'script', c: ['alert(1)'] } as unknown as ReadingNode;
    expect(problems(withReading({ body: [script] })).length).toBeGreaterThan(0);
    const badRole = { t: 'div', c: ['x'], roles: ['onclick'] } as unknown as ReadingNode;
    expect(problems(withReading({ body: [badRole] })).length).toBeGreaterThan(0);
    const attribute = { t: 'div', c: ['x'], style: 'color:red' } as unknown as ReadingNode;
    expect(problems(withReading({ body: [attribute] })).length).toBeGreaterThan(0);
  });

  it('R24: a reading tree deeper than the limit, a missing picture or a bad picture is refused', () => {
    expect(problems(withReading({ body: [nested(MAX_READING_DEPTH)], blanks: [] }))).toEqual([]);
    expect(problems(withReading({ body: [nested(MAX_READING_DEPTH + 1)], blanks: [] })).join()).toContain(
      'deeper than',
    );
    expect(problems(withReading({ body: [{ t: 'img', file: 'missing.png', alt: '' }] })).join()).toContain(
      'missing.png',
    );
    expect(
      problems(withReading({ images: { 'a.png': 'data:text/html;base64,PGI+' }, body: [] })).length,
    ).toBeGreaterThan(0);
    expect(
      problems(withReading({ images: { 'a.png': 'https://example.com/a.png' }, body: [] })).length,
    ).toBeGreaterThan(0);
  });

  it('R24: a blank that points past the list, or blanks with wrong answers, are refused', () => {
    expect(problems(withReading({ body: [{ t: 'blank', n: 9 }] })).join()).toContain('blank 9');
    const p = makeSyntheticPack();
    const reading = p.readings?.[0] as ReadingEntry;
    expect(
      problems(withReading({ blanks: [...reading.blanks, { kind: 'auto', accepted: [] }] })).length,
    ).toBeGreaterThan(0);
    expect(
      problems(withReading({ blanks: [...reading.blanks, { kind: 'free', accepted: ['x'] }] })).length,
    ).toBeGreaterThan(0);
  });

  it('R38: reading ids, lessons and order are checked', () => {
    expect(problems(withReading({ id: 'reading:x' })).length).toBeGreaterThan(0);
    expect(problems(withReading({ lesson: 0 })).length).toBeGreaterThan(0);
    expect(problems(withReading({ id: makeSyntheticPack().readings?.[1]?.id ?? '' })).join()).toContain('duplicate id');
    expect(problems(withReading({ order: 5 })).join()).toContain('order must run from 0');
  });

  it('R38: a version 1 pack imports with no readings; a version 2 pack must have them', () => {
    // A version 1 pack: words only, no readings and no grammar points.
    const { readings: _r, grammarPoints: _g, ...v1 } = makeSyntheticPack();
    void _r;
    void _g;
    const words = { ...v1, lessons: v1.lessons.filter(isWord) };
    expect(problems({ ...words, schemaVersion: 1 })).toEqual([]);
    expect(problems({ ...words, schemaVersion: 2 }).join()).toContain('readings');
    expect(problems({ ...words, readings: makeSyntheticPack().readings, schemaVersion: 1 }).join()).toContain(
      'readings',
    );
  });

  it('R38: the pack id covers the readings, and a pack without readings keeps its old id input', () => {
    const pack = makeSyntheticPack();
    expect(packIdInput(pack)).toContain('"readings"');
    expect(packIdInput({ kanji: pack.kanji, lessons: pack.lessons })).toBe(
      JSON.stringify({ kanji: pack.kanji, lessons: pack.lessons }),
    );
  });

  it('R24: a hostile reading tree 100,000 levels deep is refused without crashing the import', () => {
    const pack = withReading({ body: [], blanks: [] });
    const deep = '{"t":"div","c":['.repeat(100_000) + '"x"' + ']}'.repeat(100_000);
    const text = JSON.stringify(pack).replace('"body":[]', `"body":[${deep}]`);
    const result = parseContentPack(text, text.length);
    expect(result.ok).toBe(false);
  });
});
