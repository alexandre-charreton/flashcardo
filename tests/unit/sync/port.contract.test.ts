import { describe, expect, it } from 'vitest';
import { createDriveAdapter } from '../../../src/sync/driveAdapter';
import type { SyncPort } from '../../../src/sync/port';
import { createFakeDriveFetch } from '../../support/fake-drive-fetch';
import { createMemoryDrive } from '../../support/memory-drive';

describe.each<[string, () => SyncPort]>([
  ['memory', () => createMemoryDrive()],
  ['drive adapter', () => createDriveAdapter({ fetch: createFakeDriveFetch(), accessToken: () => 'test-token' })],
])('SyncPort (%s)', (_name, make) => {
  it('D3: a created file is listed, downloaded with its body and updated in place', async () => {
    const port = make();
    expect(await port.list()).toEqual([]);
    const body = '{"kind":"answer","itemId":"kana:あ"}\n';
    const created = await port.create('events.pc.2026-12.jsonl', body, { count: '1' });
    expect(created).toMatchObject({
      name: 'events.pc.2026-12.jsonl',
      size: new TextEncoder().encode(body).length,
      appProperties: { count: '1' },
    });
    expect(await port.list()).toEqual([created]);
    expect(await port.download(created)).toBe(body);
    const updated = await port.update(created, body + body, { count: '2' });
    expect(updated).toMatchObject({ id: created.id, name: created.name, appProperties: { count: '2' } });
    expect(await port.list()).toEqual([updated]);
    expect(await port.download(updated)).toBe(body + body);
    const other = await port.create('settings.pc.json', '{}', {});
    expect(other.appProperties).toEqual({});
    expect((await port.list()).map((f) => f.name).sort()).toEqual(['events.pc.2026-12.jsonl', 'settings.pc.json']);
  });
});
