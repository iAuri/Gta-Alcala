import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Anchor,
  Compass,
  Heart,
  Radio,
  Skull,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { createStudioRenderer, disposeObject3D } from '../game/threeShared.ts';
import {
  ABYSS_RARITY_META,
  SUBMARINE_DAILY_CAP,
  SUBMARINE_MAX_DEPTH,
  SUBMARINE_MAX_DIVE_SECONDS,
  SUBMARINE_MIN_DEPTH,
  SUBMARINE_SCARE_CHANCE,
  getAbyssZoneForDepth,
  rollAbyssSpeciesForDepth,
  type AbyssSpeciesDef,
  type SubmarineCaptureResponse,
  type SubmarineStartResponse,
} from '../shared/submarine.ts';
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

interface CreatureParts {
  group: THREE.Group;
  tailPivot?: THREE.Object3D;
  jawPivot?: THREE.Object3D;
  lureNode?: THREE.Object3D;
  tentacles: THREE.Object3D[];
  bodyMats: THREE.MeshStandardMaterial[];
}

function makeSoftParticleTexture(colorInner: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, colorInner);
  g.addColorStop(0.4, 'rgba(200,220,240,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeRivetedMetalTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const s = 256;
  const col = document.createElement('canvas');
  col.width = s;
  col.height = s;
  const ctx = col.getContext('2d')!;
  ctx.fillStyle = '#181c20';
  ctx.fillRect(0, 0, s, s);

  const bmp = document.createElement('canvas');
  bmp.width = s;
  bmp.height = s;
  const bctx = bmp.getContext('2d')!;
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, s, s);

  let seed = 409;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Scratched oxidized rust & pressure grime patches
  for (let i = 0; i < 420; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 1 + rnd() * 6;
    ctx.fillStyle = rnd() > 0.72 ? `rgba(88,42,24,${0.12 + rnd() * 0.2})` : `rgba(8,12,16,${0.18 + rnd() * 0.22})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    bctx.fillStyle = `rgba(${100 + Math.floor(rnd() * 60)},${100 + Math.floor(rnd() * 60)},${100 + Math.floor(rnd() * 60)},0.25)`;
    bctx.fillRect(x, y, r * 2, 1);
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(bmp);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function makeGaugeTexture(title: string, danger = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0e1114';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = danger ? '#7f1d1d' : '#78350f';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = danger ? '#ef4444' : '#f59e0b';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
    ctx.lineTo(64 + Math.cos(a) * 47, 64 + Math.sin(a) * 47);
    ctx.stroke();
  }
  ctx.fillStyle = danger ? '#fca5a5' : '#fde68a';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(title, 64, 96);
  // Needle
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64 + Math.cos(Math.PI * 1.35) * 34, 64 + Math.sin(Math.PI * 1.35) * 34);
  ctx.stroke();
  ctx.fillStyle = '#d4d4d8';
  ctx.beginPath();
  ctx.arc(64, 64, 5, 0, Math.PI * 2);
  ctx.fill();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Multi-part macabre 3D creature builder for each abyssal archetype.
 * Never returns bare spheres or flat boxes — every species features sculpted fins,
 * fangs, glowing lures, eyes, or articulated undulating tentacles.
 */
function buildAbyssCreature3D(species: AbyssSpeciesDef, isSoftwareGl: boolean): CreatureParts {
  const group = new THREE.Group();
  const bodyColor = new THREE.Color(species.bodyColor);
  const glowColor = new THREE.Color(species.glowColor);
  const bodyMats: THREE.MeshStandardMaterial[] = [];
  const tentacles: THREE.Object3D[] = [];

  const mainMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: species.archetype === 'isopod' ? 0.52 : 0.34,
    metalness: 0.14,
  });
  bodyMats.push(mainMat);

  const bellyMat = new THREE.MeshStandardMaterial({
    color: bodyColor.clone().lerp(new THREE.Color(0x94a3b8), 0.36),
    roughness: 0.48,
    metalness: 0.08,
  });
  bodyMats.push(bellyMat);

  const toothMat = new THREE.MeshStandardMaterial({
    color: 0xe5e0d3,
    roughness: 0.25,
    metalness: 0.08,
  });

  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: species.archetype === 'kraken' ? 0xfacc15 : 0xe2e8f0,
    emissive: species.archetype === 'kraken' ? 0xdc2626 : glowColor,
    emissiveIntensity: 1.65,
    roughness: 0.12,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });

  let tailPivot: THREE.Object3D | undefined;
  let jawPivot: THREE.Object3D | undefined;
  let lureNode: THREE.Object3D | undefined;

  if (species.archetype === 'angler') {
    // PEZ LINTERNA ABISAL: swollen obsidian cranium, glowing illicium lure, needle-tooth jaws
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), mainMat);
    body.scale.set(0.92, 0.94, 1.24);
    group.add(body);

    // Hunched scarred back ridge
    for (let i = 0; i < 4; i++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34 - i * 0.04, 5), toothMat);
      spine.position.set(0, 0.62 - i * 0.06, 0.24 - i * 0.25);
      spine.rotation.x = -0.35;
      group.add(spine);
    }

    // Hollow milky dead eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeGlowMat);
      eye.position.set(side * 0.36, 0.28, 0.56);
      group.add(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.22), mainMat);
      brow.position.set(side * 0.38, 0.38, 0.56);
      brow.rotation.z = side * -0.3;
      group.add(brow);
    }

    // Gaping lower jaw packed with translucent pale needle fangs
    const jp = new THREE.Group();
    jp.position.set(0, -0.18, 0.35);
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.11, 8, 14, Math.PI), mainMat);
    jaw.rotation.x = Math.PI / 2 - 0.18;
    jaw.rotation.z = Math.PI;
    jp.add(jaw);
    for (let i = -3; i <= 3; i++) {
      const ang = (i / 3.4) * 1.1;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.26 + (i === 0 ? 0.06 : 0), 5), toothMat);
      tooth.position.set(Math.sin(ang) * 0.4, 0.14, Math.cos(ang) * 0.4 - 0.04);
      tooth.rotation.x = -0.25;
      jp.add(tooth);
    }
    group.add(jp);
    jawPivot = jp;

    // Upper needle fangs
    for (let i = -3; i <= 3; i++) {
      const ang = (i / 3.4) * 1.1;
      const ut = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.22, 5), toothMat);
      ut.position.set(Math.sin(ang) * 0.42, -0.02, 0.58 + Math.cos(ang) * 0.2);
      ut.rotation.x = Math.PI + 0.18;
      group.add(ut);
    }

    // Iconic curving glowing lantern lure stalk (illicium + esca)
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.56, 0.15),
      new THREE.Vector3(0, 1.05, 0.38),
      new THREE.Vector3(0, 0.92, 0.98),
      new THREE.Vector3(0, 0.46, 1.24),
    ]);
    const stalk = new THREE.Mesh(new THREE.TubeGeometry(stalkCurve, 14, 0.028, 6, false), mainMat);
    group.add(stalk);

    const escaGroup = new THREE.Group();
    escaGroup.position.set(0, 0.42, 1.25);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), glowMat);
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    escaGroup.add(bulb, halo);
    if (!isSoftwareGl) {
      const pLight = new THREE.PointLight(glowColor.getHex(), 2.2, 6.5, 2);
      escaGroup.add(pLight);
    }
    group.add(escaGroup);
    lureNode = escaGroup;

    // Pectoral & tail fins
    for (const side of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.54, 4), bellyMat);
      pec.scale.set(0.22, 1, 0.85);
      pec.position.set(side * 0.68, -0.05, 0.02);
      pec.rotation.z = side * -1.15;
      group.add(pec);
    }
    const tp = new THREE.Group();
    tp.position.set(0, 0, -0.82);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.78, 4), bellyMat);
    tail.rotation.x = Math.PI / 2;
    tail.scale.set(0.25, 1, 1.0);
    tail.position.z = -0.3;
    tp.add(tail);
    group.add(tp);
    tailPivot = tp;
  } else if (species.archetype === 'kraken') {
    // PULPO KRAKEN ABISAL: colossal scarred mantle, sulfur slit eyes, 8 articulated undulating tentacles!
    const mantle = new THREE.Mesh(new THREE.SphereGeometry(0.92, 18, 14), mainMat);
    mantle.scale.set(0.88, 1.38, 1.05);
    mantle.position.set(0, 0.55, -0.18);
    mantle.rotation.x = -0.22;
    group.add(mantle);

    // Side mantle ear-flaps & ridge scars
    for (const side of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 5), bellyMat);
      flap.scale.set(0.25, 1, 0.9);
      flap.position.set(side * 0.78, 0.82, -0.45);
      flap.rotation.z = side * -1.1;
      flap.rotation.x = -0.4;
      group.add(flap);

      // Haunting slit amber-crimson eyes
      const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), eyeGlowMat);
      eyeSocket.scale.set(0.9, 0.7, 0.9);
      eyeSocket.position.set(side * 0.46, 0.08, 0.66);
      group.add(eyeSocket);

      const pupil = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.28, 0.08),
        new THREE.MeshBasicMaterial({ color: 0x050203 }),
      );
      pupil.position.set(side * 0.48, 0.08, 0.84);
      group.add(pupil);
    }

    // 8 writhing multi-segment tentacles with pale underside suckers
    const suckerMat = new THREE.MeshStandardMaterial({ color: 0xb08b8d, roughness: 0.62 });
    for (let t = 0; t < 8; t++) {
      const ang = (t / 8) * Math.PI * 2;
      const root = new THREE.Group();
      root.position.set(Math.cos(ang) * 0.48, -0.22, Math.sin(ang) * 0.36 + 0.1);
      root.userData.baseAngle = ang;
      root.userData.phase = t * 0.85;

      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.95, 8), mainMat);
      seg1.position.set(Math.cos(ang) * 0.2, -0.42, Math.sin(ang) * 0.15 + 0.16);
      seg1.rotation.z = Math.cos(ang) * 0.42;
      seg1.rotation.x = -0.35 + Math.sin(ang) * 0.25;
      root.add(seg1);

      const tip = new THREE.Group();
      tip.position.set(Math.cos(ang) * 0.38, -0.84, Math.sin(ang) * 0.28 + 0.32);
      const seg2 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.15, 7), mainMat);
      seg2.rotation.x = Math.PI + 0.32;
      seg2.position.set(Math.cos(ang) * 0.18, -0.48, 0.22);
      tip.add(seg2);

      // Glowing bioluminescent veins/suckers
      for (let s = 0; s < 3; s++) {
        const sk = new THREE.Mesh(new THREE.SphereGeometry(0.055 - s * 0.01, 6, 5), s === 0 ? glowMat : suckerMat);
        sk.position.set(0, -0.18 - s * 0.24, 0.09);
        tip.add(sk);
      }
      root.add(tip);
      group.add(root);
      tentacles.push(root);
    }
    lureNode = mantle;
  } else if (species.archetype === 'ghost_jelly') {
    // MEDUSA ESPECTRO: translucent fluted violet bell + glowing inner core + trailing tendrils
    const bellMat = new THREE.MeshPhysicalMaterial({
      color: bodyColor,
      emissive: glowColor,
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0.68,
      roughness: 0.18,
      clearcoat: 0.8,
      side: THREE.DoubleSide,
    });
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), bellMat);
    bell.scale.set(1.05, 0.92, 1.05);
    group.add(bell);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), glowMat);
    core.position.y = 0.25;
    group.add(core);
    lureNode = bell;
    for (let t = 0; t < 7; t++) {
      const a = (t / 7) * Math.PI * 2;
      const root = new THREE.Group();
      root.position.set(Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.42);
      root.userData.phase = t * 0.9;
      const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.9, 5), bellMat);
      tendril.rotation.x = Math.PI;
      tendril.position.y = -0.95;
      root.add(tendril);
      group.add(root);
      tentacles.push(root);
    }
  } else if (species.archetype === 'vampire_squid') {
    // CALAMAR VAMPIRO: crimson cloak membrane, ice-blue glowing eyes, barbed dark arms
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.35, 10), mainMat);
    body.rotation.x = -Math.PI * 0.35;
    body.position.set(0, 0.25, -0.2);
    group.add(body);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 4), glowMat);
      ear.scale.set(0.25, 1, 0.8);
      ear.position.set(side * 0.45, 0.62, -0.35);
      ear.rotation.z = side * -1.1;
      group.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.2,
      }));
      eye.position.set(side * 0.32, 0.05, 0.45);
      group.add(eye);
    }
    for (let t = 0; t < 6; t++) {
      const a = (t / 6) * Math.PI * 2;
      const root = new THREE.Group();
      root.position.set(Math.cos(a) * 0.34, -0.15, Math.sin(a) * 0.28 + 0.16);
      root.userData.phase = t * 1.1;
      const arm = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.15, 6), mainMat);
      arm.rotation.x = Math.PI + 0.32;
      arm.position.set(Math.cos(a) * 0.24, -0.45, 0.18);
      root.add(arm);
      group.add(root);
      tentacles.push(root);
    }
  } else if (species.archetype === 'viperfish' || species.archetype === 'gulper_eel') {
    const isGulper = species.archetype === 'gulper_eel';
    const head = new THREE.Mesh(new THREE.SphereGeometry(isGulper ? 0.62 : 0.36, 12, 10), mainMat);
    head.scale.set(0.85, isGulper ? 0.82 : 0.9, 1.45);
    head.position.set(0, 0, 0.35);
    group.add(head);

    // Underside glowing photophores
    for (let p = 0; p < 5; p++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), glowMat);
      dot.position.set(0, -0.22 + (p === 4 ? 0.1 : 0), 0.55 - p * 0.45);
      group.add(dot);
    }
    // Needle fangs
    const jp = new THREE.Group();
    jp.position.set(0, -0.12, 0.52);
    for (let i = -2; i <= 2; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.026, isGulper ? 0.22 : 0.34, 4), toothMat);
      f.position.set(i * 0.13, 0.12, 0.32);
      jp.add(f);
    }
    group.add(jp);
    jawPivot = jp;

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), eyeGlowMat);
      eye.position.set(side * 0.24, 0.2, 0.72);
      group.add(eye);
    }

    // Serpentine whip tail
    const tp = new THREE.Group();
    tp.position.set(0, 0, -0.25);
    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 1.15, 8), mainMat);
    seg1.rotation.x = Math.PI / 2;
    seg1.position.z = -0.52;
    const seg2 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.45, 6), mainMat);
    seg2.rotation.x = -Math.PI / 2;
    seg2.position.z = -1.78;
    const lureTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), glowMat);
    lureTip.position.z = -2.42;
    tp.add(seg1, seg2, lureTip);
    group.add(tp);
    tailPivot = tp;
  } else if (species.archetype === 'goblin_shark') {
    // TIBURÓN DUENDE: corpse-pink elongated blade snout + protruding skeletal jaws
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), mainMat);
    body.scale.set(0.75, 0.72, 2.1);
    group.add(body);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.15, 4), bellyMat);
    snout.scale.set(1.1, 0.34, 1);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.16, 1.38);
    group.add(snout);

    const jp = new THREE.Group();
    jp.position.set(0, -0.18, 0.78);
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 6, 12, Math.PI), toothMat);
    jaw.rotation.x = Math.PI / 2;
    jp.add(jaw);
    group.add(jp);
    jawPivot = jp;

    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.68, 4), mainMat);
    dorsal.scale.set(0.24, 1, 0.9);
    dorsal.position.set(0, 0.56, -0.12);
    group.add(dorsal);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), eyeGlowMat);
      eye.position.set(side * 0.28, 0.14, 0.76);
      group.add(eye);
      const pec = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 4), bellyMat);
      pec.scale.set(0.24, 1, 0.85);
      pec.position.set(side * 0.48, -0.18, 0.22);
      pec.rotation.z = side * -1.1;
      group.add(pec);
    }

    const tp = new THREE.Group();
    tp.position.set(0, 0, -1.05);
    const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.25, 4), mainMat);
    tailFin.scale.set(0.2, 1, 0.95);
    tailFin.rotation.x = -Math.PI / 2 + 0.35;
    tailFin.position.set(0, 0.22, -0.52);
    tp.add(tailFin);
    group.add(tp);
    tailPivot = tp;
  } else if (species.archetype === 'isopod') {
    // ISÓPODO DEL FANGO: armored overlapping bone plates + dark bead eyes
    for (let i = 0; i < 6; i++) {
      const w = 0.55 - Math.abs(i - 2.5) * 0.08;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(w, w * 1.05, 0.24, 10, 1, false, 0, Math.PI), mainMat);
      plate.rotation.z = Math.PI / 2;
      plate.rotation.y = Math.PI / 2;
      plate.position.set(0, -0.04, 0.58 - i * 0.24);
      group.add(plate);
    }
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), eyeGlowMat);
      eye.position.set(side * 0.28, 0.14, 0.65);
      group.add(eye);
      for (let l = 0; l < 3; l++) {
        const leg = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.42, 4), toothMat);
        leg.position.set(side * 0.46, -0.18, 0.32 - l * 0.34);
        leg.rotation.z = side * -1.15;
        group.add(leg);
      }
    }
  } else {
    // PEZ HACHA PÁLIDO: blade-like silver-bone silhouette with glowing ventral belly lights
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), mainMat);
    body.scale.set(0.28, 1.05, 1.18);
    group.add(body);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), eyeGlowMat);
      eye.position.set(side * 0.15, 0.24, 0.42);
      group.add(eye);
    }
    for (let g = 0; g < 5; g++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), glowMat);
      p.position.set(0, -0.45, 0.36 - g * 0.18);
      group.add(p);
    }
    const tp = new THREE.Group();
    tp.position.set(0, 0, -0.56);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 4), bellyMat);
    tail.rotation.x = Math.PI / 2;
    tail.scale.set(0.18, 1, 0.9);
    tail.position.z = -0.25;
    tp.add(tail);
    group.add(tp);
    tailPivot = tp;
  }

  group.scale.setScalar(species.scale);
  return { group, tailPivot, jawPivot, lureNode, tentacles, bodyMats };
}

/**
 * Unmistakable spiky abyssal bomb-fish (puffer mine) that explodes if harpooned.
 */
function buildBombFish3D(): CreatureParts {
  const group = new THREE.Group();
  const bodyMats: THREE.MeshStandardMaterial[] = [];

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x261d1c,
    roughness: 0.45,
    metalness: 0.55,
  });
  bodyMats.push(shellMat);

  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xef4444,
    emissiveIntensity: 2.35,
    roughness: 0.18,
  });
  bodyMats.push(glowMat);

  const spineMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    roughness: 0.35,
    metalness: 0.25,
  });

  // Swollen mine-puffer spherical hull
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), shellMat);
  group.add(body);

  // Glowing pulsing equatorial detonation bands
  const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.045, 8, 22), glowMat);
  band1.rotation.x = Math.PI / 2;
  const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.036, 8, 22), glowMat);
  group.add(band1, band2);

  // Radiating sharp bone/iron spikes
  const spikeGeo = new THREE.ConeGeometry(0.085, 0.46, 5);
  const dirs = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0],
    [0.7, 0, 0.7], [-0.7, 0, 0.7], [0.7, 0, -0.7], [-0.7, 0, -0.7],
    [0, 0.7, 0.7], [0, -0.7, 0.7], [0, 0.7, -0.7], [0, -0.7, -0.7],
  ];
  const up = new THREE.Vector3(0, 1, 0);
  for (const [dx, dy, dz] of dirs) {
    const v = new THREE.Vector3(dx, dy, dz).normalize();
    const spike = new THREE.Mesh(spikeGeo, spineMat);
    spike.position.copy(v).multiplyScalar(0.84);
    spike.quaternion.setFromUnitVectors(up, v);
    group.add(spike);
  }

  // Angry glowing ember eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), glowMat);
    eye.position.set(side * 0.28, 0.22, 0.62);
    group.add(eye);
  }

  // Small fluttering warning tail fin
  const tp = new THREE.Group();
  tp.position.set(0, 0, -0.74);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 4), shellMat);
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(0.25, 1, 0.9);
  tp.add(tail);
  group.add(tp);

  group.scale.setScalar(1.06);
  return { group, tailPivot: tp, lureNode: band1, tentacles: [], bodyMats };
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

/**
 * Venomous abyssal Pez Pincho (spiky lion/urchin dread-fish) that shreds 1 hull life if harpooned.
 */
function buildSpikeFish3D(): CreatureParts {
  const group = new THREE.Group();
  const bodyMats: THREE.MeshStandardMaterial[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x241633,
    roughness: 0.42,
    metalness: 0.25,
  });
  bodyMats.push(bodyMat);

  const venomMat = new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    emissive: 0x65a30d,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });
  bodyMats.push(venomMat);

  const quillMat = new THREE.MeshStandardMaterial({
    color: 0xddd6fe,
    roughness: 0.28,
    metalness: 0.15,
  });

  // Tapered armored thorny fish torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.64, 14, 12), bodyMat);
  body.scale.set(0.84, 1.02, 1.24);
  group.add(body);

  // Glowing toxic dorsal warning stripe ring
  const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.042, 7, 18), venomMat);
  ridge.rotation.y = Math.PI / 2;
  ridge.scale.set(1.22, 1.02, 1.0);
  group.add(ridge);

  // Long wicked venomous radiating spines (clearly sharper & longer than bomb fish)
  const quillGeo = new THREE.ConeGeometry(0.06, 0.92, 5);
  const up = new THREE.Vector3(0, 1, 0);
  const quillDirs = [
    [0, 1, 0.2], [0, 1, -0.3], [0, 0.85, 0.65], [0, 0.85, -0.65],
    [0, -1, 0.1], [0, -0.85, -0.5],
    [1, 0.55, 0.15], [-1, 0.55, 0.15], [1, -0.5, 0.2], [-1, -0.5, 0.2],
    [1, 0.15, -0.55], [-1, 0.15, -0.55], [0.95, 0.1, 0.55], [-0.95, 0.1, 0.55],
    [0.55, 0.85, -0.2], [-0.55, 0.85, -0.2], [0.6, -0.75, -0.25], [-0.6, -0.75, -0.25],
  ];
  for (const [dx, dy, dz] of quillDirs) {
    const v = new THREE.Vector3(dx, dy, dz).normalize();
    const quill = new THREE.Mesh(quillGeo, quillMat);
    quill.position.copy(v).multiplyScalar(0.95);
    quill.quaternion.setFromUnitVectors(up, v);
    group.add(quill);

    // Venomous lime glowing barb tip
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), venomMat);
    tip.position.copy(v).multiplyScalar(1.38);
    group.add(tip);
  }

  // Piercing sickly lime eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), venomMat);
    eye.position.set(side * 0.29, 0.2, 0.62);
    group.add(eye);
  }

  // Forked spiky tail fin
  const tp = new THREE.Group();
  tp.position.set(0, 0, -0.82);
  const tailTop = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.58, 4), bodyMat);
  tailTop.rotation.set(Math.PI * 0.62, 0, 0);
  tailTop.position.set(0, 0.16, -0.18);
  const tailBot = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 4), bodyMat);
  tailBot.rotation.set(Math.PI * 0.38, 0, 0);
  tailBot.position.set(0, -0.14, -0.16);
  tp.add(tailTop, tailBot);
  group.add(tp);

  group.scale.setScalar(1.04);
  return { group, tailPivot: tp, lureNode: ridge, tentacles: [], bodyMats };
}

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
  const sonarTriggerRef = useRef(0);
  const bannerIdRef = useRef(1);

  // Hide the bottom control hint automatically after 5 seconds of play
  useEffect(() => {
    const t = window.setTimeout(() => setShowHint(false), 5000);
    return () => window.clearTimeout(t);
  }, []);

  // Auto-hide bomb blast warning after 2.1s
  useEffect(() => {
    if (!blastWarning) return;
    const t = window.setTimeout(() => setBlastWarning(null), 2100);
    return () => window.clearTimeout(t);
  }, [blastWarning]);

  // Start server-authoritative dive session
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

  // Auto-hide catch banner after 2.6s
  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), 2600);
    return () => window.clearTimeout(t);
  }, [banner]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const rect = mount.getBoundingClientRect();
    const width = Math.max(320, rect.width || window.innerWidth);
    const height = Math.max(260, rect.height || window.innerHeight);

    const studio = createStudioRenderer(mount);
    const { renderer, isSoftwareGl } = studio;
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x051018);
    const fog = new THREE.FogExp2(0x06151f, 0.025);
    scene.fog = fog;

    // Subtle darkened metallic environment reflection for cockpit rivets & harpoon rail
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.24;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 95);
    camera.position.set(0, 0, 0);

    // Abyssal ambient + eerie dim overhead fill
    const hemi = new THREE.HemisphereLight(0x1e3a4c, 0x090509, 0.55);
    scene.add(hemi);

    // Twin submarine bow floodlights cutting straight through murky darkness
    const spotL = new THREE.SpotLight(0xcceeff, 8.5, 42, Math.PI * 0.24, 0.72, 1.35);
    spotL.position.set(-1.6, -0.35, -0.8);
    spotL.target.position.set(-0.6, -0.1, -18);
    const spotR = new THREE.SpotLight(0xcceeff, 8.5, 42, Math.PI * 0.24, 0.72, 1.35);
    spotR.position.set(1.6, -0.35, -0.8);
    spotR.target.position.set(0.6, -0.1, -18);
    scene.add(spotL, spotL.target, spotR, spotR.target);

    // Dim crimson emergency cockpit strobe (flashes on jump scares & Kraken!)
    const alarmLight = new THREE.PointLight(0xdc2626, 0.35, 10, 2);
    alarmLight.position.set(0, 1.05, -0.6);
    scene.add(alarmLight);

    // Subtle volumetric-feel floodlight dust cones
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coneGeo = new THREE.ConeGeometry(4.2, 22, 16, 1, true);
    coneGeo.translate(0, -11, 0);
    coneGeo.rotateX(Math.PI / 2);
    for (const sx of [-1.7, 1.7]) {
      const cMesh = new THREE.Mesh(coneGeo, coneMat);
      cMesh.position.set(sx, -0.45, -1.2);
      cMesh.rotation.y = sx > 0 ? 0.08 : -0.08;
      scene.add(cMesh);
    }

    // ------------------------------------------------------------------
    // Heavy Riveted Submarine Cockpit Frame + Gauges + Bow Harpoon Turret
    // ------------------------------------------------------------------
    const metalTex = makeRivetedMetalTexture();
    const hullMat = new THREE.MeshStandardMaterial({
      map: metalTex.map,
      bumpMap: metalTex.bumpMap,
      bumpScale: 0.025,
      color: 0x3b4148,
      roughness: 0.56,
      metalness: 0.78,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0x9c7238,
      roughness: 0.35,
      metalness: 0.85,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.28,
      metalness: 0.9,
    });

    const cockpitGroup = new THREE.Group();
    camera.add(cockpitGroup);
    scene.add(camera);

    // Recessed circular bathyscaphe viewport ring
    const frameOuter = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.38, 12, 32), hullMat);
    frameOuter.position.set(0, 0, -1.75);
    frameOuter.scale.set(1.38, 0.98, 1.0);
    cockpitGroup.add(frameOuter);

    const brassTrim = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.06, 10, 32), brassMat);
    brassTrim.position.set(0, 0, -1.68);
    brassTrim.scale.set(1.38, 0.98, 1.0);
    cockpitGroup.add(brassTrim);

    // Heavy iron bolts/rivets encircling the porthole
    const rivetGeo = new THREE.CylinderGeometry(0.042, 0.048, 0.06, 6);
    rivetGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rMesh = new THREE.Mesh(rivetGeo, brassMat);
      rMesh.position.set(Math.cos(a) * 2.52, Math.sin(a) * 1.78, -1.42);
      cockpitGroup.add(rMesh);
    }

    // Left/right cockpit brass pressure gauges
    const gaugeDepth = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 18),
      new THREE.MeshBasicMaterial({ map: makeGaugeTexture('PROF.') }),
    );
    gaugeDepth.position.set(-1.38, -0.78, -1.35);
    gaugeDepth.rotation.y = 0.25;
    cockpitGroup.add(gaugeDepth);

    const gaugeHull = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 18),
      new THREE.MeshBasicMaterial({ map: makeGaugeTexture('CASCO', true) }),
    );
    gaugeHull.position.set(1.38, -0.78, -1.35);
    gaugeHull.rotation.y = -0.25;
    cockpitGroup.add(gaugeHull);

    // Bow-mounted Articulated Pneumatic Harpoon Turret
    const turretBase = new THREE.Group();
    turretBase.position.set(0, -0.92, -1.45);
    cockpitGroup.add(turretBase);

    const mountRing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.18, 12), hullMat);
    turretBase.add(mountRing);

    const turretAim = new THREE.Group();
    turretAim.position.set(0, 0.14, 0);
    turretBase.add(turretAim);

    const gunSlide = new THREE.Group();
    turretAim.add(gunSlide);

    // Twin launcher rails + pressurized barrel + winch drum
    for (const side of [-0.11, 0.11]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.065, 1.35), steelMat);
      rail.position.set(side, 0, -0.58);
      gunSlide.add(rail);
    }
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.72, 10), brassMat);
    canister.rotation.x = Math.PI / 2;
    canister.position.set(0, -0.09, -0.42);
    gunSlide.add(canister);

    const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10), steelMat);
    winch.rotation.z = Math.PI / 2;
    winch.position.set(0, -0.1, -0.05);
    gunSlide.add(winch);

    // Loaded spear preview sitting on rail when ready
    const loadedSpear = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.35, 8), steelMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = -0.68;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.24, 4), new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.94,
      roughness: 0.16,
    }));
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -1.42;
    const barbL = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.18, 4), steelMat);
    barbL.position.set(-0.04, 0, -1.25);
    barbL.rotation.z = 0.65;
    barbL.rotation.x = Math.PI / 2 + 0.35;
    const barbR = barbL.clone();
    barbR.position.x = 0.04;
    barbR.rotation.z = -0.65;
    loadedSpear.add(shaft, tip, barbL, barbR);
    gunSlide.add(loadedSpear);

    // Flying Harpoon Projectile + Dynamic Tethered Braided Cable (brighter so travel out & back reads sharply)
    const flyingSpear = loadedSpear.clone();
    const flyGlowTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.068, 0.28, 6),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
    );
    flyGlowTip.rotation.x = -Math.PI / 2;
    flyGlowTip.position.z = -1.44;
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
    // Abyssal Environment: Trench Canyon Pillars, Bleached Ribs & Marine Snow
    // ------------------------------------------------------------------
    const wallRockMat = new THREE.MeshStandardMaterial({
      color: 0x161d24,
      roughness: 0.92,
      metalness: 0.08,
    });
    const pillarGeo = new THREE.DodecahedronGeometry(3.4, 1);
    const pillarCount = isSoftwareGl ? 28 : 42;
    const pillarInst = new THREE.InstancedMesh(pillarGeo, wallRockMat, pillarCount);
    const pillarSeeds: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pillarCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      pillarSeeds.push({
        x: side * (11.5 + Math.random() * 9),
        y: -26 + Math.random() * 56,
        z: -6 - Math.random() * 32,
        sx: 1.4 + Math.random() * 1.4,
        sy: 1.6 + Math.random() * 2.2,
        sz: 1.3 + Math.random() * 1.4,
        ry: Math.random() * Math.PI * 2,
      });
    }
    scene.add(pillarInst);

    // Occasional eerie bleached whale ribcage drifting silently up past the porthole
    const ribGroup = new THREE.Group();
    const boneMat = new THREE.MeshStandardMaterial({ color: 0x6e6a60, roughness: 0.85, metalness: 0.05 });
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.22, 7, 18, Math.PI * 0.85), boneMat);
      rib.position.set(0, -r * 1.8, -18 - r * 0.8);
      rib.rotation.z = Math.PI * 0.58;
      rib.rotation.y = 0.22;
      ribGroup.add(rib);
    }
    ribGroup.position.set(-4.5, -18, 0);
    scene.add(ribGroup);

    // Rising marine snow / dead plankton dust particles
    const snowCount = isSoftwareGl ? 140 : 280;
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 32;
      snowPos[i * 3 + 1] = (Math.random() - 0.5) * 28;
      snowPos[i * 3 + 2] = -2.2 - Math.random() * 28;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      map: makeSoftParticleTexture('rgba(186,230,253,0.85)'),
      size: 0.24,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    scene.add(snowPoints);

    // Hit / Ink / Blood-Ichor burst particles pool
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
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 }),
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

    // Expanding underwater shockwave sphere for bomb fish detonations
    const shockwaves: { mesh: THREE.Mesh; life: number; maxLife: number }[] = [];
    const shockGeo = new THREE.SphereGeometry(0.55, 16, 12);
    const spawnShockwave = (pos: THREE.Vector3) => {
      const m = new THREE.Mesh(
        shockGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0.72,
          wireframe: false,
        }),
      );
      m.position.copy(pos);
      scene.add(m);
      shockwaves.push({ mesh: m, life: 0, maxLife: 0.52 });
    };

    // ------------------------------------------------------------------
    // 5% Jump Scare Foreground Rig (giant Kraken eye/tentacle OR Angler lunge!)
    // ------------------------------------------------------------------
    const scareGroup = new THREE.Group();
    scareGroup.visible = false;
    scareGroup.position.set(0, 0, -1.9);
    const scareEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xef4444, emissiveIntensity: 1.9 }),
    );
    scareEye.position.set(0.15, 0.08, -0.35);
    const scarePupil = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.35, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x030203 }),
    );
    scarePupil.position.set(0.15, 0.08, 0.58);
    const scareTent = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 3.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x260912, roughness: 0.4 }),
    );
    scareTent.rotation.z = -1.12;
    scareTent.position.set(-0.6, -0.25, 0.2);
    scareGroup.add(scareEye, scarePupil, scareTent);
    cockpitGroup.add(scareGroup);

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

    let elapsed = 0;
    let spawnTimer = 0.8;
    let scareTimer = 0;
    let scareCooldown = 8;
    let blastTimer = 0;
    let creakTimer = 9;
    let sonarActiveTimer = 0;
    let sonarCdTimer = 0;
    let hudAccum = 0;
    let isGameOver = false;

    const triggerJumpScare = () => {
      scareTimer = 0.92;
      scareCooldown = 14;
      scareGroup.visible = true;
      sfx.subScare();
      setHud((prev) => ({ ...prev, scareFlash: true }));
    };

    const spawnCreature = (depthMeters: number, forceBomb = false) => {
      // Exact 5% jump scare roll on encounter spawn when off cooldown
      if (!forceBomb && scareCooldown <= 0 && Math.random() < SUBMARINE_SCARE_CHANCE) {
        triggerJumpScare();
      }
      // Both Pez Bomba & Pez Pincho increase steadily as you descend deeper into the abyss
      const depthNorm = Math.max(0, Math.min(1, (depthMeters - SUBMARINE_MIN_DEPTH) / (SUBMARINE_MAX_DEPTH - SUBMARINE_MIN_DEPTH)));
      const activeHazards = creatures.filter((c) => !c.dead && c.hazardKind !== 'none').length;
      const maxHazards = Math.min(4, 2 + Math.floor(depthNorm * 2.5));
      const bombChance = 0.1 + depthNorm * 0.26; // 10% shallow -> 36% deep
      const spikeChance = 0.06 + depthNorm * 0.24; // 6% shallow -> 30% deep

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
          ? buildBombFish3D()
          : hazardKind === 'spike'
            ? buildSpikeFish3D()
            : buildAbyssCreature3D(sp, isSoftwareGl);
      const fromRight = Math.random() < 0.5;
      const z = -9.5 - Math.random() * 11.5;
      const baseY = (Math.random() - 0.5) * 4.8;
      const x = fromRight ? 13.5 : -13.5;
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
      if (harpoonState !== 'ready' || isGameOver) return;
      harpoonState = 'firing';
      recoilAmount = 0.28;
      loadedSpear.visible = false;
      flyingSpear.visible = true;
      cableLine.visible = true;

      raycaster.setFromCamera(aimNdc, camera);
      const hitPt = raycaster.ray.intersectPlane(aimPlane, aimTarget) ?? raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 12);
      const muzzleWorld = new THREE.Vector3(0, -0.78, -2.4);
      camera.localToWorld(muzzleWorld);
      harpoonPos.copy(muzzleWorld);
      harpoonDir.copy(hitPt).sub(muzzleWorld).normalize();
      harpoonVel.copy(harpoonDir).multiplyScalar(28);
      harpoonDistance = 0;

      flyingSpear.position.copy(harpoonPos);
      flyingSpear.lookAt(harpoonPos.clone().add(harpoonDir));
      flyingSpear.rotateY(Math.PI);
      sfx.harpoonFire();
      setHud((prev) => ({ ...prev, harpoonReady: false }));
    };

    // Input Listeners (Mouse + Mobile Touch Aim & Shoot + Space / Sonar R)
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
      updateAimFromClient(e.clientX, e.clientY);
      fireHarpoon();
    };
    const onKeyDown = (e: KeyboardEvent) => {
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
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    mount.addEventListener('pointermove', onPointerMove);
    mount.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);

    // Pre-spawn two initial twilight creatures right away so the abyss feels alive
    spawnCreature(SUBMARINE_MIN_DEPTH + 40);
    spawnCreature(SUBMARINE_MIN_DEPTH + 100);

    let destroyed = false;
    let rafId: number | null = null;
    let swTimerId: number | null = null;
    let lastNow = performance.now();
    const tmpVec = new THREE.Vector3();
    const tmpMuzzle = new THREE.Vector3();
    const fogTargetColor = new THREE.Color();
    const hemiTargetColor = new THREE.Color();

    const tick = () => {
      if (destroyed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;

      // Gradual continuous descent from 80m -> 1,450m!
      const diveT = Math.min(1, elapsed / SUBMARINE_MAX_DIVE_SECONDS);
      const depth = SUBMARINE_MIN_DEPTH + diveT * (SUBMARINE_MAX_DEPTH - SUBMARINE_MIN_DEPTH);
      const zone = getAbyssZoneForDepth(depth);

      // Shift fog & lighting progressively darker & more macabre as depth drops
      fogTargetColor.set(zone.fogColorHex);
      fog.color.lerp(fogTargetColor, dt * 0.9);
      scene.background = fog.color;
      fog.density = 0.022 + diveT * 0.017;
      hemiTargetColor.set(zone.ambientHex);
      hemi.color.lerp(hemiTargetColor, dt * 0.9);

      // Subtle submarine hull buoyancy sway + jump scare tremor
      if (scareCooldown > 0) scareCooldown -= dt;
      let shakeX = 0;
      let shakeY = 0;
      if (scareTimer > 0) {
        scareTimer -= dt;
        const intense = Math.min(1, scareTimer * 1.6);
        shakeX = (Math.random() - 0.5) * 0.14 * intense;
        shakeY = (Math.random() - 0.5) * 0.14 * intense;
        scareGroup.position.z = THREE.MathUtils.lerp(scareGroup.position.z, -1.65, dt * 12);
        scareGroup.rotation.z = Math.sin(elapsed * 22) * 0.09;
        alarmLight.intensity = Math.sin(elapsed * 38) > 0 ? 7.5 : 0.4;
        if (scareTimer <= 0) {
          scareGroup.visible = false;
          setHud((prev) => ({ ...prev, scareFlash: false }));
        }
      } else {
        scareGroup.position.z = -3.4;
        alarmLight.intensity = depth > 850 ? 0.8 + Math.sin(elapsed * 2.2) * 0.45 : 0.3;
      }
      if (blastTimer > 0) {
        blastTimer -= dt;
        const bt = Math.min(1, blastTimer * 1.8);
        shakeX += (Math.random() - 0.5) * 0.24 * bt;
        shakeY += (Math.random() - 0.5) * 0.24 * bt;
        alarmLight.intensity = Math.max(alarmLight.intensity, 6.5 * bt);
        if (blastTimer <= 0) {
          setHud((prev) => ({ ...prev, blastFlash: false }));
        }
      }
      camera.position.set(
        Math.sin(elapsed * 0.65) * 0.08 + shakeX,
        Math.cos(elapsed * 0.9) * 0.055 + shakeY,
        0,
      );
      camera.rotation.z = Math.sin(elapsed * 0.52) * 0.012;

      // Ambient distant metal hull groans
      creakTimer -= dt;
      if (creakTimer <= 0) {
        creakTimer = 11 + Math.random() * 11;
        sfx.subCreak();
      }

      // Sonar trigger from UI button
      if (sonarTriggerRef.current > 0) {
        sonarTriggerRef.current = 0;
        if (sonarCdTimer <= 0) {
          sonarActiveTimer = 2.6;
          sonarCdTimer = 5.5;
          sfx.sonarPing();
        }
      }
      if (sonarActiveTimer > 0) sonarActiveTimer -= dt;
      if (sonarCdTimer > 0) sonarCdTimer = Math.max(0, sonarCdTimer - dt);

      // Smoothly swivel bow harpoon turret toward crosshair
      raycaster.setFromCamera(aimNdc, camera);
      const aimPt = raycaster.ray.intersectPlane(aimPlane, aimTarget) ?? aimTarget;
      turretAim.lookAt(aimPt);
      recoilAmount = THREE.MathUtils.lerp(recoilAmount, 0, Math.min(1, dt * 10));
      gunSlide.position.z = recoilAmount;

      // Scroll canyon pillars & ribcage upward to convey steady descent into the abyss
      const sinkSpeed = 1.65 + diveT * 0.95;
      for (let i = 0; i < pillarCount; i++) {
        const p = pillarSeeds[i];
        p.y += sinkSpeed * dt;
        if (p.y > 28) {
          p.y = -28;
          p.z = -6 - Math.random() * 32;
        }
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0.2, p.ry + elapsed * 0.02, 0.1);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        pillarInst.setMatrixAt(i, dummy.matrix);
      }
      pillarInst.instanceMatrix.needsUpdate = true;

      ribGroup.position.y += sinkSpeed * 0.85 * dt;
      if (ribGroup.position.y > 24) {
        ribGroup.position.y = -22;
        ribGroup.position.x = (Math.random() - 0.5) * 9;
      }

      // Rise marine snow particles upward past glass
      const sArr = (snowGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < snowCount; i++) {
        sArr[i * 3 + 1] += sinkSpeed * 1.4 * dt;
        sArr[i * 3] += Math.sin(elapsed * 0.7 + i) * 0.16 * dt;
        if (sArr[i * 3 + 1] > 14) {
          sArr[i * 3 + 1] = -14;
        }
      }
      snowGeo.attributes.position.needsUpdate = true;

      // Spawn creatures
      spawnTimer -= dt;
      const maxAlive = isSoftwareGl ? 4 : 6;
      if (spawnTimer <= 0 && creatures.length < maxAlive) {
        spawnCreature(depth);
        const depthNormSp = Math.max(0, Math.min(1, (depth - SUBMARINE_MIN_DEPTH) / (SUBMARINE_MAX_DEPTH - SUBMARINE_MIN_DEPTH)));
        spawnTimer = Math.max(1.25, 2.2 - depthNormSp * 0.65) + Math.random() * 1.4;
      }

      // Update Harpoon Projectile & Dynamic Braided Tether Cable
      tmpMuzzle.set(0, -0.78, -2.1);
      camera.localToWorld(tmpMuzzle);
      if (harpoonState === 'firing') {
        harpoonPos.addScaledVector(harpoonVel, dt);
        harpoonDistance += harpoonVel.length() * dt;
        flyingSpear.position.copy(harpoonPos);

        // Collision check against active creatures & bomb fish
        for (const c of creatures) {
          if (c.dead || c.reelingIn) continue;
          const dist = harpoonPos.distanceTo(c.parts.group.position);
          if (dist <= c.radius + 0.52) {
            harpoonState = 'reeling';
            if (c.isBomb) {
              // BOMB FISH / SPIKE FISH HIT: destroys hazard, costs 1 hull life (out of 2!)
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
              if (nextLives <= 0) {
                isGameOver = true;
              }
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
              // Recoil knockback when wounding tougher prey (Pez Linterna, Kraken!)
              c.x -= c.dir * 0.8;
            }
            break;
          }
        }
        if (harpoonDistance > 25) {
          harpoonState = 'reeling';
        }
      } else if (harpoonState === 'reeling') {
        tmpVec.copy(tmpMuzzle).sub(harpoonPos);
        const d = tmpVec.length();
        const reelSpeed = hookedCreature ? 19 : 34;
        if (d < 0.9) {
          harpoonState = 'ready';
          flyingSpear.visible = false;
          cableLine.visible = false;
          loadedSpear.visible = true;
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
          flyingSpear.lookAt(tmpMuzzle);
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

      // Animate & Update Active Creatures + Reticle Hover Detection
      let hoverLabel = '';
      let hoverBomb = false;
      for (let i = creatures.length - 1; i >= 0; i--) {
        const c = creatures[i];
        if (c.dead) {
          creatures.splice(i, 1);
          continue;
        }
        if (!c.reelingIn) {
          c.x += c.dir * c.species.speed * 2.4 * dt;
          c.y = c.baseY + Math.sin(elapsed * 1.45 + c.phase) * 0.85;
          c.parts.group.position.set(c.x, c.y, c.z);

          if (c.isBomb) {
            c.parts.group.rotation.z = Math.sin(elapsed * 2.2 + c.phase) * 0.25;
            if (c.parts.lureNode) {
              const pulse = 1 + Math.sin(elapsed * 7.5 + c.phase) * 0.06;
              c.parts.lureNode.scale.setScalar(pulse);
            }
          } else if (c.hitFlash > 0) {
            c.hitFlash -= dt;
            for (const m of c.parts.bodyMats) m.emissive.setHex(0xef4444);
          } else {
            for (const m of c.parts.bodyMats) {
              m.emissive.setHex(sonarActiveTimer > 0 ? 0x06b6d4 : 0x000000);
              m.emissiveIntensity = sonarActiveTimer > 0 ? 0.55 : 0;
            }
          }

          // Animate creature tails, jaws, glowing lure bob, and Kraken tentacles!
          if (c.parts.tailPivot) {
            c.parts.tailPivot.rotation.y = Math.sin(elapsed * 5.2 + c.phase) * 0.38;
          }
          if (c.parts.jawPivot) {
            c.parts.jawPivot.rotation.x = Math.max(0, Math.sin(elapsed * 2.8 + c.phase)) * 0.36;
          }
          if (!c.isBomb && c.parts.lureNode) {
            c.parts.lureNode.position.y =
              c.species.archetype === 'ghost_jelly'
                ? Math.sin(elapsed * 2.6 + c.phase) * 0.14
                : 0.42 + Math.sin(elapsed * 4.0 + c.phase) * 0.08;
          }
          for (const t of c.parts.tentacles) {
            const ph = (t.userData.phase as number) ?? 0;
            t.rotation.x = Math.sin(elapsed * 3.1 + ph) * 0.28;
            t.rotation.z = Math.cos(elapsed * 2.4 + ph) * 0.24;
          }

          // Check tiny dot proximity for subtle target tooltip
          raycaster.setFromCamera(aimNdc, camera);
          if (raycaster.ray.distanceToPoint(c.parts.group.position) < c.radius + 0.52) {
            if (c.isBomb) {
              hoverLabel = c.hazardKind === 'spike' ? '⚠ Pez Pincho' : '⚠ Pez Bomba';
              hoverBomb = true;
            } else {
              hoverLabel = `${c.species.name} (${c.hp}/${c.maxHp})`;
              hoverBomb = false;
            }
          }

          if (Math.abs(c.x) > 16.5) {
            scene.remove(c.parts.group);
            disposeObject3D(c.parts.group);
            creatures.splice(i, 1);
          }
        }
      }

      // Update Burst Particles & Bomb Shockwaves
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

      hudAccum += dt;
      if (hudAccum >= 0.12) {
        hudAccum = 0;
        setTargetName(hoverLabel);
        setTargetIsBomb(hoverBomb);
        setHud((prev) => ({
          ...prev,
          depth: Math.round(depth),
          zoneName: zone.name,
          sonarCooldown: Math.ceil(sonarCdTimer),
        }));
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
      mount.removeEventListener('pointermove', onPointerMove);
      mount.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      disposeObject3D(scene);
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
        className="relative flex-1 w-full h-full cursor-crosshair touch-none"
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

      {/* Minimal Precision Dot Reticle (never blocks harpoon flight or fish view) */}
      {!hud.gameOver && (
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

      {/* Top Solid HUD — left stats vs right controls + right-aligned catches (zero overlap with Emerger!) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1.5 min-w-0">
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

            {/* 2 Hull Lives */}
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
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="pointer-events-auto flex items-center gap-1.5">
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
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 rounded-lg bg-rose-950/95 hover:bg-rose-900 border border-rose-500/70 px-2.5 py-1.5 text-[11px] font-bold text-rose-100 shadow-lg cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Emerger</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/95 border border-slate-700 px-2.5 py-1 text-slate-200 text-[11px] font-bold shadow-lg">
            <Skull className="w-3.5 h-3.5 text-rose-400" />
            <span>{hud.catches} capturas</span>
          </div>
        </div>
      </div>

      {/* Right-Side Stacked Notifications (keeps center viewport clear while harpooning) */}
      {(blastWarning || banner) && !hud.gameOver && (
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

      {/* Error Toast */}
      {errorMsg && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 rounded-lg bg-rose-950 border border-rose-500 px-4 py-2 text-xs font-bold text-rose-100">
          {errorMsg}
        </div>
      )}

      {/* Bottom Compact Control Hint — automatically fades out after 5 seconds */}
      {showHint && !hud.gameOver && (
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
