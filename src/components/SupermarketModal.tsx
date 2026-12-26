import React, { useCallback, useEffect, useState } from 'react';
import {
  Play,
  ScanBarcode,
  ShieldAlert,
  ShoppingBasket,
  Timer,
  X,
} from 'lucide-react';
import {
  SUPERMARKET_DAILY_CAP,
  SUPERMARKET_PRODUCTS,
  type SupermarketStateResponse,
} from '../shared/supermarket.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import type { BootstrapResponse } from '../shared/types.ts';
import {
  SupermarketGame3D,
  type SupermarketShiftSummary,
} from './SupermarketGame3D.tsx';

interface SupermarketModalProps {
  open: boolean;
  onClose: () => void;
  onStateSync?: (state: BootstrapResponse) => void;
}

export const SupermarketModal: React.FC<SupermarketModalProps> = ({
  open,
  onClose,
  onStateSync,
}) => {
  const [marketState, setMarketState] = useState<SupermarketStateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing3D, setPlaying3D] = useState(false);
  const [startReady, setStartReady] = useState(false);
  const [lastSummary, setLastSummary] = useState<SupermarketShiftSummary | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/supermarket/state');
      if (!res.ok) return;
      const data = (await res.json()) as SupermarketStateResponse;
      setMarketState(data);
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
    const guardTimer = window.setTimeout(() => setStartReady(true), 450);
    void loadState();
    return () => window.clearTimeout(guardTimer);
  }, [open, loadState]);

  if (!open) return null;

  if (playing3D) {
    return (
      <SupermarketGame3D
        initialEarnedToday={marketState?.earnedToday ?? 0}
        onShiftComplete={(summary) => {
          setLastSummary(summary);
          void loadState();
        }}
        onStateSync={onStateSync}
        onCancel={() => {
          setPlaying3D(false);
          void loadState();
        }}
      />
    );
  }

  const earnedToday = marketState?.earnedToday ?? 0;
  const remainingCap = Math.max(0, SUPERMARKET_DAILY_CAP - earnedToday);
  const capPct = Math.min(100, Math.round((earnedToday / SUPERMARKET_DAILY_CAP) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-[#f7f7f2] border border-emerald-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#00754a] to-[#005a39] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <ShoppingBasket className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-black leading-tight">
                Supermercado Mercadona
              </h2>
              <p className="text-xs text-emerald-100">
                El Prado · Arriba del Campo de Fútbol · Tope {SUPERMARKET_DAILY_CAP.toLocaleString('es-ES')} GZC/día
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition"
            aria-label="Cerrar supermercado"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Daily Cap Card shown first so tapping the map building never accidentally hits Play */}
          <div className="rounded-2xl bg-white border border-emerald-200 p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-950">Ganado hoy en el Mercadona</span>
              <span className="font-mono-num text-[#00754a]">
                {loading && !marketState
                  ? 'Cargando…'
                  : `${earnedToday.toLocaleString('es-ES')} / ${SUPERMARKET_DAILY_CAP.toLocaleString('es-ES')} GZC`}
              </span>
            </div>
            <div className="h-3 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
              <div
                className={`h-full transition-all ${remainingCap <= 0 ? 'bg-amber-500' : 'bg-[#00754a]'}`}
                style={{ width: `${capPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span>
                {remainingCap > 0
                  ? `Disponible hoy: +${remainingCap.toLocaleString('es-ES')} GZC`
                  : 'Límite diario de 2.500 GZC alcanzado (reinicia a las 10:00 h)'}
              </span>
              <span>
                Cobrados hoy: <strong>{marketState?.checkoutsToday ?? 0}</strong> · Ladrones cazados:{' '}
                <strong>{marketState?.thievesCaughtToday ?? 0}</strong>
              </span>
            </div>
          </div>

          {/* Primary Start Button (guarded briefly against accidental double-taps from the map) */}
          <button
            type="button"
            disabled={!startReady}
            onClick={() => {
              if (!startReady) return;
              sfx.tap();
              setPlaying3D(true);
            }}
            className={`w-full rounded-2xl bg-gradient-to-r from-[#00754a] to-[#047857] text-white p-4 shadow-lg border border-emerald-300/40 flex items-center justify-between gap-3 transition ${
              startReady ? 'hover:brightness-110 active:scale-[0.99]' : 'opacity-80 cursor-wait'
            }`}
          >
            <div className="text-left space-y-1">
              <div className="inline-flex items-center gap-2 font-display text-lg font-black">
                <Play className="w-5 h-5 fill-white" />
                {remainingCap > 0 ? '¡Abrir Caja 1 en 3D!' : 'Jugar en Modo Práctica 3D'}
              </div>
              <p className="text-xs text-emerald-100 leading-snug">
                Escanea frutas, verduras, lácteos y procesados cada vez más rápido y toca al ladrón enmascarado antes de la puerta.
              </p>
            </div>
            <ScanBarcode className="w-8 h-8 text-amber-300 shrink-0" />
          </button>

          {lastSummary && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-emerald-950">
                Último turno: +{lastSummary.earnedThisShift.toLocaleString('es-ES')} GZC · {lastSummary.checkouts} cobros · {lastSummary.thievesCaught} ladrones cazados
              </span>
              <span className="font-mono-num text-emerald-800 font-bold">
                Racha x{lastSummary.bestStreak} · Ritmo {lastSummary.maxWave}
              </span>
            </div>
          )}

          {/* How to play grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-[#00754a]">
                <ScanBarcode className="w-4 h-4" />
                Escanea y cobra
              </div>
              <p className="text-slate-600 leading-snug">
                Pulsa cada producto de la cinta (o Espacio) para escanearlo y luego confirma el cobro en Caja 1.
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-rose-700">
                <ShieldAlert className="w-4 h-4" />
                Caza ladrones
              </div>
              <p className="text-slate-600 leading-snug">
                Cuando salte la alerta, toca directamente al ladrón enmascarado antes de que cruce la puerta derecha. Algunos van más rápido o se cuelan tras las estanterías.
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-700">
                <Timer className="w-4 h-4" />
                Más ritmo progresivo
              </div>
              <p className="text-slate-600 leading-snug">
                Cada 3 acciones sube la velocidad de los clientes y de la cinta de forma progresiva y justa.
              </p>
            </div>
          </div>

          {/* Aisle Preview Chips */}
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2">
            <div className="text-xs font-bold text-slate-800">Secciones y productos disponibles ({SUPERMARKET_PRODUCTS.length})</div>
            <div className="flex flex-wrap gap-1.5">
              {['Frutería', 'Verdulería', 'Comida Procesada', 'Lácteos y Frío', 'Panadería'].map((label) => (
                <span
                  key={label}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-semibold"
                >
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
