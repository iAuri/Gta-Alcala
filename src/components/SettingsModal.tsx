import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Monitor,
  Music,
  Settings,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  isMusicEnabled,
  isSoundEnabled,
  setMusicEnabled,
  setSoundEnabled,
  sfx,
  subscribeAudioSettings,
} from '../lib/audio.ts';
import {
  getGraphicsQualityMode,
  setGraphicsQualityMode,
  subscribeGraphicsSettings,
  type GraphicsQualityMode,
} from '../lib/graphics.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { IOSInstallGuideModal } from './PWAInstallButton.tsx';
import { LATEST_PATCH_VERSION } from './PatchNotesModal.tsx';

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenPatchNotes?: () => void;
}

export const SettingsModal: React.FC<Props> = ({ open, onClose, onOpenPatchNotes }) => {
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [musicOn, setMusicOn] = useState(() => isMusicEnabled());
  const [graphicsMode, setGraphicsMode] = useState<GraphicsQualityMode>(() => getGraphicsQualityMode());
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [installing, setInstalling] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSoundOn(isSoundEnabled());
    setMusicOn(isMusicEnabled());
    setGraphicsMode(getGraphicsQualityMode());
    const unsubAudio = subscribeAudioSettings(() => {
      setSoundOn(isSoundEnabled());
      setMusicOn(isMusicEnabled());
    });
    const unsubGfx = subscribeGraphicsSettings(() => {
      setGraphicsMode(getGraphicsQualityMode());
    });
    return () => {
      unsubAudio();
      unsubGfx();
    };
  }, [open]);

  if (!open) return null;

  const handleToggleMusic = () => {
    const next = !musicOn;
    setMusicEnabled(next);
    setMusicOn(next);
    if (isSoundEnabled()) sfx.tap();
  };

  const handleToggleSoundAll = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) sfx.tap();
  };

  const handleInstall = async () => {
    sfx.tap();
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[80] flex items-center justify-center bg-black/68 p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-md rounded-2xl bg-[#FBF8F3] border border-[#E7E0D3] shadow-2xl overflow-hidden text-[#241E1A]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-white border-b border-[#E7E0D3] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F7F3EB] border border-[#E7E0D3] flex items-center justify-center text-[#5C4F42]">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold leading-tight text-[#241E1A]">
                  Ajustes
                </h2>
                <p className="text-xs text-[#6B5B45]">Audio, nitidez gráfica e instalación</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                onClose();
              }}
              className="p-2 rounded-xl hover:bg-[#F7F3EB] text-[#6B5B45] transition"
              aria-label="Cerrar ajustes"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            {/* Audio Controls */}
            <div className="rounded-2xl bg-white border border-[#E7E0D3] divide-y divide-[#F0EAE0] overflow-hidden">
              {/* Quitar música */}
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      musicOn && soundOn
                        ? 'bg-[#EDF3EB] text-[#3F5A36]'
                        : 'bg-[#F7F3EB] text-[#7A6B58]'
                    }`}
                  >
                    <Music className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#241E1A]">Música</div>
                    <div className="text-xs text-[#6B5B45] leading-snug">
                      {musicOn
                        ? soundOn
                          ? 'Suena la música de Alcalá y El Bosque Perdido'
                          : 'Activada (silenciada por el silencio total)'
                        : 'Música quitada; mantiene efectos de sonido'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={musicOn}
                  onClick={handleToggleMusic}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                    musicOn ? 'bg-[#3F5A36]' : 'bg-[#D5CCBE]'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      musicOn ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Silenciar todo */}
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      !soundOn ? 'bg-rose-50 text-rose-700' : 'bg-[#EDF3EB] text-[#3F5A36]'
                    }`}
                  >
                    {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#241E1A]">Silenciar todo</div>
                    <div className="text-xs text-[#6B5B45] leading-snug">
                      {soundOn
                        ? 'El sonido del juego está activado'
                        : 'Todo el juego silenciado (música, ambiente y efectos)'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!soundOn}
                  onClick={handleToggleSoundAll}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                    !soundOn ? 'bg-[#C2522C]' : 'bg-[#D5CCBE]'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      !soundOn ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Graphics & Sharpness Mode */}
            <div className="rounded-2xl bg-white border border-[#E7E0D3] p-4 space-y-2.5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] border border-[#C7DAFF] flex items-center justify-center text-[#1E4E79] shrink-0">
                  <Monitor className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-[#241E1A]">Nitidez y rendimiento 3D</div>
                  <p className="text-xs text-[#6B5B45] leading-snug mt-0.5">
                    Ajusta la resolución interna al instante sin perder detalle visual.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Automático', sub: 'Nitidez + FPS' },
                    { id: 'sharp', label: 'Ultra Nítido', sub: 'Máxima resol.' },
                    { id: 'performance', label: 'Fluido 60 FPS', sub: 'Ahorro GPU' },
                  ] as const
                ).map((opt) => {
                  const active = graphicsMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        sfx.tap();
                        setGraphicsQualityMode(opt.id);
                        setGraphicsMode(opt.id);
                      }}
                      className={`px-2 py-2 rounded-xl border text-center transition ${
                        active
                          ? 'bg-[#1E4E79] border-[#1E4E79] text-white shadow-xs'
                          : 'bg-[#FBF8F3] border-[#E7E0D3] text-[#241E1A] hover:bg-[#F3ECE0]'
                      }`}
                    >
                      <div className="text-[11px] font-bold leading-tight">{opt.label}</div>
                      <div className={`text-[10px] mt-0.5 ${active ? 'text-sky-100' : 'text-[#7A6B58]'}`}>
                        {opt.sub}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* App Installation */}
            <div className="rounded-2xl bg-white border border-[#E7E0D3] p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#FDF6E7] border border-[#E7D4A3] flex items-center justify-center text-[#9A6B0C] shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-[#241E1A]">Instalar en tu dispositivo</div>
                  <p className="text-xs text-[#6B5B45] leading-snug mt-0.5">
                    Instala el juego como aplicación en móvil, tablet o PC para abrirlo directo a pantalla completa.
                  </p>
                </div>
              </div>

              {isInstalled ? (
                <div className="px-3 py-2.5 rounded-xl bg-[#EDF3EB] border border-[#C6DEC0] text-xs font-bold text-[#2B4323] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#3F5A36] shrink-0" />
                  <span>Aplicación instalada en este dispositivo</span>
                </div>
              ) : isInstallable ? (
                <button
                  type="button"
                  disabled={installing}
                  onClick={() => void handleInstall()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#3F5A36] hover:bg-[#32492B] disabled:opacity-60 text-white text-sm font-bold transition flex items-center justify-center gap-2 shadow-xs"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{installing ? 'Abriendo instalador…' : 'Instalar aplicación ahora'}</span>
                </button>
              ) : isIOS ? (
                <button
                  type="button"
                  onClick={() => void handleInstall()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#C2522C] hover:bg-[#A64220] text-white text-sm font-bold transition flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Cómo instalar en iPhone / iPad</span>
                </button>
              ) : (
                <div className="px-3 py-2.5 rounded-xl bg-[#F7F3EB] border border-[#E7E0D3] text-xs text-[#5C4F42] leading-relaxed">
                  Si tu navegador no muestra la instalación directa aquí, pulsa el icono de{' '}
                  <strong>Instalar</strong> en la barra de direcciones (PC) o el menú{' '}
                  <strong>⋮ → Añadir a pantalla de inicio / Instalar aplicación</strong> en tu móvil.
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2 pt-1 text-xs text-[#7A6B58]">
              <span className="font-mono-num truncate">{LATEST_PATCH_VERSION}</span>
              {onOpenPatchNotes && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    onClose();
                    onOpenPatchNotes();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#FDF6E7] border border-[#E7D4A3] text-[#7A4E08] font-semibold hover:bg-[#F8ECCB] transition flex items-center gap-1.5 shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Novedades</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <IOSInstallGuideModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
    </>
  );
};
