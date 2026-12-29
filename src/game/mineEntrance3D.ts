import * as THREE from 'three';
import { getStratifiedRockGeometry } from './alcalaRealism3D.ts';

interface PbrMapSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
}

interface MinePbrCache {
  timber: PbrMapSet;
  masonry: PbrMapSet;
  iron: PbrMapSet;
  gravel: PbrMapSet;
  corrugated: PbrMapSet;
  portalSign: THREE.CanvasTexture;
  kioskBoard: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

let cachedMinePbr: MinePbrCache | null = null;

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const fx = u * period;
  const fy = v * period;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const px0 = ((ix % period) + period) % period;
  const py0 = ((iy % period) + period) % period;
  const px1 = (px0 + 1) % period;
  const py1 = (py0 + 1) % period;
  const a = hash2D(px0, py0, seed);
  const b = hash2D(px1, py0, seed);
  const c = hash2D(px0, py1, seed);
  const d = hash2D(px1, py1, seed);
  return a + (b - a) * sx + (c + (d - c) * sx - (a + (b - a) * sx)) * sy;
}

function fbm2(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise(u, v, p, seed + i * 53) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function configureTexture<T extends THREE.Texture>(
  tex: T,
  isColor: boolean,
  aniso: number,
  repeatX = 1,
  repeatY = 1,
): T {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, aniso);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an OpenGL tangent-space normal map from a tileable scalar height field [0..1].
 */
function heightToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  aniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx]!;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Sobel filter for crisp micro-relief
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
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return configureTexture(tex, false, aniso, repeatX, repeatY);
}

function buildTimberPBR(aniso: number): PbrMapSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbm2(u, v, 4, 3, 17) * 0.12;
      const ring = Math.sin((u * 14 + warp * 10) * Math.PI * 2) * 0.5 + 0.5;
      const fiber = fbm2(u * 4, v * 0.5, 8, 3, 91);
      const splitNoise = fbm2(u * 3, v * 0.35, 6, 2, 211);
      const crack = splitNoise < 0.18 ? (0.18 - splitNoise) / 0.18 : 0;
      const moss = fbm2(u, v, 3, 2, 307);

      const h = Math.max(0, Math.min(1, 0.55 + ring * 0.18 + (fiber - 0.5) * 0.3 - crack * 0.65));
      height[y * size + x] = h;

      // Aged dark chestnut/oak with damp earth variation
      let rr = 66 + ring * 26 + (fiber - 0.5) * 28 - crack * 44;
      let gg = 44 + ring * 17 + (fiber - 0.5) * 18 - crack * 31;
      let bb = 27 + ring * 10 + (fiber - 0.5) * 12 - crack * 20;

      if (moss > 0.7) {
        const mt = (moss - 0.7) * 1.4;
        rr = rr * (1 - mt) + 64 * mt;
        gg = gg * (1 - mt) + 74 * mt;
        bb = bb * (1 - mt) + 46 * mt;
      }

      const idx = (y * size + x) * 4;
      cImg.data[idx] = clampByte(rr);
      cImg.data[idx + 1] = clampByte(gg);
      cImg.data[idx + 2] = clampByte(bb);
      cImg.data[idx + 3] = 255;

      const roughByte = clampByte((0.76 + (1 - ring) * 0.12 + crack * 0.14) * 255);
      rImg.data[idx] = roughByte;
      rImg.data[idx + 1] = roughByte;
      rImg.data[idx + 2] = roughByte;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: configureTexture(new THREE.CanvasTexture(colCanvas), true, aniso, 1, 2),
    normalMap: heightToNormalTexture(height, size, 3.2, aniso, 1, 2),
    roughnessMap: configureTexture(new THREE.CanvasTexture(rCanvas), false, aniso, 1, 2),
  };
}

function buildMasonryPBR(aniso: number): PbrMapSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const rows = 6;
  const cols = 4;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowF = v * rows;
    const row = Math.floor(rowF);
    const rv = rowF - row;
    const offset = row % 2 === 1 ? 0.5 : 0;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const colF = u * cols + offset;
      const col = Math.floor(colF);
      const cu = colF - col;

      const mortarNoise = fbm2(u, v, 8, 2, 41) * 0.06;
      const edgeU = Math.min(cu, 1 - cu) + mortarNoise * 0.6;
      const edgeV = Math.min(rv, 1 - rv) + mortarNoise * 0.8;
      const isMortar = Math.min(edgeU * 1.45, edgeV) < 0.075;

      const stoneSeed = hash2D(col % cols, row % rows, 907);
      const micro = fbm2(u, v, 10, 4, 155);
      const rustPatch = fbm2(u, v, 3, 2, 613);
      const lichen = fbm2(u, v, 5, 2, 773);

      const bevel = Math.min(1, Math.min(edgeU * 1.45, edgeV) / 0.19);
      const h = isMortar ? 0.1 + micro * 0.08 : 0.42 + bevel * 0.36 + (micro - 0.5) * 0.24;
      height[y * size + x] = Math.max(0, Math.min(1, h));

      let rr: number;
      let gg: number;
      let bb: number;
      let rough: number;

      if (isMortar) {
        rr = 56 + micro * 22;
        gg = 52 + micro * 19;
        bb = 45 + micro * 16;
        rough = 0.96;
      } else {
        // Warm Sierra limestone / grey-ochre granite variation per ashlar block
        const warm = stoneSeed > 0.55 ? 14 : stoneSeed < 0.2 ? -10 : 2;
        rr = 104 + (stoneSeed - 0.5) * 32 + (micro - 0.5) * 34 + warm;
        gg = 97 + (stoneSeed - 0.5) * 28 + (micro - 0.5) * 30 + warm * 0.4;
        bb = 86 + (stoneSeed - 0.5) * 24 + (micro - 0.5) * 26 - warm * 0.2;
        if (rustPatch > 0.66) {
          const rt = (rustPatch - 0.66) * 1.35;
          rr = rr * (1 - rt) + 128 * rt;
          gg = gg * (1 - rt) + 84 * rt;
          bb = bb * (1 - rt) + 52 * rt;
        }
        if (lichen > 0.74) {
          const lt = (lichen - 0.74) * 1.1;
          rr = rr * (1 - lt) + 88 * lt;
          gg = gg * (1 - lt) + 98 * lt;
          bb = bb * (1 - lt) + 64 * lt;
        }
        rough = 0.72 + (1 - micro) * 0.22;
      }

      const idx = (y * size + x) * 4;
      cImg.data[idx] = clampByte(rr);
      cImg.data[idx + 1] = clampByte(gg);
      cImg.data[idx + 2] = clampByte(bb);
      cImg.data[idx + 3] = 255;

      const rb = clampByte(rough * 255);
      rImg.data[idx] = rb;
      rImg.data[idx + 1] = rb;
      rImg.data[idx + 2] = rb;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: configureTexture(new THREE.CanvasTexture(colCanvas), true, aniso, 1, 1),
    normalMap: heightToNormalTexture(height, size, 4.4, aniso, 1, 1),
    roughnessMap: configureTexture(new THREE.CanvasTexture(rCanvas), false, aniso, 1, 1),
  };
}

