import * as THREE from 'three';
import { getLakeGroundHeight, getLakeShoreRadius, sampleLakeWave } from './fishingLake3D.ts';
import { LAKE_EVENT_DURATION_SEC, type LakeEventKind } from './fishingRandomEvents.ts';

export interface LakeEventCallbacks {
  addRipple: (x: number, z: number, amp: number) => void;
  emitSplash: (x: number, y: number, z: number, count: number, spread: number, upSpeed: number, size: number, life: number) => void;
}

export interface LakeEventAtmosphere {
  /** 0..1 blend weight for active event mood shift */
  strength: number;
  fogColor: THREE.Color;
  fogDensityBoost: number;
  sunIntensityMul: number;
  hemiIntensityMul: number;
  /** Subtle dread edge vignette opacity (0..0.48) */
  vignetteOpacity: number;
  vignetteTint: 'abyss' | 'mist' | 'slender' | null;
}

export interface LakeRandomEventsManager {
  trigger: (kind: LakeEventKind, boatX: number, boatZ: number, yaw: number, elapsed: number) => void;
  stop: () => void;
  update: (dt: number, elapsed: number, boatX: number, boatZ: number, yaw: number, bossAmt: number) => void;
  getActiveKind: () => LakeEventKind | null;
  getAtmosphereOverlay: () => LakeEventAtmosphere;
  dispose: () => void;
}

