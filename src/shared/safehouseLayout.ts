/**
 * Pure spatial architecture, PBR finish catalog, furniture catalog,
 * expansion wing definitions, collision validation, portal room culling,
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
  | 'studio';

export type SafehouseExpansionId = 'lounge' | 'studio';

export type SafehouseLightingMood = 'warm' | 'day' | 'night';

export type WallPatternKind =
  | 'plaster'
  | 'concrete'
  | 'wood_slats'
  | 'painted'
  | 'marble'
  | 'brick'
  | 'mylar'
  | 'wainscot';

export type FloorPatternKind =
  | 'parquet'
  | 'travertine'
  | 'concrete'
  | 'epoxy'
  | 'terracotta'
  | 'slate'
  | 'walnut'
  | 'herringbone';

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
  /** Directly connected rooms used for portal/occlusion room culling. */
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
  doorCenter: { x: number; z: number };
}

export interface RoomFinishState {
  wall: string;
  floor: string;
}

export interface SafehouseLayoutState {
  version: 1;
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
export const MAX_PLACED_DECOR_ITEMS = 72;

export const ROOM_DEFS: Record<SafehouseRoomId, RoomDef> = {
  living: {
    id: 'living',
    name: 'Recibidor y Salón Principal',
    shortName: 'Salón',
    description: 'Centro neurálgico de tu casa con acceso directo a todas las estancias.',
    bounds: { minX: -5.5, maxX: 5.5, minZ: -4.0, maxZ: 4.5 },
    ceilingY: 3.65,
    areaSqm: 94,
    defaultWallFinish: 'warm_plaster',
    defaultFloorFinish: 'oak_parquet',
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
    adjacentRooms: ['living'],
    isBaseRoom: true,
    spawnPoint: { x: 0, z: -5.6, yaw: 0 },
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
    adjacentRooms: ['living'],
    isBaseRoom: true,
    spawnPoint: { x: 6.45, z: 1.95, yaw: -1.16 },
  },
  lounge: {
    id: 'lounge',
    name: 'Anexo I · Sala Lounge',
    shortName: 'Lounge',
    description: 'Ampliación sur-oeste con ambiente chill, chimenea cálida y ventanales.',
    bounds: { minX: -6.2, maxX: -0.6, minZ: 4.5, maxZ: 10.9 },
    ceilingY: 3.55,
    areaSqm: 36,
    defaultWallFinish: 'olive_paint',
    defaultFloorFinish: 'walnut_floor',
    adjacentRooms: ['living'],
    isBaseRoom: false,
    spawnPoint: { x: -3.25, z: 6.1, yaw: Math.PI },
  },
  studio: {
    id: 'studio',
    name: 'Anexo II · Galería VIP',
    shortName: 'Galería',
    description: 'Ampliación sur-este con paneles acústicos de roble y vitrinas de colección.',
    bounds: { minX: 0.6, maxX: 6.2, minZ: 4.5, maxZ: 10.9 },
    ceilingY: 3.55,
    areaSqm: 36,
    defaultWallFinish: 'acoustic_oak',
    defaultFloorFinish: 'travertine_marble',
    adjacentRooms: ['living'],
    isBaseRoom: false,
    spawnPoint: { x: 3.25, z: 6.1, yaw: Math.PI },
  },
};

export const ROOM_ORDER: SafehouseRoomId[] = [
  'living',
  'grow',
  'vault',
  'garage',
  'lounge',
  'studio',
];

/** Wide framed doorways (>= 2.4m wide for generous interior camera clearance). */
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
];

