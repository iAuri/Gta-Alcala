import type { BootstrapResponse } from './types.ts';

export type AbyssRarity = 'comun' | 'poco_comun' | 'raro' | 'epico' | 'legendario';

export type AbyssZoneId = 'crepuscular' | 'ceniza' | 'fosa';

export type AbyssModelArchetype =
  | 'hatchetfish'
  | 'isopod'
  | 'angler'
  | 'viperfish'
  | 'vampire_squid'
  | 'ghost_jelly'
  | 'gulper_eel'
  | 'goblin_shark'
  | 'kraken';

export interface AbyssZoneDef {
  id: AbyssZoneId;
  name: string;
  minDepth: number;
  maxDepth: number;
  fogColorHex: string;
  ambientHex: string;
  accentHex: string;
}

export interface AbyssSpeciesDef {
  slug: string;
  name: string;
  rarity: AbyssRarity;
  rarityLabel: string;
  archetype: AbyssModelArchetype;
  valueGzc: number;
  hp: number;
  speed: number;
  scale: number;
  minDepth: number;
  maxDepth: number;
  spawnWeight: number;
  bodyColor: string;
  glowColor: string;
  lore: string;
}

export interface SubmarineStateResponse {
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  practice: boolean;
  balance: number;
  nextResetIso: string;
  totalCatchesToday: number;
  species: AbyssSpeciesDef[];
}

export type AbyssBossId = 'fauces-abismo' | 'vigia-ojos' | 'leviatan-palido';

export interface AbyssBossDef {
  id: AbyssBossId;
  name: string;
  subtitle: string;
  maxHp: number;
  accentHex: string;
  fogColorHex: string;
  ambientHex: string;
}

export const ABYSS_BOSSES: readonly AbyssBossDef[] = [
  {
    id: 'fauces-abismo',
    name: 'Fauces del Abismo',
    subtitle: 'Coloso acorazado de las fosas',
    maxHp: 14,
    accentHex: '#2dd4bf',
    fogColorHex: '#041a1e',
    ambientHex: '#0e363c',
  },
  {
    id: 'vigia-ojos',
    name: 'Vigía de los Mil Ojos',
    subtitle: 'Horror pálido de las profundidades',
    maxHp: 15,
    accentHex: '#7dd3fc',
    fogColorHex: '#04101f',
    ambientHex: '#102840',
  },
  {
    id: 'leviatan-palido',
    name: 'Leviatán Pálido',
    subtitle: 'Devorador fantasma del océano',
    maxHp: 16,
    accentHex: '#99f6e4',
    fogColorHex: '#061a1a',
    ambientHex: '#163836',
  },
];

export const ABYSS_BOSS_BY_ID = new Map<AbyssBossId, AbyssBossDef>(
  ABYSS_BOSSES.map((b) => [b.id, b]),
);

/** El evento del monstruo gigante ocurre una única vez al día cerca del tope diario. */
export const SUBMARINE_BOSS_TRIGGER_GZC = 3_600;

export interface SubmarineBossTriggerResponse {
  ok: boolean;
  allowed: boolean;
  bossId: AbyssBossId | null;
  alreadySeenToday: boolean;
  nextResetIso: string;
}

export interface SubmarineBossDefeatResponse {
  ok: boolean;
  rewardGzc: number;
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  balance: number;
  xpGained: number;
  prestigeGained: number;
  state?: BootstrapResponse;
}

export interface SubmarineStartResponse {
  ok: boolean;
  sessionId: string;
  practice: boolean;
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  nextResetIso: string;
  bossAvailableToday?: boolean;
}

