import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AREA_SUR_ELEVATORS,
  AREA_SUR_ESCALATORS,
  AREA_SUR_MERCADONA_BOUNDS,
  AREA_SUR_RESTAURANTS,
  AREA_SUR_SERVICES,
  AREA_SUR_STORES,
  ATRIUM_HALF_D,
  ATRIUM_HALF_W,
  BOWLING_LANES,
  F1_BRIDGE_HALF_D,
  MALL_FLOOR_HEIGHT,
  MALL_HALF_D,
  MALL_HALF_W,
  getAreaSurSchedule,
  type AreaSurDirectoryPoint,
  type AreaSurFloor,
  type AreaSurGroceryItem,
  type AreaSurRemotePlayer,
  type AreaSurScheduleInfo,
} from '../shared/areaSur.ts';
import { getClanDisplayName } from '../shared/clans.ts';
import {
  createAreaSurTextureSet,
  drawBowlingScoreboard,
  makeDirectionalSignTexture,
  makeFloorBladeSignTexture,
  type AreaSurTextureSet,
} from './areaSurTextures.ts';
import {
  addGroundedBox,
  buildAdBillboardGroup,
  buildAtriumFountainGroup,
  buildAtriumMobilesGroup,
  buildCinemaZone,
  buildElevatorShaftGroup,
  buildEscalatorGroup,
  buildFoodCourtSeating,
  buildIlusionaZone,
  buildMercadonaZone,
  buildRestaurantGroup,
  buildStoreGroup,
  buildStructuralColumnGroup,
  buildTerraceZone,
  buildThickFloorSlab,
  buildTrashBinGroup,
  buildVendingMachineGroup,
  createBenchGroup,
  createMallNpcMesh,
  createPlanterGroup,
  type BowlingRig,
  type BoxCollider2D,
  type MallNpcRig,
} from './areaSurModels.ts';
import { AreaSurAudio } from './areaSurAudio.ts';
import {
  createAvatarRig,
  createLabelSprite,
  detectSoftwareGl,
  disposeObject3D,
  type AvatarRig,
} from './threeShared.ts';
import {
  computeTargetPixelRatio,
  shouldRenderPacedFrame,
} from '../lib/graphics.ts';
import {
  createWorldLightingState,
  evaluateWorldLighting,
  getWorldHourFloat,
} from '../shared/worldTime.ts';

export type AreaSurInteractionTarget =
  | { kind: 'exit'; label: string }
  | { kind: 'store'; storeId: string; label: string }
  | { kind: 'restaurant'; restaurantId: string; label: string }
  | { kind: 'mercadona_aisle'; aisle: AreaSurGroceryItem['aisle']; label: string }
  | { kind: 'mercadona_checkout'; label: string }
  | { kind: 'elevator'; elevatorId: string; label: string }
  | { kind: 'directory'; label: string }
  | { kind: 'cinema_boxoffice'; label: string }
  | { kind: 'cinema_snacks'; label: string }
  | { kind: 'cinema_room'; auditorium: 1 | 2 | 3; label: string }
  | { kind: 'bowling'; label: string };

export interface BowlingHudState {
  active: boolean;
  frame: number;
  rollInFrame: 1 | 2;
  pinsRemaining: number;
  score: number;
  frames: Array<{ r1: number; r2: number | null; label: string; total: string }>;
  phase: 'aim' | 'rolling' | 'settling' | 'finished';
  aimOffset: number;
  power: number;
  spin: number;
  ballColor: string;
  statusText: string;
  lastKnockdown: number;
}

export interface AreaSurEngineCallbacks {
  onHudUpdate: (data: {
    floor: AreaSurFloor;
    zoneLabel: string;
    x: number;
    z: number;
    yaw: number;
    prompt: AreaSurInteractionTarget | null;
    schedule: AreaSurScheduleInfo;
    ridingElevator: boolean;
  }) => void;
  onInteract: (target: AreaSurInteractionTarget) => void;
  onExitToJerez: () => void;
  onBowlingUpdate: (state: BowlingHudState) => void;
  onBowlingFinished: (score: number, strikes: number) => void;
  onLocalMove?: (pos: {
    floor: AreaSurFloor;
    x: number;
    y: number;
    z: number;
    yaw: number;
    moving: boolean;
    activity: AreaSurRemotePlayer['activity'];
  }) => void;
}

interface RoamingNpc {
  rig: MallNpcRig;
  floor: AreaSurFloor;
  x: number;
  z: number;
  behavior: 'walk' | 'browse' | 'talk' | 'phone';
  withBag?: boolean;
  withPhone?: boolean;
  facingYaw: number;
  dir: 1 | -1;
  axis: 'x' | 'z';
  minCoord: number;
  maxCoord: number;
  speed: number;
  phase: number;
  waveOffset: number;
}

interface RemotePlayerEntry {
  data: AreaSurRemotePlayer;
  avatar: AvatarRig;
  labelSprite: THREE.Sprite;
  labelKey: string;
  curFloor: AreaSurFloor;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  appearanceKey: string;
}

interface EscalatorAnimState {
  steps: THREE.Mesh[];
  x: number;
  yLow: number;
  yHigh: number;
  zBottom: number;
  zTop: number;
  travel: 'up' | 'down';
  fromFloor: AreaSurFloor;
  toFloor: AreaSurFloor;
}

interface EscalatorRideState {
  esc: EscalatorAnimState;
  t: number;
  startY: number;
  endY: number;
  startZ: number;
  endZ: number;
  targetFloor: AreaSurFloor;
}

export class AreaSurEngine {
  private container: HTMLElement;
  private callbacks: AreaSurEngineCallbacks;
  private audio = new AreaSurAudio();

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private textures: AreaSurTextureSet;
  private isSoftwareGl: boolean;

  private floorGroups: [THREE.Group, THREE.Group, THREE.Group];
  private colliders: BoxCollider2D[] = [];
  private interactables: Array<{ floor: AreaSurFloor; pos: THREE.Vector3; radius: number; target: AreaSurInteractionTarget }> = [];
  private shutterMeshes: THREE.Mesh[] = [];
  private escalators: EscalatorAnimState[] = [];
  private elevatorCabs: THREE.Group[] = [];
  private npcs: RoamingNpc[] = [];
  private remotePlayers = new Map<string, RemotePlayerEntry>();
  private cinemaScreens: THREE.Mesh[] = [];
  private slidingDoors: { left: THREE.Mesh; right: THREE.Mesh; openAmt: number } | null = null;
  private bowlingRig!: BowlingRig;
  private fountainWaterMat: THREE.MeshStandardMaterial | null = null;
  private atriumMobiles: THREE.Group | null = null;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;

  private waypointMarker: THREE.Group;
  private waypointTarget: AreaSurDirectoryPoint | null = null;

  // Player kinematic state (spawns inside grand South entrance foyer facing North into atrium)
  private px = 0;
  private pz = 39;
  private floor: AreaSurFloor = 0;
  private yaw = 0; // 0 = facing -Z (North)
  private pitch = 0;
  private eyeHeight = 1.68;
  private playerY = 0;
  private ridingElevator: { targetFloor: AreaSurFloor; startY: number; endY: number; t: number } | null = null;
  private ridingEscalator: EscalatorRideState | null = null;
  private escalatorCooldown = 0;
  private autoExitCooldown = 2.0;

  // Input state
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private isDragging = false;
  private lastPointer = { x: 0, y: 0 };
  private inputLocked = false;
  private overrideHour: number | null = null;

  // Bowling simulation state
  private bowlingState: BowlingHudState = {
    active: false,
    frame: 0,
    rollInFrame: 1,
    pinsRemaining: 10,
    score: 0,
    frames: [],
    phase: 'aim',
    aimOffset: 0,
    power: 0.82,
    spin: 0,
    ballColor: '#22d3ee',
    statusText: 'LISTO',
    lastKnockdown: 0,
  };
  private bowlingBallVel = new THREE.Vector3();
  private bowlingSettleTimer = 0;
  private bowlingStrikes = 0;
  private currentPrompt: AreaSurInteractionTarget | null = null;

  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private hudTimer = 0;
  private moveSendTimer = 0;
  private lastSentKey = '';
  private lastLocalMoving = false;
  private disposed = false;

  // Reusable scratch objects (zero GC in frame loop)
  private readonly _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly _lookVec = new THREE.Vector3();
  private readonly _worldLighting = createWorldLightingState();
  private lastMoodApplyAt = -999;
  private lastPacedRenderAt = 0;

