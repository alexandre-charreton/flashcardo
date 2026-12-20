/**
 * The sync controller (ADR-017 §4): it owns the status, the triggers, the tokens and one run at a time. It has no
 * framework: the UI reads it with useSyncExternalStore (subscribe / getStatus).
 */
import type { ContentRepository } from '../data/contentRepository';
import type { ProgressRepository } from '../data/progressRepository';
import { INITIAL_SYNC_STATE, type StoredToken, type SyncStateRepository } from '../data/syncStateRepository';
import type { Clock } from '../domain/types';
import { runSync } from './engine';
import { SyncAuthError, type SyncPort } from './port';

export type SyncStatus =
  | { readonly state: 'off' }
  /** message: why the last connect did not succeed (offline, access refused), or null. */
  | { readonly state: 'disconnected'; readonly message: string | null }
  | { readonly state: 'needs-tap'; readonly lastSyncedAt: number | null }
  | { readonly state: 'syncing'; readonly lastSyncedAt: number | null }
  | { readonly state: 'ok'; readonly lastSyncedAt: number; readonly note: string | null }
  | { readonly state: 'error'; readonly message: string; readonly lastSyncedAt: number | null };

export interface TokenGrant {
  readonly accessToken: string;
  readonly expiresInSeconds: number;
}

export interface TokenSource {
  /** Starts loading Google's script, so a later tap can open the popup at once. */
  preload(): void;
  /** Opens Google's popup: call it only from a tap. 'consent' the first time, 'auto' after that. */
  request(prompt: 'consent' | 'auto'): Promise<TokenGrant>;
  revoke(accessToken: string): Promise<void>;
}

/** Google's popup was blocked or closed: another tap is needed. */
export class TokenPopupError extends Error {
  override readonly name = 'TokenPopupError';
}

/** getStatus, getRevision and subscribe are plain functions (no `this`), so useSyncExternalStore can take them as is. */
export interface SyncController {
  readonly getStatus: () => SyncStatus;
  /** Goes up when a run changed local data, so the screens read it again. */
  readonly getRevision: () => number;
  readonly subscribe: (listener: () => void) => () => void;
  start(): Promise<void>;
  /** Called when the Connect button is shown: loads Google's script, so the tap can open the popup at once. */
  prepareConnect(): void;
  /** From a tap. */
  connect(): Promise<void>;
  /** From a tap. */
  syncNow(): Promise<void>;
  /** A background trigger (session end, import, saved settings, back online): runs only with a valid token. */
  requestSync(): void;
  /** Waits for a run in progress, forgets the connection and asks Google to revoke the token without waiting. */
  disconnect(): Promise<void>;
}

export interface ControllerDeps {
  /** Null: this build has no Google client id, so sync is off. */
  readonly tokens: TokenSource | null;
  readonly makePort: (accessToken: () => string) => SyncPort;
  readonly progress: ProgressRepository;
  readonly content: ContentRepository;
  readonly state: SyncStateRepository;
  readonly clock: Clock;
  readonly isOnline: () => boolean;
}

