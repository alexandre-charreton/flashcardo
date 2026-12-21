/** Reads the readings' states from the stores, and records the readings the rule opens (R39, ADR-019 §1). */
import type { ReadingSummary } from '../../data/contentRepository';
import type { ReadingUnlockedEvent } from '../../domain/events';
import { isLearned, projectProgress } from '../../domain/progress';
import { newUnlocks, readingStates, type ReadingState } from '../../domain/reading';
import type { CoreServices } from '../appContext';

export interface LoadedReadings {
  readonly summaries: readonly ReadingSummary[];
  readonly states: readonly ReadingState[];
  /** Open now, and named by no event yet. */
  readonly opened: readonly string[];
}

export async function loadReadings({
  repository,
  progress,
}: Pick<CoreServices, 'repository' | 'progress'>): Promise<LoadedReadings> {
  const [summaries, kana, kanji, lessons, events] = await Promise.all([
    repository.listReadings(),
    repository.listAllItems('kana'),
    repository.listAllItems('kanji'),
    repository.listAllItems('lesson'),
    progress.listEvents(),
  ]);
  const projected = projectProgress(events);
  const states = readingStates(summaries, [...kana, ...kanji, ...lessons], events, (id) => isLearned(projected, id));
  return { summaries, states, opened: newUnlocks(states, events) };
}

type UnlockServices = Pick<CoreServices, 'repository' | 'progress' | 'clock' | 'newId'>;

/** One `readingUnlocked` event for these readings. `isCurrent`: asked just before the write. */
export async function recordUnlocks(
  { progress, clock, newId }: Omit<UnlockServices, 'repository'>,
  readingIds: readonly string[],
  isCurrent: () => boolean = () => true,
): Promise<boolean> {
  const ts = clock.now();
  const device = await progress.deviceId();
  if (!isCurrent()) return false;
  const event: ReadingUnlockedEvent = { id: newId(), ts, device, kind: 'readingUnlocked', readingIds };
  await progress.appendEvent(event);
  return true;
}

/** At the end of a Learning session: a new pack that arrives before Home opens could lock the reading again. */
export async function recordNewUnlocks(services: UnlockServices): Promise<void> {
  const { opened } = await loadReadings(services);
  if (opened.length > 0) await recordUnlocks(services, opened);
}