  constructor(container: HTMLElement, callbacks: AreaSurEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8ddf0');
    this.scene.fog = new THREE.Fog('#d8e4ef', 110, 290);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 340);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(computeTargetPixelRatio(this.isSoftwareGl));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }
    container.appendChild(this.renderer.domElement);

    // PMREM studio-warm interior environment for realistic porcelain/glass/bronze reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createAreaSurTextureSet(aniso);

    // Warm/cool contrast architectural lighting (Bosque Perdido mood quality)
    this.hemiLight = new THREE.HemisphereLight('#fff6e8', '#4a5568', 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff1d4', 1.45);
    this.sunLight.position.set(34, 62, 54);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.left = -76;
      this.sunLight.shadow.camera.right = 76;
      this.sunLight.shadow.camera.top = 56;
      this.sunLight.shadow.camera.bottom = -56;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 160;
      this.sunLight.shadow.bias = -0.0005;
    }
    this.scene.add(this.sunLight);

    const fill = new THREE.DirectionalLight('#bcd9f5', 0.48);
    fill.position.set(-48, 28, -32);
    this.scene.add(fill);

    this.floorGroups = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    this.scene.add(...this.floorGroups);

    // 3D Waypoint Guide Beacon
    this.waypointMarker = new THREE.Group();
    const wpCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 1.5, 6),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.0 }),
    );
    wpCone.rotation.x = Math.PI;
    wpCone.position.y = 3.2;
    const wpRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.08, 8, 28),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.9 }),
    );
    wpRing.rotation.x = Math.PI / 2;
    wpRing.position.y = 0.08;
    this.waypointMarker.add(wpCone, wpRing);
    this.waypointMarker.visible = false;
    this.scene.add(this.waypointMarker);

    // Build complete 3-floor mall architecture
    this.buildArchitecture(aniso);
    this.buildExteriorEntranceVista(aniso);
    this.buildVerticalConnectors(aniso);
    this.buildStoresAndVenues(aniso);
    this.buildSignageAndAmenities(aniso);
    this.buildRoamingNpcs();

    this.bindEvents();
    this.applyScheduleMood();
    this.syncCamera();
    this.animate();
  }

  private addBalustradeRun(
    parent: THREE.Group,
    floor: AreaSurFloor,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    glassMat: THREE.Material,
    railMat: THREE.Material,
    stanchionMat: THREE.Material,
    addCollider = true,
  ) {
    const y0 = floor * MALL_FLOOR_HEIGHT;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) return;
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const horizX = Math.abs(dx) >= Math.abs(dz);
    const gw = horizX ? len : 0.08;
    const gd = horizX ? 0.08 : len;

    const glass = new THREE.Mesh(new THREE.BoxGeometry(gw, 1.08, gd), glassMat);
    glass.position.set(cx, y0 + 0.56, cz);
    parent.add(glass);
    addGroundedBox(parent, horizX ? len + 0.08 : 0.16, 0.09, horizX ? 0.16 : len + 0.08, cx, y0 + 1.08, cz, railMat);
    // Low bronze toe kick curb along edge
    addGroundedBox(parent, horizX ? len + 0.06 : 0.18, 0.1, horizX ? 0.18 : len + 0.06, cx, y0, cz, stanchionMat);

    const posts = Math.max(2, Math.round(len / 4.2) + 1);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      addGroundedBox(parent, 0.09, 1.12, 0.09, x1 + dx * t, y0, z1 + dz * t, stanchionMat);
    }
    if (addCollider) {
      this.colliders.push({
        floor,
        minX: Math.min(x1, x2) - 0.3,
        maxX: Math.max(x1, x2) + 0.3,
        minZ: Math.min(z1, z2) - 0.3,
        maxZ: Math.max(z1, z2) + 0.3,
      });
    }
  }

  private buildArchitecture(aniso: number) {
    const SLAB_THICK = 0.56;
    const mallFloorMat = new THREE.MeshStandardMaterial({
      map: this.textures.mallFloorMap,
      normalMap: this.textures.mallFloorNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.textures.mallFloorRough,
      roughness: 0.42,
      metalness: 0.06,
    });
    const foodFloorMat = new THREE.MeshStandardMaterial({
      map: this.textures.foodFloorMap,
      normalMap: this.textures.foodFloorNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: this.textures.foodFloorRough,
      roughness: 0.45,
      metalness: 0.05,
    });
    const soffitMat = new THREE.MeshStandardMaterial({
      map: this.textures.soffitMap,
      roughness: 0.86,
      metalness: 0.12,
    });
    const bronzeEdgeMat = new THREE.MeshStandardMaterial({
      color: '#b89455',
      roughness: 0.3,
      metalness: 0.82,
    });
    const ledCoveMat = new THREE.MeshStandardMaterial({
      color: '#fff6e0',
      emissive: '#ffd58a',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#f2ece1',
      map: this.textures.wallMap,
      normalMap: this.textures.wallNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: this.textures.wallRough,
      roughness: 0.72,
    });
    const glassRailMat = new THREE.MeshPhysicalMaterial({
      color: '#dcf4ff',
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.05,
      depthWrite: false,
    });
    const oakRailMat = new THREE.MeshStandardMaterial({ color: '#94683f', roughness: 0.42 });
    const stanchionMat = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.3, metalness: 0.85 });

    // --- PLANTA 0: One thick continuous solid slab (top flush at Y = 0.0) ---
    buildThickFloorSlab(
      this.floorGroups[0],
      0,
      0,
      MALL_HALF_W * 2,
      MALL_HALF_D * 2,
      0,
      SLAB_THICK,
      mallFloorMat,
      soffitMat,
      bronzeEdgeMat,
    );

    // --- PLANTA 1: 5 thick solid slabs around aligned atrium void + SOLID CENTRAL BRIDGE ---
    const p1Y = MALL_FLOOR_HEIGHT;
    const wingW = MALL_HALF_W - ATRIUM_HALF_W; // 56m
    const wingCX = ATRIUM_HALF_W + wingW * 0.5; // 42m
    const nsDepth = MALL_HALF_D - ATRIUM_HALF_D; // 30m
    const nsCZ = ATRIUM_HALF_D + nsDepth * 0.5; // 33m
    buildThickFloorSlab(this.floorGroups[1], -wingCX, 0, wingW, MALL_HALF_D * 2, p1Y, SLAB_THICK, mallFloorMat, soffitMat, bronzeEdgeMat);
    buildThickFloorSlab(this.floorGroups[1], wingCX, 0, wingW, MALL_HALF_D * 2, p1Y, SLAB_THICK, mallFloorMat, soffitMat, bronzeEdgeMat);
    buildThickFloorSlab(this.floorGroups[1], 0, -nsCZ, ATRIUM_HALF_W * 2, nsDepth, p1Y, SLAB_THICK, mallFloorMat, soffitMat, bronzeEdgeMat);
    buildThickFloorSlab(this.floorGroups[1], 0, nsCZ, ATRIUM_HALF_W * 2, nsDepth, p1Y, SLAB_THICK, mallFloorMat, soffitMat, bronzeEdgeMat);
    // Solid central bridge linking West ↔ East & feeding P1→P2 escalators + elevators!
    buildThickFloorSlab(
      this.floorGroups[1],
      0,
      0,
      ATRIUM_HALF_W * 2,
      F1_BRIDGE_HALF_D * 2,
      p1Y,
      SLAB_THICK,
      mallFloorMat,
      soffitMat,
      bronzeEdgeMat,
    );

    // Recessed warm LED cove glow under P1 atrium fascia edges
    for (const [cx, cz, cw, cd] of [
      [-ATRIUM_HALF_W, 0, 0.16, ATRIUM_HALF_D * 2],
      [ATRIUM_HALF_W, 0, 0.16, ATRIUM_HALF_D * 2],
      [0, -ATRIUM_HALF_D, ATRIUM_HALF_W * 2, 0.16],
      [0, ATRIUM_HALF_D, ATRIUM_HALF_W * 2, 0.16],
    ]) {
      addGroundedBox(this.floorGroups[1], cw, 0.08, cd, cx, p1Y - SLAB_THICK - 0.05, cz, ledCoveMat);
    }

    // --- PLANTA 2: 4 thick solid terrazzo slabs framing the central skylight atrium ---
    const p2Y = MALL_FLOOR_HEIGHT * 2;
    buildThickFloorSlab(this.floorGroups[2], -wingCX, 0, wingW, MALL_HALF_D * 2, p2Y, SLAB_THICK, foodFloorMat, soffitMat, bronzeEdgeMat);
    buildThickFloorSlab(this.floorGroups[2], wingCX, 0, wingW, MALL_HALF_D * 2, p2Y, SLAB_THICK, foodFloorMat, soffitMat, bronzeEdgeMat);
    buildThickFloorSlab(this.floorGroups[2], 0, -nsCZ, ATRIUM_HALF_W * 2, nsDepth, p2Y, SLAB_THICK, foodFloorMat, soffitMat, bronzeEdgeMat);
    buildThickFloorSlab(this.floorGroups[2], 0, nsCZ, ATRIUM_HALF_W * 2, nsDepth, p2Y, SLAB_THICK, foodFloorMat, soffitMat, bronzeEdgeMat);
    for (const [cx, cz, cw, cd] of [
      [-ATRIUM_HALF_W, 0, 0.16, ATRIUM_HALF_D * 2],
      [ATRIUM_HALF_W, 0, 0.16, ATRIUM_HALF_D * 2],
      [0, -ATRIUM_HALF_D, ATRIUM_HALF_W * 2, 0.16],
      [0, ATRIUM_HALF_D, ATRIUM_HALF_W * 2, 0.16],
    ]) {
      addGroundedBox(this.floorGroups[2], cw, 0.08, cd, cx, p2Y - SLAB_THICK - 0.05, cz, ledCoveMat);
    }

    // --- Glass Balustrades on P1 (sealing North & South void edges around bridge + leaving escalator/elevator openings!) ---
    // P1 North outer edge
    this.addBalustradeRun(this.floorGroups[1], 1, -ATRIUM_HALF_W, -ATRIUM_HALF_D, ATRIUM_HALF_W, -ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    // P1 South outer edge (leave open X = -5.2..+5.2 for South escalator bank!)
    this.addBalustradeRun(this.floorGroups[1], 1, -ATRIUM_HALF_W, ATRIUM_HALF_D, -5.2, ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[1], 1, 5.2, ATRIUM_HALF_D, ATRIUM_HALF_W, ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    // P1 West & East void edges (leave Z = -2..+2 open for elevators)
    this.addBalustradeRun(this.floorGroups[1], 1, -ATRIUM_HALF_W, -ATRIUM_HALF_D, -ATRIUM_HALF_W, -F1_BRIDGE_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[1], 1, -ATRIUM_HALF_W, F1_BRIDGE_HALF_D, -ATRIUM_HALF_W, ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[1], 1, ATRIUM_HALF_W, -ATRIUM_HALF_D, ATRIUM_HALF_W, -F1_BRIDGE_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[1], 1, ATRIUM_HALF_W, F1_BRIDGE_HALF_D, ATRIUM_HALF_W, ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    // P1 Central Bridge North railing (leave X = -5.2..+5.2 open for P1→P2 escalators!)
    this.addBalustradeRun(this.floorGroups[1], 1, -ATRIUM_HALF_W, -F1_BRIDGE_HALF_D, -5.2, -F1_BRIDGE_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[1], 1, 5.2, -F1_BRIDGE_HALF_D, ATRIUM_HALF_W, -F1_BRIDGE_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    // P1 Central Bridge South railing (solid safety wall facing the open South void!)
    this.addBalustradeRun(this.floorGroups[1], 1, -ATRIUM_HALF_W, F1_BRIDGE_HALF_D, ATRIUM_HALF_W, F1_BRIDGE_HALF_D, glassRailMat, oakRailMat, stanchionMat);

    // --- Glass Balustrades on P2 (leave X = -5.2..+5.2 open on North edge for P2 escalators & Z = -2..+2 for elevators!) ---
    this.addBalustradeRun(this.floorGroups[2], 2, -ATRIUM_HALF_W, -ATRIUM_HALF_D, -5.2, -ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[2], 2, 5.2, -ATRIUM_HALF_D, ATRIUM_HALF_W, -ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[2], 2, -ATRIUM_HALF_W, ATRIUM_HALF_D, ATRIUM_HALF_W, ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[2], 2, -ATRIUM_HALF_W, -ATRIUM_HALF_D, -ATRIUM_HALF_W, -2.1, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[2], 2, -ATRIUM_HALF_W, 2.1, -ATRIUM_HALF_W, ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[2], 2, ATRIUM_HALF_W, -ATRIUM_HALF_D, ATRIUM_HALF_W, -2.1, glassRailMat, oakRailMat, stanchionMat);
    this.addBalustradeRun(this.floorGroups[2], 2, ATRIUM_HALF_W, 2.1, ATRIUM_HALF_W, ATRIUM_HALF_D, glassRailMat, oakRailMat, stanchionMat);

    // --- Exterior shell walls (full 3-floor height, wide open South entrance on P0 & open Terrace portal on P2!) ---
    const fullH = MALL_FLOOR_HEIGHT * 3 + 0.5;
    addGroundedBox(this.scene, MALL_HALF_W * 2, fullH, 0.8, 0, 0, -MALL_HALF_D - 0.4, wallMat); // North
    addGroundedBox(this.scene, 0.8, fullH, MALL_HALF_D * 2, -MALL_HALF_W - 0.4, 0, 0, wallMat); // West
    addGroundedBox(this.scene, 0.8, fullH, MALL_HALF_D * 2, MALL_HALF_W + 0.4, 0, 0, wallMat); // East
    // South facade on P0 flanked by automatic glass doors (X = -10..+10 open)
    const sideW = MALL_HALF_W - 10;
    addGroundedBox(this.scene, sideW, MALL_FLOOR_HEIGHT, 0.8, -(10 + sideW * 0.5), 0, MALL_HALF_D + 0.4, wallMat);
    addGroundedBox(this.scene, sideW, MALL_FLOOR_HEIGHT, 0.8, 10 + sideW * 0.5, 0, MALL_HALF_D + 0.4, wallMat);
    // South wall on P1 (solid panoramic gallery backdrop)
    addGroundedBox(this.scene, MALL_HALF_W * 2, MALL_FLOOR_HEIGHT, 0.8, 0, MALL_FLOOR_HEIGHT, MALL_HALF_D + 0.4, wallMat);
    // Note: P2 South side (Z = 32..48) stays OPEN to the sunny Jerez sky & panoramic Terrace!

    // --- Structural Octagonal Marble & Bronze Columns rising smoothly P0 → P2 ---
    const colCoords: Array<[number, number]> = [
      [-ATRIUM_HALF_W - 0.6, -ATRIUM_HALF_D - 0.6],
      [ATRIUM_HALF_W + 0.6, -ATRIUM_HALF_D - 0.6],
      [-ATRIUM_HALF_W - 0.6, ATRIUM_HALF_D + 0.6],
      [ATRIUM_HALF_W + 0.6, ATRIUM_HALF_D + 0.6],
      [-ATRIUM_HALF_W - 0.6, -34],
      [ATRIUM_HALF_W + 0.6, -34],
      [-ATRIUM_HALF_W - 0.6, 34],
      [ATRIUM_HALF_W + 0.6, 34],
      [-31, -34],
      [31, -34],
      [-31, 34],
      [31, 34],
    ];
    for (const [cx, cz] of colCoords) {
      const col = buildStructuralColumnGroup(cx, cz, MALL_FLOOR_HEIGHT * 3, this.textures);
      this.scene.add(col);
      for (const f of [0, 1, 2] as AreaSurFloor[]) {
        this.colliders.push({ floor: f, minX: cx - 0.72, maxX: cx + 0.72, minZ: cz - 0.72, maxZ: cz + 0.72 });
      }
    }

    // --- Acoustic Wood-Slat Ceiling over North/West/East galleries + Vaulted Glass Skylight over Atrium! ---
    const roofY = MALL_FLOOR_HEIGHT * 3 + 0.1;
    const woodCeilMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodCeilingMap,
      normalMap: this.textures.woodCeilingNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.76,
    });
    addGroundedBox(this.scene, wingW, 0.45, MALL_HALF_D * 2, -wingCX, roofY, 0, woodCeilMat);
    addGroundedBox(this.scene, wingW, 0.45, MALL_HALF_D * 2, wingCX, roofY, 0, woodCeilMat);
    addGroundedBox(this.scene, ATRIUM_HALF_W * 2, 0.45, nsDepth, 0, roofY, -nsCZ, woodCeilMat);
    // Notice South Terrace stays open to daylight; add skylight glass arches over central atrium
    const skylightGlass = new THREE.MeshPhysicalMaterial({
      color: '#e8f6ff',
      transparent: true,
      opacity: 0.18,
      roughness: 0.08,
      depthWrite: false,
    });
    const archMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.3, metalness: 0.65 });
    for (let z = -18; z <= 18; z += 6) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(ATRIUM_HALF_W + 0.5, 0.28, 8, 28, Math.PI),
        archMat,
      );
      arch.position.set(0, roofY + 0.2, z);
      this.scene.add(arch);
    }
    const skyCap = new THREE.Mesh(new THREE.PlaneGeometry(ATRIUM_HALF_W * 2 + 2, ATRIUM_HALF_D * 2 + 2), skylightGlass);
    skyCap.rotation.x = Math.PI / 2;
    skyCap.position.set(0, roofY + ATRIUM_HALF_W * 0.52, 0);
    this.scene.add(skyCap);

    // --- InstancedMesh warm recessed ceiling downlights across P0/P1/P2 galleries ---
    const lightPositions: Array<[number, number, number]> = [];
    for (const fy of [MALL_FLOOR_HEIGHT - 0.58, MALL_FLOOR_HEIGHT * 2 - 0.58, roofY - 0.05]) {
      for (const x of [-28, -21, 21, 28]) {
        for (const z of [-28, -14, 0, 14, 28]) {
          lightPositions.push([x, fy, z]);
        }
      }
      for (const x of [-8, 0, 8]) {
        lightPositions.push([x, fy, -26]);
        if (fy < roofY - 1) lightPositions.push([x, fy, 26]);
      }
    }
    const fixtureGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12);
    const fixtureMat = new THREE.MeshStandardMaterial({
      color: '#fff8eb',
      emissive: '#ffebb8',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const inst = new THREE.InstancedMesh(fixtureGeo, fixtureMat, lightPositions.length);
    const dummy = new THREE.Object3D();
    lightPositions.forEach(([lx, ly, lz], i) => {
      dummy.position.set(lx, ly, lz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);

    // Large glowing exterior/interior welcome banner over entrance foyer inside P0
    const welcomeTex = makeDirectionalSignTexture('BIENVENIDOS A ÁREA SUR', 'JEREZ DE LA FRONTERA', '#0f172a', '#f59e0b', aniso);
    const welcomeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 2.2),
      new THREE.MeshStandardMaterial({ map: welcomeTex, emissiveMap: welcomeTex, emissive: '#ffffff', emissiveIntensity: 0.48 }),
    );
    welcomeSign.position.set(0, 5.2, MALL_HALF_D - 0.25);
    welcomeSign.rotation.y = Math.PI;
    this.floorGroups[0].add(welcomeSign);
  }

  private buildExteriorEntranceVista(aniso: number) {
    // Realistic asphalt parking plaza visible through automatic South glass doors (Z = 48..92)
    const plaza = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 52),
      new THREE.MeshStandardMaterial({
        map: this.textures.asphaltMap,
        normalMap: this.textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.88,
      }),
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, -0.06, MALL_HALF_D + 26);
    this.scene.add(plaza);

    // Automatic sliding glass entrance doors at Z = +48
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#d8f1ff',
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      depthWrite: false,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.35, metalness: 0.8 });
    const left = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.0, 0.14), glassMat);
    left.position.set(-2.6, 2.0, MALL_HALF_D + 0.1);
    const right = left.clone();
    right.position.x = 2.6;
    this.scene.add(left, right);
    this.slidingDoors = { left, right, openAmt: 0 };

    // Architectural entrance canopy & brass mullions
    addGroundedBox(this.scene, 20.6, 0.35, 0.65, 0, 4.05, MALL_HALF_D + 0.2, frameMat);
    addGroundedBox(this.scene, 0.35, 4.4, 0.45, -10.1, 0, MALL_HALF_D + 0.2, frameMat);
    addGroundedBox(this.scene, 0.35, 4.4, 0.45, 10.1, 0, MALL_HALF_D + 0.2, frameMat);

    // Parked cars outside entrance
    const carCols = ['#ef4444', '#f8fafc', '#1e3a8a', '#334155', '#d97706'];
    carCols.forEach((col, i) => {
      const cx = -24 + i * 12;
      const cz = MALL_HALF_D + 16 + (i % 2) * 3.5;
      addGroundedBox(this.scene, 2.1, 0.72, 4.4, cx, 0, cz, new THREE.MeshStandardMaterial({ color: col, roughness: 0.32, metalness: 0.55 }));
      addGroundedBox(this.scene, 1.85, 0.58, 2.3, cx, 0.72, cz - 0.2, new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15 }));
    });
    const exitTex = makeDirectionalSignTexture('SALIDA PARKING', 'VOLVER A JEREZ · [E]', '#065f46', '#6ee7b7', aniso);
    const exitPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.05),
      new THREE.MeshStandardMaterial({ map: exitTex, emissiveMap: exitTex, emissive: '#ffffff', emissiveIntensity: 0.45 }),
    );
    exitPlaque.position.set(0, 3.6, MALL_HALF_D - 0.45);
    exitPlaque.rotation.y = Math.PI;
    this.scene.add(exitPlaque);

    this.interactables.push({
      floor: 0,
      pos: new THREE.Vector3(0, 0, MALL_HALF_D - 3.6),
      radius: 4.8,
      target: { kind: 'exit', label: 'Salir a Jerez de la Frontera' },
    });
  }

  private buildVerticalConnectors(aniso: number) {
    // 1. Escalators (UPRIGHT, exact slab-to-slab landings, animated level steps!)
    for (const esc of AREA_SUR_ESCALATORS) {
      const lowerFloor = Math.min(esc.fromFloor, esc.toFloor) as AreaSurFloor;
      const upperFloor = Math.max(esc.fromFloor, esc.toFloor) as AreaSurFloor;
      const built = buildEscalatorGroup(
        esc.x,
        lowerFloor,
        upperFloor,
        esc.zBottom,
        esc.zTop,
        esc.width,
        esc.travel,
        this.textures,
        aniso,
      );
      this.scene.add(built.group);
      this.escalators.push({
        steps: built.steps,
        x: esc.x,
        yLow: lowerFloor * MALL_FLOOR_HEIGHT,
        yHigh: upperFloor * MALL_FLOOR_HEIGHT,
        zBottom: esc.zBottom,
        zTop: esc.zTop,
        travel: esc.travel,
        fromFloor: esc.fromFloor,
        toFloor: esc.toFloor,
      });
    }

    // 2. Panoramic Elevators aligned flush to West/East atrium edges
    for (const el of AREA_SUR_ELEVATORS) {
      const built = buildElevatorShaftGroup(el.x, el.z, el.doorSide, aniso);
      this.scene.add(built.group);
      this.elevatorCabs.push(built.cab);
      const outDir = el.doorSide === 'west' ? -1 : 1;
      for (const f of [0, 1, 2] as AreaSurFloor[]) {
        this.interactables.push({
          floor: f,
          pos: new THREE.Vector3(el.x + outDir * 3.0, f * MALL_FLOOR_HEIGHT, el.z),
          radius: 3.2,
          target: { kind: 'elevator', elevatorId: el.id, label: `${el.name} (P0 · P1 · P2)` },
        });
      }
    }
  }

  private buildStoresAndVenues(aniso: number) {
    // Retail Stores (P0 + P1)
    for (const def of AREA_SUR_STORES) {
      const built = buildStoreGroup(def, aniso, this.textures, this.colliders);
      this.floorGroups[def.floor].add(built.group);
      this.shutterMeshes.push(built.shutter);
      this.interactables.push({
        floor: def.floor,
        pos: built.interactPos,
        radius: 4.5,
        target: { kind: 'store', storeId: def.id, label: `${def.name} · ${def.tagline}` },
      });
    }

    // Restaurants (P2)
    for (const r of AREA_SUR_RESTAURANTS) {
      const built = buildRestaurantGroup(r, aniso, this.textures, this.colliders);
      this.floorGroups[2].add(built.group);
      this.interactables.push({
        floor: 2,
        pos: built.interactPos,
        radius: 4.0,
        target: { kind: 'restaurant', restaurantId: r.id, label: `${r.name} · ${r.cuisine}` },
      });
    }

    // Mercadona (P0 West Wing)
    const mer = buildMercadonaZone(this.textures, aniso, this.colliders);
    this.floorGroups[0].add(mer.group);
    for (const a of mer.aisleInteractables) {
      this.interactables.push({
        floor: 0,
        pos: a.pos,
        radius: 3.6,
        target: { kind: 'mercadona_aisle', aisle: a.aisle, label: a.label },
      });
    }
    this.interactables.push({
      floor: 0,
      pos: mer.checkoutPos,
      radius: 4.0,
      target: { kind: 'mercadona_checkout', label: 'Mercadona · Caja y pago' },
    });

    // Cines Yelmo (P2 West Wing)
    const cin = buildCinemaZone(this.textures, aniso, this.colliders);
    this.floorGroups[2].add(cin.group);
    this.cinemaScreens = cin.screens;
    this.interactables.push({
      floor: 2,
      pos: cin.boxOfficePos,
      radius: 4.4,
      target: { kind: 'cinema_boxoffice', label: 'Cines Yelmo · Taquilla y cartelera' },
    });
    this.interactables.push({
      floor: 2,
      pos: cin.snacksPos,
      radius: 4.0,
      target: { kind: 'cinema_snacks', label: 'Cines Yelmo · Bar de palomitas' },
    });
    for (const room of cin.roomEntrances) {
      this.interactables.push({
        floor: 2,
        pos: room.pos,
        radius: 3.6,
        target: { kind: 'cinema_room', auditorium: room.auditorium, label: `Entrar Sala ${room.auditorium}` },
      });
    }

    // Ilusiona Bolera y Ocio (P2 East Wing)
    const ilu = buildIlusionaZone(this.textures, aniso, this.colliders);
    this.floorGroups[2].add(ilu.group);
    this.bowlingRig = ilu.bowlingRig;
    drawBowlingScoreboard(this.bowlingRig.scoreboardCtx, [], 0, 'PULSA [E] PARA JUGAR');
    this.bowlingRig.scoreboardTex.needsUpdate = true;
    this.interactables.push({
      floor: 2,
      pos: ilu.deskPos,
      radius: 6.2,
      target: { kind: 'bowling', label: 'Ilusiona Bolera · Jugar partida' },
    });

    // Panoramic Outdoor Terrace + Jerez Skyline (P2 South)
    this.floorGroups[2].add(buildTerraceZone(this.textures, aniso, this.colliders));

    // Food Court Seating Islands (P2 galleries)
    this.floorGroups[2].add(buildFoodCourtSeating());
  }

  private buildSignageAndAmenities(aniso: number) {
    // Architectural hanging floor blade signs (PLANTA 0, PLANTA 1, PLANTA 2) visible across atrium!
    const floorSigns: Array<{ floor: AreaSurFloor; title: string; subtitle: string; accent: string }> = [
      { floor: 0, title: 'PLANTA 0', subtitle: 'Mercadona · Primark · Deportes', accent: '#34d399' },
      { floor: 1, title: 'PLANTA 1', subtitle: 'Moda · Tecnología · Hogar', accent: '#f59e0b' },
      { floor: 2, title: 'PLANTA 2', subtitle: 'Restauración · Cines · Ilusiona · Terraza', accent: '#38bdf8' },
    ];
    for (const fs of floorSigns) {
      const fy = fs.floor * MALL_FLOOR_HEIGHT;
      const tex = makeFloorBladeSignTexture(fs.title, fs.subtitle, fs.accent, aniso);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: '#ffffff',
        emissiveIntensity: 0.48,
        side: THREE.DoubleSide,
      });
      for (const z of [-19.5, 19.5]) {
        const blade = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.3), mat);
        blade.position.set(0, fy + 5.1, z);
        this.floorGroups[fs.floor].add(blade);
      }
    }

    // Restroom portals & Info Desk
    for (const sv of AREA_SUR_SERVICES) {
      const fy = sv.floor * MALL_FLOOR_HEIGHT;
      if (sv.id === 'info-desk') {
        addGroundedBox(this.floorGroups[0], 4.8, 1.05, 1.9, sv.x, fy, sv.z, new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35 }), { castShadow: true });
        addGroundedBox(this.floorGroups[0], 5.0, 0.08, 2.1, sv.x, fy + 1.05, sv.z, new THREE.MeshStandardMaterial({ color: '#c49d59', roughness: 0.25, metalness: 0.85 }));
        const host = createMallNpcMesh('#b45309', '#111827', '#e5b89b', '#27272a', {
          outfitStyle: 'traje',
          accessory: 'gafas',
          seed: 4242,
        });
        host.group.position.set(sv.x, fy, sv.z - 0.8);
        this.floorGroups[0].add(host.group);
        this.npcs.push({
          rig: host,
          floor: 0,
          x: sv.x,
          z: sv.z - 0.8,
          behavior: 'talk',
          facingYaw: 0,
          dir: 1,
          axis: 'x',
          minCoord: sv.x,
          maxCoord: sv.x,
          speed: 0,
          phase: 0.4,
          waveOffset: 0,
        });
        this.colliders.push({ floor: 0, minX: sv.x - 2.6, maxX: sv.x + 2.6, minZ: sv.z - 1.2, maxZ: sv.z + 1.2 });
        this.interactables.push({
          floor: 0,
          pos: new THREE.Vector3(sv.x, fy, sv.z + 2.2),
          radius: 4.5,
          target: { kind: 'directory', label: 'Atención al Cliente · Directorio' },
        });
      } else {
        const wcTex = makeDirectionalSignTexture('ASEOS · WC', `PLANTA ${sv.floor}`, '#1e293b', '#38bdf8', aniso);
        const wcMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(3.8, 1.0),
          new THREE.MeshStandardMaterial({ map: wcTex, emissiveMap: wcTex, emissive: '#ffffff', emissiveIntensity: 0.38, side: THREE.DoubleSide }),
        );
        wcMesh.position.set(sv.x, fy + 3.2, sv.z);
        this.floorGroups[sv.floor].add(wcMesh);
        addGroundedBox(this.floorGroups[sv.floor], 4.2, 2.7, 0.4, sv.x, fy, sv.z, new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 }));
      }
    }

    // Interactive Digital Directory Totems on every floor
    const totemPositions: Array<{ floor: AreaSurFloor; x: number; z: number; rot: number }> = [
      { floor: 0, x: -16.5, z: 27, rot: Math.PI / 4 },
      { floor: 1, x: -16.5, z: 26, rot: Math.PI / 4 },
      { floor: 2, x: -16.5, z: 22, rot: Math.PI / 4 },
    ];
    for (const tp of totemPositions) {
      const fy = tp.floor * MALL_FLOOR_HEIGHT;
      const tGroup = new THREE.Group();
      tGroup.position.set(tp.x, fy, tp.z);
      tGroup.rotation.y = tp.rot;
      addGroundedBox(tGroup, 1.4, 2.45, 0.28, 0, 0, 0, new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.32, metalness: 0.72 }), { castShadow: true });
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(1.18, 1.8),
        new THREE.MeshStandardMaterial({ map: this.textures.directoryMap, emissiveMap: this.textures.directoryMap, emissive: '#ffffff', emissiveIntensity: 0.45 }),
      );
      scr.position.set(0, 1.28, 0.16);
      tGroup.add(scr);
      this.floorGroups[tp.floor].add(tGroup);
      this.interactables.push({
        floor: tp.floor,
        pos: new THREE.Vector3(tp.x, fy, tp.z),
        radius: 3.6,
        target: { kind: 'directory', label: 'Directorio digital interactivo' },
      });
    }

    // Benches & lush olive/ficus planters on clean wide gallery medians
    const amenitySpots: Array<{ floor: AreaSurFloor; x: number; z: number; kind: 'bench' | 'planter' }> = [
      { floor: 0, x: -21, z: 18, kind: 'planter' },
      { floor: 0, x: 21, z: 18, kind: 'planter' },
      { floor: 0, x: -21, z: -18, kind: 'planter' },
      { floor: 0, x: 21, z: -18, kind: 'planter' },
      { floor: 0, x: -21, z: 0, kind: 'bench' },
      { floor: 0, x: 21, z: 0, kind: 'bench' },
      { floor: 1, x: -24, z: 0, kind: 'bench' },
      { floor: 1, x: 24, z: 0, kind: 'bench' },
      { floor: 1, x: -26, z: -26, kind: 'planter' },
      { floor: 1, x: 26, z: -26, kind: 'planter' },
      { floor: 1, x: -26, z: 26, kind: 'planter' },
      { floor: 1, x: 26, z: 26, kind: 'planter' },
      { floor: 2, x: -20, z: 14, kind: 'planter' },
      { floor: 2, x: 20, z: 14, kind: 'planter' },
    ];
    for (const a of amenitySpots) {
      const fy = a.floor * MALL_FLOOR_HEIGHT;
      const obj = a.kind === 'bench' ? createBenchGroup() : createPlanterGroup(1.0, a.floor === 2 ? 'olive' : 'ficus');
      obj.position.set(a.x, fy, a.z);
      this.floorGroups[a.floor].add(obj);
    }

    // Central P0 Atrium Marble & LED Fountain (North-Central plaza, well clear of South escalators z=4.2..18.2!)
    const fountain = buildAtriumFountainGroup();
    fountain.group.position.set(0, 0, -10);
    this.floorGroups[0].add(fountain.group);
    this.fountainWaterMat = fountain.waterMat;
    this.colliders.push({ floor: 0, minX: -3.7, maxX: 3.7, minZ: -13.7, maxZ: -6.3 });

    // Suspended golden atrium chandelier rings inside the skylight void
    this.atriumMobiles = buildAtriumMobilesGroup();
    this.atriumMobiles.position.set(0, 0, 0);
    this.scene.add(this.atriumMobiles);

    // Modern Coffee & Snack Vending Machines along wide galleries
    const vendingSpots: Array<{ floor: AreaSurFloor; x: number; z: number; rot: number; kind: 'coffee' | 'snacks' }> = [
      { floor: 0, x: -17.5, z: -23.5, rot: Math.PI / 2, kind: 'coffee' },
      { floor: 0, x: 17.5, z: -23.5, rot: -Math.PI / 2, kind: 'snacks' },
      { floor: 1, x: -17.5, z: -23.5, rot: Math.PI / 2, kind: 'coffee' },
      { floor: 1, x: 17.5, z: -23.5, rot: -Math.PI / 2, kind: 'snacks' },
      { floor: 2, x: -17.5, z: -22, rot: Math.PI / 2, kind: 'coffee' },
      { floor: 2, x: 17.5, z: -22, rot: -Math.PI / 2, kind: 'snacks' },
    ];
    for (const v of vendingSpots) {
      const vm = buildVendingMachineGroup(v.kind);
      vm.position.set(v.x, v.floor * MALL_FLOOR_HEIGHT, v.z);
      vm.rotation.y = v.rot;
      this.floorGroups[v.floor].add(vm);
      this.colliders.push({ floor: v.floor, minX: v.x - 0.75, maxX: v.x + 0.75, minZ: v.z - 0.75, maxZ: v.z + 0.75 });
    }

    // Backlit Digital Advertising Billboards along galleries (clear of doorways & escalators)
    const adSpots: Array<{ floor: AreaSurFloor; x: number; z: number; rot: number; posterIdx: number }> = [
      { floor: 0, x: 17.2, z: 26, rot: -Math.PI / 5, posterIdx: 0 },
      { floor: 0, x: -21, z: 9, rot: Math.PI / 2, posterIdx: 1 },
      { floor: 0, x: 21, z: -9, rot: -Math.PI / 2, posterIdx: 2 },
      { floor: 1, x: 17.2, z: 25, rot: -Math.PI / 5, posterIdx: 0 },
      { floor: 1, x: -21, z: 9, rot: Math.PI / 2, posterIdx: 1 },
      { floor: 1, x: 21, z: -9, rot: -Math.PI / 2, posterIdx: 2 },
      { floor: 2, x: 17.2, z: 21, rot: -Math.PI / 6, posterIdx: 1 },
      { floor: 2, x: -17.2, z: -10, rot: Math.PI / 2, posterIdx: 2 },
    ];
    const posters = this.textures.adPosterMaps;
    if (posters.length > 0) {
      for (const ad of adSpots) {
        const tex = posters[ad.posterIdx % posters.length];
        const board = buildAdBillboardGroup(tex);
        board.position.set(ad.x, ad.floor * MALL_FLOOR_HEIGHT, ad.z);
        board.rotation.y = ad.rot;
        this.floorGroups[ad.floor].add(board);
        this.colliders.push({ floor: ad.floor, minX: ad.x - 0.9, maxX: ad.x + 0.9, minZ: ad.z - 0.9, maxZ: ad.z + 0.9 });
      }
    }

    // Brushed Stainless Trash Bins near benches, info desk, vending, entrance & terrace
    const binSpots: Array<[AreaSurFloor, number, number]> = [
      [0, -22.8, 0], [0, 22.8, 0], [0, 3.2, 27], [0, -17.5, -21.8], [0, 17.5, -21.8], [0, -8.5, 39], [0, 8.5, 39],
      [1, -25.8, 0], [1, 25.8, 0], [1, -17.5, -21.8], [1, 17.5, -21.8],
      [2, -19, 14], [2, 19, 14], [2, -20, 38], [2, 20, 38],
    ];
    for (const [bf, bx, bz] of binSpots) {
      const bin = buildTrashBinGroup();
      bin.position.set(bx, bf * MALL_FLOOR_HEIGHT, bz);
      this.floorGroups[bf].add(bin);
    }
  }

  private buildRoamingNpcs() {
    const shirts = ['#2563eb', '#db2777', '#059669', '#7c3aed', '#d97706', '#0f766e', '#be123c', '#334155', '#4f46e5', '#b45309', '#0284c7', '#65a30d'];
    const pantsPalette = ['#1e293b', '#334155', '#111827', '#1f2937', '#27272a', '#3f3f46', '#172554', '#292524'];
    const bagPalette = ['#ef4444', '#f59e0b', '#38bdf8', '#f472b6', '#10b981', '#eab308', '#a855f7'];
    const hats = ['ninguno', 'ninguno', 'gorra', 'gorra-blanca', 'gorra-negra', 'beanie', 'boina', 'fedora', 'visera', 'ninguno'];
    const accessories = ['ninguno', 'ninguno', 'gafas', 'gafas-aviador', 'auriculares', 'mochila', 'bufanda', 'cadena', 'ninguno'];
    const outfitStyles = ['default', 'default', 'streetwear', 'chandal', 'traje', 'chaleco', 'gabardina'];

    const makeVisitor = (
      idx: number,
      spec: {
        floor: AreaSurFloor;
        x: number;
        z: number;
        behavior: RoamingNpc['behavior'];
        facingYaw?: number;
        axis?: 'x' | 'z';
        minCoord?: number;
        maxCoord?: number;
        dir?: 1 | -1;
        speed?: number;
        withBag?: boolean;
        withPhone?: boolean;
      },
    ) => {
      const shirt = shirts[idx % shirts.length];
      const pants = pantsPalette[(idx * 3) % pantsPalette.length];
      const bag = bagPalette[(idx * 5) % bagPalette.length];
      const withBag = spec.withBag ?? (spec.behavior === 'walk' ? idx % 2 === 0 : idx % 3 === 0);
      const withPhone = spec.withPhone ?? spec.behavior === 'phone';
      const rig = createMallNpcMesh(shirt, pants, '#e5b89b', '#27272a', {
        withBag,
        bagColor: bag,
        withPhone,
        hatStyle: hats[(idx * 7) % hats.length],
        accessory: accessories[(idx * 5) % accessories.length],
        outfitStyle: outfitStyles[(idx * 3) % outfitStyles.length],
        seed: 1000 + idx * 173,
        scale: 0.72,
      });
      const facingYaw = spec.facingYaw ?? (spec.axis === 'x' ? ((spec.dir ?? 1) > 0 ? Math.PI / 2 : -Math.PI / 2) : (spec.dir ?? 1) > 0 ? 0 : Math.PI);
      rig.group.position.set(spec.x, spec.floor * MALL_FLOOR_HEIGHT, spec.z);
      rig.group.rotation.y = facingYaw;
      this.floorGroups[spec.floor].add(rig.group);
      this.npcs.push({
        rig,
        floor: spec.floor,
        x: spec.x,
        z: spec.z,
        behavior: spec.behavior,
        withBag,
        withPhone,
        facingYaw,
        dir: spec.dir ?? (idx % 2 === 0 ? 1 : -1),
        axis: spec.axis ?? 'z',
        minCoord: spec.minCoord ?? spec.z,
        maxCoord: spec.maxCoord ?? spec.z,
        speed: spec.speed ?? (1.35 + (idx % 4) * 0.25),
        phase: idx * 1.37,
        waveOffset: idx * 2.9,
      });
    };

    // 1. Active shoppers walking main galleries across P0, P1 & P2 (14 walkers)
    const walkRoutes: Array<{ floor: AreaSurFloor; axis: 'x' | 'z'; fixed: number; min: number; max: number; start: number; dir: 1 | -1 }> = [
      { floor: 0, axis: 'z', fixed: -24, min: -28, max: 28, start: -18, dir: 1 },
      { floor: 0, axis: 'z', fixed: -26, min: -28, max: 28, start: 16, dir: -1 },
      { floor: 0, axis: 'z', fixed: 24, min: -28, max: 28, start: -8, dir: 1 },
      { floor: 0, axis: 'z', fixed: 26, min: -28, max: 28, start: 22, dir: -1 },
      { floor: 0, axis: 'x', fixed: -29, min: -24, max: 24, start: -10, dir: 1 },
      { floor: 0, axis: 'x', fixed: 32, min: -22, max: 22, start: 12, dir: -1 },
      { floor: 1, axis: 'z', fixed: -28, min: -28, max: 28, start: -14, dir: 1 },
      { floor: 1, axis: 'z', fixed: 28, min: -28, max: 28, start: 10, dir: -1 },
      { floor: 1, axis: 'x', fixed: 28, min: -34, max: 34, start: -18, dir: 1 },
      { floor: 1, axis: 'x', fixed: -28, min: -34, max: 34, start: 16, dir: -1 },
      { floor: 1, axis: 'x', fixed: 0, min: -12, max: 12, start: 0, dir: 1 }, // crossing P1 central bridge!
      { floor: 2, axis: 'x', fixed: -28, min: -24, max: 24, start: -12, dir: 1 },
      { floor: 2, axis: 'x', fixed: 40, min: -40, max: 40, start: -24, dir: 1 },
      { floor: 2, axis: 'x', fixed: 37, min: -38, max: 38, start: 18, dir: -1 },
    ];
    let nIdx = 0;
    for (const rt of walkRoutes) {
      makeVisitor(nIdx++, {
        floor: rt.floor,
        x: rt.axis === 'x' ? rt.start : rt.fixed,
        z: rt.axis === 'z' ? rt.start : rt.fixed,
        behavior: 'walk',
        axis: rt.axis,
        minCoord: rt.min,
        maxCoord: rt.max,
        dir: rt.dir,
      });
    }

    // 2. Browsing storefront windows & atrium fountain (7 visitors)
    const browsers: Array<{ floor: AreaSurFloor; x: number; z: number; yaw: number }> = [
      { floor: 0, x: -30.5, z: 14, yaw: -Math.PI / 2 }, // Mercadona entrance
      { floor: 0, x: 5.2, z: -10, yaw: -Math.PI / 2 },   // Admiring P0 fountain
      { floor: 0, x: -5.2, z: -10, yaw: Math.PI / 2 },   // Admiring P0 fountain
      { floor: 0, x: 29.5, z: 12, yaw: Math.PI / 2 },    // East wing fashion window
      { floor: 1, x: -31, z: -12, yaw: -Math.PI / 2 },   // P1 West fashion window
      { floor: 1, x: 31, z: 14, yaw: Math.PI / 2 },      // P1 East tech window
      { floor: 2, x: 29, z: 24, yaw: Math.PI / 2 },      // Looking at food court / arcade
    ];
    for (const b of browsers) {
      makeVisitor(nIdx++, { floor: b.floor, x: b.x, z: b.z, behavior: 'browse', facingYaw: b.yaw, withBag: true });
    }

    // 3. Talking friend pairs facing each other with natural gestures (3 pairs = 6 visitors)
    const talkPairs: Array<{ floor: AreaSurFloor; x1: number; z1: number; x2: number; z2: number }> = [
      { floor: 0, x1: -10, z1: 31, x2: -8.6, z2: 30.8 },
      { floor: 1, x1: 23, z1: 18, x2: 24.3, z2: 18.2 },
      { floor: 2, x1: -24, z1: 39, x2: -22.7, z2: 39.2 }, // terrace chat
    ];
    for (const tp of talkPairs) {
      const yaw1 = Math.atan2(tp.x2 - tp.x1, tp.z2 - tp.z1);
      const yaw2 = Math.atan2(tp.x1 - tp.x2, tp.z1 - tp.z2);
      makeVisitor(nIdx++, { floor: tp.floor, x: tp.x1, z: tp.z1, behavior: 'talk', facingYaw: yaw1 });
      makeVisitor(nIdx++, { floor: tp.floor, x: tp.x2, z: tp.z2, behavior: 'talk', facingYaw: yaw2, withBag: true });
    }

    // 4. Visitors checking their glowing smartphones (5 visitors)
    const phoneSpots: Array<{ floor: AreaSurFloor; x: number; z: number; yaw: number }> = [
      { floor: 0, x: 9.5, z: 33, yaw: Math.PI },
      { floor: 0, x: -20, z: -22.5, yaw: 0.4 },
      { floor: 1, x: -19, z: 22, yaw: -0.6 },
      { floor: 1, x: 19, z: -22, yaw: 2.3 },
      { floor: 2, x: 6, z: 42, yaw: 0 }, // terrace skyline photo!
    ];
    for (const ps of phoneSpots) {
      makeVisitor(nIdx++, { floor: ps.floor, x: ps.x, z: ps.z, behavior: 'phone', facingYaw: ps.yaw, withPhone: true });
    }
  }

  private isInsideAtriumVoid(floor: AreaSurFloor, x: number, z: number): boolean {
    if (floor === 0) return false;
    if (Math.abs(x) < ATRIUM_HALF_W - 0.15 && Math.abs(z) < ATRIUM_HALF_D - 0.15) {
      if (floor === 1 && Math.abs(z) <= F1_BRIDGE_HALF_D - 0.1) return false; // solid central bridge!
      return true;
    }
    return false;
  }

  private resolveCollisions(nx: number, nz: number): [number, number] {
    let x = THREE.MathUtils.clamp(nx, -MALL_HALF_W + 1.2, MALL_HALF_W - 1.2);
    let z = THREE.MathUtils.clamp(nz, -MALL_HALF_D + 1.2, MALL_HALF_D - 1.0);
    // Keep out of empty atrium void on P1 & P2
    if (this.isInsideAtriumVoid(this.floor, x, z)) {
      if (!this.isInsideAtriumVoid(this.floor, this.px, z)) x = this.px;
      else if (!this.isInsideAtriumVoid(this.floor, x, this.pz)) z = this.pz;
      else { x = this.px; z = this.pz; }
    }
    const r = 0.58;
    for (const c of this.colliders) {
      if (c.floor !== this.floor) continue;
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
        const pushL = x + r - c.minX;
        const pushR = c.maxX - (x - r);
        const pushT = z + r - c.minZ;
        const pushB = c.maxZ - (z - r);
        const m = Math.min(pushL, pushR, pushT, pushB);
        if (m === pushL) x = c.minX - r;
        else if (m === pushR) x = c.maxX + r;
        else if (m === pushT) z = c.minZ - r;
        else z = c.maxZ + r;
      }
    }
    return [x, z];
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (this.inputLocked) return;
    if (e.code === 'KeyE' || e.code === 'Enter') {
      if (this.bowlingState.active && this.bowlingState.phase === 'aim') {
        this.throwBowlingBall();
      } else {
        this.triggerInteract();
      }
    } else if (e.code === 'Space' && this.bowlingState.active && this.bowlingState.phase === 'aim') {
      e.preventDefault();
      this.throwBowlingBall();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.inputLocked || this.bowlingState.active) return;
    this.isDragging = true;
    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.audio.unlock();
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDragging || this.inputLocked || this.bowlingState.active) return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.yaw -= dx * 0.0052;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -0.58, 0.52);
  };

  private handlePointerUp = () => {
    this.isDragging = false;
  };

  public setInputLocked(locked: boolean) {
    this.inputLocked = locked;
    if (locked) {
      this.keys.clear();
      this.touchMove = { x: 0, y: 0 };
      this.isDragging = false;
    }
  }

  public setTouchMove(x: number, y: number) {
    this.touchMove.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMove.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setMuted(muted: boolean) {
    this.audio.setMuted(muted);
  }

  public setOverrideHour(hour: number | null) {
    this.overrideHour = hour;
    this.applyScheduleMood();
  }

  public getPositionSnapshot() {
    return { floor: this.floor, x: Math.round(this.px * 10) / 10, z: Math.round(this.pz * 10) / 10, yaw: this.yaw };
  }

  private createRemoteLabelSprite(p: AreaSurRemotePlayer): THREE.Sprite {
    const sameFloor = p.floor === this.floor;
    const clanName = getClanDisplayName(p.clanSlug);
    const subParts: string[] = [];
    if (clanName) subParts.push(clanName);
    if (!sameFloor) subParts.push(`Planta ${p.floor}`);
    const sprite = createLabelSprite(p.nickname, {
      bg: 'rgba(15, 23, 42, 0.88)',
      border: p.clanColor || 'rgba(245, 158, 11, 0.85)',
      color: '#ffffff',
      subText: subParts.length > 0 ? subParts.join(' · ') : undefined,
      subColor: '#fde68a',
      scale: 0.0115,
    });
    sprite.position.set(0, clanName ? 3.18 : 3.05, 0);
    return sprite;
  }

  private disposeSprite(sprite: THREE.Sprite) {
    const mat = sprite.material as THREE.SpriteMaterial;
    if (mat.map) mat.map.dispose();
    mat.dispose();
  }

  public syncRemotePlayers(players: AreaSurRemotePlayer[]) {
    const keep = new Set(players.map((p) => p.uid));
    for (const uid of [...this.remotePlayers.keys()]) {
      if (!keep.has(uid)) this.removeRemotePlayer(uid);
    }
    for (const p of players) this.upsertRemotePlayer(p);
  }

  public upsertRemotePlayer(p: AreaSurRemotePlayer) {
    const appKey = `${p.nickname}|${p.shirtColor}|${p.hatStyle}|${p.accessory}|${p.pantsColor}|${p.outfitStyle}|${p.clanSlug ?? ''}|${p.clanColor ?? ''}`;
    const existing = this.remotePlayers.get(p.uid);
    if (existing) {
      existing.data = p;
      if (existing.appearanceKey !== appKey) {
        existing.appearanceKey = appKey;
        existing.avatar.setAppearance(p.shirtColor, p.hatStyle, {
          accessory: p.accessory,
          pantsColor: p.pantsColor,
          outfitStyle: p.outfitStyle,
        });
        existing.avatar.labelSlot.remove(existing.labelSprite);
        this.disposeSprite(existing.labelSprite);
        existing.labelSprite = this.createRemoteLabelSprite(p);
        existing.labelKey = p.floor === this.floor ? 'same' : `P${p.floor}`;
        existing.avatar.labelSlot.add(existing.labelSprite);
      }
      return;
    }

    const avatar = createAvatarRig({
      shirtColor: p.shirtColor,
      hatStyle: p.hatStyle,
      accessory: p.accessory,
      pantsColor: p.pantsColor,
      outfitStyle: p.outfitStyle,
      seed: p.uid.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 0),
      scale: 0.72,
      castShadow: false,
    });
    const labelSprite = this.createRemoteLabelSprite(p);
    avatar.labelSlot.add(labelSprite);
    const startY = Number.isFinite(p.y) ? p.y : p.floor * MALL_FLOOR_HEIGHT;
    avatar.group.position.set(p.x, startY, p.z);
    avatar.group.rotation.y = p.yaw + Math.PI;
    this.scene.add(avatar.group);

    this.remotePlayers.set(p.uid, {
      data: p,
      avatar,
      labelSprite,
      labelKey: p.floor === this.floor ? 'same' : `P${p.floor}`,
      curFloor: p.floor,
      curX: p.x,
      curY: startY,
      curZ: p.z,
      curYaw: p.yaw,
      appearanceKey: appKey,
    });
  }

  public removeRemotePlayer(uid: string) {
    const entry = this.remotePlayers.get(uid);
    if (!entry) return;
    this.scene.remove(entry.avatar.group);
    this.disposeSprite(entry.labelSprite);
    disposeObject3D(entry.avatar.group);
    this.remotePlayers.delete(uid);
  }

  public rideElevatorTo(targetFloor: AreaSurFloor) {
    this.startElevatorRide(targetFloor);
  }

  public teleportToFloorPoint(floor: AreaSurFloor, x: number, z: number, yaw = 0) {
    this.ridingElevator = null;
    this.ridingEscalator = null;
    this.floor = floor;
    this.playerY = floor * MALL_FLOOR_HEIGHT;
    const [cx, cz] = this.resolveCollisions(x, z);
    this.px = cx;
    this.pz = cz;
    this.yaw = yaw;
    this.pitch = 0;
    this.escalatorCooldown = 1.2;
    this.audio.playChime(580, 0.14);
  }

  public playSfx(kind: 'buy' | 'eat' | 'door' | 'elevator') {
    this.audio.unlock();
    if (kind === 'buy') this.audio.playPurchase();
    else if (kind === 'eat') this.audio.playEat();
    else if (kind === 'door') this.audio.playSlidingDoor();
    else if (kind === 'elevator') this.audio.playElevatorDing();
  }

  public startElevatorRide(targetFloor: AreaSurFloor) {
    if (this.ridingElevator || this.ridingEscalator || targetFloor === this.floor) return;
    this.ridingElevator = {
      targetFloor,
      startY: this.floor * MALL_FLOOR_HEIGHT,
      endY: targetFloor * MALL_FLOOR_HEIGHT,
      t: 0,
    };
    this.audio.playElevatorDing();
  }

  public setWaypoint(pt: AreaSurDirectoryPoint | null) {
    this.waypointTarget = pt;
    if (!pt) {
      this.waypointMarker.visible = false;
      return;
    }
    this.waypointMarker.position.set(pt.x, pt.floor * MALL_FLOOR_HEIGHT, pt.z);
    this.waypointMarker.visible = true;
    this.audio.playChime(660, 0.12);
  }

  public clearWaypoint() {
    this.setWaypoint(null);
  }

  public triggerInteract() {
    if (this.currentPrompt) {
      this.audio.playChime(620, 0.1);
      this.callbacks.onInteract(this.currentPrompt);
    }
  }

  private applyScheduleMood() {
    const sched = getAreaSurSchedule(new Date(), this.overrideHour);
    const retailClosed = !sched.retailOpen;
    for (const s of this.shutterMeshes) s.visible = retailClosed;

    // Exterior vista (seen through South glass doors, skylight & open P2 terrace) follows global 2h clock.
    // Interior commercial lighting ALWAYS stays bright, warm, and inviting at every hour!
    const hourFloat = this.overrideHour !== null ? this.overrideHour : getWorldHourFloat();
    const wl = evaluateWorldLighting(hourFloat, this._worldLighting);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setRGB(wl.midSky.r, wl.midSky.g, wl.midSky.b);
    } else {
      this.scene.background = new THREE.Color().setRGB(wl.midSky.r, wl.midSky.g, wl.midSky.b);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setRGB(
        THREE.MathUtils.lerp(wl.fog.r, 0.88, 0.42),
        THREE.MathUtils.lerp(wl.fog.g, 0.87, 0.42),
        THREE.MathUtils.lerp(wl.fog.b, 0.85, 0.42),
      );
      this.scene.fog.near = 105;
      this.scene.fog.far = 290;
    }

    // Constant high-quality commercial interior lighting (subtle warm tint shift only from skylight)
    const skylightFactor = wl.isNightLight ? 0 : Math.min(1, wl.sunIntensity / 2.5);
    this.hemiLight.intensity = 0.90 + skylightFactor * 0.08;
    this.sunLight.intensity = 1.25 + skylightFactor * 0.25;
    this.sunLight.color.setRGB(
      THREE.MathUtils.lerp(1.0, wl.sunColor.r, skylightFactor * 0.28),
      THREE.MathUtils.lerp(0.95, wl.sunColor.g, skylightFactor * 0.28),
      THREE.MathUtils.lerp(0.86, wl.sunColor.b, skylightFactor * 0.28),
    );
  }

  // -------------------- BOWLING --------------------
  public startBowlingGame() {
    this.resetPinsForLane(1);
    this.bowlingStrikes = 0;
    this.bowlingState = {
      active: true,
      frame: 0,
      rollInFrame: 1,
      pinsRemaining: 10,
      score: 0,
      frames: [],
      phase: 'aim',
      aimOffset: 0,
      power: 0.84,
      spin: 0,
      ballColor: '#22d3ee',
      statusText: 'TURNO 1 · APUNTA',
      lastKnockdown: 0,
    };
    this.resetBallToApproach();
    this.updateBowlingScoreboard();
    this.callbacks.onBowlingUpdate({ ...this.bowlingState });
  }

  public updateBowlingAim(patch: Partial<Pick<BowlingHudState, 'aimOffset' | 'power' | 'spin' | 'ballColor'>>) {
    if (!this.bowlingState.active || this.bowlingState.phase !== 'aim') return;
    if (patch.aimOffset !== undefined) this.bowlingState.aimOffset = THREE.MathUtils.clamp(patch.aimOffset, -0.9, 0.9);
    if (patch.power !== undefined) this.bowlingState.power = THREE.MathUtils.clamp(patch.power, 0.4, 1.0);
    if (patch.spin !== undefined) this.bowlingState.spin = THREE.MathUtils.clamp(patch.spin, -1, 1);
    if (patch.ballColor) {
      this.bowlingState.ballColor = patch.ballColor;
      (this.bowlingRig.ballMesh.material as THREE.MeshStandardMaterial).color.set(patch.ballColor);
    }
    this.resetBallToApproach();
    this.callbacks.onBowlingUpdate({ ...this.bowlingState });
  }

  public throwBowlingBall() {
    if (!this.bowlingState.active || this.bowlingState.phase !== 'aim') return;
    this.bowlingState.phase = 'rolling';
    this.bowlingState.statusText = '¡LANZAMIENTO!';
    const speed = 13.5 + this.bowlingState.power * 11.5;
    this.bowlingBallVel.set(this.bowlingState.spin * 0.85, 0, -speed);
    this.bowlingRig.aimArrow.visible = false;
    this.audio.playBowlingRoll();
    this.callbacks.onBowlingUpdate({ ...this.bowlingState });
  }

  public updateBowlingControls(patch: Partial<Pick<BowlingHudState, 'aimOffset' | 'power' | 'spin' | 'ballColor'>>) {
    this.updateBowlingAim(patch);
  }

  public exitBowlingGame() {
    this.exitBowlingMode();
  }

  public exitBowlingMode() {
    this.bowlingState.active = false;
    this.bowlingRig.aimArrow.visible = true;
    this.callbacks.onBowlingUpdate({ ...this.bowlingState });
  }

  private resetBallToApproach() {
    const lane = BOWLING_LANES[1];
    const y0 = 2 * MALL_FLOOR_HEIGHT;
    this.bowlingRig.ballMesh.position.set(lane.x + this.bowlingState.aimOffset, y0 + 0.38, lane.zStart + 0.6);
    this.bowlingRig.aimArrow.position.set(lane.x + this.bowlingState.aimOffset, y0 + 0.22, lane.zStart - 2.2);
    this.bowlingRig.aimArrow.rotation.z = -this.bowlingState.spin * 0.28;
    this.bowlingRig.aimArrow.visible = true;
  }

  private resetPinsForLane(laneIdx: number) {
    const y0 = 2 * MALL_FLOOR_HEIGHT;
    for (const p of this.bowlingRig.pins) {
      if (p.laneIndex !== laneIdx) continue;
      p.x = p.homeX;
      p.z = p.homeZ;
      p.vx = 0;
      p.vz = 0;
      p.fallen = false;
      p.tiltAngle = 0;
      p.mesh.position.set(p.homeX, y0 + 0.12, p.homeZ);
      p.mesh.rotation.set(0, 0, 0);
    }
  }

  private updateBowlingScoreboard() {
    drawBowlingScoreboard(
      this.bowlingRig.scoreboardCtx,
      this.bowlingState.frames.map((f) => ({ label: f.label, total: f.total })),
      this.bowlingState.score,
      this.bowlingState.statusText,
    );
    this.bowlingRig.scoreboardTex.needsUpdate = true;
  }

  private stepBowling(dt: number) {
    if (!this.bowlingState.active) return;
    const lane = BOWLING_LANES[1];
    const y0 = 2 * MALL_FLOOR_HEIGHT;
    if (this.bowlingState.phase === 'rolling') {
      const bm = this.bowlingRig.ballMesh;
      this.bowlingBallVel.x += this.bowlingState.spin * 1.15 * dt;
      bm.position.x += this.bowlingBallVel.x * dt;
      bm.position.z += this.bowlingBallVel.z * dt;
      bm.rotation.x -= Math.abs(this.bowlingBallVel.z) * dt * 2.2;
      if (bm.position.x < lane.x - 1.18) {
        bm.position.x = lane.x - 1.18;
        this.bowlingBallVel.x = 0;
      } else if (bm.position.x > lane.x + 1.18) {
        bm.position.x = lane.x + 1.18;
        this.bowlingBallVel.x = 0;
      }

      let hitNow = 0;
      for (const p of this.bowlingRig.pins) {
        if (p.laneIndex !== 1 || p.fallen) continue;
        const d = Math.hypot(bm.position.x - p.x, bm.position.z - p.z);
        if (d < 0.52) {
          p.fallen = true;
          hitNow++;
          const nx = (p.x - bm.position.x) / Math.max(0.05, d);
          const nz = (p.z - bm.position.z) / Math.max(0.05, d);
          p.vx = nx * 4.5 + this.bowlingBallVel.x * 0.4;
          p.vz = nz * 5.2 + this.bowlingBallVel.z * 0.3;
          p.tiltAxisX = -nz;
          p.tiltAxisZ = nx;
        }
      }
      if (hitNow > 0) this.audio.playPinCrash(hitNow);

      for (const a of this.bowlingRig.pins) {
        if (a.laneIndex !== 1 || !a.fallen) continue;
        for (const b of this.bowlingRig.pins) {
          if (b.laneIndex !== 1 || b.fallen) continue;
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          if (d < 0.46) {
            b.fallen = true;
            b.vx = a.vx * 0.65;
            b.vz = a.vz * 0.65;
            b.tiltAxisX = a.tiltAxisX;
            b.tiltAxisZ = a.tiltAxisZ;
          }
        }
      }
      if (bm.position.z < lane.zPins - 2.0) {
        this.bowlingState.phase = 'settling';
        this.bowlingSettleTimer = 1.15;
      }
    } else if (this.bowlingState.phase === 'settling') {
      this.bowlingSettleTimer -= dt;
      if (this.bowlingSettleTimer <= 0) this.finalizeBowlingRoll();
    }

    for (const p of this.bowlingRig.pins) {
      if (p.laneIndex !== 1 || !p.fallen) continue;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.vx *= 0.92;
      p.vz *= 0.92;
      p.tiltAngle = Math.min(Math.PI * 0.5, p.tiltAngle + dt * 6.5);
      p.mesh.position.set(p.x, y0 + 0.12 + Math.sin(p.tiltAngle) * 0.08, p.z);
      p.mesh.rotation.set(p.tiltAxisX * p.tiltAngle, 0, p.tiltAxisZ * p.tiltAngle);
    }
  }

  private finalizeBowlingRoll() {
    const remaining = this.bowlingRig.pins.filter((p) => p.laneIndex === 1 && !p.fallen).length;
    const prevRem = this.bowlingState.pinsRemaining;
    const knocked = Math.max(0, prevRem - remaining);
    this.bowlingState.lastKnockdown = knocked;
    this.bowlingState.pinsRemaining = remaining;

    if (this.bowlingState.rollInFrame === 1) {
      if (remaining === 0) {
        this.bowlingStrikes++;
        this.bowlingState.score += 18;
        this.bowlingState.frames.push({ r1: 10, r2: null, label: 'X', total: String(this.bowlingState.score) });
        this.bowlingState.statusText = '¡STRIKE!';
        this.audio.playPurchase();
        this.advanceBowlingFrame();
      } else {
        this.bowlingState.score += knocked;
        this.bowlingState.rollInFrame = 2;
        this.bowlingState.phase = 'aim';
        this.bowlingState.statusText = `${knocked} BOLOS · TIRO 2`;
        this.resetBallToApproach();
      }
    } else {
      const r1 = 10 - prevRem;
      if (remaining === 0) {
        this.bowlingState.score += knocked + 5;
        this.bowlingState.frames.push({ r1, r2: knocked, label: `${r1}/`, total: String(this.bowlingState.score) });
        this.bowlingState.statusText = '¡SPARE!';
        this.audio.playPurchase();
      } else {
        this.bowlingState.score += knocked;
        this.bowlingState.frames.push({ r1, r2: knocked, label: `${r1}-${knocked}`, total: String(this.bowlingState.score) });
        this.bowlingState.statusText = `${r1 + knocked} EN RONDA`;
      }
      this.advanceBowlingFrame();
    }
    this.updateBowlingScoreboard();
    this.callbacks.onBowlingUpdate({ ...this.bowlingState });
  }

  private advanceBowlingFrame() {
    this.bowlingState.frame++;
    this.bowlingState.rollInFrame = 1;
    if (this.bowlingState.frame >= 5) {
      this.bowlingState.phase = 'finished';
      this.bowlingState.statusText = `FINAL · ${this.bowlingState.score} PTS`;
      this.callbacks.onBowlingFinished(this.bowlingState.score, this.bowlingStrikes);
    } else {
      this.resetPinsForLane(1);
      this.bowlingState.pinsRemaining = 10;
      this.bowlingState.phase = 'aim';
      this.resetBallToApproach();
    }
  }

  private computeZoneLabel(): string {
    if (this.floor === 0) {
      const B = AREA_SUR_MERCADONA_BOUNDS;
      if (this.px < B.x + B.w * 0.5 && Math.abs(this.pz - B.z) < B.d * 0.5) return 'Mercadona';
      if (Math.abs(this.px) < 12 && this.pz > 30) return 'Acceso Principal · Área Sur';
      return 'Planta Baja · Moda, Deportes y Supermercado';
    }
    if (this.floor === 1) {
      if (Math.abs(this.px) < ATRIUM_HALF_W && Math.abs(this.pz) < F1_BRIDGE_HALF_D + 1) return 'Puente Central · Planta 1';
      return 'Planta 1 · Moda, Tecnología y Hogar';
    }
    if (this.pz > 32) return 'Terraza Mirador · Jerez';
    if (this.px < -33 && this.pz < 18) return 'Cines Yelmo · Planta 2';
    if (this.px > 33 && this.pz < 18) return 'Ilusiona Bolera y Ocio';
    return 'Planta 2 · Restauración y Ocio';
  }

  private syncCamera() {
    if (this.bowlingState.active) {
      const lane = BOWLING_LANES[1];
      const y0 = 2 * MALL_FLOOR_HEIGHT;
      const bz = this.bowlingRig.ballMesh.position.z;
      const camZ = this.bowlingState.phase === 'aim' ? lane.zStart + 5.8 : Math.min(lane.zStart + 5.8, bz + 6.4);
      this.camera.position.set(lane.x + this.bowlingState.aimOffset * 0.35, y0 + 2.65, camZ);
      this.camera.lookAt(lane.x, y0 + 0.55, lane.zPins);
      return;
    }
    this.camera.position.set(this.px, this.playerY + this.eyeHeight, this.pz);
    this._camEuler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this._camEuler);
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    if (!this.isSoftwareGl && !shouldRenderPacedFrame(this.lastPacedRenderAt, now, 60)) {
      return;
    }
    this.lastPacedRenderAt = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // Smoothly keep exterior vista/skylight synced to the global 2-hour cycle (throttled ~4 Hz)
    if (this.elapsed - this.lastMoodApplyAt >= 0.25) {
      this.lastMoodApplyAt = this.elapsed;
      this.applyScheduleMood();
    }

    // 1. Animated horizontally-level escalator treads moving in exact travel direction
    for (const esc of this.escalators) {
      const dirSign = esc.travel === 'up' ? 1 : -1;
      const n = esc.steps.length;
      for (let i = 0; i < n; i++) {
        const raw = (i / n + this.elapsed * 0.17 * dirSign) % 1;
        const t = raw < 0 ? raw + 1 : raw;
        esc.steps[i].position.set(
          esc.x,
          THREE.MathUtils.lerp(esc.yLow + 0.04, esc.yHigh - 0.02, t),
          THREE.MathUtils.lerp(esc.zBottom, esc.zTop, t),
        );
      }
    }

    // 2. Smooth physical elevator riding
    if (this.ridingElevator) {
      this.ridingElevator.t += dt * 0.55;
      const k = Math.min(1, this.ridingElevator.t);
      const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.playerY = THREE.MathUtils.lerp(this.ridingElevator.startY, this.ridingElevator.endY, ease);
      for (const cab of this.elevatorCabs) cab.position.y = this.playerY;
      if (k >= 1) {
        this.floor = this.ridingElevator.targetFloor;
        this.playerY = this.floor * MALL_FLOOR_HEIGHT;
        this.ridingElevator = null;
        this.audio.playElevatorDing();
      }
    } else if (this.ridingEscalator) {
      // 3. Smooth physical escalator glide up/down the inclined ramp (no teleport!)
      const r = this.ridingEscalator;
      r.t += dt * 0.52;
      const k = Math.min(1, r.t);
      this.px = r.esc.x;
      this.pz = THREE.MathUtils.lerp(r.startZ, r.endZ, k);
      this.playerY = THREE.MathUtils.lerp(r.startY, r.endY, k);
      if (k >= 1) {
        this.floor = r.targetFloor;
        this.playerY = this.floor * MALL_FLOOR_HEIGHT;
        const outDir = r.endZ > r.startZ ? 1 : -1;
        this.pz = r.endZ + outDir * 1.4;
        this.ridingEscalator = null;
        this.escalatorCooldown = 1.6;
      }
    } else if (!this.inputLocked && !this.bowlingState.active) {
      // 4. First-person player walking & collision resolution
      let fwd = 0;
      let str = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) str -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) str += 1;
      fwd += -this.touchMove.y;
      str += this.touchMove.x;

      let movedNow = false;
      if (Math.abs(fwd) > 0.01 || Math.abs(str) > 0.01) {
        const mag = Math.hypot(fwd, str);
        fwd /= Math.max(1, mag);
        str /= Math.max(1, mag);
        const speed = this.keys.has('ShiftLeft') ? 10.6 : 6.8;
        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        const vx = (-sinY * fwd + cosY * str) * speed;
        const vz = (-cosY * fwd - sinY * str) * speed;
        const [nx, nz] = this.resolveCollisions(this.px + vx * dt, this.pz + vz * dt);
        movedNow = Math.hypot(nx - this.px, nz - this.pz) > 0.002;
        this.px = nx;
        this.pz = nz;
      }
      this.lastLocalMoving = movedNow;

      if (this.escalatorCooldown > 0) this.escalatorCooldown -= dt;
      if (this.autoExitCooldown > 0) this.autoExitCooldown -= dt;

      // Auto-board escalator when walking straight into its entry landing
      if (this.escalatorCooldown <= 0) {
        for (const esc of this.escalators) {
          if (this.floor !== esc.fromFloor) continue;
          const entryZ = esc.travel === 'up' ? esc.zBottom : esc.zTop;
          if (Math.abs(this.px - esc.x) < 1.25 && Math.abs(this.pz - entryZ) < 1.55) {
            const exitZ = esc.travel === 'up' ? esc.zTop : esc.zBottom;
            this.ridingEscalator = {
              esc,
              t: 0,
              startY: esc.fromFloor * MALL_FLOOR_HEIGHT,
              endY: esc.toFloor * MALL_FLOOR_HEIGHT,
              startZ: entryZ,
              endZ: exitZ,
              targetFloor: esc.toFloor,
            };
            this.audio.playSlidingDoor();
            break;
          }
        }
      }

      // Automatic sliding glass doors open gracefully near South entrance
      if (this.slidingDoors) {
        const nearDoor = this.floor === 0 && Math.abs(this.px) < 8 && this.pz > MALL_HALF_D - 10;
        const target = nearDoor ? 1 : 0;
        this.slidingDoors.openAmt += (target - this.slidingDoors.openAmt) * Math.min(1, dt * 6);
        this.slidingDoors.left.position.x = -2.6 - this.slidingDoors.openAmt * 3.8;
        this.slidingDoors.right.position.x = 2.6 + this.slidingDoors.openAmt * 3.8;
        if (this.autoExitCooldown <= 0 && this.floor === 0 && Math.abs(this.px) < 6 && this.pz > MALL_HALF_D - 1.15) {
          this.autoExitCooldown = 999;
          this.callbacks.onExitToJerez();
        }
      }
    }

    // 5. Real-avatar mall visitors (with distance LOD for smooth performance)
    const maxAnimDistSq = 52 * 52;
    for (const n of this.npcs) {
      if (n.behavior === 'walk') {
        if (n.axis === 'x') {
          n.x += n.dir * n.speed * dt;
          if (n.x > n.maxCoord) n.dir = -1;
          if (n.x < n.minCoord) n.dir = 1;
          n.facingYaw = n.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          n.z += n.dir * n.speed * dt;
          if (n.z > n.maxCoord) n.dir = -1;
          if (n.z < n.minCoord) n.dir = 1;
          n.facingYaw = n.dir > 0 ? 0 : Math.PI;
        }
        n.rig.group.position.set(n.x, n.floor * MALL_FLOOR_HEIGHT, n.z);
        n.rig.group.rotation.y = n.facingYaw;
      }

      const ddx = n.x - this.px;
      const ddy = n.floor * MALL_FLOOR_HEIGHT - this.playerY;
      const ddz = n.z - this.pz;
      if (ddx * ddx + ddy * ddy + ddz * ddz > maxAnimDistSq) continue;

      const t = this.elapsed + n.phase;
      if (n.behavior === 'walk') {
        n.rig.avatar.animateWalk(t * 0.72, true);
        if (n.withBag) n.rig.avatar.rightArm.rotation.x = -0.18;
      } else if (n.behavior === 'phone') {
        n.rig.avatar.animateWalk(t * 0.5, false);
        n.rig.avatar.rightArm.rotation.x = -0.82;
        n.rig.avatar.rightArm.rotation.z = -0.12;
        n.rig.avatar.bodyPivot.rotation.x = 0.06;
      } else if (n.behavior === 'talk') {
        const waveCycle = (this.elapsed + n.waveOffset) % 14;
        if (waveCycle < 2.2) {
          n.rig.avatar.animateEmote('saludo', waveCycle);
        } else {
          n.rig.avatar.animateWalk(t * 0.55, false);
          n.rig.avatar.rightArm.rotation.x = -0.38 + Math.sin(t * 2.8) * 0.22;
          n.rig.avatar.leftArm.rotation.x = -0.22 + Math.cos(t * 2.2) * 0.14;
        }
      } else {
        // Browsing window / fountain
        n.rig.avatar.animateWalk(t * 0.45, false);
        n.rig.group.rotation.y = n.facingYaw + Math.sin(t * 0.55) * 0.18;
        if (n.withBag) n.rig.avatar.rightArm.rotation.x = -0.18;
      }
    }

    // 5b. Real multiplayer remote players inside Área Sur (smooth interpolation + real avatar rig!)
    for (const rp of this.remotePlayers.values()) {
      const k = Math.min(1, dt * 10);
      rp.curX += (rp.data.x - rp.curX) * k;
      rp.curY += (rp.data.y - rp.curY) * k;
      rp.curZ += (rp.data.z - rp.curZ) * k;
      // Shortest-angle yaw lerp
      let dyaw = rp.data.yaw - rp.curYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      rp.curYaw += dyaw * k;

      rp.avatar.group.position.set(rp.curX, rp.curY, rp.curZ);
      rp.avatar.group.rotation.y = rp.curYaw + Math.PI;
      rp.avatar.animateWalk(this.elapsed, rp.data.moving);

      // Update floor sub-label if local player or remote player changed floor
      const nextLabelKey = rp.data.floor === this.floor ? 'same' : `P${rp.data.floor}`;
      if (rp.labelKey !== nextLabelKey) {
        rp.labelKey = nextLabelKey;
        rp.avatar.labelSlot.remove(rp.labelSprite);
        this.disposeSprite(rp.labelSprite);
        rp.labelSprite = this.createRemoteLabelSprite(rp.data);
        rp.avatar.labelSlot.add(rp.labelSprite);
      }
    }

    // Subtle fountain water shimmer & atrium chandelier rotation
    if (this.fountainWaterMat) {
      this.fountainWaterMat.emissiveIntensity = 0.24 + Math.sin(this.elapsed * 2.6) * 0.1;
    }
    if (this.atriumMobiles) {
      this.atriumMobiles.rotation.y += dt * 0.12;
    }

    this.cinemaScreens.forEach((sc, i) => {
      const m = sc.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 0.72 + Math.sin(this.elapsed * (1.2 + i * 0.35)) * 0.16;
    });
    if (this.waypointMarker.visible && this.waypointTarget) {
      this.waypointMarker.position.y = this.waypointTarget.floor * MALL_FLOOR_HEIGHT + Math.sin(this.elapsed * 3.0) * 0.22;
      this.waypointMarker.rotation.y += dt * 1.4;
      if (this.floor === this.waypointTarget.floor && Math.hypot(this.px - this.waypointTarget.x, this.pz - this.waypointTarget.z) < 4.5) {
        this.clearWaypoint();
      }
    }

    this.stepBowling(dt);
    this.syncCamera();
    this.renderer.render(this.scene, this.camera);

    // Throttled ~10 Hz local movement broadcast for real multiplayer sync
    this.moveSendTimer += dt;
    if (this.callbacks.onLocalMove && this.moveSendTimer >= 0.1) {
      const activity: AreaSurRemotePlayer['activity'] = this.bowlingState.active
        ? 'bowling'
        : this.ridingElevator
          ? 'elevator'
          : this.ridingEscalator
            ? 'escalator'
            : this.inputLocked
              ? 'shop'
              : this.lastLocalMoving
                ? 'walk'
                : 'idle';
      const moving = this.lastLocalMoving && !this.inputLocked && !this.bowlingState.active && !this.ridingElevator && !this.ridingEscalator;
      const rx = Math.round(this.px * 100) / 100;
      const ry = Math.round(this.playerY * 100) / 100;
      const rz = Math.round(this.pz * 100) / 100;
      const ryaw = Math.round(this.yaw * 100) / 100;
      const sendKey = `${this.floor}|${rx}|${ry}|${rz}|${ryaw}|${moving ? 1 : 0}|${activity}`;
      if (sendKey !== this.lastSentKey) {
        this.lastSentKey = sendKey;
        this.moveSendTimer = 0;
        this.callbacks.onLocalMove({ floor: this.floor, x: rx, y: ry, z: rz, yaw: ryaw, moving, activity });
      }
    }

    // Throttled HUD updates (avoid React re-render storm)
    this.hudTimer += dt;
    if (this.hudTimer >= 0.12) {
      this.hudTimer = 0;
      let best: { target: AreaSurInteractionTarget; d: number } | null = null;
      if (!this.bowlingState.active && !this.ridingElevator && !this.ridingEscalator) {
        this._lookVec.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        for (const it of this.interactables) {
          if (it.floor !== this.floor) continue;
          const d = Math.hypot(it.pos.x - this.px, it.pos.z - this.pz);
          if (d <= it.radius && (!best || d < best.d)) best = { target: it.target, d };
        }
      }
      this.currentPrompt = best?.target ?? null;
      this.callbacks.onHudUpdate({
        floor: this.floor,
        zoneLabel: this.computeZoneLabel(),
        x: this.px,
        z: this.pz,
        yaw: this.yaw,
        prompt: this.currentPrompt,
        schedule: getAreaSurSchedule(new Date(), this.overrideHour),
        ridingElevator: this.ridingElevator !== null,
      });
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    for (const uid of [...this.remotePlayers.keys()]) {
      this.removeRemotePlayer(uid);
    }
    disposeObject3D(this.scene);
    this.textures.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
