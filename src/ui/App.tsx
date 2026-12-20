import type * as React from 'react';
import { useMemo } from 'react';
import type { DataRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import type { ContentRepository } from '../data/contentRepository';
import { AppServicesContext } from './appContext';
import type { UpdatePrompt } from './updatePrompt';

export interface AppProps {
  readonly versionLabel: string;
  readonly update: UpdatePrompt;
  readonly repository: ContentRepository;
  /** Hash router in the app, memory router in tests. */
  readonly router: DataRouter;
}

export function App({ versionLabel, update, repository, router }: AppProps): React.JSX.Element {
  const services = useMemo(() => ({ versionLabel, update, repository }), [versionLabel, update, repository]);
  return (
    <AppServicesContext.Provider value={services}>
      <RouterProvider router={router} />
    </AppServicesContext.Provider>
  );
}
