import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// the theme first, so that screen styles can refine it
import './ui/kit/theme.css';
import App from './App';
import { store } from './game/store';
import { toast } from './ui/kit';
import { decorEdit } from './scene/decorEdit';

// development only: lets test scripts drive the game (window.__pivot.store, window.__pivot.toast, window.__pivot.decorEdit)
if (import.meta.env.DEV) (window as unknown as { __pivot: unknown }).__pivot = { store, toast, decorEdit };

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
