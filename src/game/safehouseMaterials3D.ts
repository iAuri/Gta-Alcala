/**
 * Procedural AAA PBR CanvasTexture & Material Library for the 3D Safehouse.
 *
 * Every surface generates synchronized:
 *  - Albedo map (`SRGBColorSpace`)
 *  - Tangent-space Normal map (`NoColorSpace`, fast 3x3 Sobel gradient from heightfield)
 *  - Linear Roughness map (`NoColorSpace`, calibrated [minR..maxR] from height/material mask)
 *  - Physically-calibrated `MeshPhysicalMaterial` / `MeshStandardMaterial`
 *
 * Optimization:
 *  - Surface & prop procedural canvases (albedo + normal + roughness) are cached at module
 *    scope so re-entering a house is near-instantaneous without holding stale GPU textures.
 *  - Secondary furniture/room prop materials & screen textures are initialized lazily on demand.
 */
import * as THREE from 'three';
import {
  FLOOR_FINISHES_BY_ID,
  WALL_FINISHES_BY_ID,
  type SurfaceFinishDef,
} from '../shared/safehouseLayout.ts';

interface CachedSurfaceBitmaps {
  albedo: HTMLCanvasElement;
  normal: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
}

const SURFACE_BITMAP_CACHE = new Map<string, CachedSurfaceBitmaps>();
const PROP_BITMAP_CACHE = new Map<string, CachedSurfaceBitmaps>();

function seededHash(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function makeTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  opts: {
    linear?: boolean;
    repeatX?: number;
    repeatY?: number;
    clamp?: boolean;
    anisotropy?: number;
  } = {},
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(w, h);
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!opts.clamp) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

function wrapTextureFromCanvas(
  canvas: HTMLCanvasElement,
  opts: {
    linear?: boolean;
    repeatX?: number;
    repeatY?: number;
    clamp?: boolean;
    anisotropy?: number;
  } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!opts.clamp) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws a radial gradient blob wrapped across toroidal offsets so
 * repeating textures NEVER exhibit visible square tile edges.
 */
