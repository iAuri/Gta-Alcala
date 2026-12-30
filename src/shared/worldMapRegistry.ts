import {
  BOUTIQUE_SPOT,
  CAR_ROAD_NETWORK,
  CONCESIONARIO_SPOT,
  FAIRGROUND_SPOT,
  HIGHWAY_SPOT,
  HUNTING_CABIN_SPOT,
  LAKE_CENTER,
  LAKE_PIER_LAND,
  LANDMARKS,
  MINE_SPOT,
  MUSIC_VENUE_SPOT,
  OCEAN_PIER_LAND,
  PURCHASABLE_CABIN_SPOTS,
  SOUTH_BEACH_CLUB_SPOT,
  SOUTH_PINE_SPOT,
  SUPERMARKET_SPOT,
  UNDERSEA_TUNNEL,
  WEST_BEACH_SPOT,
  WEST_PLAINS_SPOT,
  WORLD_MAX_X,
  WORLD_MAX_Y,
  WORLD_MIN_X,
  WORLD_MIN_Y,
  ZONES,
  getOceanShoreX,
  isPointInLakeWater,
  isPointInOceanWater,
  isPointInUnderseaTunnelCorridor,
  type ZoneId,
} from './constants.ts';
import { AREA_SUR_ENTRANCE_SPOT } from './areaSur.ts';
import { LIVESTOCK_PARCELS, LIVESTOCK_ZONE_BOUNDS, MERCADONA_AGRO_DOCK, PASEO_GANADERO_CENTER_X } from './livestock.ts';
import { LOST_FOREST_ENTRANCE_SPOT } from './lostForest.ts';
import { BACKDOOMS_ENTRANCE_SPOT } from './backdooms.ts';
import { PLATFORMER_PORTAL } from './platformer.ts';

/**
 * Single world-to-3D scale matching src/game/alcalaModels3D.ts (WORLD_SCALE = 0.08).
 * Keeping it here keeps shared/ pure (no Three.js import required for Node tests).
 */
export const MAP_WORLD_SCALE = 0.08;

export type WorldPoiCategory =
  | 'city'
  | 'activity'
  | 'adventure'
  | 'leisure'
  | 'shop'
  | 'landmark'
  | 'facility'
  | 'livestock';

export interface WorldPoiDef {
  id: string;
  name: string;
  shortName?: string;
  description: string;
  category: WorldPoiCategory;
  regionLabel: string;
  x: number;
  y: number;
  /** Optional navigation entry point (if different from visual icon center). */
  routeTargetX?: number;
  routeTargetY?: number;
  /** Minimum zoom factor at which this marker/label is shown (1 = full world fit). */
  minZoom: number;
  /** Higher priority wins label collision checks. */
  priority: number;
  /** Radius in world px considered "arrived" at this destination. */
  arrivalRadiusPx?: number;
  zoneId?: ZoneId;
  propertySlug?: string;
  /** Optional subtle note shown in the card (e.g. tunnel info or activity access). */
  accessHint?: string;
  isAvailable?: boolean;
  /** Marks major settlements/regions rendered primarily as cartographic typography. */
  isRegionLabel?: boolean;
}

export interface WorldRoadPolyline {
  id: string;
  kind: 'highway' | 'tunnel' | 'car' | 'jerez-avenue' | 'jerez-street' | 'stone' | 'trail' | 'connector';
  widthPx: number;
  pts: [number, number][];
  /** Cost multiplier for A* (lower prefers real highways/streets over trails/connectors). */
  costWeight: number;
  label?: string;
  /** Hidden visually on the map (used only as final safe entry connector into a building/spot). */
  invisible?: boolean;
}

export interface WorldNavPoint {
  x: number;
  y: number;
  inTunnel: boolean;
}

export interface ActiveNavigationRoute {
  destinationId: string;
  destinationName: string;
  destinationCategory: WorldPoiCategory;
  destinationX: number;
  destinationY: number;
  arrivalRadiusPx: number;
  waypoints: WorldNavPoint[];
  totalDistancePx: number;
  totalDistanceMeters: number;
  usesUnderseaTunnel: boolean;
  regionTransition: string | null;
  createdAtMs: number;
}

export interface RouteProjection {
  closestIndex: number;
  closestX: number;
  closestY: number;
  lateralDistPx: number;
  remainingDistancePx: number;
  remainingDistanceMeters: number;
  distanceToGoalPx: number;
}

export const WORLD_CATEGORY_META: Record<
  WorldPoiCategory,
  { label: string; color: string; bg: string; glyph: string }
> = {
  city: { label: 'Ciudades y zonas', color: '#F8FAFC', bg: '#1E293B', glyph: 'map' },
  activity: { label: 'Actividades', color: '#FFFFFF', bg: '#0284C7', glyph: 'activity' },
  adventure: { label: 'Aventuras y misiones', color: '#FFFFFF', bg: '#15803D', glyph: 'compass' },
  leisure: { label: 'Ocio y cultura', color: '#FFFFFF', bg: '#BE185D', glyph: 'spark' },
  shop: { label: 'Tiendas y servicios', color: '#FFFFFF', bg: '#D97706', glyph: 'shop' },
  landmark: { label: 'Monumentos y plazas', color: '#FFFFFF', bg: '#7C2D12', glyph: 'landmark' },
  facility: { label: 'Instalaciones y rutas', color: '#FFFFFF', bg: '#334155', glyph: 'route' },
  livestock: { label: 'Ganadería y parcelas', color: '#FFFFFF', bg: '#4D7C0F', glyph: 'farm' },
};

// ---------------------------------------------------------------------------
// Jerez de la Frontera real road specs (mirroring src/game/jerezCity3D.ts)
// ---------------------------------------------------------------------------
export const JEREZ_MAP_BOUNDS = {
  minX: -3320,
  maxX: -1340,
  minY: -60,
  maxY: 1895,
} as const;

export const JEREZ_ROUNDABOUTS = [
  { cx: -1520, cy: 970, outerPx: 6.2 / MAP_WORLD_SCALE, innerPx: 2.75 / MAP_WORLD_SCALE },
  { cx: -2240, cy: 460, outerPx: 5.8 / MAP_WORLD_SCALE, innerPx: 2.55 / MAP_WORLD_SCALE },
  { cx: -3040, cy: 970, outerPx: 5.8 / MAP_WORLD_SCALE, innerPx: 2.55 / MAP_WORLD_SCALE },
  { cx: -2240, cy: 1480, outerPx: 6.0 / MAP_WORLD_SCALE, innerPx: 2.65 / MAP_WORLD_SCALE },
] as const;

