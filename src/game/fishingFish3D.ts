import * as THREE from 'three';
import { FISH_SPECIES, MEGALODON_SLUG } from '../shared/constants.ts';
import type { FishSpeciesDef } from '../shared/types.ts';
import { LAKE_RADIUS, sampleLakeWave } from './fishingLake3D.ts';

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type BodyArchetype =
  | 'shark'
  | 'eel'
  | 'torpedo'
  | 'gar'
  | 'sturgeon'
  | 'catfish'
  | 'disc'
  | 'zander'
  | 'carp'
  | 'slender';

function getSpeciesArchetype(species: FishSpeciesDef): BodyArchetype {
  const s = species.slug;
  if (s === MEGALODON_SLUG || species.pattern === 'shark') return 'shark';
  if (s === 'anguila-salado') return 'eel';
  if (s === 'pejelagarto-sierra') return 'gar';
  if (s === 'lucio-gazul') return 'torpedo';
  if (s === 'esturion-andaluz') return 'sturgeon';
  if (s === 'siluro-hondo' || s === 'barbo-serrano' || s === 'gobio-piedra') return 'catfish';
  if (s === 'opah-dorado-pinar' || s === 'perca-sol-brava') return 'disc';
  if (s === 'lucioperca-embalse' || s === 'black-bass-alcala') return 'zander';
  if (
    s === 'carpa-imperial-coracha' ||
    s === 'rey-del-barbate' ||
    s === 'koi-fantasma' ||
    s === 'carpin-orilla' ||
    s === 'tenca-verdosa'
  ) {
    return 'carp';
  }
  return 'slender';
}

/** Exact radial profile r(t) along spine t in [0=snout(+Z), 1=tail(-Z)] used identically by body lathe AND every fin/eye/barbel! */
function evalBodyProfile(arch: BodyArchetype, t: number): number {
  const ct = THREE.MathUtils.clamp(t, 0, 1);
  // Sleek hydrodynamic fish fuselage: tapered snout -> full shoulder -> slender peduncle
  let r = Math.sin(Math.pow(ct, 0.86) * Math.PI);
  if (arch === 'eel') {
    r = Math.pow(Math.sin(ct * Math.PI), 0.44) * 0.84;
  } else if (arch === 'gar') {
    const snoutW = Math.sin(Math.pow(0.3, 0.84) * Math.PI);
    r = ct <= 0.3
      ? Math.pow(ct / 0.3, 0.88) * snoutW
      : Math.sin(Math.pow(ct, 0.84) * Math.PI);
  } else if (arch === 'torpedo') {
    r = Math.sin(Math.pow(ct, 0.82) * Math.PI) * (0.92 + 0.1 * Math.sin(ct * Math.PI));
  } else if (arch === 'disc') {
    r = Math.sin(Math.pow(ct, 0.92) * Math.PI) * 1.04;
  } else if (arch === 'shark') {
    r = Math.sin(Math.pow(ct, 0.86) * Math.PI) * (1 - 0.14 * ct * ct);
  } else if (arch === 'catfish') {
    r = Math.sin(Math.pow(ct, 0.74) * Math.PI);
  } else if (arch === 'sturgeon') {
    r = Math.sin(Math.pow(ct, 0.86) * Math.PI) * (0.96 - 0.08 * ct);
  }
  return Math.max(0.004, r);
}

/**
 * Generates anatomically UV-aligned 512x256 PBR maps for LatheGeometry (`rotateX(PI/2)`):
 * - Horizontal axis `x` = circumference `phi` (edges 0 & W = BELLY -Y; W*0.25 & W*0.75 = FLANKS; center W*0.5 = DORSAL +Y)
 * - Vertical axis `y` = length `t` (bottom `H` = snout +Z due to CanvasTexture flipY; top `0` = tail -Z)
 */
