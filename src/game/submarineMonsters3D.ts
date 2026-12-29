import * as THREE from 'three';
import type { AbyssBossId, AbyssSpeciesDef } from '../shared/submarine.ts';
import type { SubmarineTexturePack } from './submarinePBR3D.ts';

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.31) * 43758.5453123;
  return n - Math.floor(n);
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

function fbm3(x: number, y: number, z: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    sum += (noise3(x * freq, y * freq, z * freq, seed + i * 17) * 2 - 1) * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum;
}

function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 3.2): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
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
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const idx = (y * w + x) * 4;
      d[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);
  return out;
}

// ---------------------------------------------------------------------------
// Cached Procedural PBR Textures for Eyes, Boss Hides & Creature Skins
// ---------------------------------------------------------------------------
interface MonsterTextureCache {
  slitEyeGold: HTMLCanvasElement;
  glassyEyeBlue: HTMLCanvasElement;
  abyssFishEye: HTMLCanvasElement;
  mawSkinCol: HTMLCanvasElement;
  mawSkinNorm: HTMLCanvasElement;
  mawSkinRough: HTMLCanvasElement;
  watcherSkinCol: HTMLCanvasElement;
  watcherSkinNorm: HTMLCanvasElement;
  watcherSkinRough: HTMLCanvasElement;
  leviathanSkinCol: HTMLCanvasElement;
  leviathanSkinNorm: HTMLCanvasElement;
  leviathanSkinRough: HTMLCanvasElement;
  finMembrane: HTMLCanvasElement;
}

let cachedMonsterCanvases: MonsterTextureCache | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function getMonsterCanvasCache(): MonsterTextureCache {
  if (cachedMonsterCanvases) return cachedMonsterCanvases;

  // 1) Golden reptilian vertical-slit eye (Fauces del Abismo!)
  const [slitEyeGold, sg] = makeCanvas(256, 256);
  {
    const rand = mulberry32(101);
    const bg = sg.createRadialGradient(128, 128, 10, 128, 128, 126);
    bg.addColorStop(0, '#fffbeb');
    bg.addColorStop(0.32, '#fde68a');
    bg.addColorStop(0.62, '#b48a4a');
    bg.addColorStop(0.84, '#473d2c');
    bg.addColorStop(1, '#121512');
    sg.fillStyle = bg;
    sg.fillRect(0, 0, 256, 256);

    // Striated iris fibers & dark veins
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      sg.strokeStyle = rand() > 0.5 ? 'rgba(92,62,24,0.34)' : 'rgba(255,251,235,0.22)';
      sg.lineWidth = 0.8 + rand() * 1.6;
      sg.beginPath();
      sg.moveTo(128 + Math.cos(a) * 18, 128 + Math.sin(a) * 18);
      sg.lineTo(128 + Math.cos(a) * (95 + rand() * 24), 128 + Math.sin(a) * (95 + rand() * 24));
      sg.stroke();
    }
    // Reddish capillary sclera veins at rim
    for (let i = 0; i < 26; i++) {
      let a = rand() * Math.PI * 2;
      let r = 124;
      sg.strokeStyle = 'rgba(120,32,26,0.45)';
      sg.lineWidth = 1.4;
      sg.beginPath();
      sg.moveTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      for (let s = 0; s < 5; s++) {
        a += (rand() - 0.5) * 0.25;
        r -= 8 + rand() * 9;
        sg.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      }
      sg.stroke();
    }
    // Razor vertical cat/reptile slit pupil
    sg.fillStyle = '#030305';
    sg.beginPath();
    sg.ellipse(128, 128, 11, 86, 0, 0, Math.PI * 2);
    sg.fill();
    // Wet glossy specular highlight
    sg.fillStyle = 'rgba(255,255,255,0.72)';
    sg.beginPath();
    sg.ellipse(98, 86, 16, 10, -0.45, 0, Math.PI * 2);
    sg.fill();
  }

  // 2) Glassy pale-blue human-like horror eye (Vigía de los Mil Ojos!)
  const [glassyEyeBlue, gg] = makeCanvas(256, 256);
  {
    const rand = mulberry32(202);
    const sc = gg.createRadialGradient(128, 128, 44, 128, 128, 128);
    sc.addColorStop(0, '#c8dbe8');
    sc.addColorStop(0.55, '#8ca8b8');
    sc.addColorStop(0.85, '#3b5060');
    sc.addColorStop(1, '#121d26');
    gg.fillStyle = sc;
    gg.fillRect(0, 0, 256, 256);

    // Bloodshot sunken sclera veins
    for (let i = 0; i < 32; i++) {
      let a = rand() * Math.PI * 2;
      let r = 126;
      gg.strokeStyle = 'rgba(84,32,42,0.5)';
      gg.lineWidth = 1.2 + rand();
      gg.beginPath();
      gg.moveTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      for (let s = 0; s < 5; s++) {
        a += (rand() - 0.5) * 0.2;
        r -= 10 + rand() * 8;
        gg.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
      }
      gg.stroke();
    }
    // Cold glacial iris
    const ir = gg.createRadialGradient(128, 128, 14, 128, 128, 66);
    ir.addColorStop(0, '#0a1929');
    ir.addColorStop(0.28, '#38bdf8');
    ir.addColorStop(0.62, '#bae6fd');
    ir.addColorStop(0.86, '#476d85');
    ir.addColorStop(1, '#10202e');
    gg.fillStyle = ir;
    gg.beginPath();
    gg.arc(128, 128, 66, 0, Math.PI * 2);
    gg.fill();

    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      gg.strokeStyle = rand() > 0.45 ? 'rgba(224,242,254,0.34)' : 'rgba(12,74,110,0.4)';
      gg.lineWidth = 1.1;
      gg.beginPath();
      gg.moveTo(128 + Math.cos(a) * 18, 128 + Math.sin(a) * 18);
      gg.lineTo(128 + Math.cos(a) * 63, 128 + Math.sin(a) * 63);
      gg.stroke();
    }
    // Dilated soulless pinpoint pupil
    gg.fillStyle = '#020508';
    gg.beginPath();
    gg.arc(128, 128, 22, 0, Math.PI * 2);
    gg.fill();
    gg.fillStyle = 'rgba(255,255,255,0.85)';
    gg.beginPath();
    gg.ellipse(104, 102, 11, 7, -0.5, 0, Math.PI * 2);
    gg.fill();
  }

  // 3) Deep-sea creature glossy milky-ring eye
  const [abyssFishEye, fg] = makeCanvas(128, 128);
  {
    const g = fg.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0, '#040608');
    g.addColorStop(0.45, '#0c1520');
    g.addColorStop(0.68, '#d9f2f7');
    g.addColorStop(0.88, '#5a8296');
    g.addColorStop(1, '#101820');
    fg.fillStyle = g;
    fg.fillRect(0, 0, 128, 128);
    fg.fillStyle = 'rgba(255,255,255,0.82)';
    fg.beginPath();
    fg.ellipse(46, 42, 9, 5, -0.5, 0, Math.PI * 2);
    fg.fill();
  }

  // 4) Boss 1: Fauces del Abismo craggy green-teal armored stone hide (512x512 PBR)
  const [mawSkinCol, mc] = makeCanvas(512, 512);
  const [mawSkinHgt, mh] = makeCanvas(512, 512);
  const [mawSkinRough, mr] = makeCanvas(512, 512);
  {
    const rand = mulberry32(303);
    mc.fillStyle = '#243c3d';
    mc.fillRect(0, 0, 512, 512);
    mh.fillStyle = '#707070';
    mh.fillRect(0, 0, 512, 512);
    mr.fillStyle = '#7a7a7a';
    mr.fillRect(0, 0, 512, 512);

    // Armored reptilian osteoderms & craggy stone plates
    for (let i = 0; i < 650; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const rw = 8 + rand() * 34;
      const rh = 6 + rand() * 26;
      const t = Math.floor(rand() * 54);
      mc.fillStyle = `rgba(${28 + t},${58 + t},${60 + t},${0.35 + rand() * 0.3})`;
      mc.beginPath();
      mc.ellipse(x, y, rw, rh, rand() * Math.PI, 0, Math.PI * 2);
      mc.fill();

      const hv = Math.floor(140 + rand() * 110);
      mh.fillStyle = `rgba(${hv},${hv},${hv},0.42)`;
      mh.beginPath();
      mh.ellipse(x, y, rw * 0.9, rh * 0.9, rand() * Math.PI, 0, Math.PI * 2);
      mh.fill();

      const rv = Math.floor(65 + rand() * 125);
      mr.fillStyle = `rgba(${rv},${rv},${rv},0.35)`;
      mr.beginPath();
      mr.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2);
      mr.fill();
    }
    // Deep furrowed wrinkle cracks & dark AO fissures
    for (let i = 0; i < 140; i++) {
      let x = rand() * 512;
      let y = rand() * 512;
      mc.strokeStyle = 'rgba(6,15,16,0.78)';
      mc.lineWidth = 2 + rand() * 4;
      mh.strokeStyle = 'rgba(14,14,14,0.88)';
      mh.lineWidth = 2.5 + rand() * 4.5;
      mc.beginPath();
      mh.beginPath();
      mc.moveTo(x, y);
      mh.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (rand() - 0.5) * 32;
        y += 8 + (rand() - 0.35) * 26;
        mc.lineTo(x, y);
        mh.lineTo(x, y);
      }
      mc.stroke();
      mh.stroke();
    }
    // Pale barnacle / sea-moss crusty bumps
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 1.5 + rand() * 4.5;
      mc.fillStyle = rand() > 0.35 ? 'rgba(112,158,150,0.42)' : 'rgba(180,214,204,0.34)';
      mc.beginPath();
      mc.arc(x, y, r, 0, Math.PI * 2);
      mc.fill();
      mh.fillStyle = 'rgba(245,245,245,0.6)';
      mh.beginPath();
      mh.arc(x, y, r, 0, Math.PI * 2);
      mh.fill();
    }
  }

  // 5) Boss 2: Vigía de los Mil Ojos bruised icy-blue wet fleshy horror hide
  const [watcherSkinCol, wc] = makeCanvas(512, 512);
  const [watcherSkinHgt, wh] = makeCanvas(512, 512);
  const [watcherSkinRough, wr] = makeCanvas(512, 512);
  {
    const rand = mulberry32(404);
    wc.fillStyle = '#3b5870';
    wc.fillRect(0, 0, 512, 512);
    wh.fillStyle = '#787878';
    wh.fillRect(0, 0, 512, 512);
    wr.fillStyle = '#585858'; // slimy wet sheen!
    wr.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 580; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 8 + rand() * 34;
      const bruised = rand() > 0.65;
      wc.fillStyle = bruised
        ? `rgba(${68 + Math.floor(rand() * 30)},${48 + Math.floor(rand() * 25)},${78 + Math.floor(rand() * 35)},0.28)`
        : `rgba(${86 + Math.floor(rand() * 68)},${128 + Math.floor(rand() * 56)},${158 + Math.floor(rand() * 52)},0.25)`;
      wc.beginPath();
      wc.ellipse(x, y, r, r * (0.6 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
      wc.fill();

      const hv = Math.floor(110 + rand() * 140);
      wh.fillStyle = `rgba(${hv},${hv},${hv},0.34)`;
      wh.beginPath();
      wh.arc(x, y, r * 0.72, 0, Math.PI * 2);
      wh.fill();
    }
    // Bulging veins & fleshy folds
    for (let i = 0; i < 95; i++) {
      let x = rand() * 512;
      let y = rand() * 512;
      wc.strokeStyle = 'rgba(26,38,54,0.58)';
      wc.lineWidth = 1.6 + rand() * 3.2;
      wh.strokeStyle = 'rgba(228,228,228,0.65)';
      wh.lineWidth = 2 + rand() * 3;
      wc.beginPath();
      wh.beginPath();
      wc.moveTo(x, y);
      wh.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (rand() - 0.5) * 44;
        y += (rand() - 0.5) * 44;
        wc.lineTo(x, y);
        wh.lineTo(x, y);
      }
      wc.stroke();
      wh.stroke();
    }
  }

  // 6) Boss 3: Leviatán Pálido ghostly pleated whale-eel hide
  const [leviathanSkinCol, lc] = makeCanvas(512, 512);
  const [leviathanSkinHgt, lh] = makeCanvas(512, 512);
  const [leviathanSkinRough, lr] = makeCanvas(512, 512);
  {
    const rand = mulberry32(505);
    const bg = lc.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#c8dbd4');
    bg.addColorStop(0.55, '#8ca89f');
    bg.addColorStop(1, '#4c6662');
    lc.fillStyle = bg;
    lc.fillRect(0, 0, 512, 512);
    lh.fillStyle = '#808080';
    lh.fillRect(0, 0, 512, 512);
    lr.fillStyle = '#525252';
    lr.fillRect(0, 0, 512, 512);

    // Thick pleated ventral whale throat grooves
    for (let x = 0; x < 512; x += 26) {
      lc.strokeStyle = 'rgba(30,48,46,0.42)';
      lc.lineWidth = 7;
      lh.strokeStyle = 'rgba(20,20,20,0.78)';
      lh.lineWidth = 8;
      lc.beginPath();
      lh.beginPath();
      for (let y = 0; y <= 512; y += 32) {
        const wob = Math.sin(y * 0.025 + x * 0.1) * 5;
        if (y === 0) {
          lc.moveTo(x + wob, y);
          lh.moveTo(x + wob, y);
        } else {
          lc.lineTo(x + wob, y);
          lh.lineTo(x + wob, y);
        }
      }
      lc.stroke();
      lh.stroke();
    }
    // Mottled corpse-white blotches & harpoon battle scars
    for (let i = 0; i < 280; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 6 + rand() * 26;
      lc.fillStyle = rand() > 0.4 ? 'rgba(220,238,232,0.16)' : 'rgba(38,56,54,0.18)';
      lc.beginPath();
      lc.arc(x, y, r, 0, Math.PI * 2);
      lc.fill();
    }
    for (let i = 0; i < 42; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const a = (rand() - 0.5) * 1.4;
      const len = 18 + rand() * 68;
      lc.strokeStyle = 'rgba(235,248,244,0.34)';
      lc.lineWidth = 1.6;
      lh.strokeStyle = 'rgba(36,36,36,0.65)';
      lh.lineWidth = 2.0;
      lc.beginPath();
      lh.beginPath();
      lc.moveTo(x, y);
      lh.moveTo(x, y);
      lc.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      lh.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      lc.stroke();
      lh.stroke();
    }
  }

  // 7) Translucent ribbed fish fin membrane alpha/albedo texture
  const [finMembrane, fmg] = makeCanvas(128, 128);
  {
    fmg.clearRect(0, 0, 128, 128);
    const g = fmg.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, 'rgba(235,245,255,0.92)');
    g.addColorStop(0.65, 'rgba(180,210,230,0.52)');
    g.addColorStop(1, 'rgba(150,190,220,0.18)');
    fmg.fillStyle = g;
    fmg.fillRect(0, 0, 128, 128);
    fmg.strokeStyle = 'rgba(255,255,255,0.72)';
    fmg.lineWidth = 2.2;
    for (let i = 0; i < 8; i++) {
      const y = 10 + i * 15;
      fmg.beginPath();
      fmg.moveTo(0, 64 + (i - 3.5) * 6);
      fmg.lineTo(128, y);
      fmg.stroke();
    }
  }

  cachedMonsterCanvases = {
    slitEyeGold,
    glassyEyeBlue,
    abyssFishEye,
    mawSkinCol,
    mawSkinNorm: heightToNormalCanvas(mawSkinHgt, 4.4),
    mawSkinRough,
    watcherSkinCol,
    watcherSkinNorm: heightToNormalCanvas(watcherSkinHgt, 3.8),
    watcherSkinRough,
    leviathanSkinCol,
    leviathanSkinNorm: heightToNormalCanvas(leviathanSkinHgt, 3.0),
    leviathanSkinRough,
    finMembrane,
  };
  return cachedMonsterCanvases;
}

