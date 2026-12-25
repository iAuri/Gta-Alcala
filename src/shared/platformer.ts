export interface PlatformerPortalDef {
  x: number;
  y: number;
  name: string;
  subtitle: string;
}

export const PLATFORMER_PORTAL: PlatformerPortalDef = {
  x: 670,
  y: 695,
  name: 'Mundo Saltarín',
  subtitle: 'Tubería · 3 Mundos (13 Niveles)',
};

export interface PlatformRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'ground' | 'brick' | 'stone' | 'pipe' | 'moving';
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  moveSpeed?: number;
  sticky?: boolean;
}

export interface BonusBlockDef {
  x: number;
  y: number;
  coins: number;
}

export interface CoinDef {
  x: number;
  y: number;
  value: number;
}

export interface EnemyDef {
  x: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
  kind: 'bichito' | 'escarabajo' | 'diablillo' | 'babosa';
}

export interface SpringDef {
  x: number;
  y: number;
}

export interface FireShooterDef {
  x: number;
  y: number;
  vx: number;
  vy: number;
  interval: number;
  phase?: number;
  burstCount?: number;
  aimAtPlayer?: boolean;
  speed?: number;
}

export interface FirebarDef {
  x: number;
  y: number;
  count: number;
  spacing: number;
  speed: number;
  phase?: number;
}

export interface BlackHoleDef {
  x: number;
  y: number;
  pullRadius: number;
  killRadius: number;
  pullStrength: number;
  mode: 'pull' | 'warp';
  targetX?: number;
  targetY?: number;
  exitVx?: number;
  exitVy?: number;
}

export type PlatformerTheme =
  | 'sunny'
  | 'aqueduct'
  | 'cave'
  | 'sunset'
  | 'infernal_brimstone'
  | 'infernal_magma'
  | 'infernal_obsidian'
  | 'infernal_throne'
  | 'burrapeca_slime'
  | 'burrapeca_firestorm'
  | 'burrapeca_void'
  | 'burrapeca_chaos'
  | 'burrapeca_omega';

export interface PlatformerLevelDef {
  id: number;
  world: 1 | 2 | 3;
  slug: string;
  name: string;
  subtitle: string;
  theme: PlatformerTheme;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  goalX: number;
  goalY: number;
  clearBonusFirst: number;
  clearBonusReplay: number;
  xpReward: number;
  maxCoins: number;
  platforms: PlatformRect[];
  bonusBlocks: BonusBlockDef[];
  coins: CoinDef[];
  enemies: EnemyDef[];
  springs: SpringDef[];
  fireShooters?: FireShooterDef[];
  firebars?: FirebarDef[];
  blackHoles?: BlackHoleDef[];
}

const WORLD_H = 540;
const GROUND_Y = 452;

function coinArc(cx: number, peakY: number, count: number, spread = 42, value = 2): CoinDef[] {
  const out: CoinDef[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    out.push({
      x: Math.round(cx + t * spread * ((count - 1) / 2)),
      y: Math.round(peakY + t * t * 42),
      value,
    });
  }
  return out;
}

