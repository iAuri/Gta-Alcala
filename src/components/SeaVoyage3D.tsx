import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  Compass,
  Fish,
  Heart,
  Sparkles,
  Timer,
  Trophy,
  Waves,
  X,
} from 'lucide-react';
import { getSeaVesselDef } from '../shared/constants.ts';
import { createSeaVesselMesh3D } from '../game/alcalaBiomes3D.ts';
import {
  createAvatarRig,
  createStudioRenderer,
  disposeObject3D,
} from '../game/threeShared.ts';
import {
  REGATTA_HORIZON_COLOR,
  REGATTA_SEA_HALF_WIDTH,
  REGATTA_SUN_DIR,
  createRegattaCoastline,
  createRegattaOcean,
  createRegattaSkyDome,
  sampleSeaNormal,
  sampleSeaWave,
} from '../game/seaVoyageOcean3D.ts';
import {
  buildPbrFishSchool,
  buildPbrReefRock,
  buildPbrRegattaRing,
  buildPbrShark,
  buildPbrWaveRamp,
  createHullWakeTrail,
  createSeaAssetLibrary,
  createSeaParticles3D,
} from '../game/seaVoyageEntities3D.ts';
import { sfx } from '../lib/audio.ts';

export interface SeaVoyageResult {
  distanceMeters: number;
  rings: number;
  fishCaught: number;
  tricks: number;
  durationSec: number;
  score: number;
  vesselSlug: string;
}

interface SeaVoyage3DProps {
  vesselSlug: string;
  shirtColor?: string;
  hatStyle?: string;
  onFinish: (result: SeaVoyageResult) => void;
  onCancel: () => void;
}

const VOYAGE_DURATION_SEC = 45;

