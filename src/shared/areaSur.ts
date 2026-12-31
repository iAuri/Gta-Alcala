// Shared catalog, symmetric zero-overlap 3-floor layout, economy, schedule & save types
// for Centro Comercial Área Sur (Jerez de la Frontera)

import { getWorldHourFloat } from './worldTime.ts';

export const AREA_SUR_ENTRANCE_SPOT = { x: -2240, y: 158 } as const;
export const AREA_SUR_RETURN_SPOT = { x: -2240, y: 205 } as const;
export const AREA_SUR_ENTRY_RADIUS = 160;
export const AREA_SUR_AUTO_ENTER_RADIUS = 46;

export const MALL_FLOOR_HEIGHT = 7.6;
export const MALL_HALF_W = 70; // Total interior width 140m (-70..+70)
export const MALL_HALF_D = 48; // Total interior depth 96m (-48..+48)

// Shared Central Atrium Void (identical X/Z coordinates on Floors 1 & 2)
export const ATRIUM_HALF_W = 14; // -14..+14
export const ATRIUM_HALF_D = 18; // -18..+18
// Solid central bridge across the middle of Floor 1 connecting West/East & feeding P1<->P2 escalators
export const F1_BRIDGE_HALF_D = 4.2; // -4.2..+4.2

export type AreaSurFloor = 0 | 1 | 2;

export type AreaSurStoreCategory =
  | 'moda'
  | 'deporte'
  | 'tecnologia'
  | 'belleza'
  | 'hogar'
  | 'otros'
  | 'supermercado'
  | 'restauracion'
  | 'cine'
  | 'ocio';

export type AreaSurInteriorTheme =
  | 'fashion'
  | 'fashion_luxury'
  | 'fashion_youth'
  | 'sport'
  | 'sneakers'
  | 'tech'
  | 'gaming'
  | 'mobile'
  | 'beauty'
  | 'jewelry'
  | 'accessories'
  | 'home'
  | 'variety'
  | 'furniture'
  | 'books'
  | 'crafts'
  | 'toys'
  | 'pets';

export interface AreaSurProduct {
  id: string;
  name: string;
  price: number;
  desc: string;
  kind:
    | 'ropa'
    | 'zapatillas'
    | 'movil'
    | 'ordenador'
    | 'tv'
    | 'videojuego'
    | 'accesorio'
    | 'juguete'
    | 'perfume'
    | 'decoracion'
    | 'libro'
    | 'mascota'
    | 'supermercado'
    | 'comida'
    | 'bebida'
    | 'postre';
  color: string;
  hungerRestore?: number;
}

export interface AreaSurStoreDef {
  id: string;
  name: string;
  tagline: string;
  category: AreaSurStoreCategory;
  theme: AreaSurInteriorTheme;
  floor: AreaSurFloor;
  x: number;
  z: number;
  w: number;
  d: number;
  facing: 'south' | 'north' | 'east' | 'west';
  brandBg: string;
  brandFg: string;
  brandAccent: string;
  floorTint: string;
  wallTint: string;
  products: AreaSurProduct[];
}

export interface AreaSurRestaurantDef {
  id: string;
  name: string;
  tagline: string;
  floor: 2;
  x: number;
  z: number;
  w: number;
  d: number;
  facing: 'south' | 'north' | 'east' | 'west';
  brandBg: string;
  brandFg: string;
  brandAccent: string;
  cuisine: string;
  menu: AreaSurProduct[];
}

export interface AreaSurMovie {
  id: string;
  title: string;
  genre: string;
  durationMin: number;
  rating: string;
  tagline: string;
  posterBg: string;
  posterAccent: string;
  posterAccent2: string;
  price: number;
  auditorium: 1 | 2 | 3;
  showtimes: string[];
  screenStyle: 'scifi' | 'noir' | 'andalusia';
}

export interface AreaSurGroceryItem extends AreaSurProduct {
  aisle: 'fruteria' | 'carniceria' | 'pescaderia' | 'congelados' | 'bebidas' | 'limpieza' | 'higiene' | 'despensa';
}

export interface AreaSurInventoryEntry {
  itemId: string;
  name: string;
  storeId: string;
  storeName: string;
  category: string;
  price: number;
  qty: number;
  color: string;
}

export interface AreaSurCinemaTicket {
  id: string;
  movieId: string;
  movieTitle: string;
  auditorium: 1 | 2 | 3;
  showtime: string;
  purchasedAt: string;
}

export interface AreaSurDirectoryPoint {
  id: string;
  name: string;
  subtitle: string;
  floor: AreaSurFloor;
  x: number;
  z: number;
  kind: 'store' | 'food' | 'cinema' | 'bowling' | 'mercadona' | 'elevator' | 'escalator' | 'restroom' | 'info' | 'terrace' | 'exit';
  color: string;
}

export interface AreaSurSaveState {
  inventory: AreaSurInventoryEntry[];
  cinemaTickets: AreaSurCinemaTicket[];
  mealsConsumed: number;
  bowlingBestScore: number;
  bowlingGamesPlayed: number;
  bowlingStrikes: number;
  totalSpentGzc: number;
  lastPos: { floor: AreaSurFloor; x: number; z: number; yaw: number };
  updatedAt: string;
}

export interface AreaSurRemotePlayer {
  uid: string;
  nickname: string;
  shirtColor: string;
  hatStyle: string;
  accessory: string;
  pantsColor: string;
  outfitStyle: string;
  clanSlug?: string | null;
  clanColor: string | null;
  floor: AreaSurFloor;
  x: number;
  y: number;
  z: number;
  yaw: number;
  moving: boolean;
  activity: 'walk' | 'idle' | 'escalator' | 'elevator' | 'bowling' | 'cinema' | 'shop';
  updatedAt: number;
}