function makeTex(canvas: HTMLCanvasElement, isColor: boolean, anisotropy = 4, rx = 1, ry = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (rx !== 1 || ry !== 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  t.anisotropy = Math.min(8, Math.max(1, anisotropy));
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------------------
// 1) Jagged Deformed Basalt Volcanic Trench Rock Geometries (ZERO Eggs!)
// ---------------------------------------------------------------------------
export function buildDeformedBasaltRockGeometry(seed: number, detail = 3): THREE.BufferGeometry {
  // Use Icosahedron base sculpted with angular cleavage planes, crags, terraces & overhangs
  const geo = new THREE.IcosahedronGeometry(3.2, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  // Pick 5 sharp rock fracture cutting planes for authentic angular basalt cliffs
  const rand = mulberry32(seed * 997 + 13);
  const planes: { n: THREE.Vector3; d: number }[] = [];
  for (let i = 0; i < 5; i++) {
    planes.push({
      n: new THREE.Vector3(rand() * 2 - 1, (rand() - 0.5) * 1.4, rand() * 2 - 1).normalize(),
      d: 1.55 + rand() * 1.05,
    });
  }

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x * 0.42;
    const ny = v.y * 0.36;
    const nz = v.z * 0.42;

    // Sharp ridged multifractal noise creates craggy jagged rock horns & ledges
    const n1 = Math.abs(fbm3(nx, ny, nz, seed, 3));
    const ridge = 1.0 - Math.min(1.0, n1 * 1.45);
    const n2 = fbm3(nx * 2.1, ny * 1.6, nz * 2.1, seed + 51, 3);
    const strata = Math.sin(v.y * 1.8 + n2 * 1.6) * 0.24;

    let disp = 0.62 + ridge * 0.66 + n2 * 0.38 + strata;
    // Narrow irregular base/crown tapers so silhouettes read like sharp volcanic spires
    if (v.y > 0.6) disp *= 1.0 + (v.y / 3.2) * (0.28 + ridge * 0.25);
    v.multiplyScalar(disp);

    // Slice clean angular cleavage facets
    for (const p of planes) {
      const proj = v.dot(p.n);
      if (proj > p.d) {
        v.addScaledVector(p.n, (p.d - proj) * 0.68);
      }
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function sculptOrganicGeo(geo: THREE.BufferGeometry, seed: number, amp = 0.14, freq = 1.8): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm3(v.x * freq, v.y * freq, v.z * freq, seed, 3);
    v.multiplyScalar(1 + n * amp);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// 2) Authentic Multi-Part PBR Pneumatic Harpoon Gun (Points FORWARD along +Z!)
// ---------------------------------------------------------------------------
export function createRealSpearProjectile3D(texPack: SubmarineTexturePack): THREE.Group {
  const spear = new THREE.Group();
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xdbe5ef,
    metalness: 0.96,
    roughness: 0.16,
    normalMap: texPack.hull.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x3b4856,
    metalness: 0.9,
    roughness: 0.3,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc29244,
    metalness: 0.92,
    roughness: 0.24,
  });

  // Tapered steel shaft extending along +Z (0 -> +1.65)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.56, 10), titaniumMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.78;
  spear.add(shaft);

  // Brass stabilizing tail collar & finlets
  const tailCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.14, 10), brassMat);
  tailCollar.rotation.x = Math.PI / 2;
  tailCollar.position.z = 0.08;
  spear.add(tailCollar);

  // Beveled triangular forged broadhead spear point at +Z nose
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0.34);
  bladeShape.lineTo(0.088, -0.04);
  bladeShape.lineTo(0.03, -0.01);
  bladeShape.lineTo(0, -0.14);
  bladeShape.lineTo(-0.03, -0.01);
  bladeShape.lineTo(-0.088, -0.04);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  bladeGeo.center();
  bladeGeo.rotateX(Math.PI / 2);
  const head = new THREE.Mesh(bladeGeo, titaniumMat);
  head.position.z = 1.68;
  spear.add(head);

  // Hinged double locking steel barbs
  for (const s of [-1, 1]) {
    const barb = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.24, 4), gunmetalMat);
    barb.position.set(s * 0.042, 0, 1.44);
    barb.rotation.x = -Math.PI / 2 + 0.08;
    barb.rotation.z = s * -0.48;
    spear.add(barb);
  }
  return spear;
}

