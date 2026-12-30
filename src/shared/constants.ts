import type {
  CarModelDef,
  CarWheelStyle,
  EffectiveFishingDifficulty,
  FishingHookDef,
  FishingRodDef,
  FishRarity,
  FishSpeciesDef,
  GrowPotInfo,
  GrowPotStage,
  PlayerCarInfo,
  PlayerFishingGearState,
  SeaVesselDef,
} from './types.ts';
import { LIVESTOCK_PARCELS, MERCADONA_AGRO_DOCK } from './livestock.ts';

export type ZoneId =
  | 'plaza-alta'
  | 'alameda'
  | 'casco-historico'
  | 'zona-comercial'
  | 'zona-natural'
  | 'afueras'
  | 'los-larios'
  | 'blancaazul'
  | 'el-prado'
  | 'feria'
  | 'ganaderia';

export interface ZoneDefinition {
  id: ZoneId;
  name: string;
  shortName: string;
  description: string;
  unlockLevel: number;
  centerX: number;
  centerY: number;
  color: string;
}

export const WORLD_WIDTH = 2050;
export const WORLD_HEIGHT = 1460;
export const WORLD_MIN_X = -3950;
export const WORLD_MAX_X = 3850;
export const WORLD_MIN_Y = -2260;
export const WORLD_MAX_Y = 3840;

/**
 * Generous safety margin beyond active biome bounds for multiplayer WebSocket
 * position syncing so server relays never create invisible walls as new biomes expand.
 */
export const WORLD_SYNC_PADDING = 4000;

export function getWorldBounds(extraPadding = 0) {
  return {
    minX: WORLD_MIN_X - extraPadding,
    maxX: WORLD_MAX_X + extraPadding,
    minY: WORLD_MIN_Y - extraPadding,
    maxY: WORLD_MAX_Y + extraPadding,
  };
}

export function clampWorldBroadcastPosition(x: number, y: number): { x: number; y: number } {
  const bounds = getWorldBounds(WORLD_SYNC_PADDING);
  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, Math.round(x * 10) / 10)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, Math.round(y * 10) / 10)),
  };
}

export const INITIAL_ADMIN_EMAIL = 'AURI.EL.XULO.2015@gmail.com'.toLowerCase();

export function isAuriAdminEmail(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase() === INITIAL_ADMIN_EMAIL;
}

export const PRESTIGE_TITLES: { minPrestige: number; title: string }[] = [
  { minPrestige: 0, title: 'Forastero' },
  { minPrestige: 100, title: 'Vecino' },
  { minPrestige: 350, title: 'Conocido' },
  { minPrestige: 900, title: 'Empresario' },
  { minPrestige: 2200, title: 'Magnate' },
  { minPrestige: 5000, title: 'Alcalde del juego' },
  { minPrestige: 12000, title: 'Señor de Alcalá' },
  { minPrestige: 25000, title: 'Leyenda del pueblo' },
];

export function computeTitleFromPrestige(prestige: number): string {
  let current = PRESTIGE_TITLES[0].title;
  for (const tier of PRESTIGE_TITLES) {
    if (prestige >= tier.minPrestige) {
      current = tier.title;
    }
  }
  return current;
}

export function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(xp / 120)) + 1);
}

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return (level - 1) * (level - 1) * 120;
}

export const MAX_PROPERTY_LEVEL = 10;

export function getPropertyMaxLevel(_prop?: { category?: string; slug?: string } | null): number {
  return MAX_PROPERTY_LEVEL;
}

export const PROPERTY_LEVEL_NAMES = [
  'Establecimiento básico',
  'Reforma',
  'Ampliación',
  'Negocio de referencia',
  'Establecimiento legendario',
  'Finca señorial',
  'Emblema del barrio',
  'Palacete gazuleño',
  'Joyero de Alcalá',
  'Patrimonio supremo',
];

export const PROPERTY_LEVEL_MULTIPLIERS = [1, 1.6, 2.6, 4.2, 6.6, 10.1, 15.1, 22.1, 31.6, 44.6];

export function propertyUpgradeCost(basePrice: number, currentLevel: number): number {
  const factor = [0.6, 1.0, 1.6, 2.4, 3.5, 5.0, 7.0, 9.5, 13.0][currentLevel - 1] ?? 99;
  return Math.round(basePrice * factor);
}

export function propertyIncomeAtLevel(baseIncome: number, level: number): number {
  const maxIdx = PROPERTY_LEVEL_MULTIPLIERS.length - 1;
  const mult = PROPERTY_LEVEL_MULTIPLIERS[Math.max(0, Math.min(maxIdx, level - 1))] ?? 1;
  return Math.round(baseIncome * mult);
}

export const PASSIVE_INCOME_MULTIPLIER = 2;
export const BASE_PROPERTY_INCOME_RATE = 0.0008;
export const PROPERTY_INCOME_RATE = BASE_PROPERTY_INCOME_RATE * PASSIVE_INCOME_MULTIPLIER;
export const BOUTIQUE_ITEM_INCOME_PER_HOUR = 1 * PASSIVE_INCOME_MULTIPLIER;

export function balancedPropertyIncomeForPrice(
  basePrice: number,
  multiplier: number = PASSIVE_INCOME_MULTIPLIER,
): number {
  return Math.max(1, Math.round(Math.max(1, basePrice) * BASE_PROPERTY_INCOME_RATE * multiplier));
}

export function balancedBaseIncomeForSpent(
  totalSpent: number,
  level: number,
  multiplier: number = PASSIVE_INCOME_MULTIPLIER,
): number {
  const maxIdx = PROPERTY_LEVEL_MULTIPLIERS.length - 1;
  const mult = PROPERTY_LEVEL_MULTIPLIERS[Math.max(0, Math.min(maxIdx, level - 1))] ?? 1;
  return Math.max(1, Math.round(balancedPropertyIncomeForPrice(totalSpent, multiplier) / mult));
}

export function effectivePropertyIncome(prop: {
  ownerUserId: number | null;
  baseIncomePerHour: number;
  level: number;
  totalInvested: number;
}): number {
  if (prop.ownerUserId !== null && prop.totalInvested > 0) {
    return balancedPropertyIncomeForPrice(prop.totalInvested);
  }
  return propertyIncomeAtLevel(prop.baseIncomePerHour, prop.level);
}

export const ZONES: ZoneDefinition[] = [
  {
    id: 'plaza-alta',
    name: 'Plaza Alta',
    shortName: 'Plaza Alta',
    description: 'La cumbre histórica de Alcalá: Castillo, Iglesia de San Jorge y Casa del Cabildo.',
    unlockLevel: 1,
    centerX: 430,
    centerY: 250,
    color: '#B88414',
  },
  {
    id: 'casco-historico',
    name: 'Casco Histórico',
    shortName: 'Casco Hist.',
    description: 'Murallas, Puerta de la Villa, Casa Diáñez, SAFA, Santo Domingo y Cine Andalucía.',
    unlockLevel: 1,
    centerX: 670,
    centerY: 480,
    color: '#C2522C',
  },
  {
    id: 'alameda',
    name: 'Plaza Alameda de la Cruz',
    shortName: 'Alameda',
    description: 'Corazón social y económico: Ayuntamiento, Iglesia de la Victoria y Salón de Juegos.',
    unlockLevel: 1,
    centerX: 960,
    centerY: 620,
    color: '#2B6CB0',
  },
  {
    id: 'zona-comercial',
    name: 'Zona Comercial',
    shortName: 'Comercial',
    description: 'Mercado de Abastos, Confitería Fini, kioscos, tiendas y bares de tapeo.',
    unlockLevel: 1,
    centerX: 1290,
    centerY: 620,
    color: '#9C4221',
  },
  {
    id: 'zona-natural',
    name: 'Zona Natural',
    shortName: 'La Coracha',
    description: 'La Coracha, Fuente de la Salada, Parque Félix Rodríguez de la Fuente y Los Alcornocales.',
    unlockLevel: 1,
    centerX: 400,
    centerY: 880,
    color: '#3F5A36',
  },
  {
    id: 'afueras',
    name: 'Afueras Rurales',
    shortName: 'Afueras',
    description: 'Caminos rurales, fincas de ganado, dehesas y expansión para magnates.',
    unlockLevel: 3,
    centerX: 1320,
    centerY: 1020,
    color: '#6B5B45',
  },
  {
    id: 'los-larios',
    name: 'Barriada Los Larios',
    shortName: 'Los Larios',
    description: 'Barriada soleada en el noreste con la Palmera, Casa de Juanfra y, más al este, la Finca de Domingo.',
    unlockLevel: 1,
    centerX: 1455,
    centerY: 255,
    color: '#D97706',
  },
  {
    id: 'blancaazul',
    name: 'Barrio Blancaazul',
    shortName: 'Blancaazul',
    description: 'Barrio luminoso de fachada blanca y detalles azules, famoso por su piscina vecinal.',
    unlockLevel: 2,
    centerX: 980,
    centerY: 215,
    color: '#1D6FA5',
  },
  {
    id: 'el-prado',
    name: 'Barrio El Prado',
    shortName: 'El Prado',
    description: 'Pradera verde al sur con casitas acogedoras y el mítico campo de fútbol del pueblo.',
    unlockLevel: 2,
    centerX: 935,
    centerY: 1145,
    color: '#2F855A',
  },
  {
    id: 'feria',
    name: 'Parque de Atracciones',
    shortName: 'Feria',
    description: 'Recinto ferial con noria, montaña rusa, coches de choque y minijuegos para esquivar y ganar GazulCoins.',
    unlockLevel: 1,
    centerX: 1720,
    centerY: 630,
    color: '#DB2777',
  },
  {
    id: 'ganaderia',
    name: 'Explotaciones Ganaderas · Jerez Sur',
    shortName: 'Ganadería',
    description: '6 parcelas agroganaderas simétricas al sur de Jerez para cría 3D de vacas, gallinas, cerdos, ovejas y venta directa a Mercadona.',
    unlockLevel: 1,
    centerX: -2240,
    centerY: 2650,
    color: '#4D7C0F',
  },
];

export const HUMOR_QUOTES = [
  'En Alcalá todo el mundo se conoce, pero nadie sabe quién tiene los GazulCoins.',
  'Un corzo cruzó el sendero de Los Alcornocales antes de que abrieras la cartera.',
  'El Castillo no se compra con cuatro monedas, criatura.',
  'Has conseguido más dinero que el bar de la esquina un sábado.',
  'El Clan del Alcornoque ya está plantando billetes para cobrar a la hora.',
  'Sube esa cuesta sin resoplar y ya tienes medio prestigio ganado.',
  'Un vasito de agua de la Salada y a seguir levantando el imperio.',
  'En la Alameda se arregla el mundo entre café, mollete y buena charla.',
  'Dicen que quien controla la SAFA controla los apuntes de todo el pueblo.',
  'Ojo con el viento de levante, que despeina hasta las tejas del Cabildo.',
];

export const STREET_SIGNS = [
  { x: 520, y: 310, text: 'C/ Alta' },
  { x: 760, y: 540, text: 'C/ Ildefonso Romero' },
  { x: 1060, y: 580, text: 'Paseo de la Playa' },
  { x: 1210, y: 690, text: 'C/ Nuestra Señora' },
  { x: 540, y: 742, text: 'Camino de la Coracha' },
  { x: 1185, y: 965, text: 'Vereda de las Fincas' },
  { x: 1420, y: 350, text: 'Barriada Los Larios' },
  { x: 980, y: 290, text: 'Barrio Blancaazul' },
  { x: 935, y: 1245, text: 'Barrio El Prado' },
  { x: 1662, y: 300, text: 'Camino de Domingo' },
];

export const SEED_CLANS = [
  {
    slug: 'lagarti',
    name: 'Clan de los Corzos',
    description: 'El símbolo vivo del Parque Natural de Los Alcornocales. Ágiles entre jaras, canutos y caminos de sierra.',
    specialty: 'Mismas condiciones · Más miembros e inversión = más GZC/h',
    color: '#1E4E79',
    secondaryColor: '#D6E4F0',
    shieldIcon: 'sparkles',
    bonusType: 'equal_alcala',
    bonusPct: 0,
    maxResistance: 250,
    resistance: 250,
  },
  {
    slug: 'pizarro',
    name: 'Clan del Alcornoque',
    description: 'Raíces centenarias en la dehesa alcalaína. Corcho noble, sombra firme y beneficio compartido cada hora.',
    specialty: 'Mismas condiciones · Más miembros e inversión = más GZC/h',
    color: '#9C4221',
    secondaryColor: '#FDE8D8',
    shieldIcon: 'landmark',
    bonusType: 'equal_alcala',
    bonusPct: 0,
    maxResistance: 250,
    resistance: 250,
  },
  {
    slug: 'sin-miedo',
    name: 'Clan del Buitre Leonado',
    description: 'Vigilantes de los tajos del Picacho y la Sierra del Aljibe. Vista imperial sobre todo el término de Alcalá.',
    specialty: 'Mismas condiciones · Más miembros e inversión = más GZC/h',
    color: '#9B1C1C',
    secondaryColor: '#FDE8E8',
    shieldIcon: 'flame',
    bonusType: 'equal_alcala',
    bonusPct: 0,
    maxResistance: 250,
    resistance: 250,
  },
  {
    slug: 'zapatones',
    name: 'Clan del Águila Imperial',
    description: 'Emblema majestuoso de las cumbres gazuleñas y los cielos abiertos sobre Alcalá y Los Alcornocales.',
    specialty: 'Mismas condiciones · Más miembros e inversión = más GZC/h',
    color: '#3F5A36',
    secondaryColor: '#E2ECE0',
    shieldIcon: 'shield',
    bonusType: 'equal_alcala',
    bonusPct: 0,
    maxResistance: 250,
    resistance: 250,
  },
  {
    slug: 'alpiste',
    name: 'Clan del Venado Berrea',
    description: 'Señores de los llanos y barrancos de la sierra cuando resuena el otoño entre los alcornocales.',
    specialty: 'Mismas condiciones · Más miembros e inversión = más GZC/h',
    color: '#B88414',
    secondaryColor: '#FEF3C7',
    shieldIcon: 'coins',
    bonusType: 'equal_alcala',
    bonusPct: 0,
    maxResistance: 250,
    resistance: 250,
  },
  {
    slug: 'zanona',
    name: 'Clan de la Fuente Salada',
    description: 'Guardianes del manantial más querido de Alcalá, punto de encuentro de vecinos, viajeros y paseantes.',
    specialty: 'Mismas condiciones · Más miembros e inversión = más GZC/h',
    color: '#6B46C1',
    secondaryColor: '#EDE9FE',
    shieldIcon: 'book',
    bonusType: 'equal_alcala',
    bonusPct: 0,
    maxResistance: 250,
    resistance: 250,
  },
  {
    slug: 'los-pantoja',
    name: 'Clan del Castillo Gazuleño',
    description: 'Historia viva desde la Torre del Homenaje y la Plaza Alta hasta las calles blancas de la Alameda.',
    specialty: 'Mismas condiciones · Más miembros e inversión = más GZC/h',
    color: '#0F766E',
    secondaryColor: '#CCFBF1',
    shieldIcon: 'users',
    bonusType: 'equal_alcala',
    bonusPct: 0,
    maxResistance: 250,
    resistance: 250,
  },
];

