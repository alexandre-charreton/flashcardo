import { describe, expect, it } from 'vitest';
import { parseContentPack } from '../../../src/content/parsePack';
import { ContentPackSchema, packIdInput, type ContentPack, type ReadingNode } from '../../../src/content/schema';
import { makeSyntheticPack, SYNTHETIC_PNG } from '../../support/make-pack';

function problems(value: unknown): string[] {
  const result = ContentPackSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
}

type PackGrammar = Extract<ContentPack['lessons'][number], { subtype: 'grammar' }>;
const grammarOf = (pack: ContentPack): PackGrammar[] =>
  pack.lessons.filter((item): item is PackGrammar => item.subtype === 'grammar');
const parseText = (text: string) => parseContentPack(text, text.length);

/** The pack with its first grammar item changed. */
function withGrammar(patch: Partial<PackGrammar>): ContentPack {
  const pack = makeSyntheticPack();
  const first = grammarOf(pack)[0];
  return {
    ...pack,
    lessons: pack.lessons.map((item) => (item === first ? { ...first, ...patch } : item)),
  };
}

const nested = (levels: number): ReadingNode => (levels <= 1 ? 'x' : { t: 'div', c: [nested(levels - 1)] });

describe('content pack schema: grammar', () => {
  it('R30: a pack from version 3 on carries grammar items with their cues and authored options', () => {
    const pack = makeSyntheticPack();
    expect(pack.schemaVersion).toBe(4);
    expect(problems(pack)).toEqual([]);
    const [linked, plain] = grammarOf(pack);
    expect(linked).toMatchObject({ id: 'lesson:gr:4-grammar-1', subtype: 'grammar', lesson: 4, pointId: 'l4-p1' });
    expect(linked?.cues.map((c) => c.options.length)).toEqual([4, 3, 2]);
    expect(plain?.pointId).toBeUndefined();
    expect(plain?.cues[0]?.options).toHaveLength(6);
    expect(plain?.images['grammar.png']).toBe(SYNTHETIC_PNG);
    // A cue may mark several options as correct (decisions.md 2026-12-20).
    expect(linked?.cues.map((c) => c.correct)).toEqual([[0, 2], [1], [0]]);
    // After every word of lesson 4, in page order (R30, R29).
    expect(pack.lessons.map((i) => i.order)).toEqual(pack.lessons.map((_, n) => n));
    expect(pack.lessons.slice(-2).map((i) => i.id)).toEqual(['lesson:gr:4-grammar-1', 'lesson:gr:4-grammar-2']);
    expect(pack.counts).toMatchObject({ grammarItems: 2, grammarPoints: 1 });
  });

  it('R30: a grammar item with a damaged cue, link or tree is refused and named', () => {
    const [first] = grammarOf(makeSyntheticPack());
    if (!first) throw new Error('fixture has no grammar');
    const cue = first.cues[0];
    if (!cue) throw new Error('fixture grammar has no cue');
    const cases: [Partial<PackGrammar>, string][] = [
      [{ cues: [] }, 'cues'],
      [{ cues: [{ ...cue, options: [['only one']], correct: [0] }] }, 'options'],
      [{ cues: [{ ...cue, options: Array.from({ length: 7 }, () => ['x']) }] }, 'options'],
      [{ cues: [{ ...cue, correct: [4] }] }, 'correct'],
      [{ cues: [{ ...cue, correct: [] }] }, 'correct'],
      [{ cues: [{ ...cue, correct: [1, 1] }] }, 'correct'],
      [{ cues: [{ ...cue, correct: [0, 1, 2, 3] }] }, 'at least one wrong option'],
      [{ id: 'lesson:gr:x' }, 'id'],
      [{ pointId: 'l9-p9' }, 'l9-p9'],
      [{ instruction: [nested(17)] }, 'deeper than'],
      [{ cues: [{ ...cue, prompt: [{ t: 'img', file: 'gone.png', alt: '' }] }] }, 'gone.png'],
      [{ cues: [{ ...cue, prompt: [{ t: 'blank', n: 0 }] }] }, 'blank'],
      [{ instruction: [{ t: 'script', c: [] } as unknown as ReadingNode] }, 'unknown tag'],
    ];
    for (const [patch, expected] of cases) {
      const found = problems(withGrammar(patch)).join('\n');
      expect(found, JSON.stringify(patch).slice(0, 80)).toContain(expected);
    }
  });

  it('R52: grammar points are stored once with their name, reference and explanation tree', () => {
    const pack = makeSyntheticPack();
    expect(pack.grammarPoints).toEqual([
      expect.objectContaining({ id: 'l4-p1', lesson: 4, title: 'Xてください', ref: 'Genki I: p.1' }),
    ]);
    const deep = { ...pack, grammarPoints: [{ ...pack.grammarPoints?.[0], body: [nested(17)] }] };
    expect(problems(deep).join()).toContain('deeper than');
    const twice = { ...pack, grammarPoints: [...(pack.grammarPoints ?? []), ...(pack.grammarPoints ?? [])] };
    expect(problems(twice).join()).toContain('duplicate');
    expect(problems({ ...pack, grammarPoints: [{ ...pack.grammarPoints?.[0], id: 'p1' }] }).join()).toContain('id');
  });

  it("R24, R27: version 4 packs list each kanji's other readings; a version 3 pack without them still imports", () => {
    const pack = makeSyntheticPack();
    const bare = pack.kanji.map((k) => ({ ...k, alsoRead: undefined }));
    expect(problems({ ...pack, kanji: bare }).join()).toContain('alsoRead');
    expect(problems({ ...pack, schemaVersion: 3, kanji: bare })).toEqual([]);
    expect(problems({ ...pack, kanji: pack.kanji.map((k) => ({ ...k, alsoRead: ['サン'] })) }).join()).toContain(
      'hiragana',
    );
  });

  it('R24: version 1 and 2 packs still import; grammar needs version 3', () => {
    const pack = makeSyntheticPack();
    const words = pack.lessons.filter((i) => i.subtype !== 'grammar');
    const { grammarPoints: _points, ...withoutPoints } = pack;
    void _points;
    const v2 = { ...withoutPoints, schemaVersion: 2, lessons: words };
    expect(problems(v2)).toEqual([]);
    expect(parseText(JSON.stringify(v2)).ok).toBe(true);
    expect(problems({ ...v2, grammarPoints: pack.grammarPoints }).join()).toContain('version 3');
    expect(problems({ ...v2, lessons: pack.lessons }).join()).toContain('version 3');
    expect(problems(withoutPoints).join()).toContain('grammarPoints');
    expect(parseText(JSON.stringify(pack)).ok).toBe(true);
    // The pack id of an older pack does not change.
    expect(packIdInput(v2)).toBe(JSON.stringify({ kanji: v2.kanji, lessons: v2.lessons, readings: v2.readings }));
    expect(packIdInput(pack)).toContain('"grammarPoints"');
  });
});