export const PACK_NEEDS_IMPORT_NOTE = 'To send the content pack to your other devices, import it again on this device.';
const OFFLINE = 'This device is offline.';
/** A token this close to its expiry counts as expired (ADR-017 §3). */
const TOKEN_MARGIN_MS = 60_000;

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function createSyncController(deps: ControllerDeps): SyncController {
  const { tokens, state, clock } = deps;
  const listeners = new Set<() => void>();
  const notConnected = (message: string | null = null): SyncStatus => ({ state: 'disconnected', message });
  let status: SyncStatus = tokens ? notConnected() : { state: 'off' };
  let revision = 0;
  let connected = false;
  let token: StoredToken | null = null;
  let lastSyncedAt: number | null = null;
  let running: Promise<void> | null = null;
  let again = false;
  /** Goes up on each Disconnect: a grant or a run that started before it is dropped (ADR-017 §4). */
  let generation = 0;

  const set = (next: SyncStatus): void => {
    status = next;
    for (const listener of listeners) listener();
  };
  const tokenValid = (): boolean => token !== null && token.expiresAt - clock.now() > TOKEN_MARGIN_MS;
  const remember = async (change: { connected?: boolean; token?: StoredToken | null }): Promise<void> => {
    await state.save({ ...(await state.get()), ...change });
  };

  /** Never rejects: every failure ends in a status. */
  async function runOnce(): Promise<void> {
    const started = generation;
    set({ state: 'syncing', lastSyncedAt });
    try {
      const report = await runSync({
        port: deps.makePort(() => token?.accessToken ?? ''),
        progress: deps.progress,
        content: deps.content,
        state,
        clock,
      });
      if (report.changed) revision += 1;
      if (started !== generation) return;
      lastSyncedAt = clock.now();
      set({ state: 'ok', lastSyncedAt, note: report.pack === 'needs-import' ? PACK_NEEDS_IMPORT_NOTE : null });
    } catch (error) {
      if (started !== generation) return;
      if (error instanceof SyncAuthError) {
        token = null;
        try {
          await remember({ token: null });
        } catch (saveError) {
          set({ state: 'error', message: messageOf(saveError), lastSyncedAt });
          return;
        }
        set({ state: 'needs-tap', lastSyncedAt });
      } else {
        set({ state: 'error', message: messageOf(error), lastSyncedAt });
      }
    }
  }

  /** One run at a time; a request during a run asks for exactly one more (ADR-017 §4). */
  function run(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          again = false;
          await runOnce();
        } while (again && connected && tokenValid());
      } finally {
        running = null;
      }
    })();
    return running;
  }

  /** Asks Google from a tap, then runs. A blocked or closed popup leaves the status for another tap. */
  async function grantAndRun(prompt: 'consent' | 'auto'): Promise<void> {
    if (!tokens) return;
    // A device that was never connected stays 'disconnected' (with the reason), so the Connect button stays.
    const failed = (message: string): void =>
      set(connected ? { state: 'error', message, lastSyncedAt } : notConnected(message));
    if (!deps.isOnline()) {
      failed(OFFLINE);
      return;
    }
    const started = generation;
    let grant: TokenGrant;
    try {
      grant = await tokens.request(prompt);
    } catch (error) {
      if (started !== generation) return;
      if (error instanceof TokenPopupError) set(connected ? { state: 'needs-tap', lastSyncedAt } : notConnected());
      else failed(messageOf(error));
      return;
    }
    if (started !== generation) {
      // Disconnect was tapped while Google's window was open: that choice stands.
      void tokens.revoke(grant.accessToken).catch(() => undefined);
      return;
    }
    token = { accessToken: grant.accessToken, expiresAt: clock.now() + grant.expiresInSeconds * 1000 };
    connected = true;
    try {
      await remember({ connected: true, token });
    } catch (error) {
      failed(messageOf(error));
      return;
    }
    await run();
  }

  return {
    getStatus: () => status,
    getRevision: () => revision,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async start() {
      if (!tokens) return;
      const saved = await state.get();
      connected = saved.connected;
      token = saved.token;
      lastSyncedAt = saved.lastSyncedAt;
      if (!connected) {
        set(notConnected());
        return;
      }
      tokens.preload();
      if (tokenValid() && deps.isOnline()) await run();
      else set({ state: 'needs-tap', lastSyncedAt });
    },

    prepareConnect() {
      tokens?.preload();
    },

    connect: () => grantAndRun('consent'),

    async syncNow() {
      if (!tokens) return;
      if (!connected) return grantAndRun('consent');
      if (!deps.isOnline()) {
        set({ state: 'error', message: OFFLINE, lastSyncedAt });
        return;
      }
      if (tokenValid()) return run();
      return grantAndRun('auto');
    },

    requestSync() {
      if (!tokens || !connected || !deps.isOnline()) return;
      if (tokenValid()) void run();
      else if (!running) set({ state: 'needs-tap', lastSyncedAt });
    },

    async disconnect() {
      if (!tokens) return;
      generation += 1;
      const old = token;
      token = null;
      connected = false;
      lastSyncedAt = null;
      set(notConnected());
      // A run in progress still writes its state; wait for it, so the reset below is the last write.
      if (running) await running;
      await state.save(INITIAL_SYNC_STATE);
      // Best effort, without waiting: the token expires within the hour anyway.
      if (old) void tokens.revoke(old.accessToken).catch(() => undefined);
    },
  };
}
