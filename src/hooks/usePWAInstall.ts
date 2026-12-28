import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let listenersInitialized = false;
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalIsInstalled = false;
let globalIsIOS = false;
const pwaListeners = new Set<() => void>();

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isTouchMac =
    navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  return /iphone|ipad|ipod/.test(ua) || isTouchMac;
}

function notifyPwaListeners() {
  pwaListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function initPWAInstallListeners(): void {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  globalIsInstalled = detectStandalone();
  globalIsIOS = detectIOS();

  const handleBeforeInstall = (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPwaListeners();
  };

  const handleInstalled = () => {
    globalIsInstalled = true;
    globalDeferredPrompt = null;
    notifyPwaListeners();
  };

  const handleDisplayModeChange = () => {
    globalIsInstalled = detectStandalone();
    notifyPwaListeners();
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstall);
  window.addEventListener('appinstalled', handleInstalled);
  try {
    window.matchMedia('(display-mode: standalone)').addEventListener('change', handleDisplayModeChange);
  } catch {
    // older Safari fallback
  }
}

initPWAInstallListeners();

export function usePWAInstall() {
  const [, setTick] = useState(0);

  useEffect(() => {
    initPWAInstallListeners();
    const bump = () => setTick((t) => t + 1);
    pwaListeners.add(bump);
    // Sync standalone state once on mount
    const currentStandalone = detectStandalone();
    if (currentStandalone !== globalIsInstalled) {
      globalIsInstalled = currentStandalone;
      bump();
    }
    return () => {
      pwaListeners.delete(bump);
    };
  }, []);

  const install = useCallback(async () => {
    if (!globalDeferredPrompt) return false;
    try {
      await globalDeferredPrompt.prompt();
      const { outcome } = await globalDeferredPrompt.userChoice;
      if (outcome === 'accepted') {
        globalIsInstalled = true;
        globalDeferredPrompt = null;
        notifyPwaListeners();
        return true;
      }
      // Browser consumes the event once shown; clear reference
      globalDeferredPrompt = null;
      notifyPwaListeners();
      return false;
    } catch {
      return false;
    }
  }, []);

  return {
    isInstallable: Boolean(globalDeferredPrompt) && !globalIsInstalled,
    isInstalled: globalIsInstalled,
    isIOS: globalIsIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  return isOnline;
}
