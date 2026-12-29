import * as THREE from 'three';
import {
  buildArticulatedHunterArm,
  createHunterArmMaterials,
  type ArticulatedHandRig,
} from './huntingArms3D.ts';

export interface FishingRig3D {
  /** Mounted directly onto the camera so the rod, reel & articulated hands move smoothly in 360° look! */
  cameraGroup: THREE.Group;
  /** World-space bobber, submerged leader & barbed metallic hook */
  bobberGroup: THREE.Group;
  hookGroup: THREE.Group;
  /** World-space dynamic catenary fishing line connecting rod tip -> bobber -> hook */
  lineMesh: THREE.Line;
  /** World-space severed curling fishing line stub rendered during a line-snap recoil */
  snapLineMesh: THREE.Line;
  /** Trigger dramatic visible line-snap recoil, whipping rod back & fluttering broken stub */
  triggerLineSnap: (breakPointWorld?: THREE.Vector3) => void;
  /** Smoothly bend the rod tip segments, rotate the spinning reel crank, open/close bail & move hands! */
  updateRig: (opts: {
    dt: number;
    elapsed: number;
    castCharge: number; // 0..1 pull-back while holding
    castWhip: number; // 0..1 forward snap pulse
    rodBendX: number; // side bend toward hooked fish (-1..1)
    rodBendDown: number; // downward bend from line tension (0..1)
    reeling: boolean;
    bailOpen: boolean;
    dangling: boolean; // show painted cork PBR bobber, leader & barbed hook swaying beneath the rod tip!
    cameraYawVel: number; // rad/s for realistic pendulum swing when rotating 360°
    bobberPosWorld: THREE.Vector3;
    hookPosWorld: THREE.Vector3;
    lineVisible: boolean;
    bobberVisible: boolean;
    hookVisible: boolean;
    lineTension: number; // 0..1 (shifts tautness, vibration & crimson tension glow!)
    rodTier: number;
    hookTier: number;
  }) => void;
  getTipWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

function getRodColors(tier: number) {
  if (tier === 2) return { blank: 0x0284c7, wrap: 0x38bdf8, accent: 0x94a3b8, rough: 0.24, metal: 0.35 }; // Fibra
  if (tier === 3) return { blank: 0x1e1b2e, wrap: 0x7c3aed, accent: 0xc084fc, rough: 0.22, metal: 0.55 }; // Carbono Pro
  if (tier >= 4) return { blank: 0x3d2210, wrap: 0xd97706, accent: 0xfbbf24, rough: 0.18, metal: 0.72 }; // Maestra
  return { blank: 0xb68a4d, wrap: 0x5c3c1e, accent: 0x9c7b4c, rough: 0.48, metal: 0.08 }; // Bambú
}

function getHookMetalColor(tier: number) {
  if (tier === 2) return 0xcbd5e1; // acero
  if (tier === 3) return 0x94a3b8; // titanio
  if (tier >= 4) return 0xfbbf24; // dorado imperial
  return 0x52525b; // hierro
}

/**
 * Ultra-Detailed First-Person PBR Fishing Rig:
 * - Articulated PBR hands/forearms with skin pores, nails, olive field-jacket cuffs & watch (reused from huntingArms3D!)
 * - Tier-reactive PBR Fishing Rod with sculpted cork grip, anodized aluminum reel seat,
 *   multi-segment dynamically bending blank (6 flex joints) & ceramic SiC line guides!
 * - Mechanical PBR Spinning Reel: sculpted body, rotating rotor arm, wound line spool,
 *   flip-open wire bail, drag knob & rotating crank handle driven by the left PBR hand!
 * - Real world-space physical fishing line (`THREE.Line` catenary) connecting rod tip -> painted cork PBR bobber -> barbed hook!
 */
export function createFishingRig3D(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  maxAnisotropy: number,
  initialRodTier: number,
  initialHookTier: number,
): FishingRig3D {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => { geos.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T) => { mats.push(m); return m; };

  const armMats = createHunterArmMaterials(maxAnisotropy);
  const cameraGroup = new THREE.Group();
  cameraGroup.position.set(0.28, -0.34, -0.44);
  camera.add(cameraGroup);

  const rodPivot = new THREE.Group();
  rodPivot.rotation.set(0.32, 0.14, 0.05);
  cameraGroup.add(rodPivot);

  const rodStyle = getRodColors(initialRodTier);
  const corkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb98e5e, roughness: 0.92, metalness: 0.0 }));
  const blankMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: rodStyle.blank,
    roughness: rodStyle.rough,
    metalness: rodStyle.metal,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  }));
  const wrapMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: rodStyle.wrap,
    roughness: 0.3,
    metalness: 0.65,
    clearcoat: 0.5,
  }));
  const chromeMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xd9e1e8,
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.6,
  }));
  const reelBodyMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.28,
    clearcoat: 0.55,
  }));
  const spoolLineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42 }));
  const ceramicGuideMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0x111827, roughness: 0.15, clearcoat: 0.95 }));

  // 1. Sculpted Cork Handle & Anodized Aluminum Reel Seat
  const buttCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.021, 0.024, 0.04, 14)), chromeMat);
  buttCap.rotation.x = Math.PI / 2;
  buttCap.position.z = 0.28;
  rodPivot.add(buttCap);

  const corkRear = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.019, 0.021, 0.24, 14)), corkMat);
  corkRear.rotation.x = Math.PI / 2;
  corkRear.position.z = 0.14;
  rodPivot.add(corkRear);

  const reelSeat = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.021, 0.021, 0.14, 14)), reelBodyMat);
  reelSeat.rotation.x = Math.PI / 2;
  reelSeat.position.z = -0.05;
  rodPivot.add(reelSeat);

  const seatRingF = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.023, 0.023, 0.02, 14)), wrapMat);
  seatRingF.rotation.x = Math.PI / 2;
  seatRingF.position.z = -0.12;
  const seatRingB = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.023, 0.023, 0.02, 14)), wrapMat);
  seatRingB.rotation.x = Math.PI / 2;
  seatRingB.position.z = 0.02;
  rodPivot.add(seatRingF, seatRingB);

  const corkFore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.020, 0.14, 14)), corkMat);
  corkFore.rotation.x = Math.PI / 2;
  corkFore.position.z = -0.19;
  rodPivot.add(corkFore);

  // 2. Dynamic Multi-Segment Bending Rod Blank (6 articulated flex bones!)
  const rodSegments: THREE.Group[] = [];
  const segCount = 6;
  const segLen = 0.36;
  let parentNode: THREE.Object3D = rodPivot;
  let baseR = 0.012;
  const guideAnchors: THREE.Object3D[] = [];

  for (let i = 0; i < segCount; i++) {
    const segGroup = new THREE.Group();
    segGroup.position.set(0, 0, i === 0 ? -0.26 : -segLen);
    parentNode.add(segGroup);
    rodSegments.push(segGroup);

    const tipR = Math.max(0.0022, baseR * 0.72);
    const tubeGeo = trackGeo(new THREE.CylinderGeometry(tipR, baseR, segLen, 10));
    tubeGeo.rotateX(Math.PI / 2);
    tubeGeo.translate(0, 0, -segLen * 0.5);
    const tube = new THREE.Mesh(tubeGeo, blankMat);
    segGroup.add(tube);

    // Decorative ferrule wrap & ceramic SiC line guide ring mounted underneath the blank
    const ferrule = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(baseR * 1.15, baseR * 1.15, 0.018, 10)), wrapMat);
    ferrule.rotation.x = Math.PI / 2;
    segGroup.add(ferrule);

    const guideR = Math.max(0.007, 0.024 - i * 0.003);
    const guideStem = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.003, guideR * 1.15, 0.005)), chromeMat);
    guideStem.position.set(0, -guideR * 0.75, -segLen * 0.85);
    const guideRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(guideR, 0.0022, 6, 12)), ceramicGuideMat);
    guideRing.position.set(0, -guideR * 1.45, -segLen * 0.85);
    segGroup.add(guideStem, guideRing);
    guideAnchors.push(guideRing);

    parentNode = segGroup;
    baseR = tipR;
  }

  const tipMarker = new THREE.Object3D();
  tipMarker.position.set(0, -0.008, -segLen);
  rodSegments[rodSegments.length - 1].add(tipMarker);

  // 3. Mechanical PBR Spinning Reel (mounted beneath the reel seat!)
  const reelGroup = new THREE.Group();
  reelGroup.position.set(0, -0.075, -0.05);
  rodPivot.add(reelGroup);

  const reelStem = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.07, 0.022)), chromeMat);
  reelStem.position.set(0, 0.036, 0.01);
  const reelHousing = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 14, 12)), reelBodyMat);
  reelHousing.scale.set(0.75, 0.92, 1.35);
  reelHousing.position.set(0, -0.01, 0.02);
  const dragKnob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.018, 12)), wrapMat);
  dragKnob.rotation.x = Math.PI / 2;
  dragKnob.position.set(0, -0.005, -0.088);
  reelGroup.add(reelStem, reelHousing, dragKnob);

  // Spinning rotor + spool wound with white braided line + flip-open wire bail!
  const spoolPivot = new THREE.Group();
  spoolPivot.position.set(0, -0.005, -0.052);
  reelGroup.add(spoolPivot);

  const spoolCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.048, 16)), chromeMat);
  spoolCore.rotation.x = Math.PI / 2;
  const spoolLine = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.038, 16)), spoolLineMat);
  spoolLine.rotation.x = Math.PI / 2;
  const bailPivot = new THREE.Group();
  bailPivot.position.set(0, 0, -0.012);
  const bailWire = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.041, 0.0028, 6, 16, Math.PI * 1.15)), chromeMat);
  bailWire.rotation.y = Math.PI / 2;
  bailPivot.add(bailWire);
  spoolPivot.add(spoolCore, spoolLine, bailPivot);

  // Rotating Crank Handle (turned smoothly by the left PBR hand when reeling!)
  const crankPivot = new THREE.Group();
  crankPivot.position.set(-0.042, -0.01, 0.02);
  reelGroup.add(crankPivot);
  const crankArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.072, 0.014)), chromeMat);
  crankArm.position.set(-0.006, 0.032, 0);
  const crankKnob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.038, 10)), corkMat);
  crankKnob.rotation.z = Math.PI / 2;
  crankKnob.position.set(-0.026, 0.064, 0);
  crankPivot.add(crankArm, crankKnob);

  // 4. Articulated First-Person PBR Hands & Forearms gripping the rod & spinning reel crank!
  const rightHand: ArticulatedHandRig = buildArticulatedHunterArm('right', armMats);
  rightHand.group.position.set(0.016, -0.018, 0.01);
  rightHand.group.rotation.set(-0.18, -0.08, -1.42);
  rightHand.setGripPose(0.88, 0.94, 0.85, 0.06);
  rodPivot.add(rightHand.group);
  const rightElbowAnchor = new THREE.Vector3(0.18, -0.34, 0.36);
  rightHand.aimForearmToward(rightElbowAnchor);

  const leftHand: ArticulatedHandRig = buildArticulatedHunterArm('left', armMats);
  leftHand.group.position.set(-0.088, -0.068, 0.0);
  leftHand.group.rotation.set(-0.15, 0.25, 1.38);
  leftHand.setGripPose(0.84, 0.88, 0.78, 0.05);
  rodPivot.add(leftHand.group);
  const leftElbowAnchor = new THREE.Vector3(-0.34, -0.36, 0.36);
  leftHand.aimForearmToward(leftElbowAnchor);

  // 5. World-Space Painted Cork PBR Bobber
  const bobberGroup = new THREE.Group();
  const bobRedMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.16, clearcoat: 0.96, clearcoatRoughness: 0.06 }));
  const bobCreamMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.22, clearcoat: 0.88 }));
  const bobTop = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), bobRedMat);
  const bobBot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.115, 14, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)), bobCreamMat);
  const bobCollar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.116, 0.012, 8, 16)), wrapMat);
  bobCollar.rotation.x = Math.PI / 2;
  const bobTip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.016, 0.26, 8)), bobCreamMat);
  bobTip.position.y = 0.18;
  const bobGlowCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 10, 8)), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  bobGlowCap.position.y = 0.31;
  mats.push(bobGlowCap.material as THREE.Material);
  bobberGroup.add(bobTop, bobBot, bobCollar, bobTip, bobGlowCap);
  bobberGroup.visible = false;
  scene.add(bobberGroup);

  // 6. World-Space Barbed Metallic PBR Hook + Live Worm/Lure Accent
  const hookGroup = new THREE.Group();
  const hookMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: getHookMetalColor(initialHookTier),
    metalness: 0.95,
    roughness: 0.14,
    clearcoat: 0.8,
  }));
  const baitMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xd946ef,
    roughness: 0.38,
    clearcoat: 0.65,
  }));
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.14, 0),
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0.06, -0.1, 0),
    new THREE.Vector3(0.12, -0.02, 0),
    new THREE.Vector3(0.1, 0.05, 0),
  ]);
  const hookMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(hookCurve, 14, 0.014, 8, false)), hookMat);
  const hookEye = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.022, 0.006, 6, 12)), hookMat);
  hookEye.position.set(0, 0.16, 0);
  const baitBlob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 8, 6)), baitMat);
  baitBlob.scale.set(0.9, 1.4, 0.9);
  baitBlob.position.set(0.08, -0.05, 0);
  hookGroup.add(hookMesh, hookEye, baitBlob);
  hookGroup.visible = false;
  scene.add(hookGroup);

  // 7. World-Space Physical Fishing Line (catenary curve tip -> bobber -> hook!)
  const linePts = 22;
  const lineArr = new Float32Array(linePts * 3);
  const lineGeo = trackGeo(new THREE.BufferGeometry());
  const linePosAttr = new THREE.BufferAttribute(lineArr, 3);
  linePosAttr.setUsage(THREE.DynamicDrawUsage);
  lineGeo.setAttribute('position', linePosAttr);
  const lineMat = trackMat(new THREE.LineBasicMaterial({
    color: 0xf1f5f9,
    transparent: true,
    opacity: 0.9,
  }));
  const lineMesh = new THREE.Line(lineGeo, lineMat);
  lineMesh.frustumCulled = false;
  lineMesh.visible = false;
  scene.add(lineMesh);

  // 8. World-Space Severed Line Stub (whips back & curls wildly when line snaps!)
  const snapPts = 18;
  const snapArr = new Float32Array(snapPts * 3);
  const snapGeo = trackGeo(new THREE.BufferGeometry());
  const snapPosAttr = new THREE.BufferAttribute(snapArr, 3);
  snapPosAttr.setUsage(THREE.DynamicDrawUsage);
  snapGeo.setAttribute('position', snapPosAttr);
  const snapMat = trackMat(new THREE.LineBasicMaterial({
    color: 0xfca5a5,
    transparent: true,
    opacity: 0.95,
  }));
  const snapLineMesh = new THREE.Line(snapGeo, snapMat);
  snapLineMesh.frustumCulled = false;
  snapLineMesh.visible = false;
  scene.add(snapLineMesh);

  // 9. Small bright spark/snap ring at the break point when the line parts!
  const snapBurstGeo = trackGeo(new THREE.SphereGeometry(0.18, 10, 8));
  const snapBurstMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  }));
  const snapBurst = new THREE.Mesh(snapBurstGeo, snapBurstMat);
  snapBurst.visible = false;
  scene.add(snapBurst);

  let appliedRodTier = initialRodTier;
  let appliedHookTier = initialHookTier;
  let crankAngle = 0;
  let smoothBendX = 0;
  let smoothBendDown = 0;

  // Damped 2D pendulum state for uncast dangling bobber + leader + barbed hook
  let pendAngleX = 0;
  let pendVelX = 0;
  let pendAngleZ = 0;
  let pendVelZ = 0;

  // Visible line-snap recoil state
  let snapTimer = 0;
  const snapDuration = 1.65;
  const snapDirWorld = new THREE.Vector3(0, 0, -1);
  const snapBreakPos = new THREE.Vector3();
  let snapRecoilImpulse = 0;

  const _tipWorld = new THREE.Vector3();
  const _midPt = new THREE.Vector3();
  const _dangBobPos = new THREE.Vector3();
  const _dangHookPos = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  const _tmpVec = new THREE.Vector3();
  const _colorWhite = new THREE.Color(0xf1f5f9);
  const _colorAmber = new THREE.Color(0xfbbf24);
  const _colorTense = new THREE.Color(0xef4444);

  const getTipWorldPos = (out: THREE.Vector3) => {
    tipMarker.getWorldPosition(out);
    return out;
  };

  const triggerLineSnap = (breakPointWorld?: THREE.Vector3) => {
    snapTimer = snapDuration;
    snapRecoilImpulse = 1.0;
    getTipWorldPos(_tipWorld);
    if (breakPointWorld) {
      snapBreakPos.copy(breakPointWorld);
      snapDirWorld.subVectors(breakPointWorld, _tipWorld);
      if (snapDirWorld.lengthSq() > 0.001) snapDirWorld.normalize();
      else snapDirWorld.set(0, 0, -1);
    } else {
      camera.getWorldDirection(snapDirWorld).normalize();
      snapBreakPos.copy(_tipWorld).addScaledVector(snapDirWorld, 1.5);
    }
    snapBurst.position.copy(_tipWorld).lerp(snapBreakPos, 0.35);
    snapBurst.visible = true;
    snapBurst.scale.setScalar(0.5);
    snapBurstMat.opacity = 1;
    snapMat.color.setHex(0xf87171);
    snapMat.opacity = 0.95;
  };

  return {
    cameraGroup,
    bobberGroup,
    hookGroup,
    lineMesh,
    snapLineMesh,
    triggerLineSnap,
    getTipWorldPos,
    updateRig: (opts) => {
      const {
        dt,
        elapsed,
        castCharge,
        castWhip,
        rodBendX,
        rodBendDown,
        reeling,
        bailOpen,
        dangling,
        cameraYawVel,
        bobberPosWorld,
        hookPosWorld,
        lineVisible,
        bobberVisible,
        hookVisible,
        lineTension,
        rodTier,
        hookTier,
      } = opts;

      // Sync material appearance dynamically if user swaps rod/hook tier
      if (rodTier !== appliedRodTier) {
        appliedRodTier = rodTier;
        const st = getRodColors(rodTier);
        blankMat.color.setHex(st.blank);
        blankMat.roughness = st.rough;
        blankMat.metalness = st.metal;
        wrapMat.color.setHex(st.wrap);
      }
      if (hookTier !== appliedHookTier) {
        appliedHookTier = hookTier;
        hookMat.color.setHex(getHookMetalColor(hookTier));
      }

      // Decay line-snap recoil impulse
      if (snapRecoilImpulse > 0) {
        snapRecoilImpulse = Math.max(0, snapRecoilImpulse - dt * 2.1);
      }
      const snapKickBack = snapRecoilImpulse > 0
        ? Math.sin(Math.min(1, 1 - snapRecoilImpulse) * Math.PI * 5) * snapRecoilImpulse * 0.55 + snapRecoilImpulse * 0.42
        : 0;

      // Rod swing kinematics (pull-back while charging cast -> forward whip release -> idle sway -> snap recoil!)
      const swayX = Math.sin(elapsed * 1.45) * 0.008;
      const swayY = Math.cos(elapsed * 1.1) * 0.006;
      const targetPitch = 0.28 + castCharge * 0.78 - castWhip * 0.62 - rodBendDown * 0.14 + snapKickBack * 0.9;
      const targetYaw = 0.14 + rodBendX * 0.26;
      rodPivot.rotation.x = THREE.MathUtils.lerp(rodPivot.rotation.x, targetPitch + swayY, Math.min(1, dt * 13));
      rodPivot.rotation.y = THREE.MathUtils.lerp(rodPivot.rotation.y, targetYaw + swayX, Math.min(1, dt * 11));
      rodPivot.rotation.z = THREE.MathUtils.lerp(rodPivot.rotation.z, 0.05 - rodBendX * 0.24, Math.min(1, dt * 11));

      // Smooth progressive rod flex across all 6 blank segments (plus shudder when near snap!)
      const tensionShudder = lineTension > 0.76 && lineVisible
        ? Math.sin(elapsed * 64) * (lineTension - 0.76) * 0.32
        : 0;
      smoothBendX = THREE.MathUtils.lerp(smoothBendX, rodBendX, Math.min(1, dt * 11));
      smoothBendDown = THREE.MathUtils.lerp(
        smoothBendDown,
        rodBendDown + castCharge * 0.28 - castWhip * 0.35 - snapKickBack * 0.65 + tensionShudder,
        Math.min(1, dt * 13),
      );
      for (let i = 0; i < rodSegments.length; i++) {
        const weight = Math.pow((i + 1) / rodSegments.length, 1.45);
        rodSegments[i].rotation.x = -smoothBendDown * 0.22 * weight;
        rodSegments[i].rotation.y = smoothBendX * 0.12 * weight;
      }

      // Mechanical spinning reel animation + bail flip + hand cranking!
      bailPivot.rotation.x = THREE.MathUtils.lerp(bailPivot.rotation.x, bailOpen ? 1.25 : 0.0, Math.min(1, dt * 16));
      if (reeling) {
        crankAngle += dt * 12.0;
        spoolPivot.rotation.z = -crankAngle * 1.6;
      }
      crankPivot.rotation.x = crankAngle;

      // Left PBR hand orbits the crank knob smoothly while reeling, rests cleanly beneath reel when idle!
      const hOrbitR = reeling ? 0.056 : 0.0;
      const hx = reeling ? -0.072 : -0.052;
      const hy = -0.074 + Math.sin(crankAngle) * hOrbitR;
      const hz = 0.018 + Math.cos(crankAngle) * hOrbitR;
      leftHand.group.position.set(
        THREE.MathUtils.lerp(leftHand.group.position.x, hx, Math.min(1, dt * 14)),
        THREE.MathUtils.lerp(leftHand.group.position.y, hy, Math.min(1, dt * 14)),
        THREE.MathUtils.lerp(leftHand.group.position.z, hz, Math.min(1, dt * 14)),
      );
      leftHand.aimForearmToward(leftElbowAnchor);
      rightHand.aimForearmToward(rightElbowAnchor);

      // Update world transforms of rod tip before computing dangling lure or line endpoints
      camera.updateMatrixWorld();
      getTipWorldPos(_tipWorld);

      // Severed whipping line animation when snapped!
      if (snapTimer > 0) {
        snapTimer = Math.max(0, snapTimer - dt);
        const progress = 1 - snapTimer / snapDuration;
        snapLineMesh.visible = true;
        bobberGroup.visible = false;
        hookGroup.visible = false;
        lineMesh.visible = false;

        // Flash spark burst at break point for the first 0.25s
        if (progress < 0.25) {
          const bp = progress / 0.25;
          snapBurst.visible = true;
          snapBurst.scale.setScalar(0.5 + bp * 2.4);
          snapBurstMat.opacity = (1 - bp) * 0.9;
        } else {
          snapBurst.visible = false;
        }

        // Whip forward recoil then curl limp downward from the rod tip!
        const whipFade = Math.max(0, 1 - progress * 1.45);
        const stubLen = THREE.MathUtils.lerp(1.75, 0.72, Math.min(1, progress * 1.8));
        _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        for (let i = 0; i < snapPts; i++) {
          const u = i / (snapPts - 1);
          const whipCurl = Math.sin(u * 9.0 - elapsed * 24.0) * 0.28 * u * whipFade;
          const droop = u * u * THREE.MathUtils.lerp(0.15, 0.95, Math.min(1, progress * 1.6));
          const fwdOut = THREE.MathUtils.lerp(stubLen, 0.18, Math.min(1, progress * 1.7)) * u;
          _tmpVec.copy(_tipWorld)
            .addScaledVector(snapDirWorld, fwdOut * (0.2 + whipFade * 0.8))
            .addScaledVector(_camRight, whipCurl + Math.sin(elapsed * 4.5 + u * 5.0) * 0.08 * u);
          _tmpVec.y -= droop;
          snapArr[i * 3] = _tmpVec.x;
          snapArr[i * 3 + 1] = _tmpVec.y;
          snapArr[i * 3 + 2] = _tmpVec.z;
        }
        snapPosAttr.needsUpdate = true;
        snapMat.color.lerpColors(_colorTense, _colorWhite, Math.min(1, progress * 1.5));
        snapMat.opacity = progress < 0.7 ? 0.92 : (1 - (progress - 0.7) / 0.3) * 0.92;
        return;
      } else {
        snapLineMesh.visible = false;
        snapBurst.visible = false;
      }

      // Dangling uncast PBR bobber + short leader + barbed metallic hook swaying beneath the rod tip!
      if (dangling) {
        // Gentle pendulum dynamics reacting to boat sway, cast pull-back & 360° camera rotation
        const driveX = -cameraYawVel * 1.45 + Math.sin(elapsed * 1.7) * 0.09;
        const driveZ = castCharge * 1.8 - castWhip * 2.2 + Math.cos(elapsed * 1.35) * 0.07;
        pendVelX += (driveX - pendAngleX * 14.0 - pendVelX * 3.1) * dt;
        pendVelZ += (driveZ - pendAngleZ * 14.0 - pendVelZ * 3.1) * dt;
        pendAngleX = THREE.MathUtils.clamp(pendAngleX + pendVelX * dt, -0.58, 0.58);
        pendAngleZ = THREE.MathUtils.clamp(pendAngleZ + pendVelZ * dt, -0.68, 0.68);

        camera.getWorldDirection(_camFwd).normalize();
        _camRight.crossVectors(_camFwd, camera.up).normalize();

        const dropBob = 0.44;
        const dropHook = 0.34;
        _dangBobPos.copy(_tipWorld)
          .addScaledVector(_camRight, Math.sin(pendAngleX) * dropBob)
          .addScaledVector(_camFwd, Math.sin(pendAngleZ) * dropBob);
        _dangBobPos.y -= Math.cos(pendAngleX * 0.8) * Math.cos(pendAngleZ * 0.8) * dropBob;

        _dangHookPos.copy(_dangBobPos)
          .addScaledVector(_camRight, Math.sin(pendAngleX * 1.28) * dropHook)
          .addScaledVector(_camFwd, Math.sin(pendAngleZ * 1.28) * dropHook);
        _dangHookPos.y -= Math.cos(pendAngleX * 0.9) * Math.cos(pendAngleZ * 0.9) * dropHook;

        bobberGroup.visible = true;
        hookGroup.visible = true;
        lineMesh.visible = true;

        bobberGroup.position.copy(_dangBobPos);
        bobberGroup.scale.setScalar(0.46);
        bobberGroup.rotation.set(pendAngleZ * 0.65, elapsed * 0.4, -pendAngleX * 0.65);

        hookGroup.position.copy(_dangHookPos);
        hookGroup.scale.setScalar(0.64);
        hookGroup.rotation.set(pendAngleZ * 0.85, elapsed * 0.85, -pendAngleX * 0.85);

        // Smooth dangling line from rod tip -> painted cork bobber -> metallic barbed hook
        for (let i = 0; i < linePts; i++) {
          const t = i / (linePts - 1);
          if (t <= 0.62) {
            const u = t / 0.62;
            _midPt.lerpVectors(_tipWorld, _dangBobPos, u);
            _midPt.x += Math.sin(u * Math.PI) * 0.008 * Math.sin(elapsed * 2.2);
          } else {
            const u = (t - 0.62) / 0.38;
            _midPt.lerpVectors(_dangBobPos, _dangHookPos, u);
          }
          lineArr[i * 3] = _midPt.x;
          lineArr[i * 3 + 1] = _midPt.y;
          lineArr[i * 3 + 2] = _midPt.z;
        }
        linePosAttr.needsUpdate = true;
        lineMat.color.copy(_colorWhite);
        lineMat.opacity = 0.86;
        return;
      }

      // Active Cast / Waiting / Bite / Fighting World-Space Bobber, Hook & Catenary Line
      bobberGroup.visible = bobberVisible;
      hookGroup.visible = hookVisible;
      lineMesh.visible = lineVisible;

      if (bobberVisible) {
        bobberGroup.position.copy(bobberPosWorld);
        bobberGroup.scale.setScalar(1.0);
        bobberGroup.rotation.set(0, 0, Math.sin(elapsed * 2.2) * 0.08);
      }
      if (hookVisible) {
        hookGroup.position.copy(hookPosWorld);
        hookGroup.scale.setScalar(1.0);
        hookGroup.rotation.set(0, elapsed * 1.1, 0);
      }

      if (lineVisible) {
        const sag = THREE.MathUtils.lerp(1.45, 0.02, THREE.MathUtils.clamp(lineTension, 0, 1));
        const vibe = lineTension > 0.7 ? (lineTension - 0.7) * 0.14 : 0;
        for (let i = 0; i < linePts; i++) {
          const t = i / (linePts - 1);
          if (t <= 0.85) {
            const u = t / 0.85;
            _midPt.lerpVectors(_tipWorld, bobberPosWorld, u);
            _midPt.y -= Math.sin(u * Math.PI) * sag;
            if (vibe > 0) {
              _midPt.y += Math.sin(u * 22 + elapsed * 75) * vibe * Math.sin(u * Math.PI);
            }
          } else {
            const u = (t - 0.85) / 0.15;
            _midPt.lerpVectors(bobberPosWorld, hookPosWorld, u);
          }
          lineArr[i * 3] = _midPt.x;
          lineArr[i * 3 + 1] = _midPt.y;
          lineArr[i * 3 + 2] = _midPt.z;
        }
        linePosAttr.needsUpdate = true;
        if (lineTension < 0.6) {
          lineMat.color.copy(_colorWhite);
        } else if (lineTension < 0.82) {
          lineMat.color.lerpColors(_colorWhite, _colorAmber, (lineTension - 0.6) / 0.22);
        } else {
          lineMat.color.lerpColors(_colorAmber, _colorTense, Math.min(1, (lineTension - 0.82) / 0.18));
        }
        lineMat.opacity = 0.88 + Math.min(0.12, lineTension * 0.12);
      }
    },
    dispose: () => {
      camera.remove(cameraGroup);
      scene.remove(bobberGroup);
      scene.remove(hookGroup);
      scene.remove(lineMesh);
      scene.remove(snapLineMesh);
      scene.remove(snapBurst);
      rightHand.dispose();
      leftHand.dispose();
      armMats.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
