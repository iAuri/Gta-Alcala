import {
  MAP_RETURN_THUNDER_GRACE_MS,
  getEffectiveMapRainIntensity,
  isOutdoorMapAudioScene,
  shouldPlayMapAmbientAudio,
  shouldPlayMapThunder,
  shouldPlayMapWeatherAudio,
} from './audioRules.ts';

export type MusicScene =
  | 'map'
  | 'map-nature'
  | 'map-beach'
  | 'map-ranch'
  | 'map-feria'
  | 'church'
  | 'lounge'
  | 'salon'
  | 'shop'
  | 'mercadona'
  | 'submarine'
  | 'fairground'
  | 'mine'
  | 'hunting'
  | 'fishing'
  | 'surf'
  | 'highway'
  | 'platformer'
  | 'pine-temple'
  | 'safehouse'
  | 'silent';

let weatherBusGain: GainNode | null = null;
const activeThunderNodes = new Set<AudioScheduledSourceNode>();
let mapWeatherGraceUntilMs = 0;
let lastObservedEffectiveScene: MusicScene | null = null;

function holdAudioParam(param: AudioParam, now: number, fallbackValue?: number) {
  const anyParam = param as AudioParam & { cancelAndHoldAtTime?: (cancelTime: number) => AudioParam };
  if (typeof anyParam.cancelAndHoldAtTime === 'function') {
    try {
      anyParam.cancelAndHoldAtTime(now);
      return;
    } catch {
      // fall through
    }
  }
  param.cancelScheduledValues(now);
  param.setValueAtTime(fallbackValue ?? param.value, now);
}

function stopActiveThunderNodes() {
  for (const node of Array.from(activeThunderNodes)) {
    try {
      node.onended = null;
      node.stop();
    } catch {
      // already stopped
    }
    try {
      node.disconnect();
    } catch {
      // ignore
    }
    activeThunderNodes.delete(node);
  }
}

export function notifyReturnedToMapAudio() {
  stopActiveThunderNodes();
  mapWeatherGraceUntilMs = Date.now() + MAP_RETURN_THUNDER_GRACE_MS;
}

export function stopWorldWeatherAudio() {
  stopActiveThunderNodes();
  stopWorldRainAmbience();
  syncWeatherBusGain();
}

function ensureWeatherBus(ctx: AudioContext): GainNode {
  if (!weatherBusGain || weatherBusGain.context !== ctx) {
    weatherBusGain = ctx.createGain();
    weatherBusGain.gain.setValueAtTime(isMapWeatherAudioAllowed() ? 1 : 0, ctx.currentTime);
    weatherBusGain.connect(ctx.destination);
  }
  return weatherBusGain;
}

function syncWeatherBusGain() {
  const allowed = isMapWeatherAudioAllowed();
  if (!allowed) {
    stopActiveThunderNodes();
  }
  if (!weatherBusGain || !audioCtx) return;
  const now = audioCtx.currentTime;
  holdAudioParam(weatherBusGain.gain, now);
  weatherBusGain.gain.linearRampToValueAtTime(allowed ? 1 : 0, now + (allowed ? 0.08 : 0.015));
}

function handleSceneTransitionForWeather(nextEff: MusicScene | null) {
  const wasOutdoor = isOutdoorMapAudioScene(lastObservedEffectiveScene);
  const nowOutdoor = isOutdoorMapAudioScene(nextEff);
  lastObservedEffectiveScene = nextEff;
  if (!wasOutdoor && nowOutdoor) {
    // Entering the game or returning from any modal/activity: drop stale thunder and start clean grace window
    notifyReturnedToMapAudio();
  } else if (!nowOutdoor) {
    stopActiveThunderNodes();
  }
  syncWeatherBusGain();
}

export function isMapWeatherAudioAllowed(): boolean {
  const hidden = typeof document !== 'undefined' && document.hidden;
  return shouldPlayMapWeatherAudio(soundEnabled, getEffectiveScene(), hidden);
}

let audioCtx: AudioContext | null = null;
let soundEnabled = true;
let musicEnabled = true;
const audioSettingsListeners = new Set<() => void>();

try {
  const stored = localStorage.getItem('alcala_sound');
  if (stored === 'off') soundEnabled = false;
  const storedMusic = localStorage.getItem('alcala_music');
  if (storedMusic === 'off') musicEnabled = false;
} catch {
  soundEnabled = true;
  musicEnabled = true;
}

function shouldMusicPlay(): boolean {
  return soundEnabled && musicEnabled;
}

function notifyAudioSettings() {
  audioSettingsListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeAudioSettings(listener: () => void): () => void {
  audioSettingsListeners.add(listener);
  return () => {
    audioSettingsListeners.delete(listener);
  };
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
  master.gain.setValueAtTime(shouldMusicPlay() ? 0.52 : 0, ctx.currentTime);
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
  thunder: (delayMs = 180, intensity = 1.0, triggeredAtMs?: number) => {
    const hidden = typeof document !== 'undefined' && document.hidden;
    const ctx = audioCtx;
    if (
      !shouldPlayMapThunder({
        soundEnabled,
        scene: getEffectiveScene(),
        hidden,
        audioRunning: Boolean(ctx && ctx.state === 'running'),
        nowMs: Date.now(),
        strikeTriggeredAtMs: triggeredAtMs,
        mapGraceUntilMs: mapWeatherGraceUntilMs,
      }) ||
      !ctx
    ) {
      return;
    }
    const clampedDelay = Math.max(0.02, Math.min(2.2, delayMs / 1000));
    const amp = Math.max(0.25, Math.min(1.15, intensity));
    const startAt = ctx.currentTime + clampedDelay;

    // Generate 3.8s procedural brown/pink noise buffer for authentic thunder rumble
    const dur = 3.8;
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * dur);
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.032 * white) / 1.032;
      data[i] = last * 3.1 + white * 0.22;
    }

    const trackThunderNode = (node: AudioScheduledSourceNode) => {
      activeThunderNodes.add(node);
      node.onended = () => {
        activeThunderNodes.delete(node);
      };
    };

    // 1. Sharp close electric crack / sky snap
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = buf;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(920, startAt);
    crackFilter.frequency.exponentialRampToValueAtTime(190, startAt + 0.55);
    crackFilter.Q.value = 0.7;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.0001, startAt);
    crackGain.gain.linearRampToValueAtTime(0.3 * amp, startAt + 0.018);
    crackGain.gain.exponentialRampToValueAtTime(0.04 * amp, startAt + 0.18);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.95);
    const weatherBus = ensureWeatherBus(ctx);
    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(weatherBus);
    trackThunderNode(crackSrc);
    crackSrc.start(startAt);
    crackSrc.stop(startAt + 1.05);

    // 2. Massive sub-bass booming rolling rumble with secondary cloud echo
    const boomSrc = ctx.createBufferSource();
    boomSrc.buffer = buf;
    const boomFilter = ctx.createBiquadFilter();
    boomFilter.type = 'lowpass';
    boomFilter.frequency.setValueAtTime(340, startAt);
    boomFilter.frequency.exponentialRampToValueAtTime(75, startAt + 2.8);
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.0001, startAt);
    boomGain.gain.linearRampToValueAtTime(0.5 * amp, startAt + 0.08);
    boomGain.gain.exponentialRampToValueAtTime(0.18 * amp, startAt + 0.65);
    boomGain.gain.linearRampToValueAtTime(0.25 * amp, startAt + 1.05); // cloud echo swell
    boomGain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    boomSrc.connect(boomFilter);
    boomFilter.connect(boomGain);
    boomGain.connect(weatherBus);
    trackThunderNode(boomSrc);
    boomSrc.start(startAt);
    boomSrc.stop(startAt + dur);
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
  shotgunPump: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp metallic forend rack-back + clack-forward
    const click = (tOffset: number, freq: number, dur: number, gain: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, now + tOffset);
      o.frequency.exponentialRampToValueAtTime(freq * 0.42, now + tOffset + dur);
      g.gain.setValueAtTime(gain, now + tOffset);
      g.gain.exponentialRampToValueAtTime(0.001, now + tOffset + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + tOffset);
      o.stop(now + tOffset + dur + 0.01);

      const nLen = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < nLen; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * dur * 0.35));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq * 2.2, now + tOffset);
      bp.Q.setValueAtTime(2.6, now + tOffset);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(gain * 0.9, now + tOffset);
      ng.gain.exponentialRampToValueAtTime(0.001, now + tOffset + dur);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      src.start(now + tOffset);
    };
    click(0.0, 920, 0.055, 0.09);
    click(0.11, 1280, 0.065, 0.11);
  },
  shotgunReload: () => {
    const ctx = getCtx();
    if (!ctx) return;
    // Crisp brass shell slide-in + latch snap
    playTone(680, 0.045, 'square', 0.04, 0);
    playTone(1180, 0.05, 'triangle', 0.055, 0.045);
  },
  shellBounce: () => {
    const ctx = getCtx();
    if (!ctx) return;
    // Realistic brass rim ping bouncing on weathered timber ledge
    playTone(2350 + Math.random() * 320, 0.04, 'sine', 0.032, 0);
    playTone(3420 + Math.random() * 480, 0.025, 'triangle', 0.018, 0.008);
  },
  bushRustle: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const nLen = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.sin((i / nLen) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.Q.setValueAtTime(1.1, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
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
  templeCoin: (combo = 1) => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const boost = Math.min(10, Math.max(0, combo - 1)) * 22;
    playSweepTone(ctx, { freq: 920 + boost, endFreq: 1180 + boost, duration: 0.08, gain: 0.09, type: 'triangle' }, now);
    playSweepTone(ctx, { freq: 1380 + boost, duration: 0.14, gain: 0.075, type: 'sine' }, now + 0.055);
  },
  templeIdol: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 740, 880, 1174.66].forEach((freq, idx) => {
      playSweepTone(ctx, { freq, duration: 0.18, gain: 0.1, type: 'triangle' }, now + idx * 0.055);
    });
  },
  templeJump: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    playSweepTone(ctx, { freq: 210, endFreq: 520, duration: 0.14, gain: 0.09, type: 'triangle' }, now);
  },
  templeSlide: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.22);
    bp.Q.setValueAtTime(1.4, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    n.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    n.start(now);
    n.stop(now + 0.26);
  },
  templeTurn: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    playSweepTone(ctx, { freq: 340, endFreq: 490, duration: 0.09, gain: 0.08, type: 'sine' }, now);
  },
  spikePop: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    playSweepTone(ctx, { freq: 620, endFreq: 1480, duration: 0.09, gain: 0.075, type: 'sawtooth' }, now);
    playSweepTone(ctx, { freq: 180, endFreq: 95, duration: 0.1, gain: 0.09, type: 'triangle' }, now + 0.02);
  },
  templeStumble: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    playSweepTone(ctx, { freq: 150, endFreq: 52, duration: 0.28, gain: 0.2, type: 'sawtooth' }, now);
    playSweepTone(ctx, { freq: 196, endFreq: 110, duration: 0.22, gain: 0.14, type: 'square' }, now + 0.03);
  },
  templeCrush: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.65);
    sg.gain.setValueAtTime(0.32, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.75);

    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    n.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 0.55);
  },
  boulderThud: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    playSweepTone(ctx, { freq: 86, endFreq: 34, duration: 0.18, gain: 0.11, type: 'sine' }, now);
  },
  bloodMoonOmen: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Deep ominous brass/sub drone descending into dread
    playSweepTone(ctx, { freq: 92, endFreq: 42, duration: 1.9, gain: 0.24, type: 'sawtooth' }, now);
    playSweepTone(ctx, { freq: 69.3, endFreq: 32.7, duration: 2.1, gain: 0.2, type: 'sine' }, now);
    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(140, now + 1.8);
    bp.Q.value = 3.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.14, now + 0.3);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 2.1);
  },
  heartbeatPulse: (intensity = 0.7) => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const g = Math.min(0.28, 0.1 + intensity * 0.18);
    // Double "lub-dub" low cardiac pulse
    playSweepTone(ctx, { freq: 68, endFreq: 34, duration: 0.14, gain: g, type: 'sine' }, now);
    playSweepTone(ctx, { freq: 56, endFreq: 28, duration: 0.16, gain: g * 0.72, type: 'sine' }, now + 0.17);
  },
  shellSpill: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const offsets = [0, 0.09, 0.21, 0.34];
    offsets.forEach((off, i) => {
      const f = 1450 + i * 210 + Math.random() * 140;
      playSweepTone(ctx, { freq: f, endFreq: f * 0.62, duration: 0.065, gain: 0.065, type: 'triangle' }, now + off);
      playSweepTone(ctx, { freq: 420 + i * 45, endFreq: 220, duration: 0.055, gain: 0.04, type: 'sine' }, now + off + 0.01);
    });
  },
  horrorJumpscare: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    playSweepTone(ctx, { freq: 880, endFreq: 190, duration: 0.62, gain: 0.22, type: 'sawtooth' }, now);
    playSweepTone(ctx, { freq: 940, endFreq: 220, duration: 0.65, gain: 0.18, type: 'square' }, now + 0.02);
    playSweepTone(ctx, { freq: 95, endFreq: 24, duration: 0.85, gain: 0.34, type: 'sine' }, now);
    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1600, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 0.7);
  },
  thunderCrack: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1850, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 1.35);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.26, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    n.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 1.5);
  },
  eclipseChime: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 330, 440, 554.37].forEach((freq, i) => {
      playSweepTone(ctx, { freq, endFreq: freq * 0.99, duration: 1.4, gain: 0.08, type: 'triangle' }, now + i * 0.09);
    });
  },
  auroraShimmer: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      playSweepTone(ctx, { freq, endFreq: freq * 1.015, duration: 1.15, gain: 0.055, type: 'sine' }, now + i * 0.12);
    });
  },
  ghostHitPhased: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Eerie hollow spectral screech + glassy echo when bullet passes through a ghost!
    playSweepTone(ctx, { freq: 1180, endFreq: 310, duration: 0.48, gain: 0.17, type: 'sawtooth' }, now);
    playSweepTone(ctx, { freq: 620, endFreq: 190, duration: 0.52, gain: 0.14, type: 'triangle' }, now + 0.03);
    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + 0.42);
    bp.Q.value = 5.0;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 0.48);
  },
  ghostTeleport: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    playSweepTone(ctx, { freq: 240, endFreq: 1650, duration: 0.16, gain: 0.14, type: 'sine' }, now);
    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(900, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 0.2);
  },
  lakeTentacles: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Deep abyssal sub-bass groan rising through churning water swell
    playSweepTone(ctx, { freq: 58, endFreq: 28, duration: 2.6, gain: 0.22, type: 'sine' }, now);
    playSweepTone(ctx, { freq: 92, endFreq: 42, duration: 2.1, gain: 0.09, type: 'triangle' }, now + 0.15);
    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.exponentialRampToValueAtTime(640, now + 0.9);
    lp.frequency.exponentialRampToValueAtTime(140, now + 2.8);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.01, now);
    ng.gain.linearRampToValueAtTime(0.16, now + 0.65);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 2.9);
    n.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 3.0);
  },
  lakeNessie: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Distant resonant whale/leviathan horn call drifting across misty water
    playSweepTone(ctx, { freq: 148, endFreq: 96, duration: 2.8, gain: 0.14, type: 'triangle' }, now);
    playSweepTone(ctx, { freq: 222, endFreq: 144, duration: 2.6, gain: 0.075, type: 'sine' }, now + 0.06);
    playSweepTone(ctx, { freq: 74, endFreq: 52, duration: 3.1, gain: 0.15, type: 'sine' }, now + 0.2);
    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(210, now + 2.4);
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.008, now);
    ng.gain.linearRampToValueAtTime(0.08, now + 0.55);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 2.6);
  },
  lakeSlenderman: () => {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Faint dread sub-drone + subtle cold tape-static whisper
    playSweepTone(ctx, { freq: 44, endFreq: 38, duration: 3.4, gain: 0.18, type: 'sine' }, now);
    playSweepTone(ctx, { freq: 112, endFreq: 98, duration: 2.8, gain: 0.045, type: 'sawtooth' }, now + 0.12);
    const n = ctx.createBufferSource();
    n.buffer = getSoftNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2100, now);
    bp.frequency.exponentialRampToValueAtTime(1150, now + 2.5);
    bp.Q.value = 3.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.004, now);
    ng.gain.linearRampToValueAtTime(0.055, now + 0.35);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    n.start(now);
    n.stop(now + 2.7);
  },
};

