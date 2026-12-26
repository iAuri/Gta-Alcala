import type { BootstrapResponse } from './types.ts';

export type SupermarketAisleId = 'frutas' | 'verduras' | 'procesados' | 'lacteos' | 'panaderia';

export interface SupermarketProductDef {
  slug: string;
  name: string;
  aisle: SupermarketAisleId;
  priceGzc: number;
  color: string;
  accentColor: string;
  shape: 'sphere' | 'box' | 'bottle' | 'carton' | 'bag' | 'loaf' | 'produce';
}

export interface SupermarketStateResponse {
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  practice: boolean;
  balance: number;
  nextResetIso: string;
  checkoutsToday: number;
  thievesCaughtToday: number;
}

export interface SupermarketStartResponse {
  ok: boolean;
  sessionId: string;
  practice: boolean;
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  nextResetIso: string;
}

export interface SupermarketEventResponse {
  ok: boolean;
  kind: 'checkout' | 'thief_caught';
  rewardGzc: number;
  practice: boolean;
  hitCap: boolean;
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  balance: number;
  xpGained: number;
  prestigeGained: number;
  state?: BootstrapResponse;
}

/** Tope diario estricto del Supermercado Mercadona (reinicio 10:00 Europe/Madrid). */
export const SUPERMARKET_DAILY_CAP = 2_500;
export const SUPERMARKET_SESSION_TTL_MS = 1000 * 60 * 18;
export const SUPERMARKET_MIN_EVENT_INTERVAL_MS = 850;
export const SUPERMARKET_MAX_EVENTS_PER_SESSION = 110;
export const SUPERMARKET_MAX_STRIKES = 1;

export const SUPERMARKET_CHECKOUT_MAX_REWARD = 260;
export const SUPERMARKET_THIEF_MAX_REWARD = 260;

export const SUPERMARKET_AISLE_LABELS: Record<SupermarketAisleId, string> = {
  frutas: 'Frutería',
  verduras: 'Verdulería',
  procesados: 'Alimentación',
  lacteos: 'Lácteos y Frío',
  panaderia: 'Panadería',
};