export const PLATFORMER_LEVELS: PlatformerLevelDef[] = [
  // ==========================================
  // MUNDO 1 · PUEBLO DE ALCALÁ (1-1 a 1-4)
  // ==========================================
  {
    id: 1,
    world: 1,
    slug: 'cuesta-tejados',
    name: '1-1 · Cuesta de los Tejados',
    subtitle: 'Soleado y fácil · Ideal para calentar y recoger tus primeros GZC',
    theme: 'sunny',
    width: 2450,
    height: WORLD_H,
    spawnX: 90,
    spawnY: 360,
    goalX: 2290,
    goalY: GROUND_Y,
    clearBonusFirst: 25,
    clearBonusReplay: 12,
    xpReward: 25,
    maxCoins: 55,
    platforms: [
      { x: 0, y: GROUND_Y, w: 690, h: 120, kind: 'ground' },
      { x: 340, y: 352, w: 120, h: 32, kind: 'brick' },
      { x: 560, y: GROUND_Y - 58, w: 58, h: 58, kind: 'pipe' },
      { x: 790, y: GROUND_Y, w: 560, h: 120, kind: 'ground' },
      { x: 960, y: 348, w: 145, h: 32, kind: 'brick' },
      { x: 1180, y: GROUND_Y - 76, w: 58, h: 76, kind: 'pipe' },
      { x: 1450, y: 390, w: 135, h: 30, kind: 'brick' },
      { x: 1680, y: 340, w: 135, h: 30, kind: 'brick' },
      { x: 1890, y: GROUND_Y, w: 560, h: 120, kind: 'ground' },
      { x: 2010, y: 396, w: 44, h: 56, kind: 'stone' },
      { x: 2054, y: 356, w: 44, h: 96, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 260, y: 342, coins: 3 },
      { x: 382, y: 245, coins: 4 },
      { x: 900, y: 342, coins: 3 },
      { x: 1010, y: 238, coins: 4 },
      { x: 1960, y: 338, coins: 3 },
    ],
    coins: [
      ...coinArc(200, 385, 3, 36, 1),
      ...coinArc(400, 295, 3, 34, 2),
      ...coinArc(740, 315, 3, 38, 2),
      ...coinArc(1030, 285, 3, 36, 2),
      ...coinArc(1515, 330, 3, 34, 2),
      ...coinArc(1745, 280, 3, 34, 2),
      ...coinArc(2165, 325, 3, 34, 2),
    ],
    enemies: [
      { x: 470, y: GROUND_Y - 28, minX: 290, maxX: 540, speed: 62, kind: 'bichito' },
      { x: 990, y: GROUND_Y - 28, minX: 820, maxX: 1150, speed: 70, kind: 'bichito' },
      { x: 1940, y: GROUND_Y - 28, minX: 1900, maxX: 2000, speed: 55, kind: 'bichito' },
    ],
    springs: [{ x: 1300, y: GROUND_Y - 18 }],
  },
  {
    id: 2,
    world: 1,
    slug: 'salto-acueducto',
    name: '1-2 · El Salto del Acueducto',
    subtitle: 'Plataformas móviles, muelles y ruta secreta por lo alto',
    theme: 'aqueduct',
    width: 2750,
    height: WORLD_H,
    spawnX: 85,
    spawnY: 360,
    goalX: 2580,
    goalY: GROUND_Y,
    clearBonusFirst: 40,
    clearBonusReplay: 18,
    xpReward: 38,
    maxCoins: 85,
    platforms: [
      { x: 0, y: GROUND_Y, w: 500, h: 120, kind: 'ground' },
      { x: 310, y: 350, w: 120, h: 30, kind: 'brick' },
      { x: 610, y: 385, w: 115, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 85, moveSpeed: 1.5 },
      { x: 860, y: GROUND_Y, w: 460, h: 120, kind: 'ground' },
      { x: 920, y: 346, w: 140, h: 30, kind: 'stone' },
      { x: 1110, y: 255, w: 165, h: 30, kind: 'brick' },
      { x: 1420, y: 345, w: 130, h: 30, kind: 'stone' },
      { x: 1650, y: 285, w: 110, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 62, moveSpeed: 1.7 },
      { x: 1860, y: GROUND_Y, w: 340, h: 120, kind: 'ground' },
      { x: 1960, y: GROUND_Y - 72, w: 58, h: 72, kind: 'pipe' },
      { x: 2275, y: 380, w: 110, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 45, moveSpeed: 1.8 },
      { x: 2440, y: GROUND_Y, w: 320, h: 120, kind: 'ground' },
    ],
    bonusBlocks: [
      { x: 225, y: 342, coins: 4 },
      { x: 965, y: 235, coins: 5 },
      { x: 1190, y: 150, coins: 6 },
      { x: 1475, y: 238, coins: 4 },
      { x: 2070, y: 335, coins: 5 },
    ],
    coins: [
      ...coinArc(370, 290, 3, 34, 2),
      ...coinArc(665, 310, 4, 34, 2),
      ...coinArc(990, 280, 3, 36, 2),
      ...coinArc(1190, 200, 4, 36, 3),
      ...coinArc(1485, 288, 3, 34, 2),
      ...coinArc(1705, 195, 3, 32, 3),
      ...coinArc(2090, 390, 3, 34, 2),
      ...coinArc(2330, 305, 3, 34, 2),
    ],
    enemies: [
      { x: 400, y: GROUND_Y - 28, minX: 250, maxX: 460, speed: 75, kind: 'bichito' },
      { x: 1020, y: GROUND_Y - 28, minX: 880, maxX: 1280, speed: 88, kind: 'escarabajo' },
      { x: 1900, y: GROUND_Y - 28, minX: 1870, maxX: 1945, speed: 60, kind: 'bichito' },
      { x: 2110, y: GROUND_Y - 28, minX: 2025, maxX: 2170, speed: 84, kind: 'escarabajo' },
    ],
    springs: [
      { x: 880, y: GROUND_Y - 18 },
      { x: 1300, y: GROUND_Y - 18 },
    ],
  },
  {
    id: 3,
    world: 1,
    slug: 'cuevas-coracha',
    name: '1-3 · Cuevas de la Coracha',
    subtitle: 'Grutas iluminadas con saltos precisos y escarabajos patrulleros',
    theme: 'cave',
    width: 2950,
    height: WORLD_H,
    spawnX: 80,
    spawnY: 360,
    goalX: 2790,
    goalY: GROUND_Y,
    clearBonusFirst: 60,
    clearBonusReplay: 26,
    xpReward: 50,
    maxCoins: 115,
    platforms: [
      { x: 0, y: GROUND_Y, w: 410, h: 120, kind: 'stone' },
      { x: 270, y: 360, w: 120, h: 28, kind: 'stone' },
      { x: 520, y: 390, w: 125, h: 28, kind: 'stone' },
      { x: 745, y: 325, w: 115, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 72, moveSpeed: 1.9 },
      { x: 960, y: GROUND_Y, w: 480, h: 120, kind: 'stone' },
      { x: 1090, y: 345, w: 170, h: 28, kind: 'brick' },
      { x: 1320, y: GROUND_Y - 68, w: 58, h: 68, kind: 'pipe' },
      { x: 1545, y: 380, w: 115, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 85, moveSpeed: 2.0 },
      { x: 1810, y: 330, w: 125, h: 28, kind: 'stone' },
      { x: 2040, y: GROUND_Y, w: 400, h: 120, kind: 'stone' },
      { x: 2150, y: 275, w: 145, h: 28, kind: 'brick' },
      { x: 2500, y: 375, w: 105, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 36, moveSpeed: 2.1 },
      { x: 2650, y: GROUND_Y, w: 320, h: 120, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 200, y: 345, coins: 5 },
      { x: 1135, y: 235, coins: 6 },
      { x: 1225, y: 235, coins: 6 },
      { x: 1870, y: 222, coins: 6 },
      { x: 2220, y: 170, coins: 7 },
    ],
    coins: [
      ...coinArc(330, 300, 3, 34, 2),
      ...coinArc(580, 320, 3, 36, 3),
      ...coinArc(800, 225, 3, 32, 3),
      ...coinArc(1175, 285, 4, 38, 3),
      ...coinArc(1600, 305, 4, 38, 3),
      ...coinArc(1870, 270, 3, 36, 3),
      ...coinArc(2220, 222, 4, 36, 3),
      ...coinArc(2550, 295, 3, 34, 3),
    ],
    enemies: [
      { x: 320, y: GROUND_Y - 28, minX: 160, maxX: 380, speed: 82, kind: 'escarabajo' },
      { x: 1060, y: GROUND_Y - 28, minX: 980, maxX: 1280, speed: 95, kind: 'escarabajo' },
      { x: 1170, y: 345 - 28, minX: 1100, maxX: 1230, speed: 70, kind: 'bichito' },
      { x: 2140, y: GROUND_Y - 28, minX: 2060, maxX: 2400, speed: 98, kind: 'escarabajo' },
      { x: 2300, y: GROUND_Y - 28, minX: 2100, maxX: 2410, speed: 78, kind: 'bichito' },
    ],
    springs: [
      { x: 1405, y: GROUND_Y - 18 },
      { x: 2070, y: GROUND_Y - 18 },
    ],
  },
  {
    id: 4,
    world: 1,
    slug: 'asalto-castillo',
    name: '1-4 · Asalto al Castillo',
    subtitle: 'Atardecer épico sobre Alcalá · El mayor tesoro del Mundo 1',
    theme: 'sunset',
    width: 3200,
    height: WORLD_H,
    spawnX: 80,
    spawnY: 360,
    goalX: 3030,
    goalY: GROUND_Y,
    clearBonusFirst: 100,
    clearBonusReplay: 45,
    xpReward: 70,
    maxCoins: 160,
    platforms: [
      { x: 0, y: GROUND_Y, w: 380, h: 120, kind: 'stone' },
      { x: 470, y: 390, w: 110, h: 28, kind: 'brick' },
      { x: 675, y: 335, w: 110, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 2.0 },
      { x: 930, y: 395, w: 115, h: 28, kind: 'stone' },
      { x: 1140, y: GROUND_Y, w: 460, h: 120, kind: 'stone' },
      { x: 1220, y: 342, w: 145, h: 28, kind: 'brick' },
      { x: 1425, y: 245, w: 150, h: 28, kind: 'brick' },
      { x: 1700, y: 340, w: 110, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 65, moveSpeed: 2.1 },
      { x: 1930, y: 385, w: 115, h: 28, kind: 'stone' },
      { x: 2140, y: GROUND_Y, w: 410, h: 120, kind: 'stone' },
      { x: 2240, y: GROUND_Y - 76, w: 58, h: 76, kind: 'pipe' },
      { x: 2380, y: 335, w: 130, h: 28, kind: 'brick' },
      { x: 2655, y: 360, w: 115, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 62, moveSpeed: 2.2 },
      { x: 2870, y: GROUND_Y, w: 350, h: 120, kind: 'stone' },
      { x: 2925, y: 392, w: 42, h: 60, kind: 'stone' },
      { x: 2967, y: 348, w: 42, h: 104, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 220, y: 345, coins: 6 },
      { x: 1280, y: 230, coins: 7 },
      { x: 1500, y: 138, coins: 8 },
      { x: 2180, y: 335, coins: 6 },
      { x: 2445, y: 225, coins: 8 },
    ],
    coins: [
      ...coinArc(525, 325, 3, 34, 3),
      ...coinArc(730, 250, 4, 36, 3),
      ...coinArc(985, 325, 3, 34, 3),
      ...coinArc(1290, 285, 3, 36, 3),
      ...coinArc(1500, 190, 4, 38, 4),
      ...coinArc(1755, 240, 3, 34, 4),
      ...coinArc(1985, 315, 3, 34, 3),
      ...coinArc(2445, 275, 4, 36, 4),
      ...coinArc(2710, 275, 4, 36, 4),
    ],
    enemies: [
      { x: 290, y: GROUND_Y - 28, minX: 160, maxX: 350, speed: 90, kind: 'escarabajo' },
      { x: 1250, y: GROUND_Y - 28, minX: 1160, maxX: 1550, speed: 105, kind: 'escarabajo' },
      { x: 1410, y: GROUND_Y - 28, minX: 1180, maxX: 1560, speed: 85, kind: 'bichito' },
      { x: 1500, y: 245 - 28, minX: 1435, maxX: 1545, speed: 75, kind: 'bichito' },
      { x: 2210, y: GROUND_Y - 28, minX: 2150, maxX: 2225, speed: 65, kind: 'bichito' },
      { x: 2420, y: GROUND_Y - 28, minX: 2310, maxX: 2520, speed: 110, kind: 'escarabajo' },
    ],
    springs: [
      { x: 1165, y: GROUND_Y - 18 },
      { x: 1570, y: GROUND_Y - 18 },
      { x: 2335, y: GROUND_Y - 18 },
    ],
  },

  // ==========================================
  // MUNDO 2 · INFIERNO VOLCÁNICO (2-1 a 2-4)
  // ==========================================
  {
    id: 5,
    world: 2,
    slug: 'puertas-del-averno',
    name: '2-1 · Puertas del Averno',
    subtitle: 'Mundo Infernal · Basalto ardiente, diablillos veloces y lava debajo',
    theme: 'infernal_brimstone',
    width: 3100,
    height: WORLD_H,
    spawnX: 75,
    spawnY: 360,
    goalX: 2965,
    goalY: GROUND_Y,
    clearBonusFirst: 140,
    clearBonusReplay: 60,
    xpReward: 90,
    maxCoins: 195,
    platforms: [
      { x: 0, y: GROUND_Y, w: 340, h: 120, kind: 'stone' },
      { x: 430, y: 392, w: 95, h: 26, kind: 'brick' },
      { x: 615, y: 332, w: 95, h: 26, kind: 'stone' },
      { x: 830, y: 365, w: 100, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 2.3 },
      { x: 1085, y: GROUND_Y, w: 420, h: 120, kind: 'stone' },
      { x: 1185, y: 350, w: 140, h: 28, kind: 'brick' },
      { x: 1390, y: GROUND_Y - 76, w: 58, h: 76, kind: 'pipe' },
      { x: 1605, y: 325, w: 95, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 75, moveSpeed: 2.4 },
      { x: 1795, y: 270, w: 120, h: 28, kind: 'stone' },
      { x: 2020, y: 365, w: 95, h: 26, kind: 'brick' },
      { x: 2235, y: 345, w: 95, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 68, moveSpeed: 2.6 },
      { x: 2480, y: GROUND_Y, w: 230, h: 120, kind: 'stone' },
      { x: 2790, y: GROUND_Y, w: 310, h: 120, kind: 'stone' },
      { x: 2810, y: 396, w: 42, h: 56, kind: 'stone' },
      { x: 2852, y: 348, w: 42, h: 104, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 200, y: 342, coins: 6 },
      { x: 1235, y: 240, coins: 8 },
      { x: 1835, y: 162, coins: 8 },
      { x: 2560, y: 340, coins: 7 },
    ],
    coins: [
      ...coinArc(475, 325, 3, 34, 3),
      ...coinArc(662, 268, 3, 34, 3),
      ...coinArc(880, 285, 4, 36, 4),
      ...coinArc(1255, 290, 4, 36, 4),
      ...coinArc(1652, 230, 3, 34, 4),
      ...coinArc(1855, 210, 4, 34, 4),
      ...coinArc(2065, 300, 3, 34, 3),
      ...coinArc(2280, 268, 4, 36, 4),
      ...coinArc(2600, 385, 3, 34, 4),
    ],
    enemies: [
      { x: 240, y: GROUND_Y - 28, minX: 150, maxX: 325, speed: 105, kind: 'diablillo' },
      { x: 1180, y: GROUND_Y - 28, minX: 1100, maxX: 1370, speed: 120, kind: 'diablillo' },
      { x: 1250, y: 350 - 28, minX: 1190, maxX: 1315, speed: 90, kind: 'escarabajo' },
      { x: 1850, y: 270 - 28, minX: 1805, maxX: 1905, speed: 85, kind: 'diablillo' },
      { x: 2580, y: GROUND_Y - 28, minX: 2495, maxX: 2680, speed: 115, kind: 'escarabajo' },
    ],
    springs: [
      { x: 1465, y: GROUND_Y - 18 },
      { x: 2665, y: GROUND_Y - 18 },
    ],
  },
  {
    id: 6,
    world: 2,
    slug: 'rio-de-magma',
    name: '2-2 · Río de Magma',
    subtitle: 'Balsas veloces sobre lava hirviendo y pilares estrechos de basalto',
    theme: 'infernal_magma',
    width: 3350,
    height: WORLD_H,
    spawnX: 75,
    spawnY: 360,
    goalX: 3190,
    goalY: GROUND_Y,
    clearBonusFirst: 185,
    clearBonusReplay: 80,
    xpReward: 115,
    maxCoins: 235,
    platforms: [
      { x: 0, y: GROUND_Y, w: 300, h: 120, kind: 'stone' },
      { x: 400, y: 410, w: 95, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 68, moveSpeed: 2.5 },
      { x: 645, y: 360, w: 85, h: 190, kind: 'stone' },
      { x: 830, y: 305, w: 85, h: 245, kind: 'stone' },
      { x: 1005, y: 235, w: 155, h: 28, kind: 'brick' },
      { x: 1030, y: GROUND_Y, w: 480, h: 120, kind: 'stone' },
      { x: 1625, y: 295, w: 95, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 72, moveSpeed: 2.7 },
      { x: 1830, y: 330, w: 130, h: 28, kind: 'brick' },
      { x: 2075, y: 360, w: 90, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 2.7 },
      { x: 2310, y: GROUND_Y, w: 390, h: 120, kind: 'stone' },
      { x: 2480, y: GROUND_Y - 88, w: 58, h: 88, kind: 'pipe' },
      { x: 2805, y: 345, w: 90, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 70, moveSpeed: 2.8 },
      { x: 3000, y: GROUND_Y, w: 350, h: 120, kind: 'stone' },
      { x: 3060, y: 392, w: 42, h: 60, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 170, y: 342, coins: 7 },
      { x: 1070, y: 125, coins: 9 },
      { x: 1270, y: 342, coins: 8 },
      { x: 1880, y: 220, coins: 8 },
      { x: 2370, y: 338, coins: 8 },
    ],
    coins: [
      ...coinArc(445, 330, 4, 34, 4),
      ...coinArc(687, 295, 3, 30, 4),
      ...coinArc(872, 240, 3, 30, 4),
      ...coinArc(1080, 178, 4, 36, 5),
      ...coinArc(1672, 200, 3, 32, 4),
      ...coinArc(1895, 270, 4, 34, 4),
      ...coinArc(2120, 280, 4, 34, 4),
      ...coinArc(2595, 375, 4, 34, 4),
      ...coinArc(2850, 250, 3, 32, 5),
    ],
    enemies: [
      { x: 1120, y: GROUND_Y - 28, minX: 1050, maxX: 1450, speed: 128, kind: 'diablillo' },
      { x: 1320, y: GROUND_Y - 28, minX: 1080, maxX: 1460, speed: 105, kind: 'escarabajo' },
      { x: 1080, y: 235 - 28, minX: 1015, maxX: 1150, speed: 88, kind: 'diablillo' },
      { x: 2390, y: GROUND_Y - 28, minX: 2325, maxX: 2465, speed: 95, kind: 'diablillo' },
      { x: 2600, y: GROUND_Y - 28, minX: 2550, maxX: 2685, speed: 115, kind: 'escarabajo' },
    ],
    springs: [
      { x: 1465, y: GROUND_Y - 18 },
      { x: 2655, y: GROUND_Y - 18 },
    ],
  },
  {
    id: 7,
    world: 2,
    slug: 'torre-de-obsidiana',
    name: '2-3 · Torre de Obsidiana',
    subtitle: 'Ascensos verticales, cadenas de muelles y guardianes demoníacos',
    theme: 'infernal_obsidian',
    width: 3550,
    height: WORLD_H,
    spawnX: 75,
    spawnY: 360,
    goalX: 3390,
    goalY: GROUND_Y,
    clearBonusFirst: 230,
    clearBonusReplay: 100,
    xpReward: 140,
    maxCoins: 275,
    platforms: [
      { x: 0, y: GROUND_Y, w: 280, h: 120, kind: 'stone' },
      { x: 350, y: 295, w: 140, h: 28, kind: 'brick' },
      { x: 370, y: 430, w: 120, h: 120, kind: 'stone' },
      { x: 580, y: 340, w: 95, h: 26, kind: 'stone' },
      { x: 790, y: 305, w: 95, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 64, moveSpeed: 2.8 },
      { x: 1020, y: GROUND_Y, w: 460, h: 120, kind: 'stone' },
      { x: 1140, y: 345, w: 185, h: 28, kind: 'brick' },
      { x: 1210, y: 240, w: 130, h: 28, kind: 'brick' },
      { x: 1580, y: 345, w: 90, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 75, moveSpeed: 2.9 },
      { x: 1790, y: 290, w: 95, h: 26, kind: 'stone' },
      { x: 2015, y: 335, w: 90, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 74, moveSpeed: 2.9 },
      { x: 2260, y: GROUND_Y, w: 420, h: 120, kind: 'stone' },
      { x: 2420, y: GROUND_Y - 94, w: 58, h: 94, kind: 'pipe' },
      { x: 2770, y: 375, w: 85, h: 26, kind: 'brick' },
      { x: 2980, y: 315, w: 90, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 68, moveSpeed: 3.0 },
      { x: 3220, y: GROUND_Y, w: 330, h: 120, kind: 'stone' },
      { x: 3260, y: 394, w: 42, h: 58, kind: 'stone' },
      { x: 3302, y: 344, w: 42, h: 108, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 402, y: 185, coins: 8 },
      { x: 1255, y: 130, coins: 10 },
      { x: 1820, y: 180, coins: 9 },
      { x: 2330, y: 340, coins: 8 },
      { x: 2795, y: 265, coins: 9 },
    ],
    coins: [
      ...coinArc(420, 232, 4, 34, 4),
      ...coinArc(627, 275, 3, 32, 4),
      ...coinArc(835, 228, 4, 34, 5),
      ...coinArc(1235, 290, 4, 36, 4),
      ...coinArc(1275, 185, 4, 34, 5),
      ...coinArc(1625, 245, 3, 32, 5),
      ...coinArc(2060, 255, 4, 36, 5),
      ...coinArc(2560, 375, 4, 34, 4),
      ...coinArc(3025, 238, 4, 34, 5),
    ],
    enemies: [
      { x: 420, y: 295 - 28, minX: 360, maxX: 480, speed: 95, kind: 'diablillo' },
      { x: 1120, y: GROUND_Y - 28, minX: 1040, maxX: 1450, speed: 132, kind: 'diablillo' },
      { x: 1310, y: GROUND_Y - 28, minX: 1060, maxX: 1460, speed: 112, kind: 'escarabajo' },
      { x: 1230, y: 345 - 28, minX: 1150, maxX: 1315, speed: 96, kind: 'diablillo' },
      { x: 2330, y: GROUND_Y - 28, minX: 2275, maxX: 2410, speed: 110, kind: 'diablillo' },
      { x: 2560, y: GROUND_Y - 28, minX: 2490, maxX: 2665, speed: 126, kind: 'escarabajo' },
    ],
    springs: [
      { x: 235, y: GROUND_Y - 18 },
      { x: 445, y: 412 },
      { x: 1435, y: GROUND_Y - 18 },
    ],
  },
  {
    id: 8,
    world: 2,
    slug: 'trono-del-infierno',
    name: '2-4 · Trono del Infierno',
    subtitle: 'El desafío definitivo sobre el abismo volcánico · Botín legendario',
    theme: 'infernal_throne',
    width: 3850,
    height: WORLD_H,
    spawnX: 75,
    spawnY: 360,
    goalX: 3695,
    goalY: GROUND_Y,
    clearBonusFirst: 320,
    clearBonusReplay: 140,
    xpReward: 185,
    maxCoins: 340,
    platforms: [
      { x: 0, y: GROUND_Y, w: 280, h: 120, kind: 'stone' },
      { x: 365, y: 390, w: 85, h: 26, kind: 'brick' },
      { x: 550, y: 325, w: 90, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 72, moveSpeed: 3.0 },
      { x: 770, y: 355, w: 90, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 3.0 },
      { x: 1005, y: GROUND_Y, w: 460, h: 120, kind: 'stone' },
      { x: 1120, y: 348, w: 170, h: 28, kind: 'brick' },
      { x: 1230, y: 244, w: 145, h: 28, kind: 'brick' },
      { x: 1380, y: GROUND_Y - 90, w: 58, h: 90, kind: 'pipe' },
      { x: 1580, y: 355, w: 85, h: 26, kind: 'stone' },
      { x: 1790, y: 310, w: 90, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 76, moveSpeed: 3.1 },
      { x: 2040, y: 375, w: 85, h: 26, kind: 'brick' },
      { x: 2245, y: 305, w: 90, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 72, moveSpeed: 3.1 },
      { x: 2430, y: GROUND_Y, w: 480, h: 120, kind: 'stone' },
      { x: 2560, y: 346, w: 165, h: 28, kind: 'brick' },
      { x: 3025, y: 345, w: 90, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 68, moveSpeed: 3.2 },
      { x: 3290, y: 325, w: 90, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 62, moveSpeed: 3.2 },
      { x: 3475, y: GROUND_Y, w: 375, h: 120, kind: 'stone' },
      { x: 3530, y: 396, w: 42, h: 56, kind: 'stone' },
      { x: 3572, y: 346, w: 42, h: 106, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 170, y: 342, coins: 8 },
      { x: 1185, y: 238, coins: 10 },
      { x: 1295, y: 135, coins: 12 },
      { x: 2065, y: 265, coins: 10 },
      { x: 2625, y: 236, coins: 12 },
    ],
    coins: [
      ...coinArc(407, 325, 3, 30, 5),
      ...coinArc(595, 228, 3, 32, 5),
      ...coinArc(815, 275, 4, 34, 5),
      ...coinArc(1205, 290, 4, 36, 5),
      ...coinArc(1300, 188, 4, 36, 6),
      ...coinArc(1622, 290, 3, 32, 5),
      ...coinArc(1835, 232, 4, 36, 6),
      ...coinArc(2290, 210, 4, 32, 6),
      ...coinArc(2640, 288, 4, 36, 6),
      ...coinArc(3070, 268, 4, 34, 6),
      ...coinArc(3335, 235, 4, 34, 6),
    ],
    enemies: [
      { x: 190, y: GROUND_Y - 28, minX: 120, maxX: 270, speed: 110, kind: 'diablillo' },
      { x: 1110, y: GROUND_Y - 28, minX: 1020, maxX: 1365, speed: 138, kind: 'diablillo' },
      { x: 1260, y: GROUND_Y - 28, minX: 1040, maxX: 1365, speed: 118, kind: 'escarabajo' },
      { x: 1300, y: 244 - 28, minX: 1240, maxX: 1365, speed: 95, kind: 'diablillo' },
      { x: 2560, y: GROUND_Y - 28, minX: 2450, maxX: 2850, speed: 142, kind: 'diablillo' },
      { x: 2740, y: GROUND_Y - 28, minX: 2480, maxX: 2860, speed: 122, kind: 'escarabajo' },
      { x: 2630, y: 346 - 28, minX: 2570, maxX: 2715, speed: 102, kind: 'diablillo' },
    ],
    springs: [
      { x: 1435, y: GROUND_Y - 18 },
      { x: 2870, y: GROUND_Y - 18 },
    ],
  },

  // ==========================================================
  // MUNDO 3 · BURRAPECA'S WORLD (3-1 a 3-5 · CAOS KAIZO)
  // ==========================================================
  {
    id: 9,
    world: 3,
    slug: 'burrapeca-cienaga-babosas',
    name: '3-1 · Ciénaga de Babosas',
    subtitle: "Burrapeca's World · Babosas pegajosas, baba tóxica y cañones de fuego",
    theme: 'burrapeca_slime',
    width: 3450,
    height: WORLD_H,
    spawnX: 70,
    spawnY: 360,
    goalX: 3290,
    goalY: GROUND_Y,
    clearBonusFirst: 400,
    clearBonusReplay: 160,
    xpReward: 220,
    maxCoins: 380,
    platforms: [
      { x: 0, y: GROUND_Y, w: 300, h: 120, kind: 'stone' },
      { x: 390, y: 385, w: 95, h: 24, kind: 'brick', sticky: true },
      { x: 585, y: 325, w: 85, h: 24, kind: 'stone' },
      { x: 790, y: 355, w: 90, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 2.8 },
      { x: 1030, y: GROUND_Y, w: 460, h: 120, kind: 'stone', sticky: true },
      { x: 1130, y: 345, w: 165, h: 26, kind: 'brick' },
      { x: 1370, y: GROUND_Y - 82, w: 58, h: 82, kind: 'pipe' },
      { x: 1590, y: 335, w: 85, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 76, moveSpeed: 2.9 },
      { x: 1790, y: 280, w: 100, h: 26, kind: 'brick', sticky: true },
      { x: 2010, y: 355, w: 85, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 75, moveSpeed: 3.0 },
      { x: 2260, y: GROUND_Y, w: 440, h: 120, kind: 'stone' },
      { x: 2370, y: 340, w: 145, h: 26, kind: 'brick', sticky: true },
      { x: 2795, y: 355, w: 85, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 68, moveSpeed: 3.1 },
      { x: 3040, y: GROUND_Y, w: 410, h: 120, kind: 'stone' },
      { x: 3125, y: 394, w: 42, h: 58, kind: 'stone' },
      { x: 3167, y: 344, w: 42, h: 108, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 160, y: 342, coins: 8 },
      { x: 1190, y: 235, coins: 10 },
      { x: 1820, y: 170, coins: 10 },
      { x: 2425, y: 230, coins: 10 },
    ],
    coins: [
      ...coinArc(437, 320, 3, 32, 5),
      ...coinArc(627, 260, 3, 32, 5),
      ...coinArc(835, 275, 4, 34, 5),
      ...coinArc(1210, 285, 4, 36, 6),
      ...coinArc(1632, 235, 3, 32, 6),
      ...coinArc(2052, 275, 4, 34, 6),
      ...coinArc(2442, 280, 4, 36, 6),
      ...coinArc(2837, 275, 4, 34, 6),
    ],
    enemies: [
      { x: 190, y: GROUND_Y - 28, minX: 115, maxX: 285, speed: 95, kind: 'babosa' },
      { x: 1130, y: GROUND_Y - 28, minX: 1050, maxX: 1350, speed: 110, kind: 'babosa' },
      { x: 1210, y: 345 - 28, minX: 1140, maxX: 1285, speed: 115, kind: 'diablillo' },
      { x: 2340, y: GROUND_Y - 28, minX: 2280, maxX: 2660, speed: 118, kind: 'babosa' },
      { x: 2480, y: GROUND_Y - 28, minX: 2290, maxX: 2680, speed: 132, kind: 'diablillo' },
      { x: 2440, y: 340 - 28, minX: 2380, maxX: 2505, speed: 88, kind: 'babosa' },
    ],
    springs: [
      { x: 1455, y: GROUND_Y - 18 },
      { x: 2655, y: GROUND_Y - 18 },
    ],
    fireShooters: [
      { x: 960, y: 300, vx: -260, vy: 0, interval: 2.1, phase: 0.4 },
      { x: 1940, y: 210, vx: -240, vy: 95, interval: 1.9, phase: 1.0 },
      { x: 2980, y: 295, vx: -275, vy: 0, interval: 1.8, phase: 0.2 },
    ],
  },
  {
    id: 10,
    world: 3,
    slug: 'burrapeca-lluvia-de-fuego',
    name: '3-2 · Tormenta de Fuego',
    subtitle: 'Ruedas de fuego giratorias, ráfagas cruzadas y plataformas estrechas',
    theme: 'burrapeca_firestorm',
    width: 3650,
    height: WORLD_H,
    spawnX: 70,
    spawnY: 360,
    goalX: 3490,
    goalY: GROUND_Y,
    clearBonusFirst: 480,
    clearBonusReplay: 190,
    xpReward: 260,
    maxCoins: 420,
    platforms: [
      { x: 0, y: GROUND_Y, w: 260, h: 120, kind: 'stone' },
      { x: 350, y: 385, w: 80, h: 24, kind: 'brick' },
      { x: 545, y: 330, w: 85, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 76, moveSpeed: 3.1 },
      { x: 760, y: 350, w: 85, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 3.1 },
      { x: 990, y: GROUND_Y, w: 430, h: 120, kind: 'stone' },
      { x: 1110, y: 340, w: 155, h: 26, kind: 'brick', sticky: true },
      { x: 1525, y: 375, w: 80, h: 24, kind: 'stone' },
      { x: 1720, y: 300, w: 85, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 78, moveSpeed: 3.2 },
      { x: 1940, y: 265, w: 105, h: 26, kind: 'brick' },
      { x: 2170, y: 350, w: 85, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 75, moveSpeed: 3.2 },
      { x: 2410, y: GROUND_Y, w: 460, h: 120, kind: 'stone', sticky: true },
      { x: 2540, y: 340, w: 150, h: 26, kind: 'brick' },
      { x: 2740, y: GROUND_Y - 86, w: 58, h: 86, kind: 'pipe' },
      { x: 2980, y: 345, w: 82, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 3.3 },
      { x: 3230, y: GROUND_Y, w: 420, h: 120, kind: 'stone' },
      { x: 3320, y: 394, w: 42, h: 58, kind: 'stone' },
      { x: 3362, y: 344, w: 42, h: 108, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 150, y: 342, coins: 9 },
      { x: 1170, y: 230, coins: 11 },
      { x: 1975, y: 155, coins: 11 },
      { x: 2595, y: 230, coins: 12 },
    ],
    coins: [
      ...coinArc(390, 320, 3, 30, 5),
      ...coinArc(587, 232, 3, 32, 6),
      ...coinArc(802, 270, 4, 34, 6),
      ...coinArc(1185, 280, 4, 36, 6),
      ...coinArc(1762, 200, 3, 32, 6),
      ...coinArc(1992, 205, 4, 34, 7),
      ...coinArc(2212, 270, 4, 34, 6),
      ...coinArc(2615, 280, 4, 36, 6),
      ...coinArc(3021, 268, 4, 34, 7),
    ],
    enemies: [
      { x: 1060, y: GROUND_Y - 28, minX: 1005, maxX: 1390, speed: 125, kind: 'babosa' },
      { x: 1260, y: GROUND_Y - 28, minX: 1020, maxX: 1405, speed: 140, kind: 'diablillo' },
      { x: 2490, y: GROUND_Y - 28, minX: 2425, maxX: 2720, speed: 125, kind: 'babosa' },
      { x: 2630, y: GROUND_Y - 28, minX: 2440, maxX: 2720, speed: 142, kind: 'diablillo' },
      { x: 2600, y: 340 - 28, minX: 2550, maxX: 2675, speed: 108, kind: 'escarabajo' },
    ],
    springs: [
      { x: 1385, y: GROUND_Y - 18 },
      { x: 2835, y: GROUND_Y - 18 },
    ],
    firebars: [
      { x: 390, y: 397, count: 4, spacing: 26, speed: 2.3 },
      { x: 1185, y: 353, count: 5, spacing: 26, speed: -2.5 },
      { x: 1992, y: 278, count: 5, spacing: 26, speed: 2.6 },
      { x: 2615, y: 353, count: 5, spacing: 27, speed: -2.7 },
    ],
    fireShooters: [
      { x: 930, y: 265, vx: -280, vy: 50, interval: 1.75, phase: 0.2 },
      { x: 1650, y: 215, vx: -240, vy: 120, interval: 1.7, phase: 0.8 },
      { x: 2350, y: 270, vx: -285, vy: 0, interval: 1.65, phase: 0.4, burstCount: 2 },
      { x: 3180, y: 270, vx: -295, vy: 40, interval: 1.6, phase: 0.5 },
    ],
  },
  {
    id: 11,
    world: 3,
    slug: 'burrapeca-horizonte-sucesos',
    name: '3-3 · Horizonte de Sucesos',
    subtitle: 'Agujeros negros gravitatorios y portales espaciales entre el caos',
    theme: 'burrapeca_void',
    width: 3850,
    height: WORLD_H,
    spawnX: 70,
    spawnY: 360,
    goalX: 3690,
    goalY: GROUND_Y,
    clearBonusFirst: 560,
    clearBonusReplay: 220,
    xpReward: 300,
    maxCoins: 465,
    platforms: [
      { x: 0, y: GROUND_Y, w: 260, h: 120, kind: 'stone' },
      { x: 355, y: 385, w: 80, h: 24, kind: 'brick' },
      { x: 640, y: 345, w: 88, h: 24, kind: 'stone' },
      { x: 840, y: 335, w: 85, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 75, moveSpeed: 3.2 },
      { x: 1050, y: GROUND_Y, w: 430, h: 120, kind: 'stone' },
      { x: 1170, y: 340, w: 145, h: 26, kind: 'brick', sticky: true },
      // Warp target section (1760+)
      { x: 1750, y: 365, w: 145, h: 26, kind: 'stone' },
      { x: 2015, y: 330, w: 82, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 70, moveSpeed: 3.3 },
      { x: 2255, y: GROUND_Y, w: 430, h: 120, kind: 'stone', sticky: true },
      { x: 2380, y: 335, w: 150, h: 26, kind: 'brick' },
      { x: 2595, y: GROUND_Y - 84, w: 58, h: 84, kind: 'pipe' },
      { x: 2800, y: 345, w: 82, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 68, moveSpeed: 3.4 },
      { x: 3110, y: 360, w: 92, h: 24, kind: 'stone' },
      { x: 3390, y: GROUND_Y, w: 460, h: 120, kind: 'stone' },
      { x: 3495, y: 394, w: 42, h: 58, kind: 'stone' },
      { x: 3537, y: 344, w: 42, h: 108, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 155, y: 342, coins: 10 },
      { x: 1225, y: 230, coins: 12 },
      { x: 2440, y: 225, coins: 12 },
      { x: 3430, y: 340, coins: 12 },
    ],
    coins: [
      ...coinArc(530, 270, 4, 34, 6),
      ...coinArc(882, 235, 3, 32, 6),
      ...coinArc(1242, 280, 4, 36, 7),
      ...coinArc(1822, 300, 4, 34, 7),
      ...coinArc(2056, 250, 4, 34, 7),
      ...coinArc(2455, 275, 4, 36, 7),
      ...coinArc(2841, 265, 4, 34, 7),
      ...coinArc(3265, 270, 4, 36, 8),
    ],
    enemies: [
      { x: 1120, y: GROUND_Y - 28, minX: 1065, maxX: 1455, speed: 128, kind: 'babosa' },
      { x: 1290, y: GROUND_Y - 28, minX: 1080, maxX: 1465, speed: 145, kind: 'diablillo' },
      { x: 1810, y: 365 - 28, minX: 1760, maxX: 1885, speed: 95, kind: 'babosa' },
      { x: 2330, y: GROUND_Y - 28, minX: 2270, maxX: 2575, speed: 130, kind: 'babosa' },
      { x: 2490, y: GROUND_Y - 28, minX: 2290, maxX: 2580, speed: 148, kind: 'diablillo' },
    ],
    springs: [
      { x: 1445, y: GROUND_Y - 18 },
      { x: 2655, y: GROUND_Y - 18 },
    ],
    firebars: [
      { x: 684, y: 357, count: 4, spacing: 25, speed: 2.5 },
      { x: 2455, y: 348, count: 5, spacing: 26, speed: -2.8 },
    ],
    fireShooters: [
      { x: 1680, y: 210, vx: 0, vy: 0, aimAtPlayer: true, speed: 270, interval: 1.9, phase: 0.4 },
      { x: 3040, y: 240, vx: -290, vy: 35, interval: 1.65, phase: 0.3 },
    ],
    blackHoles: [
      { x: 540, y: 235, mode: 'pull', pullRadius: 155, killRadius: 22, pullStrength: 310 },
      {
        x: 1565,
        y: 255,
        mode: 'warp',
        pullRadius: 110,
        killRadius: 26,
        pullStrength: 180,
        targetX: 1785,
        targetY: 275,
        exitVx: 160,
        exitVy: -180,
      },
      { x: 3260, y: 235, mode: 'pull', pullRadius: 160, killRadius: 24, pullStrength: 325 },
    ],
  },
  {
    id: 12,
    world: 3,
    slug: 'burrapeca-colapso-del-vacio',
    name: '3-4 · Colapso del Vacío',
    subtitle: 'Fuego teledirigido, portales encadenados y ciénagas móviles',
    theme: 'burrapeca_chaos',
    width: 4050,
    height: WORLD_H,
    spawnX: 65,
    spawnY: 360,
    goalX: 3890,
    goalY: GROUND_Y,
    clearBonusFirst: 680,
    clearBonusReplay: 270,
    xpReward: 360,
    maxCoins: 525,
    platforms: [
      { x: 0, y: GROUND_Y, w: 240, h: 120, kind: 'stone' },
      { x: 330, y: 385, w: 76, h: 24, kind: 'brick', sticky: true },
      { x: 520, y: 320, w: 80, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 3.3 },
      { x: 760, y: 345, w: 78, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 78, moveSpeed: 3.4 },
      { x: 960, y: GROUND_Y, w: 420, h: 120, kind: 'stone' },
      { x: 1080, y: 345, w: 150, h: 26, kind: 'brick', sticky: true },
      { x: 1295, y: GROUND_Y - 86, w: 58, h: 86, kind: 'pipe' },
      // Warp 1 exit zone
      { x: 1640, y: 350, w: 130, h: 26, kind: 'stone' },
      { x: 1900, y: 325, w: 80, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 3.4 },
      { x: 2145, y: GROUND_Y, w: 440, h: 120, kind: 'stone', sticky: true },
      { x: 2265, y: 340, w: 150, h: 26, kind: 'brick' },
      { x: 2350, y: 236, w: 120, h: 26, kind: 'brick' },
      { x: 2700, y: 350, w: 80, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 78, moveSpeed: 3.5 },
      { x: 2910, y: 285, w: 84, h: 24, kind: 'stone', sticky: true },
      { x: 3120, y: 345, w: 80, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 74, moveSpeed: 3.5 },
      // Warp 2 exit zone -> finish
      { x: 3585, y: GROUND_Y, w: 465, h: 120, kind: 'stone' },
      { x: 3705, y: 394, w: 42, h: 58, kind: 'stone' },
      { x: 3747, y: 344, w: 42, h: 108, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 140, y: 342, coins: 10 },
      { x: 1135, y: 235, coins: 12 },
      { x: 2390, y: 128, coins: 14 },
      { x: 3640, y: 340, coins: 14 },
    ],
    coins: [
      ...coinArc(368, 320, 3, 30, 6),
      ...coinArc(560, 240, 4, 34, 7),
      ...coinArc(799, 242, 3, 32, 7),
      ...coinArc(1155, 285, 4, 36, 7),
      ...coinArc(1705, 285, 4, 34, 7),
      ...coinArc(1940, 245, 4, 34, 7),
      ...coinArc(2410, 178, 4, 36, 8),
      ...coinArc(2740, 245, 3, 32, 8),
      ...coinArc(3160, 265, 4, 34, 8),
    ],
    enemies: [
      { x: 1040, y: GROUND_Y - 28, minX: 980, maxX: 1280, speed: 132, kind: 'babosa' },
      { x: 1190, y: GROUND_Y - 28, minX: 990, maxX: 1280, speed: 148, kind: 'diablillo' },
      { x: 1690, y: 350 - 28, minX: 1650, maxX: 1760, speed: 105, kind: 'babosa' },
      { x: 2230, y: GROUND_Y - 28, minX: 2165, maxX: 2565, speed: 136, kind: 'babosa' },
      { x: 2410, y: GROUND_Y - 28, minX: 2180, maxX: 2575, speed: 152, kind: 'diablillo' },
      { x: 2340, y: 340 - 28, minX: 2275, maxX: 2405, speed: 112, kind: 'escarabajo' },
      { x: 3650, y: GROUND_Y - 28, minX: 3600, maxX: 3700, speed: 115, kind: 'babosa' },
    ],
    springs: [
      { x: 1350, y: GROUND_Y - 18 },
      { x: 2550, y: GROUND_Y - 18 },
    ],
    firebars: [
      { x: 368, y: 397, count: 4, spacing: 26, speed: 2.7 },
      { x: 1155, y: 358, count: 5, spacing: 26, speed: -2.8 },
      { x: 2340, y: 353, count: 6, spacing: 26, speed: 2.9 },
      { x: 2952, y: 297, count: 5, spacing: 26, speed: -3.0 },
    ],
    fireShooters: [
      { x: 910, y: 250, vx: -300, vy: 45, interval: 1.55, phase: 0.2, burstCount: 2 },
      { x: 1850, y: 210, vx: 0, vy: 0, aimAtPlayer: true, speed: 285, interval: 1.75, phase: 0.6 },
      { x: 2660, y: 240, vx: -290, vy: 50, interval: 1.5, phase: 0.3, burstCount: 2 },
      { x: 3540, y: 255, vx: 0, vy: 0, aimAtPlayer: true, speed: 295, interval: 1.65, phase: 0.1 },
    ],
    blackHoles: [
      { x: 675, y: 215, mode: 'pull', pullRadius: 155, killRadius: 23, pullStrength: 335 },
      {
        x: 1470,
        y: 250,
        mode: 'warp',
        pullRadius: 115,
        killRadius: 26,
        pullStrength: 185,
        targetX: 1685,
        targetY: 260,
        exitVx: 170,
        exitVy: -180,
      },
      { x: 2055, y: 210, mode: 'pull', pullRadius: 155, killRadius: 23, pullStrength: 345 },
      {
        x: 3340,
        y: 260,
        mode: 'warp',
        pullRadius: 120,
        killRadius: 26,
        pullStrength: 195,
        targetX: 3615,
        targetY: 310,
        exitVx: 180,
        exitVy: -190,
      },
    ],
  },
  {
    id: 13,
    world: 3,
    slug: 'juicio-de-burrapeca',
    name: '3-5 · EL JUICIO DE BURRAPECA',
    subtitle: 'CASI IMPOSIBLE · Caos total de fuego, babosas y agujeros negros',
    theme: 'burrapeca_omega',
    width: 4550,
    height: WORLD_H,
    spawnX: 65,
    spawnY: 360,
    goalX: 4440,
    goalY: GROUND_Y,
    clearBonusFirst: 1200,
    clearBonusReplay: 450,
    xpReward: 550,
    maxCoins: 650,
    platforms: [
      { x: 0, y: GROUND_Y, w: 230, h: 120, kind: 'stone' },
      { x: 325, y: 390, w: 72, h: 24, kind: 'brick', sticky: true },
      { x: 505, y: 335, w: 76, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 75, moveSpeed: 3.3 },
      { x: 705, y: 350, w: 76, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 3.4 },
      // Checkpoint Island 1
      { x: 940, y: GROUND_Y, w: 360, h: 120, kind: 'stone', sticky: true },
      { x: 1030, y: 345, w: 150, h: 26, kind: 'brick' },
      // Warp 1 exit -> moving ferry
      { x: 1390, y: 315, w: 76, h: 24, kind: 'stone', sticky: true },
      { x: 1810, y: 340, w: 90, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 72, moveSpeed: 3.5 },
      { x: 2150, y: 360, w: 74, h: 24, kind: 'brick' },
      // Checkpoint Island 2
      { x: 2330, y: GROUND_Y, w: 380, h: 120, kind: 'stone' },
      { x: 2430, y: 348, w: 165, h: 26, kind: 'brick', sticky: true },
      { x: 2510, y: 244, w: 120, h: 26, kind: 'brick' },
      { x: 2635, y: GROUND_Y - 90, w: 58, h: 90, kind: 'pipe' },
      { x: 2810, y: 335, w: 76, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 78, moveSpeed: 3.5 },
      { x: 3005, y: 295, w: 72, h: 24, kind: 'brick', sticky: true },
      { x: 3210, y: 345, w: 76, h: 24, kind: 'moving', moveAxis: 'x', moveRange: 75, moveSpeed: 3.6 },
      // Checkpoint Island 3
      { x: 3440, y: GROUND_Y, w: 330, h: 120, kind: 'stone', sticky: true },
      // Final Warp -> Throne Lift -> Finish
      { x: 3875, y: 305, w: 76, h: 24, kind: 'stone' },
      { x: 4165, y: 370, w: 78, h: 24, kind: 'moving', moveAxis: 'y', moveRange: 55, moveSpeed: 3.6 },
      { x: 4335, y: GROUND_Y, w: 235, h: 120, kind: 'stone' },
      { x: 4355, y: 396, w: 38, h: 56, kind: 'stone' },
    ],
    bonusBlocks: [
      { x: 130, y: 342, coins: 12 },
      { x: 1090, y: 235, coins: 15 },
      { x: 2555, y: 136, coins: 16 },
      { x: 3560, y: 335, coins: 16 },
    ],
    coins: [
      ...coinArc(361, 325, 3, 28, 7),
      ...coinArc(543, 232, 3, 30, 8),
      ...coinArc(743, 270, 4, 34, 8),
      ...coinArc(1105, 285, 4, 34, 8),
      ...coinArc(1855, 260, 4, 34, 8),
      ...coinArc(2187, 295, 3, 30, 8),
      ...coinArc(2570, 185, 4, 34, 9),
      ...coinArc(2848, 230, 3, 30, 9),
      ...coinArc(3041, 230, 3, 30, 9),
      ...coinArc(3248, 265, 4, 34, 9),
      ...coinArc(4204, 285, 4, 32, 10),
    ],
    enemies: [
      { x: 140, y: GROUND_Y - 28, minX: 95, maxX: 220, speed: 122, kind: 'babosa' },
      { x: 1010, y: GROUND_Y - 28, minX: 955, maxX: 1275, speed: 142, kind: 'babosa' },
      { x: 1170, y: GROUND_Y - 28, minX: 970, maxX: 1280, speed: 158, kind: 'diablillo' },
      { x: 1100, y: 345 - 28, minX: 1040, maxX: 1170, speed: 105, kind: 'babosa' },
      { x: 2420, y: GROUND_Y - 28, minX: 2345, maxX: 2625, speed: 146, kind: 'babosa' },
      { x: 2560, y: GROUND_Y - 28, minX: 2360, maxX: 2625, speed: 162, kind: 'diablillo' },
      { x: 2515, y: 348 - 28, minX: 2440, maxX: 2585, speed: 125, kind: 'escarabajo' },
      { x: 3530, y: GROUND_Y - 28, minX: 3455, maxX: 3730, speed: 148, kind: 'babosa' },
      { x: 3650, y: GROUND_Y - 28, minX: 3470, maxX: 3730, speed: 165, kind: 'diablillo' },
      { x: 4380, y: GROUND_Y - 28, minX: 4345, maxX: 4435, speed: 115, kind: 'babosa' },
    ],
    springs: [
      { x: 1265, y: GROUND_Y - 18 },
      { x: 3735, y: GROUND_Y - 18 },
    ],
    firebars: [
      { x: 210, y: 385, count: 4, spacing: 26, speed: 2.8 },
      { x: 1120, y: 358, count: 6, spacing: 26, speed: -3.0 },
      { x: 2565, y: 345, count: 6, spacing: 26, speed: 3.1 },
      { x: 3248, y: 252, count: 5, spacing: 26, speed: -3.2 },
      { x: 4410, y: 385, count: 5, spacing: 26, speed: 3.3 },
    ],
    fireShooters: [
      { x: 930, y: 300, vx: -315, vy: 0, interval: 1.45, phase: 0.2, burstCount: 2 },
      { x: 1750, y: 205, vx: 0, vy: 0, aimAtPlayer: true, speed: 295, interval: 1.55, phase: 0.4 },
      { x: 2300, y: 230, vx: -320, vy: 55, interval: 1.4, phase: 0.3, burstCount: 2 },
      { x: 2970, y: 195, vx: -280, vy: 110, interval: 1.45, phase: 0.7 },
      { x: 3420, y: 260, vx: 0, vy: 0, aimAtPlayer: true, speed: 305, interval: 1.45, phase: 0.2 },
      { x: 4310, y: 245, vx: -325, vy: 45, interval: 1.35, phase: 0.1, burstCount: 2 },
    ],
    blackHoles: [
      { x: 545, y: 195, mode: 'pull', pullRadius: 165, killRadius: 23, pullStrength: 350 },
      {
        x: 1535,
        y: 250,
        mode: 'warp',
        pullRadius: 115,
        killRadius: 26,
        pullStrength: 190,
        targetX: 1745,
        targetY: 235,
        exitVx: 220,
        exitVy: -200,
      },
      { x: 2065, y: 225, mode: 'pull', pullRadius: 165, killRadius: 24, pullStrength: 355 },
      { x: 3110, y: 205, mode: 'pull', pullRadius: 165, killRadius: 24, pullStrength: 365 },
      {
        x: 3990,
        y: 235,
        mode: 'warp',
        pullRadius: 120,
        killRadius: 26,
        pullStrength: 195,
        targetX: 4125,
        targetY: 270,
        exitVx: 185,
        exitVy: -180,
      },
    ],
  },
];

