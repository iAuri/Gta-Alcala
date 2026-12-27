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

export interface PineTempleMaterialLibrary {
  dryStoneMat: THREE.MeshStandardMaterial;
  mossStoneMat: THREE.MeshStandardMaterial;
  darkStoneMat: THREE.MeshStandardMaterial;
  oldWoodMat: THREE.MeshStandardMaterial;
  darkWoodMat: THREE.MeshStandardMaterial;
  ropeMat: THREE.MeshStandardMaterial;
  forestFloorMat: THREE.MeshStandardMaterial;
  pineBarkMat: THREE.MeshStandardMaterial;
  pineNeedleMat: THREE.MeshStandardMaterial;
  grassBladeMat: THREE.MeshStandardMaterial;
  ironSpikeMat: THREE.MeshStandardMaterial;
  bronzeTrimMat: THREE.MeshStandardMaterial;
  warningGlyphMat: THREE.MeshStandardMaterial;
  caveRockMat: THREE.MeshStandardMaterial;
  caveCrystalMat: THREE.MeshPhysicalMaterial;
  crackedWoodMat: THREE.MeshStandardMaterial;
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
  textures: THREE.Texture[];
  materials: THREE.Material[];
  dispose: () => void;
}

function makeRadialShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(10, 12, 8, 0.72)');
  g.addColorStop(0.55, 'rgba(14, 16, 10, 0.34)');
  g.addColorStop(1, 'rgba(14, 16, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates irregular "piedra seca" (dry-stone masonry) with carved gaps,
 * weathered limestone variation, lichen flecks & creeping green moss.
 */
function makeDryStoneTextures(maxAniso: number, mossy = true): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const btx = b.getContext('2d')!;

  const rand = mulberry32(mossy ? 4109 : 8821);

  // Deep crevice background
  ctx.fillStyle = '#201e19';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#141414';
  btx.fillRect(0, 0, size, size);

  const rows = 6;
  const rowH = size / rows;
  const stonePalettes = [
    [122, 114, 98],
    [106, 99, 86],
    [134, 122, 102],
    [94, 89, 78],
    [116, 112, 95],
  ];

  for (let r = 0; r < rows; r++) {
    const y0 = r * rowH;
    let x = -(rand() * 34);
    while (x < size) {
      const w = 74 + rand() * 88;
      const h = rowH - 6 - rand() * 4;
      const ox = x + 3;
      const oy = y0 + 3 + (rand() - 0.5) * 3;
      const base = stonePalettes[Math.floor(rand() * stonePalettes.length)];
      const shade = 0.88 + rand() * 0.24;
      const cr = Math.min(255, Math.round(base[0] * shade));
      const cg = Math.min(255, Math.round(base[1] * shade));
      const cb = Math.min(255, Math.round(base[2] * shade));

      // Rounded irregular dry-stone block polygon
      const drawStonePath = (tCtx: CanvasRenderingContext2D) => {
        tCtx.beginPath();
        tCtx.moveTo(ox + 5, oy + 2);
        tCtx.lineTo(ox + w * 0.48, oy + (rand() - 0.5) * 4);
        tCtx.lineTo(ox + w - 5, oy + 3);
        tCtx.lineTo(ox + w - 2, oy + h * 0.52);
        tCtx.lineTo(ox + w - 6, oy + h - 2);
        tCtx.lineTo(ox + w * 0.5, oy + h + (rand() - 0.5) * 4);
        tCtx.lineTo(ox + 4, oy + h - 3);
        tCtx.lineTo(ox + 1, oy + h * 0.48);
        tCtx.closePath();
      };

      drawStonePath(ctx);
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(22, 20, 16, 0.85)';
      ctx.lineWidth = 3;
      ctx.stroke();

      drawStonePath(btx);
      const bVal = Math.round(150 + rand() * 75);
      btx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      btx.fill();
      btx.strokeStyle = '#151515';
      btx.lineWidth = 4;
      btx.stroke();

      // Surface chisel pockmarks & micro cracks
      for (let s = 0; s < 14; s++) {
        const sx = ox + 6 + rand() * Math.max(8, w - 12);
        const sy = oy + 5 + rand() * Math.max(8, h - 10);
        const sr = 1.5 + rand() * 4;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,248,230,0.08)' : 'rgba(20,18,14,0.18)';
        ctx.fillRect(sx, sy, sr, sr * 0.7);
        btx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.22)';
        btx.fillRect(sx, sy, sr, sr * 0.7);
      }

      x += w;
    }
  }

  // Wild green moss clusters wedged into the dry-stone joints
  if (mossy) {
    for (let m = 0; m < 75; m++) {
      const mx = rand() * size;
      const my = rand() * size;
      const mr = 6 + rand() * 24;
      const gGrad = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
      gGrad.addColorStop(0, 'rgba(54, 96, 36, 0.74)');
      gGrad.addColorStop(0.6, 'rgba(72, 114, 44, 0.42)');
      gGrad.addColorStop(1, 'rgba(54, 96, 36, 0)');
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

/**
 * Generates weathered adventure-film timber planks (wood grain, knots, iron nail heads, damp moss edges).
 */
function makeAncientWoodTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const btx = b.getContext('2d')!;

  const rand = mulberry32(9917);
  ctx.fillStyle = '#24160c';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#181818';
  btx.fillRect(0, 0, size, size);

  const planks = 6;
  const pH = size / planks;
  for (let i = 0; i < planks; i++) {
    const y0 = i * pH + 3;
    const h = pH - 6;
    const tone = 0.84 + rand() * 0.34;
    const r = Math.min(255, Math.round(112 * tone));
    const g = Math.min(255, Math.round(74 * tone));
    const bl = Math.min(255, Math.round(42 * tone));

    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    ctx.fillRect(0, y0, size, h);

    const bBase = Math.round(150 + rand() * 45);
    btx.fillStyle = `rgb(${bBase},${bBase},${bBase})`;
    btx.fillRect(0, y0, size, h);

    // Fibrous timber grain lines
    for (let gLine = 0; gLine < 26; gLine++) {
      const ly = y0 + 3 + rand() * (h - 6);
      ctx.strokeStyle = rand() > 0.35 ? 'rgba(38, 22, 10, 0.32)' : 'rgba(176, 132, 86, 0.16)';
      ctx.lineWidth = 1 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.bezierCurveTo(
        size * 0.33,
        ly + (rand() - 0.5) * 9,
        size * 0.66,
        ly + (rand() - 0.5) * 9,
        size,
        ly + (rand() - 0.5) * 4,
      );
      ctx.stroke();

      btx.strokeStyle = 'rgba(40,40,40,0.35)';
      btx.lineWidth = 1.2;
      btx.beginPath();
      btx.moveTo(0, ly);
      btx.lineTo(size, ly);
      btx.stroke();
    }

    // Occasional dark wood knot
    if (rand() > 0.45) {
      const kx = 40 + rand() * (size - 80);
      const ky = y0 + h * (0.28 + rand() * 0.44);
      ctx.fillStyle = 'rgba(35, 19, 9, 0.72)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Forged iron rivets near plank joints
    for (const rx of [22, size - 22, size * 0.5]) {
      for (const ry of [y0 + 12, y0 + h - 12]) {
        ctx.fillStyle = '#1f2428';
        ctx.beginPath();
        ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(205, 185, 150, 0.35)';
        ctx.beginPath();
        ctx.arc(rx - 1, ry - 1, 1.4, 0, Math.PI * 2);
        ctx.fill();

        btx.fillStyle = '#f2f2f2';
        btx.beginPath();
        btx.arc(rx, ry, 4.4, 0, Math.PI * 2);
        btx.fill();
      }
    }

    // Creeping damp green forest moss at plank seams
    for (let m = 0; m < 6; m++) {
      const mx = rand() * size;
      const my = rand() > 0.5 ? y0 + 2 : y0 + h - 2;
      const mg = ctx.createRadialGradient(mx, my, 1, mx, my, 18);
      mg.addColorStop(0, 'rgba(62, 102, 42, 0.58)');
      mg.addColorStop(1, 'rgba(62, 102, 42, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, 18, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

/** Pine needle & damp earth floor with wild herb speckles */
function makeForestFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(31415);

  ctx.fillStyle = '#2d3721';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 34;
    ctx.fillStyle =
      rand() > 0.45 ? 'rgba(68, 86, 39, 0.35)' : 'rgba(66, 46, 26, 0.38)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scattered brown pine needles & twigs
  for (let n = 0; n < 450; n++) {
    const nx = rand() * size;
    const ny = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 6 + rand() * 14;
    ctx.strokeStyle =
      rand() > 0.3 ? 'rgba(128, 84, 42, 0.46)' : 'rgba(92, 128, 52, 0.38)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(nx + Math.cos(ang) * len, ny + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAniso;
  return tex;
}

/** Damp layered cave limestone rock texture with mineral veins */
function makeCaveRockTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const btx = b.getContext('2d')!;

  const rand = mulberry32(7331);
  ctx.fillStyle = '#25282e';
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = '#404040';
  btx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const y = rand() * size;
    const h = 10 + rand() * 34;
    const shade = 26 + Math.round(rand() * 34);
    ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 10}, 0.55)`;
    ctx.fillRect(0, y, size, h);
    const bVal = 70 + Math.round(rand() * 140);
    btx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.45)`;
    btx.fillRect(0, y, size, h);
  }

  for (let k = 0; k < 40; k++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.strokeStyle = rand() > 0.7 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(10, 12, 16, 0.65)';
    ctx.lineWidth = 1.4 + rand() * 2.2;
    btx.strokeStyle = 'rgba(12,12,12,0.8)';
    btx.lineWidth = 2.5;
    ctx.beginPath();
    btx.beginPath();
    ctx.moveTo(x, y);
    btx.moveTo(x, y);
    for (let seg = 0; seg < 4; seg++) {
      x += (rand() - 0.5) * 90;
      y += 24 + rand() * 48;
      ctx.lineTo(x, y);
      btx.lineTo(x, y);
    }
    ctx.stroke();
    btx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

export function createPineTempleMaterials(maxAnisotropy: number): PineTempleMaterialLibrary {
  const stoneTex = makeDryStoneTextures(maxAnisotropy, false);
  const mossTex = makeDryStoneTextures(maxAnisotropy, true);
  const woodTex = makeAncientWoodTextures(maxAnisotropy);
  const floorTex = makeForestFloorTexture(maxAnisotropy);
  const caveTex = makeCaveRockTextures(maxAnisotropy);
  caveTex.map.repeat.set(2, 2);
  caveTex.bumpMap.repeat.set(2, 2);
  const shadowTex = makeRadialShadowTexture();

  stoneTex.map.repeat.set(1.5, 2.5);
  stoneTex.bumpMap.repeat.set(1.5, 2.5);
  mossTex.map.repeat.set(2, 2);
  mossTex.bumpMap.repeat.set(2, 2);
  woodTex.map.repeat.set(1.5, 2.5);
  woodTex.bumpMap.repeat.set(1.5, 2.5);

  const dryStoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.9,
    metalness: 0.04,
  });

  const mossStoneMat = new THREE.MeshStandardMaterial({
    map: mossTex.map,
    bumpMap: mossTex.bumpMap,
    bumpScale: 0.1,
    roughness: 0.88,
    metalness: 0.03,
  });

  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x45433b,
    map: mossTex.map,
    bumpMap: mossTex.bumpMap,
    bumpScale: 0.12,
    roughness: 0.94,
    metalness: 0.06,
  });

  const oldWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.07,
    roughness: 0.82,
    metalness: 0.05,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c22,
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.86,
    metalness: 0.04,
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xb08b53,
    roughness: 0.95,
    metalness: 0.0,
  });

  const forestFloorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.96,
    metalness: 0.02,
  });

  const pineBarkMat = new THREE.MeshStandardMaterial({
    color: 0x583a24,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.1,
    roughness: 0.93,
    metalness: 0.02,
  });

  const pineNeedleMat = new THREE.MeshStandardMaterial({
    color: 0x2c5627,
    roughness: 0.84,
    metalness: 0.02,
  });

  const grassBladeMat = new THREE.MeshStandardMaterial({
    color: 0x4e7c33,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const ironSpikeMat = new THREE.MeshStandardMaterial({
    color: 0x737982,
    roughness: 0.34,
    metalness: 0.86,
  });

  const bronzeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xb88438,
    roughness: 0.38,
    metalness: 0.82,
  });

  const warningGlyphMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: new THREE.Color(0xea580c),
    emissiveIntensity: 0.85,
    roughness: 0.35,
    metalness: 0.45,
  });

  const caveRockMat = new THREE.MeshStandardMaterial({
    color: 0x5c6370,
    map: caveTex.map,
    bumpMap: caveTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.9,
    metalness: 0.08,
  });

  const caveCrystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color(0x0284c7),
    emissiveIntensity: 0.65,
    roughness: 0.15,
    metalness: 0.15,
    clearcoat: 0.95,
  });

  const crackedWoodMat = new THREE.MeshStandardMaterial({
    color: 0x9a4a24,
    emissive: new THREE.Color(0x521d06),
    emissiveIntensity: 0.42,
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.11,
    roughness: 0.84,
    metalness: 0.06,
  });

  const batBodyMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.85,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const batEyeMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
  });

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
    roughness: 0.35,
    metalness: 0.2,
  });

  const goldRelicMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: new THREE.Color(0x78350f),
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.5,
  });

  const emeraldIdolMat = new THREE.MeshPhysicalMaterial({
    color: 0x10b981,
    emissive: new THREE.Color(0x065f46),
    emissiveIntensity: 0.55,
    roughness: 0.14,
    metalness: 0.28,
    clearcoat: 0.9,
  });

  const shieldOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color(0x0284c7),
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.4,
    clearcoat: 0.85,
  });

  const magnetOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0xf43f5e,
    emissive: new THREE.Color(0xbe123c),
    emissiveIntensity: 0.6,
    roughness: 0.18,
    metalness: 0.65,
    clearcoat: 0.8,
  });

  const whipOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0xf97316,
    emissive: new THREE.Color(0xc2410c),
    emissiveIntensity: 0.72,
    roughness: 0.2,
    metalness: 0.55,
    clearcoat: 0.7,
  });

  const boulderRockMat = new THREE.MeshStandardMaterial({
    color: 0x777063,
    map: mossTex.map,
    bumpMap: mossTex.bumpMap,
    bumpScale: 0.18,
    roughness: 0.92,
    metalness: 0.05,
  });

  const shadowDiscMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffb347,
  });

  const textures = [
    stoneTex.map,
    stoneTex.bumpMap,
    mossTex.map,
    mossTex.bumpMap,
    woodTex.map,
    woodTex.bumpMap,
    floorTex,
    caveTex.map,
    caveTex.bumpMap,
    shadowTex,
  ];

  const materials: THREE.Material[] = [
    dryStoneMat,
    mossStoneMat,
    darkStoneMat,
    oldWoodMat,
    darkWoodMat,
    ropeMat,
    forestFloorMat,
    pineBarkMat,
    pineNeedleMat,
    grassBladeMat,
    ironSpikeMat,
    bronzeTrimMat,
    warningGlyphMat,
    caveRockMat,
    caveCrystalMat,
    crackedWoodMat,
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
  ];

  return {
    dryStoneMat,
    mossStoneMat,
    darkStoneMat,
    oldWoodMat,
    darkWoodMat,
    ropeMat,
    forestFloorMat,
    pineBarkMat,
    pineNeedleMat,
    grassBladeMat,
    ironSpikeMat,
    bronzeTrimMat,
    warningGlyphMat,
    caveRockMat,
    caveCrystalMat,
    crackedWoodMat,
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
    textures,
    materials,
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

// ---------------------------------------------------------------------------
// Composite Hero Explorer Rig (Fedora, Khaki Jacket, Satchel, Whip, Articulated Stride)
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
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x452814,
      roughness: 0.56,
      metalness: 0.12,
    }),
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x423a2e,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3b189,
      roughness: 0.68,
      metalness: 0.02,
    }),
  );
  const hatFeltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: hatStyle === 'gorra' ? 0x1e3a8a : 0x5c3d22,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );

  // Soft ground contact shadow
  const shadowDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.5, 1.5)),
    mats.shadowDiscMat,
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  group.add(shadowDisc);

  // Torso (Expedition Jacket + Satchel strap + Brass Belt Buckle)
  const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.72, 0.32)), jacketMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.8, 0.35)), leatherMat);
  strap.position.set(0, 1.12, 0);
  strap.rotation.z = 0.42;
  bodyPivot.add(strap);

  const satchel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.28, 0.26)), leatherMat);
  satchel.position.set(-0.32, 0.84, 0.04);
  satchel.castShadow = true;
  bodyPivot.add(satchel);

  const belt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.1, 0.34)), leatherMat);
  belt.position.y = 0.78;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.11, 0.36)), mats.bronzeTrimMat);
  buckle.position.set(0, 0.78, 0);
  bodyPivot.add(buckle);

  // Whip coil on right hip
  const whipCoil = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.12, 0.032, 8, 16)), leatherMat);
  whipCoil.position.set(0.32, 0.76, 0.05);
  whipCoil.rotation.y = Math.PI / 2;
  bodyPivot.add(whipCoil);

  // Head + Adventurer Fedora Hat
  const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.42, 0.42)), skinMat);
  head.position.y = 1.72;
  head.castShadow = true;
  bodyPivot.add(head);

  const hatBrim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.48, 0.05, 16)), hatFeltMat);
  hatBrim.position.y = 1.92;
  hatBrim.castShadow = true;
  bodyPivot.add(hatBrim);

  const hatCrown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.27, 0.22, 14)), hatFeltMat);
  hatCrown.position.y = 2.04;
  hatCrown.castShadow = true;
  bodyPivot.add(hatCrown);

  const hatBand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.275, 0.28, 0.055, 14)), leatherMat);
  hatBand.position.y = 1.96;
  bodyPivot.add(hatBand);

  // Arms (Right arm carries flickering explorer torch)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.38, 1.4, 0);
  const lArmMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.62, 0.18)), jacketMat);
  lArmMesh.position.y = -0.26;
  lArmMesh.castShadow = true;
  const lHand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.15, 0.15, 0.15)), skinMat);
  lHand.position.y = -0.6;
  leftArm.add(lArmMesh, lHand);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.38, 1.4, 0);
  const rArmMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.62, 0.18)), jacketMat);
  rArmMesh.position.y = -0.26;
  rArmMesh.castShadow = true;
  const rHand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.15, 0.15, 0.15)), skinMat);
  rHand.position.y = -0.6;
  const torchStick = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.025, 0.45, 7)), mats.darkWoodMat);
  torchStick.position.set(0, -0.62, -0.18);
  torchStick.rotation.x = Math.PI * 0.42;
  const torchFlame = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.09, 0.22, 8)), mats.flameMat);
  torchFlame.position.set(0, -0.58, -0.4);
  rightArm.add(rArmMesh, rHand, torchStick, torchFlame);
  bodyPivot.add(rightArm);

  // Legs + Boots
  const buildLeg = (offsetX: number) => {
    const leg = new THREE.Group();
    leg.position.set(offsetX, 0.74, 0);
    const thigh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.5, 0.22)), pantsMat);
    thigh.position.y = -0.24;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.23, 0.26, 0.28)), leatherMat);
    boot.position.set(0, -0.6, -0.02);
    boot.castShadow = true;
    leg.add(thigh, boot);
    bodyPivot.add(leg);
    return leg;
  };
  const leftLeg = buildLeg(-0.15);
  const rightLeg = buildLeg(0.15);

  // Shield Aura Bubble (hidden unless shield active)
  const shieldAura = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(1.18, 18, 14)),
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
      const freq = Math.max(8, speed * 0.62);
      const stride = Math.sin(t * freq);

      // Shadow stays grounded beneath player
      shadowDisc.position.y = Math.max(0.03, 0.03 - yOffset);
      const shadowScale = Math.max(0.45, 1 - yOffset * 0.22);
      shadowDisc.scale.setScalar(shadowScale);

      // Flame flicker
      const flicker = 0.85 + Math.sin(t * 24) * 0.18 + Math.cos(t * 17) * 0.12;
      torchFlame.scale.set(flicker, flicker * (hasWhipBurst ? 1.45 : 1.05), flicker);

      shieldAura.visible = hasShield;
      if (hasShield) {
        shieldAura.rotation.y = t * 1.8;
      }

      if (isSliding) {
        bodyPivot.position.y = 0.42;
        bodyPivot.rotation.set(0.95, 0, laneLean * 0.25);
        leftLeg.rotation.x = -0.35;
        rightLeg.rotation.x = 0.25;
        leftArm.rotation.x = -0.8;
        rightArm.rotation.x = 0.35;
      } else if (isJumping) {
        bodyPivot.position.y = 0.08;
        bodyPivot.rotation.set(-0.14, 0, -laneLean * 0.32);
        leftLeg.rotation.x = 0.62;
        rightLeg.rotation.x = -0.45;
        leftArm.rotation.x = -0.95;
        rightArm.rotation.x = 0.72;
      } else {
        bodyPivot.position.y = Math.abs(stride) * 0.09;
        bodyPivot.rotation.set(-0.18 - (hasWhipBurst ? 0.1 : 0), 0, -laneLean * 0.38);
        leftLeg.rotation.x = stride * 0.85;
        rightLeg.rotation.x = -stride * 0.85;
        leftArm.rotation.x = -stride * 0.75;
        rightArm.rotation.x = stride * 0.45 - 0.35;
      }

      if (stumbleFlash > 0) {
        bodyPivot.rotation.z += Math.sin(t * 36) * 0.22;
      }
    },
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };
}

