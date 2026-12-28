import * as THREE from 'three';
import {
  AREA_SUR_CINEMA_BOUNDS,
  AREA_SUR_ILUSIONA_BOUNDS,
  AREA_SUR_MERCADONA_BOUNDS,
  AREA_SUR_MOVIES,
  AREA_SUR_RESTAURANTS,
  AREA_SUR_TERRACE_BOUNDS,
  BOWLING_LANES,
  MALL_FLOOR_HEIGHT,
  MERCADONA_AISLE_META,
  type AreaSurFloor,
  type AreaSurGroceryItem,
  type AreaSurRestaurantDef,
  type AreaSurStoreDef,
} from '../shared/areaSur.ts';
import {
  makeAisleSignTexture,
  makeBrandFasciaTexture,
  makeDirectionalSignTexture,
  makeMenuBoardTexture,
  makeMoviePosterTexture,
  type AreaSurTextureSet,
} from './areaSurTextures.ts';

import { createAvatarRig, type AvatarRig } from './threeShared.ts';

export interface BoxCollider2D {
  floor: AreaSurFloor;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MallNpcRig {
  group: THREE.Group;
  avatar: AvatarRig;
  bag?: THREE.Mesh;
  phone?: THREE.Mesh;
}

export interface BowlingPinHandle {
  laneIndex: number;
  pinIndex: number;
  mesh: THREE.Group;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  fallen: boolean;
  tiltAngle: number;
  tiltAxisX: number;
  tiltAxisZ: number;
}

export interface BowlingRig {
  pins: BowlingPinHandle[];
  ballMesh: THREE.Mesh;
  aimArrow: THREE.Mesh;
  scoreboardCanvas: HTMLCanvasElement;
  scoreboardCtx: CanvasRenderingContext2D;
  scoreboardTex: THREE.CanvasTexture;
}

export function addGroundedBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  yBottom: number,
  z: number,
  mat: THREE.Material,
  opts: { castShadow?: boolean; receiveShadow?: boolean } = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, yBottom + h * 0.5, z);
  if (opts.castShadow) mesh.castShadow = true;
  if (opts.receiveShadow) mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Solid architectural floor slab with textured top surface, dark acoustic soffit bottom,
 * and chamfered champagne-bronze fascia edge — completely eliminates invisible floors/undersides.
 */
export function buildThickFloorSlab(
  parent: THREE.Object3D,
  x: number,
  z: number,
  w: number,
  d: number,
  topY: number,
  thickness: number,
  topMat: THREE.Material,
  soffitMat: THREE.Material,
  edgeMat: THREE.Material,
): THREE.Mesh {
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), [
    edgeMat,
    edgeMat,
    topMat,
    soffitMat,
    edgeMat,
    edgeMat,
  ]);
  slab.position.set(x, topY - thickness * 0.5, z);
  slab.receiveShadow = true;
  parent.add(slab);
  return slab;
}

/** Octagonal marble & champagne-bronze structural column rising smoothly floor-to-floor */
export function buildStructuralColumnGroup(
  x: number,
  z: number,
  height: number,
  textures: AreaSurTextureSet,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#ece6da',
    map: textures.wallMap,
    normalMap: textures.wallNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.48,
    metalness: 0.05,
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#47423e', roughness: 0.42, metalness: 0.15 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#b89455', roughness: 0.28, metalness: 0.85 });

  // Octagonal plinth base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.55, 8), plinthMat);
  plinth.position.y = 0.275;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);
  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.68, 0.12, 8), bronzeMat);
  baseRing.position.y = 0.6;
  g.add(baseRing);

  // Fluted main shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, Math.max(1, height - 1.3), 12), stoneMat);
  shaft.position.y = 0.66 + (height - 1.3) * 0.5;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  // Mid bronze accent band
  const midBand = new THREE.Mesh(new THREE.CylinderGeometry(0.555, 0.555, 0.14, 12), bronzeMat);
  midBand.position.y = height * 0.46;
  g.add(midBand);

  // Capital
  const capRing = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.52, 0.34, 8), bronzeMat);
  capRing.position.y = height - 0.52;
  g.add(capRing);
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.7, 0.36, 8), plinthMat);
  capTop.position.y = height - 0.18;
  g.add(capTop);

  return g;
}

/**
 * Uses the EXACT sculpted human avatar rig from GTA-ÁLCALA (createAvatarRig),
 * calibrated to real mall human height (~1.83m at scale 0.72) with Boutique Cristal
 * clothing, hats, accessories, hair/skin variation, shopping bags & smartphone props.
 */
export function createMallNpcMesh(
  shirtHex: string,
  pantsHex: string,
  _skinHex: string,
  _hairHex: string,
  options: {
    withBag?: boolean;
    bagColor?: string;
    withPhone?: boolean;
    scale?: number;
    sitting?: boolean;
    hatStyle?: string;
    accessory?: string;
    outfitStyle?: string;
    seed?: number;
    castShadow?: boolean;
  } = {},
): MallNpcRig {
  const s = options.scale ?? 0.72; // ~1.83m realistic human height matching player eyeHeight=1.68m
  const avatar = createAvatarRig({
    shirtColor: shirtHex,
    hatStyle: options.hatStyle ?? 'ninguno',
    accessory: options.accessory ?? 'ninguno',
    pantsColor: pantsHex,
    outfitStyle: options.outfitStyle ?? 'default',
    seed: options.seed ?? Math.abs(shirtHex.charCodeAt(1) * 97 + pantsHex.charCodeAt(2) * 31),
    scale: s,
    castShadow: options.castShadow ?? false,
  });

  // Hide outdoor ground shadow disc slightly under sitting chairs so it never clips
  if (options.sitting) {
    avatar.bodyPivot.position.y = -0.34;
    avatar.leftLeg.rotation.x = -Math.PI * 0.48;
    avatar.rightLeg.rotation.x = -Math.PI * 0.48;
    // Bend knees cleanly down ~90° so shins drop straight to floor
    const lKnee = avatar.leftLeg.children.find((c) => c.type === 'Group');
    const rKnee = avatar.rightLeg.children.find((c) => c.type === 'Group');
    if (lKnee) lKnee.rotation.x = Math.PI * 0.48;
    if (rKnee) rKnee.rotation.x = Math.PI * 0.48;
    avatar.leftArm.rotation.x = -0.45;
    avatar.rightArm.rotation.x = -0.45;
  }

  let bag: THREE.Mesh | undefined;
  if (options.withBag) {
    bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.11),
      new THREE.MeshStandardMaterial({ color: options.bagColor ?? '#d97706', roughness: 0.65 }),
    );
    bag.position.set(0.08, -0.78, 0.04);
    avatar.rightArm.add(bag);
  }

  let phone: THREE.Mesh | undefined;
  if (options.withPhone) {
    phone = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.18, 0.025),
      new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#38bdf8', emissiveIntensity: 0.85, roughness: 0.2 }),
    );
    phone.position.set(0.0, -0.62, 0.22);
    avatar.rightArm.add(phone);
  }

  return { group: avatar.group, avatar, bag, phone };
}

export function createPlanterGroup(scale = 1, treeKind: 'ficus' | 'olive' = 'ficus'): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: '#d8d0c4', roughness: 0.72 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#b48f50', roughness: 0.32, metalness: 0.78 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#3b2c20', roughness: 0.96 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c432d', roughness: 0.92 });
  const leafColors = treeKind === 'olive' ? ['#586b47', '#6c8056', '#7b9064'] : ['#2d5a34', '#396f3f', '#46824b'];

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.78, 0.66, 12), baseMat);
  pot.position.y = 0.33;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.04, 8, 24), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.66;
  g.add(rim);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.08, 12), soilMat);
  soil.position.y = 0.63;
  g.add(soil);

  // Curved multi-stem trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 1.55, 8), trunkMat);
  trunk.position.y = 1.38;
  trunk.rotation.z = 0.06;
  trunk.castShadow = true;
  g.add(trunk);

  const offsets = [
    [0, 2.28, 0, 0.78],
    [-0.46, 2.02, 0.3, 0.56],
    [0.48, 2.08, -0.24, 0.58],
    [0.14, 2.58, 0.28, 0.52],
    [-0.24, 2.48, -0.34, 0.48],
  ];
  offsets.forEach(([ox, oy, oz, rad], i) => {
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(rad, 1),
      new THREE.MeshStandardMaterial({ color: leafColors[i % leafColors.length], roughness: 0.86 }),
    );
    foliage.position.set(ox, oy, oz);
    foliage.scale.set(1.06, 0.82, 1.0);
    foliage.castShadow = true;
    g.add(foliage);
  });

  g.scale.setScalar(scale);
  return g;
}

export function createBenchGroup(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#9c6e44', roughness: 0.52 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#272a30', roughness: 0.32, metalness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#b99658', roughness: 0.28, metalness: 0.85 });

  // Multi-slat sculpted oak bench
  for (let i = -2; i <= 2; i++) {
    addGroundedBox(g, 2.6, 0.065, 0.14, 0, 0.44, i * 0.165, woodMat, { castShadow: true });
  }
  addGroundedBox(g, 0.12, 0.45, 0.78, -1.05, 0, 0, legMat, { castShadow: true });
  addGroundedBox(g, 0.12, 0.45, 0.78, 1.05, 0, 0, legMat, { castShadow: true });
  addGroundedBox(g, 2.2, 0.06, 0.06, 0, 0.2, 0, brassMat);
  // Subtle armrest dividers
  addGroundedBox(g, 0.05, 0.18, 0.68, -1.26, 0.5, 0, legMat);
  addGroundedBox(g, 0.05, 0.18, 0.68, 1.26, 0.5, 0, legMat);
  return g;
}

/**
 * UPRIGHT ARCHITECTURAL ESCALATOR — Mathematically guaranteed local +Y UP!
 * Connects solid slab edge (lowerFloor, zBottom) to solid slab edge (upperFloor, zTop).
 * Steps stay strictly horizontally level in world space while climbing/descending.
 */
