import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Anchor, ArrowLeft, ArrowRight, Compass, Fish, Heart, Sparkles, Timer, Trophy, Waves, X } from 'lucide-react';
import { getSeaVesselDef } from '../shared/constants.ts';
import {
  createSeaVesselMesh3D,
  createShark3D,
} from '../game/alcalaBiomes3D.ts';
import {
  createAvatarRig,
  createSkyDome,
  createStudioRenderer,
  disposeObject3D,
} from '../game/threeShared.ts';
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
const SEA_HALF_WIDTH = 17.5;

function sampleVoyageWave(x: number, worldZ: number, t: number): number {
  const w1 = Math.sin(x * 0.22 + t * 2.1) * 0.34;
  const w2 = Math.cos(worldZ * 0.16 + t * 2.6 + x * 0.08) * 0.26;
  const w3 = Math.sin((x + worldZ) * 0.34 - t * 3.1) * 0.11;
  return w1 + w2 + w3;
}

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
  });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const studio = createStudioRenderer(mount);
    const { renderer, isSoftwareGl, envMap } = studio;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#BFE3F7');
    scene.fog = new THREE.FogExp2('#C9E8F8', 0.0055);
    scene.environment = envMap;

    const skyDome = createSkyDome(320);
    scene.add(skyDome);

    const rect = mount.getBoundingClientRect();
    const initW = Math.max(320, rect.width || window.innerWidth);
    const initH = Math.max(260, rect.height || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(56, initW / initH, 0.3, 420);
    camera.position.set(0, 5.2, 9.8);
    camera.lookAt(0, 1.1, -14);

    const hemi = new THREE.HemisphereLight(0xbbe6ff, 0x164e63, 0.95);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d4, 2.45);
    sun.position.set(42, 65, 28);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 4;
      sun.shadow.camera.far = 160;
      const d = 28;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
    }
    scene.add(sun);

    // Animated Shader Ocean Surface scrolling smoothly along Z
    const oceanGeo = new THREE.PlaneGeometry(180, 260, isSoftwareGl ? 42 : 76, isSoftwareGl ? 56 : 96);
    oceanGeo.rotateX(-Math.PI / 2);

    const oceanUniforms = {
      uTime: { value: 0 },
      uTravelZ: { value: 0 },
    };

    const oceanMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c638c,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1,
      reflectivity: 0.92,
    });

    oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = oceanUniforms.uTime;
      shader.uniforms.uTravelZ = oceanUniforms.uTravelZ;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uTravelZ;
          varying float vCrest;
          varying float vBeachX;
          `,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          float wz = position.z - uTravelZ;
          float dHx = 0.22 * 0.34 * cos(position.x * 0.22 + uTime * 2.1)
                    - 0.08 * 0.26 * sin(wz * 0.16 + uTime * 2.6 + position.x * 0.08)
                    + 0.34 * 0.11 * cos((position.x + wz) * 0.34 - uTime * 3.1);
          float dHz = -0.16 * 0.26 * sin(wz * 0.16 + uTime * 2.6 + position.x * 0.08)
                    + 0.34 * 0.11 * cos((position.x + wz) * 0.34 - uTime * 3.1);
          objectNormal = normalize(vec3(-dHx, 1.0, -dHz));
          `,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float wzV = position.z - uTravelZ;
          float wave = sin(position.x * 0.22 + uTime * 2.1) * 0.34
                     + cos(wzV * 0.16 + uTime * 2.6 + position.x * 0.08) * 0.26
                     + sin((position.x + wzV) * 0.34 - uTime * 3.1) * 0.11;
          transformed.y += wave;
          vCrest = wave;
          vBeachX = position.x;
          `,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying float vCrest;
          varying float vBeachX;
          `,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 deepCol = vec3(0.04, 0.27, 0.49);
          vec3 midCol = vec3(0.08, 0.50, 0.68);
          vec3 foamCol = vec3(0.95, 0.99, 1.0);
          float shallow = smoothstep(8.0, 26.0, vBeachX);
          vec3 baseWater = mix(deepCol, midCol, clamp(vCrest * 1.1 + 0.42 + shallow * 0.45, 0.0, 1.0));
          float crestFoam = smoothstep(0.32, 0.62, vCrest) * 0.65;
          float shoreFoam = smoothstep(20.0, 26.5, vBeachX) * 0.55;
          diffuseColor.rgb = mix(baseWater, foamCol, clamp(crestFoam + shoreFoam, 0.0, 0.95));
          `,
        );
    };

    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(0, 0, -70);
    oceanMesh.receiveShadow = true;
    scene.add(oceanMesh);

    // Coastal golden sand bank & palm/lighthouse scenic strip scrolling on the east (right) horizon
    const coastGroup = new THREE.Group();
    const sandStrip = new THREE.Mesh(
      new THREE.BoxGeometry(28, 2.2, 260),
      new THREE.MeshStandardMaterial({ color: 0xebd49c, roughness: 0.9 }),
    );
    sandStrip.position.set(36, -0.45, -70);
    coastGroup.add(sandStrip);

    const cliffMat = new THREE.MeshStandardMaterial({ color: 0x9b8262, roughness: 0.92 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.9 });
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72, side: THREE.DoubleSide });
    const coastProps: THREE.Group[] = [];

    for (let i = 0; i < 10; i++) {
      const prop = new THREE.Group();
      const zPos = -i * 22;
      if (i % 4 === 0) {
        // Andalusian white coastal lighthouse
        const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.9, 6.2, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
        base.position.y = 3.1;
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.62, 1.2, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 }));
        stripe.position.y = 3.9;
        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 1.1, 10), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.8 }));
        lantern.position.y = 6.7;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.1, 10), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
        cap.position.y = 7.7;
        prop.add(base, stripe, lantern, cap);
        prop.position.set(32, 0.5, zPos);
      } else {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8 + (i % 3) * 0.6, 1), cliffMat);
        rock.scale.set(1.4, 0.85, 1.2);
        rock.position.set(31 + (i % 2) * 3, 0.4, 0);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.25, 4.4, 8), trunkMat);
        trunk.position.set(27.5, 2.2, 0);
        trunk.rotation.z = 0.14;
        prop.add(rock, trunk);
        for (let f = 0; f < 5; f++) {
          const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.2, 5), frondMat);
          leaf.position.set(27.2, 4.35, 0);
          leaf.rotation.order = 'YXZ';
          leaf.rotation.y = (f / 5) * Math.PI * 2;
          leaf.rotation.x = 1.15;
          prop.add(leaf);
        }
        prop.position.set(0, 0.3, zPos);
      }
      coastGroup.add(prop);
      coastProps.push(prop);
    }
    scene.add(coastGroup);

    // Player 3D Vessel
    const vesselBuilt = createSeaVesselMesh3D(vessel.slug, isSoftwareGl);
    const vesselGroup = vesselBuilt.group;
    vesselGroup.rotation.y = Math.PI; // face forward (-Z)
    vesselGroup.scale.setScalar(vessel.category === 'surf' ? 1.24 : 0.94);
    scene.add(vesselGroup);

    // Mount the actual player avatar standing on top of the surfboard (or riding jetski)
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
      // Hide flat ground shadow disc and floating label while riding close-up
      if (riderRig.group.children[0]) riderRig.group.children[0].visible = false;
      if (riderRig.selfRing) riderRig.selfRing.visible = false;
      riderRig.labelSlot.visible = false;
      // Plant rider feet squarely on top of the surfboard deck (local Y = 0.16, slightly back of center)
      riderRig.group.position.set(0, 0.145, -0.06);
      vesselGroup.add(riderRig.group);
    }

    // Dynamic Spawned Entities (Regatta Rings, Fish, Wave Boost Ramps, Reef Rocks & Patrol Sharks)
    interface RingObj {
      kind: 'ring';
      mesh: THREE.Mesh;
      x: number;
      z: number;
      hit: boolean;
    }
    interface FishObj {
      kind: 'fish';
      mesh: THREE.Group;
      x: number;
      z: number;
      phase: number;
      hit: boolean;
    }
    interface RampObj {
      kind: 'ramp';
      mesh: THREE.Mesh;
      x: number;
      z: number;
      hit: boolean;
    }
    interface HazardObj {
      kind: 'rock' | 'shark';
      group: THREE.Group;
      sharkTail?: THREE.Group;
      x: number;
      z: number;
      driftDir: number;
      hit: boolean;
    }
    type OceanEntity = RingObj | FishObj | RampObj | HazardObj;

    const entitiesGroup = new THREE.Group();
    scene.add(entitiesGroup);
    const entities: OceanEntity[] = [];

    const ringGeo = new THREE.TorusGeometry(1.55, 0.16, 10, 26);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      metalness: 0.65,
      roughness: 0.22,
    });
    const fishBodyGeo = new THREE.CapsuleGeometry(0.24, 0.65, 5, 10);
    const fishMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      metalness: 0.45,
      roughness: 0.18,
      clearcoat: 0.9,
    });
    const rampGeo = new THREE.BoxGeometry(3.4, 0.5, 4.2);
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.85,
      roughness: 0.18,
    });
    const rockGeo = new THREE.DodecahedronGeometry(1.35, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });

    const spawnSegment = (zPos: number) => {
      const roll = Math.random();
      const laneX = (Math.random() - 0.5) * (SEA_HALF_WIDTH * 1.75);
      if (roll < 0.34) {
        const mesh = new THREE.Mesh(ringGeo, ringMat);
        mesh.position.set(laneX, 1.75, zPos);
        entitiesGroup.add(mesh);
        entities.push({ kind: 'ring', mesh, x: laneX, z: zPos, hit: false });
      } else if (roll < 0.56) {
        const fg = new THREE.Group();
        for (let k = -1; k <= 1; k++) {
          const fm = new THREE.Mesh(fishBodyGeo, fishMat);
          fm.rotation.x = Math.PI / 2;
          fm.position.set(k * 0.62, 0, Math.abs(k) * 0.45);
          fg.add(fm);
        }
        fg.position.set(laneX, 1.0, zPos);
        entitiesGroup.add(fg);
        entities.push({ kind: 'fish', mesh: fg, x: laneX, z: zPos, phase: Math.random() * 6, hit: false });
      } else if (roll < 0.72) {
        const ramp = new THREE.Mesh(rampGeo, rampMat);
        ramp.rotation.x = 0.24;
        ramp.position.set(laneX, 0.35, zPos);
        entitiesGroup.add(ramp);
        entities.push({ kind: 'ramp', mesh: ramp, x: laneX, z: zPos, hit: false });
      } else if (roll < 0.87) {
        const rg = new THREE.Group();
        const rMesh = new THREE.Mesh(rockGeo, rockMat);
        rMesh.scale.set(1.1, 0.95, 1.1);
        rMesh.position.y = 0.45;
        rg.add(rMesh);
        rg.position.set(laneX, 0, zPos);
        entitiesGroup.add(rg);
        entities.push({ kind: 'rock', group: rg, x: laneX, z: zPos, driftDir: 0, hit: false });
      } else {
        const sh = createShark3D(isSoftwareGl);
        sh.group.rotation.y = Math.random() > 0.5 ? Math.PI * 0.35 : -Math.PI * 0.35;
        sh.group.position.set(laneX, 0, zPos);
        entitiesGroup.add(sh.group);
        entities.push({
          kind: 'shark',
          group: sh.group,
          sharkTail: sh.tailPivot,
          x: laneX,
          z: zPos,
          driftDir: Math.random() > 0.5 ? 1 : -1,
          hit: false,
        });
      }
    };

    for (let z = -22; z >= -180; z -= 14) {
      spawnSegment(z);
    }

    let nextSpawnDistance = 14;
    let playerX = 0;
    let playerVx = 0;
    let playerJumpY = 0;
    let playerJumpVel = 0;
    let trickSpinAngle = 0;
    let travelZ = 0;
    let elapsed = 0;
    let invulnTimer = 0;
    let boostTimer = 0;
    let comboMsgTimer = 0;
    let comboMsgText = '';
    let rings = 0;
    let fishCaught = 0;
    let tricks = 0;
    let hearts = 3;
    let ended = false;
    let hudSyncAccum = 0;

    const baseFwdSpeed = 24 + vessel.tier * 4.5;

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
    const onResize = () => {
      const r = mount.getBoundingClientRect();
      const w = Math.max(320, r.width || window.innerWidth);
      const h = Math.max(260, r.height || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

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

      const steerDir = (inputRef.current.right ? 1 : 0) - (inputRef.current.left ? 1 : 0);
      const maxLatSpeed = 13.5 + vessel.turnRate * 1.4;
      playerVx = THREE.MathUtils.lerp(playerVx, steerDir * maxLatSpeed, Math.min(1, dt * 8.5));
      playerX = Math.max(-SEA_HALF_WIDTH, Math.min(SEA_HALF_WIDTH, playerX + playerVx * dt));

      const fwdSpeed =
        baseFwdSpeed * (inputRef.current.boost ? 1.24 : 1.0) * (boostTimer > 0 ? 1.28 : 1.0);
      travelZ += fwdSpeed * dt;

      if (inputRef.current.jumpQueued) {
        inputRef.current.jumpQueued = false;
        if (playerJumpY <= 0.08) {
          playerJumpVel = 9.8 * vessel.waveJumpPower;
          trickSpinAngle = Math.PI * 2;
          sfx.tap();
        }
      }

      if (playerJumpY > 0 || playerJumpVel !== 0) {
        playerJumpVel -= 22 * dt;
        playerJumpY += playerJumpVel * dt;
        if (playerJumpY <= 0) {
          if (trickSpinAngle > 0.2) {
            tricks += 1;
            comboMsgText = '¡Salto + Pirueta! +95 pts';
            comboMsgTimer = 1.4;
          }
          playerJumpY = 0;
          playerJumpVel = 0;
          trickSpinAngle = 0;
        } else if (trickSpinAngle > 0) {
          trickSpinAngle = Math.max(0, trickSpinAngle - dt * 6.8);
        }
      }

      oceanUniforms.uTime.value = elapsed;
      oceanUniforms.uTravelZ.value = travelZ;

      const waveY = sampleVoyageWave(playerX, -travelZ, elapsed);
      vesselGroup.position.set(playerX, waveY + 0.02 + playerJumpY, 0);
      vesselGroup.rotation.y = Math.PI + (trickSpinAngle > 0 ? trickSpinAngle : 0);
      vesselGroup.rotation.z = THREE.MathUtils.lerp(
        vesselGroup.rotation.z,
        -playerVx * 0.028,
        Math.min(1, dt * 10),
      );
      vesselGroup.rotation.x =
        playerJumpY > 0.1
          ? Math.min(0.38, playerJumpVel * 0.04)
          : -0.06 + Math.sin(elapsed * 2.8) * 0.04;
      vesselGroup.visible = invulnTimer <= 0 || Math.floor(elapsed * 16) % 2 === 0;
      vesselBuilt.wakeMesh.visible = playerJumpY < 0.22;

      if (riderRig) {
        const carveNorm = Math.max(-1, Math.min(1, playerVx / Math.max(6, maxLatSpeed)));
        riderRig.animateSurf(elapsed, carveNorm, 0, playerJumpY > 0.14);
      }

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, playerX * 0.62, Math.min(1, dt * 6));
      camera.position.y = THREE.MathUtils.lerp(
        camera.position.y,
        5.1 + playerJumpY * 0.35,
        Math.min(1, dt * 5),
      );
      camera.lookAt(playerX * 0.72, 1.0 + playerJumpY * 0.25, -16);

      // Scroll scenic coastline props seamlessly
      for (const cp of coastProps) {
        cp.position.z += fwdSpeed * dt;
        if (cp.position.z > 22) {
          cp.position.z -= 220;
        }
      }

      nextSpawnDistance -= fwdSpeed * dt;
      if (nextSpawnDistance <= 0) {
        nextSpawnDistance = 12 + Math.random() * 5;
        spawnSegment(-185);
      }

      for (let i = entities.length - 1; i >= 0; i--) {
        const ent = entities[i];
        ent.z += fwdSpeed * dt;

        if (ent.kind === 'ring') {
          const wy = sampleVoyageWave(ent.x, ent.z - travelZ, elapsed);
          ent.mesh.position.set(ent.x, wy + 1.7, ent.z);
          ent.mesh.rotation.z = elapsed * 2.1;
          if (!ent.hit && Math.abs(ent.z) < 2.1 && Math.abs(ent.x - playerX) < 2.25) {
            ent.hit = true;
            ent.mesh.visible = false;
            rings += 1;
            boostTimer = 1.6;
            comboMsgText = '¡Aro de Regata! +85 pts';
            comboMsgTimer = 1.3;
            sfx.win();
          }
        } else if (ent.kind === 'fish') {
          const arc = Math.max(0, Math.sin(elapsed * 3.8 + ent.phase)) * 2.6;
          ent.mesh.position.set(ent.x, arc + 0.1, ent.z);
          ent.mesh.rotation.z = Math.cos(elapsed * 3.8 + ent.phase) * 0.6;
          if (!ent.hit && Math.abs(ent.z) < 2.0 && Math.abs(ent.x - playerX) < 2.1) {
            ent.hit = true;
            ent.mesh.visible = false;
            fishCaught += 1;
            comboMsgText = '¡Cardumen capturado! +110 pts';
            comboMsgTimer = 1.3;
            sfx.coin();
          }
        } else if (ent.kind === 'ramp') {
          const wy = sampleVoyageWave(ent.x, ent.z - travelZ, elapsed);
          ent.mesh.position.set(ent.x, wy + 0.28, ent.z);
          if (!ent.hit && Math.abs(ent.z) < 2.4 && Math.abs(ent.x - playerX) < 2.4 && playerJumpY < 1.2) {
            ent.hit = true;
            playerJumpVel = 12.6 * vessel.waveJumpPower;
            trickSpinAngle = Math.PI * 2;
            boostTimer = 1.4;
            comboMsgText = '¡Rampa de Ola! ¡Salto épico!';
            comboMsgTimer = 1.5;
            sfx.tap();
          }
        } else {
          const wy = sampleVoyageWave(ent.x, ent.z - travelZ, elapsed);
          if (ent.kind === 'shark') {
            ent.x += ent.driftDir * 4.2 * dt;
            if (ent.x > SEA_HALF_WIDTH || ent.x < -SEA_HALF_WIDTH) ent.driftDir *= -1;
            if (ent.sharkTail) ent.sharkTail.rotation.y = Math.sin(elapsed * 10) * 0.36;
            ent.group.position.set(ent.x, wy - 0.05, ent.z);
          } else {
            ent.group.position.set(ent.x, wy - 0.12, ent.z);
          }

          if (
            !ent.hit &&
            invulnTimer <= 0 &&
            Math.abs(ent.z) < 1.9 &&
            Math.abs(ent.x - playerX) < 1.85 &&
            playerJumpY < 1.35
          ) {
            ent.hit = true;
            // Boats/JetSkis resist sharks slightly better, rocks always damage unless jumped
            const protectedByHull = ent.kind === 'shark' && vessel.sharkImmune;
            if (protectedByHull) {
              tricks += 1;
              comboMsgText = '¡Casco blindado ahuyenta al tiburón!';
              comboMsgTimer = 1.4;
              sfx.tap();
            } else {
              hearts = Math.max(0, hearts - 1);
              invulnTimer = 1.6;
              comboMsgText = ent.kind === 'shark' ? '🦈 ¡Tiburón! -1 ❤️' : '🪨 ¡Arrecife! -1 ❤️';
              comboMsgTimer = 1.6;
              sfx.lose();
              if (hearts <= 0) {
                finishVoyage();
                return;
              }
            }
          }
        }

        if (ent.z > 14) {
          const obj = 'group' in ent ? ent.group : ent.mesh;
          entitiesGroup.remove(obj);
          disposeObject3D(obj);
          entities.splice(i, 1);
        }
      }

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
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      disposeObject3D(scene);
      envMap.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [vessel.slug, vessel.category, vessel.tier, vessel.turnRate, vessel.waveJumpPower, vessel.sharkImmune, shirtColor, hatStyle]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col select-none overflow-hidden">
      <div ref={mountRef} className="w-full h-full relative flex-1" />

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

        {/* Active Vessel & Combo Callout (left-aligned to keep center clear) */}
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
