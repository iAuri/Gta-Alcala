import * as THREE from 'three';
import type { HuntingMaterialLibrary } from './huntingPBR3D.ts';

export interface HuntAnimalRig {
  slug: string;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  isAerial: boolean;
  updateAnim: (elapsed: number, speedNorm: number, spooked: boolean) => void;
  dispose: () => void;
}

interface LimbRefs {
  fl?: THREE.Object3D;
  fr?: THREE.Object3D;
  bl?: THREE.Object3D;
  br?: THREE.Object3D;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  head?: THREE.Object3D;
  tail?: THREE.Object3D;
  body?: THREE.Object3D;
  glowHalo?: THREE.Object3D;
}

/** Utility: attaches a pair of sculpted multi-tine deer antlers (shared across red deer, albino stag, forest spirit). */
function addAntlers(
  parent: THREE.Object3D,
  mat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  scale = 1,
) {
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.022 * scale, 0.036 * scale, 0.85 * scale, 7)),
      mat,
    );
    beam.position.set(side * 0.24 * scale, 0.36 * scale, -0.05 * scale);
    beam.rotation.z = side * -0.45;
    beam.rotation.x = -0.22;
    parent.add(beam);

    // Brow tine
    const tine1 = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.024 * scale, 0.28 * scale, 6)),
      mat,
    );
    tine1.position.set(side * 0.16 * scale, 0.18 * scale, 0.12 * scale);
    tine1.rotation.x = 1.05;
    parent.add(tine1);

    // Royal crown tines
    for (let k = 0; k < 3; k++) {
      const tk = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.022 * scale, (0.34 - k * 0.04) * scale, 6)),
        mat,
      );
      tk.position.set(
        side * (0.36 + k * 0.09) * scale,
        (0.56 + (k === 1 ? 0.12 : 0.02)) * scale,
        (-0.08 + (k - 1) * 0.12) * scale,
      );
      tk.rotation.z = side * (-0.18 - k * 0.24);
      tk.rotation.x = -0.15 + k * 0.2;
      parent.add(tk);
    }
  }
}

