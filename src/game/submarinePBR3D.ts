import * as THREE from 'three';

export type SubmarineQualityTier = 'low' | 'medium' | 'high' | 'ultra';

export interface SubmarineQualityConfig {
  tier: SubmarineQualityTier;
  label: string;
  maxPixelRatio: number;
  minPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  enableComposer: boolean;
  enableBloom: boolean;
  enableCinematicPass: boolean;
  enableVolumetrics: boolean;
  enableCaustics: boolean;
  enableClearcoat: boolean;
  enableRain: boolean;
  snowCount: number;
  bubbleCount: number;
  pillarCount: number;
  farPillarCount: number;
  maxCreatures: number;
  oceanSegments: number;
  textureScale: number;
}

export const SUBMARINE_QUALITY_PRESETS: Record<SubmarineQualityTier, SubmarineQualityConfig> = {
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
    enableCaustics: false,
    enableClearcoat: false,
    enableRain: false,
    snowCount: 120,
    bubbleCount: 45,
    pillarCount: 22,
    farPillarCount: 12,
    maxCreatures: 4,
    oceanSegments: 48,
    textureScale: 0.5,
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
    enableCaustics: true,
    enableClearcoat: true,
    enableRain: true,
    snowCount: 220,
    bubbleCount: 80,
    pillarCount: 34,
    farPillarCount: 18,
    maxCreatures: 5,
    oceanSegments: 72,
    textureScale: 0.75,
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
    enableCaustics: true,
    enableClearcoat: true,
    enableRain: true,
    snowCount: 340,
    bubbleCount: 120,
    pillarCount: 44,
    farPillarCount: 24,
    maxCreatures: 6,
    oceanSegments: 96,
    textureScale: 1.0,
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
    enableCaustics: true,
    enableClearcoat: true,
    enableRain: true,
    snowCount: 460,
    bubbleCount: 170,
    pillarCount: 54,
    farPillarCount: 30,
    maxCreatures: 6,
    oceanSegments: 128,
    textureScale: 1.0,
  },
};

const QUALITY_STORAGE_KEY = 'alcala_submarine_quality_v2';

