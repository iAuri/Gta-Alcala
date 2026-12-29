import * as THREE from 'three';
import {
  createGodRayMaterial,
  createHuntingSkyDome,
  type HuntingMaterialLibrary,
} from './huntingPBR3D.ts';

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

/**
 * Continuous rolling terrain heightfield of Los Alcornocales.
 * Creates a natural sunlit valley clearing in front of the hunting blind (z: -14..-68)
 * rising smoothly into layered hills stretching 220m in EVERY direction so the player
 * can NEVER see the end of the forest!
 */
export function huntingGroundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  // Gentle valley clearing floor straight ahead of the blind (-Z)
  const clearingMask = Math.exp(-((x * x) / (26 * 26) + ((z + 32) * (z + 32)) / (28 * 28)));
  const roll =
    Math.sin(x * 0.032 + 0.5) * Math.cos(z * 0.028 - 0.3) * 2.1 +
    Math.sin(x * 0.075 - z * 0.062) * 0.65 +
    Math.cos(x * 0.015 + z * 0.018) * 3.8;
  // Distant rolling sierra ridges framing every horizon direction seamlessly
  const ridge = Math.max(0, (dist - 48) * 0.145) + Math.max(0, Math.sin(Math.atan2(z, x) * 5.0 + 0.8) * Math.max(0, (dist - 62) * 0.11));
  const nearBlindFlat = Math.exp(-(dist * dist) / (12 * 12));
  return (roll * (1 - clearingMask * 0.72) + ridge) * (1 - nearBlindFlat * 0.92);
}

