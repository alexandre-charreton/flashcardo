/** Home: one quiet line with the sync status and "Sync now" (docs/architecture.md §14.6). Nothing when sync is off. */
import type * as React from 'react';
import { Link } from 'react-router';
import { useAppServices } from './appContext';
import styles from './Sync.module.css';
import { homeText } from './syncText';
import { useSyncStatus } from './useSync';

export function SyncStatusLine(): React.JSX.Element | null {
  const { sync, clock } = useAppServices();
  const status = useSyncStatus();
  if (status.state === 'off') return null;
  if (status.state === 'disconnected') {
    return (
      <p className={styles.line} data-testid="sync-line" data-state={status.state}>
        <Link to="/settings">Sync your devices with Google Drive</Link>
      </p>
    );
  }
  return (
    <p className={styles.line} data-testid="sync-line" data-state={status.state}>
      <span role="status">{homeText(status, clock.now())}</span>
      {status.state !== 'syncing' && (
        <button
          type="button"
          className={styles.lineButton}
          onClick={() => {
            void sync.syncNow();
          }}
        >
          Sync now
        </button>
      )}
    </p>
  );
}
