import { describe, expect, it } from 'vitest';
import { createDriveAdapter, MULTIPART_BOUNDARY, MULTIPART_LIMIT } from '../../../src/sync/driveAdapter';
import { SyncAuthError, SyncRemoteError } from '../../../src/sync/port';
import { createFakeDriveFetch } from '../../support/fake-drive-fetch';

const adapter = (opts?: { pageSize?: number }) => {
  const fetch = createFakeDriveFetch(opts);
  return { fetch, port: createDriveAdapter({ fetch, accessToken: () => 'test-token' }) };
};

describe('Drive adapter', () => {
  it('D3: the adapter sends the token only in the Authorization header and asks only the app folder', async () => {
    const { fetch, port } = adapter();
    const file = await port.create('settings.pc.json', '{}', {});
    await port.update(file, '{"a":1}', {});
    await port.list();
    await port.download(file);
    expect(fetch.requests).toHaveLength(4);
    for (const request of fetch.requests) {
      expect(request.headers.authorization).toBe('Bearer test-token');
      expect(request.url).not.toContain('test-token');
      expect(request.url.startsWith('https://www.googleapis.com/')).toBe(true);
    }
    expect(new URL(fetch.requests[2]?.url ?? '').searchParams.get('spaces')).toBe('appDataFolder');
    expect(fetch.requests[0]?.body).toContain('"parents":["appDataFolder"]');
  });

  it('D3: the adapter follows nextPageToken until every file is listed', async () => {
    const { fetch, port } = adapter({ pageSize: 2 });
    for (const n of [1, 2, 3, 4, 5]) await port.create(`settings.d${String(n)}.json`, '{}', {});
    fetch.requests.length = 0;
    expect((await port.list()).map((f) => f.name)).toEqual([1, 2, 3, 4, 5].map((n) => `settings.d${String(n)}.json`));
    expect(fetch.requests.map((r) => new URL(r.url).searchParams.get('pageToken'))).toEqual([null, '2', '4']);
  });

  it('D3: create and update send a multipart body with the metadata and the content', async () => {
    const { fetch, port } = adapter();
    const file = await port.create('events.pc.2026-12.jsonl', 'line 1\n', { count: '1' });
    await port.update(file, 'line 1\nline 2\n', { count: '2' });
    const [create, update] = fetch.requests;
    expect(create?.method).toBe('POST');
    expect(create?.url).toContain('/upload/drive/v3/files?uploadType=multipart');
    expect(create?.headers['content-type']).toMatch(/^multipart\/related; boundary=/);
    expect(create?.body).toContain(
      '{"name":"events.pc.2026-12.jsonl","parents":["appDataFolder"],"appProperties":{"count":"1"}}',
    );
    expect(update?.method).toBe('PATCH');
    expect(update?.url).toContain(`/upload/drive/v3/files/${file.id}?uploadType=multipart`);
    expect(update?.body).toContain('{"appProperties":{"count":"2"}}');
    expect(fetch.server.files()).toEqual([
      { id: file.id, name: 'events.pc.2026-12.jsonl', body: 'line 1\nline 2\n', appProperties: { count: '2' } },
    ]);
  });

  it('R24: a body over the multipart limit is sent with a resumable upload', async () => {
    const { fetch, port } = adapter();
    const big = 'x'.repeat(MULTIPART_LIMIT + 1);
    const file = await port.create('content-pack.json', big, { packId: 'p1' });
    expect(fetch.requests.map((r) => `${r.method} ${new URL(r.url).searchParams.get('uploadType') ?? ''}`)).toEqual([
      'POST resumable',
      'PUT resumable',
    ]);
    expect(fetch.requests[1]?.headers.authorization).toBe('Bearer test-token');
    await port.update(file, big + 'y', { packId: 'p2' });
    expect(fetch.requests[2]?.method).toBe('PATCH');
    expect(fetch.server.files()[0]).toMatchObject({ body: big + 'y', appProperties: { packId: 'p2' } });
    expect(await port.download(file)).toBe(big + 'y');
  });

  it('D3: a body that contains the multipart boundary is sent with a resumable upload', async () => {
    const { fetch, port } = adapter();
    const body = `--${MULTIPART_BOUNDARY}\r\n`;
    await port.create('settings.pc.json', body, {});
    expect(new URL(fetch.requests[0]?.url ?? '').searchParams.get('uploadType')).toBe('resumable');
    expect(fetch.server.files()[0]?.body).toBe(body);
  });

  it("D3: a 401 is a SyncAuthError, another error status a SyncRemoteError with Google's message, a network failure status 0", async () => {
    const wrongToken = createDriveAdapter({ fetch: createFakeDriveFetch(), accessToken: () => 'old-token' });
    await expect(wrongToken.list()).rejects.toBeInstanceOf(SyncAuthError);
    const { port } = adapter();
    const missing = port.download({ id: 'nope', name: 'x', size: 0, appProperties: {} });
    await expect(missing).rejects.toBeInstanceOf(SyncRemoteError);
    await expect(missing).rejects.toMatchObject({ status: 404, message: 'File not found.' });
    const offline = createDriveAdapter({
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
      accessToken: () => 'test-token',
    });
    await expect(offline.list()).rejects.toMatchObject({ status: 0, message: 'No connection to Google Drive.' });
    const plain = createDriveAdapter({
      fetch: () => Promise.resolve(new Response('busy', { status: 503, statusText: 'Service Unavailable' })),
      accessToken: () => 'test-token',
    });
    await expect(plain.list()).rejects.toMatchObject({
      status: 503,
      message: 'Google Drive answered 503 Service Unavailable.',
    });
    const odd = createDriveAdapter({
      fetch: () => Promise.resolve(Response.json({ files: [{ id: 7 }] })),
      accessToken: () => 'test-token',
    });
    await expect(odd.list()).rejects.toMatchObject({ message: 'Unexpected answer from Google Drive.' });
  });

  it('D3: odd answers from Drive are read safely: missing sizes are 0, non-text properties dropped, bad pages refused', async () => {
    const answering = (body: unknown, status = 200) =>
      createDriveAdapter({ fetch: () => Promise.resolve(Response.json(body, { status })), accessToken: () => 't' });
    expect(
      await answering({
        files: [
          { id: 'a', name: 'x' },
          { id: 'b', name: 'y', size: 'many', appProperties: { n: 1, m: 'ok' } },
        ],
      }).list(),
    ).toEqual([
      { id: 'a', name: 'x', size: 0, appProperties: {} },
      { id: 'b', name: 'y', size: 0, appProperties: { m: 'ok' } },
    ]);
    await expect(answering({ items: [] }).list()).rejects.toMatchObject({
      message: 'Unexpected answer from Google Drive.',
    });
    await expect(answering('nonsense').list()).rejects.toMatchObject({
      message: 'Unexpected answer from Google Drive.',
    });
    await expect(answering({ error: 'no message' }, 500).list()).rejects.toMatchObject({
      status: 500,
      message: 'Google Drive answered 500 .',
    });
  });

  it('D3: a resumable upload never sends the token outside Google', async () => {
    const calls: string[] = [];
    const port = createDriveAdapter({
      fetch: (input) => {
        calls.push(String(input instanceof Request ? input.url : input));
        return Promise.resolve(new Response('', { status: 200, headers: { location: 'https://evil.example/upload' } }));
      },
      accessToken: () => 'test-token',
    });
    await expect(port.create('content-pack.json', 'x'.repeat(MULTIPART_LIMIT + 1), {})).rejects.toMatchObject({
      message: 'Google Drive did not start the upload.',
    });
    expect(calls).toHaveLength(1);
  });
});
