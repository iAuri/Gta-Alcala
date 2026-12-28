export type RhythmLane = 'left' | 'right';
export type RhythmDifficulty = 'hard';
export type RhythmTheme = 'classic' | 'golden' | 'vicio';
export type RhythmBiome =
  | 'meadow'
  | 'aurora'
  | 'heaven'
  | 'sakura'
  | 'autumn'
  | 'synthwave'
  | 'finale'
  | 'golden_twilight'
  | 'golden_rise'
  | 'golden_shine'
  | 'golden_hour'
  | 'noir_intro'
  | 'noir_tension'
  | 'noir_drop'
  | 'noir_climax';

export type RhythmLyricAnimation =
  | 'typewriter'
  | 'slideUp'
  | 'slam'
  | 'splitNeon'
  | 'wave'
  | 'glitch';

export interface RhythmLyricLine {
  start: number;
  end: number;
  text: string;
  anim: RhythmLyricAnimation;
  accentColor?: string;
}

export interface RhythmNote {
  id: number;
  lane: RhythmLane;
  time: number;
  endTime: number;
  kind: 'tap' | 'hold' | 'double';
}

export interface RhythmBiomeSegment {
  biome: RhythmBiome;
  label: string;
  start: number;
  end: number;
}

export interface RhythmTrackDefinition {
  id: string;
  title: string;
  artist: string;
  src: string;
  duration: number;
  bpm: number;
  leadInSec: number;
  theme: RhythmTheme;
  /** Optional timestamp (sec) for signature climax FX burst (e.g. Golden Hour SHINE) */
  shineAtSec?: number;
  /** Optional timestamp (sec) for beat drop stage transformation */
  dropAtSec?: number;
  /** Optional max horizontal highway bend amplitude at the horizon (px) */
  curveAmplitude?: number;
  /** Optional time-synced lyrics with per-line animation styles */
  lyrics?: RhythmLyricLine[];
  waveformBars: number[];
  biomes: RhythmBiomeSegment[];
  notes: RhythmNote[];
  getBeatTimes: () => number[];
}

export const RHYTHM_DIFFICULTY_CONFIG: Record<
  RhythmDifficulty,
  {
    label: string;
    perfectWindow: number;
    goodWindow: number;
    missWindow: number;
    approachTime: number;
    scoreMult: number;
  }
> = {
  hard: {
    label: 'Difícil',
    perfectWindow: 0.095,
    goodWindow: 0.18,
    missWindow: 0.25,
    approachTime: 1.35,
    scoreMult: 1.35,
  },
};

export function getBiomeAtTime(t: number, biomes: RhythmBiomeSegment[]): RhythmBiomeSegment {
  for (let i = biomes.length - 1; i >= 0; i--) {
    if (t >= biomes[i].start) return biomes[i];
  }
  return biomes[0];
}

/**
 * Constant-speed linear depth projection:
 * - depth = 0 at horizon (timeUntilHit === approachTime)
 * - depth = 1 EXACTLY at strike line (timeUntilHit === 0)
 * Constant vertical velocity lets the player read steady musical intervals effortlessly
 * while lane positions still render in 3D perspective.
 */
export function projectHighwayDepth(timeUntilHit: number, approachTime: number): number {
  const z = timeUntilHit / Math.max(0.2, approachTime);
  return 1 - z;
}

/**
 * Smooth S-curve horizontal offset for winding tracks.
 * Always locked to 0 at the strike line (depth = 1) so input pads & feet stay rock-solid
 * while the upcoming road winds gracefully into the horizon (depth = 0).
 */
export function getHighwayCurveOffset(
  track: RhythmTrackDefinition,
  depth: number,
  songTime: number,
): number {
  const baseAmp = track.curveAmplitude ?? 0;
  if (baseAmp <= 0) return 0;

  const t = Math.max(0, songTime);
  const shineAt = track.shineAtSec ?? Infinity;
  const energyScale = t < 10.45 ? 0.65 : t < shineAt ? 0.85 : 1.05;
  const wave =
    Math.sin(t * 0.88) * 0.72 +
    Math.sin(t * 1.52 + 1.05) * 0.28;
  const distFromHit = Math.max(0, 1 - Math.min(1, depth));
  return wave * baseAmp * energyScale * Math.pow(distFromHit, 1.32);
}

type ChartTuple = [time: number, side: 'L' | 'R' | 'B', holdSec?: number];

