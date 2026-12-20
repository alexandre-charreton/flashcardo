/** The fake Drive server behind a fetch, for unit tests of the Drive adapter. */
import { createFakeDriveServer, type FakeDriveServer, type FakeRequest } from './fake-drive-server';

export type FakeDriveFetch = typeof fetch & { readonly requests: FakeRequest[]; readonly server: FakeDriveServer };

export function createFakeDriveFetch(opts?: { readonly token?: string; readonly pageSize?: number }): FakeDriveFetch {
  const server = createFakeDriveServer(opts);
  const requests: FakeRequest[] = [];
  const fake = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const headers: Record<string, string> = {};
    request.headers.forEach((value, name) => {
      headers[name] = value;
    });
    const recorded = { method: request.method, url: request.url, headers, body: await request.text() };
    requests.push(recorded);
    const answer = server.handle(recorded);
    return new Response(answer.status === 204 ? null : answer.body, { status: answer.status, headers: answer.headers });
  };
  return Object.assign(fake, { requests, server });
}
