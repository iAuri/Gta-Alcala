export type DoomVocalKind =
  | 'shriek'
  | 'weeping_shriek'
  | 'mournful_wail'
  | 'mimic_cry'
  | 'scream'
  | 'cry'
  | 'moan'
  | 'growl'
  | 'breath'
  | 'detect'
  | 'attack';

export type WireVocalKind =
  | 'screech'
  | 'chitter'
  | 'whisper_sob'
  | 'static_warn'
  | 'lunge'
  | 'scratch';

export type AmbienceParams = {
  doomDist: number;
  doomX: number;
  doomZ: number;
  doomChasing: boolean;
  doomMoving: boolean;
  wireDist: number;
  wireX: number;
  wireZ: number;
  wireChasing: boolean;
  wireMoving: boolean;
  flickerAmount: number;
  hiding: boolean;
  tension01: number;
  stamina01: number;
  nowSec: number;
};

/**
 * Spatialized 3D Web Audio horror engine for Las BackDooms.
 * - Real 3D PannerNode (HRTF) + algorithmic damp-corridor ConvolverNode reverb
 * - Exterior lowpass muffling bus when hiding inside slatted steel lockers
 * - Completely separate vocal libraries for Mr. Doom vs El Alambre
 */
export class BackdoomsAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private exteriorBus: GainNode | null = null;
  private exteriorFilter: BiquadFilterNode | null = null;
  private interiorBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;

  private humGain: GainNode | null = null;
  private doomDroneGain: GainNode | null = null;
  private doomDroneOsc: OscillatorNode | null = null;
  private wireStaticGain: GainNode | null = null;
  private wireStaticFilter: BiquadFilterNode | null = null;
  private wireStaticSrc: AudioBufferSourceNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private distCurve: Float32Array | null = null;
  private muted = false;
  private started = false;
  private hiding = false;
  private silenceUntilSec = 0;

  private nextAmbientAt = 0;
  private nextHeartbeatAt = 0;
  private nextBreathAt = 0;
  private nextDoomStepAt = 0;
  private nextWireStepAt = 0;
  private lastPlayerStepAt = 0;
  private lastDoomVocalPick = -1;
  private lastWireVocalPick = -1;

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted() {
    return this.muted;
  }

  public setHiding(hiding: boolean) {
    this.hiding = hiding;
    if (!this.exteriorFilter || !this.ctx) return;
    const t = this.ctx.currentTime;
    // Steel locker heavily muffles high frequencies of exterior monsters & hum
    this.exteriorFilter.frequency.setTargetAtTime(hiding ? 440 : 18500, t, 0.14);
    this.exteriorFilter.Q.setTargetAtTime(hiding ? 0.9 : 0.5, t, 0.14);
  }

  public setListener(x: number, z: number, yaw: number) {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    // yaw 0 faces -Z
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const t = this.ctx.currentTime;
    try {
      if (listener.positionX) {
        listener.positionX.setTargetAtTime(x, t, 0.03);
        listener.positionY.setTargetAtTime(1.7, t, 0.03);
        listener.positionZ.setTargetAtTime(z, t, 0.03);
        listener.forwardX.setTargetAtTime(fx, t, 0.03);
        listener.forwardY.setTargetAtTime(0, t, 0.03);
        listener.forwardZ.setTargetAtTime(fz, t, 0.03);
        listener.upX.setTargetAtTime(0, t, 0.03);
        listener.upY.setTargetAtTime(1, t, 0.03);
        listener.upZ.setTargetAtTime(0, t, 0.03);
      } else {
        listener.setPosition?.(x, 1.7, z);
        listener.setOrientation?.(fx, 0, fz, 0, 1, 0);
      }
    } catch {
      // ignore older Web Audio quirks
    }
  }

  public start() {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4.5;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.22;
      this.compressor = compressor;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.78;
      compressor.connect(master);
      master.connect(ctx.destination);
      this.masterGain = master;

      // Exterior world bus -> lowpass muffle filter (drops sharply when hiding inside locker) -> compressor
      const extBus = ctx.createGain();
      extBus.gain.value = 1.0;
      const extFilter = ctx.createBiquadFilter();
      extFilter.type = 'lowpass';
      extFilter.frequency.value = this.hiding ? 440 : 18500;
      extFilter.Q.value = 0.5;
      extBus.connect(extFilter);
      extFilter.connect(compressor);
      this.exteriorBus = extBus;
      this.exteriorFilter = extFilter;

      // Interior bus (player breathing, heartbeat, locker latch) bypasses exterior muffling
      const intBus = ctx.createGain();
      intBus.gain.value = 1.0;
      intBus.connect(compressor);
      this.interiorBus = intBus;

      // Algorithmic damp corridor reverb impulse (1.55s stereo)
      const reverb = ctx.createConvolver();
      reverb.buffer = this.buildCorridorImpulse(ctx, 1.55);
      const revSend = ctx.createGain();
      revSend.gain.value = 0.34;
      revSend.connect(reverb);
      reverb.connect(extBus);
      this.reverbNode = reverb;
      this.reverbSend = revSend;

      // Pre-generate 2.5s white noise buffer
      const bufLen = Math.floor(ctx.sampleRate * 2.5);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // 1. Iconic fluorescent ballast hum (60 Hz + 120 Hz + subtle 180 Hz buzz)
      const humGain = ctx.createGain();
      humGain.gain.value = 0.045;
      const humFilter = ctx.createBiquadFilter();
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 280;
      humGain.connect(humFilter);
      humFilter.connect(extBus);
      this.humGain = humGain;

      for (const [freq, amp] of [
        [60, 0.5],
        [120, 0.32],
        [180, 0.14],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = freq === 180 ? 'sawtooth' : 'sine';
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = amp;
        osc.connect(g);
        g.connect(humGain);
        osc.start();
      }

      // 2. Mr. Doom deep sub-bass dread drone
      const doomOsc = ctx.createOscillator();
      doomOsc.type = 'sawtooth';
      doomOsc.frequency.value = 39;
      const doomFilter = ctx.createBiquadFilter();
      doomFilter.type = 'lowpass';
      doomFilter.frequency.value = 110;
      const doomGain = ctx.createGain();
      doomGain.gain.value = 0.0;
      doomOsc.connect(doomFilter);
      doomFilter.connect(doomGain);
      doomGain.connect(intBus);
      doomOsc.start();
      this.doomDroneOsc = doomOsc;
      this.doomDroneGain = doomGain;

      // 3. El Alambre eerie radio-static / wire-interference bed (loops continuously, modulated by proximity)
      const stSrc = ctx.createBufferSource();
      stSrc.buffer = buf;
      stSrc.loop = true;
      const stFilter = ctx.createBiquadFilter();
      stFilter.type = 'bandpass';
      stFilter.frequency.value = 1850;
      stFilter.Q.value = 2.6;
      const stGain = ctx.createGain();
      stGain.gain.value = 0.0;
      stSrc.connect(stFilter);
      stFilter.connect(stGain);
      stGain.connect(intBus);
      stSrc.start();
      this.wireStaticSrc = stSrc;
      this.wireStaticFilter = stFilter;
      this.wireStaticGain = stGain;

      this.started = true;
      this.distCurve = this.makeDistortionCurve(34);
      this.nextAmbientAt = ctx.currentTime + 4 + Math.random() * 5;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // gracefully degrade if audio blocked
    }
  }

  private makeDistortionCurve(amount: number): Float32Array {
    const n = 2048;
    const curve = new Float32Array(n);
    const deg = Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  /**
   * Abrupt dead-silence drop (1.0–1.4s) right before a major scare or weeping shriek
   * to maximize psychological tension like Backrooms / analog horror games.
   */
  public triggerSilenceDrop(durationSec = 1.1) {
    if (!this.ctx || !this.humGain) return;
    const t = this.ctx.currentTime;
    this.silenceUntilSec = t + durationSec;
    this.humGain.gain.setTargetAtTime(0.0005, t, 0.04);
    this.doomDroneGain?.gain.setTargetAtTime(0.0005, t, 0.05);
    this.wireStaticGain?.gain.setTargetAtTime(0.0005, t, 0.05);
  }

  private buildCorridorImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.7);
        // Subtle metallic corridor slapback spikes
        const early =
          i === Math.floor(ctx.sampleRate * (0.042 + ch * 0.013)) ||
          i === Math.floor(ctx.sampleRate * (0.095 + ch * 0.019))
            ? 0.55
            : 0;
        d[i] = ((Math.random() * 2 - 1) * env * 0.65 + early * env);
      }
    }
    return impulse;
  }

  public updateAmbience(params: AmbienceParams) {
    if (!this.ctx || !this.humGain || !this.doomDroneGain || !this.doomDroneOsc) return;
    if (this.muted) return;
    const t = this.ctx.currentTime;

    const inSilenceDrop = t < this.silenceUntilSec;
    // Slight electric hum wobble synced with flickering lights (silenced during pre-scare drop)
    const targetHum = inSilenceDrop ? 0.0005 : 0.04 + Math.min(0.05, params.flickerAmount * 0.045);
    this.humGain.gain.setTargetAtTime(targetHum, t, 0.06);

    // Mr. Doom low sub-bass dread swells within 42m
    const doomProx = Math.max(0, Math.min(1, 1 - params.doomDist / 42));
    const targetDoom = inSilenceDrop ? 0.0005 : doomProx * doomProx * (params.doomChasing ? 0.24 : 0.13);
    this.doomDroneGain.gain.setTargetAtTime(targetDoom, t, 0.18);
    this.doomDroneOsc.frequency.setTargetAtTime(params.doomChasing ? 48 : 37, t, 0.22);

    // El Alambre eerie radio-static interference swells within 36m
    if (this.wireStaticGain && this.wireStaticFilter) {
      const wireProx = Math.max(0, Math.min(1, 1 - params.wireDist / 36));
      const crackle = 0.65 + Math.sin(params.nowSec * 31) * 0.35;
      const targetStatic = wireProx * wireProx * (params.wireChasing ? 0.14 : 0.075) * crackle;
      this.wireStaticGain.gain.setTargetAtTime(targetStatic, t, 0.09);
      this.wireStaticFilter.frequency.setTargetAtTime(
        params.wireChasing ? 2450 + Math.sin(params.nowSec * 19) * 850 : 1450,
        t,
        0.1,
      );
    }

    // Spatialized heavy armored Doom footsteps
    if (params.doomMoving && params.doomDist < 38 && params.nowSec >= this.nextDoomStepAt) {
      const interval = params.doomChasing ? 0.33 : 0.68;
      this.nextDoomStepAt = params.nowSec + interval;
      const gain = Math.max(0, 1 - params.doomDist / 40) * (params.doomChasing ? 0.56 : 0.32);
      this.playDoomStep(params.doomX, params.doomZ, gain);
    }

    // Spatialized rapid clicking metallic tendril footsteps for El Alambre
    if (params.wireMoving && params.wireDist < 34 && params.nowSec >= this.nextWireStepAt) {
      const interval = params.wireChasing ? 0.21 : 0.44 + Math.random() * 0.14;
      this.nextWireStepAt = params.nowSec + interval;
      const gain = Math.max(0, 1 - params.wireDist / 36) * (params.wireChasing ? 0.42 : 0.22);
      this.playWireStep(params.wireX, params.wireZ, gain);
    }

    // Accelerating heartbeat driven by nearest threat OR tension while hiding
    const maxThreat = Math.max(
      doomProx * (params.doomChasing ? 1.15 : 0.85),
      Math.max(0, Math.min(1, 1 - params.wireDist / 38)) * (params.wireChasing ? 1.15 : 0.85),
      params.hiding ? params.tension01 * 0.72 : 0,
    );
    if (maxThreat > 0.28 && params.nowSec >= this.nextHeartbeatAt) {
      const clamped = Math.min(1, maxThreat);
      const bpm = 64 + clamped * 96;
      this.nextHeartbeatAt = params.nowSec + 60 / bpm;
      this.playHeartbeat(clamped * (params.hiding ? 0.38 : 0.32));
    }

    // Player breathing when exhausted, hiding, or under high dread
    const breathUrgency = Math.max(
      params.hiding ? 0.48 + maxThreat * 0.4 : 0,
      params.stamina01 < 0.4 ? (0.4 - params.stamina01) * 2.2 : 0,
      maxThreat > 0.55 ? (maxThreat - 0.55) * 1.3 : 0,
    );
    if (breathUrgency > 0.25 && params.nowSec >= this.nextBreathAt) {
      const cd = Math.max(1.35, 3.3 - breathUrgency * 1.7);
      this.nextBreathAt = params.nowSec + cd;
      this.playPlayerBreath(Math.min(1, breathUrgency), params.hiding);
    }

    // Distant environmental corridor groans & eerie knocks
    if (params.nowSec >= this.nextAmbientAt) {
      this.nextAmbientAt = params.nowSec + 6.5 + Math.random() * 9.5;
      const pan = Math.random() * 2 - 1;
      if (Math.random() < 0.5) {
        this.playPipeCreak(pan);
      } else {
        this.playInteriorThud(0.14, pan, 46 + Math.random() * 20);
      }
    }
  }

  public playDoomStep(x: number, z: number, intensity: number) {
    if (!this.ctx || !this.exteriorBus || this.muted || intensity <= 0.01) return;
    const now = this.ctx.currentTime;
    const out = this.createWorldPanner(x, z, 36);

    // Heavy armored boot thump
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(66 + Math.random() * 14, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(Math.min(0.85, intensity), now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.26);

    // Subtle iron chain/plate clink on alternate steps
    if (this.noiseBuffer && Math.random() < 0.58) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1700 + Math.random() * 900;
      bp.Q.value = 6.5;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now + 0.01);
      ng.gain.exponentialRampToValueAtTime(intensity * 0.16, now + 0.025);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      n.start(now + 0.01, Math.random(), 0.16);
    }
  }

  public playWireStep(x: number, z: number, intensity: number) {
    if (!this.ctx || !this.noiseBuffer || !this.exteriorBus || this.muted || intensity <= 0.01) return;
    const now = this.ctx.currentTime;
    const out = this.createWorldPanner(x, z, 32);

    // Dry brittle wire-claw click + scrape
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600 + Math.random() * 1400;
    bp.Q.value = 5.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(Math.min(0.65, intensity * 0.55), now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now, Math.random(), 0.09);

    // Faint hollow wire twang
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280 + Math.random() * 220, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(intensity * 0.14, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(og);
    og.connect(out);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * Distinct Mr. Doom vocalizations: piercing shrieks, rage screams, distorted crying,
   * suffering moans, guttural growls, heavy raspy breaths.
   */
  public playDoomVocal(kind: DoomVocalKind, x: number, z: number, intensity = 0.8) {
    if (!this.ctx || !this.noiseBuffer || !this.exteriorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const out = this.createWorldPanner(x, z, 50, true);
    const vol = Math.max(0.08, Math.min(1.0, intensity));

    if (kind === 'shriek' || kind === 'scream') {
      const dur = kind === 'shriek' ? 1.15 : 1.35;
      const baseF = kind === 'shriek' ? 420 + Math.random() * 140 : 195 + Math.random() * 55;
      for (const ratio of [1, 1.49, 2.02]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(baseF * ratio, now);
        osc.frequency.exponentialRampToValueAtTime(baseF * ratio * (kind === 'shriek' ? 1.38 : 0.72), now + dur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(baseF * ratio * 0.56, now + dur);

        const formant = this.ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(kind === 'shriek' ? 1350 : 780, now);
        formant.frequency.exponentialRampToValueAtTime(340, now + dur);
        formant.Q.value = 3.2;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(vol * 0.16 / ratio, now + 0.045);
        g.gain.exponentialRampToValueAtTime(vol * 0.11 / ratio, now + dur * 0.65);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(formant);
        formant.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + dur + 0.04);
      }
      // Breathy distortion roar layer
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.setValueAtTime(kind === 'shriek' ? 1900 : 920, now);
      nf.Q.value = 2.0;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.exponentialRampToValueAtTime(vol * 0.28, now + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      n.connect(nf);
      nf.connect(ng);
      ng.connect(out);
      n.start(now, Math.random() * 0.5, dur + 0.02);
    } else if (kind === 'cry') {
      // Distorted weeping sobs (3 falling warbling wails)
      for (let i = 0; i < 3; i++) {
        const t0 = now + i * 0.42;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 - i * 45 + Math.random() * 40, t0);
        osc.frequency.exponentialRampToValueAtTime(240 - i * 20, t0 + 0.36);
        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 8.5 + i * 1.4;
        const lfoG = this.ctx.createGain();
        lfoG.gain.value = 18;
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 690;
        f.Q.value = 4.2;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.exponentialRampToValueAtTime(vol * 0.2, t0 + 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.39);
        osc.connect(f);
        f.connect(g);
        g.connect(out);
        lfo.start(t0);
        osc.start(t0);
        lfo.stop(t0 + 0.4);
        osc.stop(t0 + 0.4);
      }
    } else if (kind === 'moan' || kind === 'growl') {
      const dur = kind === 'moan' ? 1.8 : 1.05;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const startF = kind === 'growl' ? 76 : 122 + Math.random() * 28;
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(startF * 0.62, now + dur);
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = kind === 'growl' ? 21 : 4.2;
      const lfoG = this.ctx.createGain();
      lfoG.gain.value = kind === 'growl' ? 12 : 8;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = kind === 'growl' ? 420 : 580;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(vol * 0.26, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(f);
      f.connect(g);
      g.connect(out);
      lfo.start(now);
      osc.start(now);
      lfo.stop(now + dur + 0.05);
      osc.stop(now + dur + 0.05);
    } else if (kind === 'breath') {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(380, now);
      f.frequency.linearRampToValueAtTime(640, now + 0.45);
      f.frequency.linearRampToValueAtTime(280, now + 0.95);
      f.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(vol * 0.22, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      n.connect(f);
      f.connect(g);
      g.connect(out);
      n.start(now, Math.random() * 0.5, 1.0);
    } else if (kind === 'weeping_shriek') {
      // Piercing crying/agonizing shriek ("chillido lloroso"): soaring pitch bend + rapid sob-vibrato LFO + WaveShaper grit + raspy breath!
      const dur = 1.65 + Math.random() * 0.5;
      const variance = 0.88 + Math.random() * 0.26;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(460 * variance, now);
      osc.frequency.exponentialRampToValueAtTime(1920 * variance, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(980 * variance, now + dur * 0.42);
      osc.frequency.exponentialRampToValueAtTime(1640 * variance, now + dur * 0.62);
      osc.frequency.exponentialRampToValueAtTime(410 * variance, now + dur);

      // Trembling sob vibrato
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 9.5 + Math.random() * 3.5;
      const lfoG = this.ctx.createGain();
      lfoG.gain.value = 46;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1300, now);
      bp.frequency.linearRampToValueAtTime(2950, now + 0.35);
      bp.frequency.linearRampToValueAtTime(860, now + dur);
      bp.Q.value = 4.6;

      const ws = this.ctx.createWaveShaper();
      if (this.distCurve) ws.curve = this.distCurve as Float32Array<ArrayBuffer>;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol * 0.24, now + 0.06);
      g.gain.setValueAtTime(vol * 0.2, now + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(ws);
      ws.connect(bp);
      bp.connect(g);
      g.connect(out);

      // Raspy weeping airflow layer
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.setValueAtTime(2100, now);
      nf.frequency.linearRampToValueAtTime(980, now + dur);
      nf.Q.value = 3.2;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(vol * 0.26, now + 0.08);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      n.connect(nf);
      nf.connect(ng);
      ng.connect(out);

      lfo.start(now);
      osc.start(now);
      n.start(now, Math.random() * 0.5, dur + 0.04);
      lfo.stop(now + dur + 0.05);
      osc.stop(now + dur + 0.05);
    } else if (kind === 'mournful_wail') {
      // Haunting long weeping wail down empty corridors (wavering human-like falsetto cry)
      const dur = 2.6 + Math.random() * 0.7;
      const v = 0.85 + Math.random() * 0.3;
      for (const [det, mul] of [
        [0, 1],
        [9, 1.5],
      ] as const) {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.detune.value = det;
        osc.frequency.setValueAtTime(340 * v * mul, now);
        osc.frequency.linearRampToValueAtTime(610 * v * mul, now + dur * 0.28);
        osc.frequency.linearRampToValueAtTime(420 * v * mul, now + dur * 0.58);
        osc.frequency.exponentialRampToValueAtTime(195 * v * mul, now + dur);

        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 6.2 + Math.random() * 2.1;
        const lfoG = this.ctx.createGain();
        lfoG.gain.value = 24;
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);

        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 780 * mul;
        f.Q.value = 3.6;

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(vol * (mul === 1 ? 0.28 : 0.14), now + 0.38);
        g.gain.setValueAtTime(vol * (mul === 1 ? 0.22 : 0.1), now + dur * 0.6);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(f);
        f.connect(g);
        g.connect(out);
        lfo.start(now);
        osc.start(now);
        lfo.stop(now + dur + 0.05);
        osc.stop(now + dur + 0.05);
      }
    } else if (kind === 'mimic_cry') {
      // Uncanny distant plea that breaks abruptly into a distorted snarl
      const base = 620 + Math.random() * 140;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.linearRampToValueAtTime(base * 1.18, now + 0.32);
      osc.frequency.exponentialRampToValueAtTime(base * 0.22, now + 0.95);
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 11.5;
      const lfoG = this.ctx.createGain();
      lfoG.gain.value = 26;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1100, now);
      f.frequency.exponentialRampToValueAtTime(320, now + 0.95);
      f.Q.value = 4.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol * 0.28, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      osc.connect(f);
      f.connect(g);
      g.connect(out);
      lfo.start(now);
      osc.start(now);
      lfo.stop(now + 1.1);
      osc.stop(now + 1.1);
    } else if (kind === 'detect') {
      this.playDoomDetect();
      this.playDoomVocal('weeping_shriek', x, z, Math.max(0.88, vol));
    } else if (kind === 'attack') {
      this.playDoomVocal('weeping_shriek', x, z, 1.0);
    }
  }

  public playRandomDoomAmbientVocal(x: number, z: number, intensity: number) {
    const pool: DoomVocalKind[] = [
      'weeping_shriek',
      'mournful_wail',
      'cry',
      'mimic_cry',
      'moan',
      'growl',
      'weeping_shriek',
    ];
    let idx = Math.floor(Math.random() * pool.length);
    if (idx === this.lastDoomVocalPick) idx = (idx + 1) % pool.length;
    this.lastDoomVocalPick = idx;
    this.playDoomVocal(pool[idx], x, z, intensity);
  }

  /**
   * Distinct El Alambre vocalizations: metallic wire-scrape screeches, chittering clicks,
   * broken radio-static warning, hollow whisper sobs, lunge bursts.
   */
  public playWireVocal(kind: WireVocalKind, x: number, z: number, intensity = 0.8) {
    if (!this.ctx || !this.noiseBuffer || !this.exteriorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const out = this.createWorldPanner(x, z, 48, true);
    const vol = Math.max(0.08, Math.min(1.0, intensity));

    if (kind === 'screech' || kind === 'lunge') {
      const dur = kind === 'lunge' ? 0.85 : 1.25;
      // Metallic FM wire-scrape screech
      const carrier = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modG = this.ctx.createGain();
      carrier.type = 'sawtooth';
      mod.type = 'square';
      carrier.frequency.setValueAtTime(kind === 'lunge' ? 1150 : 760, now);
      carrier.frequency.exponentialRampToValueAtTime(kind === 'lunge' ? 2450 : 1850, now + dur * 0.3);
      carrier.frequency.exponentialRampToValueAtTime(520, now + dur);
      mod.frequency.setValueAtTime(140, now);
      mod.frequency.linearRampToValueAtTime(420, now + dur);
      modG.gain.value = 480;
      mod.connect(modG);
      modG.connect(carrier.frequency);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.Q.value = 3.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(vol * 0.24, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      carrier.connect(bp);
      bp.connect(g);
      g.connect(out);
      mod.start(now);
      carrier.start(now);
      mod.stop(now + dur + 0.03);
      carrier.stop(now + dur + 0.03);
    } else if (kind === 'chitter') {
      // Rapid insectoid/metallic cable chitter clicks
      const count = 6 + Math.floor(Math.random() * 5);
      for (let i = 0; i < count; i++) {
        const t0 = now + i * (0.055 + Math.random() * 0.03);
        const s = this.ctx.createBufferSource();
        s.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2100 + Math.random() * 1900;
        bp.Q.value = 7.5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(vol * 0.24, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.042);
        s.connect(bp);
        bp.connect(g);
        g.connect(out);
        s.start(t0, Math.random(), 0.05);
      }
    } else if (kind === 'whisper_sob') {
      // Uncanny hollow whistling sigh through coiled wire
      const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 1.2);
      bp.Q.value = 11;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(vol * 0.34, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      s.connect(bp);
      bp.connect(g);
      g.connect(out);
      s.start(now, Math.random() * 0.5, 1.4);
    } else if (kind === 'static_warn') {
      // Short distorted radio burst when El Alambre spots you
      for (let i = 0; i < 3; i++) {
        const t0 = now + i * 0.085;
        const s = this.ctx.createBufferSource();
        s.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1600;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(vol * 0.32, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.075);
        s.connect(hp);
        hp.connect(g);
        g.connect(out);
        s.start(t0, Math.random(), 0.08);
      }
    } else if (kind === 'scratch') {
      this.playWallScratch(x, z, vol);
    }
  }

  public playRandomWireAmbientVocal(x: number, z: number, intensity: number) {
    const pool: WireVocalKind[] = ['chitter', 'whisper_sob', 'screech', 'scratch'];
    let idx = Math.floor(Math.random() * pool.length);
    if (idx === this.lastWireVocalPick) idx = (idx + 1) % pool.length;
    this.lastWireVocalPick = idx;
    this.playWireVocal(pool[idx], x, z, intensity);
  }

  public playWallKnock(x: number, z: number, intensity = 0.55) {
    if (!this.ctx || !this.exteriorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const out = this.createWorldPanner(x, z, 38, true);
    const knocks = 2 + (Math.random() > 0.5 ? 1 : 0);
    for (let i = 0; i < knocks; i++) {
      const t0 = now + i * (0.24 + Math.random() * 0.14);
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140 + Math.random() * 30, t0);
      osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(intensity * 0.42, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    }
  }

  public playWallScratch(x: number, z: number, intensity = 0.55) {
    if (!this.ctx || !this.noiseBuffer || !this.exteriorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const out = this.createWorldPanner(x, z, 36, true);
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.linearRampToValueAtTime(2900, now + 0.48);
    bp.frequency.linearRampToValueAtTime(1100, now + 0.85);
    bp.Q.value = 6.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(intensity * 0.25, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    s.connect(bp);
    bp.connect(g);
    g.connect(out);
    s.start(now, Math.random() * 0.5, 0.9);
  }

  public playLockerToggle(opening: boolean) {
    if (!this.ctx || !this.interiorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(opening ? 340 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 580 : 190, now + 0.24);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 720;
    f.Q.value = 6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(f);
    f.connect(g);
    g.connect(this.interiorBus);
    osc.start(now);
    osc.stop(now + 0.28);

    // Metallic latch clack
    this.playInteriorThud(0.28, 0, opening ? 165 : 118);
  }

  public playLockerBang(x: number, z: number, heavy: boolean) {
    if (!this.ctx || !this.interiorBus || this.muted) return;
    // Play slightly through interior bus so slamming the locker you're inside feels visceral!
    const now = this.ctx.currentTime;
    const out = this.createWorldPanner(x, z, 24, false, this.interiorBus);
    const osc = this.ctx.createOscillator();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 290, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (heavy ? 0.26 : 0.14));
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = heavy ? 460 : 950;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.65 : 0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.3 : 0.18));
    osc.connect(f);
    f.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playPlayerBreath(intensity: number, hiding: boolean) {
    if (!this.ctx || !this.noiseBuffer || !this.interiorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(hiding ? 460 : 620, now);
    f.frequency.linearRampToValueAtTime(hiding ? 740 : 920, now + 0.35);
    f.frequency.linearRampToValueAtTime(380, now + 0.85);
    f.Q.value = 2.6;
    const g = this.ctx.createGain();
    const peak = Math.min(0.18, intensity * (hiding ? 0.12 : 0.085));
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.24);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    s.connect(f);
    f.connect(g);
    g.connect(this.interiorBus);
    s.start(now, Math.random() * 0.6, 0.92);
  }

  public playScareSting(wireTone = false) {
    if (!this.ctx || !this.interiorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = wireTone ? [523.25, 554.37, 783.99, 1108.73] : [130.81, 138.59, 196.0];
    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = wireTone ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * (wireTone ? 0.92 : 0.72), now + 0.7);
      const f = this.ctx.createBiquadFilter();
      f.type = wireTone ? 'bandpass' : 'lowpass';
      f.frequency.setValueAtTime(wireTone ? 2100 : 1200, now);
      f.frequency.exponentialRampToValueAtTime(wireTone ? 600 : 180, now + 0.7);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(wireTone ? 0.08 : 0.11, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(f);
      f.connect(g);
      g.connect(this.interiorBus);
      osc.start(now);
      osc.stop(now + 0.78);
    }
  }

  /** Sheet-metal tearing jumpscare screech (inspired by Backrooms Bacteria/analog horror) */
  public playMetalScreech(x: number, z: number, intensity = 0.72) {
    if (!this.ctx || !this.exteriorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const out = this.createWorldPanner(x, z, 46, true);
    const dur = 1.15;
    for (const f0 of [690, 1024, 1580]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0 * (0.9 + Math.random() * 0.2), now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.42, now + dur);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f0 * 1.6, now);
      bp.Q.value = 9.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(intensity * 0.14, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(bp);
      bp.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    }
  }

  /** Rapid wet scuttling behind drywall / ceiling tiles panning left-to-right */
  public playDrywallScuttle(panStart = -0.8) {
    if (!this.ctx || !this.exteriorBus || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const taps = 9 + Math.floor(Math.random() * 5);
    for (let i = 0; i < taps; i++) {
      const t0 = now + i * (0.06 + Math.random() * 0.04);
      const pan = Math.max(-1, Math.min(1, panStart + (i / taps) * (-panStart * 1.8)));
      const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100 + Math.random() * 1600;
      bp.Q.value = 4.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14 + Math.random() * 0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.048);
      s.connect(bp);
      bp.connect(g);
      g.connect(this.connectPannedNode(pan, this.exteriorBus));
      s.start(t0, Math.random(), 0.055);
    }
  }

  /** Warped detuned music-box motif echoing down yellow corridors */
  public playWarpedMusicBox(x: number, z: number, intensity = 0.52) {
    if (!this.ctx || !this.exteriorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const out = this.createWorldPanner(x, z, 42, true);
    const notes = [659.25, 622.25, 587.33, 523.25, 493.88];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const t0 = now + i * 0.36;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.detune.value = (Math.random() - 0.5) * 42;
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(intensity * 0.18, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.92);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.96);
    });
  }

  public playPlayerStep(sprinting: boolean) {
    if (!this.ctx || !this.interiorBus || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPlayerStepAt < (sprinting ? 0.26 : 0.42)) return;
    this.lastPlayerStepAt = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = sprinting ? 360 + Math.random() * 90 : 250 + Math.random() * 70;
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    const vol = sprinting ? 0.14 : 0.06;
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.interiorBus);
    src.start(now, Math.random() * 1.4, 0.14);
  }

  public playFlickerSpark(pan = 0) {
    if (!this.ctx || !this.exteriorBus || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.connectPannedNode(pan, this.exteriorBus));
    src.start(now, Math.random(), 0.07);
  }

  public playDoomDetect() {
    if (!this.ctx || !this.interiorBus || this.muted) return;
    const now = this.ctx.currentTime;
    for (const freq of [110, 116.54, 155.56]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.74, now + 0.95);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1500, now);
      filter.frequency.exponentialRampToValueAtTime(210, now + 0.95);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.15, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.interiorBus);
      osc.start(now);
      osc.stop(now + 1.05);
    }
  }

  public playDoomKill(isWire = false) {
    if (!this.ctx || !this.interiorBus || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playInteriorThud(0.88, 0, isWire ? 110 : 50);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isWire ? 2400 : 940, now);
    filter.frequency.exponentialRampToValueAtTime(isWire ? 320 : 150, now + 0.65);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.48, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.interiorBus);
    src.start(now, 0, 0.7);
    this.playScareSting(isWire);
  }

  public playChestOpen(isKeyChest: boolean) {
    if (!this.ctx || !this.interiorBus || this.muted) return;
    const now = this.ctx.currentTime;
    this.playInteriorThud(0.24, 0, 140);
    const notes = isKeyChest ? [392, 493.88, 587.33, 783.99, 987.77] : [587.33, 880];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.interiorBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = isKeyChest ? 'triangle' : 'sine';
      osc.frequency.value = f;
      const t0 = now + i * (isKeyChest ? 0.085 : 0.065);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(isKeyChest ? 0.16 : 0.14, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + (isKeyChest ? 0.85 : 0.34));
      osc.connect(g);
      g.connect(this.interiorBus);
      osc.start(t0);
      osc.stop(t0 + (isKeyChest ? 0.9 : 0.38));
    });
  }

  public playDoorLocked() {
    if (!this.ctx || !this.interiorBus || this.muted) return;
    this.playInteriorThud(0.32, 0, 95);
    window.setTimeout(() => this.playInteriorThud(0.24, 0, 82), 110);
  }

  public playEscape() {
    if (!this.ctx || !this.interiorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.interiorBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      const t0 = now + i * 0.1;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.6);
      osc.connect(g);
      g.connect(this.interiorBus);
      osc.start(t0);
      osc.stop(t0 + 1.7);
    });
  }

  private playInteriorThud(volume: number, pan: number, freq: number) {
    if (!this.ctx || !this.interiorBus || this.muted || volume <= 0.005) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(Math.min(0.9, volume), now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.connectPannedNode(pan, this.interiorBus));
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private playHeartbeat(volume: number) {
    this.playInteriorThud(volume, 0, 58);
    window.setTimeout(() => this.playInteriorThud(volume * 0.72, 0, 48), 160);
  }

  private playPipeCreak(pan: number) {
    if (!this.ctx || !this.exteriorBus || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.9);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 6.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.045, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.connectPannedNode(pan, this.exteriorBus));
    if (this.reverbSend) g.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 1.15);
  }

  private createWorldPanner(
    x: number,
    z: number,
    maxDist: number,
    sendReverb = false,
    dest?: AudioNode,
  ): AudioNode {
    const target = dest ?? this.exteriorBus;
    if (!this.ctx || !target) throw new Error('Audio not started');
    if (typeof this.ctx.createPanner === 'function') {
      const p = this.ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 3.5;
      p.maxDistance = maxDist;
      p.rolloffFactor = 1.45;
      try {
        if (p.positionX) {
          p.positionX.value = x;
          p.positionY.value = 1.8;
          p.positionZ.value = z;
        } else {
          p.setPosition?.(x, 1.8, z);
        }
      } catch {
        // fallback ok
      }
      p.connect(target);
      if (sendReverb && this.reverbSend) {
        p.connect(this.reverbSend);
      }
      return p;
    }
    return target;
  }

  private connectPannedNode(pan: number, dest: AudioNode): AudioNode {
    if (!this.ctx) throw new Error('Audio not started');
    if (typeof this.ctx.createStereoPanner === 'function') {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = Math.max(-1, Math.min(1, pan));
      sp.connect(dest);
      return sp;
    }
    return dest;
  }

  public dispose() {
    this.started = false;
    try {
      this.doomDroneOsc?.stop();
      this.wireStaticSrc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.exteriorBus = null;
    this.exteriorFilter = null;
    this.interiorBus = null;
    this.reverbNode = null;
    this.reverbSend = null;
    this.humGain = null;
    this.doomDroneGain = null;
    this.doomDroneOsc = null;
    this.wireStaticGain = null;
    this.wireStaticFilter = null;
    this.wireStaticSrc = null;
  }
}
