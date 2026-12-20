/** Renders the whole app (routes, shell, services) on a memory router for component tests (T-2-10, T-4-02). */
import { render, type RenderResult } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import type { DataRouter } from 'react-router';
import type { ContentRepository } from '../../src/data/contentRepository';
import type { ProgressRepository } from '../../src/data/progressRepository';
import { seededRng } from '../../src/domain/random';
import type { Clock, Rng } from '../../src/domain/types';
import type { SyncController } from '../../src/sync/controller';
import { App } from '../../src/ui/App';
import type { CoreServices } from '../../src/ui/appContext';
import { appRoutes } from '../../src/ui/routes';
import type { ThemeStore } from '../../src/ui/theme';
import { NO_UPDATE, type UpdatePrompt } from '../../src/ui/updatePrompt';
import { createFakeSync } from './fake-sync';
import { createMemoryProgressRepository } from './memory-progress';
import { createMemoryRepository } from './memory-repository';
import { counterIds, fixedClock, memoryThemeStore } from './study-services';

export interface RenderAppOptions {
  path?: string;
  repository?: ContentRepository;
  progress?: ProgressRepository;
  clock?: Clock;
  rng?: Rng;
  newId?: () => string;
  theme?: ThemeStore;
  sync?: SyncController;
  update?: UpdatePrompt;
  versionLabel?: string;
}

export function renderApp(
  options: RenderAppOptions = {},
): RenderResult & { router: DataRouter; services: CoreServices } {
  const router = createMemoryRouter(appRoutes, { initialEntries: [options.path ?? '/'] });
  const services: CoreServices = {
    repository: options.repository ?? createMemoryRepository(() => new Date('2026-12-20T09:00:00.000Z')),
    progress: options.progress ?? createMemoryProgressRepository(counterIds('device')),
    clock: options.clock ?? fixedClock(),
    rng: options.rng ?? seededRng(1),
    newId: options.newId ?? counterIds('e'),
    theme: options.theme ?? memoryThemeStore(),
    sync: options.sync ?? createFakeSync(),
  };
  const result = render(
    <App
      versionLabel={options.versionLabel ?? 'v9.8.7'}
      update={options.update ?? NO_UPDATE}
      services={services}
      router={router}
    />,
  );
  return { ...result, router, services };
}
