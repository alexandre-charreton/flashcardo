/** Words for the sync status, shared by Settings and Home (ADR-017 §4). Pure. */
import type { SyncStatus } from '../sync/controller';
import { timeAgo } from './timeAgo';

/** Google's messages usually end with a full stop; ours always do. */
export const sentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

export const SYNC_EXPLANATION =
  'Keep your progress, settings and content pack the same on all your devices. Flashcardo uses a hidden app folder in your Google Drive and cannot see your other files.';

/** The Settings panel's line for each state. */
export function panelText(status: SyncStatus, now: number): string {
  switch (status.state) {
    case 'off':
      return 'Sync is not set up in this version of the app.';
    case 'disconnected':
      return SYNC_EXPLANATION;
    case 'needs-tap':
      return 'Connected to Google Drive. Tap Sync now to sync.';
    case 'syncing':
      return 'Syncing…';
    case 'ok':
      return `Last synced: ${timeAgo(now, status.lastSyncedAt)}.`;
    case 'error':
      return `Sync failed: ${sentence(status.message)} Your progress stays on this device and is sent at the next sync.`;
  }
}

/** Home's one line; null when nothing is shown (off) or a link takes its place (disconnected). */
export function homeText(status: SyncStatus, now: number): string | null {
  switch (status.state) {
    case 'off':
    case 'disconnected':
      return null;
    case 'needs-tap':
      return 'Not synced yet on this visit.';
    case 'syncing':
      return 'Syncing…';
    case 'ok':
      return `Synced ${timeAgo(now, status.lastSyncedAt)}.`;
    case 'error':
      return `Sync failed: ${sentence(status.message)}`;
  }
}
