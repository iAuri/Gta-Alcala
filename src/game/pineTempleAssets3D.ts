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

/** Convert a grayscale height canvas into a tileable tangent-space OpenGL normal map. */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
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

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel-like gradient for crisp rock/bark/wood edges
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
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      d[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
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

function finalizeColorTex(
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

function finalizeLinearTex(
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

interface PBRMapSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/** Realistic Andalusian piedra seca (dry-stone limestone masonry) with moss, lichen, pockmarks & micro-relief. */
function makeDryStonePBR(maxAniso: number, mossy = true, repeatX = 1.6, repeatY = 2.6): PBRMapSet {
  const size = 512;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(mossy ? 4109 : 8821);

  // Deep recessed mortar shadows
  ctx.fillStyle = mossy ? '#1b2016' : '#211d17';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#0c0c0c';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#ececec'; // very matte crevices
  rtx.fillRect(0, 0, size, size);

  const rows = 6;
  const rowH = size / rows;
  const palettes = [
    [136, 126, 108],
    [118, 110, 95],
    [146, 132, 110],
    [104, 98, 86],
    [126, 120, 102],
    [140, 128, 114],
  ];

  const drawBlock = (
    ox: number,
    oy: number,
    w: number,
    bh: number,
    base: number[],
    shade: number,
    pts: [number, number][],
  ) => {
    const trace = (tCtx: CanvasRenderingContext2D) => {
      tCtx.beginPath();
      tCtx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) tCtx.lineTo(pts[i][0], pts[i][1]);
      tCtx.closePath();
    };

    const cr = Math.min(255, Math.round(base[0] * shade));
    const cg = Math.min(255, Math.round(base[1] * shade));
    const cb = Math.min(255, Math.round(base[2] * shade));

    const grad = ctx.createLinearGradient(ox, oy, ox + w * 0.25, oy + bh);
    grad.addColorStop(0, `rgb(${Math.min(255, cr + 14)},${Math.min(255, cg + 12)},${Math.min(255, cb + 10)})`);
    grad.addColorStop(0.55, `rgb(${cr},${cg},${cb})`);
    grad.addColorStop(1, `rgb(${Math.max(12, cr - 22)},${Math.max(12, cg - 20)},${Math.max(10, cb - 18)})`);
    trace(ctx);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 16, 12, 0.9)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Soft bevel highlight on upper stone face in height map
    const hBase = Math.round(168 + rand() * 64);
    trace(htx);
    const hGrad = htx.createLinearGradient(ox, oy, ox, oy + bh);
    hGrad.addColorStop(0, `rgb(${Math.min(255, hBase + 18)},${Math.min(255, hBase + 18)},${Math.min(255, hBase + 18)})`);
    hGrad.addColorStop(1, `rgb(${Math.max(90, hBase - 24)},${Math.max(90, hBase - 24)},${Math.max(90, hBase - 24)})`);
    htx.fillStyle = hGrad;
    htx.fill();
    htx.strokeStyle = '#181818';
    htx.lineWidth = 6;
    htx.stroke();

    // Worn stone tops are smoother than rough pitted edges
    const roughVal = Math.round(165 + rand() * 58);
    trace(rtx);
    rtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rtx.fill();

    // Limestone mineral grain, fossils, chisel scars & cracks
    ctx.save();
    trace(ctx);
    ctx.clip();
    htx.save();
    trace(htx);
    htx.clip();
    for (let s = 0; s < 32; s++) {
      const sx = ox + rand() * w;
      const sy = oy + rand() * bh;
      const sr = 1.5 + rand() * 7;
      const light = rand() > 0.48;
      ctx.fillStyle = light ? 'rgba(245, 236, 214, 0.12)' : 'rgba(22, 18, 14, 0.18)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr, sr * (0.45 + rand() * 0.4), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      htx.fillStyle = light ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.22)';
      htx.beginPath();
      htx.ellipse(sx, sy, sr, sr * 0.6, rand() * Math.PI, 0, Math.PI * 2);
      htx.fill();
    }
    // Hairline stone vein fracture
    if (rand() > 0.42) {
      let fx = ox + w * (0.18 + rand() * 0.64);
      let fy = oy;
      ctx.strokeStyle = 'rgba(24,20,16,0.45)';
      ctx.lineWidth = 1.4;
      htx.strokeStyle = 'rgba(20,20,20,0.65)';
      htx.lineWidth = 2.2;
      ctx.beginPath();
      htx.beginPath();
      ctx.moveTo(fx, fy);
      htx.moveTo(fx, fy);
      for (let seg = 0; seg < 4; seg++) {
        fx += (rand() - 0.5) * 20;
        fy += bh * 0.28;
        ctx.lineTo(fx, fy);
        htx.lineTo(fx, fy);
      }
      ctx.stroke();
      htx.stroke();
    }
    // Pale golden lichen spots on dry limestone
    if (rand() > 0.62) {
      const lx = ox + 10 + rand() * Math.max(8, w - 20);
      const ly = oy + 10 + rand() * Math.max(8, bh - 20);
      const lr = 4 + rand() * 9;
      ctx.fillStyle = 'rgba(182, 178, 128, 0.28)';
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    htx.restore();
  };

  for (let row = 0; row < rows; row++) {
    const y0 = row * rowH;
    let x = -(rand() * 28);
    while (x < size) {
      const w = 68 + rand() * 96;
      const bh = rowH - 5 - rand() * 5;
      const ox = x + 2;
      const oy = y0 + 2 + (rand() - 0.5) * 3;
      const base = palettes[Math.floor(rand() * palettes.length)];
      const shade = 0.86 + rand() * 0.28;
      const pts: [number, number][] = [
        [ox + 5, oy + 2 + rand() * 3],
        [ox + w * 0.34, oy + (rand() - 0.5) * 4],
        [ox + w * 0.68, oy + (rand() - 0.5) * 4],
        [ox + w - 5, oy + 3 + rand() * 3],
        [ox + w - 1, oy + bh * 0.42],
        [ox + w - 4, oy + bh - 2],
        [ox + w * 0.62, oy + bh + (rand() - 0.5) * 4],
        [ox + w * 0.28, oy + bh + (rand() - 0.5) * 4],
        [ox + 4, oy + bh - 3],
        [ox + 1, oy + bh * 0.46],
      ];
      drawBlock(ox, oy, w, bh, base, shade, pts);
      x += w;
    }
  }

  // Lush moss creeping through mortar crevices
  if (mossy) {
    for (let m = 0; m < 110; m++) {
      const mx = rand() * size;
      const my = rand() * size;
      const mr = 6 + rand() * 26;
      const gGrad = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
      gGrad.addColorStop(0, 'rgba(46, 86, 30, 0.78)');
      gGrad.addColorStop(0.55, 'rgba(72, 118, 42, 0.46)');
      gGrad.addColorStop(1, 'rgba(46, 86, 30, 0)');
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();

      rtx.fillStyle = 'rgba(242,242,242,0.55)';
      rtx.beginPath();
      rtx.arc(mx, my, mr * 0.7, 0, Math.PI * 2);
      rtx.fill();
    }
  }

  return {
    map: finalizeColorTex(c, maxAniso, repeatX, repeatY),
    normalMap: heightCanvasToNormalTexture(h, mossy ? 3.4 : 3.0, maxAniso, repeatX, repeatY),
    roughnessMap: finalizeLinearTex(r, maxAniso, repeatX, repeatY),
  };
}

/** Realistic striated damp karst limestone rock for caves & cliff faces (with mineral streaks & calcite sheen). */
function makeCaveRockPBR(maxAniso: number, repeatX = 3, repeatY = 2): PBRMapSet {
  const size = 512;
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
      const n1 = valueNoise2(u, v, 8, 13);
      const n2 = valueNoise2(u * 2, v * 2, 16, 47);
      const n3 = valueNoise2(u * 4, v * 4, 32, 91);
      // Horizontal sedimentary karst strata warped by turbulence
      const strata = Math.sin((v * 2.8 + n1 * 1.9 + n2 * 0.5) * Math.PI) * 0.5 + 0.5;
      const crag = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;
      const height = Math.max(0, Math.min(1, strata * 0.48 + crag * 0.52));

      // Damp vertical water seepage streaks
      const streak = Math.max(0, valueNoise2(u * 1.5, v * 0.35, 12, 211) - 0.6) * 2.4;

      // Warm dark limestone mixed with cool damp slate
      const warmMix = strata * 0.65;
      let cr = Math.round(48 + height * 58 + warmMix * 16 - streak * 16);
      let cg = Math.round(49 + height * 54 + warmMix * 12 - streak * 12);
      let cb = Math.round(52 + height * 50 + warmMix * 4 + streak * 6);

      // Subtle iron-ochre mineral bands
      if (strata > 0.78 && n2 > 0.45) {
        cr = Math.min(255, cr + 22);
        cg = Math.min(255, cg + 10);
        cb = Math.max(0, cb - 8);
      }

      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, cr));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, cg));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, cb));
      imgC.data[idx + 3] = 255;

      const hv = Math.round(height * 255);
      imgH.data[idx] = imgH.data[idx + 1] = imgH.data[idx + 2] = hv;
      imgH.data[idx + 3] = 255;

      // Wet seepage veins gleam slightly smoother; dry rock stays matte!
      const rv = Math.round(Math.max(76, Math.min(242, 224 - streak * 135 - height * 28)));
      imgR.data[idx] = imgR.data[idx + 1] = imgR.data[idx + 2] = rv;
      imgR.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgC, 0, 0);
  htx.putImageData(imgH, 0, 0);
  rtx.putImageData(imgR, 0, 0);

  // Sharp fracture cracks across karst faces
  const rand = mulberry32(7331);
  for (let k = 0; k < 44; k++) {
    let x = rand() * size;
    let y = rand() * size;
    const isCalcite = rand() > 0.78;
    ctx.strokeStyle = isCalcite ? 'rgba(182, 214, 222, 0.24)' : 'rgba(12, 13, 16, 0.7)';
    ctx.lineWidth = 1.2 + rand() * 2.4;
    htx.strokeStyle = isCalcite ? 'rgba(220,220,220,0.45)' : 'rgba(10,10,10,0.88)';
    htx.lineWidth = 2.8;
    ctx.beginPath();
    htx.beginPath();
    ctx.moveTo(x, y);
    htx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 68;
      y += 22 + rand() * 44;
      ctx.lineTo(x, y);
      htx.lineTo(x, y);
    }
    ctx.stroke();
    htx.stroke();
  }

  return {
    map: finalizeColorTex(c, maxAniso, repeatX, repeatY),
    normalMap: heightCanvasToNormalTexture(h, 4.2, maxAniso, repeatX, repeatY),
    roughnessMap: finalizeLinearTex(r, maxAniso, repeatX, repeatY),
  };
}

