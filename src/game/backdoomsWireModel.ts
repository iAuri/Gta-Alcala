import * as THREE from 'three';

export type WireAnimState =
  | 'idle'
  | 'patrol'
  | 'search'
  | 'detect'
  | 'chase'
  | 'attack'
  | 'locker_check'
  | 'kill'
  | 'emerge';

export type WireEntityRig = {
  root: THREE.Group;
  updateAnim: (dt: number, elapsed: number, state: WireAnimState, speedNorm: number) => void;
  setAlertGlow: (alert01: number) => void;
  setVocalPulse: (vocal01: number) => void;
  dispose: () => void;
};

/**
 * Generates striated wet obsidian-iron wire PBR textures so fluorescent lights
 * catch unsettling glistening highlights across the creature's tangled tendrils.
 */
function makeWireMaterialTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#0f0e0c';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 64; i++) {
    const y = (i / 64) * size;
    const tone = 12 + Math.floor(Math.random() * 24);
    ctx.strokeStyle = `rgb(${tone + 4}, ${tone + 2}, ${tone})`;
    ctx.lineWidth = 2 + Math.random() * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      size * 0.3,
      y + (Math.random() - 0.5) * 14,
      size * 0.7,
      y + (Math.random() - 0.5) * 14,
      size,
      y,
    );
    ctx.stroke();

    const bv = 90 + Math.floor(Math.random() * 140);
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.lineWidth = 2;
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 1);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 1);

  return { map, bumpMap };
}

/**
 * Second independent BackDooms monster ("El Alambre") built faithfully from the
 * user's reference photo (image_6f991c27.png): towering ~3.15 m crooked skeletal
 * black-wire entity with looped crown head, eerie asymmetric pinhole eyes, hunched
 * rib-wire torso, long trailing tendril arms, and double-kinked spindly legs.
 */