export const JEREZ_REAL_LANDMARKS: Array<{
  id: string;
  name: string;
  x: number;
  y: number;
  description: string;
  category: WorldPoiCategory;
  minZoom: number;
  priority: number;
  routeTargetX?: number;
  routeTargetY?: number;
  accessHint?: string;
}> = [
  {
    id: 'jerez-catedral',
    name: 'Catedral de Jerez',
    x: -2440,
    y: 648,
    description: 'Catedral de San Salvador en piedra ostionera dorada, cúpula octogonal y torre campanario exenta.',
    category: 'landmark',
    minZoom: 1.55,
    priority: 72,
    routeTargetX: -2440,
    routeTargetY: 810,
  },
  {
    id: 'jerez-plaza-arenal',
    name: 'Plaza del Arenal',
    x: -2240,
    y: 970,
    description: 'Corazón monumental de Jerez con monumento ecuestre, fuentes gemelas, palmeras y terrazas.',
    category: 'landmark',
    minZoom: 1.15,
    priority: 82,
    routeTargetX: -2240,
    routeTargetY: 841,
  },
  {
    id: 'jerez-gallo-azul',
    name: 'El Gallo Azul',
    x: -1961,
    y: 752,
    description: 'Emblemático edificio circular de estilo regionalista con soportales arqueados y balcones de azulejo.',
    category: 'landmark',
    minZoom: 2.2,
    priority: 54,
    routeTargetX: -1860,
    routeTargetY: 715,
  },
  {
    id: 'jerez-bodegas',
    name: 'Bodegas de Jerez',
    x: -2840,
    y: 715,
    description: 'Cascos de bodega encalados con patios emparrados y botas centenarias de vino de la tierra.',
    category: 'leisure',
    minZoom: 1.85,
    priority: 62,
    routeTargetX: -2640,
    routeTargetY: 715,
  },
  {
    id: 'jerez-area-sur',
    name: 'Centro Comercial Área Sur',
    x: -2240,
    y: 52,
    description: 'Gran complejo comercial público con galerías acristaladas, tiendas, restauración y aparcamiento.',
    category: 'shop',
    minZoom: 0.9,
    priority: 88,
    routeTargetX: AREA_SUR_ENTRANCE_SPOT.x,
    routeTargetY: AREA_SUR_ENTRANCE_SPOT.y,
    accessHint: 'Acceso norte desde la rotonda de Jerez',
  },
  {
    id: 'jerez-musica',
    name: 'Pasos al Ritmo',
    x: MUSIC_VENUE_SPOT.x,
    y: MUSIC_VENUE_SPOT.y,
    description: 'Sala musical de La Granja. Acércate a su entrada iluminada para jugar al minijuego de ritmo.',
    category: 'leisure',
    minZoom: 1.35,
    priority: 74,
    routeTargetX: -1690,
    routeTargetY: 715,
  },
  {
    id: 'jerez-gasolinera',
    name: 'Gasolinera Jerez 24H',
    x: -1690,
    y: 845,
    description: 'Estación de servicio pública 24 horas junto al acceso principal del Túnel Submarino A-375.',
    category: 'facility',
    minZoom: 2.0,
    priority: 52,
    routeTargetX: -1690,
    routeTargetY: 970,
  },
];

// ---------------------------------------------------------------------------
// Complete real road network (shared 1:1 between map rendering & A* router)
// ---------------------------------------------------------------------------
const LANDMARK_BY_ID = new Map(LANDMARKS.map((l) => [l.id, l]));

const ALCALA_PEDESTRIAN_ROADS: WorldRoadPolyline[] = [
  {
    id: 'ped-alameda-casco',
    kind: 'stone',
    widthPx: 16,
    costWeight: 1.15,
    pts: [
      [874, 646],
      [835, 650],
      [726, 649],
      [662, 616],
      [608, 578],
      [585, 618],
    ],
  },
  {
    id: 'ped-blancaazul-alta',
    kind: 'stone',
    widthPx: 18,
    costWeight: 1.15,
    pts: [
      [970, 298],
      [855, 298],
      [748, 292],
      [590, 276],
      [488, 276],
      [435, 272],
    ],
  },
  {
    id: 'ped-alameda-comercial',
    kind: 'stone',
    widthPx: 18,
    costWeight: 1.15,
    pts: [
      [996, 604],
      [1084, 594],
      [1166, 612],
      [1234, 636],
      [1288, 616],
      [1345, 582],
      [1398, 576],
    ],
  },
  {
    id: 'ped-coracha',
    kind: 'trail',
    widthPx: 18,
    costWeight: 1.32,
    pts: [
      [645, 804],
      [548, 822],
      [472, 864],
      [385, 898],
      [318, 922],
      [262, 928],
    ],
  },
  {
    id: 'ped-afueras',
    kind: 'trail',
    widthPx: 18,
    costWeight: 1.32,
    pts: [
      [1215, 862],
      [1238, 916],
      [1335, 902],
      [1402, 948],
      [1416, 1028],
      [1468, 1072],
      [1545, 1062],
    ],
  },
  {
    id: 'ped-blancaazul-larios',
    kind: 'stone',
    widthPx: 18,
    costWeight: 1.15,
    pts: [
      [1045, 292],
      [1165, 278],
      [1262, 270],
      [1348, 270],
    ],
  },
  {
    id: 'ped-alameda-blancaazul',
    kind: 'stone',
    widthPx: 20,
    costWeight: 1.12,
    pts: [
      [1022, 488],
      [1002, 412],
      [992, 342],
      [984, 296],
    ],
  },
  {
    id: 'ped-main-feria',
    kind: 'trail',
    widthPx: 18,
    costWeight: 1.25,
    pts: [
      [1504, 845],
      [1514, 738],
      [1522, 642],
    ],
  },
];

// Exact Jerez road network from src/game/jerezCity3D.ts (hRoads & vRoads)
const JEREZ_REAL_ROADS: WorldRoadPolyline[] = [
  // Horizontal avenues & streets
  { id: 'jerez-h-460', kind: 'jerez-avenue', widthPx: 84, costWeight: 0.96, pts: [[-3082, 460], [-1478, 460]] },
  { id: 'jerez-h-715', kind: 'jerez-street', widthPx: 58, costWeight: 1.04, pts: [[-1898, 715], [-1478, 715]] },
  { id: 'jerez-h-810', kind: 'jerez-street', widthPx: 62, costWeight: 1.04, pts: [[-2456, 810], [-2024, 810]] },
  { id: 'jerez-h-970-e', kind: 'highway', widthPx: 84, costWeight: 0.9, pts: [[-2086, 970], [-1275, 970]] },
  { id: 'jerez-h-970-w', kind: 'jerez-avenue', widthPx: 84, costWeight: 0.96, pts: [[-3082, 970], [-2394, 970]] },
  { id: 'jerez-h-1130', kind: 'jerez-street', widthPx: 62, costWeight: 1.04, pts: [[-2456, 1130], [-2024, 1130]] },
  { id: 'jerez-h-1225-w', kind: 'jerez-street', widthPx: 58, costWeight: 1.04, pts: [[-3082, 1225], [-2202, 1225]] },
  { id: 'jerez-h-1225-e', kind: 'jerez-street', widthPx: 58, costWeight: 1.04, pts: [[-1898, 1225], [-1478, 1225]] },
  { id: 'jerez-h-1480', kind: 'jerez-avenue', widthPx: 84, costWeight: 0.96, pts: [[-3082, 1480], [-1478, 1480]] },
  // Vertical avenues & streets
  { id: 'jerez-v-3040', kind: 'jerez-avenue', widthPx: 84, costWeight: 0.98, pts: [[-3040, 418], [-3040, 1522]] },
  { id: 'jerez-v-2640', kind: 'jerez-avenue', widthPx: 76, costWeight: 1.0, pts: [[-2640, 418], [-2640, 1522]] },
  { id: 'jerez-v-2425', kind: 'jerez-street', widthPx: 62, costWeight: 1.05, pts: [[-2425, 779], [-2425, 1161]] },
  { id: 'jerez-v-2240-n', kind: 'jerez-avenue', widthPx: 76, costWeight: 0.95, pts: [[-2240, 418], [-2240, 841]] },
  { id: 'jerez-v-2240-s', kind: 'jerez-avenue', widthPx: 76, costWeight: 0.95, pts: [[-2240, 1099], [-2240, 1522]] },
  { id: 'jerez-v-2055', kind: 'jerez-street', widthPx: 62, costWeight: 1.05, pts: [[-2055, 779], [-2055, 1161]] },
  { id: 'jerez-v-1860', kind: 'jerez-avenue', widthPx: 76, costWeight: 1.0, pts: [[-1860, 418], [-1860, 1522]] },
  { id: 'jerez-v-1520', kind: 'jerez-avenue', widthPx: 84, costWeight: 0.96, pts: [[-1520, 418], [-1520, 1522]] },
  // Área Sur dual parking driveways
  { id: 'areasur-drv-w', kind: 'jerez-street', widthPx: 62, costWeight: 1.05, pts: [[-2415, 368], [-2415, 460]] },
  { id: 'areasur-drv-e', kind: 'jerez-street', widthPx: 62, costWeight: 1.05, pts: [[-2065, 368], [-2065, 460]] },
  // Paseo Ganadero & Mercadona Agro (south of Jerez)
  {
    id: 'paseo-ganadero',
    kind: 'jerez-avenue',
    widthPx: 76,
    costWeight: 0.95,
    label: 'Paseo Ganadero',
    pts: [
      [PASEO_GANADERO_CENTER_X, 1480],
      [PASEO_GANADERO_CENTER_X, 1945],
      [PASEO_GANADERO_CENTER_X, 2230],
      [PASEO_GANADERO_CENTER_X, 2650],
      [PASEO_GANADERO_CENTER_X, 3070],
      [PASEO_GANADERO_CENTER_X, 3260],
    ],
  },
  // Livestock side lanes (real gate entries to each of the 6 parcels)
  { id: 'ganaderia-row-0', kind: 'trail', widthPx: 26, costWeight: 1.15, pts: [[-2630, 2230], [-1850, 2230]] },
  { id: 'ganaderia-row-1', kind: 'trail', widthPx: 26, costWeight: 1.15, pts: [[-2630, 2650], [-1850, 2650]] },
  { id: 'ganaderia-row-2', kind: 'trail', widthPx: 26, costWeight: 1.15, pts: [[-2630, 3070], [-1850, 3070]] },
  // North corridor: Jerez -> Área Sur -> Bosque Perdido
  {
    id: 'area-sur-esplanade',
    kind: 'jerez-avenue',
    widthPx: 70,
    costWeight: 0.98,
    pts: [
      [-2415, 368],
      [-2240, 368],
      [-2065, 368],
    ],
  },
  {
    id: 'area-sur-approach',
    kind: 'jerez-avenue',
    widthPx: 62,
    costWeight: 0.96,
    pts: [
      [-2240, 460],
      [-2240, 368],
      [AREA_SUR_ENTRANCE_SPOT.x, AREA_SUR_ENTRANCE_SPOT.y],
      [-2240, 52],
    ],
  },
  {
    id: 'bosque-perdido-trail',
    kind: 'trail',
    widthPx: 28,
    costWeight: 1.18,
    label: 'Sendero del Bosque Perdido',
    pts: [
      [-2240, 368],
      [-2520, 240],
      [-2560, 0],
      [-2460, -240],
      [-2240, -355],
      [LOST_FOREST_ENTRANCE_SPOT.x, LOST_FOREST_ENTRANCE_SPOT.y],
    ],
  },
];

