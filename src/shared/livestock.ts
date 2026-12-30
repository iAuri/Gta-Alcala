export type LivestockSpeciesId = 'vaca' | 'gallina' | 'cerdo' | 'oveja' | 'cabra';

export type LivestockProductId = 'leche' | 'huevos' | 'carne' | 'lana' | 'queso' | 'abono';

export type LivestockFacilityId = 'establo' | 'gallinero' | 'porqueriza' | 'ovino' | 'almacen';

export interface LivestockParcelSpec {
  index: number;
  slug: string;
  name: string;
  column: 'west' | 'east';
  row: 0 | 1 | 2;
  mapX: number;
  mapY: number;
  width: number;
  height: number;
  basePrice: number;
  baseIncomePerHour: number;
  prestigeReward: number;
}

export const PASEO_GANADERO_CENTER_X = -2240;

export const LIVESTOCK_ZONE_BOUNDS = {
  minX: -3020,
  maxX: -1460,
  minY: 1860,
  maxY: 3400,
  groundY: 0.49,
} as const;

export const MERCADONA_AGRO_DOCK = {
  id: 'mercadona-agro',
  x: -2240,
  y: 1945,
} as const;

export const LIVESTOCK_PARCEL_WIDTH = 520;
export const LIVESTOCK_PARCEL_HEIGHT = 330;
export const LIVESTOCK_PARCEL_PRICE = 150000;

export const LIVESTOCK_PARCELS: LivestockParcelSpec[] = [
  {
    index: 1,
    slug: 'ganaderia-parcela-1',
    name: 'Parcela Ganadera I · Norte Oeste',
    column: 'west',
    row: 0,
    mapX: -2630,
    mapY: 2230,
    width: LIVESTOCK_PARCEL_WIDTH,
    height: LIVESTOCK_PARCEL_HEIGHT,
    basePrice: LIVESTOCK_PARCEL_PRICE,
    baseIncomePerHour: 120,
    prestigeReward: 350,
  },
  {
    index: 2,
    slug: 'ganaderia-parcela-2',
    name: 'Parcela Ganadera II · Norte Este',
    column: 'east',
    row: 0,
    mapX: -1850,
    mapY: 2230,
    width: LIVESTOCK_PARCEL_WIDTH,
    height: LIVESTOCK_PARCEL_HEIGHT,
    basePrice: LIVESTOCK_PARCEL_PRICE,
    baseIncomePerHour: 120,
    prestigeReward: 350,
  },
  {
    index: 3,
    slug: 'ganaderia-parcela-3',
    name: 'Parcela Ganadera III · Centro Oeste',
    column: 'west',
    row: 1,
    mapX: -2630,
    mapY: 2650,
    width: LIVESTOCK_PARCEL_WIDTH,
    height: LIVESTOCK_PARCEL_HEIGHT,
    basePrice: LIVESTOCK_PARCEL_PRICE,
    baseIncomePerHour: 120,
    prestigeReward: 350,
  },
  {
    index: 4,
    slug: 'ganaderia-parcela-4',
    name: 'Parcela Ganadera IV · Centro Este',
    column: 'east',
    row: 1,
    mapX: -1850,
    mapY: 2650,
    width: LIVESTOCK_PARCEL_WIDTH,
    height: LIVESTOCK_PARCEL_HEIGHT,
    basePrice: LIVESTOCK_PARCEL_PRICE,
    baseIncomePerHour: 120,
    prestigeReward: 350,
  },
  {
    index: 5,
    slug: 'ganaderia-parcela-5',
    name: 'Parcela Ganadera V · Sur Oeste',
    column: 'west',
    row: 2,
    mapX: -2630,
    mapY: 3070,
    width: LIVESTOCK_PARCEL_WIDTH,
    height: LIVESTOCK_PARCEL_HEIGHT,
    basePrice: LIVESTOCK_PARCEL_PRICE,
    baseIncomePerHour: 120,
    prestigeReward: 350,
  },
  {
    index: 6,
    slug: 'ganaderia-parcela-6',
    name: 'Parcela Ganadera VI · Sur Este',
    column: 'east',
    row: 2,
    mapX: -1850,
    mapY: 3070,
    width: LIVESTOCK_PARCEL_WIDTH,
    height: LIVESTOCK_PARCEL_HEIGHT,
    basePrice: LIVESTOCK_PARCEL_PRICE,
    baseIncomePerHour: 120,
    prestigeReward: 350,
  },
];

export const LIVESTOCK_PARCELS_BY_SLUG = new Map(LIVESTOCK_PARCELS.map((p) => [p.slug, p]));

export function formatLivestockParcelName(
  slug: string,
  fallbackName: string,
  ownerName: string | null | undefined,
): string {
  if (!slug.startsWith('ganaderia-parcela-')) return fallbackName;
  if (ownerName && ownerName.trim()) {
    return `Parcela de ${ownerName.trim()}`;
  }
  const spec = LIVESTOCK_PARCELS_BY_SLUG.get(slug);
  return spec?.name ?? fallbackName;
}

export type ProducingFacilityId = Exclude<LivestockFacilityId, 'almacen'>;

export const PRODUCING_FACILITY_IDS: ProducingFacilityId[] = [
  'establo',
  'gallinero',
  'porqueriza',
  'ovino',
];

export interface LivestockSpeciesDef {
  id: LivestockSpeciesId;
  name: string;
  pluralName: string;
  offspringName: string;
  breedActionLabel: string;
  facilityId: ProducingFacilityId;
  adultPrice: number;
  youngPrice: number;
  breedAssistCostGzc: number;
  baseCap: number;
  capPerTier: number;
  feedKgPerAnimalHour: number;
  growMinutes: number;
  breedMinutes: number;
  outputs: {
    productId: LivestockProductId;
    unitsPerAdultHour: number;
  }[];
  description: string;
}

