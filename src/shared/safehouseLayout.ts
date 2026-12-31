/**
 * Pure spatial architecture, PBR finish catalog, furniture catalog,
 * expansion wing definitions, collision validation, portal room visibility,
 * and serialization helpers for the multi-room 3D Safehouse interior.
 *
 * Kept strictly decoupled from React, Three.js, and existing economy
 * modules so it can be unit-tested with node:test and reused on both
 * client and server (single source of truth for prices & validation).
 */

export type SafehouseRoomId =
  | 'living'
  | 'grow'
  | 'vault'
  | 'garage'
  | 'lounge'
  | 'studio'
  | 'kitchen'
  | 'bathroom'
  | 'gym'
  | 'cinema';

export type SafehouseExpansionId =
  | 'lounge'
  | 'studio'
  | 'kitchen'
  | 'bathroom'
  | 'gym'
  | 'cinema';

export type SafehouseLightingMood = 'warm' | 'day' | 'night';

export type WallPatternKind =
  | 'abandoned'
  | 'plaster'
  | 'concrete'
  | 'wood_slats'
  | 'painted'
  | 'marble'
  | 'brick'
  | 'mylar'
  | 'wainscot'
  | 'zellige'
  | 'acoustic_dark';

export type FloorPatternKind =
  | 'worn_subfloor'
  | 'parquet'
  | 'travertine'
  | 'concrete'
  | 'epoxy'
  | 'terracotta'
  | 'slate'
  | 'walnut'
  | 'herringbone'
  | 'hydraulic'
  | 'gym_rubber'
  | 'carpet'
  | 'checker';

export interface SurfaceFinishDef {
  id: string;
  name: string;
  price: number;
  baseColor: string;
  secondaryColor: string;
  roughness: number;
  metalness: number;
  bumpScale: number;
  pattern: WallPatternKind | FloorPatternKind;
  /** True only for the derelict starter condition finishes. */
  isStarterAbandoned?: boolean;
}

export interface RoomRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface DoorwayDef {
  id: string;
  from: SafehouseRoomId;
  to: SafehouseRoomId;
  /** Axis-aligned open passage rectangle (walking clearance). */
  rect: RoomRect;
  orientation: 'ns' | 'ew';
  /** If defined, doorway stays blocked until that expansion wing is unlocked. */
  requiresExpansion?: SafehouseExpansionId;
}

export interface RoomDef {
  id: SafehouseRoomId;
  name: string;
  shortName: string;
  description: string;
  bounds: RoomRect;
  ceilingY: number;
  areaSqm: number;
  defaultWallFinish: string;
  defaultFloorFinish: string;
  /** Directly connected rooms used for graph navigation. */
  adjacentRooms: SafehouseRoomId[];
  /** True for base rooms, false for purchasable annex wings. */
  isBaseRoom: boolean;
  spawnPoint: { x: number; z: number; yaw: number };
}

export interface ReservedSocketZone {
  id: string;
  roomId: SafehouseRoomId;
  label: string;
  rect: RoomRect;
  kind: 'grow' | 'vault' | 'garage' | 'doorway' | 'exit';
}

export type DecorCategory =
  | 'asientos'
  | 'mesas'
  | 'ocio'
  | 'cocina'
  | 'bano'
  | 'gym'
  | 'cine'
  | 'iluminacion'
  | 'almacenaje'
  | 'decoracion'
  | 'taller';

export interface DecorCatalogItem {
  id: string;
  name: string;
  category: DecorCategory;
  price: number;
  /** Footprint in meters at rotation 0 (centered on item pivot). */
  width: number;
  depth: number;
  height: number;
  /** Floor-placed props rest at y=0; rugs sit flat at y=0.024. */
  placement: 'floor' | 'rug' | 'wall';
  accentColor: string;
  description: string;
}

export interface PlacedDecorItem {
  instanceId: string;
  catalogId: string;
  x: number;
  z: number;
  /** Quarter turns (0, 1, 2, 3) => 0°, 90°, 180°, 270°. */
  rotSteps: 0 | 1 | 2 | 3;
  roomId: SafehouseRoomId;
}

export interface ExpansionWingDef {
  id: SafehouseExpansionId;
  name: string;
  subtitle: string;
  description: string;
  areaSqm: number;
  price: number;
  roomId: SafehouseExpansionId;
  parentRoom: SafehouseRoomId;
  doorCenter: { x: number; z: number };
  doorOrientation: 'ns' | 'ew';
  /** Rotation around Y so plaque faces into the parent room. */
  doorRotY: number;
  accentColor: string;
  shortTitle: string;
}

export interface RoomFinishState {
  wall: string;
  floor: string;
}

export interface SafehouseLayoutState {
  version: 2;
  lightingMood: SafehouseLightingMood;
  unlockedExpansions: SafehouseExpansionId[];
  ownedCatalogIds: string[];
  ownedWallFinishes: string[];
  ownedFloorFinishes: string[];
  roomFinishes: Record<SafehouseRoomId, RoomFinishState>;
  placedItems: PlacedDecorItem[];
}

export interface PlacementValidationResult {
  valid: boolean;
  reason?: string;
  roomId: SafehouseRoomId | null;
}

export const HOUSE_GRID_STEP = 0.5;
export const MAX_PLACED_DECOR_ITEMS = 120;