/** Shared builder for anatomical quadruped rigs (tailored per species). */
function buildQuadruped(
  mats: HuntingMaterialLibrary,
  slug: string,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  cfg: {
    bodyMat: THREE.Material;
    accentMat?: THREE.Material;
    eyeMat?: THREE.Material;
    legMat?: THREE.Material;
    bodyLen: number;
    bodyRad: number;
    chestScale?: number;
    legH: number;
    legRad: number;
    neckLen: number;
    neckPitch: number;
    headRad: number;
    snoutLen: number;
    earH: number;
    earRad?: number;
    earSpread?: number;
    earBack?: number;
    tailLen: number;
    tailRad: number;
    tailPitch?: number;
    hasAntlers?: boolean;
    antlerMat?: THREE.Material;
    antlerScale?: number;
    hasTusks?: boolean;
    hasLynxRuffs?: boolean;
    hasBearHump?: boolean;
    hasHooves?: boolean;
    isHopper?: boolean;
    scale: number;
    hitRadius: number;
    spiritHalo?: boolean;
  },
): { group: THREE.Group; limbs: LimbRefs; hitProxy: THREE.Mesh } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = cfg.legH + cfg.bodyRad * 0.72;
  group.add(body);

  // Primary sculpted barrel torso (facing +Z locally)
  const torso = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(cfg.bodyRad, cfg.bodyLen, 6, 12)),
    cfg.bodyMat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(0.92, 1.0, cfg.chestScale ?? 1.04);
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Haunch & chest muscle mass for realistic anatomical silhouette
  const chest = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(cfg.bodyRad * 1.04, 12, 10)),
    cfg.accentMat ?? cfg.bodyMat,
  );
  chest.scale.set(0.9, 1.08, 1.05);
  chest.position.set(0, -cfg.bodyRad * 0.06, cfg.bodyLen * 0.42);
  chest.castShadow = true;
  body.add(chest);

  if (cfg.hasBearHump) {
    const hump = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(cfg.bodyRad * 0.86, 10, 8)),
      cfg.bodyMat,
    );
    hump.scale.set(0.95, 0.78, 1.15);
    hump.position.set(0, cfg.bodyRad * 0.62, cfg.bodyLen * 0.35);
    hump.castShadow = true;
    body.add(hump);
  }

  // Articulated Neck + Head Group
  const headPivot = new THREE.Group();
  headPivot.position.set(0, cfg.bodyRad * 0.32, cfg.bodyLen * 0.56);
  body.add(headPivot);

  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(cfg.headRad * 0.78, cfg.bodyRad * 0.72, cfg.neckLen, 10)),
    cfg.bodyMat,
  );
  neck.rotation.x = cfg.neckPitch;
  neck.position.set(0, Math.cos(cfg.neckPitch) * cfg.neckLen * 0.44, Math.sin(cfg.neckPitch) * cfg.neckLen * 0.44);
  neck.castShadow = true;
  headPivot.add(neck);

  const head = new THREE.Group();
  head.position.set(0, Math.cos(cfg.neckPitch) * cfg.neckLen * 0.85, Math.sin(cfg.neckPitch) * cfg.neckLen * 0.85);
  headPivot.add(head);

  const cranium = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(cfg.headRad, 12, 10)),
    cfg.bodyMat,
  );
  cranium.scale.set(0.94, 0.92, 1.12);
  cranium.castShadow = true;
  head.add(cranium);

  // Snout / Muzzle + Dark Nose Tip
  const snout = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(cfg.headRad * 0.62, cfg.snoutLen, 9)),
    cfg.accentMat && slug === 'zorro-comun' ? mats.furCreamMat : cfg.bodyMat,
  );
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -cfg.headRad * 0.14, cfg.headRad * 0.78 + cfg.snoutLen * 0.38);
  snout.castShadow = true;
  head.add(snout);

  const nose = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(cfg.headRad * 0.22, 10, 8)),
    mats.noseWetMat,
  );
  nose.scale.set(1.12, 0.85, 0.92);
  nose.position.set(0, -cfg.headRad * 0.12, cfg.headRad * 0.82 + cfg.snoutLen * 0.86);
  head.add(nose);

  // Eyes (bright amber / dark glossy / crimson spirit)
  const eyeGeo = trackGeo(new THREE.SphereGeometry(cfg.headRad * 0.16, 8, 6));
  const eMat = cfg.eyeMat ?? mats.eyeDarkMat;
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eMat);
    eye.position.set(side * cfg.headRad * 0.56, cfg.headRad * 0.24, cfg.headRad * 0.72);
    head.add(eye);
  }

  // Ears with subtle inner cavity shading
  const earGeo = trackGeo(new THREE.ConeGeometry(cfg.earRad ?? cfg.headRad * 0.32, cfg.earH, 7));
  const innerEarGeo = trackGeo(new THREE.ConeGeometry((cfg.earRad ?? cfg.headRad * 0.32) * 0.56, cfg.earH * 0.72, 6));
  const innerEarMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2a26, roughness: 0.92 }));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, slug === 'zorro-comun' || slug === 'lince-iberico' ? mats.furFoxDarkMat : cfg.bodyMat);
    ear.position.set(
      side * (cfg.earSpread ?? cfg.headRad * 0.58),
      cfg.headRad * 0.76 + cfg.earH * 0.3,
      -(cfg.earBack ?? 0.02) * cfg.headRad,
    );
    ear.rotation.z = side * -0.22;
    ear.rotation.x = cfg.isHopper ? -0.58 : -0.18;
    const inner = new THREE.Mesh(innerEarGeo, innerEarMat);
    inner.position.set(0, -cfg.earH * 0.04, (cfg.earRad ?? cfg.headRad * 0.32) * 0.42);
    ear.add(inner);
    head.add(ear);
  }

  if (cfg.hasLynxRuffs) {
    for (const side of [-1, 1]) {
      const ruff = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(cfg.headRad * 0.42, cfg.headRad * 0.85, 6)),
        mats.furCreamMat,
      );
      ruff.position.set(side * cfg.headRad * 0.82, -cfg.headRad * 0.18, cfg.headRad * 0.25);
      ruff.rotation.z = side * -1.15;
      head.add(ruff);
    }
  }

  if (cfg.hasTusks) {
    for (const side of [-1, 1]) {
      const tusk = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(cfg.headRad * 0.14, cfg.headRad * 0.82, 6)),
        mats.tuskMat,
      );
      tusk.position.set(side * cfg.headRad * 0.44, -cfg.headRad * 0.32, cfg.headRad * 0.96 + cfg.snoutLen * 0.45);
      tusk.rotation.x = 0.7;
      tusk.rotation.z = side * -0.35;
      head.add(tusk);
    }
  }

  if (cfg.hasAntlers) {
    addAntlers(head, cfg.antlerMat ?? mats.antlerMat, trackGeo, cfg.antlerScale ?? 1);
  }

  let glowHalo: THREE.Object3D | undefined;
  if (cfg.spiritHalo) {
    const halo = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(cfg.bodyRad * 1.65, 0.032, 8, 28)),
      mats.spiritEmberMat,
    );
    halo.position.set(0, 0.38, 0);
    halo.rotation.x = Math.PI / 2;
    body.add(halo);
    glowHalo = halo;
  }

  // Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, cfg.bodyRad * 0.12, -cfg.bodyLen * 0.56);
  const tailGeo = trackGeo(new THREE.CapsuleGeometry(cfg.tailRad, cfg.tailLen, 5, 8));
  const tailMesh = new THREE.Mesh(tailGeo, cfg.bodyMat);
  tailMesh.rotation.x = cfg.tailPitch ?? -Math.PI * 0.38;
  tailMesh.position.set(
    0,
    Math.cos(cfg.tailPitch ?? -Math.PI * 0.38) * -cfg.tailLen * 0.45,
    Math.sin(cfg.tailPitch ?? -Math.PI * 0.38) * cfg.tailLen * 0.45,
  );
  tailPivot.add(tailMesh);
  if (slug === 'zorro-comun' || slug === 'conejo-monte' || slug === 'aurora-zorro') {
    const tip = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(cfg.tailRad * 1.15, 8, 6)),
      slug === 'aurora-zorro' ? mats.fireflyGlowMat : mats.furCreamMat,
    );
    tip.position.copy(tailMesh.position).add(new THREE.Vector3(0, cfg.tailLen * 0.4, -cfg.tailLen * 0.36));
    if (slug === 'conejo-monte') tip.position.set(0, 0.04, -0.08);
    tailPivot.add(tip);
  }
  body.add(tailPivot);

  // Articulated 4 Legs grounded cleanly at y = 0!
  const makeLeg = (lx: number, lz: number, backBoost = 1.0) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, cfg.legH, lz);
    const upper = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(cfg.legRad * 1.25 * backBoost, cfg.legRad * 0.85, cfg.legH * 0.96, 8)),
      cfg.legMat ?? cfg.bodyMat,
    );
    upper.position.y = -cfg.legH * 0.48;
    upper.castShadow = true;
    pivot.add(upper);

    if (cfg.hasHooves) {
      const hoof = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(cfg.legRad * 0.82, cfg.legRad * 1.02, cfg.legH * 0.16, 8)),
        mats.hoofMat,
      );
      hoof.position.y = -cfg.legH * 0.92;
      pivot.add(hoof);
    }
    group.add(pivot);
    return pivot;
  };

  const legX = cfg.bodyRad * 0.62;
  const frontZ = cfg.bodyLen * 0.44;
  const backZ = -cfg.bodyLen * 0.44;
  const fl = makeLeg(-legX, frontZ, 1.0);
  const fr = makeLeg(legX, frontZ, 1.0);
  const bl = makeLeg(-legX, backZ, cfg.isHopper ? 1.45 : 1.15);
  const br = makeLeg(legX, backZ, cfg.isHopper ? 1.45 : 1.15);

  // Grounded soft contact shadow disc beneath quadruped for unmistakable floor contact
  const contactMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: mats.contactShadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(cfg.bodyRad * 3.1, cfg.bodyLen * 2.2)),
    contactMat,
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.03, 0);
  group.add(contactShadow);

  group.scale.setScalar(cfg.scale);

  // Invisible hit proxy sphere on Layer 1 for crisp, reliable raycast shooting
  const proxyGeo = trackGeo(new THREE.SphereGeometry(cfg.hitRadius, 10, 8));
  const hitProxy = new THREE.Mesh(
    proxyGeo,
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitProxy.position.set(0, (cfg.legH + cfg.bodyRad) * 0.88, 0.08);
  hitProxy.layers.set(1);
  group.add(hitProxy);

  return { group, limbs: { fl, fr, bl, br, head: headPivot, tail: tailPivot, body, glowHalo }, hitProxy };
}

