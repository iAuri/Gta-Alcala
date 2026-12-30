import * as THREE from 'three';

function randSeq(seed: number) {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function makeTex(
  canvas: HTMLCanvasElement,
  repX = 1,
  repY = 1,
  isColor = true,
  wrap: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface BuildingPBRMats {
  cobbleMat: THREE.MeshStandardMaterial;
  graniteKerbMat: THREE.MeshStandardMaterial;
  concreteMat: THREE.MeshStandardMaterial;
  gravelMat: THREE.MeshStandardMaterial;
  soilMat: THREE.MeshStandardMaterial;
  pastureMat: THREE.MeshStandardMaterial;
  whitePlasterMat: THREE.MeshStandardMaterial;
  creamPlasterMat: THREE.MeshStandardMaterial;
  stoneBaseMat: THREE.MeshStandardMaterial;
  pierStoneMat: THREE.MeshStandardMaterial;
  brickMat: THREE.MeshStandardMaterial;
  terracottaMat: THREE.MeshStandardMaterial;
  terracottaRidgeMat: THREE.MeshStandardMaterial;
  darkCedarRoofMat: THREE.MeshStandardMaterial;
  woodDarkMat: THREE.MeshStandardMaterial;
  woodPostMat: THREE.MeshStandardMaterial;
  woodPlankMat: THREE.MeshStandardMaterial;
  barnRedMat: THREE.MeshStandardMaterial;
  galvSteelMat: THREE.MeshStandardMaterial;
  galvSmoothMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  darkIronMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  shutterGreenMat: THREE.MeshStandardMaterial;
  shutterBlueMat: THREE.MeshStandardMaterial;
  windowGlassMat: THREE.MeshPhysicalMaterial;
  windowInteriorMat: THREE.MeshStandardMaterial;
  chickenWireMat: THREE.MeshStandardMaterial;
  strawMat: THREE.MeshStandardMaterial;
  waterCleanMat: THREE.MeshStandardMaterial;
  waterLowMat: THREE.MeshStandardMaterial;
  mudMat: THREE.MeshStandardMaterial;
  tractorGreenMat: THREE.MeshStandardMaterial;
  tractorYellowMat: THREE.MeshStandardMaterial;
  tireRubberMat: THREE.MeshStandardMaterial;
  solarMat: THREE.MeshStandardMaterial;
  mercadonaGreenMat: THREE.MeshStandardMaterial;
  mercadonaCreamMat: THREE.MeshStandardMaterial;
  barkOliveMat: THREE.MeshStandardMaterial;
  barkOakMat: THREE.MeshStandardMaterial;
  oliveLeafMat: THREE.MeshStandardMaterial;
  oakLeafMat: THREE.MeshStandardMaterial;
  grassTuftMat: THREE.MeshStandardMaterial;
  gateLanternGlassMat: THREE.MeshStandardMaterial;
}

/** Generate seamless Andalusian Terracotta barrel tiles (teja árabe) — vertical channels match slope UV. */
function buildTerracottaMaps() {
  const S = 512;
  const r = randSeq(11407);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);
  const [rC, rm] = makeCanvas(S, S);

  a.fillStyle = '#5c2618';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#383838';
  b.fillRect(0, 0, S, S);
  rm.fillStyle = '#d4d4d4';
  rm.fillRect(0, 0, S, S);

  const cols = 16;
  const rows = 10;
  const colW = S / cols;
  const rowH = S / rows;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * colW;
      const y = row * rowH;
      const shade = r();
      const baseR = Math.round(168 + (shade - 0.5) * 44);
      const baseG = Math.round(80 + (shade - 0.5) * 28);
      const baseB = Math.round(48 + (shade - 0.5) * 20);

      // Curved barrel highlight across X
      const g = a.createLinearGradient(x, 0, x + colW, 0);
      g.addColorStop(0.0, `rgb(${Math.max(0, baseR - 46)},${Math.max(0, baseG - 28)},${Math.max(0, baseB - 20)})`);
      g.addColorStop(0.28, `rgb(${baseR},${baseG},${baseB})`);
      g.addColorStop(0.55, `rgb(${Math.min(255, baseR + 28)},${Math.min(255, baseG + 18)},${Math.min(255, baseB + 12)})`);
      g.addColorStop(0.86, `rgb(${Math.max(0, baseR - 18)},${Math.max(0, baseG - 12)},${Math.max(0, baseB - 10)})`);
      g.addColorStop(1.0, `rgb(${Math.max(0, baseR - 58)},${Math.max(0, baseG - 36)},${Math.max(0, baseB - 26)})`);
      a.fillStyle = g;
      a.fillRect(x, y, colW, rowH + 1);

      // Overlapping bottom lap shadow per tile course
      const lg = a.createLinearGradient(0, y + rowH - 12, 0, y + rowH);
      lg.addColorStop(0, 'rgba(28,10,6,0)');
      lg.addColorStop(1, 'rgba(24,8,4,0.58)');
      a.fillStyle = lg;
      a.fillRect(x, y + rowH - 12, colW, 12);

      // Subtle weathered lichen/moss patch on random tiles
      if (r() < 0.22) {
        a.fillStyle = `rgba(92, 98, 52, ${0.14 + r() * 0.16})`;
        a.beginPath();
        a.ellipse(x + r() * colW, y + rowH * (0.4 + r() * 0.5), 5 + r() * 7, 4 + r() * 8, 0, 0, Math.PI * 2);
        a.fill();
      }

      // Bump ridge profile
      const bg = b.createLinearGradient(x, 0, x + colW, 0);
      bg.addColorStop(0.0, '#181818');
      bg.addColorStop(0.5, '#f2f2f2');
      bg.addColorStop(1.0, '#141414');
      b.fillStyle = bg;
      b.fillRect(x, y, colW, rowH - 2);
      b.fillStyle = '#0c0c0c';
      b.fillRect(x, y + rowH - 3, colW, 3);

      // Slight roughness variation per clay tile
      const rv = Math.round(170 + r() * 58);
      rm.fillStyle = `rgb(${rv},${rv},${rv})`;
      rm.fillRect(x, y, colW, rowH);
    }
  }

  return {
    map: makeTex(aC, 2, 1.4, true),
    bumpMap: makeTex(bC, 2, 1.4, false),
    roughnessMap: makeTex(rC, 2, 1.4, false),
  };
}

/** Generate dressed limestone Ashlar masonry (sillar) maps. */
function buildStoneAshlarMaps() {
  const S = 512;
  const r = randSeq(22319);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);
  const [rC, rm] = makeCanvas(S, S);

  // Warm lime mortar base
  a.fillStyle = '#c4baa8';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#383838';
  b.fillRect(0, 0, S, S);
  rm.fillStyle = '#ededed';
  rm.fillRect(0, 0, S, S);

  const rows = 8;
  const rowH = S / rows;
  for (let row = 0; row < rows; row++) {
    let x = -((row % 2) * 38);
    const y = row * rowH;
    while (x < S) {
      const bw = 64 + Math.floor(r() * 58);
      const tone = 132 + Math.floor(r() * 52);
      const warm = Math.floor(r() * 20);
      a.fillStyle = `rgb(${tone + warm}, ${tone + Math.floor(warm * 0.55)}, ${tone - 12})`;
      a.fillRect(x + 3, y + 3, bw - 6, rowH - 6);

      // Subtle bevel highlight & lower shadow
      a.fillStyle = 'rgba(255,248,236,0.18)';
      a.fillRect(x + 3, y + 3, bw - 6, 4);
      a.fillStyle = 'rgba(38,30,22,0.2)';
      a.fillRect(x + 3, y + rowH - 7, bw - 6, 4);

      b.fillStyle = `rgb(${165 + Math.floor(r() * 60)},${165 + Math.floor(r() * 60)},${165 + Math.floor(r() * 60)})`;
      b.fillRect(x + 4, y + 4, bw - 8, rowH - 8);

      // Speckled stone pores
      for (let p = 0; p < 34; p++) {
        const px = x + 4 + r() * (bw - 8);
        const py = y + 4 + r() * (rowH - 8);
        a.fillStyle = r() > 0.5 ? 'rgba(85,74,60,0.18)' : 'rgba(250,242,226,0.16)';
        a.fillRect(px, py, 2 + r() * 4, 2 + r() * 3);
        rm.fillStyle = r() > 0.5 ? 'rgba(195,195,195,0.4)' : 'rgba(242,242,242,0.4)';
        rm.fillRect(px, py, 4, 4);
      }

      x += bw;
    }
  }

  return {
    map: makeTex(aC, 1.8, 1.1, true),
    bumpMap: makeTex(bC, 1.8, 1.1, false),
    roughnessMap: makeTex(rC, 1.8, 1.1, false),
  };
}

/** Generate weathered Andalusian limewash stucco (cal) maps. */
function buildLimeStuccoMaps(hexBase: string, seed: number) {
  const S = 512;
  const r = randSeq(seed);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);
  const [rC, rm] = makeCanvas(S, S);

  a.fillStyle = hexBase;
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, S, S);
  rm.fillStyle = '#dcdcdc';
  rm.fillRect(0, 0, S, S);

  // Hand-troweled lime clouds
  for (let i = 0; i < 420; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 12 + r() * 46;
    const bright = r() > 0.45;
    a.fillStyle = bright ? 'rgba(255,252,244,0.065)' : 'rgba(130,115,96,0.065)';
    a.beginPath();
    a.arc(x, y, rad, 0, Math.PI * 2);
    a.fill();
    b.fillStyle = bright ? 'rgba(190,190,190,0.18)' : 'rgba(80,80,80,0.18)';
    b.beginPath();
    b.arc(x, y, rad * 0.7, 0, Math.PI * 2);
    b.fill();
    rm.fillStyle = bright ? 'rgba(240,240,240,0.2)' : 'rgba(188,188,188,0.2)';
    rm.beginPath();
    rm.arc(x, y, rad, 0, Math.PI * 2);
    rm.fill();
  }

  // Fine mineral plaster grain
  for (let i = 0; i < 3200; i++) {
    const x = r() * S;
    const y = r() * S;
    a.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(90,78,64,0.06)';
    a.fillRect(x, y, 2, 2);
  }

  // Subtle dusty bottom edge weathering
  const wg = a.createLinearGradient(0, S * 0.72, 0, S);
  wg.addColorStop(0, 'rgba(128,108,82,0)');
  wg.addColorStop(1, 'rgba(110,92,68,0.22)');
  a.fillStyle = wg;
  a.fillRect(0, S * 0.72, S, S * 0.28);

  return {
    map: makeTex(aC, 1, 1, true),
    bumpMap: makeTex(bC, 1, 1, false),
    roughnessMap: makeTex(rC, 1, 1, false),
  };
}

