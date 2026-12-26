export type MineOreType =
  | 'stone'
  | 'deepslate'
  | 'coal'
  | 'bronze'
  | 'iron'
  | 'silver'
  | 'gold'
  | 'emerald'
  | 'ruby'
  | 'diamond'
  | 'amethyst';

export type MineBlockType = MineOreType | 'bedrock' | 'safe_stone' | 'air';

export type MinePickaxeSlug = 'madera' | 'piedra' | 'bronce' | 'hierro' | 'oro' | 'diamante';

export interface MineOreDef {
  type: MineOreType;
  name: string;
  shortName: string;
  valueGzc: number;
  hardness: number; // Base seconds to break with starter wood pickaxe
  requiredTier: number; // Minimum pickaxe tier to mine cleanly
  color: string;
  veinColor: string;
  emissive: string;
  emissiveIntensity: number;
  minY: number;
  maxY: number;
  rarityLabel: string;
}

export interface MinePickaxeDef {
  slug: MinePickaxeSlug;
  name: string;
  tier: number;
  price: number;
  power: number; // Speed multiplier against block hardness
  maxUses: number; // Balanced durability (blocks mined before breaking)
  bonusValuePct: number; // Extra GZC when selling? Kept 0 except subtle endgame perk
  description: string;
  headColor: string;
  handleColor: string;
  emissive?: string;
}

export const MINE_DAILY_SELL_CAP = 10_000;

export const MINE_BOUNDS = {
  minX: -19,
  maxX: 19,
  minY: -20,
  maxY: 5,
  minZ: -7,
  maxZ: 21,
} as const;

export const MINE_SAFE_ZONE = {
  minX: -6,
  maxX: 6,
  minY: 0,
  maxY: 5,
  minZ: -7,
  maxZ: 2,
} as const;

export const MINE_SPAWN_POS = { x: 0, y: 1.01, z: -2.2, yaw: Math.PI } as const;
// Note: Three.js camera looks along -Z when yaw = 0, so yaw = Math.PI looks toward +Z (into the cavern!)

export const MINE_STALL_POS = {
  exit: { x: 0, y: 1.0, z: -5.8, radius: 2.35 },
  shop: { x: -4.4, y: 1.0, z: -2.0, radius: 2.55 },
  sell: { x: 4.4, y: 1.0, z: -2.0, radius: 2.55 },
  ranking: { x: 3.85, y: 1.0, z: -5.1, radius: 2.55 },
} as const;