function seededRand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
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

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repX = 1,
  repY = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repX, repY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function clampInsideDeepWater(x: number, z: number, margin: number): [number, number] {
  const sr = Math.max(14, getLakeShoreRadius(x, z) - margin);
  const d = Math.hypot(x, z);
  if (d > sr && d > 0.001) {
    const s = sr / d;
    return [x * s, z * s];
  }
  return [x, z];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Reusable zero-GC continuous dynamic lofted tube mesh.
 * Eliminates ALL segment seams, gaps, and banding on curved tentacles, necks & shadow tendrils!
 */
interface DynamicTube {
  geo: THREE.BufferGeometry;
  posAttr: THREE.BufferAttribute;
  mesh: THREE.Mesh;
  rings: number;
  radial: number;
  centers: THREE.Vector3[];
  radii: number[];
  sxArr: number[];
  szArr: number[];
  tangents: THREE.Vector3[];
  normals: THREE.Vector3[];
  binormals: THREE.Vector3[];
  updateFromCenters: (recomputeNormals?: boolean) => void;
}

function createDynamicTube(
  rings: number,
  radial: number,
  material: THREE.Material,
  uvScaleU = 1,
  uvScaleV = 1,
  radiusProfile: (t: number) => number,
  scaleXProfile?: (t: number) => number,
  scaleZProfile?: (t: number) => number,
): DynamicTube {
  const verts = (rings + 1) * (radial + 1);
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const v = i / rings;
    for (let j = 0; j <= radial; j++) {
      const u = j / radial;
      const vi = i * (radial + 1) + j;
      uvs[vi * 2] = u * uvScaleU;
      uvs[vi * 2 + 1] = v * uvScaleV;
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = (i + 1) * (radial + 1) + j;
      const c = (i + 1) * (radial + 1) + (j + 1);
      const d = i * (radial + 1) + (j + 1);
      indices.push(a, d, b, d, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const centers = Array.from({ length: rings + 1 }, () => new THREE.Vector3());
  const radii = Array.from({ length: rings + 1 }, (_, i) => radiusProfile(i / rings));
  const sxArr = Array.from({ length: rings + 1 }, (_, i) => (scaleXProfile ? scaleXProfile(i / rings) : 1));
  const szArr = Array.from({ length: rings + 1 }, (_, i) => (scaleZProfile ? scaleZProfile(i / rings) : 1));
  const tangents = Array.from({ length: rings + 1 }, () => new THREE.Vector3(0, 1, 0));
  const normals = Array.from({ length: rings + 1 }, () => new THREE.Vector3(1, 0, 0));
  const binormals = Array.from({ length: rings + 1 }, () => new THREE.Vector3(0, 0, 1));

  const _prevT = new THREE.Vector3();
  const _axis = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _refUp = new THREE.Vector3(0, 0, 1);
  const _altUp = new THREE.Vector3(1, 0, 0);

  const updateFromCenters = (recomputeNormals = true) => {
    // Compute smooth tangents along spine
    for (let i = 0; i <= rings; i++) {
      const tVec = tangents[i];
      if (i === 0) tVec.subVectors(centers[1], centers[0]);
      else if (i === rings) tVec.subVectors(centers[rings], centers[rings - 1]);
      else tVec.subVectors(centers[i + 1], centers[i - 1]);
      if (tVec.lengthSq() < 1e-8) tVec.set(0, 1, 0);
      else tVec.normalize();
    }

    // Parallel-transport frame (twist-free, zero flipping!)
    const t0 = tangents[0];
    const up = Math.abs(t0.dot(_refUp)) > 0.9 ? _altUp : _refUp;
    normals[0].crossVectors(up, t0).normalize();
    binormals[0].crossVectors(t0, normals[0]).normalize();

    for (let i = 1; i <= rings; i++) {
      _prevT.copy(tangents[i - 1]);
      const ti = tangents[i];
      const dot = THREE.MathUtils.clamp(_prevT.dot(ti), -1, 1);
      if (dot < 0.99999) {
        _axis.crossVectors(_prevT, ti);
        if (_axis.lengthSq() > 1e-8) {
          _axis.normalize();
          _quat.setFromAxisAngle(_axis, Math.acos(dot));
          normals[i].copy(normals[i - 1]).applyQuaternion(_quat).normalize();
        } else {
          normals[i].copy(normals[i - 1]);
        }
      } else {
        normals[i].copy(normals[i - 1]);
      }
      binormals[i].crossVectors(ti, normals[i]).normalize();
    }

    const arr = posAttr.array as Float32Array;
    for (let i = 0; i <= rings; i++) {
      const c = centers[i];
      const r = radii[i];
      const sx = sxArr[i];
      const sz = szArr[i];
      const n = normals[i];
      const b = binormals[i];
      for (let j = 0; j <= radial; j++) {
        const ang = (j / radial) * Math.PI * 2;
        const ca = Math.cos(ang) * r * sx;
        const sa = Math.sin(ang) * r * sz;
        const vi = (i * (radial + 1) + j) * 3;
        arr[vi] = c.x + n.x * ca + b.x * sa;
        arr[vi + 1] = c.y + n.y * ca + b.y * sa;
        arr[vi + 2] = c.z + n.z * ca + b.z * sa;
      }
    }
    posAttr.needsUpdate = true;
    if (recomputeNormals) geo.computeVertexNormals();
    geo.computeBoundingSphere();
  };

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  return {
    geo,
    posAttr,
    mesh,
    rings,
    radial,
    centers,
    radii,
    sxArr,
    szArr,
    tangents,
    normals,
    binormals,
    updateFromCenters,
  };
}

/** Procedural PBR textures for wet abyssal Kraken cephalopod skin. */
function buildKrakenTextures(maxAnisotropy: number) {
  const S = 512;
  const rnd = seededRand(90211);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);
  const [rC, r] = makeCanvas(S, S);

  const grad = a.createLinearGradient(0, 0, S, 0);
  grad.addColorStop(0.0, '#1d1223');
  grad.addColorStop(0.28, '#2d1a33');
  grad.addColorStop(0.55, '#4b2030');
  grad.addColorStop(0.78, '#7a333c');
  grad.addColorStop(1.0, '#1d1223');
  a.fillStyle = grad;
  a.fillRect(0, 0, S, S);

  b.fillStyle = '#808080';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#383838';
  r.fillRect(0, 0, S, S);

  for (let i = 0; i < 64; i++) {
    const x = rnd() * S;
    const w = 3 + rnd() * 10;
    a.fillStyle = rnd() > 0.45 ? 'rgba(18, 9, 24, 0.24)' : 'rgba(155, 62, 72, 0.16)';
    a.fillRect(x, 0, w, S);
    b.fillStyle = rnd() > 0.5 ? 'rgba(215, 215, 215, 0.24)' : 'rgba(50, 50, 50, 0.24)';
    b.fillRect(x, 0, w * 0.7, S);
  }

  for (let i = 0; i < 580; i++) {
    const cx = rnd() * S;
    const cy = rnd() * S;
    const rad = 2 + rnd() * 15;
    const tone = rnd();
    a.fillStyle =
      tone < 0.5
        ? `rgba(14, 18, 28, ${0.15 + rnd() * 0.26})`
        : tone < 0.85
          ? `rgba(135, 48, 66, ${0.12 + rnd() * 0.22})`
          : `rgba(42, 118, 126, ${0.12 + rnd() * 0.18})`;
    a.beginPath();
    a.arc(cx, cy, rad, 0, Math.PI * 2);
    a.fill();

    const bg = b.createRadialGradient(cx, cy, 0, cx, cy, rad);
    bg.addColorStop(0, tone < 0.65 ? 'rgba(235,235,235,0.4)' : 'rgba(30,30,30,0.35)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    b.fillStyle = bg;
    b.beginPath();
    b.arc(cx, cy, rad, 0, Math.PI * 2);
    b.fill();

    r.fillStyle = tone < 0.55 ? 'rgba(22,22,22,0.4)' : 'rgba(110,110,110,0.28)';
    r.beginPath();
    r.arc(cx, cy, rad * 1.15, 0, Math.PI * 2);
    r.fill();
  }

  return {
    map: configureTexture(aC, true, maxAnisotropy, 1, 2.2),
    bumpMap: configureTexture(bC, false, maxAnisotropy, 1, 2.2),
    roughnessMap: configureTexture(rC, false, maxAnisotropy, 1, 2.2),
  };
}

/** Procedural PBR textures for ancient moss-slate Loch Ness plesiosaur skin. */
function buildNessieTextures(maxAnisotropy: number) {
  const S = 512;
  const rnd = seededRand(44109);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);
  const [rC, r] = makeCanvas(S, S);

  // Seamless dorsal-to-ventral dark moss-olive hide
  const grad = a.createLinearGradient(0, 0, S, 0);
  grad.addColorStop(0.0, '#1e2b26');
  grad.addColorStop(0.28, '#2b3d33');
  grad.addColorStop(0.55, '#3b4b3d');
  grad.addColorStop(0.82, '#2a3931');
  grad.addColorStop(1.0, '#1e2b26');
  a.fillStyle = grad;
  a.fillRect(0, 0, S, S);

  b.fillStyle = '#787878';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#525252';
  r.fillRect(0, 0, S, S);

  // Subtle organic skin folds
  for (let y = 0; y < S; y += 26) {
    a.strokeStyle = 'rgba(12, 20, 16, 0.22)';
    a.lineWidth = 2.5 + rnd() * 2.5;
    a.beginPath();
    a.moveTo(0, y);
    a.bezierCurveTo(S * 0.3, y + (rnd() - 0.5) * 9, S * 0.7, y + (rnd() - 0.5) * 9, S, y);
    a.stroke();

    b.strokeStyle = 'rgba(38, 38, 38, 0.42)';
    b.lineWidth = 3.5;
    b.beginPath();
    b.moveTo(0, y);
    b.bezierCurveTo(S * 0.3, y + (rnd() - 0.5) * 9, S * 0.7, y + (rnd() - 0.5) * 9, S, y);
    b.stroke();
  }

  // Dense mottled pebble-scale osteoderms
  for (let i = 0; i < 1800; i++) {
    const cx = rnd() * S;
    const cy = rnd() * S;
    const rx = 2.2 + rnd() * 4.8;
    const ry = rx * (0.68 + rnd() * 0.52);
    const v = rnd();
    a.fillStyle =
      v < 0.38
        ? 'rgba(18, 28, 24, 0.32)'
        : v < 0.8
          ? 'rgba(62, 82, 66, 0.26)'
          : 'rgba(122, 120, 88, 0.22)';
    a.beginPath();
    a.ellipse(cx, cy, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
    a.fill();

    b.fillStyle = v > 0.32 ? 'rgba(225,225,225,0.48)' : 'rgba(55,55,55,0.38)';
    b.beginPath();
    b.ellipse(cx, cy, rx * 0.85, ry * 0.85, rnd() * Math.PI, 0, Math.PI * 2);
    b.fill();

    r.fillStyle = v > 0.5 ? 'rgba(34,34,34,0.42)' : 'rgba(122,122,122,0.28)';
    r.beginPath();
    r.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    r.fill();
  }

  return {
    map: configureTexture(aC, true, maxAnisotropy, 1, 2.0),
    bumpMap: configureTexture(bC, false, maxAnisotropy, 1, 2.0),
    roughnessMap: configureTexture(rC, false, maxAnisotropy, 1, 2.0),
  };
}

/** Procedural PBR textures for Slenderman's tailored dark charcoal wool suit. */
function buildSuitWoolTextures(maxAnisotropy: number) {
  const S = 256;
  const rnd = seededRand(66613);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);
  const [rC, r] = makeCanvas(S, S);

  a.fillStyle = '#0c0d11';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#c4c4c4';
  r.fillRect(0, 0, S, S);

  for (let i = -S; i < S * 2; i += 4) {
    a.strokeStyle = i % 8 === 0 ? 'rgba(26, 29, 36, 0.35)' : 'rgba(4, 5, 7, 0.35)';
    a.lineWidth = 1.5;
    a.beginPath();
    a.moveTo(i, 0);
    a.lineTo(i + S, S);
    a.stroke();

    b.strokeStyle = i % 8 === 0 ? 'rgba(175,175,175,0.35)' : 'rgba(92,92,92,0.35)';
    b.beginPath();
    b.moveTo(i, 0);
    b.lineTo(i + S, S);
    b.stroke();
  }

  for (let x = 0; x < S; x += 28) {
    a.fillStyle = 'rgba(44, 48, 56, 0.25)';
    a.fillRect(x, 0, 1, S);
  }

  for (let i = 0; i < 650; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    r.fillStyle = rnd() > 0.5 ? 'rgba(165,165,165,0.22)' : 'rgba(220,220,220,0.22)';
    r.fillRect(x, y, 2, 2);
  }

  return {
    map: configureTexture(aC, true, maxAnisotropy, 2, 3),
    bumpMap: configureTexture(bC, false, maxAnisotropy, 2, 3),
    roughnessMap: configureTexture(rC, false, maxAnisotropy, 2, 3),
  };
}

/** Procedural PBR alabaster-parchment skin texture for Slenderman's featureless head & hands. */
function buildPaleSkinTextures(maxAnisotropy: number) {
  const S = 256;
  const rnd = seededRand(77123);
  const [aC, a] = makeCanvas(S, S);
  const [bC, b] = makeCanvas(S, S);

  const grad = a.createRadialGradient(S * 0.5, S * 0.42, 12, S * 0.5, S * 0.5, S * 0.58);
  grad.addColorStop(0.0, '#eae7de');
  grad.addColorStop(0.55, '#d6d4cc');
  grad.addColorStop(1.0, '#b0b5b8');
  a.fillStyle = grad;
  a.fillRect(0, 0, S, S);

  b.fillStyle = '#808080';
  b.fillRect(0, 0, S, S);

  for (let i = 0; i < 160; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const rad = 4 + rnd() * 14;
    a.fillStyle = rnd() > 0.5 ? 'rgba(155, 165, 174, 0.06)' : 'rgba(255, 252, 245, 0.06)';
    a.beginPath();
    a.arc(x, y, rad, 0, Math.PI * 2);
    a.fill();
  }

  return {
    map: configureTexture(aC, true, maxAnisotropy, 1, 1),
    bumpMap: configureTexture(bC, false, maxAnisotropy, 1, 1),
  };
}

/** Procedural radial foam-swirl texture for Kraken vortex, tentacle splash collars & Nessie wake. */
function buildVortexFoamTexture(maxAnisotropy: number) {
  const S = 512;
  const rnd = seededRand(12881);
  const [c, ctx] = makeCanvas(S, S);
  const cx = S / 2;
  const cy = S / 2;

  ctx.clearRect(0, 0, S, S);

  // Soft swirling foam arms + bubbling ring
  for (let arm = 0; arm < 6; arm++) {
    const baseAngle = (arm / 6) * Math.PI * 2;
    for (let i = 0; i < 110; i++) {
      const t = i / 110;
      const r = 42 + t * (S * 0.42);
      const ang = baseAngle + t * 2.9 + (rnd() - 0.5) * 0.28;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      const rad = 6 + (1 - Math.abs(t - 0.46) * 1.6) * 22 + rnd() * 9;
      const alpha = Math.max(0, Math.sin(t * Math.PI) * (0.34 + rnd() * 0.28));
      const g = ctx.createRadialGradient(px, py, 0, px, py, Math.max(2, rad));
      g.addColorStop(0, `rgba(232, 246, 250, ${alpha.toFixed(3)})`);
      g.addColorStop(1, 'rgba(232, 246, 250, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, rad), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return configureTexture(c, true, maxAnisotropy, 1, 1, THREE.ClampToEdgeWrapping);
}

/** Procedural soft ring foam texture hugging every tentacle & Nessie hump at the waterline. */
function buildCollarFoamTexture(maxAnisotropy: number) {
  const S = 256;
  const rnd = seededRand(55221);
  const [c, ctx] = makeCanvas(S, S);
  const cx = S / 2;
  const cy = S / 2;

  ctx.clearRect(0, 0, S, S);
  for (let i = 0; i < 160; i++) {
    const ang = (i / 160) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
    const radDist = 66 + (rnd() - 0.5) * 26;
    const px = cx + Math.cos(ang) * radDist;
    const py = cy + Math.sin(ang) * radDist;
    const r = 10 + rnd() * 18;
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(236, 248, 252, ${(0.32 + rnd() * 0.3).toFixed(3)})`);
    g.addColorStop(1, 'rgba(236, 248, 252, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureTexture(c, true, maxAnisotropy, 1, 1, THREE.ClampToEdgeWrapping);
}

/** Sculpted broad-shouldered tailored coat profile (zero puffy shoulder balls!). */
function buildTailoredCoatGeo(): THREE.BufferGeometry {
  // Build a smooth lofted torso with broad flat-sloped shoulders tapering to narrow waist
  const rings = 14;
  const radial = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const v = i / rings; // 0 = coat hem (-0.56 overlapping waist), 1 = neck collar base (1.42)
    const y = -0.56 + v * 1.98;
    let rx = 0.28;
    let rz = 0.16;

    if (v < 0.25) {
      // Slightly flared jacket hem extending smoothly over trouser waistband
      const k = v / 0.25;
      rx = THREE.MathUtils.lerp(0.32, 0.27, k);
      rz = THREE.MathUtils.lerp(0.185, 0.16, k);
    } else if (v < 0.86) {
      // Dramatic tailored V-taper up to broad shoulders
      const k = (v - 0.25) / 0.61;
      const e = k * k * (3 - 2 * k);
      rx = THREE.MathUtils.lerp(0.26, 0.5, e);
      rz = THREE.MathUtils.lerp(0.155, 0.21, e);
    } else {
      // Clean sloping shoulder trapezius tapering smoothly into collar!
      const k = (v - 0.86) / 0.14;
      const e = Math.pow(k, 1.35);
      rx = THREE.MathUtils.lerp(0.5, 0.16, e);
      rz = THREE.MathUtils.lerp(0.21, 0.14, e);
    }

    for (let j = 0; j <= radial; j++) {
      const u = j / radial;
      const ang = u * Math.PI * 2;
      // Slightly squared chest/shoulder profile for crisp tailoring
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const sq = 1 + 0.08 * Math.pow(Math.abs(cosA), 2) * smoothstep(0.6, 0.88, v);
      positions.push(cosA * rx * sq, y, sinA * rz);
      uvs.push(u * 2, v * 2);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = (i + 1) * (radial + 1) + j;
      const c = (i + 1) * (radial + 1) + (j + 1);
      const d = i * (radial + 1) + (j + 1);
      indices.push(a, d, b, d, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createLakeRandomEventsManager(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  callbacks: LakeEventCallbacks,
): LakeRandomEventsManager {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  // Shared Textures
  const krakenTex = buildKrakenTextures(maxAnisotropy);
  trackTex(krakenTex.map);
  trackTex(krakenTex.bumpMap);
  trackTex(krakenTex.roughnessMap);

  const nessieTex = buildNessieTextures(maxAnisotropy);
  trackTex(nessieTex.map);
  trackTex(nessieTex.bumpMap);
  trackTex(nessieTex.roughnessMap);

  const suitTex = buildSuitWoolTextures(maxAnisotropy);
  trackTex(suitTex.map);
  trackTex(suitTex.bumpMap);
  trackTex(suitTex.roughnessMap);

  const skinTex = buildPaleSkinTextures(maxAnisotropy);
  trackTex(skinTex.map);
  trackTex(skinTex.bumpMap);

  const foamTex = buildVortexFoamTexture(maxAnisotropy);
  trackTex(foamTex);

  const collarFoamTex = buildCollarFoamTexture(maxAnisotropy);
  trackTex(collarFoamTex);

  // =========================================================================
  // 1. KRAKEN / GIANT LAKE TENTACLES (Seamless continuous lofted PBR tubes!)
  // =========================================================================
  const krakenGroup = new THREE.Group();
  krakenGroup.visible = false;
  scene.add(krakenGroup);

  const krakenMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: krakenTex.map,
      bumpMap: krakenTex.bumpMap,
      bumpScale: 0.14,
      roughnessMap: krakenTex.roughnessMap,
      roughness: 0.44,
      metalness: 0.04,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
      sheen: 0.24,
      sheenColor: new THREE.Color(0x6b283b),
    }),
  );

  // Fleshy coral-plum suction cups blended naturally with cephalopod underside (no harsh white O-rings!)
  const suctionRimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xb67b7d,
      roughness: 0.36,
      metalness: 0.0,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    }),
  );

  const suctionHoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x32101a,
      roughness: 0.28,
      metalness: 0.02,
    }),
  );

  const abyssDiscGeo = trackGeo(new THREE.CircleGeometry(7.8, 32));
  abyssDiscGeo.rotateX(-Math.PI / 2);
  const abyssDiscMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x051014,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const abyssDisc = new THREE.Mesh(abyssDiscGeo, abyssDiscMat);
  abyssDisc.position.y = 0.07;
  krakenGroup.add(abyssDisc);

  const vortexGeo = trackGeo(new THREE.PlaneGeometry(19.5, 19.5));
  vortexGeo.rotateX(-Math.PI / 2);
  const vortexMatA = trackMat(
    new THREE.MeshBasicMaterial({
      map: foamTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const vortexMatB = trackMat(
    new THREE.MeshBasicMaterial({
      map: foamTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xc2e7ee,
    }),
  );
  const vortexA = new THREE.Mesh(vortexGeo, vortexMatA);
  vortexA.position.y = 0.13;
  const vortexB = new THREE.Mesh(vortexGeo, vortexMatB);
  vortexB.position.y = 0.15;
  vortexB.scale.setScalar(1.3);
  krakenGroup.add(vortexA, vortexB);

  const collarGeo = trackGeo(new THREE.PlaneGeometry(4.4, 4.4));
  collarGeo.rotateX(-Math.PI / 2);
  const collarMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: collarFoamTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );

  const cupRimGeo = trackGeo(new THREE.TorusGeometry(0.92, 0.42, 8, 14));
  const cupCoreGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.52, 0.4, 10));
  cupCoreGeo.rotateX(Math.PI / 2);

  interface KrakenTentacle {
    tube: DynamicTube;
    cups: Array<{ group: THREE.Group; ringIdx: number; side: number }>;
    collar: THREE.Mesh;
    angle: number;
    dist: number;
    height: number;
    archOut: number;
    curlBias: number;
    phase: number;
    freq: number;
  }

  const T_RINGS = isSoftwareGl ? 18 : 24;
  const T_RADIAL = isSoftwareGl ? 12 : 16;
  const tentacleSpecs = [
    { angle: 0.12, dist: 1.9, height: 11.4, archOut: 4.8, curlBias: 1.2, phase: 0.0, freq: 1.15 },
    { angle: 1.38, dist: 2.8, height: 9.2, archOut: 5.4, curlBias: -1.1, phase: 1.3, freq: 1.28 },
    { angle: 2.68, dist: 2.4, height: 10.2, archOut: 4.5, curlBias: 0.9, phase: 2.7, freq: 1.05 },
    { angle: 4.02, dist: 3.1, height: 8.6, archOut: 5.2, curlBias: -1.2, phase: 3.9, freq: 1.38 },
    { angle: 5.22, dist: 2.6, height: 10.8, archOut: 4.4, curlBias: 1.0, phase: 5.0, freq: 1.22 },
  ];

  const krakenTentacles: KrakenTentacle[] = tentacleSpecs.map((spec) => {
    const tube = createDynamicTube(
      T_RINGS,
      T_RADIAL,
      krakenMat,
      1,
      2.2,
      (t) => Math.max(0.035, 1.08 * Math.pow(1 - t * 0.94, 1.15)),
    );
    if (!isSoftwareGl) tube.mesh.castShadow = true;
    krakenGroup.add(tube.mesh);

    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.set(Math.cos(spec.angle) * spec.dist, 0.14, Math.sin(spec.angle) * spec.dist);
    krakenGroup.add(collar);

    // Paired ventral fleshy suction cups attached dynamically onto spine frames
    const cups: Array<{ group: THREE.Group; ringIdx: number; side: number }> = [];
    for (let r = 2; r < T_RINGS - 2; r += 2) {
      for (const side of [-1, 1]) {
        const g = new THREE.Group();
        const rim = new THREE.Mesh(cupRimGeo, suctionRimMat);
        const core = new THREE.Mesh(cupCoreGeo, suctionHoleMat);
        core.position.z = -0.06;
        g.add(rim, core);
        krakenGroup.add(g);
        cups.push({ group: g, ringIdx: r, side });
      }
    }

    return { tube, cups, collar, ...spec };
  });

  // =========================================================================
  // 2. LOCH NESS MONSTER (Continuous smooth lofted neck, sculpted skull & humps!)
  // =========================================================================
  const nessieGroup = new THREE.Group();
  nessieGroup.visible = false;
  scene.add(nessieGroup);

  const nessieMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: nessieTex.map,
      bumpMap: nessieTex.bumpMap,
      bumpScale: 0.12,
      roughnessMap: nessieTex.roughnessMap,
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18,
    }),
  );

  const nessieBellyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x5c5b48,
      bumpMap: nessieTex.bumpMap,
      bumpScale: 0.05,
      roughness: 0.48,
      clearcoat: 0.52,
      clearcoatRoughness: 0.22,
    }),
  );

  const nessieCrestMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x17211d,
      roughness: 0.46,
      clearcoat: 0.62,
    }),
  );

  const nessieEyeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xc89228,
      emissive: 0x503404,
      emissiveIntensity: 0.35,
      roughness: 0.06,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
    }),
  );

  const nessiePupilMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x09090b }));
  const mouthDarkMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x1a090d }));
  const toothMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd0c9b0, roughness: 0.38 }));

  // Trailing water wake foam ribbon beneath Nessie
  const nessieWakeGeo = trackGeo(new THREE.PlaneGeometry(18, 7.2));
  nessieWakeGeo.rotateX(-Math.PI / 2);
  const nessieWakeMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: foamTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xd9f0f5,
    }),
  );
  const nessieWake = new THREE.Mesh(nessieWakeGeo, nessieWakeMat);
  nessieWake.position.set(0, 0.1, -3.2);
  nessieGroup.add(nessieWake);

  // 3 elongated arched dorsal body humps (sculpted arched tubes dipping cleanly into water, NOT round balls!)
  const nessieHumpCollars: THREE.Mesh[] = [];
  const nessieHumpSpecs = [
    { zStart: -0.2, zEnd: -5.4, peakH: 0.62, width: 1.55 },
    { zStart: -5.0, zEnd: -9.8, peakH: 0.42, width: 1.24 },
    { zStart: -9.4, zEnd: -13.6, peakH: 0.24, width: 0.92 },
  ];
  const nessieHumpTubes: DynamicTube[] = nessieHumpSpecs.map((hs) => {
    const t = createDynamicTube(
      12,
      isSoftwareGl ? 10 : 14,
      nessieMat,
      1,
      1.6,
      (u) => hs.width * (0.42 + Math.sin(u * Math.PI) * 0.58),
      () => 0.92,
      () => 1.05,
    );
    if (!isSoftwareGl) t.mesh.castShadow = true;
    nessieGroup.add(t.mesh);

    const hCollar = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(hs.width * 3.8, Math.abs(hs.zEnd - hs.zStart) * 1.45)),
      collarMat,
    );
    hCollar.rotation.x = -Math.PI / 2;
    hCollar.position.set(0, 0.12, (hs.zStart + hs.zEnd) * 0.5);
    nessieGroup.add(hCollar);
    nessieHumpCollars.push(hCollar);

    return t;
  });

  // Seamless continuous S-curved serpentine neck (ZERO segment banding or seams!)
  const N_RINGS = isSoftwareGl ? 18 : 24;
  const N_RADIAL = isSoftwareGl ? 12 : 16;
  const nessieNeckTube = createDynamicTube(
    N_RINGS,
    N_RADIAL,
    nessieMat,
    1,
    2.4,
    (t) => THREE.MathUtils.lerp(1.06, 0.42, Math.pow(t, 0.72)),
    () => 0.84,
    () => 1.12,
  );
  if (!isSoftwareGl) nessieNeckTube.mesh.castShadow = true;
  nessieGroup.add(nessieNeckTube.mesh);

  const neckCollar = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.2, 5.2)), collarMat);
  neckCollar.rotation.x = -Math.PI / 2;
  neckCollar.position.set(0, 0.13, 0.4);
  nessieGroup.add(neckCollar);

  // Flowing dorsal ridge spines mounted smoothly along neck back
  const finSpineGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.62, 6));
  const neckCrests: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(finSpineGeo, nessieCrestMat);
    sp.scale.set(0.6, 0.88 - i * 0.06, 1.35);
    nessieGroup.add(sp);
    neckCrests.push(sp);
  }

  // Sculpted Reptilian Loch Ness Head attached flush to top of continuous neck tube
  const nessieHead = new THREE.Group();
  nessieGroup.add(nessieHead);

  // Sleek low skull blending into neck
  const skullGeo = trackGeo(new THREE.SphereGeometry(0.46, 16, 14));
  const skull = new THREE.Mesh(skullGeo, nessieMat);
  skull.scale.set(0.92, 0.66, 1.38);
  skull.position.set(0, 0.02, 0.18);
  if (!isSoftwareGl) skull.castShadow = true;
  nessieHead.add(skull);

  // Tapered upper muzzle blending seamlessly from skull
  const upperSnoutGeo = trackGeo(new THREE.CylinderGeometry(0.19, 0.4, 1.36, 14));
  upperSnoutGeo.rotateX(Math.PI / 2);
  const upperSnout = new THREE.Mesh(upperSnoutGeo, nessieMat);
  upperSnout.scale.set(1.02, 0.56, 1.0);
  upperSnout.position.set(0, 0.01, 1.08);
  if (!isSoftwareGl) upperSnout.castShadow = true;
  nessieHead.add(upperSnout);

  const snoutTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 12, 10)), nessieMat);
  snoutTip.scale.set(1.05, 0.55, 1.2);
  snoutTip.position.set(0, 0.01, 1.72);
  nessieHead.add(snoutTip);

  const browGeo = trackGeo(new THREE.SphereGeometry(0.18, 10, 8));
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.072, 12, 10));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.036, 8, 8));
  const frillGeo = trackGeo(new THREE.ConeGeometry(0.12, 0.72, 6));
  const nostrilGeo = trackGeo(new THREE.SphereGeometry(0.032, 6, 6));
  const toothGeo = trackGeo(new THREE.ConeGeometry(0.024, 0.11, 5));

  for (const side of [-1, 1]) {
    // Muscular dark brow ridge shading the eye socket
    const brow = new THREE.Mesh(browGeo, nessieMat);
    brow.scale.set(0.82, 0.46, 1.48);
    brow.position.set(side * 0.3, 0.18, 0.54);
    nessieHead.add(brow);

    // Subtle recessed glossy amber eye (natural reptile proportions!)
    const eye = new THREE.Mesh(eyeGeo, nessieEyeMat);
    eye.position.set(side * 0.34, 0.1, 0.62);
    nessieHead.add(eye);

    const pupil = new THREE.Mesh(pupilGeo, nessiePupilMat);
    pupil.scale.set(0.35, 1.15, 0.62);
    pupil.position.set(side * 0.38, 0.1, 0.66);
    nessieHead.add(pupil);

    // Nostril ridge
    const nos = new THREE.Mesh(nostrilGeo, mouthDarkMat);
    nos.position.set(side * 0.1, 0.09, 1.56);
    nessieHead.add(nos);

    // Swept head crest horns curving back cleanly
    const frill = new THREE.Mesh(frillGeo, nessieCrestMat);
    frill.position.set(side * 0.22, 0.16, -0.32);
    frill.rotation.set(-1.24, side * 0.22, side * 0.18);
    nessieHead.add(frill);

    for (let t = 0; t < 4; t++) {
      const tooth = new THREE.Mesh(toothGeo, toothMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(side * (0.21 - t * 0.025), -0.1, 0.9 + t * 0.22);
      nessieHead.add(tooth);
    }
  }

  // Sculpted lower mandible tucked cleanly under upper skull (matches snout width & color tone!)
  const nessieJaw = new THREE.Group();
  nessieJaw.position.set(0, -0.1, 0.28);
  nessieHead.add(nessieJaw);

  const jawGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.33, 1.24, 12));
  jawGeo.rotateX(Math.PI / 2);
  const jawMesh = new THREE.Mesh(jawGeo, nessieBellyMat);
  jawMesh.scale.set(0.96, 0.36, 1.0);
  jawMesh.position.set(0, -0.04, 0.66);
  nessieJaw.add(jawMesh);

  const jawTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 10, 8)), nessieBellyMat);
  jawTip.scale.set(0.95, 0.34, 1.05);
  jawTip.position.set(0, -0.04, 1.2);
  nessieJaw.add(jawTip);

  const throatCavity = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 10, 8)), mouthDarkMat);
  throatCavity.scale.set(0.98, 0.36, 2.3);
  throatCavity.position.set(0, 0.02, 0.52);
  nessieJaw.add(throatCavity);

  // =========================================================================
  // 3. SLENDERMAN (Tailored V-taper PBR suit + CONTINUOUS shadow tendrils!)
  // =========================================================================
  const slenderGroup = new THREE.Group();
  slenderGroup.visible = false;
  scene.add(slenderGroup);

  const suitMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: suitTex.map,
      bumpMap: suitTex.bumpMap,
      bumpScale: 0.035,
      roughnessMap: suitTex.roughnessMap,
      roughness: 0.86,
      metalness: 0.04,
      sheen: 0.32,
      sheenColor: new THREE.Color(0x282d38),
      transparent: true,
      opacity: 1,
    }),
  );

  const lapelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x07080b,
      roughness: 0.38,
      metalness: 0.08,
      clearcoat: 0.3,
      transparent: true,
      opacity: 1,
    }),
  );

  const shirtMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6e8eb,
      roughness: 0.72,
      metalness: 0.0,
      sheen: 0.25,
      sheenColor: new THREE.Color(0xffffff),
      transparent: true,
      opacity: 1,
    }),
  );

  const paleSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: skinTex.map,
      bumpMap: skinTex.bumpMap,
      bumpScale: 0.012,
      roughness: 0.54,
      metalness: 0.0,
      sheen: 0.24,
      sheenColor: new THREE.Color(0xdce3e8),
      transparent: true,
      opacity: 1,
    }),
  );

  const shoeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x09090c,
      roughness: 0.24,
      clearcoat: 0.7,
      clearcoatRoughness: 0.2,
      transparent: true,
      opacity: 1,
    }),
  );

  const tendrilMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x050609,
      roughness: 0.38,
      metalness: 0.05,
      clearcoat: 0.45,
      clearcoatRoughness: 0.24,
      transparent: true,
      opacity: 1,
    }),
  );

  const slenderMats = [suitMat, lapelMat, shirtMat, paleSkinMat, shoeMat, tendrilMat];

  const slenderBody = new THREE.Group();
  slenderGroup.add(slenderBody);

  // Tapered tailored trousers & sculpted Oxford dress shoes (~4.95m tall!)
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.155, 0.092, 2.48, 12));
  const shoeBodyGeo = trackGeo(new THREE.SphereGeometry(0.12, 12, 10));
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, suitMat);
    leg.position.set(side * 0.135, 1.28, 0);
    if (!isSoftwareGl) leg.castShadow = true;
    slenderBody.add(leg);

    const shoe = new THREE.Mesh(shoeBodyGeo, shoeMat);
    shoe.scale.set(0.78, 0.55, 2.15);
    shoe.position.set(side * 0.135, 0.065, 0.12);
    slenderBody.add(shoe);
  }
  const waistband = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.285, 0.275, 0.36, 14)), suitMat);
  waistband.scale.set(1.06, 1.0, 0.68);
  waistband.position.set(0, 2.44, 0);
  slenderBody.add(waistband);

  // Sculpted tailored V-taper jacket (NO round shoulder balls!)
  const torso = new THREE.Group();
  torso.position.set(0, 2.52, 0);
  slenderBody.add(torso);

  const jacketGeo = trackGeo(buildTailoredCoatGeo());
  const jacket = new THREE.Mesh(jacketGeo, suitMat);
  if (!isSoftwareGl) jacket.castShadow = true;
  torso.add(jacket);

  // Smooth crisp shirt V-front tucked inside jacket opening
  const shirtV = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.17, 0.72, 4)), shirtMat);
  shirtV.rotation.set(Math.PI, Math.PI / 4, 0);
  shirtV.scale.set(1.0, 1.0, 0.24);
  shirtV.position.set(0, 1.04, 0.19);
  torso.add(shirtV);

  const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.135, 0.16, 0.15, 12)), shirtMat);
  collar.position.set(0, 1.38, 0.01);
  torso.add(collar);

  // Sleek slim black silk tie resting flush against chest
  const tieKnot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.075, 0.048)), lapelMat);
  tieKnot.position.set(0, 1.29, 0.22);
  torso.add(tieKnot);
  const tieBlade = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.044, 0.72, 4)), lapelMat);
  tieBlade.rotation.set(Math.PI, Math.PI / 4, 0);
  tieBlade.scale.set(0.85, 1.0, 0.18);
  tieBlade.position.set(0, 0.89, 0.23);
  torso.add(tieBlade);

  // Contoured satin lapels angled cleanly in a classic tailored V-frame around the shirt!
  const lapelGeo = trackGeo(new THREE.BoxGeometry(0.088, 0.72, 0.036));
  for (const side of [-1, 1]) {
    const lap = new THREE.Mesh(lapelGeo, lapelMat);
    lap.position.set(side * 0.11, 1.05, 0.218);
    lap.rotation.z = -side * 0.22;
    lap.rotation.y = side * 0.16;
    torso.add(lap);
  }

  // Elongated pale neck & hauntingly smooth featureless oval head
  const slenderNeckPivot = new THREE.Group();
  slenderNeckPivot.position.set(0, 1.42, 0);
  torso.add(slenderNeckPivot);

  const neckCyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.125, 0.26, 12)), paleSkinMat);
  neckCyl.position.y = 0.13;
  slenderNeckPivot.add(neckCyl);

  const slenderHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.23, 20, 18)), paleSkinMat);
  slenderHead.scale.set(0.82, 1.22, 0.94);
  slenderHead.position.set(0, 0.48, 0.02);
  if (!isSoftwareGl) slenderHead.castShadow = true;
  slenderNeckPivot.add(slenderHead);

  // Elongated sculpted arms emerging seamlessly from tailored shoulder corners
  const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.092, 0.072, 1.12, 10));
  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.052, 1.06, 10));
  const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.054, 0.085, 10));
  const palmGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.2, 0.05));
  const fingerGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.007, 0.27, 6));

  const slenderArms: Array<{ shoulder: THREE.Group; elbow: THREE.Group; side: number }> = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.47, 1.14, 0);
    torso.add(sh);

    const ua = new THREE.Mesh(upperArmGeo, suitMat);
    ua.position.y = -0.54;
    if (!isSoftwareGl) ua.castShadow = true;
    sh.add(ua);

    const el = new THREE.Group();
    el.position.set(0, -1.08, 0);
    sh.add(el);

    const fa = new THREE.Mesh(forearmGeo, suitMat);
    fa.position.y = -0.52;
    el.add(fa);

    const cuff = new THREE.Mesh(cuffGeo, shirtMat);
    cuff.position.y = -1.04;
    el.add(cuff);

    const palm = new THREE.Mesh(palmGeo, paleSkinMat);
    palm.position.y = -1.16;
    el.add(palm);

    for (let f = 0; f < 5; f++) {
      const fin = new THREE.Mesh(fingerGeo, paleSkinMat);
      const isThumb = f === 0;
      const spread = (f - 2) * 0.028;
      fin.position.set(isThumb ? side * -0.064 : spread, isThumb ? -1.18 : -1.36, isThumb ? 0.02 : 0);
      fin.rotation.z = isThumb ? side * -0.5 : spread * 2.1;
      fin.scale.y = f === 2 ? 1.18 : isThumb ? 0.72 : 0.96;
      el.add(fin);
    }
    slenderArms.push({ shoulder: sh, elbow: el, side });
  }

  // 6 CONTINUOUS SEAMLESS DORSAL SHADOW-TENDRILS (ZERO gaps, ZERO floating cone tips!)
  interface SlenderTendril {
    tube: DynamicTube;
    side: number;
    anchorX: number;
    anchorY: number;
    spreadX: number;
    heightY: number;
    backZ: number;
    phase: number;
    freq: number;
  }
  const slenderTendrilSpecs = [
    { side: -1, anchorX: -0.14, anchorY: 1.08, spreadX: -1.65, heightY: 2.35, backZ: -1.0, phase: 0.2, freq: 1.05 },
    { side: 1, anchorX: 0.14, anchorY: 1.08, spreadX: 1.65, heightY: 2.35, backZ: -1.0, phase: 1.2, freq: 1.12 },
    { side: -1, anchorX: -0.22, anchorY: 0.9, spreadX: -2.25, heightY: 1.2, backZ: -0.85, phase: 2.3, freq: 1.24 },
    { side: 1, anchorX: 0.22, anchorY: 0.9, spreadX: 2.25, heightY: 1.2, backZ: -0.85, phase: 3.1, freq: 1.18 },
    { side: -1, anchorX: -0.1, anchorY: 1.2, spreadX: -0.85, heightY: 3.05, backZ: -1.25, phase: 4.0, freq: 0.94 },
    { side: 1, anchorX: 0.1, anchorY: 1.2, spreadX: 0.85, heightY: 3.05, backZ: -1.25, phase: 4.8, freq: 0.98 },
  ];
  const slenderTendrils: SlenderTendril[] = slenderTendrilSpecs.map((ts) => {
    const tube = createDynamicTube(
      14,
      8,
      tendrilMat,
      1,
      1,
      (u) => Math.max(0.008, 0.082 * Math.pow(1 - u, 1.35)),
    );
    torso.add(tube.mesh);
    return { tube, ...ts };
  });

  // =========================================================================
  // RUNTIME STATE (ZERO ALLOCATIONS IN update())
  // =========================================================================
  let activeKind: LakeEventKind | null = null;
  let eventStart = 0;
  let eventDuration = 16;
  let splashAccum = 0;

  let krakenX = 0;
  let krakenZ = -34;
  let nessieStartX = -18;
  let nessieStartZ = -32;
  let nessieEndX = 18;
  let nessieEndZ = -32;
  let nessieLastX = 0;
  let nessieLastZ = -32;
  let slenderCurX = 0;
  let slenderCurZ = -58;
  let slenderShiftedA = false;
  let slenderShiftedB = false;

  const _fogAbyss = new THREE.Color(0x6b8b96);
  const _fogMist = new THREE.Color(0x95adb8);
  const _fogSlender = new THREE.Color(0x9aa2a8);
  const _fogWhite = new THREE.Color(0xcde2ec);
  const _tmpQuatMat = new THREE.Matrix4();
  const _tmpUp = new THREE.Vector3();
  const _tmpOut = new THREE.Vector3();
  const _tmpSide = new THREE.Vector3();

  const atmosphere: LakeEventAtmosphere = {
    strength: 0,
    fogColor: _fogWhite.clone(),
    fogDensityBoost: 0,
    sunIntensityMul: 1,
    hemiIntensityMul: 1,
    vignetteOpacity: 0,
    vignetteTint: null,
  };

  const hideAll = () => {
    krakenGroup.visible = false;
    nessieGroup.visible = false;
    slenderGroup.visible = false;
    atmosphere.strength = 0;
    atmosphere.fogDensityBoost = 0;
    atmosphere.sunIntensityMul = 1;
    atmosphere.hemiIntensityMul = 1;
    atmosphere.vignetteOpacity = 0;
    atmosphere.vignetteTint = null;
  };

  const placeSlenderAtAngle = (lookYaw: number, extraDist: number) => {
    const dirX = -Math.sin(lookYaw);
    const dirZ = -Math.cos(lookYaw);
    const shoreR = getLakeShoreRadius(dirX * 56, dirZ * 56);
    const r = shoreR + extraDist;
    return [dirX * r, dirZ * r] as const;
  };

  const trigger = (kind: LakeEventKind, boatX: number, boatZ: number, yaw: number, elapsed: number) => {
    hideAll();
    activeKind = kind;
    eventStart = elapsed;
    eventDuration = LAKE_EVENT_DURATION_SEC[kind];
    splashAccum = 0;

    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    if (kind === 'tentacles') {
      const dist = 33 + Math.random() * 6;
      const side = (Math.random() - 0.5) * 8;
      const [cx, cz] = clampInsideDeepWater(
        boatX + fwdX * dist + rightX * side,
        boatZ + fwdZ * dist + rightZ * side,
        8.5,
      );
      krakenX = cx;
      krakenZ = cz;
      krakenGroup.position.set(cx, 0, cz);
      krakenGroup.visible = true;
      callbacks.addRipple(cx, cz, 2.2);
      callbacks.emitSplash(cx, 0.25, cz, 22, 6.2, 6.5, 0.65, 0.9);
    } else if (kind === 'nessie') {
      const dist = 31 + Math.random() * 6;
      const dirSign = Math.random() < 0.5 ? 1 : -1;
      const midX = boatX + fwdX * dist;
      const midZ = boatZ + fwdZ * dist;
      const [sx, sz] = clampInsideDeepWater(midX - rightX * 22 * dirSign, midZ - rightZ * 22 * dirSign, 7.0);
      const [ex, ez] = clampInsideDeepWater(midX + rightX * 22 * dirSign, midZ + rightZ * 22 * dirSign, 7.0);
      nessieStartX = sx;
      nessieStartZ = sz;
      nessieEndX = ex;
      nessieEndZ = ez;
      nessieLastX = sx;
      nessieLastZ = sz;
      nessieGroup.position.set(sx, 0, sz);
      nessieGroup.visible = true;
      callbacks.addRipple(sx, sz, 1.8);
      callbacks.emitSplash(sx, 0.2, sz, 16, 4.2, 5.2, 0.55, 0.8);
    } else if (kind === 'slenderman') {
      const offYaw = yaw + (Math.random() < 0.5 ? -1 : 1) * (0.04 + Math.random() * 0.12);
      const [sx, sz] = placeSlenderAtAngle(offYaw, 3.8 + Math.random() * 1.8);
      slenderCurX = sx;
      slenderCurZ = sz;
      slenderShiftedA = false;
      slenderShiftedB = false;
      const gy = getLakeGroundHeight(sx, sz);
      slenderGroup.position.set(sx, gy - 0.04, sz);
      slenderGroup.rotation.y = Math.atan2(boatX - sx, boatZ - sz);
      slenderGroup.visible = true;
    }
  };

  const update = (dt: number, elapsed: number, boatX: number, boatZ: number, yaw: number, bossAmt: number) => {
    if (!activeKind) return;
    const t = elapsed - eventStart;
    if (t >= eventDuration) {
      activeKind = null;
      hideAll();
      return;
    }
    const p = t / eventDuration;

    if (activeKind === 'tentacles') {
      const emerge = smoothstep(0.0, 0.2, p);
      const dive = 1 - smoothstep(0.76, 1.0, p);
      const env = emerge * dive;

      const wy = sampleLakeWave(krakenX, krakenZ, elapsed, bossAmt);
      krakenGroup.position.set(krakenX, wy, krakenZ);
      krakenGroup.rotation.y = Math.atan2(boatX - krakenX, boatZ - krakenZ);

      abyssDiscMat.opacity = env * 0.72;
      vortexMatA.opacity = env * 0.72;
      vortexMatB.opacity = env * 0.48;
      collarMat.opacity = env * 0.78;
      vortexA.rotation.z = elapsed * 0.72;
      vortexB.rotation.z = -elapsed * 0.44;
      vortexA.scale.setScalar(0.8 + env * 0.45 + Math.sin(elapsed * 2.8) * 0.05);

      for (const kt of krakenTentacles) {
        const bx = Math.cos(kt.angle) * kt.dist;
        const bz = Math.sin(kt.angle) * kt.dist;
        const outDirX = Math.cos(kt.angle);
        const outDirZ = Math.sin(kt.angle);
        const sideDirX = -outDirZ;
        const sideDirZ = outDirX;

        const baseY = -2.4;
        const activeH = kt.height * (0.2 + env * 0.8);
        const recoil = p > 0.76 ? smoothstep(0.76, 1.0, p) : 0;

        for (let i = 0; i <= T_RINGS; i++) {
          const u = i / T_RINGS;
          const waveS = Math.sin(elapsed * kt.freq * 1.45 + kt.phase - u * 4.2);
          const waveC = Math.cos(elapsed * kt.freq * 1.15 + kt.phase - u * 3.4);
          // Graceful sweeping cephalopod S-curve reaching outward then curling smoothly!
          const reach =
            Math.pow(u, 1.38) * kt.archOut * (0.4 + env * 0.72) +
            Math.sin(u * Math.PI * 1.15) * 0.85 * kt.curlBias +
            waveS * (0.35 + u * 1.65) * env;
          const sway = waveC * (0.2 + u * 1.55) * env;
          const y = baseY + activeH * Math.pow(u, 0.88) - Math.pow(Math.max(0, u - 0.58) / 0.42, 2.0) * (2.6 + recoil * 3.8);

          kt.tube.centers[i].set(
            bx + outDirX * reach + sideDirX * sway,
            y,
            bz + outDirZ * reach + sideDirZ * sway,
          );
        }
        kt.tube.updateFromCenters(true);
        kt.collar.scale.setScalar(0.85 + env * 0.5 + Math.sin(elapsed * 3.1 + kt.phase) * 0.08);

        // Attach ventral fleshy suction cups cleanly along inner curve facing inward toward center/boat
        for (const cup of kt.cups) {
          const r = cup.ringIdx;
          const u = r / T_RINGS;
          const c = kt.tube.centers[r];
          const tang = kt.tube.tangents[r];
          const radius = kt.tube.radii[r];

          // Ventral direction points toward inner vortex/boat face
          _tmpOut.set(-outDirX, 0, -outDirZ);
          _tmpSide.crossVectors(tang, _tmpOut);
          if (_tmpSide.lengthSq() < 1e-6) _tmpSide.set(sideDirX, 0, sideDirZ);
          else _tmpSide.normalize();
          _tmpOut.crossVectors(_tmpSide, tang).normalize();

          const cupScale = radius * 0.25;
          cup.group.scale.setScalar(cupScale);
          cup.group.position.set(
            c.x + _tmpOut.x * radius * 0.86 + _tmpSide.x * cup.side * radius * 0.36,
            c.y + _tmpOut.y * radius * 0.86 + _tmpSide.y * cup.side * radius * 0.36,
            c.z + _tmpOut.z * radius * 0.86 + _tmpSide.z * cup.side * radius * 0.36,
          );
          _tmpUp.copy(tang);
          _tmpQuatMat.makeBasis(_tmpSide, _tmpUp, _tmpOut);
          cup.group.quaternion.setFromRotationMatrix(_tmpQuatMat);
          cup.group.visible = c.y > 0.05 && u > 0.06;
        }
      }

      splashAccum += dt;
      if (splashAccum >= 0.34 && env > 0.25) {
        splashAccum = 0;
        const pick = krakenTentacles[Math.floor(Math.random() * krakenTentacles.length)];
        const sx = krakenX + Math.cos(pick.angle + krakenGroup.rotation.y) * (2.6 + Math.random() * 2.2);
        const sz = krakenZ + Math.sin(pick.angle + krakenGroup.rotation.y) * (2.6 + Math.random() * 2.2);
        callbacks.addRipple(sx, sz, 1.65);
        callbacks.emitSplash(sx, wy + 0.16, sz, 9, 3.8, 5.2, 0.52, 0.75);
      }

      atmosphere.strength = env * 0.55;
      atmosphere.fogColor.copy(_fogAbyss);
      atmosphere.fogDensityBoost = env * 0.004;
      atmosphere.sunIntensityMul = 1 - env * 0.26;
      atmosphere.hemiIntensityMul = 1 - env * 0.18;
      atmosphere.vignetteOpacity = env * 0.24;
      atmosphere.vignetteTint = 'abyss';
    } else if (activeKind === 'nessie') {
      const emerge = smoothstep(0.0, 0.16, p);
      const dive = 1 - smoothstep(0.8, 1.0, p);
      const env = emerge * dive;

      const easeP = p + Math.sin(p * Math.PI * 2) * -0.05;
      const gx = THREE.MathUtils.lerp(nessieStartX, nessieEndX, THREE.MathUtils.clamp(easeP, 0, 1));
      const gz = THREE.MathUtils.lerp(nessieStartZ, nessieEndZ, THREE.MathUtils.clamp(easeP, 0, 1));
      const [wx, wz] = clampInsideDeepWater(gx, gz, 5.5);
      const wy = sampleLakeWave(wx, wz, elapsed, bossAmt);

      const moveDx = wx - nessieLastX;
      const moveDz = wz - nessieLastZ;
      if (Math.hypot(moveDx, moveDz) > 0.001) {
        nessieGroup.rotation.y = THREE.MathUtils.lerp(
          nessieGroup.rotation.y,
          Math.atan2(moveDx, moveDz),
          Math.min(1, dt * 4),
        );
      }
      nessieLastX = wx;
      nessieLastZ = wz;

      nessieGroup.position.set(wx, wy + (-2.8 + env * 2.82), wz);
      nessieWakeMat.opacity = env * 0.66;
      collarMat.opacity = env * 0.72;
      nessieWake.position.z = -3.6 + Math.sin(elapsed * 2.2) * 0.25;

      // Update 3 elongated dorsal body humps (deeply seated in water — zero rainbow air gap!)
      for (let h = 0; h < nessieHumpTubes.length; h++) {
        const hs = nessieHumpSpecs[h];
        const ht = nessieHumpTubes[h];
        const bob = Math.sin(elapsed * 2.2 - h * 1.2) * 0.14 * env;
        for (let i = 0; i <= ht.rings; i++) {
          const u = i / ht.rings;
          const z = THREE.MathUtils.lerp(hs.zStart, hs.zEnd, u);
          const y = -1.35 + Math.sin(u * Math.PI) * (hs.peakH + 1.35) + bob;
          ht.centers[i].set(0, y, z);
        }
        ht.updateFromCenters(true);
        nessieHumpCollars[h].position.y = Math.max(0.08, 2.8 - env * 2.7);
      }
      neckCollar.position.y = Math.max(0.08, 2.8 - env * 2.68);

      // Continuous seamless S-curved serpentine neck sweeping majestically upward
      const lookWeight = smoothstep(0.22, 0.42, p) * (1 - smoothstep(0.64, 0.78, p));
      const boatYawLocal = Math.atan2(boatX - wx, boatZ - wz) - nessieGroup.rotation.y;
      const clampedTurn = Math.atan2(Math.sin(boatYawLocal), Math.cos(boatYawLocal));

      for (let i = 0; i <= N_RINGS; i++) {
        const u = i / N_RINGS;
        const neckH = 6.2;
        const diveDrop = p > 0.78 ? smoothstep(0.78, 1.0, p) * 2.4 * u : 0;
        const sZ = 0.4 + Math.sin(u * Math.PI * 1.45 - 0.55) * 1.15 + u * 1.65;
        const swayX = Math.sin(elapsed * 1.45 - u * 2.6) * 0.22 * u + Math.sin(clampedTurn) * lookWeight * u * 1.45;
        const y = -0.9 + neckH * Math.pow(u, 0.92) - diveDrop;
        nessieNeckTube.centers[i].set(swayX, y, sZ);
      }
      nessieNeckTube.updateFromCenters(true);

      // Place dorsal neck spines smoothly along back edge of continuous neck
      for (let s = 0; s < neckCrests.length; s++) {
        const idx = Math.floor(THREE.MathUtils.lerp(3, N_RINGS - 2, s / (neckCrests.length - 1)));
        const c = nessieNeckTube.centers[idx];
        const r = nessieNeckTube.radii[idx];
        neckCrests[s].position.set(c.x, c.y + 0.08, c.z - r * 1.04);
        neckCrests[s].rotation.set(-1.32, 0, 0);
      }

      // Mount sculpted head flush at tip of neck tube & gaze smoothly toward boat
      const tipPos = nessieNeckTube.centers[N_RINGS];
      nessieHead.position.set(tipPos.x, tipPos.y - 0.12, tipPos.z - 0.08);
      nessieHead.rotation.order = 'YXZ';
      nessieHead.rotation.y = THREE.MathUtils.lerp(0, clampedTurn, lookWeight * 0.85);
      const jawOpen = smoothstep(0.36, 0.46, p) * (1 - smoothstep(0.56, 0.66, p));
      nessieHead.rotation.x = 0.04 + Math.sin(elapsed * 1.6) * 0.04 - jawOpen * 0.14;
      nessieJaw.rotation.x = jawOpen * 0.44;

      splashAccum += dt;
      if (splashAccum >= 0.42 && env > 0.2) {
        splashAccum = 0;
        callbacks.addRipple(wx, wz, 1.35);
        callbacks.emitSplash(wx, wy + 0.14, wz, 7, 2.8, 3.8, 0.45, 0.68);
      }

      atmosphere.strength = env * 0.46;
      atmosphere.fogColor.copy(_fogMist);
      atmosphere.fogDensityBoost = env * 0.0036;
      atmosphere.sunIntensityMul = 1 - env * 0.16;
      atmosphere.hemiIntensityMul = 1 - env * 0.08;
      atmosphere.vignetteOpacity = env * 0.16;
      atmosphere.vignetteTint = 'mist';
    } else if (activeKind === 'slenderman') {
      const fadeIn = smoothstep(0.0, 0.2, p);
      const fadeOut = 1 - smoothstep(0.78, 1.0, p);
      const env = fadeIn * fadeOut;

      if (p > 0.42 && !slenderShiftedA) {
        slenderShiftedA = true;
        const shiftDir = Math.random() < 0.5 ? -1 : 1;
        const [nx, nz] = placeSlenderAtAngle(yaw + shiftDir * 0.09, 3.2);
        slenderCurX = nx;
        slenderCurZ = nz;
      }
      if (p > 0.68 && !slenderShiftedB) {
        slenderShiftedB = true;
        const [nx, nz] = placeSlenderAtAngle(yaw + (Math.random() - 0.5) * 0.08, 2.5);
        slenderCurX = nx;
        slenderCurZ = nz;
      }

      const glitchPulseA = Math.abs(p - 0.42) < 0.022 ? 0.28 : 1.0;
      const glitchPulseB = Math.abs(p - 0.68) < 0.022 ? 0.22 : 1.0;
      const alpha = THREE.MathUtils.clamp(env * glitchPulseA * glitchPulseB, 0, 1);

      const gy = getLakeGroundHeight(slenderCurX, slenderCurZ);
      slenderGroup.position.set(slenderCurX, gy - 0.04, slenderCurZ);
      slenderGroup.rotation.y = Math.atan2(boatX - slenderCurX, boatZ - slenderCurZ);

      for (const m of slenderMats) {
        m.opacity = alpha;
      }

      slenderBody.position.y = Math.sin(elapsed * 0.9) * 0.022;
      torso.rotation.z = Math.sin(elapsed * 0.65) * 0.02;
      slenderNeckPivot.rotation.z = Math.sin(elapsed * 0.42) * 0.24 + (slenderShiftedA ? 0.14 : 0);
      slenderNeckPivot.rotation.x = 0.05 + Math.cos(elapsed * 0.55) * 0.04;

      for (const arm of slenderArms) {
        arm.shoulder.rotation.z = arm.side * (0.06 + Math.sin(elapsed * 0.72 + arm.side) * 0.02);
        arm.shoulder.rotation.x = Math.sin(elapsed * 0.5 + arm.side) * 0.035;
        arm.elbow.rotation.x = -0.1 - Math.cos(elapsed * 0.6 + arm.side) * 0.035;
      }

      // Update ALL 6 continuous dorsal shadow-tendrils (zero gaps, silky smoke curves!)
      const tendrilUnfurl = smoothstep(0.14, 0.42, p) * (1 - smoothstep(0.76, 0.96, p));
      for (const td of slenderTendrils) {
        td.tube.mesh.visible = tendrilUnfurl > 0.03;
        const reach = 0.22 + tendrilUnfurl * 0.92;
        for (let i = 0; i <= td.tube.rings; i++) {
          const u = i / td.tube.rings;
          const arch = Math.sin(u * Math.PI) * 0.42 * td.side;
          const waveX = Math.sin(elapsed * td.freq * 1.45 + td.phase - u * 3.8) * (0.05 + u * 0.34);
          const waveY = Math.cos(elapsed * td.freq * 1.2 + td.phase - u * 3.1) * (0.04 + u * 0.24);
          const waveZ = Math.sin(elapsed * td.freq * 0.9 + td.phase - u * 2.5) * u * 0.22;
          td.tube.centers[i].set(
            td.anchorX + (td.spreadX * Math.pow(u, 1.05) + arch) * reach + waveX,
            td.anchorY + td.heightY * Math.pow(u, 0.85) * reach + waveY,
            -0.14 + td.backZ * Math.sin(u * Math.PI * 0.7) * reach + waveZ,
          );
        }
        td.tube.updateFromCenters(true);
      }

      atmosphere.strength = env * 0.64;
      atmosphere.fogColor.copy(_fogSlender);
      atmosphere.fogDensityBoost = env * 0.0068;
      atmosphere.sunIntensityMul = 1 - env * 0.36;
      atmosphere.hemiIntensityMul = 1 - env * 0.22;
      atmosphere.vignetteOpacity = env * 0.34;
      atmosphere.vignetteTint = 'slender';
    }
  };

  const stop = () => {
    activeKind = null;
    hideAll();
  };

  const trackAllDynamicGeos = () => {
    for (const kt of krakenTentacles) geos.push(kt.tube.geo);
    for (const ht of nessieHumpTubes) geos.push(ht.geo);
    geos.push(nessieNeckTube.geo);
    for (const td of slenderTendrils) geos.push(td.tube.geo);
  };
  trackAllDynamicGeos();

  return {
    trigger,
    stop,
    update,
    getActiveKind: () => activeKind,
    getAtmosphereOverlay: () => atmosphere,
    dispose: () => {
      scene.remove(krakenGroup);
      scene.remove(nessieGroup);
      scene.remove(slenderGroup);
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
