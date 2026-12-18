import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkFixtures,
  collectPaths,
  findForbiddenPaths,
  parseFixtureManifest,
  runGuard,
  type GuardRule,
  type GuardViolation,
} from '../../../tools/lib/guard';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const GIT_TIMEOUT = 20_000;

function rulesOf(violations: readonly GuardViolation[]): [string, GuardRule][] {
  return violations.map((found) => [found.path, found.rule]);
}

function forbiddenRules(path: string): GuardRule[] {
  return findForbiddenPaths([path]).map((found) => found.rule);
}

describe('content guard: path rules', () => {
  it('US-1.6.1: a path under content-src/ is forbidden', () => {
    expect(forbiddenRules('content-src/notes.txt')).toEqual(['content-src']);
    expect(forbiddenRules('content-src')).toEqual(['content-src']);
    expect(forbiddenRules('Content-Src/x')).toEqual(['content-src']);
    expect(forbiddenRules('docs/content-src-notes.md')).toEqual([]);
    expect(forbiddenRules('src/content-src/x.ts')).toEqual([]);
    const [found] = findForbiddenPaths(['Content-Src/x']);
    expect(found?.path).toBe('Content-Src/x');
    expect(found?.message).toContain('git rm --cached');
  });

  it('US-1.6.1: a content pack file is forbidden in any folder', () => {
    expect(forbiddenRules('content-pack.json')).toEqual(['content-pack']);
    expect(forbiddenRules('build/content-pack-v2.json')).toEqual(['content-pack']);
    expect(forbiddenRules('build/Content-Pack.JSON')).toEqual(['content-pack']);
    expect(forbiddenRules('docs/content-pack-schema.md')).toEqual([]);
    expect(forbiddenRules('my-content-pack.json')).toEqual([]);
  });

  it('US-1.6.1: Anki deck files are forbidden', () => {
    for (const path of ['x.apkg', 'X.APKG', 'y.colpkg', 'collection.anki21b', 'a/collection.anki2', 'b/c.anki21']) {
      expect(forbiddenRules(path), path).toEqual(['anki-deck']);
    }
    expect(forbiddenRules('docs/apkg-notes.md')).toEqual([]);
  });

  it('US-1.6.1: deck-like media are forbidden, and PNG is allowed only under public/ and e2e screenshots', () => {
    for (const ext of ['mp3', 'ogg', 'wav', 'm4a', 'webm', 'webp', 'jpg', 'jpeg', 'gif', 'MP3', 'JPG']) {
      expect(forbiddenRules(`public/media/sound.${ext}`), ext).toEqual(['deck-media']);
    }
    expect(forbiddenRules('docs/picture.png')).toEqual(['deck-media']);
    expect(forbiddenRules('picture.PNG')).toEqual(['deck-media']);
    expect(forbiddenRules('src/public/icon.png')).toEqual(['deck-media']);
    expect(forbiddenRules('public/icons/icon-512.png')).toEqual([]);
    expect(forbiddenRules('Public/Icons/Icon.PNG')).toEqual([]);
    expect(forbiddenRules('tests/e2e/__screenshots__/T-1-03/home.png')).toEqual([]);
    expect(findForbiddenPaths(['docs/picture.png'])[0]?.message).toContain('public/');
  });

  it('US-1.6.1: a path can break several rules and each one is reported', () => {
    expect(rulesOf(findForbiddenPaths(['content-src/content-pack.json', 'content-src/deck.apkg']))).toEqual([
      ['content-src/content-pack.json', 'content-src'],
      ['content-src/content-pack.json', 'content-pack'],
      ['content-src/deck.apkg', 'content-src'],
      ['content-src/deck.apkg', 'anki-deck'],
    ]);
  });

  it('US-1.6.1: ordinary code and docs paths pass', () => {
    expect(
      findForbiddenPaths([
        'src/main.tsx',
        'docs/discovery/apkg-report.md',
        'public/icons/icon-192.png',
        'public/icons/icon.svg',
        'package.json',
        '.gitignore',
        'tests/fixtures/MANIFEST.json',
      ]),
    ).toEqual([]);
  });
});

