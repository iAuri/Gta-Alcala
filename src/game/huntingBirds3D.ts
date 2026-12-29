import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Pre-allocated math scratchpad (zero GC allocations inside animate loop)
// ---------------------------------------------------------------------------
const _pos = new THREE.Vector3();
const _prev = new THREE.Vector3();
const _next = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _acc = new THREE.Vector3();

// ---------------------------------------------------------------------------
// Deterministic pseudo-random helper for procedural plumage
// ---------------------------------------------------------------------------
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

interface FeatherTextures {
  eagleBodyMap: THREE.CanvasTexture;
  eagleWingMap: THREE.CanvasTexture;
  eagleWingNormal: THREE.CanvasTexture;
  eagleTailMap: THREE.CanvasTexture;
  eagleFingerMap: THREE.CanvasTexture;
  kiteWingMap: THREE.CanvasTexture;
  kiteTailMap: THREE.CanvasTexture;
  pigeonBodyMap: THREE.CanvasTexture;
  pigeonWingMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function finalizeColorTex(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function finalizeLinearTex(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates layered overlapping contour feather texture for raptor/bird bodies
 */
function buildBodyPlumageCanvas(
  baseHex: string,
  darkHex: string,
  edgeHex: string,
  breastLightHex: string,
  speckled = false,
): HTMLCanvasElement {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, baseHex);
  bg.addColorStop(0.55, darkHex);
  bg.addColorStop(1, breastLightHex);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Scalloped overlapping feather rows
  const rows = 18;
  const cols = 12;
  const cellW = w / cols;
  const cellH = h / rows;
  for (let r = 0; r < rows + 1; r++) {
    const offX = (r % 2) * (cellW * 0.5);
    const cy = r * cellH;
    for (let col = -1; col < cols + 1; col++) {
      const cx = col * cellW + offX;
      const n = hash2(col + r * 3.1, r * 1.7);
      ctx.beginPath();
      ctx.ellipse(cx, cy, cellW * 0.56, cellH * 0.72, 0, 0, Math.PI * 2);
      ctx.fillStyle = n > 0.55 ? baseHex : n > 0.25 ? darkHex : edgeHex;
      ctx.globalAlpha = 0.5 + n * 0.25;
      ctx.fill();

      // Fine shaft line + pale feather tip highlight
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = breastLightHex;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy + cellH * 0.12, cellW * 0.42, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();

      if (speckled && n > 0.42) {
        ctx.fillStyle = edgeHex;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.ellipse(cx, cy + cellH * 0.18, 2.5, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  return c;
}

/**
 * Generates layered covert/secondary/primary flight feather map for bird wings.
 * u = root -> wingtip, v = leading edge -> trailing edge
 */
function buildWingFeatherCanvas(
  covertHex: string,
  secondaryHex: string,
  primaryHex: string,
  barHex: string,
  lightTipHex: string,
): HTMLCanvasElement {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, covertHex);
  g.addColorStop(0.45, secondaryHex);
  g.addColorStop(0.75, primaryHex);
  g.addColorStop(1, '#14100d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Remiges (long flight feathers running from mid-wing toward trailing edge)
  const featherCount = 24;
  for (let i = 0; i < featherCount; i++) {
    const t = i / (featherCount - 1);
    const fx = 8 + t * (w - 16);
    const tilt = t * 24;
    const fWidth = 24 + (1 - t) * 5;
    const shade = 0.85 + hash2(i, 7.3) * 0.3;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(fx - fWidth * 0.45, h * 0.32);
    ctx.quadraticCurveTo(fx + tilt * 0.55 - fWidth * 0.3, h * 0.72, fx + tilt - fWidth * 0.25, h);
    ctx.lineTo(fx + tilt + fWidth * 0.4, h);
    ctx.quadraticCurveTo(fx + tilt * 0.55 + fWidth * 0.45, h * 0.72, fx + fWidth * 0.45, h * 0.32);
    ctx.closePath();

    const fg = ctx.createLinearGradient(fx, h * 0.3, fx + tilt, h);
    fg.addColorStop(0, secondaryHex);
    fg.addColorStop(0.55, primaryHex);
    fg.addColorStop(0.92, t > 0.72 ? '#120e0b' : barHex);
    fg.addColorStop(1, lightTipHex);
    ctx.fillStyle = fg;
    ctx.globalAlpha = Math.min(1, shade * 0.9);
    ctx.fill();

    // Feather rachis (central shaft)
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = lightTipHex;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(fx, h * 0.3);
    ctx.quadraticCurveTo(fx + tilt * 0.5, h * 0.65, fx + tilt, h * 0.98);
    ctx.stroke();

    // Subtle dark feather overlap seam
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#120d09';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(fx - fWidth * 0.4, h * 0.36);
    ctx.quadraticCurveTo(fx + tilt * 0.55 - fWidth * 0.28, h * 0.72, fx + tilt - fWidth * 0.22, h);
    ctx.stroke();
    ctx.restore();
  }

  // Two rows of overlapping upper/under wing coverts along leading edge
  for (let row = 0; row < 4; row++) {
    const ry = 18 + row * 28;
    const count = 20 - row * 2;
    for (let i = 0; i < count; i++) {
      const rx = (i / count) * w + (row % 2) * 14;
      const n = hash2(i + row * 17, row * 5.2);
      ctx.beginPath();
      ctx.ellipse(rx, ry, 24, 22, 0.14, 0, Math.PI * 2);
      ctx.fillStyle = n > 0.45 ? covertHex : secondaryHex;
      ctx.globalAlpha = 0.88;
      ctx.fill();
      ctx.strokeStyle = lightTipHex;
      ctx.globalAlpha = row >= 2 ? 0.28 : 0.16;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(rx, ry + 2, 18, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  // Pale leading-edge sunlit rim (helps silhouette pop against sky and trees)
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = lightTipHex;
  ctx.fillRect(0, 0, w, 10);
  ctx.globalAlpha = 1;
  return c;
}

/**
 * Normal map matching flight-feather ridges & covert scallops
 */
function buildWingNormalCanvas(): HTMLCanvasElement {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const featherFreq = u * 24 + v * 1.4;
      const ridge = Math.sin(featherFreq * Math.PI * 2);
      const covertWave = v < 0.45 ? Math.cos(u * 38) * Math.sin(v * 22) * 0.6 : 0;
      const nx = (ridge * 0.42 + covertWave * 0.35);
      const ny = v < 0.45 ? 0.22 * Math.cos(v * 26) : -0.18 * (v - 0.45);
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      d[idx] = Math.round(((nx * invLen) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((ny * invLen) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Generates an individual primary finger feather with soft tapered silhouette + alpha cutout
 */
function buildPrimaryFingerCanvas(baseHex: string, tipHex: string): HTMLCanvasElement {
  const w = 128;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.beginPath();
  ctx.moveTo(0, h * 0.26);
  ctx.quadraticCurveTo(w * 0.52, h * 0.04, w * 0.96, h * 0.42);
  ctx.quadraticCurveTo(w * 0.65, h * 0.88, 0, h * 0.78);
  ctx.closePath();

  const g = ctx.createLinearGradient(0, 0, w, h * 0.5);
  g.addColorStop(0, baseHex);
  g.addColorStop(0.65, '#191411');
  g.addColorStop(1, tipHex);
  ctx.fillStyle = g;
  ctx.fill();

  // Barbule streaks
  ctx.strokeStyle = 'rgba(255,245,230,0.16)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 16; i++) {
    const px = (i / 16) * (w * 0.9);
    ctx.beginPath();
    ctx.moveTo(px, h * 0.48);
    ctx.lineTo(px + 6, h * 0.16);
    ctx.moveTo(px, h * 0.48);
    ctx.lineTo(px + 5, h * 0.8);
    ctx.stroke();
  }

  // Rachis shaft
  ctx.strokeStyle = 'rgba(214,195,168,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.5);
  ctx.quadraticCurveTo(w * 0.5, h * 0.42, w * 0.94, h * 0.43);
  ctx.stroke();

  return c;
}

/**
 * Generates fanned barred tail plumage texture with terminal dark band
 */
function buildTailCanvas(baseHex: string, midBandHex: string, terminalHex: string, tipHex: string): HTMLCanvasElement {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, baseHex);
  g.addColorStop(0.32, midBandHex);
  g.addColorStop(0.46, baseHex);
  g.addColorStop(0.6, midBandHex);
  g.addColorStop(0.75, terminalHex);
  g.addColorStop(0.95, terminalHex);
  g.addColorStop(1, tipHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Individual tail rectrices divisions
  const rectrices = 9;
  for (let i = 0; i < rectrices; i++) {
    const x = (i + 0.5) * (w / rectrices);
    ctx.strokeStyle = 'rgba(255,242,220,0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(10,8,6,0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(i * (w / rectrices), 0);
    ctx.lineTo(i * (w / rectrices), h);
    ctx.stroke();
  }
  return c;
}

function buildFeatherRoughnessCanvas(): HTMLCanvasElement {
  const w = 128;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Soft matte feather barbs (0.68..0.88) with slightly sleeker sheen along shafts
      const shaft = Math.abs(Math.sin((x / w) * 24 * Math.PI)) < 0.14 ? -28 : 0;
      const v = Math.max(135, Math.min(235, 198 + shaft + Math.round(hash2(x, y) * 26)));
      const idx = (y * w + x) * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

let _cachedFeatherTex: FeatherTextures | null = null;
function getFeatherTextures(): FeatherTextures {
  if (_cachedFeatherTex) return _cachedFeatherTex;
  _cachedFeatherTex = {
    eagleBodyMap: finalizeColorTex(
      buildBodyPlumageCanvas('#3e2b1d', '#281b12', '#7a5838', '#a07d52', true),
    ),
    eagleWingMap: finalizeColorTex(
      buildWingFeatherCanvas('#4a3423', '#352417', '#1f1610', '#5e432c', '#9c7d57'),
    ),
    eagleWingNormal: finalizeLinearTex(buildWingNormalCanvas()),
    eagleTailMap: finalizeColorTex(buildTailCanvas('#7d6346', '#4a3726', '#18110c', '#c8b391')),
    eagleFingerMap: finalizeColorTex(buildPrimaryFingerCanvas('#2a1e15', '#3d3025')),
    kiteWingMap: finalizeColorTex(
      buildWingFeatherCanvas('#7b3f22', '#5b2e19', '#201814', '#9e623a', '#c9a67d'),
    ),
    kiteTailMap: finalizeColorTex(buildTailCanvas('#9e4e27', '#6c3217', '#2b1810', '#d4b38b')),
    pigeonBodyMap: finalizeColorTex(
      buildBodyPlumageCanvas('#596573', '#424c58', '#788492', '#8f848c', false),
    ),
    pigeonWingMap: finalizeColorTex(
      buildWingFeatherCanvas('#64707e', '#4c5765', '#272f38', '#1b2026', '#d8dee6'),
    ),
    roughnessMap: finalizeLinearTex(buildFeatherRoughnessCanvas(), true),
  };
  return _cachedFeatherTex;
}

// ---------------------------------------------------------------------------
// Cambered airfoil wing ExtrudeGeometry builders (normalized UVs [0..1])
// ---------------------------------------------------------------------------
function makeCamberedWingGeometry(
  span: number,
  rootChord: number,
  tipChord: number,
  sweepZ: number,
  thickness: number,
  side: 1 | -1,
): THREE.BufferGeometry {
  // Build clean extruded airfoil wing cross-section shaped from root -> tip via BufferGeometry
  const segX = 6;
  const segZ = 5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const emitGrid = (isTop: boolean) => {
    const baseIdx = positions.length / 3;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0 = root/joint, 1 = tip
      const x = side * u * span;
      const chord = THREE.MathUtils.lerp(rootChord, tipChord, Math.pow(u, 0.92));
      const leZ = Math.sin(u * Math.PI * 0.5) * 0.08 * rootChord - u * sweepZ;
      // Subtle natural gull-like camber arch along wingspan
      const archY = Math.sin(u * Math.PI) * thickness * 0.65;
      const localThick = thickness * THREE.MathUtils.lerp(1.0, 0.28, u);

      for (let iz = 0; iz <= segZ; iz++) {
        const v = iz / segZ; // 0 = leading edge, 1 = trailing edge
        const z = leZ - v * chord;
        // NACA-inspired airfoil camber & thickness envelope
        const camber = Math.sin(v * Math.PI) * localThick * 0.55;
        const halfT =
          localThick *
          (1.4 * Math.sqrt(Math.max(v, 0.001)) - 0.95 * v - 0.45 * v * v);
        const y = archY + camber + (isTop ? halfT : -halfT * 0.52);

        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const row = segZ + 1;
    for (let ix = 0; ix < segX; ix++) {
      for (let iz = 0; iz < segZ; iz++) {
        const a = baseIdx + ix * row + iz;
        const b = a + row;
        const c = b + 1;
        const d = a + 1;
        const flip = (isTop && side === -1) || (!isTop && side === 1);
        if (flip) {
          indices.push(a, c, b, a, d, c);
        } else {
          indices.push(a, b, c, a, c, d);
        }
      }
    }
  };

  emitGrid(true);
  emitGrid(false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a fanned multi-feather tail geometry (curved wedge of feathers)
 */
function makeFannedTailGeometry(
  length: number,
  baseWidth: number,
  tipWidth: number,
  forkDepth = 0,
): THREE.BufferGeometry {
  const segX = 6;
  const segZ = 3;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const v = iz / segZ; // 0 = rump base, 1 = feather tips
    const w = THREE.MathUtils.lerp(baseWidth, tipWidth, v);
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0..1 across fan
      const sx = (u - 0.5) * w;
      const edgeNorm = Math.abs(u - 0.5) * 2; // 0 center, 1 outer edge
      // Rounded fan tip or forked red-kite tail notch
      const tipCurve =
        forkDepth > 0
          ? -edgeNorm * forkDepth * v
          : (1 - edgeNorm * edgeNorm) * length * 0.14 * v;
      const sz = -v * length - tipCurve;
      const camberY = (1 - edgeNorm * edgeNorm) * 0.035 * (1 - v * 0.4) - v * 0.02;
      positions.push(sx, camberY, sz);
      uvs.push(u, v);
    }
  }
  const row = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row + 1;
      const d = a + row;
      indices.push(a, c, b, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth aerodynamic bird fuselage LatheGeometry aligned along +Z (beak direction)
 */
function makeBirdBodyGeometry(length: number, radius: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.004, -length * 0.52), // tail base
    new THREE.Vector2(radius * 0.34, -length * 0.38),
    new THREE.Vector2(radius * 0.62, -length * 0.2),
    new THREE.Vector2(radius * 0.88, -length * 0.02),
    new THREE.Vector2(radius * 1.0, length * 0.14), // broad chest / shoulders
    new THREE.Vector2(radius * 0.92, length * 0.28),
    new THREE.Vector2(radius * 0.64, length * 0.4), // neck base
    new THREE.Vector2(radius * 0.42, length * 0.48),
    new THREE.Vector2(0.004, length * 0.52),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.rotateX(Math.PI / 2);
  // Subtle dorsoventral flattening so chest looks deep while back is sleek
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    pos.setXYZ(i, px * 0.92, py < 0 ? py * 1.06 : py * 0.78, pz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an articulated, multi-part realistic Iberian raptor (Eagle or Red Kite)
 * facing +Z, left wing +X, right wing -X.
 */
interface ArticulatedBirdRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  innerWingL: THREE.Group;
  outerWingL: THREE.Group;
  innerWingR: THREE.Group;
  outerWingR: THREE.Group;
  fingerTipsL: THREE.Group;
  fingerTipsR: THREE.Group;
}

function createRaptorRig(
  species: 'eagle' | 'kite',
  scale: number,
  isSoftwareGl: boolean,
): ArticulatedBirdRig {
  const tex = getFeatherTextures();
  const isKite = species === 'kite';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isKite ? 0xc28159 : 0xffffff,
    map: tex.eagleBodyMap,
    roughnessMap: tex.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });
  const mantleMat = new THREE.MeshStandardMaterial({
    color: isKite ? 0xa35a30 : 0x8f6b43,
    map: tex.eagleBodyMap,
    roughness: 0.88,
    metalness: 0.02,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    map: isKite ? tex.kiteWingMap : tex.eagleWingMap,
    normalMap: tex.eagleWingNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: tex.roughnessMap,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const fingerMat = new THREE.MeshStandardMaterial({
    map: tex.eagleFingerMap,
    roughness: 0.88,
    metalness: 0.02,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    map: isKite ? tex.kiteTailMap : tex.eagleTailMap,
    roughnessMap: tex.roughnessMap,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const cereMat = new THREE.MeshStandardMaterial({ color: 0xe6b434, roughness: 0.45 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.32, metalness: 0.15 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0b0a09, roughness: 0.08, metalness: 0.1 });
  const talonMat = new THREE.MeshStandardMaterial({ color: 0xc29838, roughness: 0.58 });

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // 1. Primary aerodynamic fuselage body
  const bodyMesh = new THREE.Mesh(makeBirdBodyGeometry(1.18, 0.19), bodyMat);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyGroup.add(bodyMesh);

  // Subtle sculpted upper shoulder mantle (golden-brown nape patch like Águila Imperial)
  const mantle = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8), mantleMat);
  mantle.scale.set(1.12, 0.58, 1.65);
  mantle.position.set(0, 0.075, 0.24);
  bodyGroup.add(mantle);

  // 2. Articulated Head, Brow Ridge, Hooked Beak & Glossy Eyes
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.045, 0.52);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), mantleMat);
  skull.scale.set(0.9, 0.84, 1.32);
  headGroup.add(skull);

  // Yellow raptor cere (fleshy nose band)
  const cere = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.056, 0.08, 7), cereMat);
  cere.rotation.x = Math.PI / 2;
  cere.position.set(0, -0.005, 0.14);
  headGroup.add(cere);

  // Curved hooked upper beak (TubeGeometry)
  const beakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.004, 0.16),
    new THREE.Vector3(0, -0.005, 0.24),
    new THREE.Vector3(0, -0.058, 0.268),
  ]);
  const beakMesh = new THREE.Mesh(new THREE.TubeGeometry(beakCurve, 6, 0.022, 5, false), beakMat);
  headGroup.add(beakMesh);

  // Glossy dark eyes + subtle raptor supraorbital brow ridges
  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 6), eyeMat);
    eye.position.set(s * 0.082, 0.02, 0.068);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.08), mantleMat);
    brow.position.set(s * 0.08, 0.04, 0.065);
    brow.rotation.z = s * -0.2;
    headGroup.add(eye, brow);
  }
  bodyGroup.add(headGroup);

  // 3. Tucked aerodynamic legs/talons beneath rump
  for (const s of [-1, 1] as const) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.016, 0.22, 5), talonMat);
    leg.rotation.x = Math.PI * 0.44;
    leg.position.set(s * 0.068, -0.1, -0.34);
    bodyGroup.add(leg);
  }