export const MINE_ORES: readonly MineOreDef[] = [
  {
    type: 'stone',
    name: 'Piedra de Sierra',
    shortName: 'Piedra',
    valueGzc: 0,
    hardness: 1.35,
    requiredTier: 1,
    color: '#7d7f82',
    veinColor: '#66686c',
    emissive: '#000000',
    emissiveIntensity: 0,
    minY: -20,
    maxY: 5,
    rarityLabel: 'Roca común',
  },
  {
    type: 'deepslate',
    name: 'Pizarra Profunda',
    shortName: 'Pizarra',
    valueGzc: 0,
    hardness: 2.15,
    requiredTier: 1,
    color: '#43474f',
    veinColor: '#2e3239',
    emissive: '#000000',
    emissiveIntensity: 0,
    minY: -20,
    maxY: -8,
    rarityLabel: 'Roca profunda',
  },
  {
    type: 'coal',
    name: 'Carbón Mineral',
    shortName: 'Carbón',
    valueGzc: 18,
    hardness: 1.7,
    requiredTier: 1,
    color: '#6e7175',
    veinColor: '#18181b',
    emissive: '#000000',
    emissiveIntensity: 0,
    minY: -20,
    maxY: 4,
    rarityLabel: 'Común',
  },
  {
    type: 'bronze',
    name: 'Mena de Bronce',
    shortName: 'Bronce',
    valueGzc: 42,
    hardness: 2.15,
    requiredTier: 1,
    color: '#717378',
    veinColor: '#d97736',
    emissive: '#78350f',
    emissiveIntensity: 0.25,
    minY: -20,
    maxY: 4,
    rarityLabel: 'Común',
  },
  {
    type: 'iron',
    name: 'Mena de Hierro',
    shortName: 'Hierro',
    valueGzc: 72,
    hardness: 2.65,
    requiredTier: 1,
    color: '#6b6f75',
    veinColor: '#e2c4a8',
    emissive: '#4b3b2c',
    emissiveIntensity: 0.16,
    minY: -20,
    maxY: 4,
    rarityLabel: 'Frecuente',
  },
  {
    type: 'silver',
    name: 'Mena de Plata',
    shortName: 'Plata',
    valueGzc: 125,
    hardness: 3.15,
    requiredTier: 2,
    color: '#62666e',
    veinColor: '#e2e8f0',
    emissive: '#64748b',
    emissiveIntensity: 0.35,
    minY: -20,
    maxY: 2,
    rarityLabel: 'Poco común',
  },
  {
    type: 'gold',
    name: 'Mena de Oro',
    shortName: 'Oro',
    valueGzc: 215,
    hardness: 3.85,
    requiredTier: 2,
    color: '#5a5d64',
    veinColor: '#facc15',
    emissive: '#b45309',
    emissiveIntensity: 0.52,
    minY: -20,
    maxY: 1,
    rarityLabel: 'Raro',
  },
  {
    type: 'emerald',
    name: 'Esmeralda Viva',
    shortName: 'Esmeralda',
    valueGzc: 340,
    hardness: 4.7,
    requiredTier: 3,
    color: '#51545c',
    veinColor: '#10b981',
    emissive: '#059669',
    emissiveIntensity: 0.68,
    minY: -20,
    maxY: -2,
    rarityLabel: 'Épico',
  },
  {
    type: 'ruby',
    name: 'Rubí de la Sierra',
    shortName: 'Rubí',
    valueGzc: 470,
    hardness: 5.3,
    requiredTier: 3,
    color: '#4a4d55',
    veinColor: '#f43f5e',
    emissive: '#be123c',
    emissiveIntensity: 0.72,
    minY: -20,
    maxY: -5,
    rarityLabel: 'Épico',
  },
  {
    type: 'diamond',
    name: 'Diamante Puro',
    shortName: 'Diamante',
    valueGzc: 690,
    hardness: 6.4,
    requiredTier: 4,
    color: '#434750',
    veinColor: '#22d3ee',
    emissive: '#0891b2',
    emissiveIntensity: 0.88,
    minY: -20,
    maxY: -8,
    rarityLabel: 'Legendario',
  },
  {
    type: 'amethyst',
    name: 'Amatista Ancestral',
    shortName: 'Amatista',
    valueGzc: 960,
    hardness: 7.4,
    requiredTier: 4,
    color: '#3f424b',
    veinColor: '#c084fc',
    emissive: '#7e22ce',
    emissiveIntensity: 0.95,
    minY: -20,
    maxY: -11,
    rarityLabel: 'Mítico',
  },
] as const;

export const MINE_ORES_BY_TYPE = new Map<MineOreType, MineOreDef>(
  MINE_ORES.map((o) => [o.type, o]),
);

export const MINE_SELLABLE_ORES = MINE_ORES.filter((o) => o.valueGzc > 0);

export const MINE_PICKAXES: readonly MinePickaxeDef[] = [
  {
    slug: 'madera',
    name: 'Pico de Madera',
    tier: 1,
    price: 0,
    power: 1.0,
    maxUses: 18,
    bonusValuePct: 0,
    description: 'Gratis de inicio (18 usos). Pica piedra, carbón, bronce y hierro.',
    headColor: '#a16207',
    handleColor: '#713f12',
  },
  {
    slug: 'piedra',
    name: 'Pico de Piedra',
    tier: 2,
    price: 350,
    power: 1.65,
    maxUses: 32,
    bonusValuePct: 0,
    description: 'Más rápido (32 usos). Desbloquea plata y oro.',
    headColor: '#94a3b8',
    handleColor: '#78350f',
  },
  {
    slug: 'bronce',
    name: 'Pico de Bronce',
    tier: 2,
    price: 950,
    power: 2.35,
    maxUses: 48,
    bonusValuePct: 0,
    description: 'Aleación templada (48 usos). Pica galerías con soltura.',
    headColor: '#d97736',
    handleColor: '#6b3410',
  },
  {
    slug: 'hierro',
    name: 'Pico de Hierro',
    tier: 3,
    price: 2400,
    power: 3.3,
    maxUses: 68,
    bonusValuePct: 0,
    description: 'Acero minero (68 usos). Desbloquea esmeraldas y rubíes.',
    headColor: '#e2e8f0',
    handleColor: '#5c3416',
  },
  {
    slug: 'oro',
    name: 'Pico de Oro',
    tier: 4,
    price: 5200,
    power: 4.5,
    maxUses: 85,
    bonusValuePct: 0,
    description: 'Ultra veloz (85 usos). Capaz de picar diamante y amatista.',
    headColor: '#facc15',
    handleColor: '#4a2511',
    emissive: '#b45309',
  },
  {
    slug: 'diamante',
    name: 'Pico de Diamante',
    tier: 5,
    price: 11500,
    power: 6.4,
    maxUses: 125,
    bonusValuePct: 0,
    description: 'Legendario (125 usos). Pulveriza cualquier cristal al instante.',
    headColor: '#22d3ee',
    handleColor: '#3b2416',
    emissive: '#0891b2',
  },
] as const;