/** Weathered ancient timber planks with fibrous grain, knots, splits, iron nail heads & moss edges. */
function makeAncientWoodPBR(maxAniso: number, cracked = false): PBRMapSet {
  const size = 512;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(cracked ? 1409 : 9917);

  ctx.fillStyle = '#1e120a';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#0c0c0c';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#e5e5e5';
  rtx.fillRect(0, 0, size, size);

  const planks = 6;
  const pH = size / planks;
  for (let i = 0; i < planks; i++) {
    const y0 = i * pH + 3;
    const bh = pH - 6;
    const tone = 0.8 + rand() * 0.36;
    const cr = Math.min(255, Math.round((cracked ? 128 : 118) * tone));
    const cg = Math.min(255, Math.round((cracked ? 66 : 78) * tone));
    const cb = Math.min(255, Math.round((cracked ? 36 : 44) * tone));

    ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
    ctx.fillRect(0, y0, size, bh);

    const hBase = Math.round(160 + rand() * 44);
    htx.fillStyle = `rgb(${hBase},${hBase},${hBase})`;
    htx.fillRect(0, y0, size, bh);

    const rBase = Math.round(178 + rand() * 40);
    rtx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
    rtx.fillRect(0, y0, size, bh);

    // Fibrous wood grain
    for (let gLine = 0; gLine < 36; gLine++) {
      const ly = y0 + 2 + rand() * (bh - 4);
      const dark = rand() > 0.32;
      ctx.strokeStyle = dark ? 'rgba(34, 19, 9, 0.36)' : 'rgba(182, 134, 86, 0.18)';
      ctx.lineWidth = 0.9 + rand() * 2.1;
      htx.strokeStyle = dark ? 'rgba(55,55,55,0.42)' : 'rgba(235,235,235,0.22)';
      htx.lineWidth = 1.2;
      ctx.beginPath();
      htx.beginPath();
      ctx.moveTo(0, ly);
      htx.moveTo(0, ly);
      const cp1 = ly + (rand() - 0.5) * 10;
      const cp2 = ly + (rand() - 0.5) * 10;
      ctx.bezierCurveTo(size * 0.33, cp1, size * 0.66, cp2, size, ly + (rand() - 0.5) * 4);
      htx.bezierCurveTo(size * 0.33, cp1, size * 0.66, cp2, size, ly + (rand() - 0.5) * 4);
      ctx.stroke();
      htx.stroke();
    }

    // Knots
    if (rand() > 0.38) {
      const kx = 42 + rand() * (size - 84);
      const ky = y0 + bh * (0.28 + rand() * 0.44);
      ctx.fillStyle = 'rgba(32, 16, 8, 0.78)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      htx.fillStyle = 'rgba(40,40,40,0.8)';
      htx.beginPath();
      htx.ellipse(kx, ky, 14, 6, 0, 0, Math.PI * 2);
      htx.fill();
    }

    // Dramatic fracture splits on crumbling bridge wood
    if (cracked) {
      let fx = 60 + rand() * (size - 120);
      let fy = y0;
      ctx.strokeStyle = '#120804';
      ctx.lineWidth = 3.2;
      htx.strokeStyle = '#050505';
      htx.lineWidth = 5;
      ctx.beginPath();
      htx.beginPath();
      ctx.moveTo(fx, fy);
      htx.moveTo(fx, fy);
      for (let s = 0; s < 4; s++) {
        fx += (rand() - 0.5) * 46;
        fy += bh * 0.28;
        ctx.lineTo(fx, fy);
        htx.lineTo(fx, fy);
      }
      ctx.stroke();
      htx.stroke();
    }

    // Forged iron nail heads (shiny low roughness!)
    for (const nx of [20, size - 20, size * 0.5]) {
      for (const ny of [y0 + 12, y0 + bh - 12]) {
        ctx.fillStyle = '#252a30';
        ctx.beginPath();
        ctx.arc(nx, ny, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(220,210,190,0.38)';
        ctx.beginPath();
        ctx.arc(nx - 1, ny - 1, 1.4, 0, Math.PI * 2);
        ctx.fill();
        htx.fillStyle = '#f8f8f8';
        htx.beginPath();
        htx.arc(nx, ny, 4.6, 0, Math.PI * 2);
        htx.fill();
        rtx.fillStyle = '#5a5a5a';
        rtx.beginPath();
        rtx.arc(nx, ny, 4.6, 0, Math.PI * 2);
        rtx.fill();
      }
    }

    // Forest moss clinging to damp edges
    if (!cracked) {
      for (let m = 0; m < 6; m++) {
        const mx = rand() * size;
        const my = rand() > 0.5 ? y0 + 2 : y0 + bh - 2;
        const mg = ctx.createRadialGradient(mx, my, 1, mx, my, 20);
        mg.addColorStop(0, 'rgba(54, 92, 34, 0.58)');
        mg.addColorStop(1, 'rgba(54, 92, 34, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, 20, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return {
    map: finalizeColorTex(c, maxAniso, 1.2, 2.0),
    normalMap: heightCanvasToNormalTexture(h, cracked ? 4.2 : 3.2, maxAniso, 1.2, 2.0),
    roughnessMap: finalizeLinearTex(r, maxAniso, 1.2, 2.0),
  };
}

/** Authentic Mediterranean Stone Pine (Pinus pinea) furrowed reddish-brown polygonal bark. */
function makePineBarkPBR(maxAniso: number): PBRMapSet {
  const size = 256;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(5501);

  // Dark reddish-sepia deep bark fissures
  ctx.fillStyle = '#24140c';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#121212';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#f2f2f2';
  rtx.fillRect(0, 0, size, size);

  const cols = 7;
  const colW = size / cols;
  for (let col = 0; col < cols; col++) {
    let y = -rand() * 34;
    while (y < size) {
      const ph = 34 + rand() * 54;
      const px = col * colW + (rand() - 0.5) * 8;
      const pw = colW - 6 + (rand() - 0.5) * 6;
      const warm = rand();
      const cr = Math.round(92 + warm * 46);
      const cg = Math.round(58 + warm * 28);
      const cb = Math.round(38 + warm * 16);

      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.beginPath();
      ctx.roundRect(px + 2, y + 2, Math.max(8, pw), Math.max(12, ph - 5), 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(24,11,5,0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const hv = Math.round(165 + rand() * 75);
      htx.fillStyle = `rgb(${hv},${hv},${hv})`;
      htx.beginPath();
      htx.roundRect(px + 2, y + 2, Math.max(8, pw), Math.max(12, ph - 5), 5);
      htx.fill();

      const rv = Math.round(210 + rand() * 36);
      rtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rtx.fillRect(px + 2, y + 2, Math.max(8, pw), Math.max(12, ph - 5));

      y += ph;
    }
  }

  return {
    map: finalizeColorTex(c, maxAniso, 2, 4),
    normalMap: heightCanvasToNormalTexture(h, 4.5, maxAniso, 2, 4),
    roughnessMap: finalizeLinearTex(r, maxAniso, 2, 4),
  };
}

/** Layered Mediterranean pine-needle spray foliage texture with sunlit olive highlights & deep shadow depth. */
function makePineNeedlesPBR(maxAniso: number): PBRMapSet {
  const size = 256;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(6219);

  ctx.fillStyle = '#1b3618';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#383838';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#d4d4d4';
  rtx.fillRect(0, 0, size, size);

  const shades = ['#1e4219', '#2b5922', '#396d29', '#4c8032', '#264d1f', '#5d8f3a'];
  for (let i = 0; i < 650; i++) {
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

    const hv = Math.round(90 + rand() * 155);
    htx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    htx.lineWidth = 1.8;
    htx.beginPath();
    htx.moveTo(cx, cy);
    htx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    htx.stroke();

    const rv = Math.round(168 + rand() * 68);
    rtx.strokeStyle = `rgb(${rv},${rv},${rv})`;
    rtx.lineWidth = 1.8;
    rtx.beginPath();
    rtx.moveTo(cx, cy);
    rtx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    rtx.stroke();
  }

  return {
    map: finalizeColorTex(c, maxAniso, 2, 2),
    normalMap: heightCanvasToNormalTexture(h, 3.0, maxAniso, 2, 2),
    roughnessMap: finalizeLinearTex(r, maxAniso, 2, 2),
  };
}

/** Damp forest floor: fallen reddish pine needles, rich humus, pebbles, moss patches. */
function makeForestFloorPBR(maxAniso: number): PBRMapSet {
  const size = 512;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(31415);

  ctx.fillStyle = '#332e1e';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#707070';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#ececec';
  rtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 38;
    const isMoss = rand() > 0.42;
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
    if (isMoss) {
      g.addColorStop(0, 'rgba(62, 88, 36, 0.55)');
      g.addColorStop(1, 'rgba(62, 88, 36, 0)');
    } else {
      g.addColorStop(0, 'rgba(84, 56, 30, 0.5)');
      g.addColorStop(1, 'rgba(84, 56, 30, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let n = 0; n < 700; n++) {
    const nx = rand() * size;
    const ny = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 7 + rand() * 14;
    ctx.strokeStyle = rand() > 0.28 ? 'rgba(136, 86, 40, 0.58)' : 'rgba(92, 128, 48, 0.46)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(nx + Math.cos(ang) * len, ny + Math.sin(ang) * len);
    ctx.stroke();

    htx.strokeStyle = rand() > 0.5 ? 'rgba(195,195,195,0.4)' : 'rgba(60,60,60,0.4)';
    htx.lineWidth = 1.4;
    htx.beginPath();
    htx.moveTo(nx, ny);
    htx.lineTo(nx + Math.cos(ang) * len, ny + Math.sin(ang) * len);
    htx.stroke();
  }

  // Scattered limestone pebbles
  for (let p = 0; p < 85; p++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = 2 + rand() * 5.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(140,132,116,0.72)' : 'rgba(98,92,80,0.7)';
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.72, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    htx.fillStyle = '#dcdcdc';
    htx.beginPath();
    htx.arc(px, py, pr, 0, Math.PI * 2);
    htx.fill();
    rtx.fillStyle = '#b4b4b4';
    rtx.beginPath();
    rtx.arc(px, py, pr, 0, Math.PI * 2);
    rtx.fill();
  }

  return {
    map: finalizeColorTex(c, maxAniso, 8, 2.5),
    normalMap: heightCanvasToNormalTexture(h, 2.6, maxAniso, 8, 2.5),
    roughnessMap: finalizeLinearTex(r, maxAniso, 8, 2.5),
  };
}

/** Twisted braided hemp rope texture for bridge cables & lashings. */
function makeRopePBR(maxAniso: number): PBRMapSet {
  const size = 128;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;

  ctx.fillStyle = '#8b6a3b';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#404040';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#ececec';
  rtx.fillRect(0, 0, size, size);

  for (let i = -size; i < size * 2; i += 14) {
    ctx.strokeStyle = '#c29b60';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.strokeStyle = '#4a3519';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(i + 6, 0);
    ctx.lineTo(i + size + 6, size);
    ctx.stroke();

    htx.strokeStyle = '#e8e8e8';
    htx.lineWidth = 7;
    htx.beginPath();
    htx.moveTo(i, 0);
    htx.lineTo(i + size, size);
    htx.stroke();
  }

  return {
    map: finalizeColorTex(c, maxAniso, 6, 1),
    normalMap: heightCanvasToNormalTexture(h, 3.8, maxAniso, 6, 1),
    roughnessMap: finalizeLinearTex(r, maxAniso, 6, 1),
  };
}

/** Hammered forged iron with subtle pitting & bright worn edges. */
function makeForgedIronPBR(maxAniso: number): PBRMapSet {
  const size = 256;
  const c = document.createElement('canvas');
  const h = document.createElement('canvas');
  const r = document.createElement('canvas');
  c.width = h.width = r.width = size;
  c.height = h.height = r.height = size;
  const ctx = c.getContext('2d')!;
  const htx = h.getContext('2d')!;
  const rtx = r.getContext('2d')!;
  const rand = mulberry32(4411);

  ctx.fillStyle = '#5c636c';
  ctx.fillRect(0, 0, size, size);
  htx.fillStyle = '#909090';
  htx.fillRect(0, 0, size, size);
  rtx.fillStyle = '#686868';
  rtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 3 + rand() * 14;
    const light = rand() > 0.45;
    ctx.fillStyle = light ? 'rgba(182,190,202,0.16)' : 'rgba(32,30,28,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
    htx.fillStyle = light ? 'rgba(220,220,220,0.22)' : 'rgba(50,50,50,0.25)';
    htx.beginPath();
    htx.arc(x, y, rad, 0, Math.PI * 2);
    htx.fill();
    rtx.fillStyle = light ? 'rgba(72,72,72,0.35)' : 'rgba(185,185,185,0.3)';
    rtx.beginPath();
    rtx.arc(x, y, rad, 0, Math.PI * 2);
    rtx.fill();
  }
  // Subtle rust patina speckles
  for (let s = 0; s < 30; s++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = 'rgba(128, 62, 28, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, 4 + rand() * 9, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: finalizeColorTex(c, maxAniso, 1, 1),
    normalMap: heightCanvasToNormalTexture(h, 2.2, maxAniso, 1, 1),
    roughnessMap: finalizeLinearTex(r, maxAniso, 1, 1),
  };
}

/** Scrolling normal map for the mountain creek flowing beneath the suspension bridge. */
function makeWaterNormalTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const h = document.createElement('canvas');
  h.width = h.height = size;
  const htx = h.getContext('2d')!;
  const img = htx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 8;
      const v = (y / size) * 8;
      const w =
        Math.sin(u * Math.PI * 0.5 + valueNoise2(u, v, 8, 5) * 3) * 0.35 +
        valueNoise2(u * 2, v * 2, 16, 17) * 0.45 +
        valueNoise2(u * 4, v * 4, 32, 31) * 0.2;
      const val = Math.round(Math.max(0, Math.min(255, (w * 0.5 + 0.5) * 255)));
      const idx = (y * size + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  htx.putImageData(img, 0, 0);
  return heightCanvasToNormalTexture(h, 2.4, maxAniso, 6, 3);
}

function makeRadialShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(8, 10, 6, 0.78)');
  g.addColorStop(0.55, 'rgba(12, 14, 8, 0.38)');
  g.addColorStop(1, 'rgba(12, 14, 8, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface PineTempleMaterialLibrary {
  dryStoneMat: THREE.MeshStandardMaterial;
  mossStoneMat: THREE.MeshStandardMaterial;
  darkStoneMat: THREE.MeshStandardMaterial;
  roadStoneMat: THREE.MeshStandardMaterial;
  oldWoodMat: THREE.MeshStandardMaterial;
  darkWoodMat: THREE.MeshStandardMaterial;
  ropeMat: THREE.MeshStandardMaterial;
  forestFloorMat: THREE.MeshStandardMaterial;
  pineBarkMat: THREE.MeshStandardMaterial;
  pineNeedleMat: THREE.MeshStandardMaterial;
  pineNeedleWarmMat: THREE.MeshStandardMaterial;
  pineNeedleDeepMat: THREE.MeshStandardMaterial;
  grassBladeMat: THREE.MeshStandardMaterial;
  ironSpikeMat: THREE.MeshStandardMaterial;
  bronzeTrimMat: THREE.MeshStandardMaterial;
  warningGlyphMat: THREE.MeshStandardMaterial;
  caveRockMat: THREE.MeshStandardMaterial;
  caveVaultMat: THREE.MeshStandardMaterial;
  caveCrystalMat: THREE.MeshPhysicalMaterial;
  crackedWoodMat: THREE.MeshStandardMaterial;
  creekWaterMat: THREE.MeshPhysicalMaterial;
  waterNormalTex: THREE.CanvasTexture;
  batBodyMat: THREE.MeshStandardMaterial;
  batEyeMat: THREE.MeshBasicMaterial;
  eagleBodyMat: THREE.MeshStandardMaterial;
  eagleHeadMat: THREE.MeshStandardMaterial;
  eagleBeakMat: THREE.MeshStandardMaterial;
  goldRelicMat: THREE.MeshPhysicalMaterial;
  emeraldIdolMat: THREE.MeshPhysicalMaterial;
  shieldOrbMat: THREE.MeshPhysicalMaterial;
  magnetOrbMat: THREE.MeshPhysicalMaterial;
  whipOrbMat: THREE.MeshPhysicalMaterial;
  boulderRockMat: THREE.MeshStandardMaterial;
  shadowDiscMat: THREE.MeshBasicMaterial;
  flameMat: THREE.MeshBasicMaterial;
  flameInnerMat: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
  materials: THREE.Material[];
  dispose: () => void;
}

interface CachedPinePbrSet {
  mapCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  roughnessCanvas: HTMLCanvasElement;
}

interface CachedPineTempleCanvases {
  dry: CachedPinePbrSet;
  moss: CachedPinePbrSet;
  cave: CachedPinePbrSet;
  wood: CachedPinePbrSet;
  cracked: CachedPinePbrSet;
  bark: CachedPinePbrSet;
  needles: CachedPinePbrSet;
  floor: CachedPinePbrSet;
  rope: CachedPinePbrSet;
  iron: CachedPinePbrSet;
  waterNormalCanvas: HTMLCanvasElement;
  shadowCanvas: HTMLCanvasElement;
}

let cachedPineTempleCanvases: CachedPineTempleCanvases | null = null;

function capturePinePbr(set: PBRMapSet): CachedPinePbrSet {
  return {
    mapCanvas: set.map.image as HTMLCanvasElement,
    normalCanvas: set.normalMap.image as HTMLCanvasElement,
    roughnessCanvas: set.roughnessMap.image as HTMLCanvasElement,
  };
}

function hydratePinePbr(
  cached: CachedPinePbrSet,
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number,
): PBRMapSet {
  const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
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

function hydrateSingleCanvasTex(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  opts?: { repeatX?: number; repeatY?: number; isColor?: boolean; wrap?: boolean },
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (opts?.wrap !== false) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  if (opts?.repeatX !== undefined && opts?.repeatY !== undefined) {
    tex.repeat.set(opts.repeatX, opts.repeatY);
  }
  tex.anisotropy = maxAnisotropy;
  if (opts?.isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPineTempleMaterials(maxAnisotropy: number): PineTempleMaterialLibrary {
  let dry: PBRMapSet;
  let moss: PBRMapSet;
  let cave: PBRMapSet;
  let caveVault: PBRMapSet;
  let wood: PBRMapSet;
  let cracked: PBRMapSet;
  let bark: PBRMapSet;
  let needles: PBRMapSet;
  let floor: PBRMapSet;
  let rope: PBRMapSet;
  let iron: PBRMapSet;
  let waterNormalTex: THREE.CanvasTexture;
  let shadowTex: THREE.CanvasTexture;

  if (!cachedPineTempleCanvases) {
    dry = makeDryStonePBR(maxAnisotropy, false, 1.8, 2.2);
    moss = makeDryStonePBR(maxAnisotropy, true, 2.0, 2.0);
    cave = makeCaveRockPBR(maxAnisotropy, 3.2, 2.0);
    wood = makeAncientWoodPBR(maxAnisotropy, false);
    cracked = makeAncientWoodPBR(maxAnisotropy, true);
    bark = makePineBarkPBR(maxAnisotropy);
    needles = makePineNeedlesPBR(maxAnisotropy);
    floor = makeForestFloorPBR(maxAnisotropy);
    rope = makeRopePBR(maxAnisotropy);
    iron = makeForgedIronPBR(maxAnisotropy);
    waterNormalTex = makeWaterNormalTexture(maxAnisotropy);
    shadowTex = makeRadialShadowTexture();
    cachedPineTempleCanvases = {
      dry: capturePinePbr(dry),
      moss: capturePinePbr(moss),
      cave: capturePinePbr(cave),
      wood: capturePinePbr(wood),
      cracked: capturePinePbr(cracked),
      bark: capturePinePbr(bark),
      needles: capturePinePbr(needles),
      floor: capturePinePbr(floor),
      rope: capturePinePbr(rope),
      iron: capturePinePbr(iron),
      waterNormalCanvas: waterNormalTex.image as HTMLCanvasElement,
      shadowCanvas: shadowTex.image as HTMLCanvasElement,
    };
    // Reuse cave rock canvases directly for the vault with denser repeat tiling (saves a full procedural bake!)
    caveVault = hydratePinePbr(cachedPineTempleCanvases.cave, maxAnisotropy, 4.0, 2.2);
  } else {
    const c = cachedPineTempleCanvases;
    dry = hydratePinePbr(c.dry, maxAnisotropy, 1.8, 2.2);
    moss = hydratePinePbr(c.moss, maxAnisotropy, 2.0, 2.0);
    cave = hydratePinePbr(c.cave, maxAnisotropy, 3.2, 2.0);
    caveVault = hydratePinePbr(c.cave, maxAnisotropy, 4.0, 2.2);
    wood = hydratePinePbr(c.wood, maxAnisotropy, 1, 1);
    cracked = hydratePinePbr(c.cracked, maxAnisotropy, 1, 1);
    bark = hydratePinePbr(c.bark, maxAnisotropy, 1, 1);
    needles = hydratePinePbr(c.needles, maxAnisotropy, 1, 1);
    floor = hydratePinePbr(c.floor, maxAnisotropy, 1, 1);
    rope = hydratePinePbr(c.rope, maxAnisotropy, 1, 1);
    iron = hydratePinePbr(c.iron, maxAnisotropy, 1, 1);
    waterNormalTex = hydrateSingleCanvasTex(c.waterNormalCanvas, maxAnisotropy, {
      repeatX: 4,
      repeatY: 4,
      isColor: false,
      wrap: true,
    });
    shadowTex = hydrateSingleCanvasTex(c.shadowCanvas, 1, {
      isColor: true,
      wrap: false,
    });
  }

  const dryStoneMat = new THREE.MeshStandardMaterial({
    map: dry.map,
    normalMap: dry.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: dry.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
  });

  const roadStoneMat = new THREE.MeshStandardMaterial({
    color: 0xe6ddd0,
    map: dry.map,
    normalMap: dry.normalMap,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: dry.roughnessMap,
    roughness: 0.94,
    metalness: 0.06,
  });

  const mossStoneMat = new THREE.MeshStandardMaterial({
    map: moss.map,
    normalMap: moss.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: moss.roughnessMap,
    roughness: 1.0,
    metalness: 0.03,
  });

  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x5c584e,
    map: moss.map,
    normalMap: moss.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: moss.roughnessMap,
    roughness: 0.98,
    metalness: 0.06,
  });

  const oldWoodMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    normalMap: wood.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: wood.roughnessMap,
    roughness: 0.96,
    metalness: 0.05,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6b472a,
    map: wood.map,
    normalMap: wood.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: wood.roughnessMap,
    roughness: 0.98,
    metalness: 0.05,
  });

  const crackedWoodMat = new THREE.MeshStandardMaterial({
    color: 0xb85c2d,
    emissive: new THREE.Color(0x4a1904),
    emissiveIntensity: 0.32,
    map: cracked.map,
    normalMap: cracked.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: cracked.roughnessMap,
    roughness: 0.95,
    metalness: 0.05,
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    map: rope.map,
    normalMap: rope.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: rope.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
  });

  const forestFloorMat = new THREE.MeshStandardMaterial({
    map: floor.map,
    normalMap: floor.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: floor.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });

  const pineBarkMat = new THREE.MeshStandardMaterial({
    map: bark.map,
    normalMap: bark.normalMap,
    normalScale: new THREE.Vector2(1.65, 1.65),
    roughnessMap: bark.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });

  const pineNeedleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: needles.map,
    normalMap: needles.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: needles.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  const pineNeedleWarmMat = new THREE.MeshStandardMaterial({
    color: 0xc8de9f,
    map: needles.map,
    normalMap: needles.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: needles.roughnessMap,
    roughness: 0.9,
    metalness: 0.02,
  });

  const pineNeedleDeepMat = new THREE.MeshStandardMaterial({
    color: 0x7ea17c,
    map: needles.map,
    normalMap: needles.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: needles.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
  });

  const grassBladeMat = new THREE.MeshStandardMaterial({
    color: 0x4f7d32,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const ironSpikeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d6e0,
    map: iron.map,
    normalMap: iron.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: iron.roughnessMap,
    roughness: 0.78,
    metalness: 0.88,
  });

  const bronzeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xc6923f,
    map: iron.map,
    normalMap: iron.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: iron.roughnessMap,
    roughness: 0.68,
    metalness: 0.84,
  });

  const warningGlyphMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: new THREE.Color(0xea580c),
    emissiveIntensity: 0.9,
    roughness: 0.34,
    metalness: 0.45,
  });

  const caveRockMat = new THREE.MeshStandardMaterial({
    color: 0x9fa5ad,
    map: cave.map,
    normalMap: cave.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: cave.roughnessMap,
    roughness: 0.98,
    metalness: 0.08,
  });

  const caveVaultMat = new THREE.MeshStandardMaterial({
    color: 0x8e939c,
    map: caveVault.map,
    normalMap: caveVault.normalMap,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughnessMap: caveVault.roughnessMap,
    roughness: 0.96,
    metalness: 0.08,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const caveCrystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color(0x0284c7),
    emissiveIntensity: 0.72,
    roughness: 0.14,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
  });

  const creekWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0x164247,
    roughness: 0.16,
    metalness: 0.12,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    normalMap: waterNormalTex,
    normalScale: new THREE.Vector2(0.8, 0.8),
  });

  const batBodyMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.84,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  const batEyeMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  const eagleBodyMat = new THREE.MeshStandardMaterial({
    color: 0x57371d,
    roughness: 0.78,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const eagleHeadMat = new THREE.MeshStandardMaterial({
    color: 0xf5efe6,
    roughness: 0.72,
    metalness: 0.02,
  });

  const eagleBeakMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.34,
    metalness: 0.22,
  });

  const goldRelicMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: new THREE.Color(0x78350f),
    emissiveIntensity: 0.35,
    roughness: 0.16,
    metalness: 0.94,
    clearcoat: 0.55,
  });

  const emeraldIdolMat = new THREE.MeshPhysicalMaterial({
    color: 0x10b981,
    emissive: new THREE.Color(0x065f46),
    emissiveIntensity: 0.58,
    roughness: 0.12,
    metalness: 0.3,
    clearcoat: 0.95,
  });

  const shieldOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color(0x0284c7),
    emissiveIntensity: 0.65,
    roughness: 0.14,
    metalness: 0.42,
    clearcoat: 0.9,
  });

  const magnetOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0xf43f5e,
    emissive: new THREE.Color(0xbe123c),
    emissiveIntensity: 0.6,
    roughness: 0.16,
    metalness: 0.66,
    clearcoat: 0.85,
  });

  const whipOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0xf97316,
    emissive: new THREE.Color(0xc2410c),
    emissiveIntensity: 0.75,
    roughness: 0.18,
    metalness: 0.58,
    clearcoat: 0.75,
  });

  const boulderRockMat = new THREE.MeshStandardMaterial({
    color: 0x9c9282,
    map: moss.map,
    normalMap: moss.normalMap,
    normalScale: new THREE.Vector2(1.75, 1.75),
    roughnessMap: moss.roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
  });

  const shadowDiscMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff8a1e,
    transparent: true,
    opacity: 0.9,
  });

  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0xfff3a8,
  });

  const textures: THREE.Texture[] = [
    dry.map,
    dry.normalMap,
    dry.roughnessMap,
    moss.map,
    moss.normalMap,
    moss.roughnessMap,
    cave.map,
    cave.normalMap,
    cave.roughnessMap,
    caveVault.map,
    caveVault.normalMap,
    caveVault.roughnessMap,
    wood.map,
    wood.normalMap,
    wood.roughnessMap,
    cracked.map,
    cracked.normalMap,
    cracked.roughnessMap,
    bark.map,
    bark.normalMap,
    bark.roughnessMap,
    needles.map,
    needles.normalMap,
    needles.roughnessMap,
    floor.map,
    floor.normalMap,
    floor.roughnessMap,
    rope.map,
    rope.normalMap,
    rope.roughnessMap,
    iron.map,
    iron.normalMap,
    iron.roughnessMap,
    waterNormalTex,
    shadowTex,
  ];

  const materials: THREE.Material[] = [
    dryStoneMat,
    roadStoneMat,
    mossStoneMat,
    darkStoneMat,
    oldWoodMat,
    darkWoodMat,
    crackedWoodMat,
    ropeMat,
    forestFloorMat,
    pineBarkMat,
    pineNeedleMat,
    pineNeedleWarmMat,
    pineNeedleDeepMat,
    grassBladeMat,
    ironSpikeMat,
    bronzeTrimMat,
    warningGlyphMat,
    caveRockMat,
    caveVaultMat,
    caveCrystalMat,
    creekWaterMat,
    batBodyMat,
    batEyeMat,
    eagleBodyMat,
    eagleHeadMat,
    eagleBeakMat,
    goldRelicMat,
    emeraldIdolMat,
    shieldOrbMat,
    magnetOrbMat,
    whipOrbMat,
    boulderRockMat,
    shadowDiscMat,
    flameMat,
    flameInnerMat,
  ];

  return {
    dryStoneMat,
    mossStoneMat,
    darkStoneMat,
    roadStoneMat,
    oldWoodMat,
    darkWoodMat,
    ropeMat,
    forestFloorMat,
    pineBarkMat,
    pineNeedleMat,
    pineNeedleWarmMat,
    pineNeedleDeepMat,
    grassBladeMat,
    ironSpikeMat,
    bronzeTrimMat,
    warningGlyphMat,
    caveRockMat,
    caveVaultMat,
    caveCrystalMat,
    crackedWoodMat,
    creekWaterMat,
    waterNormalTex,
    batBodyMat,
    batEyeMat,
    eagleBodyMat,
    eagleHeadMat,
    eagleBeakMat,
    goldRelicMat,
    emeraldIdolMat,
    shieldOrbMat,
    magnetOrbMat,
    whipOrbMat,
    boulderRockMat,
    shadowDiscMat,
    flameMat,
    flameInnerMat,
    textures,
    materials,
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

// ---------------------------------------------------------------------------
// Gradient Sky Dome (Golden Mediterranean Pinar Daylight!)
// ---------------------------------------------------------------------------
export function createTempleSkyDome(): {
  mesh: THREE.Mesh;
  uniforms: { uCaveMix: { value: number } };
  dispose: () => void;
} {
  const geo = new THREE.SphereGeometry(148, 24, 16);
  const uniforms = {
    uCaveMix: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform float uCaveMix;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 zenith = vec3(0.24, 0.44, 0.62);
        vec3 mid = vec3(0.56, 0.72, 0.74);
        vec3 horizon = vec3(0.86, 0.76, 0.56);
        vec3 sky = mix(horizon, mid, smoothstep(0.0, 0.28, h));
        sky = mix(sky, zenith, smoothstep(0.24, 0.85, h));

        // Warm golden sun halo in upper sky
        vec3 sunDir = normalize(vec3(0.45, 0.55, -0.7));
        float sunDot = max(dot(normalize(vWorldDir), sunDir), 0.0);
        sky += vec3(1.0, 0.88, 0.62) * pow(sunDot, 16.0) * 0.42;
        sky += vec3(1.0, 0.96, 0.84) * pow(sunDot, 180.0) * 0.75;

        // Fade to dark damp slate cavern ceiling while underground
        vec3 caveCol = vec3(0.045, 0.055, 0.075);
        gl_FragColor = vec4(mix(sky, caveCol, uCaveMix), 1.0);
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

// ---------------------------------------------------------------------------
// Organic Karst Cavern Vault Geometry (Zero square boxes! Seamless segment joins!)
// ---------------------------------------------------------------------------
export function createOrganicCaveTunnelGeometry(
  trackW: number,
  segLen: number,
  variant = 0,
): THREE.BufferGeometry {
  const arcSegs = 22;
  const lenSegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const rxBase = trackW * 0.5 + 1.85; // ~5.65m half-width
  const ryBase = 8.45; // high vaulted ceiling above boulder + camera!
  const seedShift = variant * 1.9;

  for (let iz = 0; iz <= lenSegs; iz++) {
    const v = iz / lenSegs;
    const z = -v * segLen;
    // Fade interior bulge smoothly to 0 at v=0 and v=1 so consecutive cave segments join seamlessly!
    const seamFade = Math.sin(v * Math.PI);

    for (let ia = 0; ia <= arcSegs; ia++) {
      const u = ia / arcSegs;
      // Horseshoe arch angle from slightly below floor (-0.12*PI) over top to (+1.12*PI)
      const angle = Math.PI * (1.06 - u * 1.12);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      // Base natural karst vault profile (slightly wider mid-wall, organic rounded dome top)
      const shoulderPinch = 1.0 - Math.max(0, -sinA) * 0.08 + Math.sin(angle * 2) * 0.04;
      // Canonical seam ripple shared across all variants so endpoints lock identically!
      const seamNoise = Math.sin(u * Math.PI * 6.0) * 0.24 + Math.cos(u * Math.PI * 10.0) * 0.14;
      const bodyNoise =
        (Math.sin(u * 13.0 + v * 6.283 + seedShift) * 0.42 +
          Math.cos(u * 21.0 - v * 12.566 + seedShift * 1.7) * 0.22 +
          Math.sin(u * 31.0 + v * 6.283) * 0.12) *
        seamFade;

      const radScale = 1.0 + (seamNoise + bodyNoise) * 0.13;
      const x = cosA * rxBase * shoulderPinch * radScale;
      const y = Math.max(-0.55, sinA * ryBase * radScale + (sinA > 0 ? 0.35 : 0));

      positions.push(x, y, z);
      uvs.push(u * 3.0, v * 2.0);

      // Procedural crevice AO baked into vertex colors (darker low base & concave crags)
      const cragAO = Math.max(0.46, Math.min(1.0, 0.78 + bodyNoise * 0.22 - (1 - Math.max(0, sinA)) * 0.16));
      const heightTint = 0.76 + Math.max(0, sinA) * 0.24;
      colors.push(cragAO * heightTint * 0.94, cragAO * heightTint * 0.96, cragAO * heightTint * 1.04);
    }
  }

  const stride = arcSegs + 1;
  for (let iz = 0; iz < lenSegs; iz++) {
    for (let ia = 0; ia < arcSegs; ia++) {
      const a = iz * stride + ia;
      const b = a + 1;
      const c = (iz + 1) * stride + ia;
      const d = c + 1;
      // Inward-facing winding
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Craggy displaced rock outcrop arch rib framing inside karst caves. */
export function createCaveRockRibGeometry(trackW: number, seed = 1): THREE.BufferGeometry {
  const rx = trackW * 0.5 + 1.45;
  const ry = 7.95;
  const pts: THREE.Vector3[] = [];
  const steps = 11;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = Math.PI * (1.03 - t * 1.06);
    const wob = Math.sin(t * 9.0 + seed) * 0.28;
    pts.push(new THREE.Vector3(Math.cos(ang) * (rx + wob), Math.max(-0.2, Math.sin(ang) * (ry + wob * 0.6)), 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 18, 0.68, 7, false);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const d = 1.0 + Math.sin(v.x * 2.1 + v.y * 1.8 + seed) * 0.16 + Math.cos(v.z * 3.2 + v.y * 2.4) * 0.1;
    // Slight rocky faceting without collapsing the tube
    v.z += (Math.sin(v.x * 3.1 + seed) * 0.2);
    pos.setXYZ(i, v.x * (0.94 + d * 0.06), v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Tapered fluted limestone stalactite / stalagmite. */
export function createOrganicStalactiteGeometry(radius = 0.42, height = 2.1, seed = 0): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius * 0.08, radius, height, 8, 5);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const hNorm = (v.y + height * 0.5) / height; // 0 at thick base, 1 at pointed tip
    const flute = 1.0 + Math.sin(Math.atan2(v.z, v.x) * 4 + seed + hNorm * 3.0) * 0.22;
    const bulge = 1.0 + Math.sin(hNorm * 11.0 + seed) * 0.14 * (1 - hNorm);
    v.x *= flute * bulge;
    v.z *= flute * bulge;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted boulder/crag geometry helper. */
export function createCraggyRockGeometry(radius: number, detail: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / radius;
    const ny = v.y / radius;
    const nz = v.z / radius;
    const disp =
      1.0 +
      Math.sin(nx * 3.4 + ny * 2.1 + seed) * 0.18 +
      Math.cos(ny * 4.3 - nz * 3.2 + seed * 1.4) * 0.13 +
      Math.sin(nz * 5.7 + nx * 2.6 - seed) * 0.08;
    v.normalize().multiplyScalar(radius * disp);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Massive organic rocky cave entrance/exit mouth portal bridging forest and underground cavern! */
export function createCavePortal3D(
  mats: PineTempleMaterialLibrary,
  trackW: number,
  seed = 1,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const rand = mulberry32(seed * 913 + 7);
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  // Sculpted horseshoe cliff face jutting out around the cave opening
  const boulders = 13;
  for (let i = 0; i < boulders; i++) {
    const t = i / (boulders - 1);
    const ang = Math.PI * (1.08 - t * 1.16);
    const rx = trackW * 0.5 + 2.35 + (rand() - 0.5) * 0.9;
    const ry = 8.3 + (rand() - 0.5) * 0.8;
    const rad = 1.9 + rand() * 1.3;
    const rock = new THREE.Mesh(
      track(createCraggyRockGeometry(rad, 1, seed + i * 2.3)),
      i % 3 === 0 ? mats.mossStoneMat : mats.caveRockMat,
    );
    rock.position.set(Math.cos(ang) * rx, Math.max(0.8, Math.sin(ang) * ry), (rand() - 0.5) * 1.2);
    rock.scale.set(1.25, 1.05 + rand() * 0.45, 1.1 + rand() * 0.5);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Side cliff shoulders blending cave mouth naturally into forest ground
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const shoulder = new THREE.Mesh(
        track(createCraggyRockGeometry(2.8 + k * 0.9, 1, seed + side * 7 + k * 3)),
        k === 0 ? mats.caveRockMat : mats.mossStoneMat,
      );
      shoulder.position.set(side * (trackW * 0.5 + 4.4 + k * 2.8), 2.4 - k * 0.6, 0.8 - k * 1.1);
      shoulder.scale.set(1.5, 1.2 - k * 0.25, 1.35);
      shoulder.receiveShadow = true;
      group.add(shoulder);
    }
    // Hanging mossy vine curtains draping down from cave lip
    for (let v = 0; v < 3; v++) {
      const vine = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.05, 0.03, 1.8 + rand() * 1.8, 5)),
        mats.grassBladeMat,
      );
      vine.position.set(side * (1.2 + v * 1.1), 7.2 - v * 0.6, 0.8 + (rand() - 0.5) * 0.4);
      vine.rotation.z = (rand() - 0.5) * 0.14;
      group.add(vine);
    }
  }

  return {
    group,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

// ---------------------------------------------------------------------------
// Realistic Mediterranean Stone Pine (Pinus pinea) with Cached Shared Geometries
// ---------------------------------------------------------------------------
export interface PineTreePool {
  trunks: THREE.BufferGeometry[];
  branches: THREE.BufferGeometry[];
  boughs: THREE.BufferGeometry[];
  bushGeo: THREE.BufferGeometry;
  rockGeos: THREE.BufferGeometry[];
  dispose: () => void;
}

export function createPineTreePool(): PineTreePool {
  const trunks: THREE.BufferGeometry[] = [];
  const branches: THREE.BufferGeometry[] = [];
  const boughs: THREE.BufferGeometry[] = [];
  const rockGeos: THREE.BufferGeometry[] = [];

  // 3 distinct organic curved tapered trunk silhouettes with root flares
  for (let v = 0; v < 3; v++) {
    const leanX = (v === 0 ? 0.35 : v === 1 ? -0.42 : 0.18);
    const leanZ = (v === 0 ? -0.2 : v === 1 ? 0.28 : -0.32);
    const h = 8.4 + v * 0.65;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.15, 0),
      new THREE.Vector3(leanX * 0.25, h * 0.28, leanZ * 0.25),
      new THREE.Vector3(leanX * 0.85, h * 0.62, leanZ * 0.65),
      new THREE.Vector3(leanX * 0.65, h, leanZ * 0.9),
    ]);
    const geo = new THREE.TubeGeometry(curve, 12, 0.34, 8, false);
    const pos = geo.attributes.position;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const t = Math.max(0, Math.min(1, p.y / h));
      const cPt = curve.getPoint(t);
      const dx = p.x - cPt.x;
      const dz = p.z - cPt.z;
      // Flared buttress root base + organic slender upper trunk
      const rootFlare = t < 0.18 ? 1.0 + Math.pow(1 - t / 0.18, 2) * 0.88 : 1.0;
      const taper = (1.12 - t * 0.42) * rootFlare;
      const barkRib = 1.0 + (t < 0.22 ? Math.sin(Math.atan2(dz, dx) * 5 + v) * 0.18 * (1 - t / 0.22) : 0);
      p.x = cPt.x + dx * taper * barkRib;
      p.z = cPt.z + dz * taper * barkRib;
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    geo.computeVertexNormals();
    trunks.push(geo);
  }

  // Curved spreading primary umbrella branch
  for (let b = 0; b < 2; b++) {
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1.1, 0.65 + b * 0.2, (b === 0 ? 0.3 : -0.25)),
      new THREE.Vector3(2.35, 1.35 + b * 0.35, (b === 0 ? 0.5 : -0.45)),
    ]);
    const bGeo = new THREE.TubeGeometry(bCurve, 8, 0.14, 6, false);
    branches.push(bGeo);
  }

  // Sculpted flattened umbrella foliage cushion clusters (organic faceted cushions, NOT cones!)
  for (let i = 0; i < 3; i++) {
    const g = createCraggyRockGeometry(1.75 + i * 0.22, 1, 20 + i * 7.3);
    g.scale(1.38, 0.46 + (i === 0 ? 0.08 : 0), 1.3);
    g.computeVertexNormals();
    boughs.push(g);
  }

  const bushGeo = createCraggyRockGeometry(0.95, 1, 55.2);
  bushGeo.scale(1.25, 0.68, 1.15);
  bushGeo.computeVertexNormals();

  for (let r = 0; r < 3; r++) {
    const rg = createCraggyRockGeometry(1.15 + r * 0.2, 1, 80 + r * 11.4);
    rg.scale(1.2, 0.62 + r * 0.08, 0.98);
    rg.computeVertexNormals();
    rockGeos.push(rg);
  }

  return {
    trunks,
    branches,
    boughs,
    bushGeo,
    rockGeos,
    dispose: () => {
      trunks.forEach((g) => g.dispose());
      branches.forEach((g) => g.dispose());
      boughs.forEach((g) => g.dispose());
      bushGeo.dispose();
      rockGeos.forEach((g) => g.dispose());
    },
  };
}

/** Instantiates a multi-part realistic Mediterranean Stone Pine using shared cached geometries. */
export function buildStonePineMesh(
  mats: PineTempleMaterialLibrary,
  pool: PineTreePool,
  seed: number,
  scale: number,
  castShadow: boolean,
): THREE.Group {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const vIdx = Math.floor(rand() * pool.trunks.length);
  const trunk = new THREE.Mesh(pool.trunks[vIdx], mats.pineBarkMat);
  trunk.castShadow = castShadow;
  trunk.receiveShadow = true;
  group.add(trunk);

  const crownY = 7.45 + vIdx * 0.55;
  const crownX = vIdx === 0 ? 0.24 : vIdx === 1 ? -0.28 : 0.12;
  const crownZ = vIdx === 0 ? -0.18 : vIdx === 1 ? 0.24 : -0.26;
  const crown = new THREE.Group();
  crown.position.set(crownX, crownY, crownZ);
  group.add(crown);

  // 4 spreading woody limbs under the umbrella canopy
  const limbCount = 4;
  for (let i = 0; i < limbCount; i++) {
    const yaw = (i / limbCount) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    const limb = new THREE.Mesh(pool.branches[i % pool.branches.length], mats.pineBarkMat);
    limb.rotation.y = yaw;
    limb.position.y = 0.0 + (rand() - 0.5) * 0.35;
    crown.add(limb);

    // Outer bough foliage cushion resting atop each limb tip
    const bMat = i % 3 === 0 ? mats.pineNeedleWarmMat : i % 3 === 1 ? mats.pineNeedleMat : mats.pineNeedleDeepMat;
    const outerCluster = new THREE.Mesh(pool.boughs[(i + vIdx) % pool.boughs.length], bMat);
    outerCluster.position.set(Math.cos(yaw) * 2.1, 1.45 + (rand() - 0.5) * 0.55, -Math.sin(yaw) * 2.1);
    outerCluster.rotation.y = yaw + rand() * 1.2;
    outerCluster.scale.setScalar(0.86 + rand() * 0.32);
    outerCluster.castShadow = castShadow;
    outerCluster.receiveShadow = true;
    crown.add(outerCluster);
  }

  // Broad upper sunlit umbrella crown cap + deeper lower shadow pad
  const lowerPad = new THREE.Mesh(pool.boughs[1], mats.pineNeedleDeepMat);
  lowerPad.position.set(0, 1.5, 0);
  lowerPad.scale.set(1.25, 0.92, 1.22);
  const topCap = new THREE.Mesh(pool.boughs[2], mats.pineNeedleWarmMat);
  topCap.position.set((rand() - 0.5) * 0.4, 2.28, (rand() - 0.5) * 0.4);
  topCap.scale.set(1.18, 1.05, 1.15);
  topCap.castShadow = castShadow;
  topCap.receiveShadow = true;
  crown.add(lowerPad, topCap);

  group.rotation.y = rand() * Math.PI * 2;
  return group;
}

// ---------------------------------------------------------------------------
// Realistic Dry-Stone Temple Archway (Voussoir Keystone Arch!)
// ---------------------------------------------------------------------------
export function createDryStoneArch3D(
  mats: PineTempleMaterialLibrary,
  trackW: number,
  castShadow: boolean,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  const spanHalf = trackW * 0.5 + 0.45;
  // Stepped masonry plinths + chamfered stone pilasters
  const plinthGeo = track(new THREE.BoxGeometry(1.68, 0.72, 1.72));
  const shaftGeo = track(new THREE.BoxGeometry(1.22, 4.45, 1.28));
  const capGeo = track(new THREE.BoxGeometry(1.56, 0.42, 1.58));

  for (const side of [-1, 1]) {
    const px = side * spanHalf;
    const plinth = new THREE.Mesh(plinthGeo, mats.darkStoneMat);
    plinth.position.set(px, 0.36, 0);
    plinth.receiveShadow = true;
    const shaft = new THREE.Mesh(shaftGeo, mats.mossStoneMat);
    shaft.position.set(px, 2.94, 0);
    shaft.castShadow = castShadow;
    shaft.receiveShadow = true;
    const collar = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.22, 1.42)), mats.bronzeTrimMat);
    collar.position.set(px, 1.95, 0);
    const cap = new THREE.Mesh(capGeo, mats.dryStoneMat);
    cap.position.set(px, 5.38, 0);
    cap.castShadow = castShadow;
    group.add(plinth, shaft, collar, cap);
  }

  // Real curved segmental dry-stone voussoir arch with central keystone!
  const archCount = 9;
  const archRadius = spanHalf + 0.1;
  const blockGeo = track(new THREE.BoxGeometry(1.16, 1.12, 1.42));
  for (let i = 0; i < archCount; i++) {
    const t = i / (archCount - 1);
    const ang = Math.PI * (0.86 - t * 0.72);
    const isKey = i === Math.floor(archCount / 2);
    const vBlock = new THREE.Mesh(blockGeo, isKey ? mats.dryStoneMat : i % 2 === 0 ? mats.mossStoneMat : mats.dryStoneMat);
    vBlock.position.set(Math.cos(ang) * archRadius, 3.6 + Math.sin(ang) * (archRadius * 0.85), (i % 2 === 0 ? 0.025 : -0.025));
    vBlock.rotation.z = ang - Math.PI / 2;
    if (isKey) vBlock.scale.set(1.18, 1.32, 1.18);
    else vBlock.scale.z = i % 2 === 0 ? 1.04 : 0.96;
    vBlock.castShadow = castShadow;
    vBlock.receiveShadow = true;
    group.add(vBlock);
  }

  // Weathered carved bronze plaque + trailing moss sprigs
  const emblem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 8)), mats.bronzeTrimMat);
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(0, 3.6 + archRadius * 0.85, 0.86);
  group.add(emblem);

  for (const vx of [-2.4, -0.9, 1.3, 2.7]) {
    const vine = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.025, 1.2 + Math.abs(vx) * 0.18, 5)), mats.grassBladeMat);
    vine.position.set(vx, 6.2 - Math.abs(vx) * 0.22, 0.76);
    group.add(vine);
  }

  return { group, dispose: () => geos.forEach((g) => g.dispose()) };
}