export const LIVESTOCK_SPECIES: LivestockSpeciesDef[] = [
  {
    id: 'vaca',
    name: 'Vaca Lechera',
    pluralName: 'Vacas y Terneros',
    offspringName: 'Ternero',
    breedActionLabel: 'Inseminar',
    facilityId: 'establo',
    adultPrice: 74000,
    youngPrice: 53000,
    breedAssistCostGzc: 11000,
    baseCap: 4,
    capPerTier: 3,
    feedKgPerAnimalHour: 1.15,
    growMinutes: 2880,
    breedMinutes: 10080,
    outputs: [
      { productId: 'leche', unitsPerAdultHour: 0.5 },
      { productId: 'queso', unitsPerAdultHour: 0.065 },
    ],
    description: 'Ganado Holstein lechero de alta pureza. Inversión mayor que rinde leche de máxima calidad y queso curado.',
  },
  {
    id: 'gallina',
    name: 'Gallina Campera',
    pluralName: 'Gallinas y Pollitos',
    offspringName: 'Pollito',
    breedActionLabel: 'Incubar',
    facilityId: 'gallinero',
    adultPrice: 46000,
    youngPrice: 38000,
    breedAssistCostGzc: 3600,
    baseCap: 8,
    capPerTier: 6,
    feedKgPerAnimalHour: 0.16,
    growMinutes: 2880,
    breedMinutes: 10080,
    outputs: [{ productId: 'huevos', unitsPerAdultHour: 0.125 }],
    description: 'Aves camperas seleccionadas con puesta constante de huevos camperos ecológicos para Mercadona.',
  },
  {
    id: 'cerdo',
    name: 'Cerdo Ibérico',
    pluralName: 'Cerdos y Lechones',
    offspringName: 'Lechón',
    breedActionLabel: 'Montar',
    facilityId: 'porqueriza',
    adultPrice: 59000,
    youngPrice: 45000,
    breedAssistCostGzc: 7600,
    baseCap: 5,
    capPerTier: 4,
    feedKgPerAnimalHour: 0.72,
    growMinutes: 2880,
    breedMinutes: 10080,
    outputs: [{ productId: 'carne', unitsPerAdultHour: 0.18 }],
    description: 'Cerdo de cebo ibérico tradicional andaluz con excelente cotización en charcutería y carnicería.',
  },
  {
    id: 'oveja',
    name: 'Oveja Merina',
    pluralName: 'Ovejas y Corderos',
    offspringName: 'Cordero',
    breedActionLabel: 'Montar',
    facilityId: 'ovino',
    adultPrice: 50000,
    youngPrice: 40400,
    breedAssistCostGzc: 5600,
    baseCap: 5,
    capPerTier: 4,
    feedKgPerAnimalHour: 0.45,
    growMinutes: 2880,
    breedMinutes: 10080,
    outputs: [
      { productId: 'lana', unitsPerAdultHour: 0.14 },
      { productId: 'queso', unitsPerAdultHour: 0.045 },
    ],
    description: 'Oveja merina de estirpe de la sierra gaditana que suministra lana esquilada y queso puro de oveja.',
  },
  {
    id: 'cabra',
    name: 'Cabra Payoya',
    pluralName: 'Cabras y Cabritos',
    offspringName: 'Cabrito',
    breedActionLabel: 'Montar',
    facilityId: 'ovino',
    adultPrice: 49000,
    youngPrice: 39800,
    breedAssistCostGzc: 5200,
    baseCap: 5,
    capPerTier: 4,
    feedKgPerAnimalHour: 0.4,
    growMinutes: 2880,
    breedMinutes: 10080,
    outputs: [
      { productId: 'leche', unitsPerAdultHour: 0.22 },
      { productId: 'queso', unitsPerAdultHour: 0.05 },
    ],
    description: 'Raza autóctona payoya de la Sierra de Cádiz, pilar de las mejores queserías de la comarca.',
  },
];

export const LIVESTOCK_SPECIES_BY_ID = new Map(LIVESTOCK_SPECIES.map((s) => [s.id, s]));

export interface LivestockProductDef {
  id: LivestockProductId;
  name: string;
  unitLabel: string;
  basePriceGzc: number;
  minMult: number;
  maxMult: number;
  cycleMinutes: number;
  phaseOffset: number;
  mercadonaDept: string;
}

export const LIVESTOCK_PRODUCTS: LivestockProductDef[] = [
  {
    id: 'leche',
    name: 'Leche fresca',
    unitLabel: 'L',
    basePriceGzc: 22,
    minMult: 0.85,
    maxMult: 1.35,
    cycleMinutes: 23,
    phaseOffset: 0.2,
    mercadonaDept: 'Lácteos Hacendado',
  },
  {
    id: 'huevos',
    name: 'Huevos camperos',
    unitLabel: 'doc.',
    basePriceGzc: 24,
    minMult: 0.85,
    maxMult: 1.35,
    cycleMinutes: 19,
    phaseOffset: 1.4,
    mercadonaDept: 'Huevos y Desayuno',
  },
  {
    id: 'carne',
    name: 'Carne ibérica',
    unitLabel: 'kg',
    basePriceGzc: 52,
    minMult: 0.82,
    maxMult: 1.38,
    cycleMinutes: 31,
    phaseOffset: 2.3,
    mercadonaDept: 'Carnicería y Charcutería',
  },
  {
    id: 'lana',
    name: 'Lana merina',
    unitLabel: 'kg',
    basePriceGzc: 36,
    minMult: 0.82,
    maxMult: 1.32,
    cycleMinutes: 29,
    phaseOffset: 3.6,
    mercadonaDept: 'Textil y Cooperativa',
  },
  {
    id: 'queso',
    name: 'Queso curado artesano',
    unitLabel: 'kg',
    basePriceGzc: 65,
    minMult: 0.85,
    maxMult: 1.4,
    cycleMinutes: 37,
    phaseOffset: 4.5,
    mercadonaDept: 'Quesería Especial',
  },
  {
    id: 'abono',
    name: 'Abono orgánico',
    unitLabel: 'sacos',
    basePriceGzc: 16,
    minMult: 0.86,
    maxMult: 1.25,
    cycleMinutes: 26,
    phaseOffset: 5.2,
    mercadonaDept: 'Jardín y Vivero Agro',
  },
];

export const LIVESTOCK_PRODUCTS_BY_ID = new Map(LIVESTOCK_PRODUCTS.map((p) => [p.id, p]));

export interface LivestockFacilityDef {
  id: LivestockFacilityId;
  name: string;
  shortName: string;
  maxLevel: number;
  buildCost: number;
  baseUpgradeCost: number;
  effectLabel: string;
}

export const LIVESTOCK_FACILITIES: LivestockFacilityDef[] = [
  {
    id: 'gallinero',
    name: 'Gallinero Campero',
    shortName: 'Gallinero',
    maxLevel: 5,
    buildCost: 35000,
    baseUpgradeCost: 50000,
    effectLabel: 'Permite gallinas/pollitos (8 plazas iniciales, +6 por nivel) y puesta optimizada',
  },
  {
    id: 'ovino',
    name: 'Aprisco Ovino y Caprino',
    shortName: 'Aprisco',
    maxLevel: 5,
    buildCost: 45000,
    baseUpgradeCost: 60000,
    effectLabel: 'Permite ovejas y cabras (5 plazas c/u iniciales, +4 por nivel)',
  },
  {
    id: 'porqueriza',
    name: 'Porqueriza Ibérica',
    shortName: 'Porqueriza',
    maxLevel: 5,
    buildCost: 55000,
    baseUpgradeCost: 70000,
    effectLabel: 'Permite cerdos/lechones (5 plazas iniciales, +4 por nivel) y cebo higiénico',
  },
  {
    id: 'establo',
    name: 'Establo y Corral Bovino',
    shortName: 'Establo',
    maxLevel: 5,
    buildCost: 75000,
    baseUpgradeCost: 95000,
    effectLabel: 'Permite vacas/terneros (4 plazas iniciales, +3 por nivel) y tanque de ordeño',
  },
  {
    id: 'almacen',
    name: 'Silo, Nave y Tractor',
    shortName: 'Silo y Tractor',
    maxLevel: 5,
    buildCost: 62500,
    baseUpgradeCost: 80000,
    effectLabel: '+220 kg pienso, +180 u. cámara fría, tractor agrícola y menor gasto de agua/limpieza',
  },
];

