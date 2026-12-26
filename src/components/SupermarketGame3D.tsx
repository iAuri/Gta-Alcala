import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Banknote,
  Heart,
  ScanBarcode,
  ShieldAlert,
  ShoppingBasket,
  Timer,
  Trophy,
  X,
} from 'lucide-react';
import {
  createAvatarRig,
  createLabelSprite,
  createStudioRenderer,
  disposeObject3D,
  type AvatarRig,
} from '../game/threeShared.ts';
import {
  buildSupermarketInterior3D,
  createProductMesh3D,
  updatePosScreen,
} from '../game/supermarketScene3D.ts';
import {
  SUPERMARKET_DAILY_CAP,
  SUPERMARKET_MAX_STRIKES,
  SUPERMARKET_PRODUCTS,
  computeCheckoutRewardGzc,
  computeThiefCatchRewardGzc,
  getSupermarketSpeedFactor,
  type SupermarketEventResponse,
  type SupermarketProductDef,
  type SupermarketStartResponse,
} from '../shared/supermarket.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import type { BootstrapResponse } from '../shared/types.ts';

export interface SupermarketShiftSummary {
  earnedThisShift: number;
  checkouts: number;
  thievesCaught: number;
  thievesEscaped: number;
  bestStreak: number;
  maxWave: number;
  hitCap: boolean;
  practice: boolean;
}

interface SupermarketGame3DProps {
  initialEarnedToday: number;
  onShiftComplete: (summary: SupermarketShiftSummary) => void;
  onStateSync?: (state: BootstrapResponse) => void;
  onCancel: () => void;
}

interface ActiveCustomer {
  id: number;
  rig: AvatarRig;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  phase: 'entering' | 'queue' | 'checkout' | 'leaving';
  items: SupermarketProductDef[];
  patience: number;
  maxPatience: number;
  impatient: boolean;
  badge?: THREE.Sprite;
  bobPhase: number;
}

interface ActiveBeltItem {
  id: number;
  product: SupermarketProductDef;
  mesh: THREE.Group;
  hitProxy: THREE.Mesh;
  x: number;
  targetX: number;
  scanned: boolean;
  flyT: number; // >0 once scanned and flying to the paper bag
  startPos: THREE.Vector3;
}

interface ActiveThief {
  id: number;
  rig: AvatarRig;
  productMesh: THREE.Group;
  badge: THREE.Sprite;
  hitProxy: THREE.Mesh;
  x: number;
  z: number;
  stage: 'sneaking' | 'fleeing' | 'caught';
  difficulty: 'easy' | 'hard';
  stageTimer: number;
  speed: number;
  valueGzc: number;
  waypoints: [number, number][];
  wpIdx: number;
}

interface FloatingBanner {
  id: number;
  text: string;
  sub: string;
  tone: 'cash' | 'thief' | 'warn';
}

const CUSTOMER_SHIRTS = [
  '#2563eb', '#e11d48', '#16a34a', '#9333ea', '#0284c7', '#ca8a04', '#475569', '#ea580c',
  '#0d9488', '#be185d', '#4f46e5', '#65a30d', '#dc2626', '#1e293b', '#c2410c', '#0369a1',
];
const CUSTOMER_HATS = ['none', 'none', 'none', 'none', 'gorra', 'sombrero'];

// Every thief ALWAYS enters from the LEFT wall and flees RIGHT toward the EAS exit door (x: 12.8, z: 2.25).
const THIEF_EASY_ROUTES: [number, number][][] = [
  // Runs in plain sight across the main aisle right in front of the shelves
  [
    [-11.0, -1.25],
    [-4.8, -1.1],
    [1.8, -0.95],
    [7.2, 0.85],
    [12.8, 2.25],
  ],
  [
    [-11.0, -1.95],
    [-4.2, -1.65],
    [3.1, -1.35],
    [8.2, 1.3],
    [12.8, 2.25],
  ],
];

const THIEF_HARD_ROUTES: [number, number][][] = [
  // Sneaks behind the produce tables and gondolas, peeking through the center gap
  [
    [-11.0, -6.8],
    [-6.8, -9.2],
    [0.3, -9.3],
    [5.2, -8.8],
    [6.6, -1.4],
    [10.1, 2.0],
    [12.8, 2.25],
  ],
  // Weaves behind produce & central processed-food shelves toward bakery
  [
    [-11.0, -4.9],
    [-5.2, -8.6],
    [0.3, -5.6],
    [5.2, -6.6],
    [6.5, 0.25],
    [10.1, 2.1],
    [12.8, 2.25],
  ],
  // Stealth back wall dairy lane, only clearly visible between aisles & near exit
  [
    [-11.0, -9.5],
    [0.3, -9.8],
    [5.7, -9.3],
    [6.6, -1.9],
    [10.1, 2.2],
    [12.8, 2.25],
  ],
];

// Reusable math objects (zero GC in render loop)
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _bagTarget = new THREE.Vector3(2.55, 1.55, 2.16);