export function buildEscalatorGroup(
  x: number,
  lowerFloor: AreaSurFloor,
  upperFloor: AreaSurFloor,
  zBottom: number,
  zTop: number,
  width: number,
  travel: 'up' | 'down',
  textures: AreaSurTextureSet,
  anisotropy: number,
): { group: THREE.Group; steps: THREE.Mesh[]; tiltRad: number; signDz: 1 | -1 } {
  const group = new THREE.Group();
  const yLow = lowerFloor * MALL_FLOOR_HEIGHT;
  const yHigh = upperFloor * MALL_FLOOR_HEIGHT;
  const dy = yHigh - yLow; // ALWAYS > 0 (7.6m)
  const dz = zTop - zBottom;
  const horiz = Math.abs(dz);
  const len = Math.hypot(dy, horiz);
  const tilt = Math.atan2(dy, horiz); // ~0.497 rad (~28.5°), strictly positive acute!
  const signDz: 1 | -1 = dz >= 0 ? 1 : -1;

  // Center bridge truss strictly between lower & upper landings; local +Y ALWAYS points UP!
  // Check:
  //   dz > 0 => rotX = -tilt => local (0,0,+L/2) maps to (0, +dy/2, +horiz/2) = (yHigh, zTop), local +Y maps to (0, cos, +sin) = UP!
  //   dz < 0 => rotX = +tilt => local (0,0,-L/2) maps to (0, +dy/2, -horiz/2) = (yHigh, zTop), local +Y maps to (0, cos, -sin) = UP!
  const bridge = new THREE.Group();
  bridge.position.set(x, (yLow + yHigh) * 0.5, (zBottom + zTop) * 0.5);
  bridge.rotation.x = dz >= 0 ? -tilt : tilt;

  const trussMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.44, metalness: 0.72 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.88 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.48, metalness: 0.12 });
  const soffitMat = new THREE.MeshStandardMaterial({ color: '#1e2228', roughness: 0.65, metalness: 0.4 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#dff4ff',
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.35,
    depthWrite: false,
  });
  const stripMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#38bdf8',
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // 1. Structural steel under-truss box (sits BELOW the tread line at y < 0)
  const truss = new THREE.Mesh(new THREE.BoxGeometry(width + 0.68, 0.78, len), trussMat);
  truss.position.set(0, -0.46, 0);
  truss.castShadow = true;
  truss.receiveShadow = true;
  bridge.add(truss);

  // Dark brushed aluminum underside soffit
  const underside = new THREE.Mesh(new THREE.BoxGeometry(width + 0.56, 0.08, len + 0.1), soffitMat);
  underside.position.set(0, -0.88, 0);
  bridge.add(underside);

  // Side stainless steel skirt panels & LED skirt strip
  const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, len + 0.2), skirtMat);
  skirtL.position.set(-width * 0.5 - 0.18, 0.06, 0);
  bridge.add(skirtL);
  const skirtR = skirtL.clone();
  skirtR.position.x = width * 0.5 + 0.18;
  bridge.add(skirtR);

  const ledL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, len - 0.3), stripMat);
  ledL.position.set(-width * 0.5 - 0.09, 0.09, 0);
  bridge.add(ledL);
  const ledR = ledL.clone();
  ledR.position.x = width * 0.5 + 0.09;
  bridge.add(ledR);

  // 2. Tempered glass balustrades standing strictly ABOVE the skirts (+Y)
  const glassL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, len + 0.2), glassMat);
  glassL.position.set(-width * 0.5 - 0.18, 0.62, 0);
  bridge.add(glassL);
  const glassR = glassL.clone();
  glassR.position.x = width * 0.5 + 0.18;
  bridge.add(glassR);

  // 3. Moving black rubber handrails sitting on top of glass
  const handL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.085, len + 0.45), railMat);
  handL.position.set(-width * 0.5 - 0.18, 1.1, 0);
  bridge.add(handL);
  const handR = handL.clone();
  handR.position.x = width * 0.5 + 0.18;
  bridge.add(handR);

  // Outer stainless fascia side cladding (makes escalator look heavy & architectural from atrium side views!)
  const fasciaL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, len + 0.08), skirtMat);
  fasciaL.position.set(-width * 0.5 - 0.35, -0.44, 0);
  bridge.add(fasciaL);
  const fasciaR = fasciaL.clone();
  fasciaR.position.x = width * 0.5 + 0.35;
  bridge.add(fasciaR);

  group.add(bridge);

  // 4. Flush world-space landings, stainless comb plates, yellow safety strips, newel posts & directional plaques!
  const combMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4, metalness: 0.2 });
  const plateMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.28, metalness: 0.85 });
  const addLanding = (ly: number, lz: number, outwardDir: number, isEntrySide: boolean) => {
    addGroundedBox(group, width + 0.72, 0.05, 1.1, x, ly, lz + outwardDir * 0.45, plateMat, { receiveShadow: true });
    addGroundedBox(group, width + 0.08, 0.055, 0.22, x, ly, lz + outwardDir * 0.14, combMat);
    // Curved newel rail end-caps
    for (const side of [-1, 1]) {
      const nx = x + side * (width * 0.5 + 0.18);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.56), skirtMat);
      post.position.set(nx, ly + 0.55, lz + outwardDir * 0.34);
      group.add(post);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 10), railMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(nx, ly + 1.04, lz + outwardDir * 0.62);
      group.add(cap);
    }
    // Illuminated directional plaque facing approaching pedestrians
    const dirTex = makeDirectionalSignTexture(
      isEntrySide ? (travel === 'up' ? '▲ SUBE' : '▼ BAJA') : '⛔ SALIDA',
      isEntrySide ? `PLANTA ${travel === 'up' ? upperFloor : lowerFloor}` : 'SOLO LLEGADA',
      isEntrySide ? '#064e3b' : '#450a0a',
      isEntrySide ? '#34d399' : '#f87171',
      anisotropy,
    );
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.66, 0.36),
      new THREE.MeshStandardMaterial({ map: dirTex, emissiveMap: dirTex, emissive: '#ffffff', emissiveIntensity: 0.45 }),
    );
    plaque.position.set(x, ly + 1.48, lz + outwardDir * 0.22);
    plaque.rotation.y = outwardDir > 0 ? 0 : Math.PI;
    group.add(plaque);
  };
  // Lower landing extends outward opposite to signDz; upper landing extends outward along signDz
  addLanding(yLow, zBottom, -signDz, travel === 'up');
  addLanding(yHigh, zTop, signDz, travel === 'down');

  // 5. Horizontally level animated ribbed escalator steps moving along the exact slope
  const stepMat = new THREE.MeshStandardMaterial({
    map: textures.escalatorStepMap,
    roughness: 0.38,
    metalness: 0.78,
  });
  const stepSideMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.6 });
  const stepGeo = new THREE.BoxGeometry(width - 0.08, 0.24, 0.56);
  const steps: THREE.Mesh[] = [];
  const stepCount = 26;
  for (let i = 0; i < stepCount; i++) {
    const s = new THREE.Mesh(stepGeo, [stepSideMat, stepSideMat, stepMat, stepSideMat, stepSideMat, stepSideMat]);
    const t = i / stepCount;
    s.position.set(x, THREE.MathUtils.lerp(yLow + 0.04, yHigh - 0.02, t), THREE.MathUtils.lerp(zBottom, zTop, t));
    s.castShadow = false;
    s.receiveShadow = true;
    group.add(s);
    steps.push(s);
  }

  return { group, steps, tiltRad: tilt, signDz };
}

/**
 * Panoramic glass elevator shaft aligned strictly with West or East atrium gallery edge.
 */
export function buildElevatorShaftGroup(
  x: number,
  z: number,
  doorSide: 'west' | 'east',
  anisotropy: number,
): { group: THREE.Group; cab: THREE.Group } {
  const group = new THREE.Group();
  const totalH = MALL_FLOOR_HEIGHT * 3 + 2.8;
  const frameMat = new THREE.MeshStandardMaterial({ color: '#272a30', roughness: 0.28, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c49d59', roughness: 0.26, metalness: 0.88 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#d8f1ff',
    transparent: true,
    opacity: 0.24,
    roughness: 0.08,
    metalness: 0.08,
    depthWrite: false,
  });

  // 4 steel structural corner mullions
  const corners: Array<[number, number]> = [
    [-1.55, -1.55],
    [1.55, -1.55],
    [-1.55, 1.55],
    [1.55, 1.55],
  ];
  for (const [cx, cz] of corners) {
    addGroundedBox(group, 0.22, totalH, 0.22, x + cx, 0, z + cz, frameMat, { castShadow: true });
  }

  // Solid North/South panoramic glass walls & back shaft face
  const glassN = new THREE.Mesh(new THREE.BoxGeometry(2.9, totalH, 0.06), glassMat);
  glassN.position.set(x, totalH * 0.5, z - 1.55);
  group.add(glassN);
  const glassS = glassN.clone();
  glassS.position.z = z + 1.55;
  group.add(glassS);

  const backSideX = doorSide === 'west' ? x + 1.55 : x - 1.55;
  const backGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, totalH, 2.9), glassMat);
  backGlass.position.set(backSideX, totalH * 0.5, z);
  group.add(backGlass);

  // Brass portal surround + illuminated floor indicator header on each floor opening OUTWARD
  const doorFaceX = doorSide === 'west' ? x - 1.62 : x + 1.62;
  const rotY = doorSide === 'west' ? -Math.PI / 2 : Math.PI / 2;
  for (let f = 0; f < 3; f++) {
    const fy = f * MALL_FLOOR_HEIGHT;
    addGroundedBox(group, 0.14, 0.22, 3.28, x, fy + 2.95, z - 1.55, brassMat);
    addGroundedBox(group, 0.14, 0.22, 3.28, x, fy + 2.95, z + 1.55, brassMat);
    // Landing threshold deck flush with slab edge
    addGroundedBox(group, 1.15, 0.08, 3.2, x + (doorSide === 'west' ? -1.95 : 1.95), fy - 0.06, z, brassMat);
    // Door frame lintel
    addGroundedBox(group, 0.18, 0.36, 3.2, doorFaceX, fy + 2.8, z, frameMat);
    const signTex = makeDirectionalSignTexture(`ASCENSOR`, `PLANTA ${f} · [E]`, '#0f172a', '#f59e0b', anisotropy);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 0.58),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.42 }),
    );
    sign.position.set(doorFaceX + (doorSide === 'west' ? -0.11 : 0.11), fy + 3.45, z);
    sign.rotation.y = rotY;
    group.add(sign);
  }

  // Moving panoramic glass cab
  const cab = new THREE.Group();
  cab.position.set(x, 0, z);
  addGroundedBox(cab, 2.75, 0.18, 2.75, 0, 0, 0, new THREE.MeshStandardMaterial({ color: '#7c5332', roughness: 0.38 }));
  addGroundedBox(cab, 2.75, 0.14, 2.75, 0, 2.55, 0, brassMat);
  const cabLed = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.2),
    new THREE.MeshStandardMaterial({ color: '#fff7e8', emissive: '#ffe9c6', emissiveIntensity: 1.5 }),
  );
  cabLed.rotation.x = Math.PI / 2;
  cabLed.position.set(0, 2.54, 0);
  cab.add(cabLed);
  // Handrail bar
  addGroundedBox(cab, 0.06, 0.06, 2.3, doorSide === 'west' ? 1.2 : -1.2, 0.95, 0, brassMat);
  group.add(cab);

  return { group, cab };
}