function playSweepTone(
  ctx: AudioContext,
  opts: { freq: number; endFreq?: number; duration: number; gain: number; type: OscillatorType },
  startAt: number,
) {
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freq, startAt);
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), startAt + opts.duration);
  }
  vol.gain.setValueAtTime(0.001, startAt);
  vol.gain.linearRampToValueAtTime(opts.gain, startAt + Math.min(0.015, opts.duration * 0.25));
  vol.gain.exponentialRampToValueAtTime(0.0008, startAt + opts.duration);
  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + opts.duration + 0.025);
}

// ---------------------------------------------------------------------------
// Chill & Atmospheric Multi-Track Playlist Synthesizer (Zero-Overlap Engine)
// ---------------------------------------------------------------------------
function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

type NodeTracker = (node: AudioScheduledSourceNode) => void;

function regNode(track: NodeTracker | undefined, node: AudioScheduledSourceNode) {
  if (track) track(node);
}

/** Warm Rhodes / felt electric piano voice */
function voiceRhodes(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  track?: NodeTracker,
) {
  const f = mtof(midi);
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const env = ctx.createGain();
  const harmonicGain = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(f, t);

  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(f * 2, t);
  harmonicGain.gain.setValueAtTime(0.19, t);
  harmonicGain.gain.exponentialRampToValueAtTime(0.015, t + Math.min(0.45, dur * 0.5));

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.042);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.55), t + dur * 0.45);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc1.connect(env);
  osc2.connect(harmonicGain);
  harmonicGain.connect(env);
  env.connect(dest);

  regNode(track, osc1);
  regNode(track, osc2);
  osc1.start(t);
  osc2.start(t);
  osc1.stop(t + dur + 0.05);
  osc2.stop(t + dur + 0.05);
}

/** Delicate C418-inspired felt piano voice (soft bloom + warm upper resonance) */
function voiceFeltPiano(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  track?: NodeTracker,
) {
  const f = mtof(midi);
  const osc = ctx.createOscillator();
  const over = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const overGain = ctx.createGain();
  const env = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(f, t);

  over.type = 'sine';
  over.frequency.setValueAtTime(f * 2, t);
  overGain.gain.setValueAtTime(0.24, t);
  overGain.gain.exponentialRampToValueAtTime(0.01, t + Math.min(0.9, dur * 0.55));

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1450, t);
  lp.frequency.exponentialRampToValueAtTime(520, t + dur);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.032);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.42), t + dur * 0.38);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(lp);
  over.connect(overGain);
  overGain.connect(lp);
  lp.connect(env);
  env.connect(dest);

  regNode(track, osc);
  regNode(track, over);
  osc.start(t);
  over.start(t);
  osc.stop(t + dur + 0.06);
  over.stop(t + dur + 0.06);
}

/** Boutique deep-house electric chord stab / pad (clothing-store chic) */
function voiceBoutiqueChord(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  cutoffHz = 1280,
  track?: NodeTracker,
) {
  const f = mtof(midi);
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  oscA.type = 'sawtooth';
  oscA.frequency.setValueAtTime(f, t);
  oscA.detune.setValueAtTime(-6, t);

  oscB.type = 'triangle';
  oscB.frequency.setValueAtTime(f, t);
  oscB.detune.setValueAtTime(6, t);

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(cutoffHz * 1.45, t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(360, cutoffHz * 0.65), t + dur);
  lp.Q.setValueAtTime(1.1, t);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.024);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.48), t + dur * 0.52);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  oscA.connect(lp);
  oscB.connect(lp);
  lp.connect(env);
  env.connect(dest);

  regNode(track, oscA);
  regNode(track, oscB);
  oscA.start(t);
  oscB.start(t);
  oscA.stop(t + dur + 0.05);
  oscB.stop(t + dur + 0.05);
}

/** Warm cathedral pipe-organ / floating string pad voice */
function voiceOrganPad(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  track?: NodeTracker,
) {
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

  regNode(track, oscA);
  regNode(track, oscB);
  oscA.start(t);
  oscB.start(t);
  oscA.stop(t + dur + 0.06);
  oscB.stop(t + dur + 0.06);
}

/** Macabre deep-sea abyssal lowpass drone */
function voiceDarkDrone(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  track?: NodeTracker,
) {
  const f = mtof(midi);
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  oscA.type = 'sawtooth';
  oscA.frequency.setValueAtTime(f, t);
  oscA.detune.setValueAtTime(-9, t);
  oscA.detune.linearRampToValueAtTime(7, t + dur);

  oscB.type = 'sine';
  oscB.frequency.setValueAtTime(f * 0.5, t);

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(310, t);
  lp.frequency.linearRampToValueAtTime(520, t + dur * 0.5);
  lp.frequency.linearRampToValueAtTime(240, t + dur);
  lp.Q.setValueAtTime(2.6, t);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + Math.min(0.85, dur * 0.35));
  env.gain.setValueAtTime(gain * 0.88, t + dur * 0.72);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  oscA.connect(lp);
  oscB.connect(lp);
  lp.connect(env);
  env.connect(dest);

  regNode(track, oscA);
  regNode(track, oscB);
  oscA.start(t);
  oscB.start(t);
  oscA.stop(t + dur + 0.06);
  oscB.stop(t + dur + 0.06);
}

/** Delicate celesta / bell / nylon / marimba pluck */
function voicePluckBell(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  bright = false,
  track?: NodeTracker,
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
  overGain.gain.setValueAtTime(bright ? 0.22 : 0.085, t);
  overGain.gain.exponentialRampToValueAtTime(0.005, t + Math.min(0.35, dur * 0.7));

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.014);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(env);
  over.connect(overGain);
  overGain.connect(env);
  env.connect(dest);

  regNode(track, osc);
  regNode(track, over);
  osc.start(t);
  over.start(t);
  osc.stop(t + dur + 0.04);
  over.stop(t + dur + 0.04);
}

/** Acoustic lute / surf / stalking guitar pluck */
function voiceGuitarPluck(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  cutoffHz = 1650,
  track?: NodeTracker,
) {
  const f = mtof(midi);
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(f, t);
  sub.type = 'sawtooth';
  sub.frequency.setValueAtTime(f, t);

  const subMix = ctx.createGain();
  subMix.gain.setValueAtTime(0.28, t);

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(cutoffHz, t);
  lp.frequency.exponentialRampToValueAtTime(420, t + Math.min(dur, 0.55));
  lp.Q.setValueAtTime(1.2, t);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.012);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.38), t + dur * 0.35);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(lp);
  sub.connect(subMix);
  subMix.connect(lp);
  lp.connect(env);
  env.connect(dest);

  regNode(track, osc);
  regNode(track, sub);
  osc.start(t);
  sub.start(t);
  osc.stop(t + dur + 0.04);
  sub.stop(t + dur + 0.04);
}

/** Warm horn / cello swell for hunting trail & dramatic ambience */
function voiceHornSwell(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  track?: NodeTracker,
) {
  const f = mtof(midi);
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f, t);

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(340, t);
  lp.frequency.linearRampToValueAtTime(760, t + dur * 0.45);
  lp.frequency.linearRampToValueAtTime(320, t + dur);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + dur * 0.32);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(lp);
  lp.connect(env);
  env.connect(dest);

  regNode(track, osc);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Round warm upright/acoustic or deep-house bass pulse */
function voiceWarmBass(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  cutoffHz = 300,
  track?: NodeTracker,
) {
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(mtof(midi), t);

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(cutoffHz, t);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.032);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(lp);
  lp.connect(env);
  env.connect(dest);

  regNode(track, osc);
  osc.start(t);
  osc.stop(t + dur + 0.04);
}

/** Subtle brushed / hi-hat lo-fi percussion tick */
function voiceSoftBrush(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  gain: number,
  freq = 2400,
  dur = 0.085,
  track?: NodeTracker,
) {
  const src = ctx.createBufferSource();
  src.buffer = getSoftNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(freq, t);
  bp.Q.setValueAtTime(1.5, t);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  src.connect(bp);
  bp.connect(env);
  env.connect(dest);
  regNode(track, src);
  src.start(t);
  src.stop(t + dur + 0.02);
}

/** Soft low kick / woodland frame-drum pulse */
function voiceSoftKick(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  gain: number,
  startHz = 112,
  endHz = 42,
  track?: NodeTracker,
) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startHz, t);
  osc.frequency.exponentialRampToValueAtTime(endHz, t + 0.11);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  osc.connect(env);
  env.connect(dest);
  regNode(track, osc);
  osc.start(t);
  osc.stop(t + 0.21);
}

// ---------------------------------------------------------------------------
// Multi-Section Playlist Progressions (16+ bars per playlist so never dull)
// ---------------------------------------------------------------------------
interface SimpleBar {
  bass: number;
  chord: number[];
  melody: (number | null)[];
  altMelody?: (number | null)[];
}

// 1) "Brisa de Alcalá" — Pueblo / Casco Histórico / Plaza Alta (2 tracks x 8 bars = 16 bars)
const MAP_BARS: SimpleBar[] = [
  // Track A: Paseo Soleado
  { bass: 41, chord: [53, 57, 60, 64], melody: [69, null, 72, 76, null, 74, 72, null] },
  { bass: 40, chord: [52, 55, 59, 62], melody: [71, null, 74, null, 67, 71, null, 69] },
  { bass: 38, chord: [50, 53, 57, 60, 64], melody: [69, 72, null, 76, 74, null, 72, null] },
  { bass: 36, chord: [48, 55, 59, 64], melody: [71, null, 67, 72, null, 64, 67, null] },
  { bass: 45, chord: [57, 60, 64, 67], melody: [72, null, 76, 79, null, 76, 72, null] },
  { bass: 41, chord: [53, 57, 60, 64], melody: [74, null, 72, 69, null, 72, null, 67] },
  { bass: 38, chord: [50, 53, 57, 60], melody: [69, 72, null, 74, null, 72, 69, null] },
  { bass: 43, chord: [55, 59, 62, 64], melody: [67, null, 71, 74, null, 72, 71, null] },
  // Track B: Mirador al Atardecer
  { bass: 36, chord: [52, 55, 59, 62], melody: [72, null, 76, null, 79, 76, 74, null] },
  { bass: 45, chord: [55, 60, 64, 69], melody: [76, null, 72, 74, null, 69, 72, null] },
  { bass: 41, chord: [53, 57, 60, 67], melody: [69, null, 74, 72, null, 69, 67, null] },
  { bass: 43, chord: [55, 59, 62, 69], melody: [71, 74, null, 76, null, 74, 71, null] },
  { bass: 40, chord: [52, 57, 59, 64], melody: [74, null, 71, 67, null, 69, 71, null] },
  { bass: 45, chord: [57, 60, 64, 67], melody: [72, 76, null, 79, 76, null, 74, null] },
  { bass: 38, chord: [50, 55, 57, 60], melody: [69, null, 72, 74, null, 76, 72, null] },
  { bass: 43, chord: [55, 59, 62, 67], melody: [71, null, 74, null, 79, null, 74, null] },
];