// ---------------------------------------------------------------------------
// Giant Carved Indiana Jones Rolling Stone Boulder (Composite Sculpted Group)
// ---------------------------------------------------------------------------
export interface TempleBoulderRig {
  group: THREE.Group;
  coreSpinGroup: THREE.Group;
  dustRing: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  radius: number;
  dispose: () => void;
}

export function createTempleBoulder3D(mats: PineTempleMaterialLibrary, radius = 2.62): TempleBoulderRig {
  const group = new THREE.Group();
  const coreSpinGroup = new THREE.Group();
  coreSpinGroup.position.y = radius;
  group.add(coreSpinGroup);

  const localGeos: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeos.push(g);
    return g;
  };

  // Sculpt displaced craggy granite sphere (never a smooth shiny ball!)
  const rockGeo = trackGeo(new THREE.IcosahedronGeometry(radius, 3));
  const pos = rockGeo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / radius;
    const ny = v.y / radius;
    const nz = v.z / radius;
    const noise =
      Math.sin(nx * 5.2 + ny * 3.1) * 0.14 +
      Math.cos(ny * 6.4 - nz * 4.7) * 0.11 +
      Math.sin(nz * 8.1 + nx * 2.9) * 0.08;
    const r = radius + noise;
    v.normalize().multiplyScalar(r);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  rockGeo.computeVertexNormals();

  const mainSphere = new THREE.Mesh(rockGeo, mats.boulderRockMat);
  mainSphere.castShadow = true;
  mainSphere.receiveShadow = true;
  coreSpinGroup.add(mainSphere);

  // Chiseled ancient temple stone ribs & moss wedges so rotation reads dramatically!
  const bandGeo = trackGeo(new THREE.TorusGeometry(radius * 0.96, 0.17, 7, 20));
  const band1 = new THREE.Mesh(bandGeo, mats.darkStoneMat);
  const band2 = new THREE.Mesh(bandGeo, mats.darkStoneMat);
  band2.rotation.y = Math.PI / 2;
  const band3 = new THREE.Mesh(bandGeo, mats.bronzeTrimMat);
  band3.rotation.x = Math.PI / 2;
  band3.scale.setScalar(0.99);
  coreSpinGroup.add(band1, band2, band3);

  // Jagged outer stone nodules so spin momentum pops
  const chunkGeo = trackGeo(new THREE.DodecahedronGeometry(0.48, 0));
  const noduleDirs: [number, number, number][] = [
    [1, 0.2, 0.2],
    [-1, -0.3, 0.1],
    [0.2, 1, -0.2],
    [-0.2, -1, 0.3],
    [0.3, 0.2, 1],
    [-0.4, -0.1, -1],
    [0.7, -0.7, 0.3],
    [-0.7, 0.65, -0.3],
  ];
  for (const [dx, dy, dz] of noduleDirs) {
    const n = new THREE.Mesh(chunkGeo, mats.mossStoneMat);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    n.position.copy(dir.multiplyScalar(radius * 0.92));
    n.rotation.set(dx * 2, dy * 2, dz * 2);
    coreSpinGroup.add(n);
  }

  // Ground dust kickup collar & contact shadow
  const dustMat = new THREE.MeshBasicMaterial({
    color: 0x9c8b6e,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const dustRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(radius * 0.65, radius * 1.18, 22)), dustMat);
  dustRing.rotation.x = -Math.PI / 2;
  dustRing.position.y = 0.08;
  group.add(dustRing);

  const shadowDisc = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(radius * 2.5, radius * 2.5)),
    mats.shadowDiscMat,
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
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
// Pop-Up Floor Spike Trap ("Trampas de pinchos que salen para arriba")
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

  // Carved recessed dry-stone pressure slab
  const slab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spanWidth, 0.14, 1.55)),
    mats.darkStoneMat,
  );
  slab.position.y = 0.05;
  slab.receiveShadow = true;
  group.add(slab);

  // Bronze warning border trim (telegraphs the trap ahead)
  const glowRing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spanWidth + 0.08, 0.05, 1.62)),
    mats.warningGlyphMat,
  );
  glowRing.position.y = 0.03;
  group.add(glowRing);

  // Iron grate holes + animated rising spike bed
  const spikeBed = new THREE.Group();
  spikeBed.position.y = -0.95; // recessed flush inside floor initially
  group.add(spikeBed);

  const cols = Math.max(3, Math.round(spanWidth * 1.6));
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.11, 1.24, 6));
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 8));

  for (let c = 0; c < cols; c++) {
    const sx = -spanWidth * 0.4 + (cols === 1 ? 0 : (c / (cols - 1)) * spanWidth * 0.8);
    for (const sz of [-0.36, 0.36]) {
      const collar = new THREE.Mesh(collarGeo, mats.bronzeTrimMat);
      collar.position.set(sx, 0.07, sz);
      const spike = new THREE.Mesh(coneGeo, mats.ironSpikeMat);
      spike.position.set(sx, 0.65, sz);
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
      spikeBed.position.y = -0.98 + clamped * 1.06;
    },
    dispose: () => {
      localGeos.forEach((g) => g.dispose());
    },
  };
}

