import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import {ALL_THEME_IDS,isLightTheme} from './lib/themes';

// Apply saved theme before first paint to avoid a flash of the wrong theme
try {
  const raw = localStorage.getItem('wc:settings');
  if (raw) {
    const s = JSON.parse(raw);
    if(ALL_THEME_IDS.includes(s?.theme)){if(s.theme==='dark')document.documentElement.classList.add('dark');else if(s.theme!=='light')document.documentElement.classList.add('theme-'+s.theme);document.documentElement.style.colorScheme=isLightTheme(s.theme)?'light':'dark';}
  } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
    document.documentElement.classList.add('dark');
  }
} catch {
  // ignore malformed settings
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
