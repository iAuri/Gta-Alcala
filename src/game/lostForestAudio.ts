import { isMusicEnabled, isSoundEnabled, subscribeAudioSettings } from '../lib/audio.ts';
import { LOST_FOREST_SOUNDTRACK_URL, type LostForestRegionId } from '../shared/lostForest.ts';

interface ForestBar {
  bass: number;
  chord: number[];
  /** 8 eighth-note slots per 4/4 bar */
  ocarina: (number | null)[];
  harp: (number | null)[];
}

// 16-bar enchanting & mysterious woodland theme in D Dorian / A Minor
const FOREST_OVERWORLD_BARS: ForestBar[] = [
  { bass: 45, chord: [57, 60, 64, 67], ocarina: [77, 81, 83, null, 77, 81, 83, null], harp: [64, 69, 72, 69, 64, 69, 72, 69] },
  { bass: 43, chord: [55, 59, 62, 67], ocarina: [77, 81, 83, 88, 86, null, 83, null], harp: [62, 67, 71, 67, 62, 67, 71, 67] },
  { bass: 41, chord: [53, 57, 60, 64], ocarina: [84, 83, 79, null, 76, null, null, 74], harp: [60, 65, 69, 65, 60, 65, 69, 65] },
  { bass: 40, chord: [52, 55, 59, 62], ocarina: [76, 79, 76, null, null, null, null, null], harp: [59, 64, 67, 64, 59, 64, 67, 64] },
  { bass: 45, chord: [57, 60, 64, 67], ocarina: [77, 81, 83, null, 77, 81, 83, null], harp: [64, 69, 72, 69, 64, 69, 72, 69] },
  { bass: 43, chord: [55, 59, 62, 67], ocarina: [77, 81, 83, 88, 86, null, 83, null], harp: [62, 67, 71, 67, 62, 67, 71, 67] },
  { bass: 41, chord: [53, 57, 60, 64], ocarina: [84, 88, 83, null, 79, null, 83, null], harp: [60, 65, 69, 65, 60, 65, 69, 65] },
  { bass: 40, chord: [52, 55, 59, 64], ocarina: [81, null, 79, null, 76, null, null, null], harp: [59, 64, 67, 64, 59, 64, 67, 64] },
  // B Section: Claro de los Susurros (ethereal counter-melody)
  { bass: 38, chord: [50, 53, 57, 60], ocarina: [74, 76, 77, null, 79, 81, 83, null], harp: [57, 62, 65, 62, 57, 62, 65, 62] },
  { bass: 40, chord: [52, 55, 59, 62], ocarina: [84, 83, 76, null, null, null, null, null], harp: [59, 64, 67, 64, 59, 64, 67, 64] },
  { bass: 38, chord: [50, 53, 57, 60], ocarina: [74, 76, 77, null, 79, 81, 83, null], harp: [57, 62, 65, 62, 57, 62, 65, 62] },
  { bass: 43, chord: [55, 59, 62, 64], ocarina: [84, 86, 88, null, null, null, null, null], harp: [62, 67, 71, 67, 62, 67, 71, 67] },
  { bass: 41, chord: [53, 57, 60, 64], ocarina: [88, 86, 84, null, 83, 81, 79, null], harp: [60, 65, 69, 65, 60, 65, 69, 65] },
  { bass: 40, chord: [52, 55, 59, 62], ocarina: [77, 76, 74, null, 76, null, 79, null], harp: [59, 64, 67, 64, 59, 64, 67, 64] },
  { bass: 38, chord: [50, 53, 57, 64], ocarina: [76, 77, 79, null, 81, null, 79, null], harp: [57, 62, 65, 62, 57, 62, 65, 62] },
  { bass: 45, chord: [57, 60, 64, 69], ocarina: [76, null, null, null, null, null, null, null], harp: [64, 69, 72, 69, 64, 69, 72, 69] },
];

