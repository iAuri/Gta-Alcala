import * as THREE from 'three';

export type HighwayQualityTier = 'low' | 'medium' | 'high' | 'ultra';

export interface HighwayQualityConfig {
  tier: HighwayQualityTier;
  label: string;
  maxPixelRatio: number;
  minPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  enableComposer: boolean;
  enableBloom: boolean;
  enableCinematicPass: boolean;
  enableVolumetrics: boolean;
  enableClearcoat: boolean;
  enableRain: boolean;
  enableWetReflections: boolean;
  enableTrafficBeams: boolean;
  enableTireSpray: boolean;
  treeCount: number;
  lampCount: number;
  rainCount: number;
  dustCount: number;
  hillCount: number;
}

export const HIGHWAY_QUALITY_PRESETS: Record<HighwayQualityTier, HighwayQualityConfig> = {
  low: {
    tier: 'low',
    label: 'Bajo',
    maxPixelRatio: 1.0,
    minPixelRatio: 0.72,
    shadows: false,
    shadowMapSize: 512,
    enableComposer: false,
    enableBloom: false,
    enableCinematicPass: false,
    enableVolumetrics: false,
    enableClearcoat: false,
    enableRain: false,
    enableWetReflections: false,
    enableTrafficBeams: false,
    enableTireSpray: false,
    treeCount: 22,
    lampCount: 14,
    rainCount: 0,
    dustCount: 40,
    hillCount: 12,
  },
  medium: {
    tier: 'medium',
    label: 'Medio',
    maxPixelRatio: 1.35,
    minPixelRatio: 0.85,
    shadows: true,
    shadowMapSize: 1024,
    enableComposer: false,
    enableBloom: false,
    enableCinematicPass: false,
    enableVolumetrics: true,
    enableClearcoat: true,
    enableRain: true,
    enableWetReflections: true,
    enableTrafficBeams: false,
    enableTireSpray: true,
    treeCount: 34,
    lampCount: 20,
    rainCount: 420,
    dustCount: 80,
    hillCount: 18,
  },
  high: {
    tier: 'high',
    label: 'Alto',
    maxPixelRatio: 1.75,
    minPixelRatio: 1.0,
    shadows: true,
    shadowMapSize: 2048,
    enableComposer: true,
    enableBloom: true,
    enableCinematicPass: true,
    enableVolumetrics: true,
    enableClearcoat: true,
    enableRain: true,
    enableWetReflections: true,
    enableTrafficBeams: true,
    enableTireSpray: true,
    treeCount: 48,
    lampCount: 24,
    rainCount: 780,
    dustCount: 130,
    hillCount: 24,
  },
  ultra: {
    tier: 'ultra',
    label: 'Ultra',
    maxPixelRatio: 2.0,
    minPixelRatio: 1.15,
    shadows: true,
    shadowMapSize: 2048,
    enableComposer: true,
    enableBloom: true,
    enableCinematicPass: true,
    enableVolumetrics: true,
    enableClearcoat: true,
    enableRain: true,
    enableWetReflections: true,
    enableTrafficBeams: true,
    enableTireSpray: true,
    treeCount: 64,
    lampCount: 28,
    rainCount: 1200,
    dustCount: 190,
    hillCount: 30,
  },
};

const QUALITY_STORAGE_KEY = 'alcala_highway_quality_v2';

export function getSavedHighwayQuality(): HighwayQualityTier {
  try {
    const raw = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'ultra') return raw;
  } catch {
    // ignore storage errors
  }
  return 'ultra';
}

export function saveHighwayQuality(tier: HighwayQualityTier): void {
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, tier);
  } catch {
    // ignore storage errors
  }
}

// ---------------------------------------------------------------------------
// Seeded PRNG & Sobel Height-to-Normal Utility
// ---------------------------------------------------------------------------
function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [out, oCtx] = makeCanvas(w, h);
  const dst = oCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number): number => {
    const sx = ((x % w) + w) % w;
    const sy = ((y % h) + h) % h;
    return src[(sy * w + sx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const idx = (y * w + x) * 4;
      d[idx] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);
  return out;
}

export interface HighwayPBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
}