export const EXPANSION_WINGS: ExpansionWingDef[] = [
  {
    id: 'lounge',
    name: 'Anexo I · Sala Lounge',
    subtitle: '+36 m² · Zona chill y barra',
    description:
      'Desbloquea una nueva estancia suroeste con chimenea eléctrica, ventanales nocturnos y espacio extra para decorar.',
    areaSqm: 36,
    price: 25000,
    roomId: 'lounge',
    doorCenter: { x: -3.25, z: 4.5 },
  },
  {
    id: 'studio',
    name: 'Anexo II · Galería VIP',
    subtitle: '+36 m² · Estudio y vitrinas',
    description:
      'Desbloquea un anexo sureste con paneles acústicos de roble, iluminación de galería y espacio para trofeos.',
    areaSqm: 36,
    price: 45000,
    roomId: 'studio',
    doorCenter: { x: 3.25, z: 4.5 },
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
      minX: d.rect.minX - 0.35,
      maxX: d.rect.maxX + 0.35,
      minZ: d.rect.minZ - 0.45,
      maxZ: d.rect.maxZ + 0.45,
    },
    kind: 'doorway',
  })),
];

/** All wall finishes carry a real GZC price. Default house finishes start installed once. */
export const WALL_FINISHES: SurfaceFinishDef[] = [
  {
    id: 'warm_plaster',
    name: 'Estuco Cálido',
    price: 650,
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
    price: 920,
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
    price: 1150,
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
    price: 1250,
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
    price: 1350,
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
    price: 850,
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
    price: 1200,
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
    price: 1450,
    baseColor: '#BCC4C8',
    secondaryColor: '#98A2A8',
    roughness: 0.34,
    metalness: 0.82,
    bumpScale: 0.022,
    pattern: 'mylar',
  },
  {
    id: 'walnut_wainscot',
    name: 'Nogal Moldurado',
    price: 2200,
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
    price: 2450,
    baseColor: '#8A6340',
    secondaryColor: '#2A1F17',
    roughness: 0.62,
    metalness: 0.08,
    bumpScale: 0.04,
    pattern: 'wood_slats',
  },
  {
    id: 'andalusian_brick',
    name: 'Ladrillo Artesanal',
    price: 1850,
    baseColor: '#8F4E38',
    secondaryColor: '#663426',
    roughness: 0.9,
    metalness: 0.02,
    bumpScale: 0.045,
    pattern: 'brick',
  },
  {
    id: 'dark_marble',
    name: 'Mármol Negro Veta',
    price: 3400,
    baseColor: '#20242A',
    secondaryColor: '#9CA3AF',
    roughness: 0.24,
    metalness: 0.15,
    bumpScale: 0.008,
    pattern: 'marble',
  },
];

/** All floor finishes carry a real GZC price. */
export const FLOOR_FINISHES: SurfaceFinishDef[] = [
  {
    id: 'oak_parquet',
    name: 'Parquet Roble',
    price: 900,
    baseColor: '#8C623E',
    secondaryColor: '#6B4729',
    roughness: 0.54,
    metalness: 0.04,
    bumpScale: 0.016,
    pattern: 'parquet',
  },
  {
    id: 'herringbone_oak',
    name: 'Espiga Roble',
    price: 2150,
    baseColor: '#A07449',
    secondaryColor: '#7C5430',
    roughness: 0.44,
    metalness: 0.06,
    bumpScale: 0.018,
    pattern: 'herringbone',
  },
  {
    id: 'walnut_floor',
    name: 'Madera Nogal',
    price: 1650,
    baseColor: '#4E3422',
    secondaryColor: '#362216',
    roughness: 0.48,
    metalness: 0.05,
    bumpScale: 0.015,
    pattern: 'walnut',
  },
  {
    id: 'travertine_marble',
    name: 'Mármol Travertino',
    price: 2600,
    baseColor: '#CFC6B6',
    secondaryColor: '#B5A894',
    roughness: 0.28,
    metalness: 0.08,
    bumpScale: 0.008,
    pattern: 'travertine',
  },
  {
    id: 'terracotta_tile',
    name: 'Terracota Andaluza',
    price: 1250,
    baseColor: '#A15A3E',
    secondaryColor: '#7A3E28',
    roughness: 0.72,
    metalness: 0.02,
    bumpScale: 0.022,
    pattern: 'terracotta',
  },
  {
    id: 'polished_concrete',
    name: 'Hormigón Pulido',
    price: 850,
    baseColor: '#3B4140',
    secondaryColor: '#2B3030',
    roughness: 0.58,
    metalness: 0.12,
    bumpScale: 0.018,
    pattern: 'concrete',
  },
  {
    id: 'garage_epoxy',
    name: 'Epoxi Industrial',
    price: 1150,
    baseColor: '#252A28',
    secondaryColor: '#1B1F1D',
    roughness: 0.34,
    metalness: 0.24,
    bumpScale: 0.012,
    pattern: 'epoxy',
  },
  {
    id: 'black_slate',
    name: 'Pizarra Negra',
    price: 1450,
    baseColor: '#242B2E',
    secondaryColor: '#191E21',
    roughness: 0.46,
    metalness: 0.36,
    bumpScale: 0.02,
    pattern: 'slate',
  },
];

