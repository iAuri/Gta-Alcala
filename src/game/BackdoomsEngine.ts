import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BACKDOOMS_CELL_SIZE,
  BACKDOOMS_WALL_HEIGHT,
  backdoomsCellToWorld,
  findBackdoomsPath,
  findNearestWalkableCell,
  getBackdoomsCell,
  hasBackdoomsLineOfSight,
  resolveBackdoomsCollision,
  type BackdoomsChestDef,
  type BackdoomsDoorDef,
  type BackdoomsLockerDef,
  type BackdoomsMap,
} from '../shared/backdooms.ts';
import { BackdoomsAudioEngine } from './backdoomsAudio.ts';
import { createMrDoomModel, type DoomAnimState, type DoomRig } from './backdoomsDoomModel.ts';
import { createBackdoomsTextures, type BackdoomsPbrSet } from './backdoomsTextures.ts';
import { createWireEntityModel, type WireAnimState, type WireEntityRig } from './backdoomsWireModel.ts';
import { computeTargetPixelRatio, shouldRenderPacedFrame } from '../lib/graphics.ts';

export type BackdoomsMonsterId = 'doom' | 'wire';

export type BackdoomsPrompt =
  | null
  | { kind: 'chest'; id: string; label: string }
  | { kind: 'exit'; doorId: string; locked: boolean; label: string }
  | { kind: 'locker'; lockerId: string; hiding: boolean; label: string };

export type BackdoomsCallbacks = {
  onPromptChange: (prompt: BackdoomsPrompt) => void;
  onInteractChest: (chestId: string) => Promise<{
    rewardGzc: number;
    isKeyChest: boolean;
    alreadyOpened: boolean;
  } | null>;
  onAttemptEscape: (doorId?: string) => Promise<boolean>;
  onPlayerKilled: (killerId?: BackdoomsMonsterId) => void;
  onDoomDangerChange: (danger01: number, chasing: boolean) => void;
  onDualDangerChange?: (doom01: number, wire01: number, chasing: boolean) => void;
  onHidingChange?: (hiding: boolean, dangerNear: boolean) => void;
  onStaminaChange: (stamina01: number) => void;
  onPointerLockChange: (locked: boolean) => void;
  onNotify: (text: string) => void;
};

type LightFixture = {
  x: number;
  z: number;
  y: number;
  fault: 'steady' | 'flicker' | 'broken' | 'off';
  phase: number;
  curIntensity: number;
  tubeMatIndex: number;
};

type ChestObject = {
  def: BackdoomsChestDef;
  group: THREE.Group;
  lidPivot: THREE.Group;
  innerGlow: THREE.Mesh;
  keyGroup: THREE.Group | null;
  opened: boolean;
  openProgress: number;
  sparkleTimer: number;
};

type ExitDoorObject = {
  def: BackdoomsDoorDef;
  leftPivot: THREE.Group;
  rightPivot: THREE.Group;
  lockLight: THREE.Mesh;
  openProgress: number;
  opening: boolean;
};

type LockerObject = {
  def: BackdoomsLockerDef;
  doorPivot: THREE.Group;
  doorAngle: number;
  targetAngle: number;
  insideX: number;
  insideZ: number;
  outsideX: number;
  outsideZ: number;
  outYaw: number;
};

type MonsterAiState =
  | 'patrol'
  | 'idle_look'
  | 'investigate'
  | 'search'
  | 'detect'
  | 'chase'
  | 'attack'
  | 'locker_check'
  | 'kill';

type MonsterAgent = {
  id: BackdoomsMonsterId;
  rig: DoomRig | WireEntityRig;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  patrolSpeed: number;
  investigateSpeed: number;
  chaseSpeed: number;
  visionRange: number;
  visionDot: number;
  state: MonsterAiState;
  stateTimer: number;
  path: Array<{ x: number; z: number }>;
  pathAccum: number;
  lastKnownX: number;
  lastKnownZ: number;
  patrolPoints: Array<{ gx: number; gz: number; worldX: number; worldZ: number }>;
  patrolIdx: number;
  stuckCheckX: number;
  stuckCheckZ: number;
  stuckTimer: number;
  stuckStrikes: number;
  patrolStallTimer: number;
  searchStepTimer: number;
  lastSectorIdx: number;
  visitedSectors: Set<number>;
  recentPatrolIdxs: number[];
  killTimer: number;
  vocalCooldown: number;
  vocalPulse: number;
  targetLockerId: string | null;
  sawPlayerHide: boolean;
  lockerBangTimer: number;
  lockerBangsDone: number;
  lockerIgnoreCooldown: number;
  moving: boolean;
  chasing: boolean;
};

type DirectorPhase = 'calm' | 'build' | 'scare' | 'chase' | 'release';

const PLAYER_EYE_H = 1.72;
const PLAYER_RADIUS = 0.62;
const WALK_SPEED = 4.9;
const SPRINT_SPEED = 8.15;
const INTERACT_RANGE = 3.65;

const DOOM_PATROL_SPEED = 3.15;
const DOOM_INVESTIGATE_SPEED = 4.4;
const DOOM_CHASE_SPEED = 6.7;

const WIRE_PATROL_SPEED = 3.55;
const WIRE_INVESTIGATE_SPEED = 4.85;
const WIRE_CHASE_SPEED = 7.25;

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpMat4 = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpPos = new THREE.Vector3();
const _tmpScl = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();

export class BackdoomsEngine {
  private mountEl: HTMLElement;
  private map: BackdoomsMap;
  private callbacks: BackdoomsCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private tex: BackdoomsPbrSet;
  private envMap: THREE.Texture;
  private audio = new BackdoomsAudioEngine();
  private doomRig: DoomRig;
  private wireRig: WireEntityRig;
  private monsters: MonsterAgent[] = [];
  private isSoftwareGl: boolean;
  private isMobile: boolean;

  private rafId: number | null = null;
  private swTimerId: number | null = null;
  private destroyed = false;
  private paused = false;
  private escaped = false;
  private dead = false;
  private lastTime = performance.now();
  private lastPacedRenderAt = 0;
  private elapsed = 0;

  // Player state
  private px: number;
  private pz: number;
  private yaw: number;
  private pitch = 0;
  private baseFov = 72;
  private stamina = 1.0;
  private exhausted = false;
  private hasKey = false;
  private bobPhase = 0;
  private shakeAmp = 0;
  private keys = new Set<string>();
  private joyDx = 0;
  private joyDy = 0;
  private mobileSprint = false;
  private pointerLocked = false;
  private draggingLook = false;
  private lastLookX = 0;
  private lastLookY = 0;
  private activeLookPointerId: number | null = null;

  // Locker hiding state
  private hidingLockerId: string | null = null;
  private hidingTime = 0;
  private hidingDangerNear = false;
  private preHideYaw = 0;
  private lastHidingSent = false;
  private lastHidingDangerSent = false;

  // Scene objects
  private lightFixtures: LightFixture[] = [];
  private pooledLights: THREE.PointLight[] = [];
  private tubeMeshes: THREE.Mesh[] = [];
  private chests = new Map<string, ChestObject>();
  private exitDoors: ExitDoorObject[] = [];
  private lockers = new Map<string, LockerObject>();
  private chestBusy = false;
  private playerTorch: THREE.SpotLight;
  private dustPoints!: THREE.Points;
  private dustBase!: Float32Array;
  private currentPrompt: BackdoomsPrompt = null;
  private lastPromptSig = '';
  private lastDoomDangerSent = -1;
  private lastWireDangerSent = -1;
  private lastChasingSent = false;
  private lastStaminaSent = -1;
  private stepNoiseCooldown = 0;
  private lastFlickerSparkAt = 0;
  private flickerSurgeTimer = 0;

  // Central Terror Director
  private directorPhase: DirectorPhase = 'calm';
  private directorTimer = 11.0;
  private tension01 = 0.12;
  private nextScareAt = 16.0;
  private convergenceCooldown = 48.0;