export const WATER_REFILL_COST_GZC = 200;

export const FEED_PURCHASE_PACKAGES = [
  { id: 'saco-50', label: '50 kg Pienso compuesto', feedKg: 50, costGzc: 320 },
  { id: 'palet-180', label: '180 kg Palet cereal', feedKg: 180, costGzc: 1020 },
  { id: 'cisterna-500', label: '500 kg Silo a granel', feedKg: 500, costGzc: 2550 },
] as const;

export const AVERAGE_FEED_COST_PER_KG = 5.7;
export const FORAGE_HARVEST_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const GESTATION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
export const LIVESTOCK_GROWTH_DAYS = 2;
export const LIVESTOCK_BIRTH_RECOVERY_DAYS = 2;
export const MOTHER_RECOVERY_DURATION_MS = LIVESTOCK_BIRTH_RECOVERY_DAYS * 24 * 60 * 60 * 1000;
export const MAX_OFFSPRING_PER_BIRTH = 1;
export const BREED_ASSIST_COOLDOWN_MS = GESTATION_DURATION_MS;

export function getFreeForageGainKg(facilities: Record<LivestockFacilityId, number>): number {
  return 8 + Math.max(0, facilities.almacen ?? 0) * 2;
}

export interface ActiveBreedingProcess {
  startedAt: string;
  dueAt: string;
  expectedOffspring: number;
  adultsReserved: number;
}

export interface LivestockBirthRecord {
  id: string;
  atIso: string;
  speciesId: LivestockSpeciesId;
  count: number;
}

export interface HerdGroupState {
  adults: number;
  young: number;
  growthProgress: number; // 0..100 towards next juvenile maturing
  breedProgress: number; // 0..100 towards active gestation birth
  breeding: ActiveBreedingProcess | null;
  recoveryUntil: string | null; // ISO timestamp until mother finishes 2-day postpartum recovery
}

export interface LivestockSaleRecord {
  id: string;
  atIso: string;
  productId: LivestockProductId;
  productName: string;
  units: number;
  unitPrice: number;
  totalGzc: number;
}

export type PendingFacilityInventory = Record<
  ProducingFacilityId,
  Partial<Record<LivestockProductId, number>>
>;

export interface LivestockFarmState {
  herds: Record<LivestockSpeciesId, HerdGroupState>;
  facilities: Record<LivestockFacilityId, number>;
  feedKg: number;
  feedSatietyPct: number;
  waterPct: number;
  cleanlinessPct: number;
  welfarePct: number;
  inventory: Record<LivestockProductId, number>;
  fractionalProd: Record<LivestockProductId, number>;
  pendingByFacility: PendingFacilityInventory;
  pendingFracByFacility: PendingFacilityInventory;
  lastForageAt: string | null;
  lastBreedAssistAt: string | null;
  recentBirths: LivestockBirthRecord[];
  totalRevenueGzc: number;
  totalExpensesGzc: number;
  animalExpensesGzc: number;
  feedExpensesGzc: number;
  maintenanceExpensesGzc: number;
  facilityExpensesGzc: number;
  salesCount: number;
  recentSales: LivestockSaleRecord[];
  lastTickAt: string;
}

export interface LivestockEconomicsSummary {
  totalInvestmentGzc: number;
  passiveIncomePerHour: number;
  facilityExpensesGzc: number;
  animalExpensesGzc: number;
  feedExpensesGzc: number;
  maintenanceExpensesGzc: number;
  totalExpensesGzc: number;
  totalRevenueGzc: number;
  netCashflowGzc: number;
  dailyExpensesGzc: number;
  dailyRevenueGzc: number;
  dailyNetProfitGzc: number;
  hourlyFeedKg: number;
  storedValueGzc: number;
  pendingValueGzc: number;
  pendingTotalUnits: number;
}

export interface MercadonaProductQuote {
  productId: LivestockProductId;
  name: string;
  unitLabel: string;
  mercadonaDept: string;
  unitPrice: number;
  basePrice: number;
  deltaPct: number;
  trend: 'subiendo' | 'estable' | 'bajando';
  isHighDemand: boolean;
}

export interface LivestockParcelSummary {
  propertyId: number;
  slug: string;
  name: string;
  ownerUserId: number | null;
  ownerName: string | null;
  ownerClanColor: string | null;
  level: number;
  totalAnimals: number;
  welfarePct: number;
  waterPct: number;
  cleanlinessPct: number;
  feedPct: number;
  counts: Record<LivestockSpeciesId, { adults: number; young: number }>;
  facilities: Record<LivestockFacilityId, number>;
  storedUnits: number;
  pendingUnitsByFacility: Record<ProducingFacilityId, number>;
  pendingTotalUnits: number;
}

export interface LivestockParcelDetailResponse {
  propertyId: number;
  slug: string;
  name: string;
  ownerUserId: number | null;
  ownerName: string | null;
  level: number;
  effectivePrice: number;
  upgradeCost: number | null;
  farm: LivestockFarmState;
  economics: LivestockEconomicsSummary;
  capacities: Record<LivestockSpeciesId, number>;
  feedMaxKg: number;
  storageMaxUnits: number;
  storageUsedUnits: number;
  pendingTotalUnits: number;
  pendingUnitsByFacility: Record<ProducingFacilityId, number>;
  freeForageGainKg: number;
  waterRefillCostGzc: number;
  cleanCostGzc: number;
  quotes: MercadonaProductQuote[];
  forageReadyInSec: number;
  breedAssistReadyInSec: number;
}

function createEmptyPendingByFacility(): PendingFacilityInventory {
  return {
    establo: {},
    gallinero: {},
    porqueriza: {},
    ovino: {},
  };
}

