export type MusicScene = 'map' | 'church' | 'lounge';

let audioCtx: AudioContext | null = null;
let soundEnabled = true;

try {
  const stored = localStorage.getItem('alcala_sound');
  if (stored === 'off') soundEnabled = false;
} catch {
  soundEnabled = true;
}

// ---------------------------------------------------------------------------
// Shared AudioContext + Master Music Bus (warm lowpass + subtle ambient echo)
// ---------------------------------------------------------------------------
let musicMasterGain: GainNode | null = null;
let musicDryInput: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let gunshotNoiseBuffer: AudioBuffer | null = null;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();
  }
  return audioCtx;
}

function getCtx(): AudioContext | null {
  if (!soundEnabled) return null;
  const ctx = ensureAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }
  return ctx;
}

function ensureMusicBus(ctx: AudioContext): GainNode {
  if (musicDryInput && musicMasterGain) return musicDryInput;

  const master = ctx.createGain();
  master.gain.setValueAtTime(soundEnabled ? 0.52 : 0, ctx.currentTime);
  master.connect(ctx.destination);

  const toneLP = ctx.createBiquadFilter();
  toneLP.type = 'lowpass';
  toneLP.frequency.setValueAtTime(1900, ctx.currentTime);
  toneLP.Q.setValueAtTime(0.6, ctx.currentTime);
  toneLP.connect(master);

  const dryIn = ctx.createGain();
  dryIn.gain.setValueAtTime(1, ctx.currentTime);
  dryIn.connect(toneLP);

  // Subtle ambient stereo-feel echo tail for chill warmth
  const delay = ctx.createDelay(1.0);
  delay.delayTime.setValueAtTime(0.36, ctx.currentTime);
  const echoLP = ctx.createBiquadFilter();
  echoLP.type = 'lowpass';
  echoLP.frequency.setValueAtTime(1050, ctx.currentTime);
  const feedback = ctx.createGain();
  feedback.gain.setValueAtTime(0.24, ctx.currentTime);
  const wet = ctx.createGain();
  wet.gain.setValueAtTime(0.26, ctx.currentTime);

  dryIn.connect(delay);
  delay.connect(echoLP);
  echoLP.connect(feedback);
  feedback.connect(delay);
  echoLP.connect(wet);
  wet.connect(master);

  musicMasterGain = master;
  musicDryInput = dryIn;
  return dryIn;
}

function getSoftNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.06 * white) / 1.06;
    data[i] = last * 1.8;
  }
  noiseBuffer = buf;
  return buf;
}