/** Generate aged weathered timber plank siding maps. */
function buildWoodPlankMaps(baseHex: string, darkHex: string, seed: number) {
  const S = 512;
  const r = randSeq(seed);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);

  a.fillStyle = baseHex;
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#909090';
  b.fillRect(0, 0, S, S);

  const planks = 8;
  const pw = S / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * pw;
    a.fillStyle = r() > 0.5 ? 'rgba(255,235,205,0.06)' : 'rgba(20,12,6,0.08)';
    a.fillRect(0, y, S, pw);

    // Fine wood grain fibers
    for (let g = 0; g < 36; g++) {
      const gy = y + r() * pw;
      a.strokeStyle = r() > 0.45 ? 'rgba(42,26,14,0.16)' : 'rgba(220,185,140,0.08)';
      a.lineWidth = 1 + r() * 1.4;
      a.beginPath();
      a.moveTo(0, gy);
      a.bezierCurveTo(S * 0.3, gy + (r() - 0.5) * 6, S * 0.7, gy + (r() - 0.5) * 6, S, gy);
      a.stroke();

      b.strokeStyle = r() > 0.5 ? 'rgba(175,175,175,0.22)' : 'rgba(72,72,72,0.22)';
      b.lineWidth = 1.5;
      b.beginPath();
      b.moveTo(0, gy);
      b.lineTo(S, gy);
      b.stroke();
    }

    // Dark plank seam groove
    a.fillStyle = darkHex;
    a.fillRect(0, y, S, 3.5);
    b.fillStyle = '#1a1a1a';
    b.fillRect(0, y, S, 4);

    // Subtle knots & iron nail heads
    if (r() < 0.55) {
      a.fillStyle = 'rgba(38,20,10,0.38)';
      a.beginPath();
      a.ellipse(40 + r() * (S - 80), y + pw * (0.3 + r() * 0.4), 7 + r() * 6, 3 + r() * 3, 0, 0, Math.PI * 2);
      a.fill();
    }
    for (const nx of [18, S - 18]) {
      a.fillStyle = 'rgba(24,24,28,0.65)';
      a.beginPath();
      a.arc(nx, y + pw * 0.5, 2.5, 0, Math.PI * 2);
      a.fill();
    }
  }

  return {
    map: makeTex(aC, 1, 1, true),
    bumpMap: makeTex(bC, 1, 1, false),
  };
}

/** Generate seamless rich Andalusian pasture meadow (dehesa) PBR maps. */
function buildPastureMaps() {
  const S = 512;
  const r = randSeq(6123);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);

  a.fillStyle = '#5c7836';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#787878';
  b.fillRect(0, 0, S, S);

  // Soft natural dry/lush meadow patches
  for (let i = 0; i < 95; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 18 + r() * 56;
    const dry = r() < 0.34;
    const g = a.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, dry ? 'rgba(138,132,68,0.32)' : 'rgba(72,102,38,0.34)');
    g.addColorStop(1, 'rgba(92,120,54,0)');
    a.fillStyle = g;
    a.beginPath();
    a.arc(x, y, rad, 0, Math.PI * 2);
    a.fill();
  }

  // Dense organic grass blade strokes
  for (let i = 0; i < 6500; i++) {
    const x = r() * S;
    const y = r() * S;
    const len = 3 + r() * 7;
    const ang = (r() - 0.5) * 1.4;
    const t = r();
    a.strokeStyle =
      t < 0.35
        ? '#456125'
        : t < 0.72
          ? '#6f8f42'
          : t < 0.9
            ? '#8ca04f'
            : '#b5a25b';
    a.lineWidth = 1.1;
    a.beginPath();
    a.moveTo(x, y);
    a.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
    a.stroke();

    b.strokeStyle = t > 0.5 ? 'rgba(205,205,205,0.35)' : 'rgba(55,55,55,0.35)';
    b.beginPath();
    b.moveTo(x, y);
    b.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
    b.stroke();
  }

  return {
    map: makeTex(aC, 4, 3, true),
    bumpMap: makeTex(bC, 4, 3, false),
  };
}

/** Generate warm compacted ochre Andalusian albero gravel road maps. */
function buildAlberoGravelMaps() {
  const S = 512;
  const r = randSeq(5521);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);

  a.fillStyle = '#c2a67a';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#7e7e7e';
  b.fillRect(0, 0, S, S);

  // Wheel-rut track tone bands
  for (const ry of [S * 0.28, S * 0.72]) {
    const g = a.createLinearGradient(0, ry - 48, 0, ry + 48);
    g.addColorStop(0, 'rgba(128,100,66,0)');
    g.addColorStop(0.5, 'rgba(130,104,70,0.28)');
    g.addColorStop(1, 'rgba(128,100,66,0)');
    a.fillStyle = g;
    a.fillRect(0, ry - 48, S, 96);
  }

  // Natural limestone grit & rounded pebbles
  for (let i = 0; i < 4200; i++) {
    const x = r() * S;
    const y = r() * S;
    const sz = 1 + r() * 4.2;
    const v = 148 + Math.floor(r() * 64);
    a.fillStyle = `rgb(${v + 16},${v - 2},${v - 34})`;
    a.beginPath();
    a.ellipse(x, y, sz, sz * (0.65 + r() * 0.5), r() * Math.PI, 0, Math.PI * 2);
    a.fill();

    const bv = Math.round(90 + r() * 140);
    b.fillStyle = `rgb(${bv},${bv},${bv})`;
    b.beginPath();
    b.arc(x, y, sz * 0.85, 0, Math.PI * 2);
    b.fill();
  }

  return {
    map: makeTex(aC, 3, 2, true),
    bumpMap: makeTex(bC, 3, 2, false),
  };
}

/** Generate rich pen earth mixed with trampled golden straw & pebbles. */
function buildPenSoilMaps() {
  const S = 512;
  const r = randSeq(7741);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);

  a.fillStyle = '#6b4f36';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#757575';
  b.fillRect(0, 0, S, S);

  for (let i = 0; i < 80; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 16 + r() * 48;
    const g = a.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, r() > 0.5 ? 'rgba(80,56,36,0.34)' : 'rgba(132,102,68,0.28)');
    g.addColorStop(1, 'rgba(107,79,54,0)');
    a.fillStyle = g;
    a.beginPath();
    a.arc(x, y, rad, 0, Math.PI * 2);
    a.fill();
  }

  for (let i = 0; i < 4200; i++) {
    const x = r() * S;
    const y = r() * S;
    const sz = 1.2 + r() * 3.8;
    const v = 78 + Math.floor(r() * 54);
    a.fillStyle = `rgb(${v + 24},${v + 5},${v - 18})`;
    a.fillRect(x, y, sz, sz);
    const bv = Math.round(70 + r() * 140);
    b.fillStyle = `rgb(${bv},${bv},${bv})`;
    b.fillRect(x, y, sz, sz);
  }

  // Scattered golden straw wisps trampled into earth
  for (let i = 0; i < 520; i++) {
    const x = r() * S;
    const y = r() * S;
    const len = 5 + r() * 15;
    const ang = r() * Math.PI * 2;
    a.strokeStyle = r() > 0.4 ? 'rgba(202,164,78,0.42)' : 'rgba(156,120,52,0.36)';
    a.lineWidth = 1.2;
    a.beginPath();
    a.moveTo(x, y);
    a.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    a.stroke();
  }

  return {
    map: makeTex(aC, 3, 2, true),
    bumpMap: makeTex(bC, 3, 2, false),
  };
}

/** Generate rustic Andalusian cobblestone maps. */
function buildCobbleMaps() {
  const S = 512;
  const r = randSeq(9182);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);

  a.fillStyle = '#5c554c';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#262626';
  b.fillRect(0, 0, S, S);

  const rows = 12;
  const cols = 10;
  const rh = S / rows;
  const cw = S / cols;
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off;
      const y = row * rh;
      const v = 126 + Math.floor(r() * 48);
      a.fillStyle = `rgb(${v + 10},${v + 3},${v - 8})`;
      a.beginPath();
      a.roundRect(x + 2.5, y + 2.5, cw - 5, rh - 5, 5);
      a.fill();
      a.fillStyle = 'rgba(255,250,240,0.12)';
      a.fillRect(x + 5, y + 4, cw - 10, 4);

      const bv = 175 + Math.floor(r() * 55);
      b.fillStyle = `rgb(${bv},${bv},${bv})`;
      b.beginPath();
      b.roundRect(x + 3, y + 3, cw - 6, rh - 6, 5);
      b.fill();
    }
  }

  return {
    map: makeTex(aC, 3, 18, true),
    bumpMap: makeTex(bC, 3, 18, false),
  };
}

/** Generate galvanized corrugated steel sheets (ribs run vertically along slope UV). */
function buildCorrugatedMaps() {
  const S = 256;
  const r = randSeq(8812);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);

  const ribs = 16;
  for (let x = 0; x < S; x++) {
    const wave = Math.sin((x / S) * ribs * Math.PI * 2);
    const av = Math.round(172 + wave * 34);
    const bv = Math.round(128 + wave * 110);
    a.fillStyle = `rgb(${av - 4},${av + 2},${av + 9})`;
    a.fillRect(x, 0, 1, S);
    b.fillStyle = `rgb(${bv},${bv},${bv})`;
    b.fillRect(x, 0, 1, S);
  }
  for (let i = 0; i < 400; i++) {
    a.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(60,72,86,0.08)';
    a.fillRect(r() * S, r() * S, 2, 10 + r() * 20);
  }

  return {
    map: makeTex(aC, 2, 1.5, true),
    bumpMap: makeTex(bC, 2, 1.5, false),
  };
}

/** Generate rustic terracotta/brick chimney masonry maps. */
function buildBrickMaps() {
  const S = 256;
  const r = randSeq(3031);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);

  a.fillStyle = '#c8bfb0';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#303030';
  b.fillRect(0, 0, S, S);

  const rows = 10;
  const cols = 4;
  const rh = S / rows;
  const cw = S / cols;
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off;
      const y = row * rh;
      const vr = 148 + Math.floor(r() * 44);
      const vg = 68 + Math.floor(r() * 26);
      const vb = 48 + Math.floor(r() * 18);
      a.fillStyle = `rgb(${vr},${vg},${vb})`;
      a.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      b.fillStyle = '#d4d4d4';
      b.fillRect(x + 2.5, y + 2.5, cw - 5, rh - 5);
    }
  }

  return {
    map: makeTex(aC, 1, 1, true),
    bumpMap: makeTex(bC, 1, 1, false),
  };
}

/** Generate gnarled Mediterranean Olive/Oak bark maps (horizontal streaks in canvas align VERTICALLY along TubeGeometry U axis!). */
function buildBarkMaps(baseHex: string, seed: number) {
  const S = 256;
  const r = randSeq(seed);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);

  a.fillStyle = baseHex;
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#707070';
  b.fillRect(0, 0, S, S);

  // Draw fissures along X (U axis = along TubeGeometry curve length = vertical trunk!)
  for (let i = 0; i < 90; i++) {
    const y = r() * S;
    const w = 2 + r() * 5.5;
    a.strokeStyle = r() > 0.45 ? 'rgba(22,16,10,0.5)' : 'rgba(165,152,130,0.22)';
    a.lineWidth = w;
    a.beginPath();
    a.moveTo(0, y);
    a.bezierCurveTo(S * 0.35, y + (r() - 0.5) * 16, S * 0.7, y + (r() - 0.5) * 16, S, y + (r() - 0.5) * 10);
    a.stroke();

    b.strokeStyle = r() > 0.5 ? '#181818' : '#e0e0e0';
    b.lineWidth = w;
    b.beginPath();
    b.moveTo(0, y);
    b.bezierCurveTo(S * 0.35, y + (r() - 0.5) * 16, S * 0.7, y + (r() - 0.5) * 16, S, y + (r() - 0.5) * 10);
    b.stroke();
  }

  return {
    map: makeTex(aC, 2, 1, true),
    bumpMap: makeTex(bC, 2, 1, false),
  };
}

