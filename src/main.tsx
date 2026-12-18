import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/global.css';
import { BUILD_INFO } from './app/buildInfo';
import { PwaRoot } from './app/PwaRoot';
import { formatVersionLabel } from './domain/version';
import { App } from './ui/App';
import { NO_UPDATE } from './ui/updatePrompt';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('#root element missing');
}

createRoot(root).render(
  <StrictMode>
    {import.meta.env.PROD ? <PwaRoot /> : <App versionLabel={formatVersionLabel(BUILD_INFO)} update={NO_UPDATE} />}
  </StrictMode>,
);
