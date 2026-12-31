import * as THREE from 'three';
import { FISH_SPECIES_BY_SLUG, MEGALODON_SLUG } from '../shared/constants.ts';
import { getClanDisplayName } from '../shared/clans.ts';
import type { FishingLakeRemotePlayer } from '../shared/types.ts';
import {
  createAvatarRig,
  createLabelSprite,
  disposeObject3D,
  type AvatarRig,
} from './threeShared.ts';
import {
  buildPbrRowboatMesh,
  sampleLakeWave,
  type PbrRowboatAssets,
} from './fishingLake3D.ts';
import { buildPbrFishModel, type FishModel3D } from './fishingFish3D.ts';

function getRodColors(tier: number) {
  if (tier === 2) return { blank: 0x0284c7, wrap: 0x38bdf8, rough: 0.24, metal: 0.35 };
  if (tier === 3) return { blank: 0x1e1b2e, wrap: 0x7c3aed, rough: 0.22, metal: 0.55 };
  if (tier >= 4) return { blank: 0x3d2210, wrap: 0xd97706, rough: 0.18, metal: 0.72 };
  return { blank: 0xb68a4d, wrap: 0x5c3c1e, rough: 0.48, metal: 0.08 };
}

function getHookMetalColor(tier: number) {
  if (tier === 2) return 0xcbd5e1;
  if (tier === 3) return 0x94a3b8;
  if (tier >= 4) return 0xfbbf24;
  return 0x52525b;
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  const t = 1 - Math.exp(-lambda * dt);
  return current + diff * t;
}

const LINE_PTS = 20;

interface RemoteAnglerEntry {
  uid: string;
  target: FishingLakeRemotePlayer;
  boatGroup: THREE.Group;
  avatarPivot: THREE.Group;
  avatar: AvatarRig;
  nameSprite: THREE.Sprite;
  rodPivot: THREE.Group;
  rodSegments: THREE.Group[];
  tipMarker: THREE.Object3D;
  crankPivot: THREE.Group;
  spoolPivot: THREE.Group;
  blankMat: THREE.MeshPhysicalMaterial;
  wrapMat: THREE.MeshPhysicalMaterial;
  hookMat: THREE.MeshPhysicalMaterial;
  bobberGroup: THREE.Group;
  hookGroup: THREE.Group;
  lineMesh: THREE.Line;
  lineArr: Float32Array;
  linePosAttr: THREE.BufferAttribute;
  lineMat: THREE.LineBasicMaterial;
  fishModel: FishModel3D | null;
  fishSpeciesSlug: string | null;
  fishMode: 'none' | 'hooked' | 'caught';
  // Smoothed interpolated states
  smoothYaw: number;
  smoothPitch: number;
  smoothCharge: number;
  smoothBendX: number;
  smoothBendDown: number;
  smoothTension: number;
  smoothBobber: THREE.Vector3;
  smoothHook: THREE.Vector3;
  crankAngle: number;
  castWhipImpulse: number;
  lastCastWhipAt: number;
  appliedRodTier: number;
  appliedHookTier: number;
  ownGeos: THREE.BufferGeometry[];
  ownMats: THREE.Material[];
}

export interface RemoteLakeAnglersManager {
  setAll: (players: FishingLakeRemotePlayer[]) => void;
  upsert: (player: FishingLakeRemotePlayer) => void;
  remove: (uid: string) => void;
  getCount: () => number;
  getBoatPositions: () => Array<{ x: number; z: number; yaw: number }>;
  update: (dt: number, elapsed: number, bossAmt: number) => void;
  dispose: () => void;
}

const _tipWorld = new THREE.Vector3();
const _midPt = new THREE.Vector3();
const _dangBobPos = new THREE.Vector3();
const _dangHookPos = new THREE.Vector3();
const _rodFwd = new THREE.Vector3();
const _rodRight = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _colorWhite = new THREE.Color(0xf1f5f9);
const _colorAmber = new THREE.Color(0xfbbf24);
const _colorTense = new THREE.Color(0xef4444);

/**
 * Full-PBR Third-Person Multiplayer Angler Manager for Lago del Pinar:
 * Renders each connected player in their own non-overlapping oak rowboat with:
 * - Realistic avatar & crisp name badge (zero pulsating dots)
 * - Smooth 360° head/body camera tracking (lookYaw / lookPitch)
 * - Tier-reactive multi-segment bending PBR fishing rod & spinning reel crank
 * - Live cast whip, floating cork PBR bobber, barbed metallic hook & dynamic catenary line
 * - Live 3D PBR hooked/jumping fish fights & held caught trophy showcase!
 */
