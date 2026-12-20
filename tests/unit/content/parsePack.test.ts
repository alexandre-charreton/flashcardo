import { describe, expect, it } from 'vitest';
import { parseContentPack, type ParsePackResult } from '../../../src/content/parsePack';
import { MAX_PACK_BYTES } from '../../../src/content/schema';
import { makeSyntheticPack } from '../../support/make-pack';

const NOT_JSON = 'This file is not a Flashcardo content pack (it is not valid JSON).';
const NOT_A_PACK = 'This file is not a Flashcardo content pack.';

/** Parses a value the way the importer does: serialised text plus its UTF-8 byte length. */
function parseValue(value: unknown): ParsePackResult {
  const text = JSON.stringify(value);
  return parseContentPack(text, new TextEncoder().encode(text).length);
}

function errorOf(result: ParsePackResult) {
  if (result.ok) throw new Error('expected a failure');
  return result.error;
}

describe('parseContentPack', () => {
  it('R24: a valid pack file is accepted', () => {
    const pack = makeSyntheticPack();
    const result = parseValue(pack);
    expect(result).toEqual({ ok: true, pack });
  });

  it('R24: a file larger than 64 MiB is rejected before parsing', () => {
    // The text is valid, so only the size check can reject it.
    const text = JSON.stringify(makeSyntheticPack());
    expect(parseContentPack(text, MAX_PACK_BYTES).ok).toBe(true);
    expect(errorOf(parseContentPack(text, MAX_PACK_BYTES + 1))).toEqual({
      kind: 'too-large',
      message: 'This file is too large to be a Flashcardo content pack.',
      details: [],
    });
    // Not even JSON: the size check still comes first.
    expect(errorOf(parseContentPack('{', MAX_PACK_BYTES + 1)).kind).toBe('too-large');
  });

  it('R24: a file that is not JSON is rejected with a clear message', () => {
    for (const text of ['', 'hello', '{"format": "flashcardo-content-pack",', '\uFEFF{}', 'PK\u0003\u0004']) {
      expect(errorOf(parseContentPack(text, text.length))).toEqual({
        kind: 'not-json',
        message: NOT_JSON,
        details: [],
      });
    }
  });

  it('R24: JSON that is not a Flashcardo pack is rejected', () => {
    const { format: _format, ...noFormat } = makeSyntheticPack();
    void _format;
    const values: unknown[] = [
      null,
      42,
      'flashcardo-content-pack',
      true,
      [],
      [makeSyntheticPack()],
      {},
      noFormat,
      { ...makeSyntheticPack(), format: 'anki-deck' },
    ];
    for (const value of values) {
      expect(errorOf(parseValue(value))).toEqual({ kind: 'not-a-pack', message: NOT_A_PACK, details: [] });
    }
  });

  it('R24: a pack with another schema version asks for a rebuild', () => {
    expect(errorOf(parseValue({ ...makeSyntheticPack(), schemaVersion: 4 }))).toEqual({
      kind: 'wrong-version',
      message:
        'This content pack has schema version 4; this app needs version 3. ' +
        'Rebuild it on the PC with "npm run build-content-pack" and import the new file.',
      details: [],
    });
    expect(errorOf(parseValue({ ...makeSyntheticPack(), schemaVersion: 0 })).kind).toBe('wrong-version');
    // A missing or non-numeric version is a damaged pack, not another version.
    const { schemaVersion: _v, ...noVersion } = makeSyntheticPack();
    void _v;
    expect(errorOf(parseValue(noVersion)).kind).toBe('invalid');
    expect(errorOf(parseValue({ ...makeSyntheticPack(), schemaVersion: '1' })).kind).toBe('invalid');
  });

  it('R24: an invalid pack lists at most 5 problems with their paths', () => {
    const pack = makeSyntheticPack();
    const broken = {
      ...pack,
      extra: true,
      packId: 'nope',
      kanji: pack.kanji.map((k) => ({ ...k, on: ['カタカナ'] })),
    };
    const error = errorOf(parseValue(broken));
    expect(error.kind).toBe('invalid');
    // 1 unknown key + 1 packId + 3 readings = 5 problems at least; the count is exact, the details are capped.
    expect(error.message).toMatch(/^This content pack is damaged or incomplete \((\d+) problems found\)\.$/);
    const count = Number(/\((\d+) problems/.exec(error.message)?.[1]);
    expect(count).toBeGreaterThanOrEqual(5);
    expect(error.details).toHaveLength(5);
    expect(error.details).toContain('packId: must be 64 hex characters');
    expect(error.details).toContain('kanji.0.on.0: readings must be hiragana');
    expect(error.details.some((d) => d.startsWith('(root): Unrecognized key'))).toBe(true);

    // A single problem is listed alone, with its full path.
    const one = errorOf(parseValue({ ...pack, kanji: [{ ...pack.kanji[0], meanings: [] }, ...pack.kanji.slice(1)] }));
    expect(one.message).toBe('This content pack is damaged or incomplete (1 problems found).');
    expect(one.details).toHaveLength(1);
    expect(one.details[0]).toMatch(/^kanji\.0\.meanings: /);
  });

  it('R24: parseContentPack never throws', () => {
    const full = JSON.stringify(makeSyntheticPack());
    const inputs: string[] = [];
    // 20 truncations of a real pack, at evenly spaced cut points.
    for (let i = 0; i < 20; i += 1) inputs.push(full.slice(0, Math.floor((full.length * i) / 20)));
    // Literals and odd shapes.
    inputs.push('null', '[]', '0', '-1e309', '"text"', 'true', '{}', '[[[[[]]]]]', '{"format":null}');
    inputs.push('{"format":"flashcardo-content-pack"}', '{"format":"flashcardo-content-pack","schemaVersion":1}');
    inputs.push('{"format":"flashcardo-content-pack","schemaVersion":1,"kanji":null,"lessons":{}}');
    inputs.push('{"format":"flashcardo-content-pack","schemaVersion":1,"kanji":[null,1,"x"],"lessons":[[]]}');
    inputs.push('{"__proto__":{"format":"flashcardo-content-pack"}}');
    // Deep junk: nested arrays and objects.
    let deepArray = '0';
    let deepObject = '0';
    for (let i = 0; i < 2000; i += 1) {
      deepArray = `[${deepArray}]`;
      deepObject = `{"a":${deepObject}}`;
    }
    inputs.push(deepArray, deepObject);
    inputs.push(`{"format":"flashcardo-content-pack","schemaVersion":1,"kanji":${deepArray},"lessons":${deepObject}}`);
    // Packs with fields of the wrong type, one field at a time.
    const pack = makeSyntheticPack();
    const keys = Object.keys(pack) as (keyof typeof pack)[];
    for (const key of keys.filter((k) => k !== 'format' && k !== 'schemaVersion')) {
      inputs.push(JSON.stringify({ ...pack, [key]: [null, { x: [1] }] }));
    }
    const lessons = pack.lessons.map((l) => ({ ...l, furigana: 'x', example: { jp: [{}], en: 1 } }));
    inputs.push(JSON.stringify({ ...pack, lessons }));
    while (inputs.length < 50)
      inputs.push(`{"format":"flashcardo-content-pack","schemaVersion":1,"n":${inputs.length}}`);

    expect(inputs).toHaveLength(50);
    for (const text of inputs) {
      let result: ParsePackResult | undefined;
      expect(() => {
        result = parseContentPack(text, text.length);
      }).not.toThrow();
      expect(result?.ok).toBe(false);
      if (result && !result.ok) {
        expect(result.error.message.length).toBeGreaterThan(0);
        expect(result.error.details.length).toBeLessThanOrEqual(5);
      }
    }
  });
});