describe('content guard: fixture rules', () => {
  const generator = 'tools/gen-fixture.ts';
  const fixture = 'tests/fixtures/mini.json';
  const manifestOf = (generatorPath: string) => ({
    fixtures: [{ file: fixture, generator: generatorPath, description: 'made-up words' }],
  });

  it('US-1.6.5: a file in tests/fixtures/ that is not declared in MANIFEST.json fails the guard (rules)', () => {
    const tracked = ['tests/fixtures/MANIFEST.json', 'tests/fixtures/README.md', fixture, 'tests/fixtures/extra.txt'];
    expect(rulesOf(checkFixtures([...tracked, generator], manifestOf(generator)))).toEqual([
      ['tests/fixtures/extra.txt', 'fixture-undeclared'],
    ]);
    expect(rulesOf(checkFixtures(['tests/fixtures/extra.txt'], null))).toEqual([
      ['tests/fixtures/extra.txt', 'fixture-undeclared'],
    ]);
    expect(rulesOf(checkFixtures(['Tests/Fixtures/Upper.txt'], { fixtures: [] }))).toEqual([
      ['Tests/Fixtures/Upper.txt', 'fixture-undeclared'],
    ]);
    expect(checkFixtures(['tests/unit/a.test.ts', 'tests/fixtures/README.md'], null)).toEqual([]);
  });

  it('US-1.6.5: a declared fixture whose generator does not exist fails the guard (rules)', () => {
    const found = checkFixtures([fixture], manifestOf('tools/missing.ts'));
    expect(rulesOf(found)).toEqual([[fixture, 'fixture-generator-missing']]);
    expect(found[0]?.message).toContain('tools/missing.ts');
  });

  it('US-1.6.5: an invalid MANIFEST.json fails the guard (rules)', () => {
    expect(rulesOf(checkFixtures(['tests/fixtures/MANIFEST.json'], null))).toEqual([
      ['tests/fixtures/MANIFEST.json', 'fixture-manifest-invalid'],
    ]);
    expect(checkFixtures([], null)).toEqual([]);
  });

  it('US-1.6.5: parseFixtureManifest accepts only {"fixtures": [...]} with three non-empty strings per entry', () => {
    expect(parseFixtureManifest('{ "fixtures": [] }\n')).toEqual({ fixtures: [] });
    expect(
      parseFixtureManifest(
        JSON.stringify({ fixtures: [{ file: fixture, generator, description: 'made-up words', extra: 1 }] }),
      ),
    ).toEqual({ fixtures: [{ file: fixture, generator, description: 'made-up words' }] });
    for (const text of [
      'not json',
      'null',
      '[]',
      '"fixtures"',
      '{}',
      '{ "fixtures": {} }',
      '{ "fixtures": [null] }',
      '{ "fixtures": [[]] }',
      '{ "fixtures": [{ "file": "a", "generator": "b" }] }',
      '{ "fixtures": [{ "file": "", "generator": "b", "description": "c" }] }',
      '{ "fixtures": [{ "file": "a", "generator": 1, "description": "c" }] }',
      '{ "fixtures": [{ "file": "a", "generator": "b", "description": "" }] }',
    ]) {
      expect(parseFixtureManifest(text), text).toBeNull();
    }
  });
});

describe('content guard: this repository', () => {
  it(
    'US-1.6.1, R24: this repository contains no content-src, content pack or deck file',
    () => {
      expect(runGuard(repoRoot)).toEqual([]);
    },
    GIT_TIMEOUT,
  );
});