export interface HighwayTexturePack {
  asphalt: HighwayPBRSet;
  ground: HighwayPBRSet;
  guardrail: HighwayPBRSet;
  dashLeather: HighwayPBRSet;
  paintFlakeNormal: THREE.CanvasTexture;
  glassDropletNormal: THREE.CanvasTexture;
  lightPool: THREE.CanvasTexture;
  brakeGlow: THREE.CanvasTexture;
  headlightFlare: THREE.CanvasTexture;
  rainStreak: THREE.CanvasTexture;
  sprayPuff: THREE.CanvasTexture;
  gantryTex: THREE.CanvasTexture;
  plateTex: THREE.CanvasTexture;
  dashClusterTex: THREE.CanvasTexture;
  dispose: () => void;
}

function makeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  wrap: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Seamless Procedural PBR Texture Generators
// ---------------------------------------------------------------------------
function bakeAsphalt(): {
  col: HTMLCanvasElement;
  norm: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const s = 512;
  const [col, cCtx] = makeCanvas(s, s);
  const [hgt, hCtx] = makeCanvas(s, s);
  const [rough, rCtx] = makeCanvas(s, s);
  const rand = mulberry32(4375);

  cCtx.fillStyle = '#1f242c';
  cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#c8c8c8'; // dry matte mineral aggregate base
  rCtx.fillRect(0, 0, s, s);

  // Subtle mineral aggregate patches (macro variation)
  for (let i = 0; i < 480; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 6 + rand() * 34;
    const v = 24 + Math.floor(rand() * 24);
    cCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.16 + rand() * 0.14})`;
    for (const ox of [-s, 0, s]) {
      for (const oy of [-s, 0, s]) {
        if (x + ox + r < 0 || x + ox - r > s || y + oy + r < 0 || y + oy - r > s) continue;
        cCtx.beginPath();
        cCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        cCtx.fill();
      }
    }
    const rv = 155 + Math.floor(rand() * 80);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.16)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Polished darker rubber tire tracks along 3 highway lanes (1/6, 3/6, 5/6 width)
  const laneCenters = [s * 0.21, s * 0.5, s * 0.79];
  for (const lc of laneCenters) {
    for (const side of [-0.055, 0.055]) {
      const tx = lc + side * s;
      const g = cCtx.createLinearGradient(tx - 24, 0, tx + 24, 0);
      g.addColorStop(0, 'rgba(10,12,16,0)');
      g.addColorStop(0.5, 'rgba(10,12,16,0.34)');
      g.addColorStop(1, 'rgba(10,12,16,0)');
      cCtx.fillStyle = g;
      cCtx.fillRect(tx - 24, 0, 48, s);

      const rg = rCtx.createLinearGradient(tx - 24, 0, tx + 24, 0);
      rg.addColorStop(0, 'rgba(110,110,110,0)');
      rg.addColorStop(0.5, 'rgba(86,86,86,0.58)');
      rg.addColorStop(1, 'rgba(110,110,110,0)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(tx - 24, 0, 48, s);
    }
  }

  // Fine asphalt stone grit (crisp grazing-angle sparkle + micro-height)
  const cImg = cCtx.getImageData(0, 0, s, s);
  const hImg = hCtx.getImageData(0, 0, s, s);
  const rImg = rCtx.getImageData(0, 0, s, s);
  const cd = cImg.data;
  const hd = hImg.data;
  const rd = rImg.data;
  for (let i = 0; i < cd.length; i += 4) {
    const n = (rand() - 0.5) * 26;
    const spark = rand() > 0.985 ? 28 : 0;
    cd[i] = Math.max(8, Math.min(255, cd[i] + n + spark));
    cd[i + 1] = Math.max(8, Math.min(255, cd[i + 1] + n + spark));
    cd[i + 2] = Math.max(10, Math.min(255, cd[i + 2] + n + spark));
    const hv = Math.max(0, Math.min(255, 128 + n * 2.4 + spark));
    hd[i] = hd[i + 1] = hd[i + 2] = hv;
    if (spark > 0) {
      rd[i] = rd[i + 1] = rd[i + 2] = 75;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Subtle tar-sealed cracks (glossy dark bitumen!)
  for (let i = 0; i < 14; i++) {
    let x = rand() * s;
    let y = rand() * s;
    cCtx.strokeStyle = 'rgba(7,9,12,0.72)';
    cCtx.lineWidth = 1.4 + rand() * 1.4;
    hCtx.strokeStyle = 'rgba(40,40,40,0.8)';
    hCtx.lineWidth = 2.0;
    rCtx.strokeStyle = 'rgba(42,42,42,0.75)';
    rCtx.lineWidth = 2.6;
    cCtx.beginPath();
    hCtx.beginPath();
    rCtx.beginPath();
    cCtx.moveTo(x, y);
    hCtx.moveTo(x, y);
    rCtx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (rand() - 0.5) * 44;
      y += 18 + rand() * 42;
      cCtx.lineTo(x, y);
      hCtx.lineTo(x, y);
      rCtx.lineTo(x, y);
    }
    cCtx.stroke();
    hCtx.stroke();
    rCtx.stroke();
  }

  return { col, norm: heightToNormalCanvas(hgt, 2.8), rough };
}

function bakeAndalusianGround(): {
  col: HTMLCanvasElement;
  norm: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const s = 512;
  const [col, cCtx] = makeCanvas(s, s);
  const [hgt, hCtx] = makeCanvas(s, s);
  const [rough, rCtx] = makeCanvas(s, s);
  const rand = mulberry32(8123);

  cCtx.fillStyle = '#4e5d34';
  cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, s, s);

  // Mediterranean olive/ochre grass & dry earth blotches
  for (let i = 0; i < 650; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 8 + rand() * 38;
    const pick = rand();
    cCtx.fillStyle =
      pick < 0.45
        ? `rgba(74,92,46,${0.25 + rand() * 0.25})`
        : pick < 0.78
          ? `rgba(116,104,58,${0.2 + rand() * 0.24})`
          : `rgba(88,72,50,${0.22 + rand() * 0.22})`;
    for (const ox of [-s, 0, s]) {
      for (const oy of [-s, 0, s]) {
        if (x + ox + r < 0 || x + ox - r > s || y + oy + r < 0 || y + oy - r > s) continue;
        cCtx.beginPath();
        cCtx.ellipse(x + ox, y + oy, r, r * (0.55 + rand() * 0.45), rand() * Math.PI, 0, Math.PI * 2);
        cCtx.fill();
      }
    }
    const hv = 90 + Math.floor(rand() * 95);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.22)`;
    hCtx.beginPath();
    hCtx.arc(x, y, r * 0.65, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Fine blades / gravel flecks
  for (let i = 0; i < 2400; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const len = 2 + rand() * 5;
    cCtx.strokeStyle = rand() > 0.35 ? 'rgba(98,118,54,0.34)' : 'rgba(148,132,86,0.28)';
    cCtx.lineWidth = 1;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + (rand() - 0.5) * 4, y + len);
    cCtx.stroke();
    hCtx.fillStyle = 'rgba(205,205,205,0.35)';
    hCtx.fillRect(x, y, 1.5, 1.5);
  }

  return { col, norm: heightToNormalCanvas(hgt, 2.2), rough };
}