export const SEED_PROPERTIES = [
  {
    slug: 'confiteria-fini',
    name: 'Confitería Fini',
    zone: 'zona-comercial',
    description: 'El templo del dulce gazuleño. Palmeras, pestiños y cola los domingos por la mañana.',
    humorTag: 'Aquí no se adelgaza ni subiendo la cuesta del Castillo.',
    category: 'Negocio',
    basePrice: 7500,
    baseIncomePerHour: 6,
    prestigeReward: 40,
    unlockLevel: 1,
    mapX: 1230,
    mapY: 570,
    width: 82,
    height: 62,
    imageKey: 'alameda',
  },
  {
    slug: 'pequeno-kiosco',
    name: 'Pequeño kiosco',
    zone: 'zona-comercial',
    description: 'Chucherías, pipas, cromos y el último chisme del barrio servido en cucurucho.',
    humorTag: 'Más rentables las pipas de sal que la bolsa.',
    category: 'Comercio',
    basePrice: 10500,
    baseIncomePerHour: 8,
    prestigeReward: 55,
    unlockLevel: 1,
    mapX: 1125,
    mapY: 660,
    width: 68,
    height: 54,
    imageKey: 'alameda',
  },
  {
    slug: 'tienda-de-barrio',
    name: 'Tienda de barrio',
    zone: 'zona-comercial',
    description: 'De todo un poco: pan reciente, aceite de oliva y la frase de "apúntamelo hasta el viernes".',
    humorTag: 'Con libreta de fiado certificada por la vecindad.',
    category: 'Comercio',
    basePrice: 15000,
    baseIncomePerHour: 12,
    prestigeReward: 75,
    unlockLevel: 1,
    mapX: 1355,
    mapY: 660,
    width: 84,
    height: 64,
    imageKey: 'alameda',
  },
  {
    slug: 'bar-pequeno',
    name: 'Bar pequeño',
    zone: 'zona-comercial',
    description: 'Tapas caseras, cafelito de puchero y el clásico "ponme otra que esta es la penúltima".',
    humorTag: 'Un sábado aquí levanta más que un fondo de inversión.',
    category: 'Hostelería',
    basePrice: 24000,
    baseIncomePerHour: 19,
    prestigeReward: 110,
    unlockLevel: 1,
    mapX: 1160,
    mapY: 530,
    width: 88,
    height: 64,
    imageKey: 'salon',
  },
  {
    slug: 'mercado-abastos',
    name: 'Puesto del Mercado de Abastos',
    zone: 'zona-comercial',
    description: 'Puesto con género fresco de la sierra y la campiña, siempre con ambiente de primera hora.',
    humorTag: 'El mejor pescado, la mejor chacina y el mejor pregón.',
    category: 'Mercado',
    basePrice: 36000,
    baseIncomePerHour: 29,
    prestigeReward: 160,
    unlockLevel: 1,
    mapX: 1320,
    mapY: 510,
    width: 108,
    height: 74,
    imageKey: 'alameda',
  },
  {
    slug: 'comercio-del-centro',
    name: 'Comercio del centro',
    zone: 'alameda',
    description: 'Local amplio en plena arteria de la Alameda con escaparate luminoso y clientes fijos.',
    humorTag: 'Escaparate privilegiado para presumir delante de los amigos.',
    category: 'Comercio',
    basePrice: 60000,
    baseIncomePerHour: 48,
    prestigeReward: 230,
    unlockLevel: 2,
    mapX: 1020,
    mapY: 700,
    width: 90,
    height: 64,
    imageKey: 'alameda',
  },
  {
    slug: 'cine-andalucia',
    name: 'Cine Andalucía',
    zone: 'casco-historico',
    description: 'El mítico cine del pueblo. Palomitas, estrenos y butacas con mil historias compartidas.',
    humorTag: 'Si no has visto una peli aquí, aún eres forastero.',
    category: 'Cultura',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 420,
    unlockLevel: 2,
    mapX: 775,
    mapY: 590,
    width: 104,
    height: 74,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-dianez',
    name: 'Casa Diáñez',
    zone: 'casco-historico',
    description: 'Casona señorial emblemática del casco histórico con patio andaluz y rejería forjada.',
    humorTag: 'Mucho mármol, pero cuidado al barrer el patio con levante.',
    category: 'Patrimonio',
    basePrice: 270000,
    baseIncomePerHour: 216,
    prestigeReward: 780,
    unlockLevel: 3,
    mapX: 605,
    mapY: 515,
    width: 98,
    height: 72,
    imageKey: 'castle',
  },
  {
    slug: 'convento-santo-domingo',
    name: 'Convento de Santo Domingo',
    zone: 'casco-historico',
    description: 'Antiguo conjunto monumental de gran peso histórico en la ladera de Alcalá.',
    humorTag: 'Prestigio del bueno y paredes con más años que el hambre.',
    category: 'Patrimonio',
    basePrice: 450000,
    baseIncomePerHour: 360,
    prestigeReward: 1200,
    unlockLevel: 4,
    mapX: 505,
    mapY: 560,
    width: 106,
    height: 78,
    imageKey: 'castle',
  },
  {
    slug: 'safa-santa-clara',
    name: 'SAFA / Santa Clara',
    zone: 'casco-historico',
    description: 'El histórico Convento de Santa Clara y escuela SAFA, joya educativa en pleno casco antiguo.',
    humorTag: 'Con patio blanco y campanas que marcan el pulso del casco histórico.',
    category: 'Institución',
    basePrice: 1200000,
    baseIncomePerHour: 960,
    prestigeReward: 2600,
    unlockLevel: 5,
    mapX: 730,
    mapY: 395,
    width: 118,
    height: 82,
    imageKey: 'castle',
  },
  {
    slug: 'ayuntamiento',
    name: 'Ayuntamiento',
    zone: 'alameda',
    description: 'El edificio principal de la Plaza Alameda de la Cruz. Poder municipal dentro del juego.',
    humorTag: 'Aquí se decide dónde van las luces de feria (de mentira).',
    category: 'Institución',
    basePrice: 3000000,
    baseIncomePerHour: 2400,
    prestigeReward: 5500,
    unlockLevel: 6,
    mapX: 930,
    mapY: 515,
    width: 126,
    height: 86,
    imageKey: 'alameda',
  },
  {
    slug: 'castillo-de-alcala',
    name: 'Castillo de Alcalá',
    zone: 'plaza-alta',
    description: 'La joya suprema en lo alto de la Plaza Alta. Conquistarlo te convierte en Leyenda del pueblo.',
    humorTag: 'El Castillo no se compra con cuatro monedas, criatura.',
    category: 'Legendario',
    basePrice: 15000000,
    baseIncomePerHour: 12000,
    prestigeReward: 15000,
    unlockLevel: 8,
    mapX: 380,
    mapY: 185,
    width: 148,
    height: 108,
    imageKey: 'castle',
  },
  {
    slug: 'finca-alcornocal',
    name: 'Finca del Alcornocal',
    zone: 'afueras',
    description: 'Parcela rural con alcornoques centenarios, corcho natural y senderos en las afueras.',
    humorTag: 'Aire puro y renta tranquila sin prisas gaditanas.',
    category: 'Finca',
    basePrice: 195000,
    baseIncomePerHour: 156,
    prestigeReward: 520,
    unlockLevel: 3,
    mapX: 1320,
    mapY: 980,
    width: 112,
    height: 78,
    imageKey: 'coracha',
  },
  {
    slug: 'casa-de-auri',
    name: 'Casa de Auri',
    zone: 'zona-natural',
    description: 'Casita blanca con patio y sombra junto a La Coracha, rodeada de alcornoques y aire fresco.',
    humorTag: 'Con vistas a la sierra y wifi regulero, pero qué paz.',
    category: 'Vivienda',
    basePrice: 9000,
    baseIncomePerHour: 7,
    prestigeReward: 25,
    unlockLevel: 1,
    mapX: 255,
    mapY: 865,
    width: 82,
    height: 62,
    imageKey: 'coracha',
  },
  {
    slug: 'casa-de-fran',
    name: 'Casa de Fran',
    zone: 'zona-natural',
    description: 'Vivienda acogedora al lado de la Fuente de la Salada, ideal para empezar con buen pie.',
    humorTag: 'Agua fresca a dos pasos y tertulia asegurada.',
    category: 'Vivienda',
    basePrice: 9000,
    baseIncomePerHour: 7,
    prestigeReward: 25,
    unlockLevel: 1,
    mapX: 575,
    mapY: 965,
    width: 82,
    height: 62,
    imageKey: 'coracha',
  },
  {
    slug: 'casa-de-los-larios',
    name: 'Casa de Los Larios',
    zone: 'los-larios',
    description: 'Casa típica de la nueva barriada de Los Larios en lo alto del noreste del pueblo.',
    humorTag: 'Estrenando barriada y con el mejor sol de la mañana.',
    category: 'Vivienda',
    basePrice: 9000,
    baseIncomePerHour: 7,
    prestigeReward: 25,
    unlockLevel: 1,
    mapX: 1420,
    mapY: 255,
    width: 86,
    height: 64,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-de-la-palmera',
    name: 'Casa de la Palmera',
    zone: 'los-larios',
    description: 'Casita blanca junto a la famosa palmera alta de Los Larios, con sombra natural todo el día.',
    humorTag: 'Aquí no hace falta ventilador ni en pleno agosto.',
    category: 'Vivienda',
    basePrice: 16200,
    baseIncomePerHour: 13,
    prestigeReward: 35,
    unlockLevel: 1,
    mapX: 1295,
    mapY: 200,
    width: 84,
    height: 62,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-de-juanfra',
    name: 'Casa de Juanfra',
    zone: 'los-larios',
    description: 'Casa blanca muy querida en la Barriada Los Larios, justo al lado de la Casa de Los Larios y camino a la finca.',
    humorTag: 'Con buen patio, vecinos de confianza y café recién hecho.',
    category: 'Vivienda',
    basePrice: 13500,
    baseIncomePerHour: 11,
    prestigeReward: 30,
    unlockLevel: 1,
    mapX: 1555,
    mapY: 250,
    width: 84,
    height: 62,
    imageKey: 'alameda',
  },
  {
    slug: 'campo-de-domingo',
    name: 'El Campo de Domingo',
    zone: 'los-larios',
    description: 'Finca rural al este con casa de campo, establos con caballos y un mirador tranquilo para ver las estrellas.',
    humorTag: 'Caballos, huerto y cielo despejado gaditano para contar estrellas.',
    category: 'Finca',
    basePrice: 28500,
    baseIncomePerHour: 23,
    prestigeReward: 125,
    unlockLevel: 2,
    mapX: 1815,
    mapY: 235,
    width: 176,
    height: 118,
    imageKey: 'coracha',
  },
  {
    slug: 'casita-blancaazul-norte',
    name: 'Casita Blancaazul',
    zone: 'blancaazul',
    description: 'Vivienda coqueta de fachada blanca y detalles azules a un paso de la piscina del barrio.',
    humorTag: 'Sales en chanclas y en diez segundos estás en el agua.',
    category: 'Vivienda',
    basePrice: 37800,
    baseIncomePerHour: 30,
    prestigeReward: 65,
    unlockLevel: 2,
    mapX: 825,
    mapY: 195,
    width: 80,
    height: 60,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-del-mirador-azul',
    name: 'Casa del Mirador Azul',
    zone: 'blancaazul',
    description: 'Casa amplia con azotea pintada de añil y vistas privilegiadas a la piscina y a Los Larios.',
    humorTag: 'La envidia del verano con la tumbona puesta desde mayo.',
    category: 'Vivienda',
    basePrice: 61200,
    baseIncomePerHour: 49,
    prestigeReward: 95,
    unlockLevel: 3,
    mapX: 1135,
    mapY: 195,
    width: 84,
    height: 62,
    imageKey: 'alameda',
  },
  {
    slug: 'piscina-blancaazul',
    name: 'Piscina de Blancaazul',
    zone: 'blancaazul',
    description: 'El alma veraniega del barrio Blancaazul: agua cristalina, sombrillas y kiosco de helados.',
    humorTag: 'Ojo con tirar bomba que te sanciona el socorrista.',
    category: 'Ocio',
    basePrice: 84000,
    baseIncomePerHour: 67,
    prestigeReward: 320,
    unlockLevel: 3,
    mapX: 980,
    mapY: 235,
    width: 126,
    height: 82,
    imageKey: 'alameda',
  },
  {
    slug: 'casita-el-prado',
    name: 'Casita de El Prado',
    zone: 'el-prado',
    description: 'Casita acogedora junto a la pradera verde y las gradas del campo de fútbol.',
    humorTag: 'Se escuchan los goles antes de que entren por la tele.',
    category: 'Vivienda',
    basePrice: 43200,
    baseIncomePerHour: 35,
    prestigeReward: 70,
    unlockLevel: 2,
    mapX: 750,
    mapY: 1140,
    width: 80,
    height: 60,
    imageKey: 'coracha',
  },
  {
    slug: 'casa-del-vestuario',
    name: 'Casa del Gol',
    zone: 'el-prado',
    description: 'Vivienda muy cotizada al otro lado del césped, punto de reunión después de cada pachanga.',
    humorTag: 'Quien pierde la tanda de penaltis paga los refrescos.',
    category: 'Vivienda',
    basePrice: 67500,
    baseIncomePerHour: 54,
    prestigeReward: 105,
    unlockLevel: 3,
    mapX: 1120,
    mapY: 1145,
    width: 84,
    height: 62,
    imageKey: 'coracha',
  },
  {
    slug: 'campo-futbol-el-prado',
    name: 'Campo de Fútbol El Prado',
    zone: 'el-prado',
    description: 'Gran terreno de césped con porterías, líneas recién pintadas y afición todos los domingos.',
    humorTag: 'Aquí cada falta se discute durante media hora mínimo.',
    category: 'Deporte',
    basePrice: 108000,
    baseIncomePerHour: 86,
    prestigeReward: 380,
    unlockLevel: 3,
    mapX: 935,
    mapY: 1150,
    width: 156,
    height: 100,
    imageKey: 'coracha',
  },
  // Nuevas casas abajo a la izquierda (Zona Natural / Sierra)
  {
    slug: 'casa-la-laja',
    name: 'Casa de la Laja',
    zone: 'zona-natural',
    description: 'Casita sencilla y soleada inspirada en los miradores de roca de Alcalá, ideal para empezar a invertir.',
    humorTag: 'Buenas vistas, cero cuestas al volver y aire de la sierra.',
    category: 'Vivienda',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 185,
    unlockLevel: 2,
    mapX: 250,
    mapY: 1165,
    width: 74,
    height: 56,
    imageKey: 'coracha',
  },
  {
    slug: 'casita-del-barbate',
    name: 'Casita del Barbate',
    zone: 'zona-natural',
    description: 'Vivienda coqueta junto al sendero que baja hacia la vega del río Barbate.',
    humorTag: 'Se duerme con la ventana abierta escuchando el campo.',
    category: 'Vivienda',
    basePrice: 162000,
    baseIncomePerHour: 130,
    prestigeReward: 215,
    unlockLevel: 2,
    mapX: 415,
    mapY: 1155,
    width: 78,
    height: 58,
    imageKey: 'coracha',
  },
  {
    slug: 'casa-cuesta-del-santo',
    name: 'Casa de la Cuesta del Santo',
    zone: 'zona-natural',
    description: 'Casa blanca con patio andaluz en homenaje a uno de los rincones más conocidos del pueblo.',
    humorTag: 'Ideal para hacer pierna subiendo con las bolsas del súper.',
    category: 'Vivienda',
    basePrice: 198000,
    baseIncomePerHour: 158,
    prestigeReward: 250,
    unlockLevel: 2,
    mapX: 555,
    mapY: 1235,
    width: 82,
    height: 60,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-del-aljibe',
    name: 'Casa del Aljibe',
    zone: 'zona-natural',
    description: 'Vivienda tradicional de muros gruesos y fresco natural dedicada al histórico Aljibe del Parque.',
    humorTag: 'En agosto no hace falta ni ventilador.',
    category: 'Vivienda',
    basePrice: 252000,
    baseIncomePerHour: 202,
    prestigeReward: 300,
    unlockLevel: 3,
    mapX: 290,
    mapY: 1275,
    width: 86,
    height: 62,
    imageKey: 'coracha',
  },
  {
    slug: 'posada-del-picacho',
    name: 'Posada del Picacho',
    zone: 'zona-natural',
    description: 'Encantadora casa rural con chimenea para senderistas que suben al pico del Picacho en Los Alcornocales.',
    humorTag: 'Quien corona el Picacho se gana unas buenas migas aquí.',
    category: 'Posada',
    basePrice: 105000,
    baseIncomePerHour: 84,
    prestigeReward: 360,
    unlockLevel: 3,
    mapX: 440,
    mapY: 1275,
    width: 96,
    height: 68,
    imageKey: 'coracha',
  },
  // Nuevas casas abajo a la derecha (Afueras Rurales / Montes)
  {
    slug: 'casita-de-las-cuevas',
    name: 'Casita de las Cuevas',
    zone: 'afueras',
    description: 'Pequeña vivienda al abrigo de la campiña, perfecta como primera propiedad en las afueras.',
    humorTag: 'Tranquilidad absoluta y sitio de sobra para aparcar.',
    category: 'Vivienda',
    basePrice: 144000,
    baseIncomePerHour: 115,
    prestigeReward: 195,
    unlockLevel: 2,
    mapX: 1345,
    mapY: 1200,
    width: 74,
    height: 56,
    imageKey: 'coracha',
  },
  {
    slug: 'casa-de-la-palmosa',
    name: 'Casa de la Palmosa',
    zone: 'afueras',
    description: 'Casa luminosa con porche en honor a La Palmosa, lugar de encuentro y escapada cerca del pueblo.',
    humorTag: 'Si traes pan de pueblo y aceite, te adoptan los vecinos.',
    category: 'Vivienda',
    basePrice: 180000,
    baseIncomePerHour: 144,
    prestigeReward: 230,
    unlockLevel: 2,
    mapX: 1515,
    mapY: 1165,
    width: 80,
    height: 60,
    imageKey: 'alameda',
  },
  {
    slug: 'venta-puerto-galis',
    name: 'Venta de Puerto Galis',
    zone: 'afueras',
    description: 'Clásica venta de carretera gaditana inspirada en el mítico alto de Puerto Galis.',
    humorTag: 'Parada obligatoria para tostada con manteca colorá.',
    category: 'Venta',
    basePrice: 75000,
    baseIncomePerHour: 60,
    prestigeReward: 275,
    unlockLevel: 3,
    mapX: 1695,
    mapY: 1140,
    width: 88,
    height: 62,
    imageKey: 'coracha',
  },
  {
    slug: 'casa-de-la-sauceda',
    name: 'Casa de la Sauceda',
    zone: 'afueras',
    description: 'Amplia casa rodeada de alcornocales dedicada a la famosa zona verde de La Sauceda.',
    humorTag: 'Ideal para desconectar del grupo de WhatsApp del clan.',
    category: 'Vivienda',
    basePrice: 279000,
    baseIncomePerHour: 223,
    prestigeReward: 325,
    unlockLevel: 3,
    mapX: 1500,
    mapY: 1280,
    width: 92,
    height: 64,
    imageKey: 'coracha',
  },
  {
    slug: 'cortijo-del-montero',
    name: 'Cortijo del Montero',
    zone: 'afueras',
    description: 'Señorial cortijo de precio medio con patio encalado y aroma a campo de Alcalá de los Gazules.',
    humorTag: 'Patio grande, porche con sombra y nivelazo en el pueblo.',
    category: 'Finca',
    basePrice: 114000,
    baseIncomePerHour: 91,
    prestigeReward: 385,
    unlockLevel: 3,
    mapX: 1705,
    mapY: 1265,
    width: 102,
    height: 70,
    imageKey: 'coracha',
  },
  // Casas del pueblo ahora comprables (45.000, 90.000 y 135.000 GZC)
  {
    slug: 'casa-torre-homenaje',
    name: 'Casa de la Torre del Homenaje',
    zone: 'plaza-alta',
    description: 'Vivienda señorial en lo más alto de Alcalá junto a las murallas del Castillo.',
    humorTag: 'Desde la azotea vigilas a todo el pueblo con prismáticos.',
    category: 'Vivienda',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 185,
    unlockLevel: 1,
    mapX: 280,
    mapY: 170,
    width: 54,
    height: 42,
    imageKey: 'castle',
  },
  {
    slug: 'casa-pozo-arriba',
    name: 'Casa del Pozo de Arriba',
    zone: 'plaza-alta',
    description: 'Casa tradicional encalada en el entorno de la Plaza Alta, fresca todo el verano.',
    humorTag: 'Buena sombra incluso en agosto gaditano.',
    category: 'Vivienda',
    basePrice: 90000,
    baseIncomePerHour: 72,
    prestigeReward: 135,
    unlockLevel: 1,
    mapX: 480,
    mapY: 155,
    width: 52,
    height: 40,
    imageKey: 'castle',
  },
  {
    slug: 'casa-mirador-muralla',
    name: 'Casa Mirador de la Muralla',
    zone: 'plaza-alta',
    description: 'Amplia vivienda junto a San Jorge con vistas panorámicas a toda la sierra.',
    humorTag: 'Las campanadas te despiertan gratis cada mañana.',
    category: 'Vivienda',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 185,
    unlockLevel: 1,
    mapX: 590,
    mapY: 195,
    width: 56,
    height: 42,
    imageKey: 'castle',
  },
  {
    slug: 'casita-arco-plaza',
    name: 'Casita del Arco',
    zone: 'plaza-alta',
    description: 'Pequeña y coqueta casita en el costado oeste de la Plaza Alta, ideal para empezar.',
    humorTag: 'Compacta, barata y con más solera que el ayuntamiento.',
    category: 'Vivienda',
    basePrice: 45000,
    baseIncomePerHour: 36,
    prestigeReward: 75,
    unlockLevel: 1,
    mapX: 295,
    mapY: 265,
    width: 52,
    height: 42,
    imageKey: 'castle',
  },
  {
    slug: 'casa-san-jorge-alta',
    name: 'Casa de la Plaza Alta',
    zone: 'plaza-alta',
    description: 'Vivienda histórica con fachada blanca en plena bajada desde la Plaza Alta.',
    humorTag: 'Aquí no falta ambiente en Semana Santa ni un día.',
    category: 'Vivienda',
    basePrice: 90000,
    baseIncomePerHour: 72,
    prestigeReward: 135,
    unlockLevel: 1,
    mapX: 430,
    mapY: 315,
    width: 54,
    height: 38,
    imageKey: 'castle',
  },
  {
    slug: 'casa-calle-alta',
    name: 'Casa de la Calle Alta',
    zone: 'casco-historico',
    description: 'Casona de dos plantas en la emblemática Calle Alta con patio de macetas.',
    humorTag: 'De aquí salen los mejores pestiños de la manzana.',
    category: 'Vivienda',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 185,
    unlockLevel: 1,
    mapX: 435,
    mapY: 425,
    width: 60,
    height: 44,
    imageKey: 'castle',
  },
  {
    slug: 'casita-beaterio',
    name: 'Casita del Beaterio',
    zone: 'casco-historico',
    description: 'Rinconcito tranquilo en el corazón del casco antiguo de Alcalá.',
    humorTag: 'Silencio, cal blanca y cero atascos.',
    category: 'Vivienda',
    basePrice: 45000,
    baseIncomePerHour: 36,
    prestigeReward: 75,
    unlockLevel: 1,
    mapX: 645,
    mapY: 350,
    width: 56,
    height: 42,
    imageKey: 'castle',
  },
  {
    slug: 'casa-ildefonso-romero',
    name: 'Casa de Ildefonso Romero',
    zone: 'casco-historico',
    description: 'Casona céntrica muy cotizada en la calle principal que une la Alameda y el Castillo.',
    humorTag: 'Por tu puerta pasa medio pueblo todos los días.',
    category: 'Vivienda',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 185,
    unlockLevel: 1,
    mapX: 855,
    mapY: 380,
    width: 62,
    height: 44,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-san-anton',
    name: 'Casa de San Antón',
    zone: 'casco-historico',
    description: 'Acogedora casa vecinal entre callejuelas empedradas del casco histórico.',
    humorTag: 'Aquí los vecinos se conocen hasta el turno de la panadería.',
    category: 'Vivienda',
    basePrice: 90000,
    baseIncomePerHour: 72,
    prestigeReward: 135,
    unlockLevel: 1,
    mapX: 685,
    mapY: 510,
    width: 54,
    height: 40,
    imageKey: 'castle',
  },
  {
    slug: 'casita-del-callejon',
    name: 'Casita del Callejón',
    zone: 'casco-historico',
    description: 'Vivienda económica a un paso de la Iglesia de la Victoria y la Alameda.',
    humorTag: 'Pequeñita pero en el mismísimo centro.',
    category: 'Vivienda',
    basePrice: 45000,
    baseIncomePerHour: 36,
    prestigeReward: 75,
    unlockLevel: 1,
    mapX: 815,
    mapY: 475,
    width: 56,
    height: 40,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-paseo-playa',
    name: 'Casa del Paseo de la Playa',
    zone: 'alameda',
    description: 'Prestigiosa vivienda en el Paseo de la Playa a pocos metros del Salón de Juegos.',
    humorTag: 'Sales de casa y ya hueles los churros de la Alameda.',
    category: 'Vivienda',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 185,
    unlockLevel: 1,
    mapX: 1090,
    mapY: 445,
    width: 62,
    height: 44,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-nuestra-senora',
    name: 'Casa de Nuestra Señora',
    zone: 'zona-comercial',
    description: 'Casa blanca muy luminosa junto al eje comercial y el Mercado de Abastos.',
    humorTag: 'A dos minutos de la confitería y de los bares.',
    category: 'Vivienda',
    basePrice: 90000,
    baseIncomePerHour: 72,
    prestigeReward: 135,
    unlockLevel: 1,
    mapX: 1225,
    mapY: 430,
    width: 58,
    height: 44,
    imageKey: 'alameda',
  },
  {
    slug: 'casita-del-mercado',
    name: 'Casita del Mercado',
    zone: 'zona-comercial',
    description: 'Casita práctica en la zona comercial, perfecta para no perderse ni un chollo.',
    humorTag: 'Haces la compra en zapatillas de estar por casa.',
    category: 'Vivienda',
    basePrice: 45000,
    baseIncomePerHour: 36,
    prestigeReward: 75,
    unlockLevel: 1,
    mapX: 1410,
    mapY: 495,
    width: 56,
    height: 42,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-calle-real',
    name: 'Casa de la Calle Real',
    zone: 'zona-comercial',
    description: 'Vivienda tradicional con balcones en el corazón de la zona comercial.',
    humorTag: 'El mejor balcón para ver pasar las carrozas de feria.',
    category: 'Vivienda',
    basePrice: 90000,
    baseIncomePerHour: 72,
    prestigeReward: 135,
    unlockLevel: 1,
    mapX: 1455,
    mapY: 590,
    width: 56,
    height: 42,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-cuatro-esquinas',
    name: 'Casa de las Cuatro Esquinas',
    zone: 'zona-comercial',
    description: 'Casona esquinera con fachada amplia en pleno cruce comercial del pueblo.',
    humorTag: 'Cruce estratégico entre la tienda, el bar y el parque.',
    category: 'Vivienda',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 185,
    unlockLevel: 1,
    mapX: 1245,
    mapY: 720,
    width: 58,
    height: 44,
    imageKey: 'alameda',
  },
  {
    slug: 'casita-de-la-cruz',
    name: 'Casita de la Cruz',
    zone: 'alameda',
    description: 'Casita acogedora en la zona sur de la Alameda de la Cruz.',
    humorTag: 'Económica, céntrica y con vistas a la fuente.',
    category: 'Vivienda',
    basePrice: 45000,
    baseIncomePerHour: 36,
    prestigeReward: 75,
    unlockLevel: 1,
    mapX: 1090,
    mapY: 745,
    width: 54,
    height: 42,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-vereda-fincas',
    name: 'Casa Vereda de las Fincas',
    zone: 'afueras',
    description: 'Caserío amplio y soleado junto a la dehesa y el ganado de las Afueras Rurales.',
    humorTag: 'Porche enorme para barbacoas de domingo con el clan.',
    category: 'Vivienda',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 185,
    unlockLevel: 1,
    mapX: 1460,
    mapY: 940,
    width: 68,
    height: 48,
    imageKey: 'coracha',
  },
  {
    slug: 'casa-cortijo-viejo',
    name: 'Casa del Cortijo Viejo',
    zone: 'afueras',
    description: 'Vivienda rústica de muros anchos junto a la Vereda de las Fincas.',
    humorTag: 'Con huerto incluido y aire limpio de la campiña.',
    category: 'Vivienda',
    basePrice: 90000,
    baseIncomePerHour: 72,
    prestigeReward: 135,
    unlockLevel: 1,
    mapX: 1180,
    mapY: 1020,
    width: 60,
    height: 44,
    imageKey: 'coracha',
  },
  {
    slug: 'casita-los-larios-sur',
    name: 'Casita Los Larios Sur',
    zone: 'los-larios',
    description: 'Casita blanca muy soleada a la entrada de la Barriada Los Larios.',
    humorTag: 'Estrenando barrio y cerca del camino a Domingo.',
    category: 'Vivienda',
    basePrice: 45000,
    baseIncomePerHour: 36,
    prestigeReward: 75,
    unlockLevel: 1,
    mapX: 1325,
    mapY: 332,
    width: 54,
    height: 40,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-camino-domingo',
    name: 'Casa Camino de Domingo',
    zone: 'los-larios',
    description: 'Vivienda familiar en la Barriada Los Larios camino hacia la Finca de Domingo.',
    humorTag: 'Ideal para ver la puesta de sol sobre Los Larios.',
    category: 'Vivienda',
    basePrice: 90000,
    baseIncomePerHour: 72,
    prestigeReward: 135,
    unlockLevel: 1,
    mapX: 1525,
    mapY: 332,
    width: 54,
    height: 40,
    imageKey: 'alameda',
  },
  {
    slug: 'casita-azul-oeste',
    name: 'Casita Azul Oeste',
    zone: 'blancaazul',
    description: 'Vivienda fresca con tejas añil en la zona norte del Barrio Blancaazul.',
    humorTag: 'La más asequible del barrio de la piscina.',
    category: 'Vivienda',
    basePrice: 45000,
    baseIncomePerHour: 36,
    prestigeReward: 75,
    unlockLevel: 1,
    mapX: 895,
    mapY: 128,
    width: 50,
    height: 36,
    imageKey: 'alameda',
  },
  {
    slug: 'casa-anil-norte',
    name: 'Casa Añil Norte',
    zone: 'blancaazul',
    description: 'Casa blanca y azul con terraza orientada a las tardes tranquilas de Blancaazul.',
    humorTag: 'Con toallas secándose al sol todo el verano.',
    category: 'Vivienda',
    basePrice: 90000,
    baseIncomePerHour: 72,
    prestigeReward: 135,
    unlockLevel: 1,
    mapX: 1065,
    mapY: 128,
    width: 50,
    height: 36,
    imageKey: 'alameda',
  },
  {
    slug: 'casita-el-prado-sur',
    name: 'Casita El Prado Sur',
    zone: 'el-prado',
    description: 'Casita verde-blanca al borde del césped en el Barrio El Prado.',
    humorTag: 'Escuchas el pitido final desde el sofá.',
    category: 'Vivienda',
    basePrice: 45000,
    baseIncomePerHour: 36,
    prestigeReward: 75,
    unlockLevel: 1,
    mapX: 755,
    mapY: 1295,
    width: 54,
    height: 40,
    imageKey: 'coracha',
  },
  {
    slug: 'casa-graderio-prado',
    name: 'Casa del Graderío',
    zone: 'el-prado',
    description: 'Casa amplia frente al sector este del campo de fútbol de El Prado.',
    humorTag: 'Aquí vienen a celebrar el tercer tiempo todo el equipo.',
    category: 'Vivienda',
    basePrice: 135000,
    baseIncomePerHour: 108,
    prestigeReward: 185,
    unlockLevel: 1,
    mapX: 1110,
    mapY: 1295,
    width: 54,
    height: 40,
    imageKey: 'coracha',
  },
  // Cabañas dispersas del Gran Pinar del Sur (alrededor de ~70k GZC)
  {
    slug: 'cabana-pinar-arroyo',
    name: 'Cabaña del Arroyo',
    zone: 'zona-natural',
    description: 'Acogedora cabaña de troncos junto al arroyo del pinar sur, con porche cubierto, leñera y chimenea encendida.',
    humorTag: 'Desayuno entre pinos piñoneros y cero ruido de coches.',
    category: 'Vivienda',
    basePrice: 68000,
    baseIncomePerHour: 54,
    prestigeReward: 115,
    unlockLevel: 2,
    mapX: 310,
    mapY: 1755,
    width: 74,
    height: 58,
    imageKey: 'coracha',
  },
  {
    slug: 'cabana-pinar-musgo',
    name: 'Cabaña Rincón del Musgo',
    zone: 'zona-natural',
    description: 'Cabaña rústica de madera escondida en un claro oriental del bosque profundo, rodeada de rocas con musgo.',
    humorTag: 'Ideal para desaparecer del grupo del clan el fin de semana.',
    category: 'Vivienda',
    basePrice: 71000,
    baseIncomePerHour: 57,
    prestigeReward: 125,
    unlockLevel: 2,
    mapX: 1025,
    mapY: 1620,
    width: 76,
    height: 60,
    imageKey: 'coracha',
  },
  {
    slug: 'refugio-gran-pinar',
    name: 'Refugio Rural del Pinar',
    zone: 'zona-natural',
    description: 'Alojamiento rural de madera y piedra al sur del puente del arroyo para senderistas y exploradores del bosque.',
    humorTag: 'Siempre huele a café de puchero y resina de pino.',
    category: 'Refugio',
    basePrice: 74500,
    baseIncomePerHour: 60,
    prestigeReward: 195,
    unlockLevel: 3,
    mapX: 520,
    mapY: 2045,
    width: 82,
    height: 64,
    imageKey: 'coracha',
  },
  // Cabañas de montaña dispersas en la Sierra Norte (alrededor de ~70k GZC)
  {
    slug: 'cabana-sierra-pinar',
    name: 'Cabaña del Puerto Norte',
    zone: 'plaza-alta',
    description: 'Cabaña de piedra de sierra y alerce oscuro encaramada en la ladera oeste con vistas al mar y chimenea humeante.',
    humorTag: 'Desde el porche ves subir la bruma del Atlántico y el castillo abajo.',
    category: 'Vivienda',
    basePrice: 66000,
    baseIncomePerHour: 53,
    prestigeReward: 110,
    unlockLevel: 2,
    mapX: 255,
    mapY: -290,
    width: 74,
    height: 58,
    imageKey: 'castle',
  },
  {
    slug: 'cabana-mirador-sierra',
    name: 'Cabaña Balcón de la Sierra',
    zone: 'plaza-alta',
    description: 'Cabaña alpina con basamento de granito y tejado de pizarra cerca del barranco de la futura mina.',
    humorTag: 'Con la chimenea a tope mientras los mineros pican piedra abajo.',
    category: 'Vivienda',
    basePrice: 72000,
    baseIncomePerHour: 58,
    prestigeReward: 130,
    unlockLevel: 2,
    mapX: 665,
    mapY: -370,
    width: 76,
    height: 60,
    imageKey: 'castle',
  },
  {
    slug: 'refugio-cumbre-mina',
    name: 'Refugio del Sendero Minero',
    zone: 'los-larios',
    description: 'Refugio de alta montaña en la cresta noreste de la sierra, punto de descanso con lumbre y leñera para escaladores.',
    humorTag: 'Un caldo caliente aquí arriba vale su peso en esmeraldas.',
    category: 'Refugio',
    basePrice: 76000,
    baseIncomePerHour: 61,
    prestigeReward: 205,
    unlockLevel: 3,
    mapX: 1265,
    mapY: -210,
    width: 82,
    height: 64,
    imageKey: 'castle',
  },
  // ---- JEREZ DE LA FRONTERA (32 edificios privados/residenciales/oficinas comprables · mín. 100.000) ----
  {
    slug: 'jerez-edificio-chicle',
    name: 'Edificio del Chicle',
    zone: 'zona-natural',
    description: 'Mítica torre de 14 plantas en el perfil oeste de Jerez, punto de referencia inconfundible desde toda la campiña.',
    humorTag: 'Más conocido en Jerez que el fino en rama.',
    category: 'Oficinas',
    basePrice: 680000,
    baseIncomePerHour: 544,
    prestigeReward: 1250,
    unlockLevel: 4,
    mapX: -3195,
    mapY: 825,
    width: 120,
    height: 135,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-edificio-mopu',
    name: 'Edificio del MOPU',
    zone: 'zona-natural',
    description: 'Emblemático rascacielos de oficinas de 13 plantas en la corona norte de la ciudad con amplias fachadas acristaladas.',
    humorTag: 'Aquí caben más despachos que expedientes en el juzgado.',
    category: 'Oficinas',
    basePrice: 620000,
    baseIncomePerHour: 496,
    prestigeReward: 1120,
    unlockLevel: 4,
    mapX: -2800,
    mapY: 300,
    width: 145,
    height: 115,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-edificio-federico-mayo',
    name: 'Edificio Federico Mayo',
    zone: 'zona-natural',
    description: 'Gran bloque de oficinas de 12 plantas en el bulevar sur inspirado en una de las barriadas con más solera de Jerez.',
    humorTag: 'Solera pura y ascensores que nunca paran.',
    category: 'Oficinas',
    basePrice: 480000,
    baseIncomePerHour: 384,
    prestigeReward: 880,
    unlockLevel: 3,
    mapX: -2945,
    mapY: 1655,
    width: 135,
    height: 110,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-torre-el-almendral',
    name: 'Torre El Almendral',
    zone: 'zona-natural',
    description: 'Imponente torre de oficinas de 10 plantas en el eje central del bulevar sur, con excelentes vistas a toda la avenida.',
    humorTag: 'La envidia de cualquier promotora de la zona.',
    category: 'Oficinas',
    basePrice: 430000,
    baseIncomePerHour: 344,
    prestigeReward: 790,
    unlockLevel: 3,
    mapX: -2240,
    mapY: 1655,
    width: 155,
    height: 120,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-bloque-picaduenas',
    name: 'Edificio Picadueñas',
    zone: 'zona-natural',
    description: 'Residencial moderno de 12 plantas en el oeste de la ciudad, homenaje a la histórica barriada de Picadueñas.',
    humorTag: 'Vistas despejadas desde el último piso.',
    category: 'Vivienda',
    basePrice: 410000,
    baseIncomePerHour: 328,
    prestigeReward: 740,
    unlockLevel: 3,
    mapX: -3195,
    mapY: 1335,
    width: 120,
    height: 130,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-torre-altillo',
    name: 'Edificio El Altillo',
    zone: 'zona-natural',
    description: 'Moderna torre residencial de 11 plantas en la zona alta de Jerez con amplios balcones y acabados señoriales.',
    humorTag: 'Señorío del Altillo con aire acondicionado.',
    category: 'Vivienda',
    basePrice: 380000,
    baseIncomePerHour: 304,
    prestigeReward: 690,
    unlockLevel: 3,
    mapX: -3020,
    mapY: 310,
    width: 130,
    height: 110,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-torre-pozoalbero',
    name: 'Torre Pozoalbero',
    zone: 'zona-natural',
    description: 'Torre moderna de 10 plantas junto al acceso norte central, muy demandada por su proximidad a Área Sur.',
    humorTag: 'Al lado de las compras y sin buscar aparcamiento.',
    category: 'Vivienda',
    basePrice: 350000,
    baseIncomePerHour: 280,
    prestigeReward: 640,
    unlockLevel: 3,
    mapX: -1810,
    mapY: 305,
    width: 135,
    height: 110,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-bloque-icovesa',
    name: 'Bloque de Icovesa',
    zone: 'zona-natural',
    description: 'Famoso bloque residencial de 11 plantas que rinde tributo a la popular barriada de Icovesa.',
    humorTag: 'Vecinos de toda la vida y ambiente inmejorable.',
    category: 'Vivienda',
    basePrice: 340000,
    baseIncomePerHour: 272,
    prestigeReward: 620,
    unlockLevel: 3,
    mapX: -3195,
    mapY: 620,
    width: 120,
    height: 140,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-torre-torresblancas',
    name: 'Torre Torresblancas',
    zone: 'zona-natural',
    description: 'Edificio residencial de 10 plantas con bajos comerciales en la esquina suroeste de la avenida.',
    humorTag: 'Diez plantas llenas de vida desde el amanecer.',
    category: 'Vivienda',
    basePrice: 320000,
    baseIncomePerHour: 256,
    prestigeReward: 590,
    unlockLevel: 3,
    mapX: -3155,
    mapY: 1655,
    width: 130,
    height: 110,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-torre-la-plata',
    name: 'Torre de La Plata',
    zone: 'zona-natural',
    description: 'Bloque de 10 plantas con amplias terrazas en homenaje a la conocida barriada de La Plata.',
    humorTag: 'De plata solo tiene el nombre, ¡lo que produce es oro!',
    category: 'Vivienda',
    basePrice: 310000,
    baseIncomePerHour: 248,
    prestigeReward: 570,
    unlockLevel: 3,
    mapX: -3195,
    mapY: 1135,
    width: 120,
    height: 140,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-residencial-las-torres',
    name: 'Residencial Las Torres',
    zone: 'zona-natural',
    description: 'Residencial de 9 plantas con locales comerciales a pie de calle en el bulevar sur.',
    humorTag: 'Buen portal, mejor ubicación y rentas constantes.',
    category: 'Vivienda',
    basePrice: 295000,
    baseIncomePerHour: 236,
    prestigeReward: 540,
    unlockLevel: 2,
    mapX: -2005,
    mapY: 1655,
    width: 145,
    height: 120,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-bloque-santo-tomas',
    name: 'Edificio Santo Tomás de Aquino',
    zone: 'zona-natural',
    description: 'Edificio moderno de 9 plantas con comercios en planta baja, dedicado a una de las barriadas clásicas de Jerez.',
    humorTag: 'Estudiar o invertir aquí siempre sale a cuenta.',
    category: 'Vivienda',
    basePrice: 285000,
    baseIncomePerHour: 228,
    prestigeReward: 520,
    unlockLevel: 2,
    mapX: -2725,
    mapY: 1655,
    width: 135,
    height: 105,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-residencial-las-delicias',
    name: 'Residencial Las Delicias',
    zone: 'zona-natural',
    description: 'Edificio de 8 plantas con comercios orientados al sur en la avenida principal de entrada desde el túnel.',
    humorTag: 'Una delicia cobrar alquiler aquí cada hora.',
    category: 'Vivienda',
    basePrice: 270000,
    baseIncomePerHour: 216,
    prestigeReward: 495,
    unlockLevel: 2,
    mapX: -1400,
    mapY: 1320,
    width: 110,
    height: 130,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-bloque-vallesequillo',
    name: 'Edificio Vallesequillo',
    zone: 'zona-natural',
    description: 'Bloque moderno de 8 plantas con escaparates comerciales junto al paseo sur de Jerez.',
    humorTag: 'Siempre hay cola en los bajos de este bloque.',
    category: 'Vivienda',
    basePrice: 265000,
    baseIncomePerHour: 212,
    prestigeReward: 485,
    unlockLevel: 2,
    mapX: -2475,
    mapY: 1655,
    width: 145,
    height: 120,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-residencial-montealto',
    name: 'Residencial Montealto',
    zone: 'zona-natural',
    description: 'Elegante bloque residencial de 8 plantas en el sector noreste de la ciudad.',
    humorTag: 'Zona alta, tranquila y con alquileres firmes.',
    category: 'Vivienda',
    basePrice: 260000,
    baseIncomePerHour: 208,
    prestigeReward: 475,
    unlockLevel: 2,
    mapX: -1560,
    mapY: 305,
    width: 130,
    height: 110,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-oficinas-la-granja',
    name: 'Oficinas La Granja',
    zone: 'zona-natural',
    description: 'Edificio de oficinas de 6 plantas ubicado justo frente al acceso este de la ciudad, junto a la gasolinera.',
    humorTag: 'El primero que ven los visitantes al llegar de Alcalá.',
    category: 'Oficinas',
    basePrice: 240000,
    baseIncomePerHour: 192,
    prestigeReward: 440,
    unlockLevel: 2,
    mapX: -1400,
    mapY: 815,
    width: 110,
    height: 115,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-edificio-guadalcacin',
    name: 'Edificio Guadalcacín',
    zone: 'zona-natural',
    description: 'Amplio residencial de 7 plantas con comercios activos en el sector sureste.',
    humorTag: 'Lleva el nombre de la pedanía más grande con orgullo.',
    category: 'Vivienda',
    basePrice: 235000,
    baseIncomePerHour: 188,
    prestigeReward: 430,
    unlockLevel: 2,
    mapX: -1750,
    mapY: 1655,
    width: 150,
    height: 120,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-bloque-el-peliron',
    name: 'Edificio El Pelirón',
    zone: 'zona-natural',
    description: 'Bloque de 7 plantas con locales en planta baja en el bulevar este, inspirado en el barrio de El Pelirón.',
    humorTag: 'A dos pasos del parque y del estadio.',
    category: 'Vivienda',
    basePrice: 230000,
    baseIncomePerHour: 184,
    prestigeReward: 420,
    unlockLevel: 2,
    mapX: -1400,
    mapY: 1130,
    width: 110,
    height: 120,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-oficinas-princijerez',
    name: 'Edificio Princijerez',
    zone: 'zona-natural',
    description: 'Edificio corporativo de 6 plantas junto al área comercial del oeste, inspirado en Princijerez.',
    humorTag: 'Aquí cierran tratos antes de tomarse una copa.',
    category: 'Oficinas',
    basePrice: 225000,
    baseIncomePerHour: 180,
    prestigeReward: 410,
    unlockLevel: 2,
    mapX: -2745,
    mapY: 1345,
    width: 120,
    height: 110,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-edificio-chapin',
    name: 'Edificio Chapín',
    zone: 'zona-natural',
    description: 'Edificio moderno de 7 plantas con comercios en el acceso noreste de Jerez, junto al supermercado.',
    humorTag: 'Cerca de todo y con un ambiente de primera.',
    category: 'Vivienda',
    basePrice: 220000,
    baseIncomePerHour: 176,
    prestigeReward: 400,
    unlockLevel: 2,
    mapX: -1400,
    mapY: 620,
    width: 110,
    height: 135,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-bloque-la-marquesa',
    name: 'Edificio La Marquesa',
    zone: 'zona-natural',
    description: 'Residencial de 7 plantas con bajo comercial en el barrio oeste de Jerez.',
    humorTag: 'Nombre noble y beneficios muy terrenales.',
    category: 'Vivienda',
    basePrice: 215000,
    baseIncomePerHour: 172,
    prestigeReward: 390,
    unlockLevel: 2,
    mapX: -2895,
    mapY: 1345,
    width: 130,
    height: 110,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-edificio-el-retiro',
    name: 'Edificio El Retiro',
    zone: 'zona-natural',
    description: 'Inmueble histórico de 5 plantas muy bien conservado a pocos metros de la Plaza del Arenal.',
    humorTag: 'De retiro tiene poco, ¡trabaja 24 horas al día!',
    category: 'Vivienda',
    basePrice: 210000,
    baseIncomePerHour: 168,
    prestigeReward: 380,
    unlockLevel: 2,
    mapX: -2355,
    mapY: 1325,
    width: 125,
    height: 115,
    imageKey: 'coracha',
  },
  {
    slug: 'jerez-casa-barriada-espana',
    name: 'Edificio Barriada España',
    zone: 'zona-natural',
    description: 'Finca andaluza de 5 plantas con balcones de forja y local comercial en planta baja.',
    humorTag: 'Una de las direcciones con más carácter de Jerez.',
    category: 'Vivienda',
    basePrice: 195000,
    baseIncomePerHour: 156,
    prestigeReward: 355,
    unlockLevel: 2,
    mapX: -2120,
    mapY: 1320,
    width: 130,
    height: 115,
    imageKey: 'coracha',
  },
  {
    slug: 'jerez-casa-calle-larga',
    name: 'Edificio Calle Larga',
    zone: 'zona-natural',
    description: 'Edificio clásico de 4 plantas con escaparate comercial junto a El Gallo Azul y el corazón del centro.',
    humorTag: 'El metro cuadrado más codiciado del centro.',
    category: 'Comercio',
    basePrice: 180000,
    baseIncomePerHour: 144,
    prestigeReward: 330,
    unlockLevel: 2,
    mapX: -2115,
    mapY: 600,
    width: 125,
    height: 115,
    imageKey: 'coracha',
  },
  {
    slug: 'jerez-edificio-santo-domingo',
    name: 'Edificio Santo Domingo',
    zone: 'zona-natural',
    description: 'Edificio tradicional de 4 plantas con bajos comerciales en la zona comercial del centro histórico.',
    humorTag: 'Sol, toldos a rayas y clientes todo el año.',
    category: 'Comercio',
    basePrice: 175000,
    baseIncomePerHour: 140,
    prestigeReward: 320,
    unlockLevel: 2,
    mapX: -1980,
    mapY: 600,
    width: 115,
    height: 115,
    imageKey: 'coracha',
  },
  {
    slug: 'jerez-bloque-la-asuncion',
    name: 'Edificio La Asunción',
    zone: 'zona-natural',
    description: 'Bloque de 6 plantas con comercio en planta baja en homenaje a la popular barriada de La Asunción.',
    humorTag: 'Gente buena y negocio seguro.',
    category: 'Vivienda',
    basePrice: 175000,
    baseIncomePerHour: 140,
    prestigeReward: 320,
    unlockLevel: 2,
    mapX: -2895,
    mapY: 1110,
    width: 130,
    height: 110,
    imageKey: 'alameda',
  },
  {
    slug: 'jerez-edificio-la-constancia',
    name: 'Edificio La Constancia',
    zone: 'zona-natural',
    description: 'Inmueble clásico de 4 plantas con comercio a pie de calle, dedicado a la histórica barriada de La Constancia.',
    humorTag: 'Con constancia se levanta cualquier imperio.',
    category: 'Vivienda',
    basePrice: 160000,
    baseIncomePerHour: 128,
    prestigeReward: 295,
    unlockLevel: 1,
    mapX: -2505,
    mapY: 1325,
    width: 125,
    height: 115,
    imageKey: 'coracha',
  },
  {
    slug: 'jerez-casa-la-vid',
    name: 'Edificio de La Vid',
    zone: 'zona-natural',
    description: 'Edificio tradicional de 4 plantas con comercio en planta baja en honor a la barriada de La Vid.',
    humorTag: 'Entre tapas y copas de vino no falla nunca.',
    category: 'Vivienda',
    basePrice: 150000,
    baseIncomePerHour: 120,
    prestigeReward: 275,
    unlockLevel: 1,
    mapX: -1975,
    mapY: 1320,
    width: 120,
    height: 115,
    imageKey: 'coracha',
  },
  {
    slug: 'jerez-palacete-san-telmo',
    name: 'Edificio San Telmo',
    zone: 'zona-natural',
    description: 'Finca andaluza de 4 plantas con balcones soleados mirando hacia el Arenal.',
    humorTag: 'Ubicación de lujo justo al lado del corazón de Jerez.',
    category: 'Vivienda',
    basePrice: 145000,
    baseIncomePerHour: 116,
    prestigeReward: 265,
    unlockLevel: 1,
    mapX: -2505,
    mapY: 1075,
    width: 100,
    height: 120,
    imageKey: 'coracha',
  },
  {
    slug: 'jerez-casa-san-benito',
    name: 'Edificio San Benito',
    zone: 'zona-natural',
    description: 'Edificio clásico de 5 plantas con bajo comercial en la barriada de San Benito.',
    humorTag: 'Tranquilo de día y con mucho ambiente al atardecer.',
    category: 'Vivienda',
    basePrice: 140000,
    baseIncomePerHour: 112,
    prestigeReward: 255,
    unlockLevel: 1,
    mapX: -2745,
    mapY: 1110,
    width: 120,
    height: 110,
    imageKey: 'coracha',
  },
  {
    slug: 'jerez-casa-los-naranjos',
    name: 'Casa de Los Naranjos',
    zone: 'zona-natural',
    description: 'Acogedor edificio histórico de 4 plantas con local comercial junto a la Plaza del Arenal.',
    humorTag: 'Aroma a azahar y alquiler puntual cada hora.',
    category: 'Comercio',
    basePrice: 125000,
    baseIncomePerHour: 100,
    prestigeReward: 230,
    unlockLevel: 1,
    mapX: -1965,
    mapY: 1075,
    width: 95,
    height: 115,
    imageKey: 'coracha',
  },
  {
    slug: 'jerez-casa-la-pita',
    name: 'Edificio de La Pita',
    zone: 'zona-natural',
    description: 'Edificio tradicional de 6 plantas con comercio en el extremo sureste de Jerez, ideal como primera inversión en la ciudad.',
    humorTag: 'La puerta de entrada al imperio inmobiliario jerezano.',
    category: 'Vivienda',
    basePrice: 100000,
    baseIncomePerHour: 80,
    prestigeReward: 190,
    unlockLevel: 1,
    mapX: -1510,
    mapY: 1655,
    width: 125,
    height: 120,
    imageKey: 'coracha',
  },
  ...LIVESTOCK_PARCELS.map((p) => ({
    slug: p.slug,
    name: p.name,
    zone: 'ganaderia' as ZoneId,
    description:
      'Explotación agroganadera completa con establos, gallinero, porqueriza, aprisco, silo, maquinaria agrícola 3D y acceso directo al Paseo Ganadero para producir y vender a Mercadona.',
    humorTag: 'Pienso fresco, agua limpia y tractor listo antes del amanecer.',
    category: 'Explotación Ganadera',
    basePrice: p.basePrice,
    baseIncomePerHour: p.baseIncomePerHour,
    prestigeReward: p.prestigeReward,
    unlockLevel: 1,
    mapX: p.mapX,
    mapY: p.mapY,
    width: p.width,
    height: p.height,
    imageKey: 'domingo',
  })),
];