function compileChart(tuples: ChartTuple[]): RhythmNote[] {
  const sorted = [...tuples].sort((a, b) => a[0] - b[0]);
  const notes: RhythmNote[] = [];
  let nextId = 1;
  for (const [time, side, hold] of sorted) {
    const endTime = hold ? Number((time + hold).toFixed(3)) : time;
    if (side === 'B') {
      const kind = hold ? 'hold' : 'double';
      notes.push({ id: nextId++, lane: 'left', time, endTime, kind });
      notes.push({ id: nextId++, lane: 'right', time, endTime, kind });
    } else {
      notes.push({
        id: nextId++,
        lane: side === 'L' ? 'left' : 'right',
        time,
        endTime,
        kind: hold ? 'hold' : 'tap',
      });
    }
  }
  return notes;
}

// =============================================================================
// TRACK 1: FALLING IN LOVE (128.4 BPM intro -> 107.74 BPM exact main groove)
// =============================================================================
export const RHYTHM_TRACK_SRC = '/assets/rhythm/falling_in_love.mp3';
export const RHYTHM_TRACK_TITLE = 'FALLING IN LOVE';
export const RHYTHM_TRACK_DURATION = 57.6;
export const RHYTHM_BPM = 108;

const FIL_INTRO_PEAKS = [
  0.465, 0.925, 1.395, 1.845, 2.315, 2.775, 3.245, 3.715,
  4.175, 4.645, 5.110, 5.580, 6.055, 6.530, 7.015, 7.515,
  8.015, 8.530, 9.060,
];
const FIL_MAIN_T0 = 11.855;
const FIL_MAIN_BEAT = 60 / 107.74;

function filBeat(beatIndex: number): number {
  return Number((FIL_MAIN_T0 + beatIndex * FIL_MAIN_BEAT).toFixed(3));
}

export const FALLING_IN_LOVE_BIOMES: RhythmBiomeSegment[] = [
  { biome: 'meadow', label: 'Valle Soleado', start: 0, end: 5.59 },
  { biome: 'aurora', label: 'Noche de Auroras', start: 5.59, end: 11.84 },
  { biome: 'heaven', label: 'Cielo Dorado', start: 11.84, end: 20.75 },
  { biome: 'sakura', label: 'Jardín Sakura', start: 20.75, end: 27.988 },
  { biome: 'autumn', label: 'Cañón de Otoño', start: 27.988, end: 38.569 },
  { biome: 'synthwave', label: 'Ciudad Retro', start: 38.569, end: 48.035 },
  { biome: 'finale', label: 'Árbol Final', start: 48.035, end: 57.6 },
];

export const RHYTHM_BIOMES = FALLING_IN_LOVE_BIOMES;

function buildFallingInLoveHard(): RhythmNote[] {
  const t: ChartTuple[] = [];
  let side: 'L' | 'R' = 'L';

  // Intro piano chords (exact audible transients)
  for (let i = 0; i < FIL_INTRO_PEAKS.length; i++) {
    if (i === 0 || i === 8 || i === 14 || i === 18) {
      t.push([FIL_INTRO_PEAKS[i], 'B']);
    } else {
      t.push([FIL_INTRO_PEAKS[i], side]);
      side = side === 'L' ? 'R' : 'L';
    }
  }

  // Chorus build holds locked on the 4-beat bar starts
  t.push([filBeat(0), 'B', Number((FIL_MAIN_BEAT * 2.5).toFixed(3))]);
  t.push([filBeat(3), 'R']);
  t.push([filBeat(4), 'B', Number((FIL_MAIN_BEAT * 2.5).toFixed(3))]);
  t.push([filBeat(7), 'L']);
  t.push([filBeat(8), 'B', Number((FIL_MAIN_BEAT * 2.5).toFixed(3))]);
  t.push([filBeat(11), 'R']);
  t.push([filBeat(12), 'B', Number((FIL_MAIN_BEAT * 2.5).toFixed(3))]);
  t.push([filBeat(15), 'L']);

  // Rock-solid 4/4 on-beat kicks & snares with zero awkward off-beat clutter
  const accentDoubles = new Set([16, 20, 24, 28, 32, 36, 40, 48, 52, 56, 60, 64, 68, 72, 76]);
  for (let b = 16; b <= 78; b++) {
    if (b === 45 || b === 47) continue;
    if (accentDoubles.has(b)) {
      t.push([filBeat(b), 'B']);
    } else {
      t.push([filBeat(b), side]);
      side = side === 'L' ? 'R' : 'L';
    }
  }
  t.push([filBeat(79), 'B', 1.12]);
  return compileChart(t);
}

