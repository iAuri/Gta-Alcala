import * as THREE from 'three';
import type { AreaSurMovie } from '../shared/areaSur.ts';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  opts: { srgb?: boolean; repeatX?: number; repeatY?: number; clamp?: boolean } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.clamp) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (opts.repeatX || opts.repeatY) {
      tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
    }
  }
  tex.needsUpdate = true;
  return tex;
}

/** Generate a seamless tangent-space normal map from a grayscale height buffer */
function makeNormalFromHeight(
  w: number,
  h: number,
  heights: Float32Array,
  strength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = repeatX,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (heights[y * w + xp] - heights[y * w + xm]) * strength;
      const dy = (heights[yp * w + x] - heights[ym * w + x]) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * w + x) * 4;
      d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, anisotropy, { srgb: false, repeatX, repeatY });
}

function makeLinearGrayCanvas(w: number, h: number, values: Float32Array): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const idx = i * 4;
    d[idx] = v;
    d[idx + 1] = v;
    d[idx + 2] = v;
    d[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export interface AreaSurTextureSet {
  mallFloorMap: THREE.CanvasTexture;
  mallFloorNormal: THREE.CanvasTexture;
  mallFloorRough: THREE.CanvasTexture;
  foodFloorMap: THREE.CanvasTexture;
  foodFloorNormal: THREE.CanvasTexture;
  foodFloorRough: THREE.CanvasTexture;
  terraceMap: THREE.CanvasTexture;
  terraceNormal: THREE.CanvasTexture;
  terraceRough: THREE.CanvasTexture;
  wallMap: THREE.CanvasTexture;
  wallNormal: THREE.CanvasTexture;
  wallRough: THREE.CanvasTexture;
  soffitMap: THREE.CanvasTexture;
  cinemaCarpetMap: THREE.CanvasTexture;
  cinemaCarpetNormal: THREE.CanvasTexture;
  bowlingLaneMap: THREE.CanvasTexture;
  bowlingLaneRough: THREE.CanvasTexture;
  woodCeilingMap: THREE.CanvasTexture;
  woodCeilingNormal: THREE.CanvasTexture;
  supermarketFloorMap: THREE.CanvasTexture;
  supermarketFloorRough: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  escalatorStepMap: THREE.CanvasTexture;
  directoryMap: THREE.CanvasTexture;
  tvScreenMap: THREE.CanvasTexture;
  adPosterMaps: THREE.CanvasTexture[];
  mercadonaOfferMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createAreaSurTextureSet(anisotropy: number): AreaSurTextureSet {
  const created: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    created.push(t);
    return t;
  };
  const rng = makeRng(42079);

  // ---------------------------------------------------------------------------
  // 1. Large-format polished cream-travertine porcelain floor (Albedo + Normal + Roughness)
  // ---------------------------------------------------------------------------
  const mfW = 512;
  const mfH = 512;
  const [fCanvas, fCtx] = makeCanvas(mfW, mfH);
  const mfHeight = new Float32Array(mfW * mfH);
  const mfRough = new Float32Array(mfW * mfH);
  fCtx.fillStyle = '#bfb4a2';
  fCtx.fillRect(0, 0, mfW, mfH);

  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const base = 222 + Math.floor((Math.sin(tx * 13.7 + ty * 29.1) * 0.5 + (rng() - 0.5)) * 10);
      const x0 = tx * 128;
      const y0 = ty * 128;
      // Subtle tile tonal gradient
      const tg = fCtx.createLinearGradient(x0, y0, x0 + 128, y0 + 128);
      tg.addColorStop(0, `rgb(${base + 4},${base - 2},${base - 11})`);
      tg.addColorStop(1, `rgb(${base - 5},${base - 11},${base - 20})`);
      fCtx.fillStyle = tg;
      fCtx.fillRect(x0 + 3, y0 + 3, 122, 122);

      // Organic travertine veins & mineral flecks
      for (let v = 0; v < 4; v++) {
        const alpha = 0.08 + rng() * 0.14;
        fCtx.strokeStyle = v % 2 === 0 ? `rgba(164,148,128,${alpha})` : `rgba(255,250,240,${alpha * 0.9})`;
        fCtx.lineWidth = 0.9 + rng() * 2.2;
        fCtx.beginPath();
        const sy = y0 + 10 + rng() * 108;
        fCtx.moveTo(x0 + 4, sy);
        fCtx.bezierCurveTo(
          x0 + 38,
          sy + (rng() - 0.5) * 32,
          x0 + 88,
          sy + (rng() - 0.5) * 32,
          x0 + 124,
          sy + (rng() - 0.5) * 18,
        );
        fCtx.stroke();
      }
      // Micro highlight bevel inside grout
      fCtx.strokeStyle = 'rgba(255,252,245,0.42)';
      fCtx.lineWidth = 1.5;
      fCtx.strokeRect(x0 + 4, y0 + 4, 120, 120);
      // Recessed warm grout border
      fCtx.strokeStyle = '#9e927f';
      fCtx.lineWidth = 3;
      fCtx.strokeRect(x0 + 1.5, y0 + 1.5, 125, 125);
      // Subtle brass corner diamond inlay at intersections
      fCtx.fillStyle = '#b99658';
      fCtx.beginPath();
      fCtx.moveTo(x0, y0 - 5);
      fCtx.lineTo(x0 + 5, y0);
      fCtx.lineTo(x0, y0 + 5);
      fCtx.lineTo(x0 - 5, y0);
      fCtx.closePath();
      fCtx.fill();
    }
  }
  // Build height & roughness buffers matching grout & micro stone variation
  for (let y = 0; y < mfH; y++) {
    const gy = y % 128;
    const edgeY = Math.min(gy, 128 - gy);
    for (let x = 0; x < mfW; x++) {
      const gx = x % 128;
      const edgeX = Math.min(gx, 128 - gx);
      const edge = Math.min(edgeX, edgeY);
      const idx = y * mfW + x;
      const wave =
        Math.sin(x * 0.049 + Math.cos(y * 0.032) * 1.4) * 0.04 +
        Math.sin(y * 0.095 + x * 0.025) * 0.025;
      if (edge < 3) {
        mfHeight[idx] = 0.08 + edge * 0.12;
        mfRough[idx] = 0.88;
      } else if (edge < 6) {
        mfHeight[idx] = 0.72 + (edge - 3) * 0.09 + wave;
        mfRough[idx] = 0.34;
      } else {
        mfHeight[idx] = 0.96 + wave * 0.6;
        mfRough[idx] = 0.18 + Math.abs(wave) * 1.25;
      }
    }
  }
  const mallFloorMap = track(finalizeTexture(fCanvas, anisotropy, { repeatX: 20, repeatY: 14 }));
  const mallFloorNormal = track(makeNormalFromHeight(mfW, mfH, mfHeight, 2.8, anisotropy, 20, 14));
  const mallFloorRough = track(finalizeTexture(makeLinearGrayCanvas(mfW, mfH, mfRough), anisotropy, { srgb: false, repeatX: 20, repeatY: 14 }));

  // ---------------------------------------------------------------------------
  // 2. Warm architectural Food Court terrazzo (Albedo + Normal + Roughness)
  // ---------------------------------------------------------------------------
  const fcS = 512;
  const [fcC, fcCtx] = makeCanvas(fcS, fcS);
  const fcH = new Float32Array(fcS * fcS);
  const fcR = new Float32Array(fcS * fcS);
  fcCtx.fillStyle = '#d9cbb8';
  fcCtx.fillRect(0, 0, fcS, fcS);
  const chips = ['#b88352', '#f7f3ec', '#7c6e60', '#c9a16b', '#524942', '#9b7b56'];
  for (let i = 0; i < 650; i++) {
    const px = rng() * fcS;
    const py = rng() * fcS;
    const rad = 1.6 + rng() * 5.2;
    fcCtx.fillStyle = chips[i % chips.length];
    fcCtx.beginPath();
    fcCtx.moveTo(px - rad, py);
    fcCtx.lineTo(px + (rng() - 0.5) * rad, py - rad);
    fcCtx.lineTo(px + rad, py + (rng() - 0.5) * rad * 0.8);
    fcCtx.lineTo(px - (rng() - 0.5) * rad * 0.7, py + rad * 0.85);
    fcCtx.closePath();
    fcCtx.fill();
  }
  // Brass divider strips forming 2×2 terrazzo slabs
  fcCtx.strokeStyle = '#a9874c';
  fcCtx.lineWidth = 4;
  for (let g = 0; g <= fcS; g += 256) {
    fcCtx.beginPath();
    fcCtx.moveTo(g, 0);
    fcCtx.lineTo(g, fcS);
    fcCtx.stroke();
    fcCtx.beginPath();
    fcCtx.moveTo(0, g);
    fcCtx.lineTo(fcS, g);
    fcCtx.stroke();
  }
  for (let y = 0; y < fcS; y++) {
    const edgeY = Math.min(y % 256, 256 - (y % 256));
    for (let x = 0; x < fcS; x++) {
      const edgeX = Math.min(x % 256, 256 - (x % 256));
      const idx = y * fcS + x;
      const noise = Math.sin(x * 0.17) * Math.cos(y * 0.13) * 0.035;
      if (Math.min(edgeX, edgeY) < 3) {
        fcH[idx] = 0.3;
        fcR[idx] = 0.25; // metallic brass seam
      } else {
        fcH[idx] = 0.9 + noise;
        fcR[idx] = 0.28 + Math.abs(noise) * 1.9;
      }
    }
  }
  const foodFloorMap = track(finalizeTexture(fcC, anisotropy, { repeatX: 16, repeatY: 10 }));
  const foodFloorNormal = track(makeNormalFromHeight(fcS, fcS, fcH, 2.2, anisotropy, 16, 10));
  const foodFloorRough = track(finalizeTexture(makeLinearGrayCanvas(fcS, fcS, fcR), anisotropy, { srgb: false, repeatX: 16, repeatY: 10 }));

  // ---------------------------------------------------------------------------
  // 3. Outdoor Andalusian travertine/sandstone terrace pavers (Albedo + Normal + Roughness)
  // ---------------------------------------------------------------------------
  const tcS = 512;
  const [tcC, tcCtx] = makeCanvas(tcS, tcS);
  const tcH = new Float32Array(tcS * tcS);
  const tcR = new Float32Array(tcS * tcS);
  tcCtx.fillStyle = '#8b775c';
  tcCtx.fillRect(0, 0, tcS, tcS);
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 64;
    for (let col = -1; col < 5; col++) {
      const x = col * 128 + offset;
      const y = row * 64;
      const l = 176 + Math.floor((Math.sin(row * 7.3 + col * 11.1) + (rng() - 0.5)) * 15);
      tcCtx.fillStyle = `rgb(${l + 20},${l + 2},${l - 22})`;
      tcCtx.fillRect(x + 2, y + 2, 124, 60);
      // Stone pits & warm grain
      for (let p = 0; p < 14; p++) {
        tcCtx.fillStyle = p % 2 === 0 ? 'rgba(130,104,74,0.16)' : 'rgba(248,236,216,0.16)';
        tcCtx.fillRect(x + 6 + rng() * 110, y + 6 + rng() * 48, 3 + rng() * 9, 2 + rng() * 3);
      }
      tcCtx.strokeStyle = 'rgba(255,244,225,0.28)';
      tcCtx.lineWidth = 1.2;
      tcCtx.strokeRect(x + 3.5, y + 3.5, 121, 57);
    }
  }
  for (let y = 0; y < tcS; y++) {
    const row = Math.floor(y / 64);
    const offset = row % 2 === 0 ? 0 : 64;
    const ey = Math.min(y % 64, 64 - (y % 64));
    for (let x = 0; x < tcS; x++) {
      const sx = (x - offset + tcS) % 128;
      const ex = Math.min(sx, 128 - sx);
      const e = Math.min(ex, ey);
      const idx = y * tcS + x;
      const grain = Math.sin(x * 0.21 + y * 0.08) * 0.05 + Math.cos(y * 0.31 - x * 0.11) * 0.04;
      if (e < 3) {
        tcH[idx] = 0.1;
        tcR[idx] = 0.94;
      } else {
        tcH[idx] = 0.88 + grain;
        tcR[idx] = 0.68 + Math.abs(grain) * 1.4;
      }
    }
  }
  const terraceMap = track(finalizeTexture(tcC, anisotropy, { repeatX: 16, repeatY: 4 }));
  const terraceNormal = track(makeNormalFromHeight(tcS, tcS, tcH, 3.8, anisotropy, 16, 4));
  const terraceRough = track(finalizeTexture(makeLinearGrayCanvas(tcS, tcS, tcR), anisotropy, { srgb: false, repeatX: 16, repeatY: 4 }));

  // ---------------------------------------------------------------------------
  // 4. Architectural stucco / warm limestone interior walls (Albedo + Normal + Roughness)
  // ---------------------------------------------------------------------------
  const wlS = 256;
  const [wlC, wlCtx] = makeCanvas(wlS, wlS);
  const wlH = new Float32Array(wlS * wlS);
  const wlR = new Float32Array(wlS * wlS);
  wlCtx.fillStyle = '#ece6db';
  wlCtx.fillRect(0, 0, wlS, wlS);
  for (let i = 0; i < 420; i++) {
    const g = 228 + Math.floor((rng() - 0.5) * 20);
    wlCtx.fillStyle = `rgba(${g},${g - 6},${g - 15},0.16)`;
    wlCtx.fillRect(rng() * wlS, rng() * wlS, 14 + rng() * 34, 8 + rng() * 18);
  }
  // Architectural panel joints
  wlCtx.strokeStyle = 'rgba(130,118,100,0.22)';
  wlCtx.lineWidth = 2;
  wlCtx.strokeRect(1, 1, 254, 126);
  wlCtx.strokeRect(1, 129, 254, 126);
  for (let y = 0; y < wlS; y++) {
    const seamY = y % 128;
    for (let x = 0; x < wlS; x++) {
      const idx = y * wlS + x;
      const n = Math.sin(x * 0.25 + y * 0.19) * 0.03 + Math.cos(x * 0.11 - y * 0.27) * 0.025;
      if (seamY < 2 || seamY > 126 || x < 2 || x > 253) {
        wlH[idx] = 0.25;
        wlR[idx] = 0.92;
      } else {
        wlH[idx] = 0.85 + n;
        wlR[idx] = 0.78 + n * 0.6;
      }
    }
  }
  const wallMap = track(finalizeTexture(wlC, anisotropy, { repeatX: 6, repeatY: 2 }));
  const wallNormal = track(makeNormalFromHeight(wlS, wlS, wlH, 2.4, anisotropy, 6, 2));
  const wallRough = track(finalizeTexture(makeLinearGrayCanvas(wlS, wlS, wlR), anisotropy, { srgb: false, repeatX: 6, repeatY: 2 }));

  // ---------------------------------------------------------------------------
  // 5. Dark acoustic soffit ceiling tile (for thick floor slab undersides)
  // ---------------------------------------------------------------------------
  const [sf2C, sf2Ctx] = makeCanvas(256, 256);
  sf2Ctx.fillStyle = '#2d2b2a';
  sf2Ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      sf2Ctx.fillStyle = '#383432';
      sf2Ctx.fillRect(x + 2, y + 2, 60, 60);
      sf2Ctx.strokeStyle = '#1f1d1c';
      sf2Ctx.lineWidth = 2;
      sf2Ctx.strokeRect(x + 1, y + 1, 62, 62);
    }
  }
  const soffitMap = track(finalizeTexture(sf2C, anisotropy, { repeatX: 16, repeatY: 12 }));

  // ---------------------------------------------------------------------------
  // 6. Luxury cinema carpet (deep plum/indigo with brass diamond motif + normal)
  // ---------------------------------------------------------------------------
  const ccS = 256;
  const [ccC, ccCtx] = makeCanvas(ccS, ccS);
  const ccH = new Float32Array(ccS * ccS);
  ccCtx.fillStyle = '#1d0f22';
  ccCtx.fillRect(0, 0, ccS, ccS);
  for (let i = 0; i < 600; i++) {
    ccCtx.fillStyle = i % 2 === 0 ? 'rgba(62,24,48,0.22)' : 'rgba(10,6,18,0.28)';
    ccCtx.fillRect(rng() * ccS, rng() * ccS, 4, 4);
  }
  ccCtx.strokeStyle = 'rgba(218,172,72,0.34)';
  ccCtx.lineWidth = 2.2;
  for (let y = 0; y < ccS; y += 64) {
    for (let x = 0; x < ccS; x += 64) {
      ccCtx.beginPath();
      ccCtx.moveTo(x + 32, y + 8);
      ccCtx.lineTo(x + 56, y + 32);
      ccCtx.lineTo(x + 32, y + 56);
      ccCtx.lineTo(x + 8, y + 32);
      ccCtx.closePath();
      ccCtx.stroke();
      ccCtx.fillStyle = 'rgba(218,172,72,0.24)';
      ccCtx.beginPath();
      ccCtx.arc(x + 32, y + 32, 4, 0, Math.PI * 2);
      ccCtx.fill();
    }
  }
  for (let y = 0; y < ccS; y++) {
    for (let x = 0; x < ccS; x++) {
      ccH[y * ccS + x] = 0.5 + Math.sin(x * 1.1) * Math.cos(y * 1.1) * 0.25 + (rng() - 0.5) * 0.2;
    }
  }
  const cinemaCarpetMap = track(finalizeTexture(ccC, anisotropy, { repeatX: 10, repeatY: 12 }));
  const cinemaCarpetNormal = track(makeNormalFromHeight(ccS, ccS, ccH, 1.4, anisotropy, 10, 12));

  // ---------------------------------------------------------------------------
  // 7. Oiled maple bowling lane with target arrows & glossy roughness variation
  // ---------------------------------------------------------------------------
  const [blC, blCtx] = makeCanvas(256, 1024);
  const [blR, blRCtx] = makeCanvas(256, 1024);
  blRCtx.fillStyle = '#2c2c2c';
  blRCtx.fillRect(0, 0, 256, 1024);
  for (let s = 0; s < 32; s++) {
    const shade = 204 + Math.floor(Math.sin(s * 2.1) * 18);
    blCtx.fillStyle = `rgb(${shade},${shade - 38},${shade - 88})`;
    blCtx.fillRect(s * 8, 0, 8, 1024);
    blCtx.fillStyle = 'rgba(105,62,25,0.14)';
    blCtx.fillRect(s * 8, 0, 1, 1024);
    const rv = 32 + Math.floor(Math.abs(Math.sin(s * 1.7)) * 28);
    blRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    blRCtx.fillRect(s * 8, 0, 8, 1024);
  }
  blCtx.fillStyle = '#4e2f16';
  blCtx.fillRect(0, 0, 12, 1024);
  blCtx.fillRect(244, 0, 12, 1024);
  blCtx.fillStyle = '#111827';
  blCtx.fillRect(0, 910, 256, 14);
  blCtx.fillStyle = '#7c2d12';
  for (let i = 0; i < 7; i++) {
    const ax = 44 + i * 28;
    const ay = 700 - Math.abs(i - 3) * 18;
    blCtx.beginPath();
    blCtx.moveTo(ax, ay - 22);
    blCtx.lineTo(ax - 7, ay + 6);
    blCtx.lineTo(ax + 7, ay + 6);
    blCtx.closePath();
    blCtx.fill();
  }
  blCtx.fillStyle = '#451a03';
  for (let i = 0; i < 7; i++) {
    blCtx.beginPath();
    blCtx.arc(44 + i * 28, 860, 4, 0, Math.PI * 2);
    blCtx.fill();
  }
  const bowlingLaneMap = track(finalizeTexture(blC, anisotropy, { clamp: true }));
  const bowlingLaneRough = track(finalizeTexture(blR, anisotropy, { srgb: false, clamp: true }));

  // ---------------------------------------------------------------------------
  // 8. Acoustic oak wood-slat ceiling (Albedo + Normal)
  // ---------------------------------------------------------------------------
  const wcS = 256;
  const [wcC, wcCtx] = makeCanvas(wcS, wcS);
  const wcH = new Float32Array(wcS * wcS);
  wcCtx.fillStyle = '#1e1916';
  wcCtx.fillRect(0, 0, wcS, wcS);
  for (let x = 0; x < wcS; x += 24) {
    wcCtx.fillStyle = '#a4794f';
    wcCtx.fillRect(x + 2, 0, 15, wcS);
    wcCtx.fillStyle = '#bc9063';
    wcCtx.fillRect(x + 3, 0, 3, wcS);
    wcCtx.fillStyle = '#7c5837';
    wcCtx.fillRect(x + 14, 0, 3, wcS);
  }
  for (let y = 0; y < wcS; y++) {
    for (let x = 0; x < wcS; x++) {
      const lx = x % 24;
      wcH[y * wcS + x] = lx >= 2 && lx <= 17 ? 0.92 + Math.sin(y * 0.14 + x * 0.4) * 0.04 : 0.1;
    }
  }
  const woodCeilingMap = track(finalizeTexture(wcC, anisotropy, { repeatX: 20, repeatY: 16 }));
  const woodCeilingNormal = track(makeNormalFromHeight(wcS, wcS, wcH, 4.5, anisotropy, 20, 16));

  // ---------------------------------------------------------------------------
  // 9. Mercadona bright crisp porcelain floor (Albedo + Roughness)
  // ---------------------------------------------------------------------------
  const [sfC, sfCtx] = makeCanvas(256, 256);
  const [sfrC, sfrCtx] = makeCanvas(256, 256);
  sfCtx.fillStyle = '#eef4f0';
  sfCtx.fillRect(0, 0, 256, 256);
  sfrCtx.fillStyle = '#484848';
  sfrCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      sfCtx.strokeStyle = '#c4d2c9';
      sfCtx.lineWidth = 3;
      sfCtx.strokeRect(x + 1.5, y + 1.5, 61, 61);
      sfrCtx.strokeStyle = '#d4d4d4';
      sfrCtx.lineWidth = 4;
      sfrCtx.strokeRect(x + 1.5, y + 1.5, 61, 61);
    }
  }
  const supermarketFloorMap = track(finalizeTexture(sfC, anisotropy, { repeatX: 12, repeatY: 18 }));
  const supermarketFloorRough = track(finalizeTexture(sfrC, anisotropy, { srgb: false, repeatX: 12, repeatY: 18 }));

  // ---------------------------------------------------------------------------
  // 10. Exterior parking lot asphalt (Albedo + Normal)
  // ---------------------------------------------------------------------------
  const apS = 512;
  const [apC, apCtx] = makeCanvas(apS, apS);
  const apH = new Float32Array(apS * apS);
  apCtx.fillStyle = '#323740';
  apCtx.fillRect(0, 0, apS, apS);
  for (let i = 0; i < 1600; i++) {
    const g = 38 + Math.floor(rng() * 34);
    const px = Math.floor(rng() * apS);
    const py = Math.floor(rng() * apS);
    apCtx.fillStyle = `rgb(${g},${g + 2},${g + 5})`;
    apCtx.fillRect(px, py, 3, 3);
    apH[py * apS + px] = rng();
  }
  apCtx.fillStyle = 'rgba(240,244,248,0.68)';
  for (let x = 64; x < apS; x += 128) {
    apCtx.fillRect(x, 0, 6, 180);
  }
  const asphaltMap = track(finalizeTexture(apC, anisotropy, { repeatX: 8, repeatY: 4 }));
  const asphaltNormal = track(makeNormalFromHeight(apS, apS, apH, 1.8, anisotropy, 8, 4));

  // ---------------------------------------------------------------------------
  // 11. Brushed stainless ribbed escalator tread texture (with crisp yellow safety border!)
  // ---------------------------------------------------------------------------
  const [esC, esCtx] = makeCanvas(256, 64);
  esCtx.fillStyle = '#475569';
  esCtx.fillRect(0, 0, 256, 64);
  for (let x = 14; x < 242; x += 6) {
    esCtx.fillStyle = '#64748b';
    esCtx.fillRect(x, 2, 3, 60);
    esCtx.fillStyle = '#1e293b';
    esCtx.fillRect(x + 3, 2, 2, 60);
  }
  // High-contrast safety yellow comb borders
  esCtx.fillStyle = '#facc15';
  esCtx.fillRect(0, 0, 12, 64);
  esCtx.fillRect(244, 0, 12, 64);
  esCtx.fillRect(0, 0, 256, 7);
  esCtx.fillRect(0, 57, 256, 7);
  const escalatorStepMap = track(finalizeTexture(esC, anisotropy, { clamp: true }));

  // ---------------------------------------------------------------------------
  // 12. Interactive digital directory totem screen
  // ---------------------------------------------------------------------------
  const [dirC, dirCtx] = makeCanvas(512, 768);
  const grad = dirCtx.createLinearGradient(0, 0, 0, 768);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1e293b');
  dirCtx.fillStyle = grad;
  dirCtx.fillRect(0, 0, 512, 768);
  dirCtx.fillStyle = '#d97706';
  dirCtx.fillRect(0, 0, 512, 118);
  dirCtx.fillStyle = '#ffffff';
  dirCtx.font = 'bold 46px system-ui, sans-serif';
  dirCtx.textAlign = 'center';
  dirCtx.fillText('ÁREA SUR', 256, 62);
  dirCtx.font = '600 22px system-ui, sans-serif';
  dirCtx.fillStyle = '#fef3c7';
  dirCtx.fillText('DIRECTORIO INTERACTIVO · [E]', 256, 98);
  const floorsInfo = [
    ['P2', 'RESTAURACIÓN · CINES YELMO', 'ILUSIONA BOLERA · TERRAZA', '#38bdf8'],
    ['P1', 'MODA · TECNOLOGÍA', 'BELLEZA · HOGAR · PUENTE', '#f59e0b'],
    ['P0', 'MERCADONA · PRIMARK', 'DEPORTES · PARKING', '#34d399'],
  ];
  floorsInfo.forEach(([badge, line1, line2, col], idx) => {
    const y = 175 + idx * 145;
    dirCtx.fillStyle = 'rgba(255,255,255,0.08)';
    dirCtx.fillRect(36, y, 440, 114);
    dirCtx.fillStyle = col;
    dirCtx.fillRect(36, y, 96, 114);
    dirCtx.fillStyle = '#0f172a';
    dirCtx.font = 'bold 44px system-ui, sans-serif';
    dirCtx.textAlign = 'center';
    dirCtx.fillText(badge, 84, y + 72);
    dirCtx.fillStyle = '#f8fafc';
    dirCtx.font = 'bold 21px system-ui, sans-serif';
    dirCtx.textAlign = 'left';
    dirCtx.fillText(line1, 152, y + 48);
    dirCtx.fillStyle = '#cbd5e1';
    dirCtx.font = '19px system-ui, sans-serif';
    dirCtx.fillText(line2, 152, y + 82);
  });
  dirCtx.fillStyle = '#94a3b8';
  dirCtx.font = '600 20px system-ui, sans-serif';
  dirCtx.textAlign = 'center';
  dirCtx.fillText('Pulsa [E] o toca el mapa para guiarte', 256, 692);
  const directoryMap = track(finalizeTexture(dirC, anisotropy, { clamp: true }));

  // 13. Vivid HDR TV / Monitor display artwork (for MediaMarkt, GAME, MovilSur, ByteArena)
  const [tvC, tvCtx] = makeCanvas(512, 288);
  const tvG = tvCtx.createLinearGradient(0, 0, 512, 288);
  tvG.addColorStop(0, '#0c4a6e');
  tvG.addColorStop(0.45, '#ec4899');
  tvG.addColorStop(0.75, '#f59e0b');
  tvG.addColorStop(1, '#1e1b4b');
  tvCtx.fillStyle = tvG;
  tvCtx.fillRect(0, 0, 512, 288);
  // Stylized sunset horizon & mountains
  tvCtx.fillStyle = '#fde68a';
  tvCtx.beginPath();
  tvCtx.arc(256, 150, 56, 0, Math.PI * 2);
  tvCtx.fill();
  tvCtx.fillStyle = '#1e1b4b';
  tvCtx.beginPath();
  tvCtx.moveTo(0, 288);
  tvCtx.lineTo(0, 195);
  tvCtx.lineTo(110, 130);
  tvCtx.lineTo(220, 200);
  tvCtx.lineTo(340, 118);
  tvCtx.lineTo(445, 190);
  tvCtx.lineTo(512, 160);
  tvCtx.lineTo(512, 288);
  tvCtx.closePath();
  tvCtx.fill();
  tvCtx.fillStyle = 'rgba(255,255,255,0.92)';
  tvCtx.font = '800 26px system-ui, sans-serif';
  tvCtx.textAlign = 'center';
  tvCtx.fillText('OLED 4K HDR · 120Hz', 256, 46);
  const tvScreenMap = track(finalizeTexture(tvC, anisotropy, { clamp: true }));

  // 14. Digital Mall Advertising Posters (3 original campaigns)
  const adSpecs: Array<[string, string, string, string, string]> = [
    ['NUEVA TEMPORADA', 'MODA & ESTILO · PLANTA 1', '#1e1b4b', '#ec4899', '#fde68a'],
    ['CINES YELMO', 'ESTRENOS & PALOMITAS · P2', '#450a0a', '#f59e0b', '#fef3c7'],
    ['ILUSIONA BOLERA', 'STRIKES · ARCADE · VR · P2', '#0f172a', '#22d3ee', '#a855f7'],
  ];
  const adPosterMaps = adSpecs.map(([title, sub, bg, c1, c2]) => {
    const [ac, actx] = makeCanvas(256, 384);
    const ag = actx.createLinearGradient(0, 0, 256, 384);
    ag.addColorStop(0, bg);
    ag.addColorStop(1, c1);
    actx.fillStyle = ag;
    actx.fillRect(0, 0, 256, 384);
    actx.fillStyle = 'rgba(255,255,255,0.14)';
    actx.beginPath();
    actx.arc(210, 96, 86, 0, Math.PI * 2);
    actx.fill();
    actx.strokeStyle = c2;
    actx.lineWidth = 6;
    actx.strokeRect(14, 14, 228, 356);
    actx.fillStyle = '#ffffff';
    actx.textAlign = 'center';
    actx.font = '900 24px system-ui, sans-serif';
    actx.fillText(title, 128, 175);
    actx.fillStyle = c2;
    actx.font = '700 13px system-ui, sans-serif';
    actx.fillText(sub, 128, 212);
    actx.fillStyle = 'rgba(255,255,255,0.85)';
    actx.font = '700 14px system-ui, sans-serif';
    actx.fillText('ÁREA SUR · JEREZ', 128, 336);
    return track(finalizeTexture(ac, anisotropy, { clamp: true }));
  });

  // 15. Mercadona Promo Offer Sign
  const [moC, moCtx] = makeCanvas(256, 96);
  moCtx.fillStyle = '#f97316';
  moCtx.fillRect(0, 0, 256, 96);
  moCtx.strokeStyle = '#ffffff';
  moCtx.lineWidth = 5;
  moCtx.strokeRect(6, 6, 244, 84);
  moCtx.fillStyle = '#ffffff';
  moCtx.font = '900 32px system-ui, sans-serif';
  moCtx.textAlign = 'center';
  moCtx.textBaseline = 'middle';
  moCtx.fillText('★ OFERTA ★', 128, 36);
  moCtx.font = '700 18px system-ui, sans-serif';
  moCtx.fillText('BAJADA DE PRECIO', 128, 70);
  const mercadonaOfferMap = track(finalizeTexture(moC, anisotropy, { clamp: true }));

  return {
    mallFloorMap,
    mallFloorNormal,
    mallFloorRough,
    foodFloorMap,
    foodFloorNormal,
    foodFloorRough,
    terraceMap,
    terraceNormal,
    terraceRough,
    wallMap,
    wallNormal,
    wallRough,
    soffitMap,
    cinemaCarpetMap,
    cinemaCarpetNormal,
    bowlingLaneMap,
    bowlingLaneRough,
    woodCeilingMap,
    woodCeilingNormal,
    supermarketFloorMap,
    supermarketFloorRough,
    asphaltMap,
    asphaltNormal,
    escalatorStepMap,
    directoryMap,
    tvScreenMap,
    adPosterMaps,
    mercadonaOfferMap,
    dispose: () => {
      for (const t of created) t.dispose();
    },
  };
}

