/**
 * Per-test static server that mimics GitHub Pages under /flashcardo/ (ADR-003).
 * It can switch between the two e2e deployments and simulate a network that is down.
 */
import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';

export type BuildName = 'a' | 'b';
export interface ServedRequest {
  readonly path: string;
  readonly status: number;
}
export interface PagesServer {
  readonly origin: string; // "http://127.0.0.1:<port>"
  readonly appUrl: string; // `${origin}/flashcardo/`
  readonly requests: readonly ServedRequest[];
  deploy(build: BuildName): void;
  setNetwork(state: 'up' | 'down'): void;
  close(): Promise<void>;
}

const BASE = '/flashcardo';

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/** Returns the file to serve for `relative` (the path after "/flashcardo/"), or null when it must be a 404. */
async function findFile(root: string, relative: string): Promise<string | null> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(relative);
  } catch {
    return null;
  }
  const target = resolve(root, '.' + '/' + decoded);
  if (target !== root && !target.startsWith(root + sep)) return null;
  try {
    const info = await stat(target);
    if (info.isFile()) return target;
    if (info.isDirectory()) {
      const index = join(target, 'index.html');
      return (await stat(index)).isFile() ? index : null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function startPagesServer(
  roots: Readonly<Record<BuildName, string>>,
  initial: BuildName,
): Promise<PagesServer> {
  const absoluteRoots: Record<BuildName, string> = { a: resolve(roots.a), b: resolve(roots.b) };
  let current: BuildName = initial;
  let network: 'up' | 'down' = 'up';
  const sockets = new Set<Socket>();
  const requests: ServedRequest[] = [];

  function send(
    response: ServerResponse,
    path: string,
    status: number,
    headers: Record<string, string>,
    body?: Buffer,
  ) {
    requests.push({ path, status });
    response.writeHead(status, { 'cache-control': 'max-age=600', ...headers });
    response.end(body);
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;
    if (path === BASE) {
      send(response, path, 301, { location: `${BASE}/` });
      return;
    }
    if (!path.startsWith(`${BASE}/`)) {
      send(response, path, 404, { 'content-type': 'text/plain; charset=utf-8' }, Buffer.from('Not found'));
      return;
    }
    const file = await findFile(absoluteRoots[current], path.slice(BASE.length + 1));
    if (file === null) {
      send(response, path, 404, { 'content-type': 'text/plain; charset=utf-8' }, Buffer.from('Not found'));
      return;
    }
    const body = await readFile(file);
    const type = CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    send(response, path, 200, { 'content-type': type }, body);
  }

  const server = createServer((request, response) => {
    if (network === 'down') {
      request.socket.destroy();
      return;
    }
    handle(request, response).catch(() => {
      if (!response.headersSent) send(response, request.url ?? '', 500, {});
      else response.destroy();
    });
  });
  server.on('connection', (socket: Socket) => {
    if (network === 'down') {
      socket.destroy();
      return;
    }
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => resolveListen());
  });
  const { port } = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;

  function destroySockets(): void {
    for (const socket of sockets) socket.destroy();
    sockets.clear();
  }

  return {
    origin,
    appUrl: `${origin}${BASE}/`,
    requests,
    deploy(build: BuildName): void {
      current = build;
    },
    setNetwork(state: 'up' | 'down'): void {
      network = state;
      if (state === 'down') destroySockets();
    },
    close(): Promise<void> {
      destroySockets();
      return new Promise<void>((resolveClose, rejectClose) => {
        server.close((error) => (error ? rejectClose(error) : resolveClose()));
      });
    },
  };
}