function buildRustedIronPBR(aniso: number): PbrMapSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pitting = fbm2(u, v, 8, 4, 331);
      const rustMask = fbm2(u, v * 0.65, 4, 3, 503);
      const scratch = fbm2(u * 6, v * 1.4, 10, 2, 199);

      const rust = Math.max(0, Math.min(1, (rustMask - 0.5) * 2.8 + (pitting - 0.5) * 0.45));
      height[y * size + x] = 0.55 - rust * 0.28 + (scratch - 0.5) * 0.16;

      // Gunmetal forged steel blended with oxidized sienna rust
      let rr = 64 + (pitting - 0.5) * 26 + (scratch > 0.72 ? 22 : 0);
      let gg = 68 + (pitting - 0.5) * 24 + (scratch > 0.72 ? 20 : 0);
      let bb = 74 + (pitting - 0.5) * 26 + (scratch > 0.72 ? 18 : 0);

      rr = rr * (1 - rust) + (116 + pitting * 38) * rust;
      gg = gg * (1 - rust) + (60 + pitting * 24) * rust;
      bb = bb * (1 - rust) + (34 + pitting * 16) * rust;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = clampByte(rr);
      cImg.data[idx + 1] = clampByte(gg);
      cImg.data[idx + 2] = clampByte(bb);
      cImg.data[idx + 3] = 255;

      const rough = 0.34 + rust * 0.52 + (1 - pitting) * 0.08;
      const rb = clampByte(rough * 255);
      rImg.data[idx] = rb;
      rImg.data[idx + 1] = rb;
      rImg.data[idx + 2] = rb;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: configureTexture(new THREE.CanvasTexture(colCanvas), true, aniso, 1, 1),
    normalMap: heightToNormalTexture(height, size, 2.2, aniso, 1, 1),
    roughnessMap: configureTexture(new THREE.CanvasTexture(rCanvas), false, aniso, 1, 1),
  };
}

function buildOreGravelPBR(aniso: number): PbrMapSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbm2(u, v, 4, 3, 27);
      const pebbles = fbm2(u, v, 16, 3, 419);
      const speck = hash2D(x, y, 811);
      const damp = fbm2(u, v, 3, 2, 677);

      const h = macro * 0.35 + pebbles * 0.5 + speck * 0.15;
      height[y * size + x] = h;

      let rr = 96 + (macro - 0.5) * 34 + (pebbles - 0.5) * 38;
      let gg = 84 + (macro - 0.5) * 28 + (pebbles - 0.5) * 32;
      let bb = 68 + (macro - 0.5) * 24 + (pebbles - 0.5) * 26;

      if (speck > 0.88) {
        // Pale limestone grit chips
        rr += 36;
        gg += 33;
        bb += 28;
      } else if (speck < 0.09) {
        // Dark iron-ore flecks
        rr -= 30;
        gg -= 26;
        bb -= 22;
      }
      if (damp > 0.65) {
        rr *= 0.82;
        gg *= 0.8;
        bb *= 0.78;
      }

      const idx = (y * size + x) * 4;
      cImg.data[idx] = clampByte(rr);
      cImg.data[idx + 1] = clampByte(gg);
      cImg.data[idx + 2] = clampByte(bb);
      cImg.data[idx + 3] = 255;

      const rough = 0.86 + (1 - pebbles) * 0.12;
      const rb = clampByte(rough * 255);
      rImg.data[idx] = rb;
      rImg.data[idx + 1] = rb;
      rImg.data[idx + 2] = rb;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: configureTexture(new THREE.CanvasTexture(colCanvas), true, aniso, 2.5, 2.5),
    normalMap: heightToNormalTexture(height, size, 3.8, aniso, 2.5, 2.5),
    roughnessMap: configureTexture(new THREE.CanvasTexture(rCanvas), false, aniso, 2.5, 2.5),
  };
}

function buildCorrugatedMetalPBR(aniso: number): PbrMapSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const rib = Math.sin(u * Math.PI * 2 * 14) * 0.5 + 0.5;
      const rustNoise = fbm2(u, v, 5, 3, 281);
      const rust = Math.max(0, Math.min(1, (rustNoise - 0.52) * 2.5));
      height[y * size + x] = rib * 0.8 + 0.1 * rustNoise;

      let rr = 82 + rib * 28;
      let gg = 86 + rib * 28;
      let bb = 90 + rib * 26;
      rr = rr * (1 - rust) + 122 * rust;
      gg = gg * (1 - rust) + 66 * rust;
      bb = bb * (1 - rust) + 40 * rust;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = clampByte(rr);
      cImg.data[idx + 1] = clampByte(gg);
      cImg.data[idx + 2] = clampByte(bb);
      cImg.data[idx + 3] = 255;

      const rb = clampByte((0.46 + rust * 0.42) * 255);
      rImg.data[idx] = rb;
      rImg.data[idx + 1] = rb;
      rImg.data[idx + 2] = rb;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: configureTexture(new THREE.CanvasTexture(colCanvas), true, aniso, 2, 1),
    normalMap: heightToNormalTexture(height, size, 4.0, aniso, 2, 1),
    roughnessMap: configureTexture(new THREE.CanvasTexture(rCanvas), false, aniso, 2, 1),
  };
}

function buildPortalSignTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Dark weathered oak planks
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 256);
  bgGrad.addColorStop(0, '#2a1d13');
  bgGrad.addColorStop(0.5, '#3b281a');
  bgGrad.addColorStop(1, '#24180f');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle horizontal plank seam & wood grain lines
  for (let i = 0; i < 60; i++) {
    const gy = (i / 60) * 256;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(18, 10, 5, 0.25)' : 'rgba(120, 82, 48, 0.14)';
    ctx.lineWidth = i % 3 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(1024, gy + Math.sin(i * 1.9) * 3);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(10, 6, 3, 0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(1024, 128);
  ctx.stroke();

  // Riveted iron border plate
  ctx.strokeStyle = '#6f6559';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 1004, 236);
  ctx.strokeStyle = '#d4a652';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 976, 208);

  // Corner iron rivets
  ctx.fillStyle = '#9b8d7a';
  for (const [rx, ry] of [
    [38, 38],
    [986, 38],
    [38, 218],
    [986, 218],
    [512, 34],
    [512, 222],
  ] as const) {
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Left & right subtle crossed pickaxe emblem
  const drawPickaxeIcon = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = '#d4a652';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, 26);
    ctx.lineTo(22, -24);
    ctx.moveTo(22, 26);
    ctx.lineTo(-22, -24);
    ctx.stroke();
    ctx.strokeStyle = '#e8c87a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -10, 26, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();
    ctx.restore();
  };
  drawPickaxeIcon(108, 128);
  drawPickaxeIcon(916, 128);

  // Embossed gold typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.font = 'bold 74px Georgia, serif';
  ctx.fillText('MINA DE LA SIERRA', 515, 114);
  ctx.fillStyle = '#f2cc72';
  ctx.fillText('MINA DE LA SIERRA', 512, 110);

  ctx.fillStyle = '#cbb893';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('EXCAVACIÓN DE ORO · DIAMANTES · AMATISTAS', 512, 178);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, aniso);
  return tex;
}

function buildKioskBoardTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Dark weathered slate board
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1e2429');
  grad.addColorStop(1, '#14181c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle surface grain
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.015 + (i % 3) * 0.01})`;
    ctx.fillRect(0, (i / 40) * 256, 512, 2);
  }

  ctx.strokeStyle = '#c89b4b';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 236);

  // Status badge
  ctx.fillStyle = '#0f6a48';
  ctx.beginPath();
  ctx.roundRect(126, 26, 260, 40, 6);
  ctx.fill();
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#ecfdf5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('ABIERTA · 3D', 256, 47);

  ctx.fillStyle = '#f8e6bd';
  ctx.font = 'bold 38px Georgia, serif';
  ctx.fillText('Mina de la Sierra', 256, 114);

  ctx.fillStyle = '#d1d5db';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Cueva compartida en 1ª persona', 256, 166);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('Pica oro, diamantes y amatistas', 256, 200);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, aniso);
  return tex;
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(12, 9, 6, 0.72)');
  grad.addColorStop(0.55, 'rgba(12, 9, 6, 0.32)');
  grad.addColorStop(1, 'rgba(12, 9, 6, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getMinePbrCache(aniso: number): MinePbrCache {
  if (!cachedMinePbr) {
    cachedMinePbr = {
      timber: buildTimberPBR(aniso),
      masonry: buildMasonryPBR(aniso),
      iron: buildRustedIronPBR(aniso),
      gravel: buildOreGravelPBR(aniso),
      corrugated: buildCorrugatedMetalPBR(aniso),
      portalSign: buildPortalSignTexture(aniso),
      kioskBoard: buildKioskBoardTexture(aniso),
      contactShadow: buildContactShadowTexture(),
    };
  }
  return cachedMinePbr;
}

/**
 * Creates a detailed multi-part hanging iron & brass mining cage lantern.
 */
function createMineCageLantern(
  ironMat: THREE.Material,
  brassMat: THREE.Material,
  glassMat: THREE.Material,
  filamentMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  // Top suspension ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12), ironMat);
  ring.position.y = 0.0;
  g.add(ring);

  // Domed oxidized brass rain cap / heat vent
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.11, 10), brassMat);
  cap.position.y = -0.095;
  g.add(cap);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.04, 10), ironMat);
  collar.position.y = -0.15;
  g.add(collar);

  // Frosted warm glass chimney
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.23, 10), glassMat);
  chimney.position.y = -0.285;
  g.add(chimney);

  // Inner glowing tungsten filament / oil flame
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), filamentMat);
  core.scale.set(0.85, 1.35, 0.85);
  core.position.y = -0.29;
  g.add(core);

  // Protective iron wire cage ribs
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.26, 6), ironMat);
    rib.position.set(Math.cos(ang) * 0.12, -0.28, Math.sin(ang) * 0.12);
    g.add(rib);
  }
  const midRing = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.009, 6, 14), ironMat);
  midRing.rotation.x = Math.PI / 2;
  midRing.position.y = -0.285;
  g.add(midRing);

  // Heavy iron bottom fuel cup
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.145, 0.085, 10), ironMat);
  base.position.y = -0.43;
  g.add(base);

  return g;
}

/**
 * Creates a riveted steel-hooped oak mining barrel grounded at y = 0.
 */
function createMineBarrel(timberMat: THREE.Material, ironMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.32, 0.18),
    new THREE.Vector2(0.34, 0.42),
    new THREE.Vector2(0.32, 0.66),
    new THREE.Vector2(0.27, 0.84),
    new THREE.Vector2(0.0, 0.84),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 14), timberMat);
  g.add(body);

  for (const [hy, hr] of [
    [0.12, 0.312],
    [0.34, 0.338],
    [0.54, 0.332],
    [0.74, 0.296],
  ] as const) {
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 0.036, 14, 1, true), ironMat);
    hoop.position.y = hy;
    g.add(hoop);
  }
  return g;
}

/**
 * Creates a rugged iron pickaxe leaning cleanly from y = 0.
 */
function createMinePickaxe(handleMat: THREE.Material, ironMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.05, 8), handleMat);
  shaft.position.y = 0.525;
  g.add(shaft);

  const headShape = new THREE.Shape();
  headShape.moveTo(-0.34, -0.02);
  headShape.quadraticCurveTo(-0.18, 0.06, 0, 0.07);
  headShape.quadraticCurveTo(0.18, 0.06, 0.36, -0.04);
  headShape.lineTo(0.32, -0.07);
  headShape.quadraticCurveTo(0.15, -0.005, 0, -0.015);
  headShape.quadraticCurveTo(-0.16, -0.005, -0.32, -0.05);
  headShape.closePath();

  const headGeo = new THREE.ExtrudeGeometry(headShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  headGeo.center();
  const head = new THREE.Mesh(headGeo, ironMat);
  head.position.set(0, 0.96, 0);
  g.add(head);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.08), ironMat);
  collar.position.set(0, 0.95, 0);
  g.add(collar);
  return g;
}

export interface RealisticMineEntranceOptions {
  mountainRt: {
    rockAlbedo: THREE.Texture;
    rockBump: THREE.Texture;
    rockRough: THREE.Texture;
  };
  aniso: number;
  isSoftwareGl: boolean;
}

/**
 * Builds the overhauled PBR "Mina de la Sierra" cliffside portal entrance.
 * Grounded at local y = 0; callers add landmark labels, hit proxy, and colliders.
 */
export function createRealisticMineEntrance3D(opts: RealisticMineEntranceOptions): THREE.Group {
  const { mountainRt, aniso, isSoftwareGl } = opts;
  const pbr = getMinePbrCache(aniso);
  const castShadow = !isSoftwareGl;

  const group = new THREE.Group();
  group.name = 'mina-sierra-pbr-portal';

  // --- Shared PBR Material Library (varied roughness & metalness between neighbors) ---
  const rockFaceMat = new THREE.MeshStandardMaterial({
    color: 0x7b7267,
    map: mountainRt.rockAlbedo,
    bumpMap: mountainRt.rockBump,
    roughnessMap: mountainRt.rockRough,
    bumpScale: 0.36,
    roughness: 0.94,
    metalness: 0.02,
  });
  const darkAditRockMat = new THREE.MeshStandardMaterial({
    color: 0x201c18,
    map: mountainRt.rockAlbedo,
    bumpMap: mountainRt.rockBump,
    bumpScale: 0.42,
    roughness: 0.96,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pbr.timber.map,
    normalMap: pbr.timber.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: pbr.timber.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });
  const timberDarkMat = timberMat.clone();
  timberDarkMat.color.setHex(0xb8a38c);

  const masonryMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pbr.masonry.map,
    normalMap: pbr.masonry.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: pbr.masonry.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });
  const copingStoneMat = new THREE.MeshStandardMaterial({
    color: 0xc2b9ab,
    map: pbr.masonry.map,
    normalMap: pbr.masonry.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: pbr.masonry.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pbr.iron.map,
    normalMap: pbr.iron.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: pbr.iron.roughnessMap,
    roughness: 1.0,
    metalness: 0.84,
  });
  const railSteelMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughnessMap: pbr.iron.roughnessMap,
    roughness: 0.42,
    metalness: 0.92,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc59a45,
    roughness: 0.34,
    metalness: 0.88,
  });
  const corrugatedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pbr.corrugated.map,
    normalMap: pbr.corrugated.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: pbr.corrugated.roughnessMap,
    roughness: 1.0,
    metalness: 0.68,
    side: THREE.DoubleSide,
  });
  const gravelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pbr.gravel.map,
    normalMap: pbr.gravel.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: pbr.gravel.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const lanternGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe4b3,
    emissive: 0xffa63a,
    emissiveIntensity: 1.65,
    roughness: 0.28,
    metalness: 0.0,
    transparent: true,
    opacity: 0.9,
  });
  const filamentMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });

  // ---------------------------------------------------------------------------
  // 1. Compacted Crushed-Ore Gravel Forecourt Apron (grounded seamlessly)
  // ---------------------------------------------------------------------------
  const apronShape = new THREE.Shape();
  apronShape.moveTo(-6.2, -1.8);
  apronShape.quadraticCurveTo(-6.6, 2.2, -4.8, 5.2);
  apronShape.quadraticCurveTo(0, 6.7, 4.9, 5.0);
  apronShape.quadraticCurveTo(6.4, 2.1, 6.0, -1.8);
  apronShape.closePath();

  const apronGeo = new THREE.ExtrudeGeometry(apronShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.35,
    bevelSegments: 2,
  });
  apronGeo.rotateX(Math.PI / 2);
  const apron = new THREE.Mesh(apronGeo, gravelMat);
  apron.position.set(0, 0.055, 0.2);
  apron.receiveShadow = true;
  group.add(apron);

  // Soft contact AO shadows underneath cart & prop clusters
  const cartAO = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.0),
    new THREE.MeshBasicMaterial({
      map: pbr.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  cartAO.rotation.x = -Math.PI / 2;
  cartAO.position.set(0, 0.068, 2.65);
  group.add(cartAO);

  // ---------------------------------------------------------------------------
  // 2. Sculpted Stratified Sierra Cliff Massif & Overhang
  // ---------------------------------------------------------------------------
  const cliffPlacements: Array<{
    variant: number;
    pos: [number, number, number];
    scale: [number, number, number];
    rot: [number, number, number];
  }> = [
    // Massive rear mountain core
    { variant: 0, pos: [0, 2.55, -4.1], scale: [5.4, 4.6, 3.6], rot: [0.04, 0.12, 0] },
    // Overhanging rock brow framing top of portal
    { variant: 3, pos: [0, 4.65, -0.85], scale: [3.6, 1.55, 2.0], rot: [0.22, -0.08, 0.02] },
    // Flanking heavy cliff shoulders
    { variant: 1, pos: [-4.55, 1.65, -1.65], scale: [2.85, 2.95, 2.45], rot: [0.0, 0.52, -0.05] },
    { variant: 2, pos: [4.6, 1.75, -1.55], scale: [2.95, 3.05, 2.5], rot: [0.0, -0.44, 0.04] },
    // Forward buttress boulders anchoring masonry wing walls
    { variant: 4, pos: [-5.1, 0.95, 0.7], scale: [1.55, 1.45, 1.45], rot: [0.1, 1.2, 0.05] },
    { variant: 5, pos: [5.15, 0.85, 0.85], scale: [1.45, 1.32, 1.5], rot: [-0.08, 2.4, -0.04] },
    // Upper craggy crown ridge
    { variant: 2, pos: [-2.1, 5.2, -3.1], scale: [2.6, 2.0, 2.1], rot: [0.08, 0.8, 0.1] },
    { variant: 1, pos: [2.35, 5.05, -2.95], scale: [2.5, 2.15, 2.0], rot: [-0.05, -0.9, -0.08] },
  ];

  for (const cp of cliffPlacements) {
    const mesh = new THREE.Mesh(getStratifiedRockGeometry(cp.variant, 'cliff'), rockFaceMat);
    mesh.position.set(cp.pos[0], cp.pos[1], cp.pos[2]);
    mesh.scale.set(cp.scale[0], cp.scale[1], cp.scale[2]);
    mesh.rotation.set(cp.rot[0], cp.rot[1], cp.rot[2]);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Scattered low stratified talus boulders around forecourt perimeter
  for (const [bx, bz, sx, sy, sz, ry, v] of [
    [-5.35, 2.8, 0.85, 0.55, 0.75, 0.6, 0],
    [-4.85, 4.95, 0.62, 0.38, 0.58, 1.8, 2],
    [4.85, 2.75, 0.92, 0.62, 0.82, 2.1, 1],
    [5.2, 4.25, 0.68, 0.44, 0.6, 0.9, 3],
    [3.4, 5.35, 0.52, 0.32, 0.48, 1.2, 4],
    [-2.4, 5.65, 0.46, 0.28, 0.42, 2.6, 5],
  ] as const) {
    const rock = new THREE.Mesh(getStratifiedRockGeometry(v, 'boulder'), rockFaceMat);
    rock.position.set(bx, sy * 0.34, bz);
    rock.scale.set(sx, sy, sz);
    rock.rotation.y = ry;
    rock.castShadow = castShadow;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // ---------------------------------------------------------------------------
  // 3. Dry-Stone Masonry Arched Portal Headwall & Wing Walls (Extruded Arch)
  // ---------------------------------------------------------------------------
  const portalShape = new THREE.Shape();
  portalShape.moveTo(-3.2, 0);
  portalShape.lineTo(3.2, 0);
  portalShape.lineTo(2.95, 3.35);
  portalShape.quadraticCurveTo(2.55, 4.25, 0, 4.45);
  portalShape.quadraticCurveTo(-2.55, 4.25, -2.95, 3.35);
  portalShape.closePath();

  // Horseshoe/segmental tunnel cut-out
  const archHole = new THREE.Path();
  const archHalfW = 1.62;
  const springY = 1.85;
  archHole.moveTo(-archHalfW, 0);
  archHole.lineTo(-archHalfW, springY);
  archHole.absarc(0, springY, archHalfW, Math.PI, 0, true);
  archHole.lineTo(archHalfW, 0);
  archHole.closePath();
  portalShape.holes.push(archHole);

  const headwallGeo = new THREE.ExtrudeGeometry(portalShape, {
    depth: 1.05,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  const headwall = new THREE.Mesh(headwallGeo, masonryMat);
  headwall.position.set(0, 0.0, -0.55);
  headwall.castShadow = castShadow;
  headwall.receiveShadow = true;
  group.add(headwall);

  // 13 Individually fitted wedge-shaped arch voussoir stones + protruding keystone
  const voussoirCount = 13;
  for (let i = 0; i < voussoirCount; i++) {
    const t = (i + 0.5) / voussoirCount;
    const ang = Math.PI - t * Math.PI;
    const isKey = i === Math.floor(voussoirCount / 2);
    const rMid = archHalfW + (isKey ? 0.28 : 0.22);
    const vx = Math.cos(ang) * rMid;
    const vy = springY + Math.sin(ang) * rMid;
    const stoneW = isKey ? 0.42 : 0.34;
    const stoneH = isKey ? 0.58 : 0.44;
    const stoneD = isKey ? 0.38 : 0.26;
    const vGeo = new THREE.BoxGeometry(stoneW, stoneH, stoneD);
    const vMesh = new THREE.Mesh(vGeo, isKey ? copingStoneMat : masonryMat);
    vMesh.position.set(vx, vy, isKey ? 0.58 : 0.54);
    vMesh.rotation.z = ang - Math.PI / 2;
    vMesh.castShadow = castShadow;
    vMesh.receiveShadow = true;
    group.add(vMesh);
  }

  // Battered dry-stone masonry retaining wing walls flaring outward
  for (const side of [-1, 1] as const) {
    const wallGroup = new THREE.Group();
    wallGroup.position.set(side * 2.95, 0, 0.15);
    wallGroup.rotation.y = side * -0.44;

    const wShape = new THREE.Shape();
    wShape.moveTo(0, 0);
    wShape.lineTo(side * 2.55, 0);
    wShape.lineTo(side * 2.55, 0.95);
    wShape.lineTo(side * 1.15, 2.05);
    wShape.lineTo(0, 3.05);
    wShape.closePath();

    const wGeo = new THREE.ExtrudeGeometry(wShape, {
      depth: 0.62,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    const wMesh = new THREE.Mesh(wGeo, masonryMat);
    wMesh.position.z = -0.31;
    wMesh.castShadow = castShadow;
    wMesh.receiveShadow = true;
    wallGroup.add(wMesh);

    // Sloped limestone coping cap blocks along top edge
    const copeLower = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.16, 0.8), copingStoneMat);
    copeLower.position.set(side * 1.86, 1.54, 0);
    copeLower.rotation.z = side * -0.66;
    copeLower.castShadow = castShadow;
    copeLower.receiveShadow = true;
    wallGroup.add(copeLower);

    const copeUpper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.16, 0.8), copingStoneMat);
    copeUpper.position.set(side * 0.56, 2.58, 0);
    copeUpper.rotation.z = side * -0.71;
    copeUpper.castShadow = castShadow;
    copeUpper.receiveShadow = true;
    wallGroup.add(copeUpper);

    group.add(wallGroup);
  }

  // ---------------------------------------------------------------------------
  // 4. Deep Recessed Rock Adit Tunnel Interior + Receding Timber Bents
  // ---------------------------------------------------------------------------
  const tunnelLen = 4.6;
  const tunnelArch = new THREE.Shape();
  tunnelArch.moveTo(-archHalfW - 0.1, 0);
  tunnelArch.lineTo(-archHalfW - 0.1, springY);
  tunnelArch.absarc(0, springY, archHalfW + 0.1, Math.PI, 0, true);
  tunnelArch.lineTo(archHalfW + 0.1, 0);
  // Inner cavity
  tunnelArch.lineTo(archHalfW - 0.05, 0);
  tunnelArch.lineTo(archHalfW - 0.05, springY);
  tunnelArch.absarc(0, springY, archHalfW - 0.05, 0, Math.PI, false);
  tunnelArch.lineTo(-archHalfW + 0.05, 0);
  tunnelArch.closePath();

  const tunnelLiner = new THREE.Mesh(
    new THREE.ExtrudeGeometry(tunnelArch, { depth: tunnelLen, bevelEnabled: false }),
    darkAditRockMat,
  );
  tunnelLiner.position.set(0, 0, -tunnelLen + 0.35);
  group.add(tunnelLiner);

  // Dark tunnel floor & pitch-black backstop deep inside the mountain
  const tunnelFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(archHalfW * 2.1, tunnelLen + 0.4),
    new THREE.MeshStandardMaterial({ color: 0x1e1914, roughness: 0.96, metalness: 0 }),
  );
  tunnelFloor.rotation.x = -Math.PI / 2;
  tunnelFloor.position.set(0, 0.03, -tunnelLen * 0.5 + 0.35);
  group.add(tunnelFloor);

  const deepVoid = new THREE.Mesh(
    new THREE.CircleGeometry(archHalfW + 0.15, 20),
    new THREE.MeshBasicMaterial({ color: 0x040302 }),
  );
  deepVoid.position.set(0, 1.55, -tunnelLen + 0.4);
  group.add(deepVoid);

  // 3 Receding heavy timber portal bents inside the gallery
  for (const bz of [-0.6, -1.9, -3.2]) {
    const scale = 1 - Math.abs(bz) * 0.025;
    const postH = 2.9 * scale;
    const halfSpan = 1.42 * scale;
    for (const sx of [-1, 1] as const) {
      const iPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, postH, 0.24), timberDarkMat);
      iPost.position.set(sx * halfSpan, postH * 0.5, bz);
      group.add(iPost);

      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.16), timberDarkMat);
      brace.position.set(sx * (halfSpan - 0.26), postH - 0.32, bz);
      brace.rotation.z = sx * 0.72;
      group.add(brace);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2.18, 0.26, 0.28), timberDarkMat);
    cap.position.set(0, postH + 0.04, bz);
    group.add(cap);
  }

  // Subtle warm tungsten bounce light inside portal mouth (non-shadow, single light)
  const portalGlow = new THREE.PointLight(0xffa447, isSoftwareGl ? 3.2 : 5.2, 9.5, 2);
  portalGlow.position.set(0, 2.55, 0.85);
  group.add(portalGlow);

  // ---------------------------------------------------------------------------
  // 5. Outer Bolted Heavy Timber Frame, Corrugated Canopy & Pulley Winch Hoist
  // ---------------------------------------------------------------------------
  for (const sx of [-1, 1] as const) {
    // Dressed stone footing plinth grounded flush at y = 0
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.58), copingStoneMat);
    plinth.position.set(sx * 1.88, 0.14, 1.05);
    plinth.castShadow = castShadow;
    plinth.receiveShadow = true;
    group.add(plinth);

    // Massive chamfered oak upright post
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.25, 0.36), timberMat);
    post.position.set(sx * 1.88, 1.88, 1.05);
    post.castShadow = castShadow;
    post.receiveShadow = true;
    group.add(post);

    // Diagonal 45° timber knee brace linking post to crosshead beam
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.02, 0.22), timberMat);
    knee.position.set(sx * 1.48, 3.05, 1.05);
    knee.rotation.z = sx * 0.78;
    knee.castShadow = castShadow;
    group.add(knee);

    // Heavy forged iron gusset plate & bolt heads
    const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.42), ironMat);
    gusset.position.set(sx * 1.88, 3.32, 1.05);
    group.add(gusset);
    for (const bx of [-0.12, 0.12]) {
      for (const by of [-0.1, 0.1]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.46, 6), brassMat);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(sx * 1.88 + bx, 3.32 + by, 1.05);
        group.add(bolt);
      }
    }

    // Iron base collar strap anchoring post into stone plinth
    const baseStrap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), ironMat);
    baseStrap.position.set(sx * 1.88, 0.36, 1.05);
    group.add(baseStrap);

    // Side tie beam connecting front timber frame cleanly into masonry headwall
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.92), timberMat);
    tie.position.set(sx * 1.88, 3.32, 0.56);
    tie.castShadow = castShadow;
    group.add(tie);
  }

  // Double heavy crosshead lintel beam
  const lintelMain = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.36, 0.44), timberMat);
  lintelMain.position.set(0, 3.55, 1.05);
  lintelMain.castShadow = castShadow;
  lintelMain.receiveShadow = true;
  group.add(lintelMain);

  // Sloped corrugated oxidized-iron shelter canopy over portal mouth
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(4.78, 0.09, 1.75), corrugatedMat);
  canopyRoof.position.set(0, 3.92, 0.95);
  canopyRoof.rotation.x = 0.22;
  canopyRoof.castShadow = castShadow;
  canopyRoof.receiveShadow = true;
  group.add(canopyRoof);

  // Exposed canopy timber rafters beneath corrugated iron
  for (const rx of [-1.95, -0.98, 0, 0.98, 1.95]) {
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 1.66), timberDarkMat);
    rafter.position.set(rx, 3.83, 0.95);
    rafter.rotation.x = 0.22;
    group.add(rafter);
  }

  // Overhead Forged Pulley Winch Hoist Beam extending out above cart track
  const hoistBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 1.55), timberMat);
  hoistBeam.position.set(0, 3.36, 1.48);
  hoistBeam.castShadow = castShadow;
  group.add(hoistBeam);

  const pulleyWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 14), ironMat);
  pulleyWheel.rotation.z = Math.PI / 2;
  pulleyWheel.position.set(0, 3.16, 2.02);
  group.add(pulleyWheel);

  const cableMat = new THREE.MeshStandardMaterial({ color: 0x3f362c, roughness: 0.92, metalness: 0.15 });
  const hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.78, 6), cableMat);
  hoistCable.position.set(0, 2.74, 2.02);
  group.add(hoistCable);

  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 6, 12, Math.PI * 1.4), ironMat);
  hook.position.set(0, 2.31, 2.02);
  hook.rotation.z = -Math.PI * 0.65;
  group.add(hook);

  // Carved Overhead "MINA DE LA SIERRA" Portal Signboard bolted across lintel
  const signBacking = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.86, 0.12), timberDarkMat);
  signBacking.position.set(0, 3.55, 1.32);
  signBacking.castShadow = castShadow;
  group.add(signBacking);

  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(3.26, 0.78),
    new THREE.MeshStandardMaterial({
      map: pbr.portalSign,
      roughness: 0.62,
      metalness: 0.18,
    }),
  );
  signFace.position.set(0, 3.55, 1.39);
  group.add(signFace);

  // ---------------------------------------------------------------------------
  // 6. Forged Iron Wall Brackets & Multi-Part Brass Cage Mining Lanterns
  // ---------------------------------------------------------------------------
  for (const sx of [-1, 1] as const) {
    const bracketV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), ironMat);
    bracketV.position.set(sx * 1.88, 2.66, 1.24);
    const bracketArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.36), ironMat);
    bracketArm.position.set(sx * 1.88, 2.8, 1.4);
    const bracketDiag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.04), ironMat);
    bracketDiag.position.set(sx * 1.88, 2.68, 1.33);
    bracketDiag.rotation.x = -0.75;
    group.add(bracketV, bracketArm, bracketDiag);

    const lantern = createMineCageLantern(ironMat, brassMat, lanternGlassMat, filamentMat);
    lantern.position.set(sx * 1.88, 2.75, 1.54);
    group.add(lantern);
  }

  // Deeper interior hanging lantern drawing the eye into the dark mountain
  const innerChain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), ironMat);
  innerChain.position.set(0.32, 2.72, -0.62);
  const innerLantern = createMineCageLantern(ironMat, brassMat, lanternGlassMat, filamentMat);
  innerLantern.position.set(0.32, 2.55, -0.62);
  group.add(innerChain, innerLantern);

  // ---------------------------------------------------------------------------
  // 7. Narrow-Gauge Profiled Steel Railway, Sleepers, Tie Plates & Buffer Stop
  // ---------------------------------------------------------------------------
  const trackGaugeHalf = 0.5;
  const railStartZ = -3.8;
  const railEndZ = 5.35;
  const railLen = railEndZ - railStartZ;

  // Extruded I-beam steel rail cross-section
  const railShape = new THREE.Shape();
  railShape.moveTo(-0.052, 0);
  railShape.lineTo(0.052, 0);
  railShape.lineTo(0.052, 0.02);
  railShape.lineTo(0.018, 0.032);
  railShape.lineTo(0.018, 0.088);
  railShape.lineTo(0.04, 0.1);
  railShape.lineTo(0.04, 0.125);
  railShape.lineTo(-0.04, 0.125);
  railShape.lineTo(-0.04, 0.1);
  railShape.lineTo(-0.018, 0.088);
  railShape.lineTo(-0.018, 0.032);
  railShape.lineTo(-0.052, 0.02);
  railShape.closePath();

  const railGeo = new THREE.ExtrudeGeometry(railShape, {
    depth: railLen,
    bevelEnabled: false,
  });
  const sleeperBaseY = 0.065;
  const railBaseY = sleeperBaseY + 0.038;
  const railTopY = railBaseY + 0.125;

  for (const rx of [-trackGaugeHalf, trackGaugeHalf]) {
    const rail = new THREE.Mesh(railGeo, railSteelMat);
    rail.position.set(rx, railBaseY, railStartZ);
    rail.castShadow = castShadow;
    rail.receiveShadow = true;
    group.add(rail);
  }

  // Beveled weathered timber sleepers + iron tie plates
  const sleeperCount = 13;
  for (let i = 0; i < sleeperCount; i++) {
    const sz = railStartZ + 0.35 + (i / (sleeperCount - 1)) * (railLen - 0.65);
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.082, 0.2), timberDarkMat);
    sleeper.position.set(0, sleeperBaseY, sz);
    sleeper.rotation.y = Math.sin(i * 2.1) * 0.022;
    sleeper.receiveShadow = true;
    group.add(sleeper);

    for (const rx of [-trackGaugeHalf, trackGaugeHalf]) {
      const tiePlate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.16), ironMat);
      tiePlate.position.set(rx, sleeperBaseY + 0.046, sz);
      group.add(tiePlate);
    }
  }

  // Bolted timber-and-iron buffer stop at end of rail spur
  const stopGroup = new THREE.Group();
  stopGroup.position.set(0, railBaseY, railEndZ - 0.08);
  for (const sx of [-trackGaugeHalf, trackGaugeHalf]) {
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), timberMat);
    legA.position.set(sx, 0.34, -0.18);
    legA.rotation.x = 0.42;
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), timberMat);
    legB.position.set(sx, 0.34, 0.18);
    legB.rotation.x = -0.42;
    stopGroup.add(legA, legB);
  }
  const bumperBeam = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.2, 0.16), timberMat);
  bumperBeam.position.set(0, 0.56, -0.02);
  bumperBeam.castShadow = castShadow;
  const bumperPlate = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.11, 0.04), ironMat);
  bumperPlate.position.set(0, 0.56, -0.11);
  stopGroup.add(bumperBeam, bumperPlate);
  group.add(stopGroup);

  // ---------------------------------------------------------------------------
  // 8. Hero Riveted Steel Ore Minecart (flush on rails) + Crystal Ore Mound
  // ---------------------------------------------------------------------------
  const cartGroup = new THREE.Group();
  const wheelR = 0.19;
  cartGroup.position.set(0, railTopY, 2.68);

  // 4 Flanged cast-iron spoked wheels resting exactly on railTopY
  for (const wx of [-trackGaugeHalf, trackGaugeHalf]) {
    for (const wz of [-0.54, 0.54]) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, wheelR, wz);

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.085, 16), railSteelMat);
      tire.rotation.z = Math.PI / 2;
      wGroup.add(tire);

      // Inner rail flange
      const flange = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelR + 0.04, wheelR + 0.04, 0.022, 16),
        ironMat,
      );
      flange.rotation.z = Math.PI / 2;
      flange.position.x = wx > 0 ? -0.045 : 0.045;
      wGroup.add(flange);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.11, 10), ironMat);
      hub.rotation.z = Math.PI / 2;
      wGroup.add(hub);

      cartGroup.add(wGroup);
    }
  }

  // Steel axles
  for (const wz of [-0.54, 0.54]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, trackGaugeHalf * 2.28, 10), ironMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, wheelR, wz);
    cartGroup.add(axle);
  }

  // Heavy timber chassis frame + steel end bumpers + front coupling hook
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 1.72), timberDarkMat);
  chassis.position.set(0, wheelR + 0.11, 0);
  chassis.castShadow = castShadow;
  cartGroup.add(chassis);

  for (const ez of [-0.88, 0.88]) {
    const endBar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.06), ironMat);
    endBar.position.set(0, wheelR + 0.11, ez);
    cartGroup.add(endBar);
  }
  const couplerRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 12), ironMat);
  couplerRing.rotation.x = Math.PI / 2;
  couplerRing.position.set(0, wheelR + 0.11, 0.96);
  cartGroup.add(couplerRing);

  // Authentic sloped-wall trapezoidal riveted iron hopper tub (hollow silhouette)
  const tubShape = new THREE.Shape();
  tubShape.moveTo(-0.46, 0);
  tubShape.lineTo(0.46, 0);
  tubShape.lineTo(0.66, 0.72);
  tubShape.lineTo(-0.66, 0.72);
  tubShape.closePath();

  const tubGeo = new THREE.ExtrudeGeometry(tubShape, {
    depth: 1.56,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  tubGeo.center();
  const tubMesh = new THREE.Mesh(tubGeo, ironMat);
  tubMesh.position.set(0, wheelR + 0.54, 0);
  tubMesh.castShadow = castShadow;
  tubMesh.receiveShadow = true;
  cartGroup.add(tubMesh);

  // Reinforced upper rim angle-iron band + vertical stiffener ribs
  const rimFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.065, 1.66), railSteelMat);
  rimFrame.position.set(0, wheelR + 0.91, 0);
  cartGroup.add(rimFrame);

  for (const rz of [-0.55, 0, 0.55]) {
    for (const sx of [-1, 1] as const) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.74, 0.055), railSteelMat);
      rib.position.set(sx * 0.585, wheelR + 0.54, rz);
      rib.rotation.z = sx * -0.26;
      cartGroup.add(rib);
    }
  }

  // Crushed dark slate & gold-flecked ore mound heaped inside cart
  const moundMat = new THREE.MeshStandardMaterial({
    color: 0x3b352f,
    map: mountainRt.rockAlbedo,
    bumpMap: mountainRt.rockBump,
    bumpScale: 0.3,
    roughness: 0.92,
  });
  const mound = new THREE.Mesh(getStratifiedRockGeometry(2, 'boulder'), moundMat);
  mound.position.set(0, wheelR + 0.94, 0);
  mound.scale.set(0.68, 0.3, 0.8);
  mound.castShadow = castShadow;
  cartGroup.add(mound);

  // Realistic mineral crystals (clearcoat physical sheen, restrained emissive)
  const crystalSpecs: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    scale: [number, number, number];
    color: number;
    emissive: number;
    metalness: number;
    emissiveIntensity: number;
  }> = [
    { pos: [0.04, 1.24, 0.04], rot: [0.22, 0.4, 0.15], scale: [0.16, 0.28, 0.16], color: 0xfbbf24, emissive: 0x92400e, metalness: 0.88, emissiveIntensity: 0.32 },
    { pos: [-0.26, 1.18, 0.3], rot: [-0.35, 1.1, -0.22], scale: [0.13, 0.24, 0.13], color: 0x10b981, emissive: 0x065f46, metalness: 0.2, emissiveIntensity: 0.45 },
    { pos: [0.28, 1.18, -0.22], rot: [0.42, 0.2, 0.28], scale: [0.12, 0.22, 0.12], color: 0xa855f7, emissive: 0x581c87, metalness: 0.2, emissiveIntensity: 0.42 },
    { pos: [-0.2, 1.15, -0.36], rot: [-0.25, 2.0, 0.3], scale: [0.11, 0.21, 0.11], color: 0x38bdf8, emissive: 0x075985, metalness: 0.22, emissiveIntensity: 0.4 },
    { pos: [0.24, 1.14, 0.36], rot: [0.3, -0.8, -0.28], scale: [0.13, 0.2, 0.13], color: 0xf59e0b, emissive: 0x78350f, metalness: 0.85, emissiveIntensity: 0.25 },
    { pos: [-0.04, 1.2, -0.1], rot: [0.12, 1.6, -0.18], scale: [0.11, 0.19, 0.11], color: 0xf43f5e, emissive: 0x881337, metalness: 0.18, emissiveIntensity: 0.38 },
  ];
  for (const cs of crystalSpecs) {
    const cMat = new THREE.MeshPhysicalMaterial({
      color: cs.color,
      emissive: cs.emissive,
      emissiveIntensity: cs.emissiveIntensity,
      metalness: cs.metalness,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const prism = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 1.0, 1.85, 6), cMat);
    prism.position.set(cs.pos[0], cs.pos[1], cs.pos[2]);
    prism.rotation.set(cs.rot[0], cs.rot[1], cs.rot[2]);
    prism.scale.set(cs.scale[0], cs.scale[1], cs.scale[2]);
    cartGroup.add(prism);
  }
  group.add(cartGroup);

  // ---------------------------------------------------------------------------
  // 9. Right-Side Storytelling Props: Ore Tailings, Barrels, Crate & Pickaxe
  // ---------------------------------------------------------------------------
  const propCluster = new THREE.Group();
  propCluster.position.set(2.85, 0, 2.35);

  const barrel1 = createMineBarrel(timberMat, ironMat);
  barrel1.position.set(0.0, 0, 0.0);
  barrel1.castShadow = castShadow;
  barrel1.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = castShadow;
      c.receiveShadow = true;
    }
  });
  propCluster.add(barrel1);

  const barrel2 = createMineBarrel(timberDarkMat, ironMat);
  barrel2.position.set(0.68, 0, -0.35);
  barrel2.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = castShadow;
      c.receiveShadow = true;
    }
  });
  propCluster.add(barrel2);

  // Iron-strapped wooden tool crate
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.62), timberMat);
  crate.position.set(-0.18, 0.28, 0.78);
  crate.rotation.y = 0.28;
  crate.castShadow = castShadow;
  crate.receiveShadow = true;
  propCluster.add(crate);
  const crateBand = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.06, 0.65), ironMat);
  crateBand.position.set(-0.18, 0.44, 0.78);
  crateBand.rotation.y = 0.28;
  propCluster.add(crateBand);

  // Realistic forged iron pickaxe leaning cleanly against barrel
  const pickaxe = createMinePickaxe(timberMat, railSteelMat);
  pickaxe.position.set(-0.34, 0.02, 0.14);
  pickaxe.rotation.set(0.18, 0.55, -0.32);
  propCluster.add(pickaxe);

  group.add(propCluster);

  // Spilled dark ore tailings pile + glinting gold nuggets beside right track
  const tailings = new THREE.Mesh(getStratifiedRockGeometry(3, 'boulder'), moundMat);
  tailings.position.set(2.05, 0.26, 3.85);
  tailings.scale.set(0.85, 0.46, 0.78);
  tailings.castShadow = castShadow;
  tailings.receiveShadow = true;
  group.add(tailings);

  const goldNuggetMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    emissive: 0x6b4300,
    emissiveIntensity: 0.25,
    metalness: 0.92,
    roughness: 0.22,
  });
  for (const [gx, gy, gz, gs] of [
    [-2.55, 1.48, 0.12, 0.15],
    [-2.95, 2.25, -0.05, 0.18],
    [2.75, 1.55, 0.1, 0.17],
    [2.45, 2.48, -0.25, 0.14],
    [1.82, 0.46, 3.72, 0.11],
    [2.28, 0.42, 3.98, 0.1],
  ] as const) {
    const nugget = new THREE.Mesh(new THREE.DodecahedronGeometry(gs, 0), goldNuggetMat);
    nugget.position.set(gx, gy, gz);
    nugget.scale.set(1.25, 0.75, 0.9);
    nugget.rotation.set(gx, gz, gy);
    group.add(nugget);
  }

  // Stacked spare timber shoring logs on left flank behind kiosk
  const logStack = new THREE.Group();
  logStack.position.set(-2.95, 0, 2.15);
  logStack.rotation.y = 0.22;
  for (let row = 0; row < 2; row++) {
    const count = row === 0 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.155, 2.05, 9), timberMat);
      log.rotation.x = Math.PI / 2;
      const lx = (i - (count - 1) / 2) * 0.31;
      log.position.set(lx, 0.14 + row * 0.25, 0);
      log.castShadow = castShadow;
      log.receiveShadow = true;
      logStack.add(log);
    }
  }
  const strapBand = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.56, 0.06), ironMat);
  strapBand.position.set(0, 0.26, 0.25);
  logStack.add(strapBand);
  group.add(logStack);

  // ---------------------------------------------------------------------------
  // 10. Framed Pitched-Roof Timber Information Kiosk ("ABIERTA · 3D")
  // ---------------------------------------------------------------------------
  const kiosk = new THREE.Group();
  kiosk.position.set(-4.15, 0, 4.18);
  kiosk.rotation.y = 0.36;

  for (const px of [-1.45, 1.45]) {
    const kFoot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), copingStoneMat);
    kFoot.position.set(px, 0.11, 0);
    const kPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.85, 0.16), timberMat);
    kPost.position.set(px, 1.54, 0);
    kPost.castShadow = castShadow;
    kiosk.add(kFoot, kPost);
  }
  // Framed board box
  const boardBack = new THREE.Mesh(new THREE.BoxGeometry(3.02, 1.54, 0.12), timberDarkMat);
  boardBack.position.set(0, 1.98, 0);
  boardBack.castShadow = castShadow;
  kiosk.add(boardBack);

  const boardMat = new THREE.MeshStandardMaterial({
    map: pbr.kioskBoard,
    roughness: 0.65,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const boardFront = new THREE.Mesh(new THREE.PlaneGeometry(2.84, 1.42), boardMat);
  boardFront.position.set(0, 1.98, 0.068);
  const boardRear = new THREE.Mesh(new THREE.PlaneGeometry(2.84, 1.42), boardMat);
  boardRear.position.set(0, 1.98, -0.068);
  boardRear.rotation.y = Math.PI;
  kiosk.add(boardFront, boardRear);

  // Small pitched corrugated metal kiosk roof
  for (const side of [-1, 1] as const) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.06, 0.78), corrugatedMat);
    slope.position.set(0, 2.98, side * 0.34);
    slope.rotation.x = side * 0.34;
    slope.castShadow = castShadow;
    kiosk.add(slope);
  }
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.08, 0.12), ironMat);
  ridge.position.set(0, 3.12, 0);
  kiosk.add(ridge);

  group.add(kiosk);

  return group;
}
