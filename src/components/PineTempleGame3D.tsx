import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  Coins,
  Compass,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { createStudioRenderer } from '../game/threeShared.ts';
import { SceneLoadingScreen } from './SceneLoadingScreen.tsx';
import {
  buildStonePineMesh,
  createCanyonEagle3D,
  createCaveBat3D,
  createCavePortal3D,
  createCaveRockRibGeometry,
  createCrystalCluster3D,
  createDryStoneArch3D,
  createExplorerRunner3D,
  createFloorSpikeTrap3D,
  createOrganicCaveTunnelGeometry,
  createOrganicStalactiteGeometry,
  createOverheadLogGate3D,
  createPineTempleMaterials,
  createPineTreePool,
  createRelicMesh3D,
  createRuinedBarricade3D,
  createSwingingBladeLog3D,
  createTempleBoulder3D,
  createTempleSkyDome,
  createTorchSconce3D,
  createTurnBastionWall3D,
  type AnimatedWingRig,
  type CollectibleKind,
  type ExplorerRunnerRig,
  type FloorSpikeTrapRig,
  type PineTempleMaterialLibrary,
  type TempleBoulderRig,
} from '../game/pineTempleAssets3D.ts';
import {
  PINE_TEMPLE_DAILY_CAP,
  getPineTempleMedal,
  type PineTempleFinishResponse,
  type PineTempleStartResponse,
} from '../shared/pineTemple.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import type { BootstrapResponse } from '../shared/types.ts';

export interface PineTempleRunSummary {
  distanceM: number;
  score: number;
  relics: number;
  idols: number;
  maxCombo: number;
  nearMisses: number;
  turnsMastered: number;
  reason: 'boulder' | 'spikes' | 'chasm' | 'wall' | 'exit';
  rewardGzc: number;
  practice: boolean;
  hitCap: boolean;
  newRecord: boolean;
  medalName: string;
}

interface PineTempleGame3DProps {
  shirtColor?: string;
  hatStyle?: string;
  initialEarnedToday: number;
  bestDistanceM: number;
  onRunComplete: (summary: PineTempleRunSummary) => void;
  onStateSync?: (state: BootstrapResponse) => void;
  onExit: () => void;
}

type CameraAngleMode =
  | 'auto'
  | 'chase-temple'
  | 'reverse-boulder'
  | 'side-bridge'
  | 'hero-overhead';

type EffectiveCamAngle = Exclude<CameraAngleMode, 'auto'>;

type SegmentTheme =
  | 'stone'
  | 'bridge'
  | 'cave'
  | 'arch'
  | 'turn-left'
  | 'turn-right'
  | 'turn-fork';

interface ObstacleEntity {
  id: number;
  kind: 'floor-spikes' | 'overhead-log' | 'swinging-mace' | 'stone-barricade' | 'broken-bridge';
  sLocal: number;
  lanes: number[];
  mesh: THREE.Group;
  spikeRig?: FloorSpikeTrapRig;
  pendulumPivot?: THREE.Group;
  swingPhase: number;
  triggeredSpike: boolean;
  spikeExt: number;
  hit: boolean;
  nearMissed: boolean;
  dispose: () => void;
}

interface CollapsiblePlank {
  mesh: THREE.Mesh;
  sLocal: number;
  baseY: number;
  falling: boolean;
  fallVel: number;
  rotSpeedX: number;
  rotSpeedZ: number;
  triggerAheadDist: number;
  playCrackSfx: boolean;
}

interface FlyingCritter {
  rig: AnimatedWingRig;
  kind: 'eagle' | 'bat';
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  orbitRx: number;
  orbitRz: number;
  speed: number;
}

interface CollectibleEntity {
  id: number;
  kind: CollectibleKind;
  sLocal: number;
  laneX: number;
  y: number;
  mesh: THREE.Group;
  collected: boolean;
  dispose: () => void;
}

interface TrackSegment {
  index: number;
  startS: number;
  dir: number; // 0: -Z, 1: +X, 2: +Z, 3: -X
  originX: number;
  originZ: number;
  theme: SegmentTheme;
  isTurn: boolean;
  turnLeftOpen: boolean;
  turnRightOpen: boolean;
  isBlitzZone: boolean;
  isCave: boolean;
  segLen: number;
  group: THREE.Group;
  obstacles: ObstacleEntity[];
  collectibles: CollectibleEntity[];
  flames: THREE.Mesh[];
  collapsiblePlanks: CollapsiblePlank[];
  critters: FlyingCritter[];
  disposables: (() => void)[];
}

const SEG_LEN = 14;
const TURN_S_LEN = SEG_LEN * 0.5;
const TRACK_W = 7.6;
const LANE_POS = [-2.25, 0, 2.25] as const;

// 500m Reverse-Camera Boulder Showcase constants
const SHOWCASE_INTERVAL_M = 500;
const SHOWCASE_DURATION_S = 3.8; // ~0.45s arc in + 2.9s rear-facing boulder hold + ~0.45s arc back
const SHOWCASE_SWEEP_S = 0.45;
const SHOWCASE_SPEED_BOOST_MPS = 3.8;

const DIR_FWD_X = [0, 1, 0, -1] as const;
const DIR_FWD_Z = [-1, 0, 1, 0] as const;
const DIR_RIGHT_X = [1, 0, -1, 0] as const;
const DIR_RIGHT_Z = [0, 1, 0, -1] as const;
const DIR_YAW = [0, -Math.PI / 2, -Math.PI, -Math.PI * 1.5] as const;

// Pre-allocated math helpers (zero GC inside animation loop)
const _vCamTarget = new THREE.Vector3();
const _vLookTarget = new THREE.Vector3();
const _vRunnerPos = new THREE.Vector3();
const _vBoulderPos = new THREE.Vector3();

function createRunRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function getCameraLabel(mode: EffectiveCamAngle): string {
  switch (mode) {
    case 'reverse-boulder':
      return 'Fuga Frontal · Bola Atrás';
    case 'side-bridge':
      return 'Ángulo Cañón · Puente';
    case 'hero-overhead':
      return 'Panorámica Ruinas';
    default:
      return 'Persecución Amplia';
  }
}