function getFacingAngle(facing: AreaSurStoreDef['facing']): number {
  if (facing === 'south') return 0;
  if (facing === 'north') return Math.PI;
  if (facing === 'east') return Math.PI / 2;
  return -Math.PI / 2;
}

function localToWorld(
  ox: number,
  oz: number,
  rotY: number,
  lx: number,
  lz: number,
): [number, number] {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [ox + lx * c + lz * s, oz - lx * s + lz * c];
}

function addRotatedBoxCollider(
  out: BoxCollider2D[],
  floor: AreaSurFloor,
  ox: number,
  oz: number,
  rotY: number,
  cx: number,
  cz: number,
  w: number,
  d: number,
) {
  const pts = [
    localToWorld(ox, oz, rotY, cx - w / 2, cz - d / 2),
    localToWorld(ox, oz, rotY, cx + w / 2, cz - d / 2),
    localToWorld(ox, oz, rotY, cx - w / 2, cz + d / 2),
    localToWorld(ox, oz, rotY, cx + w / 2, cz + d / 2),
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of pts) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  out.push({ floor, minX, maxX, minZ, maxZ });
}

function buildStoreInteriorProps(
  g: THREE.Group,
  def: AreaSurStoreDef,
  localW: number,
  localD: number,
  textures: AreaSurTextureSet,
) {
  const accentMat = new THREE.MeshStandardMaterial({ color: def.brandAccent, roughness: 0.32, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.42, metalness: 0.45 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#9c7249', roughness: 0.58 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#d1d5db', roughness: 0.2, metalness: 0.9 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.05, metalness: 0.95 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.32, roughness: 0.08, depthWrite: false });
  const tvScreenMat = new THREE.MeshStandardMaterial({
    map: textures.tvScreenMap,
    emissiveMap: textures.tvScreenMap,
    emissive: '#ffffff',
    emissiveIntensity: 0.72,
    roughness: 0.18,
  });
  const adTex = textures.adPosterMaps[def.name.length % textures.adPosterMaps.length];
  const adMat = new THREE.MeshStandardMaterial({ map: adTex, emissiveMap: adTex, emissive: '#ffffff', emissiveIntensity: 0.38 });

  // Illuminated brand campaign poster on side wall inside every store
  const sideAd = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.0), adMat);
  sideAd.position.set(-localW * 0.5 + 0.42, 2.35, -localD * 0.1);
  sideAd.rotation.y = Math.PI / 2;
  g.add(sideAd);

  // Register POS screen & terminal on counter
  addGroundedBox(g, 0.46, 0.3, 0.06, localW * 0.2 - 0.65, 1.04, -localD * 0.12, darkMat);
  addGroundedBox(g, 0.4, 0.22, 0.04, localW * 0.2 - 0.65, 1.08, -localD * 0.08, tvScreenMat);

  if (def.theme === 'fashion' || def.theme === 'fashion_luxury' || def.theme === 'fashion_youth') {
    const colors = ['#1e293b', '#b91c1c', '#d97706', '#f8fafc', '#0f766e', '#6d28d9', '#ec4899', '#1d4ed8'];
    // Dressed full-body mannequin display plinths near storefront windows
    for (let i = 0; i < 4; i++) {
      const mx = -localW * 0.36 + i * (localW * 0.24);
      const pz = localD * 0.2;
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.2, 14), woodMat);
      plinth.position.set(mx, 0.1, pz);
      g.add(plinth);
      const mRig = createAvatarRig({
        shirtColor: colors[(i + def.name.length) % colors.length],
        hatStyle: i % 2 === 0 ? 'ninguno' : 'fedora',
        pantsColor: colors[(i + 3) % colors.length],
        outfitStyle: def.theme === 'fashion_luxury' ? 'gabardina' : def.theme === 'fashion_youth' ? 'streetwear' : 'default',
        seed: (i + 1) * 419 + def.id.length * 13,
        scale: 0.68,
        castShadow: false,
      });
      mRig.group.position.set(mx, 0.2, pz);
      mRig.animateWalk(0, false, 0);
      g.add(mRig.group);
    }
    // Double-sided garment racks packed with colorful hangers
    for (const side of [-1, 1]) {
      const rx = side * (localW * 0.34);
      addGroundedBox(g, 0.07, 1.5, 0.07, rx, 0, -localD * 0.24, chromeMat);
      addGroundedBox(g, 0.07, 1.5, 0.07, rx, 0, localD * 0.02, chromeMat);
      addGroundedBox(g, 0.05, 0.05, localD * 0.28, rx, 1.48, -localD * 0.11, chromeMat);
      for (let c = 0; c < 6; c++) {
        addGroundedBox(
          g,
          0.36,
          0.7,
          0.11,
          rx,
          0.72,
          -localD * 0.2 + c * 0.34,
          new THREE.MeshStandardMaterial({ color: colors[(c + def.id.length) % colors.length], roughness: 0.85 }),
        );
      }
    }
    // Folded clothes wall shelves + full-length mirrors + fitting room booths
    for (let s = 0; s < 3; s++) {
      addGroundedBox(g, localW * 0.36, 0.07, 0.55, -localW * 0.16, 0.7 + s * 0.65, -localD * 0.42, woodMat);
      for (let k = 0; k < 4; k++) {
        addGroundedBox(
          g,
          0.55,
          0.22,
          0.42,
          -localW * 0.3 + k * 0.8,
          0.77 + s * 0.65,
          -localD * 0.42,
          new THREE.MeshStandardMaterial({ color: colors[(k + s * 2) % colors.length], roughness: 0.88 }),
        );
      }
    }
    // Full-length framed mirror
    addGroundedBox(g, 1.25, 2.35, 0.1, localW * 0.08, 0.15, -localD * 0.45, chromeMat);
    addGroundedBox(g, 1.1, 2.2, 0.12, localW * 0.08, 0.22, -localD * 0.44, mirrorMat);
    // Fitting room curtain booths (right rear)
    for (let f = 0; f < 2; f++) {
      const fx = localW * 0.3 + f * 1.4;
      addGroundedBox(g, 1.2, 2.45, 0.06, fx, 0, -localD * 0.34, new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.92 }));
      addGroundedBox(g, 0.08, 2.45, 1.2, fx + 0.6, 0, -localD * 0.4, darkMat);
    }
  } else if (def.theme === 'sport' || def.theme === 'sneakers') {
    // Illuminated angled sneaker wall loaded with pairs
    for (let s = 0; s < 4; s++) {
      const sy = 0.62 + s * 0.56;
      addGroundedBox(g, localW * 0.72, 0.06, 0.52, 0, sy, -localD * 0.4, darkMat);
      for (let k = 0; k < 6; k++) {
        const kx = -localW * 0.3 + k * (localW * 0.12);
        const shoeColor = ['#f8fafc', def.brandAccent, '#ef4444', '#0ea5e9', '#111827', '#22c55e'][(k + s) % 6];
        addGroundedBox(g, 0.34, 0.17, 0.24, kx, sy + 0.06, -localD * 0.38, new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.38 }));
      }
    }
    // Athletic mannequin on green turf island + sports balls rack
    const turf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 2.0), new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.9 }));
    turf.position.set(-localW * 0.18, 0.04, localD * 0.08);
    g.add(turf);
    const ath = createAvatarRig({
      shirtColor: def.brandAccent,
      hatStyle: 'visera',
      outfitStyle: 'chandal',
      pantsColor: '#111827',
      seed: def.id.length * 193,
      scale: 0.68,
      castShadow: false,
    });
    ath.group.position.set(-localW * 0.18, 0.08, localD * 0.08);
    ath.animateWalk(0, false, 0.3);
    g.add(ath.group);
    // Balls display stand
    for (let b = 0; b < 4; b++) {
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 10),
        new THREE.MeshStandardMaterial({ color: b % 2 === 0 ? '#f97316' : '#f8fafc', roughness: 0.45 }),
      );
      ball.position.set(-localW * 0.34 + b * 0.44, 1.05, localD * 0.12);
      g.add(ball);
    }
    addGroundedBox(g, 2.1, 0.88, 0.52, -localW * 0.27, 0, localD * 0.12, darkMat);
    // Dumbbell rack
    addGroundedBox(g, 1.6, 0.72, 0.6, localW * 0.32, 0, localD * 0.06, accentMat);
  } else if (def.theme === 'tech' || def.theme === 'gaming' || def.theme === 'mobile') {
    // Wall of vivid 4K HDR televisions showing real procedural artwork
    for (let i = 0; i < 3; i++) {
      const tx = -localW * 0.28 + i * (localW * 0.28);
      addGroundedBox(g, localW * 0.23, 1.48, 0.1, tx, 1.45, -localD * 0.42, darkMat);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(localW * 0.21, 1.24), tvScreenMat);
      scr.position.set(tx, 2.19, -localD * 0.41 + 0.08);
      g.add(scr);
    }
    // Modern demo islands with open laptops, glowing monitors, smartphones, headsets & consoles
    for (const dx of [-localW * 0.22, localW * 0.12]) {
      addGroundedBox(g, 2.6, 0.88, 1.15, dx, 0, 0.45, new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.22 }));
      // Open laptop bases + tilted screens
      for (const ox of [-0.72, 0.1, 0.85]) {
        addGroundedBox(g, 0.42, 0.03, 0.28, dx + ox, 0.88, 0.45, chromeMat);
        const lapScr = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.03), tvScreenMat);
        lapScr.position.set(dx + ox, 1.03, 0.31);
        lapScr.rotation.x = -0.22;
        g.add(lapScr);
      }
      // Illuminated console / gaming headset stand beside table
      addGroundedBox(g, 0.22, 0.38, 0.28, dx - 1.15, 0.88, 0.72, accentMat);
    }
    // Glass smartphone display vitrine near doorway
    addGroundedBox(g, 1.8, 0.9, 0.85, -localW * 0.18, 0, localD * 0.22, darkMat);
    addGroundedBox(g, 1.72, 0.42, 0.8, -localW * 0.18, 0.9, localD * 0.22, glassMat);
    for (let p = 0; p < 5; p++) {
      addGroundedBox(g, 0.1, 0.19, 0.03, -localW * 0.18 - 0.6 + p * 0.3, 0.96, localD * 0.22, tvScreenMat);
    }
  } else if (def.theme === 'beauty' || def.theme === 'jewelry' || def.theme === 'accessories') {
    for (const ix of [-localW * 0.22, localW * 0.12]) {
      addGroundedBox(g, 2.0, 0.88, 1.25, ix, 0, 0.35, new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.18 }));
      addGroundedBox(g, 1.94, 0.56, 1.18, ix, 0.88, 0.35, glassMat);
      for (let b = 0; b < 5; b++) {
        addGroundedBox(g, 0.16, 0.28, 0.16, ix - 0.65 + b * 0.32, 0.92, 0.35, accentMat);
      }
    }
    // Glowing tester vanity mirror wall + handbag shelf
    addGroundedBox(g, localW * 0.55, 2.1, 0.12, -localW * 0.08, 0.95, -localD * 0.42, mirrorMat);
    for (let h = 0; h < 4; h++) {
      addGroundedBox(g, 0.42, 0.34, 0.2, -localW * 0.3 + h * 0.9, 0.9, -localD * 0.3, new THREE.MeshStandardMaterial({ color: h % 2 === 0 ? '#78350f' : def.brandAccent, roughness: 0.42 }));
    }
  } else {
    // Home / furniture / books / crafts / toys / pets richly stocked displays
    for (let r = 0; r < 3; r++) {
      const rz = -localD * 0.32 + r * 2.05;
      addGroundedBox(g, localW * 0.58, 1.65, 0.62, -localW * 0.1, 0, rz, woodMat);
      for (let b = 0; b < 7; b++) {
        const col = ['#ef4444', '#38bdf8', '#facc15', '#34d399', '#a855f7', '#fb923c', '#ec4899'][(b + r) % 7];
        addGroundedBox(g, 0.4, 0.38, 0.52, -localW * 0.34 + b * 0.65, 1.65, rz, new THREE.MeshStandardMaterial({ color: col, roughness: 0.58 }));
      }
    }
    // Display rug & sofa vignette near entrance
    addGroundedBox(g, 2.6, 0.04, 1.8, localW * 0.24, 0.02, localD * 0.18, accentMat);
    addGroundedBox(g, 2.0, 0.46, 0.85, localW * 0.24, 0.06, localD * 0.22, new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.85 }));
  }
}

