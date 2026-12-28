/**
 * Global synchronized 24-hour Day / Sunset / Night cycle for GTA-ÁLCALA.
 *
 * - Exact cycle duration: 2 real hours (120 min) = 24 game hours (1 game hour = 5 real min).
 * - Fixed UTC epoch guarantees every connected client sees the exact same time,
 *   phase, sun angle, streetlamps, and window lights.
 * - Server sends `serverTimeMs` in `presence:init` to eliminate any device clock drift.
 */

export type WorldDayPhase = 'dawn' | 'day' | 'sunset' | 'night';

export const WORLD_DAY_CYCLE_MS = 2 * 60 * 60 * 1000; // 120 real minutes
export const WORLD_GAME_HOUR_MS = WORLD_DAY_CYCLE_MS / 24; // 5 real minutes
export const WORLD_TIME_EPOCH_MS = Date.UTC(2025, 0, 1, 0, 0, 0);

export interface WorldTimeControlState {
  mode: 'auto' | 'frozen';
  frozenHour: number;
  speedMultiplier: number;
  anchorRealMs: number;
  anchorHour: number;
  updatedAtMs: number;
}

export const DEFAULT_WORLD_TIME_CONTROL: WorldTimeControlState = {
  mode: 'auto',
  frozenHour: 12,
  speedMultiplier: 1,
  anchorRealMs: WORLD_TIME_EPOCH_MS,
  anchorHour: 0,
  updatedAtMs: WORLD_TIME_EPOCH_MS,
};

function wrapHour24(h: number): number {
  return ((h % 24) + 24) % 24;
}

export function computeControlledWorldHour(
  control: WorldTimeControlState,
  nowMs: number,
): number {
  if (control.mode === 'frozen') {
    return wrapHour24(control.frozenHour);
  }
  const mult =
    Number.isFinite(control.speedMultiplier) && control.speedMultiplier > 0
      ? control.speedMultiplier
      : 1;
  const elapsedMs = nowMs - control.anchorRealMs;
  const hoursAdvanced = (elapsedMs * mult) / WORLD_GAME_HOUR_MS;
  return wrapHour24(control.anchorHour + hoursAdvanced);
}

// Internal clock offset (serverNow - clientNow)
let serverOffsetMs = 0;
// Server-authoritative world clock control (synced via presence:init & worldTime:state WS)
let serverControl: WorldTimeControlState = { ...DEFAULT_WORLD_TIME_CONTROL };
const controlListeners = new Set<(state: WorldTimeControlState) => void>();

// Optional local dev/test override for previewing hours on this browser only
let overrideHourFloat: number | null = null;
let localSpeedMultiplier = 1;
let localSpeedAnchorRealMs = 0;
let localSpeedAnchorGameHour = 0;

export function syncWorldClockOffset(serverTimeMs: number) {
  if (typeof serverTimeMs === 'number' && Number.isFinite(serverTimeMs)) {
    serverOffsetMs = serverTimeMs - Date.now();
  }
}

export function getWorldTimeControl(): WorldTimeControlState {
  return { ...serverControl };
}

export function subscribeWorldTimeControl(
  listener: (state: WorldTimeControlState) => void,
): () => void {
  controlListeners.add(listener);
  return () => {
    controlListeners.delete(listener);
  };
}

export function applyWorldTimeControl(
  next: Partial<WorldTimeControlState> | null | undefined,
  serverTimeMs?: number,
) {
  if (typeof serverTimeMs === 'number' && Number.isFinite(serverTimeMs)) {
    syncWorldClockOffset(serverTimeMs);
  }
  if (!next || typeof next !== 'object') return;
  const mode = next.mode === 'frozen' ? 'frozen' : 'auto';
  const frozenHour =
    typeof next.frozenHour === 'number' && Number.isFinite(next.frozenHour)
      ? wrapHour24(next.frozenHour)
      : serverControl.frozenHour;
  const speedMultiplier =
    typeof next.speedMultiplier === 'number' &&
    Number.isFinite(next.speedMultiplier) &&
    next.speedMultiplier >= 0.25 &&
    next.speedMultiplier <= 240
      ? next.speedMultiplier
      : serverControl.speedMultiplier;
  const anchorRealMs =
    typeof next.anchorRealMs === 'number' && Number.isFinite(next.anchorRealMs)
      ? next.anchorRealMs
      : serverControl.anchorRealMs;
  const anchorHour =
    typeof next.anchorHour === 'number' && Number.isFinite(next.anchorHour)
      ? wrapHour24(next.anchorHour)
      : serverControl.anchorHour;
  const updatedAtMs =
    typeof next.updatedAtMs === 'number' && Number.isFinite(next.updatedAtMs)
      ? next.updatedAtMs
      : Date.now();

  serverControl = { mode, frozenHour, speedMultiplier, anchorRealMs, anchorHour, updatedAtMs };
  // Clear local-only overrides when authoritative server update arrives
  overrideHourFloat = null;
  localSpeedMultiplier = 1;
  controlListeners.forEach((cb) => {
    try {
      cb({ ...serverControl });
    } catch {
      // ignore listener errors
    }
  });
}