export function getPlatformerLevel(id: number): PlatformerLevelDef | undefined {
  return PLATFORMER_LEVELS.find((l) => l.id === id);
}

/** World 3 (Burrapeca's World) grants 4 hearts instead of 3. */
export function getLevelMaxHearts(level: Pick<PlatformerLevelDef, 'world'>): number {
  return level.world === 3 ? 4 : 3;
}

/** Computes a guaranteed-reachable midpoint heart pickup above a platform near level.width / 2. */
export function getLevelHeartPickup(level: PlatformerLevelDef): { x: number; y: number } {
  const midX = level.width * 0.5;
  const candidates = level.platforms.filter((p) => !p.moveAxis && p.kind !== 'pipe' && p.w >= 48);
  const pool = candidates.length > 0 ? candidates : level.platforms;

  let best = pool[0];
  let bestDist = Number.POSITIVE_INFINITY;
  let bestX = midX;

  for (const p of pool) {
    const pad = Math.min(28, p.w * 0.25);
    const clampedX = Math.max(p.x + pad, Math.min(p.x + p.w - pad, midX));
    const dist = Math.abs(clampedX - midX);
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
      bestX = clampedX;
    }
  }

  let hx = Math.round(bestX);
  let hy = Math.round(best.y - 44);

  // Avoid overlapping any bonus block sitting right above the chosen spot
  for (const b of level.bonusBlocks) {
    if (Math.abs(hx - (b.x + 18)) < 36 && Math.abs(hy - (b.y + 18)) < 40) {
      hy = Math.min(hy, b.y - 34);
    }
  }

  // Keep inside visible vertical bounds
  hy = Math.max(96, Math.min(GROUND_Y - 36, hy));
  return { x: hx, y: hy };
}