export function buildStoreGroup(
  def: AreaSurStoreDef,
  anisotropy: number,
  textures: AreaSurTextureSet,
  outColliders: BoxCollider2D[],
): { group: THREE.Group; shutter: THREE.Mesh; interactPos: THREE.Vector3 } {
  const group = new THREE.Group();
  const rotY = getFacingAngle(def.facing);
  const localW = def.facing === 'north' || def.facing === 'south' ? def.w : def.d;
  const localD = def.facing === 'north' || def.facing === 'south' ? def.d : def.w;
  const h = MALL_FLOOR_HEIGHT - 0.9;

  group.position.set(def.x, def.floor * MALL_FLOOR_HEIGHT, def.z);
  group.rotation.y = rotY;

  const wallMat = new THREE.MeshStandardMaterial({
    color: def.wallTint,
    map: textures.wallMap,
    normalMap: textures.wallNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.72,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: def.floorTint,
    roughnessMap: textures.mallFloorRough,
    roughness: 0.32,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.32, metalness: 0.8 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c49d59', roughness: 0.28, metalness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#e6f5ff',
    transparent: true,
    opacity: 0.2,
    roughness: 0.08,
    depthWrite: false,
  });

  // Interior floor (polygonOffset prevents z-fighting with main mall slab)
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(localW - 0.3, localD - 0.3),
    new THREE.MeshStandardMaterial({
      color: def.floorTint,
      roughnessMap: textures.mallFloorRough,
      roughness: 0.32,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0.04;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Back wall + Left wall + Right wall + Top acoustic soffit ceiling
  addGroundedBox(group, localW, h, 0.38, 0, 0, -localD * 0.5 + 0.19, wallMat, { receiveShadow: true });
  addGroundedBox(group, 0.38, h, localD, -localW * 0.5 + 0.19, 0, 0, wallMat, { receiveShadow: true });
  addGroundedBox(group, 0.38, h, localD, localW * 0.5 - 0.19, 0, 0, wallMat, { receiveShadow: true });
  addGroundedBox(group, localW, 0.3, localD, 0, h, 0, new THREE.MeshStandardMaterial({ color: '#272523', roughness: 0.88 }));

  // Soft interior lighting panel overhead (emissive ceiling strip — zero extra PointLights!)
  const ledPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(localW * 0.65, localD * 0.4),
    new THREE.MeshStandardMaterial({ color: '#fff8ec', emissive: '#ffedd5', emissiveIntensity: 1.0 }),
  );
  ledPanel.rotation.x = Math.PI / 2;
  ledPanel.position.set(0, h - 0.05, 0);
  group.add(ledPanel);

  // Widened, welcoming front portal so two players cross effortlessly (no cramped alley feel!)
  const doorW = Math.min(8.6, Math.max(5.6, localW * 0.56));
  const sideSeg = (localW - doorW) * 0.5;
  for (const side of [-1, 1]) {
    const sx = side * (doorW * 0.5 + sideSeg * 0.5);
    addGroundedBox(group, sideSeg, 0.52, 0.42, sx, 0, localD * 0.5 - 0.21, trimMat);
    const win = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.4, sideSeg - 0.2), 3.4, 0.06), glassMat);
    win.position.set(sx, 2.22, localD * 0.5 - 0.16);
    group.add(win);
    addGroundedBox(group, 0.14, 3.95, 0.38, side * (localW * 0.5 - 0.12), 0, localD * 0.5 - 0.19, brassMat);
    addGroundedBox(group, 0.14, 3.95, 0.38, side * (doorW * 0.5 + 0.07), 0, localD * 0.5 - 0.19, brassMat);
    addRotatedBoxCollider(outColliders, def.floor, def.x, def.z, rotY, sx, localD * 0.5 - 0.22, sideSeg, 0.46);
  }
  // Raised doorway brass lintel (3.95m clearance)
  addGroundedBox(group, doorW + 0.28, 0.16, 0.42, 0, 3.95, localD * 0.5 - 0.19, brassMat);

  // Branded backlit fascia header sign
  const fasciaTex = makeBrandFasciaTexture(def.name, def.tagline, def.brandBg, def.brandFg, def.brandAccent, anisotropy);
  addGroundedBox(group, localW + 0.04, h - 4.11, 0.56, 0, 4.11, localD * 0.5 - 0.24, trimMat);
  const fasciaFront = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(localW - 0.4, 15.6), 1.98),
    new THREE.MeshStandardMaterial({ map: fasciaTex, emissiveMap: fasciaTex, emissive: '#ffffff', emissiveIntensity: 0.42, roughness: 0.3 }),
  );
  fasciaFront.position.set(0, 5.1, localD * 0.5 + 0.06);
  group.add(fasciaFront);

  // Shutter gate for night-time closed phase
  const shutter = new THREE.Mesh(
    new THREE.BoxGeometry(doorW, 3.92, 0.12),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.72 }),
  );
  shutter.position.set(0, 1.96, localD * 0.5 - 0.22);
  shutter.visible = false;
  group.add(shutter);

  // Rounded checkout counter + clerk avatar (real GTA-ÁLCALA human rig!)
  addGroundedBox(group, 3.2, 0.96, 0.85, localW * 0.2, 0, -localD * 0.12, new THREE.MeshStandardMaterial({ color: def.brandBg, roughness: 0.42 }));
  addGroundedBox(group, 3.26, 0.08, 0.92, localW * 0.2, 0.96, -localD * 0.12, floorMat);
  const clerk = createMallNpcMesh(def.brandBg, '#1f2937', '#e5b89b', '#27272a', {
    seed: def.id.length * 311,
  });
  clerk.group.position.set(localW * 0.2, 0, -localD * 0.28);
  group.add(clerk.group);

  buildStoreInteriorProps(group, def, localW, localD, textures);

  // Colliders for back/left/right walls
  addRotatedBoxCollider(outColliders, def.floor, def.x, def.z, rotY, 0, -localD * 0.5 + 0.25, localW, 0.55);
  addRotatedBoxCollider(outColliders, def.floor, def.x, def.z, rotY, -localW * 0.5 + 0.25, 0, 0.55, localD);
  addRotatedBoxCollider(outColliders, def.floor, def.x, def.z, rotY, localW * 0.5 - 0.25, 0, 0.55, localD);

  const [ix, iz] = localToWorld(def.x, def.z, rotY, 0, localD * 0.5 + 1.8);
  return { group, shutter, interactPos: new THREE.Vector3(ix, def.floor * MALL_FLOOR_HEIGHT, iz) };
}

