import * as THREE from 'three';
import { getWestOceanShoreX, isPointOnPavedRoad, UNDERSEA_TUNNEL } from '../shared/constants.ts';
import { isTouchMobileDevice } from '../lib/graphics.ts';

// ---------------------------------------------------------------------------
// Deterministic Noise Helpers (seamless tileable 2D + 3D fBm for geology)
// ---------------------------------------------------------------------------
function hash3(x: number, y: number, z: number, seed: number): number {
  let n =
    Math.imul(x, 374761393) +
    Math.imul(y, 668265263) +
    Math.imul(z, 2147483647) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;
  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

function fbm3(x: number, y: number, z: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += noise3(x * freq, y * freq, z * freq, seed + i * 71) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

function ridged3(x: number, y: number, z: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    const n = noise3(x * freq, y * freq, z * freq, seed + i * 97);
    const r = 1 - Math.abs(n * 2 - 1);
    sum += r * r * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.08;
  }
  return sum / norm;
}

function pHash(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function pNoise(u: number, v: number, period: number, seed: number): number {
  const fx = u * period;
  const fy = v * period;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = pHash(ix, iy, period, seed);
  const b = pHash(ix + 1, iy, period, seed);
  const c = pHash(ix, iy + 1, period, seed);
  const d = pHash(ix + 1, iy + 1, period, seed);
  return a + (b - a) * sx + (c + (d - c) * sx - (a + (b - a) * sx)) * sy;
}

function pFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += pNoise(u, v, p, seed + i * 43) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: {
    anisotropy?: number;
    repeatX?: number;
    repeatY?: number;
    isLinear?: boolean;
    clamp?: boolean;
  } = {},
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = opts.isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!opts.clamp) tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Shared Hyper-Realistic PBR Texture Bundle
// ---------------------------------------------------------------------------
export interface RealismTextures {
  barkAlbedo: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  corkBarkAlbedo: THREE.CanvasTexture;
  palmBarkAlbedo: THREE.CanvasTexture;
  rockAlbedo: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  rockRough: THREE.CanvasTexture;
  ashlarAlbedo: THREE.CanvasTexture;
  ashlarBump: THREE.CanvasTexture;
  azulejoAlbedo: THREE.CanvasTexture;
  grassAlbedo: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  oliveCard: THREE.CanvasTexture;
  corkCard: THREE.CanvasTexture;
  orangeCard: THREE.CanvasTexture;
  pineCard: THREE.CanvasTexture;
  palmFrondCard: THREE.CanvasTexture;
  grassTuftCard: THREE.CanvasTexture;
  windowGlassTex: THREE.CanvasTexture;
  waterJetTex: THREE.CanvasTexture;
  dispose: () => void;
}

let _cachedRealismTextures: RealismTextures | null = null;

function drawLeafSprigCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: {
    seed: number;
    leafCount: number;
    twigColor: string;
    palette: string[];
    leafLen: [number, number];
    leafWidth: [number, number];
    radial?: boolean;
  },
) {
  ctx.clearRect(0, 0, w, h);
  const rand = seededRand(opts.seed);

  // Subtle branching twig skeleton inside the leaf cluster
  ctx.strokeStyle = opts.twigColor;
  ctx.lineCap = 'round';
  const branchCount = 5;
  for (let b = 0; b < branchCount; b++) {
    const ang = -Math.PI / 2 + (b - (branchCount - 1) / 2) * 0.42 + (rand() - 0.5) * 0.14;
    const len = w * (0.28 + rand() * 0.16);
    ctx.lineWidth = 4 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.88);
    ctx.quadraticCurveTo(
      w * 0.5 + Math.cos(ang) * len * 0.45 + (rand() - 0.5) * 18,
      h * 0.58 + Math.sin(ang) * len * 0.3,
      w * 0.5 + Math.cos(ang) * len * 1.15,
      h * 0.55 + Math.sin(ang) * len * 0.9,
    );
    ctx.stroke();
  }

  // Dense overlapping elliptical leaves with central midrib highlights
  for (let i = 0; i < opts.leafCount; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.58) * (opts.radial ? w * 0.42 : w * 0.39);
    const lx = w * 0.5 + Math.cos(angle) * dist;
    const ly = h * 0.5 + Math.sin(angle) * dist * (opts.radial ? 1.0 : 0.94);
    const len = opts.leafLen[0] + rand() * (opts.leafLen[1] - opts.leafLen[0]);
    const wid = opts.leafWidth[0] + rand() * (opts.leafWidth[1] - opts.leafWidth[0]);
    const rot = opts.radial ? angle + (rand() - 0.5) * 0.8 : rand() * Math.PI * 2;
    const col = opts.palette[Math.floor(rand() * opts.palette.length)];

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);

    // Leaf body
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, 0);
    ctx.quadraticCurveTo(0, -wid, len * 0.5, 0);
    ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle sunlit upper bevel highlight on half the leaves for depth
    if (rand() > 0.35) {
      ctx.fillStyle = 'rgba(255, 250, 224, 0.14)';
      ctx.beginPath();
      ctx.moveTo(-len * 0.42, 0);
      ctx.quadraticCurveTo(0, -wid * 0.72, len * 0.42, 0);
      ctx.closePath();
      ctx.fill();
    }
    // Delicate vein spine
    ctx.strokeStyle = 'rgba(22, 34, 16, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-len * 0.42, 0);
    ctx.lineTo(len * 0.42, 0);
    ctx.stroke();

    ctx.restore();
  }
}

