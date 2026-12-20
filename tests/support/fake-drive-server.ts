/**
 * A stand-in for the Drive REST v3 calls the adapter makes (ADR-017 §6), as one request handler, so unit tests can wrap
 * it in a fetch and the e2e tests in Playwright routes. It is strict on purpose: a call the real API would refuse, or
 * one the adapter should never make, gets an error.
 */
export interface FakeRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>; // lower-case names
  readonly body: string;
}
export interface FakeResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}
export interface StoredFile {
  readonly id: string;
  readonly name: string;
  readonly body: string;
  readonly appProperties: Readonly<Record<string, string>>;
}
export interface FakeDriveServer {
  handle(request: FakeRequest): FakeResponse;
  files(): readonly StoredFile[];
}

const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

const json = (status: number, value: unknown, headers: Record<string, string> = {}): FakeResponse => ({
  status,
  headers: { 'content-type': 'application/json; charset=UTF-8', ...headers },
  body: JSON.stringify(value),
});
const error = (status: number, message: string): FakeResponse => json(status, { error: { code: status, message } });

/** The two parts of a multipart/related body: metadata JSON and media. */
function parseMultipart(
  contentType: string,
  body: string,
): { metadata: Record<string, unknown>; media: string } | null {
  const boundary = /boundary=([^;]+)/.exec(contentType)?.[1];
  if (boundary === undefined) return null;
  const parts = body.split(`--${boundary}`).slice(1, -1);
  if (parts.length !== 2 || !body.trimEnd().endsWith(`--${boundary}--`)) return null;
  const content = parts.map((part) => {
    const start = part.indexOf('\r\n\r\n');
    return part.slice(start + 4, part.length - 2); // drop the CRLF before the next boundary
  });
  const [meta, media] = content;
  if (meta === undefined || media === undefined) return null;
  return { metadata: JSON.parse(meta) as Record<string, unknown>, media };
}

const props = (value: unknown): Record<string, string> =>
  typeof value === 'object' && value !== null ? (value as Record<string, string>) : {};

export function createFakeDriveServer(
  opts: { readonly token?: string; readonly pageSize?: number } = {},
): FakeDriveServer {
  const token = opts.token ?? 'test-token';
  const files = new Map<string, StoredFile>();
  const pending = new Map<string, { metadata: Record<string, unknown>; fileId: string | null }>();
  let next = 0;

  const view = (file: StoredFile) => ({
    id: file.id,
    name: file.name,
    // Drive gives int64 sizes as strings.
    size: String(new TextEncoder().encode(file.body).length),
    ...(Object.keys(file.appProperties).length > 0 ? { appProperties: file.appProperties } : {}),
  });

  const write = (fileId: string | null, metadata: Record<string, unknown>, media: string): FakeResponse => {
    if (fileId === null) {
      if (typeof metadata.name !== 'string' || JSON.stringify(metadata.parents) !== '["appDataFolder"]') {
        return error(400, 'A new file needs a name and the appDataFolder parent.');
      }
      next += 1;
      const file = {
        id: `drive-${String(next)}`,
        name: metadata.name,
        body: media,
        appProperties: props(metadata.appProperties),
      };
      files.set(file.id, file);
      return json(200, view(file));
    }
    const old = files.get(fileId);
    if (!old) return error(404, `File not found: ${fileId}.`);
    if ('name' in metadata || 'parents' in metadata) return error(400, 'The adapter only changes appProperties.');
    const file = { ...old, body: media, appProperties: props(metadata.appProperties) };
    files.set(fileId, file);
    return json(200, view(file));
  };

  return {
    files: () => [...files.values()],
    handle(request) {
      if (request.headers.authorization !== `Bearer ${token}`) return error(401, 'Invalid Credentials');
      const url = new URL(request.url);
      if (url.searchParams.has('access_token')) return error(400, 'Tokens belong in the Authorization header.');
      const path = `${url.origin}${url.pathname}`;
      const type = request.headers['content-type'] ?? '';
      if (request.method === 'GET' && path === FILES) {
        if (url.searchParams.get('spaces') !== 'appDataFolder') return error(403, 'Only the app folder is allowed.');
        const all = [...files.values()];
        const start = Number(url.searchParams.get('pageToken') ?? '0');
        const size = opts.pageSize ?? Number(url.searchParams.get('pageSize') ?? '100');
        const page = all.slice(start, start + size).map(view);
        const more = start + size < all.length;
        return json(200, { files: page, ...(more ? { nextPageToken: String(start + size) } : {}) });
      }
      if (request.method === 'GET' && path.startsWith(`${FILES}/`) && url.searchParams.get('alt') === 'media') {
        const file = files.get(decodeURIComponent(path.slice(FILES.length + 1)));
        return file
          ? { status: 200, headers: { 'content-type': 'text/plain' }, body: file.body }
          : error(404, 'File not found.');
      }
      const fileId = path.startsWith(`${UPLOAD}/`) ? decodeURIComponent(path.slice(UPLOAD.length + 1)) : null;
      const isUpload = path === UPLOAD || fileId !== null;
      const kind = url.searchParams.get('uploadType');
      if (isUpload && kind === 'multipart' && (request.method === 'POST' || request.method === 'PATCH')) {
        if ((request.method === 'POST') !== (fileId === null)) return error(400, 'POST creates, PATCH updates.');
        const parsed = parseMultipart(type, request.body);
        return parsed ? write(fileId, parsed.metadata, parsed.media) : error(400, 'Bad multipart body.');
      }
      if (isUpload && kind === 'resumable' && url.searchParams.has('upload_id') && request.method === 'PUT') {
        const id = url.searchParams.get('upload_id') ?? '';
        const session = pending.get(id);
        if (!session) return error(404, 'Unknown upload session.');
        pending.delete(id);
        return write(session.fileId, session.metadata, request.body);
      }
      if (isUpload && kind === 'resumable' && (request.method === 'POST' || request.method === 'PATCH')) {
        if ((request.method === 'POST') !== (fileId === null)) return error(400, 'POST creates, PATCH updates.');
        next += 1;
        const id = `upload-${String(next)}`;
        pending.set(id, { metadata: JSON.parse(request.body || '{}') as Record<string, unknown>, fileId });
        return { status: 200, headers: { location: `${UPLOAD}?uploadType=resumable&upload_id=${id}` }, body: '' };
      }
      return error(400, `Unexpected call: ${request.method} ${request.url}`);
    },
  };
}