export function makeFloorBladeSignTexture(
  floorLabel: string,
  subtitle: string,
  accent: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 176);
  const g = ctx.createLinearGradient(0, 0, 512, 176);
  g.addColorStop(0, '#0f172a');
  g.addColorStop(1, '#1e293b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 176);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 18, 176);
  ctx.fillRect(494, 0, 18, 176);
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 168, 512, 8);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 62px system-ui, sans-serif';
  ctx.fillText(floorLabel.toUpperCase(), 256, 74);
  ctx.fillStyle = accent;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(subtitle.toUpperCase(), 256, 130);
  return finalizeTexture(c, anisotropy, { clamp: true });
}

export function makeDirectionalSignTexture(
  title: string,
  subtitle: string,
  bg: string,
  accent: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 120, 512, 8);
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fs = title.length > 18 ? 36 : 44;
  ctx.font = `900 ${fs}px system-ui, sans-serif`;
  ctx.fillText(title.toUpperCase(), 256, 52);
  ctx.fillStyle = accent;
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(subtitle.toUpperCase(), 256, 94);
  return finalizeTexture(c, anisotropy, { clamp: true });
}

export function makeBrandFasciaTexture(
  name: string,
  subtitle: string,
  bg: string,
  fg: string,
  accent: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 144);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 144);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 9);
  ctx.fillRect(0, 135, 512, 9);
  // Subtle diagonal architectural sheen
  const sheen = ctx.createLinearGradient(0, 0, 512, 144);
  sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 144);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = name.length > 14 ? 42 : name.length > 10 ? 52 : 62;
  ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
  ctx.fillText(name.toUpperCase(), 256, 62);
  ctx.fillStyle = accent;
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(subtitle.toUpperCase().slice(0, 34), 256, 108);
  return finalizeTexture(c, anisotropy, { clamp: true });
}

