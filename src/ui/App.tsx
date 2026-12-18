import type * as React from 'react';
import styles from './App.module.css';

export interface AppProps {
  readonly versionLabel: string;
}

export function App({ versionLabel }: AppProps): React.JSX.Element {
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Hello Flashcardo</h1>
      <p className={styles.version} data-testid="version-label">
        {versionLabel}
      </p>
    </main>
  );
}
