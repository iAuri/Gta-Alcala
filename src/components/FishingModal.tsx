import { useCallback, useEffect, useRef, useState } from 'react';
import { Anchor, Coins, RotateCcw, Sparkles, Trophy, Waves, X } from 'lucide-react';
import { FISH_SPECIES_BY_SLUG } from '../shared/constants.ts';
import type { BootstrapResponse, FishSpeciesDef } from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { FishIllustration } from './FishIllustration.tsx';

async function postJson<T>(url: string, payload?: Record<string, unknown>): Promise<T> {
  const res = await authFetch(url, {
    method: 'POST',
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? 'Error de conexión');
  }
  return data as T;
}

type FishingPhase = 'idle' | 'casting' | 'bite' | 'reeling' | 'caught' | 'escaped';

interface RolledCatchResponse {
  token: string;
  species: FishSpeciesDef;
  weightGrams: number;
  valueGzc: number;
}

interface FishingModalProps {
  open: boolean;
  nearPier: boolean;
  onClose: () => void;
  onCatchSuccess: (
    nextState: BootstrapResponse,
    caught: { species: FishSpeciesDef; weightGrams: number; valueGzc: number },
  ) => void;
  onNotify: (msg: string) => void;
}

export function FishingModal({
  open,
  nearPier,
  onClose,
  onCatchSuccess,
  onNotify,
}: FishingModalProps) {
  const [phase, setPhase] = useState<FishingPhase>('idle');
  const [rolled, setRolled] = useState<RolledCatchResponse | null>(null);
  const [missReason, setMissReason] = useState<string>('El pez rompió el sedal.');
  const [submitting, setSubmitting] = useState(false);

  // Interactive 60fps reel mini-game refs + synced render state
  const holdingRef = useRef(false);
  const barPosRef = useRef(20);
  const barVelRef = useRef(0);
  const fishPosRef = useRef(45);
  const fishTargetRef = useRef(55);
  const fishTimerRef = useRef(0);
  const progressRef = useRef(28);
  const rafRef = useRef<number | null>(null);
  const reelTickAccumRef = useRef(0);
  const biteTimerRef = useRef<number | null>(null);
  const biteExpireRef = useRef<number | null>(null);
  const activeTokenRef = useRef<string | null>(null);
  const rolledRef = useRef<RolledCatchResponse | null>(null);

  const [barPosUi, setBarPosUi] = useState(20);
  const [fishPosUi, setFishPosUi] = useState(45);
  const [progressUi, setProgressUi] = useState(28);
  const [insideUi, setInsideUi] = useState(false);

  const clearTimersAndRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (biteTimerRef.current !== null) {
      window.clearTimeout(biteTimerRef.current);
      biteTimerRef.current = null;
    }
    if (biteExpireRef.current !== null) {
      window.clearTimeout(biteExpireRef.current);
      biteExpireRef.current = null;
    }
    holdingRef.current = false;
  }, []);

  useEffect(() => {
    if (!open) {
      clearTimersAndRaf();
      setPhase('idle');
      setRolled(null);
      rolledRef.current = null;
    }
    return () => clearTimersAndRaf();
  }, [open, clearTimersAndRaf]);

  const finishMiss = useCallback(
    async (reason: string) => {
      clearTimersAndRaf();
      const token = activeTokenRef.current;
      activeTokenRef.current = null;
      sfx.fishEscape();
      setMissReason(reason);
      setPhase('escaped');
      if (token) {
        void postJson('/api/fishing/miss', { token }).catch(() => {});
      }
    },
    [clearTimersAndRaf],
  );

  const finishCaught = useCallback(async () => {
    clearTimersAndRaf();
    const token = activeTokenRef.current;
    const currentRolled = rolledRef.current;
    activeTokenRef.current = null;
    if (!token || !currentRolled) return;

    setSubmitting(true);
    try {
      const res = await postJson<{
        caught: { species: FishSpeciesDef; weightGrams: number; valueGzc: number };
        state: BootstrapResponse;
      }>('/api/fishing/complete', { token });
      const species = FISH_SPECIES_BY_SLUG.get(res.caught.species.slug) ?? currentRolled.species;
      if (species.rarity === 'legendario' || species.rarity === 'epico') {
        sfx.legendary();
      } else {
        sfx.fishCatch();
      }
      setRolled({
        token,
        species,
        weightGrams: res.caught.weightGrams,
        valueGzc: res.caught.valueGzc,
      });
      setPhase('caught');
      onCatchSuccess(res.state, {
        species,
        weightGrams: res.caught.weightGrams,
        valueGzc: res.caught.valueGzc,
      });
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Se escapó en el último tirón');
      setMissReason('Se soltó del anzuelo justo en la orilla.');
      setPhase('escaped');
    } finally {
      setSubmitting(false);
    }
  }, [clearTimersAndRaf, onCatchSuccess, onNotify]);

  const beginReelingLoop = useCallback(
    (catchData: RolledCatchResponse) => {
      const diff = catchData.species.difficulty;
      barPosRef.current = 18;
      barVelRef.current = 0;
      fishPosRef.current = 45;
      fishTargetRef.current = 20 + Math.random() * 65;
      fishTimerRef.current = 0.28;
      progressRef.current = 28;
      reelTickAccumRef.current = 0;

      setBarPosUi(18);
      setFishPosUi(45);
      setProgressUi(28);
      setPhase('reeling');

      let lastTs = performance.now();

      const step = (now: number) => {
        const dt = Math.min(0.04, Math.max(0.004, (now - lastTs) / 1000));
        lastTs = now;

        // 1. Green paddle bar responsive movement with zero inertia delay
        const targetThrust = holdingRef.current ? 72 : -72;
        barVelRef.current = targetThrust;
        let nextBar = barPosRef.current + barVelRef.current * dt;
        const maxBarTop = 100 - diff.barHeightPct;
        if (nextBar <= 0) {
          nextBar = 0;
        } else if (nextBar >= maxBarTop) {
          nextBar = maxBarTop;
        }
        barPosRef.current = nextBar;

        // 2. Fish AI erratic sprints scaled by species rarity & agility
        fishTimerRef.current -= dt;
        if (fishTimerRef.current <= 0) {
          const dart = Math.random() < diff.dartChance;
          if (dart) {
            const jump = (Math.random() > 0.5 ? 1 : -1) * (24 + Math.random() * 44);
            fishTargetRef.current = Math.max(5, Math.min(93, fishPosRef.current + jump));
            fishTimerRef.current = (0.16 + Math.random() * 0.28) / Math.max(0.6, diff.agility * 0.65);
          } else {
            fishTargetRef.current = Math.max(5, Math.min(93, 8 + Math.random() * 82));
            fishTimerRef.current = (0.35 + Math.random() * 0.55) / Math.max(0.6, diff.agility * 0.62);
          }
        }

        const fDelta = fishTargetRef.current - fishPosRef.current;
        const fStep = Math.sign(fDelta) * Math.min(Math.abs(fDelta), diff.fishSpeed * dt);
        fishPosRef.current = Math.max(4, Math.min(94, fishPosRef.current + fStep));

        // 3. Check if fish center stays inside green paddle bar
        const fishCenter = fishPosRef.current;
        const barMin = nextBar - 2.2;
        const barMax = nextBar + diff.barHeightPct + 2.2;
        const inside = fishCenter >= barMin && fishCenter <= barMax;

        if (inside) {
          progressRef.current = Math.min(100, progressRef.current + diff.gainRate * dt);
          reelTickAccumRef.current += dt;
          if (reelTickAccumRef.current >= 0.14) {
            reelTickAccumRef.current = 0;
            sfx.reelTick();
          }
        } else {
          progressRef.current = Math.max(0, progressRef.current - diff.drainRate * dt);
        }

        setBarPosUi(nextBar);
        setFishPosUi(fishCenter);
        setProgressUi(progressRef.current);
        setInsideUi(inside);

        if (progressRef.current >= 100) {
          void finishCaught();
          return;
        }
        if (progressRef.current <= 0) {
          void finishMiss('No lograste mantener el pez en la zona verde y soltó el anzuelo.');
          return;
        }
        rafRef.current = requestAnimationFrame(step);
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [finishCaught, finishMiss],
  );

  const handleCast = useCallback(async () => {
    if (!nearPier || submitting) return;
    clearTimersAndRaf();
    setPhase('casting');
    setRolled(null);
    rolledRef.current = null;
    sfx.waterCast();

    try {
      const started = await postJson<RolledCatchResponse>('/api/fishing/start');
      activeTokenRef.current = started.token;
      rolledRef.current = started;
      setRolled(started);

      const waitMs = 1500 + Math.random() * 2300;
      biteTimerRef.current = window.setTimeout(() => {
        sfx.waterBite();
        setPhase('bite');
        biteExpireRef.current = window.setTimeout(() => {
          void finishMiss('Tardaste demasiado en dar el tirón cuando picó el anzuelo.');
        }, 1250);
      }, waitMs);
    } catch (e) {
      setPhase('idle');
      onNotify(e instanceof Error ? e.message : 'No pudiste lanzar la caña');
    }
  }, [nearPier, submitting, clearTimersAndRaf, finishMiss, onNotify]);

  const handleHookBite = useCallback(() => {
    const currentRolled = rolledRef.current;
    if (phase !== 'bite' || !currentRolled) return;
    if (biteExpireRef.current !== null) {
      window.clearTimeout(biteExpireRef.current);
      biteExpireRef.current = null;
    }
    sfx.tap();
    beginReelingLoop(currentRolled);
  }, [phase, beginReelingLoop]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        if (phase === 'bite') {
          handleHookBite();
        } else if (phase === 'reeling') {
          holdingRef.current = true;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.key === 'w') {
        holdingRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [open, phase, handleHookBite]);

  if (!open) return null;

  const activeSpecies = rolled?.species ?? rolledRef.current?.species ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-[#0E7490] bg-[#FAF8F5] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between bg-[#0E4A5C] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Anchor className="h-5 w-5 text-cyan-200" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight">
                Pesca del Lago
              </h2>
              <p className="text-[11px] font-semibold text-cyan-100">
                Vende tus capturas en La Coracha
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25"
            aria-label="Cerrar pesca"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          {!nearPier ? (
            <div className="rounded-xl border border-[#D8CBB8] bg-white p-5 text-center">
              <Waves className="mx-auto mb-2 h-9 w-9 text-[#0E7490]" />
              <p className="text-sm font-extrabold text-[#241E1A]">
                Acércate a la orilla o al embarcadero del lago
              </p>
              <p className="mt-1 text-xs font-medium text-[#5C5147]">
                Camina hasta el muelle de madera al noroeste de La Coracha para lanzar la caña.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 w-full rounded-xl bg-[#0E7490] py-2.5 text-sm font-extrabold text-white"
              >
                Volver al mapa
              </button>
            </div>
          ) : phase === 'idle' ? (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-2xl border border-[#B6DFE8] bg-gradient-to-b from-[#E0F2FE] via-[#BAE6FD] to-[#0E7490] p-5 text-center">
                <Waves className="mx-auto mb-2 h-10 w-10 text-[#0E4A5C]" />
                <p className="text-base font-extrabold text-[#082F49]">
                  Aguas profundas de La Coracha
                </p>
                <p className="mt-1 text-xs font-semibold text-[#0C4A6E]">
                  16 especies: Común, Normal, Épico y Legendario. ¡Cuanto más raro, más salvaje lucha!
                </p>
                <div className="mt-3 grid grid-cols-4 gap-1.5 text-[10px] font-extrabold">
                  <span className="rounded-lg bg-slate-100 py-1 text-slate-700">Común</span>
                  <span className="rounded-lg bg-emerald-100 py-1 text-emerald-800">Normal</span>
                  <span className="rounded-lg bg-violet-100 py-1 text-violet-800">Épico</span>
                  <span className="rounded-lg bg-amber-100 py-1 text-amber-800">Legendario</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCast()}
                className="w-full rounded-xl bg-[#0E7490] py-3.5 text-base font-extrabold text-white shadow-md hover:bg-[#0C5E75] active:scale-[0.98]"
              >
                Lanzar caña
              </button>
            </div>
          ) : phase === 'casting' ? (
            <div className="space-y-3">
              <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-[#99D5E4] bg-gradient-to-b from-[#7DD3FC] to-[#0369A1] text-white">
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <span className="absolute h-16 w-16 animate-ping rounded-full bg-white/30" />
                  <div className="h-6 w-6 animate-bounce rounded-full border-2 border-white bg-gradient-to-b from-red-500 to-white shadow" />
                </div>
                <p className="mt-3 text-sm font-extrabold tracking-wide">
                  Esperando que pique...
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-cyan-100">
                  ¡Prepárate para pulsar rápido!
                </p>
              </div>
              <button
                type="button"
                onClick={() => void finishMiss('Recogiste el sedal antes de tiempo.')}
                className="w-full rounded-xl border border-[#D8CBB8] bg-white py-2.5 text-xs font-extrabold text-[#5C5147]"
              >
                Cancelar lance
              </button>
            </div>
          ) : phase === 'bite' ? (
            <div className="space-y-3">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleHookBite();
                }}
                onClick={handleHookBite}
                className="flex h-52 w-full flex-col items-center justify-center rounded-2xl border-4 border-amber-300 bg-gradient-to-b from-amber-500 to-orange-600 text-white shadow-xl animate-pulse"
              >
                <span className="text-4xl font-black tracking-tight">¡PICÓ!</span>
                <span className="mt-2 rounded-xl bg-black/25 px-4 py-1.5 text-sm font-extrabold">
                  TOCA AQUÍ AHORA (O ESPACIO)
                </span>
              </button>
            </div>
          ) : phase === 'reeling' && activeSpecies ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-[#E6DFD5] bg-white px-3 py-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8C7B6B]">
                    Enganchado en el sedal
                  </span>
                  <p className="text-sm font-extrabold text-[#241E1A]">
                    ¿Qué habrá picado?{' '}
                    <span
                      className="ml-1 rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase"
                      style={{
                        backgroundColor: activeSpecies.rarityBg,
                        color: activeSpecies.rarityColor,
                      }}
                    >
                      {activeSpecies.rarityLabel}
                    </span>
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-[#8C7B6B]">Captura</span>
                  <p className="font-mono text-sm font-black text-[#0E7490]">
                    {Math.round(progressUi)}%
                  </p>
                </div>
              </div>

              <div className="flex items-stretch justify-center gap-4 rounded-2xl border-2 border-[#164E63] bg-gradient-to-b from-[#0C4A6E] to-[#082F49] p-4">
                <div className="relative h-64 w-16 overflow-hidden rounded-xl border-2 border-cyan-300/60 bg-[#042336] shadow-inner">
                  <div
                    className={`absolute left-1 right-1 rounded-lg border-2 transition-colors ${
                      insideUi
                        ? 'border-lime-200 bg-emerald-400/90 shadow-[0_0_14px_rgba(74,222,128,0.8)]'
                        : 'border-emerald-300/80 bg-emerald-500/65'
                    }`}
                    style={{
                      bottom: `${barPosUi}%`,
                      height: `${activeSpecies.difficulty.barHeightPct}%`,
                    }}
                  />

                  <div
                    className="pointer-events-none absolute left-1/2 -translate-x-1/2 translate-y-1/2 flex h-7 w-11 items-center justify-center rounded-lg bg-white/95 shadow-md border border-slate-800"
                    style={{ bottom: `${fishPosUi}%` }}
                  >
                    <FishIllustration species={activeSpecies} size={30} />
                  </div>
                </div>

                <div className="relative h-64 w-6 overflow-hidden rounded-lg border border-white/25 bg-black/45">
                  <div
                    className="absolute bottom-0 left-0 right-0 rounded-t-sm transition-colors"
                    style={{
                      height: `${progressUi}%`,
                      backgroundColor:
                        progressUi > 68
                          ? '#22C55E'
                          : progressUi > 32
                            ? '#FACC15'
                            : '#EF4444',
                    }}
                  />
                </div>
              </div>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  holdingRef.current = true;
                }}
                onPointerUp={() => {
                  holdingRef.current = false;
                }}
                onPointerLeave={() => {
                  holdingRef.current = false;
                }}
                onPointerCancel={() => {
                  holdingRef.current = false;
                }}
                className="w-full rounded-xl bg-[#16A34A] py-4 text-base font-extrabold text-white shadow-lg active:bg-[#15803D] touch-none"
              >
                MANTÉN PULSADO PARA SUBIR EL VERDE
              </button>
            </div>
          ) : phase === 'caught' && rolled ? (
            <div className="space-y-3 text-center">
              <div
                className="rounded-2xl border-2 p-4"
                style={{
                  backgroundColor: rolled.species.rarityBg,
                  borderColor: rolled.species.rarityColor,
                }}
              >
                <div className="mb-1 flex items-center justify-center gap-1.5">
                  <Trophy className="h-4 w-4" style={{ color: rolled.species.rarityColor }} />
                  <span
                    className="text-xs font-black uppercase tracking-wider"
                    style={{ color: rolled.species.rarityColor }}
                  >
                    ¡Captura {rolled.species.rarityLabel}!
                  </span>
                </div>
                <div className="mx-auto my-2 flex h-20 w-24 items-center justify-center rounded-2xl bg-white shadow-sm">
                  <FishIllustration species={rolled.species} size={74} />
                </div>
                <h3 className="font-display text-xl font-extrabold text-[#241E1A]">
                  {rolled.species.name}
                </h3>
                <p className="mt-1 text-xs font-medium text-[#5C5147]">
                  {rolled.species.description}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white/90 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-[#8C7B6B]">
                      Peso
                    </span>
                    <span className="font-mono text-sm font-extrabold text-[#241E1A]">
                      {rolled.weightGrams >= 1000
                        ? `${(rolled.weightGrams / 1000).toFixed(2)} kg`
                        : `${rolled.weightGrams} g`}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/90 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-[#8C7B6B]">
                      Valor La Coracha
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-[#B45309]">
                      <Coins className="h-3.5 w-3.5" />
                      {rolled.valueGzc} GZC
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#D8CBB8] bg-white py-3 text-sm font-extrabold text-[#241E1A]"
                >
                  Guardar en cesta
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCast()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0E7490] py-3 text-sm font-extrabold text-white"
                >
                  <Sparkles className="h-4 w-4" />
                  Volver a lanzar
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
                <p className="text-lg font-extrabold text-red-900">¡Se escapó!</p>
                <p className="mt-1 text-xs font-semibold text-red-700">{missReason}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#D8CBB8] bg-white py-3 text-sm font-extrabold text-[#241E1A]"
                >
                  Salir
                </button>
                <button
                  type="button"
                  onClick={() => void handleCast()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0E7490] py-3 text-sm font-extrabold text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reintentar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