describe('content guard: git repositories', () => {
  let dir = '';

  afterEach(() => {
    vi.unstubAllEnvs();
    if (dir !== '') rmSync(dir, { recursive: true, force: true });
    dir = '';
  });

  function git(...args: string[]): void {
    execFileSync('git', args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
  }

  function commit(message: string): void {
    git(
      '-c',
      'user.name=test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'core.autocrlf=false',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '--no-verify',
      '-m',
      message,
    );
  }

  function write(path: string, text = 'synthetic'): void {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }

  function newRepo(): void {
    dir = mkdtempSync(join(tmpdir(), 'flashcardo-guard-'));
    git('init', '-b', 'main');
    write('README.md', 'synthetic readme');
    write('.gitignore', 'content-src/\n*.apkg\n');
    git('add', 'README.md', '.gitignore');
    commit('initial');
  }

  function runCli(): ReturnType<typeof spawnSync> {
    return spawnSync(
      process.execPath,
      [resolve('node_modules/tsx/dist/cli.mjs'), resolve('tools/check-content-guard.ts'), '--repo', dir],
      { encoding: 'utf8' },
    );
  }

  it(
    'US-1.6.2: a commit that force-adds a content-src file fails the guard',
    () => {
      newRepo();
      write('content-src/notes.txt');
      git('add', '-f', 'content-src/notes.txt');
      commit('add notes');
      expect(rulesOf(runGuard(dir))).toEqual([['content-src/notes.txt', 'content-src']]);
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.2: a forbidden file stays a violation after a later commit deletes it',
    () => {
      newRepo();
      write('content-src/deck.apkg');
      write('content-pack.json', '{}');
      git('add', '-f', 'content-src/deck.apkg', 'content-pack.json');
      commit('add deck');
      git('rm', '-q', '--cached', 'content-src/deck.apkg', 'content-pack.json');
      commit('remove deck');
      expect(collectPaths(dir).tracked).toEqual(['.gitignore', 'README.md']);
      expect(rulesOf(runGuard(dir))).toEqual([
        ['content-pack.json', 'content-pack'],
        ['content-src/deck.apkg', 'anki-deck'],
        ['content-src/deck.apkg', 'content-src'],
      ]);
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.2: a forbidden file added in the root commit and renamed later is found even with log.showRoot=false and diff.renames=true',
    () => {
      // User settings are simulated through the environment of the git child processes only; no git config is written.
      const settings: [string, string][] = [
        ['log.showRoot', 'false'],
        ['diff.renames', 'true'],
        ['diff.relative', 'true'],
      ];
      vi.stubEnv('GIT_CONFIG_COUNT', String(settings.length));
      settings.forEach(([key, value], index) => {
        vi.stubEnv(`GIT_CONFIG_KEY_${index}`, key);
        vi.stubEnv(`GIT_CONFIG_VALUE_${index}`, value);
      });
      dir = mkdtempSync(join(tmpdir(), 'flashcardo-guard-'));
      git('init', '-b', 'main');
      write('content-src/notes.txt');
      git('add', '-f', 'content-src/notes.txt');
      commit('root commit with a forbidden file');
      git('mv', 'content-src/notes.txt', 'notes.txt');
      commit('rename it out of content-src');
      expect(collectPaths(dir).tracked).toEqual(['notes.txt']);
      expect(rulesOf(runGuard(dir))).toEqual([['content-src/notes.txt', 'content-src']]);
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.2: a staged but uncommitted deck file fails the guard',
    () => {
      dir = mkdtempSync(join(tmpdir(), 'flashcardo-guard-'));
      git('init', '-b', 'main');
      write('deck.apkg');
      git('add', '-f', 'deck.apkg');
      expect(collectPaths(dir)).toEqual({ tracked: ['deck.apkg'], all: ['deck.apkg'] });
      expect(rulesOf(runGuard(dir))).toEqual([['deck.apkg', 'anki-deck']]);
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.2: the guard command exits 1 and names the file',
    () => {
      newRepo();
      write('content-src/notes.txt');
      git('add', '-f', 'content-src/notes.txt');
      commit('add notes');
      const result = runCli();
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('content-src: content-src/notes.txt — ');
      expect(result.stderr).toContain('Content guard: 1 violation(s)');
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.2: the guard command exits 0 on a clean repository',
    () => {
      newRepo();
      write('content-src/notes.txt'); // ignored and not added: the guard only checks the index and the history
      const result = runCli();
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Content guard: OK (2 paths checked)');
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.2: the guard fails with exit 2 outside a git work tree',
    () => {
      dir = mkdtempSync(join(tmpdir(), 'flashcardo-guard-'));
      expect(() => runGuard(dir)).toThrow(/not a git work tree/);
      expect(runCli().status).toBe(2);
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.5: a file in tests/fixtures/ that is not declared in MANIFEST.json fails the guard',
    () => {
      newRepo();
      write('tests/fixtures/MANIFEST.json', '{ "fixtures": [] }\n');
      write('tests/fixtures/README.md', 'synthetic');
      write('tests/fixtures/words.json', '["foo", "bar"]');
      git('add', 'tests');
      commit('fixtures');
      expect(rulesOf(runGuard(dir))).toEqual([['tests/fixtures/words.json', 'fixture-undeclared']]);
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.5: a declared fixture whose generator does not exist fails the guard',
    () => {
      newRepo();
      const entry = { file: 'tests/fixtures/words.json', generator: 'tools/gen.ts', description: 'x' };
      // Declared twice: the guard reports the file once.
      write('tests/fixtures/MANIFEST.json', JSON.stringify({ fixtures: [entry, entry] }));
      write('tests/fixtures/words.json', '["foo", "bar"]');
      write('tools/gen.ts', 'export {};'); // exists in the working tree, but is not tracked
      git('add', 'tests');
      commit('fixtures');
      expect(rulesOf(runGuard(dir))).toEqual([['tests/fixtures/words.json', 'fixture-generator-missing']]);
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.5: a declared fixture with an existing generator passes',
    () => {
      newRepo();
      const manifest = {
        fixtures: [{ file: 'tests/fixtures/words.json', generator: 'tools/gen.ts', description: 'x' }],
      };
      write('tests/fixtures/MANIFEST.json', JSON.stringify(manifest));
      write('tests/fixtures/README.md', 'synthetic');
      write('tests/fixtures/words.json', '["foo", "bar"]');
      write('tools/gen.ts', 'export {};');
      git('add', 'tests', 'tools');
      commit('fixtures');
      expect(runGuard(dir)).toEqual([]);
    },
    GIT_TIMEOUT,
  );

  it(
    'US-1.6.5: an invalid MANIFEST.json fails the guard',
    () => {
      newRepo();
      write('tests/fixtures/MANIFEST.json', '{ "fixtures": [{ "file": "tests/fixtures/words.json" }] }');
      write('tests/fixtures/words.json', '["foo"]');
      git('add', 'tests');
      commit('fixtures');
      expect(rulesOf(runGuard(dir))).toEqual([
        ['tests/fixtures/MANIFEST.json', 'fixture-manifest-invalid'],
        ['tests/fixtures/words.json', 'fixture-undeclared'],
      ]);
      rmSync(join(dir, 'tests/fixtures/MANIFEST.json')); // tracked but missing from the working tree
      expect(rulesOf(runGuard(dir))).toContainEqual(['tests/fixtures/MANIFEST.json', 'fixture-manifest-invalid']);
    },
    GIT_TIMEOUT,
  );
});