// 2) "Sendero del Alcornocal" — Zona Natural / Pinar (G Major / E Minor pastoral, 16 bars)
const NATURE_BARS: SimpleBar[] = [
  { bass: 43, chord: [55, 59, 62, 66], melody: [71, null, 74, null, 78, 74, null, 71] },
  { bass: 40, chord: [52, 55, 59, 62], melody: [71, 74, null, 76, null, 74, 71, null] },
  { bass: 36, chord: [48, 55, 59, 64], melody: [72, null, 76, null, 79, null, 76, 74] },
  { bass: 38, chord: [50, 57, 62, 66], melody: [74, null, 69, 71, null, 74, null, null] },
  { bass: 47, chord: [59, 62, 66, 69], melody: [74, null, 78, 81, null, 78, 74, null] },
  { bass: 40, chord: [52, 55, 59, 66], melody: [76, null, 74, 71, null, 67, 71, null] },
  { bass: 45, chord: [57, 60, 64, 67], melody: [72, null, 76, null, 74, 72, 69, null] },
  { bass: 38, chord: [50, 55, 57, 62], melody: [69, null, 71, 74, null, 72, 69, null] },
  // B Section: Río y Sombra
  { bass: 40, chord: [55, 59, 62, 66], melody: [79, null, 76, 74, null, 71, null, 69] },
  { bass: 36, chord: [52, 55, 59, 62], melody: [71, null, 74, 76, null, 74, 72, null] },
  { bass: 45, chord: [57, 60, 64, 69], melody: [76, 74, null, 72, null, 69, 71, null] },
  { bass: 38, chord: [50, 54, 57, 62], melody: [74, null, 78, null, 76, 74, null, null] },
  { bass: 43, chord: [55, 59, 62, 66], melody: [78, null, 76, 74, null, 71, 74, null] },
  { bass: 36, chord: [48, 55, 59, 64], melody: [76, null, 79, null, 76, 74, 72, null] },
  { bass: 45, chord: [57, 60, 64, 67], melody: [72, 74, null, 76, null, 74, 71, null] },
  { bass: 38, chord: [50, 55, 57, 62], melody: [69, null, 74, null, 71, null, 67, null] },
];

// 3) "Horizonte del Sur" — Costa, Playa y Alta Mar Chill (Balearic Sunset, 16 bars)
const BEACH_BARS: SimpleBar[] = [
  { bass: 36, chord: [52, 55, 59, 62], melody: [72, null, 76, 79, null, 76, 74, null] },
  { bass: 45, chord: [55, 60, 64, 67], melody: [72, 74, null, 76, null, 72, null, 69] },
  { bass: 41, chord: [53, 57, 60, 64], melody: [69, null, 72, 76, null, 74, 72, null] },
  { bass: 43, chord: [55, 59, 62, 64], melody: [71, null, 74, null, 72, 71, 67, null] },
  { bass: 38, chord: [50, 53, 57, 60], melody: [69, 72, null, 74, 76, null, 72, null] },
  { bass: 43, chord: [55, 59, 62, 69], melody: [74, null, 79, 76, null, 74, 71, null] },
  { bass: 40, chord: [52, 55, 59, 62], melody: [71, null, 74, 76, null, 71, null, 67] },
  { bass: 45, chord: [55, 60, 64, 67], melody: [69, null, 72, null, 76, null, 74, null] },
  // B Section
  { bass: 41, chord: [53, 57, 60, 67], melody: [76, null, 74, 72, null, 76, 79, null] },
  { bass: 43, chord: [55, 59, 62, 67], melody: [79, 76, null, 74, null, 71, 74, null] },
  { bass: 40, chord: [52, 55, 59, 64], melody: [76, null, 74, 71, null, 67, 71, null] },
  { bass: 45, chord: [57, 60, 64, 69], melody: [72, null, 76, null, 79, 76, 72, null] },
  { bass: 38, chord: [50, 53, 57, 64], melody: [74, null, 72, 69, null, 72, 74, null] },
  { bass: 43, chord: [55, 59, 62, 64], melody: [76, 74, null, 71, null, 74, 72, null] },
  { bass: 41, chord: [53, 57, 60, 64], melody: [72, null, 76, 74, null, 72, 69, null] },
  { bass: 43, chord: [55, 59, 62, 67], melody: [71, null, 74, null, 79, null, 76, null] },
];

// 3b) "Atardecer en el Cortijo" — Slow, chill acoustic ranchera de campo in G Major (16 bars)
interface RanchBar {
  bass: number;
  bassAlt: number;
  chord: number[];
  /** 6 slow eighth-note slots in 3/4 time: [1, 1&, 2, 2&, 3, 3&] with lots of breathing room */
  melody: (number | null)[];
  harmony: (number | null)[];
}

const RANCH_BARS: RanchBar[] = [
  // A Section: Mañana tranquila en el establo
  { bass: 43, bassAlt: 38, chord: [55, 59, 62], melody: [71, null, null, 74, null, null], harmony: [67, null, null, 71, null, null] },
  { bass: 43, bassAlt: 38, chord: [55, 59, 62], melody: [null, null, 76, null, 74, null], harmony: [null, null, 72, null, 71, null] },
  { bass: 38, bassAlt: 45, chord: [54, 57, 60], melody: [72, null, null, 74, null, null], harmony: [69, null, null, 71, null, null] },
  { bass: 38, bassAlt: 45, chord: [54, 57, 60], melody: [76, null, null, null, 72, null], harmony: [72, null, null, null, 69, null] },
  { bass: 43, bassAlt: 38, chord: [55, 59, 62], melody: [74, null, null, 71, null, null], harmony: [71, null, null, 67, null, null] },
  { bass: 43, bassAlt: 41, chord: [55, 59, 65], melody: [71, null, 74, null, null, null], harmony: [67, null, 71, null, null, null] },
  { bass: 36, bassAlt: 43, chord: [55, 60, 64], melody: [76, null, null, 74, null, null], harmony: [72, null, null, 71, null, null] },
  { bass: 38, bassAlt: 43, chord: [54, 57, 62], melody: [74, null, null, null, 71, null], harmony: [71, null, null, null, 67, null] },
  // B Section: Brisa lenta por las parcelas
  { bass: 36, bassAlt: 43, chord: [55, 60, 64], melody: [76, null, null, 79, null, null], harmony: [72, null, null, 76, null, null] },
  { bass: 43, bassAlt: 38, chord: [55, 59, 62], melody: [74, null, null, null, 71, null], harmony: [71, null, null, null, 67, null] },
  { bass: 38, bassAlt: 45, chord: [54, 57, 60], melody: [78, null, null, 76, null, 72], harmony: [74, null, null, 72, null, 69] },
  { bass: 43, bassAlt: 38, chord: [55, 59, 62], melody: [74, null, null, null, null, null], harmony: [71, null, null, null, null, null] },
  { bass: 40, bassAlt: 47, chord: [55, 59, 64], melody: [76, null, null, 74, null, null], harmony: [72, null, null, 71, null, null] },
  { bass: 45, bassAlt: 40, chord: [57, 60, 64], melody: [72, null, 74, null, null, null], harmony: [69, null, 71, null, null, null] },
  { bass: 38, bassAlt: 45, chord: [54, 57, 60], melody: [74, null, null, 72, null, null], harmony: [71, null, null, 69, null, null] },
  { bass: 43, bassAlt: 38, chord: [55, 59, 62], melody: [71, null, null, null, null, null], harmony: [67, null, null, null, null, null] },
];

/** Soft, mellow countryside bandoneón / warm harmonica whisper with gentle vibrato */
function voiceRanchReed(
  ctx: AudioContext,
  dest: AudioNode,
  midi: number,
  t: number,
  dur: number,
  gain: number,
  track?: NodeTracker,
) {
  const f = mtof(midi);
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  oscA.type = 'triangle';
  oscB.type = 'sine';
  oscA.frequency.setValueAtTime(f, t);
  oscB.frequency.setValueAtTime(f, t);
  oscA.detune.setValueAtTime(-3, t);
  oscB.detune.setValueAtTime(3, t);

  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(4.2, t);
  lfoGain.gain.setValueAtTime(1.4, t);
  lfo.connect(lfoGain);
  lfoGain.connect(oscA.frequency);
  lfoGain.connect(oscB.frequency);

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(760, t);
  lp.frequency.linearRampToValueAtTime(520, t + Math.max(0.2, dur));
  lp.Q.setValueAtTime(0.7, t);

  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(gain, t + Math.min(0.11, dur * 0.25));
  env.gain.setValueAtTime(gain * 0.72, t + dur * 0.52);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  oscA.connect(lp);
  oscB.connect(lp);
  lp.connect(env);
  env.connect(dest);

  regNode(track, oscA);
  regNode(track, oscB);
  regNode(track, lfo);
  oscA.start(t);
  oscB.start(t);
  lfo.start(t);
  oscA.stop(t + dur + 0.06);
  oscB.stop(t + dur + 0.06);
  lfo.stop(t + dur + 0.06);
}

// 4) "Claustro y Campanas" — Iglesias (12 bars modal sacro)
const CHURCH_BARS: { bass: number; chord: number[]; bells: (number | null)[] }[] = [
  { bass: 38, chord: [50, 57, 64, 65], bells: [77, null, 81, null, null, 76, null, null] },
  { bass: 46, chord: [53, 58, 62, 69], bells: [74, null, null, 77, null, null, 81, null] },
  { bass: 41, chord: [53, 60, 64, 69], bells: [81, null, 79, null, 76, null, null, null] },
  { bass: 36, chord: [48, 55, 62, 64], bells: [74, null, null, 76, null, 79, null, null] },
  { bass: 43, chord: [55, 58, 62, 65], bells: [77, null, 74, null, null, 70, null, null] },
  { bass: 38, chord: [50, 57, 62, 65], bells: [74, null, null, 77, null, 81, null, null] },
  { bass: 45, chord: [52, 57, 64, 67], bells: [79, null, 76, null, 72, null, null, null] },
  { bass: 38, chord: [50, 57, 64, 69], bells: [74, null, null, null, 81, null, null, null] },
  { bass: 41, chord: [53, 57, 60, 64], bells: [77, null, 81, null, 84, null, 81, null] },
  { bass: 43, chord: [55, 58, 62, 67], bells: [79, null, 77, null, 74, null, null, null] },
  { bass: 45, chord: [52, 57, 61, 64], bells: [76, null, null, 79, null, 77, null, null] },
  { bass: 38, chord: [50, 57, 62, 69], bells: [74, null, null, null, 81, null, 74, null] },
];

// 5) "Boutique & Pasarela" — Mercadona (Típica tienda de ropa: Nu-Disco / Deep House Chill en F#m9, 16 bars)
const MERCADONA_BARS: { bass: number[]; chord: number[]; hook: (number | null)[] }[] = [
  // Track A: Probadores Chic (F#m9 -> Bm9 -> Emaj9 -> C#m7)
  { bass: [42, 42, 54, 42], chord: [54, 57, 61, 64, 68], hook: [76, null, 73, null, null, 76, 78, null] },
  { bass: [35, 35, 47, 35], chord: [54, 57, 61, 62, 66], hook: [null, 74, null, 73, 71, null, 73, null] },
  { bass: [40, 40, 52, 40], chord: [52, 56, 59, 63, 66], hook: [75, null, 71, null, 76, null, 75, null] },
  { bass: [37, 37, 49, 44], chord: [52, 56, 59, 64], hook: [73, null, 71, 68, null, 71, null, 73] },
  { bass: [38, 38, 50, 38], chord: [54, 57, 61, 64], hook: [76, null, 78, null, 81, null, 76, null] },
  { bass: [37, 37, 49, 37], chord: [53, 56, 59, 64], hook: [75, null, 73, 71, null, 68, 71, null] },
  { bass: [42, 42, 54, 49], chord: [54, 57, 61, 64, 68], hook: [73, null, 76, null, 78, 76, 73, null] },
  { bass: [47, 47, 54, 49], chord: [54, 57, 59, 64], hook: [71, null, 73, 76, null, 78, null, 76] },
  // Track B: Escaparate Nocturno (Amaj9 -> G#m7 -> F#m11 -> B13)
  { bass: [45, 45, 57, 45], chord: [56, 59, 61, 64, 68], hook: [80, null, 76, null, 73, null, 76, 80] },
  { bass: [44, 44, 56, 44], chord: [56, 59, 63, 66], hook: [78, null, 75, null, 71, null, 75, null] },
  { bass: [42, 42, 54, 42], chord: [54, 57, 59, 64], hook: [73, null, 76, 78, null, 76, 73, null] },
  { bass: [35, 35, 47, 37], chord: [54, 57, 59, 63], hook: [71, 75, null, 78, null, 75, 71, null] },
  { bass: [38, 38, 50, 38], chord: [54, 57, 61, 64, 69], hook: [81, null, 78, null, 76, 73, null, 76] },
  { bass: [40, 40, 52, 40], chord: [56, 59, 63, 66], hook: [78, null, 75, null, 71, 75, 78, null] },
  { bass: [37, 37, 49, 44], chord: [52, 56, 59, 64], hook: [76, null, 73, null, 71, null, 68, null] },
  { bass: [42, 42, 54, 47], chord: [54, 57, 61, 68], hook: [73, null, 76, null, 80, null, 76, null] },
];

// 6) "Fosa Abisal" — Submarino Abisal (Macabro, abismal, disonancias sutiles y sonar frío, 16 bars)
const SUBMARINE_BARS: { drone: number; cluster: number[]; chime: (number | null)[]; pingStep: number | null }[] = [
  { drone: 36, cluster: [48, 51, 59], chime: [72, null, null, 79, null, null, 78, null], pingStep: 1 }, // Cm(maj7)
  { drone: 37, cluster: [49, 53, 55], chime: [null, 73, null, null, 79, null, null, 72], pingStep: null }, // Db(b5)
  { drone: 36, cluster: [48, 51, 54], chime: [75, null, 78, null, null, 72, null, null], pingStep: 5 }, // Cm dim5
  { drone: 31, cluster: [43, 49, 56], chime: [null, null, 74, null, 73, null, null, 67], pingStep: null }, // G tritone
  { drone: 32, cluster: [44, 48, 55], chime: [72, null, null, 75, null, null, 79, null], pingStep: 2 }, // Abmaj7
  { drone: 38, cluster: [50, 53, 60], chime: [null, 77, null, null, 75, null, 72, null], pingStep: null }, // D half-dim
  { drone: 31, cluster: [43, 47, 56], chime: [79, null, null, 74, null, 73, null, null], pingStep: 4 }, // G7b9
  { drone: 36, cluster: [48, 55, 62], chime: [null, null, 72, null, null, null, 78, null], pingStep: null },
  // B Section: Presión Extrema
  { drone: 34, cluster: [46, 51, 57], chime: [74, null, 81, null, null, 75, null, null], pingStep: 3 },
  { drone: 35, cluster: [47, 50, 59], chime: [null, 77, null, 74, null, null, 71, null], pingStep: null },
  { drone: 36, cluster: [48, 54, 59], chime: [78, null, null, 75, null, 72, null, null], pingStep: 6 },
  { drone: 37, cluster: [49, 52, 58], chime: [null, null, 76, null, 73, null, null, 70], pingStep: null },
  { drone: 32, cluster: [44, 51, 56], chime: [75, null, 79, null, null, 74, null, null], pingStep: 1 },
  { drone: 31, cluster: [43, 49, 53], chime: [null, 73, null, null, 72, null, 67, null], pingStep: null },
  { drone: 30, cluster: [42, 48, 54], chime: [78, null, null, 72, null, null, 66, null], pingStep: 5 },
  { drone: 36, cluster: [48, 51, 58], chime: [null, 72, null, null, 78, null, null, null], pingStep: null },
];