// ---------------------------------------------------------------------------
// Sound Effects (SFX)
// ---------------------------------------------------------------------------
function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gain = 0.08,
  delay = 0,
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  vol.gain.setValueAtTime(0.001, now);
  vol.gain.linearRampToValueAtTime(gain, now + 0.015);
  vol.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sfx = {
  tap: () => playTone(520, 0.07, 'triangle', 0.045),
  coin: () => {
    playTone(880, 0.11, 'sine', 0.07, 0);
    playTone(1318.5, 0.18, 'sine', 0.08, 0.06);
  },
  buy: () => {
    playTone(523.25, 0.12, 'triangle', 0.07, 0);
    playTone(659.25, 0.12, 'triangle', 0.07, 0.08);
    playTone(783.99, 0.2, 'triangle', 0.09, 0.16);
    playTone(1046.5, 0.3, 'sine', 0.08, 0.24);
  },
  legendary: () => {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
      playTone(f, 0.28, 'triangle', 0.09, idx * 0.09);
    });
  },
  win: () => {
    playTone(587.33, 0.12, 'sine', 0.08, 0);
    playTone(880, 0.22, 'sine', 0.09, 0.1);
  },
  lose: () => {
    playTone(300, 0.18, 'sawtooth', 0.045, 0);
    playTone(220, 0.28, 'sawtooth', 0.04, 0.12);
  },
  jump: () => {
    playTone(310, 0.07, 'square', 0.035, 0);
    playTone(540, 0.1, 'square', 0.03, 0.045);
  },
  stomp: () => {
    playTone(220, 0.06, 'square', 0.05, 0);
    playTone(460, 0.11, 'triangle', 0.06, 0.04);
  },
  spring: () => {
    playTone(260, 0.08, 'triangle', 0.06, 0);
    playTone(480, 0.09, 'triangle', 0.06, 0.05);
    playTone(790, 0.16, 'sine', 0.065, 0.1);
  },
  blockHit: () => {
    playTone(620, 0.06, 'square', 0.035, 0);
    playTone(920, 0.08, 'triangle', 0.04, 0.04);
  },
  mineClink: () => {
    playTone(170 + Math.random() * 55, 0.045, 'triangle', 0.042, 0);
    playTone(760 + Math.random() * 240, 0.035, 'square', 0.015, 0.008);
  },
  mineBreak: () => {
    playTone(125, 0.09, 'sawtooth', 0.055, 0);
    playTone(92, 0.11, 'triangle', 0.065, 0.025);
    playTone(260, 0.06, 'square', 0.022, 0.04);
  },
  mineRareOre: () => {
    playTone(659.25, 0.1, 'triangle', 0.065, 0);
    playTone(987.77, 0.12, 'sine', 0.07, 0.05);
    playTone(1318.5, 0.22, 'sine', 0.075, 0.11);
  },
  hurt: () => {
    playTone(240, 0.12, 'sawtooth', 0.055, 0);
    playTone(145, 0.18, 'sawtooth', 0.05, 0.09);
  },
  marketScan: () => {
    // Classic sharp barcode scanner beep
    playTone(2480, 0.068, 'square', 0.04, 0);
    playTone(2480, 0.032, 'sine', 0.03, 0.01);
  },
  marketCash: () => {
    // Classic mechanical register bell + drawer snap
    playTone(110, 0.05, 'triangle', 0.055, 0);
    playTone(1318.5, 0.11, 'triangle', 0.075, 0.035);
    playTone(1975.5, 0.24, 'sine', 0.085, 0.085);
    playTone(2637.0, 0.18, 'sine', 0.04, 0.11);
  },
  marketAlarm: () => {
    // EAS antitheft gate alert pulse
    playTone(880, 0.11, 'sawtooth', 0.05, 0);
    playTone(1174.66, 0.11, 'sawtooth', 0.045, 0.12);
    playTone(880, 0.11, 'sawtooth', 0.05, 0.24);
  },
  marketCatch: () => {
    // Crisp security intercept sting
    playTone(523.25, 0.07, 'triangle', 0.07, 0);
    playTone(783.99, 0.09, 'triangle', 0.075, 0.05);
    playTone(1046.5, 0.16, 'sine', 0.08, 0.1);
  },
  marketEscape: () => {
    playTone(300, 0.14, 'sawtooth', 0.055, 0);
    playTone(210, 0.18, 'sawtooth', 0.05, 0.12);
    playTone(145, 0.24, 'sawtooth', 0.05, 0.24);
  },
  levelClear: () => {
    [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5].forEach((f, idx) => {
      playTone(f, idx === 6 ? 0.42 : 0.13, 'triangle', 0.085, idx * 0.085);
    });
  },
  carSteal: () => {
    // Latch click + starter crank + punchy engine rev
    playTone(190, 0.06, 'triangle', 0.06, 0);
    playTone(110, 0.14, 'sawtooth', 0.055, 0.07);
    playTone(145, 0.24, 'sawtooth', 0.075, 0.2);
    playTone(220, 0.22, 'triangle', 0.06, 0.28);
  },
  carExit: () => {
    playTone(180, 0.09, 'sawtooth', 0.04, 0);
    playTone(95, 0.12, 'triangle', 0.065, 0.08);
  },
  carHorn: () => {
    // Classic two-tone Spanish claxon
    playTone(392, 0.14, 'sawtooth', 0.06, 0);
    playTone(493.88, 0.14, 'triangle', 0.055, 0);
    playTone(392, 0.26, 'sawtooth', 0.06, 0.18);
    playTone(493.88, 0.26, 'triangle', 0.055, 0.18);
  },
  carBump: () => {
    playTone(115, 0.12, 'sawtooth', 0.065, 0);
    playTone(75, 0.14, 'triangle', 0.07, 0.04);
  },
  waterCast: () => {
    playTone(340, 0.09, 'sine', 0.045, 0);
    playTone(230, 0.13, 'triangle', 0.05, 0.14);
    playTone(460, 0.08, 'sine', 0.035, 0.22);
  },
  waterBite: () => {
    playTone(740, 0.08, 'triangle', 0.075, 0);
    playTone(987.77, 0.12, 'sine', 0.085, 0.06);
  },
  reelTick: () => {
    playTone(580, 0.028, 'triangle', 0.022, 0);
  },
  fishCatch: () => {
    playTone(523.25, 0.1, 'triangle', 0.065, 0);
    playTone(659.25, 0.1, 'triangle', 0.07, 0.08);
    playTone(783.99, 0.12, 'triangle', 0.075, 0.16);
    playTone(1046.5, 0.24, 'sine', 0.085, 0.24);
  },
  fishEscape: () => {
    playTone(320, 0.12, 'triangle', 0.05, 0);
    playTone(215, 0.2, 'sawtooth', 0.045, 0.1);
  },
  megalodonAlert: () => {
    // Deep booming abyssal horn + tense dissonant sonar sting
    playTone(65.41, 0.85, 'sawtooth', 0.08, 0);
    playTone(69.3, 0.8, 'sawtooth', 0.055, 0.05);
    playTone(98.0, 0.65, 'triangle', 0.09, 0.02);
    playTone(130.81, 0.55, 'sawtooth', 0.06, 0.22);
    playTone(155.56, 0.5, 'triangle', 0.075, 0.34);
    playTone(49.0, 0.9, 'sine', 0.12, 0);
    playTone(622.25, 0.18, 'square', 0.035, 0.45);
    playTone(932.33, 0.26, 'sawtooth', 0.04, 0.56);
  },
  megalodonCatch: () => {
    // Epic victorious mythic boss fanfare
    playTone(65.41, 0.9, 'triangle', 0.11, 0);
    playTone(130.81, 0.8, 'sawtooth', 0.055, 0);
    [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
      playTone(f, idx >= 6 ? 0.65 : 0.28, 'triangle', 0.095, idx * 0.075);
    });
    playTone(1567.98, 0.72, 'sine', 0.08, 0.62);
  },
  gunshot: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Punchy low thump + crisp filtered noise crack with brief pine-forest echo
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    oscGain.gain.setValueAtTime(0.22, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    const len = Math.floor(ctx.sampleRate * 0.28);
    if (!gunshotNoiseBuffer || gunshotNoiseBuffer.sampleRate !== ctx.sampleRate) {
      gunshotNoiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = gunshotNoiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.055));
      }
    }
    const noise = ctx.createBufferSource();
    noise.buffer = gunshotNoiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1350, now);
    filter.Q.setValueAtTime(0.75, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  },
  huntHit: () => {
    playTone(980, 0.07, 'square', 0.06, 0);
    playTone(1480, 0.12, 'triangle', 0.075, 0.045);
  },
  huntMiss: () => {
    playTone(210, 0.09, 'triangle', 0.045, 0);
    playTone(145, 0.14, 'sine', 0.04, 0.05);
  },
  sonarPing: () => {
    playTone(1180, 0.65, 'sine', 0.045, 0);
    playTone(1180, 0.55, 'sine', 0.02, 0.42);
    playTone(1180, 0.4, 'sine', 0.009, 0.86);
  },
  harpoonFire: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Pneumatic pressurized burst + steel bolt snap
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(900, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 0.14);
  },
  harpoonHit: () => {
    playTone(110, 0.16, 'triangle', 0.12, 0);
    playTone(72, 0.22, 'sawtooth', 0.08, 0.015);
    playTone(540, 0.08, 'square', 0.04, 0.02);
  },
  harpoonReel: () => {
    playTone(420, 0.045, 'sawtooth', 0.025, 0);
    playTone(560, 0.055, 'triangle', 0.028, 0.06);
  },
  subCreak: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(78, now);
    osc.frequency.linearRampToValueAtTime(52, now + 0.65);
    osc.frequency.linearRampToValueAtTime(64, now + 1.05);
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(190, now);
    lp.Q.setValueAtTime(3.2, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    osc.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.2);
  },
  subScare: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Deep terror sub-impact + shrieking dissonant metallic tritone brass
    const boom = ctx.createOscillator();
    const bg = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(95, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.72);
    bg.gain.setValueAtTime(0.28, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    boom.connect(bg);
    bg.connect(ctx.destination);
    boom.start(now);
    boom.stop(now + 0.9);

    for (const freq of [146.8, 207.6, 587.3, 622.3, 880, 932.3]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = freq < 300 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.78, now + 0.58);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1950, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(freq < 300 ? 0.08 : 0.042, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.66);
    }
  },
  subExplosion: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Heavy underwater depth-charge boom + lowpass concussive blast
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.62);
    sg.gain.setValueAtTime(0.32, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.76);

    const crunch = ctx.createOscillator();
    const cg = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    crunch.type = 'sawtooth';
    crunch.frequency.setValueAtTime(92, now);
    crunch.frequency.exponentialRampToValueAtTime(32, now + 0.45);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    cg.gain.setValueAtTime(0.18, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    crunch.connect(lp);
    lp.connect(cg);
    cg.connect(ctx.destination);
    crunch.start(now);
    crunch.stop(now + 0.52);

    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const blp = ctx.createBiquadFilter();
    blp.type = 'lowpass';
    blp.frequency.setValueAtTime(680, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.26, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    n.connect(blp);
    blp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 0.62);
  },
};

