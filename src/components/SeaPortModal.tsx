import React, { useCallback, useEffect, useState } from 'react';
import {
  Anchor,
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  Crown,
  Fish,
  Lock,
  Navigation,
  Play,
  Shield,
  Skull,
  Sparkles,
  Trophy,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { getSeaVesselDef } from '../shared/constants.ts';
import {
  ABYSS_RARITY_META,
  ABYSS_SPECIES,
  SUBMARINE_DAILY_CAP,
  type SubmarineStateResponse,
} from '../shared/submarine.ts';
import type { BootstrapResponse, SeaPortStateResponse } from '../shared/types.ts';
import { SeaVoyage3D, type SeaVoyageResult } from './SeaVoyage3D.tsx';
import { SubmarineAbyss3D } from './SubmarineAbyss3D.tsx';

interface SeaPortModalProps {
  open: boolean;
  spotTitle?: string;
  shirtColor?: string;
  hatStyle?: string;
  onClose: () => void;
  onLaunchMapVessel: (vesselSlug: string) => void;
  onApplyState?: (state: BootstrapResponse) => void;
  onNotify?: (text: string) => void;
  onModeChange?: (mode: 'menu' | 'surf' | 'submarine') => void;
}

type PortTab = 'play' | 'submarine' | 'fleet' | 'ranking';

interface LastVoyageSummary {
  result: SeaVoyageResult;
  rewardGzc: number;
  zeroReason?: 'cap' | 'short' | null;
  dailyCap?: number;
  xpGained: number;
  prestigeGained: number;
  isNewRecord: boolean;
  score: number;
}

function getCategoryLabel(category: string): string {
  if (category === 'surf') return 'Tabla de Surf';
  if (category === 'jetski') return 'Moto de Agua';
  return 'Embarcación';
}

export const SeaPortModal: React.FC<SeaPortModalProps> = ({
  open,
  spotTitle = 'Muelle de Alta Mar & Playa del Sur',
  shirtColor,
  hatStyle,
  onClose,
  onLaunchMapVessel,
  onApplyState,
  onNotify,
  onModeChange,
}) => {
  const [tab, setTab] = useState<PortTab>('submarine');
  const [seaState, setSeaState] = useState<SeaPortStateResponse | null>(null);
  const [subState, setSubState] = useState<SubmarineStateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [playing3D, setPlaying3D] = useState(false);
  const [playingSub, setPlayingSub] = useState(false);
  const [submittingRun, setSubmittingRun] = useState(false);
  const [lastSummary, setLastSummary] = useState<LastVoyageSummary | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  const loadSeaState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, subRes] = await Promise.all([
        authFetch('/api/sea/state'),
        authFetch('/api/submarine/state'),
      ]);
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? 'No se pudo cargar el Puerto de Alta Mar.');
        return;
      }
      const next = data as SeaPortStateResponse;
      setSeaState(next);
      setCooldownLeft(next.cooldownLeftSec ?? 0);
      if (subRes.ok) {
        const subJson = (await subRes.json()) as SubmarineStateResponse;
        setSubState(subJson);
      }
    } catch {
      setError('Error de conexión con el Puerto de Alta Mar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setPlaying3D(false);
      setPlayingSub(false);
      return;
    }
    setLastSummary(null);
    void loadSeaState();
  }, [open, loadSeaState]);

  useEffect(() => {
    if (!onModeChange) return;
    if (!open) {
      onModeChange('menu');
      return;
    }
    onModeChange(playingSub ? 'submarine' : playing3D ? 'surf' : 'menu');
  }, [open, playingSub, playing3D, onModeChange]);

  useEffect(() => {
    if (!open || cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, cooldownLeft]);

  useEffect(() => {
    if (!open || playing3D) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, playing3D, onClose]);

  if (!open) return null;

  if (playingSub) {
    return (
      <SubmarineAbyss3D
        initialEarnedToday={subState?.earnedToday ?? 0}
        initialPractice={subState?.practice ?? false}
        onClose={() => {
          sfx.tap();
          setPlayingSub(false);
          void loadSeaState();
        }}
        onApplyState={onApplyState}
        onNotify={onNotify}
        onStatsUpdate={(earnedToday, remainingCap, practice) => {
          setSubState((prev) =>
            prev
              ? { ...prev, earnedToday, remainingCap, practice }
              : prev,
          );
        }}
      />
    );
  }

  if (playing3D && seaState) {
    return (
      <SeaVoyage3D
        vesselSlug={seaState.activeVesselSlug}
        shirtColor={shirtColor}
        hatStyle={hatStyle}
        onCancel={() => {
          sfx.tap();
          setPlaying3D(false);
        }}
        onFinish={async (result) => {
          setPlaying3D(false);
          setSubmittingRun(true);
          try {
            const res = await authFetch('/api/sea/complete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(result),
            });
            const data = await res.json();
            if (!res.ok) {
              sfx.lose();
              onNotify?.(data?.error ?? 'No se pudo registrar la travesía.');
              void loadSeaState();
              return;
            }
            const nextSea = data.seaState as SeaPortStateResponse;
            setSeaState(nextSea);
            setCooldownLeft(nextSea.cooldownLeftSec ?? 0);
            if (data.state) {
              onApplyState?.(data.state as BootstrapResponse);
            }
            const rewardGzc = Number(data.rewardGzc ?? 0);
            const score = Number(data.score ?? result.score);
            const zeroReason =
              rewardGzc > 0
                ? null
                : (data.zeroReason as 'cap' | 'short' | null | undefined) ??
                  (nextSea.remainingCap <= 0
                    ? 'cap'
                    : result.distanceMeters < 60 && result.rings === 0 && result.fishCaught === 0
                      ? 'short'
                      : 'cap');
            setLastSummary({
              result,
              rewardGzc,
              zeroReason,
              dailyCap: nextSea.dailyCap,
              xpGained: Number(data.xpGained ?? 0),
              prestigeGained: Number(data.prestigeGained ?? 0),
              isNewRecord: Boolean(data.isNewRecord),
              score,
            });
            if (rewardGzc > 0) {
              sfx.win();
              onNotify?.(
                `⚓ ¡Travesía completada! +${rewardGzc.toLocaleString('es-ES')} GZC (${score.toLocaleString('es-ES')} pts)`,
              );
            } else {
              sfx.tap();
              if (zeroReason === 'cap') {
                onNotify?.(
                  `Tope diario de surf alcanzado (${nextSea.dailyCap.toLocaleString('es-ES')} GZC). Se reinicia a las 10:00 h.`,
                );
              } else {
                onNotify?.(
                  'Travesía demasiado corta: recorre al menos 60 m o cruza un aro para ganar GZC.',
                );
              }
            }
          } catch {
            sfx.lose();
            onNotify?.('No se pudo guardar la travesía en el servidor.');
          } finally {
            setSubmittingRun(false);
          }
        }}
      />
    );
  }

  const activeVessel = getSeaVesselDef(seaState?.activeVesselSlug);
  const ownedSet = new Set((seaState?.ownedVessels ?? []).map((v) => v.modelSlug));
  const dailyCapPct = seaState
    ? Math.min(100, Math.round((seaState.earnedToday / Math.max(1, seaState.dailyCap)) * 100))
    : 0;

  const handleBuyVessel = async (slug: string) => {
    setBusySlug(slug);
    try {
      const res = await authFetch('/api/sea/buy', {
        method: 'POST',
        body: JSON.stringify({ modelSlug: slug }),
      });
      const data = await res.json();
      if (!res.ok) {
        sfx.lose();
        onNotify?.(data?.error ?? 'No se pudo adquirir la embarcación.');
        return;
      }
      sfx.buy();
      setSeaState(data.seaState as SeaPortStateResponse);
      if (data.state) {
        onApplyState?.(data.state as BootstrapResponse);
      }
      onNotify?.(`⚓ ¡Adquirido y equipado: ${data.vessel?.name ?? slug}!`);
    } catch {
      onNotify?.('Error de red al comprar la embarcación.');
    } finally {
      setBusySlug(null);
    }
  };

  const handleSelectVessel = async (slug: string) => {
    setBusySlug(slug);
    try {
      const res = await authFetch('/api/sea/select', {
        method: 'POST',
        body: JSON.stringify({ modelSlug: slug }),
      });
      const data = await res.json();
      if (!res.ok) {
        sfx.lose();
        onNotify?.(data?.error ?? 'No se pudo seleccionar la embarcación.');
        return;
      }
      sfx.tap();
      setSeaState(data.seaState as SeaPortStateResponse);
    } catch {
      onNotify?.('Error de red al cambiar de embarcación.');
    } finally {
      setBusySlug(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-3xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#F8FAFC] border border-sky-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0C4A6E] via-[#0369A1] to-[#0284C7] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Anchor className="w-6 h-6 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                Costa de Alcalá · Regata y Surf 3D
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold truncate">{spotTitle}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {seaState && (
              <div className="hidden xs:flex items-center gap-1.5 rounded-xl bg-slate-950/40 border border-white/20 px-3 py-1.5 text-xs font-mono-num font-bold">
                <Coins className="w-3.5 h-3.5 text-amber-300" />
                <span>{seaState.balance.toLocaleString('es-ES')} GZC</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                onClose();
              }}
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
              aria-label="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs — 4-column responsive grid so all tabs including Ranking are always visible */}
        <div className="bg-white border-b border-slate-200 px-2.5 sm:px-4 py-2 grid grid-cols-4 gap-1.5 shrink-0">
          {(
            [
              { id: 'submarine', shortLabel: 'Submarino', label: 'Submarino', icon: Skull },
              { id: 'play', shortLabel: 'Surf', label: 'Surf / Travesía', icon: Waves },
              { id: 'fleet', shortLabel: 'Flota', label: 'Barcos y Tablas', icon: Compass },
              { id: 'ranking', shortLabel: 'Ranking', label: 'Ranking Náutico', icon: Trophy },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  sfx.tap();
                  setTab(item.id);
                }}
                className={`min-w-0 px-1 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition cursor-pointer ${
                  active
                    ? item.id === 'submarine'
                      ? 'bg-slate-900 text-cyan-200 shadow-sm'
                      : 'bg-[#0369A1] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {loading && !seaState ? (
            <div className="py-12 text-center text-sm text-slate-600">
              Preparando muelle y mareas del Atlántico…
            </div>
          ) : error && !seaState ? (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-center space-y-2">
              <p className="text-sm font-semibold text-rose-800">{error}</p>
              <button
                type="button"
                onClick={() => void loadSeaState()}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
              >
                Reintentar
              </button>
            </div>
          ) : seaState ? (
            <>
              {tab === 'play' && (
                <div className="space-y-4">
                  {/* Gameplay Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={submittingRun || cooldownLeft > 0}
                      onClick={() => {
                        sfx.tap();
                        setPlaying3D(true);
                      }}
                      className="rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#0369A1] hover:brightness-110 disabled:opacity-60 text-white p-4 text-left shadow-lg border border-sky-300/40 transition active:scale-[0.99] space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-display text-base font-bold">
                          <Play className="w-5 h-5 fill-white" />
                          {submittingRun
                            ? 'Guardando travesía…'
                            : cooldownLeft > 0
                              ? `Espera ${cooldownLeft}s…`
                              : '¡Zarpar en Regata 3D!'}
                        </span>
                        <Sparkles className="w-4 h-4 text-amber-300" />
                      </div>
                      <p className="text-xs text-sky-100 leading-snug">
                        <strong>Gana GZC</strong> en circuito oceánico 3D de 45s: cruza aros dorados, captura cardúmenes, salta rampas y esquiva arrecifes y tiburones.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        sfx.tap();
                        onLaunchMapVessel(seaState.activeVesselSlug);
                        onClose();
                      }}
                      className="rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#115E59] hover:brightness-110 text-white p-4 text-left shadow-lg border border-teal-300/40 transition active:scale-[0.99] space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-display text-base font-bold">
                          <Navigation className="w-5 h-5" />
                          Navegar en el mapa 3D
                        </span>
                        <Waves className="w-4 h-4 text-teal-200" />
                      </div>
                      <p className="text-xs text-teal-100 leading-snug">
                        <strong>Paseo libre · sin GZC:</strong> sal al océano abierto de Alcalá frente a tus vecinos, surfea olas y salta crestas con Espacio.
                      </p>
                    </button>
                  </div>

                  {/* Last voyage summary card */}
                  {lastSummary && (
                    <div
                      className={`rounded-2xl p-4 space-y-3 shadow-sm border ${
                        lastSummary.rewardGzc > 0
                          ? 'bg-gradient-to-br from-emerald-50 to-sky-50 border-emerald-300'
                          : 'bg-gradient-to-br from-amber-50 to-orange-50 border-amber-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2
                            className={`w-5 h-5 ${
                              lastSummary.rewardGzc > 0 ? 'text-emerald-600' : 'text-amber-600'
                            }`}
                          />
                          <span className="font-display font-bold text-slate-900">
                            Resultado de la Travesía
                          </span>
                        </div>
                        {lastSummary.isNewRecord && (
                          <span className="px-2.5 py-0.5 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-black flex items-center gap-1">
                            <Crown className="w-3.5 h-3.5" />
                            ¡NUEVO RÉCORD!
                          </span>
                        )}
                      </div>

                      {lastSummary.rewardGzc <= 0 && (
                        <div className="rounded-xl bg-amber-100/80 border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-950">
                          {lastSummary.zeroReason === 'cap'
                            ? `Tope diario alcanzado (${(lastSummary.dailyCap ?? seaState.dailyCap).toLocaleString('es-ES')} GZC). Se reinicia a las 10:00 h.`
                            : 'Travesía demasiado corta: recorre al menos 60 m o cruza un aro para ganar GZC.'}
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div
                          className={`rounded-xl bg-white p-2.5 border ${
                            lastSummary.rewardGzc > 0 ? 'border-emerald-200' : 'border-amber-200'
                          }`}
                        >
                          <div className="text-slate-500">Ganancia</div>
                          <div
                            className={`font-mono-num text-base font-black ${
                              lastSummary.rewardGzc > 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            +{lastSummary.rewardGzc.toLocaleString('es-ES')} GZC
                          </div>
                        </div>
                        <div className="rounded-xl bg-white p-2.5 border border-slate-200">
                          <div className="text-slate-500">Puntuación</div>
                          <div className="font-mono-num text-base font-black text-slate-900">
                            {lastSummary.score.toLocaleString('es-ES')}
                          </div>
                        </div>
                        <div className="rounded-xl bg-white p-2.5 border border-slate-200">
                          <div className="text-slate-500">Distancia / Aros</div>
                          <div className="font-mono-num font-bold text-slate-800">
                            {lastSummary.result.distanceMeters} m · {lastSummary.result.rings} aros
                          </div>
                        </div>
                        <div className="rounded-xl bg-white p-2.5 border border-slate-200">
                          <div className="text-slate-500">Peces / Piruetas</div>
                          <div className="font-mono-num font-bold text-slate-800">
                            {lastSummary.result.fishCaught} peces · {lastSummary.result.tricks} saltos
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Active Vessel Card */}
                  <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 text-[10px] font-black uppercase">
                            {getCategoryLabel(activeVessel.category)} · Tier {activeVessel.tier}
                          </span>
                          {activeVessel.sharkImmune && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center gap-1">
                              <Shield className="w-3 h-3" />
                              Anti-Tiburón
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-lg font-bold text-slate-900 mt-1">
                          {activeVessel.name}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">{activeVessel.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tap();
                          setTab('fleet');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0"
                      >
                        Cambiar embarcación
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-slate-500">Velocidad</div>
                        <div className="font-mono-num font-bold text-slate-900">{activeVessel.speed} u/s</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-slate-500">Multiplicador</div>
                        <div className="font-mono-num font-bold text-sky-700">
                          x{activeVessel.multiplier.toFixed(2)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-slate-500">Premio por regata</div>
                        <div className="font-mono-num font-bold text-emerald-700">
                          Sin tope
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-slate-500">Tope diario</div>
                        <div className="font-mono-num font-bold text-amber-700">
                          {activeVessel.dailyCap.toLocaleString('es-ES')} GZC
                        </div>
                      </div>
                    </div>

                    {/* Daily Cap Bar */}
                    <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-sky-900">
                          Límite diario de Surf y Regata 3D ({activeVessel.name})
                        </span>
                        <span className="font-mono-num text-sky-800">
                          {seaState.earnedToday.toLocaleString('es-ES')} /{' '}
                          {seaState.dailyCap.toLocaleString('es-ES')} GZC
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-white border border-sky-200 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            seaState.remainingCap <= 0 ? 'bg-amber-500' : 'bg-sky-600'
                          }`}
                          style={{ width: `${dailyCapPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600">
                        <span>
                          {seaState.remainingCap > 0
                            ? `Disponible hoy: +${seaState.remainingCap.toLocaleString('es-ES')} GZC`
                            : 'Tope diario alcanzado (reinicio a las 10:00 h)'}
                        </span>
                        <span>Récord: {seaState.bestScore.toLocaleString('es-ES')} pts</span>
                      </div>
                    </div>
                  </div>

                  {/* Shark & Tip Notice */}
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2.5">
                    <Fish className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Tiburón global sincronizado:</strong> el tiburón del mar persigue a todos los bañistas y surfistas en tabla por igual en tiempo real. A partir de la <strong>Moto de Agua Turbo</strong> tu casco es inmune a sus mordiscos en el mapa.
                    </span>
                  </div>
                </div>
              )}

              {tab === 'fleet' && (
                <div className="space-y-3">
                  <div className="text-xs text-slate-600">
                    El Muelle de Alta Mar y la Playa del Sur forman el mismo club náutico: tu tabla o barco equipado marca la velocidad, el multiplicador y el límite diario de Surf y Regata 3D (sin tope por partida). El Submarino Abisal funciona aparte con su propio cupo diario.
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {seaState.vessels.map((v) => {
                      const isOwned = ownedSet.has(v.slug);
                      const isEquipped = seaState.activeVesselSlug === v.slug;
                      const canAfford = seaState.balance >= v.price;
                      const isBusy = busySlug === v.slug;

                      return (
                        <div
                          key={v.slug}
                          className={`rounded-2xl border p-4 bg-white transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isEquipped ? 'border-sky-500 ring-2 ring-sky-500/20' : 'border-slate-200'
                          }`}
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                                style={{ backgroundColor: v.hullColor }}
                              />
                              <h4 className="font-display font-bold text-slate-900">{v.name}</h4>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                                {getCategoryLabel(v.category)}
                              </span>
                              {v.sharkImmune && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center gap-1">
                                  <Shield className="w-3 h-3" />
                                  Anti-tiburón
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600">{v.description}</p>
                            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-num font-bold text-slate-700 pt-0.5">
                              <span className="flex items-center gap-1">
                                <Zap className="w-3.5 h-3.5 text-amber-600" />
                                {v.speed} u/s
                              </span>
                              <span className="text-sky-700">x{v.multiplier.toFixed(2)} GZC</span>
                              <span className="text-emerald-700">Sin tope/regata</span>
                              <span className="text-amber-700">
                                Tope {v.dailyCap.toLocaleString('es-ES')}/día
                              </span>
                            </div>
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                            <div className="font-mono-num text-sm font-black text-slate-900">
                              {v.price === 0 ? 'Gratis' : `${v.price.toLocaleString('es-ES')} GZC`}
                            </div>
                            {isEquipped ? (
                              <span className="px-3.5 py-2 rounded-xl bg-sky-100 text-sky-800 text-xs font-bold flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                Equipada
                              </span>
                            ) : isOwned ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleSelectVessel(v.slug)}
                                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold transition"
                              >
                                {isBusy ? 'Cambiando…' : 'Equipar'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!canAfford || isBusy}
                                onClick={() => void handleBuyVessel(v.slug)}
                                className="px-4 py-2 rounded-xl bg-[#0369A1] hover:bg-[#0C4A6E] disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold flex items-center gap-1.5 transition"
                              >
                                {!canAfford && <Lock className="w-3.5 h-3.5" />}
                                <span>{isBusy ? 'Comprando…' : 'Comprar'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {tab === 'ranking' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-2xl bg-white border border-slate-200 p-3">
                      <div className="text-[11px] text-slate-500">Tu Récord</div>
                      <div className="font-mono-num text-base font-black text-slate-900">
                        {seaState.bestScore.toLocaleString('es-ES')} pts
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white border border-slate-200 p-3">
                      <div className="text-[11px] text-slate-500">Mejor Distancia</div>
                      <div className="font-mono-num text-base font-black text-sky-700">
                        {seaState.bestDistanceMeters.toLocaleString('es-ES')} m
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white border border-slate-200 p-3">
                      <div className="text-[11px] text-slate-500">Travesías</div>
                      <div className="font-mono-num text-base font-black text-emerald-700">
                        {seaState.totalVoyages}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-amber-500" />
                        Top Regatistas de Alcalá
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-slate-500 font-normal">
                        <Clock className="w-3.5 h-3.5" />
                        Histórico
                      </span>
                    </div>

                    {seaState.leaderboard.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Aún no hay marcas registradas. ¡Sé el primero en cruzar los aros del Atlántico!
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {seaState.leaderboard.map((entry) => {
                          const vesselDef = getSeaVesselDef(entry.vesselSlug);
                          return (
                            <div
                              key={entry.userId}
                              className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                                entry.isCurrentUser ? 'bg-sky-50/80 font-bold' : ''
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono-num text-[11px] font-black shrink-0 ${
                                    entry.rank === 1
                                      ? 'bg-amber-400 text-slate-950'
                                      : entry.rank === 2
                                        ? 'bg-slate-300 text-slate-900'
                                        : entry.rank === 3
                                          ? 'bg-amber-700 text-white'
                                          : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {entry.rank}
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-slate-900">
                                    {entry.nickname}
                                    {entry.isCurrentUser && ' (Tú)'}
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate">
                                    {vesselDef.name} · {entry.bestDistanceMeters} m · {entry.totalVoyages} salidas
                                  </div>
                                </div>
                              </div>
                              <div className="font-mono-num font-black text-sky-800 shrink-0">
                                {entry.bestScore.toLocaleString('es-ES')} pts
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
              {tab === 'submarine' && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-gradient-to-br from-slate-950 via-[#071520] to-[#1a0b12] border border-cyan-900/70 p-4 sm:p-5 text-white shadow-xl space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 max-w-md">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-rose-950/90 border border-rose-500/50 text-rose-200 text-[10px] font-black uppercase tracking-wide">
                          <Skull className="w-3.5 h-3.5" />
                          Fosa Abisal · 80 m a 1.450 m
                        </span>
                        <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                          Submarino Abisal y Caza con Arpón
                        </h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          Desciende poco a poco hacia la oscuridad absoluta con el arpón neumático. Caza desde el{' '}
                          <span className="text-cyan-300 font-semibold">Pez Linterna</span> hasta el colosal{' '}
                          <span className="text-rose-300 font-semibold">Pulpo Kraken</span>. Cuidado: un 5% de los
                          encuentros esconde sustos en el cristal.
                        </p>
                      </div>

                      <div className="rounded-xl bg-black/55 border border-amber-600/50 px-3.5 py-2.5 min-w-[175px]">
                        <div className="flex items-center justify-between text-[10px] font-bold text-amber-300">
                          <span>{subState?.practice ? 'MODO PRÁCTICA' : 'TOPE DIARIO'}</span>
                          <span>
                            {(subState?.earnedToday ?? 0).toLocaleString('es-ES')} /{' '}
                            {SUBMARINE_DAILY_CAP.toLocaleString('es-ES')} GZC
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full transition-all ${subState?.practice ? 'bg-slate-500' : 'bg-amber-400'}`}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(((subState?.earnedToday ?? 0) / SUBMARINE_DAILY_CAP) * 100),
                              )}%`,
                            }}
                          />
                        </div>
                        <div className="mt-1 text-[10px] text-slate-400">
                          Reinicio diario a las 10:00 (España)
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        sfx.sonarPing();
                        setPlayingSub(true);
                      }}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-700 to-rose-700 hover:from-cyan-600 hover:to-rose-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>
                        {subState?.practice
                          ? 'Sumergirse en Modo Práctica (0 GZC)'
                          : 'Sumergirse en Submarino 3D'}
                      </span>
                    </button>
                  </div>

                  {/* Abyssal Species Codex */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wide text-slate-600">
                      Fauna de las Profundidades ({ABYSS_SPECIES.length} especies)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {ABYSS_SPECIES.map((sp) => {
                        const meta = ABYSS_RARITY_META[sp.rarity];
                        return (
                          <div
                            key={sp.slug}
                            className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-white flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold truncate">{sp.name}</span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase border ${meta.bgClass} ${meta.borderClass} ${meta.textClass}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 leading-snug">{sp.lore}</p>
                            <div className="mt-auto pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono-num">
                              <span className="text-cyan-300">
                                -{sp.minDepth}m / -{sp.maxDepth}m · {sp.hp} arp.
                              </span>
                              <span className="text-amber-300 font-black">
                                {sp.valueGzc.toLocaleString('es-ES')} GZC
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
