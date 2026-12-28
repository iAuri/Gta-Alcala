import * as THREE from 'three';
import {
  LIVESTOCK_PARCELS,
  LIVESTOCK_ZONE_BOUNDS,
  MERCADONA_AGRO_DOCK,
  PASEO_GANADERO_CENTER_X,
  type LivestockParcelSpec,
  type LivestockParcelSummary,
  type LivestockSpeciesId,
  type ProducingFacilityId,
} from '../shared/livestock.ts';
import { LANDMARKS } from '../shared/constants.ts';
import type { PropertyInfo } from '../shared/types.ts';
import {
  WORLD_SCALE,
  to3DX,
  to3DZ,
  type PropertyVisualHandles,
} from './alcalaModels3D.ts';
import type { ProceduralTextures } from './threeShared.ts';

export interface LivestockBoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

type AnimalBehaviorMode = 'walk' | 'graze' | 'drink' | 'rest';

export interface AnimatedAnimalRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  legs: THREE.Object3D[];
  tailPivot?: THREE.Object3D;
  kind: 'cow' | 'calf' | 'hen' | 'chick' | 'pig' | 'piglet' | 'sheep' | 'lamb' | 'goat' | 'kid';
  speciesId: LivestockSpeciesId;
  parcelSlug: string;
  parcelWorldX: number;
  parcelWorldZ: number;
  penCenterX: number;
  penCenterZ: number;
  penHalfW: number;
  penHalfD: number;
  drinkLocalX?: number;
  drinkLocalZ?: number;
  curX: number;
  curZ: number;
  curYaw: number;
  targetX: number;
  targetZ: number;
  mode: AnimalBehaviorMode;
  modeTimer: number;
  restFactor: number;
  headYaw: number;
  phase: number;
  speed: number;
  randState: number;
}

interface SharedMaterials {
  cobbleMat: THREE.MeshStandardMaterial;
  graniteKerbMat: THREE.MeshStandardMaterial;
  concreteMat: THREE.MeshStandardMaterial;
  gravelMat: THREE.MeshStandardMaterial;
  soilMat: THREE.MeshStandardMaterial;
  mudMat: THREE.MeshStandardMaterial;
  pastureMat: THREE.MeshStandardMaterial;
  whitePlasterMat: THREE.MeshStandardMaterial;
  creamPlasterMat: THREE.MeshStandardMaterial;
  stoneBaseMat: THREE.MeshStandardMaterial;
  terracottaMat: THREE.MeshStandardMaterial;
  woodDarkMat: THREE.MeshStandardMaterial;
  woodPostMat: THREE.MeshStandardMaterial;
  barnRedMat: THREE.MeshStandardMaterial;
  galvSteelMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  darkIronMat: THREE.MeshStandardMaterial;
  wireMeshMat: THREE.MeshStandardMaterial;
  strawMat: THREE.MeshStandardMaterial;
  waterCleanMat: THREE.MeshStandardMaterial;
  waterLowMat: THREE.MeshStandardMaterial;
  tractorGreenMat: THREE.MeshStandardMaterial;
  tireRubberMat: THREE.MeshStandardMaterial;
  cabGlassMat: THREE.MeshPhysicalMaterial;
  solarMat: THREE.MeshStandardMaterial;
  mercadonaGreenMat: THREE.MeshStandardMaterial;
  mercadonaCreamMat: THREE.MeshStandardMaterial;
  // Animal PBR Materials
  cowHideMat: THREE.MeshStandardMaterial;
  cowDarkHeadMat: THREE.MeshStandardMaterial;
  cowMuzzleMat: THREE.MeshStandardMaterial;
  cowHornMat: THREE.MeshStandardMaterial;
  cowUdderMat: THREE.MeshStandardMaterial;
  hoofMat: THREE.MeshStandardMaterial;
  eyeGlossMat: THREE.MeshStandardMaterial;
  eyeScleraMat: THREE.MeshStandardMaterial;
  henFeatherMat: THREE.MeshStandardMaterial;
  henDarkWingMat: THREE.MeshStandardMaterial;
  henRedMat: THREE.MeshStandardMaterial;
  beakShankMat: THREE.MeshStandardMaterial;
  chickDownMat: THREE.MeshStandardMaterial;
  pigPinkMat: THREE.MeshStandardMaterial;
  pigIberianMat: THREE.MeshStandardMaterial;
  pigSnoutMat: THREE.MeshStandardMaterial;
  sheepWoolMat: THREE.MeshStandardMaterial;
  sheepFaceMat: THREE.MeshStandardMaterial;
  goatCoatMat: THREE.MeshStandardMaterial;
  goatBeardMat: THREE.MeshStandardMaterial;
  leafOliveMat: THREE.MeshStandardMaterial;
  leafOakMat: THREE.MeshStandardMaterial;
  lockGoldMat: THREE.MeshStandardMaterial;
}

interface SharedAnimalGeometries {
  cowTorso: THREE.BufferGeometry;
  cowNeck: THREE.BufferGeometry;
  cowSkull: THREE.BufferGeometry;
  cowMuzzle: THREE.BufferGeometry;
  cowEar: THREE.BufferGeometry;
  cowHorn: THREE.BufferGeometry;
  cowUpperLeg: THREE.BufferGeometry;
  cowLowerLeg: THREE.BufferGeometry;
  cowHoof: THREE.BufferGeometry;
  cowUdder: THREE.BufferGeometry;
  cowTeat: THREE.BufferGeometry;
  cowTailShaft: THREE.BufferGeometry;
  cowTailTuft: THREE.BufferGeometry;
  eyeBall: THREE.BufferGeometry;
  eyeSclera: THREE.BufferGeometry;
  henBody: THREE.BufferGeometry;
  henWing: THREE.BufferGeometry;
  henTail: THREE.BufferGeometry;
  henNeck: THREE.BufferGeometry;
  henHead: THREE.BufferGeometry;
  henBeak: THREE.BufferGeometry;
  henComb: THREE.BufferGeometry;
  henWattle: THREE.BufferGeometry;
  henLeg: THREE.BufferGeometry;
  henFoot: THREE.BufferGeometry;
  pigTorso: THREE.BufferGeometry;
  pigHead: THREE.BufferGeometry;
  pigSnout: THREE.BufferGeometry;
  pigEar: THREE.BufferGeometry;
  pigLeg: THREE.BufferGeometry;
  pigHoof: THREE.BufferGeometry;
  pigTail: THREE.BufferGeometry;
  sheepBody: THREE.BufferGeometry;
  woolPuff: THREE.BufferGeometry;
  sheepHead: THREE.BufferGeometry;
  sheepMuzzle: THREE.BufferGeometry;
  sheepEar: THREE.BufferGeometry;
  sheepLeg: THREE.BufferGeometry;
  goatBody: THREE.BufferGeometry;
  goatNeck: THREE.BufferGeometry;
  goatHead: THREE.BufferGeometry;
  goatHorn: THREE.BufferGeometry;
  goatBeard: THREE.BufferGeometry;
  goatLeg: THREE.BufferGeometry;
  goatTail: THREE.BufferGeometry;
}

let cachedMats: SharedMaterials | null = null;
let cachedGeos: SharedAnimalGeometries | null = null;
const cachedSignTextures = new Map<string, THREE.CanvasTexture>();