export interface HarpoonGunHandles {
  root: THREE.Group;
  gunSlide: THREE.Group;
  loadedSpear: THREE.Group;
  muzzleLocal: THREE.Vector3;
}

export function buildRealPbrHarpoonGun3D(
  texPack: SubmarineTexturePack,
  useClearcoat: boolean,
): HarpoonGunHandles {
  const root = new THREE.Group();
  const gunSlide = new THREE.Group();
  root.add(gunSlide);

  const gunmetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x35404d,
    map: texPack.hull.map,
    normalMap: texPack.hull.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: texPack.hull.roughnessMap,
    metalnessMap: texPack.hull.metalnessMap,
    metalness: 0.9,
    roughness: 0.34,
    clearcoat: useClearcoat ? 0.3 : 0,
  });
  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.96,
    roughness: 0.16,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc79242,
    metalness: 0.9,
    roughness: 0.24,
    clearcoat: useClearcoat ? 0.45 : 0,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x2f2118,
    roughness: 0.76,
    metalness: 0.06,
    normalMap: texPack.rock.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.62,
    metalness: 0.04,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xb87333,
    metalness: 0.88,
    roughness: 0.28,
  });

  // 1) Heavy machined pneumatic receiver housing (rear at -Z, barrel along +Z!)
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.17, 0.56), gunmetalMat);
  receiver.position.set(0, 0, -0.02);
  gunSlide.add(receiver);

  // Rear recoil buffer buttstock & pressure collar
  const buttStock = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.19, 0.28), gripMat);
  buttStock.position.set(0, -0.04, -0.4);
  gunSlide.add(buttStock);

  // Ergonomic angled pistol grip + brass trigger guard
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.1), gripMat);
  grip.position.set(0, -0.18, -0.14);
  grip.rotation.x = 0.28;
  gunSlide.add(grip);

  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 6, 14, Math.PI), brassMat);
  guard.rotation.z = Math.PI;
  guard.position.set(0, -0.11, -0.02);
  gunSlide.add(guard);

  // 2) Fluted stainless-steel twin barrel guide rails extending straight forward (+Z!)
  for (const sx of [-0.095, 0.095]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.056, 1.38), stainlessMat);
    rail.position.set(sx, 0.02, 0.84);
    gunSlide.add(rail);
  }
  const bottomTrack = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 1.28), gunmetalMat);
  bottomTrack.position.set(0, -0.03, 0.78);
  gunSlide.add(bottomTrack);

  // Heavy muzzle yoke bridge at front tip (+Z = +1.48)
  const muzzleBridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.11), brassMat);
  muzzleBridge.position.set(0, 0.015, 1.48);
  gunSlide.add(muzzleBridge);

  // Caution industrial ring near muzzle
  const muzzleRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.08, 14),
    new THREE.MeshStandardMaterial({ map: texPack.hazard, roughness: 0.5, metalness: 0.3 }),
  );
  muzzleRing.rotation.x = Math.PI / 2;
  muzzleRing.position.set(0, -0.08, 1.08);
  gunSlide.add(muzzleRing);

  // 3) Under-barrel pressurized brass CO2 tank + braided copper hose + valve wheel
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.78, 16), brassMat);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(0, -0.12, 0.6);
  gunSlide.add(tank);

  const tankCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 8), brassMat);
  tankCap.position.set(0, -0.12, 0.99);
  gunSlide.add(tankCap);

  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, -0.12, 0.28),
    new THREE.Vector3(0.14, -0.06, 0.12),
    new THREE.Vector3(0.095, 0.0, -0.04),
  ]);
  const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 12, 0.014, 6, false), copperMat);
  gunSlide.add(hose);

  // 4) Dual high-tension crimson latex sling bands pulling toward spear notch
  for (const sx of [-1, 1]) {
    const bandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.13, 0.025, 1.48),
      new THREE.Vector3(sx * 0.085, 0.042, 0.85),
      new THREE.Vector3(sx * 0.024, 0.05, 0.22),
    ]);
    const band = new THREE.Mesh(new THREE.TubeGeometry(bandCurve, 10, 0.016, 6, false), bandMat);
    gunSlide.add(band);
  }

  // 5) Geared side winch drum with coiled braided Kevlar line
  const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.14, 16), gunmetalMat);
  winchDrum.rotation.z = Math.PI / 2;
  winchDrum.position.set(-0.145, -0.08, 0.12);
  gunSlide.add(winchDrum);

  const lineCoilMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 });
  for (let c = -2; c <= 2; c++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 6, 16), lineCoilMat);
    coil.rotation.y = Math.PI / 2;
    coil.position.set(-0.145 + c * 0.02, -0.08, 0.12);
    gunSlide.add(coil);
  }

  // 6) Top iron/holo aiming sight + subtle red laser emitter
  const sightFrame = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 18), gunmetalMat);
  sightFrame.position.set(0, 0.145, 0.15);
  gunSlide.add(sightFrame);
  const sightDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.009, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  sightDot.position.set(0, 0.145, 0.15);
  gunSlide.add(sightDot);

  // 7) Loaded Spear resting cleanly along +Z barrel track (spearhead clearly facing FORWARD!)
  const loadedSpear = createRealSpearProjectile3D(texPack);
  loadedSpear.position.set(0, 0.045, 0.04);
  gunSlide.add(loadedSpear);

  return {
    root,
    gunSlide,
    loadedSpear,
    muzzleLocal: new THREE.Vector3(0, 0.045, 1.56),
  };
}

// ---------------------------------------------------------------------------
// 3) Upgraded Sculpted PBR Fish, Creatures & Hazards
// ---------------------------------------------------------------------------
export interface CreatureParts {
  group: THREE.Group;
  tailPivot?: THREE.Object3D;
  jawPivot?: THREE.Object3D;
  lureNode?: THREE.Object3D;
  tentacles: THREE.Object3D[];
  bodyMats: (THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial)[];
}

function makeFinShape(width: number, height: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(width * 0.45, height * 0.9, width, height * 0.55);
  s.quadraticCurveTo(width * 0.85, height * 0.05, width * 0.65, -height * 0.45);
  s.quadraticCurveTo(width * 0.28, -height * 0.3, 0, -height * 0.12);
  s.closePath();
  return s;
}

function makeWetScaleMat(
  color: THREE.Color,
  texPack: SubmarineTexturePack,
  useClearcoat: boolean,
  roughness: number,
  metalness: number,
  normalScale = 0.9,
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    map: texPack.scale.map,
    normalMap: texPack.scale.normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: texPack.scale.roughnessMap,
    roughness,
    metalness,
    clearcoat: useClearcoat ? 0.85 : 0,
    clearcoatRoughness: 0.18,
  });
}