/** Builds a sculpted, tapered Mediterranean Stone Pine trunk + umbrella canopy cluster. */
function buildPineTrunkGeo(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.4, 0),
    new THREE.Vector3(0.18, 2.8, -0.1),
    new THREE.Vector3(0.32, 6.1, 0.12),
    new THREE.Vector3(0.14, 9.6, -0.08),
  ]);
  const geo = new THREE.TubeGeometry(curve, 9, 0.34, 7, false);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = Math.max(0, Math.min(1, v.y / 9.6));
    const cPt = curve.getPoint(t);
    const flare = t < 0.16 ? 1.0 + Math.pow(1 - t / 0.16, 2) * 0.78 : 1.0;
    const taper = (1.15 - t * 0.56) * flare;
    pos.setXYZ(i, cPt.x + (v.x - cPt.x) * taper, v.y, cPt.z + (v.z - cPt.z) * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildUmbrellaCrownGeo(radius: number, heightScale: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    const bump =
      1.0 +
      Math.sin(n.x * 4.2 + n.y * 3.1 + seed) * 0.16 +
      Math.cos(n.z * 5.0 - n.x * 2.8 + seed * 1.3) * 0.12;
    v.multiplyScalar(bump);
    v.y *= heightScale;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildBoulderGeo(seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 1);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    const d = 1.0 + Math.sin(n.x * 3.7 + seed) * 0.2 + Math.cos(n.y * 4.4 - n.z * 3.1) * 0.16;
    v.multiplyScalar(d);
    v.y *= 0.62;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds the detailed elevated wooden hunting blind (*Puesto de Caza*) framing the camera view. */
function createHuntingBlind3D(
  mats: HuntingMaterialLibrary,
  castShadow: boolean,
): { group: THREE.Group; ledgeY: number; dispose: () => void } {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  const deckY = 2.65;
  const ledgeY = 3.55; // Right below eye level (4.18) so hunter sees clearly over the weathered sill!
  const halfW = 1.95;
  const halfD = 1.55;

  // Heavy cedar support stilts reaching deep into forest soil
  const stiltGeo = track(new THREE.CylinderGeometry(0.11, 0.135, 3.6, 8));
  for (const sx of [-halfW + 0.15, halfW - 0.15]) {
    for (const sz of [-halfD + 0.15, halfD - 0.15]) {
      const stilt = new THREE.Mesh(stiltGeo, mats.blindLogMat);
      stilt.position.set(sx, deckY - 1.55, sz);
      stilt.castShadow = castShadow;
      stilt.receiveShadow = true;
      group.add(stilt);
    }
  }

  // Plank floor deck
  const deckGeo = track(new THREE.BoxGeometry(halfW * 2 + 0.2, 0.18, halfD * 2 + 0.2));
  const deck = new THREE.Mesh(deckGeo, mats.blindWoodMat);
  deck.position.y = deckY;
  deck.receiveShadow = true;
  group.add(deck);

  // Corner upright framing posts reaching up past the top of the frame
  const postGeo = track(new THREE.CylinderGeometry(0.085, 0.095, 2.75, 8));
  for (const sx of [-halfW + 0.1, halfW - 0.1]) {
    for (const sz of [-halfD + 0.1, halfD - 0.1]) {
      const post = new THREE.Mesh(postGeo, mats.blindLogMat);
      post.position.set(sx, deckY + 1.38, sz);
      post.castShadow = castShadow;
      group.add(post);
    }
  }

  // Lower plank parapet walls (front & flanking sides)
  const frontWall = new THREE.Mesh(
    track(new THREE.BoxGeometry(halfW * 2 - 0.12, ledgeY - deckY - 0.08, 0.12)),
    mats.blindWoodMat,
  );
  frontWall.position.set(0, (deckY + ledgeY) * 0.5, -halfD + 0.1);
  frontWall.receiveShadow = true;
  group.add(frontWall);

  const sideWallGeo = track(new THREE.BoxGeometry(0.12, ledgeY - deckY - 0.08, halfD * 2 - 0.12));
  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(sideWallGeo, mats.blindWoodMat);
    sw.position.set(side * (halfW - 0.1), (deckY + ledgeY) * 0.5, 0);
    sw.receiveShadow = true;
    group.add(sw);
  }

  // Wide weathered front shooting rest sill / ledge (shell casings bounce off this!)
  const frontLedge = new THREE.Mesh(
    track(new THREE.BoxGeometry(halfW * 2 + 0.12, 0.09, 0.44)),
    mats.blindWoodMat,
  );
  frontLedge.position.set(0, ledgeY, -halfD + 0.06);
  frontLedge.receiveShadow = true;
  frontLedge.castShadow = castShadow;
  group.add(frontLedge);

  // Subtle side armrest sills
  const sideLedgeGeo = track(new THREE.BoxGeometry(0.32, 0.08, halfD * 2));
  for (const side of [-1, 1]) {
    const sl = new THREE.Mesh(sideLedgeGeo, mats.blindWoodMat);
    sl.position.set(side * (halfW - 0.08), ledgeY, 0);
    sl.receiveShadow = true;
    group.add(sl);
  }

  // Overhead rustic beam framing the top edge like a true deer stand (high enough to never block soaring eagles!)
  const topBeam = new THREE.Mesh(
    track(new THREE.BoxGeometry(halfW * 2 + 0.6, 0.14, 0.18)),
    mats.blindLogMat,
  );
  topBeam.position.set(0, deckY + 2.68, -halfD + 0.1);
  topBeam.castShadow = castShadow;
  group.add(topBeam);

  // Draped woven burlap camouflage netting hung across front valance & corners
  const topValance = new THREE.Mesh(
    track(new THREE.PlaneGeometry(halfW * 2 + 0.1, 0.46)),
    mats.camoNetMat,
  );
  topValance.position.set(0, deckY + 2.42, -halfD + 0.16);
  group.add(topValance);

  const sideCurtainGeo = track(new THREE.PlaneGeometry(0.55, 1.35));
  for (const side of [-1, 1]) {
    const curtain = new THREE.Mesh(sideCurtainGeo, mats.camoNetMat);
    curtain.position.set(side * (halfW - 0.34), ledgeY + 0.72, -halfD + 0.16);
    curtain.rotation.y = side * -0.18;
    group.add(curtain);
  }

  // Authentic storyteller props resting flush on the shooting ledge!
  // 1. Left: Open olive wooden ammo box with gleaming spare brass-rimmed red 12ga cartridges
  const ammoBox = new THREE.Group();
  ammoBox.position.set(-0.92, ledgeY + 0.045, -halfD + 0.05);
  ammoBox.rotation.y = 0.24;
  const boxBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.14, 0.19)), mats.blindWoodMat);
  boxBody.position.y = 0.07;
  boxBody.castShadow = castShadow;
  ammoBox.add(boxBody);
  const hullGeo = track(new THREE.CylinderGeometry(0.019, 0.019, 0.09, 10));
  const brassGeo = track(new THREE.CylinderGeometry(0.02, 0.02, 0.024, 10));
  for (let i = 0; i < 4; i++) {
    const sx = -0.075 + i * 0.05;
    const hull = new THREE.Mesh(hullGeo, mats.shellHullMat);
    hull.position.set(sx, 0.14, 0.02);
    const rim = new THREE.Mesh(brassGeo, mats.brassMat);
    rim.position.set(sx, 0.102, 0.02);
    ammoBox.add(hull, rim);
  }
  // 2 loose cartridges lying beside the box
  for (let k = 0; k < 2; k++) {
    const loose = new THREE.Group();
    const h = new THREE.Mesh(hullGeo, mats.shellHullMat);
    const b = new THREE.Mesh(brassGeo, mats.brassMat);
    b.position.y = -0.036;
    loose.add(h, b);
    loose.rotation.z = Math.PI / 2;
    loose.rotation.y = 0.4 + k * 0.55;
    loose.position.set(0.2 + k * 0.06, 0.02, 0.04 - k * 0.05);
    ammoBox.add(loose);
  }
  group.add(ammoBox);

  // 2. Right: Vintage brass & leather binoculars resting on the right ledge corner
  const binos = new THREE.Group();
  binos.position.set(1.02, ledgeY + 0.08, -halfD + 0.06);
  binos.rotation.y = -0.42;
  const barrelGeo = track(new THREE.CylinderGeometry(0.036, 0.046, 0.18, 12));
  for (const side of [-1, 1]) {
    const tb = new THREE.Mesh(barrelGeo, mats.polymerMat);
    tb.rotation.x = Math.PI / 2;
    tb.position.x = side * 0.048;
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.045, 0.008, 6, 14)), mats.brassMat);
    ring.position.set(side * 0.048, 0, -0.085);
    const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.04, 12)), mats.opticGlassMat);
    lens.position.set(side * 0.048, 0, -0.09);
    lens.rotation.y = Math.PI;
    binos.add(tb, ring, lens);
  }
  const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.026, 0.055)), mats.brassMat);
  binos.add(bridge);
  group.add(binos);

  return { group, ledgeY, dispose: () => geos.forEach((g) => g.dispose()) };
}

