/** Services the screens need, provided once by App (ADR-008, ADR-009). The UI reaches storage only through here. */
import { createContext, useContext } from 'react';
import type { ContentRepository } from '../data/contentRepository';
import type { UpdatePrompt } from './updatePrompt';

export interface AppServices {
  readonly versionLabel: string;
  readonly update: UpdatePrompt;
  readonly repository: ContentRepository;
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