/** Generate high-detail botanical alpha-cutout leaf-cluster sprite texture for REAL Olive & Oak trees! */
function buildLeafClusterTexture(isOlive: boolean, seed: number) {
  const S = 256;
  const r = randSeq(seed);
  const [c, ctx] = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);

  // Subtle branching twig core inside sprig
  ctx.strokeStyle = isOlive ? '#4e473c' : '#3d2d1e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(S * 0.5, S * 0.88);
  ctx.quadraticCurveTo(S * 0.48, S * 0.5, S * 0.5, S * 0.2);
  ctx.stroke();
  for (let b = 0; b < 5; b++) {
    const sy = S * (0.3 + b * 0.11);
    const dir = b % 2 === 0 ? -1 : 1;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(S * 0.5, sy);
    ctx.lineTo(S * (0.5 + dir * (0.2 + r() * 0.18)), sy - 22 - r() * 18);
    ctx.stroke();
  }

  const count = isOlive ? 115 : 135;
  for (let i = 0; i < count; i++) {
    const ang = r() * Math.PI * 2;
    const dist = Math.pow(r(), 0.6) * S * 0.4;
    const px = S * 0.5 + Math.cos(ang) * dist;
    const py = S * 0.48 + Math.sin(ang) * dist * 0.88;
    const leafLen = isOlive ? 16 + r() * 14 : 13 + r() * 11;
    const leafWid = isOlive ? 4.5 + r() * 3.5 : 7 + r() * 5.5;
    const rot = ang + (r() - 0.5) * 1.1;

    const shade = r();
    if (isOlive) {
      // Silvery-sage Andalusian Olea europaea leaves!
      ctx.fillStyle =
        shade < 0.28
          ? '#4e633a'
          : shade < 0.62
            ? '#6c8252'
            : shade < 0.88
              ? '#8ba176'
              : '#a7b992';
    } else {
      // Deep warm Mediterranean Holm Oak (Encina) leaves!
      ctx.fillStyle =
        shade < 0.3
          ? '#2a421e'
          : shade < 0.66
            ? '#3f5f2b'
            : shade < 0.9
              ? '#567838'
              : '#6f8f45';
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, leafLen, leafWid, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return makeTex(c, 1, 1, true, THREE.ClampToEdgeWrapping);
}

/** Generate hexagonal chicken-wire mesh alpha texture for Gallinero run! */
function buildWireMeshTexture() {
  const S = 128;
  const [c, ctx] = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(195,205,215,0.88)';
  ctx.lineWidth = 2.4;
  const step = 16;
  for (let y = -step; y < S + step; y += step) {
    for (let x = -step; x < S + step; x += step) {
      const ox = (Math.floor(y / step) % 2) * (step * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + ox, y);
      ctx.lineTo(x + ox + step * 0.5, y + step * 0.5);
      ctx.lineTo(x + ox, y + step);
      ctx.lineTo(x + ox - step * 0.5, y + step * 0.5);
      ctx.closePath();
      ctx.stroke();
    }
  }
  return makeTex(c, 3, 1.2, true);
}

/** Generate wild dry/green Andalusian grass tuft sprite texture. */
function buildGrassTuftTexture() {
  const S = 128;
  const r = randSeq(7701);
  const [c, ctx] = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);
  for (let i = 0; i < 24; i++) {
    const bx = S * (0.2 + r() * 0.6);
    const tipX = bx + (r() - 0.5) * 64;
    const tipY = 12 + r() * 54;
    ctx.strokeStyle = r() < 0.35 ? '#8e8a45' : r() < 0.72 ? '#5d7c33' : '#435d22';
    ctx.lineWidth = 3.2 + r() * 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, S);
    ctx.quadraticCurveTo(bx + (tipX - bx) * 0.35, S * 0.55, tipX, tipY);
    ctx.stroke();
  }
  return makeTex(c, 1, 1, true, THREE.ClampToEdgeWrapping);
}

export function createBuildingPBRMaterials(): BuildingPBRMats {
  const terra = buildTerracottaMaps();
  const stone = buildStoneAshlarMaps();
  const whiteStucco = buildLimeStuccoMaps('#f3eee3', 1001);
  const creamStucco = buildLimeStuccoMaps('#e6d9be', 1002);
  const timber = buildWoodPlankMaps('#865a34', '#382110', 2001);
  const barnRed = buildWoodPlankMaps('#8e2922', '#4a120e', 2002);
  const cedarRoof = buildWoodPlankMaps('#523a27', '#26190f', 2003);
  const pasture = buildPastureMaps();
  const gravel = buildAlberoGravelMaps();
  const soil = buildPenSoilMaps();
  const cobble = buildCobbleMaps();
  const corrg = buildCorrugatedMaps();
  const brick = buildBrickMaps();
  const barkOlive = buildBarkMaps('#6f6454', 4101);
  const barkOak = buildBarkMaps('#4d3b2b', 4102);
  const oliveLeaf = buildLeafClusterTexture(true, 5101);
  const oakLeaf = buildLeafClusterTexture(false, 5102);
  const wireTex = buildWireMeshTexture();
  const tuftTex = buildGrassTuftTexture();

  const [strawC, strawCtx] = makeCanvas(256, 256);
  const sr = randSeq(3319);
  strawCtx.fillStyle = '#cf9f44';
  strawCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    strawCtx.strokeStyle = sr() > 0.45 ? '#e8c86d' : '#a97b25';
    strawCtx.lineWidth = 1.6;
    const x = sr() * 256;
    const y = sr() * 256;
    strawCtx.beginPath();
    strawCtx.moveTo(x, y);
    strawCtx.lineTo(x + (sr() - 0.5) * 34, y + (sr() - 0.5) * 18);
    strawCtx.stroke();
  }
  const strawTex = makeTex(strawC, 2, 2, true);

  return {
    cobbleMat: new THREE.MeshStandardMaterial({ map: cobble.map, bumpMap: cobble.bumpMap, bumpScale: 0.06, roughness: 0.86, metalness: 0.04 }),
    graniteKerbMat: new THREE.MeshStandardMaterial({ color: 0xb7afa0, map: stone.map, bumpMap: stone.bumpMap, bumpScale: 0.04, roughness: 0.84 }),
    concreteMat: new THREE.MeshStandardMaterial({ color: 0xc2bcb0, bumpMap: whiteStucco.bumpMap, bumpScale: 0.03, roughness: 0.9 }),
    gravelMat: new THREE.MeshStandardMaterial({ map: gravel.map, bumpMap: gravel.bumpMap, bumpScale: 0.06, roughness: 0.95 }),
    soilMat: new THREE.MeshStandardMaterial({ map: soil.map, bumpMap: soil.bumpMap, bumpScale: 0.07, roughness: 0.96 }),
    pastureMat: new THREE.MeshStandardMaterial({ map: pasture.map, bumpMap: pasture.bumpMap, bumpScale: 0.05, roughness: 0.94 }),
    whitePlasterMat: new THREE.MeshStandardMaterial({
      map: whiteStucco.map,
      bumpMap: whiteStucco.bumpMap,
      bumpScale: 0.045,
      roughnessMap: whiteStucco.roughnessMap,
      roughness: 0.9,
    }),
    creamPlasterMat: new THREE.MeshStandardMaterial({
      map: creamStucco.map,
      bumpMap: creamStucco.bumpMap,
      bumpScale: 0.045,
      roughnessMap: creamStucco.roughnessMap,
      roughness: 0.88,
    }),
    stoneBaseMat: new THREE.MeshStandardMaterial({
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.075,
      roughnessMap: stone.roughnessMap,
      roughness: 0.92,
    }),
    pierStoneMat: new THREE.MeshStandardMaterial({
      map: (() => {
        const t = stone.map.clone();
        t.repeat.set(0.55, 1.35);
        t.needsUpdate = true;
        return t;
      })(),
      bumpMap: (() => {
        const t = stone.bumpMap.clone();
        t.repeat.set(0.55, 1.35);
        t.needsUpdate = true;
        return t;
      })(),
      bumpScale: 0.075,
      roughness: 0.9,
    }),
    brickMat: new THREE.MeshStandardMaterial({
      map: brick.map,
      bumpMap: brick.bumpMap,
      bumpScale: 0.06,
      roughness: 0.88,
    }),
    terracottaMat: new THREE.MeshStandardMaterial({
      map: terra.map,
      bumpMap: terra.bumpMap,
      bumpScale: 0.14,
      roughnessMap: terra.roughnessMap,
      roughness: 0.82,
    }),
    terracottaRidgeMat: new THREE.MeshStandardMaterial({
      color: 0xa84f32,
      bumpMap: whiteStucco.bumpMap,
      bumpScale: 0.03,
      roughness: 0.78,
    }),
    darkCedarRoofMat: new THREE.MeshStandardMaterial({
      map: cedarRoof.map,
      bumpMap: cedarRoof.bumpMap,
      bumpScale: 0.08,
      roughness: 0.86,
    }),
    woodDarkMat: new THREE.MeshStandardMaterial({ color: 0x4f3520, bumpMap: timber.bumpMap, bumpScale: 0.04, roughness: 0.88 }),
    woodPostMat: new THREE.MeshStandardMaterial({ color: 0x7c5330, bumpMap: timber.bumpMap, bumpScale: 0.04, roughness: 0.86 }),
    woodPlankMat: new THREE.MeshStandardMaterial({ map: timber.map, bumpMap: timber.bumpMap, bumpScale: 0.055, roughness: 0.85 }),
    barnRedMat: new THREE.MeshStandardMaterial({ map: barnRed.map, bumpMap: barnRed.bumpMap, bumpScale: 0.05, roughness: 0.72 }),
    galvSteelMat: new THREE.MeshStandardMaterial({ map: corrg.map, bumpMap: corrg.bumpMap, bumpScale: 0.09, color: 0xc8d2dc, metalness: 0.72, roughness: 0.34 }),
    galvSmoothMat: new THREE.MeshStandardMaterial({ color: 0xbcc7d1, metalness: 0.74, roughness: 0.32 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.18 }),
    darkIronMat: new THREE.MeshStandardMaterial({ color: 0x22252a, metalness: 0.65, roughness: 0.42 }),
    brassMat: new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.82, roughness: 0.28 }),
    shutterGreenMat: new THREE.MeshStandardMaterial({ color: 0x2f5a3f, roughness: 0.72 }),
    shutterBlueMat: new THREE.MeshStandardMaterial({ color: 0x3b6782, roughness: 0.72 }),
    windowGlassMat: new THREE.MeshPhysicalMaterial({
      color: 0x3d647c,
      roughness: 0.07,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.95,
    }),
    windowInteriorMat: new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.95 }),
    chickenWireMat: new THREE.MeshStandardMaterial({
      map: wireTex,
      alphaTest: 0.35,
      transparent: true,
      side: THREE.DoubleSide,
      metalness: 0.6,
      roughness: 0.42,
    }),
    strawMat: new THREE.MeshStandardMaterial({ map: strawTex, bumpMap: strawTex, bumpScale: 0.06, roughness: 0.94 }),
    waterCleanMat: new THREE.MeshStandardMaterial({ color: 0x2b8db8, roughness: 0.12, metalness: 0.15 }),
    waterLowMat: new THREE.MeshStandardMaterial({ color: 0x6f7f6d, roughness: 0.36 }),
    mudMat: new THREE.MeshStandardMaterial({ color: 0x47311f, roughness: 0.58, metalness: 0.05 }),
    tractorGreenMat: new THREE.MeshStandardMaterial({ color: 0x1b6b30, metalness: 0.38, roughness: 0.32 }),
    tractorYellowMat: new THREE.MeshStandardMaterial({ color: 0xe6b422, metalness: 0.25, roughness: 0.36 }),
    tireRubberMat: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.88 }),
    solarMat: new THREE.MeshStandardMaterial({ color: 0x162b47, metalness: 0.7, roughness: 0.2 }),
    mercadonaGreenMat: new THREE.MeshStandardMaterial({ color: 0x0f6b36, roughness: 0.44, metalness: 0.12 }),
    mercadonaCreamMat: new THREE.MeshStandardMaterial({ color: 0xf7f4ea, roughness: 0.72 }),
    barkOliveMat: new THREE.MeshStandardMaterial({ map: barkOlive.map, bumpMap: barkOlive.bumpMap, bumpScale: 0.09, roughness: 0.94 }),
    barkOakMat: new THREE.MeshStandardMaterial({ map: barkOak.map, bumpMap: barkOak.bumpMap, bumpScale: 0.09, roughness: 0.94 }),
    oliveLeafMat: new THREE.MeshStandardMaterial({
      map: oliveLeaf,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.78,
    }),
    oakLeafMat: new THREE.MeshStandardMaterial({
      map: oakLeaf,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.82,
    }),
    grassTuftMat: new THREE.MeshStandardMaterial({
      map: tuftTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.92,
    }),
    gateLanternGlassMat: new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: new THREE.Color(0xffbd59),
      emissiveIntensity: 0,
      roughness: 0.2,
    }),
  };
}

