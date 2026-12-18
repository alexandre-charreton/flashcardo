import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface PackageJson {
  scripts: Record<string, string>;
}

interface TsconfigSolution {
  references: { path: string }[];
}

const repoRoot = new URL('../../../', import.meta.url);

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(new URL(relativePath, repoRoot), 'utf8')) as T;
}

const scripts = readJson<PackageJson>('package.json').scripts;

describe('quality gate', () => {
  it('US-1.7.1: npm run check chains the content guard, lint, typecheck, unit tests and e2e tests and stops at the first failure', () => {
    expect(scripts.check?.split(' && ')).toEqual([
      'npm run guard',
      'npm run lint',
      'npm run typecheck',
      'npm run test:unit',
      'npm run test:e2e',
    ]);
  });

  it('US-1.7.1: lint runs ESLint with zero warnings allowed and Prettier in check mode', () => {
    expect(scripts.lint).toContain('eslint . --max-warnings=0');
    expect(scripts.lint).toContain('prettier --check .');
  });

  it('US-1.7.1: typecheck builds every TypeScript project, including tools/', () => {
    expect(scripts.typecheck).toBe('tsc -b');
    const paths = readJson<TsconfigSolution>('tsconfig.json').references.map((reference) => reference.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        './tsconfig.tools.json',
        './tsconfig.app.json',
        './tsconfig.domain.json',
        './tsconfig.test.json',
        './tsconfig.node.json',
      ]),
    );
  });

  it('US-1.7.1: test:e2e builds the two e2e deployments and then runs Playwright', () => {
    expect(scripts['test:e2e']).toBe('npm run build:e2e && playwright test');
  });

  it('US-1.7.1: e2e tests run in a phone-sized and a desktop-sized window', async () => {
    const { default: config } = await import('../../../playwright.config');
    const projects = config.projects ?? [];
    const pixel7 = projects.find((project) => project.name === 'pixel7');
    const desktop = projects.find((project) => project.name === 'desktop');
    expect(pixel7?.use?.viewport?.width).toBe(412);
    expect(pixel7?.use?.isMobile).toBe(true);
    expect(desktop?.use?.viewport).toEqual({ width: 1280, height: 800 });
  });
});
