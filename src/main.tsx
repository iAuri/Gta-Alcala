import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { initPWAInstallListeners } from './hooks/usePWAInstall.ts';
import { initMultiTouchButtonSupport } from './lib/multiTouchTap.ts';
import App from './App.tsx';
import './index.css';

initPWAInstallListeners();
initMultiTouchButtonSupport();

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void registration.update().catch(() => {});
      }
    });
  },
});

createRoot(document.getElementById('root')!).render(<App />);
