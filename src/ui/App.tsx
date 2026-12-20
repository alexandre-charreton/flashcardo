import type * as React from 'react';
import { useMemo } from 'react';
import type { DataRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppServicesContext, type CoreServices } from './appContext';
import type { UpdatePrompt } from './updatePrompt';

export interface AppProps {
  readonly versionLabel: string;
  readonly update: UpdatePrompt;
  readonly services: CoreServices;
  /** Hash router in the app, memory router in tests. */
  readonly router: DataRouter;
}

export function App({ versionLabel, update, services, router }: AppProps): React.JSX.Element {
  const value = useMemo(() => ({ ...services, versionLabel, update }), [services, versionLabel, update]);
  return (
    <AppServicesContext.Provider value={value}>
      <RouterProvider router={router} />
    </AppServicesContext.Provider>
  );
}
