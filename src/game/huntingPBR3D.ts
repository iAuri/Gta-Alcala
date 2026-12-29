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

/** Organic brushed fur / feather normal+albedo detail map (512px) for hyper-realistic animal coats. */
function makeFurDetailPBR(
  maxAniso: number,
  baseHex: string,
  streakHex: string,
  guardHex: string,
  seed: number,
  baseRough = 0.72,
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
  const rand = mulberry32(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#686868';
  htx.fillRect(0, 0, size, size);
  const rBase = Math.round(THREE.MathUtils.clamp(baseRough, 0.25, 0.95) * 255);
  rtx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
  rtx.fillRect(0, 0, size, size);

  // Broad organic undercoat mottling for natural depth (eliminates flat plastic look)
  for (let m = 0; m < 120; m++) {
    const mx = rand() * size;
    const my = rand() * size;
    const mr = 22 + rand() * 58;
    const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
    mg.addColorStop(0, m % 2 === 0 ? streakHex : guardHex);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Dense directional layered hair strands (underfur + guard hairs)
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 10 + rand() * 24;
    const sway = (rand() - 0.5) * 5.5;
    const curveX = x + sway * 0.5 + (rand() - 0.5) * 3;
    const curveY = y + len * 0.5;
    const isHighlight = rand() > 0.72;
    const isDark = !isHighlight && rand() > 0.38;

    ctx.strokeStyle = isHighlight ? guardHex : isDark ? streakHex : baseHex;
    ctx.globalAlpha = isHighlight ? 0.36 + rand() * 0.32 : 0.32 + rand() * 0.42;
    ctx.lineWidth = isHighlight ? 0.85 + rand() * 0.7 : 1.1 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(curveX, curveY, x + sway, y + len);
    ctx.stroke();

    const hv = isHighlight ? 235 : isDark ? 42 : 138;
    htx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    htx.globalAlpha = 0.52;
    htx.lineWidth = 1.25;
    htx.beginPath();
    htx.moveTo(x, y);
    htx.quadraticCurveTo(curveX, curveY, x + sway, y + len);
    htx.stroke();

    const rv = Math.max(85, Math.min(248, rBase + (isHighlight ? -52 : isDark ? 36 : 0)));
    rtx.strokeStyle = `rgb(${rv},${rv},${rv})`;
    rtx.globalAlpha = 0.45;
    rtx.lineWidth = 1.2;
    rtx.beginPath();
    rtx.moveTo(x, y);
    rtx.quadraticCurveTo(curveX, curveY, x + sway, y + len);
    rtx.stroke();
  }
  ctx.globalAlpha = 1;
  htx.globalAlpha = 1;
  rtx.globalAlpha = 1;

  return {
    map: finalizeSRGB(c, maxAniso, 2.2, 2.2),
    normalMap: heightCanvasToNormal(h, 3.6, maxAniso, 2.2, 2.2),
    roughnessMap: finalizeLinear(r, maxAniso, 2.2, 2.2),
  };
}

/** Spotted Iberian Lynx tawny pelt PBR with rosettes & crisp fur grain. */
function makeLynxFurPBR(maxAniso: number): PBRSet {
  const base = makeFurDetailPBR(maxAniso, '#c89b68', '#8a5d32', '#eed4ab', 9901, 0.72);
  const canvas = base.map.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(4419);
  for (let i = 0; i < 110; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rx = 5 + rand() * 8.5;
    ctx.fillStyle = 'rgba(26, 16, 10, 0.74)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.72, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  base.map.needsUpdate = true;
  return base;
}

/** Alpha-cutout realistic Mediterranean meadow grass tuft texture (curved tapered blades + golden seed tips). */
function makeGrassClumpPBR(maxAniso: number): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const size = 512;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  c.width = h.width = size;
  c.height = h.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  htx.fillStyle = '#808080';
  htx.fillRect(0, 0, size, size);
  const rand = mulberry32(5527);

  const bladeCount = 34;
  for (let i = 0; i < bladeCount; i++) {
    const t = i / (bladeCount - 1);
    const bx = size * (0.14 + t * 0.72) + (rand() - 0.5) * 28;
    const bh = size * (0.48 + rand() * 0.46) * (1 - Math.abs(t - 0.5) * 0.32);
    const bend = (t - 0.5) * size * 0.28 + (rand() - 0.5) * 65;
    const bw = 9 + rand() * 9;
    const dryMix = rand();

    const grad = ctx.createLinearGradient(bx, size, bx + bend, size - bh);
    if (dryMix > 0.72) {
      // Sun-kissed golden dry Mediterranean grass blade
      grad.addColorStop(0, '#2a3316');
      grad.addColorStop(0.35, '#596126');
      grad.addColorStop(0.76, '#9c9242');
      grad.addColorStop(1, '#c9b868');
    } else if (dryMix > 0.28) {
      // Lush olive-green wild grass blade
      grad.addColorStop(0, '#1f3014');
      grad.addColorStop(0.4, '#3f6326');
      grad.addColorStop(0.8, '#6f8f3b');
      grad.addColorStop(1, '#9ab254');
    } else {
      // Fresh deep emerald under-blade
      grad.addColorStop(0, '#16240e');
      grad.addColorStop(0.45, '#2d521e');
      grad.addColorStop(1, '#588235');
    }

    // Tapered curved grass blade silhouette
    const midX = bx + bend * 0.36;
    const midY = size - bh * 0.56;
    const tipX = bx + bend;
    const tipY = size - bh;

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx - bw, size + 6);
    ctx.quadraticCurveTo(midX - bw * 0.55, midY, tipX, tipY);
    ctx.quadraticCurveTo(midX + bw * 0.55, midY, bx + bw, size + 6);
    ctx.closePath();
    ctx.fill();

    // Central blade vein highlight for photorealistic grazing specular catch
    ctx.strokeStyle = 'rgba(222, 235, 168, 0.26)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx, size);
    ctx.quadraticCurveTo(midX, midY, tipX, tipY);
    ctx.stroke();

    // Subtle wheat/foxtail seed tuft on tallest blades
    if (dryMix > 0.78 && bh > size * 0.74) {
      ctx.fillStyle = 'rgba(218, 200, 128, 0.92)';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY + 12, 6, 18, Math.atan2(bend, bh) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Matching normal height ridge
    htx.fillStyle = '#d4d4d4';
    htx.beginPath();
    htx.moveTo(bx - bw * 0.85, size + 4);
    htx.quadraticCurveTo(midX - bw * 0.4, midY, tipX, tipY);
    htx.quadraticCurveTo(midX + bw * 0.4, midY, bx + bw * 0.85, size + 4);
    htx.closePath();
    htx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;

  const normalMap = heightCanvasToNormal(h, 2.2, maxAniso, 1, 1);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, normalMap };
}

/** Alpha-cutout serrated woodland fern frond texture (central rachis + individual leaflets). */
function makeFernFrondPBR(maxAniso: number): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  const hc = document.createElement('canvas');
  c.width = hc.width = w;
  c.height = hc.height = h;
  const ctx = c.getContext('2d')!;
  const htx = hc.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  htx.fillStyle = '#707070';
  htx.fillRect(0, 0, w, h);
  const rand = mulberry32(8317);

  // Central stem (rachis)
  const stemGrad = ctx.createLinearGradient(0, h, 0, 0);
  stemGrad.addColorStop(0, '#2a3d17');
  stemGrad.addColorStop(0.7, '#4d7329');
  stemGrad.addColorStop(1, '#7ea03f');
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.quadraticCurveTo(w * 0.5 + 4, h * 0.5, w * 0.5, 14);
  ctx.stroke();

  // Pairs of serrated pinnae (leaflets) tapering cleanly toward the frond tip
  const pairs = 19;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1); // 0 bottom -> 1 tip
    const py = h * (0.93 - t * 0.87);
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.96 + 0.14);
    const leafLen = w * 0.45 * envelope;
    const leafW = (13 - t * 6.5) * (0.85 + envelope * 0.3);

    for (const side of [-1, 1]) {
      const ang = side * (0.34 + t * 0.25);
      const ex = w * 0.5 + side * leafLen * Math.cos(ang * 0.3);
      const ey = py - leafLen * 0.36;

      const lg = ctx.createLinearGradient(w * 0.5, py, ex, ey);
      lg.addColorStop(0, '#274518');
      lg.addColorStop(0.45, '#467329');
      lg.addColorStop(0.85, rand() > 0.7 ? '#7da03e' : '#5e8c33');
      lg.addColorStop(1, '#84a644');

      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, py + leafW * 0.25);
      ctx.quadraticCurveTo(
        w * 0.5 + side * leafLen * 0.5,
        py - leafW * 1.1,
        ex,
        ey,
      );
      ctx.quadraticCurveTo(
        w * 0.5 + side * leafLen * 0.48,
        py + leafW * 0.65,
        w * 0.5,
        py + leafW * 0.45,
      );
      ctx.closePath();
      ctx.fill();

      // Subtle leaflet midrib highlight
      ctx.strokeStyle = 'rgba(182, 212, 118, 0.28)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, py);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      htx.fillStyle = '#cfcfcf';
      htx.beginPath();
      htx.moveTo(w * 0.5, py + leafW * 0.2);
      htx.quadraticCurveTo(w * 0.5 + side * leafLen * 0.5, py - leafW, ex, ey);
      htx.lineTo(w * 0.5, py + leafW * 0.4);
      htx.closePath();
      htx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;

  const normalMap = heightCanvasToNormal(hc, 2.0, maxAniso, 1, 1);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, normalMap };
}

