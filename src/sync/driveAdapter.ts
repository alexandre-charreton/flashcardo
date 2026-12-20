/** SyncPort over the Google Drive REST API v3, app folder only (ADR-017 §2). The token goes only in the header. */
import { SyncAuthError, SyncRemoteError, type RemoteFile, type SyncPort } from './port';

export const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files';
export const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
/** Drive accepts multipart uploads up to 5 MB; bigger bodies (a large pack) use a resumable upload. */
export const MULTIPART_LIMIT = 4 * 1024 * 1024;
/** Fixed; a body that contains it goes through the resumable path instead. */
export const MULTIPART_BOUNDARY = 'flashcardo-boundary-6c1f9e2a7b3d4e58a0c2f7e1d9b3a6c4';

const GOOGLE = 'https://www.googleapis.com';
const FIELDS = 'id,name,size,appProperties';
const MEDIA_TYPE = 'text/plain; charset=UTF-8';
const UNEXPECTED = 'Unexpected answer from Google Drive.';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function toRemoteFile(value: unknown): RemoteFile {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string') {
    throw new SyncRemoteError(UNEXPECTED, 200);
  }
  const size = Number(value.size ?? 0);
  const appProperties: Record<string, string> = {};
  if (isRecord(value.appProperties)) {
    for (const [key, text] of Object.entries(value.appProperties))
      if (typeof text === 'string') appProperties[key] = text;
  }
  return { id: value.id, name: value.name, size: Number.isFinite(size) ? size : 0, appProperties };
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && isRecord(body.error) && typeof body.error.message === 'string') return body.error.message;
  } catch {
    // Not JSON: fall back to the status line.
  }
  return `Google Drive answered ${String(response.status)} ${response.statusText}.`;
}

export function createDriveAdapter(deps: {
  readonly fetch: typeof fetch;
  readonly accessToken: () => string;
}): SyncPort {
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${deps.accessToken()}`);
    let response: Response;
    try {
      response = await deps.fetch(url, { ...init, headers });
    } catch {
      throw new SyncRemoteError('No connection to Google Drive.', 0);
    }
    if (response.status === 401) throw new SyncAuthError('Google Drive access has expired.');
    if (!response.ok) throw new SyncRemoteError(await errorMessage(response), response.status);
    return response;
  }

  const fileOf = async (response: Response): Promise<RemoteFile> => toRemoteFile(await response.json());

  async function upload(method: 'POST' | 'PATCH', base: string, metadata: object, body: string): Promise<RemoteFile> {
    const small = new TextEncoder().encode(body).length <= MULTIPART_LIMIT && !body.includes(MULTIPART_BOUNDARY);
    if (small) {
      const multipart =
        `--${MULTIPART_BOUNDARY}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
        `--${MULTIPART_BOUNDARY}\r\nContent-Type: ${MEDIA_TYPE}\r\n\r\n${body}\r\n--${MULTIPART_BOUNDARY}--`;
      return fileOf(
        await call(`${base}?uploadType=multipart&fields=${FIELDS}`, {
          method,
          headers: { 'Content-Type': `multipart/related; boundary=${MULTIPART_BOUNDARY}` },
          body: multipart,
        }),
      );
    }
    const started = await call(`${base}?uploadType=resumable&fields=${FIELDS}`, {
      method,
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': MEDIA_TYPE },
      body: JSON.stringify(metadata),
    });
    const location = started.headers.get('location');
    // The token goes with the next request, so the upload address must be Google's own.
    if (location === null || new URL(location).origin !== GOOGLE) {
      throw new SyncRemoteError('Google Drive did not start the upload.', started.status);
    }
    return fileOf(await call(location, { method: 'PUT', headers: { 'Content-Type': MEDIA_TYPE }, body }));
  }

  return {
    async list() {
      const files: RemoteFile[] = [];
      let pageToken: string | null = null;
      do {
        const query = new URLSearchParams({
          spaces: 'appDataFolder',
          pageSize: '1000',
          fields: `nextPageToken,files(${FIELDS})`,
        });
        if (pageToken !== null) query.set('pageToken', pageToken);
        const page: unknown = await (await call(`${DRIVE_FILES}?${query.toString()}`)).json();
        if (!isRecord(page) || !Array.isArray(page.files)) throw new SyncRemoteError(UNEXPECTED, 200);
        files.push(...page.files.map(toRemoteFile));
        pageToken = typeof page.nextPageToken === 'string' ? page.nextPageToken : null;
      } while (pageToken !== null);
      return files;
    },

    async download(file) {
      return (await call(`${DRIVE_FILES}/${encodeURIComponent(file.id)}?alt=media`)).text();
    },

    create(name, body, appProperties) {
      return upload('POST', DRIVE_UPLOAD, { name, parents: ['appDataFolder'], appProperties }, body);
    },

    update(file, body, appProperties) {
      return upload('PATCH', `${DRIVE_UPLOAD}/${encodeURIComponent(file.id)}`, { appProperties }, body);
    },
  };
}
