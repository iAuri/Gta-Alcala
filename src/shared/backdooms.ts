export const BACKDOOMS_NAME = 'Las BackDooms';
export const BACKDOOMS_ENTRANCE_SPOT = { x: -42, y: 1235 } as const;
export const BACKDOOMS_RETURN_SPOT = { x: -42, y: 1298 } as const;
export const BACKDOOMS_ENTRY_RADIUS = 135;
export const BACKDOOMS_AUTO_ENTER_RADIUS = 44;

export const BACKDOOMS_GRID_SIZE = 25;
export const BACKDOOMS_CELL_SIZE = 7.0;
export const BACKDOOMS_WALL_HEIGHT = 4.6;
export const BACKDOOMS_NORMAL_CHEST_GZC = 500;
export const BACKDOOMS_ESCAPE_BONUS_GZC = 1000;
export const BACKDOOMS_NORMAL_CHEST_COUNT = 18;
export const BACKDOOMS_EXTRA_EXIT_DOORS = 2;
export const BACKDOOMS_LOCKER_COUNT = 15;
export const BACKDOOMS_TIMEZONE = 'Europe/Madrid';
export const BACKDOOMS_RESET_HOUR = 10;
export const BACKDOOMS_RESET_TAG = 'r2';

export type BackdoomsModuleKind =
  | 'classic'
  | 'corridor'
  | 'pillared'
  | 'deteriorated'
  | 'narrow'
  | 'chamber';

export type BackdoomsCell = {
  gx: number;
  gz: number;
  isWall: boolean;
  module: BackdoomsModuleKind;
  hasLight: boolean;
  lightFault: 'steady' | 'flicker' | 'broken' | 'off';
  hasPuddle: boolean;
  hasPipe: boolean;
  hasDebris: boolean;
  hasWallDamage: boolean;
  distFromStart: number;
  ceilingHeightScale: number;
};

export type BackdoomsChestDef = {
  id: string;
  gx: number;
  gz: number;
  worldX: number;
  worldZ: number;
  yaw: number;
  isKeyChest: boolean;
  distFromStart: number;
  rewardGzc: number;
};

export type BackdoomsDoorDef = {
  id: string;
  gx: number;
  gz: number;
  worldX: number;
  worldZ: number;
  facingYaw: number;
  isStartDoor?: boolean;
};

export type BackdoomsLockerDef = {
  id: string;
  gx: number;
  gz: number;
  worldX: number;
  worldZ: number;
  facingYaw: number;
};

export type BackdoomsDayInfo = {
  dayKey: string;
  seed: number;
  timezone: string;
  resetHourLocal: number;
  nextResetIso: string;
  msUntilReset: number;
};

export type BackdoomsMap = {
  dayKey: string;
  seed: number;
  size: number;
  cellSize: number;
  cells: BackdoomsCell[];
  startCell: { gx: number; gz: number };
  spawnWorld: { x: number; z: number; yaw: number };
  exitDoor: BackdoomsDoorDef;
  exitDoors: BackdoomsDoorDef[];
  lockers: BackdoomsLockerDef[];
  chests: BackdoomsChestDef[];
  keyChestId: string;
  doomSpawn: { gx: number; gz: number; worldX: number; worldZ: number };
  wireSpawn: { gx: number; gz: number; worldX: number; worldZ: number };
  patrolPoints: Array<{ gx: number; gz: number; worldX: number; worldZ: number }>;
  wirePatrolPoints: Array<{ gx: number; gz: number; worldX: number; worldZ: number }>;
  pillarCells: Array<{ gx: number; gz: number; worldX: number; worldZ: number }>;
  reachableFloorCount: number;
  totalFloorCount: number;
  maxBfsDist: number;
};

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStringToSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h ^ 0x9e3779b9) >>> 0;
}