// ---------------------------------------------------------------------------
// Chill Procedural Soundtrack Synthesizer (3 Themes: 'map', 'church', 'lounge')
// ---------------------------------------------------------------------------
function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Warm Rhodes / felt piano voice */
function voiceRhodes(ctx: AudioContext, dest: AudioNode, midi: number, t: number, dur: number, gain: number) {
  const f = mtof(midi);
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const env = ctx.createGain();
  const harmonicGain = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(f, t);

  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(f * 2, t);
  harmonicGain.gain.setValueAtTime(0.2, t);
  harmonicGain.gain.exponentialRampToValueAtTime(0.015, t + Math.min(0.45, dur * 0.5));

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.045);
  env.gain.exponentialRampToValueAtTime(gain * 0.55, t + dur * 0.45);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc1.connect(env);
  osc2.connect(harmonicGain);
  harmonicGain.connect(env);
  env.connect(dest);

  osc1.start(t);
  osc2.start(t);
  osc1.stop(t + dur + 0.05);
  osc2.stop(t + dur + 0.05);
}

/** Warm cathedral pipe-organ / string pad voice for Church theme */
function voiceOrganPad(ctx: AudioContext, dest: AudioNode, midi: number, t: number, dur: number, gain: number) {
  const f = mtof(midi);
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  const env = ctx.createGain();

  oscA.type = 'sine';
  oscA.frequency.setValueAtTime(f, t);
  oscA.detune.setValueAtTime(-4, t);

  oscB.type = 'triangle';
  oscB.frequency.setValueAtTime(f, t);
  oscB.detune.setValueAtTime(4, t);

  const subMix = ctx.createGain();
  subMix.gain.setValueAtTime(0.32, t);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + Math.min(0.65, dur * 0.3));
  env.gain.setValueAtTime(gain * 0.85, t + dur * 0.72);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  oscA.connect(env);
  oscB.connect(subMix);
  subMix.connect(env);
  env.connect(dest);

  oscA.start(t);
  oscB.start(t);
  oscA.stop(t + dur + 0.06);
  oscB.stop(t + dur + 0.06);
}