export function createInitialLivestockFarmState(nowMs = Date.now()): LivestockFarmState {
  const iso = new Date(nowMs).toISOString();
  return {
    herds: {
      vaca: { adults: 0, young: 0, growthProgress: 0, breedProgress: 0, breeding: null, recoveryUntil: null },
      gallina: { adults: 0, young: 0, growthProgress: 0, breedProgress: 0, breeding: null, recoveryUntil: null },
      cerdo: { adults: 0, young: 0, growthProgress: 0, breedProgress: 0, breeding: null, recoveryUntil: null },
      oveja: { adults: 0, young: 0, growthProgress: 0, breedProgress: 0, breeding: null, recoveryUntil: null },
      cabra: { adults: 0, young: 0, growthProgress: 0, breedProgress: 0, breeding: null, recoveryUntil: null },
    },
    facilities: {
      establo: 0,
      gallinero: 0,
      porqueriza: 0,
      ovino: 0,
      almacen: 0,
    },
    feedKg: 0,
    feedSatietyPct: 75,
    waterPct: 60,
    cleanlinessPct: 100,
    welfarePct: 79,
    inventory: {
      leche: 0,
      huevos: 0,
      carne: 0,
      lana: 0,
      queso: 0,
      abono: 0,
    },
    fractionalProd: {
      leche: 0,
      huevos: 0,
      carne: 0,
      lana: 0,
      queso: 0,
      abono: 0,
    },
    pendingByFacility: createEmptyPendingByFacility(),
    pendingFracByFacility: createEmptyPendingByFacility(),
    lastForageAt: null,
    lastBreedAssistAt: null,
    recentBirths: [],
    totalRevenueGzc: 0,
    totalExpensesGzc: 0,
    animalExpensesGzc: 0,
    feedExpensesGzc: 0,
    maintenanceExpensesGzc: 0,
    facilityExpensesGzc: 0,
    salesCount: 0,
    recentSales: [],
    lastTickAt: iso,
  };
}

export function normalizeLivestockFarmState(raw: unknown, nowMs = Date.now()): LivestockFarmState {
  const fallback = createInitialLivestockFarmState(nowMs);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<LivestockFarmState>;
  const herds = { ...fallback.herds };
  for (const sp of LIVESTOCK_SPECIES) {
    const h = obj.herds?.[sp.id];
    if (h) {
      let breeding: ActiveBreedingProcess | null = null;
      if (h.breeding && typeof h.breeding === 'object') {
        const startMs = Date.parse(String(h.breeding.startedAt ?? ''));
        const dueMs = Date.parse(String(h.breeding.dueAt ?? ''));
        if (Number.isFinite(startMs) && Number.isFinite(dueMs) && dueMs > startMs) {
          breeding = {
            startedAt: new Date(startMs).toISOString(),
            dueAt: new Date(dueMs).toISOString(),
            expectedOffspring: MAX_OFFSPRING_PER_BIRTH,
            adultsReserved: Math.max(2, Math.floor(Number(h.breeding.adultsReserved ?? 2))),
          };
        }
      }
      let recoveryUntil: string | null = null;
      if (typeof h.recoveryUntil === 'string' && h.recoveryUntil.trim()) {
        const recMs = Date.parse(h.recoveryUntil);
        if (Number.isFinite(recMs)) {
          recoveryUntil = new Date(recMs).toISOString();
        }
      }
      herds[sp.id] = {
        adults: Math.max(0, Math.floor(Number(h.adults ?? 0))),
        young: Math.max(0, Math.floor(Number(h.young ?? 0))),
        growthProgress: Math.max(0, Math.min(99.9, Number(h.growthProgress ?? 0))),
        breedProgress: breeding
          ? Math.max(
              0,
              Math.min(
                100,
                ((nowMs - Date.parse(breeding.startedAt)) /
                  Math.max(1, Date.parse(breeding.dueAt) - Date.parse(breeding.startedAt))) *
                  100,
              ),
            )
          : 0,
        breeding,
        recoveryUntil,
      };
    }
  }
  const facilities = { ...fallback.facilities };
  for (const f of LIVESTOCK_FACILITIES) {
    const rawLvl = obj.facilities?.[f.id];
    const lvl = rawLvl === undefined || rawLvl === null ? 0 : Number(rawLvl);
    facilities[f.id] = Math.max(0, Math.min(f.maxLevel, Math.floor(lvl)));
  }
  const inventory = { ...fallback.inventory };
  const fractionalProd = { ...fallback.fractionalProd };
  for (const p of LIVESTOCK_PRODUCTS) {
    inventory[p.id] = Math.max(0, Math.floor(Number(obj.inventory?.[p.id] ?? 0)));
    fractionalProd[p.id] = Math.max(0, Math.min(0.999, Number(obj.fractionalProd?.[p.id] ?? 0)));
  }
  const pendingByFacility = createEmptyPendingByFacility();
  const pendingFracByFacility = createEmptyPendingByFacility();
  for (const facId of PRODUCING_FACILITY_IDS) {
    const rawPend = obj.pendingByFacility?.[facId];
    const rawFrac = obj.pendingFracByFacility?.[facId];
    for (const p of LIVESTOCK_PRODUCTS) {
      const wholeVal = Math.max(0, Math.floor(Number(rawPend?.[p.id] ?? 0)));
      if (wholeVal > 0) pendingByFacility[facId][p.id] = wholeVal;
      const fracVal = Math.max(0, Math.min(0.999, Number(rawFrac?.[p.id] ?? 0)));
      if (fracVal > 0) pendingFracByFacility[facId][p.id] = fracVal;
    }
  }
  const rawSatiety = obj.feedSatietyPct;
  const hasSatiety =
    rawSatiety !== undefined && rawSatiety !== null && Number.isFinite(Number(rawSatiety));
  const resolvedFeedKg = Math.max(0, Number(obj.feedKg ?? fallback.feedKg));
  const resolvedSatiety = hasSatiety
    ? Math.max(0, Math.min(100, Number(rawSatiety)))
    : resolvedFeedKg > 2
      ? 80
      : 55;
  return {
    herds,
    facilities,
    feedKg: resolvedFeedKg,
    feedSatietyPct: resolvedSatiety,
    waterPct: Math.max(0, Math.min(100, Number(obj.waterPct ?? fallback.waterPct))),
    cleanlinessPct: Math.max(0, Math.min(100, Number(obj.cleanlinessPct ?? fallback.cleanlinessPct))),
    welfarePct: Math.max(0, Math.min(100, Number(obj.welfarePct ?? fallback.welfarePct))),
    inventory,
    fractionalProd,
    pendingByFacility,
    pendingFracByFacility,
    lastForageAt: typeof obj.lastForageAt === 'string' ? obj.lastForageAt : null,
    lastBreedAssistAt: typeof obj.lastBreedAssistAt === 'string' ? obj.lastBreedAssistAt : null,
    recentBirths: Array.isArray(obj.recentBirths) ? obj.recentBirths.slice(0, 6) : [],
    totalRevenueGzc: Math.max(0, Math.round(Number(obj.totalRevenueGzc ?? 0))),
    totalExpensesGzc: Math.max(0, Math.round(Number(obj.totalExpensesGzc ?? 0))),
    animalExpensesGzc: Math.max(0, Math.round(Number(obj.animalExpensesGzc ?? 0))),
    feedExpensesGzc: Math.max(0, Math.round(Number(obj.feedExpensesGzc ?? 0))),
    maintenanceExpensesGzc: Math.max(0, Math.round(Number(obj.maintenanceExpensesGzc ?? 0))),
    facilityExpensesGzc: Math.max(0, Math.round(Number(obj.facilityExpensesGzc ?? 0))),
    salesCount: Math.max(0, Math.floor(Number(obj.salesCount ?? 0))),
    recentSales: Array.isArray(obj.recentSales) ? obj.recentSales.slice(0, 12) : [],
    lastTickAt: typeof obj.lastTickAt === 'string' ? obj.lastTickAt : fallback.lastTickAt,
  };
}