export function createInitialAreaSurState(): AreaSurSaveState {
  return {
    inventory: [],
    cinemaTickets: [],
    mealsConsumed: 0,
    bowlingBestScore: 0,
    bowlingGamesPlayed: 0,
    bowlingStrikes: 0,
    totalSpentGzc: 0,
    lastPos: { floor: 0, x: 0, z: 39, yaw: 0 },
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeAreaSurSavePatch(raw: unknown, current: AreaSurSaveState): AreaSurSaveState {
  if (!raw || typeof raw !== 'object') return current;
  const src = raw as Record<string, unknown>;
  const lp = src.lastPos as Record<string, unknown> | undefined;
  const floorRaw = lp?.floor;
  const floor: AreaSurFloor = floorRaw === 1 || floorRaw === 2 ? floorRaw : 0;
  const lx = Number(lp?.x ?? current.lastPos.x);
  const lz = Number(lp?.z ?? current.lastPos.z);
  const lyaw = Number(lp?.yaw ?? current.lastPos.yaw);
  const best = Number(src.bowlingBestScore ?? current.bowlingBestScore);
  const games = Number(src.bowlingGamesPlayed ?? current.bowlingGamesPlayed);
  const strikes = Number(src.bowlingStrikes ?? current.bowlingStrikes);
  const meals = Number(src.mealsConsumed ?? current.mealsConsumed);
  return {
    ...current,
    bowlingBestScore: Number.isFinite(best) ? Math.max(current.bowlingBestScore, Math.min(300, Math.round(best))) : current.bowlingBestScore,
    bowlingGamesPlayed: Number.isFinite(games) ? Math.max(current.bowlingGamesPlayed, Math.min(9999, Math.round(games))) : current.bowlingGamesPlayed,
    bowlingStrikes: Number.isFinite(strikes) ? Math.max(current.bowlingStrikes, Math.min(9999, Math.round(strikes))) : current.bowlingStrikes,
    mealsConsumed: Number.isFinite(meals) ? Math.max(current.mealsConsumed, Math.min(9999, Math.round(meals))) : current.mealsConsumed,
    lastPos: {
      floor,
      x: Number.isFinite(lx) ? Math.max(-MALL_HALF_W + 2, Math.min(MALL_HALF_W - 2, lx)) : current.lastPos.x,
      z: Number.isFinite(lz) ? Math.max(-MALL_HALF_D + 2, Math.min(MALL_HALF_D - 2, lz)) : current.lastPos.z,
      yaw: Number.isFinite(lyaw) ? lyaw : current.lastPos.yaw,
    },
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// MALL SCHEDULE
// ---------------------------------------------------------------------------
export interface AreaSurScheduleInfo {
  hour: number;
  minute: number;
  timeLabel: string;
  phase: 'open' | 'leisure_only' | 'closed';
  retailOpen: boolean;
  mercadonaOpen: boolean;
  foodCourtOpen: boolean;
  cinemaOpen: boolean;
  bowlingOpen: boolean;
  label: string;
}

export function getAreaSurSchedule(_date: Date = new Date(), overrideHour?: number | null): AreaSurScheduleInfo {
  const hourFloat =
    overrideHour !== undefined && overrideHour !== null
      ? ((overrideHour % 24) + 24) % 24
      : getWorldHourFloat();
  const totalMin = Math.floor(hourFloat * 60) % (24 * 60);
  const hour = Math.floor(totalMin / 60);
  const minute = totalMin % 60;
  const timeLabel = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  if (hour >= 10 && hour < 22) {
    return {
      hour,
      minute,
      timeLabel,
      phase: 'open',
      retailOpen: true,
      mercadonaOpen: true,
      foodCourtOpen: true,
      cinemaOpen: true,
      bowlingOpen: true,
      label: 'Abierto · Todas las plantas activas',
    };
  }
  if (hour >= 22 || hour < 1) {
    return {
      hour,
      minute,
      timeLabel,
      phase: 'leisure_only',
      retailOpen: false,
      mercadonaOpen: false,
      foodCourtOpen: true,
      cinemaOpen: true,
      bowlingOpen: true,
      label: 'Horario de ocio · Restauración, Cines e Ilusiona',
    };
  }
  return {
    hour,
    minute,
    timeLabel,
    phase: 'closed',
    retailOpen: false,
    mercadonaOpen: false,
    foodCourtOpen: false,
    cinemaOpen: false,
    bowlingOpen: false,
    label: 'Cerrado · Apertura comercial 10:00h',
  };
}

// ---------------------------------------------------------------------------
// VERTICAL CONNECTORS — MATHEMATICALLY ALIGNED WITH SOLID LANDINGS ON ALL FLOORS
// ---------------------------------------------------------------------------
// Elevators sit flush on the West & East edges of the atrium void (X = ±11.8, Z = 0),
// with solid 2.6m landing decks opening strictly outward onto the West/East galleries.
export const AREA_SUR_ELEVATORS = [
  { id: 'elev-central-w', name: 'Ascensor Panorámico Oeste', x: -11.8, z: 0, doorSide: 'west' as const },
  { id: 'elev-central-e', name: 'Ascensor Panorámico Este', x: 11.8, z: 0, doorSide: 'east' as const },
] as const;

// Escalators connect solid slab to solid slab with realistic ~28° incline:
// - Bank 1 (South Atrium): bottom landing on P0 (Z = +4.2), top landing flush with P1 South Balcony (Z = +18.2)
// - Bank 2 (North Atrium): bottom landing flush with P1 Central Bridge (Z = -4.2), top landing flush with P2 North Balcony (Z = -18.2)
export const AREA_SUR_ESCALATORS: Array<{
  id: string;
  name: string;
  fromFloor: AreaSurFloor;
  toFloor: AreaSurFloor;
  x: number;
  zBottom: number; // ALWAYS the lower floor landing Z
  zTop: number;    // ALWAYS the upper floor landing Z
  width: number;
  travel: 'up' | 'down'; // Direction steps move visually & logically
}> = [
  { id: 'esc-0-1-up', name: 'Subir P0 → P1', fromFloor: 0, toFloor: 1, x: -3.6, zBottom: 4.2, zTop: 18.2, width: 2.0, travel: 'up' },
  { id: 'esc-1-0-dn', name: 'Bajar P1 → P0', fromFloor: 1, toFloor: 0, x: 3.6, zBottom: 4.2, zTop: 18.2, width: 2.0, travel: 'down' },
  { id: 'esc-1-2-up', name: 'Subir P1 → P2', fromFloor: 1, toFloor: 2, x: -3.6, zBottom: -4.2, zTop: -18.2, width: 2.0, travel: 'up' },
  { id: 'esc-2-1-dn', name: 'Bajar P2 → P1', fromFloor: 2, toFloor: 1, x: 3.6, zBottom: -4.2, zTop: -18.2, width: 2.0, travel: 'down' },
];

export const AREA_SUR_SERVICES = [
  { id: 'info-desk', name: 'Atención al Cliente', floor: 0 as AreaSurFloor, x: 0, z: 27 },
  { id: 'wc-p0', name: 'Aseos Planta Baja', floor: 0 as AreaSurFloor, x: 52, z: -41 },
  { id: 'wc-p1', name: 'Aseos Planta Primera', floor: 1 as AreaSurFloor, x: 54, z: -41 },
  { id: 'wc-p2', name: 'Aseos Planta Segunda', floor: 2 as AreaSurFloor, x: 0, z: -30 },
] as const;

// ---------------------------------------------------------------------------
// ANCHOR VENUES — ZERO OVERLAPS, CLEAN PERIMETER ALLOCATION
// ---------------------------------------------------------------------------
// Floor 0 West Wing: Mercadona (-69..-33, -34..+34) => 36m × 68m
export const AREA_SUR_MERCADONA_BOUNDS = {
  floor: 0 as AreaSurFloor,
  x: -51,
  z: 0,
  w: 36,
  d: 68,
  entranceX: -33,
  entranceZ: 14,
  checkoutX: -36.5,
  checkoutZ: 6,
} as const;

// Floor 2 West Wing: Cines Yelmo (-69..-33, -44..+18) => 36m × 62m
export const AREA_SUR_CINEMA_BOUNDS = {
  floor: 2 as AreaSurFloor,
  lobbyX: -51,
  lobbyZ: -13,
  lobbyW: 36,
  lobbyD: 62,
} as const;

// Floor 2 East Wing: Ilusiona Bolera y Ocio (+33..+69, -44..+18) => 36m × 62m
export const AREA_SUR_ILUSIONA_BOUNDS = {
  floor: 2 as AreaSurFloor,
  x: 51,
  z: -13,
  w: 36,
  d: 62,
} as const;

// Floor 2 South Outdoor Panoramic Terrace (-68..+68, +32..+48) => 136m × 16m (100% OPEN, ZERO OVERLAPS!)
export const AREA_SUR_TERRACE_BOUNDS = {
  floor: 2 as AreaSurFloor,
  x: 0,
  z: 40,
  w: 136,
  d: 16,
} as const;

export const BOWLING_GAME_PRICE = 18;
// 4 oiled hardwood lanes inside Ilusiona facing North (-Z)
export const BOWLING_LANES = [
  { laneIndex: 0, x: 39.2, zStart: -2.0, zPins: -24.5 },
  { laneIndex: 1, x: 43.2, zStart: -2.0, zPins: -24.5 },
  { laneIndex: 2, x: 47.2, zStart: -2.0, zPins: -24.5 },
  { laneIndex: 3, x: 51.2, zStart: -2.0, zPins: -24.5 },
] as const;

// ---------------------------------------------------------------------------
// 29+1 RETAIL STORES (Every single brand, perimeter-ring layout, ZERO overlaps!)
// ---------------------------------------------------------------------------
export const AREA_SUR_STORES: AreaSurStoreDef[] = [
  // ===================== PLANTA 0 — EAST ANCHOR WING (facing West) =====================
  {
    id: 'primark',
    name: 'Primark',
    tagline: 'Moda asequible y hogar',
    category: 'moda',
    theme: 'fashion',
    floor: 0,
    x: 51,
    z: 19,
    w: 36,
    d: 26,
    facing: 'west',
    brandBg: '#0B5D9E',
    brandFg: '#FFFFFF',
    brandAccent: '#38BDF8',
    floorTint: '#ECEAE4',
    wallTint: '#F8FAFC',
    products: [
      { id: 'pri-sudadera', name: 'Sudadera Básica Fleece', price: 14, desc: 'Algodón cepillado corte relaxed.', kind: 'ropa', color: '#475569' },
      { id: 'pri-vaquero', name: 'Vaquero Straight Azul', price: 19, desc: 'Tejido denim elástico diario.', kind: 'ropa', color: '#1D4ED8' },
      { id: 'pri-pijama', name: 'Pijama Estrellas Suave', price: 12, desc: 'Conjunto dos piezas cómodo.', kind: 'ropa', color: '#6366F1' },
      { id: 'pri-bolsa', name: 'Pack 3 Bolsas Tote', price: 9, desc: 'Lona resistente multiuso.', kind: 'accesorio', color: '#D6D3D1' },
      { id: 'pri-manta', name: 'Manta Polar XL', price: 16, desc: 'Tacto terciopelo salón.', kind: 'decoracion', color: '#94A3B8' },
    ],
  },
  {
    id: 'jd-sports',
    name: 'JD Sports',
    tagline: 'King of Trainers',
    category: 'deporte',
    theme: 'sneakers',
    floor: 0,
    x: 51,
    z: -4,
    w: 36,
    d: 16,
    facing: 'west',
    brandBg: '#111827',
    brandFg: '#FFFFFF',
    brandAccent: '#FACC15',
    floorTint: '#D2D6DC',
    wallTint: '#1F2937',
    products: [
      { id: 'jd-air', name: 'Air Pulse Runner 90', price: 135, desc: 'Amortiguación visible urbana.', kind: 'zapatillas', color: '#FACC15' },
      { id: 'jd-dunk', name: 'Court Retro Low', price: 110, desc: 'Cuero blanco y negro icónico.', kind: 'zapatillas', color: '#111827' },
      { id: 'jd-chandal', name: 'Chándal Tech Fleece', price: 95, desc: 'Conjunto urbano transpirable.', kind: 'ropa', color: '#334155' },
      { id: 'jd-gorra', name: 'Gorra Street NY', price: 29, desc: 'Visera curva bordada.', kind: 'accesorio', color: '#0F172A' },
    ],
  },
  {
    id: 'sprinter',
    name: 'Sprinter',
    tagline: 'Deporte para todos',
    category: 'deporte',
    theme: 'sport',
    floor: 0,
    x: 51,
    z: -23,
    w: 36,
    d: 18,
    facing: 'west',
    brandBg: '#065F46',
    brandFg: '#FFFFFF',
    brandAccent: '#34D399',
    floorTint: '#D8DDE0',
    wallTint: '#ECFDF5',
    products: [
      { id: 'spr-balon', name: 'Balón Fútbol Pro Jerez', price: 28, desc: 'Talla 5 termosellado.', kind: 'accesorio', color: '#10B981' },
      { id: 'spr-run', name: 'Zapatillas Trail Sierra', price: 79, desc: 'Suela agarre montaña.', kind: 'zapatillas', color: '#059669' },
      { id: 'spr-mancuernas', name: 'Set Mancuernas 10kg', price: 42, desc: 'Neopreno antideslizante.', kind: 'accesorio', color: '#374151' },
      { id: 'spr-mochila', name: 'Mochila Gimnasio 35L', price: 32, desc: 'Compartimento calzado.', kind: 'accesorio', color: '#047857' },
    ],
  },
  // ===================== PLANTA 0 — NORTH GALLERY (facing South, Z = -47..-34) =====================
  {
    id: 'deichmann',
    name: 'Deichmann',
    tagline: 'Calzado familiar',
    category: 'deporte',
    theme: 'sneakers',
    floor: 0,
    x: -23,
    z: -41,
    w: 16,
    d: 12,
    facing: 'south',
    brandBg: '#0C4A6E',
    brandFg: '#FFFFFF',
    brandAccent: '#38BDF8',
    floorTint: '#E5E8EC',
    wallTint: '#F8FAFC',
    products: [
      { id: 'dei-bota', name: 'Botín Piel Chelsea', price: 54, desc: 'Plantilla viscoelástica.', kind: 'zapatillas', color: '#78350F' },
      { id: 'dei-sneaker', name: 'Deportiva Blancos Daily', price: 39, desc: 'Ligera para caminar.', kind: 'zapatillas', color: '#F1F5F9' },
      { id: 'dei-sandalia', name: 'Sandalia Verano Sur', price: 29, desc: 'Hebilla dorada anatómica.', kind: 'zapatillas', color: '#D97706' },
    ],
  },
  {
    id: 'zapatillas-sur',
    name: 'Sneaker Lab',
    tagline: 'Zapatillas edición limitada',
    category: 'deporte',
    theme: 'sneakers',
    floor: 0,
    x: -5,
    z: -41,
    w: 16,
    d: 12,
    facing: 'south',
    brandBg: '#7C2D12',
    brandFg: '#FEF3C7',
    brandAccent: '#F97316',
    floorTint: '#D6D3D1',
    wallTint: '#292524',
    products: [
      { id: 'snk-limited', name: 'Edition Carbon X-1', price: 185, desc: 'Placa de carbono competitiva.', kind: 'zapatillas', color: '#F97316' },
      { id: 'snk-high', name: 'High-Top Sherry Gold', price: 149, desc: 'Inspiración urbana jerezana.', kind: 'zapatillas', color: '#D97706' },
      { id: 'snk-clean', name: 'Kit Limpieza Sneaker', price: 18, desc: 'Espuma y cepillo de cerda.', kind: 'accesorio', color: '#FB923C' },
    ],
  },
  {
    id: 'milbby',
    name: 'Milbby',
    tagline: 'Bellas artes y manualidades',
    category: 'otros',
    theme: 'crafts',
    floor: 0,
    x: 13,
    z: -41,
    w: 16,
    d: 12,
    facing: 'south',
    brandBg: '#7E22CE',
    brandFg: '#FFFFFF',
    brandAccent: '#FDE047',
    floorTint: '#FAF5FF',
    wallTint: '#FFFFFF',
    products: [
      { id: 'mlb-acril', name: 'Maletín Pintura Acrílica', price: 39, desc: '36 tubos + pinceles.', kind: 'juguete', color: '#A855F7' },
      { id: 'mlb-scrap', name: 'Kit Scrapbooking Deluxe', price: 26, desc: 'Papeles, sellos y tijeras.', kind: 'decoracion', color: '#EC4899' },
      { id: 'mlb-arcilla', name: 'Set Cerámica en Casa', price: 29, desc: 'Arcilla secado al aire.', kind: 'juguete', color: '#D97706' },
    ],
  },
  {
    id: 'casa-del-libro',
    name: 'Casa del Libro',
    tagline: 'Libros, novela y cultura',
    category: 'otros',
    theme: 'books',
    floor: 0,
    x: 31,
    z: -41,
    w: 16,
    d: 12,
    facing: 'south',
    brandBg: '#0F766E',
    brandFg: '#FFFFFF',
    brandAccent: '#FDE047',
    floorTint: '#EDE4D3',
    wallTint: '#FAF6EE',
    products: [
      { id: 'lib-historia', name: 'Historia de Jerez', price: 24, desc: 'Edición ilustrada tapa dura.', kind: 'libro', color: '#0F766E' },
      { id: 'lib-novela', name: 'Viento de Levante', price: 21, desc: 'Novela negra andaluza.', kind: 'libro', color: '#B45309' },
      { id: 'lib-cocina', name: 'Tapas de la Frontera', price: 28, desc: '100 recetas tradicionales.', kind: 'libro', color: '#DC2626' },
    ],
  },
  // ===================== PLANTA 0 — SOUTH GALLERY (flanking Entrance, Z = +35..+47, facing North) =====================
  {
    id: 'flying-tiger',
    name: 'Flying Tiger',
    tagline: 'Copenhagen · Ideas y regalos',
    category: 'hogar',
    theme: 'variety',
    floor: 0,
    x: -23,
    z: 41,
    w: 16,
    d: 12,
    facing: 'north',
    brandBg: '#EC4899',
    brandFg: '#FFFFFF',
    brandAccent: '#FDE047',
    floorTint: '#FEFCE8',
    wallTint: '#FFFFFF',
    products: [
      { id: 'ft-taza', name: 'Taza Cerámica Sonrisa', price: 6, desc: 'Diseño danés alegre.', kind: 'decoracion', color: '#FACC15' },
      { id: 'ft-lampara', name: 'Mini Lámpara Seta LED', price: 15, desc: 'Luz cálida recargable.', kind: 'decoracion', color: '#F472B6' },
      { id: 'ft-cuaderno', name: 'Set Papelería Pastel', price: 11, desc: 'Cuaderno + 6 subrayadores.', kind: 'accesorio', color: '#A78BFA' },
      { id: 'ft-juguete', name: 'Puzzle Madera 3D', price: 13, desc: 'Reto ingenio de mesa.', kind: 'juguete', color: '#34D399' },
    ],
  },
  {
    id: 'colchones-muebles',
    name: 'Descanso & Sofá',
    tagline: 'Colchones y mobiliario',
    category: 'hogar',
    theme: 'furniture',
    floor: 0,
    x: 23,
    z: 41,
    w: 16,
    d: 12,
    facing: 'north',
    brandBg: '#1E3A5F',
    brandFg: '#F8FAFC',
    brandAccent: '#93C5FD',
    floorTint: '#EAECEF',
    wallTint: '#F8FAFC',
    products: [
      { id: 'mue-colchon', name: 'Colchón Visco Cloud 150', price: 499, desc: 'Firmeza media transpirable.', kind: 'decoracion', color: '#93C5FD' },
      { id: 'mue-sillon', name: 'Sillón Bouclé Crema', price: 249, desc: 'Base madera roble.', kind: 'decoracion', color: '#F5F0E6' },
      { id: 'mue-almohada', name: 'Almohada Cervical Gel', price: 44, desc: 'Efecto fresco nocturno.', kind: 'decoracion', color: '#60A5FA' },
    ],
  },
  {
    id: 'toy-planet',
    name: 'Toy Planet',
    tagline: 'Juguetes y diversión',
    category: 'otros',
    theme: 'toys',
    floor: 0,
    x: 41,
    z: 41,
    w: 16,
    d: 12,
    facing: 'north',
    brandBg: '#EA580C',
    brandFg: '#FFFFFF',
    brandAccent: '#38BDF8',
    floorTint: '#FFF7ED',
    wallTint: '#FEF3C7',
    products: [
      { id: 'toy-bloques', name: 'Set Construcción Castillo', price: 54, desc: '820 piezas compatibles.', kind: 'juguete', color: '#F97316' },
      { id: 'toy-rc', name: 'Coche RC Turbo 4x4', price: 48, desc: 'Batería litio 35km/h.', kind: 'juguete', color: '#EF4444' },
      { id: 'toy-peluche', name: 'Peluche Caballo Cartujano', price: 22, desc: 'Suave felpa coleccionable.', kind: 'juguete', color: '#F5F5F4' },
    ],
  },
  {
    id: 'tienda-mascotas',
    name: 'Huellas Sur',
    tagline: 'Tienda de mascotas',
    category: 'otros',
    theme: 'pets',
    floor: 0,
    x: 59,
    z: 41,
    w: 16,
    d: 12,
    facing: 'north',
    brandBg: '#166534',
    brandFg: '#ECFDF5',
    brandAccent: '#A3E635',
    floorTint: '#F3F4F6',
    wallTint: '#F0FDF4',
    products: [
      { id: 'pet-cama', name: 'Cama Nube Perro M', price: 38, desc: 'Felpa lavable antiansiedad.', kind: 'mascota', color: '#84CC16' },
      { id: 'pet-rascador', name: 'Árbol Rascador Gato', price: 64, desc: '3 alturas con sisal natural.', kind: 'mascota', color: '#A16207' },
      { id: 'pet-collar', name: 'Collar LED Nocturno', price: 14, desc: 'Visible hasta 300m.', kind: 'mascota', color: '#22C55E' },
    ],
  },

  // ===================== PLANTA 1 — WEST WING: MODA (facing East, X = -69..-45) =====================
  {
    id: 'zara',
    name: 'Zara',
    tagline: 'Colección Nueva Temporada',
    category: 'moda',
    theme: 'fashion_luxury',
    floor: 1,
    x: -57,
    z: -23,
    w: 24,
    d: 16,
    facing: 'east',
    brandBg: '#171717',
    brandFg: '#FFFFFF',
    brandAccent: '#E5E5E5',
    floorTint: '#F5F5F4',
    wallTint: '#FFFFFF',
    products: [
      { id: 'zara-abrigo', name: 'Abrigo Lana Estructurado', price: 119, desc: 'Corte sastre color camel.', kind: 'ropa', color: '#B45309' },
      { id: 'zara-blazer', name: 'Blazer Cruzada Negra', price: 79, desc: 'Hombrera sutil entallada.', kind: 'ropa', color: '#18181B' },
      { id: 'zara-vestido', name: 'Vestido Satinado Midi', price: 59, desc: 'Caída fluida ceremonia.', kind: 'ropa', color: '#9F1239' },
      { id: 'zara-perfume', name: 'Eau de Parfum Amber 90ml', price: 29, desc: 'Notas madera y vainilla.', kind: 'perfume', color: '#D97706' },
    ],
  },
  {
    id: 'bershka',
    name: 'Bershka',
    tagline: 'Streetwear & Denim',
    category: 'moda',
    theme: 'fashion_youth',
    floor: 1,
    x: -57,
    z: -6,
    w: 24,
    d: 14,
    facing: 'east',
    brandBg: '#0A0A0A',
    brandFg: '#F8FAFC',
    brandAccent: '#A3E635',
    floorTint: '#D4D4D8',
    wallTint: '#27272A',
    products: [
      { id: 'ber-cargo', name: 'Pantalón Cargo Wide', price: 39, desc: 'Bolsillos laterales Y2K.', kind: 'ropa', color: '#4B5563' },
      { id: 'ber-bomber', name: 'Chaqueta Bomber Oversize', price: 49, desc: 'Nylon satinado oliva.', kind: 'ropa', color: '#3F6212' },
      { id: 'ber-gafas', name: 'Gafas Shield Negras', price: 19, desc: 'Protección UV400 retro.', kind: 'accesorio', color: '#09090B' },
    ],
  },
  {
    id: 'pull-bear',
    name: 'Pull&Bear',
    tagline: 'Casual & Surf Spirit',
    category: 'moda',
    theme: 'fashion_youth',
    floor: 1,
    x: -57,
    z: 9.5,
    w: 24,
    d: 13,
    facing: 'east',
    brandBg: '#1C1917',
    brandFg: '#FAFAF9',
    brandAccent: '#F59E0B',
    floorTint: '#E7E5E4',
    wallTint: '#F5F5F4',
    products: [
      { id: 'pb-camisa', name: 'Camisa Lino Arena', price: 29, desc: 'Ideal tarde en Cádiz.', kind: 'ropa', color: '#D6C7AE' },
      { id: 'pb-hoodie', name: 'Hoodie Graphic Sunset', price: 36, desc: 'Felpa orgánica gruesa.', kind: 'ropa', color: '#EA580C' },
      { id: 'pb-zap', name: 'Zapatilla Lona Skate', price: 34, desc: 'Suela vulcanizada crema.', kind: 'zapatillas', color: '#F5F5F4' },
    ],
  },
  {
    id: 'stradivarius',
    name: 'Stradivarius',
    tagline: 'Tendencias Contemporáneas',
    category: 'moda',
    theme: 'fashion',
    floor: 1,
    x: -57,
    z: 24.5,
    w: 24,
    d: 13,
    facing: 'east',
    brandBg: '#3F2E28',
    brandFg: '#FEF3C7',
    brandAccent: '#E7A977',
    floorTint: '#F5EFE6',
    wallTint: '#FAF7F2',
    products: [
      { id: 'str-trench', name: 'Gabardina Clásica Beige', price: 65, desc: 'Cinturón a juego impermeable.', kind: 'ropa', color: '#C29B6B' },
      { id: 'str-bolso', name: 'Bolso Hombro Trenzado', price: 29, desc: 'Efecto piel suave.', kind: 'accesorio', color: '#78350F' },
      { id: 'str-botin', name: 'Botín Tacón Bloque', price: 45, desc: 'Cremallera lateral cómoda.', kind: 'zapatillas', color: '#292524' },
    ],
  },

  // ===================== PLANTA 1 — NORTH WING: ALTA MODA (facing South, Z = -47..-35) =====================
  {
    id: 'mango',
    name: 'Mango',
    tagline: 'Mediterranean Style',
    category: 'moda',
    theme: 'fashion_luxury',
    floor: 1,
    x: -33,
    z: -41,
    w: 18,
    d: 12,
    facing: 'south',
    brandBg: '#1C1917',
    brandFg: '#FFFFFF',
    brandAccent: '#D4A373',
    floorTint: '#EFEAE2',
    wallTint: '#FAF8F5',
    products: [
      { id: 'man-traje', name: 'Conjunto Sastre Crudo', price: 110, desc: 'Tejido fluido mediterráneo.', kind: 'ropa', color: '#E5DEC9' },
      { id: 'man-jersey', name: 'Jersey Punto Cashmere', price: 89, desc: 'Suave y cálido.', kind: 'ropa', color: '#A8A29E' },
      { id: 'man-panuelo', name: 'Pañuelo Seda Geométrico', price: 25, desc: 'Estampado exclusivo.', kind: 'accesorio', color: '#B45309' },
    ],
  },
  {
    id: 'hm',
    name: 'H&M',
    tagline: 'Moda y calidad',
    category: 'moda',
    theme: 'fashion',
    floor: 1,
    x: -11,
    z: -41,
    w: 18,
    d: 12,
    facing: 'south',
    brandBg: '#B91C1C',
    brandFg: '#FFFFFF',
    brandAccent: '#FCA5A5',
    floorTint: '#F3F4F6',
    wallTint: '#FFFFFF',
    products: [
      { id: 'hm-camisa', name: 'Camisa Oxford Blanca', price: 24, desc: 'Algodón BCI corte slim.', kind: 'ropa', color: '#F8FAFC' },
      { id: 'hm-chino', name: 'Pantalón Chino Marino', price: 29, desc: 'Básico versátil diario.', kind: 'ropa', color: '#1E3A8A' },
      { id: 'hm-vestido', name: 'Vestido Ribbed Negro', price: 27, desc: 'Canalé elástico midi.', kind: 'ropa', color: '#111827' },
    ],
  },
  {
    id: 'massimo-dutti',
    name: 'Massimo Dutti',
    tagline: 'Elegancia Atemporal',
    category: 'moda',
    theme: 'fashion_luxury',
    floor: 1,
    x: 11,
    z: -41,
    w: 18,
    d: 12,
    facing: 'south',
    brandBg: '#1F2937',
    brandFg: '#F5EFE6',
    brandAccent: '#C5A059',
    floorTint: '#DDD5C7',
    wallTint: '#F6F2EB',
    products: [
      { id: 'md-americana', name: 'Americana Lana Italiana', price: 215, desc: 'Sastrería premium marino.', kind: 'ropa', color: '#1E293B' },
      { id: 'md-zapatos', name: 'Mocasín Ante Tabaco', price: 129, desc: 'Hecho en España.', kind: 'zapatillas', color: '#92400E' },
      { id: 'md-cinturon', name: 'Cinturón Piel Hebilla Oro', price: 49, desc: 'Piel vacuno curtición vegetal.', kind: 'accesorio', color: '#451A03' },
    ],
  },
  {
    id: 'cortefiel',
    name: 'Cortefiel',
    tagline: 'Moda Hombre y Mujer',
    category: 'moda',
    theme: 'fashion_luxury',
    floor: 1,
    x: 33,
    z: -41,
    w: 18,
    d: 12,
    facing: 'south',
    brandBg: '#0F172A',
    brandFg: '#F8FAFC',
    brandAccent: '#94A3B8',
    floorTint: '#E5E7EB',
    wallTint: '#F8FAFC',
    products: [
      { id: 'cf-polo', name: 'Polo Piqué Clásico', price: 39, desc: 'Corte regular transpirable.', kind: 'ropa', color: '#0F766E' },
      { id: 'cf-parka', name: 'Parka Técnica Invierno', price: 139, desc: 'Cortavientos y térmica.', kind: 'ropa', color: '#334155' },
      { id: 'cf-bufanda', name: 'Bufanda Lana Cuadros', price: 29, desc: 'Tacto suave burdeos.', kind: 'accesorio', color: '#7F1D1D' },
    ],
  },

  // ===================== PLANTA 1 — EAST WING: TECNOLOGÍA & GAMING (facing West, X = +45..+69) =====================
  {
    id: 'mediamarkt',
    name: 'MediaMarkt',
    tagline: '¡Yo no soy tonto!',
    category: 'tecnologia',
    theme: 'tech',
    floor: 1,
    x: 57,
    z: -22,
    w: 24,
    d: 18,
    facing: 'west',
    brandBg: '#DF0000',
    brandFg: '#FFFFFF',
    brandAccent: '#111827',
    floorTint: '#E5E7EB',
    wallTint: '#F3F4F6',
    products: [
      { id: 'mm-tv', name: 'Smart TV OLED 55" 4K', price: 899, desc: '120Hz HDR Dolby Vision.', kind: 'tv', color: '#0F172A' },
      { id: 'mm-laptop', name: 'Portátil UltraBook 16GB', price: 749, desc: 'SSD 1TB pantalla Retina.', kind: 'ordenador', color: '#64748B' },
      { id: 'mm-auric', name: 'Auriculares ANC Pro', price: 199, desc: 'Cancelación activa ruido.', kind: 'accesorio', color: '#1E293B' },
      { id: 'mm-tablet', name: 'Tablet Creativa 11"', price: 389, desc: 'Incluye lápiz óptico.', kind: 'ordenador', color: '#475569' },
      { id: 'mm-movil', name: 'Smartphone Vision X 5G', price: 649, desc: 'Cámara 108MP batería 5000mAh.', kind: 'movil', color: '#DC2626' },
    ],
  },
  {
    id: 'game',
    name: 'GAME',
    tagline: 'Consolas, juegos y merch',
    category: 'tecnologia',
    theme: 'gaming',
    floor: 1,
    x: 57,
    z: -4.5,
    w: 24,
    d: 13,
    facing: 'west',
    brandBg: '#4C1D95',
    brandFg: '#FFFFFF',
    brandAccent: '#22D3EE',
    floorTint: '#1E1B4B',
    wallTint: '#0F172A',
    products: [
      { id: 'gm-consola', name: 'Consola NextGen 1TB', price: 499, desc: 'Mando inalámbrico háptico.', kind: 'videojuego', color: '#6366F1' },
      { id: 'gm-juego1', name: 'Sherry Drift 2026', price: 69, desc: 'Carreras callejeras Andalucía.', kind: 'videojuego', color: '#22D3EE' },
      { id: 'gm-juego2', name: 'Crónicas de Alcalá RPG', price: 59, desc: 'Mundo abierto edición física.', kind: 'videojuego', color: '#A855F7' },
      { id: 'gm-mando', name: 'Mando Pro RGB', price: 89, desc: 'Palancas traseras programables.', kind: 'accesorio', color: '#06B6D4' },
    ],
  },
  {
    id: 'tienda-moviles',
    name: 'MovilSur',
    tagline: 'Telefonía libre',
    category: 'tecnologia',
    theme: 'mobile',
    floor: 1,
    x: 57,
    z: 10.5,
    w: 24,
    d: 13,
    facing: 'west',
    brandBg: '#0369A1',
    brandFg: '#FFFFFF',
    brandAccent: '#38BDF8',
    floorTint: '#F1F5F9',
    wallTint: '#E0F2FE',
    products: [
      { id: 'mov-pro', name: 'Galaxy Apex 256GB', price: 799, desc: 'Titanio pantalla AMOLED.', kind: 'movil', color: '#0284C7' },
      { id: 'mov-lite', name: 'Phone Lite 128GB', price: 279, desc: 'Carga rápida 67W.', kind: 'movil', color: '#38BDF8' },
      { id: 'mov-funda', name: 'Funda MagSafe Antigolpe', price: 24, desc: 'Silicona premium.', kind: 'accesorio', color: '#0EA5E9' },
      { id: 'mov-carg', name: 'Powerbank 20000mAh', price: 39, desc: 'USB-C doble salida.', kind: 'accesorio', color: '#1E293B' },
    ],
  },
  {
    id: 'pc-gaming',
    name: 'ByteArena Gaming',
    tagline: 'Informática y gaming',
    category: 'tecnologia',
    theme: 'gaming',
    floor: 1,
    x: 57,
    z: 25,
    w: 24,
    d: 12,
    facing: 'west',
    brandBg: '#0F172A',
    brandFg: '#E2E8F0',
    brandAccent: '#10B981',
    floorTint: '#111827',
    wallTint: '#1E293B',
    products: [
      { id: 'pc-tower', name: 'PC Gaming RTX Titan', price: 1299, desc: '32GB DDR5, refrigeración líquida.', kind: 'ordenador', color: '#10B981' },
      { id: 'pc-mon', name: 'Monitor Curvo 27" 240Hz', price: 289, desc: 'Panel IPS 1ms.', kind: 'tv', color: '#06B6D4' },
      { id: 'pc-kb', name: 'Teclado Mecánico 65%', price: 115, desc: 'Switches lineales PBT.', kind: 'accesorio', color: '#34D399' },
      { id: 'pc-mouse', name: 'Ratón Ultraligero 49g', price: 79, desc: 'Sensor óptico 26K DPI.', kind: 'accesorio', color: '#A7F3D0' },
    ],
  },

  // ===================== PLANTA 1 — SOUTH WING: HOGAR, BELLEZA & JOVEN (facing North, Z = +35..+47) =====================
  {
    id: 'zara-home',
    name: 'Zara Home',
    tagline: 'Decoración y textil',
    category: 'hogar',
    theme: 'home',
    floor: 1,
    x: -60,
    z: 41,
    w: 16,
    d: 12,
    facing: 'north',
    brandBg: '#F5F0E8',
    brandFg: '#1C1917',
    brandAccent: '#78716C',
    floorTint: '#EFEAE0',
    wallTint: '#FAF8F4',
    products: [
      { id: 'zh-sabanas', name: 'Juego Sábanas Lino', price: 115, desc: 'Tejido lavado piedra.', kind: 'decoracion', color: '#E7E5E4' },
      { id: 'zh-jarron', name: 'Jarrón Terracota Mate', price: 45, desc: 'Artesanía líneas puras.', kind: 'decoracion', color: '#B45309' },
      { id: 'zh-difusor', name: 'Mikado Té Blanco 200ml', price: 36, desc: 'Aroma fresco hogar.', kind: 'decoracion', color: '#D6D3D1' },
    ],
  },
  {
    id: 'tienda-decoracion',
    name: 'Casa Bonita',
    tagline: 'Espejos e iluminación',
    category: 'hogar',
    theme: 'home',
    floor: 1,
    x: -42.5,
    z: 41,
    w: 15,
    d: 12,
    facing: 'north',
    brandBg: '#14532D',
    brandFg: '#F0FDF4',
    brandAccent: '#86EFAC',
    floorTint: '#F4F4F5',
    wallTint: '#ECFDF5',
    products: [
      { id: 'dec-espejo', name: 'Espejo Arco Dorado', price: 98, desc: '160x60cm marco fino.', kind: 'decoracion', color: '#D4AF37' },
      { id: 'dec-cuadro', name: 'Lienzo Abstracto Sur', price: 54, desc: 'Tonos terracota y arena.', kind: 'decoracion', color: '#EA580C' },
      { id: 'dec-planta', name: 'Olivo Decorativo 140cm', price: 69, desc: 'Maceta cerámica incluida.', kind: 'decoracion', color: '#15803D' },
    ],
  },
  {
    id: 'new-yorker',
    name: 'New Yorker',
    tagline: 'Dress for the Moment',
    category: 'moda',
    theme: 'fashion_youth',
    floor: 1,
    x: -26,
    z: 41,
    w: 14,
    d: 12,
    facing: 'north',
    brandBg: '#DC2626',
    brandFg: '#FFFFFF',
    brandAccent: '#111827',
    floorTint: '#D4D4D4',
    wallTint: '#262626',
    products: [
      { id: 'ny-denim', name: 'Cazadora Vaquera Negra', price: 42, desc: 'Desgaste urbano clásico.', kind: 'ropa', color: '#18181B' },
      { id: 'ny-top', name: 'Camiseta Oversize Graphic', price: 16, desc: 'Estampado espalda neón.', kind: 'ropa', color: '#EF4444' },
      { id: 'ny-beanie', name: 'Gorro Punto Rib', price: 10, desc: 'Ajuste streetwear.', kind: 'accesorio', color: '#404040' },
    ],
  },
  {
    id: 'oysho',
    name: 'Oysho',
    tagline: 'Sport & Homewear',
    category: 'moda',
    theme: 'fashion',
    floor: 1,
    x: -10,
    z: 41,
    w: 14,
    d: 12,
    facing: 'north',
    brandBg: '#57534E',
    brandFg: '#FAFAF9',
    brandAccent: '#D6D3D1',
    floorTint: '#F5F5F4',
    wallTint: '#FFFFFF',
    products: [
      { id: 'oy-yoga', name: 'Set Yoga Seamless', price: 54, desc: 'Tejido compresión suave.', kind: 'ropa', color: '#78716C' },
      { id: 'oy-esterilla', name: 'Esterilla Corcho Natural', price: 39, desc: 'Antideslizante ecológica.', kind: 'accesorio', color: '#B08968' },
      { id: 'oy-bata', name: 'Bata Waffle Algodón', price: 46, desc: 'Estilo spa en casa.', kind: 'ropa', color: '#E7E5E4' },
    ],
  },
  {
    id: 'primor',
    name: 'Primor',
    tagline: 'Perfumería y Cosmética',
    category: 'belleza',
    theme: 'beauty',
    floor: 1,
    x: 10,
    z: 41,
    w: 14,
    d: 12,
    facing: 'north',
    brandBg: '#BE185D',
    brandFg: '#FFFFFF',
    brandAccent: '#F9A8D4',
    floorTint: '#FDF2F8',
    wallTint: '#FFFFFF',
    products: [
      { id: 'prm-serum', name: 'Sérum Vitamina C Glow', price: 22, desc: 'Luminosidad facial diaria.', kind: 'perfume', color: '#F59E0B' },
      { id: 'prm-pal', name: 'Paleta Sombras Sunset', price: 29, desc: '18 tonos mate y shimmer.', kind: 'perfume', color: '#EC4899' },
      { id: 'prm-edp', name: 'Bruma Floral 100ml', price: 18, desc: 'Azahar y jazmín de Jerez.', kind: 'perfume', color: '#F472B6' },
    ],
  },
  {
    id: 'perfumeria',
    name: 'Esencia Sur',
    tagline: 'Alta Perfumería Niche',
    category: 'belleza',
    theme: 'beauty',
    floor: 1,
    x: 26,
    z: 41,
    w: 14,
    d: 12,
    facing: 'north',
    brandBg: '#312E81',
    brandFg: '#FEF3C7',
    brandAccent: '#D4AF37',
    floorTint: '#F5F3FF',
    wallTint: '#EDE9FE',
    products: [
      { id: 'prf-oud', name: 'Oud Imperial 100ml', price: 145, desc: 'Fragancia amaderada intensa.', kind: 'perfume', color: '#7C3AED' },
      { id: 'prf-citrus', name: 'Naranjo Real EDP', price: 95, desc: 'Cítricos frescos de la tierra.', kind: 'perfume', color: '#F59E0B' },
      { id: 'prf-vela', name: 'Vela Perfumada Sándalo', price: 34, desc: '60 horas de duración.', kind: 'decoracion', color: '#C4B5FD' },
    ],
  },
  {
    id: 'joyeria',
    name: 'Joyería Brillo',
    tagline: 'Oro, plata y relojería',
    category: 'belleza',
    theme: 'jewelry',
    floor: 1,
    x: 42.5,
    z: 41,
    w: 15,
    d: 12,
    facing: 'north',
    brandBg: '#1C1917',
    brandFg: '#FDE68A',
    brandAccent: '#EAB308',
    floorTint: '#292524',
    wallTint: '#1C1917',
    products: [
      { id: 'joy-reloj', name: 'Reloj Cronógrafo Dorado', price: 249, desc: 'Cristal zafiro sumergible.', kind: 'accesorio', color: '#EAB308' },
      { id: 'joy-anillo', name: 'Anillo Plata Circonita', price: 65, desc: 'Acabado rodio brillante.', kind: 'accesorio', color: '#E2E8F0' },
      { id: 'joy-collar', name: 'Colgante Estrella Oro', price: 120, desc: 'Cadena fina 45cm.', kind: 'accesorio', color: '#FACC15' },
    ],
  },
  {
    id: 'accesorios-bolsos',
    name: 'Atelier Bolsos',
    tagline: 'Accesorios y piel',
    category: 'belleza',
    theme: 'accessories',
    floor: 1,
    x: 60,
    z: 41,
    w: 16,
    d: 12,
    facing: 'north',
    brandBg: '#7C2D12',
    brandFg: '#FFEDD5',
    brandAccent: '#F59E0B',
    floorTint: '#FEF3C7',
    wallTint: '#FFFBEB',
    products: [
      { id: 'acc-tote', name: 'Bolso Tote Piel Cognac', price: 89, desc: 'Asa larga desmontable.', kind: 'accesorio', color: '#9A3412' },
      { id: 'acc-cartera', name: 'Cartera Tarjetero RFID', price: 32, desc: 'Piel grano fina.', kind: 'accesorio', color: '#451A03' },
      { id: 'acc-maleta', name: 'Maleta Cabina Rígida', price: 79, desc: '4 ruedas 360° TSA.', kind: 'accesorio', color: '#B45309' },
    ],
  },
];

// ---------------------------------------------------------------------------
// 10 RESTAURANTS & CAFÉS (Planta 2 — North Row + Terrace Pavilion Row, ZERO overlap!)
// ---------------------------------------------------------------------------
export const AREA_SUR_RESTAURANTS: AreaSurRestaurantDef[] = [
  // North Food Court Row (Z = -47..-35, facing South toward atrium & seating)
  {
    id: 'kfc',
    name: 'KFC',
    tagline: 'Pollo frito receta original',
    floor: 2,
    x: -25.5,
    z: -41,
    w: 11,
    d: 12,
    facing: 'south',
    brandBg: '#B91C1C',
    brandFg: '#FFFFFF',
    brandAccent: '#111827',
    cuisine: 'Americana',
    menu: [
      { id: 'kfc-cubo', name: 'Cubo 10 Tiras Crujientes', price: 16, desc: 'Con 2 salsas especiales.', kind: 'comida', color: '#B91C1C', hungerRestore: 45 },
      { id: 'kfc-menu', name: 'Menú Burger Coronel', price: 11, desc: 'Patatas y refresco grande.', kind: 'comida', color: '#DC2626', hungerRestore: 38 },
      { id: 'kfc-alitas', name: 'Alitas Picantes (6 uds)', price: 7, desc: 'Rebozado extra crujiente.', kind: 'comida', color: '#EA580C', hungerRestore: 22 },
    ],
  },
  {
    id: 'burger-king',
    name: 'Burger King',
    tagline: 'A la parrilla sabe mejor',
    floor: 2,
    x: -12.8,
    z: -41,
    w: 11,
    d: 12,
    facing: 'south',
    brandBg: '#9A3412',
    brandFg: '#FEF3C7',
    brandAccent: '#F59E0B',
    cuisine: 'Hamburguesas',
    menu: [
      { id: 'bk-whopper', name: 'Menú Doble Parrilla', price: 12, desc: 'Carne flame-grilled + aros.', kind: 'comida', color: '#D97706', hungerRestore: 42 },
      { id: 'bk-chicken', name: 'Long Chicken Crujiente', price: 9, desc: 'Lechuga fresca y mayonesa.', kind: 'comida', color: '#F59E0B', hungerRestore: 32 },
      { id: 'bk-shake', name: 'Batido Cremoso Chocolate', price: 5, desc: 'Helado vainilla y cacao.', kind: 'bebida', color: '#78350F', hungerRestore: 15 },
    ],
  },
  {
    id: '100-montaditos',
    name: '100 Montaditos',
    tagline: 'Tradición cervecera y tapas',
    floor: 2,
    x: 0,
    z: -41,
    w: 11,
    d: 12,
    facing: 'south',
    brandBg: '#0F172A',
    brandFg: '#FDE68A',
    brandAccent: '#DC2626',
    cuisine: 'Tapas',
    menu: [
      { id: '100m-tabla', name: 'Tabla 5 Montaditos Sur', price: 10, desc: 'Jamón, pringá, pollo, alioli y queso.', kind: 'comida', color: '#D97706', hungerRestore: 36 },
      { id: '100m-patatas', name: 'Patatas 4 Quesos Bacon', price: 6, desc: 'Ración para compartir.', kind: 'comida', color: '#FACC15', hungerRestore: 22 },
      { id: '100m-tinto', name: 'Jarra Tinto de Verano', price: 4, desc: 'Con limón natural bien frío.', kind: 'bebida', color: '#991B1B', hungerRestore: 10 },
    ],
  },
  {
    id: 'ribs',
    name: 'RIBS',
    tagline: 'True American Barbecue',
    floor: 2,
    x: 12.8,
    z: -41,
    w: 11,
    d: 12,
    facing: 'south',
    brandBg: '#450A0A',
    brandFg: '#FEF3C7',
    brandAccent: '#F97316',
    cuisine: 'Barbacoa',
    menu: [
      { id: 'ribs-costillar', name: 'Costillar BBQ Ahumado', price: 19, desc: 'Salsa bourbon y mazorca.', kind: 'comida', color: '#9A3412', hungerRestore: 55 },
      { id: 'ribs-nachos', name: 'Nachos Texas Chili', price: 11, desc: 'Guacamole y queso fundido.', kind: 'comida', color: '#EA580C', hungerRestore: 30 },
      { id: 'ribs-limon', name: 'Limonada Artesana', price: 4, desc: 'Hierbabuena fresca.', kind: 'bebida', color: '#FACC15', hungerRestore: 12 },
    ],
  },
  {
    id: 'hamburgueseria',
    name: 'Sherry Smash',
    tagline: 'Hamburguesería gourmet',
    floor: 2,
    x: 25.5,
    z: -41,
    w: 11,
    d: 12,
    facing: 'south',
    brandBg: '#1E293B',
    brandFg: '#F8FAFC',
    brandAccent: '#F59E0B',
    cuisine: 'Gourmet Burger',
    menu: [
      { id: 'shm-trufa', name: 'Smash Trufa & Cheddar', price: 15, desc: 'Pan brioche y carne madurada.', kind: 'comida', color: '#D97706', hungerRestore: 48 },
      { id: 'shm-jerez', name: 'Burger Pedro Ximénez', price: 16, desc: 'Cebolla caramelizada al vino.', kind: 'comida', color: '#92400E', hungerRestore: 50 },
      { id: 'shm-batata', name: 'Fritas de Batata Dulce', price: 6, desc: 'Con alioli de miel.', kind: 'comida', color: '#F97316', hungerRestore: 18 },
    ],
  },
  // South Terrace-Front Pavilions (Z = +21..+30, facing North, leaving wide 20m portal X=-10..+10 to Terraza Z=+32..+48!)
  {
    id: 'italiana',
    name: 'La Piazza Italiana',
    tagline: 'Pizza horno de piedra y pasta',
    floor: 2,
    x: -54,
    z: 25.5,
    w: 14,
    d: 9,
    facing: 'north',
    brandBg: '#166534',
    brandFg: '#FEF9C3',
    brandAccent: '#DC2626',
    cuisine: 'Italiana',
    menu: [
      { id: 'ita-pizza', name: 'Pizza Diavola Artesana', price: 14, desc: 'Masa madre 48h y mozzarella.', kind: 'comida', color: '#DC2626', hungerRestore: 44 },
      { id: 'ita-pasta', name: 'Tagliatelle Trufa y Setas', price: 15, desc: 'Pasta fresca al dente.', kind: 'comida', color: '#FDE047', hungerRestore: 42 },
      { id: 'ita-tira', name: 'Tiramisú Clásico', price: 6, desc: 'Mascarpone y café espresso.', kind: 'postre', color: '#78350F', hungerRestore: 20 },
    ],
  },
  {
    id: 'asiatica',
    name: 'Sakura Wok & Sushi',
    tagline: 'Cocina asiática en directo',
    floor: 2,
    x: -36,
    z: 25.5,
    w: 14,
    d: 9,
    facing: 'north',
    brandBg: '#111827',
    brandFg: '#FDE68A',
    brandAccent: '#EF4444',
    cuisine: 'Asiática',
    menu: [
      { id: 'asi-sushi', name: 'Bandeja Sushi 16 Piezas', price: 18, desc: 'Salmón, atún y uramaki crispy.', kind: 'comida', color: '#F97316', hungerRestore: 40 },
      { id: 'asi-ramen', name: 'Ramen Tonkotsu Deluxe', price: 14, desc: 'Caldo 12h, chashu y huevo.', kind: 'comida', color: '#FACC15', hungerRestore: 44 },
      { id: 'asi-gyoza', name: 'Gyozas de Pollo (6 uds)', price: 7, desc: 'Selladas a la plancha.', kind: 'comida', color: '#FCA5A5', hungerRestore: 22 },
    ],
  },
  {
    id: 'heladeria',
    name: 'Heladería Tramontana',
    tagline: 'Helados artesanos italianos',
    floor: 2,
    x: -18,
    z: 25.5,
    w: 12,
    d: 9,
    facing: 'north',
    brandBg: '#0284C7',
    brandFg: '#FFFFFF',
    brandAccent: '#F9A8D4',
    cuisine: 'Heladería',
    menu: [
      { id: 'hel-tarrina', name: 'Tarrina Artesana 2 Bolas', price: 5, desc: 'Pistacho y chocolate belga.', kind: 'postre', color: '#34D399', hungerRestore: 18 },
      { id: 'hel-crepe', name: 'Crêpe Nutella y Fresas', price: 7, desc: 'Recién hecho en plancha.', kind: 'postre', color: '#F472B6', hungerRestore: 25 },
    ],
  },
  {
    id: 'pasteleria',
    name: 'Pastelería La Dulce',
    tagline: 'Obrador y tartas diarias',
    floor: 2,
    x: 18,
    z: 25.5,
    w: 12,
    d: 9,
    facing: 'north',
    brandBg: '#831843',
    brandFg: '#FCE7F3',
    brandAccent: '#FBBF24',
    cuisine: 'Pastelería',
    menu: [
      { id: 'pas-cheesecake', name: 'Tarta Queso al Horno', price: 6, desc: 'Cremosa corazón fundente.', kind: 'postre', color: '#FDE68A', hungerRestore: 22 },
      { id: 'pas-croissant', name: 'Croissant Mantequilla', price: 3, desc: 'Hojaldre francés crujiente.', kind: 'postre', color: '#D97706', hungerRestore: 15 },
      { id: 'pas-caja', name: 'Caja 6 Pastelitos Sur', price: 14, desc: 'Selección tradicional obrador.', kind: 'postre', color: '#F472B6', hungerRestore: 38 },
    ],
  },
  {
    id: 'cafeteria',
    name: 'Café Central',
    tagline: 'Especialidad, brunch y tertulia',
    floor: 2,
    x: 42,
    z: 25.5,
    w: 16,
    d: 9,
    facing: 'north',
    brandBg: '#3F2E21',
    brandFg: '#FEF3C7',
    brandAccent: '#D4A373',
    cuisine: 'Cafetería',
    menu: [
      { id: 'caf-latte', name: 'Cappuccino Especialidad', price: 4, desc: 'Tueste natural arte latte.', kind: 'bebida', color: '#B45309', hungerRestore: 12 },
      { id: 'caf-tostada', name: 'Tostada Jamón y AOVE', price: 6, desc: 'Mollete artesano de pueblo.', kind: 'comida', color: '#DC2626', hungerRestore: 26 },
      { id: 'caf-zumo', name: 'Zumo Naranja Recién', price: 4, desc: 'Exprimido al instante.', kind: 'bebida', color: '#F59E0B', hungerRestore: 14 },
    ],
  },
];

// ---------------------------------------------------------------------------
// CINES YELMO — 4 Original Fictional Movies
// ---------------------------------------------------------------------------
export const AREA_SUR_MOVIES: AreaSurMovie[] = [
  {
    id: 'mov-estacion-sur',
    title: 'Estación Sur: Horizonte 2099',
    genre: 'Ciencia Ficción',
    durationMin: 128,
    rating: '+12',
    tagline: 'El último tren orbital sale desde la bahía.',
    posterBg: '#0F172A',
    posterAccent: '#38BDF8',
    posterAccent2: '#A855F7',
    price: 9,
    auditorium: 1,
    showtimes: ['16:30', '19:15', '22:00'],
    screenStyle: 'scifi',
  },
  {
    id: 'mov-sombra-bodega',
    title: 'La Sombra de la Bodega',
    genre: 'Thriller Noir',
    durationMin: 112,
    rating: '+16',
    tagline: 'Algunos secretos reposan en barrica cien años.',
    posterBg: '#1C1917',
    posterAccent: '#F59E0B',
    posterAccent2: '#DC2626',
    price: 9,
    auditorium: 2,
    showtimes: ['17:00', '19:45', '22:30'],
    screenStyle: 'noir',
  },
  {
    id: 'mov-luz-alcala',
    title: 'Luces del Guadalete',
    genre: 'Drama & Aventura',
    durationMin: 105,
    rating: 'TP',
    tagline: 'Un verano inolvidable entre murallas y guitarras.',
    posterBg: '#14532D',
    posterAccent: '#FDE047',
    posterAccent2: '#FB923C',
    price: 8,
    auditorium: 3,
    showtimes: ['16:00', '18:30', '21:00'],
    screenStyle: 'andalusia',
  },
  {
    id: 'mov-velocidad-circuito',
    title: 'Curva de Fuego',
    genre: 'Acción',
    durationMin: 118,
    rating: '+12',
    tagline: 'A 320 km/h solo existe el asfalto.',
    posterBg: '#450A0A',
    posterAccent: '#EF4444',
    posterAccent2: '#FACC15',
    price: 10,
    auditorium: 1,
    showtimes: ['18:00', '20:45', '23:15'],
    screenStyle: 'scifi',
  },
];

export const AREA_SUR_CINEMA_SNACKS: AreaSurProduct[] = [
  { id: 'cine-palomitas', name: 'Cubo Palomitas Gigante', price: 7, desc: 'Saladas o dulces recién hechas.', kind: 'comida', color: '#FACC15', hungerRestore: 22 },
  { id: 'cine-combo', name: 'Combo Dúo Palomitas + 2 Refrescos', price: 12, desc: 'Ideal para la sesión.', kind: 'comida', color: '#EF4444', hungerRestore: 30 },
  { id: 'cine-nachos', name: 'Nachos con Queso Fundido', price: 6, desc: 'Jalapeños opcionales.', kind: 'comida', color: '#F97316', hungerRestore: 20 },
  { id: 'cine-agua', name: 'Agua Mineral 750ml', price: 3, desc: 'Bien fría.', kind: 'bebida', color: '#38BDF8', hungerRestore: 8 },
];

// ---------------------------------------------------------------------------
// MERCADONA — Complete Aisles & 24 Grocery Items (aligned inside X=-69..-33, Z=-34..+34)
// ---------------------------------------------------------------------------
export const AREA_SUR_MERCADONA_ITEMS: AreaSurGroceryItem[] = [
  { id: 'mer-naranjas', name: 'Malla Naranjas 3kg', price: 5, desc: 'Dulces de Andalucía.', kind: 'supermercado', color: '#F97316', aisle: 'fruteria', hungerRestore: 14 },
  { id: 'mer-fresas', name: 'Fresas de Temporada', price: 4, desc: 'Caja 500g seleccionadas.', kind: 'supermercado', color: '#EF4444', aisle: 'fruteria', hungerRestore: 12 },
  { id: 'mer-aguacate', name: 'Aguacates Hass (2 uds)', price: 3, desc: 'En su punto de madurez.', kind: 'supermercado', color: '#16A34A', aisle: 'fruteria', hungerRestore: 14 },
  { id: 'mer-pollo', name: 'Pechuga de Pollo 1kg', price: 7, desc: 'Fileteada fresca.', kind: 'supermercado', color: '#FCA5A5', aisle: 'carniceria', hungerRestore: 22 },
  { id: 'mer-jamon', name: 'Jamón Ibérico Loncheado', price: 12, desc: 'Sobre 100g curación bodega.', kind: 'supermercado', color: '#991B1B', aisle: 'carniceria', hungerRestore: 24 },
  { id: 'mer-burger', name: 'Burgers Ternera (4 uds)', price: 6, desc: 'Receta carnicería tradicional.', kind: 'supermercado', color: '#B91C1C', aisle: 'carniceria', hungerRestore: 28 },
  { id: 'mer-salmon', name: 'Lomos de Salmón Fresco', price: 9, desc: 'Sin espinas listos para plancha.', kind: 'supermercado', color: '#FB7185', aisle: 'pescaderia', hungerRestore: 24 },
  { id: 'mer-gambas', name: 'Gambas de la Bahía 500g', price: 11, desc: 'Sabor intenso cocido.', kind: 'supermercado', color: '#F43F5E', aisle: 'pescaderia', hungerRestore: 20 },
  { id: 'mer-dorada', name: 'Dorada de Estero', price: 8, desc: 'Frescura diaria del sur.', kind: 'supermercado', color: '#94A3B8', aisle: 'pescaderia', hungerRestore: 22 },
  { id: 'mer-pizza-c', name: 'Pizza 4 Quesos Horno', price: 4, desc: 'Masa fina congelada.', kind: 'supermercado', color: '#FACC15', aisle: 'congelados', hungerRestore: 26 },
  { id: 'mer-helado', name: 'Tarrina Vainilla Macadamia', price: 4, desc: '500ml cremosa.', kind: 'supermercado', color: '#FEF08A', aisle: 'congelados', hungerRestore: 18 },
  { id: 'mer-croquetas', name: 'Croquetas Jamón Casero', price: 4, desc: 'Bolsa 500g doradas.', kind: 'supermercado', color: '#D97706', aisle: 'congelados', hungerRestore: 22 },
  { id: 'mer-agua', name: 'Pack 6 Botellas Agua', price: 3, desc: 'Mineralización débil.', kind: 'supermercado', color: '#38BDF8', aisle: 'bebidas', hungerRestore: 10 },
  { id: 'mer-cola', name: 'Pack 6 Refresco Cola', price: 5, desc: 'Latas 33cl bien frías.', kind: 'supermercado', color: '#1E293B', aisle: 'bebidas', hungerRestore: 8 },
  { id: 'mer-zumo', name: 'Zumo Piña Natural 1L', price: 2, desc: 'Sin azúcares añadidos.', kind: 'supermercado', color: '#EAB308', aisle: 'bebidas', hungerRestore: 10 },
  { id: 'mer-deterg', name: 'Detergente Líquido 45L', price: 7, desc: 'Aroma marsella.', kind: 'supermercado', color: '#2563EB', aisle: 'limpieza' },
  { id: 'mer-lavav', name: 'Lavavajillas Concentrado', price: 3, desc: 'Poder antigrasa limón.', kind: 'supermercado', color: '#22C55E', aisle: 'limpieza' },
  { id: 'mer-papel', name: 'Papel Cocina Triple Capa', price: 4, desc: 'Pack 4 rollos XXL.', kind: 'supermercado', color: '#F8FAFC', aisle: 'limpieza' },
  { id: 'mer-gel', name: 'Gel Ducha Avena 750ml', price: 3, desc: 'Piel suave pH neutro.', kind: 'supermercado', color: '#E2E8F0', aisle: 'higiene' },
  { id: 'mer-champu', name: 'Champú Reparador Argon', price: 4, desc: 'Brillo y nutrición.', kind: 'supermercado', color: '#F59E0B', aisle: 'higiene' },
  { id: 'mer-pasta', name: 'Pasta Dental Menta Fresca', price: 2, desc: 'Protección total 100ml.', kind: 'supermercado', color: '#06B6D4', aisle: 'higiene' },
  { id: 'mer-aove', name: 'Aceite Oliva Virgen Extra 1L', price: 10, desc: 'Cosecha temprana sur.', kind: 'supermercado', color: '#84CC16', aisle: 'despensa' },
  { id: 'mer-arroz', name: 'Arroz Redondo Extra 1kg', price: 2, desc: 'Perfecto para paella.', kind: 'supermercado', color: '#FDE68A', aisle: 'despensa' },
  { id: 'mer-cafe', name: 'Café Molido Natural 500g', price: 5, desc: 'Tueste medio equilibrado.', kind: 'supermercado', color: '#78350F', aisle: 'despensa' },
];

export const MERCADONA_AISLE_META: Record<
  AreaSurGroceryItem['aisle'],
  { label: string; color: string; x: number; z: number }
> = {
  fruteria: { label: 'Frutería', color: '#16A34A', x: -45, z: 22 },
  carniceria: { label: 'Carnicería', color: '#DC2626', x: -60, z: 20 },
  pescaderia: { label: 'Pescadería', color: '#0284C7', x: -60, z: 4 },
  congelados: { label: 'Congelados', color: '#38BDF8', x: -60, z: -14 },
  bebidas: { label: 'Bebidas', color: '#2563EB', x: -45, z: -18 },
  limpieza: { label: 'Limpieza', color: '#059669', x: -45, z: -6 },
  higiene: { label: 'Higiene', color: '#EC4899', x: -45, z: 8 },
  despensa: { label: 'Despensa', color: '#D97706', x: -53, z: -26 },
};

// Lookups
export const AREA_SUR_STORE_MAP = new Map<string, AreaSurStoreDef>(AREA_SUR_STORES.map((s) => [s.id, s]));
export const AREA_SUR_RESTAURANT_MAP = new Map<string, AreaSurRestaurantDef>(AREA_SUR_RESTAURANTS.map((r) => [r.id, r]));
export const AREA_SUR_MOVIE_MAP = new Map<string, AreaSurMovie>(AREA_SUR_MOVIES.map((m) => [m.id, m]));
export const AREA_SUR_GROCERY_MAP = new Map<string, AreaSurGroceryItem>(AREA_SUR_MERCADONA_ITEMS.map((i) => [i.id, i]));

export function findAreaSurCatalogItem(
  storeId: string,
  itemId: string,
): { item: AreaSurProduct; storeName: string; category: string } | null {
  if (storeId === 'cines-yelmo') {
    const snack = AREA_SUR_CINEMA_SNACKS.find((s) => s.id === itemId);
    if (snack) return { item: snack, storeName: 'Cines Yelmo', category: 'cine' };
    return null;
  }
  const store = AREA_SUR_STORE_MAP.get(storeId);
  if (store) {
    const item = store.products.find((p) => p.id === itemId);
    if (item) return { item, storeName: store.name, category: store.category };
  }
  const rest = AREA_SUR_RESTAURANT_MAP.get(storeId);
  if (rest) {
    const item = rest.menu.find((p) => p.id === itemId);
    if (item) return { item, storeName: rest.name, category: 'restauracion' };
  }
  return null;
}

export function buildDirectoryPoints(): AreaSurDirectoryPoint[] {
  const pts: AreaSurDirectoryPoint[] = [];
  for (const s of AREA_SUR_STORES) {
    pts.push({
      id: `store:${s.id}`,
      name: s.name,
      subtitle: s.tagline,
      floor: s.floor,
      x: s.x,
      z: s.z,
      kind: 'store',
      color: s.brandBg,
    });
  }
  for (const r of AREA_SUR_RESTAURANTS) {
    pts.push({
      id: `food:${r.id}`,
      name: r.name,
      subtitle: r.cuisine,
      floor: 2,
      x: r.x,
      z: r.z,
      kind: 'food',
      color: r.brandBg,
    });
  }
  pts.push({
    id: 'venue:mercadona',
    name: 'Mercadona',
    subtitle: 'Supermercado completo',
    floor: 0,
    x: AREA_SUR_MERCADONA_BOUNDS.entranceX + 3,
    z: AREA_SUR_MERCADONA_BOUNDS.entranceZ,
    kind: 'mercadona',
    color: '#0F766E',
  });
  pts.push({
    id: 'venue:cines-yelmo',
    name: 'Cines Yelmo',
    subtitle: '3 Salas · Taquilla · Palomitas',
    floor: 2,
    x: AREA_SUR_CINEMA_BOUNDS.lobbyX + 18,
    z: AREA_SUR_CINEMA_BOUNDS.lobbyZ,
    kind: 'cinema',
    color: '#991B1B',
  });
  pts.push({
    id: 'venue:ilusiona',
    name: 'Ilusiona Bolera y Ocio',
    subtitle: 'Bolos, Arcade, VR, Láser Tag',
    floor: 2,
    x: AREA_SUR_ILUSIONA_BOUNDS.x - 16,
    z: AREA_SUR_ILUSIONA_BOUNDS.z,
    kind: 'bowling',
    color: '#4F46E5',
  });
  pts.push({
    id: 'venue:terrace',
    name: 'Terraza Mirador Jerez',
    subtitle: 'Vistas exteriores y descanso',
    floor: 2,
    x: 0,
    z: AREA_SUR_TERRACE_BOUNDS.z,
    kind: 'terrace',
    color: '#0EA5E9',
  });
  for (const el of AREA_SUR_ELEVATORS) {
    for (const f of [0, 1, 2] as AreaSurFloor[]) {
      pts.push({
        id: `elev:${el.id}:${f}`,
        name: el.name,
        subtitle: 'Conecta P0 · P1 · P2',
        floor: f,
        x: el.x + (el.doorSide === 'west' ? -4.5 : 4.5),
        z: el.z,
        kind: 'elevator',
        color: '#64748B',
      });
    }
  }
  for (const sv of AREA_SUR_SERVICES) {
    pts.push({
      id: `svc:${sv.id}`,
      name: sv.name,
      subtitle: sv.id === 'info-desk' ? 'Información y directorio' : 'Servicios',
      floor: sv.floor,
      x: sv.x,
      z: sv.z,
      kind: sv.id === 'info-desk' ? 'info' : 'restroom',
      color: sv.id === 'info-desk' ? '#D97706' : '#475569',
    });
  }
  pts.push({
    id: 'venue:exit',
    name: 'Salida a Jerez',
    subtitle: 'Puertas automáticas · Parking',
    floor: 0,
    x: 0,
    z: MALL_HALF_D - 5,
    kind: 'exit',
    color: '#10B981',
  });
  return pts;
}