function seededRand(seed: number) {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nextRigRand(rig: AnimatedAnimalRig): number {
  rig.randState = (rig.randState + 0x6d2b79f5) | 0;
  let t = Math.imul(rig.randState ^ (rig.randState >>> 15), 1 | rig.randState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function getAnimalGeometries(): SharedAnimalGeometries {
  if (cachedGeos) return cachedGeos;

  // Sculpted Lathe torso for Holstein Cow (length ~1.48m along Y before rotating to +Z)
  const cowProfile = [
    new THREE.Vector2(0.02, -0.74),
    new THREE.Vector2(0.24, -0.68),
    new THREE.Vector2(0.36, -0.45),
    new THREE.Vector2(0.42, -0.1),
    new THREE.Vector2(0.41, 0.25),
    new THREE.Vector2(0.36, 0.56),
    new THREE.Vector2(0.22, 0.72),
    new THREE.Vector2(0.02, 0.76),
  ];
  const cowTorso = new THREE.LatheGeometry(cowProfile, 16);
  cowTorso.rotateX(Math.PI / 2);
  cowTorso.scale(0.92, 1.06, 1.0);

  const cowNeck = new THREE.CylinderGeometry(0.14, 0.23, 0.44, 12);
  const cowSkull = new THREE.SphereGeometry(0.22, 12, 10);
  cowSkull.scale(0.88, 0.94, 1.28);
  const cowMuzzle = new THREE.SphereGeometry(0.14, 10, 8);
  cowMuzzle.scale(1.06, 0.76, 1.15);
  const cowEar = new THREE.SphereGeometry(0.085, 8, 6);
  cowEar.scale(1.45, 0.42, 0.72);
  const cowHorn = new THREE.ConeGeometry(0.036, 0.22, 8);
  const cowUpperLeg = new THREE.CylinderGeometry(0.072, 0.052, 0.34, 8);
  const cowLowerLeg = new THREE.CylinderGeometry(0.048, 0.04, 0.32, 8);
  const cowHoof = new THREE.CylinderGeometry(0.046, 0.056, 0.07, 8);
  const cowUdder = new THREE.SphereGeometry(0.18, 12, 8);
  cowUdder.scale(0.98, 0.7, 1.12);
  const cowTeat = new THREE.CylinderGeometry(0.015, 0.01, 0.065, 6);
  const cowTailShaft = new THREE.CylinderGeometry(0.022, 0.014, 0.56, 6);
  const cowTailTuft = new THREE.ConeGeometry(0.042, 0.14, 7);

  const eyeBall = new THREE.SphereGeometry(0.022, 8, 6);
  const eyeSclera = new THREE.SphereGeometry(0.027, 8, 6);

  // Hen geometries
  const henProfile = [
    new THREE.Vector2(0.01, -0.22),
    new THREE.Vector2(0.1, -0.18),
    new THREE.Vector2(0.165, -0.04),
    new THREE.Vector2(0.175, 0.08),
    new THREE.Vector2(0.125, 0.18),
    new THREE.Vector2(0.02, 0.22),
  ];
  const henBody = new THREE.LatheGeometry(henProfile, 12);
  henBody.rotateX(Math.PI / 2);
  henBody.scale(0.88, 0.96, 1.0);
  const henWing = new THREE.SphereGeometry(0.11, 8, 6);
  henWing.scale(0.32, 0.78, 1.45);
  const henTail = new THREE.ConeGeometry(0.09, 0.2, 6);
  henTail.scale(0.45, 1.0, 1.1);
  const henNeck = new THREE.CylinderGeometry(0.048, 0.08, 0.15, 8);
  const henHead = new THREE.SphereGeometry(0.072, 10, 8);
  const henBeak = new THREE.ConeGeometry(0.026, 0.085, 6);
  henBeak.rotateX(Math.PI / 2);
  const henComb = new THREE.SphereGeometry(0.04, 8, 6);
  henComb.scale(0.35, 0.95, 1.4);
  const henWattle = new THREE.SphereGeometry(0.022, 6, 6);
  henWattle.scale(0.55, 1.25, 0.75);
  const henLeg = new THREE.CylinderGeometry(0.014, 0.012, 0.16, 6);
  const henFoot = new THREE.BoxGeometry(0.055, 0.016, 0.075);

  // Pig geometries
  const pigProfile = [
    new THREE.Vector2(0.02, -0.48),
    new THREE.Vector2(0.24, -0.42),
    new THREE.Vector2(0.31, -0.15),
    new THREE.Vector2(0.315, 0.15),
    new THREE.Vector2(0.27, 0.4),
    new THREE.Vector2(0.02, 0.47),
  ];
  const pigTorso = new THREE.LatheGeometry(pigProfile, 14);
  pigTorso.rotateX(Math.PI / 2);
  pigTorso.scale(0.94, 0.96, 1.0);
  const pigHead = new THREE.SphereGeometry(0.21, 12, 10);
  pigHead.scale(0.95, 0.9, 1.12);
  const pigSnout = new THREE.CylinderGeometry(0.088, 0.105, 0.11, 10);
  pigSnout.rotateX(Math.PI / 2);
  const pigEar = new THREE.SphereGeometry(0.075, 8, 6);
  pigEar.scale(0.42, 1.2, 0.85);
  const pigLeg = new THREE.CylinderGeometry(0.055, 0.038, 0.3, 8);
  const pigHoof = new THREE.CylinderGeometry(0.038, 0.044, 0.05, 8);
  const pigTail = new THREE.TorusGeometry(0.045, 0.014, 6, 12, Math.PI * 1.6);

  // Sheep & Goat geometries
  const sheepBody = new THREE.SphereGeometry(0.34, 12, 10);
  sheepBody.scale(0.9, 0.86, 1.38);
  const woolPuff = new THREE.IcosahedronGeometry(0.21, 1);
  const sheepHead = new THREE.SphereGeometry(0.15, 10, 8);
  sheepHead.scale(0.84, 0.88, 1.26);
  const sheepMuzzle = new THREE.SphereGeometry(0.095, 8, 6);
  sheepMuzzle.scale(0.92, 0.78, 1.12);
  const sheepEar = new THREE.SphereGeometry(0.06, 8, 6);
  sheepEar.scale(1.4, 0.38, 0.65);
  const sheepLeg = new THREE.CylinderGeometry(0.042, 0.028, 0.4, 8);

  const goatProfile = [
    new THREE.Vector2(0.02, -0.44),
    new THREE.Vector2(0.19, -0.38),
    new THREE.Vector2(0.25, -0.05),
    new THREE.Vector2(0.24, 0.24),
    new THREE.Vector2(0.18, 0.42),
    new THREE.Vector2(0.02, 0.46),
  ];
  const goatBody = new THREE.LatheGeometry(goatProfile, 12);
  goatBody.rotateX(Math.PI / 2);
  goatBody.scale(0.86, 1.04, 1.0);
  const goatNeck = new THREE.CylinderGeometry(0.09, 0.14, 0.32, 8);
  const goatHead = new THREE.SphereGeometry(0.13, 10, 8);
  goatHead.scale(0.78, 0.85, 1.34);
  const goatHorn = new THREE.ConeGeometry(0.026, 0.24, 7);
  const goatBeard = new THREE.ConeGeometry(0.036, 0.13, 6);
  const goatLeg = new THREE.CylinderGeometry(0.042, 0.026, 0.42, 8);
  const goatTail = new THREE.ConeGeometry(0.035, 0.14, 6);

  cachedGeos = {
    cowTorso,
    cowNeck,
    cowSkull,
    cowMuzzle,
    cowEar,
    cowHorn,
    cowUpperLeg,
    cowLowerLeg,
    cowHoof,
    cowUdder,
    cowTeat,
    cowTailShaft,
    cowTailTuft,
    eyeBall,
    eyeSclera,
    henBody,
    henWing,
    henTail,
    henNeck,
    henHead,
    henBeak,
    henComb,
    henWattle,
    henLeg,
    henFoot,
    pigTorso,
    pigHead,
    pigSnout,
    pigEar,
    pigLeg,
    pigHoof,
    pigTail,
    sheepBody,
    woolPuff,
    sheepHead,
    sheepMuzzle,
    sheepEar,
    sheepLeg,
    goatBody,
    goatNeck,
    goatHead,
    goatHorn,
    goatBeard,
    goatLeg,
    goatTail,
  };
  return cachedGeos;
}

function getLivestockMaterials(textures: ProceduralTextures): SharedMaterials {
  if (cachedMats) return cachedMats;

  const cobbleTex = makeCanvasTexture(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#8b8378';
      ctx.fillRect(0, 0, 256, 256);
      const rand = seededRand(9182);
      for (let row = 0; row < 8; row++) {
        const y = row * 32;
        const offset = (row % 2) * 16;
        for (let col = -1; col < 8; col++) {
          const x = col * 32 + offset;
          const v = 135 + Math.floor(rand() * 38);
          ctx.fillStyle = `rgb(${v + 8}, ${v}, ${v - 10})`;
          ctx.fillRect(x + 2, y + 2, 28, 28);
          ctx.fillStyle = 'rgba(255,250,240,0.14)';
          ctx.fillRect(x + 3, y + 3, 26, 4);
        }
      }
    },
    3,
    18,
  );

  const gravelTex = makeCanvasTexture(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#a4957e';
      ctx.fillRect(0, 0, 256, 256);
      const rand = seededRand(5521);
      for (let i = 0; i < 1600; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const r = 1 + rand() * 2.8;
        const g = 135 + Math.floor(rand() * 55);
        ctx.fillStyle = `rgb(${g + 12}, ${g + 4}, ${g - 12})`;
        ctx.fillRect(x, y, r, r);
      }
    },
    4,
    4,
  );

  const soilTex = makeCanvasTexture(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#6f533a';
      ctx.fillRect(0, 0, 256, 256);
      const rand = seededRand(7741);
      for (let i = 0; i < 1400; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const s = 1.5 + rand() * 4;
        const b = 82 + Math.floor(rand() * 45);
        ctx.fillStyle = `rgb(${b + 24}, ${b + 4}, ${b - 18})`;
        ctx.fillRect(x, y, s, s);
      }
    },
    3,
    3,
  );

  const strawTex = makeCanvasTexture(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = '#d4aa4f';
      ctx.fillRect(0, 0, 128, 128);
      const rand = seededRand(3319);
      for (let i = 0; i < 240; i++) {
        ctx.strokeStyle = rand() > 0.5 ? '#e6c36c' : '#b4872d';
        ctx.lineWidth = 1.2;
        const x = rand() * 128;
        const y = rand() * 128;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 26, y + (rand() - 0.5) * 14);
        ctx.stroke();
      }
    },
    2,
    2,
  );

  const galvTex = makeCanvasTexture(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = '#adb7c2';
      ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 8) {
        ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(60,72,86,0.16)';
        ctx.fillRect(0, y, 128, 3);
      }
    },
    2,
    4,
  );

  const pastureTex = makeCanvasTexture(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#62833a';
      ctx.fillRect(0, 0, 256, 256);
      const rand = seededRand(6123);
      for (let i = 0; i < 1200; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        ctx.fillStyle = rand() > 0.45 ? 'rgba(130,162,72,0.4)' : 'rgba(66,98,38,0.4)';
        ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
      }
    },
    5,
    4,
  );

  // Procedural PBR animal textures
  const holsteinTex = makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#f3efe8';
    ctx.fillRect(0, 0, 256, 256);
    const rand = seededRand(1041);
    ctx.fillStyle = '#1e1b18';
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      const cx = rand() * 256;
      const cy = rand() * 256;
      const rx = 20 + rand() * 36;
      const ry = 16 + rand() * 32;
      ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // subtle hair grain
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(40,35,30,0.08)';
      ctx.fillRect(rand() * 256, rand() * 256, 1.5, 4);
    }
  });

  const henFeatherTex = makeCanvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#b96733';
    ctx.fillRect(0, 0, 128, 128);
    const rand = seededRand(2042);
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 12; col++) {
        ctx.fillStyle = rand() > 0.35 ? '#cf7b42' : '#964c22';
        ctx.beginPath();
        ctx.arc(col * 11 + (row % 2) * 5, row * 8, 6, 0, Math.PI);
        ctx.fill();
      }
    }
  });

  const sheepWoolTex = makeCanvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#eae4d7';
    ctx.fillRect(0, 0, 128, 128);
    const rand = seededRand(3043);
    for (let i = 0; i < 360; i++) {
      ctx.strokeStyle = rand() > 0.4 ? '#f6f2ea' : '#cfc6b4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rand() * 128, rand() * 128, 3 + rand() * 4, 0, Math.PI * 1.5);
      ctx.stroke();
    }
  });

  const goatCoatTex = makeCanvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#8b5d3b';
    ctx.fillRect(0, 0, 128, 128);
    const rand = seededRand(4044);
    ctx.fillStyle = '#efe5d6';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * 128, rand() * 128, 12 + rand() * 20, 10 + rand() * 18, rand() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  cachedMats = {
    cobbleMat: new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.88, metalness: 0.04 }),
    graniteKerbMat: new THREE.MeshStandardMaterial({ color: 0xb7afa3, roughness: 0.82 }),
    concreteMat: new THREE.MeshStandardMaterial({ color: 0xc5bfb3, map: textures.townStone, roughness: 0.9 }),
    gravelMat: new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 0.94 }),
    soilMat: new THREE.MeshStandardMaterial({ map: soilTex, roughness: 0.96 }),
    mudMat: new THREE.MeshStandardMaterial({ color: 0x4c3623, roughness: 0.65, metalness: 0.05 }),
    pastureMat: new THREE.MeshStandardMaterial({ map: pastureTex, roughness: 0.92 }),
    whitePlasterMat: new THREE.MeshStandardMaterial({ color: 0xf4efe6, map: textures.stucco, bumpMap: textures.stuccoBump, bumpScale: 0.04, roughness: 0.86 }),
    creamPlasterMat: new THREE.MeshStandardMaterial({ color: 0xe9dec8, map: textures.stucco, bumpMap: textures.stuccoBump, bumpScale: 0.04, roughness: 0.84 }),
    stoneBaseMat: new THREE.MeshStandardMaterial({ color: 0x8f8576, map: textures.townStone, bumpMap: textures.townStoneBump, bumpScale: 0.05, roughness: 0.9 }),
    terracottaMat: new THREE.MeshStandardMaterial({ color: 0xc2613d, map: textures.terracotta, bumpMap: textures.terracottaBump, bumpScale: 0.06, roughness: 0.78 }),
    woodDarkMat: new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.88 }),
    woodPostMat: new THREE.MeshStandardMaterial({ color: 0x865934, roughness: 0.86 }),
    barnRedMat: new THREE.MeshStandardMaterial({ color: 0x9b2c25, roughness: 0.76 }),
    galvSteelMat: new THREE.MeshStandardMaterial({ map: galvTex, color: 0xcad3dc, metalness: 0.68, roughness: 0.34 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2 }),
    darkIronMat: new THREE.MeshStandardMaterial({ color: 0x26292e, metalness: 0.55, roughness: 0.45 }),
    wireMeshMat: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.55,
      roughness: 0.45,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    }),
    strawMat: new THREE.MeshStandardMaterial({ map: strawTex, roughness: 0.92 }),
    waterCleanMat: new THREE.MeshStandardMaterial({ color: 0x2b8db8, roughness: 0.14, metalness: 0.12 }),
    waterLowMat: new THREE.MeshStandardMaterial({ color: 0x6f7f6d, roughness: 0.36 }),
    tractorGreenMat: new THREE.MeshStandardMaterial({ color: 0x1d6f32, metalness: 0.35, roughness: 0.36 }),
    tireRubberMat: new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.86 }),
    cabGlassMat: new THREE.MeshPhysicalMaterial({
      color: 0x84b6d4,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.52,
      reflectivity: 0.95,
    }),
    solarMat: new THREE.MeshStandardMaterial({ color: 0x1d3557, metalness: 0.65, roughness: 0.22 }),
    mercadonaGreenMat: new THREE.MeshStandardMaterial({ color: 0x0f6b36, roughness: 0.45, metalness: 0.1 }),
    mercadonaCreamMat: new THREE.MeshStandardMaterial({ color: 0xf7f4ea, roughness: 0.72 }),
    cowHideMat: new THREE.MeshStandardMaterial({ map: holsteinTex, roughness: 0.78, metalness: 0.02 }),
    cowDarkHeadMat: new THREE.MeshStandardMaterial({ color: 0x211e1c, roughness: 0.78 }),
    cowMuzzleMat: new THREE.MeshStandardMaterial({ color: 0xe6aba4, roughness: 0.55 }),
    cowHornMat: new THREE.MeshStandardMaterial({ color: 0xddd0b4, roughness: 0.52 }),
    cowUdderMat: new THREE.MeshStandardMaterial({ color: 0xe9a39f, roughness: 0.62 }),
    hoofMat: new THREE.MeshStandardMaterial({ color: 0x1d1b1a, roughness: 0.45, metalness: 0.08 }),
    eyeGlossMat: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.12, metalness: 0.1 }),
    eyeScleraMat: new THREE.MeshStandardMaterial({ color: 0xfaf6f0, roughness: 0.2 }),
    henFeatherMat: new THREE.MeshStandardMaterial({ map: henFeatherTex, roughness: 0.84 }),
    henDarkWingMat: new THREE.MeshStandardMaterial({ color: 0x6b3a1f, roughness: 0.82 }),
    henRedMat: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.62 }),
    beakShankMat: new THREE.MeshStandardMaterial({ color: 0xe3a02d, roughness: 0.65 }),
    chickDownMat: new THREE.MeshStandardMaterial({ color: 0xf4cf58, roughness: 0.88 }),
    pigPinkMat: new THREE.MeshStandardMaterial({ color: 0xe9a499, roughness: 0.74 }),
    pigIberianMat: new THREE.MeshStandardMaterial({ color: 0x423834, roughness: 0.8 }),
    pigSnoutMat: new THREE.MeshStandardMaterial({ color: 0xf2b5ab, roughness: 0.5 }),
    sheepWoolMat: new THREE.MeshStandardMaterial({ map: sheepWoolTex, bumpMap: sheepWoolTex, bumpScale: 0.04, roughness: 0.96 }),
    sheepFaceMat: new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.8 }),
    goatCoatMat: new THREE.MeshStandardMaterial({ map: goatCoatTex, roughness: 0.84 }),
    goatBeardMat: new THREE.MeshStandardMaterial({ color: 0x3b2d23, roughness: 0.9 }),
    leafOliveMat: new THREE.MeshStandardMaterial({ color: 0x5c7542, roughness: 0.88 }),
    leafOakMat: new THREE.MeshStandardMaterial({ color: 0x43602d, roughness: 0.88 }),
    lockGoldMat: new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.7, roughness: 0.3 }),
  };

  return cachedMats;
}