// Modest passive-income items requested by the user ("que den ingresos de ese dinero falso de forma pasiva, pero que no de tanto")
export const SEED_PASSIVE_ITEMS = [
  {
    slug: 'maceta-geranios',
    name: 'Maceta de geranios',
    description: 'Adorna tu ventana y los turistas dejan alguna propinilla simbólica para hacerle foto.',
    humorTag: 'Poquito a poco, pero qué bonito queda el balcón.',
    category: 'hogar',
    price: 350,
    incomePerHour: 1,
    maxOwned: 5,
    prestigeBonus: 4,
    iconName: 'flower',
    unlockLevel: 1,
  },
  {
    slug: 'botijo-salada',
    name: 'Botijo de la Salada',
    description: 'Fresquito todo el día. Alivia a los senderistas que suben por La Coracha.',
    humorTag: 'Tecnología punta andaluza sin enchufe.',
    category: 'campo',
    price: 600,
    incomePerHour: 2,
    maxOwned: 4,
    prestigeBonus: 6,
    iconName: 'droplet',
    unlockLevel: 1,
  },
  {
    slug: 'lata-aceitunas',
    name: 'Bote de aceitunas aliñás',
    description: 'Receta secreta de la sierra que siempre saca unas monedas extras en la barra.',
    humorTag: 'Con su hinojo, ajo y mucha paciencia.',
    category: 'bar',
    price: 900,
    incomePerHour: 2,
    maxOwned: 4,
    prestigeBonus: 8,
    iconName: 'utensils',
    unlockLevel: 1,
  },
  {
    slug: 'radio-del-bar',
    name: 'Radio clásica del bar',
    description: 'Anima la mañana en la plaza y mantiene a los parroquianos pidiendo otro café.',
    humorTag: 'Carnaval de Cádiz y noticias del pueblo en bucle.',
    category: 'bar',
    price: 1400,
    incomePerHour: 3,
    maxOwned: 3,
    prestigeBonus: 10,
    iconName: 'radio',
    unlockLevel: 1,
  },
  {
    slug: 'cesta-setas',
    name: 'Cesta de setas del parque',
    description: 'Recolección tranquila de temporada por los senderos de Los Alcornocales.',
    humorTag: 'Solo si sabes cuáles se comen, campeón.',
    category: 'campo',
    price: 1850,
    incomePerHour: 4,
    maxOwned: 3,
    prestigeBonus: 14,
    iconName: 'leaf',
    unlockLevel: 1,
  },
  {
    slug: 'mesa-domino',
    name: 'Mesa de dominó portátil',
    description: 'Una mesita en la sombra con sus fichas bien sonadas y bote de pipas.',
    humorTag: 'Cierre de doble seis garantizado.',
    category: 'calle',
    price: 2600,
    incomePerHour: 5,
    maxOwned: 3,
    prestigeBonus: 18,
    iconName: 'grid',
    unlockLevel: 2,
  },
  {
    slug: 'bicicleta-reparto',
    name: 'Bicicleta de reparto',
    description: 'Sube y baja encargos por las callejuelas estrechas del casco histórico.',
    humorTag: 'Con buenos frenos, que la cuesta es seria.',
    category: 'calle',
    price: 3800,
    incomePerHour: 7,
    maxOwned: 2,
    prestigeBonus: 24,
    iconName: 'bike',
    unlockLevel: 2,
  },
  {
    slug: 'carretilla-corcho',
    name: 'Carretilla de corcho',
    description: 'Pequeñas sacas de corcho de la zona natural vendidas al por menor.',
    humorTag: 'Renta honrada, sin hacerse rico en cinco minutos.',
    category: 'campo',
    price: 5400,
    incomePerHour: 9,
    maxOwned: 2,
    prestigeBonus: 32,
    iconName: 'package',
    unlockLevel: 2,
  },
  {
    slug: 'maquina-bolas',
    name: 'Máquina de bolas de la esquina',
    description: 'Suelta muñequitos de goma y recoge monedas de una en una todo el día.',
    humorTag: 'Nunca fallan las risas de los chiquillos.',
    category: 'calle',
    price: 7200,
    incomePerHour: 12,
    maxOwned: 2,
    prestigeBonus: 40,
    iconName: 'circle-dot',
    unlockLevel: 3,
  },
  {
    slug: 'cartel-vintage-plaza',
    name: 'Placa vintage de la Plaza Alta',
    description: 'Objeto de colección gazuleño que aporta prestigio y una pequeña renta cultural.',
    humorTag: 'Pocos tienen una original en casa.',
    category: 'coleccion',
    price: 11500,
    incomePerHour: 16,
    maxOwned: 1,
    prestigeBonus: 75,
    iconName: 'award',
    unlockLevel: 4,
  },
].map((item) => ({
  ...item,
  incomePerHour: item.incomePerHour * PASSIVE_INCOME_MULTIPLIER,
}));