export const ROOM_DEFS: Record<SafehouseRoomId, RoomDef> = {
  living: {
    id: 'living',
    name: 'Recibidor y Salón Principal',
    shortName: 'Salón',
    description: 'Salón principal vacío listo para reformar desde cero y conectar con todas tus estancias.',
    bounds: { minX: -5.5, maxX: 5.5, minZ: -4.0, maxZ: 4.5 },
    ceilingY: 3.65,
    areaSqm: 94,
    defaultWallFinish: 'abandoned_plaster',
    defaultFloorFinish: 'worn_subfloor',
    adjacentRooms: ['grow', 'vault', 'garage', 'lounge', 'studio'],
    isBaseRoom: true,
    spawnPoint: { x: 0, z: 2.35, yaw: 0 },
  },
  grow: {
    id: 'grow',
    name: 'Cuarto de Cultivo 3D',
    shortName: 'Cultivo',
    description: 'Sala climatizada con 3 macetas en tiempo real, ventilación y LED de espectro completo.',
    bounds: { minX: -4.2, maxX: 4.2, minZ: -10.8, maxZ: -4.0 },
    ceilingY: 3.55,
    areaSqm: 57,
    defaultWallFinish: 'mylar_pro',
    defaultFloorFinish: 'polished_concrete',
    adjacentRooms: ['living', 'kitchen', 'bathroom'],
    isBaseRoom: true,
    spawnPoint: { x: 0, z: -5.5, yaw: 0 },
  },
  vault: {
    id: 'vault',
    name: 'Cámara Acorazada y Monedas',
    shortName: 'Cámara',
    description: 'Estancia blindada con puerta circular de acero, lingotes y mesa de recuento.',
    bounds: { minX: -12.0, maxX: -5.5, minZ: -3.2, maxZ: 3.2 },
    ceilingY: 3.45,
    areaSqm: 42,
    defaultWallFinish: 'armored_concrete',
    defaultFloorFinish: 'black_slate',
    adjacentRooms: ['living'],
    isBaseRoom: true,
    spawnPoint: { x: -7.1, z: 0.4, yaw: Math.PI / 2 },
  },
  garage: {
    id: 'garage',
    name: 'Taller de Coches y Garaje',
    shortName: 'Taller',
    description: 'Bahía industrial con suelo epoxi, elevador hidráulico y tu vehículo activo.',
    bounds: { minX: 5.5, maxX: 14.5, minZ: -4.2, maxZ: 4.2 },
    ceilingY: 4.05,
    areaSqm: 76,
    defaultWallFinish: 'raw_concrete',
    defaultFloorFinish: 'garage_epoxy',
    adjacentRooms: ['living', 'gym', 'cinema'],
    isBaseRoom: true,
    spawnPoint: { x: 6.65, z: 1.95, yaw: -1.16 },
  },
  lounge: {
    id: 'lounge',
    name: 'Anexo I · Sala Lounge',
    shortName: 'Lounge',
    description: 'Ampliación suroeste con chimenea cálida y espacio amplio para sofá y barra.',
    bounds: { minX: -6.2, maxX: -0.6, minZ: 4.5, maxZ: 10.9 },
    ceilingY: 3.55,
    areaSqm: 36,
    defaultWallFinish: 'abandoned_plaster',
    defaultFloorFinish: 'worn_subfloor',
    adjacentRooms: ['living'],
    isBaseRoom: false,
    spawnPoint: { x: -3.25, z: 6.2, yaw: Math.PI },
  },
  studio: {
    id: 'studio',
    name: 'Anexo II · Galería VIP',
    shortName: 'Galería',
    description: 'Ampliación sureste lista para vitrinas de colección, arte y estudio personal.',
    bounds: { minX: 0.6, maxX: 6.2, minZ: 4.5, maxZ: 10.9 },
    ceilingY: 3.55,
    areaSqm: 36,
    defaultWallFinish: 'abandoned_plaster',
    defaultFloorFinish: 'worn_subfloor',
    adjacentRooms: ['living'],
    isBaseRoom: false,
    spawnPoint: { x: 3.25, z: 6.2, yaw: Math.PI },
  },
  kitchen: {
    id: 'kitchen',
    name: 'Cocina Moderna y Comedor',
    shortName: 'Cocina',
    description: 'Estancia vacía lista para reformar y montar tu cocina, isla y comedor a tu gusto.',
    bounds: { minX: -11.4, maxX: -4.2, minZ: -10.6, maxZ: -4.4 },
    ceilingY: 3.55,
    areaSqm: 45,
    defaultWallFinish: 'abandoned_plaster',
    defaultFloorFinish: 'worn_subfloor',
    adjacentRooms: ['grow'],
    isBaseRoom: false,
    spawnPoint: { x: -5.8, z: -5.8, yaw: Math.PI / 2 },
  },
  bathroom: {
    id: 'bathroom',
    name: 'Baño Spa de Lujo',
    shortName: 'Baño',
    description: 'Estancia vacía lista para reformar y decorar tu baño spa, bañera y ducha.',
    bounds: { minX: 4.2, maxX: 11.4, minZ: -10.6, maxZ: -4.4 },
    ceilingY: 3.55,
    areaSqm: 45,
    defaultWallFinish: 'abandoned_plaster',
    defaultFloorFinish: 'worn_subfloor',
    adjacentRooms: ['grow'],
    isBaseRoom: false,
    spawnPoint: { x: 5.8, z: -5.8, yaw: -Math.PI / 2 },
  },
  gym: {
    id: 'gym',
    name: 'Sala de Gym Pro',
    shortName: 'Gym',
    description: 'Estancia vacía de 56 m² lista para reformar y equipar tu gimnasio privado.',
    bounds: { minX: 6.5, maxX: 14.5, minZ: 4.2, maxZ: 11.2 },
    ceilingY: 3.85,
    areaSqm: 56,
    defaultWallFinish: 'abandoned_plaster',
    defaultFloorFinish: 'worn_subfloor',
    adjacentRooms: ['garage'],
    isBaseRoom: false,
    spawnPoint: { x: 10.0, z: 5.9, yaw: Math.PI },
  },
  cinema: {
    id: 'cinema',
    name: 'Salón XL y Cine Privado',
    shortName: 'Cine XL',
    description: 'Gran sala vacía de 63 m² lista para reformar y decorar a tu gusto.',
    bounds: { minX: 14.5, maxX: 22.0, minZ: -4.2, maxZ: 4.2 },
    ceilingY: 4.05,
    areaSqm: 63,
    defaultWallFinish: 'abandoned_plaster',
    defaultFloorFinish: 'worn_subfloor',
    adjacentRooms: ['garage'],
    isBaseRoom: false,
    spawnPoint: { x: 16.3, z: 0, yaw: -Math.PI / 2 },
  },
};

export const ROOM_ORDER: SafehouseRoomId[] = [
  'living',
  'grow',
  'vault',
  'garage',
  'lounge',
  'studio',
  'kitchen',
  'bathroom',
  'gym',
  'cinema',
];

/** Wide framed doorways (>= 1.8m wide for generous interior camera clearance). */
export const DOORWAY_DEFS: DoorwayDef[] = [
  {
    id: 'living_grow',
    from: 'living',
    to: 'grow',
    rect: { minX: -1.45, maxX: 1.45, minZ: -4.4, maxZ: -3.6 },
    orientation: 'ns',
  },
  {
    id: 'living_vault',
    from: 'living',
    to: 'vault',
    rect: { minX: -5.9, maxX: -5.1, minZ: -1.35, maxZ: 1.35 },
    orientation: 'ew',
  },
  {
    id: 'living_garage',
    from: 'living',
    to: 'garage',
    rect: { minX: 5.1, maxX: 5.9, minZ: -1.65, maxZ: 1.65 },
    orientation: 'ew',
  },
  {
    id: 'living_lounge',
    from: 'living',
    to: 'lounge',
    rect: { minX: -4.45, maxX: -2.05, minZ: 4.1, maxZ: 4.9 },
    orientation: 'ns',
    requiresExpansion: 'lounge',
  },
  {
    id: 'living_studio',
    from: 'living',
    to: 'studio',
    rect: { minX: 2.05, maxX: 4.45, minZ: 4.1, maxZ: 4.9 },
    orientation: 'ns',
    requiresExpansion: 'studio',
  },
  {
    id: 'grow_kitchen',
    from: 'grow',
    to: 'kitchen',
    rect: { minX: -4.6, maxX: -3.8, minZ: -6.4, maxZ: -4.5 },
    orientation: 'ew',
    requiresExpansion: 'kitchen',
  },
  {
    id: 'grow_bathroom',
    from: 'grow',
    to: 'bathroom',
    rect: { minX: 3.8, maxX: 4.6, minZ: -6.4, maxZ: -4.5 },
    orientation: 'ew',
    requiresExpansion: 'bathroom',
  },
  {
    id: 'garage_gym',
    from: 'garage',
    to: 'gym',
    rect: { minX: 8.8, maxX: 11.2, minZ: 3.8, maxZ: 4.6 },
    orientation: 'ns',
    requiresExpansion: 'gym',
  },
  {
    id: 'garage_cinema',
    from: 'garage',
    to: 'cinema',
    rect: { minX: 14.1, maxX: 14.9, minZ: -1.3, maxZ: 1.3 },
    orientation: 'ew',
    requiresExpansion: 'cinema',
  },
];

