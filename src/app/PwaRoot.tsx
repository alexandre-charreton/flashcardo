import type * as React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { formatVersionLabel } from '../domain/version';
import { App } from '../ui/App';
import { BUILD_INFO } from './buildInfo';

/** Production root: registers the service worker (no UI yet; T-1-07 adds the update banner). */
export function PwaRoot(): React.JSX.Element {
  useRegisterSW({ immediate: true });
  return <App versionLabel={formatVersionLabel(BUILD_INFO)} />;
}
