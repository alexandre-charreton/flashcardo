import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/global.css';
import { App } from './ui/App';

const root = document.getElementById('root');
if (root === null) {
  throw new Error('#root element missing');
}

createRoot(root).render(
  <StrictMode>
    <App versionLabel={'v' + __APP_VERSION__} />
  </StrictMode>,
);
