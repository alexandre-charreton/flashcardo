import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { citedIds, parsePhaseCriteria } from './criteria';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const requirements = readFileSync(join(repoRoot, 'docs/requirements.md'), 'utf8');

/** Every *.ts / *.tsx file under tests/, except tests/fixtures/. */
function testSources(dir = join(repoRoot, 'tests')): string[] {
  const sources: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (relative(join(repoRoot, 'tests'), path).replace(/\\/g, '/') !== 'fixtures')
        sources.push(...testSources(path));
    } else if (/\.tsx?$/.test(entry.name)) {
      sources.push(readFileSync(path, 'utf8'));
    }
  }
  return sources;
}

const PHASE_2_RULES = [
  'R24',
  'R25',
  'R26',
  'R27',
  'R28',
  'R29',
  'R31',
  'R32',
  'R34',
  'R35',
  'R36',
  'R37',
  'R49',
] as const;

/** T-3-09: the requirements of the Phase 3 tickets (engine). */
const PHASE_3_RULES = [
  'R2',
  'R3',
  'R4',
  'R10',
  'R11',
  'R12',
  'R13',
  'R14',
  'R15',
  'R16',
  'R17',
  'R18',
  'R19',
  'R20',
  'R21',
  'R22',
  'R23',
  'R25',
  'R27',
  'R33',
  'R34',
  'R35',
  'R36',
  'R37',
  'R39',
  'R40',
  'R43',
  'R44',
  'R45',
  'R46',
  'R47',
  'R48',
  'R50',
] as const;

/** T-4-08: the requirements of the Phase 4 tickets (core UI), proven at the UI level (not only in src/domain tests). */
const PHASE_4_RULES = [
  'R1',
  'R2',
  'R3',
  'R4',
  'R10',
  'R11',
  'R12',
  'R13',
  'R14',
  'R15',
  'R17',
  'R18',
  'R19',
  'R20',
  'R21',
  'R22',
  'R23',
  'R25',
  'R27',
  'R34',
  'R35',
  'R36',
  'R37',
  'R43',
  'R44',
  'R45',
  'R46',
  'R47',
  'R48',
  'R49',
  'R51',
  'R52',
] as const;

/** Where UI-level proofs live: component, storage and app tests, and the end-to-end flows. */
const UI_LEVEL_DIRS = ['tests/unit/ui', 'tests/unit/data', 'tests/unit/app', 'tests/e2e'];

/** T-5-07: the rules of the Phase 5 tickets (sync), and where sync tests live. */
const PHASE_5_RULES = ['D3', 'D4', 'R24', 'R46'] as const;
const SYNC_TEST_DIRS = ['tests/unit/sync', 'tests/unit/app', 'tests/unit/tools', 'tests/e2e'];

/** T-6-06: the rules of the Phase 6 tickets (reading). */
const PHASE_6_RULES = ['R8', 'R9', 'R38', 'R39', 'R40', 'R41', 'R42'] as const;

/** T-7-06: the rules of the Phase 7 tickets (grammar). */
const PHASE_7_RULES = ['R30', 'R52'] as const;

const autoIds = (phase: number) =>
  parsePhaseCriteria(requirements, phase)
    .filter((criterion) => criterion.kinds.includes('auto'))
    .map((criterion) => criterion.id);