export interface SubmarineCaptureResponse {
  ok: boolean;
  species: AbyssSpeciesDef;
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

/** Tope diario estricto de la caza en submarino abisal (reinicio 10:00 Europe/Madrid). */
export const SUBMARINE_DAILY_CAP = 5_000;

/** Probabilidad exacta de susto abisal (5%). */
export const SUBMARINE_SCARE_CHANCE = 0.05;

export const SUBMARINE_MIN_DEPTH = 80;
export const SUBMARINE_MAX_DEPTH = 1_450;
export const SUBMARINE_MAX_DIVE_SECONDS = 160;
export const SUBMARINE_SESSION_TTL_MS = 1000 * 60 * 12;
export const SUBMARINE_MIN_CAPTURE_INTERVAL_MS = 650;
export const SUBMARINE_MAX_CAPTURES_PER_SESSION = 45;

export const ABYSS_RARITY_META: Record<
  AbyssRarity,
  { label: string; color: string; bgClass: string; borderClass: string; textClass: string }
> = {
  comun: {
    label: 'Común',
    color: '#94a3b8',
    bgClass: 'bg-slate-800/90',
    borderClass: 'border-slate-500/50',
    textClass: 'text-slate-200',
  },
  poco_comun: {
    label: 'Poco común',
    color: '#22d3ee',
    bgClass: 'bg-cyan-950/90',
    borderClass: 'border-cyan-500/50',
    textClass: 'text-cyan-200',
  },
  raro: {
    label: 'Raro',
    color: '#a78bfa',
    bgClass: 'bg-violet-950/90',
    borderClass: 'border-violet-500/50',
    textClass: 'text-violet-200',
  },
  epico: {
    label: 'Épico',
    color: '#f97316',
    bgClass: 'bg-orange-950/90',
    borderClass: 'border-orange-500/60',
    textClass: 'text-orange-200',
  },
  legendario: {
    label: 'Legendario',
    color: '#ef4444',
    bgClass: 'bg-rose-950/95',
    borderClass: 'border-rose-500/80',
    textClass: 'text-rose-200',
  },
};

export const ABYSS_ZONES: readonly AbyssZoneDef[] = [
  {
    id: 'crepuscular',
    name: 'Zona Crepuscular',
    minDepth: 80,
    maxDepth: 450,
    fogColorHex: '#06151f',
    ambientHex: '#0f2d3f',
    accentHex: '#22d3ee',
  },
  {
    id: 'ceniza',
    name: 'Abismo de Ceniza',
    minDepth: 450,
    maxDepth: 850,
    fogColorHex: '#060c13',
    ambientHex: '#101d2b',
    accentHex: '#818cf8',
  },
  {
    id: 'fosa',
    name: 'Fosa Macabra',
    minDepth: 850,
    maxDepth: 1_450,
    fogColorHex: '#050408',
    ambientHex: '#180d14',
    accentHex: '#ef4444',
  },
];

export const ABYSS_SPECIES: readonly AbyssSpeciesDef[] = [
  {
    slug: 'pez-hacha-palido',
    name: 'Pez Hacha Pálido',
    rarity: 'comun',
    rarityLabel: 'Común',
    archetype: 'hatchetfish',
    valueGzc: 65,
    hp: 1,
    speed: 1.08,
    scale: 0.92,
    minDepth: 80,
    maxDepth: 620,
    spawnWeight: 32,
    bodyColor: '#6d7c89',
    glowColor: '#67e8f9',
    lore: 'De vientre translúcido y ojos hundidos mirando hacia la superficie muerta.',
  },
  {
    slug: 'isopodo-cadaver',
    name: 'Isópodo del Fango',
    rarity: 'comun',
    rarityLabel: 'Común',
    archetype: 'isopod',
    valueGzc: 75,
    hp: 1,
    speed: 0.92,
    scale: 0.96,
    minDepth: 100,
    maxDepth: 850,
    spawnWeight: 28,
    bodyColor: '#8d8779',
    glowColor: '#cbd5e1',
    lore: 'Carroñero blindado del tamaño de un perro que roe osamentas sumergidas.',
  },
  {
    slug: 'pez-linterna',
    name: 'Pez Linterna Abisal',
    rarity: 'poco_comun',
    rarityLabel: 'Poco común',
    archetype: 'angler',
    valueGzc: 145,
    hp: 2,
    speed: 1.0,
    scale: 1.15,
    minDepth: 160,
    maxDepth: 1_280,
    spawnWeight: 20,
    bodyColor: '#1f2328',
    glowColor: '#38f5d0',
    lore: 'Su farol cadavérico te atrae en la negrura antes de abrir una boca de agujas.',
  },
  {
    slug: 'pez-vibora',
    name: 'Pez Víbora Oscuro',
    rarity: 'poco_comun',
    rarityLabel: 'Poco común',
    archetype: 'viperfish',
    valueGzc: 170,
    hp: 2,
    speed: 1.28,
    scale: 1.06,
    minDepth: 230,
    maxDepth: 1_320,
    spawnWeight: 16,
    bodyColor: '#1d2834',
    glowColor: '#60a5fa',
    lore: 'Colmillos tan largos que no puede cerrar la mandíbula sin atravesar su propio cráneo.',
  },
  {
    slug: 'medusa-espectro',
    name: 'Medusa Espectro',
    rarity: 'raro',
    rarityLabel: 'Raro',
    archetype: 'ghost_jelly',
    valueGzc: 295,
    hp: 2,
    speed: 0.72,
    scale: 1.24,
    minDepth: 340,
    maxDepth: 1_450,
    spawnWeight: 10,
    bodyColor: '#321c44',
    glowColor: '#c084fc',
    lore: 'Flota como una mortaja luminiscente con filamentos urticantes de dos metros.',
  },
  {
    slug: 'calamar-vampiro',
    name: 'Calamar Vampiro',
    rarity: 'raro',
    rarityLabel: 'Raro',
    archetype: 'vampire_squid',
    valueGzc: 340,
    hp: 3,
    speed: 1.22,
    scale: 1.18,
    minDepth: 420,
    maxDepth: 1_450,
    spawnWeight: 9,
    bodyColor: '#4c141d',
    glowColor: '#fb7185',
    lore: 'Se envuelve en un manto rojo sangre con púas blandas cuando nota el foco del casco.',
  },
  {
    slug: 'anguila-pelicano',
    name: 'Anguila Pelícano',
    rarity: 'epico',
    rarityLabel: 'Épico',
    archetype: 'gulper_eel',
    valueGzc: 590,
    hp: 4,
    speed: 1.04,
    scale: 1.38,
    minDepth: 600,
    maxDepth: 1_450,
    spawnWeight: 5.5,
    bodyColor: '#17151b',
    glowColor: '#f59e0b',
    lore: 'Una sombra serpenteante con fauces cavernosas capaces de engullir una escotilla entera.',
  },
  {
    slug: 'tiburon-duende',
    name: 'Tiburón Duende Pálido',
    rarity: 'epico',
    rarityLabel: 'Épico',
    archetype: 'goblin_shark',
    valueGzc: 680,
    hp: 5,
    speed: 1.34,
    scale: 1.48,
    minDepth: 720,
    maxDepth: 1_450,
    spawnWeight: 4.5,
    bodyColor: '#7a595c',
    glowColor: '#f97316',
    lore: 'Su mandíbula se dispara hacia delante como una trampa ósea en mitad de la fosa.',
  },
  {
    slug: 'pulpo-kraken',
    name: 'Pulpo Kraken Abisal',
    rarity: 'legendario',
    rarityLabel: 'Legendario',
    archetype: 'kraken',
    valueGzc: 1_350,
    hp: 7,
    speed: 0.78,
    scale: 2.1,
    minDepth: 820,
    maxDepth: 1_450,
    spawnWeight: 2.8,
    bodyColor: '#2a0e16',
    glowColor: '#ef4444',
    lore: 'Coloso milenario de ocho tentáculos llenos de cicatrices que acecha el fondo del abismo.',
  },
];

export const ABYSS_SPECIES_BY_SLUG = new Map<string, AbyssSpeciesDef>(
  ABYSS_SPECIES.map((s) => [s.slug, s]),
);

export function getAbyssZoneForDepth(depthMeters: number): AbyssZoneDef {
  if (depthMeters >= 850) return ABYSS_ZONES[2];
  if (depthMeters >= 450) return ABYSS_ZONES[1];
  return ABYSS_ZONES[0];
}

export function rollAbyssSpeciesForDepth(
  depthMeters: number,
  rng: () => number = Math.random,
): AbyssSpeciesDef {
  const candidates = ABYSS_SPECIES.filter(
    (s) => depthMeters >= s.minDepth && depthMeters <= s.maxDepth,
  );
  const pool = candidates.length > 0 ? candidates : [ABYSS_SPECIES[0]];

  // Deepening boosts rarer spawns gently while keeping common fauna present
  const weighted = pool.map((s) => {
    let w = s.spawnWeight;
    if (depthMeters >= 850) {
      if (s.rarity === 'raro') w *= 1.35;
      if (s.rarity === 'epico') w *= 1.65;
      if (s.rarity === 'legendario') w *= 2.15;
    } else if (depthMeters >= 450) {
      if (s.rarity === 'poco_comun') w *= 1.25;
      if (s.rarity === 'raro') w *= 1.4;
    }
    return { s, w };
  });

  const total = weighted.reduce((acc, item) => acc + item.w, 0);
  let pick = rng() * total;
  for (const item of weighted) {
    pick -= item.w;
    if (pick <= 0) return item.s;
  }
  return weighted[weighted.length - 1].s;
}