export function buildRestaurantGroup(
  def: AreaSurRestaurantDef,
  anisotropy: number,
  textures: AreaSurTextureSet,
  outColliders: BoxCollider2D[],
): { group: THREE.Group; interactPos: THREE.Vector3 } {
  const group = new THREE.Group();
  const rotY = getFacingAngle(def.facing);
  const localW = def.facing === 'north' || def.facing === 'south' ? def.w : def.d;
  const localD = def.facing === 'north' || def.facing === 'south' ? def.d : def.w;
  const h = MALL_FLOOR_HEIGHT - 1.1;

  group.position.set(def.x, def.floor * MALL_FLOOR_HEIGHT, def.z);
  group.rotation.y = rotY;

  const backMat = new THREE.MeshStandardMaterial({
    color: '#292524',
    map: textures.wallMap,
    normalMap: textures.wallNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.72,
  });
  const counterMat = new THREE.MeshStandardMaterial({ color: '#784e30', roughness: 0.52 });
  const topMat = new THREE.MeshStandardMaterial({ color: '#f5f0e8', roughness: 0.24 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c49d59', roughness: 0.28, metalness: 0.85 });

  addGroundedBox(group, localW, h, 0.35, 0, 0, -localD * 0.5 + 0.18, backMat);
  addGroundedBox(group, 0.3, h, localD, -localW * 0.5 + 0.15, 0, 0, backMat);
  addGroundedBox(group, 0.3, h, localD, localW * 0.5 - 0.15, 0, 0, backMat);
  addGroundedBox(group, localW, 0.32, localD, 0, h, 0, new THREE.MeshStandardMaterial({ color: '#1f1c19', roughness: 0.85 }));

  // Glowing order counter + glass sneeze-guard vitrine
  addGroundedBox(group, localW - 0.8, 1.04, 1.05, 0, 0, localD * 0.5 - 1.05, counterMat, { castShadow: true });
  addGroundedBox(group, localW - 0.65, 0.08, 1.2, 0, 1.04, localD * 0.5 - 1.05, topMat);
  const vitrine = new THREE.Mesh(
    new THREE.BoxGeometry(localW * 0.42, 0.48, 0.52),
    new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.28, depthWrite: false }),
  );
  vitrine.position.set(-localW * 0.18, 1.36, localD * 0.5 - 1.05);
  group.add(vitrine);

  // Brass pendant lamps hanging over counter
  for (const px of [-localW * 0.25, 0, localW * 0.25]) {
    addGroundedBox(group, 0.04, 1.5, 0.04, px, 2.75, localD * 0.5 - 1.0, brassMat);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.28, 10),
      new THREE.MeshStandardMaterial({ color: '#1f2937', emissive: '#f59e0b', emissiveIntensity: 0.35, roughness: 0.35 }),
    );
    shade.position.set(px, 2.65, localD * 0.5 - 1.0);
    group.add(shade);
  }

  // Brand header fascia + digital menu boards
  const fasciaTex = makeBrandFasciaTexture(def.name, def.cuisine, def.brandBg, def.brandFg, def.brandAccent, anisotropy);
  addGroundedBox(group, localW, 1.55, 0.48, 0, 3.85, localD * 0.5 - 0.24, new THREE.MeshStandardMaterial({ color: def.brandBg, roughness: 0.38 }));
  const fPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(localW - 0.4, 1.4),
    new THREE.MeshStandardMaterial({ map: fasciaTex, emissiveMap: fasciaTex, emissive: '#ffffff', emissiveIntensity: 0.45 }),
  );
  fPlane.position.set(0, 4.62, localD * 0.5 + 0.02);
  group.add(fPlane);

  const menuTex = makeMenuBoardTexture(def.name, def.menu, def.brandBg, def.brandAccent, anisotropy);
  const menuBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(5.6, localW - 1.2), 2.15),
    new THREE.MeshStandardMaterial({ map: menuTex, emissiveMap: menuTex, emissive: '#ffffff', emissiveIntensity: 0.38 }),
  );
  menuBoard.position.set(0, 2.68, -localD * 0.5 + 0.4);
  group.add(menuBoard);

  // Drink dispenser machine & decorative trays on counter
  addGroundedBox(group, 0.85, 0.78, 0.55, localW * 0.34, 1.12, localD * 0.5 - 1.05, new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.7 }));
  addGroundedBox(group, 0.65, 0.24, 0.06, localW * 0.34, 1.56, localD * 0.5 - 0.75, new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.8 }));
  const staff = createMallNpcMesh(def.brandBg, '#111827', '#e5b89b', '#27272a', {
    hatStyle: 'gorra',
    seed: def.id.length * 149,
  });
  staff.group.position.set(0, 0, 0.2);
  group.add(staff.group);

  // Colliders
  addRotatedBoxCollider(outColliders, def.floor, def.x, def.z, rotY, 0, localD * 0.5 - 1.05, localW, 1.2);
  addRotatedBoxCollider(outColliders, def.floor, def.x, def.z, rotY, 0, -localD * 0.5 + 0.2, localW, 0.5);
  addRotatedBoxCollider(outColliders, def.floor, def.x, def.z, rotY, -localW * 0.5 + 0.2, 0, 0.5, localD);
  addRotatedBoxCollider(outColliders, def.floor, def.x, def.z, rotY, localW * 0.5 - 0.2, 0, 0.5, localD);

  const [ix, iz] = localToWorld(def.x, def.z, rotY, 0, localD * 0.5 + 1.6);
  return { group, interactPos: new THREE.Vector3(ix, def.floor * MALL_FLOOR_HEIGHT, iz) };
}

export function buildMercadonaZone(
  textures: AreaSurTextureSet,
  anisotropy: number,
  outColliders: BoxCollider2D[],
): {
  group: THREE.Group;
  aisleInteractables: Array<{ aisle: AreaSurGroceryItem['aisle']; pos: THREE.Vector3; label: string }>;
  checkoutPos: THREE.Vector3;
} {
  const group = new THREE.Group();
  const B = AREA_SUR_MERCADONA_BOUNDS; // x=-51, z=0, w=36, d=68 => -69..-33, -34..+34
  const h = MALL_FLOOR_HEIGHT - 0.85;
  const wallMat = new THREE.MeshStandardMaterial({ color: '#f3f7f4', map: textures.wallMap, roughness: 0.72 });
  const greenMat = new THREE.MeshStandardMaterial({ color: '#057546', roughness: 0.36 });
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(B.w - 0.2, B.d - 0.2),
    new THREE.MeshStandardMaterial({
      map: textures.supermarketFloorMap,
      roughnessMap: textures.supermarketFloorRough,
      roughness: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(B.x, 0.04, B.z);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Outer perimeter walls (ALL 4 WALLS properly sealed with colliders!)
  addGroundedBox(group, 0.5, h, B.d, B.x - B.w * 0.5 + 0.25, 0, B.z, wallMat); // West wall
  addGroundedBox(group, B.w, h, 0.5, B.x, 0, B.z - B.d * 0.5 + 0.25, wallMat); // North wall
  addGroundedBox(group, B.w, h, 0.5, B.x, 0, B.z + B.d * 0.5 - 0.25, wallMat); // South wall
  outColliders.push(
    { floor: 0, minX: B.x - B.w * 0.5 - 0.2, maxX: B.x - B.w * 0.5 + 0.6, minZ: B.z - B.d * 0.5, maxZ: B.z + B.d * 0.5 },
    { floor: 0, minX: B.x - B.w * 0.5, maxX: B.x + B.w * 0.5, minZ: B.z - B.d * 0.5 - 0.2, maxZ: B.z - B.d * 0.5 + 0.6 },
    { floor: 0, minX: B.x - B.w * 0.5, maxX: B.x + B.w * 0.5, minZ: B.z + B.d * 0.5 - 0.6, maxZ: B.z + B.d * 0.5 + 0.2 },
  );

  // East wall facing mall gallery with extra-WIDE inviting open doorway at Z = 7..23 (16m!)
  const eastX = B.x + B.w * 0.5 - 0.25;
  addGroundedBox(group, 0.5, h, 41, eastX, 0, -13.5, wallMat); // North segment (-34..+7)
  addGroundedBox(group, 0.5, h, 11, eastX, 0, 28.5, wallMat); // South segment (+23..+34)
  outColliders.push(
    { floor: 0, minX: eastX - 0.4, maxX: eastX + 0.4, minZ: -34, maxZ: 7 },
    { floor: 0, minX: eastX - 0.4, maxX: eastX + 0.4, minZ: 23, maxZ: 34 },
  );

  // Acoustic ceiling + bright supermarket lighting grid
  addGroundedBox(group, B.w, 0.3, B.d, B.x, h, B.z, new THREE.MeshStandardMaterial({ color: '#e5ebe7', roughness: 0.9 }));

  // Glowing Mercadona entrance fascia
  const signTex = makeBrandFasciaTexture('MERCADONA', 'Supermercado de confianza', '#057546', '#FFFFFF', '#F97316', anisotropy);
  addGroundedBox(group, 0.55, 2.3, 24, eastX + 0.08, 4.1, 14, greenMat);
  const fascia = new THREE.Mesh(
    new THREE.PlaneGeometry(21.5, 2.0),
    new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.42 }),
  );
  fascia.position.set(eastX + 0.4, 5.25, 14);
  fascia.rotation.y = Math.PI / 2;
  group.add(fascia);

  // Shopping carts bay just inside entrance
  const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.85 });
  for (let i = 0; i < 4; i++) {
    addGroundedBox(group, 0.65, 0.78, 0.95, -35.8, 0, 24.5 + i * 1.15, steelMat);
    addGroundedBox(group, 0.67, 0.14, 0.1, -35.8, 0.82, 24.95 + i * 1.15, greenMat);
  }

  // Stocked gondola aisles & overhead aisle signage matching MERCADONA_AISLE_META
  const shelfMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 });
  const aisleInteractables: Array<{ aisle: AreaSurGroceryItem['aisle']; pos: THREE.Vector3; label: string }> = [];
  (Object.keys(MERCADONA_AISLE_META) as Array<AreaSurGroceryItem['aisle']>).forEach((aisleKey) => {
    const meta = MERCADONA_AISLE_META[aisleKey];
    addGroundedBox(group, 6.2, 2.15, 1.3, meta.x, 0, meta.z, shelfMat, { castShadow: true });
    for (let s = 0; s < 3; s++) {
      for (let p = 0; p < 5; p++) {
        const px = meta.x - 2.4 + p * 1.2;
        const py = 0.42 + s * 0.62;
        const boxCol = s === 1 ? meta.color : p % 2 === 0 ? '#f8fafc' : meta.color;
        addGroundedBox(group, 0.82, 0.42, 1.46, px, py, meta.z, new THREE.MeshStandardMaterial({ color: boxCol, roughness: 0.58 }));
      }
    }
    const at = makeAisleSignTexture(meta.label, meta.color, anisotropy);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.92),
      new THREE.MeshStandardMaterial({ map: at, emissiveMap: at, emissive: '#ffffff', emissiveIntensity: 0.32, side: THREE.DoubleSide }),
    );
    sign.position.set(meta.x, 3.65, meta.z);
    group.add(sign);

    outColliders.push({
      floor: 0,
      minX: meta.x - 3.2,
      maxX: meta.x + 3.2,
      minZ: meta.z - 0.8,
      maxZ: meta.z + 0.8,
    });
    aisleInteractables.push({
      aisle: aisleKey,
      pos: new THREE.Vector3(meta.x, 0, meta.z + 2.2),
      label: `Mercadona · ${meta.label}`,
    });
  });

  // 4 Checkout lanes with conveyor belts & cashiers
  for (let c = 0; c < 4; c++) {
    const cz = -4 + c * 5.2;
    addGroundedBox(group, 2.6, 0.95, 1.15, B.checkoutX, 0, cz, greenMat, { castShadow: true });
    addGroundedBox(group, 1.8, 0.06, 0.72, B.checkoutX - 0.1, 0.96, cz, new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.5 }));
    const cashier = createMallNpcMesh('#057546', '#1e293b', '#e5b89b', '#27272a', {
      seed: c * 227 + 91,
    });
    cashier.group.position.set(B.checkoutX - 0.4, 0, cz + 0.95);
    group.add(cashier.group);
  }
  // West wall chilled glass dairy/seafood/butcher display fridges & wooden produce crates
  const fridgeGlass = new THREE.MeshStandardMaterial({ color: '#dbeafe', emissive: '#93c5fd', emissiveIntensity: 0.28, roughness: 0.14 });
  addGroundedBox(group, 1.4, 2.25, 42, B.x - B.w * 0.5 + 1.4, 0, -2, new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.3 }));
  addGroundedBox(group, 0.1, 1.85, 40, B.x - B.w * 0.5 + 2.12, 0.22, -2, fridgeGlass);
  // Promo offer overhead banners
  const offerMat = new THREE.MeshStandardMaterial({ map: textures.mercadonaOfferMap, emissiveMap: textures.mercadonaOfferMap, emissive: '#ffffff', emissiveIntensity: 0.36, side: THREE.DoubleSide });
  for (const oz of [-14, 6]) {
    const ob = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.15), offerMat);
    ob.position.set(-52, 4.35, oz);
    group.add(ob);
  }
  // Wooden fruit & vegetable crates near Frutería
  const woodCrateMat = new THREE.MeshStandardMaterial({ color: '#8f6239', roughness: 0.8 });
  const produceCols = ['#ef4444', '#f97316', '#22c55e', '#facc15'];
  for (let p = 0; p < 4; p++) {
    const px = -42.5 + p * 1.65;
    addGroundedBox(group, 1.35, 0.72, 1.1, px, 0, 26.8, woodCrateMat);
    addGroundedBox(group, 1.18, 0.26, 0.94, px, 0.72, 26.8, new THREE.MeshStandardMaterial({ color: produceCols[p], roughness: 0.65 }));
  }

  return { group, aisleInteractables, checkoutPos: new THREE.Vector3(B.checkoutX + 1.8, 0, B.checkoutZ) };
}

