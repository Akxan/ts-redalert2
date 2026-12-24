import './platform/prepareBrowser';
import React from 'react';
import { createRoot } from 'react-dom/client';
import './setupThreeGlobal';
import App from './App.tsx';
import { keepPageStill } from './gui/keepPageStill';

keepPageStill();
// The page itself shows this if the program cannot be read.
document.getElementById('no-start')?.remove();

createRoot(document.getElementById('root')!).render(<React.StrictMode>
    <App />
  </React.StrictMode>);
