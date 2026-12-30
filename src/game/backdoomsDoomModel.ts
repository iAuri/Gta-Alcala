import * as THREE from 'three';
import type { BackdoomsPbrSet } from './backdoomsTextures.ts';

export type DoomAnimState =
  | 'idle'
  | 'patrol'
  | 'search'
  | 'detect'
  | 'chase'
  | 'attack'
  | 'locker_check'
  | 'kill'
  | 'emerge';

export type DoomRig = {
  root: THREE.Group;
  updateAnim: (dt: number, elapsed: number, state: DoomAnimState, speedNorm: number) => void;
  setAlertGlow: (alert01: number) => void;
  setVocalPulse: (vocal01: number) => void;
  dispose: () => void;
};

/**
 * Generates a scarred, mottled metallic-flesh / charred-iron facial skin PBR texture
 * so Mr. Doom's face has unsettling pores, creases, burns, soot shadows and weeping rust/ichor.
 */
function makeDoomFaceTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  // Sickly pale-ash scarred metallic flesh base
  ctx.fillStyle = '#5c5850';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Mottled burned patches & bruised tissue variation
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 4 + Math.random() * 18;
    const dark = Math.random() < 0.62;
    ctx.fillStyle = dark
      ? `rgba(28, 22, 20, ${0.08 + Math.random() * 0.14})`
      : `rgba(148, 138, 120, ${0.06 + Math.random() * 0.1})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = dark ? 'rgba(55,55,55,0.16)' : 'rgba(205,205,205,0.14)';
    bctx.beginPath();
    bctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bctx.fill();
  }

  // Deep forehead wrinkles & scarred brow furrows
  for (let y = 26; y < 78; y += 11) {
    ctx.strokeStyle = 'rgba(20, 14, 12, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(42, y);
    ctx.quadraticCurveTo(128, y + (Math.random() - 0.5) * 10, 214, y);
    ctx.stroke();

    bctx.strokeStyle = 'rgba(20,20,20,0.6)';
    bctx.lineWidth = 2.4;
    bctx.beginPath();
    bctx.moveTo(42, y);
    bctx.quadraticCurveTo(128, y + (Math.random() - 0.5) * 8, 214, y);
    bctx.stroke();
  }

  // Jagged diagonal burn scar running over left cheek/brow
  ctx.strokeStyle = 'rgba(78, 18, 18, 0.65)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(74, 48);
  ctx.lineTo(96, 128);
  ctx.lineTo(84, 182);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(130, 88, 76, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Dark soot & weeping dried ichor streaks down from eye sockets & mouth corners
  for (const sx of [78, 178]) {
    const grad = ctx.createRadialGradient(sx, 108, 6, sx, 108, 42);
    grad.addColorStop(0, 'rgba(10, 6, 6, 0.92)');
    grad.addColorStop(0.55, 'rgba(32, 14, 14, 0.58)');
    grad.addColorStop(1, 'rgba(32, 14, 14, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx - 44, 66, 88, 92);

    // Tear/ichor streaks running down cheeks
    for (let s = 0; s < 3; s++) {
      const tx = sx - 10 + s * 10;
      const tGrad = ctx.createLinearGradient(tx, 120, tx, 215);
      tGrad.addColorStop(0, 'rgba(42, 8, 8, 0.72)');
      tGrad.addColorStop(1, 'rgba(22, 6, 6, 0)');
      ctx.fillStyle = tGrad;
      ctx.fillRect(tx - 1.5, 120, 3 + Math.random() * 2, 70 + Math.random() * 35);
    }
  }

  // Hollow bruised cheeks & dark blood-crusted mouth zone
  const mouthGrad = ctx.createRadialGradient(128, 188, 10, 128, 188, 56);
  mouthGrad.addColorStop(0, 'rgba(28, 6, 6, 0.9)');
  mouthGrad.addColorStop(0.7, 'rgba(48, 14, 12, 0.35)');
  mouthGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mouthGrad;
  ctx.fillRect(72, 136, 112, 102);

  // Fine pore & hairline crack grain
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(18,14,12,0.22)' : 'rgba(175,165,148,0.12)';
    ctx.fillRect(x, y, 1.4, 1.4);
    bctx.fillStyle = Math.random() < 0.5 ? 'rgba(40,40,40,0.25)' : 'rgba(215,215,215,0.2)';
    bctx.fillRect(x, y, 1.4, 1.4);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

export function createMrDoomModel(tex: BackdoomsPbrSet): DoomRig {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const extraTex: THREE.Texture[] = [];
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const faceTex = makeDoomFaceTextures();
  extraTex.push(faceTex.map, faceTex.bumpMap);

  // Faithful PBR materials matching Mr. Doom reference photograph
  const cloakMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.doomCloakMap,
      normalMap: tex.doomCloakNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.9,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );

  const cuirassMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.doomCuirassMap,
      normalMap: tex.doomCuirassNormal,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughness: 0.56,
      metalness: 0.52,
    }),
  );

  const steelMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2cbc4,
      map: tex.doomSteelMap,
      normalMap: tex.doomSteelNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.34,
      metalness: 0.88,
    }),
  );

  const darkSteelMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x525a56,
      map: tex.doomSteelMap,
      normalMap: tex.doomSteelNormal,
      roughness: 0.4,
      metalness: 0.85,
    }),
  );

  const brassTrimMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xb99352,
      roughness: 0.36,
      metalness: 0.84,
    }),
  );

  const leatherMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b201b,
      roughness: 0.72,
      metalness: 0.14,
    }),
  );

  const clothWrapMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b845e,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );

  // Scarred realistic horror skin material for Mr. Doom's reconstructed face
  const faceSkinMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: faceTex.map,
      bumpMap: faceTex.bumpMap,
      bumpScale: 0.026,
      roughness: 0.62,
      metalness: 0.18,
    }),
  );

  const socketVoidMat = regMat(
    new THREE.MeshBasicMaterial({ color: 0x050202 }),
  );

  const eyeballMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e0cf,
      emissive: 0x45ffaa,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.05,
    }),
  );

  const pupilMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0505,
      emissive: 0x10b981,
      emissiveIntensity: 1.6,
      roughness: 0.08,
    }),
  );

  const toothMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4c8a6,
      roughness: 0.42,
      metalness: 0.06,
    }),
  );

  const gumBloodMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b0b0c,
      roughness: 0.25,
      metalness: 0.12,
    }),
  );

  // Soft contact shadow disc on floor
  const shadowDisc = new THREE.Mesh(
    regGeo(new THREE.CircleGeometry(0.68, 24)),
    regMat(
      new THREE.MeshBasicMaterial({
        color: 0x050604,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    ),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Skeleton hierarchy pivoted at hips
  const body = new THREE.Group();
  body.position.y = 1.18;
  root.add(body);

  // Pelvis / armored belt
  const hips = new THREE.Group();
  body.add(hips);
  const belt = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.26, 0.275, 0.18, 12)), leatherMat);
  belt.scale.set(1.15, 1, 0.78);
  belt.castShadow = true;
  hips.add(belt);
  const beltBuckle = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.14, 0.14, 0.08)), steelMat);
  beltBuckle.position.set(0, 0, 0.21);
  hips.add(beltBuckle);
  const buckleInner = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.08, 0.08, 0.09)), darkSteelMat);
  buckleInner.position.set(0, 0, 0.212);
  hips.add(buckleInner);

  // Draped dark-green split tunic skirts around waist
  const skirtFront = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.32, 0.52, 0.05)), cloakMat);
  skirtFront.position.set(0, -0.34, 0.18);
  skirtFront.rotation.x = -0.14;
  hips.add(skirtFront);
  const skirtBack = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.56, 0.56, 0.06)), cloakMat);
  skirtBack.position.set(0, -0.34, -0.17);
  skirtBack.rotation.x = 0.12;
  hips.add(skirtBack);
  for (const sx of [-0.27, 0.27]) {
    const skirtSide = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.06, 0.5, 0.34)), cloakMat);
    skirtSide.position.set(sx, -0.32, 0.0);
    skirtSide.rotation.z = sx > 0 ? 0.14 : -0.14;
    hips.add(skirtSide);
  }

  // Torso (broad intimidating riveted green cuirass)
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  hips.add(torso);
  const chest = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.34, 0.26, 0.66, 12)), cuirassMat);
  chest.scale.set(1.16, 1, 0.74);
  chest.position.y = 0.34;
  chest.castShadow = true;
  torso.add(chest);

  const chestBar = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.52, 0.07, 0.44)), darkSteelMat);
  chestBar.position.set(0, 0.6, 0.02);
  torso.add(chestBar);
  const gorget = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.24, 0.3, 0.14, 12)), cloakMat);
  gorget.position.set(0, 0.68, 0);
  torso.add(gorget);

  // Signature twin silver-steel shoulder clasps + catenary chain across chest
  const claspGeo = regGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.045, 20));
  const claspRimGeo = regGeo(new THREE.TorusGeometry(0.095, 0.014, 8, 20));
  for (const sx of [-0.27, 0.27]) {
    const clasp = new THREE.Mesh(claspGeo, steelMat);
    clasp.rotation.x = Math.PI / 2;
    clasp.rotation.z = sx > 0 ? -0.18 : 0.18;
    clasp.position.set(sx, 0.57, 0.23);
    torso.add(clasp);
    const rim = new THREE.Mesh(claspRimGeo, brassTrimMat);
    rim.position.set(sx, 0.57, 0.252);
    torso.add(rim);
    const boss = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.055, 10)), darkSteelMat);
    boss.rotation.x = Math.PI / 2;
    boss.position.set(sx, 0.57, 0.235);
    torso.add(boss);
  }
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.55, 0.25),
    new THREE.Vector3(-0.11, 0.49, 0.285),
    new THREE.Vector3(0, 0.47, 0.295),
    new THREE.Vector3(0.11, 0.49, 0.285),
    new THREE.Vector3(0.24, 0.55, 0.25),
  ]);
  const chainMesh = new THREE.Mesh(
    regGeo(new THREE.TubeGeometry(chainCurve, 18, 0.016, 6, false)),
    steelMat,
  );
  torso.add(chainMesh);

  // Flowing multi-segment cape behind torso
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.64, -0.2);
  torso.add(capePivot);
  const capeTop = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.86, 0.72, 0.05)), cloakMat);
  capeTop.position.set(0, -0.34, -0.05);
  capeTop.rotation.x = 0.09;
  capeTop.castShadow = true;
  capePivot.add(capeTop);
  const capeLowerPivot = new THREE.Group();
  capeLowerPivot.position.set(0, -0.68, -0.08);
  capePivot.add(capeLowerPivot);
  const capeLower = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.06, 0.92, 0.05)), cloakMat);
  capeLower.position.set(0, -0.44, -0.06);
  capeLower.rotation.x = 0.14;
  capeLower.castShadow = true;
  capeLowerPivot.add(capeLower);
  for (const sx of [-0.36, 0.36]) {
    const mantle = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.24, 0.18, 0.44)), cloakMat);
    mantle.position.set(sx, 0.67, 0.02);
    mantle.rotation.z = sx > 0 ? -0.28 : 0.28;
    torso.add(mantle);
  }

  // ---------------------------------------------------------------------------
  // RECONSTRUCTED SCULPTED HEAD & TERRIFYING RECOGNIZABLE FACE
  // ---------------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.8, 0.04);
  torso.add(headGroup);

  const neck = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.115, 0.15, 0.18, 12)), leatherMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  // Hooded cowl framed cleanly behind/around the face so lighting catches every facial ridge
  const hoodOuter = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.315, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.72)),
    cloakMat,
  );
  hoodOuter.scale.set(0.96, 1.18, 1.2);
  hoodOuter.position.set(0, 0.27, -0.09);
  hoodOuter.rotation.x = 0.12;
  hoodOuter.castShadow = true;
  headGroup.add(hoodOuter);

  const hoodTail = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.27, 0.44, 12)), cloakMat);
  hoodTail.position.set(0, 0.28, -0.34);
  hoodTail.rotation.x = -1.2;
  headGroup.add(hoodTail);

  // Side draped hood edges framing the sculpted scarred face
  for (const sx of [-0.215, 0.215]) {
    const hoodFlap = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.08, 0.42, 0.28)), cloakMat);
    hoodFlap.position.set(sx, 0.24, 0.02);
    hoodFlap.rotation.y = sx > 0 ? -0.32 : 0.32;
    hoodFlap.rotation.z = sx > 0 ? 0.12 : -0.12;
    headGroup.add(hoodFlap);
  }

  // Deep dark shadow recess directly behind face plane
  const hoodShadowBack = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.23, 12, 12)),
    socketVoidMat,
  );
  hoodShadowBack.position.set(0, 0.24, -0.06);
  headGroup.add(hoodShadowBack);

  // Main anatomical head / scarred skull structure
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 0.23, 0.08);
  headGroup.add(faceGroup);

  // Cranium & upper maxilla (broad forehead, sunken temples)
  const cranium = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.165, 22, 18)),
    faceSkinMat,
  );
  cranium.scale.set(0.92, 1.08, 0.96);
  cranium.position.set(0, 0.06, -0.02);
  faceGroup.add(cranium);

  // Sculpted high cheekbones giving gaunt menacing silhouette
  for (const cx of [-0.095, 0.095]) {
    const cheek = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.064, 12, 10)),
      faceSkinMat,
    );
    cheek.scale.set(0.9, 0.72, 1.05);
    cheek.position.set(cx, -0.01, 0.095);
    faceGroup.add(cheek);

    // Sunken scarred temple plate / riveted iron cheek scar accent
    const cheekPlate = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.055, 0.032, 0.02)),
      darkSteelMat,
    );
    cheekPlate.position.set(cx * 1.18, 0.005, 0.085);
    cheekPlate.rotation.y = cx > 0 ? 0.58 : -0.58;
    cheekPlate.rotation.z = cx > 0 ? -0.22 : 0.22;
    faceGroup.add(cheekPlate);
  }

  // Heavy furrowed threatening brow ridges (independently animated for rage scowl!)
  const browLeftPivot = new THREE.Group();
  browLeftPivot.position.set(-0.058, 0.09, 0.115);
  const browRightPivot = new THREE.Group();
  browRightPivot.position.set(0.058, 0.09, 0.115);
  faceGroup.add(browLeftPivot, browRightPivot);

  const browGeo = regGeo(new THREE.BoxGeometry(0.095, 0.034, 0.068));
  const browL = new THREE.Mesh(browGeo, faceSkinMat);
  browL.rotation.z = -0.22;
  browLeftPivot.add(browL);
  const browR = new THREE.Mesh(browGeo, faceSkinMat);
  browR.rotation.z = 0.22;
  browRightPivot.add(browR);

  // Dark hammered steel forehead crown band tying Doom's iron mask heritage to the real face
  const browPlate = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.155, 0.16, 0.036, 16, 1, true, -0.95, 1.9)),
    steelMat,
  );
  browPlate.position.set(0, 0.132, 0.012);
  faceGroup.add(browPlate);

  // Deep recessed eye sockets with dark orbital rim cavities + detailed glowing eyeballs
  const eyes: Array<{ iris: THREE.Group; baseX: number }> = [];
  for (const ex of [-0.056, 0.056]) {
    // Deep black orbital void creating stark terrifying shadow depth
    const socket = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.044, 14, 12)),
      socketVoidMat,
    );
    socket.scale.set(1.12, 0.85, 0.65);
    socket.position.set(ex, 0.046, 0.105);
    faceGroup.add(socket);

    // Sculpted lower orbital bone ring catching harsh ceiling light
    const lowerLid = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.038, 0.01, 8, 14, Math.PI)),
      faceSkinMat,
    );
    lowerLid.rotation.z = Math.PI;
    lowerLid.position.set(ex, 0.034, 0.118);
    faceGroup.add(lowerLid);

    // Glossy eyeball seated deep inside socket
    const eyeball = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.025, 14, 12)),
      eyeballMat,
    );
    eyeball.position.set(ex, 0.048, 0.113);
    faceGroup.add(eyeball);

    // Constricted menacing pupil & eerie glowing iris that darts around slightly
    const irisGroup = new THREE.Group();
    irisGroup.position.set(ex, 0.048, 0.132);
    const iris = new THREE.Mesh(
      regGeo(new THREE.CircleGeometry(0.013, 12)),
      pupilMat,
    );
    irisGroup.add(iris);
    const pinpoint = new THREE.Mesh(
      regGeo(new THREE.CircleGeometry(0.005, 8)),
      socketVoidMat,
    );
    pinpoint.position.z = 0.002;
    irisGroup.add(pinpoint);
    faceGroup.add(irisGroup);
    eyes.push({ iris: irisGroup, baseX: ex });
  }

  // Defined sculpted nose bridge, tip & dark nostril cavities
  const noseBridge = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.034, 0.088, 0.064)),
    faceSkinMat,
  );
  noseBridge.position.set(0, 0.014, 0.132);
  noseBridge.rotation.x = -0.18;
  faceGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.024, 10, 8)),
    faceSkinMat,
  );
  noseTip.scale.set(1.18, 0.72, 1.0);
  noseTip.position.set(0, -0.024, 0.148);
  faceGroup.add(noseTip);

  for (const nx of [-0.016, 0.016]) {
    const nostril = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.01, 8, 6)),
      socketVoidMat,
    );
    nostril.position.set(nx, -0.032, 0.145);
    faceGroup.add(nostril);
  }

  // Dark hollow throat/mouth interior cavity exposed whenever jaw opens!
  const mouthVoid = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.118, 0.095, 0.09)),
    socketVoidMat,
  );
  mouthVoid.position.set(0, -0.072, 0.092);
  faceGroup.add(mouthVoid);

  // Upper maxilla gum line & jagged upper teeth
  const upperGum = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.122, 0.022, 0.048)),
    gumBloodMat,
  );
  upperGum.position.set(0, -0.052, 0.126);
  faceGroup.add(upperGum);

  const toothGeo = regGeo(new THREE.ConeGeometry(0.01, 0.024, 5));
  for (let i = -3; i <= 3; i++) {
    const ut = new THREE.Mesh(toothGeo, toothMat);
    ut.rotation.x = Math.PI;
    ut.position.set(i * 0.0155, -0.064, 0.138 - Math.abs(i) * 0.004);
    ut.scale.y = i === -2 || i === 2 ? 1.25 : 0.92 + (i % 2) * 0.1;
    faceGroup.add(ut);
  }

  // ARTICULATED LOWER JAW (hinges open wide when roaring, chasing, screaming & killing!)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.042, 0.05);
  faceGroup.add(jawPivot);

  const jawBone = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.146, 0.088, 0.118)),
    faceSkinMat,
  );
  jawBone.position.set(0, -0.062, 0.058);
  jawPivot.add(jawBone);

  // Sculpted angular chin jutting menacingly
  const chinGuard = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.088, 0.052, 0.056)),
    darkSteelMat,
  );
  chinGuard.position.set(0, -0.082, 0.105);
  jawPivot.add(chinGuard);

  const lowerGum = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.112, 0.022, 0.044)),
    gumBloodMat,
  );
  lowerGum.position.set(0, -0.026, 0.082);
  jawPivot.add(lowerGum);

  for (let i = -3; i <= 3; i++) {
    const lt = new THREE.Mesh(toothGeo, toothMat);
    lt.position.set(i * 0.0145, -0.012, 0.095 - Math.abs(i) * 0.004);
    lt.scale.y = i === -3 || i === 3 ? 1.15 : 0.85;
    jawPivot.add(lt);
  }

  // Dedicated dim creepy upward face fill light so his face ALWAYS reads down a dark hallway
  const faceLight = new THREE.PointLight(0x88ffd0, 1.35, 3.8, 2.0);
  faceLight.position.set(0, 0.06, 0.36);
  faceGroup.add(faceLight);

  // Arms with pauldrons, cloth strap (left bicep), vambraces with brass trim, armored gauntlets
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.44, 0.56, 0);
    torso.add(shoulder);

    const pauldron = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.165, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      steelMat,
    );
    pauldron.scale.set(1.1, 0.9, 1.0);
    pauldron.rotation.z = side * -0.45;
    pauldron.position.set(side * 0.02, 0.05, 0);
    pauldron.castShadow = true;
    shoulder.add(pauldron);

    const upperArm = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.086, 0.078, 0.36, 10)), cuirassMat);
    upperArm.position.y = -0.18;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    if (side === -1) {
      const wrap = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.092, 0.09, 0.085, 10)), clothWrapMat);
      wrap.position.y = -0.16;
      shoulder.add(wrap);
    }

    const elbow = new THREE.Group();
    elbow.position.y = -0.36;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.088, 0.07, 0.34, 8)), steelMat);
    forearm.position.y = -0.17;
    forearm.castShadow = true;
    elbow.add(forearm);
    const bracerTrim = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.04, 0.26, 0.04)), brassTrimMat);
    bracerTrim.position.set(side * 0.072, -0.16, 0.04);
    elbow.add(bracerTrim);

    const gauntlet = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.115, 0.13, 0.125)), darkSteelMat);
    gauntlet.position.y = -0.39;
    elbow.add(gauntlet);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.155, -0.06, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.118, 0.096, 0.5, 10)), leatherMat);
    thigh.position.y = -0.25;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.5;
    hip.add(knee);

    const kneeGuard = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.135, 0.12, 0.08)), steelMat);
    kneeGuard.position.set(0, 0.01, 0.095);
    knee.add(kneeGuard);

    const shin = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.098, 0.082, 0.48, 8)), steelMat);
    shin.position.y = -0.25;
    shin.castShadow = true;
    knee.add(shin);
    const shinRidge = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.055, 0.36, 0.05)), brassTrimMat);
    shinRidge.position.set(0, -0.22, 0.088);
    knee.add(shinRidge);

    const boot = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.15, 0.13, 0.28)), darkSteelMat);
    boot.position.set(0, -0.52, 0.06);
    boot.castShadow = true;
    knee.add(boot);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const doomAura = new THREE.PointLight(0x2dd4bf, 1.9, 6.2, 2.0);
  doomAura.position.set(0, 1.85, 0.55);
  root.add(doomAura);

  // Overall menacing height ~2.38 m
  root.scale.setScalar(1.16);

  let stridePhase = 0;
  let curAlert = 0;
  let vocalPulse = 0;
  const damp = THREE.MathUtils.damp;

  const setAlertGlow = (alert01: number) => {
    curAlert = Math.max(0, Math.min(1, alert01));
    const isAngry = curAlert > 0.52;
    eyeballMat.emissive.setHex(isAngry ? 0xff3b30 : 0x45ffaa);
    eyeballMat.emissiveIntensity = 0.55 + curAlert * 1.45;
    pupilMat.emissive.setHex(isAngry ? 0xff1111 : 0x10b981);
    pupilMat.emissiveIntensity = 1.6 + curAlert * 2.6;
    faceLight.color.setHex(isAngry ? 0xff5a4f : 0x88ffd0);
    faceLight.intensity = 1.2 + curAlert * 1.55;
    doomAura.color.setHex(isAngry ? 0xef4444 : 0x2dd4bf);
    doomAura.intensity = 1.6 + curAlert * 2.3;
  };

  const setVocalPulse = (vocal01: number) => {
    vocalPulse = Math.max(0, Math.min(1, vocal01));
  };

  const updateAnim = (dt: number, elapsed: number, state: DoomAnimState, speedNorm: number) => {
    const isMoving = state === 'patrol' || state === 'chase';
    const pace = state === 'chase' ? 10.6 : state === 'patrol' ? 5.2 : 1.0;
    if (isMoving) {
      stridePhase += dt * pace * Math.max(0.5, speedNorm);
    }

    const breath = Math.sin(elapsed * 2.4);
    let torsoPitch = 0.03;
    let torsoYaw = 0;
    let headPitch = 0.02 + breath * 0.025;
    let headYaw = 0;
    let headRoll = 0;
    let bodyBob = breath * 0.02;
    let lHipX = 0;
    let rHipX = 0;
    let lKneeX = 0.04;
    let rKneeX = 0.04;
    let lArmX = 0.06;
    let rArmX = 0.06;
    let lElbowX = -0.22;
    let rElbowX = -0.22;
    let capePitch = 0.14;
    let capeLowerPitch = 0.12;
    let jawOpen = 0.06 + Math.max(0, breath) * 0.08;
    let browAngle = 0;

    if (state === 'patrol') {
      const s = Math.sin(stridePhase);
      const c = Math.cos(stridePhase);
      bodyBob = Math.abs(c) * 0.055;
      torsoPitch = 0.07;
      torsoYaw = s * 0.09;
      lHipX = s * 0.42;
      rHipX = -s * 0.42;
      lKneeX = Math.max(0.04, -c * 0.42 + 0.14);
      rKneeX = Math.max(0.04, c * 0.42 + 0.14);
      lArmX = -s * 0.34;
      rArmX = s * 0.34;
      lElbowX = -0.3;
      rElbowX = -0.3;
      capePitch = 0.24 + Math.abs(s) * 0.09;
      capeLowerPitch = 0.18 + Math.sin(elapsed * 3.8) * 0.08;
      jawOpen = 0.08 + Math.max(0, Math.sin(elapsed * 3.1)) * 0.12;
      headRoll = Math.sin(elapsed * 1.4) * 0.06;
    } else if (state === 'search') {
      headYaw = Math.sin(elapsed * 1.9) * 0.72;
      headRoll = Math.sin(elapsed * 2.8) * 0.12;
      torsoYaw = Math.sin(elapsed * 0.95) * 0.28;
      torsoPitch = 0.1;
      lArmX = -0.22;
      rArmX = -0.22;
      capePitch = 0.18 + Math.sin(elapsed * 2.5) * 0.05;
      jawOpen = 0.16 + Math.sin(elapsed * 4.2) * 0.08;
    } else if (state === 'detect') {
      torsoPitch = -0.1;
      headPitch = -0.14;
      headRoll = Math.sin(elapsed * 26) * 0.08;
      lArmX = -0.5;
      rArmX = -0.5;
      lElbowX = -0.7;
      rElbowX = -0.7;
      capePitch = 0.48;
      capeLowerPitch = 0.32;
      jawOpen = 0.62; // TERRIFYING WIDE-OPEN ROAR
      browAngle = 0.18;
    } else if (state === 'locker_check') {
      const bang = Math.abs(Math.sin(elapsed * 6.5));
      torsoPitch = 0.28;
      headPitch = 0.06;
      headRoll = Math.sin(elapsed * 3.5) * 0.14;
      lArmX = -1.2 + bang * 0.38;
      rArmX = -1.3 - bang * 0.42;
      lElbowX = -0.55;
      rElbowX = -0.45;
      jawOpen = 0.34 + bang * 0.24;
      browAngle = 0.14;
    } else if (state === 'chase') {
      const s = Math.sin(stridePhase);
      const c = Math.cos(stridePhase);
      bodyBob = Math.abs(c) * 0.11;
      torsoPitch = 0.24;
      torsoYaw = s * 0.15;
      headPitch = -0.14;
      headRoll = Math.sin(elapsed * 14) * 0.065;
      lHipX = s * 0.74;
      rHipX = -s * 0.74;
      lKneeX = Math.max(0.08, -c * 0.72 + 0.28);
      rKneeX = Math.max(0.08, c * 0.72 + 0.28);
      lArmX = -s * 0.65 - 0.18;
      rArmX = s * 0.65 - 0.18;
      lElbowX = -0.78;
      rElbowX = -0.78;
      capePitch = 0.66 + Math.sin(elapsed * 9) * 0.12;
      capeLowerPitch = 0.44 + Math.cos(elapsed * 11) * 0.14;
      jawOpen = 0.36 + Math.abs(Math.sin(elapsed * 9.5)) * 0.22;
      browAngle = 0.16;
    } else if (state === 'attack' || state === 'kill') {
      const swipe = Math.sin(elapsed * 14);
      torsoPitch = 0.36;
      headPitch = -0.18;
      headRoll = Math.sin(elapsed * 28) * 0.11;
      lArmX = -1.5 + swipe * 0.34;
      rArmX = -1.7 - swipe * 0.36;
      lElbowX = -0.45;
      rElbowX = -0.35;
      capePitch = 0.56;
      capeLowerPitch = 0.35;
      jawOpen = 0.72; // MAX SCREAM
      browAngle = 0.22;
    } else if (state === 'emerge') {
      torsoPitch = 0.18 - breath * 0.08;
      headPitch = 0.12;
      capePitch = 0.25;
      jawOpen = 0.24;
    }

    // Dynamic vocalization jaw snap (screaming / crying / breathing)
    jawOpen = Math.min(0.76, jawOpen + vocalPulse * 0.38);

    // Subtle unnerving iris darting
    const eyeDart = Math.sin(elapsed * 1.7) * 0.005 + Math.sin(elapsed * 6.3) * 0.002 * curAlert;
    for (const e of eyes) {
      e.iris.position.x = e.baseX + eyeDart;
    }

    const lam = state === 'attack' || state === 'kill' ? 16 : 9;
    body.position.y = damp(body.position.y, 1.18 + bodyBob, lam, dt);
    torso.rotation.x = damp(torso.rotation.x, torsoPitch, lam, dt);
    torso.rotation.y = damp(torso.rotation.y, torsoYaw, lam, dt);
    headGroup.rotation.x = damp(headGroup.rotation.x, headPitch, lam, dt);
    headGroup.rotation.y = damp(headGroup.rotation.y, headYaw, lam, dt);
    headGroup.rotation.z = damp(headGroup.rotation.z, headRoll, lam, dt);

    jawPivot.rotation.x = damp(jawPivot.rotation.x, jawOpen, 14, dt);
    browLeftPivot.rotation.z = damp(browLeftPivot.rotation.z, -browAngle, 10, dt);
    browRightPivot.rotation.z = damp(browRightPivot.rotation.z, browAngle, 10, dt);

    leftLeg.hip.rotation.x = damp(leftLeg.hip.rotation.x, lHipX, lam, dt);
    rightLeg.hip.rotation.x = damp(rightLeg.hip.rotation.x, rHipX, lam, dt);
    leftLeg.knee.rotation.x = damp(leftLeg.knee.rotation.x, lKneeX, lam, dt);
    rightLeg.knee.rotation.x = damp(rightLeg.knee.rotation.x, rKneeX, lam, dt);

    leftArm.shoulder.rotation.x = damp(leftArm.shoulder.rotation.x, lArmX, lam, dt);
    rightArm.shoulder.rotation.x = damp(rightArm.shoulder.rotation.x, rArmX, lam, dt);
    leftArm.elbow.rotation.x = damp(leftArm.elbow.rotation.x, lElbowX, lam, dt);
    rightArm.elbow.rotation.x = damp(rightArm.elbow.rotation.x, rElbowX, lam, dt);

    capePivot.rotation.x = damp(capePivot.rotation.x, capePitch, 7, dt);
    capeLowerPivot.rotation.x = damp(capeLowerPivot.rotation.x, capeLowerPitch, 6, dt);
  };

  return {
    root,
    updateAnim,
    setAlertGlow,
    setVocalPulse,
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of extraTex) t.dispose();
    },
  };
}