export function getRealismTextures(maxAnisotropy = 8): RealismTextures {
  if (_cachedRealismTextures) return _cachedRealismTextures;

  // 1. Furrowed Mediterranean hardwood bark
  const barkAlbedo = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const furrow = Math.sin(u * Math.PI * 2 * 14 + pFbm(u, v, 4, 3, 19) * 4.8) * 0.5 + 0.5;
          const flake = pFbm(u * 2, v, 6, 4, 53);
          const lichen = Math.max(0, pFbm(u, v, 5, 3, 107) - 0.66) * 2.4;
          const shade = 0.52 + furrow * 0.42 + (flake - 0.5) * 0.28;
          let r = 98 * shade;
          let g = 78 * shade;
          let b = 60 * shade;
          r = r * (1 - lichen * 0.45) + 124 * lichen * 0.45;
          g = g * (1 - lichen * 0.45) + 132 * lichen * 0.45;
          b = b * (1 - lichen * 0.45) + 102 * lichen * 0.45;
          const idx = (y * w + x) * 4;
          img.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
          img.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
          img.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { anisotropy: maxAnisotropy, repeatX: 2, repeatY: 3 },
  );

  const barkBump = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const furrow = Math.sin(u * Math.PI * 2 * 14 + pFbm(u, v, 4, 3, 19) * 4.8) * 0.5 + 0.5;
          const flake = pFbm(u * 2, v, 6, 4, 53);
          const g = Math.max(0, Math.min(255, Math.round((furrow * 0.72 + flake * 0.28) * 255)));
          const idx = (y * w + x) * 4;
          img.data[idx] = g;
          img.data[idx + 1] = g;
          img.data[idx + 2] = g;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { anisotropy: maxAnisotropy, repeatX: 2, repeatY: 3, isLinear: true },
  );

  // 2. Cinnamon-reddish Andalusian cork / stone pine bark
  const corkBarkAlbedo = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const fissure = Math.abs(Math.sin(u * Math.PI * 10 + pFbm(u, v, 5, 3, 33) * 3.5));
          const plate = pFbm(u, v * 0.8, 8, 4, 71);
          const s = 0.45 + fissure * 0.55 + (plate - 0.5) * 0.22;
          const idx = (y * w + x) * 4;
          img.data[idx] = Math.max(0, Math.min(255, Math.round(118 * s)));
          img.data[idx + 1] = Math.max(0, Math.min(255, Math.round(72 * s)));
          img.data[idx + 2] = Math.max(0, Math.min(255, Math.round(48 * s)));
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { anisotropy: maxAnisotropy, repeatX: 2, repeatY: 3 },
  );

  // 3. Ringed diamond-scarred palm bark
  const palmBarkAlbedo = makeTex(
    128,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#6E5641';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 14) {
        const dark = y % 28 === 0;
        ctx.fillStyle = dark ? 'rgba(52,36,24,0.48)' : 'rgba(138,112,86,0.28)';
        ctx.fillRect(0, y, w, 5);
        for (let x = (y % 28 === 0 ? 0 : 12); x < w; x += 24) {
          ctx.strokeStyle = 'rgba(40,28,18,0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, y + 6);
          ctx.lineTo(x + 12, y);
          ctx.lineTo(x + 24, y + 6);
          ctx.stroke();
        }
      }
    },
    { anisotropy: maxAnisotropy, repeatX: 2, repeatY: 4 },
  );

  // 4. Stratified Andalusian Limestone & Granite PBR Set
  const rockAlbedo = makeTex(
    512,
    512,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const warp = pFbm(u, v, 4, 3, 211) * 0.14;
          const strata = Math.sin((v + warp) * Math.PI * 2 * 7) * 0.5 + 0.5;
          const detail = pFbm(u, v, 10, 4, 313);
          const crack = Math.pow(Math.max(0, 1 - Math.abs(pFbm(u, v, 6, 3, 419) * 2 - 1) * 3.8), 2);
          const lichen = Math.max(0, pFbm(u, v, 7, 3, 521) - 0.65) * 2.1;

          const tone = 0.66 + strata * 0.18 + (detail - 0.5) * 0.28 - crack * 0.36;
          let r = 152 * tone;
          let g = 146 * tone;
          let b = 136 * tone;
          // Warm ochre mineral veins + subtle pale-olive Mediterranean lichen
          if (strata > 0.72) {
            r += 12;
            g += 7;
            b -= 4;
          }
          r = r * (1 - lichen * 0.38) + 122 * lichen * 0.38;
          g = g * (1 - lichen * 0.38) + 132 * lichen * 0.38;
          b = b * (1 - lichen * 0.38) + 96 * lichen * 0.38;

          const idx = (y * w + x) * 4;
          img.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
          img.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
          img.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { anisotropy: maxAnisotropy, repeatX: 2, repeatY: 2 },
  );

  const rockBump = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const warp = pFbm(u, v, 4, 3, 211) * 0.14;
          const strata = Math.sin((v + warp) * Math.PI * 2 * 7) * 0.5 + 0.5;
          const detail = pFbm(u, v, 10, 4, 313);
          const crack = Math.pow(Math.max(0, 1 - Math.abs(pFbm(u, v, 6, 3, 419) * 2 - 1) * 3.8), 2);
          const g = Math.max(
            0,
            Math.min(255, Math.round((0.52 + strata * 0.24 + (detail - 0.5) * 0.35 - crack * 0.52) * 255)),
          );
          const idx = (y * w + x) * 4;
          img.data[idx] = g;
          img.data[idx + 1] = g;
          img.data[idx + 2] = g;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { anisotropy: maxAnisotropy, repeatX: 2, repeatY: 2, isLinear: true },
  );

  const rockRough = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = pFbm(x / w, y / h, 8, 3, 613);
          const g = Math.max(165, Math.min(248, Math.round(206 + (n - 0.5) * 62)));
          const idx = (y * w + x) * 4;
          img.data[idx] = g;
          img.data[idx + 1] = g;
          img.data[idx + 2] = g;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { anisotropy: maxAnisotropy, repeatX: 2, repeatY: 2, isLinear: true },
  );

  // 5. Weathered Medieval Ashlar Castle Masonry (sandstone + darkened mortar + moss streaks)
  const ashlarAlbedo = makeTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#5B5347';
      ctx.fillRect(0, 0, w, h);
      const rows = 12;
      const rh = h / rows;
      const rand = seededRand(8831);
      for (let r = 0; r < rows; r++) {
        let x = -((r * 47) % 64);
        while (x < w + 64) {
          const bw = 54 + Math.floor(rand() * 34);
          const warm = rand();
          const br = Math.round(166 + (warm - 0.5) * 34);
          const bg = Math.round(145 + (warm - 0.5) * 28);
          const bb = Math.round(115 + (warm - 0.5) * 22);
          ctx.fillStyle = `rgb(${br},${bg},${bb})`;
          ctx.beginPath();
          ctx.roundRect(x + 2, r * rh + 2, bw - 4, rh - 4, 3);
          ctx.fill();
          // Chiseled edge lighting + mineral grain
          ctx.fillStyle = 'rgba(255,244,224,0.18)';
          ctx.fillRect(x + 4, r * rh + 3, bw - 8, 3);
          ctx.fillStyle = 'rgba(42,32,20,0.22)';
          ctx.fillRect(x + 4, r * rh + rh - 6, bw - 8, 3);
          for (let k = 0; k < 6; k++) {
            ctx.fillStyle = k % 2 === 0 ? 'rgba(55,44,32,0.12)' : 'rgba(255,246,230,0.09)';
            ctx.fillRect(x + 6 + rand() * (bw - 12), r * rh + 6 + rand() * (rh - 12), 4, 3);
          }
          x += bw;
        }
      }
      // Subtle vertical rainwater darkening streaks
      for (let s = 0; s < 18; s++) {
        const sx = rand() * w;
        const sw = 12 + rand() * 28;
        const grad = ctx.createLinearGradient(sx, 0, sx, h);
        grad.addColorStop(0, 'rgba(38,44,28,0.22)');
        grad.addColorStop(0.6, 'rgba(38,44,28,0.08)');
        grad.addColorStop(1, 'rgba(38,44,28,0.0)');
        ctx.fillStyle = grad;
        ctx.fillRect(sx, 0, sw, h);
      }
    },
    { anisotropy: maxAnisotropy, repeatX: 3, repeatY: 2 },
  );

  const ashlarBump = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#181818';
      ctx.fillRect(0, 0, w, h);
      const rows = 12;
      const rh = h / rows;
      const rand = seededRand(8831);
      for (let r = 0; r < rows; r++) {
        let x = -((r * 23.5) % 32);
        while (x < w + 32) {
          const bw = 27 + Math.floor(rand() * 17);
          const v = Math.round(170 + (rand() - 0.5) * 60);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.beginPath();
          ctx.roundRect(x + 1.5, r * rh + 1.5, bw - 3, rh - 3, 2);
          ctx.fill();
          x += bw;
        }
      }
    },
    { anisotropy: maxAnisotropy, repeatX: 3, repeatY: 2, isLinear: true },
  );

  // 6. Authentic Andalusian Blue-White-Ochre Azulejo Ceramic Fountain Tile
  const azulejoAlbedo = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#F6F2E9';
      ctx.fillRect(0, 0, w, h);
      const n = 4;
      const step = w / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const cx = c * step + step * 0.5;
          const cy = r * step + step * 0.5;
          // Grout line
          ctx.strokeStyle = '#9EA8B0';
          ctx.lineWidth = 2;
          ctx.strokeRect(c * step + 1, r * step + 1, step - 2, step - 2);
          // 8-point Moorish star motif
          ctx.fillStyle = '#1B4F8A';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const rad = i % 2 === 0 ? step * 0.42 : step * 0.22;
            if (i === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
            else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#2B7DA8';
          ctx.beginPath();
          ctx.arc(cx, cy, step * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#D99B26';
          ctx.beginPath();
          ctx.arc(cx, cy, step * 0.06, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    { anisotropy: maxAnisotropy, repeatX: 6, repeatY: 1 },
  );

  // 7. High-res Bright Neutral Organic Micro-Detail (albedo multiplier ~0.92 so vertexColors shine naturally!)
  const grassAlbedo = makeTex(
    512,
    512,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const macro = pFbm(u, v, 4, 3, 101);
          const mid = pFbm(u, v, 14, 3, 227);
          const fine = pNoise(u, v, 64, 331);

          // Stay high-value neutral warm-white so grass stays bright spring green & sand stays golden!
          const luma = 232 + (macro - 0.5) * 26 + (mid - 0.5) * 28 + (fine - 0.5) * 22;
          const idx = (y * w + x) * 4;
          img.data[idx] = Math.max(175, Math.min(255, Math.round(luma + 3)));
          img.data[idx + 1] = Math.max(175, Math.min(255, Math.round(luma + 2)));
          img.data[idx + 2] = Math.max(170, Math.min(255, Math.round(luma - 5)));
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      // Subtle light organic micro-grain strokes for realistic close-up ground feel
      const rand = seededRand(44921);
      for (let i = 0; i < 700; i++) {
        const gx = rand() * w;
        const gy = rand() * h;
        const len = 4 + rand() * 8;
        const ang = -Math.PI / 2 + (rand() - 0.5) * 1.6;
        ctx.strokeStyle =
          rand() > 0.6
            ? 'rgba(255, 252, 238, 0.25)'
            : 'rgba(175, 178, 160, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + Math.cos(ang) * len, gy + Math.sin(ang) * len);
        ctx.stroke();
      }
    },
    { anisotropy: maxAnisotropy, repeatX: 28, repeatY: 22 },
  );

  const grassBump = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = pFbm(x / w, y / h, 14, 4, 511);
          const sp = pHash(x, y, w, 613);
          const g = Math.max(0, Math.min(255, Math.round(128 + (n - 0.5) * 150 + (sp - 0.5) * 85)));
          const idx = (y * w + x) * 4;
          img.data[idx] = g;
          img.data[idx + 1] = g;
          img.data[idx + 2] = g;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    { anisotropy: maxAnisotropy, repeatX: 24, repeatY: 20, isLinear: true },
  );

  // 8. Alpha-Cutout Botanical Foliage Cards (ZERO cartoon spheres/cones!)
  const oliveCard = makeTex(
    256,
    256,
    (ctx, w, h) => {
      drawLeafSprigCard(ctx, w, h, {
        seed: 1207,
        leafCount: 155,
        twigColor: '#4E4133',
        palette: ['#4D5E3C', '#5E7249', '#6F8258', '#83946D', '#3D4C2F', '#75855C'],
        leafLen: [24, 38],
        leafWidth: [6, 10],
      });
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  const corkCard = makeTex(
    256,
    256,
    (ctx, w, h) => {
      drawLeafSprigCard(ctx, w, h, {
        seed: 2293,
        leafCount: 165,
        twigColor: '#403022',
        palette: ['#283F23', '#33522D', '#406538', '#4F7441', '#1F321B', '#587A47'],
        leafLen: [22, 34],
        leafWidth: [10, 15],
      });
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  const orangeCard = makeTex(
    256,
    256,
    (ctx, w, h) => {
      drawLeafSprigCard(ctx, w, h, {
        seed: 3341,
        leafCount: 150,
        twigColor: '#3B2D1F',
        palette: ['#1F4E20', '#2A6329', '#387734', '#4A883D', '#183C18'],
        leafLen: [26, 40],
        leafWidth: [11, 16],
      });
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  const pineCard = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const rand = seededRand(5519);
      const palette = ['#1E3A1E', '#264924', '#315A2B', '#3E6B33', '#162B17'];
      for (let i = 0; i < 62; i++) {
        const cx = w * 0.5 + (rand() - 0.5) * w * 0.62;
        const cy = h * 0.5 + (rand() - 0.5) * h * 0.58;
        const fan = 14 + Math.floor(rand() * 8);
        for (let k = 0; k < fan; k++) {
          const ang = (k / fan) * Math.PI * 2 + (rand() - 0.5) * 0.16;
          const len = 18 + rand() * 20;
          ctx.strokeStyle = palette[Math.floor(rand() * palette.length)];
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
          ctx.stroke();
        }
      }
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  // Feathered Pinnate Palm Frond (alpha-cutout!)
  const palmFrondCard = makeTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // Central woody rachis
      ctx.strokeStyle = '#6A7A32';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.98);
      ctx.lineTo(w * 0.5, h * 0.04);
      ctx.stroke();

      const pairs = 28;
      for (let i = 0; i < pairs; i++) {
        const t = i / (pairs - 1);
        const y = h * (0.94 - t * 0.88);
        const spread = Math.sin(Math.pow(t, 0.72) * Math.PI) * w * 0.48;
        if (spread < 8) continue;
        for (const side of [-1, 1]) {
          ctx.fillStyle =
            i % 3 === 0 ? '#3E6E28' : i % 3 === 1 ? '#4F8232' : '#2E541E';
          ctx.beginPath();
          ctx.moveTo(w * 0.5, y);
          ctx.quadraticCurveTo(
            w * 0.5 + side * spread * 0.55,
            y - 12 - t * 14,
            w * 0.5 + side * spread,
            y - 22 - t * 18,
          );
          ctx.quadraticCurveTo(
            w * 0.5 + side * spread * 0.55,
            y + 5 - t * 8,
            w * 0.5,
            y + 7,
          );
          ctx.closePath();
          ctx.fill();
        }
      }
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  // Alpha-Cutout Wild Grass Tuft Card (18 arching tapered blades — real sunlit Mediterranean sRGB, no double-darkening!)
  const grassTuftCard = makeTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const rand = seededRand(9011);
      for (let i = 0; i < 18; i++) {
        const baseX = w * (0.14 + rand() * 0.72);
        const bend = (baseX - w * 0.5) * 0.88 + (rand() - 0.5) * 32;
        const height = h * (0.44 + rand() * 0.52);
        const width = 4.2 + rand() * 4.4;
        const isDry = rand() > 0.76;
        const g = ctx.createLinearGradient(baseX, h, baseX + bend, h - height);
        // Real sunlit meadow grass sRGB (root -> mid -> warm sunlit tip)
        if (isDry) {
          g.addColorStop(0, '#5F5B2D');
          g.addColorStop(0.55, '#9A904F');
          g.addColorStop(1, '#CBC07B');
        } else {
          g.addColorStop(0, '#3D6122');
          g.addColorStop(0.5, rand() > 0.55 ? '#66943B' : '#588633');
          g.addColorStop(1, rand() > 0.5 ? '#A2BD52' : '#8CAE44');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(baseX - width * 0.5, h);
        ctx.quadraticCurveTo(baseX + bend * 0.38, h - height * 0.56, baseX + bend, h - height);
        ctx.quadraticCurveTo(baseX + bend * 0.38 + width * 0.44, h - height * 0.56, baseX + width * 0.5, h);
        ctx.closePath();
        ctx.fill();
      }
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  // Subtle Dark Reflective Window Glass Texture (subtle interior curtains/reflections, NO yellow cartoons!)
  const windowGlassTex = makeTex(
    128,
    128,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#25394D');
      grad.addColorStop(0.45, '#13202E');
      grad.addColorStop(0.65, '#304961');
      grad.addColorStop(1, '#0C141E');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Faint diagonal sky glint reflection
      ctx.fillStyle = 'rgba(205, 228, 248, 0.2)';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(44, 0);
      ctx.lineTo(0, 62);
      ctx.lineTo(0, 28);
      ctx.closePath();
      ctx.fill();
      // Subtle wooden muntin crossbars
      ctx.strokeStyle = '#3B2B1F';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  // Shimmering animated water jet texture for fountains
  const waterJetTex = makeTex(
    64,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const rand = seededRand(7723);
      for (let i = 0; i < 48; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const len = 24 + rand() * 52;
        const grad = ctx.createLinearGradient(x, y, x, y + len);
        grad.addColorStop(0, 'rgba(240, 252, 255, 0)');
        grad.addColorStop(0.5, 'rgba(224, 247, 255, 0.78)');
        grad.addColorStop(1, 'rgba(240, 252, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, 3 + rand() * 5, len);
      }
    },
    { anisotropy: maxAnisotropy, repeatX: 1, repeatY: 2 },
  );

  _cachedRealismTextures = {
    barkAlbedo,
    barkBump,
    corkBarkAlbedo,
    palmBarkAlbedo,
    rockAlbedo,
    rockBump,
    rockRough,
    ashlarAlbedo,
    ashlarBump,
    azulejoAlbedo,
    grassAlbedo,
    grassBump,
    oliveCard,
    corkCard,
    orangeCard,
    pineCard,
    palmFrondCard,
    grassTuftCard,
    windowGlassTex,
    waterJetTex,
    dispose: () => {
      barkAlbedo.dispose();
      barkBump.dispose();
      corkBarkAlbedo.dispose();
      palmBarkAlbedo.dispose();
      rockAlbedo.dispose();
      rockBump.dispose();
      rockRough.dispose();
      ashlarAlbedo.dispose();
      ashlarBump.dispose();
      azulejoAlbedo.dispose();
      grassAlbedo.dispose();
      grassBump.dispose();
      oliveCard.dispose();
      corkCard.dispose();
      orangeCard.dispose();
      pineCard.dispose();
      palmFrondCard.dispose();
      grassTuftCard.dispose();
      windowGlassTex.dispose();
      waterJetTex.dispose();
      _cachedRealismTextures = null;
    },
  };
  return _cachedRealismTextures;
}

// ---------------------------------------------------------------------------
// Stratified Geological Rock Geometry Generator (ZERO Dodecahedrons!)
// ---------------------------------------------------------------------------
const _rockGeoCache = new Map<string, THREE.BufferGeometry>();

/**
 * Generates sharp, stratified, organically fractured limestone/granite boulder
 * geometry using ridged multifractal 3D noise + horizontal sedimentary strata +
 * flattened grounded base. Cached per seed/kind so InstancedMesh & props reuse cleanly.
 */
export function getStratifiedRockGeometry(
  variant: number,
  kind: 'boulder' | 'crag' | 'cliff' | 'flat' = 'boulder',
): THREE.BufferGeometry {
  const key = `${kind}_${variant}`;
  const cached = _rockGeoCache.get(key);
  if (cached) return cached;

  const detail = kind === 'cliff' ? 3 : 3;
  const geo = new THREE.IcosahedronGeometry(1.0, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const seed = 1009 + variant * 137 + (kind === 'crag' ? 500 : kind === 'cliff' ? 900 : kind === 'flat' ? 1300 : 0);

  // Randomize dominant fracture plane directions per variant so every rock has unique sharp planes
  const rand = seededRand(seed);
  const planes: { nx: number; ny: number; nz: number; d: number }[] = [];
  const planeCount = kind === 'cliff' ? 5 : 4;
  for (let p = 0; p < planeCount; p++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(rand() * 1.4 - 0.5);
    planes.push({
      nx: Math.sin(phi) * Math.cos(theta),
      ny: Math.cos(phi),
      nz: Math.sin(phi) * Math.sin(theta),
      d: 0.52 + rand() * 0.34,
    });
  }

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Ridged fracture + fBm erosion
    const rN = ridged3(x * 1.35 + variant * 3.1, y * 1.5, z * 1.35, 3, seed);
    const fN = fbm3(x * 2.2, y * 2.8 + variant * 1.7, z * 2.2, 3, seed + 31);

    // Horizontal sedimentary limestone ledges
    const strata = Math.sin(y * 7.5 + fN * 2.4) * 0.055;
    let disp = 0.72 + rN * 0.38 + (fN - 0.5) * 0.22 + strata;

    x *= disp;
    y *= disp;
    z *= disp;

    // Shape profile per geological kind
    if (kind === 'crag') {
      y *= 1.32;
      x *= 1.05;
      z *= 0.85;
    } else if (kind === 'cliff') {
      x *= 1.42;
      y *= 1.24;
      z *= 0.92;
    } else if (kind === 'flat') {
      y *= 0.46;
      x *= 1.18;
      z *= 1.06;
    } else {
      y *= 0.72;
      x *= 1.08;
      z *= 0.98;
    }

    // Slice realistic angular cleavage fracture planes
    for (let p = 0; p < planes.length; p++) {
      const pl = planes[p];
      const dot = x * pl.nx + y * pl.ny + z * pl.nz;
      if (dot > pl.d) {
        const push = (dot - pl.d) * 0.78;
        x -= pl.nx * push;
        y -= pl.ny * push;
        z -= pl.nz * push;
      }
    }

    // Flatten bottom so rock seats deeply and flush into terrain
    if (y < -0.34) {
      y = -0.34 + (y + 0.34) * 0.18;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  geo.userData.shared = true;
  _rockGeoCache.set(key, geo);
  return geo;
}

// ---------------------------------------------------------------------------
// Hyper-Realistic Botanical Trees (Curved Branched Trunks + Alpha Leaf Cards)
// ---------------------------------------------------------------------------
function makeCrossedCanopyCluster(
  radius: number,
  mat: THREE.Material,
  rand: () => number,
  cards = 4,
): THREE.Group {
  const g = new THREE.Group();
  const planeGeo = new THREE.PlaneGeometry(radius * 2.05, radius * 1.9);
  for (let i = 0; i < cards; i++) {
    const m = new THREE.Mesh(planeGeo, mat);
    m.rotation.set(
      (i === cards - 1 ? Math.PI * 0.42 : (rand() - 0.5) * 0.55) + (i % 2) * 0.25,
      (i / Math.max(1, cards - 1)) * Math.PI + (rand() - 0.5) * 0.28,
      (rand() - 0.5) * 0.25,
    );
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

export function createRealisticTreeGroup(
  trees: { x: number; y: number; r: number; kind: 'olive' | 'cork' | 'orange' | 'palm' }[],
  getTerrainHeight: (px: number, py: number) => number,
  to3DX: (px: number) => number,
  to3DZ: (py: number) => number,
  maxAnisotropy: number,
): { group: THREE.Group; palmCrowns: THREE.Group[] } {
  const group = new THREE.Group();
  const palmCrowns: THREE.Group[] = [];
  const rt = getRealismTextures(maxAnisotropy);

  const barkMat = new THREE.MeshStandardMaterial({
    map: rt.barkAlbedo,
    bumpMap: rt.barkBump,
    bumpScale: 0.22,
    roughness: 0.94,
    metalness: 0.0,
  });
  const corkBarkMat = new THREE.MeshStandardMaterial({
    map: rt.corkBarkAlbedo,
    bumpMap: rt.barkBump,
    bumpScale: 0.26,
    roughness: 0.95,
  });
  const palmBarkMat = new THREE.MeshStandardMaterial({
    map: rt.palmBarkAlbedo,
    bumpMap: rt.barkBump,
    bumpScale: 0.18,
    roughness: 0.92,
  });

  const makeLeafMat = (map: THREE.CanvasTexture, tint: number) =>
    new THREE.MeshStandardMaterial({
      color: tint,
      map,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
    });

  const oliveLeafMat = makeLeafMat(rt.oliveCard, 0xd8dfd0);
  const corkLeafMat = makeLeafMat(rt.corkCard, 0xd0e0c6);
  const orangeLeafMat = makeLeafMat(rt.orangeCard, 0xd8ebd0);
  const palmFrondMat = makeLeafMat(rt.palmFrondCard, 0xe4f0d8);
  const palmDeadMat = makeLeafMat(rt.palmFrondCard, 0x9b8252);
  const orangeFruitMat = new THREE.MeshStandardMaterial({
    color: 0xea6a12,
    roughness: 0.42,
    metalness: 0.02,
  });
  const coconutMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.9 });

  const fruitGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const cocoGeo = new THREE.SphereGeometry(0.12, 8, 7);

  for (let idx = 0; idx < trees.length; idx++) {
    const t = trees[idx];
    const rand = seededRand(1000 + idx * 733 + Math.round(t.x * 13 + t.y * 7));
    const tree = new THREE.Group();
    const gy = getTerrainHeight(t.x, t.y);
    tree.position.set(to3DX(t.x), gy, to3DZ(t.y));
    const s = Math.max(0.82, t.r / 22);

    if (t.kind === 'palm') {
      const leanX = (rand() - 0.5) * 0.72 * s;
      const leanZ = (rand() - 0.5) * 0.72 * s;
      const h = 4.15 * s;

      // Gently curved tapered palm trunk with ringed scars
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.15, 0),
        new THREE.Vector3(leanX * 0.25, h * 0.32, leanZ * 0.25),
        new THREE.Vector3(leanX * 0.72, h * 0.68, leanZ * 0.72),
        new THREE.Vector3(leanX, h, leanZ),
      ]);
      const trunkGeo = new THREE.TubeGeometry(curve, 12, 0.21 * s, 9, false);
      // Taper radius smoothly from flared base to crownshaft
      const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < tPos.count; i++) {
        const y = tPos.getY(i);
        const frac = Math.max(0, Math.min(1, y / h));
        const cp = curve.getPoint(frac);
        const scaleR = 1.38 - frac * 0.58;
        tPos.setX(i, cp.x + (tPos.getX(i) - cp.x) * scaleR);
        tPos.setZ(i, cp.z + (tPos.getZ(i) - cp.z) * scaleR);
      }
      trunkGeo.computeVertexNormals();
      const trunk = new THREE.Mesh(trunkGeo, palmBarkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      const crown = new THREE.Group();
      crown.position.set(leanX, h - 0.08 * s, leanZ);

      // Build curved pinnate frond plane geometry once per tree scale
      const makeArchFrondGeo = (length: number, width: number, droop: number) => {
        const fg = new THREE.PlaneGeometry(width, length, 2, 7);
        fg.translate(0, length * 0.5, 0);
        const fp = fg.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < fp.count; i++) {
          const x = fp.getX(i);
          const y = fp.getY(i);
          const u = y / length;
          // Graceful outward parabolic arch + slight V-fold across leaflet spine
          const archZ = u * length * 0.92;
          const archY = Math.sin(u * Math.PI * 0.78) * length * 0.28 - u * u * droop * length;
          const vFold = -Math.abs(x) * 0.22;
          fp.setXYZ(i, x, archY + vFold, archZ);
        }
        fg.computeVertexNormals();
        return fg;
      };

      // Dried lower skirt fronds
      const deadGeo = makeArchFrondGeo(1.15 * s, 0.58 * s, 0.72);
      for (let d = 0; d < 4; d++) {
        const f = new THREE.Mesh(deadGeo, palmDeadMat);
        f.rotation.y = (d / 4) * Math.PI * 2 + rand() * 0.4;
        f.position.y = -0.14 * s;
        crown.add(f);
      }

      // Coconut cluster under crown
      for (let c = 0; c < 4; c++) {
        const ang = (c / 4) * Math.PI * 2 + 0.3;
        const coco = new THREE.Mesh(cocoGeo, coconutMat);
        coco.position.set(Math.cos(ang) * 0.19 * s, -0.08 * s, Math.sin(ang) * 0.19 * s);
        crown.add(coco);
      }

      // 11 arching feathered green palm fronds in 2 tiers
      const lowerFrondGeo = makeArchFrondGeo(2.35 * s, 0.95 * s, 0.46);
      const upperFrondGeo = makeArchFrondGeo(1.85 * s, 0.8 * s, 0.16);
      for (let f = 0; f < 7; f++) {
        const mesh = new THREE.Mesh(lowerFrondGeo, palmFrondMat);
        mesh.rotation.y = (f / 7) * Math.PI * 2 + (rand() - 0.5) * 0.22;
        mesh.castShadow = true;
        crown.add(mesh);
      }
      for (let f = 0; f < 4; f++) {
        const mesh = new THREE.Mesh(upperFrondGeo, palmFrondMat);
        mesh.rotation.y = (f / 4) * Math.PI * 2 + 0.4;
        mesh.rotation.x = -0.28;
        mesh.castShadow = true;
        crown.add(mesh);
      }

      tree.add(crown);
      palmCrowns.push(crown);
    } else {
      // Olive / Cork Oak / Orange — Real gnarly curving trunk + roots + primary limbs + alpha leaf clusters
      const isCork = t.kind === 'cork';
      const isOrange = t.kind === 'orange';
      const chosenBark = isCork ? corkBarkMat : barkMat;
      const chosenLeaf = isCork ? corkLeafMat : isOrange ? orangeLeafMat : oliveLeafMat;

      const trunkH = (isCork ? 1.85 : isOrange ? 1.25 : 1.55) * s;
      const leanX = (rand() - 0.5) * 0.36 * s;
      const leanZ = (rand() - 0.5) * 0.36 * s;
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.18, 0),
        new THREE.Vector3(leanX * 0.35, trunkH * 0.45, leanZ * 0.35),
        new THREE.Vector3(leanX, trunkH, leanZ),
      ]);
      const baseR = (isCork ? 0.32 : isOrange ? 0.2 : 0.28) * s;
      const mainTrunkGeo = new THREE.TubeGeometry(trunkCurve, 8, baseR, 8, false);
      const mp = mainTrunkGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < mp.count; i++) {
        const y = mp.getY(i);
        const f = Math.max(0, Math.min(1, y / trunkH));
        const cp = trunkCurve.getPoint(f);
        // Root flare near ground, gnarled olive twist, gentle taper upward
        const flare = f < 0.22 ? 1 + (0.22 - f) * 2.1 : 1 - f * 0.28;
        mp.setX(i, cp.x + (mp.getX(i) - cp.x) * flare);
        mp.setZ(i, cp.z + (mp.getZ(i) - cp.z) * flare);
      }
      mainTrunkGeo.computeVertexNormals();
      const trunk = new THREE.Mesh(mainTrunkGeo, chosenBark);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      // 3-4 spreading organic primary branches + rich layered foliage sprays
      const branchCount = isCork ? 4 : 3;
      const forkBase = new THREE.Vector3(leanX, trunkH * 0.88, leanZ);
      for (let b = 0; b < branchCount; b++) {
        const ang = (b / branchCount) * Math.PI * 2 + (rand() - 0.5) * 0.6;
        const spread = (isCork ? 1.15 : isOrange ? 0.72 : 0.96) * s;
        const lift = (isCork ? 1.05 : isOrange ? 0.78 : 0.9) * s;
        const tip = new THREE.Vector3(
          forkBase.x + Math.cos(ang) * spread,
          forkBase.y + lift * (0.85 + rand() * 0.35),
          forkBase.z + Math.sin(ang) * spread,
        );
        const mid = new THREE.Vector3(
          forkBase.x + Math.cos(ang) * spread * 0.45,
          forkBase.y + lift * 0.58,
          forkBase.z + Math.sin(ang) * spread * 0.45,
        );
        const bCurve = new THREE.CatmullRomCurve3([forkBase, mid, tip]);
        const limb = new THREE.Mesh(
          new THREE.TubeGeometry(bCurve, 6, baseR * 0.42, 6, false),
          chosenBark,
        );
        limb.castShadow = true;
        tree.add(limb);

        const cluster = makeCrossedCanopyCluster((isCork ? 1.08 : isOrange ? 0.78 : 0.92) * s, chosenLeaf, rand, 4);
        cluster.position.copy(tip);
        tree.add(cluster);
      }

      // Upper crown cap cluster uniting the canopy naturally
      const topCluster = makeCrossedCanopyCluster(
        (isCork ? 1.25 : isOrange ? 0.88 : 1.05) * s,
        chosenLeaf,
        rand,
        4,
      );
      topCluster.position.set(leanX, trunkH + (isCork ? 1.38 : isOrange ? 1.02 : 1.15) * s, leanZ);
      tree.add(topCluster);

      if (isOrange) {
        // Subtle recessed ripe citrus oranges hanging under leaf clusters
        for (let o = 0; o < 7; o++) {
          const oa = (o / 7) * Math.PI * 2 + rand() * 0.5;
          const or = (0.48 + rand() * 0.48) * s;
          const fMesh = new THREE.Mesh(fruitGeo, orangeFruitMat);
          fMesh.position.set(
            leanX + Math.cos(oa) * or,
            trunkH + (0.58 + rand() * 0.65) * s,
            leanZ + Math.sin(oa) * or,
          );
          tree.add(fMesh);
        }
      }
    }

    group.add(tree);
  }

  return { group, palmCrowns };
}

