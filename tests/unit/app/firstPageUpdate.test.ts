import { describe, expect, it, vi } from 'vitest';
import { reloadAfterActivationIfUncontrolled, type WorkerLike } from '../../../src/app/update/firstPageUpdate';

/** A fake service worker whose state the test moves forward, emitting 'statechange' like the browser. */
class FakeWorker implements WorkerLike {
  state: string;
  private readonly listeners = new Set<() => void>();
  constructor(state: string) {
    this.state = state;
  }
  addEventListener(_type: 'statechange', fn: () => void): void {
    this.listeners.add(fn);
  }
  removeEventListener(_type: 'statechange', fn: () => void): void {
    this.listeners.delete(fn);
  }
  moveTo(state: string): void {
    this.state = state;
    for (const fn of [...this.listeners]) fn();
  }
  get listenerCount(): number {
    return this.listeners.size;
  }
}

describe('first-page update fallback', () => {
  it('US-1.4.3: on a controlled page the fallback does nothing (the normal reload path applies)', () => {
    const reload = vi.fn();
    const worker = new FakeWorker('installed');
    reloadAfterActivationIfUncontrolled(true, { waiting: worker }, reload);
    worker.moveTo('activating');
    worker.moveTo('activated');
    expect(reload).not.toHaveBeenCalled();
    expect(worker.listenerCount).toBe(0);
  });

  it('US-1.4.3: on an uncontrolled page Update reloads once after the new version activates', () => {
    const reload = vi.fn();
    const worker = new FakeWorker('installed');
    reloadAfterActivationIfUncontrolled(false, { waiting: worker }, reload);
    worker.moveTo('installed');
    worker.moveTo('activating');
    expect(reload).not.toHaveBeenCalled();
    worker.moveTo('activated');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(worker.listenerCount).toBe(0);
    worker.moveTo('redundant');
    worker.moveTo('activated');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('US-1.4.3: on an uncontrolled page with nothing waiting Update reloads at once', () => {
    const noWaiting = vi.fn();
    reloadAfterActivationIfUncontrolled(false, { waiting: null }, noWaiting);
    expect(noWaiting).toHaveBeenCalledTimes(1);

    const noRegistration = vi.fn();
    reloadAfterActivationIfUncontrolled(false, undefined, noRegistration);
    expect(noRegistration).toHaveBeenCalledTimes(1);

    for (const state of ['activated', 'redundant']) {
      const alreadyDone = vi.fn();
      const worker = new FakeWorker(state);
      reloadAfterActivationIfUncontrolled(false, { waiting: worker }, alreadyDone);
      expect(alreadyDone, state).toHaveBeenCalledTimes(1);
      expect(worker.listenerCount).toBe(0);
    }

    const becameRedundant = vi.fn();
    const worker = new FakeWorker('installed');
    reloadAfterActivationIfUncontrolled(false, { waiting: worker }, becameRedundant);
    worker.moveTo('redundant');
    expect(becameRedundant).toHaveBeenCalledTimes(1);
  });

  it('US-1.4.5: the fallback never reloads unless it is called from Update', () => {
    const reload = vi.fn();
    const worker = new FakeWorker('installed');
    worker.moveTo('activating');
    worker.moveTo('activated');
    worker.moveTo('redundant');
    expect(reload).not.toHaveBeenCalled();
    expect(worker.listenerCount).toBe(0);
  });
});
