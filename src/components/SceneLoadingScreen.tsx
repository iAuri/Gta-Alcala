import React from 'react';
import { Compass, Crosshair, Waves, X } from 'lucide-react';
import { GAME_ASSETS } from '../lib/assets.ts';

export type SceneLoadingTheme = 'fishing' | 'hunting' | 'temple';

interface SceneLoadingScreenProps {
  theme: SceneLoadingTheme;
  visible: boolean;
  progress: number;
  stageLabel: string;
  onCancel?: () => void;
}

const THEME_CONFIG: Record<
  SceneLoadingTheme,
  {
    title: string;
    subtitle: string;
    bgClass: string;
    scrimClass: string;
    iconWrapClass: string;
    barClass: string;
    barTrackClass: string;
    backdropSrc?: string;
    backdropAlt?: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  fishing: {
    title: 'Lago del Pinar',
    subtitle: 'Entrando al embarcadero',
    bgClass: 'bg-[#041016]',
    scrimClass: 'bg-gradient-to-b from-[#04141b]/82 via-[#051b24]/86 to-[#030e13]/96',
    iconWrapClass: 'border-cyan-300/35 bg-cyan-950/60 text-cyan-200',
    barClass: 'from-cyan-400 via-teal-300 to-emerald-400',
    barTrackClass: 'bg-cyan-950/75 border-cyan-300/20',
    backdropSrc: GAME_ASSETS.fishingLakeDay,
    backdropAlt: 'Lago del Pinar',
    Icon: Waves,
  },
  hunting: {
    title: 'Puesto de Caza · El Pinar',
    subtitle: 'Entrando al claro del bosque',
    bgClass: 'bg-[#08120c]',
    scrimClass: 'bg-gradient-to-b from-[#06110b]/82 via-[#08150e]/86 to-[#040a07]/96',
    iconWrapClass: 'border-amber-300/35 bg-emerald-950/60 text-amber-200',
    barClass: 'from-emerald-400 via-lime-300 to-amber-300',
    barTrackClass: 'bg-emerald-950/75 border-amber-300/20',
    backdropSrc: GAME_ASSETS.huntingForestDay,
    backdropAlt: 'Bosque del Pinar',
    Icon: Crosshair,
  },
  temple: {
    title: 'El Sendero del Ídolo',
    subtitle: 'Entrando a las ruinas del pinar',
    bgClass: 'bg-[#12160f]',
    scrimClass: 'bg-gradient-to-b from-[#1e2618]/92 via-[#231910]/94 to-[#0f0c08]/98',
    iconWrapClass: 'border-amber-300/40 bg-amber-950/55 text-amber-200',
    barClass: 'from-amber-500 via-amber-300 to-yellow-200',
    barTrackClass: 'bg-stone-900/80 border-amber-300/25',
    Icon: Compass,
  },
};

export const SceneLoadingScreen: React.FC<SceneLoadingScreenProps> = ({
  theme,
  visible,
  progress,
  stageLabel,
  onCancel,
}) => {
  const cfg = THEME_CONFIG[theme];
  const Icon = cfg.Icon;
  const clampedPct = Math.max(8, Math.min(100, Math.round(progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center p-6 text-white select-none transition-opacity duration-300 motion-reduce:transition-none ${
        cfg.bgClass
      } ${visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
    >
      {cfg.backdropSrc && (
        <img
          src={cfg.backdropSrc}
          alt={cfg.backdropAlt ?? cfg.title}
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
        />
      )}
      <div className={`pointer-events-none absolute inset-0 ${cfg.scrimClass}`} />

      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          aria-label="Volver al mapa"
          className="absolute top-4 right-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/45 text-white/85 hover:bg-black/65 hover:text-white transition"
        >
          <X className="h-5 w-5" />
        </button>
      )}

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center text-center">
        <div
          className={`mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border shadow-xl ${cfg.iconWrapClass}`}
        >
          <Icon className="h-8 w-8" />
        </div>

        <p className="text-xs font-medium tracking-wide text-white/75">{cfg.subtitle}</p>
        <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
          {cfg.title}
        </h2>

        <div className="mt-7 w-full">
          <div
            className={`h-2 w-full overflow-hidden rounded-full border ${cfg.barTrackClass}`}
            aria-hidden="true"
          >
            <div
              className={`h-full w-full origin-left rounded-full bg-gradient-to-r transition-transform duration-300 ease-out motion-reduce:transition-none ${cfg.barClass}`}
              style={{ transform: `scaleX(${clampedPct / 100})` }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-3 text-xs text-white/80">
            <span className="truncate">{stageLabel}</span>
            <span className="font-mono tabular-nums shrink-0 text-white/90">{clampedPct}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