// 7) "Cueva de Cuarzo" — Mina de la Sierra (Inspirada en Minecraft C418: Piano fieltro lento, pausas contemplativas, 16 bars)
const MINE_BARS: { pad: number[]; piano: (number | null)[]; shimmer: number | null }[] = [
  // Track A: Luz de Antorcha (A Maj9 / F#m9)
  { pad: [45, 52, 61], piano: [69, null, 73, null, 76, null, null, null], shimmer: 85 },
  { pad: [40, 52, 59], piano: [71, null, null, 76, null, 73, null, null], shimmer: null },
  { pad: [42, 54, 61], piano: [73, null, 69, null, null, 76, null, 81], shimmer: 88 },
  { pad: [38, 50, 57], piano: [78, null, null, 74, null, 73, null, null], shimmer: null },
  { pad: [45, 56, 64], piano: [76, null, 73, null, 69, null, null, null], shimmer: 88 },
  { pad: [37, 49, 56], piano: [null, 71, null, 73, null, 76, null, null], shimmer: null },
  { pad: [38, 50, 57], piano: [74, null, null, 73, null, 69, null, null], shimmer: 81 },
  { pad: [40, 52, 59], piano: [71, null, null, null, null, null, 76, null], shimmer: null },
  // Track B: Vetilla de Diamante
  { pad: [42, 54, 64], piano: [81, null, 78, null, 76, null, null, null], shimmer: 93 },
  { pad: [38, 50, 59], piano: [74, null, null, 76, null, 78, null, null], shimmer: null },
  { pad: [45, 57, 64], piano: [76, null, 73, null, 71, null, 69, null], shimmer: 85 },
  { pad: [40, 52, 59], piano: [71, null, null, 73, null, null, null, null], shimmer: null },
  { pad: [35, 47, 57], piano: [74, null, 73, null, 69, null, 71, null], shimmer: 88 },
  { pad: [40, 52, 59], piano: [76, null, null, 74, null, 73, null, null], shimmer: null },
  { pad: [38, 50, 57], piano: [69, null, 73, null, 76, null, 81, null], shimmer: 90 },
  { pad: [45, 52, 61], piano: [76, null, null, null, 73, null, null, null], shimmer: null },
];

// 8) "Feria de Alcalá" — Parque de Atracciones (Alegre, divertida, saltarina, 16 bars)
const FAIRGROUND_BARS: { bass: number[]; chord: number[]; lead: (number | null)[] }[] = [
  { bass: [48, 55, 52, 55], chord: [60, 64, 67], lead: [72, 76, 79, null, 76, 79, 84, null] },
  { bass: [43, 50, 47, 50], chord: [59, 62, 67], lead: [79, 77, 74, null, 71, 74, 79, null] },
  { bass: [45, 52, 48, 52], chord: [57, 60, 64], lead: [76, 72, 76, 79, null, 76, 74, null] },
  { bass: [41, 48, 45, 48], chord: [57, 60, 65], lead: [72, 74, 76, 77, 79, null, 74, null] },
  { bass: [48, 55, 52, 55], chord: [60, 64, 67], lead: [84, 81, 79, 76, 79, null, 76, null] },
  { bass: [41, 48, 45, 48], chord: [57, 60, 65], lead: [77, 76, 74, 72, 74, 77, 81, null] },
  { bass: [38, 45, 41, 45], chord: [57, 60, 62], lead: [79, 77, 76, 74, 72, 74, 76, null] },
  { bass: [43, 47, 50, 55], chord: [59, 62, 67], lead: [74, null, 79, 77, 74, 71, 74, null] },
  // B Section: Noria y Tiovivo
  { bass: [41, 48, 45, 53], chord: [57, 60, 65], lead: [81, null, 79, 77, 76, 77, 81, null] },
  { bass: [43, 50, 47, 55], chord: [59, 62, 67], lead: [79, null, 77, 74, 71, 74, 79, null] },
  { bass: [40, 47, 43, 52], chord: [55, 59, 64], lead: [76, 79, 83, null, 79, 76, 74, null] },
  { bass: [45, 52, 48, 57], chord: [57, 60, 64], lead: [72, 76, 81, null, 79, 76, 72, null] },
  { bass: [38, 45, 41, 50], chord: [53, 57, 62], lead: [74, 77, 81, 79, 77, 74, 72, null] },
  { bass: [43, 50, 47, 55], chord: [59, 62, 67], lead: [74, 76, 79, 83, 81, 79, 74, null] },
  { bass: [48, 55, 52, 55], chord: [60, 64, 69], lead: [76, 79, 84, null, 81, 79, 76, null] },
  { bass: [43, 50, 48, 55], chord: [59, 62, 67], lead: [79, null, 74, null, 84, null, 79, null] },
];

// 9) "Rastro en el Pinar" — Caza en el Pinar (Soundtrack de acecho/cacería D dórico / Am, 16 bars)
const HUNTING_BARS: { bass: number; ostinato: number[]; horn: number | null; accent: (number | null)[] }[] = [
  { bass: 38, ostinato: [50, 57, 62, 57, 53, 57, 60, 57], horn: 62, accent: [null, null, 69, null, null, 72, null, null] },
  { bass: 38, ostinato: [50, 57, 62, 57, 55, 57, 62, 57], horn: null, accent: [74, null, null, 72, null, null, 69, null] },
  { bass: 34, ostinato: [46, 53, 58, 53, 50, 53, 57, 53], horn: 58, accent: [null, 69, null, null, 70, null, null, 69] },
  { bass: 36, ostinato: [48, 55, 60, 55, 52, 55, 58, 55], horn: 60, accent: [67, null, null, 72, null, null, 70, null] },
  { bass: 38, ostinato: [50, 57, 62, 57, 53, 57, 64, 57], horn: 65, accent: [null, null, 74, null, 76, null, 74, null] },
  { bass: 33, ostinato: [45, 52, 57, 52, 48, 52, 55, 52], horn: 64, accent: [72, null, null, 69, null, 67, null, null] },
  { bass: 34, ostinato: [46, 53, 58, 53, 50, 53, 58, 53], horn: null, accent: [null, 70, null, 74, null, null, 69, null] },
  { bass: 33, ostinato: [45, 52, 57, 52, 49, 52, 57, 52], horn: 61, accent: [69, null, null, null, 73, null, null, null] },
  // B Section: El Acecho entre Pinos
  { bass: 38, ostinato: [50, 53, 57, 62, 57, 53, 50, 57], horn: 69, accent: [77, null, null, 74, null, null, 72, null] },
  { bass: 36, ostinato: [48, 55, 60, 64, 60, 55, 52, 55], horn: null, accent: [76, null, 72, null, 74, null, null, null] },
  { bass: 34, ostinato: [46, 50, 58, 62, 58, 53, 50, 53], horn: 65, accent: [null, 74, null, 77, null, null, 74, null] },
  { bass: 33, ostinato: [45, 52, 57, 60, 57, 52, 48, 52], horn: 64, accent: [72, null, null, 69, null, 72, null, null] },
  { bass: 31, ostinato: [43, 50, 55, 58, 55, 50, 46, 50], horn: 62, accent: [70, null, 74, null, 77, null, 74, null] },
  { bass: 34, ostinato: [46, 53, 58, 62, 58, 53, 50, 53], horn: null, accent: [null, 70, null, 69, null, 67, null, null] },
  { bass: 33, ostinato: [45, 52, 57, 61, 57, 52, 49, 52], horn: 64, accent: [69, null, 73, null, 76, null, null, null] },
  { bass: 38, ostinato: [50, 57, 62, 65, 62, 57, 53, 50], horn: 62, accent: [74, null, null, null, 69, null, null, null] },
];

// 10) "Orilla del Lago" — Pesca (Serene lakeside harp & droplets in Dmaj7, 16 bars)
const FISHING_BARS: SimpleBar[] = [
  { bass: 38, chord: [54, 57, 61, 66], melody: [74, null, 78, 81, null, 78, null, 73] },
  { bass: 43, chord: [55, 59, 62, 66], melody: [71, null, 74, 78, null, 74, 71, null] },
  { bass: 47, chord: [54, 59, 62, 69], melody: [76, null, 74, null, 71, 74, null, null] },
  { bass: 45, chord: [52, 57, 61, 66], melody: [73, null, 76, null, 78, null, 73, null] },
  { bass: 40, chord: [52, 55, 59, 66], melody: [74, 76, null, 78, null, 74, 71, null] },
  { bass: 45, chord: [55, 57, 61, 64], melody: [73, null, 69, 73, null, 76, null, null] },
  { bass: 38, chord: [50, 57, 61, 64], melody: [74, null, 78, null, 81, null, 78, null] },
  { bass: 43, chord: [55, 59, 62, 66], melody: [74, null, 71, null, 78, null, 74, null] },
  { bass: 42, chord: [54, 57, 61, 64], melody: [81, null, 76, 73, null, 76, null, 74] },
  { bass: 47, chord: [54, 59, 62, 66], melody: [74, null, 78, null, 81, 78, 74, null] },
  { bass: 43, chord: [55, 59, 62, 69], melody: [79, null, 78, 74, null, 71, 74, null] },
  { bass: 45, chord: [52, 57, 61, 64], melody: [73, null, 76, null, 73, 69, null, null] },
  { bass: 40, chord: [52, 55, 59, 62], melody: [71, 74, null, 76, null, 74, 71, null] },
  { bass: 45, chord: [57, 61, 64, 67], melody: [73, null, 76, 81, null, 78, 76, null] },
  { bass: 38, chord: [54, 57, 61, 66], melody: [74, null, 78, null, 81, null, 86, null] },
  { bass: 45, chord: [52, 57, 61, 64], melody: [76, null, 73, null, 74, null, null, null] },
];

// 11) "Rompiente Dorada" — Surf & Regata 3D (Sunny Surf-Rock Groove E -> B -> C#m -> A, 16 bars)
const SURF_BARS: { bass: number[]; chord: number[]; guitar: (number | null)[] }[] = [
  { bass: [40, 40, 47, 40], chord: [56, 59, 64], guitar: [76, 76, 75, 73, 71, null, 76, 75] },
  { bass: [35, 35, 42, 35], chord: [54, 59, 63], guitar: [75, null, 71, 75, 78, null, 75, null] },
  { bass: [37, 37, 44, 37], chord: [56, 61, 64], guitar: [73, 76, 80, null, 78, 76, 73, null] },
  { bass: [33, 33, 40, 35], chord: [52, 57, 61], guitar: [73, 71, 69, null, 71, 73, 76, null] },
  { bass: [40, 40, 47, 40], chord: [56, 59, 64], guitar: [76, 80, 83, null, 80, 78, 76, null] },
  { bass: [35, 35, 42, 47], chord: [54, 59, 63], guitar: [78, 76, 75, 71, 75, null, 78, null] },
  { bass: [33, 33, 40, 33], chord: [52, 57, 61], guitar: [76, null, 73, 76, 81, null, 76, null] },
  { bass: [35, 35, 42, 47], chord: [54, 59, 63], guitar: [75, 78, 83, null, 78, 75, 71, null] },
  // B Section: Cresta de la Ola
  { bass: [37, 37, 44, 37], chord: [56, 61, 64], guitar: [80, null, 78, 76, 73, null, 76, 80] },
  { bass: [32, 32, 39, 32], chord: [56, 59, 63], guitar: [78, null, 75, 71, 75, null, 78, null] },
  { bass: [33, 33, 40, 33], chord: [57, 61, 64], guitar: [76, 78, 81, null, 80, 76, 73, null] },
  { bass: [35, 35, 42, 35], chord: [54, 59, 63], guitar: [75, null, 78, 83, null, 78, 75, null] },
  { bass: [40, 40, 47, 44], chord: [56, 59, 64], guitar: [83, 80, 76, null, 75, 76, 80, null] },
  { bass: [33, 33, 40, 33], chord: [52, 57, 61], guitar: [81, null, 76, 73, 76, 81, null, null] },
  { bass: [35, 35, 42, 35], chord: [54, 59, 63], guitar: [78, 75, 71, 75, 78, null, 83, null] },
  { bass: [40, 40, 47, 40], chord: [56, 59, 64], guitar: [76, null, 80, null, 83, null, 76, null] },
];