// Scenic & urban connectors that strictly stay on walkable ground (never crossing ocean or lake water)
const SCENIC_CONNECTORS: WorldRoadPolyline[] = [
  // Túnel Submarino A-375 (the ONLY road crossing the ocean strait!)
  {
    id: 'undersea-tunnel-a375',
    kind: 'tunnel',
    widthPx: 54,
    costWeight: 0.85,
    label: 'Túnel Submarino A-375',
    pts: [
      [170, UNDERSEA_TUNNEL.y],
      [UNDERSEA_TUNNEL.eastApproachX, UNDERSEA_TUNNEL.y],
      [UNDERSEA_TUNNEL.eastRampStartX, UNDERSEA_TUNNEL.y],
      [UNDERSEA_TUNNEL.eastPortalX, UNDERSEA_TUNNEL.y],
      [UNDERSEA_TUNNEL.subseaEastX, UNDERSEA_TUNNEL.y],
      [UNDERSEA_TUNNEL.subseaWestX, UNDERSEA_TUNNEL.y],
      [UNDERSEA_TUNNEL.westPortalX, UNDERSEA_TUNNEL.y],
      [UNDERSEA_TUNNEL.westRampEndX, UNDERSEA_TUNNEL.y],
      [UNDERSEA_TUNNEL.westPlazaEndX, UNDERSEA_TUNNEL.y],
    ],
  },
  // West beach access from tunnel plaza (stays east of Jerez, strictly west of west shore)
  {
    id: 'west-beach-access',
    kind: 'trail',
    widthPx: 18,
    costWeight: 1.28,
    pts: [
      [UNDERSEA_TUNNEL.westPlazaEndX, UNDERSEA_TUNNEL.y],
      [UNDERSEA_TUNNEL.westRampEndX, UNDERSEA_TUNNEL.y],
      [WEST_BEACH_SPOT.x, WEST_BEACH_SPOT.y],
    ],
  },
  // Plaza Alameda hub links (connecting pedestrian roads + paved main avenue)
  {
    id: 'conn-alameda-hub',
    kind: 'connector',
    widthPx: 16,
    costWeight: 1.15,
    invisible: true,
    pts: [
      [965, 806],
      [965, 700],
      [957, 634],
      [996, 604],
      [1022, 488],
    ],
  },
  {
    id: 'conn-alameda-west',
    kind: 'connector',
    widthPx: 16,
    costWeight: 1.15,
    invisible: true,
    pts: [
      [874, 646],
      [957, 634],
      [996, 604],
    ],
  },
  {
    id: 'conn-alameda-victoria-juegos',
    kind: 'connector',
    widthPx: 14,
    costWeight: 1.18,
    invisible: true,
    pts: [
      [840, 690],
      [874, 646],
      [957, 634],
      [1045, 540],
      [1022, 488],
    ],
  },
  // Mundo Saltarín portal link from Alameda-Casco street
  {
    id: 'conn-platformer-portal',
    kind: 'connector',
    widthPx: 14,
    costWeight: 1.15,
    pts: [
      [685, 784],
      [680, 740],
      [PLATFORMER_PORTAL.x, PLATFORMER_PORTAL.y],
      [662, 616],
    ],
  },
  // Blancaazul -> East Boulevard link
  {
    id: 'conn-blancaazul-eb',
    kind: 'connector',
    widthPx: 16,
    costWeight: 1.15,
    invisible: true,
    pts: [
      [984, 296],
      [1005, 325],
    ],
  },
  {
    id: 'conn-larios-eb',
    kind: 'connector',
    widthPx: 16,
    costWeight: 1.18,
    invisible: true,
    pts: [
      [1348, 270],
      [1420, 263],
      [1425, 380],
    ],
  },
  // Plaza Alta -> Puerta de la Villa -> Casco -> Lake Pier
  {
    id: 'conn-alta-casco',
    kind: 'stone',
    widthPx: 16,
    costWeight: 1.18,
    pts: [
      [435, 272],
      [432, 285],
      [350, 315],
      [455, 365],
      [560, 400],
      [585, 505],
      [585, 618],
    ],
  },
  {
    id: 'conn-san-jorge',
    kind: 'connector',
    widthPx: 12,
    costWeight: 1.2,
    invisible: true,
    pts: [
      [590, 276],
      [540, 240],
    ],
  },
  // Concesionario scenic lane from Plaza Alta & from main road (west of lake!)
  {
    id: 'trail-concesionario',
    kind: 'trail',
    widthPx: 20,
    costWeight: 1.2,
    pts: [
      [350, 315],
      [245, 280],
      [CONCESIONARIO_SPOT.x, CONCESIONARIO_SPOT.y],
      [75, 290],
      [55, 490],
      [55, 675],
      [95, 778],
    ],
  },
  // Mountain trail from Plaza Alta / Blancaazul to Mina de la Sierra & mountain cabins
  {
    id: 'trail-mina-sierra',
    kind: 'trail',
    widthPx: 20,
    costWeight: 1.22,
    label: 'Senda de la Mina',
    pts: [
      [435, 272],
      [430, 120],
      [445, -80],
      [475, -260],
      [MINE_SPOT.x, MINE_SPOT.y],
    ],
  },
  {
    id: 'conn-mountain-cabins',
    kind: 'trail',
    widthPx: 14,
    costWeight: 1.38,
    pts: [
      [255, -290],
      [475, -260],
      [665, -370],
      [980, -320],
      [1265, -210],
      [1265, 380],
    ],
  },
  // Lake Fishing Pier trail (connects cleanly to east/south side of the lake, zero water!)
  {
    id: 'trail-lake-pier',
    kind: 'trail',
    widthPx: 16,
    costWeight: 1.18,
    pts: [
      [390, 774],
      [338, 738],
      [LAKE_PIER_LAND.x, LAKE_PIER_LAND.y],
    ],
  },
  // East Beach coastal boardwalk (strictly on dry sand east of ocean shore!)
  {
    id: 'trail-east-beach-north',
    kind: 'trail',
    widthPx: 18,
    costWeight: 1.22,
    pts: [
      [HIGHWAY_SPOT.x, HIGHWAY_SPOT.y],
      [-105, 680],
      [-125, 560],
      [OCEAN_PIER_LAND.x, OCEAN_PIER_LAND.y],
      [-292, 520],
    ],
  },
  {
    id: 'trail-east-beach-south',
    kind: 'trail',
    widthPx: 18,
    costWeight: 1.22,
    pts: [
      [HIGHWAY_SPOT.x, HIGHWAY_SPOT.y],
      [-92, 910],
      [-98, 1060],
      [-125, 1180],
      [SOUTH_BEACH_CLUB_SPOT.x, SOUTH_BEACH_CLUB_SPOT.y],
    ],
  },
  {
    id: 'trail-backdooms-entry',
    kind: 'trail',
    widthPx: 18,
    costWeight: 1.2,
    label: 'Sendero de Las BackDooms',
    pts: [
      [-125, 1180],
      [BACKDOOMS_ENTRANCE_SPOT.x, BACKDOOMS_ENTRANCE_SPOT.y],
      [SOUTH_BEACH_CLUB_SPOT.x, SOUTH_BEACH_CLUB_SPOT.y],
    ],
  },
  // La Coracha -> Mirador -> South Beach / Hunting Forest
  {
    id: 'trail-coracha-mirador',
    kind: 'trail',
    widthPx: 16,
    costWeight: 1.26,
    pts: [
      [645, 804],
      [640, 900],
      [465, 920],
      [385, 845],
    ],
  },
  {
    id: 'conn-mirador-autovia',
    kind: 'trail',
    widthPx: 16,
    costWeight: 1.26,
    pts: [
      [262, 928],
      [250, 980],
      [170, 970],
    ],
  },
  // South Pine Forest, Cabaña de Caza, Templo del Pinar & Forest Cabins
  {
    id: 'trail-hunting-pine',
    kind: 'trail',
    widthPx: 20,
    costWeight: 1.2,
    label: 'Senda del Pinar',
    pts: [
      [798, 885],
      [660, 1080],
      [540, 1280],
      [HUNTING_CABIN_SPOT.x, HUNTING_CABIN_SPOT.y],
      [485, 1665],
      [SOUTH_PINE_SPOT.x, SOUTH_PINE_SPOT.y],
    ],
  },
  {
    id: 'trail-hunting-beach',
    kind: 'trail',
    widthPx: 16,
    costWeight: 1.32,
    pts: [
      [SOUTH_BEACH_CLUB_SPOT.x, SOUTH_BEACH_CLUB_SPOT.y],
      [120, 1380],
      [HUNTING_CABIN_SPOT.x, HUNTING_CABIN_SPOT.y],
    ],
  },
  {
    id: 'conn-forest-cabins',
    kind: 'trail',
    widthPx: 14,
    costWeight: 1.35,
    pts: [
      [310, 1755],
      [485, 1665],
      [520, 2045],
      [SOUTH_PINE_SPOT.x, SOUTH_PINE_SPOT.y],
      [1025, 1620],
      [1108, 1062],
    ],
  },
  // Fairground full loop link to east-boulevard & main
  {
    id: 'trail-feria-loop',
    kind: 'trail',
    widthPx: 20,
    costWeight: 1.15,
    pts: [
      [1522, 642],
      [FAIRGROUND_SPOT.x, FAIRGROUND_SPOT.y],
      [1985, 630],
    ],
  },
  {
    id: 'conn-feria-south',
    kind: 'trail',
    widthPx: 18,
    costWeight: 1.2,
    pts: [
      [FAIRGROUND_SPOT.x, FAIRGROUND_SPOT.y],
      [1725, 888],
    ],
  },
  // Mercadona & Boutique Cristal short connectors from el-prado / main
  {
    id: 'conn-mercadona-boutique',
    kind: 'connector',
    widthPx: 16,
    costWeight: 1.15,
    invisible: true,
    pts: [
      [965, 806],
      [SUPERMARKET_SPOT.x, SUPERMARKET_SPOT.y],
      [BOUTIQUE_SPOT.x, BOUTIQUE_SPOT.y],
      [1090, 818],
    ],
  },
  {
    id: 'conn-mercadona-prado',
    kind: 'connector',
    widthPx: 14,
    costWeight: 1.18,
    invisible: true,
    pts: [
      [SUPERMARKET_SPOT.x, SUPERMARKET_SPOT.y],
      [970, 1062],
    ],
  },
  {
    id: 'conn-boutique-prado',
    kind: 'connector',
    widthPx: 14,
    costWeight: 1.18,
    invisible: true,
    pts: [
      [BOUTIQUE_SPOT.x, BOUTIQUE_SPOT.y],
      [1108, 1062],
    ],
  },
];

