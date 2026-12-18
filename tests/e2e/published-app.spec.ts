import { checkDist, readDistFiles } from '../../tools/lib/dist-check';
import { expect, test } from './fixtures';

// eslint-disable-next-line no-empty-pattern -- Playwright requires an object pattern for the fixture argument.
test('US-1.6.3, R24: both e2e deployments pass the published-app check', ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'file check, not a browser check: run it once');
  for (const name of ['a', 'b']) {
    const files = readDistFiles(`dist-e2e/${name}`);
    expect(files.map((f) => f.path)).toContain('version.json');
    expect(checkDist(files), `dist-e2e/${name}`).toEqual([]);
  }
});
