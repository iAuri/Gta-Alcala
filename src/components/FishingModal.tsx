import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Anchor, Coins, Flag, RotateCcw, ShoppingBag, Sparkles, Trophy, Waves, Wrench, X } from 'lucide-react';
import {
  FISHING_HOOKS,
  FISHING_HOOKS_BY_SLUG,
  FISHING_RARITY_PROBS_BY_TIER,
  FISHING_RODS,
  FISHING_RODS_BY_SLUG,
  FISH_DAILY_SELL_CAP,
  FISH_SPECIES_BY_SLUG,
  MEGALODON_PITY_THRESHOLD,
  MEGALODON_SLUG,
  computeEffectiveFishingDifficulty,
  createDefaultFishingGearState,
  formatFishWeight,
} from '../shared/constants.ts';
import type {
  BootstrapResponse,
  EffectiveFishingDifficulty,
  FishSpeciesDef,
  PlayerFishingGearState,
} from '../shared/types.ts';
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
  effectiveDifficulty?: EffectiveFishingDifficulty;
  effectiveTier?: 1 | 2 | 3 | 4;
  usedRodSlug?: string;
  usedHookSlug?: string;
  brokeRodName?: string | null;
  ranOutHooksName?: string | null;
  isMegalodon?: boolean;
  fishingGear?: PlayerFishingGearState;
  practice?: boolean;
  remaining?: number;
  soldToday?: number;
}

interface FishingModalProps {
  open: boolean;
  nearPier: boolean;
  fishingGear?: PlayerFishingGearState;
  onClose: () => void;
  onCatchSuccess: (
    nextState: BootstrapResponse,
    caught: { species: FishSpeciesDef; weightGrams: number; valueGzc: number },
  ) => void;
  onGearStateSync?: (gear: PlayerFishingGearState) => void;
  onOpenGearShop?: () => void;
  onNotify: (msg: string) => void;
}

