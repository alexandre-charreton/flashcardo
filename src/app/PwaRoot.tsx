import type * as React from 'react';
import type { DataRouter } from 'react-router';
import type { ContentRepository } from '../data/contentRepository';
import { formatVersionLabel } from '../domain/version';
import { App } from '../ui/App';
import { BUILD_INFO } from './buildInfo';
import { useUpdatePrompt } from './update/useUpdatePrompt';

/** Production root: registers the service worker and wires the update banner (ADR-005). */
export function PwaRoot({
  repository,
  router,
}: {
  readonly repository: ContentRepository;
  readonly router: DataRouter;
}): React.JSX.Element {
  const update = useUpdatePrompt();
  return <App versionLabel={formatVersionLabel(BUILD_INFO)} update={update} repository={repository} router={router} />;
}
