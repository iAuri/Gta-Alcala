import { useCallback, useEffect, useRef, useState } from 'react';
import { Coins, Crosshair, RotateCcw, Sparkles, Target, Trophy, X } from 'lucide-react';
import { HUNT_SPECIES_BY_SLUG } from '../shared/constants.ts';
import type { BootstrapResponse, HuntSpeciesDef } from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { AnimalIllustration } from './AnimalIllustration.tsx';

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

type HuntPhase = 'idle' | 'spotting' | 'tracking' | 'caught' | 'escaped';

interface RolledHuntResponse {
  token: string;
  species: HuntSpeciesDef;
  weightGrams: number;
  valueGzc: number;
}

interface HuntingModalProps {
  open: boolean;
  nearCabin: boolean;
  onClose: () => void;
  onHuntSuccess: (
    nextState: BootstrapResponse,
    caught: { species: HuntSpeciesDef; weightGrams: number; valueGzc: number },
  ) => void;
  onNotify: (msg: string) => void;
}

export function HuntingModal({
  open,
  nearCabin,
  onClose,
  onHuntSuccess,
  onNotify,
}: HuntingModalProps) {
  const [phase, setPhase] = useState<HuntPhase>('idle');
  const [rolled, setRolled] = useState<RolledHuntResponse | null>(null);
  const [missReason, setMissReason] = useState<string>('El animal se adentró en el pinar y huyó.');
  const [submitting, setSubmitting] = useState(false);

  // Tracking mini-game refs
  const holdingRef = useRef(false);
  const aimXRef = useRef(50);
  const aimYRef = useRef(50);
  const preyXRef = useRef(50);
  const preyYRef = useRef(50);
  const preyVelXRef = useRef(1);
  const preyVelYRef = useRef(1);
  const progressRef = useRef(25);
  const rafRef = useRef<number | null>(null);
  const activeTokenRef = useRef<string | null>(null);
  const rolledRef = useRef<RolledHuntResponse | null>(null);

  const [aimUi, setAimUi] = useState({ x: 50, y: 50 });
  const [preyUi, setPreyUi] = useState({ x: 50, y: 50 });
  const [progressUi, setProgressUi] = useState(25);
  const [inScopeUi, setInScopeUi] = useState(false);

  const clearTimersAndRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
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
        void postJson('/api/hunting/miss', { token }).catch(() => {});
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
        caught: { species: HuntSpeciesDef; weightGrams: number; valueGzc: number };
        state: BootstrapResponse;
      }>('/api/hunting/complete', { token });
      const species = HUNT_SPECIES_BY_SLUG.get(res.caught.species.slug) ?? currentRolled.species;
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
      onHuntSuccess(res.state, {
        species,
        weightGrams: res.caught.weightGrams,
        valueGzc: res.caught.valueGzc,
      });
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'El animal se escabulló');
      setMissReason('Se escapó entre la maleza.');
      setPhase('escaped');
    } finally {
      setSubmitting(false);
    }
  }, [clearTimersAndRaf, onHuntSuccess, onNotify]);

  const beginTrackingLoop = useCallback(
    (catchData: RolledHuntResponse) => {
      const diff = catchData.species.difficulty;
      aimXRef.current = 50;
      aimYRef.current = 50;
      preyXRef.current = 30 + Math.random() * 40;
      preyYRef.current = 30 + Math.random() * 40;
      preyVelXRef.current = (Math.random() > 0.5 ? 1 : -1) * diff.reticleSpeed * 25;
      preyVelYRef.current = (Math.random() > 0.5 ? 1 : -1) * diff.reticleSpeed * 25;
      progressRef.current = 25;

      setPhase('tracking');

      let lastTs = performance.now();

      const step = (now: number) => {
        const dt = Math.min(0.04, Math.max(0.004, (now - lastTs) / 1000));
        lastTs = now;

        // Move prey randomly
        preyXRef.current += preyVelXRef.current * dt;
        preyYRef.current += preyVelYRef.current * dt;
        if (preyXRef.current < 15 || preyXRef.current > 85) {
          preyVelXRef.current *= -1;
          preyXRef.current = Math.max(15, Math.min(85, preyXRef.current));
        }
        if (preyYRef.current < 15 || preyYRef.current > 85) {
          preyVelYRef.current *= -1;
          preyYRef.current = Math.max(15, Math.min(85, preyYRef.current));
        }

        // If holding trigger, pull aim toward center or move aim
        if (holdingRef.current) {
          // Player holds trigger to lock crosshair
        }

        const dist = Math.hypot(aimXRef.current - preyXRef.current, aimYRef.current - preyYRef.current);
        const inScope = dist < 16;

        if (inScope) {
          progressRef.current = Math.min(100, progressRef.current + diff.gainRate * dt);
        } else {
          progressRef.current = Math.max(0, progressRef.current - diff.drainRate * dt);
        }

        setAimUi({ x: aimXRef.current, y: aimYRef.current });
        setPreyUi({ x: preyXRef.current, y: preyYRef.current });
        setProgressUi(progressRef.current);
        setInScopeUi(inScope);

        if (progressRef.current >= 100) {
          void finishCaught();
          return;
        }
        if (progressRef.current <= 0) {
          void finishMiss('El animal esquivó la mira y huyó hacia la espesura.');
          return;
        }
        rafRef.current = requestAnimationFrame(step);
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [finishCaught, finishMiss],
  );

  const handleStartHunt = useCallback(async () => {
    if (!nearCabin || submitting) return;
    clearTimersAndRaf();
    setPhase('spotting');
    setRolled(null);
    rolledRef.current = null;
    sfx.waterCast();

    try {
      const started = await postJson<RolledHuntResponse>('/api/hunting/start');
      activeTokenRef.current = started.token;
      rolledRef.current = started;
      setRolled(started);

      window.setTimeout(() => {
        sfx.waterBite();
        beginTrackingLoop(started);
      }, 1600);
    } catch (e) {
      setPhase('idle');
      onNotify(e instanceof Error ? e.message : 'No se pudo iniciar la cacería');
    }
  }, [nearCabin, submitting, clearTimersAndRaf, beginTrackingLoop, onNotify]);

  if (!open) return null;

  const activeSpecies = rolled?.species ?? rolledRef.current?.species ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-[#3F5A36] bg-[#FAF8F5] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between bg-[#2F4728] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Crosshair className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight">
                Caza en el Pinar
              </h2>
              <p className="text-[11px] font-semibold text-emerald-100">
                Reserva Natural de Alcalá
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25"
            aria-label="Cerrar caza"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          {!nearCabin ? (
            <div className="rounded-xl border border-[#D8CBB8] bg-white p-5 text-center">
              <Target className="mx-auto mb-2 h-9 w-9 text-[#3F5A36]" />
              <p className="text-sm font-extrabold text-[#241E1A]">
                Acércate a la Cabaña de Caza
              </p>
              <p className="mt-1 text-xs font-medium text-[#5C5147]">
                Camina hasta la Cabaña del Bosque y Caza en la Zona Natural para iniciar la cacería.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 w-full rounded-xl bg-[#3F5A36] py-2.5 text-sm font-extrabold text-white"
              >
                Volver al mapa
              </button>
            </div>
          ) : phase === 'idle' ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#C5E0B4] bg-gradient-to-b from-[#ECFCCB] via-[#DCFCE7] to-[#3F5A36] p-5 text-center text-[#1E3A1A]">
                <Target className="mx-auto mb-2 h-10 w-10 text-[#3F5A36]" />
                <p className="text-base font-extrabold">Reserva de Caza Mayor y Menor</p>
                <p className="mt-1 text-xs font-semibold">
                  Ardillas, conejos, zorros, jabalíes, ciervos, linces y osos pardos. ¡Vende tus piezas en La Coracha!
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleStartHunt()}
                className="w-full rounded-xl bg-[#3F5A36] py-3.5 text-base font-extrabold text-white shadow-md hover:bg-[#32492C]"
              >
                Adentrarse en el bosque
              </button>
            </div>
          ) : phase === 'spotting' ? (
            <div className="space-y-3">
              <div className="flex h-52 flex-col items-center justify-center rounded-2xl border border-[#86EFAC] bg-gradient-to-b from-[#14532D] to-[#052E16] text-white">
                <span className="relative flex h-16 w-16 items-center justify-center">
                  <span className="absolute h-16 w-16 animate-ping rounded-full bg-emerald-400/30" />
                  <Crosshair className="h-10 w-10 text-emerald-300 animate-spin" />
                </span>
                <p className="mt-3 text-sm font-extrabold tracking-wide">Rastreando huellas en el pinar...</p>
                <p className="mt-0.5 text-[11px] font-semibold text-emerald-200">¡Prepárate para alinear la mira!</p>
              </div>
            </div>
          ) : phase === 'tracking' && activeSpecies ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-[#E6DFD5] bg-white px-3 py-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8C7B6B]">
                    Pieza localizada
                  </span>
                  <p className="text-sm font-extrabold text-[#241E1A]">
                    {activeSpecies.name}{' '}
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
                  <span className="text-[10px] font-bold text-[#8C7B6B]">Precisión</span>
                  <p className="font-mono text-sm font-black text-[#3F5A36]">
                    {Math.round(progressUi)}%
                  </p>
                </div>
              </div>

              {/* Rifle Scope / Reticle Aiming Area */}
              <div
                className="relative h-64 w-full overflow-hidden rounded-2xl border-4 border-[#1E293B] bg-[#022C22] shadow-inner cursor-crosshair"
                onPointerMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = ((e.clientX - rect.left) / rect.width) * 100;
                  const y = ((e.clientY - rect.top) / rect.height) * 100;
                  aimXRef.current = Math.max(10, Math.min(90, x));
                  aimYRef.current = Math.max(10, Math.min(90, y));
                }}
              >
                {/* Scope crosshair overlay circles */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-25">
                  <div className="h-44 w-44 rounded-full border-2 border-emerald-400" />
                  <div className="absolute h-24 w-24 rounded-full border border-emerald-400" />
                  <div className="absolute h-full w-0.5 bg-emerald-400" />
                  <div className="absolute w-full h-0.5 bg-emerald-400" />
                </div>

                {/* Prey animal moving in scope */}
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-75 flex items-center justify-center"
                  style={{ left: `${preyUi.x}%`, top: `${preyUi.y}%` }}
                >
                  <div className="rounded-full bg-black/40 p-2 shadow-lg border border-emerald-400/50">
                    <AnimalIllustration species={activeSpecies} size={52} />
                  </div>
                </div>

                {/* Player Aim Reticle */}
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ left: `${aimUi.x}%`, top: `${aimUi.y}%` }}
                >
                  <div
                    className={`h-12 w-12 rounded-full border-2 flex items-center justify-center transition-colors ${
                      inScopeUi ? 'border-emerald-400 bg-emerald-500/20 shadow-[0_0_12px_rgba(74,222,128,0.8)]' : 'border-red-400 bg-red-500/20'
                    }`}
                  >
                    <div className="h-2 w-2 rounded-full bg-white" />
                  </div>
                </div>
              </div>

              {/* Progress bar */}
              <div className="relative h-4 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="absolute left-0 top-0 bottom-0 transition-all rounded-full"
                  style={{
                    width: `${progressUi}%`,
                    backgroundColor: progressUi > 65 ? '#16A34A' : progressUi > 30 ? '#F59E0B' : '#DC2626',
                  }}
                />
              </div>

              <p className="text-center text-xs font-bold text-[#5C5147]">
                Mueve el cursor o dedo para mantener la mira sobre el animal y completar la captura.
              </p>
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
                    ¡Caza Exitosa ({rolled.species.rarityLabel})!
                  </span>
                </div>
                <div className="mx-auto my-2 flex h-20 w-24 items-center justify-center rounded-2xl bg-white shadow-sm">
                  <AnimalIllustration species={rolled.species} size={68} />
                </div>
                <h3 className="font-display text-xl font-extrabold text-[#241E1A]">
                  {rolled.species.name}
                </h3>
                <p className="mt-1 text-xs font-medium text-[#5C5147]">
                  {rolled.species.description}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white/90 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-[#8C7B6B]">Peso</span>
                    <span className="font-mono text-sm font-extrabold text-[#241E1A]">
                      {rolled.weightGrams >= 1000
                        ? `${(rolled.weightGrams / 1000).toFixed(2)} kg`
                        : `${rolled.weightGrams} g`}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/90 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-[#8C7B6B]">Valor La Coracha</span>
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
                  Guardar en inventario
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleStartHunt()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3F5A36] py-3 text-sm font-extrabold text-white"
                >
                  <Sparkles className="h-4 w-4" />
                  Seguir cazando
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
                <p className="text-lg font-extrabold text-red-900">¡Se escapó la pieza!</p>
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
                  onClick={() => void handleStartHunt()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3F5A36] py-3 text-sm font-extrabold text-white"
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