export const SEED_SHOP_ITEMS = [
  {
    slug: 'gorra-feria',
    name: 'Gorra de Feria',
    description: 'Gorra clásica bordada para pasear con porte por la Alameda.',
    category: 'ropa',
    price: 450,
    effectType: 'hat',
    effectValue: 'gorra',
    iconName: 'sun',
    clanSlug: null,
    color: '#C2522C',
  },
  {
    slug: 'sombrero-cordobes',
    name: 'Sombrero de ala ancha',
    description: 'Elegancia andaluza de la buena para dominar la Plaza Alta.',
    category: 'ropa',
    price: 1200,
    effectType: 'hat',
    effectValue: 'sombrero',
    iconName: 'crown',
    clanSlug: null,
    color: '#241E1A',
  },
  {
    slug: 'gafas-levante',
    name: 'Gafas de sol anti-levante',
    description: 'Imprescindibles cuando pega el sol gaditano a las tres de la tarde.',
    category: 'ropa',
    price: 650,
    effectType: 'accessory',
    effectValue: 'gafas',
    iconName: 'glasses',
    clanSlug: null,
    color: '#1E4E79',
  },
  {
    slug: 'camiseta-lagarti',
    name: 'Camiseta Clan de los Corzos',
    description: 'Uniforme azul marino inspirado en los senderos y corzos de Los Alcornocales.',
    category: 'clan',
    price: 800,
    effectType: 'shirt',
    effectValue: '#1E4E79',
    iconName: 'shirt',
    clanSlug: 'lagarti',
    color: '#1E4E79',
  },
  {
    slug: 'camiseta-zapatones',
    name: 'Camiseta Clan del Águila Imperial',
    description: 'Verde sierra alcalaíno en honor al águila imperial de las cumbres.',
    category: 'clan',
    price: 800,
    effectType: 'shirt',
    effectValue: '#3F5A36',
    iconName: 'shirt',
    clanSlug: 'zapatones',
    color: '#3F5A36',
  },
  {
    slug: 'camiseta-sin-miedo',
    name: 'Camiseta Clan del Buitre Leonado',
    description: 'Rojo intenso de los tajos del Picacho para representar a tu clan por todo el pueblo.',
    category: 'clan',
    price: 800,
    effectType: 'shirt',
    effectValue: '#9B1C1C',
    iconName: 'shirt',
    clanSlug: 'sin-miedo',
    color: '#9B1C1C',
  },
  {
    slug: 'caja-fuerte-ampliada',
    name: 'Caja fuerte ampliada (+12h)',
    description: 'Aumenta en +12 horas el límite de acumulación de ingresos pasivos.',
    category: 'economia',
    price: 3500,
    effectType: 'income_cap',
    effectValue: '12',
    iconName: 'vault',
    clanSlug: null,
    color: '#B88414',
  },
  {
    slug: 'asesoria-alameda',
    name: 'Asesoría de la Alameda (+8%)',
    description: 'Mejora de forma permanente tus ingresos pasivos de negocios en un 8%.',
    category: 'economia',
    price: 6500,
    effectType: 'income_mult',
    effectValue: '8',
    iconName: 'trending-up',
    clanSlug: null,
    color: '#3F5A36',
  },
  {
    slug: 'agenda-misiones',
    name: 'Agenda de encargos (+15%)',
    description: 'Aumenta en un 15% la recompensa de GazulCoins al reclamar misiones.',
    category: 'economia',
    price: 5200,
    effectType: 'mission_bonus',
    effectValue: '15',
    iconName: 'clipboard-check',
    clanSlug: null,
    color: '#2B6CB0',
  },
  {
    slug: 'estandarte-dorado',
    name: 'Estandarte dorado de inversión',
    description: 'Aporta +500 GZC al fondo pasivo de tu clan (cuenta en el límite diario de 10.000 GZC).',
    category: 'clan',
    price: 500,
    effectType: 'clan_restore',
    effectValue: '500',
    iconName: 'flag',
    clanSlug: null,
    color: '#B88414',
  },
  {
    slug: 'arma-pistola',
    name: 'Pistola de chispa gazuleña',
    description: 'Arma ligera de cañón corto para defensa personal en la plaza.',
    category: 'armas',
    price: 1500,
    effectType: 'weapon',
    effectValue: 'pistola',
    iconName: 'crosshair',
    clanSlug: null,
    color: '#C2522C',
  },
  {
    slug: 'arma-escopeta',
    name: 'Escopeta de caza serrana',
    description: 'Dispersión letal de perdigones a corta distancia. Ideal para los callejones.',
    category: 'armas',
    price: 4500,
    effectType: 'weapon',
    effectValue: 'escopeta',
    iconName: 'crosshair',
    clanSlug: null,
    color: '#9B1C1C',
  },
  {
    slug: 'arma-fusil',
    name: 'Fusil táctico del pueblo',
    description: 'Gran alcance y precisión milimétrica para abatir objetivos desde lejos.',
    category: 'armas',
    price: 9800,
    effectType: 'weapon',
    effectValue: 'fusil',
    iconName: 'crosshair',
    clanSlug: null,
    color: '#1E4E79',
  },
  {
    slug: 'arma-bazoca',
    name: 'Lanzacohetes de feria',
    description: 'Explosión masiva de área. Destruye cualquier amenaza al instante.',
    category: 'armas',
    price: 25000,
    effectType: 'weapon',
    effectValue: 'bazoca',
    iconName: 'crosshair',
    clanSlug: null,
    color: '#D97706',
  },
  {
    slug: 'municion-pack',
    name: 'Caja grande de munición (x100)',
    description: 'Recarga 100 balas y cartuchos para seguir patrullando las calles.',
    category: 'armas',
    price: 350,
    effectType: 'ammo',
    effectValue: '100',
    iconName: 'crosshair',
    clanSlug: null,
    color: '#3F5A36',
  },
  // Boutique Cristal — Gran catálogo de ropa, atuendos y cosméticos (+1 GZC/h simbólico)
  {
    slug: 'boutique-outfit-streetwear',
    name: 'Sudadera Oversize Urbana',
    description: 'Corte amplio de sastrería urbana con bolsillo canguro y capucha estructurada.',
    category: 'boutique',
    price: 1450,
    effectType: 'outfit',
    effectValue: 'streetwear',
    iconName: 'shirt',
    clanSlug: null,
    color: '#2563EB',
  },
  {
    slug: 'boutique-outfit-traje',
    name: 'Traje Sastre Alameda',
    description: 'Americana entallada con solapas finas, camisa blanca y corbata de seda.',
    category: 'boutique',
    price: 3400,
    effectType: 'outfit',
    effectValue: 'traje',
    iconName: 'crown',
    clanSlug: null,
    color: '#0F172A',
  },
  {
    slug: 'boutique-outfit-gabardina',
    name: 'Gabardina Clásica Arena',
    description: 'Abrigo largo cruzado con solapa y cinturón a juego para tardes de levante.',
    category: 'boutique',
    price: 2650,
    effectType: 'outfit',
    effectValue: 'gabardina',
    iconName: 'shirt',
    clanSlug: null,
    color: '#D6C3A5',
  },
  {
    slug: 'boutique-outfit-chandal',
    name: 'Chándal Deportivo Bandas',
    description: 'Conjunto técnico con franjas laterales en mangas y pantalón.',
    category: 'boutique',
    price: 1250,
    effectType: 'outfit',
    effectValue: 'chandal',
    iconName: 'shirt',
    clanSlug: null,
    color: '#10B981',
  },
  {
    slug: 'boutique-outfit-chaleco',
    name: 'Chaleco Acolchado Sierra',
    description: 'Chaleco de entretiempo con cremallera central y cuello alto acolchado.',
    category: 'boutique',
    price: 1600,
    effectType: 'outfit',
    effectValue: 'chaleco',
    iconName: 'shirt',
    clanSlug: null,
    color: '#B45309',
  },
  {
    slug: 'boutique-shirt-lino-blanco',
    name: 'Camisa Lino Blanco',
    description: 'Tejido fresco transpirable de lino puro en blanco níveo.',
    category: 'boutique',
    price: 420,
    effectType: 'shirt',
    effectValue: '#F8FAFC',
    iconName: 'shirt',
    clanSlug: null,
    color: '#F8FAFC',
  },
  {
    slug: 'boutique-shirt-negro-noche',
    name: 'Camiseta Negro Noche',
    description: 'Algodón peinado de alto gramaje en negro azabache.',
    category: 'boutique',
    price: 480,
    effectType: 'shirt',
    effectValue: '#18181B',
    iconName: 'shirt',
    clanSlug: null,
    color: '#18181B',
  },
  {
    slug: 'boutique-shirt-azul-cobalto',
    name: 'Polo Azul Cobalto',
    description: 'Punto piqué elegante en azul cobalto intenso.',
    category: 'boutique',
    price: 520,
    effectType: 'shirt',
    effectValue: '#1D4ED8',
    iconName: 'shirt',
    clanSlug: null,
    color: '#1D4ED8',
  },
  {
    slug: 'boutique-shirt-burdeos',
    name: 'Suéter Burdeos Vino',
    description: 'Punto fino en tono granate cálido de temporada.',
    category: 'boutique',
    price: 640,
    effectType: 'shirt',
    effectValue: '#881337',
    iconName: 'shirt',
    clanSlug: null,
    color: '#881337',
  },
  {
    slug: 'boutique-shirt-terracota',
    name: 'Sobrecamisa Terracota',
    description: 'Tono teja andaluz con textura mate de algodón.',
    category: 'boutique',
    price: 780,
    effectType: 'shirt',
    effectValue: '#C2410C',
    iconName: 'shirt',
    clanSlug: null,
    color: '#C2410C',
  },
  {
    slug: 'boutique-shirt-verde-bosque',
    name: 'Camisa Verde Pinar',
    description: 'Inspirada en los alcornocales y pinares del sur.',
    category: 'boutique',
    price: 560,
    effectType: 'shirt',
    effectValue: '#14532D',
    iconName: 'shirt',
    clanSlug: null,
    color: '#14532D',
  },
  {
    slug: 'boutique-shirt-coral',
    name: 'Top Rosa Coral',
    description: 'Color vibrante para destacar en el paseo marítimo y la feria.',
    category: 'boutique',
    price: 590,
    effectType: 'shirt',
    effectValue: '#E11D48',
    iconName: 'shirt',
    clanSlug: null,
    color: '#E11D48',
  },
  {
    slug: 'boutique-shirt-mostaza',
    name: 'Jersey Mostaza Sol',
    description: 'Tono ocre luminoso perfecto para combinar con vaqueros.',
    category: 'boutique',
    price: 620,
    effectType: 'shirt',
    effectValue: '#CA8A04',
    iconName: 'shirt',
    clanSlug: null,
    color: '#CA8A04',
  },
  {
    slug: 'boutique-shirt-lavanda',
    name: 'Camisa Lavanda Suave',
    description: 'Acabado pastel violeta con caída ligera.',
    category: 'boutique',
    price: 680,
    effectType: 'shirt',
    effectValue: '#7C3AED',
    iconName: 'shirt',
    clanSlug: null,
    color: '#7C3AED',
  },
  {
    slug: 'boutique-shirt-turquesa',
    name: 'Sudadera Azul Cristal',
    description: 'Tono turquesa océano edición escaparate de cristal.',
    category: 'boutique',
    price: 740,
    effectType: 'shirt',
    effectValue: '#0891B2',
    iconName: 'shirt',
    clanSlug: null,
    color: '#0891B2',
  },
  {
    slug: 'boutique-pants-vaquero',
    name: 'Vaquero Azul Clásico',
    description: 'Denim recto de lavado medio, el básico imprescindible.',
    category: 'boutique',
    price: 490,
    effectType: 'pants',
    effectValue: '#1E3A5F',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#1E3A5F',
  },
  {
    slug: 'boutique-pants-chino-arena',
    name: 'Pantalón Chino Arena',
    description: 'Gabardina beige clara de corte limpio y elegante.',
    category: 'boutique',
    price: 550,
    effectType: 'pants',
    effectValue: '#C2A878',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#C2A878',
  },
  {
    slug: 'boutique-pants-negro-sastre',
    name: 'Pantalón Negro Sastre',
    description: 'Corte recto negro antracita que combina con cualquier look.',
    category: 'boutique',
    price: 620,
    effectType: 'pants',
    effectValue: '#111827',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#111827',
  },
  {
    slug: 'boutique-pants-cargo-oliva',
    name: 'Cargo Verde Oliva',
    description: 'Tejido resistente utilitario en verde campaña.',
    category: 'boutique',
    price: 680,
    effectType: 'pants',
    effectValue: '#3F5A36',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#3F5A36',
  },
  {
    slug: 'boutique-pants-jogger-gris',
    name: 'Jogger Gris Humo',
    description: 'Pantalón cómodo urbano en gris grafito.',
    category: 'boutique',
    price: 540,
    effectType: 'pants',
    effectValue: '#475569',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#475569',
  },
  {
    slug: 'boutique-pants-burdeos',
    name: 'Pantalón Slim Burdeos',
    description: 'Edición especial color vino oscuro para looks de noche.',
    category: 'boutique',
    price: 720,
    effectType: 'pants',
    effectValue: '#581C2C',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#581C2C',
  },
  {
    slug: 'boutique-hat-gorra-blanca',
    name: 'Gorra Blanca Minimal',
    description: 'Gorra de visera curva en algodón blanco impoluto.',
    category: 'boutique',
    price: 480,
    effectType: 'hat',
    effectValue: 'gorra-blanca',
    iconName: 'sun',
    clanSlug: null,
    color: '#F8FAFC',
  },
  {
    slug: 'boutique-hat-gorra-negra',
    name: 'Gorra Negra Urbana',
    description: 'Diseño monocromo oscuro perfecto para cualquier conjunto.',
    category: 'boutique',
    price: 520,
    effectType: 'hat',
    effectValue: 'gorra-negra',
    iconName: 'sun',
    clanSlug: null,
    color: '#18181B',
  },
  {
    slug: 'boutique-hat-fedora',
    name: 'Fedora Panamá Crema',
    description: 'Sombrero claro de ala media con cinta marrón tabaco.',
    category: 'boutique',
    price: 1400,
    effectType: 'hat',
    effectValue: 'fedora',
    iconName: 'crown',
    clanSlug: null,
    color: '#EADBC8',
  },
  {
    slug: 'boutique-hat-boina',
    name: 'Boina Azul Marino',
    description: 'Toque artístico y refinado de sastrería europea.',
    category: 'boutique',
    price: 890,
    effectType: 'hat',
    effectValue: 'boina',
    iconName: 'crown',
    clanSlug: null,
    color: '#312E81',
  },
  {
    slug: 'boutique-hat-beanie',
    name: 'Gorro Beanie Punto',
    description: 'Gorro de lana suave en tono ámbar tostado.',
    category: 'boutique',
    price: 590,
    effectType: 'hat',
    effectValue: 'beanie',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#D97706',
  },
  {
    slug: 'boutique-hat-bandana',
    name: 'Bandana Roja Street',
    description: 'Pañuelo anudado en la frente de estilo urbano.',
    category: 'boutique',
    price: 420,
    effectType: 'hat',
    effectValue: 'bandana',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#DC2626',
  },
  {
    slug: 'boutique-hat-visera',
    name: 'Visera Club Deportivo',
    description: 'Visera ligera celeste para pasear por la playa y El Prado.',
    category: 'boutique',
    price: 510,
    effectType: 'hat',
    effectValue: 'visera',
    iconName: 'sun',
    clanSlug: null,
    color: '#0EA5E9',
  },
  {
    slug: 'boutique-hat-corona',
    name: 'Corona Dorada de Gala',
    description: 'Pieza de alta costura dorada con gemas engarzadas.',
    category: 'boutique',
    price: 4500,
    effectType: 'hat',
    effectValue: 'corona',
    iconName: 'crown',
    clanSlug: null,
    color: '#F59E0B',
  },
  {
    slug: 'boutique-acc-aviador',
    name: 'Gafas Aviador Plata',
    description: 'Montura metálica fina plateada con lentes ahumadas.',
    category: 'boutique',
    price: 850,
    effectType: 'accessory',
    effectValue: 'gafas-aviador',
    iconName: 'glasses',
    clanSlug: null,
    color: '#94A3B8',
  },
  {
    slug: 'boutique-acc-gafas-oro',
    name: 'Gafas Sol Marco Dorado',
    description: 'Cristales ámbar con patillas bañadas en oro.',
    category: 'boutique',
    price: 1350,
    effectType: 'accessory',
    effectValue: 'gafas-oro',
    iconName: 'glasses',
    clanSlug: null,
    color: '#EAB308',
  },
  {
    slug: 'boutique-acc-gafas-negro',
    name: 'Gafas Sol Negro Mate',
    description: 'Clásicas monturas negras atemporales.',
    category: 'boutique',
    price: 580,
    effectType: 'accessory',
    effectValue: 'gafas',
    iconName: 'glasses',
    clanSlug: null,
    color: '#0F172A',
  },
  {
    slug: 'boutique-acc-bufanda',
    name: 'Bufanda Burdeos Cachemir',
    description: 'Suave bufanda tejida alrededor del cuello con caída elegante.',
    category: 'boutique',
    price: 620,
    effectType: 'accessory',
    effectValue: 'bufanda',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#9F1239',
  },
  {
    slug: 'boutique-acc-mochila',
    name: 'Mochila Cuero Urbana',
    description: 'Mochila compacta en piel marrón con hebilla metálica.',
    category: 'boutique',
    price: 1150,
    effectType: 'accessory',
    effectValue: 'mochila',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#78350F',
  },
  {
    slug: 'boutique-acc-cadena',
    name: 'Cadena Oro Alcalá',
    description: 'Collar de eslabones dorados que brilla bajo el sol.',
    category: 'boutique',
    price: 2400,
    effectType: 'accessory',
    effectValue: 'cadena',
    iconName: 'crown',
    clanSlug: null,
    color: '#FACC15',
  },
  {
    slug: 'boutique-acc-auriculares',
    name: 'Auriculares Estudio Diadema',
    description: 'Cascos inalámbricos circumaurales para pasear escuchando la playlist.',
    category: 'boutique',
    price: 1550,
    effectType: 'accessory',
    effectValue: 'auriculares',
    iconName: 'sparkles',
    clanSlug: null,
    color: '#0F172A',
  },
];

export const SEED_MISSIONS = [
  {
    slug: 'visita-plaza-alta',
    title: 'Visita la Plaza Alta',
    description: 'Sube hasta la zona alta del mapa y contempla el Castillo de Alcalá.',
    period: 'daily',
    metric: 'visit_plaza_alta',
    target: 1,
    rewardGzc: 250,
    rewardPrestige: 35,
    rewardTitle: null,
  },
  {
    slug: 'gana-tres-juegos',
    title: 'Gana tres minijuegos',
    description: 'Pásate por el Salón de Juegos y consigue 3 victorias con GazulCoins.',
    period: 'daily',
    metric: 'win_games',
    target: 3,
    rewardGzc: 450,
    rewardPrestige: 50,
    rewardTitle: null,
  },
  {
    slug: 'recoge-renta-pasiva',
    title: 'Recoge tu renta pasiva',
    description: 'Cobra los ingresos generados por tus propiedades u objetos pasivos.',
    period: 'daily',
    metric: 'collect_income',
    target: 1,
    rewardGzc: 200,
    rewardPrestige: 25,
    rewardTitle: null,
  },
  {
    slug: 'compra-objeto-pasivo',
    title: 'Invierte en un objeto pasivo',
    description: 'Compra cualquier objeto pasivo en la tienda para sumar renta continua.',
    period: 'weekly',
    metric: 'buy_passive_item',
    target: 2,
    rewardGzc: 750,
    rewardPrestige: 90,
    rewardTitle: null,
  },
  {
    slug: 'compra-primer-negocio',
    title: 'Tu primer negocio en Alcalá',
    description: 'Adquiere una propiedad en el mapa para empezar tu imperio.',
    period: 'weekly',
    metric: 'buy_property',
    target: 1,
    rewardGzc: 1200,
    rewardPrestige: 140,
    rewardTitle: null,
  },
  {
    slug: 'participa-guerra-clanes',
    title: 'Inversión del clan',
    description: 'Aporta fondos a tu clan en la pestaña Clanes para subir su beneficio pasivo por hora.',
    period: 'weekly',
    metric: 'clan_invest',
    target: 1,
    rewardGzc: 1500,
    rewardPrestige: 180,
    rewardTitle: null,
  },
  {
    slug: 'reforma-propiedad',
    title: 'Maestro de reformas',
    description: 'Mejora una propiedad al menos una vez para aumentar su rentabilidad.',
    period: 'weekly',
    metric: 'upgrade_property',
    target: 1,
    rewardGzc: 1800,
    rewardPrestige: 220,
    rewardTitle: null,
  },
  {
    slug: 'el-dueno-del-pueblo',
    title: 'El dueño del pueblo',
    description: 'Objetivo legendario: consigue 10 propiedades y conviértete en leyenda.',
    period: 'legendary',
    metric: 'buy_property',
    target: 10,
    rewardGzc: 100000,
    rewardPrestige: 5000,
    rewardTitle: 'Leyenda del pueblo',
  },
  {
    slug: 'magnate-alcalaino',
    title: 'Ruta de los 50.000 GZC',
    description: 'Acumula 50.000 GZC ganados en total en el servidor.',
    period: 'legendary',
    metric: 'earn_gzc',
    target: 50000,
    rewardGzc: 12000,
    rewardPrestige: 1200,
    rewardTitle: 'Magnate',
  },
];

export const SEED_EVENTS = [
  {
    slug: 'semana-alcornocales',
    name: 'Semana de los Alcornocales',
    description: 'Bonificación en recolección y objetos pasivos de la zona natural.',
    humorQuote: 'Con buen botijo y buenas ganas se recorre el parque entero.',
    zone: 'zona-natural',
    bonusType: 'passive_income',
    bonusPct: 20,
  },
  {
    slug: 'torneo-plaza-alta',
    name: 'Feria de la Alameda',
    description: 'Celebración alcalaína con impulso extra a la renta de objetos pasivos y colección del cofre.',
    humorQuote: 'Todos los clanes de Alcalá comparten sombra y beneficios en la Alameda.',
    zone: 'plaza-alta',
    bonusType: 'passive_income',
    bonusPct: 15,
  },
];

export const SEED_PREDICTIONS = [
  {
    title: '¿Qué clan de Alcalá reunirá más miembros esta semana?',
    options: ['Clan de los Corzos', 'Clan del Alcornoque', 'Clan del Buitre Leonado', 'Clan del Águila Imperial'],
    multiplierPct: 300,
  },
  {
    title: '¿Qué propiedad emblemática caerá primero esta temporada?',
    options: ['SAFA / Santa Clara', 'Ayuntamiento', 'Casa Diáñez', 'Cine Andalucía'],
    multiplierPct: 260,
  },
  {
    title: '¿Cuál será el negocio más mejorado del pueblo?',
    options: ['Confitería Fini', 'Mercado de Abastos', 'Bar pequeño', 'Cine Andalucía'],
    multiplierPct: 240,
  },
];

export const DEFAULT_GAME_CONFIG = {
  maxBet: 1000000,
  minBet: 1,
  inflationMultiplier: 1.0,
  rouletteZeroHouseEdge: true,
  dailyRewardBase: 300,
};

export const LANDMARKS = [
  { id: 'iglesia-san-jorge', name: 'Iglesia de San Jorge', zone: 'plaza-alta' as ZoneId, x: 540, y: 240, humor: 'Dona de 5 en 5 GZC para convertirte en devoto y sumar ingresos pasivos semanales.' },
  { id: 'casa-cabildo', name: 'Casa del Cabildo', zone: 'plaza-alta' as ZoneId, x: 350, y: 315, humor: 'Lugar histórico junto a la Plaza Alta.' },
  { id: 'puerta-villa', name: 'Puerta de la Villa', zone: 'casco-historico' as ZoneId, x: 560, y: 400, humor: 'Antigua entrada entre murallas blancas.' },
  { id: 'iglesia-victoria', name: 'Iglesia de la Victoria', zone: 'alameda' as ZoneId, x: 840, y: 690, humor: 'Dona de 5 en 5 GZC para convertirte en devoto y sumar ingresos pasivos semanales.' },
  { id: 'salon-juegos', name: 'Salón de Juegos de Alcalá', zone: 'alameda' as ZoneId, x: 1045, y: 540, humor: 'Todo con GazulCoins ficticios, ¡suerte y cabeza!' },
  { id: 'la-coracha', name: 'La Coracha', zone: 'zona-natural' as ZoneId, x: 385, y: 845, humor: 'Rutas, sombra y aire limpio de la sierra.' },
  { id: 'fuente-salada', name: 'Fuente de la Salada', zone: 'zona-natural' as ZoneId, x: 465, y: 920, humor: 'Agua fresca para seguir subiendo cuestas.' },
  { id: 'parque-felix', name: 'Parque Félix R. de la Fuente', zone: 'zona-natural' as ZoneId, x: 640, y: 900, humor: 'Punto de encuentro entre árboles y naturaleza.' },
  { id: 'mirador-alcornocales', name: 'Mirador Los Alcornocales', zone: 'zona-natural' as ZoneId, x: 250, y: 980, humor: 'Vistas espectaculares de la sierra de Cádiz.' },
  { id: 'cabana-caza', name: 'Cabaña de Caza del Pinar', zone: 'zona-natural' as ZoneId, x: 435, y: 1510, humor: 'Puesto de guardia forestal y reserva de caza del pinar.' },
  { id: 'concesionario', name: 'Concesionario de Alcalá', zone: 'plaza-alta' as ZoneId, x: 138, y: 185, humor: 'Cristaleras de lujo y motores rugiendo: desde un Citroën clásico hasta un Lamborghini.' },
  { id: 'autovia-a375', name: 'Carrera Online', zone: 'zona-natural' as ZoneId, x: 118, y: 970, humor: 'Asfalto a más de 200 km/h en solo o multijugador hasta 4 jugadores. Entrada oficial en la rotonda superior con tu coche propio.' },
  { id: 'mina-sierra', name: 'Mina de la Sierra', zone: 'plaza-alta' as ZoneId, x: 520, y: -495, humor: 'Cueva 3D compartida en primera persona. Pica piedra para encontrar bronce, hierro, plata, oro, esmeraldas, rubíes, diamantes y amatistas. Se reinicia cada día a las 10:00 h.' },
  { id: 'muelle-alta-mar', name: 'Muelle de Alta Mar', zone: 'zona-natural' as ZoneId, x: -292, y: 520, humor: 'Puerto náutico abierto en 3D: compra barcos, motos de agua o tablas, salta olas sobre el Atlántico y esquiva al tiburón compartido.' },
  { id: 'playa-sur', name: 'Playa del Sur & Club Surf', zone: 'zona-natural' as ZoneId, x: -165, y: 1280, humor: 'Arena dorada, chiringuito y rompiente del sur para coger olas en tabla de surf, moto de agua o embarcación propia.' },
  { id: 'pinar-profundo', name: 'Gran Pinar del Sur', zone: 'zona-natural' as ZoneId, x: 690, y: 1850, humor: 'Bosque profundo de pinos piñoneros, senderos naturales, puentes de madera y aire fresco al sur de Alcalá.' },
  { id: 'supermercado-mercadona', name: 'Supermercado Mercadona', zone: 'el-prado' as ZoneId, x: 935, y: 925, humor: 'Atiende la caja cada vez más rápido entre frutas, verduras y procesados, y atrapa a los ladrones antes de que salgan. Hasta 2.500 GZC al día.' },
  { id: 'boutique-cristal', name: 'Boutique Cristal · Moda Alcalá', zone: 'el-prado' as ZoneId, x: 1095, y: 925, humor: 'Grandes cristaleras llenas de maniquíes, conjuntos, sombreros, gafas y prendas exclusivas para personalizar tu personaje (+2 GZC/h simbólico).' },
  { id: 'playa-oeste', name: 'Playa Oeste', zone: 'zona-natural' as ZoneId, x: -910, y: 970, humor: 'Nueva orilla dorada al otro lado del mar. Llega conduciendo por el Túnel Submarino A-375.' },
  { id: 'llanura-oeste', name: 'Llanura Verde del Oeste', zone: 'zona-natural' as ZoneId, x: -1620, y: 970, humor: 'Gran expansión verde reservada para futuras ciudades, avenidas y barrios al otro lado de la bahía.' },
  { id: 'mercadona-agro', name: 'Mercadona Agro · Centro Logístico', zone: 'ganaderia' as ZoneId, x: MERCADONA_AGRO_DOCK.x, y: MERCADONA_AGRO_DOCK.y, humor: 'Muelle refrigerado del Paseo Ganadero donde vender leche, huevos, carne, lana, queso y abono de tus parcelas.' },
];

export const CONCESIONARIO_SPOT = { x: 138, y: 185 };
export const HIGHWAY_SPOT = { x: -85, y: 778 };
export const HIGHWAY_TUNNEL_SPOT = { x: 118, y: 970 };
export const MINE_SPOT = { x: 520, y: -495 } as const;
export const OCEAN_PIER_LAND = { x: -205, y: 520 } as const;
export const OCEAN_PIER_TIP = { x: -380, y: 520 } as const;
export const OCEAN_PIER_HALF_WIDTH = 16;
export const SOUTH_BEACH_CLUB_SPOT = { x: -165, y: 1280 } as const;
export const SHARK_HOME_POS = { x: -465, y: 520 } as const;
export const SOUTH_PINE_SPOT = { x: 690, y: 1850 } as const;
export const SUPERMARKET_SPOT = { x: 935, y: 925 } as const;
export const BOUTIQUE_SPOT = { x: 1095, y: 925 } as const;
export const MUSIC_VENUE_SPOT = { x: -1690, y: 652 } as const;
export const MUSIC_VENUE_RADIUS = 100;

export const PURCHASABLE_CABIN_SPOTS: {
  slug: string;
  kind: 'forest' | 'mountain';
  x: number;
  y: number;
}[] = [
  { slug: 'cabana-pinar-arroyo', kind: 'forest', x: 310, y: 1755 },
  { slug: 'cabana-pinar-musgo', kind: 'forest', x: 1025, y: 1620 },
  { slug: 'refugio-gran-pinar', kind: 'forest', x: 520, y: 2045 },
  { slug: 'cabana-sierra-pinar', kind: 'mountain', x: 255, y: -290 },
  { slug: 'cabana-mirador-sierra', kind: 'mountain', x: 665, y: -370 },
  { slug: 'refugio-cumbre-mina', kind: 'mountain', x: 1265, y: -210 },
];

export const WEST_BEACH_SPOT = { x: -910, y: 970 } as const;
export const WEST_PLAINS_SPOT = { x: -1620, y: 970 } as const;

export const UNDERSEA_TUNNEL = {
  y: 970,
  halfWidth: 42,
  clearHalfWidth: 34,
  eastApproachX: 118,
  eastRampStartX: 15,
  eastPortalX: -95,
  subseaEastX: -215,
  subseaWestX: -875,
  westPortalX: -1000,
  westRampEndX: -1110,
  westPlazaEndX: -1275,
  surfaceY: 0.49,
  subseaFloorY: -2.85,
  seabedTrenchY: -3.45,
} as const;

function tunnelSmoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getOceanShoreX(py: number): number {
  return -235 + Math.sin(py * 0.0045) * 26 + Math.cos(py * 0.011) * 14;
}

export function getWestOceanShoreX(py: number): number {
  return -790 + Math.sin(py * 0.0038 + 1.2) * 32 + Math.cos(py * 0.0095 - 0.7) * 16;
}

export function isPointInUnderseaTunnelX(px: number): boolean {
  return px <= UNDERSEA_TUNNEL.eastRampStartX && px >= UNDERSEA_TUNNEL.westRampEndX;
}

export function isPointInUnderseaTunnelCorridor(
  px: number,
  py: number,
  extraHalfWidth = 0,
): boolean {
  return (
    px <= UNDERSEA_TUNNEL.eastRampStartX + 4 &&
    px >= UNDERSEA_TUNNEL.westRampEndX - 4 &&
    Math.abs(py - UNDERSEA_TUNNEL.y) <= UNDERSEA_TUNNEL.halfWidth + extraHalfWidth
  );
}

export function isPointInUnderseaTunnelInterior(px: number, py: number): boolean {
  return (
    px <= UNDERSEA_TUNNEL.eastPortalX + 10 &&
    px >= UNDERSEA_TUNNEL.westPortalX - 10 &&
    Math.abs(py - UNDERSEA_TUNNEL.y) <= UNDERSEA_TUNNEL.halfWidth + 4
  );
}

export function getUnderseaTunnelRoadY(px: number): number {
  const {
    eastRampStartX,
    subseaEastX,
    subseaWestX,
    westRampEndX,
    surfaceY,
    subseaFloorY,
  } = UNDERSEA_TUNNEL;
  if (px >= eastRampStartX || px <= westRampEndX) return surfaceY;
  if (px > subseaEastX) {
    // East descent: 0 at eastRampStartX -> 1 at subseaEastX
    const t = tunnelSmoothstep(eastRampStartX, subseaEastX, px);
    return surfaceY + (subseaFloorY - surfaceY) * t;
  }
  if (px >= subseaWestX) {
    return subseaFloorY;
  }
  // West ascent: 0 at subseaWestX -> 1 at westRampEndX
  const t = tunnelSmoothstep(subseaWestX, westRampEndX, px);
  return subseaFloorY + (surfaceY - subseaFloorY) * t;
}

export function getUnderseaTunnelSlopeAngle(px: number): number {
  const dx = 4;
  const yEast = getUnderseaTunnelRoadY(px + dx);
  const yWest = getUnderseaTunnelRoadY(px - dx);
  // 1px = 0.08 world units
  return Math.atan2(yEast - yWest, dx * 2 * 0.08);
}

