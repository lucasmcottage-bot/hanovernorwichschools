import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import {PhoneAvatarUpload} from './components/PhoneAvatarTransfer';
import './index.css';
import {applyTheme} from './lib/themes';

// Apply saved theme before first paint to avoid a flash of the wrong theme
try {
  const raw = localStorage.getItem('wc:settings');
  if (raw) {
    const s = JSON.parse(raw);
    applyTheme(document.documentElement,s?.theme);
  } else {
    applyTheme(document.documentElement,'dark');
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
    {/^#avatar-upload=[a-f0-9]{64}$/.test(window.location.hash)?<PhoneAvatarUpload token={window.location.hash.slice(15)}/>:<App />}
  </StrictMode>,
);