// ---------------------------------------------------------------------------
// Realistic Multi-Stone Ruin Barricade (Never a single raw cube!)
// ---------------------------------------------------------------------------
export function createRuinedBarricade3D(
  mats: PineTempleMaterialLibrary,
  isCave: boolean,
  seed: number,
  castShadow: boolean,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };
  const rand = mulberry32(seed * 733 + 19);
  const rockMat = isCave ? mats.caveRockMat : mats.mossStoneMat;
  const accentMat = isCave ? mats.darkStoneMat : mats.dryStoneMat;

  // Heavy battered foundation slab grounded slightly below y = 0 (zero road Z-fighting)
  const base = new THREE.Mesh(track(new THREE.BoxGeometry(2.14, 0.4, 1.18)), mats.darkStoneMat);
  base.position.y = 0.16;
  base.receiveShadow = true;
  group.add(base);

  // Stacked interlocking displaced limestone boulders across 3 courses
  const rows = [
    { y: 0.68, count: 2, rad: 0.54 },
    { y: 1.28, count: 3, rad: 0.43 },
    { y: 1.72, count: 2, rad: 0.36 },
  ];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.count; c++) {
      const x = (c - (row.count - 1) * 0.5) * (row.rad * 1.65) + (rand() - 0.5) * 0.14;
      const g = track(createCraggyRockGeometry(row.rad, 1, seed + r * 11 + c * 5));
      g.scale(1.18, 0.84, 0.92);
      const blk = new THREE.Mesh(g, (r + c) % 2 === 0 ? rockMat : accentMat);
      blk.position.set(x, row.y, (rand() - 0.5) * 0.12);
      blk.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI, (rand() - 0.5) * 0.15);
      blk.castShadow = castShadow;
      blk.receiveShadow = true;
      group.add(blk);
    }
  }

  // Aged timber crossbeam with bronze bands & bright warning trim so readability stays instant at high speed!
  const beam = new THREE.Mesh(track(new THREE.BoxGeometry(2.18, 0.26, 0.32)), mats.oldWoodMat);
  beam.position.set(0, 1.98, 0.34);
  beam.rotation.z = (rand() - 0.5) * 0.05;
  group.add(beam);

  const glowStrip = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.08, 0.12)), mats.warningGlyphMat);
  glowStrip.position.set(0, 1.15, 0.56);
  group.add(glowStrip);

  return { group, dispose: () => geos.forEach((g) => g.dispose()) };
}