// ---------------------------------------------------------------------------
// Realistic Swaying 3D Meadow Grass Tufts (InstancedMesh, zero cartoon cones!)
// ---------------------------------------------------------------------------
export function createHyperRealMeadowGrass(
  getTerrainHeight: (px: number, py: number) => number,
  getOceanShoreX: (py: number) => number,
  getLakeNormalizedDist: (px: number, py: number) => number,
  to3DX: (px: number) => number,
  to3DZ: (py: number) => number,
  maxAnisotropy: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  isSoftwareGl: boolean,
): { mesh: THREE.InstancedMesh; animate: (elapsed: number) => void } {
  const rt = getRealismTextures(maxAnisotropy);
  const rand = seededRand(77213);

  // Two crossed planes forming an airy multi-directional 3D grass tuft
  const p1 = new THREE.PlaneGeometry(0.95, 0.72);
  p1.translate(0, 0.34, 0);
  const p2 = p1.clone();
  p2.rotateY(Math.PI * 0.5);

  const mergedPos = new Float32Array(
    p1.attributes.position.array.length + p2.attributes.position.array.length,
  );
  mergedPos.set(p1.attributes.position.array, 0);
  mergedPos.set(p2.attributes.position.array, p1.attributes.position.array.length);

  const mergedNorm = new Float32Array(
    p1.attributes.normal.array.length + p2.attributes.normal.array.length,
  );
  mergedNorm.set(p1.attributes.normal.array, 0);
  mergedNorm.set(p2.attributes.normal.array, p1.attributes.normal.array.length);

  const mergedUv = new Float32Array(
    p1.attributes.uv.array.length + p2.attributes.uv.array.length,
  );
  mergedUv.set(p1.attributes.uv.array, 0);
  mergedUv.set(p2.attributes.uv.array, p1.attributes.uv.array.length);

  const i1 = Array.from(p1.index!.array);
  const vOff = p1.attributes.position.count;
  const i2 = Array.from(p2.index!.array).map((v) => v + vOff);

  const tuftGeo = new THREE.BufferGeometry();
  tuftGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  tuftGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  tuftGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
  tuftGeo.setIndex([...i1, ...i2]);
  p1.dispose();
  p2.dispose();

  const uTime = { value: 0 };
  const tuftMat = new THREE.MeshStandardMaterial({
    map: rt.grassTuftCard,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    // Waxy leaf cuticle sheen instead of flat chalky matte
    roughness: 0.56,
    metalness: 0.0,
  });

  tuftMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec2 vGrassUv;
        varying vec3 vGrassWPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGrassUv = uv;
        float swayMask = clamp(uv.y, 0.0, 1.0);
        float instSeed = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13;
        transformed.x += sin(uTime * 1.8 + instSeed) * 0.14 * swayMask * swayMask;
        transformed.z += cos(uTime * 1.4 + instSeed * 0.7) * 0.08 * swayMask * swayMask;
        vec4 gWorldPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vGrassWPos = gWorldPos.xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vGrassUv;
        varying vec3 vGrassWPos;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Warm backlit subsurface translucency on sunlit tips (#A4D037 in linear RGB)
        vec3 gViewDir = normalize(cameraPosition - vGrassWPos);
        vec3 gSunDir = normalize(vec3(0.55, 0.52, 0.45));
        float backLit = pow(clamp(dot(-gViewDir, gSunDir), 0.0, 1.0), 2.5);
        float tipMask = smoothstep(0.28, 1.0, vGrassUv.y);
        totalEmissiveRadiance += vec3(0.37, 0.63, 0.04) * tipMask * (0.14 + 0.34 * backLit);`,
      );
  };

  const maxCount = isSoftwareGl ? 320 : isTouchMobileDevice() ? 320 : 560;
  const inst = new THREE.InstancedMesh(tuftGeo, tuftMat, maxCount);
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let count = 0;

  // Exclude paved urban centers so grass only grows naturally on meadows, parks, hillsides & forest floor
  const isUrban = (px: number, py: number) => {
    if (px > 215 && px < 645 && py > 100 && py < 372) return true; // Plaza Alta
    if (px > 420 && px < 880 && py > 315 && py < 625) return true; // Casco Histórico
    if (px > 798 && px < 1502 && py > 408 && py < 782) return true; // Alameda & Centro
    if (px > 770 && px < 1190 && py > 100 && py < 312) return true; // Blancaazul
    if (px > 1235 && px < 1630 && py > 150 && py < 370) return true; // Los Larios
    if (px > 690 && px < 1185 && py > 1085 && py < 1350) return true; // El Prado pitch & row
    if (px > -3320 && px < -1340 && py > -60 && py < 1895) return true; // Jerez de la Frontera
    if (px > -3040 && px < -1440 && py > 1860 && py < 3400) return true; // Zona Ganadera
    return false;
  };

  // Near-white subtle warm/cool multipliers so we preserve bright realistic card colors (NO double-darkening!)
  const tintPalette = [0xffffff, 0xeef4e2, 0xf7edd2, 0xe1edd1, 0xf4f1dc];

  for (let i = 0; i < 6400 && count < maxCount; i++) {
    const px = bounds.minX + 60 + rand() * (bounds.maxX - bounds.minX - 120);
    const py = bounds.minY + 120 + rand() * (bounds.maxY - bounds.minY - 180);
    const onEastLand = px >= getOceanShoreX(py) + 220;
    const onWestPlain = px <= getWestOceanShoreX(py) - 210;
    if (!onEastLand && !onWestPlain) continue;
    if (px > -1320 && px < 170 && Math.abs(py - UNDERSEA_TUNNEL.y) < 92) continue;
    if (onEastLand && getLakeNormalizedDist(px, py) < 1.08) continue;
    if (isUrban(px, py)) continue;
    if (isPointOnPavedRoad(px, py, 8)) continue;
    const gy = getTerrainHeight(px, py);
    if (gy < 0.08 || gy > 3.9) continue;

    dummy.position.set(to3DX(px), gy - 0.05, to3DZ(py));
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sx = 0.92 + rand() * 1.1;
    const sy = 0.66 + rand() * 0.96;
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    inst.setMatrixAt(count, dummy.matrix);

    c.setHex(tintPalette[Math.floor(rand() * tintPalette.length)]).offsetHSL(
      (rand() - 0.5) * 0.02,
      (rand() - 0.5) * 0.04,
      (rand() - 0.5) * 0.04,
    );
    inst.setColorAt(count, c);
    count++;
  }

  inst.count = count;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();

  return {
    mesh: inst,
    animate: (elapsed: number) => {
      uTime.value = elapsed;
    },
  };
}

// ---------------------------------------------------------------------------
// Hyper-Realistic Monumental Moorish Castle (Castillo de Alcalá de los Gazules)
// ---------------------------------------------------------------------------
export function createHyperRealCastleGroup(
  w: number,
  d: number,
  maxAnisotropy: number,
): THREE.Group {
  const g = new THREE.Group();
  const rt = getRealismTextures(maxAnisotropy);

  const ashlarMat = new THREE.MeshStandardMaterial({
    color: 0xe6dac6,
    map: rt.ashlarAlbedo,
    bumpMap: rt.ashlarBump,
    bumpScale: 0.24,
    roughness: 0.88,
    metalness: 0.02,
  });
  const keepMat = new THREE.MeshStandardMaterial({
    color: 0xd4c1a3,
    map: rt.ashlarAlbedo,
    bumpMap: rt.ashlarBump,
    bumpScale: 0.28,
    roughness: 0.9,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xbda788,
    map: rt.rockAlbedo,
    bumpMap: rt.rockBump,
    bumpScale: 0.14,
    roughness: 0.86,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    metalness: 0.82,
    roughness: 0.36,
  });
  const darkDoorMat = new THREE.MeshStandardMaterial({
    color: 0x3b281a,
    roughness: 0.88,
  });
  const slitVoidMat = new THREE.MeshStandardMaterial({
    color: 0x0e1014,
    roughness: 0.95,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0x8f1d21,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a838,
    metalness: 0.88,
    roughness: 0.24,
  });

  // 1. Sloped Limestone Bedrock Talus Plinth (seats monumentally on Plaza Alta!)
  const talusW = w * 1.06;
  const talusD = d * 1.02;
  const bedrock = new THREE.Mesh(
    new THREE.CylinderGeometry(Math.max(talusW, talusD) * 0.56, Math.max(talusW, talusD) * 0.68, 1.5, 8),
    new THREE.MeshStandardMaterial({
      color: 0x8c8478,
      map: rt.rockAlbedo,
      bumpMap: rt.rockBump,
      bumpScale: 0.24,
      roughness: 0.94,
    }),
  );
  bedrock.scale.set(1.12, 1.0, 0.88);
  bedrock.position.y = 0.55;
  bedrock.receiveShadow = true;
  bedrock.castShadow = true;
  g.add(bedrock);

  // 2. High Curtain Walls with Recessed Parapet, Walkway & Stepped Moorish Merlons
  const cw = w * 0.92;
  const cd = d * 0.86;
  const wallH = 4.25;
  const curtain = new THREE.Mesh(new THREE.BoxGeometry(cw, wallH, cd), ashlarMat);
  curtain.position.y = 1.15 + wallH * 0.5;
  curtain.castShadow = true;
  curtain.receiveShadow = true;
  g.add(curtain);

  // Decorative stone stringcourse molding around curtain wall
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.34, 0.28, cd + 0.34), trimMat);
  cornice.position.y = 1.15 + wallH + 0.04;
  cornice.castShadow = true;
  g.add(cornice);

  // Add stepped Andalusian merlons along all 4 walls
  const addMerlonRow = (count: number, span: number, fixedAxis: 'x' | 'z', fixedPos: number) => {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count - 0.5;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.44), trimMat);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.26, 4), trimMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.y = 0.42;
      m.add(cap);
      if (fixedAxis === 'z') {
        m.position.set(t * span, 1.15 + wallH + 0.44, fixedPos);
      } else {
        m.rotation.y = Math.PI / 2;
        m.position.set(fixedPos, 1.15 + wallH + 0.44, t * span);
      }
      m.castShadow = true;
      g.add(m);
    }
  };
  addMerlonRow(9, cw - 1.6, 'z', cd * 0.5);
  addMerlonRow(9, cw - 1.6, 'z', -cd * 0.5);
  addMerlonRow(7, cd - 1.6, 'x', cw * 0.5);
  addMerlonRow(7, cd - 1.6, 'x', -cw * 0.5);

  // 3. Monumental Corner Towers (tall, corbelled, arrow slits, crenellated crowns)
  const corners: [number, number, number][] = [
    [-cw * 0.48, -cd * 0.48, 7.1],
    [cw * 0.48, -cd * 0.48, 6.9],
    [-cw * 0.48, cd * 0.48, 6.4],
    [cw * 0.48, cd * 0.48, 6.4],
  ];
  for (const [tx, tz, th] of corners) {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0.9, tz);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.38, 1.4, 8), trimMat);
    base.position.y = 0.7;
    base.castShadow = true;
    tGroup.add(base);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.16, th, 8), ashlarMat);
    shaft.position.y = th * 0.5 + 0.9;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    tGroup.add(shaft);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.1, 0.42, 8), trimMat);
    collar.position.y = th + 0.95;
    tGroup.add(collar);

    const crownDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.34, 8), keepMat);
    crownDeck.position.y = th + 1.3;
    tGroup.add(crownDeck);

    // 8 turret merlons around each corner tower
    for (let m = 0; m < 8; m++) {
      const a = (m / 8) * Math.PI * 2;
      const mer = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.32), trimMat);
      mer.position.set(Math.cos(a) * 1.08, th + 1.66, Math.sin(a) * 1.08);
      mer.rotation.y = -a + Math.PI / 2;
      mer.castShadow = true;
      tGroup.add(mer);
    }

    // Recessed narrow defensive arrow slits
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2 + Math.PI / 4;
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.14), slitVoidMat);
      slit.position.set(Math.cos(a) * 1.06, th * 0.68 + 0.9, Math.sin(a) * 1.06);
      slit.rotation.y = -a + Math.PI / 2;
      tGroup.add(slit);
    }

    g.add(tGroup);
  }

  // 4. Towering Central Torre del Homenaje (Keep — ~10.8 units tall!)
  const keepW = 4.2;
  const keepD = 3.85;
  const keepH = 9.1;
  const keepGroup = new THREE.Group();
  keepGroup.position.set(0, 1.15, -0.35);

  const keepBody = new THREE.Mesh(new THREE.BoxGeometry(keepW, keepH, keepD), keepMat);
  keepBody.position.y = keepH * 0.5;
  keepBody.castShadow = true;
  keepBody.receiveShadow = true;
  keepGroup.add(keepBody);

  // Horizontal stringcourses dividing storeys
  for (const bandY of [4.2, 6.8, keepH - 0.15]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(keepW + 0.36, 0.28, keepD + 0.36), trimMat);
    band.position.y = bandY;
    band.castShadow = true;
    keepGroup.add(band);
  }

  // Corner buttress pilasters on the Keep
  for (const [bx, bz] of [
    [-keepW * 0.5, -keepD * 0.5],
    [keepW * 0.5, -keepD * 0.5],
    [-keepW * 0.5, keepD * 0.5],
    [keepW * 0.5, keepD * 0.5],
  ]) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.54, keepH + 0.1, 0.54), trimMat);
    pilaster.position.set(bx, keepH * 0.5, bz);
    pilaster.castShadow = true;
    keepGroup.add(pilaster);
  }

  // Twin Moorish arched ajimez mullioned windows on front/back faces
  for (const faceZ of [keepD * 0.5 + 0.04, -keepD * 0.5 - 0.04]) {
    for (const wx of [-0.95, 0.95]) {
      const archWin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.25, 0.14), slitVoidMat);
      archWin.position.set(wx, 6.1, faceZ);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.18, 0.18), trimMat);
      mullion.position.set(wx, 6.1, faceZ);
      const archCap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 12, 1, false, 0, Math.PI), trimMat);
      archCap.rotation.z = Math.PI / 2;
      archCap.rotation.y = Math.PI / 2;
      archCap.position.set(wx, 6.68, faceZ);
      keepGroup.add(archWin, mullion, archCap);
    }
  }

  // Keep rooftop battlements
  for (let i = -2; i <= 2; i++) {
    for (const fz of [-keepD * 0.5, keepD * 0.5]) {
      const mer = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.38), trimMat);
      mer.position.set(i * 0.85, keepH + 0.42, fz);
      mer.castShadow = true;
      keepGroup.add(mer);
    }
    for (const fx of [-keepW * 0.5, keepW * 0.5]) {
      if (Math.abs(i) > 1) continue;
      const mer = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.72, 0.5), trimMat);
      mer.position.set(fx, keepH + 0.42, i * 1.1);
      mer.castShadow = true;
      keepGroup.add(mer);
    }
  }

  // Tall Heraldic Mast & Crimson Andalusian Banner atop Keep
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8), darkIronMat);
  mast.position.set(0, keepH + 1.85, 0);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), goldMat);
  finial.position.set(0, keepH + 3.7, 0);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.95), bannerMat);
  banner.position.set(1.05, keepH + 3.15, 0);
  keepGroup.add(mast, finial, banner);

  g.add(keepGroup);

  // 5. Recessed Horseshoe Main Gatehouse + Wrought-Iron Portcullis
  const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(2.75, 3.1, 0.95), trimMat);
  gateFrame.position.set(0, 2.55, cd * 0.5 + 0.12);
  gateFrame.castShadow = true;
  const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(1.78, 2.38, 0.35), darkDoorMat);
  gateDoor.position.set(0, 2.25, cd * 0.5 + 0.44);
  const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.38, 16, 1, false, 0, Math.PI), darkDoorMat);
  archTop.rotation.x = Math.PI / 2;
  archTop.position.set(0, 3.42, cd * 0.5 + 0.44);
  // Portcullis vertical iron bars
  for (let b = -3; b <= 3; b++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), darkIronMat);
    bar.position.set(b * 0.24, 2.32, cd * 0.5 + 0.64);
    g.add(bar);
  }
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 1.4), trimMat);
  threshold.position.set(0, 1.0, cd * 0.5 + 0.65);
  g.add(gateFrame, gateDoor, archTop, threshold);

  return g;
}

// ---------------------------------------------------------------------------
// Hyper-Realistic Pueblo Blanco Andalusian House Builder
// ---------------------------------------------------------------------------
function makePitchedHipRoofGeo(w: number, d: number, height: number, overhang: number): THREE.BufferGeometry {
  const hw = w * 0.5 + overhang;
  const hd = d * 0.5 + overhang;
  const ridgeHalf = Math.max(0.15, Math.abs(hw - hd) * 0.85);
  const rx = hw >= hd ? ridgeHalf : 0;
  const rz = hd > hw ? ridgeHalf : 0;

  const verts = new Float32Array([
    // Front slope (+Z)
    -hw, 0, hd,  hw, 0, hd,  rx, height, rz,
    -hw, 0, hd,  rx, height, rz, -rx, height, -rz,
    // Back slope (-Z)
     hw, 0, -hd, -hw, 0, -hd, -rx, height, -rz,
     hw, 0, -hd, -rx, height, -rz,  rx, height, rz,
    // Right hip (+X)
     hw, 0, hd,  hw, 0, -hd,  rx, height, rz,
    // Left hip (-X)
    -hw, 0, -hd, -hw, 0, hd, -rx, height, -rz,
  ]);
  const uvs = new Float32Array([
    0, 0,  1, 0,  0.8, 1,
    0, 0,  0.8, 1,  0.2, 1,
    0, 0,  1, 0,  0.8, 1,
    0, 0,  0.8, 1,  0.2, 1,
    0, 0,  1, 0,  0.5, 1,
    0, 0,  1, 0,  0.5, 1,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

export function createHyperRealHouseGroup(opts: {
  w: number;
  d: number;
  wallH: number;
  roofColor: string;
  wallColor: string;
  isBlancaazul?: boolean;
  stuccoMap: THREE.Texture;
  stuccoBump: THREE.Texture;
  terracottaMap: THREE.Texture;
  terracottaBump: THREE.Texture;
  stoneMap: THREE.Texture;
  maxAnisotropy: number;
}): THREE.Group {
  const { w, d, wallH, roofColor, wallColor, isBlancaazul, stuccoMap, stuccoBump, terracottaMap, terracottaBump, stoneMap, maxAnisotropy } = opts;
  const rt = getRealismTextures(maxAnisotropy);
  const g = new THREE.Group();

  // 1. Dressed stone zócalo / base plinth grounded flush
  const plinthMat = new THREE.MeshStandardMaterial({
    color: isBlancaazul ? 0xcad6df : 0xa39786,
    map: stoneMap,
    bumpMap: rt.rockBump,
    bumpScale: 0.14,
    roughness: 0.9,
  });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.56, d + 0.24), plinthMat);
  plinth.position.y = 0.28;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  g.add(plinth);

  // 2. Limewashed Pueblo Blanco Main Volume
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    map: stuccoMap,
    bumpMap: stuccoBump,
    bumpScale: 0.12,
    roughness: 0.88,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
  body.position.y = 0.3 + wallH * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Stone/blue trim cornice fascia directly under roof eaves
  const trimMat = new THREE.MeshStandardMaterial({
    color: isBlancaazul ? 0x1d6fa5 : 0xdfd5c3,
    roughness: 0.8,
  });
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.18, d + 0.22), trimMat);
  fascia.position.y = 0.3 + wallH;
  g.add(fascia);

  // 3. Real Hipped Barrel-Tile Terracotta Roof with generous overhanging eaves
  const roofH = Math.min(1.85, Math.max(1.05, Math.min(w, d) * 0.36));
  const roofGeo = makePitchedHipRoofGeo(w, d, roofH, 0.42);
  // Soften bright cartoon yellow roofs into authentic weathered Andalusian ochre-clay tiles
  const normalizedRoofColor =
    roofColor.toLowerCase() === '#b88414' || roofColor.toLowerCase() === '#eab308'
      ? '#B46233'
      : roofColor;
  const roofMat = new THREE.MeshStandardMaterial({
    color: normalizedRoofColor,
    map: terracottaMap,
    bumpMap: terracottaBump,
    bumpScale: 0.32,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 0.3 + wallH + 0.04;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Terracotta ridge cap cylinder along peak
  const ridgeLen = Math.max(0.32, Math.abs(w - d) * 0.85);
  const ridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, ridgeLen + 0.2, 8),
    roofMat,
  );
  if (w >= d) ridge.rotation.z = Math.PI / 2;
  else ridge.rotation.x = Math.PI / 2;
  ridge.position.y = 0.3 + wallH + roofH + 0.02;
  g.add(ridge);

  // Stucco Chimney with terracotta flue cap
  const chH = roofH * 0.82 + 0.6;
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.46, chH, 0.46), wallMat);
  chim.position.set(-w * 0.28, 0.3 + wallH + chH * 0.48, -d * 0.22);
  chim.castShadow = true;
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.58), roofMat);
  chimCap.position.set(-w * 0.28, 0.3 + wallH + chH - 0.02, -d * 0.22);
  g.add(chim, chimCap);

  // 4. Recessed Heavy Oak Doorway + Stone Frame + Entry Step
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x452d1b, roughness: 0.82 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, metalness: 0.82, roughness: 0.35 });
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.48, 0.16), plinthMat);
  doorFrame.position.set(0, 0.94, d * 0.5 + 0.03);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.28, 0.12), woodMat);
  doorPanel.position.set(0, 0.9, d * 0.5 + 0.08);
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.2, 0.42), plinthMat);
  step.position.set(0, 0.28, d * 0.5 + 0.18);
  g.add(doorFrame, doorPanel, step);

  // 5. Realistic Dark-Glass Windows + Wood Shutters + Wrought-Iron Rejas + Flowerbox
  const glassMat = new THREE.MeshPhysicalMaterial({
    name: 'alcala_house_window',
    map: rt.windowGlassTex,
    roughness: 0.12,
    metalness: 0.2,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });
  const shutterMat = new THREE.MeshStandardMaterial({
    color: isBlancaazul ? 0x1d4e89 : 0x2f4d36,
    roughness: 0.78,
  });
  const geraniumMat = new THREE.MeshStandardMaterial({ color: 0xc22b2b, roughness: 0.86 });
  const potGreenMat = new THREE.MeshStandardMaterial({ color: 0x385e2a, roughness: 0.88 });

  const winPositions = [
    [-w * 0.28, wallH * 0.58 + 0.32, d * 0.5 + 0.04],
    [w * 0.28, wallH * 0.58 + 0.32, d * 0.5 + 0.04],
  ];
  for (const [wx, wy, wz] of winPositions) {
    const winMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.86, 0.08), glassMat);
    winMesh.position.set(wx, wy, wz);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 0.24), plinthMat);
    sill.position.set(wx, wy - 0.44, wz + 0.06);
    const shutL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.06), shutterMat);
    shutL.position.set(wx - 0.5, wy, wz + 0.02);
    const shutR = shutL.clone();
    shutR.position.x = wx + 0.5;
    // Wrought-iron window grille bars (reja)
    for (let r = -1; r <= 1; r++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.82, 5), ironMat);
      bar.position.set(wx + r * 0.24, wy, wz + 0.11);
      g.add(bar);
    }
    // Terracotta flowerbox with red Andalusian geraniums
    const foliage = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.18), potGreenMat);
    foliage.position.set(wx, wy - 0.34, wz + 0.14);
    for (const fx of [-0.2, 0, 0.2]) {
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), geraniumMat);
      bloom.position.set(wx + fx, wy - 0.25, wz + 0.16);
      g.add(bloom);
    }
    g.add(winMesh, sill, shutL, shutR, foliage);
  }

  // Rear & side windows so houses look authentic from EVERY camera angle (never blank white walls!)
  const backWinY = wallH * 0.58 + 0.32;
  for (const bx of [-w * 0.24, w * 0.24]) {
    const bWin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.08), glassMat);
    bWin.position.set(bx, backWinY, -d * 0.5 - 0.03);
    const bSill = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.2), plinthMat);
    bSill.position.set(bx, backWinY - 0.4, -d * 0.5 - 0.07);
    g.add(bWin, bSill);
  }
  if (d >= 2.2) {
    for (const side of [-1, 1]) {
      const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.68), glassMat);
      sWin.position.set(side * (w * 0.5 + 0.03), backWinY, 0);
      const sSill = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.84), plinthMat);
      sSill.position.set(side * (w * 0.5 + 0.07), backWinY - 0.38, 0);
      g.add(sWin, sSill);
    }
  }

  return g;
}

// ---------------------------------------------------------------------------
// Hyper-Realistic Sculpted Andalusian Azulejo Fountain
// ---------------------------------------------------------------------------
export function createHyperRealFountainGroup(
  waterTex: THREE.Texture,
  waterBump: THREE.Texture,
  maxAnisotropy: number,
  radiusScale = 1.0,
): { group: THREE.Group; waterRing: THREE.Mesh; animate: (elapsed: number) => void } {
  const group = new THREE.Group();
  group.scale.setScalar(radiusScale);
  const rt = getRealismTextures(maxAnisotropy);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd9d2c5,
    map: rt.rockAlbedo,
    bumpMap: rt.rockBump,
    bumpScale: 0.12,
    roughness: 0.72,
    metalness: 0.04,
  });
  const tileMat = new THREE.MeshPhysicalMaterial({
    map: rt.azulejoAlbedo,
    roughness: 0.24,
    metalness: 0.06,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x6b5638,
    metalness: 0.82,
    roughness: 0.34,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x168bb8,
    map: waterTex,
    bumpMap: waterBump,
    bumpScale: 0.08,
    roughness: 0.05,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.86,
  });

  // 1. Octagonal Stepped Stone Base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.38, 0.22, 8), stoneMat);
  base.position.y = 0.11;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  // 2. Sculpted Lathe Basin with rolled stone lip & inner recessed pool cavity
  const basinProfile = [
    new THREE.Vector2(0.0, 0.18),
    new THREE.Vector2(1.48, 0.18),
    new THREE.Vector2(1.56, 0.62),
    new THREE.Vector2(1.66, 0.68),
    new THREE.Vector2(1.88, 0.68),
    new THREE.Vector2(1.94, 0.56),
    new THREE.Vector2(1.84, 0.44),
    new THREE.Vector2(1.9, 0.22),
    new THREE.Vector2(0.0, 0.22),
  ];
  const basin = new THREE.Mesh(new THREE.LatheGeometry(basinProfile, 8), stoneMat);
  basin.castShadow = true;
  basin.receiveShadow = true;
  group.add(basin);

  // Azulejo ceramic tiled inner floor & side inlay ring
  const azBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.89, 1.89, 0.28, 8, 1, true),
    tileMat,
  );
  azBand.position.y = 0.36;
  group.add(azBand);

  const poolFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(1.46, 1.46, 0.06, 8),
    new THREE.MeshStandardMaterial({ color: 0x0c4a6e, map: rt.azulejoAlbedo, roughness: 0.35 }),
  );
  poolFloor.position.y = 0.26;
  group.add(poolFloor);

  // 3. Reflective Pool Water Surface
  const waterSurface = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.06, 24), waterMat);
  waterSurface.position.y = 0.56;
  group.add(waterSurface);

  // 4. Sculpted Multi-Tiered Fluted Pedestal + Scalloped Chalice Bowls
  const pedProfile = [
    new THREE.Vector2(0.0, 0.24),
    new THREE.Vector2(0.5, 0.24),
    new THREE.Vector2(0.38, 0.44),
    new THREE.Vector2(0.26, 0.92),
    new THREE.Vector2(0.32, 1.12),
    new THREE.Vector2(0.18, 1.24),
    new THREE.Vector2(0.92, 1.32),
    new THREE.Vector2(0.96, 1.44),
    new THREE.Vector2(0.84, 1.44),
    new THREE.Vector2(0.24, 1.32),
    new THREE.Vector2(0.19, 1.92),
    new THREE.Vector2(0.48, 2.02),
    new THREE.Vector2(0.5, 2.12),
    new THREE.Vector2(0.08, 2.04),
    new THREE.Vector2(0.0, 2.3),
  ];
  const pedestal = new THREE.Mesh(new THREE.LatheGeometry(pedProfile, 18), stoneMat);
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  // Upper bowl water sheen
  const topWater = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.04, 18), waterMat);
  topWater.position.y = 1.4;
  group.add(topWater);

  // Bronze finial nozzle & 4 parabolic arcing water jets!
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.22, 10), bronzeMat);
  nozzle.position.y = 2.36;
  group.add(nozzle);

  const jetMat = new THREE.MeshBasicMaterial({
    color: 0xe6f8ff,
    map: rt.waterJetTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    // Bronze lion-head waterspout boss
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.18, 8), bronzeMat);
    spout.rotation.z = Math.PI / 2;
    spout.rotation.y = -a;
    spout.position.set(dx * 0.28, 1.85, dz * 0.28);
    group.add(spout);

    const arc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dx * 0.34, 1.85, dz * 0.34),
      new THREE.Vector3(dx * 0.68, 1.98, dz * 0.68),
      new THREE.Vector3(dx * 1.05, 1.42, dz * 1.05),
      new THREE.Vector3(dx * 1.24, 0.56, dz * 1.24),
    ]);
    const jet = new THREE.Mesh(new THREE.TubeGeometry(arc, 14, 0.036, 6, false), jetMat);
    group.add(jet);
  }

  // Central crown spray plume
  const plumeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.42, 0),
    new THREE.Vector3(0.04, 2.85, 0.02),
    new THREE.Vector3(-0.02, 2.98, -0.02),
  ]);
  const plume = new THREE.Mesh(new THREE.TubeGeometry(plumeCurve, 10, 0.05, 6, false), jetMat);
  group.add(plume);

  // Concentric animated ripple ring on pool surface
  const waterRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  waterRing.rotation.x = -Math.PI / 2;
  waterRing.position.y = 0.6;
  group.add(waterRing);

  return {
    group,
    waterRing,
    animate: (elapsed: number) => {
      rt.waterJetTex.offset.y = -elapsed * 1.9;
      waterBump.offset.x = elapsed * 0.06;
      waterBump.offset.y = elapsed * 0.04;
      const p = (elapsed * 0.65) % 1;
      waterRing.scale.setScalar(0.55 + p * 1.55);
      (waterRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.5;
    },
  };
}

// ---------------------------------------------------------------------------
// Hyper-Realistic Ancient Carved Stone Portal ("Mundo Saltarín")
// ---------------------------------------------------------------------------
export function createHyperRealPortalGroup(
  maxAnisotropy: number,
  labelSprite: THREE.Sprite,
): {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  coin: THREE.Mesh;
  glowRing: THREE.Mesh;
  animate: (elapsed: number) => void;
} {
  const group = new THREE.Group();
  const rt = getRealismTextures(maxAnisotropy);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xa39a8a,
    map: rt.ashlarAlbedo,
    bumpMap: rt.ashlarBump,
    bumpScale: 0.24,
    roughness: 0.9,
  });
  const mossRockMat = new THREE.MeshStandardMaterial({
    color: 0x6f7560,
    map: rt.rockAlbedo,
    bumpMap: rt.rockBump,
    bumpScale: 0.26,
    roughness: 0.94,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x8a6d38,
    metalness: 0.85,
    roughness: 0.28,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a834,
    emissive: 0x6b4306,
    emissiveIntensity: 0.35,
    metalness: 0.92,
    roughness: 0.18,
  });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xffaa3b });

  // 1. Natural Rocky Mound & Stepped Flagstone Terrace (no flat green cartoon disc!)
  const mound = new THREE.Mesh(
    getStratifiedRockGeometry(2, 'flat'),
    mossRockMat,
  );
  mound.scale.set(5.4, 0.9, 4.6);
  mound.position.y = 0.08;
  mound.receiveShadow = true;
  group.add(mound);

  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8 - s * 0.65, 4.05 - s * 0.65, 0.22, 10),
      stoneMat,
    );
    step.position.y = 0.18 + s * 0.18;
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  // 2. Monumental Carved Limestone Archway composed of individual voussoir blocks
  const archR = 2.45;
  const archCenterY = 2.45;
  for (const side of [-1, 1]) {
    // Pillar base & shaft
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 1.18), stoneMat);
    pBase.position.set(side * archR, 0.85, 0);
    pBase.castShadow = true;
    const pShaft = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.25, 0.96), stoneMat);
    pShaft.position.set(side * archR, 2.05, 0);
    pShaft.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.36, 1.24), stoneMat);
    cap.position.set(side * archR, 3.22, 0);
    cap.castShadow = true;
    group.add(pBase, pShaft, cap);

    // Flanking carved stone rune monoliths (subtle homage to jump blocks, hyper-real stone!)
    const mono = new THREE.Mesh(getStratifiedRockGeometry(side < 0 ? 1 : 3, 'crag'), stoneMat);
    mono.scale.set(0.75, 1.15, 0.65);
    mono.position.set(side * 4.3, 1.1, 0.35);
    mono.castShadow = true;
    const sigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), goldMat);
    sigil.position.set(side * 4.3, 2.15, 0.55);
    group.add(mono, sigil);

    // Wrought-iron Torch Braziers lighting the archway threshold
    const bStand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.15, 8), bronzeMat);
    bStand.position.set(side * 3.35, 1.05, 1.65);
    const bBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.16, 0.26, 8), bronzeMat);
    bBowl.position.set(side * 3.35, 1.72, 1.65);
    const bFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), emberMat);
    bFlame.position.set(side * 3.35, 1.98, 1.65);
    group.add(bStand, bBowl, bFlame);
  }

  // Semicircular Keystone Archway Voussoirs
  const blockCount = 11;
  for (let i = 0; i < blockCount; i++) {
    const t = i / (blockCount - 1);
    const ang = t * Math.PI;
    const isKeystone = i === 5;
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(isKeystone ? 0.92 : 0.72, isKeystone ? 1.08 : 0.84, 1.02),
      stoneMat,
    );
    b.position.set(
      Math.cos(ang) * archR,
      archCenterY + Math.sin(ang) * (archR * 0.96) + 0.78,
      0,
    );
    b.rotation.z = ang - Math.PI / 2;
    b.castShadow = true;
    group.add(b);
  }

  // 3. Animated Shimmering Emerald-Cyan Portal Vortex Shader Mirror
  const vortexUniforms = { uTime: { value: 0 } };
  const vortexMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: vortexUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float swirl = sin(r * 18.0 - uTime * 3.8 + ang * 3.0) * 0.5 + 0.5;
        float pulse = sin(r * 9.0 - uTime * 2.2) * 0.5 + 0.5;
        vec3 inner = vec3(0.18, 0.92, 0.88);
        vec3 mid = vec3(0.05, 0.52, 0.62);
        vec3 rim = vec3(0.88, 0.76, 0.34);
        vec3 col = mix(inner, mid, smoothstep(0.0, 0.72, r));
        col += vec3(0.28, 0.95, 0.82) * swirl * 0.32 * (1.0 - r);
        col = mix(col, rim, smoothstep(0.76, 0.96, r) * (0.45 + 0.35 * pulse));
        float alpha = smoothstep(1.0, 0.82, r) * (0.68 + 0.22 * swirl);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const vortex = new THREE.Mesh(new THREE.CircleGeometry(2.12, 32), vortexMat);
  vortex.position.set(0, 2.9, 0);
  vortex.scale.set(0.95, 1.18, 1);
  group.add(vortex);

  // Embossed Rotating Antique Gold Medallion floating above the keystone
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.16, 24), goldMat);
  coin.rotation.x = Math.PI / 2;
  coin.position.set(0, 6.75, 0);
  coin.castShadow = true;
  group.add(coin);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 2.75, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38d9a9,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.64;
  group.add(glowRing);

  labelSprite.position.set(0, 8.2, 0);
  group.add(labelSprite);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(4.8, 4.8, 7.2, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 3.2;
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'platformer' };
  group.add(hitProxy);

  return {
    group,
    hitProxy,
    coin,
    glowRing,
    animate: (elapsed: number) => {
      vortexUniforms.uTime.value = elapsed;
    },
  };
}

// ---------------------------------------------------------------------------
// Hyper-Realistic Chests — 3 Distinct Historic Museum Designs
//   1. Daily  (!isClan && !isHourly): Medieval Ironbound Oak Treasure Chest
//   2. Hourly (!isClan && isHourly):  Age of Sail Brass-Riveted Sea Chest
//   3. Clan   (isClan):               Renaissance Gilded Royal Coffer
// ---------------------------------------------------------------------------
interface ChestTextureBundle {
  oakAlbedo: THREE.CanvasTexture;
  oakBump: THREE.CanvasTexture;
  mahoganyAlbedo: THREE.CanvasTexture;
  mahoganyBump: THREE.CanvasTexture;
  ebonyAlbedo: THREE.CanvasTexture;
  velvetAlbedo: THREE.CanvasTexture;
  velvetBump: THREE.CanvasTexture;
  compassDial: THREE.CanvasTexture;
  ropeAlbedo: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
  haloAmber: THREE.CanvasTexture;
  haloTeal: THREE.CanvasTexture;
  haloPurple: THREE.CanvasTexture;
}

let cachedChestTex: ChestTextureBundle | null = null;

function makeChestHaloTex(hex: string, maxAnisotropy: number): THREE.CanvasTexture {
  return makeTex(
    128,
    128,
    (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.16, w * 0.5, h * 0.5, w * 0.5);
      grad.addColorStop(0, 'rgba(255,255,255,0.0)');
      grad.addColorStop(0.46, hex + '80');
      grad.addColorStop(0.72, hex + '2E');
      grad.addColorStop(1, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );
}

function getChestTextures(maxAnisotropy: number): ChestTextureBundle {
  if (cachedChestTex) return cachedChestTex;

  // 1. Weathered Medieval Heartwood Oak Planks (horizontal seams, knots, iron-stain patina)
  const oakAlbedo = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(7101);
      ctx.fillStyle = '#5C3A21';
      ctx.fillRect(0, 0, w, h);
      const planks = 4;
      const ph = h / planks;
      for (let p = 0; p < planks; p++) {
        const y0 = p * ph;
        const tone = Math.floor((rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${94 + tone}, ${59 + Math.floor(tone * 0.65)}, ${33 + Math.floor(tone * 0.4)})`;
        ctx.fillRect(0, y0, w, ph);
        // Fine fibrous oak grain lines
        for (let i = 0; i < 42; i++) {
          const ly = y0 + rand() * ph;
          ctx.strokeStyle = rand() > 0.45 ? 'rgba(42, 23, 11, 0.32)' : 'rgba(138, 92, 52, 0.22)';
          ctx.lineWidth = 0.8 + rand() * 1.4;
          ctx.beginPath();
          ctx.moveTo(0, ly);
          for (let x = 0; x <= w; x += 32) {
            ctx.lineTo(x, ly + Math.sin(x * 0.03 + p * 2.1 + i) * 2.2);
          }
          ctx.stroke();
        }
        // Occasional dark wood knot
        if (rand() > 0.35) {
          const kx = 28 + rand() * (w - 56);
          const ky = y0 + 12 + rand() * (ph - 24);
          const kg = ctx.createRadialGradient(kx, ky, 1, kx, ky, 10);
          kg.addColorStop(0, 'rgba(32, 16, 8, 0.72)');
          kg.addColorStop(0.6, 'rgba(54, 30, 14, 0.32)');
          kg.addColorStop(1, 'rgba(54, 30, 14, 0)');
          ctx.fillStyle = kg;
          ctx.beginPath();
          ctx.ellipse(kx, ky, 12, 6, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
        // Top highlight & bottom bevel seam
        ctx.fillStyle = 'rgba(175, 128, 78, 0.16)';
        ctx.fillRect(0, y0 + 2, w, 2);
        ctx.fillStyle = 'rgba(20, 10, 4, 0.72)';
        ctx.fillRect(0, y0, w, 3);
      }
      // Subtle iron-stain weathering near edges
      const edgeL = ctx.createLinearGradient(0, 0, 26, 0);
      edgeL.addColorStop(0, 'rgba(20, 16, 14, 0.42)');
      edgeL.addColorStop(1, 'rgba(20, 16, 14, 0)');
      ctx.fillStyle = edgeL;
      ctx.fillRect(0, 0, 26, h);
      const edgeR = ctx.createLinearGradient(w, 0, w - 26, 0);
      edgeR.addColorStop(0, 'rgba(20, 16, 14, 0.42)');
      edgeR.addColorStop(1, 'rgba(20, 16, 14, 0)');
      ctx.fillStyle = edgeR;
      ctx.fillRect(w - 26, 0, 26, h);
    },
    { anisotropy: maxAnisotropy },
  );

  const oakBump = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(7102);
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, w, h);
      const ph = h / 4;
      for (let p = 0; p < 4; p++) {
        const y0 = p * ph;
        for (let i = 0; i < 55; i++) {
          const ly = y0 + rand() * ph;
          ctx.strokeStyle = rand() > 0.5 ? '#a8a8a8' : '#585858';
          ctx.lineWidth = 1 + rand() * 1.4;
          ctx.beginPath();
          ctx.moveTo(0, ly);
          ctx.lineTo(w, ly + (rand() - 0.5) * 4);
          ctx.stroke();
        }
        ctx.fillStyle = '#181818';
        ctx.fillRect(0, y0, w, 4);
        ctx.fillStyle = '#b4b4b4';
        ctx.fillRect(0, y0 + 4, w, 2);
      }
    },
    { anisotropy: maxAnisotropy, isLinear: true },
  );

  // 2. Varnished Maritime Mahogany / Camphorwood (Age of Sail Sea Chest)
  const mahoganyAlbedo = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(7201);
      ctx.fillStyle = '#6E321E';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 120; i++) {
        const y = rand() * h;
        ctx.strokeStyle = rand() > 0.45 ? 'rgba(54, 18, 10, 0.34)' : 'rgba(156, 86, 48, 0.24)';
        ctx.lineWidth = 1 + rand() * 2.2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 24) {
          ctx.lineTo(x, y + Math.sin(x * 0.025 + i * 0.7) * 2.8);
        }
        ctx.stroke();
      }
      // Subtle varnished panel bevels
      ctx.strokeStyle = 'rgba(28, 10, 5, 0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      // Warm satin sheen stripe across center
      const sheen = ctx.createLinearGradient(0, 0, 0, h);
      sheen.addColorStop(0, 'rgba(255, 210, 165, 0.08)');
      sheen.addColorStop(0.5, 'rgba(255, 210, 165, 0.0)');
      sheen.addColorStop(1, 'rgba(15, 6, 3, 0.18)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);
    },
    { anisotropy: maxAnisotropy },
  );

  const mahoganyBump = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(7202);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 95; i++) {
        const y = rand() * h;
        ctx.strokeStyle = rand() > 0.5 ? '#969696' : '#666666';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + (rand() - 0.5) * 2);
        ctx.stroke();
      }
    },
    { anisotropy: maxAnisotropy, isLinear: true },
  );

  // 3. Royal Ebony & Gold Marquetry Veneer (Renaissance Coffer)
  const ebonyAlbedo = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(7301);
      ctx.fillStyle = '#1E1420';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 80; i++) {
        const y = rand() * h;
        ctx.strokeStyle = rand() > 0.5 ? 'rgba(66, 38, 62, 0.25)' : 'rgba(10, 6, 12, 0.4)';
        ctx.lineWidth = 1 + rand() * 1.6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + (rand() - 0.5) * 3);
        ctx.stroke();
      }
      // Fine inlaid gold marquetry pinstripe border
      ctx.strokeStyle = 'rgba(232, 188, 84, 0.58)';
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = 'rgba(232, 188, 84, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(22, 22, w - 44, h - 44);
    },
    { anisotropy: maxAnisotropy },
  );

  // 4. Imperial Tufted Crimson-Violet Velvet (Royal Coffer panels)
  const velvetAlbedo = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(7302);
      ctx.fillStyle = '#531340';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 800; i++) {
        const x = rand() * w;
        const y = rand() * h;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(148, 56, 126, 0.16)' : 'rgba(28, 6, 22, 0.22)';
        ctx.fillRect(x, y, 3, 3);
      }
      // Diamond quilted tufting lines
      ctx.strokeStyle = 'rgba(24, 4, 18, 0.55)';
      ctx.lineWidth = 2.5;
      const step = 64;
      for (let i = -h; i < w + h; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, h);
        ctx.lineTo(i + h, 0);
        ctx.stroke();
      }
      // Tiny gold tuft studs at intersections
      ctx.fillStyle = '#E5B84B';
      for (let y = 0; y <= h; y += step) {
        for (let x = 0; x <= w; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    { anisotropy: maxAnisotropy },
  );

  const velvetBump = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#a0a0a0';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#303030';
      ctx.lineWidth = 4;
      const step = 64;
      for (let i = -h; i < w + h; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, h);
        ctx.lineTo(i + h, 0);
        ctx.stroke();
      }
    },
    { anisotropy: maxAnisotropy, isLinear: true },
  );

  // 5. Maritime Chronometer / Compass Dial (1h Sea Chest front medallion)
  const compassDial = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = w * 0.46;
      const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
      bg.addColorStop(0, '#0F4C5C');
      bg.addColorStop(0.75, '#0A2533');
      bg.addColorStop(1, '#06131C');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Double gold chapter ring
      ctx.strokeStyle = '#E5BE67';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 20, 0, Math.PI * 2);
      ctx.stroke();

      // 12 hour ticks
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const inner = i % 3 === 0 ? r - 30 : r - 22;
        ctx.strokeStyle = i % 3 === 0 ? '#5EEAD4' : '#F3D486';
        ctx.lineWidth = i % 3 === 0 ? 4.5 : 2.2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
        ctx.stroke();
      }

      // 8-point nautical compass star
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const len = i % 2 === 0 ? r * 0.6 : r * 0.36;
        ctx.fillStyle = i === 0 ? '#5EEAD4' : i % 2 === 0 ? '#E8C56E' : '#94A3B8';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.lineTo(cx + Math.cos(a + 0.25) * 16, cy + Math.sin(a + 0.25) * 16);
        ctx.lineTo(cx, cy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = i === 0 ? '#14B8A6' : i % 2 === 0 ? '#9E7B2E' : '#475569';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.lineTo(cx + Math.cos(a - 0.25) * 16, cy + Math.sin(a - 0.25) * 16);
        ctx.lineTo(cx, cy);
        ctx.closePath();
        ctx.fill();
      }

      // Glowing center cabochon pin
      ctx.fillStyle = '#99F6E4';
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fill();
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  // 6. Twisted Hemp Rope texture (Sea Chest becket handles)
  const ropeAlbedo = makeTex(
    128,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#A6885E';
      ctx.fillRect(0, 0, w, h);
      for (let x = -h; x < w + h; x += 16) {
        ctx.fillStyle = '#C7AA7D';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 8, 0);
        ctx.lineTo(x + h + 8, h);
        ctx.lineTo(x + h, h);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#5C462A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h, h);
        ctx.stroke();
      }
    },
    { anisotropy: maxAnisotropy, repeatX: 4, repeatY: 1 },
  );

  const shadowDisc = makeTex(
    128,
    128,
    (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.48);
      grad.addColorStop(0, 'rgba(10, 12, 10, 0.58)');
      grad.addColorStop(0.55, 'rgba(12, 14, 12, 0.24)');
      grad.addColorStop(1, 'rgba(12, 14, 12, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  cachedChestTex = {
    oakAlbedo,
    oakBump,
    mahoganyAlbedo,
    mahoganyBump,
    ebonyAlbedo,
    velvetAlbedo,
    velvetBump,
    compassDial,
    ropeAlbedo,
    shadowDisc,
    haloAmber: makeChestHaloTex('#f59e0b', maxAnisotropy),
    haloTeal: makeChestHaloTex('#2dd4bf', maxAnisotropy),
    haloPurple: makeChestHaloTex('#a855f7', maxAnisotropy),
  };
  return cachedChestTex;
}

