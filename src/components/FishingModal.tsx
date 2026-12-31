import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  AlertTriangle,
  Anchor,
  ArrowLeft,
  ArrowRight,
  Coins,
  Compass,
  Flag,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
  Waves,
  Wrench,
  X,
} from 'lucide-react';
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
  FishingLakeRemotePlayer,
  PlayerFishingGearState,
} from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { createStudioRenderer } from '../game/threeShared.ts';
import {
  LAKE_RADIUS,
  LAKE_SUN_DIR,
  createFishingLakeEnvironment,
  getLakeShoreRadius,
  sampleLakeWave,
} from '../game/fishingLake3D.ts';
import {
  buildPbrFishModel,
  createAmbientLakeFish,
  createLakeSplashSystem,
  type FishModel3D,
} from '../game/fishingFish3D.ts';
import { createFishingRig3D } from '../game/fishingGear3D.ts';
import { createRemoteLakeAnglersManager } from '../game/fishingRemote3D.ts';
import {
  getTensionSweetZone,
  rollTotalFatigueRounds,
  stepFishingFight,
  type FishBehavior,
} from '../game/fishingFightRules.ts';
import { createLakeRandomEventsManager } from '../game/fishingLakeEvents3D.ts';
import {
  createLakeEventSchedulerState,
  stepLakeEventScheduler,
  type LakeEventKind,
} from '../game/fishingRandomEvents.ts';
import { resolveFishingLakeMood } from '../game/fishingLakeMood.ts';
import {
  WORLD_DAY_CYCLE_MS,
  WORLD_TIME_EPOCH_MS,
  createWorldLightingState,
  evaluateWorldLighting,
  getSyncedNowMs,
  getWorldHourFloat,
} from '../shared/worldTime.ts';
import {
  evaluateWorldWeather,
  getWorldGameDayIndex,
  getWorldWeatherControl,
  subscribeWorldWeatherControl,
} from '../shared/worldWeather.ts';
import { SceneLoadingScreen } from './SceneLoadingScreen.tsx';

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

type FishingPhase =
  | 'idle'
  | 'charging'
  | 'flying'
  | 'waiting'
  | 'bite'
  | 'reeling'
  | 'caught'
  | 'escaped';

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
  shopOpen?: boolean;
  onNotify: (msg: string) => void;
  onSendWs?: (payload: Record<string, unknown>) => void;
  onSubscribeFishing?: (cb: (msg: Record<string, unknown>) => void) => () => void;
}