// ---------------------------------------------------------------------------
// Realistic Turn Bastion Dead-End Wall & Mounted Signpost (Zero floating arrows!)
// ---------------------------------------------------------------------------
export function createTurnBastionWall3D(
  mats: PineTempleMaterialLibrary,
  width: number,
  leftOpen: boolean,
  rightOpen: boolean,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  // Battered dry-stone fortress wall with corner buttresses & parapet coping
  const core = new THREE.Mesh(track(new THREE.BoxGeometry(width + 1.2, 3.6, 1.35)), mats.mossStoneMat);
  core.position.y = 1.8;
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  const skirt = new THREE.Mesh(track(new THREE.BoxGeometry(width + 1.6, 0.85, 1.85)), mats.darkStoneMat);
  skirt.position.y = 0.425;
  group.add(skirt);

  const coping = new THREE.Mesh(track(new THREE.BoxGeometry(width + 1.5, 0.34, 1.6)), mats.dryStoneMat);
  coping.position.y = 3.72;
  group.add(coping);

  for (const side of [-1, 1]) {
    const buttress = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 4.3, 1.9)), mats.dryStoneMat);
    buttress.position.set(side * (width * 0.5 + 0.3), 2.15, 0.25);
    group.add(buttress);
  }

  // Timber hazard cross-beams bolted directly to the stone face (distinct Z planes to prevent Z-fighting)
  const beamGeo = track(new THREE.BoxGeometry(3.2, 0.28, 0.2));
  const x1 = new THREE.Mesh(beamGeo, mats.oldWoodMat);
  x1.position.set(0, 1.8, 0.78);
  x1.rotation.z = 0.48;
  const x2 = new THREE.Mesh(beamGeo, mats.oldWoodMat);
  x2.position.set(0, 1.8, 0.99);
  x2.rotation.z = -0.48;
  group.add(x1, x2);

  // Properly mounted directional wooden chevron signpost on top of the stone wall!
  const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.17, 1.9, 8)), mats.darkWoodMat);
  post.position.set(0, 4.5, 0.55);
  group.add(post);

  const isFork = leftOpen && rightOpen;
  const makeArrow = (dir: -1 | 1, yOffset: number, zOffset: number) => {
    const ag = new THREE.Group();
    const shaft = new THREE.Mesh(track(new THREE.BoxGeometry(1.85, 0.42, 0.18)), mats.warningGlyphMat);
    shaft.position.x = dir * 0.96;
    const tip = new THREE.Mesh(track(new THREE.ConeGeometry(0.46, 0.72, 4)), mats.warningGlyphMat);
    tip.rotation.z = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    tip.rotation.x = Math.PI / 4;
    tip.position.x = dir * 2.1;
    ag.add(shaft, tip);
    ag.position.set(0, yOffset, zOffset);
    return ag;
  };
  if (leftOpen) group.add(makeArrow(-1, isFork ? 4.86 : 4.55, 0.7));
  if (rightOpen) group.add(makeArrow(1, isFork ? 4.32 : 4.55, isFork ? 0.72 : 0.7));

  return { group, dispose: () => geos.forEach((g) => g.dispose()) };
}

