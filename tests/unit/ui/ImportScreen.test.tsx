// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_PACK_BYTES, type ContentPack } from '../../../src/content/schema';
import type { ContentRepository, PackInfo } from '../../../src/data/contentRepository';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryRepository } from '../../support/memory-repository';
import { renderApp } from '../../support/render-app';

afterEach(() => {
  cleanup();
});

const clock = (): Date => new Date('2026-12-20T09:00:00.000Z');

function chooseFile(text: string, name = 'content-pack.json'): void {
  const file = new File([text], name, { type: 'application/json' });
  fireEvent.change(screen.getByLabelText('Content pack file'), { target: { files: [file] } });
}

const choosePack = (pack: ContentPack): void => {
  chooseFile(JSON.stringify(pack));
};

/** A stored pack whose kanji list differs from the synthetic one, so its packId differs too. */
function storedOtherPack(): ContentPack {
  const pack = makeSyntheticPack();
  return makeSyntheticPack({ kanji: pack.kanji.slice(0, 1) });
}

describe('ImportScreen', () => {
  it('R24: choosing a valid pack shows its summary before anything is stored', async () => {
    const repository = createMemoryRepository(clock);
    renderApp({ path: '/import', repository });
    expect(screen.getByRole('heading', { level: 1, name: 'Import content pack' })).toBeDefined();
    const pack = makeSyntheticPack();
    choosePack(pack);
    expect(await screen.findByText('Kanji: 3')).toBeDefined();
    expect(screen.getByText('Lessons items: 8 (4 words, 2 expressions, 2 grammar exercises)')).toBeDefined();
    expect(screen.getByText('Built: 2026-12-19')).toBeDefined();
    expect(screen.getByText(`Pack: ${pack.packId.slice(0, 8)}`)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Import' })).toBeDefined();
    expect(await repository.getPackInfo()).toBeNull();
  });

  it('R2: the import preview counts grammar items among the Lessons items', async () => {
    renderApp({ path: '/import', repository: createMemoryRepository(clock) });
    choosePack(makeSyntheticPack());
    expect(await screen.findByText('Lessons items: 8 (4 words, 2 expressions, 2 grammar exercises)')).toBeDefined();
    cleanup();
    // A pack built before grammar existed does not mention it.
    const pack = makeSyntheticPack();
    renderApp({ path: '/import', repository: createMemoryRepository(clock) });
    choosePack(makeSyntheticPack({ lessons: pack.lessons.filter((i) => i.subtype !== 'grammar'), grammarPoints: [] }));
    expect(await screen.findByText('Lessons items: 6 (4 words, 2 expressions)')).toBeDefined();
  });

  it('R24: confirming the import stores the pack and offers to browse it', async () => {
    const repository = createMemoryRepository(clock);
    renderApp({ path: '/import', repository });
    const pack = makeSyntheticPack();
    choosePack(pack);
    fireEvent.click(await screen.findByRole('button', { name: 'Import' }));
    expect((await screen.findByRole('status')).textContent).toBe('Content pack imported.');
    expect((await repository.getPackInfo())?.packId).toBe(pack.packId);
    const main = within(screen.getByRole('main'));
    expect(main.getByRole('link', { name: 'Browse items' }).getAttribute('href')).toBe('/browse/kanji');
    expect(main.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/');
  });

  it('R24: Cancel stores nothing', async () => {
    const repository = createMemoryRepository(clock);
    renderApp({ path: '/import', repository });
    choosePack(makeSyntheticPack());
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Kanji: 3')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Import' })).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Content pack file').disabled).toBe(false);
    expect(await repository.getPackInfo()).toBeNull();
  });

  it('R24: a file that is not a content pack is rejected with its reason and nothing changes', async () => {
    const stored = storedOtherPack();
    const repository = createMemoryRepository(clock, stored);
    renderApp({ path: '/import', repository });
    chooseFile('{"hello": "world"}', 'notes.json');
    expect((await screen.findByRole('alert')).textContent).toContain('This file is not a Flashcardo content pack.');
    expect(screen.queryByRole('button', { name: 'Import' })).toBeNull();

    chooseFile(JSON.stringify({ ...makeSyntheticPack(), packId: 'not-hex' }));
    const alert = await screen.findByText(/damaged or incomplete/);
    expect(
      within(alert.closest('[role="alert"]') as HTMLElement).getByText('packId: must be 64 hex characters'),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Import' })).toBeNull();
    expect((await repository.getPackInfo())?.packId).toBe(stored.packId);
  });

  it('R24: a pack with another schema version asks for a rebuild', async () => {
    renderApp({ path: '/import' });
    chooseFile(JSON.stringify({ ...makeSyntheticPack(), schemaVersion: 5 }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('schema version 5');
    expect(alert.textContent).toContain('Rebuild it on the PC with "npm run build-content-pack"');
  });

  it('R24: the summary warns that the current pack will be replaced', async () => {
    const stored = storedOtherPack();
    renderApp({ path: '/import', repository: createMemoryRepository(clock, stored) });
    choosePack(makeSyntheticPack());
    expect(
      await screen.findByText(`This replaces the pack imported on 2026-12-20 (pack ${stored.packId.slice(0, 8)}).`),
    ).toBeDefined();
  });

  it('R24: a storage failure keeps the previous content and says so', async () => {
    let fail: (error: Error) => void = () => undefined;
    const memory = createMemoryRepository(clock);
    const repository: ContentRepository = {
      ...memory,
      replacePack: () =>
        new Promise<PackInfo>((_resolve, reject) => {
          fail = reject;
        }),
    };
    renderApp({ path: '/import', repository });
    choosePack(makeSyntheticPack());
    fireEvent.click(await screen.findByRole('button', { name: 'Import' }));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Import' }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancel' }).disabled).toBe(true);
    fail(new Error('the disk is full'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Import failed: the disk is full. Your previous content is unchanged.',
    );
    expect(await memory.getPackInfo()).toBeNull();
  });

  it('R24: a file that cannot be read is rejected with the reason', async () => {
    renderApp({ path: '/import' });
    const unreadable = { name: 'pack.json', size: 10, text: () => Promise.reject(new Error('permission denied')) };
    fireEvent.change(screen.getByLabelText('Content pack file'), { target: { files: [unreadable] } });
    expect((await screen.findByRole('alert')).textContent).toBe('The file could not be read: permission denied');
  });

  it('R24: clearing the file choice removes the summary', async () => {
    renderApp({ path: '/import' });
    choosePack(makeSyntheticPack());
    expect(await screen.findByText('Kanji: 3')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Content pack file'), { target: { files: [] } });
    expect(screen.queryByText('Kanji: 3')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Import' })).toBeNull();
  });

  it('R24: a slow read of an earlier file does not replace the summary of the file chosen after it', async () => {
    renderApp({ path: '/import' });
    let finishSlowRead: (text: string) => void = () => undefined;
    const slow = {
      name: 'old.json',
      size: 10,
      text: () =>
        new Promise<string>((resolve) => {
          finishSlowRead = resolve;
        }),
    };
    fireEvent.change(screen.getByLabelText('Content pack file'), { target: { files: [slow] } });
    choosePack(makeSyntheticPack());
    expect(await screen.findByText('Kanji: 3')).toBeDefined();
    await act(async () => {
      finishSlowRead('{"hello": "world"}');
      await Promise.resolve();
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Kanji: 3')).toBeDefined();
  });

  it('R24: choosing Import in the menu after an import starts a new import', async () => {
    renderApp({ path: '/import' });
    choosePack(makeSyntheticPack());
    fireEvent.click(await screen.findByRole('button', { name: 'Import' }));
    await screen.findByRole('status');
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Import' }));
    expect(await screen.findByLabelText('Content pack file')).toBeDefined();
    expect(screen.queryByText('Content pack imported.')).toBeNull();
  });

  it('R24: a file larger than a content pack can be is rejected before it is read', async () => {
    renderApp({ path: '/import' });
    const text = vi.fn(() => Promise.resolve('{}'));
    const huge = { name: 'video.mp4', size: MAX_PACK_BYTES + 1, text };
    fireEvent.change(screen.getByLabelText('Content pack file'), { target: { files: [huge] } });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'This file is too large to be a Flashcardo content pack.',
    );
    expect(text).not.toHaveBeenCalled();
  });

  it('R24: after a failed import the same pack can be imported again', async () => {
    const memory = createMemoryRepository(clock);
    let attempts = 0;
    const repository: ContentRepository = {
      ...memory,
      replacePack: (pack) => {
        attempts += 1;
        return attempts === 1 ? Promise.reject(new Error('the disk is full')) : memory.replacePack(pack);
      },
    };
    renderApp({ path: '/import', repository });
    const pack = makeSyntheticPack();
    choosePack(pack);
    fireEvent.click(await screen.findByRole('button', { name: 'Import' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Import failed: the disk is full.');
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect((await screen.findByRole('status')).textContent).toBe('Content pack imported.');
    expect((await memory.getPackInfo())?.packId).toBe(pack.packId);
  });

  it('R24: the file input is cleared after each choice, so the same file can be chosen again', async () => {
    renderApp({ path: '/import' });
    const input = screen.getByLabelText<HTMLInputElement>('Content pack file');
    const cleared = vi.fn();
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => '',
      set: (value: string) => {
        if (value === '') cleared();
      },
    });
    chooseFile('{"hello": "world"}', 'notes.json');
    await screen.findByRole('alert');
    expect(cleared).toHaveBeenCalled();
  });
});