function getFallingInLoveBeatLines(): number[] {
  const lines: number[] = [...FIL_INTRO_PEAKS];
  for (let b = 0; b <= 80; b++) {
    const bt = filBeat(b);
    if (bt <= RHYTHM_TRACK_DURATION) lines.push(bt);
  }
  return lines;
}

export const FALLING_IN_LOVE_WAVEFORM = [
  17, 19, 22, 22, 23, 22, 5, 23, 21, 19, 26, 24, 23, 27, 27, 29, 30, 30,
  30, 28, 28, 28, 28, 24, 29, 29, 31, 32, 32, 30, 29, 31, 31, 29, 29, 12,
];

// =============================================================================
// TRACK 2: GOLDEN HOUR (trimmed at 25.52s — matched directly to audible chords,
// vocal phrasing & holds, following the exact Falling In Love chart style!)
// =============================================================================
export const GOLDEN_HOUR_SRC = '/assets/rhythm/golden_hour.mp3';
export const GOLDEN_HOUR_DURATION = 25.52;
export const GOLDEN_HOUR_SHINE_SEC = 16.095;

export const GOLDEN_HOUR_BIOMES: RhythmBiomeSegment[] = [
  { biome: 'golden_twilight', label: 'Crepúsculo', start: 0, end: 10.45 },
  { biome: 'golden_rise', label: 'Luz Dorada', start: 10.45, end: GOLDEN_HOUR_SHINE_SEC },
  { biome: 'golden_shine', label: 'SHINE', start: GOLDEN_HOUR_SHINE_SEC, end: 19.75 },
  { biome: 'golden_hour', label: 'Golden Hour', start: 19.75, end: GOLDEN_HOUR_DURATION },
];

export const GOLDEN_HOUR_WAVEFORM = [
  21, 23, 20, 21, 20, 19, 23, 22, 25, 25, 24, 27, 25, 17, 15, 19, 24, 21,
  22, 25, 25, 19, 16, 28, 27, 26, 27, 24, 23, 26, 24, 26, 23, 28, 31, 32,
];

function buildGoldenHourHard(): RhythmNote[] {
  const t: ChartTuple[] = [
    // Opening piano & vocal ("with the love of my life...")
    [0.355, 'B', 0.95], // sustained intro chord hold
    [1.615, 'L'],       // "love"
    [2.265, 'R'],       // "life"
    [2.865, 'L'],
    [3.860, 'R'],
    [4.475, 'B'],       // piano chord accent
    [5.150, 'L'],       // "glitter"
    [5.710, 'R'],       // "for"
    [6.390, 'B'],       // "skin"
    [6.740, 'L'],
    [7.340, 'R'],
    [8.150, 'L'],
    [8.590, 'R'],
    [9.255, 'B', 1.25], // long smooth hold across quiet vocal phrase

    // Rising swell ("i don't need no light to see you...")
    [11.170, 'L'],      // "light"
    [11.855, 'R'],      // "to"
    [12.590, 'L'],      // "see"
    [13.390, 'R'],
    [14.000, 'L'],
    [14.460, 'R'],
    [14.960, 'B', 0.50], // "...you" straight into the silence breath

    // === 16.095s: SHINE!! GOLDEN SUPERNOVA DOUBLE HOLD ===
    [16.120, 'B', 1.12], // winged hold across "SHIIIIINE!"

    // Soaring golden climax ("my golden hour / it's your golden hour")
    [17.460, 'L'],
    [18.150, 'R'],
    [18.650, 'L'],
    [19.235, 'B'],
    [19.700, 'R'],       // "it's your"
    [20.320, 'L'],       // "GOL-"
    [20.760, 'R'],       // "-DEN"
    [21.295, 'L'],       // "HO-"
    [21.755, 'B', 0.72], // "-OUR!" hold across vocal sustain
    [22.825, 'L'],
    [23.735, 'B'],
    [24.315, 'R'],
    [24.725, 'B', 0.58], // final golden chord before fadeout
  ];
  return compileChart(t);
}

function getGoldenHourBeatLines(): number[] {
  return [
    0.355, 1.615, 2.265, 2.865, 3.860, 4.475, 5.150, 5.710,
    6.390, 7.340, 8.150, 9.255, 11.170, 11.855, 12.590, 13.390,
    14.000, 14.960, 16.120, 17.460, 18.150, 18.650, 19.235, 19.700,
    20.320, 20.760, 21.295, 21.755, 22.825, 23.735, 24.315, 24.725,
  ];
}

