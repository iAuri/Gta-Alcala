import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ALTAR_SELLOS_SPOT,
  DUNGEON_TRIAL_DEFS,
  FOREST_CHESTS,
  FOREST_COLLECTIBLES,
  FOREST_ENEMY_SPAWNS,
  FOREST_INSCRIPTIONS,
  FOREST_ITEMS,
  FOREST_NPCS,
  FOREST_PORTALS,
  LOST_FOREST_REGIONS,
  FOREST_WATER_ZONES,
  countDungeonRelics,
  detectForestRegion,
  forestTerrainHeight,
  formatWeeklyCountdown,
  type ForestChestDef,
  type ForestCollectibleDef,
  type ForestEnemySpawnDef,
  type ForestInscriptionDef,
  type ForestNpcDef,
  type ForestPortalDef,
  type LostForestRegionId,
  type LostForestSaveState,
} from '../shared/lostForest.ts';
import {
  buildAltarOfSeals3D,
  buildAncientHeartTree3D,
  buildCollectible3D,
  buildDeer3D,
  buildEnemy3D,
  buildForestBird3D,
  buildForestChest3D,
  buildForestNpc3D,
  buildHeroTree3D,
  buildInscriptionStele3D,
  buildPuzzlePedestal3D,
  buildSculptedRockGeo,
  buildStonePortal3D,
  buildViewModels,
  createForestTexturePack,
  type AltarOfSealsRig,
  type AncientHeartTreeRig,
  type EnemyRig,
  type ForestTexturePack,
} from './lostForestModels3D.ts';
import { LostForestAudio } from './lostForestAudio.ts';
import {
  computeTargetPixelRatio,
  getGraphicsQualityMode,
  shouldRenderPacedFrame,
  subscribeGraphicsSettings,
} from '../lib/graphics.ts';
import { detectSoftwareGl, freezeStaticHierarchy } from './threeShared.ts';
import {
  createWorldLightingState,
  evaluateWorldLighting,
  getWorldHourFloat,
} from '../shared/worldTime.ts';

export type InteractTarget =
  | { kind: 'chest'; def: ForestChestDef; prompt: string }
  | { kind: 'collectible'; def: ForestCollectibleDef; prompt: string }
  | { kind: 'portal'; def: ForestPortalDef; prompt: string }
  | { kind: 'npc'; def: ForestNpcDef; prompt: string }
  | { kind: 'inscription'; def: ForestInscriptionDef; prompt: string }
  | { kind: 'switch'; id: string; prompt: string }
  | { kind: 'altar'; prompt: string };

export interface ForestHudSnapshot {
  region: LostForestRegionId;
  regionName: string;
  regionSubtitle: string;
  hp: number;
  maxHp: number;
  stamina: number;
  arrows: number;
  activeTool: 'weapon' | 'bow' | 'relic';
  equippedWeapon: string;
  equippedShield: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  interactPrompt: string | null;
  activeBoss: { name: string; hp: number; maxHp: number; phase: number } | null;
  dungeonTrial: { name: string; hint: string; progress: string; timeLeft: number | null } | null;
  introActive: boolean;
  introShot: number;
  introTitleVisible: boolean;
  isBlocking: boolean;
  inWater: boolean;
  damageFlash: number;
  hitMarker: number;
}

export interface LostForestEngineCallbacks {
  onHudUpdate: (hud: ForestHudSnapshot) => void;
  onOpenChest: (def: ForestChestDef) => void;
  onCollectItem: (def: ForestCollectibleDef) => void;
  onInteractNpc: (def: ForestNpcDef) => void;
  onReadInscription: (def: ForestInscriptionDef) => void;
  onExitToJerez: () => void;
  onBossDefeated: (def: ForestEnemySpawnDef) => void;
  onEnemyKilled?: (def: ForestEnemySpawnDef) => void;
  onPlayerDied: () => void;
  onNotify: (text: string) => void;
  onStateMutated: (patch: Partial<LostForestSaveState>) => void;
  onSpiritDeerEncounter: () => void;
  onIntroFinished: () => void;
  onAltarOffering: () => void;
  onTrialCompleted: (dungeonId: string, variant: number) => void;
}

interface CircleCol {
  x: number;
  z: number;
  r: number;
  active?: () => boolean;
}

interface BoxCol {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  active?: () => boolean;
}

interface ActiveChest {
  def: ForestChestDef;
  lidPivot: THREE.Group;
  glowLight: THREE.PointLight | null;
  openProgress: number;
  opened: boolean;
}

interface ActiveCollectible {
  def: ForestCollectibleDef;
  mesh: THREE.Object3D;
  collected: boolean;
  baseY: number;
}

interface ActiveEnemy {
  def: ForestEnemySpawnDef;
  rig: EnemyRig;
  x: number;
  z: number;
  y: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  aiState: 'patrol' | 'chase' | 'windup' | 'recover';
  stateTimer: number;
  attackCooldown: number;
  hurtTimer: number;
  phase: number;
  patrolAngle: number;
  knockX: number;
  knockZ: number;
  deathTimer: number;
}

interface ActiveSwitch {
  id: string;
  label: string;
  x: number;
  z: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  activated: boolean;
  group: 'raices' | 'aguas' | 'niebla' | 'bridge';
  orderIndex?: number;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fromPlayer: boolean;
  damage: number;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

// Reusable scratch objects (Zero-GC render loop)
const _v3 = new THREE.Vector3();
const _color = new THREE.Color();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();

export class LostForestEngine {
  private container: HTMLElement;
  private callbacks: LostForestEngineCallbacks;
  private audio: LostForestAudio;
  private state: LostForestSaveState;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private staticWorldGroup = new THREE.Group();
  private camera: THREE.PerspectiveCamera;
  private textures: ForestTexturePack;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  private targetMaxPixelRatio: number;
  private currentPixelRatio: number;
  private smoothFrameMs = 16.6;
  private frameCounter = 0;
  private lastLoopPerfMs = performance.now();
  private lastPacedRenderAt = 0;
  private lastShadowSnapX = Number.POSITIVE_INFINITY;
  private lastShadowSnapZ = Number.POSITIVE_INFINITY;
  private unsubscribeGraphics?: () => void;
  private readonly _worldLighting = createWorldLightingState();
  private readonly _wlTop = new THREE.Color();
  private readonly _wlMid = new THREE.Color();
  private readonly _wlHori = new THREE.Color();
  private readonly _wlSun = new THREE.Color();
  private readonly _wlHemiSky = new THREE.Color();
  private readonly _wlHemiGnd = new THREE.Color();
  private readonly _baseTop = new THREE.Color(0x0b1f29);
  private readonly _baseMid = new THREE.Color(0x1b4540);
  private lastWorldLightApply = -999;

  private dungeonLightA!: THREE.PointLight;
  private dungeonLightB!: THREE.PointLight;
  private proximityChestLight!: THREE.PointLight;
  private proximityPortalLight!: THREE.PointLight;
  private fairyGlowLight: THREE.PointLight | null = null;

  private viewModels: ReturnType<typeof buildViewModels>;
  private chests: ActiveChest[] = [];
  private collectibles: ActiveCollectible[] = [];
  private enemies: ActiveEnemy[] = [];
  private npcs: { def: ForestNpcDef; head: THREE.Object3D; root: THREE.Object3D }[] = [];
  private switches: ActiveSwitch[] = [];
  private projectiles: ActiveProjectile[] = [];
  private particles: ActiveParticle[] = [];
  private particlePool: THREE.Mesh[] = [];
  private particleMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private circleCols: CircleCol[] = [];
  private boxCols: BoxCol[] = [];
  private wildlifeDeer: { group: THREE.Group; legs: THREE.Object3D[]; headPivot: THREE.Group; x: number; z: number; yaw: number; fleeTimer: number; homeX: number; homeZ: number; gaitPhase: number }[] = [];
  private birds: { group: THREE.Group; wingL: THREE.Object3D; wingR: THREE.Object3D; x: number; y: number; z: number; flying: boolean; vx: number; vz: number }[] = [];
  private butterflies: { group: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh; cx: number; cz: number; cy: number; phase: number; radius: number }[] = [];
  private spiritDeer: { group: THREE.Group; legs: THREE.Object3D[]; headPivot: THREE.Group; visibleAlpha: number } | null = null;
  private grassInst: THREE.InstancedMesh | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private fireflies!: THREE.Points;
  private sunbeams: THREE.Mesh[] = [];
  private waterfallMesh: THREE.Mesh | null = null;
  private waterfallMistSprites: THREE.Sprite[] = [];
  private puzzleBridge: THREE.Mesh | null = null;
  private illusionWall: THREE.Mesh | null = null;
  private sealedDoors: Record<string, THREE.Mesh> = {};
  private keyDoors: Record<string, THREE.Mesh> = {};
  private templeWaterMesh: THREE.Mesh | null = null;
  private waterPonds: THREE.Mesh[] = [];
  private heartTreeRig: AncientHeartTreeRig | null = null;
  private altarRig: AltarOfSealsRig | null = null;
  private treeSpeaking = false;
  private blinkTimer = 3.2;
  private altarCinematicTimer = 0;
  private altarCinematicPendingReward = false;
  private dungeonSeqIndex: Record<string, number> = { raices: 0, aguas: 0, niebla: 0 };
  private dungeonTimers: Record<string, number> = {};
  private playerInvulnTimer = 0;

  // Player state
  private px = 0;
  private py = 0;
  private pz = 86;
  private vy = 0;
  private vx = 0;
  private vz = 0;
  private yaw = 0;
  private pitch = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpGraceTimer = 0;
  private landingDip = 0;
  private crouching = false;
  private mobileSprint = false;
  private stamina = 100;
  private isBlocking = false;
  private dashTimer = 0;
  private dashDirX = 0;
  private dashDirZ = 0;
  private attackTimer = 0;
  private attackDuration = 0.24;
  private attackHeavy = false;
  private attackCooldown = 0;
  private comboStep = 0;
  private comboResetTimer = 0;
  private drawAnimTimer = 0;
  private hitStopTimer = 0;
  private shakeIntensity = 0;
  private hitFlash = 0;
  private damageFlash = 0;
  private stillSeconds = 0;
  private stepAccum = 0;
  private bobTime = 0;
  private currentRegion: LostForestRegionId = 'sendero';
  private paused = false;
  private disposed = false;
  private portalCooldown = 0;
  private relicPulseMesh: THREE.Mesh | null = null;
  private relicPulseTimer = 0;
  private introActive = false;
  private introElapsed = 0;
  private introTitleVisible = false;
  private frameId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private hudTimer = 0;
  private fogSaveTimer = 0;
  private nearestInteract: InteractTarget | null = null;

  // Input state
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private draggingLook = false;
  private mouseDownX = 0;
  private mouseDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private activeTouchId: number | null = null;
  private lastTouchMs = -10000;
  private lastPointerType: string = 'mouse';
  private pointerLockFailed = false;

  // Shared particle & arrow assets
  private particleGeo = new THREE.OctahedronGeometry(0.11, 0);
  private arrowGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5);
  private arrowMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