// Type 1: Medieval Ironbound Oak Treasure Chest (Cofre Diario)
function buildMedievalOakChest(bodyGroup: THREE.Group, ct: ChestTextureBundle, s: number) {
  const oakMat = new THREE.MeshStandardMaterial({
    color: 0xd8c3a5,
    map: ct.oakAlbedo,
    bumpMap: ct.oakBump,
    bumpScale: 0.12,
    roughness: 0.84,
    metalness: 0.02,
  });
  const oakDarkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c24,
    map: ct.oakAlbedo,
    bumpMap: ct.oakBump,
    bumpScale: 0.1,
    roughness: 0.9,
    metalness: 0.02,
  });
  const wroughtIronMat = new THREE.MeshStandardMaterial({
    color: 0x2c3036,
    metalness: 0.82,
    roughness: 0.48,
  });
  const agedIronRustMat = new THREE.MeshStandardMaterial({
    color: 0x543c2c,
    metalness: 0.65,
    roughness: 0.62,
  });
  const agedBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc99c3e,
    metalness: 0.9,
    roughness: 0.28,
  });
  const amberStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.7,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  // Heavy wooden sled runners raising chest above damp stone
  for (const rx of [-0.66, 0.66]) {
    const sled = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.12 * s, 1.24 * s), oakDarkMat);
    sled.position.set(rx * s, 0.06 * s, 0);
    sled.castShadow = true;
    sled.receiveShadow = true;
    bodyGroup.add(sled);
    for (const sz of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.2 * s, 0.1 * s, 0.08 * s), wroughtIronMat);
      cap.position.set(rx * s, 0.05 * s, sz * 0.61 * s);
      bodyGroup.add(cap);
    }
  }

  // Thick riven-oak plank tub
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.7 * s, 0.78 * s, 1.08 * s), oakMat);
  tub.position.y = 0.51 * s;
  tub.castShadow = true;
  tub.receiveShadow = true;
  bodyGroup.add(tub);

  // Recessed side oak border moldings
  for (const sx of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05 * s, 0.72 * s, 0.96 * s), oakDarkMat);
    frame.position.set(sx * 0.86 * s, 0.51 * s, 0);
    bodyGroup.add(frame);
  }

  // Heavy forged iron rim collar
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.8 * s, 0.09 * s, 1.18 * s), wroughtIronMat);
  rim.position.y = 0.9 * s;
  rim.castShadow = true;
  bodyGroup.add(rim);

  // Classic barrel-vaulted oak lid with individual horizontal stave ribs & arched end-caps
  const lidR = 0.55 * s;
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(lidR, lidR, 1.74 * s, 18, 1, false, 0, Math.PI),
    oakMat,
  );
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 0.92 * s;
  lid.castShadow = true;
  bodyGroup.add(lid);

  const endCapMat = oakDarkMat.clone();
  endCapMat.side = THREE.DoubleSide;
  const endCapGeo = new THREE.CircleGeometry(lidR, 18, 0, Math.PI);
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(endCapGeo, endCapMat);
    cap.rotation.y = sx * (Math.PI / 2);
    cap.position.set(sx * 0.872 * s, 0.92 * s, 0);
    bodyGroup.add(cap);
  }

  // 3 wide forged wrought-iron skeletal strap bands + pyramid-headed iron nails
  const nailGeo = new THREE.ConeGeometry(0.036 * s, 0.042 * s, 4);
  for (const bx of [-0.68, 0, 0.68]) {
    const isOuter = Math.abs(bx) > 0.3;
    const strapW = (isOuter ? 0.14 : 0.11) * s;
    const archStrap = new THREE.Mesh(
      new THREE.TorusGeometry(lidR + 0.014 * s, strapW * 0.34, 6, 18, Math.PI),
      isOuter ? wroughtIronMat : agedIronRustMat,
    );
    archStrap.rotation.y = Math.PI / 2;
    archStrap.position.set(bx * s, 0.92 * s, 0);
    bodyGroup.add(archStrap);

    for (const sz of [-1, 1]) {
      const vStrap = new THREE.Mesh(new THREE.BoxGeometry(strapW, 0.82 * s, 0.045 * s), wroughtIronMat);
      vStrap.position.set(bx * s, 0.51 * s, sz * 0.555 * s);
      bodyGroup.add(vStrap);
      for (const ry of [0.22, 0.51, 0.78]) {
        const nail = new THREE.Mesh(nailGeo, agedBrassMat);
        nail.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
        nail.rotation.y = Math.PI / 4;
        nail.position.set(bx * s, ry * s, sz * 0.585 * s);
        bodyGroup.add(nail);
      }
    }
    // Arch crest nails
    for (const ang of [0.42, Math.PI * 0.5, Math.PI - 0.42]) {
      const n = new THREE.Mesh(nailGeo, agedBrassMat);
      n.position.set(
        bx * s,
        0.92 * s + Math.sin(ang) * (lidR + 0.045 * s),
        Math.cos(ang) * (lidR + 0.045 * s),
      );
      bodyGroup.add(n);
    }
  }

  // Brutalist medieval diagonal X-braces inside left & right front/back bays
  for (const bx of [-0.34, 0.34]) {
    for (const sz of [-1, 1]) {
      for (const dir of [-1, 1]) {
        const diag = new THREE.Mesh(new THREE.BoxGeometry(0.68 * s, 0.048 * s, 0.028 * s), agedIronRustMat);
        diag.position.set(bx * s, 0.51 * s, sz * 0.552 * s);
        diag.rotation.z = dir * 0.82;
        bodyGroup.add(diag);
      }
    }
  }

  // Vertical forged corner angle irons
  for (const cx of [-0.84, 0.84]) {
    for (const cz of [-0.53, 0.53]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.095 * s, 0.86 * s, 0.095 * s), wroughtIronMat);
      post.position.set(cx * s, 0.52 * s, cz * s);
      bodyGroup.add(post);
    }
  }

  // Rear forged hinges
  for (const hx of [-0.46, 0.46]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.055 * s, 0.22 * s, 8), wroughtIronMat);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(hx * s, 0.91 * s, -0.59 * s);
    bodyGroup.add(hinge);
  }

  // Side forged iron double-ring drop handles on diamond plates
  for (const sx of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.04 * s, 0.24 * s, 0.24 * s), wroughtIronMat);
    plate.rotation.x = Math.PI / 4;
    plate.position.set(sx * 0.895 * s, 0.56 * s, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14 * s, 0.028 * s, 6, 14), agedBrassMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(sx * 0.945 * s, 0.44 * s, 0);
    bodyGroup.add(plate, ring);
  }

  // Shielded front iron-and-brass padlock escutcheon + hanging cast-iron padlock
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.38 * s, 0.42 * s, 0.075 * s), wroughtIronMat);
  shield.position.set(0, 0.84 * s, 0.58 * s);
  const brassBorder = new THREE.Mesh(new THREE.BoxGeometry(0.3 * s, 0.34 * s, 0.085 * s), agedBrassMat);
  brassBorder.position.set(0, 0.84 * s, 0.585 * s);
  const padlock = new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 0.26 * s, 0.1 * s), wroughtIronMat);
  padlock.position.set(0, 0.62 * s, 0.64 * s);
  padlock.castShadow = true;
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.078 * s, 0.024 * s, 6, 12, Math.PI), agedBrassMat);
  shackle.position.set(0, 0.76 * s, 0.64 * s);
  const keySlot = new THREE.Mesh(new THREE.CylinderGeometry(0.028 * s, 0.02 * s, 0.08 * s, 8), agedBrassMat);
  keySlot.rotation.x = Math.PI / 2;
  keySlot.position.set(0, 0.61 * s, 0.665 * s);
  const amberGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * s, 0), amberStoneMat);
  amberGem.position.set(0, 0.96 * s, 0.63 * s);
  amberGem.scale.set(1, 1.15, 0.65);

  bodyGroup.add(shield, brassBorder, padlock, shackle, keySlot, amberGem);
}