export function createRemoteLakeAnglersManager(
  scene: THREE.Scene,
  boatAssets: PbrRowboatAssets,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  onBoatListChanged?: (boats: Array<{ x: number; z: number; yaw: number }>) => void,
): RemoteLakeAnglersManager {
  const entries = new Map<string, RemoteAnglerEntry>();

  // Shared immutable geometries/materials for remote fishing gear
  const corkMat = new THREE.MeshStandardMaterial({ color: 0xb98e5e, roughness: 0.92, metalness: 0 });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9e1e8,
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.6,
  });
  const reelBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.28,
    clearcoat: 0.55,
  });
  const spoolLineMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42 });
  const ceramicGuideMat = new THREE.MeshPhysicalMaterial({ color: 0x111827, roughness: 0.15, clearcoat: 0.95 });
  const bobRedMat = new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.16, clearcoat: 0.96, clearcoatRoughness: 0.06 });
  const bobCreamMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.22, clearcoat: 0.88 });
  const bobGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const baitMat = new THREE.MeshPhysicalMaterial({ color: 0xd946ef, roughness: 0.38, clearcoat: 0.65 });

  const buttCapGeo = new THREE.CylinderGeometry(0.02, 0.023, 0.045, 10);
  buttCapGeo.rotateX(Math.PI / 2);
  const corkRearGeo = new THREE.CylinderGeometry(0.019, 0.021, 0.28, 10);
  corkRearGeo.rotateX(Math.PI / 2);
  const reelSeatGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.14, 10);
  reelSeatGeo.rotateX(Math.PI / 2);
  const corkForeGeo = new THREE.CylinderGeometry(0.016, 0.02, 0.16, 10);
  corkForeGeo.rotateX(Math.PI / 2);
  const reelStemGeo = new THREE.BoxGeometry(0.014, 0.07, 0.022);
  const reelHousingGeo = new THREE.SphereGeometry(0.044, 10, 8);
  const spoolCoreGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.048, 10);
  spoolCoreGeo.rotateX(Math.PI / 2);
  const spoolLineGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.038, 10);
  spoolLineGeo.rotateX(Math.PI / 2);
  const crankArmGeo = new THREE.BoxGeometry(0.012, 0.072, 0.014);
  const crankKnobGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.038, 8);
  crankKnobGeo.rotateZ(Math.PI / 2);

  const segCount = 6;
  const segLen = 0.44;
  const segGeos: THREE.BufferGeometry[] = [];
  const guideStemGeos: THREE.BufferGeometry[] = [];
  const guideRingGeos: THREE.BufferGeometry[] = [];
  let rCursor = 0.014;
  for (let i = 0; i < segCount; i++) {
    const tipR = Math.max(0.0028, rCursor * 0.74);
    const tubeGeo = new THREE.CylinderGeometry(tipR, rCursor, segLen, 8);
    tubeGeo.rotateX(Math.PI / 2);
    tubeGeo.translate(0, 0, -segLen * 0.5);
    segGeos.push(tubeGeo);
    const guideR = Math.max(0.008, 0.024 - i * 0.0028);
    guideStemGeos.push(new THREE.BoxGeometry(0.003, guideR * 1.15, 0.005));
    guideRingGeos.push(new THREE.TorusGeometry(guideR, 0.0024, 5, 10));
    rCursor = tipR;
  }

  const bobTopGeo = new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const bobBotGeo = new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  const bobCollarGeo = new THREE.TorusGeometry(0.136, 0.014, 6, 14);
  bobCollarGeo.rotateX(Math.PI / 2);
  const bobTipGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.3, 6);
  const bobGlowGeo = new THREE.SphereGeometry(0.032, 8, 6);

  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.14, 0),
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0.06, -0.1, 0),
    new THREE.Vector3(0.12, -0.02, 0),
    new THREE.Vector3(0.1, 0.05, 0),
  ]);
  const hookGeo = new THREE.TubeGeometry(hookCurve, 10, 0.016, 6, false);
  const hookEyeGeo = new THREE.TorusGeometry(0.024, 0.006, 5, 10);
  const baitGeo = new THREE.SphereGeometry(0.048, 8, 6);

  const sharedGeos: THREE.BufferGeometry[] = [
    buttCapGeo, corkRearGeo, reelSeatGeo, corkForeGeo,
    reelStemGeo, reelHousingGeo, spoolCoreGeo, spoolLineGeo, crankArmGeo, crankKnobGeo,
    ...segGeos, ...guideStemGeos, ...guideRingGeos,
    bobTopGeo, bobBotGeo, bobCollarGeo, bobTipGeo, bobGlowGeo,
    hookGeo, hookEyeGeo, baitGeo,
  ];
  const sharedMats: THREE.Material[] = [
    corkMat, chromeMat, reelBodyMat, spoolLineMat, ceramicGuideMat,
    bobRedMat, bobCreamMat, bobGlowMat, baitMat,
  ];
  for (const g of sharedGeos) g.userData.shared = true;
  for (const m of sharedMats) m.userData.shared = true;

  const notifyBoats = () => {
    if (!onBoatListChanged) return;
    onBoatListChanged(getBoatPositions());
  };

  const getBoatPositions = () => {
    const out: Array<{ x: number; z: number; yaw: number }> = [];
    for (const e of entries.values()) {
      out.push({ x: e.target.boatX, z: e.target.boatZ, yaw: e.target.boatYaw });
    }
    return out;
  };

  const clearEntryFish = (entry: RemoteAnglerEntry) => {
    if (!entry.fishModel) return;
    if (entry.fishMode === 'caught') entry.avatarPivot.remove(entry.fishModel.group);
    else scene.remove(entry.fishModel.group);
    entry.fishModel.dispose();
    entry.fishModel = null;
    entry.fishSpeciesSlug = null;
    entry.fishMode = 'none';
  };

  const buildEntry = (p: FishingLakeRemotePlayer): RemoteAnglerEntry => {
    const ownGeos: THREE.BufferGeometry[] = [];
    const ownMats: THREE.Material[] = [];

    const boatGroup = buildPbrRowboatMesh(boatAssets, isSoftwareGl);
    boatGroup.rotation.order = 'YXZ';
    boatGroup.position.set(p.boatX, sampleLakeWave(p.boatX, p.boatZ, 0, 0) + 0.09, p.boatZ);
    boatGroup.rotation.y = p.boatYaw;
    scene.add(boatGroup);

    // Avatar stands solidly on the raised floorboards facing player's camera lookYaw!
    const avatarPivot = new THREE.Group();
    avatarPivot.position.set(0, 0.16, 0.35);
    avatarPivot.rotation.order = 'YXZ';
    boatGroup.add(avatarPivot);

    const avatar = createAvatarRig({
      shirtColor: p.shirtColor || '#C2522C',
      hatStyle: p.hatStyle || 'none',
      isSelf: false,
      scale: 0.94,
      castShadow: !isSoftwareGl,
    });
    avatarPivot.add(avatar.group);

    // Crisp name label sprite above head (NO pulsating dots!)
    const clanName = getClanDisplayName(p.clanSlug);
    const nameSprite = createLabelSprite(p.nickname || 'Pescador', {
      bg: 'rgba(6, 24, 34, 0.90)',
      border: p.clanColor || 'rgba(103, 232, 249, 0.65)',
      color: '#FFFFFF',
      subText: clanName || undefined,
      subColor: '#FDE68A',
      scale: 0.0155,
    });
    nameSprite.position.set(0, clanName ? 2.52 : 2.38, 0);
    avatarPivot.add(nameSprite);

    // Tier-reactive PBR rod materials (cloned per player so each holds their own equipped rod & hook!)
    const rodStyle = getRodColors(p.rodTier);
    const blankMat = new THREE.MeshPhysicalMaterial({
      color: rodStyle.blank,
      roughness: rodStyle.rough,
      metalness: rodStyle.metal,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const wrapMat = new THREE.MeshPhysicalMaterial({
      color: rodStyle.wrap,
      roughness: 0.3,
      metalness: 0.65,
      clearcoat: 0.5,
    });
    const hookMat = new THREE.MeshPhysicalMaterial({
      color: getHookMetalColor(p.hookTier),
      metalness: 0.95,
      roughness: 0.14,
      clearcoat: 0.8,
    });
    ownMats.push(blankMat, wrapMat, hookMat);

    // Third-person PBR Fishing Rod anchored cleanly at the angler's right hand height
    const rodPivot = new THREE.Group();
    rodPivot.position.set(0.32, 1.24, -0.22);
    rodPivot.rotation.set(0.3, 0.08, 0);
    avatarPivot.add(rodPivot);

    const buttCap = new THREE.Mesh(buttCapGeo, chromeMat);
    buttCap.position.z = 0.28;
    const corkRear = new THREE.Mesh(corkRearGeo, corkMat);
    corkRear.position.z = 0.12;
    const reelSeat = new THREE.Mesh(reelSeatGeo, reelBodyMat);
    reelSeat.position.z = -0.08;
    const corkFore = new THREE.Mesh(corkForeGeo, corkMat);
    corkFore.position.z = -0.22;
    rodPivot.add(buttCap, corkRear, reelSeat, corkFore);

    // Multi-segment flexing blank
    const rodSegments: THREE.Group[] = [];
    let parentNode: THREE.Object3D = rodPivot;
    for (let i = 0; i < segCount; i++) {
      const segGroup = new THREE.Group();
      segGroup.position.set(0, 0, i === 0 ? -0.3 : -segLen);
      parentNode.add(segGroup);
      rodSegments.push(segGroup);

      const tube = new THREE.Mesh(segGeos[i], blankMat);
      segGroup.add(tube);

      const guideR = Math.max(0.008, 0.024 - i * 0.0028);
      const guideStem = new THREE.Mesh(guideStemGeos[i], chromeMat);
      guideStem.position.set(0, -guideR * 0.75, -segLen * 0.85);
      const guideRing = new THREE.Mesh(guideRingGeos[i], ceramicGuideMat);
      guideRing.position.set(0, -guideR * 1.45, -segLen * 0.85);
      segGroup.add(guideStem, guideRing);

      parentNode = segGroup;
    }

    const tipMarker = new THREE.Object3D();
    tipMarker.position.set(0, -0.008, -segLen);
    rodSegments[rodSegments.length - 1].add(tipMarker);

    // Spinning reel & animated crank
    const reelGroup = new THREE.Group();
    reelGroup.position.set(0, -0.075, -0.08);
    rodPivot.add(reelGroup);
    const reelStem = new THREE.Mesh(reelStemGeo, chromeMat);
    reelStem.position.set(0, 0.036, 0.01);
    const reelHousing = new THREE.Mesh(reelHousingGeo, reelBodyMat);
    reelHousing.scale.set(0.75, 0.92, 1.35);
    reelHousing.position.set(0, -0.01, 0.02);
    reelGroup.add(reelStem, reelHousing);

    const spoolPivot = new THREE.Group();
    spoolPivot.position.set(0, -0.005, -0.052);
    spoolPivot.add(new THREE.Mesh(spoolCoreGeo, chromeMat), new THREE.Mesh(spoolLineGeo, spoolLineMat));
    reelGroup.add(spoolPivot);

    const crankPivot = new THREE.Group();
    crankPivot.position.set(-0.042, -0.01, 0.02);
    const crankArm = new THREE.Mesh(crankArmGeo, chromeMat);
    crankArm.position.set(-0.006, 0.032, 0);
    const crankKnob = new THREE.Mesh(crankKnobGeo, corkMat);
    crankKnob.position.set(-0.026, 0.064, 0);
    crankPivot.add(crankArm, crankKnob);
    reelGroup.add(crankPivot);

    // World-space painted cork PBR bobber
    const bobberGroup = new THREE.Group();
    const bobTop = new THREE.Mesh(bobTopGeo, bobRedMat);
    const bobBot = new THREE.Mesh(bobBotGeo, bobCreamMat);
    const bobCollar = new THREE.Mesh(bobCollarGeo, wrapMat);
    const bobTip = new THREE.Mesh(bobTipGeo, bobCreamMat);
    bobTip.position.y = 0.2;
    const bobGlow = new THREE.Mesh(bobGlowGeo, bobGlowMat);
    bobGlow.position.y = 0.35;
    bobberGroup.add(bobTop, bobBot, bobCollar, bobTip, bobGlow);
    bobberGroup.visible = false;
    scene.add(bobberGroup);

    // World-space barbed metallic PBR hook
    const hookGroup = new THREE.Group();
    const hookMesh = new THREE.Mesh(hookGeo, hookMat);
    const hookEye = new THREE.Mesh(hookEyeGeo, hookMat);
    hookEye.position.set(0, 0.16, 0);
    const bait = new THREE.Mesh(baitGeo, baitMat);
    bait.scale.set(0.9, 1.4, 0.9);
    bait.position.set(0.08, -0.05, 0);
    hookGroup.add(hookMesh, hookEye, bait);
    hookGroup.visible = false;
    scene.add(hookGroup);

    // Dynamic catenary fishing line connecting rod tip -> bobber -> hook
    const lineArr = new Float32Array(LINE_PTS * 3);
    const lineGeo = new THREE.BufferGeometry();
    const linePosAttr = new THREE.BufferAttribute(lineArr, 3);
    linePosAttr.setUsage(THREE.DynamicDrawUsage);
    lineGeo.setAttribute('position', linePosAttr);
    ownGeos.push(lineGeo);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.9,
    });
    ownMats.push(lineMat);
    const lineMesh = new THREE.Line(lineGeo, lineMat);
    lineMesh.frustumCulled = false;
    lineMesh.visible = false;
    scene.add(lineMesh);

    const entry: RemoteAnglerEntry = {
      uid: p.uid,
      target: { ...p },
      boatGroup,
      avatarPivot,
      avatar,
      nameSprite,
      rodPivot,
      rodSegments,
      tipMarker,
      crankPivot,
      spoolPivot,
      blankMat,
      wrapMat,
      hookMat,
      bobberGroup,
      hookGroup,
      lineMesh,
      lineArr,
      linePosAttr,
      lineMat,
      fishModel: null,
      fishSpeciesSlug: null,
      fishMode: 'none',
      smoothYaw: p.lookYaw,
      smoothPitch: p.lookPitch,
      smoothCharge: p.castCharge,
      smoothBendX: p.rodBendX,
      smoothBendDown: p.rodBendDown,
      smoothTension: p.lineTension,
      smoothBobber: new THREE.Vector3(p.bobberX, p.bobberY, p.bobberZ),
      smoothHook: new THREE.Vector3(p.hookX, p.hookY, p.hookZ),
      crankAngle: 0,
      castWhipImpulse: 0,
      lastCastWhipAt: p.castWhipAt,
      appliedRodTier: p.rodTier,
      appliedHookTier: p.hookTier,
      ownGeos,
      ownMats,
    };
    entries.set(p.uid, entry);
    return entry;
  };

  const disposeEntry = (entry: RemoteAnglerEntry) => {
    clearEntryFish(entry);
    scene.remove(entry.boatGroup);
    scene.remove(entry.bobberGroup);
    scene.remove(entry.hookGroup);
    scene.remove(entry.lineMesh);
    // Dispose avatar + label sprite without disposing shared boat assets
    disposeObject3D(entry.avatarPivot);
    entry.ownGeos.forEach((g) => g.dispose());
    entry.ownMats.forEach((m) => m.dispose());
  };

  const upsert = (p: FishingLakeRemotePlayer) => {
    const existing = entries.get(p.uid);
    if (!existing) {
      buildEntry(p);
      notifyBoats();
      return;
    }
    const slotMoved =
      Math.abs(existing.target.boatX - p.boatX) > 0.05 ||
      Math.abs(existing.target.boatZ - p.boatZ) > 0.05;
    if (p.castWhipAt > existing.lastCastWhipAt) {
      existing.lastCastWhipAt = p.castWhipAt;
      existing.castWhipImpulse = 1.0;
    }
    if (
      p.shirtColor !== existing.target.shirtColor ||
      p.hatStyle !== existing.target.hatStyle
    ) {
      existing.avatar.setAppearance(p.shirtColor, p.hatStyle);
    }
    existing.target = { ...p };
    if (slotMoved) notifyBoats();
  };

  const setAll = (players: FishingLakeRemotePlayer[]) => {
    const keepUids = new Set(players.map((p) => p.uid));
    for (const [uid, entry] of entries.entries()) {
      if (!keepUids.has(uid)) {
        disposeEntry(entry);
        entries.delete(uid);
      }
    }
    for (const p of players) {
      upsert(p);
    }
    notifyBoats();
  };

  const remove = (uid: string) => {
    const existing = entries.get(uid);
    if (!existing) return;
    disposeEntry(existing);
    entries.delete(uid);
    notifyBoats();
  };

  const update = (dt: number, elapsed: number, bossAmt: number) => {
    for (const e of entries.values()) {
      const p = e.target;

      // 1. Buoyant rowboat motion anchored at player's assigned slot
      const boatY = sampleLakeWave(p.boatX, p.boatZ, elapsed, bossAmt);
      e.boatGroup.position.set(p.boatX, boatY + 0.09, p.boatZ);
      e.boatGroup.rotation.y = p.boatYaw;
      const phaseShift = p.slotIndex * 1.17;
      e.boatGroup.rotation.z = Math.sin(elapsed * 1.15 + phaseShift) * (0.016 + bossAmt * 0.028);
      e.boatGroup.rotation.x = Math.cos(elapsed * 0.92 + phaseShift + 0.5) * (0.012 + bossAmt * 0.022);

      // 2. Smooth 360° camera look orientation (remote torso/arms rotate to match where they look!)
      e.smoothYaw = dampAngle(e.smoothYaw, p.lookYaw - p.boatYaw, 10, dt);
      e.smoothPitch = THREE.MathUtils.damp(e.smoothPitch, p.lookPitch, 10, dt);
      e.avatarPivot.rotation.y = e.smoothYaw;
      e.smoothCharge = THREE.MathUtils.damp(e.smoothCharge, p.phase === 'charging' ? p.castCharge : 0, 12, dt);
      e.smoothBendX = THREE.MathUtils.damp(e.smoothBendX, p.rodBendX, 10, dt);
      e.smoothBendDown = THREE.MathUtils.damp(e.smoothBendDown, p.rodBendDown, 10, dt);
      e.smoothTension = THREE.MathUtils.damp(e.smoothTension, p.lineTension, 10, dt);
      e.castWhipImpulse = Math.max(0, e.castWhipImpulse - dt * 3.1);

      // 3. Sync rod & hook tier PBR materials dynamically if they switch gear
      if (p.rodTier !== e.appliedRodTier) {
        e.appliedRodTier = p.rodTier;
        const st = getRodColors(p.rodTier);
        e.blankMat.color.setHex(st.blank);
        e.blankMat.roughness = st.rough;
        e.blankMat.metalness = st.metal;
        e.wrapMat.color.setHex(st.wrap);
      }
      if (p.hookTier !== e.appliedHookTier) {
        e.appliedHookTier = p.hookTier;
        e.hookMat.color.setHex(getHookMetalColor(p.hookTier));
      }

      // 4. Pose angler arms holding & reeling the rod!
      e.avatar.animateWalk(elapsed, false, Math.PI);
      const armPitch = -0.82 + e.smoothPitch * 0.55 - e.smoothCharge * 0.65 + e.castWhipImpulse * 0.52;
      e.avatar.rightArm.rotation.set(armPitch, -0.15, -0.18);
      if (p.reeling) {
        e.crankAngle += dt * 12.0;
        e.spoolPivot.rotation.z = -e.crankAngle * 1.6;
        e.avatar.leftArm.rotation.set(-0.92 + Math.sin(e.crankAngle) * 0.16, 0.28, 0.22);
      } else {
        e.avatar.leftArm.rotation.set(armPitch + 0.08, 0.24, 0.18);
      }
      e.crankPivot.rotation.x = e.crankAngle;

      // 5. Rod swing + progressive multi-segment bending matching exact live state
      const tensionShudder =
        e.smoothTension > 0.76 && (p.phase === 'reeling' || p.phase === 'bite')
          ? Math.sin(elapsed * 60) * (e.smoothTension - 0.76) * 0.3
          : 0;
      const rodPitch =
        0.26 +
        e.smoothPitch * 0.62 +
        e.smoothCharge * 0.85 -
        e.castWhipImpulse * 0.72 -
        e.smoothBendDown * 0.16;
      e.rodPivot.rotation.set(rodPitch, 0.08 + e.smoothBendX * 0.26, -e.smoothBendX * 0.22);

      const segBendDown = e.smoothBendDown + e.smoothCharge * 0.28 - e.castWhipImpulse * 0.35 + tensionShudder;
      for (let i = 0; i < e.rodSegments.length; i++) {
        const w = Math.pow((i + 1) / e.rodSegments.length, 1.45);
        e.rodSegments[i].rotation.x = -segBendDown * 0.22 * w;
        e.rodSegments[i].rotation.y = e.smoothBendX * 0.12 * w;
      }

      e.boatGroup.updateMatrixWorld(true);
      e.tipMarker.getWorldPosition(_tipWorld);

      // 6. Sync world-space bobber, hook, fishing line & 3D PBR fish (hooked fight OR caught trophy!)
      const isCastOut =
        p.phase === 'flying' || p.phase === 'waiting' || p.phase === 'bite' || p.phase === 'reeling';
      const isDangling = p.phase === 'idle' || p.phase === 'charging' || p.phase === 'escaped';

      if (isDangling) {
        e.avatarPivot.getWorldQuaternion(_tmpQuat);
        _rodFwd.set(0, 0, -1).applyQuaternion(_tmpQuat);
        _rodRight.set(1, 0, 0).applyQuaternion(_tmpQuat);
        const swayX = Math.sin(elapsed * 1.8 + phaseShift) * 0.08;
        const swayZ = e.smoothCharge * 0.22 - e.castWhipImpulse * 0.3;
        _dangBobPos.copy(_tipWorld).addScaledVector(_rodRight, swayX).addScaledVector(_rodFwd, swayZ);
        _dangBobPos.y -= 0.48;
        _dangHookPos.copy(_dangBobPos).addScaledVector(_rodRight, swayX * 0.4);
        _dangHookPos.y -= 0.34;

        e.bobberGroup.visible = true;
        e.bobberGroup.position.copy(_dangBobPos);
        e.bobberGroup.scale.setScalar(0.5);
        e.hookGroup.visible = true;
        e.hookGroup.position.copy(_dangHookPos);
        e.hookGroup.scale.setScalar(0.65);

        e.lineMesh.visible = true;
        for (let i = 0; i < LINE_PTS; i++) {
          const t = i / (LINE_PTS - 1);
          if (t <= 0.62) _midPt.lerpVectors(_tipWorld, _dangBobPos, t / 0.62);
          else _midPt.lerpVectors(_dangBobPos, _dangHookPos, (t - 0.62) / 0.38);
          e.lineArr[i * 3] = _midPt.x;
          e.lineArr[i * 3 + 1] = _midPt.y;
          e.lineArr[i * 3 + 2] = _midPt.z;
        }
        e.linePosAttr.needsUpdate = true;
        e.lineMat.color.copy(_colorWhite);
        e.lineMat.opacity = 0.85;
      } else if (isCastOut) {
        const lerpLambda = p.phase === 'flying' ? 22 : 14;
        e.smoothBobber.x = THREE.MathUtils.damp(e.smoothBobber.x, p.bobberX, lerpLambda, dt);
        e.smoothBobber.y = THREE.MathUtils.damp(e.smoothBobber.y, p.bobberY, lerpLambda, dt);
        e.smoothBobber.z = THREE.MathUtils.damp(e.smoothBobber.z, p.bobberZ, lerpLambda, dt);
        e.smoothHook.x = THREE.MathUtils.damp(e.smoothHook.x, p.hookX, lerpLambda, dt);
        e.smoothHook.y = THREE.MathUtils.damp(e.smoothHook.y, p.hookY, lerpLambda, dt);
        e.smoothHook.z = THREE.MathUtils.damp(e.smoothHook.z, p.hookZ, lerpLambda, dt);

        e.bobberGroup.visible = true;
        e.bobberGroup.position.copy(e.smoothBobber);
        e.bobberGroup.scale.setScalar(1.0);
        e.bobberGroup.rotation.set(0, 0, Math.sin(elapsed * 2.6 + phaseShift) * 0.1);

        e.hookGroup.visible = p.phase !== 'reeling' || !p.fishSpeciesSlug;
        e.hookGroup.position.copy(e.smoothHook);
        e.hookGroup.scale.setScalar(1.0);

        e.lineMesh.visible = true;
        const sag = THREE.MathUtils.lerp(1.2, 0.04, THREE.MathUtils.clamp(e.smoothTension, 0, 1));
        const vibe = e.smoothTension > 0.7 ? (e.smoothTension - 0.7) * 0.14 : 0;
        for (let i = 0; i < LINE_PTS; i++) {
          const t = i / (LINE_PTS - 1);
          if (t <= 0.85) {
            const u = t / 0.85;
            _midPt.lerpVectors(_tipWorld, e.smoothBobber, u);
            _midPt.y -= Math.sin(u * Math.PI) * sag;
            if (vibe > 0) _midPt.y += Math.sin(u * 22 + elapsed * 72) * vibe * Math.sin(u * Math.PI);
          } else {
            _midPt.lerpVectors(e.smoothBobber, e.smoothHook, (t - 0.85) / 0.15);
          }
          e.lineArr[i * 3] = _midPt.x;
          e.lineArr[i * 3 + 1] = _midPt.y;
          e.lineArr[i * 3 + 2] = _midPt.z;
        }
        e.linePosAttr.needsUpdate = true;
        if (e.smoothTension < 0.6) e.lineMat.color.copy(_colorWhite);
        else if (e.smoothTension < 0.82) {
          e.lineMat.color.lerpColors(_colorWhite, _colorAmber, (e.smoothTension - 0.6) / 0.22);
        } else {
          e.lineMat.color.lerpColors(_colorAmber, _colorTense, Math.min(1, (e.smoothTension - 0.82) / 0.18));
        }
        e.lineMat.opacity = 0.88 + Math.min(0.12, e.smoothTension * 0.12);
      } else {
        e.bobberGroup.visible = false;
        e.hookGroup.visible = false;
        e.lineMesh.visible = false;
      }

      // 7. Live 3D PBR Hooked Fish Fight or Caught Trophy Showcase!
      const wantMode: 'none' | 'hooked' | 'caught' =
        p.phase === 'reeling' && p.fishSpeciesSlug
          ? 'hooked'
          : p.phase === 'caught' && p.fishSpeciesSlug
            ? 'caught'
            : 'none';
      if (wantMode !== e.fishMode || (wantMode !== 'none' && p.fishSpeciesSlug !== e.fishSpeciesSlug)) {
        clearEntryFish(e);
        if (wantMode !== 'none' && p.fishSpeciesSlug) {
          const sp = FISH_SPECIES_BY_SLUG.get(p.fishSpeciesSlug);
          if (sp) {
            const isMega = sp.slug === MEGALODON_SLUG;
            const mdl = buildPbrFishModel(sp, maxAnisotropy, wantMode === 'hooked' ? (isMega ? 1.1 : 1.28) : 1.0);
            if (wantMode === 'caught') {
              const targetSpan = isMega ? 1.5 : 1.05;
              mdl.group.scale.setScalar(targetSpan / Math.max(0.6, mdl.length));
              mdl.group.position.set(0, 1.48, -0.78);
              mdl.group.rotation.set(0.08, Math.PI * 0.48, 0.02);
              e.avatarPivot.add(mdl.group);
            } else {
              scene.add(mdl.group);
            }
            e.fishModel = mdl;
            e.fishSpeciesSlug = p.fishSpeciesSlug;
            e.fishMode = wantMode;
          }
        }
      }

      if (e.fishModel) {
        if (e.fishMode === 'hooked') {
          e.fishModel.group.position.copy(e.smoothHook);
          const dxF = e.smoothHook.x - p.boatX;
          const dzF = e.smoothHook.z - p.boatZ;
          e.fishModel.group.rotation.y = Math.atan2(dxF, dzF) + Math.PI * 0.4 * Math.sign(p.fishSideVel || 0);
          e.fishModel.group.rotation.x = p.fishJumpArc > 0 ? -Math.cos(p.fishJumpArc * Math.PI) * 0.7 : 0;
          e.fishModel.animate(elapsed, p.fishJumpArc > 0 ? 22 : 14, 0.42, 0);
        } else if (e.fishMode === 'caught') {
          e.fishModel.group.rotation.y = Math.PI * 0.48 + Math.sin(elapsed * 1.4) * 0.2;
          e.fishModel.group.position.y = 1.48 + Math.sin(elapsed * 2.2) * 0.03;
          e.fishModel.animate(elapsed, 6.5, 0.2, 0);
        }
      }
    }
  };

  const dispose = () => {
    for (const entry of entries.values()) {
      disposeEntry(entry);
    }
    entries.clear();
    sharedGeos.forEach((g) => g.dispose());
    sharedMats.forEach((m) => m.dispose());
  };

  return {
    setAll,
    upsert,
    remove,
    getCount: () => entries.size,
    getBoatPositions,
    update,
    dispose,
  };
}