export function buildCinemaZone(
  textures: AreaSurTextureSet,
  anisotropy: number,
  outColliders: BoxCollider2D[],
): {
  group: THREE.Group;
  screens: THREE.Mesh[];
  boxOfficePos: THREE.Vector3;
  snacksPos: THREE.Vector3;
  roomEntrances: Array<{ auditorium: 1 | 2 | 3; pos: THREE.Vector3 }>;
} {
  const group = new THREE.Group();
  const y0 = 2 * MALL_FLOOR_HEIGHT;
  const B = AREA_SUR_CINEMA_BOUNDS; // lobbyX=-51, lobbyZ=-13, lobbyW=36, lobbyD=62 => -69..-33, -44..+18
  const h = MALL_FLOOR_HEIGHT - 0.85;
  const darkWall = new THREE.MeshStandardMaterial({ color: '#191124', roughness: 0.82 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.5 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.32, metalness: 0.85 });

  // Luxury carpet floor covering full cinema wing
  const carpet = new THREE.Mesh(
    new THREE.PlaneGeometry(B.lobbyW - 0.2, B.lobbyD - 0.2),
    new THREE.MeshStandardMaterial({
      map: textures.cinemaCarpetMap,
      normalMap: textures.cinemaCarpetNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(B.lobbyX, y0 + 0.04, B.lobbyZ);
  carpet.receiveShadow = true;
  group.add(carpet);

  // Outer perimeter walls (ALL 4 sealed with wide open East lobby portal at Z = -22..+2)
  addGroundedBox(group, 0.5, h, B.lobbyD, -68.75, y0, B.lobbyZ, darkWall); // West
  addGroundedBox(group, B.lobbyW, h, 0.5, B.lobbyX, y0, -43.75, darkWall); // North
  addGroundedBox(group, B.lobbyW, h, 0.5, B.lobbyX, y0, 17.75, darkWall); // South
  addGroundedBox(group, 0.5, h, 22, -33.25, y0, -33, darkWall); // East North segment (-44..-22)
  addGroundedBox(group, 0.5, h, 16, -33.25, y0, 10, darkWall); // East South segment (+2..+18)
  addGroundedBox(group, B.lobbyW, 0.32, B.lobbyD, B.lobbyX, y0 + h, B.lobbyZ, new THREE.MeshStandardMaterial({ color: '#0e0914', roughness: 0.9 }));

  outColliders.push(
    { floor: 2, minX: -69.2, maxX: -68.4, minZ: -44, maxZ: 18 },
    { floor: 2, minX: -69, maxX: -33, minZ: -44.2, maxZ: -43.4 },
    { floor: 2, minX: -69, maxX: -33, minZ: 17.4, maxZ: 18.2 },
    { floor: 2, minX: -33.6, maxX: -32.8, minZ: -44, maxZ: -22 },
    { floor: 2, minX: -33.6, maxX: -32.8, minZ: 2, maxZ: 18 },
  );

  // Grand backlit CINES YELMO portal marquee
  const marqueeTex = makeBrandFasciaTexture('CINES YELMO', 'Taquilla · Salas 1, 2 y 3 · Palomitas', '#7f1d1d', '#FEF3C7', '#F59E0B', anisotropy);
  addGroundedBox(group, 0.65, 2.2, 26, -33.2, y0 + 4.3, -10, redMat);
  const marquee = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 1.9),
    new THREE.MeshStandardMaterial({ map: marqueeTex, emissiveMap: marqueeTex, emissive: '#ffffff', emissiveIntensity: 0.55 }),
  );
  marquee.position.set(-32.82, y0 + 5.4, -10);
  marquee.rotation.y = Math.PI / 2;
  group.add(marquee);

  // Ticket booth + popcorn/candy bar
  addGroundedBox(group, 2.5, 1.15, 7.6, -40.5, y0, -2, redMat, { castShadow: true });
  addGroundedBox(group, 2.6, 0.08, 7.8, -40.5, y0 + 1.15, -2, goldMat);
  const clerk = createMallNpcMesh('#991b1b', '#111827', '#e5b89b', '#27272a');
  clerk.group.position.set(-42.0, y0, -2);
  group.add(clerk.group);

  addGroundedBox(group, 2.5, 1.1, 8.2, -40.5, y0, -22, new THREE.MeshStandardMaterial({ color: '#450a0a', roughness: 0.45 }), { castShadow: true });
  addGroundedBox(group, 2.6, 0.08, 8.4, -40.5, y0 + 1.1, -22, goldMat);

  // Backlit movie posters along North & South lobby walls
  AREA_SUR_MOVIES.forEach((mv, idx) => {
    const tex = makeMoviePosterTexture(mv, anisotropy);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.7, 3.9, 0.16), goldMat);
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 3.6),
      new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.45 }),
    );
    const pz = idx < 2 ? -42.5 : 16.5;
    const px = -42 + (idx % 2) * 5.2;
    frame.position.set(px, y0 + 2.8, pz);
    p.position.set(0, 0, idx < 2 ? 0.1 : -0.1);
    if (idx >= 2) p.rotation.y = Math.PI;
    frame.add(p);
    group.add(frame);
  });

  // 3 Enclosed Screening Rooms along the West half (X = -68.5..-47)
  const screens: THREE.Mesh[] = [];
  const roomEntrances: Array<{ auditorium: 1 | 2 | 3; pos: THREE.Vector3 }> = [];
  const roomZs = [-33, -13, 7];
  const screenCols = ['#0284c7', '#b45309', '#15803d'];
  roomZs.forEach((rz, idx) => {
    const aud = (idx + 1) as 1 | 2 | 3;
    const doorTex = makeDirectionalSignTexture(`SALA ${aud}`, 'ENTRADA · PULSA [E]', '#450a0a', '#facc15', anisotropy);
    const dSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.05),
      new THREE.MeshStandardMaterial({ map: doorTex, emissiveMap: doorTex, emissive: '#ffffff', emissiveIntensity: 0.48 }),
    );
    dSign.position.set(-46.8, y0 + 3.85, rz);
    dSign.rotation.y = Math.PI / 2;
    group.add(dSign);

    // Partition walls between auditoriums (leaving wide doorway at Z = rz)
    addGroundedBox(group, 0.35, h, 5.2, -47, y0, rz - 6.6, darkWall);
    addGroundedBox(group, 0.35, h, 5.2, -47, y0, rz + 6.6, darkWall);
    if (idx < 2) {
      addGroundedBox(group, 21.5, h, 0.35, -57.7, y0, rz + 10, darkWall);
    }

    // Glowing giant screen inside each dark auditorium
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(13.2, 5.2),
      new THREE.MeshStandardMaterial({ color: '#111827', emissive: screenCols[idx], emissiveIntensity: 0.85, roughness: 0.35 }),
    );
    screen.position.set(-67.6, y0 + 3.3, rz);
    screen.rotation.y = Math.PI / 2;
    group.add(screen);
    screens.push(screen);

    // Tiered plush red velvet seat rows + aisle floor LED strips
    for (let row = 0; row < 4; row++) {
      const rx = -59 + row * 2.5;
      const ry = y0 + row * 0.35;
      addGroundedBox(group, 2.2, 0.35 + row * 0.35, 13.5, rx, y0, rz, new THREE.MeshStandardMaterial({ color: '#120b18', roughness: 0.92 }));
      addGroundedBox(group, 0.14, 0.04, 0.8, rx + 0.9, ry + 0.37, rz - 1.5, new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.9 }));
      addGroundedBox(group, 0.14, 0.04, 0.8, rx + 0.9, ry + 0.37, rz + 1.5, new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.9 }));
      for (let s = -4; s <= 4; s++) {
        if (s === 0) continue;
        addGroundedBox(group, 0.65, 0.85, 0.68, rx, ry + 0.35, rz + s * 1.12, redMat);
      }
    }
    roomEntrances.push({ auditorium: aud, pos: new THREE.Vector3(-44.8, y0, rz) });
  });

  return {
    group,
    screens,
    boxOfficePos: new THREE.Vector3(-37.8, y0, -2),
    snacksPos: new THREE.Vector3(-37.8, y0, -22),
    roomEntrances,
  };
}

function buildLathePinMesh(): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.055, 0.0),
    new THREE.Vector2(0.075, 0.12),
    new THREE.Vector2(0.052, 0.24),
    new THREE.Vector2(0.032, 0.32),
    new THREE.Vector2(0.042, 0.42),
    new THREE.Vector2(0.0, 0.45),
  ];
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 12),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.22 }),
  );
  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.038, 0.05, 10),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.32 }),
  );
  stripe.position.y = 0.29;
  g.add(body, stripe);
  return g;
}

