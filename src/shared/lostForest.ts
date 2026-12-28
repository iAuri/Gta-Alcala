export type LostForestRegionId =
  | 'sendero'
  | 'gigantes'
  | 'hadas'
  | 'ruinas'
  | 'pantano'
  | 'corazon'
  | 'dungeon_raices'
  | 'dungeon_aguas'
  | 'dungeon_niebla'
  | 'camara_final';

export interface LostForestRegionDef {
  id: LostForestRegionId;
  name: string;
  subtitle: string;
  color: string;
  fogColor: string;
  fogDensity: number;
  ambientHex: string;
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  center?: { x: number; z: number };
  isDungeon?: boolean;
}

export const LOST_FOREST_ENTRANCE_SPOT = {
  x: -2240,
  y: -415,
} as const;

export const LOST_FOREST_RETURN_SPOT = {
  x: -2240,
  y: -355,
} as const;

export const ALTAR_SELLOS_SPOT = {
  x: 0,
  z: 70,
} as const;

export const LOST_FOREST_ENEMY_KILL_GZC = 50;
// Internal server-enforced limit (never displayed in UI)
export const LOST_FOREST_ENEMY_DAILY_GZC_CAP = 5000;

function getMadridParts(date: Date): { y: number; m: number; d: number; hh: number; mm: number; ss: number } {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const pick = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
  const hh = pick('hour');
  return {
    y: pick('year'),
    m: pick('month'),
    d: pick('day'),
    hh: hh === 24 ? 0 : hh,
    mm: pick('minute'),
    ss: pick('second'),
  };
}