export function getFacilityUpgradeCost(facilityId: LivestockFacilityId, currentLevel: number): number | null {
  const def = LIVESTOCK_FACILITIES.find((f) => f.id === facilityId);
  if (!def || currentLevel >= def.maxLevel) return null;
  if (currentLevel <= 0) return def.buildCost;
  const mult = [1.0, 2.1, 3.6, 5.6][currentLevel - 1] ?? 8.0;
  return Math.round(def.baseUpgradeCost * mult);
}

export function getSpeciesCapacity(
  speciesId: LivestockSpeciesId,
  facilities: Record<LivestockFacilityId, number>,
  propertyLevel: number,
): number {
  const def = LIVESTOCK_SPECIES_BY_ID.get(speciesId)!;
  const facLvl = Math.max(0, facilities[def.facilityId] ?? 0);
  if (facLvl <= 0) return 0;
  const propBonus = Math.max(0, propertyLevel - 1);
  return def.baseCap + (facLvl - 1) * def.capPerTier + propBonus;
}

export function getAllSpeciesCapacities(
  facilities: Record<LivestockFacilityId, number>,
  propertyLevel: number,
): Record<LivestockSpeciesId, number> {
  return {
    vaca: getSpeciesCapacity('vaca', facilities, propertyLevel),
    gallina: getSpeciesCapacity('gallina', facilities, propertyLevel),
    cerdo: getSpeciesCapacity('cerdo', facilities, propertyLevel),
    oveja: getSpeciesCapacity('oveja', facilities, propertyLevel),
    cabra: getSpeciesCapacity('cabra', facilities, propertyLevel),
  };
}

export function getFeedMaxKg(facilities: Record<LivestockFacilityId, number>, propertyLevel: number): number {
  const siloLvl = Math.max(0, facilities.almacen ?? 0);
  const propBonus = Math.max(0, propertyLevel - 1) * 55;
  if (siloLvl <= 0) return 80 + propBonus;
  return 240 + (siloLvl - 1) * 220 + propBonus;
}

export function getStorageMaxUnits(facilities: Record<LivestockFacilityId, number>, propertyLevel: number): number {
  const siloLvl = Math.max(0, facilities.almacen ?? 0);
  const propBonus = Math.max(0, propertyLevel - 1) * 40;
  if (siloLvl <= 0) return 60 + propBonus;
  return 200 + (siloLvl - 1) * 180 + propBonus;
}

export function getStorageUsedUnits(inventory: Record<LivestockProductId, number>): number {
  return LIVESTOCK_PRODUCTS.reduce((sum, p) => sum + Math.max(0, inventory[p.id] ?? 0), 0);
}

export function getFacilityPendingUnits(
  pendingByFacility: PendingFacilityInventory | undefined,
  facilityId: ProducingFacilityId,
): number {
  const bucket = pendingByFacility?.[facilityId];
  if (!bucket) return 0;
  return LIVESTOCK_PRODUCTS.reduce((sum, p) => sum + Math.max(0, Math.floor(bucket[p.id] ?? 0)), 0);
}

export function getPendingUnitsByFacility(
  pendingByFacility: PendingFacilityInventory | undefined,
): Record<ProducingFacilityId, number> {
  return {
    establo: getFacilityPendingUnits(pendingByFacility, 'establo'),
    gallinero: getFacilityPendingUnits(pendingByFacility, 'gallinero'),
    porqueriza: getFacilityPendingUnits(pendingByFacility, 'porqueriza'),
    ovino: getFacilityPendingUnits(pendingByFacility, 'ovino'),
  };
}

export function getTotalPendingUnits(pendingByFacility: PendingFacilityInventory | undefined): number {
  return PRODUCING_FACILITY_IDS.reduce(
    (sum, facId) => sum + getFacilityPendingUnits(pendingByFacility, facId),
    0,
  );
}

export function getPendingValueGzc(
  pendingByFacility: PendingFacilityInventory | undefined,
  quotes: MercadonaProductQuote[],
): number {
  const quoteById = new Map(quotes.map((q) => [q.productId, q]));
  let total = 0;
  for (const facId of PRODUCING_FACILITY_IDS) {
    const bucket = pendingByFacility?.[facId];
    if (!bucket) continue;
    for (const p of LIVESTOCK_PRODUCTS) {
      const qty = Math.max(0, Math.floor(bucket[p.id] ?? 0));
      if (qty > 0) {
        const price = quoteById.get(p.id)?.unitPrice ?? p.basePriceGzc;
        total += qty * price;
      }
    }
  }
  return Math.round(total);
}

export function getMotherRecoveryRemainingSec(herd: HerdGroupState, nowMs = Date.now()): number {
  if (!herd.recoveryUntil) return 0;
  const recMs = Date.parse(herd.recoveryUntil);
  if (!Number.isFinite(recMs)) return 0;
  return Math.max(0, Math.ceil((recMs - nowMs) / 1000));
}

export function getActiveBreedMinRemainingSec(farm: LivestockFarmState, nowMs = Date.now()): number {
  let minSec: number | null = null;
  for (const sp of LIVESTOCK_SPECIES) {
    const b = farm.herds[sp.id]?.breeding;
    if (!b) continue;
    const dueMs = Date.parse(b.dueAt);
    if (!Number.isFinite(dueMs)) continue;
    const left = Math.max(0, Math.ceil((dueMs - nowMs) / 1000));
    if (minSec === null || left < minSec) minSec = left;
  }
  return minSec ?? 0;
}

