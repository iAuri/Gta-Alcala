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
import {
  createCanyonEagle3D,
  createCaveBat3D,
  createCrystalCluster3D,
  createExplorerRunner3D,
  createFloorSpikeTrap3D,
  createOverheadLogGate3D,
  createPineTempleMaterials,
  createRelicMesh3D,
  createSwingingBladeLog3D,
  createTempleBoulder3D,
  createTorchSconce3D,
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
  sLocal: number; // 0..SEG_LEN within segment
  lanes: number[]; // [-1, 0, 1]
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
  startS: number; // cumulative distance at sLocal=0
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

// Orthogonal directions: 0 -> -Z, 1 -> +X, 2 -> +Z, 3 -> -X
const DIR_FWD_X = [0, 1, 0, -1] as const;
const DIR_FWD_Z = [-1, 0, 1, 0] as const;
const DIR_RIGHT_X = [1, 0, -1, 0] as const;
const DIR_RIGHT_Z = [0, 1, 0, -1] as const;
const DIR_YAW = [0, -Math.PI / 2, -Math.PI, -Math.PI * 1.5] as const;

// Pre-allocated math helpers (Zero GC in frame loop)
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
    speedKmh: 46,
    boulderGapM: 11.5,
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

  // Start authoritative session each run
  useEffect(() => {
    let cancelled = false;
    finishSentRef.current = false;
    sessionIdRef.current = null;
    startedAtMsRef.current = Date.now();
    setSummary(null);
    setSubmitting(false);
    setRunStatus('running');

    void (async () => {
      try {
        const res = await authFetch('/api/pine-temple/start', { method: 'POST' });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as PineTempleStartResponse;
        if (cancelled) return;
        sessionIdRef.current = data.sessionId;
        practiceSessionRef.current = data.practice;
      } catch {
        // local run still playable cleanly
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
            if (data.state) {
              onStateSyncRef.current?.(data.state);
            }
          }
        }
      } catch {
        // Keep safe summary fallback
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

    const studio = createStudioRenderer(container);
    const { renderer, isSoftwareGl, envMap, maxAnisotropy, afterDraw } = studio;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x162217);
    scene.fog = new THREE.FogExp2(0x172418, 0.0175);
    scene.environment = envMap;

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      165,
    );

    const mats: PineTempleMaterialLibrary = createPineTempleMaterials(maxAnisotropy);

    // 3-Point Adventure Canopy Lighting (Warm Golden Sun + Cool Forest Fill + Explorer Torchlight)
    const hemi = new THREE.HemisphereLight(0xa3c9a8, 0x261d14, 0.78);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffdca8, 1.85);
    sun.position.set(16, 28, -14);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 90;
    sun.shadow.camera.left = -24;
    sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    scene.add(sun, sun.target);

    const torchLight = new THREE.PointLight(0xff9636, 2.2, 18, 1.6);
    scene.add(torchLight);

    const boulderFillLight = new THREE.PointLight(0xd97706, 1.4, 16, 1.8);
    scene.add(boulderFillLight);

    // Shared geometries for fast segment assembly (zero leaks!)
    const sharedGeos = {
      stoneRoad: new THREE.BoxGeometry(TRACK_W, 0.7, SEG_LEN),
      curbWall: new THREE.BoxGeometry(0.65, 0.56, SEG_LEN),
      woodDeck: new THREE.BoxGeometry(TRACK_W - 0.5, 0.34, SEG_LEN),
      bridgePlank: new THREE.BoxGeometry(TRACK_W - 0.6, 0.24, 1.05),
      bridgeRailPost: new THREE.CylinderGeometry(0.11, 0.14, 1.65, 7),
      bridgeRope: new THREE.CylinderGeometry(0.055, 0.055, SEG_LEN, 6),
      barricadeBlock: new THREE.BoxGeometry(2.08, 1.9, 1.05),
      pillar: new THREE.BoxGeometry(1.15, 6.2, 1.15),
      archLintel: new THREE.BoxGeometry(TRACK_W + 2.2, 1.15, 1.45),
      caveWall: new THREE.BoxGeometry(1.6, 8.2, SEG_LEN + 0.4),
      caveRoof: new THREE.BoxGeometry(TRACK_W + 4.8, 1.5, SEG_LEN + 0.4),
      caveRib: new THREE.BoxGeometry(TRACK_W + 3.2, 0.95, 1.15),
      stalactite: new THREE.ConeGeometry(0.38, 1.75, 6),
      pineTrunk: new THREE.CylinderGeometry(0.28, 0.44, 7.6, 7),
      pineCrownLow: new THREE.ConeGeometry(2.9, 4.4, 7),
      pineCrownTop: new THREE.ConeGeometry(2.0, 3.6, 7),
      grassClump: new THREE.ConeGeometry(0.24, 0.58, 5),
      forestShelf: new THREE.PlaneGeometry(66, SEG_LEN + 2),
      gorgeWater: new THREE.PlaneGeometry(66, SEG_LEN + 2),
      arrowBar: new THREE.BoxGeometry(1.85, 0.26, 0.28),
      deadWall: new THREE.BoxGeometry(TRACK_W + 0.6, 3.2, 1.2),
      turnFloor: new THREE.BoxGeometry(TRACK_W + 3.2, 0.7, TRACK_W + 3.2),
      pineSideMound: new THREE.DodecahedronGeometry(1.35, 0),
    };

    const creekMat = new THREE.MeshStandardMaterial({
      color: 0x16241d,
      roughness: 0.96,
      metalness: 0.02,
    });

    // Explorer & Giant Boulder
    const runnerRig: ExplorerRunnerRig = createExplorerRunner3D(mats, shirtColor, hatStyle);
    scene.add(runnerRig.group);

    const boulderRig: TempleBoulderRig = createTempleBoulder3D(mats, 2.35);
    scene.add(boulderRig.group);

    // Subtle floating golden dust/firefly motes following the player
    const moteCount = 90;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 28;
      motePos[i * 3 + 1] = 0.6 + Math.random() * 6.5;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfef08a,
      size: 0.16,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const motePoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motePoints);

    // Per-run random procedural PRNG so every expedition has a brand new layout!
    const runSeed =
      (Date.now() ^ Math.floor(Math.random() * 0xffffffff) ^ ((retryToken + 1) * 2654435761)) >>> 0;
    const runRand = createRunRng(runSeed);

    // Track & Procedural Biome Director state
    const segments: TrackSegment[] = [];
    let nextSegIndex = 0;
    let nextObstacleId = 1;
    let nextCollectibleId = 1;

    let cursorX = 0;
    let cursorZ = 0;
    let cursorDir = 0; // Start running along -Z
    let cursorStartS = 0;
    let lastTurnSegIndex = -10;
    let postTurnBreather = 0;
    let postBlitzBreather = 0;
    let activePhase: 'ruins' | 'cave' | 'bridge' | 'blitz' = 'ruins';
    let phaseSegsRemaining = 5;
    let lastBlitzSegIndex = -20;

    function addPineScenery(
      group: THREE.Group,
      critters: FlyingCritter[],
      disposables: (() => void)[],
      isGorge: boolean,
      isTurn: boolean,
      isCave: boolean,
      wasTurnBreather = false,
    ) {
      if (isCave) {
        // Cave segments sit inside carved limestone rock walls (no pine shelves sticking through walls!)
        return;
      }

      if (isGorge) {
        const creekFloor = new THREE.Mesh(sharedGeos.gorgeWater, creekMat);
        creekFloor.rotation.x = -Math.PI / 2;
        creekFloor.position.set(0, -6.4, -SEG_LEN / 2);
        group.add(creekFloor);
      } else {
        const leftShelf = new THREE.Mesh(sharedGeos.forestShelf, mats.forestFloorMat);
        leftShelf.rotation.x = -Math.PI / 2;
        leftShelf.position.set(-37.2, -0.32, -SEG_LEN / 2);
        leftShelf.receiveShadow = true;

        const rightShelf = new THREE.Mesh(sharedGeos.forestShelf, mats.forestFloorMat);
        rightShelf.rotation.x = -Math.PI / 2;
        rightShelf.position.set(37.2, -0.32, -SEG_LEN / 2);
        rightShelf.receiveShadow = true;
        group.add(leftShelf, rightShelf);
      }

      // Rich flanking Pinos Piñoneros positioned cleanly outside camera & corner sweep paths!
      if (isTurn) {
        // Frame behind the dead-end stone wall so left/right exits & turning camera stay 100% unobstructed
        const backPines: [number, number][] = [
          [-6.2, -15.8],
          [6.2, -15.8],
          [-11.6, -19.2],
          [11.6, -19.2],
        ];
        for (const [bx, bz] of backPines) {
          const scale = 0.92 + runRand() * 0.42;
          const pine = new THREE.Group();
          pine.position.set(bx, -0.3, bz);
          pine.scale.setScalar(scale);

          const trunk = new THREE.Mesh(sharedGeos.pineTrunk, mats.pineBarkMat);
          trunk.position.y = 3.8;
          trunk.castShadow = !isSoftwareGl;
          const cLow = new THREE.Mesh(sharedGeos.pineCrownLow, mats.pineNeedleMat);
          cLow.position.y = 7.4;
          cLow.castShadow = !isSoftwareGl;
          const cTop = new THREE.Mesh(sharedGeos.pineCrownTop, mats.pineNeedleMat);
          cTop.position.y = 9.9;
          pine.add(trunk, cLow, cTop);
          group.add(pine);
        }
      } else {
        const innerOffset = wasTurnBreather ? 10.4 : 8.9;
        for (const side of [-1, 1]) {
          for (let k = 0; k < 2; k++) {
            const offsetSide = side * (innerOffset + k * 4.8 + runRand() * 1.4);
            const zPos = wasTurnBreather
              ? -6.4 - k * 5.8
              : -2.2 - k * 6.5 - (side > 0 ? 1.5 : 0);
            const scale = 0.85 + runRand() * 0.45;

            const pine = new THREE.Group();
            pine.position.set(offsetSide, isGorge ? -5.8 : -0.3, zPos);
            pine.scale.setScalar(scale);

            const trunk = new THREE.Mesh(sharedGeos.pineTrunk, mats.pineBarkMat);
            trunk.position.y = 3.8;
            trunk.castShadow = !isSoftwareGl;
            const cLow = new THREE.Mesh(sharedGeos.pineCrownLow, mats.pineNeedleMat);
            cLow.position.y = 7.4;
            cLow.castShadow = !isSoftwareGl;
            const cTop = new THREE.Mesh(sharedGeos.pineCrownTop, mats.pineNeedleMat);
            cTop.position.y = 9.9;
            pine.add(trunk, cLow, cTop);
            group.add(pine);

            if (!isGorge) {
              const grassX = (side > 0 ? 1 : -1) * (TRACK_W * 0.5 + 0.72 + (k % 2) * 0.38);
              for (let g = 0; g < 3; g++) {
                const blade = new THREE.Mesh(sharedGeos.grassClump, mats.grassBladeMat);
                blade.position.set(grassX + (g - 1) * 0.16, 0.25, zPos + g * 0.45);
                blade.rotation.z = (g - 1) * 0.22;
                group.add(blade);
              }
              if (runRand() > 0.45) {
                const rock = new THREE.Mesh(sharedGeos.pineSideMound, mats.mossStoneMat);
                rock.position.set(side * (TRACK_W * 0.5 + 2.4), 0.15, zPos - 2);
                rock.scale.set(0.8, 0.55, 0.9);
                group.add(rock);
              }
            }
          }
        }
      }

      // Real flying eagles & canyon hawks soaring above forest / gorge!
      if (!isTurn && runRand() < (isGorge ? 0.85 : 0.42)) {
        const birdCount = isGorge && runRand() < 0.45 ? 2 : 1;
        for (let b = 0; b < birdCount; b++) {
          const eagle = createCanyonEagle3D(mats, 0.72 + runRand() * 0.38);
          const bx = (runRand() > 0.5 ? 1 : -1) * (3.5 + runRand() * 6.5);
          const by = 6.8 + runRand() * 4.5;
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

    function determineTheme(idx: number): {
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

      // Right after a turn or blitz phase, guarantee a clean straight breather segment!
      if (postBlitzBreather > 0) {
        postBlitzBreather -= 1;
        return {
          theme: activePhase === 'cave' ? 'cave' : 'stone',
          isTurn: false,
          isBlitzZone: false,
          isCave: activePhase === 'cave',
        };
      }

      // Check procedural 90° turns outside blitz & bridges & immediately post-turn!
      const segsSinceTurn = idx - lastTurnSegIndex;
      if (
        postTurnBreather <= 0 &&
        activePhase !== 'blitz' &&
        activePhase !== 'bridge' &&
        segsSinceTurn >= 5 &&
        runRand() < (segsSinceTurn >= 8 ? 0.68 : 0.34)
      ) {
        const r = runRand();
        const turnTheme: SegmentTheme =
          r < 0.38 ? 'turn-right' : r < 0.76 ? 'turn-left' : 'turn-fork';
        return { theme: turnTheme, isTurn: true, isBlitzZone: false, isCave: false };
      }

      // Advance procedural Biome Director when current stretch completes
      if (phaseSegsRemaining <= 0) {
        const prev = activePhase;
        const canBlitz = idx - lastBlitzSegIndex >= 14 && postTurnBreather <= 0;
        const roll = runRand();
        if (canBlitz && roll < 0.24) {
          activePhase = 'blitz';
          phaseSegsRemaining = 4 + Math.floor(runRand() * 2); // 4-5 straight boulder blitz segments
          lastBlitzSegIndex = idx;
        } else if (prev !== 'cave' && roll < 0.56) {
          activePhase = 'cave';
          phaseSegsRemaining = 4 + Math.floor(runRand() * 3); // 4-6 cavern segments
        } else if (prev !== 'bridge' && roll < 0.80) {
          activePhase = 'bridge';
          phaseSegsRemaining = 2 + Math.floor(runRand() * 3); // 2-4 bridge segments
        } else {
          activePhase = 'ruins';
          phaseSegsRemaining = 3 + Math.floor(runRand() * 4);
        }
      }

      phaseSegsRemaining -= 1;

      if (activePhase === 'blitz') {
        if (phaseSegsRemaining === 0) {
          postBlitzBreather = 1;
        }
        return {
          theme: runRand() < 0.35 ? 'arch' : 'stone',
          isTurn: false,
          isBlitzZone: true,
          isCave: false,
        };
      }
      if (activePhase === 'cave') {
        return { theme: 'cave', isTurn: false, isBlitzZone: false, isCave: true };
      }
      if (activePhase === 'bridge') {
        return { theme: 'bridge', isTurn: false, isBlitzZone: false, isCave: false };
      }
      return {
        theme: runRand() < 0.34 ? 'arch' : 'stone',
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

      const { theme, isTurn, isBlitzZone, isCave } = determineTheme(idx);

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

      if (isTurn) {
        lastTurnSegIndex = idx;
        postTurnBreather = 1; // Guarantee 1 clean straight landing segment right after turn!
        turnLeftOpen = theme === 'turn-left' || theme === 'turn-fork';
        turnRightOpen = theme === 'turn-right' || theme === 'turn-fork';

        const floor = new THREE.Mesh(sharedGeos.turnFloor, mats.mossStoneMat);
        floor.position.set(0, -0.35, -SEG_LEN * 0.5);
        floor.receiveShadow = true;
        group.add(floor);

        const entryRoad = new THREE.Mesh(sharedGeos.stoneRoad, mats.dryStoneMat);
        entryRoad.position.set(0, -0.35, -SEG_LEN * 0.5);
        entryRoad.receiveShadow = true;
        group.add(entryRoad);

        const deadWall = new THREE.Mesh(sharedGeos.deadWall, mats.mossStoneMat);
        deadWall.position.set(0, 1.5, -(SEG_LEN - 1.1));
        deadWall.castShadow = true;
        group.add(deadWall);

        const x1 = new THREE.Mesh(sharedGeos.arrowBar, mats.oldWoodMat);
        x1.position.set(0, 1.75, -(SEG_LEN - 1.8));
        x1.rotation.z = 0.55;
        const x2 = new THREE.Mesh(sharedGeos.arrowBar, mats.oldWoodMat);
        x2.position.set(0, 1.75, -(SEG_LEN - 1.8));
        x2.rotation.z = -0.55;
        group.add(x1, x2);

        if (turnLeftOpen) {
          const arrow = new THREE.Mesh(sharedGeos.arrowBar, mats.warningGlyphMat);
          arrow.position.set(-1.3, 2.7, -SEG_LEN * 0.5);
          group.add(arrow);
        }
        if (turnRightOpen) {
          const arrow = new THREE.Mesh(sharedGeos.arrowBar, mats.warningGlyphMat);
          arrow.position.set(1.3, 2.7, -SEG_LEN * 0.5);
          group.add(arrow);
        }

        for (const tx of [-TRACK_W * 0.52, TRACK_W * 0.52]) {
          const torch = createTorchSconce3D(mats);
          torch.group.position.set(tx, 0, -2.2);
          group.add(torch.group);
          flames.push(torch.flame);
          disposables.push(torch.dispose);
        }

        if (!turnLeftOpen) {
          const lBlock = new THREE.Mesh(sharedGeos.deadWall, mats.dryStoneMat);
          lBlock.rotation.y = Math.PI / 2;
          lBlock.position.set(-(TRACK_W * 0.5 + 0.55), 1.4, -SEG_LEN * 0.5);
          group.add(lBlock);
        }
        if (!turnRightOpen) {
          const rBlock = new THREE.Mesh(sharedGeos.deadWall, mats.dryStoneMat);
          rBlock.rotation.y = Math.PI / 2;
          rBlock.position.set(TRACK_W * 0.5 + 0.55, 1.4, -SEG_LEN * 0.5);
          group.add(rBlock);
        }

        addPineScenery(group, critters, disposables, false, true, false);
      } else if (theme === 'bridge') {
        // Suspended Ancient Timber Bridge with REAL Collapsing Planks over Pine Gorge!
        const hasBridgeHazard = idx >= 4 && !wasTurnBreather && runRand() < 0.72;
        const intactLane = Math.floor(runRand() * 3) - 1;
        const fullChasm = hasBridgeHazard && runRand() < 0.55;

        for (let p = 0; p < 11; p++) {
          const pz = -0.65 - p * 1.25;
          const sLoc = 0.65 + p * 1.25;
          const isGapRow = hasBridgeHazard && p >= 4 && p <= 6;

          if (isGapRow && !fullChasm) {
            // 1 stable narrow plank on intactLane, plus crumbling cracked planks on the other 2 lanes!
            const safePlank = new THREE.Mesh(sharedGeos.barricadeBlock, mats.oldWoodMat);
            safePlank.scale.set(0.95, 0.13, 1.15);
            safePlank.position.set(LANE_POS[intactLane + 1], -0.14, pz);
            group.add(safePlank);

            for (const deadLane of [-1, 0, 1]) {
              if (deadLane === intactLane) continue;
              const crumb = new THREE.Mesh(sharedGeos.barricadeBlock, mats.crackedWoodMat);
              crumb.scale.set(0.92, 0.12, 1.05);
              crumb.position.set(LANE_POS[deadLane + 1], -0.15, pz);
              group.add(crumb);
              collapsiblePlanks.push({
                mesh: crumb,
                sLocal: sLoc,
                baseY: -0.15,
                falling: false,
                fallVel: 0,
                rotSpeedX: 2.2 + runRand() * 2.4,
                rotSpeedZ: (runRand() - 0.5) * 3.0,
                triggerAheadDist: 10.5,
                playCrackSfx: p === 4 && deadLane === -1,
              });
            }
            continue;
          }

          if (isGapRow && fullChasm) {
            // Full-width cracked bridge span that visibly snaps & collapses ahead so player jumps it!
            const crumbDeck = new THREE.Mesh(sharedGeos.bridgePlank, mats.crackedWoodMat);
            crumbDeck.position.set(0, -0.14, pz);
            group.add(crumbDeck);
            collapsiblePlanks.push({
              mesh: crumbDeck,
              sLocal: sLoc,
              baseY: -0.14,
              falling: false,
              fallVel: 0,
              rotSpeedX: 2.6 + runRand() * 2.2,
              rotSpeedZ: (runRand() - 0.5) * 2.2,
              triggerAheadDist: 11.2,
              playCrackSfx: p === 4,
            });
            continue;
          }

          const plank = new THREE.Mesh(sharedGeos.bridgePlank, mats.oldWoodMat);
          plank.position.set(0, -0.14 + (p % 2) * 0.025, pz);
          plank.receiveShadow = true;
          group.add(plank);
          // Even healthy planks crumble away BEHIND the explorer when the giant boulder barrels over!
          collapsiblePlanks.push({
            mesh: plank,
            sLocal: sLoc,
            baseY: -0.14 + (p % 2) * 0.025,
            falling: false,
            fallVel: 0,
            rotSpeedX: -2.4 - runRand() * 2.0,
            rotSpeedZ: (runRand() - 0.5) * 2.6,
            triggerAheadDist: -3.2,
            playCrackSfx: false,
          });
        }

        // Rope railing posts & hemp cables
        for (const sideX of [-TRACK_W * 0.48, TRACK_W * 0.48]) {
          for (const rz of [-1.5, -7.0, -12.5]) {
            const post = new THREE.Mesh(sharedGeos.bridgeRailPost, mats.darkWoodMat);
            post.position.set(sideX, 0.72, rz);
            group.add(post);
          }
          const ropeTop = new THREE.Mesh(sharedGeos.bridgeRope, mats.ropeMat);
          ropeTop.rotation.x = Math.PI / 2;
          ropeTop.position.set(sideX, 1.32, -SEG_LEN / 2);
          const ropeMid = new THREE.Mesh(sharedGeos.bridgeRope, mats.ropeMat);
          ropeMid.rotation.x = Math.PI / 2;
          ropeMid.position.set(sideX, 0.78, -SEG_LEN / 2);
          group.add(ropeTop, ropeMid);
        }

        if (hasBridgeHazard) {
          const gapWarn = new THREE.Mesh(
            new THREE.BoxGeometry(TRACK_W - 1.2, 0.07, 0.45),
            mats.warningGlyphMat,
          );
          gapWarn.position.set(0, 0.03, -4.4);
          group.add(gapWarn);
          disposables.push(() => gapWarn.geometry.dispose());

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
          spawnCollectibleLine(
            group,
            collectibles,
            disposables,
            3,
            11,
            Math.floor(runRand() * 3) - 1,
            0.9,
            false,
            false,
          );
        }

        addPineScenery(group, critters, disposables, true, false, false);
      } else {
        // Ancient Dry-Stone Causeway OR Carved Limestone Cavern Tunnel!
        const road = new THREE.Mesh(
          sharedGeos.stoneRoad,
          isCave ? mats.caveRockMat : mats.dryStoneMat,
        );
        road.position.set(0, -0.35, -SEG_LEN / 2);
        road.receiveShadow = true;
        group.add(road);

        const lCurb = new THREE.Mesh(
          sharedGeos.curbWall,
          isCave ? mats.darkStoneMat : mats.mossStoneMat,
        );
        lCurb.position.set(-TRACK_W * 0.5 - 0.25, 0.14, -SEG_LEN / 2);
        lCurb.castShadow = !isSoftwareGl;
        lCurb.receiveShadow = true;

        const rCurb = new THREE.Mesh(
          sharedGeos.curbWall,
          isCave ? mats.darkStoneMat : mats.mossStoneMat,
        );
        rCurb.position.set(TRACK_W * 0.5 + 0.25, 0.14, -SEG_LEN / 2);
        rCurb.castShadow = !isSoftwareGl;
        rCurb.receiveShadow = true;
        group.add(lCurb, rCurb);

        if (isCave) {
          // Cavern Limestone Walls + High Vault Ceiling + Hanging Stalactites + Crystals + Bats!
          const lCaveWall = new THREE.Mesh(sharedGeos.caveWall, mats.caveRockMat);
          lCaveWall.position.set(-TRACK_W * 0.5 - 1.35, 3.8, -SEG_LEN / 2);
          lCaveWall.receiveShadow = true;
          const rCaveWall = new THREE.Mesh(sharedGeos.caveWall, mats.caveRockMat);
          rCaveWall.position.set(TRACK_W * 0.5 + 1.35, 3.8, -SEG_LEN / 2);
          rCaveWall.receiveShadow = true;
          const caveCeiling = new THREE.Mesh(sharedGeos.caveRoof, mats.caveRockMat);
          caveCeiling.position.set(0, 8.2, -SEG_LEN / 2);
          const caveRib = new THREE.Mesh(sharedGeos.caveRib, mats.darkStoneMat);
          caveRib.position.set(0, 7.2, -7);
          group.add(lCaveWall, rCaveWall, caveCeiling, caveRib);

          // Stalactites hanging high above player/camera lane so view stays crisp
          for (let st = 0; st < 5; st++) {
            const stal = new THREE.Mesh(sharedGeos.stalactite, mats.caveRockMat);
            const sx = (runRand() - 0.5) * (TRACK_W - 0.5);
            const sz = -1.8 - st * 2.7;
            const sc = 0.7 + runRand() * 0.65;
            stal.rotation.x = Math.PI;
            stal.scale.set(sc, sc, sc);
            stal.position.set(sx, 7.45 - sc * 0.65, sz);
            group.add(stal);
          }

          // Glowing turquoise cave crystals + bright cave torches so every obstacle pops cleanly!
          const crystalSide = runRand() > 0.5 ? 1 : -1;
          const crystal = createCrystalCluster3D(mats);
          crystal.group.position.set(crystalSide * (TRACK_W * 0.5 + 0.15), 0.35, -3.5 - runRand() * 6);
          crystal.group.rotation.z = crystalSide * 0.25;
          group.add(crystal.group);
          disposables.push(crystal.dispose);

          for (const tx of [-TRACK_W * 0.48, TRACK_W * 0.48]) {
            const torch = createTorchSconce3D(mats);
            torch.group.position.set(tx, 0, -7);
            group.add(torch.group);
            flames.push(torch.flame);
            disposables.push(torch.dispose);
          }

          // Swooping Cave Bats!
          const batCount = 2 + Math.floor(runRand() * 2);
          for (let bt = 0; bt < batCount; bt++) {
            const bat = createCaveBat3D(mats, 0.78 + runRand() * 0.32);
            const bx = (runRand() - 0.5) * 4.5;
            const by = 4.1 + runRand() * 1.9;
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
          for (const px of [-TRACK_W * 0.5 - 0.35, TRACK_W * 0.5 + 0.35]) {
            const pil = new THREE.Mesh(sharedGeos.pillar, mats.mossStoneMat);
            pil.position.set(px, 2.9, -7);
            pil.castShadow = !isSoftwareGl;
            group.add(pil);
          }
          const lintel = new THREE.Mesh(sharedGeos.archLintel, mats.oldWoodMat);
          lintel.position.set(0, 6.0, -7);
          lintel.castShadow = !isSoftwareGl;
          group.add(lintel);

          const torch = createTorchSconce3D(mats);
          torch.group.position.set((runRand() > 0.5 ? -1 : 1) * (TRACK_W * 0.46), 0, -5.5);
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

        // FAIRNESS GUARANTEE:
        // NEVER spawn lethal spikes, stone walls, logs or maces during Blitz Reverse-Cam
        // OR immediately after a 90° turn/blitz transition!
        if (isBlitzZone) {
          const weaveLane = (idx % 2 === 0 ? -1 : 1) * (runRand() > 0.35 ? 1 : 0);
          spawnCollectibleLine(group, collectibles, disposables, 2.2, 11.8, weaveLane, 0.9, false, runRand() < 0.45);
        } else if (idx >= 2 && !wasTurnBreather) {
          const roll = runRand();

          if (roll < 0.27) {
            // POP-UP FLOOR SPIKES ("Trampas de pinchos que salen para arriba")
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
                const built = createFloorSpikeTrap3D(mats, 1.95);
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
          } else if (roll < 0.46) {
            // OVERHEAD SPIKED LOG GATE (Must Slide under!)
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
            spawnCollectibleLine(group, collectibles, disposables, 4.2, 10.5, Math.floor(runRand() * 3) - 1, 0.42, false, false);
          } else if (roll < 0.63) {
            // SWINGING SPIKED TIMBER PENDULUM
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
          } else if (roll < 0.84) {
            // CRUMBLING DRY-STONE RUIN BARRICADE (Always leaves 1 or 2 clear lanes!)
            const openLane = Math.floor(runRand() * 3) - 1;
            const twoWide = runRand() < 0.45;
            const blocked = twoWide
              ? [-1, 0, 1].filter((l) => l !== openLane)
              : [Math.floor(runRand() * 3) - 1];
            for (const bLane of blocked) {
              const wallG = new THREE.Group();
              const blk = new THREE.Mesh(
                sharedGeos.barricadeBlock,
                isCave ? mats.caveRockMat : mats.mossStoneMat,
              );
              blk.position.y = 0.95;
              blk.castShadow = !isSoftwareGl;
              const topCap = new THREE.Mesh(sharedGeos.arrowBar, mats.oldWoodMat);
              topCap.scale.set(1.12, 1.0, 3.6);
              topCap.position.y = 1.98;
              wallG.add(blk, topCap);
              wallG.position.set(LANE_POS[bLane + 1], 0, -7.2);
              group.add(wallG);
              obstacles.push({
                id: nextObstacleId++,
                kind: 'stone-barricade',
                sLocal: 7.2,
                lanes: [bLane],
                mesh: wallG,
                swingPhase: 0,
                triggeredSpike: false,
                spikeExt: 1,
                hit: false,
                nearMissed: false,
                dispose: () => {},
              });
            }
            const safe = [-1, 0, 1].find((l) => !blocked.includes(l)) ?? 0;
            spawnCollectibleLine(group, collectibles, disposables, 3.4, 10.6, safe, 0.9, false, twoWide);
          } else {
            // Clean sprint stretch with golden coin trail
            spawnCollectibleLine(group, collectibles, disposables, 2.5, 11.5, Math.floor(runRand() * 3) - 1, 0.9, false, false);
          }
        } else {
          // Clean intro / post-turn breather coins!
          spawnCollectibleLine(group, collectibles, disposables, 3.0, 11.0, Math.floor(runRand() * 3) - 1, 0.9, false, false);
        }

        addPineScenery(group, critters, disposables, false, false, isCave, wasTurnBreather);
      }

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

    // Spawn initial 16 segments ahead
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
    let baseSpeed = 14.5; // m/s (~52 km/h feel, accelerates smoothly!)
    let speedMultiplier = 1;
    let yOffset = 0;
    let yVel = 0;
    let isJumping = false;
    let slideTimer = 0;
    let stumbleTimer = 0;
    let boulderDist = 14.2; // meters behind explorer (cleanly behind chase camera!)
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
    let camYaw = DIR_YAW[0];
    let camInit = false;
    const outdoorBg = new THREE.Color(0x18261a);
    const caveBg = new THREE.Color(0x0d1018);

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
      if (!seg) return 'chase-temple';
      if (seg.theme === 'bridge') return 'side-bridge';
      return 'chase-temple';
    };

    // Controls: Screen-relative when inside reverse-boulder view!
    const handleHorizontalInput = (dirInput: -1 | 1) => {
      if (statusRef.current !== 'running') return;
      const curSeg = segments[curSegArrayIdx];
      const upcomingSeg = segments[curSegArrayIdx + 1];

      // Check if we are in or right before a 90° Turn Junction!
      const distToTurn = curSeg?.isTurn
        ? Math.max(0, SEG_LEN * 0.5 - sAlongSeg)
        : upcomingSeg?.isTurn
          ? SEG_LEN - sAlongSeg + SEG_LEN * 0.5
          : 999;

      if (distToTurn <= 12.5) {
        queuedTurn = dirInput;
        sfx.tap();
        return;
      }

      const effectiveAngle =
        camLockRef.current === 'auto'
          ? determineAutoCamAngle(curSeg)
          : camLockRef.current;

      // In reverse-boulder mode, left arrow moves screen-left (+1 in track-right vector!)
      const trackDelta = effectiveAngle === 'reverse-boulder' ? (-dirInput as -1 | 1) : dirInput;
      const next = Math.max(-1, Math.min(1, currentLane + trackDelta)) as -1 | 0 | 1;
      if (next !== currentLane) {
        currentLane = next;
        sfx.tap();
      }
    };

    const handleJumpInput = () => {
      if (statusRef.current !== 'running') return;
      if (!isJumping && yOffset <= 0.05) {
        isJumping = true;
        slideTimer = 0;
        yVel = 12.6;
        sfx.templeJump();
      }
    };

    const handleSlideInput = () => {
      if (statusRef.current !== 'running') return;
      if (isJumping && yOffset > 0.25) {
        // Fast slam down into roll!
        yVel = -24;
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
      const next = order[(order.indexOf(camLockRef.current) + 1) % order.length];
      camLockRef.current = next;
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

    // Keyboard & Touch Swipe Listeners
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
      if (Math.abs(dx) > Math.abs(dy)) {
        handleHorizontalInput(dx < 0 ? -1 : 1);
      } else {
        if (dy < 0) handleJumpInput();
        else handleSlideInput();
      }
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

    // Main Game Loop
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let elapsed = 0;

    const tick = () => {
      if (disposed) return;
      const rawDt = clock.getDelta();
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (statusRef.current === 'running') {
        elapsed += dt;

        // Progressive adventure pacing: builds excitement smoothly up to ~28 m/s
        baseSpeed = Math.min(27.5, 14.2 + totalDistance * 0.0115);
        speedMultiplier =
          (whipTimer > 0 ? 1.38 : 1.0) * (stumbleTimer > 0 ? 0.72 : 1.0);
        const speed = baseSpeed * speedMultiplier;

        const stepDist = speed * dt;
        sAlongSeg += stepDist;
        totalDistance += stepDist;
        score += stepDist * (1 + (combo - 1) * 0.15);

        // Power-up timers
        if (shieldTimer > 0) shieldTimer = Math.max(0, shieldTimer - dt);
        if (magnetTimer > 0) magnetTimer = Math.max(0, magnetTimer - dt);
        if (whipTimer > 0) whipTimer = Math.max(0, whipTimer - dt);
        if (stumbleTimer > 0) stumbleTimer = Math.max(0, stumbleTimer - dt);
        if (bannerTimer > 0) {
          bannerTimer = Math.max(0, bannerTimer - dt);
          if (bannerTimer <= 0) lastBanner = null;
        }
        if (combo > 1) {
          comboDecayTimer -= dt;
          if (comboDecayTimer <= 0) combo = 1;
        }

        // Boulder closes in when stumbling, stays far enough behind camera so view never clips boulder!
        const targetGap = whipTimer > 0 ? 17.5 : stumbleTimer > 0 ? 8.5 : 14.2;
        boulderDist = THREE.MathUtils.damp(
          boulderDist,
          targetGap,
          stumbleTimer > 0 ? 6.5 : 0.72,
          dt,
        );

        // Periodic ground thud while boulder chases closely
        thudTimer -= dt * (speed / 14);
        if (thudTimer <= 0) {
          thudTimer = boulderDist < 9.5 ? 0.42 : 0.74;
          sfx.boulderThud();
        }

        // Smooth Lane Interpolation
        const targetLaneX = LANE_POS[currentLane + 1];
        prevLaneX = laneX;
        laneX = THREE.MathUtils.damp(laneX, targetLaneX, 16, dt);
        const laneLean = THREE.MathUtils.clamp((laneX - prevLaneX) / Math.max(0.001, dt * 8), -1, 1);

        // Jump & Slide Physics
        if (isJumping || yOffset > 0) {
          yOffset += yVel * dt;
          yVel -= 34.0 * dt;
          if (yOffset <= 0) {
            yOffset = 0;
            yVel = 0;
            isJumping = false;
          }
        }
        if (slideTimer > 0) {
          slideTimer = Math.max(0, slideTimer - dt);
        }

        // Handle Segment Advance & 90° Corner Turns!
        let curSeg = segments[curSegArrayIdx];
        if (curSeg) {
          if (curSeg.isTurn) {
            // Execute queued turn right inside the crossroads center zone
            if (sAlongSeg >= TURN_S_LEN && queuedTurn !== null) {
              const valid =
                (queuedTurn === -1 && curSeg.turnLeftOpen) ||
                (queuedTurn === 1 && curSeg.turnRightOpen);
              if (valid) {
                const chosenBranchDelta = queuedTurn === 1 ? 1 : 3;
                const nextSeg = segments[curSegArrayIdx + 1];
                if (nextSeg) {
                  // Align next segment direction to player's chosen fork branch!
                  const centerX = curSeg.originX + DIR_FWD_X[curSeg.dir] * (SEG_LEN * 0.5);
                  const centerZ = curSeg.originZ + DIR_FWD_Z[curSeg.dir] * (SEG_LEN * 0.5);
                  const newDir = (curSeg.dir + chosenBranchDelta) & 3;
                  if (newDir !== nextSeg.dir) {
                    // Re-orient tail chain if player took alternate fork branch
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
                // Turned straight into a sealed wall!
                endRun('wall');
              }
            } else if (sAlongSeg >= 11.6) {
              // Missed the 90-degree turn completely -> crashed into dead-end wall!
              endRun('wall');
            }
          } else if (sAlongSeg >= SEG_LEN) {
            sAlongSeg -= SEG_LEN;
            curSegArrayIdx += 1;
          }
        }

        // Recycle old segments behind boulder & spawn fresh ahead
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
          // Keep totalDistance locked 1:1 to rendered runner track position (zero desync after turns!)
          totalDistance = curSeg.startS + sAlongSeg;
        }
        if (curSeg && statusRef.current === 'running') {
          // Position Runner cleanly in World Space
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

          // Animate Sun & Explorer Torchlight
          sun.position.set(runnerX + 16, 28, runnerZ - 12);
          sun.target.position.copy(_vRunnerPos);
          sun.target.updateMatrixWorld();
          torchLight.position.set(
            runnerX + DIR_RIGHT_X[curSeg.dir] * 0.6,
            yOffset + 1.85,
            runnerZ + DIR_RIGHT_Z[curSeg.dir] * 0.6,
          );
          torchLight.intensity = 2.0 + Math.sin(elapsed * 22) * 0.28;

          // Dust motes drift around explorer
          motePoints.position.set(runnerX, 0, runnerZ);
          motePoints.rotation.y = elapsed * 0.08;

          // Position & Spin Giant Boulder right behind runner along track!
          const bSeg = getSampledWorldPos(Math.max(0, totalDistance - boulderDist), laneX * 0.35, _vBoulderPos);
          boulderRig.group.position.set(_vBoulderPos.x, Math.abs(Math.sin(elapsed * 16)) * 0.09, _vBoulderPos.z);
          if (bSeg) {
            boulderRig.group.rotation.y = DIR_YAW[bSeg.dir];
          }
          boulderSpin -= (speed * dt) / boulderRig.radius;
          boulderRig.coreSpinGroup.rotation.x = boulderSpin;
          boulderRig.dustRing.rotation.z = elapsed * 5.2;
          boulderFillLight.position.set(_vBoulderPos.x, 3.8, _vBoulderPos.z);

          // Current effective camera mode (checked BEFORE updating obstacles for 100% fair reverse-cam safety!)
          const chosenMode: EffectiveCamAngle =
            camLockRef.current === 'auto'
              ? determineAutoCamAngle(curSeg)
              : camLockRef.current;

          if (chosenMode !== lastEffectiveCam) {
            const wasReverse = lastEffectiveCam === 'reverse-boulder';
            lastEffectiveCam = chosenMode;
            if (chosenMode === 'reverse-boulder') {
              lastBanner = '¡FUGA FRONTAL! Sin pinchos delante · ¡Esquiva para reliquias!';
              bannerTimer = 2.4;
            } else {
              if (wasReverse) {
                reverseGraceTimer = 1.9;
                lastBanner = 'Cámara trasera · ¡Vuelven las trampas!';
                bannerTimer = 2.0;
              } else if (chosenMode === 'side-bridge') {
                lastBanner = '¡Puente colgante! Cuidado con las tablas rotas';
                bannerTimer = 1.8;
              } else if (curSeg.isCave) {
                lastBanner = 'Cueva del Pinar · ¡Cuidado con los murciélagos y pinchos!';
                bannerTimer = 2.0;
              }
            }
          }

          if (chosenMode === 'reverse-boulder') {
            reverseGraceTimer = Math.max(reverseGraceTimer, 1.2);
          } else if (reverseGraceTimer > 0) {
            reverseGraceTimer = Math.max(0, reverseGraceTimer - dt);
          }

          const hideHazardsForCamera = chosenMode === 'reverse-boulder' || reverseGraceTimer > 0;

          // Smooth cave / outdoor atmospheric mood without blinding visibility
          if (scene.background instanceof THREE.Color) {
            scene.background.lerp(curSeg.isCave ? caveBg : outdoorBg, Math.min(1, dt * 3.5));
            if (scene.fog instanceof THREE.FogExp2) {
              scene.fog.color.copy(scene.background);
              scene.fog.density = THREE.MathUtils.damp(
                scene.fog.density,
                curSeg.isCave ? 0.0135 : 0.0125,
                4,
                dt,
              );
            }
          }

          // Update active obstacles, pop-up spikes, collapsing planks, wildlife, collectibles & flames
          for (let sIdx = Math.max(0, curSegArrayIdx - 1); sIdx <= Math.min(segments.length - 1, curSegArrayIdx + 3); sIdx++) {
            const seg = segments[sIdx];
            for (const fl of seg.flames) {
              const fScale = 0.85 + Math.sin(elapsed * 19 + seg.index) * 0.2;
              fl.scale.set(fScale, fScale * 1.15, fScale);
            }

            // Animate real flying Eagles (canyon) & Bats (caves)!
            for (const cr of seg.critters) {
              cr.rig.updateFlight(elapsed, cr.phase);
              const tAng = elapsed * cr.speed + cr.phase;
              const ox = Math.cos(tAng) * cr.orbitRx;
              const oz = Math.sin(tAng) * cr.orbitRz;
              const oy = Math.sin(tAng * 1.7) * (cr.kind === 'bat' ? 0.55 : 0.9);
              cr.rig.group.position.set(cr.baseX + ox, cr.baseY + oy, cr.baseZ + oz);
              cr.rig.group.rotation.y = Math.atan2(-Math.sin(tAng) * cr.orbitRx, Math.cos(tAng) * cr.orbitRz);
            }

            // Animate Collapsing Bridge Planks (ahead cracked spans & trailing planks behind boulder!)
            for (const pl of seg.collapsiblePlanks) {
              const plGlobalS = seg.startS + pl.sLocal;
              const dAhead = plGlobalS - totalDistance;
              if (!pl.falling && dAhead <= pl.triggerAheadDist && !(hideHazardsForCamera && pl.triggerAheadDist > 0)) {
                pl.falling = true;
                pl.fallVel = 0.6;
                if (pl.playCrackSfx) {
                  sfx.mineBreak();
                }
              }
              if (pl.falling) {
                pl.fallVel += 22.0 * dt;
                pl.mesh.position.y -= pl.fallVel * dt;
                pl.mesh.rotation.x += pl.rotSpeedX * dt;
                pl.mesh.rotation.z += pl.rotSpeedZ * dt;
              } else if (pl.triggerAheadDist > 0 && dAhead <= pl.triggerAheadDist + 7.5 && !hideHazardsForCamera) {
                // Telegraph shudder before snapping!
                pl.mesh.position.y = pl.baseY + Math.sin(elapsed * 42 + pl.sLocal) * 0.038;
              }
            }

            // Collectibles spin + magnet pull + pickup check
            for (const col of seg.collectibles) {
              if (col.collected) continue;
              col.mesh.rotation.y = elapsed * 2.8 + col.id;
              const colGlobalS = seg.startS + col.sLocal;
              const ds = colGlobalS - totalDistance;

              if (magnetTimer > 0 && Math.abs(ds) < 8.5) {
                col.laneX = THREE.MathUtils.damp(col.laneX, laneX, 14, dt);
                col.y = THREE.MathUtils.damp(col.y, yOffset + 1.0, 14, dt);
                col.mesh.position.set(col.laneX, col.y, -col.sLocal);
              }

              if (Math.abs(ds) < 1.15 && Math.abs(col.laneX - laneX) < 1.18 && Math.abs(col.y - (yOffset + 0.95)) < 1.35) {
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

            // Obstacles & Pop-Up Spikes!
            for (const obs of seg.obstacles) {
              const obsGlobalS = seg.startS + obs.sLocal;
              const distAhead = obsGlobalS - totalDistance;

              if (obs.kind === 'floor-spikes' && obs.spikeRig) {
                if (hideHazardsForCamera) {
                  // When camera faces front/backwards, keep spikes safely recessed underground!
                  obs.triggeredSpike = false;
                  obs.spikeExt = THREE.MathUtils.damp(obs.spikeExt, 0, 16, dt);
                  obs.spikeRig.setExtension(obs.spikeExt);
                } else {
                  if (distAhead <= 16.5 && !obs.triggeredSpike) {
                    obs.triggeredSpike = true;
                    sfx.spikePop();
                  }
                  const targetExt = obs.triggeredSpike ? 1.0 : 0;
                  obs.spikeExt = THREE.MathUtils.damp(obs.spikeExt, targetExt, 18, dt);
                  obs.spikeRig.setExtension(obs.spikeExt);
                }
              } else if (obs.kind === 'swinging-mace' && obs.pendulumPivot) {
                const swingAngle = Math.sin(elapsed * 2.85 + obs.swingPhase) * 0.62;
                obs.pendulumPivot.rotation.z = swingAngle;
                obs.lanes = [Math.round(Math.sin(swingAngle) * 2.1)];
              }

              // Hide lethal forward walls/maces when reverse camera is active so player is never blindsided
              if (hideHazardsForCamera) {
                obs.mesh.visible = obs.kind === 'floor-spikes';
                continue;
              } else {
                obs.mesh.visible = true;
              }

              // Recessed floor spikes still underground NEVER stab the player
              if (obs.kind === 'floor-spikes' && obs.spikeExt < 0.42) {
                continue;
              }

              // Near-miss rush reward when dodging very close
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
                  if (obs.kind === 'floor-spikes') {
                    cleared = yOffset >= 0.72;
                  } else if (obs.kind === 'overhead-log') {
                    cleared = slideTimer > 0;
                  } else if (obs.kind === 'broken-bridge') {
                    cleared = yOffset >= 0.25;
                  } else if (obs.kind === 'swinging-mace') {
                    cleared = yOffset >= 1.35 || slideTimer > 0;
                  } else if (obs.kind === 'stone-barricade') {
                    cleared = yOffset >= 1.78;
                  }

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

          // Smooth Damped Fair Camera Angles (Strictly forward of Boulder & strictly inside Tree corridor!)
          const targetDirYaw = DIR_YAW[curSeg.dir];
          camYaw += shortestAngleDiff(camYaw, targetDirYaw) * Math.min(1, 10.5 * dt);
          const fX = -Math.sin(camYaw);
          const fZ = -Math.cos(camYaw);
          const rX = Math.cos(camYaw);
          const rZ = -Math.sin(camYaw);

          const shakeAmt =
            boulderDist < 10.5 ? Math.min(0.2, ((10.5 - boulderDist) / 4.0) * 0.18) : 0;
          const shakeX = (Math.random() - 0.5) * shakeAmt;
          const shakeY = (Math.random() - 0.5) * shakeAmt;

          if (chosenMode === 'reverse-boulder') {
            // Front camera toggled via [C] showing explorer sprinting away from gigantic rolling boulder!
            _vCamTarget.set(
              runnerX + fX * 10.2 + rX * (laneX * 0.28) + shakeX,
              3.45 + yOffset * 0.28 + shakeY,
              runnerZ + fZ * 10.2 + rZ * (laneX * 0.28),
            );
            _vLookTarget.set(
              runnerX - fX * 5.2,
              1.65 + yOffset * 0.22,
              runnerZ - fZ * 5.2,
            );
          } else if (chosenMode === 'side-bridge') {
            // Clean 3/4 Gorge Bridge Camera strictly inside canyon corridor (zero trees or boulder blocking!)
            _vCamTarget.set(
              runnerX + rX * 4.35 - fX * 5.1 + shakeX,
              4.95 + yOffset * 0.3 + shakeY,
              runnerZ + rZ * 4.35 - fZ * 5.1,
            );
            _vLookTarget.set(
              runnerX + fX * 13.0,
              1.05 + yOffset * 0.25,
              runnerZ + fZ * 13.0,
            );
          } else if (chosenMode === 'hero-overhead') {
            _vCamTarget.set(
              runnerX - fX * 4.9 + shakeX,
              8.6 + yOffset * 0.28 + shakeY,
              runnerZ - fZ * 4.9,
            );
            _vLookTarget.set(
              runnerX + fX * 12.5,
              1.05,
              runnerZ + fZ * 12.5,
            );
          } else {
            // Crisp Forward Chase Cam strictly AHEAD of the giant boulder (never occluded!)
            const backDist = curSeg.isCave ? 4.9 : 5.3;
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
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _vCamTarget.x, 11.5, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _vCamTarget.y, 11.5, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _vCamTarget.z, 11.5, dt);
          }
          camera.lookAt(_vLookTarget);

          const targetFov = THREE.MathUtils.clamp(66 + (speed - 14) * 0.7, 66, 76);
          if (Math.abs(camera.fov - targetFov) > 0.15) {
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
            camera.updateProjectionMatrix();
          }

          // Throttled HUD React state sync (~12 Hz)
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
              turnSeg && distTurn <= 12.5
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
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);

      segments.forEach((s) => disposeSegment(s));
      Object.values(sharedGeos).forEach((g) => g.dispose());
      creekMat.dispose();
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
      {/* Dedicated Isolated WebGL Container (Zero React children inside!) */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full touch-none" />

      {/* Minimal Top HUD Strip (Zero backdrop-filter over WebGL + tabular numerals) */}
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

      {/* Center-Top Lightweight Contextual Banners (Corner Turn Prompt / Active Power-ups) */}
      <div className="relative z-10 pointer-events-none flex flex-col items-center gap-2 mt-3 px-4">
        {hud.stumbleWarning && runStatus === 'running' && (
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

        {hud.phaseBanner && !hud.cornerPrompt && runStatus === 'running' && (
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

      {/* Bottom kept clean — touch swipes (up/down/left/right) and keyboard arrows operate directly on canvas */}

      {/* Pause Overlay */}
      {runStatus === 'paused' && (
        <div className="fixed inset-0 z-20 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#1d1712] border border-amber-500/40 p-5 text-center space-y-4 shadow-2xl">
            <Compass className="w-9 h-9 text-amber-400 mx-auto" />
            <h3 className="font-display text-xl font-black text-amber-100">Expedición en Pausa</h3>
            <p className="text-xs text-stone-300">
              Recuerda esquivar o saltar las trampas de pinchos cuando brillen en rojo, deslizarte bajo los troncos y girar en las esquinas de piedra seca.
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