export const EXPANSION_WINGS: ExpansionWingDef[] = [
  {
    id: 'lounge',
    name: 'Anexo I · Sala Lounge',
    subtitle: '+36 m² · Zona chill y barra',
    description: 'Desbloquea una estancia suroeste con chimenea eléctrica y espacio extra para decorar.',
    areaSqm: 36,
    price: 45000,
    roomId: 'lounge',
    parentRoom: 'living',
    doorCenter: { x: -3.25, z: 4.5 },
    doorOrientation: 'ns',
    doorRotY: Math.PI,
    accentColor: '#A855F7',
    shortTitle: 'ANEXO LOUNGE',
  },
  {
    id: 'studio',
    name: 'Anexo II · Galería VIP',
    subtitle: '+36 m² · Estudio y vitrinas',
    description: 'Desbloquea un anexo sureste con iluminación de galería y pedestal para trofeos.',
    areaSqm: 36,
    price: 65000,
    roomId: 'studio',
    parentRoom: 'living',
    doorCenter: { x: 3.25, z: 4.5 },
    doorOrientation: 'ns',
    doorRotY: Math.PI,
    accentColor: '#38BDF8',
    shortTitle: 'GALERÍA VIP',
  },
  {
    id: 'kitchen',
    name: 'Cocina Moderna',
    subtitle: '+45 m² · Isla, horno y comedor',
    description: 'Amplía la casa desde Cultivo con una cocina luminosa en azulejo zellige e hidráulico.',
    areaSqm: 45,
    price: 75000,
    roomId: 'kitchen',
    parentRoom: 'grow',
    doorCenter: { x: -4.2, z: -5.45 },
    doorOrientation: 'ew',
    doorRotY: Math.PI / 2,
    accentColor: '#F59E0B',
    shortTitle: 'COCINA',
  },
  {
    id: 'bathroom',
    name: 'Baño Spa de Lujo',
    subtitle: '+45 m² · Bañera, ducha y mármol',
    description: 'Abre un cuarto de baño spa revestido en mármol Calacatta y travertino natural.',
    areaSqm: 45,
    price: 85000,
    roomId: 'bathroom',
    parentRoom: 'grow',
    doorCenter: { x: 4.2, z: -5.45 },
    doorOrientation: 'ew',
    doorRotY: -Math.PI / 2,
    accentColor: '#22D3EE',
    shortTitle: 'BAÑO SPA',
  },
  {
    id: 'gym',
    name: 'Sala de Gym Pro',
    subtitle: '+56 m² · Cardio, pesas y espejo',
    description: 'Abre un gimnasio completo anexo al taller con suelo de caucho absorbente.',
    areaSqm: 56,
    price: 110000,
    roomId: 'gym',
    parentRoom: 'garage',
    doorCenter: { x: 10.0, z: 4.2 },
    doorOrientation: 'ns',
    doorRotY: Math.PI,
    accentColor: '#EF4444',
    shortTitle: 'GYM PRO',
  },
  {
    id: 'cinema',
    name: 'Salón XL · Cine Privado',
    subtitle: '+63 m² · Pantalla 4K y butacas',
    description: 'Añade un salón cine XXL con paneles acústicos y moqueta de sala profesional.',
    areaSqm: 63,
    price: 140000,
    roomId: 'cinema',
    parentRoom: 'garage',
    doorCenter: { x: 14.5, z: 0 },
    doorOrientation: 'ew',
    doorRotY: -Math.PI / 2,
    accentColor: '#F43F5E',
    shortTitle: 'CINE XL',
  },
];

export const RESERVED_ZONES: ReservedSocketZone[] = [
  {
    id: 'reserve_grow_bay',
    roomId: 'grow',
    label: 'Bancada de cultivo',
    rect: { minX: -3.35, maxX: 3.35, minZ: -10.35, maxZ: -6.65 },
    kind: 'grow',
  },
  {
    id: 'reserve_vault_bay',
    roomId: 'vault',
    label: 'Cámara acorazada y mesa de recuento',
    rect: { minX: -11.9, maxX: -7.55, minZ: -2.6, maxZ: 2.6 },
    kind: 'vault',
  },
  {
    id: 'reserve_garage_lift',
    roomId: 'garage',
    label: 'Elevador de taller',
    rect: { minX: 7.45, maxX: 13.4, minZ: -2.55, maxZ: 2.55 },
    kind: 'garage',
  },
  {
    id: 'reserve_front_exit',
    roomId: 'living',
    label: 'Puerta de entrada a Alcalá',
    rect: { minX: -1.4, maxX: 1.4, minZ: 3.15, maxZ: 4.55 },
    kind: 'exit',
  },
  ...DOORWAY_DEFS.map<ReservedSocketZone>((d) => ({
    id: `reserve_door_${d.id}`,
    roomId: d.from,
    label: 'Paso de puerta',
    rect: {
      minX: d.rect.minX - 0.3,
      maxX: d.rect.maxX + 0.3,
      minZ: d.rect.minZ - 0.3,
      maxZ: d.rect.maxZ + 0.3,
    },
    kind: 'doorway',
  })),
];

/** Wall finishes (starter abandoned finish is free; all renovations ~3.5x priced). */
export const WALL_FINISHES: SurfaceFinishDef[] = [
  {
    id: 'abandoned_plaster',
    name: 'Yeso Descuidado',
    price: 0,
    baseColor: '#7D766B',
    secondaryColor: '#4E463B',
    roughness: 0.96,
    metalness: 0.01,
    bumpScale: 0.055,
    pattern: 'abandoned',
    isStarterAbandoned: true,
  },
  {
    id: 'warm_plaster',
    name: 'Estuco Cálido',
    price: 2300,
    baseColor: '#CFC4B0',
    secondaryColor: '#B8AB94',
    roughness: 0.86,
    metalness: 0.02,
    bumpScale: 0.018,
    pattern: 'plaster',
  },
  {
    id: 'sage_plaster',
    name: 'Salvia Mate',
    price: 3200,
    baseColor: '#8B9A85',
    secondaryColor: '#73826D',
    roughness: 0.82,
    metalness: 0.02,
    bumpScale: 0.016,
    pattern: 'plaster',
  },
  {
    id: 'terracotta_lime',
    name: 'Cal Terracota',
    price: 4000,
    baseColor: '#B66A52',
    secondaryColor: '#94513D',
    roughness: 0.88,
    metalness: 0.02,
    bumpScale: 0.022,
    pattern: 'plaster',
  },
  {
    id: 'olive_paint',
    name: 'Verde Alcornoque',
    price: 4400,
    baseColor: '#4B5D47',
    secondaryColor: '#3B4B38',
    roughness: 0.78,
    metalness: 0.04,
    bumpScale: 0.012,
    pattern: 'painted',
  },
  {
    id: 'midnight_blue',
    name: 'Azul Noche',
    price: 4700,
    baseColor: '#25354A',
    secondaryColor: '#1B2838',
    roughness: 0.72,
    metalness: 0.06,
    bumpScale: 0.012,
    pattern: 'painted',
  },
  {
    id: 'raw_concrete',
    name: 'Hormigón Industrial',
    price: 3000,
    baseColor: '#4B5054',
    secondaryColor: '#3A3E42',
    roughness: 0.82,
    metalness: 0.1,
    bumpScale: 0.025,
    pattern: 'concrete',
  },
  {
    id: 'armored_concrete',
    name: 'Hormigón Blindado',
    price: 4200,
    baseColor: '#2E363A',
    secondaryColor: '#21282C',
    roughness: 0.76,
    metalness: 0.18,
    bumpScale: 0.026,
    pattern: 'concrete',
  },
  {
    id: 'mylar_pro',
    name: 'Mylar Reflector',
    price: 5100,
    baseColor: '#BCC4C8',
    secondaryColor: '#98A2A8',
    roughness: 0.34,
    metalness: 0.82,
    bumpScale: 0.022,
    pattern: 'mylar',
  },
  {
    id: 'zellige_white',
    name: 'Azulejo Zellige Blanco',
    price: 6800,
    baseColor: '#E5E1D8',
    secondaryColor: '#C8C1B4',
    roughness: 0.22,
    metalness: 0.06,
    bumpScale: 0.032,
    pattern: 'zellige',
  },
  {
    id: 'sage_tile',
    name: 'Azulejo Zellige Salvia',
    price: 7200,
    baseColor: '#769285',
    secondaryColor: '#5B7669',
    roughness: 0.2,
    metalness: 0.08,
    bumpScale: 0.032,
    pattern: 'zellige',
  },
  {
    id: 'andalusian_brick',
    name: 'Ladrillo Artesanal',
    price: 6500,
    baseColor: '#8F4E38',
    secondaryColor: '#663426',
    roughness: 0.9,
    metalness: 0.02,
    bumpScale: 0.045,
    pattern: 'brick',
  },
  {
    id: 'walnut_wainscot',
    name: 'Nogal Moldurado',
    price: 7700,
    baseColor: '#5B3E2B',
    secondaryColor: '#3C2719',
    roughness: 0.56,
    metalness: 0.06,
    bumpScale: 0.036,
    pattern: 'wainscot',
  },
  {
    id: 'acoustic_oak',
    name: 'Panel Acústico Roble',
    price: 8600,
    baseColor: '#8A6340',
    secondaryColor: '#2A1F17',
    roughness: 0.62,
    metalness: 0.08,
    bumpScale: 0.04,
    pattern: 'wood_slats',
  },
  {
    id: 'cinema_acoustic',
    name: 'Panel Cine Antracita',
    price: 9400,
    baseColor: '#202229',
    secondaryColor: '#121318',
    roughness: 0.92,
    metalness: 0.04,
    bumpScale: 0.038,
    pattern: 'acoustic_dark',
  },
  {
    id: 'calacatta_marble',
    name: 'Mármol Calacatta Oro',
    price: 11800,
    baseColor: '#EAE6DE',
    secondaryColor: '#C5A059',
    roughness: 0.16,
    metalness: 0.1,
    bumpScale: 0.008,
    pattern: 'marble',
  },
  {
    id: 'dark_marble',
    name: 'Mármol Negro Veta',
    price: 11900,
    baseColor: '#20242A',
    secondaryColor: '#9CA3AF',
    roughness: 0.2,
    metalness: 0.15,
    bumpScale: 0.008,
    pattern: 'marble',
  },
];