// Deep atmospheric dungeon & boss progression (E Phrygian / A Minor)
const FOREST_DUNGEON_BARS: ForestBar[] = [
  { bass: 40, chord: [52, 55, 59], ocarina: [76, null, 77, null, 76, null, 72, null], harp: [52, 59, 64, 59, 52, 59, 64, 59] },
  { bass: 41, chord: [53, 57, 60], ocarina: [74, null, null, 72, 71, null, null, null], harp: [53, 60, 65, 60, 53, 60, 65, 60] },
  { bass: 38, chord: [50, 53, 57], ocarina: [72, null, 74, null, 76, null, 79, null], harp: [50, 57, 62, 57, 50, 57, 62, 57] },
  { bass: 40, chord: [52, 55, 59], ocarina: [77, null, 76, null, 71, null, null, null], harp: [52, 59, 64, 59, 52, 59, 64, 59] },
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Independent audio & spatial SFX controller for El Bosque Perdido.
 * Attempts to stream LOST_FOREST_SOUNDTRACK_URL if available and automatically falls
 * back to an enchanted procedural Web Audio woodland soundtrack (ocarina, harp, moss pad)
 * whenever the asset is missing or unavailable.
 */
export class LostForestAudio {
  private audioEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBusGain: GainNode | null = null;
  private musicDryIn: GainNode | null = null;
  private windGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private fadeTimer: number | null = null;
  private fadeTarget: number | null = null;
  private birdTimer: number | null = null;
  private cricketTimer: number | null = null;
  private musicSchedulerTimer: number | null = null;
  private nextBarTime = 0;
  private barIndex = 0;
  private useSynthFallback = false;
  private started = false;
  private currentRegion: LostForestRegionId = 'sendero';
  private lastWindTarget = -1;
  private lastWaterTarget = -1;
  private disposed = false;
  private targetMusicVol = 0.95;
  private unlocked = false;
  private unlockHandler: (() => void) | null = null;
  private unsubscribeAudioSettings: (() => void) | null = null;

  private shouldPlayMusic(): boolean {
    return isSoundEnabled() && isMusicEnabled();
  }

  private ensureOriginalAudioEl(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || this.disposed || this.useSynthFallback) return null;
    if (!this.audioEl) {
      const el = new Audio(LOST_FOREST_SOUNDTRACK_URL);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.addEventListener('error', () => {
        console.warn('[LostForestAudio] Original soundtrack failed to load, switching to fallback:', LOST_FOREST_SOUNDTRACK_URL);
        this.activateSynthFallback();
      });
      this.audioEl = el;
    }
    return this.audioEl;
  }

  /**
   * Call synchronously as early as possible (before async fetches) while the
   * user click gesture is still active so both HTMLAudio and Web Audio unlock immediately.
   */
  public prepare() {
    if (this.disposed) return;
    this.ensureOriginalAudioEl();
    this.ensureCtx();
    this.bindUnlock();
    // Kick off original soundtrack pre-roll synchronously under the click gesture
    if (this.shouldPlayMusic() && this.audioEl && this.audioEl.paused && !this.useSynthFallback) {
      void this.audioEl.play().catch((err) => {
        if (this.audioEl?.error || (err instanceof DOMException && err.name === 'NotSupportedError')) {
          this.activateSynthFallback();
        }
      });
    }
    // Detect Vite/SPA HTML fallback immediately when the MP3 file is absent on the server
    if (typeof fetch === 'function' && !this.useSynthFallback) {
      void fetch(LOST_FOREST_SOUNDTRACK_URL, { method: 'HEAD' })
        .then((res) => {
          if (this.disposed || this.useSynthFallback) return;
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (!res.ok || ct.includes('text/html')) {
            console.warn('[LostForestAudio] Original soundtrack unavailable (status/type):', res.status, ct);
            this.activateSynthFallback();
          }
        })
        .catch(() => {
          // Network check failed; keep waiting on HTMLAudio error handler
        });
    }
  }

  public start() {
    if (this.disposed) return;
    this.started = true;
    if (!this.unsubscribeAudioSettings) {
      this.unsubscribeAudioSettings = subscribeAudioSettings(() => {
        this.syncMute();
      });
    }
    this.ensureOriginalAudioEl();
    this.ensureCtx();
    this.syncMute();
    this.bindUnlock();
    this.startAmbienceLoops();
    if (this.useSynthFallback && this.shouldPlayMusic()) {
      this.ensureSynthScheduler();
    }
  }

  private activateSynthFallback() {
    if (this.disposed || this.useSynthFallback) return;
    this.useSynthFallback = true;
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.fadeTarget = null;
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.src = '';
      } catch {
        // ignore
      }
      this.audioEl = null;
    }
    this.ensureCtx();
    if (this.started && this.shouldPlayMusic()) {
      this.ensureSynthScheduler();
    }
  }

  private bindUnlock() {
    if (this.unlocked || this.unlockHandler) return;
    const unlock = () => {
      if (this.disposed) return;
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().then(() => {
          if (this.started && this.useSynthFallback && this.shouldPlayMusic()) {
            this.tickMusicScheduler();
          }
        }).catch(() => {});
      } else if (this.started && this.useSynthFallback && this.shouldPlayMusic()) {
        this.tickMusicScheduler();
      }

      const audioEl = this.ensureOriginalAudioEl();
      if (!this.useSynthFallback && this.shouldPlayMusic() && audioEl && audioEl.paused) {
        void audioEl
          .play()
          .then(() => {
            if (this.started) this.fadeMusicTo(this.targetMusicVol);
            this.maybeFinishUnlock();
          })
          .catch((err) => {
            if (this.audioEl?.error || (err instanceof DOMException && err.name === 'NotSupportedError')) {
              this.activateSynthFallback();
              this.maybeFinishUnlock();
            }
          });
      } else {
        this.maybeFinishUnlock();
      }
    };
    this.unlockHandler = unlock;
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });

    if (this.started && !this.useSynthFallback && this.shouldPlayMusic() && this.audioEl) {
      void this.audioEl
        .play()
        .then(() => {
          this.fadeMusicTo(this.targetMusicVol);
          this.maybeFinishUnlock();
        })
        .catch((err) => {
          if (this.audioEl?.error || (err instanceof DOMException && err.name === 'NotSupportedError')) {
            this.activateSynthFallback();
            this.maybeFinishUnlock();
          }
        });
    }
  }

  private maybeFinishUnlock() {
    if (this.disposed || this.unlocked) return;
    const ctxReady = !this.ctx || this.ctx.state === 'running';
    const musicReady =
      !this.shouldPlayMusic() ||
      this.useSynthFallback ||
      (this.audioEl !== null && !this.audioEl.paused);
    if (ctxReady && musicReady) {
      this.unlocked = true;
      if (this.unlockHandler) {
        window.removeEventListener('pointerdown', this.unlockHandler, true);
        window.removeEventListener('touchstart', this.unlockHandler, true);
        window.removeEventListener('keydown', this.unlockHandler, true);
        this.unlockHandler = null;
      }
    }
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined' || this.disposed) return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = isSoundEnabled() ? 0.65 : 0;
      this.masterGain.connect(this.ctx.destination);
      this.buildMusicBus();
      this.buildAmbientBeds();
    }
    if (this.ctx.state === 'suspended' && isSoundEnabled()) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildMusicBus() {
    if (!this.ctx || !this.masterGain || this.musicDryIn) return;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = this.shouldPlayMusic() ? 0.78 : 0;
    bus.connect(this.masterGain);
    this.musicBusGain = bus;

    const dry = ctx.createGain();
    dry.gain.value = 1;
    dry.connect(bus);

    // Enchanted forest echo reverb tail
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.34;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.value = 1550;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;

    dry.connect(delay);
    delay.connect(echoLp);
    echoLp.connect(fb);
    fb.connect(delay);
    echoLp.connect(wet);
    wet.connect(bus);

    this.musicDryIn = dry;
  }

  private buildAmbientBeds() {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 2.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04;
      data[i] = last * 1.9;
    }

    // Gentle forest wind bed
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windBp = ctx.createBiquadFilter();
    windBp.type = 'bandpass';
    windBp.frequency.value = 340;
    windBp.Q.value = 0.8;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.022;
    windSrc.connect(windBp);
    windBp.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // Soft water / waterfall ambience modulated by proximity
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = buf;
    waterSrc.loop = true;
    const waterLp = ctx.createBiquadFilter();
    waterLp.type = 'bandpass';
    waterLp.frequency.value = 920;
    waterLp.Q.value = 0.6;
    this.waterGain = ctx.createGain();
    this.waterGain.gain.value = 0;
    waterSrc.connect(waterLp);
    waterLp.connect(this.waterGain);
    this.waterGain.connect(this.masterGain);
    waterSrc.start();
  }

  private ensureSynthScheduler() {
    if (this.disposed || !this.useSynthFallback || !this.shouldPlayMusic()) return;
    const ctx = this.ensureCtx();
    if (ctx && ctx.state === 'running') {
      this.tickMusicScheduler();
    }
    if (this.musicSchedulerTimer === null) {
      this.musicSchedulerTimer = window.setInterval(() => {
        this.tickMusicScheduler();
      }, 220);
    }
  }

  private stopSynthScheduler() {
    if (this.musicSchedulerTimer !== null) {
      window.clearInterval(this.musicSchedulerTimer);
      this.musicSchedulerTimer = null;
    }
  }

  private tickMusicScheduler() {
    if (this.disposed || !this.started || !this.useSynthFallback || !this.shouldPlayMusic() || document.hidden) return;
    const ctx = this.ensureCtx();
    if (!ctx || !this.musicDryIn || ctx.state !== 'running') return;

    if (this.nextBarTime < ctx.currentTime - 0.35) {
      this.nextBarTime = ctx.currentTime + 0.06;
    }
    const horizon = ctx.currentTime + 0.85;
    while (this.nextBarTime < horizon) {
      const dur = this.scheduleForestBar(ctx, this.musicDryIn, this.barIndex, this.nextBarTime);
      this.barIndex++;
      this.nextBarTime += dur;
    }
  }

  private playOcarinaNote(ctx: AudioContext, dest: AudioNode, midi: number, t: number, dur: number, gain: number) {
    const f = midiToHz(midi);
    const osc = ctx.createOscillator();
    const breath = ctx.createOscillator();
    const breathGain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t);
    breath.type = 'triangle';
    breath.frequency.setValueAtTime(f * 2, t);
    breathGain.gain.setValueAtTime(0.065, t);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(4.8, t);
    lfoGain.gain.setValueAtTime(1.9, t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.032);
    env.gain.setValueAtTime(gain * 0.78, t + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(env);
    breath.connect(breathGain);
    breathGain.connect(env);
    env.connect(dest);

    osc.start(t);
    breath.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.04);
    breath.stop(t + dur + 0.04);
    lfo.stop(t + dur + 0.04);
  }

  private playHarpPluck(ctx: AudioContext, dest: AudioNode, midi: number, t: number, dur: number, gain: number) {
    const f = midiToHz(midi);
    const osc = ctx.createOscillator();
    const over = ctx.createOscillator();
    const overGain = ctx.createGain();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, t);
    over.type = 'sine';
    over.frequency.setValueAtTime(f * 2, t);
    overGain.gain.setValueAtTime(0.18, t);
    overGain.gain.exponentialRampToValueAtTime(0.01, t + Math.min(0.28, dur * 0.6));

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.012);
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

  private playMossPad(ctx: AudioContext, dest: AudioNode, midi: number, t: number, dur: number, gain: number) {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToHz(midi), t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + Math.min(0.45, dur * 0.3));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp);
    lp.connect(env);
    env.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private scheduleForestBar(ctx: AudioContext, dest: AudioNode, barIdx: number, startTime: number): number {
    const isDarkArea =
      this.currentRegion === 'camara_final' || this.currentRegion.startsWith('dungeon_');
    const bars = isDarkArea ? FOREST_DUNGEON_BARS : FOREST_OVERWORLD_BARS;
    const barDur = isDarkArea ? 3.2 : 2.68;
    const step = barDur / 8;
    const data = bars[barIdx % bars.length];
    const volScale = this.currentRegion === 'camara_final' ? 0.78 : this.currentRegion === 'hadas' ? 1.08 : 1.0;

    // Warm moss pad chords
    data.chord.forEach((n, idx) => {
      this.playMossPad(ctx, dest, n, startTime + idx * 0.025, barDur * 0.94, 0.024 * volScale);
    });

    // Deep woodland pizzicato / bass pulse
    this.playMossPad(ctx, dest, data.bass, startTime, step * 3.8, 0.058 * volScale);
    this.playMossPad(ctx, dest, data.bass + 7, startTime + step * 4, step * 3.2, 0.04 * volScale);

    // Delicate woodland harp arpeggio
    data.harp.forEach((note, sIdx) => {
      if (note !== null) {
        this.playHarpPluck(ctx, dest, note, startTime + sIdx * step, step * 2.1, 0.022 * volScale);
      }
    });

    // Enchanted ocarina / woodland flute lead
    data.ocarina.forEach((note, sIdx) => {
      if (note !== null) {
        const nextIdx = data.ocarina.findIndex((m, idx) => idx > sIdx && m !== null);
        const span = nextIdx >= 0 ? (nextIdx - sIdx) * step : (8 - sIdx) * step;
        const dur = Math.max(step * 0.85, Math.min(step * 3.2, span * 0.94));
        this.playOcarinaNote(ctx, dest, note, startTime + sIdx * step, dur, 0.046 * volScale);
      }
    });

    return barDur;
  }

  private startAmbienceLoops() {
    if (this.birdTimer !== null) return;
    this.birdTimer = window.setInterval(() => {
      if (this.disposed || !isSoundEnabled() || document.hidden) return;
      if (this.currentRegion === 'dungeon_raices' || this.currentRegion === 'dungeon_niebla' || this.currentRegion === 'camara_final') return;
      if (Math.random() < 0.48) this.playBirdChirp();
    }, 3600);

    this.cricketTimer = window.setInterval(() => {
      if (this.disposed || !isSoundEnabled() || document.hidden) return;
      if (this.currentRegion === 'camara_final') return;
      if (Math.random() < 0.35) this.playCricket();
    }, 4800);
  }

  public setRegion(region: LostForestRegionId, waterProximity = 0) {
    this.currentRegion = region;
    // Lower soundtrack subtly inside boss chamber/dungeons so SFX & tension shine
    const nextVol =
      region === 'camara_final'
        ? 0.72
        : region.startsWith('dungeon_')
          ? 0.78
          : region === 'hadas'
            ? 1.0
            : 0.95;
    const targetChanged = Math.abs(this.targetMusicVol - nextVol) >= 0.005;
    this.targetMusicVol = nextVol;
    if (this.shouldPlayMusic() && !this.useSynthFallback && this.audioEl) {
      const needsFade =
        targetChanged ||
        (!this.audioEl.paused && this.fadeTimer === null && Math.abs(this.audioEl.volume - nextVol) >= 0.02);
      if (needsFade) {
        this.fadeMusicTo(nextVol);
      }
    }
    if (this.ctx && this.windGain && this.waterGain) {
      const now = this.ctx.currentTime;
      const windTarget = region.startsWith('dungeon_') ? 0.012 : region === 'pantano' ? 0.032 : 0.022;
      if (Math.abs(windTarget - this.lastWindTarget) >= 0.002) {
        this.lastWindTarget = windTarget;
        this.windGain.gain.setTargetAtTime(windTarget, now, 0.35);
      }
      const waterTarget = Math.min(0.065, Math.max(0, waterProximity) * 0.065);
      if (Math.abs(waterTarget - this.lastWaterTarget) >= 0.004) {
        this.lastWaterTarget = waterTarget;
        this.waterGain.gain.setTargetAtTime(waterTarget, now, 0.25);
      }
    }
    if (this.started && this.useSynthFallback && this.shouldPlayMusic()) {
      this.ensureSynthScheduler();
    }
  }

  public syncMute() {
    const soundOn = isSoundEnabled();
    const musicOn = this.shouldPlayMusic();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(soundOn ? 0.65 : 0, this.ctx.currentTime, 0.15);
    }
    if (this.musicBusGain && this.ctx) {
      this.musicBusGain.gain.setTargetAtTime(musicOn ? 0.78 : 0, this.ctx.currentTime, 0.15);
    }

    if (this.useSynthFallback) {
      if (musicOn && this.started) {
        this.ensureSynthScheduler();
      } else {
        this.stopSynthScheduler();
      }
      return;
    }

    if (!this.audioEl) return;
    if (!musicOn) {
      this.fadeMusicTo(0, true);
      this.audioEl.pause();
    } else if (this.audioEl.paused && !this.disposed) {
      void this.audioEl
        .play()
        .then(() => this.fadeMusicTo(this.targetMusicVol))
        .catch((err) => {
          if (this.audioEl?.error || (err instanceof DOMException && err.name === 'NotSupportedError')) {
            this.activateSynthFallback();
          }
        });
    } else {
      this.fadeMusicTo(this.targetMusicVol);
    }
  }

  private fadeMusicTo(target: number, instant = false) {
    const clampedTarget = Math.max(0, Math.min(1, target));
    if (!this.audioEl) {
      if (this.fadeTimer !== null) {
        window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
      this.fadeTarget = null;
      return;
    }
    if (!instant && this.fadeTimer !== null && this.fadeTarget !== null && Math.abs(this.fadeTarget - clampedTarget) < 0.005) {
      return;
    }
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.fadeTarget = null;
    if (instant || Math.abs(this.audioEl.volume - clampedTarget) < 0.015) {
      this.audioEl.volume = clampedTarget;
      return;
    }
    this.fadeTarget = clampedTarget;
    this.fadeTimer = window.setInterval(() => {
      if (!this.audioEl || this.disposed) {
        if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        this.fadeTarget = null;
        return;
      }
      const cur = this.audioEl.volume;
      const diff = clampedTarget - cur;
      if (Math.abs(diff) < 0.015) {
        this.audioEl.volume = clampedTarget;
        if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        this.fadeTarget = null;
      } else {
        this.audioEl.volume = Math.max(0, Math.min(1, cur + diff * 0.22));
      }
    }, 55);
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    delay = 0,
    pan = 0,
  ) {
    if (!isSoundEnabled() || this.disposed) return;
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freq), t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.014, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      osc.connect(g);
      g.connect(p);
      p.connect(this.masterGain);
    } else {
      osc.connect(g);
      g.connect(this.masterGain);
    }
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private playBirdChirp() {
    const pan = Math.random() * 1.6 - 0.8;
    const f0 = 1650 + Math.random() * 680;
    this.tone(f0, f0 * 1.28, 0.09, 'sine', 0.024, 0, pan);
    this.tone(f0 * 1.18, f0 * 0.88, 0.11, 'sine', 0.02, 0.12, pan);
  }

  private playCricket() {
    const pan = Math.random() * 1.6 - 0.8;
    for (let i = 0; i < 3; i++) {
      this.tone(3600, 3450, 0.04, 'sine', 0.01, i * 0.075, pan);
    }
  }

  public sfxStep(surface: 'grass' | 'stone' | 'water' | 'wood') {
    const jitter = (Math.random() - 0.5) * 18;
    if (surface === 'water') {
      this.tone(240 + jitter, 110, 0.09, 'triangle', 0.06, 0, (Math.random() - 0.5) * 0.1);
    } else if (surface === 'stone') {
      this.tone(185 + jitter, 90, 0.055, 'triangle', 0.065, 0, 0);
    } else if (surface === 'wood') {
      this.tone(140 + jitter, 68, 0.065, 'sawtooth', 0.045, 0, 0);
    } else {
      this.tone(110 + jitter, 58, 0.05, 'sine', 0.055, 0, 0);
    }
  }

  public sfxSwing(heavy = false) {
    this.tone(heavy ? 185 : 320, heavy ? 70 : 120, heavy ? 0.22 : 0.13, 'triangle', heavy ? 0.14 : 0.09);
  }

  public sfxHit(pan = 0, heavy = false) {
    this.tone(heavy ? 130 : 210, 48, heavy ? 0.2 : 0.12, 'sawtooth', heavy ? 0.22 : 0.15, 0, pan);
    this.tone(heavy ? 480 : 680, 260, 0.07, 'square', 0.05, 0.01, pan);
  }

  public sfxBlock() {
    this.tone(420, 220, 0.1, 'triangle', 0.16);
    this.tone(920, 620, 0.08, 'sine', 0.09, 0.01);
  }

  public sfxBow() {
    this.tone(280, 620, 0.09, 'triangle', 0.11);
    this.tone(140, 88, 0.12, 'sine', 0.08, 0.02);
  }

  public sfxRelic() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, f * 1.04, 0.34, 'sine', 0.09, i * 0.05);
    });
  }

  public sfxChestOpen() {
    [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
      this.tone(f, f, i === 4 ? 0.55 : 0.2, 'triangle', 0.11, i * 0.085);
    });
  }

  public sfxPickup() {
    this.tone(698.46, 880, 0.11, 'sine', 0.09);
    this.tone(1046.5, 1318.5, 0.16, 'sine', 0.08, 0.06);
  }

  public sfxPuzzleSwitch() {
    this.tone(110, 82, 0.28, 'sawtooth', 0.1);
    this.tone(523.25, 659.25, 0.22, 'triangle', 0.11, 0.12);
  }

  public sfxPortal() {
    this.tone(220, 440, 0.32, 'sine', 0.1);
    this.tone(330, 660, 0.36, 'triangle', 0.08, 0.06);
  }

  public sfxHurt() {
    this.tone(210, 72, 0.18, 'sawtooth', 0.16);
    this.tone(110, 45, 0.22, 'triangle', 0.14, 0.03);
  }

  public sfxNpcBlip(pitch = 420) {
    this.tone(pitch, pitch * 1.08, 0.065, 'triangle', 0.055);
  }

  public sfxBossPhase() {
    this.tone(92, 42, 0.65, 'sawtooth', 0.18);
    this.tone(185, 138, 0.55, 'triangle', 0.14, 0.08);
    this.tone(370, 277, 0.48, 'sine', 0.1, 0.18);
  }

  public sfxVictory() {
    [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => {
      this.tone(f, f, i === 5 ? 0.95 : 0.28, 'triangle', 0.12, i * 0.11);
    });
  }

  public dispose() {
    this.disposed = true;
    this.unsubscribeAudioSettings?.();
    this.unsubscribeAudioSettings = null;
    this.stopSynthScheduler();
    if (this.unlockHandler) {
      window.removeEventListener('pointerdown', this.unlockHandler, true);
      window.removeEventListener('touchstart', this.unlockHandler, true);
      window.removeEventListener('keydown', this.unlockHandler, true);
      this.unlockHandler = null;
    }
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.fadeTarget = null;
    if (this.birdTimer !== null) {
      window.clearInterval(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.cricketTimer !== null) {
      window.clearInterval(this.cricketTimer);
      this.cricketTimer = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.musicBusGain = null;
    this.musicDryIn = null;
    this.windGain = null;
    this.waterGain = null;
  }
}
