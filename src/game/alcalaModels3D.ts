import * as THREE from 'three';
import {
  CONCESIONARIO_SPOT,
  FAIRGROUND_SPOT,
  getLakeContourRadius,
  getLakeNormalizedDist,
  getOceanShoreX,
  getUnderseaTunnelRoadY,
  getWestOceanShoreX,
  HUNTING_CABIN_SPOT,
  HUNTING_FOREST_CENTER,
  LAKE_CENTER,
  LAKE_PIER_ANGLE,
  LAKE_PIER_LAND,
  LAKE_PIER_TIP,
  LANDMARKS,
  MINE_SPOT,
  PURCHASABLE_CABIN_SPOTS,
  UNDERSEA_TUNNEL,
  WORLD_MAX_X,
  WORLD_MAX_Y,
  WORLD_MIN_X,
  WORLD_MIN_Y,
  WORLD_WIDTH,
} from '../shared/constants.ts';
import { PLATFORMER_PORTAL } from '../shared/platformer.ts';
import type { CarBodyStyle, CarWheelStyle, PropertyInfo } from '../shared/types.ts';
import { createLabelSprite, type ProceduralTextures } from './threeShared.ts';
import { attachCarHeadlightsAndTaillights, getSharedCarLightCache } from './carLights3D.ts';
import { createPremiumCar3D, type PremiumCar3DAppearance } from './showroomCars3D.ts';
import {
  createHyperRealCastleGroup,
  createHyperRealChest3D,
  createHyperRealFootballStadiumGroup,
  createHyperRealFountainGroup,
  createHyperRealHouseGroup,
  createHyperRealMercadonaGroup,
  createHyperRealPortalGroup,
  createRealisticTreeGroup,
  getRealismTextures,
  getStratifiedRockGeometry,
} from './alcalaRealism3D.ts';
import { createHuntingBirdsSystem } from './huntingBirds3D.ts';

export const WORLD_SCALE = 0.08;

export function to3DX(px: number): number {
  return px * WORLD_SCALE;
}

export function to3DZ(py: number): number {
  return py * WORLD_SCALE;
}

export function to2DX(wx: number): number {
  return wx / WORLD_SCALE;
}

export function to2DY(wz: number): number {
  return wz / WORLD_SCALE;
}

function gauss(px: number, py: number, cx: number, cy: number, rx: number, ry: number): number {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  return Math.exp(-(dx * dx + dy * dy));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function getBaseTerrainHeight(px: number, py: number): number {
  let h = 0.12;
  // Plaza Alta hilltop crest (NW)
  h += 2.35 * gauss(px, py, 425, 230, 260, 185);
  // Casco Histórico slope
  h += 1.05 * gauss(px, py, 665, 480, 260, 195);
  // Barrio Blancaazul terrace
  h += 0.72 * gauss(px, py, 980, 220, 220, 130);
  // Barriada Los Larios & Finca de Domingo
  h += 0.95 * gauss(px, py, 1445, 255, 235, 145);
  h += 1.15 * gauss(px, py, 1815, 235, 185, 135);
  // Gentle knoll under La Coracha / Parque
  h += 0.35 * gauss(px, py, 340, 920, 290, 220);
  // Gentle knoll under the Hunting Forest & Cabin (Pinar de Caza)
  h += 0.42 * gauss(px, py, HUNTING_FOREST_CENTER.x, HUNTING_FOREST_CENTER.y, 165, 115);

  // Smoothly carve the organic deformed lake basin north of La Coracha
  const lakeNorm = getLakeNormalizedDist(px, py);
  if (lakeNorm < 1.28) {
    if (lakeNorm <= 0.96) {
      const tDeep = Math.min(1, lakeNorm / 0.96);
      const basinY = -0.48 + tDeep * tDeep * 0.52;
      h = Math.min(h, basinY);
    } else {
      const tBank = (lakeNorm - 0.96) / 0.32;
      const smooth = tBank * tBank * (3 - 2 * tBank);
      h = h * smooth + 0.04 * (1 - smooth);
    }
  }

  // --- BIOME 1 (NORTH): Sierra Norte Mountain Range & Future Gem Mine ---
  const tNorth =
    smoothstep(75, -195, py) *
    smoothstep(-1080, -720, py) *
    smoothstep(2340, 1980, px);
  if (tNorth > 0.001) {
    const northDeep = smoothstep(-160, -720, py);
    const coastDrop = smoothstep(-135, 65, px);
    const r1 = 1 - Math.abs(Math.sin(px * 0.0048 + py * 0.0052));
    const r2 = 1 - Math.abs(Math.cos(px * 0.0115 - py * 0.0095));
    const r3 = Math.sin(px * 0.023 + py * 0.019) * 0.5 + 0.5;
    const ridgeH = (2.1 + r1 * 2.8 + r2 * 1.45 + r3 * 0.55) * (0.75 + northDeep * 1.35);

    // Scenic flanking peaks around the mining valley
    const leftPeak = 4.6 * gauss(px, py, 165, -455, 195, 195);
    const rightPeak = 5.4 * gauss(px, py, 1020, -470, 260, 210);
    const farEastPeak = 4.8 * gauss(px, py, 1640, -440, 290, 220);
    const mineCliffBackdrop = 6.2 * gauss(px, py, MINE_SPOT.x, MINE_SPOT.y - 165, 220, 125);

    let mountainH = (ridgeH + leftPeak + rightPeak + farEastPeak + mineCliffBackdrop) * tNorth * coastDrop;

    // Gentle walkable mountain pass & Mine Forecourt landing
    const passDist = Math.abs(px - (445 + Math.max(0, 80 - py) * 0.13));
    const passMask =
      py <= 80 && py >= MINE_SPOT.y + 15 ? smoothstep(95, 18, passDist) : 0;
    if (passMask > 0.01) {
      const targetPassH = 1.9 + smoothstep(60, MINE_SPOT.y + 30, py) * 1.7;
      mountainH = mountainH * (1 - passMask * 0.72) + targetPassH * (passMask * 0.72);
    }
    h += mountainH;

    // Level gravel apron directly in front of Mina de la Sierra portal
    const dMx = Math.max(0, Math.abs(px - MINE_SPOT.x) - 54);
    const dMy = Math.max(0, Math.abs(py - (MINE_SPOT.y + 48)) - 42);
    const dMine = Math.hypot(dMx, dMy);
    if (dMine < 46) {
      const tm = smoothstep(0, 46, dMine);
      h = 3.65 * (1 - tm) + h * tm;
    }
  }

  // --- BIOME 3 (SOUTH): Deep Andalusian Pine Forest (Pinar Profundo del Sur) ---
  const tSouth =
    smoothstep(1300, 1620, py) *
    smoothstep(2540, 2140, py) *
    smoothstep(2340, 1980, px);
  if (tSouth > 0.001) {
    const knollA = Math.sin(px * 0.0055 + 0.6) * Math.cos(py * 0.0062) * 0.5 + 0.5;
    const knollB = Math.sin(px * 0.013 - py * 0.011) * 0.5 + 0.5;
    const forestHills = (0.35 + knollA * 0.95 + knollB * 0.35) * tSouth;
    h += forestHills * smoothstep(-110, 90, px);

    // Subtle woodland dry creek dip around y ~ 1815 crossed by footbridge
    const creekCenterY = 1815 + Math.sin(px * 0.006) * 32;
    const creekDist = Math.abs(py - creekCenterY);
    if (creekDist < 38) {
      const tc = smoothstep(0, 38, creekDist);
      h -= (1 - tc) * 0.36 * tSouth;
    }
  }

  // --- BIOME 2 (STRAIT + TWIN BEACHES): East Alcalá Beach, Ocean Strait, West Beach & Green Plains ---
  const eastShoreX = getOceanShoreX(py);
  const westShoreX = getWestOceanShoreX(py);
  const dEast = px - eastShoreX; // > 0 on east landmass (Alcalá)
  const dWest = westShoreX - px; // > 0 on west landmass (Playa Oeste & Llanura Verde)
  const dCoast = Math.max(dEast, dWest); // > 0 inland on either side, < 0 inside ocean strait

  // Lush gently rolling expansion plains (West, North, East & South future-update zones)
  const eastPlainW = smoothstep(2050, 2320, px);
  const northPlainW = smoothstep(-760, -1040, py) * smoothstep(140, 320, dCoast);
  const southPlainW = smoothstep(2240, 2520, py) * smoothstep(140, 320, dCoast);
  const westPlainW = smoothstep(150, 340, dWest);
  const expansionPlainW = Math.max(westPlainW, eastPlainW, northPlainW, southPlainW);
  if (expansionPlainW > 0.001) {
    const rollA = Math.sin(px * 0.0042 + py * 0.0036) * 0.5 + 0.5;
    const rollB = Math.cos(px * 0.0095 - py * 0.0082) * 0.5 + 0.5;
    const plainH = 0.24 + rollA * 0.22 + rollB * 0.08;
    h = h * (1 - expansionPlainW) + plainH * expansionPlainW;
  }

  if (dCoast < 305) {
    // Wide coastal beach dunes & gentle sandy berm on BOTH shores
    const duneWeight = smoothstep(305, 45, dCoast) * (1 - smoothstep(28, -8, dCoast));
    const duneSwell =
      0.2 + 0.12 * Math.sin(px * 0.028 + py * 0.019) + 0.07 * Math.cos(px * 0.048 - py * 0.032);
    h = h * (1 - duneWeight * 0.68) + duneSwell * (duneWeight * 0.68);

    // Smooth wide beach foreshore & submerged ocean seabed
    if (dCoast < 90) {
      const seaSlope =
        dCoast >= 0
          ? 0.04 + smoothstep(0, 90, dCoast) * Math.max(0.24, Math.min(0.95, h))
          : Math.max(UNDERSEA_TUNNEL.seabedTrenchY, 0.04 + (dCoast / 210) * Math.abs(UNDERSEA_TUNNEL.seabedTrenchY));
      const tSea = smoothstep(90, -12, dCoast);
      h = h * (1 - tSea) + seaSlope * tSea;
    }
  }

  // Outer surrounding terrain ridges beyond playable North/East/South/Far-West edges
  const marginEast = Math.max(0, px - (WORLD_MAX_X - 25));
  const marginWest = Math.max(0, WORLD_MIN_X + 45 - px);
  const marginNorth = Math.max(0, WORLD_MIN_Y + 35 - py);
  const marginSouth = Math.max(0, py - (WORLD_MAX_Y - 25));
  const edge = Math.hypot(Math.max(marginEast, marginWest), Math.max(marginNorth, marginSouth));
  if (edge > 0) {
    // Keep the ocean strait itself open north & south (no cliffs popping up inside the water!)
    const landFactor = smoothstep(-28, 115, dCoast);
    const wave =
      0.85 + 0.25 * Math.sin(px * 0.008 + py * 0.006) + 0.15 * Math.cos(px * 0.014 - py * 0.011);
    const maxEdgeH = marginWest > 0 ? 5.2 : 12.5;
    h += Math.min(maxEdgeH, (edge / 280) * 6.4 * wave) * landFactor;
  }

  // Smoothly level a natural green meadow terrace under the relocated Concesionario
  const dDx = Math.max(0, Math.abs(px - CONCESIONARIO_SPOT.x) - 74);
  const dDy = Math.max(0, Math.abs(py - CONCESIONARIO_SPOT.y) - 50);
  const dPad = Math.hypot(dDx, dDy);
  if (dPad < 44) {
    const tShelf = dPad <= 0 ? 0 : dPad / 44;
    const smoothShelf = tShelf * tShelf * (3 - 2 * tShelf);
    h = 0.56 * (1 - smoothShelf) + h * smoothShelf;
  }

  // --- UNDERSEA HIGHWAY TUNNEL A-375 (East Approach, Ramp Cuts, Seabed Trench & West Exit Plaza) ---
  const tYDist = Math.abs(py - UNDERSEA_TUNNEL.y);
  if (tYDist < 84) {
    // East approach highway pad (joins autovia-a375 cleanly at eastRampStartX = 15)
    if (px >= UNDERSEA_TUNNEL.eastRampStartX - 8 && px <= 185) {
      const dxE = px < UNDERSEA_TUNNEL.eastRampStartX ? UNDERSEA_TUNNEL.eastRampStartX - px : Math.max(0, px - 148);
      const dyE = Math.max(0, tYDist - 42);
      const dE = Math.hypot(dxE, dyE);
      if (dE < 36) {
        const w = 1 - smoothstep(0, 36, dE);
        h = h * (1 - w) + 0.34 * w;
      }
    }

    // West arrival highway boulevard & roundabout plaza opening onto the green plain
    if (px >= -1310 && px <= UNDERSEA_TUNNEL.westRampEndX + 8) {
      const dxW = px > UNDERSEA_TUNNEL.westRampEndX ? px - UNDERSEA_TUNNEL.westRampEndX : Math.max(0, -1265 - px);
      const dyW = Math.max(0, tYDist - 54);
      const dW = Math.hypot(dxW, dyW);
      if (dW < 38) {
        const w = 1 - smoothstep(0, 38, dW);
        h = h * (1 - w) + 0.34 * w;
      }
    }

    // Carve clean U-trench strictly below the tunnel roadway & seabed under the strait (zero clipping!)
    if (px <= UNDERSEA_TUNNEL.eastRampStartX + 12 && px >= UNDERSEA_TUNNEL.westRampEndX - 12) {
      const lateralW = 1 - smoothstep(32, 68, tYDist);
      const xEdgeW =
        Math.min(
          smoothstep(UNDERSEA_TUNNEL.eastRampStartX + 12, UNDERSEA_TUNNEL.eastRampStartX - 6, px),
          smoothstep(UNDERSEA_TUNNEL.westRampEndX - 12, UNDERSEA_TUNNEL.westRampEndX + 6, px),
        );
      const cutW = lateralW * xEdgeW;
      if (cutW > 0.001) {
        const inStrait = dCoast < 18;
        const targetFloor = inStrait
          ? UNDERSEA_TUNNEL.seabedTrenchY
          : getUnderseaTunnelRoadY(px) - 0.52;
        const carvedH = Math.min(h, targetFloor);
        h = h * (1 - cutW) + carvedH * cutW;
      }
    }
  }

  // Smoothly flatten the Jerez de la Frontera city plateau to match tunnel west roundabout elevation (0.49)
  {
    const jx = Math.max(0, -3320 - px, px - -1340);
    const jy = Math.max(0, -60 - py, py - 1895);
    const jd = Math.hypot(jx, jy);
    if (jd < 95) {
      const jw = 1 - smoothstep(0, 95, jd);
      h = h * (1 - jw) + 0.49 * jw;
    }
  }

  // Smoothly flatten the Livestock Farming Zone directly south of Jerez to 0.49 so all 6 parcels sit flush
  {
    const lx = Math.max(0, -3020 - px, px - -1460);
    const ly = Math.max(0, 1860 - py, py - 3400);
    const ld = Math.hypot(lx, ly);
    if (ld < 90) {
      const lw = 1 - smoothstep(0, 90, ld);
      h = h * (1 - lw) + 0.49 * lw;
    }
  }

  return h;
}

const CABIN_SHELF_HEIGHTS = PURCHASABLE_CABIN_SPOTS.map((c) => ({
  ...c,
  targetH: getBaseTerrainHeight(c.x, c.y),
}));

export function getTerrainHeight(px: number, py: number): number {
  let h = getBaseTerrainHeight(px, py);

  // Smoothly terrace small level clearings under each woodland & sierra cabin so foundations sit flush
  for (let i = 0; i < CABIN_SHELF_HEIGHTS.length; i++) {
    const c = CABIN_SHELF_HEIGHTS[i];
    const dx = Math.max(0, Math.abs(px - c.x) - 36);
    const dy = Math.max(0, Math.abs(py - c.y) - 28);
    const dist = Math.hypot(dx, dy);
    if (dist < 38) {
      const t = dist / 38;
      const s = t * t * (3 - 2 * t);
      h = c.targetH * (1 - s) + h * s;
    }
  }

  return h;
}

export function createTerrainMesh(textures: ProceduralTextures): THREE.Mesh {
  const minX = WORLD_MIN_X - 520;
  const maxX = WORLD_MAX_X + 520;
  const minY = WORLD_MIN_Y - 520;
  const maxY = WORLD_MAX_Y + 520;
  const spanX = (maxX - minX) * WORLD_SCALE;
  const spanZ = (maxY - minY) * WORLD_SCALE;
  const segX = 192;
  const segZ = 144;

  const geo = new THREE.PlaneGeometry(spanX, spanZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const coastDists = new Float32Array(pos.count);
  const cBase = new THREE.Color('#64763E');
  const cNatural = new THREE.Color('#4C6232');
  const cPrado = new THREE.Color('#5F7E3D');
  const cAfueras = new THREE.Color('#86874B');
  const cSierra = new THREE.Color('#556836');
  const cTownStone = new THREE.Color('#B5A996');
  const cBlancaStone = new THREE.Color('#C5CDD1');
  const cLakeMud = new THREE.Color('#3B4F40');
  const cLakeSand = new THREE.Color('#B49E73');
  const cPineNeedles = new THREE.Color('#3E4E29');
  const cForestSoil = new THREE.Color('#634D37');
  const cMountainScrub = new THREE.Color('#7E7B52');
  const cMountainRock = new THREE.Color('#857D70');
  const cMountainSlate = new THREE.Color('#63676C');
  const cMineGravel = new THREE.Color('#968A78');
  const cDuneGrass = new THREE.Color('#9D965A');
  const cDrySand = new THREE.Color('#CCB286');
  const cWetSand = new THREE.Color('#8C7757');
  const cSeabedShallow = new THREE.Color('#24838E');
  const cSeabedDeep = new THREE.Color('#0B3A56');
  const cWestPlainLush = new THREE.Color('#5E843A');
  const cWestPlainWarm = new THREE.Color('#779647');
  const tmp = new THREE.Color();

  const centerX = ((minX + maxX) * 0.5) * WORLD_SCALE;
  const centerZ = ((minY + maxY) * 0.5) * WORLD_SCALE;

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + centerX;
    const wz = pos.getZ(i) + centerZ;
    pos.setX(i, wx);
    pos.setZ(i, wz);

    const px = to2DX(wx);
    const py = to2DY(wz);
    const h = getTerrainHeight(px, py);
    pos.setY(i, h);

    // Subtle multi-frequency natural countryside color variation
    const n1 = Math.sin(px * 0.014 + py * 0.011) * 0.5 + 0.5;
    const n2 = Math.cos(px * 0.031 - py * 0.025) * 0.5 + 0.5;
    tmp.copy(cBase);
    tmp.offsetHSL((n1 - 0.5) * 0.025, (n2 - 0.5) * 0.08, (n1 - 0.5) * 0.06);

    const wNat = gauss(px, py, 360, 920, 340, 240);
    const wPrado = gauss(px, py, 935, 1170, 270, 160);
    const wAfueras = gauss(px, py, 1430, 990, 360, 240);
    const edgeOut = Math.min(
      1,
      Math.hypot(
        Math.max(0, px - (WORLD_MAX_X - 40)),
        Math.max(0, WORLD_MIN_Y + 40 - py, py - (WORLD_MAX_Y - 40)),
      ) / 280,
    );

    if (wNat > 0.04) tmp.lerp(cNatural, Math.min(1, wNat * 1.15));
    if (wPrado > 0.04) tmp.lerp(cPrado, Math.min(1, wPrado * 1.15));
    if (wAfueras > 0.04) tmp.lerp(cAfueras, Math.min(1, wAfueras * 0.88));
    if (edgeOut > 0.02) tmp.lerp(cSierra, edgeOut * 0.72);

    // Rich sunlit Andalusian meadow green across all expansion plains (West, North, East & South)
    const eastShoreForTint = getOceanShoreX(py);
    const westShoreForTint = getWestOceanShoreX(py);
    const dCoastTint = Math.max(px - eastShoreForTint, westShoreForTint - px);
    const dWestTint = westShoreForTint - px;
    const westPlainTint = smoothstep(170, 320, dWestTint);
    const eastPlainTint = smoothstep(2050, 2280, px);
    const northPlainTint = smoothstep(-760, -980, py) * smoothstep(160, 300, dCoastTint);
    const southPlainTint = smoothstep(2240, 2460, py) * smoothstep(160, 300, dCoastTint);
    const plainBlend = Math.max(westPlainTint, eastPlainTint, northPlainTint, southPlainTint);
    if (plainBlend > 0.01) {
      const patch = Math.sin(px * 0.0085 + py * 0.0072) * 0.5 + 0.5;
      tmp.lerp(patch > 0.52 ? cWestPlainWarm : cWestPlainLush, plainBlend * 0.85);
    }

    // Blend urban built districts smoothly toward natural limestone-stone undertone
    const wAlta = gauss(px, py, 430, 235, 225, 145);
    const wCasco = gauss(px, py, 650, 465, 240, 165);
    const wCentro = gauss(px, py, 1150, 590, 355, 195);
    const wBlanca = gauss(px, py, 980, 205, 215, 115);
    const wLarios = gauss(px, py, 1435, 260, 205, 115);

    const stoneBlend = Math.min(
      0.92,
      Math.max(wAlta, wCasco, wCentro, wLarios) * 1.18,
    );
    if (stoneBlend > 0.08) tmp.lerp(cTownStone, stoneBlend);
    if (wBlanca > 0.08) tmp.lerp(cBlancaStone, Math.min(0.92, wBlanca * 1.15));

    // Subtle warm Andalusian stone ground tone under Jerez de la Frontera
    {
      const jx = Math.max(0, -3290 - px, px - -1360);
      const jy = Math.max(0, 210 - py, py - 1865);
      const jd = Math.hypot(jx, jy);
      if (jd < 85) {
        const jBlend = 1 - smoothstep(0, 85, jd);
        tmp.lerp(cTownStone, jBlend * 0.72);
      }
    }

    // Warm Andalusian dehesa pasture tone under Livestock Zone south of Jerez
    {
      const lx = Math.max(0, -3000 - px, px - -1480);
      const ly = Math.max(0, 1880 - py, py - 3360);
      const ld = Math.hypot(lx, ly);
      if (ld < 75) {
        const lBlend = 1 - smoothstep(0, 75, ld);
        tmp.lerp(cPrado, lBlend * 0.65);
      }
    }

    // Blend organic lake shoreline & wet pebbles
    const lakeNorm = getLakeNormalizedDist(px, py);
    if (lakeNorm < 1.18) {
      const bankWeight = lakeNorm < 0.92 ? 0.85 : Math.max(0, 1 - (lakeNorm - 0.92) / 0.26);
      tmp.lerp(lakeNorm < 0.92 ? cLakeMud : cLakeSand, Math.min(1, bankWeight * 0.9));
    }

    // North Mountains rocky limestone/slate biome tinting (kept strictly within original Sierra Norte bounds)
    const tNorth =
      smoothstep(75, -180, py) *
      smoothstep(-1050, -720, py) *
      smoothstep(2320, 1980, px) *
      smoothstep(-145, 55, px);
    if (tNorth > 0.02) {
      const scrubW = smoothstep(75, -80, py) * (1 - smoothstep(-90, -290, py));
      tmp.lerp(cMountainScrub, scrubW * 0.68);
      const rockW = smoothstep(1.2, 4.4, h) * tNorth;
      tmp.lerp(n2 > 0.45 ? cMountainRock : cMountainSlate, Math.min(0.95, rockW * 0.92));
      const minePadW = gauss(px, py, MINE_SPOT.x, MINE_SPOT.y + 42, 72, 54);
      if (minePadW > 0.05) tmp.lerp(cMineGravel, Math.min(0.9, minePadW));
    }

    // South Deep Pine Forest carpet (kept strictly within original Pinar Profundo bounds)
    const wForestOld = gauss(px, py, HUNTING_FOREST_CENTER.x, HUNTING_FOREST_CENTER.y, 158, 112);
    const tSouthDeep =
      smoothstep(1290, 1590, py) *
      smoothstep(2500, 2140, py) *
      smoothstep(2320, 1980, px) *
      smoothstep(-110, 110, px);
    const forestMask = Math.max(wForestOld, tSouthDeep);
    if (forestMask > 0.04) {
      const soilBlend = gauss(px, py, HUNTING_CABIN_SPOT.x, HUNTING_CABIN_SPOT.y, 45, 35);
      const trailBlend = smoothstep(115, 18, Math.abs(px - (670 + Math.sin(py * 0.004) * 55))) * tSouthDeep;
      tmp.lerp(soilBlend > 0.3 || trailBlend > 0.35 ? cForestSoil : cPineNeedles, Math.min(0.9, forestMask * 0.96));
    }

    // Subtle packed dirt / alpine gravel clearing under purchasable woodland & sierra cabins
    for (let cIdx = 0; cIdx < PURCHASABLE_CABIN_SPOTS.length; cIdx++) {
      const cSpot = PURCHASABLE_CABIN_SPOTS[cIdx];
      const padW = gauss(px, py, cSpot.x, cSpot.y, 50, 40);
      if (padW > 0.06) {
        tmp.lerp(cSpot.kind === 'forest' ? cForestSoil : cMineGravel, Math.min(0.85, padW));
      }
    }

    // Twin Wide Sandy Beaches (East Alcalá & Playa Oeste), Coastal Dunes & Sloped Seabed
    const eastShoreX = getOceanShoreX(py);
    const westShoreX = getWestOceanShoreX(py);
    const dCoast = Math.max(px - eastShoreX, westShoreX - px);
    coastDists[i] = dCoast;
    if (dCoast < 340) {
      const duneGrassW = smoothstep(340, 215, dCoast) * smoothstep(130, 200, dCoast);
      if (duneGrassW > 0.02) tmp.lerp(cDuneGrass, duneGrassW * 0.72);
      const drySandW = smoothstep(250, 36, dCoast);
      if (drySandW > 0.02) tmp.lerp(cDrySand, drySandW * 0.98);
      const wetSandW = smoothstep(42, -2, dCoast);
      if (wetSandW > 0.02) tmp.lerp(cWetSand, wetSandW * 0.88);
      if (dCoast < 0) {
        const shallowW = smoothstep(0, -50, dCoast);
        tmp.lerp(cSeabedShallow, shallowW * 0.9);
        const deepW = smoothstep(-50, -245, dCoast);
        tmp.lerp(cSeabedDeep, deepW * 0.95);
      }
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aCoastDist', new THREE.BufferAttribute(coastDists, 1));
  geo.computeVertexNormals();

  const rt = getRealismTextures(textures.townStone.anisotropy || 8);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.93,
    metalness: 0.0,
    map: rt.grassAlbedo,
    bumpMap: rt.grassBump,
    bumpScale: 0.24,
  });

  const wetnessUniform = { value: 0.0 };

  // Procedural multi-biome micro-detail: bright sunlit meadows, wind-rippled golden beach sand, limestone slopes & wet rain puddles
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = wetnessUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aCoastDist;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;
        varying float vCoastDist;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
        vCoastDist = aCoastDist;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWetness;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;
        varying float vCoastDist;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 twp = vTerrainWorldPos.xz;
        float macroN = sin(twp.x * 0.055) * cos(twp.y * 0.048) * 0.5 + 0.5;
        float fineN = sin(twp.x * 0.27 + twp.y * 0.23) * cos(twp.x * 0.19 - twp.y * 0.31) * 0.5 + 0.5;
        float sandGrain = fract(sin(dot(floor(twp * 5.0), vec2(12.9898, 78.233))) * 43758.5453);

        // Soft organic breakup across Mediterranean meadows (calibrated linear PBR values)
        float isBeach = smoothstep(235.0, 145.0, vCoastDist) * smoothstep(-32.0, 6.0, vCoastDist);
        float meadowMul = mix(0.84, 1.04, macroN * 0.65 + fineN * 0.35);
        diffuseColor.rgb *= mix(meadowMul, 1.0, isBeach);
        // Subtle sun-warmed straw patchiness inland so meadows feel truly alive & real
        float strawAmt = smoothstep(0.66, 0.92, macroN) * (1.0 - isBeach) * 0.14;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.27, 0.10), strawAmt);

        // True LINEAR-space Cádiz golden beach sand (sRGB #CBB286 dry / #8C7757 wet -> linear!)
        if (isBeach > 0.01) {
          float ripple = sin(twp.x * 2.1 + sin(twp.y * 0.35) * 1.4) * 0.5 + 0.5;
          vec3 dryGold = mix(vec3(0.45, 0.33, 0.17), vec3(0.58, 0.45, 0.24), ripple * 0.55 + sandGrain * 0.32);
          vec3 wetAmber = vec3(0.26, 0.18, 0.095);
          float wetAmt = smoothstep(38.0, 0.0, vCoastDist);
          vec3 sandCol = mix(dryGold, wetAmber, wetAmt * 0.8);
          float sparkle = step(0.972, sandGrain) * (1.0 - wetAmt) * 0.065;
          sandCol += vec3(0.85, 0.78, 0.58) * sparkle;
          diffuseColor.rgb = mix(diffuseColor.rgb, sandCol, isBeach * 0.92);
        }

        // True linear-space weathered Andalusian limestone strata on steep cliffs/hillsides
        float slopeAmt = smoothstep(0.88, 0.71, vTerrainWorldNorm.y) * (1.0 - isBeach);
        float strataAmt = sin(vTerrainWorldPos.y * 2.8 + macroN * 3.0) * 0.5 + 0.5;
        vec3 cliffCol = mix(vec3(0.27, 0.24, 0.19), vec3(0.41, 0.36, 0.29), strataAmt);
        diffuseColor.rgb = mix(diffuseColor.rgb, cliffCol, slopeAmt * 0.75);

        // Dynamic wet ground & rain puddle darkening during rain/storms
        if (uWetness > 0.01) {
          float flatMask = smoothstep(0.86, 0.97, vTerrainWorldNorm.y);
          float puddleNoise = sin(twp.x * 0.13 + sin(twp.y * 0.09) * 1.8) * cos(twp.y * 0.11 + cos(twp.x * 0.08) * 1.4) * 0.5 + 0.5;
          float puddleMask = smoothstep(0.56, 0.76, puddleNoise) * flatMask * uWetness;
          diffuseColor.rgb *= mix(1.0, 0.62, uWetness * (0.72 + puddleMask * 0.28));
          // Slight cool sky sheen tint inside pooled puddles
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.85 + vec3(0.05, 0.075, 0.11), puddleMask * 0.55);
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uWetness > 0.01) {
          vec2 rwp = vTerrainWorldPos.xz;
          float rFlat = smoothstep(0.86, 0.97, vTerrainWorldNorm.y);
          float rNoise = sin(rwp.x * 0.13 + sin(rwp.y * 0.09) * 1.8) * cos(rwp.y * 0.11 + cos(rwp.x * 0.08) * 1.4) * 0.5 + 0.5;
          float rPuddle = smoothstep(0.56, 0.76, rNoise) * rFlat * uWetness;
          roughnessFactor = mix(roughnessFactor, 0.34, uWetness * 0.75);
          roughnessFactor = mix(roughnessFactor, 0.06, rPuddle);
        }`,
      );
  };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.userData = { ...mesh.userData, wetnessUniform };
  return mesh;
}

function createContouredStoneDistrict(opts: {
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
  cornerRadius: number;
  tintHex: string;
  curbHex: string;
  textures: ProceduralTextures;
  yLift?: number;
}): THREE.Group {
  const { cx, cy, halfW, halfH, cornerRadius, tintHex, curbHex, textures, yLift = 0.08 } = opts;
  const group = new THREE.Group();
  const segX = 18;
  const segY = 14;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Organic irregular pueblo contour (eliminates boxy rounded rectangles!)
  const seedPhase = (cx * 0.017 + cy * 0.023);
  const mapPoint = (uNorm: number, vNorm: number): [number, number] => {
    const xRaw = uNorm * halfW;
    const yRaw = vNorm * halfH;
    const innerW = Math.max(10, halfW - cornerRadius);
    const innerH = Math.max(10, halfH - cornerRadius);
    const ax = Math.abs(xRaw);
    const ay = Math.abs(yRaw);
    let px = cx + xRaw;
    let py = cy + yRaw;
    if (ax > innerW && ay > innerH) {
      const dx = ax - innerW;
      const dy = ay - innerH;
      const d = Math.hypot(dx, dy) || 1;
      const scale = Math.min(1, cornerRadius / d);
      px = cx + Math.sign(xRaw) * (innerW + dx * scale);
      py = cy + Math.sign(yRaw) * (innerH + dy * scale);
    }
    // Apply organic radial wobble stronger toward the outer perimeter
    const ang = Math.atan2(vNorm, uNorm);
    const edgeFactor = Math.min(1, Math.hypot(uNorm, vNorm));
    const wobble =
      (Math.sin(ang * 5.0 + seedPhase) * 0.08 +
        Math.cos(ang * 8.0 - seedPhase * 1.3) * 0.045 +
        Math.sin(ang * 13.0 + seedPhase * 0.7) * 0.025) *
      edgeFactor *
      edgeFactor;
    return [
      cx + (px - cx) * (1 + wobble),
      cy + (py - cy) * (1 + wobble),
    ];
  };

  for (let iy = 0; iy <= segY; iy++) {
    const vNorm = (iy / segY) * 2 - 1;
    for (let ix = 0; ix <= segX; ix++) {
      const uNorm = (ix / segX) * 2 - 1;
      const [px, py] = mapPoint(uNorm, vNorm);
      const wx = to3DX(px);
      const wz = to3DZ(py);
      // Taper outer edge flush down into terrain so village stone blends naturally instead of floating as a slab
      const edgeProx = Math.max(Math.abs(uNorm), Math.abs(vNorm));
      const edgeDip = smoothstep(0.76, 1.0, edgeProx) * (yLift + 0.14);
      const wy = getTerrainHeight(px, py) + yLift - edgeDip;
      positions.push(wx, wy, wz);
      uvs.push(wx / 14.0, wz / 14.0);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  // Soft radial edge alpha so borders dissolve organically into surrounding earth & grass
  const alphaArr = new Float32Array((segX + 1) * (segY + 1));
  for (let iy = 0; iy <= segY; iy++) {
    const vn = Math.abs((iy / segY) * 2 - 1);
    for (let ix = 0; ix <= segX; ix++) {
      const un = Math.abs((ix / segX) * 2 - 1);
      const e = Math.max(un, vn);
      alphaArr[iy * (segX + 1) + ix] = 1 - smoothstep(0.72, 1.0, e);
    }
  }
  topGeo.setAttribute('aEdgeAlpha', new THREE.BufferAttribute(alphaArr, 1));
  topGeo.setIndex(indices);
  topGeo.computeVertexNormals();

  const topMat = new THREE.MeshStandardMaterial({
    color: tintHex,
    map: textures.townStone,
    bumpMap: textures.townStoneBump,
    bumpScale: 0.14,
    roughness: 0.9,
    metalness: 0.0,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  topMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aEdgeAlpha;
        varying float vEdgeAlpha;
        varying vec3 vDistWPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vEdgeAlpha = aEdgeAlpha;
        vDistWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vEdgeAlpha;
        varying vec3 vDistWPos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float stonePatch = sin(vDistWPos.x * 0.14 + vDistWPos.z * 0.11) * cos(vDistWPos.x * 0.09 - vDistWPos.z * 0.17) * 0.5 + 0.5;
        float stoneDust = sin(vDistWPos.x * 0.42 - vDistWPos.z * 0.37) * 0.5 + 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.88, diffuseColor.rgb * 1.07 + vec3(0.03, 0.02, 0.0), stonePatch * 0.65 + stoneDust * 0.35);
        float noiseEdge = (stonePatch - 0.5) * 0.28 + (stoneDust - 0.5) * 0.18;
        diffuseColor.a *= clamp(vEdgeAlpha + noiseEdge * (1.0 - vEdgeAlpha), 0.0, 1.0);`,
      );
  };
  void curbHex;
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = true;
  group.add(topMesh);

  return group;
}

export function createUrbanStoneGround(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  // Plaza Alta stone citadel terrace
  group.add(
    createContouredStoneDistrict({
      cx: 430,
      cy: 235,
      halfW: 210,
      halfH: 132,
      cornerRadius: 48,
      tintHex: '#DCD3C3',
      curbHex: '#9A8F7D',
      textures,
      yLift: 0.075,
    }),
  );

  // Casco Histórico sloped limestone town pavement
  group.add(
    createContouredStoneDistrict({
      cx: 650,
      cy: 470,
      halfW: 225,
      halfH: 152,
      cornerRadius: 52,
      tintHex: '#D8CFC0',
      curbHex: '#958A79',
      textures,
      yLift: 0.075,
    }),
  );

  // Alameda + Zona Comercial main town stone ground
  group.add(
    createContouredStoneDistrict({
      cx: 1150,
      cy: 595,
      halfW: 345,
      halfH: 182,
      cornerRadius: 58,
      tintHex: '#DBD3C5',
      curbHex: '#968B7A',
      textures,
      yLift: 0.08,
    }),
  );

  // Barrio Blancaazul pale limestone terrace
  group.add(
    createContouredStoneDistrict({
      cx: 980,
      cy: 205,
      halfW: 205,
      halfH: 102,
      cornerRadius: 42,
      tintHex: '#E0E6EA',
      curbHex: '#9BAAB5',
      textures,
      yLift: 0.075,
    }),
  );

  // Barriada Los Larios warm sandstone-limestone esplanade (keeps Campo de Domingo rural pasture green)
  group.add(
    createContouredStoneDistrict({
      cx: 1435,
      cy: 260,
      halfW: 192,
      halfH: 106,
      cornerRadius: 42,
      tintHex: '#DED4C2',
      curbHex: '#A0917B',
      textures,
      yLift: 0.075,
    }),
  );

  // El Prado southern residential row walkway (leaves El Prado football pitch grass natural)
  group.add(
    createContouredStoneDistrict({
      cx: 935,
      cy: 1295,
      halfW: 245,
      halfH: 52,
      cornerRadius: 24,
      tintHex: '#D6CEC0',
      curbHex: '#948B7D',
      textures,
      yLift: 0.075,
    }),
  );

  return group;
}

