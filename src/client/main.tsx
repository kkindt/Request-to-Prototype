import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/tokens/base.css';
import './app.css';
import { App } from './App.tsx';
import { prepareAnnouncer } from './ui/lib/announce';

prepareAnnouncer();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