export function isPointOnOceanPier(px: number, py: number, halfWidth = OCEAN_PIER_HALF_WIDTH): boolean {
  return (
    px <= OCEAN_PIER_LAND.x + 12 &&
    px >= OCEAN_PIER_TIP.x - 10 &&
    Math.abs(py - OCEAN_PIER_LAND.y) <= halfWidth
  );
}

/**
 * Positive inside the ocean strait (distance to nearest shoreline: east or west).
 * Zero right at either shore; negative inland on either East Alcalá or West Plains.
 */
export function getOceanWaterDepthFactor(px: number, py: number): number {
  return Math.min(getOceanShoreX(py) - px, px - getWestOceanShoreX(py));
}

export function isPointInOceanWater(px: number, py: number): boolean {
  if (isPointOnOceanPier(px, py, OCEAN_PIER_HALF_WIDTH - 1)) return false;
  if (isPointInUnderseaTunnelCorridor(px, py, 2)) return false;
  return getOceanWaterDepthFactor(px, py) > 15;
}
export const HIGHWAY_ENTRY_RADIUS = 98;
export const HIGHWAY_DAILY_GZC_CAP = 3000;
export const HIGHWAY_COOLDOWN_SECONDS = 4;
export const WALK_DAILY_GZC_CAP = 1000;
export const COMBAT_KILL_REWARD_GZC = 20;
export const PLATFORMER_DAILY_GZC_CAP = 3000;
export const POLLEN_DAILY_SELL_CAP = 4000;
export const CLAN_BATTLE_DAILY_CAP = 2500;

/**
 * Returns the accurate live exploration status label for any player's world coordinates
 * so players in Jerez, Zona Ganadera, Playa Oeste, or the strait never appear as "Explorando Alcalá".
 */
export function getWorldAreaActivityLabel(posX: number, posY: number): string {
  if (!Number.isFinite(posX) || !Number.isFinite(posY)) {
    return 'Explorando Alcalá de los Gazules';
  }
  if (posX < -1400 && posY >= 1860) return 'Explorando Zona Ganadera';
  if (posX < -1300 && posY >= -120 && posY < 1860) return 'Explorando Jerez de la Frontera';
  if (posX < -1300 && posY < -120) return 'Explorando las afueras de Jerez';
  if (posX >= -1300 && posX < -830) return 'Explorando Playa Oeste';
  if (posX >= -830 && posX < -235) return 'En el Estrecho / Túnel';
  return 'Explorando Alcalá de los Gazules';
}

export const DAILY_CHEST_COUNT = 6;
export const HOURLY_CHEST_COUNT = 3;
export const CHEST_COUNT = DAILY_CHEST_COUNT + HOURLY_CHEST_COUNT;
export const CHEST_RESPAWN_HOURS = 24;
export const HOURLY_CHEST_RESPAWN_HOURS = 1;

export function isHourlyChestSlot(slotIndex: number): boolean {
  return slotIndex >= DAILY_CHEST_COUNT;
}

export const FAIRGROUND_SPOT = { x: 1720, y: 630 };
export const FAIRGROUND_DAILY_CAP = 2000;
export const FAIRGROUND_MIN_SECONDS = 8;
export const FAIRGROUND_COOLDOWN_SECONDS = 20;

export interface FairgroundRideDef {
  id: 'choques' | 'montana' | 'rally';
  name: string;
  subtitle: string;
  maxReward: number;
  accent: string;
}

export const FAIRGROUND_RIDES: FairgroundRideDef[] = [
  {
    id: 'choques',
    name: 'Coches de Choque',
    subtitle: 'Esquiva los coches rivales y recoge fichas doradas en la pista.',
    maxReward: 180,
    accent: '#DB2777',
  },
  {
    id: 'montana',
    name: 'Montaña Rusa',
    subtitle: 'Cambia de carril para esquivar vallas y chispas a toda velocidad.',
    maxReward: 220,
    accent: '#D97706',
  },
  {
    id: 'rally',
    name: 'Rally de la Feria',
    subtitle: 'Conduce esquivando conos y camiones mientras sumas estrellas.',
    maxReward: 200,
    accent: '#2563EB',
  },
];

// La Parroquia de San Jorge — balanced, diminishing-return devotion passive income
export const CHURCH_DONATION_STEP = 5;
export const CHURCH_DONATION_MIN = 5;
export const CHURCH_DONATION_MAX_SINGLE = 500;
export const CHURCH_DAILY_CAP = 2500;
export const CHURCH_RANK_MIN_DONATION = 100;
export const CHURCH_CURVE_MAX_PER_HOUR = 25;
export const CHURCH_CURVE_HALF_K = 15000;

export function computeChurchBasePerHour(totalDonated: number): number {
  if (!Number.isFinite(totalDonated) || totalDonated <= 0) return 0;
  return Number(
    (
      ((CHURCH_CURVE_MAX_PER_HOUR * totalDonated) / (totalDonated + CHURCH_CURVE_HALF_K)) *
      PASSIVE_INCOME_MULTIPLIER
    ).toFixed(2),
  );
}

export function computeChurchRankBonusPerHour(rank: number | null, totalDonated: number): number {
  if (rank === null || rank <= 0 || totalDonated < CHURCH_RANK_MIN_DONATION) return 0;
  if (rank === 1) return 12 * PASSIVE_INCOME_MULTIPLIER;
  if (rank === 2) return 8 * PASSIVE_INCOME_MULTIPLIER;
  if (rank === 3) return 5 * PASSIVE_INCOME_MULTIPLIER;
  if (rank <= 5) return 3 * PASSIVE_INCOME_MULTIPLIER;
  if (rank <= 10) return 1 * PASSIVE_INCOME_MULTIPLIER;
  return 0;
}

export function getChurchRankTitle(rank: number | null, totalDonated: number): string {
  if (totalDonated <= 0 || rank === null) return 'Visitante';
  if (totalDonated < CHURCH_RANK_MIN_DONATION) return 'Feligrés';
  if (rank === 1) return 'Papa';
  if (rank === 2) return 'Primer Hermano';
  if (rank === 3) return 'Segundo Hermano';
  if (rank <= 5) return 'Mayordomo';
  if (rank <= 10) return 'Cofrade Mayor';
  return 'Devoto';
}

export interface ChestLootTier {
  amount: number;
  weight: number;
  rarity: 'vacio' | 'comun' | 'poco_comun' | 'raro' | 'epico' | 'legendario' | 'mitico';
  label: string;
  color: string;
  chanceLabel: string;
}

// Total weight = 10,000 (0.01% precision). All amounts scaled 10x (top prize 5,000 GZC) with slightly boosted odds.
export const CHEST_LOOT_TABLE: ChestLootTier[] = [
  { amount: 0, weight: 1200, rarity: 'vacio', label: 'Vacío', color: '#6B7280', chanceLabel: '12%' },
  { amount: 100, weight: 3100, rarity: 'comun', label: 'Común', color: '#64748B', chanceLabel: '31%' },
  { amount: 150, weight: 2500, rarity: 'comun', label: 'Común', color: '#3B82F6', chanceLabel: '25%' },
  { amount: 500, weight: 1900, rarity: 'poco_comun', label: 'Poco común', color: '#10B981', chanceLabel: '19%' },
  { amount: 1000, weight: 800, rarity: 'raro', label: 'Raro', color: '#2563EB', chanceLabel: '8%' },
  { amount: 2000, weight: 320, rarity: 'epico', label: 'Épico', color: '#8B5CF6', chanceLabel: '3,2%' },
  { amount: 3500, weight: 110, rarity: 'legendario', label: 'Legendario', color: '#DB2777', chanceLabel: '1,1%' },
  { amount: 5000, weight: 70, rarity: 'mitico', label: 'Mítico Dorado', color: '#D97706', chanceLabel: '0,7%' },
];

export interface ClanCosmeticTier {
  slug: string;
  name: string;
  clanSlug: string;
  clanName: string;
  clanColor: string;
  rarity: 'comun' | 'poco_comun' | 'raro' | 'epico' | 'legendario';
  rarityLabel: string;
  rarityColor: string;
  weight: number;
  chanceLabel: string;
  incomePerHour: number;
  description: string;
}

// Total weight = 10,000 (100.00% exact). 4 distinctive collectibles per clan = 28 total.
const RAW_CLAN_COSMETICS_TABLE: ClanCosmeticTier[] = [
  // Clan de los Corzos
  {
    slug: 'corzos-mechero-clasico',
    name: 'Mechero clásico de gasolina',
    clanSlug: 'lagarti',
    clanName: 'Clan de los Corzos',
    clanColor: '#1E4E79',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#64748B',
    weight: 750,
    chanceLabel: '7,5%',
    incomePerHour: 2,
    description: 'Mechero metálico de chispa seca y tapa grabada con el emblema del corzo.',
  },
  {
    slug: 'corzos-navaja-campo',
    name: 'Navaja de sierra plegable',
    clanSlug: 'lagarti',
    clanName: 'Clan de los Corzos',
    clanColor: '#1E4E79',
    rarity: 'poco_comun',
    rarityLabel: 'Poco común',
    rarityColor: '#10B981',
    weight: 400,
    chanceLabel: '4%',
    incomePerHour: 4,
    description: 'Navaja afilada de bolsillo con cachas nobles de madera de Los Alcornocales.',
  },
  {
    slug: 'corzos-gafas-autenticas',
    name: 'Gafas auténticas polarizadas',
    clanSlug: 'lagarti',
    clanName: 'Clan de los Corzos',
    clanColor: '#1E4E79',
    rarity: 'raro',
    rarityLabel: 'Raro',
    rarityColor: '#2563EB',
    weight: 200,
    chanceLabel: '2%',
    incomePerHour: 6,
    description: 'Gafas auténticas de montura negra mate con cristales oscuros polarizados.',
  },
  {
    slug: 'corzos-puno-cromado',
    name: 'Puño americano cromado',
    clanSlug: 'lagarti',
    clanName: 'Clan de los Corzos',
    clanColor: '#1E4E79',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#8B5CF6',
    weight: 150,
    chanceLabel: '1,5%',
    incomePerHour: 9,
    description: 'Pieza maciza de acero pulido a espejo grabada con el sello del clan.',
  },

  // Clan del Alcornoque
  {
    slug: 'alcornoque-mechero-cobre',
    name: 'Mechero Zippo de cobre',
    clanSlug: 'pizarro',
    clanName: 'Clan del Alcornoque',
    clanColor: '#9C4221',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#64748B',
    weight: 750,
    chanceLabel: '7,5%',
    incomePerHour: 2,
    description: 'Encendedor cobrizo cepillado con bisagra reforzada y llama antiviento.',
  },
  {
    slug: 'alcornoque-navaja-corcho',
    name: 'Navaja clásica de campo',
    clanSlug: 'pizarro',
    clanName: 'Clan del Alcornoque',
    clanColor: '#9C4221',
    rarity: 'poco_comun',
    rarityLabel: 'Poco común',
    rarityColor: '#10B981',
    weight: 400,
    chanceLabel: '4%',
    incomePerHour: 4,
    description: 'Navaja artesanal de golpe con mango tallado en madera vieja.',
  },
  {
    slug: 'alcornoque-gafas-carey',
    name: 'Gafas auténticas de carey',
    clanSlug: 'pizarro',
    clanName: 'Clan del Alcornoque',
    clanColor: '#9C4221',
    rarity: 'raro',
    rarityLabel: 'Raro',
    rarityColor: '#2563EB',
    weight: 200,
    chanceLabel: '2%',
    incomePerHour: 6,
    description: 'Gafas auténticas de colección con patilla metálica y bisagra remachada.',
  },
  {
    slug: 'alcornoque-puno-bronce',
    name: 'Puño americano de bronce',
    clanSlug: 'pizarro',
    clanName: 'Clan del Alcornoque',
    clanColor: '#9C4221',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#D97706',
    weight: 80,
    chanceLabel: '0,8%',
    incomePerHour: 13,
    description: 'Puño americano pesado forjado en bronce oscuro envejecido de edición única.',
  },

  // Clan del Buitre Leonado
  {
    slug: 'buitre-bandana-roja',
    name: 'Bandana roja de calle',
    clanSlug: 'sin-miedo',
    clanName: 'Clan del Buitre Leonado',
    clanColor: '#9B1C1C',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#64748B',
    weight: 750,
    chanceLabel: '7,5%',
    incomePerHour: 2,
    description: 'Pañuelo grueso estampado de la sierra para llevar en el bolsillo o muñeca.',
  },
  {
    slug: 'buitre-navaja-mariposa',
    name: 'Navaja mariposa acero',
    clanSlug: 'sin-miedo',
    clanName: 'Clan del Buitre Leonado',
    clanColor: '#9B1C1C',
    rarity: 'poco_comun',
    rarityLabel: 'Poco común',
    rarityColor: '#10B981',
    weight: 400,
    chanceLabel: '4%',
    incomePerHour: 4,
    description: 'Navaja balisong articulada con mangos perforados de giro limpio.',
  },
  {
    slug: 'buitre-gafas-espejo',
    name: 'Gafas auténticas espejo rojo',
    clanSlug: 'sin-miedo',
    clanName: 'Clan del Buitre Leonado',
    clanColor: '#9B1C1C',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#8B5CF6',
    weight: 150,
    chanceLabel: '1,5%',
    incomePerHour: 8,
    description: 'Lente espejada auténtica de serie limitada para los días fuertes de levante.',
  },
  {
    slug: 'buitre-puno-titanio',
    name: 'Puño americano de titanio',
    clanSlug: 'sin-miedo',
    clanName: 'Clan del Buitre Leonado',
    clanColor: '#9B1C1C',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#D97706',
    weight: 70,
    chanceLabel: '0,7%',
    incomePerHour: 14,
    description: 'Puño americano ultraligero mecanizado en titanio negro cepillado.',
  },

  // Clan del Águila Imperial
  {
    slug: 'aguila-mechero-tormenta',
    name: 'Mechero soplete blindado',
    clanSlug: 'zapatones',
    clanName: 'Clan del Águila Imperial',
    clanColor: '#3F5A36',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#64748B',
    weight: 750,
    chanceLabel: '7,5%',
    incomePerHour: 2,
    description: 'Encendedor de llama azul a prueba de viento en las cumbres de Alcalá.',
  },
  {
    slug: 'aguila-guantes-cuero',
    name: 'Guantes de cuero auténtico',
    clanSlug: 'zapatones',
    clanName: 'Clan del Águila Imperial',
    clanColor: '#3F5A36',
    rarity: 'poco_comun',
    rarityLabel: 'Poco común',
    rarityColor: '#10B981',
    weight: 400,
    chanceLabel: '4%',
    incomePerHour: 4,
    description: 'Guantes sin dedos en piel auténtica con costuras dobles y cierre de broche.',
  },
  {
    slug: 'aguila-gafas-aviador',
    name: 'Gafas auténticas de aviador',
    clanSlug: 'zapatones',
    clanName: 'Clan del Águila Imperial',
    clanColor: '#3F5A36',
    rarity: 'raro',
    rarityLabel: 'Raro',
    rarityColor: '#2563EB',
    weight: 200,
    chanceLabel: '2%',
    incomePerHour: 6,
    description: 'Gafas auténticas metálicas con doble puente y cristal degradado verde humo.',
  },
  {
    slug: 'aguila-puno-acero',
    name: 'Puño americano táctico',
    clanSlug: 'zapatones',
    clanName: 'Clan del Águila Imperial',
    clanColor: '#3F5A36',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#8B5CF6',
    weight: 150,
    chanceLabel: '1,5%',
    incomePerHour: 9,
    description: 'Nudillera reforzada en acero pavonado negro mate de alta densidad.',
  },

  // Clan del Venado Berrea
  {
    slug: 'venado-cadena-bolsillo',
    name: 'Cadena de bolsillo de plata',
    clanSlug: 'alpiste',
    clanName: 'Clan del Venado Berrea',
    clanColor: '#B88414',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#64748B',
    weight: 750,
    chanceLabel: '7,5%',
    incomePerHour: 2,
    description: 'Cadena eslabonada gruesa con mosquetón metálico para cartera o cinturón.',
  },
  {
    slug: 'venado-mechero-oro',
    name: 'Mechero bañado en oro',
    clanSlug: 'alpiste',
    clanName: 'Clan del Venado Berrea',
    clanColor: '#B88414',
    rarity: 'poco_comun',
    rarityLabel: 'Poco común',
    rarityColor: '#10B981',
    weight: 400,
    chanceLabel: '4%',
    incomePerHour: 4,
    description: 'Encendedor dorado de clic metálico limpio con grabado en relieve.',
  },
  {
    slug: 'venado-navaja-dorada',
    name: 'Navaja automática grabada',
    clanSlug: 'alpiste',
    clanName: 'Clan del Venado Berrea',
    clanColor: '#B88414',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#8B5CF6',
    weight: 150,
    chanceLabel: '1,5%',
    incomePerHour: 8,
    description: 'Empuñadura tallada con detalles dorados y hoja cromada de colección.',
  },
  {
    slug: 'venado-puno-oro',
    name: 'Puño americano de oro macizo',
    clanSlug: 'alpiste',
    clanName: 'Clan del Venado Berrea',
    clanColor: '#B88414',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#D97706',
    weight: 60,
    chanceLabel: '0,6%',
    incomePerHour: 15,
    description: 'Pieza dorada maciza de colección con el emblema del venado real.',
  },

  // Clan de la Fuente Salada
  {
    slug: 'salada-reloj-acero',
    name: 'Reloj analógico de acero',
    clanSlug: 'zanona',
    clanName: 'Clan de la Fuente Salada',
    clanColor: '#6B46C1',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#64748B',
    weight: 750,
    chanceLabel: '7,5%',
    incomePerHour: 2,
    description: 'Reloj robusto de esfera oscura, cristal mineral y correa metálica.',
  },
  {
    slug: 'salada-gafas-titanio',
    name: 'Gafas auténticas de titanio',
    clanSlug: 'zanona',
    clanName: 'Clan de la Fuente Salada',
    clanColor: '#6B46C1',
    rarity: 'poco_comun',
    rarityLabel: 'Poco común',
    rarityColor: '#10B981',
    weight: 400,
    chanceLabel: '4%',
    incomePerHour: 4,
    description: 'Gafas auténticas ultraligeras con lente fotocromática y varilla fina.',
  },
  {
    slug: 'salada-anillo-sello',
    name: 'Sello de oro blanco y ónix',
    clanSlug: 'zanona',
    clanName: 'Clan de la Fuente Salada',
    clanColor: '#6B46C1',
    rarity: 'raro',
    rarityLabel: 'Raro',
    rarityColor: '#2563EB',
    weight: 200,
    chanceLabel: '2%',
    incomePerHour: 6,
    description: 'Anillo macizo de coleccionista con piedra negra ónix engastada a mano.',
  },
  {
    slug: 'salada-puno-obsidiana',
    name: 'Puño americano obsidiana',
    clanSlug: 'zanona',
    clanName: 'Clan de la Fuente Salada',
    clanColor: '#6B46C1',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#8B5CF6',
    weight: 150,
    chanceLabel: '1,5%',
    incomePerHour: 9,
    description: 'Acabado oscuro tornasolado pulido a mano, muy buscado en los cofres.',
  },

  // Clan del Castillo Gazuleño
  {
    slug: 'castillo-gorra-bordada',
    name: 'Gorra auténtica del Castillo',
    clanSlug: 'los-pantoja',
    clanName: 'Clan del Castillo Gazuleño',
    clanColor: '#0F766E',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#64748B',
    weight: 750,
    chanceLabel: '7,5%',
    incomePerHour: 2,
    description: 'Gorra estructurada con escudo del torreón bordado en hilo grueso.',
  },
  {
    slug: 'castillo-navaja-bandolera',
    name: 'Navaja bandolera de Alcalá',
    clanSlug: 'los-pantoja',
    clanName: 'Clan del Castillo Gazuleño',
    clanColor: '#0F766E',
    rarity: 'poco_comun',
    rarityLabel: 'Poco común',
    rarityColor: '#10B981',
    weight: 400,
    chanceLabel: '4%',
    incomePerHour: 4,
    description: 'Navaja tradicional andaluza con virola de latón y muelle de carraca.',
  },
  {
    slug: 'castillo-cadena-cubana',
    name: 'Cadena cubana de oro 18k',
    clanSlug: 'los-pantoja',
    clanName: 'Clan del Castillo Gazuleño',
    clanColor: '#0F766E',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#8B5CF6',
    weight: 150,
    chanceLabel: '1,5%',
    incomePerHour: 9,
    description: 'Eslabón cubano grueso de gran brillo con cierre doble de seguridad.',
  },
  {
    slug: 'castillo-puno-diamante',
    name: 'Puño americano real con brillo',
    clanSlug: 'los-pantoja',
    clanName: 'Clan del Castillo Gazuleño',
    clanColor: '#0F766E',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#D97706',
    weight: 40,
    chanceLabel: '0,4%',
    incomePerHour: 18,
    description: 'La joya suprema del Cofre de Clanes: puño americano grabado e incrustado.',
  },
];

export const LEGACY_CLAN_COSMETIC_REDIRECT: Record<string, string> = {
  'lagarti-tiza-safa': 'corzos-mechero-clasico',
  'lagarti-lengua': 'corzos-gafas-autenticas',
  'pizarro-chistera': 'alcornoque-navaja-corcho',
  'pizarro-llave-negocio': 'alcornoque-puno-bronce',
  'sin-miedo-cinta': 'buitre-bandana-roja',
  'sin-miedo-trofeo': 'buitre-puno-titanio',
  'zapatones-zapaton': 'aguila-gafas-aviador',
  'zapatones-escudo': 'aguila-puno-acero',
  'alpiste-mechero': 'venado-mechero-oro',
  'alpiste-navaja': 'venado-navaja-dorada',
  'zanona-polen': 'salada-gafas-titanio',
  'zanona-chocolate': 'salada-puno-obsidiana',
  'pantoja-peineta': 'castillo-navaja-bandolera',
  'pantoja-microfono': 'castillo-cadena-cubana',
};

export const CLAN_COSMETICS_TABLE: ClanCosmeticTier[] = RAW_CLAN_COSMETICS_TABLE.map((item) => ({
  ...item,
  incomePerHour: item.incomePerHour * PASSIVE_INCOME_MULTIPLIER,
}));

export const CHEST_SPAWN_SPOTS: { x: number; y: number; zone: ZoneId }[] = [
  // Plaza Alta
  { x: 245, y: 265, zone: 'plaza-alta' },
  { x: 465, y: 280, zone: 'plaza-alta' },
  { x: 605, y: 290, zone: 'plaza-alta' },
  // Casco Histórico
  { x: 485, y: 465, zone: 'casco-historico' },
  { x: 650, y: 430, zone: 'casco-historico' },
  { x: 700, y: 635, zone: 'casco-historico' },
  // Alameda
  { x: 895, y: 640, zone: 'alameda' },
  { x: 1020, y: 615, zone: 'alameda' },
  { x: 935, y: 750, zone: 'alameda' },
  // Zona Comercial
  { x: 1215, y: 635, zone: 'zona-comercial' },
  { x: 1415, y: 545, zone: 'zona-comercial' },
  { x: 1435, y: 700, zone: 'zona-comercial' },
  // Zona Natural / La Coracha
  { x: 318, y: 838, zone: 'zona-natural' },
  { x: 375, y: 895, zone: 'zona-natural' },
  { x: 485, y: 1030, zone: 'zona-natural' },
  { x: 660, y: 985, zone: 'zona-natural' },
  // Afueras
  { x: 1272, y: 920, zone: 'afueras' },
  { x: 1485, y: 1035, zone: 'afueras' },
  { x: 1640, y: 965, zone: 'afueras' },
  // Barriada Los Larios & Finca de Domingo
  { x: 1380, y: 328, zone: 'los-larios' },
  { x: 1665, y: 175, zone: 'los-larios' },
  { x: 1935, y: 320, zone: 'los-larios' },
  // Barrio Blancaazul
  { x: 895, y: 270, zone: 'blancaazul' },
  { x: 1075, y: 275, zone: 'blancaazul' },
  // Barrio El Prado
  { x: 820, y: 1094, zone: 'el-prado' },
  { x: 1055, y: 1094, zone: 'el-prado' },
  { x: 935, y: 1295, zone: 'el-prado' },
];

export interface PavedCarRoadDef {
  id: 'main' | 'autovia-link' | 'el-prado' | 'east-boulevard';
  widthPx: number;
  yBias: number;
  turnaroundStart?: boolean;
  turnaroundEnd?: boolean;
  pts: [number, number][];
}

export const CAR_ROAD_NETWORK: PavedCarRoadDef[] = [
  {
    id: 'main',
    widthPx: 36,
    yBias: 0.132,
    turnaroundStart: true,
    turnaroundEnd: false,
    pts: [
      [-85, 778],
      [95, 778],
      [240, 776],
      [390, 774],
      [540, 778],
      [685, 784],
      [835, 795],
      [965, 806],
      [1090, 818],
      [1245, 828],
      [1410, 845],
      [1565, 868],
      [1725, 888],
      [1890, 888],
    ],
  },
  {
    id: 'autovia-link',
    widthPx: 30,
    yBias: 0.124,
    pts: [
      [170, 970],
      [184, 922],
      [188, 835],
      [202, 790],
      [242, 776],
    ],
  },
  {
    id: 'el-prado',
    widthPx: 28,
    yBias: 0.126,
    turnaroundEnd: true,
    pts: [
      [795, 792],
      [798, 885],
      [802, 995],
      [825, 1058],
      [970, 1062],
      [1108, 1062],
    ],
  },
  {
    id: 'east-boulevard',
    widthPx: 28,
    yBias: 0.128,
    turnaroundEnd: true,
    pts: [
      [1890, 888],
      [1976, 845],
      [1985, 630],
      [1970, 420],
      [1820, 380],
      [1620, 380],
      [1425, 380],
      [1265, 380],
      [1160, 350],
      [1005, 325],
      [860, 325],
    ],
  },
];

export function isPointOnPavedRoad(px: number, py: number, extraMarginPx = 0): boolean {
  for (let r = 0; r < CAR_ROAD_NETWORK.length; r++) {
    const road = CAR_ROAD_NETWORK[r];
    const halfTotalPx = road.widthPx * 0.5 + 3 + extraMarginPx;
    const halfTotalSq = halfTotalPx * halfTotalPx;
    const pts = road.pts;

    if (road.turnaroundStart && pts.length > 0) {
      const [sx, sy] = pts[0];
      const padR = halfTotalPx + 9;
      if ((px - sx) * (px - sx) + (py - sy) * (py - sy) <= padR * padR) return true;
    }
    if (road.turnaroundEnd && pts.length > 0) {
      const [ex, ey] = pts[pts.length - 1];
      const padR = halfTotalPx + 9;
      if ((px - ex) * (px - ex) + (py - ey) * (py - ey) <= padR * padR) return true;
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0];
      const ay = pts[i][1];
      const bx = pts[i + 1][0];
      const by = pts[i + 1][1];
      const vx = bx - ax;
      const vy = by - ay;
      const lenSq = vx * vx + vy * vy;
      const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq)) : 0;
      const dx = px - (ax + t * vx);
      const dy = py - (ay + t * vy);
      if (dx * dx + dy * dy <= halfTotalSq) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Organic Deformed Lake (Zona Natural / Norte de La Coracha) & Fishing System