/**
 * Curated 26-item room-customization catalog inspired by The Sims 4,
 * House Flipper, and My Dream Setup. Every item uses sculpted PBR
 * geometry (ExtrudeGeometry bevels, LatheGeometry profiles, TubeGeometry
 * curves, and custom CanvasTextures) and charges real GZC.
 */
export const DECOR_CATALOG: DecorCatalogItem[] = [
  // Asientos
  {
    id: 'sofa_l',
    name: 'Sofá Bouclé Modular L',
    category: 'asientos',
    price: 2400,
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
    price: 1150,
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
    price: 980,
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
    price: 490,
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
    price: 1380,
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
    price: 850,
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
    price: 1180,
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
    price: 4200,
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
    price: 3600,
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
    price: 2650,
    width: 2.0,
    depth: 0.78,
    height: 1.06,
    placement: 'floor',
    accentColor: '#2A2522',
    description: 'Mostrador curvo acanalado, encimera de mármol negro, copas y botellas.',
  },

  // Ocio & Tecnología (TVs, Arcade, Chimenea, Vinilos, Billar)
  {
    id: 'smart_tv_stand',
    name: 'Smart TV 4K 75" Cine',
    category: 'ocio',
    price: 5400,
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
    price: 3400,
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
    price: 2250,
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
    price: 3900,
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
    price: 6200,
    width: 2.55,
    depth: 1.45,
    height: 0.86,
    placement: 'floor',
    accentColor: '#0F766E',
    description: 'Paño verde esmeralda, bandas de nogal, troneras de latón, bolas y tacos.',
  },

  // Iluminación
  {
    id: 'floor_lamp',
    name: 'Lámpara Arco Latón',
    category: 'iluminacion',
    price: 690,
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
    price: 540,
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
    price: 1450,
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
    price: 1380,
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
    price: 2150,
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
    price: 1250,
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
    price: 490,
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
    price: 620,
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
    price: 460,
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
    price: 780,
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
    price: 590,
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
    price: 1450,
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
    price: 1750,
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

export function createDefaultSafehouseLayout(): SafehouseLayoutState {
  const roomFinishes: Record<SafehouseRoomId, RoomFinishState> = {
    living: { wall: ROOM_DEFS.living.defaultWallFinish, floor: ROOM_DEFS.living.defaultFloorFinish },
    grow: { wall: ROOM_DEFS.grow.defaultWallFinish, floor: ROOM_DEFS.grow.defaultFloorFinish },
    vault: { wall: ROOM_DEFS.vault.defaultWallFinish, floor: ROOM_DEFS.vault.defaultFloorFinish },
    garage: { wall: ROOM_DEFS.garage.defaultWallFinish, floor: ROOM_DEFS.garage.defaultFloorFinish },
    lounge: { wall: ROOM_DEFS.lounge.defaultWallFinish, floor: ROOM_DEFS.lounge.defaultFloorFinish },
    studio: { wall: ROOM_DEFS.studio.defaultWallFinish, floor: ROOM_DEFS.studio.defaultFloorFinish },
  };

  return {
    version: 1,
    lightingMood: 'warm',
    unlockedExpansions: [],
    // Starter furniture already placed inside the living room comes installed.
    // Buying extra copies or any new item/TV/decor/paint charges real GZC on the server!
    ownedCatalogIds: [
      'sofa_l',
      'coffee_table',
      'floor_lamp',
      'bookshelf',
      'ornamental_plant',
      'persian_rug',
      'armchair_leather',
    ],
    ownedWallFinishes: ['warm_plaster', 'mylar_pro', 'armored_concrete', 'raw_concrete'],
    ownedFloorFinishes: ['oak_parquet', 'polished_concrete', 'black_slate', 'garage_epoxy'],
    roomFinishes,
    placedItems: [
      { instanceId: 'starter_rug', catalogId: 'persian_rug', x: -2.6, z: -0.6, rotSteps: 0, roomId: 'living' },
      { instanceId: 'starter_sofa', catalogId: 'sofa_l', x: -2.6, z: -1.8, rotSteps: 0, roomId: 'living' },
      { instanceId: 'starter_table', catalogId: 'coffee_table', x: -2.6, z: -0.3, rotSteps: 0, roomId: 'living' },
      { instanceId: 'starter_lamp', catalogId: 'floor_lamp', x: -4.4, z: -2.3, rotSteps: 0, roomId: 'living' },
      { instanceId: 'starter_shelf', catalogId: 'bookshelf', x: 3.3, z: -3.55, rotSteps: 0, roomId: 'living' },
      { instanceId: 'starter_plant_1', catalogId: 'ornamental_plant', x: -4.85, z: -3.35, rotSteps: 0, roomId: 'living' },
      { instanceId: 'starter_plant_2', catalogId: 'ornamental_plant', x: 4.8, z: -3.35, rotSteps: 0, roomId: 'living' },
      { instanceId: 'starter_chair', catalogId: 'armchair_leather', x: 3.4, z: 2.3, rotSteps: 3, roomId: 'living' },
    ],
  };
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

export function getVisibleRoomsFrom(
  activeRoomId: SafehouseRoomId | null,
  unlockedExpansions: SafehouseExpansionId[],
  overviewMode = false,
): Set<SafehouseRoomId> {
  const out = new Set<SafehouseRoomId>();
  if (overviewMode || !activeRoomId) {
    for (const id of ROOM_ORDER) {
      if (isRoomUnlocked(id, unlockedExpansions)) out.add(id);
    }
    return out;
  }
  out.add(activeRoomId);
  const def = ROOM_DEFS[activeRoomId];
  for (const adj of def.adjacentRooms) {
    if (isRoomUnlocked(adj, unlockedExpansions)) {
      out.add(adj);
    }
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
    ? obj.unlockedExpansions.filter((id): id is SafehouseExpansionId => id === 'lounge' || id === 'studio')
    : [];

  const lightingMood: SafehouseLightingMood =
    obj.lightingMood === 'day' || obj.lightingMood === 'night' || obj.lightingMood === 'warm'
      ? obj.lightingMood
      : 'warm';

  const ownedCatalogIds = Array.isArray(obj.ownedCatalogIds)
    ? Array.from(
        new Set(
          obj.ownedCatalogIds.filter((id): id is string => typeof id === 'string' && DECOR_CATALOG_BY_ID.has(id)),
        ),
      )
    : fallback.ownedCatalogIds;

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
          wall: typeof rf.wall === 'string' && WALL_FINISHES_BY_ID.has(rf.wall) ? rf.wall : fallback.roomFinishes[id].wall,
          floor: typeof rf.floor === 'string' && FLOOR_FINISHES_BY_ID.has(rf.floor) ? rf.floor : fallback.roomFinishes[id].floor,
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
  } else {
    placedItems.push(...fallback.placedItems);
  }

  return {
    version: 1,
    lightingMood,
    unlockedExpansions,
    ownedCatalogIds,
    ownedWallFinishes,
    ownedFloorFinishes,
    roomFinishes,
    placedItems,
  };
}

export function getSafehouseLayoutStorageKey(userId: number, propertyId: number): string {
  return `alcala_safehouse_layout_v1_${userId}_${propertyId}`;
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
