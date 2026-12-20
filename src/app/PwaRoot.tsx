import type * as React from 'react';
import type { DataRouter } from 'react-router';
import { formatVersionLabel } from '../domain/version';
import { App } from '../ui/App';
import type { CoreServices } from '../ui/appContext';
import { BUILD_INFO } from './buildInfo';
import { useUpdatePrompt } from './update/useUpdatePrompt';

/** Production root: registers the service worker and wires the update banner (ADR-005). */
export function PwaRoot({
  services,
  router,
}: {
  readonly services: CoreServices;
  readonly router: DataRouter;
}): React.JSX.Element {
  const update = useUpdatePrompt();
  return <App versionLabel={formatVersionLabel(BUILD_INFO)} update={update} services={services} router={router} />;
}