export const WORLD_MAP_ROADS: WorldRoadPolyline[] = [
  // Paved car network directly from src/shared/constants.ts
  ...CAR_ROAD_NETWORK.map((road) => ({
    id: `car-${road.id}`,
    kind: (road.id === 'main' || road.id === 'autovia-link' ? 'highway' : 'car') as WorldRoadPolyline['kind'],
    widthPx: road.widthPx,
    costWeight: road.id === 'main' ? 0.92 : road.id === 'autovia-link' ? 0.9 : 0.98,
    pts: road.pts.map(([x, y]) => [x, y] as [number, number]),
  })),
  ...ALCALA_PEDESTRIAN_ROADS,
  ...JEREZ_REAL_ROADS,
  ...SCENIC_CONNECTORS,
];

// ---------------------------------------------------------------------------
// Centralized Auto-Updatable POI Registry
// ---------------------------------------------------------------------------
const dynamicPois = new Map<string, WorldPoiDef>();

export function registerWorldPoi(poi: WorldPoiDef): void {
  dynamicPois.set(poi.id, poi);
}

export function unregisterWorldPoi(id: string): void {
  dynamicPois.delete(id);
}

const LANDMARK_META_OVERRIDES: Record<
  string,
  {
    category: WorldPoiCategory;
    minZoom: number;
    priority: number;
    routeTargetX?: number;
    routeTargetY?: number;
    shortName?: string;
    accessHint?: string;
    arrivalRadiusPx?: number;
  }
> = {
  'mina-sierra': {
    category: 'adventure',
    minZoom: 0.72,
    priority: 92,
    shortName: 'Mina',
    accessHint: 'Senda norte desde la Plaza Alta',
  },
  'autovia-a375': {
    category: 'activity',
    minZoom: 0.8,
    priority: 86,
    routeTargetX: HIGHWAY_SPOT.x,
    routeTargetY: HIGHWAY_SPOT.y,
    shortName: 'Carrera Online',
    accessHint: 'Acceso con tu coche propio en la rotonda oeste',
  },
  'muelle-alta-mar': {
    category: 'activity',
    minZoom: 0.78,
    priority: 90,
    routeTargetX: OCEAN_PIER_LAND.x,
    routeTargetY: OCEAN_PIER_LAND.y,
    shortName: 'Muelle',
    accessHint: 'Puerto náutico y embarcaciones',
  },
  'playa-sur': {
    category: 'leisure',
    minZoom: 1.0,
    priority: 76,
    shortName: 'Playa Sur',
  },
  'cabana-caza': {
    category: 'activity',
    minZoom: 0.75,
    priority: 89,
    shortName: 'Caza',
    accessHint: 'Senda sur hacia el Pinar de Caza',
  },
  'pinar-profundo': {
    category: 'adventure',
    minZoom: 0.82,
    priority: 87,
    shortName: 'Templo del Pinar',
    accessHint: 'Gran Pinar del Sur y santuario natural',
  },
  concesionario: {
    category: 'shop',
    minZoom: 0.92,
    priority: 84,
    shortName: 'Concesionario',
  },
  'supermercado-mercadona': {
    category: 'shop',
    minZoom: 1.15,
    priority: 78,
    shortName: 'Mercadona',
  },
  'boutique-cristal': {
    category: 'shop',
    minZoom: 1.3,
    priority: 70,
    shortName: 'Boutique',
  },
  'iglesia-san-jorge': {
    category: 'landmark',
    minZoom: 1.85,
    priority: 56,
    shortName: 'San Jorge',
  },
  'iglesia-victoria': {
    category: 'landmark',
    minZoom: 1.85,
    priority: 56,
    shortName: 'La Victoria',
  },
  'salon-juegos': {
    category: 'leisure',
    minZoom: 1.35,
    priority: 73,
    shortName: 'Salón Juegos',
  },
  'casa-cabildo': {
    category: 'landmark',
    minZoom: 2.3,
    priority: 44,
    shortName: 'Cabildo',
  },
  'puerta-villa': {
    category: 'landmark',
    minZoom: 2.25,
    priority: 46,
    shortName: 'Puerta Villa',
  },
  'la-coracha': {
    category: 'landmark',
    minZoom: 2.15,
    priority: 48,
  },
  'fuente-salada': {
    category: 'landmark',
    minZoom: 2.35,
    priority: 40,
  },
  'parque-felix': {
    category: 'leisure',
    minZoom: 2.05,
    priority: 50,
    shortName: 'Parque Félix',
  },
  'mirador-alcornocales': {
    category: 'landmark',
    minZoom: 1.9,
    priority: 55,
    shortName: 'Mirador',
  },
  'playa-oeste': {
    category: 'leisure',
    minZoom: 1.35,
    priority: 64,
    accessHint: 'Cruza el Túnel Submarino A-375 hacia el oeste',
  },
  'llanura-oeste': {
    category: 'city',
    minZoom: 99, // Represented as subtle region label, not duplicate marker
    priority: 10,
  },
  'mercadona-agro': {
    category: 'livestock',
    minZoom: 0.92,
    priority: 83,
    shortName: 'Mercadona Agro',
  },
};