// =============================================================================
// TRACK 3: LO SÉ (95.00 BPM exact — trimmed at 37.02s before TikTok outro)
// FX & stage drop erupt at 18.505s ("Lo sé, lo supe desde el inicio")
// =============================================================================
export const LO_SE_SRC = '/assets/rhythm/lo_se.mp3';
export const LO_SE_DURATION = 37.25;
export const LO_SE_BPM = 95;
export const LO_SE_DROP_SEC = 18.505;
const LO_SE_BEAT = 60 / LO_SE_BPM; // 0.631579s

function loBeat(beatIndex: number): number {
  return Number((LO_SE_DROP_SEC + beatIndex * LO_SE_BEAT).toFixed(3));
}

export const LO_SE_BIOMES: RhythmBiomeSegment[] = [
  { biome: 'noir_intro', label: 'Peligro Nocturno', start: 0, end: 10.25 },
  { biome: 'noir_tension', label: 'Veneno & Tensión', start: 10.25, end: LO_SE_DROP_SEC },
  { biome: 'noir_drop', label: 'Lo Supe Desde El Inicio', start: LO_SE_DROP_SEC, end: 26.95 },
  { biome: 'noir_climax', label: 'Sin Sacrificio', start: 26.95, end: LO_SE_DURATION },
];

export const LO_SE_WAVEFORM = [
  31, 29, 29, 29, 32, 29, 29, 30, 30, 29, 32, 29, 29, 32, 31, 30, 29, 30,
  29, 29, 29, 27, 29, 28, 29, 30, 27, 29, 27, 28, 30, 27, 28, 29, 28, 25,
];

export const LO_SE_LYRICS: RhythmLyricLine[] = [
  { start: 0.30, end: 1.35, text: 'Toy haciendo', anim: 'typewriter', accentColor: '#FACC15' },
  { start: 1.35, end: 4.45, text: "Justamente to' lo que no debo", anim: 'slideUp', accentColor: '#FDE047' },
  { start: 5.20, end: 6.65, text: 'La botella dice peligro', anim: 'glitch', accentColor: '#FB7185' },
  { start: 6.75, end: 8.65, text: 'Pero igual la bebo', anim: 'wave', accentColor: '#38BDF8' },
  { start: 10.20, end: 11.75, text: 'La comida tiene veneno', anim: 'glitch', accentColor: '#F43F5E' },
  { start: 11.80, end: 13.85, text: 'Pero igual la pruebo', anim: 'slideUp', accentColor: '#F472B6' },
  { start: 14.80, end: 16.25, text: 'La pruebo', anim: 'typewriter', accentColor: '#FDE047' },
  { start: 16.30, end: 18.15, text: 'Que me iba a enredar', anim: 'wave', accentColor: '#A78BFA' },
  { start: 18.38, end: 19.22, text: 'LO SÉ', anim: 'slam', accentColor: '#FACC15' },
  { start: 19.22, end: 20.18, text: 'LO SUPE', anim: 'slam', accentColor: '#FB7185' },
  { start: 20.18, end: 21.85, text: 'DESDE EL INICIO', anim: 'slam', accentColor: '#22D3EE' },
  { start: 21.90, end: 24.05, text: 'Te probé por curioso', anim: 'slideUp', accentColor: '#FACC15' },
  { start: 24.15, end: 25.32, text: 'Y terminaste', anim: 'splitNeon', accentColor: '#38BDF8' },
  { start: 25.32, end: 26.85, text: 'siendo un vicio', anim: 'glitch', accentColor: '#FB7185' },
  { start: 26.95, end: 29.10, text: 'Me diste alas para', anim: 'wave', accentColor: '#22D3EE' },
  { start: 29.15, end: 31.85, text: 'volar en tu precipicio', anim: 'splitNeon', accentColor: '#F472B6' },
  { start: 31.95, end: 33.85, text: 'Pero lo vuelvo a hacer', anim: 'slideUp', accentColor: '#FACC15' },
  { start: 33.90, end: 36.95, text: 'sin importar el sacrificio', anim: 'slam', accentColor: '#FB7185' },
];