// Type 2: Age of Sail Brass-Riveted Sea Chest (Cofre Horario 1h)
function buildMaritimeSeaChest(bodyGroup: THREE.Group, ct: ChestTextureBundle, s: number) {
  const mahoganyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ct.mahoganyAlbedo,
    bumpMap: ct.mahoganyBump,
    bumpScale: 0.06,
    roughness: 0.44,
    metalness: 0.05,
  });
  const darkTeakMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f14,
    roughness: 0.62,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdcb358,
    metalness: 0.92,
    roughness: 0.24,
  });
  const verdigrisMat = new THREE.MeshStandardMaterial({
    color: 0x2c8c80,
    metalness: 0.42,
    roughness: 0.64,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x5c341a,
    roughness: 0.86,
    metalness: 0.02,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xe6d2b0,
    map: ct.ropeAlbedo,
    roughness: 0.95,
    metalness: 0.0,
  });
  const dialMat = new THREE.MeshStandardMaterial({
    map: ct.compassDial,
    emissive: 0x0f766e,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.15,
  });
  const aquaGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x5eead4,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.36,
    roughness: 0.06,
    clearcoat: 1.0,
  });

  // Wide brass-shod chamfered base plinth (wider footprint so it resists rolling seas)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.02 * s, 0.12 * s, 1.36 * s), darkTeakMat);
  plinth.position.y = 0.06 * s;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  const plinthBrass = new THREE.Mesh(new THREE.BoxGeometry(2.06 * s, 0.045 * s, 1.4 * s), brassMat);
  plinthBrass.position.y = 0.03 * s;
  bodyGroup.add(plinth, plinthBrass);

  // Sloped trapezoidal hull body via ExtrudeGeometry (completely distinct silhouette!)
  const trapShape = new THREE.Shape();
  const bw = 0.6 * s; // wider bottom half-depth
  const tw = 0.47 * s; // narrower top half-depth
  const bh = 0.82 * s;
  trapShape.moveTo(-bw, 0);
  trapShape.lineTo(bw, 0);
  trapShape.lineTo(tw, bh);
  trapShape.lineTo(-tw, bh);
  trapShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(trapShape, {
    depth: 1.82 * s,
    bevelEnabled: true,
    bevelThickness: 0.025 * s,
    bevelSize: 0.02 * s,
    bevelSegments: 2,
  });
  hullGeo.center();
  const hull = new THREE.Mesh(hullGeo, mahoganyMat);
  hull.rotation.y = Math.PI / 2;
  hull.position.y = 0.53 * s;
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyGroup.add(hull);

  // Crisp flat gabled maritime lid with slight pitched camber (NOT a round barrel!)
  const lidBase = new THREE.Mesh(new THREE.BoxGeometry(1.94 * s, 0.11 * s, 1.04 * s), darkTeakMat);
  lidBase.position.y = 0.99 * s;
  lidBase.castShadow = true;
  const lidBrassRim = new THREE.Mesh(new THREE.BoxGeometry(1.98 * s, 0.045 * s, 1.08 * s), brassMat);
  lidBrassRim.position.y = 0.96 * s;
  const lidDeck = new THREE.Mesh(new THREE.BoxGeometry(1.86 * s, 0.1 * s, 0.94 * s), mahoganyMat);
  lidDeck.position.y = 1.09 * s;
  lidDeck.castShadow = true;
  const lidRidge = new THREE.Mesh(new THREE.BoxGeometry(1.76 * s, 0.065 * s, 0.58 * s), mahoganyMat);
  lidRidge.position.y = 1.16 * s;
  const lidCrestRail = new THREE.Mesh(new THREE.BoxGeometry(1.78 * s, 0.04 * s, 0.14 * s), brassMat);
  lidCrestRail.position.y = 1.2 * s;
  bodyGroup.add(lidBase, lidBrassRim, lidDeck, lidRidge, lidCrestRail);

  // Sloped brass corner reinforcement brackets + verdigris corner gussets
  const slopeTilt = Math.atan2(bw - tw, bh);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.11 * s, 0.87 * s, 0.08 * s), brassMat);
      strip.position.set(sx * 0.92 * s, 0.53 * s, sz * 0.535 * s);
      strip.rotation.x = -sz * slopeTilt;
      bodyGroup.add(strip);

      // Verdigris patina corner shoes
      const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 0.12 * s, 0.14 * s), verdigrisMat);
      gusset.position.set(sx * 0.92 * s, 0.15 * s, sz * 0.57 * s);
      bodyGroup.add(gusset);
    }
  }

  // Neat double rows of domed brass upholstery tacks/rivets along lower & upper mahogany edges
  const tackGeo = new THREE.SphereGeometry(0.025 * s, 6, 5);
  for (const sz of [-1, 1]) {
    for (let tx = -0.78; tx <= 0.79; tx += 0.26) {
      const tackLow = new THREE.Mesh(tackGeo, brassMat);
      tackLow.position.set(tx * s, 0.2 * s, sz * 0.595 * s);
      const tackHigh = new THREE.Mesh(tackGeo, brassMat);
      tackHigh.position.set(tx * s, 0.88 * s, sz * 0.5 * s);
      bodyGroup.add(tackLow, tackHigh);
    }
  }

  // Twin saddle-stitched leather belt straps wrapped front-to-back with brass roller buckles
  for (const lx of [-0.5, 0.5]) {
    // Top strap segment over flat gabled lid
    const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.13 * s, 0.04 * s, 0.99 * s), leatherMat);
    topStrap.position.set(lx * s, 1.195 * s, 0);
    bodyGroup.add(topStrap);
    // Front & back sloped leather straps
    for (const sz of [-1, 1]) {
      const vStrap = new THREE.Mesh(new THREE.BoxGeometry(0.13 * s, 0.86 * s, 0.045 * s), leatherMat);
      vStrap.position.set(lx * s, 0.53 * s, sz * 0.555 * s);
      vStrap.rotation.x = -sz * slopeTilt;
      bodyGroup.add(vStrap);
      // Side drop onto lid bevel
      const lidDrop = new THREE.Mesh(new THREE.BoxGeometry(0.13 * s, 0.24 * s, 0.045 * s), leatherMat);
      lidDrop.position.set(lx * s, 1.07 * s, sz * 0.495 * s);
      bodyGroup.add(lidDrop);
    }
    // Sculpted front brass roller buckle frame & tongue pin
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.16 * s, 0.055 * s), brassMat);
    buckle.position.set(lx * s, 0.65 * s, 0.552 * s);
    buckle.rotation.x = -slopeTilt;
    const buckleHole = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.09 * s, 0.062 * s), leatherMat);
    buckleHole.position.set(lx * s, 0.65 * s, 0.555 * s);
    buckleHole.rotation.x = -slopeTilt;
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.025 * s, 0.11 * s, 0.072 * s), brassMat);
    pin.position.set(lx * s, 0.65 * s, 0.558 * s);
    pin.rotation.x = -slopeTilt;
    bodyGroup.add(buckle, buckleHole, pin);
  }

  // Twisted hemp rope becket handles knotted through brass/verdigris side cleats
  for (const sx of [-1, 1]) {
    for (const cz of [-0.22, 0.22]) {
      const cleat = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * s, 0.07 * s, 0.07 * s, 8), verdigrisMat);
      cleat.rotation.z = Math.PI / 2;
      cleat.position.set(sx * 0.94 * s, 0.64 * s, cz * s);
      bodyGroup.add(cleat);
    }
    const ropeArc = new THREE.Mesh(new THREE.TorusGeometry(0.22 * s, 0.042 * s, 7, 16, Math.PI), ropeMat);
    ropeArc.rotation.y = Math.PI / 2;
    ropeArc.rotation.x = Math.PI;
    ropeArc.position.set(sx * 0.975 * s, 0.62 * s, 0);
    bodyGroup.add(ropeArc);
  }

  // Signature Front Brass Chronometer / Compass Medallion (1h visual identity!) + Nameplate
  const compassX = 0;
  const compassY = 0.54 * s;
  const compassZ = 0.568 * s;
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.23 * s, 0.036 * s, 8, 22), brassMat);
  bezel.position.set(compassX, compassY, compassZ);
  bezel.rotation.x = -slopeTilt;
  const backing = new THREE.Mesh(new THREE.CylinderGeometry(0.235 * s, 0.245 * s, 0.06 * s, 20), verdigrisMat);
  backing.rotation.x = Math.PI / 2 - slopeTilt;
  backing.position.set(compassX, compassY, compassZ - 0.02 * s);
  const dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.215 * s, 22), dialMat);
  dialFace.position.set(compassX, compassY, compassZ + 0.018 * s);
  dialFace.rotation.x = -slopeTilt;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.21 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.35),
    aquaGlassMat,
  );
  dome.rotation.x = Math.PI / 2 - slopeTilt;
  dome.position.set(compassX, compassY, compassZ - 0.04 * s);

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.46 * s, 0.1 * s, 0.035 * s), brassMat);
  plaque.position.set(0, 0.92 * s, 0.515 * s);
  plaque.rotation.x = -slopeTilt;

  bodyGroup.add(bezel, backing, dialFace, dome, plaque);
}