/** Delicate celesta / chime / nylon pluck */
function voicePluckBell(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  bright = false,
) {
  const f = mtof(midi);
  const osc = ctx.createOscillator();
  const over = ctx.createOscillator();
  const overGain = ctx.createGain();
  const env = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(f, t);

  over.type = 'sine';
  over.frequency.setValueAtTime(bright ? f * 2 : f * 3, t);
  overGain.gain.setValueAtTime(bright ? 0.18 : 0.08, t);
  overGain.gain.exponentialRampToValueAtTime(0.005, t + 0.35);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.018);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(env);
  over.connect(overGain);
  overGain.connect(env);
  env.connect(dest);

  osc.start(t);
  over.start(t);
  osc.stop(t + dur + 0.04);
  over.stop(t + dur + 0.04);
}

/** Round warm upright/acoustic bass pulse */
function voiceWarmBass(ctx: AudioContext, dest: AudioNode, midi: number, t: number, dur: number, gain: number) {
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(mtof(midi), t);

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(280, t);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.045);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(lp);
  lp.connect(env);
  env.connect(dest);

  osc.start(t);
  osc.stop(t + dur + 0.04);
}

/** Subtle brushed lo-fi percussion tick */
function voiceSoftBrush(ctx: AudioContext, dest: AudioNode, t: number, gain: number) {
  const src = ctx.createBufferSource();
  src.buffer = getSoftNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2200, t);
  bp.Q.setValueAtTime(1.4, t);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

  src.connect(bp);
  bp.connect(env);
  env.connect(dest);
  src.start(t);
  src.stop(t + 0.11);
}