// ---------------------------------------------------------------------------
// Overhead Spiked Log Gate (Requires Slide) & Swinging Timber Pendulum
// ---------------------------------------------------------------------------
export function createOverheadLogGate3D(
  mats: PineTempleMaterialLibrary,
  spanWidth = 7.4,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  // Dry-stone flanking piers
  const pierGeo = track(new THREE.BoxGeometry(0.95, 3.6, 1.1));
  const leftPier = new THREE.Mesh(pierGeo, mats.mossStoneMat);
  leftPier.position.set(-spanWidth * 0.5, 1.8, 0);
  leftPier.castShadow = true;
  const rightPier = new THREE.Mesh(pierGeo, mats.mossStoneMat);
  rightPier.position.set(spanWidth * 0.5, 1.8, 0);
  rightPier.castShadow = true;
  group.add(leftPier, rightPier);

  // Heavy mossy timber log suspended at slide-clearance height (bottom ~1.18m)
  const logBeam = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.52, 0.56, spanWidth + 0.8, 10)),
    mats.oldWoodMat,
  );
  logBeam.rotation.z = Math.PI / 2;
  logBeam.position.y = 1.78;
  logBeam.castShadow = true;
  group.add(logBeam);

  // Iron bands + downward spikes under the beam
  const ironBandGeo = track(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 10));
  const downSpikeGeo = track(new THREE.ConeGeometry(0.11, 0.42, 6));
  for (let bx = -2.4; bx <= 2.4; bx += 1.2) {
    const band = new THREE.Mesh(ironBandGeo, mats.bronzeTrimMat);
    band.rotation.z = Math.PI / 2;
    band.position.set(bx, 1.78, 0);
    group.add(band);

    const sp = new THREE.Mesh(downSpikeGeo, mats.ironSpikeMat);
    sp.rotation.x = Math.PI;
    sp.position.set(bx, 1.15, 0);
    group.add(sp);
  }

  // Hanging moss & vine ribbon on top of log
  const topMoss = new THREE.Mesh(track(new THREE.BoxGeometry(spanWidth * 0.86, 0.22, 0.65)), mats.pineNeedleMat);
  topMoss.position.y = 2.34;
  group.add(topMoss);

  return {
    group,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

export function createSwingingBladeLog3D(
  mats: PineTempleMaterialLibrary,
): { group: THREE.Group; pendulumPivot: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  // Tall ancient dry-stone & timber arch frame
  const postGeo = track(new THREE.BoxGeometry(0.85, 6.2, 0.9));
  const lPost = new THREE.Mesh(postGeo, mats.mossStoneMat);
  lPost.position.set(-3.9, 3.1, 0);
  const rPost = new THREE.Mesh(postGeo, mats.mossStoneMat);
  rPost.position.set(3.9, 3.1, 0);
  const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 0.75, 1.0)), mats.oldWoodMat);
  lintel.position.set(0, 6.1, 0);
  group.add(lPost, rPost, lintel);

  const pendulumPivot = new THREE.Group();
  pendulumPivot.position.set(0, 5.8, 0);
  group.add(pendulumPivot);

  const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 4.4, 8)), mats.ironSpikeMat);
  arm.position.y = -2.2;
  pendulumPivot.add(arm);

  // Heavy spiked stone-timber mace head
  const hammer = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.55, 1.85, 10)), mats.darkWoodMat);
  hammer.rotation.x = Math.PI / 2;
  hammer.position.y = -4.55;
  hammer.castShadow = true;
  pendulumPivot.add(hammer);

  const spikeGeo = track(new THREE.ConeGeometry(0.12, 0.45, 6));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(spikeGeo, mats.ironSpikeMat);
    sp.position.set(Math.cos(a) * 0.68, -4.55 + Math.sin(a) * 0.68, 0);
    sp.rotation.z = a - Math.PI / 2;
    pendulumPivot.add(sp);
  }

  return {
    group,
    pendulumPivot,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

// ---------------------------------------------------------------------------
// Wall Sconce Torch + Collectible Relics & Power-Up Orbs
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

  const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.18, 2.5, 7)), mats.oldWoodMat);
  post.position.y = 1.25;
  const bowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.18, 0.28, 8)), mats.ironSpikeMat);
  bowl.position.y = 2.58;
  const flame = new THREE.Mesh(track(new THREE.ConeGeometry(0.24, 0.58, 7)), mats.flameMat);
  flame.position.y = 2.95;

  group.add(post, bowl, flame);
  return {
    group,
    flame,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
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
    const outer = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 14)), mats.goldRelicMat);
    outer.rotation.x = Math.PI / 2;
    const inner = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.2, 0)), mats.bronzeTrimMat);
    group.add(outer, inner);
  } else if (kind === 'idol') {
    // Glowing emerald pine-cone temple idol!
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.36, 0.24, 6)), mats.goldRelicMat);
    base.position.y = -0.24;
    const gem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.42, 0)), mats.emeraldIdolMat);
    gem.position.y = 0.18;
    const halo = new THREE.Mesh(track(new THREE.TorusGeometry(0.55, 0.045, 6, 18)), mats.goldRelicMat);
    halo.position.y = 0.18;
    group.add(base, gem, halo);
  } else {
    const coreMat =
      kind === 'shield' ? mats.shieldOrbMat : kind === 'magnet' ? mats.magnetOrbMat : mats.whipOrbMat;
    const orb = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.42, 1)), coreMat);
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.62, 0.055, 6, 18)), mats.goldRelicMat);
    group.add(orb, ring);
  }

  return {
    group,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

// ---------------------------------------------------------------------------
// Realistic Articulated 3D Flying Wildlife & Cave Bats / Crystals
// ---------------------------------------------------------------------------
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

  // Sculpted eagle body, pale head crest, hooked beak & tail feathers
  const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.24, 0.72, 4, 8)), mats.eagleBodyMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.2, 8, 6)), mats.eagleHeadMat);
  head.position.set(0, 0.1, -0.58);
  group.add(head);

  const beak = new THREE.Mesh(track(new THREE.ConeGeometry(0.08, 0.24, 5)), mats.eagleBeakMat);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.04, -0.82);
  group.add(beak);

  const tail = new THREE.Mesh(track(new THREE.ConeGeometry(0.32, 0.56, 4)), mats.eagleBodyMat);
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(1.5, 1.0, 0.24);
  tail.position.set(0, 0.04, 0.68);
  group.add(tail);

  const buildWing = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.18, 0.08, -0.05);
    const inner = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.06, 0.58)), mats.eagleBodyMat);
    inner.position.set(side * 0.58, 0, 0.05);
    const outer = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.045, 0.42)), mats.eagleHeadMat);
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
      // Soaring eagles alternate majestic flaps with slow glides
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
  group.add(body);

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
  group.add(lEar, rEar, lEye, rEye);

  const wingGeo = track(new THREE.PlaneGeometry(0.88, 0.44));
  const buildBatWing = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.14, 0.05, 0);
    const membrane = new THREE.Mesh(wingGeo, mats.batBodyMat);
    membrane.rotation.x = -Math.PI / 2;
    membrane.position.set(side * 0.44, 0, 0.05);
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

  const spikes: [number, number, number, number][] = [
    [0, 0.62, 0.16, 0.05],
    [-0.24, 0.44, 0.12, -0.35],
    [0.24, 0.48, 0.13, 0.32],
    [0.08, 0.36, 0.11, -0.18],
  ];
  for (const [ox, h, r, tilt] of spikes) {
    const shard = new THREE.Mesh(track(new THREE.ConeGeometry(r, h, 5)), mats.caveCrystalMat);
    shard.position.set(ox, h * 0.45, 0);
    shard.rotation.z = tilt;
    group.add(shard);
  }

  return {
    group,
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

