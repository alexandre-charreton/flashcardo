/**
 * Build report as markdown (docs/architecture.md §10.4): counts, per-lesson totals, item ids and source hashes only,
 * never a word or a gloss (R24). Written next to the pack in git-ignored content-src/build/.
 */
import type { ContentPack } from '../../../src/content/schema';
import type { BuildReport } from './assemble';

const list = (items: readonly string[]): string[] => (items.length > 0 ? items.map((i) => `- ${i}`) : ['None.']);

/** One reading in the report: its id and counts only (R24). `dropped` = buttons and icons removed (ADR-018 §2). */
export interface ReadingReportRow {
  readonly id: string;
  readonly lesson: number;
  readonly auto: number;
  readonly self: number;
  readonly free: number;
  readonly pictures: number;
  readonly dropped: number;
}

function readingSection(rows: readonly ReadingReportRow[]): string[] {
  const sum = (key: 'auto' | 'self' | 'free' | 'pictures' | 'dropped'): number => rows.reduce((s, r) => s + r[key], 0);
  return [
    `## Readings (${rows.length})`,
    '',
    '| Reading | Lesson | Auto | Self-marked | Ungraded | Pictures | Dropped |',
    '|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.id} | ${r.lesson} | ${r.auto} | ${r.self} | ${r.free} | ${r.pictures} | ${r.dropped} |`),
    `| Total | | ${sum('auto')} | ${sum('self')} | ${sum('free')} | ${sum('pictures')} | ${sum('dropped')} |`,
    '',
  ];
}

export function renderBuildReport(
  report: BuildReport,
  pack: ContentPack,
  readings: readonly ReadingReportRow[] = [],
): string {
  const { deck, gsr, kanjidic } = pack.sources;
  return [
    '# Content pack build report',
    '',
    `- Built: ${pack.builtAt}`,
    `- Pack id: ${pack.packId}`,
    `- Deck: ${deck.file} (${deck.notes} notes, SHA-256 ${deck.sha256})`,
    `- GSR fork commit: ${gsr.commit ?? 'unknown'}`,
    `- KANJIDIC2: created ${kanjidic.created ?? 'unknown'}, SHA-256 ${kanjidic.sha256}`,
    '',
    '## Counts',
    '',
    '| Count | Value |',
    '|---|---|',
    ...Object.entries(report.counts).map(([key, value]) => `| ${key} | ${value} |`),
    '',
    '## Per lesson',
    '',
    '| Lesson | Deck | UE | RW | Kanji |',
    '|---|---|---|---|---|',
    ...report.perLesson.map((r) => `| ${r.lesson} | ${r.deck} | ${r.ue} | ${r.rw} | ${r.kanji} |`),
    '',
    `## Whole-word furigana (${report.wholeWordFurigana.length})`,
    '',
    ...list(report.wholeWordFurigana),
    '',
    '## Warnings',
    '',
    ...list(report.warnings),
    '',
    ...readingSection(readings),
  ].join('\n');
}
