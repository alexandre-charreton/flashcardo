/** Everything a study session needs, read once when its screen opens (docs/architecture.md §13.3). */
import { useEffect, useState } from 'react';
import type { ProgressEvent } from '../../domain/events';
import type { Item } from '../../domain/items';
import type { EngineSettings } from '../../domain/settings';
import { useAppServices } from '../appContext';

export type StudyCategory = 'kana' | 'kanji' | 'lesson';

export function isStudyCategory(value: string | undefined): value is StudyCategory {
  return value === 'kana' || value === 'kanji' || value === 'lesson';
}

export interface SessionSetup {
  /** Every item of the category, in Genki order. */
  readonly items: readonly Item[];
  /** The whole progress log (every category: kanji learned in Kanjis matter for Lessons, R36/R37). */
  readonly events: readonly ProgressEvent[];
  readonly settings: EngineSettings;
  readonly device: string;
}

export type SessionSetupState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | ({ readonly status: 'ready' } & SessionSetup);

export function useSessionSetup(category: StudyCategory): SessionSetupState {
  const { repository, progress } = useAppServices();
  const [state, setState] = useState<SessionSetupState>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    Promise.all([
      repository.listAllItems(category),
      progress.listEvents(),
      progress.getSettings(),
      progress.deviceId(),
    ]).then(
      ([items, events, settings, device]) => {
        if (active) setState({ status: 'ready', items, events, settings, device });
      },
      (error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [repository, progress, category]);
  return state;
}
