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
import { GAME_ASSETS, getFishPhotoUrl } from '../lib/assets.ts';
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

  const backdropSrc = isBossVisual ? GAME_ASSETS.fishingAbyssBoss : GAME_ASSETS.fishingLakeDay;
  const caughtPhotoUrl = phase === 'caught' && rolled ? getFishPhotoUrl(rolled.species.slug) : null;
  const isCaughtMega = phase === 'caught' && rolled?.species.slug === MEGALODON_SLUG;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020A0E]/82 backdrop-blur-sm p-3 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative w-full max-w-md rounded-2xl border overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.72)] transition-colors bg-[#07181E] text-white ${
          isBossVisual ? 'border-red-500/80 animate-mega-glow' : 'border-white/18'
        } ${megaShakeUi ? 'animate-mega-shake' : ''}`}
      >
        {/* Full-bleed atmospheric lake / storm header */}
        <div className="relative px-4 py-3.5 overflow-hidden border-b border-white/12">
          <img
            src={backdropSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
          <div
            className={`pointer-events-none absolute inset-0 ${
              isBossVisual
                ? 'bg-gradient-to-r from-[#1A0407]/90 via-[#4B0B10]/75 to-[#120408]/90'
                : 'bg-gradient-to-r from-[#04171E]/90 via-[#072B36]/75 to-[#04171E]/90'
            }`}
          />
          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  isBossVisual
                    ? 'bg-red-950/70 border-amber-300/60 text-amber-300'
                    : 'bg-black/35 border-white/20 text-amber-200'
                }`}
              >
                <Anchor className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold leading-tight text-white truncate">
                  {isBossVisual ? 'Alerta Abismal' : 'Pesca del Lago'}
                </h2>
                <p
                  className={`text-[11px] font-medium truncate ${
                    isBossVisual ? 'text-amber-200/95' : 'text-slate-200/85'
                  }`}
                >
                  {isBossVisual ? 'Megalodón Abismal en el sedal' : 'La Coracha · Sierra de Alcalá'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/40 border border-white/15 text-slate-100 hover:bg-black/60 transition"
              aria-label="Cerrar pesca"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative p-4">
          {!nearPier ? (
            <div className="relative overflow-hidden rounded-xl border border-white/15 p-5 text-center bg-[#092129]">
              <img
                src={GAME_ASSETS.fishingLakeDay}
                alt="Lago de La Coracha"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#06181F]/70 to-[#06181F]/95" />
              <div className="relative">
                <Waves className="mx-auto mb-2 h-8 w-8 text-cyan-300" />
                <p className="text-sm font-bold text-white">
                  Acércate a la orilla o al embarcadero del lago
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Camina hasta el muelle de madera al noroeste de La Coracha para lanzar la caña.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-4 w-full rounded-xl bg-cyan-700 hover:bg-cyan-600 py-2.5 text-sm font-bold text-white transition"
                >
                  Volver al mapa
                </button>
              </div>
            </div>
          ) : phase === 'idle' ? (
            <div className="space-y-3">
              {/* Hero lake vista */}
              <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#061C24]">
                <img
                  src={GAME_ASSETS.fishingLakeDay}
                  alt="Aguas profundas de La Coracha"
                  referrerPolicy="no-referrer"
                  className="h-36 w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#04151C] via-[#04151C]/50 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3.5 text-left">
                  <p className="font-display text-base font-bold text-white leading-tight drop-shadow">
                    Aguas profundas de La Coracha
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-200/90 leading-snug">
                    Nivel efectivo <span className="font-mono-num font-bold text-amber-200">{gear.effectiveTier}</span> · Mejor equipo aumenta probabilidades y frena a los ejemplares grandes.
                  </p>
                </div>
              </div>

              {/* Quiet rarity odds strip */}
              <div className="flex items-center justify-between px-1 text-[11px] font-mono-num text-slate-300">
                <span>Común <strong className="text-slate-100">{activeProbs.comun}%</strong></span>
                <span className="text-white/20">·</span>
                <span>Normal <strong className="text-emerald-300">{activeProbs.normal}%</strong></span>
                <span className="text-white/20">·</span>
                <span>Épico <strong className={activeProbs.epico > 0 ? 'text-violet-300' : 'text-slate-500'}>{activeProbs.epico}%</strong></span>
                <span className="text-white/20">·</span>
                <span>Legend. <strong className={activeProbs.legendario > 0 ? 'text-amber-300' : 'text-slate-500'}>{activeProbs.legendario}%</strong></span>
              </div>

              {/* Megalodón 100-catch pity tracker */}
              <div
                className={`rounded-xl px-3 py-2.5 text-left border ${
                  gear.megalodonReady
                    ? 'bg-gradient-to-r from-[#3B070B] via-[#6E1216] to-[#3B070B] border-amber-300/80 text-amber-100 animate-mega-glow'
                    : 'bg-black/30 border-white/12 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span>
                    {gear.megalodonReady
                      ? 'Megalodón listo en el próximo lance'
                      : 'Racha sin legendario (Megalodón)'}
                  </span>
                  <span className="font-mono-num font-bold text-amber-200">
                    {Math.min(castsSinceLegendary, MEGALODON_PITY_THRESHOLD)}/{MEGALODON_PITY_THRESHOLD}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all ${
                      gear.megalodonReady
                        ? 'bg-gradient-to-r from-amber-300 via-red-400 to-amber-300'
                        : 'bg-gradient-to-r from-cyan-400 to-red-500'
                    }`}
                    style={{ width: `${pityPct}%` }}
                  />
                </div>
                {gear.megalodonReady && (
                  <button
                    type="button"
                    disabled={surrendering}
                    onClick={() => void handleSurrenderMegalodon(true)}
                    className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300/50 bg-black/40 py-1.5 text-[10px] font-bold text-amber-100 hover:bg-black/60 disabled:opacity-50"
                  >
                    <Flag className="h-3 w-3" />
                    {surrendering ? 'Soltando...' : 'Rendirse y saltar al Megalodón (reiniciar racha)'}
                  </button>
                )}
              </div>

              {/* Equipped gear compact readout */}
              <div className="rounded-xl border border-white/12 bg-black/28 p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-cyan-200/80">
                      <Wrench className="h-3 w-3 text-cyan-300" />
                      Caña · Nv.{equippedRodDef.tier}
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-white">
                      {equippedRodDef.name}
                    </p>
                    <p className="font-mono-num text-[10px] text-slate-300">
                      {equippedRodDef.maxDurability === 0
                        ? 'Usos: ∞'
                        : `Usos: ${equippedRodState?.usesLeft ?? 0}`}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-200/80">
                      <Anchor className="h-3 w-3 text-amber-300" />
                      Anzuelo · Nv.{equippedHookDef.tier}
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-white">
                      {equippedHookDef.name}
                    </p>
                    <p className="font-mono-num text-[10px] text-slate-300">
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
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300/30 bg-amber-500/12 py-2 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/22 transition"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    Comprar cañas y anzuelos en La Coracha
                  </button>
                )}
              </div>

              {isPracticeMode && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/50 bg-amber-950/55 p-3 text-left text-amber-100">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div className="text-[11px] leading-snug">
                    <p className="font-bold">
                      {fishCapReady
                        ? 'Cupo listo para vender · Pesca bloqueada'
                        : 'Cupo diario completado · Pesca bloqueada'}
                    </p>
                    <p className="mt-0.5 text-amber-200/90">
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
                className="w-full rounded-xl bg-gradient-to-b from-[#0E8BA3] to-[#0B6478] hover:from-[#129AB5] hover:to-[#0D7289] py-3.5 text-sm font-bold text-white shadow-lg border border-cyan-300/25 active:scale-[0.99] transition disabled:cursor-not-allowed disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400 disabled:border-white/10"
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
                className={`relative flex h-56 flex-col items-center justify-center overflow-hidden rounded-2xl border text-white ${
                  isMegalodonActive ? 'border-red-500/70' : 'border-white/20'
                }`}
              >
                <img
                  src={backdropSrc}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
                />
                <div
                  className={`pointer-events-none absolute inset-0 ${
                    isMegalodonActive
                      ? 'bg-gradient-to-b from-[#160407]/55 via-[#2B060B]/45 to-[#06060B]/85'
                      : 'bg-gradient-to-b from-[#04151C]/20 via-[#041E28]/30 to-[#020E14]/82'
                  }`}
                />

                {/* Fishing line descending to cork float */}
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox="0 0 360 224"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M350 0 Q255 58 180 96"
                    stroke="rgba(255,255,255,0.65)"
                    strokeWidth="1.25"
                    fill="none"
                  />
                </svg>

                {/* Concentric realistic water ripples */}
                <span
                  className={`pointer-events-none absolute h-20 w-44 rounded-full border ${
                    isMegalodonActive ? 'border-red-400/60' : 'border-white/45'
                  } animate-mega-ripple`}
                />
                <span
                  className={`pointer-events-none absolute h-20 w-44 rounded-full border ${
                    isMegalodonActive ? 'border-amber-300/45' : 'border-cyan-200/35'
                  } animate-mega-ripple`}
                  style={{ animationDelay: '0.6s' }}
                />

                {/* Realistic painted cork bobber */}
                <div className="relative animate-bobber-drift mb-3 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]">
                  <svg width="34" height="48" viewBox="0 0 34 48" fill="none">
                    <defs>
                      <linearGradient id="bobber-top" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor={isMegalodonActive ? '#7F1D1D' : '#B91C1C'} />
                        <stop offset="38%" stopColor={isMegalodonActive ? '#EF4444' : '#F87171'} />
                        <stop offset="100%" stopColor={isMegalodonActive ? '#450A0A' : '#7F1D1D'} />
                      </linearGradient>
                      <linearGradient id="bobber-bot" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#D6D3D1" />
                        <stop offset="40%" stopColor="#FFFFFF" />
                        <stop offset="100%" stopColor="#94A3B8" />
                      </linearGradient>
                    </defs>
                    {/* Antenna tip */}
                    <rect x="15.5" y="1" width="3" height="14" rx="1.5" fill={isMegalodonActive ? '#FACC15' : '#F8FAFC'} />
                    {/* Upper red dome */}
                    <path d="M6 25 C6 15, 28 15, 28 25 Z" fill="url(#bobber-top)" stroke="#1E1B18" strokeWidth="0.8" />
                    {/* Brass collar */}
                    <rect x="5.5" y="24" width="23" height="2.4" rx="1" fill="#D4A44D" />
                    {/* Lower cream bulb */}
                    <path d="M6 26.4 C6 36, 28 36, 28 26.4 Z" fill="url(#bobber-bot)" stroke="#1E1B18" strokeWidth="0.8" />
                    {/* Underwater stem shadow */}
                    <rect x="15.8" y="34" width="2.4" height="12" rx="1" fill="#334155" opacity="0.65" />
                    {/* Wet highlight */}
                    <ellipse cx="13" cy="20" rx="2.2" ry="3.4" fill="#FFFFFF" opacity="0.48" transform="rotate(-18 13 20)" />
                  </svg>
                </div>

                <div className="relative text-center px-4">
                  <p className="text-sm font-bold tracking-wide text-white drop-shadow">
                    {isMegalodonActive
                      ? 'El agua se oscurece y hierve bajo el muelle...'
                      : 'Esperando que pique...'}
                  </p>
                  <p
                    className={`mt-0.5 text-[11px] ${
                      isMegalodonActive ? 'text-amber-200' : 'text-cyan-100/90'
                    }`}
                  >
                    {isMegalodonActive
                      ? 'Algo colosal está ascendiendo desde el fondo'
                      : 'Prepárate para clavar el anzuelo'}
                  </p>
                </div>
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
                className="w-full rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] py-2.5 text-xs font-semibold text-slate-200 transition"
              >
                Cancelar lance
              </button>
              {isMegalodonActive && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-400/40 bg-red-950/60 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/60 disabled:opacity-50"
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
                className={`relative flex h-56 w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 text-white shadow-2xl ${
                  isMegalodonActive
                    ? 'border-amber-300 animate-mega-glow'
                    : 'border-amber-300/90'
                }`}
              >
                <img
                  src={backdropSrc}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center scale-105"
                />
                <div
                  className={`pointer-events-none absolute inset-0 ${
                    isMegalodonActive
                      ? 'bg-gradient-to-b from-red-900/55 via-red-700/45 to-[#120305]/85'
                      : 'bg-gradient-to-b from-amber-500/35 via-orange-600/45 to-[#1A0B03]/85'
                  }`}
                />
                <span className="pointer-events-none absolute h-36 w-36 rounded-full border-2 border-white/75 animate-mega-ripple" />
                <span
                  className="pointer-events-none absolute h-36 w-36 rounded-full border-2 border-amber-300/65 animate-mega-ripple"
                  style={{ animationDelay: '0.35s' }}
                />
                <span className="relative font-display text-4xl font-bold tracking-tight drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]">
                  {isMegalodonActive ? '¡MEGALODÓN!' : '¡PICÓ!'}
                </span>
                <span className="relative mt-3 rounded-xl bg-black/55 border border-white/25 px-5 py-2 text-xs font-bold tracking-wide">
                  {isMegalodonActive ? 'CLÁVALO AHORA (O ESPACIO)' : 'TOCA AQUÍ AHORA (O ESPACIO)'}
                </span>
              </button>
              {isMegalodonActive && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-400/40 bg-red-950/60 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/60 disabled:opacity-50"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {surrendering ? 'Soltando...' : 'Rendirse y soltar al Megalodón'}
                </button>
              )}
            </div>
          ) : phase === 'reeling' && activeSpecies ? (
            <div className="space-y-3">
              {/* Hooked fish header */}
              <div
                className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                  isMegalodonActive
                    ? 'border-red-500/70 bg-[#1B0508]'
                    : 'border-white/12 bg-black/30'
                }`}
              >
                <div className="min-w-0">
                  <span
                    className={`text-[10px] font-semibold ${
                      isMegalodonActive ? 'text-amber-300' : 'text-slate-300'
                    }`}
                  >
                    {isMegalodonActive ? 'Jefe Abismal · Extrema velocidad' : 'Enganchado en el sedal'}
                  </span>
                  <p className="text-sm font-bold text-white truncate">
                    {isMegalodonActive ? 'Megalodón Abismal' : '¿Qué habrá picado?'}
                    <span className="ml-2 text-[11px] font-semibold" style={{ color: activeSpecies.rarity === 'comun' ? '#CBD5E1' : activeSpecies.rarity === 'normal' ? '#6EE7B7' : activeSpecies.rarity === 'epico' ? '#C4B5FD' : '#FCD34D' }}>
                      · {activeSpecies.rarityLabel}
                    </span>
                  </p>
                </div>
                <div className="text-right shrink-0 pl-2">
                  <span className="block text-[10px] text-slate-300">Captura</span>
                  <p className={`font-mono-num text-base font-bold ${isMegalodonActive ? 'text-amber-300' : 'text-cyan-300'}`}>
                    {Math.round(progressUi)}%
                  </p>
                </div>
              </div>

              {/* Underwater photographic reeling chamber */}
              <div
                className={`relative flex items-stretch justify-center gap-5 overflow-hidden rounded-2xl border p-4 ${
                  isMegalodonActive ? 'border-red-500/80 animate-mega-glow' : 'border-white/18'
                }`}
              >
                <img
                  src={backdropSrc}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom scale-105 opacity-75"
                />
                <div
                  className={`pointer-events-none absolute inset-0 ${
                    isMegalodonActive
                      ? 'bg-gradient-to-b from-[#1B0609]/65 via-[#0F0A14]/72 to-[#030508]/92'
                      : 'bg-gradient-to-b from-[#073642]/55 via-[#04232E]/72 to-[#021218]/92'
                  }`}
                />
                {/* Sunlight caustic sheen */}
                <div className="pointer-events-none absolute top-0 inset-x-0 h-16 bg-gradient-to-b from-cyan-100/20 to-transparent animate-water-caustic" />
                {/* Rising realistic underwater bubbles */}
                <span className="pointer-events-none absolute bottom-2 left-8 h-2 w-2 rounded-full border border-white/40 bg-white/15 animate-fish-bubble" />
                <span
                  className="pointer-events-none absolute bottom-4 right-10 h-1.5 w-1.5 rounded-full border border-white/35 bg-white/10 animate-fish-bubble"
                  style={{ animationDelay: '1.1s' }}
                />
                <span
                  className="pointer-events-none absolute bottom-3 left-1/3 h-2.5 w-2.5 rounded-full border border-white/30 bg-white/10 animate-fish-bubble"
                  style={{ animationDelay: '2.2s' }}
                />
                <span
                  className="pointer-events-none absolute bottom-2 right-1/3 h-1.5 w-1.5 rounded-full border border-white/40 bg-white/15 animate-fish-bubble"
                  style={{ animationDelay: '3.1s' }}
                />

                {/* Water column track */}
                <div
                  className={`relative h-64 w-20 overflow-hidden rounded-xl border shadow-[inset_0_0_24px_rgba(0,0,0,0.65)] ${
                    isMegalodonActive
                      ? 'border-amber-300/65 bg-[#0D0305]/65'
                      : 'border-cyan-200/45 bg-[#021821]/60'
                  }`}
                >
                  {/* Depth tick marks */}
                  <div className="pointer-events-none absolute inset-y-3 left-0 flex flex-col justify-between opacity-30">
                    {[0, 1, 2, 3, 4].map((t) => (
                      <span key={t} className="block h-px w-2 bg-white" />
                    ))}
                  </div>

                  {/* Catch bar */}
                  <div
                    className={`absolute left-1 right-1 rounded-lg border transition-colors ${
                      insideUi
                        ? 'border-emerald-200 bg-emerald-400/75 shadow-[0_0_18px_rgba(52,211,153,0.75)]'
                        : isMegalodonActive
                          ? 'border-amber-300/70 bg-red-500/45'
                          : 'border-emerald-300/60 bg-emerald-500/40'
                    }`}
                    style={{
                      bottom: `${barPosUi}%`,
                      height: `${activeDifficulty?.barHeightPct ?? activeSpecies.difficulty.barHeightPct}%`,
                    }}
                  />

                  {/* Hyper-detailed swimming specimen */}
                  <div
                    className="pointer-events-none absolute left-1/2 -translate-x-1/2 translate-y-1/2 flex items-center justify-center drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]"
                    style={{ bottom: `${fishPosUi}%` }}
                  >
                    <FishIllustration
                      species={activeSpecies}
                      size={isMegalodonActive ? 68 : 56}
                    />
                  </div>
                </div>

                {/* Progress tension cylinder */}
                <div className="relative h-64 w-6 overflow-hidden rounded-full border border-white/25 bg-black/55 shadow-inner">
                  <div
                    className="absolute bottom-0 left-0 right-0 rounded-full transition-colors"
                    style={{
                      height: `${progressUi}%`,
                      background: isMegalodonActive
                        ? progressUi > 68
                          ? 'linear-gradient(to top, #15803D, #FACC15)'
                          : progressUi > 32
                            ? 'linear-gradient(to top, #C2410C, #FACC15)'
                            : 'linear-gradient(to top, #7F1D1D, #EF4444)'
                        : progressUi > 68
                          ? 'linear-gradient(to top, #047857, #34D399)'
                          : progressUi > 32
                            ? 'linear-gradient(to top, #B45309, #FBBF24)'
                            : 'linear-gradient(to top, #991B1B, #F87171)',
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
                className={`w-full rounded-xl py-4 text-sm font-bold text-white shadow-lg border touch-none active:scale-[0.99] transition ${
                  isMegalodonActive
                    ? 'border-amber-300/60 bg-gradient-to-r from-[#881316] via-[#15803D] to-[#881316]'
                    : 'border-emerald-300/35 bg-gradient-to-b from-[#16A34A] to-[#117336]'
                }`}
              >
                {isMegalodonActive
                  ? 'Mantén pulsado para domar al Megalodón'
                  : 'Mantén pulsado para subir el indicador'}
              </button>
              {isMegalodonActive && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-400/40 bg-red-950/60 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/60 disabled:opacity-50"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {surrendering ? 'Soltando...' : 'Rendirse y soltar al Megalodón'}
                </button>
              )}
            </div>
          ) : phase === 'caught' && rolled ? (
            <div className="space-y-3 text-center">
              <div
                className={`relative overflow-hidden rounded-2xl border ${
                  isCaughtMega ? 'border-amber-300/85 animate-mega-glow' : 'border-white/18'
                }`}
              >
                {/* Specimen showcase frame */}
                <div className="relative h-52 w-full overflow-hidden bg-[#061820]">
                  <img
                    src={caughtPhotoUrl ?? (isCaughtMega ? GAME_ASSETS.fishingAbyssBoss : GAME_ASSETS.fishingLakeDay)}
                    alt={rolled.species.name}
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover ${
                      caughtPhotoUrl ? 'object-center' : 'object-bottom opacity-60'
                    }`}
                  />
                  <div
                    className={`pointer-events-none absolute inset-0 ${
                      caughtPhotoUrl
                        ? 'bg-gradient-to-t from-[#06161C] via-transparent to-[#06161C]/60'
                        : 'bg-gradient-to-t from-[#06161C] via-[#041C24]/55 to-[#041820]/65'
                    }`}
                  />

                  {/* Vector hyper-realistic showcase when no photo exists for that species */}
                  {!caughtPhotoUrl && (
                    <div className="absolute inset-0 flex items-center justify-center pb-5 px-4">
                      <FishIllustration
                        species={rolled.species}
                        size={230}
                        className="drop-shadow-[0_14px_24px_rgba(0,0,0,0.8)]"
                      />
                    </div>
                  )}

                  {/* Top status caption */}
                  <div className="absolute top-3 inset-x-3 flex items-center justify-center gap-1.5 text-[11px] font-bold tracking-wide text-amber-200 drop-shadow">
                    <Trophy className="h-3.5 w-3.5" />
                    <span>
                      {rolled.practice
                        ? 'Captura de práctica'
                        : isCaughtMega
                          ? 'Jefe Abismal capturado'
                          : `Captura ${rolled.species.rarityLabel}`}
                    </span>
                  </div>

                  {/* Specimen title over measured scrim */}
                  <div className="absolute bottom-2.5 inset-x-4 text-left">
                    <h3 className="font-display text-2xl font-bold text-white leading-tight drop-shadow">
                      {rolled.species.name}
                    </h3>
                  </div>
                </div>

                {/* Details panel */}
                <div className="bg-[#06161C] p-3.5 text-left space-y-3">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {rolled.species.description}
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 pt-3">
                    <div>
                      <span className="block text-[10px] text-slate-400">Peso</span>
                      <span className="font-mono-num text-base font-bold text-white">
                        {formatFishWeight(rolled.weightGrams)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] text-slate-400">
                        {rolled.practice ? 'Modo' : 'Valor La Coracha'}
                      </span>
                      {rolled.practice ? (
                        <span className="font-mono-num text-sm font-bold text-amber-300">
                          Práctica (0 GZC)
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-end gap-1 font-mono-num text-base font-bold text-amber-300">
                          <Coins className="h-3.5 w-3.5" />
                          {rolled.valueGzc.toLocaleString('es-ES')} GZC
                        </span>
                      )}
                    </div>
                  </div>

                  {rolled.practice && (
                    <p className="text-[11px] text-amber-200/90 border-t border-amber-400/20 pt-2">
                      No se guarda en el cesto ni gasta equipo (límite diario hasta las 10:00 h).
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] py-3 text-sm font-bold text-white transition"
                >
                  {rolled.practice ? 'Salir' : 'Guardar en cesta'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCast()}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-bold text-white border transition ${
                    rolled.practice
                      ? 'border-amber-300/40 bg-amber-600 hover:bg-amber-500'
                      : 'border-cyan-300/30 bg-[#0E7490] hover:bg-[#1086A6]'
                  }`}
                >
                  <Sparkles className="h-4 w-4" />
                  {rolled.practice ? 'Seguir practicando' : 'Volver a lanzar'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <div className="rounded-2xl border border-red-400/35 bg-red-950/45 p-5">
                <p className="font-display text-xl font-bold text-white">
                  {surrenderedUi ? 'Te rendiste' : 'Se escapó'}
                </p>
                <p className="mt-1 text-xs text-red-200">{missReason}</p>
              </div>
              {isMegalodonActive && !surrenderedUi && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-400/40 bg-red-950/60 py-2.5 text-sm font-bold text-red-200 hover:bg-red-900/60 disabled:opacity-50"
                >
                  <Flag className="h-4 w-4" />
                  {surrendering ? 'Soltando...' : 'Rendirse (reiniciar racha y volver a pescar)'}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] py-3 text-sm font-bold text-white transition"
                >
                  Salir
                </button>
                <button
                  type="button"
                  onClick={() => void handleCast()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-300/30 bg-[#0E7490] hover:bg-[#1086A6] py-3 text-sm font-bold text-white transition"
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
