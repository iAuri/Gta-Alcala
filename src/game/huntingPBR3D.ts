import * as THREE from 'three';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number, seed: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

function valueNoise2(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function heightCanvasToNormal(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const dst = oCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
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
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const idx = (y * w + x) * 4;
      d[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);

  const tex = new THREE.CanvasTexture(out);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

function finalizeSRGB(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

function finalizeLinear(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

interface PBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/** Sunlit Mediterranean forest floor: golden pine needles, humus, moss, limestone pebbles & dry grass. */
function makeForestGroundPBR(maxAniso: number): PBRSet {
  const size = 512;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(4217);

  ctx.fillStyle = '#47432a';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#6c6c6c';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#ebebeb';
  rtx.fillRect(0, 0, size, size);

  // Broad soil / moss / needle-bed patches
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 18 + rand() * 52;
    const kind = rand();
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    if (kind < 0.42) {
      // Fresh forest moss & grass
      g.addColorStop(0, 'rgba(72, 102, 42, 0.52)');
      g.addColorStop(1, 'rgba(72, 102, 42, 0)');
    } else if (kind < 0.78) {
      // Warm reddish-ochre pine needle litter
      g.addColorStop(0, 'rgba(118, 78, 42, 0.48)');
      g.addColorStop(1, 'rgba(118, 78, 42, 0)');
    } else {
      // Dry golden Andalusian earth
      g.addColorStop(0, 'rgba(128, 108, 66, 0.42)');
      g.addColorStop(1, 'rgba(128, 108, 66, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine fallen pine needles & dry grass blades
  for (let i = 0; i < 1200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 5 + rand() * 14;
    const v = rand();
    ctx.strokeStyle =
      v < 0.48
        ? 'rgba(154, 104, 48, 0.58)'
        : v < 0.8
          ? 'rgba(92, 128, 52, 0.54)'
          : 'rgba(182, 152, 82, 0.42)';
    ctx.lineWidth = 1.2 + rand() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();

    htx.strokeStyle = v > 0.5 ? 'rgba(205,205,205,0.45)' : 'rgba(42,42,42,0.42)';
    htx.lineWidth = 1.3;
    htx.beginPath();
    htx.moveTo(x, y);
    htx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    htx.stroke();
  }

  // Scattered limestone pebbles & acorns
  for (let p = 0; p < 110; p++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = 1.8 + rand() * 5.2;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(156,148,132,0.72)' : 'rgba(104,96,80,0.72)';
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.72, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    htx.fillStyle = '#e0e0e0';
    htx.beginPath();
    htx.arc(px, py, pr, 0, Math.PI * 2);
    htx.fill();
    rtx.fillStyle = '#adadad';
    rtx.beginPath();
    rtx.arc(px, py, pr, 0, Math.PI * 2);
    rtx.fill();
  }

  return {
    map: finalizeSRGB(c, maxAniso, 34, 34),
    normalMap: heightCanvasToNormal(h, 3.0, maxAniso, 34, 34),
    roughnessMap: finalizeLinear(r, maxAniso, 34, 34),
  };
}

/** Deep furrowed Mediterranean Stone Pine / Cork-Oak bark PBR. */
function makeBarkPBR(maxAniso: number, cork = false): PBRSet {
  const size = 256;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(cork ? 9183 : 6047);

  ctx.fillStyle = cork ? '#23140e' : '#28170e';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#121212';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#f2f2f2';
  rtx.fillRect(0, 0, size, size);

  const cols = cork ? 6 : 8;
  const colW = size / cols;
  for (let col = 0; col < cols; col++) {
    let y = -rand() * 28;
    while (y < size) {
      const ph = (cork ? 42 : 30) + rand() * 52;
      const px = col * colW + (rand() - 0.5) * 6;
      const pw = colW - 5 + (rand() - 0.5) * 5;
      const warm = rand();
      const cr = Math.round((cork ? 84 : 102) + warm * 46);
      const cg = Math.round((cork ? 56 : 62) + warm * 28);
      const cb = Math.round((cork ? 42 : 38) + warm * 18);

      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.beginPath();
      ctx.roundRect(px + 2, y + 2, Math.max(8, pw), Math.max(12, ph - 5), 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 10, 6, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Subtle green lichen speckles
      if (rand() > 0.72) {
        ctx.fillStyle = 'rgba(138, 156, 102, 0.34)';
        ctx.beginPath();
        ctx.arc(px + pw * 0.5, y + ph * 0.45, 4 + rand() * 6, 0, Math.PI * 2);
        ctx.fill();
      }

      const hv = Math.round(168 + rand() * 72);
      htx.fillStyle = `rgb(${hv},${hv},${hv})`;
      htx.beginPath();
      htx.roundRect(px + 2, y + 2, Math.max(8, pw), Math.max(12, ph - 5), 4);
      htx.fill();

      const rv = Math.round(212 + rand() * 32);
      rtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rtx.fillRect(px + 2, y + 2, Math.max(8, pw), Math.max(12, ph - 5));

      y += ph;
    }
  }

  return {
    map: finalizeSRGB(c, maxAniso, 2, 4),
    normalMap: heightCanvasToNormal(h, 4.6, maxAniso, 2, 4),
    roughnessMap: finalizeLinear(r, maxAniso, 2, 4),
  };
}

/** Sunlit layered pine-needle spray foliage texture. */
function makeFoliagePBR(maxAniso: number): PBRSet {
  const size = 256;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(7112);

  ctx.fillStyle = '#203b1a';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#3c3c3c';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#d0d0d0';
  rtx.fillRect(0, 0, size, size);

  const shades = ['#254a1f', '#325f26', '#43732e', '#568539', '#679440', '#2b5422'];
  for (let i = 0; i < 720; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const a = rand() * Math.PI * 2;
    const len = 8 + rand() * 14;
    ctx.strokeStyle = shades[Math.floor(rand() * shades.length)];
    ctx.lineWidth = 1.6 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();

    const hv = Math.round(92 + rand() * 155);
    htx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    htx.lineWidth = 1.8;
    htx.beginPath();
    htx.moveTo(cx, cy);
    htx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    htx.stroke();

    const rv = Math.round(160 + rand() * 72);
    rtx.strokeStyle = `rgb(${rv},${rv},${rv})`;
    rtx.lineWidth = 1.6;
    rtx.beginPath();
    rtx.moveTo(cx, cy);
    rtx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    rtx.stroke();
  }

  return {
    map: finalizeSRGB(c, maxAniso, 2, 2),
    normalMap: heightCanvasToNormal(h, 3.0, maxAniso, 2, 2),
    roughnessMap: finalizeLinear(r, maxAniso, 2, 2),
  };
}

/** Oiled dark European walnut wood grain PBR for shotgun stocks & hunting blind trim. */
function makeWoodGrainPBR(
  maxAniso: number,
  walnut = false,
  repeatX = 1.5,
  repeatY = 1.5,
): PBRSet {
  const size = 512;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(walnut ? 2029 : 8841);

  if (walnut) {
    ctx.fillStyle = '#5c3118';
    ctx.fillRect(0, 0, size, size);
    htx.fillStyle = '#808080';
    htx.fillRect(0, 0, size, size);
    rtx.fillStyle = '#626262'; // satin-oiled luxury gunstock sheen!
    rtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 240; i++) {
      const y0 = rand() * size;
      const dark = rand() > 0.35;
      ctx.strokeStyle = dark ? 'rgba(34, 15, 6, 0.44)' : 'rgba(148, 86, 42, 0.25)';
      ctx.lineWidth = 1.0 + rand() * 3.8;
      htx.strokeStyle = dark ? 'rgba(58,58,58,0.38)' : 'rgba(198,198,198,0.26)';
      htx.lineWidth = 1.4;
      rtx.strokeStyle = dark ? 'rgba(98,98,98,0.35)' : 'rgba(62,62,62,0.3)';
      rtx.lineWidth = 2.0;

      ctx.beginPath();
      htx.beginPath();
      rtx.beginPath();
      ctx.moveTo(0, y0);
      htx.moveTo(0, y0);
      rtx.moveTo(0, y0);
      const wave = (rand() - 0.5) * 32;
      const wave2 = (rand() - 0.5) * 32;
      ctx.bezierCurveTo(size * 0.33, y0 + wave, size * 0.66, y0 + wave2, size, y0 + wave * 0.3);
      htx.bezierCurveTo(size * 0.33, y0 + wave, size * 0.66, y0 + wave2, size, y0 + wave * 0.3);
      rtx.bezierCurveTo(size * 0.33, y0 + wave, size * 0.66, y0 + wave2, size, y0 + wave * 0.3);
      ctx.stroke();
      htx.stroke();
      rtx.stroke();
    }
  } else {
    // Weathered rustic blind cedar planks with seams & knots
    ctx.fillStyle = '#24180f';
    ctx.fillRect(0, 0, size, size);
    htx.fillStyle = '#181818';
    htx.fillRect(0, 0, size, size);
    rtx.fillStyle = '#e8e8e8';
    rtx.fillRect(0, 0, size, size);
    const planks = 6;
    const ph = size / planks;
    for (let p = 0; p < planks; p++) {
      const y0 = p * ph + 3;
      const bh = ph - 6;
      const tone = 0.78 + rand() * 0.36;
      ctx.fillStyle = `rgb(${Math.round(112 * tone)},${Math.round(80 * tone)},${Math.round(49 * tone)})`;
      ctx.fillRect(0, y0, size, bh);
      htx.fillStyle = `rgb(${Math.round(158 + rand() * 44)},${Math.round(158 + rand() * 44)},${Math.round(158 + rand() * 44)})`;
      htx.fillRect(0, y0, size, bh);
      rtx.fillStyle = `rgb(${Math.round(188 + rand() * 38)},${Math.round(188 + rand() * 38)},${Math.round(188 + rand() * 38)})`;
      rtx.fillRect(0, y0, size, bh);

      for (let g = 0; g < 36; g++) {
        const ly = y0 + 2 + rand() * (bh - 4);
        ctx.strokeStyle = rand() > 0.3 ? 'rgba(32,19,10,0.34)' : 'rgba(176,136,88,0.2)';
        ctx.lineWidth = 1 + rand() * 2;
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.bezierCurveTo(size * 0.33, ly + (rand() - 0.5) * 9, size * 0.66, ly + (rand() - 0.5) * 9, size, ly);
        ctx.stroke();
      }
      if (rand() > 0.45) {
        const kx = 48 + rand() * (size - 96);
        const ky = y0 + bh * (0.3 + rand() * 0.4);
        ctx.fillStyle = 'rgba(34,18,9,0.72)';
        ctx.beginPath();
        ctx.ellipse(kx, ky, 14, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return {
    map: finalizeSRGB(c, maxAniso, repeatX, repeatY),
    normalMap: heightCanvasToNormal(h, walnut ? 1.8 : 3.2, maxAniso, repeatX, repeatY),
    roughnessMap: finalizeLinear(r, maxAniso, repeatX, repeatY),
  };
}

/** Organic brushed fur / feather normal+albedo detail map for hyper-realistic animal coats. */
function makeFurDetailPBR(maxAniso: number, baseHex: string, streakHex: string, seed: number): PBRSet {
  const size = 256;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#707070';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#d4d4d4';
  rtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 7 + rand() * 14;
    const sway = (rand() - 0.5) * 4;
    ctx.strokeStyle = rand() > 0.35 ? streakHex : 'rgba(255,248,232,0.16)';
    ctx.globalAlpha = 0.25 + rand() * 0.45;
    ctx.lineWidth = 0.9 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sway, y + len);
    ctx.stroke();

    htx.strokeStyle = rand() > 0.5 ? 'rgba(225,225,225,0.45)' : 'rgba(40,40,40,0.45)';
    htx.lineWidth = 1.1;
    htx.beginPath();
    htx.moveTo(x, y);
    htx.lineTo(x + sway, y + len);
    htx.stroke();

    rtx.strokeStyle = rand() > 0.5 ? 'rgba(170,170,170,0.35)' : 'rgba(232,232,232,0.35)';
    rtx.lineWidth = 1.1;
    rtx.beginPath();
    rtx.moveTo(x, y);
    rtx.lineTo(x + sway, y + len);
    rtx.stroke();
  }
  ctx.globalAlpha = 1;

  return {
    map: finalizeSRGB(c, maxAniso, 2, 2),
    normalMap: heightCanvasToNormal(h, 2.8, maxAniso, 2, 2),
    roughnessMap: finalizeLinear(r, maxAniso, 2, 2),
  };
}

/** Spotted Iberian Lynx tawny pelt PBR with rosettes & crisp fur grain. */
function makeLynxFurPBR(maxAniso: number): PBRSet {
  const base = makeFurDetailPBR(maxAniso, '#c89b68', '#8a5d32', 9901);
  const canvas = base.map.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(4419);
  for (let i = 0; i < 68; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rx = 3 + rand() * 4.5;
    ctx.fillStyle = 'rgba(28, 18, 12, 0.78)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.72, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  base.map.needsUpdate = true;
  return base;
}

/** Woven woodland burlap camo mesh texture for hunting blind netting. */
function makeCamoNetCanvasTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(319);
  ctx.clearRect(0, 0, size, size);

  const colors = ['#3a4626', '#4f5a30', '#2b341c', '#635634', '#41492b'];
  for (let i = 0; i < 48; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.beginPath();
    const x = rand() * size;
    const y = rand() * size;
    ctx.ellipse(x, y, 16 + rand() * 28, 9 + rand() * 16, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cut irregular netting gaps
  ctx.globalCompositeOperation = 'destination-out';
  for (let g = 0; g < 60; g++) {
    ctx.beginPath();
    ctx.ellipse(rand() * size, rand() * size, 5 + rand() * 12, 4 + rand() * 8, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.anisotropy = maxAniso;
  return tex;
}

/** Brushed gunmetal steel PBR normal/roughness. */
function makeGunmetalPBR(maxAniso: number): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  h.width = r.width = size;
  h.height = r.height = size;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(1777);
  htx.fillStyle = '#808080';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#484848';
  rtx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const shade = Math.round(115 + (rand() - 0.5) * 32);
    htx.fillStyle = `rgb(${shade},${shade},${shade})`;
    htx.fillRect(0, y, size, 1);
    const rs = Math.round(58 + (rand() - 0.5) * 38);
    rtx.fillStyle = `rgb(${rs},${rs},${rs})`;
    rtx.fillRect(0, y, size, 1);
  }
  return {
    normalMap: heightCanvasToNormal(h, 0.85, maxAniso, 2, 1),
    roughnessMap: finalizeLinear(r, maxAniso, 2, 1),
  };
}

/** Granite boulder / mossy stone PBR. */
function makeGranitePBR(maxAniso: number): PBRSet {
  const size = 256;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const imgC = ctx.createImageData(size, size);
  const imgH = htx.createImageData(size, size);
  const imgR = rtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 8;
      const v = (y / size) * 8;
      const n =
        valueNoise2(u, v, 8, 19) * 0.52 +
        valueNoise2(u * 2, v * 2, 16, 41) * 0.3 +
        valueNoise2(u * 4, v * 4, 32, 73) * 0.18;
      const idx = (y * size + x) * 4;
      const g = Math.round(88 + n * 76);
      imgC.data[idx] = Math.min(255, g + 6);
      imgC.data[idx + 1] = Math.min(255, g + 4);
      imgC.data[idx + 2] = Math.max(0, g - 2);
      imgC.data[idx + 3] = 255;
      const hv = Math.round(n * 255);
      imgH.data[idx] = imgH.data[idx + 1] = imgH.data[idx + 2] = hv;
      imgH.data[idx + 3] = 255;
      const rv = Math.round(180 + (1 - n) * 60);
      imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = rv;
      imgR.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgC, 0, 0);
  htx.putImageData(imgH, 0, 0);
  rtx.putImageData(imgR, 0, 0);
  return {
    map: finalizeSRGB(c, maxAniso, 2, 2),
    normalMap: heightCanvasToNormal(h, 3.6, maxAniso, 2, 2),
    roughnessMap: finalizeLinear(r, maxAniso, 2, 2),
  };
}

function makeSoftParticleTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, color);
  g.addColorStop(0.55, color.replace(/[\d.]+\)$/, '0.35)'));
  g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface HuntingMaterialLibrary {
  groundMat: THREE.MeshStandardMaterial;
  pineBarkMat: THREE.MeshStandardMaterial;
  corkBarkMat: THREE.MeshStandardMaterial;
  foliageMat: THREE.MeshStandardMaterial;
  fernMat: THREE.MeshStandardMaterial;
  grassMat: THREE.MeshStandardMaterial;
  blindWoodMat: THREE.MeshStandardMaterial;
  blindLogMat: THREE.MeshStandardMaterial;
  camoNetMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  walnutStockMat: THREE.MeshPhysicalMaterial;
  bluedSteelMat: THREE.MeshPhysicalMaterial;
  tacticalSteelMat: THREE.MeshPhysicalMaterial;
  brassMat: THREE.MeshPhysicalMaterial;
  polymerMat: THREE.MeshStandardMaterial;
  gloveMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  shellHullMat: THREE.MeshPhysicalMaterial;
  shellHullSpentMat: THREE.MeshStandardMaterial;
  opticGlassMat: THREE.MeshPhysicalMaterial;
  opticDotMat: THREE.MeshBasicMaterial;
  // Animal PBR materials
  furSquirrelMat: THREE.MeshStandardMaterial;
  furCreamMat: THREE.MeshStandardMaterial;
  furRabbitMat: THREE.MeshStandardMaterial;
  furHareMat: THREE.MeshStandardMaterial;
  furFoxMat: THREE.MeshStandardMaterial;
  furFoxDarkMat: THREE.MeshStandardMaterial;
  furBoarMat: THREE.MeshStandardMaterial;
  furWolfMat: THREE.MeshStandardMaterial;
  furDeerMat: THREE.MeshStandardMaterial;
  furLynxMat: THREE.MeshStandardMaterial;
  furBearMat: THREE.MeshStandardMaterial;
  furAlbinoMat: THREE.MeshPhysicalMaterial;
  spiritBarkMat: THREE.MeshStandardMaterial;
  spiritEmberMat: THREE.MeshBasicMaterial;
  antlerMat: THREE.MeshStandardMaterial;
  tuskMat: THREE.MeshStandardMaterial;
  hoofMat: THREE.MeshStandardMaterial;
  eyeAmberMat: THREE.MeshPhysicalMaterial;
  eyeDarkMat: THREE.MeshPhysicalMaterial;
  eyeCrimsonMat: THREE.MeshBasicMaterial;
  featherPartridgeMat: THREE.MeshStandardMaterial;
  featherOwlMat: THREE.MeshStandardMaterial;
  featherEagleDarkMat: THREE.MeshStandardMaterial;
  featherEagleWhiteMat: THREE.MeshStandardMaterial;
  beakMat: THREE.MeshStandardMaterial;
  chitinEmeraldMat: THREE.MeshPhysicalMaterial;
  chitinGoldMat: THREE.MeshPhysicalMaterial;
  mantisMat: THREE.MeshPhysicalMaterial;
  mothWingMat: THREE.MeshPhysicalMaterial;
  fireflyGlowMat: THREE.MeshBasicMaterial;
  translucentWingMat: THREE.MeshPhysicalMaterial;
  smokeTex: THREE.CanvasTexture;
  muzzleTex: THREE.CanvasTexture;
  dustTex: THREE.CanvasTexture;
  textures: THREE.Texture[];
  materials: THREE.Material[];
  dispose: () => void;
}

export function createHuntingMaterials(maxAnisotropy: number): HuntingMaterialLibrary {
  const ground = makeForestGroundPBR(maxAnisotropy);
  const pineBark = makeBarkPBR(maxAnisotropy, false);
  const corkBark = makeBarkPBR(maxAnisotropy, true);
  const foliage = makeFoliagePBR(maxAnisotropy);
  const blindWood = makeWoodGrainPBR(maxAnisotropy, false, 1.8, 1.8);
  const walnut = makeWoodGrainPBR(maxAnisotropy, true, 1.4, 1.2);
  const camoNet = makeCamoNetCanvasTexture(maxAnisotropy);
  const gunmetal = makeGunmetalPBR(maxAnisotropy);
  const rock = makeGranitePBR(maxAnisotropy);

  const squirrelFur = makeFurDetailPBR(maxAnisotropy, '#b45324', '#6b280d', 101);
  const rabbitFur = makeFurDetailPBR(maxAnisotropy, '#8f795e', '#594732', 202);
  const hareFur = makeFurDetailPBR(maxAnisotropy, '#a98a5f', '#6b502c', 255);
  const foxFur = makeFurDetailPBR(maxAnisotropy, '#c45a22', '#7a2e0b', 303);
  const boarFur = makeFurDetailPBR(maxAnisotropy, '#3a2d24', '#1a120d', 404);
  const wolfFur = makeFurDetailPBR(maxAnisotropy, '#7a756c', '#3d3a35', 505);
  const deerFur = makeFurDetailPBR(maxAnisotropy, '#8b5732', '#52301a', 606);
  const lynxFur = makeLynxFurPBR(maxAnisotropy);
  const bearFur = makeFurDetailPBR(maxAnisotropy, '#462c1c', '#21130a', 707);
  const owlFeather = makeFurDetailPBR(maxAnisotropy, '#7d5f3e', '#382615', 808);
  const partridgeFeather = makeFurDetailPBR(maxAnisotropy, '#8c7d65', '#4a3f2f', 909);

  const smokeTex = makeSoftParticleTexture('rgba(215, 212, 204, 0.7)');
  const muzzleTex = makeSoftParticleTexture('rgba(255, 214, 118, 0.96)');
  const dustTex = makeSoftParticleTexture('rgba(255, 238, 178, 0.85)');

  const groundMat = new THREE.MeshStandardMaterial({
    map: ground.map,
    normalMap: ground.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: ground.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });

  const pineBarkMat = new THREE.MeshStandardMaterial({
    map: pineBark.map,
    normalMap: pineBark.normalMap,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: pineBark.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });

  const corkBarkMat = new THREE.MeshStandardMaterial({
    map: corkBark.map,
    normalMap: corkBark.normalMap,
    normalScale: new THREE.Vector2(1.7, 1.7),
    roughnessMap: corkBark.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: foliage.map,
    normalMap: foliage.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: foliage.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  const fernMat = new THREE.MeshStandardMaterial({
    color: 0x4f7d32,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x898c44,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const blindWoodMat = new THREE.MeshStandardMaterial({
    map: blindWood.map,
    normalMap: blindWood.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: blindWood.roughnessMap,
    roughness: 0.96,
    metalness: 0.03,
  });

  const blindLogMat = new THREE.MeshStandardMaterial({
    color: 0x6f5134,
    map: pineBark.map,
    normalMap: pineBark.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: pineBark.roughnessMap,
    roughness: 0.98,
    metalness: 0.02,
  });

  const camoNetMat = new THREE.MeshStandardMaterial({
    map: camoNet,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.96,
    metalness: 0.0,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    map: rock.map,
    normalMap: rock.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: rock.roughnessMap,
    roughness: 0.96,
    metalness: 0.04,
  });

  const walnutStockMat = new THREE.MeshPhysicalMaterial({
    map: walnut.map,
    normalMap: walnut.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: walnut.roughnessMap,
    roughness: 0.48,
    metalness: 0.04,
    clearcoat: 0.42,
    clearcoatRoughness: 0.28,
  });

  const bluedSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a313a,
    normalMap: gunmetal.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: gunmetal.roughnessMap,
    roughness: 0.42,
    metalness: 0.94,
    anisotropy: 0.65,
    clearcoat: 0.22,
    clearcoatRoughness: 0.28,
  });

  const tacticalSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b1e23,
    normalMap: gunmetal.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: gunmetal.roughnessMap,
    roughness: 0.52,
    metalness: 0.88,
    anisotropy: 0.5,
  });

  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a845,
    normalMap: gunmetal.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.24,
    metalness: 0.96,
    anisotropy: 0.55,
  });

  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c1e,
    roughness: 0.72,
    metalness: 0.08,
  });

  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x453120,
    roughness: 0.82,
    metalness: 0.04,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9a780,
    roughness: 0.62,
    metalness: 0.02,
  });

  const shellHullMat = new THREE.MeshPhysicalMaterial({
    color: 0xb91c1c,
    roughness: 0.32,
    metalness: 0.06,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
  });

  const shellHullSpentMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    roughness: 0.65,
    metalness: 0.08,
  });

  const opticGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8be2ff,
    transparent: true,
    opacity: 0.28,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const opticDotMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });

  const furMat = (set: PBRSet, rough = 0.9, metal = 0.02) =>
    new THREE.MeshStandardMaterial({
      map: set.map,
      normalMap: set.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: set.roughnessMap,
      roughness: rough,
      metalness: metal,
    });

  const furSquirrelMat = furMat(squirrelFur);
  const furCreamMat = new THREE.MeshStandardMaterial({ color: 0xe6dac5, roughness: 0.88, metalness: 0.0 });
  const furRabbitMat = furMat(rabbitFur);
  const furHareMat = furMat(hareFur);
  const furFoxMat = furMat(foxFur);
  const furFoxDarkMat = new THREE.MeshStandardMaterial({ color: 0x231b16, roughness: 0.88, metalness: 0.02 });
  const furBoarMat = furMat(boarFur, 0.95);
  const furWolfMat = furMat(wolfFur);
  const furDeerMat = furMat(deerFur);
  const furLynxMat = furMat(lynxFur);
  const furBearMat = furMat(bearFur, 0.94);

  const furAlbinoMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f8fc,
    emissive: new THREE.Color(0x93c5fd),
    emissiveIntensity: 0.16,
    normalMap: deerFur.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.56,
    metalness: 0.05,
    sheen: 0.9,
    sheenColor: new THREE.Color(0xe0f2fe),
    clearcoat: 0.25,
  });

  const spiritBarkMat = new THREE.MeshStandardMaterial({
    color: 0x241d24,
    emissive: new THREE.Color(0x3f0a17),
    emissiveIntensity: 0.45,
    map: corkBark.map,
    normalMap: corkBark.normalMap,
    normalScale: new THREE.Vector2(1.8, 1.8),
    roughness: 0.9,
    metalness: 0.08,
  });

  const spiritEmberMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0xbfb097, roughness: 0.62, metalness: 0.04 });
  const tuskMat = new THREE.MeshStandardMaterial({ color: 0xf3ead4, roughness: 0.36, metalness: 0.04 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.42, metalness: 0.1 });

  const eyeAmberMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color(0x92400e),
    emissiveIntensity: 0.45,
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 1.0,
  });
  const eyeDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f0f10,
    roughness: 0.04,
    metalness: 0.1,
    clearcoat: 1.0,
  });
  const eyeCrimsonMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });

  const featherPartridgeMat = furMat(partridgeFeather);
  const featherOwlMat = furMat(owlFeather);
  const featherEagleDarkMat = new THREE.MeshStandardMaterial({
    color: 0x3b2413,
    normalMap: owlFeather.normalMap,
    roughness: 0.78,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const featherEagleWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xeee4cf,
    roughness: 0.74,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.36, metalness: 0.15 });

  const chitinEmeraldMat = new THREE.MeshPhysicalMaterial({
    color: 0x10b981,
    emissive: new THREE.Color(0x064e3b),
    emissiveIntensity: 0.25,
    roughness: 0.16,
    metalness: 0.85,
    iridescence: 1.0,
    iridescenceIOR: 1.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const chitinGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color(0x92400e),
    emissiveIntensity: 0.3,
    roughness: 0.14,
    metalness: 0.94,
    iridescence: 0.8,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const mantisMat = new THREE.MeshPhysicalMaterial({
    color: 0x4ade80,
    roughness: 0.36,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.25,
  });

  const mothWingMat = new THREE.MeshPhysicalMaterial({
    color: 0x8b5cf6,
    emissive: new THREE.Color(0x4c1d95),
    emissiveIntensity: 0.38,
    roughness: 0.45,
    metalness: 0.28,
    iridescence: 0.9,
    side: THREE.DoubleSide,
  });

  const fireflyGlowMat = new THREE.MeshBasicMaterial({ color: 0x99f6e4 });

  const translucentWingMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const textures: THREE.Texture[] = [
    ground.map, ground.normalMap, ground.roughnessMap,
    pineBark.map, pineBark.normalMap, pineBark.roughnessMap,
    corkBark.map, corkBark.normalMap, corkBark.roughnessMap,
    foliage.map, foliage.normalMap, foliage.roughnessMap,
    blindWood.map, blindWood.normalMap, blindWood.roughnessMap,
    walnut.map, walnut.normalMap, walnut.roughnessMap,
    camoNet,
    gunmetal.normalMap, gunmetal.roughnessMap,
    rock.map, rock.normalMap, rock.roughnessMap,
    squirrelFur.map, squirrelFur.normalMap, squirrelFur.roughnessMap,
    rabbitFur.map, rabbitFur.normalMap, rabbitFur.roughnessMap,
    hareFur.map, hareFur.normalMap, hareFur.roughnessMap,
    foxFur.map, foxFur.normalMap, foxFur.roughnessMap,
    boarFur.map, boarFur.normalMap, boarFur.roughnessMap,
    wolfFur.map, wolfFur.normalMap, wolfFur.roughnessMap,
    deerFur.map, deerFur.normalMap, deerFur.roughnessMap,
    lynxFur.map, lynxFur.normalMap, lynxFur.roughnessMap,
    bearFur.map, bearFur.normalMap, bearFur.roughnessMap,
    owlFeather.map, owlFeather.normalMap, owlFeather.roughnessMap,
    partridgeFeather.map, partridgeFeather.normalMap, partridgeFeather.roughnessMap,
    smokeTex, muzzleTex, dustTex,
  ];

  const materials: THREE.Material[] = [
    groundMat, pineBarkMat, corkBarkMat, foliageMat, fernMat, grassMat,
    blindWoodMat, blindLogMat, camoNetMat, rockMat,
    walnutStockMat, bluedSteelMat, tacticalSteelMat, brassMat, polymerMat,
    gloveMat, skinMat, shellHullMat, shellHullSpentMat, opticGlassMat, opticDotMat,
    furSquirrelMat, furCreamMat, furRabbitMat, furHareMat, furFoxMat, furFoxDarkMat,
    furBoarMat, furWolfMat, furDeerMat, furLynxMat, furBearMat, furAlbinoMat,
    spiritBarkMat, spiritEmberMat, antlerMat, tuskMat, hoofMat,
    eyeAmberMat, eyeDarkMat, eyeCrimsonMat,
    featherPartridgeMat, featherOwlMat, featherEagleDarkMat, featherEagleWhiteMat, beakMat,
    chitinEmeraldMat, chitinGoldMat, mantisMat, mothWingMat, fireflyGlowMat, translucentWingMat,
  ];

  return {
    groundMat, pineBarkMat, corkBarkMat, foliageMat, fernMat, grassMat,
    blindWoodMat, blindLogMat, camoNetMat, rockMat,
    walnutStockMat, bluedSteelMat, tacticalSteelMat, brassMat, polymerMat,
    gloveMat, skinMat, shellHullMat, shellHullSpentMat, opticGlassMat, opticDotMat,
    furSquirrelMat, furCreamMat, furRabbitMat, furHareMat, furFoxMat, furFoxDarkMat,
    furBoarMat, furWolfMat, furDeerMat, furLynxMat, furBearMat, furAlbinoMat,
    spiritBarkMat, spiritEmberMat, antlerMat, tuskMat, hoofMat,
    eyeAmberMat, eyeDarkMat, eyeCrimsonMat,
    featherPartridgeMat, featherOwlMat, featherEagleDarkMat, featherEagleWhiteMat, beakMat,
    chitinEmeraldMat, chitinGoldMat, mantisMat, mothWingMat, fireflyGlowMat, translucentWingMat,
    smokeTex, muzzleTex, dustTex,
    textures, materials,
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/** Atmospheric Rayleigh/Mie sunlit sky dome with drifting clouds & smooth mythic-event morph. */
export function createHuntingSkyDome(): {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uMythicMix: { value: number };
    uSunDir: { value: THREE.Vector3 };
  };
  dispose: () => void;
} {
  const geo = new THREE.SphereGeometry(260, 32, 20);
  const uniforms = {
    uTime: { value: 0 },
    uMythicMix: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.46, 0.38, -0.8).normalize() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uTime;
      uniform float uMythicMix;
      uniform vec3 uSunDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Crisp Andalusian golden-blue daylight sky
        vec3 dayZenith = vec3(0.18, 0.44, 0.78);
        vec3 dayMid = vec3(0.52, 0.74, 0.88);
        vec3 dayHorizon = vec3(0.86, 0.87, 0.79);
        vec3 sky = mix(dayHorizon, dayMid, smoothstep(0.0, 0.24, h));
        sky = mix(sky, dayZenith, smoothstep(0.22, 0.85, h));

        // Soft drifting sunlit cumulus clouds
        if (d.y > 0.02) {
          vec2 cuv = d.xz / (d.y + 0.16) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          float cl = smoothstep(0.47, 0.78, fbm(cuv));
          float cloudFade = smoothstep(0.02, 0.22, d.y) * smoothstep(0.95, 0.3, d.y);
          vec3 cloudCol = mix(vec3(0.76, 0.8, 0.84), vec3(1.0, 0.98, 0.92), clamp(dot(d, uSunDir) * 0.7 + 0.5, 0.0, 1.0));
          sky = mix(sky, cloudCol, cl * cloudFade * 0.58);
        }

        // Warm Mie solar halo & bright sun disc
        float sDot = max(dot(d, uSunDir), 0.0);
        sky += vec3(1.0, 0.89, 0.62) * pow(sDot, 12.0) * 0.38;
        sky += vec3(1.0, 0.97, 0.86) * pow(sDot, 140.0) * 1.35;

        // Mythic event twilight sky shift (silver-violet mystic aura)
        vec3 mythZenith = vec3(0.11, 0.08, 0.24);
        vec3 mythHorizon = vec3(0.46, 0.28, 0.44);
        vec3 mythSky = mix(mythHorizon, mythZenith, smoothstep(0.0, 0.55, h));
        mythSky += vec3(0.95, 0.58, 0.82) * pow(sDot, 10.0) * 0.4;

        gl_FragColor = vec4(mix(sky, mythSky, uMythicMix), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return {
    mesh,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Volumetric crepuscular sunbeam shaft cutting diagonally through the pine canopy. */
export function createGodRayMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xffe7ad) },
      uIntensity: { value: 0.14 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      void main() {
        float edge = pow(abs(dot(normalize(vNormal), normalize(vViewPos))), 1.6);
        float vertical = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float shimmer = 0.82 + 0.18 * sin(vUv.y * 8.0 + uTime * 0.65);
        float alpha = edge * vertical * shimmer * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}
