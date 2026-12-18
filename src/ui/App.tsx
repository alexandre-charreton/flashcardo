import type * as React from 'react';
import styles from './App.module.css';
import { UpdateBanner } from './UpdateBanner';
import type { UpdatePrompt } from './updatePrompt';

export interface AppProps {
  readonly versionLabel: string;
  readonly update: UpdatePrompt;
}

export function App({ versionLabel, update }: AppProps): React.JSX.Element {
  return (
    <>
      <main className={styles.main}>
        <h1 className={styles.title}>Hello Flashcardo</h1>
        <p className={styles.version} data-testid="version-label">
          {versionLabel}
        </p>
      </main>
      {update.visible && <UpdateBanner updating={update.updating} onUpdate={update.update} onLater={update.later} />}
    </>
  );
}
