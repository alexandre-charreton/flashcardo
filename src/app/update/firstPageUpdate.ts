/**
 * "Update" on a page that no service worker controls (ADR-005 Amendment; US-1.4.3).
 * Such a page never gets the plugin's `controlling` reload, so the Update tap reloads it once the new version is active.
 */

/** Minimal views of the browser objects, so the logic is unit-testable without a real service worker. */
export interface WorkerLike {
  readonly state: string;
  addEventListener(type: 'statechange', fn: () => void): void;
  removeEventListener(type: 'statechange', fn: () => void): void;
}
export interface RegistrationLike {
  readonly waiting: WorkerLike | null;
}

const isSettled = (state: string): boolean => state === 'activated' || state === 'redundant';

/** Called by the "Update" handler only. If the page is controlled, does nothing (the plugin's 'controlling' reload
 *  handles it). Otherwise waits until the worker that was waiting reaches 'activated' (or 'redundant'), or reloads
 *  at once when nothing is waiting, then calls reload() exactly once. */
export function reloadAfterActivationIfUncontrolled(
  controlled: boolean,
  registration: RegistrationLike | undefined,
  reload: () => void,
): void {
  if (controlled) return;
  const worker = registration?.waiting ?? null;
  if (worker === null || isSettled(worker.state)) {
    reload();
    return;
  }
  const onStateChange = (): void => {
    if (!isSettled(worker.state)) return;
    worker.removeEventListener('statechange', onStateChange);
    reload();
  };
  worker.addEventListener('statechange', onStateChange);
}