function getSignTexture(
  cacheKey: string,
  title: string,
  subtitle: string,
  bg: string,
  fg: string,
  accent: string,
): THREE.CanvasTexture {
  const existing = cachedSignTextures.get(cacheKey);
  if (existing) return existing;
  const tex = makeCanvasTexture(
    512,
    144,
    (ctx) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 144);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, 496, 128);
      ctx.fillStyle = fg;
      ctx.font = 'bold 31px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 256, 52);
      ctx.fillStyle = accent;
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillText(subtitle, 256, 102);
    },
    1,
    1,
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedSignTextures.set(cacheKey, tex);
  return tex;
}

function createPendingProductionBadge(count: number): THREE.Sprite {
  const label = `Recoger · ${count}`;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext('2d')!;
  const r = 20;
  ctx.beginPath();
  ctx.moveTo(r + 6, 8);
  ctx.lineTo(250 - r, 8);
  ctx.quadraticCurveTo(250, 8, 250, 8 + r);
  ctx.lineTo(250, 68 - r);
  ctx.quadraticCurveTo(250, 68, 250 - r, 68);
  ctx.lineTo(r + 6, 68);
  ctx.quadraticCurveTo(6, 68, 6, 68 - r);
  ctx.lineTo(6, 8 + r);
  ctx.quadraticCurveTo(6, 8, r + 6, 8);
  ctx.closePath();
  ctx.fillStyle = '#F59E0B';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#78350F';
  ctx.stroke();

  ctx.fillStyle = '#1C1917';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 39);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(4.8, 1.42, 1);
  spr.renderOrder = 25;
  return spr;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h * 0.5, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addPitchedRoof(
  parent: THREE.Object3D,
  w: number,
  d: number,
  ridgeH: number,
  baseY: number,
  cx: number,
  cz: number,
  mat: THREE.Material,
  castShadow: boolean,
  gableMat?: THREE.Material,
) {
  const halfD = d * 0.5 + 0.25;
  const slopeLen = Math.hypot(halfD, ridgeH);
  const angle = Math.atan2(ridgeH, halfD);
  const overhangW = w + 0.48;

  // North slope (-Z eave -> apex at cz)
  const leftSlope = new THREE.Mesh(new THREE.BoxGeometry(overhangW, 0.14, slopeLen), mat);
  leftSlope.position.set(cx, baseY + ridgeH * 0.5, cz - halfD * 0.5);
  leftSlope.rotation.x = -angle;
  leftSlope.castShadow = castShadow;
  leftSlope.receiveShadow = true;

  // South slope (apex at cz -> +Z eave)
  const rightSlope = new THREE.Mesh(new THREE.BoxGeometry(overhangW, 0.14, slopeLen), mat);
  rightSlope.position.set(cx, baseY + ridgeH * 0.5, cz + halfD * 0.5);
  rightSlope.rotation.x = angle;
  rightSlope.castShadow = castShadow;
  rightSlope.receiveShadow = true;

  // Seamless ridge cap along apex
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(overhangW + 0.04, 0.12, 0.28), mat);
  ridgeCap.position.set(cx, baseY + ridgeH + 0.03, cz);
  ridgeCap.castShadow = castShadow;
  ridgeCap.receiveShadow = true;

  parent.add(leftSlope, rightSlope, ridgeCap);

  // Solid triangular gable walls at ±w/2 so roof ends are cleanly closed
  if (gableMat) {
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-d * 0.5, 0);
    gableShape.lineTo(d * 0.5, 0);
    gableShape.lineTo(0, ridgeH);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
      depth: 0.16,
      bevelEnabled: false,
    });
    for (const endX of [cx - w * 0.5, cx + w * 0.5 - 0.16]) {
      const gable = new THREE.Mesh(gableGeo, gableMat);
      gable.rotation.y = Math.PI / 2;
      gable.position.set(endX, baseY - 0.02, cz);
      gable.castShadow = castShadow;
      gable.receiveShadow = true;
      parent.add(gable);
    }
  }
}

function buildFenceSegment(
  parent: THREE.Object3D,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  mats: SharedMaterials,
  height = 0.92,
  castShadow = false,
) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const angle = Math.atan2(dx, dz);
  const segG = new THREE.Group();
  segG.position.set((x1 + x2) * 0.5, 0, (z1 + z2) * 0.5);
  segG.rotation.y = angle;

  const postCount = Math.max(2, Math.round(len / 2.2) + 1);
  for (let i = 0; i < postCount; i++) {
    const pz = -len * 0.5 + (len * i) / Math.max(1, postCount - 1);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, height, 0.11), mats.woodPostMat);
    post.position.set(0, height * 0.5, pz);
    post.castShadow = castShadow;
    post.receiveShadow = true;
    segG.add(post);
  }
  for (const ry of [height * 0.42, height * 0.8]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, len), mats.woodDarkMat);
    rail.position.set(0, ry, 0);
    rail.castShadow = castShadow;
    segG.add(rail);
  }
  parent.add(segG);
}

function buildTractorAndTrailer(
  mats: SharedMaterials,
  almacenLevel: number,
  castShadow: boolean,
): THREE.Group {
  const g = new THREE.Group();

  const tractor = new THREE.Group();
  tractor.position.set(-1.35, 0, 0);

  for (const tz of [-0.88, 0.88]) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.34, 16), mats.tireRubberMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(-0.68, 0.56, tz);
    tire.castShadow = castShadow;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.36, 12), mats.strawMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.copy(tire.position);
    tractor.add(tire, rim);
  }
  for (const tz of [-0.76, 0.76]) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14), mats.tireRubberMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(0.95, 0.36, tz);
    tire.castShadow = castShadow;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10), mats.strawMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.copy(tire.position);
    tractor.add(tire, rim);
  }

  addBox(tractor, 2.15, 0.34, 0.78, 0.1, 0.45, 0, mats.darkIronMat, castShadow);
  addBox(tractor, 1.32, 0.68, 0.88, 0.55, 0.74, 0, mats.tractorGreenMat, castShadow);
  addBox(tractor, 0.28, 0.42, 0.72, 1.32, 0.55, 0, mats.darkIronMat, castShadow);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.95, 8), mats.chromeMat);
  exhaust.position.set(0.65, 1.68, 0.36);
  tractor.add(exhaust);

  addBox(tractor, 1.05, 1.05, 1.16, -0.58, 0.82, 0, mats.cabGlassMat, false);
  addBox(tractor, 1.18, 0.12, 1.26, -0.58, 1.86, 0, mats.tractorGreenMat, castShadow);
  for (const px of [-1.06, -0.1]) {
    for (const pz of [-0.54, 0.54]) {
      addBox(tractor, 0.08, 1.05, 0.08, px, 0.82, pz, mats.darkIronMat, false);
    }
  }

  const trailer = new THREE.Group();
  trailer.position.set(-3.95, 0, 0);
  addBox(trailer, 1.25, 0.08, 0.12, 1.75, 0.46, 0, mats.darkIronMat, false);
  for (const ax of [-0.55, 0.45]) {
    for (const tz of [-0.88, 0.88]) {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14), mats.tireRubberMat);
      tw.rotation.x = Math.PI / 2;
      tw.position.set(ax, 0.36, tz);
      tw.castShadow = castShadow;
      trailer.add(tw);
    }
  }
  addBox(trailer, 2.75, 0.16, 1.68, -0.05, 0.54, 0, mats.darkIronMat, castShadow);
  addBox(trailer, 2.75, 0.65, 0.08, -0.05, 0.7, -0.8, mats.barnRedMat, castShadow);
  addBox(trailer, 2.75, 0.65, 0.08, -0.05, 0.7, 0.8, mats.barnRedMat, castShadow);
  addBox(trailer, 0.08, 0.65, 1.68, -1.38, 0.7, 0, mats.barnRedMat, castShadow);
  addBox(trailer, 0.08, 0.65, 1.68, 1.28, 0.7, 0, mats.barnRedMat, castShadow);

  addBox(trailer, 0.92, 0.48, 0.68, -0.58, 0.72, -0.35, mats.strawMat, castShadow);
  addBox(trailer, 0.92, 0.48, 0.68, 0.45, 0.72, 0.34, mats.strawMat, castShadow);
  if (almacenLevel >= 2) {
    addBox(trailer, 0.92, 0.48, 0.68, -0.05, 1.2, 0.0, mats.strawMat, castShadow);
  }
  if (almacenLevel >= 4) {
    const hopper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.38, 0.92, 12),
      mats.galvSteelMat,
    );
    hopper.position.set(2.45, 0.78, 0.2);
    hopper.castShadow = castShadow;
    g.add(hopper);
  }

  g.add(tractor, trailer);
  return g;
}

type RigGeometryPart = Pick<
  AnimatedAnimalRig,
  'root' | 'bodyPivot' | 'headPivot' | 'legs' | 'tailPivot' | 'kind'
>;

