import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter } from 'react-router';
import './ui/global.css';
import { BUILD_INFO } from './app/buildInfo';
import { systemClock } from './app/clock';
import { PwaRoot } from './app/PwaRoot';
import { createGisTokenSource } from './app/googleTokens';
import { cryptoRng } from './app/random';
import { openAppStorage } from './app/repository';
import { applyStoredTheme, localThemeStore } from './app/theme';
import { formatVersionLabel } from './domain/version';
import { createSyncController } from './sync/controller';
import { createDriveAdapter } from './sync/driveAdapter';
import { App } from './ui/App';
import type { CoreServices } from './ui/appContext';
import { appRoutes } from './ui/routes';
import { NO_UPDATE } from './ui/updatePrompt';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('#root element missing');
}

// Before the first render, so the first paint has the chosen colours (ADR-014 §4).
applyStoredTheme(window);

// Created once, outside React (ADR-008, ADR-009, ADR-014).
const router = createHashRouter(appRoutes);
const newId = (): string => crypto.randomUUID();
const storage = openAppStorage(newId);
// Sync (ADR-017): off when this build has no Google client id.
const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const sync = createSyncController({
  tokens: clientId ? createGisTokenSource(window, clientId) : null,
  makePort: (accessToken) => createDriveAdapter({ fetch: window.fetch.bind(window), accessToken }),
  progress: storage.progress,
  content: storage.repository,
  state: storage.syncState,
  clock: systemClock,
  isOnline: () => navigator.onLine,
});
window.addEventListener('online', () => {
  sync.requestSync();
});
void sync.start();
const services: CoreServices = {
  repository: storage.repository,
  progress: storage.progress,
  clock: systemClock,
  rng: cryptoRng(),
  newId,
  theme: localThemeStore(window),
  sync,
};

createRoot(root).render(
  <StrictMode>
    {import.meta.env.PROD ? (
      <PwaRoot services={services} router={router} />
    ) : (
      <App versionLabel={formatVersionLabel(BUILD_INFO)} update={NO_UPDATE} services={services} router={router} />
    )}
  </StrictMode>,
);