  constructor(
    container: HTMLElement,
    initialState: LostForestSaveState,
    audio: LostForestAudio,
    callbacks: LostForestEngineCallbacks,
  ) {
    this.container = container;
    this.state = { ...initialState };
    this.audio = audio;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.px = 0;
    this.pz = 86;
    this.yaw = 0;
    this.pitch = 0;
    this.py = forestTerrainHeight(this.px, this.pz);
    this.currentRegion = 'sendero';
    this.introActive = true;
    this.introElapsed = 0;
    this.introTitleVisible = false;

    this.targetMaxPixelRatio = computeTargetPixelRatio(this.isSoftwareGl);
    this.currentPixelRatio = this.targetMaxPixelRatio;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.add(this.staticWorldGroup);
    const regDef = LOST_FOREST_REGIONS[this.currentRegion];
    this.fog = new THREE.FogExp2(regDef.fogColor, regDef.fogDensity);
    this.scene.background = new THREE.Color(regDef.fogColor);
    this.scene.fog = this.fog;

    // Enchanted forest gradient sky dome blending zenith into atmospheric fog horizon
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x0b1f29) },
        uMid: { value: new THREE.Color(0x1b4540) },
        uHorizon: { value: new THREE.Color(regDef.fogColor) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.36, h));
          col = mix(col, uTop, smoothstep(0.32, 0.92, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(215, 24, 16), this.skyMat);
    this.scene.add(skyDome);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      68,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.15,
      240,
    );
    this.viewModels = buildViewModels();
    this.camera.add(this.viewModels.root);
    this.scene.add(this.camera);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);
    this.textures = createForestTexturePack(maxAniso);

    // Three-point warm/cool enchanted woodland lighting + pooled dynamic PointLights (keeps shader uniform count low)
    this.hemiLight = new THREE.HemisphereLight(0x98d8c8, 0x2a3322, 0.92);
    this.scene.add(this.hemiLight);

    this.dungeonLightA = new THREE.PointLight(0xa3e635, 0, 48, 1.4);
    this.dungeonLightB = new THREE.PointLight(0x84cc16, 0, 48, 1.4);
    this.proximityChestLight = new THREE.PointLight(0xfde047, 0, 12, 1.8);
    this.proximityPortalLight = new THREE.PointLight(0x38bdf8, 0, 26, 1.5);
    this.scene.add(this.dungeonLightA, this.dungeonLightB, this.proximityChestLight, this.proximityPortalLight);

    this.sunLight = new THREE.DirectionalLight(0xffe6b3, 1.85);
    this.sunLight.position.set(42, 68, 38);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 180;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.buildOverworld();
    this.buildDungeonsAndBossArena();
    this.buildInteractiveEntities();
    this.buildWildlife();
    freezeStaticHierarchy(this.staticWorldGroup);
    this.syncEquippedVisuals();

    this.unsubscribeGraphics = subscribeGraphicsSettings(() => {
      this.targetMaxPixelRatio = computeTargetPixelRatio(this.isSoftwareGl);
      this.currentPixelRatio = this.targetMaxPixelRatio;
      this.renderer.setPixelRatio(this.currentPixelRatio);
      this.onResize();
    });

    this.bindEvents();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.audio.start();
    this.audio.setRegion(this.currentRegion, 0);
    this.loop();
  }

  private buildOverworld() {
    const barkMat = new THREE.MeshStandardMaterial({
      map: this.textures.barkMap,
      normalMap: this.textures.barkNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      color: 0x5c4734,
      roughness: 0.92,
    });
    const darkBarkMat = new THREE.MeshStandardMaterial({
      map: this.textures.barkMap,
      normalMap: this.textures.barkNormal,
      color: 0x3b2d22,
      roughness: 0.94,
    });
    // Alpha-cutout jagged woodland leaf spray card material (NO polyhedron blobs!)
    const leafCardMat = new THREE.MeshStandardMaterial({
      map: this.textures.leafSprayMap,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.02,
    });
    const fairyLeafCardMat = new THREE.MeshStandardMaterial({
      map: this.textures.leafSprayMap,
      color: 0x7ef0d0,
      emissive: 0x115e59,
      emissiveIntensity: 0.35,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.68,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.textures.stoneMap,
      normalMap: this.textures.stoneNormal,
      roughnessMap: this.textures.stoneRough,
      roughness: 0.88,
    });
    const mossBoulderMat = new THREE.MeshStandardMaterial({
      map: this.textures.stoneMap,
      normalMap: this.textures.stoneNormal,
      color: 0x76826d,
      roughness: 0.92,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodMap,
      roughness: 0.86,
    });
    const goldenGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    });

    // 1) High-resolution undulating woodland terrain with normal + roughness maps & biome vertex tinting
    const geo = new THREE.PlaneGeometry(240, 240, 128, 128);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = forestTerrainHeight(x, z);
      pos.setY(i, h);
      const reg = detectForestRegion(x, z);
      const isTrail = Math.abs(x + Math.sin(z * 0.08) * 2.2) < 4.8 && z > 8 && z < 98;
      if (isTrail) {
        _color.setHex(0x8a6d48);
      } else if (reg === 'hadas') {
        _color.setHex(0x4b947a);
      } else if (reg === 'pantano') {
        _color.setHex(0x3a4a30);
      } else if (reg === 'ruinas') {
        _color.setHex(0x6d7060);
      } else if (reg === 'corazon') {
        _color.setHex(0x5d8d4a);
      } else {
        _color.setHex(0x416438);
      }
      // Subtle organic micro-variation + rock tint on slopes
      const n = Math.sin(x * 0.27) * Math.cos(z * 0.23) * 0.08;
      _color.offsetHSL(0, 0, n);
      if (h > 4.2) _color.lerp(new THREE.Color(0x5b6156), 0.52);
      // Dark wet soil near water ponds
      for (const wz of FOREST_WATER_ZONES) {
        const d = Math.hypot(x - wz.x, z - wz.z);
        if (d < wz.radius + 3.8 && d > wz.radius - 1) {
          _color.lerp(new THREE.Color(0x2a241c), 0.58);
        }
      }
      cols[i * 3] = _color.r;
      cols[i * 3 + 1] = _color.g;
      cols[i * 3 + 2] = _color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.textures.groundMap,
      normalMap: this.textures.groundNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.textures.groundRough,
      vertexColors: true,
      roughness: 0.94,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.staticWorldGroup.add(terrain);

    // 2) Exit mossy ashlar archway at south edge (0, 96) leading back to Jerez
    const exitArch = new THREE.Group();
    exitArch.position.set(0, forestTerrainHeight(0, 96), 96);
    for (const sx of [-4.4, 4.4]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 2.4), stoneMat);
      base.position.set(sx, 0.55, 0);
      exitArch.add(base);
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.75, 7.6, 1.85), stoneMat);
      pil.position.set(sx, 4.6, 0);
      pil.castShadow = true;
      exitArch.add(pil);
    }
    for (let i = 0; i < 11; i++) {
      const t = (i / 10 - 0.5) * 2;
      const ax = t * 4.4;
      const ay = 8.4 + (1 - Math.abs(t) ** 1.4) * 3.1;
      const v = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.35, 1.95), stoneMat);
      v.position.set(ax, ay, 0);
      v.rotation.z = -t * 0.48;
      exitArch.add(v);
    }
    this.staticWorldGroup.add(exitArch);

    // 3) Monumental Ancient Heart Tree (Aurelio) with expressive sculpted Deku-inspired face
    this.heartTreeRig = buildAncientHeartTree3D(barkMat, goldenGlowMat, leafCardMat);
    this.heartTreeRig.group.position.set(0, forestTerrainHeight(0, -24), -24);
    this.scene.add(this.heartTreeRig.group);
    this.circleCols.push({ x: 0, z: -24, r: 5.2 });

    // 3b) Monumental Altar of the Three Seals right along the starting trail (Sendero de los Susurros)
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: 0x92400e,
      emissiveIntensity: 0.25,
      metalness: 0.88,
      roughness: 0.22,
    });
    this.altarRig = buildAltarOfSeals3D(stoneMat, goldMat);
    this.altarRig.group.position.set(ALTAR_SELLOS_SPOT.x, forestTerrainHeight(ALTAR_SELLOS_SPOT.x, ALTAR_SELLOS_SPOT.z), ALTAR_SELLOS_SPOT.z);
    this.scene.add(this.altarRig.group);
    this.circleCols.push({ x: ALTAR_SELLOS_SPOT.x, z: ALTAR_SELLOS_SPOT.z, r: 2.35 });

    // Helper deterministic RNG
    const seedRng = (s: number) => {
      const x = Math.sin(s * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    // 4) Dense Sculpted Instanced Woodland Trees (curved tapered Lathe trunk + 4 crossed alpha-cutout leaf spray planes!)
    const treeCount = 215;
    const tPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const flare = t < 0.25 ? Math.pow((0.25 - t) / 0.25, 2.0) * 0.48 : 0;
      tPts.push(new THREE.Vector2(Math.max(0.14, THREE.MathUtils.lerp(0.62, 0.22, t) + flare), t * 11.2));
    }
    const trunkGeo = new THREE.LatheGeometry(tPts, 9);
    const tp = trunkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      const py = tp.getY(i);
      const u = py / 11.2;
      tp.setX(i, tp.getX(i) + Math.sin(u * Math.PI) * 0.42 * u);
    }
    trunkGeo.computeVertexNormals();

    const sprayGeoA = new THREE.PlaneGeometry(7.2, 6.2);
    sprayGeoA.translate(0, 10.6, 0);
    const trunksInst = new THREE.InstancedMesh(trunkGeo, barkMat, treeCount);
    const spraysPerTree = 5;
    const spraysInst = new THREE.InstancedMesh(sprayGeoA, leafCardMat, treeCount * spraysPerTree);
    trunksInst.castShadow = !this.isSoftwareGl;
    trunksInst.receiveShadow = true;
    spraysInst.castShadow = !this.isSoftwareGl;

    let placed = 0;
    let spIdx = 0;
    const treePositions: { x: number; z: number; sc: number }[] = [];
    for (let i = 0; i < 680 && placed < treeCount; i++) {
      const angle = seedRng(i * 3) * Math.PI * 2;
      const rad = 18 + seedRng(i * 3 + 1) * 86;
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (Math.abs(x + Math.sin(z * 0.08) * 2.2) < 9.2 && z > 10) continue;
      if (Math.hypot(x, z + 24) < 20) continue;
      if (Math.hypot(x - 56, z - 14) < 18) continue;
      if (Math.hypot(x - 58, z + 64) < 18) continue;
      if (Math.hypot(x + 58, z + 64) < 14) continue;
      if (FOREST_CHESTS.some((c) => Math.hypot(c.x - x, c.z - z) < 4.8)) continue;
      if (FOREST_PORTALS.some((p) => p.fromRegion !== 'dungeon_raices' && Math.hypot(p.x - x, p.z - z) < 6.5)) continue;
      if (FOREST_NPCS.some((n) => Math.hypot(n.x - x, n.z - z) < 5.5)) continue;

      const sc = 0.8 + seedRng(i * 3 + 2) * 1.15;
      const h = forestTerrainHeight(x, z);
      const yaw = seedRng(i * 7) * Math.PI * 2;
      _quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      _scale.set(sc, sc * (0.88 + seedRng(i * 5) * 0.36), sc);
      _mat4.compose(_v3.set(x, h - 0.18, z), _quat, _scale);
      trunksInst.setMatrixAt(placed, _mat4);

      const shade = 0.72 + seedRng(i * 11) * 0.5;
      const hueShift = (seedRng(i * 13) - 0.5) * 0.06;
      for (let k = 0; k < spraysPerTree; k++) {
        const ka = (k / spraysPerTree) * Math.PI * 2 + yaw;
        const tilt = k === 0 ? Math.PI * 0.44 : (seedRng(i * 17 + k) - 0.5) * 0.65;
        const q2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ka, (seedRng(i * 19 + k) - 0.5) * 0.4));
        const ox = Math.cos(ka) * (k === 0 ? 0 : 1.55 * sc);
        const oz = Math.sin(ka) * (k === 0 ? 0 : 1.55 * sc);
        const oy = h - 0.18 + (k === 0 ? 0.55 : -0.65 + (k % 2) * 0.85) * sc;
        _scale.set(sc * (0.82 + (k % 2) * 0.25), sc * (0.76 + (k % 3) * 0.14), sc);
        _mat4.compose(_v3.set(x + ox, oy, z + oz), q2, _scale);
        spraysInst.setMatrixAt(spIdx, _mat4);
        spraysInst.setColorAt(spIdx, _color.setHSL(0.28 + hueShift, 0.38, 0.38 * shade));
        spIdx++;
      }

      if (Math.abs(x) < 96 && Math.abs(z) < 96) {
        this.circleCols.push({ x, z, r: 0.68 * sc });
      }
      treePositions.push({ x, z, sc });
      placed++;
    }
    trunksInst.count = placed;
    spraysInst.count = spIdx;
    trunksInst.computeBoundingSphere();
    spraysInst.computeBoundingSphere();
    this.staticWorldGroup.add(trunksInst, spraysInst);

    // 5) Hero colossal ancient trees in Bosque de los Gigantes & Claro de las Hadas
    const giantSpots: [number, number, number, 'oak' | 'pine' | 'elder'][] = [
      [-46, 26, 1.75, 'elder'],
      [-62, 6, 1.55, 'oak'],
      [-76, 18, 1.85, 'pine'],
      [-36, -6, 1.48, 'oak'],
      [-24, 58, 1.25, 'pine'],
      [26, 52, 1.22, 'oak'],
    ];
    for (const [gx, gz, gs, variant] of giantSpots) {
      const gt = buildHeroTree3D(darkBarkMat, leafCardMat, gs, variant);
      gt.position.set(gx, forestTerrainHeight(gx, gz) - 0.18, gz);
      this.staticWorldGroup.add(gt);
      this.circleCols.push({ x: gx, z: gz, r: 1.3 * gs });
    }

    // 6) Dense Living Undergrowth: Grass tufts, Ferns, Sculpted Mossy Boulders, Spotted Mushrooms & Fallen Logs
    const grassCount = this.isSoftwareGl ? 380 : 920;
    const grassGeo = new THREE.PlaneGeometry(1.15, 0.85);
    grassGeo.translate(0, 0.38, 0);
    const grassMat = new THREE.MeshStandardMaterial({
      map: this.textures.grassBladeMap,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.86,
    });
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    let gPlaced = 0;
    for (let i = 0; i < grassCount * 1.4 && gPlaced < grassCount; i++) {
      const x = (seedRng(i * 23 + 9) - 0.5) * 184;
      const z = (seedRng(i * 29 + 3) - 0.5) * 184;
      if (Math.abs(x + Math.sin(z * 0.08) * 2.2) < 3.6 && z > 10) continue;
      if (FOREST_WATER_ZONES.some((wz) => Math.hypot(x - wz.x, z - wz.z) < wz.radius + 0.6)) continue;
      const sc = 0.72 + seedRng(i * 31) * 0.95;
      _quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), seedRng(i * 37) * Math.PI * 2);
      _scale.set(sc, sc, sc);
      _mat4.compose(_v3.set(x, forestTerrainHeight(x, z) - 0.06, z), _quat, _scale);
      grassInst.setMatrixAt(gPlaced, _mat4);
      grassInst.setColorAt(gPlaced, _color.setHSL(0.27 + (seedRng(i * 41) - 0.5) * 0.08, 0.42, 0.38 + seedRng(i * 43) * 0.22));
      gPlaced++;
    }
    grassInst.count = gPlaced;
    grassInst.computeBoundingSphere();
    this.grassInst = grassInst;
    this.scene.add(grassInst);

    // Instanced arching woodland ferns
    const fernCount = this.isSoftwareGl ? 95 : 220;
    const fernGeo = new THREE.PlaneGeometry(1.4, 1.35);
    fernGeo.rotateX(-0.55);
    fernGeo.translate(0, 0.45, 0.35);
    const fernMat = new THREE.MeshStandardMaterial({
      map: this.textures.fernMap,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.8,
    });
    const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernCount * 3);
    let fIdx = 0;
    for (let i = 0; i < fernCount; i++) {
      const fx = (seedRng(i * 53 + 11) - 0.5) * 165;
      const fz = (seedRng(i * 59 + 5) - 0.5) * 165;
      if (Math.abs(fx + Math.sin(fz * 0.08) * 2.2) < 4.4 && fz > 10) continue;
      if (FOREST_WATER_ZONES.some((wz) => Math.hypot(fx - wz.x, fz - wz.z) < wz.radius + 1.0)) continue;
      const fy = forestTerrainHeight(fx, fz);
      const fs = 0.72 + seedRng(i * 61) * 0.65;
      for (let k = 0; k < 3; k++) {
        _quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (k / 3) * Math.PI * 2 + seedRng(i * 67) * 0.8);
        _scale.set(fs, fs, fs);
        _mat4.compose(_v3.set(fx, fy - 0.04, fz), _quat, _scale);
        fernInst.setMatrixAt(fIdx++, _mat4);
      }
    }
    fernInst.count = fIdx;
    fernInst.computeBoundingSphere();
    this.staticWorldGroup.add(fernInst);

    // Sculpted natural irregular mossy boulders embedded in terrain
    const rockGeoA = buildSculptedRockGeo(3, 1.35, 0.68);
    const rockCount = 72;
    const rockInst = new THREE.InstancedMesh(rockGeoA, mossBoulderMat, rockCount);
    rockInst.castShadow = !this.isSoftwareGl;
    rockInst.receiveShadow = true;
    let rPlaced = 0;
    for (let i = 0; i < 160 && rPlaced < rockCount; i++) {
      const rx = (seedRng(i * 71 + 2) - 0.5) * 172;
      const rz = (seedRng(i * 73 + 7) - 0.5) * 172;
      if (Math.abs(rx + Math.sin(rz * 0.08) * 2.2) < 6.0 && rz > 10) continue;
      if (Math.hypot(rx, rz + 24) < 16) continue;
      if (FOREST_WATER_ZONES.some((wz) => Math.hypot(rx - wz.x, rz - wz.z) < wz.radius + 0.5)) continue;
      const rs = 0.55 + seedRng(i * 79) * 1.45;
      _quat.setFromEuler(new THREE.Euler(0, seedRng(i * 83) * Math.PI * 2, (seedRng(i * 89) - 0.5) * 0.25));
      _scale.set(rs * (0.85 + seedRng(i * 97) * 0.45), rs * (0.65 + seedRng(i * 101) * 0.45), rs);
      _mat4.compose(_v3.set(rx, forestTerrainHeight(rx, rz) - 0.15 * rs, rz), _quat, _scale);
      rockInst.setMatrixAt(rPlaced++, _mat4);
      if (rs > 1.05) this.circleCols.push({ x: rx, z: rz, r: rs * 1.0 });
    }
    rockInst.count = rPlaced;
    rockInst.computeBoundingSphere();
    this.staticWorldGroup.add(rockInst);

    // Sculpted woodland spotted mushrooms & glowing flora near roots
    const capPts = [new THREE.Vector2(0.01, 0.3), new THREE.Vector2(0.24, 0.24), new THREE.Vector2(0.38, 0.04), new THREE.Vector2(0.12, 0.02)];
    const mushCapGeo = new THREE.LatheGeometry(capPts, 10);
    const mushStemGeo = new THREE.CylinderGeometry(0.06, 0.09, 0.36, 7);
    const mushCapMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.22, roughness: 0.65 });
    const mushGlowMat = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 0.85, roughness: 0.4 });
    const mushStemMat = new THREE.MeshStandardMaterial({ color: 0xe7dfd1, roughness: 0.88 });
    for (let i = 0; i < Math.min(34, treePositions.length); i++) {
      const tp2 = treePositions[i * 4 % treePositions.length];
      const ang = seedRng(i * 107) * Math.PI * 2;
      const mx = tp2.x + Math.cos(ang) * (1.2 + seedRng(i * 109) * 1.2);
      const mz = tp2.z + Math.sin(ang) * (1.2 + seedRng(i * 109) * 1.2);
      const my = forestTerrainHeight(mx, mz);
      const reg = detectForestRegion(mx, mz);
      const stem = new THREE.Mesh(mushStemGeo, mushStemMat);
      stem.position.set(mx, my + 0.16, mz);
      const cap = new THREE.Mesh(mushCapGeo, reg === 'pantano' || reg === 'hadas' ? mushGlowMat : mushCapMat);
      cap.position.set(mx, my + 0.3, mz);
      const ms = 0.7 + seedRng(i * 113) * 0.9;
      cap.scale.setScalar(ms);
      stem.scale.setScalar(ms);
      this.staticWorldGroup.add(stem, cap);
    }

    // 7) Fairy Pond + Sculpted Stratified Waterfall Cliff + Animated Mist Curtain
    for (const wz of FOREST_WATER_ZONES) {
      if (wz.id === 'temple-pool') continue;
      const wGeo = new THREE.CircleGeometry(wz.radius, 42);
      wGeo.rotateX(-Math.PI / 2);
      const wMat = new THREE.MeshPhysicalMaterial({
        map: this.textures.waterMap,
        color: wz.tint,
        transparent: true,
        opacity: wz.deep ? 0.78 : 0.68,
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
      });
      const wm = new THREE.Mesh(wGeo, wMat);
      wm.position.set(wz.x, wz.level, wz.z);
      wm.receiveShadow = true;
      this.waterPonds.push(wm);
      this.staticWorldGroup.add(wm);
    }

    // Sculpted rock cliff formation behind waterfall (NO BoxGeometry!)
    const cliffRockGeo = buildSculptedRockGeo(99, 6.2, 1.35);
    for (let i = 0; i < 4; i++) {
      const cr = new THREE.Mesh(cliffRockGeo, mossBoulderMat);
      cr.position.set(88 + (i % 2) * 3.5, 4.5 + (i === 1 ? 2.5 : 0), 4 + i * 6.5);
      cr.scale.set(1.1 + (i % 2) * 0.3, 1.05 + (i % 3) * 0.2, 0.9 + (i % 2) * 0.25);
      cr.rotation.y = i * 1.1;
      this.staticWorldGroup.add(cr);
    }
    const wfGeo = new THREE.PlaneGeometry(7.2, 12.2);
    const wfMat = new THREE.MeshBasicMaterial({
      map: this.textures.waterMap,
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.waterfallMesh = new THREE.Mesh(wfGeo, wfMat);
    this.waterfallMesh.position.set(82.2, 5.4, 14);
    this.waterfallMesh.rotation.y = Math.PI / 2;
    this.staticWorldGroup.add(this.waterfallMesh);

    // Rising mist foam sprites at base of waterfall
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.textures.mistMap, transparent: true, opacity: 0.58, depthWrite: false }),
      );
      sp.position.set(81.4 + (Math.random() - 0.5) * 1.8, 0.8 + i * 0.45, 11 + i * 1.5);
      sp.scale.set(5.5, 3.2, 1);
      this.scene.add(sp);
      this.waterfallMistSprites.push(sp);
    }

    const fairyGlow = new THREE.PointLight(0x67e8f9, 3.2, 32, 1.4);
    fairyGlow.position.set(56, 4.5, 14);
    this.fairyGlowLight = fairyGlow;
    this.scene.add(fairyGlow);
    for (const [fx, fz] of [[42, 20], [68, 24], [64, -2]] as [number, number][]) {
      const ft = buildHeroTree3D(barkMat, fairyLeafCardMat, 0.98, 'elder');
      ft.position.set(fx, forestTerrainHeight(fx, fz), fz);
      this.staticWorldGroup.add(ft);
    }

    // 8) Forgotten Ruins: carved fluted broken columns & mossy stone ring
    const ruinBase = forestTerrainHeight(58, -64);
    const ruinRing = new THREE.Mesh(new THREE.CylinderGeometry(16, 17, 0.45, 28), stoneMat);
    ruinRing.position.set(58, ruinBase + 0.05, -64);
    ruinRing.receiveShadow = true;
    this.staticWorldGroup.add(ruinRing);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      if (Math.abs(a - Math.PI / 2) < 0.35) continue;
      const colH = 3.4 + (i % 3) * 2.5;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, colH, 12), stoneMat);
      const cx = 58 + Math.cos(a) * 14.5;
      const cz = -64 + Math.sin(a) * 14.5;
      col.position.set(cx, ruinBase + colH * 0.5, cz);
      col.castShadow = true;
      this.staticWorldGroup.add(col);
      this.circleCols.push({ x: cx, z: cz, r: 0.9 });
    }

    // 9) Volumetric Golden Sunbeam God-Rays slanting down through canopy clearings
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamSpots: [number, number, number][] = [
      [0, 62, 5.5],
      [0, 34, 6.2],
      [0, -14, 9.5],
      [54, 14, 7.2],
      [-48, 22, 6.5],
      [56, -64, 6.8],
    ];
    for (const [bx, bz, rad] of beamSpots) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, 34, 14, 1, true), beamMat);
      cone.position.set(bx + 4, forestTerrainHeight(bx, bz) + 15, bz + 2);
      cone.rotation.z = -0.24;
      cone.rotation.x = 0.12;
      this.staticWorldGroup.add(cone);
      this.sunbeams.push(cone);
    }

    // 10) Overworld Wooden Bridge raised by puzzle switch
    this.puzzleBridge = new THREE.Mesh(new THREE.BoxGeometry(8, 0.45, 3.8), woodMat);
    const bridgeSolved = this.state.solvedPuzzles.includes('sw_bridge');
    this.puzzleBridge.position.set(-22, bridgeSolved ? 0.3 : -2.6, -42);
    this.scene.add(this.puzzleBridge);

    // 11) Soft glowing radial-sprite fireflies & enchanted spores
    const ffCount = this.isSoftwareGl ? 95 : 220;
    const ffPos = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      const fx = (Math.random() - 0.5) * 180;
      const fz = (Math.random() - 0.5) * 180;
      ffPos[i * 3] = fx;
      ffPos[i * 3 + 1] = forestTerrainHeight(fx, fz) + 0.9 + Math.random() * 5.8;
      ffPos[i * 3 + 2] = fz;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    this.fireflies = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({
        map: this.textures.softGlowMap,
        color: 0xd9f99d,
        size: 0.72,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scene.add(this.fireflies);
  }

  private buildRoomBox(cx: number, cz: number, w: number, d: number, h: number, floorMat: THREE.Material, wallMat: THREE.Material) {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), floorMat);
    floor.position.set(cx, -0.25, cz);
    floor.receiveShadow = true;
    this.staticWorldGroup.add(floor);
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), wallMat);
    ceil.position.set(cx, h + 0.25, cz);
    this.staticWorldGroup.add(ceil);

    // North, South, West, East perimeter walls
    const walls: [number, number, number, number][] = [
      [cx, cz - d / 2, w, 1.2],
      [cx, cz + d / 2, w, 1.2],
      [cx - w / 2, cz, 1.2, d],
      [cx + w / 2, cz, 1.2, d],
    ];
    for (const [wx, wz, bw, bd] of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, h, bd), wallMat);
      m.position.set(wx, h / 2, wz);
      this.staticWorldGroup.add(m);
      this.boxCols.push({ minX: wx - bw / 2, maxX: wx + bw / 2, minZ: wz - bd / 2, maxZ: wz + bd / 2 });
    }
  }

  private addSwitch(
    id: string,
    label: string,
    x: number,
    z: number,
    group: ActiveSwitch['group'],
    hexColor: number,
    orderIndex?: number,
  ) {
    const already = this.state.solvedPuzzles.includes(id);
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, normalMap: this.textures.stoneNormal, roughness: 0.9 });
    const baseY = forestTerrainHeight(x, z);
    const mat = new THREE.MeshStandardMaterial({
      color: already ? 0x4ade80 : hexColor,
      emissive: already ? 0x22c55e : hexColor,
      emissiveIntensity: already ? 1.4 : 0.65,
      roughness: 0.28,
      metalness: 0.45,
    });
    const { group: ped, orb } = buildPuzzlePedestal3D(stoneMat, mat, already);
    ped.position.set(x, baseY, z);
    // For sequence puzzles, slightly vary pedestal height so order 1 -> 2 -> 3 is visually readable!
    if (orderIndex !== undefined) {
      ped.scale.set(1, 0.85 + orderIndex * 0.28, 1);
    }
    this.scene.add(ped);
    this.switches.push({ id, label, x, z, mesh: orb, mat, activated: already, group, orderIndex });
    this.circleCols.push({ x, z, r: 0.85 });
  }

  private addInteriorWall(x: number, z: number, w: number, d: number, h: number, mat: THREE.Material) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    this.staticWorldGroup.add(m);
    this.boxCols.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }

  /** Builds 3 distinct structural puzzle layouts per dungeon: 0=Maze, 1=Rune Sequence 1->2->3, 2=Platforms+Clock */
  private buildDungeonPuzzleLayout(
    dungeonId: 'dungeon_raices' | 'dungeon_aguas' | 'dungeon_niebla',
    group: 'raices' | 'aguas' | 'niebla',
    cx: number,
    cz: number,
    wallMat: THREE.Material,
    accentHex: number,
  ) {
    const variant = ((this.state.dungeonVariants?.[dungeonId] ?? 0) % 3 + 3) % 3;
    const prefix = `sw_${group}`;
    if (variant === 0) {
      // Variant 0: Branching Stone Corridor Labyrinth (guaranteed solvable side paths!)
      this.addInteriorWall(cx - 10, cz + 14, 1.4, 16, 6.2, wallMat);
      this.addInteriorWall(cx + 10, cz + 14, 1.4, 16, 6.2, wallMat);
      this.addInteriorWall(cx, cz + 16, 10, 1.4, 6.2, wallMat);
      this.addInteriorWall(cx - 16, cz + 6, 10, 1.4, 6.2, wallMat);
      this.addInteriorWall(cx + 16, cz + 6, 10, 1.4, 6.2, wallMat);
      this.addSwitch(`${prefix}_1`, 'Sello del Pasillo Oeste', cx - 19, cz + 19, group, accentHex);
      this.addSwitch(`${prefix}_2`, 'Sello del Pasillo Este', cx + 19, cz + 19, group, accentHex);
    } else if (variant === 1) {
      // Variant 1: Observation Sequence Puzzle (activate 1 -> 2 -> 3 in order indicated by height & glow!)
      const seqColors = [0x4ade80, 0xfbbf24, 0xf43f5e];
      this.addInteriorWall(cx - 7, cz + 14, 2.2, 2.2, 7.0, wallMat);
      this.addInteriorWall(cx + 7, cz + 14, 2.2, 2.2, 7.0, wallMat);
      this.addSwitch(`${prefix}_1`, 'Runa I (Baja)', cx - 15, cz + 16, group, seqColors[0], 0);
      this.addSwitch(`${prefix}_2`, 'Runa II (Media)', cx, cz + 20, group, seqColors[1], 1);
      this.addSwitch(`${prefix}_3`, 'Runa III (Alta)', cx + 15, cz + 16, group, seqColors[2], 2);
    } else {
      // Variant 2: Timed Stepping-Stone Platforms + Dual Rune Gauntlet
      const platMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, emissive: accentHex, emissiveIntensity: 0.22, roughness: 0.65 });
      const spots: [number, number, number][] = [
        [cx - 14, cz + 18, 0.55],
        [cx - 8, cz + 12, 0.85],
        [cx, cz + 15, 0.55],
        [cx + 8, cz + 12, 0.85],
        [cx + 14, cz + 18, 0.55],
      ];
      for (const [px, pz, py] of spots) {
        const plat = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.6, py, 10), platMat);
        plat.position.set(px, py / 2, pz);
        plat.receiveShadow = true;
        this.staticWorldGroup.add(plat);
      }
      this.addSwitch(`${prefix}_1`, 'Runa Crono Oeste', cx - 14, cz + 18, group, accentHex);
      this.addSwitch(`${prefix}_2`, 'Runa Crono Este', cx + 14, cz + 18, group, accentHex);
    }
  }

  private buildDungeonsAndBossArena() {
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, normalMap: this.textures.stoneNormal, roughness: 0.9 });
    const rootWallMat = new THREE.MeshStandardMaterial({ map: this.textures.barkMap, color: 0x3b3528, roughness: 0.95 });
    const waterWallMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, color: 0x2a4f5e, roughness: 0.7 });
    const mistWallMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, color: 0x3b3052, roughness: 0.85 });
    const bossWallMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, color: 0x261a2d, roughness: 0.82 });

    // Overworld switch to raise the swamp wooden bridge
    this.addSwitch('sw_bridge', 'Runa del Puente', -16, -34, 'bridge', 0xf59e0b);

    // --- DUNGEON I: Santuario de las Raíces (-240, 0) ---
    this.buildRoomBox(-240, 0, 56, 76, 10, stoneMat, rootWallMat);
    this.buildDungeonPuzzleLayout('dungeon_raices', 'raices', -240, 0, rootWallMat, 0xa3e635);
    const d1Solved = this.state.solvedPuzzles.includes('door_raices');
    const door1 = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 1.4), new THREE.MeshStandardMaterial({ map: this.textures.runeMap, emissive: 0x4d7c0f, emissiveIntensity: 0.5 }));
    door1.position.set(-240, d1Solved ? -6 : 4, -4);
    door1.visible = !d1Solved;
    this.sealedDoors.raices = door1;
    this.scene.add(door1);
    // Visible flanking divider walls + archway lintel so there are ZERO invisible walls beside the rune gate
    this.addInteriorWall(-256.5, -4, 23, 2, 10, rootWallMat);
    this.addInteriorWall(-223.5, -4, 23, 2, 10, rootWallMat);
    const lintel1 = new THREE.Mesh(new THREE.BoxGeometry(12, 2.2, 2.2), rootWallMat);
    lintel1.position.set(-240, 9, -4);
    this.staticWorldGroup.add(lintel1);
    this.boxCols.push({ minX: -245, maxX: -235, minZ: -5, maxZ: -3, active: () => !this.state.solvedPuzzles.includes('door_raices') });

    // --- DUNGEON II: Templo de las Aguas (+240, 0) ---
    this.buildRoomBox(240, 0, 56, 76, 10, stoneMat, waterWallMat);
    const waterSolved = this.state.solvedPuzzles.includes('door_aguas');
    const tw = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 42),
      new THREE.MeshPhysicalMaterial({ color: 0x1e8bb8, transparent: true, opacity: 0.72, roughness: 0.1 }),
    );
    tw.rotation.x = -Math.PI / 2;
    tw.position.set(240, waterSolved ? -0.42 : 0.35, -10);
    this.templeWaterMesh = tw;
    this.scene.add(tw);
    this.buildDungeonPuzzleLayout('dungeon_aguas', 'aguas', 240, 0, waterWallMat, 0x38bdf8);
    const d2Solved = this.state.solvedPuzzles.includes('door_aguas');
    const door2 = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 1.4), new THREE.MeshStandardMaterial({ map: this.textures.runeMap, emissive: 0x0369a1, emissiveIntensity: 0.55 }));
    door2.position.set(240, d2Solved ? -6 : 4, -4);
    door2.visible = !d2Solved;
    this.sealedDoors.aguas = door2;
    this.scene.add(door2);
    this.addInteriorWall(223.5, -4, 23, 2, 10, waterWallMat);
    this.addInteriorWall(256.5, -4, 23, 2, 10, waterWallMat);
    const lintel2 = new THREE.Mesh(new THREE.BoxGeometry(12, 2.2, 2.2), waterWallMat);
    lintel2.position.set(240, 9, -4);
    this.staticWorldGroup.add(lintel2);
    this.boxCols.push({ minX: 235, maxX: 245, minZ: -5, maxZ: -3, active: () => !this.state.solvedPuzzles.includes('door_aguas') });

    // --- DUNGEON III: Santuario de la Niebla (0, -250) ---
    this.buildRoomBox(0, -250, 56, 76, 10, stoneMat, mistWallMat);
    this.buildDungeonPuzzleLayout('dungeon_niebla', 'niebla', 0, -250, mistWallMat, 0xc084fc);
    // Illusion wall hiding the key chest alcove at (-18, -242)
    const illSolved = this.state.solvedPuzzles.includes('illusion_niebla');
    const illWall = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 8, 12),
      new THREE.MeshStandardMaterial({ map: this.textures.stoneMap, color: 0x4b3f66, transparent: true, opacity: illSolved ? 0 : 0.92 }),
    );
    illWall.position.set(-12, illSolved ? -6 : 4, -242);
    illWall.visible = !illSolved;
    this.illusionWall = illWall;
    this.scene.add(illWall);
    const d3Solved = this.state.solvedPuzzles.includes('door_niebla');
    const door3 = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 1.4), new THREE.MeshStandardMaterial({ map: this.textures.runeMap, emissive: 0x6b21a8, emissiveIntensity: 0.6 }));
    door3.position.set(0, d3Solved ? -6 : 4, -256);
    door3.visible = !d3Solved;
    this.sealedDoors.niebla = door3;
    this.scene.add(door3);
    this.addInteriorWall(-16.5, -256, 23, 2, 10, mistWallMat);
    this.addInteriorWall(16.5, -256, 23, 2, 10, mistWallMat);
    const lintel3 = new THREE.Mesh(new THREE.BoxGeometry(12, 2.2, 2.2), mistWallMat);
    lintel3.position.set(0, 9, -256);
    this.staticWorldGroup.add(lintel3);
    this.boxCols.push({ minX: -5, maxX: 5, minZ: -257, maxZ: -255, active: () => !this.state.solvedPuzzles.includes('door_niebla') });

    // --- FINAL BOSS ARENA: La Cámara del Corazón (0, -470) ---
    this.buildRoomBox(0, -470, 68, 72, 16, stoneMat, bossWallMat);
    // Floating ceremonial root pillars around arena
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 16, 8), rootWallMat);
      pil.position.set(Math.cos(a) * 24, 8, -470 + Math.sin(a) * 24);
      this.staticWorldGroup.add(pil);
      this.circleCols.push({ x: Math.cos(a) * 24, z: -470 + Math.sin(a) * 24, r: 1.55 });
    }
  }

  private buildInteractiveEntities() {
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodMap, roughness: 0.85 });

    // 1) Interactive 3D Chests (unpooled light: handled by single proximityChestLight)
    for (const def of FOREST_CHESTS) {
      const opened = this.state.openedChests.includes(def.id);
      const chest = buildForestChest3D(def.rarity, woodMat, opened, false);
      const h = forestTerrainHeight(def.x, def.z) + (def.yOffset ?? 0);
      chest.group.position.set(def.x, h, def.z);
      chest.group.rotation.y = def.yaw ?? 0;
      this.scene.add(chest.group);
      this.chests.push({
        def,
        lidPivot: chest.lidPivot,
        glowLight: chest.glowLight,
        openProgress: opened ? 1 : 0,
        opened,
      });
      this.circleCols.push({ x: def.x, z: def.z, r: 0.9 });
    }

    // 2) Sculpted Magical Collectibles & Grounded Healing Mushrooms
    for (const def of FOREST_COLLECTIBLES) {
      const isMushroom = def.itemId === 'seta_bosque';
      const collected = isMushroom ? false : this.state.collectedItems.includes(def.id);
      const mesh = buildCollectible3D(def.itemId);
      const baseY = isMushroom
        ? forestTerrainHeight(def.x, def.z) + 0.02
        : forestTerrainHeight(def.x, def.z) + (def.yOffset ?? 0.95);
      mesh.position.set(def.x, baseY, def.z);
      mesh.visible = !collected;
      this.scene.add(mesh);
      this.collectibles.push({ def, mesh, collected, baseY });
    }

    // 3) Ancient Carved Stone Archway Portals (pooled glow via proximityPortalLight)
    const portalStoneMat = new THREE.MeshStandardMaterial({
      map: this.textures.stoneMap,
      normalMap: this.textures.stoneNormal,
      roughness: 0.88,
    });
    for (const def of FOREST_PORTALS) {
      const portalGroup = buildStonePortal3D(portalStoneMat, def.color, false);
      const baseY = forestTerrainHeight(def.x, def.z);
      portalGroup.position.set(def.x, baseY, def.z);
      this.staticWorldGroup.add(portalGroup);
    }

    // 4) NPCs (excluding Aurelio who IS the talking Heart Tree)
    for (const def of FOREST_NPCS) {
      if (def.isTree) {
        this.npcs.push({ def, head: new THREE.Object3D(), root: new THREE.Object3D() });
        continue;
      }
      const npc = buildForestNpc3D(def.cloakColor, def.accentColor, def.isMerchant);
      npc.group.position.set(def.x, forestTerrainHeight(def.x, def.z), def.z);
      this.scene.add(npc.group);
      this.npcs.push({ def, head: npc.head, root: npc.group });
      this.circleCols.push({ x: def.x, z: def.z, r: 0.72 });
    }

    // 5) Carved Stone Rune Steles / Inscriptions
    const insMat = new THREE.MeshStandardMaterial({ map: this.textures.runeMap, emissive: 0x3b82f6, emissiveIntensity: 0.42 });
    for (const ins of FOREST_INSCRIPTIONS) {
      const stele = buildInscriptionStele3D(portalStoneMat, insMat);
      stele.position.set(ins.x, forestTerrainHeight(ins.x, ins.z), ins.z);
      this.staticWorldGroup.add(stele);
      this.circleCols.push({ x: ins.x, z: ins.z, r: 0.85 });
    }

    // 6) Original 3D Enemies & Bosses
    for (const def of FOREST_ENEMY_SPAWNS) {
      if (def.isBoss && this.state.defeatedBosses.includes(def.id)) continue;
      const rig = buildEnemy3D(def.kind);
      const y = forestTerrainHeight(def.x, def.z);
      rig.group.position.set(def.x, y, def.z);
      this.scene.add(rig.group);
      this.enemies.push({
        def,
        rig,
        x: def.x,
        z: def.z,
        y,
        hp: def.maxHp,
        maxHp: def.maxHp,
        dead: false,
        aiState: 'patrol',
        stateTimer: Math.random() * 2,
        attackCooldown: 0,
        hurtTimer: 0,
        phase: 1,
        patrolAngle: Math.random() * Math.PI * 2,
        knockX: 0,
        knockZ: 0,
        deathTimer: 0,
      });
    }

    // 7) Relic Pulse Ring visual
    this.relicPulseMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.9, 28),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    this.relicPulseMesh.rotation.x = -Math.PI / 2;
    this.scene.add(this.relicPulseMesh);
  }

  private buildWildlife() {
    // Graceful anatomically sculpted wild deer with fur coat texture
    const deerSpots: [number, number][] = [
      [-16, 48],
      [-42, 16],
      [28, 34],
      [42, -16],
    ];
    for (const [dx, dz] of deerSpots) {
      const d = buildDeer3D(false, this.textures.furMap);
      d.group.position.set(dx, forestTerrainHeight(dx, dz), dz);
      this.scene.add(d.group);
      this.wildlifeDeer.push({
        group: d.group,
        legs: d.legs,
        headPivot: d.headPivot,
        x: dx,
        z: dz,
        yaw: Math.random() * Math.PI * 2,
        fleeTimer: 0,
        homeX: dx,
        homeZ: dz,
        gaitPhase: Math.random() * Math.PI * 2,
      });
    }

    // Sculpted woodland songbirds perched along trail & clearing that take flight when approached
    const birdColors = [0x38bdf8, 0xf59e0b, 0xf43f5e, 0x34d399];
    for (let i = 0; i < 8; i++) {
      const bx = (i % 2 === 0 ? -1 : 1) * (5 + (i * 3) % 18);
      const bz = 44 + ((i * 11) % 38);
      const by = forestTerrainHeight(bx, bz) + 0.35;
      const b = buildForestBird3D(birdColors[i % birdColors.length]);
      b.group.position.set(bx, by, bz);
      b.group.rotation.y = (i * 1.4) % (Math.PI * 2);
      this.scene.add(b.group);
      this.birds.push({ group: b.group, wingL: b.wingL, wingR: b.wingR, x: bx, y: by, z: bz, flying: false, vx: 0, vz: 0 });
    }

    // Fluttering woodland butterflies in sunlit clearings
    const bColors = [0xfef08a, 0x93c5fd, 0xf9a8d4, 0xa7f3d0];
    for (let i = 0; i < 14; i++) {
      const bg = new THREE.Group();
      const bMat = new THREE.MeshBasicMaterial({ color: bColors[i % bColors.length], side: THREE.DoubleSide });
      const wl = new THREE.Mesh(new THREE.CircleGeometry(0.11, 7), bMat);
      wl.position.x = -0.09;
      const wr = new THREE.Mesh(new THREE.CircleGeometry(0.11, 7), bMat);
      wr.position.x = 0.09;
      bg.add(wl, wr);
      const cx = (Math.random() - 0.5) * 90;
      const cz = -15 + Math.random() * 88;
      const cy = forestTerrainHeight(cx, cz) + 1.4 + Math.random() * 1.6;
      bg.position.set(cx, cy, cz);
      this.scene.add(bg);
      this.butterflies.push({ group: bg, wingL: wl, wingR: wr, cx, cz, cy, phase: Math.random() * Math.PI * 2, radius: 1.8 + Math.random() * 2.8 });
    }

    // Rare hidden creature: Ciervo Espectral (manifests when player stays still!)
    const sd = buildDeer3D(true);
    sd.group.visible = false;
    this.scene.add(sd.group);
    this.spiritDeer = { group: sd.group, legs: sd.legs, headPivot: sd.headPivot, visibleAlpha: 0 };
  }

  public syncState(next: LostForestSaveState) {
    // Union solvedPuzzles so async server responses can NEVER revert an unlocked boss gate or rune switch!
    const mergedSolved = Array.from(new Set([...(this.state.solvedPuzzles ?? []), ...(next.solvedPuzzles ?? [])]));
    const normMaxHp = 3;
    const normHp = next.maxHp > 3
      ? Math.max(0, Math.min(3, Math.ceil((next.hp / Math.max(1, next.maxHp)) * 3)))
      : Math.max(0, Math.min(3, Math.round(next.hp)));
    this.state = {
      ...next,
      solvedPuzzles: mergedSolved,
      maxHp: normMaxHp,
      hp: normHp,
    };
    for (const c of this.chests) {
      if (next.openedChests.includes(c.def.id)) {
        c.opened = true;
      }
    }
    for (const sw of this.switches) {
      if (mergedSolved.includes(sw.id) && !sw.activated) {
        sw.activated = true;
        sw.mat.color.setHex(0x4ade80);
        sw.mat.emissive.setHex(0x22c55e);
        sw.mat.emissiveIntensity = 1.4;
      }
    }
    this.syncEquippedVisuals();
  }

  private syncEquippedVisuals() {
    const tool = this.state.activeTool;
    this.viewModels.swordGroup.visible = tool === 'weapon';
    this.viewModels.shieldGroup.visible = tool === 'weapon';
    this.viewModels.bowGroup.visible = tool === 'bow';
    this.viewModels.relicGroup.visible = tool === 'relic';
    const wDef = FOREST_ITEMS[this.state.equippedWeapon];
    this.viewModels.bladeMat.color.set(
      this.state.equippedWeapon === 'espada_guardabosques' ? '#cbe3ff' : (wDef?.color ?? '#cbe3ff'),
    );
  }

  public setPaused(p: boolean) {
    this.paused = p;
    if (p && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
  }

  public setJoystick(x: number, y: number) {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  public skipIntro() {
    if (!this.introActive) return;
    this.introActive = false;
    this.introTitleVisible = false;
    this.state.introSeen = true;
    this.callbacks.onStateMutated({ introSeen: true });
    this.callbacks.onIntroFinished();
  }

  public switchTool(tool: 'weapon' | 'bow' | 'relic') {
    if (tool === 'bow' && !this.state.inventory.arco_tejo) {
      this.callbacks.onNotify('Aún no has encontrado el Arco de Tejo.');
      return;
    }
    if (tool === 'relic' && !this.state.inventory.reliquia_eco) {
      this.callbacks.onNotify('Encuentra la Reliquia del Eco tras la cascada.');
      return;
    }
    this.state.activeTool = tool;
    this.drawAnimTimer = 0.28;
    this.syncEquippedVisuals();
    this.callbacks.onStateMutated({ activeTool: tool });
  }

  public setSprint(s: boolean) {
    this.mobileSprint = s;
  }

  public setTreeSpeaking(speaking: boolean) {
    this.treeSpeaking = speaking;
  }

  /** Responsive jump with input buffer so jumping while walking/running/sprinting ALWAYS fires immediately! */
  public triggerJump() {
    if (this.paused || this.introActive) return;
    this.jumpBufferTimer = 0.16;
  }

  public triggerDash() {
    if (this.paused || this.introActive || this.stamina < 22 || this.dashTimer > 0) return;
    this.stamina -= 22;
    this.dashTimer = 0.22;
    this.dashDirX = -Math.sin(this.yaw);
    this.dashDirZ = -Math.cos(this.yaw);
    this.audio.sfxSwing(false);
  }

  public setBlocking(b: boolean) {
    this.isBlocking = b && this.state.activeTool === 'weapon';
  }

  public triggerAttack(heavy = false) {
    if (this.paused || this.introActive || this.attackCooldown > 0) return;

    if (this.state.activeTool === 'bow') {
      if (this.state.arrows <= 0) {
        this.callbacks.onNotify('Sin flechas. Compra más a Bram o abre cofres.');
        return;
      }
      this.state.arrows -= 1;
      this.attackCooldown = 0.42;
      this.audio.sfxBow();
      const arrow = new THREE.Mesh(this.arrowGeo, this.arrowMat);
      const dirX = -Math.sin(this.yaw) * Math.cos(this.pitch);
      const dirY = Math.sin(this.pitch);
      const dirZ = -Math.cos(this.yaw) * Math.cos(this.pitch);
      arrow.position.set(this.px, this.py + 1.55, this.pz);
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dirX, dirY, dirZ).normalize());
      this.scene.add(arrow);
      this.projectiles.push({
        mesh: arrow,
        x: this.px,
        y: this.py + 1.55,
        z: this.pz,
        vx: dirX * 34,
        vy: dirY * 34 + 1.2,
        vz: dirZ * 34,
        life: 2.2,
        fromPlayer: true,
        damage: 24,
      });
      this.callbacks.onStateMutated({ arrows: this.state.arrows });
      return;
    }

    if (this.state.activeTool === 'relic') {
      if (this.stamina < 25) return;
      this.stamina -= 25;
      this.attackCooldown = 0.7;
      this.relicPulseTimer = 0.55;
      this.audio.sfxRelic();
      if (this.relicPulseMesh) {
        this.relicPulseMesh.position.set(this.px, this.py + 0.35, this.pz);
      }
      // Reveal illusion wall in Santuario de la Niebla if nearby!
      if (!this.state.solvedPuzzles.includes('illusion_niebla') && Math.hypot(this.px + 12, this.pz + 242) < 12) {
        this.state.solvedPuzzles.push('illusion_niebla');
        this.audio.sfxPuzzleSwitch();
        this.callbacks.onNotify('¡La pared ilusoria se ha desvanecido!');
        this.callbacks.onStateMutated({ solvedPuzzles: [...this.state.solvedPuzzles] });
      }
      // Damage & stun nearby enemies
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dist = Math.hypot(e.x - this.px, e.z - this.pz);
        if (dist < 10.5) {
          this.damageEnemy(e, 26, true);
        }
      }
      return;
    }

    // Melee 3-Hit Sword Combo (Light) or Heavy Overhead Cleave!
    if (heavy && this.stamina < 20) return;
    if (heavy) this.stamina -= 20;
    this.attackHeavy = heavy;
    if (heavy) {
      this.comboStep = 0;
      this.attackDuration = 0.36;
      this.attackCooldown = 0.48;
    } else {
      this.comboStep = this.comboResetTimer > 0 ? (this.comboStep % 3) + 1 : 1;
      this.comboResetTimer = 0.95;
      this.attackDuration = this.comboStep === 3 ? 0.32 : 0.23;
      this.attackCooldown = this.comboStep === 3 ? 0.36 : 0.22;
    }
    this.attackTimer = this.attackDuration;
    this.audio.sfxSwing(heavy || this.comboStep === 3);

    const wDef = FOREST_ITEMS[this.state.equippedWeapon];
    const comboMult = heavy ? 1.75 : this.comboStep === 3 ? 1.38 : 1.0;
    const dmg = (wDef?.power ?? 20) * comboMult;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    let landedAny = false;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - this.px;
      const dz = e.z - this.pz;
      const dist = Math.hypot(dx, dz);
      const maxReach = e.def.isBoss ? 6.6 : 4.5;
      if (dist > maxReach) continue;
      const dot = (dx * fx + dz * fz) / Math.max(0.01, dist);
      if (dot > 0.18 || dist < 1.9) {
        this.damageEnemy(e, dmg, heavy || this.comboStep === 3);
        landedAny = true;
      }
    }
    if (landedAny) {
      this.hitStopTimer = heavy || this.comboStep === 3 ? 0.045 : 0.024;
      this.shakeIntensity = Math.max(this.shakeIntensity, heavy || this.comboStep === 3 ? 0.16 : 0.075);
    }
  }

  private damageEnemy(e: ActiveEnemy, dmg: number, heavy: boolean) {
    e.hp = Math.max(0, e.hp - dmg);
    e.hurtTimer = 0.24;
    const dx = e.x - this.px;
    const dz = e.z - this.pz;
    const d = Math.max(0.1, Math.hypot(dx, dz));
    e.knockX = (dx / d) * (e.def.isBoss ? 1.8 : heavy ? 8.2 : 4.8);
    e.knockZ = (dz / d) * (e.def.isBoss ? 1.8 : heavy ? 8.2 : 4.8);
    this.hitFlash = 0.18;
    this.audio.sfxHit(0, heavy);
    this.spawnBurst(e.x, e.y + 1.4, e.z, e.def.isBoss ? 0xfbbf24 : 0xbae6fd, heavy ? 14 : 8);

    if (e.def.kind === 'boss_malvorn') {
      const ratio = e.hp / e.maxHp;
      if (ratio < 0.66 && e.phase === 1) {
        e.phase = 2;
        this.audio.sfxBossPhase();
        this.callbacks.onNotify('¡Malvorn despierta su Fase II: Tormenta de Esporas!');
      } else if (ratio < 0.33 && e.phase === 2) {
        e.phase = 3;
        this.audio.sfxBossPhase();
        this.callbacks.onNotify('¡Fase III: La Raíz Sombría entra en furia!');
      }
    }

    if (e.hp <= 0) {
      e.dead = true;
      e.deathTimer = 0.85;
      this.spawnBurst(e.x, e.y + 1.5, e.z, 0xfde047, 22);
      this.state.stats.enemiesDefeated += 1;
      this.callbacks.onStateMutated({ stats: { ...this.state.stats } });
      if (e.def.isBoss) {
        this.audio.sfxVictory();
        this.callbacks.onBossDefeated(e.def);
      } else {
        this.callbacks.onEnemyKilled?.(e.def);
      }
    }
  }

  private spawnBurst(x: number, y: number, z: number, hex: number, count: number) {
    let mat = this.particleMatCache.get(hex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: hex });
      this.particleMatCache.set(hex, mat);
    }
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 75) break;
      let m = this.particlePool.pop();
      if (!m) {
        m = new THREE.Mesh(this.particleGeo, mat);
        this.scene.add(m);
      } else {
        m.material = mat;
        m.visible = true;
      }
      m.position.set(x, y, z);
      m.scale.setScalar(1);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 7,
        vy: 1.5 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 7,
        life: 0.48 + Math.random() * 0.25,
        maxLife: 0.72,
      });
    }
  }

  public triggerInteract() {
    if (this.paused || this.introActive || !this.nearestInteract) return;
    const t = this.nearestInteract;
    if (t.kind === 'chest') {
      const ch = this.chests.find((c) => c.def.id === t.def.id);
      if (ch && !ch.opened) {
        ch.opened = true;
        this.audio.sfxChestOpen();
        this.spawnBurst(ch.def.x, forestTerrainHeight(ch.def.x, ch.def.z) + 1.1, ch.def.z, 0xfde047, 16);
        this.callbacks.onOpenChest(ch.def);
      }
    } else if (t.kind === 'collectible') {
      const col = this.collectibles.find((c) => c.def.id === t.def.id);
      if (col && !col.collected) {
        col.collected = true;
        col.mesh.visible = false;
        this.audio.sfxPickup();
        this.spawnBurst(col.def.x, col.baseY, col.def.z, 0xa7f3d0, 12);
        this.callbacks.onCollectItem(col.def);
      }
    } else if (t.kind === 'portal') {
      if (this.portalCooldown > 0) return;
      if (t.def.kind === 'exit') {
        this.audio.sfxPortal();
        this.callbacks.onExitToJerez();
        return;
      }
      // Weekly completion lock: each dungeon & the final boss can be completed once per week
      const weeklyBossByPortal: Record<string, string> = {
        enter_raices: 'boss_raices',
        enter_aguas: 'boss_aguas',
        enter_niebla: 'boss_niebla',
        enter_final: 'boss_malvorn',
      };
      const mappedBoss = weeklyBossByPortal[t.def.id];
      if (mappedBoss && (this.state.defeatedBosses.includes(mappedBoss) || (t.def.id === 'enter_final' && this.state.weeklyCompletedAt))) {
        const left = formatWeeklyCountdown(this.state.weeklyResetAt);
        this.callbacks.onNotify(`Ya completaste este santuario esta semana. Se reinicia en ${left}.`);
        return;
      }
      if (t.def.requiresKey && !this.state.altarUnlocked && !this.state.inventory[t.def.requiresKey]) {
        const seals = countDungeonRelics(this.state.inventory);
        if (seals < 3) {
          this.callbacks.onNotify(`El Gran Árbol está sellado. Necesitas los 3 Sellos (${seals}/3) y ofrecerlos en el Altar Ancestral.`);
        } else {
          this.callbacks.onNotify('¡Ya tienes los 3 Sellos! Regresa al Altar Ancestral en el Sendero de los Susurros para forjar la Llave.');
        }
        return;
      }
      if (t.def.requiresRelics && countDungeonRelics(this.state.inventory) < t.def.requiresRelics) {
        this.callbacks.onNotify(`Necesitas los ${t.def.requiresRelics} Sellos sagrados para abrir la Cámara del Corazón.`);
        return;
      }
      this.portalCooldown = 1.0;
      this.px = t.def.destX;
      this.pz = t.def.destZ;
      this.yaw = t.def.destYaw;
      this.py = forestTerrainHeight(this.px, this.pz);
      this.audio.sfxPortal();
      this.updateRegionAndAtmosphere();
      // Start timed trial clock when entering a variant 2 ("reloj") dungeon
      if (this.currentRegion === 'dungeon_raices' || this.currentRegion === 'dungeon_aguas' || this.currentRegion === 'dungeon_niebla') {
        const variant = ((this.state.dungeonVariants?.[this.currentRegion] ?? 0) % 3 + 3) % 3;
        const tDef = DUNGEON_TRIAL_DEFS[variant as 0 | 1 | 2];
        if (tDef.timeLimitSec && !this.state.solvedPuzzles.includes(`door_${this.currentRegion.replace('dungeon_', '')}`)) {
          this.dungeonTimers[this.currentRegion] = tDef.timeLimitSec;
        }
        this.callbacks.onNotify(`Desafío activo: ${tDef.name}`);
      }
      this.state.checkpoint = { region: this.currentRegion, x: this.px, z: this.pz, yaw: this.yaw };
      this.callbacks.onStateMutated({
        checkpoint: this.state.checkpoint,
        position: { region: this.currentRegion, x: this.px, z: this.pz, yaw: this.yaw },
      });
    } else if (t.kind === 'altar') {
      const seals = countDungeonRelics(this.state.inventory);
      if (this.state.altarUnlocked || this.state.inventory.llave_arbol_ancestral) {
        this.callbacks.onNotify('El Altar ya ha forjado la Llave Ancestral. ¡Ve al Gran Árbol Sabio!');
        return;
      }
      if (seals < 3) {
        this.callbacks.onNotify(`El Altar requiere los tres Sellos sagrados (${seals}/3). Supera los tres portales del bosque.`);
        return;
      }
      this.altarCinematicTimer = 3.2;
      this.altarCinematicPendingReward = true;
      this.audio.sfxVictory();
      this.spawnBurst(ALTAR_SELLOS_SPOT.x, forestTerrainHeight(ALTAR_SELLOS_SPOT.x, ALTAR_SELLOS_SPOT.z) + 3.1, ALTAR_SELLOS_SPOT.z, 0xfde047, 28);
    } else if (t.kind === 'npc') {
      this.audio.sfxNpcBlip(t.def.isTree ? 240 : 480);
      this.callbacks.onInteractNpc(t.def);
    } else if (t.kind === 'inscription') {
      this.audio.sfxPickup();
      this.callbacks.onReadInscription(t.def);
    } else if (t.kind === 'switch') {
      const sw = this.switches.find((s) => s.id === t.id);
      if (sw && !sw.activated) {
        // Sequence puzzle validation (orderIndex 0 -> 1 -> 2)
        if (sw.orderIndex !== undefined && sw.group !== 'bridge') {
          const expected = this.dungeonSeqIndex[sw.group] ?? 0;
          if (sw.orderIndex !== expected) {
            this.dungeonSeqIndex[sw.group] = 0;
            for (const other of this.switches) {
              if (other.group === sw.group && other.orderIndex !== undefined) {
                other.activated = false;
                const resetHex = other.orderIndex === 0 ? 0x4ade80 : other.orderIndex === 1 ? 0xfbbf24 : 0xf43f5e;
                other.mat.color.setHex(resetHex);
                other.mat.emissive.setHex(resetHex);
                other.mat.emissiveIntensity = 0.65;
              }
            }
            this.audio.sfxHurt();
            this.callbacks.onNotify('Orden incorrecto. Sigue la altura de los pilares: Baja (1) → Media (2) → Alta (3).');
            return;
          }
          this.dungeonSeqIndex[sw.group] = expected + 1;
        }
        sw.activated = true;
        sw.mat.color.setHex(0x4ade80);
        sw.mat.emissive.setHex(0x22c55e);
        sw.mat.emissiveIntensity = 1.4;
        this.audio.sfxPuzzleSwitch();
        if (!this.state.solvedPuzzles.includes(sw.id)) {
          this.state.solvedPuzzles.push(sw.id);
        }
        this.checkDungeonDoorUnlocks(sw.group);
        this.callbacks.onStateMutated({ solvedPuzzles: [...this.state.solvedPuzzles] });
      }
    }
  }

  private checkDungeonDoorUnlocks(group: ActiveSwitch['group']) {
    if (group === 'bridge') {
      this.callbacks.onNotify('¡Un antiguo puente de madera se ha elevado sobre el pantano!');
      return;
    }
    const allInGroup = this.switches.filter((s) => s.group === group).every((s) => s.activated);
    if (!allInGroup) {
      const doneCount = this.switches.filter((s) => s.group === group && s.activated).length;
      const totalCount = this.switches.filter((s) => s.group === group).length;
      this.callbacks.onNotify(`Runa activada (${doneCount}/${totalCount}). Busca la siguiente.`);
      return;
    }
    const doorKey = `door_${group}`;
    if (!this.state.solvedPuzzles.includes(doorKey)) {
      this.state.solvedPuzzles.push(doorKey);
      // Persist immediately BEFORE firing async trial reward callback so the gate never bounces back up!
      this.callbacks.onStateMutated({ solvedPuzzles: [...this.state.solvedPuzzles] });
      this.callbacks.onNotify('¡La compuerta sellada del santuario se ha abierto! Avanza al guardián.');
      const dId = `dungeon_${group}`;
      const variant = ((this.state.dungeonVariants?.[dId] ?? 0) % 3 + 3) % 3;
      const timeLeft = this.dungeonTimers[dId];
      if (variant !== 2 || (typeof timeLeft === 'number' && timeLeft > 0)) {
        this.callbacks.onTrialCompleted(dId, variant);
      }
    }
  }

  public respawnAtCheckpoint() {
    const rx = ALTAR_SELLOS_SPOT.x;
    const rz = ALTAR_SELLOS_SPOT.z + 9;
    this.px = rx;
    this.pz = rz;
    this.yaw = 0;
    this.pitch = -0.06;
    this.py = forestTerrainHeight(rx, rz);
    this.vy = 0;
    this.dashTimer = 0;
    this.isBlocking = false;
    this.damageFlash = 0;
    this.state.maxHp = 3;
    this.state.hp = 3;
    this.playerInvulnTimer = 1.6;
    this.state.checkpoint = { region: 'sendero', x: rx, z: rz, yaw: 0 };
    // Calm any chasing dungeon enemies back to patrol so the Altar respawn is always safe
    for (const e of this.enemies) {
      if (!e.dead && e.aiState !== 'patrol') {
        e.aiState = 'patrol';
      }
    }
    this.spawnBurst(rx, this.py + 1.2, rz, 0x6ee7b7, 18);
    this.spawnBurst(ALTAR_SELLOS_SPOT.x, forestTerrainHeight(ALTAR_SELLOS_SPOT.x, ALTAR_SELLOS_SPOT.z) + 2.2, ALTAR_SELLOS_SPOT.z, 0xfde047, 14);
    this.updateRegionAndAtmosphere();
    this.callbacks.onStateMutated({
      hp: 3,
      maxHp: 3,
      checkpoint: { ...this.state.checkpoint },
      position: { region: 'sendero', x: rx, z: rz, yaw: 0 },
    });
  }

  public getCurrentPosition() {
    return { region: this.currentRegion, x: this.px, z: this.pz, yaw: this.yaw };
  }

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: false });
    dom.addEventListener('touchend', this.onTouchEnd, { passive: true });
    dom.addEventListener('touchcancel', this.onTouchEnd, { passive: true });
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (this.paused) return;
    if (k === ' ') {
      e.preventDefault();
      this.triggerJump();
    } else if (k === 'e') {
      this.triggerInteract();
    } else if (k === 'q') {
      this.triggerAttack(true);
    } else if (k === 'f') {
      this.triggerDash();
    } else if (k === 'c') {
      this.crouching = !this.crouching;
    } else if (k === '1') {
      this.switchTool('weapon');
    } else if (k === '2') {
      this.switchTool('bow');
    } else if (k === '3') {
      this.switchTool('relic');
    } else if (k === 'b') {
      this.setBlocking(true);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys.delete(k);
    if (k === 'b') this.setBlocking(false);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.lastPointerType = e.pointerType || 'mouse';
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      this.lastTouchMs = performance.now();
    }
  };

  private onPointerLockError = () => {
    this.pointerLockFailed = true;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.paused || this.introActive) return;
    // Never treat touch/pen taps or synthetic mobile compatibility mouse events as PC mouse pointer-lock clicks
    const srcCaps = (e as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities;
    const isTouchLike =
      this.lastPointerType === 'touch' ||
      this.lastPointerType === 'pen' ||
      performance.now() - this.lastTouchMs < 900 ||
      Boolean(srcCaps?.firesTouchEvents);
    if (isTouchLike) return;

    if (e.button === 2) {
      this.setBlocking(true);
      return;
    }
    if (e.button === 0) {
      const dom = this.renderer.domElement;
      if (!this.pointerLockFailed && document.pointerLockElement !== dom && typeof dom.requestPointerLock === 'function') {
        try {
          const maybePromise = dom.requestPointerLock() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {
              this.pointerLockFailed = true;
            });
          }
        } catch {
          this.pointerLockFailed = true;
        }
      } else if (document.pointerLockElement === dom) {
        this.triggerAttack(false);
      } else {
        // Fallback for sandboxed iframes where pointer lock is disallowed
        this.draggingLook = true;
        this.mouseDownX = e.clientX;
        this.mouseDownY = e.clientY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.paused || this.introActive) return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.yaw -= e.movementX * 0.0024;
      this.pitch = Math.max(-1.05, Math.min(1.05, this.pitch - e.movementY * 0.0022));
    } else if (this.draggingLook && this.pointerLockFailed && performance.now() - this.lastTouchMs > 900) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.yaw -= dx * 0.0046;
      this.pitch = Math.max(-1.05, Math.min(1.05, this.pitch - dy * 0.0038));
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 2) {
      this.setBlocking(false);
      return;
    }
    if (this.draggingLook && e.button === 0 && e.target === this.renderer.domElement) {
      const moved = Math.hypot(e.clientX - this.mouseDownX, e.clientY - this.mouseDownY);
      if (moved < 6) this.triggerAttack(false);
    }
    this.draggingLook = false;
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onTouchStart = (e: TouchEvent) => {
    this.lastTouchMs = performance.now();
    this.lastPointerType = 'touch';
    if (this.paused || this.introActive) return;
    if (e.target !== this.renderer.domElement) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const lookThresholdX = rect.left + rect.width * 0.25;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.clientX > lookThresholdX && this.activeTouchId === null) {
        this.activeTouchId = t.identifier;
        this.lastPointerX = t.clientX;
        this.lastPointerY = t.clientY;
      }
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    this.lastTouchMs = performance.now();
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeTouchId) {
        e.preventDefault();
        const dx = t.clientX - this.lastPointerX;
        const dy = t.clientY - this.lastPointerY;
        this.lastPointerX = t.clientX;
        this.lastPointerY = t.clientY;
        this.yaw -= dx * 0.0062;
        this.pitch = Math.max(-1.0, Math.min(1.0, this.pitch - dy * 0.0048));
      }
    }
  };

  private onTouchEnd = (e: TouchEvent) => {
    this.lastTouchMs = performance.now();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.activeTouchId) {
        this.activeTouchId = null;
      }
    }
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.renderer.setSize(w, h);
  };

  private updateRegionAndAtmosphere() {
    const nextReg = detectForestRegion(this.px, this.pz);
    if (nextReg !== this.currentRegion) {
      this.currentRegion = nextReg;
      const rDef = LOST_FOREST_REGIONS[nextReg];
      if (!this.state.discoveredRegions.includes(nextReg)) {
        this.state.discoveredRegions.push(nextReg);
        this.callbacks.onNotify(`Descubierto: ${rDef.name}`);
        this.callbacks.onStateMutated({ discoveredRegions: [...this.state.discoveredRegions] });
      }
      // Configure pooled dungeon lighting & visibility when crossing regions
      if (nextReg === 'dungeon_raices') {
        this.dungeonLightA.color.setHex(0xa3e635);
        this.dungeonLightA.intensity = 2.5;
        this.dungeonLightA.distance = 42;
        this.dungeonLightA.position.set(-240, 7, 14);
        this.dungeonLightB.color.setHex(0x84cc16);
        this.dungeonLightB.intensity = 2.8;
        this.dungeonLightB.distance = 42;
        this.dungeonLightB.position.set(-240, 7, -20);
      } else if (nextReg === 'dungeon_aguas') {
        this.dungeonLightA.color.setHex(0x38bdf8);
        this.dungeonLightA.intensity = 2.6;
        this.dungeonLightA.distance = 44;
        this.dungeonLightA.position.set(240, 7, 14);
        this.dungeonLightB.color.setHex(0x0ea5e9);
        this.dungeonLightB.intensity = 3.0;
        this.dungeonLightB.distance = 44;
        this.dungeonLightB.position.set(240, 7, -20);
      } else if (nextReg === 'dungeon_niebla') {
        this.dungeonLightA.color.setHex(0xc084fc);
        this.dungeonLightA.intensity = 2.7;
        this.dungeonLightA.distance = 46;
        this.dungeonLightA.position.set(0, 7, -236);
        this.dungeonLightB.color.setHex(0x9333ea);
        this.dungeonLightB.intensity = 3.0;
        this.dungeonLightB.distance = 46;
        this.dungeonLightB.position.set(0, 7, -272);
      } else if (nextReg === 'camara_final') {
        this.dungeonLightA.color.setHex(0xfbbf24);
        this.dungeonLightA.intensity = 3.2;
        this.dungeonLightA.distance = 56;
        this.dungeonLightA.position.set(0, 11, -470);
        this.dungeonLightB.color.setHex(0xf43f5e);
        this.dungeonLightB.intensity = 2.5;
        this.dungeonLightB.distance = 42;
        this.dungeonLightB.position.set(0, 6, -482);
      } else {
        this.dungeonLightA.intensity = 0;
        this.dungeonLightB.intensity = 0;
      }
      const inOverworld = !nextReg.startsWith('dungeon_') && nextReg !== 'camara_final';
      if (this.fairyGlowLight) this.fairyGlowLight.intensity = inOverworld ? 3.2 : 0;
      if (this.fireflies) this.fireflies.visible = inOverworld;
      if (this.heartTreeRig) this.heartTreeRig.eyeLight.intensity = inOverworld ? 3.4 : 0;
      if (this.altarRig) this.altarRig.altarLight.intensity = inOverworld ? 2.6 : 0;
    }
    const rDef = LOST_FOREST_REGIONS[this.currentRegion];
    const inOverworld = !this.currentRegion.startsWith('dungeon_') && this.currentRegion !== 'camara_final';
    if (inOverworld) {
      const wl = evaluateWorldLighting(getWorldHourFloat(), this._worldLighting);
      // Preserve the lush emerald woodland fog & occlusion (never bleach to pale midday sky-blue!)
      // Shift gently only at dusk/night so the forest stays richly verdant like the cinematic.
      const fogBlend = wl.isNightLight ? 0.28 : wl.sunIntensity < 2.2 ? 0.14 : 0.04;
      this._wlHori.set(rDef.fogColor);
      const tCol = _color.setRGB(wl.fog.r, wl.fog.g, wl.fog.b);
      this._wlHori.lerp(tCol, fogBlend);
      if (wl.isNightLight) {
        this._wlHori.multiplyScalar(0.72);
      }
      this.fog.color.lerp(this._wlHori, 0.08);
      this.fog.density = THREE.MathUtils.lerp(this.fog.density, rDef.fogDensity * (wl.isNightLight ? 1.12 : 1.0), 0.06);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.fog.color);
      }
      if (this.skyMat) {
        const skyBlend = wl.isNightLight ? 0.34 : wl.sunIntensity < 2.2 ? 0.18 : 0.08;
        this._wlTop.copy(this._baseTop).lerp(_color.setRGB(wl.zenith.r, wl.zenith.g, wl.zenith.b), skyBlend);
        this._wlMid.copy(this._baseMid).lerp(_color.setRGB(wl.midSky.r, wl.midSky.g, wl.midSky.b), skyBlend);
        this.skyMat.uniforms.uTop.value.lerp(this._wlTop, 0.08);
        this.skyMat.uniforms.uMid.value.lerp(this._wlMid, 0.08);
        this.skyMat.uniforms.uHorizon.value.copy(this.fog.color);
      }
    } else {
      this.fog.color.lerp(_color.set(rDef.fogColor), 0.06);
      this.fog.density = THREE.MathUtils.lerp(this.fog.density, rDef.fogDensity, 0.06);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.fog.color);
      }
      if (this.skyMat) {
        this.skyMat.uniforms.uHorizon.value.copy(this.fog.color);
      }
    }
    const dPond = Math.hypot(this.px - 56, this.pz - 14);
    const waterProx = Math.max(0, 1 - dPond / 32);
    this.audio.setRegion(this.currentRegion, waterProx);
  }

  private resolveCollisions(nx: number, nz: number): [number, number] {
    let x = nx;
    let z = nz;
    const pRad = 0.58;

    // World outer bounds for overworld vs dungeon rooms
    if (this.currentRegion === 'dungeon_raices') {
      x = Math.max(-266, Math.min(-214, x));
      z = Math.max(-36, Math.min(36, z));
    } else if (this.currentRegion === 'dungeon_aguas') {
      x = Math.max(214, Math.min(266, x));
      z = Math.max(-36, Math.min(36, z));
    } else if (this.currentRegion === 'dungeon_niebla') {
      x = Math.max(-26, Math.min(26, x));
      z = Math.max(-286, Math.min(-214, z));
    } else if (this.currentRegion === 'camara_final') {
      x = Math.max(-32, Math.min(32, x));
      z = Math.max(-504, Math.min(-436, z));
    } else {
      x = Math.max(-96, Math.min(96, x));
      z = Math.max(-96, Math.min(99, z));
    }

    for (const c of this.circleCols) {
      if (c.active && !c.active()) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      const dist = Math.hypot(dx, dz);
      const minD = c.r + pRad;
      if (dist < minD && dist > 0.0001) {
        const push = minD - dist;
        x += (dx / dist) * push;
        z += (dz / dist) * push;
      }
    }
    for (const b of this.boxCols) {
      if (b.active && !b.active()) continue;
      const closestX = Math.max(b.minX, Math.min(b.maxX, x));
      const closestZ = Math.max(b.minZ, Math.min(b.maxZ, z));
      const dx = x - closestX;
      const dz = z - closestZ;
      const dist = Math.hypot(dx, dz);
      if (dist < pRad && dist > 0.0001) {
        const push = pRad - dist;
        x += (dx / dist) * push;
        z += (dz / dist) * push;
      }
    }
    return [x, z];
  }

  private tick(dt: number) {
    this.elapsed += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.portalCooldown = Math.max(0, this.portalCooldown - dt);

    // 7-shot Opening Cinematic
    if (this.introActive) {
      this.introElapsed += dt;
      const t = this.introElapsed;
      if (t < 2.2) {
        this.camera.position.set(0, 6.2 - t * 0.6, 108 - t * 6.5);
        this.camera.lookAt(0, 4.2, 74);
        this.introTitleVisible = false;
      } else if (t < 4.8) {
        const u = (t - 2.2) / 2.6;
        this.camera.position.set(Math.sin(u * Math.PI) * 14, 9.5 - u * 4.5, 92 - u * 30);
        this.camera.lookAt(0, 6, -24);
        this.introTitleVisible = false;
      } else if (t < 7.8) {
        const u = (t - 4.8) / 3.0;
        this.camera.position.set(THREE.MathUtils.lerp(4, 0, u), THREE.MathUtils.lerp(4.2, this.py + 1.68, u), THREE.MathUtils.lerp(68, this.pz, u));
        this.camera.lookAt(0, this.py + 2.0, 20);
        this.introTitleVisible = true;
      } else {
        this.skipIntro();
      }
      this.animateAmbientWorld(dt);
      this.pushHud(dt);
      return;
    }

    // Altar of the Three Seals Orbital Offering Cinematic!
    if (this.altarCinematicTimer > 0) {
      this.altarCinematicTimer -= dt;
      const u = 1 - Math.max(0, this.altarCinematicTimer / 3.2);
      const ang = u * Math.PI * 1.65;
      const rad = 11.5 - Math.sin(u * Math.PI) * 2.5;
      const baseY = forestTerrainHeight(ALTAR_SELLOS_SPOT.x, ALTAR_SELLOS_SPOT.z);
      this.camera.position.set(
        ALTAR_SELLOS_SPOT.x + Math.cos(ang) * rad,
        baseY + 3.4 + u * 3.8,
        ALTAR_SELLOS_SPOT.z + Math.sin(ang) * rad,
      );
      this.camera.lookAt(ALTAR_SELLOS_SPOT.x, baseY + 3.0, ALTAR_SELLOS_SPOT.z);
      if (this.altarRig) {
        (this.altarRig.beamMesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(u * Math.PI) * 0.65;
        this.altarRig.altarLight.intensity = 2.6 + Math.sin(u * Math.PI) * 5.2;
      }
      if (this.altarCinematicTimer <= 0 && this.altarCinematicPendingReward) {
        this.altarCinematicPendingReward = false;
        this.callbacks.onAltarOffering();
      }
      this.animateAmbientWorld(dt);
      this.pushHud(dt);
      return;
    }

    if (this.currentRegion in this.dungeonTimers && this.dungeonTimers[this.currentRegion] > 0) {
      const group = this.currentRegion.replace('dungeon_', '');
      if (!this.state.solvedPuzzles.includes(`door_${group}`)) {
        this.dungeonTimers[this.currentRegion] = Math.max(0, this.dungeonTimers[this.currentRegion] - dt);
      }
    }

    if (this.playerInvulnTimer > 0) {
      this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
    }

    if (!this.paused) {
      // Hit-stop micro-freeze for crunchy melee impact feel
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= dt;
        return;
      }

      this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
      this.drawAnimTimer = Math.max(0, this.drawAnimTimer - dt);
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      this.jumpGraceTimer = Math.max(0, this.jumpGraceTimer - dt);
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.9);
      this.landingDip = THREE.MathUtils.damp(this.landingDip, 0, 14, dt);

      // Movement input vector
      let inX = this.joyX;
      let inZ = -this.joyY;
      if (this.keys.has('w') || this.keys.has('arrowup')) inZ += 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) inZ -= 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) inX -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) inX += 1;

      const moving = Math.hypot(inX, inZ) > 0.08;
      const sprinting =
        moving &&
        (this.keys.has('shift') || this.mobileSprint) &&
        this.stamina > 6 &&
        !this.crouching;
      if (sprinting) this.stamina = Math.max(0, this.stamina - 16 * dt);
      else this.stamina = Math.min(100, this.stamina + 24 * dt);

      const targetSpeed = this.crouching ? 4.4 : sprinting ? 12.2 : 7.8;
      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      let wishVx = 0;
      let wishVz = 0;
      if (moving) {
        const len = Math.max(1, Math.hypot(inX, inZ));
        const mx = inX / len;
        const mz = inZ / len;
        wishVx = (forwardX * mz + rightX * mx) * targetSpeed;
        wishVz = (forwardZ * mz + rightZ * mx) * targetSpeed;
      }

      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        this.vx = this.dashDirX * 20;
        this.vz = this.dashDirZ * 20;
      } else {
        // Crisp ground accel & smooth controllable air steering while jumping!
        const accel = this.grounded ? 16.5 : 8.5;
        this.vx = THREE.MathUtils.damp(this.vx, wishVx, accel, dt);
        this.vz = THREE.MathUtils.damp(this.vz, wishVz, accel, dt);
      }

      if (moving) {
        this.stillSeconds = 0;
        if (this.grounded) {
          this.bobTime += dt * (sprinting ? 13.5 : 9.4);
          this.stepAccum += dt * (sprinting ? 1.55 : 1);
          if (this.stepAccum > 0.44) {
            this.stepAccum = 0;
            const inWater = this.isPlayerInWater();
            this.audio.sfxStep(
              inWater
                ? 'water'
                : this.currentRegion.startsWith('dungeon_') || this.currentRegion === 'ruinas'
                  ? 'stone'
                  : 'grass',
            );
          }
        }
      } else {
        this.stillSeconds += dt;
      }

      [this.px, this.pz] = this.resolveCollisions(this.px + this.vx * dt, this.pz + this.vz * dt);

      // Rock-solid Jump-While-Walking + Coyote Time + Jump Buffer + Uphill Grace!
      const groundH = forestTerrainHeight(this.px, this.pz);
      if (this.grounded) {
        this.coyoteTimer = 0.15;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.vy = 9.2;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.jumpGraceTimer = 0.1; // Prevents uphill terrain from swallowing jump!
        this.crouching = false;
        this.audio.sfxSwing(false);
      }

      if (!this.grounded || this.jumpGraceTimer > 0) {
        this.vy -= 22.5 * dt;
        this.py += this.vy * dt;
        if (this.jumpGraceTimer <= 0 && this.py <= groundH && this.vy <= 0) {
          const impact = Math.min(0.24, Math.abs(this.vy) * 0.018);
          this.landingDip = Math.max(this.landingDip, impact);
          this.py = groundH;
          this.vy = 0;
          this.grounded = true;
        }
      } else {
        // Gentle step-down check so rolling downhill doesn't stutter
        if (this.py - groundH > 0.65) {
          this.grounded = false;
        } else {
          this.py = THREE.MathUtils.damp(this.py, groundH, 24, dt);
        }
      }

      // First-person camera with natural head-bob, landing dip & tactile combat shake
      const eyeH = this.crouching ? 1.08 : 1.68;
      const bobY = moving && this.grounded ? Math.sin(this.bobTime) * 0.068 : Math.sin(this.elapsed * 1.9) * 0.014;
      const shX = (Math.random() - 0.5) * this.shakeIntensity;
      const shY = (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.set(this.px + shX, this.py + eyeH + bobY - this.landingDip + shY, this.pz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;

      // Shadow light snapped to texel grid tracks player & orbits smoothly with the global 2-hour clock
      const wl = evaluateWorldLighting(getWorldHourFloat(), this._worldLighting);
      const inOverworldNow = !this.currentRegion.startsWith('dungeon_') && this.currentRegion !== 'camara_final';
      if (inOverworldNow && this.elapsed - this.lastWorldLightApply >= 0.12) {
        this.lastWorldLightApply = this.elapsed;
        // Anchor forest canopy lighting firmly to the lush green cinematic palette so AO never washes out whitish!
        const sunMix = wl.isNightLight ? 0.42 : wl.sunIntensity < 2.2 ? 0.28 : 0.08;
        this._wlSun.setHex(0xffe6b3).lerp(_color.setRGB(wl.sunColor.r, wl.sunColor.g, wl.sunColor.b), sunMix);
        this.sunLight.color.lerp(this._wlSun, 0.12);
        const dayFactor = THREE.MathUtils.clamp((wl.sunIntensity - 0.42) / (2.75 - 0.42), 0, 1);
        const targetSunI = THREE.MathUtils.lerp(0.68, 1.88, dayFactor);
        this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, targetSunI, 0.12);

        const hemiMix = wl.isNightLight ? 0.34 : 0.10;
        this._wlHemiSky.setHex(0x98d8c8).lerp(_color.setRGB(wl.hemiSky.r, wl.hemiSky.g, wl.hemiSky.b), hemiMix);
        this._wlHemiGnd.setHex(0x2a3322).lerp(_color.setRGB(wl.hemiGround.r, wl.hemiGround.g, wl.hemiGround.b), wl.isNightLight ? 0.18 : 0.05);
        this.hemiLight.color.lerp(this._wlHemiSky, 0.12);
        this.hemiLight.groundColor.lerp(this._wlHemiGnd, 0.12);
        const targetHemiI = THREE.MathUtils.lerp(0.62, 0.94, dayFactor);
        this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, targetHemiI, 0.12);
        const targetExposure = THREE.MathUtils.lerp(0.96, 1.08, dayFactor);
        this.renderer.toneMappingExposure = THREE.MathUtils.lerp(this.renderer.toneMappingExposure, targetExposure, 0.10);
        // Subtle enchanted fairy glow blooms stronger at night!
        if (this.fairyGlowLight) {
          this.fairyGlowLight.intensity = 3.0 + wl.lampFactor * 2.2;
        }
        const beamVis = !wl.isNightLight && wl.sunIntensity > 0.7;
        for (let bi = 0; bi < this.sunbeams.length; bi++) {
          this.sunbeams[bi].visible = beamVis;
        }
      }

      const shadowTexel = (58 * 2) / 1024;
      const snapX = Math.round(this.px / shadowTexel) * shadowTexel;
      const snapZ = Math.round(this.pz / shadowTexel) * shadowTexel;
      const snapMoved =
        Math.abs(snapX - this.lastShadowSnapX) > 0.005 ||
        Math.abs(snapZ - this.lastShadowSnapZ) > 0.005;
      if (snapMoved) {
        const lDist = 72;
        this.sunLight.position.set(
          snapX + wl.lightDir.x * lDist,
          this.py + Math.max(26, wl.lightDir.y * lDist),
          snapZ + wl.lightDir.z * lDist,
        );
        this.sunLight.target.position.set(snapX, this.py, snapZ);
        this.sunLight.target.updateMatrixWorld();
        if (!this.isSoftwareGl) {
          this.lastShadowSnapX = snapX;
          this.lastShadowSnapZ = snapZ;
          this.renderer.shadowMap.needsUpdate = true;
        }
      } else if (!this.isSoftwareGl && this.frameCounter % 24 === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }

      // Master-Sword-inspired Viewmodel Stance, Draw, 3-Hit Combo & Slash Arc Animation!
      const drawLift = this.drawAnimTimer > 0 ? Math.sin((this.drawAnimTimer / 0.28) * Math.PI * 0.5) * 0.35 : 0;
      const swayX = moving && this.grounded ? Math.cos(this.bobTime * 0.5) * 0.025 : 0;
      const swayY = moving && this.grounded ? Math.sin(this.bobTime) * 0.02 : Math.sin(this.elapsed * 2.1) * 0.008;
      const slashMat = this.viewModels.slashArcMesh.material as THREE.MeshBasicMaterial;

      if (this.attackTimer > 0) {
        this.attackTimer -= dt;
        const p = 1 - Math.max(0, this.attackTimer / Math.max(0.01, this.attackDuration));
        const arc = Math.sin(p * Math.PI);
        if (this.attackHeavy) {
          this.viewModels.swordGroup.position.set(0.26 - arc * 0.22, -0.1 + arc * 0.26 - p * 0.32, -0.52 - arc * 0.14);
          this.viewModels.swordGroup.rotation.set(-0.2 - arc * 1.45, -0.22 + arc * 0.4, 0.12);
          slashMat.opacity = arc * 0.72;
          this.viewModels.slashArcMesh.rotation.z = Math.PI * 0.5 - p * 1.6;
        } else if (this.comboStep === 2) {
          // Backhand Left -> Right slash
          this.viewModels.swordGroup.position.set(-0.18 + p * 0.68, -0.28 + arc * 0.06, -0.58 - arc * 0.12);
          this.viewModels.swordGroup.rotation.set(-0.48 - arc * 0.55, 0.65 - p * 1.65, -0.92 + p * 1.25);
          slashMat.opacity = arc * 0.62;
          this.viewModels.slashArcMesh.rotation.z = -0.7 + p * 1.8;
        } else if (this.comboStep === 3) {
          // Lunging Hero Spin Finisher
          this.viewModels.swordGroup.position.set(0.45 - p * 0.85, -0.22, -0.62 - arc * 0.18);
          this.viewModels.swordGroup.rotation.set(-0.65 - arc * 0.35, -0.3 + p * 2.1, 1.15 - p * 2.1);
          slashMat.opacity = arc * 0.82;
          this.viewModels.slashArcMesh.rotation.z = p * 3.4;
        } else {
          // Combo 1: Crisp Diagonal Right -> Left slash
          this.viewModels.swordGroup.position.set(0.48 - p * 0.62, -0.22 - p * 0.14, -0.56 - arc * 0.12);
          this.viewModels.swordGroup.rotation.set(-0.36 - arc * 0.65, -0.46 + p * 1.45, 0.52 - p * 1.15);
          slashMat.opacity = arc * 0.58;
          this.viewModels.slashArcMesh.rotation.z = 0.85 - p * 1.9;
        }
      } else {
        slashMat.opacity = 0;
        this.viewModels.swordGroup.position.set(0.42 + swayX, -0.34 + swayY - drawLift, -0.58);
        this.viewModels.swordGroup.rotation.set(-0.34, -0.46, 0.28 + Math.sin(this.elapsed * 2) * 0.018);
      }

      this.viewModels.shieldGroup.position.set(
        this.isBlocking ? -0.2 : -0.46,
        this.isBlocking ? -0.18 : -0.34 + swayY * 0.6,
        this.isBlocking ? -0.46 : -0.56,
      );
      this.viewModels.relicGroup.rotation.y += dt * 1.8;

      this.updateRegionAndAtmosphere();
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.updateInteractionTarget();
      this.fogSaveTimer += dt;
      if (this.fogSaveTimer > 0.75) {
        this.fogSaveTimer = 0;
        const cell = `${Math.round(this.px / 10)},${Math.round(this.pz / 10)}`;
        if (!this.state.fogCells.includes(cell)) {
          this.state.fogCells.push(cell);
          this.callbacks.onStateMutated({ fogCells: [...this.state.fogCells] });
        }
      }
    }

    this.animateAmbientWorld(dt);
    this.pushHud(dt);
  }

  private isPlayerInWater(): boolean {
    for (const wz of FOREST_WATER_ZONES) {
      if (Math.hypot(this.px - wz.x, this.pz - wz.z) < wz.radius) return true;
    }
    return false;
  }

  private animateAmbientWorld(dt: number) {
    const inOverworld = !this.currentRegion.startsWith('dungeon_') && this.currentRegion !== 'camara_final';

    // Smoothly open chest lids + track single nearest unopened chest with pooled PointLight
    let nearestChest: ActiveChest | null = null;
    let nearestChestDist = 24;
    for (const c of this.chests) {
      const target = c.opened ? 1 : 0;
      if (Math.abs(target - c.openProgress) > 0.002) {
        c.openProgress = THREE.MathUtils.damp(c.openProgress, target, 5.5, dt);
        c.lidPivot.rotation.x = -c.openProgress * 1.85;
      }
      if (!c.opened && c.def.rarity !== 'normal') {
        const d = Math.hypot(c.def.x - this.px, c.def.z - this.pz);
        if (d < nearestChestDist) {
          nearestChestDist = d;
          nearestChest = c;
        }
      }
    }
    if (nearestChest) {
      const hex = nearestChest.def.rarity === 'jefe' ? 0xfbbf24 : nearestChest.def.rarity === 'secreto' ? 0x67e8f9 : 0xd4a24c;
      this.proximityChestLight.color.setHex(hex);
      this.proximityChestLight.position.set(
        nearestChest.def.x,
        forestTerrainHeight(nearestChest.def.x, nearestChest.def.z) + (nearestChest.def.yOffset ?? 0) + 1.0,
        nearestChest.def.z,
      );
      this.proximityChestLight.intensity = 1.65 + Math.sin(this.elapsed * 2.6 + nearestChest.def.x) * 0.45;
    } else {
      this.proximityChestLight.intensity = 0;
    }

    // Track nearest portal in active region with pooled PointLight
    let nearestPortal: ForestPortalDef | null = null;
    let nearestPortalDist = 34;
    for (const p of FOREST_PORTALS) {
      if (p.fromRegion !== this.currentRegion) continue;
      const d = Math.hypot(p.x - this.px, p.z - this.pz);
      if (d < nearestPortalDist) {
        nearestPortalDist = d;
        nearestPortal = p;
      }
    }
    if (nearestPortal) {
      this.proximityPortalLight.color.set(nearestPortal.color);
      this.proximityPortalLight.position.set(
        nearestPortal.x,
        forestTerrainHeight(nearestPortal.x, nearestPortal.z) + 3.2,
        nearestPortal.z,
      );
      this.proximityPortalLight.intensity = 2.6 + Math.sin(this.elapsed * 2.1) * 0.35;
    } else {
      this.proximityPortalLight.intensity = 0;
    }

    if (inOverworld) {
      // Animate Great Tree expressive blinking eyelids, eyebrows, player-tracking pupils, speaking jaw, beard & spores
      if (this.heartTreeRig) {
        const rig = this.heartTreeRig;
        this.blinkTimer -= dt;
        let lidClose = this.treeSpeaking ? -0.34 + Math.sin(this.elapsed * 3.1) * 0.08 : -0.52;
        if (this.blinkTimer <= 0) {
          const b = Math.max(0, -this.blinkTimer / 0.24);
          lidClose = b < 0.5 ? THREE.MathUtils.lerp(-0.52, 0.38, b * 2) : THREE.MathUtils.lerp(0.38, -0.52, (b - 0.5) * 2);
          if (this.blinkTimer < -0.24) {
            this.blinkTimer = this.treeSpeaking ? 2.1 + Math.random() * 1.8 : 3.4 + Math.random() * 2.8;
          }
        }
        rig.eyelidL.rotation.x = lidClose;
        rig.eyelidR.rotation.x = lidClose;

        const browLift = this.treeSpeaking ? 0.14 + Math.sin(this.elapsed * 5.2) * 0.09 : Math.sin(this.elapsed * 1.1) * 0.04;
        const browTilt = this.treeSpeaking ? 0.10 * Math.sin(this.elapsed * 2.7) : 0.03;
        rig.browL.position.y = 8.05 + browLift;
        rig.browR.position.y = 8.05 + browLift;
        rig.browL.rotation.z = -browTilt;
        rig.browR.rotation.z = browTilt;

        const pdx = this.px;
        const pdz = this.pz + 24;
        const pdist = Math.hypot(pdx, pdz);
        const trackAmt = pdist < 42 ? Math.max(-1, Math.min(1, pdx / 18)) : Math.sin(this.elapsed * 0.45) * 0.35;
        rig.pupilL.position.x = -1.38 + trackAmt * 0.14;
        rig.pupilR.position.x = 1.38 + trackAmt * 0.14;
        const trackY = pdist < 42 ? Math.max(-0.08, Math.min(0.08, (this.py - 6.8) * 0.015)) : 0;
        rig.pupilL.position.y = 6.82 + trackY;
        rig.pupilR.position.y = 6.82 + trackY;

        const speakWave = this.treeSpeaking
          ? Math.abs(Math.sin(this.elapsed * 8.6)) * 0.34 + Math.sin(this.elapsed * 15.2) * 0.06
          : Math.sin(this.elapsed * 1.25) * 0.05;
        rig.mouthPivot.position.y = 3.25 + speakWave;
        rig.mouthPivot.rotation.x = this.treeSpeaking ? -speakWave * 0.42 : 0;
        rig.beardGroup.position.y = Math.sin(this.elapsed * (this.treeSpeaking ? 4.4 : 1.15)) * (this.treeSpeaking ? 0.08 : 0.03);
        rig.faceGroup.position.y = Math.sin(this.elapsed * 0.95) * 0.05;

        const unlocked = Boolean(this.state.altarUnlocked || this.state.inventory.llave_arbol_ancestral);
        const eyePulse = this.treeSpeaking ? 1.85 + Math.sin(this.elapsed * 6.5) * 0.45 : 1.25 + Math.sin(this.elapsed * 1.8) * 0.25;
        rig.irisMat.emissiveIntensity = eyePulse;
        rig.eyeLight.intensity = this.treeSpeaking ? 4.8 + Math.sin(this.elapsed * 6.2) * 0.9 : 3.4 + Math.sin(this.elapsed * 1.6) * 0.45;
        const bMat = rig.sealBarrier.material as THREE.MeshBasicMaterial;
        bMat.opacity = THREE.MathUtils.damp(bMat.opacity, unlocked ? 0.08 : 0.44 + Math.sin(this.elapsed * 2.2) * 0.08, 4, dt);
        bMat.color.setHex(unlocked ? 0x6ee7b7 : 0xf59e0b);
        rig.mouthGlowMat.emissiveIntensity = unlocked ? 1.65 + (this.treeSpeaking ? Math.abs(Math.sin(this.elapsed * 7)) * 0.45 : 0) : (this.treeSpeaking ? 0.72 + Math.abs(Math.sin(this.elapsed * 7)) * 0.32 : 0.35);

        for (let i = 0; i < rig.spores.length; i++) {
          const sp = rig.spores[i];
          const a = sp.angle + this.elapsed * sp.speed;
          sp.mesh.position.set(
            Math.cos(a) * sp.radius,
            sp.y + Math.sin(this.elapsed * 1.3 + i) * 0.65,
            Math.sin(a) * sp.radius + 3.0,
          );
        }
      }

      // Animate Altar of the Three Seals orbs, key crystal & ritual beam
      if (this.altarRig) {
        const hasRaices = Boolean(this.state.inventory.reliquia_raices);
        const hasAguas = Boolean(this.state.inventory.reliquia_aguas);
        const hasNiebla = Boolean(this.state.inventory.reliquia_niebla);
        const seals = (hasRaices ? 1 : 0) + (hasAguas ? 1 : 0) + (hasNiebla ? 1 : 0);
        const altarDone = Boolean(this.state.altarUnlocked || this.state.inventory.llave_arbol_ancestral);

        const updateOrb = (mesh: THREE.Mesh, active: boolean) => {
          mesh.rotation.y += dt * (active ? 2.4 : 0.6);
          mesh.position.y = 3.2 + Math.sin(this.elapsed * 2.4) * (active ? 0.16 : 0.05);
          (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = active ? 1.7 : 0.16;
        };
        updateOrb(this.altarRig.sealOrbs.raices, hasRaices);
        updateOrb(this.altarRig.sealOrbs.aguas, hasAguas);
        updateOrb(this.altarRig.sealOrbs.niebla, hasNiebla);

        this.altarRig.keyCrystal.visible = !altarDone;
        this.altarRig.keyCrystal.rotation.y += dt * (seals >= 3 ? 3.2 : 1.0);
        this.altarRig.keyCrystal.position.y = 3.1 + Math.sin(this.elapsed * 2.2) * 0.14;
        if (this.altarCinematicTimer <= 0) {
          const targetBeam = !altarDone && seals >= 3 ? 0.24 + Math.sin(this.elapsed * 3) * 0.08 : 0.0;
          (this.altarRig.beamMesh.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.damp(
            (this.altarRig.beamMesh.material as THREE.MeshBasicMaterial).opacity,
            targetBeam,
            3.5,
            dt,
          );
        }
      }

      if (this.grassInst) {
        this.grassInst.position.x = Math.sin(this.elapsed * 1.35) * 0.08;
      }

      for (const n of this.npcs) {
        if (n.def.isTree) continue;
        const dist = Math.hypot(this.px - n.def.x, this.pz - n.def.z);
        if (dist < 10) {
          const targetYaw = Math.atan2(this.px - n.def.x, this.pz - n.def.z);
          n.root.rotation.y = THREE.MathUtils.lerp(n.root.rotation.y, targetYaw, dt * 3.5);
        }
        if (dist < 28) {
          n.head.rotation.y = Math.sin(this.elapsed * 0.9 + n.def.x) * 0.09;
        }
      }

      if (this.puzzleBridge) {
        const targetY = this.state.solvedPuzzles.includes('sw_bridge') ? 0.35 : -2.6;
        if (Math.abs(this.puzzleBridge.position.y - targetY) > 0.01) {
          this.puzzleBridge.position.y = THREE.MathUtils.damp(this.puzzleBridge.position.y, targetY, 3.5, dt);
        }
      }

      if (this.waterfallMesh) {
        const wfMat = this.waterfallMesh.material as THREE.MeshBasicMaterial;
        if (wfMat.map) wfMat.map.offset.y -= dt * 1.35;
        wfMat.opacity = 0.66 + Math.sin(this.elapsed * 5) * 0.07;
      }
      for (let i = 0; i < this.waterfallMistSprites.length; i++) {
        const sp = this.waterfallMistSprites[i];
        sp.position.y = 0.9 + ((this.elapsed * 0.8 + i * 0.6) % 2.4);
        sp.scale.setScalar(4.8 + Math.sin(this.elapsed * 1.4 + i) * 0.8);
      }
      for (const wp of this.waterPonds) {
        const wm = wp.material as THREE.MeshPhysicalMaterial;
        if (wm.map) {
          wm.map.offset.x += dt * 0.04;
          wm.map.offset.y += dt * 0.03;
        }
      }
      for (let i = 0; i < this.butterflies.length; i++) {
        const bf = this.butterflies[i];
        const t = this.elapsed * 1.15 + bf.phase;
        bf.group.position.set(bf.cx + Math.cos(t) * bf.radius, bf.cy + Math.sin(t * 2.2) * 0.45, bf.cz + Math.sin(t * 0.9) * bf.radius);
        bf.group.rotation.y = -t;
        const flap = Math.sin(this.elapsed * 22 + bf.phase) * 0.95;
        bf.wingL.rotation.y = flap;
        bf.wingR.rotation.y = -flap;
      }
      for (let i = 0; i < this.sunbeams.length; i++) {
        const bm = this.sunbeams[i].material as THREE.MeshBasicMaterial;
        bm.opacity = 0.052 + Math.sin(this.elapsed * 0.55 + i) * 0.018;
      }

      for (const d of this.wildlifeDeer) {
        const dist = Math.hypot(d.x - this.px, d.z - this.pz);
        if (dist < 11) d.fleeTimer = 3.4;
        const isFleeing = d.fleeTimer > 0;
        if (isFleeing) {
          d.fleeTimer -= dt;
          const a = Math.atan2(d.x - this.px, d.z - this.pz);
          d.yaw = a;
          d.x += Math.sin(a) * 7.2 * dt;
          d.z += Math.cos(a) * 7.2 * dt;
          d.x = Math.max(-88, Math.min(88, d.x));
          d.z = Math.max(-88, Math.min(88, d.z));
          d.gaitPhase += dt * 13;
          d.headPivot.rotation.x = 0.0;
        } else {
          d.gaitPhase = THREE.MathUtils.damp(d.gaitPhase, 0, 5, dt);
          d.headPivot.rotation.x = Math.max(0, Math.sin(this.elapsed * 0.8 + d.homeX)) * 0.42;
        }
        d.legs.forEach((lg, idx) => {
          lg.rotation.x = isFleeing ? Math.sin(d.gaitPhase + (idx % 2 === 0 ? 0 : Math.PI) + (idx >= 2 ? 0.6 : 0)) * 0.58 : 0;
        });
        d.group.position.set(d.x, forestTerrainHeight(d.x, d.z), d.z);
        d.group.rotation.y = d.yaw;
      }

      for (const b of this.birds) {
        if (!b.flying && Math.hypot(b.x - this.px, b.z - this.pz) < 7.5) {
          b.flying = true;
          b.vx = (Math.random() - 0.5) * 9;
          b.vz = (Math.random() - 0.5) * 9;
        }
        if (b.flying) {
          b.x += b.vx * dt;
          b.z += b.vz * dt;
          b.y += 4.5 * dt;
          b.group.position.set(b.x, b.y, b.z);
          const flap = Math.sin(this.elapsed * 18) * 0.7;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;
          if (b.y > 45) b.group.visible = false;
        }
      }

      if (this.spiritDeer) {
        const canShow = this.stillSeconds > 4.0;
        if (canShow && !this.spiritDeer.group.visible) {
          this.spiritDeer.group.visible = true;
          const sx = this.px - Math.sin(this.yaw) * 11;
          const sz = this.pz - Math.cos(this.yaw) * 11;
          this.spiritDeer.group.position.set(sx, forestTerrainHeight(sx, sz), sz);
          this.spiritDeer.group.lookAt(this.px, forestTerrainHeight(sx, sz), this.pz);
          if (!this.state.spiritDeerSeen) {
            this.state.spiritDeerSeen = true;
            this.audio.sfxRelic();
            this.callbacks.onSpiritDeerEncounter();
          }
        } else if (!canShow && this.spiritDeer.group.visible && this.stillSeconds < 0.2) {
          this.spiritDeer.group.visible = false;
        }
        if (this.spiritDeer.group.visible) {
          this.spiritDeer.headPivot.rotation.x = Math.sin(this.elapsed * 1.3) * 0.08;
        }
      }
    } else {
      if (this.spiritDeer?.group.visible) this.spiritDeer.group.visible = false;
      if (this.templeWaterMesh && this.currentRegion === 'dungeon_aguas') {
        const solved = this.state.solvedPuzzles.includes('door_aguas');
        this.templeWaterMesh.position.y = THREE.MathUtils.damp(this.templeWaterMesh.position.y, solved ? -0.45 : 0.35, 2.5, dt);
      }
      for (const [k, door] of Object.entries(this.sealedDoors)) {
        const open = this.state.solvedPuzzles.includes(`door_${k}`);
        door.position.y = THREE.MathUtils.damp(door.position.y, open ? -6.8 : 4, 3.4, dt);
        door.visible = door.position.y > -5.5;
      }
      if (this.illusionWall && this.currentRegion === 'dungeon_niebla') {
        const illSolved = this.state.solvedPuzzles.includes('illusion_niebla');
        this.illusionWall.position.y = THREE.MathUtils.damp(this.illusionWall.position.y, illSolved ? -6.5 : 4, 4.0, dt);
        this.illusionWall.visible = this.illusionWall.position.y > -5.5;
      }
    }

    // Bob magical collectibles (keep forest mushrooms naturally planted on soil!)
    for (const col of this.collectibles) {
      if (!col.collected && col.def.itemId !== 'seta_bosque') {
        col.mesh.rotation.y += dt * 1.8;
        col.mesh.position.y = col.baseY + Math.sin(this.elapsed * 2.4 + col.def.x) * 0.16;
      }
    }

    // Animate puzzle switches
    for (const s of this.switches) {
      s.mesh.rotation.y += dt * (s.activated ? 2.6 : 0.8);
    }

    // Relic pulse wave
    if (this.relicPulseMesh && this.relicPulseTimer > 0) {
      this.relicPulseTimer -= dt;
      const u = 1 - Math.max(0, this.relicPulseTimer / 0.55);
      const sc = 1 + u * 13;
      this.relicPulseMesh.scale.set(sc, sc, 1);
      (this.relicPulseMesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.72;
    }

    // Pooled floating particles update (zero runtime mesh/material allocation)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy -= 9 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const sc = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(sc);
      if (p.life <= 0) {
        p.mesh.visible = false;
        this.particlePool.push(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number) {
    for (const e of this.enemies) {
      if (e.dead) {
        if (e.deathTimer > 0) {
          e.deathTimer -= dt;
          const collapse = 1 - Math.max(0, e.deathTimer / 0.85);
          e.rig.body.rotation.x = collapse * (Math.PI * 0.48);
          e.rig.group.position.y = e.y - collapse * 0.55;
          if (e.deathTimer <= 0) e.rig.group.visible = false;
        }
        continue;
      }
      // Only tick AI when in same region and within reasonable proximity
      if (detectForestRegion(e.x, e.z) !== this.currentRegion) continue;
      const dx = this.px - e.x;
      const dz = this.pz - e.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 56 && !e.def.isBoss) continue;

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.hurtTimer = Math.max(0, e.hurtTimer - dt);
      e.rig.hitMat.emissive.setHex(e.hurtTimer > 0 ? 0xffffff : e.aiState === 'windup' ? 0xf59e0b : 0x000000);
      e.rig.hitMat.emissiveIntensity = e.hurtTimer > 0 ? 0.65 : e.aiState === 'windup' ? 0.55 : 0;

      // Apply knockback decay
      if (Math.hypot(e.knockX, e.knockZ) > 0.1) {
        e.x += e.knockX * dt;
        e.z += e.knockZ * dt;
        e.knockX *= 0.85;
        e.knockZ *= 0.85;
      }

      const aggroR = e.def.isBoss ? 34 : 19;
      const atkR = e.def.kind === 'boss_malvorn' ? 6.4 : e.def.isBoss ? 5.2 : 2.9;

      // Determine dungeon sanctum bounds, open doorway funneling & sealed gate lock
      const bossDoorMap: Record<
        string,
        {
          doorKey: string | null;
          minX: number;
          maxX: number;
          minZ: number;
          closedMaxZ: number;
          openMaxZ: number;
          doorX?: number;
          doorZ?: number;
        }
      > = {
        boss_raices: {
          doorKey: 'door_raices',
          minX: -265,
          maxX: -215,
          minZ: -35,
          closedMaxZ: -6.8,
          openMaxZ: 34,
          doorX: -240,
          doorZ: -4,
        },
        boss_aguas: {
          doorKey: 'door_aguas',
          minX: 215,
          maxX: 265,
          minZ: -35,
          closedMaxZ: -6.8,
          openMaxZ: 34,
          doorX: 240,
          doorZ: -4,
        },
        boss_niebla: {
          doorKey: 'door_niebla',
          minX: -25,
          maxX: 25,
          minZ: -285,
          closedMaxZ: -258.8,
          openMaxZ: -216,
          doorX: 0,
          doorZ: -256,
        },
        boss_malvorn: {
          doorKey: null,
          minX: -30,
          maxX: 30,
          minZ: -502,
          closedMaxZ: -438,
          openMaxZ: -438,
        },
      };
      const sanctum = bossDoorMap[e.def.id];
      const gateClosed = Boolean(sanctum?.doorKey && !this.state.solvedPuzzles.includes(sanctum.doorKey));

      if (gateClosed && sanctum) {
        // Strictly dormant behind the closed rune gate — NEVER attacks or clips through the sealed door
        e.aiState = 'patrol';
        e.knockX = 0;
        e.knockZ = 0;
        e.x = THREE.MathUtils.clamp(e.x, sanctum.minX, sanctum.maxX);
        e.z = THREE.MathUtils.clamp(e.z, sanctum.minZ, sanctum.closedMaxZ);
        e.rig.group.rotation.y = Math.sin(this.elapsed * 0.65 + e.def.x) * 0.25;
      } else if (e.aiState === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.aiState = 'recover';
          e.stateTimer = 0.6;
          if (dist < atkR + 1.2 && this.playerInvulnTimer <= 0) {
            if (this.isBlocking) {
              this.audio.sfxBlock();
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.08);
              this.playerInvulnTimer = 0.45;
            } else {
              this.audio.sfxHurt();
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.18);
              this.state.hp = Math.max(0, this.state.hp - 1);
              this.playerInvulnTimer = 1.35;
              this.damageFlash = 0.42;
              this.callbacks.onStateMutated({ hp: this.state.hp });
              if (this.state.hp <= 0) {
                this.state.stats.deaths += 1;
                this.callbacks.onPlayerDied();
              }
            }
          }
        }
      } else if (e.aiState === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.aiState = 'chase';
      } else if (dist < aggroR) {
        e.aiState = 'chase';
        if (e.def.speed > 0 && dist > atkR * 0.82) {
          const speedBoost = e.def.kind === 'boss_malvorn' ? 1 + (e.phase - 1) * 0.25 : 1;
          let targetX = this.px;
          let targetZ = this.pz;
          // Once the rune gate lowers, guide the boss smoothly through the 10-unit archway instead of pushing against side walls
          if (sanctum && sanctum.doorX !== undefined && sanctum.doorZ !== undefined) {
            const bossNorthOfDoor = e.z < sanctum.doorZ - 0.5;
            const playerSouthOfDoor = this.pz > sanctum.doorZ + 0.5;
            const bossSouthOfDoor = e.z > sanctum.doorZ + 0.5;
            const playerNorthOfDoor = this.pz < sanctum.doorZ - 0.5;
            if ((bossNorthOfDoor && playerSouthOfDoor) || (bossSouthOfDoor && playerNorthOfDoor)) {
              if (Math.abs(e.x - sanctum.doorX) > 2.1 || Math.abs(e.z - sanctum.doorZ) > 1.8) {
                targetX = sanctum.doorX;
                targetZ = bossNorthOfDoor ? sanctum.doorZ + 2.2 : sanctum.doorZ - 2.2;
              }
            }
          }
          const moveDx = targetX - e.x;
          const moveDz = targetZ - e.z;
          const moveDist = Math.max(0.01, Math.hypot(moveDx, moveDz));
          e.x += (moveDx / moveDist) * e.def.speed * speedBoost * dt;
          e.z += (moveDz / moveDist) * e.def.speed * speedBoost * dt;
        }
        e.rig.group.rotation.y = Math.atan2(dx, dz);
        if (dist < atkR && e.attackCooldown <= 0) {
          e.aiState = 'windup';
          e.stateTimer = e.def.isBoss ? 0.55 : 0.42;
          e.attackCooldown = e.def.isBoss ? 1.55 / (e.phase * 0.45 + 0.55) : 1.7;
        }
      } else if (e.def.patrolRadius > 0) {
        e.patrolAngle += dt * 0.45;
        e.x = e.def.x + Math.cos(e.patrolAngle) * e.def.patrolRadius * 0.5;
        e.z = e.def.z + Math.sin(e.patrolAngle) * e.def.patrolRadius * 0.5;
      }

      // Clamp room bounds & slide cleanly around active dungeon walls / pillars (no invisible barriers!)
      if (sanctum) {
        e.x = THREE.MathUtils.clamp(e.x, sanctum.minX, sanctum.maxX);
        e.z = THREE.MathUtils.clamp(e.z, sanctum.minZ, gateClosed ? sanctum.closedMaxZ : sanctum.openMaxZ);
      } else if (e.def.region === 'dungeon_raices') {
        e.x = THREE.MathUtils.clamp(e.x, -265, -215);
        e.z = THREE.MathUtils.clamp(e.z, this.state.solvedPuzzles.includes('door_raices') ? -35 : -1.5, 34);
      } else if (e.def.region === 'dungeon_aguas') {
        e.x = THREE.MathUtils.clamp(e.x, 215, 265);
        e.z = THREE.MathUtils.clamp(e.z, this.state.solvedPuzzles.includes('door_aguas') ? -35 : -1.5, 34);
      } else if (e.def.region === 'dungeon_niebla') {
        e.x = THREE.MathUtils.clamp(e.x, -25, 25);
        e.z = THREE.MathUtils.clamp(e.z, this.state.solvedPuzzles.includes('door_niebla') ? -285 : -253.5, -216);
      }

      // Resolve wall & pillar sliding inside dungeons / final chamber so bosses pass smoothly through open doors
      if (!gateClosed && (e.def.region.startsWith('dungeon_') || e.def.region === 'camara_final')) {
        const eRad = e.def.isBoss ? 1.45 : 0.72;
        for (let pass = 0; pass < 2; pass++) {
          for (const b of this.boxCols) {
            if (b.active && !b.active()) continue;
            const closestX = Math.max(b.minX, Math.min(b.maxX, e.x));
            const closestZ = Math.max(b.minZ, Math.min(b.maxZ, e.z));
            const cdx = e.x - closestX;
            const cdz = e.z - closestZ;
            const cdist = Math.hypot(cdx, cdz);
            if (cdist < eRad && cdist > 0.0001) {
              const push = eRad - cdist;
              e.x += (cdx / cdist) * push;
              e.z += (cdz / cdist) * push;
            }
          }
          for (const c of this.circleCols) {
            if (c.active && !c.active()) continue;
            const cdx = e.x - c.x;
            const cdz = e.z - c.z;
            const cdist = Math.hypot(cdx, cdz);
            const minD = c.r + eRad;
            if (cdist < minD && cdist > 0.0001) {
              const push = minD - cdist;
              e.x += (cdx / cdist) * push;
              e.z += (cdz / cdist) * push;
            }
          }
        }
      }

      const hoverOffset = e.rig.floating ? Math.sin(this.elapsed * 2.1 + e.def.x) * 0.34 + 0.18 : 0;
      e.y = forestTerrainHeight(e.x, e.z);
      e.rig.group.position.set(e.x, e.y + hoverOffset, e.z);
      const isWindup = e.aiState === 'windup';
      const bob = Math.sin(this.elapsed * 5.8 + e.def.x) * (e.aiState === 'chase' ? 0.42 : 0.14);
      e.rig.limbL.rotation.x = isWindup ? -0.95 : bob;
      e.rig.limbR.rotation.x = isWindup ? -1.45 : -bob;
      if (e.rig.legL && e.rig.legR) {
        e.rig.legL.rotation.x = -bob * 0.85;
        e.rig.legR.rotation.x = bob * 0.85;
      }
      if (e.rig.weakPoint) {
        const pulse = 1.0 + Math.sin(this.elapsed * (e.def.isBoss ? 4.2 : 2.8)) * 0.1;
        e.rig.weakPoint.scale.setScalar(pulse);
      }
      if (e.rig.auraHalo) {
        e.rig.auraHalo.rotation.z += dt * (e.def.kind === 'boss_malvorn' ? 0.55 : 0.85);
      }
      if (e.rig.tendrils) {
        e.rig.tendrils.forEach((t, i) => {
          t.rotation.z = Math.sin(this.elapsed * 2.1 + i * 1.4) * 0.12;
          t.rotation.x = Math.cos(this.elapsed * 1.7 + i * 1.1) * 0.08;
        });
      }
      if (e.rig.crystals) {
        const orbitR = e.def.kind === 'boss_malvorn' ? 5.6 : 4.1;
        e.rig.crystals.forEach((c, i) => {
          const a = this.elapsed * (1.3 + e.phase * 0.5) + (i / e.rig.crystals!.length) * Math.PI * 2;
          c.position.x = Math.cos(a) * orbitR;
          c.position.z = Math.sin(a) * orbitR;
          c.position.y = (e.def.kind === 'boss_malvorn' ? 5.4 : 4.0) + Math.sin(this.elapsed * 2.4 + i) * 0.35;
        });
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.vy -= 6.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let hit = false;
      if (p.fromPlayer) {
        for (const e of this.enemies) {
          if (e.dead) continue;
          const r = e.def.isBoss ? 3.2 : 1.45;
          if (Math.hypot(e.x - p.x, e.z - p.z) < r && Math.abs(e.y + 1.6 - p.y) < 3.5) {
            this.damageEnemy(e, p.damage, false);
            hit = true;
            break;
          }
        }
      }
      if (hit || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateInteractionTarget() {
    let best: { target: InteractTarget; dist: number } | null = null;
    const consider = (x: number, z: number, maxD: number, target: InteractTarget) => {
      const d = Math.hypot(x - this.px, z - this.pz);
      if (d <= maxD && (!best || d < best.dist)) {
        best = { target, dist: d };
      }
    };

    for (const c of this.chests) {
      if (!c.opened) consider(c.def.x, c.def.z, 4.8, { kind: 'chest', def: c.def, prompt: `Abrir ${c.def.label}` });
    }
    for (const col of this.collectibles) {
      if (!col.collected) {
        const it = FOREST_ITEMS[col.def.itemId];
        consider(col.def.x, col.def.z, 3.8, { kind: 'collectible', def: col.def, prompt: `Recoger ${it?.name ?? 'Objeto'}` });
      }
    }
    for (const p of FOREST_PORTALS) {
      if (p.fromRegion === this.currentRegion) {
        consider(p.x, p.z, 5.2, { kind: 'portal', def: p, prompt: p.label });
      }
    }
    for (const n of this.npcs) {
      const maxD = n.def.isTree ? 10.0 : 5.4;
      consider(n.def.x, n.def.z, maxD, { kind: 'npc', def: n.def, prompt: `Hablar con ${n.def.name}` });
    }
    for (const ins of FOREST_INSCRIPTIONS) {
      consider(ins.x, ins.z, 4.8, { kind: 'inscription', def: ins, prompt: `Leer ${ins.title}` });
    }
    for (const sw of this.switches) {
      if (!sw.activated) consider(sw.x, sw.z, 4.8, { kind: 'switch', id: sw.id, prompt: `Activar ${sw.label}` });
    }
    if (this.currentRegion === 'sendero' || this.currentRegion === 'corazon') {
      const seals = countDungeonRelics(this.state.inventory);
      const altarDone = Boolean(this.state.altarUnlocked || this.state.inventory.llave_arbol_ancestral);
      const altarPrompt = altarDone
        ? 'Altar Ancestral (Sellos entregados)'
        : seals >= 3
          ? 'Ofrecer los 3 Sellos y forjar la Llave'
          : `Altar de los Sellos (${seals}/3)`;
      consider(ALTAR_SELLOS_SPOT.x, ALTAR_SELLOS_SPOT.z, 6.2, { kind: 'altar', prompt: altarPrompt });
    }
    this.nearestInteract = best ? (best as { target: InteractTarget }).target : null;
  }

  private pushHud(dt: number) {
    this.hudTimer += dt;
    if (this.hudTimer < 0.08) return;
    this.hudTimer = 0;
    const regDef = LOST_FOREST_REGIONS[this.currentRegion];
    const boss =
      this.enemies.find((e) => {
        if (e.dead || !e.def.isBoss || e.def.region !== this.currentRegion) return false;
        if (e.def.region.startsWith('dungeon_')) {
          const doorKey = `door_${e.def.region.replace('dungeon_', '')}`;
          return this.state.solvedPuzzles.includes(doorKey);
        }
        return true;
      }) ?? null;
    let dungeonTrial: ForestHudSnapshot['dungeonTrial'] = null;
    if (
      this.currentRegion === 'dungeon_raices' ||
      this.currentRegion === 'dungeon_aguas' ||
      this.currentRegion === 'dungeon_niebla'
    ) {
      const group = this.currentRegion.replace('dungeon_', '');
      const variant = ((this.state.dungeonVariants?.[this.currentRegion] ?? 0) % 3 + 3) % 3;
      const tDef = DUNGEON_TRIAL_DEFS[variant as 0 | 1 | 2];
      const sws = this.switches.filter((s) => s.group === group);
      const doneCount = sws.filter((s) => s.activated).length;
      const timeLeft = tDef.timeLimitSec ? Math.round(this.dungeonTimers[this.currentRegion] ?? tDef.timeLimitSec) : null;
      dungeonTrial = {
        name: tDef.name,
        hint: tDef.hint,
        progress: this.state.solvedPuzzles.includes(`door_${group}`) ? 'Compuerta abierta' : `${doneCount}/${sws.length}`,
        timeLeft: this.state.solvedPuzzles.includes(`door_${group}`) ? null : timeLeft,
      };
    }
    this.callbacks.onHudUpdate({
      region: this.currentRegion,
      regionName: regDef.name,
      regionSubtitle: regDef.subtitle,
      hp: Math.round(this.state.hp),
      maxHp: this.state.maxHp,
      stamina: Math.round(this.stamina),
      arrows: this.state.arrows,
      activeTool: this.state.activeTool,
      equippedWeapon: this.state.equippedWeapon,
      equippedShield: this.state.equippedShield,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      interactPrompt: this.nearestInteract?.prompt ?? null,
      activeBoss: boss ? { name: boss.def.name, hp: Math.round(boss.hp), maxHp: boss.maxHp, phase: boss.phase } : null,
      dungeonTrial,
      introActive: this.introActive,
      introShot: this.introElapsed < 2.2 ? 1 : this.introElapsed < 4.8 ? 2 : 3,
      introTitleVisible: this.introTitleVisible,
      isBlocking: this.isBlocking,
      inWater: this.isPlayerInWater(),
      damageFlash: this.damageFlash,
      hitMarker: this.hitFlash,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = () => {
    if (this.disposed) return;
    const nowMs = performance.now();
    if (!this.isSoftwareGl && !shouldRenderPacedFrame(this.lastPacedRenderAt, nowMs, 60)) {
      this.frameId = requestAnimationFrame(this.loop);
      return;
    }
    this.lastPacedRenderAt = nowMs;
    const rawFrameMs = Math.min(80, Math.max(4, nowMs - this.lastLoopPerfMs));
    this.lastLoopPerfMs = nowMs;
    this.smoothFrameMs = this.smoothFrameMs * 0.92 + rawFrameMs * 0.08;
    this.frameCounter++;

    if (!this.isSoftwareGl && this.elapsed > 4.0 && this.frameCounter % 60 === 0 && getGraphicsQualityMode() === 'auto') {
      const crispFloor = 1.0;
      if (this.smoothFrameMs > 28 && this.currentPixelRatio > crispFloor) {
        this.currentPixelRatio = Math.max(crispFloor, +(this.currentPixelRatio - 0.15).toFixed(2));
        this.renderer.setPixelRatio(this.currentPixelRatio);
        this.onResize();
      } else if (this.smoothFrameMs < 16.5 && this.currentPixelRatio < this.targetMaxPixelRatio) {
        this.currentPixelRatio = Math.min(this.targetMaxPixelRatio, +(this.currentPixelRatio + 0.1).toFixed(2));
        this.renderer.setPixelRatio(this.currentPixelRatio);
        this.onResize();
      }
    }

    const dt = Math.min(0.05, this.clock.getDelta());
    this.tick(dt);
    this.renderer.render(this.scene, this.camera);
    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unsubscribeGraphics?.();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('touchstart', this.onTouchStart);
    dom.removeEventListener('touchmove', this.onTouchMove);
    dom.removeEventListener('touchend', this.onTouchEnd);
    dom.removeEventListener('touchcancel', this.onTouchEnd);
    this.audio.dispose();
    this.textures.dispose();
    this.particleGeo.dispose();
    this.arrowGeo.dispose();
    this.arrowMat.dispose();
    this.particleMatCache.forEach((m) => m.dispose());
    this.particleMatCache.clear();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
        else m.material?.dispose();
      }
    });
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