function buildCowRig(
  mats: SharedMaterials,
  geos: SharedAnimalGeometries,
  isCalf: boolean,
  castShadow: boolean,
): RigGeometryPart {
  const s = isCalf ? 0.6 : 1.0;
  const root = new THREE.Group();
  const scaleG = new THREE.Group();
  scaleG.scale.setScalar(s);
  root.add(scaleG);

  const bodyPivot = new THREE.Group();
  scaleG.add(bodyPivot);

  const torso = new THREE.Mesh(geos.cowTorso, mats.cowHideMat);
  torso.position.set(0, 0.94, 0);
  torso.castShadow = castShadow;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  if (!isCalf) {
    const udder = new THREE.Mesh(geos.cowUdder, mats.cowUdderMat);
    udder.position.set(0, 0.54, -0.34);
    bodyPivot.add(udder);
    for (const [tx, tz] of [
      [-0.05, -0.29],
      [0.05, -0.29],
      [-0.05, -0.39],
      [0.05, -0.39],
    ]) {
      const teat = new THREE.Mesh(geos.cowTeat, mats.cowUdderMat);
      teat.position.set(tx, 0.43, tz);
      bodyPivot.add(teat);
    }
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.06, 0.62);

  const neck = new THREE.Mesh(geos.cowNeck, mats.cowHideMat);
  neck.position.set(0, 0.04, 0.14);
  neck.rotation.x = 0.62;
  neck.castShadow = castShadow;

  const skull = new THREE.Mesh(geos.cowSkull, mats.cowDarkHeadMat);
  skull.position.set(0, 0.08, 0.4);
  skull.rotation.x = 0.25;
  skull.castShadow = castShadow;

  const muzzle = new THREE.Mesh(geos.cowMuzzle, mats.cowMuzzleMat);
  muzzle.position.set(0, -0.04, 0.6);

  headPivot.add(neck, skull, muzzle);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(geos.cowEar, mats.cowDarkHeadMat);
    ear.position.set(side * 0.21, 0.14, 0.34);
    ear.rotation.z = side * -0.28;
    ear.rotation.y = side * 0.25;

    const sclera = new THREE.Mesh(geos.eyeSclera, mats.eyeScleraMat);
    sclera.position.set(side * 0.135, 0.1, 0.48);
    const eye = new THREE.Mesh(geos.eyeBall, mats.eyeGlossMat);
    eye.position.set(side * 0.145, 0.1, 0.495);

    headPivot.add(ear, sclera, eye);

    if (!isCalf) {
      const horn = new THREE.Mesh(geos.cowHorn, mats.cowHornMat);
      horn.position.set(side * 0.15, 0.25, 0.33);
      horn.rotation.z = side * -0.58;
      horn.rotation.x = 0.25;
      headPivot.add(horn);
    }
  }
  bodyPivot.add(headPivot);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.15, -0.72);
  const tailShaft = new THREE.Mesh(geos.cowTailShaft, mats.cowHideMat);
  tailShaft.position.set(0, -0.27, -0.03);
  const tailTuft = new THREE.Mesh(geos.cowTailTuft, mats.cowDarkHeadMat);
  tailTuft.position.set(0, -0.56, -0.03);
  tailPivot.add(tailShaft, tailTuft);
  bodyPivot.add(tailPivot);

  const legs: THREE.Object3D[] = [];
  for (const [lx, lz] of [
    [-0.22, 0.44],
    [0.22, 0.44],
    [-0.22, -0.44],
    [0.22, -0.44],
  ]) {
    const legHip = new THREE.Group();
    legHip.position.set(lx, 0.68, lz);
    const upper = new THREE.Mesh(geos.cowUpperLeg, mats.cowHideMat);
    upper.position.y = -0.17;
    upper.castShadow = castShadow;
    const lower = new THREE.Mesh(geos.cowLowerLeg, mats.cowHideMat);
    lower.position.y = -0.46;
    const hoof = new THREE.Mesh(geos.cowHoof, mats.hoofMat);
    hoof.position.y = -0.64;
    legHip.add(upper, lower, hoof);
    bodyPivot.add(legHip);
    legs.push(legHip);
  }

  return { root, bodyPivot, headPivot, legs, tailPivot, kind: isCalf ? 'calf' : 'cow' };
}

function buildHenRig(
  mats: SharedMaterials,
  geos: SharedAnimalGeometries,
  isChick: boolean,
  castShadow: boolean,
): RigGeometryPart {
  const s = isChick ? 0.5 : 1.0;
  const root = new THREE.Group();
  const scaleG = new THREE.Group();
  scaleG.scale.setScalar(s);
  root.add(scaleG);

  const bodyPivot = new THREE.Group();
  scaleG.add(bodyPivot);

  const bodyMat = isChick ? mats.chickDownMat : mats.henFeatherMat;
  const wingMat = isChick ? mats.chickDownMat : mats.henDarkWingMat;

  const body = new THREE.Mesh(geos.henBody, bodyMat);
  body.position.set(0, 0.25, 0);
  body.rotation.x = -0.14;
  body.castShadow = castShadow;
  bodyPivot.add(body);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(geos.henWing, wingMat);
    wing.position.set(side * 0.135, 0.26, -0.02);
    wing.rotation.z = side * -0.18;
    wing.rotation.y = side * -0.12;
    bodyPivot.add(wing);
  }

  if (!isChick) {
    const tail = new THREE.Mesh(geos.henTail, wingMat);
    tail.position.set(0, 0.34, -0.2);
    tail.rotation.x = -0.7;
    bodyPivot.add(tail);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.32, 0.14);
  const neck = new THREE.Mesh(geos.henNeck, bodyMat);
  neck.position.set(0, 0.06, 0.02);
  const head = new THREE.Mesh(geos.henHead, bodyMat);
  head.position.set(0, 0.14, 0.04);
  const beak = new THREE.Mesh(geos.henBeak, mats.beakShankMat);
  beak.position.set(0, 0.12, 0.12);
  headPivot.add(neck, head, beak);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(geos.eyeBall, mats.eyeGlossMat);
    eye.scale.setScalar(0.55);
    eye.position.set(side * 0.056, 0.155, 0.07);
    headPivot.add(eye);
  }

  if (!isChick) {
    const comb = new THREE.Mesh(geos.henComb, mats.henRedMat);
    comb.position.set(0, 0.21, 0.04);
    const wattle = new THREE.Mesh(geos.henWattle, mats.henRedMat);
    wattle.position.set(0, 0.08, 0.09);
    headPivot.add(comb, wattle);
  }
  bodyPivot.add(headPivot);

  const legs: THREE.Object3D[] = [];
  for (const lx of [-0.06, 0.06]) {
    const hip = new THREE.Group();
    hip.position.set(lx, 0.16, 0);
    const shank = new THREE.Mesh(geos.henLeg, mats.beakShankMat);
    shank.position.y = -0.08;
    const foot = new THREE.Mesh(geos.henFoot, mats.beakShankMat);
    foot.position.set(0, -0.15, 0.02);
    hip.add(shank, foot);
    bodyPivot.add(hip);
    legs.push(hip);
  }
  return { root, bodyPivot, headPivot, legs, kind: isChick ? 'chick' : 'hen' };
}

function buildPigRig(
  mats: SharedMaterials,
  geos: SharedAnimalGeometries,
  isPiglet: boolean,
  iberianCoat: boolean,
  castShadow: boolean,
): RigGeometryPart {
  const s = isPiglet ? 0.56 : 1.0;
  const root = new THREE.Group();
  const scaleG = new THREE.Group();
  scaleG.scale.setScalar(s);
  root.add(scaleG);

  const bodyPivot = new THREE.Group();
  scaleG.add(bodyPivot);

  const coatMat = iberianCoat ? mats.pigIberianMat : mats.pigPinkMat;
  const torso = new THREE.Mesh(geos.pigTorso, coatMat);
  torso.position.set(0, 0.48, 0);
  torso.castShadow = castShadow;
  bodyPivot.add(torso);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.5, 0.4);
  const head = new THREE.Mesh(geos.pigHead, coatMat);
  head.position.set(0, 0, 0.12);
  head.castShadow = castShadow;
  const snout = new THREE.Mesh(geos.pigSnout, mats.pigSnoutMat);
  snout.position.set(0, -0.04, 0.34);
  headPivot.add(head, snout);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(geos.pigEar, coatMat);
    ear.position.set(side * 0.15, 0.12, 0.1);
    ear.rotation.x = 0.65;
    ear.rotation.z = side * -0.45;
    const eye = new THREE.Mesh(geos.eyeBall, mats.eyeGlossMat);
    eye.position.set(side * 0.115, 0.04, 0.24);
    headPivot.add(ear, eye);
  }
  bodyPivot.add(headPivot);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.58, -0.45);
  const tail = new THREE.Mesh(geos.pigTail, coatMat);
  tail.rotation.y = Math.PI / 2;
  tailPivot.add(tail);
  bodyPivot.add(tailPivot);

  const legs: THREE.Object3D[] = [];
  for (const [lx, lz] of [
    [-0.17, 0.28],
    [0.17, 0.28],
    [-0.17, -0.3],
    [0.17, -0.3],
  ]) {
    const hip = new THREE.Group();
    hip.position.set(lx, 0.34, lz);
    const leg = new THREE.Mesh(geos.pigLeg, coatMat);
    leg.position.y = -0.15;
    leg.castShadow = castShadow;
    const hoof = new THREE.Mesh(geos.pigHoof, mats.hoofMat);
    hoof.position.y = -0.31;
    hip.add(leg, hoof);
    bodyPivot.add(hip);
    legs.push(hip);
  }
  return { root, bodyPivot, headPivot, legs, tailPivot, kind: isPiglet ? 'piglet' : 'pig' };
}

function buildSheepOrGoatRig(
  mats: SharedMaterials,
  geos: SharedAnimalGeometries,
  species: 'sheep' | 'lamb' | 'goat' | 'kid',
  castShadow: boolean,
): RigGeometryPart {
  const isYoung = species === 'lamb' || species === 'kid';
  const isGoat = species === 'goat' || species === 'kid';
  const s = isYoung ? 0.58 : 1.0;
  const root = new THREE.Group();
  const scaleG = new THREE.Group();
  scaleG.scale.setScalar(s);
  root.add(scaleG);

  const bodyPivot = new THREE.Group();
  scaleG.add(bodyPivot);

  const headPivot = new THREE.Group();

  if (!isGoat) {
    // Merino Sheep: sculpted fluffy fleece silhouette + velvety dark head
    const core = new THREE.Mesh(geos.sheepBody, mats.sheepWoolMat);
    core.position.set(0, 0.58, 0);
    core.castShadow = castShadow;
    bodyPivot.add(core);
    for (const [px, py, pz, sc] of [
      [0.16, 0.62, 0.14, 0.9],
      [-0.16, 0.62, 0.14, 0.9],
      [0.15, 0.6, -0.18, 0.92],
      [-0.15, 0.6, -0.18, 0.92],
      [0, 0.72, 0.02, 1.05],
      [0, 0.56, -0.32, 0.85],
    ]) {
      const puff = new THREE.Mesh(geos.woolPuff, mats.sheepWoolMat);
      puff.position.set(px, py, pz);
      puff.scale.setScalar(sc);
      puff.castShadow = castShadow;
      bodyPivot.add(puff);
    }

    headPivot.position.set(0, 0.72, 0.42);
    const fleeceCap = new THREE.Mesh(geos.woolPuff, mats.sheepWoolMat);
    fleeceCap.scale.setScalar(0.58);
    fleeceCap.position.set(0, 0.12, 0.08);
    const head = new THREE.Mesh(geos.sheepHead, mats.sheepFaceMat);
    head.position.set(0, 0.02, 0.16);
    head.rotation.x = 0.25;
    const muzzle = new THREE.Mesh(geos.sheepMuzzle, mats.sheepFaceMat);
    muzzle.position.set(0, -0.05, 0.3);
    headPivot.add(fleeceCap, head, muzzle);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(geos.sheepEar, mats.sheepFaceMat);
      ear.position.set(side * 0.14, 0.05, 0.1);
      ear.rotation.z = side * -0.4;
      const eye = new THREE.Mesh(geos.eyeBall, mats.eyeGlossMat);
      eye.scale.setScalar(0.75);
      eye.position.set(side * 0.095, 0.05, 0.22);
      headPivot.add(ear, eye);
    }
  } else {
    // Payoya Goat: agile dairy frame, tall neck, swept horns & beard
    const body = new THREE.Mesh(geos.goatBody, mats.goatCoatMat);
    body.position.set(0, 0.62, 0);
    body.castShadow = castShadow;
    bodyPivot.add(body);

    const tail = new THREE.Mesh(geos.goatTail, mats.goatCoatMat);
    tail.position.set(0, 0.74, -0.44);
    tail.rotation.x = -0.65;
    bodyPivot.add(tail);

    headPivot.position.set(0, 0.72, 0.38);
    const neck = new THREE.Mesh(geos.goatNeck, mats.goatCoatMat);
    neck.position.set(0, 0.1, 0.08);
    neck.rotation.x = 0.45;
    const head = new THREE.Mesh(geos.goatHead, mats.goatCoatMat);
    head.position.set(0, 0.22, 0.24);
    head.rotation.x = 0.22;
    headPivot.add(neck, head);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(geos.sheepEar, mats.goatCoatMat);
      ear.position.set(side * 0.12, 0.24, 0.16);
      ear.rotation.z = side * -0.5;
      const eye = new THREE.Mesh(geos.eyeBall, mats.eyeGlossMat);
      eye.scale.setScalar(0.75);
      eye.position.set(side * 0.085, 0.24, 0.28);
      headPivot.add(ear, eye);

      if (!isYoung) {
        const horn = new THREE.Mesh(geos.goatHorn, mats.cowHornMat);
        horn.position.set(side * 0.075, 0.37, 0.14);
        horn.rotation.x = -0.62;
        horn.rotation.z = side * -0.18;
        headPivot.add(horn);
      }
    }
    if (!isYoung) {
      const beard = new THREE.Mesh(geos.goatBeard, mats.goatBeardMat);
      beard.position.set(0, 0.06, 0.34);
      beard.rotation.x = Math.PI;
      headPivot.add(beard);
    }
  }
  bodyPivot.add(headPivot);

  const legs: THREE.Object3D[] = [];
  const legGeo = isGoat ? geos.goatLeg : geos.sheepLeg;
  const legMat = isGoat ? mats.goatCoatMat : mats.sheepFaceMat;
  for (const [lx, lz] of [
    [-0.15, 0.28],
    [0.15, 0.28],
    [-0.15, -0.3],
    [0.15, -0.3],
  ]) {
    const hip = new THREE.Group();
    hip.position.set(lx, 0.42, lz);
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.y = -0.21;
    leg.castShadow = castShadow;
    const hoof = new THREE.Mesh(geos.pigHoof, mats.hoofMat);
    hoof.scale.setScalar(0.72);
    hoof.position.y = -0.41;
    hip.add(leg, hoof);
    bodyPivot.add(hip);
    legs.push(hip);
  }

  return { root, bodyPivot, headPivot, legs, kind: species };
}