/** Shared builder for birds (partridge, eagle owl, imperial eagle) with articulated flapping wings. */
function buildBird(
  mats: HuntingMaterialLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  cfg: {
    bodyMat: THREE.Material;
    wingMat: THREE.Material;
    wingTipMat: THREE.Material;
    headMat: THREE.Material;
    eyeMat: THREE.Material;
    span: number;
    bodyLen: number;
    bodyRad: number;
    hasTufts?: boolean;
    scale: number;
    hitRadius: number;
  },
): { group: THREE.Group; limbs: LimbRefs; hitProxy: THREE.Mesh } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const torso = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(cfg.bodyRad, cfg.bodyLen, 6, 10)),
    cfg.bodyMat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.castShadow = true;
  body.add(torso);

  const head = new THREE.Group();
  head.position.set(0, cfg.bodyRad * 0.55, cfg.bodyLen * 0.62);
  const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(cfg.bodyRad * 0.72, 10, 8)), cfg.headMat);
  const beak = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(cfg.bodyRad * 0.24, cfg.bodyRad * 0.72, 6)), mats.beakMat);
  beak.rotation.x = Math.PI / 2 + 0.16;
  beak.position.set(0, -cfg.bodyRad * 0.1, cfg.bodyRad * 0.8);
  head.add(skull, beak);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(cfg.bodyRad * 0.17, 7, 6)), cfg.eyeMat);
    eye.position.set(side * cfg.bodyRad * 0.42, cfg.bodyRad * 0.16, cfg.bodyRad * 0.54);
    head.add(eye);
    if (cfg.hasTufts) {
      const tuft = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(cfg.bodyRad * 0.18, cfg.bodyRad * 0.65, 5)), cfg.wingMat);
      tuft.position.set(side * cfg.bodyRad * 0.48, cfg.bodyRad * 0.68, 0.02);
      tuft.rotation.z = side * -0.45;
      head.add(tuft);
    }
  }
  body.add(head);

  // Fan tail
  const tail = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(cfg.bodyRad * 0.9, cfg.bodyLen * 0.78, 5)),
    cfg.wingMat,
  );
  tail.rotation.x = -Math.PI / 2;
  tail.scale.set(1.5, 1.0, 0.18);
  tail.position.set(0, 0.02, -cfg.bodyLen * 0.82);
  body.add(tail);

  // Articulated feathered double-segment wings
  const buildWing = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * cfg.bodyRad * 0.7, cfg.bodyRad * 0.25, 0.05);
    const inner = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cfg.span * 0.52, 0.06, cfg.bodyLen * 0.78)),
      cfg.wingMat,
    );
    inner.position.set(side * cfg.span * 0.26, 0, -0.02);
    inner.castShadow = true;
    const outer = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cfg.span * 0.48, 0.045, cfg.bodyLen * 0.54)),
      cfg.wingTipMat,
    );
    outer.position.set(side * cfg.span * 0.72, 0.04, -0.08);
    outer.rotation.y = side * -0.22;
    outer.castShadow = true;
    pivot.add(inner, outer);
    body.add(pivot);
    return pivot;
  };
  const wingL = buildWing(-1);
  const wingR = buildWing(1);

  group.scale.setScalar(cfg.scale);

  const hitProxy = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(cfg.hitRadius, 10, 8)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitProxy.layers.set(1);
  group.add(hitProxy);

  return { group, limbs: { wingL, wingR, head, tail, body }, hitProxy };
}

