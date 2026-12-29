import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  Compass,
  Play,
  ShieldAlert,
  Trophy,
  X,
} from 'lucide-react';
import {
  PINE_TEMPLE_DAILY_CAP,
  type PineTempleStateResponse,
} from '../shared/pineTemple.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import type { BootstrapResponse } from '../shared/types.ts';
import {
  PineTempleGame3D,
  type PineTempleRunSummary,
} from './PineTempleGame3D.tsx';

interface PineTempleModalProps {
  open: boolean;
  shirtColor?: string;
  hatStyle?: string;
  onClose: () => void;
  onStateSync?: (state: BootstrapResponse) => void;
  onNotify?: (text: string) => void;
}

export const PineTempleModal: React.FC<PineTempleModalProps> = ({
  open,
  shirtColor,
  hatStyle,
  onClose,
  onStateSync,
  onNotify,
}) => {
  const [templeState, setTempleState] = useState<PineTempleStateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing3D, setPlaying3D] = useState(false);
  const [startReady, setStartReady] = useState(false);
  const [lastSummary, setLastSummary] = useState<PineTempleRunSummary | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/pine-temple/state');
      if (!res.ok) return;
      const data = (await res.json()) as PineTempleStateResponse;
      setTempleState(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setPlaying3D(false);
      setStartReady(false);
      return;
    }
    setPlaying3D(false);
    setStartReady(false);
    const guardTimer = window.setTimeout(() => setStartReady(true), 420);
    void loadState();
    return () => window.clearTimeout(guardTimer);
  }, [open, loadState]);

  if (!open) return null;

  if (playing3D) {
    return (
      <PineTempleGame3D
        shirtColor={shirtColor}
        hatStyle={hatStyle}
        initialEarnedToday={templeState?.earnedToday ?? 0}
        bestDistanceM={templeState?.bestDistanceM ?? 0}
        onRunComplete={(summary) => {
          setLastSummary(summary);
          if (!summary.practice && summary.rewardGzc > 0) {
            onNotify?.(
              `Sendero del Pinar: ${summary.distanceM} m · +${summary.rewardGzc.toLocaleString('es-ES')} GZC`,
            );
          }
          void loadState();
        }}
        onStateSync={onStateSync}
        onExit={() => {
          setPlaying3D(false);
          void loadState();
        }}
      />
    );
  }

  const earnedToday = templeState?.earnedToday ?? 0;
  const remainingCap = Math.max(0, PINE_TEMPLE_DAILY_CAP - earnedToday);
  const capPct = Math.min(100, Math.round((earnedToday / PINE_TEMPLE_DAILY_CAP) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-[#f6f1e6] border border-amber-300/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#2c3a22] via-[#3d2b18] to-[#5a3b1c] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Compass className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-black leading-tight">
                El Sendero del Ídolo · Gran Pinar del Sur
              </h2>
              <p className="text-xs text-amber-100/90">
                Ruinas de piedra seca, puentes colgantes y fuga de la roca gigante · Tope{' '}
                {PINE_TEMPLE_DAILY_CAP.toLocaleString('es-ES')} GZC/día
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition"
            aria-label="Cerrar templo del pinar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Daily Progress Card */}
          <div className="rounded-2xl bg-white border border-amber-200 p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-stone-800">Ganado hoy en el Sendero del Pinar</span>
              <span className="font-mono-num text-amber-800">
                {loading && !templeState
                  ? 'Cargando…'
                  : `${earnedToday.toLocaleString('es-ES')} / ${PINE_TEMPLE_DAILY_CAP.toLocaleString('es-ES')} GZC`}
              </span>
            </div>
            <div className="h-3 rounded-full bg-stone-100 border border-stone-200 overflow-hidden">
              <div
                className={`h-full transition-all ${remainingCap <= 0 ? 'bg-emerald-500' : 'bg-amber-600'}`}
                style={{ width: `${capPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
              <span>
                {remainingCap > 0
                  ? `Disponible hoy: +${remainingCap.toLocaleString('es-ES')} GZC`
                  : `Límite diario de ${PINE_TEMPLE_DAILY_CAP.toLocaleString('es-ES')} GZC completado (reinicia a las 10:00 h)`}
              </span>
              <span>
                Tu récord:{' '}
                <strong className="font-mono-num text-stone-900">
                  {(templeState?.bestDistanceM ?? 0).toLocaleString('es-ES')} m
                </strong>{' '}
                · Carreras hoy: <strong>{templeState?.runsToday ?? 0}</strong>
              </span>
            </div>
          </div>

          {/* Primary Launch Action */}
          <button
            type="button"
            disabled={!startReady}
            onClick={() => {
              if (!startReady) return;
              sfx.tap();
              setPlaying3D(true);
            }}
            className={`w-full rounded-2xl bg-gradient-to-r from-[#8c4a12] to-[#c26318] text-white p-4 shadow-lg border border-amber-300/45 flex items-center justify-between gap-3 transition ${
              startReady ? 'hover:brightness-110 active:scale-[0.99]' : 'opacity-80 cursor-wait'
            }`}
          >
            <div className="text-left space-y-1">
              <div className="inline-flex items-center gap-2 font-display text-lg font-black">
                <Play className="w-5 h-5 fill-white" />
                {remainingCap > 0 ? '¡Robar el Ídolo y Correr en 3D!' : 'Correr en Modo Práctica 3D'}
              </div>
              <p className="text-xs text-amber-100 leading-snug">
                Esquiva pinchos retráctiles, gira 90° en esquinas de piedra seca, salta puentes rotos y escapa de la bola gigante.
              </p>
            </div>
            <Trophy className="w-8 h-8 text-amber-200 shrink-0" />
          </button>

          {lastSummary && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-stone-900">
                Última carrera: {lastSummary.distanceM.toLocaleString('es-ES')} m ·{' '}
                +{lastSummary.rewardGzc.toLocaleString('es-ES')} GZC ({lastSummary.medalName})
              </span>
              <span className="font-mono-num text-amber-900 font-bold">
                {lastSummary.relics} reliquias · Combo x{lastSummary.maxCombo}
              </span>
            </div>
          )}

          {/* Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-2xl bg-white border border-stone-200 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-rose-700">
                <ShieldAlert className="w-4 h-4" />
                Pinchos y Péndulos
              </div>
              <p className="text-stone-600 leading-snug">
                Los pinchos salen del suelo al acercarte; salta con W/Espacio o cámbiate de carril, y deslízate con S bajo troncos con pinchos.
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-stone-200 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-800">
                <Camera className="w-4 h-4" />
                4 Cámaras de Película
              </div>
              <p className="text-stone-600 leading-snug">
                Cambia entre persecución clásica, fuga frontal con la bola persiguiéndote detrás, ángulo lateral en el puente y vista panorámica.
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-stone-200 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                <Compass className="w-4 h-4" />
                Giros reales de 90°
              </div>
              <p className="text-stone-600 leading-snug">
                En los cruces con antorchas y flechas de bronce, pulsa A/D o desliza a tiempo para doblar la esquina antes del muro.
              </p>
            </div>
          </div>

          {/* Global Leaderboard */}
          {templeState && templeState.leaderboard.length > 0 && (
            <div className="rounded-2xl bg-white border border-stone-200 p-3.5 space-y-2">
              <div className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-600" />
                Mejores Exploradores del Gran Pinar
              </div>
              <div className="divide-y divide-stone-100">
                {templeState.leaderboard.slice(0, 5).map((row) => (
                  <div
                    key={row.userId}
                    className="py-1.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-semibold text-stone-800 truncate">
                      {row.rank}. {row.name}
                    </span>
                    <span className="font-mono-num text-stone-600 shrink-0">
                      {row.bestDistanceM.toLocaleString('es-ES')} m · {row.medalName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