// ---------------------------------------------------------------------------
export const LAKE_CENTER = { x: 232, y: 555 } as const;
export const LAKE_PIER_ANGLE = Math.PI * 0.36;

export function getLakeContourRadius(angleRad: number): number {
  return (
    104 +
    21 * Math.cos(2 * angleRad - 0.55) +
    15 * Math.sin(3 * angleRad + 0.85) +
    11 * Math.cos(5 * angleRad - 1.15) -
    9 * Math.sin(4 * angleRad + 0.4) +
    5 * Math.cos(7 * angleRad + 0.25)
  );
}

const _pierDirX = Math.cos(LAKE_PIER_ANGLE);
const _pierDirY = Math.sin(LAKE_PIER_ANGLE);
const _pierShoreR = getLakeContourRadius(LAKE_PIER_ANGLE);

export const LAKE_PIER_LAND = {
  x: LAKE_CENTER.x + _pierDirX * (_pierShoreR + 24),
  y: LAKE_CENTER.y + _pierDirY * (_pierShoreR + 24),
} as const;

export const LAKE_PIER_TIP = {
  x: LAKE_CENTER.x + _pierDirX * (_pierShoreR - 36),
  y: LAKE_CENTER.y + _pierDirY * (_pierShoreR - 36),
} as const;

export function getLakeNormalizedDist(px: number, py: number): number {
  const dx = px - LAKE_CENTER.x;
  const dy = py - LAKE_CENTER.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return 0;
  const angle = Math.atan2(dy, dx);
  return dist / getLakeContourRadius(angle);
}

export function isPointOnLakePier(px: number, py: number, halfWidth = 17): boolean {
  const vx = LAKE_PIER_TIP.x - LAKE_PIER_LAND.x;
  const vy = LAKE_PIER_TIP.y - LAKE_PIER_LAND.y;
  const len = Math.hypot(vx, vy) || 1;
  const ux = vx / len;
  const uy = vy / len;
  const dx = px - LAKE_PIER_LAND.x;
  const dy = py - LAKE_PIER_LAND.y;
  const along = dx * ux + dy * uy;
  const perp = Math.abs(dx * -uy + dy * ux);
  return along >= -10 && along <= len + 8 && perp <= halfWidth;
}

export function isPointInLakeWater(px: number, py: number): boolean {
  if (isPointOnLakePier(px, py, 16)) return false;
  return getLakeNormalizedDist(px, py) < 0.94;
}

export function isNearFishingSpot(px: number, py: number): boolean {
  const tipDist = Math.hypot(px - LAKE_PIER_TIP.x, py - LAKE_PIER_TIP.y);
  const landDist = Math.hypot(px - LAKE_PIER_LAND.x, py - LAKE_PIER_LAND.y);
  if (tipDist <= 58 || landDist <= 54 || isPointOnLakePier(px, py, 24)) return true;
  const dNorm = getLakeNormalizedDist(px, py);
  return dNorm >= 0.88 && dNorm <= 1.24;
}

// ---------------------------------------------------------------------------
// Pine Forest of Alcalá (Pinar de Caza / Reserva Natural)
// ---------------------------------------------------------------------------
export const HUNTING_FOREST_CENTER = { x: 435, y: 1535 } as const;
export const HUNTING_CABIN_SPOT = { x: 435, y: 1510 } as const;

export function isNearHuntingSpot(px: number, py: number): boolean {
  const cabinDist = Math.hypot(px - HUNTING_CABIN_SPOT.x, py - HUNTING_CABIN_SPOT.y);
  if (cabinDist <= 65) return true;
  const forestDist = Math.hypot(px - HUNTING_FOREST_CENTER.x, py - HUNTING_FOREST_CENTER.y);
  return forestDist <= 95;
}

export const FISH_SPECIES: FishSpeciesDef[] = [
  // COMÚN (5 especies)
  {
    slug: 'alburno-plateado',
    name: 'Alburno Plateado',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#475569',
    rarityBg: '#F1F5F9',
    weight: 120,
    basePrice: 520,
    minGrams: 95,
    maxGrams: 240,
    description: 'Pequeño pez plateado muy habitual en las orillas tranquilas del lago.',
    bodyColor: '#94A3B8',
    bellyColor: '#F8FAFC',
    finColor: '#CBD5E1',
    pattern: 'sleek',
    difficulty: { barHeightPct: 27, fishSpeed: 33, agility: 0.65, dartChance: 0.1, gainRate: 22, drainRate: 13 },
  },
  {
    slug: 'boga-alcalaina',
    name: 'Boga del Barbate',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#475569',
    rarityBg: '#F1F5F9',
    weight: 110,
    basePrice: 620,
    minGrams: 180,
    maxGrams: 430,
    description: 'Clásica de río gaditano; pica rápido pero intenta zafarse a media agua.',
    bodyColor: '#64748B',
    bellyColor: '#E2E8F0',
    finColor: '#D97706',
    pattern: 'sleek',
    difficulty: { barHeightPct: 26, fishSpeed: 36, agility: 0.72, dartChance: 0.14, gainRate: 21, drainRate: 14 },
  },
  {
    slug: 'carpin-orilla',
    name: 'Carpín de Orilla',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#475569',
    rarityBg: '#F1F5F9',
    weight: 100,
    basePrice: 700,
    minGrams: 220,
    maxGrams: 540,
    description: 'Brillo cobrizo bajo los juncos; resistente pero predecible.',
    bodyColor: '#D97706',
    bellyColor: '#FEF3C7',
    finColor: '#B45309',
    pattern: 'armored',
    difficulty: { barHeightPct: 25, fishSpeed: 39, agility: 0.76, dartChance: 0.16, gainRate: 20, drainRate: 15 },
  },
  {
    slug: 'barbo-serrano',
    name: 'Barbo Serrano',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#475569',
    rarityBg: '#F1F5F9',
    weight: 90,
    basePrice: 800,
    minGrams: 340,
    maxGrams: 820,
    description: 'Nadador de fondo con bigotes sensibles; busca siempre las rocas.',
    bodyColor: '#78716C',
    bellyColor: '#F5F5F4',
    finColor: '#C2522C',
    pattern: 'spots',
    difficulty: { barHeightPct: 24, fishSpeed: 42, agility: 0.85, dartChance: 0.18, gainRate: 20, drainRate: 15 },
  },
  {
    slug: 'cacho-poza',
    name: 'Cacho de Poza',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#475569',
    rarityBg: '#F1F5F9',
    weight: 70,
    basePrice: 890,
    minGrams: 260,
    maxGrams: 610,
    description: 'Pez inquieto de aguas limpias muy apreciado en La Coracha.',
    bodyColor: '#57534E',
    bellyColor: '#E7E5E4',
    finColor: '#EA580C',
    pattern: 'stripe',
    difficulty: { barHeightPct: 24, fishSpeed: 45, agility: 0.9, dartChance: 0.2, gainRate: 19, drainRate: 16 },
  },
  {
    slug: 'gobio-piedra',
    name: 'Gobio de Piedra',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#475569',
    rarityBg: '#F1F5F9',
    weight: 85,
    basePrice: 580,
    minGrams: 140,
    maxGrams: 390,
    description: 'Cuerpo moteado en tonos arena y bigotes cortos; se camufla entre los guijarros del fondo.',
    bodyColor: '#856A48',
    bellyColor: '#F3EAD8',
    finColor: '#B4884E',
    pattern: 'spots',
    difficulty: { barHeightPct: 25, fishSpeed: 38, agility: 0.82, dartChance: 0.16, gainRate: 20, drainRate: 15 },
  },

  // NORMAL (7 especies)
  {
    slug: 'trucha-alcornocales',
    name: 'Trucha Alcornocales',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityColor: '#15803D',
    rarityBg: '#DCFCE7',
    weight: 75,
    basePrice: 1450,
    minGrams: 460,
    maxGrams: 1180,
    description: 'Salta con fuerza en cuanto siente el anzuelo; cambios secos de altura.',
    bodyColor: '#2E6F5E',
    bellyColor: '#ECFDF5',
    finColor: '#F59E0B',
    pattern: 'spots',
    difficulty: { barHeightPct: 21, fishSpeed: 54, agility: 1.15, dartChance: 0.25, gainRate: 18, drainRate: 18 },
  },
  {
    slug: 'tenca-verdosa',
    name: 'Tenca Verdosa',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityBg: '#DCFCE7',
    rarityColor: '#15803D',
    weight: 70,
    basePrice: 1580,
    minGrams: 550,
    maxGrams: 1320,
    description: 'Acecha entre el fango y los cañaverales; tirones pesados al fondo.',
    bodyColor: '#3F6212',
    bellyColor: '#ECFCCB',
    finColor: '#65A30D',
    pattern: 'armored',
    difficulty: { barHeightPct: 20.5, fishSpeed: 58, agility: 1.25, dartChance: 0.27, gainRate: 17.5, drainRate: 18.5 },
  },
  {
    slug: 'perca-sol-brava',
    name: 'Perca Sol Brava',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityColor: '#15803D',
    rarityBg: '#DCFCE7',
    weight: 65,
    basePrice: 1700,
    minGrams: 360,
    maxGrams: 890,
    description: 'Colores vivos bajo el sol andaluz; nerviosa y rápida en zig-zag.',
    bodyColor: '#EA580C',
    bellyColor: '#FEF08A',
    finColor: '#DC2626',
    pattern: 'stripe',
    difficulty: { barHeightPct: 20, fishSpeed: 61, agility: 1.32, dartChance: 0.3, gainRate: 17.5, drainRate: 19 },
  },
  {
    slug: 'black-bass-alcala',
    name: 'Black Bass de Alcalá',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityColor: '#15803D',
    rarityBg: '#DCFCE7',
    weight: 60,
    basePrice: 1890,
    minGrams: 680,
    maxGrams: 1650,
    description: 'Depredador combativo junto al embarcadero; sube en flecha hacia la superficie.',
    bodyColor: '#365314',
    bellyColor: '#F7FEE7',
    finColor: '#4D7C0F',
    pattern: 'stripe',
    difficulty: { barHeightPct: 19.5, fishSpeed: 65, agility: 1.4, dartChance: 0.32, gainRate: 17, drainRate: 19.5 },
  },
  {
    slug: 'anguila-salado',
    name: 'Anguila del Salado',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityColor: '#15803D',
    rarityBg: '#DCFCE7',
    weight: 50,
    basePrice: 2150,
    minGrams: 500,
    maxGrams: 1150,
    description: 'Escurridiza y veloz; alterna parones bruscos con sprints verticales.',
    bodyColor: '#334155',
    bellyColor: '#CBD5E1',
    finColor: '#1E293B',
    pattern: 'sleek',
    difficulty: { barHeightPct: 19, fishSpeed: 68, agility: 1.48, dartChance: 0.35, gainRate: 17, drainRate: 20 },
  },
  {
    slug: 'saboga-rio',
    name: 'Saboga Plateada',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityColor: '#15803D',
    rarityBg: '#DCFCE7',
    weight: 55,
    basePrice: 1780,
    minGrams: 480,
    maxGrams: 1240,
    description: 'Flancos espejo con destellos azul acero y cola ahorquillada; veloces carreras laterales.',
    bodyColor: '#3B6E8C',
    bellyColor: '#F8FAFC',
    finColor: '#94A3B8',
    pattern: 'sleek',
    difficulty: { barHeightPct: 19.5, fishSpeed: 63, agility: 1.38, dartChance: 0.31, gainRate: 17.5, drainRate: 19 },
  },
  {
    slug: 'lucioperca-embalse',
    name: 'Lucioperca del Embalse',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityColor: '#15803D',
    rarityBg: '#DCFCE7',
    weight: 50,
    basePrice: 2000,
    minGrams: 920,
    maxGrams: 2450,
    description: 'Depredador esbelto de ojos vítreos y doble aleta espinosa; sacude la cabeza con furia.',
    bodyColor: '#4A5D3F',
    bellyColor: '#F2F5E8',
    finColor: '#D97706',
    pattern: 'stripe',
    difficulty: { barHeightPct: 19, fishSpeed: 69, agility: 1.45, dartChance: 0.34, gainRate: 17, drainRate: 20 },
  },

  // ÉPICO (6 especies)
  {
    slug: 'trucha-arcoiris-real',
    name: 'Trucha Arcoíris Real',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#7C3AED',
    rarityBg: '#EDE9FE',
    weight: 45,
    basePrice: 3600,
    minGrams: 1250,
    maxGrams: 2950,
    description: 'Destellos rosas y esmeralda; su lucha acrobática pone a prueba tu pulso.',
    bodyColor: '#7C3AED',
    bellyColor: '#FCE7F3',
    finColor: '#06B6D4',
    pattern: 'spots',
    difficulty: { barHeightPct: 17, fishSpeed: 78, agility: 1.78, dartChance: 0.42, gainRate: 15.5, drainRate: 22.5 },
  },
  {
    slug: 'lucio-gazul',
    name: 'Lucio del Gazul',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#7C3AED',
    rarityBg: '#EDE9FE',
    weight: 40,
    basePrice: 4150,
    minGrams: 1850,
    maxGrams: 4500,
    description: 'Mandíbula de acero y embestidas violentas; no sueltes el sedal ni un segundo.',
    bodyColor: '#0F766E',
    bellyColor: '#CCFBF1',
    finColor: '#F97316',
    pattern: 'stripe',
    difficulty: { barHeightPct: 16, fishSpeed: 85, agility: 1.92, dartChance: 0.46, gainRate: 15, drainRate: 23.5 },
  },
  {
    slug: 'esturion-andaluz',
    name: 'Esturión Andaluz',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#7C3AED',
    rarityBg: '#EDE9FE',
    weight: 35,
    basePrice: 4800,
    minGrams: 3200,
    maxGrams: 7600,
    description: 'Fósil viviente blindado; su peso arrastra la caña de extremo a extremo.',
    bodyColor: '#1D4ED8',
    bellyColor: '#DBEAFE',
    finColor: '#F59E0B',
    pattern: 'armored',
    difficulty: { barHeightPct: 15.5, fishSpeed: 88, agility: 2.02, dartChance: 0.48, gainRate: 14.5, drainRate: 24 },
  },
  {
    slug: 'siluro-hondo',
    name: 'Siluro de Poza Honda',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#7C3AED',
    rarityBg: '#EDE9FE',
    weight: 30,
    basePrice: 5550,
    minGrams: 4600,
    maxGrams: 11200,
    description: 'Coloso nocturno del lago; latigazos repentinos hacia las profundidades.',
    bodyColor: '#4C1D95',
    bellyColor: '#DDD6FE',
    finColor: '#A855F7',
    pattern: 'spots',
    difficulty: { barHeightPct: 15, fishSpeed: 94, agility: 2.15, dartChance: 0.52, gainRate: 14, drainRate: 25 },
  },
  {
    slug: 'koi-fantasma',
    name: 'Koi Fantasma de La Coracha',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#7C3AED',
    rarityBg: '#EDE9FE',
    weight: 34,
    basePrice: 4450,
    minGrams: 2400,
    maxGrams: 5800,
    description: 'Escamas perladas y azabache con velos largos; gira con elegancia y fuerza imprevisible.',
    bodyColor: '#1E293B',
    bellyColor: '#F8FAFC',
    finColor: '#F59E0B',
    pattern: 'spots',
    difficulty: { barHeightPct: 16, fishSpeed: 84, agility: 1.9, dartChance: 0.46, gainRate: 15, drainRate: 23.5 },
  },
  {
    slug: 'pejelagarto-sierra',
    name: 'Pejelagarto de la Sierra',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#7C3AED',
    rarityBg: '#EDE9FE',
    weight: 28,
    basePrice: 5200,
    minGrams: 3600,
    maxGrams: 8900,
    description: 'Coraza de escamas ganoideas en diamante y hocico afilado de cazador prehistórico.',
    bodyColor: '#3F6212',
    bellyColor: '#FEF9C3',
    finColor: '#B45309',
    pattern: 'armored',
    difficulty: { barHeightPct: 15, fishSpeed: 91, agility: 2.08, dartChance: 0.5, gainRate: 14.5, drainRate: 24.5 },
  },

  // LEGENDARIO (3 especies)
  {
    slug: 'carpa-imperial-coracha',
    name: 'Carpa Imperial de La Coracha',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#B45309',
    rarityBg: '#FEF3C7',
    weight: 30,
    basePrice: 10400,
    minGrams: 6200,
    maxGrams: 14800,
    description: 'Escamas de oro puro forjadas en las leyendas de la sierra. Solo maestros la sacan.',
    bodyColor: '#F59E0B',
    bellyColor: '#FFFBEB',
    finColor: '#DC2626',
    pattern: 'crown',
    difficulty: { barHeightPct: 13.5, fishSpeed: 106, agility: 2.55, dartChance: 0.62, gainRate: 13, drainRate: 27 },
  },
  {
    slug: 'rey-del-barbate',
    name: 'Pez Rey del Barbate',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#B45309',
    rarityBg: '#FEF3C7',
    weight: 20,
    basePrice: 14000,
    minGrams: 8500,
    maxGrams: 18500,
    description: 'El mito acuático de Alcalá: velocidad endiablada, fintas imposibles y gloria eterna.',
    bodyColor: '#B91C1C',
    bellyColor: '#FDE68A',
    finColor: '#F59E0B',
    pattern: 'crown',
    difficulty: { barHeightPct: 12.5, fishSpeed: 115, agility: 2.8, dartChance: 0.68, gainRate: 12.5, drainRate: 28.5 },
  },
  {
    slug: 'opah-dorado-pinar',
    name: 'Opah Dorado del Pinar',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#B45309',
    rarityBg: '#FEF3C7',
    weight: 24,
    basePrice: 11800,
    minGrams: 7200,
    maxGrams: 16400,
    description: 'Majestuoso pez disco abisal de cobalto y carmesí con motas lunares y reflejos iridiscentes.',
    bodyColor: '#0F4C81',
    bellyColor: '#FDA4AF',
    finColor: '#EF4444',
    pattern: 'crown',
    difficulty: { barHeightPct: 13, fishSpeed: 110, agility: 2.68, dartChance: 0.65, gainRate: 12.5, drainRate: 27.5 },
  },

  // JEFE ABISMAL (solo aparece garantizado tras 100 capturas sin legendario)
  {
    slug: 'megalodon-abismal',
    name: 'Megalodón Abismal',
    rarity: 'legendario',
    rarityLabel: 'Mítico · Jefe',
    rarityColor: '#DC2626',
    rarityBg: '#FEE2E2',
    weight: 0, // nunca sale en tiradas normales; solo por racha de 100 sin legendario
    basePrice: 16500,
    minGrams: 1850000,
    maxGrams: 3400000,
    description: 'Coloso prehistórico despertado tras 100 capturas sin legendario. Velocidad descomunal y furia imparable.',
    bodyColor: '#1E1B2E',
    bellyColor: '#991B1B',
    finColor: '#DC2626',
    pattern: 'shark',
    difficulty: { barHeightPct: 12, fishSpeed: 176, agility: 3.45, dartChance: 0.78, gainRate: 11.5, drainRate: 25.5 },
  },
];

export const MEGALODON_SLUG = 'megalodon-abismal';
export const MEGALODON_PITY_THRESHOLD = 100;

export function formatFishWeight(grams: number): string {
  if (grams >= 1_000_000) {
    return `${(grams / 1_000_000).toFixed(2)} t`;
  }
  if (grams >= 1000) {
    return `${(grams / 1000).toFixed(2)} kg`;
  }
  return `${Math.round(grams)} g`;
}

export const FISH_SPECIES_BY_SLUG = new Map(FISH_SPECIES.map((f) => [f.slug, f]));

export const DEFAULT_FISHING_ROD_SLUG = 'cana-bambu';
export const DEFAULT_FISHING_HOOK_SLUG = 'anzuelo-hierro';

export const FISHING_RODS: FishingRodDef[] = [
  {
    slug: 'cana-bambu',
    name: 'Caña de Bambú',
    tier: 1,
    price: 0,
    maxDurability: 0, // infinita (básica de emergencia)
    maxStackDurability: 0,
    maxRarity: 'normal',
    fishSpeedMult: 1.0,
    agilityMult: 1.0,
    barHeightBonus: 0,
    barSpeedBonus: 0,
    gainBonus: 0,
    weightBias: 1.0,
    valueBonusPct: 0,
    accentColor: '#78716C',
    description: 'Caña sencilla de orilla. Nunca se rompe; incluso ofrece una pequeña opción a peces raros.',
  },
  {
    slug: 'cana-fibra',
    name: 'Caña de Fibra',
    tier: 2,
    price: 650,
    maxDurability: 40,
    maxStackDurability: 120,
    maxRarity: 'epico',
    fishSpeedMult: 0.8,
    agilityMult: 0.86,
    barHeightBonus: 4.5,
    barSpeedBonus: 12,
    gainBonus: 2.5,
    weightBias: 1.12,
    valueBonusPct: 4,
    accentColor: '#0284C7',
    description: 'Flexible y firme. Potencia peces épicos (15%) y legendarios (2%) y los frena un 20%.',
  },
  {
    slug: 'cana-carbono',
    name: 'Caña de Carbono Pro',
    tier: 3,
    price: 1650,
    maxDurability: 60,
    maxStackDurability: 180,
    maxRarity: 'legendario',
    fishSpeedMult: 0.66,
    agilityMult: 0.72,
    barHeightBonus: 8.5,
    barSpeedBonus: 20,
    gainBonus: 4.5,
    weightBias: 1.24,
    valueBonusPct: 8,
    accentColor: '#7C3AED',
    description: 'Grafito de torneo. Sube legendarios al 5% (con anzuelo titanio+) y reduce velocidad un 34%.',
  },
  {
    slug: 'cana-maestra',
    name: 'Caña Maestra del Barbate',
    tier: 4,
    price: 3800,
    maxDurability: 85,
    maxStackDurability: 255,
    maxRarity: 'legendario',
    fishSpeedMult: 0.54,
    agilityMult: 0.6,
    barHeightBonus: 12.5,
    barSpeedBonus: 28,
    gainBonus: 6.5,
    weightBias: 1.38,
    valueBonusPct: 12,
    accentColor: '#B45309',
    description: 'Artesanía de élite de La Coracha. Control total, peces un 46% más lentos y más raros.',
  },
];

export const FISHING_HOOKS: FishingHookDef[] = [
  {
    slug: 'anzuelo-hierro',
    name: 'Anzuelo de Hierro',
    tier: 1,
    packPrice: 0,
    packSize: 0, // infinito
    maxQuantity: 0,
    maxRarity: 'normal',
    fishSpeedMult: 1.0,
    agilityMult: 1.0,
    dartMult: 1.0,
    drainMult: 1.0,
    barHeightBonus: 0,
    weightBiasBonus: 0,
    accentColor: '#64748B',
    description: 'Anzuelo básico gratuito. Nunca se acaba y mantiene una pequeña opción a peces raros.',
  },
  {
    slug: 'anzuelo-acero',
    name: 'Anzuelo de Acero',
    tier: 2,
    packPrice: 120,
    packSize: 10,
    maxQuantity: 80,
    maxRarity: 'epico',
    fishSpeedMult: 0.88,
    agilityMult: 0.88,
    dartMult: 0.84,
    drainMult: 0.85,
    barHeightBonus: 2,
    weightBiasBonus: 0.08,
    accentColor: '#0E7490',
    description: 'Punta forjada en acero. Pack de 10 usos; mejora épicos y suaviza arrancadas.',
  },
  {
    slug: 'anzuelo-titanio',
    name: 'Anzuelo de Titanio',
    tier: 3,
    packPrice: 240,
    packSize: 10,
    maxQuantity: 80,
    maxRarity: 'legendario',
    fishSpeedMult: 0.78,
    agilityMult: 0.76,
    dartMult: 0.7,
    drainMult: 0.72,
    barHeightBonus: 4,
    weightBiasBonus: 0.16,
    accentColor: '#7C3AED',
    description: 'Ultraligero e irrompible. Pack de 10 usos; sube legendarios y frena tirones bruscos.',
  },
  {
    slug: 'anzuelo-imperial',
    name: 'Anzuelo Dorado Imperial',
    tier: 4,
    packPrice: 420,
    packSize: 10,
    maxQuantity: 80,
    maxRarity: 'legendario',
    fishSpeedMult: 0.68,
    agilityMult: 0.66,
    dartMult: 0.56,
    drainMult: 0.6,
    barHeightBonus: 6,
    weightBiasBonus: 0.24,
    accentColor: '#B45309',
    description: 'Cebo selecto de maestros. Pack de 10 usos; calma al pez y atrae mejores ejemplares.',
  },
];

export const FISHING_RODS_BY_SLUG = new Map(FISHING_RODS.map((r) => [r.slug, r]));
export const FISHING_HOOKS_BY_SLUG = new Map(FISHING_HOOKS.map((h) => [h.slug, h]));

export const FISHING_RARITY_MIN_TIER: Record<FishRarity, 1 | 2 | 3 | 4> = {
  comun: 1,
  normal: 1,
  epico: 2,
  legendario: 3,
};

/**
 * Probabilidades por tier efectivo: incluso con equipo básico hay un pequeño
 * porcentaje de épicos (5%) y legendarios (1%); mejorar caña y anzuelo aumenta
 * las probabilidades y calma a los peces durante la captura.
 */
export const FISHING_RARITY_PROBS_BY_TIER: Record<
  1 | 2 | 3 | 4,
  Record<FishRarity, number>
> = {
  1: { comun: 56, normal: 38, epico: 5, legendario: 1 },
  2: { comun: 50, normal: 33, epico: 15, legendario: 2 },
  3: { comun: 48, normal: 32, epico: 15, legendario: 5 },
  4: { comun: 46, normal: 31, epico: 17, legendario: 6 },
};

export const FISHING_RARITY_LABELS: Record<FishRarity, string> = {
  comun: 'Común',
  normal: 'Normal',
  epico: 'Épico',
  legendario: 'Legendario',
};

export const BASE_FISHING_BAR_SPEED = 72;

export function getEffectiveFishingTier(
  rodSlug?: string | null,
  hookSlug?: string | null,
): 1 | 2 | 3 | 4 {
  const rod = FISHING_RODS_BY_SLUG.get(rodSlug ?? DEFAULT_FISHING_ROD_SLUG) ?? FISHING_RODS[0];
  const hook = FISHING_HOOKS_BY_SLUG.get(hookSlug ?? DEFAULT_FISHING_HOOK_SLUG) ?? FISHING_HOOKS[0];
  return Math.min(rod.tier, hook.tier) as 1 | 2 | 3 | 4;
}

