export type RhythmLane = 'left' | 'right';
export type RhythmDifficulty = 'hard';
export type RhythmTheme = 'classic' | 'golden' | 'vicio' | 'tropical';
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
  | 'noir_climax'
  | 'trop_sunset'
  | 'trop_drop'
  | 'trop_sway'
  | 'trop_climax';

export type RhythmLyricAnimation =
  | 'typewriter'
  | 'slideUp'
  | 'slam'
  | 'boomSlam'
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
// TRACK 3: NEBLINA (95.00 BPM exact — anchored at 18.484s drop kick)
// Full verse on measured 95 BPM beats + authentic 3-3-2 reggaeton dembow drop
// =============================================================================
export const LO_SE_SRC = '/assets/rhythm/lo_se.mp3';
export const LO_SE_DURATION = 37.02;
export const LO_SE_BPM = 95;
export const LO_SE_DROP_SEC = 18.484;
const LO_SE_BEAT = 60 / LO_SE_BPM; // 0.631579s

function loBeat(beatIndex: number): number {
  return Number((LO_SE_DROP_SEC + beatIndex * LO_SE_BEAT).toFixed(3));
}

export const LO_SE_BIOMES: RhythmBiomeSegment[] = [
  { biome: 'noir_intro', label: 'Peligro Nocturno', start: 0, end: 10.274 },
  { biome: 'noir_tension', label: 'Veneno & Tensión', start: 10.274, end: LO_SE_DROP_SEC },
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
  const t: ChartTuple[] = [];
  let side: 'L' | 'R' = 'L';
  const nextSide = (): 'L' | 'R' => {
    const cur = side;
    side = side === 'L' ? 'R' : 'L';
    return cur;
  };

  // Verse (0.484s .. 18.484s): locked to the exact 95.00 BPM grid & measured kick/vocal peaks
  const verseDoubles = new Set([-26, -21, -13, -5]);
  const verseOffbeats = new Set([
    -28.5, // 0.484s strong opening hit ("Toy haciendo")
    -27.5, // 1.116s vocal accent
    -25.5, // 2.379s kick+vocal peak
    -23.5, // 3.642s low+mid pickup
    -22.5, // 4.274s kick+vocal
    -21.5, // 4.905s strong pre-phrase vocal hit
    -19.5, // 6.168s kick+vocal ("peligro")
    -17.5, // 7.432s kick+vocal
    -15.5, // 8.695s heavy low+mid hit into breath
    -12.5, // 10.589s sharp vocal+snare pickup
    -11.5, // 11.221s heavy low kick
    -10.5, // 11.853s vocal+kick
    -9.5,  // 12.484s mid vocal peak
    -8.5,  // 13.116s strong low kick ("pruebo")
    -5.5,  // 15.011s strong vocal peak ("La pruebo")
    -2.5,  // 16.905s pre-hold tension hit
  ]);

  // Opening transient ("Toy haciendo")
  t.push([loBeat(-28.5), nextSide()]);

  for (let b = -28; b <= -1; b++) {
    // Bass breath at beat -15 (9.011s) holds cleanly across the drop-out at -14 (9.642s)
    if (b === -15) {
      t.push([loBeat(-15), 'B', Number((LO_SE_BEAT * 1.45).toFixed(3))]);
      continue;
    }
    if (b === -14) continue;

    // Pre-drop rising hold at beat -2 (17.221s) releasing sharply before the 18.484s slam
    if (b === -2) {
      t.push([loBeat(-2), 'B', Number((LO_SE_BEAT * 1.55).toFixed(3))]);
      continue;
    }
    if (b === -1) continue;

    if (verseDoubles.has(b)) {
      t.push([loBeat(b), 'B']);
    } else {
      t.push([loBeat(b), nextSide()]);
    }

    const half = b + 0.5;
    if (verseOffbeats.has(half)) {
      t.push([loBeat(half), nextSide()]);
    }
  }

  // Drop (18.484s .. 36.168s): exact 95.00 BPM 3-3-2 reggaeton dembow
  // Even beats: Kick (+0.00) + Snare (+0.75) | Odd beats: Kick (+0.00) + Snare (+0.50)
  const dropDownbeats = new Set([0, 4, 8, 12, 16, 20, 24]);
  for (let b = 0; b <= 27; b++) {
    const bt = loBeat(b);
    if (dropDownbeats.has(b)) {
      t.push([bt, 'B']);
      side = 'L';
    } else {
      t.push([bt, nextSide()]);
    }

    // Authentic dembow snare/clap placement matching high-freq peaks in the audio
    const snareOffset = b % 2 === 0 ? 0.75 : 0.5;
    t.push([loBeat(b + snareOffset), nextSide()]);
  }

  // Closing climax hold riding through the final phrase ("sacrificio")
  t.push([loBeat(28), 'B', Number((LO_SE_BEAT * 0.98).toFixed(3))]);

  return compileChart(t);
}

function getLoSeBeatLines(): number[] {
  const lines: number[] = [];
  for (let b = -29; b <= 29; b++) {
    const bt = loBeat(b);
    if (bt >= 0.15 && bt <= LO_SE_DURATION) {
      lines.push(bt);
    }
  }
  return lines;
}