export function makeMenuBoardTexture(
  title: string,
  items: Array<{ name: string; price: number }>,
  bg: string,
  accent: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`MENÚ · ${title.toUpperCase()}`, 22, 36);
  items.slice(0, 4).forEach((it, idx) => {
    const y = 98 + idx * 44;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(it.name.slice(0, 28), 24, y);
    ctx.fillStyle = accent;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${it.price} GZC`, 488, y);
  });
  return finalizeTexture(c, anisotropy, { clamp: true });
}

export function makeMoviePosterTexture(movie: AreaSurMovie, anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 384);
  const g = ctx.createLinearGradient(0, 0, 256, 384);
  g.addColorStop(0, movie.posterBg);
  g.addColorStop(0.55, movie.posterAccent2);
  g.addColorStop(1, '#05070b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = movie.posterAccent;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(128, 155, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(128, 175, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(movie.genre.toUpperCase(), 128, 42);
  const words = movie.title.split(' ');
  const mid = Math.ceil(words.length / 2);
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText(words.slice(0, mid).join(' ').toUpperCase(), 128, 275);
  ctx.fillText(words.slice(mid).join(' ').toUpperCase(), 128, 304);
  ctx.fillStyle = movie.posterAccent;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`SALA ${movie.auditorium} · ${movie.price} GZC`, 128, 344);
  return finalizeTexture(c, anisotropy, { clamp: true });
}

export function makeAisleSignTexture(label: string, color: string, anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillRect(0, 88, 256, 8);
  ctx.font = '800 32px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), 128, 48);
  return finalizeTexture(c, anisotropy, { clamp: true });
}

export function makeBowlingScoreboardTexture(
  frameScores: Array<{ label: string; total: string }>,
  currentScore: number,
  statusText: string,
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(512, 160);
  drawBowlingScoreboard(ctx, frameScores, currentScore, statusText);
  return c;
}

export function drawBowlingScoreboard(
  ctx: CanvasRenderingContext2D,
  frameScores: Array<{ label: string; total: string }>,
  currentScore: number,
  statusText: string,
) {
  ctx.fillStyle = '#090f24';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 156);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ILUSIONA BOWLING', 18, 28);
  ctx.fillStyle = '#facc15';
  ctx.textAlign = 'right';
  ctx.fillText(statusText.slice(0, 24), 494, 28);

  const count = Math.min(5, Math.max(frameScores.length, 5));
  for (let i = 0; i < count; i++) {
    const x = 16 + i * 76;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, 46, 70, 72);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`R${i + 1}`, x + 35, 62);
    const fs = frameScores[i];
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(fs?.label ?? '-', x + 35, 86);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.fillText(fs?.total ?? '', x + 35, 110);
  }
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(404, 46, 92, 72);
  ctx.fillStyle = '#facc15';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TOTAL', 450, 68);
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.fillText(String(currentScore), 450, 105);
  ctx.fillStyle = '#64748b';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('ÁREA SUR · PISTA PROFESIONAL', 256, 142);
}
