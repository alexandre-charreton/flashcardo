/** Renders the whole app (routes, shell, services) on a memory router for component tests (T-2-10). */
import { render, type RenderResult } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import type { DataRouter } from 'react-router';
import type { ContentRepository } from '../../src/data/contentRepository';
import { App } from '../../src/ui/App';
import { appRoutes } from '../../src/ui/routes';
import { NO_UPDATE, type UpdatePrompt } from '../../src/ui/updatePrompt';
import { createMemoryRepository } from './memory-repository';

export function renderApp(
  options: { path?: string; repository?: ContentRepository; update?: UpdatePrompt; versionLabel?: string } = {},
): RenderResult & { router: DataRouter } {
  const router = createMemoryRouter(appRoutes, { initialEntries: [options.path ?? '/'] });
  const result = render(
    <App
      versionLabel={options.versionLabel ?? 'v9.8.7'}
      update={options.update ?? NO_UPDATE}
      repository={options.repository ?? createMemoryRepository(() => new Date('2026-12-20T09:00:00.000Z'))}
      router={router}
    />,
  );
  return { ...result, router };
}