export interface BuildWorldPoisOptions {
  /** Optional live properties from backend to reflect ownership/availability. */
  properties?: Array<{ slug: string; name?: string; ownerName?: string | null; ownerUserId?: number | null }>;
}

/**
 * Dynamically builds the complete POI registry from live game constants
 * plus any plugins added via `registerWorldPoi()`.
 */
export function buildWorldPoiRegistry(opts?: BuildWorldPoisOptions): WorldPoiDef[] {
  const byId = new Map<string, WorldPoiDef>();
  const propMap = new Map((opts?.properties ?? []).map((p) => [p.slug, p]));

  const add = (poi: WorldPoiDef) => {
    byId.set(poi.id, poi);
  };

  // 1. Major cities & macro region typography (visible when zoomed out)
  add({
    id: 'region-alcala',
    name: 'Alcalá de los Gazules',
    shortName: 'ALCALÁ',
    description: 'Villa histórica blanca de la sierra de Cádiz: Plaza Alta, Alameda, zonas comerciales, lagos y pinares.',
    category: 'city',
    regionLabel: 'Alcalá de los Gazules',
    x: 920,
    y: 590,
    routeTargetX: 957,
    routeTargetY: 634,
    minZoom: 0.3,
    priority: 100,
    isRegionLabel: true,
    isAvailable: true,
  });

  add({
    id: 'region-jerez',
    name: 'Jerez de la Frontera',
    shortName: 'JEREZ',
    description: 'Gran ciudad al oeste del estrecho con catedral, bodegas, avenidas, rotondas y Plaza del Arenal.',
    category: 'city',
    regionLabel: 'Jerez de la Frontera',
    x: -2240,
    y: 1020,
    routeTargetX: -2240,
    routeTargetY: 841,
    minZoom: 0.3,
    priority: 100,
    isRegionLabel: true,
    isAvailable: true,
    accessHint: 'Se llega por el Túnel Submarino A-375',
  });

  add({
    id: 'region-ganaderia',
    name: 'Zona Ganadera',
    shortName: 'GANADERÍA',
    description: 'Paseo Ganadero con Mercadona Agro y 6 parcelas para cría de vacas, gallinas, cerdos y ovejas.',
    category: 'city',
    regionLabel: 'Zona Ganadera',
    x: PASEO_GANADERO_CENTER_X,
    y: 2650,
    routeTargetX: PASEO_GANADERO_CENTER_X,
    routeTargetY: 2230,
    minZoom: 0.3,
    priority: 95,
    isRegionLabel: true,
    isAvailable: true,
  });

  add({
    id: 'region-bosque-perdido',
    name: 'El Bosque Perdido',
    shortName: 'BOSQUE PERDIDO',
    description: 'Portal a una aventura 3D profunda de mazmorras, sellos antiguos y enemigos al norte de Jerez.',
    category: 'adventure',
    regionLabel: 'Norte de Jerez',
    x: LOST_FOREST_ENTRANCE_SPOT.x,
    y: LOST_FOREST_ENTRANCE_SPOT.y,
    routeTargetX: LOST_FOREST_ENTRANCE_SPOT.x,
    routeTargetY: LOST_FOREST_ENTRANCE_SPOT.y,
    minZoom: 0.3,
    priority: 96,
    isAvailable: true,
    accessHint: 'Portal activo al norte de Área Sur',
    arrivalRadiusPx: 55,
  });

  add({
    id: 'region-backdooms',
    name: 'Las BackDooms',
    shortName: 'BACKDOOMS',
    description: 'Actividad de terror y supervivencia en 1ª persona. Cofres de 500 GZC, llave secreta, 3 salidas y armarios seguros para esconderte de Mr. Doom y El Alambre.',
    category: 'adventure',
    regionLabel: 'Costa Este · Playa Sur',
    x: BACKDOOMS_ENTRANCE_SPOT.x,
    y: BACKDOOMS_ENTRANCE_SPOT.y,
    routeTargetX: BACKDOOMS_ENTRANCE_SPOT.x,
    routeTargetY: BACKDOOMS_ENTRANCE_SPOT.y,
    minZoom: 0.45,
    priority: 94,
    isAvailable: true,
    accessHint: 'Umbral amarillo en el claro junto a Casa de la Laja',
    arrivalRadiusPx: 55,
  });

  add({
    id: 'region-sierra',
    name: 'Sierra Norte',
    shortName: 'SIERRA NORTE',
    description: 'Laderas rocosas, cabañas de montaña y entrada a la Mina de la Sierra.',
    category: 'city',
    regionLabel: 'Sierra Norte',
    x: 680,
    y: -360,
    routeTargetX: MINE_SPOT.x,
    routeTargetY: MINE_SPOT.y,
    minZoom: 0.3,
    priority: 60,
    isRegionLabel: true,
    isAvailable: true,
  });

  // 2. Real Landmarks from src/shared/constants.ts
  for (const lm of LANDMARKS) {
    const ov = LANDMARK_META_OVERRIDES[lm.id];
    if (ov && ov.minZoom >= 50) continue; // skip pure placeholder region
    add({
      id: lm.id,
      name: lm.name,
      shortName: ov?.shortName,
      description: lm.humor,
      category: ov?.category ?? 'landmark',
      regionLabel: ZONES.find((z) => z.id === lm.zone)?.name ?? 'Alcalá de los Gazules',
      x: lm.x,
      y: lm.y,
      routeTargetX: ov?.routeTargetX ?? lm.x,
      routeTargetY: ov?.routeTargetY ?? lm.y,
      minZoom: ov?.minZoom ?? 1.8,
      priority: ov?.priority ?? 50,
      arrivalRadiusPx: ov?.arrivalRadiusPx ?? 64,
      zoneId: lm.zone,
      accessHint: ov?.accessHint,
      isAvailable: true,
    });
  }

  // 3. Dedicated real activities not duplicated in LANDMARKS
  add({
    id: 'lago-pesca',
    name: 'Lago de Pesca',
    shortName: 'Pesca',
    description: 'Embarcadero de madera en el lago natural de Alcalá para pescar especies 3D de agua dulce.',
    category: 'activity',
    regionLabel: 'Zona Natural',
    x: LAKE_PIER_LAND.x,
    y: LAKE_PIER_LAND.y,
    routeTargetX: LAKE_PIER_LAND.x,
    routeTargetY: LAKE_PIER_LAND.y,
    minZoom: 0.78,
    priority: 88,
    zoneId: 'zona-natural',
    arrivalRadiusPx: 58,
    isAvailable: true,
    accessHint: 'Sube al muelle del lago para lanzar la caña',
  });

  add({
    id: 'mundo-saltarin',
    name: PLATFORMER_PORTAL.name,
    shortName: 'Mundo Saltarín',
    description: 'Tubería de acceso a 3 mundos de plataformas (13 niveles) con modo cooperativo y recompensas.',
    category: 'adventure',
    regionLabel: 'Casco Histórico',
    x: PLATFORMER_PORTAL.x,
    y: PLATFORMER_PORTAL.y,
    routeTargetX: PLATFORMER_PORTAL.x,
    routeTargetY: PLATFORMER_PORTAL.y,
    minZoom: 0.9,
    priority: 85,
    zoneId: 'casco-historico',
    arrivalRadiusPx: 52,
    isAvailable: true,
  });

  add({
    id: 'feria-atracciones',
    name: 'Parque de Atracciones',
    shortName: 'Feria',
    description: 'Recinto ferial con noria, montaña rusa, coches de choque y minijuegos de feria.',
    category: 'leisure',
    regionLabel: 'Feria',
    x: FAIRGROUND_SPOT.x,
    y: FAIRGROUND_SPOT.y,
    routeTargetX: FAIRGROUND_SPOT.x,
    routeTargetY: FAIRGROUND_SPOT.y,
    minZoom: 0.75,
    priority: 89,
    zoneId: 'feria',
    arrivalRadiusPx: 75,
    isAvailable: true,
  });

  add({
    id: 'tunel-submarino',
    name: 'Túnel Submarino A-375',
    shortName: 'Túnel A-375',
    description: 'Paso subterráneo bajo el estrecho marino que conecta Alcalá de los Gazules con Jerez de la Frontera.',
    category: 'facility',
    regionLabel: 'Estrecho del Oeste',
    x: Math.round((UNDERSEA_TUNNEL.subseaEastX + UNDERSEA_TUNNEL.subseaWestX) * 0.5),
    y: UNDERSEA_TUNNEL.y,
    routeTargetX: UNDERSEA_TUNNEL.eastApproachX,
    routeTargetY: UNDERSEA_TUNNEL.y,
    minZoom: 0.55,
    priority: 81,
    arrivalRadiusPx: 85,
    isAvailable: true,
    accessHint: 'Única carretera entre Alcalá y Jerez',
  });

  // 4. Jerez real landmarks
  for (const jl of JEREZ_REAL_LANDMARKS) {
    add({
      id: jl.id,
      name: jl.name,
      description: jl.description,
      category: jl.category,
      regionLabel: 'Jerez de la Frontera',
      x: jl.x,
      y: jl.y,
      routeTargetX: jl.routeTargetX ?? jl.x,
      routeTargetY: jl.routeTargetY ?? jl.y,
      minZoom: jl.minZoom,
      priority: jl.priority,
      arrivalRadiusPx: 68,
      accessHint: jl.accessHint,
      isAvailable: true,
    });
  }

  // 5. Real Livestock Parcels (with live ownership status when properties provided)
  for (const parcel of LIVESTOCK_PARCELS) {
    const liveProp = propMap.get(parcel.slug);
    const ownerTag = liveProp?.ownerName
      ? `Propiedad de ${liveProp.ownerName}.`
      : 'Parcela disponible para explotar ganadería 3D.';
    add({
      id: parcel.slug,
      name: parcel.name,
      shortName: `Parcela ${parcel.index}`,
      description: `Explotación agroganadera simétrica en Paseo Ganadero. ${ownerTag}`,
      category: 'livestock',
      regionLabel: 'Zona Ganadera',
      x: parcel.mapX,
      y: parcel.mapY,
      routeTargetX: parcel.mapX,
      routeTargetY: parcel.mapY,
      minZoom: 1.5,
      priority: 58,
      zoneId: 'ganaderia',
      propertySlug: parcel.slug,
      arrivalRadiusPx: 95,
      isAvailable: true,
    });
  }

  // 6. Real purchasable cabins (forest & mountain)
  for (const cabin of PURCHASABLE_CABIN_SPOTS) {
    const liveProp = propMap.get(cabin.slug);
    const niceName =
      liveProp?.name ??
      cabin.slug
        .split('-')
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(' ');
    add({
      id: cabin.slug,
      name: niceName,
      description:
        cabin.kind === 'forest'
          ? 'Cabaña rural situada en pleno Gran Pinar del Sur.'
          : 'Refugio de montaña en la ladera de la Sierra Norte.',
      category: 'landmark',
      regionLabel: cabin.kind === 'forest' ? 'Gran Pinar del Sur' : 'Sierra Norte',
      x: cabin.x,
      y: cabin.y,
      routeTargetX: cabin.x,
      routeTargetY: cabin.y,
      minZoom: 2.15,
      priority: 42,
      propertySlug: cabin.slug,
      arrivalRadiusPx: 62,
      isAvailable: true,
    });
  }

  // 7. Merge any dynamically registered future POIs
  for (const [id, poi] of dynamicPois.entries()) {
    byId.set(id, poi);
  }

  // Deduplicate exact label overlap (Plaza del Arenal vs region-jerez is handled by isRegionLabel)
  return Array.from(byId.values());
}

