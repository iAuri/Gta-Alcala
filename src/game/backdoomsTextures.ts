import * as THREE from 'three';

export type BackdoomsPbrSet = {
  wallMap: THREE.CanvasTexture;
  wallNormal: THREE.CanvasTexture;
  wallRough: THREE.CanvasTexture;
  wallDamagedMap: THREE.CanvasTexture;
  wallDamagedRough: THREE.CanvasTexture;
  carpetMap: THREE.CanvasTexture;
  carpetNormal: THREE.CanvasTexture;
  carpetRough: THREE.CanvasTexture;
  ceilingMap: THREE.CanvasTexture;
  ceilingNormal: THREE.CanvasTexture;
  ceilingStainedMap: THREE.CanvasTexture;
  metalPipeMap: THREE.CanvasTexture;
  metalPipeNormal: THREE.CanvasTexture;
  metalPipeRough: THREE.CanvasTexture;
  puddleMap: THREE.CanvasTexture;
  doorMap: THREE.CanvasTexture;
  doorNormal: THREE.CanvasTexture;
  doomCuirassMap: THREE.CanvasTexture;
  doomCuirassNormal: THREE.CanvasTexture;
  doomCloakMap: THREE.CanvasTexture;
  doomCloakNormal: THREE.CanvasTexture;
  doomSteelMap: THREE.CanvasTexture;
  doomSteelNormal: THREE.CanvasTexture;
  exitSignMap: THREE.CanvasTexture;
  chestWoodMap: THREE.CanvasTexture;
  chestWoodNormal: THREE.CanvasTexture;
  chestWoodRough: THREE.CanvasTexture;
  chestIronMap: THREE.CanvasTexture;
  chestIronNormal: THREE.CanvasTexture;
  chestIronRough: THREE.CanvasTexture;
  chestGoldMap: THREE.CanvasTexture;
  chestGoldNormal: THREE.CanvasTexture;
  chestGoldRough: THREE.CanvasTexture;
  chestCoinsMap: THREE.CanvasTexture;
  chestCoinsNormal: THREE.CanvasTexture;
  chestCoinsRough: THREE.CanvasTexture;
  lockerSteelMap: THREE.CanvasTexture;
  lockerSteelNormal: THREE.CanvasTexture;
  lockerSteelRough: THREE.CanvasTexture;
  dispose: () => void;
};

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function hash2d(x: number, y: number, seed = 1337): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, scale: number, seed = 17): number {
  const sx = x / scale;
  const sy = y / scale;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(x0, y0, seed);
  const b = hash2d(x0 + 1, y0, seed);
  const c = hash2d(x0, y0 + 1, seed);
  const d = hash2d(x0 + 1, y0 + 1, seed);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

function fbm(x: number, y: number, baseScale: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let scale = baseScale;
  for (let i = 0; i < 4; i++) {
    sum += valueNoise(x, y, scale, seed + i * 31) * amp;
    scale *= 0.5;
    amp *= 0.5;
  }
  return sum;
}

function buildNormalFromHeight(height: Float32Array, w: number, h: number, strength = 2.0): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const at = (x: number, y: number) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function configureTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createBackdoomsTextures(maxAnisotropy = 8, isMobile = false): BackdoomsPbrSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const S = isMobile ? 256 : 512;
  const all: THREE.Texture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Classic aged yellowed Backrooms wallpaper (vertical stripes + retro arrow/chevron motif + damp base)
  const [wC, wCtx] = makeCanvas(S, S);
  const [wDC, wDCtx] = makeCanvas(S, S);
  const [wRC, wRCtx] = makeCanvas(S, S);
  const [wDRC, wDRCtx] = makeCanvas(S, S);
  const wHeight = new Float32Array(S * S);

  wCtx.fillStyle = '#c4ab5d';
  wCtx.fillRect(0, 0, S, S);
  wRCtx.fillStyle = '#c8c8c8';
  wRCtx.fillRect(0, 0, S, S);

  const stripes = 8;
  const sw = S / stripes;
  for (let i = 0; i < stripes; i++) {
    const x0 = i * sw;
    wCtx.fillStyle = i % 2 === 0 ? 'rgba(176,148,68,0.28)' : 'rgba(218,198,118,0.18)';
    wCtx.fillRect(x0, 0, sw, S);
    // Wallpaper seam lines
    wCtx.fillStyle = 'rgba(72,58,24,0.22)';
    wCtx.fillRect(x0, 0, Math.max(1, S * 0.004), S);
    // Classic muted chevron/diamond motif
    wCtx.strokeStyle = 'rgba(130,104,38,0.26)';
    wCtx.lineWidth = Math.max(1.5, S * 0.006);
    const rows = 8;
    const rh = S / rows;
    for (let r = 0; r < rows; r++) {
      const cy = r * rh + rh * 0.5;
      const cx = x0 + sw * 0.5;
      wCtx.beginPath();
      wCtx.moveTo(cx - sw * 0.24, cy + rh * 0.14);
      wCtx.lineTo(cx, cy - rh * 0.24);
      wCtx.lineTo(cx + sw * 0.24, cy + rh * 0.14);
      wCtx.stroke();
      wCtx.beginPath();
      wCtx.moveTo(cx, cy - rh * 0.08);
      wCtx.lineTo(cx, cy + rh * 0.22);
      wCtx.stroke();
    }
  }

  // Noise grime, vertical water streaks & bottom damp gradient
  const wImg = wCtx.getImageData(0, 0, S, S);
  const wRImg = wRCtx.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    const ny = y / S;
    const baseDamp = Math.pow(ny, 4.5) * 0.42;
    const topShade = Math.pow(1 - ny, 6.0) * 0.22;
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const g = fbm(x, y, S * 0.18, 41);
      const streak = fbm(x, y * 0.16, S * 0.05, 88);
      const fine = hash2d(x, y, 91) * 0.08;
      const dim = 1 - baseDamp - topShade - Math.max(0, streak - 0.58) * 0.5 - (g - 0.4) * 0.18;
      const p = i * 4;
      wImg.data[p] = Math.max(0, Math.min(255, wImg.data[p] * dim + fine * 14));
      wImg.data[p + 1] = Math.max(0, Math.min(255, wImg.data[p + 1] * dim + fine * 11));
      wImg.data[p + 2] = Math.max(0, Math.min(255, wImg.data[p + 2] * dim * 0.96));
      const roughVal = Math.max(
        115,
        Math.min(248, Math.round(208 - baseDamp * 90 + (g - 0.5) * 35 + fine * 18)),
      );
      wRImg.data[p] = roughVal;
      wRImg.data[p + 1] = roughVal;
      wRImg.data[p + 2] = roughVal;
      wRImg.data[p + 3] = 255;
      const seam = x % Math.round(sw) < 2 ? -0.35 : 0;
      wHeight[i] = g * 0.5 + fine + seam;
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  wRCtx.putImageData(wRImg, 0, 0);

  // Damaged / peeling wallpaper variant
  wDCtx.drawImage(wC, 0, 0);
  wDRCtx.drawImage(wRC, 0, 0);
  for (let i = 0; i < 6; i++) {
    const px = hash2d(i, 3, 211) * S * 0.8 + S * 0.1;
    const py = hash2d(i, 7, 211) * S * 0.72 + S * 0.14;
    const pr = S * (0.06 + hash2d(i, 11, 211) * 0.11);
    const grd = wDCtx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    grd.addColorStop(0, 'rgba(64, 52, 34, 0.94)');
    grd.addColorStop(0.55, 'rgba(92, 75, 42, 0.88)');
    grd.addColorStop(0.85, 'rgba(130, 108, 56, 0.45)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    wDCtx.fillStyle = grd;
    wDCtx.beginPath();
    wDCtx.ellipse(px, py, pr * 0.85, pr * 1.35, (i - 2.5) * 0.25, 0, Math.PI * 2);
    wDCtx.fill();

    // Mold & wet streak below peeling patch
    wDCtx.fillStyle = 'rgba(42, 38, 22, 0.35)';
    wDCtx.fillRect(px - pr * 0.25, py, pr * 0.5, S - py);
    wDRCtx.fillStyle = 'rgba(90,90,90,0.6)';
    wDRCtx.beginPath();
    wDRCtx.ellipse(px, py, pr * 0.7, pr * 1.15, 0, 0, Math.PI * 2);
    wDRCtx.fill();
  }
  const wNormCanvas = buildNormalFromHeight(wHeight, S, S, 2.2);

  // 2. Moist worn mustard-brown office carpet
  const [cC, cCtx] = makeCanvas(S, S);
  const [cRC, cRCtx] = makeCanvas(S, S);
  const cImg = cCtx.createImageData(S, S);
  const cRImg = cRCtx.createImageData(S, S);
  const cHeight = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const macro = fbm(x, y, S * 0.24, 307);
      const fiber = hash2d(x, y, 509);
      const weave = ((x % 4 < 2 ? 0.04 : -0.04) + (y % 3 === 0 ? -0.03 : 0.02));
      const damp = Math.max(0, macro - 0.58) * 0.65;
      const p = i * 4;
      const baseR = 132 + (macro - 0.5) * 28 + (fiber - 0.5) * 20 + weave * 80;
      const baseG = 112 + (macro - 0.5) * 24 + (fiber - 0.5) * 18 + weave * 65;
      const baseB = 58 + (macro - 0.5) * 16 + (fiber - 0.5) * 12;
      cImg.data[p] = Math.max(0, Math.min(255, baseR * (1 - damp * 0.45)));
      cImg.data[p + 1] = Math.max(0, Math.min(255, baseG * (1 - damp * 0.48)));
      cImg.data[p + 2] = Math.max(0, Math.min(255, baseB * (1 - damp * 0.42)));
      cImg.data[p + 3] = 255;

      const rv = Math.max(95, Math.min(250, Math.round(235 - damp * 125 + (fiber - 0.5) * 18)));
      cRImg.data[p] = rv;
      cRImg.data[p + 1] = rv;
      cRImg.data[p + 2] = rv;
      cRImg.data[p + 3] = 255;
      cHeight[i] = fiber * 0.55 + macro * 0.3 + weave;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  cRCtx.putImageData(cRImg, 0, 0);
  const cNormCanvas = buildNormalFromHeight(cHeight, S, S, 3.0);

  // 3. Acoustic ceiling grid tiles (clean + water-stained broken variant)
  const [tC, tCtx] = makeCanvas(S, S);
  const [tSC, tSCtx] = makeCanvas(S, S);
  const tHeight = new Float32Array(S * S);
  tCtx.fillStyle = '#c9be96';
  tCtx.fillRect(0, 0, S, S);
  const gridN = 4;
  const step = S / gridN;
  const tImg = tCtx.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const gx = x % step;
      const gy = y % step;
      const isRail = gx < 4 || gy < 4 || gx > step - 3 || gy > step - 3;
      const speckle = hash2d(x, y, 711);
      const grime = fbm(x, y, S * 0.25, 733);
      const p = i * 4;
      if (isRail) {
        tImg.data[p] = 104;
        tImg.data[p + 1] = 98;
        tImg.data[p + 2] = 82;
        tHeight[i] = 0.05;
      } else {
        const shade = 0.85 + (grime - 0.5) * 0.22 - (speckle > 0.9 ? 0.16 : 0);
        tImg.data[p] = Math.round(196 * shade);
        tImg.data[p + 1] = Math.round(184 * shade);
        tImg.data[p + 2] = Math.round(142 * shade);
        tHeight[i] = 0.65 + (speckle > 0.9 ? -0.35 : 0.05);
      }
      tImg.data[p + 3] = 255;
    }
  }
  tCtx.putImageData(tImg, 0, 0);
  const tNormCanvas = buildNormalFromHeight(tHeight, S, S, 2.5);

  tSCtx.drawImage(tC, 0, 0);
  // Water stains + missing dark void tile
  for (let s = 0; s < 3; s++) {
    const sx = hash2d(s, 2, 811) * S;
    const sy = hash2d(s, 5, 811) * S;
    const sr = S * (0.12 + hash2d(s, 9, 811) * 0.14);
    const grd = tSCtx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    grd.addColorStop(0, 'rgba(68, 56, 30, 0.72)');
    grd.addColorStop(0.65, 'rgba(110, 88, 42, 0.35)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    tSCtx.fillStyle = grd;
    tSCtx.beginPath();
    tSCtx.arc(sx, sy, sr, 0, Math.PI * 2);
    tSCtx.fill();
  }
  // One dark missing ceiling tile void exposing pipes
  tSCtx.fillStyle = '#0c0b08';
  tSCtx.fillRect(step + 5, step + 5, step - 9, step - 9);
  tSCtx.strokeStyle = '#524b3a';
  tSCtx.lineWidth = 4;
  tSCtx.beginPath();
  tSCtx.moveTo(step + 8, step + step * 0.4);
  tSCtx.lineTo(step * 2 - 8, step + step * 0.4);
  tSCtx.stroke();

  // 4. Rusted industrial metal pipe texture
  const [mC, mCtx] = makeCanvas(256, 256);
  const [mRC, mRCtx] = makeCanvas(256, 256);
  const mHeight = new Float32Array(256 * 256);
  const mImg = mCtx.createImageData(256, 256);
  const mRImg = mRCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const rust = fbm(x, y, 42, 919);
      const isRust = rust > 0.56;
      const p = i * 4;
      if (isRust) {
        mImg.data[p] = 104 + Math.round((rust - 0.56) * 140);
        mImg.data[p + 1] = 62 + Math.round((rust - 0.56) * 60);
        mImg.data[p + 2] = 36;
        mRImg.data[p] = mRImg.data[p + 1] = mRImg.data[p + 2] = 225;
      } else {
        const brushed = 96 + Math.round(hash2d(x, y >> 2, 99) * 26);
        mImg.data[p] = brushed;
        mImg.data[p + 1] = brushed + 3;
        mImg.data[p + 2] = brushed + 6;
        mRImg.data[p] = mRImg.data[p + 1] = mRImg.data[p + 2] = 95;
      }
      mImg.data[p + 3] = 255;
      mRImg.data[p + 3] = 255;
      mHeight[i] = isRust ? rust : 0.4;
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  mRCtx.putImageData(mRImg, 0, 0);
  const mNormCanvas = buildNormalFromHeight(mHeight, 256, 256, 2.0);

  // 5. Soft wet puddle decal
  const [pC, pCtx] = makeCanvas(256, 256);
  const pGrd = pCtx.createRadialGradient(128, 128, 12, 128, 128, 118);
  pGrd.addColorStop(0, 'rgba(28, 30, 22, 0.72)');
  pGrd.addColorStop(0.55, 'rgba(34, 34, 24, 0.46)');
  pGrd.addColorStop(0.85, 'rgba(42, 38, 22, 0.16)');
  pGrd.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = pGrd;
  pCtx.beginPath();
  pCtx.ellipse(128, 128, 112, 86, 0.4, 0, Math.PI * 2);
  pCtx.fill();

  // 6. Heavy Industrial Exit Door
  const [dC, dCtx] = makeCanvas(256, 512);
  const dHeight = new Float32Array(256 * 512);
  dCtx.fillStyle = '#3c4240';
  dCtx.fillRect(0, 0, 256, 512);
  // Recessed panels
  dCtx.strokeStyle = '#242927';
  dCtx.lineWidth = 8;
  dCtx.strokeRect(20, 24, 216, 210);
  dCtx.strokeRect(20, 260, 216, 224);
  // Yellow/black industrial hazard stripe at bottom
  dCtx.save();
  dCtx.beginPath();
  dCtx.rect(12, 438, 232, 46);
  dCtx.clip();
  dCtx.fillStyle = '#c49d28';
  dCtx.fillRect(12, 438, 232, 46);
  dCtx.fillStyle = '#1f2320';
  for (let hx = -40; hx < 300; hx += 36) {
    dCtx.beginPath();
    dCtx.moveTo(hx, 484);
    dCtx.lineTo(hx + 18, 484);
    dCtx.lineTo(hx + 38, 438);
    dCtx.lineTo(hx + 20, 438);
    dCtx.closePath();
    dCtx.fill();
  }
  dCtx.restore();
  // Reinforced rivets
  dCtx.fillStyle = '#606864';
  for (let ry = 32; ry < 430; ry += 42) {
    dCtx.beginPath();
    dCtx.arc(28, ry, 4, 0, Math.PI * 2);
    dCtx.arc(228, ry, 4, 0, Math.PI * 2);
    dCtx.fill();
  }
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 256; x++) {
      const border = x < 22 || x > 234 || y < 26 || (y > 234 && y < 260) || y > 482 ? 0.9 : 0.45;
      dHeight[y * 256 + x] = border + hash2d(x, y, 42) * 0.1;
    }
  }
  const dNormCanvas = buildNormalFromHeight(dHeight, 256, 512, 2.2);

  // 7. Mr. Doom PBR textures (matching dark forest-green quilted/riveted cuirass + cloak + gunmetal steel!)
  const [dcC, dcCtx] = makeCanvas(256, 256);
  const dcHeight = new Float32Array(256 * 256);
  dcCtx.fillStyle = '#152218';
  dcCtx.fillRect(0, 0, 256, 256);
  const cell = 32;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const px = gx * cell;
      const py = gy * cell;
      dcCtx.fillStyle = (gx + gy) % 2 === 0 ? '#1c2d1f' : '#17261a';
      dcCtx.fillRect(px + 3, py + 3, cell - 6, cell - 6);
      dcCtx.strokeStyle = '#364d36';
      dcCtx.lineWidth = 2;
      dcCtx.strokeRect(px + 3, py + 3, cell - 6, cell - 6);
      // Small bronze/steel square accent center rivet matching reference armor grid
      dcCtx.fillStyle = '#4e5d49';
      dcCtx.fillRect(px + cell / 2 - 4, py + cell / 2 - 4, 8, 8);
      dcCtx.fillStyle = '#73826d';
      dcCtx.fillRect(px + cell / 2 - 2, py + cell / 2 - 2, 4, 4);
    }
  }
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const lx = x % cell;
      const ly = y % cell;
      const groove = lx < 3 || lx > cell - 3 || ly < 3 || ly > cell - 3 ? 0.1 : 0.7;
      const rivet = Math.abs(lx - cell / 2) < 5 && Math.abs(ly - cell / 2) < 5 ? 0.98 : 0;
      dcHeight[y * 256 + x] = Math.max(groove, rivet) + hash2d(x, y, 77) * 0.06;
    }
  }
  const dcNormCanvas = buildNormalFromHeight(dcHeight, 256, 256, 3.0);

  // Heavy woven dark-green cloak/hood fabric
  const [dkC, dkCtx] = makeCanvas(256, 256);
  const dkHeight = new Float32Array(256 * 256);
  const dkImg = dkCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const weave = ((x % 4 < 2 ? 0.5 : -0.5) * (y % 4 < 2 ? 0.5 : -0.5)) * 0.25;
      const wear = fbm(x, y, 48, 333);
      const p = i * 4;
      dkImg.data[p] = Math.round(20 + wear * 18 + weave * 14);
      dkImg.data[p + 1] = Math.round(42 + wear * 28 + weave * 22);
      dkImg.data[p + 2] = Math.round(28 + wear * 18 + weave * 14);
      dkImg.data[p + 3] = 255;
      dkHeight[i] = 0.5 + weave + wear * 0.25;
    }
  }
  dkCtx.putImageData(dkImg, 0, 0);
  const dkNormCanvas = buildNormalFromHeight(dkHeight, 256, 256, 2.2);

  // Dark weathered gunmetal steel for mask, clasps, pauldrons, vambraces, greaves
  const [dsC, dsCtx] = makeCanvas(256, 256);
  const dsHeight = new Float32Array(256 * 256);
  const dsImg = dsCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const scratch = fbm(x * 1.8, y * 0.3, 28, 601);
      const pit = hash2d(x, y, 607);
      const base = 78 + (scratch - 0.5) * 34 + (pit - 0.5) * 14;
      const p = i * 4;
      dsImg.data[p] = Math.max(24, Math.min(180, base));
      dsImg.data[p + 1] = Math.max(28, Math.min(186, base + 4));
      dsImg.data[p + 2] = Math.max(26, Math.min(184, base + 2));
      dsImg.data[p + 3] = 255;
      dsHeight[i] = scratch * 0.65 + pit * 0.25;
    }
  }
  dsCtx.putImageData(dsImg, 0, 0);
  const dsNormCanvas = buildNormalFromHeight(dsHeight, 256, 256, 1.8);

  // Illuminated green SALIDA sign
  const [exC, exCtx] = makeCanvas(512, 160);
  exCtx.fillStyle = '#072a18';
  exCtx.fillRect(0, 0, 512, 160);
  exCtx.strokeStyle = '#34d399';
  exCtx.lineWidth = 10;
  exCtx.strokeRect(10, 10, 492, 140);
  exCtx.fillStyle = '#a7f3d0';
  exCtx.font = '800 84px "Plus Jakarta Sans", system-ui, sans-serif';
  exCtx.textAlign = 'center';
  exCtx.textBaseline = 'middle';
  exCtx.fillText('SALIDA', 256, 84);

  // 8. Treasure Chest PBR set (aged oak planks, forged iron, antique gold, heaped gold coins)
  const CS = isMobile ? 256 : 512;
  // 8a. Aged dark oak planks
  const [cwC, cwCtx] = makeCanvas(CS, CS);
  const [cwRC, cwRCtx] = makeCanvas(CS, CS);
  const cwHeight = new Float32Array(CS * CS);
  const cwImg = cwCtx.createImageData(CS, CS);
  const cwRImg = cwRCtx.createImageData(CS, CS);
  const plankCount = 5;
  const plankH = CS / plankCount;
  for (let y = 0; y < CS; y++) {
    const pIdx = Math.floor(y / plankH);
    const py = y % plankH;
    const isSeam = py < 3 || py > plankH - 3;
    const plankShift = hash2d(pIdx, 19, 412) * 18 - 9;
    for (let x = 0; x < CS; x++) {
      const i = y * CS + x;
      const grain = fbm(x * 0.45 + pIdx * 37, y * 4.2, CS * 0.14, 511 + pIdx * 7);
      const streak = Math.sin((y * 0.28 + grain * 9.5 + pIdx * 1.9)) * 0.5 + 0.5;
      const wear = fbm(x, y, CS * 0.28, 709);
      const grime = Math.max(0, wear - 0.55) * 0.5;
      const p = i * 4;
      if (isSeam) {
        cwImg.data[p] = 28;
        cwImg.data[p + 1] = 17;
        cwImg.data[p + 2] = 9;
        cwRImg.data[p] = cwRImg.data[p + 1] = cwRImg.data[p + 2] = 242;
        cwHeight[i] = 0.08;
      } else {
        const edgeShade = py < 9 || py > plankH - 9 ? 0.78 : 1.0;
        const shade = (0.76 + streak * 0.24 - grime * 0.4) * edgeShade;
        cwImg.data[p] = Math.max(18, Math.min(255, (108 + plankShift) * shade));
        cwImg.data[p + 1] = Math.max(12, Math.min(255, (68 + plankShift * 0.65) * shade));
        cwImg.data[p + 2] = Math.max(7, Math.min(255, (34 + plankShift * 0.4) * shade));
        const rv = Math.max(105, Math.min(238, Math.round(188 - streak * 32 + grime * 48)));
        cwRImg.data[p] = cwRImg.data[p + 1] = cwRImg.data[p + 2] = rv;
        cwHeight[i] = 0.55 + streak * 0.25 + grain * 0.15;
      }
      cwImg.data[p + 3] = 255;
      cwRImg.data[p + 3] = 255;
    }
  }
  cwCtx.putImageData(cwImg, 0, 0);
  cwRCtx.putImageData(cwRImg, 0, 0);
  const cwNormCanvas = buildNormalFromHeight(cwHeight, CS, CS, 3.0);

  // 8b. Forged dark iron with hammered dents & subtle rivets
  const [ciC, ciCtx] = makeCanvas(256, 256);
  const [ciRC, ciRCtx] = makeCanvas(256, 256);
  const ciHeight = new Float32Array(256 * 256);
  const ciImg = ciCtx.createImageData(256, 256);
  const ciRImg = ciRCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const hammer = fbm(x, y, 22, 823);
      const rust = fbm(x, y, 48, 827);
      const scratch = hash2d(x, y >> 1, 829);
      const edge = x < 8 || x > 247 || y < 8 || y > 247;
      const p = i * 4;
      const isRust = rust > 0.67;
      if (isRust) {
        ciImg.data[p] = 108;
        ciImg.data[p + 1] = 66;
        ciImg.data[p + 2] = 42;
        ciRImg.data[p] = ciRImg.data[p + 1] = ciRImg.data[p + 2] = 212;
      } else {
        const base = (edge ? 98 : 66) + hammer * 32 + scratch * 12;
        ciImg.data[p] = Math.round(base);
        ciImg.data[p + 1] = Math.round(base + 4);
        ciImg.data[p + 2] = Math.round(base + 7);
        const rv = Math.round((edge ? 78 : 108) + (1 - hammer) * 44);
        ciRImg.data[p] = ciRImg.data[p + 1] = ciRImg.data[p + 2] = rv;
      }
      ciImg.data[p + 3] = 255;
      ciRImg.data[p + 3] = 255;
      ciHeight[i] = hammer * 0.6 + (edge ? 0.3 : 0.1) + scratch * 0.1;
    }
  }
  ciCtx.putImageData(ciImg, 0, 0);
  ciRCtx.putImageData(ciRImg, 0, 0);
  const ciNormCanvas = buildNormalFromHeight(ciHeight, 256, 256, 2.4);

  // 8c. Brushed antique brass / gold
  const [cgC, cgCtx] = makeCanvas(256, 256);
  const [cgRC, cgRCtx] = makeCanvas(256, 256);
  const cgHeight = new Float32Array(256 * 256);
  const cgImg = cgCtx.createImageData(256, 256);
  const cgRImg = cgRCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const patina = fbm(x, y, 36, 941);
      const brush = hash2d(x, y >> 2, 947);
      const shade = 0.8 + brush * 0.18 - Math.max(0, patina - 0.6) * 0.55;
      const p = i * 4;
      cgImg.data[p] = Math.min(255, Math.round(238 * shade));
      cgImg.data[p + 1] = Math.min(255, Math.round(186 * shade));
      cgImg.data[p + 2] = Math.min(255, Math.round(68 * shade));
      cgImg.data[p + 3] = 255;
      const rv = Math.round(54 + patina * 72);
      cgRImg.data[p] = cgRImg.data[p + 1] = cgRImg.data[p + 2] = rv;
      cgRImg.data[p + 3] = 255;
      cgHeight[i] = 0.5 + brush * 0.25 + patina * 0.25;
    }
  }
  cgCtx.putImageData(cgImg, 0, 0);
  cgRCtx.putImageData(cgRImg, 0, 0);
  const cgNormCanvas = buildNormalFromHeight(cgHeight, 256, 256, 1.8);

  // 8d. Heaped overlapping metallic gold coins bed
  const [ccC, ccCtx] = makeCanvas(256, 256);
  const [ccRC, ccRCtx] = makeCanvas(256, 256);
  const [ccHC, ccHCtx] = makeCanvas(256, 256);
  ccCtx.fillStyle = '#6f4e0d';
  ccCtx.fillRect(0, 0, 256, 256);
  ccRCtx.fillStyle = '#5a5a5a';
  ccRCtx.fillRect(0, 0, 256, 256);
  ccHCtx.fillStyle = '#202020';
  ccHCtx.fillRect(0, 0, 256, 256);
  for (let c = 0; c < 180; c++) {
    const cx = hash2d(c, 1, 1201) * 256;
    const cy = hash2d(c, 2, 1201) * 256;
    const rx = 11 + hash2d(c, 3, 1201) * 5;
    const ry = rx * (0.68 + hash2d(c, 4, 1201) * 0.32);
    const rot = hash2d(c, 5, 1201) * Math.PI;
    const bright = 0.8 + hash2d(c, 6, 1201) * 0.24;
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -24 || px > 280 || py < -24 || py > 280) continue;
        ccCtx.save();
        ccCtx.translate(px, py);
        ccCtx.rotate(rot);
        const g = ccCtx.createRadialGradient(-rx * 0.2, -ry * 0.2, 1, 0, 0, rx);
        g.addColorStop(0, `rgb(${Math.min(255, Math.round(255 * bright))},${Math.min(255, Math.round(230 * bright))},95)`);
        g.addColorStop(0.76, `rgb(${Math.min(255, Math.round(220 * bright))},${Math.min(255, Math.round(162 * bright))},34)`);
        g.addColorStop(1, '#7c510a');
        ccCtx.fillStyle = g;
        ccCtx.beginPath();
        ccCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ccCtx.fill();
        ccCtx.strokeStyle = 'rgba(255,244,180,0.65)';
        ccCtx.lineWidth = 1.6;
        ccCtx.beginPath();
        ccCtx.ellipse(0, 0, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
        ccCtx.stroke();
        ccCtx.restore();

        ccRCtx.save();
        ccRCtx.translate(px, py);
        ccRCtx.rotate(rot);
        ccRCtx.fillStyle = '#2d2d2d';
        ccRCtx.beginPath();
        ccRCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ccRCtx.fill();
        ccRCtx.restore();

        ccHCtx.save();
        ccHCtx.translate(px, py);
        ccHCtx.rotate(rot);
        ccHCtx.fillStyle = '#b4b4b4';
        ccHCtx.beginPath();
        ccHCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ccHCtx.fill();
        ccHCtx.strokeStyle = '#efefef';
        ccHCtx.lineWidth = 2;
        ccHCtx.stroke();
        ccHCtx.restore();
      }
    }
  }
  const ccHImg = ccHCtx.getImageData(0, 0, 256, 256);
  const ccHeight = new Float32Array(256 * 256);
  for (let i = 0; i < 256 * 256; i++) ccHeight[i] = ccHImg.data[i * 4] / 255;
  const ccNormCanvas = buildNormalFromHeight(ccHeight, 256, 256, 3.8);

  // 8e. Scratched olive-slate locker steel
  const [lkC, lkCtx] = makeCanvas(256, 256);
  const [lkRC, lkRCtx] = makeCanvas(256, 256);
  const lkHeight = new Float32Array(256 * 256);
  const lkImg = lkCtx.createImageData(256, 256);
  const lkRImg = lkRCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const wear = fbm(x, y, 42, 1307);
      const streak = fbm(x * 2.2, y * 0.25, 24, 1319);
      const grime = Math.max(0, y / 256 - 0.6) * 0.65;
      const scratch = hash2d(x, y >> 2, 1321) > 0.96 ? 1 : 0;
      const p = i * 4;
      const base = 58 + wear * 20 - grime * 22 + scratch * 38;
      lkImg.data[p] = Math.round(base);
      lkImg.data[p + 1] = Math.round(base + 8 + streak * 6);
      lkImg.data[p + 2] = Math.round(base + 11 + streak * 6);
      lkImg.data[p + 3] = 255;
      const rv = Math.max(68, Math.min(220, Math.round(138 - scratch * 52 + grime * 50 + (wear - 0.5) * 35)));
      lkRImg.data[p] = lkRImg.data[p + 1] = lkRImg.data[p + 2] = rv;
      lkRImg.data[p + 3] = 255;
      lkHeight[i] = 0.5 + streak * 0.2 + scratch * 0.3;
    }
  }
  lkCtx.putImageData(lkImg, 0, 0);
  lkRCtx.putImageData(lkRImg, 0, 0);
  const lkNormCanvas = buildNormalFromHeight(lkHeight, 256, 256, 2.0);

  const wallMap = reg(configureTex(wC, true, aniso, 1.5, 1));
  const wallNormal = reg(configureTex(wNormCanvas, false, aniso, 1.5, 1));
  const wallRough = reg(configureTex(wRC, false, aniso, 1.5, 1));
  const wallDamagedMap = reg(configureTex(wDC, true, aniso, 1.5, 1));
  const wallDamagedRough = reg(configureTex(wDRC, false, aniso, 1.5, 1));
  const carpetMap = reg(configureTex(cC, true, aniso, 2, 2));
  const carpetNormal = reg(configureTex(cNormCanvas, false, aniso, 2, 2));
  const carpetRough = reg(configureTex(cRC, false, aniso, 2, 2));
  const ceilingMap = reg(configureTex(tC, true, aniso, 2, 2));
  const ceilingNormal = reg(configureTex(tNormCanvas, false, aniso, 2, 2));
  const ceilingStainedMap = reg(configureTex(tSC, true, aniso, 2, 2));
  const metalPipeMap = reg(configureTex(mC, true, aniso, 2, 1));
  const metalPipeNormal = reg(configureTex(mNormCanvas, false, aniso, 2, 1));
  const metalPipeRough = reg(configureTex(mRC, false, aniso, 2, 1));
  const puddleMap = reg(configureTex(pC, true, aniso, 1, 1));
  puddleMap.wrapS = puddleMap.wrapT = THREE.ClampToEdgeWrapping;
  const doorMap = reg(configureTex(dC, true, aniso, 1, 1));
  doorMap.wrapS = doorMap.wrapT = THREE.ClampToEdgeWrapping;
  const doorNormal = reg(configureTex(dNormCanvas, false, aniso, 1, 1));
  doorNormal.wrapS = doorNormal.wrapT = THREE.ClampToEdgeWrapping;
  const doomCuirassMap = reg(configureTex(dcC, true, aniso, 1, 1));
  const doomCuirassNormal = reg(configureTex(dcNormCanvas, false, aniso, 1, 1));
  const doomCloakMap = reg(configureTex(dkC, true, aniso, 2, 2));
  const doomCloakNormal = reg(configureTex(dkNormCanvas, false, aniso, 2, 2));
  const doomSteelMap = reg(configureTex(dsC, true, aniso, 1, 1));
  const doomSteelNormal = reg(configureTex(dsNormCanvas, false, aniso, 1, 1));
  const exitSignMap = reg(configureTex(exC, true, aniso, 1, 1));
  exitSignMap.wrapS = exitSignMap.wrapT = THREE.ClampToEdgeWrapping;

  const chestWoodMap = reg(configureTex(cwC, true, aniso, 1, 1));
  const chestWoodNormal = reg(configureTex(cwNormCanvas, false, aniso, 1, 1));
  const chestWoodRough = reg(configureTex(cwRC, false, aniso, 1, 1));
  const chestIronMap = reg(configureTex(ciC, true, aniso, 1, 1));
  const chestIronNormal = reg(configureTex(ciNormCanvas, false, aniso, 1, 1));
  const chestIronRough = reg(configureTex(ciRC, false, aniso, 1, 1));
  const chestGoldMap = reg(configureTex(cgC, true, aniso, 1, 1));
  const chestGoldNormal = reg(configureTex(cgNormCanvas, false, aniso, 1, 1));
  const chestGoldRough = reg(configureTex(cgRC, false, aniso, 1, 1));
  const chestCoinsMap = reg(configureTex(ccC, true, aniso, 2, 1.3));
  const chestCoinsNormal = reg(configureTex(ccNormCanvas, false, aniso, 2, 1.3));
  const chestCoinsRough = reg(configureTex(ccRC, false, aniso, 2, 1.3));
  const lockerSteelMap = reg(configureTex(lkC, true, aniso, 1, 2));
  const lockerSteelNormal = reg(configureTex(lkNormCanvas, false, aniso, 1, 2));
  const lockerSteelRough = reg(configureTex(lkRC, false, aniso, 1, 2));

  return {
    wallMap,
    wallNormal,
    wallRough,
    wallDamagedMap,
    wallDamagedRough,
    carpetMap,
    carpetNormal,
    carpetRough,
    ceilingMap,
    ceilingNormal,
    ceilingStainedMap,
    metalPipeMap,
    metalPipeNormal,
    metalPipeRough,
    puddleMap,
    doorMap,
    doorNormal,
    doomCuirassMap,
    doomCuirassNormal,
    doomCloakMap,
    doomCloakNormal,
    doomSteelMap,
    doomSteelNormal,
    exitSignMap,
    chestWoodMap,
    chestWoodNormal,
    chestWoodRough,
    chestIronMap,
    chestIronNormal,
    chestIronRough,
    chestGoldMap,
    chestGoldNormal,
    chestGoldRough,
    chestCoinsMap,
    chestCoinsNormal,
    chestCoinsRough,
    lockerSteelMap,
    lockerSteelNormal,
    lockerSteelRough,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
