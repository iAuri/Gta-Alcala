/**
 * Server-authoritative synchronized Weather & Storm system for GTA-ÁLCALA.
 *
 * - Automatic natural cycle: rains 1 game day YES, 1 game day NO.
 * - Each rainy day starts at a deterministic pseudo-random hour (06:00–21:00)
 *   and lasts EXACTLY 2 in-game hours (with smooth build-up & drying tails).
 * - Admin overrides ('auto' | 'clear' | 'rain' | 'storm') and 5-second
 *   synchronized lightning triggers broadcast live to all connected players.
 */

export type WeatherMode = 'auto' | 'clear' | 'rain' | 'storm';
export type WeatherPhase = 'clear' | 'cloudy' | 'rain' | 'storm';

export interface WorldWeatherControlState {
  mode: WeatherMode;
  /** Real epoch ms when an admin-forced lightning strike is scheduled to hit (0 = none) */
  nextLightningAtMs: number;
  /** Optional real epoch ms when forced rain/storm automatically ends (0 = until changed) */
  forceEndsAtMs: number;
  /** Current day index offset (allows admin manual day advance or test) */
  daySeedOffset: number;
  updatedAtMs: number;
}

export const DEFAULT_WORLD_WEATHER_CONTROL: WorldWeatherControlState = {
  mode: 'auto',
  nextLightningAtMs: 0,
  forceEndsAtMs: 0,
  daySeedOffset: 0,
  updatedAtMs: 0,
};

export interface LightningStrikeEvent {
  id: string;
  triggeredAtMs: number;
  /** Deterministic PRNG seed so every player sees the exact same bolt forks */
  seed: number;
  /** World 2D map coordinates where the bolt strikes (Alcalá / Jerez / surroundings) */
  targetX: number;
  targetY: number;
  /** Visual brightness multiplier (0.75..1.25) */
  intensity: number;
  /** Realistic speed-of-sound delay before thunder crack/rumble (ms) */
  thunderDelayMs: number;
}

export interface EvaluatedWeatherState {
  phase: WeatherPhase;
  /** 0 = blue clear sky, 1 = dense dark overcast storm clouds */
  cloudCover: number;
  /** 0 = dry, 1 = heavy downpour */
  rainIntensity: number;
  /** 0 = calm, 1 = active thunderstorm (enables lightning & deeper slate sky) */
  stormFactor: number;
  /** 0 = completely dry ground, 1 = soaked reflective puddles */
  wetness: number;
  /** Current deterministic schedule metadata for the Admin Panel */
  gameDayIndex: number;
  isScheduledRainDay: boolean;
  scheduledStartHour: number;
  scheduledEndHour: number;
  scheduleLabel: string;
  phaseLabel: string;
  icon: string;
}

export const RAIN_DURATION_GAME_HOURS = 2.0;
const BUILDUP_GAME_HOURS = 0.25; // 15 in-game min ramp-in
const FADEOUT_GAME_HOURS = 0.35; // 21 in-game min tail

function dayHash(n: number): number {
  const s = Math.sin((n + 11.7) * 127.1 + 31.3) * 43758.5453123;
  return s - Math.floor(s);
}

export function isRainyGameDay(dayIndex: number, daySeedOffset = 0): boolean {
  // Strictly 1 day YES, 1 day NO
  const idx = Math.floor(dayIndex + daySeedOffset);
  return ((idx % 2) + 2) % 2 === 0;
}

export function getRainStartHourForDay(dayIndex: number, daySeedOffset = 0): number {
  const idx = Math.floor(dayIndex + daySeedOffset);
  // Deterministic random start between 06:00 and 21:00 rounded to 15-minute intervals
  const raw = 6 + dayHash(idx) * 15;
  return Math.round(raw * 4) / 4;
}