// ---------------------------------------------------------------------------
// Bar Schedulers for each Theme
// ---------------------------------------------------------------------------
// 1) "Brisa de Alcalá" — Sunlit Andalusian Chill (Map roaming, ~74 BPM)
const MAP_BARS: { bass: number; chord: number[]; melody: (number | null)[] }[] = [
  { bass: 41, chord: [53, 57, 60, 64], melody: [69, null, 72, 76, null, 74, 72, null] }, // Fmaj7
  { bass: 40, chord: [52, 55, 59, 62], melody: [71, null, 74, null, 67, 71, null, 69] }, // Em7
  { bass: 38, chord: [50, 53, 57, 60, 64], melody: [69, 72, null, 76, 74, null, 72, null] }, // Dm9
  { bass: 36, chord: [48, 55, 59, 64], melody: [71, null, 67, 72, null, 64, 67, null] }, // Cmaj7
  { bass: 45, chord: [57, 60, 64, 67], melody: [72, null, 76, 79, null, 76, 72, null] }, // Am7
  { bass: 41, chord: [53, 57, 60, 64], melody: [74, null, 72, 69, null, 72, null, 67] }, // Fmaj7
  { bass: 38, chord: [50, 53, 57, 60], melody: [69, 72, null, 74, null, 72, 69, null] }, // Dm7
  { bass: 43, chord: [55, 59, 62, 64], melody: [67, null, 71, 74, null, 72, 71, null] }, // G6
];

// 2) "Claustro y Campanas" — Sacred Ambient Parish (Church modal, ~52 BPM)
const CHURCH_BARS: { bass: number; chord: number[]; bells: (number | null)[] }[] = [
  { bass: 38, chord: [50, 57, 64, 65], bells: [77, null, 81, null, null, 76, null, null] }, // Dm9
  { bass: 46, chord: [53, 58, 62, 69], bells: [74, null, null, 77, null, null, 81, null] }, // Bbmaj7
  { bass: 41, chord: [53, 60, 64, 69], bells: [81, null, 79, null, 76, null, null, null] }, // Fmaj7
  { bass: 36, chord: [48, 55, 62, 64], bells: [74, null, null, 76, null, 79, null, null] }, // Cadd9
  { bass: 43, chord: [55, 58, 62, 65], bells: [77, null, 74, null, null, 70, null, null] }, // Gm7
  { bass: 38, chord: [50, 57, 62, 65], bells: [74, null, null, 77, null, 81, null, null] }, // Dm
  { bass: 45, chord: [52, 57, 64, 67], bells: [79, null, 76, null, 72, null, null, null] }, // Am7
  { bass: 38, chord: [50, 57, 64, 69], bells: [74, null, null, null, 81, null, null, null] }, // Dm(add9)
];

