import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter } from 'react-router';
import './ui/global.css';
import { BUILD_INFO } from './app/buildInfo';
import { systemClock } from './app/clock';
import { PwaRoot } from './app/PwaRoot';
import { cryptoRng } from './app/random';
import { openAppStorage } from './app/repository';
import { applyStoredTheme, localThemeStore } from './app/theme';
import { formatVersionLabel } from './domain/version';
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
const services: CoreServices = {
  ...openAppStorage(newId),
  clock: systemClock,
  rng: cryptoRng(),
  newId,
  theme: localThemeStore(window),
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