export function getWaterRefillCostGzc(waterPct: number, _totalAnimals: number): number {
  const missing = Math.max(0, 100 - waterPct);
  if (missing < 1) return 0;
  return WATER_REFILL_COST_GZC;
}

export function getCleanMaintenanceCostGzc(cleanlinessPct: number, totalAnimals: number): number {
  const missing = Math.max(0, 100 - cleanlinessPct);
  if (missing < 1) return 0;
  return Math.min(320, Math.max(20, Math.round(missing * (1.2 + totalAnimals * 0.16))));
}

export function getDirtyPileCount(cleanlinessPct: number, hasAnimals = true): number {
  if (!hasAnimals && cleanlinessPct >= 92) return 0;
  if (cleanlinessPct >= 92) return 0;
  const dirtRatio = Math.max(0, Math.min(1, (92 - cleanlinessPct) / 82));
  return Math.max(1, Math.min(12, Math.round(1 + dirtRatio * 11)));
}

export function computeWelfarePct(
  _feedKg: number,
  totalAnimals: number,
  waterPct: number,
  cleanlinessPct: number,
  feedSatietyPct = 100,
): number {
  const feedScore =
    totalAnimals <= 0 ? 100 : Math.max(0, Math.min(100, Math.round(feedSatietyPct)));
  return Math.max(
    10,
    Math.min(100, Math.round(feedScore * 0.36 + waterPct * 0.34 + cleanlinessPct * 0.3)),
  );
}

export function applyLivestockFeedRation(
  farm: LivestockFarmState,
): { ok: true; usedKg: number; satietyGain: number } | { ok: false; error: string } {
  const totalAnimals = LIVESTOCK_SPECIES.reduce(
    (sum, sp) => sum + farm.herds[sp.id].adults + farm.herds[sp.id].young,
    0,
  );
  if (totalAnimals <= 0) {
    return { ok: false, error: 'Compra animales primero antes de repartir ración.' };
  }
  if (farm.feedSatietyPct >= 99) {
    return { ok: false, error: 'Los comederos ya están llenos al 100%.' };
  }
  if (farm.feedKg < 1) {
    return {
      ok: false,
      error: 'No queda pienso suficiente en el silo. Compra pienso o cosecha forraje.',
    };
  }
  const usedKg = farm.feedKg >= 4 ? 4 : Math.round(farm.feedKg * 10) / 10;
  const prevSatiety = Math.max(0, Math.min(100, farm.feedSatietyPct));
  const targetGain = Math.max(10, Math.round(42 * (usedKg / 4)));
  farm.feedKg = Math.max(0, Math.round((farm.feedKg - usedKg) * 10) / 10);
  farm.feedSatietyPct = Math.min(100, Math.round(prevSatiety + targetGain));
  const satietyGain = Math.max(0, farm.feedSatietyPct - Math.round(prevSatiety));

  for (const sp of LIVESTOCK_SPECIES) {
    if (farm.herds[sp.id].young > 0) {
      farm.herds[sp.id].growthProgress = Math.min(99, farm.herds[sp.id].growthProgress + 2.5);
    }
  }
  farm.welfarePct = computeWelfarePct(
    farm.feedKg,
    totalAnimals,
    farm.waterPct,
    farm.cleanlinessPct,
    farm.feedSatietyPct,
  );
  return { ok: true, usedKg, satietyGain };
}

export function computeLivestockEconomics(
  farm: LivestockFarmState,
  propertyInvestedOrPrice: number,
  propertyLevel: number,
  quotes: MercadonaProductQuote[],
  passiveIncomePerHour = 0,
): LivestockEconomicsSummary {
  const quoteById = new Map(quotes.map((q) => [q.productId, q]));
  const siloLvl = Math.max(0, farm.facilities.almacen ?? 0);
  const automationMitigation = Math.max(0.45, 1 - siloLvl * 0.1);
  const propYieldMult = 1 + Math.max(0, propertyLevel - 1) * 0.12;
  const healthFactor = farm.welfarePct >= 75 ? 1.0 : farm.welfarePct >= 50 ? 0.68 : 0.28;

  let totalAnimals = 0;
  let hourlyFeedKg = 0;
  let hourlyRevenueEstimateGzc = 0;

  for (const sp of LIVESTOCK_SPECIES) {
    const h = farm.herds[sp.id];
    const count = h.adults + h.young;
    totalAnimals += count;
    hourlyFeedKg += (h.adults + h.young * 0.55) * sp.feedKgPerAnimalHour;
    if (h.adults > 0) {
      const facLvl = Math.max(1, farm.facilities[sp.facilityId] ?? 1);
      const facProdMult = 1 + (facLvl - 1) * 0.15;
      for (const out of sp.outputs) {
        const unitPrice = quoteById.get(out.productId)?.unitPrice ?? LIVESTOCK_PRODUCTS_BY_ID.get(out.productId)?.basePriceGzc ?? 20;
        hourlyRevenueEstimateGzc += h.adults * out.unitsPerAdultHour * healthFactor * facProdMult * propYieldMult * unitPrice;
      }
    }
  }

  // Average paid feed cost ~5.7 GZC/kg; hourly water (200 GZC refill) & cleaning maintenance share
  const hourlyFeedCostGzc = hourlyFeedKg * AVERAGE_FEED_COST_PER_KG;
  const waterDrainPerHr = (6.5 + totalAnimals * 0.42) * automationMitigation;
  const cleanDrainPerHr = (4.8 + totalAnimals * 0.32) * automationMitigation;
  const hourlyMaintCostGzc =
    totalAnimals > 0
      ? (waterDrainPerHr / 100) * WATER_REFILL_COST_GZC + cleanDrainPerHr * 1.4
      : 0;

  const dailyExpensesGzc = Math.round((hourlyFeedCostGzc + hourlyMaintCostGzc) * 24);
  const dailyRevenueGzc = Math.round(hourlyRevenueEstimateGzc * 24);
  const dailyNetProfitGzc = dailyRevenueGzc - dailyExpensesGzc;

  const storedValueGzc = LIVESTOCK_PRODUCTS.reduce((sum, p) => {
    const qty = Math.max(0, farm.inventory[p.id] ?? 0);
    const price = quoteById.get(p.id)?.unitPrice ?? p.basePriceGzc;
    return sum + qty * price;
  }, 0);
  const pendingValueGzc = getPendingValueGzc(farm.pendingByFacility, quotes);
  const pendingTotalUnits = getTotalPendingUnits(farm.pendingByFacility);

  // Total capital committed to this parcel (land/level + facilities + animals + feed + maintenance)
  // properties.totalInvested already tracks parcel + all livestock spending, so use Math.max to avoid double-counting.
  const totalInvestmentGzc = Math.max(
    0,
    Math.round(Math.max(propertyInvestedOrPrice, LIVESTOCK_PARCEL_PRICE + farm.totalExpensesGzc)),
  );

  return {
    totalInvestmentGzc,
    passiveIncomePerHour: Math.max(0, Math.round(passiveIncomePerHour)),
    facilityExpensesGzc: farm.facilityExpensesGzc,
    animalExpensesGzc: farm.animalExpensesGzc,
    feedExpensesGzc: farm.feedExpensesGzc,
    maintenanceExpensesGzc: farm.maintenanceExpensesGzc,
    totalExpensesGzc: farm.totalExpensesGzc,
    totalRevenueGzc: farm.totalRevenueGzc,
    netCashflowGzc: farm.totalRevenueGzc - farm.totalExpensesGzc,
    dailyExpensesGzc,
    dailyRevenueGzc,
    dailyNetProfitGzc,
    hourlyFeedKg: Math.round(hourlyFeedKg * 10) / 10,
    storedValueGzc: Math.round(storedValueGzc),
    pendingValueGzc,
    pendingTotalUnits,
  };
}