  // 4. Fanned multi-feather tail (forked for Red Kite, broad rounded fan for Eagle)
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.02, -0.46);
  const tailMesh = new THREE.Mesh(
    makeFannedTailGeometry(isKite ? 0.88 : 0.72, 0.19, isKite ? 0.78 : 0.86, isKite ? 0.24 : 0),
    tailMat,
  );
  tailMesh.castShadow = !isSoftwareGl;
  tailGroup.add(tailMesh);
  bodyGroup.add(tailGroup);

  // 5. Two-joint articulated cambered wings (shoulder -> wrist/carpal -> slotted finger primaries)
  const buildWingSide = (side: 1 | -1) => {
    const innerSpan = isKite ? 0.78 : 0.84;
    const outerSpan = isKite ? 0.78 : 0.86;

    const innerWing = new THREE.Group();
    innerWing.position.set(side * 0.13, 0.055, 0.14);

    const innerMesh = new THREE.Mesh(
      makeCamberedWingGeometry(innerSpan, 0.62, 0.54, -0.09, 0.075, side),
      wingMat,
    );
    innerMesh.castShadow = !isSoftwareGl;
    innerWing.add(innerMesh);

    const outerWing = new THREE.Group();
    outerWing.position.set(side * (innerSpan - 0.03), 0.015, 0.075);

    const outerMesh = new THREE.Mesh(
      makeCamberedWingGeometry(outerSpan, 0.53, 0.26, 0.22, 0.048, side),
      wingMat,
    );
    outerMesh.castShadow = !isSoftwareGl;
    outerWing.add(outerMesh);

    // Individual slotted primary finger feathers fanning out from the wingtip!
    const fingerTips = new THREE.Group();
    fingerTips.position.set(side * (outerSpan - 0.05), 0.0, -0.22);
    const fingerGeo = new THREE.PlaneGeometry(0.42, 0.11);
    fingerGeo.translate(0.18, 0, 0);
    const fingerCount = 5;
    for (let f = 0; f < fingerCount; f++) {
      const frac = f / (fingerCount - 1);
      const blade = new THREE.Mesh(fingerGeo, fingerMat);
      blade.rotation.x = -Math.PI / 2;
      // Fan fingers progressively backward and curve subtly upward (wingtip vortex curl)
      const fanAngle = THREE.MathUtils.lerp(-0.18, 0.92, frac);
      const curl = THREE.MathUtils.lerp(0.24, 0.05, frac);
      blade.rotation.z = side === 1 ? fanAngle : Math.PI - fanAngle;
      blade.rotation.y = side === 1 ? -curl : curl;
      blade.position.set(side * (0.01 + (1 - frac) * 0.03), 0.015 + (1 - frac) * 0.025, 0.06 - frac * 0.16);
      blade.scale.set(THREE.MathUtils.lerp(0.92, 1.12, Math.sin(frac * Math.PI)), 1, 1);
      fingerTips.add(blade);
    }
    outerWing.add(fingerTips);
    innerWing.add(outerWing);
    bodyGroup.add(innerWing);

    return { innerWing, outerWing, fingerTips };
  };

  const wL = buildWingSide(1);
  const wR = buildWingSide(-1);

  return {
    root,
    bodyGroup,
    headGroup,
    tailGroup,
    innerWingL: wL.innerWing,
    outerWingL: wL.outerWing,
    innerWingR: wR.innerWing,
    outerWingR: wR.outerWing,
    fingerTipsL: wL.fingerTips,
    fingerTipsR: wR.fingerTips,
  };
}