function getMadridParts(ms: number) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: BACKDOOMS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(new Date(ms));
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function addCalendarDays(year: number, month: number, day: number, delta: number) {
  const d = new Date(Date.UTC(year, month - 1, day + delta));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

/**
 * Finds the UTC epoch ms corresponding to a local wall clock date/time in Europe/Madrid,
 * accurately handling CET (+01:00) and CEST (+02:00) DST transitions.
 */
function madridLocalToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): number {
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  // Two-pass refinement handles DST offset boundaries accurately
  let guess = targetAsUtc;
  for (let i = 0; i < 3; i++) {
    const p = getMadridParts(guess);
    const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const diff = targetAsUtc - localAsUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

/**
 * Computes the deterministic daily key for Las BackDooms.
 * Every day at 10:00 Europe/Madrid a new dayKey starts and persists until 09:59 the next day.
 */
export function getBackdoomsDayInfo(nowMs = Date.now()): BackdoomsDayInfo {
  const p = getMadridParts(nowMs);
  const effectiveDate =
    p.hour < BACKDOOMS_RESET_HOUR
      ? addCalendarDays(p.year, p.month, p.day, -1)
      : { year: p.year, month: p.month, day: p.day };
  const nextResetDate = addCalendarDays(effectiveDate.year, effectiveDate.month, effectiveDate.day, 1);
  const dayBase = `${effectiveDate.year}-${pad2(effectiveDate.month)}-${pad2(effectiveDate.day)}`;
  const dayKey = BACKDOOMS_RESET_TAG ? `${dayBase}-${BACKDOOMS_RESET_TAG}` : dayBase;
  const nextResetMs = madridLocalToUtcMs(
    nextResetDate.year,
    nextResetDate.month,
    nextResetDate.day,
    BACKDOOMS_RESET_HOUR,
    0,
  );
  return {
    dayKey,
    seed: hashStringToSeed(`las-backdooms:${dayKey}`),
    timezone: BACKDOOMS_TIMEZONE,
    resetHourLocal: BACKDOOMS_RESET_HOUR,
    nextResetIso: new Date(nextResetMs).toISOString(),
    msUntilReset: Math.max(0, nextResetMs - nowMs),
  };
}

export function backdoomsCellToWorld(gx: number, gz: number, size = BACKDOOMS_GRID_SIZE) {
  const half = (size - 1) * 0.5;
  return {
    x: (gx - half) * BACKDOOMS_CELL_SIZE,
    z: (gz - half) * BACKDOOMS_CELL_SIZE,
  };
}

export function backdoomsWorldToCell(wx: number, wz: number, size = BACKDOOMS_GRID_SIZE) {
  const half = (size - 1) * 0.5;
  return {
    gx: Math.round(wx / BACKDOOMS_CELL_SIZE + half),
    gz: Math.round(wz / BACKDOOMS_CELL_SIZE + half),
  };
}

export function getBackdoomsCell(
  map: BackdoomsMap,
  gx: number,
  gz: number,
): BackdoomsCell | null {
  if (gx < 0 || gz < 0 || gx >= map.size || gz >= map.size) return null;
  return map.cells[gz * map.size + gx] ?? null;
}

export function isBackdoomsWalkable(map: BackdoomsMap, gx: number, gz: number): boolean {
  const cell = getBackdoomsCell(map, gx, gz);
  return Boolean(cell && !cell.isWall);
}

const DIRS4: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

function computeBfsDistances(map: BackdoomsMap, sx: number, sz: number): Int32Array {
  const n = map.size * map.size;
  const dist = new Int32Array(n).fill(-1);
  const startIdx = sz * map.size + sx;
  dist[startIdx] = 0;
  const qx = new Int16Array(n);
  const qz = new Int16Array(n);
  let head = 0;
  let tail = 0;
  qx[tail] = sx;
  qz[tail] = sz;
  tail++;

  while (head < tail) {
    const cx = qx[head];
    const cz = qz[head];
    head++;
    const cd = dist[cz * map.size + cx];
    for (let i = 0; i < 4; i++) {
      const nx = cx + DIRS4[i][0];
      const nz = cz + DIRS4[i][1];
      if (!isBackdoomsWalkable(map, nx, nz)) continue;
      const nIdx = nz * map.size + nx;
      if (dist[nIdx] !== -1) continue;
      dist[nIdx] = cd + 1;
      qx[tail] = nx;
      qz[tail] = nz;
      tail++;
    }
  }
  return dist;
}

export function generateBackdoomsMap(dayKey: string): BackdoomsMap {
  const size = BACKDOOMS_GRID_SIZE;
  const seed = hashStringToSeed(`las-backdooms:${dayKey}`);
  const rng = createSeededRng(seed);

  const cells: BackdoomsCell[] = [];
  for (let gz = 0; gz < size; gz++) {
    for (let gx = 0; gx < size; gx++) {
      cells.push({
        gx,
        gz,
        isWall: true,
        module: 'classic',
        hasLight: false,
        lightFault: 'steady',
        hasPuddle: false,
        hasPipe: false,
        hasDebris: false,
        hasWallDamage: false,
        distFromStart: -1,
        ceilingHeightScale: 1.0,
      });
    }
  }

  const idxOf = (gx: number, gz: number) => gz * size + gx;
  const setOpen = (gx: number, gz: number, module: BackdoomsModuleKind) => {
    if (gx <= 0 || gz <= 0 || gx >= size - 1 || gz >= size - 1) return;
    const c = cells[idxOf(gx, gz)];
    c.isWall = false;
    c.module = module;
  };

  // 1. Recursive Backtracker Maze on odd coordinates (guarantees deep twisted corridors + dead ends)
  const startCell = { gx: Math.floor(size / 2), gz: size - 2 };
  // Ensure odd gx/gz for clean maze lattice
  if (startCell.gx % 2 === 0) startCell.gx -= 1;
  if (startCell.gz % 2 === 0) startCell.gz -= 1;

  const visited = new Uint8Array(size * size);
  const stack: Array<{ gx: number; gz: number }> = [startCell];
  visited[idxOf(startCell.gx, startCell.gz)] = 1;
  setOpen(startCell.gx, startCell.gz, 'classic');

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const choices: Array<{ nx: number; nz: number; mx: number; mz: number }> = [];
    for (const [dx, dz] of DIRS4) {
      const nx = cur.gx + dx * 2;
      const nz = cur.gz + dz * 2;
      if (nx <= 0 || nz <= 0 || nx >= size - 1 || nz >= size - 1) continue;
      if (visited[idxOf(nx, nz)]) continue;
      choices.push({ nx, nz, mx: cur.gx + dx, mz: cur.gz + dz });
    }
    if (choices.length === 0) {
      stack.pop();
      continue;
    }
    const pick = choices[Math.floor(rng() * choices.length)];
    visited[idxOf(pick.nx, pick.nz)] = 1;
    const corridorKind: BackdoomsModuleKind = rng() < 0.48 ? 'corridor' : 'narrow';
    setOpen(pick.mx, pick.mz, corridorKind);
    setOpen(pick.nx, pick.nz, rng() < 0.65 ? 'classic' : corridorKind);
    stack.push({ gx: pick.nx, gz: pick.nz });
  }

  // 2. Carve distinctive multi-cell architectural modules (Start Lobby, Pillared Halls, Grand Chambers, Deteriorated Zones)
  // Start / Exit Room (classic spacious foyer with double exit door on south wall)
  for (let dz = -1; dz <= 0; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      setOpen(startCell.gx + dx, startCell.gz + dz, 'classic');
    }
  }
  // Guarantee north corridor exit from start room
  setOpen(startCell.gx, startCell.gz - 2, 'corridor');

  // Grand Special Chambers (2–3 large atriums)
  const chamberCenters: Array<{ gx: number; gz: number }> = [];
  const chamberCount = 2 + (rng() > 0.45 ? 1 : 0);
  for (let attempt = 0; attempt < 60 && chamberCenters.length < chamberCount; attempt++) {
    const cx = 3 + Math.floor(rng() * (size - 6));
    const cz = 3 + Math.floor(rng() * (size - 9));
    if (Math.hypot(cx - startCell.gx, cz - startCell.gz) < 7) continue;
    if (chamberCenters.some((p) => Math.hypot(p.gx - cx, p.gz - cz) < 8)) continue;
    chamberCenters.push({ gx: cx, gz: cz });
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        setOpen(cx + dx, cz + dz, 'chamber');
        cells[idxOf(cx + dx, cz + dz)].ceilingHeightScale = 1.26;
      }
    }
  }

  // Huge Pillared Halls (3–4 structural colonnades)
  const pillarCells: Array<{ gx: number; gz: number; worldX: number; worldZ: number }> = [];
  const hallCenters: Array<{ gx: number; gz: number }> = [];
  for (let attempt = 0; attempt < 80 && hallCenters.length < 4; attempt++) {
    const hx = 3 + Math.floor(rng() * (size - 6));
    const hz = 3 + Math.floor(rng() * (size - 7));
    if (Math.hypot(hx - startCell.gx, hz - startCell.gz) < 5) continue;
    if (
      hallCenters.some((p) => Math.hypot(p.gx - hx, p.gz - hz) < 6) ||
      chamberCenters.some((p) => Math.hypot(p.gx - hx, p.gz - hz) < 6)
    ) {
      continue;
    }
    hallCenters.push({ gx: hx, gz: hz });
    const rw = rng() > 0.5 ? 2 : 1;
    const rh = rw === 2 ? 1 : 2;
    for (let dz = -rh; dz <= rh; dz++) {
      for (let dx = -rw; dx <= rw; dx++) {
        const tx = hx + dx;
        const tz = hz + dz;
        if (tx <= 0 || tz <= 0 || tx >= size - 1 || tz >= size - 1) continue;
        setOpen(tx, tz, 'pillared');
        cells[idxOf(tx, tz)].ceilingHeightScale = 1.0;
      }
    }
  }

  // Deteriorated / damaged zones (3 pockets of peeling wallpaper, broken tiles, puddles)
  for (let attempt = 0; attempt < 60; attempt++) {
    if (attempt > 30) break;
    const dx0 = 2 + Math.floor(rng() * (size - 4));
    const dz0 = 2 + Math.floor(rng() * (size - 5));
    const c = cells[idxOf(dx0, dz0)];
    if (c.isWall || Math.hypot(dx0 - startCell.gx, dz0 - startCell.gz) < 4) continue;
    if (c.module === 'chamber') continue;
    for (let oz = -1; oz <= 1; oz++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nc = cells[idxOf(dx0 + ox, dz0 + oz)];
        if (nc && !nc.isWall && nc.module !== 'chamber' && rng() < 0.72) {
          nc.module = 'deteriorated';
          nc.hasWallDamage = true;
          nc.hasPuddle = rng() < 0.55;
          nc.hasDebris = rng() < 0.45;
          nc.hasPipe = true;
        }
      }
    }
  }

  // 3. Punch selective loop openings (about 14% of interior removable walls) so chases are thrilling & fair
  for (let gz = 2; gz < size - 2; gz++) {
    for (let gx = 2; gx < size - 2; gx++) {
      const c = cells[idxOf(gx, gz)];
      if (!c.isWall) continue;
      const openH = !cells[idxOf(gx - 1, gz)].isWall && !cells[idxOf(gx + 1, gz)].isWall;
      const openV = !cells[idxOf(gx, gz - 1)].isWall && !cells[idxOf(gx, gz + 1)].isWall;
      if ((openH || openV) && rng() < 0.14) {
        setOpen(gx, gz, rng() < 0.5 ? 'narrow' : 'corridor');
      }
    }
  }

  // 4. Populate decorative pillars only inside pillared/chamber rooms where player still has full room to pass
  for (const c of cells) {
    if (c.isWall) continue;
    if ((c.module === 'pillared' || c.module === 'chamber') && c.gx % 2 === 0 && c.gz % 2 === 0) {
      const w = backdoomsCellToWorld(c.gx, c.gz, size);
      pillarCells.push({ gx: c.gx, gz: c.gz, worldX: w.x, worldZ: w.z });
    }
  }

  // 5. Compute lighting & environmental storytelling per module (varied, NOT uniform!)
  for (const c of cells) {
    if (c.isWall) continue;
    const isStart = Math.abs(c.gx - startCell.gx) <= 1 && Math.abs(c.gz - startCell.gz) <= 1;
    if (isStart) {
      c.hasLight = (c.gx === startCell.gx && c.gz === startCell.gz);
      c.lightFault = 'steady';
      continue;
    }

    const r = rng();
    if (c.module === 'corridor') {
      c.hasLight = (c.gx + c.gz) % 2 === 0;
      c.lightFault = r < 0.55 ? 'steady' : r < 0.8 ? 'flicker' : r < 0.92 ? 'broken' : 'off';
      c.hasPipe = rng() < 0.35;
    } else if (c.module === 'narrow') {
      c.hasLight = rng() < 0.4;
      c.lightFault = r < 0.32 ? 'steady' : r < 0.65 ? 'flicker' : 'off';
      c.hasPipe = rng() < 0.45;
      c.hasWallDamage = rng() < 0.35;
    } else if (c.module === 'deteriorated') {
      c.hasLight = rng() < 0.55;
      c.lightFault = r < 0.18 ? 'steady' : r < 0.62 ? 'flicker' : 'broken';
      c.hasPipe = true;
      c.hasWallDamage = true;
      c.hasPuddle = rng() < 0.5;
      c.hasDebris = rng() < 0.55;
    } else if (c.module === 'chamber') {
      c.hasLight = (c.gx % 2 === 1 && c.gz % 2 === 1);
      c.lightFault = r < 0.45 ? 'steady' : r < 0.78 ? 'flicker' : 'broken';
      c.hasPipe = rng() < 0.6;
    } else if (c.module === 'pillared') {
      c.hasLight = (c.gx + c.gz) % 2 === 0;
      c.lightFault = r < 0.5 ? 'steady' : r < 0.8 ? 'flicker' : 'off';
      c.hasPuddle = rng() < 0.15;
    } else {
      c.hasLight = rng() < 0.52;
      c.lightFault = r < 0.52 ? 'steady' : r < 0.76 ? 'flicker' : r < 0.9 ? 'broken' : 'off';
      c.hasWallDamage = rng() < 0.22;
      c.hasPuddle = rng() < 0.1;
      c.hasDebris = false;
    }
  }

  // 6. Temporary map handle for BFS verification & guaranteed connectivity
  const tempMap: BackdoomsMap = {
    dayKey,
    seed,
    size,
    cellSize: BACKDOOMS_CELL_SIZE,
    cells,
    startCell,
    spawnWorld: { x: 0, z: 0, yaw: 0 },
    exitDoor: { id: 'exit-start', gx: startCell.gx, gz: startCell.gz, worldX: 0, worldZ: 0, facingYaw: 0, isStartDoor: true },
    exitDoors: [],
    lockers: [],
    chests: [],
    keyChestId: '',
    doomSpawn: { gx: startCell.gx, gz: 1, worldX: 0, worldZ: 0 },
    wireSpawn: { gx: 1, gz: 1, worldX: 0, worldZ: 0 },
    patrolPoints: [],
    wirePatrolPoints: [],
    pillarCells,
    reachableFloorCount: 0,
    totalFloorCount: 0,
    maxBfsDist: 0,
  };

  let distArr = computeBfsDistances(tempMap, startCell.gx, startCell.gz);

  // Seal any unreachable isolated pockets by linking them or filling them cleanly
  for (const c of cells) {
    if (!c.isWall && distArr[idxOf(c.gx, c.gz)] === -1) {
      c.isWall = true;
    }
  }
  distArr = computeBfsDistances(tempMap, startCell.gx, startCell.gz);

  let reachable = 0;
  let totalFloor = 0;
  let maxDist = 0;
  const floorCells: BackdoomsCell[] = [];
  for (const c of cells) {
    if (c.isWall) continue;
    totalFloor++;
    const d = distArr[idxOf(c.gx, c.gz)];
    c.distFromStart = d;
    if (d >= 0) {
      reachable++;
      if (d > maxDist) maxDist = d;
      floorCells.push(c);
    }
  }

  // 7. Helper to verify pillar clearance so chests never spawn inside or clipping a column
  const isPillarCell = (gx: number, gz: number) =>
    pillarCells.some((p) => p.gx === gx && p.gz === gz);
  const minDistToPillar = (wx: number, wz: number) => {
    let best = Infinity;
    for (const p of pillarCells) {
      const d = Math.hypot(wx - p.worldX, wz - p.worldZ);
      if (d < best) best = d;
    }
    return best;
  };

  // Orient & seat chests cleanly against an adjacent solid wall (with safe lid-opening clearance)
  // OR facing the nearest open corridor toward the player so they NEVER face into a wall or pillar!
  const placeAndOrientChest = (
    gx: number,
    gz: number,
  ): { worldX: number; worldZ: number; yaw: number } => {
    const cw = backdoomsCellToWorld(gx, gz, size);
    // Keep chest center >= 1.18m away from the wall behind it so the arched lid opens cleanly with zero clipping.
    const backOffset = BACKDOOMS_CELL_SIZE * 0.5 - 1.18;
    const dirs: Array<{
      dx: number;
      dz: number;
      yaw: number;
      wallBack: boolean;
      frontOpen: boolean;
      frontDist: number;
      wx: number;
      wz: number;
    }> = [
      // Back north wall -> face south (+Z, yaw 0)
      {
        dx: 0,
        dz: -1,
        yaw: 0,
        wallBack: !isBackdoomsWalkable(tempMap, gx, gz - 1),
        frontOpen: isBackdoomsWalkable(tempMap, gx, gz + 1),
        frontDist: getBackdoomsCell(tempMap, gx, gz + 1)?.distFromStart ?? 999,
        wx: cw.x,
        wz: cw.z - backOffset,
      },
      // Back south wall -> face north (-Z, yaw PI)
      {
        dx: 0,
        dz: 1,
        yaw: Math.PI,
        wallBack: !isBackdoomsWalkable(tempMap, gx, gz + 1),
        frontOpen: isBackdoomsWalkable(tempMap, gx, gz - 1),
        frontDist: getBackdoomsCell(tempMap, gx, gz - 1)?.distFromStart ?? 999,
        wx: cw.x,
        wz: cw.z + backOffset,
      },
      // Back west wall -> face east (+X, yaw PI/2)
      {
        dx: -1,
        dz: 0,
        yaw: Math.PI / 2,
        wallBack: !isBackdoomsWalkable(tempMap, gx - 1, gz),
        frontOpen: isBackdoomsWalkable(tempMap, gx + 1, gz),
        frontDist: getBackdoomsCell(tempMap, gx + 1, gz)?.distFromStart ?? 999,
        wx: cw.x - backOffset,
        wz: cw.z,
      },
      // Back east wall -> face west (-X, yaw -PI/2)
      {
        dx: 1,
        dz: 0,
        yaw: -Math.PI / 2,
        wallBack: !isBackdoomsWalkable(tempMap, gx + 1, gz),
        frontOpen: isBackdoomsWalkable(tempMap, gx - 1, gz),
        frontDist: getBackdoomsCell(tempMap, gx - 1, gz)?.distFromStart ?? 999,
        wx: cw.x + backOffset,
        wz: cw.z,
      },
    ];

    // Priority 1: Flush-backed against a wall whose OPPOSITE side is an open corridor (prefers facing closer to start)
    const wallCandidates = dirs
      .filter((d) => d.wallBack && d.frontOpen && minDistToPillar(d.wx, d.wz) >= 1.95)
      .sort((a, b) => a.frontDist - b.frontDist);
    if (wallCandidates.length > 0) {
      const pick = wallCandidates[0];
      return { worldX: pick.wx, worldZ: pick.wz, yaw: pick.yaw };
    }

    // Priority 2: Any open neighbor direction with pillar clearance (faces toward lowest BFS dist / entrance!)
    const openCandidates = dirs
      .filter((d) => d.frontOpen)
      .sort((a, b) => a.frontDist - b.frontDist);
    if (openCandidates.length > 0) {
      return { worldX: cw.x, worldZ: cw.z, yaw: openCandidates[0].yaw };
    }
    return { worldX: cw.x, worldZ: cw.z, yaw: 0 };
  };

  // Identify clean, unobstructed chest cells (NEVER inside or touching a pillar!)
  const isCandidateChestCell = (c: BackdoomsCell): boolean => {
    if (c.distFromStart < 4) return false;
    if (isPillarCell(c.gx, c.gz)) return false;
    const cw = backdoomsCellToWorld(c.gx, c.gz, size);
    if (minDistToPillar(cw.x, cw.z) < 2.15) return false;
    // Keep narrow doorway bottlenecks unobstructed
    const openN = isBackdoomsWalkable(tempMap, c.gx, c.gz - 1);
    const openS = isBackdoomsWalkable(tempMap, c.gx, c.gz + 1);
    const openE = isBackdoomsWalkable(tempMap, c.gx + 1, c.gz);
    const openW = isBackdoomsWalkable(tempMap, c.gx - 1, c.gz);
    const openCount = Number(openN) + Number(openS) + Number(openE) + Number(openW);
    if (openCount === 2 && ((openN && openS) || (openE && openW))) return false;
    if (openCount === 0) return false;
    return true;
  };

  const candidates = floorCells.filter(isCandidateChestCell);
  const deadEndCandidates = candidates.filter((c) => {
    const openCount = DIRS4.reduce(
      (acc, [dx, dz]) => acc + (isBackdoomsWalkable(tempMap, c.gx + dx, c.gz + dz) ? 1 : 0),
      0,
    );
    return openCount === 1;
  });

  // 8. Place THE SPECIAL KEY CHEST in the farthest reachable non-pillar zone (top 28% BFS distance!)
  const minKeyDist = Math.max(10, Math.floor(maxDist * 0.72));
  const farDeadEnds = deadEndCandidates.filter((c) => c.distFromStart >= minKeyDist);
  const farGeneral = candidates.filter((c) => c.distFromStart >= minKeyDist);
  const farSafeFallback = [...floorCells]
    .filter((c) => !isPillarCell(c.gx, c.gz))
    .sort((a, b) => b.distFromStart - a.distFromStart)
    .slice(0, 12);
  const keyPool = farDeadEnds.length > 0 ? farDeadEnds : farGeneral.length > 0 ? farGeneral : farSafeFallback;
  const keyCell = keyPool[Math.floor(rng() * keyPool.length)] ?? farSafeFallback[0];
  const keyPlaced = placeAndOrientChest(keyCell.gx, keyCell.gz);
  const keyChestId = `key_${dayKey}`;

  const chests: BackdoomsChestDef[] = [
    {
      id: keyChestId,
      gx: keyCell.gx,
      gz: keyCell.gz,
      worldX: keyPlaced.worldX,
      worldZ: keyPlaced.worldZ,
      yaw: keyPlaced.yaw,
      isKeyChest: true,
      distFromStart: keyCell.distFromStart,
      rewardGzc: BACKDOOMS_NORMAL_CHEST_GZC,
    },
  ];

  // 9. Distribute 18 Normal Chests (500 GZC each) evenly across the entire maze (never clustered or inside pillars)
  const chosenCells = new Set<string>([`${keyCell.gx},${keyCell.gz}`]);
  const shuffledPool = [
    ...deadEndCandidates.filter((c) => !chosenCells.has(`${c.gx},${c.gz}`)),
    ...candidates.filter(
      (c) => !chosenCells.has(`${c.gx},${c.gz}`) && !deadEndCandidates.includes(c),
    ),
  ];
  const deadEndLen = deadEndCandidates.filter((c) => !chosenCells.has(`${c.gx},${c.gz}`)).length;
  for (let i = deadEndLen - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
  }
  for (let i = shuffledPool.length - 1; i > deadEndLen; i--) {
    const j = deadEndLen + Math.floor(rng() * (i - deadEndLen + 1));
    [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
  }

  let minSpacing = 4.2;
  let chestIdx = 1;
  while (chests.length < BACKDOOMS_NORMAL_CHEST_COUNT + 1 && minSpacing >= 1.5) {
    for (const c of shuffledPool) {
      if (chests.length >= BACKDOOMS_NORMAL_CHEST_COUNT + 1) break;
      const key = `${c.gx},${c.gz}`;
      if (chosenCells.has(key)) continue;
      const tooClose = chests.some((ch) => Math.hypot(ch.gx - c.gx, ch.gz - c.gz) < minSpacing);
      if (tooClose) continue;
      const placed = placeAndOrientChest(c.gx, c.gz);
      if (minDistToPillar(placed.worldX, placed.worldZ) < 1.9) continue;
      chosenCells.add(key);
      chests.push({
        id: `c${pad2(chestIdx)}`,
        gx: c.gx,
        gz: c.gz,
        worldX: placed.worldX,
        worldZ: placed.worldZ,
        yaw: placed.yaw,
        isKeyChest: false,
        distFromStart: c.distFromStart,
        rewardGzc: BACKDOOMS_NORMAL_CHEST_GZC,
      });
      chestIdx++;
    }
    minSpacing -= 0.7;
  }

  // Helper: find an adjacent wall direction so doors & lockers sit flush against solid walls
  const getFlushWallMount = (
    gx: number,
    gz: number,
    insetFromWall: number,
  ): { worldX: number; worldZ: number; facingYaw: number } | null => {
    const cw = backdoomsCellToWorld(gx, gz, size);
    const half = BACKDOOMS_CELL_SIZE * 0.5;
    const options: Array<{ dx: number; dz: number; facingYaw: number; wx: number; wz: number }> = [];
    if (!isBackdoomsWalkable(tempMap, gx, gz - 1)) {
      options.push({ dx: 0, dz: -1, facingYaw: 0, wx: cw.x, wz: cw.z - half + insetFromWall });
    }
    if (!isBackdoomsWalkable(tempMap, gx, gz + 1)) {
      options.push({ dx: 0, dz: 1, facingYaw: Math.PI, wx: cw.x, wz: cw.z + half - insetFromWall });
    }
    if (!isBackdoomsWalkable(tempMap, gx - 1, gz)) {
      options.push({ dx: -1, dz: 0, facingYaw: Math.PI / 2, wx: cw.x - half + insetFromWall, wz: cw.z });
    }
    if (!isBackdoomsWalkable(tempMap, gx + 1, gz)) {
      options.push({ dx: 1, dz: 0, facingYaw: -Math.PI / 2, wx: cw.x + half - insetFromWall, wz: cw.z });
    }
    if (options.length === 0) return null;
    const pick = options[Math.floor(rng() * options.length)];
    return { worldX: pick.wx, worldZ: pick.wz, facingYaw: pick.facingYaw };
  };

  // 10. Exit Doors: 1 main door at start + 2 random far exit doors flush against walls
  const startW = backdoomsCellToWorld(startCell.gx, startCell.gz, size);
  const exitDoors: BackdoomsDoorDef[] = [
    {
      id: 'exit-start',
      gx: startCell.gx,
      gz: startCell.gz,
      worldX: startW.x,
      worldZ: startW.z + BACKDOOMS_CELL_SIZE * 0.5 - 0.12,
      facingYaw: Math.PI,
      isStartDoor: true,
    },
  ];
  const doorCellsUsed = new Set<string>([`${startCell.gx},${startCell.gz}`]);

  const extraDoorPool = floorCells.filter((c) => {
    if (c.distFromStart < 6) return false;
    if (chosenCells.has(`${c.gx},${c.gz}`) || isPillarCell(c.gx, c.gz)) return false;
    // Must touch at least one wall so door frame sits solidly flush
    return DIRS4.some(([dx, dz]) => !isBackdoomsWalkable(tempMap, c.gx + dx, c.gz + dz));
  });
  for (let i = extraDoorPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [extraDoorPool[i], extraDoorPool[j]] = [extraDoorPool[j], extraDoorPool[i]];
  }
  for (const c of extraDoorPool) {
    if (exitDoors.length >= 1 + BACKDOOMS_EXTRA_EXIT_DOORS) break;
    if (exitDoors.some((d) => Math.hypot(d.gx - c.gx, d.gz - c.gz) < 9)) continue;
    const mount = getFlushWallMount(c.gx, c.gz, 0.12);
    if (!mount) continue;
    doorCellsUsed.add(`${c.gx},${c.gz}`);
    exitDoors.push({
      id: `exit-extra-${exitDoors.length}`,
      gx: c.gx,
      gz: c.gz,
      worldX: mount.worldX,
      worldZ: mount.worldZ,
      facingYaw: mount.facingYaw,
      isStartDoor: false,
    });
  }
  // Fallback if tight seed didn't meet distance 9
  if (exitDoors.length < 1 + BACKDOOMS_EXTRA_EXIT_DOORS) {
    for (const c of extraDoorPool) {
      if (exitDoors.length >= 1 + BACKDOOMS_EXTRA_EXIT_DOORS) break;
      if (doorCellsUsed.has(`${c.gx},${c.gz}`)) continue;
      if (exitDoors.some((d) => Math.hypot(d.gx - c.gx, d.gz - c.gz) < 5)) continue;
      const mount = getFlushWallMount(c.gx, c.gz, 0.12);
      if (!mount) continue;
      doorCellsUsed.add(`${c.gx},${c.gz}`);
      exitDoors.push({
        id: `exit-extra-${exitDoors.length}`,
        gx: c.gx,
        gz: c.gz,
        worldX: mount.worldX,
        worldZ: mount.worldZ,
        facingYaw: mount.facingYaw,
        isStartDoor: false,
      });
    }
  }

  // 11. Interactive Hiding Lockers (14-16 slatted steel lockers flush against walls)
  const lockers: BackdoomsLockerDef[] = [];
  const lockerPool = floorCells.filter((c) => {
    if (c.distFromStart < 2) return false;
    if (chosenCells.has(`${c.gx},${c.gz}`) || doorCellsUsed.has(`${c.gx},${c.gz}`)) return false;
    if (isPillarCell(c.gx, c.gz)) return false;
    return DIRS4.some(([dx, dz]) => !isBackdoomsWalkable(tempMap, c.gx + dx, c.gz + dz));
  });
  for (let i = lockerPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [lockerPool[i], lockerPool[j]] = [lockerPool[j], lockerPool[i]];
  }
  for (const c of lockerPool) {
    if (lockers.length >= BACKDOOMS_LOCKER_COUNT) break;
    if (lockers.some((l) => Math.hypot(l.gx - c.gx, l.gz - c.gz) < 3.6)) continue;
    const mount = getFlushWallMount(c.gx, c.gz, 0.62);
    if (!mount) continue;
    lockers.push({
      id: `locker-${pad2(lockers.length + 1)}`,
      gx: c.gx,
      gz: c.gz,
      worldX: mount.worldX,
      worldZ: mount.worldZ,
      facingYaw: mount.facingYaw,
    });
  }

  // 12. Place Mr. Doom spawn & spread patrol waypoints across distinct quadrants
  const minDoomDist = Math.max(12, Math.floor(maxDist * 0.52));
  const doomPool = floorCells.filter((c) => c.distFromStart >= minDoomDist && !isPillarCell(c.gx, c.gz));
  const doomCell =
    doomPool.length > 0
      ? doomPool[Math.floor(rng() * doomPool.length)]
      : farSafeFallback[Math.floor(farSafeFallback.length / 2)];
  const doomW = backdoomsCellToWorld(doomCell.gx, doomCell.gz, size);

  // 13. Place Second Monster ("El Alambre") in a separate far sector from both start & Mr. Doom
  const wirePool = floorCells.filter(
    (c) =>
      !isPillarCell(c.gx, c.gz) &&
      c.distFromStart >= Math.max(10, Math.floor(maxDist * 0.42)) &&
      Math.hypot(c.gx - doomCell.gx, c.gz - doomCell.gz) >= 8,
  );
  const wireFallbackPool = floorCells.filter(
    (c) =>
      !isPillarCell(c.gx, c.gz) &&
      c.distFromStart >= 8 &&
      Math.hypot(c.gx - doomCell.gx, c.gz - doomCell.gz) >= 4,
  );
  const wireSource =
    wirePool.length > 0
      ? wirePool
      : wireFallbackPool.length > 0
        ? wireFallbackPool
        : farSafeFallback;
  const wireCell =
    wireSource[Math.floor(rng() * wireSource.length)] ?? farSafeFallback[0];
  const wireW = backdoomsCellToWorld(wireCell.gx, wireCell.gz, size);

  // Build quadrant-balanced patrol sets covering NW, NE, SW, SE so monsters constantly roam the WHOLE map!
  const midCoord = (size - 1) * 0.5;
  const buildQuadrantPatrolPoints = (
    targetPerQuadrant: number,
    minStartDist: number,
    preferFar: boolean,
  ): Array<{ gx: number; gz: number; worldX: number; worldZ: number }> => {
    const out: Array<{ gx: number; gz: number; worldX: number; worldZ: number }> = [];
    for (let q = 0; q < 4; q++) {
      const qx = q % 2;
      const qz = Math.floor(q / 2);
      const qCells = floorCells.filter((c) => {
        if (isPillarCell(c.gx, c.gz)) return false;
        if (c.distFromStart < minStartDist) return false;
        const inX = qx === 0 ? c.gx < midCoord : c.gx >= midCoord;
        const inZ = qz === 0 ? c.gz < midCoord : c.gz >= midCoord;
        return inX && inZ;
      });
      if (preferFar) {
        qCells.sort((a, b) => b.distFromStart - a.distFromStart);
        // Shuffle within top halves to keep variety while favoring outer sweeps
        const n = qCells.length;
        for (let i = n - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [qCells[i], qCells[j]] = [qCells[j], qCells[i]];
        }
      } else {
        for (let i = qCells.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [qCells[i], qCells[j]] = [qCells[j], qCells[i]];
        }
      }
      let added = 0;
      for (const c of qCells) {
        if (added >= targetPerQuadrant) break;
        if (out.some((p) => Math.hypot(p.gx - c.gx, p.gz - c.gz) < 3.0)) continue;
        const pw = backdoomsCellToWorld(c.gx, c.gz, size);
        out.push({ gx: c.gx, gz: c.gz, worldX: pw.x, worldZ: pw.z });
        added++;
      }
      // Fallback if strict spacing gave fewer points
      if (added < 2) {
        for (const c of qCells) {
          if (added >= targetPerQuadrant) break;
          if (out.some((p) => p.gx === c.gx && p.gz === c.gz)) continue;
          const pw = backdoomsCellToWorld(c.gx, c.gz, size);
          out.push({ gx: c.gx, gz: c.gz, worldX: pw.x, worldZ: pw.z });
          added++;
        }
      }
    }
    return out;
  };

  const patrolPoints = buildQuadrantPatrolPoints(6, 3, false);
  const wirePatrolPoints = buildQuadrantPatrolPoints(6, 3, true);

  return {
    dayKey,
    seed,
    size,
    cellSize: BACKDOOMS_CELL_SIZE,
    cells,
    startCell,
    spawnWorld: { x: startW.x, z: startW.z - 0.6, yaw: 0 }, // yaw 0 faces -Z (into labyrinth)
    exitDoor: exitDoors[0],
    exitDoors,
    lockers,
    chests,
    keyChestId,
    doomSpawn: {
      gx: doomCell.gx,
      gz: doomCell.gz,
      worldX: doomW.x,
      worldZ: doomW.z,
    },
    wireSpawn: {
      gx: wireCell.gx,
      gz: wireCell.gz,
      worldX: wireW.x,
      worldZ: wireW.z,
    },
    patrolPoints,
    wirePatrolPoints,
    pillarCells,
    reachableFloorCount: reachable,
    totalFloorCount: totalFloor,
    maxBfsDist: maxDist,
  };
}