function createFishPbrTextures(species: FishSpeciesDef, arch: BodyArchetype, maxAnisotropy: number) {
  const w = 512;
  const h = 256;

  const aC = document.createElement('canvas');
  aC.width = w; aC.height = h;
  const aCtx = aC.getContext('2d')!;

  const bC = document.createElement('canvas');
  bC.width = w; bC.height = h;
  const bCtx = bC.getContext('2d')!;

  const rC = document.createElement('canvas');
  rC.width = w; rC.height = h;
  const rCtx = rC.getContext('2d')!;

  const mC = document.createElement('canvas');
  mC.width = w; mC.height = h;
  const mCtx = mC.getContext('2d')!;

  const rand = makeRand(hashStr(species.slug));

  const bodyCol = new THREE.Color(species.bodyColor);
  const dorsalCol = bodyCol.clone().multiplyScalar(0.58);
  const flankCol = bodyCol.clone().lerp(new THREE.Color(species.bellyColor), 0.24);
  const bellyCol = new THREE.Color(species.bellyColor);

  const dg = aCtx.createLinearGradient(0, 0, w, 0);
  dg.addColorStop(0.0, `#${bellyCol.getHexString()}`);
  dg.addColorStop(0.14, `#${flankCol.getHexString()}`);
  dg.addColorStop(0.32, `#${bodyCol.getHexString()}`);
  dg.addColorStop(0.5, `#${dorsalCol.getHexString()}`);
  dg.addColorStop(0.68, `#${bodyCol.getHexString()}`);
  dg.addColorStop(0.86, `#${flankCol.getHexString()}`);
  dg.addColorStop(1.0, `#${bellyCol.getHexString()}`);
  aCtx.fillStyle = dg;
  aCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = 'rgb(122,122,122)';
  bCtx.fillRect(0, 0, w, h);

  const rg = rCtx.createLinearGradient(0, 0, w, 0);
  rg.addColorStop(0.0, 'rgb(36,36,36)');
  rg.addColorStop(0.25, 'rgb(44,44,44)');
  rg.addColorStop(0.5, 'rgb(64,64,64)');
  rg.addColorStop(0.75, 'rgb(44,44,44)');
  rg.addColorStop(1.0, 'rgb(36,36,36)');
  rCtx.fillStyle = rg;
  rCtx.fillRect(0, 0, w, h);

  const isMirror = species.slug === 'saboga-rio' || species.slug === 'alburno-plateado' || species.rarity === 'legendario';
  const flankMetal = arch === 'shark' ? 18 : arch === 'catfish' || arch === 'eel' ? 28 : isMirror ? 210 : 125;
  const mg = mCtx.createLinearGradient(0, 0, w, 0);
  mg.addColorStop(0.0, 'rgb(18,18,18)');
  mg.addColorStop(0.24, `rgb(${flankMetal},${flankMetal},${flankMetal})`);
  mg.addColorStop(0.5, 'rgb(28,28,28)');
  mg.addColorStop(0.76, `rgb(${flankMetal},${flankMetal},${flankMetal})`);
  mg.addColorStop(1.0, 'rgb(18,18,18)');
  mCtx.fillStyle = mg;
  mCtx.fillRect(0, 0, w, h);

  if (arch !== 'shark' && arch !== 'eel' && species.slug !== 'siluro-hondo') {
    const scaleW = arch === 'carp' ? 16 : arch === 'gar' || arch === 'sturgeon' ? 14 : 11;
    const scaleH = arch === 'carp' ? 15 : 11;
    const rows = Math.floor((h * 0.77) / scaleH);

    for (let r = 0; r < rows; r++) {
      const y = r * scaleH;
      const offset = (r % 2) * (scaleW * 0.5);
      for (let x = -scaleW; x < w + scaleW; x += scaleW) {
        const cx = x + offset;
        const distBelly = Math.min(cx / w, 1 - cx / w);
        const bellyFade = THREE.MathUtils.clamp(distBelly * 5.2, 0.25, 1.0);

        if (arch === 'gar') {
          aCtx.strokeStyle = `rgba(12,18,8,${0.32 * bellyFade})`;
          aCtx.lineWidth = 1.4;
          aCtx.beginPath();
          aCtx.moveTo(cx, y);
          aCtx.lineTo(cx + scaleW * 0.5, y + scaleH * 0.5);
          aCtx.lineTo(cx, y + scaleH);
          aCtx.lineTo(cx - scaleW * 0.5, y + scaleH * 0.5);
          aCtx.closePath();
          aCtx.stroke();

          bCtx.fillStyle = 'rgba(205,205,205,0.45)';
          bCtx.beginPath();
          bCtx.moveTo(cx, y + 1);
          bCtx.lineTo(cx + scaleW * 0.45, y + scaleH * 0.5);
          bCtx.lineTo(cx, y + scaleH - 1);
          bCtx.lineTo(cx - scaleW * 0.45, y + scaleH * 0.5);
          bCtx.closePath();
          bCtx.fill();
        } else {
          aCtx.strokeStyle = `rgba(8,10,12,${(arch === 'carp' ? 0.26 : 0.16) * bellyFade})`;
          aCtx.lineWidth = arch === 'carp' ? 1.35 : 0.9;
          aCtx.beginPath();
          aCtx.arc(cx, y + scaleH * 0.55, scaleW * 0.52, Math.PI * 1.12, Math.PI * 1.88);
          aCtx.stroke();

          aCtx.strokeStyle = `rgba(255,255,255,${0.14 * bellyFade})`;
          aCtx.lineWidth = 0.7;
          aCtx.beginPath();
          aCtx.arc(cx, y + scaleH * 0.62, scaleW * 0.45, Math.PI * 1.18, Math.PI * 1.82);
          aCtx.stroke();

          bCtx.strokeStyle = `rgba(225,225,225,${0.62 * bellyFade})`;
          bCtx.lineWidth = 1.6;
          bCtx.beginPath();
          bCtx.arc(cx, y + scaleH * 0.52, scaleW * 0.48, Math.PI * 1.14, Math.PI * 1.86);
          bCtx.stroke();

          rCtx.strokeStyle = `rgba(85,85,85,${0.4 * bellyFade})`;
          rCtx.lineWidth = 1.2;
          rCtx.beginPath();
          rCtx.arc(cx, y + scaleH * 0.52, scaleW * 0.48, Math.PI * 1.14, Math.PI * 1.86);
          rCtx.stroke();
        }
      }
    }
  }

  if (species.slug === 'trucha-arcoiris-real') {
    for (const fx of [w * 0.25, w * 0.75]) {
      const rgb = aCtx.createLinearGradient(fx - 34, 0, fx + 34, 0);
      rgb.addColorStop(0, 'rgba(244,114,182,0)');
      rgb.addColorStop(0.5, 'rgba(236,72,153,0.78)');
      rgb.addColorStop(1, 'rgba(244,114,182,0)');
      aCtx.fillStyle = rgb;
      aCtx.fillRect(fx - 34, h * 0.14, 68, h * 0.65);
    }
  }

  if (species.slug === 'opah-dorado-pinar') {
    for (let i = 0; i < 65; i++) {
      const sx = w * (0.14 + rand() * 0.72);
      const sy = h * (0.14 + rand() * 0.64);
      const rr = 3 + rand() * 4.2;
      aCtx.fillStyle = 'rgba(248,250,252,0.72)';
      aCtx.beginPath();
      aCtx.ellipse(sx, sy, rr * 1.25, rr * 0.85, 0, 0, Math.PI * 2);
      aCtx.fill();
      mCtx.fillStyle = 'rgb(235,235,235)';
      mCtx.beginPath();
      mCtx.ellipse(sx, sy, rr * 1.25, rr * 0.85, 0, 0, Math.PI * 2);
      mCtx.fill();
    }
  } else if (species.slug === 'koi-fantasma') {
    for (let i = 0; i < 14; i++) {
      const sx = w * (0.15 + rand() * 0.7);
      const sy = h * (0.1 + rand() * 0.68);
      aCtx.fillStyle = i % 3 === 0 ? 'rgba(245,158,11,0.78)' : 'rgba(248,250,252,0.85)';
      aCtx.beginPath();
      aCtx.ellipse(sx, sy, 16 + rand() * 24, 12 + rand() * 18, rand() * 2, 0, Math.PI * 2);
      aCtx.fill();
    }
  } else if (species.pattern === 'spots') {
    for (let i = 0; i < 58; i++) {
      const sx = w * (0.16 + rand() * 0.68);
      const sy = h * (0.1 + rand() * 0.68);
      const r = 2.5 + rand() * 5.2;
      aCtx.fillStyle = i % 4 === 0 ? species.finColor : 'rgba(16,14,12,0.48)';
      aCtx.beginPath();
      aCtx.arc(sx, sy, r, 0, Math.PI * 2);
      aCtx.fill();
    }
  } else if (species.pattern === 'stripe') {
    for (let y = h * 0.14; y < h * 0.74; y += 26) {
      aCtx.fillStyle = 'rgba(12,18,14,0.34)';
      aCtx.beginPath();
      aCtx.ellipse(w * 0.5, y, w * 0.34, 7.5, 0, 0, Math.PI * 2);
      aCtx.fill();
    }
  } else if (species.pattern === 'crown') {
    for (const fx of [w * 0.25, w * 0.75]) {
      const cg = aCtx.createLinearGradient(fx - 28, 0, fx + 28, 0);
      cg.addColorStop(0, 'rgba(254,240,138,0)');
      cg.addColorStop(0.5, 'rgba(254,240,138,0.65)');
      cg.addColorStop(1, 'rgba(254,240,138,0)');
      aCtx.fillStyle = cg;
      aCtx.fillRect(fx - 28, h * 0.12, 56, h * 0.68);
    }
  } else if (arch === 'shark') {
    for (const fx of [w * 0.24, w * 0.76]) {
      aCtx.strokeStyle = 'rgba(220,38,38,0.72)';
      aCtx.lineWidth = 3.2;
      for (let gIdx = 0; gIdx < 5; gIdx++) {
        const gy = h * 0.66 + gIdx * 10;
        aCtx.beginPath();
        aCtx.moveTo(fx - 24, gy);
        aCtx.lineTo(fx + 24, gy - 3);
        aCtx.stroke();

        bCtx.strokeStyle = 'rgb(40,40,40)';
        bCtx.lineWidth = 3.4;
        bCtx.beginPath();
        bCtx.moveTo(fx - 24, gy);
        bCtx.lineTo(fx + 24, gy - 3);
        bCtx.stroke();
      }
    }
  }

  if (arch !== 'shark' && arch !== 'eel') {
    for (const fx of [w * 0.25, w * 0.75]) {
      aCtx.strokeStyle = 'rgba(10,12,14,0.34)';
      aCtx.lineWidth = 2.6;
      aCtx.beginPath();
      aCtx.arc(fx, h * 0.78, 38, Math.PI * 1.15, Math.PI * 1.85);
      aCtx.stroke();

      bCtx.strokeStyle = 'rgb(52,52,52)';
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.arc(fx, h * 0.78, 38, Math.PI * 1.15, Math.PI * 1.85);
      bCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(aC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rC);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  const metalnessMap = new THREE.CanvasTexture(mC);
  metalnessMap.wrapS = THREE.RepeatWrapping;
  metalnessMap.anisotropy = maxAnisotropy;

  const fC = document.createElement('canvas');
  fC.width = 128; fC.height = 128;
  const fCtx = fC.getContext('2d')!;
  fCtx.fillStyle = '#ffffff';
  fCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 24; i++) {
    fCtx.strokeStyle = i % 2 === 0 ? 'rgba(20,24,28,0.28)' : 'rgba(255,255,255,0.45)';
    fCtx.lineWidth = 2;
    fCtx.beginPath();
    fCtx.moveTo(0, 64);
    fCtx.lineTo(128, (i / 23) * 128);
    fCtx.stroke();
  }
  const finMap = new THREE.CanvasTexture(fC);
  finMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap, metalnessMap, finMap };
}