/**
 * Smaller sculpted woodland pigeon / partridge for lively cohesive flocks
 */
interface FlockBirdRig {
  root: THREE.Group;
  wingL: THREE.Group;
  outerL: THREE.Group;
  wingR: THREE.Group;
  outerR: THREE.Group;
  tail: THREE.Mesh;
}

function createFlockBirdRig(scale: number): FlockBirdRig {
  const tex = getFeatherTextures();
  const bodyMat = new THREE.MeshStandardMaterial({
    map: tex.pigeonBodyMap,
    roughness: 0.88,
    metalness: 0.02,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    map: tex.pigeonWingMap,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x353d47,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const body = new THREE.Mesh(makeBirdBodyGeometry(0.46, 0.088), bodyMat);
  root.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.056, 7, 6), bodyMat);
  head.position.set(0, 0.032, 0.21);
  root.add(head);

  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.015, 0.065, 5),
    new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.4 }),
  );
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.028, 0.27);
  root.add(beak);

  const tail = new THREE.Mesh(makeFannedTailGeometry(0.28, 0.08, 0.24, 0), tailMat);
  tail.position.set(0, 0.006, -0.19);
  root.add(tail);

  const buildSmallWing = (side: 1 | -1) => {
    const inner = new THREE.Group();
    inner.position.set(side * 0.06, 0.025, 0.06);
    inner.add(new THREE.Mesh(makeCamberedWingGeometry(0.28, 0.22, 0.17, 0.05, 0.028, side), wingMat));

    const outer = new THREE.Group();
    outer.position.set(side * 0.27, 0.006, -0.02);
    outer.add(new THREE.Mesh(makeCamberedWingGeometry(0.32, 0.17, 0.045, 0.15, 0.018, side), wingMat));
    inner.add(outer);
    root.add(inner);
    return { inner, outer };
  };

  const wL = buildSmallWing(1);
  const wR = buildSmallWing(-1);

  return {
    root,
    wingL: wL.inner,
    outerL: wL.outer,
    wingR: wR.inner,
    outerR: wR.outer,
    tail,
  };
}

