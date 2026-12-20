import { describe, expect, it } from 'vitest';
import type { ContentPack } from '../../../../src/content/schema';
import { REPORT_COUNT_KEYS, type BuildReport } from '../../../../tools/lib/pack/assemble';
import { renderBuildReport } from '../../../../tools/lib/pack/report';

// A small synthetic pack (R24): invented glosses, common words.
const PACK: ContentPack = {
  format: 'flashcardo-content-pack',
  schemaVersion: 1,
  packId: 'c'.repeat(64),
  builtAt: '2026-12-20T10:00:00.000Z',
  sources: {
    deck: { file: 'deck.apkg', sha256: 'a'.repeat(64), notes: 2 },
    gsr: { commit: '0123456789abcdef0123456789abcdef01234567' },
    kanjidic: { sha256: 'b'.repeat(64), created: '2026-01-01' },
  },
  counts: {},
  kanji: [
    {
      id: 'kanji:学',
      category: 'kanji',
      subtype: 'kanji',
      lesson: 3,
      order: 0,
      kanji: '学',
      on: ['がく'],
      kun: [],
      meanings: ['syn secret study'],
    },
  ],
  lessons: [
    {
      id: 'lesson:deck:7',
      category: 'lesson',
      subtype: 'vocab',
      lesson: 3,
      order: 0,
      source: 'deck',
      written: '学生',
      reading: 'がくせい',
      meanings: ['syn hidden gloss'],
      hints: ['+ syn hidden hint'],
      kanji: ['学', '生'],
      furigana: [{ text: '学生', reading: 'がくせい', kanji: ['学', '生'] }],
    },
  ],
};
const REPORT: BuildReport = {
  counts: Object.fromEntries(REPORT_COUNT_KEYS.map((k, i) => [k, i + 100])),
  perLesson: [{ lesson: 3, deck: 1, ue: 0, rw: 0, kanji: 1 }],
  wholeWordFurigana: ['lesson:deck:7'],
  warnings: ['1 furigana override(s) match no Lessons word'],
};

describe('renderBuildReport', () => {
  it('R24: the build report contains counts, per-lesson totals and item ids only', () => {
    const md = renderBuildReport(REPORT, PACK);
    REPORT_COUNT_KEYS.forEach((key, i) => expect(md).toContain(`| ${key} | ${i + 100} |`));
    expect(md).toContain('| 3 | 1 | 0 | 0 | 1 |');
    expect(md).toContain('- lesson:deck:7');
    expect(md).toContain('- 1 furigana override(s) match no Lessons word');
    expect(md).toContain(PACK.packId);
    expect(md).toContain('deck.apkg');
    expect(md).toContain('0123456789abcdef0123456789abcdef01234567');
    // No content: no Japanese text, no gloss, no hint.
    expect(md).not.toMatch(/[\u3040-\u30ff\u3400-\u9fff]/u);
    for (const text of ['syn secret study', 'syn hidden gloss', 'syn hidden hint']) expect(md).not.toContain(text);
    // Empty lists say so.
    const empty = renderBuildReport({ ...REPORT, wholeWordFurigana: [], warnings: [] }, PACK);
    expect(empty).toContain('## Whole-word furigana (0)\n\nNone.');
    expect(empty).toContain('## Warnings\n\nNone.');
    expect(renderBuildReport(REPORT, { ...PACK, sources: { ...PACK.sources, gsr: { commit: null } } })).toContain(
      'GSR fork commit: unknown',
    );
  });
});
