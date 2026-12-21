/** What the device remembers about sync (ADR-016 §3, ADR-017 §3). Interface only: no Dexie import here. */

export interface StoredToken {
  readonly accessToken: string;
  /** Milliseconds since the Unix epoch. */
  readonly expiresAt: number;
}

export interface SyncState {
  readonly connected: boolean;
  readonly token: StoredToken | null;
  readonly lastSyncedAt: number | null;
  /** Remote event file (its name, after the version of the event kinds, ADR-022 §4) → number of lines already merged. */
  readonly pulled: Readonly<Record<string, number>>;
}

export const INITIAL_SYNC_STATE: SyncState = { connected: false, token: null, lastSyncedAt: null, pulled: {} };

export interface SyncStateRepository {
  get(): Promise<SyncState>;
  save(state: SyncState): Promise<void>;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

function readToken(value: unknown): StoredToken | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || typeof value.accessToken !== 'string' || !isTime(value.expiresAt)) return undefined;
  return { accessToken: value.accessToken, expiresAt: value.expiresAt };
}

/** A stored row of any other shape (damaged, or from another version) reads as the initial state. */
export function readSyncState(value: unknown): SyncState {
  if (!isRecord(value) || typeof value.connected !== 'boolean' || !isRecord(value.pulled)) return INITIAL_SYNC_STATE;
  const token = readToken(value.token);
  const { lastSyncedAt } = value;
  if (token === undefined || (lastSyncedAt !== null && !isTime(lastSyncedAt))) return INITIAL_SYNC_STATE;
  const pulled: Record<string, number> = {};
  for (const [name, count] of Object.entries(value.pulled)) {
    if (!Number.isInteger(count) || !isTime(count)) return INITIAL_SYNC_STATE;
    pulled[name] = count;
  }
  return { connected: value.connected, token, lastSyncedAt, pulled };
}
