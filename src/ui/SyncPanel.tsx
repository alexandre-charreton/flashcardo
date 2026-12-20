/** Settings: the Google Drive sync section (docs/architecture.md §14.6, ADR-017 §4). */
import type * as React from 'react';
import { useId } from 'react';
import { useAppServices } from './appContext';
import styles from './Sync.module.css';
import { panelText } from './syncText';
import { useSyncStatus } from './useSync';

export function SyncPanel(): React.JSX.Element {
  const { sync, clock } = useAppServices();
  const status = useSyncStatus();
  const heading = useId();
  const connected = status.state !== 'off' && status.state !== 'disconnected';
  const busy = status.state === 'syncing';
  return (
    <section aria-labelledby={heading} className={styles.panel} data-state={status.state}>
      <h2 id={heading} className={styles.heading}>
        Google Drive sync
      </h2>
      <p aria-live="polite" className={styles.state}>
        {panelText(status, clock.now())}
      </p>
      {status.state === 'ok' && status.note !== null && <p className={styles.note}>{status.note}</p>}
      {status.state === 'disconnected' && (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              void sync.connect();
            }}
          >
            Connect Google Drive
          </button>
        </div>
      )}
      {connected && (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primary}
            disabled={busy}
            onClick={() => {
              void sync.syncNow();
            }}
          >
            Sync now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void sync.disconnect();
            }}
          >
            Disconnect
          </button>
        </div>
      )}
    </section>
  );
}