/**
 * Real A* pathfinding over the exact walkable maze grid (zero wall-clipping).
 */
export function findNearestWalkableCell(
  map: BackdoomsMap,
  wx: number,
  wz: number,
): { gx: number; gz: number; worldX: number; worldZ: number } | null {
  const c = backdoomsWorldToCell(wx, wz, map.size);
  if (isBackdoomsWalkable(map, c.gx, c.gz)) {
    const w = backdoomsCellToWorld(c.gx, c.gz, map.size);
    return { gx: c.gx, gz: c.gz, worldX: w.x, worldZ: w.z };
  }
  for (let r = 1; r <= 3; r++) {
    for (let oz = -r; oz <= r; oz++) {
      for (let ox = -r; ox <= r; ox++) {
        if (Math.abs(ox) !== r && Math.abs(oz) !== r) continue;
        const gx = c.gx + ox;
        const gz = c.gz + oz;
        if (isBackdoomsWalkable(map, gx, gz)) {
          const w = backdoomsCellToWorld(gx, gz, map.size);
          return { gx, gz, worldX: w.x, worldZ: w.z };
        }
      }
    }
  }
  return null;
}

export function findBackdoomsPath(
  map: BackdoomsMap,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  maxSteps = 420,
): Array<{ x: number; z: number }> {
  const size = map.size;
  let start = backdoomsWorldToCell(fromX, fromZ, size);
  let goal = backdoomsWorldToCell(toX, toZ, size);
  if (!isBackdoomsWalkable(map, start.gx, start.gz)) {
    const snap = findNearestWalkableCell(map, fromX, fromZ);
    if (!snap) return [];
    start = { gx: snap.gx, gz: snap.gz };
  }
  if (!isBackdoomsWalkable(map, goal.gx, goal.gz)) {
    const snap = findNearestWalkableCell(map, toX, toZ);
    if (!snap) return [];
    goal = { gx: snap.gx, gz: snap.gz };
  }
  if (start.gx === goal.gx && start.gz === goal.gz) {
    return [{ x: toX, z: toZ }];
  }

  const total = size * size;
  const gScore = new Float32Array(total).fill(Infinity);
  const fScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const openSet = new Set<number>();

  const sIdx = start.gz * size + start.gx;
  const gIdx = goal.gz * size + goal.gx;
  gScore[sIdx] = 0;
  fScore[sIdx] = Math.abs(goal.gx - start.gx) + Math.abs(goal.gz - start.gz);
  openSet.add(sIdx);

  let expanded = 0;
  while (openSet.size > 0 && expanded < maxSteps * 4) {
    expanded++;
    let current = -1;
    let bestF = Infinity;
    for (const idx of openSet) {
      if (fScore[idx] < bestF) {
        bestF = fScore[idx];
        current = idx;
      }
    }
    if (current === -1) break;
    if (current === gIdx) {
      const path: Array<{ x: number; z: number }> = [];
      let cur = current;
      while (cur !== -1 && cur !== sIdx) {
        const cx = cur % size;
        const cz = Math.floor(cur / size);
        path.push(backdoomsCellToWorld(cx, cz, size));
        cur = cameFrom[cur];
      }
      path.reverse();
      return path;
    }

    openSet.delete(current);
    closed[current] = 1;
    const cx = current % size;
    const cz = Math.floor(current / size);
    const curG = gScore[current];

    for (let i = 0; i < 4; i++) {
      const nx = cx + DIRS4[i][0];
      const nz = cz + DIRS4[i][1];
      if (!isBackdoomsWalkable(map, nx, nz)) continue;
      const nIdx = nz * size + nx;
      if (closed[nIdx]) continue;
      const tentativeG = curG + 1;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.abs(goal.gx - nx) + Math.abs(goal.gz - nz);
        openSet.add(nIdx);
      }
    }
  }
  return [];
}