function createTree(mats: SharedMaterials, olive: boolean, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.85, 8), mats.woodDarkMat);
  trunk.position.y = 0.92;
  trunk.castShadow = castShadow;
  g.add(trunk);

  const leafMat = olive ? mats.leafOliveMat : mats.leafOakMat;
  for (const [cx, cy, cz, r] of [
    [0, 2.35, 0, 1.35],
    [-0.75, 2.05, 0.45, 0.92],
    [0.72, 2.1, -0.4, 0.95],
  ]) {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
    crown.position.set(cx, cy, cz);
    crown.scale.set(1.15, 0.8, 1.1);
    crown.castShadow = castShadow;
    g.add(crown);
  }
  return g;
}

export interface LivestockPlotRenderResult {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  flagMesh: THREE.Mesh;
  animals: AnimatedAnimalRig[];
}

export function buildLivestockParcelDiorama(
  spec: LivestockParcelSpec,
  summary: LivestockParcelSummary | undefined,
  property: PropertyInfo | undefined,
  myUserId: number,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): LivestockPlotRenderResult {
  const mats = getLivestockMaterials(textures);
  const geos = getAnimalGeometries();
  const castShadow = !isSoftwareGl;
  const sideSign = spec.column === 'west' ? 1 : -1; // gate faces central Paseo Ganadero
  const halfW = (spec.width * WORLD_SCALE) * 0.5; // 20.8m
  const halfD = (spec.height * WORLD_SCALE) * 0.5; // 13.2m

  const group = new THREE.Group();
  const animals: AnimatedAnimalRig[] = [];

  const emptyCounts = {
    vaca: { adults: 0, young: 0 },
    gallina: { adults: 0, young: 0 },
    cerdo: { adults: 0, young: 0 },
    oveja: { adults: 0, young: 0 },
    cabra: { adults: 0, young: 0 },
  };
  const emptyFacilities = {
    establo: 0,
    gallinero: 0,
    porqueriza: 0,
    ovino: 0,
    almacen: 0,
  };

  const counts = summary?.counts ?? emptyCounts;
  const facilities = summary?.facilities ?? emptyFacilities;
  const pendingByFac: Partial<Record<ProducingFacilityId, number>> =
    summary?.pendingUnitsByFacility ?? {};
  const waterPct = summary?.waterPct ?? 60;
  const cleanlinessPct = summary?.cleanlinessPct ?? 100;
  const propLevel = property?.level ?? summary?.level ?? 1;
  const ownerId = property?.ownerUserId ?? summary?.ownerUserId ?? null;
  const ownerName = property?.ownerName ?? summary?.ownerName ?? null;
  const ownerClanColor = property?.ownerClanColor ?? summary?.ownerClanColor ?? null;
  const isOwnedByMe = ownerId !== null && ownerId === myUserId;

  const addFacilityProxy = (
    sector: 'vacas' | 'gallinero' | 'cerdos' | 'ovino' | 'tractor',
    facilityId: 'establo' | 'gallinero' | 'porqueriza' | 'ovino' | 'almacen',
    cx: number,
    cz: number,
    w: number,
    h: number,
    d: number,
  ) => {
    if (!property || !isOwnedByMe) return;
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    proxy.position.set(cx, h * 0.5, cz);
    proxy.layers.set(1);
    proxy.userData = {
      kind: 'livestock_facility',
      property,
      sector,
      facilityId,
    };
    group.add(proxy);
  };

  const addPendingBadgeIfAny = (
    facilityId: ProducingFacilityId,
    bx: number,
    by: number,
    bz: number,
  ) => {
    const qty = Math.floor(pendingByFac[facilityId] ?? 0);
    if (qty <= 0) return;
    const badge = createPendingProductionBadge(qty);
    badge.position.set(bx, by, bz);
    group.add(badge);
  };

  const parcelWorldX = to3DX(property?.mapX ?? spec.mapX);
  const parcelWorldZ = to3DZ(property?.mapY ?? spec.mapY);

  // 1. Base Pasture & Gravel Farmyard Apron (clean vertical offsets: top 0.06 vs road top 0.095)
  const pastureBase = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 2, 0.08, halfD * 2),
    mats.pastureMat,
  );
  pastureBase.position.set(0, 0.02, 0);
  pastureBase.receiveShadow = true;
  group.add(pastureBase);

  const yardRoad = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 0.85, 0.05, 4.2),
    mats.gravelMat,
  );
  yardRoad.position.set(sideSign * 11.4, 0.07, -0.5);
  yardRoad.receiveShadow = true;
  group.add(yardRoad);

  // 2. Perimeter Timber Fencing + Physical Entrance Gate (Open ONLY for owner, Closed+Locked otherwise!)
  buildFenceSegment(group, -halfW, -halfD, halfW, -halfD, mats, 0.96, castShadow);
  buildFenceSegment(group, -halfW, halfD, halfW, halfD, mats, 0.96, castShadow);
  buildFenceSegment(group, -sideSign * halfW, -halfD, -sideSign * halfW, halfD, mats, 0.96, castShadow);
  buildFenceSegment(group, sideSign * halfW, -halfD, sideSign * halfW, -2.9, mats, 0.96, castShadow);
  buildFenceSegment(group, sideSign * halfW, 1.9, sideSign * halfW, halfD, mats, 0.96, castShadow);

  for (const gz of [-2.9, 1.9]) {
    addBox(group, 0.3, 1.65, 0.3, sideSign * (halfW - 0.1), 0, gz, mats.stoneBaseMat, castShadow);
  }

  // Swinging double ranch gate leaves at z = -2.9..1.9 (4.8m span)
  const gateX = sideSign * (halfW - 0.1);
  const buildGateLeaf = (hingeZ: number, dirZ: number, openAngle: number) => {
    const leafPivot = new THREE.Group();
    leafPivot.position.set(gateX, 0, hingeZ);
    leafPivot.rotation.y = openAngle;
    const w = 2.25;
    addBox(leafPivot, 0.07, 1.05, 0.08, 0, 0.05, dirZ * 0.05, mats.woodDarkMat, castShadow);
    addBox(leafPivot, 0.07, 1.05, 0.08, 0, 0.05, dirZ * w, mats.woodDarkMat, castShadow);
    for (const ry of [0.35, 0.7, 1.0]) {
      addBox(leafPivot, 0.06, 0.09, w, 0, ry, dirZ * w * 0.5, mats.woodPostMat, castShadow);
    }
    group.add(leafPivot);
  };

  if (isOwnedByMe) {
    // Gate swung cleanly open inward so owner enters freely
    buildGateLeaf(-2.75, 1, sideSign * -1.35);
    buildGateLeaf(1.75, -1, sideSign * 1.35);
  } else {
    // Closed double gate + brass lock bar blocking non-owners / unbought plots
    buildGateLeaf(-2.75, 1, 0);
    buildGateLeaf(1.75, -1, 0);
    addBox(group, 0.18, 0.24, 0.22, gateX, 0.62, -0.5, mats.lockGoldMat, false);
  }

  // South-facing Parcel Signboard: "PARCELA DE <OWNER>" when owned!
  const romanNums = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  const titleText = ownerName
    ? `PARCELA DE ${ownerName.toUpperCase()}`
    : `PARCELA ${romanNums[spec.index - 1] ?? spec.index} · EN VENTA`;
  const statusText = ownerName
    ? `PARCELA ${romanNums[spec.index - 1] ?? spec.index} · NV.${propLevel}`
    : `${spec.basePrice.toLocaleString('es-ES')} GZC · DESDE CERO`;
  const signBg = isOwnedByMe ? '#14532D' : ownerId ? '#3B2F2F' : '#1E293B';
  const signAccent = isOwnedByMe ? '#86EFAC' : ownerId ? '#FBBF24' : '#E2E8F0';
  const signTex = getSignTexture(
    `parcel-${spec.index}-${titleText}-${statusText}-${signBg}`,
    titleText,
    statusText,
    signBg,
    '#FFFFFF',
    signAccent,
  );
  addBox(group, 0.14, 1.5, 0.14, sideSign * (halfW - 1.4), 0, halfD - 0.7, mats.darkIronMat, castShadow);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(4.1, 1.1, 0.14),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  signBoard.position.set(sideSign * (halfW - 1.4), 1.88, halfD - 0.7);
  group.add(signBoard);

  // Owner / Clan Pennant Flag
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 4.2, 8), mats.chromeMat);
  pole.position.set(sideSign * (halfW - 0.5), 2.1, -3.5);
  group.add(pole);
  const flagMat = new THREE.MeshStandardMaterial({
    color: ownerClanColor ?? (isOwnedByMe ? '#16A34A' : ownerId ? '#D97706' : '#CBD5E1'),
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.65), flagMat);
  flag.position.set(sideSign * (halfW - 0.5) + 0.55, 3.85, -3.5);
  group.add(flag);

  // 3. SILO, MACHINERY SHED & TRACTOR (Only built when facilities.almacen >= 1)
  const shedX = sideSign * 1.4;
  const shedZ = -8.4;
  if (facilities.almacen >= 1) {
    const addSilo = (sx: number, sz: number, scaleH = 1) => {
      const h = 4.6 * scaleH;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, h, 16), mats.galvSteelMat);
      body.position.set(sx, h * 0.5 + 0.15, sz);
      body.castShadow = castShadow;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.42, 1.15, 16), mats.galvSteelMat);
      roof.position.set(sx, h + 0.7, sz);
      roof.castShadow = castShadow;
      const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.32, h, 0.12), mats.darkIronMat);
      ladder.position.set(sx, h * 0.5 + 0.15, sz + 1.34);
      group.add(body, roof, ladder);
    };
    addSilo(-sideSign * 17.5, -8.2, 1.0);
    if (facilities.almacen >= 2) {
      addSilo(-sideSign * 17.5, -4.6, 0.86);
    }

    addBox(group, 9.2, 0.16, 5.4, shedX, 0, shedZ, mats.concreteMat, false);
    for (const px of [-4.2, 0, 4.2]) {
      for (const pz of [-2.4, 2.4]) {
        addBox(group, 0.2, 3.0, 0.2, shedX + px, 0.16, shedZ + pz, mats.woodDarkMat, castShadow);
      }
    }
    addPitchedRoof(group, 9.4, 5.6, 0.9, 3.14, shedX, shedZ, mats.galvSteelMat, castShadow);

    const tractorRig = buildTractorAndTrailer(mats, facilities.almacen, castShadow);
    tractorRig.position.set(shedX + 1.2, 0.16, shedZ + 0.2);
    if (spec.column === 'east') tractorRig.rotation.y = Math.PI;
    group.add(tractorRig);
    addFacilityProxy('tractor', 'almacen', shedX, shedZ, 9.6, 4.4, 5.8);
  }

  // 4. ESTABLO Y CORRAL BOVINO (Cattle Barn & Pen: only built when facilities.establo >= 1)
  const cowX = -sideSign * 11.2;
  const cowZ = 5.9;
  const barnX = -sideSign * 10.6;
  const barnZ = -7.6;
  if (facilities.establo >= 1) {
    addBox(group, 10.8, 0.18, 7.2, barnX, 0, barnZ, mats.concreteMat, false);
    addBox(group, 10.0, 0.95, 6.4, barnX, 0.18, barnZ, mats.stoneBaseMat, castShadow);
    addBox(group, 9.8, 2.75, 6.2, barnX, 1.13, barnZ, mats.whitePlasterMat, castShadow);
    addPitchedRoof(
      group,
      10.0,
      6.6,
      1.85,
      3.85,
      barnX,
      barnZ,
      mats.terracottaMat,
      castShadow,
      mats.whitePlasterMat,
    );
    addBox(group, 2.7, 2.55, 0.16, barnX, 0.18, barnZ + 3.12, mats.barnRedMat, castShadow);
    addBox(group, 0.1, 2.55, 0.2, barnX, 0.18, barnZ + 3.14, mats.woodDarkMat, false);
    addBox(group, 1.4, 0.95, 0.16, barnX, 3.88, barnZ + 3.12, mats.woodDarkMat, false);
    for (const wx of [-3.2, 3.2]) {
      addBox(group, 1.25, 0.85, 0.16, barnX + wx, 1.85, barnZ + 3.12, mats.cabGlassMat, false);
    }
    if (facilities.establo >= 2) {
      const milkTank = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.1, 16), mats.chromeMat);
      milkTank.position.set(barnX + sideSign * 5.9, 1.18, barnZ + 1.1);
      milkTank.castShadow = castShadow;
      group.add(milkTank);
    }
    if (facilities.almacen >= 3) {
      const roofAngle = Math.atan2(1.85, 6.6 * 0.5 + 0.25);
      const solar = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 2.1), mats.solarMat);
      solar.position.set(barnX, 4.94, barnZ + 1.75);
      solar.rotation.x = roofAngle;
      group.add(solar);
    }

    // Cattle pen (soil top 0.095 > pastureBase top 0.06, mud top 0.125 > soil top 0.095)
    addBox(group, 13.6, 0.055, 8.8, cowX, 0.04, cowZ, mats.soilMat, false);
    if (cleanlinessPct < 65) {
      addBox(group, 4.2, 0.055, 2.6, cowX - 2.1, 0.07, cowZ + 1.4, mats.mudMat, false);
    }
    buildFenceSegment(group, cowX - 6.7, cowZ - 4.3, cowX - 1.2, cowZ - 4.3, mats, 1.05, castShadow);
    buildFenceSegment(group, cowX + 1.2, cowZ - 4.3, cowX + 6.7, cowZ - 4.3, mats, 1.05, castShadow);
    buildFenceSegment(group, cowX - 6.7, cowZ + 4.3, cowX + 6.7, cowZ + 4.3, mats, 1.05, castShadow);
    buildFenceSegment(group, cowX - 6.7, cowZ - 4.3, cowX - 6.7, cowZ + 4.3, mats, 1.05, castShadow);
    buildFenceSegment(group, cowX + 6.7, cowZ - 4.3, cowX + 6.7, cowZ + 4.3, mats, 1.05, castShadow);
    addBox(group, 2.2, 0.52, 0.85, cowX + 3.2, 0.08, cowZ - 2.6, mats.galvSteelMat, castShadow);
    addBox(
      group,
      2.0,
      0.1,
      0.72,
      cowX + 3.2,
      0.2 + (waterPct / 100) * 0.3,
      cowZ - 2.6,
      waterPct > 35 ? mats.waterCleanMat : mats.waterLowMat,
      false,
    );
    addBox(group, 1.6, 0.85, 1.25, cowX - 3.6, 0.095, cowZ - 2.4, mats.strawMat, castShadow);
    addFacilityProxy('vacas', 'establo', barnX, barnZ, 11.2, 6.2, 7.6);
    addFacilityProxy('vacas', 'establo', cowX, cowZ, 13.8, 3.0, 9.0);
    addPendingBadgeIfAny('establo', barnX, 7.3, barnZ);
  }

  // 5. GALLINERO CAMPERO (Only built when facilities.gallinero >= 1)
  const coopX = sideSign * 12.8;
  const coopZ = -8.0;
  if (facilities.gallinero >= 1) {
    addBox(group, 8.8, 0.055, 6.2, coopX, 0.04, coopZ, mats.soilMat, false);
    buildFenceSegment(group, coopX - 4.3, coopZ - 3.0, coopX + 4.3, coopZ - 3.0, mats, 1.2, false);
    buildFenceSegment(group, coopX - 4.3, coopZ + 3.0, coopX - 0.9, coopZ + 3.0, mats, 1.2, false);
    buildFenceSegment(group, coopX + 0.9, coopZ + 3.0, coopX + 4.3, coopZ + 3.0, mats, 1.2, false);
    buildFenceSegment(group, coopX - 4.3, coopZ - 3.0, coopX - 4.3, coopZ + 3.0, mats, 1.2, false);
    buildFenceSegment(group, coopX + 4.3, coopZ - 3.0, coopX + 4.3, coopZ + 3.0, mats, 1.2, false);
    addBox(group, 3.4, 1.85, 2.6, coopX + sideSign * 1.8, 0.45, coopZ - 1.1, mats.woodPostMat, castShadow);
    addPitchedRoof(
      group,
      3.5,
      2.8,
      0.85,
      2.3,
      coopX + sideSign * 1.8,
      coopZ - 1.1,
      mats.terracottaMat,
      castShadow,
      mats.woodPostMat,
    );
    addBox(group, 0.75, 0.1, 1.35, coopX + sideSign * 1.2, 0.22, coopZ + 0.75, mats.woodDarkMat, false);
    if (facilities.gallinero >= 2) {
      addBox(group, 2.4, 1.4, 2.1, coopX - sideSign * 2.1, 0.3, coopZ - 1.3, mats.woodPostMat, castShadow);
    }
    addFacilityProxy('gallinero', 'gallinero', coopX, coopZ, 9.0, 4.0, 6.4);
    addPendingBadgeIfAny('gallinero', coopX + sideSign * 1.4, 4.9, coopZ - 1.0);
  }

  // 6. PORQUERIZA IBÉRICA (Only built when facilities.porqueriza >= 1)
  const pigX = sideSign * 0.8;
  const pigZ = 6.1;
  if (facilities.porqueriza >= 1) {
    addBox(group, 8.6, 0.055, 8.2, pigX, 0.04, pigZ, mats.soilMat, false);
    addBox(group, 3.2, 0.055, 2.4, pigX - 1.2, 0.07, pigZ + 1.4, mats.mudMat, false);
    buildFenceSegment(group, pigX - 4.2, pigZ - 4.0, pigX - 0.9, pigZ - 4.0, mats, 0.9, castShadow);
    buildFenceSegment(group, pigX + 0.9, pigZ - 4.0, pigX + 4.2, pigZ - 4.0, mats, 0.9, castShadow);
    buildFenceSegment(group, pigX - 4.2, pigZ + 4.0, pigX + 4.2, pigZ + 4.0, mats, 0.9, castShadow);
    buildFenceSegment(group, pigX - 4.2, pigZ - 4.0, pigX - 4.2, pigZ + 4.0, mats, 0.9, castShadow);
    buildFenceSegment(group, pigX + 4.2, pigZ - 4.0, pigX + 4.2, pigZ + 4.0, mats, 0.9, castShadow);
    addBox(group, 3.8, 1.55, 2.6, pigX + 1.4, 0.095, pigZ - 2.2, mats.creamPlasterMat, castShadow);
    addPitchedRoof(
      group,
      4.0,
      2.8,
      0.65,
      1.64,
      pigX + 1.4,
      pigZ - 2.2,
      mats.terracottaMat,
      castShadow,
      mats.creamPlasterMat,
    );
    addBox(group, 2.0, 0.35, 0.68, pigX - 1.8, 0.095, pigZ - 2.8, mats.concreteMat, false);
    addFacilityProxy('cerdos', 'porqueriza', pigX, pigZ, 8.8, 3.6, 8.4);
    addPendingBadgeIfAny('porqueriza', pigX + 1.0, 4.1, pigZ - 1.8);
  }

  // 7. APRISCO OVINO & CAPRINO (Only built when facilities.ovino >= 1)
  const sheepX = sideSign * 12.2;
  const sheepZ = 5.9;
  if (facilities.ovino >= 1) {
    addBox(group, 10.6, 0.055, 8.4, sheepX, 0.04, sheepZ, mats.soilMat, false);
    buildFenceSegment(group, sheepX - 5.2, sheepZ - 4.1, sheepX - 0.9, sheepZ - 4.1, mats, 0.92, castShadow);
    buildFenceSegment(group, sheepX + 0.9, sheepZ - 4.1, sheepX + 5.2, sheepZ - 4.1, mats, 0.92, castShadow);
    buildFenceSegment(group, sheepX - 5.2, sheepZ + 4.1, sheepX + 5.2, sheepZ + 4.1, mats, 0.92, castShadow);
    buildFenceSegment(group, sheepX - 5.2, sheepZ - 4.1, sheepX - 5.2, sheepZ + 4.1, mats, 0.92, castShadow);
    buildFenceSegment(group, sheepX + 5.2, sheepZ - 4.1, sheepX + 5.2, sheepZ + 4.1, mats, 0.92, castShadow);
    addBox(group, 4.2, 1.7, 2.5, sheepX + sideSign * 2.1, 0.095, sheepZ - 2.2, mats.stoneBaseMat, castShadow);
    addPitchedRoof(
      group,
      4.4,
      2.7,
      0.72,
      1.79,
      sheepX + sideSign * 2.1,
      sheepZ - 2.2,
      mats.woodDarkMat,
      castShadow,
      mats.stoneBaseMat,
    );
    addBox(group, 1.35, 0.68, 1.1, sheepX - sideSign * 2.2, 0.095, sheepZ - 2.5, mats.strawMat, castShadow);
    addFacilityProxy('ovino', 'ovino', sheepX, sheepZ, 10.8, 3.8, 8.6);
    addPendingBadgeIfAny('ovino', sheepX + sideSign * 1.5, 4.3, sheepZ - 1.8);
  }

  // Corner olive tree for natural shade
  const shadeTree = createTree(mats, spec.index % 2 === 0, castShadow);
  shadeTree.position.set(sideSign * 5.8, 0, -2.9);
  group.add(shadeTree);

  // 8. SPAWN HYPERREALISTIC ANIMATED 3D ANIMALS BASED ON LIVE COUNTS
  const kindToSpecies: Record<AnimatedAnimalRig['kind'], LivestockSpeciesId> = {
    cow: 'vaca',
    calf: 'vaca',
    hen: 'gallina',
    chick: 'gallina',
    pig: 'cerdo',
    piglet: 'cerdo',
    sheep: 'oveja',
    lamb: 'oveja',
    goat: 'cabra',
    kid: 'cabra',
  };

  const rand = seededRand(spec.index * 937 + 17);
  const addAnimal = (
    part: RigGeometryPart,
    cx: number,
    cz: number,
    hw: number,
    hd: number,
    drinkX?: number,
    drinkZ?: number,
  ) => {
    const startX = cx + (rand() - 0.5) * hw * 1.4;
    const startZ = cz + (rand() - 0.5) * hd * 1.4;
    const startYaw = rand() * Math.PI * 2;
    const speciesId = kindToSpecies[part.kind];
    const rigIndex = animals.length;
    const full: AnimatedAnimalRig = {
      ...part,
      speciesId,
      parcelSlug: spec.slug,
      parcelWorldX,
      parcelWorldZ,
      penCenterX: cx,
      penCenterZ: cz,
      penHalfW: hw,
      penHalfD: hd,
      drinkLocalX: drinkX,
      drinkLocalZ: drinkZ,
      curX: startX,
      curZ: startZ,
      curYaw: startYaw,
      targetX: cx + (rand() - 0.5) * hw * 1.4,
      targetZ: cz + (rand() - 0.5) * hd * 1.4,
      mode: rand() < 0.35 ? 'graze' : 'walk',
      modeTimer: 1.5 + rand() * 5.0,
      restFactor: 0,
      headYaw: 0,
      phase: rand() * Math.PI * 2,
      speed: part.kind === 'hen' || part.kind === 'chick' ? 0.68 + rand() * 0.38 : 0.45 + rand() * 0.3,
      randState: (spec.index * 1009 + rigIndex * 97 + 13) >>> 0,
    };
    full.root.position.set(startX, 0.09, startZ);
    full.root.rotation.y = startYaw;
    if (property) {
      const hitRadius =
        part.kind === 'cow' || part.kind === 'calf'
          ? 1.1
          : part.kind === 'hen' || part.kind === 'chick'
            ? 0.62
            : 0.85;
      const animalHit = new THREE.Mesh(
        new THREE.SphereGeometry(hitRadius, 8, 6),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      animalHit.position.set(0, hitRadius * 0.65, 0);
      animalHit.layers.set(1);
      animalHit.userData = {
        kind: 'livestock_animal',
        property,
        speciesId,
        rig: full,
      };
      full.root.add(animalHit);
    }
    group.add(full.root);
    animals.push(full);
  };

  if (facilities.establo >= 1) {
    const visCows = Math.min(6, counts.vaca.adults);
    const visCalves = Math.min(3, counts.vaca.young);
    for (let i = 0; i < visCows; i++) {
      addAnimal(buildCowRig(mats, geos, false, castShadow), cowX, cowZ + 0.5, 5.1, 2.7, cowX + 3.0, cowZ - 1.8);
    }
    for (let i = 0; i < visCalves; i++) {
      addAnimal(buildCowRig(mats, geos, true, castShadow), cowX, cowZ + 1.0, 4.4, 2.3, cowX + 2.8, cowZ - 1.8);
    }
  }

  if (facilities.gallinero >= 1) {
    const visHens = Math.min(10, counts.gallina.adults);
    const visChicks = Math.min(5, counts.gallina.young);
    for (let i = 0; i < visHens; i++) {
      addAnimal(buildHenRig(mats, geos, false, castShadow), coopX - sideSign * 0.5, coopZ + 1.0, 3.2, 1.6);
    }
    for (let i = 0; i < visChicks; i++) {
      addAnimal(buildHenRig(mats, geos, true, castShadow), coopX - sideSign * 0.8, coopZ + 1.3, 2.9, 1.3);
    }
  }

  if (facilities.porqueriza >= 1) {
    const visPigs = Math.min(6, counts.cerdo.adults);
    const visPiglets = Math.min(4, counts.cerdo.young);
    for (let i = 0; i < visPigs; i++) {
      addAnimal(buildPigRig(mats, geos, false, i % 2 === 0, castShadow), pigX, pigZ + 1.0, 3.2, 2.2, pigX - 1.8, pigZ - 2.1);
    }
    for (let i = 0; i < visPiglets; i++) {
      addAnimal(buildPigRig(mats, geos, true, i % 2 === 1, castShadow), pigX, pigZ + 1.2, 2.9, 1.9);
    }
  }

  if (facilities.ovino >= 1) {
    const visSheep = Math.min(6, counts.oveja.adults);
    const visLambs = Math.min(3, counts.oveja.young);
    const visGoats = Math.min(5, counts.cabra.adults);
    const visKids = Math.min(3, counts.cabra.young);
    for (let i = 0; i < visSheep; i++) {
      addAnimal(buildSheepOrGoatRig(mats, geos, 'sheep', castShadow), sheepX - sideSign * 0.4, sheepZ + 1.0, 4.0, 2.2);
    }
    for (let i = 0; i < visLambs; i++) {
      addAnimal(buildSheepOrGoatRig(mats, geos, 'lamb', castShadow), sheepX - sideSign * 0.4, sheepZ + 1.1, 3.6, 1.9);
    }
    for (let i = 0; i < visGoats; i++) {
      addAnimal(buildSheepOrGoatRig(mats, geos, 'goat', castShadow), sheepX - sideSign * 0.5, sheepZ + 0.9, 4.0, 2.2);
    }
    for (let i = 0; i < visKids; i++) {
      addAnimal(buildSheepOrGoatRig(mats, geos, 'kid', castShadow), sheepX - sideSign * 0.5, sheepZ + 1.0, 3.6, 1.9);
    }
  }

  // Click hit proxy covering the parcel plot
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 2, 5.5, halfD * 2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(0, 2.75, 0);
  hitProxy.layers.set(1);
  if (property) {
    hitProxy.userData = { kind: 'property', property };
  }
  group.add(hitProxy);

  return { group, hitProxy, flagMesh: flag, animals };
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * Math.min(1, t);
}