// 12) "Asfalto Nocturno" — Autovía A-375 (Smooth Night-Drive Synthwave Am->F->C->G, 16 bars)
const HIGHWAY_BARS: { bass: number[]; pad: number[]; arp: number[] }[] = [
  { bass: [33, 33, 45, 33], pad: [57, 60, 64], arp: [69, 72, 76, 72, 69, 72, 76, 79] },
  { bass: [29, 29, 41, 29], pad: [53, 57, 60], arp: [69, 72, 77, 72, 69, 72, 77, 76] },
  { bass: [36, 36, 48, 36], pad: [55, 60, 64], arp: [67, 72, 76, 72, 67, 72, 76, 79] },
  { bass: [31, 31, 43, 31], pad: [55, 59, 62], arp: [67, 71, 74, 71, 67, 71, 74, 79] },
  { bass: [33, 33, 45, 33], pad: [57, 60, 64, 67], arp: [69, 72, 76, 79, 76, 72, 69, 76] },
  { bass: [38, 38, 50, 38], pad: [53, 57, 62], arp: [69, 74, 77, 74, 69, 74, 77, 81] },
  { bass: [29, 29, 41, 29], pad: [53, 57, 60, 64], arp: [69, 72, 76, 72, 69, 72, 77, 76] },
  { bass: [28, 28, 40, 31], pad: [52, 56, 59], arp: [68, 71, 76, 71, 68, 71, 76, 79] },
  { bass: [33, 45, 33, 45], pad: [57, 60, 64], arp: [76, 72, 69, 72, 79, 76, 72, 69] },
  { bass: [29, 41, 29, 41], pad: [53, 57, 60], arp: [77, 72, 69, 72, 81, 77, 72, 69] },
  { bass: [31, 43, 31, 43], pad: [55, 59, 62], arp: [74, 71, 67, 71, 79, 74, 71, 67] },
  { bass: [36, 48, 35, 47], pad: [55, 60, 64], arp: [76, 72, 67, 72, 79, 74, 71, 67] },
  { bass: [38, 50, 38, 50], pad: [53, 57, 62], arp: [77, 74, 69, 74, 81, 77, 74, 69] },
  { bass: [36, 48, 36, 48], pad: [52, 55, 60], arp: [76, 72, 67, 72, 79, 76, 72, 67] },
  { bass: [29, 41, 29, 41], pad: [53, 57, 60], arp: [72, 69, 65, 69, 76, 72, 69, 65] },
  { bass: [28, 40, 28, 40], pad: [52, 56, 59], arp: [71, 68, 64, 68, 76, 71, 68, 64] },
];

// 13) "Mundos Saltarines" — Platformer Adventure (Bright cheerful bounce in G/C, 16 bars)
const PLATFORMER_BARS: { bass: number[]; chord: number[]; lead: (number | null)[] }[] = [
  { bass: [43, 50, 47, 50], chord: [55, 59, 62], lead: [74, null, 79, 78, 74, null, 71, 74] },
  { bass: [40, 47, 43, 47], chord: [52, 55, 59], lead: [76, null, 74, 71, 72, null, 74, null] },
  { bass: [36, 43, 40, 43], chord: [55, 60, 64], lead: [72, 76, 79, null, 76, 74, 72, null] },
  { bass: [38, 45, 42, 45], chord: [54, 57, 62], lead: [74, null, 78, 81, null, 78, 74, null] },
  { bass: [43, 50, 47, 50], chord: [55, 59, 62], lead: [79, 78, 74, 71, 74, null, 79, null] },
  { bass: [36, 43, 40, 43], chord: [55, 60, 64], lead: [84, null, 81, 79, 76, null, 74, 72] },
  { bass: [45, 52, 48, 52], chord: [57, 60, 64], lead: [72, 76, 81, null, 79, 76, 74, null] },
  { bass: [38, 45, 42, 45], chord: [54, 57, 62], lead: [74, null, 78, 74, 81, null, 78, null] },
  // B Section
  { bass: [40, 47, 43, 47], chord: [55, 59, 64], lead: [76, 79, 83, null, 79, 76, 74, null] },
  { bass: [47, 54, 50, 54], chord: [59, 62, 66], lead: [78, null, 81, 78, 74, null, 78, null] },
  { bass: [36, 43, 40, 43], chord: [55, 60, 64], lead: [76, 79, 84, null, 81, 79, 76, null] },
  { bass: [38, 45, 42, 45], chord: [54, 57, 62], lead: [78, null, 81, null, 86, null, 81, null] },
  { bass: [43, 50, 47, 50], chord: [55, 59, 62], lead: [83, 79, 76, 74, 76, 79, 83, null] },
  { bass: [36, 43, 40, 43], chord: [55, 60, 64], lead: [84, null, 79, 76, 72, null, 76, null] },
  { bass: [38, 45, 42, 45], chord: [54, 57, 62], lead: [74, 78, 81, 78, 74, null, 71, null] },
  { bass: [43, 50, 47, 55], chord: [55, 59, 62], lead: [79, null, 74, null, 79, null, null, null] },
];

// 14) "Escaparate Chic" — Tienda / Concesionario / Inventario / La Coracha (Neo-Soul chill Am9->D13->Gmaj9, 16 bars)
const SHOP_BARS: SimpleBar[] = [
  { bass: 45, chord: [55, 59, 60, 64], melody: [72, null, 76, 79, null, 76, 74, null] },
  { bass: 38, chord: [54, 57, 60, 64], melody: [76, null, 72, null, 74, 72, 69, null] },
  { bass: 43, chord: [54, 59, 62, 66], melody: [71, null, 74, 78, null, 74, null, 71] },
  { bass: 36, chord: [52, 55, 59, 62], melody: [72, 74, null, 76, null, 72, 69, null] },
  { bass: 42, chord: [54, 57, 60, 64], melody: [76, null, 74, 72, null, 69, 72, null] },
  { bass: 47, chord: [54, 57, 60, 63], melody: [71, null, 75, null, 78, null, 75, null] },
  { bass: 40, chord: [52, 55, 59, 62, 66], melody: [74, null, 71, 67, null, 71, 74, null] },
  { bass: 45, chord: [55, 59, 62, 64], melody: [72, null, 76, null, 74, null, 71, null] },
  { bass: 45, chord: [55, 59, 60, 67], melody: [79, null, 76, 74, null, 72, 74, null] },
  { bass: 38, chord: [54, 57, 60, 66], melody: [78, null, 74, null, 76, 72, 69, null] },
  { bass: 43, chord: [55, 59, 62, 66], melody: [74, 78, null, 81, null, 78, 74, null] },
  { bass: 36, chord: [52, 55, 59, 64], melody: [76, null, 72, null, 74, 71, 67, null] },
  { bass: 41, chord: [53, 57, 60, 64], melody: [69, null, 72, 76, null, 74, 72, null] },
  { bass: 40, chord: [52, 55, 59, 62], melody: [71, null, 74, null, 76, null, 74, null] },
  { bass: 38, chord: [50, 55, 57, 60], melody: [72, 74, null, 76, null, 72, 69, null] },
  { bass: 43, chord: [55, 59, 62, 67], melody: [71, null, 74, null, 79, null, 74, null] },
];

// 15) "Club Terciopelo" — Salón de Juegos (Warm Smoked Jazz Chill Fm9->Bb13->Ebmaj9, 12 bars)
const SALON_BARS: SimpleBar[] = [
  { bass: 41, chord: [53, 56, 60, 63, 67], melody: [75, null, 72, null, 77, null, 75, null] },
  { bass: 46, chord: [56, 60, 62, 67], melody: [74, null, null, 77, null, 74, 70, null] },
  { bass: 39, chord: [55, 58, 62, 65], melody: [72, null, 74, 75, null, 79, null, null] },
  { bass: 36, chord: [52, 55, 58, 63], melody: [75, null, 72, null, 70, null, 67, null] },
  { bass: 41, chord: [53, 56, 60, 63], melody: [72, 75, null, 79, null, 77, 75, null] },
  { bass: 46, chord: [56, 60, 62, 65], melody: [74, null, 77, null, 79, null, 74, null] },
  { bass: 39, chord: [55, 58, 62, 67], melody: [79, null, 75, 74, null, 72, 70, null] },
  { bass: 43, chord: [53, 58, 62, 65], melody: [72, null, 75, null, 74, null, 70, null] },
  { bass: 44, chord: [56, 60, 63, 67], melody: [75, null, 79, 82, null, 79, 75, null] },
  { bass: 41, chord: [53, 57, 60, 63], melody: [77, null, 75, 72, null, 69, 72, null] },
  { bass: 46, chord: [56, 60, 62, 67], melody: [74, 77, null, 79, null, 77, 74, null] },
  { bass: 39, chord: [55, 58, 62, 65], melody: [75, null, 72, null, 70, null, 74, null] },
];

// 16) "Sobremesa Chill" — Menús y Zonas Sociales (16 bars Lo-Fi Em9 -> A13 -> Dmaj9 -> Bm7)
const LOUNGE_BARS: SimpleBar[] = [
  { bass: 40, chord: [52, 55, 59, 62, 66], melody: [71, null, 74, null, 78, null, 74, null] },
  { bass: 45, chord: [55, 61, 64, 66], melody: [73, null, null, 76, null, 73, null, 69] },
  { bass: 38, chord: [54, 57, 61, 64], melody: [69, null, 73, 74, null, 78, null, null] },
  { bass: 47, chord: [54, 57, 59, 62], melody: [71, null, 74, null, 69, null, null, 66] },
  { bass: 43, chord: [55, 59, 62, 66, 69], melody: [74, null, 78, null, 81, null, 78, null] },
  { bass: 42, chord: [54, 57, 61, 64], melody: [76, null, 73, null, 69, null, null, null] },
  { bass: 40, chord: [52, 55, 59, 62, 66], melody: [71, null, null, 74, 78, null, 74, null] },
  { bass: 45, chord: [55, 59, 62, 64], melody: [71, null, 73, null, 76, null, 74, null] },
  // B Section
  { bass: 38, chord: [54, 57, 61, 66], melody: [78, null, 74, 73, null, 69, 73, null] },
  { bass: 47, chord: [54, 57, 61, 62], melody: [74, null, 78, null, 81, 78, 74, null] },
  { bass: 40, chord: [52, 55, 59, 66], melody: [76, null, 74, 71, null, 74, 78, null] },
  { bass: 45, chord: [55, 61, 64, 67], melody: [76, null, 73, null, 71, null, 69, null] },
  { bass: 43, chord: [55, 59, 62, 66], melody: [74, 76, null, 78, null, 74, 71, null] },
  { bass: 42, chord: [54, 57, 61, 64], melody: [73, null, 76, null, 73, 69, null, null] },
  { bass: 40, chord: [52, 55, 59, 62], melody: [71, null, 74, 78, null, 76, 74, null] },
  { bass: 45, chord: [55, 59, 62, 64], melody: [73, null, 76, null, 74, null, 71, null] },
];

// 17) "Huida del Ídolo" — Gran Pinar del Sur Temple Run (16 bars D Dorian heroic brass + tribal pulse)
interface TempleBar {
  bass: number;
  chord: number[];
  ostinato: number[];
  brass: (number | null)[];
}

const PINE_TEMPLE_BARS: TempleBar[] = [
  { bass: 38, chord: [50, 57, 62], ostinato: [62, 65, 69, 65, 62, 69, 72, 69], brass: [74, null, null, 77, null, 76, 74, null] },
  { bass: 38, chord: [50, 57, 60], ostinato: [62, 65, 69, 65, 60, 67, 72, 67], brass: [null, null, 79, null, 77, null, 74, null] },
  { bass: 34, chord: [46, 53, 58], ostinato: [58, 62, 65, 62, 58, 65, 70, 65], brass: [70, null, 74, null, 77, null, null, 76] },
  { bass: 36, chord: [48, 55, 60], ostinato: [60, 64, 67, 64, 60, 67, 72, 67], brass: [72, null, 76, 79, null, 76, 74, null] },
  { bass: 38, chord: [50, 57, 62], ostinato: [62, 65, 69, 74, 69, 65, 62, 69], brass: [81, null, null, 79, 77, null, 74, null] },
  { bass: 41, chord: [53, 60, 65], ostinato: [65, 69, 72, 69, 65, 60, 65, 69], brass: [77, null, 79, null, 81, null, null, 79] },
  { bass: 36, chord: [48, 55, 60], ostinato: [60, 64, 67, 72, 67, 64, 60, 67], brass: [76, null, 74, 72, null, 74, 76, null] },
  { bass: 33, chord: [45, 52, 57], ostinato: [57, 61, 64, 69, 64, 61, 57, 64], brass: [74, null, 73, null, 76, null, 81, null] },
  // B Section — Tense Bridge & Boulder Surge
  { bass: 38, chord: [50, 55, 62], ostinato: [62, 67, 69, 67, 62, 69, 74, 69], brass: [74, 76, 77, null, 81, null, 79, null] },
  { bass: 34, chord: [46, 53, 58], ostinato: [58, 62, 65, 70, 65, 62, 58, 65], brass: [77, null, 74, null, 70, null, 74, null] },
  { bass: 36, chord: [48, 55, 60], ostinato: [60, 64, 67, 72, 67, 64, 60, 67], brass: [79, null, 76, null, 72, null, 76, 79] },
  { bass: 38, chord: [50, 57, 62], ostinato: [62, 65, 69, 74, 72, 69, 65, 62], brass: [81, null, null, 79, 77, 74, null, null] },
  { bass: 31, chord: [43, 50, 55], ostinato: [55, 58, 62, 67, 62, 58, 55, 62], brass: [74, null, 79, null, 77, null, 74, null] },
  { bass: 34, chord: [46, 53, 58], ostinato: [58, 62, 65, 70, 65, 62, 58, 65], brass: [77, null, 79, null, 82, null, 81, null] },
  { bass: 36, chord: [48, 55, 60], ostinato: [60, 64, 67, 72, 76, 72, 67, 64], brass: [79, null, 81, null, 84, null, 81, 79] },
  { bass: 33, chord: [45, 52, 57], ostinato: [57, 61, 64, 69, 73, 69, 64, 61], brass: [76, null, 79, null, 81, null, 76, null] },
];