/** Tattered aged-white linen nightgown PBR texture for La Niña de la Luna de Sangre. */
function makeGhostDressPBR(maxAniso: number): PBRSet {
  const size = 512;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(6661);

  // Off-white bone linen base darkening softly into damp ash & crimson-stained hem
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#dbd6cf');
  bg.addColorStop(0.55, '#c4bcb4');
  bg.addColorStop(0.8, '#8a7a78');
  bg.addColorStop(1, '#3b1e21');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  htx.fillStyle = '#808080';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#dcdcdc';
  rtx.fillRect(0, 0, size, size);

  // Subtle woven linen thread grain + pleated vertical folds
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * size;
    const wave = Math.sin(i * 0.72) * 0.5 + 0.5;
    ctx.fillStyle = wave > 0.5 ? 'rgba(255,250,245,0.08)' : 'rgba(25,18,22,0.14)';
    ctx.fillRect(x, 0, size / 64, size);
    const hv = Math.round(90 + wave * 90);
    htx.fillStyle = `rgba(${hv},${hv},${hv},0.65)`;
    htx.fillRect(x, 0, size / 64, size);
  }
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = 'rgba(40,35,38,0.05)';
    ctx.fillRect(0, y, size, 1);
  }

  // Damp soil & dried crimson smudges climbing from bottom hem
  for (let i = 0; i < 85; i++) {
    const x = rand() * size;
    const y = size * (0.62 + rand() * 0.38);
    const rad = 14 + rand() * 44;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    if (rand() > 0.45) {
      g.addColorStop(0, 'rgba(92, 18, 22, 0.42)');
      g.addColorStop(1, 'rgba(92, 18, 22, 0)');
    } else {
      g.addColorStop(0, 'rgba(42, 34, 30, 0.46)');
      g.addColorStop(1, 'rgba(42, 34, 30, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();

    // Damp spots are slightly glossier (lower roughness)
    rtx.fillStyle = 'rgba(128,128,128,0.35)';
    rtx.beginPath();
    rtx.arc(x, y, rad * 0.65, 0, Math.PI * 2);
    rtx.fill();
  }

  return {
    map: finalizeSRGB(c, maxAniso, 1, 1),
    normalMap: heightCanvasToNormal(h, 2.2, maxAniso, 1, 1),
    roughnessMap: finalizeLinear(r, maxAniso, 1, 1),
  };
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
  // Wind uniform shared by grass & fern PBR materials for gentle continuous sway
  foliageWindTime: { value: number };
  // Horror / Blood Moon Girl PBR materials
  ghostDressMat: THREE.MeshPhysicalMaterial;
  ghostSkinMat: THREE.MeshPhysicalMaterial;
  ghostHairMat: THREE.MeshPhysicalMaterial;
  ghostEyeMat: THREE.MeshBasicMaterial;
  ghostMistMat: THREE.MeshBasicMaterial;
  // Animal PBR materials (physical sheen + layered normal/roughness coats)
  furSquirrelMat: THREE.MeshPhysicalMaterial;
  furCreamMat: THREE.MeshPhysicalMaterial;
  furRabbitMat: THREE.MeshPhysicalMaterial;
  furHareMat: THREE.MeshPhysicalMaterial;
  furFoxMat: THREE.MeshPhysicalMaterial;
  furFoxDarkMat: THREE.MeshPhysicalMaterial;
  furBoarMat: THREE.MeshPhysicalMaterial;
  furWolfMat: THREE.MeshPhysicalMaterial;
  furDeerMat: THREE.MeshPhysicalMaterial;
  furLynxMat: THREE.MeshPhysicalMaterial;
  furBearMat: THREE.MeshPhysicalMaterial;
  furAlbinoMat: THREE.MeshPhysicalMaterial;
  furAuroraMat: THREE.MeshPhysicalMaterial;
  furStormMat: THREE.MeshPhysicalMaterial;
  phoenixGoldMat: THREE.MeshPhysicalMaterial;
  phoenixEmberMat: THREE.MeshPhysicalMaterial;
  spiritBarkMat: THREE.MeshStandardMaterial;
  spiritEmberMat: THREE.MeshBasicMaterial;
  antlerMat: THREE.MeshStandardMaterial;
  tuskMat: THREE.MeshPhysicalMaterial;
  hoofMat: THREE.MeshPhysicalMaterial;
  noseWetMat: THREE.MeshPhysicalMaterial;
  contactShadowTex: THREE.CanvasTexture;
  eyeAmberMat: THREE.MeshPhysicalMaterial;
  eyeDarkMat: THREE.MeshPhysicalMaterial;
  eyeCrimsonMat: THREE.MeshBasicMaterial;
  featherPartridgeMat: THREE.MeshPhysicalMaterial;
  featherOwlMat: THREE.MeshPhysicalMaterial;
  featherEagleDarkMat: THREE.MeshPhysicalMaterial;
  featherEagleWhiteMat: THREE.MeshPhysicalMaterial;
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

interface CachedCanvasTexMeta {
  canvas: HTMLCanvasElement;
  wrapS: THREE.Wrapping;
  wrapT: THREE.Wrapping;
  repeatX: number;
  repeatY: number;
  isColor: boolean;
}

function captureTexMeta(tex: THREE.CanvasTexture): CachedCanvasTexMeta {
  return {
    canvas: tex.image as HTMLCanvasElement,
    wrapS: tex.wrapS,
    wrapT: tex.wrapT,
    repeatX: tex.repeat.x,
    repeatY: tex.repeat.y,
    isColor: tex.colorSpace === THREE.SRGBColorSpace,
  };
}

function hydrateTexMeta(meta: CachedCanvasTexMeta, maxAnisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(meta.canvas);
  tex.wrapS = meta.wrapS;
  tex.wrapT = meta.wrapT;
  tex.repeat.set(meta.repeatX, meta.repeatY);
  tex.anisotropy = maxAnisotropy;
  if (meta.isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface CachedHuntingCanvases {
  ground: CachedLakeCanvasSet;
  pineBark: CachedLakeCanvasSet;
  corkBark: CachedLakeCanvasSet;
  foliage: CachedLakeCanvasSet;
  blindWood: CachedLakeCanvasSet;
  walnut: CachedLakeCanvasSet;
  camoNet: CachedCanvasTexMeta;
  gunmetalNormal: CachedCanvasTexMeta;
  gunmetalRough: CachedCanvasTexMeta;
  rock: CachedLakeCanvasSet;
  grassMap: CachedCanvasTexMeta;
  grassNormal: CachedCanvasTexMeta;
  fernMap: CachedCanvasTexMeta;
  fernNormal: CachedCanvasTexMeta;
  ghostDress: CachedLakeCanvasSet;
  squirrelFur: CachedLakeCanvasSet;
  rabbitFur: CachedLakeCanvasSet;
  hareFur: CachedLakeCanvasSet;
  foxFur: CachedLakeCanvasSet;
  boarFur: CachedLakeCanvasSet;
  wolfFur: CachedLakeCanvasSet;
  deerFur: CachedLakeCanvasSet;
  lynxFur: CachedLakeCanvasSet;
  bearFur: CachedLakeCanvasSet;
  auroraFur: CachedLakeCanvasSet;
  stormFur: CachedLakeCanvasSet;
  owlFeather: CachedLakeCanvasSet;
  partridgeFeather: CachedLakeCanvasSet;
  smokeTex: CachedCanvasTexMeta;
  muzzleTex: CachedCanvasTexMeta;
  dustTex: CachedCanvasTexMeta;
  contactShadowTex: CachedCanvasTexMeta;
}

let cachedHuntingCanvases: CachedHuntingCanvases | null = null;

export function createHuntingMaterials(maxAnisotropy: number): HuntingMaterialLibrary {
  let ground: PBRSet;
  let pineBark: PBRSet;
  let corkBark: PBRSet;
  let foliage: PBRSet;
  let blindWood: PBRSet;
  let walnut: PBRSet;
  let camoNet: THREE.CanvasTexture;
  let gunmetal: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  let rock: PBRSet;
  let grassClump: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture };
  let fernFrond: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture };
  let ghostDress: PBRSet;
  let squirrelFur: PBRSet;
  let rabbitFur: PBRSet;
  let hareFur: PBRSet;
  let foxFur: PBRSet;
  let boarFur: PBRSet;
  let wolfFur: PBRSet;
  let deerFur: PBRSet;
  let lynxFur: PBRSet;
  let bearFur: PBRSet;
  let auroraFur: PBRSet;
  let stormFur: PBRSet;
  let owlFeather: PBRSet;
  let partridgeFeather: PBRSet;
  let smokeTex: THREE.CanvasTexture;
  let muzzleTex: THREE.CanvasTexture;
  let dustTex: THREE.CanvasTexture;
  let contactShadowTex: THREE.CanvasTexture;

  if (!cachedHuntingCanvases) {
    if (cachedLakePbrCanvases) {
      ground = hydratePbrSet(cachedLakePbrCanvases.ground, maxAnisotropy);
      pineBark = hydratePbrSet(cachedLakePbrCanvases.pineBark, maxAnisotropy);
      foliage = hydratePbrSet(cachedLakePbrCanvases.foliage, maxAnisotropy);
      rock = hydratePbrSet(cachedLakePbrCanvases.rock, maxAnisotropy);
    } else {
      ground = makeForestGroundPBR(maxAnisotropy);
      pineBark = makeBarkPBR(maxAnisotropy, false);
      foliage = makeFoliagePBR(maxAnisotropy);
      rock = makeGranitePBR(maxAnisotropy);
      cachedLakePbrCanvases = {
        ground: capturePbrCanvases(ground),
        pineBark: capturePbrCanvases(pineBark),
        foliage: capturePbrCanvases(foliage),
        rock: capturePbrCanvases(rock),
      };
    }
    corkBark = makeBarkPBR(maxAnisotropy, true);
    blindWood = makeWoodGrainPBR(maxAnisotropy, false, 1.8, 1.8);
    walnut = makeWoodGrainPBR(maxAnisotropy, true, 1.4, 1.2);
    camoNet = makeCamoNetCanvasTexture(maxAnisotropy);
    gunmetal = makeGunmetalPBR(maxAnisotropy);
    grassClump = makeGrassClumpPBR(maxAnisotropy);
    fernFrond = makeFernFrondPBR(maxAnisotropy);
    ghostDress = makeGhostDressPBR(maxAnisotropy);

    squirrelFur = makeFurDetailPBR(maxAnisotropy, '#b45324', '#6b280d', '#e58e52', 101, 0.78);
    rabbitFur = makeFurDetailPBR(maxAnisotropy, '#8f795e', '#594732', '#c8b69d', 202, 0.82);
    hareFur = makeFurDetailPBR(maxAnisotropy, '#a98a5f', '#6b502c', '#e0c79e', 255, 0.78);
    foxFur = makeFurDetailPBR(maxAnisotropy, '#c45a22', '#7a2e0b', '#f2a15e', 303, 0.74);
    boarFur = makeFurDetailPBR(maxAnisotropy, '#3a2d24', '#1a120d', '#6e5a49', 404, 0.9);
    wolfFur = makeFurDetailPBR(maxAnisotropy, '#7a756c', '#3d3a35', '#cfc9be', 505, 0.78);
    deerFur = makeFurDetailPBR(maxAnisotropy, '#8b5732', '#52301a', '#cca178', 606, 0.76);
    lynxFur = makeLynxFurPBR(maxAnisotropy);
    bearFur = makeFurDetailPBR(maxAnisotropy, '#462c1c', '#21130a', '#7c5940', 707, 0.88);
    auroraFur = makeFurDetailPBR(maxAnisotropy, '#0e7490', '#1e1b4b', '#5eead4', 777, 0.56);
    stormFur = makeFurDetailPBR(maxAnisotropy, '#334155', '#0f172a', '#93c5fd', 888, 0.6);
    owlFeather = makeFurDetailPBR(maxAnisotropy, '#7d5f3e', '#382615', '#c8aa82', 808, 0.82);
    partridgeFeather = makeFurDetailPBR(maxAnisotropy, '#8c7d65', '#4a3f2f', '#d5c7ae', 909, 0.8);

    smokeTex = makeSoftParticleTexture('rgba(215, 212, 204, 0.7)');
    muzzleTex = makeSoftParticleTexture('rgba(255, 214, 118, 0.96)');
    dustTex = makeSoftParticleTexture('rgba(255, 238, 178, 0.85)');
    contactShadowTex = makeSoftParticleTexture('rgba(12, 10, 8, 0.62)');

    cachedHuntingCanvases = {
      ground: cachedLakePbrCanvases.ground,
      pineBark: cachedLakePbrCanvases.pineBark,
      corkBark: capturePbrCanvases(corkBark),
      foliage: cachedLakePbrCanvases.foliage,
      blindWood: capturePbrCanvases(blindWood),
      walnut: capturePbrCanvases(walnut),
      camoNet: captureTexMeta(camoNet),
      gunmetalNormal: captureTexMeta(gunmetal.normalMap),
      gunmetalRough: captureTexMeta(gunmetal.roughnessMap),
      rock: cachedLakePbrCanvases.rock,
      grassMap: captureTexMeta(grassClump.map),
      grassNormal: captureTexMeta(grassClump.normalMap),
      fernMap: captureTexMeta(fernFrond.map),
      fernNormal: captureTexMeta(fernFrond.normalMap),
      ghostDress: capturePbrCanvases(ghostDress),
      squirrelFur: capturePbrCanvases(squirrelFur),
      rabbitFur: capturePbrCanvases(rabbitFur),
      hareFur: capturePbrCanvases(hareFur),
      foxFur: capturePbrCanvases(foxFur),
      boarFur: capturePbrCanvases(boarFur),
      wolfFur: capturePbrCanvases(wolfFur),
      deerFur: capturePbrCanvases(deerFur),
      lynxFur: capturePbrCanvases(lynxFur),
      bearFur: capturePbrCanvases(bearFur),
      auroraFur: capturePbrCanvases(auroraFur),
      stormFur: capturePbrCanvases(stormFur),
      owlFeather: capturePbrCanvases(owlFeather),
      partridgeFeather: capturePbrCanvases(partridgeFeather),
      smokeTex: captureTexMeta(smokeTex),
      muzzleTex: captureTexMeta(muzzleTex),
      dustTex: captureTexMeta(dustTex),
      contactShadowTex: captureTexMeta(contactShadowTex),
    };
  } else {
    const c = cachedHuntingCanvases;
    ground = hydratePbrSet(c.ground, maxAnisotropy);
    pineBark = hydratePbrSet(c.pineBark, maxAnisotropy);
    corkBark = hydratePbrSet(c.corkBark, maxAnisotropy);
    foliage = hydratePbrSet(c.foliage, maxAnisotropy);
    blindWood = hydratePbrSet(c.blindWood, maxAnisotropy);
    walnut = hydratePbrSet(c.walnut, maxAnisotropy);
    camoNet = hydrateTexMeta(c.camoNet, maxAnisotropy);
    gunmetal = {
      normalMap: hydrateTexMeta(c.gunmetalNormal, maxAnisotropy),
      roughnessMap: hydrateTexMeta(c.gunmetalRough, maxAnisotropy),
    };
    rock = hydratePbrSet(c.rock, maxAnisotropy);
    grassClump = {
      map: hydrateTexMeta(c.grassMap, maxAnisotropy),
      normalMap: hydrateTexMeta(c.grassNormal, maxAnisotropy),
    };
    fernFrond = {
      map: hydrateTexMeta(c.fernMap, maxAnisotropy),
      normalMap: hydrateTexMeta(c.fernNormal, maxAnisotropy),
    };
    ghostDress = hydratePbrSet(c.ghostDress, maxAnisotropy);
    squirrelFur = hydratePbrSet(c.squirrelFur, maxAnisotropy);
    rabbitFur = hydratePbrSet(c.rabbitFur, maxAnisotropy);
    hareFur = hydratePbrSet(c.hareFur, maxAnisotropy);
    foxFur = hydratePbrSet(c.foxFur, maxAnisotropy);
    boarFur = hydratePbrSet(c.boarFur, maxAnisotropy);
    wolfFur = hydratePbrSet(c.wolfFur, maxAnisotropy);
    deerFur = hydratePbrSet(c.deerFur, maxAnisotropy);
    lynxFur = hydratePbrSet(c.lynxFur, maxAnisotropy);
    bearFur = hydratePbrSet(c.bearFur, maxAnisotropy);
    auroraFur = hydratePbrSet(c.auroraFur, maxAnisotropy);
    stormFur = hydratePbrSet(c.stormFur, maxAnisotropy);
    owlFeather = hydratePbrSet(c.owlFeather, maxAnisotropy);
    partridgeFeather = hydratePbrSet(c.partridgeFeather, maxAnisotropy);
    smokeTex = hydrateTexMeta(c.smokeTex, 1);
    muzzleTex = hydrateTexMeta(c.muzzleTex, 1);
    dustTex = hydrateTexMeta(c.dustTex, 1);
    contactShadowTex = hydrateTexMeta(c.contactShadowTex, 1);
  }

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

  const foliageWindTime = { value: 0 };
  const applyWindSway = (mat: THREE.MeshStandardMaterial, amp: number, speed: number) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = foliageWindTime;
      shader.vertexShader =
        `uniform float uWindTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float hFactor = clamp(uv.y, 0.0, 1.0);
          hFactor = hFactor * hFactor;
          float phase = 0.0;
          #ifdef USE_INSTANCING
            phase = instanceMatrix[3][0] * 0.43 + instanceMatrix[3][2] * 0.37;
          #endif
          transformed.x += sin(uWindTime * ${speed.toFixed(2)} + phase) * ${amp.toFixed(3)} * hFactor;
          transformed.z += cos(uWindTime * ${(speed * 0.78).toFixed(2)} + phase * 1.3) * ${(amp * 0.65).toFixed(3)} * hFactor;`,
        );
    };
    mat.customProgramCacheKey = () => `hunt_wind_${amp}_${speed}`;
  };

  const fernMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: fernFrond.map,
    normalMap: fernFrond.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    alphaTest: 0.38,
    roughness: 0.74,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  applyWindSway(fernMat, 0.09, 1.5);

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: grassClump.map,
    normalMap: grassClump.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    alphaTest: 0.34,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  applyWindSway(grassMat, 0.14, 2.05);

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

  const furMat = (set: PBRSet, sheenHex: number, sheenStr = 0.68, rough = 0.88, metal = 0.02) =>
    new THREE.MeshPhysicalMaterial({
      map: set.map,
      normalMap: set.normalMap,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: set.roughnessMap,
      roughness: rough,
      metalness: metal,
      sheen: sheenStr,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color(sheenHex),
    });

  const furSquirrelMat = furMat(squirrelFur, 0xf6b984, 0.78);
  const furCreamMat = new THREE.MeshPhysicalMaterial({
    color: 0xede2cd,
    normalMap: rabbitFur.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.82,
    metalness: 0.0,
    sheen: 0.72,
    sheenColor: new THREE.Color(0xfffaf0),
  });
  const furRabbitMat = furMat(rabbitFur, 0xd8c8b0, 0.74);
  const furHareMat = furMat(hareFur, 0xe8d6b2, 0.74);
  const furFoxMat = furMat(foxFur, 0xfbbf77, 0.85, 0.84);
  const furFoxDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x201814,
    normalMap: foxFur.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.84,
    metalness: 0.03,
    sheen: 0.45,
    sheenColor: new THREE.Color(0x6b5344),
  });
  const furBoarMat = furMat(boarFur, 0x8c7058, 0.42, 0.92);
  const furWolfMat = furMat(wolfFur, 0xe2dfd8, 0.82, 0.86);
  const furDeerMat = furMat(deerFur, 0xe6be91, 0.78, 0.82);
  const furLynxMat = furMat(lynxFur, 0xf6d8b0, 0.86, 0.8);
  const furBearMat = furMat(bearFur, 0x9c724d, 0.56, 0.9);

  const furAlbinoMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f8fc,
    emissive: new THREE.Color(0x93c5fd),
    emissiveIntensity: 0.2,
    normalMap: deerFur.normalMap,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.5,
    metalness: 0.05,
    sheen: 1.0,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0xe0f2fe),
    clearcoat: 0.28,
  });

  const furAuroraMat = new THREE.MeshPhysicalMaterial({
    map: auroraFur.map,
    normalMap: auroraFur.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: auroraFur.roughnessMap,
    emissive: new THREE.Color(0x14b8a6),
    emissiveIntensity: 0.28,
    roughness: 0.55,
    metalness: 0.14,
    sheen: 1.0,
    sheenColor: new THREE.Color(0xa7f3d0),
    iridescence: 0.85,
    iridescenceIOR: 1.4,
  });

  const furStormMat = new THREE.MeshPhysicalMaterial({
    map: stormFur.map,
    normalMap: stormFur.normalMap,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: stormFur.roughnessMap,
    emissive: new THREE.Color(0x1d4ed8),
    emissiveIntensity: 0.18,
    roughness: 0.62,
    metalness: 0.08,
    sheen: 0.85,
    sheenColor: new THREE.Color(0x93c5fd),
    clearcoat: 0.32, // wet storm-soaked fur glint!
  });

  const phoenixGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color(0xea580c),
    emissiveIntensity: 0.55,
    normalMap: owlFeather.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.28,
    metalness: 0.72,
    iridescence: 0.9,
    clearcoat: 0.7,
  });

  const phoenixEmberMat = new THREE.MeshPhysicalMaterial({
    color: 0xfef08a,
    emissive: new THREE.Color(0xf97316),
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.25,
    side: THREE.DoubleSide,
  });

  const ghostDressMat = new THREE.MeshPhysicalMaterial({
    map: ghostDress.map,
    normalMap: ghostDress.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: ghostDress.roughnessMap,
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.75,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xfee2e2),
    side: THREE.DoubleSide,
  });

  const ghostSkinMat = new THREE.MeshPhysicalMaterial({
    color: 0xd6cfc9,
    emissive: new THREE.Color(0x1c1416),
    emissiveIntensity: 0.22,
    roughness: 0.52,
    metalness: 0.02,
    clearcoat: 0.16, // cold clammy moonlight skin sheen
    clearcoatRoughness: 0.45,
    sheen: 0.35,
    sheenColor: new THREE.Color(0xfecdd3),
  });

  const ghostHairMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f0d0f,
    normalMap: wolfFur.normalMap,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughness: 0.38,
    metalness: 0.08,
    sheen: 0.55,
    sheenColor: new THREE.Color(0x7f1d1d),
    side: THREE.DoubleSide,
  });

  const ghostEyeMat = new THREE.MeshBasicMaterial({ color: 0xff1e3c });
  const ghostMistMat = new THREE.MeshBasicMaterial({
    map: smokeTex,
    color: 0xf4c2c2,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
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
  const antlerMat = new THREE.MeshStandardMaterial({
    color: 0xbfb097,
    normalMap: pineBark.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.58,
    metalness: 0.04,
  });
  const tuskMat = new THREE.MeshPhysicalMaterial({
    color: 0xf5eedb,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.45,
  });
  const hoofMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c1917,
    roughness: 0.34,
    metalness: 0.12,
    clearcoat: 0.35,
  });
  const noseWetMat = new THREE.MeshPhysicalMaterial({
    color: 0x111010,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
  });

  const eyeAmberMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color(0x92400e),
    emissiveIntensity: 0.48,
    roughness: 0.05,
    metalness: 0.08,
    clearcoat: 1.0,
  });
  const eyeDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0b0c,
    roughness: 0.03,
    metalness: 0.1,
    clearcoat: 1.0,
  });
  const eyeCrimsonMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });

  const featherPartridgeMat = furMat(partridgeFeather, 0xd8cbb6, 0.62, 0.86);
  const featherOwlMat = furMat(owlFeather, 0xd1b38e, 0.66, 0.86);
  const featherEagleDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b2413,
    normalMap: owlFeather.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.72,
    metalness: 0.06,
    sheen: 0.45,
    sheenColor: new THREE.Color(0x9c7852),
    side: THREE.DoubleSide,
  });
  const featherEagleWhiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2ead9,
    normalMap: owlFeather.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.68,
    metalness: 0.02,
    sheen: 0.65,
    sheenColor: new THREE.Color(0xffffff),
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
    grassClump.map, grassClump.normalMap,
    fernFrond.map, fernFrond.normalMap,
    ghostDress.map, ghostDress.normalMap, ghostDress.roughnessMap,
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
    auroraFur.map, auroraFur.normalMap, auroraFur.roughnessMap,
    stormFur.map, stormFur.normalMap, stormFur.roughnessMap,
    owlFeather.map, owlFeather.normalMap, owlFeather.roughnessMap,
    partridgeFeather.map, partridgeFeather.normalMap, partridgeFeather.roughnessMap,
    smokeTex, muzzleTex, dustTex, contactShadowTex,
  ];

  const materials: THREE.Material[] = [
    groundMat, pineBarkMat, corkBarkMat, foliageMat, fernMat, grassMat,
    blindWoodMat, blindLogMat, camoNetMat, rockMat,
    walnutStockMat, bluedSteelMat, tacticalSteelMat, brassMat, polymerMat,
    gloveMat, skinMat, shellHullMat, shellHullSpentMat, opticGlassMat, opticDotMat,
    ghostDressMat, ghostSkinMat, ghostHairMat, ghostEyeMat, ghostMistMat,
    furSquirrelMat, furCreamMat, furRabbitMat, furHareMat, furFoxMat, furFoxDarkMat,
    furBoarMat, furWolfMat, furDeerMat, furLynxMat, furBearMat, furAlbinoMat,
    furAuroraMat, furStormMat, phoenixGoldMat, phoenixEmberMat,
    spiritBarkMat, spiritEmberMat, antlerMat, tuskMat, hoofMat, noseWetMat,
    eyeAmberMat, eyeDarkMat, eyeCrimsonMat,
    featherPartridgeMat, featherOwlMat, featherEagleDarkMat, featherEagleWhiteMat, beakMat,
    chitinEmeraldMat, chitinGoldMat, mantisMat, mothWingMat, fireflyGlowMat, translucentWingMat,
  ];

  return {
    foliageWindTime,
    groundMat, pineBarkMat, corkBarkMat, foliageMat, fernMat, grassMat,
    blindWoodMat, blindLogMat, camoNetMat, rockMat,
    walnutStockMat, bluedSteelMat, tacticalSteelMat, brassMat, polymerMat,
    gloveMat, skinMat, shellHullMat, shellHullSpentMat, opticGlassMat, opticDotMat,
    ghostDressMat, ghostSkinMat, ghostHairMat, ghostEyeMat, ghostMistMat,
    furSquirrelMat, furCreamMat, furRabbitMat, furHareMat, furFoxMat, furFoxDarkMat,
    furBoarMat, furWolfMat, furDeerMat, furLynxMat, furBearMat, furAlbinoMat,
    furAuroraMat, furStormMat, phoenixGoldMat, phoenixEmberMat,
    spiritBarkMat, spiritEmberMat, antlerMat, tuskMat, hoofMat, noseWetMat,
    contactShadowTex,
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

export interface LakeEnvironmentMaterials {
  groundMat: THREE.MeshStandardMaterial;
  pineBarkMat: THREE.MeshStandardMaterial;
  foliageMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

interface CachedLakeCanvasSet {
  mapCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  roughnessCanvas: HTMLCanvasElement;
  repeatX: number;
  repeatY: number;
}

let cachedLakePbrCanvases: {
  ground: CachedLakeCanvasSet;
  pineBark: CachedLakeCanvasSet;
  foliage: CachedLakeCanvasSet;
  rock: CachedLakeCanvasSet;
} | null = null;

function capturePbrCanvases(set: PBRSet): CachedLakeCanvasSet {
  return {
    mapCanvas: set.map.image as HTMLCanvasElement,
    normalCanvas: set.normalMap.image as HTMLCanvasElement,
    roughnessCanvas: set.roughnessMap.image as HTMLCanvasElement,
    repeatX: set.map.repeat.x,
    repeatY: set.map.repeat.y,
  };
}

function hydratePbrSet(cached: CachedLakeCanvasSet, maxAnisotropy: number): PBRSet {
  const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(cached.repeatX, cached.repeatY);
    tex.anisotropy = maxAnisotropy;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    map: wrap(cached.mapCanvas, true),
    normalMap: wrap(cached.normalCanvas, false),
    roughnessMap: wrap(cached.roughnessCanvas, false),
  };
}

/**
 * Fast cached PBR material builder exclusively for Lago del Pinar.
 * Generates the exact same procedural albedo/normal/roughness PBR maps for ground,
 * pine bark, foliage, and granite boulders — without building 65+ unused hunting textures.
 */
export function createLakeEnvironmentMaterials(maxAnisotropy: number): LakeEnvironmentMaterials {
  let ground: PBRSet;
  let pineBark: PBRSet;
  let foliage: PBRSet;
  let rock: PBRSet;

  if (!cachedLakePbrCanvases) {
    ground = makeForestGroundPBR(maxAnisotropy);
    pineBark = makeBarkPBR(maxAnisotropy, false);
    foliage = makeFoliagePBR(maxAnisotropy);
    rock = makeGranitePBR(maxAnisotropy);
    cachedLakePbrCanvases = {
      ground: capturePbrCanvases(ground),
      pineBark: capturePbrCanvases(pineBark),
      foliage: capturePbrCanvases(foliage),
      rock: capturePbrCanvases(rock),
    };
  } else {
    ground = hydratePbrSet(cachedLakePbrCanvases.ground, maxAnisotropy);
    pineBark = hydratePbrSet(cachedLakePbrCanvases.pineBark, maxAnisotropy);
    foliage = hydratePbrSet(cachedLakePbrCanvases.foliage, maxAnisotropy);
    rock = hydratePbrSet(cachedLakePbrCanvases.rock, maxAnisotropy);
  }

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

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: foliage.map,
    normalMap: foliage.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: foliage.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    map: rock.map,
    normalMap: rock.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: rock.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
  });

  const textures = [
    ground.map, ground.normalMap, ground.roughnessMap,
    pineBark.map, pineBark.normalMap, pineBark.roughnessMap,
    foliage.map, foliage.normalMap, foliage.roughnessMap,
    rock.map, rock.normalMap, rock.roughnessMap,
  ];
  const materials = [groundMat, pineBarkMat, foliageMat, rockMat];

  return {
    groundMat,
    pineBarkMat,
    foliageMat,
    rockMat,
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/** Atmospheric Rayleigh/Mie sunlit sky dome with drifting clouds & multi-event morph (Mythic / Blood Moon / Eclipse / Aurora / Storm). */
export function createHuntingSkyDome(): {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uMythicMix: { value: number };
    uBloodMix: { value: number };
    uEclipseMix: { value: number };
    uAuroraMix: { value: number };
    uStormMix: { value: number };
    uGoldenMix: { value: number };
    uSpiritMix: { value: number };
    uFrostMix: { value: number };
    uFireflyMix: { value: number };
    uLightning: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uMoonDir: { value: THREE.Vector3 };
  };
  dispose: () => void;
} {
  const geo = new THREE.SphereGeometry(260, 40, 24);
  const uniforms = {
    uTime: { value: 0 },
    uMythicMix: { value: 0 },
    uBloodMix: { value: 0 },
    uEclipseMix: { value: 0 },
    uAuroraMix: { value: 0 },
    uStormMix: { value: 0 },
    uGoldenMix: { value: 0 },
    uSpiritMix: { value: 0 },
    uFrostMix: { value: 0 },
    uFireflyMix: { value: 0 },
    uLightning: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.46, 0.38, -0.8).normalize() },
    uMoonDir: { value: new THREE.Vector3(0.0, 0.25, -0.96).normalize() },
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
      uniform float uBloodMix;
      uniform float uEclipseMix;
      uniform float uAuroraMix;
      uniform float uStormMix;
      uniform float uGoldenMix;
      uniform float uSpiritMix;
      uniform float uFrostMix;
      uniform float uFireflyMix;
      uniform float uLightning;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;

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

        // 1. Crisp Andalusian golden-blue daylight sky
        vec3 dayZenith = vec3(0.18, 0.44, 0.78);
        vec3 dayMid = vec3(0.52, 0.74, 0.88);
        vec3 dayHorizon = vec3(0.86, 0.87, 0.79);
        vec3 sky = mix(dayHorizon, dayMid, smoothstep(0.0, 0.24, h));
        sky = mix(sky, dayZenith, smoothstep(0.22, 0.85, h));

        float cl = 0.0;
        float cloudFade = smoothstep(0.02, 0.22, d.y) * smoothstep(0.95, 0.3, d.y);
        if (d.y > 0.02) {
          vec2 cuv = d.xz / (d.y + 0.16) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          cl = smoothstep(0.47, 0.78, fbm(cuv));
          vec3 cloudCol = mix(vec3(0.76, 0.8, 0.84), vec3(1.0, 0.98, 0.92), clamp(dot(d, uSunDir) * 0.7 + 0.5, 0.0, 1.0));
          sky = mix(sky, cloudCol, cl * cloudFade * 0.58);
        }

        float sDot = max(dot(d, uSunDir), 0.0);
        sky += vec3(1.0, 0.89, 0.62) * pow(sDot, 12.0) * 0.38;
        sky += vec3(1.0, 0.97, 0.86) * pow(sDot, 140.0) * 1.35;

        // 2. Classic mythic twilight sky shift (silver-violet mystic aura)
        vec3 mythZenith = vec3(0.11, 0.08, 0.24);
        vec3 mythHorizon = vec3(0.46, 0.28, 0.44);
        vec3 mythSky = mix(mythHorizon, mythZenith, smoothstep(0.0, 0.55, h));
        mythSky += vec3(0.95, 0.58, 0.82) * pow(sDot, 10.0) * 0.4;
        sky = mix(sky, mythSky, uMythicMix);

        // 3. BLOOD MOON EVENT: Sun turns into a massive pulsing crimson Blood Moon with dark craters & eerie whitish-red mist horizon!
        if (uBloodMix > 0.001) {
          vec3 bZenith = vec3(0.05, 0.015, 0.025);
          vec3 bMid = vec3(0.24, 0.045, 0.058);
          vec3 bHorizon = vec3(0.76, 0.48, 0.50); // eerie pale whitish-red horizon haze!
          vec3 bSky = mix(bHorizon, bMid, smoothstep(0.0, 0.22, h));
          bSky = mix(bSky, bZenith, smoothstep(0.2, 0.82, h));

          // Ominous fast-moving ash-lit clouds silhouetted against crimson halo
          float mDot = max(dot(d, uMoonDir), 0.0);
          if (d.y > 0.01) {
            vec2 bcuv = d.xz / (d.y + 0.14) * 1.85 + vec2(uTime * 0.032, -uTime * 0.012);
            float bcl = smoothstep(0.38, 0.82, fbm(bcuv));
            vec3 bCloudCol = mix(vec3(0.10, 0.04, 0.05), vec3(0.86, 0.20, 0.24), pow(mDot, 4.0) * 0.85);
            bSky = mix(bSky, bCloudCol, bcl * smoothstep(0.0, 0.2, d.y) * 0.65);
          }

          // Pulsing atmospheric blood corona
          float pulse = 0.92 + 0.08 * sin(uTime * 2.1);
          bSky += vec3(0.95, 0.12, 0.16) * pow(mDot, 6.0) * 0.72 * pulse;
          bSky += vec3(1.0, 0.28, 0.24) * pow(mDot, 36.0) * 0.95 * pulse;

          // Giant detailed procedural Blood Moon disc with dark lunar maria craters
          float moonDisc = smoothstep(0.9905, 0.9922, mDot);
          if (moonDisc > 0.001) {
            vec3 mUp = normalize(vec3(0.0, 1.0, 0.0) - uMoonDir * uMoonDir.y);
            vec3 mRight = normalize(cross(mUp, uMoonDir));
            vec3 rel = d - uMoonDir * mDot;
            vec2 mUv = vec2(dot(rel, mRight), dot(rel, mUp)) * 7.5;
            float craters = fbm(mUv * 1.65 + vec2(1.7, 3.1));
            float fine = vnoise(mUv * 5.2);
            vec3 moonLight = vec3(1.0, 0.34, 0.22);
            vec3 moonDark = vec3(0.38, 0.03, 0.04);
            vec3 moonTex = mix(moonDark, moonLight, smoothstep(0.28, 0.78, craters * 0.8 + fine * 0.22));
            // Subtle limb darkening
            float limb = smoothstep(0.9905, 0.9958, mDot);
            moonTex *= (0.7 + 0.45 * limb) * (1.1 + 0.15 * sin(uTime * 2.1));
            bSky = mix(bSky, moonTex, moonDisc);
          }
          sky = mix(sky, bSky, uBloodMix);
        }

        // 4. SOLAR ECLIPSE EVENT (Phoenix of Ash): blackened corona ring with blazing gold halo
        if (uEclipseMix > 0.001) {
          vec3 eZenith = vec3(0.05, 0.03, 0.02);
          vec3 eHorizon = vec3(0.68, 0.28, 0.08);
          vec3 eSky = mix(eHorizon, eZenith, smoothstep(0.0, 0.52, h));
          float eDot = max(dot(d, uMoonDir), 0.0);
          float outerGlow = pow(eDot, 14.0) * 1.3;
          float rimRing = smoothstep(0.986, 0.991, eDot) * (1.0 - smoothstep(0.9915, 0.9935, eDot));
          float core = smoothstep(0.992, 0.9935, eDot);
          eSky += vec3(1.0, 0.55, 0.14) * outerGlow;
          eSky += vec3(1.0, 0.92, 0.52) * rimRing * 2.8;
          eSky = mix(eSky, vec3(0.02, 0.01, 0.01), core);
          sky = mix(sky, eSky, uEclipseMix);
        }

        // 5. AURORA BOREALIS EVENT (Aurora Fox): shimmering emerald-cyan-violet sky ribbons
        if (uAuroraMix > 0.001) {
          vec3 aZenith = vec3(0.02, 0.04, 0.12);
          vec3 aHorizon = vec3(0.08, 0.22, 0.26);
          vec3 aSky = mix(aHorizon, aZenith, smoothstep(0.0, 0.55, h));
          if (d.y > 0.04) {
            float ribbon = sin(d.x * 7.5 + fbm(vec2(d.x * 2.5 + uTime * 0.12, d.z * 2.0)) * 5.0 + uTime * 0.45);
            float curtain = smoothstep(0.35, 0.98, ribbon) * smoothstep(0.06, 0.28, d.y) * smoothstep(0.85, 0.25, d.y);
            vec3 aCol = mix(vec3(0.08, 0.95, 0.62), vec3(0.62, 0.32, 0.98), clamp((d.y - 0.15) * 1.9, 0.0, 1.0));
            aSky += aCol * curtain * 0.72;
          }
          // Twinkling stars
          float st = hash(floor(d.xz / (d.y + 0.15) * 90.0));
          if (st > 0.996 && d.y > 0.12) {
            aSky += vec3(0.9, 0.97, 1.0) * (0.6 + 0.4 * sin(uTime * 3.0 + st * 90.0));
          }
          sky = mix(sky, aSky, uAuroraMix);
        }

        // 6. THUNDERSTORM EVENT (Storm Wolf): brooding slate clouds + sudden lightning flash
        if (uStormMix > 0.001) {
          vec3 stZenith = vec3(0.08, 0.11, 0.17);
          vec3 stHorizon = vec3(0.24, 0.30, 0.38);
          vec3 stSky = mix(stHorizon, stZenith, smoothstep(0.0, 0.5, h));
          if (d.y > 0.01) {
            vec2 scuv = d.xz / (d.y + 0.14) * 2.1 + vec2(uTime * 0.045, uTime * 0.016);
            float scl = smoothstep(0.32, 0.8, fbm(scuv));
            stSky = mix(stSky, vec3(0.06, 0.09, 0.13), scl * 0.62);
          }
          stSky += vec3(0.75, 0.88, 1.0) * uLightning * 1.15;
          sky = mix(sky, stSky, uStormMix);
        }

        // 7. GOLDEN RELIC EVENT (Ciervo Volante de Oro): radiant molten gold & warm amber heavens!
        if (uGoldenMix > 0.001) {
          vec3 gZenith = vec3(0.36, 0.18, 0.03);
          vec3 gMid = vec3(0.88, 0.56, 0.12);
          vec3 gHorizon = vec3(1.0, 0.88, 0.42);
          vec3 gSky = mix(gHorizon, gMid, smoothstep(0.0, 0.28, h));
          gSky = mix(gSky, gZenith, smoothstep(0.24, 0.85, h));
          if (d.y > 0.02) {
            vec2 gcuv = d.xz / (d.y + 0.15) * 1.55 + vec2(uTime * 0.014, uTime * 0.006);
            float gcl = smoothstep(0.42, 0.8, fbm(gcuv));
            gSky = mix(gSky, vec3(1.0, 0.94, 0.68), gcl * smoothstep(0.0, 0.2, d.y) * 0.55);
          }
          float gDot = max(dot(d, uMoonDir), 0.0);
          gSky += vec3(1.0, 0.85, 0.35) * pow(gDot, 7.0) * 0.85;
          gSky += vec3(1.0, 0.98, 0.78) * pow(gDot, 64.0) * 1.6;
          sky = mix(sky, gSky, uGoldenMix);
        }

        // 8. SPIRIT EVENT (Espíritu del Alcornocal): ancient crimson-amber enchanted dusk & ember moon
        if (uSpiritMix > 0.001) {
          vec3 spZenith = vec3(0.14, 0.04, 0.07);
          vec3 spMid = vec3(0.46, 0.14, 0.12);
          vec3 spHorizon = vec3(0.92, 0.58, 0.26); // warm golden-crimson forest mist horizon
          vec3 spSky = mix(spHorizon, spMid, smoothstep(0.0, 0.26, h));
          spSky = mix(spSky, spZenith, smoothstep(0.22, 0.82, h));
          float spDot = max(dot(d, uMoonDir), 0.0);
          spSky += vec3(1.0, 0.64, 0.22) * pow(spDot, 8.0) * 0.78;
          spSky += vec3(1.0, 0.32, 0.26) * pow(spDot, 42.0) * 0.95;
          if (d.y > 0.02) {
            vec2 spuv = d.xz / (d.y + 0.16) * 1.6 + vec2(-uTime * 0.018, uTime * 0.007);
            float spcl = smoothstep(0.4, 0.8, fbm(spuv));
            spSky = mix(spSky, vec3(0.82, 0.32, 0.18), spcl * smoothstep(0.0, 0.22, d.y) * 0.45);
          }
          sky = mix(sky, spSky, uSpiritMix);
        }

        // 9. SILVER FROST EVENT (Ciervo Albino): crystalline sapphire-silver moonlit twilight
        if (uFrostMix > 0.001) {
          vec3 fZenith = vec3(0.06, 0.14, 0.30);
          vec3 fMid = vec3(0.28, 0.46, 0.70);
          vec3 fHorizon = vec3(0.82, 0.91, 0.99);
          vec3 fSky = mix(fHorizon, fMid, smoothstep(0.0, 0.28, h));
          fSky = mix(fSky, fZenith, smoothstep(0.25, 0.85, h));
          float fDot = max(dot(d, uMoonDir), 0.0);
          fSky += vec3(0.75, 0.90, 1.0) * pow(fDot, 12.0) * 0.65;
          float fMoon = smoothstep(0.992, 0.9935, fDot);
          fSky = mix(fSky, vec3(0.96, 0.99, 1.0), fMoon);
          sky = mix(sky, fSky, uFrostMix);
        }

        // 10. ASTRAL FIREFLY EVENT (Luciérnaga Astral): velvet indigo starfield & bioluminescent nebula
        if (uFireflyMix > 0.001) {
          vec3 ffZenith = vec3(0.03, 0.02, 0.11);
          vec3 ffHorizon = vec3(0.16, 0.11, 0.34);
          vec3 ffSky = mix(ffHorizon, ffZenith, smoothstep(0.0, 0.58, h));
          if (d.y > 0.02) {
            float neb = fbm(d.xz / (d.y + 0.18) * 1.9 + vec2(uTime * 0.01, 0.0));
            vec3 nebCol = mix(vec3(0.16, 0.78, 0.64), vec3(0.76, 0.26, 0.92), neb);
            ffSky += nebCol * smoothstep(0.45, 0.88, neb) * 0.34;
          }
          float st = hash(floor(d.xz / (d.y + 0.12) * 115.0));
          if (st > 0.9945 && d.y > 0.08) {
            ffSky += mix(vec3(0.85, 1.0, 0.9), vec3(1.0, 0.82, 1.0), fract(st * 137.0)) * (0.65 + 0.35 * sin(uTime * 4.2 + st * 90.0));
          }
          sky = mix(sky, ffSky, uFireflyMix);
        }

        gl_FragColor = vec4(sky, 1.0);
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