export function animateLivestockRigs(
  rigs: AnimatedAnimalRig[],
  elapsed: number,
  dt = 0.016,
  playerWorldX?: number,
  playerWorldZ?: number,
) {
  const stepDt = Math.min(0.08, Math.max(0.004, dt));

  for (let i = 0; i < rigs.length; i++) {
    const r = rigs[i];
    r.modeTimer -= stepDt;

    if (r.modeTimer <= 0) {
      const roll = nextRigRand(r);
      if (r.mode === 'walk') {
        if (roll < 0.45) {
          r.mode = 'graze';
          r.modeTimer = 2.8 + nextRigRand(r) * 4.2;
        } else if (roll < 0.65 && r.drinkLocalX !== undefined && r.drinkLocalZ !== undefined) {
          r.mode = 'drink';
          r.targetX = r.drinkLocalX + (nextRigRand(r) - 0.5) * 0.7;
          r.targetZ = r.drinkLocalZ + (nextRigRand(r) - 0.5) * 0.5;
          r.modeTimer = 5.0 + nextRigRand(r) * 3.0;
        } else if (roll < 0.84 && r.kind !== 'hen' && r.kind !== 'chick') {
          r.mode = 'rest';
          r.modeTimer = 5.5 + nextRigRand(r) * 6.5;
        } else {
          r.mode = 'walk';
          r.targetX = r.penCenterX + (nextRigRand(r) * 2 - 1) * r.penHalfW;
          r.targetZ = r.penCenterZ + (nextRigRand(r) * 2 - 1) * r.penHalfD;
          r.modeTimer = 3.2 + nextRigRand(r) * 4.5;
        }
      } else {
        r.mode = 'walk';
        r.targetX = r.penCenterX + (nextRigRand(r) * 2 - 1) * r.penHalfW;
        r.targetZ = r.penCenterZ + (nextRigRand(r) * 2 - 1) * r.penHalfD;
        r.modeTimer = 3.2 + nextRigRand(r) * 4.8;
      }
    }

    let isMoving = false;
    if (r.mode === 'walk' || r.mode === 'drink') {
      const dx = r.targetX - r.curX;
      const dz = r.targetZ - r.curZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.18) {
        isMoving = true;
        const desiredYaw = Math.atan2(dx, dz);
        r.curYaw = lerpAngle(r.curYaw, desiredYaw, stepDt * 4.2);
        const moveDist = Math.min(dist, r.speed * stepDt);
        r.curX += Math.sin(r.curYaw) * moveDist;
        r.curZ += Math.cos(r.curYaw) * moveDist;
      } else if (r.mode === 'walk') {
        r.mode = 'graze';
        r.modeTimer = 2.5 + nextRigRand(r) * 3.5;
      }
    }

    r.root.position.x = r.curX;
    r.root.position.z = r.curZ;
    r.root.rotation.y = r.curYaw;

    // Rest posture interpolation (gentle lie-down / stand-up)
    const targetRest = r.mode === 'rest' ? 1 : 0;
    r.restFactor += (targetRest - r.restFactor) * Math.min(1, stepDt * 3.2);
    const restDrop =
      r.kind === 'cow' || r.kind === 'calf'
        ? 0.34
        : r.kind === 'sheep' || r.kind === 'lamb' || r.kind === 'goat' || r.kind === 'kid'
          ? 0.22
          : 0.14;
    const walkBob = isMoving ? Math.abs(Math.sin(elapsed * 5.4 + r.phase)) * 0.025 : 0;
    const breathe = Math.sin(elapsed * 1.9 + r.phase) * 0.008;
    r.bodyPivot.position.y = -r.restFactor * restDrop + walkBob + breathe;

    // Leg articulation (4-beat / 2-beat gait or folded rest)
    const strideFreq = r.kind === 'hen' || r.kind === 'chick' ? 8.8 : 5.2;
    const strideAmp = isMoving ? (r.kind === 'hen' || r.kind === 'chick' ? 0.38 : 0.26) : 0;
    const gait = elapsed * strideFreq + r.phase * 3;
    for (let l = 0; l < r.legs.length; l++) {
      const sign = l % 2 === 0 ? 1 : -1;
      const walkRot = Math.sin(gait + (l >= 2 ? 0.85 : 0)) * strideAmp * sign;
      const restFold = r.restFactor * (l < 2 ? -0.95 : 0.95);
      r.legs[l].rotation.x = walkRot + restFold;
    }

    // Curious head look toward nearby player walking inside parcel
    let desiredHeadYaw = 0;
    if (playerWorldX !== undefined && playerWorldZ !== undefined && r.mode !== 'drink') {
      const localPX = playerWorldX - r.parcelWorldX;
      const localPZ = playerWorldZ - r.parcelWorldZ;
      const pdx = localPX - r.curX;
      const pdz = localPZ - r.curZ;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist < 4.5 && pDist > 0.25) {
        const angleToPlayer = Math.atan2(pdx, pdz);
        const rel = Math.atan2(Math.sin(angleToPlayer - r.curYaw), Math.cos(angleToPlayer - r.curYaw));
        desiredHeadYaw = Math.max(-0.75, Math.min(0.75, rel));
      }
    }
    r.headYaw += (desiredHeadYaw - r.headYaw) * Math.min(1, stepDt * 3.8);
    r.headPivot.rotation.y = r.headYaw;

    // Head pitch: grazing / pecking / drinking / alert walking
    if (r.kind === 'hen' || r.kind === 'chick') {
      const peck = r.mode === 'graze' ? Math.max(0, Math.sin(elapsed * 6.5 + r.phase * 5)) * 0.72 : Math.sin(elapsed * 4.5 + r.phase) * 0.12;
      r.headPivot.rotation.x = peck;
    } else if (r.mode === 'graze' || (r.mode === 'drink' && !isMoving)) {
      r.headPivot.rotation.x = 0.56 + Math.sin(elapsed * 3.2 + r.phase) * 0.14;
    } else if (r.mode === 'rest') {
      r.headPivot.rotation.x = 0.12 + Math.sin(elapsed * 1.1 + r.phase) * 0.06;
    } else {
      r.headPivot.rotation.x = Math.sin(elapsed * 1.8 + r.phase * 2) * 0.09 + 0.04;
    }

    if (r.tailPivot) {
      r.tailPivot.rotation.z = Math.sin(elapsed * 4.6 + r.phase * 4) * 0.24;
    }
  }
}