function bakeGuardrailMetal(): {
  col: HTMLCanvasElement;
  norm: HTMLCanvasElement;
  rough: HTMLCanvasElement;
  metal: HTMLCanvasElement;
} {
  const w = 256;
  const h = 128;
  const [col, cCtx] = makeCanvas(w, h);
  const [hgt, hCtx] = makeCanvas(w, h);
  const [rough, rCtx] = makeCanvas(w, h);
  const [metal, mCtx] = makeCanvas(w, h);
  const rand = mulberry32(991);

  cCtx.fillStyle = '#9aa6b5';
  cCtx.fillRect(0, 0, w, h);
  mCtx.fillStyle = '#d4d4d4';
  mCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#787878';
  rCtx.fillRect(0, 0, w, h);

  // Corrugated W-beam Armco profile horizontally
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const wave = Math.sin(t * Math.PI * 4) * 0.5 + 0.5;
    const hv = Math.round(40 + wave * 185);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(0, y, w, 1);

    const shade = Math.round(135 + wave * 36);
    cCtx.fillStyle = `rgba(${shade},${shade + 6},${shade + 12},0.35)`;
    cCtx.fillRect(0, y, w, 1);
  }

  // Brushed horizontal streaks, bolt heads & subtle road-grime rust specks
  for (let i = 0; i < 180; i++) {
    const y = rand() * h;
    cCtx.fillStyle = `rgba(255,255,255,${0.04 + rand() * 0.08})`;
    cCtx.fillRect(0, y, w, 1);
    rCtx.fillStyle = `rgba(145,145,145,${0.08 + rand() * 0.14})`;
    rCtx.fillRect(0, y, w, 1);
  }
  for (let i = 0; i < 240; i++) {
    const x = rand() * w;
    const y = rand() * h;
    cCtx.fillStyle = `rgba(92,68,48,${0.12 + rand() * 0.2})`;
    cCtx.fillRect(x, y, 2 + rand() * 5, 1 + rand() * 2);
    rCtx.fillStyle = 'rgba(215,215,215,0.45)';
    rCtx.fillRect(x, y, 3, 2);
    mCtx.fillStyle = 'rgba(95,95,95,0.45)';
    mCtx.fillRect(x, y, 3, 2);
  }
  // Retroreflective bolts & faint orange/white strip markers
  for (const bx of [32, 128, 224]) {
    cCtx.fillStyle = '#5f6975';
    cCtx.beginPath();
    cCtx.arc(bx, h * 0.5, 4, 0, Math.PI * 2);
    cCtx.fill();
    hCtx.fillStyle = '#ffffff';
    hCtx.beginPath();
    hCtx.arc(bx, h * 0.5, 4.5, 0, Math.PI * 2);
    hCtx.fill();
  }

  return { col, norm: heightToNormalCanvas(hgt, 3.2), rough, metal };
}