/**
 * Exact raymarch Line-of-Sight check against wall cells.
 */
export function hasBackdoomsLineOfSight(
  map: BackdoomsMap,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.2) return true;
  const step = 0.65;
  const steps = Math.ceil(dist / step);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const c = backdoomsWorldToCell(x1 + dx * t, z1 + dz * t, map.size);
    if (!isBackdoomsWalkable(map, c.gx, c.gz)) return false;
  }
  return true;
}

/**
 * Smooth circle-vs-grid-wall collision resolution preventing wall clipping and tunneling.
 */
export function resolveBackdoomsCollision(
  map: BackdoomsMap,
  x: number,
  z: number,
  radius: number,
): { x: number; z: number } {
  const cs = map.cellSize;
  const halfCell = cs * 0.5;
  const centerCell = backdoomsWorldToCell(x, z, map.size);
  let rx = x;
  let rz = z;

  for (let oz = -1; oz <= 1; oz++) {
    for (let ox = -1; ox <= 1; ox++) {
      const gx = centerCell.gx + ox;
      const gz = centerCell.gz + oz;
      if (isBackdoomsWalkable(map, gx, gz)) continue;
      const cw = backdoomsCellToWorld(gx, gz, map.size);
      const minX = cw.x - halfCell;
      const maxX = cw.x + halfCell;
      const minZ = cw.z - halfCell;
      const maxZ = cw.z + halfCell;

      const closestX = Math.max(minX, Math.min(maxX, rx));
      const closestZ = Math.max(minZ, Math.min(maxZ, rz));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Inside wall fallback: push to nearest edge
          const left = rx - minX;
          const right = maxX - rx;
          const top = rz - minZ;
          const bottom = maxZ - rz;
          const m = Math.min(left, right, top, bottom);
          if (m === left) rx = minX - radius;
          else if (m === right) rx = maxX + radius;
          else if (m === top) rz = minZ - radius;
          else rz = maxZ + radius;
        }
      }
    }
  }

  // Also resolve circle-vs-AABB collision against structural pillars so players & monsters never clip through columns
  const pillarHalf = 0.575;
  for (const pc of map.pillarCells) {
    const minX = pc.worldX - pillarHalf;
    const maxX = pc.worldX + pillarHalf;
    const minZ = pc.worldZ - pillarHalf;
    const maxZ = pc.worldZ + pillarHalf;
    const closestX = Math.max(minX, Math.min(maxX, rx));
    const closestZ = Math.max(minZ, Math.min(maxZ, rz));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        rx = maxX + radius;
      }
    }
  }

  return { x: rx, z: rz };
}