function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h * 0.5, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Add staggered dressed-stone corner quoins (sillares) anchoring masonry corners. */
export function addCornerQuoins(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  cx: number,
  baseY: number,
  cz: number,
  mat: THREE.Material,
  castShadow: boolean,
) {
  const courses = Math.max(3, Math.floor(h / 0.48));
  const ch = h / courses;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let i = 0; i < courses; i++) {
        const longX = i % 2 === 0;
        const qw = longX ? 0.36 : 0.22;
        const qd = longX ? 0.22 : 0.36;
        box(
          parent,
          qw,
          ch - 0.03,
          qd,
          cx + sx * (w * 0.5 - qw * 0.45),
          baseY + i * ch,
          cz + sz * (d * 0.5 - qd * 0.45),
          mat,
          castShadow,
        );
      }
    }
  }
}

/** Add detailed framed window with stone sill, mullions, glass, optional wrought-iron grille & open shutters! */
export function addDetailedWindow(
  parent: THREE.Object3D,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  mats: BuildingPBRMats,
  opts?: {
    shutterMat?: THREE.Material;
    ironBars?: boolean;
    castShadow?: boolean;
  },
) {
  const wg = new THREE.Group();
  wg.position.set(x, y, z);
  wg.rotation.y = rotY;
  const cs = Boolean(opts?.castShadow);

  // Dark interior depth + reflective glass pane
  box(wg, w - 0.08, h - 0.08, 0.06, 0, -h * 0.5 + 0.04, 0.0, mats.windowInteriorMat, false);
  box(wg, w - 0.1, h - 0.1, 0.03, 0, -h * 0.5 + 0.05, 0.04, mats.windowGlassMat, false);

  // Projecting limestone sill & lintel
  box(wg, w + 0.22, 0.09, 0.18, 0, -h * 0.5 - 0.06, 0.06, mats.graniteKerbMat, cs);
  box(wg, w + 0.16, 0.1, 0.12, 0, h * 0.5 - 0.02, 0.04, mats.graniteKerbMat, cs);

  // Outer timber frame (4 sides)
  const ft = 0.075;
  box(wg, w, ft, 0.1, 0, h * 0.5 - ft, 0.05, mats.woodDarkMat, false);
  box(wg, w, ft, 0.1, 0, -h * 0.5, 0.05, mats.woodDarkMat, false);
  box(wg, ft, h, 0.1, -w * 0.5 + ft * 0.5, -h * 0.5, 0.05, mats.woodDarkMat, false);
  box(wg, ft, h, 0.1, w * 0.5 - ft * 0.5, -h * 0.5, 0.05, mats.woodDarkMat, false);

  // Cross mullions
  box(wg, 0.04, h - ft * 1.5, 0.06, 0, -h * 0.5 + ft * 0.75, 0.06, mats.woodDarkMat, false);
  box(wg, w - ft * 1.5, 0.04, 0.06, 0, -0.02, 0.06, mats.woodDarkMat, false);

  // Andalusian wrought-iron security grille (reja)
  if (opts?.ironBars) {
    const barCount = Math.max(3, Math.round(w / 0.26));
    for (let i = 0; i < barCount; i++) {
      const bx = -w * 0.36 + (w * 0.72 * i) / Math.max(1, barCount - 1);
      box(wg, 0.025, h + 0.04, 0.025, bx, -h * 0.5 - 0.02, 0.12, mats.darkIronMat, false);
    }
    for (const ry of [-h * 0.3, h * 0.3]) {
      box(wg, w + 0.04, 0.028, 0.028, 0, ry, 0.12, mats.darkIronMat, false);
    }
  }

  // Open flanking wooden louvered shutters
  if (opts?.shutterMat) {
    const sw = w * 0.44;
    for (const side of [-1, 1]) {
      const sx = side * (w * 0.5 + sw * 0.5 + 0.02);
      box(wg, sw, h - 0.02, 0.045, sx, -h * 0.5 + 0.01, 0.06, opts.shutterMat, cs);
      // Louver slats
      const slats = 4;
      for (let s = 0; s < slats; s++) {
        box(wg, sw - 0.08, 0.04, 0.02, sx, -h * 0.36 + s * (h * 0.24), 0.085, mats.woodDarkMat, false);
      }
    }
  }

  parent.add(wg);
}

/** Add detailed timber barn/shed door with stone jambs, cross-bracing, iron strap hinges & ring latch. */
export function addDetailedDoor(
  parent: THREE.Object3D,
  w: number,
  h: number,
  x: number,
  baseY: number,
  z: number,
  rotY: number,
  mats: BuildingPBRMats,
  opts?: { double?: boolean; openPortal?: boolean; leafMat?: THREE.Material; castShadow?: boolean },
) {
  const dg = new THREE.Group();
  dg.position.set(x, baseY, z);
  dg.rotation.y = rotY;
  const leafMat = opts?.leafMat ?? mats.barnRedMat;
  const cs = Boolean(opts?.castShadow);

  // Carved stone/timber surround frame + lintel
  box(dg, 0.16, h + 0.08, 0.18, -w * 0.5 - 0.06, 0, 0.04, mats.graniteKerbMat, cs);
  box(dg, 0.16, h + 0.08, 0.18, w * 0.5 + 0.06, 0, 0.04, mats.graniteKerbMat, cs);
  box(dg, w + 0.44, 0.2, 0.22, 0, h, 0.06, mats.graniteKerbMat, cs);

  // Recessed dark interior behind seam
  box(dg, w, h, 0.06, 0, 0, -0.02, mats.windowInteriorMat, false);

  if (opts?.openPortal) {
    // Open shadowed livestock shelter entrance (timber header beam + threshold stone + warm straw bedding lip)
    box(dg, w + 0.1, 0.1, 0.16, 0, h - 0.06, 0.05, mats.woodDarkMat, false);
    box(dg, w + 0.14, 0.07, 0.22, 0, 0, 0.08, mats.graniteKerbMat, false);
    box(dg, w - 0.12, 0.09, 0.14, 0, 0.06, 0.04, mats.strawMat, false);
  } else if (opts?.double) {
    // Overhead iron sliding track rail + rollers
    box(dg, w * 1.48, 0.09, 0.09, 0, h + 0.16, 0.12, mats.darkIronMat, false);
    const lw = w * 0.5 - 0.02;
    for (const side of [-1, 1]) {
      const lx = side * (w * 0.25 + 0.01);
      box(dg, lw, h - 0.04, 0.07, lx, 0.02, 0.04, leafMat, cs);
      // Horizontal Z/X bracing frame
      box(dg, lw, 0.1, 0.04, lx, h - 0.14, 0.08, mats.woodDarkMat, false);
      box(dg, lw, 0.1, 0.04, lx, 0.08, 0.08, mats.woodDarkMat, false);
      box(dg, 0.1, h - 0.04, 0.04, lx - side * (lw * 0.44), 0.02, 0.08, mats.woodDarkMat, false);
      box(dg, 0.1, h - 0.04, 0.04, lx + side * (lw * 0.44), 0.02, 0.08, mats.woodDarkMat, false);
      // Diagonal cross brace
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.08, Math.hypot(lw - 0.18, h - 0.28), 0.036), mats.woodDarkMat);
      diag.position.set(lx, h * 0.5, 0.09);
      diag.rotation.z = side * Math.atan2(lw - 0.18, h - 0.28);
      dg.add(diag);
      // Strap hinges & brass handle
      for (const hy of [0.35, h - 0.42]) {
        box(dg, lw * 0.35, 0.055, 0.025, lx + side * (lw * 0.28), hy, 0.095, mats.darkIronMat, false);
      }
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 8), mats.brassMat);
      handle.position.set(lx - side * (lw * 0.36), h * 0.44, 0.11);
      dg.add(handle);
    }
  } else {
    box(dg, w - 0.04, h - 0.04, 0.06, 0, 0.02, 0.04, leafMat, cs);
    box(dg, w - 0.04, 0.09, 0.035, 0, h * 0.72, 0.08, mats.woodDarkMat, false);
    box(dg, w - 0.04, 0.09, 0.035, 0, h * 0.2, 0.08, mats.woodDarkMat, false);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), mats.brassMat);
    knob.position.set(w * 0.32, h * 0.44, 0.1);
    dg.add(knob);
  }

  parent.add(dg);
}

/**
 * Guaranteed outward-facing watertight pitched roof (ZERO inverted slopes!).
 * Includes exposed timber rafters, fascia boards, half-round terracotta ridge cap tiles,
 * closed gable walls, rain gutters & downspouts, and optional brick chimney!
 */