function bakeDashLeather(): {
  col: HTMLCanvasElement;
  norm: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const s = 256;
  const [col, cCtx] = makeCanvas(s, s);
  const [hgt, hCtx] = makeCanvas(s, s);
  const [rough, rCtx] = makeCanvas(s, s);
  const rand = mulberry32(2042);

  cCtx.fillStyle = '#151921';
  cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, s, s);

  for (let i = 0; i < 3200; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 0.8 + rand() * 1.9;
    const v = 16 + Math.floor(rand() * 20);
    cCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const hv = 95 + Math.floor(rand() * 120);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.55)`;
    hCtx.beginPath();
    hCtx.arc(x, y, r, 0, Math.PI * 2);
    hCtx.fill();

    const rv = 140 + Math.floor(rand() * 75);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.4)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  return { col, norm: heightToNormalCanvas(hgt, 1.8), rough };
}

function bakePaintFlakeNormal(): HTMLCanvasElement {
  const s = 256;
  const [hgt, hCtx] = makeCanvas(s, s);
  const rand = mulberry32(7731);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);
  for (let i = 0; i < 2400; i++) {
    const v = 108 + Math.floor(rand() * 44);
    hCtx.fillStyle = `rgb(${v},${v},${v})`;
    hCtx.fillRect(rand() * s, rand() * s, 1.4, 1.4);
  }
  return heightToNormalCanvas(hgt, 0.9);
}

function bakeGlassDropletNormal(): HTMLCanvasElement {
  const s = 256;
  const [hgt, hCtx] = makeCanvas(s, s);
  const rand = mulberry32(5519);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);
  // Subtle raindrop beads & wind-blown streaks on windshield
  for (let i = 0; i < 95; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 1.6 + rand() * 3.8;
    const g = hCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#f2f2f2');
    g.addColorStop(0.75, '#a0a0a0');
    g.addColorStop(1, '#808080');
    hCtx.fillStyle = g;
    hCtx.beginPath();
    hCtx.arc(x, y, r, 0, Math.PI * 2);
    hCtx.fill();
    if (rand() > 0.55) {
      hCtx.strokeStyle = 'rgba(215,215,215,0.45)';
      hCtx.lineWidth = r * 0.45;
      hCtx.beginPath();
      hCtx.moveTo(x, y);
      hCtx.lineTo(x + (rand() - 0.5) * 6, y + 12 + rand() * 24);
      hCtx.stroke();
    }
  }
  return heightToNormalCanvas(hgt, 2.5);
}

function bakeRadialGlow(inner: string, mid: string, outer: string, size = 128): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function bakeRainStreak(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 128);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(210,235,255,0)');
  g.addColorStop(0.35, 'rgba(220,240,255,0.7)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.95)');
  g.addColorStop(1, 'rgba(210,235,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(13, 0, 6, 128);
  return c;
}

export function makeGantryPanelTexture(kmLabel: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#0A367E';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(20, 22, 108, 42);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 22, 108, 42);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A-375', 74, 43);

  ctx.textAlign = 'left';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('JEREZ · CÁDIZ', 146, 44);

  ctx.fillStyle = '#FACC15';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`CARRERA ONLINE · ${kmLabel}`, 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function bakeSpanishPlate(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 0, 32, 64);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E', 16, 42);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('3752 ALC', 144, 34);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  return c;
}

function bakeDashCluster(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#060A12';
  ctx.fillRect(0, 0, 512, 128);
  // Subtle racing carbon header & glowing twin digital rings
  for (const [cx, label, col] of [
    [130, 'RPM', '#F43F5E'],
    [256, 'A-375', '#38BDF8'],
    [382, 'BOOST', '#34D399'],
  ] as const) {
    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, 68, 42, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();

    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, 68, 42, Math.PI * 0.78, Math.PI * 1.92);
    ctx.stroke();

    ctx.fillStyle = '#CBD5E1';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, 98);
  }
  return c;
}

export function createHighwayTexturePack(anisotropy: number): HighwayTexturePack {
  const asp = bakeAsphalt();
  const gnd = bakeAndalusianGround();
  const grd = bakeGuardrailMetal();
  const dsh = bakeDashLeather();

  const asphalt: HighwayPBRSet = {
    map: makeTex(asp.col, true, 1, 24, anisotropy),
    normalMap: makeTex(asp.norm, false, 1, 24, anisotropy),
    roughnessMap: makeTex(asp.rough, false, 1, 24, anisotropy),
  };
  const ground: HighwayPBRSet = {
    map: makeTex(gnd.col, true, 14, 24, anisotropy),
    normalMap: makeTex(gnd.norm, false, 14, 24, anisotropy),
    roughnessMap: makeTex(gnd.rough, false, 14, 24, anisotropy),
  };
  const guardrail: HighwayPBRSet = {
    map: makeTex(grd.col, true, 48, 1, anisotropy),
    normalMap: makeTex(grd.norm, false, 48, 1, anisotropy),
    roughnessMap: makeTex(grd.rough, false, 48, 1, anisotropy),
    metalnessMap: makeTex(grd.metal, false, 48, 1, anisotropy),
  };
  const dashLeather: HighwayPBRSet = {
    map: makeTex(dsh.col, true, 4, 2, anisotropy),
    normalMap: makeTex(dsh.norm, false, 4, 2, anisotropy),
    roughnessMap: makeTex(dsh.rough, false, 4, 2, anisotropy),
  };

  const paintFlakeNormal = makeTex(bakePaintFlakeNormal(), false, 4, 4, anisotropy);
  const glassDropletNormal = makeTex(bakeGlassDropletNormal(), false, 2.5, 1.5, anisotropy);
  const lightPool = makeTex(
    bakeRadialGlow('rgba(255,235,190,0.88)', 'rgba(255,210,145,0.28)', 'rgba(255,200,130,0)', 128),
    true,
    1,
    1,
    1,
    THREE.ClampToEdgeWrapping,
  );
  const brakeGlow = makeTex(
    bakeRadialGlow('rgba(255,70,70,0.95)', 'rgba(255,20,30,0.42)', 'rgba(255,0,0,0)', 128),
    true,
    1,
    1,
    1,
    THREE.ClampToEdgeWrapping,
  );
  const headlightFlare = makeTex(
    bakeRadialGlow('rgba(255,255,255,1.0)', 'rgba(210,238,255,0.45)', 'rgba(180,220,255,0)', 128),
    true,
    1,
    1,
    1,
    THREE.ClampToEdgeWrapping,
  );
  const rainStreak = makeTex(bakeRainStreak(), true, 1, 1, 1, THREE.ClampToEdgeWrapping);
  const sprayPuff = makeTex(
    bakeRadialGlow('rgba(215,230,245,0.55)', 'rgba(180,200,220,0.22)', 'rgba(160,185,210,0)', 128),
    true,
    1,
    1,
    1,
    THREE.ClampToEdgeWrapping,
  );
  const gantryTex = makeGantryPanelTexture('SIN LÍMITE');
  const plateTex = makeTex(bakeSpanishPlate(), true, 1, 1, anisotropy, THREE.ClampToEdgeWrapping);
  const dashClusterTex = makeTex(bakeDashCluster(), true, 1, 1, anisotropy, THREE.ClampToEdgeWrapping);

  const allTex: THREE.Texture[] = [
    asphalt.map,
    asphalt.normalMap,
    asphalt.roughnessMap,
    ground.map,
    ground.normalMap,
    ground.roughnessMap,
    guardrail.map,
    guardrail.normalMap,
    guardrail.roughnessMap,
    guardrail.metalnessMap!,
    dashLeather.map,
    dashLeather.normalMap,
    dashLeather.roughnessMap,
    paintFlakeNormal,
    glassDropletNormal,
    lightPool,
    brakeGlow,
    headlightFlare,
    rainStreak,
    sprayPuff,
    gantryTex,
    plateTex,
    dashClusterTex,
  ];

  return {
    asphalt,
    ground,
    guardrail,
    dashLeather,
    paintFlakeNormal,
    glassDropletNormal,
    lightPool,
    brakeGlow,
    headlightFlare,
    rainStreak,
    sprayPuff,
    gantryTex,
    plateTex,
    dashClusterTex,
    dispose: () => {
      for (const t of allTex) t.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Dynamic Volumetric Atmospheric Sky & Cloud Dome Shader (GLSL ES 1.0 safe)
// ---------------------------------------------------------------------------
export function createHighwaySkyDome(): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const geo = new THREE.SphereGeometry(325, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uZenithColor: { value: new THREE.Color('#2563a8') },
      uMidSkyColor: { value: new THREE.Color('#5a9bd4') },
      uHorizonColor: { value: new THREE.Color('#cbe2f2') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.55, -0.7).normalize() },
      uSunColor: { value: new THREE.Color('#fff5dc') },
      uSunGlowColor: { value: new THREE.Color('#ffd391') },
      uSunIntensity: { value: 1.0 },
      uStarIntensity: { value: 0.0 },
      uCloudCover: { value: 0.2 },
      uCloudTint: { value: new THREE.Color('#ffffff') },
      uLightningFlash: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSunGlowColor;
      uniform float uSunIntensity;
      uniform float uStarIntensity;
      uniform float uCloudCover;
      uniform vec3 uCloudTint;
      uniform float uLightningFlash;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p *= 2.07;
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Multi-band Rayleigh sky scattering gradient
        vec3 col = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.34, h));
        col = mix(col, uZenithColor, smoothstep(0.26, 0.92, h));

        // Subtle solar disc & Mie forward scattering halo
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float disc = smoothstep(0.9982, 0.9994, sunDot);
        float halo = pow(sunDot, 12.0) * 0.45 + pow(sunDot, 64.0) * 0.65;
        float sunMask = (1.0 - smoothstep(0.55, 1.0, uCloudCover) * 0.85) * uSunIntensity;
        col += uSunGlowColor * halo * sunMask * (0.4 + 0.6 * (1.0 - h * 0.5));
        col += uSunColor * disc * 3.0 * sunMask;

        // Crisp procedural night starfield
        if (uStarIntensity > 0.02 && h > 0.04) {
          vec2 st = floor(vec2(atan(d.x, d.z) * 190.0, asin(clamp(d.y, -1.0, 1.0)) * 180.0));
          float sr = hash21(st);
          if (sr > 0.9945) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.8 + sr * 400.0);
            col += vec3(0.88, 0.94, 1.0) * twinkle * uStarIntensity * smoothstep(0.04, 0.25, h) * (1.0 - uCloudCover * 0.85);
          }
        }

        // Drifting volumetric FBM cloud deck
        if (d.y > 0.02) {
          vec2 cloudUv = d.xz / (d.y + 0.22) * 1.45 + vec2(uTime * 0.012, uTime * 0.008);
          float n = fbm(cloudUv);
          float n2 = fbm(cloudUv * 2.1 - vec2(uTime * 0.006, 0.0));
          float density = smoothstep(mix(0.62, 0.22, uCloudCover), mix(0.95, 0.68, uCloudCover), n * 0.72 + n2 * 0.28);
          float horizonFade = smoothstep(0.02, 0.2, d.y);
          // Volumetric backlit silver/golden edge near sun
          float silver = pow(sunDot, 5.0) * 0.55 * sunMask;
          vec3 cloudDark = uCloudTint * mix(0.55, 0.32, uCloudCover);
          vec3 cloudLit = uCloudTint + uSunGlowColor * silver;
          vec3 cloudCol = mix(cloudDark, cloudLit, smoothstep(0.25, 0.85, n2 + silver * 0.4));
          col = mix(col, cloudCol, density * horizonFade * mix(0.65, 0.96, uCloudCover));
        }

        // Synchronized storm lightning sky flash
        if (uLightningFlash > 0.01) {
          col += vec3(0.75, 0.86, 1.0) * uLightningFlash * (0.45 + 0.55 * (1.0 - h));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return { mesh, material };
}

// ---------------------------------------------------------------------------
// Volumetric Light Beam & Ground Light Pool Materials
// ---------------------------------------------------------------------------
export function createHeadlightBeamMaterial(colorHex: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        float lengthFade = pow(clamp(vUv.y, 0.0, 1.0), 1.65) * smoothstep(0.0, 0.14, 1.0 - vUv.y);
        float edge = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 1.45);
        float alpha = lengthFade * edge * uOpacity;
        gl_FragColor = vec4(uColor * alpha * 1.4, alpha);
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// Highway Cinematic Post-Processing Shader (Motion Blur, DoF, Rain Tint, Vignette)
// ---------------------------------------------------------------------------
export const HighwayCinematicShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSpeedBlur: { value: 0 },
    uRainAmount: { value: 0 },
    uVignette: { value: 0.28 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uFlash: { value: new THREE.Color(0, 0, 0) },
    uPulse: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSpeedBlur;
    uniform float uRainAmount;
    uniform float uVignette;
    uniform vec3 uTint;
    uniform vec3 uFlash;
    uniform float uPulse;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - vec2(0.5, 0.46);
      float dist = length(centered);
      vec2 dir = centered / max(dist, 0.0001);

      // Subtle high-speed radial motion blur + DoF edge softness (zero blur at center!)
      float blurMask = smoothstep(0.18, 0.68, dist) * (uSpeedBlur + uPulse * 0.65);
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (blurMask > 0.001) {
        vec2 off = dir * blurMask * 0.012;
        vec3 s1 = texture2D(tDiffuse, vUv - off).rgb;
        vec3 s2 = texture2D(tDiffuse, vUv - off * 2.0).rgb;
        vec3 s3 = texture2D(tDiffuse, vUv + off * 0.7).rgb;
        col = col * 0.42 + s1 * 0.24 + s2 * 0.18 + s3 * 0.16;
      }

      // Subtle chromatic aberration on high-speed edges & rain impacts
      float ca = smoothstep(0.32, 0.85, dist) * (uSpeedBlur * 0.0028 + uRainAmount * 0.0014 + uPulse * 0.003);
      if (ca > 0.0001) {
        float r = texture2D(tDiffuse, vUv + dir * ca).r;
        float b = texture2D(tDiffuse, vUv - dir * ca).b;
        col.r = mix(col.r, r, 0.65);
        col.b = mix(col.b, b, 0.65);
      }

      // Color grade tint synced to world day/sunset/night/storm
      col *= uTint;

      // Subtle cinematic vignette (tightens gently at 280+ km/h)
      float vig = 1.0 - smoothstep(0.36, 0.96, dist) * (uVignette + uSpeedBlur * 0.16);
      col *= vig;

      // Impact / lightning flash
      col += uFlash;

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

// ---------------------------------------------------------------------------
// Extended Wet Asphalt Road Material (PBR + puddle specular sheen + rain ripples)
// ---------------------------------------------------------------------------
export function createWetAsphaltMaterial(
  texPack: HighwayTexturePack,
): {
  material: THREE.MeshPhysicalMaterial;
  uniforms: {
    uWetness: { value: number };
    uTime: { value: number };
    uSkyReflect: { value: THREE.Color };
  };
} {
  const uniforms = {
    uWetness: { value: 0 },
    uTime: { value: 0 },
    uSkyReflect: { value: new THREE.Color('#7ca4c8') },
  };
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.asphalt.map,
    normalMap: texPack.asphalt.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: texPack.asphalt.roughnessMap,
    roughness: 0.92,
    metalness: 0.08,
    clearcoat: 0.0,
    clearcoatRoughness: 0.12,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSkyReflect = uniforms.uSkyReflect;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWetness;
         uniform float uTime;
         uniform vec3 uSkyReflect;
         float hwHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
         float hwNoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           return mix(mix(hwHash(i), hwHash(i + vec2(1.0, 0.0)), f.x),
                      mix(hwHash(i + vec2(0.0, 1.0)), hwHash(i + vec2(1.0, 1.0)), f.x), f.y);
         }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float puddleMask = smoothstep(0.36, 0.72, hwNoise(vMapUv * vec2(1.8, 1.25)));
         diffuseColor.rgb *= mix(1.0, 0.56, uWetness * (0.55 + 0.45 * puddleMask));`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float rPuddle = smoothstep(0.36, 0.72, hwNoise(vMapUv * vec2(1.8, 1.25)));
         roughnessFactor = mix(roughnessFactor, 0.07, uWetness * rPuddle);
         roughnessFactor = mix(roughnessFactor, max(0.18, roughnessFactor * 0.45), uWetness);`,
      )
      .replace(
        '#include <dithering_fragment>',
        `if (uWetness > 0.02) {
           float fPuddle = smoothstep(0.36, 0.72, hwNoise(vMapUv * vec2(1.8, 1.25)));
           vec3 vd = normalize(vViewPosition);
           float fres = pow(1.0 - max(dot(normalize(normal), vd), 0.0), 3.2);
           gl_FragColor.rgb += uSkyReflect * fres * uWetness * (0.28 + 0.52 * fPuddle);
         }
         #include <dithering_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'highway-wet-asphalt-v1';

  return { material, uniforms };
}