export const PineTempleGame3D: React.FC<PineTempleGame3DProps> = ({
  shirtColor = '#b45309',
  hatStyle = 'sombrero',
  initialEarnedToday,
  bestDistanceM,
  onRunComplete,
  onStateSync,
  onExit,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [hud, setHud] = useState({
    distanceM: 0,
    score: 0,
    relics: 0,
    idols: 0,
    combo: 1,
    speedKmh: 52,
    speedSurgeLevel: 0,
    showcaseSec: 0,
    boulderGapM: 13.8,
    shieldSec: 0,
    magnetSec: 0,
    whipSec: 0,
    camMode: 'chase-temple' as EffectiveCamAngle,
    camUserLock: 'auto' as CameraAngleMode,
    cornerPrompt: null as 'left' | 'right' | 'fork' | null,
    queuedTurn: null as -1 | 1 | null,
    phaseBanner: '¡Coge el Ídolo y CORRE!' as string | null,
    stumbleWarning: false,
  });

  const [runStatus, setRunStatus] = useState<'starting' | 'running' | 'paused' | 'ended'>('starting');
  const [summary, setSummary] = useState<PineTempleRunSummary | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [sceneReady, setSceneReady] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(14);
  const [loadingStage, setLoadingStage] = useState('Entrando al sendero…');

  const statusRef = useRef<'starting' | 'running' | 'paused' | 'ended'>('starting');
  statusRef.current = runStatus;

  const camLockRef = useRef<CameraAngleMode>('auto');
  const sessionIdRef = useRef<string | null>(null);
  const practiceSessionRef = useRef<boolean>(initialEarnedToday >= PINE_TEMPLE_DAILY_CAP);
  const startedAtMsRef = useRef<number>(Date.now());
  const finishSentRef = useRef<boolean>(false);

  const inputActionsRef = useRef<{
    moveHorizontal: (dir: -1 | 1) => void;
    jump: () => void;
    slide: () => void;
    cycleCamera: () => void;
  } | null>(null);

  const onRunCompleteRef = useRef(onRunComplete);
  onRunCompleteRef.current = onRunComplete;
  const onStateSyncRef = useRef(onStateSync);
  onStateSyncRef.current = onStateSync;

  useEffect(() => {
    let cancelled = false;
    finishSentRef.current = false;
    sessionIdRef.current = null;
    startedAtMsRef.current = Date.now();
    setSummary(null);
    setSubmitting(false);
    setRunStatus('starting');

    void (async () => {
      try {
        const res = await authFetch('/api/pine-temple/start', { method: 'POST' });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as PineTempleStartResponse;
        if (cancelled) return;
        sessionIdRef.current = data.sessionId;
        practiceSessionRef.current = data.practice;
      } catch {
        // playable locally if offline
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [retryToken]);

  const submitRunResult = useCallback(
    async (raw: Omit<PineTempleRunSummary, 'rewardGzc' | 'practice' | 'hitCap' | 'newRecord' | 'medalName'>) => {
      if (finishSentRef.current) return;
      finishSentRef.current = true;
      setSubmitting(true);

      const fallbackMedal = getPineTempleMedal(raw.distanceM);
      let finalSummary: PineTempleRunSummary = {
        ...raw,
        rewardGzc: 0,
        practice: practiceSessionRef.current,
        hitCap: false,
        newRecord: raw.distanceM > bestDistanceM,
        medalName: fallbackMedal.name,
      };

      try {
        if (sessionIdRef.current) {
          const elapsedMs = Math.max(2100, Date.now() - startedAtMsRef.current);
          const res = await authFetch('/api/pine-temple/finish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId: sessionIdRef.current,
              distanceM: Math.round(raw.distanceM),
              score: Math.round(raw.score),
              relics: Math.round(raw.relics),
              idols: Math.round(raw.idols),
              maxCombo: Math.round(raw.maxCombo),
              nearMisses: Math.round(raw.nearMisses),
              elapsedMs,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as PineTempleFinishResponse;
            finalSummary = {
              ...raw,
              rewardGzc: data.rewardGzc,
              practice: data.practice,
              hitCap: data.hitCap,
              newRecord: data.newRecord,
              medalName: data.medal.name,
            };
            if (data.state) onStateSyncRef.current?.(data.state);
          }
        }
      } catch {
        // safe fallback summary
      } finally {
        setSubmitting(false);
        setSummary(finalSummary);
        onRunCompleteRef.current(finalSummary);
      }
    },
    [bestDistanceM],
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setSceneReady(false);
    setLoadingProgress(18);
    setLoadingStage('Preparando las ruinas y el cielo del pinar…');

    let disposed = false;
    let bootRafId = 0;
    let bootTimerId = 0;
    let sceneCleanup: (() => void) | null = null;

    const initScene = () => {
      if (disposed) return;
      const studio = createStudioRenderer(container);
      const { renderer, isSoftwareGl, envMap, maxAnisotropy, afterDraw } = studio;

      const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x526b5e);
    scene.fog = new THREE.FogExp2(0x6e856d, 0.0115);
    scene.environment = envMap;

    const skyDome = createTempleSkyDome();
    scene.add(skyDome.mesh);

    const camera = new THREE.PerspectiveCamera(
      65,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.45,
      195,
    );

    const mats: PineTempleMaterialLibrary = createPineTempleMaterials(maxAnisotropy);
    const treePool = createPineTreePool();

    // 3-Point Andalusian Golden-Hour Forest Rig (Warm Sun + Cool Sky/Moss Fill + Torch + Boulder Glow)
    const hemi = new THREE.HemisphereLight(0xcce2f0, 0x3b2d1b, 0.92);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe0ad, 2.25);
    sun.position.set(18, 30, -14);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 96;
    sun.shadow.camera.left = -26;
    sun.shadow.camera.right = 26;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    scene.add(sun, sun.target);

    const torchLight = new THREE.PointLight(0xff9636, 2.8, 22, 1.5);
    scene.add(torchLight);

    const boulderFillLight = new THREE.PointLight(0xd97706, 1.8, 20, 1.7);
    scene.add(boulderFillLight);

    // Pre-built shared geometries (organic caves, rocks, bridge parts — ZERO runtime leaks & ZERO seam overlap!)
    const caveTunnelGeos = [
      createOrganicCaveTunnelGeometry(TRACK_W, SEG_LEN, 0),
      createOrganicCaveTunnelGeometry(TRACK_W, SEG_LEN, 1),
      createOrganicCaveTunnelGeometry(TRACK_W, SEG_LEN, 2),
    ];
    const caveRibGeo = createCaveRockRibGeometry(TRACK_W, 1.2);
    const stalactiteGeo = createOrganicStalactiteGeometry(0.42, 2.15, 2.1);

    // Pre-built catenary sagging hemp rope cable for realistic suspension bridges!
    const ropeCableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.48, 0),
      new THREE.Vector3(0, 1.24, -SEG_LEN * 0.25),
      new THREE.Vector3(0, 1.44, -SEG_LEN * 0.5),
      new THREE.Vector3(0, 1.24, -SEG_LEN * 0.75),
      new THREE.Vector3(0, 1.48, -SEG_LEN),
    ]);
    const ropeCableMidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.88, 0),
      new THREE.Vector3(0, 0.72, -SEG_LEN * 0.25),
      new THREE.Vector3(0, 0.86, -SEG_LEN * 0.5),
      new THREE.Vector3(0, 0.72, -SEG_LEN * 0.75),
      new THREE.Vector3(0, 0.88, -SEG_LEN),
    ]);
    const bridgeStringerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.34, 0),
      new THREE.Vector3(0, -0.44, -SEG_LEN * 0.5),
      new THREE.Vector3(0, -0.34, -SEG_LEN),
    ]);

    const sharedGeos = {
      stoneRoad: new THREE.BoxGeometry(TRACK_W, 0.7, SEG_LEN),
      turnEntryRoad: new THREE.BoxGeometry(TRACK_W, 0.7, 1.4),
      turnFloor: new THREE.BoxGeometry(TRACK_W + 3.6, 0.7, TRACK_W + 3.6),
      turnCurbWing: new THREE.BoxGeometry(0.7, 1.1, 2.95),
      curbWall: new THREE.BoxGeometry(0.72, 1.1, SEG_LEN),
      curbCap: new THREE.BoxGeometry(0.84, 0.14, SEG_LEN),
      bridgePlank: new THREE.BoxGeometry(TRACK_W - 0.55, 0.24, 1.12),
      bridgeLanePlank: new THREE.BoxGeometry(2.02, 0.22, 1.1),
      bridgeRailPost: new THREE.CylinderGeometry(0.12, 0.15, 1.72, 8),
      bridgePostCollar: new THREE.TorusGeometry(0.145, 0.042, 6, 10),
      bridgeRopeTop: new THREE.TubeGeometry(ropeCableCurve, 16, 0.068, 7, false),
      bridgeRopeMid: new THREE.TubeGeometry(ropeCableMidCurve, 16, 0.05, 6, false),
      bridgeStringer: new THREE.TubeGeometry(bridgeStringerCurve, 10, 0.19, 7, false),
      grassClump: new THREE.ConeGeometry(0.24, 0.62, 5),
      forestShelf: new THREE.PlaneGeometry(48, SEG_LEN),
      turnBackShelf: new THREE.PlaneGeometry(112, 46),
      gorgeWater: new THREE.PlaneGeometry(124, SEG_LEN),
      gorgeBankSlab: new THREE.BoxGeometry(30, 2.2, SEG_LEN),
      bridgeAbutment: new THREE.BoxGeometry(TRACK_W + 2.8, 6.6, 2.2),
      gorgeCliffWall: new THREE.BoxGeometry(108, 6.4, 2.4),
      deadWallSide: new THREE.BoxGeometry(TRACK_W + 1.2, 4.2, 1.25),
    };

    // Deep continuous world-skirt floor beneath entire world so void/sky is NEVER visible below ground
    const horizonFloorGeo = new THREE.PlaneGeometry(380, 380);
    const horizonFloorMat = new THREE.MeshBasicMaterial({ color: 0x1a261b });
    const horizonFloor = new THREE.Mesh(horizonFloorGeo, horizonFloorMat);
    horizonFloor.rotation.x = -Math.PI / 2;
    horizonFloor.position.y = -6.9;
    scene.add(horizonFloor);

    const runnerRig: ExplorerRunnerRig = createExplorerRunner3D(mats, shirtColor, hatStyle);
    scene.add(runnerRig.group);

    const boulderRig: TempleBoulderRig = createTempleBoulder3D(mats, 2.42);
    scene.add(boulderRig.group);

    // Subtle floating golden forest fireflies / sunlit pollen motes
    const moteCount = 96;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 32;
      motePos[i * 3 + 1] = 0.7 + Math.random() * 7.2;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfef08a,
      size: 0.17,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    });
    const motePoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motePoints);

    // Deterministic per-run RNG
    const runSeed =
      (Date.now() ^ Math.floor(Math.random() * 0xffffffff) ^ ((retryToken + 1) * 2654435761)) >>> 0;
    const runRand = createRunRng(runSeed);

    const segments: TrackSegment[] = [];
    let nextSegIndex = 0;
    let nextObstacleId = 1;
    let nextCollectibleId = 1;

    let cursorX = 0;
    let cursorZ = 0;
    let cursorDir = 0;
    let cursorStartS = 0;
    let lastTurnSegIndex = -10;
    let postTurnBreather = 0;
    let activePhase: 'ruins' | 'cave' | 'bridge' = 'ruins';
    let phaseSegsRemaining = 5;
    let prevSegWasCave = false;
    let prevSegWasBridge = false;

    // 1000m Reverse-Camera Showcase Director reservation
    let nextReservedMilestoneM = SHOWCASE_INTERVAL_M;
    let showcaseReserveRemaining = 0;

    function addPineScenery(
      group: THREE.Group,
      critters: FlyingCritter[],
      disposables: (() => void)[],
      isGorge: boolean,
      isTurn: boolean,
      isCave: boolean,
      wasTurnBreather = false,
      segIdx = 0,
    ) {
      // Deterministic tiny vertical offset per segment (range -0.38..-0.545m) so crossing turn planes NEVER Z-fight!
      const floorY = -0.38 - (segIdx % 12) * 0.015;

      if (isCave) {
        // Exterior rocky ground aprons outside cave walls so portal edges never float over empty void!
        const leftExt = new THREE.Mesh(sharedGeos.forestShelf, mats.forestFloorMat);
        leftExt.rotation.x = -Math.PI / 2;
        leftExt.position.set(-29.4, floorY, -SEG_LEN / 2);
        const rightExt = new THREE.Mesh(sharedGeos.forestShelf, mats.forestFloorMat);
        rightExt.rotation.x = -Math.PI / 2;
        rightExt.position.set(29.4, floorY, -SEG_LEN / 2);
        group.add(leftExt, rightExt);
        return;
      }

      if (isGorge) {
        const creekFloor = new THREE.Mesh(sharedGeos.gorgeWater, mats.creekWaterMat);
        creekFloor.rotation.x = -Math.PI / 2;
        creekFloor.position.set(0, -6.2 - (segIdx % 4) * 0.018, -SEG_LEN / 2);
        creekFloor.receiveShadow = true;
        group.add(creekFloor);

        // Thick solid sloped canyon rock banks (exact segment length, zero coplanar seam flicker!)
        for (const side of [-1, 1]) {
          const bank = new THREE.Mesh(sharedGeos.gorgeBankSlab, mats.caveRockMat);
          bank.position.set(side * 18.2, -2.5, -SEG_LEN / 2);
          bank.rotation.z = side * 0.42;
          bank.receiveShadow = true;
          group.add(bank);
        }
      } else {
        const leftShelf = new THREE.Mesh(sharedGeos.forestShelf, mats.forestFloorMat);
        leftShelf.rotation.x = -Math.PI / 2;
        leftShelf.position.set(-27.8, floorY, -SEG_LEN / 2);
        leftShelf.receiveShadow = true;

        const rightShelf = new THREE.Mesh(sharedGeos.forestShelf, mats.forestFloorMat);
        rightShelf.rotation.x = -Math.PI / 2;
        rightShelf.position.set(27.8, floorY, -SEG_LEN / 2);
        rightShelf.receiveShadow = true;
        group.add(leftShelf, rightShelf);
      }

      if (isTurn) {
        // Continuous solid forest ground behind the dead-end bastion & around the entire 90° corner!
        const backApron = new THREE.Mesh(sharedGeos.turnBackShelf, mats.forestFloorMat);
        backApron.rotation.x = -Math.PI / 2;
        backApron.position.set(0, floorY - 0.02, -24);
        backApron.receiveShadow = true;
        group.add(backApron);

        const backPines: [number, number][] = [
          [-7.5, -16.8],
          [7.5, -16.8],
          [-13.5, -20.5],
          [13.5, -20.5],
        ];
        for (let i = 0; i < backPines.length; i++) {
          const [bx, bz] = backPines[i];
          const pine = buildStonePineMesh(
            mats,
            treePool,
            segIdx * 31 + i * 17,
            0.94 + runRand() * 0.36,
            !isSoftwareGl,
          );
          pine.position.set(bx, floorY - 0.08, bz);
          group.add(pine);
        }
      } else {
        const innerOffset = wasTurnBreather ? 11.4 : 9.8;
        for (const side of [-1, 1]) {
          for (let k = 0; k < 2; k++) {
            const offsetSide = side * (innerOffset + k * 5.6 + runRand() * 1.6);
            const zPos = wasTurnBreather
              ? -6.6 - k * 5.6
              : -2.4 - k * 6.8 - (side > 0 ? 1.4 : 0);
            const scale = (isGorge ? 0.98 : 0.88) + runRand() * 0.38;

            const pine = buildStonePineMesh(
              mats,
              treePool,
              segIdx * 43 + (side > 0 ? 7 : 3) + k * 19,
              scale,
              !isSoftwareGl && k === 0,
            );
            // Ground gorge pines directly onto the tilted canyon bank top face!
            const bankTopY = -2.5 + (Math.abs(offsetSide) - 18.2) * Math.tan(0.42) + 1.1 / Math.cos(0.42);
            const gorgePineY = Math.max(-6.1, bankTopY - 0.18);
            pine.position.set(offsetSide, isGorge ? gorgePineY : floorY - 0.05, zPos);
            group.add(pine);

            if (!isGorge) {
              // Grounded shrubs, wild grass tufts & mossy boulders embedded cleanly into forest floor
              const bush = new THREE.Mesh(
                treePool.bushGeo,
                k % 2 === 0 ? mats.pineNeedleDeepMat : mats.pineNeedleMat,
              );
              bush.position.set(side * (TRACK_W * 0.5 + 1.85 + runRand() * 1.6), floorY + 0.16, zPos + 1.8);
              bush.scale.setScalar(0.75 + runRand() * 0.55);
              bush.rotation.y = runRand() * Math.PI * 2;
              bush.receiveShadow = true;
              group.add(bush);

              const grassX = side * (TRACK_W * 0.5 + 0.88 + (k % 2) * 0.35);
              for (let g = 0; g < 3; g++) {
                const blade = new THREE.Mesh(sharedGeos.grassClump, mats.grassBladeMat);
                blade.position.set(grassX + (g - 1) * 0.18, floorY + 0.25, zPos + g * 0.45);
                blade.rotation.z = (g - 1) * 0.22;
                group.add(blade);
              }
              if (runRand() > 0.36) {
                const rGeo = treePool.rockGeos[Math.floor(runRand() * treePool.rockGeos.length)];
                const rock = new THREE.Mesh(
                  rGeo,
                  runRand() > 0.45 ? mats.mossStoneMat : mats.dryStoneMat,
                );
                rock.position.set(side * (TRACK_W * 0.5 + 2.6 + runRand() * 1.8), floorY + 0.14, zPos - 2.2);
                rock.rotation.set(0.1, runRand() * Math.PI * 2, 0.08);
                rock.scale.setScalar(0.65 + runRand() * 0.45);
                rock.receiveShadow = true;
                group.add(rock);
              }
            }
          }
        }
      }

      // Soaring Iberian eagles above sunlit gorge & pine forest
      if (!isTurn && runRand() < (isGorge ? 0.85 : 0.44)) {
        const birdCount = isGorge && runRand() < 0.45 ? 2 : 1;
        for (let b = 0; b < birdCount; b++) {
          const eagle = createCanyonEagle3D(mats, 0.72 + runRand() * 0.38);
          const bx = (runRand() > 0.5 ? 1 : -1) * (3.5 + runRand() * 7.0);
          const by = 7.4 + runRand() * 4.4;
          const bz = -4 - runRand() * 6;
          eagle.group.position.set(bx, by, bz);
          group.add(eagle.group);
          disposables.push(eagle.dispose);
          critters.push({
            rig: eagle,
            kind: 'eagle',
            baseX: bx,
            baseY: by,
            baseZ: bz,
            phase: runRand() * Math.PI * 2,
            orbitRx: 3.4 + runRand() * 3.8,
            orbitRz: 2.2 + runRand() * 2.4,
            speed: 0.7 + runRand() * 0.55,
          });
        }
      }
    }

    function determineTheme(idx: number, startS: number): {
      theme: SegmentTheme;
      isTurn: boolean;
      isBlitzZone: boolean;
      isCave: boolean;
    } {
      if (idx < 3) {
        return {
          theme: idx === 1 ? 'arch' : 'stone',
          isTurn: false,
          isBlitzZone: false,
          isCave: false,
        };
      }

      // Reserve a straight obstacle-free showcase corridor matched cleanly to speed at EVERY 1000m milestone!
      if (showcaseReserveRemaining <= 0 && startS >= nextReservedMilestoneM - 24) {
        const milestoneIndex = Math.max(0, Math.round(nextReservedMilestoneM / SHOWCASE_INTERVAL_M) - 1);
        const estSpeed = Math.min(
          44.0,
          14.5 + nextReservedMilestoneM * 0.0085 + milestoneIndex * SHOWCASE_SPEED_BOOST_MPS,
        );
        const neededMeters = estSpeed * SHOWCASE_DURATION_S + 26;
        showcaseReserveRemaining = Math.max(8, Math.ceil(neededMeters / SEG_LEN));
        nextReservedMilestoneM += SHOWCASE_INTERVAL_M;
      }
      if (showcaseReserveRemaining > 0) {
        showcaseReserveRemaining -= 1;
        return {
          theme: showcaseReserveRemaining % 3 === 0 ? 'arch' : 'stone',
          isTurn: false,
          isBlitzZone: true,
          isCave: false,
        };
      }

      // Guarantee safe turns with proper spacing
      const segsSinceTurn = idx - lastTurnSegIndex;
      if (
        postTurnBreather <= 0 &&
        activePhase !== 'bridge' &&
        !prevSegWasCave &&
        segsSinceTurn >= 6 &&
        runRand() < (segsSinceTurn >= 9 ? 0.62 : 0.28)
      ) {
        const r = runRand();
        const turnTheme: SegmentTheme =
          r < 0.38 ? 'turn-right' : r < 0.76 ? 'turn-left' : 'turn-fork';
        return { theme: turnTheme, isTurn: true, isBlitzZone: false, isCave: false };
      }

      if (phaseSegsRemaining <= 0) {
        const prev = activePhase;
        const roll = runRand();
        if (prev !== 'cave' && roll < 0.42) {
          activePhase = 'cave';
          phaseSegsRemaining = 4 + Math.floor(runRand() * 3);
        } else if (prev !== 'bridge' && roll < 0.74) {
          activePhase = 'bridge';
          phaseSegsRemaining = 2 + Math.floor(runRand() * 2);
        } else {
          activePhase = 'ruins';
          phaseSegsRemaining = 3 + Math.floor(runRand() * 3);
        }
      }
      phaseSegsRemaining -= 1;

      if (activePhase === 'cave') {
        return { theme: 'cave', isTurn: false, isBlitzZone: false, isCave: true };
      }
      if (activePhase === 'bridge') {
        return { theme: 'bridge', isTurn: false, isBlitzZone: false, isCave: false };
      }
      return {
        theme: runRand() < 0.36 ? 'arch' : 'stone',
        isTurn: false,
        isBlitzZone: false,
        isCave: false,
      };
    }

    function spawnCollectibleLine(
      segGroup: THREE.Group,
      list: CollectibleEntity[],
      disposables: (() => void)[],
      sFrom: number,
      sTo: number,
      laneIdx: number,
      baseY: number,
      arcJump = false,
      includeEndIdolOrPowerup = false,
    ) {
      const count = 3;
      for (let c = 0; c < count; c++) {
        const frac = c / (count - 1);
        const sLocal = sFrom + (sTo - sFrom) * frac;
        const y = baseY + (arcJump ? Math.sin(frac * Math.PI) * 1.45 : 0);
        let kind: CollectibleKind = 'coin';
        if (includeEndIdolOrPowerup && c === count - 1) {
          const r = runRand();
          if (r < 0.48) kind = 'idol';
          else if (r < 0.66) kind = 'shield';
          else if (r < 0.84) kind = 'magnet';
          else kind = 'whip';
        }
        const laneX = LANE_POS[laneIdx + 1];
        const built = createRelicMesh3D(mats, kind);
        built.group.position.set(laneX, y, -sLocal);
        segGroup.add(built.group);
        disposables.push(built.dispose);
        list.push({
          id: nextCollectibleId++,
          kind,
          sLocal,
          laneX,
          y,
          mesh: built.group,
          collected: false,
          dispose: built.dispose,
        });
      }
    }

    function spawnSegment(): TrackSegment {
      const idx = nextSegIndex++;
      const dir = cursorDir;
      const startX = cursorX;
      const startZ = cursorZ;
      const startS = cursorStartS;

      const wasTurnBreather = postTurnBreather > 0;
      if (postTurnBreather > 0) postTurnBreather -= 1;

      const { theme, isTurn, isBlitzZone, isCave } = determineTheme(idx, startS);
      const isBridge = theme === 'bridge';

      const group = new THREE.Group();
      group.position.set(startX, 0, startZ);
      group.rotation.y = DIR_YAW[dir];

      const obstacles: ObstacleEntity[] = [];
      const collectibles: CollectibleEntity[] = [];
      const flames: THREE.Mesh[] = [];
      const collapsiblePlanks: CollapsiblePlank[] = [];
      const critters: FlyingCritter[] = [];
      const disposables: (() => void)[] = [];

      let turnLeftOpen = false;
      let turnRightOpen = false;

      // Cave Mouth Exit Portal when stepping back out into sunlit pine forest!
      if (prevSegWasCave && !isCave) {
        const exitPortal = createCavePortal3D(mats, TRACK_W, idx + 11);
        exitPortal.group.position.set(0, 0, 0.25);
        exitPortal.group.rotation.y = Math.PI;
        group.add(exitPortal.group);
        disposables.push(exitPortal.dispose);
      }

      // Full-width gorge cliff retaining wall & bridgehead abutment at transitions (top buried below all floor layers!)
      if ((prevSegWasBridge && !isBridge) || (!prevSegWasBridge && isBridge)) {
        const abutment = new THREE.Mesh(sharedGeos.bridgeAbutment, mats.mossStoneMat);
        abutment.position.set(0, -3.55, 0);
        abutment.receiveShadow = true;
        const cliffWall = new THREE.Mesh(sharedGeos.gorgeCliffWall, mats.caveRockMat);
        cliffWall.position.set(0, -3.82, isBridge ? -0.9 : 0.9);
        cliffWall.receiveShadow = true;
        group.add(abutment, cliffWall);
      }

      if (isTurn) {
        lastTurnSegIndex = idx;
        postTurnBreather = 1;
        turnLeftOpen = theme === 'turn-left' || theme === 'turn-fork';
        turnRightOpen = theme === 'turn-right' || theme === 'turn-fork';

        // Exact abutting entry road (0..-1.4) + centered crossroads plaza (-1.4..-12.6) — ZERO overlap / gaps!
        const entryRoad = new THREE.Mesh(sharedGeos.turnEntryRoad, mats.roadStoneMat);
        entryRoad.position.set(0, -0.35, -0.7);
        entryRoad.receiveShadow = true;
        group.add(entryRoad);

        const floor = new THREE.Mesh(sharedGeos.turnFloor, mats.mossStoneMat);
        floor.position.set(0, -0.368, -7.0); // top at -0.018m so outgoing road (+0.000m) never Z-fights!
        floor.receiveShadow = true;
        group.add(floor);

        // Short side entry curb wings bridging straight road curbs straight into corner walls (zero overlap at z=0)
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(sharedGeos.turnCurbWing, mats.mossStoneMat);
          wing.position.set(side * (TRACK_W * 0.5 + 0.28), -0.12, -1.475);
          wing.receiveShadow = true;
          group.add(wing);
        }

        // Realistic Stone Bastion Dead-End Wall with Mounted Directional Chevron Signpost!
        const bastion = createTurnBastionWall3D(mats, TRACK_W, turnLeftOpen, turnRightOpen);
        bastion.group.position.set(0, 0, -(SEG_LEN - 1.35));
        group.add(bastion.group);
        disposables.push(bastion.dispose);

        for (const tx of [-TRACK_W * 0.52, TRACK_W * 0.52]) {
          const torch = createTorchSconce3D(mats);
          torch.group.position.set(tx, 0, -2.4);
          group.add(torch.group);
          flames.push(torch.flame);
          disposables.push(torch.dispose);
        }

        if (!turnLeftOpen) {
          const lBlock = new THREE.Mesh(sharedGeos.deadWallSide, mats.dryStoneMat);
          lBlock.rotation.y = Math.PI / 2;
          lBlock.position.set(-(TRACK_W * 0.5 + 0.65), 1.5, -7.0);
          lBlock.castShadow = !isSoftwareGl;
          group.add(lBlock);
        }
        if (!turnRightOpen) {
          const rBlock = new THREE.Mesh(sharedGeos.deadWallSide, mats.dryStoneMat);
          rBlock.rotation.y = Math.PI / 2;
          rBlock.position.set(TRACK_W * 0.5 + 0.65, 1.5, -7.0);
          rBlock.castShadow = !isSoftwareGl;
          group.add(rBlock);
        }

        addPineScenery(group, critters, disposables, false, true, false, false, idx);
      } else if (isBridge) {
        const hasBridgeHazard = idx >= 4 && !wasTurnBreather && runRand() < 0.72;
        const intactLane = Math.floor(runRand() * 3) - 1;
        const fullChasm = hasBridgeHazard && runRand() < 0.5;
        let crackSfxAssigned = false;

        // Sagging underside support timber stringers
        for (const sx of [-2.4, 2.4]) {
          const stringer = new THREE.Mesh(sharedGeos.bridgeStringer, mats.darkWoodMat);
          stringer.position.x = sx;
          group.add(stringer);
        }

        for (let p = 0; p < 11; p++) {
          const pz = -0.65 - p * 1.26;
          const sLoc = 0.65 + p * 1.26;
          const isGapRow = hasBridgeHazard && p >= 4 && p <= 6;

          if (isGapRow && !fullChasm) {
            const safePlank = new THREE.Mesh(sharedGeos.bridgeLanePlank, mats.oldWoodMat);
            safePlank.position.set(LANE_POS[intactLane + 1], -0.14, pz);
            safePlank.receiveShadow = true;
            group.add(safePlank);

            for (const deadLane of [-1, 0, 1]) {
              if (deadLane === intactLane) continue;
              const crumb = new THREE.Mesh(sharedGeos.bridgeLanePlank, mats.crackedWoodMat);
              crumb.position.set(LANE_POS[deadLane + 1], -0.15, pz);
              group.add(crumb);
              const assignSfx = !crackSfxAssigned && p === 4;
              if (assignSfx) crackSfxAssigned = true;
              collapsiblePlanks.push({
                mesh: crumb,
                sLocal: sLoc,
                baseY: -0.15,
                falling: false,
                fallVel: 0,
                rotSpeedX: 2.2 + runRand() * 2.4,
                rotSpeedZ: (runRand() - 0.5) * 3.0,
                triggerAheadDist: 11.2,
                playCrackSfx: assignSfx,
              });
            }
            continue;
          }

          if (isGapRow && fullChasm) {
            const crumbDeck = new THREE.Mesh(sharedGeos.bridgePlank, mats.crackedWoodMat);
            crumbDeck.position.set(0, -0.14, pz);
            group.add(crumbDeck);
            const assignSfx = !crackSfxAssigned && p === 4;
            if (assignSfx) crackSfxAssigned = true;
            collapsiblePlanks.push({
              mesh: crumbDeck,
              sLocal: sLoc,
              baseY: -0.14,
              falling: false,
              fallVel: 0,
              rotSpeedX: 2.6 + runRand() * 2.2,
              rotSpeedZ: (runRand() - 0.5) * 2.2,
              triggerAheadDist: 11.8,
              playCrackSfx: assignSfx,
            });
            continue;
          }

          const plank = new THREE.Mesh(sharedGeos.bridgePlank, mats.oldWoodMat);
          const tiltY = (p % 2 === 0 ? 1 : -1) * 0.015;
          plank.position.set((runRand() - 0.5) * 0.08, -0.14 + (p % 2) * 0.025, pz);
          plank.rotation.y = tiltY;
          plank.receiveShadow = true;
          group.add(plank);
          collapsiblePlanks.push({
            mesh: plank,
            sLocal: sLoc,
            baseY: plank.position.y,
            falling: false,
            fallVel: 0,
            rotSpeedX: -2.4 - runRand() * 2.0,
            rotSpeedZ: (runRand() - 0.5) * 2.6,
            triggerAheadDist: -3.2,
            playCrackSfx: false,
          });
        }

        // Notched timber posts with rope lashings + real catenary sagging braided hemp cables!
        for (const sideX of [-TRACK_W * 0.48, TRACK_W * 0.48]) {
          for (const rz of [-0.4, -7.0, -13.6]) {
            const post = new THREE.Mesh(sharedGeos.bridgeRailPost, mats.darkWoodMat);
            post.position.set(sideX, 0.72, rz);
            post.castShadow = !isSoftwareGl;
            const collar = new THREE.Mesh(sharedGeos.bridgePostCollar, mats.ropeMat);
            collar.position.set(sideX, 1.44, rz);
            collar.rotation.x = Math.PI / 2;
            group.add(post, collar);
          }
          const ropeTop = new THREE.Mesh(sharedGeos.bridgeRopeTop, mats.ropeMat);
          ropeTop.position.x = sideX;
          const ropeMid = new THREE.Mesh(sharedGeos.bridgeRopeMid, mats.ropeMat);
          ropeMid.position.x = sideX;
          group.add(ropeTop, ropeMid);
        }

        if (hasBridgeHazard) {
          const gapWarnGeo = new THREE.BoxGeometry(TRACK_W - 1.2, 0.06, 0.42);
          const gapWarn = new THREE.Mesh(gapWarnGeo, mats.warningGlyphMat);
          gapWarn.position.set(0, 0.03, -4.4);
          group.add(gapWarn);
          disposables.push(() => gapWarnGeo.dispose());

          obstacles.push({
            id: nextObstacleId++,
            kind: 'broken-bridge',
            sLocal: 6.9,
            lanes: fullChasm ? [-1, 0, 1] : [-1, 0, 1].filter((l) => l !== intactLane),
            mesh: new THREE.Group(),
            swingPhase: 0,
            triggeredSpike: false,
            spikeExt: 0,
            hit: false,
            nearMissed: false,
            dispose: () => {},
          });

          spawnCollectibleLine(
            group,
            collectibles,
            disposables,
            4.2,
            9.6,
            fullChasm ? 0 : intactLane,
            fullChasm ? 1.55 : 0.9,
            fullChasm,
            true,
          );
        } else {
          spawnCollectibleLine(group, collectibles, disposables, 3, 11, Math.floor(runRand() * 3) - 1, 0.9);
        }

        addPineScenery(group, critters, disposables, true, false, false, false, idx);
      } else {
        // PBR Dry-Stone Causeway OR Organic Vaulted Karst Cavern!
        const road = new THREE.Mesh(
          sharedGeos.stoneRoad,
          isCave ? mats.caveRockMat : mats.roadStoneMat,
        );
        road.position.set(0, -0.35, -SEG_LEN / 2);
        road.receiveShadow = true;
        group.add(road);

        for (const side of [-1, 1]) {
          const curb = new THREE.Mesh(
            sharedGeos.curbWall,
            isCave ? mats.darkStoneMat : mats.mossStoneMat,
          );
          curb.position.set(side * (TRACK_W * 0.5 + 0.28), -0.12, -SEG_LEN / 2);
          curb.castShadow = !isSoftwareGl;
          curb.receiveShadow = true;
          const cap = new THREE.Mesh(sharedGeos.curbCap, mats.dryStoneMat);
          cap.position.set(side * (TRACK_W * 0.5 + 0.28), 0.46, -SEG_LEN / 2);
          group.add(curb, cap);
        }

        if (isCave) {
          // Organic rocky cave entrance mouth when stepping from sunlit forest into cavern!
          if (!prevSegWasCave) {
            const enterPortal = createCavePortal3D(mats, TRACK_W, idx + 3);
            enterPortal.group.position.set(0, 0, -0.2);
            group.add(enterPortal.group);
            disposables.push(enterPortal.dispose);
          }

          // Curved organic vaulted karst limestone tunnel shell (ZERO square boxes!)
          const vault = new THREE.Mesh(
            caveTunnelGeos[idx % caveTunnelGeos.length],
            mats.caveVaultMat,
          );
          vault.receiveShadow = true;
          group.add(vault);

          // Natural rock rib arch framing mid-tunnel
          const rib = new THREE.Mesh(caveRibGeo, mats.caveRockMat);
          rib.position.set(0, 0, -SEG_LEN * 0.5);
          rib.rotation.y = (runRand() - 0.5) * 0.14;
          group.add(rib);

          // Fluted organic limestone stalactites hanging from vault apex
          for (let st = 0; st < 5; st++) {
            const stal = new THREE.Mesh(stalactiteGeo, mats.caveRockMat);
            const sx = (runRand() - 0.5) * (TRACK_W - 0.8);
            const sz = -1.6 - st * 2.75;
            const sc = 0.65 + runRand() * 0.58;
            stal.scale.set(sc, sc, sc);
            stal.position.set(sx, 8.2 - Math.abs(sx) * 0.24 - sc * 0.82, sz);
            group.add(stal);
          }

          // Glowing turquoise crystal geode clusters + cave wall braziers
          const crystalSide = runRand() > 0.5 ? 1 : -1;
          const crystal = createCrystalCluster3D(mats);
          crystal.group.position.set(crystalSide * (TRACK_W * 0.5 + 0.12), 0.45, -3.2 - runRand() * 6.5);
          crystal.group.rotation.z = crystalSide * 0.26;
          group.add(crystal.group);
          disposables.push(crystal.dispose);

          for (const tx of [-TRACK_W * 0.46, TRACK_W * 0.46]) {
            const torch = createTorchSconce3D(mats);
            torch.group.position.set(tx, 0, -7);
            group.add(torch.group);
            flames.push(torch.flame);
            disposables.push(torch.dispose);
          }

          // Swooping cave bats
          const batCount = 2 + Math.floor(runRand() * 2);
          for (let bt = 0; bt < batCount; bt++) {
            const bat = createCaveBat3D(mats, 0.78 + runRand() * 0.3);
            const bx = (runRand() - 0.5) * 4.4;
            const by = 4.5 + runRand() * 2.0;
            const bz = -3 - runRand() * 8;
            bat.group.position.set(bx, by, bz);
            group.add(bat.group);
            disposables.push(bat.dispose);
            critters.push({
              rig: bat,
              kind: 'bat',
              baseX: bx,
              baseY: by,
              baseZ: bz,
              phase: runRand() * Math.PI * 2,
              orbitRx: 1.6 + runRand() * 1.4,
              orbitRz: 1.2 + runRand() * 1.6,
              speed: 2.2 + runRand() * 1.4,
            });
          }
        } else if (theme === 'arch') {
          const arch = createDryStoneArch3D(mats, TRACK_W, !isSoftwareGl);
          arch.group.position.set(0, 0, -7);
          group.add(arch.group);
          disposables.push(arch.dispose);

          const torch = createTorchSconce3D(mats);
          torch.group.position.set((runRand() > 0.5 ? -1 : 1) * (TRACK_W * 0.46), 0, -5.2);
          group.add(torch.group);
          flames.push(torch.flame);
          disposables.push(torch.dispose);
        } else if (runRand() < 0.55) {
          const torch = createTorchSconce3D(mats);
          torch.group.position.set((runRand() > 0.5 ? 1 : -1) * (TRACK_W * 0.48), 0, -7);
          group.add(torch.group);
          flames.push(torch.flame);
          disposables.push(torch.dispose);
        }

        // Obstacle spawning (strictly disabled during 1000m reverse-cam showcase stretch!)
        if (isBlitzZone) {
          const weaveLane = (idx % 2 === 0 ? -1 : 1) * (runRand() > 0.35 ? 1 : 0);
          spawnCollectibleLine(group, collectibles, disposables, 2.2, 11.8, weaveLane, 0.9, false, runRand() < 0.5);
        } else if (idx >= 2 && !wasTurnBreather) {
          const roll = runRand();

          if (roll < 0.29) {
            const subRoll = runRand();
            const fullRow = subRoll > 0.72;
            const singleLane = Math.floor(runRand() * 3) - 1;
            const twoLanes = [-1, 0, 1].filter((l) => l !== singleLane);
            const lanes = fullRow ? [-1, 0, 1] : subRoll < 0.36 ? [singleLane] : twoLanes;

            if (fullRow) {
              const built = createFloorSpikeTrap3D(mats, 6.8);
              built.group.position.set(0, 0, -7.2);
              group.add(built.group);
              disposables.push(built.dispose);
              obstacles.push({
                id: nextObstacleId++,
                kind: 'floor-spikes',
                sLocal: 7.2,
                lanes,
                mesh: built.group,
                spikeRig: built,
                swingPhase: 0,
                triggeredSpike: false,
                spikeExt: 0,
                hit: false,
                nearMissed: false,
                dispose: built.dispose,
              });
              spawnCollectibleLine(group, collectibles, disposables, 5.4, 9.0, 0, 1.72, true, true);
            } else {
              for (const lane of lanes) {
                const built = createFloorSpikeTrap3D(mats, 1.98);
                built.group.position.set(LANE_POS[lane + 1], 0, -7.2);
                group.add(built.group);
                disposables.push(built.dispose);
                obstacles.push({
                  id: nextObstacleId++,
                  kind: 'floor-spikes',
                  sLocal: 7.2,
                  lanes: [lane],
                  mesh: built.group,
                  spikeRig: built,
                  swingPhase: 0,
                  triggeredSpike: false,
                  spikeExt: 0,
                  hit: false,
                  nearMissed: false,
                  dispose: built.dispose,
                });
              }
              const safeLane = [-1, 0, 1].find((l) => !lanes.includes(l)) ?? 0;
              spawnCollectibleLine(group, collectibles, disposables, 3.2, 10.8, safeLane, 0.9, false, runRand() < 0.45);
            }
          } else if (roll < 0.49) {
            const built = createOverheadLogGate3D(mats, TRACK_W);
            built.group.position.set(0, 0, -7.4);
            group.add(built.group);
            disposables.push(built.dispose);
            obstacles.push({
              id: nextObstacleId++,
              kind: 'overhead-log',
              sLocal: 7.4,
              lanes: [-1, 0, 1],
              mesh: built.group,
              swingPhase: 0,
              triggeredSpike: false,
              spikeExt: 1,
              hit: false,
              nearMissed: false,
              dispose: built.dispose,
            });
            spawnCollectibleLine(group, collectibles, disposables, 4.2, 10.5, Math.floor(runRand() * 3) - 1, 0.42);
          } else if (roll < 0.67) {
            const built = createSwingingBladeLog3D(mats);
            built.group.position.set(0, 0, -7.2);
            group.add(built.group);
            disposables.push(built.dispose);
            obstacles.push({
              id: nextObstacleId++,
              kind: 'swinging-mace',
              sLocal: 7.2,
              lanes: [0],
              mesh: built.group,
              pendulumPivot: built.pendulumPivot,
              swingPhase: runRand() * Math.PI * 2,
              triggeredSpike: false,
              spikeExt: 1,
              hit: false,
              nearMissed: false,
              dispose: built.dispose,
            });
            spawnCollectibleLine(group, collectibles, disposables, 3.2, 10.8, runRand() < 0.5 ? -1 : 1, 0.48, false, true);
          } else if (roll < 0.88) {
            const openLane = Math.floor(runRand() * 3) - 1;
            const twoWide = runRand() < 0.46;
            const blocked = twoWide
              ? [-1, 0, 1].filter((l) => l !== openLane)
              : [Math.floor(runRand() * 3) - 1];
            for (const bLane of blocked) {
              const wall = createRuinedBarricade3D(mats, isCave, idx * 13 + bLane + 5, !isSoftwareGl);
              wall.group.position.set(LANE_POS[bLane + 1], 0, -7.2);
              group.add(wall.group);
              disposables.push(wall.dispose);
              obstacles.push({
                id: nextObstacleId++,
                kind: 'stone-barricade',
                sLocal: 7.2,
                lanes: [bLane],
                mesh: wall.group,
                swingPhase: 0,
                triggeredSpike: false,
                spikeExt: 1,
                hit: false,
                nearMissed: false,
                dispose: wall.dispose,
              });
            }
            const safe = [-1, 0, 1].find((l) => !blocked.includes(l)) ?? 0;
            spawnCollectibleLine(group, collectibles, disposables, 3.4, 10.6, safe, 0.9, false, twoWide);
          } else {
            spawnCollectibleLine(group, collectibles, disposables, 2.5, 11.5, Math.floor(runRand() * 3) - 1, 0.9);
          }
        } else {
          spawnCollectibleLine(group, collectibles, disposables, 3.0, 11.0, Math.floor(runRand() * 3) - 1, 0.9);
        }

        addPineScenery(group, critters, disposables, false, false, isCave, wasTurnBreather, idx);
      }

      prevSegWasCave = isCave;
      prevSegWasBridge = isBridge;

      scene.add(group);

      if (isTurn) {
        const turnDelta = turnRightOpen ? 1 : 3;
        const nextDir = (dir + turnDelta) & 3;
        const centerX = startX + DIR_FWD_X[dir] * (SEG_LEN * 0.5);
        const centerZ = startZ + DIR_FWD_Z[dir] * (SEG_LEN * 0.5);
        cursorDir = nextDir;
        cursorX = centerX + DIR_FWD_X[nextDir] * (TRACK_W * 0.5);
        cursorZ = centerZ + DIR_FWD_Z[nextDir] * (TRACK_W * 0.5);
      } else {
        cursorX = startX + DIR_FWD_X[dir] * SEG_LEN;
        cursorZ = startZ + DIR_FWD_Z[dir] * SEG_LEN;
      }
      const segLen = isTurn ? TURN_S_LEN : SEG_LEN;
      cursorStartS += segLen;

      return {
        index: idx,
        startS,
        dir,
        originX: startX,
        originZ: startZ,
        theme,
        isTurn,
        turnLeftOpen,
        turnRightOpen,
        isBlitzZone,
        isCave,
        segLen,
        group,
        obstacles,
        collectibles,
        flames,
        collapsiblePlanks,
        critters,
        disposables,
      };
    }

    function disposeSegment(seg: TrackSegment) {
      scene.remove(seg.group);
      seg.obstacles.forEach((o) => o.dispose());
      seg.collectibles.forEach((c) => c.dispose());
      seg.disposables.forEach((fn) => fn());
    }

    for (let i = 0; i < 16; i++) {
      segments.push(spawnSegment());
    }

    // Player & chase physics state
    let curSegArrayIdx = 0;
    let sAlongSeg = 2.0;
    let totalDistance = 0;
    let currentLane: -1 | 0 | 1 = 0;
    let laneX = 0;
    let prevLaneX = 0;
    let baseSpeed = 14.5;
    let speedMultiplier = 1;
    let speedSurgeLevel = 0;
    let nextTriggerMilestoneM = SHOWCASE_INTERVAL_M;
    let showcaseTimer = 0;
    let reverseBlend = 0; // 0 = forward chase cam, 1 = full front rear-facing boulder cam

    let yOffset = 0;
    let yVel = 0;
    let isJumping = false;
    let slideTimer = 0;
    let jumpBufferTimer = 0;
    let slideBufferTimer = 0;
    let stumbleTimer = 0;
    let boulderDist = 13.8;
    let boulderSpin = 0;
    let thudTimer = 0;

    let shieldTimer = 0;
    let magnetTimer = 0;
    let whipTimer = 0;

    let score = 0;
    let relics = 0;
    let idols = 0;
    let combo = 1;
    let comboDecayTimer = 0;
    let maxCombo = 1;
    let nearMisses = 0;
    let turnsMastered = 0;

    let queuedTurn: -1 | 1 | null = null;
    let lastBanner: string | null = '¡Coge el Ídolo y CORRE!';
    let bannerTimer = 2.2;
    let lastEffectiveCam: EffectiveCamAngle = 'chase-temple';
    let reverseGraceTimer = 0;
    let hudSyncTimer = 0;
    let shadowTick = 0;
    let camYaw = DIR_YAW[0];
    let camInit = false;

    const outdoorBg = new THREE.Color(0x6e856d);
    const caveBg = new THREE.Color(0x0b0f17);

    const getSampledWorldPos = (targetTotalS: number, lateralX: number, out: THREE.Vector3) => {
      for (const seg of segments) {
        if (targetTotalS >= seg.startS - 0.5 && targetTotalS <= seg.startS + seg.segLen + 0.5) {
          const sLoc = Math.max(0, Math.min(seg.segLen, targetTotalS - seg.startS));
          out.set(
            seg.originX + DIR_FWD_X[seg.dir] * sLoc + DIR_RIGHT_X[seg.dir] * lateralX,
            0,
            seg.originZ + DIR_FWD_Z[seg.dir] * sLoc + DIR_RIGHT_Z[seg.dir] * lateralX,
          );
          return seg;
        }
      }
      const first = segments[0];
      if (first) {
        out.set(
          first.originX + DIR_RIGHT_X[first.dir] * lateralX,
          0,
          first.originZ + DIR_RIGHT_Z[first.dir] * lateralX,
        );
      }
      return first;
    };

    const determineAutoCamAngle = (seg: TrackSegment | undefined): EffectiveCamAngle => {
      if (showcaseTimer > 0) return 'reverse-boulder';
      if (!seg) return 'chase-temple';
      if (seg.theme === 'bridge') return 'side-bridge';
      return 'chase-temple';
    };

    const isScreenMirrored = () => {
      const curSeg = segments[curSegArrayIdx];
      const eff = camLockRef.current === 'auto' ? determineAutoCamAngle(curSeg) : camLockRef.current;
      return eff === 'reverse-boulder' || reverseBlend > 0.5;
    };

    const handleHorizontalInput = (dirInput: -1 | 1) => {
      if (statusRef.current !== 'running') return;
      const curSeg = segments[curSegArrayIdx];
      const upcomingSeg = segments[curSegArrayIdx + 1];
      const turnSeg = curSeg?.isTurn ? curSeg : upcomingSeg?.isTurn ? upcomingSeg : null;

      const distToTurn = curSeg?.isTurn
        ? Math.max(0, SEG_LEN * 0.5 - sAlongSeg)
        : upcomingSeg?.isTurn
          ? SEG_LEN - sAlongSeg + SEG_LEN * 0.5
          : 999;

      // Queue turn nicely (only block lane switch once close to turn junction!)
      if (turnSeg && distToTurn <= 12.0) {
        const isOpen =
          (dirInput === -1 && turnSeg.turnLeftOpen) || (dirInput === 1 && turnSeg.turnRightOpen);
        if (isOpen || distToTurn <= 8.5) {
          queuedTurn = dirInput;
          sfx.tap();
          return;
        }
      }

      const trackDelta = isScreenMirrored() ? (-dirInput as -1 | 1) : dirInput;
      const next = Math.max(-1, Math.min(1, currentLane + trackDelta)) as -1 | 0 | 1;
      if (next !== currentLane) {
        currentLane = next;
        sfx.tap();
      }
    };

    const executeJump = () => {
      isJumping = true;
      slideTimer = 0;
      slideBufferTimer = 0;
      yVel = 12.8 + speedSurgeLevel * 1.45;
      sfx.templeJump();
    };

    const handleJumpInput = () => {
      if (statusRef.current !== 'running') return;
      if (!isJumping && yOffset <= 0.08) {
        executeJump();
      } else {
        jumpBufferTimer = 0.16;
      }
    };

    const handleSlideInput = () => {
      if (statusRef.current !== 'running') return;
      if (isJumping && yOffset > 0.25) {
        yVel = -28 - speedSurgeLevel * 4;
        slideBufferTimer = 0.25;
      }
      slideTimer = 0.68;
      sfx.templeSlide();
    };

    const handleCycleCamera = () => {
      const order: CameraAngleMode[] = [
        'auto',
        'chase-temple',
        'reverse-boulder',
        'side-bridge',
        'hero-overhead',
      ];
      camLockRef.current = order[(order.indexOf(camLockRef.current) + 1) % order.length];
      sfx.tap();
    };

    inputActionsRef.current = {
      moveHorizontal: handleHorizontalInput,
      jump: handleJumpInput,
      slide: handleSlideInput,
      cycleCamera: handleCycleCamera,
    };

    const endRun = (reason: PineTempleRunSummary['reason']) => {
      if (statusRef.current === 'ended') return;
      statusRef.current = 'ended';
      setRunStatus('ended');
      sfx.templeCrush();
      void submitRunResult({
        distanceM: Math.round(totalDistance),
        score: Math.round(score),
        relics,
        idols,
        maxCombo,
        nearMisses,
        turnsMastered,
        reason,
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'p') {
        e.preventDefault();
        if (statusRef.current === 'running') setRunStatus('paused');
        else if (statusRef.current === 'paused') setRunStatus('running');
        return;
      }
      if (statusRef.current !== 'running') return;
      if (k === 'a' || e.key === 'ArrowLeft') {
        e.preventDefault();
        handleHorizontalInput(-1);
      } else if (k === 'd' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleHorizontalInput(1);
      } else if (k === 'w' || e.key === 'ArrowUp' || e.key === ' ') {
        e.preventDefault();
        handleJumpInput();
      } else if (k === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        handleSlideInput();
      } else if (k === 'c') {
        e.preventDefault();
        handleCycleCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let touchStartX = 0;
    let touchStartY = 0;
    let touchHandled = false;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchHandled = false;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      if (e.cancelable) e.preventDefault();
      if (touchHandled || statusRef.current !== 'running') return;
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;
      if (Math.hypot(dx, dy) < 20) return;
      touchHandled = true;
      if (Math.abs(dx) > Math.abs(dy)) handleHorizontalInput(dx < 0 ? -1 : 1);
      else if (dy < 0) handleJumpInput();
      else handleSlideInput();
    };
    const onTouchEnd = () => {
      touchHandled = false;
    };
    const domElem = renderer.domElement;
    domElem.style.touchAction = 'none';
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    // Main loop
    let frameId = 0;
    const clock = new THREE.Clock();
    let elapsed = 0;

    const tick = () => {
      if (disposed) return;
      const rawDt = clock.getDelta();
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (statusRef.current === 'running') {
        elapsed += dt;

        // Scroll gorge water normal ripples smoothly
        mats.waterNormalTex.offset.y -= dt * 0.45;
        mats.waterNormalTex.offset.x += dt * 0.08;

        // Trigger dramatic 1000m Reverse-Camera Boulder Showcase!
        if (totalDistance >= nextTriggerMilestoneM && showcaseTimer <= 0) {
          const hitM = nextTriggerMilestoneM;
          nextTriggerMilestoneM += SHOWCASE_INTERVAL_M;
          showcaseTimer = SHOWCASE_DURATION_S;
          lastBanner = `¡${hitM.toLocaleString('es-ES')} m! ¡La roca sigue detrás! — Tramo libre`;
          bannerTimer = SHOWCASE_DURATION_S;
          sfx.templeTurn();
        }

        // Handle active 1000m showcase timer & speed surge on return!
        if (showcaseTimer > 0) {
          const prevT = showcaseTimer;
          showcaseTimer = Math.max(0, showcaseTimer - dt);
          if (prevT > 0 && showcaseTimer === 0) {
            speedSurgeLevel += 1;
            reverseGraceTimer = 0.85;
            lastBanner = `¡VELOCIDAD x${speedSurgeLevel + 1}! ¡Vuelven las trampas más rápido!`;
            bannerTimer = 2.4;
            sfx.templeIdol();
          }
        }

        // Speed scales steadily + noticeable exhilarating surge after every 1000m showcase!
        baseSpeed = Math.min(
          44.0,
          14.5 + totalDistance * 0.0085 + speedSurgeLevel * SHOWCASE_SPEED_BOOST_MPS,
        );
        speedMultiplier =
          (whipTimer > 0 && showcaseTimer <= 0 ? 1.32 : 1.0) * (stumbleTimer > 0 ? 0.72 : 1.0);
        const speed = baseSpeed * speedMultiplier;

        const stepDist = speed * dt;
        sAlongSeg += stepDist;
        totalDistance += stepDist;
        score += stepDist * (1 + (combo - 1) * 0.15 + speedSurgeLevel * 0.25);

        if (shieldTimer > 0) shieldTimer = Math.max(0, shieldTimer - dt);
        if (magnetTimer > 0) magnetTimer = Math.max(0, magnetTimer - dt);
        if (whipTimer > 0) whipTimer = Math.max(0, whipTimer - dt);
        if (stumbleTimer > 0) stumbleTimer = Math.max(0, stumbleTimer - dt);
        if (jumpBufferTimer > 0) jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);
        if (slideBufferTimer > 0) slideBufferTimer = Math.max(0, slideBufferTimer - dt);
        if (bannerTimer > 0) {
          bannerTimer = Math.max(0, bannerTimer - dt);
          if (bannerTimer <= 0) lastBanner = null;
        }
        if (combo > 1) {
          comboDecayTimer -= dt;
          if (comboDecayTimer <= 0) combo = 1;
        }

        // During the 1000m showcase, bring boulder dramatically closer behind the explorer!
        const targetGap =
          showcaseTimer > 0
            ? 8.8
            : whipTimer > 0
              ? 17.5
              : stumbleTimer > 0
                ? 8.2
                : 13.8;
        boulderDist = THREE.MathUtils.damp(
          boulderDist,
          targetGap,
          showcaseTimer > 0 ? 4.5 : stumbleTimer > 0 ? 6.5 : 0.8,
          dt,
        );

        thudTimer -= dt * (speed / 14);
        if (thudTimer <= 0) {
          thudTimer = boulderDist < 9.5 ? 0.38 : 0.72;
          sfx.boulderThud();
        }

        const targetLaneX = LANE_POS[currentLane + 1];
        prevLaneX = laneX;
        laneX = THREE.MathUtils.damp(laneX, targetLaneX, 16 + speedSurgeLevel * 1.5, dt);
        const laneLean = THREE.MathUtils.clamp((laneX - prevLaneX) / Math.max(0.001, dt * 8), -1, 1);

        // Jump & Slide physics (snappier arc scaled to speedSurgeLevel so high-speed jumps feel crisp!)
        const gravity = 34.5 + speedSurgeLevel * 7.2;
        if (isJumping || yOffset > 0) {
          yOffset += yVel * dt;
          yVel -= gravity * dt;
          if (yOffset <= 0) {
            yOffset = 0;
            yVel = 0;
            isJumping = false;
            if (jumpBufferTimer > 0) {
              jumpBufferTimer = 0;
              executeJump();
            } else if (slideBufferTimer > 0) {
              slideTimer = Math.max(slideTimer, 0.56);
              slideBufferTimer = 0;
            }
          }
        }
        if (slideTimer > 0) slideTimer = Math.max(0, slideTimer - dt);

        // Segment Advance & 90° Corner Turns
        let curSeg = segments[curSegArrayIdx];
        if (curSeg) {
          if (curSeg.isTurn) {
            if (sAlongSeg >= TURN_S_LEN && queuedTurn !== null) {
              const valid =
                (queuedTurn === -1 && curSeg.turnLeftOpen) ||
                (queuedTurn === 1 && curSeg.turnRightOpen);
              if (valid) {
                const chosenBranchDelta = queuedTurn === 1 ? 1 : 3;
                const nextSeg = segments[curSegArrayIdx + 1];
                if (nextSeg) {
                  const centerX = curSeg.originX + DIR_FWD_X[curSeg.dir] * (SEG_LEN * 0.5);
                  const centerZ = curSeg.originZ + DIR_FWD_Z[curSeg.dir] * (SEG_LEN * 0.5);
                  const newDir = (curSeg.dir + chosenBranchDelta) & 3;
                  if (newDir !== nextSeg.dir) {
                    let reCursorX = centerX + DIR_FWD_X[newDir] * (TRACK_W * 0.5);
                    let reCursorZ = centerZ + DIR_FWD_Z[newDir] * (TRACK_W * 0.5);
                    let reDir = newDir;
                    for (let rIdx = curSegArrayIdx + 1; rIdx < segments.length; rIdx++) {
                      const rs = segments[rIdx];
                      rs.dir = reDir;
                      rs.originX = reCursorX;
                      rs.originZ = reCursorZ;
                      rs.group.position.set(reCursorX, 0, reCursorZ);
                      rs.group.rotation.y = DIR_YAW[reDir];
                      if (rs.isTurn) {
                        const tDelta = rs.turnRightOpen ? 1 : 3;
                        const cX = reCursorX + DIR_FWD_X[reDir] * (SEG_LEN * 0.5);
                        const cZ = reCursorZ + DIR_FWD_Z[reDir] * (SEG_LEN * 0.5);
                        reDir = (reDir + tDelta) & 3;
                        reCursorX = cX + DIR_FWD_X[reDir] * (TRACK_W * 0.5);
                        reCursorZ = cZ + DIR_FWD_Z[reDir] * (TRACK_W * 0.5);
                      } else {
                        reCursorX += DIR_FWD_X[reDir] * SEG_LEN;
                        reCursorZ += DIR_FWD_Z[reDir] * SEG_LEN;
                      }
                    }
                    cursorX = reCursorX;
                    cursorZ = reCursorZ;
                    cursorDir = reDir;
                  }
                  curSegArrayIdx += 1;
                  sAlongSeg = Math.max(0, sAlongSeg - TURN_S_LEN);
                  currentLane = 0;
                  laneX = 0;
                  queuedTurn = null;
                  turnsMastered += 1;
                  combo = Math.min(12, combo + 1);
                  comboDecayTimer = 4.5;
                  maxCombo = Math.max(maxCombo, combo);
                  sfx.templeTurn();
                }
              } else {
                endRun('wall');
              }
            } else if (sAlongSeg >= 11.6) {
              endRun('wall');
            }
          } else if (sAlongSeg >= SEG_LEN) {
            sAlongSeg -= SEG_LEN;
            curSegArrayIdx += 1;
          }
        }

        // Recycle old segments & spawn ahead
        while (curSegArrayIdx > 4) {
          const oldSeg = segments.shift();
          if (oldSeg) disposeSegment(oldSeg);
          curSegArrayIdx -= 1;
          segments.push(spawnSegment());
        }
        while (segments.length - curSegArrayIdx < 13) {
          segments.push(spawnSegment());
        }

        curSeg = segments[curSegArrayIdx];
        if (curSeg) {
          totalDistance = curSeg.startS + sAlongSeg;
        }

        if (curSeg && statusRef.current === 'running') {
          const runnerX = curSeg.originX + DIR_FWD_X[curSeg.dir] * sAlongSeg + DIR_RIGHT_X[curSeg.dir] * laneX;
          const runnerZ = curSeg.originZ + DIR_FWD_Z[curSeg.dir] * sAlongSeg + DIR_RIGHT_Z[curSeg.dir] * laneX;
          _vRunnerPos.set(runnerX, yOffset, runnerZ);

          runnerRig.group.position.copy(_vRunnerPos);
          runnerRig.group.rotation.y = DIR_YAW[curSeg.dir];
          runnerRig.updatePose({
            t: elapsed,
            speed,
            yOffset,
            isJumping,
            isSliding: slideTimer > 0,
            laneLean,
            stumbleFlash: stumbleTimer,
            hasShield: shieldTimer > 0,
            hasWhipBurst: whipTimer > 0,
          });

          // Keep Sky Dome, Horizon Floor & Sun/Torch/Motes locked around Explorer!
          skyDome.mesh.position.set(runnerX, 0, runnerZ);
          horizonFloor.position.set(runnerX, -6.9, runnerZ);
          sun.position.set(runnerX + 18, 30, runnerZ - 14);
          sun.target.position.copy(_vRunnerPos);
          sun.target.updateMatrixWorld();

          torchLight.position.set(
            runnerX + DIR_RIGHT_X[curSeg.dir] * 0.6,
            yOffset + 1.9,
            runnerZ + DIR_RIGHT_Z[curSeg.dir] * 0.6,
          );
          torchLight.intensity = (curSeg.isCave ? 4.2 : 2.6) + Math.sin(elapsed * 22) * 0.3;

          motePoints.position.set(runnerX, 0, runnerZ);
          motePoints.rotation.y = elapsed * 0.08;

          // Position & spin giant granite boulder along track behind player
          const bSeg = getSampledWorldPos(Math.max(0, totalDistance - boulderDist), laneX * 0.35, _vBoulderPos);
          boulderRig.group.position.set(_vBoulderPos.x, Math.abs(Math.sin(elapsed * 16)) * 0.09, _vBoulderPos.z);
          if (bSeg) boulderRig.group.rotation.y = DIR_YAW[bSeg.dir];
          boulderSpin -= (speed * dt) / boulderRig.radius;
          boulderRig.coreSpinGroup.rotation.x = boulderSpin;
          boulderRig.dustRing.rotation.z = elapsed * 5.4;
          boulderFillLight.position.set(_vBoulderPos.x, 4.0, _vBoulderPos.z);

          // Determine camera mode (1000m auto-showcase takes priority cleanly!)
          const chosenMode: EffectiveCamAngle =
            showcaseTimer > 0
              ? 'reverse-boulder'
              : camLockRef.current === 'auto'
                ? determineAutoCamAngle(curSeg)
                : camLockRef.current;

          if (chosenMode !== lastEffectiveCam) {
            const wasReverse = lastEffectiveCam === 'reverse-boulder';
            lastEffectiveCam = chosenMode;
            if (chosenMode === 'reverse-boulder' && showcaseTimer <= 0) {
              lastBanner = '¡FUGA FRONTAL! Sin pinchos delante · ¡Esquiva para reliquias!';
              bannerTimer = 2.4;
            } else if (chosenMode !== 'reverse-boulder') {
              if (wasReverse && showcaseTimer <= 0) {
                reverseGraceTimer = Math.max(reverseGraceTimer, 1.4);
                lastBanner = 'Cámara trasera · ¡Vuelven las trampas!';
                bannerTimer = 2.0;
              } else if (chosenMode === 'side-bridge') {
                lastBanner = '¡Puente colgante! Salta las tablas agrietadas';
                bannerTimer = 1.9;
              } else if (curSeg.isCave) {
                lastBanner = 'Cueva del Pinar · ¡Cuidado con murciélagos y pinchos!';
                bannerTimer = 2.0;
              }
            }
          }

          if (chosenMode === 'reverse-boulder') {
            reverseGraceTimer = Math.max(reverseGraceTimer, 0.9);
          } else if (reverseGraceTimer > 0) {
            reverseGraceTimer = Math.max(0, reverseGraceTimer - dt);
          }
          const hideHazardsForCamera = chosenMode === 'reverse-boulder' || reverseGraceTimer > 0;

          // Smooth daylight / cavern atmosphere transitions (sky dome + fog + light contrast!)
          const targetCaveMix = curSeg.isCave ? 1.0 : 0.0;
          skyDome.uniforms.uCaveMix.value = THREE.MathUtils.damp(
            skyDome.uniforms.uCaveMix.value,
            targetCaveMix,
            3.5,
            dt,
          );
          if (scene.background instanceof THREE.Color) {
            scene.background.lerp(curSeg.isCave ? caveBg : outdoorBg, Math.min(1, dt * 3.5));
            if (scene.fog instanceof THREE.FogExp2) {
              scene.fog.color.copy(scene.background);
              scene.fog.density = THREE.MathUtils.damp(
                scene.fog.density,
                curSeg.isCave ? 0.015 : 0.0105,
                4,
                dt,
              );
            }
          }
          sun.intensity = THREE.MathUtils.damp(sun.intensity, curSeg.isCave ? 0.65 : 2.25, 3.5, dt);
          hemi.intensity = THREE.MathUtils.damp(hemi.intensity, curSeg.isCave ? 0.58 : 0.94, 3.5, dt);

          // Animate nearby obstacles, planks, critters, flames & collectibles
          for (
            let sIdx = Math.max(0, curSegArrayIdx - 1);
            sIdx <= Math.min(segments.length - 1, curSegArrayIdx + 3);
            sIdx++
          ) {
            const seg = segments[sIdx];
            for (const fl of seg.flames) {
              const fScale = 0.85 + Math.sin(elapsed * 19 + seg.index) * 0.2;
              fl.scale.set(fScale, fScale * 1.15, fScale);
            }

            for (const cr of seg.critters) {
              cr.rig.updateFlight(elapsed, cr.phase);
              const tAng = elapsed * cr.speed + cr.phase;
              const ox = Math.cos(tAng) * cr.orbitRx;
              const oz = Math.sin(tAng) * cr.orbitRz;
              const oy = Math.sin(tAng * 1.7) * (cr.kind === 'bat' ? 0.55 : 0.9);
              cr.rig.group.position.set(cr.baseX + ox, cr.baseY + oy, cr.baseZ + oz);
              cr.rig.group.rotation.y = Math.atan2(-Math.sin(tAng) * cr.orbitRx, Math.cos(tAng) * cr.orbitRz);
            }

            for (const pl of seg.collapsiblePlanks) {
              const plGlobalS = seg.startS + pl.sLocal;
              const dAhead = plGlobalS - totalDistance;
              if (!pl.falling && dAhead <= pl.triggerAheadDist && !(hideHazardsForCamera && pl.triggerAheadDist > 0)) {
                pl.falling = true;
                pl.fallVel = 0.6;
                if (pl.playCrackSfx) sfx.mineBreak();
              }
              if (pl.falling) {
                pl.fallVel += 22.0 * dt;
                pl.mesh.position.y -= pl.fallVel * dt;
                pl.mesh.rotation.x += pl.rotSpeedX * dt;
                pl.mesh.rotation.z += pl.rotSpeedZ * dt;
              } else if (pl.triggerAheadDist > 0 && dAhead <= pl.triggerAheadDist + 7.5 && !hideHazardsForCamera) {
                pl.mesh.position.y = pl.baseY + Math.sin(elapsed * 42 + pl.sLocal) * 0.038;
              }
            }

            for (const col of seg.collectibles) {
              if (col.collected) continue;
              col.mesh.rotation.y = elapsed * 2.8 + col.id;
              const colGlobalS = seg.startS + col.sLocal;
              const ds = colGlobalS - totalDistance;
              if (magnetTimer > 0 && Math.abs(ds) < 9.5) {
                col.laneX = THREE.MathUtils.damp(col.laneX, laneX, 15, dt);
                col.y = THREE.MathUtils.damp(col.y, yOffset + 1.0, 15, dt);
                col.mesh.position.set(col.laneX, col.y, -col.sLocal);
              }
              if (Math.abs(ds) < 1.25 && Math.abs(col.laneX - laneX) < 1.22 && Math.abs(col.y - (yOffset + 0.95)) < 1.38) {
                col.collected = true;
                col.mesh.visible = false;
                comboDecayTimer = 4.2;
                if (col.kind === 'coin') {
                  relics += 1;
                  combo = Math.min(12, combo + 1);
                  maxCombo = Math.max(maxCombo, combo);
                  score += 25 * combo;
                  sfx.templeCoin(combo);
                } else if (col.kind === 'idol') {
                  idols += 1;
                  combo = Math.min(12, combo + 2);
                  maxCombo = Math.max(maxCombo, combo);
                  score += 150;
                  sfx.templeIdol();
                  lastBanner = '¡Ídolo Esmeralda (+26 GZC bonus)!';
                  bannerTimer = 1.9;
                } else if (col.kind === 'shield') {
                  shieldTimer = 11;
                  sfx.templeIdol();
                  lastBanner = 'Amuleto Escudo activado';
                  bannerTimer = 1.8;
                } else if (col.kind === 'magnet') {
                  magnetTimer = 9;
                  sfx.templeIdol();
                  lastBanner = 'Imán de Reliquias activo';
                  bannerTimer = 1.8;
                } else if (col.kind === 'whip') {
                  whipTimer = 4.8;
                  sfx.templeIdol();
                  lastBanner = '¡Sprint del Látigo!';
                  bannerTimer = 1.8;
                }
              }
            }

            for (const obs of seg.obstacles) {
              const obsGlobalS = seg.startS + obs.sLocal;
              const distAhead = obsGlobalS - totalDistance;

              if (obs.kind === 'floor-spikes' && obs.spikeRig) {
                if (hideHazardsForCamera) {
                  obs.triggeredSpike = false;
                  obs.spikeExt = THREE.MathUtils.damp(obs.spikeExt, 0, 16, dt);
                  obs.spikeRig.setExtension(obs.spikeExt);
                } else {
                  if (distAhead <= 16.5 + speedSurgeLevel * 3 && !obs.triggeredSpike) {
                    obs.triggeredSpike = true;
                    sfx.spikePop();
                  }
                  obs.spikeExt = THREE.MathUtils.damp(obs.spikeExt, obs.triggeredSpike ? 1.0 : 0, 18, dt);
                  obs.spikeRig.setExtension(obs.spikeExt);
                }
              } else if (obs.kind === 'swinging-mace' && obs.pendulumPivot) {
                const swingAngle = Math.sin(elapsed * (2.85 + speedSurgeLevel * 0.25) + obs.swingPhase) * 0.62;
                obs.pendulumPivot.rotation.z = swingAngle;
                obs.lanes = [Math.round(Math.sin(swingAngle) * 2.1)];
              }

              if (hideHazardsForCamera) {
                obs.mesh.visible = obs.kind === 'floor-spikes';
                continue;
              }
              obs.mesh.visible = true;

              if (obs.kind === 'floor-spikes' && obs.spikeExt < 0.42) continue;

              if (!obs.hit && !obs.nearMissed && distAhead < -0.6 && distAhead > -1.8) {
                obs.nearMissed = true;
                nearMisses += 1;
              }
              if (obs.hit) continue;

              const hitHalfDepth =
                obs.kind === 'broken-bridge' ? 1.0 : obs.kind === 'floor-spikes' ? 0.56 : 0.68;
              if (Math.abs(distAhead) <= hitHalfDepth) {
                let inBlockedLane = false;
                if (obs.kind === 'swinging-mace' && obs.pendulumPivot) {
                  const maceX = Math.sin(obs.pendulumPivot.rotation.z) * 4.55;
                  inBlockedLane = Math.abs(laneX - maceX) < 0.92;
                } else {
                  const laneHalfWidth = obs.kind === 'floor-spikes' ? 0.78 : 0.88;
                  inBlockedLane = obs.lanes.some((l) => Math.abs(laneX - LANE_POS[l + 1]) < laneHalfWidth);
                }

                if (inBlockedLane) {
                  let cleared = false;
                  if (obs.kind === 'floor-spikes') cleared = yOffset >= 0.72;
                  else if (obs.kind === 'overhead-log') cleared = slideTimer > 0;
                  else if (obs.kind === 'broken-bridge') cleared = yOffset >= 0.25;
                  else if (obs.kind === 'swinging-mace') cleared = yOffset >= 1.35 || slideTimer > 0;
                  else if (obs.kind === 'stone-barricade') cleared = yOffset >= 1.78;

                  if (!cleared) {
                    obs.hit = true;
                    if (obs.kind === 'broken-bridge') {
                      endRun('chasm');
                      break;
                    }
                    if (shieldTimer > 0) {
                      shieldTimer = 0;
                      sfx.templeStumble();
                      lastBanner = '¡Escudo absorbió el golpe!';
                      bannerTimer = 1.6;
                    } else if (boulderDist <= 9.6 || stumbleTimer > 0) {
                      endRun(obs.kind === 'floor-spikes' ? 'spikes' : 'boulder');
                      break;
                    } else {
                      stumbleTimer = 2.6;
                      boulderDist = 8.4;
                      combo = 1;
                      sfx.templeStumble();
                      lastBanner = '¡TROPIEZO! ¡La bola está encima!';
                      bannerTimer = 1.8;
                    }
                  }
                }
              }
            }
          }

          // Smooth Cinematic Camera Arc (sweeps around flank at 1000m showcase!)
          const targetDirYaw = DIR_YAW[curSeg.dir];
          camYaw += shortestAngleDiff(camYaw, targetDirYaw) * Math.min(1, 10.5 * dt);
          const fX = -Math.sin(camYaw);
          const fZ = -Math.cos(camYaw);
          const rX = Math.cos(camYaw);
          const rZ = -Math.sin(camYaw);

          const shakeAmt =
            boulderDist < 10.5
              ? Math.min(0.22, ((10.5 - boulderDist) / 4.0) * (showcaseTimer > 0 ? 0.14 : 0.18))
              : 0;
          const shakeX = (Math.random() - 0.5) * shakeAmt;
          const shakeY = (Math.random() - 0.5) * shakeAmt;

          // Compute exact reverse arc blend (0 -> 1 -> 0) for dramatic side-orbit sweep!
          let targetReverseBlend = 0;
          if (showcaseTimer > 0) {
            const elapsedShow = SHOWCASE_DURATION_S - showcaseTimer;
            if (elapsedShow < SHOWCASE_SWEEP_S) {
              targetReverseBlend = smoothstep01(elapsedShow / SHOWCASE_SWEEP_S);
            } else if (showcaseTimer < SHOWCASE_SWEEP_S) {
              targetReverseBlend = smoothstep01(showcaseTimer / SHOWCASE_SWEEP_S);
            } else {
              targetReverseBlend = 1.0;
            }
            reverseBlend = targetReverseBlend;
          } else {
            targetReverseBlend = chosenMode === 'reverse-boulder' ? 1.0 : 0.0;
            reverseBlend = THREE.MathUtils.damp(reverseBlend, targetReverseBlend, 6.5, dt);
          }

          if (reverseBlend > 0.02 || chosenMode === 'reverse-boulder') {
            // Sweeping polar arc around runner's right flank straight into heroic front-facing shot!
            const arcAngle = reverseBlend * Math.PI;
            const fwdBackDist = curSeg.isCave ? 4.9 : 5.4;
            const frontDist = 9.4;
            const radiusD = THREE.MathUtils.lerp(fwdBackDist, frontDist, reverseBlend);
            const sideSweep = Math.sin(arcAngle) * 4.4;
            const camH = THREE.MathUtils.lerp(curSeg.isCave ? 3.85 : 4.25, 3.05, reverseBlend);

            _vCamTarget.set(
              runnerX - fX * (Math.cos(arcAngle) * radiusD) + rX * (sideSweep + laneX * 0.28) + shakeX,
              camH + yOffset * 0.28 + shakeY,
              runnerZ - fZ * (Math.cos(arcAngle) * radiusD) + rZ * (sideSweep + laneX * 0.28),
            );
            const lookDist = THREE.MathUtils.lerp(15.5, -5.8, reverseBlend);
            _vLookTarget.set(
              runnerX + fX * lookDist + rX * (laneX * 0.14),
              THREE.MathUtils.lerp(1.15, 2.05, reverseBlend) + yOffset * 0.22,
              runnerZ + fZ * lookDist + rZ * (laneX * 0.14),
            );
          } else if (chosenMode === 'side-bridge') {
            _vCamTarget.set(
              runnerX + rX * 4.35 - fX * 5.2 + shakeX,
              4.95 + yOffset * 0.3 + shakeY,
              runnerZ + rZ * 4.35 - fZ * 5.2,
            );
            _vLookTarget.set(runnerX + fX * 13.5, 1.05 + yOffset * 0.25, runnerZ + fZ * 13.5);
          } else if (chosenMode === 'hero-overhead') {
            _vCamTarget.set(runnerX - fX * 4.9 + shakeX, 8.6 + yOffset * 0.28 + shakeY, runnerZ - fZ * 4.9);
            _vLookTarget.set(runnerX + fX * 12.5, 1.05, runnerZ + fZ * 12.5);
          } else {
            const backDist = curSeg.isCave ? 4.9 : 5.4;
            const heightCam = curSeg.isCave ? 3.85 : 4.25;
            const lookFwd = curSeg.isCave ? 15.0 : 16.0;
            _vCamTarget.set(
              runnerX - fX * backDist + rX * (laneX * 0.36) + shakeX,
              heightCam + yOffset * 0.35 + shakeY,
              runnerZ - fZ * backDist + rZ * (laneX * 0.36),
            );
            _vLookTarget.set(
              runnerX + fX * lookFwd + rX * (laneX * 0.16),
              1.15 + yOffset * 0.25,
              runnerZ + fZ * lookFwd + rZ * (laneX * 0.16),
            );
          }

          if (!camInit) {
            camInit = true;
            camera.position.copy(_vCamTarget);
          } else if (showcaseTimer > 0) {
            camera.position.lerp(_vCamTarget, Math.min(1, dt * 16));
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _vCamTarget.x, 11.5, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _vCamTarget.y, 11.5, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _vCamTarget.z, 11.5, dt);
          }
          camera.lookAt(_vLookTarget);

          const targetFov = THREE.MathUtils.clamp(65 + (speed - 14) * 0.55 + (showcaseTimer > 0 ? 5 : 0), 65, 80);
          if (Math.abs(camera.fov - targetFov) > 0.15) {
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
            camera.updateProjectionMatrix();
          }

          // Update dynamic sun shadow map cleanly (createStudioRenderer has autoUpdate=false!)
          if (!isSoftwareGl && (shadowTick === 0 || shadowTick % 2 === 0)) {
            renderer.shadowMap.needsUpdate = true;
          }
          shadowTick += 1;

          // Throttled HUD update (~12 Hz)
          hudSyncTimer += dt;
          if (hudSyncTimer >= 0.08) {
            hudSyncTimer = 0;
            const upcoming = segments[curSegArrayIdx + 1];
            const turnSeg = curSeg.isTurn ? curSeg : upcoming?.isTurn ? upcoming : null;
            const distTurn = curSeg.isTurn
              ? Math.max(0, SEG_LEN * 0.5 - sAlongSeg)
              : upcoming?.isTurn
                ? SEG_LEN - sAlongSeg + SEG_LEN * 0.5
                : 999;

            const cornerPrompt =
              turnSeg && distTurn <= 12.0
                ? turnSeg.theme === 'turn-fork'
                  ? 'fork'
                  : turnSeg.turnLeftOpen
                    ? 'left'
                    : 'right'
                : null;

            setHud({
              distanceM: Math.round(totalDistance),
              score: Math.round(score),
              relics,
              idols,
              combo,
              speedKmh: Math.round(speed * 3.6),
              speedSurgeLevel,
              showcaseSec: showcaseTimer > 0 ? Math.ceil(showcaseTimer * 10) / 10 : 0,
              boulderGapM: Math.round(boulderDist * 10) / 10,
              shieldSec: Math.ceil(shieldTimer),
              magnetSec: Math.ceil(magnetTimer),
              whipSec: Math.ceil(whipTimer),
              camMode: chosenMode,
              camUserLock: camLockRef.current,
              cornerPrompt,
              queuedTurn,
              phaseBanner: lastBanner,
              stumbleWarning: boulderDist < 6.0 || stumbleTimer > 0,
            });
          }
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick, (id) => {
          frameId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

      if (!isSoftwareGl) {
        renderer.shadowMap.needsUpdate = true;
        renderer.compile(scene, camera);
      }
      tick();

      sceneCleanup = () => {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', onResize);
        container.removeEventListener('touchstart', onTouchStart);
        container.removeEventListener('touchmove', onTouchMove);
        container.removeEventListener('touchend', onTouchEnd);

        segments.forEach((s) => disposeSegment(s));
        caveTunnelGeos.forEach((g) => g.dispose());
        caveRibGeo.dispose();
        stalactiteGeo.dispose();
        Object.values(sharedGeos).forEach((g) => g.dispose());
        horizonFloorGeo.dispose();
        horizonFloorMat.dispose();
        treePool.dispose();
        skyDome.dispose();
        moteGeo.dispose();
        moteMat.dispose();
        runnerRig.dispose();
        boulderRig.dispose();
        mats.dispose();
        envMap.dispose();
        renderer.dispose();
        if (domElem.parentElement === container) {
          container.removeChild(domElem);
        }
      };

      setLoadingProgress(100);
      setLoadingStage('¡A correr!');
      bootRafId = requestAnimationFrame(() => {
        if (disposed) return;
        startedAtMsRef.current = Date.now();
        setSceneReady(true);
        if (statusRef.current === 'starting') {
          setRunStatus('running');
        }
      });
    };

    // Defer heavy WebGL scene creation so the loading screen paints immediately
    bootRafId = requestAnimationFrame(() => {
      bootTimerId = window.setTimeout(() => {
        if (disposed) return;
        setLoadingProgress(58);
        setLoadingStage('Construyendo antorchas, pinos y trampas…');
        bootTimerId = window.setTimeout(initScene, 16);
      }, 16);
    });

    return () => {
      disposed = true;
      if (bootRafId) cancelAnimationFrame(bootRafId);
      if (bootTimerId) window.clearTimeout(bootTimerId);
      sceneCleanup?.();
    };
  }, [hatStyle, retryToken, shirtColor, submitRunResult]);

  const handleManualExit = () => {
    if (statusRef.current === 'running' || statusRef.current === 'paused') {
      if (hud.distanceM >= 25 || hud.relics > 0) {
        statusRef.current = 'ended';
        setRunStatus('ended');
        void submitRunResult({
          distanceM: hud.distanceM,
          score: hud.score,
          relics: hud.relics,
          idols: hud.idols,
          maxCombo: hud.combo,
          nearMisses: 0,
          turnsMastered: 0,
          reason: 'exit',
        });
        return;
      }
    }
    onExit();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-[#0e150e] text-white select-none overflow-hidden flex flex-col touch-none">
      {/* Isolated WebGL Container (zero React children inside!) */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full touch-none" />

      <SceneLoadingScreen
        theme="temple"
        visible={!sceneReady}
        progress={loadingProgress}
        stageLabel={loadingStage}
        onCancel={onExit}
      />

      {/* Minimal Top HUD Strip */}
      <div className="relative z-10 pointer-events-none px-3 sm:px-5 pt-3 flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 sm:gap-4 rounded-xl bg-[#181410]/92 border border-amber-500/35 px-3.5 py-2 shadow-lg">
          <div>
            <div className="text-[10px] text-amber-300/90 font-semibold">Distancia</div>
            <div className="font-mono-num text-base sm:text-xl font-black text-white leading-none">
              {hud.distanceM.toLocaleString('es-ES')} m
            </div>
          </div>
          <div className="w-px h-7 bg-white/15" />
          <div>
            <div className="text-[10px] text-amber-200/80 font-semibold">Reliquias</div>
            <div className="font-mono-num text-base sm:text-lg font-extrabold text-amber-300 leading-none flex items-center gap-1">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              {hud.relics}
              {hud.idols > 0 && <span className="text-emerald-400 text-xs">+{hud.idols}Ídolo</span>}
            </div>
          </div>
          <div className="w-px h-7 bg-white/15 hidden sm:block" />
          <div className="hidden sm:block">
            <div className="text-[10px] text-stone-300 font-semibold">Combo · Velocidad</div>
            <div className="font-mono-num text-sm font-bold text-emerald-300 leading-none">
              x{hud.combo} · {hud.speedKmh} km/h
              {hud.speedSurgeLevel > 0 && (
                <span className="ml-1.5 text-amber-400 font-black">F{hud.speedSurgeLevel + 1}</span>
              )}
            </div>
          </div>
          <div className="w-px h-7 bg-white/15 hidden md:block" />
          <div className="hidden md:block">
            <div className="text-[10px] text-stone-300 font-semibold">Bola detrás</div>
            <div
              className={`font-mono-num text-sm font-extrabold leading-none ${
                hud.stumbleWarning ? 'text-rose-400' : 'text-amber-200'
              }`}
            >
              {hud.boulderGapM.toFixed(1)} m
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => inputActionsRef.current?.cycleCamera()}
            className="px-3 py-2 rounded-xl bg-[#181410]/92 hover:bg-[#29221a] border border-amber-500/35 text-xs font-bold text-amber-200 flex items-center gap-1.5 transition whitespace-nowrap"
            title="Cambiar ángulo de cámara (tecla C)"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {hud.camUserLock === 'auto' ? `Auto · ${getCameraLabel(hud.camMode)}` : getCameraLabel(hud.camMode)}
            </span>
            <span className="sm:hidden">Cám</span>
          </button>

          <button
            type="button"
            onClick={() => setRunStatus((s) => (s === 'paused' ? 'running' : s === 'running' ? 'paused' : s))}
            className="p-2 rounded-xl bg-[#181410]/92 hover:bg-[#29221a] border border-white/20 text-white transition"
            aria-label={runStatus === 'paused' ? 'Reanudar' : 'Pausar'}
          >
            {runStatus === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleManualExit}
            className="px-3 py-2 rounded-xl bg-rose-700/95 hover:bg-rose-600 border border-rose-300/35 text-xs font-bold text-white flex items-center gap-1 transition whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span>{hud.distanceM >= 25 ? 'Cobrar y salir' : 'Salir'}</span>
          </button>
        </div>
      </div>

      {/* Contextual Banners */}
      <div className="relative z-10 pointer-events-none flex flex-col items-center gap-2 mt-3 px-4">
        {hud.showcaseSec > 0 && runStatus === 'running' && (
          <div className="px-4 py-1.5 rounded-xl bg-amber-600/95 border border-amber-200 text-xs sm:text-sm font-black text-white shadow-xl">
            ¡LA BOLA SIGUE DETRÁS! · {hud.showcaseSec.toFixed(1)}s (Tramo sin obstáculos)
          </div>
        )}

        {hud.stumbleWarning && hud.showcaseSec <= 0 && runStatus === 'running' && (
          <div className="px-3.5 py-1 rounded-lg bg-rose-700/95 border border-rose-300/60 text-xs font-black tracking-wide text-white shadow-lg">
            ¡LA BOLA ESTÁ ENCIMAAAAA! NO TROPIECES
          </div>
        )}

        {hud.cornerPrompt && runStatus === 'running' && (
          <div className="px-4 py-1.5 rounded-xl bg-amber-600/95 border border-amber-200 text-xs sm:text-sm font-black text-white shadow-xl">
            {hud.queuedTurn !== null
              ? `Giro listo hacia la ${hud.queuedTurn === -1 ? 'IZQUIERDA' : 'DERECHA'}`
              : hud.cornerPrompt === 'fork'
                ? '¡CRUCE DEL TEMPLO! Pulsa ← o → para girar'
                : hud.cornerPrompt === 'left'
                  ? '¡CURVA CERRADA A LA IZQUIERDA (← / A)!'
                  : '¡CURVA CERRADA A LA DERECHA (→ / D)!'}
          </div>
        )}

        {hud.phaseBanner && !hud.cornerPrompt && hud.showcaseSec <= 0 && runStatus === 'running' && (
          <div className="px-3.5 py-1 rounded-lg bg-[#181410]/88 border border-amber-400/40 text-xs font-bold text-amber-200">
            {hud.phaseBanner}
          </div>
        )}

        {(hud.shieldSec > 0 || hud.magnetSec > 0 || hud.whipSec > 0) && (
          <div className="flex items-center gap-2 text-[11px] font-bold">
            {hud.shieldSec > 0 && (
              <span className="px-2.5 py-0.5 rounded-lg bg-sky-700/90 border border-sky-300/50 flex items-center gap-1">
                <Shield className="w-3 h-3" /> {hud.shieldSec}s
              </span>
            )}
            {hud.magnetSec > 0 && (
              <span className="px-2.5 py-0.5 rounded-lg bg-rose-700/90 border border-rose-300/50 flex items-center gap-1">
                <Magnet className="w-3 h-3" /> {hud.magnetSec}s
              </span>
            )}
            {hud.whipSec > 0 && (
              <span className="px-2.5 py-0.5 rounded-lg bg-orange-600/90 border border-amber-300/60 flex items-center gap-1">
                <Zap className="w-3 h-3" /> {hud.whipSec}s
              </span>
            )}
          </div>
        )}
      </div>

      {/* Pause Overlay */}
      {runStatus === 'paused' && (
        <div className="fixed inset-0 z-20 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#1d1712] border border-amber-500/40 p-5 text-center space-y-4 shadow-2xl">
            <Compass className="w-9 h-9 text-amber-400 mx-auto" />
            <h3 className="font-display text-xl font-black text-amber-100">Expedición en Pausa</h3>
            <p className="text-xs text-stone-300">
              Cada 500 m la cámara girará hacia atrás para mostrarte la bola gigante sin obstáculos; al volver, la carrera se acelera.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRunStatus('running')}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-sm transition"
              >
                Seguir corriendo
              </button>
              <button
                type="button"
                onClick={handleManualExit}
                className="py-2.5 px-4 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold text-sm transition"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Run Summary Modal */}
      {runStatus === 'ended' && (
        <div className="fixed inset-0 z-30 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#1a1510] border border-amber-500/45 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-amber-400">
                  {summary?.reason === 'exit'
                    ? 'Retirada táctica del sendero'
                    : summary?.reason === 'chasm'
                      ? 'Caíste por el arroyo seco del pinar'
                      : summary?.reason === 'wall'
                        ? 'Te estrellaste contra el muro de piedra seca'
                        : summary?.reason === 'spikes'
                          ? 'Te cazaron los pinchos del templo'
                          : '¡La roca gigante te aplastó!'}
                </p>
                <h3 className="font-display text-2xl font-black text-white mt-0.5">
                  {summary?.medalName ?? getPineTempleMedal(hud.distanceM).name}
                </h3>
              </div>
              {summary?.newRecord && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-stone-950 text-[11px] font-black flex items-center gap-1 shrink-0">
                  <Trophy className="w-3.5 h-3.5" /> Récord
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-sm">
              <div className="rounded-xl bg-black/35 border border-white/10 p-3">
                <div className="text-[11px] text-stone-400">Distancia</div>
                <div className="font-mono-num text-xl font-black text-white">
                  {(summary?.distanceM ?? hud.distanceM).toLocaleString('es-ES')} m
                </div>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 p-3">
                <div className="text-[11px] text-stone-400">Recompensa</div>
                <div className="font-mono-num text-xl font-black text-emerald-400">
                  {submitting
                    ? 'Validando…'
                    : summary?.practice
                      ? '0 GZC (Práctica)'
                      : `+${(summary?.rewardGzc ?? 0).toLocaleString('es-ES')} GZC`}
                </div>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 p-3">
                <div className="text-[11px] text-stone-400">Reliquias / Ídolos</div>
                <div className="font-mono-num text-base font-bold text-amber-300">
                  {summary?.relics ?? hud.relics} · {summary?.idols ?? hud.idols} ídolos
                </div>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 p-3">
                <div className="text-[11px] text-stone-400">Racha y giros</div>
                <div className="font-mono-num text-base font-bold text-stone-200">
                  Combo x{summary?.maxCombo ?? hud.combo} · {summary?.turnsMastered ?? 0} giros
                </div>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  sfx.tap();
                  setRetryToken((v) => v + 1);
                }}
                className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-110 disabled:opacity-60 text-stone-950 font-black text-sm flex items-center justify-center gap-2 transition"
              >
                <RotateCcw className="w-4 h-4" />
                Volver a correr
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={onExit}
                className="py-3 px-4 rounded-xl bg-stone-800 hover:bg-stone-700 disabled:opacity-60 text-white font-bold text-sm transition"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