export function FishingModal({
  open,
  nearPier,
  fishingGear,
  onClose,
  onCatchSuccess,
  onGearStateSync,
  onOpenGearShop,
  onNotify,
}: FishingModalProps) {
  const gear = fishingGear ?? createDefaultFishingGearState();
  const equippedRodDef = FISHING_RODS_BY_SLUG.get(gear.equippedRodSlug) ?? FISHING_RODS[0];
  const equippedHookDef = FISHING_HOOKS_BY_SLUG.get(gear.equippedHookSlug) ?? FISHING_HOOKS[0];
  const equippedRodState = gear.rods.find((r) => r.slug === equippedRodDef.slug);
  const equippedHookState = gear.hooks.find((h) => h.slug === equippedHookDef.slug);
  const activeProbs = FISHING_RARITY_PROBS_BY_TIER[gear.effectiveTier] ?? FISHING_RARITY_PROBS_BY_TIER[1];
  const [phase, setPhase] = useState<FishingPhase>('idle');
  const [rolled, setRolled] = useState<RolledCatchResponse | null>(null);
  const [missReason, setMissReason] = useState<string>('El pez rompió el sedal.');
  const [submitting, setSubmitting] = useState(false);
  const [surrendering, setSurrendering] = useState(false);
  const [surrenderedUi, setSurrenderedUi] = useState(false);
  const [fishRemaining, setFishRemaining] = useState<number>(FISH_DAILY_SELL_CAP);
  const [fishCapReady, setFishCapReady] = useState(false);
  const isCapDone = fishRemaining <= 0;
  const isPracticeMode = isCapDone || fishCapReady;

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
  const lastTokenRef = useRef<string | null>(null);
  const rolledRef = useRef<RolledCatchResponse | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  const [barPosUi, setBarPosUi] = useState(20);
  const [fishPosUi, setFishPosUi] = useState(45);
  const [progressUi, setProgressUi] = useState(28);
  const [insideUi, setInsideUi] = useState(false);
  const [megaShakeUi, setMegaShakeUi] = useState(false);

  const clearTimersAndRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (biteTimerRef.current !== null) {
      window.clearTimeout(biteTimerRef.current);
      biteTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    setMegaShakeUi(false);
    if (biteExpireRef.current !== null) {
      window.clearTimeout(biteExpireRef.current);
      biteExpireRef.current = null;
    }
    holdingRef.current = false;
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (open) {
      void authFetch('/api/fishing/sell-status')
        .then(async (res) => {
          if (!res.ok || cancelled) return;
          const data = (await res.json()) as {
            earnedToday?: number;
            dailyCap?: number;
            remaining?: number;
            capReadyToSell?: boolean;
          };
          if (cancelled) return;
          const dailyCap = Number(data.dailyCap ?? FISH_DAILY_SELL_CAP);
          const earnedToday = Math.max(0, Number(data.earnedToday ?? 0));
          setFishRemaining(Math.max(0, Number(data.remaining ?? dailyCap - earnedToday)));
          setFishCapReady(Boolean(data.capReadyToSell));
        })
        .catch(() => {});
    } else {
      clearTimersAndRaf();
      setPhase('idle');
      setRolled(null);
      rolledRef.current = null;
      lastTokenRef.current = null;
      setSurrenderedUi(false);
      setSurrendering(false);
    }
    return () => {
      cancelled = true;
      clearTimersAndRaf();
    };
  }, [open, clearTimersAndRaf]);

  const finishMiss = useCallback(
    async (reason: string) => {
      clearTimersAndRaf();
      const token = activeTokenRef.current;
      activeTokenRef.current = null;
      sfx.fishEscape();
      setSurrenderedUi(false);
      setMissReason(reason);
      setPhase('escaped');
      if (token) {
        void postJson('/api/fishing/miss', { token }).catch(() => {});
      }
    },
    [clearTimersAndRaf],
  );

  const handleSurrenderMegalodon = useCallback(async (stayIdle = false) => {
    if (surrendering) return;
    clearTimersAndRaf();
    const token = activeTokenRef.current ?? lastTokenRef.current ?? undefined;
    activeTokenRef.current = null;
    setSurrendering(true);
    try {
      const res = await postJson<{
        ok: boolean;
        surrenderedMegalodon?: boolean;
        fishingGear?: PlayerFishingGearState;
      }>('/api/fishing/miss', {
        ...(token ? { token } : {}),
        surrender: true,
      });
      if (res.fishingGear) {
        onGearStateSync?.(res.fishingGear);
      }
      sfx.fishEscape();
      if (stayIdle) {
        setRolled(null);
        rolledRef.current = null;
        lastTokenRef.current = null;
        setSurrenderedUi(false);
        setPhase('idle');
      } else {
        setSurrenderedUi(true);
        setMissReason(
          'Te rendiste y soltaste al Megalodón Abismal. La racha se reinicia y ya puedes pescar normalmente.',
        );
        setPhase('escaped');
      }
      onNotify('Te rendiste frente al Megalodón. Puedes volver a pescar normalmente.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudo cancelar el encuentro');
    } finally {
      setSurrendering(false);
    }
  }, [surrendering, clearTimersAndRaf, onGearStateSync, onNotify]);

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
        practice?: boolean;
        capReadyToSell?: boolean;
        remaining?: number;
        state?: BootstrapResponse;
      }>('/api/fishing/complete', { token });
      const species = FISH_SPECIES_BY_SLUG.get(res.caught.species.slug) ?? currentRolled.species;
      const caughtMegalodon = species.slug === MEGALODON_SLUG;
      const isPractice = Boolean(res.practice);
      if (typeof res.capReadyToSell === 'boolean') {
        setFishCapReady(res.capReadyToSell);
      }
      if (typeof res.remaining === 'number') {
        setFishRemaining(Math.max(0, res.remaining));
      } else if (isPractice) {
        setFishRemaining(0);
      }
      if (caughtMegalodon) {
        sfx.megalodonCatch();
      } else if (species.rarity === 'legendario' || species.rarity === 'epico') {
        sfx.legendary();
      } else {
        sfx.fishCatch();
      }
      setRolled({
        token,
        species,
        weightGrams: res.caught.weightGrams,
        valueGzc: res.caught.valueGzc,
        isMegalodon: caughtMegalodon,
        practice: isPractice,
      });
      setPhase('caught');
      if (!isPractice && res.state) {
        onCatchSuccess(res.state, {
          species,
          weightGrams: res.caught.weightGrams,
          valueGzc: res.caught.valueGzc,
        });
      } else {
        onNotify('Captura de práctica: sin gasto ni recompensa. El cupo diario se restablece a las 10:00.');
      }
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
      const diff =
        catchData.effectiveDifficulty ??
        computeEffectiveFishingDifficulty(
          catchData.species,
          catchData.usedRodSlug ?? gear.equippedRodSlug,
          catchData.usedHookSlug ?? gear.equippedHookSlug,
        );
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

        // 1. Green paddle bar responsive movement scaled by equipped rod speed
        const targetThrust = holdingRef.current ? diff.barSpeed : -diff.barSpeed;
        barVelRef.current = targetThrust;
        let nextBar = barPosRef.current + barVelRef.current * dt;
        const maxBarTop = 100 - diff.barHeightPct;
        if (nextBar <= 0) {
          nextBar = 0;
        } else if (nextBar >= maxBarTop) {
          nextBar = maxBarTop;
        }
        barPosRef.current = nextBar;

        const isBoss =
          Boolean(catchData.isMegalodon) || catchData.species.slug === MEGALODON_SLUG;

        // 2. Fish AI erratic sprints scaled by species rarity & agility
        fishTimerRef.current -= dt;
        if (fishTimerRef.current <= 0) {
          const dart = Math.random() < diff.dartChance;
          if (dart) {
            const jump = (Math.random() > 0.5 ? 1 : -1) * (24 + Math.random() * 44);
            fishTargetRef.current = Math.max(5, Math.min(93, fishPosRef.current + jump));
            fishTimerRef.current = (0.16 + Math.random() * 0.28) / Math.max(0.6, diff.agility * 0.65);
            if (isBoss) {
              setMegaShakeUi(true);
              if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
              shakeTimerRef.current = window.setTimeout(() => setMegaShakeUi(false), 320);
            }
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
    [finishCaught, finishMiss, gear.equippedRodSlug, gear.equippedHookSlug],
  );

  const handleCast = useCallback(async () => {
    if (!nearPier || submitting) return;
    if (isPracticeMode) {
      onNotify(
        fishCapReady
          ? 'Ya tienes suficientes peces para llegar a 10.000 GZC. Véndelos en La Coracha antes de volver a pescar.'
          : `Cupo diario de pesca completado (${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). Vuelve mañana a las 10:00.`,
      );
      return;
    }
    clearTimersAndRaf();
    setPhase('casting');
    setRolled(null);
    rolledRef.current = null;
    setSurrenderedUi(false);
    setSurrendering(false);
    sfx.waterCast();

    try {
      const started = await postJson<RolledCatchResponse>('/api/fishing/start');
      activeTokenRef.current = started.token;
      lastTokenRef.current = started.token;
      rolledRef.current = started;
      setRolled(started);
      if (started.practice) {
        setFishRemaining(0);
      } else if (typeof started.remaining === 'number') {
        setFishRemaining(Math.max(0, started.remaining));
      }

      if (started.fishingGear) {
        onGearStateSync?.(started.fishingGear);
      }
      if (started.brokeRodName && started.ranOutHooksName) {
        onNotify(`Se rompió tu ${started.brokeRodName} y agotaste los ${started.ranOutHooksName}. Pasas al equipo básico.`);
      } else if (started.brokeRodName) {
        onNotify(`¡Último lance con ${started.brokeRodName}! Pasas a la Caña de Bambú.`);
      } else if (started.ranOutHooksName) {
        onNotify(`Agotaste tus ${started.ranOutHooksName}. Pasas al Anzuelo de Hierro.`);
      }

      const isBossRoll =
        Boolean(started.isMegalodon) || started.species.slug === MEGALODON_SLUG;
      const waitMs = isBossRoll ? 2100 + Math.random() * 1400 : 1500 + Math.random() * 2300;
      biteTimerRef.current = window.setTimeout(() => {
        if (isBossRoll) {
          sfx.megalodonAlert();
        } else {
          sfx.waterBite();
        }
        setPhase('bite');
        biteExpireRef.current = window.setTimeout(() => {
          void finishMiss(
            isBossRoll
              ? 'El Megalodón Abismal se sumergió en la fosa. Aún acecha en tu próximo lance.'
              : 'Tardaste demasiado en dar el tirón cuando picó el anzuelo.',
          );
        }, isBossRoll ? 1650 : 1250);
      }, waitMs);
    } catch (e) {
      setPhase('idle');
      onNotify(e instanceof Error ? e.message : 'No pudiste lanzar la caña');
      void authFetch('/api/fishing/sell-status')
        .then(async (r) => {
          if (!r.ok) return;
          const d = (await r.json()) as { remaining?: number; capReadyToSell?: boolean };
          if (typeof d.remaining === 'number') setFishRemaining(Math.max(0, d.remaining));
          setFishCapReady(Boolean(d.capReadyToSell));
        })
        .catch(() => {});
    }
  }, [nearPier, submitting, isPracticeMode, fishCapReady, clearTimersAndRaf, finishMiss, onNotify, onGearStateSync]);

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
  const activeDifficulty =
    rolled?.effectiveDifficulty ??
    rolledRef.current?.effectiveDifficulty ??
    (activeSpecies
      ? computeEffectiveFishingDifficulty(
          activeSpecies,
          rolled?.usedRodSlug ?? gear.equippedRodSlug,
          rolled?.usedHookSlug ?? gear.equippedHookSlug,
        )
      : null);

  const isMegalodonActive =
    Boolean(rolled?.isMegalodon) || activeSpecies?.slug === MEGALODON_SLUG;
  const isBossVisual =
    isMegalodonActive && (phase === 'casting' || phase === 'bite' || phase === 'reeling' || phase === 'caught');
  const castsSinceLegendary = gear.castsSinceLegendary ?? 0;
  const pityPct = Math.min(100, Math.round((castsSinceLegendary / MEGALODON_PITY_THRESHOLD) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-md rounded-2xl border-2 bg-[#FAF8F5] shadow-2xl overflow-hidden transition-colors ${
          isBossVisual ? 'border-red-600 animate-mega-glow' : 'border-[#0E7490]'
        } ${megaShakeUi ? 'animate-mega-shake' : ''}`}
      >
        <div
          className={`flex items-center justify-between px-4 py-3 text-white transition-colors ${
            isBossVisual
              ? 'bg-gradient-to-r from-[#1F070A] via-[#7F1D1D] to-[#1F070A]'
              : 'bg-[#0E4A5C]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                isBossVisual ? 'bg-red-500/30 ring-1 ring-amber-300/70' : 'bg-white/15'
              }`}
            >
              <Anchor className={`h-5 w-5 ${isBossVisual ? 'text-amber-300' : 'text-cyan-200'}`} />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight">
                {isBossVisual ? '¡Alerta Abismal!' : 'Pesca del Lago'}
              </h2>
              <p className={`text-[11px] font-semibold ${isBossVisual ? 'text-amber-200' : 'text-cyan-100'}`}>
                {isBossVisual ? 'Megalodón Abismal en el sedal' : 'Vende tus capturas en La Coracha'}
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
              <div className="relative overflow-hidden rounded-2xl border border-[#B6DFE8] bg-gradient-to-b from-[#E0F2FE] via-[#BAE6FD] to-[#0E7490] p-4 text-center">
                <Waves className="mx-auto mb-1.5 h-8 w-8 text-[#0E4A5C]" />
                <p className="text-base font-extrabold text-[#082F49]">
                  Aguas profundas de La Coracha
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-[#0C4A6E]">
                  Nivel efectivo {gear.effectiveTier}: cualquier equipo puede sacar peces raros, y mejorar tu caña o anzuelo aumenta las probabilidades y los frena.
                </p>
                <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-[10px] font-extrabold">
                  <span className="rounded-lg bg-slate-100 py-1 text-slate-700">
                    Común {activeProbs.comun}%
                  </span>
                  <span className="rounded-lg bg-emerald-100 py-1 text-emerald-800">
                    Normal {activeProbs.normal}%
                  </span>
                  <span
                    className={`rounded-lg py-1 ${
                      activeProbs.epico > 0
                        ? 'bg-violet-100 text-violet-800'
                        : 'bg-white/40 text-slate-500'
                    }`}
                  >
                    Épico {activeProbs.epico}%
                  </span>
                  <span
                    className={`rounded-lg py-1 ${
                      activeProbs.legendario > 0
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-white/40 text-slate-500'
                    }`}
                  >
                    Legend. {activeProbs.legendario}%
                  </span>
                </div>

                {/* Megalodón 100-catch pity tracker */}
                <div
                  className={`mt-2.5 rounded-xl px-2.5 py-1.5 text-left ${
                    gear.megalodonReady
                      ? 'bg-gradient-to-r from-[#450A0A] via-[#991B1B] to-[#450A0A] border border-amber-300 text-amber-100 animate-mega-glow'
                      : 'bg-white/80 border border-[#B6DFE8] text-[#082F49]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-black">
                    <span>
                      {gear.megalodonReady
                        ? '¡MEGALODÓN LISTO EN EL PRÓXIMO LANCE!'
                        : 'Racha sin legendario (Megalodón)'}
                    </span>
                    <span className="font-mono">
                      {Math.min(castsSinceLegendary, MEGALODON_PITY_THRESHOLD)}/{MEGALODON_PITY_THRESHOLD}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/20">
                    <div
                      className={`h-full rounded-full transition-all ${
                        gear.megalodonReady
                          ? 'bg-gradient-to-r from-amber-300 via-red-400 to-amber-300'
                          : 'bg-gradient-to-r from-[#0E7490] to-[#DC2626]'
                      }`}
                      style={{ width: `${pityPct}%` }}
                    />
                  </div>
                  {gear.megalodonReady && (
                    <button
                      type="button"
                      disabled={surrendering}
                      onClick={() => void handleSurrenderMegalodon(true)}
                      className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300/60 bg-black/35 py-1.5 text-[10px] font-extrabold text-amber-100 hover:bg-black/50 disabled:opacity-50"
                    >
                      <Flag className="h-3 w-3" />
                      {surrendering ? 'Soltando...' : 'Rendirse y saltar al Megalodón (reiniciar racha)'}
                    </button>
                  )}
                </div>
              </div>

              {/* Equipped gear compact readout */}
              <div className="rounded-xl border border-[#E6DFD5] bg-white p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-[#FAF8F5] border border-[#EFECE6] px-2.5 py-1.5">
                    <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#8C7B6B]">
                      <Wrench className="h-3 w-3 text-[#0E7490]" />
                      Caña · Nv.{equippedRodDef.tier}
                    </div>
                    <p className="truncate text-xs font-extrabold text-[#241E1A]">
                      {equippedRodDef.name}
                    </p>
                    <p className="font-mono text-[10px] font-bold text-[#5C5147]">
                      {equippedRodDef.maxDurability === 0
                        ? 'Usos: ∞'
                        : `Usos: ${equippedRodState?.usesLeft ?? 0}`}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F5] border border-[#EFECE6] px-2.5 py-1.5">
                    <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#8C7B6B]">
                      <Anchor className="h-3 w-3 text-[#7C3AED]" />
                      Anzuelo · Nv.{equippedHookDef.tier}
                    </div>
                    <p className="truncate text-xs font-extrabold text-[#241E1A]">
                      {equippedHookDef.name}
                    </p>
                    <p className="font-mono text-[10px] font-bold text-[#5C5147]">
                      {equippedHookDef.packSize === 0
                        ? 'Stock: ∞'
                        : `Stock: x${equippedHookState?.quantity ?? 0}`}
                    </p>
                  </div>
                </div>
                {onOpenGearShop && (
                  <button
                    type="button"
                    onClick={onOpenGearShop}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8CBB8] bg-[#FFFBEB] py-1.5 text-[11px] font-extrabold text-[#92400E] hover:bg-[#FEF3C7]"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    Comprar cañas y anzuelos en La Coracha
                  </button>
                )}
              </div>

              {isPracticeMode && (
                <div className="flex items-start gap-2.5 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-left text-amber-950">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="text-[11px] leading-snug">
                    <p className="font-extrabold">
                      {fishCapReady
                        ? 'Cupo listo para vender · Pesca bloqueada'
                        : 'Cupo diario completado · Pesca bloqueada'}
                    </p>
                    <p className="mt-0.5 font-medium text-amber-900">
                      {fishCapReady
                        ? `Ya llevas suficientes peces en la cesta para llegar a los ${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy. Véndelos en La Coracha antes de seguir pescando.`
                        : `Ya has completado el máximo de ${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy. No se pueden pescar ni guardar más peces hasta mañana a las `}
                      {!fishCapReady && <strong>10:00</strong>}
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={isPracticeMode}
                onClick={() => void handleCast()}
                className="w-full rounded-xl bg-[#0E7490] py-3.5 text-base font-extrabold text-white shadow-md hover:bg-[#0C5E75] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-400 disabled:text-slate-100"
              >
                {fishCapReady
                  ? 'Vende en La Coracha (Cupo listo)'
                  : isCapDone
                    ? 'Cupo diario completo (10:00 h)'
                    : 'Lanzar caña'}
              </button>
            </div>
          ) : phase === 'casting' ? (
            <div className="space-y-3">
              <div
                className={`relative flex h-48 flex-col items-center justify-center overflow-hidden rounded-2xl border text-white ${
                  isMegalodonActive
                    ? 'border-red-500 bg-gradient-to-b from-[#1E1B4B] via-[#450A0A] to-[#09090B]'
                    : 'border-[#99D5E4] bg-gradient-to-b from-[#7DD3FC] to-[#0369A1]'
                }`}
              >
                {isMegalodonActive && (
                  <>
                    <span className="absolute h-28 w-28 rounded-full border-2 border-red-400/50 animate-mega-ripple" />
                    <span
                      className="absolute h-28 w-28 rounded-full border-2 border-amber-300/40 animate-mega-ripple"
                      style={{ animationDelay: '0.55s' }}
                    />
                    <span
                      className="absolute bottom-6 left-12 h-2 w-2 rounded-full bg-amber-300 animate-mega-particle"
                      style={{ animationDelay: '0.1s' }}
                    />
                    <span
                      className="absolute bottom-4 right-14 h-1.5 w-1.5 rounded-full bg-red-400 animate-mega-particle"
                      style={{ animationDelay: '0.6s' }}
                    />
                    <span
                      className="absolute bottom-8 left-1/3 h-1.5 w-1.5 rounded-full bg-amber-200 animate-mega-particle"
                      style={{ animationDelay: '1.1s' }}
                    />
                  </>
                )}
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <span
                    className={`absolute h-16 w-16 animate-ping rounded-full ${
                      isMegalodonActive ? 'bg-red-500/45' : 'bg-white/30'
                    }`}
                  />
                  <div
                    className={`h-6 w-6 animate-bounce rounded-full border-2 shadow ${
                      isMegalodonActive
                        ? 'border-amber-300 bg-gradient-to-b from-red-600 to-black'
                        : 'border-white bg-gradient-to-b from-red-500 to-white'
                    }`}
                  />
                </div>
                <p className="relative mt-3 text-sm font-extrabold tracking-wide">
                  {isMegalodonActive
                    ? 'El agua se oscurece y hierve bajo tus pies...'
                    : 'Esperando que pique...'}
                </p>
                <p
                  className={`relative mt-0.5 text-[11px] font-semibold ${
                    isMegalodonActive ? 'text-amber-200' : 'text-cyan-100'
                  }`}
                >
                  {isMegalodonActive
                    ? '¡Algo colosal y veloz está subiendo!'
                    : '¡Prepárate para pulsar rápido!'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void finishMiss(
                    isMegalodonActive
                      ? 'Recogiste el sedal. El Megalodón sigue esperándote en el próximo lance.'
                      : 'Recogiste el sedal antes de tiempo.',
                  )
                }
                className="w-full rounded-xl border border-[#D8CBB8] bg-white py-2.5 text-xs font-extrabold text-[#5C5147]"
              >
                Cancelar lance
              </button>
              {isMegalodonActive && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-extrabold text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {surrendering ? 'Soltando...' : 'Rendirse y soltar al Megalodón'}
                </button>
              )}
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
                className={`relative flex h-52 w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-4 text-white shadow-xl animate-pulse ${
                  isMegalodonActive
                    ? 'border-amber-300 bg-gradient-to-b from-[#991B1B] via-[#DC2626] to-[#180507] animate-mega-glow'
                    : 'border-amber-300 bg-gradient-to-b from-amber-500 to-orange-600'
                }`}
              >
                {isMegalodonActive && (
                  <>
                    <span className="absolute h-36 w-36 rounded-full border-2 border-amber-300/60 animate-mega-ripple" />
                    <span
                      className="absolute h-36 w-36 rounded-full border-2 border-red-300/50 animate-mega-ripple"
                      style={{ animationDelay: '0.4s' }}
                    />
                  </>
                )}
                <span className="relative text-4xl font-black tracking-tight">
                  {isMegalodonActive ? '¡MEGALODÓN!' : '¡PICÓ!'}
                </span>
                <span className="relative mt-2 rounded-xl bg-black/35 px-4 py-1.5 text-sm font-extrabold">
                  {isMegalodonActive ? '¡CLÁVALO YA! (O ESPACIO)' : 'TOCA AQUÍ AHORA (O ESPACIO)'}
                </span>
              </button>
              {isMegalodonActive && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-extrabold text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {surrendering ? 'Soltando...' : 'Rendirse y soltar al Megalodón'}
                </button>
              )}
            </div>
          ) : phase === 'reeling' && activeSpecies ? (
            <div className="space-y-3">
              <div
                className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                  isMegalodonActive
                    ? 'border-red-500 bg-[#1A0608] text-white'
                    : 'border-[#E6DFD5] bg-white'
                }`}
              >
                <div>
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-wider ${
                      isMegalodonActive ? 'text-amber-300' : 'text-[#8C7B6B]'
                    }`}
                  >
                    {isMegalodonActive ? 'Jefe Abismal · Extrema velocidad' : 'Enganchado en el sedal'}
                  </span>
                  <p className={`text-sm font-extrabold ${isMegalodonActive ? 'text-white' : 'text-[#241E1A]'}`}>
                    {isMegalodonActive ? 'Megalodón Abismal' : '¿Qué habrá picado?'}{' '}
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
                  <span className={`text-[10px] font-bold ${isMegalodonActive ? 'text-red-200' : 'text-[#8C7B6B]'}`}>
                    Captura
                  </span>
                  <p className={`font-mono text-sm font-black ${isMegalodonActive ? 'text-amber-300' : 'text-[#0E7490]'}`}>
                    {Math.round(progressUi)}%
                  </p>
                </div>
              </div>

              <div
                className={`relative flex items-stretch justify-center gap-4 overflow-hidden rounded-2xl border-2 p-4 ${
                  isMegalodonActive
                    ? 'border-red-500 bg-gradient-to-b from-[#2A060A] via-[#0F0A14] to-[#020617] animate-mega-glow'
                    : 'border-[#164E63] bg-gradient-to-b from-[#0C4A6E] to-[#082F49]'
                }`}
              >
                {isMegalodonActive && (
                  <>
                    <span
                      className="pointer-events-none absolute bottom-4 left-6 h-2 w-2 rounded-full bg-amber-300/80 animate-mega-particle"
                      style={{ animationDelay: '0s' }}
                    />
                    <span
                      className="pointer-events-none absolute bottom-10 right-8 h-2 w-2 rounded-full bg-red-400/80 animate-mega-particle"
                      style={{ animationDelay: '0.5s' }}
                    />
                    <span
                      className="pointer-events-none absolute bottom-6 left-1/4 h-1.5 w-1.5 rounded-full bg-amber-200/80 animate-mega-particle"
                      style={{ animationDelay: '1.0s' }}
                    />
                    <span
                      className="pointer-events-none absolute bottom-14 right-1/4 h-1.5 w-1.5 rounded-full bg-red-300/80 animate-mega-particle"
                      style={{ animationDelay: '1.4s' }}
                    />
                  </>
                )}
                <div
                  className={`relative h-64 w-16 overflow-hidden rounded-xl border-2 shadow-inner ${
                    isMegalodonActive
                      ? 'border-amber-300/80 bg-[#140306]'
                      : 'border-cyan-300/60 bg-[#042336]'
                  }`}
                >
                  <div
                    className={`absolute left-1 right-1 rounded-lg border-2 transition-colors ${
                      insideUi
                        ? 'border-lime-200 bg-emerald-400/90 shadow-[0_0_16px_rgba(74,222,128,0.9)]'
                        : isMegalodonActive
                          ? 'border-amber-300/80 bg-red-500/60'
                          : 'border-emerald-300/80 bg-emerald-500/65'
                    }`}
                    style={{
                      bottom: `${barPosUi}%`,
                      height: `${activeDifficulty?.barHeightPct ?? activeSpecies.difficulty.barHeightPct}%`,
                    }}
                  />

                  <div
                    className={`pointer-events-none absolute left-1/2 -translate-x-1/2 translate-y-1/2 flex items-center justify-center rounded-lg shadow-md border ${
                      isMegalodonActive
                        ? 'h-9 w-14 bg-gradient-to-br from-amber-100 to-red-100 border-red-600 shadow-[0_0_12px_rgba(239,68,68,0.9)]'
                        : 'h-7 w-11 bg-white/95 border-slate-800'
                    }`}
                    style={{ bottom: `${fishPosUi}%` }}
                  >
                    <FishIllustration
                      species={activeSpecies}
                      size={isMegalodonActive ? 42 : 30}
                    />
                  </div>
                </div>

                <div className="relative h-64 w-6 overflow-hidden rounded-lg border border-white/25 bg-black/45">
                  <div
                    className="absolute bottom-0 left-0 right-0 rounded-t-sm transition-colors"
                    style={{
                      height: `${progressUi}%`,
                      background: isMegalodonActive
                        ? progressUi > 68
                          ? 'linear-gradient(to top, #16A34A, #FACC15)'
                          : progressUi > 32
                            ? 'linear-gradient(to top, #EA580C, #FACC15)'
                            : 'linear-gradient(to top, #7F1D1D, #EF4444)'
                        : undefined,
                      backgroundColor: isMegalodonActive
                        ? undefined
                        : progressUi > 68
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
                className={`w-full rounded-xl py-4 text-base font-extrabold text-white shadow-lg touch-none ${
                  isMegalodonActive
                    ? 'bg-gradient-to-r from-[#B91C1C] via-[#16A34A] to-[#B91C1C] active:brightness-90'
                    : 'bg-[#16A34A] active:bg-[#15803D]'
                }`}
              >
                {isMegalodonActive
                  ? '¡MANTÉN PULSADO! DOMA AL MEGALODÓN'
                  : 'MANTÉN PULSADO PARA SUBIR EL VERDE'}
              </button>
              {isMegalodonActive && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-extrabold text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {surrendering ? 'Soltando...' : 'Rendirse y soltar al Megalodón'}
                </button>
              )}
            </div>
          ) : phase === 'caught' && rolled ? (
            <div className="space-y-3 text-center">
              <div
                className={`relative overflow-hidden rounded-2xl border-2 p-4 ${
                  rolled.species.slug === MEGALODON_SLUG
                    ? 'border-amber-300 bg-gradient-to-b from-[#1F070A] via-[#450A0A] to-[#180507] text-white animate-mega-glow'
                    : ''
                }`}
                style={
                  rolled.species.slug === MEGALODON_SLUG
                    ? undefined
                    : {
                        backgroundColor: rolled.species.rarityBg,
                        borderColor: rolled.species.rarityColor,
                      }
                }
              >
                {rolled.species.slug === MEGALODON_SLUG && (
                  <>
                    <span
                      className="pointer-events-none absolute bottom-4 left-8 h-2 w-2 rounded-full bg-amber-300 animate-mega-particle"
                      style={{ animationDelay: '0s' }}
                    />
                    <span
                      className="pointer-events-none absolute bottom-6 right-10 h-2 w-2 rounded-full bg-red-400 animate-mega-particle"
                      style={{ animationDelay: '0.45s' }}
                    />
                    <span
                      className="pointer-events-none absolute bottom-10 left-1/2 h-1.5 w-1.5 rounded-full bg-yellow-200 animate-mega-particle"
                      style={{ animationDelay: '0.9s' }}
                    />
                  </>
                )}
                <div className="relative mb-1 flex items-center justify-center gap-1.5">
                  <Trophy
                    className="h-4 w-4"
                    style={{
                      color:
                        rolled.species.slug === MEGALODON_SLUG
                          ? '#FACC15'
                          : rolled.species.rarityColor,
                    }}
                  />
                  <span
                    className="text-xs font-black uppercase tracking-wider"
                    style={{
                      color: rolled.practice
                        ? '#B45309'
                        : rolled.species.slug === MEGALODON_SLUG
                          ? '#FACC15'
                          : rolled.species.rarityColor,
                    }}
                  >
                    {rolled.practice
                      ? '¡Captura de práctica!'
                      : rolled.species.slug === MEGALODON_SLUG
                        ? '¡JEFE ABISMAL DERROTADO!'
                        : `¡Captura ${rolled.species.rarityLabel}!`}
                  </span>
                </div>
                <div
                  className={`relative mx-auto my-2 flex items-center justify-center rounded-2xl shadow-sm ${
                    rolled.species.slug === MEGALODON_SLUG
                      ? 'h-24 w-32 bg-gradient-to-br from-amber-100 via-white to-red-100 ring-2 ring-amber-300'
                      : 'h-20 w-24 bg-white'
                  }`}
                >
                  <FishIllustration
                    species={rolled.species}
                    size={rolled.species.slug === MEGALODON_SLUG ? 96 : 74}
                  />
                </div>
                <h3
                  className={`relative font-display text-xl font-extrabold ${
                    rolled.species.slug === MEGALODON_SLUG ? 'text-amber-200' : 'text-[#241E1A]'
                  }`}
                >
                  {rolled.species.name}
                </h3>
                <p
                  className={`relative mt-1 text-xs font-medium ${
                    rolled.species.slug === MEGALODON_SLUG ? 'text-red-100' : 'text-[#5C5147]'
                  }`}
                >
                  {rolled.species.description}
                </p>

                <div className="relative mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white/95 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-[#8C7B6B]">
                      Peso
                    </span>
                    <span className="font-mono text-sm font-extrabold text-[#241E1A]">
                      {formatFishWeight(rolled.weightGrams)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/95 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-[#8C7B6B]">
                      {rolled.practice ? 'Modo' : 'Valor La Coracha'}
                    </span>
                    {rolled.practice ? (
                      <span className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-amber-700">
                        Práctica (0 GZC)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-[#B45309]">
                        <Coins className="h-3.5 w-3.5" />
                        {rolled.valueGzc.toLocaleString('es-ES')} GZC
                      </span>
                    )}
                  </div>
                </div>
                {rolled.practice && (
                  <p className="relative mt-2.5 rounded-lg bg-amber-100/90 px-2.5 py-1.5 text-[10px] font-bold text-amber-900">
                    No se guarda en el cesto ni gasta equipo (límite diario hasta las 10:00).
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#D8CBB8] bg-white py-3 text-sm font-extrabold text-[#241E1A]"
                >
                  {rolled.practice ? 'Salir' : 'Guardar en cesta'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCast()}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-extrabold text-white ${
                    rolled.practice ? 'bg-amber-600' : 'bg-[#0E7490]'
                  }`}
                >
                  <Sparkles className="h-4 w-4" />
                  {rolled.practice ? 'Seguir practicando' : 'Volver a lanzar'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
                <p className="text-lg font-extrabold text-red-900">
                  {surrenderedUi ? 'Te rendiste' : '¡Se escapó!'}
                </p>
                <p className="mt-1 text-xs font-semibold text-red-700">{missReason}</p>
              </div>
              {isMegalodonActive && !surrenderedUi && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-red-100 py-2.5 text-sm font-extrabold text-red-800 hover:bg-red-200 disabled:opacity-50"
                >
                  <Flag className="h-4 w-4" />
                  {surrendering ? 'Soltando...' : 'Rendirse (reiniciar racha y volver a pescar)'}
                </button>
              )}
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
                  {surrenderedUi ? 'Seguir pescando' : 'Reintentar'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
