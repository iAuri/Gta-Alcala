import { isSoundEnabled } from '../lib/audio.ts';
import { LOST_FOREST_SOUNDTRACK_URL, type LostForestRegionId } from '../shared/lostForest.ts';

/**
 * Independent audio & spatial SFX controller for El Bosque Perdido.
 * Streams the attached serene forest soundtrack without overlapping GTA-Alcalá's music,
 * layers subtle procedural woodland breeze/birds/crickets/water ambience, and provides
 * stereo-panned distance-attenuated 3D sound effects.
 */
export class LostForestAudio {
  private audioEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private fadeTimer: number | null = null;
  private birdTimer: number | null = null;
  private cricketTimer: number | null = null;
  private currentRegion: LostForestRegionId = 'sendero';
  private disposed = false;
  private targetMusicVol = 0.34;
  private unlocked = false;

  public start() {
    if (this.disposed) return;
    if (!this.audioEl) {
      const el = new Audio(LOST_FOREST_SOUNDTRACK_URL);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      this.audioEl = el;
    }
    this.ensureCtx();
    this.syncMute();
    this.bindUnlock();
    this.startAmbienceLoops();
  }

  private bindUnlock() {
    if (this.unlocked) return;
    const unlock = () => {
      if (this.disposed) return;
      this.unlocked = true;
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (isSoundEnabled() && this.audioEl && this.audioEl.paused) {
        void this.audioEl.play().then(() => this.fadeMusicTo(this.targetMusicVol)).catch(() => {});
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    // Also attempt immediate play (works if user just clicked the entrance button)
    if (isSoundEnabled() && this.audioEl) {
      void this.audioEl
        .play()
        .then(() => {
          this.unlocked = true;
          this.fadeMusicTo(this.targetMusicVol);
        })
        .catch(() => {});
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
      this.masterGain.gain.value = isSoundEnabled() ? 0.5 : 0;
      this.masterGain.connect(this.ctx.destination);
      this.buildAmbientBeds();
    }
    if (this.ctx.state === 'suspended' && isSoundEnabled()) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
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
    this.windGain.gain.value = 0.045;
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
        ? 0.22
        : region.startsWith('dungeon_')
          ? 0.25
          : region === 'hadas'
            ? 0.38
            : 0.34;
    this.targetMusicVol = nextVol;
    if (isSoundEnabled()) {
      this.fadeMusicTo(nextVol);
    }
    if (this.ctx && this.windGain && this.waterGain) {
      const now = this.ctx.currentTime;
      const windTarget = region.startsWith('dungeon_') ? 0.02 : region === 'pantano' ? 0.065 : 0.045;
      this.windGain.gain.setTargetAtTime(windTarget, now, 0.35);
      const waterTarget = Math.min(0.11, Math.max(0, waterProximity) * 0.11);
      this.waterGain.gain.setTargetAtTime(waterTarget, now, 0.25);
    }
  }

  public syncMute() {
    const enabled = isSoundEnabled();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.5 : 0, this.ctx.currentTime, 0.15);
    }
    if (!this.audioEl) return;
    if (!enabled) {
      this.fadeMusicTo(0, true);
      this.audioEl.pause();
    } else if (this.audioEl.paused && !this.disposed) {
      void this.audioEl.play().then(() => this.fadeMusicTo(this.targetMusicVol)).catch(() => {});
    } else {
      this.fadeMusicTo(this.targetMusicVol);
    }
  }

  private fadeMusicTo(target: number, instant = false) {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (!this.audioEl) return;
    if (instant) {
      this.audioEl.volume = Math.max(0, Math.min(1, target));
      return;
    }
    this.fadeTimer = window.setInterval(() => {
      if (!this.audioEl || this.disposed) {
        if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
        return;
      }
      const cur = this.audioEl.volume;
      const diff = target - cur;
      if (Math.abs(diff) < 0.015) {
        this.audioEl.volume = Math.max(0, Math.min(1, target));
        if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      } else {
        this.audioEl.volume = Math.max(0, Math.min(1, cur + diff * 0.18));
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
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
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
    this.windGain = null;
    this.waterGain = null;
  }
}