export function addArchitecturalPitchedRoof(
  parent: THREE.Object3D,
  w: number,
  d: number,
  ridgeH: number,
  baseY: number,
  cx: number,
  cz: number,
  roofMat: THREE.Material,
  mats: BuildingPBRMats,
  castShadow: boolean,
  opts?: {
    gableMat?: THREE.Material;
    chimney?: boolean;
    gutters?: boolean;
    eaveOverhang?: number;
    ridgeMat?: THREE.Material;
    rafterCount?: number;
    wallHeightForDownspout?: number;
  },
) {
  const eave = opts?.eaveOverhang ?? 0.44;
  const halfD = d * 0.5 + eave;
  const slopeLen = Math.hypot(halfD, ridgeH);
  const angle = Math.atan2(ridgeH, halfD);
  const overhangW = w + eave * 1.4;
  const roofThick = 0.14;

  // Compute exact outer ridge & eave positions mathematically:
  // North slope (-Z): local +Z (ridge) tilts UP with rotation.x = -angle
  const northSlab = new THREE.Mesh(new THREE.BoxGeometry(overhangW, roofThick, slopeLen), roofMat);
  northSlab.position.set(cx, baseY + ridgeH * 0.5, cz - halfD * 0.5);
  northSlab.rotation.x = -angle;
  northSlab.castShadow = castShadow;
  northSlab.receiveShadow = true;
  parent.add(northSlab);

  // South slope (+Z): local -Z (ridge) tilts UP with rotation.x = +angle
  const southSlab = new THREE.Mesh(new THREE.BoxGeometry(overhangW, roofThick, slopeLen), roofMat);
  southSlab.position.set(cx, baseY + ridgeH * 0.5, cz + halfD * 0.5);
  southSlab.rotation.x = angle;
  southSlab.castShadow = castShadow;
  southSlab.receiveShadow = true;
  parent.add(southSlab);

  // Dark timber fascia boards along both outer eaves
  for (const s of [-1, 1]) {
    box(parent, overhangW + 0.04, 0.16, 0.08, cx, baseY - 0.12, cz + s * (halfD - 0.02), mats.woodDarkMat, false);
  }

  // Exposed dark timber rafters (canes/vigas) visible under overhanging eaves!
  const rafters = opts?.rafterCount ?? Math.max(4, Math.round(overhangW / 1.15));
  for (let i = 0; i < rafters; i++) {
    const rx = cx - overhangW * 0.46 + (overhangW * 0.92 * i) / Math.max(1, rafters - 1);
    for (const s of [-1, 1]) {
      const rBeam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, slopeLen + 0.08), mats.woodDarkMat);
      rBeam.position.set(rx, baseY + ridgeH * 0.5 - 0.11, cz + s * halfD * 0.5);
      rBeam.rotation.x = s * angle;
      parent.add(rBeam);
    }
  }

  // Half-round curved terracotta ridge cap tiles crowning apex cleanly along X axis (arching UP)
  const ridgeCapMat = opts?.ridgeMat ?? mats.terracottaRidgeMat;
  const ridgeCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, overhangW + 0.1, 14, 1, false, 0, Math.PI),
    ridgeCapMat,
  );
  ridgeCyl.rotation.z = Math.PI / 2;
  ridgeCyl.position.set(cx, baseY + ridgeH + 0.04, cz);
  ridgeCyl.castShadow = castShadow;
  ridgeCyl.receiveShadow = true;
  parent.add(ridgeCyl);

  // Watertight triangular gable walls closing ±X ends cleanly
  if (opts?.gableMat) {
    const thick = 0.24;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-d * 0.5, 0);
    gableShape.lineTo(d * 0.5, 0);
    gableShape.lineTo(0, ridgeH + 0.02);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: thick, bevelEnabled: false });
    for (const endX of [cx - w * 0.5, cx + w * 0.5 - thick]) {
      const gable = new THREE.Mesh(gableGeo, opts.gableMat);
      gable.rotation.y = Math.PI / 2;
      gable.position.set(endX, baseY - 0.04, cz);
      gable.castShadow = castShadow;
      gable.receiveShadow = true;
      parent.add(gable);
    }
  }

  // Rain gutters & vertical corner downspouts
  if (opts?.gutters) {
    const wh = opts.wallHeightForDownspout ?? 2.8;
    for (const s of [-1, 1]) {
      const gCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, overhangW + 0.06, 8), mats.darkIronMat);
      gCyl.rotation.z = Math.PI / 2;
      gCyl.position.set(cx, baseY - 0.12, cz + s * (halfD + 0.05));
      parent.add(gCyl);
    }
    const ds = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, wh, 8), mats.darkIronMat);
    ds.position.set(cx + w * 0.5 - 0.08, baseY - wh * 0.5 - 0.08, cz + d * 0.5 + 0.08);
    parent.add(ds);
  }

  // Traditional rustic brick & terracotta-capped chimney
  if (opts?.chimney) {
    const chX = cx + w * 0.24;
    const chZ = cz - d * 0.22;
    const chBase = baseY + ridgeH * 0.45;
    box(parent, 0.62, 1.35, 0.62, chX, chBase, chZ, mats.brickMat, castShadow);
    box(parent, 0.78, 0.12, 0.78, chX, chBase + 1.32, chZ, mats.graniteKerbMat, castShadow);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.28, 10), mats.terracottaRidgeMat);
    pot.position.set(chX, chBase + 1.56, chZ);
    parent.add(pot);
    box(parent, 0.46, 0.07, 0.46, chX, chBase + 1.72, chZ, mats.terracottaRidgeMat, false);
  }
}

/**
 * Realistic Andalusian Olive (Olea europaea) or Holm Oak (Encina) tree!
 * Uses gnarled curved TubeGeometry trunk + flared roots + twisting branches + layered alpha-cutout botanical foliage!
 */
export function createMediterraneanTree(
  mats: BuildingPBRMats,
  isOlive: boolean,
  castShadow: boolean,
  seed = 1,
): THREE.Group {
  const r = randSeq(seed * 733 + (isOlive ? 17 : 91));
  const g = new THREE.Group();
  const barkMat = isOlive ? mats.barkOliveMat : mats.barkOakMat;
  const leafMat = isOlive ? mats.oliveLeafMat : mats.oakLeafMat;

  const trunkH = isOlive ? 1.8 + r() * 0.4 : 2.3 + r() * 0.5;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.06, 0),
    new THREE.Vector3((r() - 0.5) * 0.22, trunkH * 0.35, (r() - 0.5) * 0.22),
    new THREE.Vector3((r() - 0.5) * 0.3, trunkH * 0.72, (r() - 0.5) * 0.3),
    new THREE.Vector3((r() - 0.5) * 0.2, trunkH, (r() - 0.5) * 0.2),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 9, isOlive ? 0.24 : 0.22, 8, false);
  // Taper trunk smoothly & flare gnarled root buttress
  const pos = trunkGeo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = THREE.MathUtils.clamp(v.y / trunkH, 0, 1);
    const cp = trunkCurve.getPoint(t);
    const flare = t < 0.22 ? 1 + Math.pow(1 - t / 0.22, 2) * 0.72 : 1;
    const taper = (1.18 - t * 0.42) * flare;
    pos.setXYZ(i, cp.x + (v.x - cp.x) * taper, v.y, cp.z + (v.z - cp.z) * taper);
  }
  trunkGeo.computeVertexNormals();
  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = castShadow;
  trunkMesh.receiveShadow = true;
  g.add(trunkMesh);

  // Twisting primary branches + airy layered botanical foliage sprigs
  const fork = trunkCurve.getPoint(0.95);
  const branchCount = 4;
  const sprigGeo = new THREE.PlaneGeometry(1.95, 1.95);
  const sprigs: THREE.Vector3[] = [];

  for (let b = 0; b < branchCount; b++) {
    const ang = (b / branchCount) * Math.PI * 2 + (r() - 0.5) * 0.45;
    const reach = (isOlive ? 1.25 : 1.45) + r() * 0.4;
    const lift = 0.75 + r() * 0.5;
    const mid = new THREE.Vector3(
      fork.x + Math.cos(ang) * reach * 0.5,
      fork.y + lift * 0.55,
      fork.z + Math.sin(ang) * reach * 0.5,
    );
    const tip = new THREE.Vector3(
      fork.x + Math.cos(ang) * reach,
      fork.y + lift,
      fork.z + Math.sin(ang) * reach,
    );
    const bCurve = new THREE.CatmullRomCurve3([fork.clone(), mid, tip]);
    const bMesh = new THREE.Mesh(new THREE.TubeGeometry(bCurve, 5, 0.085, 6, false), barkMat);
    bMesh.castShadow = castShadow;
    g.add(bMesh);

    sprigs.push(tip);
    sprigs.push(mid.clone().add(new THREE.Vector3((r() - 0.5) * 0.55, 0.35 + r() * 0.25, (r() - 0.5) * 0.55)));
  }

  // Crown apex leaf cluster
  sprigs.push(fork.clone().add(new THREE.Vector3(0, 1.15, 0)));
  sprigs.push(fork.clone().add(new THREE.Vector3(0.35, 1.0, -0.35)));
  sprigs.push(fork.clone().add(new THREE.Vector3(-0.35, 0.95, 0.3)));

  // Place crossed airy botanical sprig cards per branch tip so canopy looks lush from 360° & overhead!
  for (const sp of sprigs) {
    const sc = (isOlive ? 0.92 : 1.05) + r() * 0.36;
    for (let k = 0; k < 2; k++) {
      const card = new THREE.Mesh(sprigGeo, leafMat);
      card.position.set(
        sp.x + (r() - 0.5) * 0.38,
        sp.y + (r() - 0.5) * 0.26,
        sp.z + (r() - 0.5) * 0.38,
      );
      card.rotation.set(
        (k === 0 ? -0.35 : 0.4) + (r() - 0.5) * 0.6,
        r() * Math.PI * 2,
        (r() - 0.5) * 0.5,
      );
      card.scale.setScalar(sc);
      card.castShadow = castShadow;
      g.add(card);
    }
    // Horizontal crown layer for crisp aerial camera fullness!
    const topCard = new THREE.Mesh(sprigGeo, leafMat);
    topCard.position.set(sp.x, sp.y + 0.14, sp.z);
    topCard.rotation.set(-Math.PI * 0.5 + (r() - 0.5) * 0.35, r() * Math.PI * 2, 0);
    topCard.scale.setScalar(sc * 0.95);
    topCard.castShadow = castShadow;
    g.add(topCard);
  }

  return g;
}

/** Scattered small crossed wild-grass tufts grounding fence posts, stones & tree trunks. */
export function addWildGrassCluster(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  mats: BuildingPBRMats,
  scale = 1.0,
) {
  const geo = new THREE.PlaneGeometry(0.65 * scale, 0.48 * scale);
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(geo, mats.grassTuftMat);
    m.position.set(x, y + 0.22 * scale, z);
    m.rotation.y = i * (Math.PI * 0.5) + 0.4;
    parent.add(m);
  }
}

