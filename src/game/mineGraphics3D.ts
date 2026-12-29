import * as THREE from 'three';
import {
  MINE_ORES_BY_TYPE,
  MINE_PICKAXES_BY_SLUG,
  type MineBlockType,
  type MineOreType,
  type MinePickaxeSlug,
} from '../shared/mine.ts';
import type { MineWeeklyRankingEntry } from '../shared/types.ts';
import { createLabelSprite } from './threeShared.ts';

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Generates an OpenGL tangent-space normal map from a grid of height values [0..1].
 * Preserves sharp Minecraft-RTX-style micro-bevels across voxel texels.
 */
function buildNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  maxAnisotropy: number,
  repeat = 1,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx]!;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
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

      const idx = (y * size + x) * 4;
      data[idx] = clampByte((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = clampByte((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = clampByte((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildLinearDataTexture(
  values: Float32Array,
  size: number,
  maxAnisotropy: number,
  repeat = 1,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const byte = clampByte(values[i]! * 255);
    const idx = i * 4;
    data[idx] = byte;
    data[idx + 1] = byte;
    data[idx + 2] = byte;
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeColorTexture(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  maxAnisotropy: number,
  size = 128,
  transparent = false,
  repeat = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  if (transparent) ctx.clearRect(0, 0, size, size);
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface MineMaterialSet {
  materials: Map<Exclude<MineBlockType, 'air'>, THREE.MeshStandardMaterial>;
  crackTextures: THREE.CanvasTexture[];
  ownedTextures: THREE.Texture[];
  dispose: () => void;
}

export interface MinePropPbrSet {
  timberMat: THREE.MeshStandardMaterial;
  timberDarkMat: THREE.MeshStandardMaterial;
  ironMat: THREE.MeshStandardMaterial;
  anvilMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Shared cached PBR maps for pickaxe wood handles & metallic/crystalline blades
 * so swapping pickaxes never leaks or rebuilds GPU textures.
 */
interface PickaxePbrCache {
  woodMap: THREE.CanvasTexture;
  woodNormal: THREE.DataTexture;
  woodRough: THREE.DataTexture;
  metalNormal: THREE.DataTexture;
  metalRough: THREE.DataTexture;
  gemNormal: THREE.DataTexture;
  gemRough: THREE.DataTexture;
}
let cachedPickaxePbr: PickaxePbrCache | null = null;

function buildVoxelWoodData(
  gridRes: number,
  seed: number,
  baseHex: string,
  planks = 2,
): {
  canvas: HTMLCanvasElement;
  height: Float32Array;
  rough: Float32Array;
} {
  const pxScale = 4;
  const size = gridRes * pxScale;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const height = new Float32Array(gridRes * gridRes);
  const rough = new Float32Array(gridRes * gridRes);
  const base = new THREE.Color(baseHex);
  const br = base.r * 255;
  const bg = base.g * 255;
  const bb = base.b * 255;
  const plankH = Math.max(4, Math.floor(gridRes / planks));

  for (let gy = 0; gy < gridRes; gy++) {
    const pIdx = Math.floor(gy / plankH);
    const localY = gy % plankH;
    const isSeam = planks > 1 && (localY === 0 || localY === plankH - 1);
    const pTint = (hash2D(pIdx, 7, seed) - 0.5) * 18;

    for (let gx = 0; gx < gridRes; gx++) {
      const grain =
        Math.sin((gy * 0.85 + Math.sin(gx * 0.35 + pIdx * 2.1) * 1.4) * 1.25) * 0.5 + 0.5;
      const micro = (hash2D(gx, gy, seed + pIdx * 13) - 0.5) * 0.35;
      const knotDist = Math.hypot((gx - ((pIdx * 11 + 8) % gridRes)) * 0.7, localY - plankH * 0.5);
      const isKnot = knotDist < 2.2;
      const isNail =
        planks > 1 &&
        (gx === 2 || gx === gridRes - 3) &&
        (localY === Math.floor(plankH * 0.28) || localY === Math.floor(plankH * 0.72));

      let h = 0.56 + grain * 0.16 + micro * 0.14;
      let rr = br + pTint + (grain - 0.5) * 26 + micro * 24;
      let gg = bg + pTint * 0.7 + (grain - 0.5) * 18 + micro * 16;
      let bb2 = bb + pTint * 0.45 + (grain - 0.5) * 12 + micro * 11;
      let rgh = 0.78 + (1 - grain) * 0.12;

      if (isKnot) {
        h -= 0.22;
        rr *= 0.62;
        gg *= 0.58;
        bb2 *= 0.54;
        rgh = 0.9;
      }
      if (isSeam) {
        h = 0.12;
        rr *= 0.46;
        gg *= 0.44;
        bb2 *= 0.42;
        rgh = 0.96;
      }
      if (isNail) {
        h = 0.88;
        rr = 82;
        gg = 88;
        bb2 = 96;
        rgh = 0.36;
      }

      height[gy * gridRes + gx] = Math.max(0, Math.min(1, h));
      rough[gy * gridRes + gx] = Math.max(0.25, Math.min(0.98, rgh));

      ctx.fillStyle = `rgb(${clampByte(rr)},${clampByte(gg)},${clampByte(bb2)})`;
      ctx.fillRect(gx * pxScale, gy * pxScale, pxScale, pxScale);
    }
  }
  return { canvas, height, rough };
}

function buildVoxelIronData(
  gridRes: number,
  seed: number,
  baseHex: string,
  withRivets = true,
): {
  canvas: HTMLCanvasElement;
  height: Float32Array;
  rough: Float32Array;
} {
  const pxScale = 4;
  const size = gridRes * pxScale;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const height = new Float32Array(gridRes * gridRes);
  const rough = new Float32Array(gridRes * gridRes);
  const base = new THREE.Color(baseHex);
  const br = base.r * 255;
  const bg = base.g * 255;
  const bb = base.b * 255;

  for (let gy = 0; gy < gridRes; gy++) {
    for (let gx = 0; gx < gridRes; gx++) {
      const brush = (hash2D(gx, gy, seed) - 0.5) * 0.25;
      const streak = (hash2D(Math.floor(gx / 2), gy, seed + 19) - 0.5) * 0.14;
      const rustMask = hash2D(Math.floor(gx / 3), Math.floor(gy / 3), seed + 71);
      const isBorder = gx === 0 || gy === 0 || gx === gridRes - 1 || gy === gridRes - 1;
      const isRivet =
        withRivets &&
        (gx === 2 || gx === gridRes - 3) &&
        (gy === 2 || gy === gridRes - 3 || gy === Math.floor(gridRes / 2));

      let h = 0.52 + brush * 0.2 + streak * 0.15;
      let rr = br + (brush + streak) * 44;
      let gg = bg + (brush + streak) * 42;
      let bb2 = bb + (brush + streak) * 46;
      let rgh = 0.34 + Math.abs(brush) * 0.22;

      if (rustMask > 0.84) {
        const rt = 0.55;
        rr = rr * (1 - rt) + 128 * rt;
        gg = gg * (1 - rt) + 66 * rt;
        bb2 = bb2 * (1 - rt) + 38 * rt;
        rgh = 0.82;
        h -= 0.12;
      }
      if (isBorder) {
        h += 0.18;
        rr += 18;
        gg += 18;
        bb2 += 20;
        rgh = Math.max(0.22, rgh - 0.12);
      }
      if (isRivet) {
        h = 0.96;
        rr += 36;
        gg += 36;
        bb2 += 38;
        rgh = 0.24;
      }

      height[gy * gridRes + gx] = Math.max(0, Math.min(1, h));
      rough[gy * gridRes + gx] = Math.max(0.16, Math.min(0.92, rgh));

      ctx.fillStyle = `rgb(${clampByte(rr)},${clampByte(gg)},${clampByte(bb2)})`;
      ctx.fillRect(gx * pxScale, gy * pxScale, pxScale, pxScale);
    }
  }
  return { canvas, height, rough };
}

function getPickaxePbrCache(): PickaxePbrCache {
  if (cachedPickaxePbr) return cachedPickaxePbr;

  const grid = 16;
  const wood = buildVoxelWoodData(grid, 731, '#b88b5a', 1);
  const woodMap = new THREE.CanvasTexture(wood.canvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.magFilter = THREE.NearestFilter;
  woodMap.minFilter = THREE.LinearMipmapLinearFilter;
  woodMap.needsUpdate = true;

  const woodNormal = buildNormalTexture(wood.height, grid, 2.2, 4);
  const woodRough = buildLinearDataTexture(wood.rough, grid, 4);

  // Forged brushed steel micro-relief for metallic pickaxe heads
  const metalH = new Float32Array(grid * grid);
  const metalR = new Float32Array(grid * grid);
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const hammer = hash2D(Math.floor(x / 2), Math.floor(y / 2), 401);
      const scratch = hash2D(x, y, 409);
      const edge = x === 0 || y === 0 || x === grid - 1 || y === grid - 1;
      metalH[y * grid + x] = edge ? 0.85 : 0.42 + hammer * 0.28 + scratch * 0.14;
      metalR[y * grid + x] = edge ? 0.12 : 0.16 + hammer * 0.18;
    }
  }
  const metalNormal = buildNormalTexture(metalH, grid, 1.9, 4);
  const metalRough = buildLinearDataTexture(metalR, grid, 4);

  // Faceted crystal normal map for gem pickaxe heads
  const gemH = new Float32Array(grid * grid);
  const gemR = new Float32Array(grid * grid);
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const diag = ((x + y) % 6) / 6;
      const facet = hash2D(Math.floor(x / 3), Math.floor(y / 3), 577);
      gemH[y * grid + x] = 0.25 + Math.abs(diag - 0.5) * 1.1 + facet * 0.25;
      gemR[y * grid + x] = 0.06 + facet * 0.1;
    }
  }
  const gemNormal = buildNormalTexture(gemH, grid, 3.0, 4);
  const gemRough = buildLinearDataTexture(gemR, grid, 4);

  cachedPickaxePbr = {
    woodMap,
    woodNormal,
    woodRough,
    metalNormal,
    metalRough,
    gemNormal,
    gemRough,
  };
  return cachedPickaxePbr;
}

interface CachedDataTexRaw {
  data: Uint8Array;
  size: number;
}

function captureDataTexRaw(tex: THREE.DataTexture): CachedDataTexRaw {
  return {
    data: tex.image.data as Uint8Array,
    size: tex.image.width as number,
  };
}

function hydrateDataTexRaw(raw: CachedDataTexRaw, maxAnisotropy: number, repeat = 1): THREE.DataTexture {
  const tex = new THREE.DataTexture(raw.data, raw.size, raw.size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function hydratePixelCanvas(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

let cachedMinePropRaw: {
  oakCanvas: HTMLCanvasElement;
  oakNormal: CachedDataTexRaw;
  oakRough: CachedDataTexRaw;
  ironCanvas: HTMLCanvasElement;
  ironNormal: CachedDataTexRaw;
  ironRough: CachedDataTexRaw;
} | null = null;

/**
 * Generates PBR timber & forged iron materials for the safe-zone beams, stalls, and lanterns.
 */
export function createMinePropPbrSet(maxAnisotropy: number): MinePropPbrSet {
  const owned: THREE.Texture[] = [];

  let oakMap: THREE.CanvasTexture;
  let oakNormal: THREE.DataTexture;
  let oakRough: THREE.DataTexture;
  let ironMap: THREE.CanvasTexture;
  let ironNormal: THREE.DataTexture;
  let ironRough: THREE.DataTexture;

  if (!cachedMinePropRaw) {
    const grid = 32;
    const oak = buildVoxelWoodData(grid, 211, '#7a5130', 4);
    oakMap = hydratePixelCanvas(oak.canvas, maxAnisotropy);
    oakNormal = buildNormalTexture(oak.height, grid, 3.0, maxAnisotropy);
    oakRough = buildLinearDataTexture(oak.rough, grid, maxAnisotropy);

    const iron = buildVoxelIronData(grid, 613, '#4c5561', true);
    ironMap = hydratePixelCanvas(iron.canvas, maxAnisotropy);
    ironNormal = buildNormalTexture(iron.height, grid, 2.8, maxAnisotropy);
    ironRough = buildLinearDataTexture(iron.rough, grid, maxAnisotropy);

    cachedMinePropRaw = {
      oakCanvas: oak.canvas,
      oakNormal: captureDataTexRaw(oakNormal),
      oakRough: captureDataTexRaw(oakRough),
      ironCanvas: iron.canvas,
      ironNormal: captureDataTexRaw(ironNormal),
      ironRough: captureDataTexRaw(ironRough),
    };
  } else {
    oakMap = hydratePixelCanvas(cachedMinePropRaw.oakCanvas, maxAnisotropy);
    oakNormal = hydrateDataTexRaw(cachedMinePropRaw.oakNormal, maxAnisotropy);
    oakRough = hydrateDataTexRaw(cachedMinePropRaw.oakRough, maxAnisotropy);
    ironMap = hydratePixelCanvas(cachedMinePropRaw.ironCanvas, maxAnisotropy);
    ironNormal = hydrateDataTexRaw(cachedMinePropRaw.ironNormal, maxAnisotropy);
    ironRough = hydrateDataTexRaw(cachedMinePropRaw.ironRough, maxAnisotropy);
  }
  owned.push(oakMap, oakNormal, oakRough, ironMap, ironNormal, ironRough);

  const timberMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: oakMap,
    normalMap: oakNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: oakRough,
    roughness: 1.0,
    metalness: 0.02,
  });

  const timberDarkMat = new THREE.MeshStandardMaterial({
    color: '#a89079',
    map: oakMap,
    normalMap: oakNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: oakRough,
    roughness: 1.0,
    metalness: 0.02,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: ironMap,
    normalMap: ironNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: ironRough,
    roughness: 1.0,
    metalness: 0.86,
  });

  const anvilMat = new THREE.MeshStandardMaterial({
    color: '#343a44',
    normalMap: ironNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: ironRough,
    roughness: 0.55,
    metalness: 0.92,
  });

  return {
    timberMat,
    timberDarkMat,
    ironMat,
    anvilMat,
    dispose: () => {
      timberMat.dispose();
      timberDarkMat.dispose();
      ironMat.dispose();
      anvilMat.dispose();
      for (const t of owned) t.dispose();
    },
  };
}

/**
 * Generates Minecraft-meets-RTX LabPBR voxel textures (32×32 texel relief baked into
 * crisp 128×128 Albedo + Emissive + tangent-space Normal + Roughness + Metalness maps).
 * Only ore veins glint metallic/glossy while host stone stays matte and deeply chiseled.
 */
function buildVoxelBlockPbr(
  opts: {
    baseHex: string;
    seed: number;
    contrast: number;
    veinHex?: string;
    crystalline?: boolean;
    metallic?: boolean;
    emissiveHex?: string;
    emissiveStrength?: number;
    isAshlar?: boolean;
    isBedrock?: boolean;
  },
  maxAnisotropy: number,
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  metalnessMap: THREE.DataTexture;
  emissiveMap?: THREE.CanvasTexture;
} {
  const grid = 32; // Crisp modern Minecraft HD voxel texel grid
  const pxScale = 4; // 128x128 final canvas
  const size = grid * pxScale;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  let emCanvas: HTMLCanvasElement | undefined;
  let emCtx: CanvasRenderingContext2D | undefined;
  if (opts.emissiveHex && opts.veinHex) {
    emCanvas = document.createElement('canvas');
    emCanvas.width = size;
    emCanvas.height = size;
    emCtx = emCanvas.getContext('2d')!;
    emCtx.fillStyle = '#000000';
    emCtx.fillRect(0, 0, size, size);
  }

  const heights = new Float32Array(grid * grid);
  const roughs = new Float32Array(grid * grid);
  const metals = new Float32Array(grid * grid);

  const baseCol = new THREE.Color(opts.baseHex);
  const br = baseCol.r * 255;
  const bg = baseCol.g * 255;
  const bb = baseCol.b * 255;

  // Step 1: Host rock base + tactile stratified grain + edge bevel AO
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const coarse = (hash2D(Math.floor(gx / 2), Math.floor(gy / 2), opts.seed) - 0.5) * 2;
      const fine = (hash2D(gx, gy, opts.seed + 37) - 0.5) * 2;
      const strata = Math.sin((gy / grid) * Math.PI * 4 + Math.sin(gx * 0.25 + opts.seed) * 0.9) * 0.45;
      const delta = (coarse * 0.45 + fine * 0.35 + strata * 0.4) * opts.contrast;

      let rr = br + delta;
      let gg = bg + delta * 0.98;
      let bb2 = bb + delta * 0.95;
      let h = 0.46 + coarse * 0.14 + fine * 0.1 + strata * 0.1;
      let rgh = opts.isBedrock ? 0.94 : 0.88 + fine * 0.06;
      let met = opts.isBedrock ? 0.08 : 0.02;

      // Chiseled fracture cracks on stone blocks
      const crackSeed = hash2D(Math.floor(gx / 4), Math.floor(gy / 4), opts.seed + 99);
      if (crackSeed > 0.88 && (gx + gy) % 4 === 0) {
        rr -= 26;
        gg -= 24;
        bb2 -= 22;
        h -= 0.24;
        rgh = 0.97;
      }

      if (opts.isBedrock) {
        const blob = hash2D(Math.floor(gx / 3), Math.floor(gy / 3), opts.seed + 211);
        if (blob < 0.32) {
          rr *= 0.56;
          gg *= 0.56;
          bb2 *= 0.6;
          h = 0.15;
          rgh = 0.98;
        } else if (blob > 0.84) {
          rr += 24;
          gg += 28;
          bb2 += 34;
          h = 0.72;
          rgh = 0.62;
          met = 0.22;
        }
      }

      if (opts.isAshlar) {
        // Warm carved stone brick masonry for the safe-zone walls
        const row = Math.floor(gy / 16);
        const lx = (gx + (row % 2 === 1 ? 8 : 0)) % 16;
        const ly = gy % 16;
        const isMortar = lx === 0 || ly === 0 || gx === 0 || gy === 0 || gx === grid - 1 || gy === grid - 1;
        const isBevel = !isMortar && (lx === 1 || ly === 1);
        if (isMortar) {
          rr *= 0.48;
          gg *= 0.45;
          bb2 *= 0.42;
          h = 0.12;
          rgh = 0.98;
        } else if (isBevel) {
          rr += 16;
          gg += 14;
          bb2 += 12;
          h += 0.14;
          rgh = 0.78;
        }
      } else {
        // Subtle Minecraft-style readable voxel bevel border
        if (gx === 0 || gy === 0) {
          rr += 11;
          gg += 11;
          bb2 += 12;
          h += 0.08;
        } else if (gx === grid - 1 || gy === grid - 1) {
          rr -= 15;
          gg -= 15;
          bb2 -= 15;
          h -= 0.08;
        }
      }

      const idx = gy * grid + gx;
      heights[idx] = Math.max(0, Math.min(1, h));
      roughs[idx] = Math.max(0.06, Math.min(0.99, rgh));
      metals[idx] = Math.max(0, Math.min(1, met));

      ctx.fillStyle = `rgb(${clampByte(rr)},${clampByte(gg)},${clampByte(bb2)})`;
      ctx.fillRect(gx * pxScale, gy * pxScale, pxScale, pxScale);
    }
  }

  // Step 2: Faceted PBR Ore Mineral Pockets (pop OUT via normal map + glossy/metallic masks!)
  if (opts.veinHex) {
    const vein = new THREE.Color(opts.veinHex);
    const dark = vein.clone().multiplyScalar(0.5);
    const mid = vein.clone();
    const bright = vein.clone().lerp(new THREE.Color('#ffffff'), 0.62);
    const emCol = opts.emissiveHex ? new THREE.Color(opts.emissiveHex) : null;

    const clusterCount = opts.crystalline ? 8 : 9;
    const offsets = opts.crystalline
      ? [
          [0, 0, 'mid', 0.88],
          [1, 0, 'bright', 0.96],
          [0, -1, 'bright', 0.94],
          [-1, 0, 'dark', 0.76],
          [0, 1, 'dark', 0.78],
          [1, 1, 'mid', 0.85],
          [-1, -1, 'mid', 0.82],
        ]
      : [
          [0, 0, 'mid', 0.86],
          [1, 0, 'mid', 0.84],
          [0, -1, 'bright', 0.95],
          [-1, 0, 'bright', 0.92],
          [1, 1, 'dark', 0.74],
          [-1, 1, 'dark', 0.72],
          [2, 0, 'dark', 0.76],
        ];

    for (let i = 0; i < clusterCount; i++) {
      const cx = Math.floor(3 + hash2D(i, 3, opts.seed + 131) * (grid - 7));
      const cy = Math.floor(3 + hash2D(i, 7, opts.seed + 131) * (grid - 7));

      // Dark AO socket around each embedded mineral pocket
      for (const [ox, oy] of [
        [-2, 0],
        [-1, 1],
        [0, 2],
        [1, 2],
        [2, 1],
      ] as const) {
        const sx = cx + ox;
        const sy = cy + oy;
        if (sx < 0 || sy < 0 || sx >= grid || sy >= grid) continue;
        heights[sy * grid + sx] = Math.max(0.05, heights[sy * grid + sx]! - 0.25);
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.fillRect(sx * pxScale, sy * pxScale, pxScale, pxScale);
      }

      for (const [ox, oy, tone, hVal] of offsets as Array<[number, number, string, number]>) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < 0 || py < 0 || px >= grid || py >= grid) continue;

        const col = tone === 'bright' ? bright : tone === 'dark' ? dark : mid;
        ctx.fillStyle = `#${col.getHexString()}`;
        ctx.fillRect(px * pxScale, py * pxScale, pxScale, pxScale);

        const idx = py * grid + px;
        heights[idx] = hVal;
        if (opts.crystalline) {
          roughs[idx] = tone === 'bright' ? 0.06 : 0.14;
          metals[idx] = 0.28;
        } else if (opts.metallic) {
          roughs[idx] = tone === 'bright' ? 0.14 : tone === 'mid' ? 0.22 : 0.34;
          metals[idx] = 0.94;
        } else {
          // Coal — semi-glossy fractured anthracite faces
          roughs[idx] = tone === 'bright' ? 0.42 : 0.68;
          metals[idx] = 0.08;
        }

        if (emCtx && emCol) {
          const factor = tone === 'bright' ? 1.0 : tone === 'mid' ? 0.72 : 0.35;
          const ec = emCol.clone().multiplyScalar(factor);
          emCtx.fillStyle = `#${ec.getHexString()}`;
          emCtx.fillRect(px * pxScale, py * pxScale, pxScale, pxScale);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const normalMap = buildNormalTexture(heights, grid, opts.veinHex ? 3.4 : 2.3, maxAnisotropy);
  const roughnessMap = buildLinearDataTexture(roughs, grid, maxAnisotropy);
  const metalnessMap = buildLinearDataTexture(metals, grid, maxAnisotropy);

  let emissiveMap: THREE.CanvasTexture | undefined;
  if (emCanvas) {
    emissiveMap = new THREE.CanvasTexture(emCanvas);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.magFilter = THREE.NearestFilter;
    emissiveMap.minFilter = THREE.LinearMipmapLinearFilter;
    emissiveMap.anisotropy = maxAnisotropy;
    emissiveMap.needsUpdate = true;
  }

  return { map, normalMap, roughnessMap, metalnessMap, emissiveMap };
}

interface CachedBlockPbrRaw {
  colCanvas: HTMLCanvasElement;
  normal: CachedDataTexRaw;
  rough: CachedDataTexRaw;
  metal: CachedDataTexRaw;
  emCanvas?: HTMLCanvasElement;
}

const cachedMineBlockRaw = new Map<Exclude<MineBlockType, 'air'>, CachedBlockPbrRaw>();
let cachedMineCrackCanvases: HTMLCanvasElement[] | null = null;

export function createMineMaterialSet(maxAnisotropy: number): MineMaterialSet {
  const ownedTextures: THREE.Texture[] = [];
  const materials = new Map<Exclude<MineBlockType, 'air'>, THREE.MeshStandardMaterial>();

  const registerPbr = (
    type: Exclude<MineBlockType, 'air'>,
    build: () => ReturnType<typeof buildVoxelBlockPbr>,
    emissiveHex?: string,
    emissiveIntensity = 0,
    isCrystal = false,
  ) => {
    let pbr: ReturnType<typeof buildVoxelBlockPbr>;
    const cached = cachedMineBlockRaw.get(type);
    if (cached) {
      pbr = {
        map: hydratePixelCanvas(cached.colCanvas, maxAnisotropy),
        normalMap: hydrateDataTexRaw(cached.normal, maxAnisotropy),
        roughnessMap: hydrateDataTexRaw(cached.rough, maxAnisotropy),
        metalnessMap: hydrateDataTexRaw(cached.metal, maxAnisotropy),
        emissiveMap: cached.emCanvas ? hydratePixelCanvas(cached.emCanvas, maxAnisotropy) : undefined,
      };
    } else {
      pbr = build();
      cachedMineBlockRaw.set(type, {
        colCanvas: pbr.map.image as HTMLCanvasElement,
        normal: captureDataTexRaw(pbr.normalMap),
        rough: captureDataTexRaw(pbr.roughnessMap),
        metal: captureDataTexRaw(pbr.metalnessMap),
        emCanvas: pbr.emissiveMap ? (pbr.emissiveMap.image as HTMLCanvasElement) : undefined,
      });
    }
    ownedTextures.push(pbr.map, pbr.normalMap, pbr.roughnessMap, pbr.metalnessMap);
    if (pbr.emissiveMap) ownedTextures.push(pbr.emissiveMap);

    const mat = isCrystal
      ? new THREE.MeshPhysicalMaterial({
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(1.25, 1.25),
          roughnessMap: pbr.roughnessMap,
          roughness: 1.0,
          metalnessMap: pbr.metalnessMap,
          metalness: 1.0,
          clearcoat: 0.65,
          clearcoatRoughness: 0.08,
          emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color('#000000'),
          emissiveMap: pbr.emissiveMap ?? null,
          emissiveIntensity: pbr.emissiveMap ? Math.max(0.55, emissiveIntensity) : 0,
        })
      : new THREE.MeshStandardMaterial({
          map: pbr.map,
          normalMap: pbr.normalMap,
          normalScale: new THREE.Vector2(1.15, 1.15),
          roughnessMap: pbr.roughnessMap,
          roughness: 1.0,
          metalnessMap: pbr.metalnessMap,
          metalness: 1.0,
          emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color('#000000'),
          emissiveMap: pbr.emissiveMap ?? null,
          emissiveIntensity: pbr.emissiveMap ? emissiveIntensity : 0,
        });
    materials.set(type, mat);
  };

  registerPbr('bedrock', () =>
    buildVoxelBlockPbr({ baseHex: '#1f2228', seed: 11, contrast: 24, isBedrock: true }, maxAnisotropy),
  );

  registerPbr('safe_stone', () =>
    buildVoxelBlockPbr({ baseHex: '#635a50', seed: 23, contrast: 15, isAshlar: true }, maxAnisotropy),
  );

  const oreTypes: MineOreType[] = [
    'stone',
    'deepslate',
    'coal',
    'bronze',
    'iron',
    'silver',
    'gold',
    'emerald',
    'ruby',
    'diamond',
    'amethyst',
  ];

  oreTypes.forEach((oreType, idx) => {
    const def = MINE_ORES_BY_TYPE.get(oreType)!;
    const crystalline =
      oreType === 'emerald' ||
      oreType === 'ruby' ||
      oreType === 'diamond' ||
      oreType === 'amethyst';
    const metallic =
      oreType === 'bronze' || oreType === 'iron' || oreType === 'silver' || oreType === 'gold';

    registerPbr(
      oreType,
      () =>
        buildVoxelBlockPbr(
          {
            baseHex: def.color,
            seed: 40 + idx * 17,
            contrast: oreType === 'deepslate' ? 16 : 22,
            veinHex: oreType !== 'stone' && oreType !== 'deepslate' ? def.veinColor : undefined,
            crystalline,
            metallic,
            emissiveHex: def.emissiveIntensity > 0 ? def.emissive : crystalline ? def.veinColor : undefined,
            emissiveStrength: def.emissiveIntensity,
          },
          maxAnisotropy,
        ),
      def.emissiveIntensity > 0 ? def.emissive : crystalline ? def.veinColor : undefined,
      def.emissiveIntensity > 0 ? Math.max(0.85, def.emissiveIntensity * 1.15) : crystalline ? 0.55 : 0,
      crystalline,
    );
  });

  // Crisp 10-stage pixelated fracture crack overlays (128x128), cached after first build
  const crackTextures: THREE.CanvasTexture[] = [];
  if (!cachedMineCrackCanvases) {
    cachedMineCrackCanvases = [];
    for (let stage = 0; stage < 10; stage++) {
      const tex = makeColorTexture(
        (ctx, size) => {
          const rays = 3 + Math.floor((stage / 9) * 10);
          const reach = (0.16 + (stage / 9) * 0.44) * size;
          const cx = size * 0.5;
          const cy = size * 0.5;

          for (let r = 0; r < rays; r++) {
            const angle = (r / rays) * Math.PI * 2 + hash2D(r, stage, 303) * 0.5;
            const midX = cx + Math.cos(angle + 0.2) * (reach * 0.5);
            const midY = cy + Math.sin(angle + 0.2) * (reach * 0.5);
            const endX = cx + Math.cos(angle) * reach;
            const endY = cy + Math.sin(angle) * reach;

            // Subtle pale fractured stone lip next to dark crack
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.14 + stage * 0.015})`;
            ctx.lineWidth = 4.2 + (stage / 9) * 3.0;
            ctx.beginPath();
            ctx.moveTo(cx + 2, cy + 2);
            ctx.lineTo(midX + 2, midY + 2);
            ctx.lineTo(endX + 2, endY + 2);
            ctx.stroke();

            ctx.strokeStyle = `rgba(8, 8, 10, ${0.58 + stage * 0.04})`;
            ctx.lineWidth = 3.2 + (stage / 9) * 2.8;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(midX, midY);
            ctx.lineTo(endX, endY);
            ctx.stroke();
          }
        },
        maxAnisotropy,
        128,
        true,
      );
      cachedMineCrackCanvases.push(tex.image as HTMLCanvasElement);
      crackTextures.push(tex);
      ownedTextures.push(tex);
    }
  } else {
    for (const canvas of cachedMineCrackCanvases) {
      const tex = hydratePixelCanvas(canvas, maxAnisotropy);
      crackTextures.push(tex);
      ownedTextures.push(tex);
    }
  }

  return {
    materials,
    crackTextures,
    ownedTextures,
    dispose: () => {
      for (const m of materials.values()) m.dispose();
      for (const t of ownedTextures) t.dispose();
    },
  };
}

export function makeMineSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = '#fefce8';
  ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 62);
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, 114);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeMineRankingBoardTexture(
  entries: MineWeeklyRankingEntry[],
  weekLabel?: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 490;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#181410');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.fillRect(24, 24, canvas.width - 48, 88);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 40px system-ui, -apple-system, sans-serif';
  ctx.fillText('RANKING SEMANAL', canvas.width / 2, 56);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    weekLabel ?? 'MINERALES VENDIDOS · REINICIO LUN 10:00',
    canvas.width / 2,
    92,
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('POS', 44, 134);
  ctx.fillText('MINERO', 112, 134);
  ctx.textAlign = 'right';
  ctx.fillText('VENDIDO (GZC)', canvas.width - 44, 134);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, 150);
  ctx.lineTo(canvas.width - 36, 150);
  ctx.stroke();

  const top = entries.slice(0, 6);
  if (top.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText('Aún sin ventas esta semana', canvas.width / 2, 265);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px system-ui, -apple-system, sans-serif';
    ctx.fillText('¡Sé el primero en aparecer aquí!', canvas.width / 2, 305);
  } else {
    top.forEach((entry, idx) => {
      const y = 178 + idx * 45;
      const isTop3 = idx < 3;
      const badgeColor =
        idx === 0 ? '#facc15' : idx === 1 ? '#e2e8f0' : idx === 2 ? '#fb923c' : '#94a3b8';

      ctx.fillStyle = entry.isCurrentUser
        ? 'rgba(16, 185, 129, 0.22)'
        : idx % 2 === 0
          ? 'rgba(255, 255, 255, 0.06)'
          : 'rgba(255, 255, 255, 0.025)';
      ctx.fillRect(34, y - 19, canvas.width - 68, 38);

      if (entry.isCurrentUser) {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
        ctx.lineWidth = 2;
        ctx.strokeRect(34, y - 19, canvas.width - 68, 38);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = badgeColor;
      ctx.font = `bold ${isTop3 ? 25 : 22}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(`#${entry.rank}`, 44, y + 1);

      const rawName = entry.nickname || 'Minero';
      const displayName = rawName.length > 16 ? `${rawName.slice(0, 15)}…` : rawName;
      ctx.fillStyle = entry.isCurrentUser ? '#a7f3d0' : '#f8fafc';
      ctx.font = 'bold 23px system-ui, -apple-system, sans-serif';
      ctx.fillText(displayName, 112, y + 1);

      ctx.textAlign = 'right';
      ctx.fillStyle = idx === 0 ? '#fde047' : '#34d399';
      ctx.font = 'bold 23px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`${entry.totalSoldGzc.toLocaleString('es-ES')} GZC`, canvas.width - 44, y + 1);
    });
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(24, canvas.height - 56, canvas.width - 48, 34);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
  ctx.fillText('[E] o [K] para ver el ranking completo', canvas.width / 2, canvas.height - 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Realistic voxel-style PBR Pickaxe (Minecraft-faithful blocky profile with wood grain
 * normal/roughness maps, leather wrap, iron collar rivets, metal/clearcoat gem blades).
 */
export function createPickaxe3D(slug: string): THREE.Group {
  const def = MINE_PICKAXES_BY_SLUG.get(slug as MinePickaxeSlug) ?? MINE_PICKAXES_BY_SLUG.get('madera')!;
  const pbr = getPickaxePbrCache();
  const group = new THREE.Group();

  const isWood = def.slug === 'madera';
  const isStone = def.slug === 'piedra';
  const isGem = def.slug === 'diamante';

  const handleMat = new THREE.MeshStandardMaterial({
    color: def.handleColor,
    map: pbr.woodMap,
    normalMap: pbr.woodNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: pbr.woodRough,
    roughness: 1.0,
    metalness: 0.02,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: '#2c221b',
    normalMap: pbr.woodNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.9,
    metalness: 0.04,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#4e5866',
    normalMap: pbr.metalNormal,
    roughnessMap: pbr.metalRough,
    roughness: 0.36,
    metalness: 0.9,
  });
  const pommelMat = new THREE.MeshStandardMaterial({
    color: isGem || def.slug === 'oro' ? '#d4a652' : '#4e5866',
    roughness: 0.28,
    metalness: 0.9,
  });

  const headMat = isGem
    ? new THREE.MeshPhysicalMaterial({
        color: def.headColor,
        normalMap: pbr.gemNormal,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: pbr.gemRough,
        roughness: 0.14,
        metalness: 0.24,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        emissive: def.emissive ? new THREE.Color(def.emissive) : new THREE.Color(def.headColor),
        emissiveIntensity: def.emissive ? 0.45 : 0.28,
      })
    : new THREE.MeshStandardMaterial({
        color: def.headColor,
        map: isWood ? pbr.woodMap : null,
        normalMap: isWood || isStone ? pbr.woodNormal : pbr.metalNormal,
        normalScale: new THREE.Vector2(isWood ? 1.1 : 0.95, isWood ? 1.1 : 0.95),
        roughnessMap: isWood || isStone ? pbr.woodRough : pbr.metalRough,
        roughness: isWood ? 0.92 : isStone ? 0.88 : def.slug === 'oro' ? 0.18 : 0.26,
        metalness: isWood ? 0.02 : isStone ? 0.1 : 0.92,
        emissive: def.emissive ? new THREE.Color(def.emissive) : new THREE.Color('#000000'),
        emissiveIntensity: def.emissive ? 0.35 : 0,
      });

  const edgeCol = new THREE.Color(def.headColor).lerp(new THREE.Color('#ffffff'), isWood || isStone ? 0.15 : 0.45);
  const edgeMat = new THREE.MeshStandardMaterial({
    color: edgeCol,
    roughness: isWood || isStone ? 0.8 : 0.12,
    metalness: isWood || isStone ? 0.05 : 0.95,
    emissive: isGem ? new THREE.Color(def.headColor) : new THREE.Color('#000000'),
    emissiveIntensity: isGem ? 0.42 : 0,
  });

  // Wooden shaft with subtle pommel cap & wrapped leather grip bands
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.74, 0.056), handleMat);
  shaft.position.y = 0.25;
  group.add(shaft);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.069, 0.22, 0.069), gripMat);
  grip.position.y = -0.02;
  group.add(grip);

  for (const gy of [-0.08, -0.02, 0.04]) {
    const wrapRing = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.075), collarMat);
    wrapRing.position.y = gy;
    group.add(wrapRing);
  }

  const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.05, 0.076), pommelMat);
  pommel.position.y = -0.14;
  group.add(pommel);

  // Heavy forged collar ferrule & visible side rivets locking the pickaxe head
  const ferrule = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.095, 0.105), collarMat);
  ferrule.position.y = 0.56;
  group.add(ferrule);

  const rivet = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.028), pommelMat);
  rivet.position.y = 0.57;
  group.add(rivet);

  // Stepped blocky Minecraft-meets-PBR twin-curved head + gleaming sharpened tips
  const centerHead = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.102, 0.19), headMat);
  centerHead.position.y = 0.58;
  group.add(centerHead);

  for (const dir of [-1, 1]) {
    const midArm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.08, 0.17), headMat);
    midArm.position.set(0, 0.565, dir * 0.155);
    midArm.rotation.x = dir * 0.22;
    group.add(midArm);

    const lowerStep = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.064, 0.14), headMat);
    lowerStep.position.set(0, 0.525, dir * 0.275);
    lowerStep.rotation.x = dir * 0.44;
    group.add(lowerStep);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 4), edgeMat);
    tip.position.set(0, 0.47, dir * 0.37);
    tip.rotation.x = dir > 0 ? Math.PI * 0.68 : -Math.PI * 0.68;
    tip.rotation.y = Math.PI * 0.25;
    group.add(tip);
  }

  return group;
}

