import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openAppRepository } from '../../../src/app/repository';
import { makeSyntheticPack } from '../../support/make-pack';

describe('openAppRepository', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('R24: after an import the app asks the browser to keep its storage (best effort)', async () => {
    const persist = vi.fn().mockRejectedValue(new Error('denied'));
    vi.stubGlobal('navigator', { storage: { persist } });
    const repo = openAppRepository();
    expect(await repo.getPackInfo()).toBeNull();
    expect(persist).not.toHaveBeenCalled();
    const info = await repo.replacePack(makeSyntheticPack());
    expect(persist).toHaveBeenCalledTimes(1);
    expect(await repo.getPackInfo()).toEqual(info);
    // No storage API at all is fine too.
    vi.stubGlobal('navigator', {});
    await expect(openAppRepository().replacePack(makeSyntheticPack())).resolves.toMatchObject({ lessonCount: 8 });
  });
});