// ---------------------------------------------------------------------------
// Road Graph Construction (with automatic segment intersection splitting)
// ---------------------------------------------------------------------------
interface GraphEdge {
  to: number;
  weight: number;
  inTunnel: boolean;
  roadKind: WorldRoadPolyline['kind'];
}

interface GraphNode {
  x: number;
  y: number;
  edges: GraphEdge[];
}

interface SegmentRec {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  costWeight: number;
  inTunnel: boolean;
  roadKind: WorldRoadPolyline['kind'];
  nodeA: number;
  nodeB: number;
}

interface RoadGraph {
  nodes: GraphNode[];
  segments: SegmentRec[];
}

let cachedGraph: RoadGraph | null = null;

function nodeKey(x: number, y: number): string {
  return `${Math.round(x)}:${Math.round(y)}`;
}

function getOrCreateNode(nodes: GraphNode[], map: Map<string, number>, x: number, y: number): number {
  // Snap within 6px to merge road junctions cleanly
  const k = nodeKey(x, y);
  const existing = map.get(k);
  if (existing !== undefined) return existing;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (Math.abs(n.x - x) <= 6 && Math.abs(n.y - y) <= 6) {
      map.set(k, i);
      return i;
    }
  }
  const idx = nodes.length;
  nodes.push({ x, y, edges: [] });
  map.set(k, idx);
  return idx;
}

function segmentIntersectionT(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): { t: number; u: number; x: number; y: number } | null {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const qpx = cx - ax;
  const qpy = cy - ay;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  if (t >= -0.001 && t <= 1.001 && u >= -0.001 && u <= 1.001) {
    return { t: Math.max(0, Math.min(1, t)), u: Math.max(0, Math.min(1, u)), x: ax + rx * t, y: ay + ry * t };
  }
  return null;
}

function pointToSegmentDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq)) : 0;
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  return { t, x: cx, y: cy, dist: Math.hypot(px - cx, py - cy) };
}

