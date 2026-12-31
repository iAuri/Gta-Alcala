import * as THREE from 'three';
import type { GrowPotStage } from '../shared/types.ts';

function seededHash(a: number, b: number, seed: number): number {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export interface CannabisPlantPalette {
  stemMat: THREE.Material;
  leafDarkMat: THREE.Material;
  leafBrightMat: THREE.Material;
  leafSproutMat: THREE.Material;
  budBaseMat: THREE.Material;
  budBrightMat: THREE.Material;
  pistilMat: THREE.Material;
  trichomeMat: THREE.Material;
}

const LEAFLET_GEO_CACHE = new Map<string, THREE.BufferGeometry>();
const SHARED_CALYX_GEO_CACHE = new Map<string, THREE.BufferGeometry>();

/**
 * Generates a realistic serrated lanceolate cannabis leaflet along +Z from petiole origin (0,0,0),
 * complete with forward-angled marginal serrations, central V-fold, raised midrib & natural tip droop.
 */
export function getSerratedLeafletGeometry(
  length = 0.34,
  maxHalfWidth = 0.056,
  teeth = 7,
): THREE.BufferGeometry {
  const key = `${length.toFixed(3)}_${maxHalfWidth.toFixed(3)}_${teeth}`;
  const existing = LEAFLET_GEO_CACHE.get(key);
  if (existing) return existing;

  const shape = new THREE.Shape();
  shape.moveTo(0, 0);

  // Taper profile of a cannabis leaflet: slender base -> widest around t=0.40 -> acuminate tip at t=1.0
  const widthAt = (t: number): number => {
    if (t <= 0) return 0;
    if (t >= 1) return 0;
    const bell = Math.sin(Math.pow(t, 0.72) * Math.PI);
    return maxHalfWidth * bell * (1 - 0.15 * t);
  };

  // Left margin going from base -> tip with sawtooth serrations pointing forward
  const leftPts: Array<[number, number]> = [[0, 0]];
  const stepSpan = 0.88 / teeth;
  for (let i = 0; i < teeth; i++) {
    const t0 = 0.07 + i * stepSpan;
    const tPeak = t0 + stepSpan * 0.62;
    const tNotch = t0 + stepSpan * 0.94;
    const wNotchIn = widthAt(t0) * 0.8;
    const wToothOut = widthAt(tPeak) * 1.18;
    const wNotchNext = widthAt(tNotch) * 0.76;
    leftPts.push([-wNotchIn, t0 * length]);
    leftPts.push([-wToothOut, tPeak * length]);
    if (i === teeth - 1) {
      leftPts.push([-wNotchNext * 0.65, tNotch * length]);
    }
  }
  leftPts.push([0, length]);

  // Draw left side -> tip -> mirrored right side back to petiole base
  for (let i = 1; i < leftPts.length; i++) {
    shape.lineTo(leftPts[i][0], leftPts[i][1]);
  }
  for (let i = leftPts.length - 2; i >= 0; i--) {
    shape.lineTo(-leftPts[i][0], leftPts[i][1]);
  }

  const geo = new THREE.ShapeGeometry(shape, 1);
  // Rotate so X stays width, Z is leaf length (+Z), and Y is thickness/arch
  geo.rotateX(-Math.PI / 2);

  // Add realistic botanical midrib V-fold + upward arch + gentle tip droop
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, z / Math.max(0.01, length)));
    const arch = Math.sin(t * Math.PI) * length * 0.075 - t * t * length * 0.17;
    const vFold = Math.abs(x) * 0.18;
    const midribBump = Math.exp(-(x * x) / Math.max(1e-5, maxHalfWidth * maxHalfWidth * 0.08)) * 0.004 * (1 - t * 0.6);
    pos.setY(i, pos.getY(i) + arch + vFold + midribBump);
  }
  geo.computeVertexNormals();
  geo.userData.shared = true;
  LEAFLET_GEO_CACHE.set(key, geo);
  return geo;
}

function getCalyxGeo(radius = 0.028): THREE.BufferGeometry {
  const key = radius.toFixed(3);
  const existing = SHARED_CALYX_GEO_CACHE.get(key);
  if (existing) return existing;
  const geo = new THREE.DodecahedronGeometry(radius, 0);
  geo.scale(0.85, 1.38, 0.85);
  geo.userData.shared = true;
  SHARED_CALYX_GEO_CACHE.set(key, geo);
  return geo;
}