// ---------------------------------------------------------------------------
// Composite Hero Explorer Rig (Beveled Fedora, Khaki Jacket, Satchel, Whip, Articulated Stride)
// ---------------------------------------------------------------------------
export interface ExplorerRunnerRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  shadowDisc: THREE.Mesh;
  torchFlame: THREE.Mesh;
  shieldAura: THREE.Mesh;
  updatePose: (params: {
    t: number;
    speed: number;
    yOffset: number;
    isJumping: boolean;
    isSliding: boolean;
    laneLean: number;
    stumbleFlash: number;
    hasShield: boolean;
    hasWhipBurst: boolean;
  }) => void;
  dispose: () => void;
}

export function createExplorerRunner3D(
  mats: PineTempleMaterialLibrary,
  shirtColor = '#b45309',
  hatStyle = 'sombrero',
): ExplorerRunnerRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const localGeos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  const jacketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(shirtColor || '#b45309'),
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b2b16,
      roughness: 0.48,
      metalness: 0.14,
    }),
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3e372b,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3b189,
      roughness: 0.65,
      metalness: 0.02,
    }),
  );
  const hatFeltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: hatStyle === 'gorra' ? 0x1e3a8a : 0x5c3d22,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  // Soft ground contact shadow
  const shadowDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.65, 1.65)),
    mats.shadowDiscMat,
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  group.add(shadowDisc);

  // Rounded sculpted torso (Expedition jacket + leather backpack + brass buckle + whip)
  const torso = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.26, 0.36, 5, 12)), jacketMat);
  torso.scale.set(1.12, 1.0, 0.76);
  torso.position.y = 1.12;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const pack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.48, 0.22)), leatherMat);
  pack.position.set(0, 1.18, 0.25);
  pack.castShadow = true;
  bodyPivot.add(pack);

  const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.78, 0.38)), leatherMat);
  strap.position.set(0, 1.12, -0.02);
  strap.rotation.z = 0.42;
  bodyPivot.add(strap);

  const belt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.27, 0.28, 0.1, 14)), leatherMat);
  belt.scale.set(1.1, 1.0, 0.78);
  belt.position.y = 0.79;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.11, 0.08)), mats.bronzeTrimMat);
  buckle.position.set(0, 0.79, -0.22);
  bodyPivot.add(buckle);

  const whipCoil = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.13, 0.032, 8, 18)), leatherMat);
  whipCoil.position.set(0.32, 0.77, 0.04);
  whipCoil.rotation.y = Math.PI / 2;
  bodyPivot.add(whipCoil);

  // Rounded head + Sculpted Fedora Hat
  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 12, 10)), skinMat);
  head.scale.set(0.95, 1.05, 0.96);
  head.position.y = 1.72;
  head.castShadow = true;
  bodyPivot.add(head);

  const hatBrim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.49, 0.045, 18)), hatFeltMat);
  hatBrim.scale.set(1.0, 1.0, 1.14);
  hatBrim.position.y = 1.91;
  hatBrim.castShadow = true;
  bodyPivot.add(hatBrim);

  const hatCrown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.26, 0.22, 14)), hatFeltMat);
  hatCrown.scale.set(0.96, 1.0, 1.12);
  hatCrown.position.y = 2.02;
  hatCrown.castShadow = true;
  bodyPivot.add(hatCrown);

  const hatBand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.262, 0.268, 0.055, 14)), leatherMat);
  hatBand.scale.set(0.96, 1.0, 1.12);
  hatBand.position.y = 1.945;
  bodyPivot.add(hatBand);

  // Articulated Arms (Right carries realistic flickering multi-layer torch)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.37, 1.38, 0);
  const lArmMesh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.088, 0.36, 4, 8)), jacketMat);
  lArmMesh.position.y = -0.24;
  lArmMesh.castShadow = true;
  const lHand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.08, 8, 6)), skinMat);
  lHand.position.y = -0.5;
  leftArm.add(lArmMesh, lHand);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.37, 1.38, 0);
  const rArmMesh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.088, 0.36, 4, 8)), jacketMat);
  rArmMesh.position.y = -0.24;
  rArmMesh.castShadow = true;
  const rHand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.08, 8, 6)), skinMat);
  rHand.position.y = -0.5;
  const torchStick = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.028, 0.48, 8)), mats.darkWoodMat);
  torchStick.position.set(0, -0.54, -0.2);
  torchStick.rotation.x = Math.PI * 0.42;
  const torchCup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.045, 0.1, 8)), mats.ironSpikeMat);
  torchCup.position.set(0, -0.5, -0.39);
  const torchFlame = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.095, 0.25, 8)), mats.flameMat);
  torchFlame.position.set(0, -0.4, -0.4);
  const torchCore = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.05, 0.14, 7)), mats.flameInnerMat);
  torchCore.position.set(0, -0.43, -0.4);
  rightArm.add(rArmMesh, rHand, torchStick, torchCup, torchFlame, torchCore);
  bodyPivot.add(rightArm);

  // Legs + Boots grounded cleanly to y = 0!
  const buildLeg = (offsetX: number) => {
    const leg = new THREE.Group();
    leg.position.set(offsetX, 0.72, 0);
    const thigh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.1, 0.34, 4, 8)), pantsMat);
    thigh.position.y = -0.24;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.22, 0.3)), leatherMat);
    boot.position.set(0, -0.61, -0.04);
    boot.castShadow = true;
    leg.add(thigh, boot);
    bodyPivot.add(leg);
    return leg;
  };
  const leftLeg = buildLeg(-0.145);
  const rightLeg = buildLeg(0.145);

  // Shield Aura Bubble
  const shieldAura = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(1.22, 20, 14)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        wireframe: true,
        depthWrite: false,
      }),
    ),
  );
  shieldAura.position.y = 1.05;
  shieldAura.visible = false;
  group.add(shieldAura);

  return {
    group,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    shadowDisc,
    torchFlame,
    shieldAura,
    updatePose: ({ t, speed, yOffset, isJumping, isSliding, laneLean, stumbleFlash, hasShield, hasWhipBurst }) => {
      const freq = Math.max(8.5, speed * 0.62);
      const stride = Math.sin(t * freq);

      shadowDisc.position.y = Math.max(0.03, 0.03 - yOffset);
      shadowDisc.scale.setScalar(Math.max(0.42, 1 - yOffset * 0.22));

      const flicker = 0.86 + Math.sin(t * 25) * 0.16 + Math.cos(t * 17) * 0.11;
      torchFlame.scale.set(flicker, flicker * (hasWhipBurst ? 1.55 : 1.12), flicker);

      shieldAura.visible = hasShield;
      if (hasShield) {
        shieldAura.rotation.y = t * 1.9;
      }

      if (isSliding) {
        bodyPivot.position.y = 0.38;
        bodyPivot.rotation.set(1.02, 0, laneLean * 0.25);
        leftLeg.rotation.x = -0.35;
        rightLeg.rotation.x = 0.25;
        leftArm.rotation.x = -0.82;
        rightArm.rotation.x = 0.32;
      } else if (isJumping) {
        bodyPivot.position.y = 0.08;
        bodyPivot.rotation.set(-0.14, 0, -laneLean * 0.32);
        leftLeg.rotation.x = 0.68;
        rightLeg.rotation.x = -0.45;
        leftArm.rotation.x = -0.95;
        rightArm.rotation.x = 0.72;
      } else {
        bodyPivot.position.y = Math.abs(stride) * 0.1;
        bodyPivot.rotation.set(-0.2 - (hasWhipBurst ? 0.12 : 0), 0, -laneLean * 0.38);
        leftLeg.rotation.x = stride * 0.9;
        rightLeg.rotation.x = -stride * 0.9;
        leftArm.rotation.x = -stride * 0.8;
        rightArm.rotation.x = stride * 0.42 - 0.38;
      }

      if (stumbleFlash > 0) {
        bodyPivot.rotation.z += Math.sin(t * 36) * 0.24;
      }
    },
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };
}