export function buildSculptedAbyssCreature3D(
  species: AbyssSpeciesDef,
  texPack: SubmarineTexturePack,
  isSoftwareGl: boolean,
  useClearcoat: boolean,
  anisotropy = 4,
): CreatureParts {
  const cc = getMonsterCanvasCache();
  const group = new THREE.Group();
  const bodyColor = new THREE.Color(species.bodyColor);
  const glowColor = new THREE.Color(species.glowColor);
  const bodyMats: (THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial)[] = [];
  const tentacles: THREE.Object3D[] = [];

  const mainMat = makeWetScaleMat(
    bodyColor,
    texPack,
    useClearcoat && species.archetype !== 'isopod',
    species.archetype === 'isopod' ? 0.54 : 0.3,
    species.archetype === 'isopod' ? 0.28 : 0.14,
    species.archetype === 'isopod' ? 1.1 : 0.85,
  );
  bodyMats.push(mainMat);

  const bellyMat = makeWetScaleMat(
    bodyColor.clone().lerp(new THREE.Color(0xa6b9c8), 0.38),
    texPack,
    useClearcoat,
    0.42,
    0.08,
    0.6,
  );
  bodyMats.push(bellyMat);

  const finTex = makeTex(cc.finMembrane, true, anisotropy);
  const finMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor.clone().lerp(glowColor, 0.22),
    map: finTex,
    transparent: true,
    opacity: 0.78,
    roughness: 0.22,
    clearcoat: useClearcoat ? 0.6 : 0,
    side: THREE.DoubleSide,
  });

  const fishEyeTex = makeTex(cc.abyssFishEye, true, anisotropy);
  const fishEyeMat = new THREE.MeshPhysicalMaterial({
    map: fishEyeTex,
    emissive: species.archetype === 'kraken' ? new THREE.Color(0xdc2626) : glowColor,
    emissiveIntensity: 0.62,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const toothMat = new THREE.MeshPhysicalMaterial({
    color: 0xeae2d2,
    roughness: 0.18,
    metalness: 0.06,
    clearcoat: useClearcoat ? 0.6 : 0,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 2.8,
    roughness: 0.15,
  });

  let tailPivot: THREE.Object3D | undefined;
  let jawPivot: THREE.Object3D | undefined;
  let lureNode: THREE.Object3D | undefined;

  if (species.archetype === 'angler') {
    const bodyGeo = sculptOrganicGeo(new THREE.SphereGeometry(0.7, 22, 16), 11, 0.16, 2.0);
    const body = new THREE.Mesh(bodyGeo, mainMat);
    body.scale.set(0.92, 0.94, 1.28);
    group.add(body);

    // Armored dorsal ridge spines
    for (let i = 0; i < 5; i++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.38 - i * 0.04, 6), toothMat);
      spine.position.set(0, 0.66 - i * 0.07, 0.28 - i * 0.24);
      spine.rotation.x = -0.4;
      group.add(spine);
    }

    // Carved brow sockets & glossy abyssal eyes
    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.045, 8, 14), mainMat);
      socket.position.set(side * 0.36, 0.29, 0.57);
      socket.rotation.y = side * 0.5;
      group.add(socket);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), fishEyeMat);
      eye.position.set(side * 0.36, 0.29, 0.56);
      eye.rotation.y = side * 0.4;
      group.add(eye);
    }

    // Cavernous lower jaw + twin rows of translucent needle fangs
    const jp = new THREE.Group();
    jp.position.set(0, -0.2, 0.34);
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.12, 10, 18, Math.PI), mainMat);
    jaw.rotation.x = Math.PI / 2 - 0.16;
    jaw.rotation.z = Math.PI;
    jp.add(jaw);
    for (let i = -4; i <= 4; i++) {
      const ang = (i / 4.4) * 1.22;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.29 + (i === 0 ? 0.07 : 0), 5), toothMat);
      tooth.position.set(Math.sin(ang) * 0.44, 0.15, Math.cos(ang) * 0.42 - 0.02);
      tooth.rotation.x = -0.26;
      jp.add(tooth);
    }
    group.add(jp);
    jawPivot = jp;

    for (let i = -4; i <= 4; i++) {
      const ang = (i / 4.4) * 1.22;
      const ut = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.24, 5), toothMat);
      ut.position.set(Math.sin(ang) * 0.44, -0.02, 0.6 + Math.cos(ang) * 0.2);
      ut.rotation.x = Math.PI + 0.2;
      group.add(ut);
    }

    // Sculpted curving illicium lantern lure
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.58, 0.15),
      new THREE.Vector3(0, 1.12, 0.4),
      new THREE.Vector3(0, 0.96, 1.05),
      new THREE.Vector3(0, 0.48, 1.32),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(stalkCurve, 16, 0.03, 7, false), mainMat));

    const escaGroup = new THREE.Group();
    escaGroup.position.set(0, 0.44, 1.32);
    escaGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), glowMat));
    escaGroup.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8),
        new THREE.MeshBasicMaterial({
          color: glowColor,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    if (!isSoftwareGl) escaGroup.add(new THREE.PointLight(glowColor.getHex(), 3.2, 8, 2));
    group.add(escaGroup);
    lureNode = escaGroup;

    // Translucent ribbed pectoral fins + caudal tail fin
    const pFinGeo = new THREE.ShapeGeometry(makeFinShape(0.66, 0.44));
    for (const side of [-1, 1]) {
      const pec = new THREE.Mesh(pFinGeo, finMat);
      pec.position.set(side * 0.6, -0.06, 0.06);
      pec.rotation.y = side > 0 ? 0.35 : Math.PI - 0.35;
      group.add(pec);
    }
    const tp = new THREE.Group();
    tp.position.set(0, 0, -0.88);
    const tail = new THREE.Mesh(new THREE.ShapeGeometry(makeFinShape(0.95, 0.72)), finMat);
    tail.rotation.y = Math.PI / 2;
    tp.add(tail);
    group.add(tp);
    tailPivot = tp;
  } else if (species.archetype === 'kraken') {
    const mantleGeo = sculptOrganicGeo(new THREE.SphereGeometry(0.96, 22, 16), 22, 0.14, 1.8);
    const mantle = new THREE.Mesh(mantleGeo, mainMat);
    mantle.scale.set(0.88, 1.42, 1.08);
    mantle.position.set(0, 0.58, -0.18);
    mantle.rotation.x = -0.22;
    group.add(mantle);

    const earGeo = new THREE.ShapeGeometry(makeFinShape(0.88, 0.65));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, finMat);
      ear.position.set(side * 0.68, 0.85, -0.3);
      ear.rotation.y = side > 0 ? 0.15 : Math.PI - 0.15;
      group.add(ear);

      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 16, 12),
        new THREE.MeshPhysicalMaterial({
          map: makeTex(cc.slitEyeGold, true, anisotropy),
          emissive: new THREE.Color(0xdc2626),
          emissiveIntensity: 0.75,
          roughness: 0.06,
          clearcoat: 1.0,
        }),
      );
      eye.position.set(side * 0.46, 0.08, 0.68);
      eye.rotation.y = side * 0.35;
      group.add(eye);
    }

    const suckerMat = new THREE.MeshStandardMaterial({ color: 0xb98d90, roughness: 0.52 });
    for (let t = 0; t < 8; t++) {
      const ang = (t / 8) * Math.PI * 2;
      const root = new THREE.Group();
      root.position.set(Math.cos(ang) * 0.48, -0.2, Math.sin(ang) * 0.36 + 0.12);
      root.userData.phase = t * 0.85;

      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(ang) * 0.35, -0.68, Math.sin(ang) * 0.25 + 0.2),
        new THREE.Vector3(Math.cos(ang) * 0.65, -1.45, Math.sin(ang) * 0.42 + 0.45),
        new THREE.Vector3(Math.cos(ang) * 0.42, -2.15, Math.sin(ang) * 0.28 + 0.72),
      ]);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(tCurve, 14, 0.11, 7, false), mainMat));
      for (let s = 1; s <= 4; s++) {
        const pt = tCurve.getPoint(s / 5);
        const sk = new THREE.Mesh(new THREE.SphereGeometry(0.065 - s * 0.008, 6, 5), s === 1 ? glowMat : suckerMat);
        sk.position.copy(pt).add(new THREE.Vector3(0, 0, 0.09));
        root.add(sk);
      }
      group.add(root);
      tentacles.push(root);
    }
    lureNode = mantle;
  } else if (species.archetype === 'ghost_jelly') {
    const bellGeo = sculptOrganicGeo(
      new THREE.SphereGeometry(0.78, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      33,
      0.1,
      2.6,
    );
    const bellMat = new THREE.MeshPhysicalMaterial({
      color: bodyColor,
      emissive: glowColor,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.72,
      roughness: 0.12,
      clearcoat: useClearcoat ? 0.95 : 0,
      clearcoatRoughness: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bell = new THREE.Mesh(bellGeo, bellMat);
    bell.scale.set(1.06, 0.96, 1.06);
    group.add(bell);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 10), glowMat);
    core.position.y = 0.25;
    group.add(core);
    if (!isSoftwareGl) {
      const jellyLight = new THREE.PointLight(glowColor.getHex(), 2.2, 6.2, 2);
      jellyLight.position.y = 0.2;
      group.add(jellyLight);
    }
    lureNode = bell;
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2;
      const root = new THREE.Group();
      root.position.set(Math.cos(a) * 0.44, 0.06, Math.sin(a) * 0.44);
      root.userData.phase = t * 0.85;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(a) * 0.14, -0.75, Math.sin(a) * 0.14),
        new THREE.Vector3(-Math.cos(a) * 0.08, -1.5, -Math.sin(a) * 0.08),
        new THREE.Vector3(Math.cos(a) * 0.1, -2.25, Math.sin(a) * 0.1),
      ]);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.032, 5, false), bellMat));
      group.add(root);
      tentacles.push(root);
    }
  } else if (species.archetype === 'vampire_squid') {
    const body = new THREE.Mesh(sculptOrganicGeo(new THREE.ConeGeometry(0.58, 1.42, 14), 44, 0.1, 2.2), mainMat);
    body.rotation.x = -Math.PI * 0.34;
    body.position.set(0, 0.28, -0.2);
    group.add(body);
    const earGeo = new THREE.ShapeGeometry(makeFinShape(0.58, 0.42));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, finMat);
      ear.position.set(side * 0.38, 0.6, -0.35);
      ear.rotation.y = side > 0 ? 0.2 : Math.PI - 0.2;
      group.add(ear);
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 14, 10),
        new THREE.MeshPhysicalMaterial({
          map: makeTex(cc.glassyEyeBlue, true, anisotropy),
          emissive: new THREE.Color(0x38bdf8),
          emissiveIntensity: 0.9,
          roughness: 0.06,
          clearcoat: 1.0,
        }),
      );
      eye.position.set(side * 0.34, 0.06, 0.46);
      eye.rotation.y = side * 0.35;
      group.add(eye);
    }
    for (let t = 0; t < 6; t++) {
      const a = (t / 6) * Math.PI * 2;
      const root = new THREE.Group();
      root.position.set(Math.cos(a) * 0.36, -0.14, Math.sin(a) * 0.28 + 0.16);
      root.userData.phase = t * 1.1;
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(a) * 0.32, -0.52, 0.28),
        new THREE.Vector3(Math.cos(a) * 0.45, -1.05, 0.42),
      ]);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.08, 6, false), mainMat));
      group.add(root);
      tentacles.push(root);
    }
  } else if (species.archetype === 'viperfish' || species.archetype === 'gulper_eel') {
    const isGulper = species.archetype === 'gulper_eel';
    const headGeo = sculptOrganicGeo(new THREE.SphereGeometry(isGulper ? 0.66 : 0.38, 18, 14), 55, 0.14, 2.2);
    const head = new THREE.Mesh(headGeo, mainMat);
    head.scale.set(0.86, isGulper ? 0.85 : 0.9, 1.5);
    head.position.set(0, 0, 0.38);
    group.add(head);

    for (let p = 0; p < 6; p++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), glowMat);
      dot.position.set(0, -0.24 + (p === 5 ? 0.1 : 0), 0.58 - p * 0.44);
      group.add(dot);
    }
    const jp = new THREE.Group();
    jp.position.set(0, -0.14, 0.54);
    for (let i = -3; i <= 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.026, isGulper ? 0.26 : 0.38, 4), toothMat);
      f.position.set(i * 0.11, 0.13, 0.34);
      f.rotation.x = -0.2;
      jp.add(f);
    }
    group.add(jp);
    jawPivot = jp;

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), fishEyeMat);
      eye.position.set(side * 0.25, 0.22, 0.74);
      group.add(eye);
    }

    const tp = new THREE.Group();
    tp.position.set(0, 0, -0.28);
    const whipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.08, 0.05, -0.95),
      new THREE.Vector3(-0.08, -0.04, -1.95),
      new THREE.Vector3(0, 0, -2.75),
    ]);
    tp.add(new THREE.Mesh(new THREE.TubeGeometry(whipCurve, 18, 0.13, 8, false), mainMat));
    const lureTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), glowMat);
    lureTip.position.set(0, 0, -2.78);
    tp.add(lureTip);
    group.add(tp);
    tailPivot = tp;
  } else if (species.archetype === 'goblin_shark') {
    const body = new THREE.Mesh(sculptOrganicGeo(new THREE.SphereGeometry(0.58, 22, 16), 66, 0.12, 2.0), mainMat);
    body.scale.set(0.76, 0.74, 2.2);
    group.add(body);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.25, 6), bellyMat);
    snout.scale.set(1.1, 0.3, 1);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.18, 1.48);
    group.add(snout);

    const jp = new THREE.Group();
    jp.position.set(0, -0.18, 0.8);
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 14, Math.PI), toothMat);
    jaw.rotation.x = Math.PI / 2;
    jp.add(jaw);
    for (let i = -3; i <= 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.14, 4), toothMat);
      f.position.set(i * 0.065, 0.05, 0.22);
      jp.add(f);
    }
    group.add(jp);
    jawPivot = jp;

    const dorsal = new THREE.Mesh(new THREE.ShapeGeometry(makeFinShape(0.68, 0.65)), finMat);
    dorsal.rotation.y = Math.PI / 2;
    dorsal.position.set(0, 0.42, -0.15);
    group.add(dorsal);

    const pFinGeo = new THREE.ShapeGeometry(makeFinShape(0.78, 0.5));
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), fishEyeMat);
      eye.position.set(side * 0.29, 0.14, 0.8);
      group.add(eye);
      const pec = new THREE.Mesh(pFinGeo, finMat);
      pec.position.set(side * 0.44, -0.16, 0.28);
      pec.rotation.y = side > 0 ? 0.35 : Math.PI - 0.35;
      group.add(pec);
    }
    const tp = new THREE.Group();
    tp.position.set(0, 0, -1.12);
    const tailFin = new THREE.Mesh(new THREE.ShapeGeometry(makeFinShape(1.15, 0.85)), finMat);
    tailFin.rotation.y = Math.PI / 2;
    tailFin.rotation.x = -0.25;
    tp.add(tailFin);
    group.add(tp);
    tailPivot = tp;
  } else if (species.archetype === 'isopod') {
    for (let i = 0; i < 7; i++) {
      const w = 0.56 - Math.abs(i - 3) * 0.072;
      const plate = new THREE.Mesh(
        sculptOrganicGeo(new THREE.CylinderGeometry(w, w * 1.08, 0.22, 14, 1, false, 0, Math.PI), 77 + i, 0.08, 3.0),
        mainMat,
      );
      plate.rotation.z = Math.PI / 2;
      plate.rotation.y = Math.PI / 2;
      plate.position.set(0, -0.04, 0.65 - i * 0.22);
      group.add(plate);
    }
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), fishEyeMat);
      eye.position.set(side * 0.28, 0.14, 0.72);
      group.add(eye);
      for (let l = 0; l < 4; l++) {
        const leg = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.46, 5), toothMat);
        leg.position.set(side * 0.48, -0.18, 0.38 - l * 0.28);
        leg.rotation.z = side * -1.18;
        group.add(leg);
      }
    }
  } else {
    // Hatchetfish with carved blade body & ribbed translucent fins
    const body = new THREE.Mesh(sculptOrganicGeo(new THREE.SphereGeometry(0.58, 18, 14), 88, 0.1, 2.5), mainMat);
    body.scale.set(0.3, 1.08, 1.24);
    group.add(body);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), fishEyeMat);
      eye.position.set(side * 0.15, 0.25, 0.44);
      group.add(eye);
    }
    for (let g = 0; g < 6; g++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), glowMat);
      p.position.set(0, -0.48, 0.38 - g * 0.16);
      group.add(p);
    }
    const tp = new THREE.Group();
    tp.position.set(0, 0, -0.62);
    const tail = new THREE.Mesh(new THREE.ShapeGeometry(makeFinShape(0.72, 0.65)), finMat);
    tail.rotation.y = Math.PI / 2;
    tp.add(tail);
    group.add(tp);
    tailPivot = tp;
  }

  group.scale.setScalar(species.scale);
  return { group, tailPivot, jawPivot, lureNode, tentacles, bodyMats };
}