/** Floor finishes (derelict subfloor is free; all renovations ~3.5x priced). */
export const FLOOR_FINISHES: SurfaceFinishDef[] = [
  {
    id: 'worn_subfloor',
    name: 'Solera Agrietada',
    price: 0,
    baseColor: '#56524B',
    secondaryColor: '#36322D',
    roughness: 0.96,
    metalness: 0.02,
    bumpScale: 0.055,
    pattern: 'worn_subfloor',
    isStarterAbandoned: true,
  },
  {
    id: 'polished_concrete',
    name: 'Hormigón Pulido',
    price: 3000,
    baseColor: '#3B4140',
    secondaryColor: '#2B3030',
    roughness: 0.56,
    metalness: 0.12,
    bumpScale: 0.018,
    pattern: 'concrete',
  },
  {
    id: 'oak_parquet',
    name: 'Parquet Roble',
    price: 3150,
    baseColor: '#8C623E',
    secondaryColor: '#6B4729',
    roughness: 0.52,
    metalness: 0.04,
    bumpScale: 0.016,
    pattern: 'parquet',
  },
  {
    id: 'garage_epoxy',
    name: 'Epoxi Industrial',
    price: 4000,
    baseColor: '#252A28',
    secondaryColor: '#1B1F1D',
    roughness: 0.3,
    metalness: 0.26,
    bumpScale: 0.012,
    pattern: 'epoxy',
  },
  {
    id: 'terracotta_tile',
    name: 'Terracota Andaluza',
    price: 4400,
    baseColor: '#A15A3E',
    secondaryColor: '#7A3E28',
    roughness: 0.72,
    metalness: 0.02,
    bumpScale: 0.022,
    pattern: 'terracotta',
  },
  {
    id: 'black_slate',
    name: 'Pizarra Negra',
    price: 5100,
    baseColor: '#242B2E',
    secondaryColor: '#191E21',
    roughness: 0.44,
    metalness: 0.34,
    bumpScale: 0.02,
    pattern: 'slate',
  },
  {
    id: 'gym_rubber',
    name: 'Caucho Gym Pro',
    price: 5600,
    baseColor: '#1C1E22',
    secondaryColor: '#3B4252',
    roughness: 0.86,
    metalness: 0.04,
    bumpScale: 0.026,
    pattern: 'gym_rubber',
  },
  {
    id: 'walnut_floor',
    name: 'Madera Nogal',
    price: 5800,
    baseColor: '#4E3422',
    secondaryColor: '#362216',
    roughness: 0.46,
    metalness: 0.05,
    bumpScale: 0.015,
    pattern: 'walnut',
  },
  {
    id: 'checker_tile',
    name: 'Damero Mármol B/N',
    price: 6900,
    baseColor: '#E8E4DC',
    secondaryColor: '#1E2124',
    roughness: 0.22,
    metalness: 0.08,
    bumpScale: 0.01,
    pattern: 'checker',
  },
  {
    id: 'andalusian_hydraulic',
    name: 'Hidráulico Andaluz',
    price: 7200,
    baseColor: '#D6CFC0',
    secondaryColor: '#2B4C5E',
    roughness: 0.48,
    metalness: 0.04,
    bumpScale: 0.016,
    pattern: 'hydraulic',
  },
  {
    id: 'herringbone_oak',
    name: 'Espiga Roble',
    price: 7500,
    baseColor: '#A07449',
    secondaryColor: '#7C5430',
    roughness: 0.42,
    metalness: 0.06,
    bumpScale: 0.018,
    pattern: 'herringbone',
  },
  {
    id: 'cinema_carpet',
    name: 'Moqueta Cine Terciopelo',
    price: 7800,
    baseColor: '#4B1D24',
    secondaryColor: '#2D1015',
    roughness: 0.96,
    metalness: 0.0,
    bumpScale: 0.028,
    pattern: 'carpet',
  },
  {
    id: 'travertine_marble',
    name: 'Mármol Travertino',
    price: 9100,
    baseColor: '#CFC6B6',
    secondaryColor: '#B5A894',
    roughness: 0.22,
    metalness: 0.08,
    bumpScale: 0.008,
    pattern: 'travertine',
  },
];

/**
 * Curated 49-item sculpted PBR catalog (Living, Kitchen, Bathroom, Gym, Cinema, Workshop).
 * Prices scaled ~3.5x to create a rewarding long-term renovation journey from scratch.
 */