describe('criteria coverage', () => {
  it('US-1.7.5: every (auto) criterion of Phase 1 is cited by at least one test title', () => {
    const cited = citedIds(testSources());
    const uncited = autoIds(1).filter((id) => !cited.has(id));
    expect(uncited, `(auto) criteria with no test title citing them: ${uncited.join(', ')}`).toEqual([]);
  });

  it('Phase 2 traceability: every Phase 2 rule is cited by at least one test title', () => {
    const cited = citedIds(testSources());
    const uncited = PHASE_2_RULES.filter((id) => !cited.has(id));
    expect(uncited, `Phase 2 rules with no test title citing them: ${uncited.join(', ')}`).toEqual([]);
  });

  it('Phase 3 traceability: every Phase 3 rule is cited by at least one test title', () => {
    const cited = citedIds(testSources());
    const uncited = PHASE_3_RULES.filter((id) => !cited.has(id));
    expect(uncited, `Phase 3 rules with no test title citing them: ${uncited.join(', ')}`).toEqual([]);
  });

  it('Phase 4: every Phase 4 rule is cited by a UI-level test title', () => {
    const cited = citedIds(UI_LEVEL_DIRS.flatMap((dir) => testSources(join(repoRoot, dir))));
    const uncited = PHASE_4_RULES.filter((id) => !cited.has(id));
    expect(uncited, `Phase 4 rules with no UI-level test title citing them: ${uncited.join(', ')}`).toEqual([]);
  });

  it('Phase 5 traceability: every Phase 5 rule is cited by a sync test title', () => {
    const cited = citedIds(SYNC_TEST_DIRS.flatMap((dir) => testSources(join(repoRoot, dir))));
    const uncited = PHASE_5_RULES.filter((id) => !cited.has(id));
    expect(uncited, `Phase 5 rules with no sync test title citing them: ${uncited.join(', ')}`).toEqual([]);
  });

  it('Phase 6 traceability: every Phase 6 rule is cited by a test title', () => {
    const cited = citedIds(testSources());
    const uncited = PHASE_6_RULES.filter((id) => !cited.has(id));
    expect(uncited, `Phase 6 rules with no test title citing them: ${uncited.join(', ')}`).toEqual([]);
  });

  it('Phase 7 traceability: every Phase 7 rule is cited by a test title', () => {
    const cited = citedIds(testSources());
    const uncited = PHASE_7_RULES.filter((id) => !cited.has(id));
    expect(uncited, `Phase 7 rules with no test title citing them: ${uncited.join(', ')}`).toEqual([]);
  });

  it('US-1.7.5: every R-rule of the requirements is cited by at least one test title', () => {
    const rules = [...requirements.matchAll(/^- (R\d+)\. /gm)].map((m) => m[1] ?? '');
    expect(rules).toEqual(Array.from({ length: 52 }, (_, n) => `R${String(n + 1)}`));
    const cited = citedIds(testSources());
    const uncited = rules.filter((id) => !cited.has(id));
    expect(uncited, `rules with no test title citing them: ${uncited.join(', ')}`).toEqual([]);
  });

  it('US-1.7.5: the Phase 1 stories have the expected (auto) criteria', () => {
    expect(autoIds(1)).toEqual([
      'US-1.1.1',
      'US-1.1.2',
      'US-1.1.3',
      'US-1.1.4',
      'US-1.1.5',
      'US-1.2.4',
      'US-1.2.5',
      'US-1.3.1',
      'US-1.3.2',
      'US-1.4.2',
      'US-1.4.3',
      'US-1.4.4',
      'US-1.4.5',
      'US-1.4.6',
      'US-1.4.7',
      'US-1.5.1',
      'US-1.5.2',
      'US-1.6.1',
      'US-1.6.2',
      'US-1.6.3',
      'US-1.6.5',
      'US-1.7.1',
      'US-1.7.3',
    ]);
  });

  it('US-1.7.5: the parser reads criteria markers and cited ids', () => {
    const markdown = [
      '## 3. Phase 2 — Other',
      '**US-2.1 Not this phase.**',
      '1. (auto) ignored',
      '## 4. Phase 7 — Synthetic',
      'Intro text.',
      '1. A numbered line before any story is ignored.',
      '**US-7.1 First story.** As a tester…',
      '1. (auto) Given a thing, then it works.',
      '   continued line',
      '2. (auto, demo) Given both kinds.',
      '3. (demo) Given a demo only.',
      '4. Given no marker.',
      '**US-7.2 Second story.**',
      '1. (auto) Another one.',
      '## 5. Next section',
      '**US-7.3 Outside the section.**',
      '1. (auto) ignored',
    ].join('\n');
    expect(parsePhaseCriteria(markdown, 7)).toEqual([
      { id: 'US-7.1.1', kinds: ['auto'] },
      { id: 'US-7.1.2', kinds: ['auto', 'demo'] },
      { id: 'US-7.1.3', kinds: ['demo'] },
      { id: 'US-7.1.4', kinds: [] },
      { id: 'US-7.2.1', kinds: ['auto'] },
    ]);
    expect(parsePhaseCriteria(markdown, 9)).toEqual([]);
    expect(parsePhaseCriteria('## 4. Phase 7\r\n**US-7.1 S.**\r\n1. (auto) x\r\n', 7)).toEqual([
      { id: 'US-7.1.1', kinds: ['auto'] },
    ]);

    const sources = [
      "it('US-9.1.1: a single id', () => {});",
      'test("US-9.1.2, R24, D4: several ids", async () => {});',
      'it(`US-9.1.3: a template title`, () => {});',
      "it(\n  'US-9.1.4: a title on the next line',\n  () => {},\n);",
      "it('no id here', () => {});",
      "split('US-9.9.9: not a test call');",
      "it('US-9.1.5 without a colon', () => {});",
      "describe('US-9.9.8: describe titles do not count', () => {});",
    ];
    expect([...citedIds(sources)].sort()).toEqual(['D4', 'R24', 'US-9.1.1', 'US-9.1.2', 'US-9.1.3', 'US-9.1.4']);
  });
});