// ---------------------------------------------------------------------------
// Giant Carved Granite Rolling Stone Boulder (Full PBR + Dramatic Relief)
// ---------------------------------------------------------------------------
export interface TempleBoulderRig {
  group: THREE.Group;
  coreSpinGroup: THREE.Group;
  dustRing: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  radius: number;
  dispose: () => void;
}

export function createTempleBoulder3D(mats: PineTempleMaterialLibrary, radius = 2.45): TempleBoulderRig {
  const group = new THREE.Group();
  const coreSpinGroup = new THREE.Group();
  coreSpinGroup.position.y = radius;
  group.add(coreSpinGroup);

  const localGeos: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };

  const rockGeo = trackGeo(createCraggyRockGeometry(radius, 3, 17.5));
  const mainSphere = new THREE.Mesh(rockGeo, mats.boulderRockMat);
  mainSphere.castShadow = true;
  mainSphere.receiveShadow = true;
  coreSpinGroup.add(mainSphere);

  // Carved stone relief bands & weathered bronze temple rings so rotation reads crisply!
  const bandGeo = trackGeo(new THREE.TorusGeometry(radius * 0.97, 0.16, 8, 26));
  const band1 = new THREE.Mesh(bandGeo, mats.darkStoneMat);
  const band2 = new THREE.Mesh(bandGeo, mats.darkStoneMat);
  band2.rotation.y = Math.PI / 2;
  const band3 = new THREE.Mesh(bandGeo, mats.bronzeTrimMat);
  band3.rotation.x = Math.PI / 2;
  band3.scale.setScalar(0.99);
  coreSpinGroup.add(band1, band2, band3);

  const chunkGeo = trackGeo(createCraggyRockGeometry(0.46, 0, 9.2));
  const noduleDirs: [number, number, number][] = [
    [1, 0.25, 0.2],
    [-1, -0.3, 0.15],
    [0.2, 1, -0.25],
    [-0.25, -1, 0.3],
    [0.3, 0.2, 1],
    [-0.38, -0.15, -1],
    [0.7, -0.7, 0.3],
    [-0.7, 0.65, -0.3],
    [0.6, 0.55, 0.6],
    [-0.6, -0.5, -0.6],
  ];
  for (const [dx, dy, dz] of noduleDirs) {
    const n = new THREE.Mesh(chunkGeo, mats.mossStoneMat);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    n.position.copy(dir.multiplyScalar(radius * 0.9));
    n.rotation.set(dx * 2, dy * 2, dz * 2);
    coreSpinGroup.add(n);
  }

  const dustMat = new THREE.MeshBasicMaterial({
    color: 0xa69270,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const dustRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(radius * 0.6, radius * 1.28, 24)),
    dustMat,
  );
  dustRing.rotation.x = -Math.PI / 2;
  dustRing.position.y = 0.08;
  group.add(dustRing);

  const shadowDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(radius * 2.6, radius * 2.6)),
    mats.shadowDiscMat,
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.036;
  group.add(shadowDisc);

  return {
    group,
    coreSpinGroup,
    dustRing,
    shadowDisc,
    radius,
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
      dustMat.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Pop-Up Forged Iron Spike Trap (Recessed Stone Pit + Grate + Beveled Bronze Frame)
// ---------------------------------------------------------------------------
export interface FloorSpikeTrapRig {
  group: THREE.Group;
  spikeBed: THREE.Group;
  glowRing: THREE.Mesh;
  setExtension: (ext: number) => void;
  dispose: () => void;
}

export function createFloorSpikeTrap3D(
  mats: PineTempleMaterialLibrary,
  spanWidth = 2.0,
): FloorSpikeTrapRig {
  const group = new THREE.Group();
  const localGeos: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };

  // Carved dark stone pit slab & raised bronze beveled perimeter rim
  const slab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spanWidth, 0.14, 1.56)),
    mats.darkStoneMat,
  );
  slab.position.y = 0.04;
  slab.receiveShadow = true;
  group.add(slab);

  const railFB = trackGeo(new THREE.BoxGeometry(spanWidth + 0.18, 0.09, 0.12));
  const fRail = new THREE.Mesh(railFB, mats.bronzeTrimMat);
  fRail.position.set(0, 0.09, 0.78);
  const bRail = new THREE.Mesh(railFB, mats.bronzeTrimMat);
  bRail.position.set(0, 0.09, -0.78);
  group.add(fRail, bRail);

  // Subtle glowing amber rune seam telegraphing danger ahead (lifted cleanly above y = 0 road!)
  const glowRing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spanWidth + 0.08, 0.04, 1.66)),
    mats.warningGlyphMat,
  );
  glowRing.position.y = 0.032;
  group.add(glowRing);

  const spikeBed = new THREE.Group();
  spikeBed.position.y = -0.96;
  group.add(spikeBed);

  const cols = Math.max(3, Math.round(spanWidth * 1.65));
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.115, 1.28, 4));
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.16, 8));

  for (let c = 0; c < cols; c++) {
    const sx = -spanWidth * 0.4 + (cols === 1 ? 0 : (c / (cols - 1)) * spanWidth * 0.8);
    for (const sz of [-0.36, 0.36]) {
      const collar = new THREE.Mesh(collarGeo, mats.bronzeTrimMat);
      collar.position.set(sx, 0.08, sz);
      const spike = new THREE.Mesh(coneGeo, mats.ironSpikeMat);
      spike.position.set(sx, 0.68, sz);
      spike.rotation.y = Math.PI / 4;
      spike.castShadow = true;
      spikeBed.add(collar, spike);
    }
  }

  return {
    group,
    spikeBed,
    glowRing,
    setExtension: (ext: number) => {
      const clamped = Math.max(0, Math.min(1.12, ext));
      spikeBed.position.y = -0.98 + clamped * 1.07;
    },
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
    },
  };
}

