import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Coins,
  Crosshair,
  Hand,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import {
  HUNTING_AMMO_UNIT_PRICE,
  HUNTING_SHOTGUNS,
  HUNTING_SHOTGUNS_BY_SLUG,
  HUNT_DAILY_SELL_CAP,
  HUNT_MAX_SHOTS,
  HUNT_SPECIES_BY_SLUG,
  createDefaultHuntingGearState,
  getHuntTargetParams,
} from '../shared/constants.ts';
import type {
  BootstrapResponse,
  HuntSpeciesDef,
  PlayerHuntingGearState,
} from '../shared/types.ts';
import { authFetch, isDemoSessionActive } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { GAME_ASSETS, getHuntPhotoUrl } from '../lib/assets.ts';
import { AnimalIllustration } from './AnimalIllustration.tsx';
import { createStudioRenderer } from '../game/threeShared.ts';
import { createHuntingMaterials, type HuntingMaterialLibrary } from '../game/huntingPBR3D.ts';
import {
  createHuntingForestWorld,
  huntingGroundHeightAt,
  type HuntingAtmosphereMode,
  type HuntingForestRig,
} from '../game/huntingForest3D.ts';
import { createHuntingShotgunRig, type ShotgunRig } from '../game/huntingShotgun3D.ts';
import { createHuntAnimal3D, type HuntAnimalRig } from '../game/huntingAnimals3D.ts';
import { createHorrorGirl3D, type HorrorGirlRig } from '../game/huntingHorrorGirl3D.ts';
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

type HuntPhase = 'idle' | 'spotting' | 'aiming' | 'caught' | 'escaped';

const HUNT_SWIPE_HINT_COUNT_KEY = 'alcala_hunt_swipe_hint_count';