export function SeaVoyage3D({
  vesselSlug,
  shirtColor = '#0ea5e9',
  hatStyle = 'none',
  onFinish,
  onCancel,
}: SeaVoyage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  const exitHandlerRef = useRef<() => void>(() => onCancel());

  const vessel = getSeaVesselDef(vesselSlug);

  const [hud, setHud] = useState({
    timeLeft: VOYAGE_DURATION_SEC,
    distanceMeters: 0,
    rings: 0,
    fishCaught: 0,
    tricks: 0,
    hearts: 3,
    speedKnots: 22,
    comboMsg: '',
  });

  const inputRef = useRef({
    left: false,
    right: false,
    boost: false,
    jumpQueued: false,
    dragSteer: 0,
  });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const studio = createStudioRenderer(mount);
    const { renderer, isSoftwareGl, envMap, maxAnisotropy } = studio;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    scene.background = REGATTA_HORIZON_COLOR.clone();
    scene.fog = new THREE.FogExp2(REGATTA_HORIZON_COLOR.getHex(), 0.0052);
    scene.environment = envMap;

    // 1. Realistic Rayleigh/Mie Mediterranean Afternoon Sky Dome + Blazing Solar Halo
    const sky = createRegattaSkyDome();
    scene.add(sky.mesh);

    const getViewTuning = (aspect: number) => {
      const portraitT = THREE.MathUtils.clamp((1.05 - aspect) / 0.58, 0, 1);
      return {
        baseFov: THREE.MathUtils.lerp(56, 78, portraitT),
        camY: THREE.MathUtils.lerp(5.2, 6.4, portraitT),
        camZ: THREE.MathUtils.lerp(10.0, 12.6, portraitT),
      };
    };

    const rect = mount.getBoundingClientRect();
    const initW = Math.max(320, rect.width || window.innerWidth);
    const initH = Math.max(260, rect.height || window.innerHeight);
    let viewTuning = getViewTuning(initW / initH);
    const camera = new THREE.PerspectiveCamera(viewTuning.baseFov, initW / initH, 0.3, 460);
    camera.position.set(0, viewTuning.camY, viewTuning.camZ);
    camera.lookAt(0, 1.0, -16);

    // 2. Balanced Golden-Hour Sun & Sky Bounce Lighting
    const hemi = new THREE.HemisphereLight(0xbbe6ff, 0x0e4f6e, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0cc, 2.85);
    sun.position.copy(REGATTA_SUN_DIR).multiplyScalar(95);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 190;
      const d = 30;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
    }
    scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLight.position.set(-28, 18, 22);
    scene.add(rimLight);

    // 3. AAA GLSL Gerstner Ocean Shader + Coastline + Shared PBR Asset Library
    const ocean = createRegattaOcean(isSoftwareGl, maxAnisotropy);
    scene.add(ocean.mesh);

    const coast = createRegattaCoastline(isSoftwareGl, maxAnisotropy);
    scene.add(coast.group);

    const assetLib = createSeaAssetLibrary(maxAnisotropy);
    const particles = createSeaParticles3D(scene, assetLib.sprayTex);
    const wakeTrail = createHullWakeTrail(assetLib.foamTex, vessel.category === 'surf' ? 0.56 : 1.05);
    scene.add(wakeTrail.mesh);

    // 4. Player PBR Vessel + Mounted Avatar Rider (for surfboards)
    const vesselBuilt = createSeaVesselMesh3D(vessel.slug, isSoftwareGl);
    vesselBuilt.wakeMesh.visible = false; // replaced by dynamic carving Kelvin V-wake ribbon!
    const vesselGroup = vesselBuilt.group;
    vesselGroup.rotation.y = Math.PI; // face forward (-Z)
    vesselGroup.scale.setScalar(vessel.category === 'surf' ? 1.26 : 0.96);
    scene.add(vesselGroup);

    const riderRig =
      vessel.category === 'surf'
        ? createAvatarRig({
            shirtColor,
            hatStyle,
            scale: 0.72,
            castShadow: !isSoftwareGl,
          })
        : null;
    if (riderRig) {
      if (riderRig.group.children[0]) riderRig.group.children[0].visible = false;
      if (riderRig.selfRing) riderRig.selfRing.visible = false;
      riderRig.labelSlot.visible = false;
      riderRig.group.position.set(0, 0.145, -0.06);
      vesselGroup.add(riderRig.group);
    }

    // 5. Dynamic Spawned PBR Sea Entities
    interface RingObj {
      kind: 'ring';
      group: THREE.Group;
      ringMesh: THREE.Mesh;
      x: number;
      z: number;
      hit: boolean;
    }
    interface FishObj {
      kind: 'fish';
      group: THREE.Group;
      tails: THREE.Mesh[];
      x: number;
      z: number;
      phase: number;
      hit: boolean;
    }
    interface RampObj {
      kind: 'ramp';
      group: THREE.Group;
      x: number;
      z: number;
      hit: boolean;
    }
    interface RockObj {
      kind: 'rock';
      group: THREE.Group;
      collar: THREE.Mesh;
      x: number;
      z: number;
      phase: number;
      hit: boolean;
    }
    interface SharkObj {
      kind: 'shark';
      group: THREE.Group;
      tailPivot: THREE.Group;
      wake: THREE.Mesh;
      x: number;
      z: number;
      driftDir: number;
      phase: number;
      hit: boolean;
    }
    type OceanEntity = RingObj | FishObj | RampObj | RockObj | SharkObj;

    const entitiesGroup = new THREE.Group();
    scene.add(entitiesGroup);
    const entities: OceanEntity[] = [];

    const spawnSegment = (zPos: number) => {
      const roll = Math.random();
      const laneX = (Math.random() - 0.5) * (REGATTA_SEA_HALF_WIDTH * 1.72);
      if (roll < 0.34) {
        const { group, ringMesh } = buildPbrRegattaRing(assetLib);
        group.position.set(laneX, 1.85, zPos);
        entitiesGroup.add(group);
        entities.push({ kind: 'ring', group, ringMesh, x: laneX, z: zPos, hit: false });
      } else if (roll < 0.56) {
        const { group, tails } = buildPbrFishSchool(assetLib);
        group.position.set(laneX, 0.8, zPos);
        entitiesGroup.add(group);
        entities.push({ kind: 'fish', group, tails, x: laneX, z: zPos, phase: Math.random() * 6.28, hit: false });
      } else if (roll < 0.72) {
        const group = buildPbrWaveRamp(assetLib);
        group.position.set(laneX, 0.2, zPos);
        entitiesGroup.add(group);
        entities.push({ kind: 'ramp', group, x: laneX, z: zPos, hit: false });
      } else if (roll < 0.87) {
        const { group, collar } = buildPbrReefRock(assetLib, !isSoftwareGl);
        group.position.set(laneX, 0, zPos);
        entitiesGroup.add(group);
        entities.push({ kind: 'rock', group, collar, x: laneX, z: zPos, phase: Math.random() * 6.28, hit: false });
      } else {
        const { group, tailPivot, wake } = buildPbrShark(assetLib, !isSoftwareGl);
        const dir = Math.random() > 0.5 ? 1 : -1;
        group.rotation.y = dir > 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
        group.position.set(laneX, 0, zPos);
        entitiesGroup.add(group);
        entities.push({
          kind: 'shark',
          group,
          tailPivot,
          wake,
          x: laneX,
          z: zPos,
          driftDir: dir,
          phase: Math.random() * 6.28,
          hit: false,
        });
      }
    };

    for (let z = -24; z >= -188; z -= 14) {
      spawnSegment(z);
    }

    let nextSpawnDistance = 14;
    let playerX = 0;
    let playerVx = 0;
    let playerJumpY = 0;
    let playerJumpVel = 0;
    let wasAirborne = false;
    let trickSpinAngle = 0;
    let travelZ = 0;
    let elapsed = 0;
    let invulnTimer = 0;
    let boostTimer = 0;
    let camShake = 0;
    let sprayAccum = 0;
    let comboMsgTimer = 0;
    let comboMsgText = '';
    let rings = 0;
    let fishCaught = 0;
    let tricks = 0;
    let hearts = 3;
    let ended = false;
    let hudSyncAccum = 0;

    const baseFwdSpeed = 24 + vessel.tier * 4.5;
    const _waveNorm = new THREE.Vector3();
    const _tmpPos = new THREE.Vector3();

    const finishVoyage = () => {
      if (ended) return;
      ended = true;
      const distMeters = Math.round(travelZ * 2.1);
      const durSec = Math.max(2, Math.round(elapsed));
      const score = Math.round(distMeters * 0.6 + rings * 85 + fishCaught * 110 + tricks * 95);
      finishRef.current({
        distanceMeters: distMeters,
        rings,
        fishCaught,
        tricks,
        durationSec: durSec,
        score,
        vesselSlug: vessel.slug,
      });
    };

    exitHandlerRef.current = () => {
      if (elapsed >= 3 || travelZ >= 40 || rings > 0 || fishCaught > 0) {
        finishVoyage();
      } else {
        ended = true;
        cancelRef.current();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'a' || k === 'arrowleft') inputRef.current.left = true;
      if (k === 'd' || k === 'arrowright') inputRef.current.right = true;
      if (k === 'w' || k === 'arrowup') inputRef.current.boost = true;
      if (k === ' ') {
        e.preventDefault();
        inputRef.current.jumpQueued = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'a' || k === 'arrowleft') inputRef.current.left = false;
      if (k === 'd' || k === 'arrowright') inputRef.current.right = false;
      if (k === 'w' || k === 'arrowup') inputRef.current.boost = false;
    };

    // Direct touch/pointer swipe steering on the ocean canvas
    let dragActive = false;
    let dragStartX = 0;
    const onCanvasPointerDown = (e: PointerEvent) => {
      dragActive = true;
      dragStartX = e.clientX;
      inputRef.current.dragSteer = 0;
    };
    const onCanvasPointerMove = (e: PointerEvent) => {
      if (!dragActive) return;
      const dx = (e.clientX - dragStartX) / Math.max(120, mount.clientWidth * 0.25);
      inputRef.current.dragSteer = THREE.MathUtils.clamp(dx, -1, 1);
    };
    const onCanvasPointerEnd = () => {
      dragActive = false;
      inputRef.current.dragSteer = 0;
    };

    const onResize = () => {
      const r = mount.getBoundingClientRect();
      const w = Math.max(320, r.width || window.innerWidth);
      const h = Math.max(260, r.height || window.innerHeight);
      viewTuning = getViewTuning(w / h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
    window.addEventListener('pointermove', onCanvasPointerMove);
    window.addEventListener('pointerup', onCanvasPointerEnd);
    window.addEventListener('pointercancel', onCanvasPointerEnd);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    let rafId: number | null = null;
    let swTimerId: number | null = null;
    let destroyed = false;
    let lastNow = performance.now();

    const tick = () => {
      if (destroyed || ended) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;
      if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
      if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
      if (comboMsgTimer > 0) comboMsgTimer = Math.max(0, comboMsgTimer - dt);
      if (camShake > 0) camShake = Math.max(0, camShake - dt * 2.8);

      const keySteer = (inputRef.current.right ? 1 : 0) - (inputRef.current.left ? 1 : 0);
      const steerDir = Math.abs(keySteer) > 0 ? keySteer : inputRef.current.dragSteer;
      const maxLatSpeed = 14 + vessel.turnRate * 1.45;
      playerVx = THREE.MathUtils.lerp(playerVx, steerDir * maxLatSpeed, Math.min(1, dt * 8.5));
      playerX = Math.max(-REGATTA_SEA_HALF_WIDTH, Math.min(REGATTA_SEA_HALF_WIDTH, playerX + playerVx * dt));

      const isBoosting = inputRef.current.boost || boostTimer > 0;
      const boostFactor = (inputRef.current.boost ? 0.55 : 0) + (boostTimer > 0 ? 0.65 : 0);
      const fwdSpeed =
        baseFwdSpeed * (inputRef.current.boost ? 1.24 : 1.0) * (boostTimer > 0 ? 1.28 : 1.0);
      travelZ += fwdSpeed * dt;

      if (inputRef.current.jumpQueued) {
        inputRef.current.jumpQueued = false;
        if (playerJumpY <= 0.1) {
          playerJumpVel = 10.2 * vessel.waveJumpPower;
          trickSpinAngle = Math.PI * 2;
          const wy0 = sampleSeaWave(playerX, -travelZ, elapsed);
          particles.emit(_tmpPos.set(playerX, wy0 + 0.15, 0.2), 14, 0xf0f9ff, 3.8, 5.2, 0.55, 0.55);
          sfx.tap();
        }
      }

      if (playerJumpY > 0 || playerJumpVel !== 0) {
        wasAirborne = true;
        playerJumpVel -= 22.5 * dt;
        playerJumpY += playerJumpVel * dt;
        if (playerJumpY <= 0) {
          if (trickSpinAngle > 0.2) {
            tricks += 1;
            comboMsgText = '¡Salto + Pirueta! +95 pts';
            comboMsgTimer = 1.4;
          }
          if (wasAirborne) {
            wasAirborne = false;
            const wyLand = sampleSeaWave(playerX, -travelZ, elapsed);
            // Dramatic crown splash on landing!
            particles.emit(_tmpPos.set(playerX, wyLand + 0.15, 0.3), 24, 0xf4fbff, 6.4, 7.6, 0.72, 0.68);
            camShake = Math.max(camShake, 0.25);
          }
          playerJumpY = 0;
          playerJumpVel = 0;
          trickSpinAngle = 0;
        } else if (trickSpinAngle > 0) {
          trickSpinAngle = Math.max(0, trickSpinAngle - dt * 6.8);
        }
      }

      // Update sky, GLSL Gerstner ocean, sandy beach coastline & shared entity FX shaders
      sky.update(elapsed);
      ocean.update(elapsed, travelZ, camera.position);
      coast.update(dt, elapsed, fwdSpeed, travelZ, camera.position);
      assetLib.updateFxTime(elapsed);

      // Wave-matched vessel floating height, pitch & roll!
      const waveY = sampleSeaWave(playerX, -travelZ, elapsed);
      sampleSeaNormal(playerX, -travelZ, elapsed, _waveNorm);
      vesselGroup.position.set(playerX, waveY + 0.05 + playerJumpY, 0);
      vesselGroup.rotation.y = Math.PI + (trickSpinAngle > 0 ? trickSpinAngle : 0);

      const waveRoll = -_waveNorm.x * 0.42;
      const wavePitch = _waveNorm.z * 0.32;
      vesselGroup.rotation.z = THREE.MathUtils.lerp(
        vesselGroup.rotation.z,
        -playerVx * 0.028 + (playerJumpY > 0.1 ? 0 : waveRoll),
        Math.min(1, dt * 10),
      );
      vesselGroup.rotation.x =
        playerJumpY > 0.1
          ? Math.min(0.42, playerJumpVel * 0.04)
          : -0.05 + wavePitch + Math.sin(elapsed * 2.8) * 0.025;
      vesselGroup.visible = invulnTimer <= 0 || Math.floor(elapsed * 16) % 2 === 0;
      vesselBuilt.wakeMesh.visible = false;

      // Dynamic carving, wave-hugging Kelvin V-wake ribbon behind the hull
      wakeTrail.update(dt, elapsed, playerX, travelZ, Math.min(1, boostFactor), playerJumpY > 0.25);

      // Continuous realistic bow spray mist fanning off hull edges!
      if (playerJumpY < 0.18) {
        sprayAccum += dt * (isBoosting ? 26 : 14);
        while (sprayAccum >= 1) {
          sprayAccum -= 1;
          const side = Math.random() > 0.5 ? 1 : -1;
          particles.emit(
            _tmpPos.set(playerX + side * (vessel.category === 'surf' ? 0.55 : 0.95), waveY + 0.12, 0.4 + Math.random() * 1.1),
            1,
            0xf2faff,
            2.2 + boostFactor * 1.4,
            2.4 + boostFactor * 1.8,
            0.34 + boostFactor * 0.16,
            0.36,
          );
        }
      }

      if (riderRig) {
        const carveNorm = Math.max(-1, Math.min(1, playerVx / Math.max(6, maxLatSpeed)));
        riderRig.animateSurf(elapsed, carveNorm, 0, playerJumpY > 0.14);
      }

      // Dynamic chase camera with carving bank, speed FOV rush & impact shake
      const shakeX = camShake > 0 ? Math.sin(elapsed * 52) * 0.35 * camShake : 0;
      const shakeY = camShake > 0 ? Math.cos(elapsed * 64) * 0.28 * camShake : 0;
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, playerX * 0.64, Math.min(1, dt * 6.2)) + shakeX;
      camera.position.y =
        THREE.MathUtils.lerp(camera.position.y, viewTuning.camY + playerJumpY * 0.38, Math.min(1, dt * 5.2)) +
        shakeY;
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, viewTuning.camZ, Math.min(1, dt * 5));
      camera.lookAt(playerX * 0.72, 1.05 + playerJumpY * 0.25, -16);
      camera.rotation.z += -playerVx * 0.0028;

      const targetFov = viewTuning.baseFov + (isBoosting ? 8.5 : 0) + (playerJumpY > 0.5 ? 3.5 : 0);
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
        camera.updateProjectionMatrix();
      }

      nextSpawnDistance -= fwdSpeed * dt;
      if (nextSpawnDistance <= 0) {
        nextSpawnDistance = 12 + Math.random() * 5;
        spawnSegment(-192);
      }

      for (let i = entities.length - 1; i >= 0; i--) {
        const ent = entities[i];
        ent.z += fwdSpeed * dt;

        if (ent.kind === 'ring') {
          const wy = sampleSeaWave(ent.x, ent.z - travelZ, elapsed);
          ent.group.position.set(ent.x, wy + 1.85, ent.z);
          ent.ringMesh.rotation.z = elapsed * 2.2;
          if (!ent.hit && Math.abs(ent.z) < 2.2 && Math.abs(ent.x - playerX) < 2.35) {
            ent.hit = true;
            ent.group.visible = false;
            rings += 1;
            boostTimer = 1.6;
            comboMsgText = '¡Aro de Regata! +85 pts';
            comboMsgTimer = 1.3;
            particles.emit(_tmpPos.set(ent.x, wy + 1.6, 0), 22, 0xfde047, 7.2, 5.5, 0.52, 0.65);
            sfx.win();
          }
        } else if (ent.kind === 'fish') {
          const rawSin = Math.sin(elapsed * 3.6 + ent.phase);
          const arc = Math.max(0, rawSin) * 3.0;
          ent.group.position.set(ent.x, arc + 0.02, ent.z);
          ent.group.rotation.x = -Math.cos(elapsed * 3.6 + ent.phase) * 0.55;
          for (let ti = 0; ti < ent.tails.length; ti++) {
            ent.tails[ti].rotation.y = Math.sin(elapsed * 18 + ti) * 0.45;
          }
          if (!ent.hit && Math.abs(ent.z) < 2.1 && Math.abs(ent.x - playerX) < 2.25) {
            ent.hit = true;
            ent.group.visible = false;
            fishCaught += 1;
            comboMsgText = '¡Cardumen capturado! +110 pts';
            comboMsgTimer = 1.3;
            particles.emit(_tmpPos.set(ent.x, arc + 0.8, 0), 18, 0xbae6fd, 5.6, 5.8, 0.46, 0.58);
            sfx.coin();
          }
        } else if (ent.kind === 'ramp') {
          const wy = sampleSeaWave(ent.x, ent.z - travelZ, elapsed);
          ent.group.position.set(ent.x, wy + 0.14, ent.z);
          if (!ent.hit && Math.abs(ent.z) < 2.6 && Math.abs(ent.x - playerX) < 2.45 && playerJumpY < 1.25) {
            ent.hit = true;
            playerJumpVel = 12.8 * vessel.waveJumpPower;
            trickSpinAngle = Math.PI * 2;
            boostTimer = 1.45;
            comboMsgText = '¡Rampa de Ola! ¡Salto épico!';
            comboMsgTimer = 1.5;
            particles.emit(_tmpPos.set(ent.x, wy + 0.8, 0), 22, 0x67e8f9, 5.8, 8.2, 0.65, 0.65);
            sfx.tap();
          }
        } else if (ent.kind === 'rock') {
          const wy = sampleSeaWave(ent.x, ent.z - travelZ, elapsed);
          ent.group.position.set(ent.x, wy - 0.16, ent.z);
          const pulse = 0.96 + Math.sin(elapsed * 3.4 + ent.phase) * 0.1;
          ent.collar.scale.set(pulse, 1, pulse);
          ent.collar.rotation.y = elapsed * 0.35;
          if (
            !ent.hit &&
            invulnTimer <= 0 &&
            Math.abs(ent.z) < 1.95 &&
            Math.abs(ent.x - playerX) < 1.9 &&
            playerJumpY < 1.38
          ) {
            ent.hit = true;
            hearts = Math.max(0, hearts - 1);
            invulnTimer = 1.6;
            camShake = 0.85;
            comboMsgText = '¡Arrecife! -1 ❤️';
            comboMsgTimer = 1.6;
            particles.emit(_tmpPos.set(ent.x, wy + 0.5, 0), 26, 0xe2f2ff, 7.5, 7.0, 0.72, 0.7);
            sfx.lose();
            if (hearts <= 0) {
              finishVoyage();
              return;
            }
          }
        } else {
          // Articulated PBR Shark patrolling laterally with animated tail & fin-wake!
          const wy = sampleSeaWave(ent.x, ent.z - travelZ, elapsed);
          ent.x += ent.driftDir * 4.6 * dt;
          if (ent.x > REGATTA_SEA_HALF_WIDTH || ent.x < -REGATTA_SEA_HALF_WIDTH) {
            ent.driftDir *= -1;
          }
          ent.group.rotation.y = ent.driftDir > 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
          ent.tailPivot.rotation.y = Math.sin(elapsed * 11 + ent.phase) * 0.38;
          ent.wake.scale.x = 0.9 + Math.sin(elapsed * 6 + ent.phase) * 0.12;
          ent.group.position.set(ent.x, wy - 0.04, ent.z);

          if (
            !ent.hit &&
            invulnTimer <= 0 &&
            Math.abs(ent.z) < 1.95 &&
            Math.abs(ent.x - playerX) < 1.9 &&
            playerJumpY < 1.35
          ) {
            ent.hit = true;
            if (vessel.sharkImmune) {
              tricks += 1;
              comboMsgText = '¡Casco blindado ahuyenta al tiburón!';
              comboMsgTimer = 1.4;
              particles.emit(_tmpPos.set(ent.x, wy + 0.4, 0), 18, 0xf0f9ff, 6.2, 6.0, 0.6, 0.55);
              sfx.tap();
            } else {
              hearts = Math.max(0, hearts - 1);
              invulnTimer = 1.6;
              camShake = 0.9;
              comboMsgText = '¡Tiburón! -1 ❤️';
              comboMsgTimer = 1.6;
              particles.emit(_tmpPos.set(ent.x, wy + 0.4, 0), 26, 0xfecaca, 7.2, 6.8, 0.68, 0.68);
              sfx.lose();
              if (hearts <= 0) {
                finishVoyage();
                return;
              }
            }
          }
        }

        if (ent.z > 16) {
          entitiesGroup.remove(ent.group);
          entities.splice(i, 1);
        }
      }

      particles.update(dt);

      const timeLeft = Math.max(0, Math.ceil(VOYAGE_DURATION_SEC - elapsed));
      if (elapsed >= VOYAGE_DURATION_SEC) {
        finishVoyage();
        return;
      }

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.1) {
        hudSyncAccum = 0;
        setHud({
          timeLeft,
          distanceMeters: Math.round(travelZ * 2.1),
          rings,
          fishCaught,
          tricks,
          hearts,
          speedKnots: Math.round(fwdSpeed * 1.15),
          comboMsg: comboMsgTimer > 0 ? comboMsgText : '',
        });
      }

      renderer.render(scene, camera);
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
      renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      window.removeEventListener('pointermove', onCanvasPointerMove);
      window.removeEventListener('pointerup', onCanvasPointerEnd);
      window.removeEventListener('pointercancel', onCanvasPointerEnd);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      particles.dispose();
      wakeTrail.dispose();
      ocean.dispose();
      sky.dispose();
      coast.dispose();
      assetLib.dispose();
      disposeObject3D(entitiesGroup);
      disposeObject3D(vesselGroup);
      envMap.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [vessel.slug, vessel.category, vessel.tier, vessel.turnRate, vessel.waveJumpPower, vessel.sharkImmune, shirtColor, hatStyle]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col select-none overflow-hidden">
      <div ref={mountRef} className="w-full h-full relative flex-1 touch-none" />

      {/* Crisp Solid HUD (no backdrop-blur over WebGL canvas) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/95 border border-sky-500/40 px-3 py-1.5 text-white text-xs sm:text-sm font-bold shadow-lg">
              <Timer className="w-4 h-4 text-sky-400" />
              <span>{hud.timeLeft}s</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/95 border border-slate-700 px-3 py-1.5 text-white text-xs sm:text-sm font-bold shadow-lg">
              <Compass className="w-4 h-4 text-cyan-400" />
              <span>{hud.distanceMeters.toLocaleString('es-ES')} m</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/95 border border-amber-500/40 px-3 py-1.5 text-amber-300 text-xs sm:text-sm font-bold shadow-lg">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>{hud.rings} aros</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/95 border border-emerald-500/40 px-3 py-1.5 text-emerald-300 text-xs sm:text-sm font-bold shadow-lg">
              <Fish className="w-4 h-4 text-emerald-400" />
              <span>{hud.fishCaught}</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 rounded-lg bg-slate-950/95 border border-purple-500/40 px-3 py-1.5 text-purple-300 text-xs sm:text-sm font-bold shadow-lg">
              <Sparkles className="w-4 h-4 text-purple-400" />
              <span>{hud.tricks} saltos</span>
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <div className="flex items-center gap-1 rounded-lg bg-slate-950/95 border border-rose-500/40 px-2.5 py-1.5 shadow-lg">
              {[0, 1, 2].map((idx) => (
                <Heart
                  key={idx}
                  className={`w-4 h-4 ${
                    idx < hud.hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => exitHandlerRef.current()}
              className={`flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold text-white shadow-lg ${
                hud.distanceMeters >= 60 || hud.rings > 0 || hud.fishCaught > 0
                  ? 'bg-emerald-700/95 hover:bg-emerald-600 border-emerald-400/60'
                  : 'bg-slate-950/95 hover:bg-slate-800 border-slate-600'
              }`}
            >
              <X className="w-4 h-4" />
              <span>{hud.distanceMeters >= 60 || hud.rings > 0 || hud.fishCaught > 0 ? 'Cobrar' : 'Salir'}</span>
            </button>
          </div>
        </div>

        {/* Active Vessel & Combo Callout */}
        <div className="flex flex-col items-start gap-1.5 max-w-full">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-slate-950/90 border border-sky-400/30 px-2.5 py-1 text-[10px] sm:text-[11px] font-bold text-sky-200 shadow-lg">
            <Anchor className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>{vessel.name}</span>
            <span className="text-amber-300">· {hud.speedKnots} nudos</span>
            {vessel.sharkImmune && <span className="text-emerald-300">· Casco anti-tiburón</span>}
          </div>
          {hud.comboMsg && (
            <div className="rounded-lg bg-amber-500 border border-amber-200 px-3 py-1 text-[11px] sm:text-xs font-black text-slate-950 shadow-xl">
              {hud.comboMsg}
            </div>
          )}
        </div>
      </div>

      {/* Mobile & Quick Action Touch Controls */}
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.left = true;
            }}
            onPointerUp={() => {
              inputRef.current.left = false;
            }}
            onPointerLeave={() => {
              inputRef.current.left = false;
            }}
            className="w-14 h-14 rounded-xl bg-slate-950/90 active:bg-sky-700 border border-sky-400/40 text-white flex items-center justify-center shadow-xl"
            aria-label="Girar a la izquierda"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.right = true;
            }}
            onPointerUp={() => {
              inputRef.current.right = false;
            }}
            onPointerLeave={() => {
              inputRef.current.right = false;
            }}
            className="w-14 h-14 rounded-xl bg-slate-950/90 active:bg-sky-700 border border-sky-400/40 text-white flex items-center justify-center shadow-xl"
            aria-label="Girar a la derecha"
          >
            <ArrowRight className="w-6 h-6" />
          </button>
        </div>

        <div className="hidden md:block text-[11px] font-semibold text-sky-100 bg-slate-950/90 border border-slate-700 px-3 py-1.5 rounded-lg">
          A / D o Flechas: girar · W: acelerar · Espacio: saltar olas
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.boost = true;
            }}
            onPointerUp={() => {
              inputRef.current.boost = false;
            }}
            onPointerLeave={() => {
              inputRef.current.boost = false;
            }}
            className="px-3.5 h-14 rounded-xl bg-amber-600 active:bg-amber-500 border border-amber-300/50 text-white text-xs font-extrabold shadow-xl"
          >
            TURBO
          </button>
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.jumpQueued = true;
            }}
            className="px-4 h-14 rounded-xl bg-sky-600 active:bg-sky-500 border border-sky-300/50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl"
          >
            <Waves className="w-4 h-4" />
            <span>SALTAR</span>
          </button>
        </div>
      </div>
    </div>
  );
}
