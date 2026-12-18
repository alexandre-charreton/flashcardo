/**
 * When the running app asks the browser to look for a new version (ADR-005; US-1.4.2, US-1.4.5, US-1.4.7):
 * every hour while open, when it returns to the foreground and when the network comes back. Opening the app needs no
 * check here, because the browser checks the service worker on every navigation.
 */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

export interface UpdateCheckEnv {
  /** Runs fn every ms milliseconds; returns a cancel function. */
  every(ms: number, fn: () => void): () => void;
  /** Calls fn each time the document becomes visible; returns an unsubscribe function. */
  onBecameVisible(fn: () => void): () => void;
  /** Calls fn on each 'online' event; returns an unsubscribe function. */
  onOnline(fn: () => void): () => void;
  isOnline(): boolean;
}

/** Starts the periodic, foreground and network-back checks. `check` is registration.update().
 *  A check is skipped while offline or while the previous one is still pending; rejections are swallowed.
 *  Returns stop(), which removes every timer and listener. */
export function startUpdateChecks(
  check: () => Promise<unknown>,
  env: UpdateCheckEnv,
  options?: { readonly intervalMs?: number },
): () => void {
  let pending = false;
  const run = (): void => {
    if (pending || !env.isOnline()) return;
    pending = true;
    void check()
      .catch(() => undefined)
      .finally(() => {
        pending = false;
      });
  };
  const cancels = [
    env.every(options?.intervalMs ?? UPDATE_CHECK_INTERVAL_MS, run),
    env.onBecameVisible(run),
    env.onOnline(run),
  ];
  return () => {
    for (const cancel of cancels) cancel();
  };
}

/** Browser implementation of UpdateCheckEnv over window/document/navigator. */
export function browserUpdateEnv(win: Window): UpdateCheckEnv {
  return {
    every(ms, fn) {
      const id = win.setInterval(fn, ms);
      return () => win.clearInterval(id);
    },
    onBecameVisible(fn) {
      const listener = (): void => {
        if (win.document.visibilityState === 'visible') fn();
      };
      win.document.addEventListener('visibilitychange', listener);
      return () => win.document.removeEventListener('visibilitychange', listener);
    },
    onOnline(fn) {
      const listener = (): void => fn();
      win.addEventListener('online', listener);
      return () => win.removeEventListener('online', listener);
    },
    isOnline() {
      return win.navigator.onLine;
    },
  };
}