export function createWireEntityModel(): WireEntityRig {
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

  const wt = makeWireMaterialTextures();
  extraTex.push(wt.map, wt.bumpMap);

  const wireMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wt.map,
      bumpMap: wt.bumpMap,
      bumpScale: 0.04,
      roughness: 0.34,
      metalness: 0.68,
    }),
  );

  const boneWireMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x26211c,
      roughness: 0.42,
      metalness: 0.54,
    }),
  );

  const eyeMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8d6,
      emissive: 0xfef08a,
      emissiveIntensity: 2.2,
      roughness: 0.1,
    }),
  );

  const shadowDisc = new THREE.Mesh(
    regGeo(new THREE.CircleGeometry(0.62, 20)),
    regMat(
      new THREE.MeshBasicMaterial({
        color: 0x050504,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    ),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const makeTube = (
    pts: Array<[number, number, number]>,
    radius: number,
    mat: THREE.Material = wireMat,
    tubularSegs = 20,
  ) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const mesh = new THREE.Mesh(
      regGeo(new THREE.TubeGeometry(curve, tubularSegs, radius, 6, false)),
      mat,
    );
    mesh.castShadow = true;
    return mesh;
  };

  // Pelvis pivot elevated very high for towering gaunt proportions
  const body = new THREE.Group();
  body.position.y = 1.62;
  root.add(body);

  // Twisted crooked S-curved spine & torso bundle
  const spineGroup = new THREE.Group();
  body.add(spineGroup);

  spineGroup.add(
    makeTube(
      [
        [0, -0.08, 0],
        [0.06, 0.24, -0.05],
        [-0.08, 0.56, 0.04],
        [0.04, 0.88, -0.04],
        [0, 1.18, 0.06],
      ],
      0.046,
    ),
  );
  // Entwined companion tendon coil wrapping around main spine
  spineGroup.add(
    makeTube(
      [
        [-0.05, 0, 0.04],
        [-0.08, 0.34, 0.06],
        [0.09, 0.62, -0.05],
        [-0.06, 0.94, 0.07],
        [0.02, 1.16, 0.02],
      ],
      0.026,
      boneWireMat,
    ),
  );

  // Wide jagged hunched wire shoulders (iconic horizontal bar silhouette from reference photo!)
  spineGroup.add(
    makeTube(
      [
        [-0.58, 1.12, -0.02],
        [-0.28, 1.21, 0.07],
        [0.02, 1.18, 0.04],
        [0.32, 1.22, -0.03],
        [0.62, 1.1, 0.04],
      ],
      0.04,
      wireMat,
      24,
    ),
  );
  spineGroup.add(
    makeTube(
      [
        [-0.52, 1.05, 0.05],
        [-0.2, 1.13, -0.04],
        [0.16, 1.12, 0.09],
        [0.54, 1.03, -0.02],
      ],
      0.024,
      boneWireMat,
    ),
  );

  // Sparse asymmetric protruding rib-cage loops
  for (let i = 0; i < 3; i++) {
    const ry = 0.56 + i * 0.17;
    const rx = 0.22 + i * 0.05;
    spineGroup.add(
      makeTube(
        [
          [-0.04, ry, -0.03],
          [-rx, ry + 0.02, 0.07],
          [-rx * 0.45, ry - 0.04, 0.16],
        ],
        0.017,
        boneWireMat,
        12,
      ),
    );
    spineGroup.add(
      makeTube(
        [
          [0.04, ry - 0.03, -0.02],
          [rx, ry + 0.04, 0.04],
          [rx * 0.48, ry - 0.05, 0.15],
        ],
        0.017,
        boneWireMat,
        12,
      ),
    );
  }

  // Hanging loose wire strands swaying under torso
  for (const sx of [-0.14, 0.12]) {
    spineGroup.add(
      makeTube(
        [
          [sx, 0.48, 0.06],
          [sx * 1.4, 0.2, 0.1],
          [sx * 1.1, -0.14, 0.02],
        ],
        0.012,
        boneWireMat,
        10,
      ),
    );
  }

  // ---------------------------------------------------------------------------
  // COILED HOLLOW CROWN HEAD (distinct silhouette matching reference photo!)
  // ---------------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0.02, 1.24, 0.08);
  spineGroup.add(headGroup);

  // Horizontal looped wire neck collar halo (very prominent in the photo!)
  const collarTorus = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.32, 0.028, 7, 24)),
    wireMat,
  );
  collarTorus.rotation.x = Math.PI * 0.48;
  collarTorus.rotation.y = 0.14;
  collarTorus.scale.set(1.25, 0.85, 1.0);
  collarTorus.position.set(0, 0.05, 0);
  headGroup.add(collarTorus);

  // Upper coiled wire crown shell
  const crownMain = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.24, 0.045, 8, 22)),
    wireMat,
  );
  crownMain.position.set(0, 0.24, 0);
  crownMain.rotation.x = Math.PI * 0.44;
  crownMain.scale.set(1.12, 0.88, 1.35);
  headGroup.add(crownMain);

  const crownTop = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.18, 0.036, 7, 18)),
    boneWireMat,
  );
  crownTop.position.set(-0.02, 0.36, -0.02);
  crownTop.rotation.x = Math.PI * 0.56;
  crownTop.rotation.z = 0.3;
  headGroup.add(crownTop);

  // Solid dark inner knot inside the coiled wire crown (gives creepy readable head mass!)
  const headCore = new THREE.Mesh(
    regGeo(new THREE.IcosahedronGeometry(0.175, 1)),
    regMat(new THREE.MeshStandardMaterial({ color: 0x070605, roughness: 0.72, metalness: 0.35 })),
  );
  headCore.scale.set(1.15, 0.85, 1.05);
  headCore.position.set(0, 0.26, 0.02);
  headGroup.add(headCore);

  // Asymmetric glowing pinhole eyes peering from between the black wire coils
  const leftEye = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.026, 10, 8)), eyeMat);
  leftEye.position.set(-0.075, 0.265, 0.19);
  const rightEye = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.019, 10, 8)), eyeMat);
  rightEye.position.set(0.088, 0.245, 0.185);
  headGroup.add(leftEye, rightEye);

  // Hinged split wire mandible jaw that snaps open during shriek/attack
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.15, 0.1);
  headGroup.add(jawPivot);
  jawPivot.add(
    makeTube(
      [
        [-0.12, 0, -0.02],
        [-0.08, -0.09, 0.11],
        [0, -0.14, 0.14],
        [0.08, -0.09, 0.11],
        [0.12, 0, -0.02],
      ],
      0.018,
      wireMat,
      14,
    ),
  );
  // Jagged inner teeth wires
  for (let tx = -2; tx <= 2; tx++) {
    const spike = new THREE.Mesh(
      regGeo(new THREE.ConeGeometry(0.008, 0.06, 4)),
      eyeMat,
    );
    spike.position.set(tx * 0.032, -0.04, 0.11);
    jawPivot.add(spike);
  }

  // ---------------------------------------------------------------------------
  // LONG TRAILING TENDRIL ARMS (touching near knees/floor when idle!)
  // ---------------------------------------------------------------------------
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.56, 1.09, 0);
    spineGroup.add(shoulder);

    shoulder.add(
      makeTube(
        [
          [0, 0, 0],
          [side * 0.09, -0.42, 0.05],
          [side * 0.02, -0.92, -0.03],
        ],
        0.024,
      ),
    );
    shoulder.add(
      makeTube(
        [
          [side * 0.03, -0.06, 0.04],
          [side * -0.03, -0.48, 0.09],
          [side * 0.05, -0.92, 0.02],
        ],
        0.013,
        boneWireMat,
      ),
    );

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.02, -0.92, 0);
    shoulder.add(elbow);

    elbow.add(
      makeTube(
        [
          [0, 0, 0],
          [side * 0.06, -0.48, 0.12],
          [side * -0.02, -0.98, 0.22],
        ],
        0.019,
      ),
    );
    // Split 3-claw wire hand reaching forward
    for (let f = -1; f <= 1; f++) {
      elbow.add(
        makeTube(
          [
            [side * -0.02, -0.96, 0.22],
            [side * -0.02 + f * 0.08, -1.16, 0.28],
            [side * -0.02 + f * 0.12, -1.32, 0.36],
          ],
          0.011,
          boneWireMat,
          8,
        ),
      );
    }

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ---------------------------------------------------------------------------
  // CROOKED DOUBLE-KINKED SPINDLY LEGS (matching photo stance!)
  // ---------------------------------------------------------------------------
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.14, -0.02, 0);
    body.add(hip);

    hip.add(
      makeTube(
        [
          [0, 0, 0],
          [side * 0.18, -0.34, 0.08],
          [side * 0.12, -0.78, -0.04],
        ],
        0.032,
      ),
    );
    hip.add(
      makeTube(
        [
          [side * 0.04, -0.02, -0.03],
          [side * 0.11, -0.4, -0.08],
          [side * 0.15, -0.78, 0.02],
        ],
        0.014,
        boneWireMat,
      ),
    );

    const knee = new THREE.Group();
    knee.position.set(side * 0.12, -0.78, -0.02);
    hip.add(knee);

    knee.add(
      makeTube(
        [
          [0, 0, 0],
          [side * 0.07, -0.42, 0.09],
          [side * 0.03, -0.84, 0.02],
        ],
        0.026,
      ),
    );
    // Splayed tripod wire foot gripping carpet
    for (const fx of [-0.14, 0, 0.14]) {
      knee.add(
        makeTube(
          [
            [side * 0.03, -0.82, 0.02],
            [side * 0.03 + fx, -0.84, 0.18],
          ],
          0.013,
          wireMat,
          6,
        ),
      );
    }

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Subtle sickly pale-amber rim glow so the black wire silhouette pops in dark halls
  const aura = new THREE.PointLight(0xfde68a, 1.35, 5.2, 2.0);
  aura.position.set(0, 2.4, 0.5);
  root.add(aura);

  // Towering ~3.15 m crooked Backrooms threat
  root.scale.setScalar(1.02);

  let stridePhase = 0;
  let curAlert = 0;
  let vocalPulse = 0;
  const damp = THREE.MathUtils.damp;

  const setAlertGlow = (alert01: number) => {
    curAlert = Math.max(0, Math.min(1, alert01));
    eyeMat.emissive.setHex(curAlert > 0.55 ? 0xfb923c : 0xfef08a);
    eyeMat.emissiveIntensity = 1.9 + curAlert * 3.0;
    aura.color.setHex(curAlert > 0.55 ? 0xf97316 : 0xfde68a);
    aura.intensity = 1.2 + curAlert * 2.0;
  };

  const setVocalPulse = (vocal01: number) => {
    vocalPulse = Math.max(0, Math.min(1, vocal01));
  };

  const updateAnim = (dt: number, elapsed: number, state: WireAnimState, speedNorm: number) => {
    const isMoving = state === 'patrol' || state === 'chase';
    const pace = state === 'chase' ? 12.2 : state === 'patrol' ? 5.6 : 1.2;
    if (isMoving) stridePhase += dt * pace * Math.max(0.5, speedNorm);

    // Jerky, unnatural twitch pulse (stop-motion feel!)
    const twitch = Math.sin(elapsed * 23) * Math.sin(elapsed * 7.7) > 0.72 ? 1 : 0;

    let spinePitch = 0.08;
    let spineRoll = Math.sin(elapsed * 1.4) * 0.05;
    let headYaw = Math.sin(elapsed * 2.1) * 0.14 + twitch * 0.24;
    let headRoll = Math.sin(elapsed * 1.9) * 0.16 - twitch * 0.22;
    let lHipX = 0;
    let rHipX = 0;
    let lKneeX = 0.06;
    let rKneeX = 0.06;
    let lArmX = -0.14;
    let rArmX = -0.06;
    let lArmZ = -0.12;
    let rArmZ = 0.12;
    let jawOpen = 0.08 + twitch * 0.18;
    let bodyY = 1.62;

    if (state === 'patrol') {
      const s = Math.sin(stridePhase);
      const c = Math.cos(stridePhase);
      bodyY = 1.62 + Math.abs(c) * 0.08;
      spinePitch = 0.14;
      spineRoll = s * 0.1;
      lHipX = s * 0.5;
      rHipX = -s * 0.5;
      lKneeX = Math.max(0.05, -c * 0.48 + 0.12);
      rKneeX = Math.max(0.05, c * 0.48 + 0.12);
      lArmX = -s * 0.22 - 0.16;
      rArmX = s * 0.24 - 0.1;
      lArmZ = -0.18;
      rArmZ = 0.18;
    } else if (state === 'search') {
      headYaw = Math.sin(elapsed * 2.8) * 0.95 + twitch * 0.2;
      headRoll = Math.cos(elapsed * 2.4) * 0.34;
      spineRoll = Math.sin(elapsed * 1.3) * 0.16;
      spinePitch = 0.24;
      lArmX = -0.45;
      rArmX = -0.35;
      lArmZ = -0.32;
      rArmZ = 0.32;
      jawOpen = 0.22;
    } else if (state === 'detect') {
      bodyY = 1.68;
      spinePitch = -0.12;
      headRoll = 0.42 * (twitch ? -1 : 1);
      lArmX = -0.9;
      rArmX = -0.9;
      lArmZ = -0.78;
      rArmZ = 0.78;
      jawOpen = 0.72;
    } else if (state === 'locker_check') {
      const tap = Math.sin(elapsed * 9.5);
      spinePitch = 0.38;
      headRoll = -0.32 + tap * 0.12;
      lArmX = -1.15 + tap * 0.18;
      rArmX = -1.28 - tap * 0.22;
      jawOpen = 0.32;
    } else if (state === 'chase') {
      const s = Math.sin(stridePhase);
      const c = Math.cos(stridePhase);
      bodyY = 1.54 + Math.abs(c) * 0.14;
      spinePitch = 0.34;
      spineRoll = s * 0.18 + twitch * 0.12;
      headRoll = -s * 0.22 + twitch * 0.26;
      lHipX = s * 0.82;
      rHipX = -s * 0.82;
      lKneeX = Math.max(0.08, -c * 0.76 + 0.24);
      rKneeX = Math.max(0.08, c * 0.76 + 0.24);
      lArmX = -1.05 + s * 0.36;
      rArmX = -1.05 - s * 0.36;
      lArmZ = -0.36;
      rArmZ = 0.36;
      jawOpen = 0.52 + Math.abs(Math.sin(elapsed * 14)) * 0.26;
    } else if (state === 'attack' || state === 'kill') {
      const lash = Math.sin(elapsed * 18);
      spinePitch = 0.48;
      headRoll = lash * 0.35;
      lArmX = -1.65 + lash * 0.42;
      rArmX = -1.75 - lash * 0.42;
      lArmZ = -0.55;
      rArmZ = 0.55;
      jawOpen = 0.84;
    }

    jawOpen = Math.min(0.92, jawOpen + vocalPulse * 0.36);

    body.position.y = damp(body.position.y, bodyY, 12, dt);
    spineGroup.rotation.x = damp(spineGroup.rotation.x, spinePitch, 11, dt);
    spineGroup.rotation.z = damp(spineGroup.rotation.z, spineRoll, 11, dt);
    headGroup.rotation.y = damp(headGroup.rotation.y, headYaw, 18, dt);
    headGroup.rotation.z = damp(headGroup.rotation.z, headRoll, 18, dt);
    jawPivot.rotation.x = damp(jawPivot.rotation.x, jawOpen, 18, dt);

    leftLeg.hip.rotation.x = damp(leftLeg.hip.rotation.x, lHipX, 12, dt);
    rightLeg.hip.rotation.x = damp(rightLeg.hip.rotation.x, rHipX, 12, dt);
    leftLeg.knee.rotation.x = damp(leftLeg.knee.rotation.x, lKneeX, 12, dt);
    rightLeg.knee.rotation.x = damp(rightLeg.knee.rotation.x, rKneeX, 12, dt);

    leftArm.shoulder.rotation.x = damp(leftArm.shoulder.rotation.x, lArmX, 12, dt);
    rightArm.shoulder.rotation.x = damp(rightArm.shoulder.rotation.x, rArmX, 12, dt);
    leftArm.shoulder.rotation.z = damp(leftArm.shoulder.rotation.z, lArmZ, 12, dt);
    rightArm.shoulder.rotation.z = damp(rightArm.shoulder.rotation.z, rArmZ, 12, dt);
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