export interface HuntingForestRig {
  group: THREE.Group;
  blindLedgeY: number;
  skyDome: ReturnType<typeof createHuntingSkyDome>;
  godRayMat: THREE.ShaderMaterial;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  bounceLight: THREE.DirectionalLight;
  updateAtmosphere: (elapsed: number, dt: number, mythicMix: number) => void;
  dispose: () => void;
}

export function createHuntingForestWorld(
  mats: HuntingMaterialLibrary,
  isSoftwareGl: boolean,
): HuntingForestRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };

  const rand = mulberry32(202607);

  // 1. Atmospheric Rayleigh/Mie Sky Dome
  const skyDome = createHuntingSkyDome();
  group.add(skyDome.mesh);

  // 2. Physical 3-Point Sunlight Rig (Warm sun + Cool sky/moss hemi + Sunlit-grass bounce GI!)
  const hemiLight = new THREE.HemisphereLight(0xbde0ff, 0x4f4329, 0.88);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffe4b3, 2.55);
  sunLight.position.set(36, 30, -56);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 148;
  sunLight.shadow.camera.left = -46;
  sunLight.shadow.camera.right = 46;
  sunLight.shadow.camera.top = 42;
  sunLight.shadow.camera.bottom = -42;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.035;
  sunLight.target.position.set(0, 0, -28);
  group.add(sunLight, sunLight.target);

  // Subtle bounced forest GI fill (no shadow cost, reproduces sunlit ground bounce rays!)
  const bounceLight = new THREE.DirectionalLight(0x8bb878, 0.52);
  bounceLight.position.set(-28, -6, 22);
  group.add(bounceLight);

  // 3. Endless Rolling Forest Terrain (440m × 440m — zero visible world edge!)
  const terrainSize = 440;
  const terrainSegs = 96;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    tPos.setY(i, huntingGroundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, mats.groundMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 4. Dense Instanced Mediterranean Stone Pines & Cork Oaks stretching far to every horizon!
  const treePositions: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: number }> = [];
  const totalTrees = 340;
  let attempts = 0;
  while (treePositions.length < totalTrees && attempts < 1400) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = 10 + Math.pow(rand(), 0.72) * 165;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    // Keep immediate front blind sightline & sunlit clearing corridor organically open!
    if (z > -7 && z < 8 && Math.abs(x) < 9) continue;
    const inMainClearing = z < -6 && z > -50 && Math.abs(x) < 16.5 - Math.abs(z + 28) * 0.14;
    if (inMainClearing) continue;

    // Subtle organic framing trees along left/right clearing edges
    const tooClose = treePositions.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 24);
    if (tooClose) continue;

    const y = huntingGroundHeightAt(x, z);
    treePositions.push({
      x,
      y,
      z,
      s: 0.78 + rand() * 0.78,
      rot: rand() * Math.PI * 2,
      tint: rand(),
    });
  }

  const trunkGeo = trackGeo(buildPineTrunkGeo());
  const crownMainGeo = trackGeo(buildUmbrellaCrownGeo(3.6, 0.44, 1.3));
  const crownSubGeo = trackGeo(buildUmbrellaCrownGeo(2.55, 0.52, 6.7));

  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.pineBarkMat, treePositions.length);
  const crownMainInst = new THREE.InstancedMesh(crownMainGeo, mats.foliageMat, treePositions.length);
  const crownSubInst = new THREE.InstancedMesh(crownSubGeo, mats.foliageMat, treePositions.length);
  trunkInst.castShadow = !isSoftwareGl;
  trunkInst.receiveShadow = true;
  crownMainInst.castShadow = !isSoftwareGl;
  crownMainInst.receiveShadow = true;
  crownSubInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = [0x9eb87e, 0x7ea16a, 0xb8c284, 0x6c915d, 0x8fad72];

  for (let i = 0; i < treePositions.length; i++) {
    const t = treePositions[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set((rand() - 0.5) * 0.05, t.rot, (rand() - 0.5) * 0.05);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x + Math.sin(t.rot) * 0.4 * t.s, t.y + 9.2 * t.s, t.z + Math.cos(t.rot) * 0.4 * t.s);
    dummy.scale.set(t.s * (0.95 + rand() * 0.28), t.s, t.s * (0.95 + rand() * 0.28));
    dummy.updateMatrix();
    crownMainInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x - Math.cos(t.rot) * 1.1 * t.s, t.y + 8.3 * t.s, t.z + Math.sin(t.rot) * 1.1 * t.s);
    dummy.scale.set(t.s * 0.85, t.s * 0.9, t.s * 0.85);
    dummy.updateMatrix();
    crownSubInst.setMatrixAt(i, dummy.matrix);

    color.setHex(palette[Math.floor(t.tint * palette.length)]);
    crownMainInst.setColorAt(i, color);
    color.multiplyScalar(0.84);
    crownSubInst.setColorAt(i, color);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  crownMainInst.instanceMatrix.needsUpdate = true;
  crownSubInst.instanceMatrix.needsUpdate = true;
  if (crownMainInst.instanceColor) crownMainInst.instanceColor.needsUpdate = true;
  if (crownSubInst.instanceColor) crownSubInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownMainInst.computeBoundingSphere();
  crownSubInst.computeBoundingSphere();
  group.add(trunkInst, crownMainInst, crownSubInst);

  // 5. Instanced Ferns, Shrubs, Dry Grass Tufts & Granite Boulders in the Clearing & Understory
  const fernGeo = trackGeo(new THREE.ConeGeometry(0.68, 0.72, 5));
  const fernCount = 190;
  const fernInst = new THREE.InstancedMesh(fernGeo, mats.fernMat, fernCount);
  for (let i = 0; i < fernCount; i++) {
    const x = (rand() - 0.5) * 86;
    const z = -6 - rand() * 88;
    const y = huntingGroundHeightAt(x, z);
    const sc = 0.7 + rand() * 1.15;
    dummy.position.set(x, y + 0.14 * sc, z);
    dummy.rotation.set(Math.PI, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc * 1.35, sc * 0.65, sc * 1.35);
    dummy.updateMatrix();
    fernInst.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.24 + rand() * 0.08, 0.38, 0.28 + rand() * 0.16);
    fernInst.setColorAt(i, color);
  }
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  fernInst.computeBoundingSphere();
  group.add(fernInst);

  const grassGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.68, 4));
  const grassCount = 320;
  const grassInst = new THREE.InstancedMesh(grassGeo, mats.grassMat, grassCount);
  for (let i = 0; i < grassCount; i++) {
    const x = (rand() - 0.5) * 64;
    const z = -7 - rand() * 64;
    const y = huntingGroundHeightAt(x, z);
    const sc = 0.6 + rand() * 1.1;
    dummy.position.set(x, y + 0.25 * sc, z);
    dummy.rotation.set((rand() - 0.5) * 0.28, rand() * Math.PI * 2, (rand() - 0.5) * 0.28);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.16 + rand() * 0.08, 0.38, 0.34 + rand() * 0.18);
    grassInst.setColorAt(i, color);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  const boulderGeo = trackGeo(buildBoulderGeo(31.4));
  const rockCount = 44;
  const rockInst = new THREE.InstancedMesh(boulderGeo, mats.rockMat, rockCount);
  rockInst.receiveShadow = true;
  rockInst.castShadow = !isSoftwareGl;
  for (let i = 0; i < rockCount; i++) {
    const x = (rand() > 0.5 ? 1 : -1) * (8 + rand() * 44);
    const z = -8 - rand() * 72;
    const y = huntingGroundHeightAt(x, z);
    const sc = 0.65 + rand() * 1.35;
    dummy.position.set(x, y + 0.15 * sc, z);
    dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
    dummy.scale.set(sc * (0.9 + rand() * 0.5), sc, sc * (0.85 + rand() * 0.4));
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // Fallen mossy cork-oak log on the clearing floor for authentic composition
  const log = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.4, 5.4, 10)), mats.corkBarkMat);
  log.rotation.z = Math.PI / 2;
  log.rotation.y = 0.38;
  log.position.set(-7.5, huntingGroundHeightAt(-7.5, -24) + 0.22, -24);
  log.castShadow = !isSoftwareGl;
  log.receiveShadow = true;
  group.add(log);

  // 6. Volumetric Crepuscular God-Ray Sun Shafts slicing through the pines!
  const godRayMat = createGodRayMaterial();
  localMats.push(godRayMat);
  const rayGeo = trackGeo(new THREE.ConeGeometry(5.8, 38, 12, 1, true));
  const raySpecs: [number, number, number][] = [
    [-14, 14, -36],
    [2, 16, -42],
    [16, 13, -34],
    [-6, 18, -56],
    [12, 17, -60],
  ];
  for (const [rx, ry, rz] of raySpecs) {
    const ray = new THREE.Mesh(rayGeo, godRayMat);
    ray.position.set(rx, ry, rz);
    ray.rotation.z = -0.56;
    ray.rotation.x = 0.22;
    group.add(ray);
  }

  // 7. Sunlit Floating Forest Pollen / Dust Motes caught inside the sunbeams
  const moteCount = 110;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rand() - 0.5) * 42;
    motePos[i * 3 + 1] = 1.2 + rand() * 11;
    motePos[i * 3 + 2] = -3 - rand() * 44;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    map: mats.dustTex,
    color: 0xfff3c4,
    size: 0.24,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  localMats.push(moteMat);
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  // 7b. Distant Ambient Soaring Raptors circling high above the valley canopy
  const raptorGroup = new THREE.Group();
  const raptors: Array<{
    pivot: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    radius: number;
    speed: number;
    yBase: number;
    phase: number;
  }> = [];
  const raptorMat = new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: 0.9, side: THREE.DoubleSide });
  localMats.push(raptorMat);
  const raptorBodyGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.72, 5));
  raptorBodyGeo.rotateX(Math.PI / 2);
  const raptorWingGeo = trackGeo(new THREE.BoxGeometry(1.1, 0.03, 0.28));
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    const b = new THREE.Mesh(raptorBodyGeo, raptorMat);
    const wl = new THREE.Mesh(raptorWingGeo, raptorMat);
    wl.position.set(-0.55, 0.04, 0);
    wl.rotation.y = 0.14;
    const wr = new THREE.Mesh(raptorWingGeo, raptorMat);
    wr.position.set(0.55, 0.04, 0);
    wr.rotation.y = -0.14;
    pivot.add(b, wl, wr);
    const sc = 0.95 + rand() * 0.45;
    pivot.scale.setScalar(sc);
    raptorGroup.add(pivot);
    raptors.push({
      pivot,
      wingL: wl,
      wingR: wr,
      radius: 34 + i * 11,
      speed: (i % 2 === 0 ? 1 : -1) * (0.075 + rand() * 0.035),
      yBase: 20 + i * 3.4,
      phase: i * 1.7,
    });
  }
  group.add(raptorGroup);

  // 8. Elevated Rustic Wooden Hunting Blind (*Puesto de Caza*)
  const blind = createHuntingBlind3D(mats, !isSoftwareGl);
  group.add(blind.group);

  const daySunCol = new THREE.Color(0xffe4b3);
  const mythSunCol = new THREE.Color(0xe8a8ff);
  const dayHemiSky = new THREE.Color(0xbde0ff);
  const mythHemiSky = new THREE.Color(0x8864b8);
  const dayRayCol = new THREE.Color(0xffe7ad);
  const mythRayCol = new THREE.Color(0xe082ff);

  return {
    group,
    blindLedgeY: blind.ledgeY,
    skyDome,
    godRayMat,
    sunLight,
    hemiLight,
    bounceLight,
    updateAtmosphere: (elapsed, dt, mythicMix) => {
      skyDome.uniforms.uTime.value = elapsed;
      skyDome.uniforms.uMythicMix.value = THREE.MathUtils.damp(
        skyDome.uniforms.uMythicMix.value,
        mythicMix,
        2.5,
        dt,
      );
      godRayMat.uniforms.uTime.value = elapsed;
      godRayMat.uniforms.uIntensity.value = THREE.MathUtils.lerp(0.115, 0.16, skyDome.uniforms.uMythicMix.value);
      godRayMat.uniforms.uColor.value.lerpColors(dayRayCol, mythRayCol, skyDome.uniforms.uMythicMix.value);

      sunLight.color.lerpColors(daySunCol, mythSunCol, skyDome.uniforms.uMythicMix.value);
      sunLight.intensity = THREE.MathUtils.lerp(2.55, 1.55, skyDome.uniforms.uMythicMix.value);
      hemiLight.color.lerpColors(dayHemiSky, mythHemiSky, skyDome.uniforms.uMythicMix.value);
      hemiLight.intensity = THREE.MathUtils.lerp(0.88, 0.72, skyDome.uniforms.uMythicMix.value);

      // Gently drift pollen motes through the sunlit clearing
      motes.position.x = Math.sin(elapsed * 0.22) * 0.85;
      motes.position.y = Math.cos(elapsed * 0.31) * 0.4;

      // Orbit distant soaring raptors lazily high above the sunlit canopy
      for (const r of raptors) {
        const a = elapsed * r.speed + r.phase;
        const x = Math.cos(a) * r.radius;
        const z = -42 + Math.sin(a) * (r.radius * 0.65);
        r.pivot.position.set(x, r.yBase + Math.sin(elapsed * 0.8 + r.phase) * 0.85, z);
        const tangentX = -Math.sin(a) * r.speed * r.radius;
        const tangentZ = Math.cos(a) * r.speed * r.radius * 0.65;
        r.pivot.rotation.y = Math.atan2(tangentX, tangentZ);
        const flap = Math.sin(elapsed * 2.2 + r.phase) > 0.65 ? Math.sin(elapsed * 7.5 + r.phase) * 0.34 : 0.08;
        r.wingL.rotation.z = flap;
        r.wingR.rotation.z = -flap;
      }
    },
    dispose: () => {
      blind.dispose();
      skyDome.dispose();
      geos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };
}