export function createRoadRibbon(
  pts: [number, number][],
  widthPx: number,
  colorHex: string,
  yBias = 0.095,
  stoneTexture?: THREE.Texture,
  stoneBumpTexture?: THREE.Texture,
): THREE.Group {
  const group = new THREE.Group();
  const cleanPts: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (
      cleanPts.length === 0 ||
      Math.hypot(x - cleanPts[cleanPts.length - 1][0], y - cleanPts[cleanPts.length - 1][1]) > 1.5
    ) {
      cleanPts.push([x, y]);
    }
  }
  if (cleanPts.length < 2) return group;

  const sampled: [number, number][] = [];
  if (cleanPts.length === 2) {
    const [ax, ay] = cleanPts[0];
    const [bx, by] = cleanPts[1];
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(4, Math.ceil(dist / 12));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      sampled.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  } else {
    const spline = new THREE.SplineCurve(cleanPts.map(([x, y]) => new THREE.Vector2(x, y)));
    const totalLen = spline.getLength();
    const steps = Math.max(12, Math.ceil(totalLen / 12));
    const spaced = spline.getSpacedPoints(steps);
    for (let s = 0; s < spaced.length; s++) {
      sampled.push([spaced[s].x, spaced[s].y]);
    }
  }

  const halfTotalPx = widthPx * 0.5 + (stoneTexture ? 2.4 : 3.2);
  const positions: number[] = [];
  const edgeAlphas: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushVert = (px: number, py: number, liftY: number, edgeAlpha: number, u: number, v: number) => {
    const idx = positions.length / 3;
    positions.push(to3DX(px), getTerrainHeight(px, py) + liftY, to3DZ(py));
    edgeAlphas.push(edgeAlpha);
    uvs.push(u, v);
    return idx;
  };

  // Enforce upward (+Y) triangle winding regardless of curve turn direction
  const pushTri = (a: number, b: number, c: number) => {
    const ax = positions[a * 3];
    const ay = positions[a * 3 + 1];
    const az = positions[a * 3 + 2];
    const bx = positions[b * 3];
    const by = positions[b * 3 + 1];
    const bz = positions[b * 3 + 2];
    const cx = positions[c * 3];
    const cy = positions[c * 3 + 1];
    const cz = positions[c * 3 + 2];
    const crossY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (crossY >= 0) {
      indices.push(a, b, c);
    } else {
      indices.push(a, c, b);
    }
  };

  const centerLift = yBias + 0.036;
  const shoulderLift = yBias + 0.016;
  const outerLift = Math.max(0.01, yBias * 0.25);
  const shoulderRatio = stoneTexture ? 0.78 : 0.68;
  const cols: [number, number, number][] = [
    [-1.0, outerLift, 0.0],
    [-shoulderRatio, shoulderLift, 0.94],
    [0.0, centerLift, 1.0],
    [shoulderRatio, shoulderLift, 0.94],
    [1.0, outerLift, 0.0],
  ];

  let accumDist = 0;
  const rowIndices: number[][] = [];
  const tangents: [number, number][] = [];

  for (let i = 0; i < sampled.length; i++) {
    const [px, py] = sampled[i];
    if (i > 0) {
      accumDist += Math.hypot(px - sampled[i - 1][0], py - sampled[i - 1][1]) * WORLD_SCALE;
    }
    const prev = sampled[Math.max(0, i - 1)];
    const next = sampled[Math.min(sampled.length - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    tangents.push([tx, ty]);
    const nx = -ty;
    const ny = tx;

    const row: number[] = [];
    for (let k = 0; k < cols.length; k++) {
      const [uRatio, lift, alpha] = cols[k];
      const offPx = uRatio * halfTotalPx;
      const vx = px + nx * offPx;
      const vy = py + ny * offPx;
      row.push(pushVert(vx, vy, lift, alpha, (uRatio * 0.5 + 0.5) * 0.35, accumDist / 14));
    }
    rowIndices.push(row);

    if (i > 0) {
      const prevRow = rowIndices[i - 1];
      for (let k = 0; k < cols.length - 1; k++) {
        pushTri(prevRow[k], prevRow[k + 1], row[k]);
        pushTri(prevRow[k + 1], row[k + 1], row[k]);
      }
    }
  }

  // Semicircular rounded caps at both start and finish with matching shoulder & feathered outer border
  const addRoundedCap = (rowIdx: number, centerPt: [number, number], dirX: number, dirY: number, isStart: boolean) => {
    const row = rowIndices[rowIdx];
    const centerV = row[2];
    const capSteps = 10;
    const baseAngle = Math.atan2(dirY, dirX);
    const vCoord = isStart ? 0 : accumDist / 14;
    let prevMid = isStart ? row[3] : row[1];
    let prevOut = isStart ? row[4] : row[0];
    const endMid = isStart ? row[1] : row[3];
    const endOut = isStart ? row[0] : row[4];

    for (let s = 1; s <= capSteps; s++) {
      const frac = s / capSteps;
      const ang = baseAngle - Math.PI * 0.5 + frac * Math.PI;
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const midV =
        s === capSteps
          ? endMid
          : pushVert(
              centerPt[0] + ux * halfTotalPx * shoulderRatio,
              centerPt[1] + uy * halfTotalPx * shoulderRatio,
              shoulderLift,
              0.94,
              0.22,
              vCoord,
            );
      const outV =
        s === capSteps
          ? endOut
          : pushVert(
              centerPt[0] + ux * halfTotalPx,
              centerPt[1] + uy * halfTotalPx,
              outerLift,
              0.0,
              0.35,
              vCoord,
            );
      pushTri(centerV, prevMid, midV);
      pushTri(prevMid, prevOut, midV);
      pushTri(prevOut, outV, midV);
      prevMid = midV;
      prevOut = outV;
    }
  };

  if (sampled.length >= 2) {
    addRoundedCap(0, sampled[0], -tangents[0][0], -tangents[0][1], true);
    const last = sampled.length - 1;
    addRoundedCap(last, sampled[last], tangents[last][0], tangents[last][1], false);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aEdgeAlpha', new THREE.Float32BufferAttribute(edgeAlphas, 1));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const isSand = !stoneTexture;
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    map: stoneTexture ?? null,
    bumpMap: stoneBumpTexture ?? null,
    bumpScale: stoneBumpTexture ? 0.14 : 0,
    roughness: isSand ? 0.94 : 0.88,
    metalness: 0.02,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aEdgeAlpha;
        varying float vRoadEdgeAlpha;
        varying vec3 vRoadWPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRoadEdgeAlpha = aEdgeAlpha;
        vRoadWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vRoadEdgeAlpha;
        varying vec3 vRoadWPos;`,
      )
      .replace(
        '#include <color_fragment>',
        isSand
          ? `#include <color_fragment>
        float sandGrain = sin(vRoadWPos.x * 0.55 + vRoadWPos.z * 0.48) * cos(vRoadWPos.x * 0.31 - vRoadWPos.z * 0.62) * 0.5 + 0.5;
        float sandFine = sin(vRoadWPos.x * 1.45 - vRoadWPos.z * 1.32) * 0.5 + 0.5;
        vec3 rimEarth = diffuseColor.rgb * 0.78;
        diffuseColor.rgb = mix(rimEarth, diffuseColor.rgb * (0.93 + sandGrain * 0.13 + sandFine * 0.05), smoothstep(0.08, 0.96, vRoadEdgeAlpha));
        float borderJitter = (sandGrain - 0.5) * 0.24 + (sandFine - 0.5) * 0.14;
        diffuseColor.a *= clamp(vRoadEdgeAlpha + borderJitter * (1.0 - vRoadEdgeAlpha), 0.0, 1.0);`
          : `#include <color_fragment>
        float cobbleWear = sin(vRoadWPos.x * 0.24 + vRoadWPos.z * 0.19) * 0.5 + 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.82, diffuseColor.rgb * (0.96 + cobbleWear * 0.07), smoothstep(0.06, 0.94, vRoadEdgeAlpha));
        float curbNoise = (cobbleWear - 0.5) * 0.16;
        diffuseColor.a *= clamp(vRoadEdgeAlpha + curbNoise * (1.0 - vRoadEdgeAlpha), 0.0, 1.0);`,
      );
  };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

interface AsphaltRoadTextureSet {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  apronAlbedo: THREE.CanvasTexture;
}

let cachedAsphaltRoadTextures: AsphaltRoadTextureSet | null = null;

export function getAsphaltRoadTextures(maxAnisotropy = 8): AsphaltRoadTextureSet {
  if (cachedAsphaltRoadTextures) return cachedAsphaltRoadTextures;

  const w = 256;
  const h = 512;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const ctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base worn mineral asphalt
  ctx.fillStyle = '#343942';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, w, h);

  // Subtle longitudinal tire-wear dark tracks in both lanes
  const leftTrack = ctx.createLinearGradient(44, 0, 110, 0);
  leftTrack.addColorStop(0, 'rgba(20, 23, 28, 0)');
  leftTrack.addColorStop(0.28, 'rgba(20, 23, 28, 0.28)');
  leftTrack.addColorStop(0.5, 'rgba(24, 27, 32, 0.10)');
  leftTrack.addColorStop(0.72, 'rgba(20, 23, 28, 0.28)');
  leftTrack.addColorStop(1, 'rgba(20, 23, 28, 0)');
  ctx.fillStyle = leftTrack;
  ctx.fillRect(44, 0, 66, h);

  const rightTrack = ctx.createLinearGradient(146, 0, 212, 0);
  rightTrack.addColorStop(0, 'rgba(20, 23, 28, 0)');
  rightTrack.addColorStop(0.28, 'rgba(20, 23, 28, 0.28)');
  rightTrack.addColorStop(0.5, 'rgba(24, 27, 32, 0.10)');
  rightTrack.addColorStop(0.72, 'rgba(20, 23, 28, 0.28)');
  rightTrack.addColorStop(1, 'rgba(20, 23, 28, 0)');
  ctx.fillStyle = rightTrack;
  ctx.fillRect(146, 0, 66, h);

  // Deterministic mineral aggregate grain
  let seed = 918273;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 6400; i++) {
    const gx = Math.floor(18 + rnd() * (w - 36));
    const gy = Math.floor(rnd() * h);
    const sz = rnd() > 0.72 ? 2 : 1;
    const tone = Math.floor(42 + rnd() * 46);
    ctx.fillStyle = `rgb(${tone}, ${tone + 3}, ${tone + 7})`;
    ctx.fillRect(gx, gy, sz, sz);
    const bVal = Math.floor(95 + rnd() * 75);
    bCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
    bCtx.fillRect(gx, gy, sz, sz);
  }

  // Granite/concrete edge curbs & subtle curb shadow gutters
  ctx.fillStyle = '#B8B3A8';
  ctx.fillRect(0, 0, 16, h);
  ctx.fillRect(w - 16, 0, 16, h);
  bCtx.fillStyle = '#D8D8D8';
  bCtx.fillRect(0, 0, 16, h);
  bCtx.fillRect(w - 16, 0, 16, h);

  // Curbstone joint lines every 64 px
  ctx.fillStyle = 'rgba(65, 60, 52, 0.45)';
  bCtx.fillStyle = '#505050';
  for (let jy = 0; jy < h; jy += 64) {
    ctx.fillRect(0, jy, 16, 2);
    ctx.fillRect(w - 16, jy, 16, 2);
    bCtx.fillRect(0, jy, 16, 2);
    bCtx.fillRect(w - 16, jy, 16, 2);
  }

  // Curb shadow transition bevel
  ctx.fillStyle = 'rgba(18, 20, 24, 0.65)';
  ctx.fillRect(16, 0, 4, h);
  ctx.fillRect(w - 20, 0, 4, h);

  // Solid crisp white shoulder edge markings
  ctx.fillStyle = '#EAEEF3';
  ctx.fillRect(24, 0, 6, h);
  ctx.fillRect(w - 30, 0, 6, h);

  // Dashed center divider line
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(125, 24, 6, 98);
  ctx.fillRect(125, 152, 6, 98);
  ctx.fillRect(125, 280, 6, 98);
  ctx.fillRect(125, 408, 6, 98);

  const albedo = new THREE.CanvasTexture(colCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.ClampToEdgeWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;
  albedo.needsUpdate = true;
  albedo.userData.ownTexture = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.ClampToEdgeWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = maxAnisotropy;
  bump.needsUpdate = true;
  bump.userData.ownTexture = true;

  // Separate seamless dark tarmac texture without lane lines for junction caps/roundabouts
  const apronCanvas = document.createElement('canvas');
  apronCanvas.width = 256;
  apronCanvas.height = 256;
  const aCtx = apronCanvas.getContext('2d')!;
  aCtx.fillStyle = '#343942';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const gx = Math.floor(rnd() * 256);
    const gy = Math.floor(rnd() * 256);
    const tone = Math.floor(42 + rnd() * 44);
    aCtx.fillStyle = `rgb(${tone}, ${tone + 3}, ${tone + 7})`;
    aCtx.fillRect(gx, gy, 2, 2);
  }
  const apronAlbedo = new THREE.CanvasTexture(apronCanvas);
  apronAlbedo.colorSpace = THREE.SRGBColorSpace;
  apronAlbedo.wrapS = THREE.RepeatWrapping;
  apronAlbedo.wrapT = THREE.RepeatWrapping;
  apronAlbedo.anisotropy = maxAnisotropy;
  apronAlbedo.needsUpdate = true;
  apronAlbedo.userData.ownTexture = true;

  cachedAsphaltRoadTextures = { albedo, bump, apronAlbedo };
  return cachedAsphaltRoadTextures;
}

export function createAsphaltCarRoad(opts: {
  pts: [number, number][];
  widthPx: number;
  yBias?: number;
  maxAnisotropy?: number;
  turnaroundEnds?: boolean;
  turnaroundStart?: boolean;
  turnaroundEnd?: boolean;
}): THREE.Group {
  const {
    pts,
    widthPx,
    yBias = 0.13,
    maxAnisotropy = 8,
    turnaroundEnds = false,
    turnaroundStart = turnaroundEnds,
    turnaroundEnd = turnaroundEnds,
  } = opts;
  const group = new THREE.Group();
  if (pts.length < 2) return group;

  const roadTex = getAsphaltRoadTextures(maxAnisotropy);

  // Smooth Catmull-Rom 2D spline through control points
  const splinePts = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.SplineCurve(splinePts);
  let rawLenPx = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    rawLenPx += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  }
  const divisions = Math.max(20, Math.ceil(rawLenPx / 14));
  const sampled = curve.getSpacedPoints(divisions);

  // 3-vertex cross-section (left curb, slight cambered center crown, right curb)
  const halfRoad = (widthPx * WORLD_SCALE) / 2;
  const halfTotal = halfRoad + 0.24; // includes granite curb border
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let accumDist3D = 0;
  for (let i = 0; i < sampled.length; i++) {
    const p = sampled[i];
    if (i > 0) {
      accumDist3D += Math.hypot(p.x - sampled[i - 1].x, p.y - sampled[i - 1].y) * WORLD_SCALE;
    }
    const prev = sampled[Math.max(0, i - 1)];
    const next = sampled[Math.min(sampled.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const perpX = -ty / len;
    const perpY = tx / len;

    const pxOff = (perpX * halfTotal) / WORLD_SCALE;
    const pyOff = (perpY * halfTotal) / WORLD_SCALE;

    const hC = getTerrainHeight(p.x, p.y);
    const hL = getTerrainHeight(p.x - pxOff, p.y - pyOff);
    const hR = getTerrainHeight(p.x + pxOff, p.y + pyOff);
    const baseH = Math.max(hC, Math.max(hL, hR) - 0.04) + yBias;

    const cx = to3DX(p.x);
    const cz = to3DZ(p.y);
    const nx3 = perpX * halfTotal;
    const nz3 = perpY * halfTotal;

    const vCoord = accumDist3D / 11.5;
    // Left curb edge (-perp)
    positions.push(cx - nx3, Math.max(hL + yBias - 0.02, baseH - 0.02), cz - nz3);
    normals.push(0, 1, 0);
    uvs.push(0, vCoord);
    // Center crown
    positions.push(cx, baseH + 0.025, cz);
    normals.push(0, 1, 0);
    uvs.push(0.5, vCoord);
    // Right curb edge (+perp)
    positions.push(cx + nx3, Math.max(hR + yBias - 0.02, baseH - 0.02), cz + nz3);
    normals.push(0, 1, 0);
    uvs.push(1, vCoord);

    if (i < sampled.length - 1) {
      const b = i * 3;
      // CCW winding producing +Y (upward) surface normals
      indices.push(b, b + 1, b + 3);
      indices.push(b + 1, b + 4, b + 3);
      indices.push(b + 1, b + 2, b + 4);
      indices.push(b + 2, b + 5, b + 4);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex.albedo,
    bumpMap: roadTex.bump,
    bumpScale: 0.09,
    roughness: 0.86,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const roadMesh = new THREE.Mesh(geo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Paved circular turnaround aprons at termini for smooth two-lane traffic loops
  const endPts: [number, number][] = [];
  if (turnaroundStart) endPts.push(pts[0]);
  if (turnaroundEnd) endPts.push(pts[pts.length - 1]);

  if (endPts.length > 0) {
    const padMat = new THREE.MeshStandardMaterial({
      map: roadTex.apronAlbedo,
      bumpMap: roadTex.bump,
      bumpScale: 0.07,
      roughness: 0.88,
      metalness: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xb8b3a8,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xeaeef3,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    for (const [ex, ey] of endPts) {
      const gy = getTerrainHeight(ex, ey) + yBias - 0.015;
      const gx = to3DX(ex);
      const gz = to3DZ(ey);
      const outerR = Math.max(halfTotal + 0.72, 2.28);

      const curbDisc = new THREE.Mesh(new THREE.CylinderGeometry(outerR + 0.24, outerR + 0.28, 0.09, 28), curbMat);
      curbDisc.position.set(gx, gy - 0.01, gz);
      curbDisc.receiveShadow = true;

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(outerR, outerR, 0.1, 28), padMat);
      pad.position.set(gx, gy, gz);
      pad.receiveShadow = true;

      const whiteGuide = new THREE.Mesh(new THREE.RingGeometry(outerR - 0.34, outerR - 0.2, 28), ringMat);
      whiteGuide.rotation.x = -Math.PI / 2;
      whiteGuide.position.set(gx, gy + 0.056, gz);

      // Flush painted mini-roundabout center medallion (cars drive smoothly around without snagging)
      const islandDot = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), ringMat);
      islandDot.rotation.x = -Math.PI / 2;
      islandDot.position.set(gx, gy + 0.058, gz);

      group.add(curbDisc, pad, whiteGuide, islandDot);
    }
  }

  return group;
}

export function createPlazaSlab(
  px: number,
  py: number,
  wPx: number,
  hPx: number,
  fillHex: string,
  borderHex: string,
  textures: ProceduralTextures,
): THREE.Group {
  // Organic contoured stone plaza blending smoothly into village streets (no thick square cake slabs!)
  return createContouredStoneDistrict({
    cx: px,
    cy: py,
    halfW: wPx * 0.56,
    halfH: hPx * 0.56,
    cornerRadius: Math.min(wPx, hPx) * 0.36,
    tintHex: fillHex,
    curbHex: borderHex,
    textures,
    yLift: 0.105,
  });
}

export function createAlamedaFountain(textures: ProceduralTextures): {
  group: THREE.Group;
  waterRing: THREE.Mesh;
  animate: (elapsed: number) => void;
} {
  const built = createHyperRealFountainGroup(
    textures.water,
    textures.waterBump,
    textures.townStone.anisotropy || 8,
    1.0,
  );
  const px = 955;
  const py = 632;
  built.group.position.set(to3DX(px), getTerrainHeight(px, py) + 0.16, to3DZ(py));
  return built;
}

export function createMurallasAndPasture(): THREE.Group {
  const group = new THREE.Group();
  const wallPts: [number, number][] = [
    [260, 290],
    [340, 385],
    [525, 425],
    [630, 325],
  ];
  const rt = getRealismTextures(8);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xd6c3a4,
    map: rt.ashlarAlbedo,
    bumpMap: rt.ashlarBump,
    bumpScale: 0.22,
    roughness: 0.9,
  });
  const merlonMat = new THREE.MeshStandardMaterial({
    color: 0xe6d7be,
    map: rt.ashlarAlbedo,
    bumpMap: rt.ashlarBump,
    bumpScale: 0.16,
    roughness: 0.85,
  });

  for (let i = 0; i < wallPts.length - 1; i++) {
    const [ax, ay] = wallPts[i];
    const [bx, by] = wallPts[i + 1];
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const len = Math.hypot((bx - ax) * WORLD_SCALE, (by - ay) * WORLD_SCALE);
    const angle = Math.atan2(by - ay, bx - ax);

    const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 1.85, 0.86), wallMat);
    seg.position.set(to3DX(mx), getTerrainHeight(mx, my) + 0.82, to3DZ(my));
    seg.rotation.y = -angle;
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.14, 0.98), merlonMat);
    cornice.position.y = 0.92;
    seg.add(cornice);

    const count = Math.max(3, Math.floor(len / 1.45));
    for (let m = 0; m < count; m++) {
      const t = (m + 0.5) / count - 0.5;
      const mer = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.44, 0.78), merlonMat);
      mer.position.set(t * len, 1.16, 0);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.62), merlonMat);
      cap.position.y = 0.28;
      mer.add(cap);
      seg.add(mer);
    }
  }

  // Afueras wooden pasture fence & organic 3D cows
  const fenceMat = new THREE.MeshStandardMaterial({
    color: 0x735336,
    map: rt.barkAlbedo,
    bumpMap: rt.barkBump,
    bumpScale: 0.14,
    roughness: 0.9,
  });
  const fx = 1295;
  const fy = 1061;
  const fw = 150 * WORLD_SCALE;
  const fd = 82 * WORLD_SCALE;
  const fyH = getTerrainHeight(fx, fy);

  const railSpecs: [number, number, number, number][] = [
    [0, -fd / 2, fw, 0.11],
    [0, fd / 2, fw, 0.11],
    [-fw / 2, 0, 0.11, fd],
    [fw / 2, 0, 0.11, fd],
  ];
  for (const [ox, oz, rw, rd] of railSpecs) {
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.11, rd), fenceMat);
    railTop.position.set(to3DX(fx) + ox, fyH + 0.68, to3DZ(fy) + oz);
    railTop.castShadow = true;
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.11, rd), fenceMat);
    railBot.position.set(to3DX(fx) + ox, fyH + 0.36, to3DZ(fy) + oz);
    group.add(railTop, railBot);
  }
  const postGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.88, 6);
  for (let i = -3; i <= 3; i++) {
    const pxOff = (i / 3) * (fw * 0.5);
    for (const pzOff of [-fd * 0.5, fd * 0.5]) {
      const post = new THREE.Mesh(postGeo, fenceMat);
      post.position.set(to3DX(fx) + pxOff, fyH + 0.42, to3DZ(fy) + pzOff);
      post.castShadow = true;
      group.add(post);
    }
  }

  const addCow = (cx: number, cy: number, rotY: number) => {
    const cow = new THREE.Group();
    const gy = getTerrainHeight(cx, cy);
    cow.position.set(to3DX(cx), gy, to3DZ(cy));
    cow.rotation.y = rotY;
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.88 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.9 });
    const muzzleMat = new THREE.MeshStandardMaterial({ color: 0xd9a89d, roughness: 0.72 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xd9ceb8, roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.56, 8, 12), whiteMat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.56;
    body.scale.set(1.0, 1.0, 0.95);
    body.castShadow = true;
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), spotMat);
    spot.position.set(-0.08, 0.62, 0.08);
    spot.scale.set(1.25, 0.85, 0.9);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.34, 8), whiteMat);
    neck.rotation.z = -0.95;
    neck.position.set(0.45, 0.65, 0);
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.18, 6, 8), whiteMat);
    head.rotation.z = Math.PI * 0.35;
    head.position.set(0.66, 0.71, 0);
    head.castShadow = true;
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), muzzleMat);
    muzzle.position.set(0.79, 0.66, 0);
    muzzle.scale.set(0.9, 0.8, 1.05);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.14, 6), hornMat);
      horn.position.set(0.6, 0.84, side * 0.09);
      horn.rotation.x = side * 0.55;
      cow.add(horn);
    }
    const legGeo = new THREE.CylinderGeometry(0.048, 0.036, 0.44, 7);
    for (const [lx, lz] of [
      [-0.31, -0.14],
      [-0.31, 0.14],
      [0.3, -0.14],
      [0.3, 0.14],
    ]) {
      const leg = new THREE.Mesh(legGeo, spotMat);
      leg.position.set(lx, 0.22, lz);
      leg.castShadow = true;
      cow.add(leg);
    }
    cow.add(body, spot, neck, head, muzzle);
    group.add(cow);
  };

  addCow(1265, 1055, 0.3);
  addCow(1325, 1072, -1.2);
  return group;
}

export function createTreeCluster(
  trees: { x: number; y: number; r: number; kind: 'olive' | 'cork' | 'orange' | 'palm' }[],
): { group: THREE.Group; palmCrowns: THREE.Group[] } {
  return createRealisticTreeGroup(trees, getTerrainHeight, to3DX, to3DZ, 8);
}

let cachedFeatheredAlphaTex: THREE.CanvasTexture | null = null;
function getFeatheredAlphaTex(): THREE.CanvasTexture {
  if (cachedFeatheredAlphaTex) return cachedFeatheredAlphaTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.68)');
  grad.addColorStop(0.82, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  cachedFeatheredAlphaTex = tex;
  return tex;
}

function createFeatheredPad(
  width: number,
  depth: number,
  colorHex: number | string,
  texMap: THREE.Texture | undefined,
  bumpMap: THREE.Texture | undefined,
  opacity: number,
  yPos: number,
  roughness = 0.92,
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    map: texMap,
    bumpMap,
    bumpScale: bumpMap ? 0.1 : 0,
    alphaMap: getFeatheredAlphaTex(),
    transparent: true,
    opacity,
    roughness,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = yPos;
  mesh.receiveShadow = true;
  return mesh;
}

export function createDecorHouseGroup(
  h: { x: number; y: number; w: number; h: number; roof: string },
  textures: ProceduralTextures,
): THREE.Group {
  const group = new THREE.Group();
  const gy = getTerrainHeight(h.x, h.y);
  group.position.set(to3DX(h.x), gy, to3DZ(h.y));

  const w = h.w * WORLD_SCALE;
  const d = h.h * WORLD_SCALE;
  const wallH = 1.9;

  // Softly feathered organic ground blend (zero hard stone disk or square slab!)
  const softBlend = createFeatheredPad(
    w * 1.65,
    d * 1.65,
    0xc8beac,
    textures.townStone,
    undefined,
    0.42,
    0.03,
    0.94,
  );

  const house = createHyperRealHouseGroup({
    w,
    d,
    wallH,
    roofColor: h.roof,
    wallColor: '#FAF5EC',
    stuccoMap: textures.stucco,
    stuccoBump: textures.stuccoBump,
    terracottaMap: textures.terracotta,
    terracottaBump: textures.terracottaBump,
    stoneMap: textures.townStone,
    maxAnisotropy: textures.townStone.anisotropy || 8,
  });
  house.position.y = 0.01;
  group.add(softBlend, house);
  return group;
}

export interface CabinSmokePuff {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
}

export interface PropertyVisualHandles {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  flagMesh: THREE.Mesh | null;
  horses: THREE.Group[];
  waterShimmer: THREE.Mesh | null;
  smokePuffs: CabinSmokePuff[];
}

export function createPropertyGroup(
  p: PropertyInfo,
  myUserId: number,
  playerLevel: number,
  textures: ProceduralTextures,
  isSoftwareGl = false,
): PropertyVisualHandles {
  const group = new THREE.Group();
  const gy = getTerrainHeight(p.mapX, p.mapY);
  group.position.set(to3DX(p.mapX), gy, to3DZ(p.mapY));

  const w = p.width * WORLD_SCALE;
  const d = p.height * WORLD_SCALE;
  const isMine = p.ownerUserId === myUserId;
  const isOwned = p.ownerUserId !== null;
  const locked = playerLevel < p.unlockLevel && !isOwned;

  const isCastle = p.slug === 'castillo-de-alcala';
  const isPool = p.slug === 'piscina-blancaazul';
  const isFootball = p.slug === 'campo-futbol-el-prado';
  const isDomingoField = p.slug === 'campo-de-domingo';
  const isBlancaazulHouse = p.zone === 'blancaazul' && !isPool;
  const cabinMeta = PURCHASABLE_CABIN_SPOTS.find((c) => c.slug === p.slug) ?? null;

  const horses: THREE.Group[] = [];
  const smokePuffs: CabinSmokePuff[] = [];
  let waterShimmer: THREE.Mesh | null = null;

  // Organic feathered blend under rural cabins & sleek low perimeter border when owned (NO rigid square grey slabs!)
  const padColor = isMine
    ? '#4D8A3E'
    : isOwned && p.ownerClanColor
      ? p.ownerClanColor
      : isBlancaazulHouse
        ? '#3E7EA6'
        : cabinMeta
          ? cabinMeta.kind === 'mountain'
            ? '#8E887B'
            : '#7D664D'
          : '#C7BEAE';

  if (cabinMeta) {
    const cabinBlend = createFeatheredPad(
      w * 1.55,
      d * 1.55,
      padColor,
      textures.stone,
      textures.stoneBump,
      0.55,
      0.04,
      0.95,
    );
    group.add(cabinBlend);
  } else if (!isFootball && !isDomingoField && (isOwned || isMine)) {
    // Sleek low-profile perimeter outline instead of solid opaque slab under house
    const frameMat = new THREE.MeshBasicMaterial({
      color: padColor,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const bw = 0.16;
    const hw = w * 0.56;
    const hd = d * 0.56;
    const fTop = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 + bw, bw), frameMat);
    fTop.rotation.x = -Math.PI / 2;
    fTop.position.set(0, 0.045, -hd);
    const fBot = fTop.clone();
    fBot.position.z = hd;
    const fLeft = new THREE.Mesh(new THREE.PlaneGeometry(bw, hd * 2), frameMat);
    fLeft.rotation.x = -Math.PI / 2;
    fLeft.position.set(-hw, 0.045, 0);
    const fRight = fLeft.clone();
    fRight.position.x = hw;
    group.add(fTop, fBot, fLeft, fRight);
  }

  if (isCastle) {
    const castle = createHyperRealCastleGroup(w, d, textures.townStone.anisotropy || 8);
    group.add(castle);
  } else if (isPool) {
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.35, d),
      new THREE.MeshStandardMaterial({ color: locked ? 0xdce3e8 : 0xf4fafd, roughness: 0.65 }),
    );
    deck.position.y = 0.26;
    deck.receiveShadow = true;
    group.add(deck);

    const water = new THREE.Mesh(
      new THREE.BoxGeometry(w - 1.6, 0.25, d - 1.6),
      new THREE.MeshPhysicalMaterial({
        color: locked ? 0x7ba3ba : 0x22aef0,
        map: textures.water,
        bumpMap: textures.waterBump,
        bumpScale: 0.08,
        roughness: 0.06,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 0.95,
      }),
    );
    water.position.y = 0.35;
    group.add(water);
    waterShimmer = water;

    // 2 colorful poolside umbrellas
    for (const [ux, uz, ucol] of [
      [-w * 0.38, -d * 0.34, 0xf59e0b],
      [w * 0.38, d * 0.34, 0xef4444],
    ] as [number, number, number][]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 1.35, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.4, roughness: 0.3 }),
      );
      pole.position.set(ux, 0.95, uz);
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 0.45, 10),
        new THREE.MeshStandardMaterial({ color: ucol, roughness: 0.65 }),
      );
      canopy.position.set(ux, 1.65, uz);
      canopy.castShadow = true;
      group.add(pole, canopy);
    }
  } else if (isFootball) {
    const stadium = createHyperRealFootballStadiumGroup(w, d, locked, textures.townStone.anisotropy || 8);
    group.add(stadium);
  } else if (isDomingoField) {
    // Rural pasture base
    const pasture = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.24, d),
      new THREE.MeshStandardMaterial({ color: locked ? 0xcbc4b0 : 0xbcc99a, roughness: 0.92 }),
    );
    pasture.position.y = 0.22;
    pasture.receiveShadow = true;
    group.add(pasture);

    // Realistic Timber Horse Stables (pitched gable roof, zero pyramid cone!)
    const stableMat = new THREE.MeshStandardMaterial({ color: 0x7c502c, roughness: 0.88 });
    const stableRoofMat = new THREE.MeshStandardMaterial({
      color: 0x6b3f21,
      map: textures.terracotta,
      bumpMap: textures.terracottaBump,
      bumpScale: 0.18,
      roughness: 0.8,
    });
    const stable = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 2.3), stableMat);
    stable.position.set(-w * 0.25, 1.15, -d * 0.24);
    stable.castShadow = true;
    const sRoof = new THREE.Group();
    sRoof.position.set(-w * 0.25, 2.08, -d * 0.24);
    const sSlopeGeo = new THREE.BoxGeometry(4.65, 0.12, 1.55);
    const sL = new THREE.Mesh(sSlopeGeo, stableRoofMat);
    sL.position.set(0, 0.36, -0.66);
    sL.rotation.x = 0.46;
    sL.castShadow = true;
    const sR = new THREE.Mesh(sSlopeGeo, stableRoofMat);
    sR.position.set(0, 0.36, 0.66);
    sR.rotation.x = -0.46;
    sR.castShadow = true;
    sRoof.add(sL, sR);
    group.add(stable, sRoof);

    // Hay bale
    const hay = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.72, 12),
      new THREE.MeshStandardMaterial({ color: 0xd9a82e, roughness: 0.92 }),
    );
    hay.rotation.z = Math.PI / 2;
    hay.position.set(-w * 0.02, 0.64, -d * 0.24);
    group.add(hay);

    // Finca Farmhouse (hyper-real Pueblo Blanco!)
    const finca = createHyperRealHouseGroup({
      w: 4.4,
      d: 2.6,
      wallH: 2.2,
      roofColor: '#B8502C',
      wallColor: '#FAF5EC',
      stuccoMap: textures.stucco,
      stuccoBump: textures.stuccoBump,
      terracottaMap: textures.terracotta,
      terracottaBump: textures.terracottaBump,
      stoneMap: textures.townStone,
      maxAnisotropy: textures.townStone.anisotropy || 8,
    });
    finca.position.set(w * 0.25, 0.16, -d * 0.22);
    group.add(finca);

    // 2 cute 3D horses inside paddock (bottom-left)
    const buildHorse = (hx: number, hz: number, coat: number, dir: number) => {
      const horse = new THREE.Group();
      horse.position.set(hx, 0.35, hz);
      horse.rotation.y = dir > 0 ? 0 : Math.PI;
      const coatMat = new THREE.MeshStandardMaterial({ color: coat, roughness: 0.78 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.48), coatMat);
      body.position.y = 0.65;
      body.castShadow = true;
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.55, 0.26), coatMat);
      neck.position.set(0.5, 0.95, 0);
      neck.rotation.z = -0.35;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.26), coatMat);
      head.position.set(0.7, 1.15, 0);
      const legGeo = new THREE.BoxGeometry(0.11, 0.45, 0.11);
      for (const [lx, lz] of [
        [-0.4, -0.15],
        [-0.4, 0.15],
        [0.4, -0.15],
        [0.4, 0.15],
      ]) {
        const leg = new THREE.Mesh(legGeo, coatMat);
        leg.position.set(lx, 0.22, lz);
        horse.add(leg);
      }
      horse.add(body, neck, head);
      group.add(horse);
      horses.push(horse);
    };
    buildHorse(-w * 0.3, d * 0.22, 0x8b4513, 1);
    buildHorse(-w * 0.1, d * 0.28, 0xd6b17c, -1);

    // Stargazing terrace & brass telescope (bottom-right)
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.28, 3.0),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
    );
    deck.position.set(w * 0.26, 0.4, d * 0.24);
    const tripod = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.95, 3),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.6, roughness: 0.35 }),
    );
    tripod.position.set(w * 0.26, 0.95, d * 0.24);
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 1.35, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 }),
    );
    tube.position.set(w * 0.28, 1.5, d * 0.24);
    tube.rotation.z = -0.85;
    group.add(deck, tripod, tube);
  } else if (cabinMeta) {
    // Detailed Artisan Woodland Log Cabin / North Sierra Stone & Timber Refuge
    const isMountain = cabinMeta.kind === 'mountain';
    const cabW = w * 0.84;
    const cabD = d * 0.72;
    const baseZShift = -d * 0.08;

    const stoneMat = new THREE.MeshStandardMaterial({
      color: isMountain ? 0x6f7378 : 0x6d6558,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.22,
      roughness: 0.93,
    });
    const logWoodMat = new THREE.MeshStandardMaterial({
      color: isMountain ? 0x4b3425 : 0x6d4528,
      bumpMap: textures.stuccoBump,
      bumpScale: 0.18,
      roughness: 0.88,
    });
    const darkBeamMat = new THREE.MeshStandardMaterial({
      color: 0x352216,
      bumpMap: textures.stuccoBump,
      bumpScale: 0.14,
      roughness: 0.9,
    });
    const roofShingleColor = locked
      ? 0x767470
      : isMine
        ? 0x2f4f32
        : p.ownerClanColor
          ? p.ownerClanColor
          : isMountain
            ? 0x36414d
            : 0x3e4e35;
    const roofMat = new THREE.MeshStandardMaterial({
      color: roofShingleColor,
      map: textures.stone,
      bumpMap: textures.terracottaBump,
      bumpScale: 0.22,
      roughness: 0.82,
    });
    const shutterColor = isMine ? 0x3f5a36 : isOwned && p.ownerClanColor ? p.ownerClanColor : isMountain ? 0x8b2e26 : 0x3a5f3c;
    const shutterMat = new THREE.MeshStandardMaterial({ color: shutterColor, roughness: 0.76 });

    // 1. Anchored Fieldstone Foundation Skirt & Gravel Terrace Path
    const stonePlinth = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.34, 0.74, cabD + 0.34), stoneMat);
    stonePlinth.position.set(0, 0.22, baseZShift);
    stonePlinth.castShadow = !isSoftwareGl;
    stonePlinth.receiveShadow = true;
    group.add(stonePlinth);

    // 2. Authentic Stacked Logs (forest) OR Dry-Stone Base + Alpine Larch Upper Story (mountain)
    const wallH = 1.98;
    if (isMountain) {
      const lowerStone = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.88, cabD), stoneMat);
      lowerStone.position.set(0, 0.92, baseZShift);
      lowerStone.castShadow = !isSoftwareGl;
      lowerStone.receiveShadow = true;
      const upperTimber = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.08, 1.16, cabD - 0.08), logWoodMat);
      upperTimber.position.set(0, 1.92, baseZShift);
      upperTimber.castShadow = !isSoftwareGl;
      upperTimber.receiveShadow = true;
      group.add(lowerStone, upperTimber);

      // Timber half-frame corner posts & tie beam
      const tieBeam = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.14, 0.14, cabD + 0.14), darkBeamMat);
      tieBeam.position.set(0, 1.38, baseZShift);
      group.add(tieBeam);
    } else {
      const logCore = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.16, wallH, cabD - 0.16), darkBeamMat);
      logCore.position.set(0, 0.56 + wallH * 0.5, baseZShift);
      logCore.castShadow = !isSoftwareGl;
      group.add(logCore);

      // Horizontal projecting round cedar logs + corner notch ends
      const logR = 0.15;
      const xLogGeo = new THREE.CylinderGeometry(logR, logR, cabW + 0.34, 8);
      xLogGeo.rotateZ(Math.PI / 2);
      const zLogGeo = new THREE.CylinderGeometry(logR, logR, cabD + 0.34, 8);
      zLogGeo.rotateX(Math.PI / 2);
      for (let tier = 0; tier < 6; tier++) {
        const ly = 0.68 + tier * 0.29;
        for (const sz of [-1, 1]) {
          const lX = new THREE.Mesh(xLogGeo, logWoodMat);
          lX.position.set(0, ly, baseZShift + sz * (cabD * 0.5 - 0.05));
          lX.castShadow = !isSoftwareGl;
          group.add(lX);
        }
        for (const sx of [-1, 1]) {
          const lZ = new THREE.Mesh(zLogGeo, logWoodMat);
          lZ.position.set(sx * (cabW * 0.5 - 0.05), ly + 0.14, baseZShift);
          lZ.castShadow = !isSoftwareGl;
          group.add(lZ);
        }
      }
    }

    // 3. True Pitched Gable Roof (ExtrudeGeometry with deep eaves & exposed timber ridge beam)
    const eaveOverX = 0.48;
    const roofHalfW = cabW * 0.5 + eaveOverX;
    const roofPeakH = isMountain ? 1.55 : 1.28;
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-roofHalfW, 0);
    roofShape.lineTo(0, roofPeakH);
    roofShape.lineTo(roofHalfW, 0);
    roofShape.lineTo(roofHalfW - 0.18, -0.14);
    roofShape.lineTo(0, roofPeakH - 0.22);
    roofShape.lineTo(-roofHalfW + 0.18, -0.14);
    roofShape.closePath();

    const roofLen = cabD + 0.95;
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: roofLen,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.05,
    });
    roofGeo.translate(0, 2.48, baseZShift - roofLen * 0.5);
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.castShadow = !isSoftwareGl;
    roofMesh.receiveShadow = true;
    group.add(roofMesh);

    // Gable end-triangle infill walls under the pitched roof
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-cabW * 0.48, 0);
    gableShape.lineTo(0, roofPeakH - 0.16);
    gableShape.lineTo(cabW * 0.48, 0);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
      depth: cabD - 0.12,
      bevelEnabled: false,
    });
    gableGeo.translate(0, 2.42, baseZShift - (cabD - 0.12) * 0.5);
    const gableFill = new THREE.Mesh(gableGeo, logWoodMat);
    group.add(gableFill);

    // Exposed ridge timber & front rafters
    const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, roofLen + 0.24), darkBeamMat);
    ridgeBeam.position.set(0, 2.48 + roofPeakH - 0.04, baseZShift);
    group.add(ridgeBeam);

    // 4. Covered Front Timber Veranda Porch + Steps + Brass Lantern + Studded Plank Door
    const porchD = 1.15;
    const porchZ = baseZShift + cabD * 0.5 + porchD * 0.5;
    const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.78, 0.18, porchD), logWoodMat);
    porchDeck.position.set(0, 0.5, porchZ);
    porchDeck.receiveShadow = true;
    porchDeck.castShadow = !isSoftwareGl;

    const stepSlab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.55), stoneMat);
    stepSlab.position.set(0, 0.22, porchZ + porchD * 0.5 + 0.22);
    stepSlab.receiveShadow = true;

    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.84, 0.12, porchD + 0.35), roofMat);
    porchRoof.position.set(0, 2.2, porchZ + 0.08);
    porchRoof.rotation.x = 0.2;
    porchRoof.castShadow = !isSoftwareGl;

    for (const px of [-cabW * 0.36, -0.78, 0.78, cabW * 0.36]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 1.65, 7), darkBeamMat);
      post.position.set(px, 1.38, porchZ + porchD * 0.44);
      post.castShadow = !isSoftwareGl;
      group.add(post);
    }
    for (const railSide of [-1, 1]) {
      const railW = cabW * 0.36 - 0.78;
      if (railW > 0.2) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(railW, 0.08, 0.08), darkBeamMat);
        rail.position.set(railSide * (0.78 + railW * 0.5), 1.06, porchZ + porchD * 0.44);
        group.add(rail);
      }
    }

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.46, 0.14), darkBeamMat);
    door.position.set(0, 1.24, baseZShift + cabD * 0.5 + 0.02);
    const doorHandle = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.25 }),
    );
    doorHandle.position.set(0.26, 1.2, baseZShift + cabD * 0.5 + 0.1);

    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.06, 0.2, 6),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.35,
      }),
    );
    lantern.position.set(-0.62, 1.82, baseZShift + cabD * 0.5 + 0.16);
    group.add(porchDeck, stepSlab, porchRoof, door, doorHandle, lantern);

    // 5. Shuttered Warm Paned Windows & Wooden Flower Boxes
    const winGlassMat = new THREE.MeshStandardMaterial({
      name: 'alcala_house_window',
      color: 0xfde68a,
      emissive: 0xd97706,
      emissiveIntensity: 0.18,
      roughness: 0.2,
    });
    for (const wx of [-cabW * 0.28, cabW * 0.28]) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.12), darkBeamMat);
      wf.position.set(wx, 1.56, baseZShift + cabD * 0.5 + 0.02);
      const wg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.52, 0.14), winGlassMat);
      wg.position.set(wx, 1.56, baseZShift + cabD * 0.5 + 0.03);
      for (const sDir of [-1, 1]) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.08), shutterMat);
        sh.position.set(wx + sDir * 0.46, 1.56, baseZShift + cabD * 0.5 + 0.04);
        group.add(sh);
      }
      const flowerBox = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.22), darkBeamMat);
      flowerBox.position.set(wx, 1.12, baseZShift + cabD * 0.5 + 0.12);
      const foliage = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.14, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x4d7c2b, roughness: 0.85 }),
      );
      foliage.position.set(wx, 1.24, baseZShift + cabD * 0.5 + 0.12);
      group.add(wf, wg, flowerBox, foliage);
    }

    // Side windows for crisp 360-degree silhouette
    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.66, 0.82), winGlassMat);
      sw.position.set(sx * (cabW * 0.5 + 0.02), 1.56, baseZShift);
      group.add(sw);
    }

    // 6. Stacked Split Firewood Rack tucked neatly beside cabin wall
    const logRackGroup = new THREE.Group();
    logRackGroup.position.set(cabW * 0.5 + 0.28, 0.45, baseZShift - cabD * 0.18);
    const splitLogGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.52, 6);
    splitLogGeo.rotateZ(Math.PI / 2);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3 - (row % 2); col++) {
        const fw = new THREE.Mesh(splitLogGeo, logWoodMat);
        fw.position.set(0, 0.08 + row * 0.14, -0.2 + (col + (row % 2) * 0.5) * 0.18);
        logRackGroup.add(fw);
      }
    }
    group.add(logRackGroup);

    // 7. Heavy Fieldstone Hearth Chimney + Live Animated Chimney Smoke Puffs
    const chX = -cabW * 0.34;
    const chZ = baseZShift - cabD * 0.18;
    const chTopY = 2.48 + roofPeakH + 0.78;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.76, chTopY - 0.15, 0.76), stoneMat);
    chimney.position.set(chX, 0.25 + (chTopY - 0.15) * 0.5, chZ);
    chimney.castShadow = !isSoftwareGl;
    const chCap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.92), darkBeamMat);
    chCap.position.set(chX, chTopY + 0.08, chZ);
    group.add(chimney, chCap);

    const smokeGeo = new THREE.SphereGeometry(0.24, 7, 7);
    const smokeBaseMat = new THREE.MeshBasicMaterial({
      color: 0xe6ecf2,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    for (let sIdx = 0; sIdx < 6; sIdx++) {
      const puff = new THREE.Mesh(smokeGeo, smokeBaseMat.clone());
      puff.position.set(chX, chTopY + 0.28 + sIdx * 0.36, chZ);
      group.add(puff);
      smokePuffs.push({ mesh: puff, baseX: chX, baseY: chTopY + 0.24, baseZ: chZ });
    }
  } else {
    // Standard detailed 3D Andalusian building
    const wallH = p.category === 'Institución' ? 3.2 : p.category === 'Patrimonio' ? 2.8 : 2.3;
    const roofColor = locked
      ? '#9E9488'
      : isMine
        ? '#3F5A36'
        : p.ownerClanColor ??
          (isBlancaazulHouse
            ? '#1D6FA5'
            : p.category === 'Institución'
              ? '#B88414'
              : '#C2522C');

    const house = createHyperRealHouseGroup({
      w: w * 0.92,
      d: d * 0.86,
      wallH,
      roofColor,
      wallColor: locked ? '#EAE4DA' : '#FAF6EE',
      isBlancaazul: isBlancaazulHouse,
      stuccoMap: textures.stucco,
      stuccoBump: textures.stuccoBump,
      terracottaMap: textures.terracotta,
      terracottaBump: textures.terracottaBump,
      stoneMap: textures.townStone,
      maxAnisotropy: textures.townStone.anisotropy || 8,
    });
    group.add(house);
  }

  // Flagpole if owned
  let flagMesh: THREE.Mesh | null = null;
  if (isOwned) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b2f2f, metalness: 0.4, roughness: 0.5 }),
    );
    pole.position.set(w * 0.38, isCastle ? 8.2 : 3.8, -d * 0.28);
    flagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.72, 0.08),
      new THREE.MeshStandardMaterial({
        color: p.ownerClanColor ?? (isMine ? '#3F5A36' : '#C2522C'),
        roughness: 0.6,
      }),
    );
    flagMesh.position.set(0.7, 1.3, 0);
    pole.add(flagMesh);
    group.add(pole);
  }

  // Crisp Nameplate Sprite
  const subText = isOwned
    ? `Nv.${p.level} · ${p.ownerName ?? 'Vecino'}`
    : locked
      ? `Nv.${p.unlockLevel}+`
      : `${p.effectivePrice.toLocaleString('es-ES')} GZC`;
  const label = createLabelSprite(p.name, {
    bg: isMine ? 'rgba(63, 90, 54, 0.94)' : 'rgba(255, 253, 248, 0.94)',
    border: isMine ? '#FFFFFF' : 'rgba(36, 30, 26, 0.28)',
    color: isMine ? '#FFFFFF' : '#241E1A',
    subText,
    subColor: isMine ? '#E9F2E4' : isOwned ? '#6B5B45' : '#C2522C',
    scale: 0.025,
  });
  label.position.set(0, isCastle ? 12.6 : 4.5, d * 0.45);
  group.add(label);

  // Invisible proxy hit box on Layer 1 for snappy raycasting
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.8, isCastle ? 11.5 : 5.5, d + 1.8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = isCastle ? 5.4 : 2.6;
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'property', property: p };
  group.add(hitProxy);

  return { group, hitProxy, flagMesh, horses, waterShimmer, smokePuffs };
}

/**
 * Lightweight interactive overlay (floating nameplate, owner/clan waving flag & Layer-1 click hitbox)
 * attached directly onto pre-built 3D city buildings (e.g. Jerez de la Frontera) so they reuse the
 * exact same property purchase & upgrade system without spawning duplicate building meshes.
 */
export function createPropertyOverlayGroup(
  p: PropertyInfo,
  myUserId: number,
  playerLevel: number,
  roofHeight: number,
): PropertyVisualHandles {
  const group = new THREE.Group();
  const gy = getTerrainHeight(p.mapX, p.mapY);
  group.position.set(to3DX(p.mapX), gy, to3DZ(p.mapY));

  const w = p.width * WORLD_SCALE;
  const d = p.height * WORLD_SCALE;
  const isMine = p.ownerUserId === myUserId;
  const isOwned = p.ownerUserId !== null;
  const locked = playerLevel < p.unlockLevel && !isOwned;

  let flagMesh: THREE.Mesh | null = null;
  if (isOwned) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 3.0, 8),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.85, roughness: 0.25 }),
    );
    pole.position.set(w * 0.34, roofHeight + 1.5, -d * 0.25);
    flagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.8, 0.08),
      new THREE.MeshStandardMaterial({
        color: p.ownerClanColor ?? (isMine ? '#3F5A36' : '#C2522C'),
        roughness: 0.6,
      }),
    );
    flagMesh.position.set(0.76, 1.05, 0);
    pole.add(flagMesh);
    group.add(pole);
  }

  const subText = isOwned
    ? `Nv.${p.level} · ${p.ownerName ?? 'Vecino'}`
    : locked
      ? `Nv.${p.unlockLevel}+`
      : `${p.effectivePrice.toLocaleString('es-ES')} GZC`;
  const label = createLabelSprite(p.name, {
    bg: isMine ? 'rgba(63, 90, 54, 0.94)' : 'rgba(255, 253, 248, 0.94)',
    border: isMine ? '#FFFFFF' : 'rgba(36, 30, 26, 0.28)',
    color: isMine ? '#FFFFFF' : '#241E1A',
    subText,
    subColor: isMine ? '#E9F2E4' : isOwned ? '#6B5B45' : '#C2522C',
    scale: 0.026,
  });
  label.position.set(0, roofHeight + (isOwned ? 4.2 : 2.3), d * 0.32);
  group.add(label);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.6, Math.max(4.5, roofHeight), d + 0.6),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = Math.max(4.5, roofHeight) * 0.5;
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'property', property: p };
  group.add(hitProxy);

  return { group, hitProxy, flagMesh, horses: [], waterShimmer: null, smokePuffs: [] };
}

// ---- Landmark Procedural Canvas Texture Helpers ----
function makeCustomTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.userData.ownTexture = true;
  return tex;
}

function makeNeonSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  return makeCustomTex(512, 160, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#140622');
    bg.addColorStop(0.5, '#26082C');
    bg.addColorStop(1, '#0F1630');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Outer cyan & inner magenta glowing frames
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 8;
    ctx.shadowColor = '#00E5FF';
    ctx.shadowBlur = 16;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.strokeStyle = '#FF2BD6';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#FF2BD6';
    ctx.shadowBlur = 12;
    ctx.strokeRect(22, 22, w - 44, h - 44);

    // Card suits accents
    ctx.shadowBlur = 10;
    ctx.font = 'bold 28px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FF3B7B';
    ctx.shadowColor = '#FF3B7B';
    ctx.fillText('♥', 54, 58);
    ctx.fillText('♦', w - 54, 58);
    ctx.fillStyle = '#00E5FF';
    ctx.shadowColor = '#00E5FF';
    ctx.fillText('♠', 54, 104);
    ctx.fillText('♣', w - 54, 104);

    // Main title
    ctx.font = '900 58px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FFF5C2';
    ctx.shadowColor = '#FFB703';
    ctx.shadowBlur = 22;
    ctx.fillText(title, w / 2, 66);

    // Subtitle
    ctx.font = '800 24px "JetBrains Mono", monospace';
    ctx.fillStyle = '#7DF9FF';
    ctx.shadowColor = '#00E5FF';
    ctx.shadowBlur = 14;
    ctx.fillText(subtitle, w / 2, 114);
  });
}

function makeFishMarketSignTexture(): THREE.CanvasTexture {
  return makeCustomTex(640, 180, (ctx, w, h) => {
    // Rich dark cedar carved signboard
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a1d14');
    bg.addColorStop(0.5, '#1e150e');
    bg.addColorStop(1, '#140e09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal wood grain streaks
    for (let y = 0; y < h; y += 5) {
      ctx.fillStyle = y % 10 === 0 ? 'rgba(255,215,155,0.04)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, y, w, 2);
    }

    // Dual-tone brass & forest/river border
    ctx.strokeStyle = '#d4a351';
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = 'rgba(212,163,81,0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(17, 17, w - 34, h - 34);

    // Left badge: fishing accent wave + fish silhouette
    ctx.fillStyle = '#0e7490';
    ctx.beginPath();
    ctx.arc(62, h / 2, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d4a351';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(58, h / 2, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(70, h / 2);
    ctx.lineTo(80, h / 2 - 7);
    ctx.lineTo(80, h / 2 + 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0e7490';
    ctx.beginPath();
    ctx.arc(50, h / 2 - 2, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Right badge: hunting pine & target emblem
    ctx.fillStyle = '#1f4d35';
    ctx.beginPath();
    ctx.arc(w - 62, h / 2, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d4a351';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = '#f5e6c4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(w - 62, h / 2, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w - 62, h / 2 - 18);
    ctx.lineTo(w - 62, h / 2 + 18);
    ctx.moveTo(w - 80, h / 2);
    ctx.lineTo(w - 44, h / 2);
    ctx.stroke();

    // Main title
    ctx.font = '900 48px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#090604';
    ctx.fillText('LA CORACHA', w / 2 + 2, 68 + 2);
    ctx.fillStyle = '#f8e6bd';
    ctx.fillText('LA CORACHA', w / 2, 68);

    // Subtitle
    ctx.font = '800 19px "JetBrains Mono", monospace';
    ctx.fillStyle = '#67e8f9';
    ctx.fillText('PESCA', w / 2 - 102, 126);
    ctx.fillStyle = '#d4a351';
    ctx.fillText('·', w / 2 - 46, 126);
    ctx.fillStyle = '#86efac';
    ctx.fillText('CAZA', w / 2 + 2, 126);
    ctx.fillStyle = '#d4a351';
    ctx.fillText('· TIENDA', w / 2 + 92, 126);
  });
}

function makeCorachaBayBannerTex(title: string, subtitle: string, bgHex: string, accentHex: string): THREE.CanvasTexture {
  return makeCustomTex(320, 96, (ctx, w, h) => {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef9ec';
    ctx.font = '900 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(title, w / 2, 36);
    ctx.fillStyle = accentHex;
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(subtitle, w / 2, 68);
  });
}

function makeCorachaWoodPlankTexture(baseHex: string, darkHex: string, lightHex: string): THREE.CanvasTexture {
  const tex = makeCustomTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    const planks = 8;
    const ph = h / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      ctx.fillStyle = i % 2 === 0 ? lightHex : darkHex;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(0, y, w, ph);
      ctx.globalAlpha = 1;
      // Wood grain lines
      for (let g = 0; g < 6; g++) {
        ctx.strokeStyle = g % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,235,200,0.06)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const gy = y + 4 + g * ((ph - 8) / 5);
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * 0.33, gy + ((i + g) % 3 - 1) * 2.5, w * 0.66, gy - ((i + g) % 2) * 2, w, gy);
        ctx.stroke();
      }
      // Plank seam
      ctx.fillStyle = 'rgba(15,10,6,0.6)';
      ctx.fillRect(0, y, w, 2);
      // Vertical joint
      const jx = ((i * 89 + 40) % (w - 40)) + 20;
      ctx.fillRect(jx, y, 2, ph);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  return tex;
}

function makeCorachaAwningTexture(stripeA: string, stripeB: string, trimHex: string): THREE.CanvasTexture {
  return makeCustomTex(256, 128, (ctx, w, h) => {
    const count = 8;
    const sw = w / count;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
      ctx.fillRect(i * sw, 0, sw + 1, h);
    }
    // Canvas weave sheen
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }
    // Bottom stitched hem
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, h - 14, w, 14);
  });
}

function makeRouletteFaceTexture(): THREE.CanvasTexture {
  return makeCustomTex(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.48;
    ctx.fillStyle = '#3B1E10';
    ctx.fillRect(0, 0, w, h);

    const pockets = 18;
    for (let i = 0; i < pockets; i++) {
      const a0 = (i / pockets) * Math.PI * 2;
      const a1 = ((i + 1) / pockets) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? '#15803D' : i % 2 === 0 ? '#B91C1C' : '#111827';
      ctx.fill();
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.64, 0, Math.PI * 2);
    ctx.fillStyle = '#2B160C';
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = '#FCD34D';
    ctx.fill();
  });
}

function makeArcadeWindowTexture(): THREE.CanvasTexture {
  return makeCustomTex(256, 160, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0D041E');
    bg.addColorStop(1, '#26083B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Three glowing slot-machine/arcade reels silhouettes
    const xs = [20, 96, 172];
    const cols = ['#FF2BD6', '#00E5FF', '#FFD166'];
    const glyphs = ['7', '★', '7'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#140C28';
      ctx.strokeStyle = cols[i];
      ctx.lineWidth = 4;
      ctx.shadowColor = cols[i];
      ctx.shadowBlur = 10;
      ctx.fillRect(xs[i], 22, 64, 114);
      ctx.strokeRect(xs[i], 22, 64, 114);

      ctx.fillStyle = '#FFF8DB';
      ctx.fillRect(xs[i] + 8, 46, 48, 52);
      ctx.shadowBlur = 0;
      ctx.fillStyle = i === 1 ? '#DB2777' : '#DC2626';
      ctx.font = '900 36px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyphs[i], xs[i] + 32, 73);
      ctx.shadowBlur = 8;
      ctx.fillStyle = cols[i];
      ctx.fillRect(xs[i] + 10, 110, 44, 14);
    }
  });
}

function makeNeonWashTexture(innerRgba: string): THREE.CanvasTexture {
  return makeCustomTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.55, innerRgba.replace(/[\d.]+\)$/, '0.18)'));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeStainedGlassTexture(isRose: boolean): THREE.CanvasTexture {
  return makeCustomTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1E1B18';
    ctx.fillRect(0, 0, w, h);
    const colors = ['#2563EB', '#DC2626', '#F59E0B', '#0EA5E9', '#10B981', '#A855F7'];
    if (isRose) {
      const cx = w / 2;
      const cy = h / 2;
      const petals = 12;
      for (let i = 0; i < petals; i++) {
        const a0 = (i / petals) * Math.PI * 2;
        const a1 = ((i + 1) / petals) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, w * 0.46, a0, a1);
        ctx.closePath();
        ctx.fillStyle = colors[i % colors.length];
        ctx.fill();
        ctx.strokeStyle = '#1C1917';
        ctx.lineWidth = 6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = '#FCD34D';
      ctx.fill();
      ctx.stroke();
    } else {
      const rows = 6;
      const cols = 3;
      const rw = w / cols;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 4 === 0 ? '#FBBF24' : colors[(r * 2 + c) % colors.length];
          ctx.fillRect(c * rw + 4, r * rh + 4, rw - 8, rh - 8);
        }
      }
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 7;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }
  });
}

function makeClockFaceTexture(): THREE.CanvasTexture {
  return makeCustomTex(128, 128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3B2F2F';
    ctx.lineWidth = 7;
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
      ctx.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50);
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = i % 3 === 0 ? 4 : 2.2;
      ctx.stroke();
    }
    // Hands at ~10:10
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 24, cy - 16);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 26, cy - 22);
    ctx.stroke();
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  });
}

function makeAzulejoDomeTexture(): THREE.CanvasTexture {
  return makeCustomTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(0, 0, w, h);
    const step = 32;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const odd = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = odd ? '#1E40AF' : '#2563EB';
        ctx.fillRect(x, y, step, step);
        // White & gold diamond azulejo motif
        ctx.fillStyle = odd ? '#F8FAFC' : '#93C5FD';
        ctx.beginPath();
        ctx.moveTo(x + step / 2, y + 4);
        ctx.lineTo(x + step - 4, y + step / 2);
        ctx.lineTo(x + step / 2, y + step - 4);
        ctx.lineTo(x + 4, y + step / 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(x + step / 2, y + step / 2, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function makeDieFaceTexture(pips: number): THREE.CanvasTexture {
  return makeCustomTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#FFFDF9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = pips === 1 ? '#DC2626' : '#111827';
    const c = w / 2;
    const lo = 34;
    const hi = w - 34;
    const coords: [number, number][] =
      pips === 1
        ? [[c, c]]
        : pips === 2
          ? [[lo, lo], [hi, hi]]
          : pips === 3
            ? [[lo, lo], [c, c], [hi, hi]]
            : pips === 4
              ? [[lo, lo], [hi, lo], [lo, hi], [hi, hi]]
              : pips === 5
                ? [[lo, lo], [hi, lo], [c, c], [lo, hi], [hi, hi]]
                : [[lo, lo], [hi, lo], [lo, c], [hi, c], [lo, hi], [hi, hi]];
    for (const [px, py] of coords) {
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function createGableRoofGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(0, height);
  shape.lineTo(width / 2, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createOrnateCross(mat: THREE.Material, scale = 1): THREE.Group {
  const cross = new THREE.Group();
  const v = new THREE.Mesh(new THREE.BoxGeometry(0.11 * scale, 1.05 * scale, 0.11 * scale), mat);
  v.position.y = 0.52 * scale;
  const h = new THREE.Mesh(new THREE.BoxGeometry(0.62 * scale, 0.11 * scale, 0.11 * scale), mat);
  h.position.y = 0.68 * scale;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12 * scale, 10, 8), mat);
  orb.position.y = 0.08 * scale;
  const tipGeo = new THREE.SphereGeometry(0.08 * scale, 8, 8);
  const tTop = new THREE.Mesh(tipGeo, mat);
  tTop.position.y = 1.05 * scale;
  const tL = new THREE.Mesh(tipGeo, mat);
  tL.position.set(-0.32 * scale, 0.68 * scale, 0);
  const tR = new THREE.Mesh(tipGeo, mat);
  tR.position.set(0.32 * scale, 0.68 * scale, 0);
  cross.add(v, h, orb, tTop, tL, tR);
  return cross;
}

function makeDealershipSignTexture(): THREE.CanvasTexture {
  return makeCustomTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(16, 16, w - 32, 4);
    ctx.fillRect(16, h - 20, w - 32, 4);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CONCESIONARIO', w / 2, h / 2 - 10);
    ctx.fillStyle = '#FBBF24';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('ALCALÁ MOTORS · EXPOSICIÓN', w / 2, h / 2 + 28);
  });
}

function makeHighwayGantryTexture(): THREE.CanvasTexture {
  return makeCustomTex(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0B3B8C';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // Spanish Autovía red-orange route badge "A-375"
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(22, 22, 118, 42);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 118, 42);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A-375', 81, 44);

    // Top destination label
    ctx.textAlign = 'left';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('CARRERA ONLINE', 154, 44);

    // Divider bar
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(22, 76, w - 44, 3);

    // Rule & speed line
    ctx.fillStyle = '#86EFAC';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TÚNEL SUBMARINO A-375 · PLAYA OESTE · +200 KM/H', w / 2, 108);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('PROHIBIDOS COCHES ROBADOS · CONEXIÓN BAJO EL MAR', w / 2, 136);
  });
}

function createSmallCypress(x: number, z: number, height: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0.26, z);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.13, 0.7, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.92 }),
  );
  trunk.position.y = 0.35;
  const foliage = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, height, 10),
    new THREE.MeshStandardMaterial({ color: 0x2d4c2b, roughness: 0.85 }),
  );
  foliage.position.y = 0.55 + height * 0.45;
  foliage.castShadow = true;
  g.add(trunk, foliage);
  return g;
}

export function createLandmarkGroup(
  lm: (typeof LANDMARKS)[number],
  textures: ProceduralTextures,
): {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  spinner: THREE.Object3D | null;
  animate: ((elapsed: number) => void) | null;
} {
  const group = new THREE.Group();
  const gy = getTerrainHeight(lm.x, lm.y);
  group.position.set(to3DX(lm.x), gy, to3DZ(lm.y));

  let spinner: THREE.Object3D | null = null;
  let animate: ((elapsed: number) => void) | null = null;
  const isSalon = lm.id === 'salon-juegos';
  const isFountain = lm.id === 'fuente-salada';
  const isLaCoracha = lm.id === 'la-coracha';
  const isDealership = lm.id === 'concesionario';
  const isSupermarket = lm.id === 'supermercado-mercadona';
  const isBoutique = lm.id === 'boutique-cristal';
  const isHighway = lm.id === 'autovia-a375';
  const isNaturalZone = lm.zone === 'zona-natural';
  const isChurch = lm.id === 'iglesia-san-jorge' || lm.id === 'iglesia-victoria';

  // Organic feathered stone blend under historic/natural landmarks; crisp fitted terrace only for commercial hubs (Mercadona builds its own asphalt lot)
  if (!isHighway && !isSupermarket) {
    if (isDealership || isBoutique) {
      const padH = 0.85;
      const stonePad = new THREE.Mesh(
        new THREE.BoxGeometry(isBoutique ? 11.2 : 11.2, padH, isBoutique ? 10.4 : 7.6),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          roughness: isBoutique ? 0.45 : 0.52,
          metalness: 0.16,
        }),
      );
      stonePad.position.y = 0.26 - padH * 0.5;
      stonePad.receiveShadow = true;
      group.add(stonePad);
    } else {
      const pw = isSalon ? 11.4 : isChurch ? 9.8 : isLaCoracha ? 10.4 : isFountain ? 6.8 : 7.4;
      const pd = isSalon ? 9.0 : isChurch ? 9.0 : isLaCoracha ? 8.6 : isFountain ? 6.8 : 6.8;
      // Soft radial feathered apron blending organically into terrain (NO hard square slab!)
      const softPad = createFeatheredPad(
        pw,
        pd,
        isNaturalZone ? 0xbcb5a6 : isSalon ? 0x3b313c : 0xd6cec0,
        isNaturalZone ? textures.stone : textures.townStone,
        isNaturalZone ? textures.stoneBump : textures.townStoneBump,
        isSalon ? 0.72 : 0.62,
        0.04,
        isSalon ? 0.68 : 0.9,
      );
      // Slim recessed foundation core strictly under building walls so nothing floats
      const corePlinth = new THREE.Mesh(
        new THREE.BoxGeometry(pw * 0.62, 0.28, pd * 0.6),
        new THREE.MeshStandardMaterial({
          color: isNaturalZone ? 0xa39b8c : isSalon ? 0x2d242e : 0xcbc2b2,
          map: textures.townStone,
          roughness: 0.9,
        }),
      );
      corePlinth.position.y = 0.12;
      corePlinth.receiveShadow = true;
      group.add(softPad, corePlinth);
    }
  }

  if (isSalon) {
    // =========================================================================
    // SALÓN DE JUEGOS DE ALCALÁ — Art-Deco Neon Casino & Arcade Hall
    // =========================================================================
    const darkFacadeMat = new THREE.MeshStandardMaterial({
      color: 0x220c24,
      roughness: 0.42,
      metalness: 0.25,
    });
    const burgundyMat = new THREE.MeshStandardMaterial({
      color: 0x6b1236,
      roughness: 0.48,
      metalness: 0.2,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xf4c44e,
      metalness: 0.88,
      roughness: 0.22,
    });
    const neonMagentaMat = new THREE.MeshStandardMaterial({
      color: 0xff5ae2,
      emissive: 0xff14cc,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    const neonCyanMat = new THREE.MeshStandardMaterial({
      color: 0x7df9ff,
      emissive: 0x00d9ff,
      emissiveIntensity: 2.1,
      roughness: 0.15,
    });
    const neonGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffe082,
      emissive: 0xffae00,
      emissiveIntensity: 1.9,
      roughness: 0.18,
    });
    const glassDoorMat = new THREE.MeshPhysicalMaterial({
      color: 0x19122e,
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 1.0,
      reflectivity: 0.95,
    });

    // Marble plinth step
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 0.28, 4.9),
      new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.45, metalness: 0.1 }),
    );
    plinth.position.y = 0.36;
    plinth.receiveShadow = true;
    group.add(plinth);

    // Main Art-Deco hall volume + setback upper tier
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.05, 4.3), darkFacadeMat);
    mainHall.position.y = 2.02;
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;
    group.add(mainHall);

    // Warm burgundy upper frieze band
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(7.14, 0.58, 4.44), burgundyMat);
    frieze.position.y = 3.28;
    frieze.castShadow = true;
    group.add(frieze);

    // Stepped Art-Deco central crown tower
    const crownMid = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.95, 3.2), darkFacadeMat);
    crownMid.position.set(0, 4.02, -0.2);
    crownMid.castShadow = true;
    const crownTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 2.2), burgundyMat);
    crownTop.position.set(0, 4.72, -0.2);
    group.add(crownMid, crownTop);

    // Fluted gold vertical pilasters flanking facade
    for (const px of [-3.35, -1.55, 1.55, 3.35]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 0.26), goldTrimMat);
      pil.position.set(px, 2.0, 2.15);
      pil.castShadow = true;
      group.add(pil);
      const pilBack = pil.clone();
      pilBack.position.z = -2.15;
      group.add(pilBack);
    }

    // Glowing vertical neon strips outlining front & back corners
    const cornerNeonGeo = new THREE.BoxGeometry(0.11, 3.18, 0.11);
    for (const [nx, nz] of [
      [-3.52, 2.17],
      [3.52, 2.17],
      [-3.52, -2.17],
      [3.52, -2.17],
    ]) {
      const strip = new THREE.Mesh(cornerNeonGeo, neonMagentaMat);
      strip.position.set(nx, 2.02, nz);
      group.add(strip);
    }

    // Glowing horizontal neon cornice lines (magenta roof + cyan lower frieze)
    const frontTopNeon = new THREE.Mesh(new THREE.BoxGeometry(7.32, 0.11, 0.11), neonMagentaMat);
    frontTopNeon.position.set(0, 3.6, 2.24);
    const backTopNeon = frontTopNeon.clone();
    backTopNeon.position.z = -2.24;
    const sideTopNeonL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 4.58), neonMagentaMat);
    sideTopNeonL.position.set(-3.62, 3.6, 0);
    const sideTopNeonR = sideTopNeonL.clone();
    sideTopNeonR.position.x = 3.62;

    const cyanTrimFront = new THREE.Mesh(new THREE.BoxGeometry(7.24, 0.08, 0.09), neonCyanMat);
    cyanTrimFront.position.set(0, 2.98, 2.22);
    const cyanCrown = new THREE.Mesh(new THREE.BoxGeometry(4.56, 0.09, 0.09), neonCyanMat);
    cyanCrown.position.set(0, 4.5, 1.42);
    group.add(frontTopNeon, backTopNeon, sideTopNeonL, sideTopNeonR, cyanTrimFront, cyanCrown);

    // Grand Double Entrance + Gold Arch Frame + Glowing Glass
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.25, 0.25), goldTrimMat);
    doorFrame.position.set(0, 1.6, 2.16);
    const doors = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.98, 0.16), glassDoorMat);
    doors.position.set(0, 1.48, 2.22);
    const doorDivider = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.2), goldTrimMat);
    doorDivider.position.set(0, 1.48, 2.24);
    group.add(doorFrame, doors, doorDivider);

    // Glowing arcade & slot-machine facade windows flanking the entrance
    const arcadeWinTex = makeArcadeWindowTexture();
    const arcadeWinMat = new THREE.MeshBasicMaterial({ map: arcadeWinTex });
    for (const wx of [-2.45, 2.45]) {
      const wFrame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.25, 0.16), neonCyanMat);
      wFrame.position.set(wx, 1.78, 2.14);
      const wScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.02), arcadeWinMat);
      wScreen.position.set(wx, 1.78, 2.24);
      group.add(wFrame, wScreen);
    }

    // Side glowing windows too (so it looks stunning from 360°!)
    for (const sx of [-3.52, 3.52]) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.1), arcadeWinMat);
      sw.position.set(sx + (sx > 0 ? 0.02 : -0.02), 1.85, 0);
      sw.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(sw);
    }

    // Projecting Vegas Marquee Canopy over Entrance + Brass Support Columns
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.42, 1.65), burgundyMat);
    marquee.position.set(0, 2.86, 2.88);
    marquee.castShadow = true;
    const marqueeRim = new THREE.Mesh(new THREE.BoxGeometry(4.32, 0.09, 1.75), neonCyanMat);
    marqueeRim.position.set(0, 2.66, 2.88);
    const marqueeTopRim = new THREE.Mesh(new THREE.BoxGeometry(4.32, 0.09, 1.75), neonGoldMat);
    marqueeTopRim.position.set(0, 3.07, 2.88);
    group.add(marquee, marqueeRim, marqueeTopRim);

    for (const cx of [-1.85, 1.85]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.45, 12), goldTrimMat);
      col.position.set(cx, 1.5, 3.5);
      col.castShadow = true;
      group.add(col);
    }

    // Animated Marquee Chase Bulbs!
    const bulbGeo = new THREE.SphereGeometry(0.075, 8, 8);
    const marqueeBulbs: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }[] = [];
    const bulbCountFront = 11;
    for (let i = 0; i < bulbCountFront; i++) {
      const bx = -1.9 + (i / (bulbCountFront - 1)) * 3.8;
      const mat = new THREE.MeshStandardMaterial({
        color: 0xfff8d6,
        emissive: 0xffb703,
        emissiveIntensity: 2.0,
      });
      const b = new THREE.Mesh(bulbGeo, mat);
      b.position.set(bx, 2.86, 3.74);
      group.add(b);
      marqueeBulbs.push({ mesh: b, mat });
    }
    for (const sx of [-2.12, 2.12]) {
      for (let i = 0; i < 4; i++) {
        const bz = 2.3 + i * 0.44;
        const mat = new THREE.MeshStandardMaterial({
          color: 0xfff8d6,
          emissive: 0xff2bd6,
          emissiveIntensity: 2.0,
        });
        const b = new THREE.Mesh(bulbGeo, mat);
        b.position.set(sx, 2.86, bz);
        group.add(b);
        marqueeBulbs.push({ mesh: b, mat });
      }
    }

    // Red Carpet Runner + Golden Velvet-Rope Stanchions
    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.04, 1.45),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.92 }),
    );
    carpet.position.set(0, 0.28, 2.96);
    group.add(carpet);
    for (const sx of [-1.05, 1.05]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.72, 10), goldTrimMat);
      st.position.set(sx, 0.62, 3.55);
      group.add(st);
    }

    // Big Illuminated Rooftop Neon Signboard ("CASINO · SALÓN")
    const signTex = makeNeonSignTexture('CASINO', 'SALÓN DE ALCALÁ');
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.56, 0.28), darkFacadeMat);
    signBack.position.set(0, 4.35, 1.85);
    const signFront = new THREE.Mesh(
      new THREE.PlaneGeometry(4.85, 1.42),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    signFront.position.set(0, 4.35, 2.0);
    const signRear = signFront.clone();
    signRear.position.z = 1.7;
    signRear.rotation.y = Math.PI;
    group.add(signBack, signFront, signRear);

    // Ornate Multi-Part Spinning 3D Roulette Wheel Crown on Roof
    const rouletteGroup = new THREE.Group();
    rouletteGroup.position.set(0, 6.08, -0.2);

    const backingHalo = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 10, 32), neonMagentaMat);
    rouletteGroup.add(backingHalo);

    const wheelSpin = new THREE.Group();
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.1, 10, 28), goldTrimMat);
    const faceTex = makeRouletteFaceTexture();
    const faceDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.96, 0.96, 0.18, 24),
      new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.25, metalness: 0.3 }),
    );
    faceDisk.rotation.x = Math.PI / 2;
    const turret = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.28), goldTrimMat);
    turret.position.z = 0.08;
    const turret2 = turret.clone();
    turret2.rotation.z = Math.PI / 2;
    wheelSpin.add(bezel, faceDisk, turret, turret2);
    rouletteGroup.add(wheelSpin);
    group.add(rouletteGroup);
    spinner = wheelSpin;

    // Two Floating Glossy 3D Dice on Flanking Pedestals
    const dieGeo = new THREE.BoxGeometry(0.82, 0.82, 0.82);
    const dieMats = [1, 2, 3, 4, 5, 6].map(
      (p) =>
        new THREE.MeshStandardMaterial({
          map: makeDieFaceTexture(p),
          roughness: 0.2,
          metalness: 0.08,
        }),
    );
    const dieL = new THREE.Mesh(dieGeo, dieMats);
    dieL.position.set(-2.95, 4.3, -0.2);
    dieL.rotation.set(0.35, 0.6, 0.18);
    dieL.castShadow = true;
    const dieR = new THREE.Mesh(dieGeo, dieMats);
    dieR.position.set(2.95, 4.3, -0.2);
    dieR.rotation.set(-0.28, -0.45, -0.22);
    dieR.castShadow = true;
    group.add(dieL, dieR);

    // Sidewalk Neon Wash Glow Planes + Soft Colored PointLights
    const washMagTex = makeNeonWashTexture('rgba(255,43,214,0.52)');
    const washCyanTex = makeNeonWashTexture('rgba(0,229,255,0.48)');
    const washL = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 4.4),
      new THREE.MeshBasicMaterial({ map: washMagTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    washL.rotation.x = -Math.PI / 2;
    washL.position.set(-2.1, 0.29, 2.2);
    const washR = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 4.4),
      new THREE.MeshBasicMaterial({ map: washCyanTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    washR.rotation.x = -Math.PI / 2;
    washR.position.set(2.1, 0.29, 2.2);
    group.add(washL, washR);

    animate = (elapsed: number) => {
      // Marquee Vegas chase bulbs
      for (let i = 0; i < marqueeBulbs.length; i++) {
        const wave = Math.sin(elapsed * 8.5 - i * 0.65);
        marqueeBulbs[i].mat.emissiveIntensity = wave > 0.2 ? 3.2 : 0.45;
        marqueeBulbs[i].mat.color.setHex(wave > 0.2 ? 0xffffff : 0x5c3c28);
      }
      // Subtle living neon pulse & hovering dice
      const pulse = 1.85 + Math.sin(elapsed * 4.2) * 0.55;
      neonMagentaMat.emissiveIntensity = pulse;
      neonCyanMat.emissiveIntensity = 1.85 + Math.cos(elapsed * 3.8) * 0.5;
      dieL.rotation.y = elapsed * 0.7;
      dieL.position.y = 4.35 + Math.sin(elapsed * 2.4) * 0.16;
      dieR.rotation.y = -elapsed * 0.75;
      dieR.position.y = 4.35 + Math.cos(elapsed * 2.4) * 0.16;
    };
  } else if (isChurch) {
    // =========================================================================
    // IGLESIAS DE ALCALÁ — Authentic Andalusian Catholic Parish Architecture
    // =========================================================================
    const isVictoria = lm.id === 'iglesia-victoria';

    const limeMat = new THREE.MeshStandardMaterial({
      color: isVictoria ? 0xfffdf9 : 0xf7f2e7,
      map: textures.stucco,
      bumpMap: textures.stuccoBump,
      bumpScale: 0.09,
      roughness: 0.85,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: isVictoria ? 0xdfb14b : 0xcfb07a,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.15,
      roughness: 0.8,
    });
    const terracottaMat = new THREE.MeshStandardMaterial({
      color: 0xb8522d,
      map: textures.terracotta,
      bumpMap: textures.terracottaBump,
      bumpScale: 0.24,
      roughness: 0.72,
    });
    const azulejoMat = new THREE.MeshPhysicalMaterial({
      map: makeAzulejoDomeTexture(),
      roughness: 0.18,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    const spireMat = isVictoria
      ? azulejoMat
      : new THREE.MeshPhysicalMaterial({
          color: 0x1e6b52,
          roughness: 0.26,
          metalness: 0.15,
          clearcoat: 0.75,
        });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.8 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x8f6b2e, metalness: 0.8, roughness: 0.3 });
    const crossMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.88,
      roughness: 0.22,
      emissive: 0x92400e,
      emissiveIntensity: 0.22,
    });
    const roseMat = new THREE.MeshBasicMaterial({ map: makeStainedGlassTexture(true) });
    const lancetMat = new THREE.MeshBasicMaterial({ map: makeStainedGlassTexture(false) });

    // Front atrium stone steps
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 1.0), trimMat);
    step1.position.set(0, 0.32, 2.75);
    step1.receiveShadow = true;
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 0.65), trimMat);
    step2.position.set(0, 0.44, 2.48);
    group.add(step1, step2);

    // Central High Nave (Latin cross main hall)
    const nave = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.05, 4.9), limeMat);
    nave.position.set(0, 1.78, -0.05);
    nave.castShadow = true;
    nave.receiveShadow = true;
    group.add(nave);

    // Pitched Barrel-Tile Gable Roof over Nave (NO flat slab!)
    const naveRoof = new THREE.Mesh(createGableRoofGeo(3.48, 1.28, 5.15), terracottaMat);
    naveRoof.position.set(0, 3.28, -0.05);
    naveRoof.castShadow = true;
    group.add(naveRoof);

    // Lower Side Aisles flanking the nave with sloped lean-to roofs
    for (const side of [-1, 1]) {
      const aisle = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 3.7), limeMat);
      aisle.position.set(side * 2.02, 1.25, 0.15);
      aisle.castShadow = true;
      aisle.receiveShadow = true;
      group.add(aisle);

      const aisleRoof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 3.92), terracottaMat);
      aisleRoof.position.set(side * 2.06, 2.38, 0.15);
      aisleRoof.rotation.z = side * -0.34;
      aisleRoof.castShadow = true;
      group.add(aisleRoof);

      // Exterior buttresses & stained-glass lancet windows along nave sides
      for (const wz of [-0.95, 0.2, 1.3]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.85), lancetMat);
        win.position.set(side * 1.565, 2.68, wz);
        win.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        group.add(win);
      }
      for (const bz of [-1.45, 0.5, 1.85]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.85, 0.34), trimMat);
        buttress.position.set(side * 2.58, 1.18, bz);
        buttress.castShadow = true;
        group.add(buttress);
      }
    }

    // Crossing Transepts projecting left & right
    const transept = new THREE.Mesh(new THREE.BoxGeometry(5.55, 2.85, 1.85), limeMat);
    transept.position.set(0, 1.68, -0.85);
    transept.castShadow = true;
    group.add(transept);
    const transeptRoof = new THREE.Mesh(createGableRoofGeo(2.15, 1.05, 5.75), terracottaMat);
    transeptRoof.rotation.y = Math.PI / 2;
    transeptRoof.position.set(0, 3.08, -0.85);
    transeptRoof.castShadow = true;
    group.add(transeptRoof);

    // Semicircular Rounded Apse (rear sanctuary) + Conical Terracotta Half-Dome
    const apse = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.42, 2.5, 16, 1, false, Math.PI * 0.5, Math.PI),
      limeMat,
    );
    apse.position.set(0, 1.5, -2.42);
    apse.castShadow = true;
    const apseRoof = new THREE.Mesh(new THREE.ConeGeometry(1.52, 1.05, 16), terracottaMat);
    apseRoof.position.set(0, 3.25, -2.42);
    apseRoof.castShadow = true;
    group.add(apse, apseRoof);

    // Grand West Entrance Portal (pilasters, archway, pediment, double oak doors, Rose Window)
    const facadeTri = new THREE.Mesh(createGableRoofGeo(3.26, 1.24, 0.22), limeMat);
    facadeTri.position.set(0, 3.28, 2.38);
    group.add(facadeTri);

    const portalArch = new THREE.Mesh(new THREE.BoxGeometry(1.92, 2.05, 0.28), trimMat);
    portalArch.position.set(0, 1.38, 2.42);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.68, 0.14), darkWoodMat);
    door.position.set(0, 1.22, 2.52);
    const portalPediment = new THREE.Mesh(createGableRoofGeo(2.15, 0.55, 0.34), trimMat);
    portalPediment.position.set(0, 2.4, 2.44);
    for (const px of [-0.78, 0.78]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.9, 10), trimMat);
      col.position.set(px, 1.35, 2.54);
      group.add(col);
    }
    group.add(portalArch, door, portalPediment);

    // Luminous Circular Rose Window (Rosetón) above the main portal
    const roseRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 8, 24), trimMat);
    roseRing.position.set(0, 3.35, 2.48);
    const roseGlass = new THREE.Mesh(new THREE.CircleGeometry(0.44, 24), roseMat);
    roseGlass.position.set(0, 3.35, 2.47);
    group.add(roseRing, roseGlass);

    // Facade Peak Cross
    const facadeCross = createOrnateCross(crossMat, 0.65);
    facadeCross.position.set(0, 4.5, 2.42);
    group.add(facadeCross);

    // Octagonal Crossing Dome / Lantern (signature azulejo ceramic dome on La Victoria!)
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.04, 0.9, 8), limeMat);
    drum.position.set(0, 4.05, -0.85);
    drum.castShadow = true;
    const domeRim = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.14, 8), trimMat);
    domeRim.position.set(0, 4.5, -0.85);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(isVictoria ? 1.02 : 0.88, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      isVictoria ? azulejoMat : terracottaMat,
    );
    dome.position.set(0, 4.52, -0.85);
    dome.scale.set(1, isVictoria ? 1.12 : 0.85, 1);
    dome.castShadow = true;
    const domeCross = createOrnateCross(crossMat, 0.72);
    domeCross.position.set(0, isVictoria ? 5.65 : 5.25, -0.85);
    group.add(drum, domeRim, dome, domeCross);

    // ---- Open-Arched Bell Tower (Campanario) with Clock & Swinging Bronze Bell ----
    const towerX = isVictoria ? 2.18 : -2.18;
    const towerZ = 1.65;
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(1.42, 4.2, 1.42), limeMat);
    towerBase.position.set(towerX, 2.35, towerZ);
    towerBase.castShadow = true;
    towerBase.receiveShadow = true;
    group.add(towerBase);

    // Sandstone cornice ledges
    for (const cy of [2.5, 4.45]) {
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.2, 1.64), trimMat);
      cornice.position.set(towerX, cy, towerZ);
      group.add(cornice);
    }

    // Classic Andalusian Church Clock Face on front of tower
    const clock = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 20),
      new THREE.MeshBasicMaterial({ map: makeClockFaceTexture() }),
    );
    clock.position.set(towerX, 3.65, towerZ + 0.73);
    group.add(clock);

    // Open-Arched Belfry Stage (4 corner piers — NOT a solid closed box!)
    for (const [ox, oz] of [
      [-0.56, -0.56],
      [0.56, -0.56],
      [-0.56, 0.56],
      [0.56, 0.56],
    ]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.42, 0.28), trimMat);
      pier.position.set(towerX + ox, 5.25, towerZ + oz);
      pier.castShadow = true;
      group.add(pier);
    }
    const belfryTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.26, 1.6), trimMat);
    belfryTop.position.set(towerX, 6.02, towerZ);
    belfryTop.castShadow = true;
    group.add(belfryTop);

    // Hanging Swinging Bronze Bell inside the open belfry!
    const bellPivot = new THREE.Group();
    bellPivot.position.set(towerX, 5.76, towerZ);
    const bellBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.36, 0.58, 14),
      bronzeMat,
    );
    bellBody.position.y = -0.35;
    const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 16), bronzeMat);
    bellRim.rotation.x = Math.PI / 2;
    bellRim.position.y = -0.62;
    bellPivot.add(bellBody, bellRim);
    group.add(bellPivot);

    // Corner Pinnacles + Glazed-Tile Spire + Ornate Golden Cross
    for (const [px, pz] of [
      [-0.64, -0.64],
      [0.64, -0.64],
      [-0.64, 0.64],
      [0.64, 0.64],
    ]) {
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 6), trimMat);
      pin.position.set(towerX + px, 6.38, towerZ + pz);
      group.add(pin);
    }
    const spire = new THREE.Mesh(
      isVictoria ? new THREE.SphereGeometry(0.68, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55) : new THREE.ConeGeometry(0.95, 1.85, 4),
      spireMat,
    );
    if (!isVictoria) {
      spire.rotation.y = Math.PI / 4;
      spire.position.set(towerX, 7.05, towerZ);
    } else {
      spire.scale.set(1, 1.55, 1);
      spire.position.set(towerX, 6.12, towerZ);
    }
    spire.castShadow = true;
    group.add(spire);

    const towerCross = createOrnateCross(crossMat, 0.92);
    towerCross.position.set(towerX, isVictoria ? 7.16 : 7.92, towerZ);
    group.add(towerCross);

    // Flanking Mediterranean Cypress Trees framing the parish atrium
    group.add(createSmallCypress(isVictoria ? -2.95 : 2.95, 2.35, 3.0));
    group.add(createSmallCypress(isVictoria ? -2.95 : 2.95, -2.05, 2.6));

    // Golden Devotion Aura Ring on courtyard ground
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(3.45, 4.05, 36),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.29;
    group.add(aura);

    animate = (elapsed: number) => {
      bellPivot.rotation.z = Math.sin(elapsed * 2.1 + (isVictoria ? 0 : 1.4)) * 0.28;
      (aura.material as THREE.MeshBasicMaterial).opacity =
        0.34 + Math.sin(elapsed * 2.8) * 0.18;
    };
  } else if (isFountain) {
    const salada = createHyperRealFountainGroup(
      textures.water,
      textures.waterBump,
      textures.townStone.anisotropy || 8,
      1.15,
    );
    salada.group.position.y = 0.22;
    group.add(salada.group);
    animate = salada.animate;
  } else if (isLaCoracha) {
    // =========================================================================
    // LA CORACHA — Tienda & Lonja de Pesca y Caza (Timber & Stone Outfitter)
    // =========================================================================
    const cedarTex = makeCorachaWoodPlankTexture('#6f4729', '#4a2e1a', '#8b5c37');
    const deckTex = makeCorachaWoodPlankTexture('#7b5535', '#583b22', '#956a44');
    const fishAwningTex = makeCorachaAwningTexture('#0e7490', '#f5eedc', '#d4a351');
    const huntAwningTex = makeCorachaAwningTexture('#1f4d35', '#e8dec5', '#d4a351');

    const cedarWallMat = new THREE.MeshStandardMaterial({
      map: cedarTex,
      roughness: 0.86,
      metalness: 0.04,
    });
    const darkBeamMat = new THREE.MeshStandardMaterial({
      color: 0x312014,
      roughness: 0.82,
      metalness: 0.05,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.88,
      metalness: 0.03,
    });
    const stoneBaseMat = new THREE.MeshStandardMaterial({
      color: 0x7b7569,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.14,
      roughness: 0.92,
    });
    const slateRoofMat = new THREE.MeshStandardMaterial({
      color: 0x223035,
      roughness: 0.44,
      metalness: 0.38,
    });
    const copperTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc29248,
      roughness: 0.28,
      metalness: 0.82,
    });
    const wroughtIronMat = new THREE.MeshStandardMaterial({
      color: 0x1e2226,
      roughness: 0.46,
      metalness: 0.78,
    });
    const shopGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffe9bf,
      emissive: 0xffa84c,
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.72,
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 1.0,
    });
    const fishAccentMat = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      roughness: 0.45,
      metalness: 0.15,
    });
    const huntAccentMat = new THREE.MeshStandardMaterial({
      color: 0x1f4d35,
      roughness: 0.55,
      metalness: 0.1,
    });
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xdff6ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.18,
    });
    const silverFishMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.82,
    });
    const warmBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xfbbf24,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0xc2a06c,
      roughness: 0.94,
    });
    const crateGreenMat = new THREE.MeshStandardMaterial({
      color: 0x3f5437,
      roughness: 0.78,
      metalness: 0.12,
    });

    // 1. Grounded timber boardwalk porch & stone foundation skirt (no floating!)
    const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.36, 6.9), deckMat);
    porchDeck.position.set(0, 0.20, 0.35);
    porchDeck.receiveShadow = true;
    porchDeck.castShadow = true;
    group.add(porchDeck);

    // Front wooden entry step centered at doorway
    const frontStep = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 0.65), darkBeamMat);
    frontStep.position.set(0, 0.10, 4.02);
    frontStep.receiveShadow = true;
    frontStep.castShadow = true;
    group.add(frontStep);

    // 2. Main shop cabin shell (recessed behind porch with timber walls + stone wainscot)
    const cabinBody = new THREE.Mesh(new THREE.BoxGeometry(7.9, 2.85, 4.35), cedarWallMat);
    cabinBody.position.set(0, 1.80, -0.45);
    cabinBody.castShadow = true;
    cabinBody.receiveShadow = true;
    group.add(cabinBody);

    // Natural sierra stone lower skirt wrapping cabin
    const stoneSkirt = new THREE.Mesh(new THREE.BoxGeometry(8.08, 0.95, 4.52), stoneBaseMat);
    stoneSkirt.position.set(0, 0.85, -0.45);
    stoneSkirt.castShadow = true;
    stoneSkirt.receiveShadow = true;
    group.add(stoneSkirt);

    // Corner stone pilasters anchoring all four corners
    for (const px of [-3.98, 3.98]) {
      for (const pz of [-2.62, 1.72]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.0, 0.46), stoneBaseMat);
        pil.position.set(px, 1.86, pz);
        pil.castShadow = true;
        pil.receiveShadow = true;
        group.add(pil);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.56), darkBeamMat);
        cap.position.set(px, 3.38, pz);
        group.add(cap);
      }
    }

    // Center wide glazed double-door shop entrance with wrought-iron frames & warm glow
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.38, 0.24), darkBeamMat);
    doorFrame.position.set(0, 1.56, 1.72);
    group.add(doorFrame);
    for (const side of [-0.46, 0.46]) {
      const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.16, 0.12), shopGlassMat);
      doorLeaf.position.set(side, 1.54, 1.77);
      group.add(doorLeaf);
      const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 0.14), copperTrimMat);
      kickPlate.position.set(side, 0.72, 1.77);
      group.add(kickPlate);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), wroughtIronMat);
      handle.position.set(side > 0 ? 0.12 : -0.12, 1.48, 1.86);
      group.add(handle);
    }
    // Welcome mat
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.04, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.96 }),
    );
    mat.position.set(0, 0.40, 2.38);
    group.add(mat);

    // Wide illuminated shop display windows flanking entrance (left = Pesca, right = Caza)
    for (const wx of [-2.45, 2.45]) {
      const isLeft = wx < 0;
      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.45, 0.18), isLeft ? fishAccentMat : huntAccentMat);
      winFrame.position.set(wx, 1.98, 1.72);
      group.add(winFrame);
      const winPane = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.24, 0.10), shopGlassMat);
      winPane.position.set(wx, 1.98, 1.77);
      group.add(winPane);
      // Window mullions so it clearly reads as a mercantile storefront
      const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.26, 0.14), darkBeamMat);
      mullionV.position.set(wx, 1.98, 1.80);
      const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.06, 0.14), darkBeamMat);
      mullionH.position.set(wx, 2.04, 1.80);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.34), darkBeamMat);
      sill.position.set(wx, 1.24, 1.82);
      group.add(mullionV, mullionH, sill);
    }

    // Side & back storefront windows so the shop looks finished from all 360° camera angles
    for (const sx of [-3.98, 3.98]) {
      const sideFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.28, 2.05), darkBeamMat);
      sideFrame.position.set(sx, 2.0, -0.45);
      const sidePane = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.08, 1.82), shopGlassMat);
      sidePane.position.set(sx > 0 ? sx + 0.05 : sx - 0.05, 2.0, -0.45);
      group.add(sideFrame, sidePane);
    }
    const backSignPanel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.16), darkBeamMat);
    backSignPanel.position.set(0, 2.2, -2.65);
    group.add(backSignPanel);
    for (const bx of [-2.4, 2.4]) {
      const bw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.14), shopGlassMat);
      bw.position.set(bx, 2.05, -2.65);
      group.add(bw);
    }

    // 3. Asymmetric architectural pitched standing-seam slate lodge roof + exposed timber gable & dormer
    const roofGroup = new THREE.Group();
    roofGroup.position.set(0, 3.24, -0.40);

    // Gable front & back wood triangles
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-4.35, 0);
    gableShape.lineTo(0, 1.72);
    gableShape.lineTo(4.35, 0);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 4.5, bevelEnabled: false });
    gableGeo.translate(0, 0, -2.25);
    const gableMesh = new THREE.Mesh(gableGeo, cedarWallMat);
    gableMesh.castShadow = true;
    roofGroup.add(gableMesh);

    // Standing-seam dark slate roof planes
    const rLen = 5.15;
    const slopeGeo = new THREE.BoxGeometry(rLen, 0.18, 5.25);
    const slopeL = new THREE.Mesh(slopeGeo, slateRoofMat);
    slopeL.position.set(-2.32, 0.96, 0);
    slopeL.rotation.z = 0.37;
    slopeL.castShadow = true;
    const slopeR = new THREE.Mesh(slopeGeo, slateRoofMat);
    slopeR.position.set(2.32, 0.96, 0);
    slopeR.rotation.z = -0.37;
    slopeR.castShadow = true;
    roofGroup.add(slopeL, slopeR);

    // Raised bronze standing-seam ribs along both slopes
    for (const rz of [-2.1, -1.05, 0, 1.05, 2.1]) {
      const ribL = new THREE.Mesh(new THREE.BoxGeometry(rLen - 0.1, 0.08, 0.07), copperTrimMat);
      ribL.position.set(-2.32, 1.06, rz);
      ribL.rotation.z = 0.37;
      const ribR = new THREE.Mesh(new THREE.BoxGeometry(rLen - 0.1, 0.08, 0.07), copperTrimMat);
      ribR.position.set(2.32, 1.06, rz);
      ribR.rotation.z = -0.37;
      roofGroup.add(ribL, ribR);
    }

    // Copper ridge cap beam + front bargeboards
    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.45, 10), copperTrimMat);
    ridgeCap.rotation.x = Math.PI / 2;
    ridgeCap.position.set(0, 1.88, 0);
    roofGroup.add(ridgeCap);

    // Stone rustic chimney on back-right slope
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.55, 0.75), stoneBaseMat);
    chimney.position.set(2.4, 1.85, -1.25);
    chimney.castShadow = true;
    const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.95), wroughtIronMat);
    chimneyCap.position.set(2.4, 2.66, -1.25);
    roofGroup.add(chimney, chimneyCap);

    // Animated roof weather-vane / brass compass finial on center peak
    const vaneMast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.95, 8), wroughtIronMat);
    vaneMast.position.set(0, 2.32, 1.85);
    const vaneGroup = new THREE.Group();
    vaneGroup.position.set(0, 2.75, 1.85);
    const vaneRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), copperTrimMat);
    vaneRod.rotation.z = Math.PI / 2;
    const vaneTail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.03), copperTrimMat);
    vaneTail.position.set(-0.5, 0, 0);
    const vaneTip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 4), copperTrimMat);
    vaneTip.rotation.z = -Math.PI / 2;
    vaneTip.position.set(0.62, 0, 0);
    vaneGroup.add(vaneRod, vaneTail, vaneTip);
    roofGroup.add(vaneMast, vaneGroup);

    group.add(roofGroup);

    // 4. Timber veranda posts supporting twin striped market canopies (Left=Pesca, Right=Caza)
    for (const postX of [-4.25, -1.32, 1.32, 4.25]) {
      const stoneFooting = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.38), stoneBaseMat);
      stoneFooting.position.set(postX, 0.56, 3.35);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.48, 0.22), darkBeamMat);
      post.position.set(postX, 1.98, 3.35);
      post.castShadow = true;
      // Diagonal knee brace
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.11), darkBeamMat);
      brace.position.set(postX, 2.78, 3.12);
      brace.rotation.x = 0.65;
      group.add(stoneFooting, post, brace);
    }

    // Main horizontal veranda beam across front
    const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.22, 0.24), darkBeamMat);
    frontBeam.position.set(0, 3.18, 3.35);
    frontBeam.castShadow = true;
    group.add(frontBeam);

    // Left bay striped awning — PESCA (marine teal / cream)
    const fishAwningMat = new THREE.MeshStandardMaterial({
      map: fishAwningTex,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const fishAwning = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.08, 2.15), fishAwningMat);
    fishAwning.position.set(-2.78, 2.94, 2.75);
    fishAwning.rotation.x = 0.32;
    fishAwning.castShadow = true;
    group.add(fishAwning);

    // Right bay striped awning — CAZA (deep hunter green / cream)
    const huntAwningMat = new THREE.MeshStandardMaterial({
      map: huntAwningTex,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const huntAwning = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.08, 2.15), huntAwningMat);
    huntAwning.position.set(2.78, 2.94, 2.75);
    huntAwning.rotation.x = 0.32;
    huntAwning.castShadow = true;
    group.add(huntAwning);

    // Center mini gabled canopy over the glass double entrance
    const entryHoodL = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.09, 1.9), slateRoofMat);
    entryHoodL.position.set(-0.68, 3.45, 2.75);
    entryHoodL.rotation.z = 0.30;
    const entryHoodR = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.09, 1.9), slateRoofMat);
    entryHoodR.position.set(0.68, 3.45, 2.75);
    entryHoodR.rotation.z = -0.30;
    const entryHoodBeam = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.14, 0.18), copperTrimMat);
    entryHoodBeam.position.set(0, 3.16, 3.55);
    group.add(entryHoodL, entryHoodR, entryHoodBeam);

    // 5. Crisp Hero Signboard ("LA CORACHA · PESCA · CAZA · TIENDA") + Carved Bay Banners
    const signFrame = new THREE.Mesh(new THREE.BoxGeometry(4.55, 1.32, 0.18), darkBeamMat);
    signFrame.position.set(0, 4.18, 2.02);
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(4.32, 1.18),
      new THREE.MeshBasicMaterial({ map: makeFishMarketSignTexture() }),
    );
    signMesh.position.set(0, 4.18, 2.12);
    group.add(signFrame, signMesh);

    // Small decorative brass antler silhouette crest right above the main sign
    const crestMount = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.12, 8), darkBeamMat);
    crestMount.rotation.x = Math.PI / 2;
    crestMount.position.set(0, 5.02, 1.96);
    group.add(crestMount);
    for (const s of [-1, 1]) {
      const antlerMain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.62, 6), copperTrimMat);
      antlerMain.position.set(s * 0.24, 5.20, 2.04);
      antlerMain.rotation.z = s * -0.92;
      const tineA = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.28, 5), copperTrimMat);
      tineA.position.set(s * 0.22, 5.34, 2.05);
      tineA.rotation.z = s * -0.25;
      const tineB = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.24, 5), copperTrimMat);
      tineB.position.set(s * 0.42, 5.38, 2.05);
      tineB.rotation.z = s * -0.45;
      group.add(antlerMain, tineA, tineB);
    }

    // Bay mini-banners hanging directly beneath each awning front beam
    const pescaBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.52),
      new THREE.MeshBasicMaterial({
        map: makeCorachaBayBannerTex('PESCA', 'CAÑAS · LONJA', '#0c4a6e', '#67e8f9'),
        side: THREE.DoubleSide,
      }),
    );
    pescaBanner.position.set(-2.78, 2.86, 3.48);
    const cazaBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.52),
      new THREE.MeshBasicMaterial({
        map: makeCorachaBayBannerTex('CAZA', 'ARMERÍA · TROFEOS', '#143825', '#86efac'),
        side: THREE.DoubleSide,
      }),
    );
    cazaBanner.position.set(2.78, 2.86, 3.48);
    group.add(pescaBanner, cazaBanner);

    // 6. LEFT BAY PROPS (PESCA): Crushed-ice fish display counter, fishing rod rack, coiled rope & lifebuoy
    const iceCounter = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.88, 1.05), darkBeamMat);
    iceCounter.position.set(-2.78, 0.80, 2.72);
    iceCounter.castShadow = true;
    const iceTop = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.16, 0.86), iceMat);
    iceTop.position.set(-2.78, 1.30, 2.72);
    group.add(iceCounter, iceTop);
    // Three sculpted metallic silver fish resting on the ice bed
    for (const fx of [-3.35, -2.78, -2.22]) {
      const fishBody = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), silverFishMat);
      fishBody.scale.set(1.75, 0.52, 0.72);
      fishBody.position.set(fx, 1.43, 2.72 + (fx === -2.78 ? 0.1 : -0.06));
      fishBody.rotation.y = fx === -2.78 ? 0.25 : -0.18;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 4), silverFishMat);
      tail.rotation.z = Math.PI / 2;
      tail.position.set(0.24, 0, 0);
      fishBody.add(tail);
      group.add(fishBody);
    }
    // Vertical rack of 4 angled fishing rods beside the porch column
    const rodRack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.30), darkBeamMat);
    rodRack.position.set(-4.02, 0.48, 2.15);
    group.add(rodRack);
    for (let r = 0; r < 4; r++) {
      const rodPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.024, 2.4, 6), copperTrimMat);
      rodPole.position.set(-4.3 + r * 0.2, 1.65, 2.15);
      rodPole.rotation.z = -0.14 + r * 0.04;
      rodPole.rotation.x = 0.08;
      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), wroughtIronMat);
      reel.rotation.x = Math.PI / 2;
      reel.position.set(-4.3 + r * 0.2, 0.95, 2.21);
      group.add(rodPole, reel);
    }
    // Iconic red & white marine lifebuoy hung on outer left post
    const buoy = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.075, 10, 18),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.65 }),
    );
    buoy.position.set(-4.25, 1.95, 3.52);
    const buoyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.078, 8, 12, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
    );
    buoyRing.position.copy(buoy.position);
    group.add(buoy, buoyRing);
    // Coiled hemp rope next to ice counter
    for (let c = 0; c < 3; c++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.18 - c * 0.03, 0.045, 7, 14), ropeMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(-1.62, 0.42 + c * 0.055, 3.05);
      group.add(coil);
    }

    // 7. RIGHT BAY PROPS (CAZA): Oak supply counter, olive ammo crates, wooden barrel & satchel display
    const huntCounter = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.88, 1.05), darkBeamMat);
    huntCounter.position.set(2.78, 0.80, 2.72);
    huntCounter.castShadow = true;
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.08, 1.12), deckMat);
    counterTop.position.set(2.78, 1.26, 2.72);
    group.add(huntCounter, counterTop);
    // Olive green tactical ammo & supply crates on counter
    const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.46), crateGreenMat);
    crateA.position.set(2.25, 1.48, 2.68);
    crateA.rotation.y = 0.14;
    const crateALid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.50), copperTrimMat);
    crateALid.position.set(2.25, 1.66, 2.68);
    crateALid.rotation.y = 0.14;
    const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.30, 0.40), crateGreenMat);
    crateB.position.set(3.25, 1.45, 2.74);
    crateB.rotation.y = -0.22;
    const scopeCase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.28), wroughtIronMat);
    scopeCase.position.set(2.78, 1.38, 2.78);
    group.add(crateA, crateALid, crateB, scopeCase);
    // Rustic wooden barrel beside right porch post
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.82, 12), cedarWallMat);
    barrel.position.set(4.15, 0.78, 2.22);
    barrel.castShadow = true;
    for (const hy of [0.58, 0.98]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.025, 6, 14), wroughtIronMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(4.15, hy, 2.22);
      group.add(hoop);
    }
    group.add(barrel);

    // 8. Hanging warm brass porch lanterns (gently swaying in the Sierra breeze!)
    const lanternPivots: THREE.Group[] = [];
    for (const lx of [-1.32, 1.32]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 3.08, 3.55);
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 5), wroughtIronMat);
      chain.position.y = -0.18;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 6), wroughtIronMat);
      cap.position.y = -0.38;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), warmBulbMat);
      bulb.position.y = -0.49;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.06, 6), wroughtIronMat);
      base.position.y = -0.58;
      pivot.add(chain, cap, bulb, base);
      group.add(pivot);
      lanternPivots.push(pivot);
    }

    // Subtle living motion: wind vane rotates + lanterns sway gently + ice display shimmers
    animate = (elapsed: number) => {
      vaneGroup.rotation.y = Math.sin(elapsed * 0.42) * 0.65 + elapsed * 0.12;
      lanternPivots[0].rotation.z = Math.sin(elapsed * 1.4) * 0.055;
      lanternPivots[1].rotation.z = Math.sin(elapsed * 1.4 + 0.9) * 0.055;
      iceMat.emissiveIntensity = 0.24 + Math.sin(elapsed * 2.1) * 0.08;
    };
  } else if (isDealership) {
    // =========================================================================
    // CONCESIONARIO DE ALCALÁ — Modern Glass Showroom + Display Fleet Inside
    // =========================================================================
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.32,
      metalness: 0.72,
    });
    const chromeTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.85,
    });
    const interiorFloorMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.28,
      metalness: 0.15,
    });
    const cyanLedMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const glassWallMat = new THREE.MeshPhysicalMaterial({
      color: 0xbfe9ff,
      transparent: true,
      opacity: 0.26,
      roughness: 0.05,
      metalness: 0.08,
      clearcoat: 1.0,
      reflectivity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Showroom tiled interior floor plinth
    const interiorFloor = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 5.6), interiorFloorMat);
    interiorFloor.position.set(0, 0.33, 0.15);
    interiorFloor.receiveShadow = true;
    group.add(interiorFloor);

    // Back architectural accent wall (leaving front & sides open/glass so every car gleams)
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 3.05, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.35 }),
    );
    backWall.position.set(0, 1.9, -2.55);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    group.add(backWall);

    // Illuminated showroom logo accent strip on back wall
    const backLedStrip = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.14, 0.08), cyanLedMat);
    backLedStrip.position.set(0, 2.7, -2.38);
    group.add(backLedStrip);

    // Sleek overhanging cantilever showroom roof + glowing ceiling cove bars
    const roof = new THREE.Mesh(new THREE.BoxGeometry(10.3, 0.42, 6.4), steelMat);
    roof.position.set(0, 3.62, 0.22);
    roof.castShadow = true;
    group.add(roof);

    const roofCyanTrim = new THREE.Mesh(new THREE.BoxGeometry(10.42, 0.1, 6.52), cyanLedMat);
    roofCyanTrim.position.set(0, 3.44, 0.22);
    group.add(roofCyanTrim);

    for (const lx of [-2.8, 0, 2.8]) {
      const coveLight = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.06, 3.8),
        new THREE.MeshBasicMaterial({ color: 0xf0f9ff }),
      );
      coveLight.position.set(lx, 3.38, 0.15);
      group.add(coveLight);
    }

    // Structural perimeter columns + aluminum window mullions
    for (const cx of [-4.75, -1.6, 1.6, 4.75]) {
      const frontCol = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.05, 0.18), steelMat);
      frontCol.position.set(cx, 1.9, 2.95);
      frontCol.castShadow = true;
      group.add(frontCol);
    }
    for (const cz of [-1.2, 0.9]) {
      for (const cx of [-4.75, 4.75]) {
        const sideCol = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.05, 0.16), steelMat);
        sideCol.position.set(cx, 1.9, cz);
        group.add(sideCol);
      }
    }

    // Transparent front & side glass panels so cars inside are clearly showcased!
    const frontGlassLeft = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.92), glassWallMat);
    frontGlassLeft.position.set(-3.18, 1.9, 2.95);
    const frontGlassRight = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.92), glassWallMat);
    frontGlassRight.position.set(3.18, 1.9, 2.95);
    // Sliding showroom center glass doorway (open/recessed gloss panes)
    const centerArch = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 0.2), chromeTrimMat);
    centerArch.position.set(0, 2.95, 2.95);
    const leftSideGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.35, 2.92), glassWallMat);
    leftSideGlass.rotation.y = Math.PI / 2;
    leftSideGlass.position.set(-4.75, 1.9, 0.25);
    const rightSideGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.35, 2.92), glassWallMat);
    rightSideGlass.rotation.y = Math.PI / 2;
    rightSideGlass.position.set(4.75, 1.9, 0.25);
    group.add(frontGlassLeft, frontGlassRight, centerArch, leftSideGlass, rightSideGlass);

    // Rooftop illuminated CONCESIONARIO marquee sign
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.25, 0.35), steelMat);
    signBox.position.set(0, 4.45, 2.65);
    signBox.castShadow = true;
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(6.15, 1.1),
      new THREE.MeshBasicMaterial({ map: makeDealershipSignTexture() }),
    );
    signFace.position.set(0, 4.45, 2.84);
    const signBack = signFace.clone();
    signBack.rotation.y = Math.PI;
    signBack.position.z = 2.46;
    group.add(signBox, signFace, signBack);

    // Display turntable + 6 showroom cars arranged inside & visible through glass!
    const turntable = new THREE.Group();
    turntable.position.set(-2.9, 0.4, 0.9);
    const plinthDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.48, 0.12, 24),
      chromeTrimMat,
    );
    const plinthGlow = new THREE.Mesh(
      new THREE.RingGeometry(1.35, 1.48, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
    );
    plinthGlow.rotation.x = -Math.PI / 2;
    plinthGlow.position.y = 0.07;
    const heroLambo = createPremiumCar3D('#84CC16', {
      modelSlug: 'lamborghini-huracan',
      style: 'supercar',
      wheelStyle: 'carbon-aero',
      rimColor: '#EAB308',
      spoilerLevel: 3,
      neonColor: '#84CC16',
      tintLevel: 2,
      exhaustLevel: 3,
    });
    heroLambo.scale.setScalar(0.84);
    heroLambo.position.y = 0.06;
    turntable.add(plinthDisc, plinthGlow, heroLambo);
    group.add(turntable);

    const interiorFleet: {
      x: number;
      z: number;
      rotY: number;
      color: string;
      spec: PremiumCar3DAppearance;
    }[] = [
      {
        x: 0.1,
        z: 1.05,
        rotY: -0.35,
        color: '#E11D48',
        spec: { modelSlug: 'porsche-911', style: 'coupe', wheelStyle: 'sport5', rimColor: '#FFFFFF', spoilerLevel: 2, tintLevel: 1 },
      },
      {
        x: 3.1,
        z: 0.95,
        rotY: -0.65,
        color: '#0EA5E9',
        spec: { modelSlug: 'bmw-m3', style: 'sedan', wheelStyle: 'turbine', rimColor: '#D6D3D1', spoilerLevel: 1, tintLevel: 1 },
      },
      {
        x: -2.85,
        z: -1.35,
        rotY: 0.35,
        color: '#F59E0B',
        spec: { modelSlug: 'seat-leon-fr', style: 'hatch', wheelStyle: 'gold-mesh', rimColor: '#27272A', spoilerLevel: 2, tintLevel: 1 },
      },
      {
        x: 0.1,
        z: -1.35,
        rotY: 0.15,
        color: '#F8FAFC',
        spec: { modelSlug: 'vw-golf-gti', style: 'coupe', wheelStyle: 'sport5', rimColor: '#EF4444', spoilerLevel: 1, tintLevel: 2 },
      },
      {
        x: 3.1,
        z: -1.35,
        rotY: -0.35,
        color: '#2563EB',
        spec: { modelSlug: 'citroen-saxo', style: 'compact', wheelStyle: 'steel', rimColor: '#D6D3D1', spoilerLevel: 0, tintLevel: 0 },
      },
    ];
    for (const d of interiorFleet) {
      const m = createPremiumCar3D(d.color, d.spec);
      m.scale.setScalar(0.78);
      m.position.set(d.x, 0.4, d.z);
      m.rotation.y = d.rotY;
      group.add(m);
    }

    // Glowing showroom welcome strip in front of the entrance
    const floorBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 0.95),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    floorBeam.rotation.x = -Math.PI / 2;
    floorBeam.position.set(0, 0.28, 3.45);
    group.add(floorBeam);

    animate = (elapsed: number) => {
      turntable.rotation.y = elapsed * 0.55;
      (floorBeam.material as THREE.MeshBasicMaterial).opacity =
        0.22 + Math.sin(elapsed * 2.5) * 0.12;
    };
  } else if (isHighway) {
    // =========================================================================
    // AUTOVÍA DE ALCALÁ (A-375) — 3-Lane Westbound Highway Start & Toll Gantry
    // =========================================================================
    const embankmentMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92 });
    const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x1e2229, roughness: 0.86, metalness: 0.05 });
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const amberPaintMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.28 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 });

    // Raised earth & gravel bed extending cleanly from the east apron to the tunnel ramp (x = -8.24 -> px = 15)
    const roadBed = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.22, 7.6), embankmentMat);
    roadBed.position.set(-2.24, 0.09, 0);
    roadBed.receiveShadow = true;
    group.add(roadBed);

    // 3-lane main asphalt surface (width 6.7m -> lanes at z = -2.0, 0, +2.0), terminates flush at tunnel start
    const asphalt = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.08, 6.7), asphaltMat);
    asphalt.position.set(-2.29, 0.21, 0);
    asphalt.receiveShadow = true;
    group.add(asphalt);

    // East approach apron connecting smoothly with the green meadow
    const entryApron = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 6.2), shoulderMat);
    entryApron.position.set(3.9, 0.17, 0);
    entryApron.receiveShadow = true;
    group.add(entryApron);

    // Solid white edge lines along both shoulders
    for (const sz of [-3.05, 3.05]) {
      const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.02, 0.12), whiteLineMat);
      edgeLine.position.set(-2.34, 0.255, sz);
      group.add(edgeLine);
    }

    // Dashed lane dividers separating the 3 lanes (z = -1.02 & +1.02)
    for (const dz of [-1.02, 1.02]) {
      for (let xPos = 2.4; xPos >= -7.4; xPos -= 1.65) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.02, 0.11), whiteLineMat);
        dash.position.set(xPos, 0.255, dz);
        group.add(dash);
      }
    }

    // Painted westbound chevron entry markers on each lane
    for (const lz of [-2.02, 0, 2.02]) {
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.16), amberPaintMat);
      stem.position.set(1.8, 0.258, lz);
      const wing1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.14), amberPaintMat);
      wing1.position.set(1.38, 0.258, lz - 0.18);
      wing1.rotation.y = Math.PI / 4;
      const wing2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.14), amberPaintMat);
      wing2.position.set(1.38, 0.258, lz + 0.18);
      wing2.rotation.y = -Math.PI / 4;
      group.add(stem, wing1, wing2);
    }

    // Glowing green sensor strip right under the toll gantry
    const entryPadMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const entryPad = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 6.0), entryPadMat);
    entryPad.rotation.x = -Math.PI / 2;
    entryPad.position.set(0.4, 0.265, 0);
    group.add(entryPad);

    // Metallic Armco crash guardrails along North & South shoulders joining into the tunnel walls
    for (const gz of [-3.48, 3.48]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.24, 0.12), steelMat);
      rail.position.set(-2.44, 0.66, gz);
      rail.castShadow = true;
      group.add(rail);
      for (let px = 3.2; px >= -7.8; px -= 1.8) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.14), darkSteelMat);
        post.position.set(px, 0.44, gz);
        group.add(post);
      }
    }

    // Overhead Highway Gantry Portal at x = 0.4
    for (const pz of [-3.65, 3.65]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.15, 10), steelMat);
      col.position.set(0.4, 2.1, pz);
      col.castShadow = true;
      const baseFoot = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.35, 0.65), darkSteelMat);
      baseFoot.position.set(0.4, 0.28, pz);
      group.add(col, baseFoot);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 7.8), steelMat);
    crossBeam.position.set(0.4, 4.05, 0);
    crossBeam.castShadow = true;
    const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 7.6), darkSteelMat);
    lowerBeam.position.set(0.4, 3.68, 0);
    group.add(crossBeam, lowerBeam);

    // Big Blue Spanish Autovía Sign Board mounted onto the gantry facing East (+X)
    const signBacking = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.55, 5.2), darkSteelMat);
    signBacking.position.set(0.68, 4.1, 0);
    const gantryTex = makeHighwayGantryTexture();
    const signFront = new THREE.Mesh(
      new THREE.PlaneGeometry(5.05, 1.45),
      new THREE.MeshBasicMaterial({ map: gantryTex }),
    );
    signFront.position.set(0.79, 4.1, 0);
    signFront.rotation.y = Math.PI / 2;
    const signBack = signFront.clone();
    signBack.position.set(0.57, 4.1, 0);
    signBack.rotation.y = -Math.PI / 2;
    group.add(signBacking, signFront, signBack);

    // Twin overhead green/amber beacon pods
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 2.0,
    });
    const beaconMatAmber = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
    });
    for (const bz of [-2.9, 2.9]) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), beaconMat);
      pod.position.set(0.72, 4.88, bz);
      const pod2 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), beaconMatAmber);
      pod2.position.set(0.72, 3.22, bz);
      group.add(pod, pod2);
    }

    // Highway streetlights along the approach deck
    for (const lx of [-2.6, -6.4]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8), darkSteelMat);
      pole.position.set(lx, 1.85, -3.55);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 1.1), darkSteelMat);
      arm.position.set(lx, 3.5, -3.05);
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.08, 0.22),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
      );
      lamp.position.set(lx, 3.44, -2.58);
      group.add(pole, arm, lamp);
    }

    animate = (elapsed: number) => {
      entryPadMat.opacity = 0.28 + Math.sin(elapsed * 3.4) * 0.18;
      beaconMat.emissiveIntensity = 1.4 + Math.sin(elapsed * 4.5) * 0.8;
      beaconMatAmber.emissiveIntensity = 1.2 + Math.cos(elapsed * 4.5) * 0.8;
    };
  } else if (isSupermarket) {
    // =========================================================================
    // SUPERMERCADO MERCADONA — Nuevo Modelo de Tienda Eficiente Hiperrealista
    // =========================================================================
    const mercadona = createHyperRealMercadonaGroup(textures.townStone.anisotropy || 8);
    group.add(mercadona);
  } else if (isBoutique) {
    // =========================================================================
    // BOUTIQUE CRISTAL · MODA ALCALÁ — Pabellón acristalado lleno de ropa
    // =========================================================================
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf8f5ef, roughness: 0.35, metalness: 0.05 });
    const darkMarbleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.18 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a853, roughness: 0.24, metalness: 0.86 });
    const steelRackMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.88 });
    const obsidianFrameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.32, metalness: 0.72 });
    const mannequinBodyMat = new THREE.MeshStandardMaterial({ color: 0xf3eee6, roughness: 0.48, metalness: 0.04 });
    const warmCeilingGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff8e7 });
    const crystalGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.04,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      opacity: 0.22,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Bright interior terrazzo showroom floor
    const interiorFloor = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.1, 6.2), marbleMat);
    interiorFloor.position.set(0, 0.3, -1.15);
    interiorFloor.receiveShadow = true;
    group.add(interiorFloor);

    // Subtle stone entrance terrace step in front (+Z)
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.1, 2.2), marbleMat);
    terrace.position.set(0, 0.28, 3.1);
    terrace.receiveShadow = true;
    group.add(terrace);

    // Interior showroom ceiling LED light strips (visible inside)
    for (const lz of [-2.8, -1.2, 0.4]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.06, 0.16), warmCeilingGlowMat);
      strip.position.set(0, 3.68, lz);
      group.add(strip);
    }

    // 6 Dressed Window Mannequins behind front & side glass walls
    const mannequinSpecs: { x: number; z: number; yaw: number; coatHex: number; pantsHex: number; hatHex?: number }[] = [
      { x: -3.55, z: 1.15, yaw: 0.25, coatHex: 0xe11d48, pantsHex: 0x111827, hatHex: 0xeadbc8 },
      { x: -2.45, z: 1.15, yaw: 0.1, coatHex: 0x1d4ed8, pantsHex: 0xc2a878 },
      { x: 2.45, z: 1.15, yaw: -0.1, coatHex: 0xd6c3a5, pantsHex: 0x1e293b, hatHex: 0x312e81 },
      { x: 3.55, z: 1.15, yaw: -0.25, coatHex: 0x10b981, pantsHex: 0x18181b, hatHex: 0xf59e0b },
      { x: -3.95, z: -0.5, yaw: Math.PI / 2, coatHex: 0xca8a04, pantsHex: 0x1e3a5f },
      { x: 3.95, z: -0.5, yaw: -Math.PI / 2, coatHex: 0x7c3aed, pantsHex: 0x475569, hatHex: 0x18181b },
    ];
    for (const m of mannequinSpecs) {
      const mGroup = new THREE.Group();
      mGroup.position.set(m.x, 0.35, m.z);
      mGroup.rotation.y = m.yaw;

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.18, 18), darkMarbleMat);
      plinth.position.y = 0.09;
      mGroup.add(plinth);
      const brassRim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.02, 8, 20), brassMat);
      brassRim.rotation.x = Math.PI / 2;
      brassRim.position.y = 0.18;
      mGroup.add(brassRim);

      const legsMat = new THREE.MeshStandardMaterial({ color: m.pantsHex, roughness: 0.68 });
      const lLegM = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.56, 6, 10), legsMat);
      lLegM.position.set(-0.11, 0.56, 0);
      const rLegM = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.56, 6, 10), legsMat);
      rLegM.position.set(0.11, 0.56, 0);
      mGroup.add(lLegM, rLegM);

      const coatMat = new THREE.MeshStandardMaterial({ color: m.coatHex, roughness: 0.55 });
      const torsoM = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.68, 14), coatMat);
      torsoM.position.y = 1.24;
      const shoulderL = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.44, 6, 8), coatMat);
      shoulderL.position.set(-0.24, 1.2, 0);
      shoulderL.rotation.z = 0.12;
      const shoulderR = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.44, 6, 8), coatMat);
      shoulderR.position.set(0.24, 1.2, 0);
      shoulderR.rotation.z = -0.12;
      const headM = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), mannequinBodyMat);
      headM.position.y = 1.74;
      mGroup.add(torsoM, shoulderL, shoulderR, headM);

      if (m.hatHex) {
        const hatMatM = new THREE.MeshStandardMaterial({ color: m.hatHex, roughness: 0.5 });
        const brimM = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.03, 14), hatMatM);
        brimM.position.y = 1.84;
        const crownM = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.13, 14), hatMatM);
        crownM.position.y = 1.91;
        mGroup.add(brimM, crownM);
      }
      group.add(mGroup);
    }

    // 5 Double Clothing Racks stuffed with vivid colorful garments
    const garmentPalette = [
      0xf8fafc, 0x18181b, 0x1d4ed8, 0x881337, 0xc2410c, 0x14532d,
      0xe11d48, 0xca8a04, 0x7c3aed, 0x0891b2, 0xd6c3a5, 0x10b981,
    ];
    const rackPositions: [number, number][] = [
      [-3.1, -1.4],
      [-1.1, -1.4],
      [1.1, -1.4],
      [3.1, -1.4],
      [-2.2, -3.15],
      [2.2, -3.15],
    ];
    rackPositions.forEach(([rx, rz], rIdx) => {
      const rGroup = new THREE.Group();
      rGroup.position.set(rx, 0.35, rz);

      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.45, 8), steelRackMat);
      postL.position.set(-0.74, 0.72, 0);
      const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.45, 8), steelRackMat);
      postR.position.set(0.74, 0.72, 0);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.56, 8), brassMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 1.42, 0);
      const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.05, 0.42), darkMarbleMat);
      basePlate.position.set(0, 0.025, 0);
      rGroup.add(postL, postR, bar, basePlate);

      for (let g = 0; g < 6; g++) {
        const col = garmentPalette[(rIdx * 5 + g * 2) % garmentPalette.length];
        const gx = -0.6 + g * 0.24;
        const clothMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.62 });
        const garment = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72 + (g % 2) * 0.14, 0.46), clothMat);
        garment.position.set(gx, 1.0, 0);
        rGroup.add(garment);
        const hanger = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 6, 10, Math.PI), brassMat);
        hanger.position.set(gx, 1.4, 0);
        rGroup.add(hanger);
      }
      group.add(rGroup);
    });

    // Back Accessory & Folded Clothes Wall Cabinet + Central Hat/Glasses Island
    const backDisplay = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.55), marbleMat);
    backDisplay.position.set(0, 1.45, -3.7);
    group.add(backDisplay);
    for (let row = 0; row < 3; row++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.05, 0.62), brassMat);
      shelf.position.set(0, 0.95 + row * 0.62, -3.65);
      group.add(shelf);
      for (let col = 0; col < 5; col++) {
        const stackCol = garmentPalette[(row * 4 + col) % garmentPalette.length];
        const stack = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.22, 0.38),
          new THREE.MeshStandardMaterial({ color: stackCol, roughness: 0.6 }),
        );
        stack.position.set(-1.12 + col * 0.56, 1.09 + row * 0.62, -3.62);
        group.add(stack);
      }
    }

    // Center island display table with hats, sunglasses cases & luxury bag
    const island = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.78, 0.95), marbleMat);
    island.position.set(0, 0.74, 0.15);
    group.add(island);
    const islandGlassCase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.52), crystalGlassMat);
    islandGlassCase.position.set(-0.38, 1.25, 0.15);
    islandGlassCase.renderOrder = 4;
    group.add(islandGlassCase);
    const miniHatMat = new THREE.MeshStandardMaterial({ color: 0xeadbc8, roughness: 0.5 });
    const miniHat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.09, 12), miniHatMat);
    miniHat.position.set(0.32, 1.18, 0.15);
    const miniCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.75, roughness: 0.25 }));
    miniCrown.position.set(0.62, 1.18, 0.12);
    group.add(miniHat, miniCrown);

    // Structural Sleek Columns & Beams framing All-Glass Curtain Walls
    const colPositions: [number, number][] = [
      [-4.75, 1.92],
      [-1.7, 1.92],
      [1.7, 1.92],
      [4.75, 1.92],
      [-4.75, -1.15],
      [4.75, -1.15],
      [-4.75, -4.18],
      [-1.7, -4.18],
      [1.7, -4.18],
      [4.75, -4.18],
    ];
    for (const [cx, cz] of colPositions) {
      const colMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.65, 0.14), obsidianFrameMat);
      colMesh.position.set(cx, 2.12, cz);
      colMesh.castShadow = true;
      group.add(colMesh);
    }

    // Perimeter low marble sill + brass top fascia cornice
    const topRingF = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.52, 0.24), obsidianFrameMat);
    topRingF.position.set(0, 3.85, 1.92);
    const topRingB = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.52, 0.24), obsidianFrameMat);
    topRingB.position.set(0, 3.85, -4.18);
    const topRingL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 6.26), obsidianFrameMat);
    topRingL.position.set(-4.75, 3.85, -1.13);
    const topRingR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 6.26), obsidianFrameMat);
    topRingR.position.set(4.75, 3.85, -1.13);
    const brassTrimF = new THREE.Mesh(new THREE.BoxGeometry(9.86, 0.08, 0.28), brassMat);
    brassTrimF.position.set(0, 3.58, 1.92);
    group.add(topRingF, topRingB, topRingL, topRingR, brassTrimF);

    // Crystal Panoramic Curtain Glass Panes (Front Left, Front Right, Sliding Door, Left, Right, Back, Skylight Roof)
    const frontGlassLeft = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.25), crystalGlassMat);
    frontGlassLeft.position.set(-3.22, 1.95, 1.92);
    frontGlassLeft.renderOrder = 3;
    const frontGlassRight = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.25), crystalGlassMat);
    frontGlassRight.position.set(3.22, 1.95, 1.92);
    frontGlassRight.renderOrder = 3;
    // Double glass sliding entrance doors with brass handles
    const doorGlassL = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 2.75), crystalGlassMat);
    doorGlassL.position.set(-0.82, 1.7, 1.88);
    doorGlassL.renderOrder = 3;
    const doorGlassR = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 2.75), crystalGlassMat);
    doorGlassR.position.set(0.82, 1.7, 1.88);
    doorGlassR.renderOrder = 3;
    const handleL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 8), brassMat);
    handleL.position.set(-0.14, 1.45, 1.94);
    const handleR = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 8), brassMat);
    handleR.position.set(0.14, 1.45, 1.94);

    const sideGlassL = new THREE.Mesh(new THREE.PlaneGeometry(6.05, 3.25), crystalGlassMat);
    sideGlassL.rotation.y = Math.PI / 2;
    sideGlassL.position.set(-4.75, 1.95, -1.13);
    sideGlassL.renderOrder = 3;
    const sideGlassR = new THREE.Mesh(new THREE.PlaneGeometry(6.05, 3.25), crystalGlassMat);
    sideGlassR.rotation.y = Math.PI / 2;
    sideGlassR.position.set(4.75, 1.95, -1.13);
    sideGlassR.renderOrder = 3;
    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 3.25), crystalGlassMat);
    backGlass.position.set(0, 1.95, -4.18);
    backGlass.renderOrder = 3;
    const skylightGlass = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 6.0), crystalGlassMat);
    skylightGlass.rotation.x = -Math.PI / 2;
    skylightGlass.position.set(0, 3.92, -1.13);
    skylightGlass.renderOrder = 3;
    // Roof mullions
    for (const mx of [-2.4, 0, 2.4]) {
      const roofBeam = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 6.08), obsidianFrameMat);
      roofBeam.position.set(mx, 3.94, -1.13);
      group.add(roofBeam);
    }

    group.add(
      frontGlassLeft,
      frontGlassRight,
      doorGlassL,
      doorGlassR,
      handleL,
      handleR,
      sideGlassL,
      sideGlassR,
      backGlass,
      skylightGlass,
    );

    // Illuminated Luxury Boutique Signboard above glass facade
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 96;
    const sctx = signCanvas.getContext('2d')!;
    sctx.fillStyle = '#18181B';
    sctx.fillRect(0, 0, 512, 96);
    sctx.strokeStyle = '#D4A853';
    sctx.lineWidth = 4;
    sctx.strokeRect(4, 4, 504, 88);
    sctx.fillStyle = '#F8FAFC';
    sctx.font = '800 38px Georgia, serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('BOUTIQUE CRISTAL', 256, 38);
    sctx.fillStyle = '#D4A853';
    sctx.font = '600 18px system-ui, sans-serif';
    sctx.fillText('MODA · ROPA · COSMÉTICOS', 256, 70);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 0.92),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    signMesh.position.set(0, 3.98, 2.06);
    group.add(signMesh);
  } else {
    const landmarkHouse = createHyperRealHouseGroup({
      w: 3.9,
      d: 3.2,
      wallH: 2.55,
      roofColor: isNaturalZone ? '#46613A' : '#B46233',
      wallColor: '#FAF5EC',
      stuccoMap: textures.stucco,
      stuccoBump: textures.stuccoBump,
      terracottaMap: textures.terracotta,
      terracottaBump: textures.terracottaBump,
      stoneMap: textures.townStone,
      maxAnisotropy: textures.townStone.anisotropy || 8,
    });
    landmarkHouse.position.y = 0.08;
    group.add(landmarkHouse);
  }
    // (moved above generic else branch)
    void 0;

  const label = createLabelSprite(lm.name, {
    bg: isBoutique ? 'rgba(24, 24, 27, 0.94)' : isSupermarket ? 'rgba(0, 117, 74, 0.95)' : isHighway ? 'rgba(11, 59, 140, 0.94)' : isDealership ? 'rgba(15, 23, 42, 0.94)' : isSalon ? 'rgba(131, 24, 67, 0.94)' : isChurch ? 'rgba(120, 53, 15, 0.92)' : isLaCoracha ? 'rgba(18, 49, 44, 0.95)' : 'rgba(36, 30, 26, 0.86)',
    border: isBoutique ? '#D4A853' : isSupermarket ? '#FB923C' : isHighway ? '#34D399' : isDealership ? '#38BDF8' : isSalon ? '#00E5FF' : isChurch ? '#FCD34D' : isLaCoracha ? '#D4A351' : 'rgba(255,255,255,0.4)',
    color: '#FFFFFF',
    scale: 0.025,
  });
  label.position.set(isHighway ? 0.5 : 0, isBoutique ? 5.8 : isSupermarket ? 6.0 : isHighway ? 5.95 : isDealership ? 6.45 : isSalon ? 7.85 : isChurch ? 9.15 : isLaCoracha ? 6.25 : 4.2, 0);
  group.add(label);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(isBoutique ? 11.2 : isSupermarket ? 14.2 : isHighway ? 11.5 : isDealership ? 11.2 : isSalon ? 8.8 : isChurch ? 7.2 : isLaCoracha ? 9.4 : 6.4, isBoutique ? 5.2 : isSupermarket ? 5.2 : isHighway ? 5.4 : isDealership ? 5.8 : isChurch ? 8.8 : isLaCoracha ? 6.0 : 7.0, isBoutique ? 9.8 : isSupermarket ? 10.2 : isHighway ? 7.2 : isDealership ? 7.6 : isSalon ? 6.6 : isChurch ? 6.2 : isLaCoracha ? 6.8 : 5.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(isHighway ? -1.8 : 0, isBoutique ? 2.4 : isSupermarket ? 2.4 : isHighway ? 2.6 : isDealership ? 2.7 : isChurch ? 4.2 : isLaCoracha ? 2.9 : 3.2, isLaCoracha ? 0.35 : 0);
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'landmark', landmark: lm };
  group.add(hitProxy);

  return { group, hitProxy, spinner, animate };
}

export function createPlatformerPortalGroup(textures: ProceduralTextures): {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  coin: THREE.Mesh;
  glowRing: THREE.Mesh;
  animate: (elapsed: number) => void;
} {
  const label = createLabelSprite(PLATFORMER_PORTAL.name, {
    bg: 'rgba(18, 38, 34, 0.94)',
    border: '#D6B656',
    color: '#FFFFFF',
    subText: PLATFORMER_PORTAL.subtitle,
    subColor: '#A7F3D0',
    scale: 0.028,
  });
  const portal = createHyperRealPortalGroup(textures.townStone.anisotropy || 8, label);
  const gy = getTerrainHeight(PLATFORMER_PORTAL.x, PLATFORMER_PORTAL.y);
  portal.group.position.set(to3DX(PLATFORMER_PORTAL.x), gy, to3DZ(PLATFORMER_PORTAL.y));
  return portal;
}

export function createChest3D(opts: {
  isClan: boolean;
  isHourly?: boolean;
  label: string;
  userData: Record<string, unknown>;
}): { group: THREE.Group; bodyGroup: THREE.Group; halo: THREE.Mesh; hitProxy: THREE.Mesh } {
  const labelSprite = createLabelSprite(opts.label, {
    bg: opts.isClan
      ? 'rgba(59, 7, 100, 0.92)'
      : opts.isHourly
        ? 'rgba(13, 62, 66, 0.92)'
        : 'rgba(42, 26, 14, 0.90)',
    border: opts.isClan ? '#FACC15' : opts.isHourly ? '#5EEAD4' : '#F59E0B',
    color: opts.isClan ? '#FEF08A' : opts.isHourly ? '#CCFBF1' : '#FDE68A',
    scale: 0.024,
  });
  return createHyperRealChest3D({
    isClan: opts.isClan,
    isHourly: opts.isHourly,
    labelSprite,
    maxAnisotropy: 8,
    userData: opts.userData,
  });
}

export interface Car3DAppearance {
  style?: CarBodyStyle;
  wheelStyle?: CarWheelStyle;
  rimColor?: string;
  spoilerLevel?: number;
  neonColor?: string | null;
  tintLevel?: number;
  exhaustLevel?: number;
  suspensionLevel?: number;
}

function markCarShared<T extends THREE.BufferGeometry | THREE.Material>(obj: T): T {
  obj.userData.shared = true;
  return obj;
}

const _carGeoCache = new Map<string, THREE.BufferGeometry>();
const _carMatCache = new Map<string, THREE.Material>();

function getCachedCarGeo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = _carGeoCache.get(key);
  if (!g) {
    g = markCarShared(build());
    _carGeoCache.set(key, g);
  }
  return g;
}

function getCachedCarMat<T extends THREE.Material>(key: string, build: () => T): T {
  let m = _carMatCache.get(key) as T | undefined;
  if (!m) {
    m = markCarShared(build());
    _carMatCache.set(key, m);
  }
  return m;
}

export function createCar3D(colorHex: string, appearance: Car3DAppearance = {}): THREE.Group {
  const car = new THREE.Group();
  const style = appearance.style ?? 'hatch';
  const wheelStyle = appearance.wheelStyle ?? 'steel';
  const rimColor = appearance.rimColor ?? '#D6D3D1';
  const spoilerLevel = appearance.spoilerLevel ?? 0;
  const neonColor = appearance.neonColor ?? null;
  const tintLevel = appearance.tintLevel ?? 0;
  const exhaustLevel = appearance.exhaustLevel ?? 1;
  const suspensionLevel = appearance.suspensionLevel ?? 1;

  const isSupercar = style === 'supercar';
  const isCoupe = style === 'coupe';
  const isSedan = style === 'sedan';
  const isCompact = style === 'compact';

  const bodyLen = isSedan ? 2.55 : isSupercar ? 2.6 : isCompact ? 2.15 : 2.35;
  const bodyWidth = isSupercar ? 1.28 : isCompact ? 1.12 : 1.18;
  const bodyHeight = isSupercar ? 0.36 : isCoupe ? 0.42 : 0.46;
  const dropOffset = suspensionLevel >= 3 ? -0.08 : suspensionLevel === 2 ? -0.04 : 0;

  const bodyMat = getCachedCarMat(`body:${colorHex}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.2,
      metalness: 0.68,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
  );

  const tintBucket = tintLevel >= 2 ? 2 : tintLevel === 1 ? 1 : 0;
  const windowColor = tintBucket === 2 ? 0x090b10 : tintBucket === 1 ? 0x162230 : 0x2b4f6e;
  const glassMat = getCachedCarMat(`glass:${tintBucket}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: windowColor,
      roughness: 0.05,
      metalness: tintBucket === 2 ? 0.32 : 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.96,
    }),
  );

  const mirrorMat =
    tintBucket === 2
      ? getCachedCarMat('mirror:2', () => new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.14, metalness: 0.72 }))
      : tintBucket === 1
        ? getCachedCarMat('mirror:1', () => new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.22, metalness: 0.48 }))
        : bodyMat;

  const tireMat = getCachedCarMat('tire', () => new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 }));
  const rimMat = getCachedCarMat(`rim:${rimColor}`, () => new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.86, roughness: 0.2 }));
  const carbonMat = getCachedCarMat('carbon', () => new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.45, metalness: 0.35 }));
  const lightCache = getSharedCarLightCache();

  const chassis = new THREE.Group();
  chassis.position.y = dropOffset;
  car.add(chassis);

  const lowerBodyGeo = getCachedCarGeo(`body:${style}`, () => new THREE.BoxGeometry(bodyLen, bodyHeight, bodyWidth));
  const lowerBody = new THREE.Mesh(lowerBodyGeo, bodyMat);
  lowerBody.position.y = 0.42;
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  chassis.add(lowerBody);

  // Sport aero nose splitter & side skirts on supercar/coupe
  if (isSupercar || isCoupe) {
    const splitterGeo = getCachedCarGeo(`splitter:${style}`, () => new THREE.BoxGeometry(bodyLen + 0.08, 0.06, bodyWidth + 0.04));
    const splitter = new THREE.Mesh(splitterGeo, carbonMat);
    splitter.position.y = 0.21;
    chassis.add(splitter);
  }

  // Distinct cabin profile per body style
  const cabinGeo = getCachedCarGeo(`cabin:${style}`, () => {
    const cabinShape = new THREE.Shape();
    if (isSupercar) {
      cabinShape.moveTo(-0.82, 0);
      cabinShape.lineTo(-0.32, 0.34);
      cabinShape.lineTo(0.28, 0.34);
      cabinShape.lineTo(0.76, 0);
    } else if (isCoupe) {
      cabinShape.moveTo(-0.74, 0);
      cabinShape.lineTo(-0.36, 0.41);
      cabinShape.lineTo(0.28, 0.41);
      cabinShape.lineTo(0.66, 0);
    } else if (isSedan) {
      cabinShape.moveTo(-0.62, 0);
      cabinShape.lineTo(-0.42, 0.45);
      cabinShape.lineTo(0.32, 0.45);
      cabinShape.lineTo(0.62, 0);
    } else {
      cabinShape.moveTo(-0.68, 0);
      cabinShape.lineTo(-0.46, 0.46);
      cabinShape.lineTo(0.3, 0.46);
      cabinShape.lineTo(0.64, 0);
    }
    cabinShape.closePath();
    const g = new THREE.ExtrudeGeometry(cabinShape, {
      depth: bodyWidth - 0.22,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 2,
    });
    g.translate(0, 0, -(bodyWidth - 0.22) / 2);
    return g;
  });
  const cabin = new THREE.Mesh(cabinGeo, glassMat);
  cabin.position.set(isSupercar ? -0.02 : -0.08, isSupercar ? 0.56 : 0.62, 0);
  cabin.castShadow = true;
  chassis.add(cabin);

  const roofCapGeo = getCachedCarGeo(`roof:${style}`, () =>
    new THREE.BoxGeometry(isSupercar ? 0.64 : 0.74, 0.07, bodyWidth - 0.24),
  );
  const roofCap = new THREE.Mesh(roofCapGeo, bodyMat);
  roofCap.position.set(isSupercar ? -0.04 : -0.14, isSupercar ? 0.91 : 1.1, 0);
  chassis.add(roofCap);

  // Side mirrors (retrovisores) — visibly darkened/tinted with tintLevel
  const mirrorGeo = getCachedCarGeo('mirrorGeo', () => new THREE.BoxGeometry(0.12, 0.09, 0.16));
  for (const mz of [-(bodyWidth * 0.5 + 0.07), bodyWidth * 0.5 + 0.07]) {
    const mirror = new THREE.Mesh(mirrorGeo, mirrorMat);
    mirror.position.set(0.34, isSupercar ? 0.62 : 0.7, mz);
    chassis.add(mirror);
  }

  // Headlights (+X front) & Taillights (-X rear) — always visibly ON with flares, beams & road pools
  const lightX = bodyLen * 0.5;
  const headY = isSupercar ? 0.41 : 0.45;
  const tailY = isSupercar ? 0.42 : 0.47;
  const lightZ = bodyWidth * 0.31;
  const headlightGeo = getCachedCarGeo(`hl:${isSupercar ? 's' : 'n'}`, () =>
    new THREE.BoxGeometry(0.08, isSupercar ? 0.09 : 0.14, 0.24),
  );
  for (const lz of [-lightZ, lightZ]) {
    const hl = new THREE.Mesh(headlightGeo, lightCache.headLensMat);
    hl.position.set(lightX, headY, lz);
    const tl = new THREE.Mesh(headlightGeo, lightCache.tailLensMat);
    tl.position.set(-lightX, tailY, lz);
    chassis.add(hl, tl);
  }
  attachCarHeadlightsAndTaillights({
    car,
    chassis,
    frontX: lightX,
    rearX: -lightX,
    headY,
    tailY,
    lightZ,
    bodyWidth,
    chmslX: isSupercar ? -0.62 : -0.58,
    chmslY: isSupercar ? 0.87 : 1.04,
  });

  // Rear Spoiler Tiers
  if (spoilerLevel > 0) {
    const rearX = -bodyLen * 0.44;
    if (spoilerLevel === 1) {
      const lipGeo = getCachedCarGeo(`sp1:${style}`, () => new THREE.BoxGeometry(0.14, 0.08, bodyWidth - 0.08));
      const lip = new THREE.Mesh(lipGeo, bodyMat);
      lip.position.set(rearX, isSupercar ? 0.62 : 0.68, 0);
      chassis.add(lip);
    } else {
      const wingHeight = spoilerLevel >= 3 ? 0.26 : 0.16;
      const wingWidth = spoilerLevel >= 3 ? bodyWidth + 0.14 : bodyWidth - 0.02;
      const wingMat = spoilerLevel >= 3 ? carbonMat : bodyMat;
      const strutGeo = getCachedCarGeo(`spStrut:${spoilerLevel >= 3 ? 3 : 2}`, () =>
        new THREE.BoxGeometry(0.06, wingHeight, 0.05),
      );
      for (const sz of [-0.28, 0.28]) {
        const strut = new THREE.Mesh(strutGeo, carbonMat);
        strut.position.set(rearX, 0.62 + wingHeight * 0.5, sz);
        chassis.add(strut);
      }
      const bladeGeo = getCachedCarGeo(`spBlade:${style}:${spoilerLevel >= 3 ? 3 : 2}`, () =>
        new THREE.BoxGeometry(0.24, 0.05, wingWidth),
      );
      const blade = new THREE.Mesh(bladeGeo, wingMat);
      blade.position.set(rearX - 0.02, 0.64 + wingHeight, 0);
      chassis.add(blade);
      if (spoilerLevel >= 3) {
        const endPlateGeo = getCachedCarGeo('spEndPlate', () => new THREE.BoxGeometry(0.3, 0.16, 0.04));
        for (const ez of [-wingWidth * 0.5, wingWidth * 0.5]) {
          const ep = new THREE.Mesh(endPlateGeo, wingMat);
          ep.position.set(rearX - 0.02, 0.64 + wingHeight, ez);
          chassis.add(ep);
        }
      }
    }
  }

  // Exhaust pipes (Escape)
  const pipeTier = exhaustLevel >= 3 ? 3 : exhaustLevel === 2 ? 2 : 1;
  const pipeMat = getCachedCarMat(`pipe:${pipeTier}`, () =>
    new THREE.MeshStandardMaterial({
      color: pipeTier >= 3 ? 0x93c5fd : 0xd4d4d8,
      metalness: 0.9,
      roughness: 0.18,
    }),
  );
  const pipeOffsets =
    exhaustLevel >= 3
      ? [-0.34, -0.22, 0.22, 0.34]
      : exhaustLevel === 2
        ? [-0.28, 0.28]
        : [-0.28];
  const pipeGeo = getCachedCarGeo('pipeGeo', () => {
    const g = new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  for (const pz of pipeOffsets) {
    const pipe = new THREE.Mesh(pipeGeo, pipeMat);
    pipe.position.set(-bodyLen * 0.5 - 0.04, 0.24, pz);
    chassis.add(pipe);
  }

  // Underglow Neon
  if (neonColor) {
    const neonMat = getCachedCarMat(`neon:${neonColor}`, () =>
      new THREE.MeshBasicMaterial({
        color: neonColor,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ugGeo = getCachedCarGeo(`ug:${style}`, () => new THREE.PlaneGeometry(bodyLen * 0.95, bodyWidth * 1.18));
    const underGlow = new THREE.Mesh(ugGeo, neonMat);
    underGlow.rotation.x = -Math.PI / 2;
    underGlow.position.y = 0.04;
    car.add(underGlow);
  }

  // Wheels & Custom Rim Styles
  const wheelGeo = getCachedCarGeo('wheelGeo', () => {
    const g = new THREE.CylinderGeometry(0.25, 0.25, 0.18, 12);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const rimRadius = wheelStyle === 'steel' ? 0.12 : wheelStyle === 'carbon-aero' ? 0.18 : 0.16;
  const hubGeo = getCachedCarGeo(`hubGeo:${rimRadius}`, () => {
    const g = new THREE.CylinderGeometry(rimRadius, rimRadius, 0.2, 10);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const hasCap = wheelStyle === 'sport5' || wheelStyle === 'gold-mesh' || wheelStyle === 'carbon-aero';
  const capGeo = hasCap
    ? getCachedCarGeo('capGeo', () => {
        const g = new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8);
        g.rotateX(Math.PI / 2);
        return g;
      })
    : null;
  const axleX = bodyLen * 0.31;
  const axleZ = bodyWidth * 0.49;

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [-axleX, -axleZ],
    [-axleX, axleZ],
    [axleX, -axleZ],
    [axleX, axleZ],
  ]) {
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(wx, 0.25, wz);
    const w = new THREE.Mesh(wheelGeo, tireMat);
    const h = new THREE.Mesh(hubGeo, rimMat);
    wheelPivot.add(w, h);
    if (capGeo) {
      wheelPivot.add(new THREE.Mesh(capGeo, carbonMat));
    }
    car.add(wheelPivot);
    wheels.push(wheelPivot);
  }
  car.userData.wheels = wheels;

  return car;
}

interface FairgroundTexBundle {
  plazaTex: THREE.CanvasTexture;
  plazaBump: THREE.CanvasTexture;
  tentCanvasTex: THREE.CanvasTexture;
  bumperFloorTex: THREE.CanvasTexture;
  timberTex: THREE.CanvasTexture;
  archSignTex: THREE.CanvasTexture;
}

let _cachedFairgroundTex: FairgroundTexBundle | null = null;

function getFairgroundTextures(): FairgroundTexBundle {
  if (_cachedFairgroundTex) return _cachedFairgroundTex;

  const makeTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
    isLinear = false,
    repeatX = 1,
    repeatY = 1,
  ) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.needsUpdate = true;
    return t;
  };

  // Warm Andalusian cobbled terrazzo & brick fairground paving
  const plazaTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#B8A992';
      ctx.fillRect(0, 0, w, h);
      const step = 32;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const offset = (y / step) % 2 === 0 ? 0 : step * 0.5;
          const bx = (x + offset) % w;
          const shade = ((x * 7 + y * 13) % 23) - 11;
          const isAccent = ((x / step + y / step) % 7) === 0;
          const r = Math.min(255, Math.max(0, (isAccent ? 186 : 196) + shade));
          const g = Math.min(255, Math.max(0, (isAccent ? 132 : 178) + shade));
          const b = Math.min(255, Math.max(0, (isAccent ? 108 : 152) + shade));
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(bx + 2, y + 2, step - 4, step - 4);
          ctx.fillStyle = 'rgba(72,62,50,0.22)';
          ctx.fillRect(bx + 1, y + step - 3, step - 2, 2);
        }
      }
    },
    false,
    6,
    6,
  );

  const plazaBump = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#555555';
      ctx.fillRect(0, 0, w, h);
      const step = 32;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const offset = (y / step) % 2 === 0 ? 0 : step * 0.5;
          const bx = (x + offset) % w;
          ctx.fillStyle = '#C8C8C8';
          ctx.fillRect(bx + 2, y + 2, step - 4, step - 4);
        }
      }
    },
    true,
    6,
    6,
  );

  // Heavy striped woven canvas for awnings, ticket booth & bumper car tent
  const tentCanvasTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      const stripes = 8;
      const sw = w / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#9F2331' : '#EDE4D3';
        ctx.fillRect(i * sw, 0, sw, h);
      }
      // Subtle linen weave & seam lines
      ctx.fillStyle = 'rgba(28, 18, 12, 0.08)';
      for (let y = 0; y < h; y += 4) {
        ctx.fillRect(0, y, w, 1);
      }
      ctx.strokeStyle = 'rgba(54, 34, 24, 0.22)';
      ctx.lineWidth = 2;
      for (let i = 1; i < stripes; i++) {
        ctx.beginPath();
        ctx.moveTo(i * sw, 0);
        ctx.lineTo(i * sw, h);
        ctx.stroke();
      }
    },
    false,
    2,
    1,
  );

  // Brushed conductive steel deck floor for bumper cars
  const bumperFloorTex = makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#1E242D';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1.5;
      for (let y = 0; y <= h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let x = 0; x <= w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      // Circular scuff streaks from bumper cars
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.07)';
      for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, 22 + i * 8, i * 0.4, i * 0.4 + 2.2);
        ctx.stroke();
      }
    },
    false,
    2,
    2,
  );

  // Weathered timber plank decking
  const timberTex = makeTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#6E4C30';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        const shade = ((y * 5) % 18) - 9;
        ctx.fillStyle = `rgb(${112 + shade},${78 + shade},${48 + shade})`;
        ctx.fillRect(0, y + 1, w, 14);
        ctx.fillStyle = 'rgba(30,18,10,0.28)';
        ctx.fillRect(0, y, w, 1.5);
      }
    },
    false,
    3,
    3,
  );

  // Fairground painted marquee signboard
  const archSignTex = makeTex(
    512,
    128,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#58111D');
      grad.addColorStop(1, '#2B0910');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#E5B45B';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#FFF5DB';
      ctx.font = 'bold 42px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FERIA DE ALCALÁ', w / 2, h / 2 - 8);
      ctx.fillStyle = '#F2C97D';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('★ ATRACCIONES ★', w / 2, h / 2 + 30);
    },
    false,
    1,
    1,
  );

  _cachedFairgroundTex = {
    plazaTex,
    plazaBump,
    tentCanvasTex,
    bumperFloorTex,
    timberTex,
    archSignTex,
  };
  return _cachedFairgroundTex;
}

const _fgTmpPos = new THREE.Vector3();
const _fgTmpTan = new THREE.Vector3();
const _fgTmpUp = new THREE.Vector3(0, 1, 0);
const _fgTmpSide = new THREE.Vector3();
const _fgTmpPt = new THREE.Vector3();

export function createFairgroundGroup(
  textures?: ProceduralTextures,
  isSoftwareGl = false,
): {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  glowRing: THREE.Mesh;
  animate: (elapsed: number) => void;
} {
  const fgTex = getFairgroundTextures();
  const group = new THREE.Group();
  const baseX = to3DX(FAIRGROUND_SPOT.x);
  const baseZ = to3DZ(FAIRGROUND_SPOT.y);
  const baseY = getTerrainHeight(FAIRGROUND_SPOT.x, FAIRGROUND_SPOT.y);
  group.position.set(baseX, baseY, baseZ);

  // Shared realistic architectural materials
  const plazaMat = new THREE.MeshStandardMaterial({
    map: fgTex.plazaTex,
    bumpMap: fgTex.plazaBump,
    bumpScale: 0.14,
    roughness: 0.88,
    metalness: 0.02,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    map: textures?.stone ?? fgTex.plazaTex,
    bumpMap: textures?.stoneBump ?? fgTex.plazaBump,
    bumpScale: 0.1,
    color: 0xb6b0a6,
    roughness: 0.84,
    metalness: 0.04,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x9c988f,
    roughness: 0.9,
    metalness: 0.02,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures?.brick ?? fgTex.plazaTex,
    color: 0x9e5942,
    roughness: 0.86,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcfd6de,
    metalness: 0.82,
    roughness: 0.3,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x22262c,
    metalness: 0.78,
    roughness: 0.38,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    metalness: 0.88,
    roughness: 0.24,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: fgTex.timberTex,
    roughness: 0.84,
    metalness: 0.02,
  });
  const canvasAwningMat = new THREE.MeshPhysicalMaterial({
    map: fgTex.tentCanvasTex,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.86,
    side: THREE.DoubleSide,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x17181b,
    roughness: 0.94,
    metalness: 0.02,
  });
  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f1b,
    roughness: 0.72,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9e4f5,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.52,
    clearcoat: 1.0,
  });

  // Animated carnival bulbs collection
  const chasingBulbs: THREE.MeshStandardMaterial[] = [];
  const bulbGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const addBulb = (parent: THREE.Object3D, x: number, y: number, z: number, warmTint = 0xffe4a0) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: warmTint,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    chasingBulbs.push(mat);
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.set(x, y, z);
    parent.add(bulb);
  };

  // --- Stone & Cobble Paved Plaza with Granite Curb & Wrought-Iron Perimeter ---
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(16.7, 17.5, 0.42, 48), plazaMat);
  plaza.position.y = 0.06;
  plaza.receiveShadow = true;
  group.add(plaza);

  const curbRing = new THREE.Mesh(new THREE.TorusGeometry(16.7, 0.28, 8, 48), graniteMat);
  curbRing.rotation.x = Math.PI / 2;
  curbRing.position.y = 0.26;
  curbRing.receiveShadow = true;
  group.add(curbRing);

  const innerMedallion = new THREE.Mesh(new THREE.RingGeometry(11.3, 12.1, 48), brickMat);
  innerMedallion.rotation.x = -Math.PI / 2;
  innerMedallion.position.y = 0.28;
  innerMedallion.receiveShadow = true;
  group.add(innerMedallion);

  // Perimeter wrought-iron stanchions & rails (leaving west entrance gap around angle PI)
  const postAngles: number[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI) < 0.26) continue;
    postAngles.push(a);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.95, 8), darkIronMat);
    post.position.set(Math.cos(a) * 16.45, 0.72, Math.sin(a) * 16.45);
    post.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), brassMat);
    cap.position.y = 0.5;
    post.add(cap);
    group.add(post);
  }
  for (let i = 0; i < postAngles.length - 1; i++) {
    const a1 = postAngles[i];
    const a2 = postAngles[i + 1];
    if (a2 - a1 > 0.5) continue;
    const p1 = new THREE.Vector3(Math.cos(a1) * 16.45, 1.0, Math.sin(a1) * 16.45);
    const p2 = new THREE.Vector3(Math.cos(a2) * 16.45, 1.0, Math.sin(a2) * 16.45);
    const dist = p1.distanceTo(p2);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, dist, 6), darkIronMat);
    bar.position.copy(p1).add(p2).multiplyScalar(0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
    group.add(bar);
  }

  // Subtle interactive ground halo around perimeter
  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(17.1, 18.0, 48),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.19;
  group.add(glowRing);

  // --- Monumental Steel & Stone Entrance Archway (West Side) ---
  const archGroup = new THREE.Group();
  archGroup.position.set(-15.5, 0.25, 0);
  for (const zSide of [-2.85, 2.85]) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.35, 1.35), brickMat);
    plinth.position.set(0, 0.675, zSide);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 1.52), graniteMat);
    plinthCap.position.set(0, 1.42, zSide);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.1, 12), darkIronMat);
    column.position.set(0, 3.55, zSide);
    column.castShadow = true;
    // Lantern bracket on gate columns
    const lanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), darkIronMat);
    lanternArm.position.set(-0.35, 3.9, zSide);
    const lanternGlobe = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xfff8e7,
        emissive: 0xffc66e,
        emissiveIntensity: 1.5,
        roughness: 0.18,
      }),
    );
    lanternGlobe.position.set(-0.58, 3.68, zSide);
    archGroup.add(plinth, plinthCap, column, lanternArm, lanternGlobe);
  }
  const archCrossBeam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 6.2), darkIronMat);
  archCrossBeam.position.set(0, 5.5, 0);
  const archTopBar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 6.2), brassMat);
  archTopBar.position.set(0, 6.85, 0);
  // Marquee board rotated so text faces outward (-X) and inward (+X) cleanly
  const marqueeBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 1.25, 5.5),
    new THREE.MeshStandardMaterial({
      map: fgTex.archSignTex,
      roughness: 0.45,
      metalness: 0.15,
    }),
  );
  marqueeBox.position.set(0, 6.18, 0);
  marqueeBox.castShadow = true;
  archGroup.add(archCrossBeam, archTopBar, marqueeBox);
  for (let b = -4; b <= 4; b++) {
    addBulb(archGroup, -0.26, 6.82, b * 0.62, 0xffd175);
    addBulb(archGroup, -0.26, 5.52, b * 0.62, 0xffb366);
  }
  group.add(archGroup);

  // --- Classic Wooden & Canvas Ticket Booth ("Taquilla") ---
  const boothGroup = new THREE.Group();
  boothGroup.position.set(-12.2, 0.27, -4.6);
  boothGroup.rotation.y = 0.28;
  const boothBase = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.15, 2.0), timberMat);
  boothBase.position.y = 0.58;
  boothBase.castShadow = true;
  const boothGlass = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.15, 1.75), glassMat);
  boothGlass.position.y = 1.72;
  const boothRoof = new THREE.Mesh(new THREE.ConeGeometry(1.95, 1.1, 4), canvasAwningMat);
  boothRoof.rotation.y = Math.PI / 4;
  boothRoof.position.y = 2.85;
  boothRoof.castShadow = true;
  const boothCounter = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 2.25), graniteMat);
  boothCounter.position.y = 1.16;
  boothGroup.add(boothBase, boothGlass, boothRoof, boothCounter);
  for (let c = 0; c < 4; c++) {
    const sx = c < 2 ? -0.95 : 0.95;
    const sz = c % 2 === 0 ? -0.82 : 0.82;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 8), darkIronMat);
    post.position.set(sx, 1.72, sz);
    boothGroup.add(post);
  }
  group.add(boothGroup);

  // --- 4 Ornamental Park Lamp Posts & Wooden Benches ---
  for (const [lx, lz] of [
    [-11.8, 3.8],
    [11.8, -4.2],
    [12.2, 4.6],
    [0.5, -13.2],
  ]) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0.27, lz);
    const poleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.55, 8), darkIronMat);
    poleBase.position.y = 0.27;
    const poleShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 3.2, 8), darkIronMat);
    poleShaft.position.y = 1.85;
    poleShaft.castShadow = true;
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xfff7e0,
        emissive: 0xffc864,
        emissiveIntensity: 1.35,
        roughness: 0.15,
      }),
    );
    globe.position.y = 3.62;
    lamp.add(poleBase, poleShaft, globe);
    group.add(lamp);
  }
  for (const [bx, bz, rotY] of [
    [-10.4, 2.2, 0.7],
    [-2.5, 13.0, 0.1],
  ]) {
    const bench = new THREE.Group();
    bench.position.set(bx, 0.27, bz);
    bench.rotation.y = rotY;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.65), timberMat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.1), timberMat);
    back.position.set(0, 0.75, -0.28);
    back.rotation.x = -0.15;
    for (const sx of [-0.85, 0.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.58), darkIronMat);
      leg.position.set(sx, 0.225, 0);
      bench.add(leg);
    }
    bench.add(seat, back);
    group.add(bench);
  }

  // --- 1. Giant Architectural Ferris Wheel ("Noria Panorámica") ---
  const ferrisBase = new THREE.Group();
  ferrisBase.position.set(-4.5, 0.27, -5.8);

  // Boarding platform with steel safety rails
  const fDeck = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.5, 4.8), timberMat);
  fDeck.position.y = 0.25;
  fDeck.receiveShadow = true;
  const fCurb = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.22, 5.1), concreteMat);
  fCurb.position.y = 0.11;
  ferrisBase.add(fDeck, fCurb);
  for (const rx of [-2.75, 2.75]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 4.6), steelMat);
    rail.position.set(rx, 1.15, 0);
    ferrisBase.add(rail);
    for (const rz of [-2.1, 0, 2.1]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.8, 6), steelMat);
      st.position.set(rx, 0.8, rz);
      ferrisBase.add(st);
    }
  }

  // Twin A-frame lattice steel towers + concrete footings + central axle housing
  for (const side of [-1.45, 1.45]) {
    for (const dx of [-2.45, 2.45]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.45, 10), concreteMat);
      foot.position.set(dx, 0.22, side);
      ferrisBase.add(foot);
    }
    const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 9.4, 10), steelMat);
    legA.position.set(-1.25, 4.5, side);
    legA.rotation.z = -0.27;
    legA.castShadow = true;
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 9.4, 10), steelMat);
    legB.position.set(1.25, 4.5, side);
    legB.rotation.z = 0.27;
    legB.castShadow = true;
    const brace = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.16, 0.16), steelMat);
    brace.position.set(0, 3.8, side);
    ferrisBase.add(legA, legB, brace);
  }
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 3.5, 14), brassMat);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, 8.6, 0);
  ferrisBase.add(axle);

  const ferrisWheel = new THREE.Group();
  ferrisWheel.position.set(0, 8.6, 0);

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0xbe185d,
    metalness: 0.58,
    roughness: 0.24,
    clearcoat: 0.8,
  });
  const innerRimMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    metalness: 0.72,
    roughness: 0.26,
  });

  for (const zOff of [-0.72, 0.72]) {
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(6.35, 0.14, 10, 40), rimMat);
    outerRim.position.z = zOff;
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.09, 8, 32), innerRimMat);
    innerRim.position.z = zOff;
    ferrisWheel.add(outerRim, innerRim);
  }

  const ferrisGondolas: THREE.Group[] = [];
  const gondolaPalette = [0xb91c1c, 0x1d4ed8, 0x047857, 0xd97706, 0x6d28d9, 0xbe185d, 0x0f766e, 0xc2410c];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spokeA = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 12.6, 6), steelMat);
    spokeA.rotation.z = a;
    spokeA.position.z = -0.72;
    const spokeB = spokeA.clone();
    spokeB.position.z = 0.72;
    if (i < 4) ferrisWheel.add(spokeA, spokeB);

    // Crossbar & warm rim bulb every 45 deg
    const crossPin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), steelMat);
    crossPin.rotation.x = Math.PI / 2;
    crossPin.position.set(Math.cos(a) * 6.35, Math.sin(a) * 6.35, 0);
    ferrisWheel.add(crossPin);
    addBulb(ferrisWheel, Math.cos(a + Math.PI / 8) * 6.35, Math.sin(a + Math.PI / 8) * 6.35, 0.88, 0xffe49e);

    // Articulated gondola cabin that counter-rotates in animate() to stay upright!
    const gondola = new THREE.Group();
    gondola.position.set(Math.cos(a) * 6.35, Math.sin(a) * 6.35, 0);

    const hangerL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.28, 6), steelMat);
    hangerL.position.set(0, -0.64, -0.52);
    const hangerR = hangerL.clone();
    hangerR.position.z = 0.52;

    const cabinMat = new THREE.MeshPhysicalMaterial({
      color: gondolaPalette[i % gondolaPalette.length],
      roughness: 0.24,
      metalness: 0.25,
      clearcoat: 0.88,
      clearcoatRoughness: 0.14,
    });
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.52, 0.62, 10), cabinMat);
    hull.position.y = -1.28;
    hull.scale.set(1.0, 1.0, 1.25);
    hull.castShadow = true;

    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.14, 10), cushionMat);
    cushion.position.y = -1.04;
    cushion.scale.set(1, 1, 1.15);

    const canopyRoof = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.42, 8), canvasAwningMat);
    canopyRoof.position.y = -0.34;
    canopyRoof.castShadow = true;

    const windScreen = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.28, 10, 1, true), glassMat);
    windScreen.position.y = -0.84;
    windScreen.scale.set(1.0, 1.0, 1.22);

    gondola.add(hangerL, hangerR, hull, cushion, canopyRoof, windScreen);
    ferrisWheel.add(gondola);
    ferrisGondolas.push(gondola);
  }
  ferrisBase.add(ferrisWheel);
  group.add(ferrisBase);

  // --- 2. Architectural Steel Roller Coaster ("Montaña Rusa") ---
  const coasterPoints = [
    new THREE.Vector3(2.4, 1.35, -7.6),
    new THREE.Vector3(8.8, 6.2, -5.1),
    new THREE.Vector3(10.9, 2.35, 0.6),
    new THREE.Vector3(7.6, 7.65, 6.1),
    new THREE.Vector3(1.6, 1.9, 7.1),
    new THREE.Vector3(-1.4, 3.85, 1.5),
  ];
  const coasterCurve = new THREE.CatmullRomCurve3(coasterPoints, true);

  // Central structural steel spine + twin polished running rails
  const spineMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    metalness: 0.48,
    roughness: 0.34,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3eb,
    metalness: 0.88,
    roughness: 0.2,
  });
  const spine = new THREE.Mesh(new THREE.TubeGeometry(coasterCurve, 84, 0.2, 8, true), spineMat);
  spine.castShadow = true;
  group.add(spine);

  const railPtsL: THREE.Vector3[] = [];
  const railPtsR: THREE.Vector3[] = [];
  const samples = 72;
  for (let i = 0; i < samples; i++) {
    const u = i / samples;
    const p = coasterCurve.getPointAt(u);
    const t = coasterCurve.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(t, _fgTmpUp).normalize();
    railPtsL.push(p.clone().addScaledVector(side, -0.34).add(new THREE.Vector3(0, 0.22, 0)));
    railPtsR.push(p.clone().addScaledVector(side, 0.34).add(new THREE.Vector3(0, 0.22, 0)));
  }
  const railCurveL = new THREE.CatmullRomCurve3(railPtsL, true);
  const railCurveR = new THREE.CatmullRomCurve3(railPtsR, true);
  const railL = new THREE.Mesh(new THREE.TubeGeometry(railCurveL, 84, 0.065, 6, true), railMat);
  const railR = new THREE.Mesh(new THREE.TubeGeometry(railCurveR, 84, 0.065, 6, true), railMat);
  group.add(railL, railR);

  // Crosstie steel ribs along track
  for (let i = 0; i < 28; i++) {
    const u = i / 28;
    const p = coasterCurve.getPointAt(u);
    const tan = coasterCurve.getTangentAt(u);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.78), spineMat);
    tie.position.set(p.x, p.y + 0.18, p.z);
    tie.rotation.y = Math.atan2(-tan.z, tan.x);
    group.add(tie);
  }

  // Steel A-frame / flanged support columns with concrete footings
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.42,
    roughness: 0.42,
  });
  for (let i = 0; i < 12; i++) {
    const pt = coasterCurve.getPoint(i / 12);
    const h = Math.max(0.5, pt.y - 0.26);
    const footing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.38, 10), concreteMat);
    footing.position.set(pt.x, 0.4, pt.z);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, h, 8), pylonMat);
    col.position.set(pt.x, 0.28 + h / 2, pt.z);
    col.castShadow = true;
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 8), darkIronMat);
    flange.position.set(pt.x, pt.y - 0.12, pt.z);
    group.add(footing, col, flange);
  }

  // 3-Car Coaster Train
  const coasterCars: THREE.Group[] = [];
  const trainColors = [0x1d4ed8, 0x2563eb, 0x3b82f6];
  for (let cIdx = 0; cIdx < 3; cIdx++) {
    const car = new THREE.Group();
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: trainColors[cIdx],
      metalness: 0.45,
      roughness: 0.2,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
    });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.42, 0.92), darkIronMat);
    chassis.position.y = 0.08;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.48, 0.98), hullMat);
    body.position.y = 0.34;
    body.castShadow = true;
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.44, 0.84), cushionMat);
    seatBack.position.set(-0.42, 0.65, 0);
    const lapBar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 6, 12, Math.PI), steelMat);
    lapBar.rotation.y = Math.PI / 2;
    lapBar.position.set(0.15, 0.62, 0);
    car.add(chassis, body, seatBack, lapBar);

    if (cIdx === 0) {
      // Aerodynamic nose cowl + glass wind deflector + warm front lamp
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.62, 10), hullMat);
      nose.rotation.z = -Math.PI / 2;
      nose.scale.set(0.7, 1.0, 1.08);
      nose.position.set(0.92, 0.32, 0);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.84), glassMat);
      visor.position.set(0.45, 0.68, 0);
      visor.rotation.z = 0.35;
      const headLamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 8, 6),
        new THREE.MeshStandardMaterial({
          color: 0xfff8dc,
          emissive: 0xffd275,
          emissiveIntensity: 1.6,
        }),
      );
      headLamp.position.set(1.22, 0.34, 0);
      car.add(nose, visor, headLamp);
    }
    group.add(car);
    coasterCars.push(car);
  }

  // --- 3. Realistic Bumper Cars Pavilion ("Autopista de Choque") ---
  const bumperGroup = new THREE.Group();
  bumperGroup.position.set(-5.8, 0.27, 5.8);

  const arenaDeckBase = new THREE.Mesh(new THREE.CylinderGeometry(5.55, 5.85, 0.46, 32), graniteMat);
  arenaDeckBase.position.y = 0.23;
  arenaDeckBase.receiveShadow = true;

  const arenaFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(5.12, 5.12, 0.08, 32),
    new THREE.MeshStandardMaterial({
      map: fgTex.bumperFloorTex,
      metalness: 0.58,
      roughness: 0.34,
    }),
  );
  arenaFloor.position.y = 0.48;
  arenaFloor.receiveShadow = true;

  const rubberGuard = new THREE.Mesh(new THREE.TorusGeometry(5.18, 0.24, 10, 32), rubberMat);
  rubberGuard.rotation.x = Math.PI / 2;
  rubberGuard.position.y = 0.62;

  const fasciaMat = new THREE.MeshPhysicalMaterial({
    color: 0x4c1d95,
    metalness: 0.38,
    roughness: 0.32,
    clearcoat: 0.65,
  });
  const cornice = new THREE.Mesh(new THREE.CylinderGeometry(5.85, 5.95, 0.72, 8), fasciaMat);
  cornice.position.y = 4.25;
  cornice.castShadow = true;

  const tentRoof = new THREE.Mesh(new THREE.ConeGeometry(6.05, 2.35, 8), canvasAwningMat);
  tentRoof.position.y = 5.75;
  tentRoof.castShadow = true;

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.75, 8), brassMat);
  finial.position.y = 7.22;

  // Overhead steel contact ceiling mesh
  const wireGridRing = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.04, 6, 24), steelMat);
  wireGridRing.rotation.x = Math.PI / 2;
  wireGridRing.position.y = 3.72;
  bumperGroup.add(arenaDeckBase, arenaFloor, rubberGuard, cornice, tentRoof, finial, wireGridRing);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 3.6, 10), steelMat);
    col.position.set(Math.cos(a) * 5.25, 2.25, Math.sin(a) * 5.25);
    col.castShadow = true;
    const baseCol = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.35, 10), darkIronMat);
    baseCol.position.set(Math.cos(a) * 5.25, 0.65, Math.sin(a) * 5.25);
    bumperGroup.add(col, baseCol);

    // Chasing marquee bulbs around all 8 roof eaves
    for (let s = 0; s < 2; s++) {
      const ba = a + s * (Math.PI / 8);
      addBulb(bumperGroup, Math.cos(ba) * 5.92, 4.25, Math.sin(ba) * 5.92, 0xffd27a);
    }
  }

  if (!isSoftwareGl) {
    const arenaLight = new THREE.PointLight(0xffdca0, 3.2, 16, 1.6);
    arenaLight.position.set(0, 3.55, 0);
    bumperGroup.add(arenaLight);
  }

  const bumperCars: THREE.Group[] = [];
  const bcColors = [0xdc2626, 0x2563eb, 0x059669, 0xd97706, 0x7c3aed];
  for (let i = 0; i < 5; i++) {
    const bc = new THREE.Group();
    const bumperSkirt = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.14, 8, 18), rubberMat);
    bumperSkirt.rotation.x = Math.PI / 2;
    bumperSkirt.scale.set(1.22, 0.92, 1.0);
    bumperSkirt.position.y = 0.64;

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bcColors[i],
      metalness: 0.42,
      roughness: 0.2,
      clearcoat: 0.95,
      clearcoatRoughness: 0.1,
    });
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.36, 14), bodyMat);
    hull.scale.set(1.25, 1.0, 0.9);
    hull.position.y = 0.82;
    hull.castShadow = true;

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.54), cushionMat);
    seat.position.set(-0.14, 1.06, 0);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.38), steelMat);
    grille.position.set(0.6, 0.78, 0);

    const trolleyMast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 2.7, 6), brassMat);
    trolleyMast.position.set(-0.46, 2.28, 0);
    trolleyMast.rotation.z = 0.08;

    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffe29a,
      emissiveIntensity: 1.4,
    });
    for (const hz of [-0.22, 0.22]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), hlMat);
      hl.position.set(0.62, 0.88, hz);
      bc.add(hl);
    }

    bc.add(bumperSkirt, hull, seat, grille, trolleyMast);
    bumperGroup.add(bc);
    bumperCars.push(bc);
  }
  group.add(bumperGroup);

  // Floating sign label
  const label = createLabelSprite('Parque de Atracciones', {
    bg: 'rgba(88, 17, 29, 0.94)',
    border: '#F2C97D',
    color: '#FFF5DB',
    scale: 0.034,
  });
  label.position.set(0, 16.4, 0);
  group.add(label);

  // Generous invisible click collider
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(16.8, 16.8, 14.5, 16),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 7.25;
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'fairground' };
  group.add(hitProxy);

  const animate = (elapsed: number) => {
    const wheelAngle = elapsed * 0.36;
    ferrisWheel.rotation.z = wheelAngle;
    for (let i = 0; i < ferrisGondolas.length; i++) {
      // Counter-rotate gondola plus tiny pendulum micro-sway so cabins hang realistically under gravity
      ferrisGondolas[i].rotation.z = -wheelAngle + Math.sin(elapsed * 1.4 + i * 0.9) * 0.035;
    }

    // Articulated 3-car coaster train with natural velocity & banking along track curve
    const baseT = (elapsed * 0.145) % 1;
    for (let c = 0; c < coasterCars.length; c++) {
      const carT = (baseT - c * 0.03 + 1) % 1;
      coasterCurve.getPointAt(carT, _fgTmpPos);
      coasterCurve.getTangentAt(carT, _fgTmpTan);
      _fgTmpSide.crossVectors(_fgTmpTan, _fgTmpUp).normalize();
      coasterCars[c].position.set(_fgTmpPos.x, _fgTmpPos.y + 0.24, _fgTmpPos.z);
      coasterCars[c].rotation.order = 'YXZ';
      coasterCars[c].rotation.y = Math.atan2(-_fgTmpTan.z, _fgTmpTan.x);
      coasterCars[c].rotation.z = Math.asin(Math.max(-0.95, Math.min(0.95, _fgTmpTan.y)));
    }

    // Bumper cars lively non-overlapping arena orbits
    for (let i = 0; i < bumperCars.length; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const angle = elapsed * (1.05 + i * 0.16) * dir + (i * Math.PI * 2) / bumperCars.length;
      const radius = 2.15 + Math.sin(elapsed * 1.85 + i * 1.4) * 1.15;
      _fgTmpPt.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      bumperCars[i].position.copy(_fgTmpPt);
      const heading = Math.atan2(-Math.cos(angle) * dir, -Math.sin(angle) * dir);
      bumperCars[i].rotation.y = heading + Math.sin(elapsed * 2.9 + i) * 0.22;
    }

    // Gentle chasing carnival light bulbs
    for (let i = 0; i < chasingBulbs.length; i++) {
      const wave = 0.55 + 0.9 * (0.5 + 0.5 * Math.sin(elapsed * 4.5 - i * 0.9));
      chasingBulbs[i].emissiveIntensity = wave;
    }

    (glowRing.material as THREE.MeshBasicMaterial).opacity = 0.22 + 0.18 * Math.sin(elapsed * 2.4);
  };

  return { group, hitProxy, glowRing, animate };
}

export interface RealisticLakeHandles {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  colliders: { cx: number; cy: number; r: number }[];
  animate: (elapsed: number) => void;
}

export function createRealisticLakeGroup(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): RealisticLakeHandles {
  const group = new THREE.Group();
  const cx3 = to3DX(LAKE_CENTER.x);
  const cz3 = to3DZ(LAKE_CENTER.y);
  group.position.set(cx3, 0, cz3);

  const WATER_Y = 0.14;
  const ANG_STEPS = 128;

  // Deterministic pseudo-random helper for rocks, reeds & lily pads
  let seed = 18492;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // --- 1. Contoured Sandy/Muddy Shoreline Collar (rScale 0.88..1.14) ---
  {
    const rings = [0.87, 0.95, 1.02, 1.13];
    const ringColors = [
      new THREE.Color('#3A4637'),
      new THREE.Color('#5E5341'),
      new THREE.Color('#9C8A6B'),
      new THREE.Color('#738252'),
    ];
    const pos: number[] = [];
    const cols: number[] = [];
    const idx: number[] = [];

    for (let r = 0; r < rings.length; r++) {
      const rScale = rings[r];
      const rc = ringColors[r];
      for (let a = 0; a <= ANG_STEPS; a++) {
        const ang = (a / ANG_STEPS) * Math.PI * 2;
        const radPx = getLakeContourRadius(ang) * rScale;
        const px = LAKE_CENTER.x + Math.cos(ang) * radPx;
        const py = LAKE_CENTER.y + Math.sin(ang) * radPx;
        const lx = Math.cos(ang) * radPx * WORLD_SCALE;
        const lz = Math.sin(ang) * radPx * WORLD_SCALE;
        const yBase = getTerrainHeight(px, py);
        const ly = r === 0 ? -0.18 : r === 1 ? 0.09 : yBase + (r === 2 ? 0.05 : 0.02);
        pos.push(lx, ly, lz);
        cols.push(rc.r, rc.g, rc.b);
      }
    }
    const stride = ANG_STEPS + 1;
    for (let r = 0; r < rings.length - 1; r++) {
      for (let a = 0; a < ANG_STEPS; a++) {
        const i0 = r * stride + a;
        const i1 = i0 + 1;
        const i2 = (r + 1) * stride + a;
        const i3 = i2 + 1;
        idx.push(i0, i2, i1, i1, i2, i3);
      }
    }
    const shoreGeo = new THREE.BufferGeometry();
    shoreGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    shoreGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    shoreGeo.setIndex(idx);
    shoreGeo.computeVertexNormals();
    const shoreMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      bumpMap: textures.meadowBump,
      bumpScale: 0.14,
    });
    const shoreMesh = new THREE.Mesh(shoreGeo, shoreMat);
    shoreMesh.receiveShadow = true;
    group.add(shoreMesh);
  }

  // --- 2. Deep Teal-Emerald Lakebed Floor ---
  {
    const rings = [0, 0.35, 0.68, 0.89];
    const ringColors = [
      new THREE.Color('#0B2A30'),
      new THREE.Color('#123D42'),
      new THREE.Color('#1E524F'),
      new THREE.Color('#344F40'),
    ];
    const pos: number[] = [];
    const cols: number[] = [];
    const idx: number[] = [];
    for (let r = 0; r < rings.length; r++) {
      const rScale = rings[r];
      const rc = ringColors[r];
      const depth = -0.38 + (rScale * rScale) * 0.42;
      for (let a = 0; a <= ANG_STEPS; a++) {
        const ang = (a / ANG_STEPS) * Math.PI * 2;
        const rad = getLakeContourRadius(ang) * rScale * WORLD_SCALE;
        pos.push(Math.cos(ang) * rad, depth, Math.sin(ang) * rad);
        cols.push(rc.r, rc.g, rc.b);
      }
    }
    const stride = ANG_STEPS + 1;
    for (let r = 0; r < rings.length - 1; r++) {
      for (let a = 0; a < ANG_STEPS; a++) {
        const i0 = r * stride + a;
        const i1 = i0 + 1;
        const i2 = (r + 1) * stride + a;
        const i3 = i2 + 1;
        idx.push(i0, i2, i1, i1, i2, i3);
      }
    }
    const bedGeo = new THREE.BufferGeometry();
    bedGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bedGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    bedGeo.setIndex(idx);
    bedGeo.computeVertexNormals();
    const bedMesh = new THREE.Mesh(
      bedGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }),
    );
    group.add(bedMesh);
  }

  // --- 3. Translucent Animated Water Surface (following organic contour) ---
  let waterMesh: THREE.Mesh;
  {
    const rings = [0, 0.25, 0.52, 0.78, 0.975];
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let r = 0; r < rings.length; r++) {
      const rScale = rings[r];
      for (let a = 0; a <= ANG_STEPS; a++) {
        const ang = (a / ANG_STEPS) * Math.PI * 2;
        const rad = getLakeContourRadius(ang) * rScale * WORLD_SCALE;
        const lx = Math.cos(ang) * rad;
        const lz = Math.sin(ang) * rad;
        pos.push(lx, WATER_Y, lz);
        uvs.push(lx * 0.16 + 0.5, lz * 0.16 + 0.5);
      }
    }
    const stride = ANG_STEPS + 1;
    for (let r = 0; r < rings.length - 1; r++) {
      for (let a = 0; a < ANG_STEPS; a++) {
        const i0 = r * stride + a;
        const i1 = i0 + 1;
        const i2 = (r + 1) * stride + a;
        const i3 = i2 + 1;
        idx.push(i0, i2, i1, i1, i2, i3);
      }
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    wGeo.setIndex(idx);
    wGeo.computeVertexNormals();
    const wMat = new THREE.MeshPhysicalMaterial({
      color: '#1D7C8C',
      map: textures.water,
      bumpMap: textures.waterBump,
      bumpScale: 0.16,
      roughness: 0.12,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: isSoftwareGl ? 0.87 : 0.79,
    });
    waterMesh = new THREE.Mesh(wGeo, wMat);
    waterMesh.receiveShadow = true;
    group.add(waterMesh);
  }

  // --- 4. Shoreline Waterline Foam Ribbon ---
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7fa,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  let foamRibbon: THREE.Mesh;
  {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let r = 0; r < 2; r++) {
      const rScale = r === 0 ? 0.945 : 0.98;
      for (let a = 0; a <= ANG_STEPS; a++) {
        const ang = (a / ANG_STEPS) * Math.PI * 2;
        const rad = getLakeContourRadius(ang) * rScale * WORLD_SCALE;
        pos.push(Math.cos(ang) * rad, WATER_Y + 0.018, Math.sin(ang) * rad);
      }
    }
    const stride = ANG_STEPS + 1;
    for (let a = 0; a < ANG_STEPS; a++) {
      const i0 = a;
      const i1 = a + 1;
      const i2 = stride + a;
      const i3 = stride + a + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fGeo.setIndex(idx);
    foamRibbon = new THREE.Mesh(fGeo, foamMat);
    group.add(foamRibbon);
  }

  // --- 5. Shoreline Limestone Boulders & Stones (Stratified Procedural Geology) ---
  const lakeColliders: { cx: number; cy: number; r: number }[] = [];
  const lakeRt = getRealismTextures(textures.townStone.anisotropy || 8);
  const rockMatLight = new THREE.MeshStandardMaterial({
    color: 0xb2aca0,
    map: lakeRt.rockAlbedo,
    bumpMap: lakeRt.rockBump,
    roughnessMap: lakeRt.rockRough,
    bumpScale: 0.24,
    roughness: 0.92,
  });
  const rockMatDark = new THREE.MeshStandardMaterial({
    color: 0x7b7b72,
    map: lakeRt.rockAlbedo,
    bumpMap: lakeRt.rockBump,
    roughnessMap: lakeRt.rockRough,
    bumpScale: 0.26,
    roughness: 0.94,
  });
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const angDistPier = Math.abs(Math.atan2(Math.sin(ang - LAKE_PIER_ANGLE), Math.cos(ang - LAKE_PIER_ANGLE)));
    if (angDistPier < 0.28) continue;

    const rScale = 0.93 + rand() * 0.12;
    const rad = getLakeContourRadius(ang) * rScale * WORLD_SCALE;
    const rock = new THREE.Mesh(
      getStratifiedRockGeometry(i % 5, i % 4 === 0 ? 'flat' : 'boulder'),
      i % 3 === 0 ? rockMatDark : rockMatLight,
    );
    const s = 0.34 + rand() * 0.6;
    const rxS = s * (0.9 + rand() * 0.48);
    const rzS = s * (0.9 + rand() * 0.48);
    rock.scale.set(rxS, s * (0.58 + rand() * 0.42), rzS);
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad;
    rock.position.set(lx, WATER_Y + 0.02, lz);
    rock.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
    rock.castShadow = !isSoftwareGl;
    rock.receiveShadow = true;
    group.add(rock);
    lakeColliders.push({
      cx: LAKE_CENTER.x + lx / WORLD_SCALE,
      cy: LAKE_CENTER.y + lz / WORLD_SCALE,
      r: Math.max(4, Math.round((0.8 * Math.max(rxS, rzS)) / WORLD_SCALE)),
    });
  }

  // --- 6. Swaying Cattail Reeds & Water Lilies ---
  const reedTufts: THREE.Group[] = [];
  const reedStalkMat = new THREE.MeshStandardMaterial({ color: 0x4d7c2b, roughness: 0.85 });
  const reedHeadMat = new THREE.MeshStandardMaterial({ color: 0x5c361a, roughness: 0.92 });
  const stalkGeo = new THREE.CylinderGeometry(0.025, 0.04, 1.05, 5);
  const headGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.24, 6);

  for (let i = 0; i < 38; i++) {
    const ang = (i / 38) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    const angDistPier = Math.abs(Math.atan2(Math.sin(ang - LAKE_PIER_ANGLE), Math.cos(ang - LAKE_PIER_ANGLE)));
    if (angDistPier < 0.30) continue;

    const rScale = 0.86 + rand() * 0.11;
    const rad = getLakeContourRadius(ang) * rScale * WORLD_SCALE;
    const tuft = new THREE.Group();
    tuft.position.set(Math.cos(ang) * rad, WATER_Y - 0.02, Math.sin(ang) * rad);
    const blades = 3 + Math.floor(rand() * 3);
    for (let b = 0; b < blades; b++) {
      const hScale = 0.72 + rand() * 0.55;
      const stalk = new THREE.Mesh(stalkGeo, reedStalkMat);
      stalk.scale.set(1, hScale, 1);
      stalk.position.set((rand() - 0.5) * 0.32, 0.48 * hScale, (rand() - 0.5) * 0.32);
      stalk.rotation.set((rand() - 0.5) * 0.25, 0, (rand() - 0.5) * 0.25);
      tuft.add(stalk);
      if (b === 0 || rand() > 0.55) {
        const head = new THREE.Mesh(headGeo, reedHeadMat);
        head.position.set(stalk.position.x, stalk.position.y + 0.32 * hScale, stalk.position.z);
        head.rotation.copy(stalk.rotation);
        tuft.add(head);
      }
    }
    group.add(tuft);
    reedTufts.push(tuft);
  }

  // Lily pads & lotus blooms in calm coves
  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.75 });
  const lotusMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.5 });
  const lilyGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.03, 10, 1, false, 0.2, Math.PI * 1.85);
  const lotusGeo = new THREE.ConeGeometry(0.11, 0.14, 6);
  const lilyAngles = [-1.85, -1.72, -1.58, 0.25, 0.38, 2.35, 2.48, -0.65, -0.52];
  for (let i = 0; i < lilyAngles.length; i++) {
    const ang = lilyAngles[i];
    const rScale = 0.72 + (i % 3) * 0.06;
    const rad = getLakeContourRadius(ang) * rScale * WORLD_SCALE;
    const pad = new THREE.Mesh(lilyGeo, lilyMat);
    pad.position.set(Math.cos(ang) * rad, WATER_Y + 0.02, Math.sin(ang) * rad);
    pad.rotation.y = rand() * Math.PI * 2;
    pad.scale.setScalar(0.8 + rand() * 0.55);
    group.add(pad);
    if (i % 2 === 0) {
      const flower = new THREE.Mesh(lotusGeo, lotusMat);
      flower.position.set(pad.position.x, WATER_Y + 0.08, pad.position.z);
      flower.rotation.x = Math.PI;
      group.add(flower);
    }
  }

  // --- 7. Wooden Fishing Pier (Embarcadero de La Coracha) ---
  {
    const landX = (LAKE_PIER_LAND.x - LAKE_CENTER.x) * WORLD_SCALE;
    const landZ = (LAKE_PIER_LAND.y - LAKE_CENTER.y) * WORLD_SCALE;
    const tipX = (LAKE_PIER_TIP.x - LAKE_CENTER.x) * WORLD_SCALE;
    const tipZ = (LAKE_PIER_TIP.y - LAKE_CENTER.y) * WORLD_SCALE;
    const dx = tipX - landX;
    const dz = tipZ - landZ;
    const pierLen = Math.hypot(dx, dz);
    const pierDeckY = 0.42;

    const pierGroup = new THREE.Group();
    pierGroup.position.set(landX, 0, landZ);
    pierGroup.rotation.y = -Math.atan2(dz, dx);

    const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
    const woodPlankMat = new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.85 });
    const woodPlankAltMat = new THREE.MeshStandardMaterial({ color: 0x7c4e2a, roughness: 0.88 });

    // Timber pilings along both sides
    const pileGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.35, 8);
    const pileRows = 5;
    for (let i = 0; i < pileRows; i++) {
      const px = (i / (pileRows - 1)) * pierLen;
      for (const pz of [-0.95, 0.95]) {
        const isTipBollard = i === pileRows - 1;
        const pile = new THREE.Mesh(pileGeo, woodDarkMat);
        pile.position.set(px, isTipBollard ? 0.36 : 0.05, pz);
        pile.castShadow = !isSoftwareGl;
        pierGroup.add(pile);
      }
    }

    // Twin longitudinal beams
    const beamGeo = new THREE.BoxGeometry(pierLen + 0.3, 0.14, 0.16);
    for (const pz of [-0.72, 0.72]) {
      const beam = new THREE.Mesh(beamGeo, woodDarkMat);
      beam.position.set(pierLen * 0.5, pierDeckY - 0.1, pz);
      pierGroup.add(beam);
    }

    // Cross wooden planks
    const plankCount = Math.max(10, Math.round(pierLen * 2.5));
    const plankGeo = new THREE.BoxGeometry((pierLen / plankCount) * 0.84, 0.09, 2.2);
    for (let i = 0; i < plankCount; i++) {
      const plank = new THREE.Mesh(plankGeo, i % 2 === 0 ? woodPlankMat : woodPlankAltMat);
      plank.position.set(((i + 0.5) / plankCount) * pierLen, pierDeckY, 0);
      plank.castShadow = !isSoftwareGl;
      plank.receiveShadow = true;
      pierGroup.add(plank);
    }

    // Fishing crate, red bait bucket & leaning fishing rod at pier tip
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.45), woodPlankMat);
    crate.position.set(pierLen - 0.75, pierDeckY + 0.25, -0.58);
    crate.rotation.y = 0.22;
    crate.castShadow = !isSoftwareGl;
    pierGroup.add(crate);

    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.14, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }),
    );
    bucket.position.set(pierLen - 0.45, pierDeckY + 0.21, 0.58);
    pierGroup.add(bucket);

    const rodPivot = new THREE.Group();
    rodPivot.position.set(pierLen - 0.15, pierDeckY + 0.45, -0.82);
    rodPivot.rotation.set(0.15, 0, -0.55);
    const rodShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.04, 2.1, 6),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }),
    );
    rodShaft.position.y = 1.05;
    rodPivot.add(rodShaft);
    pierGroup.add(rodPivot);

    // Warm pier lantern post
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.55, 7), woodDarkMat);
    lampPost.position.set(pierLen - 0.22, pierDeckY + 0.75, 0.95);
    const lampGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      }),
    );
    lampGlow.position.set(pierLen - 0.22, pierDeckY + 1.56, 0.95);
    pierGroup.add(lampPost, lampGlow);

    group.add(pierGroup);
  }

  // --- 8. Moored Wooden Rowboat in NW Cove ---
  const boat = new THREE.Group();
  {
    const coveAng = -2.35;
    const coveRad = getLakeContourRadius(coveAng) * 0.58 * WORLD_SCALE;
    boat.position.set(Math.cos(coveAng) * coveRad, WATER_Y + 0.04, Math.sin(coveAng) * coveRad);
    boat.rotation.y = 0.65;

    const hullMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 1.02), hullMat);
    hull.castShadow = !isSoftwareGl;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.85, 4), trimMat);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(0.65, 1, 0.65);
    bow.position.set(1.32, 0.04, 0);
    const bench1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.92), trimMat);
    bench1.position.set(-0.25, 0.16, 0);
    const bench2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.92), trimMat);
    bench2.position.set(0.45, 0.16, 0);
    boat.add(hull, bow, bench1, bench2);
    group.add(boat);
  }

  // --- 9. Jumping Fish & Expanding Water Ripple Ring ---
  const jumpFish = new THREE.Group();
  {
    const fBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.65, roughness: 0.25 }),
    );
    fBody.scale.set(1.6, 0.75, 0.55);
    const fTail = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.22, 4),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }),
    );
    fTail.rotation.z = Math.PI / 2;
    fTail.position.x = -0.28;
    jumpFish.add(fBody, fTail);
    jumpFish.visible = false;
    group.add(jumpFish);
  }
  const jumpSplashMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const jumpSplash = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.36, 20), jumpSplashMat);
  jumpSplash.rotation.x = -Math.PI / 2;
  jumpSplash.position.y = WATER_Y + 0.03;
  group.add(jumpSplash);

  // --- 10. Floating Label & Clickable HitProxy ---
  const label = createLabelSprite('Lago · Pesca', {
    bg: 'rgba(14, 116, 144, 0.92)',
    border: '#67E8F9',
    color: '#ECFEFF',
    scale: 0.03,
  });
  label.position.set(
    (LAKE_PIER_TIP.x - LAKE_CENTER.x) * WORLD_SCALE,
    3.9,
    (LAKE_PIER_TIP.y - LAKE_CENTER.y) * WORLD_SCALE,
  );
  group.add(label);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 11.5, 7, 16),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(0, 2.2, 0);
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'lake' };
  group.add(hitProxy);

  const animate = (elapsed: number) => {
    boat.position.y = WATER_Y + 0.04 + Math.sin(elapsed * 1.8) * 0.045;
    boat.rotation.z = Math.sin(elapsed * 1.45) * 0.045;
    boat.rotation.x = Math.cos(elapsed * 1.2) * 0.03;

    foamMat.opacity = 0.28 + Math.sin(elapsed * 2.1) * 0.1;

    for (let i = 0; i < reedTufts.length; i++) {
      reedTufts[i].rotation.z = Math.sin(elapsed * 1.7 + i * 0.7) * 0.07;
      reedTufts[i].rotation.x = Math.cos(elapsed * 1.3 + i * 0.5) * 0.04;
    }

    // Periodic fish arc jump in central cove
    const cycle = (elapsed * 0.24) % 1;
    if (cycle < 0.26) {
      const p = cycle / 0.26;
      const arc = Math.sin(p * Math.PI);
      jumpFish.visible = true;
      jumpFish.position.set(-1.4 + p * 2.4, WATER_Y - 0.12 + arc * 1.25, 0.8);
      jumpFish.rotation.z = (0.5 - p) * 1.4;
      jumpSplashMat.opacity = 0;
    } else if (cycle < 0.52) {
      jumpFish.visible = false;
      const sp = (cycle - 0.26) / 0.26;
      jumpSplash.position.set(1.0, WATER_Y + 0.03, 0.8);
      jumpSplash.scale.setScalar(0.8 + sp * 4.2);
      jumpSplashMat.opacity = (1 - sp) * 0.65;
    } else {
      jumpFish.visible = false;
      jumpSplashMat.opacity = 0;
    }
  };

  return { group, hitProxy, colliders: lakeColliders, animate };
}

// =============================================================================
// PINAR & COTO DE CAZA DE ALCALÁ (Realistic Pine Forest, Cabin & Wildlife)
// =============================================================================

function makeHuntingCabinSignTexture(): THREE.CanvasTexture {
  return makeCustomTex(512, 160, (ctx, w, h) => {
    // Rich aged pine wood plank background with grain
    ctx.fillStyle = '#3B2414';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#27170B';
    ctx.lineWidth = 2.5;
    for (let y = 14; y < h; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y + Math.sin(y * 0.45) * 4);
      ctx.lineTo(w, y + Math.cos(y * 0.45) * 4);
      ctx.stroke();
    }
    // Burnished amber/gold border
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Decorative tree silhouettes
    ctx.font = '32px serif';
    ctx.fillStyle = '#F59E0B';
    ctx.textAlign = 'center';
    ctx.fillText('🌲', 46, 88);
    ctx.fillText('🌲', w - 46, 88);

    // Main header
    ctx.font = '900 38px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FEF3C7';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 8;
    ctx.fillText('COTO DE CAZA', w / 2, 58);

    // Subheader
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FBBF24';
    ctx.fillText('PINAR DE ALCALÁ', w / 2, 110);
  });
}

export interface RealisticForestHandles {
  group: THREE.Group;
  cabinHitProxy: THREE.Mesh;
  forestHitProxy: THREE.Mesh;
  colliders: { cx: number; cy: number; r: number }[];
  animate: (elapsed: number) => void;
}

export function createRealisticForestGroup(
  textures: ProceduralTextures,
  isSoftwareGl = false,
): RealisticForestHandles {
  const forestColliders: { cx: number; cy: number; r: number }[] = [];
  const group = new THREE.Group();
  group.position.set(to3DX(HUNTING_FOREST_CENTER.x), 0, to3DZ(HUNTING_FOREST_CENTER.y));

  const relX = (px: number) => (px - HUNTING_FOREST_CENTER.x) * WORLD_SCALE;
  const relZ = (py: number) => (py - HUNTING_FOREST_CENTER.y) * WORLD_SCALE;

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x4a3424,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.22,
    roughness: 0.92,
  });
  const logMat = new THREE.MeshStandardMaterial({
    color: 0x442c1b,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.18,
    roughness: 0.92,
  });
  const fernMat = new THREE.MeshStandardMaterial({
    color: 0x3d702d,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  // --- 1. Unobstructed Coto de Caza Clearing & Low Split-Rail Fence ---
  // (No obstructing cone pines around the cabin so the hunting reserve stands out cleanly!)
  const fenceGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.92, 6);
  const railGeo = new THREE.BoxGeometry(2.6, 0.09, 0.09);
  const fenceCorners: [number, number][] = [
    [-92, -64],
    [-46, -64],
    [46, -64],
    [92, -64],
    [-92, 64],
    [-46, 64],
    [46, 64],
    [92, 64],
  ];
  for (let i = 0; i < fenceCorners.length; i++) {
    const [fdx, fdy] = fenceCorners[i];
    const mapPx = HUNTING_FOREST_CENTER.x + fdx;
    const mapPy = HUNTING_FOREST_CENTER.y + fdy;
    const gy = getTerrainHeight(mapPx, mapPy);
    const post = new THREE.Mesh(fenceGeo, barkMat);
    post.position.set(fdx * WORLD_SCALE, gy + 0.45, fdy * WORLD_SCALE);
    post.castShadow = !isSoftwareGl;
    group.add(post);

    // Connect outer half-sections cleanly while leaving generous center entrance openings
    if (i % 2 === 0) {
      const midDx = fdx + 23;
      const midGy = getTerrainHeight(HUNTING_FOREST_CENTER.x + midDx, mapPy);
      const topRail = new THREE.Mesh(railGeo, logMat);
      topRail.position.set(midDx * WORLD_SCALE, midGy + 0.72, fdy * WORLD_SCALE);
      const botRail = new THREE.Mesh(railGeo, logMat);
      botRail.position.set(midDx * WORLD_SCALE, midGy + 0.42, fdy * WORLD_SCALE);
      group.add(topRail, botRail);
    }
  }

  // --- 2. Forest Undergrowth (Mossy Rocks, Fallen Logs, Ferns & Mushrooms) ---
  // Mossy granite boulders
  const rockOffsets: [number, number, number][] = [
    [-34, -18, 0.95],
    [28, -20, 1.15],
    [-54, 18, 1.3],
    [48, 22, 1.05],
    [-20, 52, 1.25],
    [32, 54, 0.85],
    [-68, -32, 1.4],
    [64, -38, 1.1],
    [-15, -45, 0.75],
    [18, 25, 0.9],
    [-42, -58, 1.2],
    [45, -62, 1.0],
  ];

  const forestRt = getRealismTextures(textures.townStone.anisotropy || 8);
  const realMossRockMat = new THREE.MeshStandardMaterial({
    color: 0x7c806f,
    map: forestRt.rockAlbedo,
    bumpMap: forestRt.rockBump,
    roughnessMap: forestRt.rockRough,
    bumpScale: 0.26,
    roughness: 0.94,
  });
  for (let i = 0; i < rockOffsets.length; i++) {
    const [rdx, rdy, rScale] = rockOffsets[i];
    const mapPx = HUNTING_FOREST_CENTER.x + rdx;
    const mapPy = HUNTING_FOREST_CENTER.y + rdy;
    const gy = getTerrainHeight(mapPx, mapPy);

    const rock = new THREE.Mesh(
      getStratifiedRockGeometry(i % 5, i % 3 === 0 ? 'flat' : 'boulder'),
      realMossRockMat,
    );
    rock.position.set(rdx * WORLD_SCALE, gy + rScale * 0.18, rdy * WORLD_SCALE);
    rock.rotation.set(((i * 0.19) % 0.28) - 0.14, (i * 1.3) % (Math.PI * 2), ((i * 0.17) % 0.24) - 0.12);
    rock.scale.set(rScale * 0.88, rScale * 0.76, rScale * 0.94);
    rock.castShadow = !isSoftwareGl;
    rock.receiveShadow = true;
    group.add(rock);
    forestColliders.push({
      cx: mapPx,
      cy: mapPy,
      r: Math.max(5, Math.round((rScale * 0.78) / WORLD_SCALE)),
    });
  }

  // Decaying fallen pine logs
  const logOffsets: [number, number, number][] = [
    [-42, -10, 0.8],
    [35, 10, -0.65],
    [-25, 36, 1.2],
    [22, -45, -0.4],
  ];
  for (let i = 0; i < logOffsets.length; i++) {
    const [ldx, ldy, rotY] = logOffsets[i];
    const mapPx = HUNTING_FOREST_CENTER.x + ldx;
    const mapPy = HUNTING_FOREST_CENTER.y + ldy;
    const gy = getTerrainHeight(mapPx, mapPy);

    const fallenLog = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.7, 7), logMat);
    fallenLog.rotation.z = Math.PI / 2;
    fallenLog.rotation.y = rotY;
    fallenLog.position.set(ldx * WORLD_SCALE, gy + 0.18, ldy * WORLD_SCALE);
    fallenLog.castShadow = !isSoftwareGl;
    group.add(fallenLog);
  }

  // Wild Fern Tufts
  const fernOffsets: [number, number][] = [
    [-38, -14], [-46, -8], [30, 14], [38, 8],
    [-22, 42], [-28, 48], [24, -40], [18, -48],
    [-50, 24], [44, 28], [-12, -38], [14, 32],
    [-60, -25], [58, -30], [-18, 58], [26, 60],
  ];
  for (let i = 0; i < fernOffsets.length; i++) {
    const [fdx, fdy] = fernOffsets[i];
    const mapPx = HUNTING_FOREST_CENTER.x + fdx;
    const mapPy = HUNTING_FOREST_CENTER.y + fdy;
    const gy = getTerrainHeight(mapPx, mapPy);

    const fern = new THREE.Group();
    fern.position.set(fdx * WORLD_SCALE, gy + 0.08, fdy * WORLD_SCALE);
    for (let f = 0; f < 6; f++) {
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.72), fernMat);
      blade.rotation.y = (f / 6) * Math.PI * 2;
      blade.rotation.x = 0.55;
      blade.position.y = 0.26;
      fern.add(blade);
    }
    group.add(fern);
  }

  // Wild Boletus & Amanita Mushroom Clusters
  const shroomMatRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
  const shroomMatBrown = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.45 });
  const shroomStemMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.6 });
  const shroomOffsets: [number, number, boolean][] = [
    [-40, -12, true],
    [-37, -15, false],
    [33, 12, false],
    [36, 15, true],
    [-23, 38, true],
    [20, -43, false],
    [-52, 21, true],
    [46, 25, false],
  ];
  for (const [sdx, sdy, isRed] of shroomOffsets) {
    const mapPx = HUNTING_FOREST_CENTER.x + sdx;
    const mapPy = HUNTING_FOREST_CENTER.y + sdy;
    const gy = getTerrainHeight(mapPx, mapPy);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.22, 6), shroomStemMat);
    stem.position.set(sdx * WORLD_SCALE, gy + 0.11, sdy * WORLD_SCALE);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
      isRed ? shroomMatRed : shroomMatBrown,
    );
    cap.position.set(sdx * WORLD_SCALE, gy + 0.22, sdy * WORLD_SCALE);
    group.add(stem, cap);
  }

  // --- 3. Cabaña Rústica del Pinar & Puesto de Caza (Rustic Hunting Cabin) ---
  const cabinGroup = new THREE.Group();
  const cabinMapX = HUNTING_CABIN_SPOT.x;
  const cabinMapY = HUNTING_CABIN_SPOT.y;
  const cabinGy = getTerrainHeight(cabinMapX, cabinMapY);
  cabinGroup.position.set(relX(cabinMapX), cabinGy, relZ(cabinMapY));

  // Fieldstone cabin foundation
  const cabinBase = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 0.45, 5.0),
    new THREE.MeshStandardMaterial({
      color: 0x6e6557,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.18,
      roughness: 0.9,
    }),
  );
  cabinBase.position.y = 0.22;
  cabinBase.receiveShadow = true;
  cabinBase.castShadow = !isSoftwareGl;
  cabinGroup.add(cabinBase);

  // Stacked horizontal pine timber walls
  const cabinWalls = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.7, 4.2),
    new THREE.MeshStandardMaterial({
      color: 0x4a3220,
      map: textures.stucco,
      bumpMap: textures.stuccoBump,
      bumpScale: 0.24,
      roughness: 0.88,
    }),
  );
  cabinWalls.position.y = 1.68;
  cabinWalls.castShadow = !isSoftwareGl;
  cabinWalls.receiveShadow = true;
  cabinGroup.add(cabinWalls);

  // Pitched gable timber shingle roof with warm overhanging eaves
  const cabinRoof = new THREE.Mesh(
    createGableRoofGeo(6.4, 1.85, 4.8),
    new THREE.MeshStandardMaterial({
      color: 0x3d2516,
      map: textures.terracotta,
      bumpMap: textures.terracottaBump,
      bumpScale: 0.2,
      roughness: 0.85,
    }),
  );
  cabinRoof.position.set(0, 3.02, 0);
  cabinRoof.castShadow = !isSoftwareGl;
  cabinGroup.add(cabinRoof);

  // Fieldstone Chimney on west side
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 3.8, 0.9),
    new THREE.MeshStandardMaterial({
      color: 0x5a5247,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.22,
      roughness: 0.92,
    }),
  );
  chimney.position.set(-2.55, 2.4, -0.4);
  chimney.castShadow = !isSoftwareGl;
  cabinGroup.add(chimney);

  // Chimney animated smoke particles
  const smokePuffs: THREE.Mesh[] = [];
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const smokeGeo = new THREE.SphereGeometry(0.25, 7, 7);
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(smokeGeo, smokeMat.clone());
    puff.position.set(-2.55, 4.3 + i * 0.45, -0.4);
    cabinGroup.add(puff);
    smokePuffs.push(puff);
  }

  // Covered Porch Veranda (deck, posts, railing)
  const porchDeck = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 0.16, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x614124, roughness: 0.88 }),
  );
  porchDeck.position.set(0, 0.45, 2.7);
  porchDeck.castShadow = !isSoftwareGl;
  cabinGroup.add(porchDeck);

  // Porch roof awning
  const porchAwning = new THREE.Mesh(
    new THREE.BoxGeometry(5.1, 0.14, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x3d2516, roughness: 0.85 }),
  );
  porchAwning.position.set(0, 2.52, 2.7);
  porchAwning.rotation.x = 0.16;
  cabinGroup.add(porchAwning);

  // Porch log posts
  for (const px of [-2.2, 2.2]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 2.25, 8),
      new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.9 }),
    );
    post.position.set(px, 1.45, 3.35);
    post.castShadow = !isSoftwareGl;
    cabinGroup.add(post);
  }

  // Cross railing
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.08, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x5a3e26, roughness: 0.85 }),
  );
  rail.position.set(0, 1.15, 3.35);
  cabinGroup.add(rail);

  // Rustic Timber Door & Stained Glass Window
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 1.9, 0.15),
    new THREE.MeshStandardMaterial({ color: 0x2b1b11, roughness: 0.85 }),
  );
  door.position.set(0, 1.4, 2.12);
  const win = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.85, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    }),
  );
  win.position.set(1.65, 1.85, 2.12);
  cabinGroup.add(door, win);

  // Mounted Golden Stag Antlers above door
  const antlerGroup = new THREE.Group();
  antlerGroup.position.set(0, 2.55, 2.14);
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45, metalness: 0.25 });
  const skullCenter = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 5), antlerMat);
  skullCenter.rotation.x = Math.PI;
  antlerGroup.add(skullCenter);
  for (const side of [-1, 1]) {
    const hornBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.65, 5), antlerMat);
    hornBeam.rotation.z = side * -0.75;
    hornBeam.rotation.x = 0.25;
    hornBeam.position.set(side * 0.25, 0.25, 0.06);
    const tine1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.28, 5), antlerMat);
    tine1.rotation.z = side * -0.35;
    tine1.position.set(side * 0.35, 0.45, 0.08);
    antlerGroup.add(hornBeam, tine1);
  }
  cabinGroup.add(antlerGroup);

  // Stacked firewood logs on porch
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3 - r; c++) {
      const woodLog = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 6), logMat);
      woodLog.rotation.x = Math.PI / 2;
      woodLog.position.set(-1.65 + c * 0.2, 0.58 + r * 0.15, 2.6);
      cabinGroup.add(woodLog);
    }
  }

  // Leaning vintage rifle on porch bench
  const rifle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.035, 1.45, 6),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.6, roughness: 0.35 }),
  );
  rifle.position.set(1.9, 1.05, 2.65);
  rifle.rotation.z = 0.28;
  rifle.rotation.y = 0.22;
  cabinGroup.add(rifle);

  // Warm glowing porch lantern
  const lanternPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.05, 0.45, 6),
    new THREE.MeshStandardMaterial({ color: 0x111827 }),
  );
  lanternPost.position.set(2.2, 2.2, 3.35);
  const lanternGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );
  lanternGlow.position.set(2.2, 2.05, 3.35);
  const lanternLight = new THREE.PointLight(0xf59e0b, 3.2, 8, 1.6);
  lanternLight.position.set(2.2, 2.05, 3.35);
  cabinGroup.add(lanternPost, lanternGlow, lanternLight);

  // Carved wooden signboard
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.1),
    new THREE.MeshBasicMaterial({ map: makeHuntingCabinSignTexture() }),
  );
  signMesh.position.set(0, 3.42, 2.42);
  cabinGroup.add(signMesh);

  // Crisp Floating Nameplate Sprite
  const cabinLabel = createLabelSprite('Pinar · Coto de Caza', {
    bg: 'rgba(43, 83, 41, 0.94)',
    border: '#86EFAC',
    color: '#F0FDF4',
    subText: 'Clic para Cazar',
    subColor: '#FDE047',
    scale: 0.026,
  });
  cabinLabel.position.set(0, 5.2, 2.4);
  cabinGroup.add(cabinLabel);

  // Invisible proxy hit box for clicking directly on the cabin
  const cabinHitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 5.5, 6.4),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  cabinHitProxy.position.y = 2.6;
  cabinHitProxy.layers.set(1);
  cabinHitProxy.userData = { kind: 'hunting_cabin' };
  cabinGroup.add(cabinHitProxy);

  group.add(cabinGroup);

  // --- 4. Animated Wild Boars (Jabalíes Ibéricos) ---
  const boarMat = new THREE.MeshStandardMaterial({ color: 0x271d15, roughness: 0.92 });
  const tuskMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.4 });
  const boarSnoutMat = new THREE.MeshStandardMaterial({ color: 0x422a1d, roughness: 0.85 });

  function createBoarMesh(): {
    root: THREE.Group;
    head: THREE.Group;
    legs: THREE.Mesh[];
  } {
    const root = new THREE.Group();
    // Stout bristle torso
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 7), boarMat);
    body.scale.set(1.4, 0.95, 0.8);
    body.position.y = 0.55;
    body.castShadow = !isSoftwareGl;
    root.add(body);

    // Head with wedge snout and tusks
    const head = new THREE.Group();
    head.position.set(0.65, 0.52, 0);
    const skull = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 6), boarMat);
    skull.rotation.z = -Math.PI / 2;
    head.add(skull);

    const snoutTip = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 6), boarSnoutMat);
    snoutTip.rotation.z = Math.PI / 2;
    snoutTip.position.x = 0.32;
    head.add(snoutTip);

    // Tusks
    for (const side of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.18, 5), tuskMat);
      tusk.rotation.x = side * 0.45;
      tusk.rotation.z = -0.35;
      tusk.position.set(0.2, 0.06, side * 0.14);
      head.add(tusk);
    }
    root.add(head);

    // 4 moving legs
    const legs: THREE.Mesh[] = [];
    const legGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.42, 6);
    const legCoords: [number, number][] = [
      [0.35, 0.22],
      [0.35, -0.22],
      [-0.35, 0.22],
      [-0.35, -0.22],
    ];
    for (const [lx, lz] of legCoords) {
      const leg = new THREE.Mesh(legGeo, boarMat);
      leg.position.set(lx, 0.21, lz);
      root.add(leg);
      legs.push(leg);
    }

    return { root, head, legs };
  }

  const boar1 = createBoarMesh();
  const boar2 = createBoarMesh();
  group.add(boar1.root, boar2.root);

  // --- 5. Animated Iberian Brown Bear (Oso Pardo de la Sierra) ---
  const bearGroup = new THREE.Group();
  const bearMat = new THREE.MeshStandardMaterial({ color: 0x3d2719, roughness: 0.94 });
  const bearNoseMat = new THREE.MeshStandardMaterial({ color: 0x1f1610, roughness: 0.7 });

  // Heavy broad torso
  const bearTorso = new THREE.Mesh(new THREE.SphereGeometry(0.85, 9, 8), bearMat);
  bearTorso.scale.set(1.45, 1.1, 0.95);
  bearTorso.position.y = 0.95;
  bearTorso.castShadow = !isSoftwareGl;
  bearGroup.add(bearTorso);

  // Head and round ears
  const bearHead = new THREE.Group();
  bearHead.position.set(0.95, 1.15, 0);
  const bSkull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 7), bearMat);
  bSkull.scale.set(1.15, 0.95, 0.85);
  const bMuzzle = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.45, 6), bearNoseMat);
  bMuzzle.rotation.z = -Math.PI / 2;
  bMuzzle.position.x = 0.35;
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), bearMat);
    ear.position.set(-0.1, 0.36, side * 0.26);
    bearHead.add(ear);
  }
  bearHead.add(bSkull, bMuzzle);
  bearGroup.add(bearHead);

  // 4 thick paws
  const pawGeo = new THREE.CylinderGeometry(0.15, 0.19, 0.65, 7);
  for (const [px, pz] of [
    [0.55, 0.4],
    [0.55, -0.4],
    [-0.55, 0.42],
    [-0.55, -0.42],
  ]) {
    const paw = new THREE.Mesh(pawGeo, bearMat);
    paw.position.set(px, 0.32, pz);
    paw.castShadow = !isSoftwareGl;
    bearGroup.add(paw);
  }
  group.add(bearGroup);

  // --- 6. Realistic Soaring Raptors & Wood Pigeon Flock (Sistema de Aves del Coto) ---
  const birdsSystem = createHuntingBirdsSystem(isSoftwareGl);
  group.add(birdsSystem.group);

  // --- 7. Large Forest Area HitProxy on Layer 1 ---
  const forestHitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 8.5, 7.5, 16),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  forestHitProxy.position.set(0, 3.2, 0);
  forestHitProxy.layers.set(1);
  forestHitProxy.userData = { kind: 'hunting_forest' };
  group.add(forestHitProxy);

  // --- Animation loop ---
  const animate = (elapsed: number) => {
    // 1. Realistic Soaring Raptors & Wood Pigeon Flock aerodynamics
    birdsSystem.animate(elapsed);

    // 2. Wild Boar 1 (wandering in western glade)
    const b1MapX = HUNTING_FOREST_CENTER.x - 38 + Math.cos(elapsed * 0.45) * 8;
    const b1MapY = HUNTING_FOREST_CENTER.y - 12 + Math.sin(elapsed * 0.45) * 6;
    const b1Gy = getTerrainHeight(b1MapX, b1MapY);
    boar1.root.position.set(relX(b1MapX), b1Gy, relZ(b1MapY));
    boar1.root.rotation.y = -elapsed * 0.45 + Math.PI / 2;
    const b1Walk = Math.sin(elapsed * 5.2);
    for (let l = 0; l < boar1.legs.length; l++) {
      boar1.legs[l].rotation.z = (l % 2 === 0 ? b1Walk : -b1Walk) * 0.28;
    }
    boar1.head.rotation.z = Math.sin(elapsed * 2.8) * 0.12;

    // 3. Wild Boar 2 (rooting by fallen log in eastern glade)
    const b2MapX = HUNTING_FOREST_CENTER.x + 36;
    const b2MapY = HUNTING_FOREST_CENTER.y + 14;
    const b2Gy = getTerrainHeight(b2MapX, b2MapY);
    boar2.root.position.set(relX(b2MapX), b2Gy, relZ(b2MapY));
    boar2.root.rotation.y = 0.85;
    boar2.head.rotation.z = Math.sin(elapsed * 3.5) * 0.22 - 0.15;
    boar2.root.position.y = b2Gy + Math.abs(Math.sin(elapsed * 3.5)) * 0.04;

    // 4. Iberian Brown Bear (pondering in secluded clearing)
    const bearMapX = HUNTING_FOREST_CENTER.x + 8;
    const bearMapY = HUNTING_FOREST_CENTER.y + 52;
    const bearGy = getTerrainHeight(bearMapX, bearMapY);
    bearGroup.position.set(relX(bearMapX), bearGy, relZ(bearMapY));
    bearGroup.rotation.y = Math.PI * 0.85 + Math.sin(elapsed * 0.6) * 0.15;
    bearHead.rotation.y = Math.sin(elapsed * 0.9) * 0.25;
    bearTorso.scale.set(
      1.45 + Math.sin(elapsed * 1.8) * 0.03,
      1.1 + Math.sin(elapsed * 1.8) * 0.02,
      0.95,
    );

    // 5. Chimney smoke particles rising & fading
    for (let p = 0; p < smokePuffs.length; p++) {
      const puff = smokePuffs[p];
      const prog = ((elapsed * 0.8 + p * 0.2) % 1);
      puff.position.y = 4.3 + prog * 1.9;
      puff.position.x = -2.55 + Math.sin(elapsed * 1.5 + p) * 0.18 + prog * 0.35;
      puff.scale.setScalar(0.7 + prog * 1.6);
      (puff.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.42;
    }

    // 6. Porch lantern living flicker
    lanternLight.intensity = 2.8 + Math.sin(elapsed * 12.0) * 0.45;
  };

  return { group, cabinHitProxy, forestHitProxy, colliders: forestColliders, animate };
}

export interface UnderseaTunnelBundle {
  group: THREE.Group;
  animate: (elapsed: number) => void;
  setPlayerInside: (inTunnel: boolean) => void;
}

function makeTunnelSignTexture(
  badge: string,
  title: string,
  subtitle: string,
  accentHex = '#38BDF8',
  bgHex = '#0A2C5C',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  // Badge on left
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(28, 30, 178, 54, 8);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge, 117, 58);

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 224, 58);

  // Divider
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(28, 102, c.width - 56, 4);

  // Subtitle
  ctx.fillStyle = '#BAE6FD';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(subtitle, c.width / 2, 144);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeTunnelConcreteTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Precast off-white ceramic highway tunnel lining with subtle moisture near bottom
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#D4DCE3');
  grad.addColorStop(0.55, '#C4CFD8');
  grad.addColorStop(0.84, '#9BA8B4');
  grad.addColorStop(1, '#5F6C77');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Horizontal tile courses & expansion joints
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 0; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // Subtle vertical seepage streaks
  for (let i = 0; i < 18; i++) {
    const sx = (i * 37) % 512;
    const sg = ctx.createLinearGradient(sx, 0, sx, 256);
    sg.addColorStop(0, 'rgba(51, 65, 85, 0.04)');
    sg.addColorStop(0.8, 'rgba(51, 65, 85, 0.14)');
    sg.addColorStop(1, 'rgba(15, 23, 42, 0.24)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 0, 8 + (i % 6), 256);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(16, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

function makeTunnelAsphaltTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1E232B';
  ctx.fillRect(0, 0, 512, 512);

  // Fine aggregate grain
  for (let i = 0; i < 2600; i++) {
    const gx = (i * 97) % 512;
    const gy = (i * 193) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Slight polished tire tracks across 3 lanes
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  for (const ty of [86, 256, 426]) {
    ctx.fillRect(0, ty - 26, 512, 18);
    ctx.fillRect(0, ty + 8, 512, 18);
  }

  // Solid white outer edge lines (top & bottom -> North & South shoulders)
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 18, 512, 10);
  ctx.fillRect(0, 484, 512, 10);

  // Dashed lane dividers separating 3 lanes
  for (const ly of [170, 342]) {
    for (let x = 24; x < 512; x += 128) {
      ctx.fillRect(x, ly - 4, 68, 8);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(22, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

function makeSpeedLimitTexture(num: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSosTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F97316';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SOS', 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeArchitecturalConcreteTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#C7CCD1';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate tonal variation
  for (let i = 0; i < 3600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 151) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(55,65,81,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Board-formed architectural panel seams & vertical pour lines
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.34)';
  ctx.lineWidth = 2;
  for (let y = 128; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 128; x < 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Recessed formwork tie holes
  ctx.fillStyle = 'rgba(51, 65, 85, 0.45)';
  for (let y = 32; y < 512; y += 64) {
    for (let x = 32; x < 512; x += 64) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle rainwater weathering streaks from top coping
  for (let i = 0; i < 16; i++) {
    const sx = (i * 33 + 11) % 512;
    const g = ctx.createLinearGradient(sx, 0, sx, 240);
    g.addColorStop(0, 'rgba(55, 65, 81, 0.16)');
    g.addColorStop(1, 'rgba(55, 65, 81, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, 0, 10 + (i % 7), 240);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.anisotropy = anisotropy;
  return tex;
}

function makeHazardChevronTexture(): THREE.CanvasTexture {
  // Subtle modern European white/graphite tunnel delineation strip (no loud yellow!)
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 64, 256);
  ctx.fillStyle = '#E2E8F0';
  for (let y = -64; y < 320; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(64, y + 32);
    ctx.lineTo(64, y + 52);
    ctx.lineTo(0, y + 20);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLaneArrowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090D14';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 122);
  ctx.fillStyle = '#22C55E';
  ctx.beginPath();
  ctx.moveTo(50, 22);
  ctx.lineTo(78, 22);
  ctx.lineTo(78, 66);
  ctx.lineTo(100, 66);
  ctx.lineTo(64, 108);
  ctx.lineTo(28, 66);
  ctx.lineTo(50, 66);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCurvedRibbonGeometry(
  pxStart: number,
  pxEnd: number,
  steps: number,
  zOffsetMin: number,
  zOffsetMax: number,
  yOffsetFn: (px: number) => number,
  vFlip = false,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = pxStart + (pxEnd - pxStart) * t;
    const wx = to3DX(px);
    const wy = yOffsetFn(px);
    positions.push(wx, wy, zOffsetMin);
    positions.push(wx, wy, zOffsetMax);
    uvs.push(t, vFlip ? 1 : 0);
    uvs.push(t, vFlip ? 0 : 1);
    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCurvedWallGeometry(
  pxStart: number,
  pxEnd: number,
  steps: number,
  zConst: number,
  yBottomFn: (px: number) => number,
  yTopFn: (px: number) => number,
  flipWinding: boolean,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = pxStart + (pxEnd - pxStart) * t;
    const wx = to3DX(px);
    positions.push(wx, yBottomFn(px), zConst);
    positions.push(wx, yTopFn(px), zConst);
    uvs.push(t, 0);
    uvs.push(t, 1);
    if (i < steps) {
      const a = i * 2;
      if (flipWinding) {
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      } else {
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCurvedVaultGeometry(
  pxStart: number,
  pxEnd: number,
  stepsX: number,
  arcSegs: number,
  radiusZ: number,
  radiusY: number,
  angleStart: number,
  angleEnd: number,
  yCenterFn: (px: number) => number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = arcSegs + 1;
  for (let ix = 0; ix <= stepsX; ix++) {
    const tx = ix / stepsX;
    const px = pxStart + (pxEnd - pxStart) * tx;
    const wx = to3DX(px);
    const yc = yCenterFn(px);
    for (let ia = 0; ia <= arcSegs; ia++) {
      const ta = ia / arcSegs;
      const ang = angleStart + (angleEnd - angleStart) * ta;
      const z = Math.cos(ang) * radiusZ;
      const y = yc + Math.sin(ang) * radiusY;
      positions.push(wx, y, z);
      uvs.push(tx * 12, ta);
    }
  }
  for (let ix = 0; ix < stepsX; ix++) {
    for (let ia = 0; ia < arcSegs; ia++) {
      const a = ix * stride + ia;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, c, d, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Hyperrealistic A-375 Undersea Highway Tunnel connecting Autovía de Alcalá
 * underneath the coastal sand dunes and Atlantic strait to Playa Oeste & Llanura Verde.
 */
export function createUnderseaHighwayTunnel(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): UnderseaTunnelBundle {
  const group = new THREE.Group();
  const zCenter = to3DZ(UNDERSEA_TUNNEL.y);
  group.position.set(0, 0, zCenter);

  const anisotropy = textures.townStone.anisotropy || 8;
  const tunnelConcreteTex = makeTunnelConcreteTexture(anisotropy);
  const tunnelAsphaltTex = makeTunnelAsphaltTexture(anisotropy);
  const archConcreteTex = makeArchitecturalConcreteTexture(anisotropy);
  const chevronHazardTex = makeHazardChevronTexture();
  const speedTex = makeSpeedLimitTexture('100');
  const sosTex = makeSosTexture();

  const {
    eastRampStartX,
    eastPortalX,
    subseaEastX,
    subseaWestX,
    westPortalX,
    westRampEndX,
    westPlazaEndX,
  } = UNDERSEA_TUNNEL;

  // Materials
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: tunnelAsphaltTex,
    roughness: 0.62,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const wallTileMat = new THREE.MeshStandardMaterial({
    map: tunnelConcreteTex,
    roughness: 0.56,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const rawConcreteMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4d8,
    map: archConcreteTex,
    bumpMap: archConcreteTex,
    bumpScale: 0.09,
    roughness: 0.84,
    metalness: 0.04,
  });
  const copingConcreteMat = new THREE.MeshStandardMaterial({
    color: 0xe3e7eb,
    map: archConcreteTex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const darkConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    roughness: 0.9,
  });
  const curbRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.68 });
  const curbWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.68 });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.78,
    roughness: 0.3,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.36,
  });
  const ballastMat = new THREE.MeshStandardMaterial({
    color: 0x47505a,
    roughness: 0.96,
  });
  const skylightGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ledCeilingMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const cyanStripMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const greenExitMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const amberBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 1.25,
    roughness: 0.28,
  });
  const subseaBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  // 1. CONTINUOUS CURVED 3-LANE ROADWAY (eastRampStartX + 4 -> westRampEndX - 2)
  const roadGeo = buildCurvedRibbonGeometry(
    eastRampStartX + 4,
    westRampEndX - 2,
    72,
    -3.35,
    3.35,
    (px) => getUnderseaTunnelRoadY(px) + 0.02,
    false,
  );
  const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Solid structural concrete slab underneath roadway so nothing peeks below
  const subSlabGeo = buildCurvedRibbonGeometry(
    eastRampStartX + 4,
    westRampEndX - 2,
    44,
    -3.95,
    3.95,
    (px) => getUnderseaTunnelRoadY(px) - 0.14,
    false,
  );
  const subSlabMesh = new THREE.Mesh(subSlabGeo, darkConcreteMat);
  group.add(subSlabMesh);

  // 2. SIDE MAINTENANCE WALKWAYS & RETAINING / INTERIOR WALLS
  for (const side of [-1, 1]) {
    const zInner = side * 3.35;
    const zOuter = side * 3.88;
    const walkGeo = buildCurvedRibbonGeometry(
      eastRampStartX + 2,
      westRampEndX - 2,
      56,
      Math.min(zInner, zOuter),
      Math.max(zInner, zOuter),
      (px) => getUnderseaTunnelRoadY(px) + 0.22,
      false,
    );
    const walkMesh = new THREE.Mesh(walkGeo, rawConcreteMat);
    walkMesh.receiveShadow = true;
    group.add(walkMesh);

    // Inner curb face
    const curbWallGeo = buildCurvedWallGeometry(
      eastRampStartX + 2,
      westRampEndX - 2,
      56,
      zInner,
      (px) => getUnderseaTunnelRoadY(px) - 0.04,
      (px) => getUnderseaTunnelRoadY(px) + 0.32,
      side > 0,
    );
    group.add(new THREE.Mesh(curbWallGeo, darkConcreteMat));

    // Curved retaining wing walls on East & West open ramps (taper smoothly down from portal to road level)
    const eastWingGeo = buildCurvedWallGeometry(
      eastRampStartX + 2,
      eastPortalX,
      18,
      zOuter,
      (px) => getUnderseaTunnelRoadY(px) - 0.35,
      (px) => {
        const t = Math.max(0, Math.min(1, (eastRampStartX - px) / (eastRampStartX - eastPortalX)));
        return getUnderseaTunnelRoadY(px) + 0.65 + t * 2.15;
      },
      side > 0,
    );
    const eastWing = new THREE.Mesh(eastWingGeo, rawConcreteMat);
    eastWing.castShadow = !isSoftwareGl;
    eastWing.receiveShadow = true;
    group.add(eastWing);

    const westWingGeo = buildCurvedWallGeometry(
      westPortalX,
      westRampEndX - 2,
      18,
      zOuter,
      (px) => getUnderseaTunnelRoadY(px) - 0.35,
      (px) => {
        const t = Math.max(0, Math.min(1, (px - westRampEndX) / (westPortalX - westRampEndX)));
        return getUnderseaTunnelRoadY(px) + 0.65 + t * 2.15;
      },
      side > 0,
    );
    const westWing = new THREE.Mesh(westWingGeo, rawConcreteMat);
    westWing.castShadow = !isSoftwareGl;
    westWing.receiveShadow = true;
    group.add(westWing);

    // Lower interior waterproof tiled concrete side walls inside the subsea tube
    const tubeWallGeo = buildCurvedWallGeometry(
      eastPortalX,
      westPortalX,
      40,
      zOuter,
      (px) => getUnderseaTunnelRoadY(px) - 0.15,
      (px) => getUnderseaTunnelRoadY(px) + 1.15,
      side > 0,
    );
    group.add(new THREE.Mesh(tubeWallGeo, wallTileMat));

    // Continuous cyan waterline accent LED strip along each inner barrier wall
    const stripGeo = buildCurvedWallGeometry(
      eastPortalX,
      westPortalX,
      36,
      side * 3.31,
      (px) => getUnderseaTunnelRoadY(px) + 0.42,
      (px) => getUnderseaTunnelRoadY(px) + 0.5,
      side > 0,
    );
    group.add(new THREE.Mesh(stripGeo, cyanStripMat));
  }

  // Red & white painted Jersey safety curb blocks along open ramps
  const rampCurbGeo = new THREE.BoxGeometry(0.68, 0.24, 0.16);
  for (let i = 0; i < 12; i++) {
    const pxE = eastRampStartX - i * 8.2;
    const yE = getUnderseaTunnelRoadY(pxE);
    const pxW = westPortalX - 8 - i * 8.2;
    const yW = getUnderseaTunnelRoadY(pxW);
    for (const side of [-1, 1]) {
      const mE = new THREE.Mesh(rampCurbGeo, i % 2 === 0 ? curbRedMat : curbWhiteMat);
      mE.position.set(to3DX(pxE), yE + 0.34, side * 3.44);
      const mW = new THREE.Mesh(rampCurbGeo, i % 2 === 0 ? curbRedMat : curbWhiteMat);
      mW.position.set(to3DX(pxW), yW + 0.34, side * 3.44);
      group.add(mE, mW);
    }
  }

  // 3. SUBSEA IMMERSED-TUBE SKYLIGHT VAULT & STRUCTURAL RIBS
  // Crown stays at subseaFloorY (-2.85) + 0.85 + 1.15 = -0.85, cleanly below lowest wave trough (~ -0.57)!
  const vaultGeo = buildCurvedVaultGeometry(
    eastPortalX,
    westPortalX,
    46,
    14,
    3.92,
    1.15,
    0.12,
    Math.PI - 0.12,
    (px) => getUnderseaTunnelRoadY(px) + 0.85,
  );
  const vaultMesh = new THREE.Mesh(vaultGeo, skylightGlassMat);
  vaultMesh.renderOrder = 2;
  group.add(vaultMesh);

  // Overhead twin continuous warm-white LED ceiling light strips
  for (const ang of [Math.PI * 0.36, Math.PI * 0.64]) {
    const zLed = Math.cos(ang) * 3.55;
    const yOff = 0.85 + Math.sin(ang) * 1.06;
    const ledGeo = buildCurvedRibbonGeometry(
      eastPortalX,
      westPortalX,
      44,
      zLed - 0.08,
      zLed + 0.08,
      (px) => getUnderseaTunnelRoadY(px) + yOff,
      false,
    );
    group.add(new THREE.Mesh(ledGeo, ledCeilingMat));
  }

  // Heavy structural concrete exterior arch ribs, expansion joints & submerged beacons
  const ribGeo = new THREE.TorusGeometry(4.02, 0.22, 8, 22, Math.PI);
  const beaconGeo = new THREE.SphereGeometry(0.16, 10, 8);
  for (let px = eastPortalX - 38; px >= westPortalX + 38; px -= 58) {
    const wx = to3DX(px);
    const ry = getUnderseaTunnelRoadY(px) + 0.82;
    const rib = new THREE.Mesh(ribGeo, rawConcreteMat);
    rib.position.set(wx, ry, 0);
    rib.rotation.y = Math.PI / 2;
    rib.scale.set(1, 0.32, 1);
    group.add(rib);

    // Submerged cyan navigation marker perched on alternate arch crowns under the waves
    if (px < subseaEastX && px > subseaWestX) {
      const marker = new THREE.Mesh(beaconGeo, subseaBeaconMat);
      marker.position.set(wx, ry + 1.42, 0);
      group.add(marker);
    }

    // Seabed concrete/rock ballast footings anchoring the immersed tube onto the ocean floor
    if (px < subseaEastX + 20 && px > subseaWestX - 20) {
      for (const side of [-1, 1]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 1.35), ballastMat);
        foot.position.set(wx, UNDERSEA_TUNNEL.seabedTrenchY + 0.16, side * 4.05);
        group.add(foot);
      }
    }
  }

  // 4. INTERIOR SPINNING JET VENTILATION FANS, SOS NICHES & 100 KM/H SIGNS
  const fanRotors: THREE.Group[] = [];
  const fanPositions = [eastPortalX - 55, (subseaEastX + subseaWestX) * 0.5, westPortalX + 55];
  for (const fx of fanPositions) {
    const fwx = to3DX(fx);
    const fy = getUnderseaTunnelRoadY(fx) + 1.56;
    for (const fz of [-1.45, 1.45]) {
      const housing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.95, 12, 1, true),
        darkSteelMat,
      );
      housing.rotation.z = Math.PI / 2;
      housing.position.set(fwx, fy, fz);
      group.add(housing);

      const rotor = new THREE.Group();
      rotor.position.set(fwx, fy, fz);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.11), steelMat);
        blade.rotation.x = (b * Math.PI) / 2;
        rotor.add(blade);
      }
      group.add(rotor);
      fanRotors.push(rotor);
    }
  }

  // SOS emergency alcove markers & glowing speed limit discs along tunnel interior
  const sosGeo = new THREE.PlaneGeometry(0.75, 0.75);
  const speedGeo = new THREE.CircleGeometry(0.42, 16);
  for (const sx of [eastPortalX - 180, -545, westPortalX + 180]) {
    const swx = to3DX(sx);
    const sy = getUnderseaTunnelRoadY(sx) + 0.92;
    const sosPanel = new THREE.Mesh(sosGeo, new THREE.MeshBasicMaterial({ map: sosTex }));
    sosPanel.position.set(swx, sy, -3.78);
    const exitDot = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.08), greenExitMat);
    exitDot.position.set(swx, sy + 0.55, -3.76);
    group.add(sosPanel, exitDot);

    const speedSign = new THREE.Mesh(speedGeo, new THREE.MeshBasicMaterial({ map: speedTex }));
    speedSign.position.set(swx + 1.4, sy + 0.15, 3.74);
    speedSign.rotation.y = Math.PI;
    group.add(speedSign);
  }

  // 5. ARCHITECTURAL EAST & WEST TUNNEL PORTALS + SCULPTED COASTAL EMBANKMENTS + LOUVER PERGOLAS
  const eastSignTex = makeTunnelSignTexture(
    'A-375',
    'TÚNEL SUBMARINO',
    'PLAYA OESTE · LLANURA VERDE · 100 KM/H',
    '#38BDF8',
    '#0A2C5C',
  );
  const westSignTex = makeTunnelSignTexture(
    'A-375',
    'TÚNEL SUBMARINO',
    'ALCALÁ DE LOS GAZULES · CENTRO · 100 KM/H',
    '#34D399',
    '#0A2C5C',
  );
  const laneArrowTex = makeLaneArrowTexture();

  // Sculpted concrete portal arch ExtrudeGeometry (seamless vaulted opening — zero blocky boxes!)
  const portalShape = new THREE.Shape();
  const halfOuterZ = 5.4;
  const wallTopY = 4.35;
  portalShape.moveTo(-halfOuterZ, -0.3);
  portalShape.lineTo(-halfOuterZ, wallTopY);
  portalShape.lineTo(halfOuterZ, wallTopY);
  portalShape.lineTo(halfOuterZ, -0.3);
  portalShape.lineTo(3.85, -0.3);
  portalShape.lineTo(3.85, 1.05);
  // Crisp elliptical arch cutout matching exact tunnel skylight vault
  portalShape.absellipse(0, 1.05, 3.85, 1.88, 0, Math.PI, false, 0);
  portalShape.lineTo(-3.85, -0.3);
  portalShape.closePath();

  const portalExtrudeGeo = new THREE.ExtrudeGeometry(portalShape, {
    depth: 1.55,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 2,
    curveSegments: 24,
  });
  // Center extrusion depth along local X and align arch width along local Z
  portalExtrudeGeo.translate(0, 0, -0.775);
  portalExtrudeGeo.rotateY(Math.PI / 2);

  // Recessed darker acoustic concrete inner arch collar (voussoir ring framing the tunnel mouth)
  const collarShape = new THREE.Shape();
  collarShape.moveTo(-4.18, -0.2);
  collarShape.lineTo(-4.18, 1.05);
  collarShape.absellipse(0, 1.05, 4.18, 2.22, Math.PI, 0, true, 0);
  collarShape.lineTo(4.18, -0.2);
  collarShape.lineTo(3.82, -0.2);
  collarShape.lineTo(3.82, 1.05);
  collarShape.absellipse(0, 1.05, 3.82, 1.84, 0, Math.PI, false, 0);
  collarShape.lineTo(-3.82, -0.2);
  collarShape.closePath();
  const collarGeo = new THREE.ExtrudeGeometry(collarShape, {
    depth: 1.9,
    bevelEnabled: false,
    curveSegments: 24,
  });
  collarGeo.translate(0, 0, -0.95);
  collarGeo.rotateY(Math.PI / 2);

  const grateGeo = new THREE.BoxGeometry(0.42, 0.03, 6.72);
  const hazardGeo = new THREE.PlaneGeometry(0.28, 1.38);
  const hazardMat = new THREE.MeshBasicMaterial({ map: chevronHazardTex, side: THREE.DoubleSide });
  const arrowGeo = new THREE.PlaneGeometry(0.76, 0.76);
  const arrowMat = new THREE.MeshBasicMaterial({ map: laneArrowTex });

  const buildPortalAndDune = (
    portalPx: number,
    facingEast: boolean,
    signTex: THREE.CanvasTexture,
  ) => {
    const pwx = to3DX(portalPx);
    const pyRoad = getUnderseaTunnelRoadY(portalPx);
    const dir = facingEast ? 1 : -1;

    const pGroup = new THREE.Group();
    pGroup.position.set(pwx, pyRoad, 0);

    // 1. Extruded vaulted reinforced-concrete portal headwall + acoustic inner arch collar
    const headwall = new THREE.Mesh(portalExtrudeGeo, rawConcreteMat);
    headwall.castShadow = !isSoftwareGl;
    headwall.receiveShadow = true;
    pGroup.add(headwall);

    const archCollar = new THREE.Mesh(collarGeo, darkConcreteMat);
    archCollar.position.x = dir * 0.08;
    pGroup.add(archCollar);

    // Architectural stepped concrete coping cornice across top parapet
    const coping = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.32, 11.45), copingConcreteMat);
    coping.position.set(0, 4.48, 0);
    coping.castShadow = !isSoftwareGl;
    coping.receiveShadow = true;
    pGroup.add(coping);

    // Stainless steel parapet safety guardrail across the top deck above the tunnel entrance
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 10.6), steelMat);
    topRail.position.set(dir * 0.85, 5.12, 0);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 10.6), steelMat);
    midRail.position.set(dir * 0.85, 4.86, 0);
    pGroup.add(topRail, midRail);
    for (let pz = -5.0; pz <= 5.0; pz += 1.25) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.08), steelMat);
      post.position.set(dir * 0.85, 4.88, pz);
      pGroup.add(post);
    }

    // Vertical architectural pilasters & flared hazard wing-wall noses flanking the archway
    for (const side of [-1, 1]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(1.96, 4.35, 0.72), copingConcreteMat);
      pilaster.position.set(0, 2.08, side * 4.95);
      pilaster.castShadow = !isSoftwareGl;
      pilaster.receiveShadow = true;
      pGroup.add(pilaster);

      // Clean sloped buttress wall joining seamlessly with curved ramp wing wall
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.65, 0.64), rawConcreteMat);
      buttress.position.set(dir * 2.0, 1.18, side * 4.18);
      buttress.rotation.z = dir * -0.44;
      buttress.castShadow = !isSoftwareGl;
      buttress.receiveShadow = true;
      pGroup.add(buttress);

      // Galvanized handrail crowning the sloped wing wall
      const wingRail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.07, 0.07), steelMat);
      wingRail.position.set(dir * 2.05, 2.55, side * 4.18);
      wingRail.rotation.z = dir * -0.44;
      pGroup.add(wingRail);

      // Slim subtle modern European white/graphite reflective edge marker strip
      const hazard = new THREE.Mesh(hazardGeo, hazardMat);
      hazard.position.set(dir * 0.96, 1.18, side * 4.08);
      hazard.rotation.y = facingEast ? Math.PI / 2 : -Math.PI / 2;
      pGroup.add(hazard);

      // Sleek recessed flush LED marker pod inside dark steel housing
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), darkSteelMat);
      pod.position.set(dir * 0.96, 3.22, side * 3.85);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), amberBeaconMat);
      lens.position.set(dir * 1.1, 3.22, side * 3.85);
      lens.rotation.y = facingEast ? Math.PI / 2 : -Math.PI / 2;
      pGroup.add(pod, lens);
    }

    // 2. Overhead Spanish blue highway sign + 3 glowing green lane-control arrows (↓)
    const signBacking = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.22, 5.8), darkSteelMat);
    signBacking.position.set(dir * 0.98, 3.68, 0);
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.12),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    signFace.position.set(dir * 1.09, 3.68, 0);
    signFace.rotation.y = facingEast ? Math.PI / 2 : -Math.PI / 2;
    pGroup.add(signBacking, signFace);

    // 3 individual electronic lane matrix arrows mounted directly above the 3 lanes
    for (const lz of [-2.05, 0, 2.05]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.84, 0.84), darkSteelMat);
      box.position.set(dir * 1.0, 2.52, lz);
      const arrow = new THREE.Mesh(arrowGeo, arrowMat);
      arrow.position.set(dir * 1.1, 2.52, lz);
      arrow.rotation.y = facingEast ? Math.PI / 2 : -Math.PI / 2;
      pGroup.add(box, arrow);
    }

    // Steel transverse drainage trench grating right at portal entrance threshold
    const grate = new THREE.Mesh(grateGeo, darkSteelMat);
    grate.position.set(dir * 1.05, 0.025, 0);
    pGroup.add(grate);
    for (let gz = -3.1; gz <= 3.1; gz += 0.4) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.036, 0.05), steelMat);
      bar.position.set(dir * 1.05, 0.026, gz);
      pGroup.add(bar);
    }

    // 3. Solid 3D reinforced-concrete side abutments & cut-and-cover roof slab (no flat sheets!)
    for (const side of [-1, 1]) {
      const abutmentPier = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 5.8, 1.35),
        rawConcreteMat,
      );
      abutmentPier.position.set(dir * -1.45, 1.48, side * 4.78);
      abutmentPier.castShadow = !isSoftwareGl;
      abutmentPier.receiveShadow = true;
      pGroup.add(abutmentPier);

      const abutmentCap = new THREE.Mesh(
        new THREE.BoxGeometry(4.0, 0.28, 1.55),
        copingConcreteMat,
      );
      abutmentCap.position.set(dir * -1.45, 4.46, side * 4.78);
      abutmentCap.castShadow = !isSoftwareGl;
      abutmentCap.receiveShadow = true;
      pGroup.add(abutmentCap);

      const outerCheekWall = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 3.6, 1.1),
        rawConcreteMat,
      );
      outerCheekWall.position.set(dir * -0.4, 0.35, side * 5.88);
      outerCheekWall.castShadow = !isSoftwareGl;
      outerCheekWall.receiveShadow = true;
      pGroup.add(outerCheekWall);

      const cheekCap = new THREE.Mesh(
        new THREE.BoxGeometry(4.76, 0.22, 1.24),
        copingConcreteMat,
      );
      cheekCap.position.set(dir * -0.4, 2.22, side * 5.88);
      cheekCap.receiveShadow = true;
      pGroup.add(cheekCap);
    }

    // Thick solid 3D concrete roof deck slab strictly above arch opening (keeps roadway 100% clear)
    const roofDeck = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.32, 10.9),
      rawConcreteMat,
    );
    roofDeck.position.set(dir * -2.15, 3.72, 0);
    roofDeck.castShadow = !isSoftwareGl;
    roofDeck.receiveShadow = true;
    pGroup.add(roofDeck);

    const rearCoping = new THREE.Mesh(
      new THREE.BoxGeometry(3.85, 0.28, 11.2),
      copingConcreteMat,
    );
    rearCoping.position.set(dir * -2.15, 4.46, 0);
    rearCoping.receiveShadow = true;
    pGroup.add(rearCoping);

    // 4. Architectural steel transition louver pergola spanning the open descending/ascending ramp
    const pergolaEndPx = portalPx + dir * 88;
    for (const side of [-1, 1]) {
      const girderGeo = buildCurvedWallGeometry(
        portalPx + dir * 4,
        pergolaEndPx,
        10,
        side * 3.92,
        (px) => getUnderseaTunnelRoadY(px) - pyRoad + 2.52,
        (px) => getUnderseaTunnelRoadY(px) - pyRoad + 2.86,
        side > 0,
      );
      const girder = new THREE.Mesh(girderGeo, darkSteelMat);
      girder.position.x = -pwx;
      pGroup.add(girder);

      // Continuous transition LED strip tucked inside each pergola steel beam
      const pLedGeo = buildCurvedWallGeometry(
        portalPx + dir * 4,
        pergolaEndPx,
        10,
        side * 3.74,
        (px) => getUnderseaTunnelRoadY(px) - pyRoad + 2.58,
        (px) => getUnderseaTunnelRoadY(px) - pyRoad + 2.66,
        side > 0,
      );
      const pLed = new THREE.Mesh(pLedGeo, ledCeilingMat);
      pLed.position.x = -pwx;
      pGroup.add(pLed);
    }

    // 14 angled aluminum daylight-adaptation louver blades casting real rhythmic shadows
    for (let li = 1; li <= 14; li++) {
      const lpx = portalPx + dir * (li * 6.0);
      const lwx = to3DX(lpx) - pwx;
      const ly = getUnderseaTunnelRoadY(lpx) - pyRoad + 2.7;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 7.92), steelMat);
      slat.position.set(lwx, ly, 0);
      slat.rotation.z = dir * 0.28;
      slat.castShadow = !isSoftwareGl;
      pGroup.add(slat);
    }

    // Tall curved galvanized highway street light poles lining the outer ramp approach
    for (const li of [18, 46, 74, 98]) {
      const lpx = portalPx + dir * li;
      const lwx = to3DX(lpx) - pwx;
      const ly = getUnderseaTunnelRoadY(lpx) - pyRoad;
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.85, 8), steelMat);
        pole.position.set(lwx, ly + 2.0, side * 4.28);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.15), steelMat);
        arm.position.set(lwx, ly + 3.88, side * 3.74);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.2), ledCeilingMat);
        lamp.position.set(lwx, ly + 3.82, side * 3.24);
        pGroup.add(pole, arm, lamp);
      }
    }

    group.add(pGroup);
  };

  buildPortalAndDune(eastPortalX, true, eastSignTex);
  buildPortalAndDune(westPortalX, false, westSignTex);

  // 6. WEST EXIT ARRIVAL HIGHWAY & LANDSCAPED ROUNDABOUT (Opening onto Llanura Verde del Oeste!)
  const rtWest = getRealismTextures(anisotropy);
  const westAsphaltSet = getAsphaltRoadTextures(anisotropy);
  const exitApronMap = westAsphaltSet.apronAlbedo.clone();
  exitApronMap.colorSpace = THREE.SRGBColorSpace;
  exitApronMap.repeat.set(3.5, 3.5);
  exitApronMap.anisotropy = anisotropy;
  exitApronMap.needsUpdate = true;
  const exitApronBump = westAsphaltSet.bump.clone();
  exitApronBump.repeat.set(3.5, 3.5);
  exitApronBump.anisotropy = anisotropy;
  exitApronBump.needsUpdate = true;

  const exitAsphaltMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4dc,
    map: exitApronMap,
    bumpMap: exitApronBump,
    bumpScale: 0.08,
    roughness: 0.84,
    metalness: 0.05,
  });
  const rbGrassMap = rtWest.grassAlbedo.clone();
  rbGrassMap.colorSpace = THREE.SRGBColorSpace;
  rbGrassMap.repeat.set(2.4, 2.4);
  rbGrassMap.anisotropy = anisotropy;
  rbGrassMap.needsUpdate = true;
  const rbGrassBump = rtWest.grassBump.clone();
  rbGrassBump.repeat.set(2.4, 2.4);
  rbGrassBump.anisotropy = anisotropy;
  rbGrassBump.needsUpdate = true;

  const plazaBaseY = 0.49;

  // Connecting 3-lane boulevard from westRampEndX (-1110) to roundabout center (-1215)
  const westRoadLen = (westRampEndX - -1215) * WORLD_SCALE;
  const westRoadMidX = to3DX((westRampEndX + -1215) * 0.5);
  const westRoadBed = new THREE.Mesh(
    new THREE.BoxGeometry(westRoadLen + 1.0, 0.28, 7.8),
    rawConcreteMat,
  );
  westRoadBed.position.set(westRoadMidX, plazaBaseY - 0.16, 0);
  const westRoadTop = new THREE.Mesh(
    new THREE.BoxGeometry(westRoadLen + 1.0, 0.08, 6.7),
    exitAsphaltMat,
  );
  westRoadTop.position.set(westRoadMidX, plazaBaseY - 0.02, 0);
  westRoadTop.receiveShadow = true;
  group.add(westRoadBed, westRoadTop);

  // White shoulder stripes & dashed lane markers on West arrival highway
  for (const sz of [-3.05, 3.05]) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(westRoadLen + 0.4, 0.02, 0.12),
      curbWhiteMat,
    );
    stripe.position.set(westRoadMidX, plazaBaseY + 0.028, sz);
    group.add(stripe);
  }
  for (const lz of [-1.02, 1.02]) {
    for (let dx = -3.0; dx <= 3.0; dx += 1.6) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.02, 0.11), curbWhiteMat);
      dash.position.set(westRoadMidX + dx, plazaBaseY + 0.028, lz);
      group.add(dash);
    }
  }

  // Circular paved roundabout welcoming drivers onto the vast western green plain
  const rbCenterX = to3DX(-1215);
  const rbExitAsphaltMat = exitAsphaltMat.clone();
  rbExitAsphaltMat.polygonOffset = true;
  rbExitAsphaltMat.polygonOffsetFactor = -1;
  rbExitAsphaltMat.polygonOffsetUnits = -1;
  const rbOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.6, 0.34, 40),
    rbExitAsphaltMat,
  );
  rbOuter.position.set(rbCenterX, plazaBaseY - 0.114, 0);
  rbOuter.receiveShadow = true;

  // Segmented outer granite kerb leaving clean openings: East (tunnel), West (Jerez) & North (El Bosque Perdido)
  const rbCurbGroup = new THREE.Group();
  rbCurbGroup.position.set(rbCenterX, plazaBaseY + 0.02, 0);
  const rbCurbArcs: [number, number][] = [
    [0.48, Math.PI - 0.96],                // South arc
    [Math.PI + 0.48, Math.PI * 0.5 - 0.98], // North-West arc
    [Math.PI * 1.5 + 0.50, Math.PI * 0.5 - 0.98], // North-East arc
  ];
  for (const [startAng, arcLen] of rbCurbArcs) {
    const seg = new THREE.Mesh(
      new THREE.TorusGeometry(7.25, 0.22, 8, 24, arcLen),
      rawConcreteMat,
    );
    seg.rotation.x = Math.PI / 2;
    seg.rotation.z = startAng;
    rbCurbGroup.add(seg);
  }

  const rbIslandGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.4, 0.38, 32),
    new THREE.MeshStandardMaterial({
      color: 0x5c8c3d,
      map: rbGrassMap,
      bumpMap: rbGrassBump,
      bumpScale: 0.14,
      roughness: 0.92,
    }),
  );
  rbIslandGrass.position.set(rbCenterX, plazaBaseY + 0.04, 0);
  rbIslandGrass.receiveShadow = true;

  const rbIslandRim = new THREE.Mesh(
    new THREE.TorusGeometry(3.28, 0.16, 8, 32),
    copingConcreteMat,
  );
  rbIslandRim.rotation.x = Math.PI / 2;
  rbIslandRim.position.set(rbCenterX, plazaBaseY + 0.16, 0);

  // Textured stone plinth + realistic Mediterranean palm monument in the center of the roundabout
  const rbPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.15, 0.42, 16),
    rawConcreteMat,
  );
  rbPlinth.position.set(rbCenterX, plazaBaseY + 0.34, 0);
  const rbPalmTree = createRealisticTreeGroup(
    [{ x: -1215, y: UNDERSEA_TUNNEL.y, r: 24, kind: 'palm' }],
    () => plazaBaseY + 0.48,
    to3DX,
    (py) => to3DZ(py - UNDERSEA_TUNNEL.y),
    anisotropy,
  );
  group.add(rbOuter, rbCurbGroup, rbIslandGrass, rbIslandRim, rbPlinth, rbPalmTree.group);

  // West Welcome Signpost positioned cleanly on road shoulder pointing straight into Jerez de la Frontera
  const westWelcomeTex = makeTunnelSignTexture(
    'A-375 · OESTE',
    'JEREZ DE LA FRONTERA',
    'CATEDRAL · PLAZA DEL ARENAL · BODEGAS · ÁREA SUR',
    '#FBBF24',
    '#0A2C5C',
  );
  const signG = new THREE.Group();
  signG.position.set(to3DX(westPlazaEndX - 18), plazaBaseY, -5.6);
  for (const sz of [-1.8, 1.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 8), darkSteelMat);
    post.position.set(0, 1.8, sz);
    signG.add(post);
  }
  const wb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 4.4), darkSteelMat);
  wb.position.set(0, 3.5, 0);
  const wf = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 1.24),
    new THREE.MeshBasicMaterial({ map: westWelcomeTex }),
  );
  wf.position.set(0.1, 3.5, 0);
  wf.rotation.y = Math.PI / 2;
  const wfBack = wf.clone();
  wfBack.position.set(-0.1, 3.5, 0);
  wfBack.rotation.y = -Math.PI / 2;
  signG.add(wb, wf, wfBack);
  group.add(signG);

  // Smooth skylight opacity transition when driving inside
  const baseOpacity = isSoftwareGl ? 0.38 : 0.42;
  let targetOpacity = baseOpacity;
  let currentOpacity = baseOpacity;

  const setPlayerInside = (inTunnel: boolean) => {
    targetOpacity = inTunnel ? 0.08 : baseOpacity;
  };

  const animate = (elapsed: number) => {
    for (let i = 0; i < fanRotors.length; i++) {
      fanRotors[i].rotation.x = elapsed * 10.5 + i * 1.4;
    }
    const pulse = 1.3 + Math.sin(elapsed * 4.2) * 0.85;
    amberBeaconMat.emissiveIntensity = pulse;
    subseaBeaconMat.emissiveIntensity = 1.45 + Math.cos(elapsed * 2.8) * 0.65;

    if (Math.abs(currentOpacity - targetOpacity) > 0.005) {
      currentOpacity += (targetOpacity - currentOpacity) * 0.09;
      skylightGlassMat.opacity = currentOpacity;
    }
  };

  return { group, animate, setPlayerInside };
}


