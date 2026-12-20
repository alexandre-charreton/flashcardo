/**
 * One-time KANJIDIC2 download (T-2-05, ADR-007): `npm run fetch-kanjidic [-- --force]`.
 * KANJIDIC2 © EDRDG, CC BY-SA 4.0. The file stays in git-ignored content-src/ (R24). Certificate checks are never
 * disabled: on a TLS or network error the tool prints the error and exits 1.
 */
import { resolve } from 'node:path';
import { saveKanjidicGz } from './lib/pack/kanjidic';

const URL = 'https://www.edrdg.org/kanjidic/kanjidic2.xml.gz';
const DEST = resolve('content-src/kanjidic/kanjidic2.xml.gz');

async function main(): Promise<void> {
  const force = process.argv.includes('--force');
  const response = await fetch(URL);
  if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText} for ${URL}`);
  const saved = saveKanjidicGz(new Uint8Array(await response.arrayBuffer()), DEST, force);
  console.log(`Saved ${DEST}`);
  console.log(`size: ${saved.size} bytes`);
  console.log(`sha256: ${saved.sha256}`);
  console.log(`date_of_creation: ${saved.created ?? '(none)'}`);
  console.log(`characters: ${saved.entries}`);
}

try {
  await main();
} catch (e) {
  // fetch() reports TLS/network failures as `TypeError: fetch failed` with the real reason in `cause`.
  const error = e as Error & { cause?: unknown };
  const cause = error.cause instanceof Error ? ` (${error.cause.message})` : '';
  console.error(`fetch-kanjidic failed: ${error.message}${cause}`);
  process.exit(1);
}
