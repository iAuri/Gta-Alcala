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
import {
  DECOR_CATALOG_BY_ID,
  DOORWAY_DEFS,
  EXPANSION_WINGS_BY_ID,
  ROOM_DEFS,
  ROOM_ORDER,
  clampInsideSafehouse,
  getRotatedFootprint,
  getVisibleRoomsFrom,
  isFacingTarget,
  isRoomUnlocked,
  snapToGrid,
  validateDecorPlacement,
  type PlacedDecorItem,
  type SafehouseExpansionId,
  type SafehouseLayoutState,
  type SafehouseLightingMood,
  type SafehouseRoomId,
} from '../shared/safehouseLayout.ts';
import type { GrowPotInfo, PlayerCarInfo } from '../shared/types.ts';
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
  | 'expansion_studio';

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
  onSelectPlacedItem: (instanceId: string | null) => void;
  onDebugStats?: (stats: { room: SafehouseRoomId; visibleRooms: number; placed: number }) => void;
}

export interface EditPreviewState {
  mode: 'explore' | 'edit';
  catalogId: string | null;
  rotSteps: 0 | 1 | 2 | 3;
  gridSnap: boolean;
  selectedInstanceId: string | null;
}

interface RoomSurfaceRefs {
  group: THREE.Group;
  floor: THREE.Mesh;
  walls: THREE.Mesh[];
  ceiling: THREE.Mesh;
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
  {
    id: 'expansion_lounge',
    x: -3.25,
    z: 4.1,
    radius: 2.0,
    label: 'Anexo I · Sala Lounge',
    sublabel: 'Ampliación +36 m² bloqueada',
    actionLabel: 'Ver ampliación',
    requiresLocked: 'lounge',
    minFacingDot: 0.45,
  },
  {
    id: 'expansion_studio',
    x: 3.25,
    z: 4.1,
    radius: 2.0,
    label: 'Anexo II · Galería VIP',
    sublabel: 'Ampliación +36 m² bloqueada',
    actionLabel: 'Ver ampliación',
    requiresLocked: 'studio',
    minFacingDot: 0.45,
  },
];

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
  private readonly lockedDoors = new Map<SafehouseExpansionId, THREE.Group>();
  private readonly decorGroup = new THREE.Group();
  private readonly decorMeshes = new Map<string, THREE.Group>();
  private readonly anchorHost = new THREE.Group();
  private readonly gridHelperGroup = new THREE.Group();

  private growAnchor: THREE.Group | null = null;
  private vaultAnchor: THREE.Group | null = null;
  private garageAnchor: THREE.Group | null = null;

  private ghostGroup: THREE.Group | null = null;
  private ghostCatalogId: string | null = null;
  private ghostMat: THREE.MeshBasicMaterial;
  private ghostRing: THREE.Mesh;
  private selectionRing: THREE.Mesh;

  // Lighting refs for mood switching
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

  // Edit orbit camera state
  private orbitTarget = new THREE.Vector3(0.4, 0.2, -0.8);
  private orbitYaw = -0.45;
  private orbitPitch = 0.88;
  private orbitDist = 23.5;

  // Input state
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private isDragging = false;
  private dragMoved = false;
  private lastPointer = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ghostHoverPos: { x: number; z: number; valid: boolean; reason?: string } | null = null;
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

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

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
    this.scene.fog = new THREE.Fog('#131713', 26, 52);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy() || 1;
    this.mats = new SafehouseMaterialLibrary(maxAniso);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.15, 70);

    // Architectural indoor lighting rig (balanced so plaster & ceilings never wash out)
    this.hemiLight = new THREE.HemisphereLight('#FFF3E0', '#38322C', 0.56);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#FFE4BE', 0.82);
    this.keyLight.position.set(8, 12, 9);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 36;
      const d = 16;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0008;
    }
    this.scene.add(this.keyLight);

    this.livingLamp = new THREE.PointLight('#FFD89B', 2.4, 16, 1.4);
    this.livingLamp.position.set(0, 3.15, 0.2);
    this.scene.add(this.livingLamp);

    this.growLight = new THREE.PointLight('#FFF0B8', 2.6, 14, 1.4);
    this.growLight.position.set(0, 2.7, -8.3);
    this.scene.add(this.growLight);

    this.vaultLight = new THREE.PointLight('#D1FAE5', 2.0, 13, 1.4);
    this.vaultLight.position.set(-9.2, 2.85, 0);
    this.scene.add(this.vaultLight);

    this.garageLight = new THREE.PointLight('#F1F5F9', 2.6, 15, 1.3);
    this.garageLight.position.set(10.2, 3.25, 0);
    this.scene.add(this.garageLight);

    // Edit grid & feedback rings
    this.buildEditHelpers();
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
    this.scene.add(this.gridHelperGroup);

    this.buildAllRooms();
    this.applyRoomFinishes();
    this.applyLightingMood(this.layout.lightingMood);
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

  private buildEditHelpers(): void {
    const gridMat = new THREE.LineBasicMaterial({
      color: '#8DA388',
      transparent: true,
      opacity: 0.24,
    });
    const makeRoomGrid = (roomId: SafehouseRoomId) => {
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
      const lines = new THREE.LineSegments(geo, gridMat);
      lines.userData.roomId = roomId;
      this.gridHelperGroup.add(lines);
    };
    ROOM_ORDER.forEach(makeRoomGrid);
    this.gridHelperGroup.visible = false;
  }

  private buildAllRooms(): void {
    for (const roomId of ROOM_ORDER) {
      const def = ROOM_DEFS[roomId];
      const b = def.bounds;
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      const h = def.ceilingY;

      const group = new THREE.Group();
      group.name = `room_${roomId}`;

      // Floor slab
      const floorGeo = new THREE.BoxGeometry(w, 0.16, d);
      const floor = new THREE.Mesh(floorGeo, this.mats.getFloorMaterial(def.defaultFloorFinish));
      floor.position.set(cx, -0.08, cz);
      floor.receiveShadow = true;
      group.add(floor);

      // Ceiling slab (hidden automatically during edit cutaway)
      const ceilGeo = new THREE.BoxGeometry(w + 0.16, 0.14, d + 0.16);
      const ceiling = new THREE.Mesh(ceilGeo, this.mats.ceilingMat);
      ceiling.position.set(cx, h + 0.07, cz);
      group.add(ceiling);

      // Subtle architectural ceiling light fixture in each room
      const fixture = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.08, 16),
        this.mats.darkSteelMat,
      );
      fixture.position.set(cx, h - 0.04, cz);
      ceiling.add(fixture);
      fixture.position.set(0, -0.1, 0);
      const glowDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16),
        new THREE.MeshBasicMaterial({ color: roomId === 'garage' ? '#F8FAFC' : '#FFF3D1' }),
      );
      glowDisc.position.set(0, -0.045, 0);
      fixture.add(glowDisc);

      // Build exact segmented perimeter walls with doorway openings (zero overlap between neighbors)
      const walls: THREE.Mesh[] = [];
      const wallMat = this.mats.getWallMaterial(def.defaultWallFinish);
      const thick = 0.14;
      const wallOffset = thick / 2 + 0.015;
      const doorH = 2.55;

      const addWallMesh = (ww: number, wh: number, wd: number, wx: number, wy: number, wz: number) => {
        if (ww <= 0.05 || wh <= 0.05 || wd <= 0.05) return;
        const m = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), wallMat);
        m.position.set(wx, wy, wz);
        m.castShadow = !this.isSoftwareGl;
        m.receiveShadow = true;
        group.add(m);
        walls.push(m);
      };

      const addBaseboard = (ww: number, wd: number, wx: number, wz: number) => {
        const bb = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.14, wd), this.mats.trimWoodMat);
        bb.position.set(wx, 0.07, wz);
        group.add(bb);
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
        let cursor = b.minX;
        for (const gap of gaps) {
          if (gap.min > cursor + 0.05) {
            const segW = gap.min - cursor;
            addWallMesh(segW, h, thick, cursor + segW / 2, h / 2, zPos);
            addBaseboard(segW, 0.05, cursor + segW / 2, zPos + insetSign * 0.11);
          }
          // Lintel header above doorway
          const gapW = gap.max - gap.min;
          addWallMesh(gapW, h - doorH, thick, gap.min + gapW / 2, doorH + (h - doorH) / 2, zPos);
          // Wooden architrave frame on interior face
          addWallMesh(0.11, doorH + 0.08, 0.24, gap.min + 0.05, (doorH + 0.08) / 2, zPos);
          addWallMesh(0.11, doorH + 0.08, 0.24, gap.max - 0.05, (doorH + 0.08) / 2, zPos);
          addWallMesh(gapW + 0.04, 0.11, 0.24, gap.min + gapW / 2, doorH + 0.05, zPos);
          cursor = gap.max;
        }
        if (b.maxX > cursor + 0.05) {
          const segW = b.maxX - cursor;
          addWallMesh(segW, h, thick, cursor + segW / 2, h / 2, zPos);
          addBaseboard(segW, 0.05, cursor + segW / 2, zPos + insetSign * 0.11);
        }
      };

      const buildVerticalWall = (axis: 'west' | 'east', xPos: number, insetSign: number) => {
        const gaps = cutoutsAlong(axis);
        let cursor = b.minZ;
        for (const gap of gaps) {
          if (gap.min > cursor + 0.05) {
            const segD = gap.min - cursor;
            addWallMesh(thick, h, segD, xPos, h / 2, cursor + segD / 2);
            addBaseboard(0.05, segD, xPos + insetSign * 0.11, cursor + segD / 2);
          }
          const gapD = gap.max - gap.min;
          addWallMesh(thick, h - doorH, gapD, xPos, doorH + (h - doorH) / 2, gap.min + gapD / 2);
          addWallMesh(0.24, doorH + 0.08, 0.11, xPos, (doorH + 0.08) / 2, gap.min + 0.05);
          addWallMesh(0.24, doorH + 0.08, 0.11, xPos, (doorH + 0.08) / 2, gap.max - 0.05);
          addWallMesh(0.24, 0.11, gapD + 0.04, xPos, doorH + 0.05, gap.min + gapD / 2);
          cursor = gap.max;
        }
        if (b.maxZ > cursor + 0.05) {
          const segD = b.maxZ - cursor;
          addWallMesh(thick, h, segD, xPos, h / 2, cursor + segD / 2);
          addBaseboard(0.05, segD, xPos + insetSign * 0.11, cursor + segD / 2);
        }
      };

      buildHorizontalWall('north', b.minZ + wallOffset, 1);
      buildHorizontalWall('south', b.maxZ - wallOffset, -1);
      buildVerticalWall('west', b.minX + wallOffset, 1);
      buildVerticalWall('east', b.maxX - wallOffset, -1);

      // Architectural signage plaques & front exit door inside living room hub
      if (roomId === 'living') {
        const signOffset = thick + 0.03;
        this.addDoorSign(group, 'CULTIVO 3D', '3 MACETAS EN VIVO', '#84CC16', 0, 2.98, b.minZ + signOffset, 0);
        this.addDoorSign(group, 'CÁMARA', 'CAJA FUERTE PRIVADA', '#10B981', b.minX + signOffset, 2.98, 0, Math.PI / 2);
        this.addDoorSign(group, 'TALLER', 'GARAJE Y TUNING', '#F59E0B', b.maxX - signOffset, 2.98, 0, -Math.PI / 2);
        this.addDoorSign(group, 'SALIDA', 'ALCALÁ DE LOS GAZULES', '#94A3B8', 0, 2.98, b.maxZ - signOffset, Math.PI);

        // Realistic front exit door leaf + brass handle + welcome mat
        const exitGrp = new THREE.Group();
        exitGrp.position.set(0, 0, b.maxZ - thick - 0.04);
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 2.38, 0.09),
          this.mats.trimWoodMat,
        );
        leaf.position.set(0, 1.19, 0);
        leaf.userData.interactId = 'door_exit';
        exitGrp.add(leaf);
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(1.68, 2.48, 0.05),
          this.mats.darkSteelMat,
        );
        frame.position.set(0, 1.24, 0.03);
        exitGrp.add(frame);
        const handle = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 10, 10),
          this.mats.brassMat,
        );
        handle.position.set(0.55, 1.08, -0.08);
        exitGrp.add(handle);
        const doormat = new THREE.Mesh(
          new THREE.BoxGeometry(1.25, 0.02, 0.65),
          new THREE.MeshStandardMaterial({ color: '#6E5035', roughness: 0.96 }),
        );
        doormat.position.set(0, 0.015, -0.52);
        exitGrp.add(doormat);
        group.add(exitGrp);

        // Locked annex doors for Lounge (SW) and Studio (SE)
        this.addLockedAnnexDoor(group, 'lounge', -3.25, b.maxZ - wallOffset, '#A855F7');
        this.addLockedAnnexDoor(group, 'studio', 3.25, b.maxZ - wallOffset, '#38BDF8');

        // Framed Andalusian window strip on upper north side of living wall
        const winGlass = new THREE.Mesh(
          new THREE.BoxGeometry(1.85, 0.95, 0.04),
          new THREE.MeshBasicMaterial({ color: '#2B3F56' }),
        );
        winGlass.position.set(-3.15, 2.15, b.minZ + thick + 0.045);
        group.add(winGlass);
        const winFrame = new THREE.Mesh(
          new THREE.BoxGeometry(1.98, 1.08, 0.06),
          this.mats.darkSteelMat,
        );
        winFrame.position.set(-3.15, 2.15, b.minZ + thick + 0.025);
        group.add(winFrame);
      }

      // Cozy ambience detail inside annex rooms so unlocking feels genuinely rewarding
      if (roomId === 'lounge') {
        const hearth = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 0.95, 0.55),
          this.mats.darkSteelMat,
        );
        hearth.position.set(cx, 0.475, b.maxZ - 0.4);
        group.add(hearth);
        const ember = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.34, 0.12),
          new THREE.MeshBasicMaterial({ color: '#F97316' }),
        );
        ember.position.set(cx, 0.48, b.maxZ - 0.65);
        group.add(ember);
      }
      if (roomId === 'studio') {
        const pedestal = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.5, 0.85, 18),
          this.mats.brushedSteelMat,
        );
        pedestal.position.set(cx, 0.425, b.maxZ - 1.15);
        group.add(pedestal);
        const trophy = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.26, 0),
          this.mats.goldMat,
        );
        trophy.position.set(cx, 1.25, b.maxZ - 1.15);
        group.add(trophy);
      }

      this.scene.add(group);
      this.roomRefs.set(roomId, { group, floor, walls, ceiling });
    }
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
  ): void {
    const def = EXPANSION_WINGS_BY_ID.get(expId)!;
    const grp = new THREE.Group();
    grp.position.set(cx, 0, cz);

    const doorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 2.48, 0.14),
      this.mats.darkSteelMat,
    );
    doorPanel.position.set(0, 1.24, 0);
    doorPanel.userData.interactId = expId === 'lounge' ? 'expansion_lounge' : 'expansion_studio';
    grp.add(doorPanel);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(2.04, 2.24, 0.04),
      new THREE.MeshStandardMaterial({ color: '#2B2F2B', roughness: 0.65 }),
    );
    trim.position.set(0, 1.22, -0.07);
    grp.add(trim);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.48),
      this.mats.getSignMaterial(
        expId === 'lounge' ? 'ANEXO LOUNGE' : 'GALERÍA VIP',
        `AMPLIAR · ${def.price.toLocaleString('es-ES')} GZC`,
        accentHex,
      ),
    );
    sign.position.set(0, 1.48, -0.11);
    sign.rotation.y = Math.PI;
    sign.userData.interactId = expId === 'lounge' ? 'expansion_lounge' : 'expansion_studio';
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
    }
  }

  private applyLightingMood(mood: SafehouseLightingMood): void {
    if (mood === 'day') {
      this.renderer.toneMappingExposure = 1.02;
      this.scene.background = new THREE.Color('#27323A');
      this.hemiLight.color.set('#F5FAFF');
      this.hemiLight.groundColor.set('#6C6559');
      this.hemiLight.intensity = 0.88;
      this.keyLight.color.set('#FFF9EC');
      this.keyLight.intensity = 1.15;
      this.livingLamp.intensity = 0.9;
      this.growLight.intensity = 2.0;
      this.vaultLight.intensity = 1.6;
      this.garageLight.intensity = 2.1;
    } else if (mood === 'night') {
      this.renderer.toneMappingExposure = 0.86;
      this.scene.background = new THREE.Color('#0A0D10');
      this.hemiLight.color.set('#6A80A3');
      this.hemiLight.groundColor.set('#1C1814');
      this.hemiLight.intensity = 0.34;
      this.keyLight.color.set('#8DA5CC');
      this.keyLight.intensity = 0.36;
      this.livingLamp.color.set('#FFBD6B');
      this.livingLamp.intensity = 2.8;
      this.growLight.intensity = 2.4;
      this.vaultLight.intensity = 1.9;
      this.garageLight.intensity = 2.1;
    } else {
      // warm Mediterranean evening default
      this.renderer.toneMappingExposure = 0.88;
      this.scene.background = new THREE.Color('#131713');
      this.hemiLight.color.set('#FFF1DC');
      this.hemiLight.groundColor.set('#3A322A');
      this.hemiLight.intensity = 0.56;
      this.keyLight.color.set('#FFE4BE');
      this.keyLight.intensity = 0.78;
      this.livingLamp.color.set('#FFD89B');
      this.livingLamp.intensity = 1.85;
      this.growLight.intensity = 2.1;
      this.vaultLight.intensity = 1.65;
      this.garageLight.intensity = 2.0;
    }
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
    this.vaultAnchor.position.set(-11.4, 0, 0);
    this.anchorHost.add(this.vaultAnchor);

    this.garageAnchor = buildGarageBayAnchor(this.mats, this.activeCar, this.isSoftwareGl);
    this.garageAnchor.position.set(10.35, 0, 0);
    this.anchorHost.add(this.garageAnchor);
  }

  private syncExpansionDoors(): void {
    (['lounge', 'studio'] as SafehouseExpansionId[]).forEach((expId) => {
      const door = this.lockedDoors.get(expId);
      if (door) {
        door.visible = !this.layout.unlockedExpansions.includes(expId);
      }
    });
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
    const visibleSet = getVisibleRoomsFrom(
      overview ? null : this.currentRoom,
      this.layout.unlockedExpansions,
      overview,
    );

    for (const roomId of ROOM_ORDER) {
      const ref = this.roomRefs.get(roomId);
      if (!ref) continue;
      const unlocked = isRoomUnlocked(roomId, this.layout.unlockedExpansions);
      ref.group.visible = unlocked && visibleSet.has(roomId);
      // Dollhouse cutaway in Edit mode hides ceiling slabs cleanly
      ref.ceiling.visible = !overview;
    }

    // Also keep functional bay anchors synchronized with their owning room visibility
    if (this.growAnchor) this.growAnchor.visible = visibleSet.has('grow');
    if (this.vaultAnchor) this.vaultAnchor.visible = visibleSet.has('vault');
    if (this.garageAnchor) this.garageAnchor.visible = visibleSet.has('garage');

    // Sync decor visibility per room
    for (const item of this.layout.placedItems) {
      const mesh = this.decorMeshes.get(item.instanceId);
      if (mesh) mesh.visible = visibleSet.has(item.roomId);
    }

    // Sync grid lines to unlocked rooms in edit mode
    this.gridHelperGroup.visible = overview;
    this.gridHelperGroup.children.forEach((child) => {
      const rid = child.userData.roomId as SafehouseRoomId;
      child.visible = isRoomUnlocked(rid, this.layout.unlockedExpansions);
    });

    this.callbacks.onDebugStats?.({
      room: this.currentRoom,
      visibleRooms: visibleSet.size,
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
      const prevMood = this.layout.lightingMood;
      this.layout = next.layout;
      this.applyRoomFinishes();
      this.syncDecorMeshes();
      this.syncExpansionDoors();
      if (next.layout.lightingMood !== prevMood) {
        this.applyLightingMood(next.layout.lightingMood);
      }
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
    const modeChanged = state.mode !== this.editState.mode;
    this.editState = state;
    if (modeChanged) {
      this.targetJumpPos = null;
      this.updateRoomVisibility();
      if (state.mode === 'explore') {
        this.hideGhost();
      }
    }
    if (state.mode === 'edit' && state.catalogId !== this.ghostCatalogId) {
      this.rebuildGhost(state.catalogId);
    }
    this.updateSelectionRing();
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
      this.orbitTarget.set((b.minX + b.maxX) / 2, 0.3, (b.minZ + b.maxZ) / 2);
      return;
    }
    this.targetJumpPos = { x: sp.x, z: sp.z, yaw: sp.yaw, pitch: -0.05 };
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

  private hideGhost(): void {
    if (this.ghostGroup) this.ghostGroup.visible = false;
    this.ghostRing.visible = false;
    this.ghostHoverPos = null;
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
      this.hideGhost();
      return;
    }
    const x = this.editState.gridSnap ? snapToGrid(hit.x) : hit.x;
    const z = this.editState.gridSnap ? snapToGrid(hit.z) : hit.z;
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
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
  }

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
    this.dragMoved = false;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.paused) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

    if (this.editState.mode === 'edit' && this.editState.catalogId && !this.isDragging) {
      this.updateGhostAtNDC(ndcX, ndcY);
    }

    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) this.dragMoved = true;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;

    if (this.editState.mode === 'edit') {
      this.orbitYaw -= dx * 0.007;
      this.orbitPitch = Math.max(0.42, Math.min(1.38, this.orbitPitch + dy * 0.006));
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
    this.isDragging = false;
    if (wasDrag || this.paused) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.pointerNDC.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    if (this.editState.mode === 'edit') {
      if (this.editState.catalogId) {
        this.updateGhostAtNDC(ndcX, ndcY);
        if (this.ghostHoverPos) {
          this.callbacks.onPlacementClick(
            this.ghostHoverPos.x,
            this.ghostHoverPos.z,
            this.ghostHoverPos.valid,
            this.ghostHoverPos.reason,
          );
        }
        return;
      }
      // Click existing furniture item to select/move/delete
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
    this.orbitDist = Math.max(8, Math.min(30, this.orbitDist + e.deltaY * 0.012));
  };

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
      this.updateCameraTransform();
    }

    // Subtle organic ambient animation (gentle lamp flicker & vault wheel shimmer)
    this.livingLamp.intensity =
      (this.layout.lightingMood === 'night' ? 3.1 : this.layout.lightingMood === 'day' ? 1.35 : 2.4) +
      Math.sin(this.clockSec * 1.8) * 0.06;

    this.renderer.render(this.scene, this.camera);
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
    this.mats.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
  }
}