export const MINE_PICKAXES_BY_SLUG = new Map<MinePickaxeSlug, MinePickaxeDef>(
  MINE_PICKAXES.map((p) => [p.slug, p]),
);

export function hashStringToSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function hash3D(seed: number, x: number, y: number, z: number): number {
  let n = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function mineCoordKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function isMineInBounds(x: number, y: number, z: number): boolean {
  return (
    x >= MINE_BOUNDS.minX &&
    x <= MINE_BOUNDS.maxX &&
    y >= MINE_BOUNDS.minY &&
    y <= MINE_BOUNDS.maxY &&
    z >= MINE_BOUNDS.minZ &&
    z <= MINE_BOUNDS.maxZ
  );
}

/**
 * Inside the safe-zone interior air space where players spawn, trade & exit.
 */
export function isMineSafeZoneAir(x: number, y: number, z: number): boolean {
  return (
    x >= MINE_SAFE_ZONE.minX + 1 &&
    x <= MINE_SAFE_ZONE.maxX - 1 &&
    y >= 1 &&
    y <= 4 &&
    z >= MINE_SAFE_ZONE.minZ + 1 &&
    z <= MINE_SAFE_ZONE.maxZ
  );
}

/**
 * Indestructible boundary of the safe entrance hub (floor, side walls, roof, back portal).
 */
export function isMineSafeZoneProtectedBlock(x: number, y: number, z: number): boolean {
  if (
    x >= MINE_SAFE_ZONE.minX &&
    x <= MINE_SAFE_ZONE.maxX &&
    z >= MINE_SAFE_ZONE.minZ &&
    z <= MINE_SAFE_ZONE.maxZ
  ) {
    // Floor slab at y = 0 and ceiling at y = 5, plus outer back/side walls
    if (y === 0 || y === 5) return true;
    if (z === MINE_SAFE_ZONE.minZ) return true;
    if ((x === MINE_SAFE_ZONE.minX || x === MINE_SAFE_ZONE.maxX) && z <= 1 && y >= 0 && y <= 5) {
      return true;
    }
  }
  return false;
}

export function isMineBedrock(x: number, y: number, z: number): boolean {
  if (
    x === MINE_BOUNDS.minX ||
    x === MINE_BOUNDS.maxX ||
    z === MINE_BOUNDS.maxZ ||
    y === MINE_BOUNDS.minY ||
    y === MINE_BOUNDS.maxY
  ) {
    return true;
  }
  // Behind the safe-zone north border, everything north of z = 2 outside [-6..6] is solid bedrock shell
  if (z <= 1 && (x < MINE_SAFE_ZONE.minX || x > MINE_SAFE_ZONE.maxX)) {
    return true;
  }
  return isMineSafeZoneProtectedBlock(x, y, z);
}

function smoothNoise3D(seed: number, x: number, y: number, z: number, scale: number): number {
  const sx = x / scale;
  const sy = y / scale;
  const sz = z / scale;
  const ix = Math.floor(sx);
  const iy = Math.floor(sy);
  const iz = Math.floor(sz);
  const fx = sx - ix;
  const fy = sy - iy;
  const fz = sz - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  const c000 = hash3D(seed, ix, iy, iz);
  const c100 = hash3D(seed, ix + 1, iy, iz);
  const c010 = hash3D(seed, ix, iy + 1, iz);
  const c110 = hash3D(seed, ix + 1, iy + 1, iz);
  const c001 = hash3D(seed, ix, iy, iz + 1);
  const c101 = hash3D(seed, ix + 1, iy, iz + 1);
  const c011 = hash3D(seed, ix, iy + 1, iz + 1);
  const c111 = hash3D(seed, ix + 1, iy + 1, iz + 1);

  const x00 = lerp(c000, c100, ux);
  const x10 = lerp(c010, c110, ux);
  const x01 = lerp(c001, c101, ux);
  const x11 = lerp(c011, c111, ux);

  return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz);
}

