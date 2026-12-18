/**
 * Published-app check CLI (ADR-004; R24, US-1.6.3). Part of `npm run build`.
 *
 *   tsx tools/check-dist.ts <dir>
 *
 * Exit 0: the build contains only app code within the budgets. Exit 1: one stderr line per violation.
 */
import { checkDist, countJapanese, readDistFiles } from './lib/dist-check.js';

function main(): number {
  const dir = process.argv[2];
  if (dir === undefined || dir === '' || process.argv.length > 3) {
    console.error('Usage: tsx tools/check-dist.ts <dir>');
    return 1;
  }
  const files = readDistFiles(dir);
  const violations = checkDist(files);
  if (violations.length > 0) {
    for (const found of violations) console.error(`${found.rule}: ${found.path} — ${found.message}`);
    console.error(`Published-app check: ${violations.length} violation(s)`);
    return 1;
  }
  const bytes = files.reduce((sum, file) => sum + file.bytes.length, 0);
  const { kanji, kana } = countJapanese(files);
  console.log(`Published-app check: OK (${files.length} files, ${bytes} bytes, ${kanji} kanji, ${kana} kana)`);
  return 0;
}

process.exitCode = main();
