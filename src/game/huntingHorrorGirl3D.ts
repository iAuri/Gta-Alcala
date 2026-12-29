import * as THREE from 'three';
import type { HuntingMaterialLibrary } from './huntingPBR3D.ts';

export interface HorrorGirlRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  setGhostPhase: (opacity: number, spectralFlash: number) => void;
  updateAnim: (elapsed: number, fearIntensity: number, lunge: number) => void;
  dispose: () => void;
}

/**
 * Builds an articulated PBR spectral girl ("La Niña de la Luna de Sangre")
 * facing +Z straight toward the player blind:
 * - Tattered stained-white linen dress (LatheGeometry + pleated fluttering hem strips)
 * - Pale cold clammy skin with sunken dark eye sockets and subtle crimson eyes peeking through hair
 * - Multi-strand long black hair curtains draping over face, shoulders, and back
 * - Articulated upper arms, forearms, wrists, and five-finger pale hands stretched straight forward (+Z)
 * - Swirling ground mist + soft contact shadow + Layer 1 raycast hitProxy
 */
export function createHorrorGirl3D(mats: HuntingMaterialLibrary): HorrorGirlRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };

  // Per-instance cloneable ghost PBR materials so phase/teleport dissolve never mutates shared library
  const dressMat = trackMat(mats.ghostDressMat.clone());
  dressMat.transparent = true;
  dressMat.opacity = 1;
  const skinMat = trackMat(mats.ghostSkinMat.clone());
  skinMat.transparent = true;
  skinMat.opacity = 1;
  const hairMat = trackMat(mats.ghostHairMat.clone());
  hairMat.transparent = true;
  hairMat.opacity = 1;

  // Root body pivot for eerie floating gait, head twitch, and lunge
  const body = new THREE.Group();
  group.add(body);

  // 1. Soft dark contact shadow + eerie reddish-white ground mist pool
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: mats.contactShadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  const shadowDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.55, 1.55)), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  group.add(shadowDisc);

  const mistRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.1 + i * 0.55, 2.1 + i * 0.55)), mats.ghostMistMat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.08 + i * 0.09;
    m.rotation.z = i * 1.1;
    group.add(m);
    mistRings.push(m);
  }

  // 2. Sculpted Tattered White Linen Dress (LatheGeometry silhouette: floor-grazing hem -> pinched waist -> puffed bodice)
  const dressProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.42, 0.04),
    new THREE.Vector2(0.39, 0.24),
    new THREE.Vector2(0.34, 0.52),
    new THREE.Vector2(0.25, 0.78),
    new THREE.Vector2(0.18, 0.98), // waist
    new THREE.Vector2(0.21, 1.16), // ribs
    new THREE.Vector2(0.24, 1.29), // chest/shoulders
    new THREE.Vector2(0.11, 1.36), // collar
  ];
  const dressGeo = trackGeo(new THREE.LatheGeometry(dressProfile, 22));
  const dPos = dressGeo.attributes.position;
  for (let i = 0; i < dPos.count; i++) {
    const x = dPos.getX(i);
    const y = dPos.getY(i);
    const z = dPos.getZ(i);
    const angle = Math.atan2(z, x);
    // Natural pleated folds strongest toward hem
    const hemMask = THREE.MathUtils.clamp(1.0 - y / 1.05, 0, 1);
    const pleat = Math.sin(angle * 9.0) * 0.032 * hemMask + Math.cos(angle * 5.0 + 0.7) * 0.02 * hemMask;
    const scaleZ = 0.84;
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      dPos.setXYZ(i, x + (x / r) * pleat, y, (z + (z / r) * pleat) * scaleZ);
    }
  }
  dressGeo.computeVertexNormals();
  const dressMesh = new THREE.Mesh(dressGeo, dressMat);
  dressMesh.castShadow = true;
  dressMesh.receiveShadow = true;
  body.add(dressMesh);

  // Fluttering tattered linen hem strips around skirt base
  const hemStrips: THREE.Group[] = [];
  const stripGeo = trackGeo(new THREE.PlaneGeometry(0.14, 0.34, 1, 3));
  stripGeo.translate(0, -0.17, 0);
  const stripCount = 12;
  for (let i = 0; i < stripCount; i++) {
    const a = (i / stripCount) * Math.PI * 2;
    const p = new THREE.Group();
    p.position.set(Math.cos(a) * 0.37, 0.34 + (i % 3) * 0.05, Math.sin(a) * 0.31);
    p.rotation.y = -a + Math.PI / 2;
    const strip = new THREE.Mesh(stripGeo, dressMat);
    strip.rotation.x = 0.12 + (i % 2) * 0.08;
    p.add(strip);
    body.add(p);
    hemStrips.push(p);
  }

  // Torn sash / ribbon at waist
  const sash = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.185, 0.018, 6, 18)),
    dressMat,
  );
  sash.rotation.x = Math.PI / 2;
  sash.scale.set(1.0, 0.86, 1.0);
  sash.position.y = 0.99;
  body.add(sash);

  // Bare pale feet barely peeking beneath hem
  const footGeo = trackGeo(new THREE.CapsuleGeometry(0.036, 0.11, 4, 8));
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(footGeo, skinMat);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(side * 0.085, 0.035, 0.12);
    body.add(foot);
  }

  // 3. Neck & Head Pivot (subtle unnatural tilt + sudden twitch)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.34, 0.02);
  body.add(headPivot);

  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.048, 0.056, 0.13, 10)),
    skinMat,
  );
  neck.position.y = 0.05;
  headPivot.add(neck);

  // Sculpted pale head
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.18;
  headPivot.add(headGroup);

  const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.132, 16, 14)), skinMat);
  skull.scale.set(0.88, 1.08, 0.96);
  skull.castShadow = true;
  headGroup.add(skull);

  // Sunken dark eye sockets + faint glowing crimson pupils peeking between hair locks
  const socketMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x090608 }));
  const socketGeo = trackGeo(new THREE.SphereGeometry(0.024, 8, 8));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.011, 8, 8));
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(socketGeo, socketMat);
    socket.scale.set(1.15, 0.88, 0.5);
    socket.position.set(side * 0.044, 0.015, 0.112);
    headGroup.add(socket);

    const eye = new THREE.Mesh(pupilGeo, mats.ghostEyeMat);
    eye.position.set(side * 0.044, 0.015, 0.121);
    headGroup.add(eye);
  }

  // Long flowing black hair cap + multi-strand curtains draping over shoulders, back, and partially across face!
  const hairCap = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.144, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    hairMat,
  );
  hairCap.position.set(0, 0.014, -0.012);
  hairCap.scale.set(0.92, 1.05, 1.02);
  headGroup.add(hairCap);

  const buildHairLock = (width: number, len: number, curveZ: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(width, len, 2, 6);
    g.translate(0, -len * 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const t = Math.abs(y) / len;
      // Taper strands cleanly at ends + gentle forward/outward wave
      p.setX(i, p.getX(i) * (1.0 - t * 0.55));
      p.setZ(i, p.getZ(i) + Math.sin(t * Math.PI * 1.4) * curveZ + t * curveZ * 0.35);
    }
    g.computeVertexNormals();
    return trackGeo(g);
  };

  const hairCurtains: THREE.Group[] = [];
  // Back long hair curtain (reaches down past waist)
  const backGeo = buildHairLock(0.11, 0.78, -0.055);
  for (let i = -3; i <= 3; i++) {
    const p = new THREE.Group();
    p.position.set(i * 0.042, 0.08, -0.105 + Math.abs(i) * 0.014);
    p.rotation.y = Math.PI + i * 0.14;
    const m = new THREE.Mesh(backGeo, hairMat);
    p.add(m);
    headGroup.add(p);
    hairCurtains.push(p);
  }

  // Side long locks framing cheeks and draping forward over shoulders
  const sideGeo = buildHairLock(0.082, 0.64, 0.04);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const p = new THREE.Group();
      p.position.set(side * (0.105 - k * 0.012), 0.095, 0.04 - k * 0.035);
      p.rotation.y = side * (Math.PI * 0.36 + k * 0.22);
      p.rotation.z = side * -0.06;
      const m = new THREE.Mesh(sideGeo, hairMat);
      p.add(m);
      headGroup.add(p);
      hairCurtains.push(p);
    }
  }

  // Eerie bangs & parted straggling locks draping over her face (leaving ominous crimson eyes visible!)
  const faceStrandGeo = buildHairLock(0.046, 0.32, 0.022);
  const faceOffsets = [-0.072, -0.014, 0.018, 0.068];
  for (let i = 0; i < faceOffsets.length; i++) {
    const p = new THREE.Group();
    p.position.set(faceOffsets[i], 0.115, 0.118);
    p.rotation.x = -0.12;
    p.rotation.z = faceOffsets[i] * -0.7;
    const m = new THREE.Mesh(faceStrandGeo, hairMat);
    p.add(m);
    headGroup.add(p);
    hairCurtains.push(p);
  }

  // 4. Articulated Outstretched Arms & Five-Finger Pale Hands reaching straight forward (+Z)!
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  const handGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.024, 0.085));
  const fingerGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.0085, 0.078, 5));
  fingerGeo.rotateX(Math.PI / 2);
  fingerGeo.translate(0, 0, 0.039);
  const thumbGeo = trackGeo(new THREE.CylinderGeometry(0.0065, 0.009, 0.056, 5));
  thumbGeo.rotateX(Math.PI / 2);
  thumbGeo.translate(0, 0, 0.028);

  const buildOutstretchedArm = (target: THREE.Group, side: -1 | 1) => {
    target.position.set(side * 0.225, 1.24, 0.04);

    // Torn puffed linen sleeve
    const sleeve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.088, 0.24, 10)),
      dressMat,
    );
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, 0.11);
    target.add(sleeve);

    // Slender pale upper arm
    const upper = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.034, 0.04, 0.28, 9)),
      skinMat,
    );
    upper.rotation.x = Math.PI / 2;
    upper.position.set(0, 0, 0.18);
    upper.castShadow = true;
    target.add(upper);

    // Forearm group reaching straight forward (+Z)
    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, 0, 0.3);
    const forearm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.026, 0.033, 0.28, 9)),
      skinMat,
    );
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, 0, 0.14);
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    // Reaching five-finger pale hand (fingers slightly curled forward like grasping!)
    const hand = new THREE.Group();
    hand.position.set(0, 0.005, 0.29);
    const palm = new THREE.Mesh(handGeo, skinMat);
    palm.rotation.z = side * 0.12;
    palm.position.z = 0.042;
    hand.add(palm);

    // 4 grasping fingers reaching forward
    for (let f = 0; f < 4; f++) {
      const fg = new THREE.Mesh(fingerGeo, skinMat);
      fg.position.set((f - 1.5) * 0.0175, -0.002 + (f === 1 || f === 2 ? 0.004 : 0), 0.075);
      fg.rotation.x = 0.22 + f * 0.04; // eerie reaching curl downward
      fg.rotation.y = (f - 1.5) * -0.09;
      hand.add(fg);
    }
    // Thumb angled inward
    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.position.set(-side * 0.035, -0.006, 0.038);
    thumb.rotation.y = -side * 0.55;
    thumb.rotation.x = 0.18;
    hand.add(thumb);

    forearmPivot.add(hand);
    target.add(forearmPivot);
    body.add(target);
  };

  buildOutstretchedArm(armL, -1);
  buildOutstretchedArm(armR, 1);

  // Subtle shoulder crimson rim glow so silhouette pops eerily through whitish-red fog
  const auraLight = new THREE.PointLight(0xdc2626, 1.35, 7.5, 2.0);
  auraLight.position.set(0, 1.25, 0.35);
  body.add(auraLight);

  // Scale slightly taller than a child for imposing dread across the clearing
  group.scale.setScalar(1.38);

  // Generous invisible Layer 1 hit proxy spanning her torso + head + outstretched arms
  const hitProxy = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.56, 1.05, 8, 12)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitProxy.position.set(0, 0.96, 0.12);
  hitProxy.layers.set(1);
  group.add(hitProxy);

  return {
    group,
    hitProxy,
    setGhostPhase: (opacity, spectralFlash) => {
      const op = THREE.MathUtils.clamp(opacity, 0.08, 1.0);
      dressMat.opacity = op;
      skinMat.opacity = op;
      hairMat.opacity = op;
      dressMat.emissive.setHex(spectralFlash > 0.05 ? 0xe0f2fe : 0x000000);
      dressMat.emissiveIntensity = spectralFlash * 1.6;
      skinMat.emissive.setHex(spectralFlash > 0.05 ? 0xfecdd3 : 0x1c1416);
      skinMat.emissiveIntensity = 0.22 + spectralFlash * 1.9;
      auraLight.color.setHex(spectralFlash > 0.2 ? 0xe0f2fe : 0xdc2626);
      auraLight.intensity = 1.35 + spectralFlash * 6.5;
      shadowMat.opacity = 0.72 * op;
    },
    updateAnim: (elapsed, fearIntensity, lunge) => {
      // Unnatural gliding/shuffling advance with slight ominous bob
      body.position.y = Math.sin(elapsed * (3.2 + fearIntensity * 2.5)) * 0.045 + lunge * 0.18;
      body.rotation.z = Math.sin(elapsed * 2.1) * (0.045 + fearIntensity * 0.03);
      body.rotation.x = 0.08 + lunge * 0.38;

      // Eerie head tilt + sporadic horror twitch!
      const twitchWindow = Math.sin(elapsed * 5.7) * Math.sin(elapsed * 13.3);
      const twitch = twitchWindow > 0.86 ? (twitchWindow - 0.86) * 2.8 : 0;
      headPivot.rotation.z = 0.18 + Math.sin(elapsed * 1.4) * 0.09 + twitch;
      headPivot.rotation.x = -0.05 + lunge * -0.18 + Math.cos(elapsed * 2.6) * 0.05;

      // Outstretched trembling arms reaching straight forward toward the player (+Z)
      const reachShake = Math.sin(elapsed * 17.0) * 0.018 * (0.35 + fearIntensity);
      armL.rotation.x = -0.04 + Math.sin(elapsed * 2.8) * 0.04 + reachShake - lunge * 0.25;
      armL.rotation.y = 0.06 + Math.cos(elapsed * 1.9) * 0.035;
      armR.rotation.x = -0.04 + Math.cos(elapsed * 2.9) * 0.04 - reachShake - lunge * 0.25;
      armR.rotation.y = -0.06 + Math.sin(elapsed * 2.0) * 0.035;

      // Flowing wind-blown black hair & tattered dress hem
      for (let i = 0; i < hairCurtains.length; i++) {
        const h = hairCurtains[i];
        h.rotation.x = (h.position.z > 0.06 ? -0.1 : 0.08) + Math.sin(elapsed * 3.1 + i * 0.7) * (0.09 + fearIntensity * 0.08);
      }
      for (let i = 0; i < hemStrips.length; i++) {
        const st = hemStrips[i];
        st.rotation.x = 0.12 + Math.sin(elapsed * 4.2 + i * 0.85) * 0.14;
      }

      // Rotating eerie reddish-white ground mist pool
      for (let i = 0; i < mistRings.length; i++) {
        mistRings[i].rotation.z = elapsed * (i % 2 === 0 ? 0.16 : -0.12) + i * 1.1;
      }

      auraLight.intensity = 1.0 + fearIntensity * 2.2 + Math.sin(elapsed * 7.5) * 0.28 + lunge * 3.5;
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };
}