/**
 * Builds a palmate compound cannabis fan leaf (3, 5, 7, or 9 serrated leaflets radiating
 * from a slender petiole node).
 */
export function buildPalmateCannabisLeaf(
  palette: CannabisPlantPalette,
  scale = 1,
  leafletCount: 3 | 5 | 7 | 9 = 7,
  isSprout = false,
  castShadow = true,
): THREE.Group {
  const group = new THREE.Group();

  // Petiole stem leading to palmate junction
  const petioleLen = 0.075 * scale;
  const petiole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0032 * scale, 0.0052 * scale, petioleLen, 5),
    palette.stemMat,
  );
  petiole.rotation.x = Math.PI / 2 - 0.14;
  petiole.position.set(0, Math.sin(0.14) * petioleLen * 0.5, petioleLen * 0.5);
  group.add(petiole);

  const hub = new THREE.Group();
  hub.position.set(0, Math.sin(0.14) * petioleLen, petioleLen);
  group.add(hub);

  const angleMap: Record<3 | 5 | 7 | 9, number[]> = {
    3: [-0.62, 0, 0.62],
    5: [-1.08, -0.52, 0, 0.52, 1.08],
    7: [-1.42, -0.94, -0.45, 0, 0.45, 0.94, 1.42],
    9: [-1.76, -1.32, -0.88, -0.43, 0, 0.43, 0.88, 1.32, 1.76],
  };
  const angles = angleMap[leafletCount];
  const centerIdx = (angles.length - 1) / 2;

  angles.forEach((ang, idx) => {
    const dist = Math.abs(idx - centerIdx);
    const ratio =
      dist < 0.1 ? 1.0 : dist <= 1.1 ? 0.85 : dist <= 2.1 ? 0.65 : dist <= 3.1 ? 0.44 : 0.28;
    const len = 0.31 * scale * ratio;
    const halfW = (isSprout ? 0.056 : 0.048) * scale * Math.pow(ratio, 0.82);
    const teeth = dist >= 3 ? 4 : dist >= 2 ? 5 : 7;
    const geo = getSerratedLeafletGeometry(len, halfW, teeth);
    const mat = isSprout
      ? palette.leafSproutMat
      : idx % 2 === 0
        ? palette.leafDarkMat
        : palette.leafBrightMat;

    const leaflet = new THREE.Mesh(geo, mat);
    leaflet.rotation.y = ang;
    leaflet.rotation.x = 0.06 + dist * 0.065;
    leaflet.castShadow = castShadow;
    leaflet.receiveShadow = true;
    hub.add(leaflet);
  });

  return group;
}

/**
 * Builds a realistic multi-calyx cannabis flower / cola cluster with protruding small sugar leaves,
 * amber curled pistils, and shimmering resin trichome tips.
 */
function buildCannabisCola(
  palette: CannabisPlantPalette,
  height: number,
  radius: number,
  dense: boolean,
  seed: number,
  castShadow: boolean,
): THREE.Group {
  const cola = new THREE.Group();
  const calyxCount = dense ? 18 : 10;
  const baseCalyxGeo = getCalyxGeo(radius * 0.42);
  const sugarLeafletGeo = getSerratedLeafletGeometry(radius * 1.45, radius * 0.26, 4);

  for (let i = 0; i < calyxCount; i++) {
    const frac = i / calyxCount;
    const rRing = radius * (1 - frac * 0.62) * 0.56;
    const ang = i * 2.39996 + seed * 0.7;
    const y = frac * height - height * 0.14;
    const calyx = new THREE.Mesh(
      baseCalyxGeo,
      i % 2 === 0 ? palette.budBaseMat : palette.budBrightMat,
    );
    calyx.position.set(Math.cos(ang) * rRing, y, Math.sin(ang) * rRing);
    calyx.rotation.set(
      (seededHash(i, 1, seed) - 0.5) * 0.65,
      ang,
      (seededHash(i, 2, seed) - 0.5) * 0.65,
    );
    calyx.scale.setScalar(0.82 + (1 - frac) * 0.45);
    calyx.castShadow = castShadow;
    cola.add(calyx);

    // Small protruding serrated sugar leaves emerging between calyx tiers
    if (i % 2 === 0 && frac < 0.88) {
      const sl = new THREE.Mesh(sugarLeafletGeo, palette.leafBrightMat);
      sl.position.set(Math.cos(ang + 0.35) * rRing * 0.5, y - 0.01, Math.sin(ang + 0.35) * rRing * 0.5);
      sl.rotation.y = ang + 0.35;
      sl.rotation.x = -0.35 - frac * 0.25;
      cola.add(sl);
    }

    // Fine amber stigma/pistil hairs + glistening crystal trichome caps
    if (dense || i % 2 === 1) {
      const hairLen = radius * (dense ? 0.52 : 0.36);
      const hair = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0018, 0.0032, hairLen, 4),
        palette.pistilMat,
      );
      hair.position.set(
        Math.cos(ang) * (rRing + radius * 0.26),
        y + radius * 0.18,
        Math.sin(ang) * (rRing + radius * 0.26),
      );
      hair.rotation.z = -Math.cos(ang) * 0.85;
      hair.rotation.x = Math.sin(ang) * 0.85;
      cola.add(hair);
    }

    if (i % (dense ? 1 : 2) === 0) {
      const trich = new THREE.Mesh(
        new THREE.OctahedronGeometry(dense ? 0.011 : 0.008, 0),
        palette.trichomeMat,
      );
      trich.position.set(
        Math.cos(ang + 0.4) * (rRing + radius * 0.24),
        y + radius * 0.12,
        Math.sin(ang + 0.4) * (rRing + radius * 0.24),
      );
      cola.add(trich);
    }
  }

  return cola;
}

