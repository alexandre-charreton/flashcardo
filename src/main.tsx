import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter } from 'react-router';
import './ui/global.css';
import { BUILD_INFO } from './app/buildInfo';
import { PwaRoot } from './app/PwaRoot';
import { openAppRepository } from './app/repository';
import { formatVersionLabel } from './domain/version';
import { App } from './ui/App';
import { appRoutes } from './ui/routes';
import { NO_UPDATE } from './ui/updatePrompt';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('#root element missing');
}

// Created once, outside React (ADR-008, ADR-009).
const router = createHashRouter(appRoutes);
const repository = openAppRepository();

createRoot(root).render(
  <StrictMode>
    {import.meta.env.PROD ? (
      <PwaRoot repository={repository} router={router} />
    ) : (
      <App versionLabel={formatVersionLabel(BUILD_INFO)} update={NO_UPDATE} repository={repository} router={router} />
    )}
  </StrictMode>,
);