// ---------------------------------------------------------------------------
// Overhead Spiked Log Gate (Carved Piers + Irregular Bark Log + Forged Bands & Blades)
// ---------------------------------------------------------------------------
export function createOverheadLogGate3D(
  mats: PineTempleMaterialLibrary,
  spanWidth = 7.6,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  // Stepped masonry flanking piers with bronze rope brackets
  const plinthGeo = track(new THREE.BoxGeometry(1.28, 0.52, 1.38));
  const pierGeo = track(new THREE.BoxGeometry(0.95, 3.25, 1.08));
  const capGeo = track(new THREE.BoxGeometry(1.18, 0.34, 1.24));
  for (const side of [-1, 1]) {
    const px = side * (spanWidth * 0.5);
    const pl = new THREE.Mesh(plinthGeo, mats.darkStoneMat);
    pl.position.set(px, 0.26, 0);
    const pier = new THREE.Mesh(pierGeo, mats.mossStoneMat);
    pier.position.set(px, 2.08, 0);
    pier.castShadow = true;
    const cap = new THREE.Mesh(capGeo, mats.dryStoneMat);
    cap.position.set(px, 3.85, 0);
    const lashing = new THREE.Mesh(track(new THREE.TorusGeometry(0.58, 0.08, 6, 12)), mats.ropeMat);
    lashing.position.set(px, 1.82, 0);
    lashing.rotation.y = Math.PI / 2;
    group.add(pl, pier, cap, lashing);
  }

  // Displaced organic gnarly timber beam (not a smooth cylinder!)
  const logGeo = track(new THREE.CylinderGeometry(0.52, 0.58, spanWidth + 0.9, 12, 8));
  const lPos = logGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const lx = lPos.getX(i);
    const ly = lPos.getY(i);
    const lz = lPos.getZ(i);
    const wob = 1.0 + Math.sin(ly * 2.1 + Math.atan2(lz, lx) * 3.0) * 0.08;
    lPos.setXYZ(i, lx * wob, ly, lz * wob);
  }
  logGeo.computeVertexNormals();
  const logBeam = new THREE.Mesh(logGeo, mats.pineBarkMat);
  logBeam.rotation.z = Math.PI / 2;
  logBeam.position.y = 1.84;
  logBeam.castShadow = true;
  group.add(logBeam);

  // Forged iron strap hoops + faceted blade spikes underneath + warning glow stripe
  const bandGeo = track(new THREE.CylinderGeometry(0.6, 0.6, 0.18, 12));
  const bladeGeo = track(new THREE.ConeGeometry(0.11, 0.46, 4));
  for (let bx = -2.4; bx <= 2.4; bx += 1.2) {
    const band = new THREE.Mesh(bandGeo, mats.bronzeTrimMat);
    band.rotation.z = Math.PI / 2;
    band.position.set(bx, 1.84, 0);
    const sp = new THREE.Mesh(bladeGeo, mats.ironSpikeMat);
    sp.rotation.x = Math.PI;
    sp.rotation.y = Math.PI / 4;
    sp.position.set(bx, 1.15, 0);
    group.add(band, sp);
  }

  const warnBar = new THREE.Mesh(track(new THREE.BoxGeometry(spanWidth * 0.82, 0.09, 0.1)), mats.warningGlyphMat);
  warnBar.position.set(0, 1.82, 0.6);
  group.add(warnBar);

  // Mossy grass sprigs draped over top of log
  for (let mx = -2.8; mx <= 2.8; mx += 1.4) {
    const moss = new THREE.Mesh(track(createCraggyRockGeometry(0.32, 0, mx + 4)), mats.pineNeedleMat);
    moss.scale.set(1.6, 0.45, 1.1);
    moss.position.set(mx, 2.38, 0.1);
    group.add(moss);
  }

  return { group, dispose: () => geos.forEach((g) => g.dispose()) };
}

