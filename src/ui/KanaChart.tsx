/** The Kanas tab: the built-in kana as gojūon grids (rows: consonants, columns: vowels). See kanaGrids.ts. */
import type * as React from 'react';
import { Link } from 'react-router';
import type { KanaItem } from '../domain/items';
import styles from './BrowseScreen.module.css';
import { itemCount, itemPath } from './itemText';
import type { ListLinkState } from './BrowseScreen';
import { kanaChart, type KanaGrid } from './kanaGrids';

const GRIDS = kanaChart();
const TOTAL = GRIDS.reduce((sum, grid) => sum + grid.rows.flat().filter((cell) => cell !== null).length, 0);
const NO_SEARCH: ListLinkState = { listSearch: '' };

function Tile({ item }: { readonly item: KanaItem }): React.JSX.Element {
  return (
    <Link to={itemPath(item)} state={NO_SEARCH} className={styles.kanaTile}>
      <span className={styles.glyph} lang="ja">
        {item.kana}
      </span>
      <span className={styles.text}>{item.romaji}</span>
    </Link>
  );
}

function Grid({ grid }: { readonly grid: KanaGrid }): React.JSX.Element {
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
              <td key={c}>{cell && <Tile item={cell} />}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function KanaChart(): React.JSX.Element {
  return (
    <>
      <div className={styles.toolbar}>
        <p className={styles.count}>{itemCount(TOTAL)}</p>
      </div>
      {(['Hiragana', 'Katakana'] as const).map((script) => (
        <section key={script} className={styles.kanaScript} aria-labelledby={`kana-${script}`}>
          <h2 id={`kana-${script}`} className={styles.kanaHeading}>
            {script}
          </h2>
          {GRIDS.filter((grid) => grid.script === script).map((grid) => (
            <Grid key={grid.title} grid={grid} />
          ))}
        </section>
      ))}
    </>
  );
}