export function buildIlusionaZone(
  textures: AreaSurTextureSet,
  anisotropy: number,
  outColliders: BoxCollider2D[],
): { group: THREE.Group; bowlingRig: BowlingRig; deskPos: THREE.Vector3 } {
  const group = new THREE.Group();
  const y0 = 2 * MALL_FLOOR_HEIGHT;
  const B = AREA_SUR_ILUSIONA_BOUNDS; // x=51, z=-13, w=36, d=62 => +33..+69, -44..+18
  const h = MALL_FLOOR_HEIGHT - 0.85;
  const darkWall = new THREE.MeshStandardMaterial({ color: '#14172b', roughness: 0.72 });
  const neonCyan = new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 1.0 });
  const neonPink = new THREE.MeshStandardMaterial({ color: '#f472b6', emissive: '#db2777', emissiveIntensity: 1.0 });
  const trussMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.82 });

  // Ilusiona floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(B.w - 0.2, B.d - 0.2),
    new THREE.MeshStandardMaterial({ color: '#11162b', roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(B.x, y0 + 0.04, B.z);
  floor.receiveShadow = true;
  group.add(floor);

  // Outer perimeter walls (ALL 4 sealed except wide West opening at Z = -22..+6!)
  addGroundedBox(group, 0.5, h, B.d, 68.75, y0, B.z, darkWall); // East
  addGroundedBox(group, B.w, h, 0.5, B.x, y0, -43.75, darkWall); // North
  addGroundedBox(group, B.w, h, 0.5, B.x, y0, 17.75, darkWall); // South
  addGroundedBox(group, 0.5, h, 22, 33.25, y0, -33, darkWall); // West North (-44..-22)
  addGroundedBox(group, 0.5, h, 12, 33.25, y0, 12, darkWall); // West South (+6..+18)
  addGroundedBox(group, B.w, 0.32, B.d, B.x, y0 + h, B.z, new THREE.MeshStandardMaterial({ color: '#0c1020', roughness: 0.88 }));

  outColliders.push(
    { floor: 2, minX: 68.4, maxX: 69.2, minZ: -44, maxZ: 18 },
    { floor: 2, minX: 33, maxX: 69, minZ: -44.2, maxZ: -43.4 },
    { floor: 2, minX: 33, maxX: 69, minZ: 17.4, maxZ: 18.2 },
    { floor: 2, minX: 32.8, maxX: 33.6, minZ: -44, maxZ: -22 },
    { floor: 2, minX: 32.8, maxX: 33.6, minZ: 6, maxZ: 18 },
  );

  // Giant neon entrance fascia facing West onto P2 East Balcony
  const signTex = makeBrandFasciaTexture('ILUSIONA', 'Bolera · Arcade · VR · Láser Tag', '#1e1b4b', '#FFFFFF', '#22D3EE', anisotropy);
  addGroundedBox(group, 0.65, 2.2, 28, 33.2, y0 + 4.3, -8, new THREE.MeshStandardMaterial({ color: '#312e81', roughness: 0.3 }));
  const fascia = new THREE.Mesh(
    new THREE.PlaneGeometry(25.5, 1.9),
    new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.58 }),
  );
  fascia.position.set(32.82, y0 + 5.4, -8);
  fascia.rotation.y = -Math.PI / 2;
  group.add(fascia);

  // 4 Oiled Hardwood Bowling Lanes aligned strictly to BOWLING_LANES
  const laneMat = new THREE.MeshStandardMaterial({
    map: textures.bowlingLaneMap,
    roughnessMap: textures.bowlingLaneRough,
    roughness: 0.16,
    metalness: 0.08,
  });
  const pins: BowlingPinHandle[] = [];
  const laneLen = 22.8;
  const rowOffsets = [
    [0, 0],
    [-0.3, -0.32], [0.3, -0.32],
    [-0.6, -0.64], [0, -0.64], [0.6, -0.64],
    [-0.9, -0.96], [-0.3, -0.96], [0.3, -0.96], [0.9, -0.96],
  ];

  BOWLING_LANES.forEach((lane) => {
    const midZ = (lane.zStart + lane.zPins) * 0.5;
    addGroundedBox(group, 2.4, 0.12, laneLen, lane.x, y0, midZ, laneMat, { receiveShadow: true });
    // Neon gutters
    addGroundedBox(group, 0.24, 0.09, laneLen, lane.x - 1.32, y0, midZ, neonCyan);
    addGroundedBox(group, 0.24, 0.09, laneLen, lane.x + 1.32, y0, midZ, neonCyan);
    // Pinsetter hood
    addGroundedBox(group, 3.0, 2.35, 2.8, lane.x, y0, lane.zPins - 1.9, new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.42 }));
    addGroundedBox(group, 2.8, 0.14, 0.14, lane.x, y0 + 2.15, lane.zPins - 0.5, neonPink);

    rowOffsets.forEach(([ox, oz], pIdx) => {
      const pinMesh = buildLathePinMesh();
      pinMesh.position.set(lane.x + ox, y0 + 0.12, lane.zPins + oz);
      group.add(pinMesh);
      pins.push({
        laneIndex: lane.laneIndex,
        pinIndex: pIdx,
        mesh: pinMesh,
        homeX: lane.x + ox,
        homeZ: lane.zPins + oz,
        x: lane.x + ox,
        z: lane.zPins + oz,
        vx: 0,
        vz: 0,
        fallen: false,
        tiltAngle: 0,
        tiltAxisX: 1,
        tiltAxisZ: 0,
      });
    });
  });

  // Ball return rack behind Lane 1/2
  addGroundedBox(group, 0.72, 0.65, 2.4, BOWLING_LANES[1].x + 2.0, y0, BOWLING_LANES[1].zStart + 2.8, new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.35 }));
  const ballColors = ['#22d3ee', '#f472b6', '#facc15', '#a855f7'];
  ballColors.forEach((col, i) => {
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 12),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.16, metalness: 0.25 }),
    );
    b.position.set(BOWLING_LANES[1].x + 2.0, y0 + 0.86, BOWLING_LANES[1].zStart + 2.0 + i * 0.55);
    group.add(b);
  });

  // Active player bowling ball & aim arrow on Lane 1
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 20, 16),
    new THREE.MeshStandardMaterial({ color: '#22d3ee', roughness: 0.14, metalness: 0.3 }),
  );
  ballMesh.position.set(BOWLING_LANES[1].x, y0 + 0.38, BOWLING_LANES[1].zStart + 0.6);
  group.add(ballMesh);

  const aimArrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.35, 6),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.9 }),
  );
  aimArrow.rotation.x = -Math.PI / 2;
  aimArrow.position.set(BOWLING_LANES[1].x, y0 + 0.22, BOWLING_LANES[1].zStart - 2.2);
  group.add(aimArrow);

  // Overhead scoreboard mounted on SOLID steel truss columns anchored to the floor!
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 160;
  const sbCtx = sbCanvas.getContext('2d')!;
  const sbTex = new THREE.CanvasTexture(sbCanvas);
  sbTex.colorSpace = THREE.SRGBColorSpace;
  addGroundedBox(group, 0.24, 4.9, 0.24, 37.8, y0, -25.2, trussMat);
  addGroundedBox(group, 0.24, 4.9, 0.24, 52.6, y0, -25.2, trussMat);
  addGroundedBox(group, 15.2, 0.28, 0.28, 45.2, y0 + 4.8, -25.2, trussMat);
  const sbPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(10.8, 3.2),
    new THREE.MeshStandardMaterial({ map: sbTex, emissiveMap: sbTex, emissive: '#ffffff', emissiveIntensity: 0.55 }),
  );
  sbPlane.position.set(45.2, y0 + 3.85, -25.0);
  group.add(sbPlane);

  // Arcade Avenue, VR Pods, Laser Tag Portal & Kids Ball Pit cleanly along East wall (X = 57..67)
  const cabCols = ['#ef4444', '#3b82f6', '#a855f7', '#10b981', '#f59e0b', '#ec4899'];
  for (let i = 0; i < 6; i++) {
    const az = -32 + i * 3.8;
    addGroundedBox(group, 1.35, 2.1, 1.25, 65.5, y0, az, new THREE.MeshStandardMaterial({ color: cabCols[i], roughness: 0.35 }));
    const scr = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.72),
      new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: cabCols[i], emissiveIntensity: 0.8 }),
    );
    scr.position.set(64.8, y0 + 1.4, az);
    scr.rotation.y = -Math.PI / 2;
    group.add(scr);
  }
  // VR Zone + Laser Tag Portal + Kids Ball Pit
  addGroundedBox(group, 8.2, 0.22, 7.6, 61.5, y0, 1.5, new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 }));
  addGroundedBox(group, 8.4, 0.14, 0.14, 61.5, y0 + 0.22, -2.3, neonPink);
  const ballPitMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.45 });
  addGroundedBox(group, 7.4, 0.7, 7.0, 61.5, y0, 11.2, ballPitMat);
  for (let b = 0; b < 18; b++) {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 6),
      new THREE.MeshStandardMaterial({ color: cabCols[b % cabCols.length], roughness: 0.3 }),
    );
    ball.position.set(59 + (b % 6) * 0.95, y0 + 0.65, 9.2 + Math.floor(b / 6) * 1.4);
    group.add(ball);
  }
  // Reception desk
  addGroundedBox(group, 2.2, 1.0, 4.6, 37.5, y0, 10.5, new THREE.MeshStandardMaterial({ color: '#312e81', roughness: 0.35 }), { castShadow: true });
  addGroundedBox(group, 2.3, 0.08, 4.8, 37.5, y0 + 1.0, 10.5, neonCyan);

  return {
    group,
    bowlingRig: {
      pins,
      ballMesh,
      aimArrow,
      scoreboardCanvas: sbCanvas,
      scoreboardCtx: sbCtx,
      scoreboardTex: sbTex,
    },
    deskPos: new THREE.Vector3(BOWLING_LANES[1].x, y0, BOWLING_LANES[1].zStart + 2.4),
  };
}

