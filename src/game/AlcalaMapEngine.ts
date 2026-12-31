import * as THREE from 'three';
import {
  BOUTIQUE_SPOT,
  CAR_MODELS_BY_SLUG,
  CAR_ROAD_NETWORK,
  COMBAT_KILL_REWARD_GZC,
  computeEffectiveCarStats,
  FAIRGROUND_SPOT,
  getLakeContourRadius,
  getLakeNormalizedDist,
  getOceanShoreX,
  getOceanWaterDepthFactor,
  getUnderseaTunnelRoadY,
  getUnderseaTunnelSlopeAngle,
  getWestOceanShoreX,
  HIGHWAY_ENTRY_RADIUS,
  HIGHWAY_SPOT,
  HUNTING_FOREST_CENTER,
  isNearFishingSpot,
  isNearHuntingSpot,
  isPointInLakeWater,
  isPointInOceanWater,
  isPointInUnderseaTunnelCorridor,
  isPointInUnderseaTunnelInterior,
  isPointOnLakePier,
  isPointOnOceanPier,
  isPointOnPavedRoad,
  LAKE_CENTER,
  LANDMARKS,
  MINE_SPOT,
  MUSIC_VENUE_RADIUS,
  MUSIC_VENUE_SPOT,
  OCEAN_PIER_LAND,
  OCEAN_PIER_TIP,
  SHARK_HOME_POS,
  SOUTH_BEACH_CLUB_SPOT,
  SOUTH_PINE_SPOT,
  UNDERSEA_TUNNEL,
  STREET_SIGNS,
  TOWN_NPC_NAMES,
  WORLD_HEIGHT,
  WORLD_MAX_X,
  WORLD_MAX_Y,
  WORLD_MIN_X,
  WORLD_MIN_Y,
  WORLD_WIDTH,
  ZONES,
  getSeaVesselDef,
  type ZoneId,
} from '../shared/constants.ts';
import { PLATFORMER_PORTAL } from '../shared/platformer.ts';
import {
  AVATAR_EMOTE_MAP,
  isValidAvatarEmoteId,
  type AvatarEmoteId,
} from '../shared/emotes.ts';
import {
  ACTIVITY_PROTECTION_MESSAGE,
  isProtectedMoneyActivity,
} from '../shared/activityProtection.ts';
import { getClanDisplayName } from '../shared/clans.ts';
import type {
  ChestInfo,
  ClanChestInfo,
  OceanSharkState,
  OnlinePlayer,
  PlayerCarInfo,
  PlayerProfile,
  PropertyInfo,
  ShopItemInfo,
} from '../shared/types.ts';
import {
  createNorthMountainsAndMineBiome,
  createSeaVesselMesh3D,
  createSouthDeepPineForestBiome,
  createWestBeachAndOceanBiome,
  getOceanWaveHeight,
} from './alcalaBiomes3D.ts';
import {
  createAlamedaFountain,
  createAsphaltCarRoad,
  createCar3D,
  createChest3D,
  createFairgroundGroup,
  createLandmarkGroup,
  createMurallasAndPasture,
  createPlatformerPortalGroup,
  createPlazaSlab,
  createPropertyGroup,
  createPropertyOverlayGroup,
  createRealisticForestGroup,
  createRealisticLakeGroup,
  createRoadRibbon,
  createTerrainMesh,
  createTreeCluster,
  createUnderseaHighwayTunnel,
  createUrbanStoneGround,
  getTerrainHeight,
  to3DX,
  to3DZ,
  WORLD_SCALE,
  type PropertyVisualHandles,
} from './alcalaModels3D.ts';
import { createAtmosphericMistLayer, createHyperRealMeadowGrass } from './alcalaRealism3D.ts';
import { createCarreraOnlineEntranceGroup } from './carreraOnlineEntrance3D.ts';
import { WorldNavTrail3D } from './worldNavTrail3D.ts';
import {
  computeWorldRoute,
  projectOntoRoute,
  type ActiveNavigationRoute,
} from '../shared/worldMapRegistry.ts';
import {
  createJerezCityGroup,
  JEREZ_BUILDING_ROOF_HEIGHTS,
  JEREZ_CAR_LOOPS,
  JEREZ_PEDESTRIANS,
} from './jerezCity3D.ts';
import {
  animateLivestockRigs,
  buildLivestockParcelColliders,
  createLivestockInfrastructure,
  createLivestockPropertyGroup,
  type AnimatedAnimalRig,
} from './livestockZone3D.ts';
import { buildLostForestEntrance3D } from './lostForestEntrance3D.ts';
import { LOST_FOREST_ENTRANCE_SPOT, LOST_FOREST_RETURN_SPOT } from '../shared/lostForest.ts';
import { buildBackdoomsEntrance3D } from './backdoomsEntrance3D.ts';
import {
  BACKDOOMS_AUTO_ENTER_RADIUS,
  BACKDOOMS_ENTRANCE_SPOT,
  BACKDOOMS_ENTRY_RADIUS,
  BACKDOOMS_RETURN_SPOT,
} from '../shared/backdooms.ts';
import {
  AREA_SUR_AUTO_ENTER_RADIUS,
  AREA_SUR_ENTRANCE_SPOT,
  AREA_SUR_ENTRY_RADIUS,
  AREA_SUR_RETURN_SPOT,
} from '../shared/areaSur.ts';
import {
  PASEO_GANADERO_CENTER_X,
  type LivestockParcelSummary,
  type LivestockSpeciesId,
} from '../shared/livestock.ts';
import { createPremiumCar3D } from './showroomCars3D.ts';
import {
  createAvatarRig,
  createLabelSprite,
  createLampGroundPoolTexture,
  createProceduralTextures,
  createSkyDome,
  createSpeechBubbleSprite,
  createStudioRenderer,
  disposeObject3D,
  freezeStaticHierarchy,
  SpatialColliderGrid2D,
  type AvatarRig,
  type ProceduralTextures,
  type StudioRendererBundle,
} from './threeShared.ts';
import {
  WORLD_DAY_CYCLE_MS,
  WORLD_TIME_EPOCH_MS,
  createWorldLightingState,
  evaluateWorldLighting,
  getSyncedNowMs,
  getWorldHourFloat,
  type WorldLightingState,
} from '../shared/worldTime.ts';
import {
  evaluateWorldWeather,
  getWorldGameDayIndex,
  getWorldWeatherControl,
  subscribeLightningStrikes,
} from '../shared/worldWeather.ts';
import { createWeatherSystem3D, type WeatherSystem3D } from './weatherSystem3D.ts';
import {
  isMapWeatherAudioAllowed,
  notifyReturnedToMapAudio,
  setWorldRainAmbience,
  sfx,
  stopWorldRainAmbience,
  stopWorldWeatherAudio,
} from '../lib/audio.ts';
import {
  computeTargetPixelRatio,
  getGraphicsQualityMode,
  isTouchMobileDevice,
  shouldRenderPacedFrame,
  subscribeGraphicsSettings,
} from '../lib/graphics.ts';
import { updateSharedCarLightingMood } from './carLights3D.ts';
import {
  LOST_FOREST_CULL_BOUNDS,
  drainWarmupQueueBatch,
  extractUniqueTexturesFromTree,
  isWithinCullRadiusSq,
} from './worldCulling.ts';

interface FloatingPopup3D {
  sprite: THREE.Sprite;
  age: number;
  ttl: number;
}

interface NpcEntity3D {
  id: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  speed: number;
  baseSpeed: number;
  rig: AvatarRig;
  quote: string;
  quoteTimer: number;
  bubble: THREE.Sprite;
  hp: number;
  maxHp: number;
  isAlive: boolean;
  respawnTimer: number;
  targetX: number;
  targetY: number;
  shootTimer: number;
  isAggro: boolean;
  role: 'stroll' | 'chop' | 'mine' | 'surf' | 'sand';
  homeX: number;
  homeY: number;
  actionProp: THREE.Object3D | null;
  quotesPool: string[];
  quoteIdx: number;
  bubbleCache?: Map<string, THREE.Sprite>;
}

interface Bullet3D {
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  isNpcBullet: boolean;
  isRocket: boolean;
  weaponType: string;
  shooterUid: string | null;
  damage: number;
  pvpDamage: number;
  age: number;
  ttl: number;
}

interface MuzzleFlashSlot {
  active: boolean;
  group: THREE.Group;
  flashGroup: THREE.Group;
  jet: THREE.Mesh;
  innerJet: THREE.Mesh;
  spikes: THREE.Mesh[];
  flashMaterials: THREE.MeshBasicMaterial[];
  smokeMesh: THREE.Mesh;
  smokeMaterial: THREE.MeshBasicMaterial;
  age: number;
  ttl: number;
  baseScale: number;
  isImpact: boolean;
}

interface ExhaustPuffSlot {
  active: boolean;
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  ttl: number;
  baseScale: number;
}

function markShared<T extends THREE.BufferGeometry | THREE.Material>(obj: T): T {
  obj.userData.shared = true;
  return obj;
}

let cachedBulletMaterials: {
  brass: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  crimsonCopper: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  olive: THREE.MeshStandardMaterial;
  bandRed: THREE.MeshStandardMaterial;
  tracerOuter: THREE.MeshBasicMaterial;
  tracerInner: THREE.MeshBasicMaterial;
  tracerEnemy: THREE.MeshBasicMaterial;
  exhaustOuter: THREE.MeshBasicMaterial;
} | null = null;