function scheduleBar(
  ctx: AudioContext,
  dest: AudioNode,
  scene: MusicScene,
  barIndex: number,
  startTime: number,
  track: NodeTracker,
): number {
  const cycle = Math.floor(barIndex / 16);

  if (scene === 'map' || scene === 'map-nature' || scene === 'map-beach') {
    const bars =
      scene === 'map-nature' ? NATURE_BARS : scene === 'map-beach' ? BEACH_BARS : MAP_BARS;
    const barDur = scene === 'map-beach' ? 2.84 : scene === 'map-nature' ? 3.36 : 3.2;
    const step = barDur / 8;
    const data = bars[barIndex % bars.length];

    data.chord.forEach((n, idx) => {
      voiceRhodes(ctx, dest, n, startTime + idx * 0.032, barDur * 0.9, 0.024, track);
    });
    if (barIndex % 2 === 1 || scene === 'map-beach') {
      data.chord.slice(1).forEach((n, idx) => {
        voiceRhodes(ctx, dest, n, startTime + step * 4 + idx * 0.022, step * 3.5, 0.014, track);
      });
    }

    voiceWarmBass(ctx, dest, data.bass, startTime, step * 3.7, 0.052, 290, track);
    voiceWarmBass(ctx, dest, data.bass + 7, startTime + step * 5, step * 2.6, 0.034, 270, track);

    if (scene === 'map-beach') {
      voiceSoftBrush(ctx, dest, startTime + step * 2, 0.012, 2800, 0.075, track);
      voiceSoftBrush(ctx, dest, startTime + step * 6, 0.012, 2800, 0.075, track);
    }

    data.melody.forEach((note, sIdx) => {
      if (note !== null) {
        const oct = cycle % 2 === 1 && sIdx % 4 === 2 ? note + 12 : note;
        if (scene === 'map-nature') {
          voiceFeltPiano(ctx, dest, oct, startTime + sIdx * step, step * 2.5, 0.03, track);
        } else {
          voicePluckBell(
            ctx,
            dest,
            oct,
            startTime + sIdx * step,
            step * 2.3,
            0.027,
            scene === 'map-beach',
            track,
          );
        }
      }
    });
    return barDur;
  }

  if (scene === 'map-ranch') {
    // "Atardecer en el Cortijo" — Relaxed, chill sunset ranchera waltz (~61 BPM, gentle & cozy)
    const barDur = 2.94;
    const beat = barDur / 3;
    const eighth = barDur / 6;
    const data = RANCH_BARS[barIndex % RANCH_BARS.length];

    // Deep, unhurried guitarrón bass gliding on beat 1
    const bassNote = barIndex % 2 === 0 ? data.bass : data.bassAlt;
    voiceWarmBass(ctx, dest, bassNote, startTime, beat * 2.1, 0.048, 215, track);

    // Whisper-soft percussion: muted cajón thumb on 1, faint brush on 3
    voiceSoftKick(ctx, dest, startTime, 0.02, 86, 38, track);
    voiceSoftBrush(ctx, dest, startTime + beat * 2, 0.009, 2000, 0.085, track);

    // Lazy nylon acoustic guitar arpeggio + gentle rolled strum
    voiceGuitarPluck(ctx, dest, data.chord[0], startTime + beat * 0.5, beat * 1.6, 0.014, 980, track);
    voiceGuitarPluck(ctx, dest, data.chord[1], startTime + beat, beat * 1.5, 0.013, 1020, track);
    voiceGuitarPluck(ctx, dest, data.chord[2], startTime + beat * 1.5, beat * 1.4, 0.012, 1040, track);
    data.chord.forEach((n, idx) => {
      voiceGuitarPluck(ctx, dest, n, startTime + beat * 2 + idx * 0.028, beat * 1.05, 0.01, 920, track);
    });

    // Soft, singing slow ranchera melody (gentle thirds only on B section / alternating cycles)
    const playHarmony = cycle % 2 === 1 || barIndex % 16 >= 8;
    data.melody.forEach((note, sIdx) => {
      if (note !== null) {
        const t = startTime + sIdx * eighth;
        const nextIdx = data.melody.findIndex((m, idx) => idx > sIdx && m !== null);
        const span = nextIdx >= 0 ? (nextIdx - sIdx) * eighth : (6 - sIdx) * eighth;
        const noteDur = Math.max(beat * 0.85, Math.min(beat * 2.1, span * 0.92));
        voiceRanchReed(ctx, dest, note, t, noteDur, 0.02, track);
        const harm = data.harmony[sIdx];
        if (playHarmony && harm !== null) {
          voiceRanchReed(ctx, dest, harm, t + 0.014, noteDur, 0.013, track);
        }
      }
    });
    return barDur;
  }

  if (scene === 'church') {
    const barDur = 4.2;
    const step = barDur / 8;
    const data = CHURCH_BARS[barIndex % CHURCH_BARS.length];

    data.chord.forEach((n) => {
      voiceOrganPad(ctx, dest, n, startTime, barDur * 1.02, 0.025, track);
    });
    voiceWarmBass(ctx, dest, data.bass, startTime, barDur * 0.94, 0.04, 240, track);

    data.bells.forEach((note, sIdx) => {
      if (note !== null) {
        voicePluckBell(ctx, dest, note, startTime + sIdx * step, 2.1, 0.028, true, track);
      }
    });
    return barDur;
  }

  if (scene === 'submarine') {
    // "Fosa Abisal" — Slow, eerie, macabre deep-sea ambience
    const barDur = 3.84; // ~62.5 BPM slow dread
    const step = barDur / 8;
    const data = SUBMARINE_BARS[barIndex % SUBMARINE_BARS.length];

    voiceDarkDrone(ctx, dest, data.drone, startTime, barDur * 1.02, 0.044, track);
    data.cluster.forEach((n, idx) => {
      voiceOrganPad(ctx, dest, n, startTime + idx * 0.09, barDur * 0.95, 0.018, track);
    });

    // Hollow hull thump on beat 1 & heartbeat pulse on beat 3
    voiceSoftKick(ctx, dest, startTime, 0.055, 68, 28, track);
    if (barIndex % 2 === 0) {
      voiceSoftKick(ctx, dest, startTime + step * 3.5, 0.032, 62, 26, track);
    }

    // Cold distant hydrophone chimes + eerie tritone sonar echo
    data.chime.forEach((note, sIdx) => {
      if (note !== null) {
        voicePluckBell(ctx, dest, note, startTime + sIdx * step, step * 3.1, 0.022, false, track);
      }
    });
    if (data.pingStep !== null) {
      const pingTime = startTime + data.pingStep * step;
      voicePluckBell(ctx, dest, 86, pingTime, 1.85, 0.017, true, track);
    }
    return barDur;
  }

  if (scene === 'mercadona') {
    // "Boutique & Pasarela" — Chic clothing store Deep House / Nu-Disco chill (~114 BPM)
    const barDur = 2.112; // 8 eighth steps @ 0.264s (~113.6 BPM)
    const step = barDur / 8;
    const data = MERCADONA_BARS[barIndex % MERCADONA_BARS.length];
    const cutoff = 980 + ((barIndex % 8) / 7) * 520;

    // Steady four-on-the-floor soft muted boutique kick + crisp offbeat hats
    for (let k = 0; k < 4; k++) {
      voiceSoftKick(ctx, dest, startTime + k * step * 2, 0.048, 108, 44, track);
      voiceSoftBrush(ctx, dest, startTime + (k * 2 + 1) * step, 0.017, 4600, 0.065, track);
    }
    // Soft rim/clap accent on beats 2 & 4
    voiceSoftBrush(ctx, dest, startTime + step * 2, 0.021, 1850, 0.095, track);
    voiceSoftBrush(ctx, dest, startTime + step * 6, 0.021, 1850, 0.095, track);

    // Syncopated chic electric chord stabs
    data.chord.forEach((n, idx) => {
      voiceBoutiqueChord(ctx, dest, n, startTime + idx * 0.01, step * 2.7, 0.018, cutoff, track);
      voiceBoutiqueChord(ctx, dest, n, startTime + step * 3 + idx * 0.01, step * 2.9, 0.016, cutoff * 1.15, track);
      if (barIndex % 2 === 1) {
        voiceBoutiqueChord(ctx, dest, n, startTime + step * 6.5 + idx * 0.008, step * 1.5, 0.012, cutoff, track);
      }
    });

    // Bouncy deep-house octave bass
    data.bass.forEach((b, bIdx) => {
      voiceWarmBass(ctx, dest, b, startTime + bIdx * step * 2, step * 1.65, 0.064, 340, track);
    });

    // Minimal stylish Rhodes/bell hook
    data.hook.forEach((note, sIdx) => {
      if (note !== null) {
        const oct = cycle % 2 === 1 && sIdx === 0 ? note + 12 : note;
        voiceRhodes(ctx, dest, oct, startTime + sIdx * step, step * 1.9, 0.026, track);
      }
    });
    return barDur;
  }

  if (scene === 'mine') {
    // "Cueva de Cuarzo" — C418 Minecraft-inspired contemplative felt piano + drifting pad
    const barDur = 3.84; // Calm, spacious ~62.5 BPM
    const step = barDur / 8;
    const data = MINE_BARS[barIndex % MINE_BARS.length];

    data.pad.forEach((n) => {
      voiceOrganPad(ctx, dest, n, startTime, barDur * 1.05, 0.018, track);
    });

    data.piano.forEach((note, sIdx) => {
      if (note !== null) {
        const n = cycle % 2 === 1 && sIdx % 2 === 0 ? note + 12 : note;
        voiceFeltPiano(ctx, dest, n, startTime + sIdx * step, step * 4.2, 0.044, track);
      }
    });

    if (data.shimmer !== null && (barIndex % 2 === 0 || cycle % 2 === 1)) {
      voicePluckBell(ctx, dest, data.shimmer, startTime + step * 5.5, 2.2, 0.014, true, track);
    }
    return barDur;
  }

  if (scene === 'fairground' || scene === 'map-feria') {
    // "Feria de Alcalá" — Upbeat, playful carnival marimba & bouncy bass
    const barDur = scene === 'map-feria' ? 2.4 : 2.12;
    const step = barDur / 8;
    const data = FAIRGROUND_BARS[barIndex % FAIRGROUND_BARS.length];
    const scaleGain = scene === 'map-feria' ? 0.72 : 1.0;

    for (let k = 0; k < 4; k++) {
      voiceWarmBass(ctx, dest, data.bass[k], startTime + k * step * 2, step * 1.5, 0.05 * scaleGain, 320, track);
      voiceSoftKick(ctx, dest, startTime + k * step * 2, 0.032 * scaleGain, 118, 48, track);
      voiceSoftBrush(ctx, dest, startTime + (k * 2 + 1) * step, 0.016 * scaleGain, 3600, 0.06, track);
    }

    // Peppy offbeat fairground chords ("oom-pah" cheerful bounce)
    data.chord.forEach((n) => {
      voicePluckBell(ctx, dest, n, startTime + step, step * 1.1, 0.015 * scaleGain, true, track);
      voicePluckBell(ctx, dest, n, startTime + step * 3, step * 1.1, 0.015 * scaleGain, true, track);
      voicePluckBell(ctx, dest, n, startTime + step * 5, step * 1.1, 0.015 * scaleGain, true, track);
      voicePluckBell(ctx, dest, n, startTime + step * 7, step * 1.1, 0.015 * scaleGain, true, track);
    });

    data.lead.forEach((note, sIdx) => {
      if (note !== null) {
        voicePluckBell(ctx, dest, note, startTime + sIdx * step, step * 1.65, 0.029 * scaleGain, true, track);
      }
    });
    return barDur;
  }

  if (scene === 'hunting') {
    // "Rastro en el Pinar" — Wilderness hunting soundtrack (D Dorian stalking lute, horn, frame drum)
    const barDur = 3.04; // ~79 BPM tense-chill pacing
    const step = barDur / 8;
    const data = HUNTING_BARS[barIndex % HUNTING_BARS.length];

    voiceWarmBass(ctx, dest, data.bass, startTime, step * 5.2, 0.056, 230, track);
    if (data.horn !== null) {
      voiceHornSwell(ctx, dest, data.horn, startTime + step * 0.5, barDur * 0.78, 0.024, track);
    }

    // Earthy frame-drum heartbeat
    voiceSoftKick(ctx, dest, startTime, 0.052, 92, 38, track);
    voiceSoftKick(ctx, dest, startTime + step * 3, 0.034, 86, 36, track);
    voiceSoftBrush(ctx, dest, startTime + step * 6, 0.013, 1450, 0.09, track);

    // Watchful plucked ostinato
    data.ostinato.forEach((note, sIdx) => {
      const gain = sIdx % 2 === 0 ? 0.022 : 0.015;
      voiceGuitarPluck(ctx, dest, note, startTime + sIdx * step, step * 1.7, gain, 1180, track);
    });

    data.accent.forEach((note, sIdx) => {
      if (note !== null) {
        voiceFeltPiano(ctx, dest, note, startTime + sIdx * step, step * 2.6, 0.025, track);
      }
    });
    return barDur;
  }

  if (scene === 'fishing') {
    // "Orilla del Lago" — Peaceful lakeside arpeggio & water bell chimes
    const barDur = 3.52;
    const step = barDur / 8;
    const data = FISHING_BARS[barIndex % FISHING_BARS.length];

    data.chord.forEach((n, idx) => {
      voiceRhodes(ctx, dest, n, startTime + idx * 0.075, barDur * 0.88, 0.021, track);
    });
    voiceWarmBass(ctx, dest, data.bass, startTime, step * 4.5, 0.044, 240, track);

    data.melody.forEach((note, sIdx) => {
      if (note !== null) {
        voicePluckBell(ctx, dest, note, startTime + sIdx * step, step * 2.7, 0.024, false, track);
      }
    });
    return barDur;
  }

  if (scene === 'surf') {
    // "Rompiente Dorada" — Sunny Indie Surf Groove (~108 BPM)
    const barDur = 2.22;
    const step = barDur / 8;
    const data = SURF_BARS[barIndex % SURF_BARS.length];

    data.bass.forEach((b, idx) => {
      voiceWarmBass(ctx, dest, b, startTime + idx * step * 2, step * 1.6, 0.056, 330, track);
    });
    voiceSoftKick(ctx, dest, startTime, 0.046, 108, 44, track);
    voiceSoftKick(ctx, dest, startTime + step * 3, 0.036, 104, 42, track);
    voiceSoftBrush(ctx, dest, startTime + step * 2, 0.02, 2600, 0.08, track);
    voiceSoftBrush(ctx, dest, startTime + step * 6, 0.02, 2600, 0.08, track);

    data.chord.forEach((n) => {
      voiceRhodes(ctx, dest, n, startTime, step * 3.2, 0.019, track);
      voiceRhodes(ctx, dest, n, startTime + step * 4, step * 3.4, 0.017, track);
    });

    data.guitar.forEach((note, sIdx) => {
      if (note !== null) {
        voiceGuitarPluck(ctx, dest, note, startTime + sIdx * step, step * 1.5, 0.026, 1950, track);
      }
    });
    return barDur;
  }

  if (scene === 'highway') {
    // "Asfalto Nocturno" — Smooth Night-Drive Synthwave Chill (~110 BPM)
    const barDur = 2.18;
    const step = barDur / 8;
    const data = HIGHWAY_BARS[barIndex % HIGHWAY_BARS.length];

    data.pad.forEach((n) => {
      voiceBoutiqueChord(ctx, dest, n, startTime, barDur * 0.94, 0.018, 920, track);
    });
    data.bass.forEach((b, idx) => {
      voiceWarmBass(ctx, dest, b, startTime + idx * step * 2, step * 1.75, 0.062, 340, track);
    });
    voiceSoftKick(ctx, dest, startTime, 0.05, 114, 40, track);
    voiceSoftKick(ctx, dest, startTime + step * 4, 0.048, 114, 40, track);
    voiceSoftBrush(ctx, dest, startTime + step * 2, 0.022, 2100, 0.09, track);
    voiceSoftBrush(ctx, dest, startTime + step * 6, 0.022, 2100, 0.09, track);

    data.arp.forEach((note, sIdx) => {
      const oct = cycle % 2 === 1 && sIdx >= 4 ? note + 12 : note;
      voiceGuitarPluck(ctx, dest, oct, startTime + sIdx * step, step * 1.2, 0.018, 1250, track);
    });
    return barDur;
  }

  if (scene === 'platformer') {
    // "Mundos Saltarines" — Cheerful retro-chill adventure (~116 BPM)
    const barDur = 2.06;
    const step = barDur / 8;
    const data = PLATFORMER_BARS[barIndex % PLATFORMER_BARS.length];

    data.bass.forEach((b, idx) => {
      voiceWarmBass(ctx, dest, b, startTime + idx * step * 2, step * 1.5, 0.054, 340, track);
    });
    voiceSoftKick(ctx, dest, startTime, 0.042, 115, 45, track);
    voiceSoftKick(ctx, dest, startTime + step * 4, 0.038, 115, 45, track);
    voiceSoftBrush(ctx, dest, startTime + step * 2, 0.018, 3200, 0.07, track);
    voiceSoftBrush(ctx, dest, startTime + step * 6, 0.018, 3200, 0.07, track);

    data.chord.forEach((n) => {
      voiceRhodes(ctx, dest, n, startTime + step * 2, step * 2.2, 0.016, track);
      voiceRhodes(ctx, dest, n, startTime + step * 6, step * 1.8, 0.015, track);
    });

    data.lead.forEach((note, sIdx) => {
      if (note !== null) {
        voicePluckBell(ctx, dest, note, startTime + sIdx * step, step * 1.6, 0.028, true, track);
      }
    });
    return barDur;
  }

  if (scene === 'pine-temple') {
    // "Huida del Ídolo" — Driving cinematic temple chase (~132 BPM)
    const barDur = 1.82;
    const step = barDur / 8;
    const data = PINE_TEMPLE_BARS[barIndex % PINE_TEMPLE_BARS.length];

    // Driving timpani / hand-drum pattern
    voiceSoftKick(ctx, dest, startTime, 0.062, 112, 40, track);
    voiceSoftKick(ctx, dest, startTime + step * 3, 0.044, 102, 38, track);
    voiceSoftKick(ctx, dest, startTime + step * 4.5, 0.052, 110, 40, track);
    voiceSoftKick(ctx, dest, startTime + step * 6, 0.042, 98, 36, track);
    voiceSoftBrush(ctx, dest, startTime + step * 2, 0.022, 2700, 0.08, track);
    voiceSoftBrush(ctx, dest, startTime + step * 6, 0.024, 2900, 0.08, track);

    // Syncopated adventure bass pulse
    voiceWarmBass(ctx, dest, data.bass, startTime, step * 2.5, 0.064, 340, track);
    voiceWarmBass(ctx, dest, data.bass, startTime + step * 3, step * 1.5, 0.052, 320, track);
    voiceWarmBass(ctx, dest, data.bass + 7, startTime + step * 6, step * 1.6, 0.056, 330, track);

    // Wooden marimba / bamboo ostinato
    data.ostinato.forEach((note, sIdx) => {
      voicePluckBell(ctx, dest, note, startTime + sIdx * step, step * 0.92, 0.028, false, track);
    });

    // Heroic warm brass-horn stabs
    data.chord.forEach((n, idx) => {
      voiceBoutiqueChord(ctx, dest, n, startTime + idx * 0.014, step * 2.6, 0.016, 1120, track);
    });
    data.brass.forEach((note, sIdx) => {
      if (note !== null) {
        const oct = cycle % 2 === 1 && sIdx >= 4 ? note + 12 : note;
        voiceBoutiqueChord(ctx, dest, oct, startTime + sIdx * step, step * 1.9, 0.024, 1520, track);
      }
    });
    return barDur;
  }

  if (scene === 'shop') {
    // "Escaparate Chic" — Tienda / Concesionario / Inventario / La Coracha
    const barDur = 2.64;
    const step = barDur / 8;
    const data = SHOP_BARS[barIndex % SHOP_BARS.length];

    data.chord.forEach((n, idx) => {
      voiceRhodes(ctx, dest, n, startTime + idx * 0.02, step * 3.5, 0.024, track);
      voiceRhodes(ctx, dest, n, startTime + step * 3.5 + idx * 0.016, step * 3.8, 0.018, track);
    });
    voiceWarmBass(ctx, dest, data.bass, startTime, step * 3.4, 0.052, 290, track);
    voiceWarmBass(ctx, dest, data.bass + 7, startTime + step * 5, step * 2.4, 0.036, 280, track);
    voiceSoftKick(ctx, dest, startTime, 0.034, 96, 40, track);
    voiceSoftBrush(ctx, dest, startTime + step * 2, 0.016, 2800, 0.07, track);
    voiceSoftBrush(ctx, dest, startTime + step * 6, 0.016, 2800, 0.07, track);

    data.melody.forEach((note, sIdx) => {
      if (note !== null) {
        voicePluckBell(ctx, dest, note, startTime + sIdx * step, step * 2.1, 0.024, false, track);
      }
    });
    return barDur;
  }

  if (scene === 'salon') {
    // "Club Terciopelo" — Smoked Velvet Jazz Chill
    const barDur = 3.2;
    const step = barDur / 8;
    const data = SALON_BARS[barIndex % SALON_BARS.length];

    data.chord.forEach((n, idx) => {
      voiceRhodes(ctx, dest, n, startTime + idx * 0.026, step * 3.6, 0.024, track);
      voiceRhodes(ctx, dest, n, startTime + step * 4.5 + idx * 0.02, step * 3.0, 0.018, track);
    });
    // Walking upright bass notes
    voiceWarmBass(ctx, dest, data.bass, startTime, step * 2.1, 0.052, 260, track);
    voiceWarmBass(ctx, dest, data.bass + 3, startTime + step * 2, step * 1.9, 0.044, 260, track);
    voiceWarmBass(ctx, dest, data.bass + 7, startTime + step * 4, step * 2.0, 0.046, 260, track);
    voiceWarmBass(ctx, dest, data.bass + 5, startTime + step * 6, step * 1.8, 0.042, 260, track);

    voiceSoftBrush(ctx, dest, startTime + step * 2, 0.014, 2600, 0.08, track);
    voiceSoftBrush(ctx, dest, startTime + step * 5, 0.011, 2900, 0.06, track);
    voiceSoftBrush(ctx, dest, startTime + step * 6, 0.014, 2600, 0.08, track);

    data.melody.forEach((note, sIdx) => {
      if (note !== null) {
        voiceFeltPiano(ctx, dest, note, startTime + sIdx * step, step * 2.3, 0.028, track);
      }
    });
    return barDur;
  }

  // 'lounge' or 'safehouse' ("Sobremesa Chill" / "En Casa")
  const barDur = scene === 'safehouse' ? 3.36 : 3.04;
  const step = barDur / 8;
  const data = LOUNGE_BARS[barIndex % LOUNGE_BARS.length];

  data.chord.forEach((n, idx) => {
    voiceRhodes(ctx, dest, n, startTime + idx * 0.018, step * 3.1, 0.025, track);
    voiceRhodes(ctx, dest, n, startTime + step * 3 + idx * 0.015, step * 4.2, 0.02, track);
  });

  voiceWarmBass(ctx, dest, data.bass, startTime, step * 3.2, 0.052, 280, track);
  voiceWarmBass(ctx, dest, data.bass + 7, startTime + step * 4.5, step * 2.6, 0.035, 270, track);

  voiceSoftBrush(ctx, dest, startTime + step * 2, 0.014, 2200, 0.09, track);
  voiceSoftBrush(ctx, dest, startTime + step * 6, 0.014, 2200, 0.09, track);
  if (scene === 'safehouse') {
    voiceSoftKick(ctx, dest, startTime, 0.036, 94, 40, track);
  }

  data.melody.forEach((note, sIdx) => {
    if (note !== null) {
      if (scene === 'safehouse') {
        voiceFeltPiano(ctx, dest, note, startTime + sIdx * step, step * 2.3, 0.026, track);
      } else {
        voicePluckBell(ctx, dest, note, startTime + sIdx * step, step * 2.1, 0.022, false, track);
      }
    }
  });
  return barDur;
}

