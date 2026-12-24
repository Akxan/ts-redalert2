import './platform/prepareBrowser';
import React from 'react';
import { createRoot } from 'react-dom/client';
import './setupThreeGlobal';
import App from './App.tsx';
import { keepPageStill } from './gui/keepPageStill';
import { followWindow } from './gui/shell/parts/scale';

keepPageStill();
// The page itself shows this if the program cannot be read.
document.getElementById('no-start')?.remove();
followWindow();

createRoot(document.getElementById('root')!).render(<React.StrictMode>
    <App />
  </React.StrictMode>);
