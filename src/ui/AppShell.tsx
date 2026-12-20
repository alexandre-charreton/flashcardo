/** Layout of every screen (ADR-009): main navigation, the screen, the version label and the update banner (Phase 1). */
import type * as React from 'react';
import { NavLink, Outlet } from 'react-router';
import styles from './AppShell.module.css';
import { useAppServices } from './appContext';
import { UpdateBanner } from './UpdateBanner';

const linkClass = ({ isActive }: { isActive: boolean }): string =>
  [styles.link, isActive ? styles.active : undefined].filter(Boolean).join(' ');

export function AppShell(): React.JSX.Element {
  const { versionLabel, update } = useAppServices();
  return (
    <>
      <header className={styles.header}>
        <nav aria-label="Main" className={styles.nav}>
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/browse/kana" className={linkClass}>
            Browse
          </NavLink>
          <NavLink to="/settings" className={linkClass}>
            Settings
          </NavLink>
          <NavLink to="/import" className={linkClass}>
            Import
          </NavLink>
        </nav>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
      <p className={styles.version} data-testid="version-label">
        {versionLabel}
      </p>
      {update.visible && <UpdateBanner updating={update.updating} onUpdate={update.update} onLater={update.later} />}
    </>
  );
}