export function FishingModal({
  open,
  nearPier,
  fishingGear,
  onClose,
  onCatchSuccess,
  onGearStateSync,
  onOpenGearShop,
  shopOpen = false,
  onNotify,
  onSendWs,
  onSubscribeFishing,
}: FishingModalProps) {
  const gear = fishingGear ?? createDefaultFishingGearState();
  const equippedRodDef = FISHING_RODS_BY_SLUG.get(gear.equippedRodSlug) ?? FISHING_RODS[0];
  const equippedHookDef = FISHING_HOOKS_BY_SLUG.get(gear.equippedHookSlug) ?? FISHING_HOOKS[0];
  const equippedRodState = gear.rods.find((r) => r.slug === equippedRodDef.slug);
  const equippedHookState = gear.hooks.find((h) => h.slug === equippedHookDef.slug);
  const activeProbs = FISHING_RARITY_PROBS_BY_TIER[gear.effectiveTier] ?? FISHING_RARITY_PROBS_BY_TIER[1];

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<FishingPhase>('idle');
  const [rolled, setRolled] = useState<RolledCatchResponse | null>(null);
  const [missReason, setMissReason] = useState<string>('El pez rompió el sedal.');
  const [submitting, setSubmitting] = useState(false);
  const [surrendering, setSurrendering] = useState(false);
  const [surrenderedUi, setSurrenderedUi] = useState(false);
  const [fishRemaining, setFishRemaining] = useState<number>(FISH_DAILY_SELL_CAP);
  const [fishCapReady, setFishCapReady] = useState(false);
  const [showHint, setShowHint] = useState(true);
  const [showGearDrawer, setShowGearDrawer] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(35);
  const [loadingStage, setLoadingStage] = useState('Entrando al lago…');
  const [anglerCount, setAnglerCount] = useState(1);

  // Synced 60fps->~18fps HUD readouts for Power Cast & Multi-Round Fatigue Reel Fight
  const [powerUi, setPowerUi] = useState(0);
  const [perfectCastMsg, setPerfectCastMsg] = useState('');
  const [roundBannerMsg, setRoundBannerMsg] = useState('');
  const [tensionUi, setTensionUi] = useState(32);
  const [distanceUi, setDistanceUi] = useState(26);
  const [maxDistUi, setMaxDistUi] = useState(26);
  const [roundEnergyUi, setRoundEnergyUi] = useState(100);
  const [roundsDoneUi, setRoundsDoneUi] = useState(0);
  const [totalRoundsUi, setTotalRoundsUi] = useState(2);
  const [behaviorUi, setBehaviorUi] = useState<FishBehavior>('dart_left');
  const [counterBonusUi, setCounterBonusUi] = useState(false);
  const [overReelingUi, setOverReelingUi] = useState(false);
  const [lakeEventUi, setLakeEventUi] = useState<{ kind: LakeEventKind | null; opacity: number }>({
    kind: null,
    opacity: 0,
  });

  const isCapDone = fishRemaining <= 0;
  const isPracticeMode = isCapDone || fishCapReady;

  // Mutable 3D engine state refs (zero React re-renders per frame!)
  const phaseRef = useRef<FishingPhase>('idle');
  phaseRef.current = phase;
  const rodTierRef = useRef(equippedRodDef.tier);
  rodTierRef.current = equippedRodDef.tier;
  const hookTierRef = useRef(equippedHookDef.tier);
  hookTierRef.current = equippedHookDef.tier;
  const onSendWsRef = useRef(onSendWs);
  onSendWsRef.current = onSendWs;
  const onSubscribeFishingRef = useRef(onSubscribeFishing);
  onSubscribeFishingRef.current = onSubscribeFishing;
  const rolledRef = useRef<RolledCatchResponse | null>(null);
  const activeTokenRef = useRef<string | null>(null);
  const lastTokenRef = useRef<string | null>(null);
  const biteTimerRef = useRef<number | null>(null);
  const biteExpireRef = useRef<number | null>(null);
  const nibbleTimerRef = useRef<number | null>(null);

  const simRef = useRef({
    boatX: 0,
    boatZ: 0,
    boatYaw: 0,
    slotIndex: 0,
    userLooked: false,
    yaw: 0, // 360° free look horizontal angle
    prevYaw: 0,
    yawVel: 0,
    castWhipAt: 0,
    lastSyncEmit: 0,
    lastSyncedPhase: 'idle' as FishingPhase,
    lastRodBendX: 0,
    lastRodBendDown: 0,
    lastReelingAnim: false,
    pitch: -0.14, // gentle view looking out over boat bow & lake
    chargeHeld: false,
    chargeVal: 0, // 0..1
    chargeDir: 1,
    castWhip: 0,
    lastCastPower: 0.65,
    perfectBonus: false,
    flyTime: 0,
    flyDur: 0.85,
    flyStart: new THREE.Vector3(),
    flyTarget: new THREE.Vector3(),
    bobberPos: new THREE.Vector3(0, 0, -14),
    hookPos: new THREE.Vector3(0, -1.2, -14),
    nibbleDip: 0,
    bitePlunge: 0,
    // Sea-of-Thieves Multi-Round Fatigue Fight state!
    reelHeld: false,
    pullLeft: false,
    pullRight: false,
    fishDist: 26,
    fishMaxDist: 26,
    segmentTargetDist: 14,
    fishAngleOffset: 0, // radians offset around cast direction
    tension: 36, // 0..100 (100 = visible SNAP, 0 too long = SLIP!)
    slackTime: 0,
    roundEnergy: 100, // 100 -> 0 ONLY by pulling strictly OPPOSITE direction to tire fish!
    roundsCompleted: 0,
    totalRounds: 2,
    lastDartDir: 'dart_left' as 'dart_left' | 'dart_right',
    tiredTimer: 0,
    behavior: 'dart_left' as FishBehavior,
    behaviorTimer: 1.5,
    jumpArc: 0,
    jumpActive: false,
    fishSideVel: 0,
    bossAmt: 0,
    camShake: 0,
    resolvingOutcome: false,
    pendingSnapMsg: null as string | null,
    pendingSnapTimer: 0,
    snapBannerTimer: 0,
    hookedSpecies: null as FishSpeciesDef | null,
    hookedDiff: null as EffectiveFishingDifficulty | null,
    caughtSpecies: null as FishSpeciesDef | null,
    diffTickAccum: 0,
    reelSoundAccum: 0,
    hudSyncAccum: 0,
    splashRippleAccum: 0,
  });

  const sceneCallbacksRef = useRef({
    spawnHookedFish: (_species: FishSpeciesDef) => {},
    spawnCaughtFish: (_species: FishSpeciesDef) => {},
    clearSpecialFish: () => {},
    triggerSplash: (_x: number, _z: number, _amp?: number, _particles?: number, _sync?: boolean) => {},
    triggerLineSnap: (_breakPoint?: THREE.Vector3) => {},
  });

  const clearTimers = useCallback(() => {
    if (biteTimerRef.current !== null) {
      window.clearTimeout(biteTimerRef.current);
      biteTimerRef.current = null;
    }
    if (biteExpireRef.current !== null) {
      window.clearTimeout(biteExpireRef.current);
      biteExpireRef.current = null;
    }
    if (nibbleTimerRef.current !== null) {
      window.clearTimeout(nibbleTimerRef.current);
      nibbleTimerRef.current = null;
    }
    simRef.current.chargeHeld = false;
    simRef.current.reelHeld = false;
    simRef.current.pullLeft = false;
    simRef.current.pullRight = false;
  }, []);

  // Load daily sell cap whenever modal opens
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
      clearTimers();
      setPhase('idle');
      setRolled(null);
      rolledRef.current = null;
      lastTokenRef.current = null;
      setSurrenderedUi(false);
      setSurrendering(false);
      setShowGearDrawer(false);
      setPerfectCastMsg('');
      setRoundBannerMsg('');
      simRef.current.bossAmt = 0;
      simRef.current.hookedSpecies = null;
      simRef.current.caughtSpecies = null;
      simRef.current.resolvingOutcome = false;
      simRef.current.pendingSnapMsg = null;
      simRef.current.pendingSnapTimer = 0;
      simRef.current.snapBannerTimer = 0;
      sceneCallbacksRef.current.clearSpecialFish();
    }
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [open, clearTimers]);

  // Refresh daily sell cap right after closing the in-lake La Coracha shop overlay
  const prevShopOpenRef = useRef(shopOpen);
  useEffect(() => {
    const wasOpen = prevShopOpenRef.current;
    prevShopOpenRef.current = shopOpen;
    if (!open || !wasOpen || shopOpen) return;
    let cancelled = false;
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
    return () => {
      cancelled = true;
    };
  }, [open, shopOpen]);

  const finishMiss = useCallback(
    (reason: string) => {
      clearTimers();
      const token = activeTokenRef.current;
      activeTokenRef.current = null;
      simRef.current.hookedSpecies = null;
      simRef.current.caughtSpecies = null;
      simRef.current.bossAmt = 0;
      simRef.current.resolvingOutcome = false;
      simRef.current.pendingSnapMsg = null;
      simRef.current.pendingSnapTimer = 0;
      sceneCallbacksRef.current.clearSpecialFish();
      sfx.fishEscape();
      setRoundBannerMsg('');
      setOverReelingUi(false);
      setCounterBonusUi(false);
      setSurrenderedUi(false);
      setMissReason(reason);
      setPhase('escaped');
      if (token) {
        void postJson('/api/fishing/miss', { token }).catch(() => {});
      }
    },
    [clearTimers],
  );

  const finishCaught = useCallback(async () => {
    clearTimers();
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
      if (typeof res.capReadyToSell === 'boolean') setFishCapReady(res.capReadyToSell);
      if (typeof res.remaining === 'number') setFishRemaining(Math.max(0, res.remaining));
      else if (isPractice) setFishRemaining(0);

      if (caughtMegalodon) sfx.megalodonCatch();
      else if (species.rarity === 'legendario' || species.rarity === 'epico') sfx.legendary();
      else sfx.fishCatch();

      simRef.current.hookedSpecies = null;
      simRef.current.caughtSpecies = species;
      sceneCallbacksRef.current.spawnCaughtFish(species);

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
      setMissReason('Se soltó del anzuelo justo al lado del barco.');
      setPhase('escaped');
      sceneCallbacksRef.current.clearSpecialFish();
    } finally {
      simRef.current.resolvingOutcome = false;
      setRoundBannerMsg('');
      setOverReelingUi(false);
      setCounterBonusUi(false);
      setSubmitting(false);
    }
  }, [clearTimers, onCatchSuccess, onNotify]);

  const handleSurrenderMegalodon = useCallback(async (stayIdle = false) => {
    if (surrendering) return;
    clearTimers();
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
      if (res.fishingGear) onGearStateSync?.(res.fishingGear);
      simRef.current.bossAmt = 0;
      simRef.current.hookedSpecies = null;
      simRef.current.caughtSpecies = null;
      sceneCallbacksRef.current.clearSpecialFish();
      sfx.fishEscape();
      if (stayIdle) {
        setRolled(null);
        rolledRef.current = null;
        lastTokenRef.current = null;
        setSurrenderedUi(false);
        setPhase('idle');
      } else {
        setSurrenderedUi(true);
        setMissReason('Te rendiste y soltaste al Megalodón Abismal. La racha se reinicia y ya puedes pescar normalmente.');
        setPhase('escaped');
      }
      onNotify('Te rendiste frente al Megalodón. Puedes volver a pescar normalmente.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudo cancelar el encuentro');
    } finally {
      setSurrendering(false);
    }
  }, [surrendering, clearTimers, onGearStateSync, onNotify]);

  // Ref wrappers so the Three.js loop always calls the freshest callbacks without tearing down WebGL!
  const finishMissRef = useRef(finishMiss);
  finishMissRef.current = finishMiss;
  const finishCaughtRef = useRef(finishCaught);
  finishCaughtRef.current = finishCaught;

  // Launch parabolic cast along the player's current 360° aim direction & charged power!
  const releaseCast = useCallback(async () => {
    const sim = simRef.current;
    if (phaseRef.current !== 'charging' || !nearPier || submitting) return;
    sim.chargeHeld = false;
    const pwr = Math.max(0.18, sim.chargeVal);
    sim.lastCastPower = pwr;
    const isSweetSpot = pwr >= 0.72 && pwr <= 0.88;
    sim.perfectBonus = isSweetSpot;
    setPerfectCastMsg(isSweetSpot ? '¡Lance Perfecto!' : pwr > 0.9 ? '¡Lance Lejano!' : '');
    window.setTimeout(() => setPerfectCastMsg(''), 1400);

    sim.castWhip = 1.0;
    sim.castWhipAt = Date.now();
    const castDist = 9 + pwr * 31; // 9m .. 40m (clamped inside curved shore!)
    const dirX = -Math.sin(sim.yaw);
    const dirZ = -Math.cos(sim.yaw);
    const seatX = sim.boatX + Math.sin(sim.boatYaw) * 0.35;
    const seatZ = sim.boatZ + Math.cos(sim.boatYaw) * 0.35;
    let targetX = seatX + dirX * castDist;
    let targetZ = seatZ + dirZ * castDist;
    const shoreLimit = getLakeShoreRadius(targetX, targetZ) - 2.6;
    const targetDistFromCenter = Math.hypot(targetX, targetZ);
    if (targetDistFromCenter > shoreLimit && targetDistFromCenter > 0.001) {
      const clampScale = shoreLimit / targetDistFromCenter;
      targetX *= clampScale;
      targetZ *= clampScale;
    }
    const clampedCastDist = Math.max(6, Math.hypot(targetX - sim.boatX, targetZ - sim.boatZ));
    sim.flyStart.set(seatX + dirX * 1.4, 2.2, seatZ + dirZ * 1.4);
    sim.flyTarget.set(targetX, 0.0, targetZ);
    sim.flyTime = 0;
    sim.flyDur = 0.55 + pwr * 0.45;
    sim.bobberPos.copy(sim.flyStart);
    sim.hookPos.copy(sim.flyStart);
    sim.nibbleDip = 0;
    sim.bitePlunge = 0;
    sim.fishMaxDist = clampedCastDist;
    sim.fishDist = clampedCastDist;
    sim.fishAngleOffset = 0;
    setMaxDistUi(Math.round(clampedCastDist));
    setDistanceUi(Math.round(clampedCastDist));
    setShowHint(false);
    setPhase('flying');
    sfx.waterCast();

    try {
      const started = await postJson<RolledCatchResponse>('/api/fishing/start');
      activeTokenRef.current = started.token;
      lastTokenRef.current = started.token;
      rolledRef.current = started;
      setRolled(started);
      if (started.practice) setFishRemaining(0);
      else if (typeof started.remaining === 'number') setFishRemaining(Math.max(0, started.remaining));

      if (started.fishingGear) onGearStateSync?.(started.fishingGear);
      if (started.brokeRodName && started.ranOutHooksName) {
        onNotify(`Se rompió tu ${started.brokeRodName} y agotaste los ${started.ranOutHooksName}. Pasas al equipo básico.`);
      } else if (started.brokeRodName) {
        onNotify(`¡Último lance con ${started.brokeRodName}! Pasas a la Caña de Bambú.`);
      } else if (started.ranOutHooksName) {
        onNotify(`Agotaste tus ${started.ranOutHooksName}. Pasas al Anzuelo de Hierro.`);
      }

      const isBossRoll = Boolean(started.isMegalodon) || started.species.slug === MEGALODON_SLUG;
      if (isBossRoll) sim.bossAmt = 1;

      const waitBase = isBossRoll ? 2200 + Math.random() * 1400 : 1800 + Math.random() * 2400;
      const waitMs = isSweetSpot ? waitBase * 0.72 : waitBase;

      // Schedule a subtle anticipatory nibble before the real bite!
      nibbleTimerRef.current = window.setTimeout(() => {
        if (phaseRef.current === 'waiting') {
          simRef.current.nibbleDip = 0.28;
          sceneCallbacksRef.current.triggerSplash(simRef.current.bobberPos.x, simRef.current.bobberPos.z, 0.45, 5, true);
        }
      }, waitMs * 0.52);

      biteTimerRef.current = window.setTimeout(() => {
        if (phaseRef.current !== 'waiting' && phaseRef.current !== 'flying') return;
        simRef.current.bitePlunge = 1.0;
        simRef.current.camShake = isBossRoll ? 0.55 : 0.24;
        sceneCallbacksRef.current.triggerSplash(
          simRef.current.bobberPos.x,
          simRef.current.bobberPos.z,
          isBossRoll ? 2.2 : 1.35,
          isBossRoll ? 24 : 14,
          true,
        );
        if (isBossRoll) sfx.megalodonAlert();
        else sfx.waterBite();

        setPhase('bite');
        biteExpireRef.current = window.setTimeout(() => {
          finishMissRef.current(
            isBossRoll
              ? 'El Megalodón Abismal se sumergió en la fosa. Aún acecha en tu próximo lance.'
              : 'Tardaste demasiado en clavar el anzuelo cuando picó.',
          );
        }, isBossRoll ? 1750 : 1450);
      }, waitMs);
    } catch (e) {
      clearTimers();
      sim.bossAmt = 0;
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
  }, [nearPier, submitting, clearTimers, onGearStateSync, onNotify]);

  const startChargingCast = useCallback(() => {
    if (!nearPier || submitting) return;
    if (isPracticeMode) {
      onNotify(
        fishCapReady
          ? `Ya tienes suficientes peces para llegar a ${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC. Véndelos en La Coracha antes de volver a pescar.`
          : `Cupo diario de pesca completado (${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). Vuelve mañana a las 10:00.`,
      );
      return;
    }
    if (phaseRef.current !== 'idle' && phaseRef.current !== 'caught' && phaseRef.current !== 'escaped') return;
    clearTimers();
    sceneCallbacksRef.current.clearSpecialFish();
    setRolled(null);
    rolledRef.current = null;
    setSurrenderedUi(false);
    setShowGearDrawer(false);
    setShowHint(false);
    const sim = simRef.current;
    sim.bossAmt = 0;
    sim.caughtSpecies = null;
    sim.chargeVal = 0.08;
    sim.chargeDir = 1;
    sim.chargeHeld = true;
    setPowerUi(8);
    setPhase('charging');
  }, [nearPier, submitting, isPracticeMode, fishCapReady, clearTimers, onNotify]);

  const handleHookBite = useCallback(() => {
    const cur = rolledRef.current;
    if (phaseRef.current !== 'bite' || !cur) return;
    if (biteExpireRef.current !== null) {
      window.clearTimeout(biteExpireRef.current);
      biteExpireRef.current = null;
    }
    const diff =
      cur.effectiveDifficulty ??
      computeEffectiveFishingDifficulty(
        cur.species,
        cur.usedRodSlug ?? gear.equippedRodSlug,
        cur.usedHookSlug ?? gear.equippedHookSlug,
      );
    const sim = simRef.current;
    const totalRounds = rollTotalFatigueRounds(cur.species);
    const startDir: FishBehavior = Math.random() < 0.5 ? 'dart_left' : 'dart_right';
    const usableSpan = Math.max(8, sim.fishMaxDist - 2.2);
    sim.hookedSpecies = cur.species;
    sim.hookedDiff = diff;
    sim.tension = 36;
    sim.slackTime = 0;
    sim.roundEnergy = 100;
    sim.roundsCompleted = 0;
    sim.totalRounds = totalRounds;
    sim.lastDartDir = startDir;
    sim.segmentTargetDist = Math.max(2.2, sim.fishMaxDist - usableSpan / totalRounds);
    sim.tiredTimer = 0;
    sim.behavior = startDir;
    sim.behaviorTimer = 1.35 + Math.random() * 0.55;
    sim.jumpActive = false;
    sim.jumpArc = 0;
    sim.castWhip = 0.65;
    sim.camShake = cur.isMegalodon ? 0.6 : 0.3;
    sim.resolvingOutcome = false;
    sim.pendingSnapMsg = null;
    sim.pendingSnapTimer = 0;
    sim.snapBannerTimer = 0;
    sim.reelHeld = false;
    sim.pullLeft = false;
    sim.pullRight = false;

    sceneCallbacksRef.current.spawnHookedFish(cur.species);
    sceneCallbacksRef.current.triggerSplash(sim.bobberPos.x, sim.bobberPos.z, cur.isMegalodon ? 2.4 : 1.5, 18, true);
    sfx.tap();

    setTensionUi(36);
    setRoundEnergyUi(100);
    setRoundsDoneUi(0);
    setTotalRoundsUi(totalRounds);
    setBehaviorUi(startDir);
    setCounterBonusUi(false);
    setOverReelingUi(false);
    setRoundBannerMsg(`¡Cánsalo ${totalRounds} veces!`);
    sim.snapBannerTimer = 1.6;
    setPhase('reeling');
  }, [gear.equippedRodSlug, gear.equippedHookSlug]);

  // Keyboard shortcuts (Space: charge/release cast, strike, hold reel | A/D or Arrows: counter-pull rod | Esc: close Equipo drawer)
  useEffect(() => {
    if (!open || shopOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showGearDrawer) {
          e.preventDefault();
          setShowGearDrawer(false);
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        if (phaseRef.current === 'idle' || phaseRef.current === 'caught' || phaseRef.current === 'escaped') {
          startChargingCast();
        } else if (phaseRef.current === 'bite') {
          handleHookBite();
        } else if (phaseRef.current === 'reeling') {
          simRef.current.reelHeld = true;
        }
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        if (phaseRef.current === 'reeling') simRef.current.pullLeft = true;
        else simRef.current.yaw += 0.08;
      } else if (k === 'd' || e.key === 'ArrowRight') {
        if (phaseRef.current === 'reeling') simRef.current.pullRight = true;
        else simRef.current.yaw -= 0.08;
      } else if (k === 'w' || e.key === 'ArrowUp') {
        if (phaseRef.current === 'reeling') simRef.current.reelHeld = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        if (phaseRef.current === 'charging') void releaseCast();
        simRef.current.reelHeld = false;
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        simRef.current.pullLeft = false;
      } else if (k === 'd' || e.key === 'ArrowRight') {
        simRef.current.pullRight = false;
      } else if (k === 'w' || e.key === 'ArrowUp') {
        simRef.current.reelHeld = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [open, shopOpen, showGearDrawer, startChargingCast, releaseCast, handleHookBite]);

  // Mount & run full 360° Ray-Traced-Look Three.js Pine Lake scene!
  useEffect(() => {
    if (!open || !nearPier) {
      setSceneReady(false);
      return;
    }
    const mount = mountRef.current;
    if (!mount) return;

    setSceneReady(false);
    setLoadingProgress(48);
    setLoadingStage('Entrando al lago…');
    setAnglerCount(1);
    simRef.current.boatX = 0;
    simRef.current.boatZ = 0;
    simRef.current.boatYaw = 0;
    simRef.current.slotIndex = 0;
    simRef.current.userLooked = false;
    simRef.current.lastSyncEmit = 0;
    simRef.current.lastSyncedPhase = 'idle';

    let destroyed = false;
    let bootRafId: number | null = null;
    let sceneCleanup: (() => void) | null = null;

    const initScene = () => {
      if (destroyed) return;
      const studio = createStudioRenderer(mount);
      const { renderer, isSoftwareGl, envMap, maxAnisotropy } = studio;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde2ec);
    scene.fog = new THREE.FogExp2(0xcde2ec, 0.0085);
    scene.environment = envMap;

    const rect = mount.getBoundingClientRect();
    const initW = Math.max(320, rect.width || window.innerWidth);
    const initH = Math.max(260, rect.height || window.innerHeight);
    const getFovForAspect = (aspect: number) => (aspect < 0.85 ? 72 : 56);
    const camera = new THREE.PerspectiveCamera(getFovForAspect(initW / initH), initW / initH, 0.1, 420);
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    // Multi-Bounce Global Illumination (GI) Lighting Rig:
    // 1. Sky/Lake bounce HemisphereLight
    const hemi = new THREE.HemisphereLight(0xbbe6ff, 0x456b4e, 1.05);
    scene.add(hemi);
    // 2. Warm daytime sunlight casting crisp PCFSoft shadows
    const sun = new THREE.DirectionalLight(0xfff1cc, 2.75);
    sun.position.copy(LAKE_SUN_DIR).multiplyScalar(85);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 175;
      const d = 46;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.025;
    }
    scene.add(sun);
    // 3. Subtle GI emerald-turquoise upward bounce light from sunlit lake water onto the wooden boat!
    const bounceLight = new THREE.DirectionalLight(0x6ee7d4, 0.45);
    bounceLight.position.set(-14, -6, 12);
    scene.add(bounceLight);

    // Build Daytime Pine Lake, Boat, Ambient Fish, Splashes & First-Person PBR Rod/Hands Rig
    const lake = createFishingLakeEnvironment(isSoftwareGl, maxAnisotropy);
    scene.add(lake.group);

    // Sync initial lake atmosphere (day / rain / night with fireflies) with live world clock & weather!
    const worldLighting = createWorldLightingState();
    let weatherControl = getWorldWeatherControl();
    const unsubWeather = subscribeWorldWeatherControl(() => {
      weatherControl = getWorldWeatherControl();
    });
    const sampleLakeWorldMood = () => {
      const syncedNowMs = getSyncedNowMs();
      const hourFloat = getWorldHourFloat(syncedNowMs);
      evaluateWorldLighting(hourFloat, worldLighting);
      const gameDayIdx = getWorldGameDayIndex(syncedNowMs, WORLD_TIME_EPOCH_MS, WORLD_DAY_CYCLE_MS);
      const weather = evaluateWorldWeather(weatherControl, gameDayIdx, hourFloat, syncedNowMs);
      const mood = resolveFishingLakeMood({
        rainIntensity: weather.rainIntensity,
        weatherPhase: weather.phase,
        lampFactor: worldLighting.lampFactor,
      });
      return { mood, rainIntensity: weather.rainIntensity };
    };
    const initWorldMood = sampleLakeWorldMood();
    lake.applyLakeMoodInstant(initWorldMood.mood, initWorldMood.rainIntensity);

    const splashes = createLakeSplashSystem(scene, lake.splashTex);
    const ambientFish = createAmbientLakeFish(scene, maxAnisotropy, (sx, sz, amp) => {
      lake.addRipple(sx, sz, amp);
      splashes.emit(_tmpSplash.set(sx, 0.12, sz), 8, 2.2, 3.6, 0.36, 0.5);
    });

    const remoteAnglers = createRemoteLakeAnglersManager(
      scene,
      lake.boatAssets,
      isSoftwareGl,
      maxAnisotropy,
      (boats) => lake.setRemoteBoats(boats),
    );

    const eventsMgr = createLakeRandomEventsManager(scene, maxAnisotropy, isSoftwareGl, {
      addRipple: (rx, rz, amp) => lake.addRipple(rx, rz, amp),
      emitSplash: (sx, sy, sz, count, spread, upSpeed, size, life) => {
        splashes.emit(_tmpSplash.set(sx, sy, sz), count, spread, upSpeed, size, life);
      },
    });
    const eventStorage = (() => {
      try { return window.localStorage; } catch { return null; }
    })();
    const eventSched = createLakeEventSchedulerState(eventStorage);
    let lastVigKind: LakeEventKind | null = null;
    let lastVigOpacity = 0;

    const clampToLakeWater = (x: number, z: number): [number, number] => {
      const sr = getLakeShoreRadius(x, z) - 2.6;
      const d = Math.hypot(x, z);
      if (d > sr && d > 0.001) {
        const s = sr / d;
        return [x * s, z * s];
      }
      return [x, z];
    };

    // Subscribe to live multiplayer lake events & announce our arrival
    const unsubFishing = onSubscribeFishingRef.current?.((msg) => {
      if (destroyed) return;
      if (msg.type === 'fishing:presence_init') {
        const self = msg.self as FishingLakeRemotePlayer | undefined;
        if (self && typeof self.boatX === 'number' && typeof self.boatZ === 'number') {
          const s = simRef.current;
          s.slotIndex = self.slotIndex;
          s.boatX = self.boatX;
          s.boatZ = self.boatZ;
          s.boatYaw = self.boatYaw;
          lake.setBoatAnchor(self.boatX, self.boatZ, self.boatYaw);
          if (!s.userLooked && phaseRef.current === 'idle') {
            s.yaw = self.boatYaw;
            s.prevYaw = self.boatYaw;
          }
        }
        if (Array.isArray(msg.players)) {
          remoteAnglers.setAll(msg.players as FishingLakeRemotePlayer[]);
          setAnglerCount(1 + remoteAnglers.getCount());
        }
      } else if (msg.type === 'fishing:player_joined' && msg.player) {
        remoteAnglers.upsert(msg.player as FishingLakeRemotePlayer);
        setAnglerCount(1 + remoteAnglers.getCount());
      } else if (msg.type === 'fishing:player_updated' && msg.player) {
        remoteAnglers.upsert(msg.player as FishingLakeRemotePlayer);
      } else if (msg.type === 'fishing:player_left' && typeof msg.uid === 'string') {
        remoteAnglers.remove(msg.uid);
        setAnglerCount(1 + remoteAnglers.getCount());
      } else if (
        msg.type === 'fishing:splash' &&
        typeof msg.x === 'number' &&
        typeof msg.z === 'number'
      ) {
        const amp = typeof msg.amp === 'number' ? msg.amp : 1.0;
        const pCount = typeof msg.particles === 'number' ? msg.particles : 12;
        lake.addRipple(msg.x, msg.z, amp);
        if (pCount > 0) {
          splashes.emit(_tmpSplash.set(msg.x, 0.14, msg.z), pCount, 2.5 + amp, 4.0 + amp * 1.2, 0.4, 0.55);
        }
      }
    });

    onSendWsRef.current?.({
      type: 'fishing:enter',
      rodTier: rodTierRef.current,
      hookTier: hookTierRef.current,
    });

    const rig = createFishingRig3D(scene, camera, maxAnisotropy, rodTierRef.current, hookTierRef.current);

    // 3D Target Reticle Ring hovering gently on the water where the cast will land!
    const targetRingGeo = new THREE.RingGeometry(0.55, 0.85, 28);
    targetRingGeo.rotateX(-Math.PI / 2);
    const targetRingMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const targetRing = new THREE.Mesh(targetRingGeo, targetRingMat);
    scene.add(targetRing);

    // Special Hooked / Caught 3D PBR Fish Instance Manager
    let hookedModel: FishModel3D | null = null;
    let caughtModel: FishModel3D | null = null;
    const clearSpecialFish = () => {
      if (hookedModel) {
        scene.remove(hookedModel.group);
        hookedModel.dispose();
        hookedModel = null;
      }
      if (caughtModel) {
        camera.remove(caughtModel.group);
        caughtModel.dispose();
        caughtModel = null;
      }
    };
    sceneCallbacksRef.current = {
      spawnHookedFish: (sp) => {
        clearSpecialFish();
        hookedModel = buildPbrFishModel(sp, maxAnisotropy, sp.slug === MEGALODON_SLUG ? 1.15 : 1.35);
        scene.add(hookedModel.group);
      },
      spawnCaughtFish: (sp) => {
        clearSpecialFish();
        const isMega = sp.slug === MEGALODON_SLUG;
        caughtModel = buildPbrFishModel(sp, maxAnisotropy, 1.0);
        // Auto-normalize visual showcase size so head, dorsals, pectorals & tail fit inside frame cleanly!
        const targetSpan = isMega ? 1.15 : 0.92;
        const normScale = targetSpan / Math.max(0.6, caughtModel.length);
        caughtModel.group.scale.setScalar(normScale);
        caughtModel.group.position.set(0, 0.22, -2.0);
        caughtModel.group.rotation.set(0.06, Math.PI * 0.48, 0.02);
        camera.add(caughtModel.group);
      },
      clearSpecialFish,
      triggerSplash: (sx, sz, amp = 1.1, pCount = 12, sync = false) => {
        lake.addRipple(sx, sz, amp);
        splashes.emit(_tmpSplash.set(sx, 0.14, sz), pCount, 2.8 + amp, 4.2 + amp * 1.4, 0.42, 0.58);
        if (sync) {
          onSendWsRef.current?.({ type: 'fishing:splash', x: sx, z: sz, amp, particles: pCount });
        }
      },
      triggerLineSnap: (breakPoint?: THREE.Vector3) => {
        rig.triggerLineSnap(breakPoint);
      },
    };

    // Post-Processing Composer (Bloom + Subtle Optical Depth of Field + ACES HDR OutputPass) on GPU!
    let composer: EffectComposer | null = null;
    let bokehPass: BokehPass | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      // Pre-warm shaders before first frame so spawning hooked/caught PBR fish stays smooth
      renderer.compile(scene, camera);
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.22, 0.45, 0.92);
      composer.addPass(bloomPass);
      bokehPass = new BokehPass(scene, camera, {
        focus: 18.0,
        aperture: 0.00014,
        maxblur: 0.0028,
      });
      composer.addPass(bokehPass);
      composer.addPass(new OutputPass());
    }

    // 360° Free-Look Mouse & Touch Drag Controls
    let lookDragging = false;
    let lastPx = 0;
    let lastPy = 0;
    const onPointerDown = (e: PointerEvent) => {
      lookDragging = true;
      lastPx = e.clientX;
      lastPy = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!lookDragging) return;
      const dx = e.clientX - lastPx;
      const dy = e.clientY - lastPy;
      lastPx = e.clientX;
      lastPy = e.clientY;
      simRef.current.userLooked = true;
      simRef.current.yaw -= dx * 0.0052;
      simRef.current.pitch = THREE.MathUtils.clamp(simRef.current.pitch - dy * 0.0042, -0.58, 0.62);
      if (Math.abs(dx) > 4) setShowHint(false);
    };
    const onPointerEnd = () => {
      lookDragging = false;
    };

    const onResize = () => {
      const r = mount.getBoundingClientRect();
      const w = Math.max(320, r.width || window.innerWidth);
      const h = Math.max(260, r.height || window.innerHeight);
      camera.aspect = w / h;
      camera.fov = getFovForAspect(w / h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(w, h);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('resize', onResize);

    const _tmpSplash = new THREE.Vector3();
    const _bossFog = new THREE.Color(0x281014);
    const _focusTarget = new THREE.Vector3();
    let rafId: number | null = null;
    let swTimerId: number | null = null;
    let elapsed = 0;
    let lastNow = performance.now();

    const tick = () => {
      if (destroyed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;

      const sim = simRef.current;
      const curPhase = phaseRef.current;

      // Decay whip & shake impulses
      sim.castWhip = Math.max(0, sim.castWhip - dt * 3.4);
      sim.camShake = Math.max(0, sim.camShake - dt * 2.4);
      sim.nibbleDip = Math.max(0, sim.nibbleDip - dt * 1.4);

      // Update boss atmosphere + daily rare lake event mood smoothly
      const targetBoss = (curPhase === 'waiting' || curPhase === 'bite' || curPhase === 'reeling') && rolledRef.current?.isMegalodon ? 1 : 0;
      sim.bossAmt = THREE.MathUtils.lerp(sim.bossAmt, targetBoss, Math.min(1, dt * 1.8));
      lake.setBossAtmosphere(sim.bossAmt);
      const curWorldMood = sampleLakeWorldMood();
      lake.setLakeMood(curWorldMood.mood, curWorldMood.rainIntensity);

      const canTriggerEvent = curPhase !== 'caught' && sim.bossAmt < 0.2;
      const evStep = stepLakeEventScheduler(eventSched, elapsed, canTriggerEvent, eventStorage);
      if (evStep.triggeredKind) {
        eventsMgr.trigger(evStep.triggeredKind, sim.boatX, sim.boatZ, sim.yaw, elapsed);
        if (evStep.triggeredKind === 'tentacles') sfx.lakeTentacles();
        else if (evStep.triggeredKind === 'nessie') sfx.lakeNessie();
        else sfx.lakeSlenderman();
      }
      eventsMgr.update(dt, elapsed, sim.boatX, sim.boatZ, sim.yaw, sim.bossAmt);
      const evAtm = eventsMgr.getAtmosphereOverlay();
      const activeEvKind = eventsMgr.getActiveKind();

      const moodLight = lake.getMoodLighting();
      const fogObj = scene.fog as THREE.FogExp2;
      fogObj.color.copy(moodLight.fogColor).lerp(_bossFog, sim.bossAmt);
      if (evAtm.strength > 0.001) {
        fogObj.color.lerp(evAtm.fogColor, evAtm.strength * (1 - sim.bossAmt));
      }
      fogObj.density = moodLight.fogDensity + evAtm.fogDensityBoost * (1 - sim.bossAmt);
      scene.background = fogObj.color;
      sun.position.copy(moodLight.sunDir).multiplyScalar(85);
      sun.color.copy(moodLight.sunColor);
      sun.intensity = THREE.MathUtils.lerp(moodLight.sunIntensity, 1.15, sim.bossAmt) * evAtm.sunIntensityMul;
      hemi.color.copy(moodLight.hemiSkyColor);
      hemi.groundColor.copy(moodLight.hemiGroundColor);
      hemi.intensity = THREE.MathUtils.lerp(moodLight.hemiIntensity, 0.45, sim.bossAmt) * evAtm.hemiIntensityMul;
      bounceLight.color.copy(moodLight.bounceColor);
      bounceLight.intensity = moodLight.bounceIntensity;
      scene.environmentIntensity = moodLight.envIntensity;
      renderer.toneMappingExposure = moodLight.exposure;

      if (activeEvKind !== lastVigKind || Math.abs(evAtm.vignetteOpacity - lastVigOpacity) > 0.04) {
        lastVigKind = activeEvKind;
        lastVigOpacity = evAtm.vignetteOpacity;
        setLakeEventUi({ kind: activeEvKind, opacity: evAtm.vignetteOpacity });
      }

      // Track yaw velocity for realistic pendulum swing on dangling PBR bobber & hook!
      const rawYawVel = (sim.yaw - sim.prevYaw) / Math.max(0.001, dt);
      sim.yawVel = THREE.MathUtils.lerp(sim.yawVel, THREE.MathUtils.clamp(rawYawVel, -4.5, 4.5), Math.min(1, dt * 10));
      sim.prevYaw = sim.yaw;

      // Decay short round banner timer cleanly without spawning timeouts
      if (sim.snapBannerTimer > 0) {
        sim.snapBannerTimer = Math.max(0, sim.snapBannerTimer - dt);
        if (sim.snapBannerTimer === 0) setRoundBannerMsg('');
      }

      // Dramatic delayed line-snap completion (keeps 3D loop ALIVE while broken line whips back!)
      if (sim.pendingSnapTimer > 0) {
        sim.pendingSnapTimer = Math.max(0, sim.pendingSnapTimer - dt);
        if (sim.pendingSnapTimer === 0 && sim.pendingSnapMsg) {
          const msg = sim.pendingSnapMsg;
          sim.pendingSnapMsg = null;
          finishMissRef.current(msg);
        }
      }

      // Position camera smoothly inside the player's assigned bobbing wooden rowboat (free 360° yaw & pitch!)
      const shakeX = sim.camShake > 0 ? Math.sin(elapsed * 55) * 0.045 * sim.camShake : 0;
      const shakeY = sim.camShake > 0 ? Math.cos(elapsed * 63) * 0.038 * sim.camShake : 0;
      const seatOffsetX = Math.sin(sim.boatYaw) * 0.35;
      const seatOffsetZ = Math.cos(sim.boatYaw) * 0.35;
      camera.position.set(
        sim.boatX + seatOffsetX + shakeX,
        lake.boatGroup.position.y + 1.92 + shakeY,
        sim.boatZ + seatOffsetZ,
      );
      camera.rotation.y = sim.yaw;
      camera.rotation.x = sim.pitch;

      // Phase-specific physics & Sea-of-Thieves-style Multi-Round Fatigue Fight!
      let bobberVis = false;
      let hookVis = false;
      let lineVis = false;
      let dangling = curPhase === 'idle' || curPhase === 'charging' || (curPhase === 'escaped' && sim.pendingSnapTimer <= 0);
      let rodBendX = 0;
      let rodBendDown = 0;
      let bailOpen = false;
      let reelingAnim = false;
      let showTarget = curPhase === 'idle' || curPhase === 'charging';

      if (curPhase === 'charging' && sim.chargeHeld) {
        sim.chargeVal += sim.chargeDir * dt * 0.92;
        if (sim.chargeVal >= 1) { sim.chargeVal = 1; sim.chargeDir = -1; }
        else if (sim.chargeVal <= 0.08) { sim.chargeVal = 0.08; sim.chargeDir = 1; }
        sim.hudSyncAccum += dt;
        if (sim.hudSyncAccum >= 0.04) {
          sim.hudSyncAccum = 0;
          setPowerUi(Math.round(sim.chargeVal * 100));
        }
      }

      if (showTarget) {
        const previewDist = curPhase === 'charging' ? 9 + sim.chargeVal * 31 : 20;
        const dx = -Math.sin(sim.yaw);
        const dz = -Math.cos(sim.yaw);
        const [tx, tz] = clampToLakeWater(
          sim.boatX + seatOffsetX + dx * previewDist,
          sim.boatZ + seatOffsetZ + dz * previewDist,
        );
        const twy = sampleLakeWave(tx, tz, elapsed, sim.bossAmt);
        targetRing.visible = true;
        targetRing.position.set(tx, twy + 0.08, tz);
        const ringScale = curPhase === 'charging'
          ? (sim.chargeVal >= 0.72 && sim.chargeVal <= 0.88 ? 1.25 : 0.95)
          : 1.0 + Math.sin(elapsed * 3.0) * 0.08;
        targetRing.scale.setScalar(ringScale);
        targetRingMat.color.setHex(
          curPhase === 'charging' && sim.chargeVal >= 0.72 && sim.chargeVal <= 0.88 ? 0x34d399 : 0xfef08a,
        );
      } else {
        targetRing.visible = false;
      }

      if (curPhase === 'flying') {
        dangling = false;
        sim.flyTime += dt;
        const u = Math.min(1, sim.flyTime / sim.flyDur);
        sim.bobberPos.lerpVectors(sim.flyStart, sim.flyTarget, u);
        sim.bobberPos.y += Math.sin(u * Math.PI) * (5.2 + sim.lastCastPower * 4.2);
        sim.hookPos.copy(sim.bobberPos).add(new THREE.Vector3(0, -0.45, 0));
        bobberVis = hookVis = lineVis = true;
        bailOpen = true;
        if (u >= 1) {
          const wy = sampleLakeWave(sim.flyTarget.x, sim.flyTarget.z, elapsed, sim.bossAmt);
          sim.bobberPos.y = wy;
          lake.addRipple(sim.flyTarget.x, sim.flyTarget.z, 1.35);
          splashes.emit(_tmpSplash.set(sim.flyTarget.x, wy + 0.1, sim.flyTarget.z), 12, 2.5, 4.0, 0.38, 0.55);
          onSendWsRef.current?.({
            type: 'fishing:splash',
            x: sim.flyTarget.x,
            z: sim.flyTarget.z,
            amp: 1.35,
            particles: 12,
          });
          setPhase('waiting');
        }
      } else if (curPhase === 'waiting' || curPhase === 'bite') {
        dangling = false;
        const wy = sampleLakeWave(sim.bobberPos.x, sim.bobberPos.z, elapsed, sim.bossAmt);
        const bobDip = curPhase === 'bite' ? -0.34 - Math.abs(Math.sin(elapsed * 18)) * 0.18 : -sim.nibbleDip + Math.sin(elapsed * 2.8) * 0.04;
        sim.bobberPos.y = wy + bobDip;
        sim.hookPos.set(sim.bobberPos.x, wy - 1.15 + bobDip, sim.bobberPos.z);
        bobberVis = hookVis = lineVis = true;
        rodBendDown = curPhase === 'bite' ? 0.58 + Math.sin(elapsed * 24) * 0.12 : sim.nibbleDip * 0.45;
      } else if (curPhase === 'reeling' && sim.hookedSpecies && sim.hookedDiff && !sim.resolvingOutcome) {
        dangling = false;
        const diff = sim.hookedDiff;
        const isMega = sim.hookedSpecies.slug === MEGALODON_SLUG;
        const isTired = sim.behavior === 'tired';
        const dartDir = sim.behavior === 'dart_left' ? -1 : sim.behavior === 'dart_right' ? 1 : 0;
        const playerPull = sim.pullLeft && sim.pullRight ? 0 : (sim.pullRight ? 1 : 0) - (sim.pullLeft ? 1 : 0);
        const [, sweetMax] = getTensionSweetZone(sim.hookedSpecies);

        // 1. State transitions: Active Fight (dart_left / dart_right / surge) <-> Tired Reel Window!
        if (!isTired) {
          sim.behaviorTimer -= dt;
          if (sim.behaviorTimer <= 0) {
            const r = Math.random();
            const surgeProb = Math.min(0.32, 0.12 + diff.dartChance * 0.22);
            if (r < surgeProb && sim.behavior !== 'surge') {
              sim.behavior = 'surge';
              sim.behaviorTimer = isMega ? 1.25 : 0.9 + Math.random() * 0.45;
              if (!sim.jumpActive && Math.random() < (isMega ? 0.8 : 0.55)) {
                sim.jumpActive = true;
                sim.jumpArc = 0;
              }
              sim.camShake = Math.max(sim.camShake, isMega ? 0.45 : 0.2);
            } else {
              // Strictly alternate left <-> right so player MUST switch between IZQ and DER!
              const nextSide: 'dart_left' | 'dart_right' = sim.lastDartDir === 'dart_left' ? 'dart_right' : 'dart_left';
              sim.behavior = nextSide;
              sim.lastDartDir = nextSide;
              const minTurn = isMega ? 1.05 : sim.hookedSpecies.rarity === 'legendario' ? 1.15 : 1.35;
              sim.behaviorTimer = minTurn + Math.random() * 0.7;
            }
            setBehaviorUi(sim.behavior);
          }
        } else {
          sim.tiredTimer -= dt;
        }

        // 2. Step strict 3-button fight physics!
        const stepOut = stepFishingFight({
          dt,
          elapsed,
          species: sim.hookedSpecies,
          diff,
          behavior: sim.behavior,
          tension: sim.tension,
          roundEnergy: sim.roundEnergy,
          fishDist: sim.fishDist,
          fishMaxDist: sim.fishMaxDist,
          fishSideVel: sim.fishSideVel,
          fishAngleOffset: sim.fishAngleOffset,
          totalRounds: sim.totalRounds,
          lakeRadius: LAKE_RADIUS,
          pullLeft: sim.pullLeft,
          pullRight: sim.pullRight,
          reelHeld: sim.reelHeld,
        });
        sim.tension = stepOut.tension;
        sim.roundEnergy = stepOut.roundEnergy;
        sim.fishDist = stepOut.fishDist;
        sim.fishSideVel = stepOut.fishSideVel;
        sim.fishAngleOffset = stepOut.fishAngleOffset;
        if (stepOut.camShakeAdd > 0) sim.camShake = Math.max(sim.camShake, stepOut.camShakeAdd);
        const isCounterPull = stepOut.isCounterPull;
        const isOverReeling = stepOut.isOverReeling;

        if (!isTired) {
          if (sim.roundEnergy <= 0) {
            sim.behavior = 'tired';
            sim.tiredTimer = isMega ? 4.3 : 4.7;
            sim.jumpActive = false;
            sim.tension = Math.min(sim.tension, sweetMax - 2);
            sim.roundEnergy = 0;
            const [fxT, fzT] = clampToLakeWater(
              sim.boatX - Math.sin(sim.yaw + sim.fishAngleOffset) * sim.fishDist,
              sim.boatZ - Math.cos(sim.yaw + sim.fishAngleOffset) * sim.fishDist,
            );
            lake.addRipple(fxT, fzT, 1.5);
            splashes.emit(_tmpSplash.set(fxT, 0.14, fzT), 10, 2.6, 3.6, 0.38, 0.52);
            onSendWsRef.current?.({ type: 'fishing:splash', x: fxT, z: fzT, amp: 1.5, particles: 10 });
            sfx.tap();
            setBehaviorUi('tired');
            setRoundBannerMsg('¡CANSADO! ¡PULSA EL DEL MEDIO (RECOGER)!');
            sim.snapBannerTimer = 1.6;
          }
        } else {
          if (stepOut.reelingActive) {
            reelingAnim = true;
            sim.reelSoundAccum += dt;
            if (sim.reelSoundAccum >= 0.12) {
              sim.reelSoundAccum = 0;
              sfx.reelTick();
            }
          }

          if (sim.fishDist <= sim.segmentTargetDist + 0.05 || sim.fishDist <= 2.25) {
            sim.roundsCompleted += 1;
            setRoundsDoneUi(sim.roundsCompleted);
            if (sim.roundsCompleted >= sim.totalRounds || sim.fishDist <= 2.25) {
              sim.resolvingOutcome = true;
              void finishCaughtRef.current();
            } else {
              const usableSpan = Math.max(8, sim.fishMaxDist - 2.2);
              const nextTarget = Math.max(
                2.2,
                sim.fishMaxDist - (usableSpan * (sim.roundsCompleted + 1)) / sim.totalRounds,
              );
              sim.segmentTargetDist = nextTarget;
              sim.roundEnergy = 100;
              const nextDir: 'dart_left' | 'dart_right' = sim.lastDartDir === 'dart_left' ? 'dart_right' : 'dart_left';
              sim.behavior = nextDir;
              sim.lastDartDir = nextDir;
              sim.behaviorTimer = 1.3 + Math.random() * 0.6;
              sim.camShake = Math.max(sim.camShake, 0.24);
              const [fxN, fzN] = clampToLakeWater(
                sim.boatX - Math.sin(sim.yaw + sim.fishAngleOffset) * sim.fishDist,
                sim.boatZ - Math.cos(sim.yaw + sim.fishAngleOffset) * sim.fishDist,
              );
              lake.addRipple(fxN, fzN, 1.4);
              splashes.emit(_tmpSplash.set(fxN, 0.12, fzN), 12, 3.0, 4.2, 0.4, 0.55);
              onSendWsRef.current?.({ type: 'fishing:splash', x: fxN, z: fzN, amp: 1.4, particles: 12 });
              setBehaviorUi(nextDir);
              setRoundBannerMsg(`¡Ronda ${sim.roundsCompleted}/${sim.totalRounds} lista! Cambia de lado`);
              sim.snapBannerTimer = 1.6;
            }
          } else if (sim.tiredTimer <= 0) {
            // Keep fish stamina at 0 — fish resistance NEVER regenerates!
            sim.roundEnergy = 0;
            sim.tiredTimer = 3.5;
            sim.behavior = 'tired';
            setBehaviorUi('tired');
            setRoundBannerMsg('¡Sigue agotado! Mantén RECOGER');
            sim.snapBannerTimer = 1.5;
          }
        }

        if (isOverReeling) {
          reelingAnim = true;
          sim.reelSoundAccum += dt;
          if (sim.reelSoundAccum >= 0.065) {
            sim.reelSoundAccum = 0;
            sfx.reelTick();
          }
        }

        if (sim.tension <= 3) sim.slackTime += dt;
        else sim.slackTime = Math.max(0, sim.slackTime - dt * 2.0);

        // Check fish position anchored to player's boat slot (clamped strictly inside lake water!)
        const fightYaw = sim.yaw + sim.fishAngleOffset;
        const [fx, fz] = clampToLakeWater(
          sim.boatX - Math.sin(fightYaw) * sim.fishDist,
          sim.boatZ - Math.cos(fightYaw) * sim.fishDist,
        );
        const wy = sampleLakeWave(fx, fz, elapsed, sim.bossAmt);

        let fy = wy - 0.18;
        if (sim.jumpActive) {
          sim.jumpArc += dt * 1.15;
          if (sim.jumpArc >= 1) {
            sim.jumpActive = false;
            lake.addRipple(fx, fz, 1.85);
            splashes.emit(_tmpSplash.set(fx, wy + 0.1, fz), 16, 3.6, 5.4, 0.48, 0.65);
            onSendWsRef.current?.({ type: 'fishing:splash', x: fx, z: fz, amp: 1.85, particles: 16 });
          } else {
            fy = wy + Math.sin(sim.jumpArc * Math.PI) * (isMega ? 3.8 : 2.2);
          }
        }
        sim.bobberPos.set(fx, Math.max(wy + 0.02, fy + 0.2), fz);
        sim.hookPos.set(fx, fy, fz);

        // Check Loss conditions WITHOUT returning early from tick()!
        if (!sim.resolvingOutcome && sim.tension >= 99.5) {
          sim.resolvingOutcome = true;
          sim.pendingSnapMsg = '¡Se partió la tanza! No recojas mientras el pez no esté cansado.';
          sim.pendingSnapTimer = 0.72;
          sim.camShake = 0.85;
          sim.reelHeld = false;
          sim.pullLeft = false;
          sim.pullRight = false;
          sceneCallbacksRef.current.triggerLineSnap(sim.bobberPos);
          sceneCallbacksRef.current.triggerSplash(fx, fz, 1.8, 18, true);
          sfx.fishEscape();
          setOverReelingUi(false);
          setCounterBonusUi(false);
          setRoundBannerMsg('¡TANZA PARTIDA!');
          sim.snapBannerTimer = 0.85;
        } else if (!sim.resolvingOutcome && sim.slackTime >= 3.2) {
          sim.resolvingOutcome = true;
          finishMissRef.current('La tanza quedó demasiado floja y el pez se desenganchó.');
        }

        if (hookedModel) {
          hookedModel.group.position.set(fx, fy, fz);
          // Point snout (+Z) AWAY from boat during surges, or outward-and-away toward dartDir during left/right runs
          hookedModel.group.rotation.y =
            isTired
              ? fightYaw + Math.PI * 0.52
              : dartDir !== 0
                ? fightYaw + Math.PI - dartDir * 1.15
                : fightYaw + Math.PI;
          hookedModel.group.rotation.x = sim.jumpActive ? -Math.cos(sim.jumpArc * Math.PI) * 0.72 : Math.sin(elapsed * 8) * (isTired ? 0.04 : 0.12);
          hookedModel.animate(elapsed, sim.behavior === 'surge' ? 24 : isTired ? 7 : 15, 0.44, isTired ? 1 : 0);
        }

        sim.splashRippleAccum += dt;
        if (sim.splashRippleAccum >= (sim.behavior === 'surge' ? 0.15 : isTired ? 0.55 : 0.3)) {
          sim.splashRippleAccum = 0;
          lake.addRipple(fx, fz, sim.behavior === 'surge' ? 1.45 : isTired ? 0.55 : 0.85);
          splashes.emit(_tmpSplash.set(fx, wy + 0.12, fz), sim.behavior === 'surge' ? 7 : isTired ? 2 : 4, 2.2, 3.2, 0.34, 0.42);
        }

        bobberVis = hookVis = lineVis = sim.pendingSnapTimer <= 0;
        rodBendX = THREE.MathUtils.clamp(-sim.fishAngleOffset * 1.4 + playerPull * 0.62, -1, 1);
        rodBendDown = (isTired ? 0.28 : 0.34) + (sim.tension / 100) * 0.85 + (sim.behavior === 'surge' ? Math.sin(elapsed * 26) * 0.12 : 0);

        sim.hudSyncAccum += dt;
        if (sim.hudSyncAccum >= 0.055) {
          sim.hudSyncAccum = 0;
          setTensionUi(Math.round(sim.tension));
          setDistanceUi(Math.max(0, Math.round(sim.fishDist)));
          setRoundEnergyUi(Math.round(sim.roundEnergy));
          setCounterBonusUi(isCounterPull);
          setOverReelingUi(isOverReeling);
        }
      } else if (curPhase === 'caught' && caughtModel) {
        dangling = false;
        caughtModel.animate(elapsed, 6.5, 0.2, 0);
        caughtModel.group.rotation.y = Math.PI * 0.48 + Math.sin(elapsed * 1.3) * 0.18;
        caughtModel.group.position.y = 0.22 + Math.sin(elapsed * 2.2) * 0.025;
      }

      // Sync PBR First-Person Rod, Reel, Hands, Dangling Bobber/Hook & Whipping Broken Line!
      rig.updateRig({
        dt,
        elapsed,
        castCharge: curPhase === 'charging' ? sim.chargeVal : 0,
        castWhip: sim.castWhip,
        rodBendX,
        rodBendDown,
        reeling: reelingAnim,
        bailOpen,
        dangling,
        cameraYawVel: sim.yawVel,
        bobberPosWorld: sim.bobberPos,
        hookPosWorld: sim.hookPos,
        lineVisible: lineVis,
        bobberVisible: bobberVis,
        hookVisible: hookVis,
        lineTension: sim.tension / 100,
        rodTier: rodTierRef.current,
        hookTier: hookTierRef.current,
      });

      // Update optical Depth of Field focus distance smoothly to bobber/hook or open lake!
      if (bokehPass) {
        const wantFocus = lineVis
          ? _focusTarget.copy(sim.bobberPos).distanceTo(camera.position)
          : curPhase === 'caught'
            ? 2.2
            : 26.0;
        const uniforms = bokehPass.uniforms as Record<string, { value: number }>;
        if (uniforms.focus) {
          uniforms.focus.value = THREE.MathUtils.damp(uniforms.focus.value, wantFocus, 4.5, dt);
        }
      }

      sim.lastRodBendX = rodBendX;
      sim.lastRodBendDown = rodBendDown;
      sim.lastReelingAnim = reelingAnim;

      // Sync multiplayer live state (~14 Hz + instant on phase change) so remote players see EVERY move!
      const phaseChanged = curPhase !== sim.lastSyncedPhase;
      if (phaseChanged || now - sim.lastSyncEmit >= 70) {
        sim.lastSyncEmit = now;
        sim.lastSyncedPhase = curPhase;
        const activeFishSlug =
          curPhase === 'reeling'
            ? sim.hookedSpecies?.slug ?? null
            : curPhase === 'caught'
              ? sim.caughtSpecies?.slug ?? null
              : null;
        onSendWsRef.current?.({
          type: 'fishing:state',
          lookYaw: Math.round(sim.yaw * 1000) / 1000,
          lookPitch: Math.round(sim.pitch * 1000) / 1000,
          phase: curPhase,
          rodTier: rodTierRef.current,
          hookTier: hookTierRef.current,
          castCharge: Math.round(sim.chargeVal * 1000) / 1000,
          castWhipAt: sim.castWhipAt,
          reeling: reelingAnim,
          rodBendX: Math.round(rodBendX * 1000) / 1000,
          rodBendDown: Math.round(rodBendDown * 1000) / 1000,
          lineTension: Math.round((sim.tension / 100) * 1000) / 1000,
          bobberX: Math.round(sim.bobberPos.x * 100) / 100,
          bobberY: Math.round(sim.bobberPos.y * 100) / 100,
          bobberZ: Math.round(sim.bobberPos.z * 100) / 100,
          hookX: Math.round(sim.hookPos.x * 100) / 100,
          hookY: Math.round(sim.hookPos.y * 100) / 100,
          hookZ: Math.round(sim.hookPos.z * 100) / 100,
          fishSpeciesSlug: activeFishSlug,
          fishJumpArc: sim.jumpActive ? Math.round(sim.jumpArc * 100) / 100 : 0,
          fishSideVel: Math.round(sim.fishSideVel * 100) / 100,
        });
      }

      lake.update(elapsed, camera.position);
      remoteAnglers.update(dt, elapsed, sim.bossAmt);
      ambientFish.update(dt, elapsed, sim.bossAmt);
      splashes.update(dt);

      if (composer) composer.render();
      else renderer.render(scene, camera);

      if (isSoftwareGl) {
        studio.afterDraw(tick, (id) => { swTimerId = id; });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

      // Paint the very first lake frame synchronously and reveal immediately (no slow wait!)
      tick();

      sceneCleanup = () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (swTimerId !== null) clearTimeout(swTimerId);
        unsubWeather();
        unsubFishing?.();
        onSendWsRef.current?.({ type: 'fishing:leave' });
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerEnd);
        window.removeEventListener('pointercancel', onPointerEnd);
        window.removeEventListener('resize', onResize);
        clearSpecialFish();
        eventsMgr.dispose();
        remoteAnglers.dispose();
        rig.dispose();
        ambientFish.dispose();
        splashes.dispose();
        lake.dispose();
        targetRingGeo.dispose();
        targetRingMat.dispose();
        if (composer) composer.dispose();
        envMap.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      };

      setLoadingProgress(100);
      setLoadingStage('¡Listo!');
      setSceneReady(true);
    };

    // Mount immediately after a single paint frame so the transition into the lake is instant!
    bootRafId = requestAnimationFrame(initScene);

    return () => {
      destroyed = true;
      if (bootRafId !== null) cancelAnimationFrame(bootRafId);
      sceneCleanup?.();
    };
  }, [open, nearPier]);

  if (!open) return null;

  const activeSpecies = rolled?.species ?? rolledRef.current?.species ?? null;
  const isMegalodonActive = Boolean(rolled?.isMegalodon) || activeSpecies?.slug === MEGALODON_SLUG;
  const isCaughtMega = phase === 'caught' && rolled?.species.slug === MEGALODON_SLUG;
  const castsSinceLegendary = gear.castsSinceLegendary ?? 0;
  const pityPct = Math.min(100, Math.round((castsSinceLegendary / MEGALODON_PITY_THRESHOLD) * 100));

  return (
    <div data-fishing-phase={phase} className="fixed inset-0 z-50 bg-[#041016] text-white overflow-hidden select-none">
      {/* Away from pier fallback */}
      {!nearPier ? (
        <div className="flex h-full w-full items-center justify-center p-4 bg-[#06181f]">
          <div className="w-full max-w-sm rounded-2xl border border-cyan-400/25 bg-[#092129] p-6 text-center shadow-2xl">
            <Waves className="mx-auto mb-3 h-10 w-10 text-cyan-300" />
            <h2 className="font-display text-xl font-bold text-white">Acércate al embarcadero</h2>
            <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
              Camina hasta el muelle de madera al noroeste de La Coracha para embarcar en el bote y pescar en el lago.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full rounded-xl bg-cyan-700 hover:bg-cyan-600 py-3 text-sm font-bold text-white transition"
            >
              Volver al mapa
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Full-screen 360° Ray-Traced-Look Lake WebGL Canvas */}
          <div ref={mountRef} className="absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing" />

          <SceneLoadingScreen
            theme="fishing"
            visible={!sceneReady}
            progress={loadingProgress}
            stageLabel={loadingStage}
            onCancel={onClose}
          />

          {/* Subtle atmospheric radial dread vignette during rare lake sightings */}
          {lakeEventUi.kind && lakeEventUi.opacity > 0.01 && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                opacity: lakeEventUi.opacity,
                background:
                  lakeEventUi.kind === 'slenderman'
                    ? 'radial-gradient(circle at center, transparent 42%, rgba(12, 16, 20, 0.85) 100%)'
                    : lakeEventUi.kind === 'tentacles'
                      ? 'radial-gradient(circle at center, transparent 46%, rgba(8, 28, 34, 0.78) 100%)'
                      : 'radial-gradient(circle at center, transparent 48%, rgba(28, 48, 58, 0.65) 100%)',
              }}
            />
          )}

          {/* Clean Solid Top Bar (NO backdrop-blur over WebGL, NO pulsating dots!) */}
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 shadow-lg ${
                isMegalodonActive ? 'bg-[#2a070b]/95 border-red-400/70' : 'bg-slate-950/92 border-white/15'
              }`}>
                <Anchor className={`h-4 w-4 ${isMegalodonActive ? 'text-amber-300' : 'text-cyan-300'}`} />
                <div className="leading-tight">
                  <p className="text-xs sm:text-sm font-bold text-white">
                    {isMegalodonActive ? '¡Alerta Abismal!' : 'Lago del Pinar'}
                  </p>
                  <p className="text-[10px] text-slate-300 font-mono-num">
                    {equippedRodDef.name} · {equippedHookDef.name}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGearDrawer((v) => !v)}
                className="flex items-center gap-1.5 rounded-xl bg-slate-950/92 hover:bg-slate-900 border border-white/15 px-3 py-2 text-[11px] font-bold text-amber-200 shadow-lg transition"
              >
                <Wrench className="h-3.5 w-3.5" />
                Equipo · Nv.{gear.effectiveTier}
              </button>

              <div
                className="flex items-center gap-1.5 rounded-xl bg-slate-950/92 border border-white/15 px-3 py-2 text-[11px] font-bold text-cyan-200 shadow-lg"
                title="Pescadores en el lago"
              >
                <Users className="h-3.5 w-3.5" />
                <span className="font-mono-num">{anglerCount}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/92 hover:bg-red-950 border border-white/18 text-white shadow-lg transition"
              aria-label="Salir de pesca"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Collapsible Gear & Odds Drawer */}
          {showGearDrawer && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setShowGearDrawer(false)}
                aria-hidden="true"
              />
              <div
                role="dialog"
                aria-label="Equipo de pesca"
                className="absolute top-16 left-3 z-30 w-72 max-w-[calc(100vw-24px)] rounded-2xl bg-slate-950/95 border border-white/15 p-3.5 shadow-2xl space-y-2.5 text-left"
              >
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/10">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Wrench className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <p className="text-xs font-bold text-white truncate">Equipo · Nv.{gear.effectiveTier}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGearDrawer(false)}
                    aria-label="Cerrar equipo"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 text-white transition"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-white/[0.06] border border-white/10 p-2">
                    <p className="text-cyan-200 font-semibold">Caña · Nv.{equippedRodDef.tier}</p>
                    <p className="font-bold text-white truncate">{equippedRodDef.name}</p>
                    <p className="font-mono-num text-[10px] text-slate-300">
                      {equippedRodDef.maxDurability === 0 ? 'Usos: ∞' : `Usos: ${equippedRodState?.usesLeft ?? 0}`}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white/[0.06] border border-white/10 p-2">
                    <p className="text-amber-200 font-semibold">Anzuelo · Nv.{equippedHookDef.tier}</p>
                    <p className="font-bold text-white truncate">{equippedHookDef.name}</p>
                    <p className="font-mono-num text-[10px] text-slate-300">
                      {equippedHookDef.packSize === 0 ? 'Stock: ∞' : `Stock: x${equippedHookState?.quantity ?? 0}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-300 px-0.5">
                  <span>Común <strong>{activeProbs.comun}%</strong></span>
                  <span>Normal <strong className="text-emerald-300">{activeProbs.normal}%</strong></span>
                  <span>Épico <strong className="text-violet-300">{activeProbs.epico}%</strong></span>
                  <span>Leg. <strong className="text-amber-300">{activeProbs.legendario}%</strong></span>
                </div>
                <div className="rounded-lg bg-black/40 border border-white/10 p-2">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-200">
                    <span>{gear.megalodonReady ? 'Megalodón listo' : 'Racha Megalodón'}</span>
                    <span className="font-mono-num text-amber-300">{Math.min(castsSinceLegendary, MEGALODON_PITY_THRESHOLD)}/{MEGALODON_PITY_THRESHOLD}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-cyan-400 to-red-500" style={{ width: `${pityPct}%` }} />
                  </div>
                  {gear.megalodonReady && (
                    <button
                      type="button"
                      disabled={surrendering}
                      onClick={() => void handleSurrenderMegalodon(true)}
                      className="mt-2 w-full inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300/40 bg-red-950/70 py-1.5 text-[10px] font-bold text-amber-100"
                    >
                      <Flag className="h-3 w-3" />
                      Rendirse (reiniciar racha)
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {onOpenGearShop && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowGearDrawer(false);
                        onOpenGearShop();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 py-2 text-xs font-bold text-white transition"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Tienda La Coracha
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowGearDrawer(false)}
                    className="rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-white transition"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Subtle 360° Look Hint */}
          {showHint && phase === 'idle' && (
            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-20 flex items-center gap-2 rounded-xl bg-slate-950/88 border border-white/18 px-3.5 py-2 text-xs font-semibold text-cyan-100 shadow-xl">
              <Compass className="h-4 w-4 text-amber-300" />
              <span>Arrastra para mirar en 360° y elige dónde lanzar</span>
            </div>
          )}

          {/* Perfect Cast Flash Badge */}
          {perfectCastMsg && (
            <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 rounded-xl bg-emerald-600/95 border border-emerald-200/70 px-4 py-1.5 text-sm font-black tracking-wide text-white shadow-xl">
              {perfectCastMsg}
            </div>
          )}

          {/* Round / Tired / Snap Action Banner */}
          {roundBannerMsg && (
            <div className={`pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 rounded-xl border px-4 py-1.5 text-xs sm:text-sm font-black tracking-wide shadow-xl ${
              roundBannerMsg.includes('PARTIDA')
                ? 'bg-red-700/95 border-red-200 text-white'
                : roundBannerMsg.includes('CANSADO')
                  ? 'bg-emerald-600/95 border-emerald-200 text-white'
                  : 'bg-slate-950/92 border-amber-300/70 text-amber-200'
            }`}>
              {roundBannerMsg}
            </div>
          )}

          {/* Daily Cap Lock Notice */}
          {isPracticeMode && phase === 'idle' && (
            <div className="absolute top-18 left-1/2 -translate-x-1/2 w-[min(92vw,380px)] flex items-start gap-2.5 rounded-xl border border-amber-400/60 bg-[#2b1a06]/95 p-3 text-amber-100 shadow-xl">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div className="text-[11px] leading-snug">
                <p className="font-bold">
                  {fishCapReady ? 'Cupo listo para vender · Pesca bloqueada' : 'Cupo diario completo · Pesca bloqueada'}
                </p>
                <p className="mt-0.5 text-amber-200/90">
                  {fishCapReady
                    ? `Ya tienes suficientes peces para alcanzar ${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC. Véndelos en La Coracha antes de volver a pescar.`
                    : `Máximo diario de ${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC alcanzado. Vuelve mañana a las 10:00 h.`}
                </p>
              </div>
            </div>
          )}

          {/* BITE! Reflex Hook-Set Overlay Button */}
          {phase === 'bite' && (
            <div className="absolute inset-x-0 bottom-12 flex flex-col items-center gap-2.5 px-4">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleHookBite();
                }}
                className={`w-full max-w-sm rounded-2xl border-2 py-5 text-center shadow-2xl transition active:scale-95 ${
                  isMegalodonActive
                    ? 'bg-red-700/95 border-amber-300 text-white'
                    : 'bg-amber-500/95 border-white text-slate-950'
                }`}
              >
                <span className="block font-display text-3xl font-black tracking-tight">
                  {isMegalodonActive ? '¡MEGALODÓN! ¡CLÁVALO!' : '¡PICÓ! ¡CLAVA AHORA!'}
                </span>
                <span className="block text-xs font-bold mt-0.5 opacity-90">
                  Pulsa aquí o ESPACIO inmediatamente
                </span>
              </button>
              {isMegalodonActive && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="rounded-xl bg-red-950/92 border border-red-400/50 px-4 py-2 text-xs font-bold text-red-200"
                >
                  Rendirse y soltar al Megalodón
                </button>
              )}
            </div>
          )}

          {/* CAUGHT 3D Trophy Showcase Card (actual PBR 3D fish gleams right behind/above!) */}
          {phase === 'caught' && rolled && (
            <div className="absolute inset-x-3 bottom-4 flex justify-center">
              <div className={`w-full max-w-md rounded-2xl border bg-[#061820]/94 p-4 shadow-2xl space-y-3 ${
                isCaughtMega ? 'border-amber-300' : 'border-white/18'
              }`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                      <Trophy className="h-3.5 w-3.5" />
                      {rolled.practice ? 'Captura de práctica' : isCaughtMega ? 'Jefe Abismal capturado' : `Captura ${rolled.species.rarityLabel}`}
                    </p>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight truncate">
                      {rolled.species.name}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-300 leading-snug">{rolled.species.description}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-[10px] text-slate-400">Peso</span>
                    <span className="font-mono-num text-sm font-bold text-white">{formatFishWeight(rolled.weightGrams)}</span>
                    <span className="mt-1 inline-flex items-center justify-end gap-1 font-mono-num text-sm font-bold text-amber-300">
                      <Coins className="h-3.5 w-3.5" />
                      {rolled.practice ? '0 GZC' : `${rolled.valueGzc.toLocaleString('es-ES')} GZC`}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 py-2.5 text-sm font-bold text-white transition"
                  >
                    {rolled.practice ? 'Salir' : 'Guardar en cesta'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting || isPracticeMode}
                    onClick={() => {
                      sceneCallbacksRef.current.clearSpecialFish();
                      simRef.current.caughtSpecies = null;
                      simRef.current.bossAmt = 0;
                      setRolled(null);
                      rolledRef.current = null;
                      setPhase('idle');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 disabled:text-slate-400 py-2.5 text-sm font-bold text-white transition"
                  >
                    <Sparkles className="h-4 w-4" />
                    Lanzar otra vez
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ESCAPED Notice */}
          {phase === 'escaped' && (
            <div className="absolute inset-x-3 bottom-5 flex justify-center">
              <div className="w-full max-w-sm rounded-2xl border border-red-400/45 bg-[#1b0b0e]/95 p-4 text-center shadow-2xl space-y-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    {surrenderedUi ? 'Te rendiste' : 'Se escapó'}
                  </h3>
                  <p className="mt-1 text-xs text-red-200">{missReason}</p>
                </div>
                {isMegalodonActive && !surrenderedUi && (
                  <button
                    type="button"
                    disabled={surrendering}
                    onClick={() => void handleSurrenderMegalodon()}
                    className="w-full rounded-xl bg-red-950 border border-red-400/50 py-2 text-xs font-bold text-red-200"
                  >
                    Rendirse (reiniciar racha)
                  </button>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl bg-white/10 hover:bg-white/18 py-2.5 text-sm font-bold text-white"
                  >
                    Salir
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRolled(null);
                      setPhase('idle');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 py-2.5 text-sm font-bold text-white"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reintentar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Unified Fishing Controls Dock */}
          {(phase === 'idle' || phase === 'charging' || phase === 'flying' || phase === 'waiting') && (
            <div className="absolute inset-x-3 bottom-4 flex flex-col items-center gap-2">
              {phase === 'charging' && (
                <div className="w-full max-w-sm rounded-xl bg-slate-950/94 border border-white/18 px-3.5 py-2.5 shadow-xl">
                  <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                    <span className="text-cyan-200">Fuerza del lance</span>
                    <span className={`font-mono-num ${powerUi >= 72 && powerUi <= 88 ? 'text-emerald-300' : 'text-amber-200'}`}>
                      {powerUi}% {powerUi >= 72 && powerUi <= 88 ? '· ¡Óptimo!' : ''}
                    </span>
                  </div>
                  <div className="relative h-3 w-full rounded-full bg-slate-800 overflow-hidden">
                    {/* Sweet spot golden-green band */}
                    <div className="absolute top-0 bottom-0 left-[72%] w-[16%] bg-emerald-500/40 border-x border-emerald-300/70" />
                    <div
                      className={`h-full rounded-full transition-colors ${
                        powerUi >= 72 && powerUi <= 88
                          ? 'bg-emerald-400'
                          : powerUi > 90
                            ? 'bg-amber-400'
                            : 'bg-sky-400'
                      }`}
                      style={{ width: `${powerUi}%` }}
                    />
                  </div>
                </div>
              )}

              {phase === 'waiting' && (
                <div className="flex items-center gap-2.5 rounded-xl bg-slate-950/92 border border-white/15 px-4 py-2 text-xs font-semibold text-cyan-100 shadow-lg">
                  <span>{isMegalodonActive ? 'El lago oscurece bajo el bote...' : 'Observa el flotador... esperando picada'}</span>
                  <button
                    type="button"
                    onClick={() => finishMiss('Recogiste el sedal antes de tiempo.')}
                    className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-bold text-slate-200"
                  >
                    Recoger
                  </button>
                </div>
              )}

              {(phase === 'idle' || phase === 'charging') && (
                <button
                  type="button"
                  disabled={isPracticeMode}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    startChargingCast();
                  }}
                  onPointerUp={() => {
                    if (phaseRef.current === 'charging') void releaseCast();
                  }}
                  onPointerLeave={() => {
                    if (phaseRef.current === 'charging') void releaseCast();
                  }}
                  onPointerCancel={() => {
                    if (phaseRef.current === 'charging') void releaseCast();
                  }}
                  className="w-full max-w-sm rounded-2xl bg-gradient-to-b from-cyan-500 to-cyan-700 hover:from-cyan-400 hover:to-cyan-600 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400 border border-cyan-200/40 py-4 text-sm sm:text-base font-black tracking-wide text-white shadow-2xl touch-none active:scale-[0.98] transition"
                >
                  {isPracticeMode
                    ? fishCapReady
                      ? 'Vende en La Coracha (Cupo listo)'
                      : 'Cupo diario completo (10:00 h)'
                    : phase === 'charging'
                      ? '¡SUELTA PARA LANZAR!'
                      : 'Mantén pulsado para cargar lance (o ESPACIO)'}
                </button>
              )}
            </div>
          )}

          {/* SEA-OF-THIEVES STYLE MULTI-ROUND FATIGUE REEL FIGHT HUD */}
          {phase === 'reeling' && activeSpecies && (
            <div className="absolute inset-x-3 bottom-4 flex flex-col items-center gap-2.5">
              {/* Top live tension, round pips & distance instrument strip */}
              <div className={`w-full max-w-md rounded-2xl border p-3 shadow-2xl space-y-2 ${
                overReelingUi ? 'bg-[#2a090d]/95 border-red-400/80' : 'bg-slate-950/95 border-white/18'
              }`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className={`text-xs font-black tracking-wide ${
                      overReelingUi
                        ? 'text-red-300'
                        : behaviorUi === 'surge'
                          ? 'text-red-400'
                          : behaviorUi === 'tired'
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                    }`}>
                      {overReelingUi
                        ? '¡SUELTA RECOGER! ¡SE PARTE LA TANZA!'
                        : behaviorUi === 'surge'
                          ? '¡EMBESTIDA! ¡NO RECOJAS!'
                          : behaviorUi === 'dart_left'
                            ? '← Tira izquierda · ¡Mantén DERECHA!'
                            : behaviorUi === 'dart_right'
                              ? 'Tira derecha → · ¡Mantén IZQUIERDA!'
                              : '¡CANSADO! ¡MANTÉN RECOGER!'}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 font-semibold">
                      <span>{isMegalodonActive ? 'Megalodón Abismal' : activeSpecies.rarityLabel}</span>
                      <span className="text-slate-500">·</span>
                      <span className="font-mono-num text-amber-200">Ronda {Math.min(roundsDoneUi + 1, totalRoundsUi)}/{totalRoundsUi}</span>
                      {counterBonusUi && <span className="text-emerald-300 font-black">¡CANSÁNDOLO!</span>}
                    </div>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <span className="block text-[10px] text-slate-400">Distancia</span>
                    <span className="text-lg font-black text-cyan-300 leading-none">{distanceUi}m</span>
                    <span className="text-[10px] text-slate-400">/{maxDistUi}m</span>
                  </div>
                </div>

                {/* Crisp Fatigue Round Pips */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-slate-400 shrink-0">Rondas</span>
                  <div className="flex flex-1 gap-1">
                    {Array.from({ length: totalRoundsUi }).map((_, idx) => {
                      const done = idx < roundsDoneUi;
                      const current = idx === roundsDoneUi;
                      return (
                        <div
                          key={idx}
                          className={`h-2 flex-1 rounded-sm transition-colors ${
                            done
                              ? 'bg-emerald-400'
                              : current && behaviorUi === 'tired'
                                ? 'bg-cyan-300'
                                : current
                                  ? 'bg-amber-400'
                                  : 'bg-slate-800'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Line Tension Meter (0 slack -> rarity-scaled green sweet spot -> 100 SNAP!) */}
                {(() => {
                  const [sweetMin, sweetMax] = getTensionSweetZone(activeSpecies);
                  const inGreen = tensionUi >= sweetMin && tensionUi <= sweetMax;
                  const danger = tensionUi >= sweetMax + 8;
                  const slack = tensionUi <= 12;
                  return (
                    <div>
                      <div className="flex justify-between text-[10px] font-mono-num font-bold mb-1">
                        <span className="text-slate-300">Tensión de la tanza</span>
                        <span className={danger ? 'text-red-400' : slack ? 'text-sky-300' : inGreen ? 'text-emerald-300' : 'text-amber-300'}>
                          {tensionUi}% {danger ? '¡SUELTA O SE PARTE!' : slack ? '¡Tensa más!' : inGreen ? '¡Zona óptima!' : 'Equilibra'}
                        </span>
                      </div>
                      <div className="relative h-3.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 bg-emerald-500/30 border-x border-emerald-300/75"
                          style={{ left: `${sweetMin}%`, width: `${sweetMax - sweetMin}%` }}
                        />
                        <div className="absolute top-0 bottom-0 right-0 w-[18%] bg-red-600/40" />
                        <div
                          className={`h-full rounded-full transition-colors ${
                            danger ? 'bg-red-500' : slack ? 'bg-sky-400' : inGreen ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                          style={{ width: `${tensionUi}%` }}
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Current Round Fatigue Bar (drain to 0 -> TIRED!) */}
                <div className="flex items-center gap-2 text-[10px]">
                  <span className="text-slate-400 shrink-0 w-16">
                    {behaviorUi === 'tired' ? '¡Cansado!' : 'Resistencia'}
                  </span>
                  <div className="h-1.5 flex-1 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-colors ${behaviorUi === 'tired' ? 'bg-emerald-400' : 'bg-amber-400'}`}
                      style={{ width: `${behaviorUi === 'tired' ? 100 : roundEnergyUi}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Tactile Left/Right Opposite-Pull + Safe/Danger Reel Controls */}
              <div className="w-full max-w-md grid grid-cols-[1fr_2fr_1fr] gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => { e.preventDefault(); simRef.current.pullLeft = true; }}
                  onPointerUp={() => { simRef.current.pullLeft = false; }}
                  onPointerLeave={() => { simRef.current.pullLeft = false; }}
                  onPointerCancel={() => { simRef.current.pullLeft = false; }}
                  className={`flex flex-col items-center justify-center rounded-2xl border py-3.5 text-xs font-bold shadow-lg touch-none active:scale-95 transition ${
                    behaviorUi === 'dart_right'
                      ? 'bg-amber-400 border-white text-slate-950'
                      : 'bg-slate-950/92 border-white/20 text-white'
                  }`}
                >
                  <ArrowLeft className="h-5 w-5" />
                  <span>{behaviorUi === 'dart_right' ? '¡TIRA!' : 'IZQ'}</span>
                </button>

                <button
                  type="button"
                  onPointerDown={(e) => { e.preventDefault(); simRef.current.reelHeld = true; }}
                  onPointerUp={() => { simRef.current.reelHeld = false; }}
                  onPointerLeave={() => { simRef.current.reelHeld = false; }}
                  onPointerCancel={() => { simRef.current.reelHeld = false; }}
                  className={`rounded-2xl border py-3.5 text-sm sm:text-base font-black tracking-wide shadow-xl touch-none active:scale-95 transition ${
                    behaviorUi === 'tired'
                      ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 border-emerald-100 text-slate-950'
                      : 'bg-red-950/92 border-red-400/70 text-red-200'
                  }`}
                >
                  {behaviorUi === 'tired' ? '¡MANTÉN · RECOGER!' : 'NO RECOGER (ESPERA)'}
                </button>

                <button
                  type="button"
                  onPointerDown={(e) => { e.preventDefault(); simRef.current.pullRight = true; }}
                  onPointerUp={() => { simRef.current.pullRight = false; }}
                  onPointerLeave={() => { simRef.current.pullRight = false; }}
                  onPointerCancel={() => { simRef.current.pullRight = false; }}
                  className={`flex flex-col items-center justify-center rounded-2xl border py-3.5 text-xs font-bold shadow-lg touch-none active:scale-95 transition ${
                    behaviorUi === 'dart_left'
                      ? 'bg-amber-400 border-white text-slate-950'
                      : 'bg-slate-950/92 border-white/20 text-white'
                  }`}
                >
                  <ArrowRight className="h-5 w-5" />
                  <span>{behaviorUi === 'dart_left' ? '¡TIRA!' : 'DER'}</span>
                </button>
              </div>

              {isMegalodonActive && (
                <button
                  type="button"
                  disabled={surrendering}
                  onClick={() => void handleSurrenderMegalodon()}
                  className="rounded-xl bg-red-950/92 border border-red-400/50 px-4 py-1.5 text-[11px] font-bold text-red-200"
                >
                  Rendirse y soltar al Megalodón
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