export function computeEffectiveFishingDifficulty(
  species: FishSpeciesDef,
  rodSlug?: string | null,
  hookSlug?: string | null,
): EffectiveFishingDifficulty {
  const rod = FISHING_RODS_BY_SLUG.get(rodSlug ?? DEFAULT_FISHING_ROD_SLUG) ?? FISHING_RODS[0];
  const hook = FISHING_HOOKS_BY_SLUG.get(hookSlug ?? DEFAULT_FISHING_HOOK_SLUG) ?? FISHING_HOOKS[0];
  const base = species.difficulty;
  const isBoss = species.slug === MEGALODON_SLUG;

  // El Megalodón mantiene velocidad y agresividad muy altas incluso con equipo élite
  const rawSpeed = base.fishSpeed * rod.fishSpeedMult * hook.fishSpeedMult;
  const fishSpeed = isBoss
    ? Math.max(108, Math.round(rawSpeed * 10) / 10)
    : Math.max(20, Math.round(rawSpeed * 10) / 10);
  const rawAgility = base.agility * rod.agilityMult * hook.agilityMult;
  const agility = isBoss
    ? Math.max(2.35, Math.round(rawAgility * 100) / 100)
    : Math.max(0.4, Math.round(rawAgility * 100) / 100);
  const rawDart = base.dartChance * hook.dartMult;
  const dartChance = isBoss
    ? Math.max(0.6, Math.round(rawDart * 100) / 100)
    : Math.max(0.04, Math.round(rawDart * 100) / 100);
  const barHeightPct = isBoss
    ? Math.min(31, Math.round((base.barHeightPct + rod.barHeightBonus + hook.barHeightBonus) * 10) / 10)
    : Math.min(48, Math.round((base.barHeightPct + rod.barHeightBonus + hook.barHeightBonus) * 10) / 10);
  const barSpeed = BASE_FISHING_BAR_SPEED + rod.barSpeedBonus;
  const gainRate = isBoss
    ? Math.round((base.gainRate + rod.gainBonus * 0.7) * 10) / 10
    : Math.round((base.gainRate + rod.gainBonus) * 10) / 10;
  const drainRate = isBoss
    ? Math.max(15, Math.round(base.drainRate * hook.drainMult * 10) / 10)
    : Math.max(5, Math.round(base.drainRate * hook.drainMult * 10) / 10);

  return {
    barHeightPct,
    barSpeed,
    fishSpeed,
    agility,
    dartChance,
    gainRate,
    drainRate,
  };
}

export function createDefaultFishingGearState(): PlayerFishingGearState {
  return {
    equippedRodSlug: DEFAULT_FISHING_ROD_SLUG,
    equippedHookSlug: DEFAULT_FISHING_HOOK_SLUG,
    effectiveTier: 1,
    castsSinceLegendary: 0,
    megalodonReady: false,
    rods: [{ slug: DEFAULT_FISHING_ROD_SLUG, usesLeft: -1, maxDurability: 0 }],
    hooks: [{ slug: DEFAULT_FISHING_HOOK_SLUG, quantity: -1 }],
  };
}

export type HuntRarity = 'comun' | 'normal' | 'epico' | 'legendario' | 'mitico';

export interface HuntSpeciesDef {
  slug: string;
  name: string;
  rarity: HuntRarity;
  rarityLabel: string;
  rarityColor: string;
  rarityBg: string;
  basePrice: number;
  minGrams: number;
  maxGrams: number;
  description: string;
  isInsect?: boolean;
  eventTitle?: string;
  difficulty: {
    reticleSpeed: number;
    evasion: number;
    gainRate: number;
    drainRate: number;
  };
}

export const HUNT_MAX_SHOTS = 2;
export const FISH_DAILY_SELL_CAP = 8000;
export const HUNT_DAILY_SELL_CAP = 8000;
export const DAILY_RESET_HOUR = 10;
export const DAILY_RESET_TIMEZONE = 'Europe/Madrid';

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const h = get('hour') % 24;
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), h, get('minute'), get('second'));
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Returns the start Date of the active daily window (most recent 10:00 Europe/Madrid),
 * the next reset Date, and a stable dayKey (YYYY-MM-DD of that window start).
 */
export function getDailyResetWindow(
  now: Date = new Date(),
  resetHour: number = DAILY_RESET_HOUR,
  timeZone: string = DAILY_RESET_TIMEZONE,
): { start: Date; nextReset: Date; dayKey: string } {
  const localParts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => Number(localParts.find((p) => p.type === type)?.value ?? 0);
  const y = get('year');
  const m = get('month');
  const d = get('day');

  const guessUtc = new Date(Date.UTC(y, m - 1, d, resetHour, 0, 0));
  const offsetToday = getTimeZoneOffsetMs(guessUtc, timeZone);
  const todayResetMs = Date.UTC(y, m - 1, d, resetHour, 0, 0) - offsetToday;

  const startMs = now.getTime() >= todayResetMs
    ? todayResetMs
    : (() => {
        const ydayGuess = new Date(Date.UTC(y, m - 1, d - 1, resetHour, 0, 0));
        return Date.UTC(y, m - 1, d - 1, resetHour, 0, 0) - getTimeZoneOffsetMs(ydayGuess, timeZone);
      })();

  const start = new Date(startMs);
  const startLocal = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(start);
  const sy = startLocal.find((p) => p.type === 'year')?.value ?? '0000';
  const sm = startLocal.find((p) => p.type === 'month')?.value ?? '01';
  const sd = startLocal.find((p) => p.type === 'day')?.value ?? '01';

  const nParts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(startMs + 28 * 3600 * 1000));
  const ny = Number(nParts.find((p) => p.type === 'year')?.value ?? y);
  const nm = Number(nParts.find((p) => p.type === 'month')?.value ?? m);
  const nd = Number(nParts.find((p) => p.type === 'day')?.value ?? d);
  const nextGuess = new Date(Date.UTC(ny, nm - 1, nd, resetHour, 0, 0));
  const nextReset = new Date(Date.UTC(ny, nm - 1, nd, resetHour, 0, 0) - getTimeZoneOffsetMs(nextGuess, timeZone));

  return {
    start,
    nextReset,
    dayKey: `${sy}-${sm}-${sd}`,
  };
}

/**
 * Returns the start Date of the active weekly window (most recent Monday 10:00 Europe/Madrid),
 * the next Monday 10:00 reset Date, and a stable weekKey (YYYY-MM-DD of that Monday).
 */
export function getWeeklyResetWindow(
  now: Date = new Date(),
  resetHour: number = DAILY_RESET_HOUR,
  timeZone: string = DAILY_RESET_TIMEZONE,
): { start: Date; nextReset: Date; weekKey: string } {
  const { start: dailyStart } = getDailyResetWindow(now, resetHour, timeZone);
  const weekdayStr = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
  }).format(dailyStart);
  const map: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };
  const daysSinceMonday = map[weekdayStr] ?? 0;

  const monLocalParts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(dailyStart.getTime() - daysSinceMonday * 86_400_000));
  const get = (type: string) => Number(monLocalParts.find((p) => p.type === type)?.value ?? 0);
  const my = get('year');
  const mm = get('month');
  const md = get('day');

  const guessMon = new Date(Date.UTC(my, mm - 1, md, resetHour, 0, 0));
  const start = new Date(Date.UTC(my, mm - 1, md, resetHour, 0, 0) - getTimeZoneOffsetMs(guessMon, timeZone));

  const nextParts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(start.getTime() + 7 * 86_400_000 + 4 * 3_600_000));
  const ny = Number(nextParts.find((p) => p.type === 'year')?.value ?? my);
  const nm = Number(nextParts.find((p) => p.type === 'month')?.value ?? mm);
  const nd = Number(nextParts.find((p) => p.type === 'day')?.value ?? md + 7);
  const guessNext = new Date(Date.UTC(ny, nm - 1, nd, resetHour, 0, 0));
  const nextReset = new Date(Date.UTC(ny, nm - 1, nd, resetHour, 0, 0) - getTimeZoneOffsetMs(guessNext, timeZone));

  return {
    start,
    nextReset,
    weekKey: `${String(my).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(md).padStart(2, '0')}`,
  };
}

export const HUNT_SPECIES: HuntSpeciesDef[] = [
  // COMÚN
  {
    slug: 'ardilla-roja',
    name: 'Ardilla Roja',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#65a30d',
    rarityBg: '#ecfccb',
    basePrice: 40,
    minGrams: 280,
    maxGrams: 620,
    description: 'Ágil ardilla de los pinos que salta velozmente entre las ramas.',
    difficulty: { reticleSpeed: 1.0, evasion: 0.75, gainRate: 42, drainRate: 22 },
  },
  {
    slug: 'perdiz-roja',
    name: 'Perdiz Roja',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#65a30d',
    rarityBg: '#ecfccb',
    basePrice: 52,
    minGrams: 420,
    maxGrams: 650,
    description: 'Ave clásica de la sierra gaditana que arranca en vuelo corto y nervioso.',
    difficulty: { reticleSpeed: 1.15, evasion: 0.85, gainRate: 40, drainRate: 23 },
  },
  {
    slug: 'conejo-monte',
    name: 'Conejo de Monte',
    rarity: 'comun',
    rarityLabel: 'Común',
    rarityColor: '#16a34a',
    rarityBg: '#dcfce7',
    basePrice: 68,
    minGrams: 1100,
    maxGrams: 2600,
    description: 'Rápido conejo de matorral típico de la baja sierra.',
    difficulty: { reticleSpeed: 1.25, evasion: 0.95, gainRate: 38, drainRate: 25 },
  },
  {
    slug: 'escarabajo-dorado',
    name: 'Escarabajo Joya',
    rarity: 'comun',
    rarityLabel: 'Común · Insecto',
    rarityColor: '#0f766e',
    rarityBg: '#ccfbf1',
    basePrice: 62,
    minGrams: 8,
    maxGrams: 22,
    isInsect: true,
    description: 'Pequeño insecto metálico de reflejos verdes muy codiciado por coleccionistas.',
    difficulty: { reticleSpeed: 1.3, evasion: 1.0, gainRate: 38, drainRate: 24 },
  },

  // NORMAL
  {
    slug: 'liebre-iberica',
    name: 'Liebre Ibérica',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityColor: '#0284c7',
    rarityBg: '#e0f2fe',
    basePrice: 112,
    minGrams: 2100,
    maxGrams: 4300,
    description: 'Liebre veloz de campo abierto con gran capacidad de huida.',
    difficulty: { reticleSpeed: 1.75, evasion: 1.35, gainRate: 34, drainRate: 28 },
  },
  {
    slug: 'buho-real',
    name: 'Búho Real',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityColor: '#0284c7',
    rarityBg: '#e0f2fe',
    basePrice: 138,
    minGrams: 1800,
    maxGrams: 3900,
    description: 'Silenciosa rapaz de ojos ámbar que planea entre los alcornoques al caer la tarde.',
    difficulty: { reticleSpeed: 1.9, evasion: 1.48, gainRate: 32, drainRate: 30 },
  },
  {
    slug: 'zorro-comun',
    name: 'Zorro Común',
    rarity: 'normal',
    rarityLabel: 'Normal',
    rarityColor: '#2563eb',
    rarityBg: '#dbeafe',
    basePrice: 158,
    minGrams: 4800,
    maxGrams: 9500,
    description: 'Astuto zorro de pelaje rojizo que acecha en la espesura del pinar.',
    difficulty: { reticleSpeed: 2.1, evasion: 1.65, gainRate: 30, drainRate: 32 },
  },
  {
    slug: 'mantis-orquidea',
    name: 'Mantis Esmeralda',
    rarity: 'normal',
    rarityLabel: 'Normal · Insecto',
    rarityColor: '#0d9488',
    rarityBg: '#ccfbf1',
    basePrice: 175,
    minGrams: 12,
    maxGrams: 35,
    isInsect: true,
    description: 'Elegante mantis del sotobosque que salta de rama en rama con fintas rápidas.',
    difficulty: { reticleSpeed: 2.2, evasion: 1.75, gainRate: 30, drainRate: 32 },
  },

  // ÉPICO
  {
    slug: 'jabali-iberico',
    name: 'Jabalí Ibérico',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#7c3aed',
    rarityBg: '#ede9fe',
    basePrice: 410,
    minGrams: 45000,
    maxGrams: 98000,
    description: 'Robusto jabalí serrano de fuertes colmillos y carrera impredecible.',
    difficulty: { reticleSpeed: 2.85, evasion: 2.25, gainRate: 26, drainRate: 36 },
  },
  {
    slug: 'mariposa-nocturna',
    name: 'Polilla Emperatriz',
    rarity: 'epico',
    rarityLabel: 'Épico · Insecto',
    rarityColor: '#a21caf',
    rarityBg: '#fae8ff',
    basePrice: 455,
    minGrams: 18,
    maxGrams: 42,
    isInsect: true,
    description: 'Rarísima polilla luminiscente de alas violáceas con vuelo en zigzag.',
    difficulty: { reticleSpeed: 3.1, evasion: 2.5, gainRate: 25, drainRate: 38 },
  },
  {
    slug: 'lobo-iberico',
    name: 'Lobo Ibérico',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#7c3aed',
    rarityBg: '#ede9fe',
    basePrice: 510,
    minGrams: 28000,
    maxGrams: 46000,
    description: 'Cazador incansable de la sierra; aparece como una sombra veloz entre la bruma.',
    difficulty: { reticleSpeed: 3.2, evasion: 2.58, gainRate: 24, drainRate: 39 },
  },
  {
    slug: 'ciervo-comun',
    name: 'Ciervo Común',
    rarity: 'epico',
    rarityLabel: 'Épico',
    rarityColor: '#9333ea',
    rarityBg: '#f3e8ff',
    basePrice: 590,
    minGrams: 90000,
    maxGrams: 170000,
    description: 'Majestuoso ciervo macho con imponente cornamenta y saltos fugaces.',
    difficulty: { reticleSpeed: 3.3, evasion: 2.65, gainRate: 24, drainRate: 40 },
  },

  // LEGENDARIO
  {
    slug: 'lince-iberico',
    name: 'Lince Ibérico',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#d97706',
    rarityBg: '#fef3c7',
    basePrice: 660,
    minGrams: 12000,
    maxGrams: 24000,
    description: 'Felino fantasma de velocidad endiablada, un auténtico trofeo en el pinar.',
    difficulty: { reticleSpeed: 4.6, evasion: 3.8, gainRate: 20, drainRate: 45 },
  },
  {
    slug: 'aguila-imperial',
    name: 'Águila Imperial Ibérica',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#d97706',
    rarityBg: '#fef3c7',
    basePrice: 990,
    minGrams: 3200,
    maxGrams: 4900,
    description: 'Reina indiscutible de los cielos de Los Alcornocales; cae en picado como un rayo.',
    difficulty: { reticleSpeed: 4.8, evasion: 4.0, gainRate: 18, drainRate: 46 },
  },
  {
    slug: 'oso-pardo',
    name: 'Oso Pardo de la Sierra',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    rarityColor: '#b45309',
    rarityBg: '#ffedd5',
    basePrice: 1650,
    minGrams: 180000,
    maxGrams: 340000,
    description: 'Coloso legendario del pinar. Embiste y desaparece en un parpadeo.',
    difficulty: { reticleSpeed: 5.1, evasion: 4.3, gainRate: 16, drainRate: 50 },
  },

  // MÍTICO / EVENTOS ALEATORIOS SORPRESA
  {
    slug: 'luciernaga-astral',
    name: 'Luciérnaga Astral',
    rarity: 'mitico',
    rarityLabel: 'Mítico · Insecto',
    rarityColor: '#be185d',
    rarityBg: '#fce7f3',
    basePrice: 2080,
    minGrams: 5,
    maxGrams: 15,
    isInsect: true,
    eventTitle: '¡Evento: Enjambre de Estrellas!',
    description: 'Insecto celeste que brilla como una estrella fugaz en mitad del claro.',
    difficulty: { reticleSpeed: 5.2, evasion: 4.3, gainRate: 16, drainRate: 48 },
  },
  {
    slug: 'ciervo-albino',
    name: 'Ciervo Albino Sagrado',
    rarity: 'mitico',
    rarityLabel: 'Mítico · Evento',
    rarityColor: '#0369a1',
    rarityBg: '#e0f2fe',
    basePrice: 2150,
    minGrams: 110000,
    maxGrams: 195000,
    eventTitle: '¡Evento: Niebla Blanca!',
    description: 'Leyenda viva del bosque: aparece fugazmente envuelto en una bruma plateada.',
    difficulty: { reticleSpeed: 5.0, evasion: 4.2, gainRate: 16, drainRate: 48 },
  },
  {
    slug: 'ciervo-volante-oro',
    name: 'Ciervo Volante de Oro',
    rarity: 'mitico',
    rarityLabel: 'Mítico · Insecto',
    rarityColor: '#b45309',
    rarityBg: '#fef3c7',
    basePrice: 2860,
    minGrams: 28,
    maxGrams: 64,
    isInsect: true,
    eventTitle: '¡Evento: Reliquia del Pinar!',
    description: 'Majestuoso escarabajo dorado ancestral que solo sale en noches mágicas.',
    difficulty: { reticleSpeed: 5.3, evasion: 4.4, gainRate: 15, drainRate: 50 },
  },
  {
    slug: 'espiritu-alcornocal',
    name: 'Espíritu del Alcornocal',
    rarity: 'mitico',
    rarityLabel: 'Mítico · Evento',
    rarityColor: '#dc2626',
    rarityBg: '#fee2e2',
    basePrice: 3160,
    minGrams: 48000,
    maxGrams: 82000,
    eventTitle: '¡Evento: Luna Roja!',
    description: 'Enigmática criatura espectral de ojos carmesí nacida de las leyendas de Alcalá.',
    difficulty: { reticleSpeed: 5.4, evasion: 4.6, gainRate: 14, drainRate: 52 },
  },
  {
    slug: 'tormenta-lobo',
    name: 'Lobo de la Tempestad',
    rarity: 'legendario',
    rarityLabel: 'Legendario · Evento',
    rarityColor: '#2563eb',
    rarityBg: '#dbeafe',
    basePrice: 1550,
    minGrams: 42000,
    maxGrams: 68000,
    eventTitle: '¡Evento: Tormenta Eléctrica!',
    description: 'Lobezno alfa empapado por el rayo que solo caza bajo truenos y relámpagos.',
    difficulty: { reticleSpeed: 4.9, evasion: 4.1, gainRate: 16, drainRate: 46 },
  },
  {
    slug: 'aurora-zorro',
    name: 'Zorro de la Aurora',
    rarity: 'mitico',
    rarityLabel: 'Mítico · Evento',
    rarityColor: '#0d9488',
    rarityBg: '#ccfbf1',
    basePrice: 2770,
    minGrams: 5400,
    maxGrams: 9200,
    eventTitle: '¡Evento: Aurora Boreal!',
    description: 'Zorro celestial cuyo pelaje refleja las cortinas esmeralda del cielo nocturno.',
    difficulty: { reticleSpeed: 5.2, evasion: 4.5, gainRate: 14, drainRate: 50 },
  },
  {
    slug: 'fenix-ceniza',
    name: 'Fénix de la Ceniza',
    rarity: 'mitico',
    rarityLabel: 'Mítico · Evento',
    rarityColor: '#ea580c',
    rarityBg: '#ffedd5',
    basePrice: 2940,
    minGrams: 6200,
    maxGrams: 11800,
    eventTitle: '¡Evento: Eclipse Solar!',
    description: 'Ave legendaria de plumaje ígneo que desciende cuando la luna devora al sol.',
    difficulty: { reticleSpeed: 5.5, evasion: 4.7, gainRate: 13, drainRate: 52 },
  },
  {
    slug: 'nina-luna-sangre',
    name: 'La Niña de la Luna de Sangre',
    rarity: 'mitico',
    rarityLabel: 'Mítico · Terror',
    rarityColor: '#991b1b',
    rarityBg: '#fee2e2',
    basePrice: 3850,
    minGrams: 34000,
    maxGrams: 39000,
    eventTitle: '¡EVENTO: LUNA DE SANGRE!',
    description: 'Una aparición de pelo largo y vestido blanco avanza desde la niebla con las manos extendidas.',
    difficulty: { reticleSpeed: 5.6, evasion: 4.8, gainRate: 13, drainRate: 54 },
  },
];

export const HUNT_SPECIES_BY_SLUG = new Map(HUNT_SPECIES.map((s) => [s.slug, s]));

export interface HuntTargetParams {
  speedPctPerSec: number;
  changeMinSec: number;
  changeMaxSec: number;
  spookBoost: number;
  hitRadiusPct: number;
  spriteSize: number;
  showTrail: boolean;
}

export function getHuntTargetParams(species: HuntSpeciesDef): HuntTargetParams {
  if (species.rarity === 'mitico') {
    const isBug = Boolean(species.isInsect);
    return {
      speedPctPerSec: isBug ? 248 : 238,
      changeMinSec: 0.12,
      changeMaxSec: 0.21,
      spookBoost: 1.58,
      hitRadiusPct: isBug ? 4.8 : 4.5,
      spriteSize: isBug ? 42 : 46,
      showTrail: true,
    };
  }
  if (species.rarity === 'legendario') {
    const isBear = species.slug === 'oso-pardo';
    const isEagle = species.slug === 'aguila-imperial';
    return {
      speedPctPerSec: isBear ? 245 : isEagle ? 232 : 220,
      changeMinSec: 0.12,
      changeMaxSec: 0.22,
      spookBoost: 1.54,
      hitRadiusPct: isBear ? 4.6 : 4.9,
      spriteSize: 42,
      showTrail: true,
    };
  }
  if (species.rarity === 'epico') {
    const isDeer = species.slug === 'ciervo-comun';
    const isMoth = species.slug === 'mariposa-nocturna';
    return {
      speedPctPerSec: isDeer ? 142 : isMoth ? 138 : 126,
      changeMinSec: 0.22,
      changeMaxSec: 0.38,
      spookBoost: 1.38,
      hitRadiusPct: isMoth ? 8.2 : isDeer ? 7.5 : 8.0,
      spriteSize: 46,
      showTrail: true,
    };
  }
  if (species.rarity === 'normal') {
    const isFox = species.slug === 'zorro-comun';
    const isBug = Boolean(species.isInsect);
    return {
      speedPctPerSec: isBug ? 102 : isFox ? 98 : 86,
      changeMinSec: 0.35,
      changeMaxSec: 0.6,
      spookBoost: 1.28,
      hitRadiusPct: isBug ? 9.4 : isFox ? 9.0 : 9.6,
      spriteSize: 48,
      showTrail: false,
    };
  }
  // comun
  const isRabbit = species.slug === 'conejo-monte';
  const isBug = Boolean(species.isInsect);
  return {
    speedPctPerSec: isBug ? 72 : isRabbit ? 66 : 56,
    changeMinSec: 0.55,
    changeMaxSec: 0.9,
    spookBoost: 1.22,
    hitRadiusPct: isBug ? 11.2 : isRabbit ? 10.8 : 11.6,
    spriteSize: 52,
    showTrail: false,
  };
}

export const DEFAULT_HUNTING_SHOTGUN_SLUG = 'escopeta-basica';
export const HUNTING_AMMO_UNIT_PRICE = 6;
export const HUNTING_AMMO_STARTER_QTY = 8;
export const HUNTING_AMMO_MAX_STOCK = 240;
export const HUNTING_AMMO_PACKS = [1, 10, 25] as const;

export interface HuntingShotgunDef {
  slug: string;
  name: string;
  tier: 1 | 2 | 3 | 4;
  capacity: number;
  price: number;
  maxDurability: number; // 0 = infinite
  maxStackDurability: number;
  accentColor: string;
  description: string;
}

export const HUNTING_SHOTGUNS: HuntingShotgunDef[] = [
  {
    slug: 'escopeta-basica',
    name: 'Escopeta Básica',
    tier: 1,
    capacity: 2,
    price: 0,
    maxDurability: 0,
    maxStackDurability: 0,
    accentColor: '#4D7C0F',
    description: 'Escopeta clásica del pinar. Permite cargar 2 cartuchos por encuentro (usos ilimitados).',
  },
  {
    slug: 'escopeta-doble',
    name: 'Escopeta Doble Caño',
    tier: 2,
    capacity: 3,
    price: 620,
    maxDurability: 22,
    maxStackDurability: 66,
    accentColor: '#0284C7',
    description: 'Recámara reforzada con 3 balas por salida (+1 extra). Aguanta 22 usos.',
  },
  {
    slug: 'escopeta-semi',
    name: 'Escopeta Semiautomática',
    tier: 3,
    capacity: 4,
    price: 1450,
    maxDurability: 42,
    maxStackDurability: 126,
    accentColor: '#B45309',
    description: 'Escopeta avanzada con 4 balas por salida (+2 extra). Aguanta 42 usos.',
  },
  {
    slug: 'escopeta-maestra',
    name: 'Rifle Táctico del Alcornocal',
    tier: 4,
    capacity: 5,
    price: 2900,
    maxDurability: 65,
    maxStackDurability: 195,
    accentColor: '#7C3AED',
    description: 'Arma de precisión definitiva con 5 balas por salida (+3 extra). Aguanta 65 usos.',
  },
];

export const HUNTING_SHOTGUNS_BY_SLUG = new Map(HUNTING_SHOTGUNS.map((s) => [s.slug, s]));

export function createDefaultHuntingGearState() {
  return {
    equippedShotgunSlug: DEFAULT_HUNTING_SHOTGUN_SLUG,
    capacity: HUNTING_SHOTGUNS[0].capacity,
    ammo: HUNTING_AMMO_STARTER_QTY,
    ownedShotgunSlugs: [DEFAULT_HUNTING_SHOTGUN_SLUG],
    shotguns: HUNTING_SHOTGUNS.map((def) => ({
      slug: def.slug,
      usesLeft: def.maxDurability === 0 ? -1 : 0,
      maxDurability: def.maxDurability,
    })),
  };
}

export function rollRandomHuntCatch(): {
  species: HuntSpeciesDef;
  weightGrams: number;
  valueGzc: number;
} {
  const roll = Math.random() * 100;
  let targetRarity: HuntRarity = 'comun';
  if (roll < 7) targetRarity = 'mitico';
  else if (roll < 17) targetRarity = 'legendario';
  else if (roll < 30) targetRarity = 'epico';
  else if (roll < 60) targetRarity = 'normal';

  const candidates = HUNT_SPECIES.filter((s) => s.rarity === targetRarity);
  const species = candidates[Math.floor(Math.random() * candidates.length)] ?? HUNT_SPECIES[0];

  const weightGrams = Math.round(
    species.minGrams + Math.random() * (species.maxGrams - species.minGrams),
  );
  const weightRatio = (weightGrams - species.minGrams) / Math.max(1, species.maxGrams - species.minGrams);
  const valueGzc = Math.round(species.basePrice * (0.85 + weightRatio * 0.45));

  return { species, weightGrams, valueGzc };
}

// ============================================================
// SAFEHOUSE / CASA — CULTIVO INTERIOR & VENTA DE POLEN
// ============================================================

export const GROW_POT_COUNT = 3;
export const GROW_TOTAL_MS = 5 * 60 * 60 * 1000; // 5 hours total growth
export const GROW_WATER_DURATION_MS = 2.5 * 60 * 60 * 1000; // water lasts 2.5 hours
export const GROW_SEED_COST = 40; // GZC per seed planted
export const GROW_POLLEN_YIELD_MIN = 5;
export const GROW_POLLEN_YIELD_MAX = 7;
export const POLLEN_MIN_SELL_PRICE = 115; // GZC per gram
export const POLLEN_MAX_SELL_PRICE = 165; // GZC per gram
export const GROW_WATER_THRESHOLD_PCT = 85; // button enabled below 85%