function buildRoadGraph(): RoadGraph {
  const rawSegs: Array<{
    ax: number;
    ay: number;
    bx: number;
    by: number;
    costWeight: number;
    inTunnel: boolean;
    roadKind: WorldRoadPolyline['kind'];
    splits: number[];
  }> = [];

  for (const road of WORLD_MAP_ROADS) {
    for (let i = 0; i < road.pts.length - 1; i++) {
      const [ax, ay] = road.pts[i];
      const [bx, by] = road.pts[i + 1];
      if (Math.hypot(bx - ax, by - ay) < 1) continue;
      rawSegs.push({
        ax,
        ay,
        bx,
        by,
        costWeight: road.costWeight,
        inTunnel: road.kind === 'tunnel',
        roadKind: road.kind,
        splits: [0, 1],
      });
    }
  }

  // Split segments at intersections & near-T-junctions so every road crossing is navigable
  for (let i = 0; i < rawSegs.length; i++) {
    const s1 = rawSegs[i];
    for (let j = i + 1; j < rawSegs.length; j++) {
      const s2 = rawSegs[j];
      const hit = segmentIntersectionT(s1.ax, s1.ay, s1.bx, s1.by, s2.ax, s2.ay, s2.bx, s2.by);
      if (hit) {
        if (hit.t > 0.005 && hit.t < 0.995) s1.splits.push(hit.t);
        if (hit.u > 0.005 && hit.u < 0.995) s2.splits.push(hit.u);
      } else {
        // Also catch T-junction endpoints landing within 12px of another road segment
        const p1a = pointToSegmentDist(s1.ax, s1.ay, s2.ax, s2.ay, s2.bx, s2.by);
        if (p1a.dist <= 12 && p1a.t > 0.005 && p1a.t < 0.995) s2.splits.push(p1a.t);
        const p1b = pointToSegmentDist(s1.bx, s1.by, s2.ax, s2.ay, s2.bx, s2.by);
        if (p1b.dist <= 12 && p1b.t > 0.005 && p1b.t < 0.995) s2.splits.push(p1b.t);
        const p2a = pointToSegmentDist(s2.ax, s2.ay, s1.ax, s1.ay, s1.bx, s1.by);
        if (p2a.dist <= 12 && p2a.t > 0.005 && p2a.t < 0.995) s1.splits.push(p2a.t);
        const p2b = pointToSegmentDist(s2.bx, s2.by, s1.ax, s1.ay, s1.bx, s1.by);
        if (p2b.dist <= 12 && p2b.t > 0.005 && p2b.t < 0.995) s1.splits.push(p2b.t);
      }
    }
  }

  const nodes: GraphNode[] = [];
  const nodeMap = new Map<string, number>();
  const segments: SegmentRec[] = [];

  for (const s of rawSegs) {
    s.splits.sort((a, b) => a - b);
    const dedup: number[] = [];
    for (const t of s.splits) {
      if (dedup.length === 0 || t - dedup[dedup.length - 1] > 0.004) dedup.push(t);
    }
    for (let k = 0; k < dedup.length - 1; k++) {
      const t0 = dedup[k];
      const t1 = dedup[k + 1];
      const ax = s.ax + (s.bx - s.ax) * t0;
      const ay = s.ay + (s.by - s.ay) * t0;
      const bx = s.ax + (s.bx - s.ax) * t1;
      const by = s.ay + (s.by - s.ay) * t1;
      const dist = Math.hypot(bx - ax, by - ay);
      if (dist < 1.5) continue;
      const nodeA = getOrCreateNode(nodes, nodeMap, ax, ay);
      const nodeB = getOrCreateNode(nodes, nodeMap, bx, by);
      if (nodeA === nodeB) continue;
      const w = dist * s.costWeight;
      const inTun = s.inTunnel || isPointInUnderseaTunnelCorridor((ax + bx) * 0.5, (ay + by) * 0.5, 2);
      nodes[nodeA].edges.push({ to: nodeB, weight: w, inTunnel: inTun, roadKind: s.roadKind });
      nodes[nodeB].edges.push({ to: nodeA, weight: w, inTunnel: inTun, roadKind: s.roadKind });
      segments.push({ ax, ay, bx, by, costWeight: s.costWeight, inTunnel: inTun, roadKind: s.roadKind, nodeA, nodeB });
    }
  }

  return { nodes, segments };
}

export function getWorldRoadGraph(): RoadGraph {
  if (!cachedGraph) cachedGraph = buildRoadGraph();
  return cachedGraph;
}

function isSegmentDryOrTunnel(ax: number, ay: number, bx: number, by: number): boolean {
  const len = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(2, Math.ceil(len / 45));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    if (isPointInOceanWater(x, y) && !isPointInUnderseaTunnelCorridor(x, y, 4)) return false;
    if (isPointInLakeWater(x, y)) return false;
  }
  return true;
}

function findNearestAnchorOnGraph(
  graph: RoadGraph,
  px: number,
  py: number,
): { seg: SegmentRec; projX: number; projY: number; dist: number; t: number } {
  let bestDry: { seg: SegmentRec; projX: number; projY: number; dist: number; t: number } | null = null;
  let bestAny: { seg: SegmentRec; projX: number; projY: number; dist: number; t: number } | null = null;

  for (const seg of graph.segments) {
    const p = pointToSegmentDist(px, py, seg.ax, seg.ay, seg.bx, seg.by);
    if (!bestAny || p.dist < bestAny.dist) {
      bestAny = { seg, projX: p.x, projY: p.y, dist: p.dist, t: p.t };
    }
    if (!bestDry || p.dist < bestDry.dist) {
      if (p.dist < 18 || isSegmentDryOrTunnel(px, py, p.x, p.y)) {
        bestDry = { seg, projX: p.x, projY: p.y, dist: p.dist, t: p.t };
      }
    }
  }
  return bestDry ?? bestAny!;
}

/**
 * Computes a real road-network A* route between two world coordinates.
 * Cross-zone trips between Alcalá (east) and Jerez/Área Sur/Bosque Perdido/Ganadería (west)
 * naturally route through the Túnel Submarino A-375.
 */