// =============================================================================
// TRACK 4: COSMÉTICOS — Myke Towers (89.90 BPM exact — trimmed cleanly at 42.35s)
// Drop erupts at 10.184s ("BABY JAMÁS") with swaying left-right palms & boomSlam
// =============================================================================
export const COSMETICOS_SRC = '/assets/rhythm/cosmeticos.mp3';
export const COSMETICOS_DURATION = 42.35;
export const COSMETICOS_BPM = 90;
export const COSMETICOS_DROP_SEC = 10.184;
const COSMETICOS_EXACT_BPM = 89.9;
const COSMETICOS_BEAT = 60 / COSMETICOS_EXACT_BPM; // 0.667408s

function cosBeat(beatIndex: number): number {
  return Number((COSMETICOS_DROP_SEC + beatIndex * COSMETICOS_BEAT).toFixed(3));
}

export const COSMETICOS_BIOMES: RhythmBiomeSegment[] = [
  { biome: 'trop_sunset', label: 'Atardecer Tropical', start: 0, end: COSMETICOS_DROP_SEC },
  { biome: 'trop_drop', label: 'Baby Jamás', start: COSMETICOS_DROP_SEC, end: 21.35 },
  { biome: 'trop_sway', label: 'Mami Jamás', start: 21.35, end: 30.85 },
  { biome: 'trop_climax', label: 'Criminal', start: 30.85, end: COSMETICOS_DURATION },
];

export const COSMETICOS_WAVEFORM = [
  21, 19, 19, 19, 19, 18, 19, 18, 20, 25, 23, 23, 22, 22, 23, 23, 25, 24,
  24, 22, 19, 22, 22, 23, 23, 25, 24, 24, 23, 24, 24, 24, 22, 23, 23, 22,
];

export const COSMETICOS_LYRICS: RhythmLyricLine[] = [
  { start: 0.15, end: 2.35, text: 'no somos na pero le pago el que la toque', anim: 'slideUp', accentColor: '#FDE047' },
  { start: 2.35, end: 5.20, text: 'la llevo al penthouse, yo la subo hasta el tope', anim: 'wave', accentColor: '#FB923C' },
  { start: 5.20, end: 6.60, text: 'pa que se equivoquen', anim: 'glitch', accentColor: '#F472B6' },
  { start: 6.60, end: 10.12, text: 'sortija en el dedo y anda conmigo en un bote', anim: 'slideUp', accentColor: '#2DD4BF' },
  { start: 10.18, end: 11.75, text: 'BABY JAMÁS', anim: 'boomSlam', accentColor: '#FACC15' },
  { start: 11.75, end: 13.75, text: 'dudes en llamar cuando quieras más', anim: 'slideUp', accentColor: '#2DD4BF' },
  { start: 13.75, end: 16.50, text: 'yo contigo no voy a fantasmear', anim: 'splitNeon', accentColor: '#FB7185' },
  { start: 16.50, end: 20.25, text: 'quiere chingar rico, no quiere amar', anim: 'wave', accentColor: '#FDE047' },
  { start: 20.25, end: 21.35, text: 'yo estoy pa lo mismo así que', anim: 'typewriter', accentColor: '#FB923C' },
  { start: 21.35, end: 22.85, text: 'MAMI JAMÁS', anim: 'boomSlam', accentColor: '#FB7185' },
  { start: 22.85, end: 24.45, text: 'dudes en llamar cuando quieras más', anim: 'slideUp', accentColor: '#2DD4BF' },
  { start: 24.45, end: 27.10, text: 'yo contigo no voy a fantasmear', anim: 'splitNeon', accentColor: '#FACC15' },
  { start: 27.10, end: 30.80, text: 'quiere chingar rico, no quiere amar', anim: 'wave', accentColor: '#FB923C' },
  { start: 30.85, end: 33.45, text: 'EN LA CAMA ES CRIMINAL', anim: 'boomSlam', accentColor: '#22D3EE' },
  { start: 33.45, end: 35.40, text: 'si empieza no para', anim: 'slideUp', accentColor: '#FDE047' },
  { start: 35.40, end: 37.35, text: 'en su celular grabamo una saga', anim: 'glitch', accentColor: '#FB7185' },
  { start: 37.35, end: 39.75, text: 'nos damos de todo y no somos nada', anim: 'wave', accentColor: '#2DD4BF' },
  { start: 39.75, end: 42.20, text: 'tiene un control, en su cora está clara', anim: 'slam', accentColor: '#FACC15' },
];