function resolveDueGestations(s: LivestockFarmState, propertyLevel: number, nowMs: number) {
  for (const sp of LIVESTOCK_SPECIES) {
    const h = s.herds[sp.id];
    const b = h.breeding;
    if (!b) {
      h.breedProgress = 0;
    } else {
      const startMs = Date.parse(b.startedAt);
      const dueMs = Date.parse(b.dueAt);
      if (!Number.isFinite(startMs) || !Number.isFinite(dueMs) || dueMs <= startMs) {
        h.breeding = null;
        h.breedProgress = 0;
      } else if (nowMs >= dueMs) {
        // Gestation finished: atomically resolve birth ONCE (strictly max 1 offspring) and start 2-day mother recovery
        const cap = getSpeciesCapacity(sp.id, s.facilities, propertyLevel);
        const freeSlots = Math.max(0, cap - (h.adults + h.young));
        const births = Math.min(MAX_OFFSPRING_PER_BIRTH, b.expectedOffspring, freeSlots);
        if (births > 0) {
          h.young += births;
          s.recentBirths.unshift({
            id: `${dueMs}-${sp.id}`,
            atIso: new Date(dueMs).toISOString(),
            speciesId: sp.id,
            count: births,
          });
          s.recentBirths = s.recentBirths.slice(0, 6);
          h.recoveryUntil = new Date(dueMs + MOTHER_RECOVERY_DURATION_MS).toISOString();
        }
        h.breeding = null;
        h.breedProgress = 0;
      } else {
        h.breedProgress = Math.max(
          0,
          Math.min(99.9, ((nowMs - startMs) / Math.max(1, dueMs - startMs)) * 100),
        );
      }
    }

    if (h.recoveryUntil) {
      const recMs = Date.parse(h.recoveryUntil);
      if (!Number.isFinite(recMs) || nowMs >= recMs) {
        h.recoveryUntil = null;
      }
    }
  }
}

export function advanceLivestockParcelState(
  rawState: LivestockFarmState,
  propertyLevel: number,
  nowMs = Date.now(),
): LivestockFarmState {
  const s = normalizeLivestockFarmState(rawState, nowMs);

  const lastMs = Date.parse(s.lastTickAt);
  const elapsedMs = Number.isFinite(lastMs) ? Math.max(0, Math.min(7 * 24 * 3600 * 1000, nowMs - lastMs)) : 0;
  if (elapsedMs < 15000) {
    resolveDueGestations(s, propertyLevel, nowMs);
    const totalAnimals = LIVESTOCK_SPECIES.reduce(
      (sum, sp) => sum + s.herds[sp.id].adults + s.herds[sp.id].young,
      0,
    );
    s.welfarePct = computeWelfarePct(
      s.feedKg,
      totalAnimals,
      s.waterPct,
      s.cleanlinessPct,
      s.feedSatietyPct,
    );
    return s;
  }

  const siloLvl = Math.max(0, s.facilities.almacen ?? 0);
  const automationMitigation = Math.max(0.45, 1 - siloLvl * 0.1);
  const storageMax = getStorageMaxUnits(s.facilities, propertyLevel);
  const propYieldMult = 1 + Math.max(0, propertyLevel - 1) * 0.12;

  const stepMs = elapsedMs > 24 * 3600 * 1000 ? 30 * 60 * 1000 : 5 * 60 * 1000;
  let remainingMs = elapsedMs;

  while (remainingMs > 0) {
    const dtMs = Math.min(stepMs, remainingMs);
    const dtHours = dtMs / 3600000;
    const dtMinutes = dtMs / 60000;
    remainingMs -= dtMs;

    let totalAnimals = 0;
    let feedDemandHr = 0;
    for (const sp of LIVESTOCK_SPECIES) {
      const h = s.herds[sp.id];
      const count = h.adults + h.young;
      totalAnimals += count;
      feedDemandHr += (h.adults + h.young * 0.55) * sp.feedKgPerAnimalHour;
    }

    if (totalAnimals > 0) {
      const neededFeed = feedDemandHr * dtHours;
      const feedRatio = neededFeed <= 0 ? 1 : Math.min(1, s.feedKg / neededFeed);
      s.feedKg = Math.max(0, Math.round((s.feedKg - neededFeed) * 100) / 100);

      // Faster water & cleanliness decay, plus feed satiety drain (accelerated if silo is dry)
      const satietyDecay =
        feedRatio >= 0.85
          ? (3.2 + totalAnimals * 0.18) * dtHours
          : (10.5 + totalAnimals * 0.52) * (1 - feedRatio * 0.45) * dtHours;
      s.feedSatietyPct = Math.max(8, Math.round((s.feedSatietyPct - satietyDecay) * 10) / 10);

      const waterDecay = (6.5 + totalAnimals * 0.42) * automationMitigation * dtHours;
      const cleanDecay = (4.8 + totalAnimals * 0.32) * automationMitigation * dtHours;
      s.waterPct = Math.max(5, Math.round((s.waterPct - waterDecay) * 10) / 10);
      s.cleanlinessPct = Math.max(8, Math.round((s.cleanlinessPct - cleanDecay) * 10) / 10);

      s.welfarePct = computeWelfarePct(
        s.feedKg,
        totalAnimals,
        s.waterPct,
        s.cleanlinessPct,
        s.feedSatietyPct,
      );

      const healthFactor = s.welfarePct >= 75 ? 1.0 : s.welfarePct >= 50 ? 0.68 : 0.28;
      let totalUsedPlusPending =
        getStorageUsedUnits(s.inventory) + getTotalPendingUnits(s.pendingByFacility);

      for (const sp of LIVESTOCK_SPECIES) {
        const h = s.herds[sp.id];
        const facLvl = Math.max(1, s.facilities[sp.facilityId] ?? 1);
        const facProdMult = 1 + (facLvl - 1) * 0.15;

        // Grow young -> adult (2 real days = 2880 min baseline)
        if (h.young > 0) {
          h.growthProgress += (dtMinutes / sp.growMinutes) * 100 * (0.85 + healthFactor * 0.27);
          while (h.growthProgress >= 100 && h.young > 0) {
            h.growthProgress -= 100;
            h.young -= 1;
            h.adults += 1;
          }
          if (h.young === 0) h.growthProgress = 0;
        }

        // Accumulate agro products into per-facility pending queue (MANUAL collection required!)
        if (h.adults > 0 && totalUsedPlusPending < storageMax) {
          const pendBucket = s.pendingByFacility[sp.facilityId];
          const fracBucket = s.pendingFracByFacility[sp.facilityId];
          for (const out of sp.outputs) {
            if (totalUsedPlusPending >= storageMax) break;
            const produced =
              h.adults * out.unitsPerAdultHour * dtHours * healthFactor * facProdMult * propYieldMult;
            const totalFrac = (fracBucket[out.productId] ?? 0) + produced;
            const whole = Math.min(Math.max(0, storageMax - totalUsedPlusPending), Math.floor(totalFrac));
            if (whole > 0) {
              pendBucket[out.productId] = (pendBucket[out.productId] ?? 0) + whole;
              totalUsedPlusPending += whole;
            }
            fracBucket[out.productId] = totalFrac - Math.floor(totalFrac);
          }
        }
      }
    } else {
      s.welfarePct = computeWelfarePct(
        s.feedKg,
        0,
        s.waterPct,
        s.cleanlinessPct,
        s.feedSatietyPct,
      );
    }
  }

  // Resolve real-time 7-day gestations AFTER advancing prior elapsed time so newborns do not retroactively age
  resolveDueGestations(s, propertyLevel, nowMs);
  const finalTotalAnimals = LIVESTOCK_SPECIES.reduce(
    (sum, sp) => sum + s.herds[sp.id].adults + s.herds[sp.id].young,
    0,
  );
  s.welfarePct = computeWelfarePct(
    s.feedKg,
    finalTotalAnimals,
    s.waterPct,
    s.cleanlinessPct,
    s.feedSatietyPct,
  );

  s.lastTickAt = new Date(nowMs).toISOString();
  return s;
}