export function computeWorldRoute(
  fromX: number,
  fromY: number,
  destination: Pick<WorldPoiDef, 'id' | 'name' | 'category' | 'x' | 'y' | 'routeTargetX' | 'routeTargetY' | 'arrivalRadiusPx'>,
): ActiveNavigationRoute {
  const graph = getWorldRoadGraph();
  const tx = destination.routeTargetX ?? destination.x;
  const ty = destination.routeTargetY ?? destination.y;

  const startAnchor = findNearestAnchorOnGraph(graph, fromX, fromY);
  const goalAnchor = findNearestAnchorOnGraph(graph, tx, ty);

  // Clone adjacency conceptually via virtual start/goal nodes (indices N and N+1)
  const nBase = graph.nodes.length;
  const startId = nBase;
  const goalId = nBase + 1;

  const extraAdj = new Map<number, GraphEdge[]>();
  const addExtra = (u: number, v: number, w: number, inTunnel: boolean, roadKind: WorldRoadPolyline['kind']) => {
    let arr = extraAdj.get(u);
    if (!arr) {
      arr = [];
      extraAdj.set(u, arr);
    }
    arr.push({ to: v, weight: w, inTunnel, roadKind });
  };

  const linkVirtual = (
    vId: number,
    anchor: { seg: SegmentRec; projX: number; projY: number; t: number },
    reverse = false,
  ) => {
    const da = Math.hypot(anchor.projX - anchor.seg.ax, anchor.projY - anchor.seg.ay) * anchor.seg.costWeight;
    const db = Math.hypot(anchor.projX - anchor.seg.bx, anchor.projY - anchor.seg.by) * anchor.seg.costWeight;
    if (!reverse) {
      addExtra(vId, anchor.seg.nodeA, da, anchor.seg.inTunnel, anchor.seg.roadKind);
      addExtra(vId, anchor.seg.nodeB, db, anchor.seg.inTunnel, anchor.seg.roadKind);
    } else {
      addExtra(anchor.seg.nodeA, vId, da, anchor.seg.inTunnel, anchor.seg.roadKind);
      addExtra(anchor.seg.nodeB, vId, db, anchor.seg.inTunnel, anchor.seg.roadKind);
    }
  };

  linkVirtual(startId, startAnchor, false);
  linkVirtual(goalId, goalAnchor, true);

  // Direct link if both anchor onto the exact same segment
  if (startAnchor.seg === goalAnchor.seg) {
    const dSame =
      Math.hypot(goalAnchor.projX - startAnchor.projX, goalAnchor.projY - startAnchor.projY) *
      startAnchor.seg.costWeight;
    addExtra(startId, goalId, dSame, startAnchor.seg.inTunnel, startAnchor.seg.roadKind);
  }

  const getCoord = (id: number): [number, number] => {
    if (id === startId) return [startAnchor.projX, startAnchor.projY];
    if (id === goalId) return [goalAnchor.projX, goalAnchor.projY];
    const n = graph.nodes[id];
    return [n.x, n.y];
  };

  // A* search
  const gScore = new Float64Array(nBase + 2);
  gScore.fill(Infinity);
  const cameFrom = new Int32Array(nBase + 2);
  cameFrom.fill(-1);
  const closed = new Uint8Array(nBase + 2);

  gScore[startId] = 0;
  const open: Array<{ id: number; f: number }> = [
    { id: startId, f: Math.hypot(goalAnchor.projX - startAnchor.projX, goalAnchor.projY - startAnchor.projY) * 0.82 },
  ];

  let found = false;
  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const curr = open[bestIdx];
    open[bestIdx] = open[open.length - 1];
    open.pop();

    if (closed[curr.id]) continue;
    closed[curr.id] = 1;

    if (curr.id === goalId) {
      found = true;
      break;
    }

    const baseEdges = curr.id < nBase ? graph.nodes[curr.id].edges : [];
    const virtEdges = extraAdj.get(curr.id) ?? [];

    const visit = (e: GraphEdge) => {
      if (closed[e.to]) return;
      const tentativeG = gScore[curr.id] + e.weight;
      if (tentativeG < gScore[e.to]) {
        gScore[e.to] = tentativeG;
        cameFrom[e.to] = curr.id;
        const [nx, ny] = getCoord(e.to);
        const h = Math.hypot(goalAnchor.projX - nx, goalAnchor.projY - ny) * 0.82;
        open.push({ id: e.to, f: tentativeG + h });
      }
    };

    for (let i = 0; i < baseEdges.length; i++) visit(baseEdges[i]);
    for (let i = 0; i < virtEdges.length; i++) visit(virtEdges[i]);
  }

  const rawPts: [number, number][] = [[fromX, fromY]];
  if (found) {
    const rev: [number, number][] = [];
    let c = goalId;
    while (c !== -1) {
      rev.push(getCoord(c));
      if (c === startId) break;
      c = cameFrom[c];
    }
    rev.reverse();
    for (const p of rev) {
      const prev = rawPts[rawPts.length - 1];
      if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 4) {
        rawPts.push(p);
      }
    }
  }
  const lastRaw = rawPts[rawPts.length - 1];
  if (!lastRaw || Math.hypot(tx - lastRaw[0], ty - lastRaw[1]) > 4) {
    rawPts.push([tx, ty]);
  }

  // Resample evenly every ~32px for smooth terrain-hugging 3D trail ribbons
  const waypoints: WorldNavPoint[] = [];
  let totalDistancePx = 0;
  let usesUnderseaTunnel = false;

  for (let i = 0; i < rawPts.length; i++) {
    const [ax, ay] = rawPts[i];
    if (i === 0) {
      const inTunnel = isPointInUnderseaTunnelCorridor(ax, ay, 2);
      if (inTunnel) usesUnderseaTunnel = true;
      waypoints.push({ x: ax, y: ay, inTunnel });
      continue;
    }
    const [px, py] = rawPts[i - 1];
    const segLen = Math.hypot(ax - px, ay - py);
    if (segLen < 1) continue;
    totalDistancePx += segLen;
    const steps = Math.max(1, Math.ceil(segLen / 32));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const wx = px + (ax - px) * t;
      const wy = py + (ay - py) * t;
      const inTunnel = isPointInUnderseaTunnelCorridor(wx, wy, 2);
      if (inTunnel) usesUnderseaTunnel = true;
      waypoints.push({ x: wx, y: wy, inTunnel });
    }
  }

  let regionTransition: string | null = null;
  if (usesUnderseaTunnel) {
    regionTransition = 'Vía Túnel Submarino A-375';
  } else if (destination.id === 'region-bosque-perdido') {
    regionTransition = 'Entrada al portal del Bosque Perdido';
  } else if (destination.id === 'region-backdooms') {
    regionTransition = 'Entrada al umbral de Las BackDooms';
  } else if (destination.id === 'jerez-area-sur') {
    regionTransition = 'Acceso al Centro Comercial Área Sur';
  } else if (destination.id === 'mundo-saltarin') {
    regionTransition = 'Acceso por la tubería de Mundo Saltarín';
  } else if (destination.id === 'mina-sierra') {
    regionTransition = 'Entrada a la cueva de la Mina';
  }

  return {
    destinationId: destination.id,
    destinationName: destination.name,
    destinationCategory: destination.category,
    destinationX: tx,
    destinationY: ty,
    arrivalRadiusPx: destination.arrivalRadiusPx ?? 64,
    waypoints,
    totalDistancePx,
    totalDistanceMeters: Math.round(totalDistancePx * MAP_WORLD_SCALE),
    usesUnderseaTunnel,
    regionTransition,
    createdAtMs: Date.now(),
  };
}

/**
 * Projects the player's current world position onto the active route to measure
 * forward progress, remaining distance, and lateral deviation (for auto-reroute).
 */
export function projectOntoRoute(
  route: ActiveNavigationRoute,
  px: number,
  py: number,
  minStartIndex = 0,
): RouteProjection {
  const wps = route.waypoints;
  if (wps.length === 0) {
    const d = Math.hypot(route.destinationX - px, route.destinationY - py);
    return {
      closestIndex: 0,
      closestX: route.destinationX,
      closestY: route.destinationY,
      lateralDistPx: d,
      remainingDistancePx: d,
      remainingDistanceMeters: Math.round(d * MAP_WORLD_SCALE),
      distanceToGoalPx: d,
    };
  }

  const startIdx = Math.max(0, Math.min(wps.length - 1, minStartIndex));
  let bestIdx = startIdx;
  let bestDist = Infinity;
  let bestX = wps[startIdx].x;
  let bestY = wps[startIdx].y;

  // Search forward window first, then fallback to whole route if far off
  const windowEnd = Math.min(wps.length - 1, startIdx + 24);
  for (let i = startIdx; i < Math.max(startIdx + 1, windowEnd); i++) {
    const a = wps[i];
    const b = wps[Math.min(wps.length - 1, i + 1)];
    const p = pointToSegmentDist(px, py, a.x, a.y, b.x, b.y);
    if (p.dist < bestDist) {
      bestDist = p.dist;
      bestIdx = i;
      bestX = p.x;
      bestY = p.y;
    }
  }

  if (bestDist > 8) {
    for (let i = 0; i < wps.length - 1; i++) {
      const a = wps[i];
      const b = wps[i + 1];
      const p = pointToSegmentDist(px, py, a.x, a.y, b.x, b.y);
      if (p.dist < bestDist) {
        bestDist = p.dist;
        bestIdx = i;
        bestX = p.x;
        bestY = p.y;
      }
    }
  }

  let rem = Math.hypot(wps[Math.min(wps.length - 1, bestIdx + 1)].x - bestX, wps[Math.min(wps.length - 1, bestIdx + 1)].y - bestY);
  for (let i = bestIdx + 1; i < wps.length - 1; i++) {
    rem += Math.hypot(wps[i + 1].x - wps[i].x, wps[i + 1].y - wps[i].y);
  }
  const distGoal = Math.hypot(route.destinationX - px, route.destinationY - py);

  return {
    closestIndex: bestIdx,
    closestX: bestX,
    closestY: bestY,
    lateralDistPx: bestDist,
    remainingDistancePx: rem,
    remainingDistanceMeters: Math.round(rem * MAP_WORLD_SCALE),
    distanceToGoalPx: distGoal,
  };
}

export function getWorldMapBounds() {
  return {
    minX: WORLD_MIN_X,
    maxX: WORLD_MAX_X,
    minY: WORLD_MIN_Y,
    maxY: WORLD_MAX_Y,
    width: WORLD_MAX_X - WORLD_MIN_X,
    height: WORLD_MAX_Y - WORLD_MIN_Y,
  };
}

/**
 * Helper exported for the map canvas to draw Alcalá's east shore safely.
 */
export { getOceanShoreX, LAKE_CENTER, LIVESTOCK_ZONE_BOUNDS, LANDMARK_BY_ID, WEST_PLAINS_SPOT };
