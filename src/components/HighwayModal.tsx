import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AlertTriangle,
  Award,
  Car,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  Flame,
  Fuel,
  Gauge,
  MapPin,
  Play,
  RotateCcw,
  ShieldAlert,
  Trophy,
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
import { authFetch } from '../lib/firebase.ts';
import { isSoundEnabled, sfx, subscribeAudioSettings } from '../lib/audio.ts';
import { createSkyDome, createStudioRenderer } from '../game/threeShared.ts';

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
  onClose: () => void;
  onApplyState: (next: BootstrapResponse) => void;
  onNotify: (msg: string) => void;
}

type Phase = 'lobby' | 'playing' | 'result';

interface TrafficCarObj {
  group: THREE.Group;
  lane: 0 | 1 | 2;
  x: number;
  z: number;
  speedKmh: number;
  length: number;
  countedPassed: boolean;
  countedNearMiss: boolean;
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
];

function createTrafficVehicleMesh(
  kind: 'sedan' | 'van' | 'coupe' | 'taxi',
  colorHex: number,
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: kind === 'taxi' ? 0xfacc15 : kind === 'van' ? 0xf1f5f9 : colorHex,
    roughness: 0.34,
    metalness: 0.35,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.14,
    metalness: 0.55,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });

  const isVan = kind === 'van';
  const isCoupe = kind === 'coupe';
  const width = isVan ? 2.15 : 1.98;
  const bodyH = isVan ? 1.48 : isCoupe ? 0.58 : 0.68;
  const bodyLen = isVan ? 4.85 : isCoupe ? 4.05 : 4.25;

  // Lower chassis
  const lower = new THREE.Mesh(new THREE.BoxGeometry(width, bodyH, bodyLen), bodyMat);
  lower.position.y = isVan ? 0.98 : 0.58;
  lower.castShadow = true;
  g.add(lower);

  if (!isVan) {
    // Upper greenhouse cabin
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.82, isCoupe ? 0.44 : 0.52, bodyLen * 0.5),
      cabinMat,
    );
    cab.position.set(0, isCoupe ? 1.04 : 1.12, 0.14);
    g.add(cab);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.78, 0.08, bodyLen * 0.42),
      bodyMat,
    );
    roof.position.set(0, isCoupe ? 1.28 : 1.4, 0.15);
    g.add(roof);
  } else {
    // Van rear cargo stripe & dark windshield back window
    const backWin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.46, 0.08), cabinMat);
    backWin.position.set(0, 1.34, bodyLen / 2 + 0.01);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.03, 0.2, bodyLen * 0.92),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 }),
    );
    stripe.position.set(0, 0.92, 0);
    g.add(backWin, stripe);
  }

  // Rear bumper facing camera (+Z)
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.24, 0.16), bumperMat);
  rearBumper.position.set(0, 0.34, bodyLen / 2);
  g.add(rearBumper);

  // License plate
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.16),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
  );
  plate.position.set(0, 0.56, bodyLen / 2 + 0.02);
  g.add(plate);

  // Glowing red rear taillights (essential readability at 250 km/h!)
  const tailGeo = new THREE.BoxGeometry(0.46, 0.17, 0.08);
  const tailL = new THREE.Mesh(tailGeo, tailMat);
  tailL.position.set(-width * 0.34, isVan ? 0.8 : 0.68, bodyLen / 2 + 0.02);
  const tailR = tailL.clone();
  tailR.position.x = width * 0.34;
  g.add(tailL, tailR);

  // Side amber indicator pips
  const indGeo = new THREE.BoxGeometry(0.14, 0.12, 0.08);
  const indL = new THREE.Mesh(indGeo, amberMat);
  indL.position.set(-width * 0.45, isVan ? 0.8 : 0.68, bodyLen / 2 + 0.025);
  const indR = indL.clone();
  indR.position.x = width * 0.45;
  g.add(indL, indR);

  // Taxi roof light or Coupe rear spoiler
  if (kind === 'taxi') {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.22), amberMat);
    sign.position.set(0, 1.52, 0.12);
    g.add(sign);
  } else if (isCoupe) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.07, 0.24), bodyMat);
    wing.position.set(0, 0.98, bodyLen / 2 - 0.16);
    g.add(wing);
  }

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-width * 0.48, -bodyLen * 0.31],
    [width * 0.48, -bodyLen * 0.31],
    [-width * 0.48, bodyLen * 0.31],
    [width * 0.48, bodyLen * 0.31],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, 0.35, wz);
    g.add(w);
  }

  return g;
}