// ---------------------------------------------------------------------------
// Parametric smooth thermal soaring trajectories (multi-harmonic organic loops)
// ---------------------------------------------------------------------------
interface RaptorFlightState {
  rig: ArticulatedBirdRig;
  species: 'eagle' | 'kite';
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseAlt: number;
  altAmp: number;
  omega: number;
  phase: number;
  driftFreq: number;
  direction: 1 | -1;
  flapRate: number;
  glideBias: number;
}

function sampleRaptorPosition(f: RaptorFlightState, t: number, out: THREE.Vector3): THREE.Vector3 {
  const dir = f.direction;
  const a = t * f.omega * dir + f.phase;
  const driftA = t * f.driftFreq + f.phase * 1.7;

  // Center of thermal slowly drifts like a rising warm air column over the pine ridges
  const ox = f.cx + Math.sin(driftA * 0.72) * 3.8 + Math.cos(driftA * 0.31) * 1.9;
  const oz = f.cz + Math.cos(driftA * 0.58) * 3.2 + Math.sin(driftA * 0.27) * 1.6;

  // Gently sculpted non-circular soaring ellipse with organic cross-wind wobble
  const radMod = 1.0 + 0.18 * Math.sin(a * 1.6 + f.phase) + 0.09 * Math.cos(driftA * 1.1);
  const x = ox + Math.cos(a) * f.rx * radMod;
  const z = oz + Math.sin(a) * f.rz * (2.0 - radMod * 0.75);

  // Rising thermal climbing waves + long sweeping shallow dives
  const y =
    f.baseAlt +
    Math.sin(t * (f.omega * 0.68) + f.phase * 1.3) * f.altAmp +
    Math.sin(t * (f.omega * 1.45) + f.phase * 0.5) * (f.altAmp * 0.28);

  return out.set(x, y, z);
}