/**
 * Full botanical cannabis plant assembly anchored at soil surface `(0, 0, 0)`.
 * Used identically inside the live house grow room (`buildGrowBayAnchor`) and the interactive `GrowRoom3D` chamber.
 */
export function buildCannabisPlantGroup(opts: {
  stage: GrowPotStage;
  progressPct?: number;
  readyToHarvest?: boolean;
  slotIndex: number;
  palette: CannabisPlantPalette;
  castShadow?: boolean;
  maxScale?: number;
}): THREE.Group {
  const {
    stage,
    progressPct = stage === 'ready' ? 100 : stage === 'flowering' ? 78 : stage === 'veg' ? 48 : stage === 'sprout' ? 20 : 6,
    readyToHarvest = stage === 'ready',
    slotIndex,
    palette,
    castShadow = true,
    maxScale = 1,
  } = opts;

  const root = new THREE.Group();
  if (stage === 'empty') return root;

  if (stage === 'seed') {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.036 * maxScale, 8, 8),
      palette.stemMat,
    );
    shell.scale.set(1.15, 0.82, 0.92);
    shell.position.set(-0.02, 0.022 * maxScale, 0.01);
    root.add(shell);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.01, 0.01 * maxScale, 0),
      new THREE.Vector3(0.01, 0.075 * maxScale, 0),
      new THREE.Vector3(0.028, 0.13 * maxScale, 0.018),
    ]);
    const hook = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 8, 0.011 * maxScale, 6, false),
      palette.leafSproutMat,
    );
    hook.castShadow = castShadow;
    root.add(hook);

    const firstPair = buildPalmateCannabisLeaf(palette, 0.32 * maxScale, 3, true, castShadow);
    firstPair.position.set(0.028, 0.13 * maxScale, 0.018);
    firstPair.rotation.y = slotIndex * 0.9;
    root.add(firstPair);
    return root;
  }

  if (stage === 'sprout') {
    const h = 0.27 * maxScale;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012 * maxScale, 0.02 * maxScale, h, 7),
      palette.stemMat,
    );
    stem.position.y = h * 0.5;
    stem.castShadow = castShadow;
    root.add(stem);

    for (const side of [-1, 1]) {
      const cot = new THREE.Mesh(
        getSerratedLeafletGeometry(0.11 * maxScale, 0.026 * maxScale, 3),
        palette.leafSproutMat,
      );
      cot.position.set(0, h * 0.62, 0);
      cot.rotation.y = side * Math.PI * 0.5;
      cot.rotation.x = 0.28;
      root.add(cot);
    }

    const fanA = buildPalmateCannabisLeaf(palette, 0.54 * maxScale, 3, true, castShadow);
    fanA.position.y = h * 0.92;
    fanA.rotation.y = slotIndex * 1.1;
    root.add(fanA);

    const fanB = buildPalmateCannabisLeaf(palette, 0.44 * maxScale, 5, true, castShadow);
    fanB.position.y = h * 0.97;
    fanB.rotation.y = slotIndex * 1.1 + Math.PI;
    root.add(fanB);
    return root;
  }

  // veg | flowering | ready
  const isFlowering = stage === 'flowering' || readyToHarvest;
  const growthFrac = Math.max(0.38, Math.min(1, progressPct / 100));
  const baseH = readyToHarvest ? 1.14 : isFlowering ? 0.94 : 0.72;
  const height = baseH * (0.78 + growthFrac * 0.26) * maxScale;

  const mainStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016 * maxScale, 0.044 * maxScale, height, 9),
    palette.stemMat,
  );
  mainStem.position.y = height * 0.5;
  mainStem.castShadow = castShadow;
  root.add(mainStem);

  const branchCount = readyToHarvest ? 10 : isFlowering ? 8 : 6;
  for (let i = 0; i < branchCount; i++) {
    const frac = 0.2 + (i / branchCount) * 0.66;
    const yPos = frac * height;
    const yaw = i * 2.39996 + slotIndex * 0.95; // golden angle phyllotaxis
    const brLen = (1 - frac * 0.48) * (readyToHarvest ? 0.42 : isFlowering ? 0.35 : 0.28) * maxScale;

    const branch = new THREE.Group();
    branch.position.y = yPos;
    branch.rotation.y = yaw;

    const twigTilt = 0.92;
    const twig = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0075 * maxScale, 0.015 * maxScale, brLen, 6),
      palette.stemMat,
    );
    twig.rotation.z = -twigTilt;
    twig.position.set(Math.sin(twigTilt) * brLen * 0.5, Math.cos(twigTilt) * brLen * 0.5, 0);
    twig.castShadow = castShadow;
    branch.add(twig);

    const leafScale = (readyToHarvest ? 0.92 : isFlowering ? 0.84 : 0.76) * (1 - frac * 0.3) * maxScale;
    const leafletCount: 5 | 7 | 9 = frac < 0.28 ? 5 : frac < 0.66 ? 7 : 5;
    const fanLeaf = buildPalmateCannabisLeaf(palette, leafScale, leafletCount, false, castShadow);
    fanLeaf.position.set(Math.sin(twigTilt) * brLen * 0.94, Math.cos(twigTilt) * brLen * 0.94, 0);
    fanLeaf.rotation.y = Math.PI * 0.5;
    fanLeaf.rotation.x = 0.14;
    branch.add(fanLeaf);

    // Mid-branch opposing secondary fan leaf on bushy mature plants
    if (i < branchCount - 2 && frac > 0.25) {
      const innerLeaf = buildPalmateCannabisLeaf(palette, leafScale * 0.62, 5, false, castShadow);
      innerLeaf.position.set(Math.sin(twigTilt) * brLen * 0.48, Math.cos(twigTilt) * brLen * 0.48, 0);
      innerLeaf.rotation.y = Math.PI * 0.5 + 0.55;
      innerLeaf.rotation.x = 0.22;
      branch.add(innerLeaf);
    }

    // Lateral node buds on flowering/ready plants
    if (isFlowering && i >= 1) {
      const sideCola = buildCannabisCola(
        palette,
        (readyToHarvest ? 0.18 : 0.12) * maxScale,
        (readyToHarvest ? 0.068 : 0.048) * maxScale,
        readyToHarvest,
        101 + i * 17 + slotIndex,
        castShadow,
      );
      sideCola.position.set(
        Math.sin(twigTilt) * brLen * 0.62,
        Math.cos(twigTilt) * brLen * 0.62 + 0.04 * maxScale,
        0,
      );
      branch.add(sideCola);
    }

    root.add(branch);
  }

  // Crown canopy leaves
  for (let c = 0; c < 3; c++) {
    const crownLeaf = buildPalmateCannabisLeaf(
      palette,
      (readyToHarvest ? 0.64 : 0.58) * maxScale,
      5,
      false,
      castShadow,
    );
    crownLeaf.position.y = height - 0.14 * maxScale + c * 0.03 * maxScale;
    crownLeaf.rotation.y = slotIndex * 1.1 + c * 2.094;
    crownLeaf.rotation.x = 0.18;
    root.add(crownLeaf);
  }

  // Dense apical main cola on flowering / ready stages
  if (isFlowering) {
    const apicalCola = buildCannabisCola(
      palette,
      (readyToHarvest ? 0.34 : 0.22) * maxScale,
      (readyToHarvest ? 0.098 : 0.068) * maxScale,
      readyToHarvest,
      409 + slotIndex * 31,
      castShadow,
    );
    apicalCola.position.y = height + (readyToHarvest ? 0.05 : 0.015) * maxScale;
    root.add(apicalCola);
  }

  return root;
}