export function getSyncedNowMs(): number {
  return Date.now() + serverOffsetMs;
}

export function getWorldHourFloat(nowMs: number = getSyncedNowMs()): number {
  if (overrideHourFloat !== null) {
    return wrapHour24(overrideHourFloat);
  }
  if (localSpeedMultiplier !== 1) {
    const dtMs = nowMs - localSpeedAnchorRealMs;
    const h = localSpeedAnchorGameHour + (dtMs * localSpeedMultiplier) / WORLD_GAME_HOUR_MS;
    return wrapHour24(h);
  }
  return computeControlledWorldHour(serverControl, nowMs);
}

export function setWorldTimeOverrideHour(hour: number | null) {
  if (hour === null || !Number.isFinite(hour)) {
    overrideHourFloat = null;
  } else {
    overrideHourFloat = wrapHour24(hour);
  }
}

export function setWorldTimeSpeedMultiplier(mult: number) {
  const safeMult = Number.isFinite(mult) && mult > 0 ? mult : 1;
  localSpeedAnchorGameHour = getWorldHourFloat();
  localSpeedAnchorRealMs = getSyncedNowMs();
  localSpeedMultiplier = safeMult;
  if (safeMult !== 1) overrideHourFloat = null;
}

// Expose read/test handle on window for verification & debugging without UI clutter
if (typeof window !== 'undefined') {
  const win = window as unknown as {
    __gtaWorldTime?: {
      getHour: () => number;
      getSnapshot: () => WorldTimeSnapshot;
      getControl: () => WorldTimeControlState;
      setHour: (h: number | null) => void;
      setSpeed: (m: number) => void;
    };
  };
  win.__gtaWorldTime = {
    getHour: () => getWorldHourFloat(),
    getSnapshot: () => getWorldTimeSnapshot(),
    getControl: () => getWorldTimeControl(),
    setHour: setWorldTimeOverrideHour,
    setSpeed: setWorldTimeSpeedMultiplier,
  };
}

export interface WorldTimeSnapshot {
  hourFloat: number;
  hour: number;
  minute: number;
  timeLabel: string;
  phase: WorldDayPhase;
  phaseLabel: string;
  icon: string;
}

export function getWorldDayPhase(hourFloat: number): WorldDayPhase {
  const h = ((hourFloat % 24) + 24) % 24;
  if (h >= 6 && h < 8) return 'dawn';
  if (h >= 8 && h < 18) return 'day';
  if (h >= 18 && h < 20) return 'sunset';
  return 'night';
}

export function getWorldTimeSnapshot(nowMs?: number): WorldTimeSnapshot {
  const hourFloat = getWorldHourFloat(nowMs);
  const totalMinutes = Math.floor(hourFloat * 60) % (24 * 60);
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const phase = getWorldDayPhase(hourFloat);
  const icon = phase === 'day' ? '☀️' : phase === 'sunset' ? '🌇' : phase === 'dawn' ? '🌅' : '🌙';
  const phaseLabel =
    phase === 'day'
      ? 'Día'
      : phase === 'sunset'
        ? 'Atardecer'
        : phase === 'dawn'
          ? 'Amanecer'
          : 'Noche';
  return {
    hourFloat,
    hour,
    minute,
    timeLabel: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    phase,
    phaseLabel,
    icon,
  };
}

export interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