export interface FishModel3D {
  group: THREE.Group;
  tailPivot: THREE.Group;
  pecLeftPivot: THREE.Group;
  pecRightPivot: THREE.Group;
  species: FishSpeciesDef;
  length: number;
  animate: (elapsed: number, swimFreq: number, swimAmp: number, tiredAmt?: number) => void;
  dispose: () => void;
}

/**
 * Blender-grade multi-part procedural PBR 3D builder covering ALL 23 species from FISH_SPECIES:
 * - Every fin base strictly traces `evalBodyProfile(arch, t)` so zero fins float or detach!
 * - Tail & dorsal/anal fins strictly extend backward (-Z) with accurate right-handed rotation.
 * - Symmetrical horizontal-plane pectoral fins nested in dedicated shoulder pivots.
 * - Eyes & barbels anchored cleanly to the exact evaluated head surface contour.
 */
export function buildPbrFishModel(species: FishSpeciesDef, maxAnisotropy: number, scaleMult = 1): FishModel3D {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => { geos.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T) => { mats.push(m); return m; };

  const arch = getSpeciesArchetype(species);
  const isMega = arch === 'shark';
  const isCrown = species.pattern === 'crown';

  const tex = createFishPbrTextures(species, arch, maxAnisotropy);
  texs.push(tex.map, tex.bumpMap, tex.roughnessMap, tex.metalnessMap, tex.finMap);

  const bodyMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: arch === 'gar' || arch === 'sturgeon' ? 0.05 : arch === 'carp' ? 0.032 : 0.02,
    roughnessMap: tex.roughnessMap,
    roughness: isMega ? 0.65 : 0.55,
    metalnessMap: tex.metalnessMap,
    metalness: 0.92,
    clearcoat: 0.95,
    clearcoatRoughness: 0.07,
    iridescence: species.rarity === 'legendario' ? 0.95 : species.rarity === 'epico' ? 0.72 : 0.42,
    iridescenceIOR: 1.44,
  }));

  const finMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(species.finColor),
    map: tex.finMap,
    bumpMap: tex.finMap,
    bumpScale: 0.015,
    transparent: !isMega,
    opacity: isMega ? 1.0 : 0.86,
    roughness: 0.24,
    metalness: isCrown ? 0.45 : 0.14,
    clearcoat: 0.84,
    iridescence: species.rarity === 'legendario' ? 0.65 : 0.22,
    side: THREE.DoubleSide,
  }));

  const eyeIrisMat = trackMat(new THREE.MeshStandardMaterial({
    color: isMega ? 0xdc2626 : arch === 'zander' ? 0x34d399 : isCrown ? 0xfacc15 : 0xfbbf24,
    emissive: isMega ? 0x991b1b : arch === 'zander' ? 0x064e3b : 0x000000,
    emissiveIntensity: isMega ? 1.25 : arch === 'zander' ? 0.45 : 0,
    roughness: 0.14,
    metalness: 0.3,
  }));
  const eyePupilMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x04070b,
    roughness: 0.04,
    clearcoat: 1.0,
  }));

  const baseLen = isMega
    ? 4.7
    : arch === 'gar' || arch === 'torpedo' || arch === 'sturgeon' || arch === 'catfish'
      ? 1.48
      : arch === 'eel'
        ? 1.58
        : arch === 'disc'
          ? 1.05
          : Math.max(0.64, Math.min(1.28, 0.58 + Math.log10(Math.max(100, species.maxGrams)) * 0.2));
  const length = baseLen * scaleMult;

  const widthR =
    arch === 'eel' ? length * 0.064
      : arch === 'gar' ? length * 0.072
        : arch === 'torpedo' ? length * 0.098
          : arch === 'disc' ? length * 0.115
            : arch === 'shark' ? length * 0.158
              : arch === 'carp' ? length * 0.145
                : length * 0.13;

  const heightR =
    arch === 'eel' ? length * 0.072
      : arch === 'gar' ? length * 0.084
        : arch === 'torpedo' ? length * 0.12
          : arch === 'disc' ? length * 0.34
            : arch === 'shark' ? length * 0.168
              : arch === 'carp' ? length * 0.22
                : length * 0.185;

  const zAt = (t: number) => (0.5 - t) * length;
  const topYAt = (t: number) => evalBodyProfile(arch, t) * heightR;
  const sideXAt = (t: number) => evalBodyProfile(arch, t) * widthR;

  // 1. Sculpted Lathe body (snout +Z at t=0 -> tapered caudal peduncle -Z at t=1)
  const lathePts: THREE.Vector2[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    lathePts.push(new THREE.Vector2(evalBodyProfile(arch, t), zAt(t)));
  }
  const bodyGeo = trackGeo(new THREE.LatheGeometry(lathePts, 24));
  bodyGeo.rotateX(Math.PI / 2); // +Z snout, -Z tail stalk, +Y dorsal, -Y belly
  bodyGeo.scale(widthR, heightR, 1);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = false;
  group.add(bodyMesh);

  /**
   * Builds a vertical sagittal fin directly in world X=0 plane along spine [tStart -> tEnd] (`tEnd > tStart`),
   * with its root tucked cleanly inside the evaluated dorsal (+1) or ventral (-1) spine curve so ZERO gaps ever exist!
   */
  const addSpineFin = (
    tStart: number,
    tEnd: number,
    peakHeight: number,
    sideSign: 1 | -1,
    thickness: number,
    mat: THREE.Material,
    archMode: 'swept' | 'long' | 'ribbon' = 'swept',
  ) => {
    const z0 = zAt(tStart);
    const z1 = zAt(tEnd);
    const span = Math.max(0.02, z0 - z1); // positive because tStart < tEnd
    const yRoot0 = topYAt(tStart) * 0.72 * sideSign;
    const yRootMid = topYAt((tStart + tEnd) * 0.5) * 0.72 * sideSign;
    const yRoot1 = topYAt(tEnd) * 0.72 * sideSign;
    const yRim0 = topYAt(tStart) * 0.96 * sideSign;
    const yRim1 = topYAt(tEnd) * 0.96 * sideSign;

    // Draw in 2D (x = local Z offset [0 .. -span], y = world Y), then rotateY(-PI/2) -> x_2d maps strictly to +z_local!
    const s = new THREE.Shape();
    s.moveTo(0, yRoot0);
    if (archMode === 'ribbon') {
      s.lineTo(0, yRim0 + peakHeight * 0.45 * sideSign);
      s.quadraticCurveTo(-span * 0.5, yRim0 + peakHeight * sideSign, -span, yRim1 + peakHeight * 0.35 * sideSign);
      s.lineTo(-span, yRoot1);
    } else if (archMode === 'long') {
      s.quadraticCurveTo(-span * 0.16, yRim0 + peakHeight * 1.05 * sideSign, -span * 0.35, yRim0 + peakHeight * 0.95 * sideSign);
      s.quadraticCurveTo(-span * 0.75, yRim1 + peakHeight * 0.72 * sideSign, -span, yRim1 + peakHeight * 0.15 * sideSign);
      s.lineTo(-span, yRoot1);
    } else {
      s.quadraticCurveTo(-span * 0.25, yRim0 + peakHeight * 1.12 * sideSign, -span * 0.55, yRim0 + peakHeight * 0.92 * sideSign);
      s.quadraticCurveTo(-span * 0.8, yRim1 + peakHeight * 0.45 * sideSign, -span, yRim1);
      s.lineTo(-span, yRoot1);
    }
    s.quadraticCurveTo(-span * 0.5, yRootMid, 0, yRoot0);
    s.closePath();

    const geo = trackGeo(new THREE.ExtrudeGeometry(s, {
      depth: thickness,
      bevelEnabled: true,
      bevelSize: isMega ? 0.018 : 0.003,
      bevelThickness: isMega ? 0.018 : 0.003,
      bevelSegments: 1,
    }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.y = -Math.PI / 2; // x_2d (-span..0) -> -Z; z_extrude (0..thickness) -> -X
    mesh.position.set(thickness * 0.5, 0, z0); // centered at X=0, anchored at z0!
    group.add(mesh);
  };

  // 2. Dorsal & Anal Fins (tightly seated along exact spine contour!)
  const finDepth = isMega ? 0.1 : Math.max(0.011, widthR * 0.14);
  if (arch === 'eel') {
    addSpineFin(0.28, 0.95, heightR * 0.52, 1, finDepth, finMat, 'ribbon');
    addSpineFin(0.45, 0.95, heightR * 0.42, -1, finDepth, finMat, 'ribbon');
  } else {
    if (arch === 'torpedo' || arch === 'gar' || arch === 'sturgeon') {
      addSpineFin(0.64, 0.82, length * 0.125, 1, finDepth, finMat, 'swept');
    } else if (arch === 'carp') {
      addSpineFin(0.33, 0.72, length * 0.175, 1, finDepth, finMat, 'long');
    } else if (arch === 'catfish') {
      const dfH = species.slug === 'siluro-hondo' ? length * 0.085 : length * 0.15;
      addSpineFin(0.30, 0.46, dfH, 1, finDepth, finMat, 'swept');
    } else if (isMega) {
      addSpineFin(0.34, 0.55, length * 0.24, 1, finDepth, bodyMat, 'swept');
    } else {
      addSpineFin(0.35, 0.62, arch === 'disc' ? length * 0.19 : length * 0.145, 1, finDepth, finMat, 'swept');
    }

    // Secondary dorsal fin (for zander/bass/shark) or salmonid adipose fin
    if (arch === 'zander' || isMega || species.slug === 'trucha-arcoiris-real' || species.slug === 'trucha-alcornocales') {
      const d2H = arch === 'zander' ? length * 0.125 : length * 0.065;
      addSpineFin(0.66, 0.8, d2H, 1, finDepth * 0.85, isMega ? bodyMat : finMat, 'swept');
    }

    // Ventral Anal Fin
    if (arch === 'catfish') {
      addSpineFin(0.55, 0.88, length * 0.095, -1, finDepth * 0.9, finMat, 'ribbon');
    } else {
      addSpineFin(0.66, 0.84, arch === 'disc' ? length * 0.16 : length * 0.1, -1, finDepth * 0.85, isMega ? bodyMat : finMat, 'swept');
    }

    // Pelvic Fin Pair (ventral-side symmetrical fins sweeping backward -Z beneath torso, zero negative scale!)
    const pelvT = 0.48;
    const pelvY = -topYAt(pelvT) * 0.78;
    const pelvZ = zAt(pelvT);
    const pvL = length * 0.11;
    const pvW = widthR * 0.56;
    const pelvThickness = Math.max(0.004, widthR * 0.045);

    const makePelvicGeo = (xSign: 1 | -1) => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      if (xSign === 1) {
        sh.quadraticCurveTo(pvW * 0.78, -pvL * 0.35, pvW, -pvL);
        sh.quadraticCurveTo(pvW * 0.2, -pvL * 0.75, 0, -pvL * 0.25);
      } else {
        sh.quadraticCurveTo(-pvW * 0.2, -pvL * 0.75, -pvW, -pvL);
        sh.quadraticCurveTo(-pvW * 0.78, -pvL * 0.35, 0, -pvL * 0.25);
      }
      sh.closePath();
      const g = trackGeo(new THREE.ExtrudeGeometry(sh, { depth: pelvThickness, bevelEnabled: false }));
      g.rotateX(Math.PI / 2); // -Y -> -Z (backward!), +Z depth -> -Y
      g.translate(0, pelvThickness * 0.5, 0);
      return g;
    };

    const pelvLeftMesh = new THREE.Mesh(makePelvicGeo(1), isMega ? bodyMat : finMat);
    pelvLeftMesh.position.set(sideXAt(pelvT) * 0.34, pelvY, pelvZ);
    pelvLeftMesh.rotation.set(0.08, 0.18, -0.45);

    const pelvRightMesh = new THREE.Mesh(makePelvicGeo(-1), isMega ? bodyMat : finMat);
    pelvRightMesh.position.set(-sideXAt(pelvT) * 0.34, pelvY, pelvZ);
    pelvRightMesh.rotation.set(0.08, -0.18, 0.45);
    group.add(pelvLeftMesh, pelvRightMesh);
  }

  // Ornate armored dorsal scutes on Sturgeon (hugging exact spine topYAt(t)!)
  if (arch === 'sturgeon') {
    const scuteGeo = trackGeo(new THREE.ConeGeometry(widthR * 0.16, heightR * 0.24, 4));
    for (let s = 0; s < 5; s++) {
      const ts = 0.24 + s * 0.08;
      const sc = new THREE.Mesh(scuteGeo, finMat);
      sc.position.set(0, topYAt(ts) * 0.94, zAt(ts));
      sc.rotation.x = -0.28; // angled cleanly backward toward tail!
      group.add(sc);
    }
  }

  // 3. Anatomically angled Lateral-Fan Pectoral Fins inside Left/Right Shoulder Pivots
  //    Built in vertical-swept YZ plane (0 -> -pLen along -Z backward, fanning down/back in Y) so their broad
  //    translucent fin fan reads clearly from BOTH side trophy view and top-down water view!
  const pecT = arch === 'catfish' ? 0.25 : 0.31;
  const pecAnchorX = sideXAt(pecT) * 0.84;
  const pecAnchorY = -topYAt(pecT) * 0.24;
  const pecAnchorZ = zAt(pecT);

  const pLen = isMega ? length * 0.22 : arch === 'disc' ? length * 0.17 : length * 0.16;
  const pW = isMega ? length * 0.115 : length * 0.095;
  const pecThickness = Math.max(0.004, widthR * 0.045);

  const pecFanShape = new THREE.Shape();
  // Drawn in 2D: x_2d ∈ [-pLen .. 0], y_2d fan height; then rotateY(-PI/2) puts x_2d strictly into -Z (backward)!
  pecFanShape.moveTo(0, pW * 0.12);
  pecFanShape.quadraticCurveTo(-pLen * 0.55, pW * 0.38, -pLen, -pW * 0.12);
  pecFanShape.quadraticCurveTo(-pLen * 0.82, -pW * 0.78, -pLen * 0.32, -pW * 0.72);
  pecFanShape.quadraticCurveTo(-pLen * 0.12, -pW * 0.48, 0, -pW * 0.18);
  pecFanShape.closePath();

  const pecFanGeo = trackGeo(new THREE.ExtrudeGeometry(pecFanShape, {
    depth: pecThickness,
    bevelEnabled: false,
  }));
  pecFanGeo.rotateY(-Math.PI / 2); // x_2d (-pLen..0) -> -Z (backward!); z_depth (0..t) -> -X
  pecFanGeo.translate(pecThickness * 0.5, 0, 0);

  const pecLeftPivot = new THREE.Group();
  pecLeftPivot.position.set(pecAnchorX, pecAnchorY, pecAnchorZ);
  // +Y yaw flares -Z tail edge OUTWARD into +X flank!
  pecLeftPivot.rotation.set(0.08, -0.46, -0.14);
  pecLeftPivot.add(new THREE.Mesh(pecFanGeo, isMega ? bodyMat : finMat));

  const pecRightPivot = new THREE.Group();
  pecRightPivot.position.set(-pecAnchorX, pecAnchorY, pecAnchorZ);
  // -Y yaw flares -Z tail edge OUTWARD into -X flank!
  pecRightPivot.rotation.set(0.08, 0.46, 0.14);
  pecRightPivot.add(new THREE.Mesh(pecFanGeo, isMega ? bodyMat : finMat));
  group.add(pecLeftPivot, pecRightPivot);

  // 4. Glossy Multi-Layer Eyes embedded anatomically flush in the skull (zero bug-eye protrusion!)
  const eyeT = arch === 'gar' ? 0.25 : arch === 'shark' ? 0.15 : 0.18;
  const eyeZ = zAt(eyeT);
  const eyeTopY = topYAt(eyeT);
  const eyeY = eyeTopY * 0.22;
  const eyeSurfaceX = sideXAt(eyeT) * Math.sqrt(Math.max(0.35, 1 - (eyeY / Math.max(0.01, eyeTopY)) ** 2));
  const eyeR = Math.min(
    sideXAt(eyeT) * 0.34,
    Math.max(0.013, length * (isMega ? 0.018 : arch === 'disc' ? 0.025 : arch === 'gar' ? 0.018 : 0.022)),
  );
  const irisGeo = trackGeo(new THREE.SphereGeometry(eyeR, 12, 10));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(eyeR * 0.62, 10, 8));
  for (const s of [-1, 1]) {
    const iris = new THREE.Mesh(irisGeo, eyeIrisMat);
    iris.scale.set(0.34, 1, 1);
    iris.position.set(s * eyeSurfaceX * 0.78, eyeY, eyeZ);
    const pupil = new THREE.Mesh(pupilGeo, eyePupilMat);
    pupil.scale.set(0.26, 0.92, 0.92);
    pupil.position.set(s * (eyeSurfaceX * 0.78 + eyeR * 0.22), eyeY, eyeZ + eyeR * 0.05);
    group.add(iris, pupil);
  }

  // Sculpted Curved Sensory Whiskers / Barbels anchored strictly on lower snout contour
  if (arch === 'catfish' || arch === 'sturgeon' || species.slug === 'carpa-imperial-coracha' || species.slug === 'koi-fantasma') {
    const barbT = 0.06;
    const barbX = sideXAt(barbT) * 0.78;
    const barbY = -topYAt(barbT) * 0.42;
    const barbZ = zAt(barbT);
    const whiskerLen = species.slug === 'siluro-hondo' ? length * 0.3 : length * 0.15;
    for (const s of [-1, 1]) {
      const wCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * barbX, barbY, barbZ),
        new THREE.Vector3(s * (barbX + whiskerLen * 0.42), barbY - heightR * 0.22, barbZ - whiskerLen * 0.35),
        new THREE.Vector3(s * (barbX + whiskerLen * 0.74), barbY - heightR * 0.34, barbZ - whiskerLen * 0.82),
      ]);
      const wMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(wCurve, 8, Math.max(0.004, length * 0.0055), 5, false)), finMat);
      group.add(wMesh);
    }
  }

  // 5. Articulated Caudal Tail Pivot — tucked neatly inside peduncle at zAt(0.95), pointing strictly -Z!
  const tailT = 0.95;
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, zAt(tailT));
  const peduncleH = topYAt(tailT) * 0.94;

  const tShape = new THREE.Shape();
  const tl = length * (isMega ? 0.34 : arch === 'carp' ? 0.31 : arch === 'eel' ? 0.18 : 0.25);
  const th = heightR * (isMega ? 1.55 : arch === 'disc' ? 0.92 : arch === 'carp' ? 1.38 : 1.12);
  if (species.slug === 'siluro-hondo' || arch === 'eel') {
    tShape.moveTo(0, peduncleH);
    tShape.quadraticCurveTo(-tl, th * 0.88, -tl * 1.05, 0);
    tShape.quadraticCurveTo(-tl, -th * 0.88, 0, -peduncleH);
    tShape.closePath();
  } else if (arch === 'shark' || arch === 'sturgeon') {
    tShape.moveTo(0, peduncleH);
    tShape.quadraticCurveTo(-tl * 0.5, th * 0.78, -tl * 1.05, th * 1.15);
    tShape.quadraticCurveTo(-tl * 0.42, 0.0, -tl * 0.82, -th * 0.72);
    tShape.quadraticCurveTo(-tl * 0.38, -th * 0.42, 0, -peduncleH);
    tShape.closePath();
  } else {
    tShape.moveTo(0, peduncleH);
    tShape.quadraticCurveTo(-tl * 0.55, th * 0.75, -tl, th);
    tShape.quadraticCurveTo(-tl * 0.38, 0, -tl * 0.95, -th * 0.94);
    tShape.quadraticCurveTo(-tl * 0.48, -th * 0.6, 0, -peduncleH);
    tShape.closePath();
  }

  const tailDepth = isMega ? 0.085 : Math.max(0.009, widthR * 0.09);
  const tailGeo = trackGeo(new THREE.ExtrudeGeometry(tShape, {
    depth: tailDepth,
    bevelEnabled: false,
  }));
  const tailMesh = new THREE.Mesh(tailGeo, isMega ? bodyMat : finMat);
  tailMesh.rotation.y = -Math.PI / 2; // x_2d (-tl..0) points strictly toward -Z (rear)!
  tailMesh.position.x = tailDepth * 0.5;
  tailPivot.add(tailMesh);
  group.add(tailPivot);

  return {
    group,
    tailPivot,
    pecLeftPivot,
    pecRightPivot,
    species,
    length,
    animate: (elapsed: number, swimFreq: number, swimAmp: number, tiredAmt = 0) => {
      const freq = swimFreq * (1 - tiredAmt * 0.58);
      const amp = swimAmp * (1 - tiredAmt * 0.42);
      const wave = Math.sin(elapsed * freq);
      tailPivot.rotation.y = wave * amp;
      group.rotation.z = THREE.MathUtils.lerp(group.rotation.z, tiredAmt * 0.62 + Math.sin(elapsed * 2.2) * 0.06 * tiredAmt, 0.18);
      pecLeftPivot.rotation.y = -0.46 - wave * 0.22;
      pecRightPivot.rotation.y = 0.46 + wave * 0.22;
      pecLeftPivot.rotation.z = -0.14 + wave * 0.08;
      pecRightPivot.rotation.z = 0.14 - wave * 0.08;
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}

interface SplashParticle {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

/** Shared high-FPS lake water spray & droplet splash burst pool. */
export function createLakeSplashSystem(scene: THREE.Scene, splashTex: THREE.Texture) {
  const list: SplashParticle[] = [];

  const emit = (pos: THREE.Vector3, count: number, spread = 3.2, up = 4.6, size = 0.42, life = 0.6) => {
    for (let i = 0; i < count; i++) {
      if (list.length >= 140) break;
      const mat = new THREE.SpriteMaterial({
        map: splashTex,
        color: 0xf0f9ff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos);
      const sc = size * (0.65 + Math.random() * 0.7);
      sp.scale.setScalar(sc);
      scene.add(sp);
      const a = Math.random() * Math.PI * 2;
      const spd = spread * (0.3 + Math.random() * 0.85);
      list.push({
        sprite: sp,
        vel: new THREE.Vector3(Math.cos(a) * spd, up * (0.55 + Math.random() * 0.65), Math.sin(a) * spd),
        life: 0,
        maxLife: life * (0.7 + Math.random() * 0.5),
        baseScale: sc,
      });
    }
  };

  const update = (dt: number) => {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life += dt;
      const t = p.life / p.maxLife;
      p.vel.y -= 13.0 * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.setScalar(p.baseScale * (1 + t * 0.9));
      (p.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, (1 - t) * 0.82);
      if (p.life >= p.maxLife) {
        scene.remove(p.sprite);
        (p.sprite.material as THREE.SpriteMaterial).dispose();
        list.splice(i, 1);
      }
    }
  };

  const dispose = () => {
    list.forEach((p) => {
      scene.remove(p.sprite);
      (p.sprite.material as THREE.SpriteMaterial).dispose();
    });
    list.length = 0;
  };

  return { emit, update, dispose };
}

interface AmbientFish {
  model: FishModel3D;
  angle: number;
  radius: number;
  speed: number;
  depth: number;
  jumpTimer: number;
  jumping: boolean;
  jumpTime: number;
  jumpDur: number;
  jumpPeak: number;
  jumpX: number;
  jumpZ: number;
  jumpDirX: number;
  jumpDirZ: number;
  splashedOut: boolean;
  splashedIn: boolean;
}

/**
 * Living 360° lake fish manager:
 * - Spawns real PBR fish from all FISH_SPECIES swimming gracefully beneath the lake surface
 * - Periodically triggers dramatic splashing leaps out of the water with live ripple rings & spray!
 */
export function createAmbientLakeFish(
  scene: THREE.Scene,
  maxAnisotropy: number,
  onSplash: (x: number, z: number, amp: number) => void,
) {
  const poolSpecies = FISH_SPECIES.filter((f) => f.slug !== MEGALODON_SLUG);
  const fishes: AmbientFish[] = [];
  const count = poolSpecies.length;

  for (let i = 0; i < count; i++) {
    const sp = poolSpecies[i];
    const model = buildPbrFishModel(sp, maxAnisotropy, 1.05);
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.25;
    const radius = 9 + (i % 5) * 6.5 + Math.random() * 4.5;
    model.group.position.set(Math.cos(angle) * radius, -0.55, Math.sin(angle) * radius);
    scene.add(model.group);
    fishes.push({
      model,
      angle,
      radius,
      speed: (0.09 + Math.random() * 0.14) * (i % 2 === 0 ? 1 : -1),
      depth: -0.32 - Math.random() * 0.65,
      jumpTimer: 1.8 + Math.random() * 8.5,
      jumping: false,
      jumpTime: 0,
      jumpDur: 1.05,
      jumpPeak: 1.65,
      jumpX: 0,
      jumpZ: 0,
      jumpDirX: 0,
      jumpDirZ: 1,
      splashedOut: false,
      splashedIn: false,
    });
  }

  const update = (dt: number, elapsed: number, bossAmt = 0) => {
    for (const f of fishes) {
      f.model.group.visible = bossAmt < 0.7;
      if (f.jumping) {
        f.jumpTime += dt;
        const p = Math.min(1, f.jumpTime / f.jumpDur);
        const arcY = Math.sin(p * Math.PI) * f.jumpPeak - 0.18;
        const px = f.jumpX + f.jumpDirX * p * 3.4;
        const pz = f.jumpZ + f.jumpDirZ * p * 3.4;
        f.model.group.position.set(px, arcY, pz);
        f.model.group.rotation.y = Math.atan2(f.jumpDirX, f.jumpDirZ);
        f.model.group.rotation.x = -Math.cos(p * Math.PI) * 0.92;
        f.model.animate(elapsed, 22, 0.45);

        if (!f.splashedOut && p > 0.08) {
          f.splashedOut = true;
          onSplash(px, pz, 0.9);
        }
        if (!f.splashedIn && p > 0.9) {
          f.splashedIn = true;
          onSplash(px, pz, 1.15);
        }
        if (p >= 1) {
          f.jumping = false;
          f.jumpTimer = 4.5 + Math.random() * 11.5;
          f.model.group.rotation.x = 0;
        }
      } else {
        f.angle += f.speed * dt;
        const x = Math.cos(f.angle) * f.radius;
        const z = Math.sin(f.angle) * f.radius;
        const wy = sampleLakeWave(x, z, elapsed, bossAmt);
        f.model.group.position.set(x, wy + f.depth, z);
        const tangX = -Math.sin(f.angle) * Math.sign(f.speed);
        const tangZ = Math.cos(f.angle) * Math.sign(f.speed);
        f.model.group.rotation.y = Math.atan2(tangX, tangZ);
        f.model.group.rotation.x = 0;
        f.model.animate(elapsed, 7.5 + Math.abs(f.speed) * 20, 0.24);

        f.jumpTimer -= dt;
        if (f.jumpTimer <= 0 && bossAmt < 0.35 && f.radius < LAKE_RADIUS - 10) {
          f.jumping = true;
          f.jumpTime = 0;
          f.jumpDur = 0.9 + Math.random() * 0.35;
          f.jumpPeak = 1.45 + Math.random() * 1.15;
          f.jumpX = x;
          f.jumpZ = z;
          f.jumpDirX = tangX;
          f.jumpDirZ = tangZ;
          f.splashedOut = false;
          f.splashedIn = false;
        }
      }
    }
  };

  const dispose = () => {
    for (const f of fishes) {
      scene.remove(f.model.group);
      f.model.dispose();
    }
    fishes.length = 0;
  };

  return { update, dispose };
}