/** Shared builder for detailed iridescent/glowing insects (beetles, mantis, moth, firefly). */
function buildInsect(
  mats: HuntingMaterialLibrary,
  slug: string,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): { group: THREE.Group; limbs: LimbRefs; hitProxy: THREE.Mesh } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const limbs: LimbRefs = { body };

  if (slug === 'mariposa-nocturna') {
    const thorax = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.16, 0.58, 5, 8)), mats.furFoxDarkMat);
    thorax.rotation.x = Math.PI / 2;
    body.add(thorax);
    const makeMothWing = (side: -1 | 1) => {
      const p = new THREE.Group();
      const upper = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.75, 8)), mats.mothWingMat);
      upper.scale.set(1.2, 0.85, 1);
      upper.position.set(side * 0.72, 0.06, 0.14);
      upper.rotation.x = -Math.PI / 2;
      const lower = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.46, 8)), mats.mothWingMat);
      lower.position.set(side * 0.45, 0.02, -0.35);
      lower.rotation.x = -Math.PI / 2;
      const spot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.16, 10)), mats.eyeAmberMat);
      spot.position.set(side * 0.78, 0.09, 0.14);
      spot.rotation.x = -Math.PI / 2;
      p.add(upper, lower, spot);
      body.add(p);
      return p;
    };
    limbs.wingL = makeMothWing(-1);
    limbs.wingR = makeMothWing(1);
    group.scale.setScalar(1.35);
  } else if (slug === 'luciernaga-astral') {
    const core = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 8)), mats.chitinGoldMat);
    const lantern = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 12, 10)), mats.fireflyGlowMat);
    lantern.position.set(0, -0.05, -0.44);
    const halo = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.42, 0.72, 18)),
      trackMat(new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })),
    );
    halo.position.copy(lantern.position);
    limbs.glowHalo = halo;
    const makeW = (side: -1 | 1) => {
      const p = new THREE.Group();
      const w = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.55, 8)), mats.translucentWingMat);
      w.scale.set(1.25, 0.45, 1);
      w.position.set(side * 0.56, 0.12, 0);
      w.rotation.x = -Math.PI / 2;
      p.add(w);
      body.add(p);
      return p;
    };
    limbs.wingL = makeW(-1);
    limbs.wingR = makeW(1);
    body.add(core, lantern, halo);
    group.scale.setScalar(1.4);
  } else if (slug === 'mantis-orquidea') {
    const abd = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.16, 0.65, 5, 8)), mats.mantisMat);
    abd.rotation.x = Math.PI / 2 + 0.15;
    abd.position.set(0, 0.08, -0.45);
    const thorax = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.65, 7)), mats.mantisMat);
    thorax.rotation.x = 0.65;
    thorax.position.set(0, 0.34, 0.12);
    const head = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 0.18, 3)), mats.mantisMat);
    head.rotation.x = -Math.PI / 2;
    head.position.set(0, 0.64, 0.34);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 6, 5)), mats.eyeAmberMat);
      eye.position.set(side * 0.1, 0.68, 0.38);
      const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.38, 0.06)), mats.mantisMat);
      arm.position.set(side * 0.12, 0.44, 0.36);
      arm.rotation.x = -0.65;
      body.add(eye, arm);
    }
    const wingL = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.9, 0.35)), mats.translucentWingMat);
    wingL.position.set(-0.45, 0.25, -0.15);
    wingL.rotation.x = -Math.PI / 2;
    const wingR = wingL.clone();
    wingR.position.x = 0.45;
    body.add(abd, thorax, head, wingL, wingR);
    limbs.wingL = wingL;
    limbs.wingR = wingR;
    group.scale.setScalar(1.45);
  } else {
    // Jewel Beetle (`escarabajo-dorado`) OR Golden Stag Beetle (`ciervo-volante-oro`)
    const isStag = slug === 'ciervo-volante-oro';
    const mat = isStag ? mats.chitinGoldMat : mats.chitinEmeraldMat;
    const shell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 14, 12)), mat);
    shell.scale.set(0.84, 0.56, 1.32);
    const pronotum = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 12, 10)), mat);
    pronotum.scale.set(0.96, 0.62, 0.8);
    pronotum.position.set(0, 0.03, 0.52);
    body.add(shell, pronotum);

    for (const side of [-1, 1]) {
      const ant = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.015, isStag ? 0.055 : 0.025, isStag ? 0.72 : 0.36, 6)),
        mat,
      );
      ant.position.set(side * (isStag ? 0.2 : 0.14), 0.04, isStag ? 0.92 : 0.78);
      ant.rotation.x = Math.PI / 2;
      ant.rotation.z = side * (isStag ? 0.26 : -0.32);
      body.add(ant);

      for (let l = 0; l < 3; l++) {
        const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.04, 0.045)), mats.eyeDarkMat);
        leg.position.set(side * 0.4, -0.14, -0.22 + l * 0.26);
        leg.rotation.z = side * -0.45;
        body.add(leg);
      }

      const w = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.85, 0.3)), mats.translucentWingMat);
      w.position.set(side * 0.48, 0.22, -0.05);
      w.rotation.x = -Math.PI / 2;
      body.add(w);
      if (side === -1) limbs.wingL = w;
      else limbs.wingR = w;
    }
    group.scale.setScalar(isStag ? 1.55 : 1.35);
  }

  const hitProxy = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.95, 10, 8)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitProxy.layers.set(1);
  group.add(hitProxy);

  return { group, limbs, hitProxy };
}