// ---------------------------------------------------------------------------
// Heavy Gantry Swinging Spiked Mace Pendulum
// ---------------------------------------------------------------------------
export function createSwingingBladeLog3D(
  mats: PineTempleMaterialLibrary,
): { group: THREE.Group; pendulumPivot: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  const plinthGeo = track(new THREE.BoxGeometry(1.35, 0.6, 1.35));
  const postGeo = track(new THREE.BoxGeometry(0.88, 5.9, 0.92));
  const braceGeo = track(new THREE.BoxGeometry(0.28, 1.8, 0.34));
  for (const side of [-1, 1]) {
    const pl = new THREE.Mesh(plinthGeo, mats.darkStoneMat);
    pl.position.set(side * 3.9, 0.3, 0);
    const post = new THREE.Mesh(postGeo, mats.mossStoneMat);
    post.position.set(side * 3.9, 3.2, 0);
    post.castShadow = true;
    const brace = new THREE.Mesh(braceGeo, mats.darkWoodMat);
    brace.position.set(side * 3.15, 5.35, 0);
    brace.rotation.z = side * 0.72;
    group.add(pl, post, brace);
  }

  const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(9.0, 0.76, 1.05)), mats.oldWoodMat);
  lintel.position.set(0, 6.1, 0);
  lintel.castShadow = true;
  const bearing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 1.25, 10)), mats.bronzeTrimMat);
  bearing.rotation.x = Math.PI / 2;
  bearing.position.set(0, 5.82, 0);
  group.add(lintel, bearing);

  const pendulumPivot = new THREE.Group();
  pendulumPivot.position.set(0, 5.82, 0);
  group.add(pendulumPivot);

  const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.085, 4.4, 8)), mats.ironSpikeMat);
  arm.position.y = -2.2;
  pendulumPivot.add(arm);

  // Heavy forged iron-bound spiked crushing mace head
  const hammer = new THREE.Mesh(track(new THREE.CylinderGeometry(0.58, 0.58, 1.9, 12)), mats.darkWoodMat);
  hammer.rotation.x = Math.PI / 2;
  hammer.position.y = -4.52;
  hammer.castShadow = true;
  pendulumPivot.add(hammer);

  const hoopGeo = track(new THREE.TorusGeometry(0.59, 0.075, 6, 16));
  for (const hz of [-0.62, 0, 0.62]) {
    const hoop = new THREE.Mesh(hoopGeo, mats.bronzeTrimMat);
    hoop.position.set(0, -4.52, hz);
    pendulumPivot.add(hoop);
  }

  const spikeGeo = track(new THREE.ConeGeometry(0.125, 0.48, 4));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sp = new THREE.Mesh(spikeGeo, mats.ironSpikeMat);
    sp.position.set(Math.cos(a) * 0.72, -4.52 + Math.sin(a) * 0.72, 0);
    sp.rotation.z = a - Math.PI / 2;
    pendulumPivot.add(sp);
  }

  return { group, pendulumPivot, dispose: () => geos.forEach((g) => g.dispose()) };
}

// ---------------------------------------------------------------------------
// Realistic Braziers, Collectibles, Eagles, Bats & Crystals
// ---------------------------------------------------------------------------
export function createTorchSconce3D(
  mats: PineTempleMaterialLibrary,
): { group: THREE.Group; flame: THREE.Mesh; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.34, 0.24, 8)), mats.darkStoneMat);
  base.position.y = 0.12;
  const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.18, 2.35, 8)), mats.darkWoodMat);
  post.position.y = 1.32;
  const band = new THREE.Mesh(track(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 8)), mats.bronzeTrimMat);
  band.position.y = 1.8;
  const bowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.36, 0.19, 0.32, 9)), mats.ironSpikeMat);
  bowl.position.y = 2.6;
  const flame = new THREE.Mesh(track(new THREE.ConeGeometry(0.25, 0.62, 8)), mats.flameMat);
  flame.position.y = 3.0;
  const core = new THREE.Mesh(track(new THREE.ConeGeometry(0.12, 0.34, 7)), mats.flameInnerMat);
  core.position.y = 2.9;

  group.add(base, post, band, bowl, flame, core);
  return { group, flame, dispose: () => geos.forEach((g) => g.dispose()) };
}

export type CollectibleKind = 'coin' | 'idol' | 'shield' | 'magnet' | 'whip';

export function createRelicMesh3D(
  mats: PineTempleMaterialLibrary,
  kind: CollectibleKind,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  if (kind === 'coin') {
    const outer = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16)), mats.goldRelicMat);
    outer.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.41, 0.045, 6, 16)), mats.goldRelicMat);
    const inner = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.19, 0)), mats.bronzeTrimMat);
    group.add(outer, rim, inner);
  } else if (kind === 'idol') {
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.38, 0.24, 6)), mats.goldRelicMat);
    base.position.y = -0.24;
    const gem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.44, 0)), mats.emeraldIdolMat);
    gem.position.y = 0.2;
    const halo = new THREE.Mesh(track(new THREE.TorusGeometry(0.58, 0.048, 6, 20)), mats.goldRelicMat);
    halo.position.y = 0.2;
    group.add(base, gem, halo);
  } else {
    const coreMat =
      kind === 'shield' ? mats.shieldOrbMat : kind === 'magnet' ? mats.magnetOrbMat : mats.whipOrbMat;
    const orb = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.42, 1)), coreMat);
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.62, 0.055, 6, 20)), mats.goldRelicMat);
    const ring2 = new THREE.Mesh(track(new THREE.TorusGeometry(0.54, 0.032, 6, 18)), mats.goldRelicMat);
    ring2.rotation.x = Math.PI / 2;
    group.add(orb, ring, ring2);
  }

  return { group, dispose: () => geos.forEach((g) => g.dispose()) };
}

export interface AnimatedWingRig {
  group: THREE.Group;
  updateFlight: (elapsed: number, phase: number) => void;
  dispose: () => void;
}

export function createCanyonEagle3D(
  mats: PineTempleMaterialLibrary,
  scale = 1.0,
): AnimatedWingRig {
  const group = new THREE.Group();
  group.scale.setScalar(scale);
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.22, 0.72, 4, 8)), mats.eagleBodyMat);
  body.rotation.x = Math.PI / 2;
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.19, 8, 6)), mats.eagleHeadMat);
  head.position.set(0, 0.1, -0.58);
  const beak = new THREE.Mesh(track(new THREE.ConeGeometry(0.08, 0.24, 5)), mats.eagleBeakMat);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.04, -0.82);
  const tail = new THREE.Mesh(track(new THREE.ConeGeometry(0.32, 0.56, 4)), mats.eagleBodyMat);
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(1.5, 1.0, 0.24);
  tail.position.set(0, 0.04, 0.68);
  group.add(body, head, beak, tail);

  const buildWing = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.18, 0.08, -0.05);
    const inner = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.055, 0.56)), mats.eagleBodyMat);
    inner.position.set(side * 0.58, 0, 0.05);
    const outer = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.042, 0.4)), mats.eagleHeadMat);
    outer.position.set(side * 1.48, 0.03, 0.14);
    outer.rotation.y = side * -0.22;
    pivot.add(inner, outer);
    group.add(pivot);
    return pivot;
  };
  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  return {
    group,
    updateFlight: (elapsed, phase) => {
      const cycle = Math.sin(elapsed * 1.4 + phase);
      const flap = cycle > -0.15 ? Math.sin(elapsed * 6.8 + phase) * 0.52 : -0.12 + Math.sin(elapsed * 2 + phase) * 0.08;
      leftWing.rotation.z = flap;
      rightWing.rotation.z = -flap;
      group.rotation.z = Math.sin(elapsed * 0.9 + phase) * 0.14;
    },
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

export function createCaveBat3D(mats: PineTempleMaterialLibrary, scale = 1.0): AnimatedWingRig {
  const group = new THREE.Group();
  group.scale.setScalar(scale);
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  const body = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 7, 6)), mats.batBodyMat);
  body.scale.set(0.85, 0.85, 1.35);
  const earGeo = track(new THREE.ConeGeometry(0.075, 0.2, 4));
  const lEar = new THREE.Mesh(earGeo, mats.batBodyMat);
  lEar.position.set(-0.1, 0.22, -0.14);
  const rEar = new THREE.Mesh(earGeo, mats.batBodyMat);
  rEar.position.set(0.1, 0.22, -0.14);
  const eyeGeo = track(new THREE.SphereGeometry(0.036, 5, 4));
  const lEye = new THREE.Mesh(eyeGeo, mats.batEyeMat);
  lEye.position.set(-0.07, 0.08, -0.24);
  const rEye = new THREE.Mesh(eyeGeo, mats.batEyeMat);
  rEye.position.set(0.07, 0.08, -0.24);
  group.add(body, lEar, rEar, lEye, rEye);

  const wingGeo = track(new THREE.PlaneGeometry(0.92, 0.46));
  const buildBatWing = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.14, 0.05, 0);
    const membrane = new THREE.Mesh(wingGeo, mats.batBodyMat);
    membrane.rotation.x = -Math.PI / 2;
    membrane.position.set(side * 0.46, 0, 0.05);
    pivot.add(membrane);
    group.add(pivot);
    return pivot;
  };
  const leftWing = buildBatWing(-1);
  const rightWing = buildBatWing(1);

  return {
    group,
    updateFlight: (elapsed, phase) => {
      const flap = Math.sin(elapsed * 15.5 + phase) * 0.72;
      leftWing.rotation.z = flap;
      rightWing.rotation.z = -flap;
    },
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

export function createCrystalCluster3D(
  mats: PineTempleMaterialLibrary,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };
  const base = new THREE.Mesh(track(createCraggyRockGeometry(0.36, 0, 3.1)), mats.caveRockMat);
  base.scale.set(1.2, 0.55, 1.1);
  group.add(base);

  const spikes: [number, number, number, number][] = [
    [0, 0.72, 0.16, 0.06],
    [-0.24, 0.5, 0.12, -0.35],
    [0.24, 0.54, 0.13, 0.34],
    [0.08, 0.4, 0.11, -0.2],
  ];
  for (const [ox, h, r, tilt] of spikes) {
    const shard = new THREE.Mesh(track(new THREE.ConeGeometry(r, h, 6)), mats.caveCrystalMat);
    shard.position.set(ox, h * 0.45, 0);
    shard.rotation.z = tilt;
    group.add(shard);
  }
  return { group, dispose: () => geos.forEach((g) => g.dispose()) };
}