/**
 * Determines the deterministic base voxel block at (x, y, z) for a given daily reset `dayKey`.
 * Both server and client call this exact same function so the entire 40x25x28 cave matches 100%
 * while only storing/sending the mined block deltas!
 */
export function getBaseBlockAt(dayKey: string, x: number, y: number, z: number): MineBlockType {
  if (!isMineInBounds(x, y, z)) return 'bedrock';

  // Safe hub open interior
  if (isMineSafeZoneAir(x, y, z)) return 'air';

  // Safe hub indestructible frame (timber/stone border)
  if (isMineSafeZoneProtectedBlock(x, y, z)) return 'safe_stone';

  // Outer world bedrock limits
  if (isMineBedrock(x, y, z)) return 'bedrock';

  const seed = hashStringToSeed(`alcala-mine:${dayKey}`);

  // Carved wide entry terrace / starter cavern immediately ahead of the safe hub (z = 2..11)
  if (z >= 2 && z <= 10 && Math.abs(x) <= 7) {
    // Open upper headroom so players immediately see a dramatic wide cavern & ore faces
    const dropFloor = z <= 5 ? 0 : z <= 8 ? -1 : -2;
    if (y >= dropFloor + 1 && y <= 4) {
      // Leave a couple of natural pillars for visual depth
      const leftPillar = x === -5 && z === 7 && y <= 4;
      const rightPillar = x === 5 && z === 7 && y <= 4;
      if (!leftPillar && !rightPillar) {
        return 'air';
      }
    }
    // Guarantee walkable stepping stones right out the entrance
    if (Math.abs(x) <= 2 && z === 3 && y === 0) return 'safe_stone';
  }

  // Sculpted organic cave galleries spreading left, right, forward & downward
  const bigCave = smoothNoise3D(seed + 101, x, y * 1.35, z, 5.8);
  const tunnelA = smoothNoise3D(seed + 307, x, y * 1.2, z, 3.6);
  const tunnelB = smoothNoise3D(seed + 719, x + 13, y * 1.2, z - 9, 4.1);

  // Two side exploration galleries from the main cavern
  const inLeftGallery = x <= -6 && x >= -15 && z >= 4 && z <= 13 && y >= -3 && y <= 2;
  const inRightGallery = x >= 6 && x <= 15 && z >= 4 && z <= 13 && y >= -3 && y <= 2;
  if ((inLeftGallery || inRightGallery) && bigCave > 0.44 && y >= -2 && y <= 2) {
    return 'air';
  }

  // Deeper central vertical pit / winding spiral cavern below the main hall
  const distCenter = Math.hypot(x, z - 12);
  if (y <= -2 && y >= -15 && distCenter < 5.5 + (bigCave - 0.5) * 4.5 && tunnelA > 0.36) {
    return 'air';
  }

  // General organic air pockets & tunnels across the whole mountain
  if (y <= 3 && y >= -17 && z >= 4 && bigCave > 0.62 && tunnelB > 0.42) {
    return 'air';
  }

  // Deterministic multi-block ore vein clusters (2, 3, 4, or 5 connected blocks!)
  // Uses a 3x3x3 coarse cell neighborhood so veins never cut off awkwardly at chunk borders.
  const CELL = 3;
  const baseCx = Math.floor(x / CELL);
  const baseCy = Math.floor(y / CELL);
  const baseCz = Math.floor(z / CELL);

  const pickOreForVein = (vy: number, roll: number): MineOreType => {
    const deep = Math.max(0, Math.min(1, (-vy + 1) / 19));
    if (vy <= -11 && roll < 0.08 + deep * 0.065) return 'amethyst';
    if (vy <= -8 && roll < 0.17 + deep * 0.075) return 'diamond';
    if (vy <= -5 && roll < 0.265 + deep * 0.07) return 'ruby';
    if (vy <= -2 && roll < 0.37 + deep * 0.06) return 'emerald';
    if (vy <= 1 && roll < 0.49 + deep * 0.05) return 'gold';
    if (vy <= 2 && roll < 0.62) return 'silver';
    if (roll < 0.76) return 'iron';
    if (roll < 0.89) return 'bronze';
    return 'coal';
  };

  let bestOre: MineOreType | null = null;
  let bestPriority = -1;

  for (let dcz = -1; dcz <= 1; dcz++) {
    for (let dcy = -1; dcy <= 1; dcy++) {
      for (let dcx = -1; dcx <= 1; dcx++) {
        const cx = baseCx + dcx;
        const cy = baseCy + dcy;
        const cz = baseCz + dcz;

        // High vein spawn chance per 3x3x3 cell (~88% of cells contain a rich multi-block vein)
        const spawnRoll = hash3D(seed + 1777, cx, cy, cz);
        if (spawnRoll > 0.88) continue;

        const ox = cx * CELL + Math.floor(hash3D(seed + 2111, cx, cy, cz) * CELL);
        const oy = cy * CELL + Math.floor(hash3D(seed + 2333, cx, cy, cz) * CELL);
        const oz = cz * CELL + Math.floor(hash3D(seed + 2557, cx, cy, cz) * CELL);

        // Quick Manhattan bounding reject (5-block veins stay within distance <= 3 from origin)
        if (Math.abs(x - ox) + Math.abs(y - oy) + Math.abs(z - oz) > 3) continue;

        const oreRoll = hash3D(seed + 2999, cx, cy, cz);
        const oreType = pickOreForVein(oy, oreRoll);

        // Choose random cluster size: 2, 3, 4, or 5 connected blocks!
        const sizeRoll = hash3D(seed + 3313, cx, cy, cz);
        const veinSize = sizeRoll < 0.16 ? 2 : sizeRoll < 0.46 ? 3 : sizeRoll < 0.8 ? 4 : 5;

        // Build deterministic connected orthogonal steps from origin
        const dirs: [number, number, number][] = [
          [1, 0, 0],
          [-1, 0, 0],
          [0, 1, 0],
          [0, -1, 0],
          [0, 0, 1],
          [0, 0, -1],
        ];
        let matched = x === ox && y === oy && z === oz;
        if (!matched) {
          let wx = ox;
          let wy = oy;
          let wz = oz;
          for (let step = 1; step < veinSize; step++) {
            const dIdx = Math.floor(hash3D(seed + 4001 + step * 73, cx, cy, cz) * dirs.length);
            const [dx, dy, dz] = dirs[dIdx];
            // Branch from origin on later steps for compact chunkier veins
            if (step >= 3 && hash3D(seed + 4999 + step * 19, cx, cy, cz) > 0.45) {
              wx = ox + dx;
              wy = oy + dy;
              wz = oz + dz;
            } else {
              wx += dx;
              wy += dy;
              wz += dz;
            }
            if (x === wx && y === wy && z === wz) {
              matched = true;
              break;
            }
          }
        }

        if (matched) {
          const priority = MINE_ORES_BY_TYPE.get(oreType)?.valueGzc ?? 0;
          if (priority > bestPriority) {
            bestPriority = priority;
            bestOre = oreType;
          }
        }
      }
    }
  }

  if (bestOre) return bestOre;
  return y <= -8 ? 'deepslate' : 'stone';
}