// ---------------------------------------------------------------------------
// Isolated Per-Scene Playback Controller (Zero Overlap + Priority Overrides)
// ---------------------------------------------------------------------------
interface SceneOverrideEntry {
  scene: MusicScene;
  priority: number;
  seq: number;
}

interface SceneChannel {
  scene: MusicScene;
  gain: GainNode;
  sources: Set<AudioScheduledSourceNode>;
  cleanupTimer: number | null;
}

let baseScene: MusicScene | null = null;
const sceneOverrides = new Map<string, SceneOverrideEntry>();
let overrideSeq = 0;

let activeChannel: SceneChannel | null = null;
const retiringChannels = new Set<SceneChannel>();
let barCounter = 0;
let nextBarTime = 0;
let schedulerTimer: number | null = null;
let unlockBound = false;

function getEffectiveScene(): MusicScene | null {
  if (sceneOverrides.size > 0) {
    let best: SceneOverrideEntry | null = null;
    for (const entry of sceneOverrides.values()) {
      if (
        !best ||
        entry.priority > best.priority ||
        (entry.priority === best.priority && entry.seq > best.seq)
      ) {
        best = entry;
      }
    }
    if (best) return best.scene;
  }
  return baseScene;
}

function forceDisposeChannel(ch: SceneChannel) {
  if (ch.cleanupTimer !== null) {
    window.clearTimeout(ch.cleanupTimer);
    ch.cleanupTimer = null;
  }
  for (const src of ch.sources) {
    try {
      src.onended = null;
      src.stop();
    } catch {
      // already stopped
    }
    try {
      src.disconnect();
    } catch {
      // ignore
    }
  }
  ch.sources.clear();
  try {
    ch.gain.disconnect();
  } catch {
    // ignore
  }
  retiringChannels.delete(ch);
}

function retireChannel(ch: SceneChannel | null, ctx: AudioContext | null, immediate = false) {
  if (!ch) return;
  if (ch === activeChannel) {
    activeChannel = null;
  }
  if (!ctx || immediate) {
    forceDisposeChannel(ch);
    return;
  }
  retiringChannels.add(ch);
  const now = ctx.currentTime;
  ch.gain.gain.cancelScheduledValues(now);
  ch.gain.gain.setValueAtTime(Math.max(0.0001, ch.gain.gain.value), now);
  ch.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  ch.cleanupTimer = window.setTimeout(() => {
    forceDisposeChannel(ch);
  }, 260);
}

function retireAllChannels(ctx: AudioContext | null, immediate = false) {
  retireChannel(activeChannel, ctx, immediate);
  for (const r of Array.from(retiringChannels)) {
    if (immediate) forceDisposeChannel(r);
  }
}

function createSceneChannel(ctx: AudioContext, dryIn: GainNode, scene: MusicScene): SceneChannel {
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(1.0, now + 0.42);
  gain.connect(dryIn);
  return {
    scene,
    gain,
    sources: new Set<AudioScheduledSourceNode>(),
    cleanupTimer: null,
  };
}