/**
 * Factory creating a sculpted, articulated, PBR-textured 3D model for ANY of the 19 huntable species!
 */
export function createHuntAnimal3D(
  slug: string,
  mats: HuntingMaterialLibrary,
): HuntAnimalRig {
  const geos: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T) => {
    localMats.push(m);
    return m;
  };

  let built: { group: THREE.Group; limbs: LimbRefs; hitProxy: THREE.Mesh };
  let isAerial = false;
  let isInsect = false;
  let isHopper = false;

  switch (slug) {
    case 'ardilla-roja':
      isHopper = true;
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furSquirrelMat,
        accentMat: mats.furCreamMat,
        bodyLen: 0.48, bodyRad: 0.22, legH: 0.28, legRad: 0.055,
        neckLen: 0.16, neckPitch: 0.25, headRad: 0.16, snoutLen: 0.18,
        earH: 0.14, tailLen: 0.62, tailRad: 0.13, tailPitch: -0.35,
        scale: 1.65, hitRadius: 0.72, isHopper: true,
      });
      break;
    case 'conejo-monte':
      isHopper = true;
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furRabbitMat,
        bodyLen: 0.54, bodyRad: 0.26, legH: 0.34, legRad: 0.068,
        neckLen: 0.16, neckPitch: 0.2, headRad: 0.19, snoutLen: 0.18,
        earH: 0.38, earRad: 0.065, tailLen: 0.14, tailRad: 0.09,
        scale: 1.55, hitRadius: 0.78, isHopper: true,
      });
      break;
    case 'liebre-iberica':
      isHopper = true;
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furHareMat,
        bodyLen: 0.68, bodyRad: 0.26, legH: 0.48, legRad: 0.062,
        neckLen: 0.26, neckPitch: 0.22, headRad: 0.19, snoutLen: 0.22,
        earH: 0.52, earRad: 0.062, tailLen: 0.18, tailRad: 0.07,
        eyeMat: mats.eyeAmberMat, scale: 1.55, hitRadius: 0.85, isHopper: true,
      });
      break;
    case 'zorro-comun':
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furFoxMat,
        accentMat: mats.furCreamMat,
        legMat: mats.furFoxDarkMat,
        eyeMat: mats.eyeAmberMat,
        bodyLen: 0.92, bodyRad: 0.27, legH: 0.52, legRad: 0.065,
        neckLen: 0.32, neckPitch: 0.38, headRad: 0.21, snoutLen: 0.38,
        earH: 0.24, tailLen: 0.72, tailRad: 0.115, tailPitch: -1.18,
        scale: 1.48, hitRadius: 0.95,
      });
      break;
    case 'jabali-iberico':
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furBoarMat,
        bodyLen: 1.18, bodyRad: 0.48, chestScale: 1.15, legH: 0.48, legRad: 0.1,
        neckLen: 0.24, neckPitch: 1.05, headRad: 0.32, snoutLen: 0.42,
        earH: 0.22, tailLen: 0.28, tailRad: 0.045, hasTusks: true, hasHooves: true,
        scale: 1.38, hitRadius: 1.15,
      });
      break;
    case 'lobo-iberico':
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furWolfMat,
        eyeMat: mats.eyeAmberMat,
        bodyLen: 1.18, bodyRad: 0.34, legH: 0.72, legRad: 0.08,
        neckLen: 0.36, neckPitch: 0.52, headRad: 0.25, snoutLen: 0.42,
        earH: 0.26, tailLen: 0.62, tailRad: 0.1, tailPitch: -1.25,
        scale: 1.36, hitRadius: 1.08,
      });
      break;
    case 'ciervo-comun':
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furDeerMat,
        accentMat: mats.furCreamMat,
        bodyLen: 1.36, bodyRad: 0.42, legH: 1.06, legRad: 0.075,
        neckLen: 0.68, neckPitch: 0.25, headRad: 0.24, snoutLen: 0.38,
        earH: 0.3, tailLen: 0.22, tailRad: 0.075, hasAntlers: true, hasHooves: true,
        scale: 1.28, hitRadius: 1.25,
      });
      break;
    case 'ciervo-albino':
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furAlbinoMat,
        accentMat: mats.furAlbinoMat,
        eyeMat: mats.eyeAmberMat,
        bodyLen: 1.38, bodyRad: 0.42, legH: 1.08, legRad: 0.075,
        neckLen: 0.72, neckPitch: 0.22, headRad: 0.25, snoutLen: 0.38,
        earH: 0.32, tailLen: 0.24, tailRad: 0.08, hasAntlers: true,
        antlerMat: mats.furAlbinoMat, antlerScale: 1.18, hasHooves: true,
        scale: 1.32, hitRadius: 1.28,
      });
      break;
    case 'espiritu-alcornocal':
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.spiritBarkMat,
        accentMat: mats.spiritBarkMat,
        eyeMat: mats.eyeCrimsonMat,
        bodyLen: 1.35, bodyRad: 0.4, legH: 1.05, legRad: 0.078,
        neckLen: 0.68, neckPitch: 0.18, headRad: 0.26, snoutLen: 0.4,
        earH: 0.34, tailLen: 0.32, tailRad: 0.08, hasAntlers: true,
        antlerMat: mats.spiritBarkMat, antlerScale: 1.35, spiritHalo: true,
        scale: 1.35, hitRadius: 1.3,
      });
      break;
    case 'lince-iberico':
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furLynxMat,
        eyeMat: mats.eyeAmberMat,
        bodyLen: 0.96, bodyRad: 0.32, legH: 0.68, legRad: 0.085,
        neckLen: 0.24, neckPitch: 0.42, headRad: 0.24, snoutLen: 0.22,
        earH: 0.28, tailLen: 0.18, tailRad: 0.08, hasLynxRuffs: true,
        scale: 1.42, hitRadius: 1.0,
      });
      break;
    case 'oso-pardo':
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furBearMat,
        bodyLen: 1.56, bodyRad: 0.64, chestScale: 1.18, legH: 0.68, legRad: 0.165,
        neckLen: 0.32, neckPitch: 0.92, headRad: 0.38, snoutLen: 0.4,
        earH: 0.18, earRad: 0.12, tailLen: 0.16, tailRad: 0.09, hasBearHump: true,
        scale: 1.24, hitRadius: 1.38,
      });
      break;
    case 'perdiz-roja':
      isAerial = true;
      built = buildBird(mats, trackGeo, trackMat, {
        bodyMat: mats.featherPartridgeMat,
        wingMat: mats.featherPartridgeMat,
        wingTipMat: mats.furFoxDarkMat,
        headMat: mats.furCreamMat,
        eyeMat: mats.eyeDarkMat,
        span: 1.15, bodyLen: 0.56, bodyRad: 0.22, scale: 1.35, hitRadius: 0.85,
      });
      break;
    case 'buho-real':
      isAerial = true;
      built = buildBird(mats, trackGeo, trackMat, {
        bodyMat: mats.featherOwlMat,
        wingMat: mats.featherOwlMat,
        wingTipMat: mats.furFoxDarkMat,
        headMat: mats.featherOwlMat,
        eyeMat: mats.eyeAmberMat,
        span: 1.85, bodyLen: 0.72, bodyRad: 0.28, hasTufts: true, scale: 1.28, hitRadius: 1.02,
      });
      break;
    case 'aguila-imperial':
      isAerial = true;
      built = buildBird(mats, trackGeo, trackMat, {
        bodyMat: mats.featherEagleDarkMat,
        wingMat: mats.featherEagleDarkMat,
        wingTipMat: mats.featherEagleWhiteMat,
        headMat: mats.featherEagleWhiteMat,
        eyeMat: mats.eyeAmberMat,
        span: 2.65, bodyLen: 0.84, bodyRad: 0.3, scale: 1.25, hitRadius: 1.18,
      });
      break;
    case 'fenix-ceniza': {
      isAerial = true;
      built = buildBird(mats, trackGeo, trackMat, {
        bodyMat: mats.phoenixGoldMat,
        wingMat: mats.phoenixGoldMat,
        wingTipMat: mats.phoenixEmberMat,
        headMat: mats.phoenixEmberMat,
        eyeMat: mats.eyeCrimsonMat,
        span: 3.05, bodyLen: 0.94, bodyRad: 0.32, hasTufts: true, scale: 1.32, hitRadius: 1.28,
      });
      const emberHalo = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.95, 0.04, 8, 28)),
        mats.phoenixEmberMat,
      );
      emberHalo.rotation.x = Math.PI / 2;
      built.group.add(emberHalo);
      built.limbs.glowHalo = emberHalo;
      break;
    }
    case 'aurora-zorro': {
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furAuroraMat,
        accentMat: mats.furAlbinoMat,
        legMat: mats.furAuroraMat,
        eyeMat: mats.fireflyGlowMat,
        bodyLen: 0.98, bodyRad: 0.29, legH: 0.56, legRad: 0.068,
        neckLen: 0.35, neckPitch: 0.36, headRad: 0.22, snoutLen: 0.4,
        earH: 0.28, tailLen: 0.88, tailRad: 0.14, tailPitch: -1.12,
        scale: 1.54, hitRadius: 1.05, spiritHalo: false,
      });
      const auroraRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.58, 0.025, 8, 24)),
        mats.fireflyGlowMat,
      );
      auroraRing.rotation.x = Math.PI / 2;
      auroraRing.position.y = 0.72;
      built.group.add(auroraRing);
      built.limbs.glowHalo = auroraRing;
      break;
    }
    case 'tormenta-lobo':
      built = buildQuadruped(mats, slug, trackGeo, trackMat, {
        bodyMat: mats.furStormMat,
        accentMat: mats.furAlbinoMat,
        eyeMat: mats.fireflyGlowMat,
        bodyLen: 1.28, bodyRad: 0.37, chestScale: 1.12, legH: 0.76, legRad: 0.088,
        neckLen: 0.38, neckPitch: 0.48, headRad: 0.27, snoutLen: 0.45,
        earH: 0.29, tailLen: 0.72, tailRad: 0.12, tailPitch: -1.2,
        scale: 1.44, hitRadius: 1.16,
      });
      break;
    default:
      // Insects: escarabajo-dorado, mantis-orquidea, mariposa-nocturna, luciernaga-astral, ciervo-volante-oro
      isAerial = true;
      isInsect = true;
      built = buildInsect(mats, slug, trackGeo, trackMat);
      break;
  }

  const baseBodyY = built.limbs.body?.position.y ?? 0;

  return {
    slug,
    group: built.group,
    hitProxy: built.hitProxy,
    isAerial,
    updateAnim: (elapsed, speedNorm, spooked) => {
      const freq = (isInsect ? 28 : isAerial ? 9.5 : isHopper ? 9.0 : 8.2) * (spooked ? 1.45 : 1.0) * Math.max(0.7, speedNorm);
      const phase = elapsed * freq;
      const s = Math.sin(phase);
      const { fl, fr, bl, br, wingL, wingR, head, tail, body, glowHalo } = built.limbs;

      if (isInsect) {
        const flap = Math.sin(elapsed * 36) * 0.68;
        if (wingL) wingL.rotation.z = flap;
        if (wingR) wingR.rotation.z = -flap;
        if (body) body.position.y = Math.sin(elapsed * 6) * 0.16;
        if (glowHalo) glowHalo.rotation.z = elapsed * 2.2;
      } else if (isAerial) {
        const flap = Math.sin(elapsed * (spooked ? 12 : 8.2)) * 0.56;
        if (wingL) wingL.rotation.z = flap;
        if (wingR) wingR.rotation.z = -flap;
        if (body) {
          body.position.y = Math.sin(elapsed * 4.2) * 0.14;
          body.rotation.x = Math.cos(elapsed * 4.2) * 0.08;
        }
      } else if (isHopper) {
        const hop = Math.max(0, s);
        if (body) {
          body.position.y = baseBodyY + hop * 0.22;
          body.rotation.x = -Math.cos(phase) * 0.24;
        }
        if (fl) fl.rotation.x = s * 0.8;
        if (fr) fr.rotation.x = s * 0.8;
        if (bl) bl.rotation.x = -s * 1.1;
        if (br) br.rotation.x = -s * 1.1;
        if (tail) tail.rotation.x = s * 0.25;
      } else {
        // Realistic diagonal-bound / gallop gait for quadrupeds
        if (fl) fl.rotation.x = s * 0.78;
        if (br) br.rotation.x = s * 0.78;
        if (fr) fr.rotation.x = -s * 0.78;
        if (bl) bl.rotation.x = -s * 0.78;
        if (head) head.rotation.x = Math.sin(phase * 2) * 0.08;
        if (tail) tail.rotation.y = Math.sin(phase * 1.2) * 0.22;
        if (glowHalo) glowHalo.rotation.z = elapsed * 1.4;
      }
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      localMats.forEach((m) => m.dispose());
    },
  };
}