// Type 3: Renaissance Gilded Royal Coffer (Cofre de Clanes)
function buildRoyalClanCoffer(bodyGroup: THREE.Group, ct: ChestTextureBundle, s: number) {
  const ebonyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: ct.ebonyAlbedo,
    roughness: 0.3,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });
  const velvetMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ct.velvetAlbedo,
    bumpMap: ct.velvetBump,
    bumpScale: 0.09,
    roughness: 0.92,
    metalness: 0.0,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf1c24f,
    metalness: 0.95,
    roughness: 0.18,
  });
  const darkGoldMat = new THREE.MeshStandardMaterial({
    color: 0xb88628,
    metalness: 0.9,
    roughness: 0.28,
  });
  const amethystMat = new THREE.MeshPhysicalMaterial({
    color: 0xc084fc,
    emissive: 0x9333ea,
    emissiveIntensity: 0.8,
    roughness: 0.06,
    metalness: 0.12,
    clearcoat: 1.0,
  });
  const rubyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.65,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const sapphireMat = new THREE.MeshPhysicalMaterial({
    color: 0x60a5fa,
    emissive: 0x2563eb,
    emissiveIntensity: 0.6,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  // 4 sculpted turned gilded lion-paw / spherical bun feet raising coffer gracefully
  const bunGeo = new THREE.SphereGeometry(0.14 * s, 10, 8);
  const footCollarGeo = new THREE.CylinderGeometry(0.16 * s, 0.12 * s, 0.08 * s, 10);
  for (const fx of [-0.78, 0.78]) {
    for (const fz of [-0.46, 0.46]) {
      const bun = new THREE.Mesh(bunGeo, goldMat);
      bun.scale.set(1.15, 0.75, 1.15);
      bun.position.set(fx * s, 0.1 * s, fz * s);
      bun.castShadow = true;
      const collar = new THREE.Mesh(footCollarGeo, darkGoldMat);
      collar.position.set(fx * s, 0.18 * s, fz * s);
      bodyGroup.add(bun, collar);
    }
  }

  // Stepped Renaissance ogee pedestal plinth
  const baseGold = new THREE.Mesh(new THREE.BoxGeometry(2.04 * s, 0.08 * s, 1.34 * s), goldMat);
  baseGold.position.y = 0.24 * s;
  const baseEbony = new THREE.Mesh(new THREE.BoxGeometry(1.94 * s, 0.1 * s, 1.24 * s), ebonyMat);
  baseEbony.position.y = 0.32 * s;
  baseEbony.castShadow = true;
  baseEbony.receiveShadow = true;
  bodyGroup.add(baseGold, baseEbony);

  // Main royal ebony cabinet core
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8 * s, 0.76 * s, 1.12 * s), ebonyMat);
  body.position.y = 0.75 * s;
  body.castShadow = true;
  body.receiveShadow = true;
  bodyGroup.add(body);

  // Recessed imperial crimson-violet tufted velvet panels framed in gold molding
  for (const sz of [-1, 1]) {
    for (const px of [-0.44, 0.44]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62 * s, 0.56 * s, 0.04 * s), goldMat);
      frame.position.set(px * s, 0.75 * s, sz * 0.565 * s);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.52 * s, 0.46 * s, 0.045 * s), velvetMat);
      panel.position.set(px * s, 0.75 * s, sz * 0.57 * s);
      bodyGroup.add(frame, panel);
    }
  }
  for (const sx of [-1, 1]) {
    const sFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04 * s, 0.56 * s, 0.74 * s), goldMat);
    sFrame.position.set(sx * 0.905 * s, 0.75 * s, 0);
    const sPanel = new THREE.Mesh(new THREE.BoxGeometry(0.045 * s, 0.46 * s, 0.64 * s), velvetMat);
    sPanel.position.set(sx * 0.91 * s, 0.75 * s, 0);
    bodyGroup.add(sFrame, sPanel);
  }

  // Classical fluted gilded corner pilasters with bases & capitals
  for (const cx of [-0.9, 0.9]) {
    for (const cz of [-0.56, 0.56]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.072 * s, 0.078 * s, 0.72 * s, 10), goldMat);
      shaft.position.set(cx * s, 0.75 * s, cz * s);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.08 * s, 0.18 * s), goldMat);
      cap.position.set(cx * s, 1.11 * s, cz * s);
      const plinthC = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.07 * s, 0.18 * s), darkGoldMat);
      plinthC.position.set(cx * s, 0.39 * s, cz * s);
      bodyGroup.add(shaft, cap, plinthC);
    }
  }

  // Projecting gilded entablature cornice separating body & stepped mansard lid
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(2.0 * s, 0.11 * s, 1.3 * s), goldMat);
  cornice.position.y = 1.17 * s;
  cornice.castShadow = true;
  bodyGroup.add(cornice);

  // Stepped Architectural Coved / Mansard Palace Lid (bake rotation BEFORE scale so it stays rectangular!)
  const mansardGeo = new THREE.CylinderGeometry(0.84 * s, 1.1 * s, 0.36 * s, 4);
  mansardGeo.rotateY(Math.PI / 4);
  mansardGeo.scale(1.22, 1, 0.8);
  mansardGeo.computeVertexNormals();
  const mansardLower = new THREE.Mesh(mansardGeo, ebonyMat);
  mansardLower.position.y = 1.4 * s;
  mansardLower.castShadow = true;
  bodyGroup.add(mansardLower);

  // Diagonal gilded corner ribs anchored cleanly from cornice corners to upper deck corners
  const botHW = 1.1 * Math.SQRT1_2 * 1.22 * s;
  const botHD = 1.1 * Math.SQRT1_2 * 0.8 * s;
  const topHW = 0.84 * Math.SQRT1_2 * 1.22 * s;
  const topHD = 0.84 * Math.SQRT1_2 * 0.8 * s;
  const upAxis = new THREE.Vector3(0, 1, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pBot = new THREE.Vector3(sx * botHW, 1.22 * s, sz * botHD);
      const pTop = new THREE.Vector3(sx * topHW, 1.58 * s, sz * topHD);
      const diff = pTop.clone().sub(pBot);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.065 * s, diff.length(), 0.065 * s), goldMat);
      rib.position.copy(pBot).add(pTop).multiplyScalar(0.5);
      rib.quaternion.setFromUnitVectors(upAxis, diff.normalize());
      bodyGroup.add(rib);
    }
  }

  // Upper gilded gallery deck + tufted velvet crown cushion + 4 corner spire finials
  const crownDeck = new THREE.Mesh(new THREE.BoxGeometry(1.48 * s, 0.09 * s, 0.94 * s), goldMat);
  crownDeck.position.y = 1.61 * s;
  crownDeck.castShadow = true;
  const velvetTop = new THREE.Mesh(new THREE.BoxGeometry(1.28 * s, 0.12 * s, 0.74 * s), velvetMat);
  velvetTop.position.y = 1.68 * s;
  bodyGroup.add(crownDeck, velvetTop);

  for (const fx of [-0.71, 0.71]) {
    for (const fz of [-0.44, 0.44]) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.055 * s, 0.22 * s, 6), goldMat);
      spire.position.set(fx * s, 1.75 * s, fz * s);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.032 * s, 6, 5), amethystMat);
      tip.position.set(fx * s, 1.87 * s, fz * s);
      bodyGroup.add(spire, tip);
    }
  }

  // Centerpiece Miniature Royal Crown Finial atop the lid!
  const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.2 * s, 0.12 * s, 12, 1, true), goldMat);
  crownBand.position.y = 1.8 * s;
  crownBand.material = goldMat.clone();
  crownBand.material.side = THREE.DoubleSide;
  bodyGroup.add(crownBand);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.2 * s, 0.025 * s, 6, 12, Math.PI), goldMat);
    arch.rotation.y = a;
    arch.position.y = 1.84 * s;
    bodyGroup.add(arch);
  }
  const crownOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.115 * s, 0), amethystMat);
  crownOrb.position.y = 2.08 * s;
  bodyGroup.add(crownOrb);

  // Twin sculpted baroque ormolu side ring handles on crowned rosettes
  for (const sx of [-1, 1]) {
    const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.16 * s, 0.06 * s, 10), goldMat);
    rosette.rotation.z = Math.PI / 2;
    rosette.position.set(sx * 0.94 * s, 0.78 * s, 0);
    const barRing = new THREE.Mesh(new THREE.TorusGeometry(0.16 * s, 0.034 * s, 8, 16), goldMat);
    barRing.rotation.y = Math.PI / 2;
    barRing.position.set(sx * 0.99 * s, 0.65 * s, 0);
    bodyGroup.add(rosette, barRing);
  }

  // Ornate Heraldic Shield Escutcheon with faceted Amethyst cabochon + Ruby/Sapphire accents
  const escutcheon = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.48 * s, 0.09 * s), goldMat);
  escutcheon.position.set(0, 0.96 * s, 0.61 * s);
  const escInner = new THREE.Mesh(new THREE.BoxGeometry(0.32 * s, 0.36 * s, 0.1 * s), velvetMat);
  escInner.position.set(0, 0.96 * s, 0.615 * s);
  const mainGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.145 * s, 0), amethystMat);
  mainGem.scale.set(1, 1.2, 0.65);
  mainGem.position.set(0, 1.0 * s, 0.69 * s);
  const sideRubyL = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 * s, 0), rubyMat);
  sideRubyL.position.set(-0.15 * s, 0.85 * s, 0.68 * s);
  const sideRubyR = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 * s, 0), sapphireMat);
  sideRubyR.position.set(0.15 * s, 0.85 * s, 0.68 * s);
  const claspDrop = new THREE.Mesh(new THREE.OctahedronGeometry(0.09 * s, 0), goldMat);
  claspDrop.scale.set(0.9, 1.35, 0.6);
  claspDrop.position.set(0, 0.64 * s, 0.63 * s);

  bodyGroup.add(escutcheon, escInner, mainGem, sideRubyL, sideRubyR, claspDrop);
}