export const DECOR_CATALOG: DecorCatalogItem[] = [
  // Asientos
  {
    id: 'sofa_l',
    name: 'Sofá Bouclé Modular L',
    category: 'asientos',
    price: 8400,
    width: 2.6,
    depth: 1.5,
    height: 0.86,
    placement: 'floor',
    accentColor: '#6E7F6B',
    description: 'Cojines biselados en bouclé, manta tejida y patas torneadas de nogal.',
  },
  {
    id: 'armchair_leather',
    name: 'Sillón Cuero Coñac',
    category: 'asientos',
    price: 4000,
    width: 0.95,
    depth: 0.9,
    height: 0.88,
    placement: 'floor',
    accentColor: '#8B4F2B',
    description: 'Asiento acolchado en cuero envejecido con brazos curvos y estructura negra.',
  },
  {
    id: 'lounge_chair',
    name: 'Butaca Curva Terciopelo',
    category: 'asientos',
    price: 3400,
    width: 0.88,
    depth: 0.86,
    height: 0.8,
    placement: 'floor',
    accentColor: '#3B5C6B',
    description: 'Respaldo envolvente esculpido en terciopelo azul petróleo y base latón.',
  },
  {
    id: 'pouf_knit',
    name: 'Puf Punto Redondo',
    category: 'asientos',
    price: 1700,
    width: 0.65,
    depth: 0.65,
    height: 0.45,
    placement: 'floor',
    accentColor: '#C5B6A0',
    description: 'Puf mullido trenzado en tono arena ideal junto a mesas de centro.',
  },
  {
    id: 'gaming_chair',
    name: 'Silla Ergonómica Pro',
    category: 'asientos',
    price: 4800,
    width: 0.72,
    depth: 0.72,
    height: 1.24,
    placement: 'floor',
    accentColor: '#1F2937',
    description: 'Estrella de cinco ruedas cromadas, respaldo curvado y cojín lumbar.',
  },

  // Mesas & Credenzas
  {
    id: 'coffee_table',
    name: 'Mesa Centro Oval Nogal',
    category: 'mesas',
    price: 3000,
    width: 1.4,
    depth: 0.82,
    height: 0.45,
    placement: 'floor',
    accentColor: '#5C3A21',
    description: 'Tablero oval biselado con bandeja inferior, libros y jarrón cerámico.',
  },
  {
    id: 'round_marble_table',
    name: 'Mesa Redonda Mármol',
    category: 'mesas',
    price: 4100,
    width: 1.0,
    depth: 1.0,
    height: 0.48,
    placement: 'floor',
    accentColor: '#DDD5C7',
    description: 'Sobre circular de travertino pulido con pedestal estriado en latón.',
  },
  {
    id: 'tv_credenza',
    name: 'Mueble TV + OLED 65"',
    category: 'mesas',
    price: 14700,
    width: 2.2,
    depth: 0.58,
    height: 1.55,
    placement: 'floor',
    accentColor: '#7A5438',
    description: 'Credenza alistonada curva de roble, barra de sonido y pantalla 4K.',
  },
  {
    id: 'gaming_desk',
    name: 'Setup Doble Monitor',
    category: 'mesas',
    price: 12600,
    width: 1.8,
    depth: 0.78,
    height: 1.32,
    placement: 'floor',
    accentColor: '#38BDF8',
    description: 'Escritorio nogal con doble pantalla curva, torre PC RGB y teclado mecánico.',
  },
  {
    id: 'bar_table',
    name: 'Barra Lounge Mármol',
    category: 'mesas',
    price: 9300,
    width: 2.0,
    depth: 0.78,
    height: 1.06,
    placement: 'floor',
    accentColor: '#2A2522',
    description: 'Mostrador curvo acanalado, encimera de mármol negro, copas y botellas.',
  },

  // Ocio & Tecnología
  {
    id: 'smart_tv_stand',
    name: 'Smart TV 4K 75" Cine',
    category: 'ocio',
    price: 18900,
    width: 2.1,
    depth: 0.55,
    height: 1.72,
    placement: 'floor',
    accentColor: '#0EA5E9',
    description: 'Pantalla OLED panorámica en soporte caballete con barra de sonido y subwoofer.',
  },
  {
    id: 'fireplace_modern',
    name: 'Chimenea Piedra & Fuego',
    category: 'ocio',
    price: 11900,
    width: 1.7,
    depth: 0.62,
    height: 1.25,
    placement: 'floor',
    accentColor: '#F97316',
    description: 'Hogar esculpido con repisa de mármol, troncos de encina y brasas vivas.',
  },
  {
    id: 'vinyl_console',
    name: 'Tocadiscos Hi-Fi & LP',
    category: 'ocio',
    price: 7900,
    width: 1.35,
    depth: 0.5,
    height: 0.96,
    placement: 'floor',
    accentColor: '#B45309',
    description: 'Consola vintage con plato giratorio, brazo de latón, altavoces y vinilos.',
  },
  {
    id: 'arcade_cabinet',
    name: 'Recreativa Retro Arcade',
    category: 'ocio',
    price: 13600,
    width: 0.78,
    depth: 0.82,
    height: 1.82,
    placement: 'floor',
    accentColor: '#EC4899',
    description: 'Mueble clásico curvado con marquesina iluminada, CRT y joysticks.',
  },
  {
    id: 'pool_table',
    name: 'Mesa de Billar Clásica',
    category: 'ocio',
    price: 21700,
    width: 2.55,
    depth: 1.45,
    height: 0.86,
    placement: 'floor',
    accentColor: '#0F766E',
    description: 'Paño verde esmeralda, bandas de nogal, troneras de latón, bolas y tacos.',
  },

  // Cocina Moderna
  {
    id: 'kitchen_island',
    name: 'Isla Cocina Mármol',
    category: 'cocina',
    price: 14500,
    width: 2.3,
    depth: 1.05,
    height: 0.95,
    placement: 'floor',
    accentColor: '#E5E1D8',
    description: 'Isla cascada en mármol Calacatta, frentes acanalados de roble y grifo de latón.',
  },
  {
    id: 'kitchen_sink_cabinet',
    name: 'Módulo Fregadero Roble',
    category: 'cocina',
    price: 7800,
    width: 1.8,
    depth: 0.68,
    height: 0.92,
    placement: 'floor',
    accentColor: '#6E5035',
    description: 'Mueble bajo con seno de piedra negra, grifería cuello de cisne y tiradores oro.',
  },
  {
    id: 'fridge_french_door',
    name: 'Frigorífico Americano',
    category: 'cocina',
    price: 11200,
    width: 0.98,
    depth: 0.76,
    height: 1.92,
    placement: 'floor',
    accentColor: '#9CA3AF',
    description: 'Acero cepillado con doble puerta francesa, dispensador hielo y tiradores largos.',
  },
  {
    id: 'oven_range',
    name: 'Cocina Inducción + Horno',
    category: 'cocina',
    price: 8900,
    width: 0.92,
    depth: 0.68,
    height: 0.94,
    placement: 'floor',
    accentColor: '#1F2937',
    description: 'Placa vitrocerámica con anillos iluminados, horno panorámico y mandos latón.',
  },
  {
    id: 'range_hood',
    name: 'Campana Extractora Latón',
    category: 'cocina',
    price: 6200,
    width: 1.05,
    depth: 0.56,
    height: 1.95,
    placement: 'floor',
    accentColor: '#C8A045',
    description: 'Chimenea escultórica de acero negro y latón con foco LED cálido integrado.',
  },
  {
    id: 'bar_stool',
    name: 'Taburete Alto Cuero',
    category: 'cocina',
    price: 2200,
    width: 0.48,
    depth: 0.48,
    height: 0.94,
    placement: 'floor',
    accentColor: '#8B4F2B',
    description: 'Asiento acolchado en cuero coñac con reposapiés circular en latón cepillado.',
  },
  {
    id: 'dining_table_6',
    name: 'Mesa Comedor 6 Plazas',
    category: 'cocina',
    price: 12400,
    width: 2.25,
    depth: 1.15,
    height: 0.78,
    placement: 'floor',
    accentColor: '#7A5438',
    description: 'Tablero de nogal macizo con patas escultóricas, seis sillas tapizadas y centro floral.',
  },

  // Baño Spa
  {
    id: 'freestanding_tub',
    name: 'Bañera Exenta Spa',
    category: 'bano',
    price: 16800,
    width: 1.82,
    depth: 0.88,
    height: 0.68,
    placement: 'floor',
    accentColor: '#F8FAFC',
    description: 'Bañera oval de cerámica lacada con grifería de pie en latón cepillado.',
  },
  {
    id: 'double_vanity',
    name: 'Lavabo Doble + Espejo LED',
    category: 'bano',
    price: 12900,
    width: 1.65,
    depth: 0.58,
    height: 1.88,
    placement: 'floor',
    accentColor: '#DDD5C7',
    description: 'Mueble flotante de nogal, dos senos esculpidos, mármol y espejo retroiluminado.',
  },
  {
    id: 'rain_shower',
    name: 'Ducha Lluvia Mampara',
    category: 'bano',
    price: 15200,
    width: 1.25,
    depth: 1.05,
    height: 2.25,
    placement: 'floor',
    accentColor: '#93C5FD',
    description: 'Plato de pizarra, mampara de cristal físico transparente y rociador cenital oro.',
  },
  {
    id: 'smart_toilet',
    name: 'Inodoro Suspendido Spa',
    category: 'bano',
    price: 5400,
    width: 0.52,
    depth: 0.72,
    height: 0.82,
    placement: 'floor',
    accentColor: '#E5E7EB',
    description: 'Cerámica esmaltada minimalista con cisterna empotrada y pulsador cepillado.',
  },
  {
    id: 'towel_ladder',
    name: 'Toallero Escalera Teca',
    category: 'bano',
    price: 2600,
    width: 0.58,
    depth: 0.34,
    height: 1.72,
    placement: 'floor',
    accentColor: '#A07449',
    description: 'Escalera artesanal de teca natural con toallas mullidas crema y salvia.',
  },

  // Sala Gym Pro
  {
    id: 'treadmill_pro',
    name: 'Cinta Correr Comercial',
    category: 'gym',
    price: 15900,
    width: 0.92,
    depth: 1.98,
    height: 1.48,
    placement: 'floor',
    accentColor: '#334155',
    description: 'Cinta profesional amortiguada con consola táctil HD y pasamanos cromados.',
  },
  {
    id: 'dumbbell_rack',
    name: 'Rack Mancuernas Pro',
    category: 'gym',
    price: 9800,
    width: 1.65,
    depth: 0.65,
    height: 0.92,
    placement: 'floor',
    accentColor: '#111827',
    description: 'Estructura de dos alturas con pares completos de mancuernas hexagonales uretano.',
  },
  {
    id: 'bench_barbell',
    name: 'Banco + Barra Olímpica',
    category: 'gym',
    price: 13400,
    width: 1.82,
    depth: 1.38,
    height: 1.32,
    placement: 'floor',
    accentColor: '#DC2626',
    description: 'Banco regulable en cuero negro, soportes de acero y discos olímpicos calibrados.',
  },
  {
    id: 'fitness_mirror',
    name: 'Espejo Fitness LED',
    category: 'gym',
    price: 8600,
    width: 0.88,
    depth: 0.42,
    height: 1.98,
    placement: 'floor',
    accentColor: '#38BDF8',
    description: 'Monolito reflectante con halo LED perimetral e interfaz de entrenamiento.',
  },
  {
    id: 'kettlebell_rack',
    name: 'Estante Kettlebells & Yoga',
    category: 'gym',
    price: 4900,
    width: 1.15,
    depth: 0.56,
    height: 0.98,
    placement: 'floor',
    accentColor: '#10B981',
    description: 'Pesas rusas de hierro fundido, esterillas enrolladas y rulo de masaje.',
  },
  {
    id: 'plyo_box',
    name: 'Cajón Pliométrico Madera',
    category: 'gym',
    price: 2900,
    width: 0.78,
    depth: 0.62,
    height: 0.52,
    placement: 'floor',
    accentColor: '#B48A5A',
    description: 'Cajón multialtura de abedul reforzado con cantos biselados y asas ergonómicas.',
  },

  // Cine Privado / Salón XL
  {
    id: 'cinema_screen',
    name: 'Pantalla Cine 120" Láser',
    category: 'cine',
    price: 28500,
    width: 2.95,
    depth: 0.52,
    height: 2.02,
    placement: 'floor',
    accentColor: '#F43F5E',
    description: 'Marco de terciopelo negro, proyección láser HDR y barra Dolby Atmos inferior.',
  },
  {
    id: 'cinema_recliner',
    name: 'Butaca Cine Reclinable',
    category: 'cine',
    price: 6800,
    width: 1.05,
    depth: 1.12,
    height: 1.08,
    placement: 'floor',
    accentColor: '#5B1A22',
    description: 'Sillón motorizado en cuero burdeos con reposapiés mullido y posavasos LED.',
  },
  {
    id: 'popcorn_machine',
    name: 'Palomitero Retro Cine',
    category: 'cine',
    price: 5400,
    width: 0.68,
    depth: 0.58,
    height: 1.65,
    placement: 'floor',
    accentColor: '#B91C1C',
    description: 'Carrito clásico esmaltado rojo y latón con vitrina cristal y caldero iluminado.',
  },

  // Iluminación
  {
    id: 'floor_lamp',
    name: 'Lámpara Arco Latón',
    category: 'iluminacion',
    price: 2400,
    width: 0.75,
    depth: 0.75,
    height: 1.92,
    placement: 'floor',
    accentColor: '#D4AF37',
    description: 'Brazo tubular curvado en latón cepillado, base mármol y campana cálida.',
  },
  {
    id: 'mushroom_lamp',
    name: 'Lámpara Seta Cristal',
    category: 'iluminacion',
    price: 1900,
    width: 0.48,
    depth: 0.48,
    height: 0.78,
    placement: 'floor',
    accentColor: '#FDE68A',
    description: 'Icono retro torneado en vidrio opalino ámbar sobre peana cerámica.',
  },
  {
    id: 'neon_sign',
    name: 'Escultura LED Alcalá',
    category: 'iluminacion',
    price: 5100,
    width: 0.7,
    depth: 0.42,
    height: 1.62,
    placement: 'floor',
    accentColor: '#38BDF8',
    description: 'Aro y barras de luz difusa montados sobre pedestal de piedra oscura.',
  },

  // Almacenaje & Arte
  {
    id: 'bookshelf',
    name: 'Estantería Arco Roble',
    category: 'almacenaje',
    price: 4800,
    width: 1.68,
    depth: 0.45,
    height: 2.18,
    placement: 'floor',
    accentColor: '#6F4E37',
    description: 'Silueta superior en arco con baldas llenas de libros, jarrones y planta colgante.',
  },
  {
    id: 'trophy_case',
    name: 'Vitrina Cristal Iluminada',
    category: 'almacenaje',
    price: 7500,
    width: 1.2,
    depth: 0.56,
    height: 2.08,
    placement: 'floor',
    accentColor: '#D4AF37',
    description: 'Expositor acristalado con foco interior cálido y copas doradas torneadas.',
  },
  {
    id: 'gallery_easel',
    name: 'Cuadro en Caballete',
    category: 'almacenaje',
    price: 4400,
    width: 0.85,
    depth: 0.65,
    height: 1.72,
    placement: 'floor',
    accentColor: '#C2410C',
    description: 'Trípode de madera con lienzo enmarcado de paisaje abstracto andaluz.',
  },

  // Decoración & Plantas
  {
    id: 'ornamental_plant',
    name: 'Olivo en Tinaja Cerámica',
    category: 'decoracion',
    price: 1700,
    width: 0.68,
    depth: 0.68,
    height: 1.6,
    placement: 'floor',
    accentColor: '#4D7C46',
    description: 'Tinaja torneada en barro crema con ramas orgánicas y copa frondosa.',
  },
  {
    id: 'monstera_pot',
    name: 'Monstera Deliciosa',
    category: 'decoracion',
    price: 2200,
    width: 0.72,
    depth: 0.72,
    height: 1.35,
    placement: 'floor',
    accentColor: '#166534',
    description: 'Hojas anchas curvadas en macetero estriado de terracota con soporte de roble.',
  },
  {
    id: 'ceramic_vase_set',
    name: 'Set Jarrones Escultóricos',
    category: 'decoracion',
    price: 1600,
    width: 0.58,
    depth: 0.58,
    height: 0.92,
    placement: 'floor',
    accentColor: '#E7E0D4',
    description: 'Peana cilíndrica travertino con dos ánforas de cerámica esmaltada y pampas.',
  },
  {
    id: 'persian_rug',
    name: 'Alfombra Persa Medallón',
    category: 'decoracion',
    price: 2700,
    width: 3.1,
    depth: 2.1,
    height: 0.04,
    placement: 'rug',
    accentColor: '#8B3A2E',
    description: 'Tejido geométrico de flecos cálidos elevado para evitar parpadeos en el suelo.',
  },
  {
    id: 'round_jute_rug',
    name: 'Alfombra Redonda Yute',
    category: 'decoracion',
    price: 2100,
    width: 2.3,
    depth: 2.3,
    height: 0.04,
    placement: 'rug',
    accentColor: '#BFA074',
    description: 'Fibra natural trenzada en espiral para suavizar cualquier rincón.',
  },

  // Taller
  {
    id: 'tool_cabinet',
    name: 'Carro Taller Pro',
    category: 'taller',
    price: 5100,
    width: 1.35,
    depth: 0.6,
    height: 1.35,
    placement: 'floor',
    accentColor: '#B91C1C',
    description: 'Cajonera curva esmaltada con tiradores cromados, encimera madera y ruedas.',
  },
  {
    id: 'workshop_bench',
    name: 'Banco Mecánico',
    category: 'taller',
    price: 6100,
    width: 1.9,
    depth: 0.72,
    height: 0.96,
    placement: 'floor',
    accentColor: '#334155',
    description: 'Banco robusto de acero con tablero biselado, tornillo y herramientas.',
  },
];