// 3) "Sobremesa Chill" — Warm Lo-Fi Lounge (Negocios, Tienda, Misiones, Clanes, Ranking, ~78 BPM)
const LOUNGE_BARS: { bass: number; chord: number[]; motif: (number | null)[] }[] = [
  { bass: 40, chord: [52, 55, 59, 62, 66], motif: [71, null, 74, null, 78, null, 74, null] }, // Em9
  { bass: 45, chord: [55, 61, 64, 66], motif: [73, null, null, 76, null, 73, null, 69] }, // A13
  { bass: 38, chord: [54, 57, 61, 64], motif: [69, null, 73, 74, null, 78, null, null] }, // Dmaj9
  { bass: 47, chord: [54, 57, 59, 62], motif: [71, null, 74, null, 69, null, null, 66] }, // Bm7
  { bass: 43, chord: [55, 59, 62, 66, 69], motif: [74, null, 78, null, 81, null, 78, null] }, // Gmaj9
  { bass: 42, chord: [54, 57, 61, 64], motif: [76, null, 73, null, 69, null, null, null] }, // F#m7
  { bass: 40, chord: [52, 55, 59, 62, 66], motif: [71, null, null, 74, 78, null, 74, null] }, // Em9
  { bass: 45, chord: [55, 59, 62, 64], motif: [71, null, 73, null, 76, null, 74, null] }, // A9sus4
];

function scheduleBar(ctx: AudioContext, dest: AudioNode, scene: MusicScene, barIndex: number, startTime: number): number {
  if (scene === 'map') {
    const barDur = 3.2; // 8 eighth steps @ 0.40s
    const step = barDur / 8;
    const data = MAP_BARS[barIndex % MAP_BARS.length];

    // Gentle acoustic guitar / Rhodes strum on beat 1 & warm sustain
    data.chord.forEach((n, idx) => {
      voiceRhodes(ctx, dest, n, startTime + idx * 0.032, barDur * 0.92, 0.026);
    });
    // Soft re-touch on beat 3
    data.chord.slice(1).forEach((n, idx) => {
      voiceRhodes(ctx, dest, n, startTime + step * 4 + idx * 0.025, step * 3.6, 0.015);
    });

    voiceWarmBass(ctx, dest, data.bass, startTime, step * 3.8, 0.055);
    voiceWarmBass(ctx, dest, data.bass + 7, startTime + step * 5, step * 2.7, 0.038);

    data.melody.forEach((note, sIdx) => {
      if (note !== null) {
        voicePluckBell(ctx, dest, note, startTime + sIdx * step, step * 2.4, 0.028, false);
      }
    });
    return barDur;
  }

  if (scene === 'church') {
    const barDur = 4.4; // Slow, meditative 8 steps @ 0.55s
    const step = barDur / 8;
    const data = CHURCH_BARS[barIndex % CHURCH_BARS.length];

    data.chord.forEach((n) => {
      voiceOrganPad(ctx, dest, n, startTime, barDur * 1.04, 0.026);
    });
    voiceWarmBass(ctx, dest, data.bass, startTime, barDur * 0.96, 0.042);

    data.bells.forEach((note, sIdx) => {
      if (note !== null) {
        voicePluckBell(ctx, dest, note, startTime + sIdx * step, 2.2, 0.03, true);
      }
    });
    return barDur;
  }

  // 'lounge'
  const barDur = 3.04; // 8 eighth steps @ 0.38s
  const step = barDur / 8;
  const data = LOUNGE_BARS[barIndex % LOUNGE_BARS.length];

  // Rhodes jazzy chord stab on beat 1 and syncopated "and" of 2
  data.chord.forEach((n, idx) => {
    voiceRhodes(ctx, dest, n, startTime + idx * 0.018, step * 3.1, 0.025);
    voiceRhodes(ctx, dest, n, startTime + step * 3 + idx * 0.015, step * 4.2, 0.02);
  });

  voiceWarmBass(ctx, dest, data.bass, startTime, step * 3.2, 0.052);
  voiceWarmBass(ctx, dest, data.bass + 7, startTime + step * 4.5, step * 2.6, 0.035);

  // Gentle lo-fi brush offbeats
  voiceSoftBrush(ctx, dest, startTime + step * 2, 0.014);
  voiceSoftBrush(ctx, dest, startTime + step * 6, 0.014);

  data.motif.forEach((note, sIdx) => {
    if (note !== null) {
      voicePluckBell(ctx, dest, note, startTime + sIdx * step, step * 2.1, 0.022, false);
    }
  });
  return barDur;
}