/** Authentic Andalusian Cortijo / Ranch entrance with stone masonry piers, lanterns, overhead arch & forged iron gate! */
export function addParcelEntranceGate(
  parent: THREE.Object3D,
  gateX: number,
  sideSign: number,
  isOwnedByMe: boolean,
  mats: BuildingPBRMats,
  castShadow: boolean,
) {
  // Flush cobblestone entrance apron tying gravel farmyard smoothly to Paseo Ganadero cobbles
  box(parent, 2.8, 0.05, 5.6, gateX + sideSign * 0.18, 0.025, -0.5, mats.cobbleMat, false);

  // Two monumental dressed-stone piers rising all the way to support the overhead archway beam (ZERO floating!)
  for (const gz of [-2.9, 1.9]) {
    box(parent, 0.96, 0.34, 0.96, gateX, 0, gz, mats.graniteKerbMat, castShadow);
    box(parent, 0.82, 3.16, 0.82, gateX, 0.34, gz, mats.pierStoneMat, castShadow);
    // Mid-height carved limestone band
    box(parent, 0.9, 0.1, 0.9, gateX, 1.92, gz, mats.graniteKerbMat, castShadow);
    // Top projecting stone capital supporting archway beam directly
    box(parent, 0.98, 0.16, 0.98, gateX, 3.5, gz, mats.graniteKerbMat, castShadow);
    // Low terracotta finial cap seated solidly behind/outside arch beam height
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.28, 4), mats.terracottaRidgeMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(gateX, 4.18, gz);
    cap.castShadow = castShadow;
    parent.add(cap);

    // Authentic wrought-iron wall sconce lantern bolted firmly onto outer face of each stone pier!
    const lx = gateX + sideSign * 0.42;
    box(parent, 0.08, 0.26, 0.14, lx, 2.28, gz, mats.darkIronMat, false);
    box(parent, 0.22, 0.05, 0.05, lx + sideSign * 0.11, 2.48, gz, mats.darkIronMat, false);
    box(parent, 0.22, 0.28, 0.22, lx + sideSign * 0.22, 2.22, gz, mats.gateLanternGlassMat, false);
    const lHat = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 4), mats.darkIronMat);
    lHat.rotation.y = Math.PI / 4;
    lHat.position.set(lx + sideSign * 0.22, 2.57, gz);
    parent.add(lHat);
  }

  // Solid timber & terracotta overhead archway beam seated flush directly ON TOP of both stone pier capitals!
  box(parent, 0.46, 0.28, 5.75, gateX, 3.66, -0.5, mats.woodDarkMat, castShadow);
  box(parent, 0.62, 0.12, 6.0, gateX, 3.94, -0.5, mats.terracottaRidgeMat, castShadow);
  for (const s of [-1, 1]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.14), mats.woodDarkMat);
    brace.position.set(gateX, 3.38, -0.5 + s * 1.72);
    brace.rotation.x = s * 0.72;
    parent.add(brace);
  }
  // Central forged-iron hanging ranch lantern under archway beam
  box(parent, 0.04, 0.26, 0.04, gateX, 3.42, -0.5, mats.darkIronMat, false);
  box(parent, 0.24, 0.28, 0.24, gateX, 3.16, -0.5, mats.gateLanternGlassMat, false);
  const cHat = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.15, 4), mats.darkIronMat);
  cHat.rotation.y = Math.PI / 4;
  cHat.position.set(gateX, 3.51, -0.5);
  parent.add(cHat);

  // Detailed forged-iron & X-braced timber double ranch gate leaves
  const buildGateLeaf = (hingeZ: number, dirZ: number, openAngle: number) => {
    const leafPivot = new THREE.Group();
    leafPivot.position.set(gateX, 0, hingeZ);
    leafPivot.rotation.y = openAngle;
    const w = 2.18;
    // Timber outer frame
    box(leafPivot, 0.09, 1.32, 0.11, 0, 0.06, dirZ * 0.055, mats.woodDarkMat, castShadow);
    box(leafPivot, 0.09, 1.32, 0.11, 0, 0.06, dirZ * w, mats.woodDarkMat, castShadow);
    box(leafPivot, 0.08, 0.1, w, 0, 0.12, dirZ * w * 0.5, mats.woodPostMat, castShadow);
    box(leafPivot, 0.08, 0.1, w, 0, 0.72, dirZ * w * 0.5, mats.woodPostMat, castShadow);
    box(leafPivot, 0.08, 0.1, w, 0, 1.28, dirZ * w * 0.5, mats.woodPostMat, castShadow);

    // Forged iron vertical bars crowning top half + diagonal timber brace
    const barCount = 6;
    for (let i = 1; i < barCount; i++) {
      const bz = dirZ * ((w * i) / barCount);
      box(leafPivot, 0.032, 0.85, 0.032, 0, 0.72, bz, mats.darkIronMat, false);
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 4), mats.darkIronMat);
      spear.position.set(0, 1.62, bz);
      leafPivot.add(spear);
    }
    const diag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, Math.hypot(w - 0.15, 0.58)), mats.woodDarkMat);
    diag.position.set(0, 0.46, dirZ * w * 0.5);
    diag.rotation.x = dirZ * 0.25;
    leafPivot.add(diag);

    // Strap hinges bolted onto pier face
    for (const hy of [0.32, 1.12]) {
      box(leafPivot, 0.12, 0.06, 0.36, 0, hy, dirZ * 0.14, mats.darkIronMat, false);
    }
    parent.add(leafPivot);
  };

  if (isOwnedByMe) {
    buildGateLeaf(-2.54, 1, sideSign * -1.35);
    buildGateLeaf(1.54, -1, sideSign * 1.35);
  } else {
    buildGateLeaf(-2.54, 1, 0);
    buildGateLeaf(1.54, -1, 0);
    // Brass ranch chain & padlock
    box(parent, 0.2, 0.26, 0.22, gateX, 0.76, -0.5, mats.brassMat, false);
  }

  // Wild grass clusters grounding piers seamlessly
  addWildGrassCluster(parent, gateX - sideSign * 0.55, 0.05, -3.4, mats, 1.1);
  addWildGrassCluster(parent, gateX - sideSign * 0.55, 0.05, 2.4, mats, 1.0);
}

/** Upgraded detailed agricultural tractor with rounded hood, mudguards, headlights & slatted hay trailer. */
export function buildDetailedTractorAndTrailer(
  mats: BuildingPBRMats,
  almacenLevel: number,
  castShadow: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const tractor = new THREE.Group();
  tractor.position.set(-1.35, 0, 0);

  // Rear heavy treaded tires + deep yellow rims + curved mudguard fenders
  for (const tz of [-0.9, 0.9]) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.36, 18), mats.tireRubberMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(-0.68, 0.58, tz);
    tire.castShadow = castShadow;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.38, 12), mats.tractorYellowMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.copy(tire.position);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 8), mats.darkIronMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.copy(tire.position);
    // Curved mudguard fender arcing cleanly over top of rear wheel
    const fenderMat = mats.tractorGreenMat.clone();
    fenderMat.side = THREE.DoubleSide;
    const fender = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.66, 0.42, 14, 1, true, 0.15, Math.PI - 0.3),
      fenderMat,
    );
    fender.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    fender.position.set(-0.68, 0.58, tz);
    tractor.add(tire, rim, hub, fender);
  }
  for (const tz of [-0.76, 0.76]) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14), mats.tireRubberMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(0.95, 0.36, tz);
    tire.castShadow = castShadow;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10), mats.tractorYellowMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.copy(tire.position);
    tractor.add(tire, rim);
  }

  // Chassis, rounded engine hood, dark front grille & dual round headlights
  box(tractor, 2.2, 0.36, 0.8, 0.1, 0.42, 0, mats.darkIronMat, castShadow);
  box(tractor, 1.38, 0.68, 0.9, 0.58, 0.74, 0, mats.tractorGreenMat, castShadow);
  const hoodCap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.38, 14, 1, false, 0, Math.PI), mats.tractorGreenMat);
  hoodCap.rotation.z = Math.PI / 2;
  hoodCap.scale.set(0.36, 1, 1);
  hoodCap.position.set(0.58, 1.41, 0);
  tractor.add(hoodCap);
  box(tractor, 0.1, 0.56, 0.74, 1.28, 0.76, 0, mats.darkIronMat, false);
  for (const hz of [-0.32, 0.32]) {
    const light = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 10), mats.gateLanternGlassMat);
    light.rotation.z = Math.PI / 2;
    light.position.set(1.33, 1.15, hz);
    tractor.add(light);
  }

  // Chrome exhaust pipe with angled tip
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.98, 8), mats.chromeMat);
  exhaust.position.set(0.68, 1.72, 0.38);
  tractor.add(exhaust);

  // Glass cab, pillars, seat & steering wheel
  box(tractor, 0.45, 0.36, 0.44, -0.68, 0.86, 0, mats.darkIronMat, false);
  box(tractor, 1.06, 1.06, 1.16, -0.58, 0.84, 0, mats.windowGlassMat, false);
  box(tractor, 1.22, 0.12, 1.3, -0.58, 1.88, 0, mats.tractorGreenMat, castShadow);
  for (const px of [-1.06, -0.1]) {
    for (const pz of [-0.55, 0.55]) {
      box(tractor, 0.08, 1.08, 0.08, px, 0.84, pz, mats.darkIronMat, false);
    }
  }

  // Heavy slatted timber hay trailer
  const trailer = new THREE.Group();
  trailer.position.set(-4.05, 0, 0);
  box(trailer, 1.35, 0.08, 0.12, 1.78, 0.45, 0, mats.darkIronMat, false);
  for (const ax of [-0.55, 0.45]) {
    for (const tz of [-0.9, 0.9]) {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.25, 14), mats.tireRubberMat);
      tw.rotation.x = Math.PI / 2;
      tw.position.set(ax, 0.37, tz);
      tw.castShadow = castShadow;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.27, 10), mats.galvSmoothMat);
      tr.rotation.x = Math.PI / 2;
      tr.position.copy(tw.position);
      trailer.add(tw, tr);
    }
  }
  box(trailer, 2.8, 0.16, 1.72, -0.05, 0.54, 0, mats.darkIronMat, castShadow);
  // Slatted wooden side rails
  for (const sz of [-0.82, 0.82]) {
    box(trailer, 2.8, 0.34, 0.07, -0.05, 0.7, sz, mats.barnRedMat, castShadow);
    box(trailer, 2.8, 0.24, 0.07, -0.05, 1.12, sz, mats.woodPlankMat, castShadow);
  }
  box(trailer, 0.08, 0.68, 1.72, -1.42, 0.7, 0, mats.barnRedMat, castShadow);
  box(trailer, 0.08, 0.68, 1.72, 1.32, 0.7, 0, mats.barnRedMat, castShadow);

  // Stacked round/rectangular hay bales
  box(trailer, 0.96, 0.48, 0.7, -0.58, 0.72, -0.34, mats.strawMat, castShadow);
  box(trailer, 0.96, 0.48, 0.7, 0.46, 0.72, 0.34, mats.strawMat, castShadow);
  if (almacenLevel >= 2) {
    const roundBale = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.18, 14), mats.strawMat);
    roundBale.rotation.x = Math.PI / 2;
    roundBale.position.set(-0.08, 1.44, 0);
    roundBale.castShadow = castShadow;
    trailer.add(roundBale);
  }

  g.add(tractor, trailer);
  return g;
}