export interface RemoteMinerRig {
  group: THREE.Group;
  pickaxePivot: THREE.Group;
  pickaxeSlug: string;
  targetPos: THREE.Vector3;
  targetYaw: number;
  swingTimer: number;
  setPickaxe: (slug: string) => void;
}

export function createRemoteMinerRig(
  nickname: string,
  shirtColor: string,
  pickaxeSlug: string,
  enableDynamicLight = true,
): RemoteMinerRig {
  const group = new THREE.Group();

  const safeShirtColor = shirtColor || '#C2522C';
  const pantsMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.78,
    emissive: new THREE.Color('#1e293b'),
    emissiveIntensity: 0.35,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: safeShirtColor,
    roughness: 0.65,
    emissive: new THREE.Color(safeShirtColor),
    emissiveIntensity: 0.28,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.42,
    metalness: 0.15,
    emissive: new THREE.Color('#d97706'),
    emissiveIntensity: 0.45,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#eab696',
    roughness: 0.72,
    emissive: new THREE.Color('#7c4a32'),
    emissiveIntensity: 0.24,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    roughness: 0.24,
    metalness: 0.25,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.32,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.22), pantsMat);
  leftLeg.position.set(-0.14, 0.31, 0);
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.14;
  group.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.28), shirtMat);
  torso.position.y = 0.94;
  group.add(torso);

  const safetyBand = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.31), vestMat);
  safetyBand.position.y = 0.96;
  group.add(safetyBand);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.position.y = 1.45;
  group.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.44), helmetMat);
  helmet.position.y = 1.66;
  group.add(helmet);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.56), helmetMat);
  brim.position.set(0, 1.59, -0.05);
  group.add(brim);

  const headlamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.08), lampMat);
  headlamp.position.set(0, 1.68, -0.24);
  group.add(headlamp);

  const beaconDot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), lampMat);
  beaconDot.position.set(0, 1.77, 0);
  group.add(beaconDot);

  if (enableDynamicLight) {
    const minerGlow = new THREE.PointLight('#fde68a', 6.5, 11, 1.35);
    minerGlow.position.set(0, 1.68, -0.35);
    group.add(minerGlow);
  }

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.54, 0.18), shirtMat);
  leftArm.position.set(-0.35, 0.98, 0);
  group.add(leftArm);

  const pickaxePivot = new THREE.Group();
  pickaxePivot.position.set(0.35, 1.15, -0.1);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.18), shirtMat);
  rightArm.position.set(0, -0.18, -0.08);
  rightArm.rotation.x = 0.55;
  pickaxePivot.add(rightArm);

  let currentPick = createPickaxe3D(pickaxeSlug);
  currentPick.scale.setScalar(0.82);
  currentPick.position.set(0.02, -0.15, -0.35);
  currentPick.rotation.x = -0.35;
  pickaxePivot.add(currentPick);
  group.add(pickaxePivot);

  const label = createLabelSprite(nickname || 'Minero', {
    bg: 'rgba(15, 23, 42, 0.92)',
    border: '#f59e0b',
    color: '#fef3c7',
    scale: 0.013,
  });
  label.position.set(0, 2.18, 0);
  label.renderOrder = 30;
  group.add(label);

  group.traverse((obj) => {
    obj.frustumCulled = false;
  });

  const rig: RemoteMinerRig = {
    group,
    pickaxePivot,
    pickaxeSlug,
    targetPos: new THREE.Vector3(),
    targetYaw: 0,
    swingTimer: 0,
    setPickaxe: (nextSlug: string) => {
      if (rig.pickaxeSlug === nextSlug) return;
      rig.pickaxeSlug = nextSlug;
      pickaxePivot.remove(currentPick);
      currentPick.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
      currentPick = createPickaxe3D(nextSlug);
      currentPick.scale.setScalar(0.82);
      currentPick.position.set(0.02, -0.15, -0.35);
      currentPick.rotation.x = -0.35;
      currentPick.traverse((obj) => {
        obj.frustumCulled = false;
      });
      pickaxePivot.add(currentPick);
    },
  };

  return rig;
}