export const DECOR_CATALOG_BY_ID = new Map<string, DecorCatalogItem>(
  DECOR_CATALOG.map((item) => [item.id, item]),
);
export const WALL_FINISHES_BY_ID = new Map<string, SurfaceFinishDef>(
  WALL_FINISHES.map((f) => [f.id, f]),
);
export const FLOOR_FINISHES_BY_ID = new Map<string, SurfaceFinishDef>(
  FLOOR_FINISHES.map((f) => [f.id, f]),
);
export const EXPANSION_WINGS_BY_ID = new Map<SafehouseExpansionId, ExpansionWingDef>(
  EXPANSION_WINGS.map((w) => [w.id, w]),
);

const VALID_EXPANSION_SET = new Set<SafehouseExpansionId>([
  'lounge',
  'studio',
  'kitchen',
  'bathroom',
  'gym',
  'cinema',
]);

/**
 * Starter house begins completely EMPTY and derelict in the living room
 * (peeling plaster, cracked subfloor, and 3D cobwebs), with only the
 * 3 functional rooms (Cultivo, Cámara, Taller) ready to use.
 */
export function createDefaultSafehouseLayout(): SafehouseLayoutState {
  const roomFinishes: Record<SafehouseRoomId, RoomFinishState> = {
    living: { wall: ROOM_DEFS.living.defaultWallFinish, floor: ROOM_DEFS.living.defaultFloorFinish },
    grow: { wall: ROOM_DEFS.grow.defaultWallFinish, floor: ROOM_DEFS.grow.defaultFloorFinish },
    vault: { wall: ROOM_DEFS.vault.defaultWallFinish, floor: ROOM_DEFS.vault.defaultFloorFinish },
    garage: { wall: ROOM_DEFS.garage.defaultWallFinish, floor: ROOM_DEFS.garage.defaultFloorFinish },
    lounge: { wall: ROOM_DEFS.lounge.defaultWallFinish, floor: ROOM_DEFS.lounge.defaultFloorFinish },
    studio: { wall: ROOM_DEFS.studio.defaultWallFinish, floor: ROOM_DEFS.studio.defaultFloorFinish },
    kitchen: { wall: ROOM_DEFS.kitchen.defaultWallFinish, floor: ROOM_DEFS.kitchen.defaultFloorFinish },
    bathroom: { wall: ROOM_DEFS.bathroom.defaultWallFinish, floor: ROOM_DEFS.bathroom.defaultFloorFinish },
    gym: { wall: ROOM_DEFS.gym.defaultWallFinish, floor: ROOM_DEFS.gym.defaultFloorFinish },
    cinema: { wall: ROOM_DEFS.cinema.defaultWallFinish, floor: ROOM_DEFS.cinema.defaultFloorFinish },
  };

  return {
    version: 2,
    lightingMood: 'warm',
    unlockedExpansions: [],
    ownedCatalogIds: [],
    ownedWallFinishes: ['abandoned_plaster', 'mylar_pro', 'armored_concrete', 'raw_concrete'],
    ownedFloorFinishes: ['worn_subfloor', 'polished_concrete', 'black_slate', 'garage_epoxy'],
    roomFinishes,
    placedItems: [],
  };
}