function makeGantryPanelTexture(kmLabel: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0B3B8C';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#2563EB';
  ctx.fillRect(20, 22, 108, 42);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 22, 108, 42);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A-375', 74, 43);

  ctx.textAlign = 'left';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('JEREZ · CÁDIZ', 146, 44);

  ctx.fillStyle = '#FACC15';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`AUTOVÍA DE ALCALÁ · ${kmLabel}`, 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const HighwayModal: React.FC<Props> = ({
  drivingCar,
  ownedCars,
  currentUserId,
  onClose,
  onApplyState,
  onNotify,
}) => {
  const activeOwnedCar = useMemo(() => {
    if (!drivingCar || !drivingCar.isOwned || !drivingCar.personalCarId) return null;
    return ownedCars.find((c) => c.id === drivingCar.personalCarId) ?? null;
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
  const runTokenRef = useRef<string | null>(null);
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

  const handleSafeClose = useCallback(() => {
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
    if (!activeOwnedCar) {
      onNotify('Solo puedes entrar a la Autovía con un coche en propiedad (no robado).');
      return;
    }
    if (activeOwnedCar.conditionPct <= 0 || activeOwnedCar.fuelPct <= 0) {
      onNotify(
        activeOwnedCar.conditionPct <= 0 && activeOwnedCar.fuelPct <= 0
          ? 'Tu coche está averiado y sin gasolina. Repáralo y reposta antes de entrar.'
          : activeOwnedCar.conditionPct <= 0
            ? 'Tu coche necesita reparación (0% estado) antes de salir a la Autovía.'
            : 'Tu coche está sin gasolina (0%). Reposta antes de salir a la Autovía.',
      );
      return;
    }
    if (starting) return;
    setStarting(true);
    try {
      const res = await authFetch('/api/highway/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ carId: activeOwnedCar.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        runToken?: string;
        earnedToday?: number;
        dailyCap?: number;
        error?: string;
      };
      if (!res.ok || !data.runToken) {
        onNotify(data.error || 'No se pudo entrar en la Autovía.');
        return;
      }
      runTokenRef.current = data.runToken;
      liveRunStatsRef.current = {
        distanceMeters: 0,
        topSpeedKmh: 0,
        dodgedCount: 0,
        nearMissCount: 0,
      };
      if (typeof data.earnedToday === 'number') setEarnedToday(data.earnedToday);
      if (typeof data.dailyCap === 'number' && data.dailyCap > 0) setDailyCap(data.dailyCap);
      laneRef.current = 1;
      setHudLane(1);
      setHudSpeedKmh(165);
      setHudDistanceM(0);
      setHudDodged(0);
      setHudNearMiss(0);
      setNearMissBanner(null);
      setFinishResult(null);
      setLastRunStats(null);
      setPhase('playing');
    } catch {
      onNotify('Error de conexión al entrar en la Autovía.');
    } finally {
      setStarting(false);
    }
  }, [activeOwnedCar, onNotify, starting]);

  const handleCrashFinish = useCallback(
    async (stats: {
      distanceMeters: number;
      topSpeedKmh: number;
      dodgedCount: number;
      nearMissCount: number;
    }) => {
      setLastRunStats(stats);
      setPhase('result');
      const token = runTokenRef.current;
      runTokenRef.current = null;
      if (!token) return;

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
            onNotifyRef.current(`¡Nuevo récord en la Autovía: ${stats.distanceMeters.toLocaleString('es-ES')} m!`);
          }
        }
      } catch {
        // ignore
      } finally {
        setFinishing(false);
      }
    },
    [],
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

  // First-Person Three.js WebGL Highway Simulation (only depends on phase!)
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

    const studio = createStudioRenderer(host);
    const { renderer, isSoftwareGl, envMap, afterDraw } = studio;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#C8DFF0');
    // Push fog far beyond traffic spawn horizon so incoming cars stay crisp & unmistakable!
    scene.fog = new THREE.Fog('#D3E5F2', 120, 295);
    scene.environment = envMap;

    const skyDome = createSkyDome(320);
    scene.add(skyDome);

    const rect = host.getBoundingClientRect();
    const width = Math.max(280, rect.width || window.innerWidth);
    const height = Math.max(240, rect.height || window.innerHeight);

    const camera = new THREE.PerspectiveCamera(70, width / height, 0.15, 340);
    camera.position.set(0, 1.18, 0);

    // Lighting
    const hemi = new THREE.HemisphereLight(0xbce0ff, 0x475569, 0.85);
    const sun = new THREE.DirectionalLight(0xfff4dd, 2.2);
    sun.position.set(32, 48, 22);
    scene.add(hemi, sun);

    // =========================================================================
    // Infinite 3-Lane Spanish Highway Track & Roadside Scenery
    // =========================================================================
    const trackGroup = new THREE.Group();
    scene.add(trackGroup);

    // Wide green countryside shoulders + asphalt roadbed (340m horizon)
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x4d6b3c, roughness: 0.95 });
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(200, 340), groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.set(0, -0.04, -150);
    trackGroup.add(groundMesh);

    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x1e222b,
      roughness: 0.82,
      metalness: 0.08,
    });
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 340), roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, 0, -150);
    roadMesh.receiveShadow = true;
    trackGroup.add(roadMesh);

    // Solid white shoulder edge lines
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (const sx of [-5.4, 5.4]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 340), whiteMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(sx, 0.015, -150);
      trackGroup.add(line);
    }

    // Armco crash guardrails left & right
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.72,
      roughness: 0.3,
    });
    const darkPostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
    for (const gx of [-6.3, 6.3]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 340), steelMat);
      rail.position.set(gx, 0.62, -150);
      trackGroup.add(rail);
    }

    // Scrolling dashed lane stripes (2 lane dividers × 22 dashes, wrapping smoothly along Z)
    const dashStep = 14;
    const dashCount = 22;
    const dashes: THREE.Mesh[] = [];
    const dashGeo = new THREE.PlaneGeometry(0.16, 5.6);
    dashGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < dashCount; i++) {
      const zPos = 8 - i * dashStep;
      for (const lx of [-1.8, 1.8]) {
        const d = new THREE.Mesh(dashGeo, whiteMat);
        d.position.set(lx, 0.018, zPos);
        trackGroup.add(d);
        dashes.push(d);
      }
    }

    // Scrolling roadside guardrail posts, streetlights & pine/cork trees
    const roadsidePosts: THREE.Mesh[] = [];
    const postGeo = new THREE.BoxGeometry(0.16, 0.78, 0.16);
    for (let i = 0; i < 24; i++) {
      const zPos = 10 - i * 9;
      for (const px of [-6.35, 6.35]) {
        const p = new THREE.Mesh(postGeo, darkPostMat);
        p.position.set(px, 0.39, zPos);
        trackGroup.add(p);
        roadsidePosts.push(p);
      }
    }

    const roadsideTrees: THREE.Group[] = [];
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f5a31, roughness: 0.85 });
    const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.4, 8);
    const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const streetLamps: THREE.Group[] = [];

    for (let i = 0; i < 16; i++) {
      const zPos = 6 - i * 14;
      const side = i % 2 === 0 ? -1 : 1;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.6, 7), trunkMat);
      trunk.position.y = 0.8;
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), leafMat);
      canopy.position.y = 2.55;
      tree.add(trunk, canopy);
      tree.position.set(side * (10.5 + (i % 3) * 3.8), 0, zPos);
      trackGroup.add(tree);
      roadsideTrees.push(tree);

      if (i % 2 === 0) {
        const lamp = new THREE.Group();
        const pole = new THREE.Mesh(lampPoleGeo, darkPostMat);
        pole.position.y = 2.7;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.12), darkPostMat);
        arm.position.set(-side * 0.7, 5.35, 0);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.22), lampHeadMat);
        bulb.position.set(-side * 1.25, 5.26, 0);
        lamp.add(pole, arm, bulb);
        lamp.position.set(side * 7.0, 0, zPos);
        trackGroup.add(lamp);
        streetLamps.push(lamp);
      }
    }

    // Overhead Spanish Highway Gantry Sign scrolling cleanly in distance
    const gantry = new THREE.Group();
    const gColL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 5.8, 10), steelMat);
    gColL.position.set(-6.75, 2.9, 0);
    const gColR = gColL.clone();
    gColR.position.x = 6.75;
    const gSpan = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.34, 0.34), steelMat);
    gSpan.position.set(0, 5.75, 0);
    const gTex = makeGantryPanelTexture('SIN LÍMITE');
    const gBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.75),
      new THREE.MeshBasicMaterial({ map: gTex }),
    );
    gBoard.position.set(0, 5.2, 0.24);
    gantry.add(gColL, gColR, gSpan, gBoard);
    gantry.position.set(0, 0, -145);
    trackGroup.add(gantry);

    // =========================================================================
    // First-Person Owned Car Cockpit & Hood (matches Paint, Tint & Neon!)
    // =========================================================================
    const cockpitGroup = new THREE.Group();
    scene.add(cockpitGroup);

    const paintColorHex = simOwnedCar?.paintColor ?? '#DC2626';
    const neonColorHex = simOwnedCar?.neonColor ?? '#38BDF8';
    const tintLevel = simOwnedCar?.tintLevel ?? 0;
    const carStyle = simModel?.style ?? 'coupe';

    const hoodMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintColorHex),
      roughness: 0.24,
      metalness: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    });
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.72,
      metalness: 0.2,
    });
    const neonDashMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(neonColorHex),
    });
    const mirrorMat = new THREE.MeshStandardMaterial({
      color: tintLevel >= 1 ? 0x090d16 : new THREE.Color(paintColorHex),
      roughness: 0.25,
      metalness: 0.45,
    });

    // Sculpted car hood extending ahead of the windshield
    const hoodWidth = carStyle === 'supercar' ? 1.88 : 1.78;
    const hoodLen = carStyle === 'supercar' ? 1.85 : carStyle === 'compact' ? 1.45 : 1.7;
    const hoodMesh = new THREE.Mesh(
      new THREE.BoxGeometry(hoodWidth, 0.18, hoodLen),
      hoodMat,
    );
    hoodMesh.position.set(0, 0.67, -1.68);
    hoodMesh.rotation.x = carStyle === 'supercar' ? 0.1 : 0.06;
    cockpitGroup.add(hoodMesh);

    // Subtle sporty hood ridge / power dome
    const hoodRidge = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.06, hoodLen * 0.78),
      hoodMat,
    );
    hoodRidge.position.set(0, 0.76, -1.62);
    hoodRidge.rotation.x = hoodMesh.rotation.x;
    cockpitGroup.add(hoodRidge);

    // Windshield A-pillars framing left & right edges slightly
    const pillarGeo = new THREE.BoxGeometry(0.09, 0.92, 0.12);
    const pillarL = new THREE.Mesh(pillarGeo, dashMat);
    pillarL.position.set(-1.02, 1.18, -0.78);
    pillarL.rotation.set(0.32, 0, -0.18);
    const pillarR = new THREE.Mesh(pillarGeo, dashMat);
    pillarR.position.set(1.02, 1.18, -0.78);
    pillarR.rotation.set(0.32, 0, 0.18);
    cockpitGroup.add(pillarL, pillarR);

    // Side mirrors (darken dynamically if player bought window/mirror tint!)
    for (const side of [-1, 1]) {
      const mHousing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.18), mirrorMat);
      mHousing.position.set(side * 1.14, 0.9, -0.92);
      const mGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, 0.11),
        new THREE.MeshBasicMaterial({ color: 0x94a3b8 }),
      );
      mGlass.position.set(side * 1.14, 0.9, -0.825);
      cockpitGroup.add(mHousing, mGlass);
    }

    // Upper windshield tinted sun-strip
    const tintOpacity = tintLevel === 2 ? 0.52 : tintLevel === 1 ? 0.34 : 0.14;
    const sunVisor = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.24),
      new THREE.MeshBasicMaterial({
        color: 0x050811,
        transparent: true,
        opacity: tintOpacity,
        depthWrite: false,
      }),
    );
    sunVisor.position.set(0, 1.54, -0.86);
    cockpitGroup.add(sunVisor);

    // Dashboard cowling + glowing neon accent trim
    const dashBody = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.34, 0.52), dashMat);
    dashBody.position.set(0, 0.65, -0.72);
    const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.025, 0.03), neonDashMat);
    dashTrim.position.set(0, 0.81, -0.52);
    cockpitGroup.add(dashBody, dashTrim);

    // Rotating steering wheel with paint-colored 12-o'clock race stripe
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(0, 0.84, -0.5);
    wheelPivot.rotation.x = 0.25;
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 10, 24), dashMat);
    const topBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.055, 0.06),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(paintColorHex) }),
    );
    topBand.position.set(0, 0.2, 0);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 14), dashMat);
    hub.rotation.x = Math.PI / 2;
    const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.025), steelMat);
    spokeL.position.set(-0.11, -0.02, 0);
    const spokeR = spokeL.clone();
    spokeR.position.x = 0.11;
    const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.025), steelMat);
    spokeB.position.set(0, -0.11, 0);
    wheelPivot.add(wheelRim, topBand, hub, spokeL, spokeR, spokeB);
    cockpitGroup.add(wheelPivot);

    // =========================================================================
    // Traffic Fleet & Gameplay State
    // =========================================================================
    const trafficGroup = new THREE.Group();
    scene.add(trafficGroup);
    const traffic: TrafficCarObj[] = [];

    const engineBonusKmh = Math.max(0, (simOwnedCar?.engineLevel ?? 1) - 1) * 9;
    const modelBaseBonusKmh = simModel ? Math.round((simModel.displayKmh - 125) * 0.18) : 0;

    let playerX = LANE_X[1];
    let distanceMeters = 0;
    let dodgedCount = 0;
    let nearMissCount = 0;
    let topSpeedKmh = 200;
    let currentSpeedKmh = 196;
    let elapsedSec = 0;
    let nextWaveDistM = 46;
    let hudSyncAccum = 0;
    holdSteerCooldownRef.current = 0;
    let prevOpenLanes: number[] = [0, 1, 2];
    let crashed = false;
    let crashTimer = 0;
    let nearMissBannerTimer = 0;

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

    const spawnTrafficWave = (curSpeedKmh: number, overrideZ?: number) => {
      // Decide 1 or 2 cars, always keeping at least one reachable escape lane!
      const speedFactor = Math.min(1, Math.max(0, (curSpeedKmh - 200) / 140));
      const twoCars = Math.random() < 0.44 + speedFactor * 0.34;
      // Pick one guaranteed open lane reachable from previous wave
      const reachable = [0, 1, 2].filter((l) =>
        prevOpenLanes.some((prevL) => Math.abs(l - prevL) <= 1),
      );
      const escapeLane = (
        reachable.length > 0
          ? reachable[Math.floor(Math.random() * reachable.length)]
          : 1
      ) as 0 | 1 | 2;
      const blockedCandidates = ([0, 1, 2] as const).filter((l) => l !== escapeLane);
      const chosen: (0 | 1 | 2)[] = twoCars
        ? [...blockedCandidates]
        : [blockedCandidates[Math.floor(Math.random() * blockedCandidates.length)]];
      prevOpenLanes = ([0, 1, 2] as const).filter((l) => !chosen.includes(l));

      const baseZ = overrideZ ?? -195;

      for (let idx = 0; idx < chosen.length; idx++) {
        const lane = chosen[idx];
        const roll = Math.random();
        const kind: 'sedan' | 'van' | 'coupe' | 'taxi' =
          roll < 0.22 ? 'van' : roll < 0.44 ? 'coupe' : roll < 0.56 ? 'taxi' : 'sedan';
        const col = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];
        const mesh = createTrafficVehicleMesh(kind, col);
        const zJitter = idx === 1 ? -(5 + Math.random() * 7) : 0;
        // Traffic cruises smoothly 72..106 km/h so player at 205..320+ km/h always rushes past fast!
        const speedKmh = 72 + Math.random() * 34;
        const length = kind === 'van' ? 4.85 : kind === 'coupe' ? 4.05 : 4.25;
        mesh.position.set(LANE_X[lane], 0, baseZ + zJitter);
        trafficGroup.add(mesh);

        traffic.push({
          group: mesh,
          lane,
          x: LANE_X[lane],
          z: baseZ + zJitter,
          speedKmh,
          length,
          countedPassed: false,
          countedNearMiss: false,
        });
      }
    };

    // Pre-seed 3 staggered waves down the highway so incoming traffic flows right past from second 1
    spawnTrafficWave(200, -58);
    spawnTrafficWave(200, -104);
    spawnTrafficWave(200, -150);

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();

    const onResize = () => {
      if (disposed) return;
      const r = host.getBoundingClientRect();
      const nw = Math.max(280, r.width || window.innerWidth);
      const nh = Math.max(240, r.height || window.innerHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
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
      const dt = Math.min(0.085, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      if (!crashed) {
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

        // Camera & cockpit positioning + speed FOV sensation
        const vib = Math.sin(elapsedSec * 36) * 0.0032 * Math.min(1.6, currentSpeedKmh / 200);
        camera.position.set(playerX, 1.18 + vib, 0);
        camera.lookAt(playerX * 0.94 + lateralVel * 0.014, 1.04, -46);
        camera.rotation.z = THREE.MathUtils.clamp(-lateralVel * 0.0042, -0.075, 0.075);

        const targetFov = THREE.MathUtils.clamp(68 + (currentSpeedKmh - 190) * 0.11, 67, 86);
        if (Math.abs(camera.fov - targetFov) > 0.15) {
          camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
          camera.updateProjectionMatrix();
        }

        cockpitGroup.position.set(playerX, vib * 0.7, 0);
        cockpitGroup.rotation.z = camera.rotation.z * 0.65;
        wheelPivot.rotation.z = THREE.MathUtils.clamp(-lateralVel * 0.045, -0.65, 0.65);

        // Scroll dashed lane dividers, posts, trees, streetlights & gantry
        const totalDashSpan = dashCount * dashStep;
        for (const d of dashes) {
          d.position.z += dzWorld;
          if (d.position.z > 16) d.position.z -= totalDashSpan;
        }
        const totalPostSpan = 24 * 9;
        for (const p of roadsidePosts) {
          p.position.z += dzWorld;
          if (p.position.z > 14) p.position.z -= totalPostSpan;
        }
        const totalTreeSpan = 16 * 14;
        for (const t of roadsideTrees) {
          t.position.z += dzWorld;
          if (t.position.z > 16) t.position.z -= totalTreeSpan;
        }
        for (const l of streetLamps) {
          l.position.z += dzWorld;
          if (l.position.z > 16) l.position.z -= totalTreeSpan;
        }
        gantry.position.z += dzWorld;
        if (gantry.position.z > 18) {
          gantry.position.z = -240;
        }

        // Spawn next traffic wave cleanly spaced by distance & reaction time
        nextWaveDistM -= dzWorld;
        if (nextWaveDistM <= 0) {
          spawnTrafficWave(currentSpeedKmh);
          const minWaveGap = Math.max(28, 42 - (currentSpeedKmh - 200) * 0.05);
          nextWaveDistM = minWaveGap + Math.random() * 14;
        }

        // Update traffic positions & check passes / near misses / crashes
        for (let i = traffic.length - 1; i >= 0; i--) {
          const tc = traffic[i];
          const relMps = Math.max(12, (currentSpeedKmh - tc.speedKmh) / 3.6);
          tc.z += relMps * dt;
          tc.group.position.z = tc.z;

          // Collision detection with player cockpit front
          const halfLen = tc.length * 0.5;
          if (
            Math.abs(tc.x - playerX) < 1.54 &&
            tc.z + halfLen > -1.35 &&
            tc.z - halfLen < 0.72
          ) {
            crashed = true;
            crashTimer = 0.45;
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
              setNearMissBanner(`¡REBUFO! ${Math.round(currentSpeedKmh)} km/h`);
              playWhoosh();
            }
          }

          if (tc.z > 16) {
            trafficGroup.remove(tc.group);
            traffic.splice(i, 1);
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
        }
      } else {
        // Dramatic short impact shake before showing crash summary + ranking
        crashTimer -= dt;
        camera.position.x = playerX + (Math.random() - 0.5) * 0.32;
        camera.position.y = 1.16 + (Math.random() - 0.5) * 0.22;
        cockpitGroup.position.x = camera.position.x;
        if (crashTimer <= 0) {
          disposed = true;
          void handleCrashFinishRef.current({
            distanceMeters: Math.round(distanceMeters),
            topSpeedKmh: Math.round(topSpeedKmh),
            dodgedCount,
            nearMissCount,
          });
          return;
        }
      }

      renderer.render(scene, camera);
      scheduleNext();
    };

    scheduleNext();

    return () => {
      disposed = true;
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
      gTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) mat?.dispose();
        }
      });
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
                Autovía de Alcalá · A-375
              </h2>
              <p className="text-xs text-slate-400 truncate">
                3 carriles en 1ª persona · +200 km/h · Solo coche propio
              </p>
            </div>
          </div>
          <button
            onClick={handleSafeClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors shrink-0"
            aria-label="Salir de la Autovía"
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
                        Acceso denegado a la Autovía
                      </h3>
                      <p className="text-sm text-red-100/90 mt-1 leading-relaxed">
                        {drivingCar && !drivingCar.isOwned
                          ? `Estás conduciendo un coche robado (${drivingCar.name}). En la Autovía de Alcalá solo se permite entrar con un coche comprado en propiedad.`
                          : 'No puedes entrar a la Autovía a pie ni con coches robados de la calle.'}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/90 border border-slate-700/80 p-3.5 text-xs text-slate-300 space-y-1.5">
                    <div className="font-bold text-amber-300">¿Cómo entrar correctamente?</div>
                    <p>1. Compra un coche propio en el Concesionario de Alcalá (al sur de la Feria).</p>
                    <p>2. Abre tu Mochila (Inventario) y pulsa &quot;Generar coche&quot;.</p>
                    <p>3. Sube al volante de tu coche propio y vuelve al acceso de la Autovía.</p>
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
                      Has alcanzado el límite diario de {dailyCap.toLocaleString('es-ES')} GZC con este coche. Puedes seguir batiendo tu récord de distancia o usar un coche de gama superior para ampliar el tope diario.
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
                            ? 'El coche está averiado y sin combustible. Repara y reposta abajo para volver a la Autovía.'
                            : carConditionPct <= 0
                              ? 'Motor y chasis agotados (0%). Repara el coche para poder salir a la Autovía.'
                              : 'Depósito vacío (0%). Echa gasolina para poder salir a la Autovía.'}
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
                    disabled={starting || !canDriveCar}
                    className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-600 hover:from-emerald-400 hover:to-blue-500 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    {starting
                      ? 'Entrando al carril...'
                      : !canDriveCar
                        ? 'Repara y echa gasolina para conducir'
                        : '¡Pisar a fondo en la Autovía!'}
                  </button>
                </div>
              )}
            </div>

            {/* Right column: Best Distance Ranking */}
            <div className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  <h3 className="font-bold text-sm text-white">Ranking Autovía (Más lejos)</h3>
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

          {/* Top Compact Digital Cockpit HUD */}
          <div className="absolute top-3 left-3 right-3 z-10 flex items-start justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                onClick={handleSafeClose}
                className="w-10 h-10 rounded-xl bg-slate-950/90 border border-slate-700 text-white flex items-center justify-center shadow-lg"
                aria-label="Salir"
              >
                <X className="w-5 h-5" />
              </button>
              <button
                onClick={() => setMuted((m) => !m)}
                className="w-10 h-10 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-200 flex items-center justify-center shadow-lg"
                aria-label={muted ? 'Activar sonido' : 'Silenciar'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>

            {/* Central Digital Speedometer & Distance Readout */}
            <div className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-slate-950/90 border border-slate-700 shadow-xl">
              <div className="text-center pr-3 border-r border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Distancia
                </div>
                <div className="text-base sm:text-lg font-extrabold text-white tabular-nums">
                  {hudDistanceM.toLocaleString('es-ES')} m
                </div>
              </div>
              <div className="text-center pr-3 border-r border-slate-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Velocidad
                </div>
                <div
                  className={`text-lg sm:text-2xl font-black tabular-nums leading-none ${
                    hudSpeedKmh >= 260
                      ? 'text-rose-400'
                      : speedAbove200
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                  }`}
                >
                  {hudSpeedKmh} <span className="text-xs font-bold">km/h</span>
                </div>
              </div>
              <div className="text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Esquivados
                </div>
                <div className="text-base sm:text-lg font-extrabold text-sky-300 tabular-nums">
                  {hudDodged}
                </div>
              </div>
            </div>

            {/* Compact Condition, Fuel & Lane indicator */}
            <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-[11px] font-bold tabular-nums">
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

          {/* Near-Miss Rebufo Callout */}
          {nearMissBanner && (
            <div className="absolute top-20 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
              <div className="px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black text-sm shadow-lg flex items-center gap-1.5">
                <Flame className="w-4 h-4" />
                {nearMissBanner}
              </div>
            </div>
          )}

          {/* Bottom Touch & Ergonomic Controls */}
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
                  </div>
                  <div className="text-xl font-extrabold text-emerald-400 tabular-nums mt-0.5">
                    {finishing
                      ? 'Calculando...'
                      : `+${(finishResult?.rewardGzc ?? 0).toLocaleString('es-ES')} GZC`}
                  </div>
                </div>
              </div>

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

              <div className="flex gap-2.5 pt-1">
                <button
                  onClick={handleStartRun}
                  disabled={starting || finishing || !canDriveCar}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-600 hover:from-emerald-400 hover:to-blue-500 font-extrabold text-sm text-white flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-4 h-4" />
                  {starting
                    ? 'Cargando...'
                    : !canDriveCar
                      ? 'Repara / Reposta primero'
                      : 'Correr otra vez'}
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
