/** Stores scores set by hand (R53, ADR-022): the change, the readings it unlocks, then a sync. */
import { MAX_ITEMS_PER_EVENT, type ScoreSetEvent } from '../../domain/events';
import type { CoreServices } from '../appContext';
import { recordNewUnlocks } from '../reading/unlocks';

type ScoreServices = Pick<CoreServices, 'repository' | 'progress' | 'clock' | 'newId' | 'sync'>;

/** `score` null: back to not learned. Rejects when the change could not be stored; nothing is stored then. */
export async function changeScores(
  services: ScoreServices,
  itemIds: readonly string[],
  score: number | null,
): Promise<void> {
  const { progress, clock, newId, sync } = services;
  // A failure to record an unlock is left to the next screen that loads the readings.
  const recordUnlocks = (): Promise<void> => recordNewUnlocks(services).catch(() => undefined);
  // R39: a reading that is open stays open, also when it was not recorded yet and this change resets its items.
  if (score === null) await recordUnlocks();
  const device = await progress.deviceId();
  const ts = clock.now();
  const events: ScoreSetEvent[] = [];
  for (let from = 0; from < itemIds.length; from += MAX_ITEMS_PER_EVENT) {
    events.push({
      id: newId(),
      ts,
      device,
      kind: 'scoreSet',
      itemIds: itemIds.slice(from, from + MAX_ITEMS_PER_EVENT),
      score,
    });
  }
  await progress.appendEvents(events);
  if (score !== null) await recordUnlocks();
  sync.requestSync();
}
