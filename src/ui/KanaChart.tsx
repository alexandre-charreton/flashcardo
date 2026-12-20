/**
 * The Kanas tab: the built-in kana as gojūon grids (rows: consonants, columns: vowels), one script per page
 * (user requests 2026-12-20). `?script=katakana` shows katakana; anything else shows hiragana. See kanaGrids.ts.
 */
import type * as React from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { KanaItem } from '../domain/items';
import styles from './BrowseScreen.module.css';
import type { ListLinkState } from './BrowseScreen';
import { itemCount, itemPath } from './itemText';
import { kanaChart, type KanaGrid } from './kanaGrids';

type Script = KanaGrid['script'];
const SCRIPTS: readonly { readonly script: Script; readonly to: string }[] = [
  { script: 'Hiragana', to: '/browse/kana' },
  { script: 'Katakana', to: '/browse/kana?script=katakana' },
];
const GRIDS = kanaChart();
const gridsOf = (script: Script): KanaGrid[] => GRIDS.filter((grid) => grid.script === script);
const countOf = (grids: readonly KanaGrid[]): number =>
  grids.reduce((sum, grid) => sum + grid.rows.flat().filter((cell) => cell !== null).length, 0);

function Tile({ item, state }: { readonly item: KanaItem; readonly state: ListLinkState }): React.JSX.Element {
  return (
    <Link to={itemPath(item)} state={state} className={styles.kanaTile}>
      <span className={styles.glyph} lang="ja">
        {item.kana}
      </span>
      <span className={styles.text}>{item.romaji}</span>
    </Link>
  );
}

function Grid({ grid, state }: { readonly grid: KanaGrid; readonly state: ListLinkState }): React.JSX.Element {
  return (
    <table
      aria-label={`${grid.script}, ${grid.title.toLowerCase()}`}
      className={grid.columns === 3 ? `${styles.kanaGrid} ${styles.kanaGrid3}` : styles.kanaGrid}
    >
      <caption className={styles.kanaCaption}>{grid.title}</caption>
      <tbody>
        {grid.rows.map((row, r) => (
          <tr key={r}>
            {row.map((cell, c) => (
              <td key={c}>{cell && <Tile item={cell} state={state} />}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function KanaChart(): React.JSX.Element {
  const [searchParams] = useSearchParams();
  const { search } = useLocation();
  const current: Script = searchParams.get('script') === 'katakana' ? 'Katakana' : 'Hiragana';
  const grids = gridsOf(current);
  // The detail page's back link returns to this script.
  const state: ListLinkState = { listSearch: current === 'Katakana' ? search : '' };
  return (
    <>
      <div className={styles.toolbar}>
        <p className={styles.count}>{itemCount(countOf(grids))}</p>
        <nav aria-label="Script" className={styles.scriptSwitch}>
          {SCRIPTS.map(({ script, to }) => (
            <Link
              key={script}
              to={to}
              replace
              className={styles.scriptOption}
              aria-current={script === current ? 'page' : undefined}
            >
              {script}
            </Link>
          ))}
        </nav>
      </div>
      {grids.map((grid) => (
        <Grid key={grid.title} grid={grid} state={state} />
      ))}
    </>
  );
}