export function computeMercadonaMarketQuotes(
  nowMs = Date.now(),
  recentSoldUnitsByProduct: Partial<Record<LivestockProductId, number>> = {},
): MercadonaProductQuote[] {
  const minutes = nowMs / 60000;
  const slotIndex = Math.floor(minutes / 20) % LIVESTOCK_PRODUCTS.length;

  return LIVESTOCK_PRODUCTS.map((p, idx) => {
    const waveA = Math.sin((minutes / p.cycleMinutes) * Math.PI * 2 + p.phaseOffset);
    const waveB = Math.cos((minutes / (p.cycleMinutes * 0.57)) * Math.PI * 2 + p.phaseOffset * 1.3);
    const norm = (waveA * 0.68 + waveB * 0.32 + 1) * 0.5;
    let mult = p.minMult + (p.maxMult - p.minMult) * norm;

    const isHighDemand = idx === slotIndex;
    if (isHighDemand) mult += 0.14;

    const recentSold = Math.max(0, Number(recentSoldUnitsByProduct[p.id] ?? 0));
    const supplyDamping = Math.min(0.18, recentSold * 0.0018);
    mult = Math.max(p.minMult * 0.92, mult - supplyDamping);

    const unitPrice = Math.max(8, Math.round(p.basePriceGzc * mult));
    const deltaPct = Math.round(((unitPrice - p.basePriceGzc) / p.basePriceGzc) * 100);

    const nextWaveA = Math.sin(((minutes + 2) / p.cycleMinutes) * Math.PI * 2 + p.phaseOffset);
    const nextWaveB = Math.cos(((minutes + 2) / (p.cycleMinutes * 0.57)) * Math.PI * 2 + p.phaseOffset * 1.3);
    const nextNorm = (nextWaveA * 0.68 + nextWaveB * 0.32 + 1) * 0.5;
    const diff = nextNorm - norm;
    const trend: MercadonaProductQuote['trend'] =
      diff > 0.018 ? 'subiendo' : diff < -0.018 ? 'bajando' : 'estable';

    return {
      productId: p.id,
      name: p.name,
      unitLabel: p.unitLabel,
      mercadonaDept: p.mercadonaDept,
      unitPrice,
      basePrice: p.basePriceGzc,
      deltaPct,
      trend,
      isHighDemand,
    };
  });
}

export function buildLivestockParcelSummary(
  propertyId: number,
  slug: string,
  name: string,
  ownerUserId: number | null,
  ownerName: string | null,
  ownerClanColor: string | null,
  propertyLevel: number,
  farm: LivestockFarmState,
): LivestockParcelSummary {
  const counts: Record<LivestockSpeciesId, { adults: number; young: number }> = {
    vaca: { adults: farm.herds.vaca.adults, young: farm.herds.vaca.young },
    gallina: { adults: farm.herds.gallina.adults, young: farm.herds.gallina.young },
    cerdo: { adults: farm.herds.cerdo.adults, young: farm.herds.cerdo.young },
    oveja: { adults: farm.herds.oveja.adults, young: farm.herds.oveja.young },
    cabra: { adults: farm.herds.cabra.adults, young: farm.herds.cabra.young },
  };
  const totalAnimals = LIVESTOCK_SPECIES.reduce(
    (sum, sp) => sum + counts[sp.id].adults + counts[sp.id].young,
    0,
  );
  const feedMax = getFeedMaxKg(farm.facilities, propertyLevel);
  const pendingUnitsByFacility = getPendingUnitsByFacility(farm.pendingByFacility);
  const pendingTotalUnits = getTotalPendingUnits(farm.pendingByFacility);
  return {
    propertyId,
    slug,
    name: formatLivestockParcelName(slug, name, ownerName),
    ownerUserId,
    ownerName,
    ownerClanColor,
    level: propertyLevel,
    totalAnimals,
    welfarePct: Math.round(farm.welfarePct),
    waterPct: Math.round(farm.waterPct),
    cleanlinessPct: Math.round(farm.cleanlinessPct),
    feedPct: Math.max(0, Math.min(100, Math.round((farm.feedKg / Math.max(1, feedMax)) * 100))),
    counts,
    facilities: { ...farm.facilities },
    storedUnits: getStorageUsedUnits(farm.inventory),
    pendingUnitsByFacility,
    pendingTotalUnits,
  };
}