/** 1. ESTABLO BOVINO (Authentic Andalusian whitewashed cattle barn with quoins, shuttered windows, hayloft & porch!) */
export function buildCattleBarn(
  group: THREE.Group,
  barnX: number,
  barnZ: number,
  sideSign: number,
  establoLvl: number,
  almacenLvl: number,
  mats: BuildingPBRMats,
  castShadow: boolean,
) {
  // Concrete foundation apron
  box(group, 11.2, 0.18, 7.8, barnX, 0, barnZ + 0.2, mats.concreteMat, false);
  // Ashlar stone plinth + molded limestone water-table ledge + whitewashed stucco upper walls
  box(group, 10.2, 1.0, 6.6, barnX, 0.18, barnZ, mats.stoneBaseMat, castShadow);
  box(group, 10.34, 0.09, 6.74, barnX, 1.15, barnZ, mats.graniteKerbMat, castShadow);
  box(group, 9.9, 2.72, 6.3, barnX, 1.24, barnZ, mats.whitePlasterMat, castShadow);
  addCornerQuoins(group, 9.98, 2.72, 6.38, barnX, 1.24, barnZ, mats.graniteKerbMat, castShadow);

  // Guaranteed outward-facing terracotta barrel-tile pitched roof with rafters, gutters & brick chimney!
  addArchitecturalPitchedRoof(group, 10.0, 6.5, 1.95, 3.94, barnX, barnZ, mats.terracottaMat, mats, castShadow, {
    gableMat: mats.whitePlasterMat,
    chimney: true,
    gutters: true,
    wallHeightForDownspout: 3.9,
  });

  // Recessed double sliding barn doors with X-bracing & overhead track facing cattle pen (+Z)
  addDetailedDoor(group, 2.9, 2.65, barnX, 0.18, barnZ + 3.16, 0, mats, { double: true, castShadow });
  // Compact timber & barrel-tile canopy cleanly framing main doorway (zero shutter overlap!)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.1, 1.02), mats.terracottaMat);
  canopy.position.set(barnX, 3.16, barnZ + 3.62);
  canopy.rotation.x = 0.28;
  canopy.castShadow = castShadow;
  group.add(canopy);
  for (const bx of [-1.42, 1.42]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.85, 0.11), mats.woodDarkMat);
    brace.position.set(barnX + bx, 2.8, barnZ + 3.44);
    brace.rotation.x = -0.68;
    group.add(brace);
  }

  // Front & back framed shuttered windows with wrought-iron Andalusian grilles
  for (const wx of [-3.35, 3.35]) {
    addDetailedWindow(group, 1.22, 0.96, barnX + wx, 2.38, barnZ + 3.16, 0, mats, {
      shutterMat: mats.shutterGreenMat,
      ironBars: true,
      castShadow,
    });
    addDetailedWindow(group, 1.18, 0.92, barnX + wx, 2.38, barnZ - 3.16, Math.PI, mats, {
      shutterMat: mats.shutterGreenMat,
      ironBars: true,
      castShadow,
    });
  }

  // Side walls windows + proper hayloft double hatch on the TRUE gable wall (no longer poking through roof!)
  for (const sx of [-1, 1]) {
    addDetailedWindow(group, 1.32, 0.96, barnX + sx * 4.96, 2.35, barnZ + 0.8, sx * Math.PI * 0.5, mats, {
      shutterMat: mats.shutterGreenMat,
      ironBars: true,
    });
    addDetailedWindow(group, 1.32, 0.96, barnX + sx * 4.96, 2.35, barnZ - 1.3, sx * Math.PI * 0.5, mats, {
      shutterMat: mats.shutterGreenMat,
      ironBars: true,
    });
  }
  // Hayloft shuttered hatch + braced pulley beam embedded cleanly into inner gable wall!
  const hayX = barnX + sideSign * 4.98;
  addDetailedDoor(group, 1.28, 1.12, hayX, 4.02, barnZ, sideSign * Math.PI * 0.5, mats, {
    double: true,
    leafMat: mats.woodPlankMat,
  });
  box(group, 1.45, 0.14, 0.14, hayX + sideSign * 0.35, 5.28, barnZ, mats.woodDarkMat, false);
  const pulleyBrace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.65, 0.11), mats.woodDarkMat);
  pulleyBrace.position.set(hayX + sideSign * 0.25, 5.05, barnZ);
  pulleyBrace.rotation.z = sideSign * 0.72;
  group.add(pulleyBrace);
  const pulleyWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), mats.darkIronMat);
  pulleyWheel.rotation.x = Math.PI / 2;
  pulleyWheel.position.set(hayX + sideSign * 0.92, 5.14, barnZ);
  group.add(pulleyWheel);

  // Exterior wall-mounted lanterns bolted symmetrically onto plaster flanking barn doorway
  for (const lx of [-1.85, 1.85]) {
    box(group, 0.14, 0.22, 0.06, barnX + lx, 2.08, barnZ + 3.17, mats.darkIronMat, false);
    box(group, 0.06, 0.06, 0.18, barnX + lx, 2.24, barnZ + 3.26, mats.darkIronMat, false);
    box(group, 0.18, 0.24, 0.18, barnX + lx, 2.02, barnZ + 3.36, mats.gateLanternGlassMat, false);
  }

  // Stainless steel refrigerated milk tank (nv.2+) with feet, collar ring & dairy transfer pipe
  if (establoLvl >= 2) {
    const mx = barnX + sideSign * 6.0;
    const mz = barnZ + 1.35;
    box(group, 2.1, 0.2, 2.1, mx, 0, mz, mats.concreteMat, false);
    for (const ang of [0.7, 2.27, 3.84, 5.41]) {
      box(group, 0.12, 0.34, 0.12, mx + Math.cos(ang) * 0.62, 0.18, mz + Math.sin(ang) * 0.62, mats.darkIronMat, false);
    }
    const milkTank = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 2.0, 20), mats.chromeMat);
    milkTank.position.set(mx, 1.48, mz);
    milkTank.castShadow = castShadow;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.04, 6, 20), mats.galvSmoothMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(mx, 1.45, mz);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.84, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.chromeMat);
    dome.position.set(mx, 2.48, mz);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 8), mats.chromeMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(mx - sideSign * 1.1, 1.42, mz);
    group.add(milkTank, collar, dome, pipe);
  }

  // Solar panel array seated flush on South roof slope (almacen >= 3)
  if (almacenLvl >= 3) {
    const roofAngle = Math.atan2(1.95, 6.5 * 0.5 + 0.44);
    const solarZ = barnZ + 1.85;
    const slopeTopY = 3.94 + 1.95 * (1 - 1.85 / (6.5 * 0.5 + 0.44)) + 0.085;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.04, 2.28), mats.galvSmoothMat);
    frame.position.set(barnX, slopeTopY + 0.03, solarZ);
    frame.rotation.x = roofAngle;
    group.add(frame);
    const solar = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.06, 2.15), mats.solarMat);
    solar.position.set(barnX, slopeTopY + 0.065, solarZ);
    solar.rotation.x = roofAngle;
    group.add(solar);
  }
}

/** 2. ALMACÉN, SILOS Y TRACTOR (Corrugated steel silos + timber/steel truss machinery shed!) */
export function buildMachineryShedAndSilos(
  group: THREE.Group,
  shedX: number,
  shedZ: number,
  sideSign: number,
  almacenLvl: number,
  column: 'west' | 'east',
  mats: BuildingPBRMats,
  castShadow: boolean,
) {
  // Detailed agricultural grain silos with ribbed bands, conical hopper, steel legs & caged ladder
  const addSilo = (sx: number, sz: number, scaleH = 1) => {
    const h = 4.6 * scaleH;
    box(group, 3.0, 0.24, 3.0, sx, 0, sz, mats.concreteMat, false);
    // Hopper discharge cone & 4 support legs
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 0.34, 1.05, 18), mats.galvSmoothMat);
    hopper.position.set(sx, 0.85, sz);
    hopper.castShadow = castShadow;
    group.add(hopper);
    for (const ang of [0.7, 2.27, 3.84, 5.41]) {
      box(group, 0.14, 1.35, 0.14, sx + Math.cos(ang) * 1.18, 0.18, sz + Math.sin(ang) * 1.18, mats.darkIronMat, castShadow);
    }
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, h, 20), mats.galvSteelMat);
    body.position.set(sx, 1.35 + h * 0.5, sz);
    body.castShadow = castShadow;
    body.receiveShadow = true;
    group.add(body);
    // Horizontal stiffener rings
    for (let r = 0; r <= 3; r++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.045, 6, 20), mats.galvSmoothMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(sx, 1.45 + (h * r) / 3, sz);
      group.add(band);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.25, 20), mats.galvSmoothMat);
    roof.position.set(sx, 1.35 + h + 0.6, sz);
    roof.castShadow = castShadow;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.25, 10), mats.darkIronMat);
    cap.position.set(sx, 1.35 + h + 1.26, sz);
    group.add(roof, cap);
    // Safety-caged iron ladder
    for (const lx of [-0.18, 0.18]) {
      box(group, 0.05, h + 1.1, 0.05, sx + lx, 0.2, sz + 1.45, mats.darkIronMat, false);
    }
    for (let ry = 0.6; ry < h + 1.2; ry += 0.45) {
      box(group, 0.38, 0.04, 0.04, sx, ry, sz + 1.45, mats.darkIronMat, false);
    }
    for (let cy = 2.0; cy < h + 1.0; cy += 1.25) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 12, Math.PI), mats.darkIronMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(sx, cy, sz + 1.56);
      group.add(hoop);
    }
  };
  addSilo(-sideSign * 17.5, -8.2, 1.0);
  if (almacenLvl >= 2) {
    addSilo(-sideSign * 17.5, -4.6, 0.88);
    // Connecting overhead auger pipe bridging both silos
    const auger = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.8, 10), mats.galvSmoothMat);
    auger.rotation.x = Math.PI / 2;
    auger.position.set(-sideSign * 17.5, 5.2, -6.4);
    group.add(auger);
  }

  // Open-front machinery shed with concrete slab, stone knee-walls, timber plank back wall & trusses!
  box(group, 9.6, 0.18, 5.8, shedX, 0, shedZ, mats.concreteMat, false);
  // Back planked timber wall + side half-walls + stone plinth base
  box(group, 9.2, 0.85, 0.28, shedX, 0.18, shedZ - 2.65, mats.stoneBaseMat, castShadow);
  box(group, 9.2, 2.35, 0.2, shedX, 1.03, shedZ - 2.65, mats.woodPlankMat, castShadow);
  for (const sx of [-4.5, 4.5]) {
    box(group, 0.26, 0.85, 5.3, shedX + sx, 0.18, shedZ, mats.stoneBaseMat, castShadow);
    box(group, 0.2, 2.35, 3.2, shedX + sx, 1.03, shedZ - 1.05, mats.woodPlankMat, castShadow);
    addDetailedWindow(group, 1.1, 0.78, shedX + sx + (sx > 0 ? 0.12 : -0.12), 2.15, shedZ - 1.05, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, mats, { ironBars: true });
  }
  // Back shed framed windows
  for (const wx of [-2.4, 2.4]) {
    addDetailedWindow(group, 1.2, 0.78, shedX + wx, 2.18, shedZ - 2.76, Math.PI, mats, { ironBars: true });
  }

  // Sturdy timber posts with diagonal knee-braces (tornapuntas)
  for (const px of [-4.4, 0, 4.4]) {
    box(group, 0.28, 0.26, 0.28, shedX + px, 0.18, shedZ + 2.55, mats.graniteKerbMat, false);
    box(group, 0.22, 3.05, 0.22, shedX + px, 0.44, shedZ + 2.55, mats.woodDarkMat, castShadow);
    for (const s of [-1, 1]) {
      if ((px < 0 && s < 0) || (px > 0 && s > 0)) continue;
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.85, 0.11), mats.woodDarkMat);
      brace.position.set(shedX + px + s * 0.34, 3.12, shedZ + 2.55);
      brace.rotation.z = s * -0.78;
      group.add(brace);
    }
  }
  // Front header beam
  box(group, 9.2, 0.22, 0.24, shedX, 3.32, shedZ + 2.55, mats.woodDarkMat, castShadow);

  // Corrugated steel pitched roof with exposed timber rafters & closed end gables
  addArchitecturalPitchedRoof(group, 9.5, 5.7, 1.15, 3.44, shedX, shedZ, mats.galvSteelMat, mats, castShadow, {
    gableMat: mats.woodPlankMat,
    ridgeMat: mats.galvSmoothMat,
    eaveOverhang: 0.42,
    gutters: true,
    wallHeightForDownspout: 3.4,
  });

  // Interior workshop barrels & hay pallet details
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.88, 12), mats.barnRedMat);
  barrel.position.set(shedX - 3.6, 0.62, shedZ - 1.7);
  barrel.castShadow = castShadow;
  group.add(barrel);
  box(group, 1.4, 0.72, 1.1, shedX + 3.4, 0.18, shedZ - 1.8, mats.strawMat, castShadow);

  const tractorRig = buildDetailedTractorAndTrailer(mats, almacenLvl, castShadow);
  tractorRig.position.set(shedX + 1.0, 0.18, shedZ + 0.35);
  if (column === 'east') tractorRig.rotation.y = Math.PI;
  group.add(tractorRig);
}