interface FlockMember {
  rig: FlockBirdRig;
  offX: number;
  offY: number;
  offZ: number;
  phase: number;
  speedJitter: number;
  flapFreq: number;
}

function sampleFlockCenter(t: number, out: THREE.Vector3): THREE.Vector3 {
  // Wide figure-8 sweep passing directly across the hunting preserve clearing & cabin sky
  const a = t * 0.21;
  const x = Math.sin(a) * 20.5 + Math.cos(a * 0.5) * 4.5;
  const z = Math.sin(a * 2.0) * 11.5 - 2.0 + Math.sin(a * 0.35) * 3.5;
  const y = 11.8 + Math.sin(t * 0.42) * 2.8 + Math.cos(t * 0.19) * 1.6;
  return out.set(x, y, z);
}

export interface HuntingBirdsSystem {
  group: THREE.Group;
  animate: (elapsed: number) => void;
}

/**
 * Builds the complete realistic Hunting Preserve avian system:
 *  - 5 soaring Iberian birds of prey (3 Eagles + 2 Red Kites) with 2-joint cambered wings,
 *    slotted primary finger feathers, fanned tails, hooked beaks, and thermal flap-glide aerodynamics.
 *  - 1 cohesive undulating flock of 14 wood pigeons / partridges sweeping across the preserve sky.
 */
