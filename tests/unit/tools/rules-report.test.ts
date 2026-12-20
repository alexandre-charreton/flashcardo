import { describe, expect, it } from 'vitest';
import { readVitestJson, renderRulesReport, ticketRules, type TestResult } from '../../../tools/rules-report';

const ROOT = 'F:/repo';
const vitestJson = {
  numTotalTests: 4,
  success: false,
  testResults: [
    {
      name: 'F:/repo/tests/unit/domain/score.test.ts',
      assertionResults: [
        { title: 'R14, R4: eight correct answers make an item known', status: 'passed', ancestorTitles: ['score'] },
        { title: 'R16: the score stays between 0 and 10', status: 'failed', ancestorTitles: ['score'] },
      ],
    },
    {
      name: 'F:\\repo\\tests\\unit\\domain\\timer.test.ts',
      assertionResults: [
        { title: 'R22: the timer shrinks with the score', status: 'pending', ancestorTitles: [] },
        { title: 'R22: a todo', status: 'todo', ancestorTitles: [] },
      ],
    },
  ],
};

const result = (title: string, status: TestResult['status'] = 'passed', file = 'tests/unit/domain/a.test.ts') => ({
  title,
  status,
  file,
});

describe('rules report', () => {
  it('reads the Vitest JSON report into test results with repo-relative files', () => {
    expect(readVitestJson(vitestJson, ROOT)).toEqual([
      result('R14, R4: eight correct answers make an item known', 'passed', 'tests/unit/domain/score.test.ts'),
      result('R16: the score stays between 0 and 10', 'failed', 'tests/unit/domain/score.test.ts'),
      result('R22: the timer shrinks with the score', 'skipped', 'tests/unit/domain/timer.test.ts'),
      result('R22: a todo', 'skipped', 'tests/unit/domain/timer.test.ts'),
    ]);
    // The same on any OS: a lower-case drive letter and backslashes in the root (CI runs on Linux).
    expect(readVitestJson(vitestJson, 'f:\\repo').map((r) => r.file)).toEqual([
      'tests/unit/domain/score.test.ts',
      'tests/unit/domain/score.test.ts',
      'tests/unit/domain/timer.test.ts',
      'tests/unit/domain/timer.test.ts',
    ]);
    expect(readVitestJson({ testResults: [{ name: '/r/tests/a.test.ts', assertionResults: [] }] }, '/r')).toEqual([]);
    expect(() => readVitestJson({ testResults: 'nope' }, ROOT)).toThrow(/Vitest JSON/);
    expect(() => readVitestJson(null, ROOT)).toThrow(/Vitest JSON/);
  });

  it('counts a test file that failed to run as a failed result', () => {
    const broken = {
      testResults: [
        {
          name: 'F:/repo/tests/unit/domain/broken.test.ts',
          status: 'failed',
          message: 'Failed to load url ./missing (resolved id: ./missing)\n  at import',
          assertionResults: [],
        },
        {
          name: 'F:/repo/tests/unit/domain/hook.test.ts',
          status: 'failed',
          message: 'beforeAll failed',
          assertionResults: [{ title: 'R1: skipped by the hook', status: 'skipped' }],
        },
        {
          name: 'F:/repo/tests/unit/domain/fine.test.ts',
          status: 'failed',
          message: '',
          assertionResults: [{ title: 'R1: fails on its own', status: 'failed' }],
        },
      ],
    };
    expect(readVitestJson(broken, ROOT)).toEqual([
      result(
        'Test file failed to run: Failed to load url ./missing (resolved id: ./missing)',
        'failed',
        'tests/unit/domain/broken.test.ts',
      ),
      result('Test file failed to run: beforeAll failed', 'failed', 'tests/unit/domain/hook.test.ts'),
      result('R1: skipped by the hook', 'skipped', 'tests/unit/domain/hook.test.ts'),
      result('R1: fails on its own', 'failed', 'tests/unit/domain/fine.test.ts'),
    ]);
    const md = renderRulesReport(['R1'], readVitestJson(broken, ROOT), { commit: 'abc1234' });
    expect(md).toContain('4 tests: 0 passed, 3 failed, 1 skipped.');
    // Failures that cite none of the rules are listed by name, so a broken file is never only a number.
    const outside = md.split('\n## Failures that cite no rule\n')[1] ?? '';
    expect(outside).toContain('Test file failed to run: Failed to load url ./missing');
    expect(outside).toContain('tests/unit/domain/broken.test.ts');
    expect(outside).not.toContain('R1: fails on its own');
    expect(renderRulesReport(['R1'], [result('R1: works')], { commit: 'abc1234' })).not.toContain('cite no rule');
  });

  it('groups results by every R-number in a title and keeps the rule order', () => {
    const md = renderRulesReport(
      ['R4', 'R14', 'R32'],
      [
        result('R14, R4: eight correct answers make an item known'),
        result('R4: score 8 is known'),
        result('R33: a word in two lessons stays two items (R32)'),
        result('R140: a later rule'),
      ],
      { commit: 'abc1234' },
    );
    const sections = md.split('\n## ').slice(1);
    expect(sections.map((s) => s.split('\n')[0])).toEqual(['R4', 'R14', 'R32']);
    expect(sections[0]).toContain('R14, R4: eight correct answers make an item known');
    expect(sections[0]).toContain('R4: score 8 is known');
    expect(sections[1]).toContain('R14, R4: eight correct answers make an item known');
    expect(sections[1]).not.toContain('R140');
    expect(sections[2]).toContain('(R32)');
    expect(md).toContain('abc1234');
    expect(md).not.toContain('R33\n');
  });

  it('flags a rule with no test and shows failed tests as failed', () => {
    const md = renderRulesReport(
      ['R1', 'R2'],
      [result('R1: works'), result('R1: breaks', 'failed'), result('R1: later', 'skipped')],
      { commit: 'abc1234' },
    );
    const [r1, r2] = md.split('\n## ').slice(1);
    expect(r1).toMatch(/passed.*R1: works/);
    expect(r1).toMatch(/FAILED.*R1: breaks/);
    expect(r1).toMatch(/skipped.*R1: later/);
    expect(r2).toContain('No test cites this rule.');
    // The summary counts rules, tests, failures and uncited rules.
    expect(md).toContain('2 rules, 3 tests: 1 passed, 1 failed, 1 skipped.');
    expect(md).toContain('Rules with no test: R2.');
  });

  it('says so when every rule has a passing test', () => {
    const md = renderRulesReport(['R1'], [result('R1: works')], { commit: 'abc1234' });
    expect(md).toContain('1 rule, 1 test: 1 passed, 0 failed, 0 skipped.');
    expect(md).toContain('Every rule is cited by at least one test.');
  });
});

describe('ticket rules', () => {
  it('reads the requirements list of a ticket front matter', () => {
    expect(ticketRules('---\nid: T-3-09\nrequirements: [R2, R3,R4 ]\n---\n# x\n')).toEqual(['R2', 'R3', 'R4']);
    expect(() => ticketRules('---\nid: T-1\n---\n')).toThrow(/requirements/);
  });
});