export const SupermarketGame3D: React.FC<SupermarketGame3DProps> = ({
  initialEarnedToday,
  onShiftComplete,
  onStateSync,
  onCancel,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const actionsRef = useRef<{
    scanOrCheckout: () => void;
    panLeft: (on: boolean) => void;
    panRight: (on: boolean) => void;
  }>({
    scanOrCheckout: () => {},
    panLeft: () => {},
    panRight: () => {},
  });

  const onShiftCompleteRef = useRef(onShiftComplete);
  onShiftCompleteRef.current = onShiftComplete;
  const onStateSyncRef = useRef(onStateSync);
  onStateSyncRef.current = onStateSync;

  const [showHint, setShowHint] = useState(true);
  const [banners, setBanners] = useState<FloatingBanner[]>([]);
  const [gameOver, setGameOver] = useState<SupermarketShiftSummary | null>(null);
  const [hud, setHud] = useState({
    earnedToday: initialEarnedToday,
    remainingCap: Math.max(0, SUPERMARKET_DAILY_CAP - initialEarnedToday),
    practice: initialEarnedToday >= SUPERMARKET_DAILY_CAP,
    shiftGzc: 0,
    checkouts: 0,
    thievesCaught: 0,
    thievesEscaped: 0,
    streak: 0,
    wave: 1,
    speedFactor: 1,
    lives: SUPERMARKET_MAX_STRIKES,
    beltRemaining: 0,
    beltReadyToPay: false,
    beltTotalGzc: 0,
    activeThiefCount: 0,
    patiencePct: 100,
    hasActiveCustomer: false,
    activeCustomerImpatient: false,
  });

  useEffect(() => {
    const t = window.setTimeout(() => setShowHint(false), 5000);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const studio = createStudioRenderer(mount);
    const { renderer, isSoftwareGl, envMap, maxAnisotropy: maxAniso } = studio;
    const scene = new THREE.Scene();
    scene.environment = envMap;
    scene.background = new THREE.Color(0xdbeafe);
    scene.fog = new THREE.Fog(0xdbeafe, 18, 42);

    const camera = new THREE.PerspectiveCamera(
      56,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.1,
      65,
    );
    camera.position.set(0.35, 3.02, 5.55);

    const refs = buildSupermarketInterior3D(scene, maxAniso, isSoftwareGl);

    // Pre-warm shaders on hardware GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Backend session state
    let sessionId = '';
    let practiceMode = initialEarnedToday >= SUPERMARKET_DAILY_CAP;
    let earnedToday = initialEarnedToday;
    let remainingCap = Math.max(0, SUPERMARKET_DAILY_CAP - initialEarnedToday);
    let syncHud: () => void = () => {};

    const pushBanner = (text: string, sub: string, tone: FloatingBanner['tone']) => {
      const id = Date.now() + Math.floor(Math.random() * 10000);
      setBanners((prev) => [{ id, text, sub, tone }, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setBanners((prev) => prev.filter((b) => b.id !== id));
      }, 2400);
    };

    void (async () => {
      try {
        const res = await authFetch('/api/supermarket/start', { method: 'POST' });
        if (!res.ok) return;
        const data = (await res.json()) as SupermarketStartResponse;
        sessionId = data.sessionId;
        practiceMode = data.practice;
        earnedToday = data.earnedToday;
        remainingCap = data.remainingCap;
        syncHud();
      } catch {
        // Fallback offline/dev safety
      }
    })();

    const reportEvent = async (kind: 'checkout' | 'thief_caught', itemCount: number, waveVal: number, streakVal: number) => {
      const expected =
        kind === 'checkout'
          ? computeCheckoutRewardGzc(itemCount, waveVal, streakVal)
          : computeThiefCatchRewardGzc(waveVal, streakVal);

      if (!sessionId) {
        if (!practiceMode && remainingCap > 0) {
          const gained = Math.min(expected, remainingCap);
          earnedToday += gained;
          remainingCap = Math.max(0, SUPERMARKET_DAILY_CAP - earnedToday);
          shiftGzc += gained;
          if (remainingCap <= 0) practiceMode = true;
          pushBanner(
            kind === 'thief_caught' ? '¡Ladrón atrapado!' : '¡Cobro perfecto!',
            `+${gained} GZC`,
            kind === 'thief_caught' ? 'thief' : 'cash',
          );
        } else {
          pushBanner(
            kind === 'thief_caught' ? '¡Ladrón atrapado!' : '¡Cobro completado!',
            'Práctica (tope 2,5k alcanzado)',
            'cash',
          );
        }
        syncHud();
        return;
      }

      try {
        const res = await authFetch('/api/supermarket/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            kind,
            itemCount,
            wave: waveVal,
            streak: streakVal,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as SupermarketEventResponse;
        earnedToday = data.earnedToday;
        remainingCap = data.remainingCap;
        practiceMode = data.practice;
        if (data.rewardGzc > 0) {
          shiftGzc += data.rewardGzc;
        }
        if (data.state) {
          onStateSyncRef.current?.(data.state);
        }
        pushBanner(
          kind === 'thief_caught' ? '¡Ladrón atrapado!' : '¡Cobro perfecto!',
          data.practice || data.rewardGzc <= 0 ? 'Práctica (tope 2,5k)' : `+${data.rewardGzc} GZC`,
          kind === 'thief_caught' ? 'thief' : 'cash',
        );
        if (data.hitCap && !hitCapNotified) {
          hitCapNotified = true;
          pushBanner('¡Tope diario 2.500 GZC!', 'Puedes seguir jugando en práctica', 'warn');
        }
        syncHud();
      } catch {
        // Ignore transient network drops
      }
    };

    // Game runtime state
    let disposed = false;
    let ended = false;
    let hitCapNotified = initialEarnedToday >= SUPERMARKET_DAILY_CAP;
    let nextId = 1;
    let elapsed = 0;
    let frameId = 0;
    let lastTs = performance.now();

    let shiftGzc = 0;
    let checkouts = 0;
    let thievesCaught = 0;
    let thievesEscaped = 0;
    let streak = 0;
    let bestStreak = 0;
    let wave = 1;
    let totalActions = 0;
    let lives = SUPERMARKET_MAX_STRIKES;

    let camYawTarget = -0.14;
    let camYaw = -0.14;
    let panLeftHeld = false;
    let panRightHeld = false;
    let dragging = false;
    let lastPointerX = 0;
    let downX = 0;
    let downY = 0;
    let movedDist = 0;

    let laserFlash = 0;
    let alarmFlash = 0;
    let doorOpenAmt = 0;

    let customerSpawnTimer = 0.7;
    let thiefSpawnTimer = 6.2;

    const customers: ActiveCustomer[] = [];
    const beltItems: ActiveBeltItem[] = [];
    const thieves: ActiveThief[] = [];
    const beltHitProxies: THREE.Mesh[] = [];
    const thiefHitProxies: THREE.Mesh[] = [];

    const invisibleMat = new THREE.MeshBasicMaterial({
      visible: false,
    });

    syncHud = () => {
      const activeCust = customers.find((c) => c.phase === 'checkout') ?? null;
      const unscanned = beltItems.filter((b) => !b.scanned);
      const beltTotalGzc = unscanned.reduce((sum, b) => sum + b.product.priceGzc, 0) +
        beltItems.filter((b) => b.scanned).reduce((sum, b) => sum + b.product.priceGzc, 0);
      const readyToPay = Boolean(activeCust && beltItems.length > 0 && unscanned.length === 0);

      setHud({
        earnedToday,
        remainingCap,
        practice: practiceMode,
        shiftGzc,
        checkouts,
        thievesCaught,
        thievesEscaped,
        streak,
        wave,
        speedFactor: Number(getSupermarketSpeedFactor(wave).toFixed(2)),
        lives,
        beltRemaining: unscanned.length,
        beltReadyToPay: readyToPay,
        beltTotalGzc,
        activeThiefCount: thieves.filter((t) => t.stage !== 'caught').length,
        patiencePct: activeCust ? Math.max(0, Math.min(100, Math.round((activeCust.patience / activeCust.maxPatience) * 100))) : 100,
        hasActiveCustomer: Boolean(activeCust),
        activeCustomerImpatient: Boolean(activeCust?.impatient),
      });
    };

    const refreshPos = (alert = false) => {
      const activeCust = customers.find((c) => c.phase === 'checkout') ?? null;
      const totalItems = beltItems.length;
      const scannedCount = beltItems.filter((b) => b.scanned).length;
      const totalGzc = activeCust
        ? computeCheckoutRewardGzc(totalItems || activeCust.items.length, wave, streak)
        : 0;
      const status = alert
        ? '¡ALGUIEN ROBA EN LA SALIDA!'
        : !activeCust
          ? 'Esperando siguiente cliente…'
          : scannedCount < totalItems
            ? 'Escanea productos en la cinta'
            : '¡Listo! Pulsa COBRAR';
      updatePosScreen(refs, {
        status,
        scannedCount,
        totalItems,
        totalGzc,
        wave,
        alert,
      });
    };

    const finishShift = () => {
      if (ended) return;
      ended = true;
      const summary: SupermarketShiftSummary = {
        earnedThisShift: shiftGzc,
        checkouts,
        thievesCaught,
        thievesEscaped,
        bestStreak,
        maxWave: wave,
        hitCap: remainingCap <= 0,
        practice: practiceMode,
      };
      setGameOver(summary);
      onShiftCompleteRef.current(summary);
    };

    const loseLife = (reason: string) => {
      if (ended) return;
      lives = Math.max(0, lives - 1);
      streak = 0;
      sfx.marketEscape();
      pushBanner('¡Aviso!', reason, 'warn');
      syncHud();
      if (lives <= 0) {
        finishShift();
      }
    };

    const advanceWaveIfReady = () => {
      totalActions += 1;
      const nextWave = 1 + Math.floor(totalActions / 3);
      if (nextWave > wave) {
        wave = nextWave;
        pushBanner(`Ritmo x${getSupermarketSpeedFactor(wave).toFixed(2)}`, 'Clientes más rápidos', 'cash');
      }
    };

    const clearBeltItems = () => {
      for (const b of beltItems) {
        scene.remove(b.mesh);
        scene.remove(b.hitProxy);
        disposeObject3D(b.mesh);
      }
      beltItems.length = 0;
      beltHitProxies.length = 0;
    };

    const spawnBeltForCustomer = (cust: ActiveCustomer) => {
      clearBeltItems();
      const spacing = 0.72;
      const startX = -2.65;
      cust.items.forEach((product, idx) => {
        const mesh = createProductMesh3D(product, maxAniso);
        const targetX = 0.65 - idx * spacing;
        mesh.position.set(startX - idx * 0.65, 1.05, 2.12);
        scene.add(mesh);

        const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.85, 0.72), invisibleMat);
        hitProxy.position.set(mesh.position.x, 1.38, 2.12);
        const id = nextId++;
        hitProxy.userData = { beltId: id };
        scene.add(hitProxy);
        beltHitProxies.push(hitProxy);

        beltItems.push({
          id,
          product,
          mesh,
          hitProxy,
          x: mesh.position.x,
          targetX,
          scanned: false,
          flyT: 0,
          startPos: new THREE.Vector3(),
        });
      });
      refreshPos(thieves.some((t) => t.stage === 'fleeing'));
      syncHud();
    };

    const spawnCustomer = () => {
      if (customers.filter((c) => c.phase !== 'leaving').length >= 3) return;
      const shirt = CUSTOMER_SHIRTS[Math.floor(Math.random() * CUSTOMER_SHIRTS.length)];
      const hat = CUSTOMER_HATS[Math.floor(Math.random() * CUSTOMER_HATS.length)];
      const rig = createAvatarRig({
        shirtColor: shirt,
        hatStyle: hat,
        seed: nextId * 97 + Math.floor(Math.random() * 999),
        scale: 1.24,
        castShadow: !isSoftwareGl,
      });
      const spawnX = -4.2 - Math.random() * 1.4;
      const spawnZ = -2.6 - Math.random() * 1.8;
      rig.group.position.set(spawnX, 0, spawnZ);
      scene.add(rig.group);

      const minItems = Math.min(2, 1 + Math.floor(wave / 4));
      const maxItems = Math.min(5, 2 + Math.floor(wave / 2));
      const count = minItems + Math.floor(Math.random() * (maxItems - minItems + 1));
      const items: SupermarketProductDef[] = [];
      for (let i = 0; i < count; i++) {
        items.push(SUPERMARKET_PRODUCTS[Math.floor(Math.random() * SUPERMARKET_PRODUCTS.length)]);
      }

      const spd = getSupermarketSpeedFactor(wave);
      const basePatience = Math.max(10.5, 20.5 - (spd - 1) * 6.5);
      const impatientChance = Math.min(0.48, 0.34 + (wave - 1) * 0.03);
      const impatient = Math.random() < impatientChance;
      const maxPatience = impatient
        ? Math.max(5.2, basePatience * (0.4 + Math.random() * 0.12))
        : basePatience;

      let badge: THREE.Sprite | undefined;
      if (impatient) {
        badge = createLabelSprite('¡CON PRISA!', {
          bg: 'rgba(194, 65, 12, 0.96)',
          border: '#fde047',
          color: '#ffffff',
          scale: 0.0135,
        });
        badge.position.set(0, 2.66, 0);
        rig.group.add(badge);
      }

      customers.push({
        id: nextId++,
        rig,
        x: spawnX,
        z: spawnZ,
        targetX: -1.1,
        targetZ: 0.72,
        phase: 'entering',
        items,
        patience: maxPatience,
        maxPatience,
        impatient,
        badge,
        bobPhase: Math.random() * Math.PI * 2,
      });
    };

    const spawnThief = () => {
      if (thieves.filter((t) => t.stage !== 'caught').length >= 2) return;
      const hardChance = Math.min(0.65, 0.42 + (wave - 1) * 0.05);
      const difficulty: 'easy' | 'hard' = Math.random() < hardChance ? 'hard' : 'easy';
      const routePool = difficulty === 'hard' ? THIEF_HARD_ROUTES : THIEF_EASY_ROUTES;
      const route = routePool[Math.floor(Math.random() * routePool.length)];
      const [sx, sz] = route[0];

      const highValuePool = SUPERMARKET_PRODUCTS.filter((p) => p.priceGzc >= 22);
      const stolen = highValuePool[Math.floor(Math.random() * highValuePool.length)] ?? SUPERMARKET_PRODUCTS[0];

      const rig = createAvatarRig({
        shirtColor: Math.random() < 0.6 ? '#111827' : '#1f2937',
        hatStyle: 'none',
        masked: true,
        seed: nextId * 131 + Math.floor(Math.random() * 999),
        scale: 1.28,
        castShadow: !isSoftwareGl,
      });
      rig.group.position.set(sx, 0, sz);
      scene.add(rig.group);

      // Carry the stolen product conspicuously in front of them
      const productMesh = createProductMesh3D(stolen, maxAniso);
      productMesh.position.set(0.32, 1.05, 0.34);
      productMesh.scale.setScalar(0.95);
      rig.group.add(productMesh);

      const spd = getSupermarketSpeedFactor(wave);
      const speedRoll = Math.random();
      const lightningChance = Math.min(0.28, 0.18 + (wave - 1) * 0.025);
      const fastChance = Math.min(0.38, 0.30 + (wave - 1) * 0.02);
      const speedTier: 'normal' | 'fast' | 'lightning' =
        speedRoll < lightningChance
          ? 'lightning'
          : speedRoll < lightningChance + fastChance
            ? 'fast'
            : 'normal';
      const speedMult =
        speedTier === 'lightning'
          ? 1.95 + Math.random() * 0.35
          : speedTier === 'fast'
            ? 1.48 + Math.random() * 0.24
            : 1;

      const diffLabel = difficulty === 'hard' ? 'DIFÍCIL' : 'FÁCIL';
      const badgeText =
        speedTier === 'lightning'
          ? `¡MUY RÁPIDO! · ${diffLabel}`
          : speedTier === 'fast'
            ? `¡LADRÓN RÁPIDO! · ${diffLabel}`
            : `¡LADRÓN! · ${diffLabel}`;

      const badge = createLabelSprite(badgeText, {
        bg:
          speedTier === 'lightning'
            ? 'rgba(153, 27, 27, 0.98)'
            : difficulty === 'hard'
              ? 'rgba(127, 29, 29, 0.96)'
              : 'rgba(185, 28, 28, 0.96)',
        border:
          speedTier === 'lightning'
            ? '#fde047'
            : speedTier === 'fast'
              ? '#fb923c'
              : difficulty === 'hard'
                ? '#fca5a5'
                : '#fef08a',
        color: '#ffffff',
        scale: 0.015,
      });
      badge.position.set(0, 2.75, 0);
      rig.group.add(badge);

      // Generous touch target so tapping a moving masked thief with a finger feels snappy
      const hitRadius = difficulty === 'easy' ? 1.08 : 0.94;
      const hitProxy = new THREE.Mesh(new THREE.CylinderGeometry(hitRadius, hitRadius, 3.05, 10), invisibleMat);
      const id = nextId++;
      hitProxy.userData = { thiefId: id };
      hitProxy.position.set(sx, 1.52, sz);
      scene.add(hitProxy);
      thiefHitProxies.push(hitProxy);

      thieves.push({
        id,
        rig,
        productMesh,
        badge,
        hitProxy,
        x: sx,
        z: sz,
        stage: 'sneaking',
        difficulty,
        stageTimer: speedTier === 'lightning' ? 0.1 : speedTier === 'fast' ? 0.2 : 0.35,
        speed: ((difficulty === 'hard' ? 3.1 : 2.8) + (spd - 1) * 1.15) * speedMult,
        valueGzc: stolen.priceGzc,
        waypoints: route.slice(1),
        wpIdx: 0,
      });

      sfx.marketAlarm();
      alarmFlash = 1.6;
      pushBanner(
        speedTier === 'lightning'
          ? `¡Ladrón MUY rápido · ${difficulty === 'hard' ? 'Difícil' : 'Fácil'}!`
          : speedTier === 'fast'
            ? `¡Ladrón rápido · ${difficulty === 'hard' ? 'Difícil' : 'Fácil'}!`
            : difficulty === 'hard'
              ? '¡Ladrón enmascarado · Difícil!'
              : '¡Ladrón enmascarado · Fácil!',
        difficulty === 'hard'
          ? 'Se cuela tras las estanterías · ¡Tócalo!'
          : 'Cruza por delante hacia la salida · ¡Tócalo!',
        'warn',
      );
      refreshPos(true);
      syncHud();
    };

    const completeActiveCheckout = () => {
      const cust = customers.find((c) => c.phase === 'checkout');
      if (!cust) return;
      const unscanned = beltItems.filter((b) => !b.scanned);
      if (unscanned.length > 0) return;

      const count = Math.max(1, cust.items.length);
      sfx.marketCash();
      checkouts += 1;
      streak += 1;
      if (streak > bestStreak) bestStreak = streak;
      advanceWaveIfReady();
      void reportEvent('checkout', count, wave, streak);

      clearBeltItems();
      if (cust.badge) cust.badge.visible = false;
      cust.phase = 'leaving';
      cust.targetX = 12.6;
      cust.targetZ = 2.25;
      refreshPos(thieves.some((t) => t.stage === 'fleeing'));
      syncHud();
    };

    const scanBeltItem = (beltId?: number) => {
      if (ended) return;
      const cust = customers.find((c) => c.phase === 'checkout');
      if (!cust) return;
      const target =
        beltId !== undefined
          ? beltItems.find((b) => b.id === beltId && !b.scanned)
          : beltItems.find((b) => !b.scanned);
      if (!target) {
        completeActiveCheckout();
        return;
      }

      target.scanned = true;
      target.flyT = 0.001;
      target.startPos.copy(target.mesh.position);
      laserFlash = 0.24;
      sfx.marketScan();

      const remaining = beltItems.filter((b) => !b.scanned).length;
      if (remaining === 0) {
        // Give instant crisp feedback on final scan & allow 1-tap checkout (or tap register)
        refreshPos(thieves.some((t) => t.stage === 'fleeing'));
        syncHud();
        return;
      }
      refreshPos(thieves.some((t) => t.stage === 'fleeing'));
      syncHud();
    };

    const catchThiefById = (thiefId?: number) => {
      if (ended) return;
      const target =
        thiefId !== undefined
          ? thieves.find((t) => t.id === thiefId && t.stage !== 'caught')
          : thieves
              .filter((t) => t.stage !== 'caught')
              .sort((a, b) => b.x - a.x)[0];
      if (!target) return;

      target.stage = 'caught';
      target.stageTimer = 0.35;
      sfx.marketCatch();
      thievesCaught += 1;
      streak += 1;
      if (streak > bestStreak) bestStreak = streak;
      advanceWaveIfReady();
      void reportEvent('thief_caught', 1, wave, streak);

      target.badge.visible = false;
      const idx = thiefHitProxies.indexOf(target.hitProxy);
      if (idx !== -1) thiefHitProxies.splice(idx, 1);
      scene.remove(target.hitProxy);
      refreshPos(thieves.some((t) => t.stage === 'fleeing'));
      syncHud();
    };

    actionsRef.current = {
      scanOrCheckout: () => {
        const cust = customers.find((c) => c.phase === 'checkout');
        if (!cust) return;
        const nextUnscanned = beltItems.find((b) => !b.scanned);
        if (nextUnscanned) {
          scanBeltItem(nextUnscanned.id);
        } else {
          completeActiveCheckout();
        }
      },
      panLeft: (on) => {
        panLeftHeld = on;
      },
      panRight: (on) => {
        panRightHeld = on;
      },
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (ended) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        e.preventDefault();
        actionsRef.current.scanOrCheckout();
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        panLeftHeld = true;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        panRightHeld = true;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') panLeftHeld = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') panRightHeld = false;
    };

    const dom = renderer.domElement;
    const handlePointerDown = (e: PointerEvent) => {
      dragging = true;
      lastPointerX = e.clientX;
      downX = e.clientX;
      downY = e.clientY;
      movedDist = 0;
    };
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastPointerX;
      lastPointerX = e.clientX;
      movedDist += Math.abs(dx) + Math.abs(e.movementY || 0);
      camYawTarget = THREE.MathUtils.clamp(camYawTarget - dx * 0.0032, -0.78, 0.45);
    };
    const handlePointerUp = (e: PointerEvent) => {
      const wasClick = movedDist < 22 && Math.hypot(e.clientX - downX, e.clientY - downY) < 22;
      dragging = false;
      if (!wasClick || ended) return;

      const rect = dom.getBoundingClientRect();
      _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);

      // 1. Prioritize catching a fleeing thief!
      if (thiefHitProxies.length > 0) {
        const thiefHits = _raycaster.intersectObjects(thiefHitProxies, false);
        if (thiefHits.length > 0) {
          const thiefId = Number(thiefHits[0].object.userData?.thiefId);
          if (thiefId) {
            catchThiefById(thiefId);
            return;
          }
        }
      }

      // 2. Scan belt item
      if (beltHitProxies.length > 0) {
        const beltHits = _raycaster.intersectObjects(beltHitProxies, false);
        if (beltHits.length > 0) {
          const beltId = Number(beltHits[0].object.userData?.beltId);
          if (beltId) {
            scanBeltItem(beltId);
            return;
          }
        }
      }

      // 3. Fallback convenience: tapping near checkout when ready pays out
      const cust = customers.find((c) => c.phase === 'checkout');
      if (cust && beltItems.every((b) => b.scanned) && beltItems.length > 0) {
        completeActiveCheckout();
      }
    };

    const handleResize = () => {
      if (!mount) return;
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('resize', handleResize);
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    // Seed initial shopper immediately so the supermarket feels alive on frame 1
    spawnCustomer();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = (now = performance.now()) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      const spd = getSupermarketSpeedFactor(wave);

      // Camera panning (keyboard + smooth exponential damping)
      if (panLeftHeld) camYawTarget = THREE.MathUtils.clamp(camYawTarget + 1.35 * dt, -0.78, 0.45);
      if (panRightHeld) camYawTarget = THREE.MathUtils.clamp(camYawTarget - 1.35 * dt, -0.78, 0.45);
      camYaw = THREE.MathUtils.damp(camYaw, camYawTarget, 7.5, dt);
      const lookX = camera.position.x - Math.sin(camYaw) * 9.5;
      const lookZ = camera.position.z - Math.cos(camYaw) * 9.5;
      camera.lookAt(lookX, 1.55, lookZ);

      // Animate conveyor belt UV scroll when active unscanned items advance
      const unscannedExists = beltItems.some((b) => !b.scanned && b.x < b.targetX - 0.02);
      if (unscannedExists) {
        refs.beltTexture.offset.x -= dt * 0.65 * spd;
      }

      // Laser scanner flash animation
      if (laserFlash > 0) {
        laserFlash = Math.max(0, laserFlash - dt);
        const a = laserFlash / 0.24;
        (refs.scannerBeam.material as THREE.MeshBasicMaterial).opacity = a * 0.72;
        refs.scannerLight.intensity = a * 5.2;
      } else {
        (refs.scannerBeam.material as THREE.MeshBasicMaterial).opacity = 0;
        refs.scannerLight.intensity = 0;
      }

      // EAS Antitheft beacon pulse when a thief is active
      const anyFleeing = thieves.some((t) => t.stage === 'fleeing' || t.stage === 'sneaking');
      if (alarmFlash > 0) alarmFlash = Math.max(0, alarmFlash - dt);
      const beaconPower = anyFleeing
        ? 0.6 + Math.abs(Math.sin(elapsed * 14)) * 2.4
        : alarmFlash > 0
          ? alarmFlash * 2.0
          : 0.06;
      for (const m of refs.easBeacons) {
        m.emissiveIntensity = beaconPower;
      }

      // Automatic sliding glass doors open when anyone nears the exit
      const nearDoor =
        customers.some((c) => c.phase === 'leaving' && c.x > 7.5) ||
        thieves.some((t) => t.stage !== 'caught' && t.x > 7.2);
      doorOpenAmt = THREE.MathUtils.damp(doorOpenAmt, nearDoor ? 1 : 0, 5.5, dt);
      refs.doorLeft.position.z = 1.25 - doorOpenAmt * 1.45;
      refs.doorRight.position.z = 3.25 + doorOpenAmt * 1.45;

      if (!ended) {
        // Spawn honest shoppers
        customerSpawnTimer -= dt;
        if (customerSpawnTimer <= 0) {
          spawnCustomer();
          const baseInterval = Math.max(2.1, 4.6 / spd);
          customerSpawnTimer = baseInterval + Math.random() * 0.9;
        }

        // Spawn shoplifters (starts mild, grows busier with speed wave)
        thiefSpawnTimer -= dt;
        if (thiefSpawnTimer <= 0) {
          spawnThief();
          const baseThief = Math.max(5.8, 12.2 / Math.min(1.85, spd));
          thiefSpawnTimer = baseThief + Math.random() * 2.4;
        }
      }

      // Advance customers & non-overlapping queue order
      const hasCheckoutCust = customers.some((c) => c.phase === 'checkout');
      let queueSlot = hasCheckoutCust ? 1 : 0;
      const queueOrder = customers
        .filter((c) => c.phase === 'entering' || c.phase === 'queue')
        .sort((a, b) => a.id - b.id);

      for (const c of queueOrder) {
        const slotIdx = queueSlot;
        queueSlot += 1;
        // Checkout spot is (-0.6, 0.78); subsequent shoppers queue back-left with generous 2.15 spacing
        const tx = slotIdx === 0 ? -0.6 : -0.6 - slotIdx * 2.15;
        const tz = slotIdx === 0 ? 0.78 : 0.72 - slotIdx * 0.65;
        c.targetX = tx;
        c.targetZ = tz;

        const distToSlot = Math.hypot(tx - c.x, tz - c.z);
        if (slotIdx === 0 && !hasCheckoutCust && distToSlot < 0.35) {
          c.phase = 'checkout';
          if (c.impatient) {
            pushBanner('¡Cliente con mucha prisa!', 'Se le acaba la paciencia muy rápido', 'warn');
          }
          spawnBeltForCustomer(c);
        } else if (distToSlot < 0.38 && c.phase === 'entering') {
          c.phase = 'queue';
        }
      }

      for (let i = customers.length - 1; i >= 0; i--) {
        const c = customers[i];

        // Leaving shoppers step slightly back behind the counter line before walking right to the door
        if (c.phase === 'leaving' && c.x < 4.5 && c.z > -0.3) {
          c.targetX = Math.max(c.x + 1.2, 2.5);
          c.targetZ = -0.85;
        } else if (c.phase === 'leaving') {
          c.targetX = 12.6;
          c.targetZ = 2.25;
        }

        const dx = c.targetX - c.x;
        const dz = c.targetZ - c.z;
        const dist = Math.hypot(dx, dz);
        const moveSpd = (c.phase === 'leaving' ? 3.2 : 2.35) * spd;
        const moving = dist > 0.08;
        if (moving) {
          const step = Math.min(dist, moveSpd * dt);
          c.x += (dx / dist) * step;
          c.z += (dz / dist) * step;
          c.rig.group.position.set(c.x, 0, c.z);
          c.rig.animateWalk(elapsed + c.bobPhase, true, Math.atan2(dx, dz));
        } else {
          const facingYaw = c.phase === 'checkout' ? 0 : Math.PI * 0.35;
          c.rig.animateWalk(elapsed + c.bobPhase, false, facingYaw);
        }

        if (c.phase === 'checkout' && !ended) {
          c.patience -= dt;
          if (c.patience <= 0) {
            clearBeltItems();
            c.phase = 'leaving';
            c.targetX = 12.6;
            c.targetZ = 2.25;
            loseLife('Un cliente se cansó de esperar');
          }
        }

        if (c.phase === 'leaving' && c.x >= 12.3) {
          scene.remove(c.rig.group);
          disposeObject3D(c.rig.group);
          customers.splice(i, 1);
        }
      }

      // Pairwise soft separation so shoppers NEVER clip into one another
      for (let i = 0; i < customers.length; i++) {
        for (let j = i + 1; j < customers.length; j++) {
          const a = customers[i];
          const b = customers[j];
          if (a.phase === 'checkout' && b.phase === 'checkout') continue;
          const sx = b.x - a.x;
          const sz = b.z - a.z;
          const d = Math.hypot(sx, sz);
          const minDist = 1.48;
          if (d > 0.001 && d < minDist) {
            const push = (minDist - d) * 0.5;
            const nx = sx / d;
            const nz = sz / d;
            if (a.phase !== 'checkout') {
              a.x -= nx * push;
              a.z -= nz * push;
              a.rig.group.position.set(a.x, 0, a.z);
            }
            if (b.phase !== 'checkout') {
              b.x += nx * push;
              b.z += nz * push;
              b.rig.group.position.set(b.x, 0, b.z);
            }
          }
        }
      }

      // Advance belt items
      for (const b of beltItems) {
        if (!b.scanned) {
          if (b.x < b.targetX) {
            b.x = Math.min(b.targetX, b.x + dt * 2.1 * spd);
            b.mesh.position.x = b.x;
            b.hitProxy.position.x = b.x;
          }
          // Gentle bob for next scannable item
          const isNext = beltItems.find((x) => !x.scanned)?.id === b.id;
          b.mesh.position.y = isNext ? 1.07 + Math.sin(elapsed * 6.5) * 0.035 : 1.05;
        } else if (b.flyT > 0 && b.flyT < 1) {
          b.flyT = Math.min(1, b.flyT + dt * 3.8);
          b.mesh.position.lerpVectors(b.startPos, _bagTarget, b.flyT);
          b.mesh.position.y += Math.sin(b.flyT * Math.PI) * 0.85;
          b.mesh.scale.setScalar(Math.max(0.01, 1 - b.flyT * 0.8));
          if (b.flyT >= 1) {
            b.mesh.visible = false;
            b.hitProxy.visible = false;
            refs.bagMesh.scale.set(1.12, 0.9, 1.12);
          }
        }
      }
      refs.bagMesh.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 10));

      // Advance thieves
      for (let i = thieves.length - 1; i >= 0; i--) {
        const t = thieves[i];
        if (t.stage === 'caught') {
          t.stageTimer -= dt;
          t.rig.group.scale.setScalar(Math.max(0.01, (t.stageTimer / 0.35) * 1.28));
          t.rig.group.rotation.y += dt * 12;
          if (t.stageTimer <= 0) {
            scene.remove(t.rig.group);
            disposeObject3D(t.rig.group);
            thieves.splice(i, 1);
            syncHud();
          }
          continue;
        }

        if (t.stage === 'sneaking') {
          t.stageTimer -= dt;
          t.rig.animateWalk(elapsed * 1.5, true, Math.PI * 0.35);
          if (t.stageTimer <= 0) {
            t.stage = 'fleeing';
          }
          continue;
        }

        // Fleeing toward exit doors!
        const [wx, wz] = t.waypoints[t.wpIdx];
        const dx = wx - t.x;
        const dz = wz - t.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.25) {
          if (t.wpIdx < t.waypoints.length - 1) {
            t.wpIdx += 1;
          } else {
            // Thief escaped past EAS gates!
            const idx = thiefHitProxies.indexOf(t.hitProxy);
            if (idx !== -1) thiefHitProxies.splice(idx, 1);
            scene.remove(t.hitProxy);
            scene.remove(t.rig.group);
            disposeObject3D(t.rig.group);
            thieves.splice(i, 1);
            thievesEscaped += 1;
            alarmFlash = 1.6;
            loseLife('¡Un ladrón escapó con productos!');
            refreshPos(thieves.some((th) => th.stage === 'fleeing'));
            continue;
          }
        } else {
          const step = Math.min(dist, t.speed * dt);
          t.x += (dx / dist) * step;
          t.z += (dz / dist) * step;
          t.rig.group.position.set(t.x, 0, t.z);
          t.hitProxy.position.set(t.x, 1.52, t.z);
          t.rig.animateWalk(elapsed * 2.1, true, Math.atan2(dx, dz));
        }
      }

      // Throttled HUD patience refresh
      if (Math.floor(elapsed * 6) !== Math.floor((elapsed - dt) * 6)) {
        syncHud();
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('resize', handleResize);
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      clearBeltItems();
      for (const d of refs.disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [initialEarnedToday]);

  const capPct = Math.min(100, Math.round((hud.earnedToday / SUPERMARKET_DAILY_CAP) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col select-none overflow-hidden">
      <div ref={mountRef} className="w-full h-full relative flex-1 cursor-pointer" />

      {/* Solid Top HUD (no backdrop-blur over WebGL) — vertical flow prevents ANY overlap with bars */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="rounded-lg bg-slate-950/95 border border-emerald-500/50 px-2.5 py-1.5 text-white text-[11px] sm:text-xs font-bold shadow-lg flex items-center gap-1.5">
              <Banknote className="w-4 h-4 text-emerald-400" />
              <span className="font-mono-num">
                {hud.earnedToday.toLocaleString('es-ES')} / {SUPERMARKET_DAILY_CAP.toLocaleString('es-ES')}
              </span>
            </div>
            <div className="rounded-lg bg-slate-950/95 border border-amber-500/40 px-2.5 py-1.5 text-amber-300 text-[11px] sm:text-xs font-bold shadow-lg flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" />
              <span>Ritmo x{hud.speedFactor.toFixed(2)}</span>
            </div>
            <div className="rounded-lg bg-slate-950/95 border border-sky-500/40 px-2.5 py-1.5 text-sky-200 text-[11px] sm:text-xs font-bold shadow-lg flex items-center gap-1.5">
              <ShoppingBasket className="w-3.5 h-3.5" />
              <span>{hud.checkouts}</span>
            </div>
            <div className="rounded-lg bg-slate-950/95 border border-rose-500/40 px-2.5 py-1.5 text-rose-200 text-[11px] sm:text-xs font-bold shadow-lg flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{hud.thievesCaught}</span>
            </div>
            {hud.streak >= 2 && (
              <div className="rounded-lg bg-amber-500 border border-amber-200 px-2.5 py-1 text-slate-950 text-[11px] font-black shadow-lg flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" />
                <span>Racha x{hud.streak}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <div
              className="flex items-center gap-1 rounded-lg bg-slate-950/95 border border-rose-500/40 px-2.5 py-1.5 shadow-lg"
              aria-label={`Vidas: ${hud.lives} de ${SUPERMARKET_MAX_STRIKES}`}
            >
              {Array.from({ length: SUPERMARKET_MAX_STRIKES }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={`w-4 h-4 ${
                    idx < hud.lives ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => onCancel()}
              className="flex items-center gap-1 rounded-lg bg-slate-950/95 hover:bg-slate-800 border border-slate-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg"
            >
              <X className="w-4 h-4" />
              <span>Salir</span>
            </button>
          </div>
        </div>

        {/* Left-aligned daily cap micro-bar & patience (safely below wrapped top row) */}
        <div className="w-44 sm:w-56 space-y-1.5">
          <div className="rounded-lg bg-slate-950/90 border border-emerald-500/30 p-1.5">
            <div className="flex justify-between text-[10px] font-bold text-emerald-200 mb-1">
              <span>{hud.practice ? 'Modo Práctica' : 'Tope diario'}</span>
              <span>{capPct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all ${hud.practice ? 'bg-amber-400' : 'bg-emerald-500'}`}
                style={{ width: `${capPct}%` }}
              />
            </div>
          </div>
          {hud.hasActiveCustomer && (
            <div
              className={`rounded-lg bg-slate-950/90 border p-1.5 ${
                hud.activeCustomerImpatient ? 'border-amber-400/80' : 'border-slate-700'
              }`}
            >
              <div
                className={`flex justify-between text-[10px] font-bold mb-1 ${
                  hud.activeCustomerImpatient ? 'text-amber-300' : 'text-slate-200'
                }`}
              >
                <span>{hud.activeCustomerImpatient ? '¡Paciencia! (Con prisa)' : 'Paciencia cliente'}</span>
                <span>{hud.patiencePct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    hud.patiencePct > 45 ? (hud.activeCustomerImpatient ? 'bg-amber-400' : 'bg-sky-400') : hud.patiencePct > 22 ? 'bg-amber-400' : 'bg-rose-500'
                  }`}
                  style={{ width: `${hud.patiencePct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right-aligned floating reward & robbery alert feed (keeps center unobstructed) */}
      <div className="pointer-events-none fixed top-[68px] right-3 flex flex-col items-end gap-1.5 max-w-[210px] z-40">
        {banners.map((b) => (
          <div
            key={b.id}
            className={`rounded-xl px-3 py-1.5 text-right shadow-xl border ${
              b.tone === 'thief'
                ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100'
                : b.tone === 'warn'
                  ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                  : 'bg-slate-950/95 border-amber-400/70 text-amber-100'
            }`}
          >
            <div className="text-[11px] font-black leading-tight">{b.text}</div>
            <div className="text-[10px] font-bold opacity-90">{b.sub}</div>
          </div>
        ))}
      </div>

      {/* Bottom Compact Action Dock */}
      {!gameOver && (
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-col items-center gap-2">
          {showHint && (
            <div className="rounded-lg bg-slate-950/90 border border-slate-600 px-3 py-1 text-[11px] font-bold text-slate-200 text-center">
              Toca los productos (o Espacio) para cobrar · Toca al ladrón enmascarado para cazarlo · Arrastra o A/D para mirar
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-2 w-full max-w-md">
            <button
              type="button"
              onPointerDown={() => actionsRef.current.panLeft(true)}
              onPointerUp={() => actionsRef.current.panLeft(false)}
              onPointerLeave={() => actionsRef.current.panLeft(false)}
              className="rounded-xl bg-slate-950/95 hover:bg-slate-800 border border-slate-600 px-3 py-3 text-xs font-black text-white shadow-lg"
              aria-label="Mirar a la izquierda"
            >
              ◀
            </button>

            <button
              type="button"
              onClick={() => actionsRef.current.scanOrCheckout()}
              className={`flex-1 rounded-xl border px-3 py-3 text-xs sm:text-sm font-black shadow-xl transition active:scale-[0.98] flex items-center justify-center gap-2 ${
                hud.beltReadyToPay
                  ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-white'
                  : 'bg-[#00754a] hover:bg-[#008c59] border-emerald-400/70 text-white'
              }`}
            >
              {hud.beltReadyToPay ? (
                <>
                  <Banknote className="w-4 h-4" />
                  <span>COBRAR (Espacio)</span>
                </>
              ) : (
                <>
                  <ScanBarcode className="w-4 h-4" />
                  <span>
                    ESCANEAR {hud.beltRemaining > 0 ? `(${hud.beltRemaining})` : ''}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onPointerDown={() => actionsRef.current.panRight(true)}
              onPointerUp={() => actionsRef.current.panRight(false)}
              onPointerLeave={() => actionsRef.current.panRight(false)}
              className="rounded-xl bg-slate-950/95 hover:bg-slate-800 border border-slate-600 px-3 py-3 text-xs font-black text-white shadow-lg"
              aria-label="Mirar a la derecha"
            >
              ▶
            </button>
          </div>
        </div>
      )}

      {/* Shift Over Summary */}
      {gameOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-emerald-200 p-6 shadow-2xl space-y-4">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-100 text-[#00754a] mb-1">
                <ShoppingBasket className="w-6 h-6" />
              </div>
              <h3 className="font-display text-2xl font-black text-slate-900">
                Turno finalizado
              </h3>
              <p className="text-xs text-slate-600">
                {gameOver.practice
                  ? 'Ya habías alcanzado el límite diario de 2.500 GZC (modo práctica).'
                  : '¡Buen trabajo en Caja 1 del Mercadona de Alcalá!'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                <div className="text-slate-600">Ganado en turno</div>
                <div className="font-mono-num text-lg font-black text-emerald-700">
                  +{gameOver.earnedThisShift.toLocaleString('es-ES')} GZC
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-slate-600">Clientes cobrados</div>
                <div className="font-mono-num text-lg font-black text-slate-900">
                  {gameOver.checkouts}
                </div>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3">
                <div className="text-slate-600">Ladrones cazados</div>
                <div className="font-mono-num text-lg font-black text-rose-700">
                  {gameOver.thievesCaught}
                </div>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                <div className="text-slate-600">Mejor racha / Ritmo</div>
                <div className="font-mono-num text-lg font-black text-amber-800">
                  x{gameOver.bestStreak} · R{gameOver.maxWave}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onCancel()}
              className="w-full rounded-2xl bg-[#00754a] hover:bg-[#00613d] text-white font-display font-bold py-3 shadow-lg"
            >
              Volver al Mercadona
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