// ---------------------------------------------------------------------------
// Music Playback Controller (overrides stack + crossfading + autoplay unlock)
// ---------------------------------------------------------------------------
let baseScene: MusicScene | null = null;
const sceneOverrides = new Map<string, MusicScene>();
let activeScene: MusicScene | null = null;
let barCounter = 0;
let nextBarTime = 0;
let schedulerTimer: number | null = null;
let unlockBound = false;

function getEffectiveScene(): MusicScene | null {
  if (sceneOverrides.size > 0) {
    let latest: MusicScene | null = null;
    for (const s of sceneOverrides.values()) latest = s;
    if (latest) return latest;
  }
  return baseScene;
}

function stopScheduler() {
  if (schedulerTimer !== null) {
    window.clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

function tickScheduler() {
  if (!soundEnabled || typeof document !== 'undefined' && document.hidden) return;
  const target = getEffectiveScene();
  if (!target) return;

  const ctx = audioCtx;
  if (!ctx || ctx.state !== 'running') return;
  const bus = ensureMusicBus(ctx);

  if (target !== activeScene) {
    activeScene = target;
    barCounter = 0;
    nextBarTime = ctx.currentTime + 0.08;
    // Gentle dip & swell when changing soundtrack
    if (musicMasterGain) {
      const now = ctx.currentTime;
      musicMasterGain.gain.cancelScheduledValues(now);
      musicMasterGain.gain.setValueAtTime(musicMasterGain.gain.value, now);
      musicMasterGain.gain.linearRampToValueAtTime(0.08, now + 0.16);
      musicMasterGain.gain.linearRampToValueAtTime(0.52, now + 0.72);
    }
  }

  // Schedule slightly ahead so timing is rock-solid
  const horizon = ctx.currentTime + 1.2;
  if (nextBarTime < ctx.currentTime - 0.5) {
    nextBarTime = ctx.currentTime + 0.08;
  }
  while (nextBarTime < horizon) {
    const dur = scheduleBar(ctx, bus, activeScene, barCounter, nextBarTime);
    barCounter++;
    nextBarTime += dur;
  }
}

function ensureSchedulerRunning() {
  if (typeof window === 'undefined') return;
  if (!soundEnabled || !getEffectiveScene()) return;

  if (!unlockBound) {
    unlockBound = true;
    const handleUnlock = () => {
      if (!soundEnabled) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => tickScheduler());
      } else {
        tickScheduler();
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && soundEnabled && audioCtx?.state === 'running') {
        nextBarTime = audioCtx.currentTime + 0.12;
        tickScheduler();
      }
    });
  }

  const ctx = ensureAudioContext();
  if (ctx && ctx.state === 'running') {
    tickScheduler();
  }

  if (schedulerTimer === null) {
    schedulerTimer = window.setInterval(tickScheduler, 320);
  }
}

export function setMusicScene(scene: MusicScene | null) {
  baseScene = scene;
  if (scene) {
    ensureSchedulerRunning();
    tickScheduler();
  } else if (sceneOverrides.size === 0) {
    activeScene = null;
    stopScheduler();
  }
}

export function pushMusicOverride(key: string, scene: MusicScene) {
  sceneOverrides.set(key, scene);
  ensureSchedulerRunning();
  tickScheduler();
}

export function popMusicOverride(key: string) {
  sceneOverrides.delete(key);
  tickScheduler();
}

export function isSoundEnabled() {
  return soundEnabled;
}

export function setSoundEnabled(next: boolean) {
  soundEnabled = next;
  try {
    localStorage.setItem('alcala_sound', next ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }

  if (audioCtx && musicMasterGain) {
    const now = audioCtx.currentTime;
    musicMasterGain.gain.cancelScheduledValues(now);
    musicMasterGain.gain.setValueAtTime(musicMasterGain.gain.value, now);
    musicMasterGain.gain.linearRampToValueAtTime(next ? 0.52 : 0, now + 0.25);
  }

  if (next) {
    const ctx = ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (ctx) nextBarTime = ctx.currentTime + 0.1;
        ensureSchedulerRunning();
      });
    } else {
      if (ctx) nextBarTime = ctx.currentTime + 0.1;
      ensureSchedulerRunning();
    }
  } else {
    activeScene = null;
    stopScheduler();
  }
}