interface LightingKeyframe {
  h: number;
  zenith: string;
  midSky: string;
  horizon: string;
  ground: string;
  fog: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunGlow: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  cloudTint: string;
  starIntensity: number;
  moonIntensity: number;
  exposure: number;
}

const KEYFRAMES: LightingKeyframe[] = [
  // Deep night (00:00)
  {
    h: 0.0,
    zenith: '#050a18',
    midSky: '#0b1630',
    horizon: '#14223d',
    ground: '#0a0f18',
    fog: '#0f1b30',
    fogDensity: 0.0029,
    sunColor: '#9ab8e8',
    sunIntensity: 0.42, // Moonlight key
    sunGlow: '#3b5a8a',
    hemiSky: '#243a63',
    hemiGround: '#141720',
    hemiIntensity: 0.36,
    rimColor: '#486ba3',
    rimIntensity: 0.24,
    cloudTint: '#2b3b58',
    starIntensity: 1.0,
    moonIntensity: 1.0,
    exposure: 0.92,
  },
  // Pre-dawn (05:15)
  {
    h: 5.25,
    zenith: '#0a1226',
    midSky: '#162344',
    horizon: '#2d3556',
    ground: '#12151e',
    fog: '#1e2740',
    fogDensity: 0.0028,
    sunColor: '#9cb3df',
    sunIntensity: 0.44,
    sunGlow: '#785a7c',
    hemiSky: '#34476e',
    hemiGround: '#1d1c24',
    hemiIntensity: 0.38,
    rimColor: '#5a78ad',
    rimIntensity: 0.24,
    cloudTint: '#484d6c',
    starIntensity: 0.85,
    moonIntensity: 0.82,
    exposure: 0.92,
  },
  // Early dawn / first light (06:15)
  {
    h: 6.25,
    zenith: '#1e3562',
    midSky: '#58628c',
    horizon: '#e28f6f',
    ground: '#4a3d38',
    fog: '#8e7375',
    fogDensity: 0.0027,
    sunColor: '#ffb57c',
    sunIntensity: 1.05,
    sunGlow: '#ff8a54',
    hemiSky: '#7d8ab8',
    hemiGround: '#4a3c33',
    hemiIntensity: 0.48,
    rimColor: '#8aa4d6',
    rimIntensity: 0.28,
    cloudTint: '#f2b193',
    starIntensity: 0.28,
    moonIntensity: 0.25,
    exposure: 0.94,
  },
  // Golden sunrise (07:15)
  {
    h: 7.25,
    zenith: '#2c64a8',
    midSky: '#7fa7cf',
    horizon: '#f6c496',
    ground: '#8f7d69',
    fog: '#e0c6b0',
    fogDensity: 0.00255,
    sunColor: '#ffd49b',
    sunIntensity: 1.95,
    sunGlow: '#ffb16b',
    hemiSky: '#a4c4e8',
    hemiGround: '#75604a',
    hemiIntensity: 0.56,
    rimColor: '#98bce8',
    rimIntensity: 0.35,
    cloudTint: '#ffebd2',
    starIntensity: 0.0,
    moonIntensity: 0.0,
    exposure: 0.96,
  },
  // Bright morning (08:30)
  {
    h: 8.5,
    zenith: '#387bc4',
    midSky: '#82bae9',
    horizon: '#d8e9f4',
    ground: '#c0bba8',
    fog: '#c9deec',
    fogDensity: 0.00235,
    sunColor: '#ffecd0',
    sunIntensity: 2.52,
    sunGlow: '#ffe6ad',
    hemiSky: '#9ec8f5',
    hemiGround: '#7d6548',
    hemiIntensity: 0.62,
    rimColor: '#8fb8f0',
    rimIntensity: 0.42,
    cloudTint: '#fbf8f0',
    starIntensity: 0.0,
    moonIntensity: 0.0,
    exposure: 0.96,
  },
  // High Andalusian midday (13:00)
  {
    h: 13.0,
    zenith: '#2f72bd',
    midSky: '#7eb7ea',
    horizon: '#dcecf7',
    ground: '#c6c2b0',
    fog: '#cfe2f0',
    fogDensity: 0.00215,
    sunColor: '#fff5e4',
    sunIntensity: 2.75,
    sunGlow: '#fff1cc',
    hemiSky: '#a7cff8',
    hemiGround: '#826b50',
    hemiIntensity: 0.66,
    rimColor: '#96c0f5',
    rimIntensity: 0.45,
    cloudTint: '#ffffff',
    starIntensity: 0.0,
    moonIntensity: 0.0,
    exposure: 0.95,
  },
  // Warm late afternoon (17:15)
  {
    h: 17.25,
    zenith: '#396fae',
    midSky: '#89afcf',
    horizon: '#ebd3b5',
    ground: '#b09d86',
    fog: '#d8cab8',
    fogDensity: 0.00245,
    sunColor: '#ffdfa6',
    sunIntensity: 2.35,
    sunGlow: '#ffc26d',
    hemiSky: '#9cbce0',
    hemiGround: '#7c6246',
    hemiIntensity: 0.58,
    rimColor: '#8eb1db',
    rimIntensity: 0.36,
    cloudTint: '#fff0d8',
    starIntensity: 0.0,
    moonIntensity: 0.0,
    exposure: 0.96,
  },
  // Golden-orange sunset (18:45)
  {
    h: 18.75,
    zenith: '#2a4173',
    midSky: '#c76e57',
    horizon: '#ff964d',
    ground: '#5d4235',
    fog: '#c47b5c',
    fogDensity: 0.00275,
    sunColor: '#ff9b54',
    sunIntensity: 1.75,
    sunGlow: '#ff6f2e',
    hemiSky: '#c78c7a',
    hemiGround: '#54382d',
    hemiIntensity: 0.5,
    rimColor: '#7a8ec2',
    rimIntensity: 0.3,
    cloudTint: '#ffbe8a',
    starIntensity: 0.06,
    moonIntensity: 0.1,
    exposure: 0.95,
  },
  // Crimson-violet dusk / blue hour (19:35)
  {
    h: 19.58,
    zenith: '#141e44',
    midSky: '#4e3c6b',
    horizon: '#d16b52',
    ground: '#2b222a',
    fog: '#4d415c',
    fogDensity: 0.00285,
    sunColor: '#f08b65',
    sunIntensity: 0.72,
    sunGlow: '#d96241',
    hemiSky: '#4a4e7c',
    hemiGround: '#292226',
    hemiIntensity: 0.42,
    rimColor: '#566fa8',
    rimIntensity: 0.26,
    cloudTint: '#9e6b78',
    starIntensity: 0.52,
    moonIntensity: 0.55,
    exposure: 0.93,
  },
  // Early night (20:30)
  {
    h: 20.5,
    zenith: '#070d20',
    midSky: '#0e1b3a',
    horizon: '#182848',
    ground: '#0c121c',
    fog: '#122038',
    fogDensity: 0.0029,
    sunColor: '#9ab8e8',
    sunIntensity: 0.44,
    sunGlow: '#3b5a8a',
    hemiSky: '#263e69',
    hemiGround: '#161922',
    hemiIntensity: 0.38,
    rimColor: '#486ba3',
    rimIntensity: 0.24,
    cloudTint: '#2f405e',
    starIntensity: 0.96,
    moonIntensity: 0.95,
    exposure: 0.92,
  },
  // Wrap to midnight (24:00)
  {
    h: 24.0,
    zenith: '#050a18',
    midSky: '#0b1630',
    horizon: '#14223d',
    ground: '#0a0f18',
    fog: '#0f1b30',
    fogDensity: 0.0029,
    sunColor: '#9ab8e8',
    sunIntensity: 0.42,
    sunGlow: '#3b5a8a',
    hemiSky: '#243a63',
    hemiGround: '#141720',
    hemiIntensity: 0.36,
    rimColor: '#486ba3',
    rimIntensity: 0.24,
    cloudTint: '#2b3b58',
    starIntensity: 1.0,
    moonIntensity: 1.0,
    exposure: 0.92,
  },
];

