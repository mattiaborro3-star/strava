import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import {demoFetch} from './mobile-demo';
import './index.css';

// The preview HTML is only built for Vercel Preview deployments or explicit
// local preview builds. Requests never fall through to the real backend.
window.fetch=demoFetch() as typeof window.fetch;
createRoot(document.getElementById('root')!).render(<App/>);
