/** An in-memory SyncPort with the same behaviour as the Drive adapter (tests/unit/sync/port.contract.test.ts). */
import type { RemoteFile, SyncPort } from '../../src/sync/port';

export type MemoryDrive = SyncPort & {
  files(): readonly (RemoteFile & { readonly body: string })[];
  /** The next call rejects with this error (once). */
  failNext(error: Error): void;
  /** Calls made, e.g. 'list', 'download events.a.2026-12.jsonl', 'create …', 'update …'. */
  readonly calls: string[];
};

export function createMemoryDrive(): MemoryDrive {
  const files = new Map<string, RemoteFile & { body: string }>();
  const calls: string[] = [];
  let failure: Error | null = null;
  let next = 0;
  const step = (call: string): void => {
    calls.push(call);
    if (failure) {
      const error = failure;
      failure = null;
      throw error;
    }
  };
  const view = ({ id, name, size, appProperties }: RemoteFile): RemoteFile => ({
    id,
    name,
    size,
    appProperties: { ...appProperties },
  });
  const sized = (body: string): number => new TextEncoder().encode(body).length;
  return {
    calls,
    files: () => [...files.values()].map((f) => structuredClone(f)),
    failNext(error) {
      failure = error;
    },
    list() {
      return Promise.resolve().then(() => {
        step('list');
        return [...files.values()].map(view);
      });
    },
    download(file) {
      return Promise.resolve().then(() => {
        step(`download ${file.name}`);
        const stored = files.get(file.id);
        if (!stored) throw new Error(`No file ${file.id}`);
        return stored.body;
      });
    },
    create(name, body, appProperties) {
      return Promise.resolve().then(() => {
        step(`create ${name}`);
        next += 1;
        const file = { id: `mem-${String(next)}`, name, size: sized(body), appProperties: { ...appProperties }, body };
        files.set(file.id, file);
        return view(file);
      });
    },
    update(file, body, appProperties) {
      return Promise.resolve().then(() => {
        step(`update ${file.name}`);
        const stored = files.get(file.id);
        if (!stored) throw new Error(`No file ${file.id}`);
        const updated = { ...stored, size: sized(body), appProperties: { ...appProperties }, body };
        files.set(file.id, updated);
        return view(updated);
      });
    },
  };
}
