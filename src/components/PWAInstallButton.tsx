import React, { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

const BANNER_DISMISS_KEY = 'alcala_pwa_banner_dismissed_at';
const BANNER_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export const IOSInstallGuideModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/68 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-[#E7E0D3] text-[#241E1A]">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-[#241E1A]">Instalar en iPhone / iPad</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F7F3EB] text-[#6B5B45]"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-[#4F443A]">
          1. Pulsa el botón <strong>Compartir</strong> en la barra de Safari.<br />
          2. Baja y selecciona <strong>Añadir a pantalla de inicio</strong>.<br />
          3. Pulsa <strong>Añadir</strong> y la app quedará instalada como aplicación propia.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-[#C2522C] py-2.5 text-sm font-semibold text-white hover:bg-[#A64220] transition"
        >
          Entendido
        </button>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Instalar app"
        aria-label="Instalar app"
        className={`flex items-center gap-1.5 rounded-xl bg-[#3F5A36] text-white font-semibold transition hover:bg-[#32492B] active:scale-[0.98] whitespace-nowrap shrink-0 ${
          compact ? 'px-1.5 sm:px-2.5 py-1 sm:py-1.5 text-xs min-h-[32px] sm:min-h-[36px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
        }`}
      >
        <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>Instalar app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Instalar app"
          aria-label="Instalar app"
          className={`flex items-center gap-1.5 rounded-xl border border-[#D8CEBE] bg-white text-[#241E1A] font-medium transition hover:bg-[#F7F3EB] whitespace-nowrap shrink-0 ${
            compact ? 'px-1.5 sm:px-2.5 py-1 sm:py-1.5 text-xs min-h-[32px] sm:min-h-[36px]' : 'px-3.5 py-2 text-sm min-h-[44px]'
          }`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className={compact ? 'hidden sm:inline' : ''}>Instalar</span>
        </button>
        <IOSInstallGuideModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
      </>
    );
  }

  return null;
};

export const AutoPWAInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      const ts = Number(localStorage.getItem(BANNER_DISMISS_KEY) || 0);
      return Number.isFinite(ts) && ts > 0 && Date.now() - ts < BANNER_COOLDOWN_MS;
    } catch {
      return false;
    }
  });
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (isInstalled) setDismissed(true);
  }, [isInstalled]);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) return null;

  const dismissBanner = () => {
    setDismissed(true);
    try {
      localStorage.setItem(BANNER_DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) setDismissed(true);
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <div className="fixed bottom-[72px] lg:bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:w-[360px] z-[60] rounded-2xl bg-[#241E1A] text-white border border-amber-300/25 shadow-2xl px-3.5 py-3 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#C2522C] flex items-center justify-center shrink-0">
          <Smartphone className="w-4 h-4 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold leading-tight">Instalar Alcalá en tu dispositivo</div>
          <div className="text-[11px] text-white/75 leading-snug mt-0.5">
            {isInstallable
              ? 'Acceso directo y pantalla completa en 1 toque.'
              : 'Añádela a tu pantalla de inicio desde Safari.'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="px-3 py-1.5 rounded-xl bg-[#3F5A36] hover:bg-[#4C6E41] text-white text-xs font-bold shrink-0 transition"
        >
          Instalar
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          className="p-1 rounded-lg hover:bg-white/10 text-white/70 shrink-0"
          aria-label="Cerrar aviso de instalación"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <IOSInstallGuideModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-[#9C4221] px-4 py-2 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Sin conexión — usando datos guardados</span>
    </div>
  );
};