function formatHourShort(h: number): string {
  const wrapped = ((h % 24) + 24) % 24;
  const hh = Math.floor(wrapped);
  const mm = Math.floor((wrapped - hh) * 60 + 0.001) % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Computes the continuous game-day index from synced real time using the 2-hour cycle.
 */
export function getWorldGameDayIndex(syncedNowMs: number, epochMs: number, dayCycleMs: number): number {
  return Math.floor((syncedNowMs - epochMs) / dayCycleMs);
}

export function evaluateWorldWeather(
  control: WorldWeatherControlState,
  gameDayIndex: number,
  gameHourFloat: number,
  nowMs: number,
): EvaluatedWeatherState {
  const h = ((gameHourFloat % 24) + 24) % 24;
  const isScheduledRainDay = isRainyGameDay(gameDayIndex, control.daySeedOffset);
  const scheduledStartHour = getRainStartHourForDay(gameDayIndex, control.daySeedOffset);
  const scheduledEndHour = scheduledStartHour + RAIN_DURATION_GAME_HOURS;

  const scheduleLabel = isScheduledRainDay
    ? `Hoy llueve de ${formatHourShort(scheduledStartHour)} a ${formatHourShort(scheduledEndHour)} (2h de juego)`
    : `Hoy despejado · mañana llueve (${formatHourShort(getRainStartHourForDay(gameDayIndex + 1, control.daySeedOffset))}–${formatHourShort(getRainStartHourForDay(gameDayIndex + 1, control.daySeedOffset) + RAIN_DURATION_GAME_HOURS)})`;

  let cloudCover = 0;
  let rainIntensity = 0;
  let stormFactor = 0;
  let wetness = 0;

  const effectiveMode: WeatherMode =
    control.forceEndsAtMs > 0 && nowMs >= control.forceEndsAtMs ? 'auto' : control.mode;

  if (effectiveMode === 'clear') {
    cloudCover = 0;
    rainIntensity = 0;
    stormFactor = 0;
    wetness = 0;
  } else if (effectiveMode === 'rain') {
    cloudCover = 0.85;
    rainIntensity = 0.72;
    stormFactor = 0.35;
    wetness = 0.88;
  } else if (effectiveMode === 'storm') {
    cloudCover = 1.0;
    rainIntensity = 1.0;
    stormFactor = 1.0;
    wetness = 1.0;
  } else if (isScheduledRainDay) {
    // Auto natural cycle: cloud buildup -> 2h rain/storm window -> clearing & drying ground
    const cloudStart = scheduledStartHour - 0.55;
    const cloudEnd = scheduledEndHour + 0.55;
    const dryEnd = scheduledEndHour + 1.15;

    if (h >= cloudStart && h <= cloudEnd) {
      if (h < scheduledStartHour) {
        cloudCover = smooth01((h - cloudStart) / 0.55) * 0.92;
      } else if (h <= scheduledEndHour) {
        cloudCover = 0.92 + smooth01((h - scheduledStartHour) / 0.3) * 0.08;
      } else {
        cloudCover = (1 - smooth01((h - scheduledEndHour) / 0.55)) * 0.95;
      }
    }

    if (h >= scheduledStartHour && h < scheduledEndHour) {
      const inT = (h - scheduledStartHour) / BUILDUP_GAME_HOURS;
      const outT = (scheduledEndHour - h) / FADEOUT_GAME_HOURS;
      const env = Math.min(smooth01(inT), smooth01(outT));
      // Modulate intensity slightly so rain breathes between steady shower and fierce downpour
      const wave = 0.82 + 0.18 * Math.sin(h * 5.2 + gameDayIndex * 1.7);
      rainIntensity = env * wave;
      stormFactor = env * (0.68 + 0.32 * Math.sin(h * 3.1 + gameDayIndex));
      wetness = Math.min(1, smooth01((h - scheduledStartHour) / 0.35));
    } else if (h >= scheduledEndHour && h <= dryEnd) {
      // Ground stays visibly damp & slowly dries out after rain stops
      wetness = 1 - smooth01((h - scheduledEndHour) / (dryEnd - scheduledEndHour));
    }
  }

  let phase: WeatherPhase = 'clear';
  let phaseLabel = 'Despejado';
  let icon = '☀️';

  if (stormFactor >= 0.45 && rainIntensity >= 0.4) {
    phase = 'storm';
    phaseLabel = 'Tormenta';
    icon = '⛈️';
  } else if (rainIntensity >= 0.12) {
    phase = 'rain';
    phaseLabel = 'Lluvia';
    icon = '🌧️';
  } else if (cloudCover >= 0.28) {
    phase = 'cloudy';
    phaseLabel = 'Nublado';
    icon = '☁️';
  }

  return {
    phase,
    cloudCover,
    rainIntensity,
    stormFactor,
    wetness,
    gameDayIndex,
    isScheduledRainDay,
    scheduledStartHour,
    scheduledEndHour,
    scheduleLabel,
    phaseLabel,
    icon,
  };
}

// ---------------------------------------------------------------------------
// Client-side synchronized weather state store & listener hub
// ---------------------------------------------------------------------------
let currentWeatherControl: WorldWeatherControlState = { ...DEFAULT_WORLD_WEATHER_CONTROL };
const weatherListeners = new Set<(state: WorldWeatherControlState) => void>();
const lightningListeners = new Set<(strike: LightningStrikeEvent) => void>();

export function getWorldWeatherControl(): WorldWeatherControlState {
  return { ...currentWeatherControl };
}

export function applyWorldWeatherControl(
  next: Partial<WorldWeatherControlState> | null | undefined,
): void {
  if (!next || typeof next !== 'object') return;
  const mode: WeatherMode =
    next.mode === 'clear' || next.mode === 'rain' || next.mode === 'storm' ? next.mode : 'auto';
  currentWeatherControl = {
    mode,
    nextLightningAtMs:
      typeof next.nextLightningAtMs === 'number' && Number.isFinite(next.nextLightningAtMs)
        ? next.nextLightningAtMs
        : 0,
    forceEndsAtMs:
      typeof next.forceEndsAtMs === 'number' && Number.isFinite(next.forceEndsAtMs)
        ? next.forceEndsAtMs
        : 0,
    daySeedOffset:
      typeof next.daySeedOffset === 'number' && Number.isFinite(next.daySeedOffset)
        ? Math.floor(next.daySeedOffset)
        : currentWeatherControl.daySeedOffset,
    updatedAtMs:
      typeof next.updatedAtMs === 'number' && Number.isFinite(next.updatedAtMs)
        ? next.updatedAtMs
        : Date.now(),
  };
  weatherListeners.forEach((cb) => {
    try {
      cb({ ...currentWeatherControl });
    } catch {
      // ignore listener errors
    }
  });
}

export function emitLightningStrikeEvent(strike: LightningStrikeEvent): void {
  if (!strike || typeof strike.seed !== 'number') return;
  // Clear countdown once bolt lands
  if (currentWeatherControl.nextLightningAtMs > 0 && strike.triggeredAtMs >= currentWeatherControl.nextLightningAtMs - 500) {
    currentWeatherControl = { ...currentWeatherControl, nextLightningAtMs: 0 };
    weatherListeners.forEach((cb) => {
      try {
        cb({ ...currentWeatherControl });
      } catch {
        // ignore listener errors
      }
    });
  }
  lightningListeners.forEach((cb) => {
    try {
      cb(strike);
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeWorldWeatherControl(
  cb: (state: WorldWeatherControlState) => void,
): () => void {
  weatherListeners.add(cb);
  return () => {
    weatherListeners.delete(cb);
  };
}

export function subscribeLightningStrikes(
  cb: (strike: LightningStrikeEvent) => void,
): () => void {
  lightningListeners.add(cb);
  return () => {
    lightningListeners.delete(cb);
  };
}
