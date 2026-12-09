import './file-that-does-not-exist.css';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { initSettings } from './lib/settings';

initSettings();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