export function buildTerraceZone(
  textures: AreaSurTextureSet,
  anisotropy: number,
  outColliders: BoxCollider2D[],
): THREE.Group {
  const group = new THREE.Group();
  const y0 = 2 * MALL_FLOOR_HEIGHT;
  const B = AREA_SUR_TERRACE_BOUNDS; // x=0, z=40, w=136, d=16 => -68..+68, +32..+48

  // Textured Andalusian travertine terrace deck
  const deck = new THREE.Mesh(
    new THREE.PlaneGeometry(B.w, B.d),
    new THREE.MeshStandardMaterial({
      map: textures.terraceMap,
      normalMap: textures.terraceNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: textures.terraceRough,
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(B.x, y0 + 0.04, B.z);
  deck.receiveShadow = true;
  group.add(deck);

  // Welcoming timber-framed portal sign facing inward
  const portalTex = makeDirectionalSignTexture('TERRAZA MIRADOR', 'VISTAS PANORÁMICAS · JEREZ', '#1e293b', '#f59e0b', anisotropy);
  const pSign = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 1.55),
    new THREE.MeshStandardMaterial({ map: portalTex, emissiveMap: portalTex, emissive: '#ffffff', emissiveIntensity: 0.35 }),
  );
  pSign.position.set(0, y0 + 4.8, 32.1);
  pSign.rotation.y = Math.PI;
  group.add(pSign);

  // Architectural tempered glass balustrades + solid colliders along South, West & East edges
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#d8f1ff',
    transparent: true,
    opacity: 0.25,
    roughness: 0.08,
    depthWrite: false,
  });
  const railMat = new THREE.MeshStandardMaterial({ color: '#8f6942', roughness: 0.45 });
  const stanchionMat = new THREE.MeshStandardMaterial({ color: '#272a30', roughness: 0.3, metalness: 0.85 });

  const glassS = new THREE.Mesh(new THREE.BoxGeometry(B.w - 0.8, 1.2, 0.08), glassMat);
  glassS.position.set(0, y0 + 0.6, 47.7);
  group.add(glassS);
  addGroundedBox(group, B.w - 0.6, 0.1, 0.18, 0, y0 + 1.2, 47.7, railMat);
  for (let x = -64; x <= 64; x += 8) {
    addGroundedBox(group, 0.1, 1.22, 0.1, x, y0, 47.7, stanchionMat);
  }
  outColliders.push(
    { floor: 2, minX: -69, maxX: 69, minZ: 47.1, maxZ: 48.2 },
    { floor: 2, minX: -69, maxX: -67.6, minZ: 32, maxZ: 48 },
    { floor: 2, minX: 67.6, maxX: 69, minZ: 32, maxZ: 48 },
  );

  // Timber pergolas with warm festoon string lights
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 0.72 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 1.6 });
  for (const px of [-46, 0, 46]) {
    for (const cx of [px - 10, px + 10]) {
      for (const cz of [35.5, 44.5]) {
        addGroundedBox(group, 0.28, 3.65, 0.28, cx, y0, cz, woodMat, { castShadow: true });
      }
    }
    for (let r = -10; r <= 10; r += 2.5) {
      addGroundedBox(group, 0.18, 0.24, 9.6, px + r, y0 + 3.65, 40, woodMat, { castShadow: true });
      // Warm festoon string bulb
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bulbMat);
      bulb.position.set(px + r, y0 + 3.42 - Math.abs(r) * 0.015, 40 + (r % 2 === 0 ? -2.2 : 2.2));
      group.add(bulb);
    }
    // Lounge sofas + coffee tables + olive tree planters
    for (const dx of [-5.2, 5.2]) {
      addGroundedBox(group, 2.8, 0.42, 1.0, px + dx, y0, 42.2, woodMat, { castShadow: true });
      addGroundedBox(group, 2.6, 0.18, 0.9, px + dx, y0 + 0.42, 42.2, new THREE.MeshStandardMaterial({ color: '#f5efe6', roughness: 0.85 }));
      addGroundedBox(group, 1.5, 0.44, 0.9, px + dx, y0, 40.4, new THREE.MeshStandardMaterial({ color: '#5c3f26', roughness: 0.6 }));
      const planter = createPlanterGroup(0.9, 'olive');
      planter.position.set(px + dx * 1.65, y0, 45.2);
      group.add(planter);
    }
  }

  // Panoramic Jerez de la Frontera skyline visible beyond the terrace (Z > 48)
  const skyGround = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 260),
    new THREE.MeshStandardMaterial({ color: '#8f9b72', roughness: 0.96 }),
  );
  skyGround.rotation.x = -Math.PI / 2;
  skyGround.position.set(0, -1.2, 178);
  group.add(skyGround);

  // Rolling Andalusian hills on horizon
  const hillMat = new THREE.MeshStandardMaterial({ color: '#788464', roughness: 0.95 });
  for (const [hx, hz, hr] of [
    [-110, 220, 72],
    [15, 240, 88],
    [135, 210, 68],
  ]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(hr, 16, 10), hillMat);
    hill.scale.set(1.6, 0.34, 0.9);
    hill.position.set(hx, -4, hz);
    group.add(hill);
  }

  // Whitewashed Jerez houses, terracotta roofs, Cathedral dome & belltower
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f4f0e8', roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#b4532b', roughness: 0.78 });
  const domeMat = new THREE.MeshStandardMaterial({ color: '#caa05b', roughness: 0.48, metalness: 0.18 });
  for (let i = -8; i <= 8; i++) {
    const bx = i * 18 + ((i * 7) % 5);
    const bz = 104 + Math.abs(i % 3) * 16;
    const bh = 8 + (Math.abs(i * 11) % 10);
    const bw = 9 + (Math.abs(i * 5) % 6);
    addGroundedBox(group, bw, bh, 9, bx, -1, bz, whiteMat);
    addGroundedBox(group, bw + 0.6, 1.4, 9.6, bx, bh - 1, bz, roofMat);
  }
  // Jerez Catedral silhouette & Campanario
  addGroundedBox(group, 18, 17, 15, -30, -1, 142, whiteMat);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.position.set(-30, 16, 142);
  group.add(dome);
  addGroundedBox(group, 5.2, 27, 5.2, -16, -1, 140, whiteMat);
  addGroundedBox(group, 6.0, 2.2, 6.0, -16, 26, 140, roofMat);

  return group;
}

export function buildFoodCourtSeating(): THREE.Group {
  const g = new THREE.Group();
  const y0 = 2 * MALL_FLOOR_HEIGHT;
  const tableMat = new THREE.MeshStandardMaterial({ color: '#f5efe6', roughness: 0.34 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#2b2d34', roughness: 0.38, metalness: 0.78 });
  const chairMat = new THREE.MeshStandardMaterial({ color: '#9c6e44', roughness: 0.62 });

  // Cleanly positioned seating islands on P2 West & East gallery plazas (ZERO overlap with escalators or portals!)
  const clusters: Array<[number, number]> = [
    [-26, -24],
    [-20, -24],
    [20, -24],
    [26, -24],
    [-24, -8],
    [-24, 6],
    [24, -8],
    [24, 6],
  ];
  clusters.forEach(([tx, tz], idx) => {
    addGroundedBox(g, 1.9, 0.08, 1.25, tx, y0 + 0.74, tz, tableMat, { castShadow: true });
    addGroundedBox(g, 0.14, 0.74, 0.14, tx, y0, tz, legMat);
    // Decorative dining trays, plates, cups & meals on occupied tables
    if (idx % 2 === 0) {
      addGroundedBox(g, 0.56, 0.03, 0.38, tx - 0.35, y0 + 0.82, tz, new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 }));
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.03, 12), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2 }));
      plate.position.set(tx - 0.42, y0 + 0.85, tz);
      g.add(plate);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.14, 10), new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 }));
      cup.position.set(tx - 0.18, y0 + 0.9, tz + 0.08);
      g.add(cup);
    }
    for (const side of [-1, 1]) {
      addGroundedBox(g, 0.48, 0.46, 0.48, tx + side * 1.15, y0, tz, chairMat);
      if ((idx + (side > 0 ? 1 : 0)) % 3 === 0) {
        const diner = createMallNpcMesh(
          ['#0284c7', '#be185d', '#047857', '#d97706'][(idx + 1) % 4],
          '#1e293b',
          '#e5b89b',
          '#27272a',
          {
            sitting: true,
            hatStyle: idx % 4 === 0 ? 'gorra-blanca' : 'ninguno',
            seed: idx * 313 + (side > 0 ? 41 : 7),
          },
        );
        diner.group.position.set(tx + side * 1.15, y0, tz);
        diner.group.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        g.add(diner.group);
      }
    }
  });

  void AREA_SUR_RESTAURANTS;
  return g;
}

/** Sculpted central marble & LED water fountain for P0 Atrium (with animated water surface!) */
export function buildAtriumFountainGroup(): { group: THREE.Group; waterMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#e6dfd3', roughness: 0.52, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c49d59', roughness: 0.25, metalness: 0.88 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.28,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.82,
  });

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.72, 24), stoneMat);
  rim.position.y = 0.36;
  rim.castShadow = true;
  rim.receiveShadow = true;
  g.add(rim);
  const goldTrim = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.08, 8, 32), brassMat);
  goldTrim.rotation.x = Math.PI / 2;
  goldTrim.position.y = 0.72;
  g.add(goldTrim);
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(3.12, 3.12, 0.14, 24), waterMat);
  pool.position.y = 0.64;
  g.add(pool);
  // Central sculpted tier
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 1.8, 16), stoneMat);
  ped.position.y = 1.1;
  g.add(ped);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 0.55, 0.32, 18), brassMat);
  bowl.position.y = 2.05;
  g.add(bowl);
  const jet = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 10), waterMat);
  jet.position.y = 2.7;
  g.add(jet);
  return { group: g, waterMat };
}

/** Suspended golden architectural chandelier rings floating inside the multi-story atrium skylight void */
export function buildAtriumMobilesGroup(): THREE.Group {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.24, metalness: 0.9 });
  const glowMat = new THREE.MeshStandardMaterial({ color: '#fff8eb', emissive: '#fde68a', emissiveIntensity: 1.4 });
  const specs: Array<[number, number, number]> = [
    [0, 17.5, 5.2],
    [0, 14.8, 3.6],
    [0, 12.2, 2.2],
  ];
  specs.forEach(([x, y, rad]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.12, 10, 42), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, y, 0);
    g.add(ring);
    const led = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.05, 8, 42), glowMat);
    led.rotation.x = Math.PI / 2;
    led.position.set(x, y - 0.1, 0);
    g.add(led);
  });
  return g;
}

/** Sleek modern vending / coffee kiosk machine for mall galleries */
export function buildVendingMachineGroup(kind: 'coffee' | 'snacks'): THREE.Group {
  const g = new THREE.Group();
  const bodyColor = kind === 'coffee' ? '#3f2e21' : '#1e293b';
  const accent = kind === 'coffee' ? '#f59e0b' : '#38bdf8';
  addGroundedBox(g, 1.15, 2.15, 0.85, 0, 0, 0, new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.4 }), { castShadow: true });
  addGroundedBox(g, 0.92, 1.25, 0.06, 0, 0.72, 0.42, new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: accent, emissiveIntensity: 0.45 }));
  addGroundedBox(g, 0.92, 0.16, 0.08, 0, 0.35, 0.42, new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.5 }));
  return g;
}

/** Backlit freestanding digital advertising billboard for wide mall corridors */
export function buildAdBillboardGroup(posterTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.3, metalness: 0.82 });
  const adMat = new THREE.MeshStandardMaterial({ map: posterTex, emissiveMap: posterTex, emissive: '#ffffff', emissiveIntensity: 0.42 });
  addGroundedBox(g, 1.85, 2.95, 0.24, 0, 0.15, 0, frameMat, { castShadow: true });
  addGroundedBox(g, 2.05, 0.16, 0.55, 0, 0, 0, frameMat);
  const f1 = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 2.6), adMat);
  f1.position.set(0, 1.62, 0.13);
  const f2 = f1.clone();
  f2.position.z = -0.13;
  f2.rotation.y = Math.PI;
  g.add(f1, f2);
  return g;
}

/** Brushed stainless cylindrical waste / recycling bin */
export function buildTrashBinGroup(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.24, 0.82, 12),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.3, metalness: 0.78 }),
  );
  body.position.y = 0.41;
  body.castShadow = true;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.035, 8, 16),
    new THREE.MeshStandardMaterial({ color: '#c49d59', roughness: 0.26, metalness: 0.86 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.82;
  g.add(body, rim);
  return g;
}
