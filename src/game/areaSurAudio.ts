// Zero-asset procedural Web Audio soundscape & SFX for Centro Comercial Área Sur

export class AreaSurAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambienceGain: GainNode | null = null;
  private started = false;

  public unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.started) {
      this.started = true;
      this.startAmbience();
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(m ? 0 : 0.025, this.ctx.currentTime, 0.25);
    }
  }

  private startAmbience() {
    if (!this.ctx) return;
    try {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 1.4;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      const gain = this.ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.025;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
      this.ambienceGain = gain;
    } catch {
      // Ignore audio init errors
    }
  }

  public playChime(freq = 660, duration = 0.22) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + duration * 0.4);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    } catch {
      // ignore
    }
  }

  public playPurchase() {
    this.playChime(784, 0.16);
    setTimeout(() => this.playChime(1046, 0.24), 85);
  }

  public playElevatorDing() {
    this.playChime(880, 0.45);
    setTimeout(() => this.playChime(660, 0.5), 210);
  }

  public playSlidingDoor() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.35);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(420, t);
      filt.frequency.exponentialRampToValueAtTime(1100, t + 0.3);
      const g = this.ctx.createGain();
      g.gain.value = 0.05;
      src.connect(filt);
      filt.connect(g);
      g.connect(this.ctx.destination);
      src.start(t);
    } catch {
      // ignore
    }
  }

  public playBowlingRoll() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(92, t);
      osc.frequency.linearRampToValueAtTime(64, t + 1.1);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 1.2);
    } catch {
      // ignore
    }
  }

  public playPinCrash(count: number) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || count <= 0) return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.45);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp((-i / len) * 5.2);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = 720;
      const g = this.ctx.createGain();
      g.gain.value = Math.min(0.18, 0.045 + count * 0.015);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.ctx.destination);
      src.start(t);
      // Knock wood resonance
      this.playChime(320 + Math.random() * 140, 0.12);
    } catch {
      // ignore
    }
  }

  public playEat() {
    this.playChime(440, 0.12);
    setTimeout(() => this.playChime(554, 0.16), 110);
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.ambienceGain = null;
    this.started = false;
  }
}
