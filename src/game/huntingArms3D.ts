import * as THREE from 'three';

export interface HunterArmMaterials {
  skinMat: THREE.MeshPhysicalMaterial;
  nailMat: THREE.MeshPhysicalMaterial;
  sleeveMat: THREE.MeshPhysicalMaterial;
  cuffMat: THREE.MeshPhysicalMaterial;
  strapMat: THREE.MeshPhysicalMaterial;
  watchMetalMat: THREE.MeshPhysicalMaterial;
  watchGlassMat: THREE.MeshPhysicalMaterial;
  watchDialMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

interface FingerJoints {
  base: THREE.Group;
  mid: THREE.Group;
  tip: THREE.Group;
}

export interface ArticulatedHandRig {
  /** Move/rotate this group to position the wrist/palm anchor cleanly on the gun or reload path. */
  group: THREE.Group;
  /** Shoulder/elbow anchor inside gunPivot space — the forearm always aims smoothly back here! */
  forearmPivot: THREE.Group;
  fingers: [FingerJoints, FingerJoints, FingerJoints, FingerJoints]; // index, middle, ring, pinky
  thumb: { base: THREE.Group; tip: THREE.Group };
  /** Curl values (0 = open palm, 1 = tight grip around cylindrical walnut forend/stock). */
  setGripPose: (indexCurl: number, othersCurl: number, thumbCurl: number, spread?: number) => void;
  /** Aim the forearm mesh cleanly from wrist back to a local target point in the arm's parent space. */
  aimForearmToward: (targetInParentSpace: THREE.Vector3) => void;
  dispose: () => void;
}

function makeSeededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createSkinTextures(maxAnisotropy: number) {
  const size = 512;
  const rand = makeSeededRand(88421);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Warm outdoor Andalusian tanned skin tone base
  const grad = aCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#c8926e');
  grad.addColorStop(0.5, '#cf9c79');
  grad.addColorStop(1, '#bd8562');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = 'rgb(168,168,168)'; // ~0.66 roughness base
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  // Subtle subsurface pinkish warmth patches + sun-kissed mottling
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 54;
    const warm = rand() > 0.4;
    const rg = aCtx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, warm ? 'rgba(205, 128, 108, 0.08)' : 'rgba(155, 102, 72, 0.08)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = rg;
    aCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Faint cool bluish-olive dorsal veins underneath skin
  aCtx.strokeStyle = 'rgba(72, 108, 106, 0.11)';
  aCtx.lineCap = 'round';
  for (let v = 0; v < 5; v++) {
    let vx = 80 + rand() * (size - 160);
    let vy = 0;
    aCtx.lineWidth = 3 + rand() * 3.5;
    aCtx.beginPath();
    aCtx.moveTo(vx, vy);
    for (let s = 0; s < 8; s++) {
      vx += (rand() - 0.5) * 44;
      vy += size / 7;
      aCtx.lineTo(vx, vy);
    }
    aCtx.stroke();
  }

  // Fine epidermal skin pores & micro-grain
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const pr = 0.7 + rand() * 1.4;
    const dark = rand() > 0.45;
    aCtx.fillStyle = dark ? 'rgba(130, 82, 58, 0.08)' : 'rgba(232, 192, 165, 0.07)';
    aCtx.beginPath();
    aCtx.arc(x, y, pr, 0, Math.PI * 2);
    aCtx.fill();

    const bv = dark ? 108 : 146;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.34)`;
    bCtx.fillRect(x, y, 2, 2);

    const rv = Math.round(150 + rand() * 52);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rCtx.fillRect(x, y, 3, 3);
  }

  // Subtle horizontal knuckle / wrist creases
  for (let c = 0; c < 18; c++) {
    const y = 30 + rand() * (size - 60);
    const x = rand() * (size * 0.4);
    const len = 80 + rand() * 210;
    aCtx.strokeStyle = 'rgba(116, 70, 48, 0.13)';
    aCtx.lineWidth = 1.1 + rand() * 1.1;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 8, x + len, y);
    aCtx.stroke();

    bCtx.strokeStyle = 'rgba(78, 78, 78, 0.45)';
    bCtx.lineWidth = 1.3;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 8, x + len, y);
    bCtx.stroke();
  }

  // Delicate dark forearm hairs
  aCtx.strokeStyle = 'rgba(58, 38, 25, 0.22)';
  aCtx.lineWidth = 0.85;
  for (let h = 0; h < 260; h++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 6 + rand() * 10;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.quadraticCurveTo(x + len * 0.35, y + len * 0.35, x + len * 0.15, y + len);
    aCtx.stroke();
  }

  const setup = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAnisotropy;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  return {
    map: setup(albedoCanvas, true),
    roughnessMap: setup(roughCanvas, false),
    bumpMap: setup(bumpCanvas, false),
  };
}

function createWaxedCanvasSleeveTextures(maxAnisotropy: number) {
  const size = 512;
  const rand = makeSeededRand(4419);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Andalusian olive-drab waxed cotton field jacket
  aCtx.fillStyle = '#38412f';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(208,208,208)';
  rCtx.fillRect(0, 0, size, size);

  // Tight diagonal twill weave
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const diag = ((x + y) >> 2) % 2 === 0;
      const shade = diag ? 6 : -6;
      const jitter = Math.round((rand() - 0.5) * 10);
      aCtx.fillStyle = `rgb(${56 + shade + jitter},${65 + shade + jitter},${47 + shade + jitter})`;
      aCtx.fillRect(x, y, 4, 4);

      const bv = diag ? 148 : 108;
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, 4, 4);

      const rv = diag ? 198 : 226;
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, y, 4, 4);
    }
  }

  // Subtle waxed wear streaks & soft sleeve crease bands
  for (let i = 0; i < 16; i++) {
    const cy = (i / 16) * size + (rand() - 0.5) * 20;
    const g = aCtx.createLinearGradient(0, cy - 16, 0, cy + 16);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, i % 2 === 0 ? 'rgba(18, 22, 15, 0.24)' : 'rgba(92, 102, 78, 0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(0, cy - 16, size, 32);

    const bg = bCtx.createLinearGradient(0, cy - 14, 0, cy + 14);
    bg.addColorStop(0, 'rgba(128,128,128,0)');
    bg.addColorStop(0.5, i % 2 === 0 ? 'rgba(70,70,70,0.45)' : 'rgba(185,185,185,0.35)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, cy - 14, size, 28);
  }

  // Crisp field-jacket double seam line
  aCtx.strokeStyle = 'rgba(26, 30, 21, 0.65)';
  aCtx.lineWidth = 3;
  aCtx.beginPath();
  aCtx.moveTo(256, 0);
  aCtx.lineTo(256, size);
  aCtx.stroke();
  aCtx.setLineDash([7, 5]);
  aCtx.strokeStyle = 'rgba(155, 138, 104, 0.55)';
  aCtx.lineWidth = 1.6;
  aCtx.beginPath();
  aCtx.moveTo(248, 0);
  aCtx.lineTo(248, size);
  aCtx.moveTo(264, 0);
  aCtx.lineTo(264, size);
  aCtx.stroke();
  aCtx.setLineDash([]);

  const setup = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAnisotropy;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  return {
    map: setup(albedoCanvas, true),
    bumpMap: setup(bumpCanvas, false),
    roughnessMap: setup(roughCanvas, false),
  };
}

function createRibbedCuffTextures(maxAnisotropy: number) {
  const size = 256;
  const aC = document.createElement('canvas');
  aC.width = size;
  aC.height = size;
  const aCtx = aC.getContext('2d')!;
  const bC = document.createElement('canvas');
  bC.width = size;
  bC.height = size;
  const bCtx = bC.getContext('2d')!;

  aCtx.fillStyle = '#24221d';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(110,110,110)';
  bCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 8) {
    aCtx.fillStyle = '#332f28';
    aCtx.fillRect(x, 0, 4, size);
    aCtx.fillStyle = '#1b1915';
    aCtx.fillRect(x + 4, 0, 4, size);

    bCtx.fillStyle = 'rgb(205,205,205)';
    bCtx.fillRect(x, 0, 4, size);
    bCtx.fillStyle = 'rgb(65,65,65)';
    bCtx.fillRect(x + 4, 0, 4, size);
  }

  const map = new THREE.CanvasTexture(aC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bC);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;
  return { map, bumpMap };
}

function createWatchDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#121614';
  ctx.beginPath();
  ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    const r0 = major ? 92 : 104;
    const r1 = 114;
    ctx.strokeStyle = major ? '#d8e3c8' : '#70786c';
    ctx.lineWidth = major ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Crisp analog lume hands
  ctx.strokeStyle = '#e7f0d4';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + 42, cy - 36);
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx - 24, cy - 72);
  ctx.stroke();

  ctx.fillStyle = '#c2a061';
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHunterArmMaterials(maxAnisotropy: number): HunterArmMaterials {
  const skinTex = createSkinTextures(maxAnisotropy);
  const sleeveTex = createWaxedCanvasSleeveTextures(maxAnisotropy);
  const cuffTex = createRibbedCuffTextures(maxAnisotropy);
  const watchDialTex = createWatchDialTexture(maxAnisotropy);

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: skinTex.map,
    roughnessMap: skinTex.roughnessMap,
    bumpMap: skinTex.bumpMap,
    bumpScale: 0.0022,
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.24,
    sheenRoughness: 0.74,
    sheenColor: new THREE.Color(0xe6a68d),
    clearcoat: 0.07,
    clearcoatRoughness: 0.65,
  });

  const nailMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3bfb0,
    roughness: 0.3,
    metalness: 0.0,
    clearcoat: 0.52,
    clearcoatRoughness: 0.26,
  });

  const sleeveMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: sleeveTex.map,
    bumpMap: sleeveTex.bumpMap,
    bumpScale: 0.0045,
    roughnessMap: sleeveTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.38,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x636e56),
  });

  const cuffMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: cuffTex.map,
    bumpMap: cuffTex.bumpMap,
    bumpScale: 0.0055,
    roughness: 0.93,
    metalness: 0.0,
    sheen: 0.25,
    sheenRoughness: 0.9,
    sheenColor: new THREE.Color(0x4a453c),
  });

  const strapMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b2619,
    roughness: 0.62,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.5,
  });

  const watchMetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x8f8a82,
    roughness: 0.32,
    metalness: 0.88,
  });

  const watchGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef5f0,
    transparent: true,
    opacity: 0.22,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  const watchDialMat = new THREE.MeshStandardMaterial({
    map: watchDialTex,
    roughness: 0.48,
    metalness: 0.1,
  });

  return {
    skinMat,
    nailMat,
    sleeveMat,
    cuffMat,
    strapMat,
    watchMetalMat,
    watchGlassMat,
    watchDialMat,
    dispose: () => {
      skinTex.map.dispose();
      skinTex.roughnessMap.dispose();
      skinTex.bumpMap.dispose();
      sleeveTex.map.dispose();
      sleeveTex.bumpMap.dispose();
      sleeveTex.roughnessMap.dispose();
      cuffTex.map.dispose();
      cuffTex.bumpMap.dispose();
      watchDialTex.dispose();
      skinMat.dispose();
      nailMat.dispose();
      sleeveMat.dispose();
      cuffMat.dispose();
      strapMat.dispose();
      watchMetalMat.dispose();
      watchGlassMat.dispose();
      watchDialMat.dispose();
    },
  };
}

/**
 * Builds an anatomically sculpted PBR first-person hunter hand + articulated fingers + forearm +
 * field jacket sleeve (+ optional field watch on left wrist).
 *
 * Local coordinate convention (inside `group`):
 * - Palm center sits near (0, 0, 0)
 * - Fingers extend forward toward -Z
 * - Wrist sits at +Z ≈ +0.052 and forearm aims dynamically toward any target elbow/shoulder point!
 * - For `side === 'left'`: thumb sits on +X side (facing gun), fingers curl toward +Y (cradling forend from below/left).
 * - For `side === 'right'`: mirrored so thumb sits on -X side (wrapping pistol grip).
 */
export function buildArticulatedHunterArm(
  side: 'left' | 'right',
  armMats: HunterArmMaterials,
): ArticulatedHandRig {
  const s = side === 'left' ? 1 : -1;
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  // --- 1. Sculpted Palm & Metacarpal Arch ---
  const palmShape = new THREE.Shape();
  palmShape.moveTo(-0.036, -0.044);
  palmShape.quadraticCurveTo(-0.044, -0.01, -0.041, 0.03);
  palmShape.quadraticCurveTo(-0.036, 0.048, -0.018, 0.049);
  palmShape.lineTo(0.018, 0.049);
  palmShape.quadraticCurveTo(0.038, 0.045, 0.041, 0.025);
  palmShape.quadraticCurveTo(0.045, -0.01, 0.034, -0.044);
  palmShape.quadraticCurveTo(0, -0.054, -0.036, -0.044);

  const palmGeo = track(
    new THREE.ExtrudeGeometry(palmShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.0085,
      bevelSize: 0.007,
      bevelSegments: 3,
      curveSegments: 10,
    }),
  );
  palmGeo.center();
  palmGeo.rotateX(Math.PI / 2); // palm spans X/Z, thickness along Y
  const palm = new THREE.Mesh(palmGeo, armMats.skinMat);
  palm.scale.set(1.0, 0.92, 1.02);
  group.add(palm);

  // Thenar (thumb muscle pad) & hypothenar (pinky edge pad) for realistic palm contour
  const thenar = new THREE.Mesh(track(new THREE.SphereGeometry(0.021, 10, 8)), armMats.skinMat);
  thenar.scale.set(0.95, 0.72, 1.32);
  thenar.position.set(s * 0.026, 0.008, 0.016);
  group.add(thenar);

  const hypothenar = new THREE.Mesh(track(new THREE.SphereGeometry(0.017, 10, 8)), armMats.skinMat);
  hypothenar.scale.set(0.85, 0.65, 1.45);
  hypothenar.position.set(-s * 0.028, 0.005, 0.014);
  group.add(hypothenar);

  // Subtle dorsal tendon ridges running toward the knuckles
  const tendonGeo = track(new THREE.CylinderGeometry(0.0032, 0.0042, 0.068, 6));
  tendonGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const tx = s * (0.024 - i * 0.016);
    const tendon = new THREE.Mesh(tendonGeo, armMats.skinMat);
    tendon.position.set(tx, -0.0125, -0.006);
    tendon.rotation.y = s * (0.14 - i * 0.08);
    group.add(tendon);
  }

  // --- 2. Articulated Multi-Segment Fingers (Index, Middle, Ring, Pinky) ---
  const fingerSpecs = [
    { x: s * 0.029, z: -0.044, r: 0.0094, l1: 0.036, l2: 0.025, l3: 0.021 }, // index
    { x: s * 0.01, z: -0.048, r: 0.0098, l1: 0.041, l2: 0.028, l3: 0.022 }, // middle
    { x: -s * 0.01, z: -0.045, r: 0.0092, l1: 0.037, l2: 0.026, l3: 0.02 }, // ring
    { x: -s * 0.028, z: -0.038, r: 0.0079, l1: 0.029, l2: 0.02, l3: 0.017 }, // pinky
  ];

  const nailGeo = track(new THREE.BoxGeometry(0.0105, 0.0024, 0.012));

  const buildFinger = (spec: (typeof fingerSpecs)[number]): FingerJoints => {
    const base = new THREE.Group();
    base.position.set(spec.x, 0.002, spec.z);

    // Knuckle cap
    const knk = new THREE.Mesh(track(new THREE.SphereGeometry(spec.r * 1.08, 8, 6)), armMats.skinMat);
    knk.scale.set(1.0, 0.88, 1.0);
    base.add(knk);

    // Proximal phalanx
    const p1 = new THREE.Mesh(
      track(new THREE.CylinderGeometry(spec.r * 0.88, spec.r, spec.l1, 9)),
      armMats.skinMat,
    );
    p1.rotation.x = Math.PI / 2;
    p1.position.z = -spec.l1 * 0.5;
    base.add(p1);

    const mid = new THREE.Group();
    mid.position.set(0, 0, -spec.l1);
    const j1 = new THREE.Mesh(track(new THREE.SphereGeometry(spec.r * 0.88, 8, 6)), armMats.skinMat);
    mid.add(j1);

    const p2 = new THREE.Mesh(
      track(new THREE.CylinderGeometry(spec.r * 0.78, spec.r * 0.88, spec.l2, 9)),
      armMats.skinMat,
    );
    p2.rotation.x = Math.PI / 2;
    p2.position.z = -spec.l2 * 0.5;
    mid.add(p2);

    const tip = new THREE.Group();
    tip.position.set(0, 0, -spec.l2);
    const j2 = new THREE.Mesh(track(new THREE.SphereGeometry(spec.r * 0.78, 8, 6)), armMats.skinMat);
    tip.add(j2);

    const p3 = new THREE.Mesh(
      track(new THREE.CylinderGeometry(spec.r * 0.62, spec.r * 0.78, spec.l3, 9)),
      armMats.skinMat,
    );
    p3.rotation.x = Math.PI / 2;
    p3.position.z = -spec.l3 * 0.5;
    tip.add(p3);

    const pad = new THREE.Mesh(track(new THREE.SphereGeometry(spec.r * 0.62, 8, 6)), armMats.skinMat);
    pad.position.z = -spec.l3;
    tip.add(pad);

    // Subtle realistic fingernail on dorsal side (-Y)
    const nail = new THREE.Mesh(nailGeo, armMats.nailMat);
    nail.scale.set(spec.r / 0.0094, 1, spec.r / 0.0094);
    nail.position.set(0, -spec.r * 0.62, -spec.l3 * 0.68);
    tip.add(nail);

    mid.add(tip);
    base.add(mid);
    group.add(base);
    return { base, mid, tip };
  };

  const fingers: [FingerJoints, FingerJoints, FingerJoints, FingerJoints] = [
    buildFinger(fingerSpecs[0]),
    buildFinger(fingerSpecs[1]),
    buildFinger(fingerSpecs[2]),
    buildFinger(fingerSpecs[3]),
  ];

  // --- 3. Articulated Opposable Thumb ---
  const thumbBase = new THREE.Group();
  thumbBase.position.set(s * 0.04, 0.011, 0.004);
  const t1 = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.0108, 0.0128, 0.038, 9)),
    armMats.skinMat,
  );
  t1.rotation.x = Math.PI / 2;
  t1.position.z = -0.019;
  const tJoint = new THREE.Mesh(track(new THREE.SphereGeometry(0.0108, 8, 6)), armMats.skinMat);
  tJoint.position.z = -0.038;
  thumbBase.add(t1, tJoint);

  const thumbTip = new THREE.Group();
  thumbTip.position.set(0, 0, -0.038);
  const t2 = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.0088, 0.0106, 0.028, 9)),
    armMats.skinMat,
  );
  t2.rotation.x = Math.PI / 2;
  t2.position.z = -0.014;
  const tPad = new THREE.Mesh(track(new THREE.SphereGeometry(0.0088, 8, 6)), armMats.skinMat);
  tPad.position.z = -0.028;
  const tNail = new THREE.Mesh(nailGeo, armMats.nailMat);
  tNail.scale.set(1.18, 1.0, 1.05);
  tNail.position.set(s * 0.006, -0.003, -0.019);
  tNail.rotation.z = -s * 1.1;
  thumbTip.add(t2, tPad, tNail);
  thumbBase.add(thumbTip);
  group.add(thumbBase);

  // --- 4. Contoured Wrist + Muscular Forearm + Ribbed Cuff + Waxed Jacket Sleeve ---
  const forearmPivot = new THREE.Group();
  forearmPivot.position.set(0, 0.001, 0.044);
  group.add(forearmPivot);

  // Wrist joint blend sphere so forearm never shows a gap during sharp wrist twists
  const wristJoint = new THREE.Mesh(track(new THREE.SphereGeometry(0.03, 10, 8)), armMats.skinMat);
  wristJoint.scale.set(1.1, 0.84, 1.0);
  forearmPivot.add(wristJoint);

  // Skin forearm extending along +Z (0 -> 0.13m bare wrist/forearm before jacket cuff)
  const forearmPts = [
    new THREE.Vector2(0.026, 0.0),
    new THREE.Vector2(0.031, 0.045),
    new THREE.Vector2(0.037, 0.105),
    new THREE.Vector2(0.042, 0.175),
    new THREE.Vector2(0.045, 0.28),
  ];
  const bareForearmGeo = track(new THREE.LatheGeometry(forearmPts, 16));
  bareForearmGeo.rotateX(Math.PI / 2); // extends toward +Z
  const bareForearm = new THREE.Mesh(bareForearmGeo, armMats.skinMat);
  bareForearm.scale.set(1.09, 0.86, 1.0);
  forearmPivot.add(bareForearm);

  // Classic Field Watch on left wrist (subtle realistic leather + brushed steel detail!)
  if (side === 'left') {
    const watchGroup = new THREE.Group();
    watchGroup.position.set(0, 0, 0.048);
    const strap = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.032, 0.0065, 8, 22)),
      armMats.strapMat,
    );
    strap.scale.set(1.07, 0.84, 1.25);
    watchGroup.add(strap);

    const caseMesh = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0175, 0.0175, 0.009, 20)),
      armMats.watchMetalMat,
    );
    caseMesh.position.set(0, -0.028, 0);
    watchGroup.add(caseMesh);

    const bezel = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.0165, 0.0022, 6, 20)),
      armMats.watchMetalMat,
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(0, -0.0325, 0);
    watchGroup.add(bezel);

    const dial = new THREE.Mesh(track(new THREE.CircleGeometry(0.0155, 18)), armMats.watchDialMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, -0.033, 0);
    watchGroup.add(dial);

    const glass = new THREE.Mesh(track(new THREE.CircleGeometry(0.0158, 18)), armMats.watchGlassMat);
    glass.rotation.x = Math.PI / 2;
    glass.position.set(0, -0.0338, 0);
    watchGroup.add(glass);

    const crown = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0028, 0.0028, 0.005, 8)),
      armMats.watchMetalMat,
    );
    crown.rotation.z = Math.PI / 2;
    crown.position.set(0.019, -0.028, 0);
    watchGroup.add(crown);

    forearmPivot.add(watchGroup);
  }

  // Knit ribbed wool cuff at z = 0.115..0.155
  const cuffGeo = track(new THREE.CylinderGeometry(0.043, 0.047, 0.046, 16, 1, false));
  cuffGeo.rotateX(Math.PI / 2);
  const cuff = new THREE.Mesh(cuffGeo, armMats.cuffMat);
  cuff.scale.set(1.08, 0.9, 1.0);
  cuff.position.z = 0.132;
  forearmPivot.add(cuff);

  // Rugged waxed canvas hunting jacket sleeve extending all the way back past the camera plane!
  const sleevePts = [
    new THREE.Vector2(0.046, 0.148),
    new THREE.Vector2(0.056, 0.185),
    new THREE.Vector2(0.062, 0.28),
    new THREE.Vector2(0.072, 0.42),
    new THREE.Vector2(0.084, 0.56),
  ];
  const sleeveGeo = track(new THREE.LatheGeometry(sleevePts, 18));
  sleeveGeo.rotateX(Math.PI / 2);
  const sleeve = new THREE.Mesh(sleeveGeo, armMats.sleeveMat);
  sleeve.scale.set(1.08, 0.92, 1.0);
  forearmPivot.add(sleeve);

  // Reusable math vectors (zero GC in loop)
  const _parentTarget = new THREE.Vector3();
  const _wristWorld = new THREE.Vector3();
  const _targetWorld = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _localDir = new THREE.Vector3();
  const _invQ = new THREE.Quaternion();
  const _zAxis = new THREE.Vector3(0, 0, 1);

  const setGripPose = (indexCurl: number, othersCurl: number, thumbCurl: number, spread = 0.06) => {
    const curls = [indexCurl, othersCurl, othersCurl * 1.06, othersCurl * 1.12];
    for (let i = 0; i < 4; i++) {
      const c = THREE.MathUtils.clamp(curls[i], 0, 1.25);
      const f = fingers[i];
      // Positive X rotation bends fingers UP (+Y) toward the palm center (wrapping grip/forend!)
      f.base.rotation.x = 0.14 + c * 0.92;
      f.mid.rotation.x = 0.18 + c * 1.08;
      f.tip.rotation.x = 0.12 + c * 0.72;
      f.base.rotation.y = s * ((1.5 - i) * spread);
    }
    const tc = THREE.MathUtils.clamp(thumbCurl, 0, 1.2);
    thumbBase.rotation.x = 0.16 + tc * 0.46;
    // Rotate -Z inward across the palm center (toward -X for left hand, +X for right hand)
    thumbBase.rotation.y = s * (0.28 + tc * 0.28);
    thumbTip.rotation.x = 0.14 + tc * 0.58;
  };

  // Default relaxed grip
  setGripPose(0.65, 0.85, 0.65);

  return {
    group,
    forearmPivot,
    fingers,
    thumb: { base: thumbBase, tip: thumbTip },
    setGripPose,
    aimForearmToward: (targetInParentSpace: THREE.Vector3) => {
      const parent = group.parent;
      if (!parent) return;
      _parentTarget.copy(targetInParentSpace);
      parent.updateMatrixWorld(false);
      _targetWorld.copy(_parentTarget).applyMatrix4(parent.matrixWorld);
      forearmPivot.getWorldPosition(_wristWorld);
      _dir.subVectors(_targetWorld, _wristWorld);
      if (_dir.lengthSq() < 0.0001) return;
      _dir.normalize();
      group.getWorldQuaternion(_invQ).invert();
      _localDir.copy(_dir).applyQuaternion(_invQ).normalize();
      forearmPivot.quaternion.setFromUnitVectors(_zAxis, _localDir);
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
    },
  };
}
