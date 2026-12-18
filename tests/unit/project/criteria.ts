/**
 * Parsing helpers for criteria traceability (US-1.7.5, ADR-003 "Naming and traceability"). Reused by later phases.
 */

export interface Criterion {
  readonly id: string; // e.g. "US-1.4.3"
  readonly kinds: readonly ('auto' | 'demo')[];
}

const TITLE = /\b(?:it|test)\(\s*(['"`])((?:(?:US-\d+\.\d+\.\d+|R\d+|D\d+)(?:, )?)+): /g;
const CRITERION_LINE = /^(\d+)\. (\((auto|demo|auto, demo)\) )?/;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Parses the user stories of one phase from requirements.md: story headers `**US-<p>.<s> …**`, criteria lines
 *  `<n>. (auto)`, `<n>. (auto, demo)`, `<n>. (demo)` or `<n>. ` (no marker → kinds []). */
export function parsePhaseCriteria(markdown: string, phase: number): Criterion[] {
  const lines = markdown.split(/\r?\n/);
  const heading = new RegExp(`^## \\d+\\. Phase ${phase}\\b`);
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) return [];
  const story = new RegExp(`^\\*\\*US-${escapeRegExp(String(phase))}\\.(\\d+) `);
  const criteria: Criterion[] = [];
  let storyNumber: string | null = null;
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    const storyMatch = story.exec(line);
    if (storyMatch) {
      storyNumber = storyMatch[1] ?? null;
      continue;
    }
    const criterionMatch = CRITERION_LINE.exec(line);
    if (criterionMatch && storyNumber !== null) {
      const marker = criterionMatch[3];
      const kinds: ('auto' | 'demo')[] =
        marker === undefined ? [] : marker === 'auto, demo' ? ['auto', 'demo'] : [marker as 'auto' | 'demo'];
      criteria.push({ id: `US-${phase}.${storyNumber}.${criterionMatch[1]}`, kinds });
    }
  }
  return criteria;
}

/** Ids cited at the start of test titles in the given source texts. A title is the first string argument of
 *  `it(` or `test(`. It starts with one or more ids separated by ", " and then ": ", e.g. 'US-1.6.1, R24: …'. */
export function citedIds(sources: readonly string[]): Set<string> {
  const ids = new Set<string>();
  for (const source of sources) {
    for (const match of source.matchAll(TITLE)) {
      for (const id of (match[2] ?? '').split(', ')) if (id !== '') ids.add(id);
    }
  }
  return ids;
}
