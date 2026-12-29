import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  Anchor,
  Compass,
  FastForward,
  Heart,
  Radio,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { createStudioRenderer, disposeObject3D } from '../game/threeShared.ts';
import {
  SUBMARINE_QUALITY_PRESETS,
  UnderwaterCinematicShader,
  createSubmarineTexturePack,
  createVolumetricRayMaterial,
  getSavedSubmarineQuality,
  playSubmarineLaunchSfx,
  saveSubmarineQuality,
  type SubmarineQualityTier,
  type SubmarineTexturePack,
} from '../game/submarinePBR3D.ts';
import { LAUNCH_DURATION_SEC, buildSubmarineLaunchRig } from '../game/submarineLaunch3D.ts';
import {
  ABYSS_BOSS_BY_ID,
  ABYSS_RARITY_META,
  SUBMARINE_BOSS_TRIGGER_GZC,
  SUBMARINE_DAILY_CAP,
  SUBMARINE_MAX_DEPTH,
  SUBMARINE_MAX_DIVE_SECONDS,
  SUBMARINE_MIN_DEPTH,
  SUBMARINE_SCARE_CHANCE,
  getAbyssZoneForDepth,
  rollAbyssSpeciesForDepth,
  type AbyssBossDef,
  type AbyssBossId,
  type AbyssSpeciesDef,
  type SubmarineBossDefeatResponse,
  type SubmarineBossTriggerResponse,
  type SubmarineCaptureResponse,
  type SubmarineStartResponse,
} from '../shared/submarine.ts';
import {
  buildAbyssBoss3D,
  buildDeformedBasaltRockGeometry,
  buildRealPbrHarpoonGun3D,
  buildSculptedAbyssCreature3D,
  buildSculptedBombFish3D,
  buildSculptedSpikeFish3D,
  createRealSpearProjectile3D,
  playBossAudioSfx,
  type AbyssBossHandle,
  type CreatureParts,
} from '../game/submarineMonsters3D.ts';
import type { BootstrapResponse } from '../shared/types.ts';

interface SubmarineAbyss3DProps {
  initialEarnedToday: number;
  initialPractice: boolean;
  onClose: () => void;
  onApplyState?: (state: BootstrapResponse) => void;
  onNotify?: (text: string) => void;
  onStatsUpdate?: (earnedToday: number, remainingCap: number, practice: boolean) => void;
}

interface CatchBanner {
  id: number;
  species: AbyssSpeciesDef;
  rewardGzc: number;
  practice: boolean;
  hitCap: boolean;
}

const QUALITY_ORDER: SubmarineQualityTier[] = ['low', 'medium', 'high', 'ultra'];
const BOSS_SEEN_STORAGE_KEY = 'alcala_sub_boss_seen_reset_v1';

interface ViewTuning {
  portraitT: number;
  baseFov: number;
  cockpitScale: number;
  cockpitZ: number;
  spawnX: number;
  despawnX: number;
}

function getViewTuning(aspect: number): ViewTuning {
  const portraitT = Math.max(0, Math.min(1, (1.05 - aspect) / 0.58));
  return {
    portraitT,
    baseFov: 60 + 28 * portraitT,
    cockpitScale: 1.0 - 0.28 * portraitT,
    cockpitZ: -0.58 * portraitT,
    spawnX: 13.5 - 4.0 * portraitT,
    despawnX: 16.5 - 3.5 * portraitT,
  };
}

const BOMB_SPECIES_STUB: AbyssSpeciesDef = {
  slug: 'pez-bomba',
  name: 'Pez Bomba',
  rarity: 'epico',
  rarityLabel: 'Peligro',
  archetype: 'isopod',
  valueGzc: 0,
  hp: 1,
  speed: 0.88,
  scale: 1.06,
  minDepth: 80,
  maxDepth: 1_450,
  spawnWeight: 0,
  bodyColor: '#261d1c',
  glowColor: '#ef4444',
  lore: 'Si lo golpeas con el arpón explota contra el casco.',
};

const SPIKE_SPECIES_STUB: AbyssSpeciesDef = {
  slug: 'pez-pincho',
  name: 'Pez Pincho',
  rarity: 'epico',
  rarityLabel: 'Peligro',
  archetype: 'isopod',
  valueGzc: 0,
  hp: 1,
  speed: 1.06,
  scale: 1.04,
  minDepth: 80,
  maxDepth: 1_450,
  spawnWeight: 0,
  bodyColor: '#241633',
  glowColor: '#84cc16',
  lore: 'Sus púas venenosas perforan el casco y quitan 1 vida.',
};