export function isRoomAbandoned(rf: RoomFinishState): boolean {
  return rf.wall === 'abandoned_plaster' || rf.floor === 'worn_subfloor';
}

export function snapToGrid(value: number, step = HOUSE_GRID_STEP): number {
  if (step <= 0) return value;
  return Math.round(value / step) * step;
}

export function getRotatedFootprint(
  item: Pick<DecorCatalogItem, 'width' | 'depth'>,
  rotSteps: 0 | 1 | 2 | 3,
): { width: number; depth: number } {
  return rotSteps % 2 === 0
    ? { width: item.width, depth: item.depth }
    : { width: item.depth, depth: item.width };
}

export function getItemRect(
  x: number,
  z: number,
  item: Pick<DecorCatalogItem, 'width' | 'depth'>,
  rotSteps: 0 | 1 | 2 | 3,
): RoomRect {
  const fp = getRotatedFootprint(item, rotSteps);
  return {
    minX: x - fp.width / 2,
    maxX: x + fp.width / 2,
    minZ: z - fp.depth / 2,
    maxZ: z + fp.depth / 2,
  };
}

export function rectsOverlap(a: RoomRect, b: RoomRect, padding = 0): boolean {
  return (
    a.minX < b.maxX - padding &&
    a.maxX > b.minX + padding &&
    a.minZ < b.maxZ - padding &&
    a.maxZ > b.minZ + padding
  );
}

export function rectInsideRect(inner: RoomRect, outer: RoomRect, margin = 0): boolean {
  return (
    inner.minX >= outer.minX + margin &&
    inner.maxX <= outer.maxX - margin &&
    inner.minZ >= outer.minZ + margin &&
    inner.maxZ <= outer.maxZ - margin
  );
}

export function isRoomUnlocked(
  roomId: SafehouseRoomId,
  unlockedExpansions: SafehouseExpansionId[],
): boolean {
  const def = ROOM_DEFS[roomId];
  if (def.isBaseRoom) return true;
  return unlockedExpansions.includes(roomId as SafehouseExpansionId);
}

export function getRoomAtPoint(
  x: number,
  z: number,
  unlockedExpansions: SafehouseExpansionId[] = [],
): SafehouseRoomId | null {
  for (const id of ROOM_ORDER) {
    if (!isRoomUnlocked(id, unlockedExpansions)) continue;
    const b = ROOM_DEFS[id].bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return id;
    }
  }
  return null;
}

/**
 * Returns every unlocked room so open doorways never expose a black void
 * regardless of which wing the player is currently standing in.
 */
export function getVisibleRoomsFrom(
  _activeRoomId: SafehouseRoomId | null,
  unlockedExpansions: SafehouseExpansionId[],
  _overviewMode = false,
): Set<SafehouseRoomId> {
  const out = new Set<SafehouseRoomId>();
  for (const id of ROOM_ORDER) {
    if (isRoomUnlocked(id, unlockedExpansions)) out.add(id);
  }
  return out;
}

/** Checks whether a camera at (px,pz) with yaw is actually looking toward target (tx,tz). */
export function isFacingTarget(
  px: number,
  pz: number,
  yaw: number,
  tx: number,
  tz: number,
  minDot = 0.58,
): boolean {
  const dx = tx - px;
  const dz = tz - pz;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.001) return true;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  return (fx * dx + fz * dz) / dist >= minDot;
}

export function validateDecorPlacement(
  candidate: { catalogId: string; x: number; z: number; rotSteps: 0 | 1 | 2 | 3 },
  placedItems: PlacedDecorItem[],
  unlockedExpansions: SafehouseExpansionId[],
  ignoreInstanceId?: string,
): PlacementValidationResult {
  const def = DECOR_CATALOG_BY_ID.get(candidate.catalogId);
  if (!def) {
    return { valid: false, reason: 'Objeto desconocido', roomId: null };
  }

  const roomId = getRoomAtPoint(candidate.x, candidate.z, unlockedExpansions);
  if (!roomId) {
    return { valid: false, reason: 'Fuera de una estancia desbloqueada', roomId: null };
  }

  const rect = getItemRect(candidate.x, candidate.z, def, candidate.rotSteps);
  const roomBounds = ROOM_DEFS[roomId].bounds;
  if (!rectInsideRect(rect, roomBounds, 0.08)) {
    return { valid: false, reason: 'Pegado o fuera de la pared', roomId };
  }

  for (const zone of RESERVED_ZONES) {
    if (zone.kind === 'doorway') {
      if (rectsOverlap(rect, zone.rect, 0.02)) {
        return { valid: false, reason: 'Bloquea un paso de puerta', roomId };
      }
      continue;
    }
    if (rectsOverlap(rect, zone.rect, 0.02)) {
      return { valid: false, reason: `Reservado: ${zone.label}`, roomId };
    }
  }

  if (def.placement !== 'rug') {
    for (const existing of placedItems) {
      if (existing.instanceId === ignoreInstanceId) continue;
      const exDef = DECOR_CATALOG_BY_ID.get(existing.catalogId);
      if (!exDef || exDef.placement === 'rug') continue;
      const exRect = getItemRect(existing.x, existing.z, exDef, existing.rotSteps);
      if (rectsOverlap(rect, exRect, 0.04)) {
        return { valid: false, reason: `Choca con ${exDef.name}`, roomId };
      }
    }
  }

  return { valid: true, roomId };
}