  private openedChestIds: Set<string>;
  private resizeObserver: ResizeObserver | null = null;
  private initResizeRaf: number | null = null;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(
    mountEl: HTMLElement,
    map: BackdoomsMap,
    initialOpenedChestIds: string[],
    initialHasKey: boolean,
    callbacks: BackdoomsCallbacks,
  ) {
    this.mountEl = mountEl;
    this.map = map;
    this.callbacks = callbacks;
    this.openedChestIds = new Set(initialOpenedChestIds);
    this.hasKey = initialHasKey;

    this.px = map.spawnWorld.x;
    this.pz = map.spawnWorld.z;
    this.yaw = map.spawnWorld.yaw;

    this.isMobile = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent);
    this.isSoftwareGl = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(computeTargetPixelRatio(this.isSoftwareGl));
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const rect = mountEl.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width || window.innerWidth));
    const h = Math.max(300, Math.round(rect.height || window.innerHeight));
    const dom = this.renderer.domElement;
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.display = 'block';
    dom.style.touchAction = 'none';
    this.renderer.setSize(w, h, false);
    mountEl.innerHTML = '';
    mountEl.appendChild(dom);

    this.scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x28220d);
    this.scene.background = fogColor;
    this.scene.fog = new THREE.FogExp2(0x28220d, 0.043);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.44;
    pmrem.dispose();

    this.baseFov = w < h ? 82 : 72;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, w / h, 0.08, 78);
    this.camera.rotation.order = 'YXZ';

    const hemi = new THREE.HemisphereLight(0xbba85c, 0x241d0f, 0.36);
    this.scene.add(hemi);

    this.playerTorch = new THREE.SpotLight(0xfff1c4, 16, 23, Math.PI / 4.2, 0.65, 1.45);
    this.playerTorch.castShadow = false;
    this.scene.add(this.playerTorch, this.playerTorch.target);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.tex = createBackdoomsTextures(maxAniso, this.isMobile);

    const poolSize = this.isMobile ? 4 : 6;
    for (let i = 0; i < poolSize; i++) {
      const pl = new THREE.PointLight(0xffe999, 0, 20, 1.72);
      pl.castShadow = false;
      this.scene.add(pl);
      this.pooledLights.push(pl);
    }

    this.buildWorldGeometry();
    this.buildExitDoors();
    this.buildLockers();
    this.buildChests();
    this.buildDustParticles();

    // Monster 1: Upgraded Mr. Doom (preserved with rebuilt sculpted face!)
    this.doomRig = createMrDoomModel(this.tex);
    this.doomRig.root.position.set(map.doomSpawn.worldX, 0, map.doomSpawn.worldZ);
    this.scene.add(this.doomRig.root);

    // Monster 2: El Alambre (independent towering black-wire entity!)
    this.wireRig = createWireEntityModel();
    this.wireRig.root.position.set(map.wireSpawn.worldX, 0, map.wireSpawn.worldZ);
    this.scene.add(this.wireRig.root);

    this.monsters = [
      {
        id: 'doom',
        rig: this.doomRig,
        x: map.doomSpawn.worldX,
        z: map.doomSpawn.worldZ,
        yaw: 0,
        radius: 0.72,
        patrolSpeed: DOOM_PATROL_SPEED,
        investigateSpeed: DOOM_INVESTIGATE_SPEED,
        chaseSpeed: DOOM_CHASE_SPEED,
        visionRange: 25,
        visionDot: 0.28,
        state: 'patrol',
        stateTimer: 0,
        path: [],
        pathAccum: 0,
        lastKnownX: map.doomSpawn.worldX,
        lastKnownZ: map.doomSpawn.worldZ,
        patrolPoints: map.patrolPoints,
        patrolIdx: 0,
        stuckCheckX: map.doomSpawn.worldX,
        stuckCheckZ: map.doomSpawn.worldZ,
        stuckTimer: 0,
        stuckStrikes: 0,
        patrolStallTimer: 22,
        searchStepTimer: 0,
        lastSectorIdx: -1,
        visitedSectors: new Set<number>(),
        recentPatrolIdxs: [],
        killTimer: 0,
        vocalCooldown: 5 + Math.random() * 5,
        vocalPulse: 0,
        targetLockerId: null,
        sawPlayerHide: false,
        lockerBangTimer: 0,
        lockerBangsDone: 0,
        lockerIgnoreCooldown: 0,
        moving: false,
        chasing: false,
      },
      {
        id: 'wire',
        rig: this.wireRig,
        x: map.wireSpawn.worldX,
        z: map.wireSpawn.worldZ,
        yaw: 0,
        radius: 0.62,
        patrolSpeed: WIRE_PATROL_SPEED,
        investigateSpeed: WIRE_INVESTIGATE_SPEED,
        chaseSpeed: WIRE_CHASE_SPEED,
        visionRange: 29,
        visionDot: 0.22,
        state: 'patrol',
        stateTimer: 0,
        path: [],
        pathAccum: 0,
        lastKnownX: map.wireSpawn.worldX,
        lastKnownZ: map.wireSpawn.worldZ,
        patrolPoints: map.wirePatrolPoints,
        patrolIdx: 0,
        stuckCheckX: map.wireSpawn.worldX,
        stuckCheckZ: map.wireSpawn.worldZ,
        stuckTimer: 0,
        stuckStrikes: 0,
        patrolStallTimer: 20,
        searchStepTimer: 0,
        lastSectorIdx: -1,
        visitedSectors: new Set<number>(),
        recentPatrolIdxs: [],
        killTimer: 0,
        vocalCooldown: 7 + Math.random() * 6,
        vocalPulse: 0,
        targetLockerId: null,
        sawPlayerHide: false,
        lockerBangTimer: 0,
        lockerBangsDone: 0,
        lockerIgnoreCooldown: 0,
        moving: false,
        chasing: false,
      },
    ];

    for (const m of this.monsters) {
      this.pickNextPatrolTarget(m);
    }
    this.syncCamera(0.016);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  public startAudio() {
    this.audio.start();
  }

  public setMuted(muted: boolean) {
    this.audio.setMuted(muted);
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.joyDx = 0;
      this.joyDy = 0;
    } else {
      this.lastTime = performance.now();
    }
  }

  public setJoystick(dx: number, dy: number) {
    this.joyDx = Math.max(-1, Math.min(1, dx));
    this.joyDy = Math.max(-1, Math.min(1, dy));
  }

  public setMobileSprint(active: boolean) {
    this.mobileSprint = active;
  }

  public addTouchLook(deltaX: number, deltaY: number) {
    if (this.dead || this.escaped || this.paused) return;
    if (this.hidingLockerId) {
      const l = this.lockers.get(this.hidingLockerId);
      if (l) {
        const nextYaw = this.yaw - deltaX * 0.004;
        const diff = Math.atan2(Math.sin(nextYaw - l.outYaw), Math.cos(nextYaw - l.outYaw));
        this.yaw = l.outYaw + Math.max(-0.58, Math.min(0.58, diff));
        this.pitch = Math.max(-0.34, Math.min(0.34, this.pitch - deltaY * 0.0032));
      }
      return;
    }
    this.yaw -= deltaX * 0.0052;
    this.pitch = Math.max(-1.05, Math.min(1.05, this.pitch - deltaY * 0.0044));
  }

  public exitLocker() {
    if (!this.hidingLockerId || this.dead || this.escaped) return;
    const locker = this.lockers.get(this.hidingLockerId);
    if (locker) {
      locker.doorPivot.visible = true;
      this.px = locker.outsideX;
      this.pz = locker.outsideZ;
      this.yaw = locker.outYaw;
      this.pitch = 0;
      locker.targetAngle = 0;
      this.audio.playLockerToggle(true);
    }
    this.hidingLockerId = null;
    this.hidingTime = 0;
    this.hidingDangerNear = false;
    this.audio.setHiding(false);
    this.callbacks.onHidingChange?.(false, false);
    this.lastHidingSent = false;
    this.lastHidingDangerSent = false;
  }

  private enterLocker(lockerId: string) {
    const locker = this.lockers.get(lockerId);
    if (!locker || this.hidingLockerId) return;
    this.hidingLockerId = lockerId;
    this.hidingTime = 0;
    this.preHideYaw = locker.outYaw;
    this.yaw = this.preHideYaw;
    this.pitch = 0;
    this.keys.clear();
    this.joyDx = 0;
    this.joyDy = 0;
    this.mobileSprint = false;
    // Hide the solid 3D front panel while inside so the camera sees cleanly out through the real corridor!
    locker.doorPivot.visible = false;
    locker.targetAngle = 0;
    this.audio.playLockerToggle(false);
    this.audio.setHiding(true);

    // Monsters nearby may rush up to bang/scratch outside for suspense, but lockers protect you while inside!
    for (const m of this.monsters) {
      if (m.lockerIgnoreCooldown > 0) continue;
      const d = Math.hypot(this.px - m.x, this.pz - m.z);
      const canSee =
        d < m.visionRange &&
        hasBackdoomsLineOfSight(this.map, m.x, m.z, this.px, this.pz);
      if (canSee || (m.state === 'chase' && d < 14)) {
        m.sawPlayerHide = true;
        m.targetLockerId = lockerId;
        m.state = 'investigate';
        m.stateTimer = 8.5;
        m.lastKnownX = locker.outsideX;
        m.lastKnownZ = locker.outsideZ;
        m.path = findBackdoomsPath(this.map, m.x, m.z, locker.outsideX, locker.outsideZ);
      } else if (m.state === 'investigate' && d < 12) {
        m.targetLockerId = lockerId;
      }
    }

    this.callbacks.onHidingChange?.(true, false);
    this.lastHidingSent = true;
  }

  public triggerInteract() {
    if (this.dead || this.escaped || this.paused || this.chestBusy) return;
    if (this.hidingLockerId) {
      this.exitLocker();
      return;
    }
    const prompt = this.currentPrompt;
    if (!prompt) return;

    if (prompt.kind === 'locker') {
      this.enterLocker(prompt.lockerId);
      return;
    }

    if (prompt.kind === 'exit') {
      if (!this.hasKey) {
        this.audio.playDoorLocked();
        this.shakeAmp = Math.max(this.shakeAmp, 0.055);
        this.callbacks.onNotify('La salida está sellada. Encuentra el cofre con la llave.');
        return;
      }
      this.chestBusy = true;
      void this.callbacks
        .onAttemptEscape(prompt.doorId)
        .then((ok) => {
          if (ok) {
            this.escaped = true;
            const doorObj = this.exitDoors.find((d) => d.def.id === prompt.doorId);
            if (doorObj) doorObj.opening = true;
            this.audio.playEscape();
            this.exitPointerLockSafe();
          }
        })
        .catch(() => {})
        .finally(() => {
          this.chestBusy = false;
        });
      return;
    }

    if (prompt.kind === 'chest') {
      const ch = this.chests.get(prompt.id);
      if (!ch || ch.opened) return;
      this.chestBusy = true;
      this.emitNoise(ch.def.worldX, ch.def.worldZ, 26);
      void this.callbacks
        .onInteractChest(ch.def.id)
        .then((res) => {
          if (!res) return;
          ch.opened = true;
          this.openedChestIds.add(ch.def.id);
          if (res.isKeyChest) {
            this.hasKey = true;
            this.audio.playChestOpen(true);
          } else {
            this.audio.playChestOpen(false);
          }
        })
        .catch(() => {})
        .finally(() => {
          this.chestBusy = false;
        });
    }
  }

  public markChestOpenedLocally(chestId: string, isKey: boolean) {
    this.openedChestIds.add(chestId);
    const ch = this.chests.get(chestId);
    if (ch) ch.opened = true;
    if (isKey) this.hasKey = true;
  }

  public respawnSameDay(openedIds: string[], hasKey: boolean) {
    this.dead = false;
    this.escaped = false;
    this.paused = false;
    this.hidingLockerId = null;
    this.hidingTime = 0;
    this.hidingDangerNear = false;
    this.audio.setHiding(false);
    this.callbacks.onHidingChange?.(false, false);
    this.lastHidingSent = false;
    this.lastHidingDangerSent = false;

    this.chestBusy = false;
    this.openedChestIds = new Set(openedIds);
    this.hasKey = hasKey;
    for (const ch of this.chests.values()) {
      const isOp = this.openedChestIds.has(ch.def.id);
      ch.opened = isOp;
      ch.openProgress = isOp ? 1 : 0;
      ch.lidPivot.rotation.x = isOp ? -1.8 : 0;
      ch.innerGlow.visible = true;
      if (ch.keyGroup) ch.keyGroup.visible = false;
    }

    for (const d of this.exitDoors) {
      d.opening = false;
      d.openProgress = 0;
      d.leftPivot.rotation.y = 0;
      d.rightPivot.rotation.y = 0;
    }
    for (const l of this.lockers.values()) {
      l.doorAngle = 0;
      l.targetAngle = 0;
      l.doorPivot.rotation.y = 0;
      l.doorPivot.visible = true;
    }

    this.px = this.map.spawnWorld.x;
    this.pz = this.map.spawnWorld.z;
    this.yaw = this.map.spawnWorld.yaw;
    this.pitch = 0;
    this.stamina = 1.0;
    this.exhausted = false;
    this.keys.clear();
    this.joyDx = 0;
    this.joyDy = 0;
    this.mobileSprint = false;
    this.shakeAmp = 0;
    this.tension01 = 0.12;
    this.directorPhase = 'calm';
    this.directorTimer = 11;
    this.nextScareAt = this.elapsed + 15;

    for (const m of this.monsters) {
      const spawn = m.id === 'doom' ? this.map.doomSpawn : this.map.wireSpawn;
      m.x = spawn.worldX;
      m.z = spawn.worldZ;
      m.state = 'patrol';
      m.stateTimer = 0;
      m.killTimer = 0;
      m.path = [];
      m.stuckCheckX = spawn.worldX;
      m.stuckCheckZ = spawn.worldZ;
      m.stuckTimer = 0;
      m.stuckStrikes = 0;
      m.patrolStallTimer = 22;
      m.searchStepTimer = 0;
      m.lastSectorIdx = -1;
      m.visitedSectors.clear();
      m.recentPatrolIdxs = [];
      m.targetLockerId = null;
      m.sawPlayerHide = false;
      m.lockerBangTimer = 0;
      m.lockerBangsDone = 0;
      m.lockerIgnoreCooldown = 0;
      m.vocalPulse = 0;
      m.vocalCooldown = 6 + Math.random() * 6;
      m.rig.root.position.set(m.x, 0, m.z);
      m.rig.setAlertGlow(0);
      m.rig.setVocalPulse(0);
      this.pickNextPatrolTarget(m);
    }

    this.lastTime = performance.now();
    this.syncCamera(0.016);
  }

  private buildWorldGeometry() {
    const cs = BACKDOOMS_CELL_SIZE;
    const wh = BACKDOOMS_WALL_HEIGHT;
    const size = this.map.size;

    const wallMat = new THREE.MeshStandardMaterial({
      map: this.tex.wallMap,
      normalMap: this.tex.wallNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: this.tex.wallRough,
      roughness: 1.0,
      metalness: 0.02,
    });
    const wallDmgMat = new THREE.MeshStandardMaterial({
      map: this.tex.wallDamagedMap,
      normalMap: this.tex.wallNormal,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: this.tex.wallDamagedRough,
      roughness: 1.0,
      metalness: 0.03,
    });
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x3b2e19,
      roughness: 0.72,
      metalness: 0.08,
    });
    const carpetMat = new THREE.MeshStandardMaterial({
      map: this.tex.carpetMap,
      normalMap: this.tex.carpetNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: this.tex.carpetRough,
      roughness: 1.0,
      metalness: 0.02,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      map: this.tex.ceilingMap,
      normalMap: this.tex.ceilingNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const ceilingStainedMat = new THREE.MeshStandardMaterial({
      map: this.tex.ceilingStainedMap,
      normalMap: this.tex.ceilingNormal,
      roughness: 0.95,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const bulkheadMat = new THREE.MeshStandardMaterial({
      map: this.tex.wallMap,
      color: 0xd0c178,
      roughness: 0.9,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const gridTrimMat = new THREE.MeshStandardMaterial({
      color: 0x454132,
      roughness: 0.56,
      metalness: 0.62,
    });
    const pipeMat = new THREE.MeshStandardMaterial({
      map: this.tex.metalPipeMap,
      normalMap: this.tex.metalPipeNormal,
      roughnessMap: this.tex.metalPipeRough,
      roughness: 1.0,
      metalness: 0.78,
    });
    const puddleMat = new THREE.MeshStandardMaterial({
      map: this.tex.puddleMap,
      color: 0x6b6740,
      roughness: 0.08,
      metalness: 0.45,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x5c5b50,
      roughness: 0.52,
      metalness: 0.65,
    });
    this.disposables.push(
      wallMat,
      wallDmgMat,
      baseMat,
      carpetMat,
      ceilingMat,
      ceilingStainedMat,
      bulkheadMat,
      gridTrimMat,
      pipeMat,
      puddleMat,
      housingMat,
    );

    // Massive seamless floor plane
    const worldSpan = size * cs + cs;
    this.tex.carpetMap.repeat.set(worldSpan / 5.5, worldSpan / 5.5);
    this.tex.carpetNormal.repeat.set(worldSpan / 5.5, worldSpan / 5.5);
    this.tex.carpetRough.repeat.set(worldSpan / 5.5, worldSpan / 5.5);
    const floorGeo = new THREE.PlaneGeometry(worldSpan, worldSpan);
    const floor = new THREE.Mesh(floorGeo, carpetMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.disposables.push(floorGeo);

    const cleanWalls: Array<{ x: number; z: number; h: number }> = [];
    const dmgWalls: Array<{ x: number; z: number; h: number }> = [];
    const cleanCeils: Array<{ x: number; z: number; y: number }> = [];
    const stainedCeils: Array<{ x: number; z: number; y: number }> = [];
    const bulkheads: Array<{ x: number; y: number; z: number; h: number; rotY: number }> = [];
    const trimBars: Array<{ x: number; y: number; z: number; rotY: number }> = [];
    const puddles: Array<{ x: number; z: number; s: number; rot: number }> = [];
    const pipes: Array<{ x: number; z: number; y: number; rotY: number }> = [];
    const debris: Array<{ x: number; z: number; rot: number; s: number }> = [];
    const housings: Array<{ x: number; z: number; y: number }> = [];

    const hasAdjacentDamaged = (gx: number, gz: number) => {
      for (const [ox, oz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nb = getBackdoomsCell(this.map, gx + ox, gz + oz);
        if (nb && !nb.isWall && nb.hasWallDamage) return true;
      }
      return false;
    };

    for (const c of this.map.cells) {
      const w = backdoomsCellToWorld(c.gx, c.gz, size);
      if (c.isWall) {
        // Extend wall height cleanly above tallest chamber ceiling (1.26) -> zero sky leaks
        const wallH = wh * 1.48;
        if (hasAdjacentDamaged(c.gx, c.gz)) {
          dmgWalls.push({ x: w.x, z: w.z, h: wallH });
        } else {
          cleanWalls.push({ x: w.x, z: w.z, h: wallH });
        }
        continue;
      }

      const ceilY = wh * c.ceilingHeightScale;
      if (c.module === 'deteriorated' || c.hasWallDamage) {
        stainedCeils.push({ x: w.x, z: w.z, y: ceilY });
      } else {
        cleanCeils.push({ x: w.x, z: w.z, y: ceilY });
      }

      // Subtle dark-aluminum T-bar borders along ceiling grid edges
      trimBars.push(
        { x: w.x, y: ceilY - 0.025, z: w.z - cs * 0.5, rotY: 0 },
        { x: w.x - cs * 0.5, y: ceilY - 0.025, z: w.z, rotY: Math.PI / 2 },
      );

      // Seal height transitions between raised chambers & adjacent lower corridors with vertical bulkhead fascias!
      if (c.ceilingHeightScale > 1.01) {
        const edgeDirs: ReadonlyArray<{ ox: number; oz: number; rotY: number }> = [
          { ox: 0, oz: -1, rotY: 0 },
          { ox: 0, oz: 1, rotY: Math.PI },
          { ox: -1, oz: 0, rotY: Math.PI / 2 },
          { ox: 1, oz: 0, rotY: -Math.PI / 2 },
        ];
        for (const ed of edgeDirs) {
          const nb = getBackdoomsCell(this.map, c.gx + ed.ox, c.gz + ed.oz);
          if (nb && !nb.isWall && nb.ceilingHeightScale < c.ceilingHeightScale - 0.02) {
            const lowY = wh * nb.ceilingHeightScale;
            const dropH = ceilY - lowY + 0.08;
            bulkheads.push({
              x: w.x + ed.ox * (cs * 0.5),
              y: lowY + dropH * 0.5 - 0.02,
              z: w.z + ed.oz * (cs * 0.5),
              h: dropH,
              rotY: ed.rotY,
            });
          }
        }
      }

      if (c.hasPuddle) {
        puddles.push({
          x: w.x + ((c.gx * 17) % 10 - 5) * 0.14,
          z: w.z + ((c.gz * 23) % 10 - 5) * 0.14,
          s: 0.72 + ((c.gx + c.gz) % 4) * 0.2,
          rot: (c.gx * 1.3 + c.gz * 0.9) % Math.PI,
        });
      }
      if (c.hasPipe) {
        pipes.push({
          x: w.x,
          z: w.z,
          y: ceilY - 0.34,
          rotY: (c.gx + c.gz) % 2 === 0 ? 0 : Math.PI / 2,
        });
      }
      if (c.hasDebris && c.module === 'deteriorated') {
        debris.push({
          x: w.x + ((c.gx * 13) % 7 - 3) * 0.45,
          z: w.z + ((c.gz * 19) % 7 - 3) * 0.45,
          rot: c.gx * 0.7 + c.gz * 1.1,
          s: 0.8 + ((c.gx * c.gz) % 3) * 0.25,
        });
      }
      if (c.hasLight) {
        housings.push({ x: w.x, z: w.z, y: ceilY - 0.08 });
        this.lightFixtures.push({
          x: w.x,
          z: w.z,
          y: ceilY - 0.18,
          fault: c.lightFault,
          phase: ((c.gx * 37 + c.gz * 19) % 100) * 0.12,
          curIntensity: c.lightFault === 'off' ? 0 : 1,
          tubeMatIndex: this.lightFixtures.length,
        });
      }
    }

    // Walls + baseboards
    const wallGeo = new THREE.BoxGeometry(cs, 1, cs);
    const baseGeo = new THREE.BoxGeometry(cs + 0.08, 0.24, cs + 0.08);
    this.disposables.push(wallGeo, baseGeo);

    const makeWalls = (list: typeof cleanWalls, mat: THREE.Material) => {
      if (list.length === 0) return;
      const inst = new THREE.InstancedMesh(wallGeo, mat, list.length);
      const bInst = new THREE.InstancedMesh(baseGeo, baseMat, list.length);
      list.forEach((item, i) => {
        _tmpMat4.compose(
          _tmpPos.set(item.x, item.h * 0.5, item.z),
          _tmpQuat.identity(),
          _tmpScl.set(1, item.h, 1),
        );
        inst.setMatrixAt(i, _tmpMat4);
        _tmpMat4.compose(
          _tmpPos.set(item.x, 0.12, item.z),
          _tmpQuat.identity(),
          _tmpScl.set(1, 1, 1),
        );
        bInst.setMatrixAt(i, _tmpMat4);
      });
      inst.instanceMatrix.needsUpdate = true;
      bInst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      bInst.computeBoundingSphere();
      inst.receiveShadow = true;
      this.scene.add(inst, bInst);
    };
    makeWalls(cleanWalls, wallMat);
    makeWalls(dmgWalls, wallDmgMat);

    // Structural Pillars
    if (this.map.pillarCells.length > 0) {
      const pGeo = new THREE.BoxGeometry(1.15, wh * 1.48, 1.15);
      const pBaseGeo = new THREE.BoxGeometry(1.32, 0.34, 1.32);
      const pInst = new THREE.InstancedMesh(pGeo, wallMat, this.map.pillarCells.length);
      const pbInst = new THREE.InstancedMesh(pBaseGeo, baseMat, this.map.pillarCells.length);
      this.map.pillarCells.forEach((pc, i) => {
        _tmpMat4.compose(
          _tmpPos.set(pc.worldX, wh * 0.74, pc.worldZ),
          _tmpQuat.identity(),
          _tmpScl.set(1, 1, 1),
        );
        pInst.setMatrixAt(i, _tmpMat4);
        _tmpMat4.compose(
          _tmpPos.set(pc.worldX, 0.17, pc.worldZ),
          _tmpQuat.identity(),
          _tmpScl.set(1, 1, 1),
        );
        pbInst.setMatrixAt(i, _tmpMat4);
      });
      pInst.instanceMatrix.needsUpdate = true;
      pbInst.instanceMatrix.needsUpdate = true;
      pInst.computeBoundingSphere();
      pbInst.computeBoundingSphere();
      this.scene.add(pInst, pbInst);
      this.disposables.push(pGeo, pBaseGeo);
    }

    // Watertight ceiling tiles (slightly oversized by 0.06m to overlap edge seams!)
    const ceilGeo = new THREE.PlaneGeometry(cs + 0.06, cs + 0.06);
    this.disposables.push(ceilGeo);
    const makeCeils = (list: typeof cleanCeils, mat: THREE.Material) => {
      if (list.length === 0) return;
      const inst = new THREE.InstancedMesh(ceilGeo, mat, list.length);
      _tmpQuat.setFromEuler(_tmpEuler.set(Math.PI / 2, 0, 0));
      list.forEach((item, i) => {
        _tmpMat4.compose(_tmpPos.set(item.x, item.y, item.z), _tmpQuat, _tmpScl.set(1, 1, 1));
        inst.setMatrixAt(i, _tmpMat4);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.scene.add(inst);
    };
    makeCeils(cleanCeils, ceilingMat);
    makeCeils(stainedCeils, ceilingStainedMat);

    // Subtle dark aluminum T-bar ceiling grid borders
    if (trimBars.length > 0) {
      const barGeo = new THREE.BoxGeometry(cs + 0.06, 0.055, 0.09);
      const barInst = new THREE.InstancedMesh(barGeo, gridTrimMat, trimBars.length);
      trimBars.forEach((b, i) => {
        _tmpQuat.setFromEuler(_tmpEuler.set(0, b.rotY, 0));
        _tmpMat4.compose(_tmpPos.set(b.x, b.y, b.z), _tmpQuat, _tmpScl.set(1, 1, 1));
        barInst.setMatrixAt(i, _tmpMat4);
      });
      barInst.instanceMatrix.needsUpdate = true;
      barInst.computeBoundingSphere();
      this.scene.add(barInst);
      this.disposables.push(barGeo);
    }

    // Vertical bulkhead drop-wall fascias sealing raised chambers seamlessly
    if (bulkheads.length > 0) {
      const bhGeo = new THREE.BoxGeometry(cs + 0.12, 1, 0.14);
      const bhInst = new THREE.InstancedMesh(bhGeo, bulkheadMat, bulkheads.length);
      bulkheads.forEach((bh, i) => {
        _tmpQuat.setFromEuler(_tmpEuler.set(0, bh.rotY, 0));
        _tmpMat4.compose(_tmpPos.set(bh.x, bh.y, bh.z), _tmpQuat, _tmpScl.set(1, bh.h, 1));
        bhInst.setMatrixAt(i, _tmpMat4);
      });
      bhInst.instanceMatrix.needsUpdate = true;
      bhInst.computeBoundingSphere();
      this.scene.add(bhInst);
      this.disposables.push(bhGeo);
    }

    // Solid outer-roof safety cap over entire labyrinth so NO void gap can ever show
    const capGeo = new THREE.PlaneGeometry(worldSpan, worldSpan);
    const capMat = new THREE.MeshBasicMaterial({ color: 0x161209, side: THREE.DoubleSide });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.y = wh * 1.48;
    this.scene.add(cap);
    this.disposables.push(capGeo, capMat);

    // Puddles
    if (puddles.length > 0) {
      const pudGeo = new THREE.PlaneGeometry(3.2, 2.4);
      const pudInst = new THREE.InstancedMesh(pudGeo, puddleMat, puddles.length);
      puddles.forEach((p, i) => {
        _tmpQuat.setFromEuler(_tmpEuler.set(-Math.PI / 2, 0, p.rot));
        _tmpMat4.compose(_tmpPos.set(p.x, 0.025, p.z), _tmpQuat, _tmpScl.set(p.s, p.s, 1));
        pudInst.setMatrixAt(i, _tmpMat4);
      });
      pudInst.instanceMatrix.needsUpdate = true;
      pudInst.computeBoundingSphere();
      this.scene.add(pudInst);
      this.disposables.push(pudGeo);
    }

    // Overhead pipes
    if (pipes.length > 0) {
      const pipeGeo = new THREE.CylinderGeometry(0.15, 0.15, cs, 8);
      const pipeInst = new THREE.InstancedMesh(pipeGeo, pipeMat, pipes.length);
      pipes.forEach((p, i) => {
        _tmpQuat.setFromEuler(_tmpEuler.set(0, p.rotY, Math.PI / 2));
        _tmpMat4.compose(_tmpPos.set(p.x, p.y, p.z), _tmpQuat, _tmpScl.set(1, 1, 1));
        pipeInst.setMatrixAt(i, _tmpMat4);
      });
      pipeInst.instanceMatrix.needsUpdate = true;
      pipeInst.computeBoundingSphere();
      this.scene.add(pipeInst);
      this.disposables.push(pipeGeo);
    }

    // Fallen tile debris strictly in deteriorated pockets
    if (debris.length > 0) {
      const dGeo = new THREE.BoxGeometry(0.75, 0.06, 0.58);
      const dInst = new THREE.InstancedMesh(dGeo, ceilingStainedMat, debris.length);
      debris.forEach((d, i) => {
        _tmpQuat.setFromEuler(_tmpEuler.set(0.05, d.rot, -0.04));
        _tmpMat4.compose(_tmpPos.set(d.x, 0.035, d.z), _tmpQuat, _tmpScl.set(d.s, 1, d.s));
        dInst.setMatrixAt(i, _tmpMat4);
      });
      dInst.instanceMatrix.needsUpdate = true;
      dInst.computeBoundingSphere();
      this.scene.add(dInst);
      this.disposables.push(dGeo);
    }

    // Fluorescent fixture housings + tubes
    if (housings.length > 0) {
      const hGeo = new THREE.BoxGeometry(2.35, 0.14, 0.72);
      const hInst = new THREE.InstancedMesh(hGeo, housingMat, housings.length);
      housings.forEach((h, i) => {
        _tmpMat4.compose(_tmpPos.set(h.x, h.y, h.z), _tmpQuat.identity(), _tmpScl.set(1, 1, 1));
        hInst.setMatrixAt(i, _tmpMat4);
      });
      hInst.instanceMatrix.needsUpdate = true;
      hInst.computeBoundingSphere();
      this.scene.add(hInst);
      this.disposables.push(hGeo);

      const tubeGeo = new THREE.BoxGeometry(2.15, 0.06, 0.46);
      this.disposables.push(tubeGeo);
      for (const fx of this.lightFixtures) {
        const tm = new THREE.MeshStandardMaterial({
          color: fx.fault === 'off' ? 0x3b3a30 : 0xfff8d1,
          emissive: fx.fault === 'off' ? 0x000000 : 0xffee99,
          emissiveIntensity: fx.fault === 'off' ? 0 : fx.fault === 'broken' ? 0.55 : 2.1,
          roughness: 0.25,
        });
        this.disposables.push(tm);
        const mesh = new THREE.Mesh(tubeGeo, tm);
        mesh.position.set(fx.x, fx.y + 0.03, fx.z);
        this.scene.add(mesh);
        this.tubeMeshes.push(mesh);
      }
    }
  }

  private buildExitDoors() {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x222624,
      roughness: 0.48,
      metalness: 0.78,
    });
    const doorMat = new THREE.MeshStandardMaterial({
      map: this.tex.doorMap,
      normalMap: this.tex.doorNormal,
      roughness: 0.52,
      metalness: 0.68,
    });
    const exitSignMat = new THREE.MeshStandardMaterial({
      map: this.tex.exitSignMap,
      emissive: 0x10b981,
      emissiveMap: this.tex.exitSignMap,
      emissiveIntensity: 1.45,
      roughness: 0.3,
    });
    const jambGeo = new THREE.BoxGeometry(0.28, 3.3, 0.42);
    const lintelGeo = new THREE.BoxGeometry(3.0, 0.34, 0.46);
    const leafGeo = new THREE.BoxGeometry(1.18, 3.16, 0.14);
    const signGeo = new THREE.BoxGeometry(1.5, 0.46, 0.12);
    const lockGeo = new THREE.BoxGeometry(0.18, 0.18, 0.1);
    this.disposables.push(frameMat, doorMat, exitSignMat, jambGeo, lintelGeo, leafGeo, signGeo, lockGeo);

    for (const door of this.map.exitDoors) {
      const g = new THREE.Group();
      g.position.set(door.worldX, 0, door.worldZ);
      g.rotation.y = door.facingYaw;

      const lJamb = new THREE.Mesh(jambGeo, frameMat);
      lJamb.position.set(-1.34, 1.65, 0);
      const rJamb = new THREE.Mesh(jambGeo, frameMat);
      rJamb.position.set(1.34, 1.65, 0);
      const lintel = new THREE.Mesh(lintelGeo, frameMat);
      lintel.position.set(0, 3.32, 0);
      g.add(lJamb, rJamb, lintel);

      const leftPivot = new THREE.Group();
      leftPivot.position.set(-1.2, 0, 0.04);
      const lLeaf = new THREE.Mesh(leafGeo, doorMat);
      lLeaf.position.set(0.59, 1.58, 0);
      leftPivot.add(lLeaf);

      const rightPivot = new THREE.Group();
      rightPivot.position.set(1.2, 0, 0.04);
      const rLeaf = new THREE.Mesh(leafGeo, doorMat);
      rLeaf.position.set(-0.59, 1.58, 0);
      rightPivot.add(rLeaf);
      g.add(leftPivot, rightPivot);

      const sign = new THREE.Mesh(signGeo, exitSignMat);
      sign.position.set(0, 3.78, 0.18);
      g.add(sign);

      const lockMat = new THREE.MeshStandardMaterial({
        color: this.hasKey ? 0x10b981 : 0xef4444,
        emissive: this.hasKey ? 0x10b981 : 0xef4444,
        emissiveIntensity: 1.65,
        roughness: 0.3,
      });
      this.disposables.push(lockMat);
      const lockLight = new THREE.Mesh(lockGeo, lockMat);
      lockLight.position.set(0, 1.55, 0.16);
      g.add(lockLight);

      const exitLight = new THREE.PointLight(0x34d399, 5.2, 11, 2);
      exitLight.position.set(0, 3.4, 1.4);
      g.add(exitLight);

      this.scene.add(g);
      this.exitDoors.push({
        def: door,
        leftPivot,
        rightPivot,
        lockLight,
        openProgress: 0,
        opening: false,
      });
    }
  }

  private buildLockers() {
    const steelMat = new THREE.MeshStandardMaterial({
      map: this.tex.lockerSteelMap,
      normalMap: this.tex.lockerSteelNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.tex.lockerSteelRough,
      roughness: 1.0,
      metalness: 0.78,
    });
    const darkInteriorMat = new THREE.MeshStandardMaterial({
      color: 0x0c0e0f,
      roughness: 0.94,
      metalness: 0.25,
    });
    const handleMat = new THREE.MeshStandardMaterial({
      map: this.tex.chestIronMap,
      color: 0xb6bec4,
      roughness: 0.32,
      metalness: 0.94,
    });
    const louverMat = new THREE.MeshStandardMaterial({
      color: 0x15181a,
      roughness: 0.72,
      metalness: 0.55,
    });
    const backGeo = new THREE.BoxGeometry(1.16, 2.55, 0.08);
    const sideGeo = new THREE.BoxGeometry(0.08, 2.55, 0.88);
    const capGeo = new THREE.BoxGeometry(1.18, 0.1, 0.92);
    const doorGeo = new THREE.BoxGeometry(1.02, 2.38, 0.07);
    const handleGeo = new THREE.BoxGeometry(0.06, 0.28, 0.08);
    const louverGeo = new THREE.BoxGeometry(0.68, 0.055, 0.04);
    this.disposables.push(
      steelMat,
      darkInteriorMat,
      handleMat,
      louverMat,
      backGeo,
      sideGeo,
      capGeo,
      doorGeo,
      handleGeo,
      louverGeo,
    );

    for (const def of this.map.lockers) {
      const g = new THREE.Group();
      g.position.set(def.worldX, 0, def.worldZ);
      g.rotation.y = def.facingYaw;

      const back = new THREE.Mesh(backGeo, darkInteriorMat);
      back.position.set(0, 1.275, -0.4);
      const lSide = new THREE.Mesh(sideGeo, steelMat);
      lSide.position.set(-0.54, 1.275, 0);
      const rSide = new THREE.Mesh(sideGeo, steelMat);
      rSide.position.set(0.54, 1.275, 0);
      const top = new THREE.Mesh(capGeo, steelMat);
      top.position.set(0, 2.58, 0);
      const base = new THREE.Mesh(capGeo, steelMat);
      base.position.set(0, 0.05, 0);
      g.add(back, lSide, rSide, top, base);

      const doorPivot = new THREE.Group();
      doorPivot.position.set(-0.51, 0.1, 0.42);
      const door = new THREE.Mesh(doorGeo, steelMat);
      door.position.set(0.51, 1.19, 0);
      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.position.set(0.88, 1.18, 0.06);
      doorPivot.add(door, handle);

      // Horizontal vent louvers near eye level so locker visually reads as hideable
      for (let i = 0; i < 6; i++) {
        const sl = new THREE.Mesh(louverGeo, louverMat);
        sl.position.set(0.51, 1.62 + i * 0.1, 0.036);
        doorPivot.add(sl);
      }
      g.add(doorPivot);
      this.scene.add(g);

      const fx = Math.sin(def.facingYaw);
      const fz = Math.cos(def.facingYaw);
      this.lockers.set(def.id, {
        def,
        doorPivot,
        doorAngle: 0,
        targetAngle: 0,
        insideX: def.worldX + fx * 0.34,
        insideZ: def.worldZ + fz * 0.34,
        outsideX: def.worldX + fx * 1.48,
        outsideZ: def.worldZ + fz * 1.48,
        // Camera yaw 0 faces -Z; outward from locker (+fx,+fz) maps to yaw = atan2(-fx, -fz)
        outYaw: Math.atan2(-fx, -fz),
      });
    }
  }

  private buildChests() {
    // Full PBR materials: aged dark oak planks, forged iron, brushed antique gold, dark velvet liner, heaped gold coins
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.tex.chestWoodMap,
      normalMap: this.tex.chestWoodNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.tex.chestWoodRough,
      roughness: 1.0,
      metalness: 0.04,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      map: this.tex.chestIronMap,
      normalMap: this.tex.chestIronNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: this.tex.chestIronRough,
      roughness: 1.0,
      metalness: 0.88,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      map: this.tex.chestGoldMap,
      normalMap: this.tex.chestGoldNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.tex.chestGoldRough,
      roughness: 1.0,
      metalness: 0.94,
      emissive: 0x452d04,
      emissiveIntensity: 0.28,
    });
    const velvetMat = new THREE.MeshStandardMaterial({
      color: 0x26090a,
      roughness: 0.96,
      metalness: 0.02,
    });
    const coinsMat = new THREE.MeshStandardMaterial({
      map: this.tex.chestCoinsMap,
      normalMap: this.tex.chestCoinsNormal,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: this.tex.chestCoinsRough,
      roughness: 1.0,
      metalness: 0.95,
      emissive: 0x5c3e05,
      emissiveIntensity: 0.35,
    });
    const keyGlowMat = new THREE.MeshStandardMaterial({
      map: this.tex.chestGoldMap,
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.96,
    });
    this.disposables.push(woodMat, ironMat, goldMat, velvetMat, coinsMat, keyGlowMat);

    // Shared PBR geometry components (hollow wood chest + curved arched barrel lid + hardware + heaped coin mound)
    const floorGeo = new THREE.BoxGeometry(1.16, 0.09, 0.7);
    const frontBackGeo = new THREE.BoxGeometry(1.16, 0.56, 0.075);
    const sideWallGeo = new THREE.BoxGeometry(0.075, 0.56, 0.58);
    const linerFloorGeo = new THREE.PlaneGeometry(1.0, 0.54);
    const rimFrontBackGeo = new THREE.BoxGeometry(1.22, 0.07, 0.095);
    const rimSideGeo = new THREE.BoxGeometry(0.095, 0.07, 0.76);
    const strapVertGeo = new THREE.BoxGeometry(0.095, 0.61, 0.76);
    const cornerGeo = new THREE.BoxGeometry(0.09, 0.12, 0.09);
    const lockPlateGeo = new THREE.BoxGeometry(0.22, 0.24, 0.05);
    const haspGeo = new THREE.BoxGeometry(0.08, 0.15, 0.055);
    const keyHoleGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.06, 8);
    const handleRingGeo = new THREE.TorusGeometry(0.095, 0.02, 8, 16);
    const handleBracketGeo = new THREE.BoxGeometry(0.05, 0.07, 0.11);
    const hingeGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.14, 10);
    const lidArchGeo = new THREE.CylinderGeometry(0.365, 0.365, 1.18, 16, 1, false, 0, Math.PI);
    const lidBandGeo = new THREE.CylinderGeometry(0.382, 0.382, 0.095, 16, 1, false, 0, Math.PI);
    const lidBaseCapGeo = new THREE.BoxGeometry(1.2, 0.045, 0.73);
    const rivetGeo = new THREE.SphereGeometry(0.02, 6, 5);
    // Gently domed bed of coins filling the interior cavity
    const coinMoundGeo = new THREE.SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    coinMoundGeo.scale(1.0, 0.36, 0.53);

    this.disposables.push(
      floorGeo,
      frontBackGeo,
      sideWallGeo,
      linerFloorGeo,
      rimFrontBackGeo,
      rimSideGeo,
      strapVertGeo,
      cornerGeo,
      lockPlateGeo,
      haspGeo,
      keyHoleGeo,
      handleRingGeo,
      handleBracketGeo,
      hingeGeo,
      lidArchGeo,
      lidBandGeo,
      lidBaseCapGeo,
      rivetGeo,
      coinMoundGeo,
    );

    const keyholeMat = new THREE.MeshStandardMaterial({ color: 0x090704, roughness: 0.9, metalness: 0.2 });
    this.disposables.push(keyholeMat);

    for (const def of this.map.chests) {
      const g = new THREE.Group();
      g.position.set(def.worldX, 0, def.worldZ);
      g.rotation.y = def.yaw;

      const trimMat = def.isKeyChest ? goldMat : ironMat;
      const accentMat = goldMat;

      // Hollow base shell (front faces +Z)
      const cFloor = new THREE.Mesh(floorGeo, woodMat);
      cFloor.position.y = 0.045;
      cFloor.receiveShadow = true;
      const cFront = new THREE.Mesh(frontBackGeo, woodMat);
      cFront.position.set(0, 0.31, 0.3125);
      cFront.castShadow = !this.isSoftwareGl;
      cFront.receiveShadow = true;
      const cBack = new THREE.Mesh(frontBackGeo, woodMat);
      cBack.position.set(0, 0.31, -0.3125);
      cBack.castShadow = !this.isSoftwareGl;
      const cLeft = new THREE.Mesh(sideWallGeo, woodMat);
      cLeft.position.set(-0.5425, 0.31, 0);
      cLeft.castShadow = !this.isSoftwareGl;
      const cRight = new THREE.Mesh(sideWallGeo, woodMat);
      cRight.position.set(0.5425, 0.31, 0);
      cRight.castShadow = !this.isSoftwareGl;
      g.add(cFloor, cFront, cBack, cLeft, cRight);

      // Dark velvet interior floor liner
      const liner = new THREE.Mesh(linerFloorGeo, velvetMat);
      liner.rotation.x = -Math.PI / 2;
      liner.position.y = 0.12;
      g.add(liner);

      // Upper & lower forged metal rims
      for (const ry of [0.055, 0.575]) {
        const rf = new THREE.Mesh(rimFrontBackGeo, trimMat);
        rf.position.set(0, ry, 0.33);
        const rb = new THREE.Mesh(rimFrontBackGeo, trimMat);
        rb.position.set(0, ry, -0.33);
        const rl = new THREE.Mesh(rimSideGeo, trimMat);
        rl.position.set(-0.57, ry, 0);
        const rr = new THREE.Mesh(rimSideGeo, trimMat);
        rr.position.set(0.57, ry, 0);
        g.add(rf, rb, rl, rr);
      }

      // Vertical reinforcement iron/gold straps & corner boots + rivets
      for (const sx of [-0.41, 0.41]) {
        const strap = new THREE.Mesh(strapVertGeo, trimMat);
        strap.position.set(sx, 0.315, 0);
        g.add(strap);
        for (const ry of [0.16, 0.32, 0.48]) {
          const rvF = new THREE.Mesh(rivetGeo, accentMat);
          rvF.position.set(sx, ry, 0.388);
          const rvB = new THREE.Mesh(rivetGeo, accentMat);
          rvB.position.set(sx, ry, -0.388);
          g.add(rvF, rvB);
        }
      }
      for (const cx of [-0.57, 0.57]) {
        for (const cz of [-0.34, 0.34]) {
          const foot = new THREE.Mesh(cornerGeo, trimMat);
          foot.position.set(cx, 0.06, cz);
          g.add(foot);
        }
      }

      // Side heavy carry ring handles
      for (const side of [-1, 1]) {
        const brk = new THREE.Mesh(handleBracketGeo, trimMat);
        brk.position.set(side * 0.615, 0.38, 0);
        const ring = new THREE.Mesh(handleRingGeo, accentMat);
        ring.position.set(side * 0.64, 0.31, 0);
        ring.rotation.y = Math.PI / 2;
        ring.rotation.z = side * 0.22;
        g.add(brk, ring);
      }

      // Brass/gold front lockplate & dark keyhole
      const lockPlate = new THREE.Mesh(lockPlateGeo, accentMat);
      lockPlate.position.set(0, 0.5, 0.378);
      const keyHole = new THREE.Mesh(keyHoleGeo, keyholeMat);
      keyHole.rotation.x = Math.PI / 2;
      keyHole.position.set(0, 0.48, 0.384);
      g.add(lockPlate, keyHole);

      // Rear brass hinge barrels
      for (const hx of [-0.41, 0.41]) {
        const hg = new THREE.Mesh(hingeGeo, accentMat);
        hg.rotation.z = Math.PI / 2;
        hg.position.set(hx, 0.6, -0.375);
        g.add(hg);
      }

      // Arched barrel-vaulted hinged lid
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.6, -0.36);

      const lidBase = new THREE.Mesh(lidBaseCapGeo, woodMat);
      lidBase.position.set(0, 0.02, 0.36);
      lidPivot.add(lidBase);

      const arch = new THREE.Mesh(lidArchGeo, woodMat);
      // With default XYZ Euler order, Rz(+PI/2) alone aligns cylinder axis along X and theta 0..PI arches cleanly upward (+Y)
      arch.rotation.z = Math.PI / 2;
      arch.position.set(0, 0.02, 0.36);
      arch.castShadow = !this.isSoftwareGl;
      lidPivot.add(arch);

      for (const sx of [-0.41, 0.41]) {
        const band = new THREE.Mesh(lidBandGeo, trimMat);
        band.rotation.z = Math.PI / 2;
        band.position.set(sx, 0.02, 0.36);
        lidPivot.add(band);
      }

      const hasp = new THREE.Mesh(haspGeo, accentMat);
      hasp.position.set(0, -0.02, 0.745);
      lidPivot.add(hasp);
      g.add(lidPivot);

      // Sculpted heaped PBR gold coin mound resting inside the hollow base
      const coinMound = new THREE.Mesh(coinMoundGeo, coinsMat);
      coinMound.position.set(0, 0.44, 0);
      coinMound.visible = true;
      g.add(coinMound);

      const chestLight = new THREE.PointLight(
        def.isKeyChest ? 0xfacc15 : 0xffdf7a,
        def.isKeyChest ? 3.1 : 1.75,
        6.8,
        2,
      );
      chestLight.position.set(0, 1.08, 0.45);
      g.add(chestLight);

      let keyGroup: THREE.Group | null = null;
      if (def.isKeyChest) {
        keyGroup = new THREE.Group();
        keyGroup.position.set(0, 0.72, 0);
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.036, 8, 18), keyGlowMat);
        bow.position.y = 0.24;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.44, 8), keyGlowMat);
        shaft.position.y = -0.08;
        const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.04), keyGlowMat);
        tooth1.position.set(0.06, -0.22, 0);
        const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.04), keyGlowMat);
        tooth2.position.set(0.045, -0.14, 0);
        keyGroup.add(bow, shaft, tooth1, tooth2);
        keyGroup.visible = false;
        g.add(keyGroup);
      }

      const alreadyOpened = this.openedChestIds.has(def.id);
      if (alreadyOpened) {
        lidPivot.rotation.x = -1.8;
      }

      this.scene.add(g);
      this.chests.set(def.id, {
        def,
        group: g,
        lidPivot,
        innerGlow: coinMound,
        keyGroup,
        opened: alreadyOpened,
        openProgress: alreadyOpened ? 1 : 0,
        sparkleTimer: 0,
      });
    }
  }

  private buildDustParticles() {
    const count = this.isMobile ? 220 : 380;
    const pos = new Float32Array(count * 3);
    this.dustBase = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 32;
      const ry = 0.25 + Math.random() * 4.2;
      const rz = (Math.random() - 0.5) * 32;
      pos[i * 3] = rx;
      pos[i * 3 + 1] = ry;
      pos[i * 3 + 2] = rz;
      this.dustBase[i * 3] = rx;
      this.dustBase[i * 3 + 1] = ry;
      this.dustBase[i * 3 + 2] = rz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf7e7a1,
      size: 0.055,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
    this.disposables.push(geo, mat);
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.mountEl);
    }
    this.initResizeRaf = requestAnimationFrame(() => {
      this.initResizeRaf = null;
      if (!this.destroyed) this.onResize();
    });
  }

  private onResize = () => {
    const rect = this.mountEl.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width || window.innerWidth));
    const h = Math.max(300, Math.round(rect.height || window.innerHeight));
    this.baseFov = w < h ? 82 : 72;
    this.camera.fov = this.baseFov;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dom = this.renderer.domElement;
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.display = 'block';
    this.renderer.setSize(w, h, false);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (k === 'e' && !e.repeat) {
      this.triggerInteract();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private onBlur = () => {
    this.keys.clear();
    this.joyDx = 0;
    this.joyDy = 0;
    this.draggingLook = false;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.callbacks.onPointerLockChange(this.pointerLocked);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.audio.start();
    if (this.isMobile || this.paused || this.dead || this.escaped) return;
    if (!this.pointerLocked && this.renderer.domElement.requestPointerLock) {
      try {
        const res = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // fallback drag-look
      }
    }
    this.draggingLook = true;
    this.activeLookPointerId = e.pointerId;
    this.lastLookX = e.clientX;
    this.lastLookY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.paused || this.dead || this.escaped) return;
    const applyDelta = (dx: number, dy: number, mult: number) => {
      if (this.hidingLockerId) {
        const l = this.lockers.get(this.hidingLockerId);
        if (l) {
          const nextYaw = this.yaw - dx * mult;
          const diff = Math.atan2(Math.sin(nextYaw - l.outYaw), Math.cos(nextYaw - l.outYaw));
          this.yaw = l.outYaw + Math.max(-0.46, Math.min(0.46, diff));
          this.pitch = Math.max(-0.32, Math.min(0.32, this.pitch - dy * mult * 0.8));
        }
        return;
      }
      this.yaw -= dx * mult;
      this.pitch = Math.max(-1.05, Math.min(1.05, this.pitch - dy * mult * 0.88));
    };
    if (this.pointerLocked) {
      applyDelta(e.movementX, e.movementY, 0.0024);
    } else if (this.draggingLook && e.pointerId === this.activeLookPointerId) {
      const dx = e.clientX - this.lastLookX;
      const dy = e.clientY - this.lastLookY;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
      applyDelta(dx, dy, 0.0046);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.activeLookPointerId) {
      this.draggingLook = false;
      this.activeLookPointerId = null;
    }
  };

  private exitPointerLockSafe() {
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  private emitNoise(x: number, z: number, radius: number) {
    for (const m of this.monsters) {
      if (m.state === 'chase' || m.state === 'attack' || m.state === 'kill' || m.state === 'locker_check') {
        continue;
      }
      const dist = Math.hypot(m.x - x, m.z - z);
      if (dist <= radius) {
        m.lastKnownX = x;
        m.lastKnownZ = z;
        m.state = 'investigate';
        m.stateTimer = 8.5;
        m.path = findBackdoomsPath(this.map, m.x, m.z, x, z);
      }
    }
  }

  private getSectorOfWorld(wx: number, wz: number): number {
    const qx = wx >= 0 ? 1 : 0;
    const qz = wz >= 0 ? 1 : 0;
    return qz * 2 + qx; // 0: NW, 1: NE, 2: SW, 3: SE
  }

  /**
   * Smart full-map quadrant rotator: rotates monsters across all 4 quadrants of the labyrinth,
   * never camping one spot or retrying unreachable wall fallbacks!
   */
  private pickNextPatrolTarget(m: MonsterAgent, farFromX?: number, farFromZ?: number) {
    const pts = m.patrolPoints;
    if (pts.length === 0) return;

    const currentSector = this.getSectorOfWorld(m.x, m.z);
    m.visitedSectors.add(currentSector);
    if (m.visitedSectors.size >= 4) {
      m.visitedSectors.clear();
      m.visitedSectors.add(currentSector);
    }

    const refX = farFromX ?? m.x;
    const refZ = farFromZ ?? m.z;
    const minDist = farFromX !== undefined ? 24 : 16;

    // Score candidate waypoints: favor unvisited quadrant, different from last, not recently visited, and far from current spot
    const ranked = pts.map((p, idx) => {
      const sector = this.getSectorOfWorld(p.worldX, p.worldZ);
      const d = Math.hypot(p.worldX - refX, p.worldZ - refZ);
      let score = Math.random() * 6;
      if (!m.visitedSectors.has(sector)) score += 36;
      if (sector !== m.lastSectorIdx && sector !== currentSector) score += 22;
      if (!m.recentPatrolIdxs.includes(idx)) score += 18;
      if (d >= minDist) score += 14 + Math.min(20, d * 0.35);
      else if (d < 8) score -= 24;
      return { idx, p, sector, score };
    });
    ranked.sort((a, b) => b.score - a.score);

    // Ensure the monster starts from a guaranteed walkable coordinate for A*
    const safeOrigin = findNearestWalkableCell(this.map, m.x, m.z);
    const ox = safeOrigin ? safeOrigin.worldX : m.x;
    const oz = safeOrigin ? safeOrigin.worldZ : m.z;

    for (let i = 0; i < Math.min(8, ranked.length); i++) {
      const cand = ranked[i];
      const path = findBackdoomsPath(this.map, ox, oz, cand.p.worldX, cand.p.worldZ);
      if (path.length > 0) {
        m.patrolIdx = cand.idx;
        m.lastSectorIdx = cand.sector;
        m.visitedSectors.add(cand.sector);
        m.recentPatrolIdxs.push(cand.idx);
        if (m.recentPatrolIdxs.length > 6) m.recentPatrolIdxs.shift();
        m.path = path;
        m.lastKnownX = cand.p.worldX;
        m.lastKnownZ = cand.p.worldZ;
        m.patrolStallTimer = 20 + Math.random() * 8;
        return;
      }
    }

    // Fallback: pick any reachable cell center
    const fallback = ranked[0];
    m.patrolIdx = fallback.idx;
    m.lastKnownX = fallback.p.worldX;
    m.lastKnownZ = fallback.p.worldZ;
    m.path = findBackdoomsPath(this.map, ox, oz, fallback.p.worldX, fallback.p.worldZ);
    m.patrolStallTimer = 18;
  }

  private triggerMonsterKill(m: MonsterAgent) {
    // Hard safety guard: NEVER kill player while safely hidden inside a locker!
    if (this.hidingLockerId !== null) return;
    m.state = 'kill';
    m.killTimer = 0.95;
    m.vocalPulse = 1.0;
    this.audio.playDoomKill(m.id === 'wire');
    if (m.id === 'doom') {
      this.audio.playDoomVocal('attack', m.x, m.z, 1.0);
    } else {
      this.audio.playWireVocal('lunge', m.x, m.z, 1.0);
    }
  }

  private updateMonsterAI(m: MonsterAgent, dt: number) {
    const dxP = this.px - m.x;
    const dzP = this.pz - m.z;
    const distToPlayer = Math.hypot(dxP, dzP);
    m.vocalPulse = Math.max(0, m.vocalPulse - dt * 1.45);
    m.vocalCooldown -= dt;
    m.lockerIgnoreCooldown = Math.max(0, m.lockerIgnoreCooldown - dt);

    if (m.state === 'kill') {
      m.killTimer -= dt;
      m.yaw = Math.atan2(dxP, dzP);
      m.rig.root.rotation.y = m.yaw;
      m.rig.setAlertGlow(1.0);
      m.rig.setVocalPulse(0.95);
      m.rig.updateAnim(dt, this.elapsed, 'kill' as DoomAnimState & WireAnimState, 1);
      this.shakeAmp = Math.max(this.shakeAmp, 0.28);
      if (m.killTimer <= 0 && !this.dead) {
        this.dead = true;
        this.exitPointerLockSafe();
        this.callbacks.onPlayerKilled(m.id);
      }
      return;
    }

    const forwardX = Math.sin(m.yaw);
    const forwardZ = Math.cos(m.yaw);
    const dot = distToPlayer > 0.01 ? (dxP * forwardX + dzP * forwardZ) / distToPlayer : 1;
    const inVisionCone = distToPlayer < m.visionRange && (dot > m.visionDot || distToPlayer < 7.0);
    const hidingNow = this.hidingLockerId !== null;
    const canSee =
      !this.dead &&
      !this.escaped &&
      !hidingNow &&
      inVisionCone &&
      hasBackdoomsLineOfSight(this.map, m.x, m.z, this.px, this.pz);

    if (canSee) {
      m.lastKnownX = this.px;
      m.lastKnownZ = this.pz;
      m.sawPlayerHide = false;
      m.targetLockerId = null;
      if (m.state !== 'chase' && m.state !== 'detect' && m.state !== 'attack') {
        m.state = 'detect';
        m.stateTimer = m.id === 'doom' ? 0.55 : 0.38;
        m.vocalPulse = 1.0;
        if (m.id === 'doom') {
          this.audio.playDoomVocal('detect', m.x, m.z, 0.95);
        } else {
          this.audio.playWireVocal('static_warn', m.x, m.z, 0.95);
          this.audio.playWireVocal('screech', m.x, m.z, 0.9);
        }
        this.shakeAmp = Math.max(this.shakeAmp, 0.09);
      }
    }

    let animState: DoomAnimState | WireAnimState = 'patrol';
    let moveSpeed = 0;

    if (m.state === 'locker_check') {
      animState = 'locker_check';
      const l = m.targetLockerId ? this.lockers.get(m.targetLockerId) : undefined;
      if (!l || this.hidingLockerId !== m.targetLockerId) {
        m.state = 'search';
        m.stateTimer = 3.5;
        m.targetLockerId = null;
        m.sawPlayerHide = false;
      } else {
        m.yaw = Math.atan2(l.def.worldX - m.x, l.def.worldZ - m.z);
        m.lockerBangTimer -= dt;
        if (m.lockerBangTimer <= 0) {
          m.lockerBangsDone++;
          if (m.id === 'doom') {
            this.audio.playLockerBang(l.def.worldX, l.def.worldZ, true);
            this.audio.playDoomVocal(
              m.lockerBangsDone === 2 ? 'weeping_shriek' : 'growl',
              m.x,
              m.z,
              0.92,
            );
            this.shakeAmp = Math.max(this.shakeAmp, 0.14);
            m.vocalPulse = 0.9;
            m.lockerBangTimer = 1.25;
          } else {
            this.audio.playWallScratch(l.def.worldX, l.def.worldZ, 0.9);
            this.audio.playWireVocal(
              m.lockerBangsDone === 2 ? 'screech' : 'chitter',
              m.x,
              m.z,
              0.88,
            );
            this.shakeAmp = Math.max(this.shakeAmp, 0.06);
            m.vocalPulse = 0.85;
            m.lockerBangTimer = 1.35;
          }

          // Lockers safely protect the player: after tense bangs/scratches the monster leaves for a distant quadrant!
          const maxBangs = m.id === 'doom' ? 2 : 3;
          if (m.lockerBangsDone >= maxBangs) {
            m.targetLockerId = null;
            m.sawPlayerHide = false;
            m.lockerIgnoreCooldown = 16;
            m.state = 'patrol';
            this.pickNextPatrolTarget(m, l.outsideX, l.outsideZ);
          }
        }
      }
    } else if (m.state === 'detect') {
      animState = 'detect';
      m.stateTimer -= dt;
      m.yaw = THREE.MathUtils.lerp(m.yaw, Math.atan2(dxP, dzP), Math.min(1, dt * 9));
      if (m.stateTimer <= 0) {
        m.state = 'chase';
        m.stateTimer = m.id === 'doom' ? 9.0 : 10.5;
        m.path = findBackdoomsPath(this.map, m.x, m.z, m.lastKnownX, m.lastKnownZ);
      }
    } else if (m.state === 'chase') {
      animState = 'chase';
      moveSpeed = m.chaseSpeed;
      m.pathAccum += dt;
      if (canSee) {
        m.stateTimer = 8.0;
      } else {
        m.stateTimer -= dt;
      }
      if (m.pathAccum >= 0.32) {
        m.pathAccum = 0;
        m.path = findBackdoomsPath(this.map, m.x, m.z, m.lastKnownX, m.lastKnownZ);
      }

      // Check locker arrival if chasing a spotted hiding player
      if (m.targetLockerId && this.hidingLockerId === m.targetLockerId) {
        const l = this.lockers.get(m.targetLockerId);
        if (l && Math.hypot(m.x - l.outsideX, m.z - l.outsideZ) < 2.2) {
          m.state = 'locker_check';
          m.lockerBangTimer = 0.25;
          m.lockerBangsDone = 0;
        }
      } else if (
        !hidingNow &&
        distToPlayer < 1.95 &&
        hasBackdoomsLineOfSight(this.map, m.x, m.z, this.px, this.pz)
      ) {
        this.triggerMonsterKill(m);
        return;
      }

      if (!canSee && m.path.length === 0 && !m.sawPlayerHide) {
        m.state = 'search';
        m.stateTimer = 5.0;
      } else if (m.stateTimer <= 0 && !canSee) {
        m.state = 'search';
        m.stateTimer = 4.5;
        m.sawPlayerHide = false;
      }

      // Intense chase vocalizations
      if (m.vocalCooldown <= 0) {
        m.vocalCooldown = 3.2 + Math.random() * 2.8;
        m.vocalPulse = 0.95;
        if (m.id === 'doom') {
          this.audio.playDoomVocal(Math.random() < 0.55 ? 'scream' : 'shriek', m.x, m.z, 0.92);
        } else {
          this.audio.playWireVocal(Math.random() < 0.6 ? 'screech' : 'chitter', m.x, m.z, 0.9);
        }
      }
    } else if (m.state === 'investigate') {
      animState = 'patrol';
      moveSpeed = m.investigateSpeed;
      m.stateTimer -= dt;
      if (hidingNow && m.targetLockerId && this.hidingLockerId === m.targetLockerId) {
        const l = this.lockers.get(m.targetLockerId);
        if (l && Math.hypot(m.x - l.outsideX, m.z - l.outsideZ) < 2.3) {
          m.state = 'locker_check';
          m.lockerBangTimer = 0.6;
          m.lockerBangsDone = 0;
        }
      }
      if (m.path.length === 0 || m.stateTimer <= 0) {
        m.state = 'search';
        m.stateTimer = 4.5;
      }
    } else if (m.state === 'search') {
      animState = 'patrol';
      moveSpeed = m.patrolSpeed * 0.92;
      m.stateTimer -= dt;
      m.searchStepTimer -= dt;
      // Opportunistically check player's locker only when not on cooldown (gives suspense, then walks away!)
      if (hidingNow && this.hidingLockerId && m.lockerIgnoreCooldown <= 0) {
        const l = this.lockers.get(this.hidingLockerId);
        if (l && Math.hypot(m.x - l.outsideX, m.z - l.outsideZ) < 4.5 && this.hidingTime > 1.8) {
          m.targetLockerId = this.hidingLockerId;
          m.state = 'locker_check';
          m.lockerBangTimer = 0.85;
          m.lockerBangsDone = 0;
        }
      }
      // Prowl dynamically while searching instead of freezing in place!
      if (m.path.length === 0 || m.searchStepTimer <= 0) {
        m.searchStepTimer = 2.6;
        this.pickNextPatrolTarget(m);
      }
      if (m.stateTimer <= 0) {
        m.state = 'patrol';
        this.pickNextPatrolTarget(m);
      }
    } else if (m.state === 'idle_look') {
      animState = 'idle';
      m.stateTimer -= dt;
      if (m.stateTimer <= 0) {
        m.state = 'patrol';
        this.pickNextPatrolTarget(m);
      }
    } else {
      animState = 'patrol';
      moveSpeed = m.patrolSpeed;
      m.patrolStallTimer -= dt;
      if (m.path.length === 0) {
        if (Math.random() < 0.12) {
          m.state = 'idle_look';
          m.stateTimer = 0.95 + Math.random() * 0.85;
        } else {
          this.pickNextPatrolTarget(m);
        }
      } else if (m.patrolStallTimer <= 0) {
        // Force a fresh rotation across the map so monsters never linger in one area!
        this.pickNextPatrolTarget(m, m.x, m.z);
      }
      // Subtle ambient monster vocal cues from afar so player tracks BOTH monsters by sound
      if (m.vocalCooldown <= 0 && distToPlayer < 46) {
        m.vocalCooldown = 8.5 + Math.random() * 9.0;
        m.vocalPulse = 0.65;
        const int = Math.max(0.25, Math.min(0.85, 1 - distToPlayer / 48));
        if (m.id === 'doom') {
          this.audio.playRandomDoomAmbientVocal(m.x, m.z, int);
        } else {
          this.audio.playRandomWireAmbientVocal(m.x, m.z, int);
        }
      }
    }

    // Move smoothly along A* waypoints with wall- and pillar-sliding collision safety
    let moved = false;
    if (moveSpeed > 0) {
      let hasTarget = false;
      let tx = m.x;
      let tz = m.z;
      if (m.state === 'chase' && canSee && distToPlayer < 10.5) {
        tx = this.px;
        tz = this.pz;
        hasTarget = true;
      } else if (m.path.length > 0) {
        while (m.path.length > 0 && Math.hypot(m.path[0].x - m.x, m.path[0].z - m.z) < 1.2) {
          m.path.shift();
        }
        if (m.path.length > 0) {
          tx = m.path[0].x;
          tz = m.path[0].z;
          hasTarget = true;
        }
      }

      if (hasTarget) {
        const mdx = tx - m.x;
        const mdz = tz - m.z;
        const mlen = Math.hypot(mdx, mdz);
        if (mlen > 0.12) {
          const stepX = (mdx / mlen) * moveSpeed * dt;
          const stepZ = (mdz / mlen) * moveSpeed * dt;
          const resolved = resolveBackdoomsCollision(
            this.map,
            m.x + stepX,
            m.z + stepZ,
            m.radius,
          );
          m.x = resolved.x;
          m.z = resolved.z;
          const targetYaw = Math.atan2(mdx, mdz);
          const diff = Math.atan2(Math.sin(targetYaw - m.yaw), Math.cos(targetYaw - m.yaw));
          m.yaw += diff * Math.min(1, dt * (m.id === 'wire' ? 10.5 : 8));
          moved = true;
        }
      }
    }

    // Robust anti-stuck watchdog (runs during ANY moving state even if path somehow emptied!)
    if (moveSpeed > 0 && m.state !== 'locker_check' && m.state !== 'detect') {
      m.stuckTimer += dt;
      if (m.stuckTimer >= 1.45) {
        m.stuckTimer = 0;
        const movedDist = Math.hypot(m.x - m.stuckCheckX, m.z - m.stuckCheckZ);
        m.stuckCheckX = m.x;
        m.stuckCheckZ = m.z;
        if (movedDist < 0.95) {
          m.stuckStrikes++;
          if (m.stuckStrikes >= 2) {
            // Snap cleanly to nearest walkable cell center if ever wedged near a corner/column
            const safe = findNearestWalkableCell(this.map, m.x, m.z);
            if (safe) {
              m.x = safe.worldX;
              m.z = safe.worldZ;
              m.stuckCheckX = safe.worldX;
              m.stuckCheckZ = safe.worldZ;
            }
            m.stuckStrikes = 0;
          }
          if (m.state === 'chase' && canSee) {
            m.path = findBackdoomsPath(this.map, m.x, m.z, this.px, this.pz);
          } else {
            m.state = 'patrol';
            this.pickNextPatrolTarget(m, m.x, m.z);
          }
        } else {
          m.stuckStrikes = 0;
        }
      }
    }

    m.moving = moved;
    m.chasing = m.state === 'chase' || m.state === 'detect' || m.state === 'locker_check';
    m.rig.root.position.set(m.x, 0, m.z);
    m.rig.root.rotation.y = m.yaw;
    m.rig.setAlertGlow(m.chasing ? 1 : m.state === 'investigate' ? 0.42 : 0);
    m.rig.setVocalPulse(m.vocalPulse);
    m.rig.updateAnim(dt, this.elapsed, animState as DoomAnimState & WireAnimState, moved ? 1 : 0);
  }

  private updateTerrorDirector(dt: number, doomDist: number, wireDist: number, anyChasing: boolean) {
    if (this.dead || this.escaped) return;
    this.convergenceCooldown = Math.max(0, this.convergenceCooldown - dt);
    this.flickerSurgeTimer = Math.max(0, this.flickerSurgeTimer - dt);

    const minDist = Math.min(doomDist, wireDist);
    const threatTarget = anyChasing
      ? 1.0
      : Math.max(0.12, Math.min(0.88, 1 - minDist / 38));
    this.tension01 = THREE.MathUtils.damp(this.tension01, threatTarget, 0.9, dt);

    this.directorTimer -= dt;
    if (this.directorTimer <= 0) {
      if (this.directorPhase === 'calm') {
        this.directorPhase = 'build';
        this.directorTimer = 14 + Math.random() * 8;
      } else if (this.directorPhase === 'build') {
        this.directorPhase = anyChasing ? 'chase' : 'scare';
        this.directorTimer = 8 + Math.random() * 6;
      } else if (this.directorPhase === 'scare') {
        this.directorPhase = anyChasing ? 'chase' : 'release';
        this.directorTimer = 10 + Math.random() * 6;
      } else if (this.directorPhase === 'chase') {
        if (!anyChasing) {
          this.directorPhase = 'release';
          this.directorTimer = 11 + Math.random() * 5;
        }
      } else {
        this.directorPhase = 'calm';
        this.directorTimer = 12 + Math.random() * 9;
      }
    }

    // Unpredictable analog-horror & Backrooms scare events (including weeping shrieks & silence drops!)
    if (this.elapsed >= this.nextScareAt && !anyChasing) {
      this.nextScareAt = this.elapsed + 10 + Math.random() * 12;
      const roll = Math.random();
      const angle = this.yaw + (Math.random() > 0.5 ? 1 : -1) * (Math.PI * 0.4 + Math.random() * 1.15);
      const sx = this.px + Math.sin(angle) * (7 + Math.random() * 6);
      const sz = this.pz + Math.cos(angle) * (7 + Math.random() * 6);

      if (roll < 0.2) {
        // Sudden dead silence followed by piercing weeping shriek!
        this.audio.triggerSilenceDrop(1.0);
        window.setTimeout(() => {
          if (!this.destroyed && !this.paused && !this.dead && !this.escaped) {
            this.audio.playDoomVocal('weeping_shriek', sx, sz, 0.88);
            this.shakeAmp = Math.max(this.shakeAmp, 0.06);
          }
        }, 950);
      } else if (roll < 0.34) {
        this.audio.playDoomVocal('mournful_wail', sx, sz, 0.82);
      } else if (roll < 0.46) {
        this.audio.playDoomVocal('mimic_cry', sx, sz, 0.78);
      } else if (roll < 0.58) {
        this.audio.playMetalScreech(sx, sz, 0.76);
        this.flickerSurgeTimer = 1.4;
      } else if (roll < 0.7) {
        this.audio.playDrywallScuttle(Math.random() > 0.5 ? -0.9 : 0.9);
      } else if (roll < 0.8) {
        this.audio.playWarpedMusicBox(sx, sz, 0.65);
      } else if (roll < 0.88) {
        this.audio.playWallKnock(sx, sz, 0.68);
      } else if (roll < 0.94) {
        this.audio.playWallScratch(sx, sz, 0.68);
      } else if (this.convergenceCooldown <= 0) {
        this.convergenceCooldown = 62;
        const farther = doomDist > wireDist ? this.monsters[0] : this.monsters[1];
        if (farther && farther.state === 'patrol') {
          farther.lastKnownX = this.px;
          farther.lastKnownZ = this.pz;
          farther.state = 'investigate';
          farther.stateTimer = 12;
          farther.path = findBackdoomsPath(this.map, farther.x, farther.z, this.px, this.pz);
        }
      }
    }
  }

  private updateMonstersAndAudio(dt: number) {
    for (const m of this.monsters) {
      this.updateMonsterAI(m, dt);
    }

    const doom = this.monsters[0];
    const wire = this.monsters[1];

    // Keep Mr. Doom and El Alambre spread across the whole map instead of clumping in the same corridor
    const monsterSep = Math.hypot(doom.x - wire.x, doom.z - wire.z);
    if (
      monsterSep < 9.5 &&
      doom.state === 'patrol' &&
      wire.state === 'patrol' &&
      wire.patrolStallTimer < 16
    ) {
      this.pickNextPatrolTarget(wire, doom.x, doom.z);
    }

    const doomDist = Math.hypot(this.px - doom.x, this.pz - doom.z);
    const wireDist = Math.hypot(this.px - wire.x, this.pz - wire.z);
    const anyChasing = doom.chasing || wire.chasing;

    this.updateTerrorDirector(dt, doomDist, wireDist, anyChasing);

    const doomDanger = Math.max(0, Math.min(1, 1 - doomDist / 28));
    const wireDanger = Math.max(0, Math.min(1, 1 - wireDist / 30));
    const maxDanger = Math.max(doomDanger, wireDanger);

    if (
      Math.abs(doomDanger - this.lastDoomDangerSent) > 0.04 ||
      Math.abs(wireDanger - this.lastWireDangerSent) > 0.04 ||
      anyChasing !== this.lastChasingSent
    ) {
      this.lastDoomDangerSent = doomDanger;
      this.lastWireDangerSent = wireDanger;
      this.lastChasingSent = anyChasing;
      this.callbacks.onDoomDangerChange(maxDanger, anyChasing);
      this.callbacks.onDualDangerChange?.(doomDanger, wireDanger, anyChasing);
    }

    // Hiding proximity alert
    const isHiding = this.hidingLockerId !== null;
    this.hidingDangerNear = isHiding && Math.min(doomDist, wireDist) < 11.5;
    if (isHiding !== this.lastHidingSent || this.hidingDangerNear !== this.lastHidingDangerSent) {
      this.lastHidingSent = isHiding;
      this.lastHidingDangerSent = this.hidingDangerNear;
      this.callbacks.onHidingChange?.(isHiding, this.hidingDangerNear);
    }

    // Update 3D audio listener & dual ambience
    this.audio.setListener(this.px, this.pz, this.yaw);
    this.audio.updateAmbience({
      doomDist,
      doomX: doom.x,
      doomZ: doom.z,
      doomChasing: doom.chasing,
      doomMoving: doom.moving,
      wireDist,
      wireX: wire.x,
      wireZ: wire.z,
      wireChasing: wire.chasing,
      wireMoving: wire.moving,
      flickerAmount: this.flickerSurgeTimer > 0 ? 1 : Math.sin(this.elapsed * 19) > 0.85 ? 0.8 : 0,
      hiding: isHiding,
      tension01: this.tension01,
      stamina01: this.stamina,
      nowSec: this.elapsed,
    });
  }

  private updateLightingAndFX(dt: number) {
    const scored: Array<{ fx: LightFixture; dSq: number }> = [];
    for (const fx of this.lightFixtures) {
      const dx = fx.x - this.px;
      const dz = fx.z - this.pz;
      const dSq = dx * dx + dz * dz;
      if (dSq > 34 * 34) continue;
      if (fx.fault !== 'off') {
        scored.push({ fx, dSq });
      }
    }
    scored.sort((a, b) => a.dSq - b.dSq);

    let anyFlicker = this.flickerSurgeTimer > 0;
    for (let i = 0; i < this.pooledLights.length; i++) {
      const pl = this.pooledLights[i];
      if (i < scored.length) {
        const fx = scored[i].fx;
        let mult = 1.0;
        if (this.flickerSurgeTimer > 0) {
          mult = Math.sin(this.elapsed * 42 + fx.phase) > 0.1 ? 0.15 : 1.05;
        } else if (fx.fault === 'flicker') {
          const s = Math.sin(this.elapsed * 23 + fx.phase) * Math.sin(this.elapsed * 7.1 + fx.phase);
          if (s > 0.62) {
            mult = 0.12;
            anyFlicker = true;
          } else {
            mult = 0.88 + Math.sin(this.elapsed * 3.5 + fx.phase) * 0.1;
          }
        } else if (fx.fault === 'broken') {
          mult = Math.sin(this.elapsed * 13 + fx.phase) > 0.78 ? 0.55 : 0.08;
        }
        pl.position.set(fx.x, fx.y, fx.z);
        pl.intensity = 17.5 * mult;
        const tube = this.tubeMeshes[fx.tubeMatIndex];
        if (tube) {
          (tube.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.1 * mult;
        }
      } else {
        pl.intensity = 0;
      }
    }

    if (anyFlicker && this.elapsed - this.lastFlickerSparkAt > 2.4) {
      this.lastFlickerSparkAt = this.elapsed;
      this.audio.playFlickerSpark(Math.random() * 1.4 - 0.7);
    }

    // Chests animation
    for (const ch of this.chests.values()) {
      if (ch.opened && ch.openProgress < 1) {
        ch.openProgress = Math.min(1, ch.openProgress + dt * 2.8);
        ch.lidPivot.rotation.x = -ch.openProgress * 1.8;
        ch.innerGlow.visible = true;
        if (ch.keyGroup) {
          ch.keyGroup.visible = true;
          ch.keyGroup.position.y = 0.72 + ch.openProgress * 0.88 + Math.sin(this.elapsed * 4) * 0.06;
          ch.keyGroup.rotation.y += dt * 3.2;
          ch.sparkleTimer += dt;
        }
      } else if (ch.keyGroup && ch.opened) {
        ch.sparkleTimer += dt;
        if (ch.sparkleTimer > 3.2) {
          ch.keyGroup.visible = false;
        } else {
          ch.keyGroup.position.y = 1.6 + Math.sin(this.elapsed * 4) * 0.06;
          ch.keyGroup.rotation.y += dt * 3.2;
        }
      }
    }

    // All 3 exit doors lock status & smooth opening
    for (const d of this.exitDoors) {
      const lockMat = d.lockLight.material as THREE.MeshStandardMaterial;
      if (this.hasKey) {
        lockMat.color.setHex(0x10b981);
        lockMat.emissive.setHex(0x10b981);
      } else {
        lockMat.color.setHex(0xef4444);
        lockMat.emissive.setHex(0xef4444);
      }
      if (d.opening && d.openProgress < 1) {
        d.openProgress = Math.min(1, d.openProgress + dt * 1.45);
        d.leftPivot.rotation.y = d.openProgress * 1.45;
        d.rightPivot.rotation.y = -d.openProgress * 1.45;
      }
    }

    // Locker hinged door animation
    for (const l of this.lockers.values()) {
      l.doorAngle = THREE.MathUtils.damp(l.doorAngle, l.targetAngle, 8, dt);
      l.doorPivot.rotation.y = l.doorAngle;
    }

    // Floating dust anchored around player
    const attr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] = this.px + this.dustBase[i] + Math.sin(this.elapsed * 0.4 + i) * 0.35;
      arr[i + 1] = 0.2 + ((this.dustBase[i + 1] + this.elapsed * 0.14) % 4.1);
      arr[i + 2] = this.pz + this.dustBase[i + 2] + Math.cos(this.elapsed * 0.35 + i) * 0.35;
    }
    attr.needsUpdate = true;
  }

  private updatePlayer(dt: number) {
    if (this.dead || this.escaped || this.paused) return;

    if (this.hidingLockerId) {
      this.hidingTime += dt;
      this.stamina = Math.min(1, this.stamina + dt * 0.32);
      if (Math.abs(this.stamina - this.lastStaminaSent) > 0.025) {
        this.lastStaminaSent = this.stamina;
        this.callbacks.onStaminaChange(this.stamina);
      }
      const hidingPrompt: BackdoomsPrompt = {
        kind: 'locker',
        lockerId: this.hidingLockerId,
        hiding: true,
        label: 'Salir del armario',
      };
      const sig = 'locker:exit';
      if (sig !== this.lastPromptSig) {
        this.lastPromptSig = sig;
        this.currentPrompt = hidingPrompt;
        this.callbacks.onPromptChange(hidingPrompt);
      }
      return;
    }

    let fwd = 0;
    let strafe = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) fwd += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) fwd -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) strafe += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) strafe -= 1;
    fwd += -this.joyDy;
    strafe += this.joyDx;

    const inputLen = Math.hypot(fwd, strafe);
    const moving = inputLen > 0.08;
    const wantsSprint = this.keys.has('shift') || this.mobileSprint;
    const sprinting = moving && wantsSprint && !this.exhausted && this.stamina > 0.06;

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 0.24);
      if (this.stamina <= 0.01) this.exhausted = true;
    } else {
      this.stamina = Math.min(1, this.stamina + dt * (moving ? 0.16 : 0.28));
      if (this.exhausted && this.stamina > 0.28) this.exhausted = false;
    }
    if (Math.abs(this.stamina - this.lastStaminaSent) > 0.025) {
      this.lastStaminaSent = this.stamina;
      this.callbacks.onStaminaChange(this.stamina);
    }

    if (moving) {
      const nf = fwd / Math.max(1, inputLen);
      const ns = strafe / Math.max(1, inputLen);
      const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const vx = (-sinY * nf + cosY * ns) * speed * dt;
      const vz = (-cosY * nf - sinY * ns) * speed * dt;
      const res = resolveBackdoomsCollision(this.map, this.px + vx, this.pz + vz, PLAYER_RADIUS);
      this.px = res.x;
      this.pz = res.z;
      this.bobPhase += dt * (sprinting ? 12.2 : 7.6);
      this.audio.playPlayerStep(sprinting);

      if (sprinting) {
        this.stepNoiseCooldown -= dt;
        if (this.stepNoiseCooldown <= 0) {
          this.stepNoiseCooldown = 0.8;
          this.emitNoise(this.px, this.pz, 24);
        }
      }
    }

    // Smooth responsive FOV kick relative to portrait/landscape baseFov
    const targetFov = sprinting ? this.baseFov + 7 : this.baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.15) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
      this.camera.updateProjectionMatrix();
    }

    // Contextual interactable scan: Chests, 3 Exit Doors, and Hiding Lockers
    let bestPrompt: BackdoomsPrompt = null;
    let bestDist = INTERACT_RANGE;
    for (const ch of this.chests.values()) {
      if (ch.opened) continue;
      const d = Math.hypot(ch.def.worldX - this.px, ch.def.worldZ - this.pz);
      if (d < bestDist) {
        bestDist = d;
        bestPrompt = {
          kind: 'chest',
          id: ch.def.id,
          label: 'Abrir cofre',
        };
      }
    }
    for (const l of this.lockers.values()) {
      const d = Math.hypot(l.def.worldX - this.px, l.def.worldZ - this.pz);
      if (d < Math.min(bestDist, 3.05)) {
        bestDist = d;
        bestPrompt = {
          kind: 'locker',
          lockerId: l.def.id,
          hiding: false,
          label: 'Esconderse en armario',
        };
      }
    }
    for (const ed of this.exitDoors) {
      const doorDist = Math.hypot(ed.def.worldX - this.px, ed.def.worldZ - this.pz);
      if (doorDist < Math.min(bestDist, 3.9)) {
        bestDist = doorDist;
        bestPrompt = {
          kind: 'exit',
          doorId: ed.def.id,
          locked: !this.hasKey,
          label: this.hasKey ? 'Usar llave y escapar' : 'Puerta cerrada · Falta la llave',
        };
      }
    }

    const sig = bestPrompt ? `${bestPrompt.kind}:${bestPrompt.label}` : '';
    if (sig !== this.lastPromptSig) {
      this.lastPromptSig = sig;
      this.currentPrompt = bestPrompt;
      this.callbacks.onPromptChange(bestPrompt);
    }
  }

  private syncCamera(dt: number) {
    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp;
    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 0.9);

    if (this.hidingLockerId) {
      const l = this.lockers.get(this.hidingLockerId);
      if (l) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, l.insideX + sx * 0.35, 11, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 1.78 + sy * 0.35, 11, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, l.insideZ, 11, dt);
        this.camera.rotation.set(this.pitch, this.yaw, 0);
      }
    } else {
      const bobY = Math.sin(this.bobPhase) * 0.055;
      const bobX = Math.cos(this.bobPhase * 0.5) * 0.025;
      this.camera.position.set(this.px + bobX + sx, PLAYER_EYE_H + bobY + sy, this.pz);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
    }

    // Keep torch bright enough inside locker so corridor & monsters outside are clearly visible through the slats!
    this.playerTorch.intensity = this.hidingLockerId ? 12.5 : 16;
    this.playerTorch.position.copy(this.camera.position);
    _tmpVecA.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _tmpVecB.copy(this.camera.position).addScaledVector(_tmpVecA, 8);
    this.playerTorch.target.position.copy(_tmpVecB);
    this.playerTorch.target.updateMatrixWorld();
  }

  private tick = () => {
    if (this.destroyed) return;
    const now = performance.now();
    if (!this.isSoftwareGl && !shouldRenderPacedFrame(this.lastPacedRenderAt, now, 60)) {
      this.scheduleNextTick();
      return;
    }
    this.lastPacedRenderAt = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    if (!this.paused) {
      this.elapsed += dt;
      this.updatePlayer(dt);
      this.updateMonstersAndAudio(dt);
      this.updateLightingAndFX(dt);
      this.syncCamera(dt);
      this.renderer.render(this.scene, this.camera);
    }
    this.scheduleNextTick();
  };

  private scheduleNextTick() {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.swTimerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.swTimerId = window.setTimeout(this.tick, 80);
        }
      };
      this.swTimerId = window.setTimeout(poll, 5);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  public destroy() {
    this.destroyed = true;
    this.exitPointerLockSafe();
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.initResizeRaf !== null) cancelAnimationFrame(this.initResizeRaf);
    if (this.swTimerId !== null) clearTimeout(this.swTimerId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);

    this.audio.dispose();
    this.doomRig.dispose();
    this.wireRig.dispose();
    this.tex.dispose();
    this.envMap.dispose();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    this.mountEl.innerHTML = '';
  }
}