function stopScheduler() {
  if (schedulerTimer !== null) {
    window.clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

function tickScheduler() {
  if (!shouldMusicPlay() || (typeof document !== 'undefined' && document.hidden)) return;
  const target = getEffectiveScene();
  const ctx = audioCtx;
  if (!target || target === 'silent') {
    if (ctx && musicMasterGain) {
      const now = ctx.currentTime;
      musicMasterGain.gain.cancelScheduledValues(now);
      musicMasterGain.gain.setValueAtTime(musicMasterGain.gain.value, now);
      musicMasterGain.gain.linearRampToValueAtTime(0, now + 0.08);
    }
    retireAllChannels(ctx, true);
    stopScheduler();
    return;
  }
  if (!ctx || ctx.state !== 'running') return;
  const dryIn = ensureMusicBus(ctx);
  if (musicMasterGain && shouldMusicPlay() && musicMasterGain.gain.value < 0.51) {
    const now = ctx.currentTime;
    musicMasterGain.gain.cancelScheduledValues(now);
    musicMasterGain.gain.setValueAtTime(musicMasterGain.gain.value, now);
    musicMasterGain.gain.linearRampToValueAtTime(0.52, now + 0.18);
  }

  if (!activeChannel || activeChannel.scene !== target) {
    const hadPrevious = Boolean(activeChannel);
    retireChannel(activeChannel, ctx, false);
    activeChannel = createSceneChannel(ctx, dryIn, target);
    barCounter = 0;
    nextBarTime = ctx.currentTime + (hadPrevious ? 0.18 : 0.06);
  }

  const channel = activeChannel;
  const horizon = ctx.currentTime + 0.78;
  if (nextBarTime < ctx.currentTime - 0.45) {
    nextBarTime = ctx.currentTime + 0.06;
  }
  const trackNode: NodeTracker = (node) => {
    channel.sources.add(node);
    node.onended = () => {
      channel.sources.delete(node);
    };
  };
  while (nextBarTime < horizon) {
    const dur = scheduleBar(ctx, channel.gain, channel.scene, barCounter, nextBarTime, trackNode);
    barCounter++;
    nextBarTime += dur;
  }
}

function ensureSchedulerRunning() {
  if (typeof window === 'undefined') return;
  const eff = getEffectiveScene();
  if (!shouldMusicPlay() || !eff || eff === 'silent') return;

  if (!unlockBound) {
    unlockBound = true;
    const handleUnlock = () => {
      const curr = getEffectiveScene();
      if (!shouldMusicPlay() || !curr || curr === 'silent') return;
      const ctx = ensureAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        notifyReturnedToMapAudio();
        void ctx.resume().then(() => {
          tickScheduler();
          syncWorldRainPlayback(false);
          syncWorldAmbientPlayback();
        });
      } else {
        tickScheduler();
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        retireAllChannels(audioCtx, true);
        stopActiveThunderNodes();
        stopRainAmbienceNodes();
        stopAmbientNodes(true);
        syncWeatherBusGain();
      } else {
        notifyReturnedToMapAudio();
        const curr = getEffectiveScene();
        if (shouldMusicPlay() && curr && curr !== 'silent' && audioCtx?.state === 'running') {
          nextBarTime = audioCtx.currentTime + 0.12;
          tickScheduler();
        }
        syncWorldRainPlayback(false);
        syncWorldAmbientPlayback();
      }
    });
  }

  const ctx = ensureAudioContext();
  if (ctx && ctx.state === 'running') {
    tickScheduler();
  }

  if (schedulerTimer === null) {
    schedulerTimer = window.setInterval(tickScheduler, 240);
  }
}

export function setMusicScene(scene: MusicScene | null) {
  if (baseScene === scene) return;
  baseScene = scene;
  const eff = getEffectiveScene();
  handleSceneTransitionForWeather(eff);
  if (eff && eff !== 'silent') {
    ensureSchedulerRunning();
    tickScheduler();
  } else {
    retireChannel(activeChannel, audioCtx, false);
    stopScheduler();
  }
  syncWorldRainPlayback(!isOutdoorMapAudioScene(eff));
  syncWorldAmbientPlayback(!isOutdoorMapAudioScene(eff));
}

export function pushMusicOverride(key: string, scene: MusicScene, priority = 10) {
  const existing = sceneOverrides.get(key);
  if (existing && existing.scene === scene && existing.priority === priority) return;
  overrideSeq += 1;
  sceneOverrides.set(key, { scene, priority, seq: overrideSeq });
  const eff = getEffectiveScene();
  handleSceneTransitionForWeather(eff);
  if (eff === 'silent') {
    tickScheduler();
  } else {
    ensureSchedulerRunning();
    tickScheduler();
  }
  syncWorldRainPlayback(!isOutdoorMapAudioScene(eff));
  syncWorldAmbientPlayback(!isOutdoorMapAudioScene(eff));
}

export function popMusicOverride(key: string) {
  if (!sceneOverrides.has(key)) return;
  sceneOverrides.delete(key);
  const eff = getEffectiveScene();
  handleSceneTransitionForWeather(eff);
  if (eff && eff !== 'silent') {
    ensureSchedulerRunning();
    tickScheduler();
  } else {
    retireAllChannels(audioCtx, true);
    stopScheduler();
  }
  syncWorldRainPlayback(!isOutdoorMapAudioScene(eff));
  syncWorldAmbientPlayback(!isOutdoorMapAudioScene(eff));
}

export function isSoundEnabled() {
  return soundEnabled;
}

export function isMusicEnabled() {
  return musicEnabled;
}

function syncMusicPlayback() {
  const eff = getEffectiveScene();
  const shouldPlay = shouldMusicPlay() && eff !== null && eff !== 'silent';

  if (audioCtx && musicMasterGain) {
    const now = audioCtx.currentTime;
    musicMasterGain.gain.cancelScheduledValues(now);
    musicMasterGain.gain.setValueAtTime(musicMasterGain.gain.value, now);
    musicMasterGain.gain.linearRampToValueAtTime(shouldPlay ? 0.52 : 0, now + 0.22);
  }

  if (shouldPlay) {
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
    retireAllChannels(audioCtx, true);
    stopScheduler();
  }
}

export function setSoundEnabled(next: boolean) {
  soundEnabled = next;
  try {
    localStorage.setItem('alcala_sound', next ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
  syncMusicPlayback();
  syncWorldAmbientPlayback(!next);
  syncWorldRainPlayback(!next);
  notifyAudioSettings();
}

export function setMusicEnabled(next: boolean) {
  musicEnabled = next;
  try {
    localStorage.setItem('alcala_music', next ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
  syncMusicPlayback();
  syncWorldAmbientPlayback(!next);
  notifyAudioSettings();
}

// ---------------------------------------------------------------------------
// Subtle Procedural Day / Sunset / Night World Ambient Layer (zero harsh noise)
// ---------------------------------------------------------------------------
export type WorldAmbientPhase = 'dawn' | 'day' | 'sunset' | 'night';

let ambientPhase: WorldAmbientPhase | null = null;
let ambientTimer: number | null = null;
let ambientWindSrc: AudioBufferSourceNode | null = null;
let ambientWindGain: GainNode | null = null;
let ambientWindFilter: BiquadFilterNode | null = null;
let ambientNoiseBuf: AudioBuffer | null = null;

function ensureAmbientNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (ambientNoiseBuf && ambientNoiseBuf.sampleRate === ctx.sampleRate) return ambientNoiseBuf;
  const len = Math.floor(ctx.sampleRate * 3.0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.025 * white) / 1.025;
    data[i] = last * 1.4;
  }
  ambientNoiseBuf = buf;
  return buf;
}

function playGentleCricketChirp(ctx: AudioContext) {
  const now = ctx.currentTime;
  const baseFreq = 3700 + Math.random() * 520;
  const pulses = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < pulses; i++) {
    const t = now + i * 0.085;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.0085, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.075);
  }
}

let ambientStopTimer: number | null = null;

function stopAmbientNodes(immediate = false) {
  if (ambientTimer !== null) {
    window.clearInterval(ambientTimer);
    ambientTimer = null;
  }
  if (ambientStopTimer !== null) {
    window.clearTimeout(ambientStopTimer);
    ambientStopTimer = null;
  }
  const oldSrc = ambientWindSrc;
  const oldGain = ambientWindGain;
  const oldFilter = ambientWindFilter;
  ambientWindSrc = null;
  ambientWindGain = null;
  ambientWindFilter = null;

  if (oldGain && audioCtx) {
    try {
      const now = audioCtx.currentTime;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      if (immediate) {
        oldGain.gain.setValueAtTime(0, now);
      } else {
        oldGain.gain.linearRampToValueAtTime(0, now + 0.16);
      }
    } catch {
      // ignore teardown errors
    }
  }
  if (oldSrc) {
    if (immediate) {
      try {
        oldSrc.stop();
        oldSrc.disconnect();
      } catch {
        // ignore
      }
      oldFilter?.disconnect();
      oldGain?.disconnect();
    } else {
      ambientStopTimer = window.setTimeout(() => {
        ambientStopTimer = null;
        try {
          oldSrc.stop();
          oldSrc.disconnect();
        } catch {
          // ignore
        }
        oldFilter?.disconnect();
        oldGain?.disconnect();
      }, 220);
    }
  }
}

function syncWorldAmbientPlayback(immediateStop = false) {
  const hidden = typeof document !== 'undefined' && document.hidden;
  if (!shouldPlayMapAmbientAudio(soundEnabled, musicEnabled, getEffectiveScene(), ambientPhase, hidden)) {
    stopAmbientNodes(immediateStop);
    return;
  }
  if (ambientStopTimer !== null) {
    window.clearTimeout(ambientStopTimer);
    ambientStopTimer = null;
  }
  const ctx = ensureAudioContext();
  if (!ctx) return;

  if (!ambientWindSrc) {
    const src = ctx.createBufferSource();
    src.buffer = ensureAmbientNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, ctx.currentTime);
    filter.Q.setValueAtTime(0.5, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    try {
      src.start();
    } catch {
      return;
    }

    ambientWindSrc = src;
    ambientWindFilter = filter;
    ambientWindGain = gain;
  }

  const now = ctx.currentTime;
  const targetGain =
    ambientPhase === 'day' ? 0.018 : ambientPhase === 'dawn' ? 0.015 : ambientPhase === 'sunset' ? 0.012 : 0.008;
  const targetFreq =
    ambientPhase === 'day' ? 460 : ambientPhase === 'dawn' ? 390 : ambientPhase === 'sunset' ? 340 : 250;

  if (ambientWindGain && ambientWindFilter) {
    holdAudioParam(ambientWindGain.gain, now);
    ambientWindGain.gain.linearRampToValueAtTime(targetGain, now + 1.1);
    holdAudioParam(ambientWindFilter.frequency, now);
    ambientWindFilter.frequency.linearRampToValueAtTime(targetFreq, now + 1.1);
  }

  if (ambientTimer === null) {
    ambientTimer = window.setInterval(() => {
      const h = typeof document !== 'undefined' && document.hidden;
      if (!shouldPlayMapAmbientAudio(soundEnabled, musicEnabled, getEffectiveScene(), ambientPhase, h)) {
        stopAmbientNodes(true);
        return;
      }
      if (ambientPhase === 'night' && audioCtx && audioCtx.state === 'running' && Math.random() < 0.42) {
        playGentleCricketChirp(audioCtx);
      } else if (ambientPhase === 'sunset' && audioCtx && audioCtx.state === 'running' && Math.random() < 0.14) {
        playGentleCricketChirp(audioCtx);
      }
    }, 2800);
  }
}

export function setWorldAmbientPhase(phase: WorldAmbientPhase | null) {
  if (ambientPhase === phase) return;
  ambientPhase = phase;
  syncWorldAmbientPlayback(phase === null);
}

export function stopWorldAmbient() {
  ambientPhase = null;
  stopAmbientNodes(true);
}

// ---------------------------------------------------------------------------
// Continuous Rain Ambience Bed (dual-filtered procedural pink/white rain hiss)
// ---------------------------------------------------------------------------
let rainSrc: AudioBufferSourceNode | null = null;
let rainGain: GainNode | null = null;
let rainFilter: BiquadFilterNode | null = null;
let rainStopTimer: number | null = null;
let desiredRainAmbience = 0;
let appliedRainAmbience = 0;

function stopRainAmbienceNodes() {
  if (rainStopTimer !== null) {
    window.clearTimeout(rainStopTimer);
    rainStopTimer = null;
  }
  try {
    rainSrc?.stop();
  } catch {
    // ignore
  }
  rainSrc?.disconnect();
  rainFilter?.disconnect();
  rainGain?.disconnect();
  rainSrc = null;
  rainFilter = null;
  rainGain = null;
  appliedRainAmbience = 0;
}

function syncWorldRainPlayback(immediateStop = false) {
  syncWeatherBusGain();
  const hidden = typeof document !== 'undefined' && document.hidden;
  const effective = getEffectiveMapRainIntensity(
    soundEnabled,
    getEffectiveScene(),
    desiredRainAmbience,
    hidden,
  );

  if (effective <= 0.02) {
    const mustCutImmediately = immediateStop || !soundEnabled || hidden || !isOutdoorMapAudioScene(getEffectiveScene());
    if (mustCutImmediately || !rainGain || !audioCtx) {
      stopRainAmbienceNodes();
      return;
    }
    if (appliedRainAmbience <= 0.02 && rainStopTimer !== null) return;
    appliedRainAmbience = 0;
    const now = audioCtx.currentTime;
    rainGain.gain.cancelScheduledValues(now);
    rainGain.gain.setValueAtTime(rainGain.gain.value, now);
    rainGain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
    if (rainStopTimer !== null) window.clearTimeout(rainStopTimer);
    rainStopTimer = window.setTimeout(() => {
      rainStopTimer = null;
      const nowHidden = typeof document !== 'undefined' && document.hidden;
      if (getEffectiveMapRainIntensity(soundEnabled, getEffectiveScene(), desiredRainAmbience, nowHidden) <= 0.02) {
        stopRainAmbienceNodes();
      }
    }, 500);
    return;
  }

  if (Math.abs(effective - appliedRainAmbience) < 0.02 && rainSrc) {
    return;
  }
  if (rainStopTimer !== null) {
    window.clearTimeout(rainStopTimer);
    rainStopTimer = null;
  }

  const ctx = ensureAudioContext();
  if (!ctx || ctx.state !== 'running') return;

  if (!rainSrc || !rainGain || !rainFilter) {
    const dur = 3.0;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.95 * b2 + w * 0.048;
      ch[i] = (b0 + b1 + b2 + w * 0.14) * 1.15;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450;
    filter.Q.value = 0.55;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    rainSrc = src;
    rainFilter = filter;
    rainGain = gain;
  }

  appliedRainAmbience = effective;
  const now = ctx.currentTime;
  const targetGain = 0.012 + effective * 0.055;
  const targetFreq = 1100 + effective * 950;
  holdAudioParam(rainGain.gain, now, 0.0001);
  rainGain.gain.linearRampToValueAtTime(targetGain, now + 1.1);
  holdAudioParam(rainFilter.frequency, now, targetFreq);
  rainFilter.frequency.linearRampToValueAtTime(targetFreq, now + 0.9);
}

export function setWorldRainAmbience(intensity: number) {
  desiredRainAmbience = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0));
  syncWorldRainPlayback(false);
}

export function stopWorldRainAmbience() {
  desiredRainAmbience = 0;
  stopRainAmbienceNodes();
}