function buildCosmeticosHard(): RhythmNote[] {
  const t: ChartTuple[] = [];
  let side: 'L' | 'R' = 'L';
  const nextSide = (): 'L' | 'R' => {
    const cur = side;
    side = side === 'L' ? 'R' : 'L';
    return cur;
  };

  // Verse (-15 .. -1, 0.172s .. 9.516s): smooth 89.9 BPM beats & vocal pickups
  const verseDoubles = new Set([-15, -10, -5]);
  const verseOffbeats = new Set([-13.5, -10.5, -7.5, -6.5, -3.5]);
  for (let b = -15; b <= -1; b++) {
    if (verseDoubles.has(b)) {
      t.push([cosBeat(b), 'B']);
    } else {
      t.push([cosBeat(b), nextSide()]);
    }
    const half = b + 0.5;
    if (verseOffbeats.has(half)) {
      t.push([cosBeat(half), nextSide()]);
    }
  }

  // Drop impact at b=0 (10.184s "BABY JAMÁS") -> buildup pickup -> slam at b=1 (10.851s)
  t.push([cosBeat(0), 'B']);
  t.push([cosBeat(0.5), 'R']);
  t.push([cosBeat(1), 'B']);
  side = 'L';

  // Chorus 1 (b=2..20): heavy kick on every beat + crisp mid-snare offbeat on even beats
  const chorusDoubles = new Set([4, 8, 12, 16, 20]);
  for (let b = 2; b <= 20; b++) {
    if (b === 20) {
      // Smooth hold across the breath drop-out at b=21 (24.199s)
      t.push([cosBeat(20), 'B', Number((COSMETICOS_BEAT * 1.18).toFixed(3))]);
      continue;
    }
    if (chorusDoubles.has(b)) {
      t.push([cosBeat(b), 'B']);
      side = 'L';
    } else {
      t.push([cosBeat(b), nextSide()]);
    }
    if (b % 2 === 0) {
      t.push([cosBeat(b + 0.5), nextSide()]);
    }
  }

  // Climax Dembow (b=22..32): even beats hit +0.50 hi-hat/snare, odd beats hit +0.75 crisp clap
  const climaxDoubles = new Set([24]);
  for (let b = 22; b <= 32; b++) {
    if (climaxDoubles.has(b)) {
      t.push([cosBeat(b), 'B']);
      side = 'L';
    } else {
      t.push([cosBeat(b), nextSide()]);
    }
    if (b >= 24 && b <= 31) {
      const offset = b % 2 === 0 ? 0.5 : 0.75;
      t.push([cosBeat(b + offset), nextSide()]);
    }
  }

  // Final Verse (b=33..46): solid kicks + strong +0.75 offbeat groove on even beats
  const outroDoubles = new Set([36, 40, 44]);
  for (let b = 33; b <= 46; b++) {
    if (outroDoubles.has(b)) {
      t.push([cosBeat(b), 'B']);
      side = 'L';
    } else {
      t.push([cosBeat(b), nextSide()]);
    }
    if (b === 34 || b === 36 || b === 38 || b === 40 || b === 44) {
      t.push([cosBeat(b + 0.75), nextSide()]);
    }
  }

  // Final slam hold riding out the song cleanly right before 42.28s
  t.push([cosBeat(47), 'B', Number((COSMETICOS_BEAT * 0.9).toFixed(3))]);

  return compileChart(t);
}

function getCosmeticosBeatLines(): number[] {
  const lines: number[] = [];
  for (let b = -15; b <= 48; b++) {
    const bt = cosBeat(b);
    if (bt >= 0.1 && bt <= COSMETICOS_DURATION) {
      lines.push(bt);
    }
  }
  return lines;
}

const FALLING_IN_LOVE_HARD_CHART = buildFallingInLoveHard();
const GOLDEN_HOUR_HARD_CHART = buildGoldenHourHard();
const LO_SE_HARD_CHART = buildLoSeHard();
const COSMETICOS_HARD_CHART = buildCosmeticosHard();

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
    title: 'NEBLINA',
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
  {
    id: 'cosmeticos',
    title: 'COSMÉTICOS',
    artist: 'Myke Towers · Difícil',
    src: COSMETICOS_SRC,
    duration: COSMETICOS_DURATION,
    bpm: COSMETICOS_BPM,
    leadInSec: 1.8,
    theme: 'tropical',
    dropAtSec: COSMETICOS_DROP_SEC,
    curveAmplitude: 20,
    lyrics: COSMETICOS_LYRICS,
    waveformBars: COSMETICOS_WAVEFORM,
    biomes: COSMETICOS_BIOMES,
    notes: COSMETICOS_HARD_CHART,
    getBeatTimes: getCosmeticosBeatLines,
  },
];

export const RHYTHM_DAILY_REWARD_GZC = 3000;

/**
 * Deterministic daily rotation based on Europe/Madrid dayKey ('YYYY-MM-DD' from getDailyResetWindow).
 * Uses UTC midnight of that calendar date so DST transitions never repeat or skip a song.
 */
export function getDailyRhythmTrackIndex(dayKey: string): number {
  const parts = dayKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return 0;
  }
  const [year, month, day] = parts;
  const dayNumber = Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
  const count = RHYTHM_TRACKS.length;
  return ((dayNumber % count) + count) % count;
}

export function getDailyRhythmTrack(dayKey: string): RhythmTrackDefinition {
  return RHYTHM_TRACKS[getDailyRhythmTrackIndex(dayKey)];
}