export function createHyperRealChest3D(opts: {
  isClan: boolean;
  isHourly?: boolean;
  labelSprite: THREE.Sprite;
  maxAnisotropy: number;
  userData: Record<string, unknown>;
}): { group: THREE.Group; bodyGroup: THREE.Group; halo: THREE.Mesh; hitProxy: THREE.Mesh } {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const ct = getChestTextures(opts.maxAnisotropy);
  const s = opts.isClan ? 1.22 : opts.isHourly ? 1.08 : 1.04;

  // Grounded soft contact shadow
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(2.95 * s, 2.35 * s),
    new THREE.MeshBasicMaterial({ map: ct.shadowDisc, transparent: true, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  group.add(shadowDisc);

  // Subtle colored radial aura pool matching chest tier
  const haloTex = opts.isClan ? ct.haloPurple : opts.isHourly ? ct.haloTeal : ct.haloAmber;
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.45 * s, 3.45 * s),
    new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.05;
  group.add(halo);

  if (opts.isClan) {
    buildRoyalClanCoffer(bodyGroup, ct, s);
  } else if (opts.isHourly) {
    buildMaritimeSeaChest(bodyGroup, ct, s);
  } else {
    buildMedievalOakChest(bodyGroup, ct, s);
  }

  opts.labelSprite.position.set(0, (opts.isClan ? 2.75 : opts.isHourly ? 2.28 : 2.35) * s, 0);
  group.add(opts.labelSprite);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 3.2, 2.9),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 1.45;
  hitProxy.layers.set(1);
  hitProxy.userData = opts.userData;
  group.add(hitProxy);

  return { group, bodyGroup, halo, hitProxy };
}

// ---------------------------------------------------------------------------
// Hyper-Realistic Mercadona "Nuevo Modelo de Tienda Eficiente" 3D
// ---------------------------------------------------------------------------
export function createHyperRealMercadonaGroup(maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const rt = getRealismTextures(maxAnisotropy);

  // 1. Weathered Asphalt Parking Lot Texture (bays, zebra crosswalk, accessible blue bay)
  const lotTex = makeTex(
    512,
    512,
    (ctx, w, h) => {
      const rand = seededRand(4410);
      // Base weathered charcoal asphalt
      ctx.fillStyle = '#3A3E43';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2000; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const v = 46 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
        ctx.fillRect(x, y, 3, 3);
      }
      // Subtle tire wear lanes across drive aisle
      ctx.fillStyle = 'rgba(28, 30, 34, 0.25)';
      ctx.fillRect(0, h * 0.44, w, h * 0.14);
      ctx.fillRect(0, h * 0.62, w, h * 0.1);

      // White concrete sidewalk strip right outside store entrance (top of UV maps to -Z side near facade)
      ctx.fillStyle = '#C9C6BE';
      ctx.fillRect(0, 0, w, h * 0.18);
      ctx.strokeStyle = 'rgba(80, 78, 72, 0.25)';
      ctx.lineWidth = 2;
      for (let tx = 0; tx < w; tx += 32) {
        ctx.beginPath();
        ctx.moveTo(tx, 0);
        ctx.lineTo(tx, h * 0.18);
        ctx.stroke();
      }

      // Zebra pedestrian crosswalk leading into the double sliding doors
      ctx.fillStyle = 'rgba(245, 245, 242, 0.9)';
      for (let zx = 212; zx <= 298; zx += 16) {
        ctx.fillRect(zx, h * 0.2, 9, h * 0.2);
      }

      // Blue accessible parking space on left side of crosswalk
      ctx.fillStyle = '#1E5B94';
      ctx.fillRect(128, h * 0.64, 62, h * 0.32);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(159, h * 0.77, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E5B94';
      ctx.beginPath();
      ctx.arc(159, h * 0.77, 6, 0, Math.PI * 2);
      ctx.fill();

      // White painted parking bay dividers (bottom row + side row)
      ctx.fillStyle = 'rgba(242, 244, 246, 0.86)';
      for (const bx of [24, 96, 128, 190, 260, 326, 392, 458]) {
        ctx.fillRect(bx, h * 0.64, 5, h * 0.32);
      }
      ctx.fillRect(24, h * 0.64, 439, 4);
      // Directional lane arrows
      ctx.fillRect(88, h * 0.49, 40, 6);
      ctx.fillRect(380, h * 0.49, 40, 6);
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  // 2. Architectural Composite Facade Panel Texture (smooth light concrete/aluminum seams)
  const panelTex = makeTex(
    512,
    256,
    (ctx, w, h) => {
      const rand = seededRand(4411);
      ctx.fillStyle = '#EAE7E0';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) {
        const x = rand() * w;
        const y = rand() * h;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(120,115,105,0.06)';
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.strokeStyle = 'rgba(92, 88, 82, 0.28)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    { anisotropy: maxAnisotropy },
  );

  // 3. Illuminated Supermarket Interior Texture (seen clearly through curtain glazing!)
  const interiorTex = makeTex(
    512,
    256,
    (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#F5F1E6');
      bg.addColorStop(0.28, '#D7D3C9');
      bg.addColorStop(1, '#7A7872');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // Ceiling bright linear LED strips
      ctx.fillStyle = '#FFFBEA';
      for (let lx = 28; lx < w; lx += 84) {
        ctx.fillRect(lx, 12, 54, 10);
        ctx.fillRect(lx + 10, 32, 42, 7);
      }
      // Fresh produce green/orange/red crates & illuminated shelves
      const colors = ['#15803D', '#EA580C', '#CA8A04', '#DC2626', '#0F766E', '#F59E0B'];
      for (let ax = 18; ax < w - 18; ax += 62) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(ax, 108, 48, 122);
        for (let row = 0; row < 4; row++) {
          ctx.fillStyle = colors[(ax + row) % colors.length];
          ctx.fillRect(ax + 4, 118 + row * 24, 40, 14);
        }
      }
      // Warm bakery glow strip on right
      const bake = ctx.createLinearGradient(w * 0.72, 95, w, 175);
      bake.addColorStop(0, 'rgba(251, 191, 36, 0.35)');
      bake.addColorStop(1, 'rgba(234, 88, 12, 0.1)');
      ctx.fillStyle = bake;
      ctx.fillRect(w * 0.65, 80, w * 0.35, 110);
      // Checkout counters foreground
      for (let cx = 60; cx < 340; cx += 68) {
        ctx.fillStyle = '#00754A';
        ctx.fillRect(cx, 196, 44, 42);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(cx + 2, 190, 40, 8);
      }
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  // 4. Mercadona "Nuevo Modelo" Sign Canvas with iconic orange basket emblem
  const signTex = makeTex(
    640,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#2A2F35';
      ctx.fillRect(0, 0, w, h);
      // Corporate emerald top bar & orange stripe
      ctx.fillStyle = '#00754A';
      ctx.fillRect(0, 0, w, 14);
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(0, h - 12, w, 12);
      // Orange basket icon on left
      ctx.fillStyle = '#00754A';
      ctx.beginPath();
      ctx.arc(82, 64, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(62, 62, 40, 20);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(82, 60, 14, Math.PI, 0);
      ctx.stroke();
      // Crisp white lettering
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 58px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('MERCADONA', 132, 66);
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  // 5. Photovoltaic Solar Cell Grid Texture
  const solarTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#122238';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(190, 215, 240, 0.38)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= w; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  const panelMat = new THREE.MeshStandardMaterial({
    map: panelTex,
    roughness: 0.72,
    metalness: 0.08,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x262b31,
    roughness: 0.42,
    metalness: 0.55,
  });
  const greenBrandMat = new THREE.MeshStandardMaterial({ color: 0x00754a, roughness: 0.38, metalness: 0.1 });
  const orangeBrandMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.05 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd0d7df, roughness: 0.24, metalness: 0.85 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.3, metalness: 0.78 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8eefb,
    roughness: 0.05,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const interiorMat = new THREE.MeshBasicMaterial({ map: interiorTex });

  // Soft asphalt parking apron + curb border resting right on terrain
  const lotBase = new THREE.Mesh(
    new THREE.BoxGeometry(15.2, 0.24, 11.2),
    new THREE.MeshStandardMaterial({ color: 0x3f4348, roughness: 0.92 }),
  );
  lotBase.position.y = 0.12;
  lotBase.receiveShadow = true;
  g.add(lotBase);

  const lotSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(14.9, 6.4),
    new THREE.MeshStandardMaterial({ map: lotTex, roughness: 0.88, metalness: 0.02 }),
  );
  lotSurface.rotation.x = -Math.PI / 2;
  lotSurface.position.set(0, 0.255, 2.3);
  lotSurface.receiveShadow = true;
  g.add(lotSurface);

  // Raised concrete apron curb framing store front & flanks
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xbcb8b0, roughness: 0.86 });
  const frontCurbL = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 0.22), curbMat);
  frontCurbL.position.set(-4.6, 0.29, 0.85);
  const frontCurbR = frontCurbL.clone();
  frontCurbR.position.x = 4.6;
  g.add(frontCurbL, frontCurbR);

  // Concrete wheel-stops in parking bays
  for (const wx of [-5.8, -4.0, -2.0, 2.0, 3.9, 5.8]) {
    const stop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.16), curbMat);
    stop.position.set(wx, 0.29, 4.9);
    g.add(stop);
  }

  // Main modern store envelope (light architectural concrete composite)
  const hall = new THREE.Mesh(new THREE.BoxGeometry(12.8, 3.95, 6.0), panelMat);
  hall.position.set(0, 2.22, -2.25);
  hall.castShadow = true;
  hall.receiveShadow = true;
  g.add(hall);

  // Dark slate upper architectural parapet crown + subtle green/orange accent stripes
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(13.15, 0.96, 6.32), slateMat);
  parapet.position.set(0, 4.22, -2.25);
  parapet.castShadow = true;
  g.add(parapet);
  const topGreenTrim = new THREE.Mesh(new THREE.BoxGeometry(13.22, 0.12, 6.38), greenBrandMat);
  topGreenTrim.position.set(0, 4.72, -2.25);
  const lowerOrangeTrim = new THREE.Mesh(new THREE.BoxGeometry(13.22, 0.09, 6.38), orangeBrandMat);
  lowerOrangeTrim.position.set(0, 3.74, -2.25);
  g.add(topGreenTrim, lowerOrangeTrim);

  // Large floor-to-ceiling transparent curtain-wall glazing with lit supermarket interior behind
  const backInterior = new THREE.Mesh(new THREE.PlaneGeometry(11.8, 2.95), interiorMat);
  backInterior.position.set(0, 1.82, 0.77);
  g.add(backInterior);

  const curtainGlass = new THREE.Mesh(new THREE.PlaneGeometry(11.9, 3.05), glassMat);
  curtainGlass.position.set(0, 1.82, 0.8);
  curtainGlass.renderOrder = 3;
  g.add(curtainGlass);

  // Anthracite aluminum vertical curtain-wall mullions + transom beam
  for (let mx = -5.9; mx <= 5.95; mx += 1.48) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.16, 0.16), darkMetalMat);
    mullion.position.set(mx, 1.84, 0.82);
    g.add(mullion);
  }
  const transom = new THREE.Mesh(new THREE.BoxGeometry(12.1, 0.1, 0.16), darkMetalMat);
  transom.position.set(0, 2.65, 0.82);
  g.add(transom);

  // Double-glazed automatic entrance vestibule (*efecto esclusa*) + projecting canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 1.95), slateMat);
  canopy.position.set(0, 3.08, 1.72);
  canopy.castShadow = true;
  const canopyEdge = new THREE.Mesh(new THREE.BoxGeometry(5.86, 0.09, 2.02), greenBrandMat);
  canopyEdge.position.set(0, 3.21, 1.72);
  g.add(canopy, canopyEdge);
  // Warm soffit recessed downlights under entrance canopy
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  for (const lx of [-1.9, -0.65, 0.65, 1.9]) {
    const led = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), ledMat);
    led.rotation.x = Math.PI / 2;
    led.position.set(lx, 2.95, 1.8);
    g.add(led);
  }
  // Sliding vestibule pillars & stainless safety bollards
  for (const px of [-2.6, 2.6]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.85, 12), steelMat);
    pillar.position.set(px, 1.66, 2.48);
    pillar.castShadow = true;
    g.add(pillar);
  }
  for (const bx of [-2.1, -1.25, 1.25, 2.1]) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.72, 10), steelMat);
    bollard.position.set(bx, 0.6, 2.25);
    bollard.castShadow = true;
    g.add(bollard);
  }

  // Main illuminated signage plate on fascia + rear side sign
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.9, 1.05),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  signMesh.position.set(0, 4.24, 0.93);
  g.add(signMesh);

  // Roadside monolith totem sign at SE corner of parking lot
  const totemBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 3.15, 0.34), slateMat);
  totemBase.position.set(6.45, 1.8, 3.9);
  totemBase.castShadow = true;
  const totemGreen = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.55, 0.38), greenBrandMat);
  totemGreen.position.set(6.45, 3.1, 3.9);
  const totemOrange = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.38), orangeBrandMat);
  totemOrange.position.set(6.45, 2.78, 3.9);
  const totemBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.42), new THREE.MeshBasicMaterial({ map: signTex }));
  totemBadge.position.set(6.45, 3.1, 4.11);
  g.add(totemBase, totemGreen, totemOrange, totemBadge);

  // Covered glass & steel shopping cart bay on left with nested tubular trolleys
  const shelterRoof = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.09, 1.55), slateMat);
  shelterRoof.position.set(-5.0, 1.68, 1.72);
  shelterRoof.castShadow = true;
  const shelterGlass = new THREE.Mesh(new THREE.BoxGeometry(2.58, 1.38, 0.06), glassMat);
  shelterGlass.position.set(-5.0, 0.96, 0.98);
  g.add(shelterRoof, shelterGlass);
  for (const sx of [-6.25, -3.75]) {
    for (const sz of [1.0, 2.42]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.44, 8), darkMetalMat);
      post.position.set(sx, 0.96, sz);
      g.add(post);
    }
  }
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x00754a, roughness: 0.42 });
  for (const cx of [-5.65, -5.05, -4.45]) {
    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.28, 0.62),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.78, roughness: 0.35, wireframe: true }),
    );
    basket.position.set(cx, 0.56, 1.72);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.04), handleMat);
    bar.position.set(cx, 0.72, 2.04);
    const baseFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.54), steelMat);
    baseFrame.position.set(cx, 0.36, 1.72);
    g.add(basket, bar, baseFrame);
  }

  // 2 EV Charging Stations with glowing emerald status LED strip
  const evLedMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  for (const ex of [-5.1, -3.4]) {
    const charger = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.42, 0.28), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 }));
    charger.position.set(ex, 0.96, 5.25);
    charger.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.3), greenBrandMat);
    cap.position.set(ex, 1.62, 5.25);
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.04), evLedMat);
    ledStrip.position.set(ex, 1.05, 5.1);
    g.add(charger, cap, ledStrip);
  }

  // Modern steel parking lot streetlamps
  for (const lx of [-6.9, 6.9]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 4.15, 10), darkMetalMat);
    pole.position.set(lx, 2.3, 4.65);
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.09, 0.12), darkMetalMat);
    arm.position.set(lx + (lx < 0 ? 0.42 : -0.42), 4.35, 4.65);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.28), ledMat);
    head.position.set(lx + (lx < 0 ? 0.65 : -0.65), 4.29, 4.65);
    g.add(pole, arm, head);
  }

  // Rear loading bay shutters & architectural louvered vent grilles
  for (const vx of [-3.8, 3.8]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 0.14), darkMetalMat);
    vent.position.set(vx, 2.1, -5.28);
    g.add(vent);
  }
  const shutter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.55, 0.16), steelMat);
  shutter.position.set(0, 1.52, -5.28);
  g.add(shutter);

  // Rooftop gravel membrane + detailed HVAC chillers with fans + Photovoltaic Solar Array
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x9ea2a6,
    map: rt.ashlarAlbedo,
    roughness: 0.94,
  });
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(12.3, 0.14, 5.55), roofMat);
  roofDeck.position.set(0, 4.26, -2.25);
  roofDeck.receiveShadow = true;
  g.add(roofDeck);

  for (const hx of [-4.2, -0.5, 3.2]) {
    const unit = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.72, 1.15), steelMat);
    unit.position.set(hx, 4.69, -3.75);
    unit.castShadow = true;
    const fanRing = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 14), darkMetalMat);
    fanRing.position.set(hx - 0.35, 5.06, -3.75);
    const fanRing2 = fanRing.clone();
    fanRing2.position.x = hx + 0.35;
    g.add(unit, fanRing, fanRing2);
  }

  const solarMat = new THREE.MeshPhysicalMaterial({
    map: solarTex,
    roughness: 0.16,
    metalness: 0.65,
    clearcoat: 0.9,
  });
  for (let row = 0; row < 2; row++) {
    const rz = -1.75 + row * 1.65;
    for (let sx = -4.6; sx <= 4.65; sx += 1.85) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.06, 1.18), solarMat);
      panel.rotation.x = 0.24;
      panel.position.set(sx, 4.6, rz);
      panel.castShadow = true;
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 0.12), darkMetalMat);
      stand.position.set(sx, 4.42, rz - 0.38);
      g.add(panel, stand);
    }
  }

  return g;
}