/** 3. GALLINERO CAMPERO (Cozy raised timber coop with pitched tile roof, ramp, nesting box & wire-mesh run!) */
export function buildChickenCoopAndRun(
  group: THREE.Group,
  coopX: number,
  coopZ: number,
  sideSign: number,
  gallineroLvl: number,
  mats: BuildingPBRMats,
  castShadow: boolean,
) {
  const cx = coopX + sideSign * 1.8;
  const cz = coopZ - 1.15;

  // Raised wooden coop on 4 stone-footed stilts
  for (const sx of [-1.5, 1.5]) {
    for (const sz of [-1.1, 1.1]) {
      box(group, 0.24, 0.14, 0.24, cx + sx, 0.06, cz + sz, mats.graniteKerbMat, false);
      box(group, 0.16, 0.44, 0.16, cx + sx, 0.2, cz + sz, mats.woodDarkMat, castShadow);
    }
  }
  box(group, 3.55, 0.12, 2.75, cx, 0.56, cz, mats.woodDarkMat, castShadow);
  box(group, 3.42, 1.72, 2.6, cx, 0.68, cz, mats.woodPlankMat, castShadow);
  // Vertical corner trim boards
  for (const sx of [-1.69, 1.69]) {
    for (const sz of [-1.28, 1.28]) {
      box(group, 0.12, 1.76, 0.12, cx + sx, 0.66, cz + sz, mats.woodDarkMat, false);
    }
  }

  // Pitched terracotta barrel-tile roof with rafters & gable vent
  addArchitecturalPitchedRoof(group, 3.5, 2.68, 0.92, 2.38, cx, cz, mats.terracottaMat, mats, castShadow, {
    gableMat: mats.woodPlankMat,
    eaveOverhang: 0.36,
    rafterCount: 4,
  });

  // Side hinged nesting box (ponedero) with sloped mini terracotta lid!
  const nestX = cx + sideSign * 2.02;
  box(group, 0.68, 0.72, 1.85, nestX, 0.88, cz, mats.woodPlankMat, castShadow);
  const nestLid = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 1.98), mats.terracottaMat);
  nestLid.position.set(nestX + sideSign * 0.04, 1.68, cz);
  nestLid.rotation.z = sideSign * -0.34;
  nestLid.castShadow = castShadow;
  group.add(nestLid);

  // Screened coop windows with charming Sierra-blue louvered shutters
  addDetailedWindow(group, 0.78, 0.62, cx - sideSign * 0.75, 1.56, cz + 1.31, 0, mats, {
    shutterMat: mats.shutterBlueMat,
    castShadow,
  });
  addDetailedWindow(group, 0.72, 0.56, cx, 1.56, cz - 1.31, Math.PI, mats, {
    shutterMat: mats.shutterBlueMat,
  });

  // Chicken pop-hole doorway + cleated wooden ramp touching soil flush
  addDetailedDoor(group, 0.62, 0.82, cx + sideSign * 0.65, 0.68, cz + 1.3, 0, mats, {
    leafMat: mats.woodDarkMat,
  });
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 1.55), mats.woodDarkMat);
  ramp.position.set(cx + sideSign * 0.65, 0.42, cz + 1.98);
  ramp.rotation.x = 0.42;
  ramp.castShadow = castShadow;
  group.add(ramp);
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.5) / 4;
    const cleatZ = cz + 2.66 - t * 1.32;
    const cleatY = 0.165 + t * 0.58;
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.055, 0.06), mats.woodPostMat);
    cleat.position.set(cx + sideSign * 0.65, cleatY, cleatZ);
    cleat.rotation.x = 0.42;
    group.add(cleat);
  }

  // Real framed translucent wire-mesh run perimeter walls
  const addWirePanel = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.1), mats.chickenWireMat);
    mesh.position.set((x1 + x2) * 0.5, 0.62, (z1 + z2) * 0.5);
    mesh.rotation.y = Math.atan2(dx, dz) + Math.PI * 0.5;
    group.add(mesh);
  };
  addWirePanel(coopX - 4.3, coopZ - 3.0, coopX + 4.3, coopZ - 3.0);
  addWirePanel(coopX - 4.3, coopZ + 3.0, coopX - 0.9, coopZ + 3.0);
  addWirePanel(coopX + 0.9, coopZ + 3.0, coopX + 4.3, coopZ + 3.0);
  addWirePanel(coopX - 4.3, coopZ - 3.0, coopX - 4.3, coopZ + 3.0);
  addWirePanel(coopX + 4.3, coopZ - 3.0, coopX + 4.3, coopZ + 3.0);

  // Galvanized poultry feeder & waterer bell inside run
  const feederBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.12, 12), mats.galvSmoothMat);
  feederBase.position.set(coopX - sideSign * 1.4, 0.15, coopZ + 0.4);
  const feederTop = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 12), mats.barnRedMat);
  feederTop.position.set(coopX - sideSign * 1.4, 0.36, coopZ + 0.4);
  group.add(feederBase, feederTop);

  // Level-2 secondary nesting annex
  if (gallineroLvl >= 2) {
    const ax = coopX - sideSign * 2.3;
    const az = coopZ - 1.35;
    box(group, 2.3, 1.35, 2.0, ax, 0.25, az, mats.woodPlankMat, castShadow);
    addArchitecturalPitchedRoof(group, 2.38, 2.08, 0.65, 1.58, ax, az, mats.terracottaMat, mats, castShadow, {
      gableMat: mats.woodPlankMat,
      eaveOverhang: 0.28,
      rafterCount: 3,
    });
    addDetailedWindow(group, 0.56, 0.48, ax, 0.96, az + 1.01, 0, mats, { shutterMat: mats.shutterBlueMat });
  }
}

/** 4. PORQUERIZA IBÉRICA (Cream limewashed masonry sty, stone dado, arched doorway, veranda & trough!) */
export function buildPigSty(
  group: THREE.Group,
  pigX: number,
  pigZ: number,
  mats: BuildingPBRMats,
  castShadow: boolean,
) {
  const bx = pigX + 1.4;
  const bz = pigZ - 2.2;

  box(group, 4.3, 0.14, 3.2, bx, 0, bz, mats.concreteMat, false);
  box(group, 3.9, 0.68, 2.75, bx, 0.12, bz, mats.stoneBaseMat, castShadow);
  box(group, 3.82, 1.12, 2.66, bx, 0.8, bz, mats.creamPlasterMat, castShadow);
  addCornerQuoins(group, 3.86, 1.12, 2.7, bx, 0.8, bz, mats.graniteKerbMat, castShadow);

  addArchitecturalPitchedRoof(group, 3.92, 2.76, 0.85, 1.9, bx, bz, mats.terracottaMat, mats, castShadow, {
    gableMat: mats.creamPlasterMat,
    chimney: true,
    eaveOverhang: 0.38,
    rafterCount: 4,
  });

  // Recessed dark open stall portal + stone lintel + straw bedding edge (no doorknob!)
  addDetailedDoor(group, 1.38, 1.25, bx - 0.55, 0.12, bz + 1.35, 0, mats, {
    openPortal: true,
  });
  // Barred ventilation windows
  addDetailedWindow(group, 0.88, 0.52, bx + 1.02, 1.22, bz + 1.35, 0, mats, { ironBars: true });
  addDetailedWindow(group, 0.88, 0.52, bx, 1.22, bz - 1.35, Math.PI, mats, { ironBars: true });

  // Stone feeding trough with iron divider bars & water splash rim
  box(group, 2.2, 0.42, 0.78, pigX - 1.9, 0.08, pigZ - 2.8, mats.graniteKerbMat, castShadow);
  box(group, 1.92, 0.14, 0.54, pigX - 1.9, 0.34, pigZ - 2.8, mats.waterCleanMat, false);
  for (const bxOff of [-0.55, 0, 0.55]) {
    box(group, 0.04, 0.18, 0.6, pigX - 1.9 + bxOff, 0.48, pigZ - 2.8, mats.darkIronMat, false);
  }
}

/** 5. APRISCO OVINO & CAPRINO (Sierra limestone masonry shelter, dark cedar roof, barred windows & hay rack!) */
export function buildSheepGoatShelter(
  group: THREE.Group,
  sheepX: number,
  sheepZ: number,
  sideSign: number,
  mats: BuildingPBRMats,
  castShadow: boolean,
) {
  const bx = sheepX + sideSign * 2.1;
  const bz = sheepZ - 2.2;

  box(group, 4.6, 0.14, 3.0, bx, 0, bz, mats.concreteMat, false);
  box(group, 4.3, 1.78, 2.6, bx, 0.12, bz, mats.stoneBaseMat, castShadow);
  addCornerQuoins(group, 4.34, 1.78, 2.64, bx, 0.12, bz, mats.graniteKerbMat, castShadow);

  addArchitecturalPitchedRoof(group, 4.4, 2.7, 0.9, 1.88, bx, bz, mats.darkCedarRoofMat, mats, castShadow, {
    gableMat: mats.stoneBaseMat,
    ridgeMat: mats.woodDarkMat,
    eaveOverhang: 0.4,
    rafterCount: 5,
  });

  // Wide shepherd open stall doorway + stone lintel + barred ventilation windows (no doorknob!)
  addDetailedDoor(group, 1.65, 1.32, bx - sideSign * 0.65, 0.12, bz + 1.32, 0, mats, {
    openPortal: true,
  });
  addDetailedWindow(group, 0.92, 0.58, bx + sideSign * 1.15, 1.18, bz + 1.32, 0, mats, { ironBars: true });
  addDetailedWindow(group, 0.95, 0.58, bx, 1.18, bz - 1.32, Math.PI, mats, { ironBars: true });

  // Wooden slatted hay rack feeder (pesebre) filled with golden straw
  const fx = sheepX - sideSign * 2.25;
  const fz = sheepZ - 2.5;
  box(group, 1.55, 0.16, 1.15, fx, 0.08, fz, mats.woodDarkMat, false);
  box(group, 1.4, 0.62, 0.96, fx, 0.24, fz, mats.strawMat, castShadow);
  for (const sx of [-0.72, 0.72]) {
    box(group, 0.1, 0.88, 0.1, fx + sx, 0.12, fz - 0.52, mats.woodDarkMat, false);
    box(group, 0.1, 0.88, 0.1, fx + sx, 0.12, fz + 0.52, mats.woodDarkMat, false);
  }
  box(group, 1.56, 0.08, 0.08, fx, 0.88, fz + 0.52, mats.woodDarkMat, false);
  box(group, 1.56, 0.08, 0.08, fx, 0.88, fz - 0.52, mats.woodDarkMat, false);
}
