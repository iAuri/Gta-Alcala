import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  AlertTriangle,
  Award,
  Car,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Coins,
  Crown,
  Eye,
  Flame,
  Flag,
  Fuel,
  Gauge,
  LogOut,
  MapPin,
  Moon,
  Play,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  CAR_MODELS_BY_SLUG,
  computeCarServiceCost,
  computeEffectiveCarStats,
  getCarHighwayBonus,
} from '../shared/constants.ts';
import type {
  BootstrapResponse,
  HighwayFinishResult,
  HighwayLeaderboardEntry,
  PlayerCarInfo,
} from '../shared/types.ts';
import {
  RACE_MAX_PLAYERS,
  RACE_STAGGER_METERS,
  createSeededRng,
  type RaceRoomMember,
  type RaceRoomSnapshot,
} from '../shared/raceRooms.ts';
import { authFetch } from '../lib/firebase.ts';
import { isSoundEnabled, sfx, subscribeAudioSettings } from '../lib/audio.ts';
import { createStudioRenderer } from '../game/threeShared.ts';
import {
  HIGHWAY_QUALITY_PRESETS,
  HighwayCinematicShader,
  createHighwaySkyDome,
  createHighwayTexturePack,
  createWetAsphaltMaterial,
  getSavedHighwayQuality,
  makeGantryPanelTexture,
  saveHighwayQuality,
  type HighwayQualityTier,
} from '../game/highwayPBR3D.ts';
import {
  buildPlayerCockpitPBR,
  createPBRTrafficVehicle,
  getSharedTrafficCache,
  type TrafficVehicleHandles,
  type TrafficVehicleKind,
} from '../game/highwayVehicles3D.ts';
import {
  WORLD_DAY_CYCLE_MS,
  WORLD_TIME_EPOCH_MS,
  createWorldLightingState,
  evaluateWorldLighting,
  getSyncedNowMs,
  getWorldHourFloat,
  subscribeWorldTimeControl,
} from '../shared/worldTime.ts';
import {
  evaluateWorldWeather,
  getWorldGameDayIndex,
  getWorldWeatherControl,
  subscribeLightningStrikes,
  subscribeWorldWeatherControl,
} from '../shared/worldWeather.ts';

interface Props {
  drivingCar: {
    id: number;
    name: string;
    color: string;
    speedKmh: number;
    isOwned: boolean;
    personalCarId: number | null;
  } | null;
  ownedCars: PlayerCarInfo[];
  currentUserId: number;
  currentUserUid?: string;
  onClose: () => void;
  onApplyState: (next: BootstrapResponse) => void;
  onNotify: (msg: string) => void;
  onSendWs?: (payload: Record<string, unknown>) => void;
  onSubscribeRace?: (cb: (msg: Record<string, unknown>) => void) => () => void;
  initialJoinRoomId?: string | null;
  onConsumedJoinRoomId?: () => void;
}

type Phase = 'lobby' | 'playing' | 'result';

interface TrafficCarObj {
  handles: TrafficVehicleHandles;
  group: THREE.Group;
  lane: 0 | 1 | 2;
  x: number;
  z: number;
  worldZ: number;
  speedKmh: number;
  length: number;
  countedPassed: boolean;
  countedNearMiss: boolean;
  isBraking: boolean;
}

interface RivalCarObj {
  uid: string;
  slotIndex: number;
  nickname: string;
  handles: TrafficVehicleHandles;
  group: THREE.Group;
  sprite: THREE.Sprite;
  badge: {
    tex: THREE.CanvasTexture;
    mat: THREE.SpriteMaterial;
    redraw: (subText: string, crashed: boolean) => void;
    lastSub: string;
    lastCrashed: boolean;
  };
  x: number;
  worldDistM: number;
  speedKmh: number;
  isBraking: boolean;
  crashed: boolean;
}

const LANE_X = [-3.6, 0, 3.6] as const;
const TRAFFIC_COLORS = [
  0xe2e8f0,
  0x94a3b8,
  0x1e3a8a,
  0xb91c1c,
  0x0f766e,
  0xf59e0b,
  0x334155,
  0xf8fafc,
  0x1d4ed8,
  0x475569,
  0x065f46,
];

const QUALITY_ORDER: HighwayQualityTier[] = ['low', 'medium', 'high', 'ultra'];

