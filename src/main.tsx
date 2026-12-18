import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/global.css';
import { BUILD_INFO } from './app/buildInfo';
import { formatVersionLabel } from './domain/version';
import { App } from './ui/App';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('#root element missing');
}

createRoot(root).render(
  <StrictMode>
    <App versionLabel={formatVersionLabel(BUILD_INFO)} />
  </StrictMode>,
);
