/** The progress projection the screens read (ADR-011, docs/architecture.md §13.2). */
import { useEffect, useState } from 'react';
import type { ProgressEvent } from '../../domain/events';
import { isLearned, projectProgress, type Progress } from '../../domain/progress';
import { useAppServices } from '../appContext';
import { useSyncRevision } from '../useSync';

export interface StudyData {
  readonly events: readonly ProgressEvent[];
  readonly progress: Progress;
  /** R36, R37.1: a kanji is learned when its Kanjis item is. */
  readonly isKanjiLearned: (kanji: string) => boolean;
}

export function studyDataOf(events: readonly ProgressEvent[]): StudyData {
  const progress = projectProgress(events);
  return { events, progress, isKanjiLearned: (kanji) => isLearned(progress, `kanji:${kanji}`) };
}

export type StudyDataState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | ({ readonly status: 'ready' } & StudyData);

/** Loads the event log on mount, and again after a sync that changed it. */
export function useStudyData(): StudyDataState {
  const { progress } = useAppServices();
  const revision = useSyncRevision();
  const [state, setState] = useState<StudyDataState>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    progress.listEvents().then(
      (events) => {
        if (active) setState({ status: 'ready', ...studyDataOf(events) });
      },
      (error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [progress, revision]);
  return state;
}

const NOTHING_LEARNED = (): boolean => false;

/** The learned-kanji predicate, or "nothing learned" until the log is read (or when it cannot be). */
export function useKanjiLearned(): (kanji: string) => boolean {
  const state = useStudyData();
  return state.status === 'ready' ? state.isKanjiLearned : NOTHING_LEARNED;
}
