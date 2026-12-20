/** The remote folder as sync sees it (ADR-016, ADR-017 §2). The Drive adapter and the tests' memory Drive implement it. */

export interface RemoteFile {
  readonly id: string;
  readonly name: string;
  /** Bytes. */
  readonly size: number;
  readonly appProperties: Readonly<Record<string, string>>;
}

export interface SyncPort {
  /** Every file of the app folder. */
  list(): Promise<RemoteFile[]>;
  download(file: RemoteFile): Promise<string>;
  create(name: string, body: string, appProperties: Readonly<Record<string, string>>): Promise<RemoteFile>;
  /** Replaces the body and the appProperties; the id and name stay. */
  update(file: RemoteFile, body: string, appProperties: Readonly<Record<string, string>>): Promise<RemoteFile>;
}

/** The access token is missing, expired or revoked (HTTP 401): a new one is needed. */
export class SyncAuthError extends Error {
  override readonly name = 'SyncAuthError';
}

/** Any other failure; status 0 when Google could not be reached. */
export class SyncRemoteError extends Error {
  override readonly name = 'SyncRemoteError';
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