export const SUPERMARKET_PRODUCTS: readonly SupermarketProductDef[] = [
  // Frutas
  {
    slug: 'naranjas-valencia',
    name: 'Naranjas Malla',
    aisle: 'frutas',
    priceGzc: 18,
    color: '#f97316',
    accentColor: '#15803d',
    shape: 'produce',
  },
  {
    slug: 'manzanas-rojas',
    name: 'Manzanas Fuji',
    aisle: 'frutas',
    priceGzc: 16,
    color: '#dc2626',
    accentColor: '#65a30d',
    shape: 'sphere',
  },
  {
    slug: 'platanos-canarias',
    name: 'Plátanos Canarias',
    aisle: 'frutas',
    priceGzc: 20,
    color: '#facc15',
    accentColor: '#a16207',
    shape: 'produce',
  },
  // Verduras
  {
    slug: 'tomates-pera',
    name: 'Tomates Pera',
    aisle: 'verduras',
    priceGzc: 15,
    color: '#ef4444',
    accentColor: '#16a34a',
    shape: 'sphere',
  },
  {
    slug: 'lechuga-iceberg',
    name: 'Lechuga Fresca',
    aisle: 'verduras',
    priceGzc: 14,
    color: '#4ade80',
    accentColor: '#166534',
    shape: 'sphere',
  },
  {
    slug: 'berenjena-malla',
    name: 'Berenjenas',
    aisle: 'verduras',
    priceGzc: 17,
    color: '#6b21a8',
    accentColor: '#15803d',
    shape: 'produce',
  },
  // Procesados
  {
    slug: 'cereales-choco',
    name: 'Cereales Crujientes',
    aisle: 'procesados',
    priceGzc: 28,
    color: '#f59e0b',
    accentColor: '#78350f',
    shape: 'box',
  },
  {
    slug: 'aceite-oliva',
    name: 'Aceite de Oliva 1L',
    aisle: 'procesados',
    priceGzc: 44,
    color: '#84cc16',
    accentColor: '#14532d',
    shape: 'bottle',
  },
  {
    slug: 'pasta-italiana',
    name: 'Pasta Macarrones',
    aisle: 'procesados',
    priceGzc: 22,
    color: '#1d4ed8',
    accentColor: '#facc15',
    shape: 'bag',
  },
  {
    slug: 'galletas-hacen',
    name: 'Galletas Cacao',
    aisle: 'procesados',
    priceGzc: 24,
    color: '#b91c1c',
    accentColor: '#fef08a',
    shape: 'box',
  },
  {
    slug: 'patatas-bolsa',
    name: 'Patatas Artesanas',
    aisle: 'procesados',
    priceGzc: 20,
    color: '#ea580c',
    accentColor: '#fde047',
    shape: 'bag',
  },
  {
    slug: 'refresco-cola',
    name: 'Refresco Pack 2L',
    aisle: 'procesados',
    priceGzc: 25,
    color: '#b91c1c',
    accentColor: '#e2e8f0',
    shape: 'bottle',
  },
  // Lácteos
  {
    slug: 'leche-entera',
    name: 'Leche Entera',
    aisle: 'lacteos',
    priceGzc: 19,
    color: '#f8fafc',
    accentColor: '#0284c7',
    shape: 'carton',
  },
  {
    slug: 'zumo-naranja',
    name: 'Zumo Recién Exprimido',
    aisle: 'lacteos',
    priceGzc: 23,
    color: '#fb923c',
    accentColor: '#fef9c3',
    shape: 'carton',
  },
  {
    slug: 'queso-curado',
    name: 'Queso Curado',
    aisle: 'lacteos',
    priceGzc: 38,
    color: '#eab308',
    accentColor: '#dc2626',
    shape: 'sphere',
  },
  // Panadería
  {
    slug: 'barra-pan',
    name: 'Barra Rústica',
    aisle: 'panaderia',
    priceGzc: 14,
    color: '#d97706',
    accentColor: '#fef3c7',
    shape: 'loaf',
  },
  {
    slug: 'croissants-pack',
    name: 'Croissants Mantequilla',
    aisle: 'panaderia',
    priceGzc: 26,
    color: '#b45309',
    accentColor: '#fcd34d',
    shape: 'box',
  },
];

/** Curva suave de dificultad: cada vez más rápido, pero siempre justo y jugable. */
export function getSupermarketSpeedFactor(wave: number): number {
  const safeWave = Math.max(1, wave);
  return Math.min(2.35, 1 + Math.log1p(safeWave - 1) * 0.36);
}

/** Calcula recompensa equilibrada de cobro en caja (servidor autoritativo también valida el tope). */
export function computeCheckoutRewardGzc(itemCount: number, wave: number, streak: number): number {
  const safeItems = Math.max(1, Math.min(6, Math.round(itemCount)));
  const speedBonus = Math.min(48, Math.round((Math.max(1, wave) - 1) * 4.5));
  const streakBonus = Math.min(45, Math.max(0, streak) * 5);
  const raw = 48 + safeItems * 18 + speedBonus + streakBonus;
  return Math.max(55, Math.min(SUPERMARKET_CHECKOUT_MAX_REWARD, raw));
}

/** Calcula recompensa por pillar a un ladrón antes de que salga por la puerta. */
export function computeThiefCatchRewardGzc(wave: number, streak: number): number {
  const speedBonus = Math.min(65, Math.round((Math.max(1, wave) - 1) * 6));
  const streakBonus = Math.min(50, Math.max(0, streak) * 5);
  const raw = 95 + speedBonus + streakBonus;
  return Math.max(95, Math.min(SUPERMARKET_THIEF_MAX_REWARD, raw));
}
