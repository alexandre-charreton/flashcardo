/** Stores scores set by hand (R53, ADR-022): the change, the readings it unlocks, then a sync. */
import { MAX_ITEMS_PER_EVENT, type ProgressEvent, type ScoreSetEvent } from '../../domain/events';
import type { CoreServices } from '../appContext';
import { recordNewUnlocks } from '../reading/unlocks';

type ScoreServices = Pick<CoreServices, 'repository' | 'progress' | 'clock' | 'newId' | 'sync'>;

/** The time of the newest event that names one of the items, or null. */
function lastChange(events: readonly ProgressEvent[], itemIds: ReadonlySet<string>): number | null {
  let last: number | null = null;
  for (const event of events) {
    const names =
      event.kind === 'answer'
        ? itemIds.has(event.itemId)
        : (event.kind === 'learned' || event.kind === 'scoreSet') && event.itemIds.some((id) => itemIds.has(id));
    if (names && (last === null || event.ts > last)) last = event.ts;
  }
  return last;
}

/** `score` null: back to not learned. Rejects when the change could not be stored; nothing is stored then. */
export async function changeScores(
  services: ScoreServices,
  itemIds: readonly string[],
  score: number | null,
): Promise<void> {
  const { progress, clock, newId, sync } = services;
  // R39: a reading that is open stays open, also when it was not recorded yet and this change resets its items. If it
  // cannot be recorded, nothing is reset: afterwards the reading would be locked, with no trace that it was open.
  if (score === null) await recordNewUnlocks(services);
  const device = await progress.deviceId();
  // The change comes after everything this device knows of the items, also after events of a device whose clock is ahead.
  const last = lastChange(await progress.listEvents(), new Set(itemIds));
  const ts = Math.max(clock.now(), last === null ? 0 : last + 1);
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
  // A failure here is left to the next screen that loads the readings: their items stay learned.
  if (score !== null) await recordNewUnlocks(services).catch(() => undefined);
  sync.requestSync();
}
