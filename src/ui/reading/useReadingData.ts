/** The readings and their states (R39, R42; ADR-019 §2, §4), read again after a sync that changed stored data. */
import { useEffect, useState } from 'react';
import type { ReadingSummary as ReadingSummaryRow } from '../../data/contentRepository';
import { isLearned, projectProgress } from '../../domain/progress';
import { readingStates, type ReadingState } from '../../domain/reading';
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
  const { repository, progress } = useAppServices();
  const revision = useSyncRevision();
  const [state, setState] = useState<ReadingDataState>({ status: 'loading' });
  useEffect(() => {
    let active = true;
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
      },
      (error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [repository, progress, revision]);
  return state;
}