function parseHex(hex: string): RgbTuple {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}

const PARSED_KF = KEYFRAMES.map((kf) => ({
  ...kf,
  zenithRgb: parseHex(kf.zenith),
  midSkyRgb: parseHex(kf.midSky),
  horizonRgb: parseHex(kf.horizon),
  groundRgb: parseHex(kf.ground),
  fogRgb: parseHex(kf.fog),
  sunRgb: parseHex(kf.sunColor),
  sunGlowRgb: parseHex(kf.sunGlow),
  hemiSkyRgb: parseHex(kf.hemiSky),
  hemiGroundRgb: parseHex(kf.hemiGround),
  rimRgb: parseHex(kf.rimColor),
  cloudTintRgb: parseHex(kf.cloudTint),
}));

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: RgbTuple, b: RgbTuple, t: number, out: RgbTuple): RgbTuple {
  out.r = a.r + (b.r - a.r) * t;
  out.g = a.g + (b.g - a.g) * t;
  out.b = a.b + (b.b - a.b) * t;
  return out;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export interface WorldLightingState {
  hourFloat: number;
  phase: WorldDayPhase;
  sunDir: { x: number; y: number; z: number };
  moonDir: { x: number; y: number; z: number };
  lightDir: { x: number; y: number; z: number }; // Active shadow-casting key light direction (sun by day, moon by night)
  zenith: RgbTuple;
  midSky: RgbTuple;
  horizon: RgbTuple;
  ground: RgbTuple;
  fog: RgbTuple;
  fogDensity: number;
  sunColor: RgbTuple;
  sunIntensity: number;
  sunGlow: RgbTuple;
  hemiSky: RgbTuple;
  hemiGround: RgbTuple;
  hemiIntensity: number;
  rimColor: RgbTuple;
  rimIntensity: number;
  cloudTint: RgbTuple;
  starIntensity: number;
  moonIntensity: number;
  exposure: number;
  lampFactor: number;     // 0 day -> 1 dusk/night (streetlamps, ground light pools, parking poles)
  windowFactor: number;   // 0 day -> 1 night (varied house/apartment windows)
  shopSignFactor: number; // 0.32 day -> 1.0 night (shopfronts, backlit mall signage, neon)
  isNightLight: boolean;  // true when key shadow light is moonlight
}

/** Create a reusable WorldLightingState container (zero GC inside render loops). */
export function createWorldLightingState(): WorldLightingState {
  const z = { r: 0, g: 0, b: 0 };
  return {
    hourFloat: 12,
    phase: 'day',
    sunDir: { x: 0.56, y: 0.76, z: -0.32 },
    moonDir: { x: 0.48, y: -0.45, z: -0.38 },
    lightDir: { x: 0.56, y: 0.76, z: -0.32 },
    zenith: { ...z },
    midSky: { ...z },
    horizon: { ...z },
    ground: { ...z },
    fog: { ...z },
    fogDensity: 0.00235,
    sunColor: { ...z },
    sunIntensity: 2.6,
    sunGlow: { ...z },
    hemiSky: { ...z },
    hemiGround: { ...z },
    hemiIntensity: 0.62,
    rimColor: { ...z },
    rimIntensity: 0.42,
    cloudTint: { ...z },
    starIntensity: 0,
    moonIntensity: 0,
    exposure: 0.96,
    lampFactor: 0,
    windowFactor: 0,
    shopSignFactor: 0.32,
    isNightLight: false,
  };
}

/** Fill `out` with smoothly interpolated world lighting for `hourFloat` (0..24). */
export function evaluateWorldLighting(hourFloat: number, out: WorldLightingState = createWorldLightingState()): WorldLightingState {
  const h = ((hourFloat % 24) + 24) % 24;
  let a = PARSED_KF[0];
  let b = PARSED_KF[PARSED_KF.length - 1];
  for (let i = 0; i < PARSED_KF.length - 1; i++) {
    if (h >= PARSED_KF[i].h && h <= PARSED_KF[i + 1].h) {
      a = PARSED_KF[i];
      b = PARSED_KF[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, b.h - a.h);
  const rawT = (h - a.h) / span;
  const t = rawT * rawT * (3 - 2 * rawT); // smooth ease between keyframes

  out.hourFloat = h;
  out.phase = getWorldDayPhase(h);
  lerpRgb(a.zenithRgb, b.zenithRgb, t, out.zenith);
  lerpRgb(a.midSkyRgb, b.midSkyRgb, t, out.midSky);
  lerpRgb(a.horizonRgb, b.horizonRgb, t, out.horizon);
  lerpRgb(a.groundRgb, b.groundRgb, t, out.ground);
  lerpRgb(a.fogRgb, b.fogRgb, t, out.fog);
  out.fogDensity = lerp(a.fogDensity, b.fogDensity, t);
  lerpRgb(a.sunRgb, b.sunRgb, t, out.sunColor);
  out.sunIntensity = lerp(a.sunIntensity, b.sunIntensity, t);
  lerpRgb(a.sunGlowRgb, b.sunGlowRgb, t, out.sunGlow);
  lerpRgb(a.hemiSkyRgb, b.hemiSkyRgb, t, out.hemiSky);
  lerpRgb(a.hemiGroundRgb, b.hemiGroundRgb, t, out.hemiGround);
  out.hemiIntensity = lerp(a.hemiIntensity, b.hemiIntensity, t);
  lerpRgb(a.rimRgb, b.rimRgb, t, out.rimColor);
  out.rimIntensity = lerp(a.rimIntensity, b.rimIntensity, t);
  lerpRgb(a.cloudTintRgb, b.cloudTintRgb, t, out.cloudTint);
  out.starIntensity = lerp(a.starIntensity, b.starIntensity, t);
  out.moonIntensity = lerp(a.moonIntensity, b.moonIntensity, t);
  out.exposure = lerp(a.exposure, b.exposure, t);

  // Smooth orbital solar arc bias East-Northeast (+X, -Z) so building shadows project cleanly toward the front-left (-X, +Z)
  // for almost the entire day instead of hiding behind the north face of buildings.
  const dayRaw = (h - 6.0) / 13.5;
  const dayT = Math.min(1, Math.max(0, dayRaw));
  const sunAngle = dayRaw * Math.PI;
  const sx = 0.94 - 1.08 * Math.pow(dayT, 1.65);
  const sy = Math.sin(sunAngle) * 0.84;
  const sz = -0.24 - 0.20 * dayT;
  const slen = Math.hypot(sx, sy, sz) || 1;
  out.sunDir.x = sx / slen;
  out.sunDir.y = sy / slen;
  out.sunDir.z = sz / slen;

  // Moon rides cleanly across sky during night hours
  const moonAngle = ((h + 6.0) / 12.0) * Math.PI;
  const mx = Math.cos(moonAngle) * 0.72;
  const my = Math.max(-0.4, Math.sin(moonAngle) * 0.68);
  const mz = -0.38;
  const mlen = Math.hypot(mx, my, mz) || 1;
  out.moonDir.x = mx / mlen;
  out.moonDir.y = my / mlen;
  out.moonDir.z = mz / mlen;

  // Keep shadow directional light above minimum elevation so shadows stay clean & dramatic without flipping underground
  const sunAbove = sy > 0.14;
  out.isNightLight = !sunAbove;
  if (sunAbove) {
    const clampedY = Math.max(0.24, out.sunDir.y);
    const l = Math.hypot(out.sunDir.x, clampedY, out.sunDir.z) || 1;
    out.lightDir.x = out.sunDir.x / l;
    out.lightDir.y = clampedY / l;
    out.lightDir.z = out.sunDir.z / l;
  } else {
    const clampedY = Math.max(0.36, Math.abs(out.moonDir.y));
    const moonX = Math.max(0.28, Math.abs(out.moonDir.x));
    const moonZ = -0.34;
    const l = Math.hypot(moonX, clampedY, moonZ) || 1;
    out.lightDir.x = moonX / l;
    out.lightDir.y = clampedY / l;
    out.lightDir.z = moonZ / l;
  }

  // Progressive streetlamp switch-on at dusk (17:45 -> 19:15) and switch-off at dawn (05:45 -> 07:30)
  const duskOn = smoothstep(17.75, 19.25, h);
  const dawnOff = 1 - smoothstep(5.75, 7.5, h);
  out.lampFactor = h < 12 ? dawnOff : duskOn;

  // Progressive window lights (houses feel lived-in from 18:00 -> 19:45, turn off 05:45 -> 07:30)
  const winOn = smoothstep(18.0, 19.75, h);
  const winOff = 1 - smoothstep(5.75, 7.4, h);
  out.windowFactor = h < 12 ? winOff : winOn;

  // Shopfront & backlit signage glow stays subtly visible by day, vivid at dusk/night
  out.shopSignFactor = 0.3 + out.lampFactor * 0.7;

  return out;
}