export function clampInsideSafehouse(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  unlockedExpansions: SafehouseExpansionId[],
  radius = 0.35,
): { x: number; z: number; roomId: SafehouseRoomId } {
  const canStand = (px: number, pz: number): boolean => {
    for (const id of ROOM_ORDER) {
      if (!isRoomUnlocked(id, unlockedExpansions)) continue;
      const b = ROOM_DEFS[id].bounds;
      if (
        px >= b.minX + radius &&
        px <= b.maxX - radius &&
        pz >= b.minZ + radius &&
        pz <= b.maxZ - radius
      ) {
        return true;
      }
    }
    for (const d of DOORWAY_DEFS) {
      if (d.requiresExpansion && !unlockedExpansions.includes(d.requiresExpansion)) continue;
      if (d.orientation === 'ns') {
        if (
          px >= d.rect.minX + radius &&
          px <= d.rect.maxX - radius &&
          pz >= d.rect.minZ - 0.15 &&
          pz <= d.rect.maxZ + 0.15
        ) {
          return true;
        }
      } else if (
        pz >= d.rect.minZ + radius &&
        pz <= d.rect.maxZ - radius &&
        px >= d.rect.minX - 0.15 &&
        px <= d.rect.maxX + 0.15
      ) {
        return true;
      }
    }
    return false;
  };

  let x = prevX;
  let z = prevZ;
  if (canStand(nextX, nextZ)) {
    x = nextX;
    z = nextZ;
  } else if (canStand(nextX, prevZ)) {
    x = nextX;
  } else if (canStand(prevX, nextZ)) {
    z = nextZ;
  }

  const roomId = getRoomAtPoint(x, z, unlockedExpansions) ?? 'living';
  return { x, z, roomId };
}

export function normalizeSafehouseLayout(raw: unknown): SafehouseLayoutState {
  const fallback = createDefaultSafehouseLayout();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<SafehouseLayoutState>;

  const unlockedExpansions: SafehouseExpansionId[] = Array.isArray(obj.unlockedExpansions)
    ? Array.from(
        new Set(
          obj.unlockedExpansions.filter((id): id is SafehouseExpansionId =>
            VALID_EXPANSION_SET.has(id as SafehouseExpansionId),
          ),
        ),
      )
    : [];

  const ownedCatalogIds = Array.isArray(obj.ownedCatalogIds)
    ? Array.from(
        new Set(
          obj.ownedCatalogIds.filter((id): id is string => typeof id === 'string' && DECOR_CATALOG_BY_ID.has(id)),
        ),
      )
    : [];

  const ownedWallFinishes = Array.isArray(obj.ownedWallFinishes)
    ? Array.from(
        new Set([
          ...fallback.ownedWallFinishes,
          ...obj.ownedWallFinishes.filter((id): id is string => typeof id === 'string' && WALL_FINISHES_BY_ID.has(id)),
        ]),
      )
    : fallback.ownedWallFinishes;

  const ownedFloorFinishes = Array.isArray(obj.ownedFloorFinishes)
    ? Array.from(
        new Set([
          ...fallback.ownedFloorFinishes,
          ...obj.ownedFloorFinishes.filter((id): id is string => typeof id === 'string' && FLOOR_FINISHES_BY_ID.has(id)),
        ]),
      )
    : fallback.ownedFloorFinishes;

  const roomFinishes: Record<SafehouseRoomId, RoomFinishState> = { ...fallback.roomFinishes };
  if (obj.roomFinishes && typeof obj.roomFinishes === 'object') {
    for (const id of ROOM_ORDER) {
      const rf = (obj.roomFinishes as Record<string, Partial<RoomFinishState>>)[id];
      if (rf) {
        roomFinishes[id] = {
          wall:
            typeof rf.wall === 'string' && WALL_FINISHES_BY_ID.has(rf.wall)
              ? rf.wall
              : fallback.roomFinishes[id].wall,
          floor:
            typeof rf.floor === 'string' && FLOOR_FINISHES_BY_ID.has(rf.floor)
              ? rf.floor
              : fallback.roomFinishes[id].floor,
        };
      }
    }
  }

  const placedItems: PlacedDecorItem[] = [];
  if (Array.isArray(obj.placedItems)) {
    for (const it of obj.placedItems) {
      if (placedItems.length >= MAX_PLACED_DECOR_ITEMS) break;
      if (!it || typeof it !== 'object') continue;
      const cand = it as Partial<PlacedDecorItem>;
      if (typeof cand.catalogId !== 'string' || !DECOR_CATALOG_BY_ID.has(cand.catalogId)) continue;
      if (typeof cand.x !== 'number' || typeof cand.z !== 'number' || !Number.isFinite(cand.x) || !Number.isFinite(cand.z)) continue;
      const rotSteps = (Math.abs(Math.floor(cand.rotSteps ?? 0)) % 4) as 0 | 1 | 2 | 3;
      const check = validateDecorPlacement(
        { catalogId: cand.catalogId, x: cand.x, z: cand.z, rotSteps },
        placedItems,
        unlockedExpansions,
      );
      if (check.valid && check.roomId) {
        placedItems.push({
          instanceId:
            typeof cand.instanceId === 'string' && cand.instanceId.length > 0
              ? cand.instanceId.slice(0, 64)
              : `item_${placedItems.length}`,
          catalogId: cand.catalogId,
          x: cand.x,
          z: cand.z,
          rotSteps,
          roomId: check.roomId,
        });
      }
    }
  }

  return {
    version: 2,
    lightingMood: 'warm',
    unlockedExpansions,
    ownedCatalogIds,
    ownedWallFinishes,
    ownedFloorFinishes,
    roomFinishes,
    placedItems,
  };
}

export function getSafehouseLayoutStorageKey(userId: number, propertyId: number): string {
  return `alcala_safehouse_layout_v2_${userId}_${propertyId}`;
}

export function loadSafehouseLayoutLocal(userId: number, propertyId: number): SafehouseLayoutState {
  try {
    const raw = localStorage.getItem(getSafehouseLayoutStorageKey(userId, propertyId));
    if (!raw) return createDefaultSafehouseLayout();
    return normalizeSafehouseLayout(JSON.parse(raw));
  } catch {
    return createDefaultSafehouseLayout();
  }
}

export function saveSafehouseLayoutLocal(
  userId: number,
  propertyId: number,
  state: SafehouseLayoutState,
): void {
  try {
    localStorage.setItem(getSafehouseLayoutStorageKey(userId, propertyId), JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

/** Bounding box covering all currently unlocked rooms (used to clamp edit-mode camera pan). */
export function getUnlockedSafehouseBounds(unlocked: SafehouseExpansionId[]): RoomRect {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const roomId of ROOM_ORDER) {
    if (!isRoomUnlocked(roomId, unlocked)) continue;
    const b = ROOM_DEFS[roomId].bounds;
    if (b.minX < minX) minX = b.minX;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.minZ < minZ) minZ = b.minZ;
    if (b.maxZ > maxZ) maxZ = b.maxZ;
  }
  if (!Number.isFinite(minX)) {
    return { ...ROOM_DEFS.living.bounds };
  }
  return { minX, maxX, minZ, maxZ };
}