export function buildSculptedBombFish3D(texPack: SubmarineTexturePack, useClearcoat: boolean): CreatureParts {
  const group = new THREE.Group();
  const bodyMats: (THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial)[] = [];

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x2b201f,
    map: texPack.hull.map,
    normalMap: texPack.hull.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: texPack.hull.roughnessMap,
    metalnessMap: texPack.hull.metalnessMap,
    roughness: 0.4,
    metalness: 0.78,
  });
  bodyMats.push(shellMat);

  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xef4444,
    emissiveIntensity: 2.75,
    roughness: 0.16,
  });
  bodyMats.push(glowMat);

  const spineMat = makeWetScaleMat(new THREE.Color(0xd6d3d1), texPack, useClearcoat, 0.3, 0.25, 0.5);
  const body = new THREE.Mesh(sculptOrganicGeo(new THREE.SphereGeometry(0.68, 22, 16), 91, 0.08, 3.0), shellMat);
  group.add(body);

  const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.048, 8, 24), glowMat);
  band1.rotation.x = Math.PI / 2;
  const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.036, 8, 24), glowMat);
  group.add(band1, band2);

  const spikeGeo = new THREE.ConeGeometry(0.088, 0.5, 6);
  const dirs = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0],
    [0.7, 0, 0.7], [-0.7, 0, 0.7], [0.7, 0, -0.7], [-0.7, 0, -0.7],
    [0, 0.7, 0.7], [0, -0.7, 0.7], [0, 0.7, -0.7], [0, -0.7, -0.7],
  ];
  const up = new THREE.Vector3(0, 1, 0);
  const tmpV = new THREE.Vector3();
  for (const [dx, dy, dz] of dirs) {
    tmpV.set(dx, dy, dz).normalize();
    const spike = new THREE.Mesh(spikeGeo, spineMat);
    spike.position.copy(tmpV).multiplyScalar(0.84);
    spike.quaternion.setFromUnitVectors(up, tmpV);
    group.add(spike);
  }
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), glowMat);
    eye.position.set(side * 0.28, 0.22, 0.62);
    group.add(eye);
  }
  const tp = new THREE.Group();
  tp.position.set(0, 0, -0.74);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 5), shellMat);
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(0.25, 1, 0.9);
  tp.add(tail);
  group.add(tp);
  group.scale.setScalar(1.06);
  return { group, tailPivot: tp, lureNode: band1, tentacles: [], bodyMats };
}