export const SubmarineAbyss3D: React.FC<SubmarineAbyss3DProps> = ({
  initialEarnedToday,
  initialPractice,
  onClose,
  onApplyState,
  onNotify,
  onStatsUpdate,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<string | null>(null);
  const onApplyStateRef = useRef(onApplyState);
  onApplyStateRef.current = onApplyState;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const onStatsUpdateRef = useRef(onStatsUpdate);
  onStatsUpdateRef.current = onStatsUpdate;

  const [qualityTier, setQualityTier] = useState<SubmarineQualityTier>(() => getSavedSubmarineQuality());
  const qualityTierRef = useRef<SubmarineQualityTier>(qualityTier);
  qualityTierRef.current = qualityTier;
  const [showQualityMenu, setShowQualityMenu] = useState(false);

  const skipLaunchRef = useRef(false);
  const [launchState, setLaunchState] = useState<{ active: boolean; label: string }>({
    active: true,
    label: 'Desplegando grúa en altamar…',
  });

  const [hud, setHud] = useState({
    depth: SUBMARINE_MIN_DEPTH,
    zoneName: 'Zona Crepuscular',
    earnedToday: initialEarnedToday,
    remainingCap: Math.max(0, SUBMARINE_DAILY_CAP - initialEarnedToday),
    practice: initialPractice,
    catches: 0,
    lives: 2,
    gameOver: false,
    harpoonReady: true,
    sonarCooldown: 0,
    scareFlash: false,
    blastFlash: false,
  });
  const [bossHud, setBossHud] = useState<{
    active: boolean;
    phase: 'clearing' | 'approach' | 'fight' | 'defeat';
    def: AbyssBossDef | null;
    hp: number;
    maxHp: number;
    stunned: boolean;
    lungeWarning: boolean;
  }>({
    active: false,
    phase: 'clearing',
    def: null,
    hp: 0,
    maxHp: 1,
    stunned: false,
    lungeWarning: false,
  });
  const [victoryInfo, setVictoryInfo] = useState<{
    boss: AbyssBossDef;
    rewardGzc: number;
    earnedToday: number;
  } | null>(null);
  const [banner, setBanner] = useState<CatchBanner | null>(null);
  const [blastWarning, setBlastWarning] = useState<string | null>(null);
  const [targetName, setTargetName] = useState<string>('');
  const [targetIsBomb, setTargetIsBomb] = useState(false);
  const [reticlePos, setReticlePos] = useState({ x: 50, y: 46 });
  const [showHint, setShowHint] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const earnedRef = useRef(initialEarnedToday);
  const practiceRef = useRef(initialPractice);
  const catchesRef = useRef(0);
  const livesRef = useRef(2);
  const bossAvailableRef = useRef(false);
  const bossResetIsoRef = useRef('');
  const sonarTriggerRef = useRef(0);
  const bannerIdRef = useRef(1);

  const handleSelectQuality = (tier: SubmarineQualityTier) => {
    setQualityTier(tier);
    qualityTierRef.current = tier;
    saveSubmarineQuality(tier);
    setShowQualityMenu(false);
  };

  // Hide the bottom control hint automatically after 5 seconds of gameplay (after launch ends)
  useEffect(() => {
    if (launchState.active) return;
    const t = window.setTimeout(() => setShowHint(false), 5000);
    return () => window.clearTimeout(t);
  }, [launchState.active]);

  useEffect(() => {
    if (!blastWarning) return;
    const t = window.setTimeout(() => setBlastWarning(null), 2100);
    return () => window.clearTimeout(t);
  }, [blastWarning]);

  // Start server-authoritative dive session asynchronously while crane launch animates!
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authFetch('/api/submarine/start', { method: 'POST' });
        const data = (await res.json()) as SubmarineStartResponse & { error?: string };
        if (!res.ok) {
          if (active) setErrorMsg(data.error ?? 'No se pudo sumergir el submarino.');
          return;
        }
        if (!active) return;
        sessionRef.current = data.sessionId;
        earnedRef.current = data.earnedToday;
        practiceRef.current = data.practice;
        const resetIso = data.nextResetIso ?? '';
        bossResetIsoRef.current = resetIso;
        let seenLocal = false;
        if (resetIso) {
          try {
            seenLocal = window.localStorage.getItem(BOSS_SEEN_STORAGE_KEY) === resetIso;
          } catch {
            seenLocal = false;
          }
        }
        bossAvailableRef.current = Boolean(data.bossAvailableToday) && !seenLocal && !data.practice;
        setHud((prev) => ({
          ...prev,
          earnedToday: data.earnedToday,
          remainingCap: data.remainingCap,
          practice: data.practice,
        }));
      } catch {
        if (active) setErrorMsg('Error de conexión con la escotilla del submarino.');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), 2600);
    return () => window.clearTimeout(t);
  }, [banner]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const initialQ = SUBMARINE_QUALITY_PRESETS[qualityTierRef.current];
    const rect = mount.getBoundingClientRect();
    const width = Math.max(320, rect.width || window.innerWidth);
    const height = Math.max(260, rect.height || window.innerHeight);

    const studio = createStudioRenderer(mount);
    const { renderer, isSoftwareGl, maxAnisotropy } = studio;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl && initialQ.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    let adaptivePixelRatio = isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, initialQ.maxPixelRatio);
    renderer.setPixelRatio(adaptivePixelRatio);
    renderer.setSize(width, height, false);

    // Cached PBR texture pack (hull, basalt rock, wet fish scales, deck, caustics, glass droplets, gauges)
    const texPack = createSubmarineTexturePack(maxAnisotropy);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x051018);
    const fog = new THREE.FogExp2(0x06151f, 0.022);
    scene.fog = fog;

    // Studio environment map so brushed steel, brass gauges, wet scales & dome glass reflect crisply
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.045).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.34;
    pmrem.dispose();

    let viewTuning = getViewTuning(width / height);
    const camera = new THREE.PerspectiveCamera(viewTuning.baseFov, width / height, 0.1, 130);
    camera.position.set(0, 0, 0);

    // Warm/cool ambient ocean fill
    const hemi = new THREE.HemisphereLight(0x285670, 0x090509, 0.72);
    scene.add(hemi);

    // Twin submarine bow floodlights cutting cleanly into the abyss
    const spotL = new THREE.SpotLight(0xd6f2ff, 11.5, 48, Math.PI * 0.25, 0.72, 1.32);
    spotL.position.set(-1.6, -0.35, -0.8);
    spotL.target.position.set(-0.55, -0.1, -18);
    const spotR = new THREE.SpotLight(0xd6f2ff, 11.5, 48, Math.PI * 0.25, 0.72, 1.32);
    spotR.position.set(1.6, -0.35, -0.8);
    spotR.target.position.set(0.55, -0.1, -18);
    scene.add(spotL, spotL.target, spotR, spotR.target);

    // Subtle crimson emergency cockpit strobe (alarms during jump scares, explosions & deep zone)
    const alarmLight = new THREE.PointLight(0xdc2626, 0.32, 10, 2);
    alarmLight.position.set(0, 1.05, -0.6);
    scene.add(alarmLight);

    // ------------------------------------------------------------------
    // Open-Sea Crane Launch Rig (plays right on "Sumergirse")
    // ------------------------------------------------------------------
    const launchRig = buildSubmarineLaunchRig(texPack, initialQ, isSoftwareGl);
    scene.add(launchRig.root);

    // ------------------------------------------------------------------
    // Volumetric Floodlight Cones (GLSL animated shimmer shafts)
    // ------------------------------------------------------------------
    const floodCones = new THREE.Group();
    const coneMatL = createVolumetricRayMaterial(0x7dd3fc, 0.11);
    const coneMatR = createVolumetricRayMaterial(0x7dd3fc, 0.11);
    const coneGeo = new THREE.ConeGeometry(4.4, 24, 18, 1, true);
    coneGeo.translate(0, -12, 0);
    coneGeo.rotateX(Math.PI / 2);
    const coneL = new THREE.Mesh(coneGeo, coneMatL);
    coneL.position.set(-1.7, -0.45, -1.2);
    coneL.rotation.y = -0.08;
    const coneR = new THREE.Mesh(coneGeo, coneMatR);
    coneR.position.set(1.7, -0.45, -1.2);
    coneR.rotation.y = 0.08;
    floodCones.add(coneL, coneR);
    floodCones.visible = false;
    scene.add(floodCones);

    // ------------------------------------------------------------------
    // Heavy Riveted PBR Submarine Cockpit + Acrylic Dome + 3 Analog Gauges
    // ------------------------------------------------------------------
    const hullMat = new THREE.MeshStandardMaterial({
      map: texPack.hull.map,
      normalMap: texPack.hull.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: texPack.hull.roughnessMap,
      metalnessMap: texPack.hull.metalnessMap,
      color: 0x45505c,
      roughness: 0.52,
      metalness: 0.84,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xb68642,
      roughness: 0.28,
      metalness: 0.9,
      clearcoat: initialQ.enableClearcoat ? 0.35 : 0,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x7c8ea3,
      roughness: 0.24,
      metalness: 0.92,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: texPack.hazard,
      roughness: 0.58,
      metalness: 0.25,
    });

    const cockpitGroup = new THREE.Group();
    cockpitGroup.scale.setScalar(viewTuning.cockpitScale);
    cockpitGroup.position.z = viewTuning.cockpitZ;
    cockpitGroup.visible = false;
    camera.add(cockpitGroup);
    scene.add(camera);

    const frameOuter = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.38, 14, 36), hullMat);
    frameOuter.position.set(0, 0, -1.75);
    frameOuter.scale.set(1.38, 0.98, 1.0);
    cockpitGroup.add(frameOuter);

    const brassTrim = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.06, 12, 36), brassMat);
    brassTrim.position.set(0, 0, -1.68);
    brassTrim.scale.set(1.38, 0.98, 1.0);
    cockpitGroup.add(brassTrim);

    // Subtle yellow/black industrial caution collar along lower sill
    const cautionBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.075, 0.12), hazardMat);
    cautionBar.position.set(0, -1.32, -1.55);
    cockpitGroup.add(cautionBar);

    // Thick acrylic viewport glass rim overlay with condensation normal map (keeps center clear!)
    const domeGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xa5d8f3,
      normalMap: texPack.glassNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: initialQ.enableClearcoat ? 0.9 : 0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
    });
    const domeGlass = new THREE.Mesh(new THREE.CircleGeometry(1.9, 32), domeGlassMat);
    domeGlass.position.set(0, 0, -1.64);
    domeGlass.scale.set(1.35, 0.95, 1);
    domeGlass.renderOrder = 2;
    cockpitGroup.add(domeGlass);

    // Instanced heavy brass viewport rivets (1 draw call instead of 16!)
    const rivetGeo = new THREE.CylinderGeometry(0.042, 0.048, 0.06, 6);
    rivetGeo.rotateX(Math.PI / 2);
    const rivetInst = new THREE.InstancedMesh(rivetGeo, brassMat, 20);
    const rDummy = new THREE.Object3D();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      rDummy.position.set(Math.cos(a) * 2.52, Math.sin(a) * 1.78, -1.42);
      rDummy.rotation.set(0, 0, a);
      rDummy.updateMatrix();
      rivetInst.setMatrixAt(i, rDummy.matrix);
    }
    rivetInst.instanceMatrix.needsUpdate = true;
    cockpitGroup.add(rivetInst);

    // 3 Crisp Analog Brass Pressure Gauges
    const gaugeDepth = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 20),
      new THREE.MeshBasicMaterial({ map: texPack.gaugeDepth }),
    );
    gaugeDepth.position.set(-1.38, -0.78, -1.35);
    gaugeDepth.rotation.y = 0.25;
    cockpitGroup.add(gaugeDepth);

    const gaugeHull = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 20),
      new THREE.MeshBasicMaterial({ map: texPack.gaugeHull }),
    );
    gaugeHull.position.set(1.38, -0.78, -1.35);
    gaugeHull.rotation.y = -0.25;
    cockpitGroup.add(gaugeHull);

    const gaugePress = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 18),
      new THREE.MeshBasicMaterial({ map: texPack.gaugePress }),
    );
    gaugePress.position.set(-0.92, -0.96, -1.37);
    gaugePress.rotation.y = 0.16;
    cockpitGroup.add(gaugePress);

    // Bow-mounted Real PBR Pneumatic Harpoon Turret (points forward along +Z!)
    const turretBase = new THREE.Group();
    turretBase.position.set(0, -0.92, -1.75);
    cockpitGroup.add(turretBase);

    const mountRing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.18, 14), hullMat);
    turretBase.add(mountRing);

    const turretAim = new THREE.Group();
    turretAim.position.set(0, 0.14, 0);
    turretBase.add(turretAim);

    const harpoonGun = buildRealPbrHarpoonGun3D(texPack, initialQ.enableClearcoat);
    turretAim.add(harpoonGun.root);

    const flyingSpear = createRealSpearProjectile3D(texPack);
    const flyGlowTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.068, 0.28, 6),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72 }),
    );
    flyGlowTip.rotation.x = Math.PI / 2;
    flyGlowTip.position.z = 1.62;
    flyingSpear.add(flyGlowTip);
    flyingSpear.visible = false;
    scene.add(flyingSpear);

    const cablePositions = new Float32Array(6);
    const cableGeo = new THREE.BufferGeometry();
    cableGeo.setAttribute('position', new THREE.BufferAttribute(cablePositions, 3));
    const cableMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.95 });
    const cableLine = new THREE.Line(cableGeo, cableMat);
    cableLine.visible = false;
    scene.add(cableLine);

    // ------------------------------------------------------------------
    // Deformed Volcanic Basalt Canyon Cliffs (3 distinct sculpted rock variants)
    // ------------------------------------------------------------------
    const wallRockMat = new THREE.MeshStandardMaterial({
      map: texPack.rock.map,
      normalMap: texPack.rock.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: texPack.rock.roughnessMap,
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.1,
    });
    const farRockMat = new THREE.MeshStandardMaterial({
      map: texPack.rock.map,
      color: 0x1a2630,
      roughness: 0.96,
      metalness: 0.05,
    });

    const rockVariants = [
      buildDeformedBasaltRockGeometry(11, 2),
      buildDeformedBasaltRockGeometry(23, 2),
      buildDeformedBasaltRockGeometry(37, 2),
    ];
    const maxNearPerVariant = Math.ceil(SUBMARINE_QUALITY_PRESETS.ultra.pillarCount / rockVariants.length);
    const rockPalette = [0x3d4f5d, 0x2c3c46, 0x4b616d, 0x283540, 0x35484f];
    interface PillarSeed {
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rx: number;
      ry: number;
      rz: number;
    }
    const nearRockInsts: THREE.InstancedMesh[] = [];
    const nearRockSeeds: PillarSeed[][] = [];
    const tintColor = new THREE.Color();

    for (let v = 0; v < rockVariants.length; v++) {
      const inst = new THREE.InstancedMesh(rockVariants[v], wallRockMat, maxNearPerVariant);
      inst.count = Math.ceil(
        (isSoftwareGl ? Math.min(28, initialQ.pillarCount) : initialQ.pillarCount) / rockVariants.length,
      );
      inst.frustumCulled = false;
      const seeds: PillarSeed[] = [];
      for (let i = 0; i < maxNearPerVariant; i++) {
        const side = (i + v) % 2 === 0 ? -1 : 1;
        seeds.push({
          x: side * (12.2 + Math.random() * 9.5),
          y: -28 + Math.random() * 60,
          z: -6.5 - Math.random() * 29,
          sx: 1.55 + Math.random() * 1.45,
          sy: 1.7 + Math.random() * 2.4,
          sz: 1.35 + Math.random() * 1.55,
          rx: (Math.random() - 0.5) * 0.45,
          ry: Math.random() * Math.PI * 2,
          rz: (Math.random() - 0.5) * 0.35,
        });
        tintColor.setHex(rockPalette[(i + v * 2) % rockPalette.length]);
        inst.setColorAt(i, tintColor);
      }
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.visible = false;
      scene.add(inst);
      nearRockInsts.push(inst);
      nearRockSeeds.push(seeds);
    }

    // Far LOD jagged basalt spire silhouettes for deep abyss parallax
    const maxFarPillars = SUBMARINE_QUALITY_PRESETS.ultra.farPillarCount;
    const farPillarGeo = buildDeformedBasaltRockGeometry(53, 1);
    const farPillarInst = new THREE.InstancedMesh(farPillarGeo, farRockMat, maxFarPillars);
    farPillarInst.count = isSoftwareGl ? Math.min(14, initialQ.farPillarCount) : initialQ.farPillarCount;
    farPillarInst.frustumCulled = false;
    const farSeeds: PillarSeed[] = [];
    for (let i = 0; i < maxFarPillars; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      farSeeds.push({
        x: side * (22 + Math.random() * 15),
        y: -32 + Math.random() * 66,
        z: -24 - Math.random() * 26,
        sx: 2.8 + Math.random() * 2.6,
        sy: 3.4 + Math.random() * 3.8,
        sz: 2.4 + Math.random() * 2.6,
        rx: (Math.random() - 0.5) * 0.3,
        ry: Math.random() * Math.PI * 2,
        rz: (Math.random() - 0.5) * 0.3,
      });
    }
    farPillarInst.visible = false;
    scene.add(farPillarInst);

    // Bleached whale ribcage drifting silently upward in the abyss
    const ribGroup = new THREE.Group();
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0x7c7669,
      roughness: 0.82,
      metalness: 0.04,
      normalMap: texPack.rock.normalMap,
      normalScale: new THREE.Vector2(0.3, 0.3),
    });
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.22, 8, 18, Math.PI * 0.85), boneMat);
      rib.position.set(0, -r * 1.8, -18 - r * 0.8);
      rib.rotation.z = Math.PI * 0.58;
      rib.rotation.y = 0.22;
      ribGroup.add(rib);
    }
    ribGroup.position.set(-4.5, -18, 0);
    ribGroup.visible = false;
    scene.add(ribGroup);

    // Marine snow particles (dynamic drawRange for live quality switching!)
    const maxSnow = SUBMARINE_QUALITY_PRESETS.ultra.snowCount;
    const snowPos = new Float32Array(maxSnow * 3);
    for (let i = 0; i < maxSnow; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 32;
      snowPos[i * 3 + 1] = (Math.random() - 0.5) * 28;
      snowPos[i * 3 + 2] = -2.2 - Math.random() * 28;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    snowGeo.setDrawRange(0, isSoftwareGl ? Math.min(160, initialQ.snowCount) : initialQ.snowCount);
    const snowMat = new THREE.PointsMaterial({
      map: texPack.particleSoft,
      size: 0.24,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    snowPoints.visible = false;
    scene.add(snowPoints);

    // Specular rising air bubbles (dynamic drawRange!)
    const maxBubbles = SUBMARINE_QUALITY_PRESETS.ultra.bubbleCount;
    const bubPos = new Float32Array(maxBubbles * 3);
    for (let i = 0; i < maxBubbles; i++) {
      bubPos[i * 3] = (Math.random() - 0.5) * 18;
      bubPos[i * 3 + 1] = (Math.random() - 0.5) * 20;
      bubPos[i * 3 + 2] = -2.0 - Math.random() * 14;
    }
    const bubGeo = new THREE.BufferGeometry();
    bubGeo.setAttribute('position', new THREE.BufferAttribute(bubPos, 3));
    bubGeo.setDrawRange(0, isSoftwareGl ? Math.min(55, initialQ.bubbleCount) : initialQ.bubbleCount);
    const bubMat = new THREE.PointsMaterial({
      map: texPack.bubbleRing,
      size: 0.34,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const bubblePoints = new THREE.Points(bubGeo, bubMat);
    bubblePoints.visible = false;
    scene.add(bubblePoints);

    // ------------------------------------------------------------------
    // Post-Processing Composer (Bloom + Underwater Cinematic Shader + ACES OutputPass)
    // ------------------------------------------------------------------
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let cinematicPass: ShaderPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(adaptivePixelRatio);
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(160, Math.floor(width * 0.5)), Math.max(120, Math.floor(height * 0.5))),
        0.38,
        0.52,
        0.78,
      );
      bloomPass.enabled = initialQ.enableBloom;
      composer.addPass(bloomPass);

      cinematicPass = new ShaderPass(UnderwaterCinematicShader);
      cinematicPass.enabled = initialQ.enableCinematicPass;
      composer.addPass(cinematicPass);

      composer.addPass(new OutputPass());
    }

    // Burst particles & shockwaves
    interface BurstPart {
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      life: number;
      maxLife: number;
    }
    const bursts: BurstPart[] = [];
    const burstGeo = new THREE.SphereGeometry(0.14, 6, 5);
    const spawnBurst = (pos: THREE.Vector3, colorHex: number, count: number, speedScale = 1) => {
      for (let i = 0; i < count; i++) {
        const b = new THREE.Mesh(
          burstGeo,
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 }),
        );
        b.position.copy(pos);
        scene.add(b);
        bursts.push({
          mesh: b,
          vx: (Math.random() - 0.5) * 6.5 * speedScale,
          vy: (Math.random() - 0.5) * 5.2 * speedScale,
          vz: (Math.random() - 0.5) * 5.2 * speedScale,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.45,
        });
      }
    };

    const shockwaves: { mesh: THREE.Mesh; life: number; maxLife: number }[] = [];
    const shockGeo = new THREE.SphereGeometry(0.55, 16, 12);
    const spawnShockwave = (pos: THREE.Vector3) => {
      const m = new THREE.Mesh(
        shockGeo,
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.72 }),
      );
      m.position.copy(pos);
      scene.add(m);
      shockwaves.push({ mesh: m, life: 0, maxLife: 0.52 });
    };

    // Jump Scare foreground Kraken eye/tentacle rig
    const scareGroup = new THREE.Group();
    scareGroup.visible = false;
    scareGroup.position.set(0, 0, -1.9);
    const scareEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xef4444, emissiveIntensity: 2.0 }),
    );
    scareEye.position.set(0.15, 0.08, -0.35);
    const scarePupil = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.35, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x030203 }),
    );
    scarePupil.position.set(0.15, 0.08, 0.58);
    const scareTent = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 3.8, 8),
      new THREE.MeshStandardMaterial({
        color: 0x260912,
        map: texPack.scale.map,
        normalMap: texPack.scale.normalMap,
        roughness: 0.36,
      }),
    );
    scareTent.rotation.z = -1.12;
    scareTent.position.set(-0.6, -0.25, 0.2);
    scareGroup.add(scareEye, scarePupil, scareTent);
    cockpitGroup.add(scareGroup);

    // Pre-compile shaders once on GPU to eliminate mid-dive hitching
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ------------------------------------------------------------------
    // Active Abyssal Creatures & Harpoon State
    // ------------------------------------------------------------------
    interface ActiveCreature {
      species: AbyssSpeciesDef;
      parts: CreatureParts;
      isBomb: boolean;
      hazardKind: 'none' | 'bomb' | 'spike';
      hp: number;
      maxHp: number;
      x: number;
      y: number;
      z: number;
      baseY: number;
      dir: number;
      phase: number;
      hitFlash: number;
      radius: number;
      reelingIn: boolean;
      dead: boolean;
    }
    const creatures: ActiveCreature[] = [];

    const aimNdc = new THREE.Vector2(0, 0);
    const raycaster = new THREE.Raycaster();
    const aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 11);
    const aimTarget = new THREE.Vector3(0, 0, -11);

    let harpoonState: 'ready' | 'firing' | 'reeling' = 'ready';
    const harpoonPos = new THREE.Vector3();
    const harpoonVel = new THREE.Vector3();
    const harpoonDir = new THREE.Vector3(0, 0, -1);
    let harpoonDistance = 0;
    let recoilAmount = 0;
    let hookedCreature: ActiveCreature | null = null;

    let isLaunching = true;
    let launchT = 0;
    let lastLaunchLabel = '';
    let diveElapsed = 0;
    let totalElapsed = 0;
    let spawnTimer = 0.8;
    let scareTimer = 0;
    let scareCooldown = 8;
    let blastTimer = 0;
    let creakTimer = 9;
    let sonarActiveTimer = 0;
    let sonarCdTimer = 0;
    let hudAccum = 0;
    let isGameOver = false;
    let isVictory = false;

    // Once-per-day Colossal Sea Monster Boss State
    let bossPhase: 'none' | 'clearing' | 'approach' | 'fight' | 'defeat' | 'victory' = 'none';
    let bossTriggerPending = false;
    let activeBoss: AbyssBossHandle | null = null;
    let activeBossDef: AbyssBossDef | null = null;
    let bossHp = 0;
    let bossMaxHp = 1;
    let bossPhaseTimer = 0;
    let bossBaseZ = -56;
    let bossHitFlash = 0;
    let bossStunTimer = 0;
    let bossLungeTimer = 5.2;
    let bossLungeState: 'idle' | 'telegraph' | 'lunging' | 'recover' = 'idle';
    let bossLungeCharge = 0;
    let bossRoared = false;
    let rockHideOffset = 0;
    let bossDefeatSent = false;
    let bossHudAccum = 0;

    // Adaptive Resolution state
    let emaDt = 1 / 60;
    let adaptTimer = 0;
    let lastAppliedTier: SubmarineQualityTier = qualityTierRef.current;

    // Zero-GC reusable scratch objects
    const dummy = new THREE.Object3D();
    const tmpVec = new THREE.Vector3();
    const tmpWeakWorld = new THREE.Vector3();
    const tmpMuzzle = new THREE.Vector3();
    const tmpLookTarget = new THREE.Vector3();
    const fogTargetColor = new THREE.Color();
    const hemiTargetColor = new THREE.Color();
    const launchFogColor = new THREE.Color();
    const launchFogDensity = { val: 0.012 };
    const launchRipple = { val: 0 };
    const launchBlur = { val: 0 };
    const launchLabelRef = { val: 'Desplegando grúa en altamar…' };

    const triggerJumpScare = () => {
      scareTimer = 0.92;
      scareCooldown = 14;
      scareGroup.visible = true;
      sfx.subScare();
      setHud((prev) => ({ ...prev, scareFlash: true }));
    };

    const spawnCreature = (depthMeters: number, forceBomb = false) => {
      const q = SUBMARINE_QUALITY_PRESETS[qualityTierRef.current];
      if (!forceBomb && scareCooldown <= 0 && Math.random() < SUBMARINE_SCARE_CHANCE) {
        triggerJumpScare();
      }
      const depthNorm = Math.max(0, Math.min(1, (depthMeters - SUBMARINE_MIN_DEPTH) / (SUBMARINE_MAX_DEPTH - SUBMARINE_MIN_DEPTH)));
      const activeHazards = creatures.filter((c) => !c.dead && c.hazardKind !== 'none').length;
      const maxHazards = Math.min(4, 2 + Math.floor(depthNorm * 2.5));
      const bombChance = 0.1 + depthNorm * 0.26;
      const spikeChance = 0.06 + depthNorm * 0.24;

      let hazardKind: 'none' | 'bomb' | 'spike' = 'none';
      if (forceBomb) {
        hazardKind = 'bomb';
      } else if (activeHazards < maxHazards) {
        const roll = Math.random();
        if (roll < bombChance) {
          hazardKind = 'bomb';
        } else if (roll < bombChance + spikeChance) {
          hazardKind = 'spike';
        }
      }
      const isBomb = hazardKind !== 'none';

      const sp =
        hazardKind === 'bomb'
          ? BOMB_SPECIES_STUB
          : hazardKind === 'spike'
            ? SPIKE_SPECIES_STUB
            : rollAbyssSpeciesForDepth(depthMeters);
      const parts =
        hazardKind === 'bomb'
          ? buildSculptedBombFish3D(texPack, q.enableClearcoat)
          : hazardKind === 'spike'
            ? buildSculptedSpikeFish3D(texPack, q.enableClearcoat)
            : buildSculptedAbyssCreature3D(sp, texPack, isSoftwareGl, q.enableClearcoat, maxAnisotropy);
      const fromRight = Math.random() < 0.5;
      const z = -9.5 - Math.random() * 11.5;
      const baseY = (Math.random() - 0.5) * 4.8;
      const x = fromRight ? viewTuning.spawnX : -viewTuning.spawnX;
      parts.group.position.set(x, baseY, z);
      parts.group.rotation.y = fromRight ? -Math.PI * 0.48 : Math.PI * 0.48;
      scene.add(parts.group);
      creatures.push({
        species: sp,
        parts,
        isBomb,
        hazardKind,
        hp: sp.hp,
        maxHp: sp.hp,
        x,
        y: baseY,
        z,
        baseY,
        dir: fromRight ? -1 : 1,
        phase: Math.random() * Math.PI * 2,
        hitFlash: 0,
        radius: hazardKind === 'bomb' ? 0.98 : hazardKind === 'spike' ? 1.02 : 1.05 * sp.scale,
        reelingIn: false,
        dead: false,
      });
    };

    const enterAbyssGameplay = () => {
      if (!isLaunching) return;
      isLaunching = false;
      camera.fov = viewTuning.baseFov;
      camera.updateProjectionMatrix();
      cockpitGroup.scale.setScalar(viewTuning.cockpitScale);
      cockpitGroup.position.z = viewTuning.cockpitZ;
      cockpitGroup.visible = true;
      snowPoints.visible = true;
      bubblePoints.visible = true;
      for (const inst of nearRockInsts) inst.visible = true;
      farPillarInst.visible = true;
      ribGroup.visible = true;
      floodCones.visible = SUBMARINE_QUALITY_PRESETS[qualityTierRef.current].enableVolumetrics;
      camera.position.set(0, 0, 0);
      camera.rotation.set(0, 0, 0);
      fog.color.setHex(0x06151f);
      fog.density = 0.022;
      scene.background = fog.color;
      setLaunchState({ active: false, label: '' });
      spawnCreature(SUBMARINE_MIN_DEPTH + 40);
      spawnCreature(SUBMARINE_MIN_DEPTH + 100);
    };

    const triggerDailyBossCheck = () => {
      if (
        isLaunching ||
        isGameOver ||
        isVictory ||
        bossPhase !== 'none' ||
        bossTriggerPending ||
        !bossAvailableRef.current ||
        practiceRef.current ||
        earnedRef.current < SUBMARINE_BOSS_TRIGGER_GZC
      ) {
        return;
      }
      const sessId = sessionRef.current;
      if (!sessId) return;
      bossTriggerPending = true;
      bossAvailableRef.current = false;
      if (bossResetIsoRef.current) {
        try {
          window.localStorage.setItem(BOSS_SEEN_STORAGE_KEY, bossResetIsoRef.current);
        } catch {
          // ignore storage errors
        }
      }
      void (async () => {
        try {
          const res = await authFetch('/api/submarine/boss-trigger', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId: sessId }),
          });
          if (!res.ok) return;
          const data = (await res.json()) as SubmarineBossTriggerResponse;
          if (!data.allowed || !data.bossId || destroyed || isGameOver) return;
          const def = ABYSS_BOSS_BY_ID.get(data.bossId);
          if (!def) return;
          activeBossDef = def;
          bossMaxHp = def.maxHp;
          bossHp = def.maxHp;
          bossPhase = 'clearing';
          bossPhaseTimer = 2.2;
          bossBaseZ = -56;
          bossRoared = false;
          bossStunTimer = 0;
          bossLungeState = 'idle';
          bossLungeTimer = 5.4;
          bossLungeCharge = 0;
          rockHideOffset = 0;
          activeBoss = buildAbyssBoss3D(def.id as AbyssBossId, texPack, isSoftwareGl, maxAnisotropy);
          activeBoss.root.position.set(0, 0, bossBaseZ);
          activeBoss.root.visible = true;
          scene.add(activeBoss.root);
          playBossAudioSfx('horn');
          setBlastWarning(`⚠ ¡Algo colosal se acerca en el abismo…!`);
          setBossHud({
            active: true,
            phase: 'clearing',
            def,
            hp: bossHp,
            maxHp: bossMaxHp,
            stunned: false,
            lungeWarning: false,
          });
        } catch {
          // Ignore transient network hiccup
        }
      })();
    };

    const submitBossDefeat = async () => {
      if (bossDefeatSent || !activeBossDef || !sessionRef.current) return;
      bossDefeatSent = true;
      const defeatedDef = activeBossDef;
      try {
        const res = await authFetch('/api/submarine/boss-defeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: sessionRef.current,
            bossId: defeatedDef.id,
          }),
        });
        if (!res.ok) {
          setVictoryInfo({
            boss: defeatedDef,
            rewardGzc: Math.max(0, SUBMARINE_DAILY_CAP - earnedRef.current),
            earnedToday: SUBMARINE_DAILY_CAP,
          });
          return;
        }
        const data = (await res.json()) as SubmarineBossDefeatResponse;
        earnedRef.current = data.earnedToday;
        practiceRef.current = true;
        setHud((prev) => ({
          ...prev,
          earnedToday: data.earnedToday,
          remainingCap: data.remainingCap,
          practice: true,
        }));
        onStatsUpdateRef.current?.(data.earnedToday, data.remainingCap, true);
        if (data.state) onApplyStateRef.current?.(data.state);
        setVictoryInfo({
          boss: defeatedDef,
          rewardGzc: data.rewardGzc,
          earnedToday: data.earnedToday,
        });
        onNotifyRef.current?.(`🏆 ¡Has derrotado a ${defeatedDef.name} y completado el tope diario!`);
      } catch {
        setVictoryInfo({
          boss: defeatedDef,
          rewardGzc: Math.max(0, SUBMARINE_DAILY_CAP - earnedRef.current),
          earnedToday: SUBMARINE_DAILY_CAP,
        });
      }
    };

    const submitCapture = async (species: AbyssSpeciesDef, depthMeters: number) => {
      const sessId = sessionRef.current;
      if (!sessId) return;
      try {
        const res = await authFetch('/api/submarine/capture', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: sessId,
            speciesSlug: species.slug,
            depthMeters: Math.round(depthMeters),
          }),
        });
        const data = (await res.json()) as SubmarineCaptureResponse & { error?: string };
        if (!res.ok) return;
        const wasPractice = practiceRef.current;
        earnedRef.current = data.earnedToday;
        practiceRef.current = data.practice;
        catchesRef.current += 1;
        setBanner({
          id: bannerIdRef.current++,
          species,
          rewardGzc: data.rewardGzc,
          practice: data.practice,
          hitCap: data.hitCap,
        });
        setHud((prev) => ({
          ...prev,
          earnedToday: data.earnedToday,
          remainingCap: data.remainingCap,
          practice: data.practice,
          catches: catchesRef.current,
        }));
        onStatsUpdateRef.current?.(data.earnedToday, data.remainingCap, data.practice);
        if (data.state) onApplyStateRef.current?.(data.state);
        if (data.hitCap && !wasPractice) {
          onNotifyRef.current?.('🌊 ¡Has alcanzado el tope diario de 5.000 GZC en el Submarino Abisal!');
        }
      } catch {
        // Ignore transient network hiccup mid-dive
      }
    };

    const fireHarpoon = () => {
      if (isLaunching || harpoonState !== 'ready' || isGameOver || isVictory) return;
      harpoonState = 'firing';
      recoilAmount = 0.24;
      harpoonGun.loadedSpear.visible = false;
      flyingSpear.visible = true;
      cableLine.visible = true;

      raycaster.setFromCamera(aimNdc, camera);
      const hitPt =
        raycaster.ray.intersectPlane(aimPlane, aimTarget) ??
        tmpVec.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, 12);
      tmpMuzzle.copy(harpoonGun.muzzleLocal);
      harpoonGun.gunSlide.localToWorld(tmpMuzzle);
      harpoonPos.copy(tmpMuzzle);
      harpoonDir.copy(hitPt).sub(tmpMuzzle).normalize();
      harpoonVel.copy(harpoonDir).multiplyScalar(32);
      harpoonDistance = 0;

      flyingSpear.position.copy(harpoonPos);
      tmpLookTarget.copy(harpoonPos).add(harpoonDir);
      flyingSpear.lookAt(tmpLookTarget);
      sfx.harpoonFire();
      setHud((prev) => ({ ...prev, harpoonReady: false }));
    };

    const updateAimFromClient = (clientX: number, clientY: number) => {
      const r = mount.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const nx = ((clientX - r.left) / r.width) * 2 - 1;
      const ny = -((clientY - r.top) / r.height) * 2 + 1;
      aimNdc.set(Math.max(-0.92, Math.min(0.92, nx)), Math.max(-0.82, Math.min(0.88, ny)));
      setReticlePos({
        x: Math.max(8, Math.min(92, ((clientX - r.left) / r.width) * 100)),
        y: Math.max(8, Math.min(88, ((clientY - r.top) / r.height) * 100)),
      });
    };
    const onPointerMove = (e: PointerEvent) => {
      updateAimFromClient(e.clientX, e.clientY);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (isLaunching) return;
      updateAimFromClient(e.clientX, e.clientY);
      fireHarpoon();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLaunching) {
        if (e.key === ' ' || e.key === 'Enter') {
          skipLaunchRef.current = true;
        }
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        fireHarpoon();
      } else if (e.key.toLowerCase() === 'r' && sonarCdTimer <= 0) {
        sonarActiveTimer = 2.6;
        sonarCdTimer = 5.5;
        sfx.sonarPing();
      }
    };
    const onResize = () => {
      const r = mount.getBoundingClientRect();
      const w = Math.max(320, r.width || window.innerWidth);
      const h = Math.max(260, r.height || window.innerHeight);
      viewTuning = getViewTuning(w / h);
      camera.aspect = w / h;
      if (!isLaunching) {
        camera.fov = viewTuning.baseFov;
        cockpitGroup.scale.setScalar(viewTuning.cockpitScale);
        cockpitGroup.position.z = viewTuning.cockpitZ;
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (composer) composer.setSize(w, h);
      if (bloomPass) {
        bloomPass.resolution.set(Math.max(160, Math.floor(w * 0.5)), Math.max(120, Math.floor(h * 0.5)));
      }
    };

    mount.addEventListener('pointermove', onPointerMove);
    mount.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);

    const applyQualityLive = (tier: SubmarineQualityTier) => {
      const q = SUBMARINE_QUALITY_PRESETS[tier];
      lastAppliedTier = tier;
      if (!isSoftwareGl) {
        adaptivePixelRatio = Math.min(window.devicePixelRatio || 1, q.maxPixelRatio);
        renderer.setPixelRatio(adaptivePixelRatio);
        renderer.shadowMap.enabled = q.shadows;
        launchRig.sunLight.castShadow = q.shadows;
        if (composer) composer.setPixelRatio(adaptivePixelRatio);
        if (bloomPass) bloomPass.enabled = q.enableBloom;
        if (cinematicPass) cinematicPass.enabled = q.enableCinematicPass;
      }
      const perVariant = Math.ceil(
        (isSoftwareGl ? Math.min(28, q.pillarCount) : q.pillarCount) / rockVariants.length,
      );
      for (const inst of nearRockInsts) inst.count = perVariant;
      farPillarInst.count = isSoftwareGl ? Math.min(14, q.farPillarCount) : q.farPillarCount;
      snowGeo.setDrawRange(0, isSoftwareGl ? Math.min(160, q.snowCount) : q.snowCount);
      bubGeo.setDrawRange(0, isSoftwareGl ? Math.min(55, q.bubbleCount) : q.bubbleCount);
      if (!isLaunching) {
        floodCones.visible = q.enableVolumetrics;
      }
    };

    let destroyed = false;
    let rafId: number | null = null;
    let swTimerId: number | null = null;
    let lastNow = performance.now();

    const tick = () => {
      if (destroyed) return;
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - lastNow) / 1000);
      const dt = Math.min(0.05, rawDt);
      lastNow = now;
      totalElapsed += dt;
      emaDt = emaDt * 0.92 + rawDt * 0.08;

      const curTier = qualityTierRef.current;
      const q = SUBMARINE_QUALITY_PRESETS[curTier];
      if (curTier !== lastAppliedTier) {
        applyQualityLive(curTier);
      }

      // Dynamic Adaptive Resolution on real GPUs to lock 60–120 FPS smoothly
      if (!isSoftwareGl) {
        adaptTimer += dt;
        if (adaptTimer >= 1.2) {
          adaptTimer = 0;
          const capPr = Math.min(window.devicePixelRatio || 1, q.maxPixelRatio);
          if (emaDt > 0.022 && adaptivePixelRatio > q.minPixelRatio + 0.04) {
            adaptivePixelRatio = Math.max(q.minPixelRatio, adaptivePixelRatio - 0.12);
            renderer.setPixelRatio(adaptivePixelRatio);
            if (composer) composer.setPixelRatio(adaptivePixelRatio);
          } else if (emaDt < 0.0135 && adaptivePixelRatio < capPr - 0.04) {
            adaptivePixelRatio = Math.min(capPr, adaptivePixelRatio + 0.08);
            renderer.setPixelRatio(adaptivePixelRatio);
            if (composer) composer.setPixelRatio(adaptivePixelRatio);
          }
        }
      }

      if (isLaunching) {
        if (skipLaunchRef.current) {
          skipLaunchRef.current = false;
          launchT = LAUNCH_DURATION_SEC;
        } else {
          launchT += dt;
        }

        launchRig.update(
          Math.min(launchT, LAUNCH_DURATION_SEC),
          totalElapsed,
          dt,
          camera,
          launchFogColor,
          launchFogDensity,
          launchRipple,
          launchBlur,
          launchLabelRef,
          (sfxKind) => playSubmarineLaunchSfx(sfxKind),
        );
        fog.color.copy(launchFogColor);
        fog.density = launchFogDensity.val;
        scene.background = fog.color;

        if (launchLabelRef.val !== lastLaunchLabel) {
          lastLaunchLabel = launchLabelRef.val;
          setLaunchState({ active: true, label: launchLabelRef.val });
        }

        if (cinematicPass && cinematicPass.enabled) {
          cinematicPass.uniforms.uTime.value = totalElapsed;
          cinematicPass.uniforms.uRippleAmount.value = launchRipple.val;
          cinematicPass.uniforms.uBlurAmount.value = launchBlur.val;
          cinematicPass.uniforms.uWaterTint.value.set(1.0, 1.0, 1.0);
          cinematicPass.uniforms.uFlash.value.set(0, 0, 0);
        }

        if (launchT >= LAUNCH_DURATION_SEC) {
          enterAbyssGameplay();
        }
      } else {
        // --------------------------------------------------------------
        // Active Abyssal Dive Loop
        // --------------------------------------------------------------
        diveElapsed += dt;
        const diveT = Math.min(1, diveElapsed / SUBMARINE_MAX_DIVE_SECONDS);
        const depth = SUBMARINE_MIN_DEPTH + diveT * (SUBMARINE_MAX_DEPTH - SUBMARINE_MIN_DEPTH);
        const zone = getAbyssZoneForDepth(depth);

        // Check if the player reached the daily-boss threshold (>= 3,600 GZC)
        triggerDailyBossCheck();

        // Overhead surface Snell's window & god-rays softly fade out as you sink past 420m
        const shallowFade = bossPhase !== 'none' ? 0 : Math.max(0, 1 - (depth - SUBMARINE_MIN_DEPTH) / 360);
        launchRig.setDepthFade(shallowFade, totalElapsed);

        if (bossPhase !== 'none' && activeBossDef) {
          fogTargetColor.set(activeBossDef.fogColorHex);
          hemiTargetColor.set(activeBossDef.ambientHex);
          fog.density = THREE.MathUtils.lerp(fog.density, bossPhase === 'clearing' ? 0.024 : 0.028, dt * 1.4);
        } else {
          fogTargetColor.set(zone.fogColorHex);
          hemiTargetColor.set(zone.ambientHex);
          fog.density = 0.022 + diveT * 0.017;
        }
        fog.color.lerp(fogTargetColor, dt * 1.1);
        scene.background = fog.color;
        hemi.color.lerp(hemiTargetColor, dt * 1.1);

        coneMatL.uniforms.uTime.value = totalElapsed;
        coneMatR.uniforms.uTime.value = totalElapsed;

        // Submarine buoyancy sway + jump scare + blast shake
        if (scareCooldown > 0) scareCooldown -= dt;
        let shakeX = 0;
        let shakeY = 0;
        let flashR = 0;
        let flashG = 0;
        let extraBlur = 0;

        if (scareTimer > 0 && bossPhase === 'none') {
          scareTimer -= dt;
          const intense = Math.min(1, scareTimer * 1.6);
          shakeX = (Math.random() - 0.5) * 0.14 * intense;
          shakeY = (Math.random() - 0.5) * 0.14 * intense;
          flashR = 0.18 * intense;
          extraBlur = 0.35 * intense;
          scareGroup.position.z = THREE.MathUtils.lerp(scareGroup.position.z, -1.65, dt * 12);
          scareGroup.rotation.z = Math.sin(totalElapsed * 22) * 0.09;
          alarmLight.intensity = Math.sin(totalElapsed * 38) > 0 ? 7.5 : 0.4;
          if (scareTimer <= 0) {
            scareGroup.visible = false;
            setHud((prev) => ({ ...prev, scareFlash: false }));
          }
        } else {
          scareGroup.position.z = -3.4;
          alarmLight.intensity =
            bossPhase === 'fight' && bossLungeState === 'telegraph'
              ? 3.2 + Math.sin(totalElapsed * 22) * 2.5
              : depth > 850 || bossPhase !== 'none'
                ? 0.9 + Math.sin(totalElapsed * 2.4) * 0.45
                : 0.3;
        }
        if (blastTimer > 0) {
          blastTimer -= dt;
          const bt = Math.min(1, blastTimer * 1.8);
          shakeX += (Math.random() - 0.5) * 0.24 * bt;
          shakeY += (Math.random() - 0.5) * 0.24 * bt;
          flashR = Math.max(flashR, 0.32 * bt);
          flashG = 0.14 * bt;
          extraBlur = Math.max(extraBlur, 0.55 * bt);
          alarmLight.intensity = Math.max(alarmLight.intensity, 6.5 * bt);
          if (blastTimer <= 0) {
            setHud((prev) => ({ ...prev, blastFlash: false }));
          }
        }
        camera.position.set(
          Math.sin(totalElapsed * 0.65) * 0.08 + shakeX,
          Math.cos(totalElapsed * 0.9) * 0.055 + shakeY,
          0,
        );
        camera.rotation.set(0, 0, Math.sin(totalElapsed * 0.52) * 0.012);

        creakTimer -= dt;
        if (creakTimer <= 0) {
          creakTimer = 11 + Math.random() * 11;
          sfx.subCreak();
        }

        if (sonarTriggerRef.current > 0) {
          sonarTriggerRef.current = 0;
          if (sonarCdTimer <= 0) {
            sonarActiveTimer = 2.6;
            sonarCdTimer = 5.5;
            sfx.sonarPing();
            if (bossPhase === 'fight' && activeBoss) {
              bossStunTimer = Math.max(bossStunTimer, 2.2);
              if (bossLungeState === 'telegraph') {
                bossLungeState = 'idle';
                bossLungeCharge = 0;
                bossLungeTimer = 4.6;
                setBlastWarning('✦ ¡Sonar interrumpió la embestida!');
              }
            }
          }
        }
        if (sonarActiveTimer > 0) sonarActiveTimer -= dt;
        if (sonarCdTimer > 0) sonarCdTimer = Math.max(0, sonarCdTimer - dt);

        raycaster.setFromCamera(aimNdc, camera);
        const aimPt = raycaster.ray.intersectPlane(aimPlane, aimTarget) ?? aimTarget;
        turretAim.lookAt(aimPt);
        recoilAmount = THREE.MathUtils.lerp(recoilAmount, 0, Math.min(1, dt * 10));
        harpoonGun.gunSlide.position.z = -recoilAmount;

        // Scroll deformed basalt canyon cliffs (sink & disappear completely during Boss event!)
        const sinkSpeed = bossPhase !== 'none' ? 0.55 : 1.65 + diveT * 0.95;
        if (bossPhase !== 'none') {
          rockHideOffset -= dt * 15.5;
          ribGroup.position.y -= dt * 15.5;
          if (rockHideOffset < -28) {
            for (const inst of nearRockInsts) inst.visible = false;
            farPillarInst.visible = false;
            ribGroup.visible = false;
          }
        }

        if (nearRockInsts[0].visible) {
          for (let v = 0; v < nearRockInsts.length; v++) {
            const inst = nearRockInsts[v];
            const seeds = nearRockSeeds[v];
            const activeCount = inst.count;
            for (let i = 0; i < activeCount; i++) {
              const p = seeds[i];
              if (bossPhase === 'none') {
                p.y += sinkSpeed * dt;
                if (p.y > 30) {
                  p.y = -28;
                  p.z = -6.5 - Math.random() * 29;
                }
              }
              dummy.position.set(p.x, p.y + rockHideOffset, p.z);
              dummy.rotation.set(p.rx, p.ry + totalElapsed * 0.015, p.rz);
              dummy.scale.set(p.sx, p.sy, p.sz);
              dummy.updateMatrix();
              inst.setMatrixAt(i, dummy.matrix);
            }
            inst.instanceMatrix.needsUpdate = true;
          }
        }

        if (farPillarInst.visible) {
          const activeFar = farPillarInst.count;
          for (let i = 0; i < activeFar; i++) {
            const p = farSeeds[i];
            if (bossPhase === 'none') {
              p.y += sinkSpeed * 0.5 * dt;
              if (p.y > 34) p.y = -32;
            }
            dummy.position.set(p.x, p.y + rockHideOffset * 0.85, p.z);
            dummy.rotation.set(p.rx, p.ry + totalElapsed * 0.008, p.rz);
            dummy.scale.set(p.sx, p.sy, p.sz);
            dummy.updateMatrix();
            farPillarInst.setMatrixAt(i, dummy.matrix);
          }
          farPillarInst.instanceMatrix.needsUpdate = true;
        }

        if (ribGroup.visible && bossPhase === 'none') {
          ribGroup.position.y += sinkSpeed * 0.85 * dt;
          if (ribGroup.position.y > 24) {
            ribGroup.position.y = -22;
            ribGroup.position.x = (Math.random() - 0.5) * 9;
          }
        }

        // Update marine snow & rising air bubbles
        const sArr = (snowGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
        const sLimit = Math.min(maxSnow, isSoftwareGl ? Math.min(160, q.snowCount) : q.snowCount);
        for (let i = 0; i < sLimit; i++) {
          sArr[i * 3 + 1] += sinkSpeed * 1.4 * dt;
          sArr[i * 3] += Math.sin(totalElapsed * 0.7 + i) * 0.16 * dt;
          if (sArr[i * 3 + 1] > 14) sArr[i * 3 + 1] = -14;
        }
        snowGeo.attributes.position.needsUpdate = true;

        const bArr = (bubGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
        const bLimit = Math.min(maxBubbles, isSoftwareGl ? Math.min(55, q.bubbleCount) : q.bubbleCount);
        for (let i = 0; i < bLimit; i++) {
          bArr[i * 3 + 1] += (sinkSpeed * 2.1 + (i % 5) * 0.25) * dt;
          bArr[i * 3] += Math.sin(totalElapsed * 1.8 + i * 1.3) * 0.24 * dt;
          if (bArr[i * 3 + 1] > 11) bArr[i * 3 + 1] = -11;
        }
        bubGeo.attributes.position.needsUpdate = true;

        // Spawn normal creatures only when no boss event is active
        if (bossPhase === 'none') {
          spawnTimer -= dt;
          const maxAlive = isSoftwareGl ? Math.min(4, q.maxCreatures) : q.maxCreatures;
          if (spawnTimer <= 0 && creatures.length < maxAlive) {
            spawnCreature(depth);
            const depthNormSp = Math.max(0, Math.min(1, (depth - SUBMARINE_MIN_DEPTH) / (SUBMARINE_MAX_DEPTH - SUBMARINE_MIN_DEPTH)));
            spawnTimer = Math.max(1.25, 2.2 - depthNormSp * 0.65) + Math.random() * 1.4;
          }
        } else {
          // Smoothly retreat and clear any remaining normal fish/hazards during boss clearing
          for (let i = creatures.length - 1; i >= 0; i--) {
            const c = creatures[i];
            if (c.reelingIn) {
              if (hookedCreature === c) hookedCreature = null;
            }
            c.x += Math.sign(c.x || 1) * 14 * dt;
            c.parts.group.position.x = c.x;
            if (Math.abs(c.x) > 19 || bossPhase !== 'clearing') {
              scene.remove(c.parts.group);
              disposeObject3D(c.parts.group);
              creatures.splice(i, 1);
            }
          }
        }

        // Update Boss Event State Machine
        if (activeBoss && activeBossDef) {
          if (bossHitFlash > 0) bossHitFlash = Math.max(0, bossHitFlash - dt);
          if (bossStunTimer > 0) bossStunTimer = Math.max(0, bossStunTimer - dt);

          if (bossPhase === 'clearing') {
            bossPhaseTimer -= dt;
            activeBoss.root.position.set(0, Math.sin(totalElapsed * 0.4) * 0.5, bossBaseZ);
            if (bossPhaseTimer <= 0) {
              bossPhase = 'approach';
              bossPhaseTimer = 4.4;
              setBlastWarning(`☠ ${activeBossDef.name} — ${activeBossDef.subtitle}`);
            }
          } else if (bossPhase === 'approach') {
            bossPhaseTimer -= dt;
            const p = 1 - Math.max(0, bossPhaseTimer / 4.4);
            const eased = 1 - Math.pow(1 - p, 2.4);
            bossBaseZ = -56 + (-14.5 - -56) * eased;
            if (!bossRoared && p > 0.42) {
              bossRoared = true;
              playBossAudioSfx('roar');
            }
            activeBoss.root.position.set(
              Math.sin(totalElapsed * 0.48) * 1.4,
              Math.sin(totalElapsed * 0.72) * 0.5,
              bossBaseZ,
            );
            if (bossPhaseTimer <= 0) {
              bossPhase = 'fight';
              bossBaseZ = -14.5;
            }
          } else if (bossPhase === 'fight' && !isGameOver) {
            if (bossStunTimer <= 0) {
              bossBaseZ = THREE.MathUtils.lerp(bossBaseZ, -14.5, dt * 1.2);
              if (bossLungeState === 'idle') {
                bossLungeTimer -= dt;
                if (bossLungeTimer <= 0) {
                  bossLungeState = 'telegraph';
                  bossLungeCharge = 0;
                  playBossAudioSfx('lunge');
                  setBlastWarning('⚠ ¡Embestida! Dispara al punto débil o usa Sonar');
                }
              } else if (bossLungeState === 'telegraph') {
                bossLungeCharge = Math.min(1, bossLungeCharge + dt / 1.85);
                if (bossLungeCharge >= 1) {
                  bossLungeState = 'lunging';
                }
              } else if (bossLungeState === 'lunging') {
                bossBaseZ = THREE.MathUtils.lerp(bossBaseZ, -6.2, dt * 7.8);
                if (bossBaseZ > -7.2) {
                  bossLungeState = 'recover';
                  bossLungeCharge = 0;
                  sfx.subExplosion();
                  blastTimer = 0.65;
                  livesRef.current = Math.max(0, livesRef.current - 1);
                  const nextLives = livesRef.current;
                  setBlastWarning(
                    nextLives <= 0
                      ? `☠ ¡${activeBossDef.name} destruyó tu casco!`
                      : `💥 ¡Embestida brutal! -1 vida (te queda 1)`,
                  );
                  setHud((prev) => ({
                    ...prev,
                    lives: nextLives,
                    blastFlash: true,
                    gameOver: nextLives <= 0,
                  }));
                  if (nextLives <= 0) isGameOver = true;
                }
              } else if (bossLungeState === 'recover') {
                bossBaseZ = THREE.MathUtils.lerp(bossBaseZ, -14.5, dt * 2.5);
                if (bossBaseZ < -13.6) {
                  bossLungeState = 'idle';
                  bossLungeTimer = 5.4;
                }
              }
            }
            const swayAmp = bossStunTimer > 0 ? 0.65 : 2.15;
            activeBoss.root.position.set(
              Math.sin(totalElapsed * 0.56) * swayAmp,
              Math.sin(totalElapsed * 0.85) * 0.65,
              bossBaseZ,
            );
          } else if (bossPhase === 'defeat') {
            bossPhaseTimer -= dt;
            activeBoss.root.position.y -= dt * 3.8;
            activeBoss.root.position.z -= dt * 4.5;
            activeBoss.root.rotation.z += dt * 0.42;
            if (Math.random() < 0.28) {
              spawnBurst(activeBoss.root.position, 0x2dd4bf, 3, 1.35);
            }
            if (bossPhaseTimer <= 0) {
              activeBoss.root.visible = false;
              bossPhase = 'victory';
              isVictory = true;
              setBossHud((prev) => ({ ...prev, active: false }));
            }
          }

          activeBoss.update(
            totalElapsed,
            dt,
            aimPt,
            bossLungeCharge,
            bossStunTimer,
            sonarActiveTimer > 0,
            bossHitFlash,
          );

          bossHudAccum += dt;
          if (bossHudAccum >= 0.1) {
            bossHudAccum = 0;
            if (bossPhase === 'clearing' || bossPhase === 'approach' || bossPhase === 'fight' || bossPhase === 'defeat') {
              setBossHud({
                active: true,
                phase: bossPhase,
                def: activeBossDef,
                hp: Math.max(0, bossHp),
                maxHp: bossMaxHp,
                stunned: bossStunTimer > 0,
                lungeWarning: bossLungeState === 'telegraph',
              });
            }
          }
        }

        // Update Harpoon Projectile & Braided Tether Cable
        tmpMuzzle.copy(harpoonGun.muzzleLocal);
        harpoonGun.gunSlide.localToWorld(tmpMuzzle);
        if (harpoonState === 'firing') {
          harpoonPos.addScaledVector(harpoonVel, dt);
          harpoonDistance += harpoonVel.length() * dt;
          flyingSpear.position.copy(harpoonPos);
          tmpLookTarget.copy(harpoonPos).add(harpoonDir);
          flyingSpear.lookAt(tmpLookTarget);

          let hitSomething = false;

          // Boss hit detection (weak spots first for 2-3x damage & stun!)
          if (activeBoss && activeBossDef && bossPhase === 'fight') {
            for (const ws of activeBoss.weakSpots) {
              ws.getWorldPosition(tmpWeakWorld);
              if (harpoonPos.distanceTo(tmpWeakWorld) <= activeBoss.weakSpotRadius + 0.55) {
                const dmg = sonarActiveTimer > 0 ? 3 : 2;
                bossHp = Math.max(0, bossHp - dmg);
                bossHitFlash = 0.28;
                bossStunTimer = 1.4;
                bossBaseZ = Math.max(-21, bossBaseZ - 2.3);
                if (bossLungeState === 'telegraph') {
                  bossLungeState = 'idle';
                  bossLungeCharge = 0;
                  bossLungeTimer = 5.0;
                }
                playBossAudioSfx('weak_hit');
                spawnBurst(tmpWeakWorld, 0x2dd4bf, 18, 1.55);
                spawnBurst(tmpWeakWorld, 0xf43f5e, 10, 1.2);
                spawnShockwave(tmpWeakWorld);
                setBlastWarning(`✦ ¡Crítico al punto débil! -${dmg}`);
                harpoonState = 'reeling';
                hitSomething = true;
                if (bossHp <= 0) {
                  bossPhase = 'defeat';
                  bossPhaseTimer = 2.1;
                  playBossAudioSfx('defeat');
                  spawnBurst(activeBoss.root.position, 0x5eead4, 28, 1.85);
                  spawnBurst(activeBoss.root.position, 0xf43f5e, 20, 1.5);
                  void submitBossDefeat();
                }
                break;
              }
            }
            if (!hitSomething && harpoonPos.distanceTo(activeBoss.root.position) <= activeBoss.bodyRadius + 0.55) {
              bossHp = Math.max(0, bossHp - 1);
              bossHitFlash = 0.18;
              sfx.harpoonHit();
              spawnBurst(harpoonPos, 0x991b1b, 14, 1.2);
              harpoonState = 'reeling';
              hitSomething = true;
              if (bossHp <= 0) {
                bossPhase = 'defeat';
                bossPhaseTimer = 2.1;
                playBossAudioSfx('defeat');
                spawnBurst(activeBoss.root.position, 0x5eead4, 28, 1.85);
                void submitBossDefeat();
              }
            }
          }

          if (!hitSomething) {
            for (const c of creatures) {
              if (c.dead || c.reelingIn) continue;
              const dist = harpoonPos.distanceTo(c.parts.group.position);
              if (dist <= c.radius + 0.52) {
                harpoonState = 'reeling';
                if (c.isBomb) {
                  const isSpike = c.hazardKind === 'spike';
                  spawnShockwave(c.parts.group.position);
                  spawnBurst(c.parts.group.position, isSpike ? 0x84cc16 : 0xf97316, 18, 1.5);
                  spawnBurst(c.parts.group.position, isSpike ? 0x9333ea : 0xef4444, 14, 1.25);
                  spawnBurst(c.parts.group.position, isSpike ? 0xd9f99d : 0xfef08a, 10, 1.0);
                  scene.remove(c.parts.group);
                  disposeObject3D(c.parts.group);
                  c.dead = true;
                  sfx.subExplosion();
                  blastTimer = 0.62;
                  livesRef.current = Math.max(0, livesRef.current - 1);
                  const nextLives = livesRef.current;
                  setBlastWarning(
                    nextLives <= 0
                      ? isSpike
                        ? '☠ ¡Pez Pincho! Casco perforado.'
                        : '💥 ¡Pez Bomba! Casco destruido.'
                      : isSpike
                        ? '☠ ¡Pez Pincho! -1 vida (te queda 1)'
                        : '💥 ¡Pez Bomba! -1 vida (te queda 1)',
                  );
                  setHud((prev) => ({
                    ...prev,
                    lives: nextLives,
                    blastFlash: true,
                    gameOver: nextLives <= 0,
                  }));
                  if (nextLives <= 0) isGameOver = true;
                  break;
                }

                c.hp -= 1;
                c.hitFlash = 0.2;
                sfx.harpoonHit();
                spawnBurst(
                  c.parts.group.position,
                  c.species.archetype === 'kraken' ? 0x1e0914 : c.species.archetype === 'ghost_jelly' ? 0xc084fc : 0x991b1b,
                  14,
                );
                if (c.hp <= 0) {
                  c.reelingIn = true;
                  hookedCreature = c;
                  void submitCapture(c.species, depth);
                } else {
                  c.x -= c.dir * 0.8;
                }
                break;
              }
            }
          }
          if (harpoonDistance > (bossPhase === 'fight' ? 30 : 25)) harpoonState = 'reeling';
        } else if (harpoonState === 'reeling') {
          tmpVec.copy(tmpMuzzle).sub(harpoonPos);
          const d = tmpVec.length();
          const reelSpeed = hookedCreature ? 19 : 36;
          if (d < 0.9) {
            harpoonState = 'ready';
            flyingSpear.visible = false;
            cableLine.visible = false;
            harpoonGun.loadedSpear.visible = true;
            if (hookedCreature) {
              scene.remove(hookedCreature.parts.group);
              disposeObject3D(hookedCreature.parts.group);
              hookedCreature.dead = true;
              hookedCreature = null;
            }
            sfx.harpoonReel();
            setHud((prev) => ({ ...prev, harpoonReady: true }));
          } else {
            tmpVec.normalize();
            harpoonPos.addScaledVector(tmpVec, Math.min(d, reelSpeed * dt));
            flyingSpear.position.copy(harpoonPos);
            // Keep spearhead pointed OUTWARD along original firing direction while reeling back!
            tmpLookTarget.copy(harpoonPos).add(harpoonDir);
            flyingSpear.lookAt(tmpLookTarget);
            if (hookedCreature) {
              hookedCreature.parts.group.position.copy(harpoonPos);
              hookedCreature.parts.group.rotation.z += dt * 4.5;
            }
          }
        }

        if (cableLine.visible) {
          cablePositions[0] = tmpMuzzle.x;
          cablePositions[1] = tmpMuzzle.y;
          cablePositions[2] = tmpMuzzle.z;
          cablePositions[3] = harpoonPos.x;
          cablePositions[4] = harpoonPos.y;
          cablePositions[5] = harpoonPos.z;
          cableGeo.attributes.position.needsUpdate = true;
        }

        // Update active creatures & crosshair hover detection
        let hoverLabel = '';
        let hoverBomb = false;
        raycaster.setFromCamera(aimNdc, camera);
        if (activeBoss && activeBossDef && bossPhase === 'fight') {
          let weakHit = false;
          for (const ws of activeBoss.weakSpots) {
            ws.getWorldPosition(tmpWeakWorld);
            if (raycaster.ray.distanceToPoint(tmpWeakWorld) < activeBoss.weakSpotRadius + 0.55) {
              hoverLabel = `✦ Punto débil (${sonarActiveTimer > 0 ? '3x' : '2x'})`;
              hoverBomb = true;
              weakHit = true;
              break;
            }
          }
          if (!weakHit && raycaster.ray.distanceToPoint(activeBoss.root.position) < activeBoss.bodyRadius) {
            hoverLabel = `${activeBossDef.name} (${bossHp}/${bossMaxHp})`;
            hoverBomb = false;
          }
        }

        for (let i = creatures.length - 1; i >= 0; i--) {
          const c = creatures[i];
          if (c.dead) {
            creatures.splice(i, 1);
            continue;
          }
          if (!c.reelingIn) {
            c.x += c.dir * c.species.speed * 2.4 * dt;
            c.y = c.baseY + Math.sin(totalElapsed * 1.45 + c.phase) * 0.85;
            c.parts.group.position.set(c.x, c.y, c.z);

            if (c.isBomb) {
              c.parts.group.rotation.z = Math.sin(totalElapsed * 2.2 + c.phase) * 0.25;
              if (c.parts.lureNode) {
                const pulse = 1 + Math.sin(totalElapsed * 7.5 + c.phase) * 0.06;
                c.parts.lureNode.scale.setScalar(pulse);
              }
            } else if (c.hitFlash > 0) {
              c.hitFlash -= dt;
              for (const m of c.parts.bodyMats) m.emissive.setHex(0xef4444);
            } else {
              for (const m of c.parts.bodyMats) {
                m.emissive.setHex(sonarActiveTimer > 0 ? 0x06b6d4 : 0x000000);
                m.emissiveIntensity = sonarActiveTimer > 0 ? 0.62 : 0;
              }
            }

            if (c.parts.tailPivot) {
              c.parts.tailPivot.rotation.y = Math.sin(totalElapsed * 5.2 + c.phase) * 0.38;
            }
            if (c.parts.jawPivot) {
              c.parts.jawPivot.rotation.x = Math.max(0, Math.sin(totalElapsed * 2.8 + c.phase)) * 0.36;
            }
            if (!c.isBomb && c.parts.lureNode) {
              c.parts.lureNode.position.y =
                c.species.archetype === 'ghost_jelly'
                  ? Math.sin(totalElapsed * 2.6 + c.phase) * 0.14
                  : 0.42 + Math.sin(totalElapsed * 4.0 + c.phase) * 0.08;
            }
            for (const t of c.parts.tentacles) {
              const ph = (t.userData.phase as number) ?? 0;
              t.rotation.x = Math.sin(totalElapsed * 3.1 + ph) * 0.28;
              t.rotation.z = Math.cos(totalElapsed * 2.4 + ph) * 0.24;
            }

            if (!hoverLabel && raycaster.ray.distanceToPoint(c.parts.group.position) < c.radius + 0.52) {
              if (c.isBomb) {
                hoverLabel = c.hazardKind === 'spike' ? '⚠ Pez Pincho' : '⚠ Pez Bomba';
                hoverBomb = true;
              } else {
                hoverLabel = `${c.species.name} (${c.hp}/${c.maxHp})`;
                hoverBomb = false;
              }
            }

            if (Math.abs(c.x) > viewTuning.despawnX) {
              scene.remove(c.parts.group);
              disposeObject3D(c.parts.group);
              creatures.splice(i, 1);
            }
          }
        }

        // Update bursts & shockwaves
        for (let i = bursts.length - 1; i >= 0; i--) {
          const b = bursts[i];
          b.life += dt;
          b.mesh.position.x += b.vx * dt;
          b.mesh.position.y += b.vy * dt;
          b.mesh.position.z += b.vz * dt;
          const m = b.mesh.material as THREE.MeshBasicMaterial;
          m.opacity = Math.max(0, 1 - b.life / b.maxLife);
          b.mesh.scale.setScalar(1 + b.life * 1.6);
          if (b.life >= b.maxLife) {
            scene.remove(b.mesh);
            m.dispose();
            bursts.splice(i, 1);
          }
        }
        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const sw = shockwaves[i];
          sw.life += dt;
          const prog = sw.life / sw.maxLife;
          sw.mesh.scale.setScalar(1 + prog * 7.2);
          const m = sw.mesh.material as THREE.MeshBasicMaterial;
          m.opacity = Math.max(0, (1 - prog) * 0.72);
          if (sw.life >= sw.maxLife) {
            scene.remove(sw.mesh);
            m.dispose();
            shockwaves.splice(i, 1);
          }
        }

        // Update underwater cinematic shader pass
        if (cinematicPass && cinematicPass.enabled) {
          cinematicPass.uniforms.uTime.value = totalElapsed;
          cinematicPass.uniforms.uRippleAmount.value = 0;
          cinematicPass.uniforms.uBlurAmount.value = extraBlur;
          cinematicPass.uniforms.uDofStrength.value = 0.002 + diveT * 0.0012;
          cinematicPass.uniforms.uVignette.value = bossPhase !== 'none' ? 0.52 : 0.36 + diveT * 0.16;
          cinematicPass.uniforms.uWaterTint.value.set(
            0.96 - diveT * 0.08,
            1.0 - diveT * 0.04,
            1.06,
          );
          cinematicPass.uniforms.uFlash.value.set(flashR, flashG, 0);
        }

        hudAccum += dt;
        if (hudAccum >= 0.14) {
          hudAccum = 0;
          setTargetName(hoverLabel);
          setTargetIsBomb(hoverBomb);
          setHud((prev) => ({
            ...prev,
            depth: Math.round(depth),
            zoneName: bossPhase !== 'none' ? 'Aguas Abiertas Abisales' : zone.name,
            sonarCooldown: Math.ceil(sonarCdTimer),
          }));
        }
      }

      if (composer && q.enableComposer && !isSoftwareGl) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        studio.afterDraw(tick, (id) => {
          swTimerId = id;
        });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      studio.afterDraw(tick, (id) => {
        swTimerId = id;
      });
    } else {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (swTimerId !== null) clearTimeout(swTimerId);
      mount.removeEventListener('pointermove', onPointerMove);
      mount.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      if (activeBoss) {
        activeBoss.dispose();
        activeBoss = null;
      }
      if (composer) composer.dispose();
      disposeObject3D(scene);
      texPack.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const capPct = Math.min(100, Math.round((hud.earnedToday / SUBMARINE_DAILY_CAP) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col select-none overflow-hidden">
      <div
        ref={mountRef}
        className={`relative flex-1 w-full h-full touch-none ${launchState.active ? 'cursor-default' : 'cursor-crosshair'}`}
      />

      {/* Crisp Dark Vignette + Red/Orange Flash on Jump Scare or Bomb Blast */}
      <div
        className={`pointer-events-none fixed inset-0 transition-opacity duration-150 ${
          hud.blastFlash
            ? 'opacity-100 bg-orange-950/55'
            : hud.scareFlash
              ? 'opacity-100 bg-rose-950/35'
              : 'opacity-0'
        }`}
      />

      {/* Open-Sea Crane Launch Overlay (cinematic bottom bar + skip button, zero center occlusion) */}
      {launchState.active && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex items-center justify-center px-4">
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl bg-slate-950/95 border border-cyan-500/50 px-4 py-2.5 shadow-2xl">
            <Anchor className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-cyan-100 tracking-wide">
              {launchState.label}
            </span>
            <button
              type="button"
              onClick={() => {
                skipLaunchRef.current = true;
              }}
              className="flex items-center gap-1 rounded-lg bg-cyan-900 hover:bg-cyan-800 border border-cyan-400/50 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>Saltar</span>
            </button>
          </div>
        </div>
      )}

      {/* Minimal Precision Dot Reticle (hidden during crane launch / victory / game over) */}
      {!launchState.active && !hud.gameOver && !victoryInfo && (
        <div
          className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
          style={{ left: `${reticlePos.x}%`, top: `${reticlePos.y}%` }}
        >
          <div
            className={`w-2.5 h-2.5 rounded-full transition-colors ${
              targetIsBomb
                ? 'bg-orange-400 shadow-[0_0_8px_rgba(249,115,22,0.95)] ring-1 ring-white/80'
                : targetName
                  ? 'bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.95)] ring-1 ring-white/80'
                  : hud.harpoonReady
                    ? 'bg-cyan-300 shadow-[0_0_6px_rgba(103,232,249,0.9)]'
                    : 'bg-amber-300/80'
            }`}
          />
          {targetName && (
            <div
              className={`mt-1.5 px-1.5 py-0.5 rounded bg-black/90 border text-[9px] font-bold whitespace-nowrap ${
                targetIsBomb
                  ? 'border-orange-500/80 text-orange-200'
                  : 'border-rose-500/60 text-rose-100'
              }`}
            >
              {targetName}
            </div>
          )}
        </div>
      )}

      {/* Top Solid HUD (no backdrop-blur over WebGL canvas) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1.5 min-w-0">
          {!launchState.active && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/95 border border-cyan-800/70 px-2.5 py-1.5 text-white shadow-lg">
                  <Compass className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <div className="leading-tight">
                    <div className="text-xs font-black tracking-tight">
                      -{hud.depth.toLocaleString('es-ES')} m
                    </div>
                    <div className="text-[9px] text-cyan-300 font-semibold">{hud.zoneName}</div>
                  </div>
                </div>

                <div
                  className="flex items-center gap-1 rounded-lg bg-slate-950/95 border border-rose-700/70 px-2 py-1.5 shadow-lg"
                  aria-label={`Vidas: ${hud.lives} de 2`}
                >
                  {[0, 1].map((idx) => (
                    <Heart
                      key={idx}
                      className={`w-4 h-4 ${
                        idx < hud.lives ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-lg bg-slate-950/95 border border-amber-700/70 px-2.5 py-1 text-amber-200 shadow-lg w-[148px]">
                <div className="flex items-center justify-between text-[9px] font-bold">
                  <span className="flex items-center gap-1">
                    <Anchor className="w-3 h-3 text-amber-400" />
                    {hud.practice ? 'PRÁCTICA' : 'TOPE'}
                  </span>
                  <span>
                    {hud.earnedToday.toLocaleString('es-ES')} / 5.000
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${hud.practice ? 'bg-slate-500' : 'bg-amber-400'}`}
                    style={{ width: `${capPct}%` }}
                  />
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="pointer-events-auto flex items-center gap-1.5">
            {/* Quality Preset Selector (Bajo / Medio / Alto / Ultra) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowQualityMenu((v) => !v)}
                className="flex items-center gap-1 rounded-lg bg-slate-950/95 hover:bg-slate-900 border border-slate-600/80 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 shadow-lg cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
                <span>{SUBMARINE_QUALITY_PRESETS[qualityTier].label}</span>
              </button>
              {showQualityMenu && (
                <div className="absolute right-0 mt-1.5 w-28 rounded-xl bg-slate-950 border border-slate-700 p-1 shadow-2xl z-40">
                  {QUALITY_ORDER.map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => handleSelectQuality(tier)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        tier === qualityTier
                          ? 'bg-cyan-900 text-cyan-100'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {SUBMARINE_QUALITY_PRESETS[tier].label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!launchState.active && (
              <button
                type="button"
                onClick={() => {
                  sonarTriggerRef.current = 1;
                }}
                disabled={hud.sonarCooldown > 0 || hud.gameOver}
                className="flex items-center gap-1 rounded-lg bg-cyan-950/95 hover:bg-cyan-900 disabled:opacity-55 border border-cyan-500/60 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 shadow-lg cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{hud.sonarCooldown > 0 ? `${hud.sonarCooldown}s` : 'Sonar'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 rounded-lg bg-rose-950/95 hover:bg-rose-900 border border-rose-500/70 px-2.5 py-1.5 text-[11px] font-bold text-rose-100 shadow-lg cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Emerger</span>
            </button>
          </div>

          {!launchState.active && (
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/95 border border-slate-700 px-2.5 py-1 text-slate-200 text-[11px] font-bold shadow-lg">
              <Skull className="w-3.5 h-3.5 text-rose-400" />
              <span>{hud.catches} capturas</span>
            </div>
          )}
        </div>
      </div>

      {/* Colossal Sea Monster Boss HP Bar */}
      {bossHud.active && bossHud.def && !hud.gameOver && !victoryInfo && (
        <div className="pointer-events-none fixed top-[74px] sm:top-4 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,360px)] rounded-xl bg-slate-950/95 border border-teal-500/70 px-3.5 py-2 shadow-2xl">
          <div className="flex items-center justify-between gap-2 text-[11px] font-black">
            <span className="text-white truncate">{bossHud.def.name}</span>
            <span className={bossHud.lungeWarning ? 'text-rose-400' : bossHud.stunned ? 'text-cyan-300' : 'text-teal-300'}>
              {bossHud.lungeWarning
                ? '¡EMBESTIDA!'
                : bossHud.stunned
                  ? 'ATURDIDO'
                  : bossHud.phase === 'approach'
                    ? 'ACERCÁNDOSE…'
                    : `${bossHud.hp} / ${bossHud.maxHp}`}
            </span>
          </div>
          <div className="mt-1.5 h-2 rounded-full bg-slate-800 overflow-hidden border border-slate-700">
            <div
              className={`h-full transition-all duration-150 ${
                bossHud.lungeWarning
                  ? 'bg-rose-500'
                  : bossHud.stunned
                    ? 'bg-cyan-400'
                    : 'bg-teal-400'
              }`}
              style={{ width: `${Math.max(0, Math.round((bossHud.hp / Math.max(1, bossHud.maxHp)) * 100))}%` }}
            />
          </div>
        </div>
      )}

      {/* Right-Side Stacked Notifications */}
      {!launchState.active && (blastWarning || banner) && !hud.gameOver && !victoryInfo && (
        <div className="pointer-events-none fixed top-[92px] right-3 z-30 flex flex-col items-end gap-2 max-w-[235px] sm:max-w-[270px]">
          {blastWarning && (
            <div className="rounded-xl bg-orange-950/95 border border-orange-500 px-3 py-1.5 text-[11px] font-black text-orange-100 shadow-2xl text-right">
              {blastWarning}
            </div>
          )}

          {banner && (() => {
            const meta = ABYSS_RARITY_META[banner.species.rarity];
            return (
              <div
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 shadow-2xl ${meta.bgClass} ${meta.borderClass}`}
              >
                <Sparkles className={`w-4 h-4 shrink-0 ${meta.textClass}`} />
                <div className="min-w-0 text-right">
                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                    <span className="text-xs font-black text-white truncate">{banner.species.name}</span>
                    <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-black/50 ${meta.textClass}`}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-amber-300">
                    {banner.practice || banner.rewardGzc <= 0
                      ? 'Práctica (tope 5.000) · 0 GZC'
                      : `+${banner.rewardGzc.toLocaleString('es-ES')} GZC`}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Hull Destroyed Game-Over Modal */}
      {hud.gameOver && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-slate-950 border border-rose-600/70 p-6 text-center space-y-4 shadow-2xl">
            <div className="mx-auto w-12 h-12 rounded-full bg-rose-950 border border-rose-500/60 flex items-center justify-center">
              <Skull className="w-6 h-6 text-rose-400" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-lg font-black text-white">
                ¡Submarino destruido!
              </h3>
              <p className="text-xs text-slate-300">
                Has impactado con dos peligros (peces bomba o pincho) en las profundidades (-{hud.depth.toLocaleString('es-ES')} m).
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-2.5">
                <div className="text-slate-400 text-[10px]">Capturas</div>
                <div className="text-white font-black text-base">{hud.catches}</div>
              </div>
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-2.5">
                <div className="text-slate-400 text-[10px]">Ganado hoy</div>
                <div className="text-amber-300 font-black text-base">
                  {hud.earnedToday.toLocaleString('es-ES')} GZC
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-bold text-sm cursor-pointer"
            >
              Volver al Muelle
            </button>
          </div>
        </div>
      )}

      {/* Abyssal Boss Victory Modal (Auto-Win!) */}
      {victoryInfo && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-slate-950 border border-teal-500/80 p-6 text-center space-y-4 shadow-2xl">
            <div className="mx-auto w-12 h-12 rounded-full bg-teal-950 border border-teal-400/70 flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-teal-300" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-lg font-black text-white">
                ¡Victoria Abisal!
              </h3>
              <p className="text-xs text-slate-300">
                Has derrotado a <span className="text-teal-200 font-bold">{victoryInfo.boss.name}</span> en aguas abiertas (-{hud.depth.toLocaleString('es-ES')} m) y completado la inmersión del día.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-2.5">
                <div className="text-slate-400 text-[10px]">Botín del coloso</div>
                <div className="text-teal-300 font-black text-base">
                  +{victoryInfo.rewardGzc.toLocaleString('es-ES')} GZC
                </div>
              </div>
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-2.5">
                <div className="text-slate-400 text-[10px]">Ganado hoy</div>
                <div className="text-amber-300 font-black text-base">
                  {victoryInfo.earnedToday.toLocaleString('es-ES')} GZC
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-sm cursor-pointer"
            >
              Volver al Muelle
            </button>
          </div>
        </div>
      )}

      {/* Error Toast */}
      {errorMsg && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 rounded-lg bg-rose-950 border border-rose-500 px-4 py-2 text-xs font-bold text-rose-100">
          {errorMsg}
        </div>
      )}

      {/* Bottom Compact Control Hint — fades out after 5 seconds of active gameplay */}
      {!launchState.active && showHint && !hud.gameOver && !victoryInfo && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-lg bg-slate-950/95 border border-slate-700/80 px-3.5 py-1.5 text-[11px] font-semibold text-slate-300 shadow-lg">
          <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
          <span>
            Apunta y haz clic (o Espacio) para disparar el arpón · Pulsa R para sonar
          </span>
        </div>
      )}
    </div>
  );
};