export function createLivestockPropertyGroup(
  p: PropertyInfo,
  myUserId: number,
  summary: LivestockParcelSummary | undefined,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): { handles: PropertyVisualHandles; animRigs: AnimatedAnimalRig[] } {
  const spec = LIVESTOCK_PARCELS.find((s) => s.slug === p.slug) ?? {
    index: 1,
    slug: p.slug,
    name: p.name,
    column: p.mapX < PASEO_GANADERO_CENTER_X ? ('west' as const) : ('east' as const),
    row: 0 as const,
    mapX: p.mapX,
    mapY: p.mapY,
    width: p.width,
    height: p.height,
    basePrice: p.basePrice,
    baseIncomePerHour: p.baseIncomePerHour,
    prestigeReward: p.prestigeReward,
  };

  const built = buildLivestockParcelDiorama(spec, summary, p, myUserId, textures, isSoftwareGl);
  built.group.position.set(to3DX(p.mapX), LIVESTOCK_ZONE_BOUNDS.groundY, to3DZ(p.mapY));

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.35, 24),
    new THREE.MeshBasicMaterial({
      color: p.ownerUserId === myUserId ? 0x22c55e : p.ownerUserId ? 0xf59e0b : 0x38bdf8,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set((spec.column === 'west' ? 1 : -1) * 19.2, 0.11, -0.5);
  built.group.add(ring);

  return {
    handles: {
      group: built.group,
      hitProxy: built.hitProxy,
      flagMesh: built.flagMesh,
      horses: [],
      waterShimmer: null,
      smokePuffs: [],
    },
    animRigs: built.animals,
  };
}

export interface LivestockInfrastructureBundle {
  group: THREE.Group;
  hitProxies: THREE.Mesh[];
  boxColliders: LivestockBoxCollider[];
}

export function createLivestockInfrastructure(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): LivestockInfrastructureBundle {
  const mats = getLivestockMaterials(textures);
  const castShadow = !isSoftwareGl;
  const group = new THREE.Group();
  const hitProxies: THREE.Mesh[] = [];
  const boxColliders: LivestockBoxCollider[] = [];
  const gy = LIVESTOCK_ZONE_BOUNDS.groundY;

  const linkStartY = 1524;
  const linkEndY = 1775;
  const linkLen3D = (linkEndY - linkStartY) * WORLD_SCALE;
  const linkCenterZ = to3DZ((linkStartY + linkEndY) * 0.5);
  for (const branchX of [-2360, -2120]) {
    const link = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, linkLen3D), mats.cobbleMat);
    link.position.set(to3DX(branchX), gy + 0.02, linkCenterZ);
    link.receiveShadow = true;
    group.add(link);
  }
  const collector = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.12, 5.0), mats.cobbleMat);
  collector.position.set(to3DX(PASEO_GANADERO_CENTER_X), gy + 0.02, to3DZ(1775));
  collector.receiveShadow = true;
  group.add(collector);

  const paseoLen3D = (3290 - 1790) * WORLD_SCALE;
  const paseoCenterZ = to3DZ((1790 + 3290) * 0.5);
  const paseoX = to3DX(PASEO_GANADERO_CENTER_X);
  const paseoWalkway = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.12, paseoLen3D), mats.cobbleMat);
  paseoWalkway.position.set(paseoX, gy + 0.02, paseoCenterZ);
  paseoWalkway.receiveShadow = true;
  group.add(paseoWalkway);

  for (const side of [-1, 1]) {
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, paseoLen3D), mats.graniteKerbMat);
    kerb.position.set(paseoX + side * 4.05, gy + 0.04, paseoCenterZ);
    kerb.receiveShadow = true;
    group.add(kerb);
  }

  for (const laneY of [2025, 2440, 2860, 3270]) {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(92.0, 0.1, 4.6), mats.gravelMat);
    lane.position.set(paseoX, gy + 0.015, to3DZ(laneY));
    lane.receiveShadow = true;
    group.add(lane);
  }

  for (const ly of [1860, 2060, 2230, 2440, 2650, 2860, 3070, 3240]) {
    for (const side of [-1, 1]) {
      const lx = paseoX + side * 5.2;
      const lz = to3DZ(ly);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 8), mats.darkIronMat);
      lamp.position.set(lx, gy + 1.6, lz);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
      );
      bulb.position.set(lx, gy + 3.25, lz);
      group.add(lamp, bulb);

      if (ly === 2130 || ly === 2550 || ly === 2970) {
        const tree = createTree(mats, side > 0, castShadow);
        tree.position.set(paseoX + side * 7.2, gy, to3DZ(ly));
        group.add(tree);

        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.48, 1.85), mats.woodPostMat);
        bench.position.set(paseoX + side * 3.15, gy + 0.24, to3DZ(ly + 32));
        bench.castShadow = castShadow;
        group.add(bench);
      }
    }
  }

  // MERCADONA AGRO LOGISTICS DOCK & REFRIGERATED TRUCK
  const dockG = new THREE.Group();
  dockG.position.set(to3DX(MERCADONA_AGRO_DOCK.x), gy, to3DZ(MERCADONA_AGRO_DOCK.y));
  const dockPad = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.14, 7.2), mats.concreteMat);
  dockPad.position.set(0, 0.05, 0);
  dockPad.receiveShadow = true;
  dockG.add(dockPad);

  for (const cx of [-4.6, 4.6]) {
    for (const cz of [-2.6, 2.2]) {
      addBox(dockG, 0.24, 3.6, 0.24, cx, 0.1, cz, mats.darkIronMat, castShadow);
    }
  }
  addBox(dockG, 10.2, 0.28, 5.6, 0, 3.65, -0.2, mats.mercadonaGreenMat, castShadow);
  const mercaTex = getSignTexture(
    'mercadona-agro-dock',
    'MERCADONA AGRO · JEREZ SUR',
    'RECOGIDA DIARIA · LECHE · HUEVOS · CARNE · QUESO',
    '#0F6B36',
    '#FFFFFF',
    '#FDE047',
  );
  const mercaSign = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 1.15, 0.14),
    new THREE.MeshBasicMaterial({ map: mercaTex }),
  );
  mercaSign.position.set(0, 4.35, 2.58);
  dockG.add(mercaSign);

  const truckG = new THREE.Group();
  truckG.position.set(-1.8, 0.12, 0.1);
  addBox(truckG, 2.4, 2.15, 4.6, 0, 0.65, -1.0, mats.mercadonaCreamMat, castShadow);
  addBox(truckG, 2.44, 0.35, 4.64, 0, 1.45, -1.0, mats.mercadonaGreenMat, false);
  addBox(truckG, 1.25, 0.55, 0.65, 0, 2.22, 1.55, mats.galvSteelMat, false);
  addBox(truckG, 2.25, 1.65, 1.75, 0, 0.52, 2.15, mats.mercadonaCreamMat, castShadow);
  addBox(truckG, 2.05, 0.72, 0.12, 0, 1.32, 3.02, mats.cabGlassMat, false);
  for (const tx of [-1.05, 1.05]) {
    for (const tz of [-2.3, -1.35, 2.15]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), mats.tireRubberMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(tx, 0.42, tz);
      wheel.castShadow = castShadow;
      truckG.add(wheel);
    }
  }
  dockG.add(truckG);

  for (const [px, pz] of [
    [2.6, -1.1],
    [3.8, -1.1],
    [2.8, 0.6],
  ]) {
    addBox(dockG, 0.95, 0.14, 0.95, px, 0.1, pz, mats.woodPostMat, false);
    addBox(dockG, 0.78, 0.56, 0.78, px, 0.24, pz, mats.mercadonaGreenMat, castShadow);
    addBox(dockG, 0.72, 0.45, 0.72, px, 0.8, pz, mats.strawMat, castShadow);
  }

  const dockHit = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 4.8, 7.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  dockHit.position.set(0, 2.4, 0);
  dockHit.layers.set(1);
  const mercaLandmark = LANDMARKS.find((l) => l.id === MERCADONA_AGRO_DOCK.id);
  if (mercaLandmark) {
    dockHit.userData = { kind: 'landmark', landmark: mercaLandmark };
  }
  dockG.add(dockHit);
  hitProxies.push(dockHit);

  boxColliders.push({
    minX: MERCADONA_AGRO_DOCK.x - 52,
    maxX: MERCADONA_AGRO_DOCK.x + 52,
    minY: MERCADONA_AGRO_DOCK.y - 36,
    maxY: MERCADONA_AGRO_DOCK.y + 32,
  });

  group.add(dockG);

  return { group, hitProxies, boxColliders };
}