export function buildSculptedSpikeFish3D(texPack: SubmarineTexturePack, useClearcoat: boolean): CreatureParts {
  const group = new THREE.Group();
  const bodyMats: (THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial)[] = [];

  const bodyMat = makeWetScaleMat(new THREE.Color(0x2e1b44), texPack, useClearcoat, 0.34, 0.26, 0.95);
  bodyMats.push(bodyMat);

  const venomMat = new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    emissive: 0x65a30d,
    emissiveIntensity: 2.55,
    roughness: 0.16,
  });
  bodyMats.push(venomMat);

  const quillMat = new THREE.MeshStandardMaterial({ color: 0xe2dcf8, roughness: 0.22, metalness: 0.18 });
  const body = new THREE.Mesh(sculptOrganicGeo(new THREE.SphereGeometry(0.64, 22, 16), 93, 0.12, 2.8), bodyMat);
  body.scale.set(0.84, 1.02, 1.24);
  group.add(body);

  const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.044, 7, 20), venomMat);
  ridge.rotation.y = Math.PI / 2;
  ridge.scale.set(1.22, 1.02, 1.0);
  group.add(ridge);

  const quillGeo = new THREE.ConeGeometry(0.062, 0.96, 5);
  const up = new THREE.Vector3(0, 1, 0);
  const tmpV = new THREE.Vector3();
  const quillDirs = [
    [0, 1, 0.2], [0, 1, -0.3], [0, 0.85, 0.65], [0, 0.85, -0.65],
    [0, -1, 0.1], [0, -0.85, -0.5],
    [1, 0.55, 0.15], [-1, 0.55, 0.15], [1, -0.5, 0.2], [-1, -0.5, 0.2],
    [1, 0.15, -0.55], [-1, 0.15, -0.55], [0.95, 0.1, 0.55], [-0.95, 0.1, 0.55],
    [0.55, 0.85, -0.2], [-0.55, 0.85, -0.2], [0.6, -0.75, -0.25], [-0.6, -0.75, -0.25],
  ];
  for (const [dx, dy, dz] of quillDirs) {
    tmpV.set(dx, dy, dz).normalize();
    const quill = new THREE.Mesh(quillGeo, quillMat);
    quill.position.copy(tmpV).multiplyScalar(0.95);
    quill.quaternion.setFromUnitVectors(up, tmpV);
    group.add(quill);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), venomMat);
    tip.position.copy(tmpV).multiplyScalar(1.42);
    group.add(tip);
  }
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), venomMat);
    eye.position.set(side * 0.29, 0.2, 0.62);
    group.add(eye);
  }
  const tp = new THREE.Group();
  tp.position.set(0, 0, -0.82);
  const tailTop = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 4), bodyMat);
  tailTop.rotation.set(Math.PI * 0.62, 0, 0);
  tailTop.position.set(0, 0.16, -0.18);
  const tailBot = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.54, 4), bodyMat);
  tailBot.rotation.set(Math.PI * 0.38, 0, 0);
  tailBot.position.set(0, -0.14, -0.16);
  tp.add(tailTop, tailBot);
  group.add(tp);
  group.scale.setScalar(1.04);
  return { group, tailPivot: tp, lureNode: ridge, tentacles: [], bodyMats };
}

// ---------------------------------------------------------------------------
// 4) THE 3 COLOSSAL PBR HORROR SEA MONSTER BOSSES (From the 3 User References!)
// ---------------------------------------------------------------------------
export interface AbyssBossHandle {
  id: AbyssBossId;
  root: THREE.Group;
  weakSpots: THREE.Object3D[];
  weakSpotRadius: number;
  bodyRadius: number;
  jawPivot: THREE.Object3D | null;
  update: (
    elapsed: number,
    dt: number,
    aimWorld: THREE.Vector3,
    lungeCharge: number,
    stunTimer: number,
    sonarActive: boolean,
    hitFlash: number,
  ) => void;
  dispose: () => void;
}

