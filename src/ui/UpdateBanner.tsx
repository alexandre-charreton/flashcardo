import type * as React from 'react';
import styles from './UpdateBanner.module.css';

export interface UpdateBannerProps {
  readonly updating: boolean;
  readonly onUpdate: () => void;
  readonly onLater: () => void;
}

/** "Update available" banner with Update and Later (ADR-005; US-1.4.2–1.4.4). */
export function UpdateBanner({ updating, onUpdate, onLater }: UpdateBannerProps): React.JSX.Element {
  return (
    <div role="status" aria-live="polite" className={styles.banner}>
      <p className={styles.text}>Update available</p>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={updating} onClick={onUpdate}>
          Update
        </button>
        <button type="button" className={styles.secondary} disabled={updating} onClick={onLater}>
          Later
        </button>
      </div>
    </div>
  );
}