function getBulletMaterials() {
  if (cachedBulletMaterials) return cachedBulletMaterials;
  cachedBulletMaterials = {
    brass: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xe2b23b,
        metalness: 0.88,
        roughness: 0.18,
        emissive: 0x5c3600,
        emissiveIntensity: 0.3,
      }),
    ),
    copper: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xd97a36,
        metalness: 0.84,
        roughness: 0.22,
        emissive: 0x6b2c06,
        emissiveIntensity: 0.35,
      }),
    ),
    crimsonCopper: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xc24127,
        metalness: 0.78,
        roughness: 0.25,
        emissive: 0x7a1c0b,
        emissiveIntensity: 0.4,
      }),
    ),
    steel: markShared(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        metalness: 0.82,
        roughness: 0.28,
      }),
    ),
    olive: markShared(
      new THREE.MeshStandardMaterial({
        color: 0x4b5c34,
        metalness: 0.42,
        roughness: 0.55,
      }),
    ),
    bandRed: markShared(
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        metalness: 0.35,
        roughness: 0.45,
      }),
    ),
    tracerOuter: markShared(
      new THREE.MeshBasicMaterial({
        color: 0xff9a1f,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
    tracerInner: markShared(
      new THREE.MeshBasicMaterial({
        color: 0xfff3b8,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
    tracerEnemy: markShared(
      new THREE.MeshBasicMaterial({
        color: 0xff5a1f,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
    exhaustOuter: markShared(
      new THREE.MeshBasicMaterial({
        color: 0xff6b00,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  };
  return cachedBulletMaterials;
}

let cachedFlashSharedGeo: {
  core: THREE.SphereGeometry;
  cone: THREE.ConeGeometry;
  spike: THREE.ConeGeometry;
  smoke: THREE.SphereGeometry;
  bulletTip: THREE.ConeGeometry;
  bulletBody: THREE.CylinderGeometry;
  tracerCone: THREE.ConeGeometry;
} | null = null;

function getBulletAndFlashGeos() {
  if (cachedFlashSharedGeo) return cachedFlashSharedGeo;
  const bulletTip = markShared(new THREE.ConeGeometry(1, 1, 10));
  bulletTip.rotateX(Math.PI / 2); // Tip points toward +Z

  const bulletBody = markShared(new THREE.CylinderGeometry(1, 0.96, 1, 10));
  bulletBody.rotateX(Math.PI / 2); // Axis aligned along Z

  const tracerCone = markShared(new THREE.ConeGeometry(1, 1, 8));
  tracerCone.rotateX(-Math.PI / 2); // Base at +Z, pointed tail tapering toward -Z

  const cone = markShared(new THREE.ConeGeometry(1, 1, 8));
  cone.rotateX(Math.PI / 2);

  const spike = markShared(new THREE.ConeGeometry(0.22, 1, 6));

  cachedFlashSharedGeo = {
    core: markShared(new THREE.SphereGeometry(1, 8, 8)),
    cone,
    spike,
    smoke: markShared(new THREE.SphereGeometry(1, 8, 8)),
    bulletTip,
    bulletBody,
    tracerCone,
  };
  return cachedFlashSharedGeo;
}

function createRealisticBulletMesh(weaponType: string, isHostile: boolean): THREE.Group {
  const mats = getBulletMaterials();
  const geos = getBulletAndFlashGeos();
  const group = new THREE.Group();

  if (weaponType === 'bazoca') {
    // Realistic RPG warhead pointing +Z
    const warhead = new THREE.Mesh(geos.bulletTip, mats.steel);
    warhead.scale.set(0.26, 0.26, 0.65);
    warhead.position.z = 0.72;

    const noseBand = new THREE.Mesh(geos.bulletBody, mats.bandRed);
    noseBand.scale.set(0.24, 0.24, 0.2);
    noseBand.position.z = 0.34;

    const body = new THREE.Mesh(geos.bulletBody, mats.olive);
    body.scale.set(0.2, 0.2, 0.92);
    body.position.z = -0.2;

    const exhaustOuter = new THREE.Mesh(geos.tracerCone, mats.exhaustOuter);
    exhaustOuter.scale.set(0.25, 0.25, 2.35);
    exhaustOuter.position.z = -1.75;

    const exhaustInner = new THREE.Mesh(geos.tracerCone, mats.tracerInner);
    exhaustInner.scale.set(0.14, 0.14, 1.45);
    exhaustInner.position.z = -1.35;

    group.add(warhead, noseBand, body, exhaustOuter, exhaustInner);
    return group;
  }

  const r = weaponType === 'escopeta' ? 0.13 : weaponType === 'fusil' ? 0.145 : 0.15;
  const tipLen = weaponType === 'escopeta' ? 0.28 : weaponType === 'fusil' ? 0.48 : 0.36;
  const bodyLen = weaponType === 'escopeta' ? 0.30 : weaponType === 'fusil' ? 0.58 : 0.40;
  const tailLen = weaponType === 'escopeta' ? 1.15 : weaponType === 'fusil' ? 2.35 : 1.70;

  const tip = new THREE.Mesh(geos.bulletTip, isHostile ? mats.crimsonCopper : mats.copper);
  tip.scale.set(r, r, tipLen);
  tip.position.z = bodyLen * 0.5 + tipLen * 0.5;

  const casing = new THREE.Mesh(geos.bulletBody, mats.brass);
  casing.scale.set(r, r, bodyLen);
  casing.position.z = 0;

  const tracerOuter = new THREE.Mesh(
    geos.tracerCone,
    isHostile ? mats.tracerEnemy : mats.tracerOuter,
  );
  tracerOuter.scale.set(r * 0.95, r * 0.95, tailLen);
  tracerOuter.position.z = -bodyLen * 0.5 - tailLen * 0.48;

  const tracerCore = new THREE.Mesh(geos.tracerCone, mats.tracerInner);
  tracerCore.scale.set(r * 0.52, r * 0.52, tailLen * 0.58);
  tracerCore.position.z = -bodyLen * 0.5 - tailLen * 0.28;

  group.add(tip, casing, tracerOuter, tracerCore);
  return group;
}

interface CarEntity3D {
  id: number;
  name: string;
  color: string;
  x: number;
  y: number;
  headingRad: number;
  route: [number, number][];
  routeIdx: number;
  cruiseSpeed: number;
  topSpeed: number;
  displayKmh?: number;
  currentSpeed: number;
  steerTurnRate: number;
  mode: 'cruise' | 'driven' | 'parked';
  isPersonal?: boolean;
  personalCarId?: number;
  appearanceSig?: string;
  exhaustTimer: number;
  blockedSec: number;
  laneDodge: number;
  mesh: THREE.Group;
}

function buildCarLaneLoop(
  pts: [number, number][],
  laneOffsetPx: number,
  loopAroundEnds: boolean,
): [number, number][] {
  const raw: [number, number][] = [];
  const pushUnique = (px: number, py: number) => {
    if (
      raw.length === 0 ||
      Math.hypot(px - raw[raw.length - 1][0], py - raw[raw.length - 1][1]) > 2.5
    ) {
      raw.push([px, py]);
    }
  };
  const sampleSeg = (a: [number, number], b: [number, number], offset: number) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    // Right-hand lane normal in map (+X east, +Y south) coords
    const nx = (-dy / len) * offset;
    const ny = (dx / len) * offset;
    const steps = Math.max(2, Math.ceil(len / 34));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      pushUnique(a[0] + dx * t + nx, a[1] + dy * t + ny);
    }
  };

  if (loopAroundEnds && pts.length >= 2) {
    for (let i = 0; i < pts.length - 1; i++) {
      sampleSeg(pts[i], pts[i + 1], laneOffsetPx);
    }
    const pLast = pts[pts.length - 1];
    const pPrev = pts[pts.length - 2];
    const fAngle = Math.atan2(pLast[1] - pPrev[1], pLast[0] - pPrev[0]);
    const r = Math.max(12.5, Math.abs(laneOffsetPx) + 3.5);
    for (let a = 0; a <= 6; a++) {
      const ang = fAngle + Math.PI / 2 - (a / 6) * Math.PI;
      pushUnique(pLast[0] + Math.cos(ang) * r, pLast[1] + Math.sin(ang) * r);
    }
    for (let i = pts.length - 1; i > 0; i--) {
      sampleSeg(pts[i], pts[i - 1], laneOffsetPx);
    }
    const pFirst = pts[0];
    const pSecond = pts[1];
    const rAngle = Math.atan2(pFirst[1] - pSecond[1], pFirst[0] - pSecond[0]);
    for (let a = 0; a <= 6; a++) {
      const ang = rAngle + Math.PI / 2 - (a / 6) * Math.PI;
      pushUnique(pFirst[0] + Math.cos(ang) * r, pFirst[1] + Math.sin(ang) * r);
    }
  } else {
    for (let i = 0; i < pts.length; i++) {
      sampleSeg(pts[i], pts[(i + 1) % pts.length], laneOffsetPx);
    }
  }

  if (raw.length < 4) return raw;
  const spline = new THREE.SplineCurve(raw.map(([x, y]) => new THREE.Vector2(x, y)));
  (spline as unknown as { closed?: boolean }).closed = true;
  const totalLen = spline.getLength();
  const sampleCount = Math.max(raw.length, Math.ceil(totalLen / 18));
  const spaced = spline.getSpacedPoints(sampleCount);
  const res: [number, number][] = [];
  for (let i = 0; i < spaced.length - 1; i++) {
    res.push([spaced[i].x, spaced[i].y]);
  }
  return res;
}

function getCarGroundY(x: number, y: number): number {
  if (isPointInUnderseaTunnelCorridor(x, y, 2)) {
    return getUnderseaTunnelRoadY(x) + 0.04;
  }
  if (
    x >= -1290 &&
    x <= UNDERSEA_TUNNEL.westRampEndX + 2 &&
    Math.abs(y - UNDERSEA_TUNNEL.y) <= 58
  ) {
    return UNDERSEA_TUNNEL.surfaceY + 0.04;
  }
  return getTerrainHeight(x, y) + (isPointOnPavedRoad(x, y, 2) ? 0.145 : 0.08);
}

export interface VehicleHudState {
  drivingCar: {
    id: number;
    name: string;
    color: string;
    speedKmh: number;
    isOwned: boolean;
    personalCarId: number | null;
  } | null;
  nearbyCar: { id: number; name: string; color: string; isParked: boolean } | null;
}

export interface SeaHudState {
  ridingVesselSlug: string | null;
  ridingVesselName: string | null;
  speedKmh: number;
  sharkImmune: boolean;
  nearLaunchSpot: boolean;
}

type Collider2D =
  | { kind: 'box'; minX: number; maxX: number; minY: number; maxY: number }
  | { kind: 'circle'; cx: number; cy: number; r: number };

const PLAYER_COLLIDER_RADIUS = 7.5;
const CAR_COLLIDER_RADIUS = 13.5;
const CAR_STEAL_RADIUS = 52;

export interface MapCallbacks {
  onSelectProperty: (prop: PropertyInfo) => void;
  onSelectLivestockAnimal?: (prop: PropertyInfo, speciesId: LivestockSpeciesId) => void;
  onSelectLivestockFacility?: (
    prop: PropertyInfo,
    sector: 'vacas' | 'gallinero' | 'cerdos' | 'ovino' | 'tractor',
    facilityId: 'establo' | 'gallinero' | 'porqueriza' | 'ovino' | 'almacen',
  ) => void;
  onEnterOwnedParcel?: (prop: PropertyInfo) => void;
  onSelectLandmark: (landmark: (typeof LANDMARKS)[number]) => void;
  onSelectChest: (chest: ChestInfo) => void;
  onSelectClanChest: (chest: ClanChestInfo) => void;
  onOpenPlatformer: () => void;
  onOpenFairground?: () => void;
  onOpenHighway?: () => void;
  onHighwayProximityChange?: (near: boolean) => void;
  onOpenFishing?: (nearPier: boolean) => void;
  onFishingProximityChange?: (near: boolean) => void;
  onOpenHunting?: (nearCabin: boolean) => void;
  onHuntingProximityChange?: (near: boolean) => void;
  onOpenPineTemple?: () => void;
  onPineTempleProximityChange?: (near: boolean) => void;
  onOpenLostForest?: () => void;
  onLostForestProximityChange?: (near: boolean) => void;
  onOpenBackdooms?: () => void;
  onBackdoomsProximityChange?: (near: boolean) => void;
  onOpenAreaSur?: () => void;
  onAreaSurProximityChange?: (near: boolean) => void;
  onOpenSeaPort?: (nearCoast: boolean) => void;
  onSeaProximityChange?: (near: boolean) => void;
  onBoutiqueProximityChange?: (near: boolean) => void;
  onOpenMusicVenue?: (near: boolean) => void;
  onMusicVenueProximityChange?: (near: boolean) => void;
  onSeaStateChange?: (state: SeaHudState) => void;
  onNpcProximityChange?: (npc: { id: number; name: string } | null) => void;
  onPlayerMove: (
    x: number,
    y: number,
    zone: ZoneId,
    extras?: {
      yaw?: number;
      carId?: number | null;
      carColor?: string | null;
      carName?: string | null;
      carHeading?: number;
      vesselSlug?: string | null;
      vesselHeading?: number;
      saveNow?: boolean;
    },
  ) => void;
  onWalkSecond: () => void;
  onNpcKilled?: (method: 'car' | 'weapon') => void;
  onHealthChange?: (hp: number, maxHp: number) => void;
  onPlayerDied?: () => void;
  onLocalShot?: (payload: { x: number; y: number; angle: number; weaponType: string }) => void;
  onLocalHitPlayer?: (payload: { targetUid: string; weaponType: string }) => void;
  onVehicleStateChange?: (state: VehicleHudState) => void;
  onNavigationProgress?: (remainingMeters: number, route: ActiveNavigationRoute | null) => void;
  onNavigationArrive?: (destinationName: string, destinationId: string) => void;
  onNavigationReroute?: (route: ActiveNavigationRoute) => void;
}

// Todas las casas del pueblo son propiedades comprables (cargadas vía syncProperties)

const TREES: { x: number; y: number; r: number; kind: 'olive' | 'cork' | 'orange' | 'palm' }[] = [
  { x: 150, y: 722, r: 26, kind: 'cork' },
  { x: 248, y: 822, r: 30, kind: 'cork' },
  { x: 185, y: 1085, r: 28, kind: 'cork' },
  { x: 320, y: 960, r: 28, kind: 'cork' },
  { x: 410, y: 1040, r: 32, kind: 'cork' },
  { x: 540, y: 980, r: 26, kind: 'cork' },
  { x: 690, y: 960, r: 28, kind: 'olive' },
  { x: 760, y: 870, r: 25, kind: 'olive' },
  { x: 190, y: 1060, r: 30, kind: 'cork' },
  { x: 595, y: 842, r: 22, kind: 'olive' },
  { x: 155, y: 702, r: 24, kind: 'olive' },
  { x: 880, y: 615, r: 16, kind: 'orange' },
  { x: 960, y: 660, r: 16, kind: 'orange' },
  { x: 1040, y: 625, r: 18, kind: 'palm' },
  { x: 900, y: 580, r: 16, kind: 'palm' },
  { x: 228, y: 108, r: 22, kind: 'olive' },
  { x: 235, y: 315, r: 24, kind: 'olive' },
  { x: 645, y: 245, r: 22, kind: 'olive' },
  { x: 1152, y: 1005, r: 24, kind: 'olive' },
  { x: 1240, y: 1110, r: 30, kind: 'cork' },
  { x: 1410, y: 1085, r: 28, kind: 'olive' },
  { x: 1560, y: 1010, r: 32, kind: 'cork' },
  { x: 1675, y: 950, r: 26, kind: 'olive' },
  { x: 1244, y: 178, r: 21, kind: 'palm' },
  { x: 1945, y: 215, r: 26, kind: 'olive' },
  { x: 1915, y: 335, r: 24, kind: 'cork' },
  { x: 745, y: 240, r: 22, kind: 'olive' },
  { x: 1210, y: 145, r: 20, kind: 'palm' },
  { x: 655, y: 1165, r: 26, kind: 'olive' },
  { x: 830, y: 1295, r: 24, kind: 'cork' },
  { x: 1040, y: 1300, r: 24, kind: 'olive' },
  { x: 1225, y: 1215, r: 28, kind: 'cork' },
];

const NPC_QUOTES = [
  '¿Otra ronda en la Alameda?',
  'Cuidado con el levante hoy',
  'Qué ganas de ir al puerto y sumergirme en el submarino...',
  '¿Has probado el nuevo Mercadona arriba del campo de fútbol?',
  'En la mina del norte están sacando oro y diamantes...',
  'En la playa del sur se surfea de lujo, ¡pero ojo al tiburón!',
  'Me encanta pasear por las cabañas del Gran Pinar',
  '¿Vamos al coto de caza o a pescar en La Coracha?',
  '¡Qué coches hay en el concesionario junto al castillo!',
  'Si tienes coche propio, prueba la autovía a tope',
  'Un águila imperial sobrevolando el Castillo de Alcalá...',
  '¿Compramos la Fini a medias?',
  'Fresquita el agua de la Salada',
  'Dicen que en el abismo acecha un pulpo Kraken gigante',
  'En el Salón de Juegos siempre hay buen ambiente',
];

const _ndc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _camTarget = new THREE.Vector3();

interface RemoteAvatarEntry {
  uid: string;
  nickname: string;
  rig: AvatarRig;
  key: string;
  curX: number;
  curY: number;
  targetX: number;
  targetY: number;
  curYaw: number;
  targetYaw: number;
  hp: number;
  carId: number | null;
  carColor: string | null;
  carHeading: number;
  targetCarHeading: number;
  carMesh: THREE.Group | null;
  vesselSlug: string | null;
  vesselHeading: number;
  targetVesselHeading: number;
  vesselMesh: THREE.Group | null;
  lastDirectMoveAt: number;
  activity: string | null;
  activeEmote: AvatarEmoteId | null;
  emoteStartedAt: number;
  emoteExpiresAt: number;
}

export type CameraPreset = 'cerca' | 'medio' | 'lejos';

export class AlcalaMapEngine {
  private mountEl: HTMLElement;
  private studio: StudioRendererBundle;
  private textures: ProceduralTextures;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private skyDome: THREE.Mesh;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private callbacks: MapCallbacks;

  private rafId: number | null = null;
  private swTimerId: number | null = null;
  private destroyed = false;
  private lastTime = 0;
  private elapsed = 0;

  private camX = 930;
  private camY = 620;
  private camYaw = 0;
  private targetCamYaw = 0;
  private zoom = 0.55;
  private targetZoom = 0.55;
  private minZoom = 0.55;
  private maxZoom = 1.9;
  private cameraPreset: CameraPreset = 'lejos';
  private followPlayer = true;
  private awakeningTime = 4.5;

  private playerX = 930;
  private playerY = 620;
  private playerYaw = 0;
  private joyDx = 0;
  private joyDy = 0;
  private keys = new Set<string>();
  private inputPaused = false;
  private renderPaused = false;
  private selfActivity: string | null = null;
  private selfEmote: AvatarEmoteId | null = null;
  private selfEmoteStartedAt = 0;
  private selfEmoteExpiresAt = 0;
  private lastEmitAt = 0;
  private currentZone: ZoneId = 'alameda';

  private playerHp = 100;
  private playerMaxHp = 100;

  private profile: PlayerProfile | null = null;
  private myClanName: string | null = null;
  private myClanColor: string | null = null;
  private myUid = '';
  private properties: PropertyInfo[] = [];
  private chests: ChestInfo[] = [];
  private clanChest: ClanChestInfo | null = null;
  private remotePlayers: OnlinePlayer[] = [];
  private hasPendingIncome = false;
  private walkAccumSec = 0;

  // Scene dynamic layers
  private propertiesGroup = new THREE.Group();
  private chestsGroup = new THREE.Group();
  private remotePlayersGroup = new THREE.Group();
  private popupsGroup = new THREE.Group();
  private bulletsGroup = new THREE.Group();
  private bullets: Bullet3D[] = [];
  private muzzleFlashPool: MuzzleFlashSlot[] = [];
  private exhaustPuffPool: ExhaustPuffSlot[] = [];
  private flashLight: THREE.PointLight | null = null;
  private flashLightAge = 999;
  private flashLightIntensity = 0;
  private clickables: THREE.Object3D[] = [];
  private staticClickables: THREE.Object3D[] = [];

  private propertyHandles: PropertyVisualHandles[] = [];
  private chestHandles: { chest: ChestInfo; group: THREE.Group; bodyGroup: THREE.Group; halo: THREE.Mesh }[] = [];
  private clanChestHandle: { chest: ClanChestInfo; group: THREE.Group; bodyGroup: THREE.Group; halo: THREE.Mesh } | null = null;
  private portalHandle: { coin: THREE.Mesh; glowRing: THREE.Mesh };
  private portalAnimator: ((elapsed: number) => void) | null = null;
  private carreraEntranceAnimator: ((elapsed: number, nightFactor: number) => void) | null = null;
  private fairgroundAnimator: ((elapsed: number) => void) | null = null;
  private fountainRing: THREE.Mesh;
  private fountainAnimator: ((elapsed: number) => void) | null = null;
  private meadowGrassAnimator: ((elapsed: number) => void) | null = null;
  private mistAnimator: ((elapsed: number) => void) | null = null;
  private lastShadowSnapX = Number.NaN;
  private lastShadowSnapZ = Number.NaN;
  private frameCounter = 0;
  private currentPixelRatio = 1;
  private targetMaxPixelRatio = 1.5;
  private smoothFrameMs = 16.6;
  private lastPacedRenderAt = 0;
  private readonly isMobileDevice = isTouchMobileDevice();
  private landmarkSpinners: THREE.Object3D[] = [];
  private landmarkAnimators: ((elapsed: number) => void)[] = [];
  private sectorCullItems: Array<{ group: THREE.Object3D; wx: number; wz: number; radius: number }> = [];
  private landmarkCullHandles: Array<{
    group: THREE.Object3D;
    wx: number;
    wz: number;
    animate?: ((elapsed: number) => void) | null;
    spinner?: THREE.Object3D | null;
  }> = [];
  private alcalaStreetlampsGroup: THREE.Group | null = null;
  private portalGroupRef: THREE.Object3D | null = null;
  private carreraEntranceGroupRef: THREE.Object3D | null = null;
  private treesBundleGroupRef: THREE.Object3D | null = null;
  private lastCullX = Number.NaN;
  private lastCullZ = Number.NaN;
  private lakeAnimator: ((elapsed: number) => void) | null = null;
  private lastFishingNear = false;
  private forestAnimator: ((elapsed: number) => void) | null = null;
  private jerezAnimator: ((elapsed: number) => void) | null = null;
  private jerezApplyDayNight: ((lighting: WorldLightingState) => void) | null = null;
  private textureWarmupQueue: THREE.Texture[] = [];
  private readonly warmedTextures = new Set<THREE.Texture>();
  private readonly queuedTextures = new Set<THREE.Texture>();
  private livestockApplyDayNight: ((lighting: WorldLightingState, stormLampBoost?: number) => void) | null = null;
  private lampWorldCoords: Array<[number, number, number]> = [];
  private pooledLampLights: THREE.PointLight[] = [];
  private alcalaLampHeadMat: THREE.MeshStandardMaterial | null = null;
  private alcalaLampPoolMat: THREE.MeshBasicMaterial | null = null;
  private alcalaStaticNightWindows: Array<{ mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial; weight: number; warm: boolean }> = [];
  private alcalaPropNightWindows: Array<{ mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial; weight: number; warm: boolean }> = [];
  private readonly lightingState = createWorldLightingState();
  private lastPoolLightUpdate = -999;
  private lastLightDirX = Number.NaN;
  private lastLightDirY = Number.NaN;
  private lastLightDirZ = Number.NaN;
  private readonly _tmpColor = new THREE.Color();
  private readonly _warmWinColor = new THREE.Color(0xffca6b);
  private readonly _coolWinColor = new THREE.Color(0xa6cbff);
  private readonly _lampHeadDay = new THREE.Color(0xcfd8e3);
  private readonly _lampHeadNight = new THREE.Color(0xffd27a);
  private readonly _nearestLampBuf: Array<{ idx: number; dSq: number }> = [];
  private livestockSummariesMap = new Map<string, LivestockParcelSummary>();
  private livestockSummarySig = '';
  private livestockAnimRigs: AnimatedAnimalRig[] = [];
  private livestockFocusCoords: { x: number; y: number } | null = null;
  private trackedLivestockRig: AnimatedAnimalRig | null = null;
  private trackedSectorCycle = 0;
  private insideOwnedParcelSlug: string | null = null;
  private livestockParcelActive = false;
  private lastHuntingNear = false;
  private lastPineTempleNear = false;
  private lastLostForestNear = false;
  private lostForestPortalCooldownUntil = 0;
  private lastBackdoomsNear = false;
  private backdoomsPortalCooldownUntil = 0;
  private backdoomsAnimator: ((elapsed: number) => void) | null = null;
  private lastAreaSurNear = false;
  private areaSurCooldownUntil = 0;
  private lostForestAnimator: ((elapsed: number) => void) | null = null;
  private lastHighwayNear = false;
  private lastBoutiqueNear = false;
  private lastMusicVenueNear = false;
  private palmCrowns: THREE.Group[] = [];
  private shopItems: ShopItemInfo[] = [];
  private oceanAnimator: ((elapsed: number) => void) | null = null;
  private sharkUpdater: ((px: number, py: number, yaw: number, elapsed: number, chasing: boolean) => void) | null = null;
  private sharkX: number = Number(SHARK_HOME_POS.x);
  private sharkY: number = Number(SHARK_HOME_POS.y);
  private sharkYaw = 0;
  private sharkCooldown = 0;
  private hasServerShark = false;
  private serverSharkTarget: { x: number; y: number; yaw: number; chasing: boolean } = {
    x: Number(SHARK_HOME_POS.x),
    y: Number(SHARK_HOME_POS.y),
    yaw: 0,
    chasing: false,
  };
  private wasInOcean = false;
  private oceanWarnShown = false;
  private underseaTunnelAnimator: ((elapsed: number) => void) | null = null;
  private underseaTunnelSetInside: ((inside: boolean) => void) | null = null;
  private wasInTunnel = false;
  private westBeachPopupShown = false;

  private ridingVesselSlug: string | null = null;
  private vesselMesh: THREE.Group | null = null;
  private vesselWakeMesh: THREE.Mesh | null = null;
  private vesselHeading = Math.PI;
  private vesselSpeed = 0;
  private vesselJumpY = 0;
  private vesselJumpVel = 0;
  private lastSeaNear = false;
  private lastSeaHudSig = '';
  private lastSeaHudAt = 0;

  private selfAvatar: AvatarRig | null = null;
  private selfAppearanceKey = '';
  private remoteAvatars = new Map<number, RemoteAvatarEntry>();

  private lastPropertiesSig = '';
  private lastChestsSig = '';
  private lastClanChestSig = '';

  private popups: FloatingPopup3D[] = [];
  private speechBubbles = new Map<
    number,
    { sprite: THREE.Sprite; slot: THREE.Group; age: number; ttl: number }
  >();
  private recentSpeechIds: number[] = [];
  private npcs: NpcEntity3D[] = [];
  private cars: CarEntity3D[] = [];
  private drivenCarId: number | null = null;
  private lastVehicleSig = '';
  private lastSpeedEmitAt = 0;
  private lastNearNpcId: number | null = null;
  private talkingNpcId: number | null = null;
  private npcHitCooldowns = new Map<number, number>();
  private remoteCarCooldowns = new Map<string, number>();
  private protectedPopupCooldowns = new Map<string, number>();
  private staticColliders: Collider2D[] = [];
  private biomeColliders: Collider2D[] = [];
  private propertyColliders: Collider2D[] = [];
  private colliderGrid = new SpatialColliderGrid2D<Collider2D>(140);
  private unsubscribeGraphics?: () => void;
  private unsubscribeLightning?: () => void;
  private weatherSystem: WeatherSystem3D | null = null;
  private navTrail: WorldNavTrail3D | null = null;
  private activeNavRoute: ActiveNavigationRoute | null = null;
  private navClosestIndex = 0;
  private navRerouteCooldown = 0;
  private lastNavMetersEmitted = -1;
  private terrainWetnessUniform: { value: number } | null = null;
  private wetRoadMats: { mat: THREE.MeshStandardMaterial; baseRough: number; baseColor: THREE.Color }[] = [];
  private curCloudCover = 0;
  private curRain = 0;
  private curStorm = 0;
  private curWetness = 0;
  private curLightningFlash = 0;
  private lastAppliedWetness = -1;
  private lastAppliedLampFactor = -1;
  private lastAppliedWindowFactor = -1;
  private lastJerezLightingAt = -1;
  private lastWeatherEvalAt = -1;
  private cachedWeatherCloud = 0;
  private cachedWeatherRain = 0;
  private cachedWeatherStorm = 0;
  private cachedWeatherWet = 0;
  private _wetTmpColor = new THREE.Color();

  private pointers = new Map<number, { x: number; y: number }>();
  private dragStart: { x: number; y: number; camX: number; camY: number } | null = null;
  private isDragging = false;
  private dragMovedDist = 0;
  private pinchStartDist = 0;
  private pinchStartZoom = 1;

  private width = 800;
  private height = 600;

  constructor(mountEl: HTMLElement, callbacks: MapCallbacks) {
    this.mountEl = mountEl;
    this.callbacks = callbacks;

    this.studio = createStudioRenderer(mountEl);
    this.textures = createProceduralTextures(this.studio.maxAnisotropy);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color('#C9DEEC');
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2('#C9DEEC', 0.00235);
    this.scene.environment = this.studio.envMap;

    this.skyDome = createSkyDome(360);
    this.scene.add(this.skyDome);

    const rect = mountEl.getBoundingClientRect();
    this.width = Math.max(300, rect.width || window.innerWidth);
    this.height = Math.max(300, rect.height || window.innerHeight);

    this.camera = new THREE.PerspectiveCamera(42, this.width / this.height, 0.5, 330);

    // Dynamic Andalusian Sun/Moon + Sky/Ground Hemisphere Fill + Rim
    const hemi = new THREE.HemisphereLight(0x9ec8f5, 0x7d6548, 0.62);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe9c8, 2.6);
    sun.position.set(125, 92, 95);
    sun.target.position.set(82, 0, 58);
    this.sunLight = sun;
    this.scene.add(sun, sun.target);

    this.targetMaxPixelRatio = computeTargetPixelRatio(this.studio.isSoftwareGl);
    this.currentPixelRatio = this.targetMaxPixelRatio;
    this.unsubscribeGraphics = subscribeGraphicsSettings(() => {
      this.targetMaxPixelRatio = computeTargetPixelRatio(this.studio.isSoftwareGl);
      this.currentPixelRatio = this.targetMaxPixelRatio;
      this.handleResize();
    });

    if (!this.studio.isSoftwareGl) {
      sun.castShadow = true;
      const shadowSize = this.isMobileDevice ? 512 : 1024;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 215;
      const d = 46;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.00028;
      sun.shadow.normalBias = 0.03;
      sun.shadow.radius = 1.6;
      this.studio.renderer.shadowMap.needsUpdate = true;
    }

    const rim = new THREE.DirectionalLight(0x8fb8f0, 0.42);
    rim.position.set(-40, 45, -50);
    this.rimLight = rim;
    this.scene.add(rim);

    // Static 3D World Geometry (matrixAutoUpdate frozen once computed)
    const staticTerrainGroup = new THREE.Group();
    const terrainMesh = createTerrainMesh(this.textures);
    this.terrainWetnessUniform =
      (terrainMesh.userData as { wetnessUniform?: { value: number } }).wetnessUniform ?? null;
    staticTerrainGroup.add(terrainMesh);
    staticTerrainGroup.add(createUrbanStoneGround(this.textures));

    // Main Asphalt Car Road Network (rendered from CAR_ROAD_NETWORK, clear of all buildings & props)
    for (const road of CAR_ROAD_NETWORK) {
      staticTerrainGroup.add(
        createAsphaltCarRoad({
          pts: road.pts,
          widthPx: road.widthPx,
          yBias: road.yBias,
          maxAnisotropy: this.studio.maxAnisotropy,
          turnaroundStart: road.turnaroundStart,
          turnaroundEnd: road.turnaroundEnd,
        }),
      );
    }

    // Pedestrian historic limestone streets & country sand trails (verified clear of every building, fence, tree & collider)
    const roads: [[number, number][], number, string, boolean][] = [
      [[[874, 646], [835, 650], [726, 649], [662, 616], [608, 578], [585, 618]], 16, '#D9D0C1', true],
      [[[970, 298], [855, 298], [748, 292], [590, 276], [488, 276], [435, 272]], 18, '#D9D0C1', true],
      [[[996, 604], [1084, 594], [1166, 612], [1234, 636], [1288, 616], [1345, 582], [1398, 576]], 18, '#D9D0C1', true],
      [[[645, 804], [548, 822], [472, 864], [385, 898], [318, 922], [262, 928]], 18, '#C2A77D', false],
      [[[1215, 862], [1238, 916], [1335, 902], [1402, 948], [1416, 1028], [1468, 1072], [1545, 1062]], 18, '#B89E74', false],
      [[[1045, 292], [1165, 278], [1262, 270], [1348, 270]], 18, '#E0E7EC', true],
      [[[1022, 488], [1002, 412], [992, 342], [984, 296]], 20, '#E0E7EC', true],
      [[[1504, 845], [1514, 738], [1522, 642]], 18, '#C9B38D', false],
    ];
    for (const [pts, w, col, isUrbanStone] of roads) {
      staticTerrainGroup.add(
        createRoadRibbon(
          pts,
          w,
          col,
          isUrbanStone ? 0.112 : 0.082,
          isUrbanStone ? this.textures.townStone : undefined,
          isUrbanStone ? this.textures.townStoneBump : undefined,
        ),
      );
    }

    // Plazas & Alameda fountain
    staticTerrainGroup.add(createPlazaSlab(1420, 263, 150, 76, '#E2D9C9', '#A89A82', this.textures));
    staticTerrainGroup.add(createPlazaSlab(980, 235, 200, 110, '#E4EEF4', '#86ADC8', this.textures));
    staticTerrainGroup.add(createPlazaSlab(957, 634, 225, 118, '#E4DDD0', '#A59782', this.textures));
    staticTerrainGroup.add(createPlazaSlab(432, 285, 165, 90, '#DFD6C5', '#9E8F76', this.textures));
    staticTerrainGroup.add(createMurallasAndPasture());

    // Collect unique road/plaza PBR materials so rain makes asphalt & stone visibly wet & reflective
    const seenRoadMats = new Set<THREE.Material>();
    staticTerrainGroup.traverse((obj) => {
      if (obj === terrainMesh) return;
      if ((obj as THREE.Mesh).isMesh) {
        const m = (obj as THREE.Mesh).material;
        if (m instanceof THREE.MeshStandardMaterial && !seenRoadMats.has(m)) {
          seenRoadMats.add(m);
          this.wetRoadMats.push({ mat: m, baseRough: m.roughness, baseColor: m.color.clone() });
        }
      }
    });

    freezeStaticHierarchy(staticTerrainGroup);
    this.scene.add(staticTerrainGroup);

    // Real-time GPU rain, ground splash ripples, storm clouds & synchronized lightning bolts
    this.weatherSystem = createWeatherSystem3D(this.studio.isSoftwareGl);
    this.scene.add(this.weatherSystem.group);
    this.unsubscribeLightning = subscribeLightningStrikes((strike) => {
      if (this.destroyed || !this.weatherSystem) return;
      const camWx = to3DX(this.camX);
      const camWz = to3DZ(this.camY);
      let wx = to3DX(strike.targetX);
      let wz = to3DZ(strike.targetY);
      // If the player is far away (e.g. Jerez vs Alcalá), project bolt to a dramatic visible ridge distance
      const dx = wx - camWx;
      const dz = wz - camWz;
      const dist = Math.hypot(dx, dz);
      if (dist > 135) {
        const scale = 88 / Math.max(dist, 1);
        wx = camWx + dx * scale;
        wz = camWz + dz * scale;
      }
      const strikeAgeMs = getSyncedNowMs() - strike.triggeredAtMs;
      if (strikeAgeMs > 2500 || strikeAgeMs < -2500) return;
      const gy = getTerrainHeight(wx / WORLD_SCALE, wz / WORLD_SCALE);
      this.weatherSystem.triggerLightning(strike, wx, wz, gy);
      if (!this.renderPaused && isMapWeatherAudioAllowed()) {
        sfx.thunder(strike.thunderDelayMs, strike.intensity, strike.triggeredAtMs);
      }
    });

    const fountain = createAlamedaFountain(this.textures);
    this.fountainRing = fountain.waterRing;
    this.fountainAnimator = fountain.animate;
    this.scene.add(fountain.group);
    this.sectorCullItems.push({ group: fountain.group, wx: to3DX(955), wz: to3DZ(632), radius: 130 });

    this.navTrail = new WorldNavTrail3D();
    this.scene.add(this.navTrail.group);

    const treesBundle = createTreeCluster(TREES);
    this.palmCrowns = treesBundle.palmCrowns;
    this.treesBundleGroupRef = treesBundle.group;
    this.scene.add(treesBundle.group);
    this.sectorCullItems.push({ group: treesBundle.group, wx: to3DX(950), wz: to3DZ(700), radius: 205 });

    const meadowGrass = createHyperRealMeadowGrass(
      getTerrainHeight,
      getOceanShoreX,
      getLakeNormalizedDist,
      to3DX,
      to3DZ,
      this.studio.maxAnisotropy,
      { minX: WORLD_MIN_X, maxX: WORLD_MAX_X, minY: WORLD_MIN_Y, maxY: WORLD_MAX_Y },
      this.studio.isSoftwareGl,
    );
    this.meadowGrassAnimator = meadowGrass.animate;
    this.scene.add(meadowGrass.mesh);

    const mist = createAtmosphericMistLayer(this.studio.isSoftwareGl);
    this.mistAnimator = mist.animate;
    this.scene.add(mist.group);

    for (const lm of LANDMARKS) {
      if (
        lm.id === 'cabana-caza' ||
        lm.id === 'mina-sierra' ||
        lm.id === 'muelle-alta-mar' ||
        lm.id === 'pinar-profundo' ||
        lm.id === 'playa-oeste' ||
        lm.id === 'llanura-oeste'
      ) {
        continue;
      }
      const built = createLandmarkGroup(lm, this.textures);
      this.scene.add(built.group);
      this.staticClickables.push(built.hitProxy);
      this.landmarkCullHandles.push({
        group: built.group,
        wx: to3DX(lm.x),
        wz: to3DZ(lm.y),
        spinner: built.spinner,
        animate: built.animate,
      });
    }

    const underseaTunnel = createUnderseaHighwayTunnel(this.textures, this.studio.isSoftwareGl);
    this.underseaTunnelAnimator = underseaTunnel.animate;
    this.underseaTunnelSetInside = underseaTunnel.setPlayerInside;
    this.scene.add(underseaTunnel.group);
    this.sectorCullItems.push({
      group: underseaTunnel.group,
      wx: to3DX(-550),
      wz: to3DZ(UNDERSEA_TUNNEL.y),
      radius: 215,
    });

    const portal = createPlatformerPortalGroup(this.textures);
    this.portalHandle = { coin: portal.coin, glowRing: portal.glowRing };
    this.portalAnimator = portal.animate;
    this.portalGroupRef = portal.group;
    this.scene.add(portal.group);
    this.staticClickables.push(portal.hitProxy);
    this.sectorCullItems.push({
      group: portal.group,
      wx: to3DX(PLATFORMER_PORTAL.x),
      wz: to3DZ(PLATFORMER_PORTAL.y),
      radius: 115,
    });

    // Realistic PBR Carrera Online Entrance Arch on the upper highway roundabout (-85, 778)
    const carreraLm = LANDMARKS.find((l) => l.id === 'autovia-a375') ?? {
      id: 'autovia-a375',
      name: 'Carrera Online',
      zone: 'zona-natural',
      x: HIGHWAY_SPOT.x,
      y: HIGHWAY_SPOT.y,
      humor: 'Asfalto a más de 200 km/h en solo o multijugador hasta 4 jugadores.',
    };
    const carreraEntrance = createCarreraOnlineEntranceGroup(
      HIGHWAY_SPOT,
      carreraLm as unknown as Record<string, unknown>,
      this.studio.isSoftwareGl,
    );
    this.carreraEntranceAnimator = carreraEntrance.animate;
    this.carreraEntranceGroupRef = carreraEntrance.group;
    this.scene.add(carreraEntrance.group);
    this.staticClickables.push(carreraEntrance.hitProxy);
    this.sectorCullItems.push({
      group: carreraEntrance.group,
      wx: to3DX(HIGHWAY_SPOT.x),
      wz: to3DZ(HIGHWAY_SPOT.y),
      radius: 120,
    });

    const fairground = createFairgroundGroup(this.textures, this.studio.isSoftwareGl);
    this.fairgroundAnimator = fairground.animate;
    this.scene.add(fairground.group);
    this.staticClickables.push(fairground.hitProxy);
    this.sectorCullItems.push({
      group: fairground.group,
      wx: to3DX(FAIRGROUND_SPOT.x),
      wz: to3DZ(FAIRGROUND_SPOT.y),
      radius: 145,
    });

    const lake = createRealisticLakeGroup(this.textures, this.studio.isSoftwareGl);
    this.lakeAnimator = lake.animate;
    this.scene.add(lake.group);
    this.staticClickables.push(lake.hitProxy);
    this.sectorCullItems.push({
      group: lake.group,
      wx: to3DX(LAKE_CENTER.x),
      wz: to3DZ(LAKE_CENTER.y),
      radius: 145,
    });

    const forest = createRealisticForestGroup(this.textures, this.studio.isSoftwareGl);
    this.forestAnimator = forest.animate;
    this.scene.add(forest.group);
    this.staticClickables.push(forest.cabinHitProxy, forest.forestHitProxy);
    this.sectorCullItems.push({
      group: forest.group,
      wx: to3DX(HUNTING_FOREST_CENTER.x),
      wz: to3DZ(HUNTING_FOREST_CENTER.y),
      radius: 145,
    });

    // Expanded World Biomes: West Ocean & Beach, North Mountains & Future Mine, South Deep Pine Forest
    const westOcean = createWestBeachAndOceanBiome(this.textures, this.studio.isSoftwareGl);
    this.oceanAnimator = westOcean.animate;
    this.sharkUpdater = westOcean.updateShark;
    this.scene.add(westOcean.group);
    this.staticClickables.push(...westOcean.hitProxies);
    this.sectorCullItems.push({ group: westOcean.group, wx: to3DX(-560), wz: to3DZ(820), radius: 270 });

    const northMountains = createNorthMountainsAndMineBiome(this.textures, this.studio.isSoftwareGl);
    freezeStaticHierarchy(northMountains.group);
    this.scene.add(northMountains.group);
    this.staticClickables.push(...northMountains.hitProxies);
    this.sectorCullItems.push({ group: northMountains.group, wx: to3DX(1080), wz: to3DZ(-460), radius: 205 });

    const southPines = createSouthDeepPineForestBiome(this.textures, this.studio.isSoftwareGl);
    freezeStaticHierarchy(southPines.group);
    this.scene.add(southPines.group);
    this.staticClickables.push(...southPines.hitProxies);
    this.sectorCullItems.push({ group: southPines.group, wx: to3DX(1080), wz: to3DZ(1920), radius: 205 });

    // Mega City Expansion: JEREZ DE LA FRONTERA
    const jerezCity = createJerezCityGroup(this.textures, this.studio.isSoftwareGl);
    this.jerezAnimator = jerezCity.animate;
    this.jerezApplyDayNight = jerezCity.applyDayNight;
    for (let i = 0; i < jerezCity.lampWorldCoords.length; i++) {
      this.lampWorldCoords.push(jerezCity.lampWorldCoords[i]);
    }
    const jerezDynamicExclude = new Set<THREE.Object3D>();
    for (let i = 0; i < jerezCity.dynamicObjects.length; i++) {
      jerezCity.dynamicObjects[i].traverse((obj) => {
        jerezDynamicExclude.add(obj);
      });
    }
    freezeStaticHierarchy(jerezCity.group, jerezDynamicExclude);
    this.scene.add(jerezCity.group);
    this.staticClickables.push(...jerezCity.hitProxies);
    this.sectorCullItems.push({ group: jerezCity.group, wx: to3DX(-2290), wz: to3DZ(960), radius: 215 });

    // Alcalá village, plazas & road network streetlamps + pooled dynamic lamp PointLights
    this.buildAlcalaStreetlampNetwork();
    if (this.alcalaStreetlampsGroup) {
      this.sectorCullItems.push({ group: this.alcalaStreetlampsGroup, wx: to3DX(950), wz: to3DZ(720), radius: 210 });
    }
    this.collectNightWindowMaterials(this.scene, this.alcalaStaticNightWindows, 17);
    const poolCount = this.studio.isSoftwareGl || this.isMobileDevice ? 3 : 4;
    for (let i = 0; i < poolCount; i++) {
      const pl = new THREE.PointLight(0xffcf80, 0, 28, 1.6);
      pl.position.set(0, -100, 0);
      this.scene.add(pl);
      this.pooledLampLights.push(pl);
    }

    const jerezBanner = createLabelSprite('Jerez de la Frontera', {
      bg: 'rgba(10, 44, 92, 0.72)',
      border: 'rgba(251, 191, 36, 0.55)',
      color: '#FFFFFF',
      scale: 0.044,
    });
    jerezBanner.position.set(to3DX(-2240), 19.5, to3DZ(970));
    freezeStaticHierarchy(jerezBanner);
    this.scene.add(jerezBanner);
    this.sectorCullItems.push({ group: jerezBanner, wx: to3DX(-2240), wz: to3DZ(970), radius: 215 });

    // Explotaciones Ganaderas & Mercadona Agro Zone directly south of Jerez
    const livestockInfra = createLivestockInfrastructure(this.textures, this.studio.isSoftwareGl);
    freezeStaticHierarchy(livestockInfra.group);
    this.scene.add(livestockInfra.group);
    this.staticClickables.push(...livestockInfra.hitProxies);
    this.livestockApplyDayNight = livestockInfra.applyDayNight;
    for (let i = 0; i < livestockInfra.lampWorldCoords.length; i++) {
      this.lampWorldCoords.push(livestockInfra.lampWorldCoords[i]);
    }
    this.sectorCullItems.push({ group: livestockInfra.group, wx: to3DX(-2240), wz: to3DZ(2640), radius: 195 });

    const ganaderiaBanner = createLabelSprite('Zona Ganadera · Jerez Sur', {
      bg: 'rgba(20, 83, 45, 0.74)',
      border: 'rgba(134, 239, 172, 0.55)',
      color: '#FFFFFF',
      scale: 0.04,
    });
    ganaderiaBanner.position.set(to3DX(-2240), 17.5, to3DZ(2520));
    freezeStaticHierarchy(ganaderiaBanner);
    this.scene.add(ganaderiaBanner);
    this.sectorCullItems.push({ group: ganaderiaBanner, wx: to3DX(-2240), wz: to3DZ(2520), radius: 195 });

    // El Bosque Perdido — North of Jerez monumental entrance arch
    const lostForestEntrance = buildLostForestEntrance3D(this.textures.townStone.anisotropy || 8);
    this.lostForestAnimator = lostForestEntrance.animate;
    this.scene.add(lostForestEntrance.group);
    this.staticClickables.push(...lostForestEntrance.hitProxies);
    this.sectorCullItems.push({
      group: lostForestEntrance.group,
      wx: to3DX(LOST_FOREST_CULL_BOUNDS.x),
      wz: to3DZ(LOST_FOREST_CULL_BOUNDS.y),
      radius: LOST_FOREST_CULL_BOUNDS.radius,
    });

    // Las BackDooms — Yellow liminal doorway entrance near Casa de la Laja clearing
    const backdoomsEntrance = buildBackdoomsEntrance3D(this.textures.townStone.anisotropy || 8);
    this.backdoomsAnimator = backdoomsEntrance.animate;
    this.scene.add(backdoomsEntrance.group);
    this.staticClickables.push(...backdoomsEntrance.hitProxies);
    this.sectorCullItems.push({
      group: backdoomsEntrance.group,
      wx: to3DX(BACKDOOMS_ENTRANCE_SPOT.x),
      wz: to3DZ(BACKDOOMS_ENTRANCE_SPOT.y),
      radius: 120,
    });

    const allBiomeCircles = [
      ...lake.colliders,
      ...forest.colliders,
      ...westOcean.colliders,
      ...northMountains.colliders,
      ...southPines.colliders,
      ...jerezCity.circleColliders,
      ...lostForestEntrance.circleColliders,
      ...backdoomsEntrance.circleColliders,
    ];
    this.biomeColliders = [
      ...allBiomeCircles.map((c) => ({
        kind: 'circle' as const,
        cx: c.cx,
        cy: c.cy,
        r: c.r,
      })),
      ...jerezCity.boxColliders.map((b) => ({
        kind: 'box' as const,
        minX: b.minX,
        maxX: b.maxX,
        minY: b.minY,
        maxY: b.maxY,
      })),
      ...livestockInfra.boxColliders.map((b) => ({
        kind: 'box' as const,
        minX: b.minX,
        maxX: b.maxX,
        minY: b.minY,
        maxY: b.maxY,
      })),
    ];

    // Street signs & subtle zone banners grouped for instant Alcalá sector culling
    const alcalaLabelsGroup = new THREE.Group();
    for (const s of STREET_SIGNS) {
      const spr = createLabelSprite(s.text, {
        bg: '#FAF8F5',
        border: '#1E4E79',
        color: '#1E4E79',
        scale: 0.02,
      });
      spr.position.set(to3DX(s.x), getTerrainHeight(s.x, s.y) + 1.5, to3DZ(s.y));
      alcalaLabelsGroup.add(spr);
    }

    for (const z of ZONES) {
      const yOffset = z.id === 'los-larios' ? -112 : -98;
      const spr = createLabelSprite(z.name, {
        bg: 'rgba(36, 30, 26, 0.56)',
        border: 'rgba(255,255,255,0.28)',
        color: '#FFFFFF',
        scale: 0.032,
      });
      spr.position.set(
        to3DX(z.centerX),
        getTerrainHeight(z.centerX, z.centerY + yOffset) + 5.8,
        to3DZ(z.centerY + yOffset),
      );
      alcalaLabelsGroup.add(spr);
    }
    freezeStaticHierarchy(alcalaLabelsGroup);
    this.scene.add(alcalaLabelsGroup);
    this.sectorCullItems.push({ group: alcalaLabelsGroup, wx: to3DX(940), wz: to3DZ(680), radius: 205 });

    this.scene.add(
      this.propertiesGroup,
      this.chestsGroup,
      this.remotePlayersGroup,
      this.popupsGroup,
      this.bulletsGroup,
    );

    // NPCs (12 vecinos variados por el pueblo + 5 nuevos NPCs temáticos con acciones por bioma)
    const makeHandAxe = (): THREE.Group => {
      const g = new THREE.Group();
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.042, 0.92, 8),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }),
      );
      handle.position.y = -0.3;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.28, 0.34),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.28 }),
      );
      blade.position.set(0, -0.72, 0.14);
      g.add(handle, blade);
      g.position.set(0.04, -0.38, 0.08);
      g.rotation.x = 0.7;
      return g;
    };

    const makeHandPickaxe = (): THREE.Group => {
      const g = new THREE.Group();
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.034, 0.04, 0.95, 8),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 }),
      );
      handle.position.y = -0.32;
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.09, 0.62),
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.88, roughness: 0.26 }),
      );
      head.position.set(0, -0.74, 0.02);
      g.add(handle, head);
      g.position.set(0.04, -0.38, 0.08);
      g.rotation.x = 0.68;
      return g;
    };

    const makeMiniSurfboard = (): THREE.Group => {
      const g = new THREE.Group();
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.12, 2.75),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.2, metalness: 0.08 }),
      );
      deck.position.y = 0.06;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.13, 2.55),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.3 }),
      );
      stripe.position.y = 0.065;
      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.41, 0.55, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.06 }),
      );
      nose.rotation.x = Math.PI / 2;
      nose.scale.set(1, 1, 0.18);
      nose.position.set(0, 0.06, 1.62);
      g.add(deck, stripe, nose);
      return g;
    };

    const makeSandBucket = (): THREE.Group => {
      const g = new THREE.Group();
      const bucket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.19, 0.34, 12),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.38 }),
      );
      bucket.position.y = 0.17;
      const sandMound = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.18, 10),
        new THREE.MeshStandardMaterial({ color: 0xe6c78c, roughness: 0.92 }),
      );
      sandMound.position.y = 0.36;
      const shovel = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.42, 0.03),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 }),
      );
      shovel.position.set(0.12, 0.42, 0);
      shovel.rotation.z = -0.38;
      g.add(bucket, sandMound, shovel);
      return g;
    };

    const TOWN_SHIRTS = [
      '#2B6CB0', '#C2522C', '#3F5A36', '#B88414', '#6B46C1', '#9B1C1C',
      '#0D9488', '#BE185D', '#1D4ED8', '#047857', '#D97706', '#475569',
    ];
    const TOWN_HATS = ['none', 'none', 'gorra', 'none', 'sombrero', 'none'];

    const townNpcs: NpcEntity3D[] = Array.from({ length: 12 }, (_, idx) => {
      const base = ZONES[idx % ZONES.length];
      const shirt = TOWN_SHIRTS[idx % TOWN_SHIRTS.length];
      const hat = TOWN_HATS[idx % TOWN_HATS.length];
      const quote = NPC_QUOTES[idx % NPC_QUOTES.length];
      const rig = createAvatarRig({
        shirtColor: shirt,
        hatStyle: hat,
        seed: (idx + 1) * 733,
        scale: 0.88,
        castShadow: !this.studio.isSoftwareGl,
      });
      const bubble = createLabelSprite(quote, {
        bg: 'rgba(255,255,255,0.92)',
        border: 'rgba(36,30,26,0.2)',
        color: '#241E1A',
        scale: 0.02,
      });
      bubble.position.y = 3.2;
      bubble.visible = false;
      rig.group.add(bubble);
      const nx = base.centerX + (Math.random() - 0.5) * 140;
      const ny = base.centerY + (Math.random() - 0.5) * 110;
      rig.group.position.set(to3DX(nx), getTerrainHeight(nx, ny), to3DZ(ny));
      this.scene.add(rig.group);
      const baseSpeed = 22 + Math.random() * 14;
      return {
        id: idx,
        x: nx,
        y: ny,
        tx: base.centerX + (Math.random() - 0.5) * 200,
        ty: base.centerY + (Math.random() - 0.5) * 160,
        speed: baseSpeed,
        baseSpeed,
        rig,
        quote,
        quoteTimer: idx * 2.5,
        bubble,
        hp: 3,
        maxHp: 3,
        isAlive: true,
        respawnTimer: 0,
        targetX: nx,
        targetY: ny,
        shootTimer: 1.5 + Math.random() * 2,
        isAggro: false,
        role: 'stroll',
        homeX: nx,
        homeY: ny,
        actionProp: null,
        quotesPool: NPC_QUOTES,
        quoteIdx: idx % NPC_QUOTES.length,
      };
    });

    const themedConfigs: Array<{
      id: number;
      role: NpcEntity3D['role'];
      x: number;
      y: number;
      shirt: string;
      hat: string;
      seed: number;
      quotes: string[];
    }> = [
      {
        id: 12,
        role: 'chop',
        x: 685,
        y: 1810,
        shirt: '#991b1b',
        hat: 'gorra',
        seed: 9123,
        quotes: [
          '¡A talar pinos para las cabañas del bosque!',
          'En este pinar se respira de lujo, y el coto está cerca',
          'Qué ganas de bajar luego al puerto y coger el submarino...',
        ],
      },
      {
        id: 13,
        role: 'mine',
        x: 520,
        y: -395,
        shirt: '#d97706',
        hat: 'gorra',
        seed: 9247,
        quotes: [
          '¡Pica duro! Arriba en la mina salen oro y diamantes',
          'Luego vendo los minerales y me compro una cabaña en la sierra',
          '¿Has probado ya el Mercadona nuevo de El Prado?',
        ],
      },
      {
        id: 14,
        role: 'surf',
        x: -245,
        y: 1280,
        shirt: '#0284c7',
        hat: 'none',
        seed: 9389,
        quotes: [
          '¡Vaya olas hoy en la Playa del Sur!',
          'Qué ganas de ir al puerto y sumergirme en el submarino...',
          'Cuidado con el tiburón si vas en tabla sin moto de agua',
        ],
      },
      {
        id: 15,
        role: 'sand',
        x: -185,
        y: 690,
        shirt: '#ec4899',
        hat: 'sombrero',
        seed: 9511,
        quotes: [
          '¡Menudo castillo de arena estoy haciendo!',
          'Después nos pasamos por el Muelle a probar el submarino abisal',
          'En el pueblo hay de todo: playa, mina, caza y Mercadona',
        ],
      },
      {
        id: 16,
        role: 'stroll',
        x: 935,
        y: 1030,
        shirt: '#00754a',
        hat: 'gorra',
        seed: 9677,
        quotes: [
          '¡Arriba del campo de fútbol han abierto el Mercadona!',
          'Necesitan cajero rápido y que vigile a los ladrones',
          'Cuando termine el turno me voy a la playa o a la mina del norte',
        ],
      },
    ];

    const themedNpcs: NpcEntity3D[] = themedConfigs.map((cfg) => {
      const rig = createAvatarRig({
        shirtColor: cfg.shirt,
        hatStyle: cfg.hat,
        seed: cfg.seed,
        scale: 0.9,
        castShadow: !this.studio.isSoftwareGl,
      });
      let actionProp: THREE.Object3D | null = null;
      if (cfg.role === 'chop') {
        actionProp = makeHandAxe();
        rig.rightArm.add(actionProp);
      } else if (cfg.role === 'mine') {
        actionProp = makeHandPickaxe();
        rig.rightArm.add(actionProp);
      } else if (cfg.role === 'surf') {
        actionProp = makeMiniSurfboard();
        actionProp.position.set(0, 0.08, 0);
        rig.group.add(actionProp);
      } else if (cfg.role === 'sand') {
        actionProp = makeSandBucket();
        actionProp.position.set(0.32, 0.0, 0.88);
        rig.group.add(actionProp);
      }

      const quote = cfg.quotes[0];
      const bubble = createLabelSprite(quote, {
        bg: 'rgba(255,255,255,0.94)',
        border: cfg.role === 'chop' ? '#15803d' : cfg.role === 'mine' ? '#d97706' : cfg.role === 'surf' || cfg.role === 'sand' ? '#0284c7' : '#00754a',
        color: '#241E1A',
        scale: 0.02,
      });
      bubble.position.y = 3.28;
      bubble.visible = false;
      rig.group.add(bubble);
      rig.group.position.set(to3DX(cfg.x), getTerrainHeight(cfg.x, cfg.y), to3DZ(cfg.y));
      this.scene.add(rig.group);
      return {
        id: cfg.id,
        x: cfg.x,
        y: cfg.y,
        tx: cfg.x,
        ty: cfg.y,
        speed: cfg.role === 'stroll' ? 22 : 14,
        baseSpeed: cfg.role === 'stroll' ? 22 : 14,
        rig,
        quote,
        quoteTimer: (cfg.id - 12) * 2.2,
        bubble,
        hp: 3,
        maxHp: 3,
        isAlive: true,
        respawnTimer: 0,
        targetX: cfg.x,
        targetY: cfg.y,
        shootTimer: 1.5 + Math.random() * 2,
        isAggro: false,
        role: cfg.role,
        homeX: cfg.x,
        homeY: cfg.y,
        actionProp,
        quotesPool: cfg.quotes,
        quoteIdx: 0,
      };
    });

    const jerezNpcs: NpcEntity3D[] = JEREZ_PEDESTRIANS.map((cfg) => {
      const rig = createAvatarRig({
        shirtColor: cfg.shirt,
        hatStyle: cfg.hat,
        seed: cfg.seed,
        scale: 0.9,
        castShadow: !this.studio.isSoftwareGl,
      });
      const quote = cfg.quotes[0];
      const bubble = createLabelSprite(quote, {
        bg: 'rgba(255,255,255,0.92)',
        border: 'rgba(36,30,26,0.2)',
        color: '#241E1A',
        scale: 0.02,
      });
      bubble.position.y = 3.25;
      bubble.visible = false;
      rig.group.add(bubble);
      rig.group.position.set(to3DX(cfg.x), getTerrainHeight(cfg.x, cfg.y), to3DZ(cfg.y));
      this.scene.add(rig.group);
      return {
        id: cfg.id,
        x: cfg.x,
        y: cfg.y,
        tx: cfg.x,
        ty: cfg.y,
        speed: 18,
        baseSpeed: 18,
        rig,
        quote,
        quoteTimer: (cfg.id - 200) * 2.1,
        bubble,
        hp: 3,
        maxHp: 3,
        isAlive: true,
        respawnTimer: 0,
        targetX: cfg.x,
        targetY: cfg.y,
        shootTimer: 2,
        isAggro: false,
        role: 'stroll',
        homeX: cfg.x,
        homeY: cfg.y,
        actionProp: null,
        quotesPool: cfg.quotes,
        quoteIdx: 0,
      };
    });

    this.npcs = [...townNpcs, ...themedNpcs, ...jerezNpcs];

    // Town cars (cruising verified two-lane asphalt road routes with right-hand lane discipline)
    const mainPts = CAR_ROAD_NETWORK[0].pts;
    const pradoPts = CAR_ROAD_NETWORK[2].pts;
    const eastBlvdPts = CAR_ROAD_NETWORK[3].pts;

    const grandHighwayLoop = buildCarLaneLoop(
      [...mainPts, ...eastBlvdPts.slice(1)],
      8.2,
      true,
    );
    const pradoWestLoop = buildCarLaneLoop(
      [...mainPts.slice(0, 6), ...pradoPts],
      7.4,
      true,
    );
    const eastLosLariosLoop = buildCarLaneLoop(
      [...mainPts.slice(7), ...eastBlvdPts.slice(1)],
      7.2,
      true,
    );

    const carDefs: Array<{
      id: number;
      name: string;
      color: string;
      route: [number, number][];
      startRatio: number;
      cruiseSpeed: number;
      topSpeed: number;
    }> = [
      {
        id: 1,
        name: 'Taxi de la Alameda',
        color: '#D97706',
        route: grandHighwayLoop,
        startRatio: 0.12,
        cruiseSpeed: 64,
        topSpeed: 430,
      },
      {
        id: 2,
        name: 'Seat Ibiza Azul',
        color: '#2563EB',
        route: grandHighwayLoop,
        startRatio: 0.45,
        cruiseSpeed: 58,
        topSpeed: 450,
      },
      {
        id: 3,
        name: 'Golf GTI Rojo',
        color: '#DC2626',
        route: grandHighwayLoop,
        startRatio: 0.78,
        cruiseSpeed: 68,
        topSpeed: 475,
      },
      {
        id: 4,
        name: 'Opel Corsa Comercial',
        color: '#10B981',
        route: pradoWestLoop,
        startRatio: 0.18,
        cruiseSpeed: 52,
        topSpeed: 425,
      },
      {
        id: 5,
        name: 'Cupra de El Prado',
        color: '#F59E0B',
        route: pradoWestLoop,
        startRatio: 0.64,
        cruiseSpeed: 56,
        topSpeed: 465,
      },
      {
        id: 6,
        name: 'Turismo de Los Larios',
        color: '#7C3AED',
        route: eastLosLariosLoop,
        startRatio: 0.32,
        cruiseSpeed: 56,
        topSpeed: 415,
      },
      // Live traffic cruising Jerez de la Frontera avenues & tunnel connector
      {
        id: 101,
        name: 'Taxi de Jerez',
        color: '#F59E0B',
        route: buildCarLaneLoop(JEREZ_CAR_LOOPS[0].pts, JEREZ_CAR_LOOPS[0].laneOffset, true),
        startRatio: 0.08,
        cruiseSpeed: 74,
        topSpeed: 430,
      },
      {
        id: 102,
        name: 'Sedán Avenida Domecq',
        color: '#1D4ED8',
        route: buildCarLaneLoop(JEREZ_CAR_LOOPS[0].pts, JEREZ_CAR_LOOPS[0].laneOffset, true),
        startRatio: 0.42,
        cruiseSpeed: 78,
        topSpeed: 460,
      },
      {
        id: 103,
        name: 'Coupé del Arenal',
        color: '#DC2626',
        route: buildCarLaneLoop(JEREZ_CAR_LOOPS[1].pts, JEREZ_CAR_LOOPS[1].laneOffset, true),
        startRatio: 0.15,
        cruiseSpeed: 56,
        topSpeed: 440,
      },
      {
        id: 104,
        name: 'Berlina A-375 Jerez',
        color: '#0F766E',
        route: buildCarLaneLoop(JEREZ_CAR_LOOPS[2].pts, JEREZ_CAR_LOOPS[2].laneOffset, true),
        startRatio: 0.25,
        cruiseSpeed: 82,
        topSpeed: 455,
      },
      {
        id: 105,
        name: 'SUV Área Sur',
        color: '#334155',
        route: buildCarLaneLoop(JEREZ_CAR_LOOPS[3].pts, JEREZ_CAR_LOOPS[3].laneOffset, true),
        startRatio: 0.55,
        cruiseSpeed: 70,
        topSpeed: 425,
      },
    ];
    this.cars = carDefs.map((cd) => {
      const len = cd.route.length;
      const startIdx = Math.floor(cd.startRatio * len) % len;
      const nextIdx = (startIdx + 1) % len;
      const [sx, sy] = cd.route[startIdx];
      const [nx, ny] = cd.route[nextIdx];
      const headingRad = Math.atan2(ny - sy, nx - sx);
      return {
        id: cd.id,
        name: cd.name,
        color: cd.color,
        x: sx,
        y: sy,
        headingRad,
        route: cd.route,
        routeIdx: nextIdx,
        cruiseSpeed: cd.cruiseSpeed,
        topSpeed: cd.topSpeed,
        currentSpeed: cd.cruiseSpeed,
        steerTurnRate: 9.5,
        mode: 'cruise',
        exhaustTimer: 0,
        blockedSec: 0,
        laneDodge: 0,
        mesh: createCar3D(cd.color),
      };
    });
    for (const car of this.cars) {
      car.mesh.rotation.y = -car.headingRad;
      car.mesh.position.set(to3DX(car.x), getCarGroundY(car.x, car.y), to3DZ(car.y));
      this.scene.add(car.mesh);
    }

    this.initStaticColliders();

    // Permanent pre-allocated flash PointLight (intensity 0 when idle) so firing
    // or driving never changes NUM_POINT_LIGHTS or triggers full-scene shader recompiles.
    if (!this.studio.isSoftwareGl) {
      this.flashLight = new THREE.PointLight(0xffaa33, 0, 22, 1.8);
      this.flashLight.position.set(0, -50, 0);
      this.scene.add(this.flashLight);
    }

    // Pre-allocate pooled muzzle flash & exhaust puff meshes (zero runtime allocations/GC)
    this.initVfxPools();

    _raycaster.layers.set(1);
    if (!this.studio.isSoftwareGl) {
      // Pre-warm bullet/tracer/additive-flash shaders alongside the permanent flash light
      const warmupGroup = new THREE.Group();
      warmupGroup.add(
        createRealisticBulletMesh('pistola', false),
        createRealisticBulletMesh('pistola', true),
        createRealisticBulletMesh('bazoca', false),
      );
      this.scene.add(warmupGroup);
      for (const slot of this.muzzleFlashPool) slot.group.visible = true;
      for (const puff of this.exhaustPuffPool) puff.mesh.visible = true;

      this.studio.renderer.compile(this.scene, this.camera);

      // Pre-warm shaders & currently visible district into a tiny 16x16 offscreen target
      // (off-screen districts stream their textures smoothly via textureWarmupQueue during gameplay).
      this.camera.updateMatrixWorld();
      const warmupRt = new THREE.WebGLRenderTarget(16, 16, {
        depthBuffer: true,
        stencilBuffer: false,
        generateMipmaps: false,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
      });
      const prevRt = this.studio.renderer.getRenderTarget();
      this.studio.renderer.shadowMap.needsUpdate = true;
      this.studio.renderer.setRenderTarget(warmupRt);
      this.studio.renderer.clear(true, true, false);
      this.studio.renderer.render(this.scene, this.camera);
      this.studio.renderer.setRenderTarget(prevRt);
      warmupRt.dispose();

      // Re-compute real shadow map centered on player spawn on frame 1
      this.studio.renderer.shadowMap.needsUpdate = true;

      // Mark already-visible textures warmed and enqueue remaining districts progressively
      const prewarmedTextures = extractUniqueTexturesFromTree<THREE.Texture>([this.scene]);
      for (let i = 0; i < prewarmedTextures.length; i++) {
        const tex = prewarmedTextures[i];
        this.queuedTextures.add(tex);
        if (tex.version > 0) {
          this.warmedTextures.add(tex);
        } else {
          this.textureWarmupQueue.push(tex);
        }
      }

      for (const slot of this.muzzleFlashPool) slot.group.visible = false;
      for (const puff of this.exhaustPuffPool) puff.mesh.visible = false;
      this.scene.remove(warmupGroup);
      disposeObject3D(warmupGroup);
    }

    this.bindEvents();
    this.handleResize();
    this.callbacks.onHealthChange?.(this.playerHp, this.playerMaxHp);
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  public updateState(
    profile: PlayerProfile,
    properties: PropertyInfo[],
    chests: ChestInfo[],
    clanChest: ClanChestInfo | null,
    remotePlayers: OnlinePlayer[],
    hasPendingIncome: boolean,
    myUid?: string,
    shopItems?: ShopItemInfo[],
    myClanName?: string | null,
    myClanColor?: string | null,
  ) {
    const isInitialSync = !this.profile;
    this.profile = profile;
    if (myClanName !== undefined) {
      this.myClanName = myClanName;
    }
    if (myClanColor !== undefined) {
      this.myClanColor = myClanColor;
    }
    if (shopItems) {
      this.shopItems = shopItems;
    }
    if (myUid) {
      this.myUid = myUid;
    } else if (!this.myUid) {
      const selfOnline = remotePlayers.find((p) => p.userId === profile.userId);
      if (selfOnline) this.myUid = selfOnline.uid;
    }
    this.properties = properties;
    this.chests = chests;
    this.clanChest = clanChest;
    this.remotePlayers = remotePlayers;
    this.hasPendingIncome = hasPendingIncome;

    const prevPropsSig = this.lastPropertiesSig;
    const prevChestsSig = this.lastChestsSig;
    this.syncSelfAvatar(profile);
    this.syncProperties();
    this.syncChests();
    this.syncRemotePlayers();
    if (!this.studio.isSoftwareGl) {
      if (prevPropsSig !== this.lastPropertiesSig) {
        this.enqueueObjectTextures(this.propertiesGroup);
      }
      if (prevChestsSig !== this.lastChestsSig) {
        this.enqueueObjectTextures(this.chestsGroup);
      }
      if (isInitialSync) {
        this.enqueueObjectTextures(this.remotePlayersGroup);
      }
    }

    if (isInitialSync) {
      const resolved = this.resolveCollisions(profile.posX, profile.posY, PLAYER_COLLIDER_RADIUS);
      this.playerX = resolved.x;
      this.playerY = resolved.y;
      this.camX = resolved.x;
      this.camY = resolved.y;
    }
  }

  private renderAvatarLabel(
    labelSlot: THREE.Group,
    nameText: string,
    bg: string,
    scale: number,
    activity: string | null,
    clanSubText?: string | null,
    clanSubColor?: string | null,
  ) {
    let preservedBubble: THREE.Sprite | null = null;
    for (let i = labelSlot.children.length - 1; i >= 0; i--) {
      const ch = labelSlot.children[i];
      if (ch.userData?.isSpeechBubble) {
        preservedBubble = ch as THREE.Sprite;
        continue;
      }
      labelSlot.remove(ch);
      disposeObject3D(ch);
    }
    const cleanClan = clanSubText?.trim() || null;
    const label = createLabelSprite(nameText, {
      bg,
      color: '#FFFFFF',
      subText: cleanClan || undefined,
      subColor: clanSubColor || '#FDE68A',
      scale,
    });
    labelSlot.add(label);

    const cleanActivity = activity?.trim() ?? '';
    if (cleanActivity) {
      const statusSprite = createLabelSprite(cleanActivity, {
        bg: 'rgba(24, 24, 27, 0.92)',
        border: '#FDE68A',
        color: '#FEF3C7',
        scale: scale * 0.74,
      });
      statusSprite.position.set(0, cleanClan ? 1.24 : 0.98, 0);
      statusSprite.renderOrder = 21;
      labelSlot.add(statusSprite);
    }

    if (preservedBubble) {
      preservedBubble.position.set(
        0,
        cleanActivity ? (cleanClan ? 1.82 : 1.56) : cleanClan ? 1.02 : 0.78,
        0,
      );
    }
  }

  private syncSelfAvatar(profile: PlayerProfile) {
    const act = this.selfActivity ?? '';
    const equippedPants = this.shopItems.find((s) => s.effectType === 'pants' && s.equipped)?.effectValue ?? '';
    const equippedOutfit = this.shopItems.find((s) => s.effectType === 'outfit' && s.equipped)?.effectValue ?? 'default';
    const equippedAccessory = profile.accessory || 'ninguno';
    const selfClanName =
      this.myClanName ??
      getClanDisplayName(this.remotePlayers.find((p) => p.userId === profile.userId)?.clanSlug);
    const key = `${profile.nickname}|${profile.shirtColor}|${profile.hatStyle}|${equippedAccessory}|${equippedPants}|${equippedOutfit}|${profile.favoriteColor ?? ''}|${selfClanName ?? ''}|${this.myClanColor ?? ''}|${act}`;
    if (!this.selfAvatar) {
      this.selfAvatar = createAvatarRig({
        shirtColor: profile.shirtColor,
        hatStyle: profile.hatStyle,
        accessory: equippedAccessory,
        pantsColor: equippedPants || undefined,
        outfitStyle: equippedOutfit,
        isSelf: true,
        scale: 1.05,
        castShadow: !this.studio.isSoftwareGl,
      });
      this.scene.add(this.selfAvatar.group);
    }
    if (this.selfAppearanceKey !== key) {
      this.selfAppearanceKey = key;
      this.selfAvatar.setAppearance(profile.shirtColor, profile.hatStyle, {
        accessory: equippedAccessory,
        pantsColor: equippedPants || undefined,
        outfitStyle: equippedOutfit,
      });
      this.renderAvatarLabel(
        this.selfAvatar.labelSlot,
        `${profile.nickname} (Tú)`,
        profile.favoriteColor ?? '#241E1A',
        0.024,
        this.selfActivity,
        selfClanName,
        '#FDE68A',
      );
    }
  }

  public setSelfActivity(activity: string | null) {
    const next = activity?.trim() || null;
    if (this.selfActivity === next) return;
    this.selfActivity = next;
    if (this.profile) {
      this.syncSelfAvatar(this.profile);
    }
  }

  public showPlayerSpeech(userId: number, text: string, messageId?: number, ttlSec = 22.0) {
    const clean = text.trim();
    if (!clean) return;
    if (typeof messageId === 'number') {
      if (this.recentSpeechIds.includes(messageId)) return;
      this.recentSpeechIds.push(messageId);
      if (this.recentSpeechIds.length > 30) {
        this.recentSpeechIds.shift();
      }
    }

    const isSelf = this.profile?.userId === userId;
    const remoteEntry = isSelf ? null : this.remoteAvatars.get(userId) ?? null;
    const slot = isSelf ? this.selfAvatar?.labelSlot : remoteEntry?.rig.labelSlot;
    if (!slot) return;

    const prev = this.speechBubbles.get(userId);
    if (prev) {
      prev.slot.remove(prev.sprite);
      disposeObject3D(prev.sprite);
      this.speechBubbles.delete(userId);
    }

    const hasActivity = Boolean(isSelf ? this.selfActivity : remoteEntry?.activity);
    const bubble = createSpeechBubbleSprite(clean);
    bubble.position.set(0, hasActivity ? 1.56 : 0.78, 0);
    slot.add(bubble);
    const charBonus = Math.min(12, Math.floor(clean.length * 0.15));
    const effectiveTtl = Math.max(18, ttlSec + charBonus);
    this.speechBubbles.set(userId, {
      sprite: bubble,
      slot,
      age: 0,
      ttl: effectiveTtl,
    });
  }

  public setLivestockSummaries(summaries: LivestockParcelSummary[]) {
    const nextSig = summaries
      .map(
        (s) =>
          `${s.slug}:${s.level}:${s.ownerUserId ?? 'n'}:${s.ownerName ?? ''}:${s.totalAnimals}:${Math.round(s.waterPct / 10)}:${Math.round(s.cleanlinessPct / 5)}:${s.cleanlinessPct >= 92 ? 0 : 1}:${Object.values(s.facilities).join('.')}:${s.pendingTotalUnits ?? 0}:${Object.values(s.pendingUnitsByFacility ?? {}).join(',')}`,
      )
      .join('|');
    if (nextSig === this.livestockSummarySig) return;
    this.livestockSummarySig = nextSig;
    this.livestockSummariesMap.clear();
    for (const s of summaries) {
      this.livestockSummariesMap.set(s.slug, s);
    }
    this.syncProperties();
  }

  private syncProperties() {
    const myId = this.profile?.userId ?? -1;
    const pLevel = this.profile?.level ?? 1;
    const sig =
      `${myId}|${pLevel}|${this.livestockSummarySig}|` +
      this.properties
        .map(
          (p) =>
            `${p.id}:${p.ownerUserId ?? 'n'}:${p.level}:${p.ownerClanColor ?? ''}:${p.effectivePrice}`,
        )
        .join(',');

    if (sig !== this.lastPropertiesSig) {
      this.lastPropertiesSig = sig;
      while (this.propertiesGroup.children.length > 0) {
        const ch = this.propertiesGroup.children[0];
        this.propertiesGroup.remove(ch);
        disposeObject3D(ch);
      }
      this.propertyHandles = [];
      this.livestockAnimRigs = [];

      for (const p of this.properties) {
        if (p.slug.startsWith('ganaderia-parcela-')) {
          const built = createLivestockPropertyGroup(
            p,
            myId,
            this.livestockSummariesMap.get(p.slug),
            this.textures,
            this.studio.isSoftwareGl,
          );
          this.propertiesGroup.add(built.handles.group);
          this.propertyHandles.push(built.handles);
          this.livestockAnimRigs.push(...built.animRigs);
          continue;
        }
        const handles = p.slug.startsWith('jerez-')
          ? createPropertyOverlayGroup(
              p,
              myId,
              pLevel,
              JEREZ_BUILDING_ROOF_HEIGHTS[p.slug] ?? 10,
            )
          : createPropertyGroup(p, myId, pLevel, this.textures, this.studio.isSoftwareGl);
        this.propertiesGroup.add(handles.group);
        this.propertyHandles.push(handles);
      }
      this.rebuildPropertyColliders();
      this.rebuildClickables();
      this.alcalaPropNightWindows = [];
      this.collectNightWindowMaterials(this.propertiesGroup, this.alcalaPropNightWindows, 71);
      // Clear stale rig pointer if property group rebuilt
      if (this.trackedLivestockRig && !this.livestockAnimRigs.includes(this.trackedLivestockRig)) {
        this.trackedLivestockRig = null;
      }
    }
  }

  private initStaticColliders() {
    const list: Collider2D[] = [];

    // Town landmarks & monuments
    for (const lm of LANDMARKS) {
      if (lm.id === 'fuente-salada') {
        list.push({ kind: 'circle', cx: lm.x, cy: lm.y, r: 22 });
      } else if (lm.id === 'salon-juegos') {
        list.push({
          kind: 'box',
          minX: lm.x - 41,
          maxX: lm.x + 41,
          minY: lm.y - 26,
          maxY: lm.y + 26,
        });
      } else if (lm.id === 'concesionario') {
        list.push({
          kind: 'box',
          minX: lm.x - 66,
          maxX: lm.x + 66,
          minY: lm.y - 44,
          maxY: lm.y + 44,
        });
      } else if (lm.id === 'supermercado-mercadona') {
        list.push({
          kind: 'box',
          minX: lm.x - 72,
          maxX: lm.x + 72,
          minY: lm.y - 54,
          maxY: lm.y + 20,
        });
      } else if (lm.id === 'boutique-cristal') {
        list.push({
          kind: 'box',
          minX: lm.x - 62,
          maxX: lm.x + 62,
          minY: lm.y - 54,
          maxY: lm.y + 24,
        });
      } else if (lm.id === 'autovia-a375') {
        // Keep the central 3-lane highway start wide open and seamlessly join into the tunnel walls
        list.push({
          kind: 'box',
          minX: UNDERSEA_TUNNEL.eastRampStartX,
          maxX: lm.x + 42,
          minY: lm.y - 49,
          maxY: lm.y - 40,
        });
        list.push({
          kind: 'box',
          minX: UNDERSEA_TUNNEL.eastRampStartX,
          maxX: lm.x + 42,
          minY: lm.y + 40,
          maxY: lm.y + 49,
        });
      } else if (
        lm.id === 'muelle-alta-mar' ||
        lm.id === 'playa-sur' ||
        lm.id === 'pinar-profundo' ||
        lm.id === 'playa-oeste' ||
        lm.id === 'llanura-oeste'
      ) {
        // Sea pier deck, beaches, green expansion plain & forest trails remain fully walkable
        continue;
      } else if (lm.id === 'mina-sierra') {
        // Block only the rocky mine cliffside behind the gravel forecourt
        list.push({
          kind: 'box',
          minX: lm.x - 52,
          maxX: lm.x + 52,
          minY: lm.y - 44,
          maxY: lm.y + 12,
        });
      } else {
        list.push({
          kind: 'box',
          minX: lm.x - 24,
          maxX: lm.x + 24,
          minY: lm.y - 20,
          maxY: lm.y + 20,
        });
      }
    }

    // Alameda fountain basin
    list.push({ kind: 'circle', cx: 955, cy: 632, r: 22 });

    // Platformer Warp Pipe + flanking '?' blocks
    list.push({ kind: 'circle', cx: PLATFORMER_PORTAL.x, cy: PLATFORMER_PORTAL.y, r: 23 });
    const qOffsetPx = 3.4 / WORLD_SCALE;
    for (const dir of [-1, 1]) {
      const qx = PLATFORMER_PORTAL.x + dir * qOffsetPx;
      list.push({
        kind: 'box',
        minX: qx - 8,
        maxX: qx + 8,
        minY: PLATFORMER_PORTAL.y - 8,
        maxY: PLATFORMER_PORTAL.y + 8,
      });
    }

    // Town trees (solid trunks matching rendered trunk base)
    for (const t of TREES) {
      list.push({ kind: 'circle', cx: t.x, cy: t.y, r: Math.max(4.5, Math.round(t.r * 0.24)) });
    }

    // All natural stones, crags, shoreline boulders & biome pine trunks
    if (this.biomeColliders.length > 0) {
      list.push(...this.biomeColliders);
    }

    this.staticColliders = list;
    this.rebuildCombinedColliderGrid();
  }

  private rebuildCombinedColliderGrid() {
    this.colliderGrid.rebuild([...this.staticColliders, ...this.propertyColliders]);
  }

  private rebuildPropertyColliders() {
    const list: Collider2D[] = [];
    for (const p of this.properties) {
      if (p.slug.startsWith('jerez-')) {
        // Colliders for Jerez de la Frontera buildings are already provided by jerezCity.boxColliders
        continue;
      }
      if (p.slug.startsWith('ganaderia-parcela-')) {
        const myId = this.profile?.userId ?? -1;
        for (const b of buildLivestockParcelColliders(p, myId, this.livestockSummariesMap.get(p.slug))) {
          list.push({
            kind: 'box',
            minX: b.minX,
            maxX: b.maxX,
            minY: b.minY,
            maxY: b.maxY,
          });
        }
        continue;
      }
      if (p.slug === 'campo-futbol-el-prado') {
        // Football pitch remains open and walkable
        continue;
      }
      if (p.slug === 'campo-de-domingo') {
        // Rural pasture stays open; stables and farmhouse buildings inside are solid
        const stX = p.mapX - p.width * 0.25;
        const stY = p.mapY - p.height * 0.24;
        list.push({
          kind: 'box',
          minX: stX - 26,
          maxX: stX + 26,
          minY: stY - 14,
          maxY: stY + 14,
        });
        const fhX = p.mapX + p.width * 0.25;
        const fhY = p.mapY - p.height * 0.22;
        list.push({
          kind: 'box',
          minX: fhX - 27.5,
          maxX: fhX + 27.5,
          minY: fhY - 16,
          maxY: fhY + 16,
        });
        continue;
      }
      if (p.slug === 'piscina-blancaazul') {
        // Keep pool deck walkable while blocking the water basin
        const hw = Math.max(12, p.width * 0.5 - 10);
        const hh = Math.max(10, p.height * 0.5 - 10);
        list.push({
          kind: 'box',
          minX: p.mapX - hw,
          maxX: p.mapX + hw,
          minY: p.mapY - hh,
          maxY: p.mapY + hh,
        });
        continue;
      }
      const scaleW = p.slug === 'castillo-de-alcala' ? 0.94 : 0.92;
      const scaleH = p.slug === 'castillo-de-alcala' ? 0.88 : 0.86;
      const hw = (p.width * scaleW) * 0.5;
      const hh = (p.height * scaleH) * 0.5;
      list.push({
        kind: 'box',
        minX: p.mapX - hw,
        maxX: p.mapX + hw,
        minY: p.mapY - hh,
        maxY: p.mapY + hh,
      });
    }
    this.propertyColliders = list;
    this.rebuildCombinedColliderGrid();
  }

  private resolveCollisions(
    x: number,
    y: number,
    radius: number,
  ): { x: number; y: number; collided: boolean } {
    let rx = Math.max(WORLD_MIN_X + 60, Math.min(WORLD_MAX_X - 60, x));
    let ry = Math.max(WORLD_MIN_Y + 60, Math.min(WORLD_MAX_Y - 60, y));
    let collided = false;

    const pushCollider = (c: Collider2D) => {
      if (c.kind === 'circle') {
        const dx = rx - c.cx;
        const dy = ry - c.cy;
        const minDist = c.r + radius;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist) {
          collided = true;
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = minDist - dist;
            rx += (dx / dist) * push;
            ry += (dy / dist) * push;
          } else {
            rx += minDist;
          }
        }
      } else {
        const closestX = Math.max(c.minX, Math.min(rx, c.maxX));
        const closestY = Math.max(c.minY, Math.min(ry, c.maxY));
        const dx = rx - closestX;
        const dy = ry - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < radius * radius) {
          collided = true;
          if (distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            rx += (dx / dist) * push;
            ry += (dy / dist) * push;
          } else {
            // Inside AABB: push out along nearest edge
            const leftPen = rx - c.minX;
            const rightPen = c.maxX - rx;
            const topPen = ry - c.minY;
            const botPen = c.maxY - ry;
            const minPen = Math.min(leftPen, rightPen, topPen, botPen);
            if (minPen === leftPen) rx = c.minX - radius;
            else if (minPen === rightPen) rx = c.maxX + radius;
            else if (minPen === topPen) ry = c.minY - radius;
            else ry = c.maxY + radius;
          }
        }
      }
    };

    for (let pass = 0; pass < 2; pass++) {
      this.colliderGrid.query(rx, ry, radius + 12, pushCollider);

      // Deformed lake water barrier (pier deck stays walkable for players)
      if (isPointInLakeWater(rx, ry) && !(radius <= 9 && isPointOnLakePier(rx, ry, 16))) {
        collided = true;
        const dx = rx - LAKE_CENTER.x;
        const dy = ry - LAKE_CENTER.y;
        const ang = Math.atan2(dy, dx);
        const shoreR = getLakeContourRadius(ang) * 0.94 + radius;
        rx = LAKE_CENTER.x + Math.cos(ang) * shoreR;
        ry = LAKE_CENTER.y + Math.sin(ang) * shoreR;
      }

      const inTunnel = isPointInUnderseaTunnelCorridor(rx, ry, 2);
      if (inTunnel) {
        // Inside the A-375 undersea tunnel: bypass ocean barrier & guide cleanly between Jersey walls
        const minTY = UNDERSEA_TUNNEL.y - UNDERSEA_TUNNEL.clearHalfWidth + radius;
        const maxTY = UNDERSEA_TUNNEL.y + UNDERSEA_TUNNEL.clearHalfWidth - radius;
        if (ry < minTY) {
          ry = minTY;
          collided = true;
        } else if (ry > maxTY) {
          ry = maxTY;
          collided = true;
        }
      } else if (radius > 9 && getOceanWaterDepthFactor(rx, ry) > 10) {
        // Outside the tunnel, cars stop safely at whichever beach shoreline is closest (East or Playa Oeste)
        collided = true;
        const eastLimit = getOceanShoreX(ry) - 10 + radius;
        const westLimit = getWestOceanShoreX(ry) + 10 - radius;
        if (Math.abs(rx - eastLimit) <= Math.abs(rx - westLimit)) {
          rx = eastLimit;
        } else {
          rx = westLimit;
        }
      }

      rx = Math.max(WORLD_MIN_X + 60, Math.min(WORLD_MAX_X - 60, rx));
      ry = Math.max(WORLD_MIN_Y + 60, Math.min(WORLD_MAX_Y - 60, ry));
    }

    return { x: rx, y: ry, collided };
  }

  private syncChests() {
    const cSig = this.chests
      .map((c) => `${c.id}:${c.available ? 1 : 0}:${c.mapX}:${c.mapY}`)
      .join(',');
    const ccSig = this.clanChest
      ? `${this.clanChest.available ? 1 : 0}:${this.clanChest.mapX}:${this.clanChest.mapY}`
      : 'none';

    if (cSig === this.lastChestsSig && ccSig === this.lastClanChestSig) return;
    this.lastChestsSig = cSig;
    this.lastClanChestSig = ccSig;

    while (this.chestsGroup.children.length > 0) {
      const ch = this.chestsGroup.children[0];
      this.chestsGroup.remove(ch);
      disposeObject3D(ch);
    }
    this.chestHandles = [];
    this.clanChestHandle = null;

    for (const c of this.chests) {
      if (!c.available) continue;
      const isHourly = c.kind === 'hourly';
      const built = createChest3D({
        isClan: false,
        isHourly,
        label: isHourly ? 'Cofre 1h' : 'Cofre',
        userData: { kind: 'chest', chest: c },
      });
      built.group.position.set(to3DX(c.mapX), getTerrainHeight(c.mapX, c.mapY), to3DZ(c.mapY));
      this.chestsGroup.add(built.group);
      this.chestHandles.push({
        chest: c,
        group: built.group,
        bodyGroup: built.bodyGroup,
        halo: built.halo,
      });
    }

    if (this.clanChest?.available) {
      const cc = this.clanChest;
      const built = createChest3D({
        isClan: true,
        label: 'Cofre Clan',
        userData: { kind: 'clanChest', clanChest: cc },
      });
      built.group.position.set(to3DX(cc.mapX), getTerrainHeight(cc.mapX, cc.mapY), to3DZ(cc.mapY));
      this.chestsGroup.add(built.group);
      this.clanChestHandle = {
        chest: cc,
        group: built.group,
        bodyGroup: built.bodyGroup,
        halo: built.halo,
      };
    }

    this.rebuildClickables();
  }

  private rebuildClickables() {
    const arr: THREE.Object3D[] = [...this.staticClickables];
    for (const rig of this.livestockAnimRigs) {
      const animalProxy = rig.root.children.find((c) => c.userData?.kind === 'livestock_animal');
      if (animalProxy) arr.push(animalProxy);
    }
    for (const h of this.propertyHandles) {
      for (const ch of h.group.children) {
        if (ch.userData?.kind === 'livestock_facility') {
          arr.push(ch);
        }
      }
      arr.push(h.hitProxy);
    }
    for (const ch of this.chestHandles) {
      const proxy = ch.group.children.find((c) => c.userData?.kind === 'chest');
      if (proxy) arr.push(proxy);
    }
    if (this.clanChestHandle) {
      const proxy = this.clanChestHandle.group.children.find((c) => c.userData?.kind === 'clanChest');
      if (proxy) arr.push(proxy);
    }
    this.clickables = arr;
  }

  private updateRemoteEntryCar(
    entry: RemoteAvatarEntry,
    carId: number | null,
    carColor: string | null,
    carHeading?: number,
  ) {
    const nextCarId = carId ?? null;
    const nextColor = carColor ?? null;
    if (entry.carId !== nextCarId || (nextCarId !== null && entry.carColor !== nextColor)) {
      if (entry.carMesh) {
        this.remotePlayersGroup.remove(entry.carMesh);
        disposeObject3D(entry.carMesh);
        entry.carMesh = null;
      }
      entry.carId = nextCarId;
      entry.carColor = nextColor;
      if (nextCarId !== null) {
        entry.carMesh = createCar3D(nextColor || '#D97706');
        entry.carMesh.position.set(
          to3DX(entry.curX),
          getTerrainHeight(entry.curX, entry.curY) + 0.08,
          to3DZ(entry.curY),
        );
        if (typeof carHeading === 'number') {
          entry.carHeading = carHeading;
          entry.targetCarHeading = carHeading;
        }
        entry.carMesh.rotation.y = -entry.carHeading;
        this.remotePlayersGroup.add(entry.carMesh);
      }
    }
    if (typeof carHeading === 'number') {
      entry.targetCarHeading = carHeading;
    }
  }

  private updateRemoteEntryVessel(
    entry: RemoteAvatarEntry,
    vesselSlug: string | null,
    vesselHeading?: number,
  ) {
    const nextSlug = vesselSlug ?? null;
    if (entry.vesselSlug !== nextSlug) {
      if (entry.vesselMesh) {
        this.remotePlayersGroup.remove(entry.vesselMesh);
        disposeObject3D(entry.vesselMesh);
        entry.vesselMesh = null;
      }
      entry.vesselSlug = nextSlug;
      if (nextSlug) {
        const built = createSeaVesselMesh3D(nextSlug, this.studio.isSoftwareGl);
        const def = getSeaVesselDef(nextSlug);
        built.group.scale.setScalar(def.category === 'surf' ? 0.95 : 0.84);
        entry.vesselMesh = built.group;
        if (typeof vesselHeading === 'number') {
          entry.vesselHeading = vesselHeading;
          entry.targetVesselHeading = vesselHeading;
        }
        entry.vesselMesh.rotation.y = -entry.vesselHeading + Math.PI / 2;
        this.remotePlayersGroup.add(entry.vesselMesh);
      }
    }
    if (typeof vesselHeading === 'number') {
      entry.targetVesselHeading = vesselHeading;
    }
  }

  private syncRemotePlayers() {
    const activeIds = new Set<number>();
    const myId = this.profile?.userId ?? -1;
    const now = performance.now();

    for (const rp of this.remotePlayers) {
      if (rp.userId === myId) continue;
      activeIds.add(rp.userId);
      const rpActivity = rp.activity?.trim() || null;
      const rpClanName = getClanDisplayName(rp.clanSlug);
      const key = `${rp.nickname}|${rp.shirtColor}|${rp.hatStyle}|${rp.clanSlug ?? ''}|${rp.clanColor ?? ''}|${rpActivity ?? ''}`;
      let entry = this.remoteAvatars.get(rp.userId);
      const isNew = !entry;

      if (!entry) {
        const rig = createAvatarRig({
          shirtColor: rp.shirtColor,
          hatStyle: rp.hatStyle,
          scale: 0.98,
          castShadow: !this.studio.isSoftwareGl,
        });
        this.remotePlayersGroup.add(rig.group);
        entry = {
          uid: rp.uid,
          nickname: rp.nickname,
          rig,
          key: '',
          curX: rp.posX,
          curY: rp.posY,
          targetX: rp.posX,
          targetY: rp.posY,
          curYaw: rp.yaw ?? 0,
          targetYaw: rp.yaw ?? 0,
          hp: rp.hp ?? 100,
          carId: null,
          carColor: null,
          carHeading: rp.carHeading ?? 0,
          targetCarHeading: rp.carHeading ?? 0,
          carMesh: null,
          vesselSlug: null,
          vesselHeading: rp.vesselHeading ?? 0,
          targetVesselHeading: rp.vesselHeading ?? 0,
          vesselMesh: null,
          lastDirectMoveAt: 0,
          activity: rpActivity,
          activeEmote: null,
          emoteStartedAt: 0,
          emoteExpiresAt: 0,
        };
        rig.group.position.set(
          to3DX(rp.posX),
          getTerrainHeight(rp.posX, rp.posY),
          to3DZ(rp.posY),
        );
        this.remoteAvatars.set(rp.userId, entry);
      } else {
        entry.uid = rp.uid;
        entry.nickname = rp.nickname;
        entry.activity = rpActivity;
      }

      if (entry.key !== key) {
        entry.key = key;
        entry.rig.setAppearance(rp.shirtColor, rp.hatStyle);
        this.renderAvatarLabel(
          entry.rig.labelSlot,
          rp.nickname,
          rp.clanColor ?? '#3F5A36',
          0.023,
          entry.activity,
          rpClanName,
          '#FDE68A',
        );
      }

      // Avoid overwriting live 20Hz WS targets with throttled React snapshots
      if (isNew || now - entry.lastDirectMoveAt > 1500) {
        entry.targetX = rp.posX;
        entry.targetY = rp.posY;
        if (typeof rp.yaw === 'number') entry.targetYaw = rp.yaw;
        if (typeof rp.hp === 'number') entry.hp = rp.hp;
        this.updateRemoteEntryCar(entry, rp.carId ?? null, rp.carColor ?? null, rp.carHeading);
        this.updateRemoteEntryVessel(entry, rp.vesselSlug ?? null, rp.vesselHeading);
      }
    }

    for (const [uid, entry] of this.remoteAvatars.entries()) {
      if (!activeIds.has(uid)) {
        const activeBubble = this.speechBubbles.get(uid);
        if (activeBubble) {
          activeBubble.slot.remove(activeBubble.sprite);
          disposeObject3D(activeBubble.sprite);
          this.speechBubbles.delete(uid);
        }
        this.remotePlayersGroup.remove(entry.rig.group);
        disposeObject3D(entry.rig.group);
        if (entry.carMesh) {
          this.remotePlayersGroup.remove(entry.carMesh);
          disposeObject3D(entry.carMesh);
        }
        if (entry.vesselMesh) {
          this.remotePlayersGroup.remove(entry.vesselMesh);
          disposeObject3D(entry.vesselMesh);
        }
        this.remoteAvatars.delete(uid);
      }
    }
  }

  public applyRemotePlayerMove(msg: {
    uid: string;
    posX: number;
    posY: number;
    yaw?: number;
    carId?: number | null;
    carColor?: string | null;
    carName?: string | null;
    carHeading?: number;
    vesselSlug?: string | null;
    vesselHeading?: number;
  }) {
    if (this.myUid && msg.uid === this.myUid) return;
    for (const entry of this.remoteAvatars.values()) {
      if (entry.uid !== msg.uid) continue;
      entry.lastDirectMoveAt = performance.now();
      entry.targetX = msg.posX;
      entry.targetY = msg.posY;
      if (typeof msg.yaw === 'number') entry.targetYaw = msg.yaw;
      if (msg.carId !== undefined) {
        this.updateRemoteEntryCar(entry, msg.carId ?? null, msg.carColor ?? null, msg.carHeading);
      } else if (typeof msg.carHeading === 'number') {
        entry.targetCarHeading = msg.carHeading;
      }
      if (msg.vesselSlug !== undefined) {
        this.updateRemoteEntryVessel(entry, msg.vesselSlug ?? null, msg.vesselHeading);
      } else if (typeof msg.vesselHeading === 'number') {
        entry.targetVesselHeading = msg.vesselHeading;
      }
      // Keep remotePlayers array coords fresh too
      const rp = this.remotePlayers.find((p) => p.uid === msg.uid);
      if (rp) {
        rp.posX = msg.posX;
        rp.posY = msg.posY;
        if (typeof msg.yaw === 'number') rp.yaw = msg.yaw;
        if (msg.carId !== undefined) {
          rp.carId = msg.carId ?? null;
          rp.carColor = msg.carColor ?? null;
          rp.carName = msg.carName ?? null;
        }
        if (typeof msg.carHeading === 'number') rp.carHeading = msg.carHeading;
        if (msg.vesselSlug !== undefined) rp.vesselSlug = msg.vesselSlug ?? null;
        if (typeof msg.vesselHeading === 'number') rp.vesselHeading = msg.vesselHeading;
      }
      break;
    }
  }

  public applyServerSharkState(shark: OceanSharkState) {
    this.hasServerShark = true;
    this.serverSharkTarget = {
      x: shark.x,
      y: shark.y,
      yaw: shark.yaw,
      chasing: shark.chasing,
    };
  }

  public applyServerSharkBite(msg: {
    targetUid: string;
    damage: number;
    hp: number;
    x: number;
    y: number;
  }) {
    const waveY = getOceanWaveHeight(to3DX(msg.x), to3DZ(msg.y), this.elapsed) + 0.35;
    this.spawnMuzzleFlash(msg.x, msg.y, waveY, 0, 1.25, true);

    if (this.myUid && msg.targetUid === this.myUid) {
      this.playerHp = Math.max(0, Math.min(this.playerMaxHp, msg.hp));
      this.callbacks.onHealthChange?.(this.playerHp, this.playerMaxHp);
      sfx.lose();
      const biteSpr = createLabelSprite(`🦈 ¡TIBURÓN! -${msg.damage} HP`, {
        bg: '#991B1B',
        border: '#FCA5A5',
        color: '#FFFFFF',
        scale: 0.025,
      });
      biteSpr.position.set(to3DX(this.playerX), 2.5, to3DZ(this.playerY));
      this.popupsGroup.add(biteSpr);
      this.popups.push({ sprite: biteSpr, age: 0, ttl: 1.5 });
      return;
    }

    const biteSpr = createLabelSprite(`🦈 ¡MORDISCO!`, {
      bg: '#991B1B',
      border: '#FCA5A5',
      color: '#FFFFFF',
      scale: 0.022,
    });
    biteSpr.position.set(to3DX(msg.x), 2.5, to3DZ(msg.y));
    this.popupsGroup.add(biteSpr);
    this.popups.push({ sprite: biteSpr, age: 0, ttl: 1.3 });
  }

  public applyRemotePlayerActivity(uid: string, activity: string | null) {
    if (this.myUid && uid === this.myUid) return;
    const clean = activity?.trim() || null;
    const rp = this.remotePlayers.find((p) => p.uid === uid);
    if (rp) rp.activity = clean;
    for (const entry of this.remoteAvatars.values()) {
      if (entry.uid !== uid) continue;
      if (entry.activity === clean) break;
      entry.activity = clean;
      const shirt = rp?.shirtColor ?? '#3F5A36';
      const hat = rp?.hatStyle ?? 'ninguno';
      const clanColor = rp?.clanColor ?? '#3F5A36';
      const rpClanName = getClanDisplayName(rp?.clanSlug);
      entry.key = `${entry.nickname}|${shirt}|${hat}|${rp?.clanSlug ?? ''}|${rp?.clanColor ?? ''}|${clean ?? ''}`;
      this.renderAvatarLabel(
        entry.rig.labelSlot,
        entry.nickname,
        clanColor,
        0.023,
        clean,
        rpClanName,
        '#FDE68A',
      );
      break;
    }
  }

  public playSelfEmote(emoteId: AvatarEmoteId) {
    const def = AVATAR_EMOTE_MAP[emoteId];
    if (!def) return;
    this.selfEmote = emoteId;
    this.selfEmoteStartedAt = this.elapsed;
    this.selfEmoteExpiresAt = this.elapsed + def.durationSec;
    this.followPlayer = true;
    const badge = createLabelSprite(`${def.emoji} ${def.label}`, {
      bg: '#1E1B4B',
      border: '#F59E0B',
      color: '#FEF3C7',
      scale: 0.021,
    });
    badge.position.set(to3DX(this.playerX), 3.35, to3DZ(this.playerY));
    this.popupsGroup.add(badge);
    this.popups.push({ sprite: badge, age: 0, ttl: 1.5 });
  }

  public playRemoteEmote(uid: string, emoteId: string | null) {
    if (this.myUid && uid === this.myUid) return;
    for (const entry of this.remoteAvatars.values()) {
      if (entry.uid !== uid) continue;
      if (emoteId && isValidAvatarEmoteId(emoteId)) {
        const def = AVATAR_EMOTE_MAP[emoteId];
        entry.activeEmote = emoteId;
        entry.emoteStartedAt = this.elapsed;
        entry.emoteExpiresAt = this.elapsed + def.durationSec;
      } else {
        entry.activeEmote = null;
      }
      break;
    }
  }

  public applyRemoteDamageEvent(msg: {
    targetUid: string;
    attackerUid: string;
    attackerName: string;
    hp: number;
    damage: number;
  }) {
    if (this.myUid && msg.targetUid === this.myUid) {
      this.playerHp = Math.max(0, Math.min(this.playerMaxHp, msg.hp));
      this.callbacks.onHealthChange?.(this.playerHp, this.playerMaxHp);
      this.spawnMuzzleFlash(
        this.playerX,
        this.playerY,
        getTerrainHeight(this.playerX, this.playerY) + 1.5,
        0,
        0.95,
        true,
      );
      const spr = createLabelSprite(`-${msg.damage} HP`, {
        bg: '#991B1B',
        color: '#FFF',
        scale: 0.023,
      });
      spr.position.set(
        to3DX(this.playerX),
        getTerrainHeight(this.playerX, this.playerY) + 3.5,
        to3DZ(this.playerY),
      );
      this.popupsGroup.add(spr);
      this.popups.push({ sprite: spr, age: 0, ttl: 0.9 });
      return;
    }

    for (const entry of this.remoteAvatars.values()) {
      if (entry.uid !== msg.targetUid) continue;
      entry.hp = Math.max(0, msg.hp);
      const spr = createLabelSprite(`-${msg.damage} HP · ${entry.hp}❤️`, {
        bg: '#7C2D12',
        color: '#FDE047',
        scale: 0.022,
      });
      spr.position.set(
        to3DX(entry.curX),
        getTerrainHeight(entry.curX, entry.curY) + 3.5,
        to3DZ(entry.curY),
      );
      this.popupsGroup.add(spr);
      this.popups.push({ sprite: spr, age: 0, ttl: 0.95 });
      break;
    }
  }

  public applyProtectedHitEvent(msg: {
    targetUid: string;
    targetName?: string;
    activity?: string | null;
    message?: string;
  }) {
    const nowMs = performance.now();
    const last = this.protectedPopupCooldowns.get(msg.targetUid) ?? 0;
    if (nowMs - last < 1100) return;
    this.protectedPopupCooldowns.set(msg.targetUid, nowMs);

    const text = `🛡 ${msg.message?.trim() || ACTIVITY_PROTECTION_MESSAGE}`;
    for (const entry of this.remoteAvatars.values()) {
      if (entry.uid !== msg.targetUid) continue;
      const spr = createLabelSprite(text, {
        bg: '#0F172A',
        border: '#38BDF8',
        color: '#E0F2FE',
        scale: 0.023,
      });
      spr.position.set(
        to3DX(entry.curX),
        getTerrainHeight(entry.curX, entry.curY) + 3.8,
        to3DZ(entry.curY),
      );
      this.popupsGroup.add(spr);
      this.popups.push({ sprite: spr, age: 0, ttl: 1.35 });
      break;
    }
  }

  public applyRemoteKillEvent(msg: {
    victimUid: string;
    victimName: string;
    killerUid: string;
    killerName: string;
  }) {
    if (this.myUid && msg.victimUid === this.myUid) {
      const spr = createLabelSprite(`💀 ¡Eliminado por ${msg.killerName}!`, {
        bg: '#7F1D1D',
        border: '#FCA5A5',
        color: '#FFFFFF',
        scale: 0.026,
      });
      spr.position.set(
        to3DX(this.playerX),
        getTerrainHeight(this.playerX, this.playerY) + 4.0,
        to3DZ(this.playerY),
      );
      this.popupsGroup.add(spr);
      this.popups.push({ sprite: spr, age: 0, ttl: 2.0 });
      this.handlePlayerDeath();
      return;
    }

    for (const entry of this.remoteAvatars.values()) {
      if (entry.uid !== msg.victimUid) continue;
      const oldX = entry.curX;
      const oldY = entry.curY;
      this.updateRemoteEntryCar(entry, null, null);
      entry.hp = 100;
      entry.curX = 930;
      entry.curY = 620;
      entry.targetX = 930;
      entry.targetY = 620;

      const isMyKill = Boolean(this.myUid && msg.killerUid === this.myUid);
      const spr = createLabelSprite(
        isMyKill
          ? `🏆 ¡Eliminaste a ${msg.victimName}! +${COMBAT_KILL_REWARD_GZC} GZC`
          : `💀 ¡${msg.victimName} eliminado!`,
        {
          bg: isMyKill ? '#991B1B' : '#1E293B',
          border: isMyKill ? '#FDE047' : '#94A3B8',
          color: '#FFFFFF',
          scale: 0.025,
        },
      );
      spr.position.set(to3DX(oldX), getTerrainHeight(oldX, oldY) + 3.8, to3DZ(oldY));
      this.popupsGroup.add(spr);
      this.popups.push({ sprite: spr, age: 0, ttl: 1.7 });
      break;
    }
  }

  public setJoystick(dx: number, dy: number) {
    if (this.inputPaused) {
      this.joyDx = 0;
      this.joyDy = 0;
      return;
    }
    this.joyDx = dx;
    this.joyDy = dy;
    if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
      this.followPlayer = true;
      this.livestockFocusCoords = null;
      this.trackedLivestockRig = null;
    }
  }

  public focusZone(zoneId: ZoneId) {
    const z = ZONES.find((item) => item.id === zoneId);
    if (!z) return;
    this.followPlayer = false;
    this.livestockFocusCoords = null;
    this.trackedLivestockRig = null;
    this.camX = z.centerX;
    this.camY = z.centerY;
    this.targetZoom = Math.max(this.minZoom, Math.min(1.0, this.targetZoom));
  }

  public focusCoordinates(x: number, y: number) {
    this.followPlayer = false;
    this.livestockFocusCoords = null;
    this.trackedLivestockRig = null;
    this.camX = x;
    this.camY = y;
    this.targetZoom = Math.max(this.minZoom, Math.min(1.0, this.targetZoom));
  }

  public focusPlayer() {
    this.followPlayer = true;
    this.livestockFocusCoords = null;
    this.trackedLivestockRig = null;
    this.camX = this.playerX;
    this.camY = this.playerY;
    this.targetZoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.targetZoom));
  }

  public getPlayerNavState(): { x: number; y: number; yaw: number } {
    return { x: this.playerX, y: this.playerY, yaw: this.playerYaw };
  }

  public setNavigationRoute(route: ActiveNavigationRoute | null) {
    this.activeNavRoute = route;
    this.navClosestIndex = 0;
    this.navRerouteCooldown = 0;
    this.lastNavMetersEmitted = -1;
    if (!route) {
      this.navTrail?.clear();
      this.callbacks.onNavigationProgress?.(0, null);
      return;
    }
    const proj = projectOntoRoute(route, this.playerX, this.playerY, 0);
    this.navClosestIndex = proj.closestIndex;
    this.navTrail?.setRoute(route, proj.closestIndex, this.playerX, this.playerY);
    this.lastNavMetersEmitted = proj.remainingDistanceMeters;
    this.callbacks.onNavigationProgress?.(proj.remainingDistanceMeters, route);
  }

  public clearNavigationRoute() {
    this.setNavigationRoute(null);
  }

  public enterLivestockParcel(p: PropertyInfo, focusPlayerIfInside = true) {
    this.livestockParcelActive = true;
    this.minZoom = 0.24;
    this.maxZoom = 1.85;
    this.trackedLivestockRig = null;
    const isInside =
      Math.abs(this.playerX - p.mapX) <= p.width * 0.56 &&
      Math.abs(this.playerY - p.mapY) <= p.height * 0.56;
    if (isInside && focusPlayerIfInside) {
      this.followPlayer = true;
      this.livestockFocusCoords = null;
      this.targetZoom = Math.min(1.38, Math.max(this.targetZoom, 1.18));
    } else {
      this.focusLivestockSector(p, 'general');
    }
  }

  public focusLivestockSector(
    p: PropertyInfo,
    sector: 'general' | 'vacas' | 'gallinero' | 'cerdos' | 'ovino' | 'cabras' | 'tractor' | 'player',
  ) {
    this.livestockParcelActive = true;
    this.minZoom = 0.24;
    this.maxZoom = 1.85;
    this.trackedLivestockRig = null;

    if (sector === 'player') {
      this.followPlayer = true;
      this.livestockFocusCoords = null;
      this.targetZoom = 1.28;
      return;
    }

    const sideSign = p.mapX < PASEO_GANADERO_CENTER_X ? 1 : -1;
    const m2p = 1 / WORLD_SCALE;
    const aspect = Math.max(0.42, this.width / Math.max(1, this.height));
    const tanHalfV = Math.tan((21 * Math.PI) / 180);
    const isNarrow = aspect < 0.9;

    let lx = 0;
    let lz = isNarrow ? 7.2 : 5.2;
    let nextZoom = 0.52;

    const fitBoxZoom = (halfW: number, halfD: number, maxZ: number, minZ = this.minZoom) => {
      const horizNeed = halfW / (tanHalfV * aspect);
      const vertNeed = (halfD * (isNarrow ? 1.95 : 1.72)) / tanHalfV;
      const dist = Math.max(26, Math.min(138, Math.max(horizNeed, vertNeed)));
      return Math.max(minZ, Math.min(maxZ, 35 / dist));
    };

    if (sector === 'general') {
      // Panoramic view of the entire 41.6m x 26.4m parcel (all buildings, pens & animals visible)
      lx = 0;
      lz = isNarrow ? 7.0 : 5.2;
      nextZoom = fitBoxZoom(23.5, 14.5, 0.72, this.minZoom);
    } else if (sector === 'vacas') {
      // Frame BOTH the cattle barn and its full corral together
      lx = -sideSign * 10.9;
      lz = isNarrow ? 2.2 : 0.6;
      nextZoom = fitBoxZoom(9.8, 13.0, 0.95, 0.42);
    } else if (sector === 'gallinero') {
      // Full coop + fenced poultry yard
      lx = sideSign * 12.8;
      lz = isNarrow ? -6.2 : -7.0;
      nextZoom = fitBoxZoom(6.8, 5.2, 1.15, 0.55);
    } else if (sector === 'cerdos') {
      // Full pigsty building + muddy pen
      lx = sideSign * 0.8;
      lz = isNarrow ? 7.4 : 6.6;
      nextZoom = fitBoxZoom(6.8, 6.2, 1.12, 0.55);
    } else if (sector === 'ovino' || sector === 'cabras') {
      // Full sheep/goat shelter + fenced enclosure
      lx = sideSign * 12.2;
      lz = isNarrow ? 7.2 : 6.4;
      nextZoom = fitBoxZoom(7.8, 6.2, 1.08, 0.52);
    } else if (sector === 'tractor') {
      // Full machinery shed + tractor + trailer + silos
      lx = sideSign * 1.4;
      lz = isNarrow ? -6.4 : -7.4;
      nextZoom = fitBoxZoom(7.8, 5.0, 1.1, 0.52);
    }

    this.awakeningTime = 0;
    this.followPlayer = false;
    this.livestockFocusCoords = {
      x: p.mapX + lx * m2p,
      y: p.mapY + lz * m2p,
    };
    this.targetZoom = nextZoom;
  }

  public exitLivestockParcel() {
    this.livestockParcelActive = false;
    this.livestockFocusCoords = null;
    this.trackedLivestockRig = null;
    this.minZoom = 0.55;
    this.maxZoom = 1.9;
    this.targetZoom = Math.max(this.minZoom, Math.min(this.targetZoom, 0.95));
    this.followPlayer = true;
  }

  public placePlayerAtLostForestExit(entering = false) {
    if (this.drivenCarId !== null) {
      this.exitDrivenCar();
    }
    this.keys.clear();
    this.joyDx = 0;
    this.joyDy = 0;
    this.playerX = LOST_FOREST_RETURN_SPOT.x;
    this.playerY = LOST_FOREST_RETURN_SPOT.y;
    this.playerYaw = entering ? Math.PI : 0;
    this.followPlayer = true;
    this.lastLostForestNear = true;
    this.lostForestPortalCooldownUntil = this.elapsed + 3.5;
    if (this.selfAvatar) {
      this.selfAvatar.group.visible = true;
      this.selfAvatar.bodyPivot.visible = true;
      this.selfAvatar.group.position.set(
        to3DX(this.playerX),
        getTerrainHeight(this.playerX, this.playerY),
        to3DZ(this.playerY),
      );
      this.selfAvatar.animateWalk(this.elapsed, false, this.playerYaw);
    }
    this.callbacks.onLostForestProximityChange?.(true);
    this.flushCurrentPosition();
  }

  public placePlayerAtBackdoomsExit(entering = false) {
    if (this.drivenCarId !== null) {
      this.exitDrivenCar();
    }
    this.keys.clear();
    this.joyDx = 0;
    this.joyDy = 0;
    this.playerX = BACKDOOMS_RETURN_SPOT.x;
    this.playerY = BACKDOOMS_RETURN_SPOT.y;
    this.playerYaw = entering ? Math.PI : 0;
    this.followPlayer = true;
    this.lastBackdoomsNear = true;
    this.backdoomsPortalCooldownUntil = this.elapsed + 3.5;
    if (this.selfAvatar) {
      this.selfAvatar.group.visible = true;
      this.selfAvatar.bodyPivot.visible = true;
      this.selfAvatar.group.position.set(
        to3DX(this.playerX),
        getTerrainHeight(this.playerX, this.playerY),
        to3DZ(this.playerY),
      );
      this.selfAvatar.animateWalk(this.elapsed, false, this.playerYaw);
    }
    this.callbacks.onBackdoomsProximityChange?.(true);
    this.flushCurrentPosition();
  }

  public placePlayerAtAreaSurExit() {
    if (this.drivenCarId !== null) {
      this.exitDrivenCar();
    }
    this.keys.clear();
    this.joyDx = 0;
    this.joyDy = 0;
    this.playerX = AREA_SUR_RETURN_SPOT.x;
    this.playerY = AREA_SUR_RETURN_SPOT.y;
    this.playerYaw = 0;
    this.followPlayer = true;
    this.lastAreaSurNear = true;
    this.areaSurCooldownUntil = this.elapsed + 4.0;
    if (this.selfAvatar) {
      this.selfAvatar.group.visible = true;
      this.selfAvatar.bodyPivot.visible = true;
      this.selfAvatar.group.position.set(
        to3DX(this.playerX),
        getTerrainHeight(this.playerX, this.playerY),
        to3DZ(this.playerY),
      );
      this.selfAvatar.animateWalk(this.elapsed, false, this.playerYaw);
    }
    this.callbacks.onAreaSurProximityChange?.(true);
    this.flushCurrentPosition();
  }

  public stopPlayerInPlace() {
    this.keys.clear();
    this.joyDx = 0;
    this.joyDy = 0;
    if (this.drivenCarId !== null) {
      const car = this.cars.find((c) => c.id === this.drivenCarId);
      if (car) car.currentSpeed = 0;
    }
    if (this.ridingVesselSlug) {
      this.vesselSpeed = 0;
    }
    if (this.selfAvatar && this.drivenCarId === null && !this.ridingVesselSlug) {
      this.selfAvatar.animateWalk(this.elapsed, false, this.playerYaw);
    }
    this.flushCurrentPosition();
  }

  public adjustZoom(delta: number) {
    this.targetZoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.targetZoom + delta));
  }

  public getCameraPreset(): CameraPreset {
    if (this.targetZoom >= 1.35) return 'cerca';
    if (this.targetZoom <= 0.75) return 'lejos';
    return 'medio';
  }

  public setCameraPreset(preset: CameraPreset) {
    this.cameraPreset = preset;
    if (preset === 'cerca') {
      this.targetZoom = 1.65;
    } else if (preset === 'lejos') {
      this.targetZoom = 0.55;
    } else {
      this.targetZoom = 1.05;
    }
  }

  public cycleCameraPreset(): CameraPreset {
    const cur = this.getCameraPreset();
    const next: CameraPreset = cur === 'medio' ? 'cerca' : cur === 'cerca' ? 'lejos' : 'medio';
    this.setCameraPreset(next);
    return next;
  }

  public rotateCamera(deltaRad: number) {
    this.targetCamYaw += deltaRad;
  }

  private initVfxPools() {
    const geos = getBulletAndFlashGeos();

    for (let i = 0; i < 12; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const flashGroup = new THREE.Group();

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfffbeb,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flameMat = new THREE.MeshBasicMaterial({
        color: 0xff8a14,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rimMat = new THREE.MeshBasicMaterial({
        color: 0xffd24d,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const coreMesh = new THREE.Mesh(geos.core, coreMat);
      coreMesh.name = 'core';
      flashGroup.add(coreMesh);

      const jet = new THREE.Mesh(geos.cone, flameMat);
      const innerJet = new THREE.Mesh(geos.cone, coreMat);
      flashGroup.add(jet, innerJet);

      const spikes: THREE.Mesh[] = [];
      for (let s = 0; s < 6; s++) {
        const spike = new THREE.Mesh(geos.spike, s % 2 === 0 ? rimMat : flameMat);
        flashGroup.add(spike);
        spikes.push(spike);
      }

      group.add(flashGroup);

      const smokeMaterial = new THREE.MeshBasicMaterial({
        color: 0xd6d3cd,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const smokeMesh = new THREE.Mesh(geos.smoke, smokeMaterial);
      group.add(smokeMesh);

      this.bulletsGroup.add(group);
      this.muzzleFlashPool.push({
        active: false,
        group,
        flashGroup,
        jet,
        innerJet,
        spikes,
        flashMaterials: [coreMat, flameMat, rimMat],
        smokeMesh,
        smokeMaterial,
        age: 0,
        ttl: 0.3,
        baseScale: 1,
        isImpact: false,
      });
    }

    for (let i = 0; i < 10; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geos.smoke, material);
      mesh.visible = false;
      this.bulletsGroup.add(mesh);
      this.exhaustPuffPool.push({
        active: false,
        mesh,
        material,
        age: 0,
        ttl: 0.45,
        baseScale: 0.35,
      });
    }
  }

  private spawnExhaustPuff(mapX: number, mapY: number, heightZ: number, scale = 0.36) {
    let slot = this.exhaustPuffPool.find((p) => !p.active);
    if (!slot) {
      slot = this.exhaustPuffPool.reduce((oldest, curr) =>
        curr.age > oldest.age ? curr : oldest,
      );
    }
    slot.active = true;
    slot.age = 0;
    slot.ttl = 0.42;
    slot.baseScale = scale;
    slot.mesh.position.set(to3DX(mapX), heightZ, to3DZ(mapY));
    slot.mesh.scale.setScalar(scale * 0.55);
    slot.material.opacity = 0.38;
    slot.mesh.visible = true;
  }

  private spawnMuzzleFlash(
    mapX: number,
    mapY: number,
    heightZ: number,
    angle: number,
    scale: number,
    isImpact = false,
  ) {
    let slot = this.muzzleFlashPool.find((s) => !s.active);
    if (!slot) {
      slot = this.muzzleFlashPool.reduce((oldest, curr) =>
        curr.age > oldest.age ? curr : oldest,
      );
    }

    const wx = to3DX(mapX);
    const wz = to3DZ(mapY);
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);

    slot.active = true;
    slot.age = 0;
    slot.ttl = isImpact ? 0.26 : 0.3;
    slot.baseScale = scale;
    slot.isImpact = isImpact;

    slot.group.position.set(wx, heightZ, wz);
    slot.group.rotation.y = Math.atan2(dirX, dirZ);
    slot.group.visible = true;
    slot.flashGroup.visible = true;
    slot.flashGroup.scale.setScalar(0.65);

    const coreMesh = slot.flashGroup.children[0];
    coreMesh.scale.setScalar(0.32 * scale);

    slot.jet.visible = !isImpact;
    slot.innerJet.visible = !isImpact;
    if (!isImpact) {
      slot.jet.scale.set(0.38 * scale, 0.38 * scale, 1.35 * scale);
      slot.jet.position.z = 0.65 * scale;
      slot.innerJet.scale.set(0.2 * scale, 0.2 * scale, 0.85 * scale);
      slot.innerJet.position.z = 0.42 * scale;
    }

    const numSpikes = isImpact ? 6 : 4;
    for (let s = 0; s < slot.spikes.length; s++) {
      const spike = slot.spikes[s];
      if (s >= numSpikes) {
        spike.visible = false;
        continue;
      }
      spike.visible = true;
      const roll = (s * Math.PI) / (numSpikes * 0.5) + (isImpact ? 0.3 : 0.78);
      spike.rotation.z = roll;
      spike.rotation.x = isImpact ? ((s % 3) - 1) * 0.45 : 0;
      spike.scale.set(scale * 0.7, scale * (isImpact ? 0.95 : 1.05), scale * 0.7);
      spike.position.set(
        -Math.sin(roll) * 0.42 * scale,
        Math.cos(roll) * 0.42 * scale,
        isImpact ? 0 : 0.1 * scale,
      );
    }

    slot.flashMaterials[0].opacity = 0.96;
    slot.flashMaterials[1].opacity = 0.9;
    slot.flashMaterials[2].opacity = 0.85;

    slot.smokeMaterial.color.setHex(isImpact ? 0x9ca3af : 0xd6d3cd);
    slot.smokeMaterial.opacity = isImpact ? 0.42 : 0.46;
    slot.smokeMesh.scale.setScalar(0.26 * scale);
    slot.smokeMesh.position.set(0, 0, isImpact ? 0 : 0.25 * scale);

    if (this.flashLight) {
      this.flashLightIntensity = isImpact ? 4.5 * scale : 6.0 * scale;
      this.flashLightAge = 0;
      this.flashLight.position.set(wx, heightZ + 0.15, wz);
      this.flashLight.intensity = this.flashLightIntensity;
    }
  }

  private spawnPlayerBullets(
    originX: number,
    originY: number,
    angle: number,
    weaponType: string,
    shooterUid: string | null,
  ) {
    const speed = weaponType === 'fusil' ? 460 : weaponType === 'bazoca' ? 300 : 380;
    const npcDamage =
      weaponType === 'bazoca' ? 5 : weaponType === 'escopeta' ? 2 : weaponType === 'fusil' ? 1.5 : 1;
    const pvpDamage =
      weaponType === 'bazoca' ? 55 : weaponType === 'escopeta' ? 12 : weaponType === 'fusil' ? 22 : 12;

    const muzzleHeight = getTerrainHeight(originX, originY) + 1.78;
    const barrelOffset = 9.5;
    const muzzleX = originX + Math.cos(angle) * barrelOffset;
    const muzzleY = originY + Math.sin(angle) * barrelOffset;
    const flashScale = weaponType === 'bazoca' ? 1.65 : weaponType === 'escopeta' ? 1.35 : weaponType === 'fusil' ? 1.15 : 0.95;
    this.spawnMuzzleFlash(muzzleX, muzzleY, muzzleHeight, angle, flashScale, false);

    const spawnBullet = (angOffset: number) => {
      const a = angle + angOffset;
      const vx = Math.cos(a) * speed;
      const vy = Math.sin(a) * speed;
      const mesh = createRealisticBulletMesh(weaponType, shooterUid !== null);
      const startX = originX + Math.cos(a) * 7.0;
      const startY = originY + Math.sin(a) * 7.0;
      mesh.position.set(to3DX(startX), muzzleHeight, to3DZ(startY));
      mesh.rotation.y = Math.atan2(vx, vy);

      this.bulletsGroup.add(mesh);
      this.bullets.push({
        mesh,
        x: startX,
        y: startY,
        z: muzzleHeight,
        vx,
        vy,
        vz: 0,
        isNpcBullet: false,
        isRocket: weaponType === 'bazoca',
        weaponType,
        shooterUid,
        damage: npcDamage,
        pvpDamage,
        age: 0,
        ttl: 2.2,
      });
    };

    if (weaponType === 'escopeta') {
      spawnBullet(-0.16);
      spawnBullet(0);
      spawnBullet(0.16);
    } else {
      spawnBullet(0);
    }
  }

  public spawnRemotePlayerShot(
    shooterUid: string,
    x: number,
    y: number,
    angle: number,
    weaponType: string,
  ) {
    let originX = x;
    let originY = y;
    for (const entry of this.remoteAvatars.values()) {
      if (entry.uid === shooterUid) {
        if (Math.hypot(entry.curX - x, entry.curY - y) < 95) {
          originX = entry.curX;
          originY = entry.curY;
        }
        entry.targetYaw = Math.atan2(Math.cos(angle), Math.sin(angle));
        entry.curYaw = entry.targetYaw;
        break;
      }
    }
    this.spawnPlayerBullets(originX, originY, angle, weaponType, shooterUid);
  }

  public fireWeapon(weaponType: string = 'pistola') {
    const myId = this.profile?.userId ?? -1;
    let targetX: number | null = null;
    let targetY: number | null = null;
    let minDist = 380;

    for (const npc of this.npcs) {
      if (!npc.isAlive) continue;
      const d = Math.hypot(npc.x - this.playerX, npc.y - this.playerY);
      if (d < minDist) {
        minDist = d;
        targetX = npc.x;
        targetY = npc.y;
      }
    }

    for (const rp of this.remotePlayers) {
      if (rp.userId === myId) continue;
      const entry = this.remoteAvatars.get(rp.userId);
      const rx = entry ? entry.curX : rp.posX;
      const ry = entry ? entry.curY : rp.posY;
      const d = Math.hypot(rx - this.playerX, ry - this.playerY);
      if (d < minDist) {
        minDist = d;
        targetX = rx;
        targetY = ry;
      }
    }

    const angle =
      targetX !== null && targetY !== null
        ? Math.atan2(targetY - this.playerY, targetX - this.playerX)
        : Math.PI / 2 - this.playerYaw;

    // Orient player avatar directly toward the target when firing
    this.playerYaw = Math.atan2(Math.cos(angle), Math.sin(angle));

    this.spawnPlayerBullets(this.playerX, this.playerY, angle, weaponType, null);
    this.callbacks.onLocalShot?.({
      x: Math.round(this.playerX * 10) / 10,
      y: Math.round(this.playerY * 10) / 10,
      angle,
      weaponType,
    });
  }

  public setInputPaused(paused: boolean) {
    const wasPaused = this.inputPaused;
    this.inputPaused = paused;
    if (paused) {
      this.keys.clear();
      this.joyDx = 0;
      this.joyDy = 0;
      if (!wasPaused) {
        this.stopPlayerInPlace();
      }
    }
  }

  public setTalkingNpcId(npcId: number | null) {
    this.talkingNpcId = npcId;
  }

  private forceLightingRefresh() {
    if (this.destroyed) return;
    this.lastAppliedLampFactor = -1;
    this.lastAppliedWindowFactor = -1;
    this.lastAppliedWetness = -1;
    this.lastJerezLightingAt = -1;
    this.lastWeatherEvalAt = -1;
    this.lastPoolLightUpdate = -999;

    const nowMs = getSyncedNowMs();
    const gDay = getWorldGameDayIndex(nowMs, WORLD_TIME_EPOCH_MS, WORLD_DAY_CYCLE_MS);
    const gHour = getWorldHourFloat(nowMs);
    const wEval = evaluateWorldWeather(getWorldWeatherControl(), gDay, gHour, nowMs);
    this.cachedWeatherCloud = wEval.cloudCover;
    this.cachedWeatherRain = wEval.rainIntensity;
    this.cachedWeatherStorm = wEval.stormFactor;
    this.cachedWeatherWet = wEval.wetness;
    this.curCloudCover = wEval.cloudCover;
    this.curRain = wEval.rainIntensity;
    this.curStorm = wEval.stormFactor;
    this.curWetness = wEval.wetness;

    this.studio.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.studio.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene.environment = this.studio.envMap;

    const tx = to3DX(this.playerX);
    const tz = to3DZ(this.playerY);
    this.applyWorldDayNight(tx, tz);
    if (!this.studio.isSoftwareGl) {
      this.studio.renderer.shadowMap.needsUpdate = true;
    }
  }

  public setRenderPaused(paused: boolean) {
    if (this.renderPaused === paused) return;
    this.renderPaused = paused;
    if (paused) {
      this.keys.clear();
      this.joyDx = 0;
      this.joyDy = 0;
      this.pointers.clear();
      this.isDragging = false;
      this.dragStart = null;
      stopWorldWeatherAudio();
    } else if (!this.destroyed) {
      notifyReturnedToMapAudio();
      this.currentPixelRatio = this.targetMaxPixelRatio;
      this.handleResize();
      this.forceLightingRefresh();
      this.lastTime = performance.now();
      this.studio.renderer.render(this.scene, this.camera);
    }
  }

  public refreshSize() {
    if (this.destroyed) return;
    this.handleResize();
  }

  public flushCurrentPosition() {
    if (this.destroyed) return;
    this.emitMoveIfNeeded(true, true);
  }

  private findClosestStealableCar(): CarEntity3D | null {
    if (this.drivenCarId !== null) return null;
    let best: CarEntity3D | null = null;
    let bestDist = CAR_STEAL_RADIUS;
    for (const car of this.cars) {
      if (!car.mesh.visible) continue;
      const d = Math.hypot(car.x - this.playerX, car.y - this.playerY);
      if (d <= bestDist) {
        bestDist = d;
        best = car;
      }
    }
    return best;
  }

  private emitVehicleHud(force = false) {
    const driven =
      this.drivenCarId !== null ? this.cars.find((c) => c.id === this.drivenCarId) ?? null : null;
    const nearby = driven ? null : this.findClosestStealableCar();
    const speedKmh = driven
      ? Math.round((driven.currentSpeed / driven.topSpeed) * (driven.displayKmh ?? 145))
      : 0;
    const sig = `${driven?.id ?? 'none'}|${nearby?.id ?? 'none'}|${nearby?.mode ?? ''}`;
    const now = performance.now();
    if (!force && sig === this.lastVehicleSig && (!driven || now - this.lastSpeedEmitAt < 120)) {
      return;
    }
    this.lastVehicleSig = sig;
    this.lastSpeedEmitAt = now;
    this.callbacks.onVehicleStateChange?.({
      drivingCar: driven
        ? {
            id: driven.id,
            name: driven.name,
            color: driven.color,
            speedKmh,
            isOwned: Boolean(driven.isPersonal),
            personalCarId: driven.isPersonal
              ? (driven.personalCarId ?? Math.max(1, driven.id - 100000))
              : null,
          }
        : null,
      nearbyCar: nearby
        ? { id: nearby.id, name: nearby.name, color: nearby.color, isParked: nearby.mode === 'parked' }
        : null,
    });
  }

  public stealNearbyCar(): boolean {
    const car = this.findClosestStealableCar();
    if (!car) return false;

    const wasParked = car.mode === 'parked';
    this.drivenCarId = car.id;
    car.mode = 'driven';
    car.currentSpeed = 0;

    this.playerX = car.x;
    this.playerY = car.y;
    this.playerYaw = Math.atan2(Math.cos(car.headingRad), Math.sin(car.headingRad));
    this.followPlayer = true;
    if (this.selfAvatar) {
      this.selfAvatar.group.visible = true;
      this.selfAvatar.bodyPivot.visible = false;
      if (this.selfAvatar.selfRing) this.selfAvatar.selfRing.visible = false;
      this.selfAvatar.labelSlot.position.y = 2.15;
    }

    sfx.carSteal();
    const pop = createLabelSprite(wasParked ? `¡Al volante! (${car.name})` : '¡Coche robado!', {
      bg: '#B45309',
      border: '#FDE047',
      color: '#FFFFFF',
      scale: 0.024,
    });
    pop.position.set(to3DX(car.x), getTerrainHeight(car.x, car.y) + 3.6, to3DZ(car.y));
    this.popupsGroup.add(pop);
    this.popups.push({ sprite: pop, age: 0, ttl: 1.25 });

    this.emitMoveIfNeeded(true);
    this.emitVehicleHud(true);
    return true;
  }

  private isNearSeaLaunchSpot(): boolean {
    return (
      Math.hypot(this.playerX - OCEAN_PIER_TIP.x, this.playerY - OCEAN_PIER_LAND.y) < 120 ||
      Math.hypot(this.playerX - OCEAN_PIER_LAND.x, this.playerY - OCEAN_PIER_LAND.y) < 120 ||
      Math.hypot(this.playerX - SOUTH_BEACH_CLUB_SPOT.x, this.playerY - SOUTH_BEACH_CLUB_SPOT.y) < 135
    );
  }

  private emitSeaHud(force = false) {
    const def = this.ridingVesselSlug ? getSeaVesselDef(this.ridingVesselSlug) : null;
    const speedKmh = def
      ? Math.round((this.vesselSpeed / def.speed) * (def.tier * 24 + 28))
      : 0;
    const nearLaunch = this.drivenCarId === null && this.isNearSeaLaunchSpot();
    const sig = `${this.ridingVesselSlug ?? 'none'}|${nearLaunch ? 1 : 0}`;
    const now = performance.now();
    if (!force && sig === this.lastSeaHudSig && (!def || now - this.lastSeaHudAt < 120)) {
      return;
    }
    this.lastSeaHudSig = sig;
    this.lastSeaHudAt = now;
    this.callbacks.onSeaStateChange?.({
      ridingVesselSlug: def?.slug ?? null,
      ridingVesselName: def?.name ?? null,
      speedKmh,
      sharkImmune: Boolean(def?.sharkImmune),
      nearLaunchSpot: nearLaunch,
    });
  }

  public launchSeaVessel(vesselSlug: string): boolean {
    if (this.drivenCarId !== null) {
      this.exitDrivenCar();
    }
    if (this.vesselMesh) {
      this.scene.remove(this.vesselMesh);
      disposeObject3D(this.vesselMesh);
      this.vesselMesh = null;
      this.vesselWakeMesh = null;
    }

    const def = getSeaVesselDef(vesselSlug);
    const built = createSeaVesselMesh3D(def.slug, this.studio.isSoftwareGl);
    built.group.scale.setScalar(def.category === 'surf' ? 0.95 : 0.84);
    this.vesselMesh = built.group;
    this.vesselWakeMesh = built.wakeMesh;
    this.ridingVesselSlug = def.slug;
    this.vesselSpeed = 0;
    this.vesselJumpY = 0;
    this.vesselJumpVel = 0;
    this.vesselHeading = Math.PI;

    // Place in nearby open surf if not already offshore
    if (!isPointInOceanWater(this.playerX, this.playerY)) {
      if (this.playerY > 880) {
        const launchY = SOUTH_BEACH_CLUB_SPOT.y;
        this.playerX = getOceanShoreX(launchY) - 48;
        this.playerY = launchY;
      } else {
        this.playerX = OCEAN_PIER_TIP.x - 42;
        this.playerY = OCEAN_PIER_LAND.y;
      }
    }

    this.camX = this.playerX;
    this.camY = this.playerY;
    this.followPlayer = true;
    this.scene.add(this.vesselMesh);

    if (this.selfAvatar) {
      this.selfAvatar.group.visible = true;
      this.selfAvatar.bodyPivot.visible = def.category === 'surf';
      if (this.selfAvatar.selfRing) this.selfAvatar.selfRing.visible = false;
      this.selfAvatar.labelSlot.position.y = def.category === 'surf' ? 3.25 : 2.55;
    }

    sfx.tap();
    const pop = createLabelSprite(`⛵ ¡Navegando: ${def.name}!`, {
      bg: '#0C4A6E',
      border: '#38BDF8',
      color: '#FFFFFF',
      scale: 0.025,
    });
    pop.position.set(to3DX(this.playerX), 3.4, to3DZ(this.playerY));
    this.popupsGroup.add(pop);
    this.popups.push({ sprite: pop, age: 0, ttl: 1.7 });

    this.emitMoveIfNeeded(true);
    this.emitSeaHud(true);
    return true;
  }

  public dismountSeaVessel(teleportToShore = true): boolean {
    if (!this.ridingVesselSlug) return false;
    this.ridingVesselSlug = null;
    this.vesselSpeed = 0;
    this.vesselJumpY = 0;
    this.vesselJumpVel = 0;

    if (this.vesselMesh) {
      this.scene.remove(this.vesselMesh);
      disposeObject3D(this.vesselMesh);
      this.vesselMesh = null;
      this.vesselWakeMesh = null;
    }

    if (teleportToShore) {
      if (this.playerY > 920) {
        this.playerX = SOUTH_BEACH_CLUB_SPOT.x - 18;
        this.playerY = SOUTH_BEACH_CLUB_SPOT.y;
      } else {
        this.playerX = OCEAN_PIER_TIP.x + 12;
        this.playerY = OCEAN_PIER_LAND.y;
      }
      this.followPlayer = true;
      this.camX = this.playerX;
      this.camY = this.playerY;
    }

    if (this.selfAvatar) {
      this.selfAvatar.group.visible = true;
      this.selfAvatar.bodyPivot.visible = true;
      if (this.selfAvatar.selfRing) this.selfAvatar.selfRing.visible = true;
      this.selfAvatar.labelSlot.position.y = 3.18;
    }

    sfx.tap();
    this.emitMoveIfNeeded(true);
    this.emitSeaHud(true);
    return true;
  }

  public jumpSeaWave(): void {
    if (!this.ridingVesselSlug || this.vesselJumpY > 0.04) return;
    const def = getSeaVesselDef(this.ridingVesselSlug);
    this.vesselJumpVel = 6.2 * def.waveJumpPower;
    sfx.tap();
  }

  public exitDrivenCar(): boolean {
    if (this.drivenCarId === null) return false;
    const car = this.cars.find((c) => c.id === this.drivenCarId);
    this.drivenCarId = null;

    if (car) {
      car.mode = 'parked';
      car.currentSpeed = 0;
      car.mesh.rotation.x = 0;
      car.mesh.rotation.z = 0;
      car.mesh.rotation.y = -car.headingRad;

      // Place player safely beside driver door (or fallback opposite side / rear)
      const leftX = car.x - Math.sin(car.headingRad) * 20;
      const leftY = car.y + Math.cos(car.headingRad) * 20;
      const tryLeft = this.resolveCollisions(leftX, leftY, PLAYER_COLLIDER_RADIUS);
      if (!tryLeft.collided) {
        this.playerX = tryLeft.x;
        this.playerY = tryLeft.y;
      } else {
        const rightX = car.x + Math.sin(car.headingRad) * 20;
        const rightY = car.y - Math.cos(car.headingRad) * 20;
        const tryRight = this.resolveCollisions(rightX, rightY, PLAYER_COLLIDER_RADIUS);
        if (!tryRight.collided) {
          this.playerX = tryRight.x;
          this.playerY = tryRight.y;
        } else {
          const backX = car.x - Math.cos(car.headingRad) * 22;
          const backY = car.y - Math.sin(car.headingRad) * 22;
          const tryBack = this.resolveCollisions(backX, backY, PLAYER_COLLIDER_RADIUS);
          this.playerX = tryBack.x;
          this.playerY = tryBack.y;
        }
      }
    }

    if (this.selfAvatar) {
      this.selfAvatar.group.visible = true;
      this.selfAvatar.bodyPivot.visible = true;
      if (this.selfAvatar.selfRing) this.selfAvatar.selfRing.visible = true;
      this.selfAvatar.labelSlot.position.y = 3.18;
    }

    sfx.carExit();
    const pop = createLabelSprite('Bajaste del coche', {
      bg: '#1E293B',
      color: '#E2E8F0',
      scale: 0.022,
    });
    pop.position.set(to3DX(this.playerX), getTerrainHeight(this.playerX, this.playerY) + 3.4, to3DZ(this.playerY));
    this.popupsGroup.add(pop);
    this.popups.push({ sprite: pop, age: 0, ttl: 0.95 });

    this.emitMoveIfNeeded(true);
    this.emitVehicleHud(true);
    return true;
  }

  private getCarSignature(car: PlayerCarInfo): string {
    return `${car.id}|${car.paintColor}|${car.wheelStyle}|${car.rimColor}|${car.spoilerLevel}|${car.neonColor ?? ''}|${car.tintLevel}|${car.engineLevel}|${car.suspensionLevel}|${car.exhaustLevel}`;
  }

  public syncOwnedCars(cars: PlayerCarInfo[]): void {
    for (const carEntity of this.cars) {
      if (!carEntity.isPersonal) continue;
      const personalDbId = carEntity.id - 100000;
      const matched = cars.find((c) => c.id === personalDbId);
      if (!matched) continue;
      const sig = this.getCarSignature(matched);
      if (carEntity.appearanceSig === sig) continue;
      const model = CAR_MODELS_BY_SLUG.get(matched.modelSlug);
      if (!model) continue;

      const stats = computeEffectiveCarStats(model, matched);
      const nextMesh = createPremiumCar3D(matched.paintColor, {
        modelSlug: model.slug,
        style: model.style,
        wheelStyle: matched.wheelStyle,
        rimColor: matched.rimColor,
        spoilerLevel: matched.spoilerLevel,
        neonColor: matched.neonColor,
        tintLevel: matched.tintLevel,
        exhaustLevel: matched.exhaustLevel,
        suspensionLevel: matched.suspensionLevel,
      });
      nextMesh.rotation.copy(carEntity.mesh.rotation);
      nextMesh.position.copy(carEntity.mesh.position);
      this.scene.remove(carEntity.mesh);
      disposeObject3D(carEntity.mesh);
      this.scene.add(nextMesh);

      carEntity.mesh = nextMesh;
      carEntity.color = matched.paintColor;
      carEntity.name = model.name;
      carEntity.topSpeed = stats.topSpeed;
      carEntity.displayKmh = stats.displayKmh;
      carEntity.steerTurnRate = stats.steerTurnRate;
      carEntity.appearanceSig = sig;
    }
    this.emitVehicleHud(true);
  }

  public spawnPlayerCar(car: PlayerCarInfo): boolean {
    const model = CAR_MODELS_BY_SLUG.get(car.modelSlug);
    if (!model) return false;

    if (this.drivenCarId !== null) {
      this.exitDrivenCar();
    }

    // Remove previous personal spawned car so there is at most one active generated car on the street
    for (let i = this.cars.length - 1; i >= 0; i--) {
      if (this.cars[i].isPersonal) {
        this.scene.remove(this.cars[i].mesh);
        disposeObject3D(this.cars[i].mesh);
        this.cars.splice(i, 1);
      }
    }

    const offsets: [number, number][] = [
      [0, -34],
      [34, 0],
      [-34, 0],
      [0, 34],
      [42, -26],
      [-42, -26],
      [42, 26],
      [-42, 26],
    ];
    let spawnX = this.playerX;
    let spawnY = this.playerY - 34;
    let foundClean = false;
    for (const [ox, oy] of offsets) {
      const tx = Math.max(WORLD_MIN_X + 60, Math.min(WORLD_MAX_X - 60, this.playerX + ox));
      const ty = Math.max(WORLD_MIN_Y + 60, Math.min(WORLD_MAX_Y - 60, this.playerY + oy));
      const res = this.resolveCollisions(tx, ty, CAR_COLLIDER_RADIUS);
      if (!res.collided) {
        spawnX = res.x;
        spawnY = res.y;
        foundClean = true;
        break;
      }
    }
    if (!foundClean) {
      const fallback = this.resolveCollisions(spawnX, spawnY, CAR_COLLIDER_RADIUS);
      spawnX = fallback.x;
      spawnY = fallback.y;
    }

    const stats = computeEffectiveCarStats(model, car);
    const mesh = createPremiumCar3D(car.paintColor, {
      modelSlug: model.slug,
      style: model.style,
      wheelStyle: car.wheelStyle,
      rimColor: car.rimColor,
      spoilerLevel: car.spoilerLevel,
      neonColor: car.neonColor,
      tintLevel: car.tintLevel,
      exhaustLevel: car.exhaustLevel,
      suspensionLevel: car.suspensionLevel,
    });
    const headingRad = this.playerYaw;
    mesh.rotation.y = -headingRad;
    mesh.position.set(to3DX(spawnX), getCarGroundY(spawnX, spawnY), to3DZ(spawnY));
    this.scene.add(mesh);

    this.cars.push({
      id: 100000 + car.id,
      name: model.name,
      color: car.paintColor,
      x: spawnX,
      y: spawnY,
      headingRad,
      route: [],
      routeIdx: 0,
      cruiseSpeed: 0,
      topSpeed: stats.topSpeed,
      displayKmh: stats.displayKmh,
      currentSpeed: 0,
      steerTurnRate: stats.steerTurnRate,
      mode: 'parked',
      isPersonal: true,
      personalCarId: car.id,
      appearanceSig: this.getCarSignature(car),
      exhaustTimer: 0,
      blockedSec: 0,
      laneDodge: 0,
      mesh,
    });

    sfx.tap();
    this.followPlayer = true;
    this.camX = this.playerX;
    this.camY = this.playerY;

    const pop = createLabelSprite(`¡${model.name} generado!`, {
      bg: '#18181B',
      border: '#F59E0B',
      color: '#FDE68A',
      scale: 0.024,
    });
    pop.position.set(to3DX(spawnX), getTerrainHeight(spawnX, spawnY) + 3.7, to3DZ(spawnY));
    this.popupsGroup.add(pop);
    this.popups.push({ sprite: pop, age: 0, ttl: 1.4 });

    this.emitVehicleHud(true);
    return true;
  }

  public honkCar(): void {
    if (this.drivenCarId === null) return;
    const car = this.cars.find((c) => c.id === this.drivenCarId);
    if (!car) return;
    sfx.carHorn();

    const pop = createLabelSprite('¡PIII-PIII!', {
      bg: '#D97706',
      border: '#FEF08A',
      color: '#FFFFFF',
      scale: 0.022,
    });
    pop.position.set(to3DX(car.x), getTerrainHeight(car.x, car.y) + 3.3, to3DZ(car.y));
    this.popupsGroup.add(pop);
    this.popups.push({ sprite: pop, age: 0, ttl: 0.75 });

    // Nearby NPCs dodge aside from the car lane
    for (const npc of this.npcs) {
      if (!npc.isAlive) continue;
      const d = Math.hypot(npc.x - car.x, npc.y - car.y);
      if (d < 130) {
        const awayAngle = Math.atan2(npc.y - car.y, npc.x - car.x);
        npc.tx = Math.max(80, Math.min(WORLD_WIDTH - 80, npc.x + Math.cos(awayAngle) * 75));
        npc.ty = Math.max(80, Math.min(WORLD_HEIGHT - 80, npc.y + Math.sin(awayAngle) * 75));
      }
    }
  }

  private enqueueObjectTextures(root: THREE.Object3D) {
    if (this.studio.isSoftwareGl) return;
    const found = extractUniqueTexturesFromTree<THREE.Texture>([root], this.queuedTextures);
    for (let i = 0; i < found.length; i++) {
      const tex = found[i];
      if (!this.warmedTextures.has(tex)) {
        this.textureWarmupQueue.push(tex);
      }
    }
  }

  public destroy() {
    this.destroyed = true;
    this.textureWarmupQueue = [];
    this.warmedTextures.clear();
    this.queuedTextures.clear();
    this.unsubscribeGraphics?.();
    this.unsubscribeLightning?.();
    stopWorldRainAmbience();
    this.weatherSystem?.dispose();
    this.navTrail?.dispose();
    this.navTrail = null;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.swTimerId !== null) clearTimeout(this.swTimerId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleAppBlurOrHide);
    window.removeEventListener('pagehide', this.handleAppBlurOrHide);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    const dom = this.studio.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    disposeObject3D(this.scene);
    this.textures.dispose();
    this.studio.envMap.dispose();
    this.studio.renderer.dispose();
    if (dom.parentNode === this.mountEl) {
      this.mountEl.removeChild(dom);
    }
  }

  private collectNightWindowMaterials(
    root: THREE.Object3D,
    target: Array<{ mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial; weight: number; warm: boolean }>,
    seedOffset: number,
  ) {
    const seen = new Set<string>();
    const wp = new THREE.Vector3();
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mat = mesh.material;
      if (!mat || Array.isArray(mat)) return;
      if (mat.name !== 'alcala_house_window') return;
      if (seen.has(mat.uuid)) return;
      seen.add(mat.uuid);
      const std = mat as THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
      if (!('emissive' in std)) return;
      mesh.getWorldPosition(wp);
      // Deterministic hash per house location -> ~56% warmly lit, ~18% cool/soft, ~26% dark!
      const hRaw = Math.sin(wp.x * 12.9898 + wp.z * 78.233 + seedOffset * 19.31) * 43758.5453;
      const r = hRaw - Math.floor(hRaw);
      let weight = 0;
      let warm = true;
      if (r < 0.26) {
        weight = 0; // dark house
      } else if (r < 0.44) {
        weight = 0.35 + ((r - 0.26) / 0.18) * 0.45; // soft cool / TV glow
        warm = false;
      } else {
        weight = 0.55 + ((r - 0.44) / 0.56) * 0.85; // cozy warm Andalusian amber
        warm = true;
      }
      target.push({ mat: std, weight, warm });
    });
  }

  private buildAlcalaStreetlampNetwork() {
    const positions: Array<{ x: number; z: number; y: number; yaw: number }> = [];
    const minSpacing = 12.5; // ~156 map units

    const tryAdd = (x3: number, z3: number, y3: number, yaw: number) => {
      for (let i = 0; i < positions.length; i++) {
        const dx = positions[i].x - x3;
        const dz = positions[i].z - z3;
        if (dx * dx + dz * dz < minSpacing * minSpacing) return;
      }
      positions.push({ x: x3, z: z3, y: y3, yaw });
    };

    // Along Alcalá roads (skip Jerez West & undersea tunnel interior)
    for (const road of CAR_ROAD_NETWORK) {
      const pts = road.pts;
      const halfRoad = Math.max(2.6, road.widthPx * WORLD_SCALE * 0.5 + 1.05);
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        const segLen = Math.hypot(x2 - x1, y2 - y1);
        const steps = Math.max(1, Math.floor(segLen / 175));
        const dx = (x2 - x1) / Math.max(1, segLen);
        const dy = (y2 - y1) / Math.max(1, segLen);
        // Perpendicular outward vector
        const px = -dy;
        const py = dx;
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5) / steps;
          const mx = x1 + (x2 - x1) * t;
          const my = y1 + (y2 - y1) * t;
          if (mx < -1050) continue; // Jerez has its own dedicated avenue lamps
          if (isPointInUnderseaTunnelInterior(mx, my)) continue;
          if (isPointInOceanWater(mx, my) || isPointInLakeWater(mx, my)) continue;
          const side = (i + s) % 2 === 0 ? 1 : -1;
          const lx2d = mx + px * side * (halfRoad / WORLD_SCALE);
          const ly2d = my + py * side * (halfRoad / WORLD_SCALE);
          if (isPointInOceanWater(lx2d, ly2d) || isPointInLakeWater(lx2d, ly2d)) continue;
          tryAdd(to3DX(lx2d), to3DZ(ly2d), getTerrainHeight(lx2d, ly2d), Math.atan2(-px * side, -py * side));
        }
      }
    }

    // Ring the 4 main Alcalá plazas with welcoming pedestrian lanterns
    const plazas: Array<[number, number, number, number]> = [
      [1420, 263, 62, 32],
      [980, 235, 86, 46],
      [957, 634, 96, 50],
      [432, 285, 70, 38],
    ];
    for (const [cx, cy, rx, ry] of plazas) {
      for (const [sx, sy] of [
        [-1, -1], [0, -1], [1, -1],
        [-1, 1], [0, 1], [1, 1],
      ]) {
        const lx = cx + sx * rx;
        const ly = cy + sy * ry;
        tryAdd(to3DX(lx), to3DZ(ly), getTerrainHeight(lx, ly), Math.atan2(-sx, -sy));
      }
    }

    if (positions.length === 0) return;

    const group = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e252c, roughness: 0.42, metalness: 0.72 });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xcfd8e3,
      emissive: 0xffb347,
      emissiveIntensity: 0.0,
      roughness: 0.25,
    });
    const poolTex = createLampGroundPoolTexture();
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      color: 0xffc66d,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    this.alcalaLampHeadMat = headMat;
    this.alcalaLampPoolMat = poolMat;

    const count = positions.length;
    const baseMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 0.65, 8), poleMat, count);
    const poleMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.085, 3.6, 8), poleMat, count);
    const capMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.32, 0.24, 6), poleMat, count);
    const headMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.14, 0.36, 6), headMat, count);
    const poolMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(8.2, 8.2), poolMat, count);
    poolMesh.renderOrder = 2;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const p = positions[i];
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(p.x, p.y + 0.32, p.z);
      dummy.updateMatrix();
      baseMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 2.15, p.z);
      dummy.updateMatrix();
      poleMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 3.92, p.z);
      dummy.updateMatrix();
      headMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 4.2, p.z);
      dummy.updateMatrix();
      capMesh.setMatrixAt(i, dummy.matrix);

      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.position.set(p.x, p.y + 0.12, p.z);
      dummy.updateMatrix();
      poolMesh.setMatrixAt(i, dummy.matrix);

      this.lampWorldCoords.push([p.x, p.y + 3.7, p.z]);
    }
    baseMesh.instanceMatrix.needsUpdate = true;
    poleMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
    poolMesh.instanceMatrix.needsUpdate = true;

    group.add(baseMesh, poleMesh, headMesh, capMesh, poolMesh);
    freezeStaticHierarchy(group);
    this.alcalaStreetlampsGroup = group;
    this.scene.add(group);
  }

  private applyWorldDayNight(tx: number, tz: number) {
    const wl = evaluateWorldLighting(getWorldHourFloat(), this.lightingState);
    const storm = this.curStorm;
    const clouds = this.curCloudCover;
    const flash = this.curLightningFlash;

    // 1. Procedural Sky Dome Shader (zenith, mid, horizon, ground, stars, moon, Mie sunset glow, storm clouds & lightning)
    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    const u = skyMat.uniforms;
    if (u) {
      u.uSunDir.value.set(wl.sunDir.x, wl.sunDir.y, wl.sunDir.z);
      u.uMoonDir.value.set(wl.moonDir.x, wl.moonDir.y, wl.moonDir.z);
      u.uZenithColor.value.setRGB(wl.zenith.r, wl.zenith.g, wl.zenith.b);
      u.uMidSkyColor.value.setRGB(wl.midSky.r, wl.midSky.g, wl.midSky.b);
      u.uHorizonColor.value.setRGB(wl.horizon.r, wl.horizon.g, wl.horizon.b);
      u.uGroundColor.value.setRGB(wl.ground.r, wl.ground.g, wl.ground.b);
      u.uSunGlowColor.value.setRGB(wl.sunGlow.r, wl.sunGlow.g, wl.sunGlow.b);
      u.uCloudTint.value.setRGB(wl.cloudTint.r, wl.cloudTint.g, wl.cloudTint.b);
      u.uStarIntensity.value = wl.starIntensity;
      u.uMoonIntensity.value = wl.moonIntensity;
      u.uSunIntensity.value = THREE.MathUtils.clamp(wl.sunIntensity / 2.2, 0, 1.15);
      u.uTime.value = this.elapsed;
      if (u.uCloudCover) u.uCloudCover.value = clouds;
      if (u.uStormFactor) u.uStormFactor.value = storm;
      if (u.uLightningFlash) u.uLightningFlash.value = flash;
    }

    // 2. Background, Atmospheric Fog, Exposure, Hemisphere & Rim Fill (modulated smoothly by storm & lightning flash)
    const fogDim = Math.max(0.66, 1 - clouds * 0.30 - storm * 0.16);
    const flashBoost = Math.min(1.4, flash * 0.95);
    const bgR = THREE.MathUtils.clamp(wl.fog.r * fogDim + storm * 0.03 + flashBoost * 0.28, 0, 1);
    const bgG = THREE.MathUtils.clamp(wl.fog.g * fogDim + storm * 0.04 + flashBoost * 0.34, 0, 1);
    const bgB = THREE.MathUtils.clamp(wl.fog.b * fogDim + storm * 0.07 + flashBoost * 0.48, 0, 1);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setRGB(bgR, bgG, bgB);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setRGB(bgR, bgG, bgB);
      this.scene.fog.density = wl.fogDensity + this.curRain * 0.0021;
    }
    const safeExposure = wl.isNightLight ? wl.exposure : Math.max(0.96, wl.exposure);
    this.studio.renderer.toneMappingExposure = safeExposure + flashBoost * 0.16;

    const sunDim = Math.max(0.42, 1 - clouds * 0.45 - storm * 0.14);
    this.hemiLight.color.setRGB(
      wl.hemiSky.r * (1 - storm * 0.16) + flashBoost * 0.4,
      wl.hemiSky.g * (1 - storm * 0.14) + flashBoost * 0.48,
      wl.hemiSky.b * (1 - storm * 0.05) + flashBoost * 0.68,
    );
    this.hemiLight.groundColor.setRGB(wl.hemiGround.r * fogDim, wl.hemiGround.g * fogDim, wl.hemiGround.b * fogDim);
    this.hemiLight.intensity = wl.hemiIntensity * Math.max(0.82, 1 - clouds * 0.16) + flashBoost * 0.85;
    this.rimLight.color.setRGB(wl.rimColor.r + flashBoost * 0.35, wl.rimColor.g + flashBoost * 0.42, wl.rimColor.b + flashBoost * 0.62);
    this.rimLight.intensity = wl.rimIntensity * Math.max(0.8, 1 - clouds * 0.18) + flashBoost * 1.1;
    this.sunLight.color.setRGB(wl.sunColor.r, wl.sunColor.g, wl.sunColor.b);
    this.sunLight.intensity = wl.sunIntensity * sunDim + flashBoost * 0.65;

    // 3. Jerez skyscrapers, apartments, storefronts, Área Sur exterior facade & lamps (throttled when idle)
    if (flash > 0.02 || this.elapsed - this.lastJerezLightingAt > 0.5) {
      this.lastJerezLightingAt = this.elapsed;
      this.jerezApplyDayNight?.(wl);
    }

    // 4. Alcalá streetlamp heads & additive ground pools (only update when factor changes noticeably; turn on during dark storms!)
    const stormLampBoost = Math.max(wl.lampFactor, Math.min(0.85, storm * 0.85));
    if (Math.abs(stormLampBoost - this.lastAppliedLampFactor) > 0.004) {
      this.lastAppliedLampFactor = stormLampBoost;
      if (this.alcalaLampHeadMat) {
        this.alcalaLampHeadMat.emissiveIntensity = stormLampBoost * 2.4;
        this.alcalaLampHeadMat.color.copy(this._lampHeadDay).lerp(this._lampHeadNight, stormLampBoost);
      }
      if (this.alcalaLampPoolMat) {
        this.alcalaLampPoolMat.opacity = stormLampBoost * 0.44;
      }
      this.livestockApplyDayNight?.(wl, stormLampBoost);
    }
    updateSharedCarLightingMood(stormLampBoost, this.curWetness);

    // 5. Varied lived-in Alcalá house & landmark windows (skip redundant material loops when steady!)
    const wf = Math.max(wl.windowFactor, Math.min(0.65, storm * 0.55));
    if (Math.abs(wf - this.lastAppliedWindowFactor) > 0.004) {
      this.lastAppliedWindowFactor = wf;
      const applyWinArr = (arr: typeof this.alcalaStaticNightWindows) => {
        for (let i = 0; i < arr.length; i++) {
          const entry = arr[i];
          if (entry.weight <= 0 || wf <= 0.01) {
            entry.mat.emissiveIntensity = 0;
          } else {
            entry.mat.emissive.copy(entry.warm ? this._warmWinColor : this._coolWinColor);
            entry.mat.emissiveIntensity = wf * entry.weight * 1.15;
          }
        }
      };
      applyWinArr(this.alcalaStaticNightWindows);
      applyWinArr(this.alcalaPropNightWindows);
    }

    // 6. Pooled real dynamic PointLights attached to the closest active streetlamps around the camera/player
    if (this.pooledLampLights.length > 0 && this.elapsed - this.lastPoolLightUpdate >= 0.38) {
      this.lastPoolLightUpdate = this.elapsed;
      if (stormLampBoost <= 0.04) {
        for (let i = 0; i < this.pooledLampLights.length; i++) {
          this.pooledLampLights[i].intensity = 0;
        }
      } else {
        const buf = this._nearestLampBuf;
        buf.length = 0;
        const maxRangeSq = 64 * 64;
        const coords = this.lampWorldCoords;
        for (let i = 0; i < coords.length; i++) {
          const c = coords[i];
          const dx = c[0] - tx;
          const dz = c[2] - tz;
          const dSq = dx * dx + dz * dz;
          if (dSq > maxRangeSq) continue;
          buf.push({ idx: i, dSq });
        }
        buf.sort((a, b) => a.dSq - b.dSq);
        for (let i = 0; i < this.pooledLampLights.length; i++) {
          const pl = this.pooledLampLights[i];
          if (i < buf.length) {
            const c = coords[buf[i].idx];
            const fade = Math.max(0, 1 - Math.sqrt(buf[i].dSq) / 64);
            pl.position.set(c[0], c[1], c[2]);
            pl.intensity = stormLampBoost * 16 * fade;
          } else {
            pl.intensity = 0;
          }
        }
      }
    }

    return wl;
  }

  private bindEvents() {
    const dom = this.studio.renderer.domElement;
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleAppBlurOrHide);
    window.addEventListener('pagehide', this.handleAppBlurOrHide);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleAppBlurOrHide = () => {
    this.keys.clear();
    this.joyDx = 0;
    this.joyDy = 0;
    this.pointers.clear();
    this.isDragging = false;
    this.dragStart = null;
    if (!this.destroyed) {
      this.stopPlayerInPlace();
      this.emitMoveIfNeeded(true, true);
    }
    stopWorldWeatherAudio();
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.handleAppBlurOrHide();
      return;
    }
    if (this.destroyed || this.renderPaused) return;
    this.lastTime = performance.now();
    this.currentPixelRatio = this.targetMaxPixelRatio;
    this.handleResize();
    this.forceLightingRefresh();
    notifyReturnedToMapAudio();
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleContextRestored = () => {
    if (this.destroyed) return;
    this.lastTime = performance.now();
    this.currentPixelRatio = this.targetMaxPixelRatio;
    this.handleResize();
    this.forceLightingRefresh();
    this.studio.renderer.render(this.scene, this.camera);
  };

  private handleResize = () => {
    const rect = this.mountEl.getBoundingClientRect();
    const rawW = rect.width || window.innerWidth;
    const rawH = rect.height || window.innerHeight;
    if (rawW < 120 || rawH < 120) return;
    this.width = Math.max(300, Math.round(rawW));
    this.height = Math.max(300, Math.round(rawH));
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.studio.renderer.setPixelRatio(this.currentPixelRatio);
    this.studio.renderer.setSize(this.width, this.height, false);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.inputPaused) return;
    if (
      document.activeElement?.tagName === 'INPUT' ||
      document.activeElement?.tagName === 'TEXTAREA'
    ) {
      return;
    }
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      this.keys.add(k);
      this.followPlayer = true;
    } else if (k === ' ' && this.ridingVesselSlug) {
      e.preventDefault();
      this.jumpSeaWave();
    } else if (k === 'q') {
      this.rotateCamera(-Math.PI / 8);
    } else if (k === 'r') {
      this.rotateCamera(Math.PI / 8);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private onPointerDown = (e: PointerEvent) => {
    const dom = this.studio.renderer.domElement;
    dom.setPointerCapture(e.pointerId);
    const rect = dom.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.pointers.set(e.pointerId, { x, y });

    if (this.pointers.size === 1) {
      this.dragStart = { x, y, camX: this.camX, camY: this.camY };
      this.isDragging = true;
      this.dragMovedDist = 0;
    } else if (this.pointers.size === 2) {
      const pts = [...this.pointers.values()];
      this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.pinchStartZoom = this.targetZoom;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    const rect = this.studio.renderer.domElement.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.pointers.set(e.pointerId, { x, y });

    if (this.pointers.size === 2) {
      const pts = [...this.pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.pinchStartDist > 0) {
        this.targetZoom = Math.max(
          this.minZoom,
          Math.min(this.maxZoom, this.pinchStartZoom * (dist / this.pinchStartDist)),
        );
      }
      this.dragMovedDist = 999;
      return;
    }

    if (this.isDragging && this.dragStart) {
      const dx = x - this.dragStart.x;
      const dy = y - this.dragStart.y;
      this.dragMovedDist = Math.hypot(dx, dy);
      if (this.dragMovedDist > 6) {
        this.followPlayer = false;
        this.livestockFocusCoords = null;
        this.trackedLivestockRig = null;
        // Project screen drag onto ground plane respecting current camYaw
        const panScale = 0.85 / this.zoom;
        const cosY = Math.cos(this.camYaw);
        const sinY = Math.sin(this.camYaw);
        const worldDx = -(dx * cosY - dy * sinY) * panScale;
        const worldDy = -(dx * sinY + dy * cosY) * panScale;
        this.camX = this.clampCamX(this.dragStart.camX + worldDx);
        this.camY = this.clampCamY(this.dragStart.camY + worldDy);
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const rect = this.studio.renderer.domElement.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    this.pointers.delete(e.pointerId);

    if (this.pointers.size === 0 && this.dragMovedDist < 10) {
      this.handleTap(sx, sy);
    }
    if (this.pointers.size === 0) {
      this.isDragging = false;
      this.dragStart = null;
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    this.adjustZoom(delta);
  };

  private handleTap(sx: number, sy: number) {
    _ndc.x = (sx / this.width) * 2 - 1;
    _ndc.y = -(sy / this.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    const hits = _raycaster.intersectObjects(this.clickables, false);
    if (hits.length === 0) return;

    // Prioritize chests, livestock facilities/animals, fairground, lake, cabin and portal if overlapping with buildings
    const order = [
      'livestock_facility',
      'livestock_animal',
      'clanChest',
      'platformer',
      'fairground',
      'lake',
      'hunting_cabin',
      'hunting_forest',
      'pine_temple',
      'lost_forest',
      'backdooms',
      'chest',
      'property',
      'landmark',
    ];
    hits.sort((a, b) => {
      const ia = order.indexOf(String(a.object.userData?.kind ?? ''));
      const ib = order.indexOf(String(b.object.userData?.kind ?? ''));
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const data = hits[0].object.userData;
    if (data.kind === 'livestock_facility' && data.property && data.sector && data.facilityId) {
      const sec = data.sector as 'vacas' | 'gallinero' | 'cerdos' | 'ovino' | 'tractor';
      const facId = data.facilityId as 'establo' | 'gallinero' | 'porqueriza' | 'ovino' | 'almacen';
      this.focusLivestockSector(data.property, sec);
      if (this.callbacks.onSelectLivestockFacility) {
        this.callbacks.onSelectLivestockFacility(data.property, sec, facId);
      } else {
        this.callbacks.onSelectProperty(data.property);
      }
    } else if (data.kind === 'livestock_animal' && data.property && data.speciesId) {
      const spId = data.speciesId as LivestockSpeciesId;
      const sectorMap: Record<LivestockSpeciesId, 'vacas' | 'gallinero' | 'cerdos' | 'ovino' | 'cabras'> = {
        vaca: 'vacas',
        gallina: 'gallinero',
        cerdo: 'cerdos',
        oveja: 'ovino',
        cabra: 'cabras',
      };
      this.focusLivestockSector(data.property, sectorMap[spId]);
      if (this.callbacks.onSelectLivestockAnimal) {
        this.callbacks.onSelectLivestockAnimal(data.property, spId);
      } else {
        this.callbacks.onSelectProperty(data.property);
      }
    } else if (data.kind === 'clanChest' && data.clanChest) {
      this.callbacks.onSelectClanChest(data.clanChest);
    } else if (data.kind === 'platformer') {
      this.callbacks.onOpenPlatformer();
    } else if (data.kind === 'fairground') {
      this.callbacks.onOpenFairground?.();
    } else if (data.kind === 'lake') {
      const near = this.drivenCarId === null && isNearFishingSpot(this.playerX, this.playerY);
      this.callbacks.onOpenFishing?.(near);
    } else if (data.kind === 'hunting_cabin' || data.kind === 'hunting_forest') {
      const near = this.drivenCarId === null && isNearHuntingSpot(this.playerX, this.playerY);
      this.callbacks.onOpenHunting?.(near);
    } else if (data.kind === 'pine_temple') {
      this.callbacks.onOpenPineTemple?.();
    } else if (data.kind === 'lost_forest') {
      this.callbacks.onOpenLostForest?.();
    } else if (data.kind === 'backdooms') {
      this.callbacks.onOpenBackdooms?.();
    } else if (data.kind === 'chest' && data.chest) {
      this.callbacks.onSelectChest(data.chest);
    } else if (data.kind === 'property' && data.property) {
      this.callbacks.onSelectProperty(data.property);
    } else if (data.kind === 'landmark' && data.landmark) {
      if (data.landmark.id === 'jerez-musica') {
        const near =
          this.drivenCarId === null &&
          Math.hypot(this.playerX - MUSIC_VENUE_SPOT.x, this.playerY - MUSIC_VENUE_SPOT.y) <= MUSIC_VENUE_RADIUS;
        this.callbacks.onOpenMusicVenue?.(near);
      } else if (data.landmark.id === 'jerez-area-sur') {
        this.callbacks.onOpenAreaSur?.();
      } else {
        this.callbacks.onSelectLandmark(data.landmark);
      }
    }
  }

  private clampCamX(cx: number) {
    return Math.max(WORLD_MIN_X + 120, Math.min(WORLD_MAX_X - 120, cx));
  }

  private clampCamY(cy: number) {
    return Math.max(WORLD_MIN_Y + 120, Math.min(WORLD_MAX_Y - 120, cy));
  }

  private detectZone(x: number, y: number): ZoneId {
    if (x < -1400 && y >= 1860) return 'ganaderia';
    if (x >= 1180 && y < 380) return 'los-larios';
    if (x >= 720 && x < 1180 && y < 350) return 'blancaazul';
    if (x < 680 && y < 380) return 'plaza-alta';
    if (x >= 680 && x < 1200 && y >= 1030) return 'el-prado';
    if (x < 720 && y >= 720) return 'zona-natural';
    if (x >= 1520 && y >= 420 && y < 860) return 'feria';
    if (x >= 1060 && y >= 860) return 'afueras';
    if (x >= 1090 && y < 860) return 'zona-comercial';
    if (x < 850 && y >= 380 && y < 720) return 'casco-historico';
    return 'alameda';
  }

  private emitMoveIfNeeded(force = false, saveNow = false) {
    const zone = this.detectZone(this.playerX, this.playerY);
    const zoneChanged = zone !== this.currentZone;
    this.currentZone = zone;
    const now = performance.now();
    if (force || zoneChanged || now - this.lastEmitAt > 50) {
      this.lastEmitAt = now;
      const drivenCar =
        this.drivenCarId !== null ? this.cars.find((c) => c.id === this.drivenCarId) ?? null : null;
      this.callbacks.onPlayerMove(
        Math.round(this.playerX * 10) / 10,
        Math.round(this.playerY * 10) / 10,
        zone,
        {
          yaw: Math.round(this.playerYaw * 1000) / 1000,
          carId: drivenCar ? drivenCar.id : null,
          carColor: drivenCar ? drivenCar.color : null,
          carName: drivenCar ? drivenCar.name : null,
          carHeading: drivenCar ? Math.round(drivenCar.headingRad * 1000) / 1000 : undefined,
          vesselSlug: drivenCar ? null : this.ridingVesselSlug,
          vesselHeading:
            !drivenCar && this.ridingVesselSlug
              ? Math.round(this.vesselHeading * 1000) / 1000
              : undefined,
          ...(saveNow ? { saveNow: true } : {}),
        },
      );
    }
  }

  private spawnWalkPopup() {
    const spr = createLabelSprite('+1 GZC', {
      bg: 'rgba(28, 25, 23, 0.85)',
      border: '#FCD34D',
      color: '#FDE047',
      scale: 0.02,
    });
    spr.position.set(
      to3DX(this.playerX),
      getTerrainHeight(this.playerX, this.playerY) + 3.8,
      to3DZ(this.playerY),
    );
    this.popupsGroup.add(spr);
    this.popups.push({ sprite: spr, age: 0, ttl: 1.15 });
  }

  private update(dt: number) {
    this.elapsed += dt;

    // Progressively pre-upload Jerez & hidden-sector GPU textures while playing in Alcalá
    if (!this.studio.isSoftwareGl && this.frameCounter > 2 && this.textureWarmupQueue.length > 0) {
      const maxCount = this.isMobileDevice ? 2 : 4;
      const maxMs = this.isMobileDevice ? 2.5 : 4.0;
      drainWarmupQueueBatch(
        this.textureWarmupQueue,
        this.warmedTextures,
        (tex) => {
          this.studio.renderer.initTexture(tex);
        },
        maxCount,
        maxMs,
      );
    }

    // Player movement relative to current camera yaw
    let sx = this.inputPaused ? 0 : this.joyDx;
    let sy = this.inputPaused ? 0 : this.joyDy;
    if (!this.inputPaused) {
      if (this.keys.has('w') || this.keys.has('arrowup')) sy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) sy += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) sx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) sx += 1;
    }

    const mag = Math.hypot(sx, sy);
    const moving = mag > 0.05;
    const drivenCar =
      this.drivenCarId !== null ? this.cars.find((c) => c.id === this.drivenCarId) ?? null : null;

    if (drivenCar) {
      // High-speed car steering & acceleration physics relative to camera yaw
      let throttleX = 0;
      let throttleY = 0;
      if (moving) {
        const cosY = Math.cos(this.camYaw);
        const sinY = Math.sin(this.camYaw);
        const mx = sx * cosY + sy * sinY;
        const my = -sx * sinY + sy * cosY;
        throttleX = mx / Math.max(1, mag);
        throttleY = my / Math.max(1, mag);

        const targetHeading = Math.atan2(throttleY, throttleX);
        const angleDiff = Math.atan2(
          Math.sin(targetHeading - drivenCar.headingRad),
          Math.cos(targetHeading - drivenCar.headingRad),
        );
        const maxTurn = drivenCar.steerTurnRate * dt;
        const deltaTurn = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        drivenCar.headingRad += deltaTurn;

        const targetSpeed = drivenCar.topSpeed * Math.min(1, mag);
        drivenCar.currentSpeed = THREE.MathUtils.lerp(
          drivenCar.currentSpeed,
          targetSpeed,
          Math.min(1, dt * 4.8),
        );

        // Visual body roll during sharp turns
        const rollTarget = Math.max(-0.13, Math.min(0.13, angleDiff * 0.22));
        drivenCar.mesh.rotation.z = THREE.MathUtils.lerp(
          drivenCar.mesh.rotation.z,
          rollTarget,
          Math.min(1, dt * 10),
        );
        drivenCar.mesh.rotation.x = THREE.MathUtils.lerp(
          drivenCar.mesh.rotation.x,
          -0.025,
          Math.min(1, dt * 8),
        );
      } else {
        drivenCar.currentSpeed = Math.max(0, drivenCar.currentSpeed - 640 * dt);
        drivenCar.mesh.rotation.z = THREE.MathUtils.lerp(
          drivenCar.mesh.rotation.z,
          0,
          Math.min(1, dt * 10),
        );
        drivenCar.mesh.rotation.x = THREE.MathUtils.lerp(
          drivenCar.mesh.rotation.x,
          0,
          Math.min(1, dt * 8),
        );
      }

      if (drivenCar.currentSpeed > 2) {
        const vx = Math.cos(drivenCar.headingRad) * drivenCar.currentSpeed;
        const vy = Math.sin(drivenCar.headingRad) * drivenCar.currentSpeed;
        const nextX = drivenCar.x + vx * dt;
        const nextY = drivenCar.y + vy * dt;

        const resolved = this.resolveCollisions(nextX, nextY, CAR_COLLIDER_RADIUS);
        if (resolved.collided) {
          // Try smooth axis sliding along buildings/barriers so driving stays fluid
          const resX = this.resolveCollisions(nextX, drivenCar.y, CAR_COLLIDER_RADIUS);
          const resY = this.resolveCollisions(drivenCar.x, nextY, CAR_COLLIDER_RADIUS);
          const gainX = Math.hypot(resX.x - drivenCar.x, resX.y - drivenCar.y);
          const gainY = Math.hypot(resY.x - drivenCar.x, resY.y - drivenCar.y);
          if (gainX >= gainY && gainX > 0.1) {
            drivenCar.x = resX.x;
            drivenCar.y = resX.y;
          } else if (gainY > 0.1) {
            drivenCar.x = resY.x;
            drivenCar.y = resY.y;
          } else {
            drivenCar.x = resolved.x;
            drivenCar.y = resolved.y;
          }
          drivenCar.currentSpeed *= 0.84;
        } else {
          drivenCar.x = resolved.x;
          drivenCar.y = resolved.y;
        }

        // Lightweight exhaust smoke puff when speeding (pooled, zero PointLight/recompiles)
        drivenCar.exhaustTimer += dt;
        if (drivenCar.currentSpeed > 180 && drivenCar.exhaustTimer >= 0.11) {
          drivenCar.exhaustTimer = 0;
          const tailX = drivenCar.x - Math.cos(drivenCar.headingRad) * 16;
          const tailY = drivenCar.y - Math.sin(drivenCar.headingRad) * 16;
          this.spawnExhaustPuff(tailX, tailY, getTerrainHeight(tailX, tailY) + 0.35, 0.38);
        }

        // High-speed NPC impact / atropello check
        if (drivenCar.currentSpeed > 130) {
          const nowMs = performance.now();
          for (const npc of this.npcs) {
            if (!npc.isAlive) continue;
            const lastHit = this.npcHitCooldowns.get(npc.id) ?? 0;
            if (nowMs - lastHit < 450) continue;
            const dist = Math.hypot(npc.x - drivenCar.x, npc.y - drivenCar.y);
            if (dist < 18) {
              this.npcHitCooldowns.set(npc.id, nowMs);
              const knockAngle = Math.atan2(npc.y - drivenCar.y, npc.x - drivenCar.x);
              const pushed = this.resolveCollisions(
                npc.x + Math.cos(knockAngle) * 28,
                npc.y + Math.sin(knockAngle) * 28,
                6.5,
              );
              npc.x = pushed.x;
              npc.y = pushed.y;
              const carDmg = 30;
              npc.hp -= carDmg;
              npc.isAggro = true;
              npc.shootTimer = 0.45;
              npc.tx = this.playerX;
              npc.ty = this.playerY;

              sfx.carBump();
              this.spawnMuzzleFlash(
                npc.x,
                npc.y,
                getTerrainHeight(npc.x, npc.y) + 1.2,
                knockAngle,
                1.1,
                true,
              );
              const hitSpr = createLabelSprite(`¡Atropello! -${carDmg}`, {
                bg: '#991B1B',
                color: '#FEF08A',
                scale: 0.022,
              });
              hitSpr.position.set(to3DX(npc.x), getTerrainHeight(npc.x, npc.y) + 3.4, to3DZ(npc.y));
              this.popupsGroup.add(hitSpr);
              this.popups.push({ sprite: hitSpr, age: 0, ttl: 0.85 });

              if (npc.hp <= 0) {
                npc.isAlive = false;
                npc.isAggro = false;
                npc.speed = npc.baseSpeed;
                npc.rig.group.visible = false;
                npc.respawnTimer = 9 + Math.random() * 6;
                const deadSpr = createLabelSprite(`¡Eliminado! +${COMBAT_KILL_REWARD_GZC} GZC`, {
                  bg: '#1E293B',
                  color: '#38BDF8',
                  scale: 0.024,
                });
                deadSpr.position.set(
                  to3DX(npc.x),
                  getTerrainHeight(npc.x, npc.y) + 3.8,
                  to3DZ(npc.y),
                );
                this.popupsGroup.add(deadSpr);
                this.popups.push({ sprite: deadSpr, age: 0, ttl: 1.2 });
                this.callbacks.onNpcKilled?.('car');
              }
            }
          }

          // Check PvP collision with remote players when speeding in car
          for (const entry of this.remoteAvatars.values()) {
            if (this.myUid && entry.uid === this.myUid) continue;
            const lastHit = this.remoteCarCooldowns.get(entry.uid) ?? 0;
            if (nowMs - lastHit < 550) continue;
            const hitRadius = entry.carId !== null ? 26 : 21;
            const dist = Math.hypot(entry.curX - drivenCar.x, entry.curY - drivenCar.y);
            if (dist < hitRadius) {
              this.remoteCarCooldowns.set(entry.uid, nowMs);
              if (isProtectedMoneyActivity(entry.activity)) {
                this.applyProtectedHitEvent({
                  targetUid: entry.uid,
                  targetName: entry.nickname,
                  activity: entry.activity,
                  message: ACTIVITY_PROTECTION_MESSAGE,
                });
                continue;
              }
              sfx.carBump();
              const knockAngle = Math.atan2(entry.curY - drivenCar.y, entry.curX - drivenCar.x);
              this.spawnMuzzleFlash(
                entry.curX,
                entry.curY,
                getTerrainHeight(entry.curX, entry.curY) + 1.2,
                knockAngle,
                1.15,
                true,
              );
              this.callbacks.onLocalHitPlayer?.({
                targetUid: entry.uid,
                weaponType: 'car',
              });
            }
          }
        }

        this.walkAccumSec += dt * 1.4;
        if (this.walkAccumSec >= 1.0) {
          this.walkAccumSec -= 1.0;
          this.spawnWalkPopup();
          this.callbacks.onWalkSecond();
        }
      }

      drivenCar.mesh.rotation.y = -drivenCar.headingRad;
      const inTunnelCar = isPointInUnderseaTunnelCorridor(drivenCar.x, drivenCar.y, 2);
      const slopeAngle = inTunnelCar
        ? getUnderseaTunnelSlopeAngle(drivenCar.x) * Math.cos(drivenCar.headingRad)
        : 0;
      drivenCar.mesh.rotation.z = THREE.MathUtils.lerp(drivenCar.mesh.rotation.z, slopeAngle, Math.min(1, dt * 10));
      const drivenCarY = getCarGroundY(drivenCar.x, drivenCar.y);
      drivenCar.mesh.position.set(to3DX(drivenCar.x), drivenCarY, to3DZ(drivenCar.y));
      const drivenWheels = drivenCar.mesh.userData.wheels as THREE.Object3D[] | undefined;
      if (drivenWheels && drivenCar.currentSpeed > 1) {
        const spinDelta = -(drivenCar.currentSpeed * WORLD_SCALE * dt) / 0.25;
        for (let wi = 0; wi < drivenWheels.length; wi++) {
          drivenWheels[wi].rotation.z += spinDelta;
        }
      }
      this.playerX = drivenCar.x;
      this.playerY = drivenCar.y;
      this.playerYaw = Math.atan2(Math.cos(drivenCar.headingRad), Math.sin(drivenCar.headingRad));
      if (moving || drivenCar.currentSpeed > 2) {
        this.emitMoveIfNeeded(false);
      }
      if (this.selfAvatar) {
        this.selfAvatar.group.visible = true;
        this.selfAvatar.bodyPivot.visible = false;
        if (this.selfAvatar.selfRing) this.selfAvatar.selfRing.visible = false;
        this.selfAvatar.labelSlot.position.y = 2.15;
        this.selfAvatar.group.position.set(
          to3DX(this.playerX),
          drivenCarY,
          to3DZ(this.playerY),
        );
      }
    } else if (this.ridingVesselSlug && this.vesselMesh) {
      const def = getSeaVesselDef(this.ridingVesselSlug);
      if (moving) {
        const cosY = Math.cos(this.camYaw);
        const sinY = Math.sin(this.camYaw);
        const mx = sx * cosY + sy * sinY;
        const my = -sx * sinY + sy * cosY;
        const targetHeading = Math.atan2(my, mx);
        const angleDiff = Math.atan2(
          Math.sin(targetHeading - this.vesselHeading),
          Math.cos(targetHeading - this.vesselHeading),
        );
        const maxTurn = def.turnRate * dt;
        this.vesselHeading += Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        this.vesselSpeed = THREE.MathUtils.lerp(this.vesselSpeed, def.speed * Math.min(1, mag), Math.min(1, dt * 4.5));
        this.vesselMesh.rotation.z = THREE.MathUtils.lerp(
          this.vesselMesh.rotation.z,
          Math.max(-0.26, Math.min(0.26, angleDiff * 0.38)),
          Math.min(1, dt * 9),
        );
      } else {
        this.vesselSpeed = Math.max(0, this.vesselSpeed - 340 * dt);
        this.vesselMesh.rotation.z = THREE.MathUtils.lerp(this.vesselMesh.rotation.z, 0, Math.min(1, dt * 7));
      }

      if (this.vesselJumpY > 0 || this.vesselJumpVel !== 0) {
        this.vesselJumpVel -= 18 * dt;
        this.vesselJumpY += this.vesselJumpVel * dt;
        if (this.vesselJumpY <= 0) {
          this.vesselJumpY = 0;
          this.vesselJumpVel = 0;
        }
      }

      if (this.vesselSpeed > 2) {
        const nextX = Math.max(WORLD_MIN_X + 55, this.playerX + Math.cos(this.vesselHeading) * this.vesselSpeed * dt);
        const nextY = Math.max(
          WORLD_MIN_Y + 60,
          Math.min(WORLD_MAX_Y - 60, this.playerY + Math.sin(this.vesselHeading) * this.vesselSpeed * dt),
        );
        const minOceanX = getWestOceanShoreX(nextY) + 18;
        const maxOceanX = getOceanShoreX(nextY) - 18;
        this.playerX = Math.max(minOceanX, Math.min(maxOceanX, nextX));
        this.playerY = nextY;
        this.playerYaw = Math.atan2(Math.cos(this.vesselHeading), Math.sin(this.vesselHeading));
        this.emitMoveIfNeeded(false);
        this.walkAccumSec += dt * 1.2;
        if (this.walkAccumSec >= 1.0) {
          this.walkAccumSec -= 1.0;
          this.spawnWalkPopup();
          this.callbacks.onWalkSecond();
        }
      }

      const wx = to3DX(this.playerX);
      const wz = to3DZ(this.playerY);
      const waterY = getOceanWaveHeight(wx, wz, this.elapsed);
      this.vesselMesh.position.set(wx, waterY - 0.04 + this.vesselJumpY, wz);
      this.vesselMesh.rotation.y = -this.vesselHeading + Math.PI / 2;
      this.vesselMesh.rotation.x =
        this.vesselJumpY > 0.05
          ? -Math.min(0.32, this.vesselJumpVel * 0.045)
          : (this.vesselSpeed > 20 ? -0.07 : 0) + Math.sin(this.elapsed * 2.1) * 0.035;
      if (this.vesselWakeMesh) {
        this.vesselWakeMesh.visible = this.vesselSpeed > 18 && this.vesselJumpY < 0.22;
        const wMat = this.vesselWakeMesh.material as THREE.MeshBasicMaterial;
        wMat.opacity = 0.2 + Math.min(0.55, (this.vesselSpeed / def.speed) * 0.55);
      }

      if (this.selfAvatar) {
        this.selfAvatar.group.visible = true;
        this.selfAvatar.bodyPivot.visible = def.category === 'surf';
        if (this.selfAvatar.selfRing) this.selfAvatar.selfRing.visible = false;
        this.selfAvatar.labelSlot.position.y = def.category === 'surf' ? 3.25 : 2.55;
        this.selfAvatar.group.position.set(wx, waterY + (def.category === 'surf' ? 0.1 : 0.14) + this.vesselJumpY, wz);
        if (def.category === 'surf') {
          const carveAmt = moving ? Math.max(-1, Math.min(1, sx * 0.9)) : 0;
          this.selfAvatar.animateSurf(this.elapsed, carveAmt, this.playerYaw, this.vesselJumpY > 0.14);
        }
      }
      this.wasInOcean = true;
    } else {
      const onOceanPier = isPointOnOceanPier(this.playerX, this.playerY, 16);
      const inOceanWater = !onOceanPier && isPointInOceanWater(this.playerX, this.playerY);
      if (inOceanWater && !this.wasInOcean && !this.oceanWarnShown) {
        this.oceanWarnShown = true;
        const warnSpr = createLabelSprite('🦈 ¡Nadando! Cuidado con el tiburón', {
          bg: '#0C4A6E',
          border: '#38BDF8',
          color: '#FFFFFF',
          scale: 0.023,
        });
        warnSpr.position.set(to3DX(this.playerX), 2.8, to3DZ(this.playerY));
        this.popupsGroup.add(warnSpr);
        this.popups.push({ sprite: warnSpr, age: 0, ttl: 2.2 });
      }
      this.wasInOcean = inOceanWater;

      if (moving) {
        const cosY = Math.cos(this.camYaw);
        const sinY = Math.sin(this.camYaw);
        const mx = sx * cosY + sy * sinY;
        const my = -sx * sinY + sy * cosY;
        const speed = inOceanWater ? 138 : 185;
        const nx = mx / Math.max(1, mag);
        const ny = my / Math.max(1, mag);
        const targetX = this.playerX + nx * speed * dt;
        const targetY = this.playerY + ny * speed * dt;
        const resolved = this.resolveCollisions(targetX, targetY, PLAYER_COLLIDER_RADIUS);
        this.playerX = resolved.x;
        this.playerY = resolved.y;
        this.playerYaw = Math.atan2(nx, ny);
        if (this.livestockFocusCoords || this.trackedLivestockRig) {
          this.followPlayer = true;
          this.livestockFocusCoords = null;
          this.trackedLivestockRig = null;
        }
        this.emitMoveIfNeeded(false);

        this.walkAccumSec += dt;
        if (this.walkAccumSec >= 1.0) {
          this.walkAccumSec -= 1.0;
          this.spawnWalkPopup();
          this.callbacks.onWalkSecond();
        }
      }

      if (this.selfAvatar) {
        const postOceanPier = isPointOnOceanPier(this.playerX, this.playerY, 16);
        const postInOcean = !postOceanPier && isPointInOceanWater(this.playerX, this.playerY);
        this.selfAvatar.group.visible = true;
        this.selfAvatar.bodyPivot.visible = true;
        if (this.selfAvatar.selfRing) this.selfAvatar.selfRing.visible = !postInOcean;
        this.selfAvatar.labelSlot.position.y = postInOcean ? 2.55 : 3.18;

        let groundY: number;
        if (isPointInUnderseaTunnelCorridor(this.playerX, this.playerY, 2)) {
          groundY = getUnderseaTunnelRoadY(this.playerX) + 0.04;
        } else if (
          this.playerX >= -1290 &&
          this.playerX <= UNDERSEA_TUNNEL.westRampEndX + 2 &&
          Math.abs(this.playerY - UNDERSEA_TUNNEL.y) <= 58
        ) {
          groundY = UNDERSEA_TUNNEL.surfaceY + 0.04;
        } else if (isPointOnLakePier(this.playerX, this.playerY, 16)) {
          groundY = Math.max(0.46, getTerrainHeight(this.playerX, this.playerY));
        } else if (postOceanPier) {
          groundY = Math.max(0.68, getTerrainHeight(this.playerX, this.playerY));
        } else if (postInOcean) {
          const waveY = getOceanWaveHeight(to3DX(this.playerX), to3DZ(this.playerY), this.elapsed);
          groundY = Math.max(getTerrainHeight(this.playerX, this.playerY), waveY - 1.15);
        } else {
          groundY = getTerrainHeight(this.playerX, this.playerY);
        }

        this.selfAvatar.group.position.set(
          to3DX(this.playerX),
          groundY,
          to3DZ(this.playerY),
        );
        if (this.awakeningTime > 0) {
          this.selfEmote = null;
          this.selfAvatar.animateAwakening(4.5 - this.awakeningTime);
        } else if (postInOcean) {
          this.selfEmote = null;
          this.selfAvatar.animateSwim(this.elapsed, moving, this.playerYaw);
        } else if (moving) {
          this.selfEmote = null;
          this.selfAvatar.animateWalk(this.elapsed, moving, this.playerYaw);
        } else if (this.selfEmote && this.elapsed < this.selfEmoteExpiresAt) {
          this.selfAvatar.animateEmote(
            this.selfEmote,
            this.elapsed - this.selfEmoteStartedAt,
            this.playerYaw,
          );
        } else {
          this.selfEmote = null;
          this.selfAvatar.animateWalk(this.elapsed, false, this.playerYaw);
        }
      }
    }

    // Smooth 60fps remote player interpolation, walk/swim cycles, driven cars & sea vessels
    const remotelyDrivenCarIds = new Set<number>();
    for (const entry of this.remoteAvatars.values()) {
      const prevX = entry.curX;
      const prevY = entry.curY;
      entry.curX = THREE.MathUtils.damp(entry.curX, entry.targetX, 15, dt);
      entry.curY = THREE.MathUtils.damp(entry.curY, entry.targetY, 15, dt);
      const yawDiff = Math.atan2(
        Math.sin(entry.targetYaw - entry.curYaw),
        Math.cos(entry.targetYaw - entry.curYaw),
      );
      entry.curYaw += yawDiff * Math.min(1, 14 * dt);

      const movedDist = Math.hypot(entry.curX - prevX, entry.curY - prevY);
      const speedPerSec = dt > 0 ? movedDist / dt : 0;
      const isMoving = speedPerSec > 8;
      const inCar = entry.carId !== null && entry.carMesh !== null;
      const inVessel = !inCar && entry.vesselSlug !== null && entry.vesselMesh !== null;
      const vesselDef = inVessel && entry.vesselSlug ? getSeaVesselDef(entry.vesselSlug) : null;
      const rpOnPier =
        !inCar &&
        !inVessel &&
        (isPointOnLakePier(entry.curX, entry.curY, 16) || isPointOnOceanPier(entry.curX, entry.curY, 16));
      const rpInOcean = !inCar && !inVessel && !rpOnPier && isPointInOceanWater(entry.curX, entry.curY);
      const oceanWaveY = getOceanWaveHeight(to3DX(entry.curX), to3DZ(entry.curY), this.elapsed);
      const rpInTunnel = isPointInUnderseaTunnelCorridor(entry.curX, entry.curY, 2);
      const rpOnWestPlaza =
        !rpInTunnel &&
        entry.curX >= -1290 &&
        entry.curX <= UNDERSEA_TUNNEL.westRampEndX + 2 &&
        Math.abs(entry.curY - UNDERSEA_TUNNEL.y) <= 58;
      const terrainY = rpInTunnel
        ? getUnderseaTunnelRoadY(entry.curX) + 0.04
        : rpOnWestPlaza
          ? UNDERSEA_TUNNEL.surfaceY + 0.04
          : inVessel
            ? oceanWaveY + 0.14
            : rpInOcean
              ? Math.max(getTerrainHeight(entry.curX, entry.curY), oceanWaveY - 1.15)
              : rpOnPier
                ? Math.max(0.55, getTerrainHeight(entry.curX, entry.curY))
                : getTerrainHeight(entry.curX, entry.curY);

      entry.rig.group.position.set(to3DX(entry.curX), terrainY, to3DZ(entry.curY));
      entry.rig.bodyPivot.visible = !inCar && (!inVessel || vesselDef?.category === 'surf');
      if (entry.rig.selfRing) entry.rig.selfRing.visible = false;
      entry.rig.labelSlot.position.y = inCar
        ? 2.15
        : inVessel
          ? vesselDef?.category === 'surf'
            ? 3.25
            : 2.55
          : rpInOcean
            ? 2.55
            : 3.18;

      if (inCar && entry.carMesh && entry.carId !== null) {
        remotelyDrivenCarIds.add(entry.carId);
        const headDiff = Math.atan2(
          Math.sin(entry.targetCarHeading - entry.carHeading),
          Math.cos(entry.targetCarHeading - entry.carHeading),
        );
        entry.carHeading += headDiff * Math.min(1, 14 * dt);
        const rpCarY = getCarGroundY(entry.curX, entry.curY);
        entry.carMesh.position.set(to3DX(entry.curX), rpCarY, to3DZ(entry.curY));
        entry.carMesh.rotation.y = -entry.carHeading;
        const rpSlope = rpInTunnel
          ? getUnderseaTunnelSlopeAngle(entry.curX) * Math.cos(entry.carHeading)
          : 0;
        entry.carMesh.rotation.z = rpInTunnel
          ? rpSlope
          : Math.max(-0.12, Math.min(0.12, headDiff * 0.25));
        entry.carMesh.rotation.x = isMoving ? -0.02 : 0;
      } else if (inVessel && entry.vesselMesh) {
        const vDiff = Math.atan2(
          Math.sin(entry.targetVesselHeading - entry.vesselHeading),
          Math.cos(entry.targetVesselHeading - entry.vesselHeading),
        );
        entry.vesselHeading += vDiff * Math.min(1, 14 * dt);
        entry.vesselMesh.position.set(to3DX(entry.curX), oceanWaveY - 0.04, to3DZ(entry.curY));
        entry.vesselMesh.rotation.y = -entry.vesselHeading + Math.PI / 2;
        entry.vesselMesh.rotation.z = Math.max(-0.22, Math.min(0.22, vDiff * 0.3));
        entry.vesselMesh.rotation.x = isMoving ? -0.05 : 0;
        if (vesselDef?.category === 'surf') {
          const remoteCarve = Math.max(-1, Math.min(1, vDiff * 2.1));
          entry.rig.animateSurf(this.elapsed, remoteCarve, entry.curYaw, false);
        }
      } else if (rpInOcean) {
        entry.activeEmote = null;
        entry.rig.animateSwim(this.elapsed, isMoving, entry.curYaw);
      } else if (isMoving) {
        entry.activeEmote = null;
        entry.rig.animateWalk(this.elapsed, true, entry.curYaw);
      } else if (entry.activeEmote && this.elapsed < entry.emoteExpiresAt) {
        entry.rig.animateEmote(
          entry.activeEmote,
          this.elapsed - entry.emoteStartedAt,
          entry.curYaw,
        );
      } else {
        entry.activeEmote = null;
        entry.rig.animateWalk(this.elapsed, false, entry.curYaw);
      }
    }

    this.emitVehicleHud(false);
    this.emitSeaHud(false);

    if (this.activeNavRoute && this.navTrail) {
      const route = this.activeNavRoute;
      this.navTrail.update(dt, this.lightingState.lampFactor > 0.35);
      if (this.navRerouteCooldown > 0) this.navRerouteCooldown -= dt;

      const proj = projectOntoRoute(route, this.playerX, this.playerY, this.navClosestIndex);
      if (proj.distanceToGoalPx <= route.arrivalRadiusPx) {
        const destName = route.destinationName;
        const destId = route.destinationId;
        this.activeNavRoute = null;
        this.navClosestIndex = 0;
        this.lastNavMetersEmitted = -1;
        this.navTrail.clear();
        this.callbacks.onNavigationProgress?.(0, null);
        this.callbacks.onNavigationArrive?.(destName, destId);
      } else if (proj.lateralDistPx > 175 && this.navRerouteCooldown <= 0) {
        const nextRoute = computeWorldRoute(this.playerX, this.playerY, {
          id: route.destinationId,
          name: route.destinationName,
          category: route.destinationCategory,
          x: route.destinationX,
          y: route.destinationY,
          routeTargetX: route.destinationX,
          routeTargetY: route.destinationY,
          arrivalRadiusPx: route.arrivalRadiusPx,
        });
        this.activeNavRoute = nextRoute;
        this.navClosestIndex = 0;
        this.navRerouteCooldown = 2.6;
        this.navTrail.setRoute(nextRoute, 0, this.playerX, this.playerY);
        this.lastNavMetersEmitted = nextRoute.totalDistanceMeters;
        this.callbacks.onNavigationReroute?.(nextRoute);
        this.callbacks.onNavigationProgress?.(nextRoute.totalDistanceMeters, nextRoute);
      } else {
        this.navClosestIndex = Math.max(this.navClosestIndex, proj.closestIndex);
        this.navTrail.updateProgress(this.navClosestIndex, this.playerX, this.playerY);
        if (Math.abs(proj.remainingDistanceMeters - this.lastNavMetersEmitted) >= 1) {
          this.lastNavMetersEmitted = proj.remainingDistanceMeters;
          this.callbacks.onNavigationProgress?.(proj.remainingDistanceMeters, route);
        }
      }
    }

    const nearSea = this.drivenCarId === null && this.isNearSeaLaunchSpot();
    if (nearSea !== this.lastSeaNear) {
      this.lastSeaNear = nearSea;
      this.callbacks.onSeaProximityChange?.(nearSea);
    }

    const nearFishing = this.drivenCarId === null && isNearFishingSpot(this.playerX, this.playerY);
    if (nearFishing !== this.lastFishingNear) {
      this.lastFishingNear = nearFishing;
      this.callbacks.onFishingProximityChange?.(nearFishing);
    }

    const nearHunting = this.drivenCarId === null && isNearHuntingSpot(this.playerX, this.playerY);
    if (nearHunting !== this.lastHuntingNear) {
      this.lastHuntingNear = nearHunting;
      this.callbacks.onHuntingProximityChange?.(nearHunting);
    }

    const nearPineTemple =
      this.drivenCarId === null &&
      Math.hypot(this.playerX - SOUTH_PINE_SPOT.x, this.playerY - SOUTH_PINE_SPOT.y) <= 78;
    if (nearPineTemple !== this.lastPineTempleNear) {
      this.lastPineTempleNear = nearPineTemple;
      this.callbacks.onPineTempleProximityChange?.(nearPineTemple);
    }

    const distLostForest = Math.hypot(
      this.playerX - LOST_FOREST_ENTRANCE_SPOT.x,
      this.playerY - LOST_FOREST_ENTRANCE_SPOT.y,
    );
    const nearLostForest = distLostForest <= 145;
    if (nearLostForest !== this.lastLostForestNear) {
      this.lastLostForestNear = nearLostForest;
      this.callbacks.onLostForestProximityChange?.(nearLostForest);
    }
    // Walk straight into the glowing portal threshold to enter automatically
    if (
      !this.inputPaused &&
      this.drivenCarId === null &&
      distLostForest <= 48 &&
      this.elapsed >= this.lostForestPortalCooldownUntil
    ) {
      this.lostForestPortalCooldownUntil = this.elapsed + 3.5;
      this.callbacks.onOpenLostForest?.();
    }

    // Las BackDooms — Yellow liminal doorway near Casa de la Laja clearing
    const distBackdooms = Math.hypot(
      this.playerX - BACKDOOMS_ENTRANCE_SPOT.x,
      this.playerY - BACKDOOMS_ENTRANCE_SPOT.y,
    );
    const nearBackdooms = distBackdooms <= BACKDOOMS_ENTRY_RADIUS;
    if (nearBackdooms !== this.lastBackdoomsNear) {
      this.lastBackdoomsNear = nearBackdooms;
      this.callbacks.onBackdoomsProximityChange?.(nearBackdooms);
    }
    if (
      !this.inputPaused &&
      this.drivenCarId === null &&
      distBackdooms <= BACKDOOMS_AUTO_ENTER_RADIUS &&
      this.elapsed >= this.backdoomsPortalCooldownUntil
    ) {
      this.backdoomsPortalCooldownUntil = this.elapsed + 3.5;
      this.callbacks.onOpenBackdooms?.();
    }

    // Centro Comercial Área Sur — South automatic sliding glass entrance doors
    const distAreaSur = Math.hypot(
      this.playerX - AREA_SUR_ENTRANCE_SPOT.x,
      this.playerY - AREA_SUR_ENTRANCE_SPOT.y,
    );
    const nearAreaSur = distAreaSur <= AREA_SUR_ENTRY_RADIUS;
    if (nearAreaSur !== this.lastAreaSurNear) {
      this.lastAreaSurNear = nearAreaSur;
      this.callbacks.onAreaSurProximityChange?.(nearAreaSur);
    }
    if (
      !this.inputPaused &&
      this.drivenCarId === null &&
      distAreaSur <= AREA_SUR_AUTO_ENTER_RADIUS &&
      this.elapsed >= this.areaSurCooldownUntil
    ) {
      this.areaSurCooldownUntil = this.elapsed + 4.0;
      this.callbacks.onOpenAreaSur?.();
    }

    const nearHighway =
      Math.hypot(this.playerX - HIGHWAY_SPOT.x, this.playerY - HIGHWAY_SPOT.y) <= HIGHWAY_ENTRY_RADIUS;
    if (nearHighway !== this.lastHighwayNear) {
      this.lastHighwayNear = nearHighway;
      this.callbacks.onHighwayProximityChange?.(nearHighway);
    }

    const nearBoutique =
      this.drivenCarId === null &&
      Math.hypot(this.playerX - BOUTIQUE_SPOT.x, this.playerY - BOUTIQUE_SPOT.y) <= 90;
    if (nearBoutique !== this.lastBoutiqueNear) {
      this.lastBoutiqueNear = nearBoutique;
      this.callbacks.onBoutiqueProximityChange?.(nearBoutique);
    }

    const nearMusicVenue =
      this.drivenCarId === null &&
      Math.hypot(this.playerX - MUSIC_VENUE_SPOT.x, this.playerY - MUSIC_VENUE_SPOT.y) <= MUSIC_VENUE_RADIUS;
    if (nearMusicVenue !== this.lastMusicVenueNear) {
      this.lastMusicVenueNear = nearMusicVenue;
      this.callbacks.onMusicVenueProximityChange?.(nearMusicVenue);
    }

    // Detect physically walking into one of the player's own livestock parcels
    if (this.profile && this.drivenCarId === null) {
      const ownedInside = this.properties.find(
        (p) =>
          p.slug.startsWith('ganaderia-parcela-') &&
          p.ownerUserId === this.profile!.userId &&
          Math.abs(this.playerX - p.mapX) <= p.width * 0.48 &&
          Math.abs(this.playerY - p.mapY) <= p.height * 0.48,
      );
      if (ownedInside && this.insideOwnedParcelSlug !== ownedInside.slug) {
        this.insideOwnedParcelSlug = ownedInside.slug;
        this.callbacks.onEnterOwnedParcel?.(ownedInside);
      } else if (!ownedInside && this.insideOwnedParcelSlug) {
        const prev = this.properties.find((p) => p.slug === this.insideOwnedParcelSlug);
        if (
          !prev ||
          Math.abs(this.playerX - prev.mapX) > prev.width * 0.53 ||
          Math.abs(this.playerY - prev.mapY) > prev.height * 0.53
        ) {
          this.insideOwnedParcelSlug = null;
        }
      }
    }

    let closestNpc: NpcEntity3D | null = null;
    if (this.drivenCarId === null) {
      let bestDist = 68;
      for (const npc of this.npcs) {
        if (!npc.isAlive || npc.isAggro) continue;
        const d = Math.hypot(npc.x - this.playerX, npc.y - this.playerY);
        if (d < bestDist) {
          bestDist = d;
          closestNpc = npc;
        }
      }
    }
    const nextNpcId = closestNpc ? closestNpc.id : null;
    if (nextNpcId !== this.lastNearNpcId) {
      this.lastNearNpcId = nextNpcId;
      this.callbacks.onNpcProximityChange?.(
        closestNpc
          ? { id: closestNpc.id, name: TOWN_NPC_NAMES[closestNpc.id % TOWN_NPC_NAMES.length] }
          : null,
      );
    }

    // Popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      pop.sprite.position.y += 2.2 * dt;
      const alpha = Math.max(0, 1 - pop.age / pop.ttl);
      pop.sprite.material.opacity = alpha;
      if (pop.age >= pop.ttl) {
        this.popupsGroup.remove(pop.sprite);
        disposeObject3D(pop.sprite);
        this.popups.splice(i, 1);
      }
    }

    // Speech bubbles above talking players (stay solid, then fade smoothly)
    for (const [uid, bubble] of this.speechBubbles.entries()) {
      bubble.age += dt;
      const fadeWindow = 2.5;
      const remaining = bubble.ttl - bubble.age;
      if (remaining <= fadeWindow) {
        bubble.sprite.material.opacity = Math.max(0, remaining / fadeWindow);
      }
      if (bubble.age >= bubble.ttl) {
        bubble.slot.remove(bubble.sprite);
        disposeObject3D(bubble.sprite);
        this.speechBubbles.delete(uid);
      }
    }

    // Track whether player is driving/walking inside the A-375 undersea tunnel for glass skylight fade & popups
    const inTunnelNow = isPointInUnderseaTunnelInterior(this.playerX, this.playerY);
    this.underseaTunnelSetInside?.(inTunnelNow);
    if (inTunnelNow && !this.wasInTunnel) {
      const tunSpr = createLabelSprite('🌊 Túnel Submarino A-375 · Bajo el mar', {
        bg: '#0C4A6E',
        border: '#38BDF8',
        color: '#FFFFFF',
        scale: 0.023,
      });
      tunSpr.position.set(
        to3DX(this.playerX),
        getUnderseaTunnelRoadY(this.playerX) + 3.2,
        to3DZ(this.playerY),
      );
      this.popupsGroup.add(tunSpr);
      this.popups.push({ sprite: tunSpr, age: 0, ttl: 2.3 });
    }
    this.wasInTunnel = inTunnelNow;
    if (!this.westBeachPopupShown && this.playerX < -1050) {
      this.westBeachPopupShown = true;
      const westSpr = createLabelSprite('🌿 ¡Playa Oeste & Llanura Verde del Oeste!', {
        bg: '#14532D',
        border: '#4ADE80',
        color: '#FFFFFF',
        scale: 0.024,
      });
      westSpr.position.set(to3DX(this.playerX), 3.6, to3DZ(this.playerY));
      this.popupsGroup.add(westSpr);
      this.popups.push({ sprite: westSpr, age: 0, ttl: 3.0 });
    }

    // Smooth camera follow, zoom, & yaw damping — tight zero-lag tracking when driving fast cars or inside tunnel!
    if (this.followPlayer) {
      const inCarNow = drivenCar !== null;
      let goalX = this.playerX;
      let goalY = this.playerY;
      if (inCarNow && drivenCar.currentSpeed > 25) {
        // Subtle forward look-ahead proportional to speed so the road ahead is clearly visible
        const lookAhead = Math.min(inTunnelNow ? 34 : 20, drivenCar.currentSpeed * 0.085);
        goalX += Math.cos(drivenCar.headingRad) * lookAhead;
        goalY += Math.sin(drivenCar.headingRad) * lookAhead;
      }
      const dampLambda = inTunnelNow ? 48 : inCarNow ? 26 : 9;
      this.camX = THREE.MathUtils.damp(this.camX, goalX, dampLambda, dt);
      this.camY = THREE.MathUtils.damp(this.camY, goalY, dampLambda, dt);

      // Hard-clamp max lag behind car so even at 300+ km/h or frame spikes the car NEVER escapes the frame
      if (inCarNow) {
        const dxLag = this.camX - this.playerX;
        const dyLag = this.camY - this.playerY;
        const maxLag = inTunnelNow ? 36 : 26;
        const lagDist = Math.hypot(dxLag, dyLag);
        if (lagDist > maxLag) {
          this.camX = this.playerX + (dxLag / lagDist) * maxLag;
          this.camY = this.playerY + (dyLag / lagDist) * maxLag;
        }
      }
    } else if (this.trackedLivestockRig) {
      const rig = this.trackedLivestockRig;
      const goalX = (rig.parcelWorldX + rig.curX) / WORLD_SCALE;
      const goalY = (rig.parcelWorldZ + rig.curZ) / WORLD_SCALE;
      this.camX = THREE.MathUtils.damp(this.camX, goalX, 5.4, dt);
      this.camY = THREE.MathUtils.damp(this.camY, goalY, 5.4, dt);
    } else if (this.livestockFocusCoords) {
      this.camX = THREE.MathUtils.damp(this.camX, this.livestockFocusCoords.x, 4.2, dt);
      this.camY = THREE.MathUtils.damp(this.camY, this.livestockFocusCoords.y, 4.2, dt);
    }
    this.zoom = THREE.MathUtils.damp(this.zoom, this.targetZoom, this.livestockParcelActive ? 4.0 : 9, dt);
    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.targetCamYaw, 9, dt);

    const tx = to3DX(this.camX);
    const tz = to3DZ(this.camY);
    const camGroundY = isPointInUnderseaTunnelCorridor(this.camX, this.camY, 4)
      ? getUnderseaTunnelRoadY(this.camX)
      : getTerrainHeight(this.camX, this.camY);
    const ty = camGroundY + 1.2;
    const dist = inTunnelNow ? Math.min(30, Math.max(25, 35 / this.zoom)) : 35 / this.zoom;
    const pitchH = dist * (inTunnelNow ? 0.80 : this.livestockParcelActive ? 0.66 : 0.72);
    const pitchY = dist * (inTunnelNow ? 0.50 : this.livestockParcelActive ? 0.75 : 0.69);

    let finalCamX = tx + Math.sin(this.camYaw) * pitchH;
    let finalCamY = ty + pitchY;
    let finalCamZ = tz + Math.cos(this.camYaw) * pitchH;
    if (this.livestockParcelActive) {
      finalCamY = Math.max(finalCamY, ty + 7.5);
    }

    let targetLookX = tx;
    let targetLookY = ty;
    let targetLookZ = tz;

    if (this.awakeningTime > 0) {
      this.awakeningTime = Math.max(0, this.awakeningTime - dt);
      const progress = 1 - (this.awakeningTime / 4.5);
      const eased = progress * progress * (3 - 2 * progress);

      // Start right at the character's face / head height looking closely
      const startCamX = tx + Math.sin(this.camYaw) * 1.1;
      const startCamY = ty + 0.65;
      const startCamZ = tz + Math.cos(this.camYaw) * 1.1;
      const startLookY = ty + 0.55;

      finalCamX = THREE.MathUtils.lerp(startCamX, finalCamX, eased);
      finalCamY = THREE.MathUtils.lerp(startCamY, finalCamY, eased);
      finalCamZ = THREE.MathUtils.lerp(startCamZ, finalCamZ, eased);

      const lookY = THREE.MathUtils.lerp(startLookY, ty, eased);
      _camTarget.set(tx, lookY, tz);
    } else {
      _camTarget.set(tx, ty, tz);
    }

    this.camera.position.set(finalCamX, finalCamY, finalCamZ);
    this.camera.lookAt(_camTarget);

    // Evaluate server-synced weather every 0.35s & smoothly interpolate visual rain/clouds/wetness
    if (this.elapsed - this.lastWeatherEvalAt >= 0.35) {
      this.lastWeatherEvalAt = this.elapsed;
      const nowMs = getSyncedNowMs();
      const gDay = getWorldGameDayIndex(nowMs, WORLD_TIME_EPOCH_MS, WORLD_DAY_CYCLE_MS);
      const gHour = getWorldHourFloat(nowMs);
      const wEval = evaluateWorldWeather(getWorldWeatherControl(), gDay, gHour, nowMs);
      this.cachedWeatherCloud = wEval.cloudCover;
      this.cachedWeatherRain = wEval.rainIntensity;
      this.cachedWeatherStorm = wEval.stormFactor;
      this.cachedWeatherWet = wEval.wetness;
    }
    this.curCloudCover = THREE.MathUtils.damp(this.curCloudCover, this.cachedWeatherCloud, 1.4, dt);
    this.curRain = THREE.MathUtils.damp(this.curRain, this.cachedWeatherRain, 1.8, dt);
    this.curStorm = THREE.MathUtils.damp(this.curStorm, this.cachedWeatherStorm, 1.4, dt);
    this.curWetness = THREE.MathUtils.damp(this.curWetness, this.cachedWeatherWet, 0.9, dt);

    if (this.weatherSystem) {
      const { flashIntensity } = this.weatherSystem.update(
        dt,
        this.elapsed,
        tx,
        ty,
        tz,
        this.curCloudCover,
        this.curRain,
        this.curStorm,
      );
      this.curLightningFlash = flashIntensity;
    }
    if (Math.abs(this.curWetness - this.lastAppliedWetness) > 0.008) {
      this.lastAppliedWetness = this.curWetness;
      if (this.terrainWetnessUniform) {
        this.terrainWetnessUniform.value = this.curWetness;
      }
      const w = this.curWetness;
      for (let i = 0; i < this.wetRoadMats.length; i++) {
        const entry = this.wetRoadMats[i];
        // Wet asphalt & stone darken cleanly and become sleek/reflective
        entry.mat.roughness = THREE.MathUtils.lerp(entry.baseRough, 0.16, w);
        this._wetTmpColor.copy(entry.baseColor).multiplyScalar(1 - w * 0.28);
        entry.mat.color.copy(this._wetTmpColor);
      }
    }
    setWorldRainAmbience(this.renderPaused || !isMapWeatherAudioAllowed() ? 0 : this.curRain);

    // Keep procedural sky dome & dynamic 2-hour Day/Sunset/Night cycle synced
    this.skyDome.position.set(tx, ty, tz);
    const wl = this.applyWorldDayNight(tx, tz);
    this.frameCounter++;
    if (!this.studio.isSoftwareGl) {
      const texelStep = (46 * 2) / 1024;
      const snapX = Math.round(tx / texelStep) * texelStep;
      const snapZ = Math.round(tz / texelStep) * texelStep;
      const snapMoved =
        Math.abs(snapX - this.lastShadowSnapX) > 0.005 ||
        Math.abs(snapZ - this.lastShadowSnapZ) > 0.005;
      const sunMoved =
        Number.isNaN(this.lastLightDirX) ||
        Math.abs(wl.lightDir.x - this.lastLightDirX) > 0.003 ||
        Math.abs(wl.lightDir.y - this.lastLightDirY) > 0.003 ||
        Math.abs(wl.lightDir.z - this.lastLightDirZ) > 0.003;
      let dynamicActive = this.drivenCarId !== null;
      if (!dynamicActive) {
        for (let i = 0; i < this.cars.length; i++) {
          const c = this.cars[i];
          if (
            c.mesh.visible &&
            c.mode === 'cruise' &&
            c.currentSpeed > 1 &&
            isWithinCullRadiusSq(tx, tz, to3DX(c.x), to3DZ(c.y), 52)
          ) {
            dynamicActive = true;
            break;
          }
        }
      }
      if (!dynamicActive && this.remoteAvatars.size > 0) {
        for (const rp of this.remoteAvatars.values()) {
          if (isWithinCullRadiusSq(tx, tz, to3DX(rp.curX), to3DZ(rp.curY), 52)) {
            dynamicActive = true;
            break;
          }
        }
      }
      const shadowMoveInterval = 6;
      const shouldRefreshShadow =
        this.frameCounter === 1 ||
        sunMoved ||
        (snapMoved && this.frameCounter % shadowMoveInterval === 0) ||
        (dynamicActive && this.frameCounter % 8 === 0);
      if (shouldRefreshShadow) {
        if (snapMoved || sunMoved) {
          this.lastShadowSnapX = snapX;
          this.lastShadowSnapZ = snapZ;
          this.lastLightDirX = wl.lightDir.x;
          this.lastLightDirY = wl.lightDir.y;
          this.lastLightDirZ = wl.lightDir.z;
          const sunDist = 96;
          this.sunLight.target.position.set(snapX, 0, snapZ);
          this.sunLight.position.set(
            snapX + wl.lightDir.x * sunDist,
            wl.lightDir.y * sunDist,
            snapZ + wl.lightDir.z * sunDist,
          );
          this.sunLight.target.updateMatrixWorld();
        }
        this.studio.renderer.shadowMap.needsUpdate = true;
      }
    }

    // Distance-based sector & entity culling (recomputed whenever camera moves > 1.5 units or every 15 frames)
    const cullDx = tx - this.lastCullX;
    const cullDz = tz - this.lastCullZ;
    if (
      Number.isNaN(this.lastCullX) ||
      cullDx * cullDx + cullDz * cullDz > 2.25 ||
      this.frameCounter % 15 === 0
    ) {
      this.lastCullX = tx;
      this.lastCullZ = tz;
      for (let i = 0; i < this.sectorCullItems.length; i++) {
        const s = this.sectorCullItems[i];
        s.group.visible = isWithinCullRadiusSq(tx, tz, s.wx, s.wz, s.radius);
      }
      const lmCullRadius = this.isMobileDevice ? 155 : 195;
      const chestCullRadius = this.isMobileDevice ? 135 : 165;
      for (let i = 0; i < this.landmarkCullHandles.length; i++) {
        const lm = this.landmarkCullHandles[i];
        lm.group.visible = isWithinCullRadiusSq(tx, tz, lm.wx, lm.wz, lmCullRadius);
      }
      for (let i = 0; i < this.propertyHandles.length; i++) {
        const h = this.propertyHandles[i];
        h.group.visible = isWithinCullRadiusSq(tx, tz, h.group.position.x, h.group.position.z, lmCullRadius);
      }
      for (let i = 0; i < this.chestHandles.length; i++) {
        const ch = this.chestHandles[i];
        ch.group.visible = isWithinCullRadiusSq(tx, tz, ch.group.position.x, ch.group.position.z, chestCullRadius);
      }
    }

    // Animated environment props & rippling water UVs (distant off-screen biomes strictly culled for max FPS)
    this.textures.water.offset.x = (this.elapsed * 0.035) % 1;
    this.textures.water.offset.y = (this.elapsed * 0.022) % 1;
    this.textures.waterBump.offset.x = (-this.elapsed * 0.045) % 1;
    this.textures.waterBump.offset.y = (this.elapsed * 0.03) % 1;

    const nearView = (x2d: number, y2d: number, maxUnits: number) => {
      const dx = to3DX(x2d) - tx;
      const dz = to3DZ(y2d) - tz;
      return dx * dx + dz * dz <= maxUnits * maxUnits;
    };

    if (nearView(955, 632, 160)) {
      if (this.fountainAnimator) {
        this.fountainAnimator(this.elapsed);
      } else {
        const rip = (this.elapsed * 0.9) % 1;
        this.fountainRing.scale.setScalar(0.8 + rip * 1.9);
        (this.fountainRing.material as THREE.MeshBasicMaterial).opacity = (1 - rip) * 0.7;
      }
    }

    this.meadowGrassAnimator?.(this.elapsed);
    this.mistAnimator?.(this.elapsed);

    for (let i = 0; i < this.landmarkCullHandles.length; i++) {
      const lm = this.landmarkCullHandles[i];
      if (!lm.group.visible) continue;
      if (lm.spinner) lm.spinner.rotation.z = this.elapsed * 1.8;
      lm.animate?.(this.elapsed);
    }
    if (nearView(LAKE_CENTER.x, LAKE_CENTER.y, 175)) {
      this.lakeAnimator?.(this.elapsed);
    }
    if (nearView(HUNTING_FOREST_CENTER.x, HUNTING_FOREST_CENTER.y, 175)) {
      this.forestAnimator?.(this.elapsed);
    }
    if (Math.abs(tx - to3DX(-575)) < 250) {
      this.oceanAnimator?.(this.elapsed);
    }
    if (nearView(-550, UNDERSEA_TUNNEL.y, 225)) {
      this.underseaTunnelAnimator?.(this.elapsed);
    }
    if (nearView(-2240, 970, 220)) {
      this.jerezAnimator?.(this.elapsed);
    }
    if (nearView(LOST_FOREST_CULL_BOUNDS.x, LOST_FOREST_CULL_BOUNDS.y, LOST_FOREST_CULL_BOUNDS.radius)) {
      this.lostForestAnimator?.(this.elapsed);
    }
    if (nearView(BACKDOOMS_ENTRANCE_SPOT.x, BACKDOOMS_ENTRANCE_SPOT.y, 140)) {
      this.backdoomsAnimator?.(this.elapsed);
    }
    if (this.livestockAnimRigs.length > 0 && nearView(-2240, 2520, 200)) {
      animateLivestockRigs(
        this.livestockAnimRigs,
        this.elapsed,
        dt,
        to3DX(this.playerX),
        to3DZ(this.playerY),
      );
    }

    if (this.sharkUpdater) {
      if (this.hasServerShark) {
        this.sharkX = THREE.MathUtils.damp(this.sharkX, this.serverSharkTarget.x, 12, dt);
        this.sharkY = THREE.MathUtils.damp(this.sharkY, this.serverSharkTarget.y, 12, dt);
        const sYawDiff = Math.atan2(
          Math.sin(this.serverSharkTarget.yaw - this.sharkYaw),
          Math.cos(this.serverSharkTarget.yaw - this.sharkYaw),
        );
        this.sharkYaw += sYawDiff * Math.min(1, 12 * dt);
        this.sharkUpdater(
          this.sharkX,
          this.sharkY,
          this.sharkYaw,
          this.elapsed,
          this.serverSharkTarget.chasing,
        );
      } else {
        if (this.sharkCooldown > 0) this.sharkCooldown = Math.max(0, this.sharkCooldown - dt);
        const vesselImmune = Boolean(
          this.ridingVesselSlug && getSeaVesselDef(this.ridingVesselSlug).sharkImmune,
        );
        const swimmerInWater =
          this.drivenCarId === null &&
          !vesselImmune &&
          isPointInOceanWater(this.playerX, this.playerY);

        if (swimmerInWater) {
          const dxS = this.playerX - this.sharkX;
          const dyS = this.playerY - this.sharkY;
          const distS = Math.hypot(dxS, dyS) || 1;
          const chaseSpeed = this.sharkCooldown > 0 ? 118 : 162;
          let dirX = dxS / distS;
          let dirY = dyS / distS;

          if (this.sharkCooldown > 0) {
            const perpX = -dyS / distS;
            const perpY = dxS / distS;
            const radialPull = distS > 52 ? 0.45 : distS < 28 ? -0.35 : 0.1;
            dirX = perpX * 0.85 + (dxS / distS) * radialPull;
            dirY = perpY * 0.85 + (dyS / distS) * radialPull;
            const dm = Math.hypot(dirX, dirY) || 1;
            dirX /= dm;
            dirY /= dm;
          }

          const candY = Math.max(
            WORLD_MIN_Y + 60,
            Math.min(WORLD_MAX_Y - 60, this.sharkY + dirY * chaseSpeed * dt),
          );
          const candX = Math.max(getWestOceanShoreX(candY) + 16, this.sharkX + dirX * chaseSpeed * dt);
          this.sharkX = Math.min(getOceanShoreX(candY) - 16, candX);
          this.sharkY = candY;
          this.sharkYaw = Math.atan2(dirX, dirY);

          if (distS < 22 && this.sharkCooldown <= 0) {
            const biteDmg = Math.max(1, Math.round(this.playerMaxHp * 0.5));
            this.playerHp = Math.max(0, this.playerHp - biteDmg);
            this.callbacks.onHealthChange?.(this.playerHp, this.playerMaxHp);
            this.sharkCooldown = 2.6;
            sfx.lose();

            this.spawnMuzzleFlash(
              this.playerX,
              this.playerY,
              getOceanWaveHeight(to3DX(this.playerX), to3DZ(this.playerY), this.elapsed) + 0.35,
              0,
              1.25,
              true,
            );
            const biteSpr = createLabelSprite(`🦈 ¡TIBURÓN! -${biteDmg} HP`, {
              bg: '#991B1B',
              border: '#FCA5A5',
              color: '#FFFFFF',
              scale: 0.025,
            });
            biteSpr.position.set(to3DX(this.playerX), 2.4, to3DZ(this.playerY));
            this.popupsGroup.add(biteSpr);
            this.popups.push({ sprite: biteSpr, age: 0, ttl: 1.5 });

            if (this.playerHp <= 0) {
              this.handlePlayerDeath();
            }
          }
        } else {
          const patrolT = this.elapsed * 0.32;
          const targetPx = SHARK_HOME_POS.x + Math.cos(patrolT) * 95;
          const targetPy = SHARK_HOME_POS.y + Math.sin(patrolT * 0.7) * 290;
          const dxP = targetPx - this.sharkX;
          const dyP = targetPy - this.sharkY;
          const distP = Math.hypot(dxP, dyP) || 1;
          const stepP = Math.min(distP, 68 * dt);
          const nxP = dxP / distP;
          const nyP = dyP / distP;
          const nextSharkY = this.sharkY + nyP * stepP;
          this.sharkX = Math.max(
            getWestOceanShoreX(nextSharkY) + 22,
            Math.min(getOceanShoreX(nextSharkY) - 22, this.sharkX + nxP * stepP),
          );
          this.sharkY = nextSharkY;
          this.sharkYaw = Math.atan2(nxP, nyP);
        }

        this.sharkUpdater(this.sharkX, this.sharkY, this.sharkYaw, this.elapsed, swimmerInWater);
      }
    }

    if (!this.treesBundleGroupRef || this.treesBundleGroupRef.visible) {
      for (let i = 0; i < this.palmCrowns.length; i++) {
        this.palmCrowns[i].rotation.z = Math.sin(this.elapsed * 1.5 + i) * 0.05;
      }
    }

    // Portal medallion, swirling vortex & glow pulse (only when portal sector is visible)
    if (!this.portalGroupRef || this.portalGroupRef.visible) {
      this.portalAnimator?.(this.elapsed);
      this.portalHandle.coin.rotation.z = this.elapsed * 3.4;
      this.portalHandle.coin.position.y = 6.75 + Math.sin(this.elapsed * 3.2) * 0.35;
      (this.portalHandle.glowRing.material as THREE.MeshBasicMaterial).opacity =
        0.35 + 0.3 * Math.sin(this.elapsed * 3.8);
    }
    if (!this.carreraEntranceGroupRef || this.carreraEntranceGroupRef.visible) {
      this.carreraEntranceAnimator?.(this.elapsed, this.lightingState.lampFactor);
    }

    // Fairground animations (noria + góndolas niveladas, tren de 3 vagones, coches de choque, luces)
    if (this.fairgroundAnimator && nearView(FAIRGROUND_SPOT.x, FAIRGROUND_SPOT.y, 165)) {
      this.fairgroundAnimator(this.elapsed);
    }

    // Properties animations (flags, Domingo horses, cabin chimney smoke)
    for (let hi = 0; hi < this.propertyHandles.length; hi++) {
      const h = this.propertyHandles[hi];
      if (!h.group.visible) continue;
      if (h.flagMesh) {
        h.flagMesh.rotation.y = Math.sin(this.elapsed * 4.2) * 0.25;
      }
      for (let i = 0; i < h.horses.length; i++) {
        h.horses[i].position.y = 0.35 + Math.abs(Math.sin(this.elapsed * 1.6 + i * 2)) * 0.08;
      }
      const smokeLen = h.smokePuffs.length;
      if (smokeLen > 0) {
        const dxS = h.group.position.x - tx;
        const dzS = h.group.position.z - tz;
        if (dxS * dxS + dzS * dzS < 95 * 95) {
          for (let pIdx = 0; pIdx < smokeLen; pIdx++) {
            const puff = h.smokePuffs[pIdx];
            const prog = (this.elapsed * 0.55 + pIdx / smokeLen) % 1;
            const sway = Math.sin(this.elapsed * 1.45 + pIdx * 1.3) * 0.16;
            puff.mesh.position.set(
              puff.baseX + sway + prog * 0.42,
              puff.baseY + prog * 2.25,
              puff.baseZ - prog * 0.24,
            );
            puff.mesh.scale.setScalar(0.62 + prog * 1.55);
            (puff.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - prog) * 0.42);
          }
        }
      }
    }

    // Chest bobbing & halo
    for (let i = 0; i < this.chestHandles.length; i++) {
      const ch = this.chestHandles[i];
      if (!ch.group.visible) continue;
      ch.bodyGroup.position.y = Math.sin(this.elapsed * 3 + ch.chest.slotIndex * 1.4) * 0.22;
      ch.bodyGroup.rotation.y = Math.sin(this.elapsed * 1.4 + i) * 0.15;
      (ch.halo.material as THREE.MeshBasicMaterial).opacity =
        0.3 + 0.35 * Math.sin(this.elapsed * 4 + ch.chest.slotIndex);
    }
    if (this.clanChestHandle) {
      this.clanChestHandle.bodyGroup.position.y = Math.sin(this.elapsed * 3.2) * 0.26;
      this.clanChestHandle.bodyGroup.rotation.y = this.elapsed * 0.7;
      (this.clanChestHandle.halo.material as THREE.MeshBasicMaterial).opacity =
        0.35 + 0.4 * Math.sin(this.elapsed * 4.5);
    }

    // NPCs stroll, respawn, and combat shoot
    for (const npc of this.npcs) {
      if (!npc.isAlive) {
        npc.respawnTimer -= dt;
        if (npc.respawnTimer <= 0) {
          if (npc.role !== 'stroll' || npc.id >= 12) {
            npc.x = npc.homeX;
            npc.y = npc.homeY;
          } else {
            const z = ZONES[npc.id % ZONES.length];
            npc.x = z.centerX + (Math.random() - 0.5) * 160;
            npc.y = z.centerY + (Math.random() - 0.5) * 120;
          }
          npc.hp = npc.maxHp;
          npc.isAlive = true;
          npc.isAggro = false;
          npc.speed = npc.baseSpeed;
          npc.rig.group.visible = true;
        }
        continue;
      }

      // ONLY attack & pursue if aggroed (i.e. provoked!)
      if (npc.isAggro) {
        // Target closest player in the vicinity (local player or any other player nearby)
        const myId = this.profile?.userId ?? -1;
        let targetX = this.playerX;
        let targetY = this.playerY;
        let targetDist = Math.hypot(this.playerX - npc.x, this.playerY - npc.y);

        for (const rp of this.remotePlayers) {
          if (rp.userId === myId) continue;
          const d = Math.hypot(rp.posX - npc.x, rp.posY - npc.y);
          if (d < targetDist) {
            targetDist = d;
            targetX = rp.posX;
            targetY = rp.posY;
          }
        }

        // Relentlessly pursue that closest target player
        npc.tx = targetX;
        npc.ty = targetY;
        npc.speed = 68; // Runs toward targeted player

        if (targetDist < 280) {
          npc.shootTimer -= dt;
          if (npc.shootTimer <= 0) {
            npc.shootTimer = 1.35 + Math.random() * 0.7;
            const angle = Math.atan2(targetY - npc.y, targetX - npc.x);
            const spd = 200;
            const vx = Math.cos(angle) * spd;
            const vy = Math.sin(angle) * spd;
            const muzzleZ = getTerrainHeight(npc.x, npc.y) + 1.75;
            const muzzleX = npc.x + Math.cos(angle) * 9.0;
            const muzzleY = npc.y + Math.sin(angle) * 9.0;

            npc.rig.animateWalk(this.elapsed + npc.id, false, Math.atan2(vx, vy));
            this.spawnMuzzleFlash(muzzleX, muzzleY, muzzleZ, angle, 0.85, false);

            const mesh = createRealisticBulletMesh('pistola', true);
            const startX = npc.x + Math.cos(angle) * 6.5;
            const startY = npc.y + Math.sin(angle) * 6.5;
            mesh.position.set(to3DX(startX), muzzleZ, to3DZ(startY));
            mesh.rotation.y = Math.atan2(vx, vy);
            this.bulletsGroup.add(mesh);
            this.bullets.push({
              mesh,
              x: startX,
              y: startY,
              z: muzzleZ,
              vx,
              vy,
              vz: 0,
              isNpcBullet: true,
              isRocket: false,
              weaponType: 'pistola',
              shooterUid: null,
              damage: 15,
              pvpDamage: 15,
              age: 0,
              ttl: 2.5,
            });
          }
        }
      } else {
        npc.speed = npc.baseSpeed;
      }

      // Distance-cull distant peaceful NPC rigs so off-screen animation and draw calls don't burn CPU/GPU
      const npcDx = to3DX(npc.x) - tx;
      const npcDz = to3DZ(npc.y) - tz;
      const npcDistSq = npcDx * npcDx + npcDz * npcDz;
      const isFarPeaceful = !npc.isAggro && this.talkingNpcId !== npc.id && npcDistSq > 130 * 130;
      if (isFarPeaceful) {
        npc.rig.group.visible = false;
        npc.bubble.visible = false;
        continue;
      }
      npc.rig.group.visible = true;

      // Pause neighbor and turn to face player while selling pollen
      if (!npc.isAggro && this.talkingNpcId === npc.id) {
        const faceYaw = Math.atan2(this.playerX - npc.x, this.playerY - npc.y);
        npc.rig.group.position.set(to3DX(npc.x), getTerrainHeight(npc.x, npc.y), to3DZ(npc.y));
        npc.rig.animateWalk(this.elapsed + npc.id, false, faceYaw);
        npc.bubble.visible = true;
        continue;
      }

      // Themed biome activities when peaceful
      if (!npc.isAggro && npc.role === 'chop') {
        npc.rig.group.position.set(to3DX(npc.x), getTerrainHeight(npc.x, npc.y), to3DZ(npc.y));
        npc.rig.animateWalk(this.elapsed, false, 0.4);
        const swing = Math.sin(this.elapsed * 3.8);
        npc.rig.rightArm.rotation.x = -1.25 + swing * 0.95;
        npc.rig.leftArm.rotation.x = -0.8 + swing * 0.5;
      } else if (!npc.isAggro && npc.role === 'mine') {
        npc.rig.group.position.set(to3DX(npc.x), getTerrainHeight(npc.x, npc.y), to3DZ(npc.y));
        npc.rig.animateWalk(this.elapsed, false, -0.35);
        const swing = Math.sin(this.elapsed * 4.4);
        npc.rig.rightArm.rotation.x = -1.35 + swing * 1.05;
        npc.rig.leftArm.rotation.x = -0.5 + swing * 0.35;
      } else if (!npc.isAggro && npc.role === 'surf') {
        const waveT = this.elapsed * 1.15;
        npc.x = npc.homeX + Math.sin(waveT * 0.7) * 18;
        npc.y = npc.homeY + Math.cos(waveT * 0.5) * 44;
        const surfYaw = Math.atan2(
          Math.cos(waveT * 0.7) * 18 * 0.7,
          -Math.sin(waveT * 0.5) * 44 * 0.5,
        );
        const gy = Math.max(0.18, getTerrainHeight(npc.x, npc.y) + 0.14 + Math.sin(this.elapsed * 2.8) * 0.08);
        npc.rig.group.position.set(to3DX(npc.x), gy, to3DZ(npc.y));
        npc.rig.animateSurf(this.elapsed, Math.sin(waveT) * 0.5, surfYaw, false);
      } else if (!npc.isAggro && npc.role === 'sand') {
        npc.rig.group.position.set(to3DX(npc.x), getTerrainHeight(npc.x, npc.y), to3DZ(npc.y));
        npc.rig.animateWalk(this.elapsed, false, 0.2);
        const scoop = Math.sin(this.elapsed * 2.6);
        npc.rig.bodyPivot.position.y = -0.38 + Math.abs(scoop) * 0.08;
        npc.rig.rightArm.rotation.x = -0.85 + scoop * 0.5;
        npc.rig.leftArm.rotation.x = -0.65 - scoop * 0.3;
      } else {
        const dx = npc.tx - npc.x;
        const dy = npc.ty - npc.y;
        const d = Math.hypot(dx, dy);
        if (d < 8) {
          if (!npc.isAggro) {
            if (npc.id === 16) {
              npc.tx = npc.homeX + (Math.random() - 0.5) * 165;
              npc.ty = npc.homeY + (Math.random() - 0.5) * 95;
            } else {
              const z = ZONES[npc.id % ZONES.length];
              npc.tx = z.centerX + (Math.random() - 0.5) * 220;
              npc.ty = z.centerY + (Math.random() - 0.5) * 160;
            }
          }
        } else {
          const vx = (dx / d) * npc.speed;
          const vy = (dy / d) * npc.speed;
          const prevX = npc.x;
          const prevY = npc.y;
          const resolved = this.resolveCollisions(prevX + vx * dt, prevY + vy * dt, 6.5);
          npc.x = resolved.x;
          npc.y = resolved.y;
          if (!npc.isAggro && resolved.collided && Math.hypot(npc.x - prevX, npc.y - prevY) < npc.speed * dt * 0.25) {
            if (npc.id === 16) {
              npc.tx = npc.homeX + (Math.random() - 0.5) * 165;
              npc.ty = npc.homeY + (Math.random() - 0.5) * 95;
            } else {
              const z = ZONES[npc.id % ZONES.length];
              npc.tx = z.centerX + (Math.random() - 0.5) * 220;
              npc.ty = z.centerY + (Math.random() - 0.5) * 160;
            }
          }
          npc.rig.group.position.set(to3DX(npc.x), getTerrainHeight(npc.x, npc.y), to3DZ(npc.y));
          npc.rig.animateWalk(this.elapsed + npc.id, true, Math.atan2(vx, vy));
        }
      }

      npc.quoteTimer += dt;
      if (npc.quoteTimer > 13.5) {
        npc.quoteTimer = 0;
        if (npc.quotesPool.length > 1) {
          npc.quoteIdx = (npc.quoteIdx + 1) % npc.quotesPool.length;
          const nextQuote = npc.quotesPool[npc.quoteIdx];
          if (nextQuote !== npc.quote) {
            if (!npc.bubbleCache) {
              npc.bubbleCache = new Map();
              npc.bubbleCache.set(npc.quote, npc.bubble);
            }
            npc.bubble.visible = false;
            npc.quote = nextQuote;
            let cached = npc.bubbleCache.get(nextQuote);
            if (!cached) {
              cached = createLabelSprite(nextQuote, {
                bg: 'rgba(255,255,255,0.94)',
                border: 'rgba(36,30,26,0.22)',
                color: '#241E1A',
                scale: 0.02,
              });
              cached.position.y = 3.24;
              cached.visible = false;
              npc.rig.group.add(cached);
              npc.bubbleCache.set(nextQuote, cached);
            }
            npc.bubble = cached;
          }
        }
      }
      npc.bubble.visible = npc.isAggro || npc.quoteTimer < 9.5;
    }

    // Update pooled muzzle flashes, permanent flash light & lightweight exhaust puffs
    if (this.flashLight && this.flashLight.intensity > 0) {
      this.flashLightAge += dt;
      const lAlpha = Math.max(0, 1 - this.flashLightAge / 0.12);
      this.flashLight.intensity = this.flashLightIntensity * lAlpha;
    }

    for (let i = 0; i < this.muzzleFlashPool.length; i++) {
      const f = this.muzzleFlashPool[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.ttl) {
        f.active = false;
        f.group.visible = false;
        continue;
      }

      // Flash bursts bright in first 0.04s then rapidly extinguishes by 0.14s
      const flashLife = Math.min(1, f.age / 0.14);
      const flashAlpha = flashLife < 0.22 ? flashLife / 0.22 : Math.max(0, 1 - (flashLife - 0.22) / 0.78);
      const flashScale = flashLife < 0.22 ? 0.65 + (flashLife / 0.22) * 0.55 : 1.2 - (flashLife - 0.22) * 0.75;
      f.flashGroup.visible = flashAlpha > 0.02;
      f.flashGroup.scale.setScalar(Math.max(0.05, flashScale));
      for (const m of f.flashMaterials) {
        m.opacity = flashAlpha * 0.92;
      }

      // Gunpowder smoke puff drifts outward & upward while fading
      const smokeT = f.age / f.ttl;
      f.smokeMesh.scale.setScalar((0.28 + smokeT * 0.65) * f.baseScale);
      f.smokeMesh.position.y = smokeT * 0.55;
      f.smokeMesh.position.z = (f.isImpact ? 0 : 0.25 + smokeT * 0.95) * f.baseScale;
      f.smokeMaterial.opacity = Math.max(0, (1 - smokeT) * 0.45);
    }

    for (let i = 0; i < this.exhaustPuffPool.length; i++) {
      const p = this.exhaustPuffPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.ttl) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.ttl;
      p.mesh.scale.setScalar(p.baseScale * (0.55 + t * 0.9));
      p.mesh.position.y += 1.05 * dt;
      p.material.opacity = Math.max(0, (1 - t) * 0.36);
    }

    // Update bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.age += dt;
      b.mesh.position.set(to3DX(b.x), b.z, to3DZ(b.y));
      b.mesh.rotation.y = Math.atan2(b.vx, b.vy);

      if (
        b.age >= b.ttl ||
        b.x < WORLD_MIN_X + 20 ||
        b.x > WORLD_MAX_X - 20 ||
        b.y < WORLD_MIN_Y + 20 ||
        b.y > WORLD_MAX_Y - 20
      ) {
        this.bulletsGroup.remove(b.mesh);
        disposeObject3D(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      const myUid = this.myUid;

      if (b.isNpcBullet) {
        const distToPlayer = Math.hypot(this.playerX - b.x, this.playerY - b.y);
        if (distToPlayer < (this.drivenCarId !== null ? 16 : 12)) {
          this.bulletsGroup.remove(b.mesh);
          disposeObject3D(b.mesh);
          this.bullets.splice(i, 1);
          this.spawnMuzzleFlash(b.x, b.y, b.z, Math.atan2(b.vy, b.vx), 0.85, true);

          this.playerHp = Math.max(0, this.playerHp - b.damage);
          this.callbacks.onHealthChange?.(this.playerHp, this.playerMaxHp);

          const spr = createLabelSprite(`-${b.damage} HP`, {
            bg: '#991B1B',
            color: '#FFF',
            scale: 0.022,
          });
          spr.position.set(
            to3DX(this.playerX),
            getTerrainHeight(this.playerX, this.playerY) + 3.2,
            to3DZ(this.playerY),
          );
          this.popupsGroup.add(spr);
          this.popups.push({ sprite: spr, age: 0, ttl: 0.8 });

          if (this.playerHp <= 0) {
            this.handlePlayerDeath();
          }
          continue;
        }
      } else if (b.shooterUid !== null) {
        // Remote player bullet: render impact sparks visually; server combat:damaged handles PvP HP
        const distToPlayer = Math.hypot(this.playerX - b.x, this.playerY - b.y);
        if (distToPlayer < (this.drivenCarId !== null ? 18 : 13)) {
          this.bulletsGroup.remove(b.mesh);
          disposeObject3D(b.mesh);
          this.bullets.splice(i, 1);
          this.spawnMuzzleFlash(b.x, b.y, b.z, Math.atan2(b.vy, b.vx), b.isRocket ? 2.1 : 0.9, true);
          continue;
        }

        let hitRemote = false;
        for (const entry of this.remoteAvatars.values()) {
          if (entry.uid === myUid || entry.uid === b.shooterUid) continue;
          const hitRad = entry.carId !== null ? 19 : 13;
          if (Math.hypot(entry.curX - b.x, entry.curY - b.y) < hitRad) {
            this.bulletsGroup.remove(b.mesh);
            disposeObject3D(b.mesh);
            this.bullets.splice(i, 1);
            this.spawnMuzzleFlash(b.x, b.y, b.z, Math.atan2(b.vy, b.vx), b.isRocket ? 2.1 : 0.85, true);
            hitRemote = true;
            break;
          }
        }
        if (hitRemote) continue;
      } else {
        // Local player bullet hits NPCs or online players
        let hitTarget = false;
        for (const npc of this.npcs) {
          if (!npc.isAlive) continue;
          const distToNpc = Math.hypot(npc.x - b.x, npc.y - b.y);
          if (distToNpc < 14) {
            hitTarget = true;
            this.bulletsGroup.remove(b.mesh);
            disposeObject3D(b.mesh);
            this.bullets.splice(i, 1);
            this.spawnMuzzleFlash(b.x, b.y, b.z, Math.atan2(b.vy, b.vx), b.isRocket ? 2.3 : 0.9, true);
            npc.hp -= b.damage;
            npc.isAggro = true;
            npc.shootTimer = 0.2;
            npc.tx = this.playerX;
            npc.ty = this.playerY;

            const spr = createLabelSprite(`-${b.damage}`, { bg: '#B45309', color: '#FFF', scale: 0.022 });
            spr.position.set(to3DX(npc.x), getTerrainHeight(npc.x, npc.y) + 3.2, to3DZ(npc.y));
            this.popupsGroup.add(spr);
            this.popups.push({ sprite: spr, age: 0, ttl: 0.75 });

            if (npc.hp <= 0) {
              npc.isAlive = false;
              npc.isAggro = false;
              npc.speed = npc.baseSpeed;
              npc.rig.group.visible = false;
              npc.respawnTimer = 9 + Math.random() * 6;
              const deadSpr = createLabelSprite(`¡Eliminado! +${COMBAT_KILL_REWARD_GZC} GZC`, {
                bg: '#1E293B',
                color: '#38BDF8',
                scale: 0.024,
              });
              deadSpr.position.set(to3DX(npc.x), getTerrainHeight(npc.x, npc.y) + 3.8, to3DZ(npc.y));
              this.popupsGroup.add(deadSpr);
              this.popups.push({ sprite: deadSpr, age: 0, ttl: 1.2 });
              this.callbacks.onNpcKilled?.('weapon');
            }
            break;
          }
        }

        if (!hitTarget) {
          for (const entry of this.remoteAvatars.values()) {
            if (entry.uid === myUid) continue;
            const hitRad = entry.carId !== null ? 21 : 15;
            const distToRp = Math.hypot(entry.curX - b.x, entry.curY - b.y);
            if (distToRp < hitRad) {
              this.bulletsGroup.remove(b.mesh);
              disposeObject3D(b.mesh);
              this.bullets.splice(i, 1);
              if (isProtectedMoneyActivity(entry.activity)) {
                this.applyProtectedHitEvent({
                  targetUid: entry.uid,
                  targetName: entry.nickname,
                  activity: entry.activity,
                  message: ACTIVITY_PROTECTION_MESSAGE,
                });
                break;
              }
              this.spawnMuzzleFlash(
                b.x,
                b.y,
                b.z,
                Math.atan2(b.vy, b.vx),
                b.isRocket ? 2.3 : 0.95,
                true,
              );
              this.callbacks.onLocalHitPlayer?.({
                targetUid: entry.uid,
                weaponType: b.weaponType,
              });
              break;
            }
          }
        }
      }
    }

    // Cruising AI cars following smooth road lane loops with same-lane headway, parked bypass & wheel spin
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (car.id === this.drivenCarId) {
        car.mesh.visible = true;
        continue;
      }
      if (remotelyDrivenCarIds.has(car.id)) {
        car.mesh.visible = false;
        continue;
      }
      car.mesh.visible = isWithinCullRadiusSq(
        tx,
        tz,
        to3DX(car.x),
        to3DZ(car.y),
        this.isMobileDevice ? 155 : 195,
      );
      if (car.mode !== 'cruise' || car.route.length === 0) continue;

      let targetPt = car.route[car.routeIdx];
      let dx = targetPt[0] - car.x;
      let dy = targetPt[1] - car.y;
      let distToWp = Math.hypot(dx, dy);
      if (!car.mesh.visible) {
        const stepFar = Math.max(8, car.cruiseSpeed * 0.75) * dt;
        if (distToWp <= stepFar || distToWp < 22) {
          car.routeIdx = (car.routeIdx + 1) % car.route.length;
        } else {
          const invD = 1 / distToWp;
          car.x += dx * invD * stepFar;
          car.y += dy * invD * stepFar;
          car.headingRad = Math.atan2(dy, dx);
        }
        car.currentSpeed = car.cruiseSpeed * 0.75;
        continue;
      }
      if (distToWp < 22) {
        car.routeIdx = (car.routeIdx + 1) % car.route.length;
        targetPt = car.route[car.routeIdx];
        dx = targetPt[0] - car.x;
        dy = targetPt[1] - car.y;
        distToWp = Math.hypot(dx, dy);
      } else {
        // Also advance if the subsequent waypoint is already closer so tight turns never loop
        const nextIdx = (car.routeIdx + 1) % car.route.length;
        const nPt = car.route[nextIdx];
        if (Math.hypot(nPt[0] - car.x, nPt[1] - car.y) < distToWp) {
          car.routeIdx = nextIdx;
          targetPt = nPt;
          dx = targetPt[0] - car.x;
          dy = targetPt[1] - car.y;
          distToWp = Math.hypot(dx, dy);
        }
      }

      const fwdX = Math.cos(car.headingRad);
      const fwdY = Math.sin(car.headingRad);
      const rightX = -fwdY;
      const rightY = fwdX;

      // Check same-lane headway ONLY (never deadlock against oncoming opposite-lane vehicles!)
      let speedFactor = 1.0;
      let dodgeTarget = 0;

      if (this.drivenCarId === null) {
        const pdx = this.playerX - car.x;
        const pdy = this.playerY - car.y;
        const aheadPlayer = pdx * fwdX + pdy * fwdY;
        const latPlayer = Math.abs(pdx * rightX + pdy * rightY);
        if (aheadPlayer > 4 && aheadPlayer < 46 && latPlayer < 10.5) {
          speedFactor = Math.min(speedFactor, aheadPlayer < 21 ? 0.1 : 0.42);
        }
      }

      for (let j = 0; j < this.cars.length; j++) {
        if (j === i) continue;
        const other = this.cars[j];
        if (!other.mesh.visible) continue;
        const odx = other.x - car.x;
        const ody = other.y - car.y;
        const ahead = odx * fwdX + ody * fwdY;
        const signedLat = odx * rightX + ody * rightY;
        const lat = Math.abs(signedLat);
        if (ahead > 4 && ahead < 52 && lat < 11) {
          const sameDir = fwdX * Math.cos(other.headingRad) + fwdY * Math.sin(other.headingRad);
          if (other.mode === 'parked' || other.currentSpeed < 5) {
            // Smoothly steer around a stationary/parked vehicle blocking the lane
            dodgeTarget = signedLat >= 0 ? -10.5 : 10.5;
            if (ahead < 28 && lat < 8.5) {
              speedFactor = Math.min(speedFactor, 0.45);
            }
          } else if (sameDir > 0.25) {
            // Polite same-lane following distance
            speedFactor = Math.min(speedFactor, ahead < 26 ? 0.22 : 0.55);
          }
        }
      }

      car.laneDodge = THREE.MathUtils.lerp(car.laneDodge, dodgeTarget, Math.min(1, dt * 4));
      const aimX = targetPt[0] + rightX * car.laneDodge;
      const aimY = targetPt[1] + rightY * car.laneDodge;
      const desiredHeading = Math.atan2(aimY - car.y, aimX - car.x);
      const angleDiff = Math.atan2(
        Math.sin(desiredHeading - car.headingRad),
        Math.cos(desiredHeading - car.headingRad),
      );
      if (Math.abs(angleDiff) > 0.65) {
        speedFactor = Math.min(speedFactor, 0.58);
      }

      const maxTurn = 6.2 * dt;
      car.headingRad += Math.max(-maxTurn, Math.min(maxTurn, angleDiff));

      const moveFwdX = Math.cos(car.headingRad);
      const moveFwdY = Math.sin(car.headingRad);
      const targetSpeed = car.cruiseSpeed * speedFactor;
      car.currentSpeed = THREE.MathUtils.lerp(car.currentSpeed, targetSpeed, Math.min(1, dt * 6));

      const prevX = car.x;
      const prevY = car.y;
      if (car.currentSpeed > 0.5) {
        const nextX = car.x + moveFwdX * car.currentSpeed * dt;
        const nextY = car.y + moveFwdY * car.currentSpeed * dt;
        const resolved = this.resolveCollisions(nextX, nextY, CAR_COLLIDER_RADIUS);
        car.x = resolved.x;
        car.y = resolved.y;
        if (resolved.collided && distToWp > 1) {
          car.headingRad += Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        }
      }

      const movedDist = Math.hypot(car.x - prevX, car.y - prevY);
      if (targetSpeed > 8 && movedDist < 4 * dt) {
        car.blockedSec += dt;
        if (car.blockedSec > 1.2) {
          car.blockedSec = 0;
          car.routeIdx = (car.routeIdx + 2) % car.route.length;
          const recoverPt = car.route[car.routeIdx];
          const resRec = this.resolveCollisions(recoverPt[0], recoverPt[1], CAR_COLLIDER_RADIUS);
          car.x = resRec.x;
          car.y = resRec.y;
          const nextPt = car.route[(car.routeIdx + 1) % car.route.length];
          car.headingRad = Math.atan2(nextPt[1] - car.y, nextPt[0] - car.x);
          car.currentSpeed = car.cruiseSpeed * 0.6;
        }
      } else {
        car.blockedSec = Math.max(0, car.blockedSec - dt * 2);
      }

      const rollTarget = Math.max(-0.08, Math.min(0.08, angleDiff * 0.14));
      car.mesh.rotation.z = THREE.MathUtils.lerp(car.mesh.rotation.z, rollTarget, Math.min(1, dt * 8));
      car.mesh.rotation.y = -car.headingRad;
      car.mesh.position.set(
        to3DX(car.x),
        getCarGroundY(car.x, car.y),
        to3DZ(car.y),
      );
      const aiWheels = car.mesh.userData.wheels as THREE.Object3D[] | undefined;
      if (aiWheels && car.currentSpeed > 0.5) {
        const spinDelta = -(car.currentSpeed * WORLD_SCALE * dt) / 0.25;
        for (let wi = 0; wi < aiWheels.length; wi++) {
          aiWheels[wi].rotation.z += spinDelta;
        }
      }
    }
  }

  private scheduleNextTick() {
    if (this.destroyed) return;
    if (this.studio.isSoftwareGl) {
      this.studio.afterDraw(this.tick, (id) => {
        this.swTimerId = id;
      });
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private handlePlayerDeath() {
    if (this.drivenCarId !== null) {
      this.exitDrivenCar();
    }
    if (this.ridingVesselSlug) {
      this.dismountSeaVessel(false);
    }
    this.playerHp = this.playerMaxHp;
    this.callbacks.onHealthChange?.(this.playerHp, this.playerMaxHp);

    // Respawn next to Alameda fountain & reset local offshore shark state if offline
    this.playerX = 930;
    this.playerY = 620;
    this.camX = 930;
    this.camY = 620;
    this.followPlayer = true;
    this.wasInOcean = false;
    if (!this.hasServerShark) {
      this.sharkX = SHARK_HOME_POS.x;
      this.sharkY = SHARK_HOME_POS.y;
    }
    this.sharkCooldown = 0;
    this.emitMoveIfNeeded(true);

    // Reset aggro and restore baseSpeed on all NPCs
    for (const n of this.npcs) {
      n.isAggro = false;
      n.speed = n.baseSpeed;
      n.shootTimer = 2.0;
    }

    // Clean up all active bullets & muzzle flashes
    for (const b of this.bullets) {
      this.bulletsGroup.remove(b.mesh);
      disposeObject3D(b.mesh);
    }
    this.bullets = [];
    for (const f of this.muzzleFlashPool) {
      f.active = false;
      f.group.visible = false;
    }
    for (const p of this.exhaustPuffPool) {
      p.active = false;
      p.mesh.visible = false;
    }
    if (this.flashLight) {
      this.flashLight.intensity = 0;
    }

    const deadSpr = createLabelSprite('¡HAS MUERTO! -25% GZC', {
      bg: '#7F1D1D',
      color: '#FEE2E2',
      scale: 0.028,
    });
    deadSpr.position.set(
      to3DX(this.playerX),
      getTerrainHeight(this.playerX, this.playerY) + 4.2,
      to3DZ(this.playerY),
    );
    this.popupsGroup.add(deadSpr);
    this.popups.push({ sprite: deadSpr, age: 0, ttl: 2.2 });

    this.callbacks.onPlayerDied?.();
  }

  private tick = () => {
    if (this.destroyed) return;
    const now = performance.now();
    // Pace high-refresh displays (120Hz/144Hz/240Hz PC & gaming phones) cleanly to 60 FPS
    if (
      !this.studio.isSoftwareGl &&
      !shouldRenderPacedFrame(this.lastPacedRenderAt, now, 60)
    ) {
      this.scheduleNextTick();
      return;
    }
    this.lastPacedRenderAt = now;
    const rawMs = now - this.lastTime;
    const dt = Math.min(0.05, Math.max(0.001, rawMs / 1000));
    this.lastTime = now;
    if (!this.renderPaused) {
      if (!this.studio.isSoftwareGl) {
        const clampedMs = Math.min(120, Math.max(4, rawMs));
        this.smoothFrameMs = this.smoothFrameMs * 0.92 + clampedMs * 0.08;
        if (this.elapsed > 3.5 && this.frameCounter % 45 === 0 && getGraphicsQualityMode() === 'auto') {
          if (this.smoothFrameMs > 26 && this.currentPixelRatio > 1.0) {
            this.currentPixelRatio = Math.max(1.0, +(this.currentPixelRatio - 0.15).toFixed(2));
            this.studio.renderer.setPixelRatio(this.currentPixelRatio);
            this.studio.renderer.setSize(this.width, this.height, false);
          } else if (this.smoothFrameMs < 15.5 && this.currentPixelRatio < this.targetMaxPixelRatio) {
            this.currentPixelRatio = Math.min(
              this.targetMaxPixelRatio,
              +(this.currentPixelRatio + 0.1).toFixed(2),
            );
            this.studio.renderer.setPixelRatio(this.currentPixelRatio);
            this.studio.renderer.setSize(this.width, this.height, false);
          }
        } else if (
          getGraphicsQualityMode() !== 'auto' &&
          this.currentPixelRatio !== this.targetMaxPixelRatio
        ) {
          this.currentPixelRatio = this.targetMaxPixelRatio;
          this.studio.renderer.setPixelRatio(this.currentPixelRatio);
          this.studio.renderer.setSize(this.width, this.height, false);
        }
      }
      this.update(dt);
      this.studio.renderer.render(this.scene, this.camera);
    }
    this.scheduleNextTick();
  };
}
