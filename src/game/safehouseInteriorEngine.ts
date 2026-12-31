/**
 * Multi-room PBR Three.js engine for the player's Safehouse interior.
 *
 * Key architectural features:
 *  - Exact segmented walls with open framed doorways (>= 2.4m wide), wooden
 *    architraves, baseboards, ceilings, and crisp room signage plaques.
 *  - Portal/room-level visibility culling (`getVisibleRoomsFrom`) in walk mode;
 *    dollhouse cutaway (ceilings hidden) in Decorate / Edit mode.
 *  - Reuses live room anchors (`buildGrowBayAnchor`, `buildVaultBayAnchor`,
 *    `buildGarageBayAnchor` with `createPremiumCar3D`) without mutating core
 *    grow, vault, or car workshop APIs.
 *  - `setPaused(boolean)` cleanly pauses rendering & input while a nested 3D
 *    overlay (GrowRoom3D, VaultRoom3D, CarWorkshopView) is active on top.
 *  - `detectSoftwareGl()` guard disables shadows, locks pixelRatio=1, and paces
 *    frames via GPU fenceSync.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { getClanDisplayName } from '../shared/clans.ts';
import {
  DECOR_CATALOG_BY_ID,
  DOORWAY_DEFS,
  EXPANSION_WINGS,
  EXPANSION_WINGS_BY_ID,
  ROOM_DEFS,
  ROOM_ORDER,
  clampInsideSafehouse,
  getRotatedFootprint,
  getUnlockedSafehouseBounds,
  isFacingTarget,
  isRoomAbandoned,
  isRoomUnlocked,
  snapToGrid,
  validateDecorPlacement,
  type SafehouseExpansionId,
  type SafehouseLayoutState,
  type SafehouseRoomId,
} from '../shared/safehouseLayout.ts';
import type { GrowPotInfo, PlayerCarInfo, SafehouseRemotePlayer } from '../shared/types.ts';
import { detectSoftwareGl } from './threeShared.ts';
import { SafehouseMaterialLibrary } from './safehouseMaterials3D.ts';
import {
  buildDecorItem3D,
  buildGarageBayAnchor,
  buildGrowBayAnchor,
  buildVaultBayAnchor,
} from './safehouseModels3D.ts';

export type SafehouseInteractId =
  | 'grow_bay'
  | 'vault_bay'
  | 'garage_bay'
  | 'door_exit'
  | 'expansion_lounge'
  | 'expansion_studio'
  | 'expansion_kitchen'
  | 'expansion_bathroom'
  | 'expansion_gym'
  | 'expansion_cinema';

export interface InteractHint {
  id: SafehouseInteractId;
  label: string;
  sublabel: string;
  actionLabel: string;
}

export interface EngineCallbacks {
  onRoomChange: (roomId: SafehouseRoomId) => void;
  onInteractHint: (hint: InteractHint | null) => void;
  onInteract: (id: SafehouseInteractId) => void;
  onPlacementClick: (x: number, z: number, valid: boolean, reason?: string) => void;
  onGhostPreviewChange?: (preview: { x: number; z: number; valid: boolean; reason?: string } | null) => void;
  onSelectPlacedItem: (instanceId: string | null) => void;
  onDebugStats?: (stats: { room: SafehouseRoomId; visibleRooms: number; placed: number }) => void;
}

export interface EditPreviewState {
  mode: 'explore' | 'edit';
  catalogId: string | null;
  rotSteps: 0 | 1 | 2 | 3;
  gridSnap: boolean;
  selectedInstanceId: string | null;
  initialGhostPos?: { x: number; z: number } | null;
}

interface RoomSurfaceRefs {
  group: THREE.Group;
  floor: THREE.Mesh;
  walls: THREE.Mesh[];
  ceiling: THREE.Mesh;
}

interface RemoteAvatarRef {
  uid: string;
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  badgeTex: THREE.CanvasTexture;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  curX: number;
  curZ: number;
  curYaw: number;
  moving: boolean;
  roomId: string;
  walkPhase: number;
  displayKey: string;
}

const INTERACT_POINTS: Array<{
  id: SafehouseInteractId;
  x: number;
  z: number;
  radius: number;
  label: string;
  sublabel: string;
  actionLabel: string;
  requiresLocked?: SafehouseExpansionId;
  minFacingDot?: number;
}> = [
  {
    id: 'grow_bay',
    x: 0,
    z: -7.5,
    radius: 3.1,
    label: 'Cuarto de Cultivo',
    sublabel: '3 macetas en tiempo real · Riego y cosecha',
    actionLabel: 'Abrir cultivo 3D',
  },
  {
    id: 'vault_bay',
    x: -9.8,
    z: 0,
    radius: 2.9,
    label: 'Cámara Acorazada',
    sublabel: 'Deposita o retira tus GazulCoins',
    actionLabel: 'Abrir caja fuerte',
  },
  {
    id: 'garage_bay',
    x: 9.8,
    z: 0,
    radius: 3.4,
    label: 'Taller de Coches',
    sublabel: 'Personalización, pintura y puesta a punto',
    actionLabel: 'Abrir taller',
  },
  {
    id: 'door_exit',
    x: 0,
    z: 4.2,
    radius: 1.85,
    label: 'Puerta principal',
    sublabel: 'Volver a las calles de Alcalá',
    actionLabel: 'Salir de casa',
    minFacingDot: 0.58,
  },
  ...EXPANSION_WINGS.map((w) => ({
    id: `expansion_${w.id}` as SafehouseInteractId,
    x: w.doorCenter.x,
    z: w.doorCenter.z,
    radius: 2.15,
    label: w.name,
    sublabel: `Ampliación +${w.areaSqm} m² bloqueada`,
    actionLabel: 'Ver ampliación',
    requiresLocked: w.id,
    minFacingDot: 0.42,
  })),
];

function applyWorldBoxUVs(
  geo: THREE.BoxGeometry,
  worldX: number,
  worldY: number,
  worldZ: number,
  tileMeters = 1.85,
): THREE.BoxGeometry {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (!pos || !norm || !uv) return geo;
  for (let i = 0; i < pos.count; i++) {
    const px = worldX + pos.getX(i);
    const py = worldY + pos.getY(i);
    const pz = worldZ + pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.5) {
      uv.setXY(i, px / tileMeters, pz / tileMeters);
    } else if (nx > 0.5) {
      uv.setXY(i, pz / tileMeters, py / tileMeters);
    } else {
      uv.setXY(i, px / tileMeters, py / tileMeters);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function disposeSubtree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      if (o.geometry && !o.geometry.userData?.shared) geos.add(o.geometry);
      const raw = o.material;
      if (Array.isArray(raw)) raw.forEach((m) => m && !m.userData?.shared && mats.add(m));
      else if (raw && !raw.userData?.shared) mats.add(raw);
    }
  });
  geos.forEach((g) => g.dispose());
  // Do NOT dispose cached materials owned by SafehouseMaterialLibrary (they have no flag;
  // only per-item non-library materials would be leaked if we skip all, so dispose safely via library).
}

export class SafehouseInteriorEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly isSoftwareGl: boolean;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly mats: SafehouseMaterialLibrary;

  private readonly roomRefs = new Map<SafehouseRoomId, RoomSurfaceRefs>();
  private readonly cobwebGroups = new Map<SafehouseRoomId, THREE.Group>();
  private readonly dustGroups = new Map<SafehouseRoomId, THREE.Group>();
  private readonly roomLights = new Map<SafehouseRoomId, THREE.PointLight>();
  private readonly lockedDoors = new Map<SafehouseExpansionId, THREE.Group>();
  private readonly decorGroup = new THREE.Group();
  private readonly decorMeshes = new Map<string, THREE.Group>();
  private readonly remoteGroup = new THREE.Group();
  private readonly remoteAvatars = new Map<string, RemoteAvatarRef>();
  private readonly anchorHost = new THREE.Group();
  private readonly gridHelperGroup = new THREE.Group();
  private readonly readOnly: boolean;

  private growAnchor: THREE.Group | null = null;
  private vaultAnchor: THREE.Group | null = null;
  private garageAnchor: THREE.Group | null = null;

  private readonly sharedRoomResources: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    editGridMat: THREE.LineBasicMaterial;
    ceilingFixtureGeo: THREE.CylinderGeometry;
    ceilingGlowDiscGeo: THREE.CylinderGeometry;
    spotCanGeo: THREE.CylinderGeometry;
    spotBulbGeo: THREE.CylinderGeometry;
    cobwebCornerGeo: THREE.PlaneGeometry;
    cobwebLowGeo: THREE.PlaneGeometry;
    warmGlowMat: THREE.MeshStandardMaterial;
    coolGlowMat: THREE.MeshStandardMaterial;
  };

  private ghostGroup: THREE.Group | null = null;
  private ghostCatalogId: string | null = null;
  private ghostMat: THREE.MeshBasicMaterial;
  private ghostRing: THREE.Mesh;
  private selectionRing: THREE.Mesh;

  // AAA lighting refs
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private livingLamp: THREE.PointLight;
  private growLight: THREE.PointLight;
  private vaultLight: THREE.PointLight;
  private garageLight: THREE.PointLight;

  // State snapshots
  private layout: SafehouseLayoutState;
  private pots: GrowPotInfo[];
  private vaultBalance: number;
  private cashBalance: number;
  private activeCar: PlayerCarInfo | null;
  private editState: EditPreviewState = {
    mode: 'explore',
    catalogId: null,
    rotSteps: 0,
    gridSnap: true,
    selectedInstanceId: null,
  };

  // Player walk camera state
  private posX = ROOM_DEFS.living.spawnPoint.x;
  private posZ = ROOM_DEFS.living.spawnPoint.z;
  private yaw = ROOM_DEFS.living.spawnPoint.yaw;
  private pitch = -0.05;
  private currentRoom: SafehouseRoomId = 'living';
  private targetJumpPos: { x: number; z: number; yaw: number; pitch: number } | null = null;
  private isMovingLocal = false;

  // Edit orbit camera state
  private orbitTarget = new THREE.Vector3(0.4, 0.2, -0.8);
  private targetOrbitPos: THREE.Vector3 | null = null;
  private orbitYaw = -0.45;
  private orbitPitch = 0.88;
  private orbitDist = 20.5;
  private editDragMode: 'orbit' | 'pan' = 'orbit';

  // Input state
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private isDragging = false;
  private dragButton = 0;
  private dragPanActive = false;
  private dragMoved = false;
  private dragDist = 0;
  private lastPointer = { x: 0, y: 0 };
  private lastPointerNDC: { x: number; y: number } | null = null;
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ghostHoverPos: { x: number; z: number; valid: boolean; reason?: string } | null = null;
  private ghostPinned = false;
  private lastGhostSig = '';
  private lastHintId: SafehouseInteractId | null = null;

  // Loop & lifecycle
  private paused = false;
  private disposed = false;
  private rafId = 0;
  private softTimerId = 0;
  private lastFrameMs = performance.now();
  private resizeObserver: ResizeObserver;
  private clockSec = 0;

  constructor(
    container: HTMLElement,
    initial: {
      layout: SafehouseLayoutState;
      pots: GrowPotInfo[];
      vaultBalance: number;
      cashBalance: number;
      activeCar: PlayerCarInfo | null;
      readOnly?: boolean;
    },
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.layout = initial.layout;
    this.pots = initial.pots;
    this.vaultBalance = initial.vaultBalance;
    this.cashBalance = initial.cashBalance;
    this.activeCar = initial.activeCar;
    this.readOnly = Boolean(initial.readOnly);

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(320, container.clientWidth || 960);
    const h = Math.max(240, container.clientHeight || 540);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#131713');
    this.scene.fog = new THREE.Fog('#131713', 38, 72);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy() || 1;
    this.mats = new SafehouseMaterialLibrary(maxAniso, this.isSoftwareGl);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.15, 90);

    // AAA architectural indoor lighting rig (warm/cool contrast + softboxes + soft shadows)
    this.hemiLight = new THREE.HemisphereLight('#FFF5E8', '#303844', 0.66);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#FFEBD2', 0.92);
    this.keyLight.position.set(12, 16, 12);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 52;
      const d = 24;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;

      // Physically-based RectAreaLight softboxes for realistic interior specular gradients
      RectAreaLightUniformsLib.init();
      const windowSoftbox = new THREE.RectAreaLight('#FFF2DC', 3.4, 4.2, 2.2);
      windowSoftbox.position.set(-2.6, 2.25, -3.7);
      windowSoftbox.lookAt(-2.6, 0.7, 1.5);
      this.scene.add(windowSoftbox);

      const ceilingSoftbox = new THREE.RectAreaLight('#DCEBFF', 1.8, 6.0, 4.0);
      ceilingSoftbox.position.set(1.5, 3.48, 0.4);
      ceilingSoftbox.lookAt(1.5, 0, 0.4);
      this.scene.add(ceilingSoftbox);
    }
    this.scene.add(this.keyLight);

    this.livingLamp = new THREE.PointLight('#FFDFA8', 2.4, 18, 1.35);
    this.livingLamp.position.set(0, 3.18, 0.2);
    this.scene.add(this.livingLamp);

    this.growLight = new THREE.PointLight('#FFF0B8', 2.5, 15, 1.35);
    this.growLight.position.set(0, 2.75, -8.1);
    this.scene.add(this.growLight);

    this.vaultLight = new THREE.PointLight('#FDE6B8', 2.4, 13, 1.3);
    this.vaultLight.position.set(-8.8, 2.95, 0);
    this.scene.add(this.vaultLight);

    this.garageLight = new THREE.PointLight('#F4F8FF', 2.8, 18, 1.2);
    this.garageLight.position.set(10.0, 3.45, 0);
    this.scene.add(this.garageLight);

    const markShared = <T extends THREE.BufferGeometry | THREE.Material>(obj: T): T => {
      obj.userData.shared = true;
      return obj;
    };
    const editGridMat = markShared(
      new THREE.LineBasicMaterial({ color: '#8DA388', transparent: true, opacity: 0.24 }),
    );
    const ceilingFixtureGeo = markShared(new THREE.CylinderGeometry(0.32, 0.36, 0.07, 20));
    const ceilingGlowDiscGeo = markShared(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 20));
    const spotCanGeo = markShared(new THREE.CylinderGeometry(0.085, 0.095, 0.025, 14));
    const spotBulbGeo = markShared(new THREE.CylinderGeometry(0.055, 0.055, 0.015, 12));
    const cobwebCornerGeo = markShared(new THREE.PlaneGeometry(1.05, 1.05));
    const cobwebLowGeo = markShared(new THREE.PlaneGeometry(0.68, 0.68));
    const warmGlowMat = markShared(
      new THREE.MeshStandardMaterial({
        color: '#FFFDF7',
        emissive: '#FFE4B5',
        emissiveIntensity: 1.5,
        roughness: 0.2,
      }),
    );
    const coolGlowMat = markShared(
      new THREE.MeshStandardMaterial({
        color: '#FFFDF7',
        emissive: '#E2F1FF',
        emissiveIntensity: 1.5,
        roughness: 0.2,
      }),
    );
    this.sharedRoomResources = {
      geometries: [ceilingFixtureGeo, ceilingGlowDiscGeo, spotCanGeo, spotBulbGeo, cobwebCornerGeo, cobwebLowGeo],
      materials: [editGridMat, warmGlowMat, coolGlowMat],
      editGridMat,
      ceilingFixtureGeo,
      ceilingGlowDiscGeo,
      spotCanGeo,
      spotBulbGeo,
      cobwebCornerGeo,
      cobwebLowGeo,
      warmGlowMat,
      coolGlowMat,
    };

    // Edit grid & feedback rings
    this.gridHelperGroup.visible = false;
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: '#10B981',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.ghostRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 28),
      new THREE.MeshBasicMaterial({ color: '#10B981', side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    this.ghostRing.rotation.x = -Math.PI / 2;
    this.ghostRing.position.y = 0.035;
    this.ghostRing.visible = false;
    this.scene.add(this.ghostRing);

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 32),
      new THREE.MeshBasicMaterial({ color: '#F59E0B', side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.04;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.scene.add(this.anchorHost);
    this.scene.add(this.decorGroup);
    this.scene.add(this.remoteGroup);
    this.scene.add(this.gridHelperGroup);

    this.ensureUnlockedRoomsBuilt();
    this.applyRoomFinishes();
    this.rebuildAnchors();
    this.syncDecorMeshes();
    this.syncExpansionDoors();
    this.updateRoomVisibility();
    this.updateCameraTransform();

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.scheduleNextFrame();
  }

  private ensureRoomGridBuilt(roomId: SafehouseRoomId): void {
    const b = ROOM_DEFS[roomId].bounds;
    const pts: number[] = [];
    for (let x = Math.ceil(b.minX * 2) / 2; x <= b.maxX; x += 0.5) {
      pts.push(x, 0.018, b.minZ, x, 0.018, b.maxZ);
    }
    for (let z = Math.ceil(b.minZ * 2) / 2; z <= b.maxZ; z += 0.5) {
      pts.push(b.minX, 0.018, z, b.maxX, 0.018, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(geo, this.sharedRoomResources.editGridMat);
    lines.userData.roomId = roomId;
    this.gridHelperGroup.add(lines);
  }

  private ensureUnlockedRoomsBuilt(): void {
    for (const roomId of ROOM_ORDER) {
      if (isRoomUnlocked(roomId, this.layout.unlockedExpansions)) {
        this.ensureRoomBuilt(roomId);
      }
    }
  }

  private ensureRoomBuilt(roomId: SafehouseRoomId): void {
    if (this.roomRefs.has(roomId)) return;
    this.ensureRoomGridBuilt(roomId);

    const def = ROOM_DEFS[roomId];
    const b = def.bounds;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const h = def.ceilingY;
    const rf = this.layout.roomFinishes[roomId];

    const group = new THREE.Group();
    group.name = `room_${roomId}`;

    // Floor slab with world-metric box UVs (1.85m tile across every room)
    const floorGeo = applyWorldBoxUVs(new THREE.BoxGeometry(w, 0.16, d), cx, -0.08, cz, 1.85);
    const floor = new THREE.Mesh(floorGeo, this.mats.getFloorMaterial(rf.floor));
    floor.position.set(cx, -0.08, cz);
    floor.receiveShadow = true;
    group.add(floor);

    // Ceiling slab (hidden automatically during edit cutaway)
    const ceilGeo = applyWorldBoxUVs(
      new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08),
      cx,
      h + 0.07,
      cz,
      2.4,
    );
    const ceiling = new THREE.Mesh(ceilGeo, this.mats.ceilingMat);
    ceiling.position.set(cx, h + 0.07, cz);
    group.add(ceiling);

    // Sculpted architectural recessed/pendant ceiling fixture + shared rim glow
    const isIndustrialRoom = roomId === 'garage' || roomId === 'vault';
    const fixture = new THREE.Mesh(
      this.sharedRoomResources.ceilingFixtureGeo,
      isIndustrialRoom ? this.mats.darkSteelMat : this.mats.brassMat,
    );
    ceiling.add(fixture);
    fixture.position.set(0, -0.085, 0);
    const glowMat =
      roomId === 'garage' ? this.sharedRoomResources.coolGlowMat : this.sharedRoomResources.warmGlowMat;
    const glowDisc = new THREE.Mesh(this.sharedRoomResources.ceilingGlowDiscGeo, glowMat);
    glowDisc.position.set(0, -0.04, 0);
    fixture.add(glowDisc);

    // Corner architectural recessed spotlights on ceiling (shared geometries/materials)
    if (!isIndustrialRoom) {
      const spotTrimMat = this.mats.brushedSteelMat;
      for (const [sx, sz] of [
        [-w * 0.3, -d * 0.3],
        [w * 0.3, -d * 0.3],
        [-w * 0.3, d * 0.3],
        [w * 0.3, d * 0.3],
      ]) {
        const can = new THREE.Mesh(this.sharedRoomResources.spotCanGeo, spotTrimMat);
        can.position.set(sx, -0.072, sz);
        ceiling.add(can);
        const bulb = new THREE.Mesh(this.sharedRoomResources.spotBulbGeo, glowMat);
        bulb.position.set(sx, -0.082, sz);
        ceiling.add(bulb);
      }
    }

    // Clean architectural crown molding trim attached to ceiling (auto-hides in edit cutaway)
    const crownH = 0.085;
    const crownD = 0.075;
    for (const [cw, cd, ox, oz] of [
      [w - 0.14, crownD, 0, -d / 2 + crownD / 2 + 0.155],
      [w - 0.14, crownD, 0, d / 2 - crownD / 2 - 0.155],
      [crownD, d - 0.32, -w / 2 + crownD / 2 + 0.155, 0],
      [crownD, d - 0.32, w / 2 - crownD / 2 - 0.155, 0],
    ] as const) {
      if (cw <= 0.1 || cd <= 0.1) continue;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(cw, crownH, cd), this.mats.crownMat);
      strip.position.set(ox, -0.07 - crownH / 2, oz);
      ceiling.add(strip);
    }

    // Build exact segmented perimeter walls with world-metric UVs, zero corner overlap, and wood/steel door casings
    const walls: THREE.Mesh[] = [];
    const wallMat = this.mats.getWallMaterial(rf.wall);
    const casingMat = isIndustrialRoom ? this.mats.darkSteelMat : this.mats.trimWoodMat;
    const thick = 0.14;
    const wallOffset = thick / 2 + 0.015;
    const doorH = 2.55;

      const addWallMesh = (ww: number, wh: number, wd: number, wx: number, wy: number, wz: number) => {
        if (ww <= 0.05 || wh <= 0.05 || wd <= 0.05) return;
        const geo = applyWorldBoxUVs(new THREE.BoxGeometry(ww, wh, wd), wx, wy, wz, 1.85);
        const m = new THREE.Mesh(geo, wallMat);
        m.position.set(wx, wy, wz);
        m.castShadow = !this.isSoftwareGl;
        m.receiveShadow = true;
        group.add(m);
        walls.push(m);
      };

      const addBaseboard = (ww: number, wd: number, wx: number, wz: number) => {
        if (ww <= 0.08 || wd <= 0.04) return;
        const geo = applyWorldBoxUVs(new THREE.BoxGeometry(ww, 0.13, wd), wx, 0.065, wz, 1.2);
        const bb = new THREE.Mesh(geo, casingMat);
        bb.position.set(wx, 0.065, wz);
        bb.receiveShadow = true;
        group.add(bb);
      };

      const addDoorCasing = (
        orientation: 'ns' | 'ew',
        posAlong: number,
        gapMin: number,
        gapMax: number,
      ) => {
        const span = gapMax - gapMin;
        const mid = (gapMin + gapMax) / 2;
        const casingD = thick + 0.044;
        const jambW = 0.075;
        if (orientation === 'ns') {
          // Left, right jambs + mitered head casing
          for (const jx of [gapMin + jambW / 2, gapMax - jambW / 2]) {
            const jGeo = applyWorldBoxUVs(new THREE.BoxGeometry(jambW, doorH + 0.04, casingD), jx, doorH / 2, posAlong, 1.2);
            const jamb = new THREE.Mesh(jGeo, casingMat);
            jamb.position.set(jx, (doorH + 0.04) / 2, posAlong);
            jamb.castShadow = !this.isSoftwareGl;
            jamb.receiveShadow = true;
            group.add(jamb);
          }
          const hGeo = applyWorldBoxUVs(new THREE.BoxGeometry(span + 0.04, 0.095, casingD + 0.01), mid, doorH + 0.045, posAlong, 1.2);
          const head = new THREE.Mesh(hGeo, casingMat);
          head.position.set(mid, doorH + 0.045, posAlong);
          head.castShadow = !this.isSoftwareGl;
          group.add(head);
          // Flush metallic transition threshold strip at floor
          const thresh = new THREE.Mesh(new THREE.BoxGeometry(span - jambW * 2, 0.012, casingD), this.mats.brushedSteelMat);
          thresh.position.set(mid, 0.006, posAlong);
          group.add(thresh);
        } else {
          for (const jz of [gapMin + jambW / 2, gapMax - jambW / 2]) {
            const jGeo = applyWorldBoxUVs(new THREE.BoxGeometry(casingD, doorH + 0.04, jambW), posAlong, doorH / 2, jz, 1.2);
            const jamb = new THREE.Mesh(jGeo, casingMat);
            jamb.position.set(posAlong, (doorH + 0.04) / 2, jz);
            jamb.castShadow = !this.isSoftwareGl;
            jamb.receiveShadow = true;
            group.add(jamb);
          }
          const hGeo = applyWorldBoxUVs(new THREE.BoxGeometry(casingD + 0.01, 0.095, span + 0.04), posAlong, doorH + 0.045, mid, 1.2);
          const head = new THREE.Mesh(hGeo, casingMat);
          head.position.set(posAlong, doorH + 0.045, mid);
          head.castShadow = !this.isSoftwareGl;
          group.add(head);
          const thresh = new THREE.Mesh(new THREE.BoxGeometry(casingD, 0.012, span - jambW * 2), this.mats.brushedSteelMat);
          thresh.position.set(posAlong, 0.006, mid);
          group.add(thresh);
        }
      };

      // Find doorway cutouts belonging to each edge of this room
      const cutoutsAlong = (axis: 'north' | 'south' | 'west' | 'east'): Array<{ min: number; max: number }> => {
        const list: Array<{ min: number; max: number }> = [];
        const edgeVal =
          axis === 'north' ? b.minZ : axis === 'south' ? b.maxZ : axis === 'west' ? b.minX : b.maxX;
        for (const dw of DOORWAY_DEFS) {
          if (dw.from !== roomId && dw.to !== roomId) continue;
          if ((axis === 'north' || axis === 'south') && dw.orientation === 'ns') {
            const dwMidZ = (dw.rect.minZ + dw.rect.maxZ) / 2;
            if (Math.abs(dwMidZ - edgeVal) < 0.5) {
              list.push({ min: Math.max(b.minX, dw.rect.minX), max: Math.min(b.maxX, dw.rect.maxX) });
            }
          }
          if ((axis === 'west' || axis === 'east') && dw.orientation === 'ew') {
            const dwMidX = (dw.rect.minX + dw.rect.maxX) / 2;
            if (Math.abs(dwMidX - edgeVal) < 0.5) {
              list.push({ min: Math.max(b.minZ, dw.rect.minZ), max: Math.min(b.maxZ, dw.rect.maxZ) });
            }
          }
        }
        return list.sort((a, c) => a.min - c.min);
      };

      const buildHorizontalWall = (axis: 'north' | 'south', zPos: number, insetSign: number) => {
        const gaps = cutoutsAlong(axis);
        let cursor = b.minX + 0.015;
        const endX = b.maxX - 0.015;
        const bbZ = zPos + insetSign * (thick / 2 + 0.018);
        for (const gap of gaps) {
          if (gap.min > cursor + 0.05) {
            const segW = gap.min - cursor;
            addWallMesh(segW, h, thick, cursor + segW / 2, h / 2, zPos);
            addBaseboard(Math.max(0, segW - 0.14), 0.036, cursor + segW / 2 - 0.04, bbZ);
          }
          const gapW = gap.max - gap.min;
          // Lintel header cleanly aligned with wall UVs in world meters
          addWallMesh(gapW, h - doorH, thick, gap.min + gapW / 2, doorH + (h - doorH) / 2, zPos);
          addDoorCasing('ns', zPos, gap.min, gap.max);
          cursor = gap.max;
        }
        if (endX > cursor + 0.05) {
          const segW = endX - cursor;
          addWallMesh(segW, h, thick, cursor + segW / 2, h / 2, zPos);
          addBaseboard(Math.max(0, segW - 0.14), 0.036, cursor + segW / 2 + 0.04, bbZ);
        }
      };

      const buildVerticalWall = (axis: 'west' | 'east', xPos: number, insetSign: number) => {
        const gaps = cutoutsAlong(axis);
        // Trim cleanly inside north/south wall faces so corners never Z-fight
        let cursor = b.minZ + wallOffset + thick / 2;
        const endZ = b.maxZ - wallOffset - thick / 2;
        const bbX = xPos + insetSign * (thick / 2 + 0.018);
        for (const gap of gaps) {
          if (gap.min > cursor + 0.05) {
            const segD = gap.min - cursor;
            addWallMesh(thick, h, segD, xPos, h / 2, cursor + segD / 2);
            addBaseboard(0.036, Math.max(0, segD - 0.04), bbX, cursor + segD / 2);
          }
          const gapD = gap.max - gap.min;
          addWallMesh(thick, h - doorH, gapD, xPos, doorH + (h - doorH) / 2, gap.min + gapD / 2);
          addDoorCasing('ew', xPos, gap.min, gap.max);
          cursor = gap.max;
        }
        if (endZ > cursor + 0.05) {
          const segD = endZ - cursor;
          addWallMesh(thick, h, segD, xPos, h / 2, cursor + segD / 2);
          addBaseboard(0.036, Math.max(0, segD - 0.04), bbX, cursor + segD / 2);
        }
      };

      buildHorizontalWall('north', b.minZ + wallOffset, 1);
      buildHorizontalWall('south', b.maxZ - wallOffset, -1);
      buildVerticalWall('west', b.minX + wallOffset, 1);
      buildVerticalWall('east', b.maxX - wallOffset, -1);

      // Architectural signage plaques & front exit door inside living room hub
      if (roomId === 'living') {
        const signOffset = thick + 0.032;
        this.addDoorSign(group, 'CULTIVO 3D', '3 MACETAS EN VIVO', '#84CC16', 0, 2.98, b.minZ + signOffset, 0);
        this.addDoorSign(group, 'CÁMARA', 'CAJA FUERTE PRIVADA', '#10B981', b.minX + signOffset, 2.98, 0, Math.PI / 2);
        this.addDoorSign(group, 'TALLER', 'GARAJE Y TUNING', '#F59E0B', b.maxX - signOffset, 2.98, 0, -Math.PI / 2);
        this.addDoorSign(group, 'SALIDA', 'ALCALÁ DE LOS GAZULES', '#94A3B8', 0, 2.98, b.maxZ - signOffset, Math.PI);

        // Realistic paneled walnut front exit door + brushed steel frame + brass hardware
        const exitGrp = new THREE.Group();
        exitGrp.position.set(0, 0, b.maxZ - thick - 0.03);
        const leafGeo = applyWorldBoxUVs(new THREE.BoxGeometry(1.48, 2.38, 0.08), 0, 1.19, 0, 1.1);
        const leaf = new THREE.Mesh(leafGeo, this.mats.walnutMat);
        leaf.position.set(0, 1.19, 0);
        leaf.castShadow = !this.isSoftwareGl;
        leaf.userData.interactId = 'door_exit';
        exitGrp.add(leaf);
        // Inset recessed door panels
        for (const py of [0.68, 1.68]) {
          for (const px of [-0.34, 0.34]) {
            const panel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.024), this.mats.trimWoodMat);
            panel.position.set(px, py, -0.042);
            panel.userData.interactId = 'door_exit';
            exitGrp.add(panel);
          }
        }
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 2.48, 0.06), this.mats.darkSteelMat);
        frame.position.set(0, 1.24, 0.02);
        exitGrp.add(frame);
        const handlePlate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.015), this.mats.brassMat);
        handlePlate.position.set(0.55, 1.06, -0.048);
        exitGrp.add(handlePlate);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 12), this.mats.brassMat);
        handle.rotation.z = Math.PI / 2;
        handle.position.set(0.49, 1.06, -0.082);
        exitGrp.add(handle);
        const doormat = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.02, 0.65), this.mats.juteRugMat);
        doormat.position.set(0, 0.012, -0.52);
        exitGrp.add(doormat);
        group.add(exitGrp);

        // Deep architectural window with recessed frame, sunlit vista, physical reflection glass & limestone sill
        const winX = -3.25;
        const winY = 2.05;
        const winZ = b.minZ + wallOffset + thick / 2;
        const winGrp = new THREE.Group();
        winGrp.position.set(winX, winY, winZ);
        // Deep outer casing surround
        const winSurroundTop = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.08, 0.14), this.mats.walnutMat);
        winSurroundTop.position.set(0, 0.56, 0.05);
        winGrp.add(winSurroundTop);
        for (const sx of [-0.98, 0.98]) {
          const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.12, 0.14), this.mats.walnutMat);
          jamb.position.set(sx, 0, 0.05);
          winGrp.add(jamb);
        }
        const winBackdrop = new THREE.Mesh(
          new THREE.PlaneGeometry(1.88, 1.04),
          new THREE.MeshBasicMaterial({ map: this.mats.windowTex }),
        );
        winBackdrop.position.set(0, 0, 0.018);
        winGrp.add(winBackdrop);
        const winGlass = new THREE.Mesh(
          new THREE.PlaneGeometry(1.88, 1.04),
          this.mats.glassMat,
        );
        winGlass.position.set(0, 0, 0.042);
        winGrp.add(winGlass);
        const vMullion = new THREE.Mesh(new THREE.BoxGeometry(0.042, 1.04, 0.06), this.mats.walnutMat);
        vMullion.position.set(0, 0, 0.052);
        winGrp.add(vMullion);
        const hMullion = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.038, 0.06), this.mats.walnutMat);
        hMullion.position.set(0, 0.04, 0.052);
        winGrp.add(hMullion);
        const winSill = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.06, 0.18), this.mats.marbleTopMat);
        winSill.position.set(0, -0.55, 0.07);
        winSill.castShadow = !this.isSoftwareGl;
        winGrp.add(winSill);
        group.add(winGrp);
      }

      // Mount sealed expansion doors inside their parent room so players can inspect & unlock them
      for (const wing of EXPANSION_WINGS) {
        if (wing.parentRoom !== roomId) continue;
        const signOffset = thick / 2 + 0.02;
        const dx =
          wing.doorOrientation === 'ew'
            ? wing.doorCenter.x + (wing.doorCenter.x < cx ? signOffset : -signOffset)
            : wing.doorCenter.x;
        const dz =
          wing.doorOrientation === 'ns'
            ? wing.doorCenter.z + (wing.doorCenter.z < cz ? signOffset : -signOffset)
            : wing.doorCenter.z;
        this.addLockedAnnexDoor(group, wing.id, dx, dz, wing.accentColor, wing.doorRotY);
      }

      // Dedicated subtle point light for every expansion room (keeps expanded rooms crisp & richly lit)
      if (!def.isBaseRoom) {
        const roomLight = new THREE.PointLight('#FFF0D4', 2.2, 14, 1.35);
        roomLight.position.set(cx, h - 0.55, cz);
        group.add(roomLight);
        this.roomLights.set(roomId, roomLight);
      }

      // Procedural 3D corner cobwebs (visible only when wall is still 'abandoned_plaster')
      const cobwebGrp = new THREE.Group();
      const corners: Array<[number, number, number]> = [
        [b.minX + 0.52, b.minZ + 0.52, 0.78],
        [b.maxX - 0.52, b.minZ + 0.52, -0.78],
        [b.minX + 0.52, b.maxZ - 0.52, 2.35],
        [b.maxX - 0.52, b.maxZ - 0.52, -2.35],
      ];
      for (const [wx, wz, ry] of corners) {
        const web = new THREE.Mesh(this.sharedRoomResources.cobwebCornerGeo, this.mats.cobwebMat);
        web.position.set(wx, h - 0.42, wz);
        web.rotation.y = ry;
        web.rotation.x = 0.22;
        web.renderOrder = 3;
        cobwebGrp.add(web);
      }
      // Low corner webs near floor baseboard
      for (const [wx, wz, ry] of corners.slice(0, 2)) {
        const lowWeb = new THREE.Mesh(this.sharedRoomResources.cobwebLowGeo, this.mats.cobwebMat);
        lowWeb.position.set(wx, 0.34, wz);
        lowWeb.rotation.y = ry;
        lowWeb.rotation.z = Math.PI;
        lowWeb.renderOrder = 3;
        cobwebGrp.add(lowWeb);
      }
      group.add(cobwebGrp);
      this.cobwebGroups.set(roomId, cobwebGrp);

      // Subtle floor dust & plaster debris decals (visible only when floor is still 'worn_subfloor')
      const dustGrp = new THREE.Group();
      const dustSpots: Array<[number, number, number]> = [
        [b.minX + 1.35, b.minZ + 1.45, 2.1],
        [b.maxX - 1.45, b.minZ + 1.8, 1.85],
        [cx - 0.8, cz + 0.5, 2.45],
        [b.maxX - 1.6, b.maxZ - 1.5, 1.9],
      ];
      for (const [dx, dz, sz] of dustSpots) {
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), this.mats.dustDecalMat);
        decal.rotation.x = -Math.PI / 2;
        decal.position.set(dx, 0.011, dz);
        decal.renderOrder = 1;
        dustGrp.add(decal);
      }
      group.add(dustGrp);
      this.dustGroups.set(roomId, dustGrp);

      // All new expansions start completely EMPTY with zero built-in furniture or props!
      this.scene.add(group);
      this.roomRefs.set(roomId, { group, floor, walls, ceiling });
  }

  private addDoorSign(
    parent: THREE.Object3D,
    title: string,
    subtitle: string,
    accentHex: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
  ): void {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 0.46),
      this.mats.getSignMaterial(title, subtitle, accentHex),
    );
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    parent.add(sign);
  }

  private addLockedAnnexDoor(
    parent: THREE.Object3D,
    expId: SafehouseExpansionId,
    cx: number,
    cz: number,
    accentHex: string,
    rotY = Math.PI,
  ): void {
    const def = EXPANSION_WINGS_BY_ID.get(expId)!;
    const grp = new THREE.Group();
    grp.position.set(cx, 0, cz);
    grp.rotation.y = rotY;

    const interactId = `expansion_${expId}` as SafehouseInteractId;

    // 4-piece perimeter architectural steel jamb & header (open center so both faces show rich walnut!)
    const leftJamb = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(0.14, 2.58, 0.24), cx - 1.12, 1.29, cz, 1.2),
      this.mats.darkSteelMat,
    );
    leftJamb.position.set(-1.12, 1.29, 0);
    leftJamb.castShadow = !this.isSoftwareGl;
    leftJamb.receiveShadow = true;
    leftJamb.userData.interactId = interactId;
    grp.add(leftJamb);

    const rightJamb = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(0.14, 2.58, 0.24), cx + 1.12, 1.29, cz, 1.2),
      this.mats.darkSteelMat,
    );
    rightJamb.position.set(1.12, 1.29, 0);
    rightJamb.castShadow = !this.isSoftwareGl;
    rightJamb.receiveShadow = true;
    rightJamb.userData.interactId = interactId;
    grp.add(rightJamb);

    const topHeader = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(2.38, 0.16, 0.24), cx, 2.5, cz, 1.2),
      this.mats.darkSteelMat,
    );
    topHeader.position.set(0, 2.5, 0);
    topHeader.castShadow = !this.isSoftwareGl;
    topHeader.receiveShadow = true;
    topHeader.userData.interactId = interactId;
    grp.add(topHeader);

    const threshold = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(2.14, 0.04, 0.24), cx, 0.02, cz, 1.2),
      this.mats.brushedSteelMat,
    );
    threshold.position.set(0, 0.02, 0);
    threshold.receiveShadow = true;
    threshold.userData.interactId = interactId;
    grp.add(threshold);

    // Rich walnut paneled double-door leaf centered inside jambs (visible on BOTH sides!)
    const leaf = new THREE.Mesh(
      applyWorldBoxUVs(new THREE.BoxGeometry(2.12, 2.4, 0.12), cx, 1.22, cz, 1.15),
      this.mats.walnutMat,
    );
    leaf.position.set(0, 1.22, 0);
    leaf.castShadow = !this.isSoftwareGl;
    leaf.receiveShadow = true;
    leaf.userData.interactId = interactId;
    grp.add(leaf);

    // Sculpted recessed wood panels, central mullion stiles & brass handles on BOTH sides (+z / -z)
    for (const side of [1, -1] as const) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.34, 0.03), this.mats.trimWoodMat);
      mullion.position.set(0, 1.22, side * 0.068);
      mullion.userData.interactId = interactId;
      grp.add(mullion);

      for (const px of [-0.52, 0.52]) {
        for (const py of [0.64, 1.68]) {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.78, 0.022), this.mats.trimWoodMat);
          panel.position.set(px, py, side * 0.066);
          panel.receiveShadow = true;
          panel.userData.interactId = interactId;
          grp.add(panel);
        }
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.2, 0.016), this.mats.brassMat);
        plate.position.set(px > 0 ? 0.14 : -0.14, 1.06, side * 0.072);
        grp.add(plate);
        const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 10), this.mats.brassMat);
        lever.rotation.z = Math.PI / 2;
        lever.position.set(px > 0 ? 0.19 : -0.19, 1.06, side * 0.1);
        grp.add(lever);
      }
    }

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.88, 0.46),
      this.mats.getSignMaterial(
        def.shortTitle,
        `AMPLIAR · ${def.price.toLocaleString('es-ES')} GZC`,
        accentHex,
      ),
    );
    sign.position.set(0, 2.12, 0.095);
    sign.userData.interactId = interactId;
    grp.add(sign);

    parent.add(grp);
    this.lockedDoors.set(expId, grp);
  }

  private applyRoomFinishes(): void {
    for (const roomId of ROOM_ORDER) {
      const ref = this.roomRefs.get(roomId);
      if (!ref) continue;
      const rf = this.layout.roomFinishes[roomId];
      const floorMat = this.mats.getFloorMaterial(rf.floor);
      const wallMat = this.mats.getWallMaterial(rf.wall);
      ref.floor.material = floorMat;
      ref.walls.forEach((m) => {
        m.material = wallMat;
      });
      const cobwebGrp = this.cobwebGroups.get(roomId);
      if (cobwebGrp) {
        cobwebGrp.visible = rf.wall === 'abandoned_plaster';
      }
      const dustGrp = this.dustGroups.get(roomId);
      if (dustGrp) {
        dustGrp.visible = rf.floor === 'worn_subfloor';
      }
      // Slightly cooler dim tone when room is still abandoned; warms up once renovated
      const rl = this.roomLights.get(roomId);
      if (rl) {
        rl.intensity = isRoomAbandoned(rf) ? 1.55 : 2.35;
      }
    }
    this.livingLamp.intensity = isRoomAbandoned(this.layout.roomFinishes.living) ? 1.65 : 2.55;
  }

  private rebuildAnchors(): void {
    if (this.growAnchor) {
      this.anchorHost.remove(this.growAnchor);
      disposeSubtree(this.growAnchor);
    }
    if (this.vaultAnchor) {
      this.anchorHost.remove(this.vaultAnchor);
      disposeSubtree(this.vaultAnchor);
    }
    if (this.garageAnchor) {
      this.anchorHost.remove(this.garageAnchor);
      disposeSubtree(this.garageAnchor);
    }

    this.growAnchor = buildGrowBayAnchor(this.mats, this.pots, this.isSoftwareGl);
    this.growAnchor.position.set(0, 0, -8.55);
    this.anchorHost.add(this.growAnchor);

    this.vaultAnchor = buildVaultBayAnchor(
      this.mats,
      this.vaultBalance,
      this.cashBalance,
      this.isSoftwareGl,
    );
    this.vaultAnchor.position.set(-11.05, 0, 0);
    this.anchorHost.add(this.vaultAnchor);

    this.garageAnchor = buildGarageBayAnchor(this.mats, this.activeCar, this.isSoftwareGl);
    this.garageAnchor.position.set(10.0, 0, 0);
    this.anchorHost.add(this.garageAnchor);
  }

  private syncExpansionDoors(): void {
    for (const wing of EXPANSION_WINGS) {
      const door = this.lockedDoors.get(wing.id);
      if (door) {
        door.visible = !this.layout.unlockedExpansions.includes(wing.id);
      }
    }
  }

  private syncDecorMeshes(): void {
    const aliveIds = new Set<string>();
    for (const item of this.layout.placedItems) {
      aliveIds.add(item.instanceId);
      let mesh = this.decorMeshes.get(item.instanceId);
      if (!mesh || mesh.userData.catalogId !== item.catalogId) {
        if (mesh) {
          this.decorGroup.remove(mesh);
          disposeSubtree(mesh);
        }
        mesh = buildDecorItem3D(item.catalogId, this.mats, !this.isSoftwareGl);
        mesh.traverse((child) => {
          child.userData.instanceId = item.instanceId;
        });
        this.decorMeshes.set(item.instanceId, mesh);
        this.decorGroup.add(mesh);
      }
      mesh.position.set(item.x, 0, item.z);
      mesh.rotation.y = (item.rotSteps * Math.PI) / 2;
    }

    for (const [id, mesh] of this.decorMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.decorGroup.remove(mesh);
        disposeSubtree(mesh);
        this.decorMeshes.delete(id);
      }
    }
    this.updateSelectionRing();
  }

  private updateSelectionRing(): void {
    if (this.editState.mode !== 'edit' || !this.editState.selectedInstanceId) {
      this.selectionRing.visible = false;
      return;
    }
    const item = this.layout.placedItems.find((i) => i.instanceId === this.editState.selectedInstanceId);
    if (!item) {
      this.selectionRing.visible = false;
      return;
    }
    const def = DECOR_CATALOG_BY_ID.get(item.catalogId);
    const rad = def ? Math.max(def.width, def.depth) * 0.58 : 0.7;
    this.selectionRing.position.set(item.x, 0.04, item.z);
    this.selectionRing.scale.set(rad, rad, 1);
    this.selectionRing.visible = true;
  }

  private updateRoomVisibility(): void {
    const overview = this.editState.mode === 'edit';
    let visibleCount = 0;

    // Render ALL unlocked rooms simultaneously so open doorways NEVER expose black walls/voids!
    for (const roomId of ROOM_ORDER) {
      const ref = this.roomRefs.get(roomId);
      if (!ref) continue;
      const unlocked = isRoomUnlocked(roomId, this.layout.unlockedExpansions);
      ref.group.visible = unlocked;
      if (unlocked) visibleCount++;
      // Dollhouse cutaway in Edit mode hides ceiling slabs & upper cobwebs cleanly
      ref.ceiling.visible = !overview;
      const cobwebGrp = this.cobwebGroups.get(roomId);
      if (cobwebGrp) {
        cobwebGrp.visible = !overview && this.layout.roomFinishes[roomId].wall === 'abandoned_plaster';
      }
    }

    if (this.growAnchor) this.growAnchor.visible = true;
    if (this.vaultAnchor) this.vaultAnchor.visible = true;
    if (this.garageAnchor) this.garageAnchor.visible = true;

    for (const item of this.layout.placedItems) {
      const mesh = this.decorMeshes.get(item.instanceId);
      if (mesh) mesh.visible = isRoomUnlocked(item.roomId, this.layout.unlockedExpansions);
    }

    this.gridHelperGroup.visible = overview;
    this.gridHelperGroup.children.forEach((child) => {
      const rid = child.userData.roomId as SafehouseRoomId;
      child.visible = isRoomUnlocked(rid, this.layout.unlockedExpansions);
    });

    this.callbacks.onDebugStats?.({
      room: this.currentRoom,
      visibleRooms: visibleCount,
      placed: this.layout.placedItems.length,
    });
  }

  public updateState(next: {
    layout?: SafehouseLayoutState;
    pots?: GrowPotInfo[];
    vaultBalance?: number;
    cashBalance?: number;
    activeCar?: PlayerCarInfo | null;
  }): void {
    let rebuildAnchorsNeeded = false;
    if (next.layout && next.layout !== this.layout) {
      this.layout = next.layout;
      this.ensureUnlockedRoomsBuilt();
      this.applyRoomFinishes();
      this.syncDecorMeshes();
      this.syncExpansionDoors();
      this.updateRoomVisibility();
    }
    if (next.pots && next.pots !== this.pots) {
      this.pots = next.pots;
      rebuildAnchorsNeeded = true;
    }
    if (typeof next.vaultBalance === 'number' && next.vaultBalance !== this.vaultBalance) {
      this.vaultBalance = next.vaultBalance;
      rebuildAnchorsNeeded = true;
    }
    if (typeof next.cashBalance === 'number' && next.cashBalance !== this.cashBalance) {
      this.cashBalance = next.cashBalance;
      rebuildAnchorsNeeded = true;
    }
    if (next.activeCar !== undefined && next.activeCar !== this.activeCar) {
      this.activeCar = next.activeCar;
      rebuildAnchorsNeeded = true;
    }
    if (rebuildAnchorsNeeded) {
      this.rebuildAnchors();
      this.updateRoomVisibility();
    }
  }

  public setEditState(state: EditPreviewState): void {
    const effectiveState: EditPreviewState = this.readOnly
      ? { mode: 'explore', catalogId: null, rotSteps: 0, gridSnap: true, selectedInstanceId: null }
      : state;
    const modeChanged = effectiveState.mode !== this.editState.mode;
    const catalogChanged =
      effectiveState.catalogId !== this.ghostCatalogId ||
      effectiveState.selectedInstanceId !== this.editState.selectedInstanceId;
    this.editState = effectiveState;
    if (modeChanged) {
      this.targetJumpPos = null;
      this.targetOrbitPos = null;
      if (effectiveState.mode === 'edit') {
        // Focus orbit camera smoothly on the room the player is currently standing in
        const b = ROOM_DEFS[this.currentRoom].bounds;
        this.orbitTarget.set((b.minX + b.maxX) / 2, 0.25, (b.minZ + b.maxZ) / 2);
      }
      this.updateRoomVisibility();
      if (effectiveState.mode === 'explore') {
        this.hideGhost();
      }
    }
    if (effectiveState.mode === 'edit') {
      if (effectiveState.catalogId !== this.ghostCatalogId) {
        this.rebuildGhost(effectiveState.catalogId);
      }
      if (!effectiveState.catalogId) {
        this.ghostPinned = false;
        this.hideGhost();
      } else {
        if (catalogChanged) {
          this.ghostPinned = Boolean(effectiveState.initialGhostPos);
          const initX = effectiveState.initialGhostPos?.x ?? this.orbitTarget.x;
          const initZ = effectiveState.initialGhostPos?.z ?? this.orbitTarget.z;
          const spawnPos = effectiveState.initialGhostPos
            ? { x: initX, z: initZ }
            : this.findNearestValidPlacement(effectiveState.catalogId, initX, initZ);
          this.updateGhostAtWorld(spawnPos.x, spawnPos.z);
        } else if (this.ghostHoverPos) {
          this.updateGhostAtWorld(this.ghostHoverPos.x, this.ghostHoverPos.z);
        } else {
          this.updateGhostAtWorld(this.orbitTarget.x, this.orbitTarget.z);
        }
      }
    } else {
      this.ghostPinned = false;
      this.hideGhost();
    }
    this.updateSelectionRing();
  }

  public getGhostPreview(): { x: number; z: number; valid: boolean; reason?: string } | null {
    return this.ghostHoverPos ? { ...this.ghostHoverPos } : null;
  }

  public setEditDragMode(mode: 'orbit' | 'pan'): void {
    this.editDragMode = mode;
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.isMovingLocal = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      if (this.softTimerId) {
        window.clearTimeout(this.softTimerId);
        this.softTimerId = 0;
      }
    } else if (!this.disposed) {
      this.lastFrameMs = performance.now();
      this.scheduleNextFrame();
    }
  }

  public jumpToRoom(roomId: SafehouseRoomId): void {
    if (!isRoomUnlocked(roomId, this.layout.unlockedExpansions)) return;
    const sp = ROOM_DEFS[roomId].spawnPoint;
    if (this.editState.mode === 'edit') {
      const b = ROOM_DEFS[roomId].bounds;
      this.targetOrbitPos = new THREE.Vector3((b.minX + b.maxX) / 2, 0.25, (b.minZ + b.maxZ) / 2);
      if (roomId !== this.currentRoom) {
        this.currentRoom = roomId;
        this.callbacks.onRoomChange(roomId);
      }
      return;
    }
    this.targetJumpPos = { x: sp.x, z: sp.z, yaw: sp.yaw, pitch: -0.05 };
  }

  public getPlayerPose(): { x: number; z: number; yaw: number; roomId: SafehouseRoomId; moving: boolean } {
    return {
      x: Math.round(this.posX * 100) / 100,
      z: Math.round(this.posZ * 100) / 100,
      yaw: Math.round(this.yaw * 1000) / 1000,
      roomId: this.currentRoom,
      moving: this.isMovingLocal,
    };
  }

  public setRemotePlayers(list: SafehouseRemotePlayer[]): void {
    const alive = new Set<string>();
    for (const p of list) {
      alive.add(p.uid);
      this.upsertRemotePlayer(p);
    }
    for (const uid of [...this.remoteAvatars.keys()]) {
      if (!alive.has(uid)) {
        this.removeRemotePlayer(uid);
      }
    }
  }

  public upsertRemotePlayer(p: SafehouseRemotePlayer): void {
    const displayKey = `${p.nickname}|${p.isOwner ? '1' : '0'}|${p.clanSlug ?? ''}|${p.clanColor ?? ''}`;
    let ref = this.remoteAvatars.get(p.uid);
    if (!ref || ref.displayKey !== displayKey) {
      if (ref) this.removeRemotePlayer(p.uid);
      ref = this.createRemoteAvatar(p, displayKey);
      this.remoteAvatars.set(p.uid, ref);
      this.remoteGroup.add(ref.group);
    }
    ref.targetX = p.x;
    ref.targetZ = p.z;
    ref.targetYaw = p.yaw;
    ref.moving = p.moving;
    ref.roomId = p.roomId;
  }

  public removeRemotePlayer(uid: string): void {
    const ref = this.remoteAvatars.get(uid);
    if (!ref) return;
    this.remoteGroup.remove(ref.group);
    ref.badgeTex.dispose();
    disposeSubtree(ref.group);
    this.remoteAvatars.delete(uid);
  }

  private createRemoteAvatar(p: SafehouseRemotePlayer, displayKey: string): RemoteAvatarRef {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: '#E8C4A0', roughness: 0.72 });
    const shirtColor = /^#[0-9a-fA-F]{6}$/.test(p.shirtColor) ? p.shirtColor : '#3B82F6';
    const pantsColor = /^#[0-9a-fA-F]{6}$/.test(p.pantsColor) ? p.pantsColor : '#1E293B';
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.78 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#171717', roughness: 0.6 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#111827' });

    // Subtle glowing ring on the floor showing host/guest identity
    const ringColor = p.isOwner ? '#F59E0B' : p.clanColor || '#38BDF8';
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.39, 24),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.82 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    group.add(ring);

    const legGeo = new THREE.BoxGeometry(0.16, 0.68, 0.17);
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.1, 0.42, 0);
    leftLeg.castShadow = !this.isSoftwareGl;
    group.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.1, 0.42, 0);
    rightLeg.castShadow = !this.isSoftwareGl;
    group.add(rightLeg);

    const shoeGeo = new THREE.BoxGeometry(0.17, 0.1, 0.24);
    const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
    lShoe.position.set(0, -0.34, -0.03);
    leftLeg.add(lShoe);
    const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rShoe.position.set(0, -0.34, -0.03);
    rightLeg.add(rShoe);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), shirtMat);
    torso.position.set(0, 1.02, 0);
    torso.castShadow = !this.isSoftwareGl;
    group.add(torso);

    const armGeo = new THREE.BoxGeometry(0.13, 0.5, 0.14);
    const leftArm = new THREE.Mesh(armGeo, shirtMat);
    leftArm.position.set(-0.28, 1.03, 0);
    leftArm.castShadow = !this.isSoftwareGl;
    group.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, shirtMat);
    rightArm.position.set(0.28, 1.03, 0);
    rightArm.castShadow = !this.isSoftwareGl;
    group.add(rightArm);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
    head.position.set(0, 1.48, 0);
    head.castShadow = !this.isSoftwareGl;
    group.add(head);

    // Eyes facing -Z (matches local camera forward direction at yaw=0)
    const eyeGeo = new THREE.BoxGeometry(0.05, 0.05, 0.02);
    const lEye = new THREE.Mesh(eyeGeo, eyeMat);
    lEye.position.set(-0.07, 0.02, -0.165);
    head.add(lEye);
    const rEye = new THREE.Mesh(eyeGeo, eyeMat);
    rEye.position.set(0.07, 0.02, -0.165);
    head.add(rEye);

    if (p.hatStyle && p.hatStyle !== 'none' && p.hatStyle !== 'ninguno') {
      const hatMat = new THREE.MeshStandardMaterial({ color: p.clanColor || '#262626', roughness: 0.72 });
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.11, 0.35), hatMat);
      crown.position.set(0, 0.19, 0);
      head.add(crown);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.03, 0.16), hatMat);
      brim.position.set(0, 0.145, -0.21);
      head.add(brim);
    }

    // Crisp floating name badge sprite
    const clanName = getClanDisplayName(p.clanSlug);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = clanName ? 156 : 128;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const roleLabel = p.isOwner ? 'ANFITRIÓN' : 'INVITADO';
    const pillColor = p.isOwner ? 'rgba(245, 158, 11, 0.94)' : 'rgba(16, 185, 129, 0.92)';
    ctx.fillStyle = 'rgba(16, 22, 16, 0.88)';
    ctx.beginPath();
    ctx.roundRect(24, 14, 464, clanName ? 128 : 98, 22);
    ctx.fill();
    ctx.strokeStyle = pillColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = pillColor;
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(roleLabel, 256, 48);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 34px system-ui, -apple-system, sans-serif';
    const safeName = (p.nickname || 'Vecino').slice(0, 20);
    ctx.fillText(safeName, 256, 88);

    if (clanName) {
      ctx.fillStyle = '#FDE68A';
      ctx.font = '600 21px system-ui, -apple-system, sans-serif';
      ctx.fillText(clanName.slice(0, 32), 256, 122);
    }

    const badgeTex = new THREE.CanvasTexture(canvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, depthTest: false, transparent: true }));
    sprite.scale.set(1.72, clanName ? 0.52 : 0.43, 1);
    sprite.position.set(0, clanName ? 2.08 : 2.02, 0);
    sprite.renderOrder = 10;
    group.add(sprite);

    group.position.set(p.x, 0, p.z);
    group.rotation.y = p.yaw;

    return {
      uid: p.uid,
      group,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      badgeTex,
      targetX: p.x,
      targetZ: p.z,
      targetYaw: p.yaw,
      curX: p.x,
      curZ: p.z,
      curYaw: p.yaw,
      moving: p.moving,
      roomId: p.roomId,
      walkPhase: 0,
      displayKey,
    };
  }

  private rebuildGhost(catalogId: string | null): void {
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
      disposeSubtree(this.ghostGroup);
      this.ghostGroup = null;
    }
    this.ghostCatalogId = catalogId;
    if (!catalogId) {
      this.ghostRing.visible = false;
      return;
    }
    const g = buildDecorItem3D(catalogId, this.mats, false);
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.material = this.ghostMat;
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    g.visible = false;
    this.ghostGroup = g;
    this.scene.add(g);
  }

  private emitGhostPreview(next: { x: number; z: number; valid: boolean; reason?: string } | null): void {
    const sig = next ? `${next.x.toFixed(2)}|${next.z.toFixed(2)}|${next.valid ? 1 : 0}|${next.reason ?? ''}` : '';
    if (sig === this.lastGhostSig) return;
    this.lastGhostSig = sig;
    this.callbacks.onGhostPreviewChange?.(next ? { ...next } : null);
  }

  private hideGhost(): void {
    if (this.ghostGroup) this.ghostGroup.visible = false;
    this.ghostRing.visible = false;
    this.ghostHoverPos = null;
    this.emitGhostPreview(null);
  }

  private findNearestValidPlacement(catalogId: string, startX: number, startZ: number): { x: number; z: number } {
    const baseX = this.editState.gridSnap ? snapToGrid(startX) : startX;
    const baseZ = this.editState.gridSnap ? snapToGrid(startZ) : startZ;
    const first = validateDecorPlacement(
      { catalogId, x: baseX, z: baseZ, rotSteps: this.editState.rotSteps },
      this.layout.placedItems,
      this.layout.unlockedExpansions,
      this.editState.selectedInstanceId ?? undefined,
    );
    if (first.valid) return { x: baseX, z: baseZ };

    // Spiral outward in 0.5m steps up to 4.5m so new purchases start on an open valid tile
    for (let ring = 1; ring <= 9; ring++) {
      const step = ring * 0.5;
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dz = -ring; dz <= ring; dz++) {
          if (Math.abs(dx) !== ring && Math.abs(dz) !== ring) continue;
          const cx = snapToGrid(baseX + dx * 0.5);
          const cz = snapToGrid(baseZ + dz * 0.5);
          if (Math.hypot(cx - baseX, cz - baseZ) > step + 0.4) continue;
          const res = validateDecorPlacement(
            { catalogId, x: cx, z: cz, rotSteps: this.editState.rotSteps },
            this.layout.placedItems,
            this.layout.unlockedExpansions,
            this.editState.selectedInstanceId ?? undefined,
          );
          if (res.valid) return { x: cx, z: cz };
        }
      }
    }
    return { x: baseX, z: baseZ };
  }

  private updateGhostAtWorld(rawX: number, rawZ: number): void {
    if (this.editState.mode !== 'edit' || !this.editState.catalogId || !this.ghostGroup) {
      this.hideGhost();
      return;
    }
    const x = this.editState.gridSnap ? snapToGrid(rawX) : rawX;
    const z = this.editState.gridSnap ? snapToGrid(rawZ) : rawZ;
    const check = validateDecorPlacement(
      { catalogId: this.editState.catalogId, x, z, rotSteps: this.editState.rotSteps },
      this.layout.placedItems,
      this.layout.unlockedExpansions,
      this.editState.selectedInstanceId ?? undefined,
    );
    this.ghostHoverPos = { x, z, valid: check.valid, reason: check.reason };
    this.ghostGroup.position.set(x, 0, z);
    this.ghostGroup.rotation.y = (this.editState.rotSteps * Math.PI) / 2;
    this.ghostGroup.visible = true;
    this.ghostMat.color.set(check.valid ? '#10B981' : '#EF4444');

    const def = DECOR_CATALOG_BY_ID.get(this.editState.catalogId);
    const fp = def ? getRotatedFootprint(def, this.editState.rotSteps) : { width: 1, depth: 1 };
    const rad = Math.max(fp.width, fp.depth) * 0.58;
    this.ghostRing.position.set(x, 0.035, z);
    this.ghostRing.scale.set(rad, rad, 1);
    (this.ghostRing.material as THREE.MeshBasicMaterial).color.set(check.valid ? '#10B981' : '#EF4444');
    this.ghostRing.visible = true;
    this.emitGhostPreview(this.ghostHoverPos);
  }

  private updateGhostAtNDC(ndcX: number, ndcY: number): void {
    if (this.editState.mode !== 'edit' || !this.editState.catalogId || !this.ghostGroup) {
      this.hideGhost();
      return;
    }
    this.pointerNDC.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, hit)) {
      return;
    }
    this.updateGhostAtWorld(hit.x, hit.z);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
  }

  private onContextMenu = (e: MouseEvent): void => {
    if (this.editState.mode === 'edit') {
      e.preventDefault();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.paused) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;
    this.keys.add(code);
    if (code === 'KeyE' && this.editState.mode === 'explore' && this.lastHintId) {
      e.preventDefault();
      this.callbacks.onInteract(this.lastHintId);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.paused) return;
    this.isDragging = true;
    this.dragButton = e.button;
    this.dragPanActive =
      this.editState.mode === 'edit' &&
      (e.button === 2 || e.button === 1 || e.shiftKey || this.editDragMode === 'pan');
    this.dragMoved = false;
    this.dragDist = 0;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.paused) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.lastPointerNDC = { x: ndcX, y: ndcY };

    if (
      this.editState.mode === 'edit' &&
      this.editState.catalogId &&
      !this.isDragging &&
      !this.ghostPinned &&
      e.pointerType === 'mouse'
    ) {
      this.updateGhostAtNDC(ndcX, ndcY);
    }

    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.dragDist += Math.hypot(dx, dy);
    if (this.dragDist > 7) this.dragMoved = true;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;

    if (this.editState.mode === 'edit') {
      if (this.dragPanActive || e.shiftKey) {
        this.targetOrbitPos = null;
        const panScale = Math.max(0.012, this.orbitDist * 0.00125);
        // Camera forward/right projected onto XZ plane
        const fwdX = -Math.sin(this.orbitYaw);
        const fwdZ = -Math.cos(this.orbitYaw);
        const rightX = Math.cos(this.orbitYaw);
        const rightZ = -Math.sin(this.orbitYaw);
        this.orbitTarget.x += (-dx * rightX + dy * fwdX) * panScale;
        this.orbitTarget.z += (-dx * rightZ + dy * fwdZ) * panScale;
        this.clampOrbitTarget();
      } else {
        this.orbitYaw -= dx * 0.007;
        this.orbitPitch = Math.max(0.32, Math.min(1.42, this.orbitPitch + dy * 0.006));
      }
      if (this.editState.catalogId && !this.ghostPinned && e.pointerType === 'mouse') {
        this.updateGhostAtNDC(ndcX, ndcY);
      }
    } else {
      this.targetJumpPos = null;
      this.yaw -= dx * 0.005;
      this.pitch = Math.max(-0.55, Math.min(0.55, this.pitch - dy * 0.004));
      this.updateProximityHint();
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const wasDrag = this.dragMoved;
    const wasPrimaryTap = !wasDrag && this.dragButton === 0 && !e.shiftKey;
    this.isDragging = false;
    this.dragPanActive = false;
    if (!wasPrimaryTap || this.paused) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.pointerNDC.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    if (this.editState.mode === 'edit') {
      if (this.editState.catalogId) {
        // Position & pin the ghost preview at the tapped spot (works in BOTH Girar and Mover camera modes)
        this.ghostPinned = true;
        this.updateGhostAtNDC(ndcX, ndcY);
        return;
      }
      // Tap/click existing furniture item to select/move/rotate/delete (works even in Mover mode)
      const hits = this.raycaster.intersectObjects(this.decorGroup.children, true);
      const found = hits.find((h) => typeof h.object.userData?.instanceId === 'string');
      this.callbacks.onSelectPlacedItem(found ? (found.object.userData.instanceId as string) : null);
      return;
    }

    // Explore mode click raycast against functional room anchors & doors
    const interactHits = this.raycaster.intersectObjects(this.scene.children, true);
    for (const h of interactHits) {
      let cur: THREE.Object3D | null = h.object;
      while (cur) {
        const id = cur.userData?.interactId as SafehouseInteractId | undefined;
        if (id) {
          if (this.readOnly && id !== 'door_exit') return;
          this.callbacks.onInteract(id);
          return;
        }
        cur = cur.parent;
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.paused || this.editState.mode !== 'edit') return;
    e.preventDefault();
    this.orbitDist = Math.max(5.5, Math.min(38, this.orbitDist + e.deltaY * 0.012));
  };

  private clampOrbitTarget(): void {
    const b = getUnlockedSafehouseBounds(this.layout.unlockedExpansions);
    const pad = 2.0;
    this.orbitTarget.x = Math.max(b.minX - pad, Math.min(b.maxX + pad, this.orbitTarget.x));
    this.orbitTarget.z = Math.max(b.minZ - pad, Math.min(b.maxZ + pad, this.orbitTarget.z));
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(240, this.container.clientWidth || 640);
    const h = Math.max(180, this.container.clientHeight || 360);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.paused) return;
    if (this.isSoftwareGl) {
      this.tick();
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed || this.paused) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
          if (state === gl.UNSIGNALED) {
            this.softTimerId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            this.softTimerId = window.setTimeout(() => this.scheduleNextFrame(), 64);
          }
        };
        this.softTimerId = window.setTimeout(poll, 8);
      } else {
        this.softTimerId = window.setTimeout(() => this.scheduleNextFrame(), 90);
      }
    } else {
      this.rafId = requestAnimationFrame(() => {
        this.tick();
        this.scheduleNextFrame();
      });
    }
  }

  private tick(): void {
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.008, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.clockSec += dt;

    if (this.editState.mode === 'explore') {
      this.stepExplore(dt);
    } else {
      this.stepEdit(dt);
    }

    // Smoothly animate remote online players inside this house
    this.stepRemoteAvatars(dt);

    // Subtle organic ambient animation (gentle lamp flicker)
    const baseLamp = isRoomAbandoned(this.layout.roomFinishes.living) ? 1.65 : 2.55;
    this.livingLamp.intensity = baseLamp + Math.sin(this.clockSec * 1.8) * 0.05;

    this.renderer.render(this.scene, this.camera);
  }

  private stepEdit(dt: number): void {
    this.isMovingLocal = false;
    let movedCam = false;

    if (this.targetOrbitPos) {
      const t = Math.min(1, dt * 6.5);
      this.orbitTarget.lerp(this.targetOrbitPos, t);
      movedCam = true;
      if (this.orbitTarget.distanceTo(this.targetOrbitPos) < 0.06) {
        this.orbitTarget.copy(this.targetOrbitPos);
        this.targetOrbitPos = null;
      }
    }

    // Full free WASD / Arrow panning across all unlocked rooms in Edit mode
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    if (this.keys.has('KeyQ')) this.orbitYaw += 1.6 * dt;
    if (this.keys.has('KeyC')) this.orbitYaw -= 1.6 * dt;

    forward += this.touchMove.y;
    strafe += this.touchMove.x;

    if (Math.abs(forward) > 0.02 || Math.abs(strafe) > 0.02) {
      this.targetOrbitPos = null;
      const panSpeed = Math.max(6.5, this.orbitDist * 0.45);
      const len = Math.hypot(forward, strafe);
      const nf = forward / Math.max(1, len);
      const ns = strafe / Math.max(1, len);
      const fwdX = -Math.sin(this.orbitYaw);
      const fwdZ = -Math.cos(this.orbitYaw);
      const rightX = Math.cos(this.orbitYaw);
      const rightZ = -Math.sin(this.orbitYaw);
      this.orbitTarget.x += (fwdX * nf + rightX * ns) * panSpeed * dt;
      this.orbitTarget.z += (fwdZ * nf + rightZ * ns) * panSpeed * dt;
      this.clampOrbitTarget();
      movedCam = true;
    }

    this.updateCameraTransform();
    if (movedCam && this.editState.catalogId && !this.ghostPinned && this.lastPointerNDC) {
      this.updateGhostAtNDC(this.lastPointerNDC.x, this.lastPointerNDC.y);
    }
  }

  private stepRemoteAvatars(dt: number): void {
    const k = Math.min(1, dt * 10);
    for (const ref of this.remoteAvatars.values()) {
      const dx = ref.targetX - ref.curX;
      const dz = ref.targetZ - ref.curZ;
      ref.curX += dx * k;
      ref.curZ += dz * k;
      const dYaw = Math.atan2(
        Math.sin(ref.targetYaw - ref.curYaw),
        Math.cos(ref.targetYaw - ref.curYaw),
      );
      ref.curYaw += dYaw * k;
      ref.group.position.set(ref.curX, 0, ref.curZ);
      ref.group.rotation.y = ref.curYaw;
      ref.group.visible = isRoomUnlocked(ref.roomId as SafehouseRoomId, this.layout.unlockedExpansions);

      const isStep = ref.moving || Math.hypot(dx, dz) > 0.04;
      if (isStep) {
        ref.walkPhase += dt * 9.5;
        const swing = Math.sin(ref.walkPhase) * 0.42;
        ref.leftLeg.rotation.x = swing;
        ref.rightLeg.rotation.x = -swing;
        ref.leftArm.rotation.x = -swing * 0.7;
        ref.rightArm.rotation.x = swing * 0.7;
      } else {
        ref.leftLeg.rotation.x *= 0.8;
        ref.rightLeg.rotation.x *= 0.8;
        ref.leftArm.rotation.x *= 0.8;
        ref.rightArm.rotation.x *= 0.8;
      }
    }
  }

  private stepExplore(dt: number): void {
    if (this.targetJumpPos) {
      const t = Math.min(1, dt * 6.5);
      this.posX += (this.targetJumpPos.x - this.posX) * t;
      this.posZ += (this.targetJumpPos.z - this.posZ) * t;
      const dYaw = Math.atan2(
        Math.sin(this.targetJumpPos.yaw - this.yaw),
        Math.cos(this.targetJumpPos.yaw - this.yaw),
      );
      this.yaw += dYaw * t;
      this.pitch += (this.targetJumpPos.pitch - this.pitch) * t;
      const clamped = clampInsideSafehouse(
        this.posX,
        this.posZ,
        this.posX,
        this.posZ,
        this.layout.unlockedExpansions,
      );
      if (clamped.roomId !== this.currentRoom) {
        this.currentRoom = clamped.roomId;
        this.callbacks.onRoomChange(clamped.roomId);
        this.updateRoomVisibility();
      }
      if (Math.hypot(this.targetJumpPos.x - this.posX, this.targetJumpPos.z - this.posZ) < 0.08) {
        this.targetJumpPos = null;
      }
    }

    // Keyboard & touch movement
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    if (this.keys.has('KeyQ')) this.yaw += 1.6 * dt;
    if (this.keys.has('KeyC')) this.yaw -= 1.6 * dt;

    forward += this.touchMove.y;
    strafe += this.touchMove.x;

    this.isMovingLocal = Math.abs(forward) > 0.02 || Math.abs(strafe) > 0.02 || Boolean(this.targetJumpPos);

    if (Math.abs(forward) > 0.02 || Math.abs(strafe) > 0.02) {
      this.targetJumpPos = null;
      const speed = 4.6;
      const len = Math.hypot(forward, strafe);
      const nf = forward / Math.max(1, len);
      const ns = strafe / Math.max(1, len);
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);
      const nextX = this.posX + (fx * nf + rx * ns) * speed * dt;
      const nextZ = this.posZ + (fz * nf + rz * ns) * speed * dt;
      const clamped = clampInsideSafehouse(
        this.posX,
        this.posZ,
        nextX,
        nextZ,
        this.layout.unlockedExpansions,
      );
      this.posX = clamped.x;
      this.posZ = clamped.z;
      if (clamped.roomId !== this.currentRoom) {
        this.currentRoom = clamped.roomId;
        this.callbacks.onRoomChange(clamped.roomId);
        this.updateRoomVisibility();
      }
    }

    this.updateCameraTransform();
    this.updateProximityHint();
  }

  private updateCameraTransform(): void {
    if (this.editState.mode === 'edit') {
      const cx = this.orbitTarget.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cy = this.orbitTarget.y + Math.sin(this.orbitPitch) * this.orbitDist;
      const cz = this.orbitTarget.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(this.orbitTarget);
      return;
    }

    this.camera.position.set(this.posX, 1.62, this.posZ);
    const lookX = this.posX - Math.sin(this.yaw) * Math.cos(this.pitch) * 4;
    const lookY = 1.62 + Math.sin(this.pitch) * 4;
    const lookZ = this.posZ - Math.cos(this.yaw) * Math.cos(this.pitch) * 4;
    this.camera.lookAt(lookX, lookY, lookZ);
  }

  private updateProximityHint(): void {
    let best: (typeof INTERACT_POINTS)[number] | null = null;
    let bestDist = Infinity;
    for (const pt of INTERACT_POINTS) {
      if (this.readOnly && pt.id !== 'door_exit') continue;
      if (pt.requiresLocked && this.layout.unlockedExpansions.includes(pt.requiresLocked)) continue;
      const d = Math.hypot(this.posX - pt.x, this.posZ - pt.z);
      if (d >= pt.radius || d >= bestDist) continue;
      if (
        pt.minFacingDot !== undefined &&
        !isFacingTarget(this.posX, this.posZ, this.yaw, pt.x, pt.z, pt.minFacingDot)
      ) {
        continue;
      }
      best = pt;
      bestDist = d;
    }
    const nextId = best?.id ?? null;
    if (nextId !== this.lastHintId) {
      this.lastHintId = nextId;
      this.callbacks.onInteractHint(
        best
          ? {
              id: best.id,
              label: best.label,
              sublabel: best.sublabel,
              actionLabel: best.actionLabel,
            }
          : null,
      );
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.setPaused(true);
    this.unbindEvents();
    this.resizeObserver.disconnect();
    for (const ref of this.remoteAvatars.values()) {
      ref.badgeTex.dispose();
      disposeSubtree(ref.group);
    }
    this.remoteAvatars.clear();
    for (const g of this.sharedRoomResources.geometries) g.dispose();
    for (const m of this.sharedRoomResources.materials) m.dispose();
    this.mats.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
  }
}
