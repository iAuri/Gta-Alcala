import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  getOceanShoreX,
  getWestOceanShoreX,
  HIGHWAY_SPOT,
  HUNTING_CABIN_SPOT,
  HUNTING_FOREST_CENTER,
  LANDMARKS,
  MINE_SPOT,
  OCEAN_PIER_HALF_WIDTH,
  OCEAN_PIER_LAND,
  OCEAN_PIER_TIP,
  PURCHASABLE_CABIN_SPOTS,
  SOUTH_BEACH_CLUB_SPOT,
  SOUTH_PINE_SPOT,
  UNDERSEA_TUNNEL,
  WORLD_MAX_X,
  WORLD_MAX_Y,
  WORLD_MIN_X,
  WORLD_MIN_Y,
  getSeaVesselDef,
} from '../shared/constants.ts';
import { createRoadRibbon, getTerrainHeight, to3DX, to3DZ, WORLD_SCALE } from './alcalaModels3D.ts';
import { createLabelSprite, type ProceduralTextures } from './threeShared.ts';
import { getRealismTextures, getStratifiedRockGeometry } from './alcalaRealism3D.ts';

export interface BiomeColliderCircle {
  cx: number;
  cy: number;
  r: number;
}

function isNearPurchasableCabin(px: number, py: number, radiusPx: number): boolean {
  for (let i = 0; i < PURCHASABLE_CABIN_SPOTS.length; i++) {
    const c = PURCHASABLE_CABIN_SPOTS[i];
    if (
      Math.hypot(px - c.x, py - c.y) < radiusPx ||
      Math.hypot(px - c.x, py - (c.y + 42)) < radiusPx * 0.78
    ) {
      return true;
    }
  }
  return false;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Exact shared tide + swell wave height in world 3D Y units.
 * Mirrors the GLSL displacement inside createWestBeachAndOceanBiome so boats,
 * jet skis, swimmers, and the pursuing shark ride the water surface seamlessly.
 */
export function getOceanTideShift(elapsed: number): number {
  return Math.sin(elapsed * 0.24) * 0.16;
}

export function getOceanWaveHeight(wx: number, wz: number, elapsed: number): number {
  const tide = getOceanTideShift(elapsed);
  const w1 = Math.sin(wx * 0.17 + elapsed * 1.45) * 0.21;
  const w2 = Math.cos(wz * 0.13 - elapsed * 1.15 + wx * 0.06) * 0.14;
  const w3 = Math.sin((wx + wz) * 0.29 + elapsed * 2.1) * 0.065;
  const px = wx / WORLD_SCALE;
  const py = wz / WORLD_SCALE;
  const dSea = Math.min(getOceanShoreX(py) - px, px - getWestOceanShoreX(py));
  const shoreFade = Math.max(0.08, Math.min(1, (dSea - 2) / 36));
  return tide + (w1 + w2 + w3) * shoreFade;
}

function makeBoardSignTexture(opts: {
  badge: string;
  badgeBg: string;
  badgeText: string;
  title: string;
  lines: string[];
  bg: string;
  border: string;
}): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = opts.bg;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = opts.border;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 240);

  // Badge pill header
  ctx.fillStyle = opts.badgeBg;
  ctx.beginPath();
  ctx.roundRect(116, 22, 280, 44, 10);
  ctx.fill();

  ctx.fillStyle = opts.badgeText;
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(opts.badge, 256, 45);

  ctx.fillStyle = '#FFFDF8';
  ctx.font = '800 32px system-ui, sans-serif';
  ctx.fillText(opts.title, 256, 104);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 20px system-ui, sans-serif';
  opts.lines.forEach((line, idx) => {
    ctx.fillText(line, 256, 152 + idx * 30);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBoat3D(hullHex: string, accentHex: string, isSoftwareGl: boolean): {
  group: THREE.Group;
  wakeMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: hullHex,
    roughness: 0.2,
    metalness: 0.08,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.35,
    metalness: 0.2,
  });
  const teakMat = new THREE.MeshStandardMaterial({
    color: 0x9c6c3e,
    roughness: 0.78,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.88,
    roughness: 0.18,
  });
  const cabinGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.06,
    metalness: 0.18,
    clearcoat: 1.0,
    reflectivity: 0.95,
  });

  // Sculpted V-hull lower & flared upper shell
  const keelHull = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.56, 3.8), trimMat);
  keelHull.position.set(0, 0.06, 0);
  keelHull.castShadow = !isSoftwareGl;

  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.54, 4.1), hullMat);
  upperHull.position.set(0, 0.44, 0.08);
  upperHull.castShadow = !isSoftwareGl;

  // Pointed bow prow
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.45, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(0.94, 1, 0.62);
  bow.position.set(0, 0.36, 2.55);
  bow.castShadow = !isSoftwareGl;

  // Teak deck floor
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.08, 3.7), teakMat);
  deck.position.set(0, 0.73, -0.05);

  // Wheelhouse cabin + panoramic glass + hardtop
  const cabinBase = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.68, 1.55), hullMat);
  cabinBase.position.set(0, 1.05, 0.35);
  cabinBase.castShadow = !isSoftwareGl;

  const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.48, 1.42), cabinGlassMat);
  cabinGlass.position.set(0, 1.42, 0.32);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.12, 1.95), hullMat);
  roofCap.position.set(0, 1.72, 0.22);
  roofCap.castShadow = !isSoftwareGl;

  // Radar dome & navigation mast
  const radar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 12), hullMat);
  radar.position.set(0, 1.86, 0.28);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.7, 8), chromeMat);
  mast.position.set(0, 2.15, -0.2);

  // Outrigger fishing poles angled aft
  for (const side of [-1, 1]) {
    const outrigger = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 2.1, 6), chromeMat);
    outrigger.position.set(side * 0.78, 2.05, -0.85);
    outrigger.rotation.x = -0.58;
    outrigger.rotation.z = side * -0.28;
    group.add(outrigger);
  }

  // Stainless bow rail
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 1.45), chromeMat);
    rail.position.set(side * 0.74, 0.96, 1.45);
    group.add(rail);
  }

  // Twin outboard engines at stern
  const motorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.55 });
  for (const mx of [-0.36, 0.36]) {
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.44), motorMat);
    cowl.position.set(mx, 0.62, -2.14);
    const cowlStripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.38), trimMat);
    cowlStripe.position.set(mx, 0.72, -2.14);
    group.add(cowl, cowlStripe);
  }

  // Trailing white wake cone behind stern
  const wakeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 4.2),
    new THREE.MeshBasicMaterial({
      color: 0xeef9ff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  wakeMesh.rotation.x = -Math.PI / 2;
  wakeMesh.position.set(0, 0.06, -4.1);

  group.add(keelHull, upperHull, bow, deck, cabinBase, cabinGlass, roofCap, radar, mast, wakeMesh);
  return { group, wakeMesh };
}

export function createJetSki3D(primaryHex: string, trimHex: string, isSoftwareGl: boolean): {
  group: THREE.Group;
  wakeMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: primaryHex,
    roughness: 0.18,
    metalness: 0.12,
    clearcoat: 0.95,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.3,
    metalness: 0.25,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 2.05), bodyMat);
  hull.position.set(0, 0.14, 0);
  hull.castShadow = !isSoftwareGl;

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.78, 4), bodyMat);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.y = Math.PI / 4;
  nose.scale.set(0.9, 1, 0.55);
  nose.position.set(0, 0.16, 1.32);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.76), accentMat);
  hood.position.set(0, 0.4, 0.42);
  hood.rotation.x = 0.24;

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.96), darkMat);
  saddle.position.set(0, 0.44, -0.38);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.38, 8), darkMat);
  stem.position.set(0, 0.62, 0.25);
  stem.rotation.x = -0.3;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.56, 8), darkMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.78, 0.18);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.06), accentMat);
  visor.position.set(0, 0.64, 0.42);
  visor.rotation.x = -0.45;

  const wakeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 2.8),
    new THREE.MeshBasicMaterial({
      color: 0xf0faff,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  wakeMesh.rotation.x = -Math.PI / 2;
  wakeMesh.position.set(0, 0.04, -2.35);

  group.add(hull, nose, hood, saddle, stem, bar, visor, wakeMesh);
  return { group, wakeMesh };
}

function buildSurfboardDeckTextures(hullHex: string, accentHex: string): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const ctx = colCanvas.getContext('2d')!;

  // Base fiberglass resin coat with subtle warm cream sun-aged sheen
  ctx.fillStyle = hullHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical gradient shading nose-to-tail for realism
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.16)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, 'rgba(15,23,42,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Woven fiberglass micro-grain texture (eliminates plastic flatness)
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.035)';
  for (let x = 0; x < w; x += 4) {
    ctx.fillRect(x, 0, 1, h);
  }

  // Twin retro competition accent bands angled near mid-deck
  ctx.save();
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.92;
  ctx.fillRect(0, 165, w, 34);
  ctx.globalAlpha = 0.78;
  ctx.fillRect(0, 212, w, 12);
  ctx.restore();

  // Subtle center deck pinstripe flanking the cedar wood stringer
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(w * 0.5 - 16, 20, 4, h - 40);
  ctx.fillRect(w * 0.5 + 12, 20, 4, h - 40);
  ctx.globalAlpha = 1;

  // Classic laminated cedar/balsa wood center stringer
  const strGrad = ctx.createLinearGradient(w * 0.5 - 6, 0, w * 0.5 + 6, 0);
  strGrad.addColorStop(0, '#5c381f');
  strGrad.addColorStop(0.35, '#9c6639');
  strGrad.addColorStop(0.65, '#7c4c26');
  strGrad.addColorStop(1, '#4a2b14');
  ctx.fillStyle = strGrad;
  ctx.fillRect(w * 0.5 - 5, 0, 10, h);

  // Subtle matte surf wax bump smudges in the standing sweet-spot
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d')!;
  // Glossy fiberglass deck baseline (dark = low roughness ~0.18)
  rctx.fillStyle = '#2e2e2e';
  rctx.fillRect(0, 0, w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, w, h);

  // Scatter circular surf-wax rubbing texture where surfer's feet grip
  let s = 1337;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 160; i++) {
    const cx = w * (0.24 + rnd() * 0.52);
    const cy = h * (0.24 + rnd() * 0.48);
    const rad = 6 + rnd() * 14;
    // Slight chalky white wax tint
    ctx.fillStyle = `rgba(248, 250, 252, ${0.06 + rnd() * 0.14})`;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    // High roughness patch (matte wax = ~0.78-0.92)
    const g = 185 + Math.floor(rnd() * 55);
    rctx.fillStyle = `rgba(${g},${g},${g},0.48)`;
    rctx.beginPath();
    rctx.arc(cx, cy, rad, 0, Math.PI * 2);
    rctx.fill();
    // Wax grit bumps
    const bv = 165 + Math.floor(rnd() * 75);
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.42)`;
    bctx.beginPath();
    bctx.arc(cx, cy, rad * 0.55, 0, Math.PI * 2);
    bctx.fill();
  }

  // Slight wood stringer grain roughness
  rctx.fillStyle = '#888888';
  rctx.fillRect(w * 0.5 - 5, 0, 10, h);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  return { map, roughnessMap, bumpMap };
}

function buildGripPadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#2d3544';
  ctx.lineWidth = 3;
  // Diamond grooved EVA traction grid
  for (let i = -128; i < 256; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createSurfboard3D(
  hullHex: string,
  accentHex: string,
  isSoftwareGl: boolean,
): {
  group: THREE.Group;
  wakeMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const deckTextures = buildSurfboardDeckTextures(hullHex, accentHex);
  const gripTex = buildGripPadTexture();

  const deckMat = new THREE.MeshPhysicalMaterial({
    map: deckTextures.map,
    roughnessMap: deckTextures.roughnessMap,
    bumpMap: deckTextures.bumpMap,
    bumpScale: 0.015,
    roughness: 1.0, // modulated by roughnessMap (glossy resin rails vs matte wax)
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.24,
  });

  const railMat = new THREE.MeshStandardMaterial({
    color: hullHex,
    roughness: 0.22,
    metalness: 0.06,
  });

  const padMat = new THREE.MeshStandardMaterial({
    map: gripTex,
    bumpMap: gripTex,
    bumpScale: 0.02,
    roughness: 0.94,
    metalness: 0.02,
  });

  const finMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.28,
    metalness: 0.14,
    clearcoat: 0.6,
  });

  const cordMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.1,
  });

  // 1. Sculpted shortboard/funboard outline with pointed nose & squash tail
  const outline = new THREE.Shape();
  outline.moveTo(0, 1.38); // nose tip (+Y in shape -> +Z forward after rotateX)
  outline.bezierCurveTo(0.24, 1.15, 0.42, 0.68, 0.44, 0.12);
  outline.bezierCurveTo(0.45, -0.35, 0.36, -0.82, 0.24, -1.12);
  outline.quadraticCurveTo(0.14, -1.24, 0.0, -1.22); // squash/round tail
  outline.quadraticCurveTo(-0.14, -1.24, -0.24, -1.12);
  outline.bezierCurveTo(-0.36, -0.82, -0.45, -0.35, -0.44, 0.12);
  outline.bezierCurveTo(-0.42, 0.68, -0.24, 1.15, 0, 1.38);

  const boardGeo = new THREE.ExtrudeGeometry(outline, {
    depth: 0.082,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.028,
    bevelSegments: 4,
    curveSegments: 22,
  });
  // Lay flat: Shape +Y -> World +Z (nose forward), extrusion depth -> +Y up
  boardGeo.rotateX(Math.PI / 2);

  // Normalize planar UVs over the board deck and bend longitudinal rocker curve
  const pos = boardGeo.attributes.position as THREE.BufferAttribute;
  const uv = boardGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const tNorm = z / 1.35; // -0.9 (tail) .. +1.0 (nose)
    // Authentic surfboard rocker: progressive upward nose lift + subtle tail kick
    const noseLift = tNorm > 0 ? Math.pow(tNorm, 2.2) * 0.22 : 0;
    const tailLift = tNorm < 0 ? Math.pow(-tNorm, 2.0) * 0.075 : 0;
    // Slight dome crown across the deck + smooth taper toward nose & tail tips
    const crown = Math.max(0, 1 - (x * x) / 0.24) * 0.018;
    const tipTaper = 1 - Math.min(0.6, Math.pow(Math.abs(tNorm), 3) * 0.55);
    pos.setY(i, y * tipTaper + noseLift + tailLift + crown + 0.09);

    uv.setXY(i, (x + 0.48) / 0.96, (z + 1.28) / 2.68);
  }
  boardGeo.computeVertexNormals();

  const boardMesh = new THREE.Mesh(boardGeo, [deckMat, railMat]);
  boardMesh.castShadow = !isSoftwareGl;
  boardMesh.receiveShadow = true;

  // 2. Grooved EVA Tail Traction Pad with raised kicktail wedge
  const padShape = new THREE.Shape();
  padShape.moveTo(0, -0.46);
  padShape.lineTo(0.24, -0.5);
  padShape.lineTo(0.21, -0.96);
  padShape.lineTo(0.11, -1.03);
  padShape.lineTo(-0.11, -1.03);
  padShape.lineTo(-0.21, -0.96);
  padShape.lineTo(-0.24, -0.5);
  padShape.closePath();

  const padGeo = new THREE.ExtrudeGeometry(padShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  padGeo.rotateX(Math.PI / 2);
  const pPos = padGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pPos.count; i++) {
    const z = pPos.getZ(i);
    const tNorm = z / 1.35;
    const tailLift = tNorm < 0 ? Math.pow(-tNorm, 2.0) * 0.075 : 0;
    // Slight raised tail kick at the very back edge
    const kick = z < -0.92 ? (-0.92 - z) * 0.36 : 0;
    pPos.setY(i, pPos.getY(i) + tailLift + kick + 0.142);
  }
  padGeo.computeVertexNormals();
  const tailPad = new THREE.Mesh(padGeo, padMat);
  tailPad.receiveShadow = true;

  // Center arch bar on traction pad
  const archBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.34, 4, 8), padMat);
  archBar.rotation.x = Math.PI / 2;
  archBar.position.set(0, 0.165, -0.72);

  // 3. Curved Tri-Fin Thruster Setup underneath the tail
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.quadraticCurveTo(0.06, -0.14, -0.11, -0.22);
  finShape.quadraticCurveTo(-0.18, -0.11, -0.16, 0);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  finGeo.rotateY(Math.PI / 2);

  const centerFin = new THREE.Mesh(finGeo, finMat);
  centerFin.position.set(-0.009, 0.055, -0.88);
  const leftFin = new THREE.Mesh(finGeo, finMat);
  leftFin.scale.set(0.86, 0.86, 0.88);
  leftFin.position.set(-0.21, 0.048, -0.68);
  leftFin.rotation.z = -0.14;
  leftFin.rotation.y = 0.06;
  const rightFin = new THREE.Mesh(finGeo, finMat);
  rightFin.scale.set(0.86, 0.86, 0.88);
  rightFin.position.set(0.19, 0.048, -0.68);
  rightFin.rotation.z = 0.14;
  rightFin.rotation.y = -0.06;

  // 4. Stainless steel leash plug & trailing coiled urethane leash cord
  const plug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.025, 10),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 }),
  );
  plug.position.set(0, 0.175, -1.07);

  const leashCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.178, -1.07),
    new THREE.Vector3(-0.09, 0.19, -1.0),
    new THREE.Vector3(-0.15, 0.185, -0.84),
    new THREE.Vector3(-0.08, 0.195, -0.68),
    new THREE.Vector3(0.0, 0.185, -0.58),
  ]);
  const leashCord = new THREE.Mesh(
    new THREE.TubeGeometry(leashCurve, 18, 0.011, 6, false),
    cordMat,
  );

  // 5. Realistic foamy carving wake sheet trailing behind
  const wakeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 2.65),
    new THREE.MeshBasicMaterial({
      color: 0xf0faff,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  wakeMesh.rotation.x = -Math.PI / 2;
  wakeMesh.position.set(0, 0.025, -2.0);

  group.add(boardMesh, tailPad, archBar, centerFin, leftFin, rightFin, plug, leashCord, wakeMesh);
  return { group, wakeMesh };
}

export function createSeaVesselMesh3D(
  vesselSlug: string,
  isSoftwareGl: boolean,
): { group: THREE.Group; wakeMesh: THREE.Mesh } {
  const def = getSeaVesselDef(vesselSlug);
  if (def.category === 'boat') {
    return createBoat3D(def.hullColor, def.accentColor, isSoftwareGl);
  }
  if (def.category === 'jetski') {
    return createJetSki3D(def.hullColor, def.accentColor, isSoftwareGl);
  }
  return createSurfboard3D(def.hullColor, def.accentColor, isSoftwareGl);
}

export function createShark3D(isSoftwareGl: boolean): {
  group: THREE.Group;
  tailPivot: THREE.Group;
  finWake: THREE.Mesh;
} {
  const group = new THREE.Group();

  const sharkSkinMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.12,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.55,
  });

  // Streamlined dark submerged body silhouette (slightly beneath surface so dorsal & tail slice waves)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.54, 14, 10), sharkSkinMat);
  torso.scale.set(0.74, 0.62, 2.45);
  torso.position.set(0, -0.32, 0);
  torso.castShadow = !isSoftwareGl;

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8), bellyMat);
  belly.scale.set(0.68, 0.42, 2.15);
  belly.position.set(0, -0.46, 0.05);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 10), sharkSkinMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.32, 1.48);

  // Iconic curved tall Dorsal Fin above the water surface!
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.quadraticCurveTo(0.18, 0.65, -0.25, 1.05);
  finShape.quadraticCurveTo(-0.32, 0.48, -0.62, 0);
  finShape.closePath();

  const dorsalGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    bevelSegments: 2,
  });
  dorsalGeo.center();
  // Rotate so fin edge faces +Z forward
  dorsalGeo.rotateY(Math.PI / 2);
  const dorsalFin = new THREE.Mesh(dorsalGeo, sharkSkinMat);
  dorsalFin.position.set(0, 0.34, 0.12);
  dorsalFin.castShadow = !isSoftwareGl;

  // Pectoral fins
  for (const side of [-1, 1]) {
    const pec = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.82, 4), sharkSkinMat);
    pec.rotation.z = side * 1.18;
    pec.rotation.y = side * 0.35;
    pec.scale.set(0.45, 1, 0.72);
    pec.position.set(side * 0.56, -0.42, 0.25);
    group.add(pec);
  }

  // Animated sweeping Tail Pivot + Crescent Caudal Fin
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.26, -1.15);

  const peduncle = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.92, 8), sharkSkinMat);
  peduncle.rotation.x = -Math.PI / 2;
  peduncle.position.set(0, 0, -0.42);

  const tailTop = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.98, 4), sharkSkinMat);
  tailTop.position.set(0, 0.38, -0.92);
  tailTop.rotation.x = -0.48;
  tailTop.scale.set(0.32, 1, 0.72);

  const tailBot = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 4), sharkSkinMat);
  tailBot.position.set(0, -0.24, -0.84);
  tailBot.rotation.x = 0.58;
  tailBot.scale.set(0.32, 1, 0.65);

  tailPivot.add(peduncle, tailTop, tailBot);

  // Foamy white splash ring around base of dorsal fin
  const finWake = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.68, 20),
    new THREE.MeshBasicMaterial({
      color: 0xf0fbff,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  finWake.rotation.x = -Math.PI / 2;
  finWake.scale.set(0.75, 1.85, 1);
  finWake.position.set(0, 0.04, -0.25);

  group.add(torso, belly, snout, dorsalFin, tailPivot, finWake);
  return { group, tailPivot, finWake };
}

export interface WestOceanBiomeBundle {
  group: THREE.Group;
  hitProxies: THREE.Mesh[];
  colliders: BiomeColliderCircle[];
  animate: (elapsed: number) => void;
  updateShark: (px: number, py: number, yaw: number, elapsed: number, chasing: boolean) => void;
}

export function createWestBeachAndOceanBiome(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): WestOceanBiomeBundle {
  const group = new THREE.Group();
  const hitProxies: THREE.Mesh[] = [];
  const colliders: BiomeColliderCircle[] = [];
  const rand = seededRand(84721);

  // 1. REALISTIC SHADER OCEAN SURFACE WITH WAVES, FOAM & CYCLIC TIDE (bounded neatly between East & West beaches)
  const seaMinX = -920;
  const seaMaxX = -140;
  const seaMinY = WORLD_MIN_Y - 520;
  const seaMaxY = WORLD_MAX_Y + 520;
  const seaSpanX = (seaMaxX - seaMinX) * WORLD_SCALE;
  const seaSpanZ = (seaMaxY - seaMinY) * WORLD_SCALE;
  const seaCenterX = ((seaMinX + seaMaxX) * 0.5) * WORLD_SCALE;
  const seaCenterZ = ((seaMinY + seaMaxY) * 0.5) * WORLD_SCALE;

  const oceanGeo = new THREE.PlaneGeometry(seaSpanX, seaSpanZ, 96, 180);
  oceanGeo.rotateX(-Math.PI / 2);

  const seaPos = oceanGeo.attributes.position as THREE.BufferAttribute;
  const shoreDists = new Float32Array(seaPos.count);
  for (let i = 0; i < seaPos.count; i++) {
    const wx = seaPos.getX(i) + seaCenterX;
    const wz = seaPos.getZ(i) + seaCenterZ;
    seaPos.setX(i, wx);
    seaPos.setZ(i, wz);
    const px = wx / WORLD_SCALE;
    const py = wz / WORLD_SCALE;
    // > 0 means inland above dry shoreline on either East or West coast, < 0 means deeper offshore
    shoreDists[i] = Math.max(px - getOceanShoreX(py), getWestOceanShoreX(py) - px);
  }
  oceanGeo.setAttribute('aShoreDist', new THREE.BufferAttribute(shoreDists, 1));

  const oceanUniforms = {
    uTime: { value: 0 },
  };

  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.06,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.98,
    bumpMap: textures.waterBump,
    bumpScale: 0.09,
    transparent: true,
    opacity: isSoftwareGl ? 0.92 : 0.9,
  });

  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aShoreDist;
        uniform float uTime;
        varying float vShoreDist;
        varying float vWaveCrest;
        varying vec3 vOceanWorldPos;
        `,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        float shoreFadeN = clamp((-aShoreDist - 2.0) / 36.0, 0.08, 1.0);
        float dHx = (
          cos(position.x * 0.17 + uTime * 1.45) * 0.17 * 0.21
          - sin(position.z * 0.13 - uTime * 1.15 + position.x * 0.06) * 0.06 * 0.14
          + cos((position.x + position.z) * 0.29 + uTime * 2.1) * 0.29 * 0.065
          + cos(position.x * 0.58 - position.z * 0.42 + uTime * 2.9) * 0.045
        ) * shoreFadeN;
        float dHz = (
          -sin(position.z * 0.13 - uTime * 1.15 + position.x * 0.06) * 0.13 * 0.14
          + cos((position.x + position.z) * 0.29 + uTime * 2.1) * 0.29 * 0.065
          - sin(position.x * 0.58 - position.z * 0.42 + uTime * 2.9) * 0.04
        ) * shoreFadeN;
        objectNormal = normalize(vec3(-dHx, 1.0, -dHz));
        `,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float tide = sin(uTime * 0.24) * 0.16;
        float shoreFade = clamp((-aShoreDist - 2.0) / 36.0, 0.08, 1.0);
        float waveDisp = (
          sin(position.x * 0.17 + uTime * 1.45) * 0.21
          + cos(position.z * 0.13 - uTime * 1.15 + position.x * 0.06) * 0.14
          + sin((position.x + position.z) * 0.29 + uTime * 2.1) * 0.065
        ) * shoreFade;
        transformed.y += tide + waveDisp;
        vShoreDist = aShoreDist;
        vWaveCrest = waveDisp;
        vOceanWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying float vShoreDist;
        varying float vWaveCrest;
        varying vec3 vOceanWorldPos;
        `,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float tideAdj = sin(uTime * 0.24) * 14.0;
        float dSea = -(vShoreDist - tideAdj);
        float crystalMask = smoothstep(0.0, 28.0, dSea);
        float shallowMask = smoothstep(14.0, 76.0, dSea);
        float deepMask = smoothstep(55.0, 235.0, dSea);

        // Multi-directional fine capillary water ripples
        vec2 wp = vOceanWorldPos.xz;
        float r1 = sin(wp.x * 0.65 + wp.y * 0.22 + uTime * 2.1);
        float r2 = sin(wp.x * 0.28 - wp.y * 0.72 + uTime * 1.7);
        float r3 = sin((wp.x + wp.y) * 1.15 - uTime * 2.8);
        float r4 = cos((wp.x * 0.9 - wp.y * 1.1) + uTime * 3.1);
        float ripple = (r1 + r2 + r3 * 0.65 + r4 * 0.5) * 0.25;

        // Luminous Mediterranean water depth palette
        vec3 colCrystal = vec3(0.24, 0.78, 0.80);
        vec3 colTurquoise = vec3(0.08, 0.58, 0.72);
        vec3 colAzure = vec3(0.04, 0.34, 0.58);
        vec3 colDeep = vec3(0.02, 0.16, 0.36);

        vec3 waterCol = mix(colCrystal, colTurquoise, crystalMask);
        waterCol = mix(waterCol, colAzure, shallowMask);
        waterCol = mix(waterCol, colDeep, deepMask);

        // Golden-cyan animated solar caustics dancing over shallow sandbed
        float cA = sin(wp.x * 0.92 + wp.y * 0.74 + uTime * 1.9);
        float cB = cos(wp.x * 0.81 - wp.y * 1.05 - uTime * 1.5);
        float caustics = pow(max(0.0, cA * cB), 2.5);
        float causticZone = smoothstep(68.0, 4.0, dSea) * smoothstep(-3.0, 4.0, dSea);
        waterCol += vec3(0.32, 0.44, 0.40) * caustics * causticZone * 0.65;

        // Crisp sky Fresnel reflection + sunlit wave sparkle glitter
        vec3 rippleN = normalize(vec3(
          (r1 * 0.22 + r3 * 0.14 + r4 * 0.12),
          1.0,
          (r2 * 0.22 - r3 * 0.12 + r4 * 0.14)
        ));
        vec3 viewDir = normalize(cameraPosition - vOceanWorldPos);
        float fresnel = pow(1.0 - max(dot(rippleN, viewDir), 0.0), 3.6);
        vec3 skyRefl = mix(vec3(0.58, 0.79, 0.94), vec3(0.88, 0.95, 1.0), fresnel * 0.65);
        waterCol = mix(waterCol, skyRefl, clamp(fresnel * 0.62, 0.0, 0.68));

        vec3 sunDir = normalize(vec3(0.55, 0.72, 0.42));
        vec3 halfV = normalize(sunDir + viewDir);
        float glintSharp = pow(max(dot(rippleN, halfV), 0.0), 96.0);
        float glintBroad = pow(max(dot(rippleN, halfV), 0.0), 18.0);
        waterCol += vec3(1.0, 0.96, 0.86) * (glintSharp * 0.95 + glintBroad * 0.16);

        // Organic lacy breaking surf foam (broken up by multi-freq wave noise, zero flat stripes!)
        float lacyNoise = 0.5 + 0.3 * sin(wp.y * 0.45 + wp.x * 0.28 + uTime * 1.1)
                        + 0.2 * cos(wp.y * 1.35 - wp.x * 0.92 - uTime * 1.8);
        float surfWave = sin(dSea * 0.28 - uTime * 2.2 + vWaveCrest * 4.2 + ripple * 1.6);
        float surfBand = smoothstep(0.42, 0.88, surfWave + (lacyNoise - 0.5) * 0.55)
                       * smoothstep(48.0, 2.0, dSea) * smoothstep(-5.0, 1.5, dSea);
        float edgeWash = smoothstep(8.5, -1.0, dSea) * smoothstep(-8.5, 0.2, dSea)
                       * smoothstep(0.18, 0.65, lacyNoise + 0.25);
        float crestFoam = smoothstep(0.22, 0.38, vWaveCrest + ripple * 0.09)
                        * smoothstep(18.0, 88.0, dSea) * 0.58;

        // Clear aquamarine viewing corridor directly above the illuminated A-375 Undersea Tunnel (z = 77.6)
        float tunnelDistZ = abs(vOceanWorldPos.z - 77.6);
        float tunnelWindow = smoothstep(5.4, 2.2, tunnelDistZ) * smoothstep(-2.0, 12.0, dSea);
        waterCol = mix(waterCol, vec3(0.14, 0.72, 0.86), tunnelWindow * 0.34);

        vec3 colFoam = vec3(0.95, 0.98, 1.0);
        float totalFoam = clamp((surfBand * 0.88 + edgeWash * 0.92 + crestFoam) * (1.0 - tunnelWindow * 0.55), 0.0, 1.0);
        diffuseColor.rgb = mix(waterCol, colFoam, totalFoam);

        // Translucent crystal shallows revealing golden seabed & glowing submerged tunnel beneath waves
        float edgeAlpha = smoothstep(-7.5, 3.5, dSea);
        float depthAlpha = mix(0.36, 0.92, smoothstep(0.0, 52.0, dSea));
        depthAlpha = mix(depthAlpha, 0.38, tunnelWindow * 0.85);
        diffuseColor.a *= clamp(edgeAlpha * (depthAlpha + totalFoam * (1.0 - depthAlpha)), 0.0, 1.0);
        `,
      );
  };

  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.receiveShadow = true;
  oceanMesh.renderOrder = 3;
  group.add(oceanMesh);

  // 2. COASTAL DUNE GRASS TUFTS (Both East Alcalá & Playa Oeste shorelines!)
  const grassBladeGeo = new THREE.ConeGeometry(0.14, 0.75, 4);
  grassBladeGeo.translate(0, 0.36, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x8d9e4f,
    roughness: 0.9,
  });
  const duneMaxCount = 360;
  const duneInst = new THREE.InstancedMesh(grassBladeGeo, grassMat, duneMaxCount);
  duneInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cGrass = new THREE.Color();
  let duneCount = 0;
  for (let i = 0; i < 920 && duneCount < duneMaxCount; i++) {
    const py = WORLD_MIN_Y + 90 + rand() * (WORLD_MAX_Y - WORLD_MIN_Y - 180);
    const onWestBeach = i % 3 === 0;
    const px = onWestBeach
      ? getWestOceanShoreX(py) - 130 - rand() * 135
      : getOceanShoreX(py) + 145 + rand() * 145;
    if (Math.hypot(px - HIGHWAY_SPOT.x, py - HIGHWAY_SPOT.y) < 130) continue;
    if (Math.hypot(px - OCEAN_PIER_LAND.x, py - OCEAN_PIER_LAND.y) < 42) continue;
    if (Math.abs(py - UNDERSEA_TUNNEL.y) < 76 && px > -1290 && px < 140) continue;
    const gy = getTerrainHeight(px, py);
    if (gy < 0.16) continue;
    dummy.position.set(to3DX(px), gy - 0.04, to3DZ(py));
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    const s = 0.75 + rand() * 0.85;
    dummy.scale.set(s, s * (0.85 + rand() * 0.5), s);
    dummy.updateMatrix();
    duneInst.setMatrixAt(duneCount, dummy.matrix);
    cGrass.setHex(0x88994c).offsetHSL((rand() - 0.5) * 0.05, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.08);
    duneInst.setColorAt(duneCount, cGrass);
    duneCount++;
  }
  duneInst.count = duneCount;
  duneInst.instanceMatrix.needsUpdate = true;
  if (duneInst.instanceColor) duneInst.instanceColor.needsUpdate = true;
  duneInst.computeBoundingSphere();
  group.add(duneInst);

  // 3. COASTAL SHORELINE ROCKS (Stratified Limestone Geology on East & West Shores)
  const coastalRt = getRealismTextures(textures.townStone.anisotropy || 8);
  const coastalRockGeo = getStratifiedRockGeometry(0, 'flat');
  const coastalRockMat = new THREE.MeshStandardMaterial({
    color: 0xa69d8e,
    map: coastalRt.rockAlbedo,
    bumpMap: coastalRt.rockBump,
    roughnessMap: coastalRt.rockRough,
    bumpScale: 0.24,
    roughness: 0.92,
  });
  const rockInst = new THREE.InstancedMesh(coastalRockGeo, coastalRockMat, 96);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = true;
  let rCount = 0;
  for (let i = 0; i < 240 && rCount < 96; i++) {
    const py = WORLD_MIN_Y + 110 + rand() * (WORLD_MAX_Y - WORLD_MIN_Y - 220);
    const onWestBeach = i % 3 === 0;
    const px = onWestBeach
      ? getWestOceanShoreX(py) + (rand() - 0.5) * 58
      : getOceanShoreX(py) + (rand() - 0.5) * 65;
    if (Math.hypot(px - OCEAN_PIER_LAND.x, py - OCEAN_PIER_LAND.y) < 55) continue;
    if (Math.hypot(px - HIGHWAY_SPOT.x, py - HIGHWAY_SPOT.y) < 120) continue;
    if (Math.abs(py - UNDERSEA_TUNNEL.y) < 86 && px > -1260 && px < 140) continue;
    const gy = getTerrainHeight(px, py);
    dummy.position.set(to3DX(px), gy + 0.08, to3DZ(py));
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    const sx = 0.8 + rand() * 1.4;
    const sy = 0.55 + rand() * 0.75;
    const sz = 0.8 + rand() * 1.3;
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rCount++, dummy.matrix);
    colliders.push({
      cx: px,
      cy: py,
      r: Math.max(5.5, Math.round((0.52 * Math.max(sx, sz)) / WORLD_SCALE)),
    });
  }
  rockInst.count = rCount;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 4. BEACH UMBRELLAS, LOUNGERS & TOWELS + LIFEGUARD TOWER
  const poleWoodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });
  const loungerWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const beachClusters: { y: number; color: number; towel: number; west?: boolean }[] = [
    { y: 390, color: 0xdc2626, towel: 0xfbbf24 },
    { y: 635, color: 0x0284c7, towel: 0xf43f5e },
    { y: 745, color: 0xd97706, towel: 0x10b981 },
    { y: 1210, color: 0x16a34a, towel: 0x38bdf8 },
    // New Playa Oeste shoreline loungers & umbrellas
    { y: 520, color: 0x06b6d4, towel: 0xfef08a, west: true },
    { y: 760, color: 0xf43f5e, towel: 0x38bdf8, west: true },
    { y: 1185, color: 0x8b5cf6, towel: 0xfde047, west: true },
    { y: 1410, color: 0x10b981, towel: 0xfb923c, west: true },
  ];
  for (let bIdx = 0; bIdx < beachClusters.length; bIdx++) {
    const bc = beachClusters[bIdx];
    const bx = bc.west
      ? getWestOceanShoreX(bc.y) - (bIdx % 2 === 0 ? 78 : 114)
      : getOceanShoreX(bc.y) + (bIdx % 2 === 0 ? 78 : 118);
    const gy = getTerrainHeight(bx, bc.y);
    const cg = new THREE.Group();
    cg.position.set(to3DX(bx), gy, to3DZ(bc.y));
    if (bc.west) cg.rotation.y = Math.PI;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.35, 8), poleWoodMat);
    pole.position.y = 1.15;
    pole.rotation.z = 0.08;
    pole.castShadow = !isSoftwareGl;

    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 0.55, 8),
      new THREE.MeshStandardMaterial({ color: bc.color, roughness: 0.8, side: THREE.DoubleSide }),
    );
    canopy.position.set(-0.08, 2.22, 0);
    canopy.rotation.z = 0.08;
    canopy.castShadow = !isSoftwareGl;

    for (const tz of [-0.88, 0.88]) {
      const lounger = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.22, 0.68), loungerWhiteMat);
      lounger.position.set(0.35, 0.2, tz);
      lounger.castShadow = !isSoftwareGl;
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.66), loungerWhiteMat);
      backrest.position.set(0.95, 0.42, tz);
      backrest.rotation.z = -0.58;
      const towel = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.04, 0.54),
        new THREE.MeshStandardMaterial({ color: bc.towel, roughness: 0.92 }),
      );
      towel.position.set(0.15, 0.33, tz);
      cg.add(lounger, backrest, towel);
    }

    cg.add(pole, canopy);
    group.add(cg);
  }

  // Lifeguard Tower south of Muelle de Alta Mar
  {
    const lgY = 660;
    const lgX = getOceanShoreX(lgY) + 135;
    const lgG = new THREE.Group();
    lgG.position.set(to3DX(lgX), getTerrainHeight(lgX, lgY), to3DZ(lgY));
    const cabinWood = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
    const blueRoof = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.55 });
    for (const [lx, lz] of [
      [-0.85, -0.85],
      [0.85, -0.85],
      [-0.85, 0.85],
      [0.85, 0.85],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.5, 0.16), poleWoodMat);
      leg.position.set(lx, 1.22, lz);
      leg.castShadow = !isSoftwareGl;
      lgG.add(leg);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 2.3), poleWoodMat);
    deck.position.y = 2.4;
    deck.castShadow = !isSoftwareGl;
    const hut = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.5, 1.85), cabinWood);
    hut.position.y = 3.22;
    hut.castShadow = !isSoftwareGl;
    // Overhanging gable coastal lifeguard roof (no pyramid cone!)
    const roofG = new THREE.Group();
    roofG.position.y = 4.02;
    const slopeGeo = new THREE.BoxGeometry(2.45, 0.1, 1.38);
    const slopeL = new THREE.Mesh(slopeGeo, blueRoof);
    slopeL.position.set(0, 0.34, -0.58);
    slopeL.rotation.x = 0.52;
    slopeL.castShadow = !isSoftwareGl;
    const slopeR = new THREE.Mesh(slopeGeo, blueRoof);
    slopeR.position.set(0, 0.34, 0.58);
    slopeR.rotation.x = -0.52;
    slopeR.castShadow = !isSoftwareGl;
    const ridgeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), poleWoodMat);
    ridgeBar.rotation.z = Math.PI / 2;
    ridgeBar.position.y = 0.7;
    roofG.add(slopeL, slopeR, ridgeBar);
    const roof = roofG;
    const buoyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.08, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
    );
    buoyRing.position.set(-0.96, 3.05, 0);
    buoyRing.rotation.y = Math.PI / 2;
    lgG.add(deck, hut, roof, buoyRing);
    group.add(lgG);
  }

  // Maritime red/amber buoys marking the western side of the navigable strait & tunnel line
  const buoyMeshes: { mesh: THREE.Group; baseX: number; baseZ: number; phase: number }[] = [];
  const buoyMatRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.2 });
  const buoyMatBeacon = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
  });
  for (let idx = 0; idx < 6; idx++) {
    const py = -420 + idx * 450;
    const px = getWestOceanShoreX(py) + 88;
    const bg = new THREE.Group();
    const floatHull = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.65, 12), buoyMatRed);
    const tower = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 6), buoyMatRed);
    tower.position.y = 0.88;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), buoyMatBeacon);
    beacon.position.y = 1.54;
    bg.add(floatHull, tower, beacon);
    const wx = to3DX(px);
    const wz = to3DZ(py);
    bg.position.set(wx, getOceanWaveHeight(wx, wz, 0), wz);
    group.add(bg);
    buoyMeshes.push({ mesh: bg, baseX: wx, baseZ: wz, phase: idx * 1.1 });
  }

  // 5. MUELLE DE ALTA MAR (Long Walkable Sea Pier + "PRÓXIMAMENTE" Noticeboard)
  const pierGroup = new THREE.Group();
  const pierLandX3 = to3DX(OCEAN_PIER_LAND.x + 12);
  const pierTipX3 = to3DX(OCEAN_PIER_TIP.x - 8);
  const pierLen3 = Math.abs(pierLandX3 - pierTipX3);
  const pierMidX3 = (pierLandX3 + pierTipX3) * 0.5;
  const pierZ3 = to3DZ(OCEAN_PIER_LAND.y);
  const pierW3 = OCEAN_PIER_HALF_WIDTH * 2 * WORLD_SCALE;

  const timberDarkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.9 });
  const plankDeckMat = new THREE.MeshStandardMaterial({ color: 0x9c7448, roughness: 0.85 });
  const ironBollardMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.45 });

  // Pier main timber deck resting safely above waves/tide
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(pierLen3, 0.24, pierW3), plankDeckMat);
  pierDeck.position.set(pierMidX3, 0.58, pierZ3);
  pierDeck.castShadow = !isSoftwareGl;
  pierDeck.receiveShadow = true;
  pierGroup.add(pierDeck);

  // Subtle plank seams & side stringers + timber pilings into seabed
  for (let i = 0; i < 8; i++) {
    const px3 = pierLandX3 - 0.6 - (i / 7) * (pierLen3 - 1.2);
    for (const side of [-1, 1]) {
      const zPiling = pierZ3 + side * (pierW3 * 0.46);
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 4.1, 10), timberDarkMat);
      piling.position.set(px3, -0.78, zPiling);
      piling.castShadow = !isSoftwareGl;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 10), ironBollardMat);
      cap.position.set(px3, 1.26, zPiling);
      pierGroup.add(piling, cap);
    }
  }

  // Timber safety railing along pier sides + lanterns
  for (const side of [-1, 1]) {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(pierLen3 - 0.4, 0.08, 0.1), timberDarkMat);
    topRail.position.set(pierMidX3, 1.16, pierZ3 + side * (pierW3 * 0.46));
    pierGroup.add(topRail);
  }

  // Fiberglass Surfboards racked beside the pier sign (visual teaser!)
  for (const [idx, sCol] of [0x06b6d4, 0xf97316, 0x84cc16].entries()) {
    const board = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 1.35, 6, 10),
      new THREE.MeshPhysicalMaterial({ color: sCol, roughness: 0.2, clearcoat: 0.85 }),
    );
    board.scale.set(0.24, 1, 1);
    board.position.set(pierTipX3 + 2.4 + idx * 0.48, 1.4, pierZ3 - pierW3 * 0.36);
    board.rotation.z = -0.18;
    board.rotation.x = 0.22;
    board.castShadow = !isSoftwareGl;
    pierGroup.add(board);
  }

  // Large crisp Sea Pier Signboard ("ABIERTO · PUERTO 3D")
  const seaSignTex = makeBoardSignTexture({
    badge: 'ABIERTO · PUERTO 3D',
    badgeBg: '#0EA5E9',
    badgeText: '#FFFFFF',
    title: 'Muelle de Alta Mar',
    lines: ['Barcos, motos de agua y surf 3D', 'Regatas sobre olas y mar abierto'],
    bg: '#0C2D48',
    border: '#38BDF8',
  });
  const signPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.75, 8), timberDarkMat);
  signPostL.position.set(pierTipX3 + 1.8, 1.95, pierZ3 + pierW3 * 0.42);
  const signBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(3.75, 1.88),
    new THREE.MeshBasicMaterial({ map: seaSignTex, side: THREE.DoubleSide }),
  );
  signBoard.position.set(pierTipX3 + 1.8, 3.0, pierZ3 + pierW3 * 0.42);
  signBoard.rotation.y = Math.PI * 0.22;
  pierGroup.add(signPostL, signBoard);

  const seaLandmark = LANDMARKS.find((l) => l.id === 'muelle-alta-mar');
  if (seaLandmark) {
    const seaLabel = createLabelSprite(seaLandmark.name, {
      bg: 'rgba(12, 74, 110, 0.94)',
      border: '#38BDF8',
      color: '#FFFFFF',
      scale: 0.025,
    });
    seaLabel.position.set(pierTipX3 + 2.4, 4.95, pierZ3);
    pierGroup.add(seaLabel);

    const seaHit = new THREE.Mesh(
      new THREE.BoxGeometry(pierLen3 + 2.5, 4.5, pierW3 + 2.4),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    seaHit.position.set(pierMidX3, 2.2, pierZ3);
    seaHit.layers.set(1);
    seaHit.userData = { kind: 'landmark', landmark: seaLandmark };
    pierGroup.add(seaHit);
    hitProxies.push(seaHit);
  }
  group.add(pierGroup);

  // 5b. PLAYA DEL SUR & CLUB SURF (Chiringuito, Surfboard Rack, Palms & Boardwalk)
  {
    const sbGroup = new THREE.Group();
    const sbX = SOUTH_BEACH_CLUB_SPOT.x;
    const sbY = SOUTH_BEACH_CLUB_SPOT.y;
    const sbBaseY = getTerrainHeight(sbX, sbY);
    sbGroup.position.set(to3DX(sbX), sbBaseY, to3DZ(sbY));

    // Timber deck platform + boardwalk ramp stretching west toward the surf
    const clubDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 4.8), plankDeckMat);
    clubDeck.position.set(0.55, 0.14, 0);
    clubDeck.castShadow = !isSoftwareGl;
    clubDeck.receiveShadow = true;

    const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 1.55), plankDeckMat);
    boardwalk.position.set(-2.9, 0.04, 0);
    boardwalk.rotation.z = 0.05;
    boardwalk.receiveShadow = true;

    // Surf Club wooden kiosk walls + turquoise roof + striped surf awning
    const shackWallMat = new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.8 });
    const surfRoofMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55 });
    const awningAmberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 });
    const shackBody = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.15, 3.15), shackWallMat);
    shackBody.position.set(0.95, 1.25, 0);
    shackBody.castShadow = !isSoftwareGl;
    shackBody.receiveShadow = true;

    const shackCounter = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.88, 2.65), timberDarkMat);
    shackCounter.position.set(-0.38, 0.64, 0);
    shackCounter.castShadow = !isSoftwareGl;

    // Pitched coastal surf shack gable roof with timber ridge
    const shackRoof = new THREE.Group();
    shackRoof.position.set(0.95, 2.38, 0);
    const srGeo = new THREE.BoxGeometry(3.05, 0.12, 1.95);
    const srL = new THREE.Mesh(srGeo, surfRoofMat);
    srL.position.set(0, 0.42, -0.86);
    srL.rotation.x = 0.48;
    srL.castShadow = !isSoftwareGl;
    const srR = new THREE.Mesh(srGeo, surfRoofMat);
    srR.position.set(0, 0.42, 0.86);
    srR.rotation.x = -0.48;
    srR.castShadow = !isSoftwareGl;
    const srRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.12, 8), timberDarkMat);
    srRidge.rotation.z = Math.PI / 2;
    srRidge.position.y = 0.86;
    shackRoof.add(srL, srR, srRidge);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.1, 2.95), awningAmberMat);
    awning.position.set(-0.68, 2.08, 0);
    awning.rotation.z = 0.34;
    awning.castShadow = !isSoftwareGl;

    // Surfboard display rack outside club
    const rackPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 8), timberDarkMat);
    rackPostL.position.set(-0.4, 0.85, 2.05);
    const rackPostR = rackPostL.clone();
    rackPostR.position.z = 2.95;
    sbGroup.add(rackPostL, rackPostR);

    for (const [bIdx, bCol] of [0x06b6d4, 0xf97316, 0x22c55e, 0xfacc15].entries()) {
      const rackBoard = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.2, 1.25, 5, 10),
        new THREE.MeshPhysicalMaterial({ color: bCol, roughness: 0.18, clearcoat: 0.88 }),
      );
      rackBoard.scale.set(0.22, 1, 1);
      rackBoard.position.set(-0.4, 0.92, 2.15 + bIdx * 0.24);
      rackBoard.rotation.z = -0.22;
      rackBoard.castShadow = !isSoftwareGl;
      sbGroup.add(rackBoard);
    }

    // Coastal tropical palms beside Playa del Sur club
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.9 });
    const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72, side: THREE.DoubleSide });
    for (const [px, pz, hScale] of [
      [1.8, -2.55, 1.0],
      [1.5, 2.85, 0.9],
    ]) {
      const palmG = new THREE.Group();
      palmG.position.set(px, 0.1, pz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 3.6 * hScale, 8), trunkMat);
      trunk.position.y = 1.8 * hScale;
      trunk.rotation.z = 0.08;
      trunk.castShadow = !isSoftwareGl;
      palmG.add(trunk);
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.85 * hScale, 5), palmLeafMat);
        frond.position.set(-0.15, 3.55 * hScale, 0);
        const ang = (f / 6) * Math.PI * 2;
        frond.rotation.order = 'YXZ';
        frond.rotation.y = ang;
        frond.rotation.x = 1.12;
        palmG.add(frond);
      }
      sbGroup.add(palmG);
    }

    const beachSignTex = makeBoardSignTexture({
      badge: 'ABIERTO · SURF 3D',
      badgeBg: '#0EA5E9',
      badgeText: '#FFFFFF',
      title: 'Playa del Sur',
      lines: ['Club de Surf, motos y barcos 3D', 'Lánzate al mar y salta las olas'],
      bg: '#0C2D48',
      border: '#38BDF8',
    });
    const bSignPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.4, 8), timberDarkMat);
    bSignPost.position.set(-1.35, 1.25, -2.05);
    const bSignBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.6),
      new THREE.MeshBasicMaterial({ map: beachSignTex, side: THREE.DoubleSide }),
    );
    bSignBoard.position.set(-1.35, 2.25, -2.05);
    bSignBoard.rotation.y = Math.PI * 0.28;
    sbGroup.add(clubDeck, boardwalk, shackBody, shackCounter, shackRoof, awning, bSignPost, bSignBoard);

    const southBeachLandmark = LANDMARKS.find((l) => l.id === 'playa-sur');
    if (southBeachLandmark) {
      const sbLabel = createLabelSprite(southBeachLandmark.name, {
        bg: 'rgba(12, 74, 110, 0.94)',
        border: '#38BDF8',
        color: '#FFFFFF',
        scale: 0.025,
      });
      sbLabel.position.set(0.6, 4.75, 0);
      sbGroup.add(sbLabel);

      const sbHit = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 4.4, 6.2),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      sbHit.position.set(0.4, 2.1, 0);
      sbHit.layers.set(1);
      sbHit.userData = { kind: 'landmark', landmark: southBeachLandmark };
      sbGroup.add(sbHit);
      hitProxies.push(sbHit);
    }

    group.add(sbGroup);
    colliders.push({ cx: sbX + 12, cy: sbY, r: 19 });
  }

  // 6. BOATS ("BARCOS") & JET SKIS ("MOTOS DE AGUA")
  const mooredBoat = createBoat3D('#F8FAFC', '#0369A1', isSoftwareGl);
  mooredBoat.wakeMesh.visible = false;
  group.add(mooredBoat.group);

  const cruisingBoat = createBoat3D('#FEFCE8', '#B91C1C', isSoftwareGl);
  group.add(cruisingBoat.group);

  const parkedSki = createJetSki3D('#0EA5E9', '#FDE047', isSoftwareGl);
  parkedSki.wakeMesh.visible = false;
  group.add(parkedSki.group);

  const cruisingSkiA = createJetSki3D('#EF4444', '#F8FAFC', isSoftwareGl);
  group.add(cruisingSkiA.group);

  const cruisingSkiB = createJetSki3D('#84CC16', '#18181B', isSoftwareGl);
  group.add(cruisingSkiB.group);

  // 7. PURSUING SHARK GROUP (Controlled by AlcalaMapEngine AI)
  const shark = createShark3D(isSoftwareGl);
  group.add(shark.group);

  const animate = (elapsed: number) => {
    oceanUniforms.uTime.value = elapsed;

    // Gentle wave bobbing on boundary buoys
    for (let i = 0; i < buoyMeshes.length; i++) {
      const b = buoyMeshes[i];
      b.mesh.position.y = getOceanWaveHeight(b.baseX, b.baseZ, elapsed) - 0.05;
      b.mesh.rotation.z = Math.sin(elapsed * 1.6 + b.phase) * 0.14;
      b.mesh.rotation.x = Math.cos(elapsed * 1.3 + b.phase) * 0.11;
    }

    // Moored Fishing Boat beside Pier Tip (north side)
    const mbX = to3DX(OCEAN_PIER_TIP.x + 28);
    const mbZ = to3DZ(OCEAN_PIER_TIP.y - 34);
    const mbY = getOceanWaveHeight(mbX, mbZ, elapsed);
    mooredBoat.group.position.set(mbX, mbY - 0.14, mbZ);
    mooredBoat.group.rotation.y = Math.PI * 0.48 + Math.sin(elapsed * 0.7) * 0.04;
    mooredBoat.group.rotation.z = Math.sin(elapsed * 1.5) * 0.045;
    mooredBoat.group.rotation.x = Math.cos(elapsed * 1.2) * 0.035;

    // Cruising Fishing Yacht patrolling offshore bay
    const angBoat = elapsed * 0.14;
    const cbPx = -585 + Math.cos(angBoat) * 135;
    const cbPy = 420 + Math.sin(angBoat) * 390;
    const dCbX = -Math.sin(angBoat) * 135;
    const dCbY = Math.cos(angBoat) * 390;
    const cbX = to3DX(cbPx);
    const cbZ = to3DZ(cbPy);
    cruisingBoat.group.position.set(cbX, getOceanWaveHeight(cbX, cbZ, elapsed) - 0.12, cbZ);
    cruisingBoat.group.rotation.y = Math.atan2(dCbX, dCbY);
    cruisingBoat.group.rotation.x = -0.05 + Math.sin(elapsed * 2.1) * 0.03;
    cruisingBoat.group.rotation.z = Math.cos(elapsed * 1.7) * 0.045;

    // Parked Jet Ski bobbing near shallow surf south of Pier
    const psX = to3DX(OCEAN_PIER_LAND.x - 52);
    const psZ = to3DZ(OCEAN_PIER_LAND.y + 52);
    parkedSki.group.position.set(psX, getOceanWaveHeight(psX, psZ, elapsed) - 0.08, psZ);
    parkedSki.group.rotation.y = -Math.PI * 0.65;
    parkedSki.group.rotation.z = Math.sin(elapsed * 1.9) * 0.07;

    // Jet Ski A carving lively loops offshore North-West
    const jAngA = elapsed * 0.42;
    const jAx = -445 + Math.cos(jAngA) * 90;
    const jAy = 140 + Math.sin(jAngA * 2) * 145;
    const jAdx = -Math.sin(jAngA) * 90;
    const jAdy = Math.cos(jAngA * 2) * 290;
    const jAx3 = to3DX(jAx);
    const jAz3 = to3DZ(jAy);
    cruisingSkiA.group.position.set(jAx3, getOceanWaveHeight(jAx3, jAz3, elapsed) - 0.06, jAz3);
    cruisingSkiA.group.rotation.y = Math.atan2(jAdx, jAdy);
    cruisingSkiA.group.rotation.z = Math.sin(jAngA * 2) * 0.24;
    cruisingSkiA.group.rotation.x = -0.08;

    // Jet Ski B carving loops offshore South-West
    const jAngB = elapsed * 0.36 + 1.8;
    const jBx = -505 + Math.sin(jAngB) * 105;
    const jBy = 960 + Math.cos(jAngB) * 210;
    const jBdx = Math.cos(jAngB) * 105;
    const jBdy = -Math.sin(jAngB) * 210;
    const jBx3 = to3DX(jBx);
    const jBz3 = to3DZ(jBy);
    cruisingSkiB.group.position.set(jBx3, getOceanWaveHeight(jBx3, jBz3, elapsed) - 0.06, jBz3);
    cruisingSkiB.group.rotation.y = Math.atan2(jBdx, jBdy);
    cruisingSkiB.group.rotation.z = -0.18;
    cruisingSkiB.group.rotation.x = -0.07;
  };

  const updateShark = (px: number, py: number, yaw: number, elapsed: number, chasing: boolean) => {
    const wx = to3DX(px);
    const wz = to3DZ(py);
    const waveY = getOceanWaveHeight(wx, wz, elapsed);
    shark.group.position.set(wx, waveY + (chasing ? 0.04 : -0.03), wz);
    shark.group.rotation.y = yaw;
    shark.group.rotation.z = Math.sin(elapsed * (chasing ? 6.5 : 2.6)) * (chasing ? 0.08 : 0.035);
    shark.tailPivot.rotation.y = Math.sin(elapsed * (chasing ? 11.5 : 4.2)) * (chasing ? 0.38 : 0.22);
    const wakeMat = shark.finWake.material as THREE.MeshBasicMaterial;
    wakeMat.opacity = chasing ? 0.58 + Math.sin(elapsed * 8) * 0.14 : 0.28;
  };

  return { group, hitProxies, colliders, animate, updateShark };
}

export interface NorthMountainsBiomeBundle {
  group: THREE.Group;
  hitProxies: THREE.Mesh[];
  colliders: BiomeColliderCircle[];
}

export function createNorthMountainsAndMineBiome(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): NorthMountainsBiomeBundle {
  const group = new THREE.Group();
  const hitProxies: THREE.Mesh[] = [];
  const colliders: BiomeColliderCircle[] = [];
  const rand = seededRand(39217);

  // 1. Winding Sierra Dirt / Gravel Ascent Trails connecting North town to Mina de la Sierra & mountain cabins
  group.add(
    createRoadRibbon(
      [
        [430, 150],
        [445, -10],
        [475, -185],
        [505, -345],
        [MINE_SPOT.x, MINE_SPOT.y + 52],
      ],
      24,
      '#9B8A72',
      0.08,
    ),
  );
  group.add(
    createRoadRibbon(
      [
        [890, 130],
        [820, -25],
        [670, -170],
        [485, -245],
      ],
      18,
      '#A19077',
      0.075,
    ),
  );
  // Mountain cabin gravel footpath spurs
  group.add(
    createRoadRibbon(
      [
        [465, -135],
        [355, -210],
        [255, -255],
      ],
      14,
      '#9E8D76',
      0.075,
    ),
  );
  group.add(
    createRoadRibbon(
      [
        [670, -170],
        [675, -275],
        [665, -335],
      ],
      14,
      '#9E8D76',
      0.075,
    ),
  );
  group.add(
    createRoadRibbon(
      [
        [820, -25],
        [1055, -110],
        [1265, -175],
      ],
      15,
      '#9E8D76',
      0.075,
    ),
  );

  // 2. Stratified Mountain Boulders & Crags (InstancedMesh)
  const mountainRt = getRealismTextures(textures.townStone.anisotropy || 8);
  const cragGeo = getStratifiedRockGeometry(1, 'crag');
  const cragMat = new THREE.MeshStandardMaterial({
    color: 0x9c9487,
    map: mountainRt.rockAlbedo,
    bumpMap: mountainRt.rockBump,
    roughnessMap: mountainRt.rockRough,
    bumpScale: 0.3,
    roughness: 0.93,
  });
  const maxCrags = 185;
  const cragInst = new THREE.InstancedMesh(cragGeo, cragMat, maxCrags);
  cragInst.castShadow = !isSoftwareGl;
  cragInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let cCount = 0;

  for (let i = 0; i < 420 && cCount < maxCrags; i++) {
    const px = 40 + rand() * (2050 - 110);
    const py = -760 + 55 + rand() * 780; // -705 .. +75 (original Sierra Norte bounds)
    if (px < getOceanShoreX(py) + 235) continue;
    // Keep mountain pass trail, cabin clearings & mine forecourt wide clear
    const passCenter = 445 + Math.max(0, 80 - py) * 0.13;
    if (py >= MINE_SPOT.y - 25 && Math.abs(px - passCenter) < 64) continue;
    if (Math.hypot(px - MINE_SPOT.x, py - (MINE_SPOT.y + 42)) < 98) continue;
    if (Math.hypot(px - 890, py - 125) < 95 || Math.hypot(px - 430, py - 150) < 110) continue;
    if (isNearPurchasableCabin(px, py, 88)) continue;

    const gy = getTerrainHeight(px, py);
    if (gy < 1.25) continue;

    dummy.position.set(to3DX(px), gy + 0.12, to3DZ(py));
    dummy.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI * 2, (rand() - 0.5) * 0.5);
    const sx = 0.75 + rand() * 1.95;
    const sy = 0.55 + rand() * 1.75;
    const sz = 0.75 + rand() * 1.85;
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    cragInst.setMatrixAt(cCount, dummy.matrix);

    tmpColor.setHex(rand() > 0.45 ? 0x867e72 : 0x676b70).offsetHSL(0, 0, (rand() - 0.5) * 0.1);
    cragInst.setColorAt(cCount, tmpColor);
    colliders.push({
      cx: px,
      cy: py,
      r: Math.max(7, Math.round((0.82 * Math.max(sx, sz)) / WORLD_SCALE)),
    });
    cCount++;
  }
  cragInst.count = cCount;
  cragInst.instanceMatrix.needsUpdate = true;
  if (cragInst.instanceColor) cragInst.instanceColor.needsUpdate = true;
  cragInst.computeBoundingSphere();
  group.add(cragInst);

  // 3. Mountain Scrub & Wild Juniper Bushes (InstancedMesh)
  const bushGeo = new THREE.IcosahedronGeometry(0.62, 1);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x4b6438, roughness: 0.9 });
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, 75);
  bushInst.castShadow = !isSoftwareGl;
  bushInst.receiveShadow = true;
  let bCount = 0;
  for (let i = 0; i < 200 && bCount < 75; i++) {
    const px = 60 + rand() * (2050 - 140);
    const py = -760 + 80 + rand() * 720;
    if (px < getOceanShoreX(py) + 235) continue;
    if (Math.hypot(px - MINE_SPOT.x, py - (MINE_SPOT.y + 42)) < 95) continue;
    if (isNearPurchasableCabin(px, py, 82)) continue;
    const passCenter = 445 + Math.max(0, 80 - py) * 0.13;
    if (py >= MINE_SPOT.y && Math.abs(px - passCenter) < 58) continue;
    const gy = getTerrainHeight(px, py);
    dummy.position.set(to3DX(px), gy + 0.25, to3DZ(py));
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(0.9 + rand() * 0.9, 0.6 + rand() * 0.6, 0.9 + rand() * 0.9);
    dummy.updateMatrix();
    bushInst.setMatrixAt(bCount, dummy.matrix);
    tmpColor.setHex(0x4b6438).offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.09);
    bushInst.setColorAt(bCount, tmpColor);
    bCount++;
  }
  bushInst.count = bCount;
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  group.add(bushInst);

  // 4. MINA DE LA SIERRA — Detailed Cliffside Portal, Tracks, Gem Cart & "PRÓXIMAMENTE" Sign
  const mineGroup = new THREE.Group();
  const mineBaseY = getTerrainHeight(MINE_SPOT.x, MINE_SPOT.y + 45);
  mineGroup.position.set(to3DX(MINE_SPOT.x), mineBaseY, to3DZ(MINE_SPOT.y));

  const rockFaceMat = new THREE.MeshStandardMaterial({
    color: 0x777168,
    map: mountainRt.rockAlbedo,
    bumpMap: mountainRt.rockBump,
    roughnessMap: mountainRt.rockRough,
    bumpScale: 0.32,
    roughness: 0.95,
  });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x5d3d23, roughness: 0.88 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.78, roughness: 0.34 });

  // Sculpted rugged stratified cliff massif behind the portal
  const cliffCore = new THREE.Mesh(getStratifiedRockGeometry(0, 'cliff'), rockFaceMat);
  cliffCore.scale.set(4.8, 3.8, 3.2);
  cliffCore.position.set(0, 2.0, -2.6);
  cliffCore.castShadow = !isSoftwareGl;
  cliffCore.receiveShadow = true;

  const cliffLeft = new THREE.Mesh(getStratifiedRockGeometry(1, 'cliff'), rockFaceMat);
  cliffLeft.scale.set(2.5, 2.4, 2.1);
  cliffLeft.position.set(-4.1, 1.25, -1.35);
  cliffLeft.rotation.y = 0.45;
  cliffLeft.castShadow = !isSoftwareGl;
  cliffLeft.receiveShadow = true;

  const cliffRight = new THREE.Mesh(getStratifiedRockGeometry(2, 'cliff'), rockFaceMat);
  cliffRight.scale.set(2.65, 2.5, 2.2);
  cliffRight.position.set(4.15, 1.35, -1.4);
  cliffRight.rotation.y = -0.35;
  cliffRight.castShadow = !isSoftwareGl;
  cliffRight.receiveShadow = true;

  // Dark deep tunnel mouth + timber shoring frame
  const tunnelDark = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 2.85, 1.8),
    new THREE.MeshBasicMaterial({ color: 0x090807 }),
  );
  tunnelDark.position.set(0, 1.38, -0.8);

  for (const px of [-1.52, 1.52]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.05, 0.36), timberMat);
    post.position.set(px, 1.48, 0.14);
    post.castShadow = !isSoftwareGl;
    mineGroup.add(post);

    const outerPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.95, 0.32), timberMat);
    outerPost.position.set(px * 0.98, 1.44, 0.96);
    outerPost.castShadow = !isSoftwareGl;
    mineGroup.add(outerPost);
  }
  const lintelFront = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.36, 0.42), timberMat);
  lintelFront.position.set(0, 2.98, 0.96);
  lintelFront.castShadow = !isSoftwareGl;
  const lintelBack = lintelFront.clone();
  lintelBack.position.z = 0.14;
  mineGroup.add(cliffCore, cliffLeft, cliffRight, tunnelDark, lintelFront, lintelBack);

  // Steel minecart rails & wooden sleepers extending onto forecourt
  for (let i = 0; i < 8; i++) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.2), timberMat);
    sleeper.position.set(0, 0.05, -0.2 + i * 0.68);
    mineGroup.add(sleeper);
  }
  for (const rx of [-0.48, 0.48]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 5.4), ironMat);
    rail.position.set(rx, 0.11, 2.15);
    mineGroup.add(rail);
  }

  // Loaded Gem & Gold Ore Minecart on the tracks
  const cartGroup = new THREE.Group();
  cartGroup.position.set(0, 0.14, 2.55);
  const cartTub = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 1.58), ironMat);
  cartTub.position.y = 0.56;
  cartTub.castShadow = !isSoftwareGl;
  cartGroup.add(cartTub);
  for (const wx of [-0.52, 0.52]) {
    for (const wz of [-0.52, 0.52]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10), ironMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.18, wz);
      cartGroup.add(wheel);
    }
  }

  // Precious Sparkling Crystals & Gold Ore inside the cart + embedded in rock walls
  const gemConfigs: { x: number; y: number; z: number; color: number; emissive: number; s: number }[] = [
    { x: -0.24, y: 1.0, z: 0.28, color: 0x10b981, emissive: 0x059669, s: 0.26 },
    { x: 0.24, y: 1.02, z: -0.18, color: 0xf43f5e, emissive: 0xe11d48, s: 0.24 },
    { x: 0.02, y: 1.08, z: 0.04, color: 0xfbbf24, emissive: 0xd97706, s: 0.28 },
    { x: -0.18, y: 0.98, z: -0.35, color: 0xa855f7, emissive: 0x7e22ce, s: 0.22 },
    { x: 0.22, y: 0.96, z: 0.34, color: 0x38bdf8, emissive: 0x0284c7, s: 0.22 },
  ];
  for (const g of gemConfigs) {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(g.s, 0),
      new THREE.MeshStandardMaterial({
        color: g.color,
        emissive: g.emissive,
        emissiveIntensity: 0.85,
        metalness: 0.4,
        roughness: 0.16,
      }),
    );
    gem.position.set(g.x, g.y, g.z);
    gem.rotation.set(0.4, g.x * 3, 0.2);
    cartGroup.add(gem);
  }
  mineGroup.add(cartGroup);

  // Embedded glowing ore veins on flanking rock walls + warm brass mine lanterns
  const goldVeinMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.75,
    metalness: 0.85,
    roughness: 0.22,
  });
  for (const [gx, gy, gz] of [
    [-2.5, 1.4, -0.35],
    [-2.2, 2.1, -0.5],
    [2.55, 1.55, -0.35],
    [2.15, 2.35, -0.65],
  ]) {
    const vein = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldVeinMat);
    vein.position.set(gx, gy, gz);
    mineGroup.add(vein);
  }

  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.0,
  });
  for (const lx of [-1.52, 1.52]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.34, 8), lanternGlowMat);
    lamp.position.set(lx, 2.45, 1.18);
    mineGroup.add(lamp);
  }

  // Framing Wooden Signboard ("ABIERTA · 3D · MINA DE LA SIERRA")
  const mineSignTex = makeBoardSignTexture({
    badge: 'ABIERTA · 3D',
    badgeBg: '#10B981',
    badgeText: '#052E16',
    title: 'Mina de la Sierra',
    lines: ['Cueva compartida en 1ª persona', 'Pica oro, diamantes y amatistas'],
    bg: '#1E293B',
    border: '#34D399',
  });
  const mPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.55, 8), timberMat);
  mPostL.position.set(-4.35, 1.275, 4.35);
  const mSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.75),
    new THREE.MeshBasicMaterial({ map: mineSignTex, side: THREE.DoubleSide }),
  );
  mSign.position.set(-4.35, 2.38, 4.42);
  mSign.rotation.y = 0.22;
  mineGroup.add(mPostL, mSign);

  const mineLandmark = LANDMARKS.find((l) => l.id === 'mina-sierra');
  if (mineLandmark) {
    const mLabel = createLabelSprite(mineLandmark.name, {
      bg: 'rgba(120, 53, 15, 0.94)',
      border: '#FBBF24',
      color: '#FFFFFF',
      scale: 0.025,
    });
    mLabel.position.set(0, 8.35, 1.5);
    mineGroup.add(mLabel);

    const mineHit = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 5.4, 7.6),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    mineHit.position.set(0, 2.4, 0.8);
    mineHit.layers.set(1);
    mineHit.userData = { kind: 'landmark', landmark: mineLandmark };
    mineGroup.add(mineHit);
    hitProxies.push(mineHit);
  }

  group.add(mineGroup);
  colliders.push(
    { cx: MINE_SPOT.x - 51, cy: MINE_SPOT.y - 16, r: 22 },
    { cx: MINE_SPOT.x + 51, cy: MINE_SPOT.y - 16, r: 22 },
  );
  return { group, hitProxies, colliders };
}

export interface SouthPineForestBiomeBundle {
  group: THREE.Group;
  hitProxies: THREE.Mesh[];
  colliders: BiomeColliderCircle[];
}

export function createSouthDeepPineForestBiome(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): SouthPineForestBiomeBundle {
  const group = new THREE.Group();
  const hitProxies: THREE.Mesh[] = [];
  const colliders: BiomeColliderCircle[] = [];
  const rand = seededRand(61543);

  // 1. Winding Woodland Dirt Trails Southward into Gran Pinar del Sur & cabin footpath spurs
  group.add(
    createRoadRibbon(
      [
        [665, 1410],
        [645, 1580],
        [680, 1740],
        [685, 1890],
        [650, 2060],
        [670, 2145],
      ],
      18,
      '#7B6448',
      0.075,
    ),
  );
  group.add(
    createRoadRibbon(
      [
        [680, 1740],
        [520, 1795],
        [350, 1875],
        [240, 1985],
      ],
      14,
      '#745D42',
      0.07,
    ),
  );
  // Trail spur linking south trail directly past relocated Coto de Caza clearing
  group.add(
    createRoadRibbon(
      [
        [655, 1595],
        [545, 1565],
        [435, 1545],
        [435, 1345],
      ],
      15,
      '#7B6448',
      0.075,
    ),
  );
  // Woodland cabin footpath spurs
  group.add(
    createRoadRibbon(
      [
        [520, 1795],
        [405, 1790],
        [310, 1790],
      ],
      12,
      '#765F43',
      0.07,
    ),
  );
  group.add(
    createRoadRibbon(
      [
        [645, 1580],
        [845, 1605],
        [1025, 1655],
      ],
      13,
      '#765F43',
      0.07,
    ),
  );
  group.add(
    createRoadRibbon(
      [
        [650, 2060],
        [580, 2075],
        [520, 2080],
      ],
      13,
      '#765F43',
      0.07,
    ),
  );

  // 2. Rustic Wooden Creek Footbridge at creek crossing (~680, 1815)
  const bridgeGroup = new THREE.Group();
  const creekCenterY = 1815 + Math.sin(680 * 0.006) * 32;
  const brX = to3DX(680);
  const brZ = to3DZ(creekCenterY);
  const brY = getTerrainHeight(680, creekCenterY) + 0.34;
  bridgeGroup.position.set(brX, brY, brZ);
  const brWood = new THREE.MeshStandardMaterial({ color: 0x6f4d30, roughness: 0.88 });
  const brDeck = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 4.4), brWood);
  brDeck.castShadow = !isSoftwareGl;
  brDeck.receiveShadow = true;
  bridgeGroup.add(brDeck);
  for (const sx of [-1.05, 1.05]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 4.4), brWood);
    rail.position.set(sx, 0.72, 0);
    bridgeGroup.add(rail);
    for (const sz of [-1.95, 0, 1.95]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.14), brWood);
      post.position.set(sx, 0.36, sz);
      bridgeGroup.add(post);
    }
  }
  group.add(bridgeGroup);

  // 3. Organic Andalusian Stone Pines (Merged branched trunks + asymmetrical parasol foliage clouds)
  // Built cleanly from non-indexed geometries so zero plastic cones appear anywhere in the forest.
  const prepPart = (geo: THREE.BufferGeometry): THREE.BufferGeometry =>
    geo.index ? geo.toNonIndexed() : geo;

  const trunkParts: THREE.BufferGeometry[] = [];
  const mainStem = prepPart(new THREE.CylinderGeometry(0.13, 0.27, 3.35, 8));
  mainStem.translate(0, 1.68, 0);
  trunkParts.push(mainStem);

  for (const [ang, tilt, len] of [
    [0.35, 0.56, 1.35],
    [2.45, 0.62, 1.25],
    [4.45, 0.52, 1.3],
  ] as const) {
    const bough = prepPart(new THREE.CylinderGeometry(0.06, 0.11, len, 6));
    bough.translate(0, len * 0.5, 0);
    bough.rotateZ(tilt);
    bough.rotateY(ang);
    bough.translate(0, 2.72, 0);
    trunkParts.push(bough);
  }
  const trunkGeo = mergeGeometries(trunkParts, false);
  trunkParts.forEach((g) => g.dispose());

  const forestRt = getRealismTextures(textures.townStone.anisotropy || 8);

  const makePineCard = (w: number, h: number, tx: number, ty: number, tz: number, rx: number, ry: number, rz: number) => {
    const p = prepPart(new THREE.PlaneGeometry(w, h));
    p.rotateX(rx);
    p.rotateY(ry);
    p.rotateZ(rz);
    p.translate(tx, ty, tz);
    return p;
  };

  const lowCards: THREE.BufferGeometry[] = [
    makePineCard(3.1, 2.0, 0.45, 3.25, 0.25, 0.42, 0.3, 0.1),
    makePineCard(2.9, 1.9, -0.55, 3.18, 0.22, -0.35, 1.65, -0.12),
    makePineCard(3.0, 1.95, 0.08, 3.22, -0.52, 0.4, 2.9, 0.08),
    makePineCard(3.4, 2.8, 0, 3.35, 0, Math.PI * 0.46, 0.2, 0.05),
    makePineCard(2.8, 2.5, 0.15, 3.28, 0.1, -Math.PI * 0.44, 1.25, -0.06),
  ];
  const crownLowGeo = mergeGeometries(lowCards, false);
  lowCards.forEach((g) => g.dispose());

  const topCards: THREE.BufferGeometry[] = [
    makePineCard(2.9, 1.85, 0.04, 3.88, 0.06, 0.28, 0.15, 0),
    makePineCard(2.6, 1.75, 0.38, 3.78, -0.22, -0.32, 1.45, 0.1),
    makePineCard(2.6, 1.75, -0.35, 3.76, 0.26, 0.3, 2.55, -0.1),
    makePineCard(3.1, 2.7, 0, 3.92, 0, Math.PI * 0.48, 0.75, 0),
  ];
  const crownTopGeo = mergeGeometries(topCards, false);
  topCards.forEach((g) => g.dispose());

  const maxPines = 145;
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: forestRt.corkBarkAlbedo,
    bumpMap: forestRt.barkBump,
    bumpScale: 0.26,
    roughness: 0.95,
  });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, maxPines);
  trunkInst.castShadow = !isSoftwareGl;
  trunkInst.receiveShadow = true;

  const pineLeafLowMat = new THREE.MeshStandardMaterial({
    color: 0xd0e2c8,
    map: forestRt.pineCard,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const pineLeafTopMat = new THREE.MeshStandardMaterial({
    color: 0xe6f2de,
    map: forestRt.pineCard,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.84,
  });
  const crownLowInst = new THREE.InstancedMesh(crownLowGeo, pineLeafLowMat, maxPines);
  const crownTopInst = new THREE.InstancedMesh(crownTopGeo, pineLeafTopMat, maxPines);
  crownLowInst.castShadow = !isSoftwareGl;
  crownTopInst.castShadow = !isSoftwareGl;
  crownLowInst.receiveShadow = true;
  crownTopInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cPine = new THREE.Color();
  let pCount = 0;

  for (let i = 0; i < 520 && pCount < maxPines; i++) {
    const px = 40 + rand() * (2050 - 130);
    const py = 1390 + rand() * (2240 - 1475); // 1390 .. 2155 (original Pinar Profundo bounds)
    if (px < getOceanShoreX(py) + 310) continue;
    // Keep Coto de Caza clearing, cabin clearings & footpath spurs completely clear
    if (Math.hypot(px - HUNTING_FOREST_CENTER.x, py - HUNTING_FOREST_CENTER.y) < 215) continue;
    if (Math.hypot(px - HUNTING_CABIN_SPOT.x, py - HUNTING_CABIN_SPOT.y) < 120) continue;
    if (py < 1645 && px < 595) continue;
    if (isNearPurchasableCabin(px, py, 94)) continue;
    if (px >= 640 && px <= 1035 && Math.abs(py - (1580 + (px - 645) * 0.14)) < 26) continue;
    if (Math.hypot(px - SOUTH_PINE_SPOT.x, py - SOUTH_PINE_SPOT.y) < 84) continue;
    // Keep main trail clear
    const trailX = 668 + Math.sin(py * 0.004) * 32;
    if (Math.abs(px - trailX) < 38) continue;
    if (Math.hypot(px - 680, py - creekCenterY) < 45) continue;

    const gy = getTerrainHeight(px, py);
    const hScale = 0.88 + rand() * 0.68;
    const wScale = 0.88 + rand() * 0.48;
    dummy.position.set(to3DX(px), gy - 0.05, to3DZ(py));
    dummy.rotation.set((rand() - 0.5) * 0.07, rand() * Math.PI * 2, (rand() - 0.5) * 0.07);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(pCount, dummy.matrix);
    crownLowInst.setMatrixAt(pCount, dummy.matrix);
    crownTopInst.setMatrixAt(pCount, dummy.matrix);

    cPine.setHex(0x2d592c).offsetHSL((rand() - 0.5) * 0.05, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.08);
    crownLowInst.setColorAt(pCount, cPine);
    cPine.offsetHSL(0, 0, 0.04);
    crownTopInst.setColorAt(pCount, cPine);
    colliders.push({
      cx: px,
      cy: py,
      r: Math.max(5, Math.round((0.46 * wScale) / WORLD_SCALE)),
    });
    pCount++;
  }
  trunkInst.count = pCount;
  crownLowInst.count = pCount;
  crownTopInst.count = pCount;
  trunkInst.instanceMatrix.needsUpdate = true;
  crownLowInst.instanceMatrix.needsUpdate = true;
  crownTopInst.instanceMatrix.needsUpdate = true;
  if (crownLowInst.instanceColor) crownLowInst.instanceColor.needsUpdate = true;
  if (crownTopInst.instanceColor) crownTopInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownLowInst.computeBoundingSphere();
  crownTopInst.computeBoundingSphere();
  group.add(trunkInst, crownLowInst, crownTopInst);

  // 4. Mossy Woodland Boulders & Ferns (Stratified Rocks + Alpha-Cutout Fern Tufts)
  const fRockGeo = getStratifiedRockGeometry(3, 'boulder');
  const fRockMat = new THREE.MeshStandardMaterial({
    color: 0x8a8f7a,
    map: forestRt.rockAlbedo,
    bumpMap: forestRt.rockBump,
    roughnessMap: forestRt.rockRough,
    bumpScale: 0.24,
    roughness: 0.94,
  });
  const fRockInst = new THREE.InstancedMesh(fRockGeo, fRockMat, 95);
  fRockInst.receiveShadow = true;
  let frCount = 0;
  for (let i = 0; i < 240 && frCount < 95; i++) {
    const px = 60 + rand() * (2050 - 150);
    const py = 1390 + rand() * (2240 - 1470);
    if (px < getOceanShoreX(py) + 275) continue;
    if (Math.hypot(px - HUNTING_FOREST_CENTER.x, py - HUNTING_FOREST_CENTER.y) < 180) continue;
    if (isNearPurchasableCabin(px, py, 92)) continue;
    const trailX = 668 + Math.sin(py * 0.004) * 32;
    if (Math.abs(px - trailX) < 34) continue;
    if (Math.hypot(px - 680, py - creekCenterY) < 42) continue;
    const gy = getTerrainHeight(px, py);
    dummy.position.set(to3DX(px), gy + 0.04, to3DZ(py));
    dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
    const rx = 0.52 + rand() * 0.72;
    const ry = 0.45 + rand() * 0.45;
    const rz = 0.52 + rand() * 0.72;
    dummy.scale.set(rx, ry, rz);
    dummy.updateMatrix();
    fRockInst.setMatrixAt(frCount++, dummy.matrix);
    colliders.push({
      cx: px,
      cy: py,
      r: Math.max(5.5, Math.round((0.68 * Math.max(rx, rz)) / WORLD_SCALE)),
    });
  }
  fRockInst.count = frCount;
  fRockInst.instanceMatrix.needsUpdate = true;
  fRockInst.computeBoundingSphere();
  group.add(fRockInst);

  const fp1 = prepPart(new THREE.PlaneGeometry(0.95, 0.72));
  fp1.translate(0, 0.32, 0);
  const fp2 = fp1.clone();
  fp2.rotateY(Math.PI * 0.5);
  const fernGeo = mergeGeometries([fp1, fp2], false);
  fp1.dispose();
  fp2.dispose();
  const fernMat = new THREE.MeshStandardMaterial({
    color: 0xa4c97e,
    map: forestRt.grassTuftCard,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.9,
  });
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, 105);
  let fnCount = 0;
  for (let i = 0; i < 240 && fnCount < 105; i++) {
    const px = 60 + rand() * (2050 - 150);
    const py = 1390 + rand() * (2240 - 1470);
    if (px < getOceanShoreX(py) + 275) continue;
    if (Math.hypot(px - HUNTING_FOREST_CENTER.x, py - HUNTING_FOREST_CENTER.y) < 150) continue;
    if (isNearPurchasableCabin(px, py, 76)) continue;
    const gy = getTerrainHeight(px, py);
    dummy.position.set(to3DX(px), gy, to3DZ(py));
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const s = 0.75 + rand() * 0.75;
    dummy.scale.set(s, s * 0.75, s);
    dummy.updateMatrix();
    fernInst.setMatrixAt(fnCount++, dummy.matrix);
  }
  fernInst.count = fnCount;
  fernInst.instanceMatrix.needsUpdate = true;
  fernInst.computeBoundingSphere();
  group.add(fernInst);

  // 5. Epic Subterranean Dragon / Crocodile Maw Temple Entrance (Gran Pinar del Sur)
  const signG = new THREE.Group();
  signG.position.set(
    to3DX(SOUTH_PINE_SPOT.x),
    getTerrainHeight(SOUTH_PINE_SPOT.x, SOUTH_PINE_SPOT.y),
    to3DZ(SOUTH_PINE_SPOT.y),
  );

  const mawRockMat = new THREE.MeshStandardMaterial({
    color: 0x3b3834,
    map: textures.stone,
    roughness: 0.94,
    metalness: 0.06,
  });
  const mawDarkRockMat = new THREE.MeshStandardMaterial({
    color: 0x22201e,
    map: textures.stone,
    roughness: 0.96,
    metalness: 0.08,
  });
  const mawScaleMat = new THREE.MeshStandardMaterial({
    color: 0x28362a,
    map: textures.stone,
    roughness: 0.82,
    metalness: 0.14,
  });
  const mawMossMat = new THREE.MeshStandardMaterial({
    color: 0x3e6229,
    roughness: 0.92,
  });
  const fangMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc5,
    roughness: 0.38,
    metalness: 0.06,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0x161413,
    roughness: 0.45,
    metalness: 0.25,
  });
  const voidAbyssMat = new THREE.MeshBasicMaterial({ color: 0x050608 });
  const dragonEyeMat = new THREE.MeshBasicMaterial({ color: 0xff8a1f });
  const altarEmberMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const templeJadeGlowMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.72,
  });
  const ironBrazierMat = new THREE.MeshStandardMaterial({
    color: 0x292524,
    roughness: 0.55,
    metalness: 0.75,
  });

  // Back & Side Cavern Mountain Mound wrapping around the dragon skull
  const moundSpecs: [number, number, number, number, number, number][] = [
    [0, 2.2, -2.2, 4.4, 2.6, 2.9],
    [-2.7, 1.4, -1.2, 2.2, 1.8, 2.6],
    [2.7, 1.4, -1.2, 2.2, 1.8, 2.6],
    [-3.6, 0.8, 0.3, 1.6, 1.2, 2.0],
    [3.6, 0.8, 0.3, 1.6, 1.2, 2.0],
    [0, 3.6, -2.4, 3.1, 1.5, 2.3],
  ];
  const mawRockRealMat = new THREE.MeshStandardMaterial({
    color: 0x4f4b44,
    map: forestRt.rockAlbedo,
    bumpMap: forestRt.rockBump,
    roughnessMap: forestRt.rockRough,
    bumpScale: 0.3,
    roughness: 0.94,
    metalness: 0.05,
  });
  for (let mIdx = 0; mIdx < moundSpecs.length; mIdx++) {
    const [mx, my, mz, sx, sy, sz] = moundSpecs[mIdx];
    const boulder = new THREE.Mesh(
      getStratifiedRockGeometry(mIdx % 4, 'cliff'),
      mawRockRealMat,
    );
    boulder.position.set(mx, my, mz);
    boulder.scale.set(sx * 0.85, sy * 0.95, sz * 0.85);
    boulder.rotation.set(mx * 0.08, mz * 0.16, sy * 0.04);
    boulder.castShadow = !isSoftwareGl;
    boulder.receiveShadow = true;
    signG.add(boulder);
  }

  // Moss patches creeping over the giant cavern mound
  const mossSpecs: [number, number, number, number][] = [
    [-2.2, 3.0, -1.4, 1.2],
    [2.4, 2.8, -1.5, 1.15],
    [-0.9, 4.3, -1.2, 1.35],
    [1.1, 4.1, -1.6, 1.1],
    [-3.4, 1.8, 0.4, 0.95],
    [3.3, 1.9, 0.2, 1.0],
  ];
  for (let mi = 0; mi < mossSpecs.length; mi++) {
    const [lx, ly, lz, sc] = mossSpecs[mi];
    const moss = new THREE.Mesh(getStratifiedRockGeometry(mi % 3, 'flat'), mawMossMat);
    moss.scale.set(sc * 1.2, sc * 0.45, sc * 1.1);
    moss.position.set(lx, ly, lz);
    signG.add(moss);
  }

  // Pitch-black Subterranean Tunnel Throat & Descending Steps
  const throatFrame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.3, 3.2), mawDarkRockMat);
  throatFrame.position.set(0, 1.65, -1.1);
  signG.add(throatFrame);

  const abyssVoid = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 1.2), voidAbyssMat);
  abyssVoid.position.set(0, 1.35, -0.35);
  signG.add(abyssVoid);

  // Subtle emerald-amber subterranean idol glow inside the deep throat
  const innerGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.5), templeJadeGlowMat);
  innerGlow.position.set(0, 0.95, 0.28);
  signG.add(innerGlow);

  for (let st = 0; st < 5; st++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.6 - st * 0.14, 0.24, 0.65), mawRockMat);
    step.position.set(0, 0.32 - st * 0.14, 2.25 - st * 0.56);
    step.receiveShadow = true;
    signG.add(step);
  }

  // Lower Jaw Forecourt Curb (Jagged Stone Jawline + Lower Fangs)
  for (const side of [-1, 1]) {
    const lowJawSide = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.58, 3.6), mawScaleMat);
    lowJawSide.position.set(side * 2.05, 0.28, 1.25);
    lowJawSide.rotation.y = side * -0.18;
    lowJawSide.castShadow = !isSoftwareGl;
    signG.add(lowJawSide);

    for (let f = 0; f < 4; f++) {
      const fHeight = f === 0 ? 0.85 : 0.58 + (f % 2) * 0.14;
      const lFang = new THREE.Mesh(new THREE.ConeGeometry(0.14, fHeight, 6), fangMat);
      lFang.position.set(side * (1.72 + f * 0.14), 0.52 + fHeight * 0.42, 2.65 - f * 0.72);
      lFang.rotation.z = side * 0.16;
      lFang.rotation.x = 0.14;
      signG.add(lFang);
    }
  }

  // Colossal Upper Dragon / Crocodile Snout & Armored Skull Arch
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.45, 3.4), mawScaleMat);
  cranium.position.set(0, 3.85, -0.35);
  cranium.castShadow = !isSoftwareGl;
  signG.add(cranium);

  const snoutBridge = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.92, 2.6), mawScaleMat);
  snoutBridge.position.set(0, 3.35, 1.45);
  snoutBridge.rotation.x = 0.16;
  snoutBridge.castShadow = !isSoftwareGl;
  signG.add(snoutBridge);

  const snoutTip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.78, 1.25), mawDarkRockMat);
  snoutTip.position.set(0, 3.05, 2.55);
  snoutTip.rotation.x = 0.22;
  snoutTip.castShadow = !isSoftwareGl;
  signG.add(snoutTip);

  // Dorsal Ridge Spikes & Sweeping Obsidian Horns
  for (let r = 0; r < 5; r++) {
    const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.78, 5), hornMat);
    ridge.position.set(0, 4.75 - r * 0.26, -1.5 + r * 0.85);
    ridge.rotation.x = -0.35;
    signG.add(ridge);
  }
  for (const side of [-1, 1]) {
    // Giant main swept horns + secondary brow horns
    const mainHorn = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.15, 7), hornMat);
    mainHorn.position.set(side * 2.25, 4.95, -0.95);
    mainHorn.rotation.z = side * -0.42;
    mainHorn.rotation.x = -0.58;
    mainHorn.castShadow = !isSoftwareGl;

    const midHorn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.35, 6), hornMat);
    midHorn.position.set(side * 2.45, 4.25, 0.15);
    midHorn.rotation.z = side * -0.52;
    midHorn.rotation.x = -0.42;

    // Armored Brow Shield + Blazing Molten Dragon Eye + Glowing Nostril Vent
    const brow = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 1.25), mawDarkRockMat);
    brow.position.set(side * 1.65, 4.02, 1.12);
    brow.rotation.z = side * -0.25;

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), dragonEyeMat);
    eye.scale.set(0.85, 0.75, 1.3);
    eye.position.set(side * 1.68, 3.72, 1.48);

    const nostrilMound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), mawScaleMat);
    nostrilMound.position.set(side * 0.95, 3.45, 2.68);
    const nostrilGlow = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), altarEmberMat);
    nostrilGlow.position.set(side * 0.98, 3.42, 2.95);

    signG.add(mainHorn, midHorn, brow, eye, nostrilMound, nostrilGlow);

    // 5 Razor Upper Fangs curving down along the upper jaw
    for (let uf = 0; uf < 5; uf++) {
      const fLen = uf === 0 ? 1.18 : 0.72 + ((uf + 1) % 2) * 0.22;
      const uFang = new THREE.Mesh(new THREE.ConeGeometry(uf === 0 ? 0.19 : 0.14, fLen, 6), fangMat);
      uFang.position.set(
        side * (1.28 + uf * 0.2),
        2.78 - fLen * 0.36 + uf * 0.06,
        2.82 - uf * 0.62,
      );
      uFang.rotation.x = Math.PI + 0.12;
      uFang.rotation.z = side * -0.08;
      signG.add(uFang);
    }

    // Flanking Carved Stone Obelisk Torch Braziers at the Jaws' Entrance
    const brazierCol = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.65, 0.85), mawRockMat);
    brazierCol.position.set(side * 3.45, 0.82, 2.95);
    brazierCol.castShadow = !isSoftwareGl;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.24, 0.36, 8), ironBrazierMat);
    bowl.position.set(side * 3.45, 1.78, 2.95);
    const fireCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), altarEmberMat);
    fireCore.position.set(side * 3.45, 2.15, 2.95);
    signG.add(brazierCol, bowl, fireCore);
  }

  // Colliders ONLY around solid back & side rock flanks so player walks right up to the open jaws
  for (const [ox, oz, radPx] of [
    [0, -2.1, 34],
    [-2.8, -0.5, 24],
    [2.8, -0.5, 24],
  ] as const) {
    colliders.push({
      cx: SOUTH_PINE_SPOT.x + ox / WORLD_SCALE,
      cy: SOUTH_PINE_SPOT.y + oz / WORLD_SCALE,
      r: radPx,
    });
  }

  const southLandmark = LANDMARKS.find((l) => l.id === 'pinar-profundo');
  if (southLandmark) {
    const pLabel = createLabelSprite('Boca del Ídolo · Templo 3D', {
      bg: 'rgba(68, 24, 10, 0.94)',
      border: '#F59E0B',
      color: '#FEF3C7',
      scale: 0.028,
    });
    pLabel.position.set(0, 6.2, 0.5);
    signG.add(pLabel);

    const pineHit = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 6.2, 7.2),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    pineHit.position.set(0, 2.8, 0.4);
    pineHit.layers.set(1);
    pineHit.userData = { kind: 'pine_temple', landmark: southLandmark };
    signG.add(pineHit);
    hitProxies.push(pineHit);
  }
  group.add(signG);

  return { group, hitProxies, colliders };
}
