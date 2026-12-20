/** Services the screens need, provided once by App (ADR-008, ADR-009, ADR-014). The UI reaches storage, time and
 *  randomness only through here. */
import { createContext, useContext } from 'react';
import type { ContentRepository } from '../data/contentRepository';
import type { ProgressRepository } from '../data/progressRepository';
import type { Clock, Rng } from '../domain/types';
import type { SyncController } from '../sync/controller';
import type { ThemeStore } from './theme';
import type { UpdatePrompt } from './updatePrompt';

/** What the composition root (src/main.tsx, or a test) injects besides the version label and the update prompt. */
export interface CoreServices {
  readonly repository: ContentRepository;
  readonly progress: ProgressRepository;
  readonly clock: Clock;
  readonly rng: Rng;
  readonly newId: () => string;
  readonly theme: ThemeStore;
  /** Google Drive sync (ADR-017 §4); 'off' when the build has no client id. */
  readonly sync: SyncController;
}

export interface AppServices extends CoreServices {
  readonly versionLabel: string;
  readonly update: UpdatePrompt;
}

export const AppServicesContext = createContext<AppServices | null>(null);

/** Throws if used outside the provider. */
export function useAppServices(): AppServices {
  const services = useContext(AppServicesContext);
  if (!services) throw new Error('useAppServices must be used inside <App>');
  return services;
}

export function useRepository(): ContentRepository {
  return useAppServices().repository;
}