export function buildAbyssBoss3D(
  bossId: AbyssBossId,
  texPack: SubmarineTexturePack,
  isSoftwareGl: boolean,
  anisotropy = 4,
): AbyssBossHandle {
  const cc = getMonsterCanvasCache();
  const root = new THREE.Group();
  const weakSpots: THREE.Object3D[] = [];
  const allTextures: THREE.Texture[] = [];
  const skinMats: THREE.MeshPhysicalMaterial[] = [];
  const weakMats: THREE.MeshPhysicalMaterial[] = [];
  const trackEyes: THREE.Object3D[] = [];
  const fins: { obj: THREE.Object3D; side: number }[] = [];
  let jawPivot: THREE.Object3D | null = null;
  let blowholeBubbles: THREE.Points | null = null;

  const trackTex = (t: THREE.CanvasTexture) => {
    allTextures.push(t);
    return t;
  };

  const toothMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1ebd9,
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 0.65,
  });
  const abyssMouthMat = new THREE.MeshBasicMaterial({ color: 0x020305 });
  const tmpLook = new THREE.Vector3();

  if (bossId === 'fauces-abismo') {
    // -----------------------------------------------------------------------
    // MONSTER 1: "FAUCES DEL ABISMO" (Reference image_3cde651f.png)
    // Craggy armored green-teal skull, furrowed brows, giant slit amber eyes,
    // massive gaping fang-packed maw & twin blowhole bubble jets!
    // -----------------------------------------------------------------------
    const colMap = trackTex(makeTex(cc.mawSkinCol, true, anisotropy, 2, 2));
    const normMap = trackTex(makeTex(cc.mawSkinNorm, false, anisotropy, 2, 2));
    const roughMap = trackTex(makeTex(cc.mawSkinRough, false, anisotropy, 2, 2));
    const eyeTex = trackTex(makeTex(cc.slitEyeGold, true, anisotropy));

    const hideMat = new THREE.MeshPhysicalMaterial({
      map: colMap,
      normalMap: normMap,
      normalScale: new THREE.Vector2(1.85, 1.85),
      roughnessMap: roughMap,
      roughness: 0.56,
      metalness: 0.14,
      clearcoat: 0.45,
      clearcoatRoughness: 0.32,
    });
    skinMats.push(hideMat);

    // Sculpted craggy upper cranium & flared armor cheekbones
    const craniumGeo = sculptOrganicGeo(new THREE.SphereGeometry(3.55, 32, 24), 401, 0.2, 0.85);
    const cranium = new THREE.Mesh(craniumGeo, hideMat);
    cranium.scale.set(1.38, 0.88, 1.15);
    cranium.position.set(0, 1.3, -0.8);
    root.add(cranium);

    // Heavy furrowed menacing brow ridges overhanging the golden slit eyes
    for (const s of [-1, 1]) {
      const brow = new THREE.Mesh(
        sculptOrganicGeo(new THREE.BoxGeometry(2.35, 0.92, 1.6, 8, 4, 4), 405 + s, 0.24, 1.2),
        hideMat,
      );
      brow.position.set(s * 1.85, 2.32, 2.15);
      brow.rotation.z = s * 0.28;
      brow.rotation.y = s * -0.22;
      root.add(brow);

      // Craggy armored cheek fins
      const cheek = new THREE.Mesh(
        sculptOrganicGeo(new THREE.SphereGeometry(1.75, 18, 14), 415 + s, 0.22, 1.1),
        hideMat,
      );
      cheek.scale.set(1.25, 0.85, 1.5);
      cheek.position.set(s * 3.6, 0.15, 0.3);
      root.add(cheek);

      // GIANT GOLDEN VERTICAL-SLIT EYE (WEAK SPOT!)
      const eyeMat = new THREE.MeshPhysicalMaterial({
        map: eyeTex,
        emissive: new THREE.Color(0xd99b26),
        emissiveIntensity: 0.68,
        roughness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      });
      weakMats.push(eyeMat);
      const eyeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.96, 22, 16), eyeMat);
      eyeMesh.position.set(s * 1.82, 1.48, 2.68);
      root.add(eyeMesh);
      weakSpots.push(eyeMesh);
      trackEyes.push(eyeMesh);
    }

    // Cavernous pitch-black gaping maw throat + upper fang arch
    const throat = new THREE.Mesh(new THREE.SphereGeometry(2.75, 20, 14), abyssMouthMat);
    throat.scale.set(1.38, 0.92, 0.72);
    throat.position.set(0, -0.58, 1.85);
    root.add(throat);

    // Upper jagged fang rows
    for (let i = -8; i <= 8; i++) {
      const a = (i / 8.5) * 1.18;
      const len = 0.72 + (Math.abs(i) === 3 || Math.abs(i) === 4 ? 0.52 : (i % 2 === 0 ? 0.28 : 0.08));
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.11 + (len > 1 ? 0.05 : 0), len, 6), toothMat);
      f.position.set(Math.sin(a) * 3.1, 0.32 - Math.abs(i) * 0.03, 2.15 + Math.cos(a) * 1.35);
      f.rotation.x = Math.PI + 0.14;
      f.rotation.z = Math.sin(a) * -0.15;
      root.add(f);
    }

    // Articulated massive gaping lower jaw with jagged lower fangs
    const jp = new THREE.Group();
    jp.position.set(0, -0.55, 0.1);
    const lowerLip = new THREE.Mesh(
      sculptOrganicGeo(new THREE.TorusGeometry(3.25, 0.95, 14, 24, Math.PI), 422, 0.22, 0.9),
      hideMat,
    );
    lowerLip.rotation.x = Math.PI / 2 - 0.12;
    lowerLip.rotation.z = Math.PI;
    lowerLip.position.set(0, -1.65, 0.75);
    jp.add(lowerLip);

    for (let i = -7; i <= 7; i++) {
      const a = (i / 7.5) * 1.14;
      const len = 0.65 + (Math.abs(i) === 2 || Math.abs(i) === 5 ? 0.45 : (i % 2 === 0 ? 0.18 : 0.04));
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.1, len, 6), toothMat);
      f.position.set(Math.sin(a) * 2.95, -1.2, 2.0 + Math.cos(a) * 1.25);
      f.rotation.x = -0.16;
      jp.add(f);
    }
    root.add(jp);
    jawPivot = jp;

    // Glowing oral throat core weak spot (revealed when jaws yawn wide!)
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x5eead4,
      emissive: new THREE.Color(0x14b8a6),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    weakMats.push(coreMat);
    const throatCore = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), coreMat);
    throatCore.position.set(0, -0.62, 2.35);
    root.add(throatCore);
    weakSpots.push(throatCore);

    // Massive trailing body hull disappearing into darkness
    const bodyBack = new THREE.Mesh(
      sculptOrganicGeo(new THREE.SphereGeometry(4.2, 20, 14), 430, 0.16, 0.7),
      hideMat,
    );
    bodyBack.scale.set(1.15, 0.9, 2.35);
    bodyBack.position.set(0, 0.2, -7.8);
    root.add(bodyBack);

    // Twin blowhole bubble plumes erupting upward from top of skull (just like image 1!)
    const bCount = isSoftwareGl ? 60 : 120;
    const bArr = new Float32Array(bCount * 3);
    for (let i = 0; i < bCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      bArr[i * 3] = side * (1.2 + (Math.random() - 0.5) * 0.9);
      bArr[i * 3 + 1] = 3.2 + Math.random() * 6.5;
      bArr[i * 3 + 2] = 0.8 + (Math.random() - 0.5) * 1.4;
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bArr, 3));
    blowholeBubbles = new THREE.Points(
      bGeo,
      new THREE.PointsMaterial({
        map: texPack.bubbleRing,
        size: 0.58,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    root.add(blowholeBubbles);

    if (!isSoftwareGl) {
      const rim = new THREE.PointLight(0x5eead4, 6.5, 22, 1.5);
      rim.position.set(0, 5.2, 4.2);
      root.add(rim);
    }
  } else if (bossId === 'vigia-ojos') {
    // -----------------------------------------------------------------------
    // MONSTER 2: "VIGÍA DE LOS MIL OJOS" (Reference image_afce3c4a.png)
    // Bulbous icy-blue fleshy horror mass, razor dorsal spines, ONE GIGANTIC
    // glassy central eye + 14 smaller bulging asymmetric eyes tracking player,
    // gaping lamprey jaw & clawed webbed flippers!
    // -----------------------------------------------------------------------
    const colMap = trackTex(makeTex(cc.watcherSkinCol, true, anisotropy, 2, 2));
    const normMap = trackTex(makeTex(cc.watcherSkinNorm, false, anisotropy, 2, 2));
    const roughMap = trackTex(makeTex(cc.watcherSkinRough, false, anisotropy, 2, 2));
    const eyeTex = trackTex(makeTex(cc.glassyEyeBlue, true, anisotropy));

    const fleshMat = new THREE.MeshPhysicalMaterial({
      map: colMap,
      normalMap: normMap,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: roughMap,
      roughness: 0.42,
      metalness: 0.08,
      clearcoat: 0.75,
      clearcoatRoughness: 0.22,
    });
    skinMats.push(fleshMat);

    // Bulbous deformed horror torso mass
    const mass = new THREE.Mesh(
      sculptOrganicGeo(new THREE.IcosahedronGeometry(3.85, 4), 501, 0.24, 0.78),
      fleshMat,
    );
    mass.scale.set(1.12, 1.06, 1.24);
    mass.position.set(0, 0.4, -0.8);
    root.add(mass);

    // Crown of 48 wicked pale dorsal bone spines/quills!
    const spineMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.28, metalness: 0.14 });
    const rand = mulberry32(555);
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    for (let i = 0; i < 48; i++) {
      const theta = (rand() - 0.5) * Math.PI * 1.15;
      const phi = Math.PI * 0.08 + rand() * Math.PI * 0.48;
      dir.set(Math.sin(phi) * Math.sin(theta), Math.cos(phi), -Math.abs(Math.sin(phi) * Math.cos(theta)) * 0.65).normalize();
      const len = 1.2 + rand() * 1.95;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11 + rand() * 0.08, len, 6), spineMat);
      sp.position.copy(dir).multiplyScalar(3.65).add(new THREE.Vector3(0, 0.45, -0.5));
      sp.quaternion.setFromUnitVectors(up, dir);
      root.add(sp);
    }

    // Eye material helper
    const makeWatcherEye = (rad: number, isWeak: boolean): THREE.Mesh => {
      const em = new THREE.MeshPhysicalMaterial({
        map: eyeTex,
        emissive: new THREE.Color(isWeak ? 0x38bdf8 : 0x0c4a6e),
        emissiveIntensity: isWeak ? 0.72 : 0.35,
        roughness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
      });
      if (isWeak) weakMats.push(em);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(rad, 18, 14), em);
      const lid = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.04, rad * 0.18, 8, 18), fleshMat);
      lid.position.z = -rad * 0.08;
      mesh.add(lid);
      return mesh;
    };

    // GIGANTIC CENTRAL CYCLOPS EYE (Primary weak spot!)
    const mainEye = makeWatcherEye(1.18, true);
    mainEye.position.set(0, 0.92, 3.62);
    root.add(mainEye);
    weakSpots.push(mainEye);
    trackEyes.push(mainEye);

    // 14 asymmetric bulging secondary eyes clustered across the face & cheeks!
    const eyeSpecs: [number, number, number, number, boolean][] = [
      [-1.78, 1.85, 2.75, 0.62, true],
      [1.82, 1.72, 2.72, 0.68, true],
      [0.12, 2.58, 2.52, 0.56, false],
      [-1.2, 2.72, 2.02, 0.44, false],
      [1.25, 2.68, 2.08, 0.48, false],
      [-2.52, 0.82, 2.28, 0.52, false],
      [2.48, 0.9, 2.22, 0.54, false],
      [-2.18, -0.58, 2.48, 0.48, false],
      [2.12, -0.78, 2.52, 0.58, false],
      [-3.15, 1.5, 1.55, 0.42, false],
      [3.12, 1.38, 1.48, 0.46, false],
      [-1.65, 0.35, 3.12, 0.36, false],
      [1.58, 0.28, 3.18, 0.38, false],
      [2.65, -1.52, 1.85, 0.4, false],
    ];
    for (const [ex, ey, ez, er, isWeak] of eyeSpecs) {
      const m = makeWatcherEye(er, isWeak);
      m.position.set(ex, ey, ez);
      root.add(m);
      trackEyes.push(m);
      if (isWeak) weakSpots.push(m);
    }

    // Circular lamprey-like gaping toothy maw below central eye
    const mawCenter = new THREE.Group();
    mawCenter.position.set(0, -1.25, 3.15);
    const mawHole = new THREE.Mesh(new THREE.CircleGeometry(1.48, 22), abyssMouthMat);
    mawHole.position.z = -0.15;
    mawCenter.add(mawHole);
    const mawLip = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.32, 12, 24), fleshMat);
    mawCenter.add(mawLip);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.56 + (i % 3) * 0.14, 5), toothMat);
      tooth.position.set(Math.cos(a) * 1.34, Math.sin(a) * 1.34, 0.08);
      tooth.rotation.z = a + Math.PI / 2;
      tooth.rotation.x = 0.28;
      mawCenter.add(tooth);
    }
    root.add(mawCenter);
    jawPivot = mawCenter;

    // Clawed webbed pectoral fins
    for (const s of [-1, 1]) {
      const flipper = new THREE.Group();
      flipper.position.set(s * 3.65, -1.55, 0.1);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.85, 0.45), fleshMat);
      arm.position.set(s * 0.45, -1.15, 0.35);
      arm.rotation.z = s * 0.36;
      flipper.add(arm);
      for (let c = -2; c <= 2; c++) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.15, 5), spineMat);
        claw.position.set(s * 0.72 + c * 0.24, -2.35, 0.42);
        claw.rotation.x = Math.PI - 0.18;
        flipper.add(claw);
      }
      root.add(flipper);
      fins.push({ obj: flipper, side: s });
    }

    if (!isSoftwareGl) {
      const eyeLight = new THREE.PointLight(0x7dd3fc, 6.2, 22, 1.5);
      eyeLight.position.set(0, 1.4, 5.5);
      root.add(eyeLight);
    }
  } else {
    // -----------------------------------------------------------------------
    // MONSTER 3: "LEVIATÁN PÁLIDO" (Reference image_f6fa89be.png)
    // Colossal ghostly seafoam-white whale-eel with pleated throat folds,
    // tiny soulless pitch-black eyes, MASSIVE cavernous gaping black mouth
    // lined with 64 jagged bone teeth, broad curved sweeping pectoral flippers!
    // -----------------------------------------------------------------------
    const colMap = trackTex(makeTex(cc.leviathanSkinCol, true, anisotropy, 2, 2));
    const normMap = trackTex(makeTex(cc.leviathanSkinNorm, false, anisotropy, 2, 2));
    const roughMap = trackTex(makeTex(cc.leviathanSkinRough, false, anisotropy, 2, 2));

    const paleMat = new THREE.MeshPhysicalMaterial({
      map: colMap,
      normalMap: normMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: roughMap,
      roughness: 0.38,
      metalness: 0.05,
      clearcoat: 0.68,
      clearcoatRoughness: 0.26,
    });
    skinMats.push(paleMat);

    // Massive broad ghostly domed snout & upper body
    const torso = new THREE.Mesh(
      sculptOrganicGeo(new THREE.SphereGeometry(4.4, 28, 20), 601, 0.1, 0.6),
      paleMat,
    );
    torso.scale.set(1.18, 0.96, 2.3);
    torso.position.set(0, 0.3, -4.6);
    root.add(torso);

    // Thick arched upper lip framing the ENORMOUS gaping black cavern!
    const upperArch = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.88, 16, 28, Math.PI), paleMat);
    upperArch.position.set(0, 0.15, 2.65);
    root.add(upperArch);

    // Pitch-black endless cavernous throat void
    const voidMouth = new THREE.Mesh(new THREE.CircleGeometry(3.42, 28), abyssMouthMat);
    voidMouth.position.set(0, -0.35, 2.25);
    root.add(voidMouth);

    // Pulsing bioluminescent deep-throat weak core
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x99f6e4,
      emissive: new THREE.Color(0x2dd4bf),
      emissiveIntensity: 1.5,
      roughness: 0.18,
    });
    weakMats.push(coreMat);
    const gulletCore = new THREE.Mesh(new THREE.SphereGeometry(1.12, 18, 14), coreMat);
    gulletCore.position.set(0, -0.35, 2.42);
    root.add(gulletCore);
    weakSpots.push(gulletCore);

    // Thick pleated ventral whale throat fold ribs flanking the jaws
    for (let r = 0; r < 5; r++) {
      const sideX = r - 2;
      const ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sideX * 1.12, -2.55, 2.4),
        new THREE.Vector3(sideX * 1.48, -3.55, 0.4),
        new THREE.Vector3(sideX * 1.65, -3.05, -2.8),
      ]);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 14, 0.42, 8, false), paleMat));
    }

    // 32 upper razor curved bone teeth
    for (let i = -15; i <= 15; i++) {
      const a = (i / 15.5) * 1.38;
      const len = 0.56 + (Math.abs(i) < 10 ? 0.24 : 0.08);
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.082, len, 5), toothMat);
      t.position.set(Math.sin(a) * 3.18, 0.15 + Math.cos(a) * 3.05, 3.02);
      t.rotation.z = -a;
      t.rotation.x = Math.PI + 0.1;
      root.add(t);
    }

    // Hinged cavernous lower jaw + 32 lower teeth
    const jp = new THREE.Group();
    jp.position.set(0, 0.1, 1.5);
    const lowerArch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.85, 16, 28, Math.PI), paleMat);
    lowerArch.rotation.z = Math.PI;
    lowerArch.position.set(0, -0.32, 1.15);
    jp.add(lowerArch);
    for (let i = -15; i <= 15; i++) {
      const a = (i / 15.5) * 1.35;
      const len = 0.54 + (Math.abs(i) < 9 ? 0.22 : 0.06);
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.078, len, 5), toothMat);
      t.position.set(Math.sin(a) * 3.1, -0.32 - Math.cos(a) * 3.0, 1.48);
      t.rotation.z = a;
      t.rotation.x = -0.1;
      jp.add(t);
    }
    root.add(jp);
    jawPivot = jp;

    // Eerie tiny soulless pitch-black whale bead eyes high above snout corners (Weak spots!)
    const beadMat = new THREE.MeshPhysicalMaterial({
      color: 0x050709,
      emissive: new THREE.Color(0x5eead4),
      emissiveIntensity: 0.45,
      roughness: 0.04,
      clearcoat: 1.0,
    });
    weakMats.push(beadMat);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), beadMat);
      eye.position.set(s * 2.55, 2.75, 2.95);
      root.add(eye);
      weakSpots.push(eye);
      trackEyes.push(eye);
    }

    // Sweeping broad curved pale pectoral flippers (just like image 3!)
    const flipShape = new THREE.Shape();
    flipShape.moveTo(0, 0);
    flipShape.quadraticCurveTo(3.2, 0.85, 6.4, 2.45);
    flipShape.quadraticCurveTo(5.6, -0.85, 2.8, -1.65);
    flipShape.quadraticCurveTo(1.2, -1.4, 0, -0.95);
    flipShape.closePath();
    const flipGeo = new THREE.ExtrudeGeometry(flipShape, {
      depth: 0.55,
      bevelEnabled: true,
      bevelThickness: 0.28,
      bevelSize: 0.22,
      bevelSegments: 3,
    });
    flipGeo.center();
    for (const s of [-1, 1]) {
      const fg = new THREE.Group();
      fg.position.set(s * 4.4, -1.25, -0.6);
      const fm = new THREE.Mesh(flipGeo, paleMat);
      fm.position.set(s * 2.2, 0.1, 0);
      fm.scale.x = s;
      fg.add(fm);
      root.add(fg);
      fins.push({ obj: fg, side: s });
    }

    if (!isSoftwareGl) {
      const topRim = new THREE.PointLight(0x99f6e4, 7.2, 26, 1.4);
      topRim.position.set(0, 6.2, 4.5);
      root.add(topRim);
    }
  }

  const update: AbyssBossHandle['update'] = (
    elapsed,
    dt,
    aimWorld,
    lungeCharge,
    stunTimer,
    sonarActive,
    hitFlash,
  ) => {
    // Menacing breathing sway & stun shudder
    const stunShake = stunTimer > 0 ? Math.sin(elapsed * 42) * 0.25 : 0;
    root.rotation.z = Math.sin(elapsed * 0.72) * 0.045 + stunShake * 0.1;
    root.rotation.x = Math.cos(elapsed * 0.55) * 0.032;

    if (jawPivot) {
      if (bossId === 'vigia-ojos') {
        const s = 1 + Math.sin(elapsed * 2.4) * 0.06 + lungeCharge * 0.24;
        jawPivot.scale.set(s, s, 1);
      } else {
        jawPivot.rotation.x = 0.08 + Math.sin(elapsed * 1.4) * 0.09 + lungeCharge * 0.34;
      }
    }

    // Track player crosshair subtly with boss eyes!
    tmpLook.copy(aimWorld);
    for (const e of trackEyes) {
      e.lookAt(tmpLook);
    }

    for (const f of fins) {
      f.obj.rotation.z = Math.sin(elapsed * 1.35 + f.side * 0.5) * 0.16;
    }

    if (blowholeBubbles) {
      const arr = (blowholeBubbles.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] += dt * 4.2;
        if (arr[i] > 11) arr[i] = 3.2 + Math.random() * 0.8;
      }
      blowholeBubbles.geometry.attributes.position.needsUpdate = true;
    }

    // Flash red on hit, flare bright amber/cyan during lunge telegraph or sonar expose!
    for (const sm of skinMats) {
      if (hitFlash > 0) {
        sm.emissive.setHex(0xdc2626);
        sm.emissiveIntensity = 0.55;
      } else if (sonarActive) {
        sm.emissive.setHex(0x06b6d4);
        sm.emissiveIntensity = 0.25;
      } else {
        sm.emissive.setHex(0x000000);
        sm.emissiveIntensity = 0;
      }
    }
    for (const wm of weakMats) {
      if (hitFlash > 0) {
        wm.emissiveIntensity = 2.6;
      } else if (sonarActive || lungeCharge > 0.2) {
        wm.emissiveIntensity = 1.65 + Math.sin(elapsed * 16) * 0.55;
      } else {
        wm.emissiveIntensity = bossId === 'fauces-abismo' ? 0.72 : 1.05;
      }
    }
  };

  return {
    id: bossId,
    root,
    weakSpots,
    weakSpotRadius: bossId === 'vigia-ojos' ? 1.55 : 1.48,
    bodyRadius: bossId === 'leviatan-palido' ? 5.2 : 4.6,
    jawPivot,
    update,
    dispose: () => {
      for (const t of allTextures) t.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 5) Procedural Horror Boss Audio Cues (Web Audio API — zero 404 assets)
// ---------------------------------------------------------------------------
export function playBossAudioSfx(kind: 'horn' | 'roar' | 'weak_hit' | 'lunge' | 'defeat'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    if (kind === 'horn') {
      // Dreadful deep underwater leviathan brass horn drone
      for (const freq of [52, 55.4, 78]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 0.86, now + 2.8);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(195, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.095, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
        osc.connect(lp);
        lp.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 3.1);
      }
    } else if (kind === 'roar' || kind === 'lunge') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = kind === 'lunge' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(kind === 'lunge' ? 140 : 88, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.95);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.05);
    } else if (kind === 'weak_hit') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.25);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      // Deep victorious gong/echoing rumble on boss defeat
      for (const freq of [130, 196, 261.6, 392]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.12, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 2.3);
      }
    }
    window.setTimeout(() => void ctx.close().catch(() => {}), 3600);
  } catch {
    // Ignore audio context autoplay errors
  }
}