function drawWrappedBlob(
  ctx: CanvasRenderingContext2D,
  s: number,
  cx: number,
  cy: number,
  r: number,
  innerRgba: string,
  outerRgba: string,
): void {
  const oxList = cx < r ? [0, s] : cx > s - r ? [0, -s] : [0];
  const oyList = cy < r ? [0, s] : cy > s - r ? [0, -s] : [0];
  for (const ox of oxList) {
    for (const oy of oyList) {
      const x = cx + ox;
      const y = cy + oy;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, innerRgba);
      g.addColorStop(1, outerRgba);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
}

/**
 * Fast wrapped 3x3 Sobel kernel converting a grayscale height canvas into
 * tangent-space normal + linear roughness canvases.
 */
function buildNormalAndRoughnessCanvases(
  heightCanvas: HTMLCanvasElement,
  normalStrength: number,
  minRoughness: number,
  maxRoughness: number,
  invertRoughness = true,
): { normalCanvas: HTMLCanvasElement; roughnessCanvas: HTMLCanvasElement } {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nCanvas, nCtx] = makeCanvas(w, h);
  const nImg = nCtx.createImageData(w, h);
  const nData = nImg.data;

  const [rCanvas, rCtx] = makeCanvas(w, h);
  const rImg = rCtx.createImageData(w, h);
  const rData = rImg.data;

  const isPow2W = (w & (w - 1)) === 0;
  const isPow2H = (h & (h - 1)) === 0;
  const maskW = w - 1;
  const maskH = h - 1;
  const roughSpan = (maxRoughness - minRoughness) * 255;
  const roughMinByte = minRoughness * 255;
  const inv255 = 1 / 255;
  const kStr = normalStrength * inv255;

  for (let y = 0; y < h; y++) {
    const ym1 = isPow2H ? (y - 1) & maskH : (y - 1 + h) % h;
    const yp1 = isPow2H ? (y + 1) & maskH : (y + 1) % h;
    const rowT = ym1 * w;
    const rowC = y * w;
    const rowB = yp1 * w;

    for (let x = 0; x < w; x++) {
      const xm1 = isPow2W ? (x - 1) & maskW : (x - 1 + w) % w;
      const xp1 = isPow2W ? (x + 1) & maskW : (x + 1) % w;

      const tl = src[(rowT + xm1) << 2];
      const t = src[(rowT + x) << 2];
      const tr = src[(rowT + xp1) << 2];
      const l = src[(rowC + xm1) << 2];
      const c = src[(rowC + x) << 2];
      const r = src[(rowC + xp1) << 2];
      const bl = src[(rowB + xm1) << 2];
      const b = src[(rowB + x) << 2];
      const br = src[(rowB + xp1) << 2];

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * kStr;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * kStr;

      const nx = -dX;
      const ny = -dY;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1);

      const idx = (rowC + x) << 2;
      nData[idx] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
      nData[idx + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
      nData[idx + 2] = clampByte((invLen * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;

      const tNorm = c * inv255;
      const tRough = invertRoughness ? 1 - tNorm : tNorm;
      const roughByte = clampByte(roughMinByte + tRough * roughSpan);
      rData[idx] = roughByte;
      rData[idx + 1] = roughByte;
      rData[idx + 2] = roughByte;
      rData[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return { normalCanvas: nCanvas, roughnessCanvas: rCanvas };
}

function buildNormalAndRoughnessFromHeight(
  heightCanvas: HTMLCanvasElement,
  normalStrength: number,
  minRoughness: number,
  maxRoughness: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  invertRoughness = true,
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const { normalCanvas, roughnessCanvas } = buildNormalAndRoughnessCanvases(
    heightCanvas,
    normalStrength,
    minRoughness,
    maxRoughness,
    invertRoughness,
  );
  return {
    normalMap: wrapTextureFromCanvas(normalCanvas, { linear: true, repeatX, repeatY, anisotropy }),
    roughnessMap: wrapTextureFromCanvas(roughnessCanvas, { linear: true, repeatX, repeatY, anisotropy }),
  };
}

function drawWoodGrainCanvas(
  ctx: CanvasRenderingContext2D,
  s: number,
  baseHex: string,
  darkHex: string,
  highlightRgba: string,
  seed: number,
  plankRows = 1,
): HTMLCanvasElement {
  const [hCanvas, hCtx] = makeCanvas(s, s);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#888888';
  hCtx.fillRect(0, 0, s, s);

  const rowH = s / plankRows;
  for (let row = 0; row < plankRows; row++) {
    const y0 = row * rowH;
    const tone = seededHash(row, 1, seed);
    if (plankRows > 1 && tone > 0.5) {
      ctx.fillStyle = darkHex;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(0, y0, s, rowH);
      ctx.globalAlpha = 1;
    }
    // Longitudinal fibers & cathedral rings
    const bands = Math.max(24, Math.floor(rowH * 0.45));
    for (let i = 0; i < bands; i++) {
      const y = y0 + (i / bands) * rowH;
      const amp = 1.6 + seededHash(row * 31 + i, 2, seed) * 3.5;
      const phase = seededHash(row * 19 + i, 3, seed) * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? darkHex : highlightRgba;
      ctx.globalAlpha = i % 3 === 0 ? 0.24 : 0.14;
      ctx.lineWidth = 1 + (i % 2);
      ctx.beginPath();
      for (let x = 0; x <= s; x += 8) {
        const yy = y + Math.sin((x / s) * Math.PI * 2 + phase) * amp;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();

      hCtx.strokeStyle = i % 3 === 0 ? '#6A6A6A' : '#A6A6A6';
      hCtx.lineWidth = 1.2;
      hCtx.beginPath();
      for (let x = 0; x <= s; x += 8) {
        const yy = y + Math.sin((x / s) * Math.PI * 2 + phase) * amp;
        if (x === 0) hCtx.moveTo(x, yy);
        else hCtx.lineTo(x, yy);
      }
      hCtx.stroke();
    }
    ctx.globalAlpha = 1;

    // Fine wood pores
    for (let p = 0; p < Math.floor(420 / plankRows); p++) {
      const px = seededHash(p, row, seed + 17) * s;
      const py = y0 + seededHash(p, row + 7, seed + 23) * rowH;
      const pw = 6 + seededHash(p, row + 11, seed + 29) * 16;
      ctx.fillStyle = 'rgba(20, 10, 4, 0.22)';
      ctx.fillRect(px, py, pw, 1);
      hCtx.fillStyle = '#4A4A4A';
      hCtx.fillRect(px, py, pw, 1);
    }

    if (plankRows > 1) {
      ctx.fillStyle = 'rgba(14, 9, 5, 0.5)';
      ctx.fillRect(0, y0, s, 2);
      hCtx.fillStyle = '#202020';
      hCtx.fillRect(0, y0, s, 3);
    }
  }
  return hCanvas;
}

export class SafehouseMaterialLibrary {
  private readonly anisotropy: number;
  private readonly texSize: number;
  private readonly normSize: number;
  private readonly isSoftwareGl: boolean;
  private readonly textures: THREE.Texture[] = [];
  private readonly materials = new Map<string, THREE.Material>();
  private readonly finishMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly roomSignMaterials = new Map<string, THREE.MeshBasicMaterial>();
  private readonly lazyTexCache = new Map<string, THREE.CanvasTexture>();

  readonly contactShadowTex: THREE.CanvasTexture;
  readonly windowTex: THREE.CanvasTexture;
  readonly cobwebTex: THREE.CanvasTexture;
  readonly dustDecalTex: THREE.CanvasTexture;

  readonly ceilingMat: THREE.MeshStandardMaterial;
  readonly crownMat: THREE.MeshStandardMaterial;
  readonly trimWoodMat: THREE.MeshStandardMaterial;
  readonly walnutMat: THREE.MeshPhysicalMaterial;
  readonly darkSteelMat: THREE.MeshStandardMaterial;
  readonly brushedSteelMat: THREE.MeshStandardMaterial;
  readonly brassMat: THREE.MeshStandardMaterial;
  readonly goldMat: THREE.MeshStandardMaterial;
  readonly chromeMat: THREE.MeshStandardMaterial;
  readonly slateMat: THREE.MeshStandardMaterial;
  readonly glassMat: THREE.MeshPhysicalMaterial;
  readonly terracottaMat: THREE.MeshStandardMaterial;
  readonly soilDryMat: THREE.MeshStandardMaterial;
  readonly soilWetMat: THREE.MeshStandardMaterial;
  readonly leafMat: THREE.MeshPhysicalMaterial;
  readonly leafDarkMat: THREE.MeshPhysicalMaterial;
  readonly cobwebMat: THREE.MeshBasicMaterial;
  readonly dustDecalMat: THREE.MeshBasicMaterial;

  constructor(maxAnisotropy: number, isSoftwareGl = false) {
    this.isSoftwareGl = isSoftwareGl;
    this.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
    this.texSize = isSoftwareGl ? 256 : 512;
    this.normSize = 256;

    this.contactShadowTex = this.getCachedStaticTex('contactShadow', 128, 128, (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s / 2 - 2);
      g.addColorStop(0, 'rgba(8, 6, 4, 0.58)');
      g.addColorStop(0.55, 'rgba(8, 6, 4, 0.24)');
      g.addColorStop(1, 'rgba(8, 6, 4, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }, { clamp: true, anisotropy: 2 });

    this.windowTex = this.getCachedStaticTex('windowVista', 512, 320, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#4A7CA8');
      sky.addColorStop(0.45, '#96BAD4');
      sky.addColorStop(0.72, '#EED6B8');
      sky.addColorStop(1, '#DDA478');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const sun = ctx.createRadialGradient(w * 0.74, h * 0.32, 6, w * 0.74, h * 0.32, 130);
      sun.addColorStop(0, 'rgba(255, 250, 232, 0.96)');
      sun.addColorStop(0.28, 'rgba(255, 228, 174, 0.52)');
      sun.addColorStop(1, 'rgba(255, 228, 174, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);

      for (let c = 0; c < 8; c++) {
        const cx = seededHash(c, 1, 93) * w;
        const cy = 28 + seededHash(c, 2, 93) * (h * 0.32);
        const cr = 46 + seededHash(c, 3, 93) * 60;
        const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, cr);
        cg.addColorStop(0, 'rgba(255, 248, 236, 0.36)');
        cg.addColorStop(1, 'rgba(255, 248, 236, 0)');
        ctx.fillStyle = cg;
        ctx.fillRect(cx - cr, cy - cr * 0.45, cr * 2, cr * 0.9);
      }

      const layers: Array<{ baseY: number; amp: number; color: string; seed: number }> = [
        { baseY: 0.67, amp: 0.14, color: '#7D9297', seed: 11 },
        { baseY: 0.75, amp: 0.12, color: '#5A7168', seed: 23 },
        { baseY: 0.84, amp: 0.09, color: '#394E3E', seed: 37 },
      ];
      for (const lay of layers) {
        ctx.fillStyle = lay.color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 16) {
          const t = x / w;
          const y =
            h * lay.baseY -
            Math.sin(t * Math.PI * 2.3 + lay.seed) * h * lay.amp * 0.55 -
            Math.cos(t * Math.PI * 5.1 + lay.seed) * h * lay.amp * 0.25;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = '#4B3226';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w * 0.18, h * 0.89);
      ctx.lineTo(w * 0.36, h * 0.95);
      ctx.lineTo(w, h * 0.92);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      const mist = ctx.createLinearGradient(0, h * 0.65, 0, h * 0.9);
      mist.addColorStop(0, 'rgba(255, 232, 198, 0.24)');
      mist.addColorStop(1, 'rgba(255, 232, 198, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, h * 0.65, w, h * 0.25);
    }, { clamp: true });

    this.cobwebTex = this.getCachedStaticTex('cobweb', 256, 256, (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      const spokes = 11;
      const maxR = s * 0.96;
      ctx.strokeStyle = 'rgba(232, 232, 224, 0.72)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i <= spokes; i++) {
        const ang = (i / spokes) * (Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * maxR, Math.sin(ang) * maxR);
        ctx.stroke();
      }
      const rings = 9;
      for (let rIdx = 1; rIdx <= rings; rIdx++) {
        const r = (rIdx / rings) * maxR * 0.92;
        ctx.strokeStyle = `rgba(225, 226, 218, ${0.62 - rIdx * 0.04})`;
        ctx.lineWidth = rIdx % 2 === 0 ? 1.15 : 0.85;
        ctx.beginPath();
        for (let i = 0; i < spokes; i++) {
          const a0 = (i / spokes) * (Math.PI / 2);
          const a1 = ((i + 1) / spokes) * (Math.PI / 2);
          const am = (a0 + a1) * 0.5;
          const sag = 0.88 + seededHash(rIdx, i, 409) * 0.06;
          if (i === 0) ctx.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
          ctx.quadraticCurveTo(
            Math.cos(am) * r * sag,
            Math.sin(am) * r * sag,
            Math.cos(a1) * r,
            Math.sin(a1) * r,
          );
        }
        ctx.stroke();
      }
      const cornerGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.44);
      cornerGlow.addColorStop(0, 'rgba(218, 214, 200, 0.34)');
      cornerGlow.addColorStop(1, 'rgba(218, 214, 200, 0)');
      ctx.fillStyle = cornerGlow;
      ctx.fillRect(0, 0, s, s);
    }, { clamp: true });

    this.dustDecalTex = this.getCachedStaticTex('dustDecal', 256, 256, (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      const g = ctx.createRadialGradient(s / 2, s / 2, 12, s / 2, s / 2, s / 2 - 4);
      g.addColorStop(0, 'rgba(72, 64, 50, 0.48)');
      g.addColorStop(0.58, 'rgba(64, 58, 46, 0.24)');
      g.addColorStop(1, 'rgba(64, 58, 46, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 85; i++) {
        const x = s * 0.16 + seededHash(i, 1, 521) * s * 0.68;
        const y = s * 0.16 + seededHash(i, 2, 521) * s * 0.68;
        const sz = 2 + seededHash(i, 3, 521) * 5;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 122, 108, 0.44)' : 'rgba(38, 34, 28, 0.42)';
        ctx.fillRect(x, y, sz, sz * 0.72);
      }
    }, { clamp: true, anisotropy: 2 });

    // Core cached PBR maps used by room shell, doors, grow bay, vault, and garage
    const walnutMaps = this.getPropMaps('walnut', 256, 1.45, 0.28, 0.52, 2, 2, (aCtx, s) =>
      drawWoodGrainCanvas(aCtx, s, '#563620', '#382012', 'rgba(138, 92, 54, 0.35)', 101),
    );
    const brushedMaps = this.getPropMaps('brushed', 256, 0.9, 0.18, 0.36, 2, 2, (aCtx, s) => {
      const [hCanvas, hCtx] = makeCanvas(s, s);
      aCtx.fillStyle = '#B8C0C8';
      aCtx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#808080';
      hCtx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y++) {
        const lum = Math.round(110 + seededHash(y, 1, 719) * 38);
        hCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
        hCtx.fillRect(0, y, s, 1);
      }
      for (let i = 0; i < 160; i++) {
        const y = seededHash(i, 2, 719) * s;
        const x = seededHash(i, 3, 719) * (s * 0.78);
        const w = 25 + seededHash(i, 4, 719) * 60;
        hCtx.fillStyle = i % 2 === 0 ? '#A8A8A8' : '#5E5E5E';
        hCtx.fillRect(x, y, w, 1);
      }
      return hCanvas;
    });

    // Sculpted wheel-thrown terracotta pot maps (turning ribs, porous clay, mineral patina)
    const terraMaps = this.getPropMaps('terracotta', 256, 1.4, 0.7, 0.9, 2, 1, (aCtx, s) => {
      const [hCanvas, hCtx] = makeCanvas(s, s);
      aCtx.fillStyle = '#A85838';
      aCtx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#808080';
      hCtx.fillRect(0, 0, s, s);
      // Wheel-thrown horizontal clay ribs & rim mineral efflorescence
      for (let y = 0; y < s; y += 6) {
        const rib = Math.sin((y / s) * Math.PI * 16);
        aCtx.fillStyle = rib > 0 ? 'rgba(245, 200, 170, 0.08)' : 'rgba(54, 22, 10, 0.1)';
        aCtx.fillRect(0, y, s, 4);
        const hv = Math.round(128 + rib * 24);
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(0, y, s, 4);
      }
      for (let i = 0; i < 24; i++) {
        drawWrappedBlob(
          aCtx,
          s,
          seededHash(i, 1, 71) * s,
          seededHash(i, 2, 71) * s,
          s * 0.11,
          i % 3 === 0 ? 'rgba(222, 208, 190, 0.14)' : 'rgba(68, 28, 14, 0.12)',
          'rgba(168, 88, 56, 0)',
        );
      }
      for (let i = 0; i < 1100; i++) {
        const x = seededHash(i, 1, 73) * s;
        const y = seededHash(i, 2, 73) * s;
        aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,220,190,0.09)' : 'rgba(56,22,10,0.16)';
        aCtx.fillRect(x, y, 2.5, 2);
        const hv = i % 2 === 0 ? 156 : 92;
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(x, y, 2.5, 2);
      }
      return hCanvas;
    });

    // Organic coco-coir & white perlite potting soil maps
    const soilMaps = this.getPropMaps('pottingSoil', 256, 1.75, 0.84, 0.98, 2, 2, (aCtx, s) => {
      const [hCanvas, hCtx] = makeCanvas(s, s);
      aCtx.fillStyle = '#4B3322';
      aCtx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#787878';
      hCtx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1400; i++) {
        const x = seededHash(i, 1, 881) * s;
        const y = seededHash(i, 2, 881) * s;
        const r = 1.5 + seededHash(i, 3, 881) * 3.5;
        const isPerlite = i % 21 === 0;
        aCtx.fillStyle = isPerlite
          ? 'rgba(236, 232, 222, 0.82)'
          : i % 2 === 0
            ? 'rgba(42, 26, 15, 0.65)'
            : 'rgba(110, 76, 48, 0.45)';
        aCtx.beginPath();
        aCtx.arc(x, y, r, 0, Math.PI * 2);
        aCtx.fill();
        const hv = isPerlite ? 230 : i % 2 === 0 ? 74 : 168;
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.beginPath();
        hCtx.arc(x, y, r, 0, Math.PI * 2);
        hCtx.fill();
      }
      return hCanvas;
    });

    const ceilMaps = this.getPropMaps('ceiling', 256, 0.55, 0.88, 0.96, 1, 1, (aCtx, s) => {
      const [hCanvas, hCtx] = makeCanvas(s, s);
      aCtx.fillStyle = '#DDD6C8';
      aCtx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#808080';
      hCtx.fillRect(0, 0, s, s);
      for (let i = 0; i < 650; i++) {
        const x = seededHash(i, 1, 901) * s;
        const y = seededHash(i, 2, 901) * s;
        aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,55,45,0.045)';
        aCtx.fillRect(x, y, 3, 3);
        const hv = i % 2 === 0 ? 140 : 115;
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(x, y, 3, 3);
      }
      return hCanvas;
    });

    // Core shared PBR Materials required immediately upon house entry
    this.ceilingMat = this.trackMat(
      'ceiling',
      new THREE.MeshStandardMaterial({
        map: ceilMaps.albedoMap,
        normalMap: ceilMaps.normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughnessMap: ceilMaps.roughnessMap,
        roughness: 1,
        metalness: 0.01,
        envMapIntensity: 0.45,
      }),
    );

    this.crownMat = this.trackMat(
      'crown',
      new THREE.MeshPhysicalMaterial({
        color: '#EDE7DB',
        roughness: 0.62,
        metalness: 0.02,
        clearcoat: 0.14,
        envMapIntensity: 0.6,
      }),
    );

    this.trimWoodMat = this.trackMat(
      'trimWood',
      new THREE.MeshPhysicalMaterial({
        map: walnutMaps.albedoMap,
        normalMap: walnutMaps.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: walnutMaps.roughnessMap,
        color: '#C8A589',
        roughness: 1,
        metalness: 0.04,
        clearcoat: 0.25,
        clearcoatRoughness: 0.32,
        envMapIntensity: 0.85,
      }),
    );

    this.walnutMat = this.trackMat(
      'walnut',
      new THREE.MeshPhysicalMaterial({
        map: walnutMaps.albedoMap,
        normalMap: walnutMaps.normalMap,
        normalScale: new THREE.Vector2(0.62, 0.62),
        roughnessMap: walnutMaps.roughnessMap,
        color: '#E6D6C5',
        roughness: 1,
        metalness: 0.04,
        clearcoat: 0.36,
        clearcoatRoughness: 0.24,
        envMapIntensity: 0.95,
      }),
    ) as THREE.MeshPhysicalMaterial;

    this.slateMat = this.trackMat(
      'slate',
      new THREE.MeshStandardMaterial({
        color: '#252B31',
        normalMap: terraMaps.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.62,
        metalness: 0.16,
        envMapIntensity: 0.85,
      }),
    );

    this.darkSteelMat = this.trackMat(
      'darkSteel',
      new THREE.MeshStandardMaterial({
        color: '#21272C',
        normalMap: brushedMaps.normalMap,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughnessMap: brushedMaps.roughnessMap,
        roughness: 1.15,
        metalness: 0.84,
        envMapIntensity: 1.25,
      }),
    );

    this.brushedSteelMat = this.trackMat(
      'brushedSteel',
      new THREE.MeshStandardMaterial({
        color: '#A5AEB6',
        normalMap: brushedMaps.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: brushedMaps.roughnessMap,
        roughness: 1,
        metalness: 0.92,
        envMapIntensity: 1.38,
      }),
    );

    this.brassMat = this.trackMat(
      'brass',
      new THREE.MeshStandardMaterial({
        color: '#CFA448',
        normalMap: brushedMaps.normalMap,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughnessMap: brushedMaps.roughnessMap,
        roughness: 0.9,
        metalness: 0.95,
        envMapIntensity: 1.48,
      }),
    );

    this.goldMat = this.trackMat(
      'gold',
      new THREE.MeshStandardMaterial({
        color: '#F2BF38',
        normalMap: brushedMaps.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughness: 0.16,
        metalness: 0.98,
        emissive: '#4D3200',
        emissiveIntensity: 0.12,
        envMapIntensity: 1.6,
      }),
    );

    this.chromeMat = this.trackMat(
      'chrome',
      new THREE.MeshStandardMaterial({
        color: '#E6ECF2',
        roughness: 0.08,
        metalness: 0.99,
        envMapIntensity: 1.65,
      }),
    );

    this.glassMat = this.trackMat(
      'glass',
      new THREE.MeshPhysicalMaterial({
        color: '#D8ECF8',
        transparent: true,
        opacity: 0.32,
        roughness: 0.06,
        metalness: 0.08,
        clearcoat: 1.0,
        transmission: isSoftwareGl ? 0 : 0.4,
        ior: 1.5,
        envMapIntensity: 1.4,
      }),
    ) as THREE.MeshPhysicalMaterial;

    this.terracottaMat = this.trackMat(
      'terracotta',
      new THREE.MeshStandardMaterial({
        map: terraMaps.albedoMap,
        normalMap: terraMaps.normalMap,
        normalScale: new THREE.Vector2(0.68, 0.68),
        roughnessMap: terraMaps.roughnessMap,
        roughness: 1,
        metalness: 0.02,
      }),
    );

    this.soilDryMat = this.trackMat(
      'soilDry',
      new THREE.MeshStandardMaterial({
        map: soilMaps.albedoMap,
        color: '#D6C2AD',
        normalMap: soilMaps.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: soilMaps.roughnessMap,
        roughness: 1,
        metalness: 0.0,
      }),
    );

    this.soilWetMat = this.trackMat(
      'soilWet',
      new THREE.MeshStandardMaterial({
        map: soilMaps.albedoMap,
        color: '#5C4432',
        normalMap: soilMaps.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.34,
        metalness: 0.06,
      }),
    );

    this.leafMat = this.trackMat(
      'leaf',
      new THREE.MeshPhysicalMaterial({
        color: '#3F7D38',
        normalMap: terraMaps.normalMap,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughness: 0.44,
        metalness: 0.02,
        clearcoat: 0.26,
        clearcoatRoughness: 0.38,
        sheen: 0.28,
        sheenRoughness: 0.55,
        sheenColor: new THREE.Color('#86EFAC'),
        side: THREE.DoubleSide,
      }),
    ) as THREE.MeshPhysicalMaterial;

    this.leafDarkMat = this.trackMat(
      'leafDark',
      new THREE.MeshPhysicalMaterial({
        color: '#2A5928',
        normalMap: terraMaps.normalMap,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughness: 0.5,
        metalness: 0.02,
        clearcoat: 0.2,
        clearcoatRoughness: 0.42,
        sheen: 0.22,
        sheenRoughness: 0.6,
        sheenColor: new THREE.Color('#4ADE80'),
        side: THREE.DoubleSide,
      }),
    ) as THREE.MeshPhysicalMaterial;

    this.cobwebMat = this.trackMat(
      'cobweb',
      new THREE.MeshBasicMaterial({
        map: this.cobwebTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );

    this.dustDecalMat = this.trackMat(
      'dustDecal',
      new THREE.MeshBasicMaterial({
        map: this.dustDecalTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
  }

  private getCachedStaticTex(
    key: string,
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
    opts: { linear?: boolean; repeatX?: number; repeatY?: number; clamp?: boolean; anisotropy?: number } = {},
  ): THREE.CanvasTexture {
    const existing = this.lazyTexCache.get(key);
    if (existing) return existing;
    const cacheKey = `static_${key}_${w}x${h}`;
    let cached = PROP_BITMAP_CACHE.get(cacheKey);
    if (!cached) {
      const [aCanvas, aCtx] = makeCanvas(w, h);
      draw(aCtx, w, h);
      cached = { albedo: aCanvas, normal: aCanvas, roughness: aCanvas };
      PROP_BITMAP_CACHE.set(cacheKey, cached);
    }
    const tex = this.trackTex(
      wrapTextureFromCanvas(cached.albedo, {
        linear: opts.linear,
        repeatX: opts.repeatX,
        repeatY: opts.repeatY,
        clamp: opts.clamp,
        anisotropy: opts.anisotropy ?? this.anisotropy,
      }),
    );
    this.lazyTexCache.set(key, tex);
    return tex;
  }

  private getPropMaps(
    key: string,
    size: number,
    normStr: number,
    minR: number,
    maxR: number,
    repeatX: number,
    repeatY: number,
    buildAlbedoAndHeight: (aCtx: CanvasRenderingContext2D, s: number) => HTMLCanvasElement,
    clamp = false,
  ): {
    albedoMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } {
    const cacheKey = `prop_${key}_${size}`;
    let cached = PROP_BITMAP_CACHE.get(cacheKey);
    if (!cached) {
      const [aCanvas, aCtx] = makeCanvas(size, size);
      const hCanvas = buildAlbedoAndHeight(aCtx, size);
      const { normalCanvas, roughnessCanvas } = buildNormalAndRoughnessCanvases(
        hCanvas,
        normStr,
        minR,
        maxR,
        true,
      );
      cached = { albedo: aCanvas, normal: normalCanvas, roughness: roughnessCanvas };
      PROP_BITMAP_CACHE.set(cacheKey, cached);
    }
    return {
      albedoMap: this.trackTex(
        wrapTextureFromCanvas(cached.albedo, { clamp, repeatX, repeatY, anisotropy: this.anisotropy }),
      ),
      normalMap: this.trackTex(
        wrapTextureFromCanvas(cached.normal, { linear: true, clamp, repeatX, repeatY, anisotropy: this.anisotropy }),
      ),
      roughnessMap: this.trackTex(
        wrapTextureFromCanvas(cached.roughness, { linear: true, clamp, repeatX, repeatY, anisotropy: this.anisotropy }),
      ),
    };
  }

  private getOrCreateMat<T extends THREE.Material>(key: string, factory: () => T): T {
    const existing = this.materials.get(key);
    if (existing) return existing as T;
    return this.trackMat(key, factory());
  }

  private getBrushedMaps() {
    return this.getPropMaps('brushed', 256, 0.9, 0.18, 0.36, 2, 2, (aCtx, s) => {
      const [hCanvas, hCtx] = makeCanvas(s, s);
      aCtx.fillStyle = '#B8C0C8';
      aCtx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#808080';
      hCtx.fillRect(0, 0, s, s);
      return hCanvas;
    });
  }

  private getBoucleMaps() {
    return this.getPropMaps('boucle', 256, 1.65, 0.82, 0.96, 5, 5, (aCtx, s) => {
      const [hCanvas, hCtx] = makeCanvas(s, s);
      aCtx.fillStyle = '#808080';
      aCtx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#7E7E7E';
      hCtx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2400; i++) {
        const x = seededHash(i, 1, 211) * s;
        const y = seededHash(i, 2, 211) * s;
        const v = Math.round(78 + seededHash(i, 3, 211) * 145);
        hCtx.fillStyle = `rgb(${v},${v},${v})`;
        hCtx.beginPath();
        hCtx.arc(x, y, 1.5 + (i % 3) * 0.6, 0, Math.PI * 2);
        hCtx.fill();
      }
      return hCanvas;
    });
  }

  private getLeatherMaps() {
    return this.getPropMaps('leather', 256, 1.35, 0.34, 0.56, 3, 3, (aCtx, s) => {
      const [hCanvas, hCtx] = makeCanvas(s, s);
      aCtx.fillStyle = '#808080';
      aCtx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#909090';
      hCtx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1800; i++) {
        const x = seededHash(i, 1, 503) * s;
        const y = seededHash(i, 2, 503) * s;
        const v = Math.round(118 + seededHash(i, 3, 503) * 60);
        hCtx.fillStyle = `rgb(${v},${v},${v})`;
        hCtx.fillRect(x, y, 2.2, 2.2);
      }
      for (let c = 0; c < 18; c++) {
        let x = seededHash(c, 1, 509) * s;
        let y = seededHash(c, 2, 509) * s;
        hCtx.strokeStyle = 'rgba(55,55,55,0.45)';
        hCtx.lineWidth = 1.2;
        hCtx.beginPath();
        hCtx.moveTo(x, y);
        for (let k = 0; k < 5; k++) {
          x += (seededHash(c, k + 3, 509) - 0.5) * 28;
          y += (seededHash(c, k + 8, 509) - 0.5) * 28;
          hCtx.lineTo(x, y);
        }
        hCtx.stroke();
      }
      return hCanvas;
    });
  }

  private getMarbleMaps() {
    return this.getPropMaps('calacattaProp', this.normSize, 0.72, 0.08, 0.24, 1, 1, (aCtx, s) => {
      const [hCanvas, hCtx] = makeCanvas(s, s);
      aCtx.fillStyle = '#EAE4DA';
      aCtx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#CFCFCF';
      hCtx.fillRect(0, 0, s, s);
      for (let i = 0; i < 22; i++) {
        drawWrappedBlob(
          aCtx,
          s,
          seededHash(i, 1, 311) * s,
          seededHash(i, 2, 311) * s,
          s * 0.16,
          i % 2 === 0 ? 'rgba(205, 196, 182, 0.16)' : 'rgba(255, 252, 246, 0.18)',
          'rgba(234, 228, 218, 0)',
        );
      }
      for (let v = 0; v < 9; v++) {
        let x = seededHash(v, 1, 317) * s;
        let y = 0;
        const isGold = v % 3 === 0;
        aCtx.strokeStyle = isGold ? 'rgba(186, 146, 72, 0.36)' : 'rgba(128, 122, 114, 0.34)';
        aCtx.lineWidth = isGold ? 1.6 : 2.8;
        aCtx.beginPath();
        aCtx.moveTo(x, y);
        hCtx.strokeStyle = '#9C9C9C';
        hCtx.lineWidth = 2;
        hCtx.beginPath();
        hCtx.moveTo(x, y);
        for (let step = 1; step <= 8; step++) {
          x += (seededHash(v, step + 2, 317) - 0.5) * (s * 0.18);
          y = (step * s) / 8;
          aCtx.lineTo(x, y);
          hCtx.lineTo(x, y);
        }
        aCtx.stroke();
        hCtx.stroke();
      }
      return hCanvas;
    });
  }

  // Lazy secondary textures (generated ONLY if an item or room uses them)
  get rugTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('rugAlbedo', 256, 256, (ctx, s) => {
      ctx.fillStyle = '#75291F';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#DFC9A6';
      ctx.lineWidth = 10;
      ctx.strokeRect(14, 14, s - 28, s - 28);
      ctx.strokeStyle = '#203144';
      ctx.lineWidth = 6;
      ctx.strokeRect(28, 28, s - 56, s - 56);
      ctx.strokeStyle = '#C99B58';
      ctx.lineWidth = 3;
      ctx.strokeRect(42, 42, s - 84, s - 84);
      ctx.fillStyle = '#203144';
      ctx.beginPath();
      ctx.moveTo(s / 2, 62);
      ctx.lineTo(s - 62, s / 2);
      ctx.lineTo(s / 2, s - 62);
      ctx.lineTo(62, s / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#DFC9A6';
      ctx.beginPath();
      ctx.moveTo(s / 2, 86);
      ctx.lineTo(s - 86, s / 2);
      ctx.lineTo(s / 2, s - 86);
      ctx.lineTo(86, s / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8B3A2E';
      ctx.beginPath();
      ctx.moveTo(s / 2, 108);
      ctx.lineTo(s - 108, s / 2);
      ctx.lineTo(s / 2, s - 108);
      ctx.lineTo(108, s / 2);
      ctx.closePath();
      ctx.fill();
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const j = seededHash(x, y, 221);
          ctx.fillStyle = j > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.075)';
          ctx.fillRect(x, y, 2, 1);
        }
      }
    }, { clamp: true });
  }

  get juteRugTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('juteAlbedo', 256, 256, (ctx, s) => {
      const cx = s / 2;
      const cy = s / 2;
      ctx.fillStyle = '#B49164';
      ctx.fillRect(0, 0, s, s);
      for (let r = 8; r < s / 2; r += 8) {
        ctx.strokeStyle = r % 16 === 0 ? '#D2B488' : '#8F6C42';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(60, 40, 18, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }, { clamp: true });
  }

  get tvScreenTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('tvScreen', 512, 288, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
      sky.addColorStop(0, '#0F2544');
      sky.addColorStop(0.42, '#4A3B69');
      sky.addColorStop(0.75, '#D97745');
      sky.addColorStop(1, '#FCD34D');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const sun = ctx.createRadialGradient(w * 0.56, h * 0.52, 8, w * 0.56, h * 0.52, 92);
      sun.addColorStop(0, 'rgba(255, 250, 214, 1)');
      sun.addColorStop(0.35, 'rgba(253, 200, 90, 0.72)');
      sun.addColorStop(1, 'rgba(253, 200, 90, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#2B2438';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.64);
      ctx.quadraticCurveTo(w * 0.18, h * 0.42, w * 0.38, h * 0.59);
      ctx.quadraticCurveTo(w * 0.58, h * 0.48, w * 0.76, h * 0.58);
      ctx.quadraticCurveTo(w * 0.9, h * 0.45, w, h * 0.56);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      const sea = ctx.createLinearGradient(0, h * 0.64, 0, h);
      sea.addColorStop(0, '#1C3554');
      sea.addColorStop(1, '#0B1726');
      ctx.fillStyle = sea;
      ctx.fillRect(0, h * 0.64, w, h * 0.36);
      for (let i = 0; i < 24; i++) {
        const ry = h * 0.66 + i * 4.2;
        const rw = 16 + ((i * 7) % 58);
        ctx.fillStyle = `rgba(252, 211, 77, ${0.42 - i * 0.014})`;
        ctx.fillRect(w * 0.56 - rw / 2, ry, rw, 2);
      }
      ctx.fillStyle = 'rgba(10, 14, 20, 0.56)';
      ctx.fillRect(0, h - 42, w, 42);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText('ALCALÁ CINEMA 4K', 20, h - 16);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(w - 140, h - 22, 74, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(w - 66, h - 22, 46, 4);
    }, { clamp: true });
  }

  get monitorTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('monitor', 256, 160, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0F172A');
      bg.addColorStop(0.55, '#1E1B4B');
      bg.addColorStop(1, '#0D9488');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(14, 18, 128, 108);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.fillRect(22, 32, 68, 6);
      ctx.fillStyle = 'rgba(167, 139, 250, 0.68)';
      ctx.fillRect(22, 46, 94, 5);
      ctx.fillRect(22, 58, 52, 5);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.72)';
      ctx.fillRect(22, 70, 84, 5);
      ctx.fillRect(22, 82, 40, 5);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(154, 18, 88, 108);
      for (let b = 0; b < 5; b++) {
        const bh = 22 + ((b * 19) % 58);
        ctx.fillStyle = b % 2 === 0 ? '#38BDF8' : '#2DD4BF';
        ctx.fillRect(166 + b * 14, 114 - bh, 9, bh);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(72, h - 18, w - 144, 10);
    }, { clamp: true });
  }

  get arcadeTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('arcade', 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#090314';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#EC4899';
      ctx.lineWidth = 2;
      for (let y = h * 0.54; y < h; y += 16) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let x = -60; x <= w + 60; x += 36) {
        ctx.beginPath();
        ctx.moveTo(w / 2, h * 0.52);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      const g = ctx.createLinearGradient(0, 44, 0, 128);
      g.addColorStop(0, '#FDE047');
      g.addColorStop(1, '#F43F5E');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(w / 2, 92, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090314';
      for (let s = 0; s < 5; s++) {
        ctx.fillRect(w / 2 - 50, 88 + s * 9, 100, 3);
      }
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ALCALÁ 86', w / 2, 34);
      ctx.fillStyle = '#FACC15';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('INSERT COIN', w / 2, h - 22);
    }, { clamp: true });
  }

  get paintingTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('painting', 256, 320, (ctx, w, h) => {
      ctx.fillStyle = '#EAE0CE';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#B85A3A';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.42, 74, Math.PI, 0);
      ctx.lineTo(w * 0.5 + 74, h * 0.88);
      ctx.lineTo(w * 0.5 - 74, h * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#D99E4E';
      ctx.beginPath();
      ctx.arc(w * 0.56, h * 0.3, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#364A3D';
      ctx.beginPath();
      ctx.moveTo(22, h * 0.88);
      ctx.quadraticCurveTo(w * 0.38, h * 0.58, w * 0.68, h * 0.72);
      ctx.quadraticCurveTo(w * 0.82, h * 0.66, w - 22, h * 0.78);
      ctx.lineTo(w - 22, h * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#241B14';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, w - 40, h - 40);
    }, { clamp: true });
  }

  get vinylTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('vinyl', 256, 256, (ctx, s) => {
      const c = s / 2;
      ctx.fillStyle = '#141416';
      ctx.fillRect(0, 0, s, s);
      for (let r = 34; r < 118; r += 3) {
        ctx.strokeStyle = r % 9 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.04)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(c, c, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(c, c, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(c, c, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(c, c, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }, { clamp: true });
  }

  get poolFeltTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('poolFelt', 256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#0D5E4C';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const x = seededHash(i, 1, 313) * w;
        const y = seededHash(i, 2, 313) * h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.25, 0);
      ctx.lineTo(w * 0.25, h);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }, { clamp: true });
  }

  get banknoteTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('banknote', 128, 64, (ctx, w, h) => {
      ctx.fillStyle = '#2E6A48';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#9BD1AC';
      ctx.lineWidth = 3;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#D9F99D';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E4630';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GZC', w / 2, h / 2);
      ctx.fillStyle = '#F5E7C1';
      ctx.fillRect(w / 2 - 6, 0, 12, h);
    }, { clamp: true, anisotropy: 2 });
  }

  get hygrometerTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('hygrometer', 128, 128, (ctx, s) => {
      ctx.fillStyle = '#111618';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, s - 12, s - 12);
      ctx.fillStyle = '#22D3EE';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('24.5°', s / 2, 48);
      ctx.fillStyle = '#4ADE80';
      ctx.font = 'bold 24px monospace';
      ctx.fillText('58% HR', s / 2, 84);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 12px sans-serif';
      ctx.fillText('CLIMA ÓPTIMO', s / 2, 108);
    }, { clamp: true, anisotropy: 2 });
  }

  get cinemaScreenTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('cinemaScreen', 512, 288, (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, w, h);
      sky.addColorStop(0, '#090D1F');
      sky.addColorStop(0.5, '#1B193D');
      sky.addColorStop(1, '#5B1A2D');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w * 0.5, h * 0.46, 10, w * 0.5, h * 0.46, 150);
      glow.addColorStop(0, 'rgba(244, 63, 94, 0.52)');
      glow.addColorStop(0.5, 'rgba(249, 115, 22, 0.22)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ALCALÁ PREMIERE', w / 2, h * 0.48);
      ctx.fillStyle = '#FDA4AF';
      ctx.font = '600 14px monospace';
      ctx.fillText('4K LASER · DOLBY ATMOS · HDR10+', w / 2, h * 0.58);
    }, { clamp: true });
  }

  get ledMirrorTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('ledMirror', 256, 320, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#273647');
      g.addColorStop(0.4, '#4B5E73');
      g.addColorStop(0.65, '#1F2A38');
      g.addColorStop(1, '#394B5E');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.95)';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.font = '700 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('21:45 · 22°C', w / 2, 46);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(w * 0.25, h * 0.34, w * 0.5, 4);
      ctx.fillRect(w * 0.25, h * 0.42, w * 0.36, 4);
      ctx.fillRect(w * 0.25, h * 0.5, w * 0.44, 4);
    }, { clamp: true });
  }

  get treadmillScreenTex(): THREE.CanvasTexture {
    return this.getCachedStaticTex('treadmillScreen', 256, 144, (ctx, w, h) => {
      ctx.fillStyle = '#0B1120';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#38BDF8';
      ctx.font = '800 32px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('12.4', 18, 48);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 12px sans-serif';
      ctx.fillText('KM/H', 108, 46);
      ctx.fillStyle = '#34D399';
      ctx.font = '700 22px monospace';
      ctx.fillText('148 BPM', 18, 92);
      ctx.fillStyle = '#F59E0B';
      ctx.font = '700 18px monospace';
      ctx.fillText('420 KCAL', 18, 124);
      for (let b = 0; b < 8; b++) {
        const bh = 22 + ((b * 17) % 52);
        ctx.fillStyle = b > 5 ? '#F43F5E' : '#38BDF8';
        ctx.fillRect(154 + b * 11, 118 - bh, 7, bh);
      }
    }, { clamp: true });
  }

  // Lazy secondary PBR materials
  get oakMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('oak', () => {
      const oakMaps = this.getPropMaps('oak', 256, 1.35, 0.34, 0.58, 2, 2, (aCtx, s) =>
        drawWoodGrainCanvas(aCtx, s, '#9C734B', '#725030', 'rgba(218, 178, 128, 0.38)', 202),
      );
      return new THREE.MeshPhysicalMaterial({
        map: oakMaps.albedoMap,
        normalMap: oakMaps.normalMap,
        normalScale: new THREE.Vector2(0.58, 0.58),
        roughnessMap: oakMaps.roughnessMap,
        color: '#F2E7D8',
        roughness: 1,
        metalness: 0.03,
        clearcoat: 0.24,
        clearcoatRoughness: 0.3,
        envMapIntensity: 0.85,
      });
    });
  }

  get marbleTopMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('marbleTop', () => {
      const marbleMaps = this.getMarbleMaps();
      return new THREE.MeshPhysicalMaterial({
        map: marbleMaps.albedoMap,
        normalMap: marbleMaps.normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughnessMap: marbleMaps.roughnessMap,
        roughness: 1,
        metalness: 0.04,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.25,
      });
    });
  }

  get darkMarbleMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('darkMarble', () => {
      const marbleMaps = this.getMarbleMaps();
      const dMarbleAlbedo = this.getCachedStaticTex('darkMarbleProp', this.normSize, this.normSize, (ctx, s) => {
        ctx.fillStyle = '#1E2126';
        ctx.fillRect(0, 0, s, s);
        for (let v = 0; v < 8; v++) {
          let x = seededHash(v, 1, 331) * s;
          let y = 0;
          ctx.strokeStyle = v % 2 === 0 ? 'rgba(226, 232, 240, 0.34)' : 'rgba(212, 175, 55, 0.28)';
          ctx.lineWidth = v % 2 === 0 ? 1.8 : 1.1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let step = 1; step <= 8; step++) {
            x += (seededHash(v, step + 3, 331) - 0.5) * (s * 0.18);
            y = (step * s) / 8;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      });
      return new THREE.MeshPhysicalMaterial({
        map: dMarbleAlbedo,
        normalMap: marbleMaps.normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughnessMap: marbleMaps.roughnessMap,
        roughness: 1,
        metalness: 0.06,
        clearcoat: 0.92,
        clearcoatRoughness: 0.09,
        envMapIntensity: 1.3,
      });
    });
  }

  get limestoneMat(): THREE.MeshStandardMaterial {
    return this.getOrCreateMat('limestone', () => {
      const marbleMaps = this.getMarbleMaps();
      return new THREE.MeshStandardMaterial({
        map: marbleMaps.albedoMap,
        normalMap: this.terracottaMat.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        color: '#E5DDD0',
        roughness: 0.78,
        metalness: 0.02,
        envMapIntensity: 0.65,
      });
    });
  }

  get velvetBlueMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('velvetBlue', () => {
      const boucleMaps = this.getBoucleMaps();
      return new THREE.MeshPhysicalMaterial({
        color: '#2A4D5E',
        normalMap: boucleMaps.normalMap,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughnessMap: boucleMaps.roughnessMap,
        roughness: 1,
        metalness: 0.02,
        sheen: 0.85,
        sheenRoughness: 0.52,
        sheenColor: new THREE.Color('#6FA4BD'),
        envMapIntensity: 0.65,
      });
    });
  }

  get boucleSageMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('boucleSage', () => {
      const boucleMaps = this.getBoucleMaps();
      return new THREE.MeshPhysicalMaterial({
        color: '#6B7E68',
        normalMap: boucleMaps.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: boucleMaps.roughnessMap,
        roughness: 1,
        metalness: 0.01,
        sheen: 0.7,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color('#A7B9A2'),
        envMapIntensity: 0.58,
      });
    });
  }

  get boucleCreamMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('boucleCream', () => {
      const boucleMaps = this.getBoucleMaps();
      return new THREE.MeshPhysicalMaterial({
        color: '#DFD7C8',
        normalMap: boucleMaps.normalMap,
        normalScale: new THREE.Vector2(0.68, 0.68),
        roughnessMap: boucleMaps.roughnessMap,
        roughness: 1,
        metalness: 0.01,
        sheen: 0.68,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color('#FAF6EE'),
        envMapIntensity: 0.62,
      });
    });
  }

  get leatherCognacMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('leatherCognac', () => {
      const leatherMaps = this.getLeatherMaps();
      return new THREE.MeshPhysicalMaterial({
        color: '#7B4122',
        normalMap: leatherMaps.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: leatherMaps.roughnessMap,
        roughness: 1,
        metalness: 0.04,
        clearcoat: 0.16,
        clearcoatRoughness: 0.44,
        sheen: 0.25,
        sheenRoughness: 0.55,
        sheenColor: new THREE.Color('#B5734A'),
        envMapIntensity: 0.85,
      });
    });
  }

  get leatherBlackMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('leatherBlack', () => {
      const leatherMaps = this.getLeatherMaps();
      return new THREE.MeshPhysicalMaterial({
        color: '#1A1E23',
        normalMap: leatherMaps.normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughnessMap: leatherMaps.roughnessMap,
        roughness: 1,
        metalness: 0.04,
        clearcoat: 0.18,
        clearcoatRoughness: 0.4,
        envMapIntensity: 0.9,
      });
    });
  }

  get leatherBurgundyMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('leatherBurgundy', () => {
      const leatherMaps = this.getLeatherMaps();
      return new THREE.MeshPhysicalMaterial({
        color: '#5A1B23',
        normalMap: leatherMaps.normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughnessMap: leatherMaps.roughnessMap,
        roughness: 1,
        metalness: 0.04,
        clearcoat: 0.2,
        clearcoatRoughness: 0.38,
        envMapIntensity: 0.88,
      });
    });
  }

  get creamCeramicMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('creamCeramic', () =>
      new THREE.MeshPhysicalMaterial({
        color: '#ECE7DF',
        roughness: 0.15,
        metalness: 0.03,
        clearcoat: 0.88,
        clearcoatRoughness: 0.09,
        envMapIntensity: 1.2,
      }),
    );
  }

  get redEnamelMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('redEnamel', () => {
      const brushedMaps = this.getBrushedMaps();
      return new THREE.MeshPhysicalMaterial({
        color: '#A91B1B',
        normalMap: brushedMaps.normalMap,
        normalScale: new THREE.Vector2(0.2, 0.2),
        roughness: 0.26,
        metalness: 0.48,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.22,
      });
    });
  }

  get liftBlueMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('liftBlue', () => {
      const brushedMaps = this.getBrushedMaps();
      return new THREE.MeshPhysicalMaterial({
        color: '#1E4694',
        normalMap: brushedMaps.normalMap,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughness: 0.34,
        metalness: 0.56,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
        envMapIntensity: 1.15,
      });
    });
  }

  get showerGlassMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('showerGlass', () =>
      new THREE.MeshPhysicalMaterial({
        color: '#CFE8F7',
        transparent: true,
        opacity: this.isSoftwareGl ? 0.28 : 0.92,
        roughness: 0.05,
        metalness: 0.04,
        transmission: this.isSoftwareGl ? 0 : 0.85,
        ior: 1.52,
        thickness: 0.08,
        clearcoat: 1.0,
        envMapIntensity: 1.4,
      }),
    );
  }

  get mirrorMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('mirror', () =>
      new THREE.MeshPhysicalMaterial({
        color: '#E2E8F0',
        roughness: 0.04,
        metalness: 0.98,
        clearcoat: 1.0,
        envMapIntensity: 1.68,
      }),
    );
  }

  get rubberMat(): THREE.MeshStandardMaterial {
    return this.getOrCreateMat('rubber', () => {
      const boucleMaps = this.getBoucleMaps();
      return new THREE.MeshStandardMaterial({
        color: '#181A1C',
        normalMap: boucleMaps.normalMap,
        normalScale: new THREE.Vector2(0.3, 0.3),
        roughness: 0.86,
        metalness: 0.04,
      });
    });
  }

  get rugMat(): THREE.MeshPhysicalMaterial {
    return this.getOrCreateMat('rugMat', () => {
      const rugMaps = this.getPropMaps('rugH', 256, 1.4, 0.86, 0.98, 1, 1, (aCtx, s) => {
        const [hCanvas, hCtx] = makeCanvas(s, s);
        aCtx.fillStyle = '#808080';
        aCtx.fillRect(0, 0, s, s);
        hCtx.fillStyle = '#A0A0A0';
        hCtx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 2) {
          for (let x = 0; x < s; x += 2) {
            const j = seededHash(x, y, 221);
            const hv = Math.round(120 + j * 95);
            hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
            hCtx.fillRect(x, y, 2, 2);
          }
        }
        return hCanvas;
      }, true);
      return new THREE.MeshPhysicalMaterial({
        map: this.rugTex,
        normalMap: rugMaps.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: rugMaps.roughnessMap,
        roughness: 1,
        sheen: 0.45,
        sheenRoughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
    });
  }

  get juteRugMat(): THREE.MeshStandardMaterial {
    return this.getOrCreateMat('juteRugMat', () => {
      const juteMaps = this.getPropMaps('juteH', 256, 1.8, 0.88, 0.98, 1, 1, (aCtx, s) => {
        const [hCanvas, hCtx] = makeCanvas(s, s);
        aCtx.fillStyle = '#808080';
        aCtx.fillRect(0, 0, s, s);
        hCtx.fillStyle = '#707070';
        hCtx.fillRect(0, 0, s, s);
        for (let r = 8; r < s / 2; r += 8) {
          hCtx.strokeStyle = '#E0E0E0';
          hCtx.lineWidth = 5;
          hCtx.beginPath();
          hCtx.arc(s / 2, s / 2, r, 0, Math.PI * 2);
          hCtx.stroke();
        }
        return hCanvas;
      }, true);
      return new THREE.MeshStandardMaterial({
        map: this.juteRugTex,
        normalMap: juteMaps.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: juteMaps.roughnessMap,
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
    });
  }

  get hazardStripeMat(): THREE.MeshStandardMaterial {
    return this.getOrCreateMat('hazardStripe', () => {
      const hazardTex = this.getCachedStaticTex('hazardStripe', 256, 64, (ctx, w, h) => {
        ctx.fillStyle = '#EAB308';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#18181B';
        for (let x = -h; x < w + h; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, h);
          ctx.lineTo(x + 16, h);
          ctx.lineTo(x + 16 + h, 0);
          ctx.lineTo(x + h, 0);
          ctx.closePath();
          ctx.fill();
        }
      }, { repeatX: 6, repeatY: 1 });
      return new THREE.MeshStandardMaterial({
        map: hazardTex,
        roughness: 0.46,
        metalness: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
    });
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex);
    return tex;
  }

  private trackMat<T extends THREE.Material>(key: string, mat: T): T {
    this.materials.set(key, mat);
    return mat;
  }

  /** Returns a cached world-metric PBR material for a wall finish ID (`1 UV = 1 tile` = 1.8m). */
  getWallMaterial(finishId: string): THREE.MeshStandardMaterial {
    const cacheKey = `wall_${finishId}`;
    const existing = this.finishMaterials.get(cacheKey);
    if (existing) return existing;

    const def = WALL_FINISHES_BY_ID.get(finishId) ?? WALL_FINISHES_BY_ID.get('warm_plaster')!;
    const mat = this.createSurfaceMaterial(def, 'wall');
    this.finishMaterials.set(cacheKey, mat);
    return mat;
  }

  /** Returns a cached world-metric PBR material for a floor finish ID (`1 UV = 1 tile` = 1.8m). */
  getFloorMaterial(finishId: string): THREE.MeshStandardMaterial {
    const cacheKey = `floor_${finishId}`;
    const existing = this.finishMaterials.get(cacheKey);
    if (existing) return existing;

    const def = FLOOR_FINISHES_BY_ID.get(finishId) ?? FLOOR_FINISHES_BY_ID.get('oak_parquet')!;
    const mat = this.createSurfaceMaterial(def, 'floor');
    this.finishMaterials.set(cacheKey, mat);
    return mat;
  }

  private createSurfaceMaterial(
    def: SurfaceFinishDef,
    kind: 'wall' | 'floor',
  ): THREE.MeshStandardMaterial {
    const s = this.texSize;
    const ns = this.normSize;
    const cacheKey = `${s}x${ns}_${def.id}`;
    let bitmaps = SURFACE_BITMAP_CACHE.get(cacheKey);

    if (!bitmaps) {
      const [aCanvas, aCtx] = makeCanvas(s, s);
      const [hCanvas, hCtx] = makeCanvas(ns, ns);

      hCtx.save();
      hCtx.scale(ns / s, ns / s);
      this.drawPatternAlbedoAndHeight(aCtx, hCtx, s, def);
      hCtx.restore();

      const minR = Math.max(0.06, def.roughness - (def.pattern === 'abandoned' || def.pattern === 'worn_subfloor' ? 0.2 : 0.16));
      const maxR = Math.min(0.99, def.roughness + (def.pattern === 'abandoned' || def.pattern === 'worn_subfloor' ? 0.14 : 0.15));
      const normStrength =
        def.pattern === 'abandoned' || def.pattern === 'worn_subfloor'
          ? 2.45
          : def.pattern === 'brick' || def.pattern === 'zellige' || def.pattern === 'wood_slats' || def.pattern === 'wainscot'
            ? 2.55
            : def.pattern === 'painted'
              ? 0.88
              : def.pattern === 'marble'
                ? 1.35
                : def.pattern === 'plaster'
                  ? 1.05
                  : def.pattern === 'concrete'
                    ? 1.35
                    : 1.95;

      const { normalCanvas, roughnessCanvas } = buildNormalAndRoughnessCanvases(
        hCanvas,
        normStrength,
        minR,
        maxR,
        true,
      );
      bitmaps = { albedo: aCanvas, normal: normalCanvas, roughness: roughnessCanvas };
      SURFACE_BITMAP_CACHE.set(cacheKey, bitmaps);
    }

    const albedo = this.trackTex(
      wrapTextureFromCanvas(bitmaps.albedo, { linear: false, repeatX: 1, repeatY: 1, anisotropy: this.anisotropy }),
    );
    const normalMap = this.trackTex(
      wrapTextureFromCanvas(bitmaps.normal, { linear: true, repeatX: 1, repeatY: 1, anisotropy: this.anisotropy }),
    );
    const roughnessMap = this.trackTex(
      wrapTextureFromCanvas(bitmaps.roughness, { linear: true, repeatX: 1, repeatY: 1, anisotropy: this.anisotropy }),
    );

    const normScale =
      def.pattern === 'abandoned' || def.pattern === 'worn_subfloor'
        ? 0.82
        : def.pattern === 'brick' || def.pattern === 'zellige' || def.pattern === 'wood_slats' || def.pattern === 'wainscot'
          ? 0.92
          : def.pattern === 'marble'
            ? 0.52
            : def.pattern === 'painted'
              ? 0.36
              : def.pattern === 'plaster'
                ? 0.45
                : 0.68;
    const isGlossy = def.roughness < 0.36;
    const isFabric = def.pattern === 'carpet' || def.pattern === 'acoustic_dark';
    const isPlasterLike = def.pattern === 'plaster' || def.pattern === 'painted';

    if (isGlossy || isFabric || isPlasterLike) {
      return new THREE.MeshPhysicalMaterial({
        map: albedo,
        normalMap,
        normalScale: new THREE.Vector2(normScale, normScale),
        roughnessMap,
        roughness: 1,
        metalness: def.metalness,
        clearcoat: isGlossy ? 0.78 : def.pattern === 'painted' ? 0.14 : 0,
        clearcoatRoughness: isGlossy ? 0.1 : 0.34,
        sheen: isFabric ? 0.6 : isPlasterLike ? 0.18 : 0,
        sheenRoughness: isFabric ? 0.8 : 0.62,
        ...(isFabric || isPlasterLike ? { sheenColor: new THREE.Color(def.secondaryColor) } : {}),
        envMapIntensity: def.metalness > 0.4 ? 1.38 : kind === 'floor' ? 1.08 : 0.92,
      });
    }

    return new THREE.MeshStandardMaterial({
      map: albedo,
      normalMap,
      normalScale: new THREE.Vector2(normScale, normScale),
      roughnessMap,
      roughness: 1,
      metalness: def.metalness,
      envMapIntensity: def.metalness > 0.4 ? 1.3 : 0.82,
    });
  }

  private drawPatternAlbedoAndHeight(
    ctx: CanvasRenderingContext2D,
    hCtx: CanvasRenderingContext2D,
    s: number,
    def: SurfaceFinishDef,
  ): void {
    ctx.fillStyle = def.baseColor;
    ctx.fillRect(0, 0, s, s);
    hCtx.fillStyle = '#848484';
    hCtx.fillRect(0, 0, s, s);

    const p = def.pattern;

    if (p === 'abandoned') {
      // Seamless gritty abandoned plaster: broad damp stains, flaking paint patches, subtle fine scuffs & dense mineral grit
      for (let i = 0; i < 65; i++) {
        const cx = seededHash(i, 1, 617) * s;
        const cy = seededHash(i, 2, 617) * s;
        const r = s * (0.16 + seededHash(i, 3, 617) * 0.28);
        const pick = i % 4;
        const col =
          pick === 0
            ? 'rgba(42, 36, 28, 0.08)'
            : pick === 1
              ? 'rgba(74, 66, 52, 0.075)'
              : pick === 2
                ? 'rgba(26, 22, 18, 0.07)'
                : 'rgba(154, 144, 124, 0.07)';
        drawWrappedBlob(ctx, s, cx, cy, r, col, 'rgba(90,82,70,0)');
        drawWrappedBlob(
          hCtx,
          s,
          cx,
          cy,
          r,
          pick % 2 === 0 ? 'rgba(104,104,104,0.14)' : 'rgba(150,150,150,0.14)',
          'rgba(132,132,132,0)',
        );
      }

      // Vertical damp/soot wash streaks
      for (let d = 0; d < 28; d++) {
        const dx = seededHash(d, 1, 659) * s;
        const dy = seededHash(d, 2, 659) * s;
        const len = s * (0.2 + seededHash(d, 3, 659) * 0.36);
        const w = 5 + seededHash(d, 4, 659) * 14;
        for (const oy of [-s, 0, s]) {
          const grad = ctx.createLinearGradient(dx, dy + oy, dx, dy + oy + len);
          grad.addColorStop(0, 'rgba(32, 27, 20, 0.13)');
          grad.addColorStop(0.65, 'rgba(48, 41, 32, 0.06)');
          grad.addColorStop(1, 'rgba(48, 41, 32, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(dx - w / 2, dy + oy, w, len);
        }
      }

      // Irregular small peeled paint chips & plaster flakes
      for (let k = 0; k < 72; k++) {
        const fx = seededHash(k, 1, 631) * s;
        const fy = seededHash(k, 2, 631) * s;
        const fw = 2.5 + seededHash(k, 3, 631) * 6;
        const fh = 1.8 + seededHash(k, 4, 631) * 4.5;
        ctx.fillStyle = k % 2 === 0 ? 'rgba(44,38,30,0.22)' : 'rgba(190,180,160,0.15)';
        ctx.fillRect(fx, fy, fw, fh);
        hCtx.fillStyle = k % 2 === 0 ? '#5A5A5A' : '#B2B2B2';
        hCtx.fillRect(fx, fy, fw, fh);
      }

      // Subtle hairline cracks & long scattered scuff marks (natural wear, zero bold repeating glyph shapes)
      for (let c = 0; c < 64; c++) {
        const cx = seededHash(c, 1, 907) * s;
        const cy = seededHash(c, 2, 907) * s;
        const baseAngle = seededHash(c, 3, 907) * Math.PI * 2;
        const isCrack = c % 6 === 0;
        ctx.strokeStyle = isCrack ? 'rgba(34, 28, 21, 0.2)' : 'rgba(44, 38, 30, 0.11)';
        ctx.lineWidth = isCrack ? 0.95 : 0.7;
        hCtx.strokeStyle = isCrack ? '#484848' : '#6A6A6A';
        hCtx.lineWidth = isCrack ? 1.3 : 0.95;
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            let px = cx + ox;
            let py = cy + oy;
            ctx.beginPath();
            ctx.moveTo(px, py);
            hCtx.beginPath();
            hCtx.moveTo(px, py);
            const segs = isCrack ? 6 : 3;
            for (let st = 0; st < segs; st++) {
              const stepAng = baseAngle + (seededHash(c * 7, st, 919) - 0.5) * 0.48;
              const stepLen = s * (0.015 + seededHash(c * 5, st, 929) * 0.032);
              px += Math.cos(stepAng) * stepLen;
              py += Math.sin(stepAng) * stepLen;
              ctx.lineTo(px, py);
              hCtx.lineTo(px, py);
            }
            ctx.stroke();
            hCtx.stroke();
          }
        }
      }

      // Dense rough mineral sand + weathered grime specks
      const grains = Math.floor(s * 12);
      for (let sp = 0; sp < grains; sp++) {
        const x = seededHash(sp, 1, 643) * s;
        const y = seededHash(sp, 2, 643) * s;
        const sz = sp % 5 === 0 ? 2.4 : 1.5;
        ctx.fillStyle = sp % 3 === 0 ? 'rgba(24,20,16,0.24)' : sp % 3 === 1 ? 'rgba(58,52,43,0.16)' : 'rgba(202,190,170,0.12)';
        ctx.fillRect(x, y, sz, sz);
        hCtx.fillStyle = sp % 2 === 0 ? '#626262' : '#A2A2A2';
        hCtx.fillRect(x, y, sz, sz);
      }
      return;
    }

    if (p === 'worn_subfloor') {
      // Gritty scuffed concrete subfloor: heavy dirt/oil stains, spalled pits & diagonal drag scratches
      for (let i = 0; i < 105; i++) {
        const sx = seededHash(i, 1, 431) * s;
        const sy = seededHash(i, 2, 431) * s;
        const r = s * (0.1 + seededHash(i, 3, 431) * 0.22);
        const pick = i % 4;
        const col =
          pick === 0
            ? 'rgba(30, 27, 22, 0.26)'
            : pick === 1
              ? 'rgba(52, 46, 37, 0.24)'
              : pick === 2
                ? 'rgba(20, 18, 15, 0.22)'
                : 'rgba(138, 130, 115, 0.14)';
        drawWrappedBlob(ctx, s, sx, sy, r, col, 'rgba(72,68,61,0)');
        drawWrappedBlob(hCtx, s, sx, sy, r, pick % 2 === 0 ? 'rgba(58,58,58,0.3)' : 'rgba(160,160,160,0.26)', 'rgba(128,128,128,0)');
      }

      // Chipped concrete spall cavities & exposed gravel aggregate
      for (let k = 0; k < 16; k++) {
        const px = seededHash(k, 1, 449) * s;
        const py = seededHash(k, 2, 449) * s;
        const r = s * (0.025 + seededHash(k, 3, 449) * 0.045);
        drawWrappedBlob(ctx, s, px, py, r, 'rgba(28, 25, 21, 0.62)', 'rgba(42,38,32,0)');
        drawWrappedBlob(hCtx, s, px, py, r, 'rgba(24,24,24,0.75)', 'rgba(128,128,128,0)');
      }

      // Scuff drag marks & sharp fractures across concrete
      for (let c = 0; c < 30; c++) {
        let cx = seededHash(c, 1, 467) * s;
        let cy = seededHash(c, 2, 467) * s;
        const dir = seededHash(c, 3, 467) * Math.PI * 2;
        const isScuff = c % 3 === 0;
        ctx.strokeStyle = isScuff ? 'rgba(155, 146, 130, 0.22)' : 'rgba(22, 19, 16, 0.5)';
        ctx.lineWidth = isScuff ? 2.4 : 1.5;
        hCtx.strokeStyle = isScuff ? '#545454' : '#1E1E1E';
        hCtx.lineWidth = isScuff ? 2.6 : 2.2;
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            let px = cx + ox;
            let py = cy + oy;
            ctx.beginPath();
            ctx.moveTo(px, py);
            hCtx.beginPath();
            hCtx.moveTo(px, py);
            for (let k = 0; k < 5; k++) {
              const drift = (seededHash(c, k, 479) - 0.5) * (isScuff ? 0.25 : 0.72);
              const len = s * (0.03 + seededHash(c, k + 9, 479) * 0.045);
              px += Math.cos(dir + drift) * len;
              py += Math.sin(dir + drift) * len;
              ctx.lineTo(px, py);
              hCtx.lineTo(px, py);
            }
            ctx.stroke();
            hCtx.stroke();
          }
        }
      }

      const grains = Math.floor(s * 10);
      for (let i = 0; i < grains; i++) {
        const x = seededHash(i, 1, 461) * s;
        const y = seededHash(i, 2, 461) * s;
        const sz = i % 4 === 0 ? 2.5 : 1.5;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(22, 19, 16, 0.32)' : 'rgba(176, 168, 152, 0.16)';
        ctx.fillRect(x, y, sz, sz);
        hCtx.fillStyle = i % 2 === 0 ? '#505050' : '#A6A6A6';
        hCtx.fillRect(x, y, sz, sz);
      }
      return;
    }

    if (p === 'zellige') {
      const cols = 6;
      const rows = 12;
      const cw = s / cols;
      const rh = s / rows;
      ctx.fillStyle = '#B8B2A6';
      ctx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#222222';
      hCtx.fillRect(0, 0, s, s);
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const j = seededHash(c + 2, r, 353);
          const tilt = (seededHash(c + 9, r, 359) - 0.5) * 18;
          const x = c * cw + off + 2;
          const y = r * rh + 2;
          ctx.fillStyle = j > 0.5 ? def.baseColor : def.secondaryColor;
          ctx.globalAlpha = 0.84 + j * 0.16;
          ctx.fillRect(x, y, cw - 4, rh - 4);
          ctx.globalAlpha = 1;
          // Hand-glazed undulating enamel highlight + bevel
          const glaze = ctx.createLinearGradient(x, y, x + cw - 4, y + rh - 4);
          glaze.addColorStop(0, 'rgba(255,255,255,0.22)');
          glaze.addColorStop(0.5, 'rgba(255,255,255,0)');
          glaze.addColorStop(1, 'rgba(0,0,0,0.12)');
          ctx.fillStyle = glaze;
          ctx.fillRect(x, y, cw - 4, rh - 4);

          const hv = Math.round(170 + j * 64 + tilt);
          const hGrad = hCtx.createRadialGradient(
            x + (cw - 4) * (0.4 + j * 0.2),
            y + (rh - 4) * 0.45,
            2,
            x + (cw - 4) * 0.5,
            y + (rh - 4) * 0.5,
            cw * 0.6,
          );
          hGrad.addColorStop(0, `rgb(${hv},${hv},${hv})`);
          hGrad.addColorStop(1, `rgb(${hv - 36},${hv - 36},${hv - 36})`);
          hCtx.fillStyle = hGrad;
          hCtx.fillRect(x, y, cw - 4, rh - 4);
        }
      }
      return;
    }

    if (p === 'acoustic_dark' || p === 'wood_slats') {
      const slats = p === 'acoustic_dark' ? 24 : 20;
      const sw = s / slats;
      for (let i = 0; i < slats; i++) {
        ctx.fillStyle = def.secondaryColor;
        ctx.fillRect(i * sw, 0, sw * 0.34, s);
        // Felt backing micro-weave in recess
        for (let fy = 0; fy < s; fy += 4) {
          ctx.fillStyle = fy % 8 === 0 ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.03)';
          ctx.fillRect(i * sw, fy, sw * 0.34, 2);
        }
        const shade = seededHash(i, 3, 55);
        ctx.fillStyle =
          p === 'wood_slats'
            ? shade > 0.45
              ? def.baseColor
              : '#755033'
            : def.baseColor;
        ctx.fillRect(i * sw + sw * 0.34, 0, sw * 0.66, s);
        ctx.fillStyle = 'rgba(255,235,210,0.12)';
        ctx.fillRect(i * sw + sw * 0.37, 0, 2, s);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect((i + 1) * sw - 2, 0, 2, s);
        // Longitudinal wood fibers inside slat
        if (p === 'wood_slats') {
          for (let g = 0; g < 4; g++) {
            const gx = i * sw + sw * (0.42 + g * 0.14);
            ctx.fillStyle = g % 2 === 0 ? 'rgba(30,16,8,0.18)' : 'rgba(230,190,145,0.1)';
            ctx.fillRect(gx, 0, 1.4, s);
            hCtx.fillStyle = g % 2 === 0 ? '#CECECE' : '#F4F4F4';
            hCtx.fillRect(gx, 0, 1.4, s);
          }
        }
        hCtx.fillStyle = '#1C1C1C';
        hCtx.fillRect(i * sw, 0, sw * 0.34, s);
        hCtx.fillStyle = '#EAEAEA';
        hCtx.fillRect(i * sw + sw * 0.34, 0, sw * 0.66, s);
      }
      return;
    }

    if (p === 'checker') {
      const cells = 4;
      const cs = s / cells;
      hCtx.fillStyle = '#DEDEDE';
      hCtx.fillRect(0, 0, s, s);
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          const x = c * cs;
          const y = r * cs;
          const isDark = (r + c) % 2 !== 0;
          ctx.fillStyle = isDark ? def.secondaryColor : def.baseColor;
          ctx.fillRect(x, y, cs, cs);
          // Subtle marble stone veining inside each checkerboard tile
          for (let v = 0; v < 3; v++) {
            ctx.strokeStyle = isDark ? 'rgba(220,226,232,0.14)' : 'rgba(120,115,108,0.16)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x + seededHash(c * 7 + r, v, 51) * cs, y);
            ctx.bezierCurveTo(
              x + cs * 0.3,
              y + cs * 0.35,
              x + cs * 0.7,
              y + cs * 0.65,
              x + seededHash(c * 3 + r, v + 5, 51) * cs,
              y + cs,
            );
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(110,110,110,0.42)';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(x, y, cs, cs);
          hCtx.strokeStyle = '#2A2A2A';
          hCtx.lineWidth = 3.5;
          hCtx.strokeRect(x, y, cs, cs);
        }
      }
      return;
    }

    if (p === 'hydraulic') {
      const tiles = 3;
      const tw = s / tiles;
      hCtx.fillStyle = '#D8D8D8';
      hCtx.fillRect(0, 0, s, s);
      for (let r = 0; r < tiles; r++) {
        for (let c = 0; c < tiles; c++) {
          const x = c * tw;
          const y = r * tw;
          const cx = x + tw / 2;
          const cy = y + tw / 2;
          ctx.fillStyle = def.baseColor;
          ctx.fillRect(x, y, tw, tw);
          ctx.strokeStyle = def.secondaryColor;
          ctx.lineWidth = 5;
          ctx.strokeRect(x + 7, y + 7, tw - 14, tw - 14);
          ctx.fillStyle = def.secondaryColor;
          ctx.beginPath();
          ctx.moveTo(cx, y + 14);
          ctx.lineTo(x + tw - 14, cy);
          ctx.lineTo(cx, y + tw - 14);
          ctx.lineTo(x + 14, cy);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#B86E4B';
          ctx.beginPath();
          ctx.arc(cx, cy, tw * 0.16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = def.baseColor;
          ctx.beginPath();
          ctx.arc(cx, cy, tw * 0.06, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.34)';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(x, y, tw, tw);
          hCtx.strokeStyle = '#2A2A2A';
          hCtx.lineWidth = 3.5;
          hCtx.strokeRect(x, y, tw, tw);
        }
      }
      // Subtle matte cement pore speckle across tiles
      for (let i = 0; i < Math.floor(s * 2.5); i++) {
        const px = seededHash(i, 1, 743) * s;
        const py = seededHash(i, 2, 743) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(px, py, 2, 2);
        hCtx.fillStyle = i % 2 === 0 ? '#C0C0C0' : '#ECECEC';
        hCtx.fillRect(px, py, 2, 2);
      }
      return;
    }

    if (p === 'gym_rubber') {
      ctx.fillStyle = def.baseColor;
      ctx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#707070';
      hCtx.fillRect(0, 0, s, s);
      for (let i = 0; i < Math.floor(s * 5); i++) {
        const x = seededHash(i, 1, 277) * s;
        const y = seededHash(i, 2, 277) * s;
        ctx.fillStyle =
          i % 9 === 0
            ? 'rgba(56,189,248,0.32)'
            : i % 3 === 0
              ? 'rgba(148,163,184,0.26)'
              : 'rgba(10,12,15,0.46)';
        ctx.fillRect(x, y, 2.5, 2.5);
        hCtx.fillStyle = i % 2 === 0 ? '#A4A4A4' : '#525252';
        hCtx.fillRect(x, y, 2.5, 2.5);
      }
      const half = s / 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.48)';
      ctx.lineWidth = 3;
      hCtx.strokeStyle = '#1E1E1E';
      hCtx.lineWidth = 3.5;
      for (const [rx, ry] of [[0, 0], [half, 0], [0, half], [half, half]]) {
        ctx.strokeRect(rx + 1, ry + 1, half - 2, half - 2);
        hCtx.strokeRect(rx + 1, ry + 1, half - 2, half - 2);
      }
      return;
    }

    if (p === 'carpet') {
      ctx.fillStyle = def.baseColor;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < Math.floor(s * 6); i++) {
        const x = seededHash(i, 1, 307) * s;
        const y = seededHash(i, 2, 307) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,215,215,0.07)' : 'rgba(0,0,0,0.18)';
        ctx.fillRect(x, y, 2, 3);
        const hv = i % 2 === 0 ? 168 : 92;
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(x, y, 2, 3);
      }
      return;
    }

    if (p === 'parquet' || p === 'walnut') {
      const planks = 8;
      const ph = s / planks;
      hCtx.fillStyle = '#B8B8B8';
      hCtx.fillRect(0, 0, s, s);
      for (let r = 0; r < planks; r++) {
        const y = r * ph;
        const shift = (r % 2) * (s * 0.35);
        for (let c = -1; c < 3; c++) {
          const x = c * (s * 0.5) + shift;
          const pw = s * 0.5;
          const tint = (seededHash(c + 2, r, 11) - 0.5) * 0.18;
          ctx.fillStyle = tint > 0 ? def.baseColor : def.secondaryColor;
          ctx.globalAlpha = 0.86 + Math.abs(tint);
          ctx.fillRect(x + 1, y + 1, pw - 2, ph - 2);
          ctx.globalAlpha = 1;
          // Organic wavy wood fibers + pore streaks
          for (let g = 0; g < 7; g++) {
            const gy = y + 4 + (g * (ph - 8)) / 7;
            const phase = seededHash(c * 13 + r, g, 73) * Math.PI * 2;
            ctx.strokeStyle = g % 2 === 0 ? 'rgba(20,12,6,0.22)' : 'rgba(245,212,170,0.11)';
            ctx.lineWidth = g % 3 === 0 ? 1.8 : 1.1;
            ctx.beginPath();
            hCtx.strokeStyle = g % 2 === 0 ? '#929292' : '#CECECE';
            hCtx.lineWidth = 1.4;
            hCtx.beginPath();
            for (let sx = 0; sx <= pw - 4; sx += 10) {
              const yy = gy + Math.sin((sx / pw) * Math.PI * 2 + phase) * 2.4;
              if (sx === 0) {
                ctx.moveTo(x + 2 + sx, yy);
                hCtx.moveTo(x + 2 + sx, yy);
              } else {
                ctx.lineTo(x + 2 + sx, yy);
                hCtx.lineTo(x + 2 + sx, yy);
              }
            }
            ctx.stroke();
            hCtx.stroke();
          }
          // Subtle micro-pores
          for (let kp = 0; kp < 18; kp++) {
            const kpx = x + 4 + seededHash(kp, r * 11 + c, 107) * (pw - 18);
            const kpy = y + 3 + seededHash(r * 7 + c, kp, 109) * (ph - 6);
            ctx.fillStyle = 'rgba(18,10,5,0.2)';
            ctx.fillRect(kpx, kpy, 7, 1.2);
            hCtx.fillStyle = '#545454';
            hCtx.fillRect(kpx, kpy, 7, 1.2);
          }
          ctx.fillStyle = 'rgba(10,6,3,0.48)';
          ctx.fillRect(x, y, pw, 2.2);
          ctx.fillRect(x, y, 2.2, ph);
          hCtx.fillStyle = '#1E1E1E';
          hCtx.fillRect(x, y, pw, 2.8);
          hCtx.fillRect(x, y, 2.8, ph);
        }
      }
      return;
    }

    if (p === 'herringbone') {
      const step = s / 8;
      hCtx.fillStyle = '#B8B8B8';
      hCtx.fillRect(0, 0, s, s);
      for (let row = -2; row < s / step + 3; row++) {
        for (let col = -2; col < s / step + 3; col++) {
          const cx = col * step;
          const cy = row * step;
          const dir = (col + row) % 2 === 0 ? 1 : -1;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(dir * (Math.PI / 4));
          ctx.fillStyle = seededHash(col + 5, row + 5, 67) > 0.46 ? def.baseColor : def.secondaryColor;
          ctx.fillRect(0, 0, step * 1.4, step * 0.68);
          for (let g = 1; g <= 3; g++) {
            ctx.fillStyle = g % 2 === 0 ? 'rgba(20,12,6,0.16)' : 'rgba(255,228,195,0.09)';
            ctx.fillRect(3, (g * step * 0.68) / 4, step * 1.32, 1.4);
          }
          ctx.strokeStyle = 'rgba(20,12,6,0.42)';
          ctx.lineWidth = 1.8;
          ctx.strokeRect(0, 0, step * 1.4, step * 0.68);
          ctx.restore();

          hCtx.save();
          hCtx.translate(cx, cy);
          hCtx.rotate(dir * (Math.PI / 4));
          hCtx.fillStyle = '#CCCCCC';
          hCtx.fillRect(2, 2, step * 1.4 - 4, step * 0.68 - 4);
          hCtx.strokeStyle = '#202020';
          hCtx.lineWidth = 2.6;
          hCtx.strokeRect(0, 0, step * 1.4, step * 0.68);
          hCtx.restore();
        }
      }
      return;
    }

    if (p === 'travertine' || p === 'terracotta' || p === 'slate') {
      const tiles = 4;
      const tw = s / tiles;
      hCtx.fillStyle = '#262626';
      hCtx.fillRect(0, 0, s, s);
      for (let r = 0; r < tiles; r++) {
        for (let c = 0; c < tiles; c++) {
          const jitter = seededHash(c, r, 23);
          const tx = c * tw + 2;
          const ty = r * tw + 2;
          const tsz = tw - 4;
          ctx.fillStyle = jitter > 0.5 ? def.baseColor : def.secondaryColor;
          ctx.fillRect(tx, ty, tsz, tsz);
          // Natural mineral color wash inside tile
          const stoneGrad = ctx.createLinearGradient(tx, ty, tx + tsz, ty + tsz);
          stoneGrad.addColorStop(0, 'rgba(255,255,255,0.09)');
          stoneGrad.addColorStop(0.5, 'rgba(0,0,0,0)');
          stoneGrad.addColorStop(1, 'rgba(0,0,0,0.14)');
          ctx.fillStyle = stoneGrad;
          ctx.fillRect(tx, ty, tsz, tsz);

          ctx.fillStyle = 'rgba(0,0,0,0.34)';
          ctx.fillRect(c * tw, r * tw, tw, 2.5);
          ctx.fillRect(c * tw, r * tw, 2.5, tw);
          const hv = Math.round(176 + jitter * 48);
          hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
          hCtx.fillRect(c * tw + 3, r * tw + 3, tw - 6, tw - 6);

          // Sedimentary pores & mineral fracture lines
          for (let f = 0; f < 16; f++) {
            const fx = tx + 4 + seededHash(c * 19 + r, f, 211) * (tsz - 14);
            const fy = ty + 4 + seededHash(r * 13 + c, f, 223) * (tsz - 8);
            const fw = p === 'travertine' ? 8 + (f % 4) * 4 : 3 + (f % 3);
            ctx.fillStyle = f % 2 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,245,230,0.09)';
            ctx.fillRect(fx, fy, fw, p === 'slate' ? 2 : 1.5);
            hCtx.fillStyle = f % 2 === 0 ? '#8E8E8E' : '#DADADA';
            hCtx.fillRect(fx, fy, fw, 2);
          }

          if (p === 'travertine' || p === 'slate') {
            ctx.strokeStyle = p === 'travertine' ? 'rgba(110,94,72,0.26)' : 'rgba(255,255,255,0.1)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(tx + 4, ty + tsz * 0.35 + jitter * 12);
            ctx.bezierCurveTo(
              tx + tsz * 0.35,
              ty + tsz * 0.18,
              tx + tsz * 0.65,
              ty + tsz * 0.72,
              tx + tsz - 4,
              ty + tsz * 0.45,
            );
            ctx.stroke();
          }
        }
      }
      return;
    }

    if (p === 'epoxy') {
      hCtx.fillStyle = '#9E9E9E';
      hCtx.fillRect(0, 0, s, s);
      // Subtle polyurethane resin sheen mottling
      for (let m = 0; m < 28; m++) {
        drawWrappedBlob(
          ctx,
          s,
          seededHash(m, 1, 95) * s,
          seededHash(m, 2, 95) * s,
          s * 0.16,
          m % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.08)',
          'rgba(0,0,0,0)',
        );
      }
      for (let i = 0; i < Math.floor(s * 3.5); i++) {
        const x = seededHash(i, 1, 91) * s;
        const y = seededHash(i, 2, 91) * s;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(215,225,230,0.18)' : 'rgba(12,16,16,0.22)';
        ctx.fillRect(x, y, 2.5, 2.5);
        hCtx.fillStyle = i % 2 === 0 ? '#ADADAD' : '#858585';
        hCtx.fillRect(x, y, 2.5, 2.5);
      }
      const half = s / 2;
      ctx.strokeStyle = 'rgba(10,12,12,0.55)';
      ctx.lineWidth = 2.8;
      hCtx.strokeStyle = '#303030';
      hCtx.lineWidth = 3.2;
      for (const [rx, ry] of [[0, 0], [half, 0], [0, half], [half, half]]) {
        ctx.strokeRect(rx + 1, ry + 1, half - 2, half - 2);
        hCtx.strokeRect(rx + 1, ry + 1, half - 2, half - 2);
      }
      return;
    }

    if (p === 'wainscot') {
      const pw = s / 2;
      const ph = s / 2;
      hCtx.fillStyle = '#848484';
      hCtx.fillRect(0, 0, s, s);
      // Subtle wood grain across wainscoting boards
      for (let g = 0; g < 36; g++) {
        const gy = (g / 36) * s;
        ctx.fillStyle = g % 2 === 0 ? 'rgba(16,8,3,0.1)' : 'rgba(255,225,185,0.06)';
        ctx.fillRect(0, gy, s, 1.5);
        hCtx.fillStyle = g % 2 === 0 ? '#767676' : '#969696';
        hCtx.fillRect(0, gy, s, 1.5);
      }
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const x = c * pw;
          const y = r * ph;
          ctx.strokeStyle = def.secondaryColor;
          ctx.lineWidth = 9;
          ctx.strokeRect(x + 14, y + 14, pw - 28, ph - 28);
          ctx.strokeStyle = 'rgba(255,220,180,0.22)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 22, y + 22, pw - 44, ph - 44);
          hCtx.strokeStyle = '#EFEFEF';
          hCtx.lineWidth = 11;
          hCtx.strokeRect(x + 14, y + 14, pw - 28, ph - 28);
        }
      }
      return;
    }

    if (p === 'brick') {
      ctx.fillStyle = '#B8AD9E';
      ctx.fillRect(0, 0, s, s);
      hCtx.fillStyle = '#202020';
      hCtx.fillRect(0, 0, s, s);
      // Sandy lime mortar speckles
      for (let m = 0; m < Math.floor(s * 2); m++) {
        const mx = seededHash(m, 1, 43) * s;
        const my = seededHash(m, 2, 43) * s;
        ctx.fillStyle = 'rgba(65,58,48,0.22)';
        ctx.fillRect(mx, my, 2, 2);
      }
      const rows = 10;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const j = seededHash(c + 2, r, 41);
          const bx = c * cw + off + 3;
          const by = r * rh + 3;
          ctx.fillStyle = j > 0.45 ? def.baseColor : def.secondaryColor;
          ctx.fillRect(bx, by, cw - 6, rh - 6);
          ctx.fillStyle = 'rgba(255,235,215,0.14)';
          ctx.fillRect(bx, by, cw - 6, 3);
          // Kiln-fired clay pits inside each brick
          for (let bp = 0; bp < 8; bp++) {
            const px = bx + 4 + seededHash(c * 17 + r, bp, 47) * (cw - 14);
            const py = by + 3 + seededHash(r * 11 + c, bp, 49) * (rh - 12);
            ctx.fillStyle = bp % 2 === 0 ? 'rgba(28,12,8,0.26)' : 'rgba(240,210,185,0.14)';
            ctx.fillRect(px, py, 3, 2);
            hCtx.fillStyle = bp % 2 === 0 ? '#7E7E7E' : '#EAEAEA';
            hCtx.fillRect(px, py, 3, 2);
          }
          const hv = Math.round(182 + j * 55);
          hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
          hCtx.fillRect(bx, by, cw - 6, rh - 6);
        }
      }
      return;
    }

    if (p === 'mylar') {
      const cell = s / 16;
      for (let y = 0; y < s; y += cell) {
        for (let x = 0; x < s; x += cell) {
          const bright = (Math.round(x / cell) + Math.round(y / cell)) % 2 === 0;
          ctx.fillStyle = bright ? '#DCE2E7' : '#B7C0C8';
          ctx.fillRect(x, y, cell, cell);
          ctx.strokeStyle = 'rgba(255,255,255,0.36)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + cell / 2, y);
          ctx.lineTo(x + cell, y + cell / 2);
          ctx.lineTo(x + cell / 2, y + cell);
          ctx.lineTo(x, y + cell / 2);
          ctx.closePath();
          ctx.stroke();

          hCtx.fillStyle = bright ? '#DFDFDF' : '#6A6A6A';
          hCtx.beginPath();
          hCtx.moveTo(x + cell / 2, y);
          hCtx.lineTo(x + cell, y + cell / 2);
          hCtx.lineTo(x + cell / 2, y + cell);
          hCtx.lineTo(x, y + cell / 2);
          hCtx.closePath();
          hCtx.fill();
        }
      }
      return;
    }

    if (p === 'marble') {
      hCtx.fillStyle = '#C4C4C4';
      hCtx.fillRect(0, 0, s, s);
      // Crystalline mineral clouds & secondary tone depth (zero flat background!)
      for (let i = 0; i < 48; i++) {
        const cx = seededHash(i, 1, 71) * s;
        const cy = seededHash(i, 2, 71) * s;
        const r = s * (0.1 + seededHash(i, 3, 71) * 0.16);
        drawWrappedBlob(
          ctx,
          s,
          cx,
          cy,
          r,
          i % 2 === 0 ? 'rgba(255,255,255,0.11)' : 'rgba(110,118,128,0.12)',
          'rgba(0,0,0,0)',
        );
        drawWrappedBlob(
          hCtx,
          s,
          cx,
          cy,
          r,
          i % 2 === 0 ? 'rgba(220,220,220,0.22)' : 'rgba(170,170,170,0.22)',
          'rgba(196,196,196,0)',
        );
      }
      // Branching mineral fissures + hairline gold/slate veins
      for (let v = 0; v < 14; v++) {
        const isGold = v % 3 === 0;
        const veinCol = isGold ? 'rgba(212,175,55,0.34)' : 'rgba(148,163,184,0.36)';
        let px = seededHash(v, 1, 77) * s;
        let py = 0;
        ctx.strokeStyle = veinCol;
        ctx.lineWidth = v % 2 === 0 ? 2.6 : 1.2;
        hCtx.strokeStyle = '#7C7C7C';
        hCtx.lineWidth = v % 2 === 0 ? 2.6 : 1.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        hCtx.beginPath();
        hCtx.moveTo(px, py);
        for (let step = 1; step <= 10; step++) {
          px += (seededHash(v, step, 13) - 0.5) * (s * 0.16);
          py = (step * s) / 10;
          ctx.lineTo(px, py);
          hCtx.lineTo(px, py);
          if (step % 3 === 0 && v < 8) {
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px + (seededHash(v, step + 9, 17) - 0.5) * s * 0.14, py + s * 0.08);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(px, py);
          }
        }
        ctx.stroke();
        hCtx.stroke();
      }
      return;
    }

    // Plaster / painted / concrete: architectural roller nap, Venetian trowel arcs & mineral tooth (never lumpy dimples!)
    const isPainted = p === 'painted';
    const isPlaster = p === 'plaster';
    if (isPainted) {
      // Architectural matte/eggshell roller passes: vertical + slight diagonal overlap, zero crater dimples
      const passes = 36;
      for (let r = 0; r < passes; r++) {
        const rx = seededHash(r, 1, 173) * s;
        const rw = s * (0.055 + seededHash(r, 2, 173) * 0.075);
        const shade = r % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.022)';
        const hShade = r % 2 === 0 ? 'rgba(146,146,146,0.16)' : 'rgba(116,116,116,0.16)';
        for (const ox of [-s, 0, s]) {
          ctx.fillStyle = shade;
          ctx.fillRect(rx + ox, 0, rw, s);
          hCtx.fillStyle = hShade;
          hCtx.fillRect(rx + ox, 0, rw, s);
        }
      }
      // Fine directional bristle / roller stipple grain
      const strokes = 120;
      for (let st = 0; st < strokes; st++) {
        const sx = seededHash(st, 1, 191) * s;
        const sy = seededHash(st, 2, 191) * s;
        const vertical = st % 4 !== 0;
        const ang = vertical ? Math.PI / 2 + (seededHash(st, 3, 191) - 0.5) * 0.22 : (seededHash(st, 3, 191) - 0.5) * 0.9;
        const len = s * (0.05 + seededHash(st, 4, 191) * 0.11);
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            const x1 = sx + ox;
            const y1 = sy + oy;
            const x2 = x1 + Math.cos(ang) * len;
            const y2 = y1 + Math.sin(ang) * len;
            if (Math.max(x1, x2) < -6 || Math.min(x1, x2) > s + 6 || Math.max(y1, y2) < -6 || Math.min(y1, y2) > s + 6) continue;
            ctx.strokeStyle = st % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.026)';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            hCtx.strokeStyle = st % 2 === 0 ? 'rgba(150,150,150,0.22)' : 'rgba(110,110,110,0.22)';
            hCtx.lineWidth = 2.4;
            hCtx.beginPath();
            hCtx.moveTo(x1, y1);
            hCtx.lineTo(x2, y2);
            hCtx.stroke();
          }
        }
      }
      const fineTooth = Math.floor(s * 6);
      for (let i = 0; i < fineTooth; i++) {
        const x = seededHash(i, 1, 89) * s;
        const y = seededHash(i, 2, 89) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.034)';
        ctx.fillRect(x, y, 1.8, 1.8);
        hCtx.fillStyle = i % 2 === 0 ? '#969696' : '#6E6E6E';
        hCtx.fillRect(x, y, 1.8, 1.8);
      }
    } else {
      // Smooth Venetian lime plaster or architectural concrete (wide soft mineral depth, NO round dimple dots on heightmap!)
      const washes = p === 'concrete' ? 42 : 34;
      for (let i = 0; i < washes; i++) {
        const cx = seededHash(i, 1, 31) * s;
        const cy = seededHash(i, 2, 31) * s;
        const r = s * (p === 'concrete' ? 0.14 : 0.22);
        drawWrappedBlob(
          ctx,
          s,
          cx,
          cy,
          r,
          i % 2 === 0 ? `rgba(0,0,0,${isPlaster ? 0.042 : 0.07})` : `rgba(255,255,255,${isPlaster ? 0.038 : 0.06})`,
          'rgba(0,0,0,0)',
        );
      }

      if (isPlaster) {
        // Directional Venetian lime trowel sweeps (broad smooth strokes, organic lime burnish)
        for (let st = 0; st < 58; st++) {
          const sx = seededHash(st, 1, 139) * s;
          const sy = seededHash(st, 2, 139) * s;
          const ang = (seededHash(st, 3, 139) - 0.5) * 1.45 + (st % 2 === 0 ? 0.3 : -0.3);
          const len = s * (0.14 + seededHash(st, 4, 139) * 0.14);
          const lw = 16 + seededHash(st, 5, 139) * 10;
          for (const ox of [-s, 0, s]) {
            for (const oy of [-s, 0, s]) {
              const x1 = sx + ox;
              const y1 = sy + oy;
              const x2 = x1 + Math.cos(ang) * len;
              const y2 = y1 + Math.sin(ang) * len;
              if (Math.max(x1, x2) < -lw || Math.min(x1, x2) > s + lw || Math.max(y1, y2) < -lw || Math.min(y1, y2) > s + lw) continue;
              ctx.strokeStyle = st % 2 === 0 ? 'rgba(255,255,255,0.034)' : 'rgba(0,0,0,0.032)';
              ctx.lineWidth = lw;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.quadraticCurveTo((x1 + x2) / 2 + 10, (y1 + y2) / 2 - 10, x2, y2);
              ctx.stroke();

              hCtx.strokeStyle = st % 2 === 0 ? 'rgba(148,148,148,0.22)' : 'rgba(116,116,116,0.22)';
              hCtx.lineWidth = lw;
              hCtx.lineCap = 'round';
              hCtx.beginPath();
              hCtx.moveTo(x1, y1);
              hCtx.quadraticCurveTo((x1 + x2) / 2 + 10, (y1 + y2) / 2 - 10, x2, y2);
              hCtx.stroke();
            }
          }
        }
      } else {
        // Horizontal architectural concrete board-form bands
        for (let b = 0; b < 18; b++) {
          const by = seededHash(b, 1, 211) * s;
          const bh = 6 + seededHash(b, 2, 211) * 18;
          ctx.fillStyle = b % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.035)';
          ctx.fillRect(0, by, s, bh);
          hCtx.fillStyle = b % 2 === 0 ? 'rgba(112,112,112,0.24)' : 'rgba(148,148,148,0.24)';
          hCtx.fillRect(0, by, s, bh);
        }
      }

      const stipple = Math.floor(s * 6);
      for (let i = 0; i < stipple; i++) {
        const x = seededHash(i, 1, 89) * s;
        const y = seededHash(i, 2, 89) * s;
        const sz = i % 6 === 0 ? 2.2 : 1.6;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.038)' : 'rgba(0,0,0,0.042)';
        ctx.fillRect(x, y, sz, sz);
        hCtx.fillStyle = i % 2 === 0 ? '#989898' : '#6A6A6A';
        hCtx.fillRect(x, y, sz, sz);
      }
    }

    if (p === 'concrete') {
      const half = s / 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.32)';
      ctx.lineWidth = 2.2;
      hCtx.strokeStyle = '#2C2C2C';
      hCtx.lineWidth = 3.2;
      for (const [rx, ry] of [[0, 0], [half, 0], [0, half], [half, half]]) {
        ctx.strokeRect(rx + 1, ry + 1, half - 2, half - 2);
        hCtx.strokeRect(rx + 1, ry + 1, half - 2, half - 2);
        for (const [hx, hy] of [
          [rx + 18, ry + 18],
          [rx + half - 18, ry + 18],
          [rx + 18, ry + half - 18],
          [rx + half - 18, ry + half - 18],
        ]) {
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.beginPath();
          ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
          ctx.fill();
          hCtx.fillStyle = '#1E1E1E';
          hCtx.beginPath();
          hCtx.arc(hx, hy, 4.2, 0, Math.PI * 2);
          hCtx.fill();
        }
      }
    }
  }

  /** Crisp architectural plaque texture mounted above each doorway. */
  getSignMaterial(title: string, subtitle: string, accentHex: string): THREE.MeshBasicMaterial {
    const key = `${title}|${subtitle}|${accentHex}`;
    const existing = this.roomSignMaterials.get(key);
    if (existing) return existing;

    const tex = this.trackTex(
      makeTexture(
        512,
        128,
        (ctx, w, h) => {
          ctx.fillStyle = '#141816';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = accentHex;
          ctx.lineWidth = 6;
          ctx.strokeRect(6, 6, w - 12, h - 12);
          ctx.fillStyle = '#F8FAFC';
          ctx.font = '700 42px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(title, w / 2, h * 0.42);
          ctx.fillStyle = accentHex;
          ctx.font = '600 22px monospace';
          ctx.fillText(subtitle, w / 2, h * 0.77);
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    this.roomSignMaterials.set(key, mat);
    return mat;
  }

  /** Soft grounding contact decal beneath furniture/props. */
  createContactShadow(width: number, depth: number, opacity = 0.45): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(width * 1.18, depth * 1.18);
    const mat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.012;
    mesh.renderOrder = 1;
    return mesh;
  }

  dispose(): void {
    for (const tex of this.textures) tex.dispose();
    this.textures.length = 0;
    for (const mat of this.materials.values()) mat.dispose();
    this.materials.clear();
    for (const mat of this.finishMaterials.values()) mat.dispose();
    this.finishMaterials.clear();
    for (const mat of this.roomSignMaterials.values()) mat.dispose();
    this.roomSignMaterials.clear();
  }
}