export function isSolidBlock(block: MineBlockType): boolean {
  return block !== 'air';
}

export function isMineableBlock(block: MineBlockType): block is MineOreType {
  return block !== 'air' && block !== 'bedrock' && block !== 'safe_stone';
}

export function computeBreakDurationSeconds(
  block: MineOreType,
  pickaxeSlug: MinePickaxeSlug,
): { seconds: number; canHarvest: boolean; requiredPickaxeName: string | null } {
  const ore = MINE_ORES_BY_TYPE.get(block)!;
  const pick = MINE_PICKAXES_BY_SLUG.get(pickaxeSlug) ?? MINE_PICKAXES[0];
  if (pick.tier < ore.requiredTier) {
    const req = MINE_PICKAXES.find((p) => p.tier >= ore.requiredTier);
    return {
      seconds: ore.hardness * 4,
      canHarvest: false,
      requiredPickaxeName: req?.name ?? 'un pico mejor',
    };
  }
  return {
    seconds: Math.max(0.24, ore.hardness / pick.power),
    canHarvest: true,
    requiredPickaxeName: null,
  };
}

export function getOreInventoryTotalValue(ores: Record<string, number>): number {
  let total = 0;
  for (const [key, qty] of Object.entries(ores)) {
    if (!qty || qty <= 0) continue;
    const def = MINE_ORES_BY_TYPE.get(key as MineOreType);
    if (def && def.valueGzc > 0) {
      total += def.valueGzc * qty;
    }
  }
  return total;
}

export function getOreInventoryTotalCount(ores: Record<string, number>): number {
  let total = 0;
  for (const [key, qty] of Object.entries(ores)) {
    if (!qty || qty <= 0) continue;
    const def = MINE_ORES_BY_TYPE.get(key as MineOreType);
    if (def && def.valueGzc > 0) total += qty;
  }
  return total;
}