function formatWorldHourHHMM(hourFloat: number): string {
  const h = ((hourFloat % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60 + 0.001) % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function parseHexColorInt(hex: string | undefined, fallback = 0xdc2626): number {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.replace('#', '').trim();
  const parsed = Number.parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function mapCarStyleToTrafficKind(style: string): TrafficVehicleKind {
  if (style === 'van' || style === 'suv') return 'van';
  if (style === 'sedan' || style === 'hatch') return 'sedan';
  return 'coupe';
}

function createRivalBadge(
  slotIndex: number,
  nickname: string,
  accentHex: string,
): {
  tex: THREE.CanvasTexture;
  mat: THREE.SpriteMaterial;
  redraw: (subText: string, crashed: boolean) => void;
  lastSub: string;
  lastCrashed: boolean;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const draw = (subText: string, crashed: boolean) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Pill card background
    const r = 20;
    const x = 10;
    const y = 8;
    const w = canvas.width - 20;
    const h = canvas.height - 16;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = crashed ? 'rgba(127,29,29,0.94)' : 'rgba(15,23,42,0.92)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = crashed ? '#fb7185' : accentHex || '#38bdf8';
    ctx.stroke();

    // Accent dot
    ctx.fillStyle = crashed ? '#fb7185' : accentHex || '#38bdf8';
    ctx.beginPath();
    ctx.arc(40, 42, 9, 0, Math.PI * 2);
    ctx.fill();

    // Driver Name line (always crisp & legible above car)
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const shortName = nickname.length > 16 ? `${nickname.slice(0, 15)}…` : nickname;
    ctx.fillText(`P${slotIndex + 1} · ${shortName}`, 59, 42);

    // Distance / status line
    ctx.fillStyle = crashed ? '#fecdd3' : '#fde047';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(subText, canvas.width / 2, 78);
    ctx.textAlign = 'left';
    tex.needsUpdate = true;
  };

  draw('EN PARRILLA', false);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  return {
    tex,
    mat,
    redraw: draw,
    lastSub: 'EN PARRILLA',
    lastCrashed: false,
  };
}

export const HighwayModal: React.FC<Props> = ({
  drivingCar,
  ownedCars,
  currentUserId,
  currentUserUid,
  onClose,
  onApplyState,
  onNotify,
  onSendWs,
  onSubscribeRace,
  initialJoinRoomId,
  onConsumedJoinRoomId,
}) => {
  const activeOwnedCar = useMemo(() => {
    if (drivingCar?.isOwned && drivingCar.personalCarId) {
      const exact = ownedCars.find((c) => c.id === drivingCar.personalCarId);
      if (exact) return exact;
    }
    if (ownedCars.length === 0) return null;
    return (
      ownedCars.find((c) => c.isActive && c.conditionPct > 0 && c.fuelPct > 0) ??
      ownedCars.find((c) => c.conditionPct > 0 && c.fuelPct > 0) ??
      ownedCars.find((c) => c.isActive) ??
      ownedCars[0]
    );
  }, [drivingCar, ownedCars]);

  const activeModel = useMemo(
    () => (activeOwnedCar ? CAR_MODELS_BY_SLUG.get(activeOwnedCar.modelSlug) ?? null : null),
    [activeOwnedCar],
  );

  const effectiveStats = useMemo(() => {
    if (!activeModel || !activeOwnedCar) {
      return { topSpeed: 430, displayKmh: 150, steerTurnRate: 10 };
    }
    return computeEffectiveCarStats(activeModel, activeOwnedCar);
  }, [activeModel, activeOwnedCar]);

  const activeCarBonus = useMemo(
    () => getCarHighwayBonus(activeOwnedCar?.modelSlug),
    [activeOwnedCar?.modelSlug],
  );

  const [phase, setPhase] = useState<Phase>('lobby');
  const [leaderboard, setLeaderboard] = useState<HighwayLeaderboardEntry[]>([]);
  const [personalBest, setPersonalBest] = useState<HighwayLeaderboardEntry | null>(null);
  const [earnedToday, setEarnedToday] = useState(0);
  const [dailyCap, setDailyCap] = useState<number>(activeCarBonus.dailyCap);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [starting, setStarting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [servicing, setServicing] = useState<'repair' | 'refuel' | 'full' | null>(null);
  const [muted, setMuted] = useState(() => !isSoundEnabled());
  const [qualityTier, setQualityTier] = useState<HighwayQualityTier>(() => getSavedHighwayQuality());
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [worldBadge, setWorldBadge] = useState<{
    hourLabel: string;
    phaseLabel: string;
    isNight: boolean;
    isRain: boolean;
  }>(() => {
    const now = getSyncedNowMs();
    const h = getWorldHourFloat(now);
    const l = evaluateWorldLighting(h);
    const w = evaluateWorldWeather(
      getWorldWeatherControl(),
      getWorldGameDayIndex(now, WORLD_TIME_EPOCH_MS, WORLD_DAY_CYCLE_MS),
      h,
      now,
    );
    return {
      hourLabel: formatWorldHourHHMM(h),
      phaseLabel: w.phase !== 'clear' ? w.phaseLabel : l.isNightLight ? 'Noche' : 'Día',
      isNight: l.isNightLight,
      isRain: w.rainIntensity > 0.12 || w.phase === 'rain' || w.phase === 'storm',
    };
  });

  // Live HUD state during gameplay
  const [hudSpeedKmh, setHudSpeedKmh] = useState(160);
  const [hudDistanceM, setHudDistanceM] = useState(0);
  const [hudDodged, setHudDodged] = useState(0);
  const [hudNearMiss, setHudNearMiss] = useState(0);
  const [hudLane, setHudLane] = useState<0 | 1 | 2>(1);
  const [nearMissBanner, setNearMissBanner] = useState<string | null>(null);
  const [finishResult, setFinishResult] = useState<HighwayFinishResult | null>(null);
  const [lastRunStats, setLastRunStats] = useState<{
    distanceMeters: number;
    topSpeedKmh: number;
    dodgedCount: number;
    nearMissCount: number;
  } | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const qualityTierRef = useRef<HighwayQualityTier>(qualityTier);
  qualityTierRef.current = qualityTier;
  const runTokenRef = useRef<string | null>(null);

  const handleSelectQuality = useCallback((tier: HighwayQualityTier) => {
    setQualityTier(tier);
    qualityTierRef.current = tier;
    saveHighwayQuality(tier);
    setShowQualityMenu(false);
  }, []);
  const liveRunStatsRef = useRef({
    distanceMeters: 0,
    topSpeedKmh: 0,
    dodgedCount: 0,
    nearMissCount: 0,
  });
  const laneRef = useRef<0 | 1 | 2>(1);
  const gasHoldRef = useRef(false);
  const brakeHoldRef = useRef(false);
  const steerLeftHoldRef = useRef(false);
  const steerRightHoldRef = useRef(false);
  const holdSteerCooldownRef = useRef(0);
  const mutedRef = useRef(!isSoundEnabled());
  const swipeStartXRef = useRef<number | null>(null);
  const swipeTriggeredRef = useRef(false);

  // Multiplayer Room State (up to 4 players, single-file grid, shared traffic seed)
  const [openRooms, setOpenRooms] = useState<RaceRoomSnapshot[]>([]);
  const [mpRoom, setMpRoom] = useState<RaceRoomSnapshot | null>(null);
  const [mpMembersLive, setMpMembersLive] = useState<RaceRoomMember[]>([]);
  const [mpStandingsFinal, setMpStandingsFinal] = useState<RaceRoomMember[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpBusy, setMpBusy] = useState(false);
  const [countdownLabel, setCountdownLabel] = useState<string | null>(null);
  const [spectateInfo, setSpectateInfo] = useState<{
    uid: string;
    nickname: string;
    speedKmh: number;
    distanceM: number;
    aliveCount: number;
    paintColor: string;
    allDone: boolean;
  } | null>(null);
  const spectateTargetUidRef = useRef<string | null>(null);
  const spectatingActiveRef = useRef(false);
  const spectateCycleRef = useRef<(dir: -1 | 1) => void>(() => {});
  const spectateExitRef = useRef<() => void>(() => {});
  const spectateSavedRef = useRef(false);
  const mpRoomRef = useRef<RaceRoomSnapshot | null>(null);
  mpRoomRef.current = mpRoom;
  const mpServerOffsetMsRef = useRef<number>(0);
  const mpLiveRivalsRef = useRef<Map<string, RaceRoomMember>>(new Map());
  const mpRivalLastUpdateRef = useRef<Map<string, number>>(new Map());
  const activeMpRunRef = useRef<{
    roomId: string;
    seed: number;
    startAtMs: number;
    mySlot: number;
    maxSlot: number;
    myUid: string;
  } | null>(null);
  const lastRoomMembersRef = useRef<RaceRoomMember[]>([]);
  const onSendWsRef = useRef(onSendWs);
  onSendWsRef.current = onSendWs;
  const currentUserUidRef = useRef(currentUserUid ?? '');
  currentUserUidRef.current = currentUserUid ?? '';
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const autoJoinHandledRef = useRef<string | null>(null);

  const onApplyStateRef = useRef(onApplyState);
  onApplyStateRef.current = onApplyState;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const activeOwnedCarRef = useRef(activeOwnedCar);
  activeOwnedCarRef.current = activeOwnedCar;
  const activeModelRef = useRef(activeModel);
  activeModelRef.current = activeModel;
  const effectiveStatsRef = useRef(effectiveStats);
  effectiveStatsRef.current = effectiveStats;

  const getMyCarPayload = useCallback(() => {
    const car = activeOwnedCarRef.current;
    const mod = activeModelRef.current;
    return {
      paintColor: car?.paintColor ?? '#DC2626',
      neonColor: car?.neonColor ?? '#38BDF8',
      carStyle: mod?.style ?? 'coupe',
      carName: mod?.name ?? 'Deportivo',
      engineLevel: car?.engineLevel ?? 1,
    };
  }, []);

  useEffect(() => {
    return subscribeAudioSettings(() => {
      if (!isSoundEnabled()) setMuted(true);
    });
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    setDailyCap(activeCarBonus.dailyCap);
  }, [activeCarBonus.dailyCap]);

  const fetchLeaderboard = useCallback(async () => {
    setLoadingBoard(true);
    try {
      const qs = activeOwnedCar ? `?carId=${activeOwnedCar.id}` : '';
      const res = await authFetch(`/api/highway/leaderboard${qs}`);
      if (res.ok) {
        const data = (await res.json()) as {
          leaderboard: HighwayLeaderboardEntry[];
          personalBest: HighwayLeaderboardEntry | null;
          earnedToday: number;
          dailyCap?: number;
        };
        setLeaderboard(data.leaderboard ?? []);
        setPersonalBest(data.personalBest ?? null);
        setEarnedToday(data.earnedToday ?? 0);
        if (typeof data.dailyCap === 'number' && data.dailyCap > 0) {
          setDailyCap(data.dailyCap);
        }
      }
    } catch {
      // ignore network error
    } finally {
      setLoadingBoard(false);
    }
  }, [activeOwnedCar]);

  useEffect(() => {
    void fetchLeaderboard();
  }, [fetchLeaderboard]);

  const shiftLane = useCallback((delta: -1 | 1) => {
    const next = Math.max(0, Math.min(2, laneRef.current + delta)) as 0 | 1 | 2;
    holdSteerCooldownRef.current = 0.28;
    if (next !== laneRef.current) {
      laneRef.current = next;
      setHudLane(next);
      if (!mutedRef.current) {
        sfx.tap();
      }
    }
  }, []);

  const handleServiceActiveCar = useCallback(
    async (action: 'repair' | 'refuel' | 'full') => {
      if (!activeOwnedCar || servicing) return;
      setServicing(action);
      try {
        const res = await authFetch(`/api/cars/${activeOwnedCar.id}/service`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          cost?: number;
          label?: string;
          state?: BootstrapResponse;
          error?: string;
        };
        if (!res.ok) {
          onNotify(data.error || 'No se pudo dar servicio al coche.');
          return;
        }
        sfx.buy();
        if (data.state) onApplyState(data.state);
        const costTxt =
          typeof data.cost === 'number' && data.cost > 0
            ? ` (-${data.cost.toLocaleString('es-ES')} GZC)`
            : '';
        onNotify(`${data.label ?? 'Puesta a punto lista'}${costTxt}.`);
      } catch {
        onNotify('Error de conexión al reparar o repostar.');
      } finally {
        setServicing(null);
      }
    },
    [activeOwnedCar, onApplyState, onNotify, servicing],
  );

  const startRunInternal = useCallback(
    async (isMultiplayer: boolean, raceRoomId?: string) => {
      if (!activeOwnedCarRef.current) {
        onNotifyRef.current(
          'Solo puedes entrar a Carrera Online con un coche en propiedad (no robado).',
        );
        return false;
      }
      if (activeOwnedCarRef.current.conditionPct <= 0 || activeOwnedCarRef.current.fuelPct <= 0) {
        onNotifyRef.current(
          activeOwnedCarRef.current.conditionPct <= 0 && activeOwnedCarRef.current.fuelPct <= 0
            ? 'Tu coche está averiado y sin gasolina. Repáralo y reposta antes de entrar.'
            : activeOwnedCarRef.current.conditionPct <= 0
              ? 'Tu coche necesita reparación (0% estado) antes de salir a Carrera Online.'
              : 'Tu coche está sin gasolina (0%). Reposta antes de salir a Carrera Online.',
        );
        return false;
      }
      setStarting(true);
      try {
        const res = await authFetch('/api/highway/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            carId: activeOwnedCarRef.current.id,
            ...(isMultiplayer && raceRoomId ? { roomId: raceRoomId } : {}),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          runToken?: string;
          earnedToday?: number;
          dailyCap?: number;
          error?: string;
        };
        if (!res.ok || !data.runToken) {
          onNotifyRef.current(data.error || 'No se pudo entrar en Carrera Online.');
          if (!isMultiplayer) return false;
        } else {
          runTokenRef.current = data.runToken;
          if (typeof data.earnedToday === 'number') setEarnedToday(data.earnedToday);
          if (typeof data.dailyCap === 'number' && data.dailyCap > 0) setDailyCap(data.dailyCap);
        }
        liveRunStatsRef.current = {
          distanceMeters: 0,
          topSpeedKmh: 0,
          dodgedCount: 0,
          nearMissCount: 0,
        };
        laneRef.current = 1;
        spectatingActiveRef.current = false;
        spectateTargetUidRef.current = null;
        spectateSavedRef.current = false;
        setSpectateInfo(null);
        setHudLane(1);
        setHudSpeedKmh(isMultiplayer ? 0 : 165);
        setHudDistanceM(0);
        setHudDodged(0);
        setHudNearMiss(0);
        setNearMissBanner(null);
        setFinishResult(null);
        setLastRunStats(null);
        if (!isMultiplayer) {
          activeMpRunRef.current = null;
          setMpStandingsFinal([]);
          setCountdownLabel(null);
        }
        setPhase('playing');
        return true;
      } catch {
        onNotifyRef.current('Error de conexión al entrar en Carrera Online.');
        return false;
      } finally {
        setStarting(false);
      }
    },
    [],
  );

  const startRunInternalRef = useRef(startRunInternal);
  startRunInternalRef.current = startRunInternal;

  // Request open rooms + subscribe to real-time Carrera Online WS events
  useEffect(() => {
    if (!onSendWs) return;
    onSendWs({ type: 'race:list' });
  }, [onSendWs]);

  useEffect(() => {
    if (!onSubscribeRace) return;
    return onSubscribeRace((msg) => {
      const t = msg.type;
      if (t === 'race:rooms_updated' && Array.isArray(msg.rooms)) {
        setOpenRooms(msg.rooms as RaceRoomSnapshot[]);
      } else if (t === 'race:joined' && msg.room && typeof msg.room === 'object') {
        const room = msg.room as RaceRoomSnapshot;
        const nowTs = Date.now();
        setMpBusy(false);
        setMpError(null);
        setMpRoom(room);
        lastRoomMembersRef.current = room.members;
        mpLiveRivalsRef.current.clear();
        mpRivalLastUpdateRef.current.clear();
        for (const m of room.members) {
          mpLiveRivalsRef.current.set(m.uid, m);
          mpRivalLastUpdateRef.current.set(m.uid, nowTs);
        }
        setMpMembersLive([...room.members]);
      } else if (t === 'race:room_updated' && msg.room && typeof msg.room === 'object') {
        const room = msg.room as RaceRoomSnapshot;
        if (!mpRoomRef.current || mpRoomRef.current.roomId === room.roomId) {
          const nowTs = Date.now();
          setMpRoom(room);
          lastRoomMembersRef.current = room.members;
          const memberUids = new Set(room.members.map((m) => m.uid));
          for (const m of room.members) {
            const existing = mpLiveRivalsRef.current.get(m.uid);
            if (!existing || phaseRef.current !== 'playing') {
              mpLiveRivalsRef.current.set(m.uid, m);
              mpRivalLastUpdateRef.current.set(m.uid, nowTs);
            } else if (m.crashed && !existing.crashed) {
              mpLiveRivalsRef.current.set(m.uid, { ...existing, crashed: true, speedKmh: 0, isBraking: true });
              mpRivalLastUpdateRef.current.set(m.uid, nowTs);
            }
          }
          if (room.status === 'lobby') {
            for (const k of Array.from(mpLiveRivalsRef.current.keys())) {
              if (!memberUids.has(k)) {
                mpLiveRivalsRef.current.delete(k);
                mpRivalLastUpdateRef.current.delete(k);
              }
            }
          } else if (phaseRef.current === 'playing') {
            // Mark any vanished driver as crashed so spectators switch immediately
            for (const [k, existing] of Array.from(mpLiveRivalsRef.current.entries())) {
              if (!memberUids.has(k) && !existing.crashed) {
                mpLiveRivalsRef.current.set(k, { ...existing, crashed: true, speedKmh: 0, isBraking: true });
                mpRivalLastUpdateRef.current.set(k, nowTs);
              }
            }
          }
          setMpMembersLive(Array.from(mpLiveRivalsRef.current.values()));
        }
      } else if (t === 'race:left' || t === 'race:room_closed') {
        if (
          t === 'race:room_closed' &&
          typeof msg.roomId === 'string' &&
          mpRoomRef.current?.roomId !== msg.roomId
        ) {
          return;
        }
        setMpBusy(false);
        if (phaseRef.current !== 'playing') {
          setMpRoom(null);
          mpLiveRivalsRef.current.clear();
          mpRivalLastUpdateRef.current.clear();
          setMpMembersLive([]);
        }
      } else if (t === 'race:error' && typeof msg.error === 'string') {
        setMpBusy(false);
        setMpError(msg.error);
        onNotifyRef.current(msg.error);
      } else if (t === 'race:started' && msg.room && typeof msg.room === 'object') {
        const room = msg.room as RaceRoomSnapshot;
        const nowTs = Date.now();
        const serverNow = typeof msg.serverTimeMs === 'number' ? msg.serverTimeMs : nowTs;
        mpServerOffsetMsRef.current = serverNow - nowTs;
        setMpBusy(false);
        setMpError(null);
        setMpRoom(room);
        lastRoomMembersRef.current = room.members;
        mpLiveRivalsRef.current.clear();
        mpRivalLastUpdateRef.current.clear();
        for (const m of room.members) {
          mpLiveRivalsRef.current.set(m.uid, m);
          mpRivalLastUpdateRef.current.set(m.uid, nowTs);
        }
        setMpMembersLive([...room.members]);

        const myUid = currentUserUidRef.current;
        const me =
          room.members.find((m) => m.uid === myUid) ??
          room.members.find((m) => m.userId === currentUserId);
        const maxSlot = room.members.reduce((acc, m) => Math.max(acc, m.slotIndex), 0);
        const mySlot = me?.slotIndex ?? maxSlot;
        activeMpRunRef.current = {
          roomId: room.roomId,
          seed: room.trafficSeed,
          startAtMs: room.startAtMs,
          mySlot,
          maxSlot,
          myUid: me?.uid ?? myUid,
        };
        setCountdownLabel('3');
        void startRunInternalRef.current(true, room.roomId).then((ok) => {
          if (!ok) {
            activeMpRunRef.current = null;
            setCountdownLabel(null);
          }
        });
      } else if (t === 'race:player_updated' && msg.member && typeof msg.member === 'object') {
        const m = msg.member as RaceRoomMember;
        if (activeMpRunRef.current && msg.roomId === activeMpRunRef.current.roomId) {
          const existing = mpLiveRivalsRef.current.get(m.uid);
          // Ignore stale alive packets once a racer has already crashed/disconnected
          if (existing?.crashed && !m.crashed) return;
          const isCrashed = Boolean(m.crashed || msg.disconnected);
          const nextMember: RaceRoomMember = {
            ...m,
            crashed: isCrashed,
            speedKmh: isCrashed ? 0 : m.speedKmh,
            isBraking: isCrashed ? true : m.isBraking,
            distanceM: existing ? Math.max(existing.distanceM, m.distanceM) : m.distanceM,
          };
          mpLiveRivalsRef.current.set(m.uid, nextMember);
          mpRivalLastUpdateRef.current.set(m.uid, Date.now());
        }
      }
    });
  }, [currentUserId, onSubscribeRace]);

  // Auto-join when clicking global invite notification
  useEffect(() => {
    if (!initialJoinRoomId || autoJoinHandledRef.current === initialJoinRoomId) return;
    if (!activeOwnedCar || activeOwnedCar.conditionPct <= 0 || activeOwnedCar.fuelPct <= 0) {
      autoJoinHandledRef.current = initialJoinRoomId;
      setMpError(
        !activeOwnedCar
          ? 'Necesitas comprar un coche en el Concesionario para unirte a la sala.'
          : 'Repara o reposta tu coche antes de unirte a la sala.',
      );
      onConsumedJoinRoomId?.();
      return;
    }
    if (!onSendWs) {
      return;
    }
    autoJoinHandledRef.current = initialJoinRoomId;
    setMpBusy(true);
    setMpError(null);
    onSendWs({
      type: 'race:join',
      roomId: initialJoinRoomId,
      car: getMyCarPayload(),
    });
    onConsumedJoinRoomId?.();
  }, [activeOwnedCar, getMyCarPayload, initialJoinRoomId, onConsumedJoinRoomId, onSendWs]);

  // Ensure leaving lobby room if modal unmounts
  useEffect(() => {
    return () => {
      if (mpRoomRef.current && onSendWsRef.current) {
        onSendWsRef.current({ type: 'race:leave' });
      }
    };
  }, []);

  const handleCreateMpRoom = useCallback(() => {
    if (!onSendWs) {
      onNotify('Conexión en tiempo real no disponible ahora mismo.');
      return;
    }
    if (!activeOwnedCar || activeOwnedCar.conditionPct <= 0 || activeOwnedCar.fuelPct <= 0) {
      onNotify('Necesitas tu coche propio en buen estado y con gasolina para crear sala.');
      return;
    }
    sfx.tap();
    setMpBusy(true);
    setMpError(null);
    onSendWs({
      type: 'race:create',
      car: getMyCarPayload(),
    });
    onNotify('Sala creada · Se ha enviado aviso a todos los jugadores conectados.');
  }, [activeOwnedCar, getMyCarPayload, onNotify, onSendWs]);

  const handleJoinMpRoom = useCallback(
    (roomId: string) => {
      if (!onSendWs) return;
      if (!activeOwnedCar || activeOwnedCar.conditionPct <= 0 || activeOwnedCar.fuelPct <= 0) {
        onNotify('Necesitas tu coche propio en buen estado y con gasolina para unirte.');
        return;
      }
      sfx.tap();
      setMpBusy(true);
      setMpError(null);
      onSendWs({
        type: 'race:join',
        roomId,
        car: getMyCarPayload(),
      });
    },
    [activeOwnedCar, getMyCarPayload, onNotify, onSendWs],
  );

  const handleLeaveMpRoom = useCallback(() => {
    sfx.tap();
    if (onSendWs) onSendWs({ type: 'race:leave' });
    setMpRoom(null);
    setMpError(null);
    mpLiveRivalsRef.current.clear();
    setMpMembersLive([]);
  }, [onSendWs]);

  const handleStartMpRoom = useCallback(() => {
    if (!onSendWs || !mpRoom) return;
    sfx.tap();
    setMpBusy(true);
    setMpError(null);
    onSendWs({ type: 'race:start', roomId: mpRoom.roomId });
  }, [mpRoom, onSendWs]);

  const handleSafeClose = useCallback(() => {
    if (mpRoomRef.current && onSendWsRef.current) {
      onSendWsRef.current({ type: 'race:leave' });
    }
    activeMpRunRef.current = null;
    const token = runTokenRef.current;
    if (phase === 'playing' && token) {
      runTokenRef.current = null;
      const stats = liveRunStatsRef.current;
      void authFetch('/api/highway/finish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          runToken: token,
          ...stats,
        }),
      })
        .then(async (res) => {
          if (res.ok) {
            const data = (await res.json().catch(() => null)) as HighwayFinishResult | null;
            if (data?.state) onApplyStateRef.current(data.state);
          }
        })
        .catch(() => {});
    }
    onClose();
  }, [onClose, phase]);

  const handleStartRun = useCallback(async () => {
    if (starting) return;
    if (earnedToday >= dailyCap) {
      onNotify(
        `Has alcanzado el límite diario de ${dailyCap.toLocaleString('es-ES')} GZC en un jugador. Puedes seguir creando y jugando carreras multijugador (sin ganar monedas).`,
      );
      return;
    }
    if (mpRoomRef.current && onSendWsRef.current) {
      onSendWsRef.current({ type: 'race:leave' });
      setMpRoom(null);
    }
    activeMpRunRef.current = null;
    await startRunInternal(false);
  }, [dailyCap, earnedToday, onNotify, startRunInternal, starting]);

  const persistHighwayFinish = useCallback(
    async (stats: {
      distanceMeters: number;
      topSpeedKmh: number;
      dodgedCount: number;
      nearMissCount: number;
    }) => {
      const token = runTokenRef.current;
      runTokenRef.current = null;
      if (!token) return;
      spectateSavedRef.current = true;
      setFinishing(true);
      try {
        const res = await authFetch('/api/highway/finish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            runToken: token,
            ...stats,
          }),
        });
        const data = (await res.json().catch(() => null)) as HighwayFinishResult | null;
        if (res.ok && data) {
          setFinishResult(data);
          setLeaderboard(data.leaderboard ?? []);
          if (data.personalBest) setPersonalBest(data.personalBest);
          const nextCap = data.dailyCap ?? activeCarBonus.dailyCap;
          setDailyCap(nextCap);
          if (typeof data.dailyRemainingGzc === 'number') {
            setEarnedToday(Math.max(0, nextCap - data.dailyRemainingGzc));
          }
          if (data.state) {
            onApplyStateRef.current(data.state);
          }
          if (data.isNewRecord && stats.distanceMeters >= 500) {
            onNotifyRef.current(
              `¡Nuevo récord en Carrera Online: ${stats.distanceMeters.toLocaleString('es-ES')} m!`,
            );
          }
        }
      } catch {
        // ignore
      } finally {
        setFinishing(false);
      }
    },
    [activeCarBonus.dailyCap],
  );

  const persistHighwayFinishRef = useRef(persistHighwayFinish);
  persistHighwayFinishRef.current = persistHighwayFinish;

  const handleCrashFinish = useCallback(
    async (stats: {
      distanceMeters: number;
      topSpeedKmh: number;
      dodgedCount: number;
      nearMissCount: number;
    }) => {
      spectatingActiveRef.current = false;
      spectateTargetUidRef.current = null;
      setSpectateInfo(null);
      if (activeMpRunRef.current) {
        const snap = Array.from(mpLiveRivalsRef.current.values()).sort(
          (a, b) => b.distanceM - a.distanceM,
        );
        setMpStandingsFinal(snap);
        activeMpRunRef.current = null;
        if (onSendWsRef.current) {
          onSendWsRef.current({ type: 'race:leave' });
        }
        setMpRoom(null);
      }
      setCountdownLabel(null);
      setLastRunStats(stats);
      setPhase('result');
      if (!spectateSavedRef.current && runTokenRef.current) {
        await persistHighwayFinish(stats);
      }
      spectateSavedRef.current = false;
    },
    [persistHighwayFinish],
  );

  const handleCrashFinishRef = useRef(handleCrashFinish);
  handleCrashFinishRef.current = handleCrashFinish;

  // Keyboard controls while playing or escaping
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSafeClose();
        return;
      }
      if (phase !== 'playing') return;
      if (e.repeat) return;
      if (spectatingActiveRef.current) {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          e.preventDefault();
          spectateCycleRef.current(-1);
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          e.preventDefault();
          spectateCycleRef.current(1);
        }
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        steerLeftHoldRef.current = true;
        shiftLane(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        steerRightHoldRef.current = true;
        shiftLane(1);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        gasHoldRef.current = true;
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        brakeHoldRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        steerLeftHoldRef.current = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        steerRightHoldRef.current = false;
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        gasHoldRef.current = false;
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        brakeHoldRef.current = false;
      }
    };
    const onBlur = () => {
      steerLeftHoldRef.current = false;
      steerRightHoldRef.current = false;
      gasHoldRef.current = false;
      brakeHoldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleSafeClose, phase, shiftLane]);

  // First-Person AAA Hyperrealistic Three.js WebGL Highway Simulation
  useEffect(() => {
    if (phase !== 'playing') return;
    const host = canvasHostRef.current;
    if (!host) return;

    const simOwnedCar = activeOwnedCarRef.current;
    const simModel = activeModelRef.current;
    const simStats = effectiveStatsRef.current;

    gasHoldRef.current = false;
    brakeHoldRef.current = false;
    steerLeftHoldRef.current = false;
    steerRightHoldRef.current = false;

    const initQ = HIGHWAY_QUALITY_PRESETS[qualityTierRef.current];

    const studio = createStudioRenderer(host);
    const { renderer, isSoftwareGl, envMap, afterDraw } = studio;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl && initQ.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = true;

    const maxAnisotropy = isSoftwareGl
      ? 1
      : Math.min(8, renderer.capabilities.getMaxAnisotropy?.() ?? 4);
    const dprNative = Math.min(window.devicePixelRatio || 1, 2);
    let adaptivePixelRatio = Math.min(dprNative, initQ.maxPixelRatio);
    renderer.setPixelRatio(adaptivePixelRatio);

    const rect = host.getBoundingClientRect();
    let viewW = Math.max(280, rect.width || window.innerWidth);
    let viewH = Math.max(240, rect.height || window.innerHeight);
    renderer.setSize(viewW, viewH, false);

    // Procedural PBR Texture Pack & Shared Traffic Geometry/Material Cache
    const texPack = createHighwayTexturePack(maxAnisotropy);
    const trafficCache = getSharedTrafficCache(texPack, initQ.enableClearcoat);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#8FB8D8');
    const highwayFog = new THREE.FogExp2('#C2DAEC', 0.0042);
    scene.fog = highwayFog;
    scene.environment = envMap;

    const { mesh: skyDomeMesh, material: skyDomeMat } = createHighwaySkyDome();
    scene.add(skyDomeMesh);

    const camera = new THREE.PerspectiveCamera(70, viewW / viewH, 0.15, 360);
    camera.position.set(0, 1.18, 0);

    // Dynamic World Lighting (Sun by day, Moon by night, synced live with worldTime!)
    const hemi = new THREE.HemisphereLight(0xbce0ff, 0x3b4936, 0.9);
    const keyLight = new THREE.DirectionalLight(0xfff4dd, 2.2);
    keyLight.position.set(32, 48, 22);
    keyLight.castShadow = !isSoftwareGl && initQ.shadows;
    keyLight.shadow.mapSize.set(initQ.shadowMapSize, initQ.shadowMapSize);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 160;
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 34;
    keyLight.shadow.camera.bottom = -48;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.03;
    scene.add(hemi, keyLight, keyLight.target);
    keyLight.target.position.set(0, 0, -24);

    const rimLight = new THREE.DirectionalLight(0xa5d8ff, 0.45);
    rimLight.position.set(-28, 18, -45);
    scene.add(rimLight);

    // Optional Post-Processing Composer (half-res Bloom + Cinematic Motion Blur / DoF / Grade)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let cinematicPass: ShaderPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(adaptivePixelRatio);
      composer.setSize(viewW, viewH);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(viewW * 0.5)), Math.max(1, Math.floor(viewH * 0.5))),
        0.38,
        0.52,
        0.88,
      );
      bloomPass.enabled = initQ.enableBloom;
      composer.addPass(bloomPass);
      cinematicPass = new ShaderPass(HighwayCinematicShader);
      cinematicPass.enabled = initQ.enableCinematicPass;
      composer.addPass(cinematicPass);
      composer.addPass(new OutputPass());
    }

    // =========================================================================
    // Infinite 3-Lane Spanish Highway Track (Wet PBR Asphalt + Scrolling Maps)
    // =========================================================================
    const trackGroup = new THREE.Group();
    scene.add(trackGroup);

    // Configure PBR tiling repeats so maps scroll seamlessly underneath the car
    const ROAD_LEN = 360;
    const ROAD_TILE_M = 18;
    const roadRepeatY = ROAD_LEN / ROAD_TILE_M;
    for (const tex of [texPack.asphalt.map, texPack.asphalt.normalMap, texPack.asphalt.roughnessMap]) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1.0, roadRepeatY);
    }

    const GROUND_LEN = 360;
    const GROUND_TILE_M = 28;
    for (const tex of [texPack.ground.map, texPack.ground.normalMap, texPack.ground.roughnessMap]) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(9, GROUND_LEN / GROUND_TILE_M);
    }

    const RAIL_TILE_M = 12;
    for (const tex of [
      texPack.guardrail.map,
      texPack.guardrail.normalMap,
      texPack.guardrail.roughnessMap,
    ]) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(ROAD_LEN / RAIL_TILE_M, 1);
    }
    if (texPack.guardrail.metalnessMap) {
      texPack.guardrail.metalnessMap.wrapS = THREE.RepeatWrapping;
      texPack.guardrail.metalnessMap.wrapT = THREE.RepeatWrapping;
      texPack.guardrail.metalnessMap.repeat.set(ROAD_LEN / RAIL_TILE_M, 1);
    }

    const groundMat = new THREE.MeshStandardMaterial({
      map: texPack.ground.map,
      normalMap: texPack.ground.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: texPack.ground.roughnessMap,
      roughness: 0.96,
      metalness: 0.02,
    });
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(240, GROUND_LEN), groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.set(0, -0.05, -155);
    groundMesh.receiveShadow = true;
    trackGroup.add(groundMesh);

    // Asphalt shoulder beds (gravel strip between edge line & Armco rail)
    const shoulderMat = new THREE.MeshStandardMaterial({
      color: 0x3b3e42,
      roughness: 0.92,
      metalness: 0.04,
    });
    for (const sx of [-5.88, 5.88]) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.05, ROAD_LEN), shoulderMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(sx, -0.008, -155);
      trackGroup.add(sh);
    }

    const wetAsphalt = createWetAsphaltMaterial(texPack);
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(12.2, ROAD_LEN), wetAsphalt.material);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, 0, -155);
    roadMesh.receiveShadow = true;
    trackGroup.add(roadMesh);

    // Reflective painted shoulder edge lines
    const lineMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      emissive: 0x334155,
      emissiveIntensity: 0.15,
      roughness: 0.42,
      metalness: 0.05,
    });
    for (const sx of [-5.4, 5.4]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.18, ROAD_LEN), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(sx, 0.015, -155);
      trackGroup.add(line);
    }

    // Corrugated galvanized Armco crash guardrails left & right
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: texPack.guardrail.map,
      normalMap: texPack.guardrail.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: texPack.guardrail.roughnessMap,
      metalnessMap: texPack.guardrail.metalnessMap,
      metalness: 0.86,
      roughness: 0.34,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.82,
      roughness: 0.28,
    });
    const darkPostMat = new THREE.MeshStandardMaterial({
      color: 0x2f3b4a,
      roughness: 0.56,
      metalness: 0.6,
    });
    for (const gx of [-6.35, 6.35]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, ROAD_LEN), railMat);
      rail.position.set(gx, 0.62, -155);
      rail.receiveShadow = true;
      trackGroup.add(rail);
    }

    // Instanced dashed lane dividers (2 dividers × 24 dashes)
    const dashStep = 14;
    const dashCountPerLane = 24;
    const dashTotal = dashCountPerLane * 2;
    const dashGeo = new THREE.PlaneGeometry(0.16, 5.4);
    dashGeo.rotateX(-Math.PI / 2);
    const dashInst = new THREE.InstancedMesh(dashGeo, lineMat, dashTotal);
    const dashZ = new Float32Array(dashTotal);
    const dashX = new Float32Array(dashTotal);
    const _m4 = new THREE.Matrix4();
    const _pos = new THREE.Vector3();
    const _quat = new THREE.Quaternion();
    const _scl = new THREE.Vector3(1, 1, 1);
    const _euler = new THREE.Euler();
    const _col = new THREE.Color();
    for (let i = 0; i < dashCountPerLane; i++) {
      const zPos = 8 - i * dashStep;
      for (let s = 0; s < 2; s++) {
        const idx = i * 2 + s;
        dashX[idx] = s === 0 ? -1.8 : 1.8;
        dashZ[idx] = zPos;
        _m4.makeTranslation(dashX[idx], 0.018, zPos);
        dashInst.setMatrixAt(idx, _m4);
      }
    }
    dashInst.instanceMatrix.needsUpdate = true;
    dashInst.frustumCulled = false;
    trackGroup.add(dashInst);

    // Instanced cat's-eye road reflectors (captafaros — bright guide pins at night!)
    const catCountPerLine = 26;
    const catTotal = catCountPerLine * 4;
    const catGeo = new THREE.BoxGeometry(0.14, 0.04, 0.22);
    const catMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const catInst = new THREE.InstancedMesh(catGeo, catMat, catTotal);
    const catX = new Float32Array(catTotal);
    const catZ = new Float32Array(catTotal);
    const catXs = [-5.4, -1.8, 1.8, 5.4];
    for (let i = 0; i < catCountPerLine; i++) {
      const zPos = 10 - i * 11;
      for (let s = 0; s < 4; s++) {
        const idx = i * 4 + s;
        catX[idx] = catXs[s];
        catZ[idx] = zPos;
        _m4.makeTranslation(catX[idx], 0.024, zPos);
        catInst.setMatrixAt(idx, _m4);
        catInst.setColorAt(idx, _col.setHex(s === 0 || s === 3 ? 0xfbbf24 : 0xe0f2fe));
      }
    }
    catInst.instanceMatrix.needsUpdate = true;
    if (catInst.instanceColor) catInst.instanceColor.needsUpdate = true;
    catInst.frustumCulled = false;
    trackGroup.add(catInst);

    // Instanced guardrail posts (2 sides × 30 posts)
    const postRows = 30;
    const postTotal = postRows * 2;
    const postStep = 9;
    const postGeo = new THREE.BoxGeometry(0.15, 0.78, 0.14);
    const postInst = new THREE.InstancedMesh(postGeo, darkPostMat, postTotal);
    const postX = new Float32Array(postTotal);
    const postZ = new Float32Array(postTotal);
    for (let i = 0; i < postRows; i++) {
      const zPos = 12 - i * postStep;
      for (let s = 0; s < 2; s++) {
        const idx = i * 2 + s;
        postX[idx] = s === 0 ? -6.42 : 6.42;
        postZ[idx] = zPos;
        _m4.makeTranslation(postX[idx], 0.39, zPos);
        postInst.setMatrixAt(idx, _m4);
      }
    }
    postInst.instanceMatrix.needsUpdate = true;
    postInst.frustumCulled = false;
    trackGroup.add(postInst);

    // Instanced Mediterranean Olive & Pine Trees (trunk + 2-lobe organic canopy)
    const MAX_TREES = 64;
    const treeSpan = 288;
    const treeX = new Float32Array(MAX_TREES);
    const treeZ = new Float32Array(MAX_TREES);
    const treeScale = new Float32Array(MAX_TREES);
    const treeRot = new Float32Array(MAX_TREES);
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1.9, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.94 });
    const canopyGeoA = new THREE.DodecahedronGeometry(1.55, 1);
    canopyGeoA.scale(1.18, 0.85, 1.12);
    const canopyGeoB = new THREE.DodecahedronGeometry(1.12, 1);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, MAX_TREES);
    const canopyInstA = new THREE.InstancedMesh(canopyGeoA, canopyMat, MAX_TREES);
    const canopyInstB = new THREE.InstancedMesh(canopyGeoB, canopyMat, MAX_TREES);
    const oliveTones = [0x355c32, 0x456b38, 0x2b4d2b, 0x516e3a, 0x3b633c];
    for (let i = 0; i < MAX_TREES; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hash = Math.sin(i * 127.1 + 31.7) * 43758.5453;
      const rnd = hash - Math.floor(hash);
      treeX[i] = side * (10.5 + rnd * 28.0);
      treeZ[i] = 16 - (i / MAX_TREES) * treeSpan;
      treeScale[i] = 0.8 + rnd * 0.72;
      treeRot[i] = rnd * Math.PI * 2;
      _col.setHex(oliveTones[i % oliveTones.length]);
      canopyInstA.setColorAt(i, _col);
      _col.multiplyScalar(1.14);
      canopyInstB.setColorAt(i, _col);
    }
    if (canopyInstA.instanceColor) canopyInstA.instanceColor.needsUpdate = true;
    if (canopyInstB.instanceColor) canopyInstB.instanceColor.needsUpdate = true;
    trunkInst.count = initQ.treeCount;
    canopyInstA.count = initQ.treeCount;
    canopyInstB.count = initQ.treeCount;
    trunkInst.frustumCulled = false;
    canopyInstA.frustumCulled = false;
    canopyInstB.frustumCulled = false;
    trackGroup.add(trunkInst, canopyInstA, canopyInstB);

    // Instanced Rolling Andalusian Hills framing horizon beyond shoulders
    const MAX_HILLS = 30;
    const hillSpan = 340;
    const hillGeo = new THREE.SphereGeometry(28, 12, 8);
    hillGeo.scale(1.8, 0.42, 1.35);
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
    });
    const hillInst = new THREE.InstancedMesh(hillGeo, hillMat, MAX_HILLS);
    const hillX = new Float32Array(MAX_HILLS);
    const hillZ = new Float32Array(MAX_HILLS);
    const hillSX = new Float32Array(MAX_HILLS);
    const hillSY = new Float32Array(MAX_HILLS);
    const hillColors = [0x4c6838, 0x5c723f, 0x677544, 0x456034];
    for (let i = 0; i < MAX_HILLS; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hash = Math.sin(i * 91.7 + 12.3) * 18423.2;
      const rnd = hash - Math.floor(hash);
      hillX[i] = side * (62 + rnd * 46);
      hillZ[i] = 20 - (i / MAX_HILLS) * hillSpan;
      hillSX[i] = 0.8 + rnd * 0.95;
      hillSY[i] = 0.55 + rnd * 0.78;
      _col.setHex(hillColors[i % hillColors.length]);
      hillInst.setColorAt(i, _col);
    }
    if (hillInst.instanceColor) hillInst.instanceColor.needsUpdate = true;
    hillInst.count = initQ.hillCount;
    hillInst.frustumCulled = false;
    trackGroup.add(hillInst);

    // Instanced Streetlamps (pole + arm + emissive bulb + additive wet ground light pool!)
    const MAX_LAMPS = 28;
    const lampSpan = 280;
    const lampSide = new Int8Array(MAX_LAMPS);
    const lampZ = new Float32Array(MAX_LAMPS);
    const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8);
    const lampArmGeo = new THREE.BoxGeometry(1.9, 0.1, 0.12);
    const lampBulbGeo = new THREE.BoxGeometry(0.56, 0.09, 0.28);
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const lampPoolGeo = new THREE.PlaneGeometry(9.6, 12.5);
    lampPoolGeo.rotateX(-Math.PI / 2);
    const lampPoolMat = new THREE.MeshBasicMaterial({
      map: texPack.lightPool,
      color: 0xffdca0,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lampPoleInst = new THREE.InstancedMesh(lampPoleGeo, darkPostMat, MAX_LAMPS);
    const lampArmInst = new THREE.InstancedMesh(lampArmGeo, darkPostMat, MAX_LAMPS);
    const lampBulbInst = new THREE.InstancedMesh(lampBulbGeo, lampBulbMat, MAX_LAMPS);
    const lampPoolInst = new THREE.InstancedMesh(lampPoolGeo, lampPoolMat, MAX_LAMPS);
    for (let i = 0; i < MAX_LAMPS; i++) {
      lampSide[i] = i % 2 === 0 ? -1 : 1;
      lampZ[i] = 10 - (i / MAX_LAMPS) * lampSpan;
    }
    lampPoleInst.count = initQ.lampCount;
    lampArmInst.count = initQ.lampCount;
    lampBulbInst.count = initQ.lampCount;
    lampPoolInst.count = initQ.lampCount;
    lampPoleInst.frustumCulled = false;
    lampArmInst.frustumCulled = false;
    lampBulbInst.frustumCulled = false;
    lampPoolInst.frustumCulled = false;
    trackGroup.add(lampPoleInst, lampArmInst, lampBulbInst, lampPoolInst);

    const updateTreeMatrices = (count: number) => {
      for (let i = 0; i < count; i++) {
        const s = treeScale[i];
        _pos.set(treeX[i], 0.95 * s, treeZ[i]);
        _euler.set(0, treeRot[i], 0);
        _quat.setFromEuler(_euler);
        _scl.set(s, s, s);
        _m4.compose(_pos, _quat, _scl);
        trunkInst.setMatrixAt(i, _m4);

        _pos.set(treeX[i], 2.55 * s, treeZ[i]);
        _m4.compose(_pos, _quat, _scl);
        canopyInstA.setMatrixAt(i, _m4);

        _pos.set(treeX[i] + 0.6 * s, 3.05 * s, treeZ[i] - 0.35 * s);
        _m4.compose(_pos, _quat, _scl);
        canopyInstB.setMatrixAt(i, _m4);
      }
      trunkInst.count = count;
      canopyInstA.count = count;
      canopyInstB.count = count;
      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInstA.instanceMatrix.needsUpdate = true;
      canopyInstB.instanceMatrix.needsUpdate = true;
    };

    const updateHillMatrices = (count: number) => {
      _quat.identity();
      for (let i = 0; i < count; i++) {
        _pos.set(hillX[i], -2.2, hillZ[i]);
        _scl.set(hillSX[i], hillSY[i], hillSX[i]);
        _m4.compose(_pos, _quat, _scl);
        hillInst.setMatrixAt(i, _m4);
      }
      hillInst.count = count;
      hillInst.instanceMatrix.needsUpdate = true;
    };

    const updateLampMatrices = (count: number) => {
      _quat.identity();
      _scl.set(1, 1, 1);
      for (let i = 0; i < count; i++) {
        const s = lampSide[i];
        const lx = s * 7.15;
        const lz = lampZ[i];
        _pos.set(lx, 3.1, lz);
        _m4.compose(_pos, _quat, _scl);
        lampPoleInst.setMatrixAt(i, _m4);

        _pos.set(lx - s * 0.85, 6.14, lz);
        _m4.compose(_pos, _quat, _scl);
        lampArmInst.setMatrixAt(i, _m4);

        _pos.set(lx - s * 1.55, 6.06, lz);
        _m4.compose(_pos, _quat, _scl);
        lampBulbInst.setMatrixAt(i, _m4);

        _pos.set(lx - s * 2.95, 0.032, lz);
        _m4.compose(_pos, _quat, _scl);
        lampPoolInst.setMatrixAt(i, _m4);
      }
      lampPoleInst.count = count;
      lampArmInst.count = count;
      lampBulbInst.count = count;
      lampPoolInst.count = count;
      lampPoleInst.instanceMatrix.needsUpdate = true;
      lampArmInst.instanceMatrix.needsUpdate = true;
      lampBulbInst.instanceMatrix.needsUpdate = true;
      lampPoolInst.instanceMatrix.needsUpdate = true;
    };

    updateTreeMatrices(initQ.treeCount);
    updateHillMatrices(initQ.hillCount);
    updateLampMatrices(initQ.lampCount);

    // Overhead Spanish Highway Gantry Sign (backlit cleanly at night!)
    const gantry = new THREE.Group();
    const gColL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 6.2, 10), steelMat);
    gColL.position.set(-6.85, 3.1, 0);
    const gColR = gColL.clone();
    gColR.position.x = 6.85;
    const gSpan = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.4, 0.4), steelMat);
    gSpan.position.set(0, 6.12, 0);
    const gTex = makeGantryPanelTexture('SIN LÍMITE');
    const gBoardMat = new THREE.MeshStandardMaterial({
      map: gTex,
      emissiveMap: gTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.15,
    });
    const gBoard = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.85), gBoardMat);
    gBoard.position.set(0, 5.42, 0.26);
    gantry.add(gColL, gColR, gSpan, gBoard);
    gantry.position.set(0, 0, -145);
    trackGroup.add(gantry);

    // =========================================================================
    // Atmospheric Particles: 3D Slanted Rain, Dust Motes & Tire Spray Puffs
    // =========================================================================
    const MAX_RAIN = 1200;
    const rainPos = new Float32Array(MAX_RAIN * 3);
    const rainSpd = new Float32Array(MAX_RAIN);
    for (let i = 0; i < MAX_RAIN; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 28;
      rainPos[i * 3 + 1] = Math.random() * 14;
      rainPos[i * 3 + 2] = -Math.random() * 44;
      rainSpd[i] = 16 + Math.random() * 11;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      map: texPack.rainStreak,
      color: 0xcbe5ff,
      size: 0.85,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.frustumCulled = false;
    scene.add(rainPoints);

    const MAX_DUST = 190;
    const dustPos = new Float32Array(MAX_DUST * 3);
    for (let i = 0; i < MAX_DUST; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 26;
      dustPos[i * 3 + 1] = 0.5 + Math.random() * 6.5;
      dustPos[i * 3 + 2] = -Math.random() * 62;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xffe8b5,
      size: 0.14,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.frustumCulled = false;
    scene.add(dustPoints);

    const MAX_SPRAY = 96;
    const sprayPos = new Float32Array(MAX_SPRAY * 3);
    for (let i = 0; i < MAX_SPRAY; i++) {
      sprayPos[i * 3] = 0;
      sprayPos[i * 3 + 1] = -20;
      sprayPos[i * 3 + 2] = 0;
    }
    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
    const sprayMat = new THREE.PointsMaterial({
      map: texPack.sprayPuff,
      color: 0xd9e8f5,
      size: 1.65,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
    sprayPoints.frustumCulled = false;
    scene.add(sprayPoints);

    // =========================================================================
    // First-Person Owned Car Cockpit & Hood (Hyperrealistic PBR + Wipers + Lights)
    // =========================================================================
    const paintColorHex = simOwnedCar?.paintColor ?? '#DC2626';
    const neonColorHex = simOwnedCar?.neonColor ?? '#38BDF8';
    const tintLevel = simOwnedCar?.tintLevel ?? 0;
    const carStyle = simModel?.style ?? 'coupe';

    const playerCockpit = buildPlayerCockpitPBR({
      paintColorHex,
      neonColorHex,
      tintLevel,
      carStyle,
      texPack,
      useClearcoat: initQ.enableClearcoat,
      isSoftwareGl,
    });
    scene.add(playerCockpit.root);

    // =========================================================================
    // Traffic Fleet & Gameplay State
    // =========================================================================
    const trafficGroup = new THREE.Group();
    scene.add(trafficGroup);
    const traffic: TrafficCarObj[] = [];

    // Multiplayer setup: deterministic shared traffic PRNG + single-file grid stagger + 3D PBR rival vehicles
    const mpRun = activeMpRunRef.current;
    const isMp = Boolean(mpRun);
    const trafficRng = mpRun ? createSeededRng(mpRun.seed) : Math.random;
    const startOffsetM = mpRun ? (mpRun.maxSlot - mpRun.mySlot) * RACE_STAGGER_METERS : 0;
    const frontStartM = mpRun ? mpRun.maxSlot * RACE_STAGGER_METERS : 0;
    let waveIdx = 0;

    const rivalsGroup = new THREE.Group();
    scene.add(rivalsGroup);
    const rivalObjs = new Map<string, RivalCarObj>();
    if (mpRun) {
      for (const member of lastRoomMembersRef.current) {
        if (member.uid === mpRun.myUid) continue;
        const kind = mapCarStyleToTrafficKind(member.carStyle);
        const colInt = parseHexColorInt(member.paintColor);
        const handles = createPBRTrafficVehicle(
          kind,
          colInt,
          texPack,
          initQ.enableClearcoat,
          initQ.enableTrafficBeams && initQ.enableVolumetrics,
        );
        const badge = createRivalBadge(member.slotIndex, member.nickname, member.paintColor);
        const sprite = new THREE.Sprite(badge.mat);
        sprite.scale.set(3.9, 1.18, 1);
        sprite.position.set(0, 2.6, 0);
        sprite.renderOrder = 10;
        handles.group.add(sprite);

        const initWorldDist = (mpRun.maxSlot - member.slotIndex) * RACE_STAGGER_METERS;
        handles.group.position.set(LANE_X[1], 0, -(initWorldDist - startOffsetM));
        rivalsGroup.add(handles.group);
        rivalObjs.set(member.uid, {
          uid: member.uid,
          slotIndex: member.slotIndex,
          nickname: member.nickname,
          handles,
          group: handles.group,
          sprite,
          badge,
          x: LANE_X[1],
          worldDistM: initWorldDist,
          speedKmh: 0,
          isBraking: false,
          crashed: false,
        });
      }
    }

    const engineBonusKmh = Math.max(0, (simOwnedCar?.engineLevel ?? 1) - 1) * 9;
    const modelBaseBonusKmh = simModel ? Math.round((simModel.displayKmh - 125) * 0.18) : 0;

    let playerX = LANE_X[1];
    let distanceMeters = 0;
    let localWorldDist = startOffsetM;
    let dodgedCount = 0;
    let nearMissCount = 0;
    let topSpeedKmh = isMp ? 0 : 200;
    let currentSpeedKmh = isMp ? 0 : 196;
    let elapsedSec = 0;
    let nextWaveDistM = 46;
    let nextWaveWorldDist = frontStartM + 196;
    let hudSyncAccum = 0;
    let mpEmitAccum = 0;
    let weatherBadgeAccum = 0;
    let lastCountdownShown: string | null = isMp ? '3' : null;
    holdSteerCooldownRef.current = 0;
    let prevOpenLanes: number[] = [0, 1, 2];
    let crashed = false;
    let crashTimer = 0;
    let spectating = false;
    let spectateExitRequested = false;
    let spectateAllDoneTimer = 0;
    let spectateHudAccum = 0;
    let myCrashStats: {
      distanceMeters: number;
      topSpeedKmh: number;
      dodgedCount: number;
      nearMissCount: number;
    } | null = null;

    const getAliveRivalsSorted = (): RaceRoomMember[] => {
      if (!mpRun) return [];
      return Array.from(mpLiveRivalsRef.current.values())
        .filter((m) => m.uid !== mpRun.myUid && !m.crashed)
        .sort((a, b) => b.distanceM - a.distanceM);
    };

    const snapTrafficToWorldDist = (newDist: number) => {
      for (let i = traffic.length - 1; i >= 0; i--) {
        const tc = traffic[i];
        tc.z = -(tc.worldZ - newDist);
        tc.group.position.z = tc.z;
        if (tc.z > 24 || tc.z < -260) {
          trafficGroup.remove(tc.group);
          traffic.splice(i, 1);
        }
      }
      if (nextWaveWorldDist < newDist + 40 || nextWaveWorldDist > newDist + 240) {
        nextWaveWorldDist = newDist + 56;
      }
    };

    spectateCycleRef.current = (dir: -1 | 1) => {
      const alive = getAliveRivalsSorted();
      if (alive.length < 2) return;
      const curIdx = alive.findIndex((m) => m.uid === spectateTargetUidRef.current);
      const nextIdx =
        curIdx === -1 ? 0 : (curIdx + dir + alive.length) % alive.length;
      const next = alive[nextIdx];
      spectateTargetUidRef.current = next.uid;
      const rv = rivalObjs.get(next.uid);
      if (rv) {
        localWorldDist = Math.max(0, rv.worldDistM);
        snapTrafficToWorldDist(localWorldDist);
      }
      spectateHudAccum = 1;
    };

    spectateExitRef.current = () => {
      spectateExitRequested = true;
    };

    let nearMissBannerTimer = 0;
    let rebufoPulse = 0;
    let lightningFlash = 0;
    let crashFlash = 0;
    let currentLampFactor = 0;
    let currentWetness = 0;
    let wiperPhase = 0;

    // Live world time & weather state subscriptions (zero-delay sync with Admin/World!)
    const lightingState = createWorldLightingState();
    const _sunDirVec = new THREE.Vector3();
    const _tmpSkyReflect = new THREE.Color();
    const _tmpFogCol = new THREE.Color();
    const _tmpZenith = new THREE.Color();
    const _tmpMid = new THREE.Color();
    const _tmpHorizon = new THREE.Color();
    const _tmpSunCol = new THREE.Color();
    const _tmpSunGlow = new THREE.Color();
    const _tmpCloudTint = new THREE.Color();
    const _tmpGradeTint = new THREE.Color(1, 1, 1);

    const unsubTime = subscribeWorldTimeControl(() => {
      weatherBadgeAccum = 10;
    });
    const unsubWeather = subscribeWorldWeatherControl(() => {
      weatherBadgeAccum = 10;
    });
    const unsubLightning = subscribeLightningStrikes(() => {
      lightningFlash = 1.0;
    });

    // Optional synthesized engine hum via Web Audio
    let audioCtx: AudioContext | null = null;
    let engineOsc: OscillatorNode | null = null;
    let engineGain: GainNode | null = null;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
        if (audioCtx.state === 'suspended') {
          void audioCtx.resume().catch(() => undefined);
        }
        engineOsc = audioCtx.createOscillator();
        engineOsc.type = 'triangle';
        engineOsc.frequency.value = 82;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 280;
        engineGain = audioCtx.createGain();
        engineGain.gain.value = mutedRef.current ? 0 : 0.045;
        engineOsc.connect(filter);
        filter.connect(engineGain);
        engineGain.connect(audioCtx.destination);
        engineOsc.start();
      }
    } catch {
      audioCtx = null;
    }

    const playWhoosh = () => {
      if (!audioCtx || mutedRef.current) return;
      try {
        const now = audioCtx.currentTime;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(520, now);
        o.frequency.exponentialRampToValueAtTime(160, now + 0.16);
        g.gain.setValueAtTime(0.06, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        o.connect(g);
        g.connect(audioCtx.destination);
        o.start(now);
        o.stop(now + 0.18);
      } catch {
        // ignore
      }
    };

    const spawnTrafficWave = (curSpeedKmh: number, overrideZ?: number, overrideWorldZ?: number) => {
      const q = HIGHWAY_QUALITY_PRESETS[qualityTierRef.current];
      const speedFactor = isMp
        ? Math.min(1, waveIdx / 35)
        : Math.min(1, Math.max(0, (curSpeedKmh - 200) / 140));
      waveIdx += 1;
      const twoCars = trafficRng() < 0.44 + speedFactor * 0.34;
      const reachable = [0, 1, 2].filter((l) =>
        prevOpenLanes.some((prevL) => Math.abs(l - prevL) <= 1),
      );
      const escapeLane = (
        reachable.length > 0
          ? reachable[Math.floor(trafficRng() * reachable.length)]
          : 1
      ) as 0 | 1 | 2;
      const blockedCandidates = ([0, 1, 2] as const).filter((l) => l !== escapeLane);
      const chosen: (0 | 1 | 2)[] = twoCars
        ? [...blockedCandidates]
        : [blockedCandidates[Math.floor(trafficRng() * blockedCandidates.length)]];
      prevOpenLanes = ([0, 1, 2] as const).filter((l) => !chosen.includes(l));

      const baseZ = overrideZ ?? -195;
      const baseWorldZ = overrideWorldZ ?? localWorldDist + 195;

      for (let idx = 0; idx < chosen.length; idx++) {
        const lane = chosen[idx];
        const roll = trafficRng();
        const kind: TrafficVehicleKind =
          roll < 0.22 ? 'van' : roll < 0.44 ? 'coupe' : roll < 0.56 ? 'taxi' : 'sedan';
        const col = TRAFFIC_COLORS[Math.floor(trafficRng() * TRAFFIC_COLORS.length)];
        const handles = createPBRTrafficVehicle(
          kind,
          col,
          texPack,
          q.enableClearcoat,
          q.enableTrafficBeams && q.enableVolumetrics,
        );
        const zJitter = idx === 1 ? -(5 + trafficRng() * 7) : 0;
        const speedKmh = 72 + trafficRng() * 34;
        const length = kind === 'van' ? 4.92 : kind === 'coupe' ? 4.15 : 4.35;
        const isBraking = trafficRng() < 0.2;
        handles.setLightingMood(currentLampFactor, currentWetness, isBraking);
        const spawnWorldZ = baseWorldZ - zJitter;
        const relZ = isMp ? -(spawnWorldZ - localWorldDist) : baseZ + zJitter;
        handles.group.position.set(LANE_X[lane], 0, relZ);
        trafficGroup.add(handles.group);

        traffic.push({
          handles,
          group: handles.group,
          lane,
          x: LANE_X[lane],
          z: relZ,
          worldZ: spawnWorldZ,
          speedKmh,
          length,
          countedPassed: false,
          countedNearMiss: false,
          isBraking,
        });
      }
    };

    if (isMp) {
      spawnTrafficWave(200, undefined, frontStartM + 58);
      spawnTrafficWave(200, undefined, frontStartM + 104);
      spawnTrafficWave(200, undefined, frontStartM + 150);
    } else {
      spawnTrafficWave(200, -58);
      spawnTrafficWave(200, -104);
      spawnTrafficWave(200, -150);
    }

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let emaFrameMs = 16.6;
    let adaptAccum = 0;
    let lastQualityTier = qualityTierRef.current;

    const applyQualityChange = (tier: HighwayQualityTier) => {
      const q = HIGHWAY_QUALITY_PRESETS[tier];
      adaptivePixelRatio = Math.min(dprNative, q.maxPixelRatio);
      renderer.setPixelRatio(adaptivePixelRatio);
      renderer.setSize(viewW, viewH, false);
      renderer.shadowMap.enabled = !isSoftwareGl && q.shadows;
      keyLight.castShadow = !isSoftwareGl && q.shadows;
      if (composer) {
        composer.setPixelRatio(adaptivePixelRatio);
        composer.setSize(viewW, viewH);
      }
      if (bloomPass) bloomPass.enabled = q.enableBloom;
      if (cinematicPass) cinematicPass.enabled = q.enableCinematicPass;
      updateTreeMatrices(q.treeCount);
      updateHillMatrices(q.hillCount);
      updateLampMatrices(q.lampCount);
      lastQualityTier = tier;
    };

    const onResize = () => {
      if (disposed) return;
      const r = host.getBoundingClientRect();
      viewW = Math.max(280, r.width || window.innerWidth);
      viewH = Math.max(240, r.height || window.innerHeight);
      camera.aspect = viewW / viewH;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH, false);
      if (composer) composer.setSize(viewW, viewH);
    };
    window.addEventListener('resize', onResize);

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        afterDraw(
          () => {
            if (!disposed) tick();
          },
          (id) => {
            rafId = id;
          },
        );
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawMs = Math.max(2, now - lastTime);
      const dt = Math.min(0.085, Math.max(0.004, rawMs / 1000));
      lastTime = now;

      const activeTier = qualityTierRef.current;
      if (activeTier !== lastQualityTier) applyQualityChange(activeTier);
      const q = HIGHWAY_QUALITY_PRESETS[activeTier];

      // Adaptive dynamic resolution scaler (smoothly holds 60-120 FPS without flicker)
      if (!isSoftwareGl && rawMs < 120) {
        emaFrameMs = emaFrameMs * 0.92 + rawMs * 0.08;
        adaptAccum += dt;
        if (adaptAccum > 1.2) {
          adaptAccum = 0;
          const maxDpr = Math.min(dprNative, q.maxPixelRatio);
          if (emaFrameMs > 23 && adaptivePixelRatio > q.minPixelRatio + 0.05) {
            adaptivePixelRatio = Math.max(q.minPixelRatio, adaptivePixelRatio - 0.12);
            renderer.setPixelRatio(adaptivePixelRatio);
            if (composer) composer.setPixelRatio(adaptivePixelRatio);
          } else if (emaFrameMs < 15.2 && adaptivePixelRatio < maxDpr - 0.05) {
            adaptivePixelRatio = Math.min(maxDpr, adaptivePixelRatio + 0.08);
            renderer.setPixelRatio(adaptivePixelRatio);
            if (composer) composer.setPixelRatio(adaptivePixelRatio);
          }
        }
      }

      // Live World Time & Weather evaluation (synced to Alcalá main map)
      const syncedNowMs = getSyncedNowMs();
      const hourFloat = getWorldHourFloat(syncedNowMs);
      evaluateWorldLighting(hourFloat, lightingState);
      const gameDayIdx = getWorldGameDayIndex(syncedNowMs, WORLD_TIME_EPOCH_MS, WORLD_DAY_CYCLE_MS);
      const weather = evaluateWorldWeather(getWorldWeatherControl(), gameDayIdx, hourFloat, syncedNowMs);

      const rainAmt = q.enableRain ? weather.rainIntensity : 0;
      const wetness = q.enableWetReflections ? weather.wetness : weather.wetness * 0.25;
      const stormDark = weather.stormFactor * 0.42 + weather.cloudCover * 0.22;
      const lampFactor = THREE.MathUtils.clamp(
        Math.max(lightingState.lampFactor, weather.rainIntensity * 0.65, weather.stormFactor * 0.85),
        0,
        1,
      );
      currentLampFactor = lampFactor;
      currentWetness = wetness;

      lightningFlash = Math.max(0, lightningFlash - dt * 3.8);
      crashFlash = Math.max(0, crashFlash - dt * 2.5);
      rebufoPulse = Math.max(0, rebufoPulse - dt * 2.2);

      // Update Sky Dome Shader Uniforms
      _tmpZenith.setRGB(lightingState.zenith.r, lightingState.zenith.g, lightingState.zenith.b);
      _tmpMid.setRGB(lightingState.midSky.r, lightingState.midSky.g, lightingState.midSky.b);
      _tmpHorizon.setRGB(lightingState.horizon.r, lightingState.horizon.g, lightingState.horizon.b);
      _tmpFogCol.setRGB(lightingState.fog.r, lightingState.fog.g, lightingState.fog.b);
      _tmpSunCol.setRGB(lightingState.sunColor.r, lightingState.sunColor.g, lightingState.sunColor.b);
      _tmpSunGlow.setRGB(lightingState.sunGlow.r, lightingState.sunGlow.g, lightingState.sunGlow.b);
      _tmpCloudTint.setRGB(lightingState.cloudTint.r, lightingState.cloudTint.g, lightingState.cloudTint.b);

      if (stormDark > 0.01) {
        const slate = 0.2 + (1 - stormDark) * 0.22;
        _tmpSkyReflect.setRGB(slate * 0.88, slate * 0.96, slate * 1.12);
        _tmpZenith.lerp(_tmpSkyReflect, stormDark * 0.78);
        _tmpMid.lerp(_tmpSkyReflect, stormDark * 0.72);
        _tmpHorizon.lerp(_tmpSkyReflect, stormDark * 0.62);
        _tmpFogCol.lerp(_tmpSkyReflect, stormDark * 0.68);
        _tmpCloudTint.lerp(_tmpSkyReflect, stormDark * 0.85);
      }

      skyDomeMat.uniforms.uTime.value = elapsedSec;
      skyDomeMat.uniforms.uZenithColor.value.copy(_tmpZenith);
      skyDomeMat.uniforms.uMidSkyColor.value.copy(_tmpMid);
      skyDomeMat.uniforms.uHorizonColor.value.copy(_tmpHorizon);
      _sunDirVec.set(lightingState.sunDir.x, lightingState.sunDir.y, lightingState.sunDir.z).normalize();
      skyDomeMat.uniforms.uSunDir.value.copy(_sunDirVec);
      skyDomeMat.uniforms.uSunColor.value.copy(_tmpSunCol);
      skyDomeMat.uniforms.uSunGlowColor.value.copy(_tmpSunGlow);
      skyDomeMat.uniforms.uSunIntensity.value =
        lightingState.sunIntensity * Math.max(0.12, 1 - weather.cloudCover * 0.78);
      skyDomeMat.uniforms.uStarIntensity.value =
        lightingState.starIntensity * Math.max(0, 1 - weather.cloudCover * 0.9);
      skyDomeMat.uniforms.uCloudCover.value = THREE.MathUtils.clamp(0.18 + weather.cloudCover * 0.8, 0, 1);
      skyDomeMat.uniforms.uCloudTint.value.copy(_tmpCloudTint);
      skyDomeMat.uniforms.uLightningFlash.value = lightningFlash;

      // Sync Fog, Background & Hemisphere / Key / Rim Lights
      highwayFog.color.copy(_tmpFogCol);
      highwayFog.density =
        THREE.MathUtils.clamp(
          lightingState.fogDensity * 0.62 + weather.rainIntensity * 0.0042 + weather.stormFactor * 0.0025,
          0.0026,
          0.0115,
        );
      (scene.background as THREE.Color).copy(_tmpFogCol);

      hemi.color.setRGB(lightingState.hemiSky.r, lightingState.hemiSky.g, lightingState.hemiSky.b);
      hemi.groundColor.setRGB(
        lightingState.hemiGround.r,
        lightingState.hemiGround.g,
        lightingState.hemiGround.b,
      );
      hemi.intensity = Math.max(0.28, lightingState.hemiIntensity * (1 - stormDark * 0.35)) + lightningFlash * 1.4;

      keyLight.color.copy(_tmpSunCol);
      keyLight.position.set(
        playerX + lightingState.lightDir.x * 46,
        Math.max(14, lightingState.lightDir.y * 54),
        -18 + lightingState.lightDir.z * 42,
      );
      keyLight.target.position.set(playerX, 0, -28);
      const baseKey = lightingState.isNightLight
        ? Math.max(0.32, lightingState.moonIntensity * 0.95)
        : Math.max(0.45, lightingState.sunIntensity * (1 - weather.cloudCover * 0.65));
      keyLight.intensity = baseKey + lightningFlash * 3.6;

      rimLight.color.setRGB(lightingState.rimColor.r, lightingState.rimColor.g, lightingState.rimColor.b);
      rimLight.intensity = 0.28 + lampFactor * 0.25;

      renderer.toneMappingExposure = THREE.MathUtils.clamp(
        lightingState.exposure * (lightingState.isNightLight ? 1.08 : 1.0) + lightningFlash * 0.28,
        0.82,
        1.42,
      );

      // Wet Asphalt shader uniforms & Streetlamp / Gantry night glow
      wetAsphalt.uniforms.uWetness.value = wetness;
      wetAsphalt.uniforms.uTime.value = elapsedSec;
      wetAsphalt.uniforms.uSkyReflect.value.copy(_tmpHorizon).lerp(_tmpZenith, 0.35);

      lampPoolMat.opacity = lampFactor * (0.28 + wetness * 0.28);
      lampBulbMat.color.setHex(lampFactor > 0.12 ? 0xfff1c4 : 0x94a3b8);
      gBoardMat.emissiveIntensity = 0.14 + lampFactor * 0.85;
      lineMat.emissiveIntensity = 0.08 + lampFactor * 0.55;
      catMat.color.setHex(lampFactor > 0.15 ? 0xfef08a : 0x94a3b8);

      // Update Player Headlights & Volumetric Cones
      const hlIntensity = q.enableVolumetrics ? lampFactor * 6.5 : lampFactor * 4.5;
      playerCockpit.headlightL.intensity = hlIntensity;
      playerCockpit.headlightR.intensity = hlIntensity;
      const showBeams = q.enableVolumetrics && lampFactor > 0.14;
      playerCockpit.beamGroup.visible = showBeams;
      if (showBeams) {
        const beamOp = lampFactor * (0.09 + rainAmt * 0.07);
        playerCockpit.beamMatL.uniforms.uOpacity.value = beamOp;
        playerCockpit.beamMatR.uniforms.uOpacity.value = beamOp;
      }

      // Windshield droplets & articulated wipers
      playerCockpit.wetGlass.visible = rainAmt > 0.06;
      if (rainAmt > 0.06) {
        playerCockpit.wetGlassMat.opacity = Math.min(0.45, rainAmt * 0.42);
        wiperPhase += dt * (4.2 + rainAmt * 3.0);
        const sweep = (Math.sin(wiperPhase) * 0.5 + 0.5) * 1.15;
        playerCockpit.wiperL.rotation.z = -sweep;
        playerCockpit.wiperR.rotation.z = -sweep * 0.96;
      } else {
        playerCockpit.wiperL.rotation.z *= 0.88;
        playerCockpit.wiperR.rotation.z *= 0.88;
      }

      // Check synchronized multiplayer countdown before launching!
      const serverNowForRace = Date.now() + mpServerOffsetMsRef.current;
      const inCountdown = Boolean(mpRun && serverNowForRace < mpRun.startAtMs);
      if (mpRun) {
        const msLeft = mpRun.startAtMs - serverNowForRace;
        const nextCd =
          msLeft > 2000 ? '3' : msLeft > 1000 ? '2' : msLeft > 0 ? '1' : msLeft > -650 ? '¡YA!' : null;
        if (nextCd !== lastCountdownShown) {
          lastCountdownShown = nextCd;
          setCountdownLabel(nextCd);
          if (!mutedRef.current && nextCd) {
            if (nextCd === '¡YA!') sfx.buy();
            else sfx.tap();
          }
        }
      }

      if (!crashed) {
        if (inCountdown) {
          // Idle smoothly on single-file grid while rivals are visible ahead/behind
          const vibIdle = Math.sin(performance.now() * 0.04) * 0.0022;
          camera.position.set(playerX, 1.18 + vibIdle, 0);
          camera.lookAt(playerX * 0.96, 1.06, -46);
          playerCockpit.root.position.set(playerX, vibIdle * 0.6, 0);
          if (engineOsc && engineGain && audioCtx) {
            engineOsc.frequency.setTargetAtTime(66 + Math.sin(performance.now() * 0.015) * 8, audioCtx.currentTime, 0.06);
            engineGain.gain.setTargetAtTime(mutedRef.current ? 0 : 0.032, audioCtx.currentTime, 0.05);
          }
          // Render rivals on starting grid
          for (const [uid, rv] of rivalObjs.entries()) {
            const relZ = -(rv.worldDistM - localWorldDist);
            rv.group.position.set(rv.x, 0, relZ);
            rv.group.visible = relZ > -260 && relZ < 22;
            rv.handles.setLightingMood(lampFactor, wetness, false);
            const live = mpLiveRivalsRef.current.get(uid);
            if (live) rv.x += (live.x - rv.x) * Math.min(1, dt * 8);
          }
          for (const tc of traffic) {
            tc.handles.setLightingMood(lampFactor, wetness, tc.isBraking);
          }
          if (composer && q.enableComposer) {
            composer.render();
          } else {
            renderer.render(scene, camera);
          }
          scheduleNext();
          return;
        }

        elapsedSec += dt;

        // Smooth held-button or held-arrow lane repeat
        if (holdSteerCooldownRef.current > 0) holdSteerCooldownRef.current -= dt;
        if (holdSteerCooldownRef.current <= 0) {
          if (steerLeftHoldRef.current && !steerRightHoldRef.current && laneRef.current > 0) {
            shiftLane(-1);
          } else if (steerRightHoldRef.current && !steerLeftHoldRef.current && laneRef.current < 2) {
            shiftLane(1);
          }
        }

        // Progressive speed ramp: launches right to 200+ km/h and keeps accelerating faster!
        const launchBoost = Math.min(1, elapsedSec / 0.8);
        const baseCruise =
          192 +
          launchBoost * 14 +
          elapsedSec * 2.65 +
          modelBaseBonusKmh +
          engineBonusKmh;
        const modifier = gasHoldRef.current ? 30 : brakeHoldRef.current ? -46 : 0;
        const targetKmh = Math.max(155, Math.min(395, baseCruise + modifier));
        currentSpeedKmh += (targetKmh - currentSpeedKmh) * Math.min(1, dt * 3.4);

        if (currentSpeedKmh > topSpeedKmh) {
          topSpeedKmh = currentSpeedKmh;
        }

        const speedMps = currentSpeedKmh / 3.6;
        const dzWorld = speedMps * dt;
        distanceMeters += dzWorld;
        localWorldDist = startOffsetM + distanceMeters;

        // Scroll PBR Asphalt, Countryside Ground & Armco Guardrail textures in sync!
        texPack.asphalt.map.offset.y += dzWorld / ROAD_TILE_M;
        texPack.asphalt.normalMap.offset.y = texPack.asphalt.map.offset.y;
        texPack.asphalt.roughnessMap.offset.y = texPack.asphalt.map.offset.y;
        texPack.ground.map.offset.y += dzWorld / GROUND_TILE_M;
        texPack.ground.normalMap.offset.y = texPack.ground.map.offset.y;
        texPack.ground.roughnessMap.offset.y = texPack.ground.map.offset.y;
        texPack.guardrail.map.offset.x -= dzWorld / RAIL_TILE_M;
        texPack.guardrail.normalMap.offset.x = texPack.guardrail.map.offset.x;
        texPack.guardrail.roughnessMap.offset.x = texPack.guardrail.map.offset.x;
        if (texPack.guardrail.metalnessMap) {
          texPack.guardrail.metalnessMap.offset.x = texPack.guardrail.map.offset.x;
        }

        // Update engine pitch smoothly
        if (engineOsc && engineGain && audioCtx) {
          engineOsc.frequency.setTargetAtTime(
            60 + (currentSpeedKmh - 140) * 0.45,
            audioCtx.currentTime,
            0.06,
          );
          engineGain.gain.setTargetAtTime(mutedRef.current ? 0 : 0.045, audioCtx.currentTime, 0.05);
        }

        // Crisp lateral lane interpolation + steering wheel tilt
        const targetX = LANE_X[laneRef.current];
        const prevX = playerX;
        const steerLerp = Math.min(1, dt * Math.max(11, simStats.steerTurnRate + 2.5));
        playerX += (targetX - playerX) * steerLerp;
        const lateralVel = (playerX - prevX) / Math.max(0.001, dt);

        // Camera & cockpit positioning + dynamic speed FOV
        const vib = Math.sin(elapsedSec * 36) * 0.0032 * Math.min(1.6, currentSpeedKmh / 200);
        camera.position.set(playerX, 1.18 + vib, 0);
        camera.lookAt(playerX * 0.94 + lateralVel * 0.014, 1.04, -46);
        camera.rotation.z = THREE.MathUtils.clamp(-lateralVel * 0.0042, -0.075, 0.075);

        const targetFov = THREE.MathUtils.clamp(68 + (currentSpeedKmh - 190) * 0.11, 67, 86);
        if (Math.abs(camera.fov - targetFov) > 0.15) {
          camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
          camera.updateProjectionMatrix();
        }

        playerCockpit.root.position.set(playerX, vib * 0.7, 0);
        playerCockpit.root.rotation.z = camera.rotation.z * 0.65;
        playerCockpit.wheelPivot.rotation.z = THREE.MathUtils.clamp(-lateralVel * 0.045, -0.65, 0.65);

        // Scroll instanced dashes, cat's-eyes, posts, trees, hills & streetlamps
        const dashSpan = dashCountPerLane * dashStep;
        _quat.identity();
        _scl.set(1, 1, 1);
        for (let i = 0; i < dashTotal; i++) {
          dashZ[i] += dzWorld;
          if (dashZ[i] > 16) dashZ[i] -= dashSpan;
          _m4.makeTranslation(dashX[i], 0.018, dashZ[i]);
          dashInst.setMatrixAt(i, _m4);
        }
        dashInst.instanceMatrix.needsUpdate = true;

        const catSpan = catCountPerLine * 11;
        for (let i = 0; i < catTotal; i++) {
          catZ[i] += dzWorld;
          if (catZ[i] > 14) catZ[i] -= catSpan;
          _m4.makeTranslation(catX[i], 0.024, catZ[i]);
          catInst.setMatrixAt(i, _m4);
        }
        catInst.instanceMatrix.needsUpdate = true;

        const postSpan = postRows * postStep;
        for (let i = 0; i < postTotal; i++) {
          postZ[i] += dzWorld;
          if (postZ[i] > 14) postZ[i] -= postSpan;
          _m4.makeTranslation(postX[i], 0.39, postZ[i]);
          postInst.setMatrixAt(i, _m4);
        }
        postInst.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < q.treeCount; i++) {
          treeZ[i] += dzWorld;
          if (treeZ[i] > 18) treeZ[i] -= treeSpan;
        }
        updateTreeMatrices(q.treeCount);

        for (let i = 0; i < q.hillCount; i++) {
          hillZ[i] += dzWorld * 0.65;
          if (hillZ[i] > 38) hillZ[i] -= hillSpan;
        }
        updateHillMatrices(q.hillCount);

        for (let i = 0; i < q.lampCount; i++) {
          lampZ[i] += dzWorld;
          if (lampZ[i] > 18) lampZ[i] -= lampSpan;
        }
        updateLampMatrices(q.lampCount);

        gantry.position.z += dzWorld;
        if (gantry.position.z > 18) gantry.position.z = -255;

        // Update 3D slanted Rain Streaks
        rainMat.opacity = rainAmt * 0.58;
        rainGeo.setDrawRange(0, Math.floor(q.rainCount * Math.min(1, rainAmt * 1.15)));
        if (rainAmt > 0.04 && q.rainCount > 0) {
          const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;
          const activeCount = Math.floor(q.rainCount * Math.min(1, rainAmt * 1.15));
          for (let i = 0; i < activeCount; i++) {
            const o = i * 3;
            arr[o + 1] -= rainSpd[i] * dt;
            arr[o + 2] += dzWorld * 0.92;
            if (arr[o + 1] < 0 || arr[o + 2] > 2) {
              arr[o] = playerX + (Math.random() - 0.5) * 26;
              arr[o + 1] = 8 + Math.random() * 8;
              arr[o + 2] = -Math.random() * 42;
            }
          }
          posAttr.needsUpdate = true;
        }

        // Ambient Dust Motes
        dustGeo.setDrawRange(0, q.dustCount);
        dustMat.opacity = (1 - rainAmt * 0.8) * (lightingState.isNightLight ? 0.14 : 0.24);
        {
          const dAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
          const arr = dAttr.array as Float32Array;
          for (let i = 0; i < q.dustCount; i++) {
            const o = i * 3;
            arr[o + 2] += dzWorld * 0.72;
            if (arr[o + 2] > 2) {
              arr[o] = playerX + (Math.random() - 0.5) * 26;
              arr[o + 1] = 0.5 + Math.random() * 6.5;
              arr[o + 2] = -50 - Math.random() * 14;
            }
          }
          dAttr.needsUpdate = true;
        }

        // Spawn next traffic wave (100% deterministic world coordinates in multiplayer!)
        if (isMp) {
          while (localWorldDist + 196 >= nextWaveWorldDist) {
            spawnTrafficWave(200, undefined, nextWaveWorldDist);
            const detGap = Math.max(29, 43 - waveIdx * 0.25);
            nextWaveWorldDist += detGap + trafficRng() * 12;
          }
        } else {
          nextWaveDistM -= dzWorld;
          if (nextWaveDistM <= 0) {
            spawnTrafficWave(currentSpeedKmh);
            const minWaveGap = Math.max(28, 42 - (currentSpeedKmh - 200) * 0.05);
            nextWaveDistM = minWaveGap + Math.random() * 14;
          }
        }

        // Update traffic cars, spinning wheels, dynamic brake/night moods & tire spray
        const sprayAttr = sprayGeo.getAttribute('position') as THREE.BufferAttribute;
        const sArr = sprayAttr.array as Float32Array;
        let sprayIdx = 0;
        const emitSpray = q.enableTireSpray && wetness > 0.18;
        sprayMat.opacity = emitSpray ? Math.min(0.42, wetness * 0.4) : 0;

        for (let i = traffic.length - 1; i >= 0; i--) {
          const tc = traffic[i];
          if (isMp) {
            tc.worldZ += (tc.speedKmh / 3.6) * dt;
            tc.z = -(tc.worldZ - localWorldDist);
          } else {
            const relMps = Math.max(12, (currentSpeedKmh - tc.speedKmh) / 3.6);
            tc.z += relMps * dt;
          }
          tc.group.position.z = tc.z;

          // Spin all 4 wheels realistically
          const wheelSpin = ((tc.speedKmh / 3.6) / 0.35) * dt;
          for (let w = 0; w < tc.handles.wheels.length; w++) {
            tc.handles.wheels[w].rotation.x -= wheelSpin;
          }
          tc.handles.setLightingMood(lampFactor, wetness, tc.isBraking);

          // Spawn tire spray puffs behind close wet vehicles
          if (emitSpray && tc.z > -65 && tc.z < 1 && sprayIdx < MAX_SPRAY - 4) {
            for (const wx of [-0.95, 0.95]) {
              const o = sprayIdx * 3;
              sArr[o] = tc.x + wx + (Math.random() - 0.5) * 0.35;
              sArr[o + 1] = 0.25 + Math.random() * 0.55;
              sArr[o + 2] = tc.z + tc.length * 0.52 + Math.random() * 1.4;
              sprayIdx++;
            }
          }

          // Collision detection with player cockpit front
          const halfLen = tc.length * 0.5;
          if (
            Math.abs(tc.x - playerX) < 1.54 &&
            tc.z + halfLen > -1.35 &&
            tc.z - halfLen < 0.72
          ) {
            crashed = true;
            crashTimer = 0.45;
            crashFlash = 0.85;
            if (mpRun && onSendWsRef.current) {
              const myRec = mpLiveRivalsRef.current.get(mpRun.myUid);
              if (myRec) {
                myRec.crashed = true;
                myRec.distanceM = Math.round(localWorldDist);
                myRec.speedKmh = 0;
              }
              onSendWsRef.current({
                type: 'race:state',
                roomId: mpRun.roomId,
                lane: laneRef.current,
                x: playerX,
                distanceM: localWorldDist,
                speedKmh: 0,
                dodged: dodgedCount,
                crashed: true,
                isBraking: true,
              });
            }
            if (!mutedRef.current) {
              sfx.carBump();
              sfx.hurt();
            }
            if (engineGain && audioCtx) {
              engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.04);
            }
            break;
          }

          // Passed cleanly behind camera
          if (!tc.countedPassed && tc.z > 1.2) {
            tc.countedPassed = true;
            dodgedCount += 1;
            const latGap = Math.abs(tc.x - playerX);
            if (!tc.countedNearMiss && latGap < 4.2 && tc.lane !== laneRef.current) {
              tc.countedNearMiss = true;
              nearMissCount += 1;
              nearMissBannerTimer = 1.0;
              rebufoPulse = 1.0;
              setNearMissBanner(`¡REBUFO! ${Math.round(currentSpeedKmh)} km/h`);
              playWhoosh();
            }
          }

          if (tc.z > 16) {
            trafficGroup.remove(tc.group);
            traffic.splice(i, 1);
          }
        }
        sprayGeo.setDrawRange(0, sprayIdx);
        sprayAttr.needsUpdate = true;

        // Update 3D PBR rival vehicles + floating nameplates + emit throttled race:state
        if (mpRun) {
          const nowPredMs = Date.now();
          for (const [uid, rv] of rivalObjs.entries()) {
            const live = mpLiveRivalsRef.current.get(uid);
            if (!live) {
              rv.group.visible = false;
              continue;
            }
            const lastMs = mpRivalLastUpdateRef.current.get(uid) ?? nowPredMs;
            const staleMs = nowPredMs - lastMs;
            const targetDist = Math.max(rv.worldDistM, live.distanceM);
            // Predict forward only while packets are fresh (< 750ms) and cap lead to avoid runaway cars
            const canPredict = !live.crashed && staleMs < 750;
            const predictedDist = live.crashed
              ? live.distanceM
              : canPredict
                ? Math.min(live.distanceM + 18, targetDist + (live.speedKmh / 3.6) * dt * 0.65)
                : targetDist;
            rv.worldDistM += (predictedDist - rv.worldDistM) * Math.min(1, dt * 8);
            rv.x += (live.x - rv.x) * Math.min(1, dt * 11);
            rv.speedKmh = live.crashed || staleMs > 1800 ? 0 : live.speedKmh;
            rv.isBraking = live.isBraking;
            rv.crashed = live.crashed;

            const relZ = -(rv.worldDistM - localWorldDist);
            rv.group.position.set(rv.x, 0, relZ);
            rv.group.visible = relZ > -265 && relZ < 24;
            if (!rv.crashed && rv.speedKmh > 0.5) {
              const wheelSpin = ((rv.speedKmh / 3.6) / 0.35) * dt;
              for (let w = 0; w < rv.handles.wheels.length; w++) {
                rv.handles.wheels[w].rotation.x -= wheelSpin;
              }
            }
            rv.handles.setLightingMood(lampFactor, wetness, rv.isBraking || rv.crashed);

            const deltaM = Math.round(rv.worldDistM - localWorldDist);
            const sub = rv.crashed
              ? 'CHOQUE'
              : deltaM >= 0
                ? `+${deltaM} m`
                : `${deltaM} m`;
            if (sub !== rv.badge.lastSub || rv.crashed !== rv.badge.lastCrashed) {
              rv.badge.lastSub = sub;
              rv.badge.lastCrashed = rv.crashed;
              rv.badge.redraw(sub, rv.crashed);
            }
          }

          mpEmitAccum += dt;
          if (mpEmitAccum >= 0.085) {
            mpEmitAccum = 0;
            const myRec = mpLiveRivalsRef.current.get(mpRun.myUid);
            if (myRec) {
              myRec.lane = laneRef.current;
              myRec.x = playerX;
              myRec.distanceM = Math.round(localWorldDist);
              myRec.speedKmh = Math.round(currentSpeedKmh);
              myRec.dodged = dodgedCount;
              myRec.isBraking = brakeHoldRef.current;
            }
            onSendWsRef.current?.({
              type: 'race:state',
              roomId: mpRun.roomId,
              lane: laneRef.current,
              x: playerX,
              distanceM: localWorldDist,
              speedKmh: currentSpeedKmh,
              dodged: dodgedCount,
              crashed: false,
              isBraking: brakeHoldRef.current,
            });
          }
        }

        if (nearMissBannerTimer > 0) {
          nearMissBannerTimer -= dt;
          if (nearMissBannerTimer <= 0) setNearMissBanner(null);
        }

        liveRunStatsRef.current = {
          distanceMeters: Math.round(distanceMeters),
          topSpeedKmh: Math.round(topSpeedKmh),
          dodgedCount,
          nearMissCount,
        };

        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.08) {
          hudSyncAccum = 0;
          setHudSpeedKmh(Math.round(currentSpeedKmh));
          setHudDistanceM(Math.round(distanceMeters));
          setHudDodged(dodgedCount);
          setHudNearMiss(nearMissCount);
          if (mpRun) {
            setMpMembersLive(
              Array.from(mpLiveRivalsRef.current.values()).sort(
                (a, b) => b.distanceM - a.distanceM,
              ),
            );
          }
        }

        weatherBadgeAccum += dt;
        if (weatherBadgeAccum >= 1.0) {
          weatherBadgeAccum = 0;
          setWorldBadge({
            hourLabel: formatWorldHourHHMM(hourFloat),
            phaseLabel:
              weather.phase !== 'clear'
                ? weather.phaseLabel
                : lightingState.isNightLight
                  ? 'Noche'
                  : 'Día',
            isNight: lightingState.isNightLight,
            isRain: weather.rainIntensity > 0.12 || weather.phase === 'rain' || weather.phase === 'storm',
          });
        }
      } else if (spectating && mpRun) {
        // Spectator mode: cinematic 3rd-person chase camera on another alive player's car
        if (spectateExitRequested) {
          disposed = true;
          void handleCrashFinishRef.current(
            myCrashStats ?? {
              distanceMeters: Math.round(distanceMeters),
              topSpeedKmh: Math.round(topSpeedKmh),
              dodgedCount,
              nearMissCount,
            },
          );
          return;
        }

        // Keep updating all rival 3D positions & badges live
        const nowSpecMs = Date.now();
        for (const [uid, rv] of rivalObjs.entries()) {
          const live = mpLiveRivalsRef.current.get(uid);
          if (!live) {
            rv.group.visible = false;
            continue;
          }
          const lastMs = mpRivalLastUpdateRef.current.get(uid) ?? nowSpecMs;
          const staleMs = nowSpecMs - lastMs;
          const targetDist = Math.max(rv.worldDistM, live.distanceM);
          const canPredict = !live.crashed && staleMs < 750;
          const predictedDist = live.crashed
            ? live.distanceM
            : canPredict
              ? Math.min(live.distanceM + 18, targetDist + (live.speedKmh / 3.6) * dt * 0.65)
              : targetDist;
          rv.worldDistM += (predictedDist - rv.worldDistM) * Math.min(1, dt * 8);
          rv.x += (live.x - rv.x) * Math.min(1, dt * 11);
          rv.speedKmh = live.crashed || staleMs > 1800 ? 0 : live.speedKmh;
          rv.isBraking = live.isBraking;
          rv.crashed = live.crashed;
        }

        const alive = getAliveRivalsSorted();
        if (alive.length === 0) {
          spectateAllDoneTimer += dt;
          spectateHudAccum += dt;
          if (spectateHudAccum >= 0.12) {
            spectateHudAccum = 0;
            setSpectateInfo((prev) => (prev ? { ...prev, aliveCount: 0, allDone: true } : null));
            setMpMembersLive(
              Array.from(mpLiveRivalsRef.current.values()).sort(
                (a, b) => b.distanceM - a.distanceM,
              ),
            );
          }
          if (spectateAllDoneTimer >= 1.25) {
            disposed = true;
            void handleCrashFinishRef.current(
              myCrashStats ?? {
                distanceMeters: Math.round(distanceMeters),
                topSpeedKmh: Math.round(topSpeedKmh),
                dodgedCount,
                nearMissCount,
              },
            );
            return;
          }
        } else {
          spectateAllDoneTimer = 0;
          let targetMember = alive.find((m) => m.uid === spectateTargetUidRef.current);
          if (!targetMember) {
            targetMember = alive[0];
            spectateTargetUidRef.current = targetMember.uid;
            const switchRv = rivalObjs.get(targetMember.uid);
            if (switchRv) {
              localWorldDist = Math.max(0, switchRv.worldDistM);
              snapTrafficToWorldDist(localWorldDist);
            }
          }
          const targetRv = rivalObjs.get(targetMember.uid);
          if (targetRv) {
            const prevWorldDist = localWorldDist;
            localWorldDist += (targetRv.worldDistM - localWorldDist) * Math.min(1, dt * 12);
            const dzWorld = Math.max(0, localWorldDist - prevWorldDist);
            currentSpeedKmh = targetRv.speedKmh;

            // Scroll PBR Asphalt, Ground & Armco Guardrail textures in sync with spectated car
            texPack.asphalt.map.offset.y += dzWorld / ROAD_TILE_M;
            texPack.asphalt.normalMap.offset.y = texPack.asphalt.map.offset.y;
            texPack.asphalt.roughnessMap.offset.y = texPack.asphalt.map.offset.y;
            texPack.ground.map.offset.y += dzWorld / GROUND_TILE_M;
            texPack.ground.normalMap.offset.y = texPack.ground.map.offset.y;
            texPack.ground.roughnessMap.offset.y = texPack.ground.map.offset.y;
            texPack.guardrail.map.offset.x -= dzWorld / RAIL_TILE_M;
            texPack.guardrail.normalMap.offset.x = texPack.guardrail.map.offset.x;
            texPack.guardrail.roughnessMap.offset.x = texPack.guardrail.map.offset.x;
            if (texPack.guardrail.metalnessMap) {
              texPack.guardrail.metalnessMap.offset.x = texPack.guardrail.map.offset.x;
            }

            // Scroll environment instances
            const dashSpan = dashCountPerLane * dashStep;
            _quat.identity();
            _scl.set(1, 1, 1);
            for (let i = 0; i < dashTotal; i++) {
              dashZ[i] += dzWorld;
              if (dashZ[i] > 18) dashZ[i] -= dashSpan;
              _m4.makeTranslation(dashX[i], 0.018, dashZ[i]);
              dashInst.setMatrixAt(i, _m4);
            }
            dashInst.instanceMatrix.needsUpdate = true;

            const catSpan = catCountPerLine * 11;
            for (let i = 0; i < catTotal; i++) {
              catZ[i] += dzWorld;
              if (catZ[i] > 16) catZ[i] -= catSpan;
              _m4.makeTranslation(catX[i], 0.024, catZ[i]);
              catInst.setMatrixAt(i, _m4);
            }
            catInst.instanceMatrix.needsUpdate = true;

            const postSpan = postRows * postStep;
            for (let i = 0; i < postTotal; i++) {
              postZ[i] += dzWorld;
              if (postZ[i] > 16) postZ[i] -= postSpan;
              _m4.makeTranslation(postX[i], 0.39, postZ[i]);
              postInst.setMatrixAt(i, _m4);
            }
            postInst.instanceMatrix.needsUpdate = true;

            for (let i = 0; i < q.treeCount; i++) {
              treeZ[i] += dzWorld;
              if (treeZ[i] > 20) treeZ[i] -= treeSpan;
            }
            updateTreeMatrices(q.treeCount);

            for (let i = 0; i < q.hillCount; i++) {
              hillZ[i] += dzWorld * 0.65;
              if (hillZ[i] > 40) hillZ[i] -= hillSpan;
            }
            updateHillMatrices(q.hillCount);

            for (let i = 0; i < q.lampCount; i++) {
              lampZ[i] += dzWorld;
              if (lampZ[i] > 20) lampZ[i] -= lampSpan;
            }
            updateLampMatrices(q.lampCount);

            gantry.position.z += dzWorld;
            if (gantry.position.z > 20) gantry.position.z = -255;

            // Spawn & position deterministic MP traffic around spectated car
            while (localWorldDist + 196 >= nextWaveWorldDist) {
              spawnTrafficWave(200, undefined, nextWaveWorldDist);
              const detGap = Math.max(29, 43 - waveIdx * 0.25);
              nextWaveWorldDist += detGap + trafficRng() * 12;
            }
            for (let i = traffic.length - 1; i >= 0; i--) {
              const tc = traffic[i];
              tc.worldZ += (tc.speedKmh / 3.6) * dt;
              tc.z = -(tc.worldZ - localWorldDist);
              tc.group.position.z = tc.z;
              const wheelSpin = ((tc.speedKmh / 3.6) / 0.35) * dt;
              for (let w = 0; w < tc.handles.wheels.length; w++) {
                tc.handles.wheels[w].rotation.x -= wheelSpin;
              }
              tc.handles.setLightingMood(lampFactor, wetness, tc.isBraking);
              if (tc.z > 22 || tc.z < -265) {
                trafficGroup.remove(tc.group);
                traffic.splice(i, 1);
              }
            }

            // Render all rival cars relative to spectated car, keeping driver names visible
            for (const [uid, rv] of rivalObjs.entries()) {
              const live = mpLiveRivalsRef.current.get(uid);
              if (!live) {
                rv.group.visible = false;
                continue;
              }
              const relZ = -(rv.worldDistM - localWorldDist);
              rv.group.position.set(rv.x, 0, relZ);
              rv.group.visible = relZ > -265 && relZ < 24;
              if (!rv.crashed && rv.speedKmh > 0.5) {
                const wheelSpin = ((rv.speedKmh / 3.6) / 0.35) * dt;
                for (let w = 0; w < rv.handles.wheels.length; w++) {
                  rv.handles.wheels[w].rotation.x -= wheelSpin;
                }
              }
              rv.handles.setLightingMood(lampFactor, wetness, rv.isBraking || rv.crashed);

              const sub = rv.crashed
                ? 'CHOQUE'
                : uid === targetMember.uid
                  ? `${Math.round(rv.speedKmh)} km/h`
                  : (() => {
                      const d = Math.round(rv.worldDistM - localWorldDist);
                      return d >= 0 ? `+${d} m` : `${d} m`;
                    })();
              if (sub !== rv.badge.lastSub || rv.crashed !== rv.badge.lastCrashed) {
                rv.badge.lastSub = sub;
                rv.badge.lastCrashed = rv.crashed;
                rv.badge.redraw(sub, rv.crashed);
              }
            }

            // Cinematic 3rd-person chase camera behind spectated car
            const targetCamX = targetRv.x * 0.94;
            camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 8);
            camera.position.y += (2.85 - camera.position.y) * Math.min(1, dt * 8);
            camera.position.z += (8.6 - camera.position.z) * Math.min(1, dt * 8);
            camera.lookAt(targetRv.x, 1.15, -26);
            camera.rotation.z = 0;
            const targetFov = THREE.MathUtils.clamp(68 + (targetRv.speedKmh - 190) * 0.06, 68, 78);
            if (Math.abs(camera.fov - targetFov) > 0.2) {
              camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
              camera.updateProjectionMatrix();
            }

            spectateHudAccum += dt;
            if (spectateHudAccum >= 0.1) {
              spectateHudAccum = 0;
              setSpectateInfo({
                uid: targetMember.uid,
                nickname: targetMember.nickname,
                speedKmh: Math.round(targetRv.speedKmh),
                distanceM: Math.round(targetRv.worldDistM),
                aliveCount: alive.length,
                paintColor: targetMember.paintColor,
                allDone: false,
              });
              setMpMembersLive(
                Array.from(mpLiveRivalsRef.current.values()).sort(
                  (a, b) => b.distanceM - a.distanceM,
                ),
              );
            }
          }
        }
      } else {
        // Dramatic short impact shake before spectating (MP) or showing crash summary
        crashTimer -= dt;
        camera.position.x = playerX + (Math.random() - 0.5) * 0.34;
        camera.position.y = 1.16 + (Math.random() - 0.5) * 0.24;
        playerCockpit.root.position.x = camera.position.x;
        if (crashTimer <= 0) {
          myCrashStats = {
            distanceMeters: Math.round(distanceMeters),
            topSpeedKmh: Math.round(topSpeedKmh),
            dodgedCount,
            nearMissCount,
          };
          const alive = mpRun ? getAliveRivalsSorted() : [];
          if (mpRun && alive.length > 0) {
            spectating = true;
            spectatingActiveRef.current = true;
            playerCockpit.root.visible = false;
            const firstTarget = alive[0];
            spectateTargetUidRef.current = firstTarget.uid;
            const firstRv = rivalObjs.get(firstTarget.uid);
            if (firstRv) {
              localWorldDist = Math.max(0, firstRv.worldDistM);
              snapTrafficToWorldDist(localWorldDist);
            }
            setSpectateInfo({
              uid: firstTarget.uid,
              nickname: firstTarget.nickname,
              speedKmh: Math.round(firstTarget.speedKmh),
              distanceM: Math.round(firstTarget.distanceM),
              aliveCount: alive.length,
              paintColor: firstTarget.paintColor,
              allDone: false,
            });
            setCountdownLabel(null);
            setNearMissBanner(null);
            void persistHighwayFinishRef.current(myCrashStats);
          } else {
            disposed = true;
            void handleCrashFinishRef.current(myCrashStats);
            return;
          }
        }
      }

      // Sync Cinematic Post-Processing Shader Uniforms
      if (cinematicPass && cinematicPass.enabled) {
        const speedNorm = THREE.MathUtils.clamp((currentSpeedKmh - 185) / 185, 0, 1);
        cinematicPass.uniforms.uTime.value = elapsedSec;
        cinematicPass.uniforms.uSpeedBlur.value = speedNorm * 0.85;
        cinematicPass.uniforms.uRainAmount.value = rainAmt;
        cinematicPass.uniforms.uVignette.value = 0.22 + lampFactor * 0.12;
        if (lightingState.isNightLight) {
          _tmpGradeTint.setRGB(0.94, 0.98, 1.06);
        } else if (weather.stormFactor > 0.25) {
          _tmpGradeTint.setRGB(0.91, 0.95, 1.03);
        } else if (lightingState.phase === 'sunset' || lightingState.phase === 'dawn') {
          _tmpGradeTint.setRGB(1.06, 0.97, 0.9);
        } else {
          _tmpGradeTint.setRGB(1.01, 1.01, 0.99);
        }
        cinematicPass.uniforms.uTint.value.copy(_tmpGradeTint);
        cinematicPass.uniforms.uFlash.value.setRGB(
          lightningFlash * 0.32 + crashFlash * 0.45,
          lightningFlash * 0.36 + crashFlash * 0.12,
          lightningFlash * 0.46 + crashFlash * 0.1,
        );
        cinematicPass.uniforms.uPulse.value = rebufoPulse;
      }

      if (composer && q.enableComposer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      scheduleNext();
    };

    const clearRaceHolds = () => {
      gasHoldRef.current = false;
      brakeHoldRef.current = false;
      steerLeftHoldRef.current = false;
      steerRightHoldRef.current = false;
      holdSteerCooldownRef.current = 0;
    };
    const onRaceVisibilityChange = () => {
      clearRaceHolds();
      if (!document.hidden && mpRun) {
        const sNow = Date.now() + mpServerOffsetMsRef.current;
        const left = mpRun.startAtMs - sNow;
        const nextCd =
          left > 2000 ? '3' : left > 1000 ? '2' : left > 0 ? '1' : left > -650 ? '¡YA!' : null;
        if (nextCd !== lastCountdownShown) {
          lastCountdownShown = nextCd;
          setCountdownLabel(nextCd);
        }
      }
    };
    window.addEventListener('blur', clearRaceHolds);
    document.addEventListener('visibilitychange', onRaceVisibilityChange);

    scheduleNext();

    return () => {
      disposed = true;
      unsubTime();
      unsubWeather();
      unsubLightning();
      window.removeEventListener('blur', clearRaceHolds);
      document.removeEventListener('visibilitychange', onRaceVisibilityChange);
      window.removeEventListener('resize', onResize);
      if (isSoftwareGl) {
        window.clearTimeout(rafId);
      } else {
        window.cancelAnimationFrame(rafId);
      }
      try {
        engineOsc?.stop();
        void audioCtx?.close();
      } catch {
        // ignore
      }
      for (const rv of rivalObjs.values()) {
        rv.badge.tex.dispose();
        rv.badge.mat.dispose();
      }
      gTex.dispose();
      composer?.dispose();
      trafficCache.dispose();
      texPack.dispose();
      for (const m of [
        groundMat,
        shoulderMat,
        wetAsphalt.material,
        lineMat,
        railMat,
        steelMat,
        darkPostMat,
        catMat,
        trunkMat,
        canopyMat,
        hillMat,
        lampBulbMat,
        lampPoolMat,
        gBoardMat,
        rainMat,
        dustMat,
        sprayMat,
      ]) {
        m.dispose();
      }
      rainGeo.dispose();
      dustGeo.dispose();
      sprayGeo.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (!m.userData.__shared) {
            m.geometry?.dispose();
          }
        }
      });
      skyDomeMat.dispose();
      skyDomeMesh.geometry.dispose();
      envMap.dispose();
      renderer.dispose();
      host.innerHTML = '';
    };
  }, [phase, shiftLane]);

  const speedAbove200 = hudSpeedKmh >= 200;
  const carConditionPct = activeOwnedCar?.conditionPct ?? 100;
  const carFuelPct = activeOwnedCar?.fuelPct ?? 100;
  const canDriveCar = carConditionPct > 0 && carFuelPct > 0;
  const serviceCosts = activeOwnedCar
    ? computeCarServiceCost(activeOwnedCar.modelSlug, carConditionPct, carFuelPct)
    : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-slate-100 flex flex-col select-none">
      {/* Top Bar when in Lobby or Result */}
      {phase !== 'playing' && (
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0">
              <Gauge className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-base sm:text-lg text-white leading-tight truncate">
                Carrera Online · A-375
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Solo o Multijugador (4 jug.) · 3 carriles 1ª persona · Coche propio
              </p>
            </div>
          </div>
          <button
            onClick={handleSafeClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors shrink-0"
            aria-label="Salir de Carrera Online"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* PHASE: LOBBY / GATE */}
      {phase === 'lobby' && (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left column: Ownership Gate & Launch Card */}
            <div className="lg:col-span-7 space-y-4">
              {!activeOwnedCar || !activeModel ? (
                <div className="rounded-2xl bg-red-950/60 border border-red-500/40 p-5 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl bg-red-500/20 border border-red-400/40 flex items-center justify-center text-red-400 shrink-0">
                      <ShieldAlert className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-lg font-extrabold text-red-200">
                        Acceso denegado a Carrera Online
                      </h3>
                      <p className="text-sm text-red-100/90 mt-1 leading-relaxed">
                        Necesitas tener al menos un coche comprado en propiedad para entrar a Carrera Online. No hace falta estar montado en él.
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/90 border border-slate-700/80 p-3.5 text-xs text-slate-300 space-y-1.5">
                    <div className="font-bold text-amber-300">¿Cómo entrar correctamente?</div>
                    <p>1. Compra cualquier coche en el Concesionario de Alcalá (al sur de la Feria).</p>
                    <p>2. Con tenerlo comprado en tu garaje ya puedes unirte o crear salas online desde cualquier lugar.</p>
                  </div>
                  <button
                    onClick={onClose}
                    className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-sm text-white transition-colors"
                  >
                    Volver al mapa
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl border border-white/25 flex items-center justify-center shrink-0"
                        style={{ backgroundColor: activeOwnedCar.paintColor }}
                      >
                        <Car className="w-6 h-6 text-white drop-shadow" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                          Coche en propiedad verificado
                        </div>
                        <h3 className="text-lg font-extrabold text-white truncate">
                          {activeModel.name}
                        </h3>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold tabular-nums ${
                          activeCarBonus.multiplier > 1
                            ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                            : activeCarBonus.multiplier < 1
                              ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                              : 'bg-slate-800 border-slate-600 text-slate-200'
                        }`}
                      >
                        {activeCarBonus.bonusPctLabel}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-blue-500/20 border border-blue-400/40 text-xs font-bold text-blue-300 tabular-nums">
                        Motor Nv.{activeOwnedCar.engineLevel}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                      <div className="text-[11px] text-slate-400">Plus coche</div>
                      <div
                        className={`text-sm font-extrabold tabular-nums ${
                          activeCarBonus.multiplier > 1
                            ? 'text-emerald-300'
                            : activeCarBonus.multiplier < 1
                              ? 'text-amber-300'
                              : 'text-slate-100'
                        }`}
                      >
                        {activeCarBonus.bonusPctLabel}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                      <div className="text-[11px] text-slate-400">Máx. carrera</div>
                      <div className="text-sm font-extrabold text-amber-300 tabular-nums">
                        {activeCarBonus.maxRunReward} GZC
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                      <div className="text-[11px] text-slate-400">Tu récord</div>
                      <div className="text-sm font-extrabold text-emerald-300 tabular-nums">
                        {personalBest
                          ? `${personalBest.bestDistanceMeters.toLocaleString('es-ES')} m`
                          : 'Sin marca'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5">
                      <div className="text-[11px] text-slate-400">Tope hoy ({activeCarBonus.tierLabel})</div>
                      <div
                        className={`text-sm font-extrabold tabular-nums ${
                          earnedToday >= dailyCap ? 'text-rose-300' : 'text-sky-300'
                        }`}
                      >
                        {earnedToday.toLocaleString('es-ES')}/{dailyCap.toLocaleString('es-ES')}
                      </div>
                    </div>
                  </div>
                  {earnedToday >= dailyCap && (
                    <div className="rounded-xl bg-amber-950/50 border border-amber-500/40 px-3 py-2 text-xs text-amber-200">
                      Has alcanzado el límite diario de {dailyCap.toLocaleString('es-ES')} GZC. En un jugador no podrás volver a salir hasta mañana, pero puedes seguir creando y jugando carreras multijugador (sin ganar monedas).
                    </div>
                  )}

                  {/* Vehicle Mechanical Condition & Fuel Panel */}
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-slate-200">
                            <Wrench className="w-3.5 h-3.5 text-sky-400" />
                            Estado mecánico
                          </span>
                          <span
                            className={`font-extrabold tabular-nums ${
                              carConditionPct <= 20
                                ? 'text-rose-400'
                                : carConditionPct <= 45
                                  ? 'text-amber-300'
                                  : 'text-emerald-300'
                            }`}
                          >
                            {carConditionPct}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              carConditionPct <= 20
                                ? 'bg-rose-500'
                                : carConditionPct <= 45
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                            }`}
                            style={{ width: `${carConditionPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-slate-200">
                            <Fuel className="w-3.5 h-3.5 text-amber-400" />
                            Gasolina
                          </span>
                          <span
                            className={`font-extrabold tabular-nums ${
                              carFuelPct <= 20
                                ? 'text-rose-400'
                                : carFuelPct <= 45
                                  ? 'text-amber-300'
                                  : 'text-sky-300'
                            }`}
                          >
                            {carFuelPct}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              carFuelPct <= 20
                                ? 'bg-rose-500'
                                : carFuelPct <= 45
                                  ? 'bg-amber-400'
                                  : 'bg-sky-400'
                            }`}
                            style={{ width: `${carFuelPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400">
                      Desgaste y consumo proporcionales a los km recorridos (si te chocas nada más salir apenas gastas); más premio por km y tiempo al volante.
                    </p>

                    {!canDriveCar && (
                      <div className="rounded-lg bg-rose-950/70 border border-rose-500/40 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>
                          {carConditionPct <= 0 && carFuelPct <= 0
                            ? 'El coche está averiado y sin combustible. Repara y reposta abajo para volver a Carrera Online.'
                            : carConditionPct <= 0
                              ? 'Motor y chasis agotados (0%). Repara el coche para poder salir a Carrera Online.'
                              : 'Depósito vacío (0%). Echa gasolina para poder salir a Carrera Online.'}
                        </span>
                      </div>
                    )}

                    {serviceCosts && (serviceCosts.needsRepair || serviceCosts.needsRefuel) && (
                      <div className="flex flex-wrap gap-2">
                        {serviceCosts.needsRepair && (
                          <button
                            type="button"
                            disabled={servicing !== null}
                            onClick={() => void handleServiceActiveCar('repair')}
                            className="flex-1 min-w-[120px] py-2 px-3 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-400/40 text-xs font-bold text-sky-200 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>
                              {servicing === 'repair'
                                ? 'Reparando...'
                                : `Reparar (${serviceCosts.repairCost} GZC)`}
                            </span>
                          </button>
                        )}
                        {serviceCosts.needsRefuel && (
                          <button
                            type="button"
                            disabled={servicing !== null}
                            onClick={() => void handleServiceActiveCar('refuel')}
                            className="flex-1 min-w-[120px] py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-xs font-bold text-amber-200 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                          >
                            <Fuel className="w-3.5 h-3.5" />
                            <span>
                              {servicing === 'refuel'
                                ? 'Repostando...'
                                : `Gasolina (${serviceCosts.refuelCost} GZC)`}
                            </span>
                          </button>
                        )}
                        {serviceCosts.needsRepair && serviceCosts.needsRefuel && (
                          <button
                            type="button"
                            disabled={servicing !== null}
                            onClick={() => void handleServiceActiveCar('full')}
                            className="flex-1 min-w-[140px] py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                          >
                            <span>
                              {servicing === 'full'
                                ? 'Puesta a punto...'
                                : `Todo 100% (${serviceCosts.fullCost} GZC)`}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Multiplayer Room Section (up to 4 players in single-file grid) */}
                  <div className="rounded-xl bg-slate-950/90 border border-emerald-500/35 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                        <Users className="w-4 h-4" />
                        <span>Multijugador (hasta {RACE_MAX_PLAYERS} jugadores)</span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black tracking-normal">
                          x2 GZC
                        </span>
                      </div>
                      {mpRoom && (
                        <span className="text-[11px] font-mono-num font-bold text-slate-300">
                          {mpRoom.roomId} · {mpRoom.members.length}/{RACE_MAX_PLAYERS}
                        </span>
                      )}
                    </div>

                    {mpError && (
                      <div className="rounded-lg bg-rose-950/70 border border-rose-500/40 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200">
                        {mpError}
                      </div>
                    )}

                    {!mpRoom ? (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={handleCreateMpRoom}
                          disabled={mpBusy || !canDriveCar || !onSendWs}
                          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:brightness-110 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Users className="w-4 h-4" />
                          <span>
                            {mpBusy ? 'Creando sala...' : 'Crear Sala Multijugador (avisa a todos)'}
                          </span>
                        </button>

                        {openRooms.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Salas abiertas ahora
                            </div>
                            {openRooms.map((r) => (
                              <div
                                key={r.roomId}
                                className="flex items-center justify-between gap-2 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-white truncate">
                                    Sala de {r.hostName}
                                  </span>
                                  <span className="text-slate-400 ml-1.5 tabular-nums">
                                    {r.members.length}/{r.maxPlayers}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  disabled={mpBusy || !canDriveCar || r.members.length >= r.maxPlayers}
                                  onClick={() => handleJoinMpRoom(r.roomId)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[11px] disabled:opacity-50"
                                >
                                  Unirse
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {[0, 1, 2, 3].map((slot) => {
                            const mem = mpRoom.members.find((m) => m.slotIndex === slot);
                            const isHost = mem && mem.uid === mpRoom.hostUid;
                            const isSelf =
                              mem && (mem.uid === currentUserUid || mem.userId === currentUserId);
                            return (
                              <div
                                key={slot}
                                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                                  mem
                                    ? isSelf
                                      ? 'bg-emerald-950/60 border-emerald-500/50'
                                      : 'bg-slate-900 border-slate-700'
                                    : 'bg-slate-900/40 border-dashed border-slate-800 text-slate-500'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="w-6 h-6 rounded-md bg-slate-800 text-amber-300 font-black text-[10px] flex items-center justify-center shrink-0">
                                    P{slot + 1}
                                  </span>
                                  {mem ? (
                                    <div className="min-w-0">
                                      <div className="font-bold text-white truncate flex items-center gap-1">
                                        <span
                                          className="w-2 h-2 rounded-full shrink-0 border border-white/30"
                                          style={{ backgroundColor: mem.paintColor }}
                                        />
                                        <span className="truncate">{mem.nickname}</span>
                                        {isHost && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                                      </div>
                                      <div className="text-[10px] text-slate-400 truncate">
                                        {mem.carName}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] italic">Esperando piloto...</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-2">
                          {mpRoom.hostUid === currentUserUid ||
                          mpRoom.members.find((m) => m.uid === mpRoom.hostUid)?.userId ===
                            currentUserId ? (
                            <button
                              type="button"
                              onClick={handleStartMpRoom}
                              disabled={
                                mpBusy ||
                                !canDriveCar ||
                                (earnedToday >= dailyCap && mpRoom.members.length < 2)
                              }
                              className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg transition disabled:opacity-50"
                            >
                              <Flag className="w-4 h-4" />
                              <span>
                                {mpBusy
                                  ? 'Arrancando...'
                                  : earnedToday >= dailyCap && mpRoom.members.length < 2
                                    ? 'Esperando al menos 1 rival...'
                                    : 'Listo y Jugar'}
                              </span>
                            </button>
                          ) : (
                            <div className="flex-1 py-2 px-3 rounded-xl bg-slate-900 border border-slate-700 text-center text-[11px] font-bold text-amber-300">
                              Esperando a que el anfitrión pulse «Listo y Jugar»...
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={handleLeaveMpRoom}
                            className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Salir</span>
                          </button>
                        </div>
                        {earnedToday >= dailyCap && mpRoom.members.length < 2 && (
                          <div className="text-[11px] text-amber-200/90 text-center">
                            Has llegado al límite diario: espera a que se una al menos 1 jugador para jugar en multijugador (sin monedas).
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 text-xs text-slate-300 space-y-1">
                    <div className="font-bold text-slate-100">Controles en 1ª persona</div>
                    <p>
                      Mueve entre los 3 carriles con <strong className="text-white">A / D</strong>,{' '}
                      <strong className="text-white">◀ / ▶</strong> o deslizando en pantalla.
                    </p>
                    <p>
                      Usa <strong className="text-emerald-300">W / ▲</strong> para acelerar extra y{' '}
                      <strong className="text-amber-300">S / ▼</strong> para frenar en adelantamientos ajustados.
                    </p>
                  </div>

                  <button
                    onClick={handleStartRun}
                    disabled={starting || !canDriveCar || earnedToday >= dailyCap}
                    className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-600 hover:from-emerald-400 hover:to-blue-500 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    {starting
                      ? 'Entrando al carril...'
                      : !canDriveCar
                        ? 'Repara y echa gasolina para conducir'
                        : earnedToday >= dailyCap
                          ? 'Límite diario alcanzado (solo multijugador)'
                          : 'Jugar en Solitario (+200 km/h)'}
                  </button>
                </div>
              )}
            </div>

            {/* Right column: Best Distance Ranking */}
            <div className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  <h3 className="font-bold text-sm text-white">Ranking Carrera Online</h3>
                </div>
                <span className="text-[11px] text-slate-400">Top distancia</span>
              </div>

              {loadingBoard ? (
                <div className="py-8 text-center text-xs text-slate-400">Cargando récords...</div>
              ) : leaderboard.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Aún no hay marcas registradas. ¡Sé el primero en cruzar la A-375!
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                  {leaderboard.slice(0, 12).map((row) => {
                    const modelDef = CAR_MODELS_BY_SLUG.get(row.carModelSlug);
                    const isMe = row.userId === currentUserId;
                    return (
                      <div
                        key={row.userId}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                          isMe
                            ? 'bg-emerald-950/50 border-emerald-500/40'
                            : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg font-extrabold flex items-center justify-center shrink-0 ${
                              row.rank === 1
                                ? 'bg-amber-400 text-slate-950'
                                : row.rank === 2
                                  ? 'bg-slate-300 text-slate-900'
                                  : row.rank === 3
                                    ? 'bg-amber-700 text-white'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {row.rank}
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                            style={{ backgroundColor: row.carPaintColor }}
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {row.name}
                              {isMe && <span className="text-emerald-400 ml-1">(Tú)</span>}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {modelDef?.brand ?? row.carModelSlug} · {row.bestTopSpeedKmh} km/h
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-extrabold text-amber-300 tabular-nums">
                            {row.bestDistanceMeters.toLocaleString('es-ES')} m
                          </div>
                          <div className="text-[10px] text-slate-400 tabular-nums">
                            {row.totalRuns} {row.totalRuns === 1 ? 'carrera' : 'carreras'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PHASE: FIRST-PERSON PLAYING */}
      {phase === 'playing' && (
        <div
          className="relative flex-1 w-full h-full overflow-hidden bg-slate-950 touch-none"
          onTouchStart={(e) => {
            swipeStartXRef.current = e.touches[0]?.clientX ?? null;
            swipeTriggeredRef.current = false;
          }}
          onTouchMove={(e) => {
            if (swipeStartXRef.current === null || swipeTriggeredRef.current) return;
            const curX = e.touches[0]?.clientX;
            if (typeof curX !== 'number') return;
            const dx = curX - swipeStartXRef.current;
            if (Math.abs(dx) >= 28) {
              swipeTriggeredRef.current = true;
              swipeStartXRef.current = curX;
              shiftLane(dx < 0 ? -1 : 1);
            }
          }}
          onTouchEnd={() => {
            swipeStartXRef.current = null;
            swipeTriggeredRef.current = false;
          }}
        >
          {/* Isolated WebGL Canvas Container (No backdrop-blur overlays!) */}
          <div ref={canvasHostRef} className="absolute inset-0 w-full h-full touch-none" />

          {/* Top Compact Responsive Digital Cockpit HUD (zero clipping on all screens!) */}
          <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
            <div className="order-1 flex items-center gap-1.5 pointer-events-auto relative shrink-0">
              <button
                onClick={handleSafeClose}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-950/90 border border-slate-700 text-white flex items-center justify-center shadow-lg"
                aria-label="Salir"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                onClick={() => setMuted((m) => !m)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-200 flex items-center justify-center shadow-lg"
                aria-label={muted ? 'Activar sonido' : 'Silenciar'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setShowQualityMenu((v) => !v)}
                className="h-9 sm:h-10 px-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-100 flex items-center gap-1.5 shadow-lg text-xs font-bold"
                aria-label="Calidad gráfica"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">{HIGHWAY_QUALITY_PRESETS[qualityTier].label}</span>
              </button>
              <div className="hidden lg:flex items-center gap-1.5 h-10 px-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-[11px] font-bold text-slate-200 shadow-lg tabular-nums">
                {worldBadge.isRain ? (
                  <CloudRain className="w-3.5 h-3.5 text-sky-400" />
                ) : worldBadge.isNight ? (
                  <Moon className="w-3.5 h-3.5 text-indigo-300" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>{worldBadge.hourLabel}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-300 truncate max-w-[90px]">{worldBadge.phaseLabel}</span>
              </div>

              {showQualityMenu && (
                <div className="absolute top-11 left-0 z-20 w-44 rounded-xl bg-slate-950/95 border border-slate-700 p-1.5 shadow-2xl">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Calidad gráfica
                  </div>
                  {QUALITY_ORDER.map((tier) => {
                    const active = tier === qualityTier;
                    return (
                      <button
                        key={tier}
                        onClick={() => handleSelectQuality(tier)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center justify-between transition-colors ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <span>{HIGHWAY_QUALITY_PRESETS[tier].label}</span>
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Central Digital Speedometer, Distance & Esquivados (ALWAYS visible!) */}
            <div className="order-3 sm:order-2 w-full sm:w-auto flex justify-center">
              <div className="inline-flex items-center gap-2.5 sm:gap-3.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-2xl bg-slate-950/92 border border-slate-700 shadow-xl max-w-full">
                <div className="text-center pr-2.5 sm:pr-3.5 border-r border-slate-800 shrink-0">
                  <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Distancia
                  </div>
                  <div className="text-sm sm:text-lg font-extrabold text-white tabular-nums leading-tight">
                    {hudDistanceM.toLocaleString('es-ES')} m
                  </div>
                </div>
                <div className="text-center pr-2.5 sm:pr-3.5 border-r border-slate-800 shrink-0">
                  <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Velocidad
                  </div>
                  <div
                    className={`text-base sm:text-2xl font-black tabular-nums leading-none ${
                      hudSpeedKmh >= 260
                        ? 'text-rose-400'
                        : speedAbove200
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                    }`}
                  >
                    {hudSpeedKmh} <span className="text-[10px] sm:text-xs font-bold">km/h</span>
                  </div>
                </div>
                <div className="text-center shrink-0">
                  <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Esquivados
                  </div>
                  <div className="text-sm sm:text-lg font-extrabold text-sky-300 tabular-nums leading-tight">
                    {hudDodged}
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Condition, Fuel & Lane indicator */}
            <div className="order-2 sm:order-3 flex items-center gap-2 h-9 sm:h-10 px-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-[11px] font-bold tabular-nums shrink-0 shadow-lg">
              <span
                className={`flex items-center gap-1 ${
                  carConditionPct <= 25 ? 'text-rose-400' : 'text-sky-300'
                }`}
              >
                <Wrench className="w-3 h-3" />
                {carConditionPct}%
              </span>
              <span
                className={`flex items-center gap-1 ${
                  carFuelPct <= 25 ? 'text-rose-400' : 'text-amber-300'
                }`}
              >
                <Fuel className="w-3 h-3" />
                {carFuelPct}%
              </span>
              <div className="hidden sm:flex items-center gap-1 pl-1.5 border-l border-slate-800">
                {[0, 1, 2].map((l) => (
                  <span
                    key={l}
                    className={`w-2.5 h-2.5 rounded-full transition-colors ${
                      hudLane === l ? 'bg-emerald-400' : 'bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Live Multiplayer Race Standings Strip */}
          {activeMpRunRef.current && mpMembersLive.length > 0 && (
            <div className="absolute top-[102px] sm:top-16 right-2.5 z-10 pointer-events-none flex flex-col gap-1 items-end">
              {mpMembersLive.slice(0, 4).map((m, idx) => {
                const isSelf = m.uid === currentUserUid || m.userId === currentUserId;
                return (
                  <div
                    key={m.uid}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-bold tabular-nums shadow-md ${
                      isSelf
                        ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-100'
                        : 'bg-slate-950/88 border-slate-700 text-slate-200'
                    }`}
                  >
                    <span className="text-amber-300 font-black">{idx + 1}º</span>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: m.paintColor }}
                    />
                    <span className="max-w-[78px] truncate">{m.nickname}</span>
                    {m.crashed ? (
                      <span className="text-rose-400 font-black">CHOQUE</span>
                    ) : (
                      <span className="text-sky-300">{Math.round(m.distanceM)} m</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Synchronized Multiplayer Countdown Overlay (3 · 2 · 1 · ¡YA!) */}
          {countdownLabel && (
            <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
              <div
                className={`text-6xl sm:text-8xl font-black tracking-tight drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)] ${
                  countdownLabel === '¡YA!' ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {countdownLabel}
              </div>
            </div>
          )}

          {/* Near-Miss Rebufo Callout */}
          {nearMissBanner && (
            <div className="absolute top-28 sm:top-20 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
              <div className="px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black text-sm shadow-lg flex items-center gap-1.5">
                <Flame className="w-4 h-4" />
                {nearMissBanner}
              </div>
            </div>
          )}

          {/* Bottom Touch Controls (driving) OR Spectator Mode Bar */}
          {spectateInfo ? (
            <div className="absolute bottom-4 left-3 right-3 z-20 flex flex-col items-center gap-2 pointer-events-none">
              <div className="pointer-events-auto w-full max-w-lg rounded-2xl bg-slate-950/92 border border-sky-400/50 px-4 py-3 shadow-2xl backdrop-blur-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                      <Eye className="w-3.5 h-3.5" />
                      Espectador
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                      style={{ backgroundColor: spectateInfo.paintColor }}
                    />
                    <span className="font-extrabold text-sm text-white truncate">
                      {spectateInfo.allDone ? 'Todos han terminado' : spectateInfo.nickname}
                    </span>
                  </div>
                  {!spectateInfo.allDone && (
                    <span className="text-xs font-mono-num font-bold text-amber-300 shrink-0">
                      {spectateInfo.speedKmh} km/h · {spectateInfo.distanceM.toLocaleString('es-ES')} m
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {spectateInfo.aliveCount > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => spectateCycleRef.current(-1)}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Anterior</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => spectateCycleRef.current(1)}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <span>Siguiente</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => spectateExitRef.current()}
                    className="ml-auto px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold"
                  >
                    Ver resultados
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="absolute bottom-4 left-4 right-4 z-10 flex items-end justify-between pointer-events-none"
              onTouchStart={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
            >
              {/* Left Steer + Brake */}
              <div className="flex items-end gap-2.5 pointer-events-auto">
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    steerLeftHoldRef.current = true;
                    shiftLane(-1);
                  }}
                  onPointerUp={() => {
                    steerLeftHoldRef.current = false;
                  }}
                  onPointerCancel={() => {
                    steerLeftHoldRef.current = false;
                  }}
                  onPointerLeave={() => {
                    steerLeftHoldRef.current = false;
                  }}
                  className="w-16 h-16 sm:w-20 sm:h-16 rounded-2xl bg-slate-950/90 active:bg-blue-600 border-2 border-slate-600 text-white flex items-center justify-center shadow-xl touch-none"
                  aria-label="Carril izquierdo"
                >
                  <ChevronLeft className="w-9 h-9" />
                </button>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    brakeHoldRef.current = true;
                  }}
                  onPointerUp={() => {
                    brakeHoldRef.current = false;
                  }}
                  onPointerCancel={() => {
                    brakeHoldRef.current = false;
                  }}
                  onPointerLeave={() => {
                    brakeHoldRef.current = false;
                  }}
                  className="h-12 px-3.5 rounded-xl bg-slate-950/90 active:bg-rose-600 border border-slate-600 text-xs font-extrabold text-rose-300 shadow-lg touch-none"
                >
                  FRENO
                </button>
              </div>

              {/* Right Steer + Boost */}
              <div className="flex items-end gap-2.5 pointer-events-auto">
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    gasHoldRef.current = true;
                  }}
                  onPointerUp={() => {
                    gasHoldRef.current = false;
                  }}
                  onPointerCancel={() => {
                    gasHoldRef.current = false;
                  }}
                  onPointerLeave={() => {
                    gasHoldRef.current = false;
                  }}
                  className="h-12 px-3.5 rounded-xl bg-slate-950/90 active:bg-emerald-600 border border-slate-600 text-xs font-extrabold text-emerald-300 flex items-center gap-1 shadow-lg touch-none"
                >
                  <Zap className="w-3.5 h-3.5" />
                  GAS+
                </button>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    steerRightHoldRef.current = true;
                    shiftLane(1);
                  }}
                  onPointerUp={() => {
                    steerRightHoldRef.current = false;
                  }}
                  onPointerCancel={() => {
                    steerRightHoldRef.current = false;
                  }}
                  onPointerLeave={() => {
                    steerRightHoldRef.current = false;
                  }}
                  className="w-16 h-16 sm:w-20 sm:h-16 rounded-2xl bg-slate-950/90 active:bg-blue-600 border-2 border-slate-600 text-white flex items-center justify-center shadow-xl touch-none"
                  aria-label="Carril derecho"
                >
                  <ChevronRight className="w-9 h-9" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PHASE: CRASH RESULT & TOP RANKING */}
      {phase === 'result' && (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-white">Fin del trayecto</h3>
                    <p className="text-xs text-slate-400">{activeModel?.name}</p>
                  </div>
                </div>
                {finishResult?.isNewRecord && (
                  <span className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5" />
                    ¡NUEVO RÉCORD!
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <div className="text-xs text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-sky-400" />
                    Distancia recorrida
                  </div>
                  <div className="text-2xl font-black text-white tabular-nums mt-0.5">
                    {(lastRunStats?.distanceMeters ?? 0).toLocaleString('es-ES')} m
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <div className="text-xs text-slate-400 flex items-center gap-1">
                    <Gauge className="w-3.5 h-3.5 text-amber-400" />
                    Velocidad punta
                  </div>
                  <div className="text-2xl font-black text-amber-300 tabular-nums mt-0.5">
                    {lastRunStats?.topSpeedKmh ?? 0} km/h
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <div className="text-xs text-slate-400">Coches esquivados</div>
                  <div className="text-xl font-extrabold text-sky-300 tabular-nums mt-0.5">
                    {lastRunStats?.dodgedCount ?? 0}
                    {(lastRunStats?.nearMissCount ?? 0) > 0 && (
                      <span className="text-xs text-amber-300 ml-1.5">
                        ({lastRunStats?.nearMissCount} rebufos)
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <div className="text-xs text-slate-400 flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 text-emerald-400" />
                    Recompensa
                    {finishResult?.isMultiplayer && (
                      <span className="ml-auto px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black">
                        x2
                      </span>
                    )}
                  </div>
                  <div className="text-xl font-extrabold text-emerald-400 tabular-nums mt-0.5">
                    {finishing
                      ? 'Calculando...'
                      : `+${(finishResult?.rewardGzc ?? 0).toLocaleString('es-ES')} GZC`}
                  </div>
                  {!finishing && finishResult && finishResult.rewardGzc === 0 && finishResult.dailyRemainingGzc === 0 && (
                    <div className="text-[10px] text-amber-300 mt-0.5">Límite diario alcanzado</div>
                  )}
                </div>
              </div>

              {mpStandingsFinal.length > 0 && (
                <div className="rounded-xl bg-indigo-950/50 border border-indigo-500/40 p-3 space-y-1.5">
                  <div className="text-xs font-extrabold text-indigo-200 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    Resultado de la sala Carrera Online
                  </div>
                  {mpStandingsFinal.map((m, idx) => (
                    <div
                      key={m.uid}
                      className="flex items-center justify-between text-xs px-2 py-1 rounded-lg bg-slate-950/70"
                    >
                      <span className="flex items-center gap-1.5 min-w-0 font-bold text-white">
                        <span className="text-amber-300 font-black">{idx + 1}º</span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: m.paintColor }}
                        />
                        <span className="truncate">{m.nickname}</span>
                      </span>
                      <span className="font-mono-num text-sky-300 font-bold">
                        {Math.round(m.distanceM).toLocaleString('es-ES')} m
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {finishResult && (
                <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-xs text-emerald-200">
                  <Award className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    {finishResult.xpGained > 0 && `+${finishResult.xpGained} XP · `}
                    {finishResult.prestigeGained > 0 && `+${finishResult.prestigeGained} Prestigio · `}
                    Coche: {finishResult.carBonusPctLabel ?? activeCarBonus.bonusPctLabel} · Restante hoy:{' '}
                    {finishResult.dailyRemainingGzc.toLocaleString('es-ES')} /{' '}
                    {(finishResult.dailyCap ?? dailyCap).toLocaleString('es-ES')} GZC
                  </span>
                </div>
              )}

              {/* Post-run Wear & Refuel Strip */}
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-2.5">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 font-bold text-slate-300">
                        <Wrench className="w-3.5 h-3.5 text-sky-400" />
                        Estado
                      </span>
                      <span className="font-extrabold text-white tabular-nums">
                        {carConditionPct}%
                        {typeof finishResult?.wearLostPct === 'number' && finishResult.wearLostPct > 0 && (
                          <span className="text-rose-400 ml-1">(-{finishResult.wearLostPct}%)</span>
                        )}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          carConditionPct <= 20
                            ? 'bg-rose-500'
                            : carConditionPct <= 45
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                        }`}
                        style={{ width: `${carConditionPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 font-bold text-slate-300">
                        <Fuel className="w-3.5 h-3.5 text-amber-400" />
                        Gasolina
                      </span>
                      <span className="font-extrabold text-white tabular-nums">
                        {carFuelPct}%
                        {typeof finishResult?.fuelLostPct === 'number' && finishResult.fuelLostPct > 0 && (
                          <span className="text-amber-400 ml-1">(-{finishResult.fuelLostPct}%)</span>
                        )}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          carFuelPct <= 20
                            ? 'bg-rose-500'
                            : carFuelPct <= 45
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                        }`}
                        style={{ width: `${carFuelPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {!canDriveCar && (
                  <div className="text-xs font-semibold text-rose-300">
                    Tu coche ha llegado al límite de desgaste o sin gasolina. Repara y reposta abajo antes de la siguiente tirada.
                  </div>
                )}

                {serviceCosts && (serviceCosts.needsRepair || serviceCosts.needsRefuel) && (
                  <div className="flex flex-wrap gap-2">
                    {serviceCosts.needsRepair && (
                      <button
                        type="button"
                        disabled={servicing !== null || finishing}
                        onClick={() => void handleServiceActiveCar('repair')}
                        className="flex-1 min-w-[110px] py-2 px-2.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-400/40 text-xs font-bold text-sky-200 flex items-center justify-center gap-1 transition disabled:opacity-50"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Reparar ({serviceCosts.repairCost} GZC)</span>
                      </button>
                    )}
                    {serviceCosts.needsRefuel && (
                      <button
                        type="button"
                        disabled={servicing !== null || finishing}
                        onClick={() => void handleServiceActiveCar('refuel')}
                        className="flex-1 min-w-[110px] py-2 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-xs font-bold text-amber-200 flex items-center justify-center gap-1 transition disabled:opacity-50"
                      >
                        <Fuel className="w-3.5 h-3.5" />
                        <span>Gasolina ({serviceCosts.refuelCost} GZC)</span>
                      </button>
                    )}
                    {serviceCosts.needsRepair && serviceCosts.needsRefuel && (
                      <button
                        type="button"
                        disabled={servicing !== null || finishing}
                        onClick={() => void handleServiceActiveCar('full')}
                        className="flex-1 min-w-[130px] py-2 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white flex items-center justify-center gap-1 transition disabled:opacity-50"
                      >
                        <span>Todo 100% ({serviceCosts.fullCost} GZC)</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={handleStartRun}
                  disabled={starting || finishing || !canDriveCar || earnedToday >= dailyCap}
                  className="flex-1 min-w-[140px] py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-600 hover:from-emerald-400 hover:to-blue-500 font-extrabold text-sm text-white flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-4 h-4" />
                  {starting
                    ? 'Cargando...'
                    : !canDriveCar
                      ? 'Repara / Reposta primero'
                      : earnedToday >= dailyCap
                        ? 'Límite diario (solo MP)'
                        : 'Correr otra vez'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSendWs?.({ type: 'race:list' });
                    setPhase('lobby');
                  }}
                  className="px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-extrabold text-sm text-white flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Users className="w-4 h-4" />
                  <span>Multijugador</span>
                </button>
                <button
                  onClick={handleSafeClose}
                  className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-sm text-slate-200 transition-colors"
                >
                  Salir
                </button>
              </div>
            </div>

            {/* Global Leaderboard */}
            <div className="lg:col-span-6 rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  <h3 className="font-bold text-sm text-white">
                    Clasificación · Mejor y más lejos
                  </h3>
                </div>
                {personalBest && (
                  <span className="text-xs font-bold text-emerald-400 tabular-nums">
                    Tu puesto #{personalBest.rank}
                  </span>
                )}
              </div>

              <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                {leaderboard.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    Registrando marca...
                  </div>
                ) : (
                  leaderboard.slice(0, 15).map((row) => {
                    const modelDef = CAR_MODELS_BY_SLUG.get(row.carModelSlug);
                    const isMe = row.userId === currentUserId;
                    return (
                      <div
                        key={row.userId}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                          isMe
                            ? 'bg-emerald-950/60 border-emerald-500/50'
                            : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg font-extrabold flex items-center justify-center shrink-0 ${
                              row.rank === 1
                                ? 'bg-amber-400 text-slate-950'
                                : row.rank === 2
                                  ? 'bg-slate-300 text-slate-900'
                                  : row.rank === 3
                                    ? 'bg-amber-700 text-white'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {row.rank}
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                            style={{ backgroundColor: row.carPaintColor }}
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {row.name}
                              {isMe && <span className="text-emerald-400 ml-1">(Tú)</span>}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {modelDef?.name ?? row.carModelSlug} · Punta {row.bestTopSpeedKmh} km/h
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-extrabold text-amber-300 tabular-nums">
                            {row.bestDistanceMeters.toLocaleString('es-ES')} m
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
