/** Service-worker update prompt for the UI (ADR-005). The only importer of `virtual:pwa-register/react`. */
import { useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type { UpdatePrompt } from '../../ui/updatePrompt';
import { reloadAfterActivationIfUncontrolled } from './firstPageUpdate';
import { browserUpdateEnv, startUpdateChecks } from './updateChecker';

export function useUpdatePrompt(): UpdatePrompt {
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | undefined>(undefined);
  // Whether a worker controlled this page when it loaded. workbox-window reads the same value when it registers and
  // only marks the later `controlling` event as an update (the plugin's reload) in that case. A page claimed later
  // (the first page, via clientsClaim) or never (after a hard reload) needs the fallback reload instead.
  const controlledAtLoad = useRef(navigator.serviceWorker?.controller != null);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onNeedRefresh: () => setDismissed(false), // an even newer version shows the banner again
    onRegisteredSW: (_url, registration) => {
      registrationRef.current = registration;
      if (registration) startUpdateChecks(() => registration.update(), browserUpdateEnv(window));
    },
    onRegisterError: () => undefined, // no SW support: the app still works, nothing to show
  });
  return {
    visible: needRefresh && !dismissed,
    updating,
    update: () => {
      setUpdating(true);
      // The helper reads the waiting worker synchronously, before the skip-waiting message is sent.
      reloadAfterActivationIfUncontrolled(controlledAtLoad.current, registrationRef.current, () =>
        window.location.reload(),
      );
      void updateServiceWorker(true);
    },
    later: () => setDismissed(true),
  };
}