/** ISO week identifier (YYYY-Www) calculated in Europe/Madrid local calendar. */
export function getWeeklyResetKey(now = new Date()): string {
  const { y, m, d } = getMadridParts(now);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/** Returns ISO timestamp of the upcoming Monday 00:00 in Europe/Madrid (UTC offset adjusted). */
export function getNextWeeklyResetIso(now = new Date()): string {
  const { y, m, d, hh, mm, ss } = getMadridParts(now);
  const madridToday = new Date(Date.UTC(y, m - 1, d));
  const dow = madridToday.getUTCDay() || 7; // Mon=1 .. Sun=7
  const daysUntilNextMonday = 8 - dow;
  const elapsedTodayMs = (hh * 3600 + mm * 60 + ss) * 1000;
  const targetMs = now.getTime() - elapsedTodayMs + daysUntilNextMonday * 86400000;
  return new Date(targetMs).toISOString();
}

export function formatWeeklyCountdown(resetAtIso: string | null | undefined, nowMs = Date.now()): string {
  const target = resetAtIso ? Date.parse(resetAtIso) : Date.parse(getNextWeeklyResetIso(new Date(nowMs)));
  if (!Number.isFinite(target)) return '7d 0h 0m';
  const diff = Math.max(0, target - nowMs);
  const totalMin = Math.floor(diff / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function isWeeklyRewardId(rewardId: string): boolean {
  return (
    rewardId.startsWith('boss:') ||
    rewardId === 'altar:tres_sellos' ||
    rewardId.startsWith('trial:') ||
    rewardId === 'quest:q_main_sellos' ||
    rewardId === 'quest:q_main_altar' ||
    rewardId === 'quest:q_main_malvorn'
  );
}

export const LOST_FOREST_SOUNDTRACK_URL =
  '/assets/aistudio/Lost_Woods_Theme__Distant_Saria_s_Song_Ambience__Zelda_Ocarina_of_Time_Remake_OST__1_Hour__4K_AETrim1798462832048_a9ef5796.mp3';

export const LOST_FOREST_REGIONS: Record<LostForestRegionId, LostForestRegionDef> = {
  sendero: {
    id: 'sendero',
    name: 'El Sendero de los Susurros',
    subtitle: 'Donde la niebla borra el camino de vuelta',
    color: '#5fa86e',
    fogColor: '#1d3224',
    fogDensity: 0.0155,
    ambientHex: '#6a9b72',
    bounds: { minX: -28, maxX: 28, minZ: 34, maxZ: 100 },
    center: { x: 0, z: 66 },
  },
  gigantes: {
    id: 'gigantes',
    name: 'El Bosque de los Gigantes',
    subtitle: 'Troncos colosales que guardan cofres entre raíces',
    color: '#3f7d4d',
    fogColor: '#16291e',
    fogDensity: 0.0165,
    ambientHex: '#52805e',
    bounds: { minX: -102, maxX: -18, minZ: -26, maxZ: 56 },
    center: { x: -56, z: 14 },
  },
  hadas: {
    id: 'hadas',
    name: 'El Claro de las Hadas',
    subtitle: 'Manantiales luminosos y susurros de cristal',
    color: '#67e8f9',
    fogColor: '#17383a',
    fogDensity: 0.0115,
    ambientHex: '#7be3d6',
    bounds: { minX: 18, maxX: 102, minZ: -28, maxZ: 56 },
    center: { x: 56, z: 14 },
  },
  ruinas: {
    id: 'ruinas',
    name: 'Las Ruinas Olvidadas',
    subtitle: 'Columnas caídas y sellos de un reino antiguo',
    color: '#d4b46c',
    fogColor: '#252922',
    fogDensity: 0.0145,
    ambientHex: '#b3ab87',
    bounds: { minX: 18, maxX: 102, minZ: -102, maxZ: -28 },
    center: { x: 58, z: -64 },
  },
  pantano: {
    id: 'pantano',
    name: 'El Pantano de la Niebla',
    subtitle: 'Aguas someras, troncos podridos y ojos ocultos',
    color: '#7c9a6e',
    fogColor: '#1e2820',
    fogDensity: 0.023,
    ambientHex: '#6c7c66',
    bounds: { minX: -102, maxX: -18, minZ: -102, maxZ: -26 },
    center: { x: -58, z: -64 },
  },
  corazon: {
    id: 'corazon',
    name: 'El Corazón del Bosque',
    subtitle: 'El Gran Árbol Ancestral late bajo la sombra',
    color: '#f5c76e',
    fogColor: '#182b20',
    fogDensity: 0.012,
    ambientHex: '#8fba7b',
    bounds: { minX: -24, maxX: 24, minZ: -64, maxZ: 34 },
    center: { x: 0, z: -22 },
  },
  dungeon_raices: {
    id: 'dungeon_raices',
    name: 'Santuario de las Raíces',
    subtitle: 'Mazmorra I · El pulso subterráneo',
    color: '#84cc16',
    fogColor: '#121c12',
    fogDensity: 0.024,
    ambientHex: '#6e8c58',
    center: { x: -240, z: 0 },
    isDungeon: true,
  },
  dungeon_aguas: {
    id: 'dungeon_aguas',
    name: 'Templo de las Aguas',
    subtitle: 'Mazmorra II · Cámaras inundadas',
    color: '#38bdf8',
    fogColor: '#0e222e',
    fogDensity: 0.022,
    ambientHex: '#5ca7c7',
    center: { x: 240, z: 0 },
    isDungeon: true,
  },
  dungeon_niebla: {
    id: 'dungeon_niebla',
    name: 'Santuario de la Niebla',
    subtitle: 'Mazmorra III · Ilusiones y haces de luz',
    color: '#c084fc',
    fogColor: '#1b1629',
    fogDensity: 0.025,
    ambientHex: '#8c7cb5',
    center: { x: 0, z: -250 },
    isDungeon: true,
  },
  camara_final: {
    id: 'camara_final',
    name: 'La Cámara del Corazón',
    subtitle: 'El origen de la corrupción dormida',
    color: '#fbbf24',
    fogColor: '#16111c',
    fogDensity: 0.018,
    ambientHex: '#7d5a87',
    center: { x: 0, z: -470 },
    isDungeon: true,
  },
};

export const FOREST_WORLD_HALF = 112;

export function forestTerrainHeight(x: number, z: number): number {
  // Inside instanced dungeons & boss chamber use flat base level
  if (Math.abs(x) > 165 || z < -185) return 0;

  // Flat starting entrance trail
  const distTrail = Math.abs(x);
  const trailFlatten = z > 18 && z < 105 ? Math.max(0, 1 - distTrail / 12) : 0;

  // Sanctuary central clearing plateau around the Ancient Tree (0, -24)
  const distHeart = Math.hypot(x, z + 24);
  const heartFlat = Math.max(0, 1 - Math.max(0, distHeart - 14) / 14);

  // Fairy pond depression around (56, 14)
  const distPond = Math.hypot(x - 56, z - 14);
  const pondDip = distPond < 16 ? Math.cos((distPond / 16) * (Math.PI / 2)) * -1.45 : 0;

  // Swamp shallow basin around (-58, -64)
  const distSwamp = Math.hypot(x + 58, z + 64);
  const swampDip = distSwamp < 28 ? Math.cos((distSwamp / 28) * (Math.PI / 2)) * -0.58 : 0;

  // Ruins stone terrace around (58, -64)
  const distRuins = Math.hypot(x - 58, z + 64);
  const ruinsLift = distRuins < 24 ? Math.max(0, 1 - Math.max(0, distRuins - 14) / 10) * 1.1 : 0;

  // Natural gentle forest undulations
  const n1 = Math.sin(x * 0.048) * Math.cos(z * 0.042) * 1.35;
  const n2 = Math.sin(x * 0.11 + z * 0.09) * 0.45;
  const n3 = Math.cos(x * 0.023 - z * 0.027) * 1.65;

  // Outer perimeter mountain/cliff rim beyond playable boundary (90..120m)
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const rimRise = edgeDist > 92 ? Math.pow((edgeDist - 92) / 20, 1.8) * 14.5 : 0;

  const base = (n1 + n2 + n3) * (1 - trailFlatten * 0.85) * (1 - heartFlat * 0.9);
  const height = base * 0.65 + pondDip + swampDip + ruinsLift + rimRise;
  return Math.round(height * 100) / 100;
}

export function detectForestRegion(x: number, z: number): LostForestRegionId {
  if (x < -165) return 'dungeon_raices';
  if (x > 165) return 'dungeon_aguas';
  if (z < -380) return 'camara_final';
  if (z < -185) return 'dungeon_niebla';
  if (z >= 36 && Math.abs(x) <= 28) return 'sendero';
  if (Math.hypot(x, z + 24) < 26) return 'corazon';
  if (x < -14 && z < -24) return 'pantano';
  if (x > 14 && z < -24) return 'ruinas';
  if (x < -14) return 'gigantes';
  if (x > 14) return 'hadas';
  return 'sendero';
}

export type ForestWaterZone = {
  id: string;
  x: number;
  z: number;
  radius: number;
  level: number;
  deep: boolean;
  tint: string;
};

export const FOREST_WATER_ZONES: ForestWaterZone[] = [
  { id: 'fairy-pond', x: 56, z: 14, radius: 13.5, level: -0.28, deep: true, tint: '#28c7d4' },
  { id: 'swamp-west', x: -58, z: -64, radius: 22.5, level: -0.18, deep: false, tint: '#3b4f3a' },
  { id: 'temple-pool', x: 240, z: -12, radius: 16, level: -0.15, deep: false, tint: '#1f7aa1' },
];

export interface ForestItemDef {
  id: string;
  name: string;
  category: 'arma' | 'escudo' | 'herramienta' | 'consumible' | 'llave' | 'reliquia' | 'material';
  description: string;
  power?: number;
  heal?: number;
  buyPrice?: number;
  icon: string;
  color: string;
}

export const FOREST_ITEMS: Record<string, ForestItemDef> = {
  espada_guardabosques: {
    id: 'espada_guardabosques',
    name: 'Espada del Guardabosques',
    category: 'arma',
    description: 'Hoja equilibrada de acero antiguo forjada para despejar maleza y bestias.',
    power: 18,
    icon: 'sword',
    color: '#d4d4d8',
  },
  hoja_roble: {
    id: 'hoja_roble',
    name: 'Hoja de Roble Runico',
    category: 'arma',
    description: 'Espada tallada con vetas de savia petrificada. Inflige daño extra a criaturas vegetales.',
    power: 28,
    buyPrice: 2800,
    icon: 'sword',
    color: '#86efac',
  },
  filo_corazon: {
    id: 'filo_corazon',
    name: 'Filo del Corazón',
    category: 'arma',
    description: 'Arma legendaria imbuida con la luz del Gran Árbol Ancestral.',
    power: 44,
    icon: 'sparkles',
    color: '#fbbf24',
  },
  escudo_corteza: {
    id: 'escudo_corteza',
    name: 'Escudo de Corteza',
    category: 'escudo',
    description: 'Escudo ligero de madera reforzada capaz de desviar flechas y zarpazos.',
    power: 55,
    icon: 'shield',
    color: '#b47b4e',
  },
  escudo_runico: {
    id: 'escudo_runico',
    name: 'Escudo Rúnico',
    category: 'escudo',
    description: 'Tallado en piedra antigua; absorbe casi todo el impacto y refleja magia.',
    power: 82,
    buyPrice: 3200,
    icon: 'shield',
    color: '#67e8f9',
  },
  arco_tejo: {
    id: 'arco_tejo',
    name: 'Arco de Tejo Silvestre',
    category: 'herramienta',
    description: 'Permite atacar a distancia e impactar puntos débiles y cristales lejanos.',
    power: 22,
    icon: 'target',
    color: '#c08457',
  },
  reliquia_eco: {
    id: 'reliquia_eco',
    name: 'Reliquia del Eco',
    category: 'herramienta',
    description: 'Canaliza un pulso de luz que revela ilusiones, aturde enemigos y activa runas.',
    power: 26,
    icon: 'sun',
    color: '#fde047',
  },
  elixir_rocio: {
    id: 'elixir_rocio',
    name: 'Elixir de Rocío',
    category: 'consumible',
    description: 'Restaura 45 puntos de salud al instante.',
    heal: 45,
    buyPrice: 450,
    icon: 'flask',
    color: '#f87171',
  },
  nectar_hada: {
    id: 'nectar_hada',
    name: 'Néctar de Hada',
    category: 'consumible',
    description: 'Restaura toda la salud y llena el vigor.',
    heal: 100,
    buyPrice: 1200,
    icon: 'heart',
    color: '#f472b6',
  },
  flechas_pack: {
    id: 'flechas_pack',
    name: 'Carcaj de 10 Flechas',
    category: 'material',
    description: 'Munición de fresno con puntas de sílex para el Arco de Tejo.',
    buyPrice: 350,
    icon: 'arrow',
    color: '#d6d3d1',
  },
  llave_raiz: {
    id: 'llave_raiz',
    name: 'Llave de Raíz',
    category: 'llave',
    description: 'Abre la compuerta sellada del Santuario de las Raíces.',
    icon: 'key',
    color: '#a3e635',
  },
  llave_manantial: {
    id: 'llave_manantial',
    name: 'Llave del Manantial',
    category: 'llave',
    description: 'Desbloquea la esclusa interior del Templo de las Aguas.',
    icon: 'key',
    color: '#38bdf8',
  },
  llave_bruma: {
    id: 'llave_bruma',
    name: 'Llave de Bruma',
    category: 'llave',
    description: 'Abre la cámara espectral del Santuario de la Niebla.',
    icon: 'key',
    color: '#c084fc',
  },
  reliquia_raices: {
    id: 'reliquia_raices',
    name: 'Sello de las Raíces',
    category: 'reliquia',
    description: 'Uno de los tres sellos sagrados que abren la Cámara del Corazón.',
    icon: 'gem',
    color: '#84cc16',
  },
  reliquia_aguas: {
    id: 'reliquia_aguas',
    name: 'Sello de las Aguas',
    category: 'reliquia',
    description: 'Uno de los tres sellos sagrados que abren la Cámara del Corazón.',
    icon: 'gem',
    color: '#38bdf8',
  },
  reliquia_niebla: {
    id: 'reliquia_niebla',
    name: 'Sello de la Niebla',
    category: 'reliquia',
    description: 'Uno de los tres sellos sagrados que abren la Cámara del Corazón.',
    icon: 'gem',
    color: '#c084fc',
  },
  fragmento_reliquia: {
    id: 'fragmento_reliquia',
    name: 'Fragmento Ancestral',
    category: 'material',
    description: 'Pieza de bronce grabada con runas anteriores a Jerez.',
    icon: 'gem',
    color: '#f59e0b',
  },
  semilla_luz: {
    id: 'semilla_luz',
    name: 'Semilla de Luz',
    category: 'material',
    description: 'Resplandece con el vigor intacto del bosque primordial.',
    icon: 'leaf',
    color: '#4ade80',
  },
  piedra_runica: {
    id: 'piedra_runica',
    name: 'Piedra Rúnica',
    category: 'material',
    description: 'Canto tallado con signos de protección silvestre.',
    icon: 'hexagon',
    color: '#93c5fd',
  },
  hada_errante: {
    id: 'hada_errante',
    name: 'Hada Errante',
    category: 'material',
    description: 'Chispa benévola que acompaña al viajero y bendice su camino.',
    icon: 'sparkles',
    color: '#f9a8d4',
  },
  corazon_bosque: {
    id: 'corazon_bosque',
    name: 'El Corazón del Bosque',
    category: 'reliquia',
    description: 'Emblema supremo purificado tras derrotar a Malvorn.',
    icon: 'crown',
    color: '#fde047',
  },
  llave_arbol_ancestral: {
    id: 'llave_arbol_ancestral',
    name: 'Llave Ancestral del Corazón',
    category: 'llave',
    description: 'Forjada en el Altar de los Tres Sellos. Desbloquea la entrada interior del Gran Árbol Sabio.',
    icon: 'key',
    color: '#fde047',
  },
  corazon_sagrado: {
    id: 'corazon_sagrado',
    name: 'Corazón Sagrado',
    category: 'reliquia',
    description: 'Reliquia otorgada por el Altar Ancestral como prueba de tu valía ante el Gran Árbol.',
    icon: 'heart',
    color: '#fb7185',
  },
  seta_bosque: {
    id: 'seta_bosque',
    name: 'Seta del Bosque',
    category: 'consumible',
    description: 'Seta silvestre curativa. Úsala con el botón inferior derecho para recuperar 1 corazón.',
    icon: 'mushroom',
    color: '#ef4444',
    heal: 1,
  },
};

export interface ForestChestDef {
  id: string;
  label: string;
  region: LostForestRegionId;
  x: number;
  z: number;
  yOffset?: number;
  yaw?: number;
  rarity: 'normal' | 'especial' | 'secreto' | 'jefe';
  rewardGzc: number;
  items: { itemId: string; qty: number }[];
  arrows?: number;
  guardedByEnemyId?: string;
}

export const FOREST_CHESTS: ForestChestDef[] = [
  { id: 'c_sendero_1', label: 'Cofre del Viajero', region: 'sendero', x: -8.5, z: 74, yaw: 0.5, rarity: 'normal', rewardGzc: 600, items: [{ itemId: 'elixir_rocio', qty: 2 }], arrows: 6 },
  { id: 'c_sendero_2', label: 'Cofre del Tocón Viejo', region: 'sendero', x: 12.5, z: 54, yaw: -0.7, rarity: 'normal', rewardGzc: 750, items: [{ itemId: 'semilla_luz', qty: 2 }, { itemId: 'fragmento_reliquia', qty: 1 }] },
  { id: 'c_gigantes_1', label: 'Cofre de la Raíz Hueca', region: 'gigantes', x: -46, z: 26, yaw: 0.9, rarity: 'especial', rewardGzc: 1800, items: [{ itemId: 'arco_tejo', qty: 1 }], arrows: 12 },
  { id: 'c_gigantes_2', label: 'Cofre de los Troncos Altos', region: 'gigantes', x: -78, z: -2, yaw: 1.4, rarity: 'secreto', rewardGzc: 2200, items: [{ itemId: 'hoja_roble', qty: 1 }] },
  { id: 'c_gigantes_3', label: 'Cofre del Guardián Gigante', region: 'gigantes', x: -66, z: 36, yaw: 0.3, rarity: 'normal', rewardGzc: 1100, items: [{ itemId: 'elixir_rocio', qty: 2 }, { itemId: 'piedra_runica', qty: 1 }] },
  { id: 'c_hadas_1', label: 'Cofre del Sauce Luminoso', region: 'hadas', x: 76, z: 24, yaw: -1.1, rarity: 'normal', rewardGzc: 1000, items: [{ itemId: 'nectar_hada', qty: 1 }, { itemId: 'hada_errante', qty: 1 }] },
  { id: 'c_hadas_2', label: 'Cofre de la Cueva de la Cascada', region: 'hadas', x: 84, z: 0, yaw: -1.57, rarity: 'secreto', rewardGzc: 2600, items: [{ itemId: 'reliquia_eco', qty: 1 }, { itemId: 'fragmento_reliquia', qty: 2 }] },
  { id: 'c_ruinas_1', label: 'Cofre del Pórtico Caído', region: 'ruinas', x: 46, z: -56, yaw: 0.4, rarity: 'normal', rewardGzc: 1200, items: [{ itemId: 'piedra_runica', qty: 2 }], arrows: 8 },
  { id: 'c_ruinas_2', label: 'Cofre del Obelisco Solar', region: 'ruinas', x: 78, z: -80, yaw: -0.6, rarity: 'especial', rewardGzc: 2400, items: [{ itemId: 'escudo_runico', qty: 1 }] },
  { id: 'c_pantano_1', label: 'Cofre de los Juncos', region: 'pantano', x: -42, z: -52, yaw: 1.2, rarity: 'normal', rewardGzc: 1150, items: [{ itemId: 'elixir_rocio', qty: 2 }, { itemId: 'semilla_luz', qty: 2 }] },
  { id: 'c_pantano_2', label: 'Cofre Hundido', region: 'pantano', x: -78, z: -78, yaw: 0.8, rarity: 'especial', rewardGzc: 2100, items: [{ itemId: 'nectar_hada', qty: 1 }, { itemId: 'fragmento_reliquia', qty: 2 }] },
  { id: 'c_corazon_1', label: 'Cofre del Santuario Central', region: 'corazon', x: -12, z: -12, yaw: 0.4, rarity: 'especial', rewardGzc: 3000, items: [{ itemId: 'filo_corazon', qty: 1 }] },
  // Dungeon chests
  { id: 'c_dung_raices_key', label: 'Llave de Raíz', region: 'dungeon_raices', x: -262, z: 14, yaw: 1.57, rarity: 'especial', rewardGzc: 900, items: [{ itemId: 'llave_raiz', qty: 1 }] },
  { id: 'c_dung_aguas_key', label: 'Llave del Manantial', region: 'dungeon_aguas', x: 262, z: -6, yaw: -1.57, rarity: 'especial', rewardGzc: 1100, items: [{ itemId: 'llave_manantial', qty: 1 }] },
  { id: 'c_dung_niebla_key', label: 'Llave de Bruma', region: 'dungeon_niebla', x: -18, z: -242, yaw: 0.7, rarity: 'especial', rewardGzc: 1300, items: [{ itemId: 'llave_bruma', qty: 1 }] },
];

export interface ForestCollectibleDef {
  id: string;
  itemId: 'fragmento_reliquia' | 'semilla_luz' | 'piedra_runica' | 'hada_errante' | 'seta_bosque';
  region: LostForestRegionId;
  x: number;
  z: number;
  yOffset?: number;
}

export const FOREST_COLLECTIBLES: ForestCollectibleDef[] = [
  { id: 'col_1', itemId: 'semilla_luz', region: 'sendero', x: -4, z: 66 },
  { id: 'col_2', itemId: 'fragmento_reliquia', region: 'sendero', x: 9, z: 46 },
  { id: 'col_3', itemId: 'semilla_luz', region: 'gigantes', x: -34, z: 18 },
  { id: 'col_4', itemId: 'piedra_runica', region: 'gigantes', x: -58, z: -12 },
  { id: 'col_5', itemId: 'fragmento_reliquia', region: 'gigantes', x: -84, z: 24 },
  { id: 'col_6', itemId: 'hada_errante', region: 'hadas', x: 44, z: 20, yOffset: 1.1 },
  { id: 'col_7', itemId: 'hada_errante', region: 'hadas', x: 64, z: 4, yOffset: 1.2 },
  { id: 'col_8', itemId: 'semilla_luz', region: 'hadas', x: 38, z: 4 },
  { id: 'col_9', itemId: 'piedra_runica', region: 'ruinas', x: 34, z: -48 },
  { id: 'col_10', itemId: 'fragmento_reliquia', region: 'ruinas', x: 62, z: -44 },
  { id: 'col_11', itemId: 'piedra_runica', region: 'ruinas', x: 84, z: -60 },
  { id: 'col_12', itemId: 'semilla_luz', region: 'pantano', x: -34, z: -42 },
  { id: 'col_13', itemId: 'fragmento_reliquia', region: 'pantano', x: -64, z: -84 },
  { id: 'col_14', itemId: 'hada_errante', region: 'pantano', x: -82, z: -50, yOffset: 1.1 },
  { id: 'col_15', itemId: 'semilla_luz', region: 'corazon', x: 11, z: -12 },
  { id: 'col_16', itemId: 'hada_errante', region: 'corazon', x: -8, z: -34, yOffset: 1.2 },
  // Collectible healing mushrooms (1 mushroom = +1 heart via bottom-right button, zero free regen!)
  { id: 'col_seta_1', itemId: 'seta_bosque', region: 'sendero', x: -5.5, z: 80 },
  { id: 'col_seta_2', itemId: 'seta_bosque', region: 'sendero', x: 7.5, z: 68 },
  { id: 'col_seta_3', itemId: 'seta_bosque', region: 'sendero', x: -11, z: 52 },
  { id: 'col_seta_4', itemId: 'seta_bosque', region: 'gigantes', x: -28, z: 22 },
  { id: 'col_seta_5', itemId: 'seta_bosque', region: 'gigantes', x: -56, z: 16 },
  { id: 'col_seta_6', itemId: 'seta_bosque', region: 'gigantes', x: -68, z: 4 },
  { id: 'col_seta_7', itemId: 'seta_bosque', region: 'hadas', x: 28, z: 24 },
  { id: 'col_seta_8', itemId: 'seta_bosque', region: 'hadas', x: 56, z: 16 },
  { id: 'col_seta_9', itemId: 'seta_bosque', region: 'hadas', x: 70, z: -6 },
  { id: 'col_seta_10', itemId: 'seta_bosque', region: 'ruinas', x: 28, z: -34 },
  { id: 'col_seta_11', itemId: 'seta_bosque', region: 'ruinas', x: 52, z: -62 },
  { id: 'col_seta_12', itemId: 'seta_bosque', region: 'ruinas', x: 66, z: -76 },
  { id: 'col_seta_13', itemId: 'seta_bosque', region: 'pantano', x: -26, z: -36 },
  { id: 'col_seta_14', itemId: 'seta_bosque', region: 'pantano', x: -58, z: -64 },
  { id: 'col_seta_15', itemId: 'seta_bosque', region: 'corazon', x: -10, z: 4 },
  { id: 'col_seta_16', itemId: 'seta_bosque', region: 'corazon', x: 10, z: 2 },
  // Inside dungeons before boss gates
  { id: 'col_seta_d1', itemId: 'seta_bosque', region: 'dungeon_raices', x: -246, z: 4 },
  { id: 'col_seta_d2', itemId: 'seta_bosque', region: 'dungeon_raices', x: -234, z: 4 },
  { id: 'col_seta_d3', itemId: 'seta_bosque', region: 'dungeon_aguas', x: 234, z: 4 },
  { id: 'col_seta_d4', itemId: 'seta_bosque', region: 'dungeon_aguas', x: 246, z: 4 },
  { id: 'col_seta_d5', itemId: 'seta_bosque', region: 'dungeon_niebla', x: -6, z: -246 },
  { id: 'col_seta_d6', itemId: 'seta_bosque', region: 'dungeon_niebla', x: 6, z: -246 },
  { id: 'col_seta_f1', itemId: 'seta_bosque', region: 'camara_final', x: -12, z: -452 },
  { id: 'col_seta_f2', itemId: 'seta_bosque', region: 'camara_final', x: 12, z: -452 },
];

export interface ForestPortalDef {
  id: string;
  label: string;
  fromRegion: LostForestRegionId;
  toRegion: LostForestRegionId;
  x: number;
  z: number;
  destX: number;
  destZ: number;
  destYaw: number;
  requiresRelics?: number;
  requiresKey?: string;
  kind: 'exit' | 'dungeon' | 'boss';
  color: string;
}

export const FOREST_PORTALS: ForestPortalDef[] = [
  // Exit back to Jerez
  { id: 'exit_to_jerez', label: 'Volver a Jerez de la Frontera', fromRegion: 'sendero', toRegion: 'sendero', x: 0, z: 96, destX: 0, destZ: 92, destYaw: 0, kind: 'exit', color: '#f59e0b' },
  // Overworld -> Dungeons
  { id: 'enter_raices', label: 'Entrar al Santuario de las Raíces', fromRegion: 'gigantes', toRegion: 'dungeon_raices', x: -72, z: 12, destX: -240, destZ: 28, destYaw: 0, kind: 'dungeon', color: '#84cc16' },
  { id: 'exit_raices', label: 'Salir al Bosque de los Gigantes', fromRegion: 'dungeon_raices', toRegion: 'gigantes', x: -240, z: 33, destX: -66, destZ: 12, destYaw: -Math.PI / 2, kind: 'dungeon', color: '#84cc16' },
  { id: 'enter_aguas', label: 'Entrar al Templo de las Aguas', fromRegion: 'hadas', toRegion: 'dungeon_aguas', x: 80, z: 14, destX: 240, destZ: 28, destYaw: 0, kind: 'dungeon', color: '#38bdf8' },
  { id: 'exit_aguas', label: 'Salir al Claro de las Hadas', fromRegion: 'dungeon_aguas', toRegion: 'hadas', x: 240, z: 33, destX: 72, destZ: 14, destYaw: Math.PI / 2, kind: 'dungeon', color: '#38bdf8' },
  { id: 'enter_niebla', label: 'Entrar al Santuario de la Niebla', fromRegion: 'ruinas', toRegion: 'dungeon_niebla', x: 58, z: -86, destX: 0, destZ: -222, destYaw: 0, kind: 'dungeon', color: '#c084fc' },
  { id: 'exit_niebla', label: 'Salir a las Ruinas Olvidadas', fromRegion: 'dungeon_niebla', toRegion: 'ruinas', x: 0, z: -217, destX: 58, destZ: -78, destYaw: Math.PI, kind: 'dungeon', color: '#c084fc' },
  // Final Boss Chamber directly inside the Great Ancient Tree mouth!
  { id: 'enter_final', label: 'Entrar al Interior del Gran Árbol', fromRegion: 'corazon', toRegion: 'camara_final', x: 0, z: -16, destX: 0, destZ: -444, destYaw: 0, requiresRelics: 3, requiresKey: 'llave_arbol_ancestral', kind: 'boss', color: '#fbbf24' },
  { id: 'exit_final', label: 'Regresar al Corazón del Bosque', fromRegion: 'camara_final', toRegion: 'corazon', x: 0, z: -439, destX: 0, destZ: -10, destYaw: Math.PI, kind: 'dungeon', color: '#fbbf24' },
];

export interface ForestNpcDef {
  id: string;
  name: string;
  role: string;
  region: LostForestRegionId;
  x: number;
  z: number;
  cloakColor: string;
  accentColor: string;
  isTree?: boolean;
  isMerchant?: boolean;
}

export const FOREST_NPCS: ForestNpcDef[] = [
  { id: 'npc_orel', name: 'Viejo Orel', role: 'Guardián del Sendero', region: 'sendero', x: 4.5, z: 76, cloakColor: '#2d4a35', accentColor: '#d4b46c' },
  { id: 'npc_lina', name: 'Lina la Cartógrafa', role: 'Exploradora Perdida', region: 'gigantes', x: -34, z: 32, cloakColor: '#8c4a2f', accentColor: '#f3d8a0' },
  { id: 'npc_sira', name: 'Sira', role: 'Guía del Claro', region: 'hadas', x: 46, z: 24, cloakColor: '#2a8f94', accentColor: '#a5f3fc' },
  { id: 'npc_bram', name: 'Bram el Buhonero', role: 'Comerciante Errante', region: 'hadas', x: 34, z: 36, cloakColor: '#5b3a66', accentColor: '#fbbf24', isMerchant: true },
  { id: 'npc_nera', name: 'Abuela Nera', role: 'Cronista de las Ruinas', region: 'ruinas', x: 40, z: -42, cloakColor: '#4a453c', accentColor: '#e7d5a8' },
  { id: 'npc_aurelio', name: 'Aurelio, el Árbol Sabio', role: 'Memoria del Bosque', region: 'corazon', x: 0, z: -24, cloakColor: '#4a3525', accentColor: '#fde047', isTree: true },
];

export interface ForestQuestDef {
  id: string;
  title: string;
  kind: 'principal' | 'secundaria';
  description: string;
  rewardGzc: number;
  rewardItems?: { itemId: string; qty: number }[];
}

export const FOREST_QUESTS: ForestQuestDef[] = [
  {
    id: 'q_main_sellos',
    title: 'Los Tres Sellos del Bosque',
    kind: 'principal',
    description: 'Cruza los tres portales antiguos (Gigantes, Claro de las Hadas y Ruinas), supera sus desafíos y derrota a sus guardianes para obtener los tres Sellos.',
    rewardGzc: 5000,
  },
  {
    id: 'q_main_altar',
    title: 'La Ofrenda del Altar Ancestral',
    kind: 'principal',
    description: 'Con los tres Sellos en tu alforja, regresa al Altar de los Tres Sellos en el Sendero de los Susurros para forjar la Llave Ancestral del Corazón.',
    rewardGzc: 3500,
    rewardItems: [
      { itemId: 'llave_arbol_ancestral', qty: 1 },
      { itemId: 'corazon_sagrado', qty: 1 },
    ],
  },
  {
    id: 'q_main_malvorn',
    title: 'Purificar el Gran Árbol',
    kind: 'principal',
    description: 'Usa la Llave Ancestral del Corazón en la entrada del Gran Árbol Sabio (Aurelio) y derrota a Malvorn, la Raíz Sombría.',
    rewardGzc: 12000,
    rewardItems: [{ itemId: 'corazon_bosque', qty: 1 }],
  },
  {
    id: 'q_side_semillas',
    title: 'Semillas de Esperanza',
    kind: 'secundaria',
    description: 'Lleva 3 Semillas de Luz al Viejo Orel en el Sendero de los Susurros.',
    rewardGzc: 1500,
    rewardItems: [{ itemId: 'nectar_hada', qty: 1 }],
  },
  {
    id: 'q_side_ruinas',
    title: 'Ecos de Piedra',
    kind: 'secundaria',
    description: 'Reúne 3 Piedras Rúnicas para Abuela Nera en las Ruinas Olvidadas.',
    rewardGzc: 2000,
    rewardItems: [{ itemId: 'elixir_rocio', qty: 2 }],
  },
  {
    id: 'q_side_ciervo',
    title: 'El Suspiro del Ciervo Espectral',
    kind: 'secundaria',
    description: 'Quédate completamente quieto en el bosque y observa la criatura secreta que solo confía en el silencio.',
    rewardGzc: 2500,
  },
];

export type ForestEnemyKind =
  | 'trasgo'
  | 'guerrero_corteza'
  | 'bestia_musgosa'
  | 'polilla'
  | 'murcielago'
  | 'planta_fauce'
  | 'hongo_espora'
  | 'guardian_piedra'
  | 'caballero_etereo'
  | 'boss_raices'
  | 'boss_aguas'
  | 'boss_niebla'
  | 'boss_malvorn';

export interface ForestEnemySpawnDef {
  id: string;
  name: string;
  kind: ForestEnemyKind;
  region: LostForestRegionId;
  x: number;
  z: number;
  maxHp: number;
  damage: number;
  speed: number;
  patrolRadius: number;
  isBoss?: boolean;
  rewardGzc?: number;
  relicItemId?: string;
}

export const FOREST_ENEMY_SPAWNS: ForestEnemySpawnDef[] = [
  // Sendero (gentle intro)
  { id: 'e_send_1', name: 'Trasgo del Musgo', kind: 'trasgo', region: 'sendero', x: -7, z: 54, maxHp: 46, damage: 9, speed: 4.2, patrolRadius: 6 },
  { id: 'e_send_2', name: 'Polilla Luminosa', kind: 'polilla', region: 'sendero', x: 10, z: 62, maxHp: 34, damage: 8, speed: 5.0, patrolRadius: 7 },
  // Gigantes
  { id: 'e_gig_1', name: 'Guerrero Corteza', kind: 'guerrero_corteza', region: 'gigantes', x: -44, z: 8, maxHp: 85, damage: 15, speed: 3.6, patrolRadius: 8 },
  { id: 'e_gig_2', name: 'Bestia Musgosa', kind: 'bestia_musgosa', region: 'gigantes', x: -64, z: -4, maxHp: 96, damage: 17, speed: 5.2, patrolRadius: 10 },
  { id: 'e_gig_3', name: 'Planta Fauce', kind: 'planta_fauce', region: 'gigantes', x: -50, z: 24, maxHp: 58, damage: 14, speed: 0, patrolRadius: 0 },
  { id: 'e_gig_4', name: 'Trasgo del Musgo', kind: 'trasgo', region: 'gigantes', x: -74, z: 28, maxHp: 52, damage: 11, speed: 4.4, patrolRadius: 7 },
  // Hadas (mostly peaceful, 1 playful wisp edge)
  { id: 'e_had_1', name: 'Polilla Luminosa', kind: 'polilla', region: 'hadas', x: 74, z: 30, maxHp: 38, damage: 9, speed: 4.8, patrolRadius: 6 },
  // Ruinas
  { id: 'e_rui_1', name: 'Guardián de Piedra', kind: 'guardian_piedra', region: 'ruinas', x: 52, z: -56, maxHp: 110, damage: 19, speed: 3.0, patrolRadius: 8 },
  { id: 'e_rui_2', name: 'Caballero Etéreo', kind: 'caballero_etereo', region: 'ruinas', x: 68, z: -72, maxHp: 95, damage: 18, speed: 4.4, patrolRadius: 9 },
  { id: 'e_rui_3', name: 'Murciélago de Umbría', kind: 'murcielago', region: 'ruinas', x: 48, z: -76, maxHp: 42, damage: 10, speed: 6.2, patrolRadius: 9 },
  // Pantano
  { id: 'e_pan_1', name: 'Hongo Espora', kind: 'hongo_espora', region: 'pantano', x: -46, z: -54, maxHp: 64, damage: 14, speed: 1.6, patrolRadius: 4 },
  { id: 'e_pan_2', name: 'Planta Fauce', kind: 'planta_fauce', region: 'pantano', x: -64, z: -58, maxHp: 68, damage: 16, speed: 0, patrolRadius: 0 },
  { id: 'e_pan_3', name: 'Bestia Musgosa', kind: 'bestia_musgosa', region: 'pantano', x: -72, z: -72, maxHp: 105, damage: 18, speed: 5.0, patrolRadius: 10 },
  { id: 'e_pan_4', name: 'Trasgo del Musgo', kind: 'trasgo', region: 'pantano', x: -50, z: -78, maxHp: 56, damage: 12, speed: 4.6, patrolRadius: 8 },
  // Dungeon 1: Santuario de las Raíces
  { id: 'e_dr_1', name: 'Guerrero Corteza', kind: 'guerrero_corteza', region: 'dungeon_raices', x: -240, z: 12, maxHp: 88, damage: 15, speed: 3.7, patrolRadius: 5 },
  { id: 'e_dr_2', name: 'Planta Fauce', kind: 'planta_fauce', region: 'dungeon_raices', x: -252, z: 4, maxHp: 60, damage: 14, speed: 0, patrolRadius: 0 },
  { id: 'boss_raices', name: 'Gólem de Corteza', kind: 'boss_raices', region: 'dungeon_raices', x: -240, z: -22, maxHp: 280, damage: 22, speed: 3.8, patrolRadius: 8, isBoss: true, rewardGzc: 4500, relicItemId: 'reliquia_raices' },
  // Dungeon 2: Templo de las Aguas
  { id: 'e_da_1', name: 'Polilla Luminosa', kind: 'polilla', region: 'dungeon_aguas', x: 230, z: 6, maxHp: 46, damage: 11, speed: 5.4, patrolRadius: 6 },
  { id: 'e_da_2', name: 'Guardián de Piedra', kind: 'guardian_piedra', region: 'dungeon_aguas', x: 248, z: 10, maxHp: 105, damage: 17, speed: 3.2, patrolRadius: 6 },
  { id: 'boss_aguas', name: 'Náyade de Obsidiana', kind: 'boss_aguas', region: 'dungeon_aguas', x: 240, z: -22, maxHp: 320, damage: 24, speed: 4.8, patrolRadius: 9, isBoss: true, rewardGzc: 5200, relicItemId: 'reliquia_aguas' },
  // Dungeon 3: Santuario de la Niebla
  { id: 'e_dn_1', name: 'Caballero Etéreo', kind: 'caballero_etereo', region: 'dungeon_niebla', x: 10, z: -244, maxHp: 100, damage: 19, speed: 4.6, patrolRadius: 6 },
  { id: 'e_dn_2', name: 'Murciélago de Umbría', kind: 'murcielago', region: 'dungeon_niebla', x: -12, z: -252, maxHp: 50, damage: 12, speed: 6.4, patrolRadius: 7 },
  { id: 'boss_niebla', name: 'Espectro del Velo', kind: 'boss_niebla', region: 'dungeon_niebla', x: 0, z: -274, maxHp: 360, damage: 26, speed: 5.3, patrolRadius: 10, isBoss: true, rewardGzc: 6000, relicItemId: 'reliquia_niebla' },
  // Final Boss: Cámara del Corazón
  { id: 'boss_malvorn', name: 'Malvorn, la Raíz Sombría', kind: 'boss_malvorn', region: 'camara_final', x: 0, z: -474, maxHp: 680, damage: 30, speed: 4.3, patrolRadius: 12, isBoss: true, rewardGzc: 12000, relicItemId: 'corazon_bosque' },
];

export interface ForestInscriptionDef {
  id: string;
  title: string;
  text: string;
  x: number;
  z: number;
}

export const FOREST_INSCRIPTIONS: ForestInscriptionDef[] = [
  { id: 'ins_1', title: 'Estela de Entrada', text: '«Cuando el eco del bosque te llama, tres sellos duermen: la raíz, el agua y el velo.»', x: -5, z: 82 },
  { id: 'ins_2', title: 'Inscripción del Gigante', text: '«Aquí cayeron los primeros vigías. Quien enciende las tres runas despierta la senda subterránea.»', x: -62, z: 8 },
  { id: 'ins_3', title: 'Piedra de las Ruinas', text: '«Bajo el árbol dorado no hay tierra muerta: hay un antiguo espíritu encadenado por la envidia de Malvorn.»', x: 56, z: -74 },
  { id: 'ins_4', title: 'Epitafio del Pantano', text: '«La quietud vence al ruido. Quien aguarda inmóvil escucha pasos de plata.»', x: -52, z: -38 },
];

export interface LostForestSaveState {
  version: number;
  introSeen: boolean;
  hp: number;
  maxHp: number;
  stamina: number;
  arrows: number;
  equippedWeapon: string;
  equippedShield: string;
  activeTool: 'weapon' | 'bow' | 'relic';
  inventory: Record<string, number>;
  checkpoint: { region: LostForestRegionId; x: number; z: number; yaw: number };
  position: { region: LostForestRegionId; x: number; z: number; yaw: number };
  discoveredRegions: LostForestRegionId[];
  fogCells: string[];
  openedChests: string[];
  collectedItems: string[];
  defeatedBosses: string[];
  claimedRewards: string[];
  solvedPuzzles: string[];
  readInscriptions: string[];
  activeQuests: string[];
  completedQuests: string[];
  metNpcs: string[];
  spiritDeerSeen: boolean;
  endingSeen: boolean;
  altarUnlocked: boolean;
  dungeonVariants: Record<string, number>;
  dungeonTrialClears: string[];
  weeklyResetKey?: string;
  weeklyCompletedAt?: string | null;
  weeklyResetAt?: string | null;
  stats: {
    enemiesDefeated: number;
    chestsOpened: number;
    deaths: number;
  };
  updatedAt: string;
}

export function createInitialLostForestState(): LostForestSaveState {
  return {
    version: 1,
    introSeen: false,
    hp: 3,
    maxHp: 3,
    stamina: 100,
    arrows: 12,
    equippedWeapon: 'espada_guardabosques',
    equippedShield: 'escudo_corteza',
    activeTool: 'weapon',
    inventory: {
      espada_guardabosques: 1,
      escudo_corteza: 1,
    },
    checkpoint: { region: 'sendero', x: 0, z: 86, yaw: 0 },
    position: { region: 'sendero', x: 0, z: 86, yaw: 0 },
    discoveredRegions: ['sendero'],
    fogCells: ['0,8'],
    openedChests: [],
    collectedItems: [],
    defeatedBosses: [],
    claimedRewards: [],
    solvedPuzzles: [],
    readInscriptions: [],
    activeQuests: ['q_main_sellos'],
    completedQuests: [],
    metNpcs: [],
    spiritDeerSeen: false,
    endingSeen: false,
    altarUnlocked: false,
    dungeonVariants: {
      dungeon_raices: 0,
      dungeon_aguas: 1,
      dungeon_niebla: 2,
    },
    dungeonTrialClears: [],
    weeklyResetKey: getWeeklyResetKey(),
    weeklyCompletedAt: null,
    weeklyResetAt: getNextWeeklyResetIso(),
    stats: { enemiesDefeated: 0, chestsOpened: 0, deaths: 0 },
    updatedAt: new Date().toISOString(),
  };
}

function clampStringList(arr: unknown, maxLen = 200): string[] {
  if (!Array.isArray(arr)) return [];
  const out = new Set<string>();
  for (const v of arr) {
    if (typeof v === 'string' && v.length > 0 && v.length <= 64) {
      out.add(v);
      if (out.size >= maxLen) break;
    }
  }
  return Array.from(out);
}

export function sanitizeLostForestSavePatch(
  raw: unknown,
  current: LostForestSaveState,
): LostForestSaveState {
  if (!raw || typeof raw !== 'object') return current;
  const src = raw as Partial<LostForestSaveState>;
  const safeRegion = (r: unknown, fallback: LostForestRegionId): LostForestRegionId =>
    typeof r === 'string' && r in LOST_FOREST_REGIONS ? (r as LostForestRegionId) : fallback;

  const inv: Record<string, number> = { ...current.inventory };
  if (src.inventory && typeof src.inventory === 'object') {
    for (const [k, v] of Object.entries(src.inventory)) {
      if (k in FOREST_ITEMS && typeof v === 'number' && Number.isFinite(v)) {
        inv[k] = Math.max(0, Math.min(99, Math.floor(v)));
      }
    }
  }

  // Always preserve at least starter weapon & shield
  if (!inv.espada_guardabosques) inv.espada_guardabosques = 1;
  if (!inv.escudo_corteza) inv.escudo_corteza = 1;

  // Strict 3-heart system (converts legacy 100-HP saves cleanly to 1..3 hearts!)
  const maxHp = 3;
  let hp = current.hp > 3 ? Math.max(1, Math.min(3, Math.ceil((current.hp / Math.max(1, current.maxHp)) * 3))) : Math.max(1, Math.min(3, current.hp || 3));
  if (typeof src.hp === 'number' && Number.isFinite(src.hp)) {
    const srcMax = typeof src.maxHp === 'number' && src.maxHp > 3 ? src.maxHp : 3;
    if (srcMax > 3) {
      hp = Math.max(1, Math.min(3, Math.ceil((src.hp / srcMax) * 3)));
    } else {
      hp = Math.max(1, Math.min(3, Math.round(src.hp)));
    }
  }
  const arrows = typeof src.arrows === 'number' ? Math.max(0, Math.min(99, Math.floor(src.arrows))) : current.arrows;

  const safeCoord = (p: unknown, fb: LostForestSaveState['position']) => {
    if (!p || typeof p !== 'object') return fb;
    const obj = p as { region?: unknown; x?: unknown; z?: unknown; yaw?: unknown };
    return {
      region: safeRegion(obj.region, fb.region),
      x: typeof obj.x === 'number' && Number.isFinite(obj.x) ? Math.max(-320, Math.min(320, obj.x)) : fb.x,
      z: typeof obj.z === 'number' && Number.isFinite(obj.z) ? Math.max(-540, Math.min(110, obj.z)) : fb.z,
      yaw: typeof obj.yaw === 'number' && Number.isFinite(obj.yaw) ? obj.yaw : fb.yaw,
    };
  };

  const union = (a: string[], b: unknown, maxLen = 240) =>
    Array.from(new Set([...a, ...clampStringList(b, maxLen)])).slice(0, maxLen);

  return {
    version: 1,
    introSeen: typeof src.introSeen === 'boolean' ? src.introSeen : current.introSeen,
    hp,
    maxHp,
    stamina: 100,
    arrows,
    equippedWeapon:
      typeof src.equippedWeapon === 'string' && inv[src.equippedWeapon]
        ? src.equippedWeapon
        : current.equippedWeapon,
    equippedShield:
      typeof src.equippedShield === 'string' && inv[src.equippedShield]
        ? src.equippedShield
        : current.equippedShield,
    activeTool:
      src.activeTool === 'bow' || src.activeTool === 'relic' || src.activeTool === 'weapon'
        ? src.activeTool
        : current.activeTool,
    inventory: inv,
    checkpoint: safeCoord(src.checkpoint, current.checkpoint),
    position: safeCoord(src.position, current.position),
    discoveredRegions: union(current.discoveredRegions, src.discoveredRegions, 20) as LostForestRegionId[],
    fogCells: union(current.fogCells, src.fogCells, 900),
    openedChests: union(current.openedChests, src.openedChests, 60),
    collectedItems: union(current.collectedItems, src.collectedItems, 60),
    defeatedBosses: union(current.defeatedBosses, src.defeatedBosses, 20),
    claimedRewards: current.claimedRewards, // Server-authoritative only!
    solvedPuzzles: union(current.solvedPuzzles, src.solvedPuzzles, 60),
    readInscriptions: union(current.readInscriptions, src.readInscriptions, 30),
    activeQuests: union(current.activeQuests, src.activeQuests, 30),
    completedQuests: union(current.completedQuests, src.completedQuests, 30),
    metNpcs: union(current.metNpcs, src.metNpcs, 20),
    spiritDeerSeen: Boolean(current.spiritDeerSeen || src.spiritDeerSeen),
    endingSeen: Boolean(current.endingSeen || src.endingSeen),
    altarUnlocked: Boolean(current.altarUnlocked || src.altarUnlocked || inv.llave_arbol_ancestral),
    dungeonVariants: (() => {
      const next: Record<string, number> = {
        dungeon_raices: current.dungeonVariants?.dungeon_raices ?? 0,
        dungeon_aguas: current.dungeonVariants?.dungeon_aguas ?? 1,
        dungeon_niebla: current.dungeonVariants?.dungeon_niebla ?? 2,
      };
      if (src.dungeonVariants && typeof src.dungeonVariants === 'object') {
        for (const k of ['dungeon_raices', 'dungeon_aguas', 'dungeon_niebla'] as const) {
          const v = (src.dungeonVariants as Record<string, unknown>)[k];
          if (typeof v === 'number' && Number.isFinite(v)) {
            next[k] = ((Math.floor(v) % 3) + 3) % 3;
          }
        }
      }
      return next;
    })(),
    dungeonTrialClears: union(current.dungeonTrialClears ?? [], src.dungeonTrialClears, 30),
    weeklyResetKey: current.weeklyResetKey ?? getWeeklyResetKey(),
    weeklyCompletedAt: current.weeklyCompletedAt ?? null,
    weeklyResetAt: current.weeklyResetAt ?? getNextWeeklyResetIso(),
    stats: {
      enemiesDefeated: Math.max(
        current.stats.enemiesDefeated,
        typeof src.stats?.enemiesDefeated === 'number' ? Math.floor(src.stats.enemiesDefeated) : 0,
      ),
      chestsOpened: Math.max(
        current.stats.chestsOpened,
        typeof src.stats?.chestsOpened === 'number' ? Math.floor(src.stats.chestsOpened) : 0,
      ),
      deaths: Math.max(
        current.stats.deaths,
        typeof src.stats?.deaths === 'number' ? Math.floor(src.stats.deaths) : 0,
      ),
    },
    updatedAt: new Date().toISOString(),
  };
}

export function countDungeonRelics(inv: Record<string, number>): number {
  return (
    (inv.reliquia_raices ? 1 : 0) +
    (inv.reliquia_aguas ? 1 : 0) +
    (inv.reliquia_niebla ? 1 : 0)
  );
}

/**
 * Reconciles older saves safely without resetting anything:
 * if a boss was already defeated, ensure the corresponding Seal is present in inventory
 * and active main quests point to the exact real next step.
 */
export function syncLostForestSealProgress(state: LostForestSaveState): LostForestSaveState {
  const nextInv = { ...state.inventory };
  if (state.defeatedBosses.includes('boss_raices') && !nextInv.reliquia_raices) nextInv.reliquia_raices = 1;
  if (state.defeatedBosses.includes('boss_aguas') && !nextInv.reliquia_aguas) nextInv.reliquia_aguas = 1;
  if (state.defeatedBosses.includes('boss_niebla') && !nextInv.reliquia_niebla) nextInv.reliquia_niebla = 1;

  const seals = countDungeonRelics(nextInv);
  const altarDone = Boolean(state.altarUnlocked || nextInv.llave_arbol_ancestral);
  const malvornDone = state.defeatedBosses.includes('boss_malvorn');
  const active = new Set(state.activeQuests);
  const completed = new Set(state.completedQuests);

  if (seals >= 3) {
    completed.add('q_main_sellos');
    active.delete('q_main_sellos');
    if (!altarDone) {
      active.add('q_main_altar');
    } else {
      completed.add('q_main_altar');
      active.delete('q_main_altar');
      if (!malvornDone) active.add('q_main_malvorn');
    }
  }
  if (malvornDone) {
    completed.add('q_main_malvorn');
    active.delete('q_main_malvorn');
  }

  const legacyMax = typeof state.maxHp === 'number' && state.maxHp > 3 ? state.maxHp : 3;
  const normHp =
    legacyMax > 3
      ? Math.max(1, Math.min(3, Math.ceil((state.hp / legacyMax) * 3)))
      : Math.max(1, Math.min(3, Math.round(state.hp || 3)));

  return {
    ...state,
    hp: normHp,
    maxHp: 3,
    inventory: nextInv,
    altarUnlocked: altarDone,
    activeQuests: Array.from(active),
    completedQuests: Array.from(completed),
    dungeonVariants: state.dungeonVariants ?? { dungeon_raices: 0, dungeon_aguas: 1, dungeon_niebla: 2 },
    dungeonTrialClears: state.dungeonTrialClears ?? [],
  };
}

/**
 * Checks if a new ISO week (Monday 00:00 Europe/Madrid) has started.
 * When it rolls over, cleanly resets dungeon/boss/altar/main-quest progression
 * while preserving the player's gear, collectibles, mushrooms, and stats.
 */
export function ensureWeeklyLostForestState(
  state: LostForestSaveState,
  now = new Date(),
): LostForestSaveState {
  const curKey = getWeeklyResetKey(now);
  const nextResetIso = getNextWeeklyResetIso(now);
  if (!state.weeklyResetKey) {
    return syncLostForestSealProgress({
      ...state,
      weeklyResetKey: curKey,
      weeklyResetAt: nextResetIso,
      weeklyCompletedAt: state.weeklyCompletedAt ?? null,
    });
  }
  if (state.weeklyResetKey === curKey) {
    return syncLostForestSealProgress({
      ...state,
      weeklyResetAt: nextResetIso,
    });
  }

  // New week! Reset dungeons, seals, Altar, final boss & main questline
  const nextInv = { ...state.inventory };
  delete nextInv.reliquia_raices;
  delete nextInv.reliquia_aguas;
  delete nextInv.reliquia_niebla;
  delete nextInv.llave_arbol_ancestral;

  const mainQuestIds = new Set(['q_main_sellos', 'q_main_altar', 'q_main_malvorn']);
  const nextCompleted = state.completedQuests.filter((q) => !mainQuestIds.has(q));
  const nextActive = Array.from(
    new Set(['q_main_sellos', ...state.activeQuests.filter((q) => !mainQuestIds.has(q))]),
  );
  const prevVar = state.dungeonVariants ?? { dungeon_raices: 0, dungeon_aguas: 1, dungeon_niebla: 2 };
  const startCoord = { region: 'sendero' as LostForestRegionId, x: ALTAR_SELLOS_SPOT.x, z: ALTAR_SELLOS_SPOT.z + 9, yaw: 0 };

  return syncLostForestSealProgress({
    ...state,
    hp: 3,
    maxHp: 3,
    inventory: nextInv,
    defeatedBosses: [],
    solvedPuzzles: [],
    dungeonTrialClears: [],
    altarUnlocked: false,
    endingSeen: false,
    activeQuests: nextActive,
    completedQuests: nextCompleted,
    claimedRewards: state.claimedRewards.filter((r) => !isWeeklyRewardId(r)),
    dungeonVariants: {
      dungeon_raices: ((prevVar.dungeon_raices ?? 0) + 1) % 3,
      dungeon_aguas: ((prevVar.dungeon_aguas ?? 1) + 1) % 3,
      dungeon_niebla: ((prevVar.dungeon_niebla ?? 2) + 1) % 3,
    },
    checkpoint: startCoord,
    position: startCoord,
    weeklyResetKey: curKey,
    weeklyCompletedAt: null,
    weeklyResetAt: nextResetIso,
    updatedAt: now.toISOString(),
  });
}

export interface DungeonTrialDef {
  variant: 0 | 1 | 2;
  id: 'laberinto' | 'secuencia' | 'reloj';
  name: string;
  hint: string;
  timeLimitSec?: number;
}

export const DUNGEON_TRIAL_DEFS: Record<0 | 1 | 2, DungeonTrialDef> = {
  0: {
    variant: 0,
    id: 'laberinto',
    name: 'Laberinto Antiguo',
    hint: 'Recorre los pasillos de piedra, halla la cámara oculta y activa ambos sellos rúnicos.',
  },
  1: {
    variant: 1,
    id: 'secuencia',
    name: 'Orden de las Runas',
    hint: 'Observa el color y altura de las columnas: enciende los altares en orden 1 → 2 → 3.',
  },
  2: {
    variant: 2,
    id: 'reloj',
    name: 'Prueba del Reloj',
    hint: 'Salta por las piedras elevadas y activa las runas antes de 90 s para un botín extra.',
    timeLimitSec: 90,
  },
};

export interface ForestObjectiveInfo {
  stage: 'seals' | 'altar' | 'tree' | 'done';
  title: string;
  detail: string;
  targetX: number;
  targetZ: number;
  seals: number;
}

export function getCurrentForestObjective(state: LostForestSaveState): ForestObjectiveInfo {
  const seals = countDungeonRelics(state.inventory);
  if (state.defeatedBosses.includes('boss_malvorn')) {
    return {
      stage: 'done',
      title: 'El Bosque está a salvo',
      detail: 'Has purificado el Corazón. Explora secretos o repite los portales para desafíos aleatorios.',
      targetX: 0,
      targetZ: -24,
      seals,
    };
  }
  if (state.altarUnlocked || state.inventory.llave_arbol_ancestral) {
    return {
      stage: 'tree',
      title: 'Entra al Gran Árbol Sabio',
      detail: 'Dirígete frente a Aurelio con la Llave Ancestral y derrota a Malvorn en la Cámara del Corazón.',
      targetX: 0,
      targetZ: -16,
      seals,
    };
  }
  if (seals >= 3) {
    return {
      stage: 'altar',
      title: 'Entrega los 3 Sellos en el Altar',
      detail: 'Regresa al Altar Ancestral en el Sendero de los Susurros para forjar la Llave del Gran Árbol.',
      targetX: ALTAR_SELLOS_SPOT.x,
      targetZ: ALTAR_SELLOS_SPOT.z,
      seals,
    };
  }
  if (!state.inventory.reliquia_raices) {
    return {
      stage: 'seals',
      title: `Sello de las Raíces (${seals}/3)`,
      detail: 'Cruza el portal del Bosque de los Gigantes (Oeste) y derrota al Gólem de Corteza.',
      targetX: -72,
      targetZ: 12,
      seals,
    };
  }
  if (!state.inventory.reliquia_aguas) {
    return {
      stage: 'seals',
      title: `Sello de las Aguas (${seals}/3)`,
      detail: 'Cruza el portal del Claro de las Hadas (Este) y derrota a la Náyade de Obsidiana.',
      targetX: 80,
      targetZ: 14,
      seals,
    };
  }
  return {
    stage: 'seals',
    title: `Sello de la Niebla (${seals}/3)`,
    detail: 'Cruza el portal de las Ruinas Olvidadas (Noreste) y derrota al Espectro del Velo.',
    targetX: 58,
    targetZ: -86,
    seals,
  };
}