export function getSavedSubmarineQuality(): SubmarineQualityTier {
  try {
    const raw = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'ultra') {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'ultra';
}

export function saveSubmarineQuality(tier: SubmarineQualityTier): void {
  try {
    localStorage.setItem(QUALITY_STORAGE_KEY, tier);
  } catch {
    // Ignore storage access errors
  }
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
}

interface CachedSubCanvases {
  metalCol: HTMLCanvasElement;
  metalNorm: HTMLCanvasElement;
  metalRough: HTMLCanvasElement;
  metalMetal: HTMLCanvasElement;
  rockCol: HTMLCanvasElement;
  rockNorm: HTMLCanvasElement;
  rockRough: HTMLCanvasElement;
  scaleCol: HTMLCanvasElement;
  scaleNorm: HTMLCanvasElement;
  scaleRough: HTMLCanvasElement;
  glassNorm: HTMLCanvasElement;
  causticCol: HTMLCanvasElement;
  hazardCol: HTMLCanvasElement;
  deckCol: HTMLCanvasElement;
  deckNorm: HTMLCanvasElement;
  deckRough: HTMLCanvasElement;
  particleSoft: HTMLCanvasElement;
  bubbleRing: HTMLCanvasElement;
  gaugeDepth: HTMLCanvasElement;
  gaugeHull: HTMLCanvasElement;
  gaugePress: HTMLCanvasElement;
}

let cachedSubCanvases: CachedSubCanvases | null = null;

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Converts a grayscale height canvas (0..255) into a seamless tangent-space normal map canvas. */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const dst = oCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number): number => {
    const sx = ((x % w) + w) % w;
    const sy = ((y % h) + h) % h;
    return src[(sy * w + sx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel filter for crisp seamless PBR micro-normals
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
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      d[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);
  return out;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function bakeRivetedMetalCanvases(): {
  col: HTMLCanvasElement;
  norm: HTMLCanvasElement;
  rough: HTMLCanvasElement;
  metal: HTMLCanvasElement;
} {
  const s = 512;
  const [col, cCtx] = makeCanvas(s, s);
  const [hgt, hCtx] = makeCanvas(s, s);
  const [rough, rCtx] = makeCanvas(s, s);
  const [metal, mCtx] = makeCanvas(s, s);
  const rand = mulberry32(8421);

  // Base industrial bathyscaphe naval steel
  cCtx.fillStyle = '#2c3640';
  cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#6e6e6e'; // ~0.43 base roughness (wet steel sheen)
  rCtx.fillRect(0, 0, s, s);
  mCtx.fillStyle = '#dcdcdc'; // high metalness
  mCtx.fillRect(0, 0, s, s);

  // Panel seam layout (2x2 welded steel plates)
  const panels = [0, 256];
  for (const px of panels) {
    for (const py of panels) {
      const shade = Math.floor((rand() - 0.5) * 14);
      cCtx.fillStyle = `rgb(${44 + shade},${54 + shade},${64 + shade})`;
      cCtx.fillRect(px + 2, py + 2, 252, 252);
      // Weld bevel recess
      cCtx.strokeStyle = 'rgba(10,14,18,0.85)';
      cCtx.lineWidth = 4;
      cCtx.strokeRect(px + 1, py + 1, 254, 254);
      hCtx.strokeStyle = '#323232';
      hCtx.lineWidth = 5;
      hCtx.strokeRect(px + 1, py + 1, 254, 254);
      rCtx.strokeStyle = '#d4d4d4';
      rCtx.lineWidth = 6;
      rCtx.strokeRect(px + 1, py + 1, 254, 254);
      mCtx.strokeStyle = '#666666';
      mCtx.lineWidth = 6;
      mCtx.strokeRect(px + 1, py + 1, 254, 254);
    }
  }

  // Raised steel rivets along plate borders
  const drawRivet = (x: number, y: number) => {
    const hg = hCtx.createRadialGradient(x - 1, y - 1, 1, x, y, 6);
    hg.addColorStop(0, '#f8f8f8');
    hg.addColorStop(0.65, '#c0c0c0');
    hg.addColorStop(1, '#585858');
    hCtx.fillStyle = hg;
    hCtx.beginPath();
    hCtx.arc(x, y, 6, 0, Math.PI * 2);
    hCtx.fill();

    const cg = cCtx.createRadialGradient(x - 1.5, y - 1.5, 0.5, x, y, 5.5);
    cg.addColorStop(0, '#5a6875');
    cg.addColorStop(0.75, '#2f3842');
    cg.addColorStop(1, '#12181f');
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(x, y, 5.5, 0, Math.PI * 2);
    cCtx.fill();

    // Rust drip under random rivets
    if (rand() > 0.55) {
      const len = 10 + rand() * 34;
      const rg = cCtx.createLinearGradient(x, y + 3, x, y + len);
      rg.addColorStop(0, 'rgba(116,52,22,0.52)');
      rg.addColorStop(1, 'rgba(92,40,18,0)');
      cCtx.fillStyle = rg;
      cCtx.fillRect(x - 2, y + 3, 4, len);
      rCtx.fillStyle = 'rgba(225,225,225,0.55)';
      rCtx.fillRect(x - 2, y + 3, 4, len * 0.8);
      mCtx.fillStyle = 'rgba(70,70,70,0.65)';
      mCtx.fillRect(x - 2, y + 3, 4, len * 0.7);
    }
  };
  for (let p = 0; p < 512; p += 256) {
    for (let k = 18; k < 250; k += 28) {
      drawRivet(p + k, p + 12);
      drawRivet(p + k, p + 244);
      drawRivet(p + 12, p + k);
      drawRivet(p + 244, p + k);
    }
  }

  // Brushed directional grain + oil grime mottling
  for (let i = 0; i < 650; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 4 + rand() * 28;
    const isRust = rand() > 0.78;
    cCtx.fillStyle = isRust
      ? `rgba(110,48,20,${0.05 + rand() * 0.14})`
      : rand() > 0.5
        ? `rgba(14,20,26,${0.06 + rand() * 0.14})`
        : `rgba(120,140,158,${0.03 + rand() * 0.06})`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    rCtx.fillStyle = isRust
      ? `rgba(225,225,225,${0.2 + rand() * 0.3})`
      : `rgba(${65 + Math.floor(rand() * 80)},${65 + Math.floor(rand() * 80)},${65 + Math.floor(rand() * 80)},0.16)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    rCtx.fill();

    if (isRust) {
      mCtx.fillStyle = `rgba(60,60,60,${0.25 + rand() * 0.35})`;
      mCtx.beginPath();
      mCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
      mCtx.fill();
    }
  }

  // Crisp metallic micro-scratches (bright exposed steel, low roughness)
  for (let i = 0; i < 340; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const ang = (rand() - 0.5) * Math.PI * 2;
    const len = 6 + rand() * 38;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    const alpha = 0.08 + rand() * 0.28;
    cCtx.strokeStyle = `rgba(190,208,224,${alpha})`;
    cCtx.lineWidth = 0.5 + rand() * 1.1;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x2, y2);
    cCtx.stroke();

    hCtx.strokeStyle = `rgba(42,42,42,${0.3 + rand() * 0.3})`;
    hCtx.lineWidth = 1.0;
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x2, y2);
    hCtx.stroke();

    rCtx.strokeStyle = 'rgba(42,42,42,0.55)';
    rCtx.lineWidth = 1.2;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x2, y2);
    rCtx.stroke();

    mCtx.strokeStyle = 'rgba(255,255,255,0.65)';
    mCtx.lineWidth = 1.0;
    mCtx.beginPath();
    mCtx.moveTo(x, y);
    mCtx.lineTo(x2, y2);
    mCtx.stroke();
  }

  // Vertical water/salt runoff streaks
  for (let i = 0; i < 48; i++) {
    const x = rand() * s;
    const w = 1 + rand() * 4;
    const h = 40 + rand() * 160;
    const y = rand() * s;
    const g = cCtx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(180,210,224,0.0)');
    g.addColorStop(0.2, 'rgba(180,210,224,0.09)');
    g.addColorStop(1, 'rgba(16,24,32,0.0)');
    cCtx.fillStyle = g;
    cCtx.fillRect(x, y, w, h);
    rCtx.fillStyle = 'rgba(56,56,56,0.22)';
    rCtx.fillRect(x, y, w, h);
  }

  return { col, norm: heightToNormalCanvas(hgt, 3.2), rough, metal };
}

function bakeBasaltRockCanvases(): {
  col: HTMLCanvasElement;
  norm: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const s = 512;
  const [col, cCtx] = makeCanvas(s, s);
  const [hgt, hCtx] = makeCanvas(s, s);
  const [rough, rCtx] = makeCanvas(s, s);
  const rand = mulberry32(1917);

  cCtx.fillStyle = '#1b242c';
  cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#787878';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#a4a4a4'; // wet rock varies from glossy crevices to matte silt
  rCtx.fillRect(0, 0, s, s);

  // Layered volcanic basalt strata & angular mineral blotches
  for (let i = 0; i < 820; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const rw = 8 + rand() * 54;
    const rh = 6 + rand() * 28;
    const v = 22 + Math.floor(rand() * 38);
    const cool = Math.floor(rand() * 14);
    cCtx.fillStyle = `rgba(${v},${v + 5 + cool},${v + 10 + cool},${0.22 + rand() * 0.25})`;
    for (const ox of [-s, 0, s]) {
      for (const oy of [-s, 0, s]) {
        if (x + ox + rw < 0 || x + ox - rw > s || y + oy + rh < 0 || y + oy - rh > s) continue;
        cCtx.beginPath();
        cCtx.ellipse(x + ox, y + oy, rw, rh, (rand() - 0.5) * 0.8, 0, Math.PI * 2);
        cCtx.fill();
      }
    }
    const hv = Math.floor(65 + rand() * 150);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.28)`;
    hCtx.beginPath();
    hCtx.ellipse(x, y, rw * 0.85, rh * 0.85, (rand() - 0.5) * 0.8, 0, Math.PI * 2);
    hCtx.fill();

    const rv = Math.floor(90 + rand() * 120);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.25)`;
    rCtx.beginPath();
    rCtx.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Deep fractured rock fissures (dark AO cavity crevices!)
  for (let i = 0; i < 95; i++) {
    let x = rand() * s;
    let y = rand() * s;
    cCtx.strokeStyle = 'rgba(5,9,13,0.68)';
    cCtx.lineWidth = 1.2 + rand() * 2.8;
    hCtx.strokeStyle = 'rgba(18,18,18,0.82)';
    hCtx.lineWidth = 2 + rand() * 3.5;
    rCtx.strokeStyle = 'rgba(52,52,52,0.6)'; // damp dark sheen in crevices
    rCtx.lineWidth = 2.5;
    cCtx.beginPath();
    hCtx.beginPath();
    rCtx.beginPath();
    cCtx.moveTo(x, y);
    hCtx.moveTo(x, y);
    rCtx.moveTo(x, y);
    const steps = 4 + Math.floor(rand() * 7);
    for (let k = 0; k < steps; k++) {
      x += (rand() - 0.5) * 34;
      y += 6 + (rand() - 0.3) * 28;
      cCtx.lineTo(x, y);
      hCtx.lineTo(x, y);
      rCtx.lineTo(x, y);
    }
    cCtx.stroke();
    hCtx.stroke();
    rCtx.stroke();
  }

  // Tiny pale sea-salt/barnacle mineral specks & algae tints
  for (let i = 0; i < 520; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 0.8 + rand() * 2.6;
    if (rand() > 0.38) {
      cCtx.fillStyle = `rgba(118,136,138,${0.18 + rand() * 0.25})`;
    } else {
      cCtx.fillStyle = `rgba(38,68,58,${0.2 + rand() * 0.28})`;
    }
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
    hCtx.fillStyle = 'rgba(230,230,230,0.4)';
    hCtx.beginPath();
    hCtx.arc(x, y, r, 0, Math.PI * 2);
    hCtx.fill();
  }

  return { col, norm: heightToNormalCanvas(hgt, 4.2), rough };
}

function bakeWetFishScaleCanvases(): {
  col: HTMLCanvasElement;
  norm: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const s = 256;
  const [col, cCtx] = makeCanvas(s, s);
  const [hgt, hCtx] = makeCanvas(s, s);
  const [rough, rCtx] = makeCanvas(s, s);
  const rand = mulberry32(4291);

  // Neutral-light albedo so multiplying by each species bodyColor preserves real hue!
  cCtx.fillStyle = '#cfcfcf';
  cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#606060';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#484848'; // sleek wet mucus sheen (~0.28)
  rCtx.fillRect(0, 0, s, s);

  const cellW = 16;
  const cellH = 14;
  for (let row = -1; row <= s / cellH + 1; row++) {
    const offset = row % 2 === 0 ? 0 : cellW * 0.5;
    for (let cx = -1; cx <= s / cellW + 1; cx++) {
      const x = cx * cellW + offset;
      const y = row * cellH;
      const tint = Math.floor((rand() - 0.5) * 32);

      const cg = cCtx.createRadialGradient(x, y - 2, 1, x, y, cellW * 0.64);
      cg.addColorStop(0, `rgb(${232 + tint},${232 + tint},${232 + tint})`);
      cg.addColorStop(0.75, `rgb(${182 + tint},${182 + tint},${182 + tint})`);
      cg.addColorStop(1, `rgb(${95 + tint},${95 + tint},${95 + tint})`);
      cCtx.fillStyle = cg;
      cCtx.beginPath();
      cCtx.arc(x, y, cellW * 0.58, 0, Math.PI * 2);
      cCtx.fill();

      const hg = hCtx.createRadialGradient(x, y - 2, 1, x, y, cellW * 0.62);
      hg.addColorStop(0, '#f2f2f2');
      hg.addColorStop(0.7, '#9c9c9c');
      hg.addColorStop(1, '#262626');
      hCtx.fillStyle = hg;
      hCtx.beginPath();
      hCtx.arc(x, y, cellW * 0.56, 0, Math.PI * 2);
      hCtx.fill();

      const rv = 48 + Math.floor(rand() * 44);
      rCtx.strokeStyle = `rgb(${rv + 60},${rv + 60},${rv + 60})`;
      rCtx.lineWidth = 1.6;
      rCtx.beginPath();
      rCtx.arc(x, y, cellW * 0.52, 0, Math.PI * 2);
      rCtx.stroke();
    }
  }

  // Faint predator scars & mottled abrasion
  for (let i = 0; i < 42; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const a = (rand() - 0.5) * 1.4;
    const l = 10 + rand() * 34;
    cCtx.strokeStyle = 'rgba(255,255,255,0.22)';
    cCtx.lineWidth = 1.2;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    cCtx.stroke();
    hCtx.strokeStyle = 'rgba(20,20,20,0.45)';
    hCtx.lineWidth = 1.4;
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    hCtx.stroke();
  }

  return { col, norm: heightToNormalCanvas(hgt, 2.8), rough };
}

function bakeCausticCanvas(): HTMLCanvasElement {
  const s = 256;
  const [c, ctx] = makeCanvas(s, s);
  const rand = mulberry32(9907);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, s, s);

  // Seamless Voronoi-like bright optical caustic web
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 28; i++) {
    pts.push({ x: rand() * s, y: rand() * s });
  }
  const img = ctx.createImageData(s, s);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      let d1 = 9999;
      let d2 = 9999;
      for (let i = 0; i < pts.length; i++) {
        let dx = Math.abs(x - pts[i].x);
        let dy = Math.abs(y - pts[i].y);
        if (dx > s * 0.5) dx = s - dx;
        if (dy > s * 0.5) dy = s - dy;
        const dist = Math.hypot(dx, dy);
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
        } else if (dist < d2) {
          d2 = dist;
        }
      }
      const ridge = Math.max(0, 1 - (d2 - d1) * 0.12);
      const val = Math.pow(ridge, 3.0);
      const idx = (y * s + x) * 4;
      d[idx] = Math.round(val * 165);
      d[idx + 1] = Math.round(val * 238);
      d[idx + 2] = Math.round(val * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function bakeGlassNormalCanvas(): HTMLCanvasElement {
  const s = 256;
  const [hgt, ctx] = makeCanvas(s, s);
  const rand = mulberry32(31415);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, s, s);

  // Subtle condensation droplets + salt streaks around viewport edges
  for (let i = 0; i < 160; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const edgeDist = Math.hypot((x - s * 0.5) / (s * 0.5), (y - s * 0.5) / (s * 0.5));
    if (edgeDist < 0.45 && rand() > 0.25) continue;
    const r = 1.5 + rand() * 5.2;
    const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, 0.2, x, y, r);
    g.addColorStop(0, '#eaeaea');
    g.addColorStop(0.7, '#9e9e9e');
    g.addColorStop(1, '#707070');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Micro-scratches on thick acrylic dome
  for (let i = 0; i < 28; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const a = rand() * Math.PI * 2;
    const l = 12 + rand() * 44;
    ctx.strokeStyle = 'rgba(52,52,52,0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  return heightToNormalCanvas(hgt, 1.5);
}

function bakeHazardStripeCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#18181b';
  for (let x = -64; x < 320; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 18, 0);
    ctx.lineTo(x - 14, 64);
    ctx.lineTo(x - 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  const rand = mulberry32(77);
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rand() * 0.25})`;
    ctx.fillRect(rand() * 256, rand() * 64, 2 + rand() * 14, 1 + rand() * 3);
  }
  return c;
}

function bakeDeckGrateCanvases(): {
  col: HTMLCanvasElement;
  norm: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const s = 256;
  const [col, cCtx] = makeCanvas(s, s);
  const [hgt, hCtx] = makeCanvas(s, s);
  const [rough, rCtx] = makeCanvas(s, s);
  const rand = mulberry32(5521);

  cCtx.fillStyle = '#334155';
  cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#606060';
  hCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#888888'; // wet ship deck puddles vary roughness!
  rCtx.fillRect(0, 0, s, s);

  // Diamond anti-slip tread plate pattern
  for (let y = 0; y < s; y += 16) {
    for (let x = 0; x < s; x += 16) {
      const horiz = ((x / 16 + y / 16) % 2) === 0;
      cCtx.strokeStyle = 'rgba(100,116,139,0.55)';
      cCtx.lineWidth = 2.5;
      hCtx.strokeStyle = '#d8d8d8';
      hCtx.lineWidth = 3;
      cCtx.beginPath();
      hCtx.beginPath();
      if (horiz) {
        cCtx.moveTo(x + 3, y + 8);
        cCtx.lineTo(x + 13, y + 8);
        hCtx.moveTo(x + 3, y + 8);
        hCtx.lineTo(x + 13, y + 8);
      } else {
        cCtx.moveTo(x + 8, y + 3);
        cCtx.lineTo(x + 8, y + 13);
        hCtx.moveTo(x + 8, y + 3);
        hCtx.lineTo(x + 8, y + 13);
      }
      cCtx.stroke();
      hCtx.stroke();
    }
  }
  // Wet glossy sea-spray puddles
  for (let i = 0; i < 32; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 14 + rand() * 34;
    cCtx.fillStyle = 'rgba(15,23,42,0.22)';
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();
    rCtx.fillStyle = 'rgba(28,28,28,0.68)'; // mirror-wet!
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }
  return { col, norm: heightToNormalCanvas(hgt, 2.5), rough };
}

function bakeSoftParticleCanvas(inner: string, mid = 'rgba(200,228,248,0.42)'): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, inner);
  g.addColorStop(0.42, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return c;
}

function bakeBubbleRingCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(24, 22, 2, 32, 32, 28);
  g.addColorStop(0, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.28, 'rgba(186,230,253,0.14)');
  g.addColorStop(0.76, 'rgba(186,230,253,0.34)');
  g.addColorStop(0.92, 'rgba(255,255,255,0.88)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(32, 32, 29, 0, Math.PI * 2);
  ctx.fill();
  // Specular window glint
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(23, 21, 5, 3, -0.5, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function bakeGaugeCanvas(title: string, unit: string, danger = false, needleAngle = 1.25): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 256);
  // Dark enamel dial
  const bg = ctx.createRadialGradient(128, 120, 14, 128, 128, 122);
  bg.addColorStop(0, '#131920');
  bg.addColorStop(1, '#050709');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Brass bezel ring
  ctx.strokeStyle = danger ? '#991b1b' : '#b48238';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = danger ? '#f87171' : '#fcd34d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.stroke();

  // Graduated tick marks
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI * 0.75 + (i / 20) * Math.PI * 1.5;
    const major = i % 5 === 0;
    const isRed = danger && i >= 14;
    ctx.strokeStyle = isRed ? '#ef4444' : major ? '#fde68a' : 'rgba(226,232,240,0.6)';
    ctx.lineWidth = major ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * (major ? 74 : 84), 128 + Math.sin(a) * (major ? 74 : 84));
    ctx.lineTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96);
    ctx.stroke();
  }

  ctx.fillStyle = danger ? '#fca5a5' : '#fde68a';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 182);
  ctx.fillStyle = 'rgba(148,163,184,0.85)';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(unit, 128, 206);

  // Phosphor glowing needle
  const na = Math.PI * needleAngle;
  ctx.strokeStyle = danger ? '#ef4444' : '#38bdf8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(128 - Math.cos(na) * 18, 128 - Math.sin(na) * 18);
  ctx.lineTo(128 + Math.cos(na) * 76, 128 + Math.sin(na) * 76);
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(128, 128, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(128, 128, 5, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function getCachedSubCanvases(): CachedSubCanvases {
  if (cachedSubCanvases) return cachedSubCanvases;
  const metal = bakeRivetedMetalCanvases();
  const rock = bakeBasaltRockCanvases();
  const scale = bakeWetFishScaleCanvases();
  const deck = bakeDeckGrateCanvases();
  cachedSubCanvases = {
    metalCol: metal.col,
    metalNorm: metal.norm,
    metalRough: metal.rough,
    metalMetal: metal.metal,
    rockCol: rock.col,
    rockNorm: rock.norm,
    rockRough: rock.rough,
    scaleCol: scale.col,
    scaleNorm: scale.norm,
    scaleRough: scale.rough,
    glassNorm: bakeGlassNormalCanvas(),
    causticCol: bakeCausticCanvas(),
    hazardCol: bakeHazardStripeCanvas(),
    deckCol: deck.col,
    deckNorm: deck.norm,
    deckRough: deck.rough,
    particleSoft: bakeSoftParticleCanvas('rgba(205,235,255,0.92)'),
    bubbleRing: bakeBubbleRingCanvas(),
    gaugeDepth: bakeGaugeCanvas('PROF.', 'METROS', false, 0.92),
    gaugeHull: bakeGaugeCanvas('CASCO', 'PRESIÓN', true, 1.38),
    gaugePress: bakeGaugeCanvas('O₂ / BAR', 'RESERVA', false, 1.72),
  };
  return cachedSubCanvases;
}

function makeTexFromCanvas(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

export interface SubmarineTexturePack {
  hull: PbrTextureSet;
  rock: PbrTextureSet;
  scale: PbrTextureSet;
  deck: PbrTextureSet;
  glassNormal: THREE.CanvasTexture;
  caustic: THREE.CanvasTexture;
  hazard: THREE.CanvasTexture;
  particleSoft: THREE.CanvasTexture;
  bubbleRing: THREE.CanvasTexture;
  gaugeDepth: THREE.CanvasTexture;
  gaugeHull: THREE.CanvasTexture;
  gaugePress: THREE.CanvasTexture;
  dispose: () => void;
}

export function createSubmarineTexturePack(anisotropy: number): SubmarineTexturePack {
  const c = getCachedSubCanvases();
  const hull: PbrTextureSet = {
    map: makeTexFromCanvas(c.metalCol, true, anisotropy, 2.5, 1.0),
    normalMap: makeTexFromCanvas(c.metalNorm, false, anisotropy, 2.5, 1.0),
    roughnessMap: makeTexFromCanvas(c.metalRough, false, anisotropy, 2.5, 1.0),
    metalnessMap: makeTexFromCanvas(c.metalMetal, false, anisotropy, 2.5, 1.0),
  };
  const rock: PbrTextureSet = {
    map: makeTexFromCanvas(c.rockCol, true, anisotropy, 1.5, 1.5),
    normalMap: makeTexFromCanvas(c.rockNorm, false, anisotropy, 1.5, 1.5),
    roughnessMap: makeTexFromCanvas(c.rockRough, false, anisotropy, 1.5, 1.5),
  };
  const scale: PbrTextureSet = {
    map: makeTexFromCanvas(c.scaleCol, true, anisotropy, 2, 2),
    normalMap: makeTexFromCanvas(c.scaleNorm, false, anisotropy, 2, 2),
    roughnessMap: makeTexFromCanvas(c.scaleRough, false, anisotropy, 2, 2),
  };
  const deck: PbrTextureSet = {
    map: makeTexFromCanvas(c.deckCol, true, anisotropy, 6, 4),
    normalMap: makeTexFromCanvas(c.deckNorm, false, anisotropy, 6, 4),
    roughnessMap: makeTexFromCanvas(c.deckRough, false, anisotropy, 6, 4),
  };
  const glassNormal = makeTexFromCanvas(c.glassNorm, false, anisotropy, 1, 1, false);
  const caustic = makeTexFromCanvas(c.causticCol, true, anisotropy, 2, 2);
  const hazard = makeTexFromCanvas(c.hazardCol, true, anisotropy, 3, 1);
  const particleSoft = makeTexFromCanvas(c.particleSoft, true, 1, 1, 1, false);
  const bubbleRing = makeTexFromCanvas(c.bubbleRing, true, 1, 1, 1, false);
  const gaugeDepth = makeTexFromCanvas(c.gaugeDepth, true, anisotropy, 1, 1, false);
  const gaugeHull = makeTexFromCanvas(c.gaugeHull, true, anisotropy, 1, 1, false);
  const gaugePress = makeTexFromCanvas(c.gaugePress, true, anisotropy, 1, 1, false);

  const all: THREE.Texture[] = [
    hull.map, hull.normalMap, hull.roughnessMap, hull.metalnessMap!,
    rock.map, rock.normalMap, rock.roughnessMap,
    scale.map, scale.normalMap, scale.roughnessMap,
    deck.map, deck.normalMap, deck.roughnessMap,
    glassNormal, caustic, hazard, particleSoft, bubbleRing,
    gaugeDepth, gaugeHull, gaugePress,
  ];

  return {
    hull,
    rock,
    scale,
    deck,
    glassNormal,
    caustic,
    hazard,
    particleSoft,
    bubbleRing,
    gaugeDepth,
    gaugeHull,
    gaugePress,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}

/**
 * Custom GLSL Cinematic Underwater ShaderPass:
 * - Subtle radial Depth of Field softening at viewport periphery (keeps aiming center razor sharp!)
 * - Subtle Motion Blur streak during rapid crane drop / explosion / dive impact
 * - Underwater caustic chromatic aberration on viewport edges
 * - Meniscus refraction wave when breaching the ocean surface
 * - Rich HDR vignette & abyssal contrast curve
 */
export const UnderwaterCinematicShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uBlurAmount: { value: 0.0 },
    uRippleAmount: { value: 0.0 },
    uChromatic: { value: 0.0014 },
    uDofStrength: { value: 0.0022 },
    uVignette: { value: 0.42 },
    uWaterTint: { value: new THREE.Vector3(0.95, 1.0, 1.05) },
    uExposureBoost: { value: 1.04 },
    uFlash: { value: new THREE.Vector3(0, 0, 0) },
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
    uniform float uBlurAmount;
    uniform float uRippleAmount;
    uniform float uChromatic;
    uniform float uDofStrength;
    uniform float uVignette;
    uniform vec3 uWaterTint;
    uniform float uExposureBoost;
    uniform vec3 uFlash;
    varying vec2 vUv;

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Subtle underwater meniscus refraction ripple during dive entry
      vec2 uv = vUv;
      if (uRippleAmount > 0.001) {
        float w1 = sin(uv.y * 28.0 - uTime * 11.0) * 0.012;
        float w2 = cos(uv.x * 20.0 + uTime * 8.5) * 0.008;
        uv += vec2(w1, w2) * uRippleAmount;
      }

      // Edge chromatic dispersion mimicking thick curved bathyscaphe acrylic dome
      float ca = uChromatic * (0.25 + dist * dist * 2.2);
      vec2 caDir = center * ca;
      float r = texture2D(tDiffuse, clamp(uv + caDir, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).g;
      float b = texture2D(tDiffuse, clamp(uv - caDir, 0.001, 0.999)).b;
      vec3 col = vec3(r, g, b);

      // Subtle radial Depth-of-Field edge blur + vertical motion blur during drop/shake
      float blurRadius = max(uDofStrength * smoothstep(0.28, 0.78, dist), uBlurAmount * 0.01);
      if (blurRadius > 0.0005) {
        vec2 mDir = vec2(0.0, uBlurAmount * 0.014);
        vec3 acc = col * 0.36;
        acc += texture2D(tDiffuse, clamp(uv + vec2(blurRadius, 0.0) + mDir, 0.001, 0.999)).rgb * 0.16;
        acc += texture2D(tDiffuse, clamp(uv - vec2(blurRadius, 0.0) - mDir, 0.001, 0.999)).rgb * 0.16;
        acc += texture2D(tDiffuse, clamp(uv + vec2(0.0, blurRadius) + mDir, 0.001, 0.999)).rgb * 0.16;
        acc += texture2D(tDiffuse, clamp(uv - vec2(0.0, blurRadius) - mDir, 0.001, 0.999)).rgb * 0.16;
        col = acc;
      }

      // Underwater spectral tint, micro film grain & gentle vignette
      col *= uWaterTint * uExposureBoost;
      col += uFlash;

      float grain = (fract(sin(dot(uv * 320.0 + uTime * 37.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018;
      col += grain;

      float vig = 1.0 - smoothstep(0.32, 0.88, dist) * uVignette;
      col *= vig;

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

/**
 * Generates an animated volumetric god-ray shaft ShaderMaterial piercing down from the surface.
 */
export function createVolumetricRayMaterial(colorHex = 0x67e8f9, opacity = 0.22): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        float fresnel = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 1.75);
        float vertical = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
        float shimmer = 0.72 + 0.28 * sin(vUv.x * 26.0 + uTime * 0.9) * cos(vUv.y * 8.0 - uTime * 0.65);
        float alpha = fresnel * vertical * shimmer * uOpacity;
        gl_FragColor = vec4(uColor * (0.9 + shimmer * 0.35), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Synthesizes subtle procedural open-sea crane hydraulics + heavy splash audio using Web Audio.
 */
export function playSubmarineLaunchSfx(kind: 'crane' | 'release' | 'splash' | 'submerge'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    const makeNoise = (dur: number) => {
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    };

    if (kind === 'crane') {
      // Hydraulic winch whine + low ship horn resonance
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.linearRampToValueAtTime(132, now + 0.7);
      osc.frequency.linearRampToValueAtTime(104, now + 1.4);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(340, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.15);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.5);
    } else if (kind === 'release') {
      // Heavy metallic hook latch clank
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(84, now + 0.18);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (kind === 'splash') {
      // Deep ocean impact thud + wide whitewater roar
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(115, now);
      sub.frequency.exponentialRampToValueAtTime(32, now + 0.55);
      sg.gain.setValueAtTime(0.24, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      sub.connect(sg);
      sg.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.62);

      const n = ctx.createBufferSource();
      n.buffer = makeNoise(1.4);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980, now);
      bp.frequency.exponentialRampToValueAtTime(280, now + 1.3);
      bp.Q.setValueAtTime(0.7, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.18, now + 0.06);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      n.start(now);
      n.stop(now + 1.4);
    } else {
      // Submerge bubble rush lowpass sweep
      const n = ctx.createBufferSource();
      n.buffer = makeNoise(1.1);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 1.0);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.12, now + 0.14);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 1.08);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(ctx.destination);
      n.start(now);
      n.stop(now + 1.12);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // Ignore audio context autoplay errors
  }
}