/**
 * Computes a deterministic daily pollen buy offer (GZC/g) for each town NPC.
 * Resets daily at 10:00 h (Europe/Madrid) via `getDailyResetWindow().dayKey`,
 * ensuring the UI offer and server payout match exactly while spreading offers
 * from frugal neighbors to generous buyers.
 */
export function getNpcPollenUnitPrice(
  npcId: number,
  dayKey: string = getDailyResetWindow().dayKey,
): number {
  const safeCount = Math.max(1, TOWN_NPC_NAMES.length);
  const idx = ((Math.floor(Number(npcId) || 0) % safeCount) + safeCount) % safeCount;
  // Deterministic hash of the dayKey so daily rotations spread across all 12 neighbors
  let seed = 2166136261;
  for (let i = 0; i < dayKey.length; i++) {
    seed ^= dayKey.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  const offset = seed % safeCount;
  // Permute slot evenly (5 is coprime to 12) so every day covers the full min..max spectrum
  const rank = (idx * 5 + offset) % safeCount;
  const t = safeCount > 1 ? rank / (safeCount - 1) : 0.5;
  const base = POLLEN_MIN_SELL_PRICE + t * (POLLEN_MAX_SELL_PRICE - POLLEN_MIN_SELL_PRICE);
  return Math.max(
    POLLEN_MIN_SELL_PRICE,
    Math.min(POLLEN_MAX_SELL_PRICE, Math.round(base)),
  );
}

export function getPollenOfferTier(unitPrice: number): 'low' | 'mid' | 'high' {
  const span = Math.max(1, POLLEN_MAX_SELL_PRICE - POLLEN_MIN_SELL_PRICE);
  const ratio = (unitPrice - POLLEN_MIN_SELL_PRICE) / span;
  if (ratio >= 0.67) return 'high';
  if (ratio <= 0.33) return 'low';
  return 'mid';
}

export const TOWN_NPC_NAMES = [
  'Curro',
  'Lola',
  'Pepe',
  'Carmen',
  'Manolo',
  'Rocío',
  'Antonio',
  'Marisol',
  'Paco',
  'Isabel',
  'Rafael',
  'Encarni',
  'Paco el Leñador',
  'Marta la Minera',
  'Lucas el Surfista',
  'Sofía la Playera',
  'Mateo de El Prado',
];

export function getGrowPotStageFromProgress(
  isEmpty: boolean,
  progressPct: number,
): GrowPotStage {
  if (isEmpty) return 'empty';
  if (progressPct >= 100) return 'ready';
  if (progressPct >= 80) return 'flowering';
  if (progressPct >= 45) return 'veg';
  if (progressPct >= 20) return 'sprout';
  return 'seed';
}

export function getGrowPotStageLabel(stage: GrowPotStage): string {
  switch (stage) {
    case 'empty':
      return 'Vacía';
    case 'seed':
      return 'Semilla';
    case 'sprout':
      return 'Brote';
    case 'veg':
      return 'Crecimiento';
    case 'flowering':
      return 'Floración';
    case 'ready':
      return 'Lista para cortar';
  }
}

export function computeAdvancedPotState(
  row: {
    slotIndex: number;
    stage: string;
    plantedAt: Date | null;
    wateredAt: Date | null;
    lastComputedAt: Date | null;
    progressMs: number;
    waterLevelPct: number;
  },
  nowMs: number,
): {
  nextProgressMs: number;
  nextWaterPct: number;
  changed: boolean;
  info: GrowPotInfo;
} {
  if (row.stage === 'empty' || !row.plantedAt) {
    return {
      nextProgressMs: 0,
      nextWaterPct: 0,
      changed: false,
      info: {
        slotIndex: row.slotIndex,
        stage: 'empty',
        plantedAt: null,
        wateredAt: null,
        progressMs: 0,
        totalMs: GROW_TOTAL_MS,
        progressPct: 0,
        waterLevelPct: 0,
        needsWater: false,
        readyToHarvest: false,
        remainingMs: 0,
      },
    };
  }

  const prevMs = row.lastComputedAt ? row.lastComputedAt.getTime() : row.plantedAt.getTime();
  const elapsedMs = Math.max(0, nowMs - prevMs);
  const startWaterPct = Math.max(0, Math.min(100, row.waterLevelPct));
  const waterDrainRatePerMs = 100 / GROW_WATER_DURATION_MS;

  // Growth only advances while water > 0
  const msUntilDry = startWaterPct > 0 ? startWaterPct / waterDrainRatePerMs : 0;
  const effectiveGrowMs = Math.min(elapsedMs, msUntilDry);

  const rawProgressMs = Math.round(row.progressMs + effectiveGrowMs);
  const isComplete = rawProgressMs >= (GROW_TOTAL_MS - 30_000);
  const nextProgressMs = isComplete ? GROW_TOTAL_MS : Math.min(GROW_TOTAL_MS, rawProgressMs);
  const nextWaterPct = isComplete
    ? Math.max(0, Math.round(startWaterPct - elapsedMs * waterDrainRatePerMs))
    : Math.max(0, Math.round(startWaterPct - elapsedMs * waterDrainRatePerMs));

  const progressPct = isComplete
    ? 100
    : Math.max(0, Math.min(99, Math.floor((nextProgressMs / GROW_TOTAL_MS) * 100)));
  const stage = getGrowPotStageFromProgress(false, progressPct);
  const readyToHarvest = isComplete;
  const needsWater = !readyToHarvest && nextWaterPct <= 20;
  const remainingMs = isComplete ? 0 : Math.max(0, GROW_TOTAL_MS - nextProgressMs);
  const changed = nextProgressMs !== row.progressMs || nextWaterPct !== row.waterLevelPct;

  return {
    nextProgressMs,
    nextWaterPct,
    changed,
    info: {
      slotIndex: row.slotIndex,
      stage,
      plantedAt: row.plantedAt.toISOString(),
      wateredAt: row.wateredAt ? row.wateredAt.toISOString() : null,
      progressMs: nextProgressMs,
      totalMs: GROW_TOTAL_MS,
      progressPct,
      waterLevelPct: nextWaterPct,
      needsWater,
      readyToHarvest,
      remainingMs,
    },
  };
}

export function createDefaultGrowPots(): GrowPotInfo[] {
  return Array.from({ length: GROW_POT_COUNT }, (_, slotIndex) => ({
    slotIndex,
    stage: 'empty' as const,
    plantedAt: null,
    wateredAt: null,
    progressMs: 0,
    totalMs: GROW_TOTAL_MS,
    progressPct: 0,
    waterLevelPct: 0,
    needsWater: false,
    readyToHarvest: false,
    remainingMs: 0,
  }));
}

// ============================================================
// CONCESIONARIO Y TALLER DE COCHES
// ============================================================

export const CAR_MODELS: CarModelDef[] = [
  {
    slug: 'citroen-saxo',
    name: 'Citroën Saxo Gazuleño',
    brand: 'Citroën',
    style: 'compact',
    price: 6500,
    baseSpeed: 420,
    displayKmh: 125,
    defaultColor: '#2563EB',
    tagline: 'Compacto mítico para callejear por el Casco Histórico sin rozar un espejo.',
    unlockLevel: 1,
  },
  {
    slug: 'renault-clio',
    name: 'Renault Clio Alameda',
    brand: 'Renault',
    style: 'hatch',
    price: 11000,
    baseSpeed: 438,
    displayKmh: 140,
    defaultColor: '#DC2626',
    tagline: 'Ligero, nervioso en rotondas y un clásico en cada esquina de la Alameda.',
    unlockLevel: 1,
  },
  {
    slug: 'seat-leon-fr',
    name: 'Seat León FR Pinar',
    brand: 'SEAT',
    style: 'hatch',
    price: 18000,
    baseSpeed: 458,
    displayKmh: 158,
    defaultColor: '#F59E0B',
    tagline: 'Espíritu deportivo español con par de sobra para subir hacia la Plaza Alta.',
    unlockLevel: 1,
  },
  {
    slug: 'vw-golf-gti',
    name: 'Volkswagen Golf GTI Feria',
    brand: 'Volkswagen',
    style: 'coupe',
    price: 26000,
    baseSpeed: 478,
    displayKmh: 175,
    defaultColor: '#F8FAFC',
    tagline: 'Equilibrio alemán: preciso, elegante y muy respetado en la Zona Comercial.',
    unlockLevel: 1,
  },
  {
    slug: 'bmw-m3',
    name: 'BMW M3 Blancaazul',
    brand: 'BMW',
    style: 'sedan',
    price: 35000,
    baseSpeed: 500,
    displayKmh: 196,
    defaultColor: '#0EA5E9',
    tagline: 'Berlina deportiva de tracción trasera para cruzar el pueblo con clase.',
    unlockLevel: 1,
  },
  {
    slug: 'porsche-911',
    name: 'Porsche 911 Plaza Alta',
    brand: 'Porsche',
    style: 'coupe',
    price: 44000,
    baseSpeed: 522,
    displayKmh: 218,
    defaultColor: '#E11D48',
    tagline: 'Silueta legendaria trasera lista para dejar atrás cualquier atasco.',
    unlockLevel: 1,
  },
  {
    slug: 'lamborghini-huracan',
    name: 'Lamborghini Huracán Alcalá',
    brand: 'Lamborghini',
    style: 'supercar',
    price: 55000,
    baseSpeed: 545,
    displayKmh: 245,
    defaultColor: '#84CC16',
    tagline: 'La joya de la corona del concesionario: V10 afilado, rugido puro y prestigio máximo.',
    unlockLevel: 1,
  },
];

export const CAR_MODELS_BY_SLUG = new Map(CAR_MODELS.map((m) => [m.slug, m]));

export interface CarPaintOption {
  hex: string;
  name: string;
  price: number;
  finish: string;
}

export const CAR_PAINT_OPTIONS: CarPaintOption[] = [
  { hex: '#DC2626', name: 'Rojo Corsa', price: 10000, finish: 'Brillo' },
  { hex: '#2563EB', name: 'Azul Eléctrico', price: 10000, finish: 'Metalizado' },
  { hex: '#F8FAFC', name: 'Blanco Perla', price: 10000, finish: 'Nacár' },
  { hex: '#18181B', name: 'Negro Obsidiana', price: 11000, finish: 'Mate' },
  { hex: '#0EA5E9', name: 'Azul Blancaazul', price: 11000, finish: 'Metalizado' },
  { hex: '#F59E0B', name: 'Ámbar Gazuleño', price: 12000, finish: 'Perlada' },
  { hex: '#84CC16', name: 'Verde Lambo', price: 14000, finish: 'Tricapa' },
  { hex: '#7C3AED', name: 'Morado Medianoche', price: 14000, finish: 'Camaleón' },
  { hex: '#F97316', name: 'Naranja Circuito', price: 14000, finish: 'Satinado' },
  { hex: '#EC4899', name: 'Rosa Neón Show', price: 15000, finish: 'Edición Especial' },
];

export interface CarWheelOption {
  id: CarWheelStyle;
  name: string;
  description: string;
  price: number;
}

export const CAR_WHEEL_STYLES: CarWheelOption[] = [
  { id: 'steel', name: 'De Serie', description: 'Tapacubos originales de fábrica', price: 0 },
  { id: 'sport5', name: '5 Radios Sport', description: 'Aleación ligera deportiva', price: 12000 },
  { id: 'turbine', name: 'Turbina Aero', description: 'Aspas direccionales ventiladas', price: 16000 },
  { id: 'gold-mesh', name: 'Multirradio BBS', description: 'Diseño clásico de competición', price: 20000 },
  { id: 'carbon-aero', name: 'Forjadas Carbono Pro', description: 'Ultra ligeras con freno cerámico', price: 25000 },
];

export const CAR_RIM_COLORS: { hex: string; name: string; price: number }[] = [
  { hex: '#D6D3D1', name: 'Plata Aleación', price: 6000 },
  { hex: '#27272A', name: 'Negro Satinado', price: 7500 },
  { hex: '#FFFFFF', name: 'Blanco Rally', price: 7500 },
  { hex: '#EAB308', name: 'Dorado Racing', price: 9000 },
  { hex: '#B45309', name: 'Bronce Forjado', price: 9000 },
  { hex: '#EF4444', name: 'Rojo Brembo', price: 9500 },
];

export const CAR_SPOILER_TIERS: { level: number; name: string; description: string; price: number }[] = [
  { level: 0, name: 'Sin alerón', description: 'Trasera limpia de serie', price: 0 },
  { level: 1, name: 'Lip Urbano', description: 'Pestaña discreta en el portón', price: 10000 },
  { level: 2, name: 'Alerón Sport', description: 'Ala trasera elevada aerodinámica', price: 15000 },
  { level: 3, name: 'GT Carbono XL', description: 'Gran alerón racing con endplates', price: 22000 },
];

export const CAR_NEON_OPTIONS: { hex: string | null; name: string; price: number }[] = [
  { hex: null, name: 'Apagado', price: 0 },
  { hex: '#00E5FF', name: 'Cian Eléctrico', price: 14000 },
  { hex: '#EC4899', name: 'Rosa Feria', price: 14000 },
  { hex: '#22C55E', name: 'Verde Ácido', price: 15000 },
  { hex: '#F59E0B', name: 'Ámbar Fuego', price: 15000 },
  { hex: '#A855F7', name: 'Violeta UV', price: 16000 },
  { hex: '#EF4444', name: 'Rojo Diablo', price: 16000 },
];

export const CAR_TINT_TIERS: { level: number; name: string; description: string; price: number }[] = [
  { level: 0, name: 'Cristal y Espejos de Serie', description: 'Lunas transparentes y retrovisores a color', price: 0 },
  { level: 1, name: 'Ahumado Sport', description: 'Cristales tintados al 55% + espejos oscurecidos', price: 11000 },
  { level: 2, name: 'Negro Limusina + Espejos', description: 'Tintado total privacidad + espejos negro piano', price: 18000 },
];

export const CAR_ENGINE_TIERS: {
  level: number;
  name: string;
  description: string;
  speedBonus: number;
  kmhBonus: number;
  price: number;
}[] = [
  { level: 1, name: 'Motor de Serie', description: 'Potencia original homologada', speedBonus: 0, kmhBonus: 0, price: 0 },
  { level: 2, name: 'Stage 1 Admisión', description: '+15 km/h y mejor respuesta', speedBonus: 22, kmhBonus: 15, price: 15000 },
  { level: 3, name: 'Turbo Stage 2', description: '+30 km/h y aceleración rápida', speedBonus: 46, kmhBonus: 30, price: 22000 },
  { level: 4, name: 'Biturbo Competición', description: '+48 km/h · máxima potencia', speedBonus: 72, kmhBonus: 48, price: 30000 },
];

export const CAR_SUSPENSION_TIERS: {
  level: number;
  name: string;
  description: string;
  turnBonus: number;
  price: number;
}[] = [
  { level: 1, name: 'Suspensión de Serie', description: 'Altura cómoda para calles empedradas', turnBonus: 0, price: 0 },
  { level: 2, name: 'Muelles Rebajados', description: 'Baja la carrocería y mejora el paso por curva', turnBonus: 1.5, price: 12000 },
  { level: 3, name: 'Rosca Competición', description: 'Postura agresiva al ras y giro instantáneo', turnBonus: 3.0, price: 20000 },
];

export const CAR_EXHAUST_TIERS: {
  level: number;
  name: string;
  description: string;
  price: number;
}[] = [
  { level: 1, name: 'Escape Original', description: 'Salida única silenciosa', price: 0 },
  { level: 2, name: 'Doble Salida Cromada', description: 'Sonido grave y colas cromadas', price: 11000 },
  { level: 3, name: 'Cuádruple Titanio', description: 'Cuatro salidas racing con petardeo', price: 18000 },
];

export function computeEffectiveCarStats(
  model: CarModelDef,
  car: Pick<PlayerCarInfo, 'engineLevel' | 'suspensionLevel'>,
): { topSpeed: number; displayKmh: number; steerTurnRate: number } {
  const engineTier =
    CAR_ENGINE_TIERS.find((e) => e.level === car.engineLevel) ?? CAR_ENGINE_TIERS[0];
  const suspTier =
    CAR_SUSPENSION_TIERS.find((s) => s.level === car.suspensionLevel) ?? CAR_SUSPENSION_TIERS[0];
  return {
    topSpeed: model.baseSpeed + engineTier.speedBonus,
    displayKmh: model.displayKmh + engineTier.kmhBonus,
    steerTurnRate: 9.5 + suspTier.turnBonus,
  };
}

export interface CarHighwayBonus {
  tier: number;
  tierLabel: string;
  multiplier: number;
  bonusPctLabel: string;
  maxRunReward: number;
  dailyCap: number;
}

export const CAR_HIGHWAY_TIERS: Record<string, CarHighwayBonus> = {
  'citroen-saxo': {
    tier: 1,
    tierLabel: 'Gama Inicial',
    multiplier: 0.85,
    bonusPctLabel: '-15% (Gama baja)',
    maxRunReward: 380,
    dailyCap: 2500,
  },
  'renault-clio': {
    tier: 2,
    tierLabel: 'Gama Compacta',
    multiplier: 1.0,
    bonusPctLabel: 'Base (x1.00)',
    maxRunReward: 450,
    dailyCap: 2900,
  },
  'seat-leon-fr': {
    tier: 3,
    tierLabel: 'Gama Sport',
    multiplier: 1.15,
    bonusPctLabel: '+15% GZC',
    maxRunReward: 520,
    dailyCap: 3300,
  },
  'vw-golf-gti': {
    tier: 4,
    tierLabel: 'Gama GTI',
    multiplier: 1.3,
    bonusPctLabel: '+30% GZC',
    maxRunReward: 590,
    dailyCap: 3700,
  },
  'bmw-m3': {
    tier: 5,
    tierLabel: 'Gama Berlina M',
    multiplier: 1.45,
    bonusPctLabel: '+45% GZC',
    maxRunReward: 660,
    dailyCap: 4100,
  },
  'porsche-911': {
    tier: 6,
    tierLabel: 'Gama Supercoche',
    multiplier: 1.65,
    bonusPctLabel: '+65% GZC',
    maxRunReward: 750,
    dailyCap: 4600,
  },
  'lamborghini-huracan': {
    tier: 7,
    tierLabel: 'Gama Hipercoche',
    multiplier: 1.85,
    bonusPctLabel: '+85% GZC',
    maxRunReward: 840,
    dailyCap: 5200,
  },
};

export function getCarHighwayBonus(modelSlug?: string | null): CarHighwayBonus {
  if (modelSlug && CAR_HIGHWAY_TIERS[modelSlug]) {
    return CAR_HIGHWAY_TIERS[modelSlug];
  }
  return {
    tier: 2,
    tierLabel: 'Estándar',
    multiplier: 1.0,
    bonusPctLabel: 'Base (x1.00)',
    maxRunReward: 450,
    dailyCap: HIGHWAY_DAILY_GZC_CAP,
  };
}

export function computeHighwayRewardGzc(
  distanceMeters: number,
  dodgedCount: number,
  nearMissCount: number,
  modelSlug?: string | null,
  elapsedSec = 0,
): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 100) return 0;
  const bonus = getCarHighwayBonus(modelSlug);
  const safeTime = Math.max(
    0,
    Math.min(Number.isFinite(elapsedSec) ? elapsedSec : 0, distanceMeters / 36 + 2),
  );
  const distanceBase = distanceMeters / 20; // 50 GZC base per km
  const longRunBonus = Math.max(0, (distanceMeters - 1000) / 35); // extra per km past 1 km
  const timeBonus = safeTime * 1.5; // +1.5 GZC per active second driven
  const raw =
    (distanceBase + longRunBonus + timeBonus + dodgedCount * 3.5 + nearMissCount * 6) *
    bonus.multiplier;
  return Math.max(0, Math.min(bonus.maxRunReward, Math.round(raw)));
}

/**
 * Computes vehicle mechanical wear and fuel consumption strictly proportional to kilometers driven.
 * Crashing right at the start (<80 m) costs 0%, early crashes (~150-300 m) only 1-2%,
 * while full ~2.3-2.5 km runs consume ~16-18% (~5-6 long runs to empty).
 */
export function computeHighwayWearAndFuel(distanceMeters: number): {
  wearLostPct: number;
  fuelLostPct: number;
} {
  const safeDist = Math.max(0, Number.isFinite(distanceMeters) ? distanceMeters : 0);
  if (safeDist < 80) {
    return { wearLostPct: 0, fuelLostPct: 0 };
  }
  const km = safeDist / 1000;
  const wearLostPct = Math.min(45, Math.max(1, Math.round(km * 6.8)));
  const fuelLostPct = Math.min(45, Math.max(1, Math.round(km * 7.4)));
  return { wearLostPct, fuelLostPct };
}

/**
 * Computes repair and refueling cost in GZC strictly proportional to missing % and car tier.
 */
export function computeCarServiceCost(
  modelSlug: string | null | undefined,
  conditionPct: number,
  fuelPct: number,
): {
  repairCost: number;
  refuelCost: number;
  fullCost: number;
  needsRepair: boolean;
  needsRefuel: boolean;
} {
  const bonus = getCarHighwayBonus(modelSlug);
  const tierIndex = Math.max(0, bonus.tier - 1);
  const fullRepairBase = 120 + tierIndex * 55;
  const fullRefuelBase = 80 + tierIndex * 30;

  const missingCond = Math.max(0, Math.min(100, 100 - Math.round(conditionPct)));
  const missingFuel = Math.max(0, Math.min(100, 100 - Math.round(fuelPct)));

  const repairCost = missingCond > 0 ? Math.max(1, Math.round((fullRepairBase * missingCond) / 100)) : 0;
  const refuelCost = missingFuel > 0 ? Math.max(1, Math.round((fullRefuelBase * missingFuel) / 100)) : 0;

  return {
    repairCost,
    refuelCost,
    fullCost: repairCost + refuelCost,
    needsRepair: missingCond > 0,
    needsRefuel: missingFuel > 0,
  };
}

// ---------------------------------------------------------------------------
// Playa del Sur & Muelle de Alta Mar: Barcos, Motos de Agua & Surf 3D
// Economy balanced with daily limits proportional to vessel tier (10:00 h reset)
// ---------------------------------------------------------------------------

export const DEFAULT_SEA_VESSEL_SLUG = 'tabla-surf';
export const SEA_BASE_DAILY_CAP = 2600;
export const SEA_VOYAGE_COOLDOWN_SECONDS = 8;

export const SEA_VESSELS: SeaVesselDef[] = [
  {
    slug: 'tabla-surf',
    name: 'Tabla de Surf Clásica',
    category: 'surf',
    tier: 1,
    price: 0,
    speed: 235,
    turnRate: 5.2,
    waveJumpPower: 1.0,
    sharkImmune: false,
    hullColor: '#06B6D4',
    accentColor: '#FEF08A',
    multiplier: 1.0,
    maxRunReward: 2200,
    dailyCap: 2200,
    description: 'Tabla ligera gratuita de la Playa del Sur. Perfecta para cabalgar la rompiente y saltar crestas.',
  },
  {
    slug: 'tabla-pro',
    name: 'Tabla Pro Twin-Fin',
    category: 'surf',
    tier: 2,
    price: 1500,
    speed: 278,
    turnRate: 6.2,
    waveJumpPower: 1.28,
    sharkImmune: false,
    hullColor: '#F97316',
    accentColor: '#FFFFFF',
    multiplier: 1.25,
    maxRunReward: 2800,
    dailyCap: 2800,
    description: 'Fibra de carbono con doble quilla. Mayor impulso aéreo en saltos sobre las olas (+25% GZC).',
  },
  {
    slug: 'moto-agua',
    name: 'Moto de Agua Turbo',
    category: 'jetski',
    tier: 3,
    price: 5500,
    speed: 342,
    turnRate: 5.5,
    waveJumpPower: 1.18,
    sharkImmune: true,
    hullColor: '#0EA5E9',
    accentColor: '#FACC15',
    multiplier: 1.5,
    maxRunReward: 3500,
    dailyCap: 3500,
    description: 'Turbina deportiva muy veloz y ágil entre boyas. Protege del tiburón en el mar del mapa (+50% GZC).',
  },
  {
    slug: 'barco-pesca',
    name: 'Barco Pesquero Gazul',
    category: 'boat',
    tier: 4,
    price: 14000,
    speed: 305,
    turnRate: 4.1,
    waveJumpPower: 0.92,
    sharkImmune: true,
    hullColor: '#F8FAFC',
    accentColor: '#0369A1',
    multiplier: 1.85,
    maxRunReward: 4400,
    dailyCap: 4400,
    description: 'Casco marinero con radar de cardúmenes dorados y máxima estabilidad en oleaje (+85% GZC).',
  },
  {
    slug: 'yate-altura',
    name: 'Yate Deportivo de Altura',
    category: 'boat',
    tier: 5,
    price: 32000,
    speed: 378,
    turnRate: 4.7,
    waveJumpPower: 1.12,
    sharkImmune: true,
    hullColor: '#FEFCE8',
    accentColor: '#B91C1C',
    multiplier: 2.25,
    maxRunReward: 5400,
    dailyCap: 5400,
    description: 'Embarcación insignia del puerto de Alcalá: potencia bimotor, estela imperial y tope diario superior (+125% GZC).',
  },
];

export const SEA_VESSELS_BY_SLUG = new Map(SEA_VESSELS.map((v) => [v.slug, v]));

export function getSeaVesselDef(slug?: string | null): SeaVesselDef {
  return SEA_VESSELS_BY_SLUG.get(slug ?? DEFAULT_SEA_VESSEL_SLUG) ?? SEA_VESSELS[0];
}

export function computeSeaVoyageRewardGzc(params: {
  distanceMeters: number;
  rings: number;
  fishCaught: number;
  tricks: number;
  durationSec: number;
  vesselSlug?: string | null;
}): number {
  const vessel = getSeaVesselDef(params.vesselSlug);
  const safeDist = Math.max(0, Math.min(4500, Number.isFinite(params.distanceMeters) ? params.distanceMeters : 0));
  const safeRings = Math.max(0, Math.min(40, Math.round(params.rings || 0)));
  const safeFish = Math.max(0, Math.min(35, Math.round(params.fishCaught || 0)));
  const safeTricks = Math.max(0, Math.min(30, Math.round(params.tricks || 0)));
  const safeDur = Math.max(0, Math.min(90, Number.isFinite(params.durationSec) ? params.durationSec : 0));

  if (safeDist < 60 && safeRings === 0 && safeFish === 0) return 0;

  // Sin límite por partida única: el servidor aplica el tope diario del barco o tabla equipada.
  const baseRaw =
    safeDist * 0.18 +
    safeRings * 26 +
    safeFish * 34 +
    safeTricks * 28 +
    Math.min(45, safeDur) * 2.4;

  return Math.max(0, Math.round(baseRaw * vessel.multiplier));
}