// ---------------------------------------------------------------------------
// Hyper-Realistic 3D Football Stadium (Campo de Fútbol El Prado)
// ---------------------------------------------------------------------------
export function createHyperRealFootballStadiumGroup(
  w: number,
  d: number,
  locked: boolean,
  maxAnisotropy: number,
): THREE.Group {
  const g = new THREE.Group();

  // 1. High-resolution FIFA Regulation Mowed Grass Texture with subtle wear & crisp markings
  const pitchTex = makeTex(
    1024,
    640,
    (ctx, tw, th) => {
      const rand = seededRand(8821);
      // Alternating mowed Mediterranean grass stripes (natural realistic olive-emerald!)
      const stripes = 14;
      const sw = tw / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#3E7328' : '#4E8732';
        ctx.fillRect(i * sw, 0, sw + 1, th);
      }
      // Subtle micro-blade grain across pitch
      for (let i = 0; i < 6000; i++) {
        const x = rand() * tw;
        const y = rand() * th;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(180,210,120,0.08)' : 'rgba(20,40,12,0.08)';
        ctx.fillRect(x, y, 2, 2);
      }
      // Subtle realistic soil wear inside 6-yard goal mouths & center spot
      for (const [wx, wy, rx, ry] of [
        [88, th / 2, 42, 66],
        [tw - 88, th / 2, 42, 66],
        [tw / 2, th / 2, 26, 26],
      ] as [number, number, number, number][]) {
        const wg = ctx.createRadialGradient(wx, wy, 4, wx, wy, Math.max(rx, ry));
        wg.addColorStop(0, 'rgba(116, 98, 66, 0.38)');
        wg.addColorStop(1, 'rgba(116, 98, 66, 0)');
        ctx.fillStyle = wg;
        ctx.fillRect(wx - rx * 1.2, wy - ry * 1.2, rx * 2.4, ry * 2.4);
      }

      // Crisp FIFA Regulation White Pitch Markings
      ctx.strokeStyle = 'rgba(248, 250, 248, 0.94)';
      ctx.fillStyle = 'rgba(248, 250, 248, 0.94)';
      ctx.lineWidth = 6;
      const mx = 46;
      const my = 42;
      const pw = tw - mx * 2;
      const ph = th - my * 2;
      // Outer touchlines & goal lines
      ctx.strokeRect(mx, my, pw, ph);
      // Halfway line
      ctx.beginPath();
      ctx.moveTo(tw / 2, my);
      ctx.lineTo(tw / 2, my + ph);
      ctx.stroke();
      // Center circle & spot
      ctx.beginPath();
      ctx.arc(tw / 2, th / 2, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tw / 2, th / 2, 6, 0, Math.PI * 2);
      ctx.fill();

      // Penalty boxes, 6-yard boxes, penalty spots & arcs (left + right)
      const penW = 148;
      const penH = 330;
      const sixW = 54;
      const sixH = 160;
      const spotOffset = 104;
      // Left
      ctx.strokeRect(mx, th / 2 - penH / 2, penW, penH);
      ctx.strokeRect(mx, th / 2 - sixH / 2, sixW, sixH);
      ctx.beginPath();
      ctx.arc(mx + spotOffset, th / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(mx + spotOffset, th / 2, 70, -0.78, 0.78);
      ctx.stroke();
      // Right
      ctx.strokeRect(mx + pw - penW, th / 2 - penH / 2, penW, penH);
      ctx.strokeRect(mx + pw - sixW, th / 2 - sixH / 2, sixW, sixH);
      ctx.beginPath();
      ctx.arc(mx + pw - spotOffset, th / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(mx + pw - spotOffset, th / 2, 70, Math.PI - 0.78, Math.PI + 0.78);
      ctx.stroke();
      // Corner arcs
      for (const [cx, cy, a0, a1] of [
        [mx, my, 0, Math.PI * 0.5],
        [mx + pw, my, Math.PI * 0.5, Math.PI],
        [mx + pw, my + ph, Math.PI, Math.PI * 1.5],
        [mx, my + ph, Math.PI * 1.5, Math.PI * 2],
      ] as [number, number, number, number][]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 18, a0, a1);
        ctx.stroke();
      }
    },
    { anisotropy: maxAnisotropy, clamp: true },
  );

  // 2. Translucent White Diamond Goal Net Texture
  const netTex = makeTex(
    128,
    128,
    (ctx, tw, th) => {
      ctx.clearRect(0, 0, tw, th);
      ctx.strokeStyle = 'rgba(244, 247, 250, 0.85)';
      ctx.lineWidth = 2.6;
      const step = 16;
      for (let i = -th; i < tw + th; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + th, th);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, th);
        ctx.lineTo(i + th, 0);
        ctx.stroke();
      }
    },
    { anisotropy: maxAnisotropy },
  );
  netTex.repeat.set(3, 1.5);

  // Softly blended compacted gravel/clay surround ring (no rigid grey slab!)
  const surround = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.85, 0.14, d + 0.85),
    new THREE.MeshStandardMaterial({ color: 0xb09f87, roughness: 0.94 }),
  );
  surround.position.y = 0.07;
  surround.receiveShadow = true;
  g.add(surround);

  // Pitch turf surface
  const pitch = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.18, d),
    new THREE.MeshStandardMaterial({
      color: locked ? 0x9aa895 : 0xffffff,
      map: pitchTex,
      roughness: 0.84,
      metalness: 0.0,
    }),
  );
  pitch.position.y = 0.12;
  pitch.receiveShadow = true;
  g.add(pitch);

  // Low perimeter municipal boards along both touchlines
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x164e3d, roughness: 0.52, metalness: 0.12 });
  const boardTrim = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
  for (const sz of [-1, 1]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.34, 0.09), boardMat);
    board.position.set(0, 0.36, sz * (d * 0.495));
    board.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.07, 0.105), boardTrim);
    stripe.position.set(0, 0.48, sz * (d * 0.495));
    g.add(board, stripe);
  }

  // Two 3D tubular goals with real translucent netted back, top & sides
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.35, roughness: 0.28 });
  const netMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const goalHalfW = Math.min(1.08, d * 0.14);
  const goalH = 0.86;
  const goalDepth = 0.62;
  const goalBaseY = 0.21;
  const goalXOffset = w * 0.455;

  for (const dir of [-1, 1]) {
    const gx = dir * goalXOffset;
    const postGeo = new THREE.CylinderGeometry(0.045, 0.045, goalH, 8);
    const p1 = new THREE.Mesh(postGeo, postMat);
    p1.position.set(gx, goalBaseY + goalH / 2, -goalHalfW);
    p1.castShadow = true;
    const p2 = p1.clone();
    p2.position.z = goalHalfW;

    const crossbar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, goalHalfW * 2 + 0.06, 8),
      postMat,
    );
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(gx, goalBaseY + goalH, 0);

    // Rear bottom frame & side stanchions
    const backX = gx + dir * goalDepth;
    const backBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, goalHalfW * 2, 8),
      postMat,
    );
    backBar.rotation.x = Math.PI / 2;
    backBar.position.set(backX, goalBaseY + 0.02, 0);
    for (const sz of [-1, 1]) {
      const topSide = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, goalDepth, 6), postMat);
      topSide.rotation.z = Math.PI / 2;
      topSide.position.set(gx + dir * goalDepth * 0.5, goalBaseY + goalH, sz * goalHalfW);
      const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, goalH, 6), postMat);
      backPost.position.set(backX, goalBaseY + goalH / 2, sz * goalHalfW);
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(goalDepth, goalH), netMat);
      sideNet.position.set(gx + dir * goalDepth * 0.5, goalBaseY + goalH / 2, sz * goalHalfW);
      g.add(topSide, backPost, sideNet);
    }

    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(goalHalfW * 2, goalH), netMat);
    backNet.rotation.y = Math.PI / 2;
    backNet.position.set(backX, goalBaseY + goalH / 2, 0);
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(goalDepth, goalHalfW * 2), netMat);
    topNet.rotation.x = -Math.PI / 2;
    topNet.position.set(gx + dir * goalDepth * 0.5, goalBaseY + goalH, 0);

    g.add(p1, p2, crossbar, backBar, backNet, topNet);
  }

  // 4 Corner Flags
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 });
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7, side: THREE.DoubleSide });
  for (const fx of [-w * 0.455, w * 0.455]) {
    for (const fz of [-d * 0.435, d * 0.435]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.58, 6), flagPoleMat);
      pole.position.set(fx, 0.5, fz);
      const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.14), flagMat);
      pennant.position.set(fx + (fx < 0 ? 0.12 : -0.12), 0.72, fz);
      g.add(pole, pennant);
    }
  }

  // Two Covered Team Dugouts / Benches along north touchline
  const dugoutGlass = new THREE.MeshPhysicalMaterial({
    color: 0xcbe5f6,
    transparent: true,
    opacity: 0.42,
    roughness: 0.1,
    depthWrite: false,
  });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
  for (const dx of [-w * 0.2, w * 0.2]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.26, 0.55), benchMat);
    base.position.set(dx, 0.3, -d * 0.49 - 0.32);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.65), dugoutGlass);
    roof.position.set(dx, 0.92, -d * 0.49 - 0.32);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.62, 0.05), dugoutGlass);
    back.position.set(dx, 0.62, -d * 0.49 - 0.6);
    g.add(base, roof, back);
  }

  // 4 Tall Stadium Floodlight Towers at corners
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.32 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.4 });
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  for (const tx of [-w * 0.5, w * 0.5]) {
    for (const tz of [-d * 0.5, d * 0.5]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 4.1, 8), towerMat);
      mast.position.set(tx, 2.15, tz);
      mast.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 0.24), housingMat);
      head.position.set(tx, 4.25, tz);
      head.lookAt(0, 0.2, 0);
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.32), lensMat);
      lens.position.set(0, 0, 0.128);
      head.add(lens);
      g.add(mast, head);
    }
  }

  return g;
}

// ---------------------------------------------------------------------------
// Realistic Atmospheric Valley / Sierra Mist (Bruma / Niebla Matutina)
// ---------------------------------------------------------------------------
export function createAtmosphericMistLayer(isSoftwareGl = false): {
  group: THREE.Group;
  animate: (elapsed: number) => void;
} {
  const group = new THREE.Group();
  const mistTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(6129);
      ctx.clearRect(0, 0, w, h);
      // Organic multi-puff soft mist sprite (no circular halo rings)
      for (let i = 0; i < 16; i++) {
        const cx = w * (0.28 + rand() * 0.44);
        const cy = h * (0.3 + rand() * 0.4);
        const r = w * (0.18 + rand() * 0.22);
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
        grad.addColorStop(0, 'rgba(232, 241, 248, 0.22)');
        grad.addColorStop(0.5, 'rgba(220, 234, 246, 0.09)');
        grad.addColorStop(1, 'rgba(215, 230, 244, 0.0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
    },
    { clamp: true },
  );

  interface MistPuff {
    mesh: THREE.Mesh;
    baseX: number;
    baseZ: number;
    speed: number;
    ampX: number;
    ampZ: number;
    phase: number;
    baseOpacity: number;
    mat: THREE.MeshBasicMaterial;
  }

  const puffs: MistPuff[] = [];
  const specs: [number, number, number, number, number, number][] = [
    // [wx, wy, wz, scaleX, scaleZ, opacity]
    // Sierra Norte mountain valley mist
    [52, 8.6, 8, 38, 22, 0.22],
    [92, 9.6, 5, 42, 24, 0.23],
    [134, 8.0, 10, 34, 20, 0.19],
    // Soft morning drift near deep South Pine Forest
    [60, 3.8, 120, 34, 20, 0.16],
    [98, 3.5, 122, 34, 20, 0.15],
    // Delicate sea horizon mist off West coast
    [12, 2.8, 52, 28, 36, 0.15],
    [10, 3.1, 88, 28, 36, 0.14],
  ];

  const count = isSoftwareGl ? Math.min(4, specs.length) : specs.length;
  for (let i = 0; i < count; i++) {
    const [wx, wy, wz, sx, sz, op] = specs[i];
    const mat = new THREE.MeshBasicMaterial({
      map: mistTex,
      transparent: true,
      opacity: op,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(wx, wy, wz);
    group.add(mesh);
    puffs.push({
      mesh,
      baseX: wx,
      baseZ: wz,
      speed: 0.11 + (i % 4) * 0.035,
      ampX: 5.5 + (i % 3) * 2.2,
      ampZ: 2.8 + (i % 2) * 1.6,
      phase: i * 1.37,
      baseOpacity: op,
      mat,
    });
  }

  return {
    group,
    animate: (elapsed: number) => {
      for (const p of puffs) {
        p.mesh.position.x = p.baseX + Math.sin(elapsed * p.speed + p.phase) * p.ampX;
        p.mesh.position.z = p.baseZ + Math.cos(elapsed * p.speed * 0.8 + p.phase) * p.ampZ;
        p.mat.opacity = p.baseOpacity * (0.82 + 0.18 * Math.sin(elapsed * 0.25 + p.phase));
      }
    },
  };
}