export function buildLivestockParcelColliders(
  p: PropertyInfo,
  myUserId: number,
  summary?: LivestockParcelSummary,
): LivestockBoxCollider[] {
  const col = p.mapX < PASEO_GANADERO_CENTER_X ? 'west' : 'east';
  const sideSign = col === 'west' ? 1 : -1;
  const cx = p.mapX;
  const cy = p.mapY;
  const m2p = 1 / WORLD_SCALE;
  const halfW = (p.width * WORLD_SCALE) * 0.5;
  const halfD = (p.height * WORLD_SCALE) * 0.5;
  const isOwnedByMe = p.ownerUserId !== null && p.ownerUserId === myUserId;

  const boxFromLocal = (lx: number, lz: number, hwM: number, hdM: number): LivestockBoxCollider => ({
    minX: cx + (lx - hwM) * m2p,
    maxX: cx + (lx + hwM) * m2p,
    minY: cy + (lz - hdM) * m2p,
    maxY: cy + (lz + hdM) * m2p,
  });

  const colliders: LivestockBoxCollider[] = [
    // Solid outer perimeter fence walls on ALL parcels so players cannot cut across neighboring plots
    boxFromLocal(0, -halfD, halfW, 0.35), // North fence
    boxFromLocal(0, halfD, halfW, 0.35), // South fence
    boxFromLocal(-sideSign * halfW, 0, 0.35, halfD), // Outer back fence
    boxFromLocal(sideSign * halfW, (-halfD - 2.9) * 0.5, 0.35, (halfD - 2.9) * 0.5), // Gate north half
    boxFromLocal(sideSign * halfW, (1.9 + halfD) * 0.5, 0.35, (halfD - 1.9) * 0.5), // Gate south half
  ];

  // Closed entrance gate blocks non-owners AND unbought parcels!
  if (!isOwnedByMe) {
    colliders.push(boxFromLocal(sideSign * halfW, -0.5, 0.45, 2.45));
    return colliders;
  }

  // Interior building colliders ONLY when built
  const fac = summary?.facilities;
  if (!fac || fac.establo >= 1) {
    colliders.push(boxFromLocal(-sideSign * 10.6, -7.6, 5.2, 3.3));
  }
  if (!fac || fac.almacen >= 1) {
    colliders.push(boxFromLocal(-sideSign * 17.5, -6.6, 1.5, 3.2));
    colliders.push(boxFromLocal(sideSign * 1.4, -8.4, 4.6, 2.7));
  }
  if (!fac || fac.gallinero >= 1) {
    colliders.push(boxFromLocal(sideSign * 14.4, -9.1, 1.8, 1.4));
  }

  return colliders;
}