export function createHuntingBirdsSystem(isSoftwareGl = false): HuntingBirdsSystem {
  const group = new THREE.Group();
  group.name = 'hunting-birds-system';

  // --- 1. Soaring Iberian Eagles & Red Kites ---
  const raptorSpecs: Omit<RaptorFlightState, 'rig'>[] = [
    // Majestic flagship Iberian Imperial Eagle circling over the clearing
    {
      species: 'eagle',
      cx: 0,
      cz: -1,
      rx: 10.5,
      rz: 8.6,
      baseAlt: 14.8,
      altAmp: 2.3,
      omega: 0.33,
      phase: 0.2,
      driftFreq: 0.11,
      direction: 1,
      flapRate: 3.1,
      glideBias: 0.52,
    },
    // Second wide-ranging Eagle riding a higher thermal
    {
      species: 'eagle',
      cx: 4.5,
      cz: -4.0,
      rx: 14.5,
      rz: 11.5,
      baseAlt: 18.2,
      altAmp: 2.6,
      omega: 0.27,
      phase: 2.4,
      driftFreq: 0.08,
      direction: -1,
      flapRate: 2.8,
      glideBias: 0.62,
    },
    // Low patrolling Eagle gliding close over the cabin clearing
    {
      species: 'eagle',
      cx: -3.5,
      cz: 2.5,
      rx: 8.2,
      rz: 6.8,
      baseAlt: 12.2,
      altAmp: 1.5,
      omega: 0.39,
      phase: 4.1,
      driftFreq: 0.14,
      direction: 1,
      flapRate: 3.3,
      glideBias: 0.44,
    },
    // Agile Red Kite (Milvus milvus) with forked tail banking gracefully
    {
      species: 'kite',
      cx: -5.5,
      cz: -2.0,
      rx: 11.8,
      rz: 9.2,
      baseAlt: 13.6,
      altAmp: 2.0,
      omega: 0.44,
      phase: 1.25,
      driftFreq: 0.16,
      direction: -1,
      flapRate: 3.8,
      glideBias: 0.48,
    },
    // Second Red Kite sweeping higher over the northern pine ridge
    {
      species: 'kite',
      cx: 6.0,
      cz: 4.0,
      rx: 13.0,
      rz: 10.2,
      baseAlt: 16.5,
      altAmp: 2.2,
      omega: 0.37,
      phase: 3.55,
      driftFreq: 0.13,
      direction: 1,
      flapRate: 3.6,
      glideBias: 0.56,
    },
  ];

  const raptors: RaptorFlightState[] = raptorSpecs.map((spec, idx) => {
    const scale = spec.species === 'eagle' ? 1.12 + (idx % 2) * 0.14 : 0.94 + (idx % 2) * 0.1;
    const rig = createRaptorRig(spec.species, scale, isSoftwareGl);
    group.add(rig.root);
    return { ...spec, rig };
  });

  // --- 2. Cohesive Wood Pigeon / Partridge Flock (14 birds in loose undulating V/ribbon) ---
  const flock: FlockMember[] = [];
  const flockCount = 14;
  for (let i = 0; i < flockCount; i++) {
    const rank = Math.ceil(i / 2);
    const side = i === 0 ? 0 : i % 2 === 0 ? 1 : -1;
    const jx = (hash2(i, 1.3) - 0.5) * 1.1;
    const jy = (hash2(i, 2.7) - 0.5) * 0.95;
    const jz = (hash2(i, 4.1) - 0.5) * 1.0;

    // Classic asymmetric hunting flock chevron/ribbon formation
    const offX = side * rank * 0.95 + jx;
    const offY = rank * 0.14 + jy;
    const offZ = -rank * 0.72 + jz;

    const rig = createFlockBirdRig(0.95 + hash2(i, 9.2) * 0.28);
    group.add(rig.root);
    flock.push({
      rig,
      offX,
      offY,
      offZ,
      phase: i * 0.73,
      speedJitter: 0.045 * (hash2(i, 5.5) - 0.5),
      flapFreq: 10.5 + hash2(i, 7.7) * 2.2,
    });
  }

  // --- Real-time kinematic animation driver ---
  const dtSample = 0.08;
  const animate = (elapsed: number) => {
    // 1. Update soaring Iberian Raptors
    for (let i = 0; i < raptors.length; i++) {
      const r = raptors[i];
      sampleRaptorPosition(r, elapsed, _pos);
      sampleRaptorPosition(r, elapsed - dtSample, _prev);
      sampleRaptorPosition(r, elapsed + dtSample, _next);

      _vel.subVectors(_next, _prev).multiplyScalar(0.5 / dtSample);
      _acc
        .copy(_next)
        .addScaledVector(_pos, -2.0)
        .add(_prev)
        .multiplyScalar(1 / (dtSample * dtSample));

      const hSpeed = Math.max(0.001, Math.hypot(_vel.x, _vel.z));
      const yaw = Math.atan2(_vel.x, _vel.z);
      const pitch = -Math.atan2(_vel.y, hSpeed);

      // True lateral centripetal acceleration -> realistic aerodynamic bank angle!
      // When heading +Z, +X is the bird's LEFT wing: positive crossY => turning LEFT => negative roll Z dips LEFT wing down
      const crossY = _vel.z * _acc.x - _vel.x * _acc.z;
      const curvature = crossY / Math.max(0.5, hSpeed * hSpeed);
      const targetBank = THREE.MathUtils.clamp(-curvature * 1.45, -0.68, 0.68);

      // Flap-vs-Glide aerodynamics: birds flap strongly while climbing & burst periodically; glide flat/dihedral when soaring
      const climbFactor = THREE.MathUtils.clamp((_vel.y + 0.15) * 0.9, 0, 1);
      const burstWave = Math.sin(elapsed * 0.62 + r.phase * 1.9);
      const wantsFlap = climbFactor > 0.36 || burstWave > r.glideBias;
      // Smooth envelope (never snaps abruptly between flapping and gliding)
      const flapBlend = THREE.MathUtils.clamp(
        (wantsFlap ? 1.0 : 0.0) * 0.8 + climbFactor * 0.55 + Math.max(0, burstWave - (r.glideBias - 0.18)) * 2.2,
        0,
        1,
      );

      // Articulated 2-joint wingstroke with wrist phase lag (realistic figure-8 recovery stroke!)
      const strokePhase = elapsed * r.flapRate + r.phase * 2.3;
      // Asymmetric stroke: faster deeper power downstroke, slightly slower tucked upstroke
      const rawSin = Math.sin(strokePhase);
      const strokeAsym = rawSin - 0.22 * Math.sin(strokePhase * 2.0);
      const innerFlap = flapBlend * strokeAsym * 0.48;
      // Slight soaring dihedral angle (+0.11 rad upward V) + tiny thermal micro-flutter when gliding
      const thermalDihedral = (1 - flapBlend) * (0.11 + Math.sin(elapsed * 1.7 + r.phase) * 0.028);
      const innerAngle = innerFlap + thermalDihedral;

      // Outer wing (wrist joint) lags ~0.95 rad behind the shoulder and folds downward slightly on upstroke
      const wristLag = Math.sin(strokePhase - 0.95);
      const outerFlex = flapBlend * wristLag * 0.42;
      const tipLift = (1 - flapBlend) * (0.1 + Math.sin(elapsed * 2.3 + r.phase * 3) * 0.02);
      const outerAngle = outerFlex + tipLift;

      // Subtle wrist sweep back on fast glides/dives and forward on deep climbing flaps
      const wristSweep =
        (1 - flapBlend) * THREE.MathUtils.clamp(-_vel.y * 0.14, -0.06, 0.24) +
        flapBlend * Math.sin(strokePhase - 0.5) * 0.12;

      // Newton's 3rd law: body subtly rises on downstroke and dips gently on upstroke!
      const bodyHeave = flapBlend * -strokeAsym * 0.07;

      r.rig.root.position.set(_pos.x, _pos.y + bodyHeave, _pos.z);
      r.rig.root.rotation.order = 'YXZ';
      r.rig.root.rotation.set(pitch, yaw, targetBank);

      // Apply left/right wing joints (+X innerWingL lifts up on +rotation.z; -X innerWingR lifts up on -rotation.z)
      r.rig.innerWingL.rotation.z = innerAngle;
      r.rig.outerWingL.rotation.z = outerAngle;
      r.rig.outerWingL.rotation.y = -wristSweep;
      r.rig.fingerTipsL.rotation.z = (1 - flapBlend) * 0.14 + Math.max(0, -strokeAsym) * flapBlend * 0.12;

      r.rig.innerWingR.rotation.z = -innerAngle;
      r.rig.outerWingR.rotation.z = -outerAngle;
      r.rig.outerWingR.rotation.y = wristSweep;
      r.rig.fingerTipsR.rotation.z = -((1 - flapBlend) * 0.14 + Math.max(0, -strokeAsym) * flapBlend * 0.12);

      // Dynamic tail steering: twists slightly into turns & fans wider while banking/gliding
      const tailFan = 0.9 + Math.min(0.42, Math.abs(targetBank) * 0.55) + (1 - flapBlend) * 0.08;
      r.rig.tailGroup.scale.set(tailFan, 1, 1);
      r.rig.tailGroup.rotation.z = targetBank * 0.45;
      r.rig.tailGroup.rotation.x = THREE.MathUtils.clamp(_vel.y * 0.18, -0.22, 0.2);

      // Subtle curious head scanning looking down toward the forest floor while soaring
      r.rig.headGroup.rotation.y = Math.sin(elapsed * 0.9 + r.phase * 3.1) * 0.26 * (1 - flapBlend * 0.4);
      r.rig.headGroup.rotation.x = 0.12 + Math.sin(elapsed * 0.65 + r.phase) * 0.08;
    }

    // 2. Update cohesive Wood Pigeon / Partridge Flock (bounding flight + undulating waves)
    sampleFlockCenter(elapsed, _pos);
    sampleFlockCenter(elapsed - dtSample, _prev);
    sampleFlockCenter(elapsed + dtSample, _next);

    _vel.subVectors(_next, _prev).multiplyScalar(0.5 / dtSample);
    _acc
      .copy(_next)
      .addScaledVector(_pos, -2.0)
      .add(_prev)
      .multiplyScalar(1 / (dtSample * dtSample));

    const flockHSpeed = Math.max(0.001, Math.hypot(_vel.x, _vel.z));
    const flockYaw = Math.atan2(_vel.x, _vel.z);
    const flockPitch = -Math.atan2(_vel.y, flockHSpeed);
    const cosY = Math.cos(flockYaw);
    const sinY = Math.sin(flockYaw);
    const fCrossY = _vel.z * _acc.x - _vel.x * _acc.z;
    const fBank = THREE.MathUtils.clamp(-(fCrossY / Math.max(0.5, flockHSpeed * flockHSpeed)) * 1.25, -0.75, 0.75);

    for (let i = 0; i < flock.length; i++) {
      const m = flock[i];
      // Organic breathing/drifting inside the flock formation so it looks truly alive
      const swayX = m.offX + Math.sin(elapsed * 0.95 + m.phase) * 0.45;
      const swayY = m.offY + Math.sin(elapsed * 1.35 + m.phase * 1.4) * 0.35;
      const swayZ = m.offZ + Math.cos(elapsed * 0.8 + m.phase + m.speedJitter * 10) * 0.4;

      // Rotate local formation offset by flock heading
      const wx = _pos.x + swayX * cosY + swayZ * sinY;
      const wz = _pos.z - swayX * sinY + swayZ * cosY;
      const wy = _pos.y + swayY;

      // Signature pigeon/thrush bounding flight: rapid wingbeat bursts alternating with brief swept glides
      const cycle = Math.sin(elapsed * 1.55 + m.phase * 0.55);
      const isBurst = cycle > -0.25;
      const flap = isBurst ? Math.sin(elapsed * m.flapFreq + m.phase * 2.1) : 0;
      const innerA = isBurst ? flap * 0.72 : -0.18;
      const outerA = isBurst ? Math.sin(elapsed * m.flapFreq + m.phase * 2.1 - 0.75) * 0.52 : -0.1;

      m.rig.root.position.set(wx, wy + (isBurst ? -flap * 0.04 : -0.02), wz);
      m.rig.root.rotation.order = 'YXZ';
      m.rig.root.rotation.set(
        flockPitch + Math.sin(elapsed * 1.35 + m.phase * 1.4) * 0.1,
        flockYaw + Math.sin(elapsed * 0.7 + m.phase) * 0.07,
        fBank + Math.sin(elapsed * 1.2 + m.phase) * 0.1,
      );

      m.rig.wingL.rotation.z = innerA;
      m.rig.outerL.rotation.z = outerA;
      m.rig.wingR.rotation.z = -innerA;
      m.rig.outerR.rotation.z = -outerA;
      m.rig.tail.scale.set(isBurst ? 1.0 : 0.78, 1, 1);
    }
  };

  // Run one frame at t=0 so birds start cleanly positioned on their trajectories
  animate(0);

  return { group, animate };
}
