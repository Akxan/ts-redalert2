import React from 'react';
import { createRoot } from 'react-dom/client';
import './setupThreeGlobal';
import App from './App.tsx';
import { keepPageStill } from './gui/keepPageStill';

keepPageStill();

createRoot(document.getElementById('root')!).render(<React.StrictMode>
    <App />
  </React.StrictMode>);
