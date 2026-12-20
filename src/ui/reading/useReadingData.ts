/** The readings and their states (R39, R42; ADR-019 §2, §4), read again after a sync that changed stored data.
 *  A load that finds readings the rule opens, and that no event names yet, records them in one `readingUnlocked`
 *  event and asks for a sync, so they stay unlocked on every device after a new pack (ADR-019 §1). */
import { useEffect, useState } from 'react';
import type { ReadingSummary as ReadingSummaryRow } from '../../data/contentRepository';
import { isLearned, projectProgress } from '../../domain/progress';
import type { ReadingUnlockedEvent } from '../../domain/events';
import { newUnlocks, readingStates, type ReadingState } from '../../domain/reading';
import { useAppServices } from '../appContext';
import { useSyncRevision } from '../useSync';

export type { ReadingSummaryRow };

export interface ReadingData {
  /** One per reading, in Genki order. */
  readonly states: readonly ReadingState[];
  /** The same readings' titles and lessons, in the same order. */
  readonly summaries: readonly ReadingSummaryRow[];
}

export type ReadingDataState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | ({ readonly status: 'ready' } & ReadingData);

export function useReadingData(): ReadingDataState {
  const { repository, progress, clock, newId, sync } = useAppServices();
  const revision = useSyncRevision();
  const [state, setState] = useState<ReadingDataState>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    // Written only by a load that is still current, so StrictMode's discarded first effect writes nothing. A failed
    // write is left for the next load to try again: the unlock rule still holds until then.
    const recordUnlocks = (readingIds: readonly string[]): void => {
      const ts = clock.now();
      progress
        .deviceId()
        .then(async (device) => {
          if (!active) return;
          const event: ReadingUnlockedEvent = { id: newId(), ts, device, kind: 'readingUnlocked', readingIds };
          await progress.appendEvent(event);
          sync.requestSync();
        })
        .catch(() => undefined);
    };
    Promise.all([
      repository.listReadings(),
      repository.listAllItems('kana'),
      repository.listAllItems('kanji'),
      repository.listAllItems('lesson'),
      progress.listEvents(),
    ]).then(
      ([summaries, kana, kanji, lessons, events]) => {
        if (!active) return;
        const projected = projectProgress(events);
        const states = readingStates(summaries, [...kana, ...kanji, ...lessons], events, (id) =>
          isLearned(projected, id),
        );
        setState({ status: 'ready', states, summaries });
        const opened = newUnlocks(states, events);
        if (opened.length > 0) recordUnlocks(opened);
      },
      (error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [repository, progress, clock, newId, sync, revision]);
  return state;
}