function readHuntSwipeCount(): number {
  try {
    const raw = window.localStorage.getItem(HUNT_SWIPE_HINT_COUNT_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

function shouldShowHuntSwipeHint(count: number): boolean {
  return count === 0 || count % 10 === 0;
}

function bumpHuntSwipeCount(): void {
  try {
    const next = readHuntSwipeCount() + 1;
    window.localStorage.setItem(HUNT_SWIPE_HINT_COUNT_KEY, String(next));
  } catch {
    // ignore storage errors
  }
}

interface RolledHuntResponse {
  token: string;
  species: HuntSpeciesDef;
  weightGrams: number;
  valueGzc: number;
  loadedAmmo?: number;
  usedShotgunSlug?: string;
  brokeShotgunName?: string | null;
  huntingGear?: PlayerHuntingGearState;
  practice?: boolean;
  remaining?: number;
  soldToday?: number;
}

interface BurstParticle {
  mesh: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ShotTracer {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface TouchTrack {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
  firedOnDown: boolean;
}

interface HuntingModalProps {
  open: boolean;
  nearCabin: boolean;
  huntingGear?: PlayerHuntingGearState;
  onClose: () => void;
  onHuntSuccess: (
    nextState: BootstrapResponse,
    caught: { species: HuntSpeciesDef; weightGrams: number; valueGzc: number },
  ) => void;
  onHuntGearSync?: (gear: PlayerHuntingGearState) => void;
  onOpenHuntShop?: () => void;
  shopOpen?: boolean;
  onNotify: (msg: string) => void;
}

function getShotgunTier(slug: string): 1 | 2 | 3 | 4 {
  if (slug === 'escopeta-maestra') return 4;
  if (slug === 'escopeta-semi') return 3;
  if (slug === 'escopeta-doble') return 2;
  return 1;
}

function getRarityColor(rarity: HuntSpeciesDef['rarity']): string {
  switch (rarity) {
    case 'comun':
      return '#BEF264';
    case 'normal':
      return '#7DD3FC';
    case 'epico':
      return '#C4B5FD';
    case 'legendario':
      return '#FCD34D';
    case 'mitico':
      return '#F0ABFC';
  }
}

export function HuntingModal({
  open,
  nearCabin,
  huntingGear,
  onClose,
  onHuntSuccess,
  onHuntGearSync,
  onOpenHuntShop,
  shopOpen = false,
  onNotify,
}: HuntingModalProps) {
  const huntGear = huntingGear ?? createDefaultHuntingGearState();
  const equippedShotgunDef =
    HUNTING_SHOTGUNS_BY_SLUG.get(huntGear.equippedShotgunSlug) ?? HUNTING_SHOTGUNS[0];
  const equippedShotgunState = huntGear.shotguns?.find(
    (s) => s.slug === equippedShotgunDef.slug,
  );
  const equippedShotgunUsesLabel =
    equippedShotgunDef.maxDurability === 0
      ? '∞ usos'
      : `${equippedShotgunState?.usesLeft ?? 0} usos`;

  const [phase, setPhase] = useState<HuntPhase>('idle');
  const [rolled, setRolled] = useState<RolledHuntResponse | null>(null);
  const [missReason, setMissReason] = useState<string>('El animal se adentró en el pinar y huyó.');
  const [submitting, setSubmitting] = useState(false);
  const [huntRemaining, setHuntRemaining] = useState<number>(HUNT_DAILY_SELL_CAP);
  const [huntInventoryValue, setHuntInventoryValue] = useState<number>(0);
  const [huntCapReady, setHuntCapReady] = useState(false);
  const [huntStatusLoaded, setHuntStatusLoaded] = useState(false);
  const [loadedAmmoUi, setLoadedAmmoUi] = useState(HUNT_MAX_SHOTS);
  const [shotsLeftUi, setShotsLeftUi] = useState(HUNT_MAX_SHOTS);
  const [lastShotLabel, setLastShotLabel] = useState<string | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [horrorStageUi, setHorrorStageUi] = useState<'none' | 'panic_drop' | 'reloading' | 'ready'>('none');
  const [horrorReloadPctUi, setHorrorReloadPctUi] = useState(0);
  const [horrorFlashUi, setHorrorFlashUi] = useState(false);
  const [horrorHitsUi, setHorrorHitsUi] = useState<{ done: number; needed: number }>({ done: 0, needed: 2 });
  const [showSwipeHint, setShowSwipeHint] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(14);
  const [loadingStage, setLoadingStage] = useState('Entrando al puesto de caza…');

  const isCapDone = huntRemaining <= 0;
  const isPracticeMode = isCapDone || huntCapReady;

  // Isolated Three.js container (zero React children inside!)
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Refs synced into the 3D render loop (zero React re-renders per frame)
  const phaseRef = useRef<HuntPhase>('idle');
  phaseRef.current = phase;
  const activeTokenRef = useRef<string | null>(null);
  const rolledRef = useRef<RolledHuntResponse | null>(null);
  const loadedAmmoRef = useRef(HUNT_MAX_SHOTS);
  const shotsLeftRef = useRef(HUNT_MAX_SHOTS);
  const shotsFiredRef = useRef(0);
  const resolvingRef = useRef(false);
  const spotTimerRef = useRef<number | null>(null);
  const onHuntGearSyncRef = useRef(onHuntGearSync);
  onHuntGearSyncRef.current = onHuntGearSync;
  const shotgunCapacityRef = useRef(equippedShotgunDef.capacity);
  shotgunCapacityRef.current = equippedShotgunDef.capacity;
  const shotgunTierRef = useRef<1 | 2 | 3 | 4>(getShotgunTier(equippedShotgunDef.slug));
  shotgunTierRef.current = getShotgunTier(equippedShotgunDef.slug);

  // Live 3D engine handles
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const matsRef = useRef<HuntingMaterialLibrary | null>(null);
  const forestRef = useRef<HuntingForestRig | null>(null);
  const shotgunRef = useRef<ShotgunRig | null>(null);
  const animalRef = useRef<HuntAnimalRig | null>(null);
  const effectsGroupRef = useRef<THREE.Group | null>(null);
  const burstsRef = useRef<BurstParticle[]>([]);
  const tracersRef = useRef<ShotTracer[]>([]);
  const fovKickRef = useRef(0);

  // Camera look / multi-touch state
  const targetYawRef = useRef(0);
  const targetPitchRef = useRef(0.02);
  const curYawRef = useRef(0);
  const curPitchRef = useRef(0.02);
  const swayXRef = useRef(0);
  const swayYRef = useRef(0);
  const touchesRef = useRef<Map<number, TouchTrack>>(new Map());
  const cameraPointerIdRef = useRef<number | null>(null);

  // Live 3D animal kinematics inside the sunlit forest clearing
  const animalPosRef = useRef(new THREE.Vector3(0, 0, -24));
  const animalVelRef = useRef(new THREE.Vector3(4, 0, 0));
  const dirTimerRef = useRef(1.2);
  const spookTimerRef = useRef(0);
  const animalAltitudeRef = useRef(4.8);
  const animalHitDropRef = useRef(0);
  const animalSpeedRef = useRef(7.5);
  const animalBaseSpeedRef = useRef(7.5);
  const animalParamsRef = useRef<{
    changeMinSec: number;
    changeMaxSec: number;
    spookBoost: number;
  }>({ changeMinSec: 0.7, changeMaxSec: 1.5, spookBoost: 1.4 });
  const atmosphereModeRef = useRef<HuntingAtmosphereMode>('day');
  const horrorGirlRef = useRef<HorrorGirlRig | null>(null);
  const horrorStageRef = useRef<'none' | 'panic_drop' | 'reloading' | 'ready' | 'lunge'>('none');
  const horrorStartZRef = useRef(-44);
  const horrorReloadZRef = useRef(-24);
  const horrorSpeedRef = useRef(5.6);
  const horrorReloadTotalRef = useRef(1.4);
  const horrorReloadElapsedRef = useRef(0);
  const horrorHeartbeatTimerRef = useRef(0);
  const horrorLungeRef = useRef(0);
  const horrorLastPctRef = useRef(-1);
  const horrorHitsDoneRef = useRef(0);
  const horrorHitsNeededRef = useRef(2);
  const horrorPhaseFlashRef = useRef(0);
  const horrorTeleportTimerRef = useRef(0);
  const horrorTeleportTargetRef = useRef({ x: 0, z: -26 });
  const horrorPrevHitPositionsRef = useRef<Array<{ x: number; z: number }>>([]);
  const horrorSpeedMultAfterHitRef = useRef(1.0);

  const clearTimers = useCallback(() => {
    if (spotTimerRef.current !== null) {
      window.clearTimeout(spotTimerRef.current);
      spotTimerRef.current = null;
    }
  }, []);

  const disposeActiveAnimal = useCallback(() => {
    if (animalRef.current) {
      animalRef.current.group.parent?.remove(animalRef.current.group);
      animalRef.current.dispose();
      animalRef.current = null;
    }
    if (horrorGirlRef.current) {
      horrorGirlRef.current.group.parent?.remove(horrorGirlRef.current.group);
      horrorGirlRef.current.dispose();
      horrorGirlRef.current = null;
    }
    horrorStageRef.current = 'none';
    horrorLungeRef.current = 0;
    horrorHitsDoneRef.current = 0;
    horrorHitsNeededRef.current = 2;
    horrorPhaseFlashRef.current = 0;
    horrorTeleportTimerRef.current = 0;
    horrorPrevHitPositionsRef.current = [];
    horrorSpeedMultAfterHitRef.current = 1.0;
    shotgunRef.current?.setHorrorTremor(0);
    setHorrorStageUi('none');
    setHorrorReloadPctUi(0);
    setHorrorFlashUi(false);
    setHorrorHitsUi({ done: 0, needed: 2 });
  }, []);

  const spawnImpactBurst = useCallback((worldPos: THREE.Vector3, isHit: boolean) => {
    const parent = effectsGroupRef.current;
    const mats = matsRef.current;
    if (!parent || !mats) return;
    const count = isHit ? 14 : 7;
    for (let i = 0; i < count; i++) {
      const sMat = new THREE.SpriteMaterial({
        map: isHit ? mats.dustTex : mats.smokeTex,
        color: isHit ? (i % 2 === 0 ? 0xfcd34d : 0xf97316) : 0xc7b9a1,
        transparent: true,
        opacity: isHit ? 0.92 : 0.65,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(sMat);
      sp.position.copy(worldPos);
      const scale = isHit ? 0.34 + Math.random() * 0.38 : 0.25 + Math.random() * 0.32;
      sp.scale.setScalar(scale);
      parent.add(sp);
      const speed = isHit ? 3.5 + Math.random() * 5.2 : 1.5 + Math.random() * 2.8;
      const theta = Math.random() * Math.PI * 2;
      const up = isHit ? 1.5 + Math.random() * 4.2 : 1.8 + Math.random() * 2.6;
      burstsRef.current.push({
        mesh: sp,
        vel: new THREE.Vector3(Math.cos(theta) * speed, up, Math.sin(theta) * speed),
        life: 0,
        maxLife: isHit ? 0.55 + Math.random() * 0.3 : 0.45 + Math.random() * 0.28,
      });
    }
  }, []);

  const spawnGhostBurst = useCallback((worldPos: THREE.Vector3) => {
    const parent = effectsGroupRef.current;
    const mats = matsRef.current;
    if (!parent || !mats) return;
    const count = 20;
    for (let i = 0; i < count; i++) {
      const sMat = new THREE.SpriteMaterial({
        map: i % 3 === 0 ? mats.dustTex : mats.smokeTex,
        color: i % 3 === 0 ? 0xe0f2fe : i % 2 === 0 ? 0x99f6e4 : 0xffffff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(sMat);
      sp.position.set(
        worldPos.x + (Math.random() - 0.5) * 0.7,
        worldPos.y + (Math.random() - 0.5) * 1.1,
        worldPos.z + (Math.random() - 0.5) * 0.5,
      );
      sp.scale.setScalar(0.55 + Math.random() * 0.85);
      parent.add(sp);
      const speed = 2.4 + Math.random() * 5.8;
      const theta = Math.random() * Math.PI * 2;
      burstsRef.current.push({
        mesh: sp,
        vel: new THREE.Vector3(Math.cos(theta) * speed, 1.8 + Math.random() * 4.5, Math.sin(theta) * speed),
        life: 0,
        maxLife: 0.42 + Math.random() * 0.36,
      });
    }
  }, []);

  const pickNew3DVelocity = useCallback((speed: number, isAerial: boolean) => {
    const angle = (Math.random() - 0.5) * Math.PI * 2;
    let vx = Math.cos(angle) * speed;
    let vz = Math.sin(angle) * speed * 0.52;
    // Prefer dashing across the horizontal clearing silhouette so players track exciting broadsides!
    if (Math.abs(vx) < speed * 0.45) {
      vx = (Math.random() > 0.5 ? 1 : -1) * speed * (0.72 + Math.random() * 0.28);
    }
    animalVelRef.current.set(vx, isAerial ? (Math.random() - 0.5) * speed * 0.22 : 0, vz);
    animalSpeedRef.current = speed;
  }, []);

  const spawnShotTracer = useCallback(
    (fromPos: THREE.Vector3, toPos: THREE.Vector3, isHit: boolean) => {
      const parent = effectsGroupRef.current;
      if (!parent) return;
      const dist = Math.max(0.6, fromPos.distanceTo(toPos));
      const geo = new THREE.CylinderGeometry(0.014, 0.036, dist, 6, 1, true);
      geo.translate(0, dist * 0.5, 0);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: isHit ? 0xfef08a : 0xfde68a,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(fromPos);
      mesh.lookAt(toPos);
      parent.add(mesh);
      tracersRef.current.push({ mesh, mat, life: 0, maxLife: 0.16 });
    },
    [],
  );

  // Update shotgun tier live if player switches shotguns in La Coracha
  useEffect(() => {
    shotgunRef.current?.setTier(getShotgunTier(equippedShotgunDef.slug));
  }, [equippedShotgunDef.slug]);

  // Fetch daily hunting sell status & reset when closed
  useEffect(() => {
    let cancelled = false;
    if (open) {
      setShowSwipeHint(shouldShowHuntSwipeHint(readHuntSwipeCount()));
      setHuntStatusLoaded(false);
      void authFetch('/api/hunting/sell-status')
        .then(async (res) => {
          if (!res.ok || cancelled) return;
          const data = (await res.json()) as {
            earnedToday?: number;
            dailyCap?: number;
            remaining?: number;
            inventoryValue?: number;
            capReadyToSell?: boolean;
          };
          if (cancelled) return;
          const dailyCap = Number(data.dailyCap ?? HUNT_DAILY_SELL_CAP);
          const earnedToday = Math.max(0, Number(data.earnedToday ?? 0));
          const rem = Math.max(0, Number(data.remaining ?? dailyCap - earnedToday));
          const invVal = Math.max(0, Number(data.inventoryValue ?? 0));
          setHuntRemaining(rem);
          setHuntInventoryValue(invVal);
          setHuntCapReady(Boolean(data.capReadyToSell) || (rem > 0 && invVal >= rem));
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setHuntStatusLoaded(true);
        });
    } else {
      const token = activeTokenRef.current;
      const fired = shotsFiredRef.current;
      activeTokenRef.current = null;
      if (token) {
        void postJson<{ ok: boolean; huntingGear?: PlayerHuntingGearState }>('/api/hunting/miss', {
          token,
          shotsFired: fired,
        })
          .then((res) => {
            if (res.huntingGear) onHuntGearSyncRef.current?.(res.huntingGear);
          })
          .catch(() => {});
      }
      clearTimers();
      disposeActiveAnimal();
      setPhase('idle');
      setRolled(null);
      rolledRef.current = null;
      resolvingRef.current = false;
      setLastShotLabel(null);
      setLoadedAmmoUi(shotgunCapacityRef.current);
      setShotsLeftUi(shotgunCapacityRef.current);
      shotsFiredRef.current = 0;
      atmosphereModeRef.current = 'day';
      touchesRef.current.clear();
      cameraPointerIdRef.current = null;
    }
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [open, clearTimers, disposeActiveAnimal]);

  // Refresh daily hunting sell cap right after closing the in-blind La Coracha shop overlay
  const prevShopOpenRef = useRef(shopOpen);
  useEffect(() => {
    const wasOpen = prevShopOpenRef.current;
    prevShopOpenRef.current = shopOpen;
    if (!open || !wasOpen || shopOpen) return;
    let cancelled = false;
    void authFetch('/api/hunting/sell-status')
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          earnedToday?: number;
          dailyCap?: number;
          remaining?: number;
          inventoryValue?: number;
          capReadyToSell?: boolean;
        };
        if (cancelled) return;
        const dailyCap = Number(data.dailyCap ?? HUNT_DAILY_SELL_CAP);
        const earnedToday = Math.max(0, Number(data.earnedToday ?? 0));
        const rem = Math.max(0, Number(data.remaining ?? dailyCap - earnedToday));
        const invVal = Math.max(0, Number(data.inventoryValue ?? 0));
        setHuntRemaining(rem);
        setHuntInventoryValue(invVal);
        setHuntCapReady(Boolean(data.capReadyToSell) || (rem > 0 && invVal >= rem));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, shopOpen]);

  // Mount full-screen Three.js 3D AAA Hunting Blind World once when open && nearCabin
  useEffect(() => {
    if (!open || !nearCabin) {
      setSceneReady(false);
      return;
    }
    const container = mountRef.current;
    if (!container) return;

    setSceneReady(false);
    setWebglError(false);
    setLoadingProgress(48);
    setLoadingStage('Entrando al pinar…');

    let disposed = false;
    let bootRafId = 0;
    let sceneCleanup: (() => void) | null = null;

    const initScene = () => {
      if (disposed) return;
      let bundle: ReturnType<typeof createStudioRenderer> | null = null;
      try {
        bundle = createStudioRenderer(container);
      } catch {
        setWebglError(true);
        setSceneReady(true);
        return;
      }
      setWebglError(false);

    const { renderer, isSoftwareGl, envMap, maxAnisotropy, afterDraw } = bundle;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    scene.environment = envMap;
    const dayFogColor = new THREE.Color(0xc2d5cb);
    const fog = new THREE.FogExp2(dayFogColor.getHex(), 0.0092);
    scene.fog = fog;
    sceneRef.current = scene;

    const getViewTuning = (aspect: number) => {
      // On narrow portrait phones, Three.js vertical FOV shrinks horizontal vision drastically.
      // Pull the camera slightly further back inside the blind and widen vertical FOV smoothly
      // so players clearly see where animals run without fisheye distortion.
      const portraitT = THREE.MathUtils.clamp((1.05 - aspect) / 0.58, 0, 1);
      return {
        baseFov: THREE.MathUtils.lerp(56, 84, portraitT),
        camY: THREE.MathUtils.lerp(4.18, 4.24, portraitT),
        camZ: THREE.MathUtils.lerp(-0.78, -0.34, portraitT),
      };
    };

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    let viewTuning = getViewTuning(width / height);
    const camera = new THREE.PerspectiveCamera(viewTuning.baseFov, width / height, 0.08, 360);
    // Seated comfortably inside the elevated wooden blind (*Puesto de Caza*)
    camera.position.set(0, viewTuning.camY, viewTuning.camZ);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    cameraRef.current = camera;

    const mats = createHuntingMaterials(maxAnisotropy);
    matsRef.current = mats;

    const forest = createHuntingForestWorld(mats, isSoftwareGl);
    scene.add(forest.group);
    forestRef.current = forest;

    const effectsGroup = new THREE.Group();
    scene.add(effectsGroup);
    effectsGroupRef.current = effectsGroup;

    const shotgun = createHuntingShotgunRig(mats, maxAnisotropy);
    shotgun.setTier(shotgunTierRef.current);
    camera.add(shotgun.root);
    shotgunRef.current = shotgun;

    // Initial crisp shadow bake for trees, blind sill, and boulders
    renderer.shadowMap.needsUpdate = true;

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const aspect = w / h;
      viewTuning = getViewTuning(aspect);
      camera.aspect = aspect;
      camera.position.y = viewTuning.camY;
      camera.position.z = viewTuning.camZ;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let rafId = 0;
    let softTimerId = 0;
    let prevTs = performance.now();
    let elapsed = 0;
    let frameCount = 0;
    const _fwd = new THREE.Vector3();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - prevTs) / 1000));
      prevTs = now;
      elapsed += dt;
      frameCount++;

      // Smooth damped camera look from hunting blind + nervous horror tremor during Blood Moon
      curYawRef.current = THREE.MathUtils.damp(curYawRef.current, targetYawRef.current, 10, dt);
      curPitchRef.current = THREE.MathUtils.damp(curPitchRef.current, targetPitchRef.current, 10, dt);
      const breathPitch = Math.sin(elapsed * 1.15) * 0.0038;
      const girlActive = horrorGirlRef.current && horrorStageRef.current !== 'none';
      const fearCam = girlActive
        ? THREE.MathUtils.clamp((horrorGirlRef.current!.group.position.z - horrorStartZRef.current) / Math.max(1, -6.0 - horrorStartZRef.current), 0.25, 1.0)
        : 0;
      const shakeYaw = girlActive ? Math.sin(elapsed * 29) * 0.011 * fearCam + Math.cos(elapsed * 43) * 0.006 * fearCam : 0;
      const shakePitch = girlActive ? Math.cos(elapsed * 33) * 0.01 * fearCam : 0;
      camera.rotation.y = curYawRef.current + shakeYaw;
      camera.rotation.x = curPitchRef.current + breathPitch + shakePitch;

      // Crisp gunshot recoil FOV punch (preserves wider portrait view on mobile)
      fovKickRef.current = THREE.MathUtils.damp(fovKickRef.current, 0, 14, dt);
      const targetFov = viewTuning.baseFov + fovKickRef.current;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 13, dt);
        camera.updateProjectionMatrix();
      }

      // Update sky, volumetric god rays, multi-event atmospheres, fog, drifting mist, embers & raptors
      forest.updateAtmosphere(elapsed, dt, atmosphereModeRef.current, fog);

      // Update 1st-person PBR shotgun (sway, recoil, muzzle flash, pump, reload, shell physics)
      shotgun.update(
        dt,
        elapsed,
        swayXRef.current,
        swayYRef.current,
        camera,
        effectsGroup,
        forest.blindLedgeY,
      );
      swayXRef.current = THREE.MathUtils.damp(swayXRef.current, 0, 8, dt);
      swayYRef.current = THREE.MathUtils.damp(swayYRef.current, 0, 8, dt);

      // Update live 3D prey animal kinematics inside the sunlit pine clearing!
      const animal = animalRef.current;
      if (animal) {
        const isAiming = phaseRef.current === 'aiming' && !resolvingRef.current;
        if (isAiming) {
          const spooked = spookTimerRef.current > 0;
          if (spookTimerRef.current > 0) {
            spookTimerRef.current = Math.max(0, spookTimerRef.current - dt);
          }

          dirTimerRef.current -= dt;
          if (dirTimerRef.current <= 0) {
            const p = animalParamsRef.current;
            const speedNow = animalBaseSpeedRef.current * (spooked ? p.spookBoost : 1);
            pickNew3DVelocity(speedNow * (0.9 + Math.random() * 0.24), animal.isAerial);
            dirTimerRef.current =
              (p.changeMinSec + Math.random() * (p.changeMaxSec - p.changeMinSec)) *
              (spooked ? 0.65 : 1);
          }

          const mult = spooked ? 1.18 : 1.0;
          animalPosRef.current.addScaledVector(animalVelRef.current, dt * mult);

          // Bounce cleanly inside the wide sunlit valley clearing right in front of the blind!
          const maxX = 16.5;
          const minZ = -35.5;
          const maxZ = -13.5;
          if (animalPosRef.current.x <= -maxX) {
            animalPosRef.current.x = -maxX;
            animalVelRef.current.x = Math.abs(animalVelRef.current.x);
          } else if (animalPosRef.current.x >= maxX) {
            animalPosRef.current.x = maxX;
            animalVelRef.current.x = -Math.abs(animalVelRef.current.x);
          }
          if (animalPosRef.current.z <= minZ) {
            animalPosRef.current.z = minZ;
            animalVelRef.current.z = Math.abs(animalVelRef.current.z);
          } else if (animalPosRef.current.z >= maxZ) {
            animalPosRef.current.z = maxZ;
            animalVelRef.current.z = -Math.abs(animalVelRef.current.z);
          }

          const groundY = huntingGroundHeightAt(animalPosRef.current.x, animalPosRef.current.z);
          if (animal.isAerial) {
            animalAltitudeRef.current = THREE.MathUtils.clamp(
              animalAltitudeRef.current + animalVelRef.current.y * dt,
              3.4,
              7.8,
            );
            animalPosRef.current.y =
              groundY + animalAltitudeRef.current + Math.sin(elapsed * 2.4) * 0.35;
          } else {
            animalPosRef.current.y = groundY;
          }

          animal.group.position.copy(animalPosRef.current);
          // Models face +Z locally -> orient cleanly along horizontal travel vector!
          _fwd.set(animalVelRef.current.x, 0, animalVelRef.current.z);
          if (_fwd.lengthSq() > 0.01) {
            const targetYaw = Math.atan2(_fwd.x, _fwd.z);
            let diff = targetYaw - animal.group.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            animal.group.rotation.y += diff * Math.min(1, dt * 10);
          }
          animal.updateAnim(
            elapsed,
            animalSpeedRef.current / Math.max(1, animalBaseSpeedRef.current),
            spooked,
          );
        } else if (phaseRef.current === 'caught' || resolvingRef.current) {
          // Dramatic brief tumble / drop when struck by shot!
          animalHitDropRef.current = Math.min(1, animalHitDropRef.current + dt * 4.5);
          animal.group.rotation.z = animalHitDropRef.current * 0.95;
          if (animal.isAerial) {
            const gy = huntingGroundHeightAt(animal.group.position.x, animal.group.position.z);
            animal.group.position.y = Math.max(gy + 0.3, animal.group.position.y - dt * 9);
          }
        } else {
          // Gentle alive idle motion during spotting peek
          animal.updateAnim(elapsed, 0.75, false);
        }

        // Refresh crisp dynamic shadow map while animal runs across clearing on GPU
        if (!isSoftwareGl && frameCount % 2 === 0 && isAiming) {
          renderer.shadowMap.needsUpdate = true;
        }
      }

      // Update flagship Blood Moon horror girl encounter ("La Niña de la Luna de Sangre")
      const girl = horrorGirlRef.current;
      if (girl && horrorStageRef.current !== 'none') {
        const stopZ = -6.0;
        const fear = THREE.MathUtils.clamp(
          (girl.group.position.z - horrorStartZRef.current) /
            Math.max(1, stopZ - horrorStartZRef.current),
          0.18,
          1.0,
        );
        shotgun.setHorrorTremor(fear * (horrorSpeedMultAfterHitRef.current > 1 ? 1.25 : 1.0));

        // Decay spectral ghost phase flash
        if (horrorPhaseFlashRef.current > 0) {
          horrorPhaseFlashRef.current = Math.max(0, horrorPhaseFlashRef.current - dt * 2.8);
        }

        // Handle ultra-fast phantom teleport vanish -> blink -> reappear!
        if (horrorTeleportTimerRef.current > 0) {
          horrorTeleportTimerRef.current = Math.max(0, horrorTeleportTimerRef.current - dt);
          girl.setGhostPhase(0.08, 1.0);
          if (horrorTeleportTimerRef.current === 0) {
            const dest = horrorTeleportTargetRef.current;
            const oldPos = girl.group.position.clone();
            oldPos.y += 1.05;
            spawnGhostBurst(oldPos);

            const gyNew = huntingGroundHeightAt(dest.x, dest.z);
            girl.group.position.set(dest.x, gyNew, dest.z);
            girl.group.rotation.y = Math.atan2(-dest.x, 0 - dest.z);
            const newPos = girl.group.position.clone();
            newPos.y += 1.05;
            spawnGhostBurst(newPos);

            horrorSpeedMultAfterHitRef.current = 1.38;
            horrorPhaseFlashRef.current = 1.0;
            girl.setGhostPhase(0.95, 1.0);
            sfx.ghostTeleport();
          }
        } else {
          girl.setGhostPhase(1.0 - horrorPhaseFlashRef.current * 0.4, horrorPhaseFlashRef.current);
        }

        // Accelerating dread heartbeat pulse as she gets closer
        if (!resolvingRef.current && horrorStageRef.current !== 'lunge') {
          horrorHeartbeatTimerRef.current -= dt;
          if (horrorHeartbeatTimerRef.current <= 0) {
            sfx.heartbeatPulse(fear);
            horrorHeartbeatTimerRef.current = THREE.MathUtils.lerp(0.98, 0.36, fear);
          }
        }

        if (!resolvingRef.current && phaseRef.current === 'aiming' && horrorTeleportTimerRef.current === 0) {
          const speedMult = (horrorStageRef.current === 'ready' ? 1.18 : 1.0) * horrorSpeedMultAfterHitRef.current;
          girl.group.position.z += horrorSpeedRef.current * speedMult * dt;
          // After first hit she aggressively glides inward toward the player from her new flank!
          if (horrorSpeedMultAfterHitRef.current > 1.0) {
            girl.group.position.x = THREE.MathUtils.damp(girl.group.position.x, Math.sin(elapsed * 2.2) * 1.1, 1.6, dt);
          } else {
            girl.group.position.x = Math.sin(elapsed * 1.1) * 0.48;
          }
          const gy = huntingGroundHeightAt(girl.group.position.x, girl.group.position.z);
          girl.group.position.y = gy;
          girl.group.rotation.y = Math.atan2(-girl.group.position.x, 0 - girl.group.position.z);

          if (horrorStageRef.current === 'panic_drop' && girl.group.position.z >= horrorReloadZRef.current) {
            horrorStageRef.current = 'reloading';
            horrorReloadElapsedRef.current = 0;
            horrorLastPctRef.current = 0;
            setHorrorStageUi('reloading');
            setHorrorReloadPctUi(0);
            shotgun.triggerFastReload(loadedAmmoRef.current, horrorReloadTotalRef.current);
          } else if (horrorStageRef.current === 'reloading') {
            horrorReloadElapsedRef.current += dt;
            const pct = Math.min(100, Math.round((horrorReloadElapsedRef.current / horrorReloadTotalRef.current) * 100));
            if (Math.abs(pct - horrorLastPctRef.current) >= 4 || pct === 100) {
              horrorLastPctRef.current = pct;
              setHorrorReloadPctUi(pct);
            }
            if (horrorReloadElapsedRef.current >= horrorReloadTotalRef.current) {
              horrorStageRef.current = 'ready';
              setHorrorStageUi('ready');
              setLastShotLabel('¡DISPARA!');
              sfx.shotgunPump();
            }
          }

          // Reached the wooden hunting blind -> brief terrifying lunge + jumpscare miss!
          if (girl.group.position.z >= stopZ) {
            resolvingRef.current = true;
            horrorStageRef.current = 'lunge';
            setHorrorFlashUi(true);
            sfx.horrorJumpscare();
            fovKickRef.current = -14;
            spotTimerRef.current = window.setTimeout(() => {
              void finishMiss(
                '¡No llegaste a disparar a tiempo! La Niña de la Luna de Sangre alcanzó tu puesto entre la niebla roja.',
              );
            }, 520);
          }
        } else if (horrorStageRef.current === 'lunge') {
          horrorLungeRef.current = Math.min(1, horrorLungeRef.current + dt * 3.8);
          girl.group.position.z += dt * 4.5;
        } else if (resolvingRef.current && phaseRef.current === 'aiming') {
          // Struck with killing shot! Recoil backwards and dissolve into the crimson fog
          horrorLungeRef.current = Math.max(-0.8, horrorLungeRef.current - dt * 3.0);
          girl.group.position.z -= dt * 3.5;
          girl.setGhostPhase(Math.max(0.08, 1.0 - Math.abs(horrorLungeRef.current) * 1.1), 1.0);
        }

        girl.updateAnim(elapsed, fear, Math.max(0, horrorLungeRef.current));
        if (!isSoftwareGl && frameCount % 2 === 0) {
          renderer.shadowMap.needsUpdate = true;
        }
      }

      // Simulate 3D impact sparks / feather / dust bursts
      for (let i = burstsRef.current.length - 1; i >= 0; i--) {
        const bp = burstsRef.current[i];
        bp.life += dt;
        const frac = bp.life / bp.maxLife;
        bp.vel.y -= 10.5 * dt;
        bp.mesh.position.addScaledVector(bp.vel, dt);
        (bp.mesh.material as THREE.SpriteMaterial).opacity = Math.max(0, (1 - frac) * 0.9);
        if (bp.life >= bp.maxLife) {
          bp.mesh.parent?.remove(bp.mesh);
          (bp.mesh.material as THREE.SpriteMaterial).dispose();
          burstsRef.current.splice(i, 1);
        }
      }

      // Simulate glowing directional shot tracer beams
      for (let i = tracersRef.current.length - 1; i >= 0; i--) {
        const tr = tracersRef.current[i];
        tr.life += dt;
        const frac = tr.life / tr.maxLife;
        tr.mat.opacity = Math.max(0, (1 - frac) * 0.85);
        if (tr.life >= tr.maxLife) {
          tr.mesh.parent?.remove(tr.mesh);
          tr.mesh.geometry.dispose();
          tr.mat.dispose();
          tracersRef.current.splice(i, 1);
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick, (id) => {
          softTimerId = id;
        });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

      if (isSoftwareGl) {
        tick();
      } else {
        rafId = requestAnimationFrame(tick);
      }

      sceneCleanup = () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (softTimerId) window.clearTimeout(softTimerId);
        window.removeEventListener('resize', onResize);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        disposeActiveAnimal();
        burstsRef.current.forEach((b) => {
          b.mesh.parent?.remove(b.mesh);
          (b.mesh.material as THREE.SpriteMaterial).dispose();
        });
        burstsRef.current = [];
        tracersRef.current.forEach((tr) => {
          tr.mesh.parent?.remove(tr.mesh);
          tr.mesh.geometry.dispose();
          tr.mat.dispose();
        });
        tracersRef.current = [];
        shotgun.dispose();
        forest.dispose();
        mats.dispose();
        envMap.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        sceneRef.current = null;
        cameraRef.current = null;
        matsRef.current = null;
        forestRef.current = null;
        shotgunRef.current = null;
        effectsGroupRef.current = null;
      };

      setLoadingProgress(100);
      setLoadingStage('¡Listo para cazar!');
      setSceneReady(true);
    };

    // Start immediately on next paint frame without artificial timeout stall
    bootRafId = requestAnimationFrame(initScene);

    return () => {
      disposed = true;
      if (bootRafId) cancelAnimationFrame(bootRafId);
      sceneCleanup?.();
    };
  }, [open, nearCabin, disposeActiveAnimal, pickNew3DVelocity, spawnGhostBurst]);

  // Keyboard shortcuts: R = preview fast reload in idle, Esc = close (paused while shop overlay is open)
  useEffect(() => {
    if (!open || shopOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        if (phaseRef.current === 'idle') {
          shotgunRef.current?.triggerFastReload(
            Math.max(1, Math.min(shotgunCapacityRef.current, huntGear.ammo || 2)),
          );
        }
      }
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, shopOpen, onClose, huntGear.ammo]);

  const finishMiss = useCallback(
    async (reason: string) => {
      clearTimers();
      const token = activeTokenRef.current;
      const fired = shotsFiredRef.current;
      activeTokenRef.current = null;
      resolvingRef.current = false;
      sfx.fishEscape();
      setMissReason(reason);
      setPhase('escaped');
      if (token) {
        void postJson<{ ok: boolean; huntingGear?: PlayerHuntingGearState }>('/api/hunting/miss', {
          token,
          shotsFired: fired,
        })
          .then((res) => {
            if (res.huntingGear) onHuntGearSyncRef.current?.(res.huntingGear);
          })
          .catch(() => {});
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
        caught: { species: HuntSpeciesDef; weightGrams: number; valueGzc: number };
        practice?: boolean;
        capReadyToSell?: boolean;
        remaining?: number;
        inventoryValue?: number;
        huntingGear?: PlayerHuntingGearState;
        state?: BootstrapResponse;
      }>('/api/hunting/complete', { token, shotsFired: Math.max(1, shotsFiredRef.current) });
      const species = HUNT_SPECIES_BY_SLUG.get(res.caught.species.slug) ?? currentRolled.species;
      const isPractice = Boolean(res.practice);
      if (typeof res.inventoryValue === 'number') {
        setHuntInventoryValue(Math.max(0, res.inventoryValue));
      }
      if (typeof res.capReadyToSell === 'boolean') {
        setHuntCapReady(res.capReadyToSell);
      }
      if (typeof res.remaining === 'number') {
        setHuntRemaining(Math.max(0, res.remaining));
      } else if (isPractice) {
        setHuntRemaining(0);
      }
      if (res.huntingGear) {
        onHuntGearSyncRef.current?.(res.huntingGear);
      }
      if (species.rarity === 'mitico') {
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
        practice: isPractice,
      });
      setPhase('caught');
      if (!isPractice && res.state) {
        onHuntSuccess(res.state, {
          species,
          weightGrams: res.caught.weightGrams,
          valueGzc: res.caught.valueGzc,
        });
      } else {
        onNotify(
          'Acierto de práctica: sin gasto ni recompensa. El cupo diario se restablece a las 10:00.',
        );
      }
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'El animal se escabulló');
      setMissReason('Se escapó entre la maleza.');
      setPhase('escaped');
    } finally {
      resolvingRef.current = false;
      setSubmitting(false);
    }
  }, [clearTimers, onHuntSuccess, onNotify]);

  const beginAiming3D = useCallback(
    (catchData: RolledHuntResponse) => {
      const scene = sceneRef.current;
      const mats = matsRef.current;
      if (!scene || !mats) {
        setPhase('aiming');
        return;
      }

      disposeActiveAnimal();

      const loaded = Math.max(1, catchData.loadedAmmo ?? shotgunCapacityRef.current);
      loadedAmmoRef.current = loaded;
      shotsLeftRef.current = loaded;
      shotsFiredRef.current = 0;
      resolvingRef.current = false;

      setLoadedAmmoUi(loaded);
      setShotsLeftUi(loaded);
      setLastShotLabel(null);

      // Flagship Blood Moon horror girl encounter!
      if (catchData.species.slug === 'nina-luna-sangre') {
        const girl = createHorrorGirl3D(mats);
        // Random distance variant: 'far' | 'mid' | 'close'
        const vRoll = Math.random();
        const startZ = vRoll < 0.34 ? -56 : vRoll < 0.68 ? -43 : -31;
        const speed = vRoll < 0.34 ? 6.4 : vRoll < 0.68 ? 5.2 : 4.2;
        const gy = huntingGroundHeightAt(0, startZ);
        girl.group.position.set(0, gy, startZ);
        girl.group.rotation.y = 0; // faces +Z straight at the player blind!
        scene.add(girl.group);
        horrorGirlRef.current = girl;

        horrorStartZRef.current = startZ;
        // Mid-way reload trigger + randomized nervous reload duration!
        horrorReloadZRef.current = startZ * (0.46 + Math.random() * 0.16);
        horrorSpeedRef.current = speed;
        horrorReloadTotalRef.current = 0.95 + Math.random() * 1.15;
        horrorReloadElapsedRef.current = 0;
        horrorHeartbeatTimerRef.current = 0.25;
        horrorLungeRef.current = 0;
        horrorLastPctRef.current = -1;
        horrorStageRef.current = 'panic_drop';
        const neededHits = loaded >= 2 ? 2 : 1;
        horrorHitsDoneRef.current = 0;
        horrorHitsNeededRef.current = neededHits;
        horrorPhaseFlashRef.current = 0;
        horrorTeleportTimerRef.current = 0;
        horrorSpeedMultAfterHitRef.current = 1.0;
        girl.setGhostPhase(1, 0);
        setHorrorStageUi('panic_drop');
        setHorrorReloadPctUi(0);
        setHorrorFlashUi(false);
        setHorrorHitsUi({ done: 0, needed: neededHits });

        // Character panics and physically drops live shells onto the blind ledge!
        shotgunRef.current?.triggerPanicFumble(Math.min(5, loaded + 2));
        shotgunRef.current?.setHorrorTremor(0.55);
        sfx.shellSpill();

        setPhase('aiming');
        return;
      }

      const params = getHuntTargetParams(catchData.species);
      // Map existing 2D percentage speed cleanly to exciting 3D clearing meters/second
      const baseSpeed3D = THREE.MathUtils.clamp(params.speedPctPerSec * 0.24, 5.2, 20.5);
      animalBaseSpeedRef.current = baseSpeed3D;
      animalSpeedRef.current = baseSpeed3D;
      animalParamsRef.current = {
        changeMinSec: params.changeMinSec,
        changeMaxSec: params.changeMaxSec,
        spookBoost: params.spookBoost,
      };
      animalHitDropRef.current = 0;

      const rig = createHuntAnimal3D(catchData.species.slug, mats);
      const startX = (Math.random() > 0.5 ? -1 : 1) * (8 + Math.random() * 6);
      const startZ = -18 - Math.random() * 14;
      const groundY = huntingGroundHeightAt(startX, startZ);
      animalAltitudeRef.current = rig.isAerial ? 3.8 + Math.random() * 2.8 : 0;
      animalPosRef.current.set(startX, groundY + animalAltitudeRef.current, startZ);
      rig.group.position.copy(animalPosRef.current);
      rig.group.rotation.y = startX < 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(rig.group);
      animalRef.current = rig;

      pickNew3DVelocity(baseSpeed3D, rig.isAerial);
      // Push initially inward across the player's view so they immediately spot the trophy!
      animalVelRef.current.x = startX < 0 ? Math.abs(animalVelRef.current.x) : -Math.abs(animalVelRef.current.x);

      dirTimerRef.current =
        params.changeMinSec + Math.random() * (params.changeMaxSec - params.changeMinSec);
      spookTimerRef.current = 0;

      setPhase('aiming');
    },
    [disposeActiveAnimal, pickNew3DVelocity],
  );

  const handleFireShot = useCallback(
    (clientX: number, clientY: number, rect: DOMRect, pointerType = 'mouse') => {
      const currentRolled = rolledRef.current;
      if (
        phaseRef.current !== 'aiming' ||
        !currentRolled ||
        resolvingRef.current ||
        shotsLeftRef.current <= 0
      ) {
        return;
      }

      const camera = cameraRef.current;
      const animal = animalRef.current;
      const girl = horrorGirlRef.current;
      const shotgun = shotgunRef.current;
      if (!camera || !shotgun || (!animal && !girl)) return;

      // During Blood Moon panic fumble or randomized reload, trigger is locked!
      if (girl && horrorStageRef.current !== 'ready') {
        sfx.tap();
        return;
      }

      const activeProxy = girl ? girl.hitProxy : animal!.hitProxy;

      // Fire directly toward whichever screen coordinate the user tapped/clicked,
      // regardless of where the weapon barrel or camera was resting
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

      const hits = horrorTeleportTimerRef.current > 0 && girl ? [] : raycaster.intersectObject(activeProxy, false);
      let isHit = hits.length > 0;
      let hitPoint = isHit ? hits[0].point.clone() : new THREE.Vector3();

      // Pixel-consistent buckshot spread tolerance across desktop & mobile portrait viewports
      if (!isHit && !(girl && horrorTeleportTimerRef.current > 0)) {
        const proxyWorld = new THREE.Vector3();
        activeProxy.getWorldPosition(proxyWorld);
        const projected = proxyWorld.clone().project(camera);
        if (projected.z < 1) {
          const targetPxX = ((projected.x + 1) * 0.5) * rect.width;
          const targetPxY = ((-projected.y + 1) * 0.5) * rect.height;
          const tapPxX = clientX - rect.left;
          const tapPxY = clientY - rect.top;
          const distPx = Math.hypot(targetPxX - tapPxX, targetPxY - tapPxY);
          const params = getHuntTargetParams(currentRolled.species);
          const basePx = girl ? 44 : Math.max(28, Math.min(58, params.hitRadiusPct * 3.8));
          const touchPadPx = pointerType === 'touch' ? 12 : 0;
          if (distPx <= basePx + touchPadPx) {
            isHit = true;
            hitPoint.copy(proxyWorld);
          }
        }
      }

      const nextShots = shotsLeftRef.current - 1;
      shotsLeftRef.current = nextShots;
      shotsFiredRef.current += 1;
      setShotsLeftUi(nextShots);

      // Fire the 3D PBR shotgun snapping toward the tapped screen coordinates!
      shotgun.triggerFire(ndcX, ndcY);
      fovKickRef.current = 2.6;
      targetPitchRef.current = Math.min(0.42, targetPitchRef.current + 0.024);
      sfx.gunshot();

      const muzzleWorld = new THREE.Vector3();
      shotgun.muzzlePoint.getWorldPosition(muzzleWorld);

      if (isHit && girl) {
        horrorHitsDoneRef.current += 1;
        const done = horrorHitsDoneRef.current;
        const needed = horrorHitsNeededRef.current;
        setHorrorHitsUi({ done, needed });

        if (done < needed) {
          // First shot phases through her like a ghost and blinks her to another flank!
          spawnShotTracer(muzzleWorld, hitPoint, true);
          spawnImpactBurst(hitPoint, true);
          spawnGhostBurst(hitPoint);
          sfx.ghostHitPhased();
          horrorPhaseFlashRef.current = 1.0;
          horrorTeleportTimerRef.current = 0.16;
          // Record exact spot where she was shot so she NEVER reappears near prior shot positions
          horrorPrevHitPositionsRef.current.push({
            x: girl.group.position.x,
            z: girl.group.position.z,
          });
          const prevs = horrorPrevHitPositionsRef.current;
          let bestX = 0;
          let bestZ = -30;
          let bestMinDist = -1;
          for (let attempt = 0; attempt < 40; attempt++) {
            const candX = (Math.random() * 2 - 1) * 13.5;
            const candZ = -18 - Math.random() * 26;
            let minDist = Infinity;
            let minAbsDx = Infinity;
            for (const p of prevs) {
              const d = Math.hypot(candX - p.x, candZ - p.z);
              const dx = Math.abs(candX - p.x);
              if (d < minDist) minDist = d;
              if (dx < minAbsDx) minAbsDx = dx;
            }
            if (minDist > bestMinDist) {
              bestMinDist = minDist;
              bestX = candX;
              bestZ = candZ;
            }
            if (minDist >= 9.5 && minAbsDx >= 5.5) {
              bestX = candX;
              bestZ = candZ;
              break;
            }
          }
          horrorTeleportTargetRef.current = { x: bestX, z: bestZ };

          setLastShotLabel('¡FANTASMA! ¡OTRA VEZ!');

          if (nextShots <= 0) {
            resolvingRef.current = true;
            spotTimerRef.current = window.setTimeout(() => {
              void finishMiss(
                '¡Solo la rozaste! La Niña de la Luna de Sangre se desmaterializó y se esfumó entre la niebla al agotarte las balas.',
              );
            }, 460);
          }
          return;
        }
      }

      if (isHit) {
        resolvingRef.current = true;
        spawnShotTracer(muzzleWorld, hitPoint, true);
        spawnImpactBurst(hitPoint, true);
        if (girl) {
          spawnGhostBurst(hitPoint);
          horrorPhaseFlashRef.current = 1.0;
        }
        sfx.huntHit();
        setLastShotLabel('¡IMPACTO CERTERO!');
        spotTimerRef.current = window.setTimeout(() => {
          void finishCaught();
        }, 420);
        return;
      }

      // Miss! Spawn tracer + dirt/foliage burst along shot direction & spook the animal!
      const missPos = new THREE.Vector3();
      raycaster.ray.at(26, missPos);
      const gy = huntingGroundHeightAt(missPos.x, missPos.z);
      if (missPos.y < gy + 0.3) missPos.y = gy + 0.35;
      spawnShotTracer(muzzleWorld, missPos, false);
      spawnImpactBurst(missPos, false);

      sfx.huntMiss();

      spookTimerRef.current = 0.85;
      if (animal) {
        const p = animalParamsRef.current;
        pickNew3DVelocity(animalBaseSpeedRef.current * p.spookBoost, animal.isAerial);
      }
      setLastShotLabel(
        nextShots > 0
          ? `¡FALLO! Quedan ${nextShots} disparo${nextShots === 1 ? '' : 's'}`
          : '¡SIN CARTUCHOS!',
      );

      if (nextShots <= 0) {
        resolvingRef.current = true;
        const escapedName = currentRolled.species.name;
        const isMythic = currentRolled.species.rarity === 'mitico';
        const isLegend = currentRolled.species.rarity === 'legendario';
        const used = loadedAmmoRef.current;
        spotTimerRef.current = window.setTimeout(() => {
          void finishMiss(
            isMythic
              ? `¡El evento mítico se desvaneció! ${escapedName} desapareció en la bruma tras tus ${used} disparos.`
              : isLegend
                ? `¡Imposible seguirlo! El ${escapedName} desapareció como un relámpago tras tus ${used} disparos.`
                : `Agotaste tus ${used} disparos y el ${escapedName} escapó entre los pinos.`,
          );
        }, 460);
      }
    },
    [spawnImpactBurst, spawnGhostBurst, pickNew3DVelocity, finishCaught, finishMiss],
  );

  const handleStartHunt = useCallback(async (forceSlug?: string) => {
    if (!nearCabin || submitting) return;
    const isForcedDemo = Boolean(forceSlug && isDemoSessionActive());
    if (!isForcedDemo && isPracticeMode) {
      onNotify(
        huntCapReady
          ? `Ya tienes suficientes piezas para llegar a ${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC. Véndelas en La Coracha antes de volver a cazar.`
          : `Cupo diario de caza completado (${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). Vuelve mañana a las 10:00.`,
      );
      return;
    }
    if (!isForcedDemo && huntGear.ammo <= 0) {
      onNotify(
        `No tienes balas. Compra cartuchos (${HUNTING_AMMO_UNIT_PRICE} GZC/bala) en la Armería de La Coracha.`,
      );
      return;
    }
    // Dismiss swipe hint immediately as soon as the player taps Cargar y Acechar
    setShowSwipeHint(false);
    bumpHuntSwipeCount();
    clearTimers();
    disposeActiveAnimal();
    setPhase('spotting');
    setRolled(null);
    rolledRef.current = null;
    resolvingRef.current = false;
    shotsFiredRef.current = 0;
    setLastShotLabel(null);
    atmosphereModeRef.current = 'day';
    sfx.tap();

    try {
      const started = await postJson<RolledHuntResponse>(
        '/api/hunting/start',
        isForcedDemo ? { forceSlug } : undefined,
      );
      activeTokenRef.current = started.token;
      rolledRef.current = started;
      setRolled(started);
      if (started.practice) {
        setHuntRemaining(0);
      } else if (typeof started.remaining === 'number') {
        setHuntRemaining(Math.max(0, started.remaining));
      }
      if (started.huntingGear) {
        onHuntGearSyncRef.current?.(started.huntingGear);
      }
      if (started.brokeShotgunName) {
        onNotify(`¡Último uso con tu ${started.brokeShotgunName}! Pasas a la Escopeta Básica.`);
      }
      const loaded = Math.max(1, started.loadedAmmo ?? shotgunCapacityRef.current);
      loadedAmmoRef.current = loaded;
      setLoadedAmmoUi(loaded);
      setShotsLeftUi(loaded);

      const slug = started.species.slug;
      const isBloodMoon = slug === 'nina-luna-sangre';
      const isEclipse = slug === 'fenix-ceniza';
      const isAurora = slug === 'aurora-zorro';
      const isStorm = slug === 'tormenta-lobo';
      const isGolden = slug === 'ciervo-volante-oro';
      const isSpirit = slug === 'espiritu-alcornocal';
      const isFrost = slug === 'ciervo-albino';
      const isFirefly = slug === 'luciernaga-astral';
      const isMythicSpawn = started.species.rarity === 'mitico';

      if (isBloodMoon) {
        atmosphereModeRef.current = 'blood_moon';
        sfx.bloodMoonOmen();
      } else if (isEclipse) {
        atmosphereModeRef.current = 'eclipse';
        sfx.eclipseChime();
      } else if (isAurora) {
        atmosphereModeRef.current = 'aurora';
        sfx.auroraShimmer();
      } else if (isStorm) {
        atmosphereModeRef.current = 'storm';
        sfx.thunderCrack();
      } else if (isGolden) {
        atmosphereModeRef.current = 'golden';
        sfx.eclipseChime();
      } else if (isSpirit) {
        atmosphereModeRef.current = 'spirit';
        sfx.megalodonAlert();
      } else if (isFrost) {
        atmosphereModeRef.current = 'frost';
        sfx.auroraShimmer();
      } else if (isFirefly) {
        atmosphereModeRef.current = 'firefly';
        sfx.auroraShimmer();
      } else {
        atmosphereModeRef.current = isMythicSpawn ? 'mythic' : 'day';
        if (isMythicSpawn) sfx.megalodonAlert();
      }

      // Skip normal calm reload for Blood Moon — she forces panic drop during aiming!
      if (!isBloodMoon) {
        shotgunRef.current?.triggerFastReload(loaded);
        sfx.bushRustle();
      }

      // 1.55s spotting delay clears server anti-cheat timing cleanly (1400ms)
      spotTimerRef.current = window.setTimeout(() => {
        if (!isMythicSpawn && !isStorm) {
          sfx.waterBite();
        }
        beginAiming3D(started);
      }, 1550);
    } catch (e) {
      setPhase('idle');
      atmosphereModeRef.current = 'day';
      onNotify(e instanceof Error ? e.message : 'No se pudo iniciar la cacería');
      void authFetch('/api/hunting/sell-status')
        .then(async (r) => {
          if (!r.ok) return;
          const d = (await r.json()) as {
            remaining?: number;
            inventoryValue?: number;
            capReadyToSell?: boolean;
          };
          const rem = typeof d.remaining === 'number' ? Math.max(0, d.remaining) : null;
          const invVal = typeof d.inventoryValue === 'number' ? Math.max(0, d.inventoryValue) : null;
          if (rem !== null) setHuntRemaining(rem);
          if (invVal !== null) setHuntInventoryValue(invVal);
          setHuntCapReady(
            Boolean(d.capReadyToSell) || (rem !== null && invVal !== null && rem > 0 && invVal >= rem),
          );
        })
        .catch(() => {});
    }
  }, [
    nearCabin,
    submitting,
    isPracticeMode,
    huntCapReady,
    huntGear.ammo,
    clearTimers,
    disposeActiveAnimal,
    beginAiming3D,
    onNotify,
  ]);

  // Multi-touch & pointer handlers:
  // - Touch Finger 1 drags freely to rotate the camera
  // - Touch Finger 2 (while Finger 1 is moving the camera) or a quick single tap fires immediately at ANY tapped screen spot!
  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.pointerType === 'touch') {
      const t = touchesRef.current.get(e.pointerId);
      if (!t || cameraPointerIdRef.current !== e.pointerId) return;
      const dxPx = e.clientX - t.lastX;
      const dyPx = e.clientY - t.lastY;
      if (Math.hypot(e.clientX - t.startX, e.clientY - t.startY) > 12) {
        t.moved = true;
      }
      const dx = dxPx / Math.max(1, rect.width);
      const dy = dyPx / Math.max(1, rect.height);
      targetYawRef.current = THREE.MathUtils.clamp(targetYawRef.current - dx * 1.65, -0.78, 0.78);
      targetPitchRef.current = THREE.MathUtils.clamp(targetPitchRef.current - dy * 1.05, -0.28, 0.42);
      t.lastX = e.clientX;
      t.lastY = e.clientY;
      swayXRef.current = dx * 24;
      swayYRef.current = dy * 24;
      return;
    }

    // Desktop: smooth mouse parallax look over the wide pine valley
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    const nx = (relX / Math.max(1, rect.width)) * 2 - 1;
    const ny = (relY / Math.max(1, rect.height)) * 2 - 1;
    targetYawRef.current = THREE.MathUtils.clamp(-nx * 0.56, -0.72, 0.72);
    targetPitchRef.current = THREE.MathUtils.clamp(-ny * 0.28 + 0.02, -0.26, 0.4);
    swayXRef.current = nx * 1.1;
    swayYRef.current = ny * 1.1;
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'touch') {
        if (e.button === 0 && phaseRef.current === 'aiming') {
          handleFireShot(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), e.pointerType);
        }
        return;
      }

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic pointer capture failure
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const hasOtherTouch = touchesRef.current.size > 0;

      if (!hasOtherTouch) {
        cameraPointerIdRef.current = e.pointerId;
        touchesRef.current.set(e.pointerId, {
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          moved: false,
          firedOnDown: false,
        });
      } else {
        // Finger 1 is holding/steering the camera: mark it as moved so lifting it never shoots,
        // and fire immediately at Finger 2's exact tapped screen coordinates!
        if (cameraPointerIdRef.current !== null) {
          const camTouch = touchesRef.current.get(cameraPointerIdRef.current);
          if (camTouch) camTouch.moved = true;
        }
        if (phaseRef.current === 'aiming') {
          handleFireShot(e.clientX, e.clientY, rect, 'touch');
        }
        touchesRef.current.set(e.pointerId, {
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          moved: true,
          firedOnDown: true,
        });
      }
    },
    [handleFireShot],
  );

  const handlePointerUpOrCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, isCancel: boolean) => {
      if (e.pointerType !== 'touch') return;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      const t = touchesRef.current.get(e.pointerId);
      touchesRef.current.delete(e.pointerId);

      if (!isCancel && t && !t.firedOnDown && !t.moved && phaseRef.current === 'aiming') {
        handleFireShot(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), 'touch');
      }

      if (cameraPointerIdRef.current === e.pointerId) {
        cameraPointerIdRef.current = null;
        for (const [remId, remTouch] of touchesRef.current.entries()) {
          if (!remTouch.firedOnDown) {
            cameraPointerIdRef.current = remId;
            remTouch.lastX = remTouch.startX;
            remTouch.lastY = remTouch.startY;
            break;
          }
        }
      }
    },
    [handleFireShot],
  );

  if (!open) return null;

  const activeSpecies = rolled?.species ?? rolledRef.current?.species ?? null;
  const isActiveMythic = activeSpecies?.rarity === 'mitico';
  const caughtPhotoUrl = phase === 'caught' && rolled ? getHuntPhotoUrl(rolled.species.slug) : null;
  const isCaughtMythic = phase === 'caught' && rolled?.species.rarity === 'mitico';

  if (!nearCabin) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#06100b]/92 p-4 select-none"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-white/15 bg-[#0D1A13] p-6 text-center text-white shadow-2xl">
          <img
            src={GAME_ASSETS.huntingForestDay}
            alt="Bosque de Los Alcornocales"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07110C]/70 to-[#07110C]/95" />
          <div className="relative">
            <Target className="mx-auto mb-2.5 h-9 w-9 text-emerald-300" />
            <h2 className="font-display text-lg font-bold">Acércate a la Cabaña de Caza</h2>
            <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
              Camina hasta la Cabaña del Bosque y Caza en la Zona Natural para subir al puesto de caza.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full rounded-xl bg-emerald-700 hover:bg-emerald-600 py-2.5 text-sm font-bold text-white transition"
            >
              Volver al mapa
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-[#0b1710] text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Isolated Full-Screen 3D WebGL Hunting Blind Canvas */}
      <div
        ref={mountRef}
        className={`absolute inset-0 h-full w-full touch-none ${
          phase === 'aiming' ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
        }`}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerUp={(e) => handlePointerUpOrCancel(e, false)}
        onPointerCancel={(e) => handlePointerUpOrCancel(e, true)}
      />

      <SceneLoadingScreen
        theme="hunting"
        visible={!sceneReady}
        progress={loadingProgress}
        stageLabel={loadingStage}
        onCancel={onClose}
      />

      {webglError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0b1710] p-6 text-center">
          <div className="max-w-xs space-y-3 rounded-2xl border border-amber-400/40 bg-black/75 p-5">
            <AlertTriangle className="mx-auto h-7 w-7 text-amber-300" />
            <p className="text-sm font-bold">No se pudo iniciar la vista 3D</p>
            <p className="text-xs text-slate-300">
              Tu navegador no permite WebGL en este momento. Inténtalo de nuevo en otra pestaña.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-600 py-2.5 text-sm font-bold text-white transition"
            >
              Salir
            </button>
          </div>
        </div>
      )}

      {/* Subtle optical edge vignette framing the hunting blind (zero backdrop-blur!) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: horrorFlashUi
            ? 'radial-gradient(circle at 50% 50%, rgba(185,28,28,0.58) 0%, rgba(90,6,12,0.92) 100%)'
            : activeSpecies?.slug === 'nina-luna-sangre'
              ? 'radial-gradient(circle at 50% 48%, transparent 34%, rgba(110,12,24,0.72) 100%)'
              : isActiveMythic
                ? 'radial-gradient(circle at 50% 48%, transparent 45%, rgba(28,6,36,0.62) 100%)'
                : 'radial-gradient(circle at 50% 48%, transparent 56%, rgba(4,10,6,0.44) 100%)',
        }}
      />

      {/* Minimal Top HUD Strip */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 p-3.5 sm:p-4">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#0a140e]/85 px-3 py-2 shadow-lg">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/35 bg-black/45 text-amber-300">
            <Crosshair className="h-4 w-4" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="font-display text-sm sm:text-base font-bold text-white truncate">
              Puesto de Caza · El Pinar
            </p>
            <p className="font-mono-num text-[10px] sm:text-[11px] text-emerald-100/85 truncate">
              {equippedShotgunDef.name} · {equippedShotgunUsesLabel} · {huntGear.ammo} balas
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {phase === 'aiming' && activeSpecies && (
            <div
              className={`hidden sm:flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold shadow-lg ${
                isActiveMythic
                  ? 'border-fuchsia-400/70 bg-[#230b2e]/90 text-fuchsia-100'
                  : 'border-white/15 bg-[#0a140e]/85 text-white'
              }`}
            >
              <span>{activeSpecies.name}</span>
              <span style={{ color: getRarityColor(activeSpecies.rarity) }}>
                · {activeSpecies.rarityLabel}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/25 bg-[#0a140e]/92 px-3 text-xs font-bold text-white hover:bg-[#14261c] shadow-lg transition"
            aria-label="Salir del puesto de caza"
          >
            <X className="h-4 w-4" />
            <span>Salir</span>
          </button>
        </div>
      </div>

      {/* Live Target Tag (Mobile + Spotting Callout) */}
      {phase === 'aiming' && activeSpecies && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 sm:top-20 flex flex-col items-center gap-1">
          <div
            className={`sm:hidden rounded-lg border px-2.5 py-1 text-[11px] font-bold shadow ${
              isActiveMythic
                ? 'border-fuchsia-400/70 bg-[#230b2e]/90 text-fuchsia-100'
                : 'border-white/15 bg-[#0a140e]/85 text-white'
            }`}
          >
            {activeSpecies.name}{' '}
            <span style={{ color: getRarityColor(activeSpecies.rarity) }}>
              · {activeSpecies.rarityLabel}
            </span>
          </div>
          {isActiveMythic && activeSpecies.eventTitle && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-300/50 bg-[#1f0726]/92 px-3 py-1 text-[11px] font-bold text-amber-200 shadow">
              <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
              {activeSpecies.eventTitle}
            </div>
          )}
        </div>
      )}

      {/* Blood Moon Panic / Randomized Reload Status Bar (no blinking dots!) */}
      {phase === 'aiming' && horrorStageUi !== 'none' && (
        <div className="pointer-events-none absolute left-1/2 top-28 -translate-x-1/2 flex flex-col items-center gap-1.5 w-60 max-w-[82vw]">
          <div className="w-full rounded-xl border border-red-400/65 bg-[#1b0509]/92 px-3.5 py-2 text-center shadow-[0_8px_28px_rgba(127,29,29,0.55)]">
            <p className="text-xs sm:text-sm font-black tracking-widest text-red-100 uppercase">
              {horrorStageUi === 'panic_drop'
                ? '¡Se te caen las balas!'
                : horrorStageUi === 'reloading'
                  ? 'Recargando'
                  : `¡Dispara! · ${horrorHitsUi.done}/${horrorHitsUi.needed}`}
            </p>
            {horrorStageUi === 'reloading' && (
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-red-950/90 border border-red-500/35">
                <div
                  className="h-full bg-gradient-to-r from-red-600 via-amber-400 to-red-100 transition-[width] duration-75"
                  style={{ width: `${horrorReloadPctUi}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtle camera swipe gesture hint: shown on first visit, then once every 10 hunts, dismissed immediately on start */}
      {phase === 'idle' && showSwipeHint && (
        <div className="pointer-events-none absolute inset-x-0 top-[42%] -translate-y-1/2 flex flex-col items-center gap-1.5">
          <div className="relative flex h-11 w-32 items-center justify-center rounded-full border border-white/18 bg-[#08120c]/55 shadow-lg">
            <div className="absolute h-[2px] w-16 rounded-full bg-gradient-to-r from-transparent via-amber-200/75 to-transparent" />
            <div className="animate-hunt-swipe-hand text-amber-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
              <Hand className="h-6 w-6 stroke-[2]" />
            </div>
          </div>
          <p className="rounded-lg bg-[#08120c]/60 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-50/90 drop-shadow">
            Desliza para mover la cámara
          </p>
        </div>
      )}

      {/* Spotting Phase Minimal Center Banner (keeps 3D fast-reload animation totally visible!) */}
      {phase === 'spotting' && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 flex flex-col items-center text-center">
          <div
            className={`rounded-xl border px-4 py-2 shadow-xl ${
              activeSpecies?.slug === 'nina-luna-sangre'
                ? 'border-red-500/80 bg-[#1d0408]/94 text-red-100'
                : isActiveMythic
                  ? 'border-fuchsia-400/75 bg-[#230930]/90 text-amber-200'
                  : 'border-white/20 bg-[#0a140e]/85 text-white'
            }`}
          >
            <p className="text-xs sm:text-sm font-bold tracking-wide">
              {isActiveMythic && activeSpecies?.eventTitle
                ? activeSpecies.eventTitle
                : 'Recargando y rastreando el claro...'}
            </p>
            <p className="mt-0.5 text-[10px] sm:text-[11px] text-emerald-100/85">
              {activeSpecies?.slug === 'nina-luna-sangre'
                ? 'El sol se tiñe de sangre... algo avanza entre la niebla.'
                : `${loadedAmmoUi} ${loadedAmmoUi === 1 ? 'cartucho cargado' : 'cartuchos cargados'}`}
            </p>
          </div>
        </div>
      )}

      {/* Shot Callout Banner */}
      {phase === 'aiming' && lastShotLabel && (
        <div
          className={`pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 rounded-lg px-3.5 py-1 text-xs font-bold tracking-wide shadow-lg ${
            lastShotLabel.includes('IMPACTO')
              ? 'bg-amber-400 text-[#1F070A]'
              : 'border border-white/15 bg-[#0a140e]/90 text-white'
          }`}
        >
          {lastShotLabel}
        </div>
      )}

      {/* Sleek Bottom Hunting Blind Dock (idle / aiming — solid dark timber, NO backdrop-blur) */}
      {(phase === 'idle' || phase === 'aiming') && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-3 sm:p-4">
          {phase === 'idle' && isDemoSessionActive() && (
            <div className="pointer-events-auto flex w-full max-w-xl flex-wrap items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-[#0b150f]/90 px-2.5 py-2 shadow-lg">
              <span className="w-full text-center text-[10px] font-bold uppercase tracking-wider text-amber-300/90">
                Modo Demo · Probar Eventos
              </span>
              {[
                { slug: 'nina-luna-sangre', label: 'Luna de Sangre', cls: 'border-red-500/70 bg-red-950/90 text-red-100 hover:bg-red-900' },
                { slug: 'fenix-ceniza', label: 'Eclipse Solar', cls: 'border-orange-400/70 bg-orange-950/90 text-orange-100 hover:bg-orange-900' },
                { slug: 'aurora-zorro', label: 'Aurora Boreal', cls: 'border-teal-400/70 bg-teal-950/90 text-teal-100 hover:bg-teal-900' },
                { slug: 'tormenta-lobo', label: 'Tormenta', cls: 'border-blue-400/70 bg-blue-950/90 text-blue-100 hover:bg-blue-900' },
                { slug: 'espiritu-alcornocal', label: 'Espíritu', cls: 'border-rose-400/60 bg-rose-950/90 text-rose-100 hover:bg-rose-900' },
                { slug: 'ciervo-albino', label: 'Albino', cls: 'border-slate-300/60 bg-slate-900/90 text-slate-100 hover:bg-slate-800' },
                { slug: 'ciervo-volante-oro', label: 'Ciervo Oro', cls: 'border-amber-400/60 bg-amber-950/90 text-amber-100 hover:bg-amber-900' },
                { slug: 'luciernaga-astral', label: 'Luciérnaga', cls: 'border-fuchsia-400/60 bg-fuchsia-950/90 text-fuchsia-100 hover:bg-fuchsia-900' },
              ].map((ev) => (
                <button
                  key={ev.slug}
                  type="button"
                  onClick={() => void handleStartHunt(ev.slug)}
                  className={`rounded-lg border px-2 py-1 text-[10px] sm:text-[11px] font-bold transition ${ev.cls}`}
                >
                  {ev.label}
                </button>
              ))}
            </div>
          )}

          {phase === 'idle' && isPracticeMode && (
            <div className="pointer-events-auto flex w-full max-w-md flex-col gap-2.5 rounded-xl border border-amber-400/50 bg-[#2a1a07]/95 px-3.5 py-3 text-[11px] text-amber-100 shadow-lg">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  {huntCapReady
                    ? `Ya llevas suficientes piezas para llegar a ${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy. Véndelas en La Coracha.`
                    : `Cupo diario completado (${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). Se reinicia a las 10:00 h.`}
                </span>
              </div>
              <div className="flex items-center justify-end gap-2">
                {onOpenHuntShop && (
                  <button
                    type="button"
                    onClick={onOpenHuntShop}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-white transition"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    La Coracha
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/12 hover:bg-white/20 px-3 py-1.5 text-[11px] font-bold text-white transition"
                >
                  <X className="h-3.5 w-3.5" />
                  Salir
                </button>
              </div>
            </div>
          )}

          <div className="pointer-events-auto flex w-full max-w-xl items-center justify-between gap-2.5 rounded-2xl border border-white/15 bg-[#0b150f]/92 px-3 py-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.65)]">
            {/* Live brass-and-red 12ga cartridge indicator */}
            <div className="flex items-center gap-2">
              <div
                className="flex items-center gap-1"
                aria-label={`${shotsLeftUi} cartuchos listos`}
              >
                {Array.from({
                  length: phase === 'aiming' ? loadedAmmoUi : equippedShotgunDef.capacity,
                }).map((_, idx) => {
                  const active = phase === 'aiming' ? idx < shotsLeftUi : idx < huntGear.ammo;
                  return (
                    <span
                      key={idx}
                      className={`inline-block h-6 w-2.5 rounded-t-sm border transition-all ${
                        active
                          ? 'border-amber-200/85 bg-gradient-to-b from-amber-300 via-red-700 to-red-900 shadow-sm'
                          : 'border-white/15 bg-white/10 opacity-30 scale-90'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="hidden sm:inline font-mono-num text-xs font-bold text-amber-200">
                {phase === 'aiming'
                  ? `${shotsLeftUi}/${loadedAmmoUi}`
                  : `${Math.min(equippedShotgunDef.capacity, huntGear.ammo)}/${equippedShotgunDef.capacity}`}
              </span>
            </div>

            {phase === 'idle' ? (
              <div className="flex items-center gap-2">
                {onOpenHuntShop && (
                  <button
                    type="button"
                    onClick={onOpenHuntShop}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-300/30 bg-amber-500/14 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/24 transition"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Armería</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!huntStatusLoaded || isPracticeMode || huntGear.ammo <= 0}
                  onClick={() => void handleStartHunt()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-300/35 bg-gradient-to-b from-[#3F6B36] to-[#2B4B24] hover:from-[#4A7D40] hover:to-[#345B2C] px-4 sm:px-5 text-xs sm:text-sm font-bold text-white shadow transition disabled:cursor-not-allowed disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400 disabled:border-white/10"
                >
                  <Crosshair className="h-4 w-4" />
                  {!huntStatusLoaded
                    ? 'Comprobando...'
                    : huntCapReady
                      ? 'Cupo listo'
                      : isCapDone
                        ? 'Cupo lleno'
                        : huntGear.ammo <= 0
                          ? 'Sin balas'
                          : 'Cargar y Acechar'}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="sm:hidden text-[11px] font-medium text-emerald-100/90">
                  Mueve cámara · Toca donde quieras
                </span>
                <span className="hidden sm:inline text-[11px] text-slate-300">
                  Haz clic en cualquier punto de la pantalla para disparar allí
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Caught Trophy Overlay */}
      {phase === 'caught' && rolled && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/55 p-4">
          <div
            className={`w-full max-w-sm overflow-hidden rounded-2xl border bg-[#091510] text-center shadow-[0_24px_72px_rgba(0,0,0,0.85)] ${
              isCaughtMythic ? 'border-fuchsia-400/80 animate-mega-glow' : 'border-white/18'
            }`}
          >
            <div className="relative h-52 w-full overflow-hidden bg-[#08130E]">
              <img
                src={
                  caughtPhotoUrl ??
                  (isCaughtMythic ? GAME_ASSETS.huntingForestMythic : GAME_ASSETS.huntingForestDay)
                }
                alt={rolled.species.name}
                referrerPolicy="no-referrer"
                className={`h-full w-full object-cover ${
                  caughtPhotoUrl ? 'object-center' : 'object-center opacity-58'
                }`}
              />
              <div
                className={`pointer-events-none absolute inset-0 ${
                  caughtPhotoUrl
                    ? 'bg-gradient-to-t from-[#091510] via-transparent to-[#091510]/55'
                    : 'bg-gradient-to-t from-[#091510] via-[#091510]/45 to-[#091510]/65'
                }`}
              />
              {!caughtPhotoUrl && (
                <div className="absolute inset-0 flex items-center justify-center pb-5 px-4">
                  <AnimalIllustration
                    species={rolled.species}
                    size={165}
                    className="drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)]"
                  />
                </div>
              )}
              <div className="absolute top-3 inset-x-3 flex items-center justify-center gap-1.5 text-[11px] font-bold tracking-wide text-amber-200 drop-shadow">
                <Trophy className="h-3.5 w-3.5" />
                <span>
                  {rolled.practice
                    ? 'Acierto de práctica'
                    : rolled.species.eventTitle
                      ? rolled.species.eventTitle
                      : `Caza exitosa · ${rolled.species.rarityLabel}`}
                </span>
              </div>
              <div className="absolute bottom-2.5 inset-x-4 text-left">
                <h3 className="font-display text-2xl font-bold text-white leading-tight drop-shadow">
                  {rolled.species.name}
                </h3>
              </div>
            </div>

            <div className="space-y-3 p-4 text-left">
              <p className="text-xs text-slate-300 leading-relaxed">{rolled.species.description}</p>
              <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 pt-3">
                <div>
                  <span className="block text-[10px] text-slate-400">Peso</span>
                  <span className="font-mono-num text-base font-bold text-white">
                    {rolled.weightGrams >= 1000
                      ? `${(rolled.weightGrams / 1000).toFixed(2)} kg`
                      : `${rolled.weightGrams} g`}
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
              {isPracticeMode && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-400/45 bg-amber-950/65 px-3 py-2 text-[11px] text-amber-100">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    {huntCapReady
                      ? `Ya llevas ${huntInventoryValue.toLocaleString('es-ES')} GZC para vender (máx. ${huntRemaining.toLocaleString('es-ES')} GZC restantes hoy). Véndelas en La Coracha.`
                      : `Cupo diario completado (${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). Vuelve mañana a las 10:00 h.`}
                  </span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] py-2.5 text-sm font-bold text-white transition"
                >
                  {rolled.practice ? 'Salir' : 'Guardar'}
                </button>
                <button
                  type="button"
                  disabled={submitting || isPracticeMode || huntGear.ammo <= 0}
                  onClick={() => void handleStartHunt()}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-slate-800 disabled:text-slate-400 ${
                    isPracticeMode
                      ? 'border-amber-300/40 bg-amber-600'
                      : 'border-emerald-300/30 bg-[#32572B] hover:bg-[#3C6833]'
                  }`}
                >
                  <Sparkles className="h-4 w-4" />
                  {huntCapReady
                    ? 'Cupo lleno'
                    : isCapDone
                      ? 'Cupo lleno'
                      : huntGear.ammo <= 0
                        ? 'Sin balas'
                        : 'Otra cacería'}
                </button>
              </div>
              {isDemoSessionActive() && (
                <button
                  type="button"
                  onClick={() => {
                    clearTimers();
                    disposeActiveAnimal();
                    activeTokenRef.current = null;
                    rolledRef.current = null;
                    setRolled(null);
                    resolvingRef.current = false;
                    setLastShotLabel(null);
                    atmosphereModeRef.current = 'day';
                    setShowSwipeHint(shouldShowHuntSwipeHint(readHuntSwipeCount()));
                    setPhase('idle');
                  }}
                  className="w-full rounded-xl border border-amber-400/45 bg-amber-950/60 hover:bg-amber-900/75 py-2 text-xs font-bold text-amber-200 transition"
                >
                  Probar otro evento (Demo)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Escaped / Missed Overlay */}
      {phase === 'escaped' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl border border-white/15 bg-[#0b150f] p-5 text-center shadow-2xl">
            <div
              className={`rounded-xl border p-4 ${
                activeSpecies?.rarity === 'mitico'
                  ? 'border-fuchsia-400/45 bg-fuchsia-950/45'
                  : 'border-red-400/35 bg-red-950/45'
              }`}
            >
              <p className="font-display text-xl font-bold text-white">
                {activeSpecies?.rarity === 'mitico'
                  ? 'Se desvaneció el evento mítico'
                  : 'Se escapó la pieza'}
              </p>
              <p className="mt-1 text-xs text-slate-200 leading-relaxed">{missReason}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] py-2.5 text-sm font-bold text-white transition"
              >
                Salir
              </button>
              <button
                type="button"
                disabled={isPracticeMode || huntGear.ammo <= 0}
                onClick={() => void handleStartHunt()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300/30 bg-[#32572B] hover:bg-[#3C6833] py-2.5 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-slate-800 disabled:text-slate-400"
              >
                <RotateCcw className="h-4 w-4" />
                {huntCapReady || isCapDone
                  ? 'Cupo lleno'
                  : huntGear.ammo <= 0
                    ? 'Sin balas'
                    : 'Reintentar'}
              </button>
            </div>
            {isDemoSessionActive() && (
              <button
                type="button"
                onClick={() => {
                  clearTimers();
                  disposeActiveAnimal();
                  activeTokenRef.current = null;
                  rolledRef.current = null;
                  setRolled(null);
                  resolvingRef.current = false;
                  setLastShotLabel(null);
                  atmosphereModeRef.current = 'day';
                  setShowSwipeHint(shouldShowHuntSwipeHint(readHuntSwipeCount()));
                  setPhase('idle');
                }}
                className="w-full rounded-xl border border-amber-400/45 bg-amber-950/60 hover:bg-amber-900/75 py-2 text-xs font-bold text-amber-200 transition"
              >
                Probar otro evento (Demo)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