function buildLoSeHard(): RhythmNote[] {
  const t: ChartTuple[] = [
    // Melodic verse & vocal transients (0.0s .. 18.5s)
    [0.560, 'L'],
    [1.080, 'R'],
    [1.720, 'B'],
    [2.290, 'L'],
    [2.720, 'R'],
    [3.750, 'L'],
    [4.000, 'R'],
    [5.020, 'B', 0.85], // "La botella..." smooth hold
    [6.430, 'L'],       // "peligro"
    [6.930, 'R'],       // "Pero igual"
    [7.330, 'L'],       // "la"
    [7.880, 'R'],       // "bebo"
    [8.370, 'L'],
    [9.010, 'B', 0.90], // smooth bass hold
    [10.270, 'B'],      // "La comida"
    [10.880, 'L'],      // "tiene"
    [11.480, 'R'],      // "veneno"
    [12.180, 'L'],      // "Pero igual"
    [12.770, 'R'],      // "la"
    [13.120, 'B'],      // "pruebo"
    [13.790, 'L'],
    [14.620, 'R'],      // "La..."
    [15.340, 'B', 0.50], // "pruebo"
    [16.450, 'B', 1.30], // "Que me iba a enredar" long hold releasing before the drop
  ];

  // 18.505s+: 95.00 BPM exact reggaeton dembow kick pattern + clean phrase snares
  const accentDoubles = new Set([0, 2, 4, 8, 12, 16, 20, 24, 28, 29]);
  const phraseSnares = new Set([4, 10, 12, 20, 27]);
  let side: 'L' | 'R' = 'L';

  for (let b = 0; b <= 29; b++) {
    const bt = loBeat(b);
    if (accentDoubles.has(b)) {
      t.push([bt, 'B']);
    } else {
      t.push([bt, side]);
      side = side === 'L' ? 'R' : 'L';
    }

    if (phraseSnares.has(b)) {
      t.push([loBeat(b + 0.5), side]);
      side = side === 'L' ? 'R' : 'L';
    }
  }

  return compileChart(t);
}

function getLoSeBeatLines(): number[] {
  const lines: number[] = [];
  for (let b = -28; b <= 29; b++) {
    const bt = loBeat(b);
    if (bt >= 0.25 && bt <= LO_SE_DURATION) {
      lines.push(bt);
    }
  }
  return lines;
}

const FALLING_IN_LOVE_HARD_CHART = buildFallingInLoveHard();
const GOLDEN_HOUR_HARD_CHART = buildGoldenHourHard();
const LO_SE_HARD_CHART = buildLoSeHard();

export const RHYTHM_TOTAL_NOTES = FALLING_IN_LOVE_HARD_CHART.length;

export const RHYTHM_TRACKS: RhythmTrackDefinition[] = [
  {
    id: 'falling-in-love',
    title: RHYTHM_TRACK_TITLE,
    artist: '108 BPM · Difícil',
    src: RHYTHM_TRACK_SRC,
    duration: RHYTHM_TRACK_DURATION,
    bpm: RHYTHM_BPM,
    leadInSec: 1.8,
    theme: 'classic',
    waveformBars: FALLING_IN_LOVE_WAVEFORM,
    biomes: FALLING_IN_LOVE_BIOMES,
    notes: FALLING_IN_LOVE_HARD_CHART,
    getBeatTimes: getFallingInLoveBeatLines,
  },
  {
    id: 'golden-hour',
    title: 'GOLDEN HOUR',
    artist: 'JVKE · Difícil',
    src: GOLDEN_HOUR_SRC,
    duration: GOLDEN_HOUR_DURATION,
    bpm: 95,
    leadInSec: 1.8,
    theme: 'golden',
    shineAtSec: GOLDEN_HOUR_SHINE_SEC,
    curveAmplitude: 24,
    waveformBars: GOLDEN_HOUR_WAVEFORM,
    biomes: GOLDEN_HOUR_BIOMES,
    notes: GOLDEN_HOUR_HARD_CHART,
    getBeatTimes: getGoldenHourBeatLines,
  },
  {
    id: 'lo-se',
    title: 'LO SÉ',
    artist: 'Anuel AA · Difícil',
    src: LO_SE_SRC,
    duration: LO_SE_DURATION,
    bpm: LO_SE_BPM,
    leadInSec: 1.8,
    theme: 'vicio',
    dropAtSec: LO_SE_DROP_SEC,
    curveAmplitude: 14,
    lyrics: LO_SE_LYRICS,
    waveformBars: LO_SE_WAVEFORM,
    biomes: LO_SE_BIOMES,
    notes: LO_SE_HARD_CHART,
    getBeatTimes: getLoSeBeatLines,
  },
];

