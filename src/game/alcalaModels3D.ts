import * as THREE from 'three';
import {
  FAIRGROUND_SPOT,
  getLakeContourRadius,
  getLakeNormalizedDist,
  HUNTING_CABIN_SPOT,
  HUNTING_FOREST_CENTER,
  LAKE_CENTER,
  LAKE_PIER_ANGLE,
  LAKE_PIER_LAND,
  LAKE_PIER_TIP,
  LANDMARKS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../shared/constants.ts';
import { PLATFORMER_PORTAL } from '../shared/platformer.ts';
import type { CarBodyStyle, CarWheelStyle, PropertyInfo } from '../shared/types.ts';
import { createLabelSprite, type ProceduralTextures } from './threeShared.ts';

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

export function getTerrainHeight(px: number, py: number): number {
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

  // Outer surrounding Andalusian sierra hills beyond playable borders
  const marginX = Math.max(0, 45 - px, px - (WORLD_WIDTH - 45));
  const marginY = Math.max(0, 45 - py, py - (WORLD_HEIGHT - 45));
  const edge = Math.hypot(marginX, marginY);
  if (edge > 0) {
    const wave =
      0.8 + 0.25 * Math.sin(px * 0.008 + py * 0.006) + 0.15 * Math.cos(px * 0.014 - py * 0.011);
    h += Math.min(11.5, (edge / 260) * 6.2 * wave);
  }
  return h;
}

export function createTerrainMesh(textures: ProceduralTextures): THREE.Mesh {
  const minX = -520;
  const maxX = WORLD_WIDTH + 520;
  const minY = -520;
  const maxY = WORLD_HEIGHT + 520;
  const spanX = (maxX - minX) * WORLD_SCALE;
  const spanZ = (maxY - minY) * WORLD_SCALE;
  const segX = 160;
  const segZ = 120;

  const geo = new THREE.PlaneGeometry(spanX, spanZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color('#6E8E4D');
  const cNatural = new THREE.Color('#476A36');
  const cPrado = new THREE.Color('#5A9342');
  const cAfueras = new THREE.Color('#8E9655');
  const cSierra = new THREE.Color('#4F6E3B');
  const cTownStone = new THREE.Color('#9F9687');
  const cBlancaStone = new THREE.Color('#BAC4CA');
  const cLakeMud = new THREE.Color('#344E41');
  const cLakeSand = new THREE.Color('#948466');
  const cPineNeedles = new THREE.Color('#2E4426');
  const cForestSoil = new THREE.Color('#4E3D2A');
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
        Math.max(0, 60 - px, px - (WORLD_WIDTH - 60)),
        Math.max(0, 60 - py, py - (WORLD_HEIGHT - 60)),
      ) / 280,
    );

    if (wNat > 0.04) tmp.lerp(cNatural, Math.min(1, wNat * 1.15));
    if (wPrado > 0.04) tmp.lerp(cPrado, Math.min(1, wPrado * 1.15));
    if (wAfueras > 0.04) tmp.lerp(cAfueras, Math.min(1, wAfueras * 0.88));
    if (edgeOut > 0.02) tmp.lerp(cSierra, edgeOut * 0.85);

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

    // Blend organic lake shoreline & wet pebbles
    const lakeNorm = getLakeNormalizedDist(px, py);
    if (lakeNorm < 1.18) {
      const bankWeight = lakeNorm < 0.92 ? 0.85 : Math.max(0, 1 - (lakeNorm - 0.92) / 0.26);
      tmp.lerp(lakeNorm < 0.92 ? cLakeMud : cLakeSand, Math.min(1, bankWeight * 0.9));
    }

    // Blend rich pine needle carpet & woodland loam for Pinar de Caza
    const wForest = gauss(px, py, HUNTING_FOREST_CENTER.x, HUNTING_FOREST_CENTER.y, 158, 112);
    if (wForest > 0.04) {
      const soilBlend = gauss(px, py, HUNTING_CABIN_SPOT.x, HUNTING_CABIN_SPOT.y, 45, 35);
      tmp.lerp(soilBlend > 0.3 ? cForestSoil : cPineNeedles, Math.min(0.88, wForest * 1.1));
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
    map: textures.meadow,
    bumpMap: textures.meadowBump,
    bumpScale: 0.22,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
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

  // Map grid coordinates onto a rounded-rectangle perimeter so every corner & hill slope hugs terrain cleanly
  const mapPoint = (uNorm: number, vNorm: number): [number, number] => {
    const xRaw = uNorm * halfW;
    const yRaw = vNorm * halfH;
    const innerW = Math.max(10, halfW - cornerRadius);
    const innerH = Math.max(10, halfH - cornerRadius);
    const ax = Math.abs(xRaw);
    const ay = Math.abs(yRaw);
    if (ax <= innerW || ay <= innerH) {
      return [cx + xRaw, cy + yRaw];
    }
    const dx = ax - innerW;
    const dy = ay - innerH;
    const d = Math.hypot(dx, dy) || 1;
    const scale = Math.min(1, cornerRadius / d);
    return [
      cx + Math.sign(xRaw) * (innerW + dx * scale),
      cy + Math.sign(yRaw) * (innerH + dy * scale),
    ];
  };

  for (let iy = 0; iy <= segY; iy++) {
    const vNorm = (iy / segY) * 2 - 1;
    for (let ix = 0; ix <= segX; ix++) {
      const uNorm = (ix / segX) * 2 - 1;
      const [px, py] = mapPoint(uNorm, vNorm);
      const wx = to3DX(px);
      const wz = to3DZ(py);
      const wy = getTerrainHeight(px, py) + yLift;
      positions.push(wx, wy, wz);
      uvs.push(wx / 17.5, wz / 17.5);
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
  topGeo.setIndex(indices);
  topGeo.computeVertexNormals();

  const topMat = new THREE.MeshStandardMaterial({
    color: tintHex,
    map: textures.townStone,
    bumpMap: textures.townStoneBump,
    bumpScale: 0.14,
    roughness: 0.86,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = true;
  group.add(topMesh);

  // Build raised stone curb skirt around the rounded-rectangle boundary
  const perimeter: [number, number][] = [];
  for (let ix = 0; ix <= segX; ix++) perimeter.push(mapPoint((ix / segX) * 2 - 1, -1));
  for (let iy = 1; iy <= segY; iy++) perimeter.push(mapPoint(1, (iy / segY) * 2 - 1));
  for (let ix = segX - 1; ix >= 0; ix--) perimeter.push(mapPoint((ix / segX) * 2 - 1, 1));
  for (let iy = segY - 1; iy >= 0; iy--) perimeter.push(mapPoint(-1, (iy / segY) * 2 - 1));

  const skirtPos: number[] = [];
  const skirtIdx: number[] = [];
  for (let i = 0; i < perimeter.length; i++) {
    const [px, py] = perimeter[i];
    const wx = to3DX(px);
    const wz = to3DZ(py);
    const wyTop = getTerrainHeight(px, py) + yLift + 0.03;
    const wyBot = wyTop - 0.34;
    skirtPos.push(wx, wyTop, wz);
    skirtPos.push(wx, wyBot, wz);
    if (i < perimeter.length - 1) {
      const b = i * 2;
      skirtIdx.push(b, b + 1, b + 2);
      skirtIdx.push(b + 1, b + 3, b + 2);
    }
  }
  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeo.setIndex(skirtIdx);
  skirtGeo.computeVertexNormals();
  const skirtMesh = new THREE.Mesh(
    skirtGeo,
    new THREE.MeshStandardMaterial({ color: curbHex, roughness: 0.9, side: THREE.DoubleSide }),
  );
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);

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
  const sampled: [number, number][] = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(2, Math.ceil(dist / 24));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      sampled.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  }
  sampled.push(pts[pts.length - 1]);

  const buildStrip = (
    halfW3D: number,
    color: string,
    yOffset: number,
    mapTex?: THREE.Texture,
    bumpTex?: THREE.Texture,
  ) => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let accumDist = 0;

    for (let i = 0; i < sampled.length; i++) {
      const [px, py] = sampled[i];
      if (i > 0) {
        accumDist += Math.hypot(px - sampled[i - 1][0], py - sampled[i - 1][1]) * WORLD_SCALE;
      }
      const prev = sampled[Math.max(0, i - 1)];
      const next = sampled[Math.min(sampled.length - 1, i + 1)];
      const tx = next[0] - prev[0];
      const ty = next[1] - prev[1];
      const len = Math.hypot(tx, ty) || 1;
      const nx = (-ty / len) * halfW3D;
      const nz = (tx / len) * halfW3D;

      const cx = to3DX(px);
      const cz = to3DZ(py);
      const cy = getTerrainHeight(px, py) + yOffset;

      positions.push(cx - nx, cy, cz - nz);
      positions.push(cx + nx, cy, cz + nz);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, accumDist / 16);
      uvs.push(0.28, accumDist / 16);

      if (i < sampled.length - 1) {
        const base = i * 2;
        indices.push(base, base + 2, base + 1);
        indices.push(base + 1, base + 2, base + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const mat = new THREE.MeshStandardMaterial({
      color,
      map: mapTex ?? null,
      bumpMap: bumpTex ?? null,
      bumpScale: bumpTex ? 0.14 : 0,
      roughness: 0.88,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  };

  const halfRoad = (widthPx * WORLD_SCALE) / 2;
  group.add(buildStrip(halfRoad + 0.24, '#8F8574', yBias));
  group.add(buildStrip(halfRoad, colorHex, yBias + 0.035, stoneTexture, stoneBumpTexture));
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
  const group = new THREE.Group();
  const w = wPx * WORLD_SCALE;
  const d = hPx * WORLD_SCALE;
  const gy = getTerrainHeight(px, py);

  const borderMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.55, 0.24, d + 0.55),
    new THREE.MeshStandardMaterial({ color: borderHex, roughness: 0.85 }),
  );
  borderMesh.position.set(to3DX(px), gy + 0.11, to3DZ(py));
  borderMesh.receiveShadow = true;

  const topMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.24, d),
    new THREE.MeshStandardMaterial({
      color: fillHex,
      map: textures.townStone,
      bumpMap: textures.townStoneBump,
      bumpScale: 0.14,
      roughness: 0.84,
    }),
  );
  topMesh.position.set(to3DX(px), gy + 0.16, to3DZ(py));
  topMesh.receiveShadow = true;

  group.add(borderMesh, topMesh);
  return group;
}

export function createAlamedaFountain(textures: ProceduralTextures): {
  group: THREE.Group;
  waterRing: THREE.Mesh;
} {
  const group = new THREE.Group();
  const px = 955;
  const py = 632;
  group.position.set(to3DX(px), getTerrainHeight(px, py) + 0.22, to3DZ(py));

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc3, roughness: 0.72 });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.45, 24), stoneMat);
  rim.position.y = 0.22;
  rim.castShadow = true;
  rim.receiveShadow = true;

  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(1.42, 1.42, 0.36, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0x1ea7e8,
      map: textures.water,
      bumpMap: textures.waterBump,
      bumpScale: 0.09,
      roughness: 0.06,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.95,
    }),
  );
  water.position.y = 0.28;

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.15, 14), stoneMat);
  pillar.position.y = 0.75;
  pillar.castShadow = true;

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.32, 0.26, 18), stoneMat);
  bowl.position.y = 1.25;
  bowl.castShadow = true;

  const waterRing = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.52, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  waterRing.rotation.x = -Math.PI / 2;
  waterRing.position.y = 0.48;

  group.add(rim, water, pillar, bowl, waterRing);
  return { group, waterRing };
}

export function createMurallasAndPasture(): THREE.Group {
  const group = new THREE.Group();
  const wallPts: [number, number][] = [
    [260, 290],
    [340, 385],
    [525, 425],
    [630, 325],
  ];
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xc8b594, roughness: 0.88 });
  const merlonMat = new THREE.MeshStandardMaterial({ color: 0xdfd1b8, roughness: 0.82 });

  for (let i = 0; i < wallPts.length - 1; i++) {
    const [ax, ay] = wallPts[i];
    const [bx, by] = wallPts[i + 1];
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const len = Math.hypot((bx - ax) * WORLD_SCALE, (by - ay) * WORLD_SCALE);
    const angle = Math.atan2(by - ay, bx - ax);

    const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 1.45, 0.7), wallMat);
    seg.position.set(to3DX(mx), getTerrainHeight(mx, my) + 0.7, to3DZ(my));
    seg.rotation.y = -angle;
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);

    const count = Math.max(3, Math.floor(len / 1.4));
    for (let m = 0; m < count; m++) {
      const t = (m + 0.5) / count - 0.5;
      const mer = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.74), merlonMat);
      mer.position.set(t * len, 0.9, 0);
      seg.add(mer);
    }
  }

  // Afueras wooden pasture fence & cute 3D cows
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8c6a4a, roughness: 0.85 });
  const fx = 1295;
  const fy = 1061;
  const fw = 150 * WORLD_SCALE;
  const fd = 82 * WORLD_SCALE;
  const fyH = getTerrainHeight(fx, fy);

  const railSpecs: [number, number, number, number][] = [
    [0, -fd / 2, fw, 0.14],
    [0, fd / 2, fw, 0.14],
    [-fw / 2, 0, 0.14, fd],
    [fw / 2, 0, 0.14, fd],
  ];
  for (const [ox, oz, rw, rd] of railSpecs) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.16, rd), fenceMat);
    rail.position.set(to3DX(fx) + ox, fyH + 0.55, to3DZ(fy) + oz);
    rail.castShadow = true;
    group.add(rail);
  }

  const addCow = (cx: number, cy: number, rotY: number) => {
    const cow = new THREE.Group();
    const gy = getTerrainHeight(cx, cy);
    cow.position.set(to3DX(cx), gy, to3DZ(cy));
    cow.rotation.y = rotY;
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.52), whiteMat);
    body.position.y = 0.55;
    body.castShadow = true;
    const spot = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.54), spotMat);
    spot.position.set(-0.1, 0.6, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.38), whiteMat);
    head.position.set(0.58, 0.72, 0);
    const legGeo = new THREE.BoxGeometry(0.12, 0.35, 0.12);
    for (const [lx, lz] of [
      [-0.32, -0.16],
      [-0.32, 0.16],
      [0.32, -0.16],
      [0.32, 0.16],
    ]) {
      const leg = new THREE.Mesh(legGeo, spotMat);
      leg.position.set(lx, 0.18, lz);
      cow.add(leg);
    }
    cow.add(body, spot, head);
    group.add(cow);
  };

  addCow(1265, 1055, 0.3);
  addCow(1325, 1072, -1.2);
  return group;
}

export function createTreeCluster(
  trees: { x: number; y: number; r: number; kind: 'olive' | 'cork' | 'orange' | 'palm' }[],
): { group: THREE.Group; palmCrowns: THREE.Group[] } {
  const group = new THREE.Group();
  const palmCrowns: THREE.Group[] = [];

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5332, roughness: 0.92 });
  const corkMat = new THREE.MeshStandardMaterial({ color: 0x3f5a36, roughness: 0.85 });
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x6a7d4d, roughness: 0.82 });
  const orangeLeafMat = new THREE.MeshStandardMaterial({ color: 0x4f7a38, roughness: 0.78 });
  const orangeFruitMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.45,
    metalness: 0.05,
  });
  const palmLeafMat = new THREE.MeshStandardMaterial({
    color: 0x4b7b3e,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });

  for (const t of trees) {
    const tree = new THREE.Group();
    const gy = getTerrainHeight(t.x, t.y);
    tree.position.set(to3DX(t.x), gy, to3DZ(t.y));
    const scale = Math.max(0.75, t.r / 24);

    if (t.kind === 'palm') {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.3, 3.2 * scale, 10),
        trunkMat,
      );
      trunk.position.y = 1.6 * scale;
      trunk.castShadow = true;
      tree.add(trunk);

      const crown = new THREE.Group();
      crown.position.y = 3.15 * scale;
      for (let i = 0; i < 6; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.85 * scale, 5), palmLeafMat);
        frond.rotation.z = Math.PI * 0.36;
        frond.position.set(Math.cos((i * Math.PI) / 3) * 0.75, 0.1, Math.sin((i * Math.PI) / 3) * 0.75);
        frond.rotation.y = -(i * Math.PI) / 3;
        frond.castShadow = true;
        crown.add(frond);
      }
      tree.add(crown);
      palmCrowns.push(crown);
    } else {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22 * scale, 0.34 * scale, 1.45 * scale, 8),
        trunkMat,
      );
      trunk.position.y = 0.72 * scale;
      trunk.castShadow = true;
      tree.add(trunk);

      const leafMat =
        t.kind === 'cork' ? corkMat : t.kind === 'orange' ? orangeLeafMat : oliveMat;
      const leafShadeMat = leafMat.clone();
      leafShadeMat.color.offsetHSL(0.015, 0.02, -0.06);
      const leafSunMat = leafMat.clone();
      leafSunMat.color.offsetHSL(-0.012, 0.03, 0.06);

      const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12 * scale, 1), leafMat);
      c1.position.y = 1.95 * scale;
      c1.scale.set(1.08, 0.78, 1.04);
      c1.castShadow = true;
      c1.receiveShadow = true;

      const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8 * scale, 1), leafSunMat);
      c2.position.set(-0.46 * scale, 2.32 * scale, 0.28 * scale);
      c2.scale.set(1.0, 0.82, 0.98);
      c2.castShadow = true;

      const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.74 * scale, 1), leafShadeMat);
      c3.position.set(0.52 * scale, 2.08 * scale, -0.32 * scale);
      c3.scale.set(0.96, 0.76, 1.02);
      c3.castShadow = true;

      tree.add(c1, c2, c3);

      if (t.kind === 'orange') {
        const fruitGeo = new THREE.SphereGeometry(0.14 * scale, 8, 8);
        for (const [fx, fy, fz] of [
          [-0.55, 1.95, 0.78],
          [0.6, 2.1, 0.65],
          [0.1, 2.45, -0.7],
        ]) {
          const fruit = new THREE.Mesh(fruitGeo, orangeFruitMat);
          fruit.position.set(fx * scale, fy * scale, fz * scale);
          tree.add(fruit);
        }
      }
    }
    group.add(tree);
  }

  return { group, palmCrowns };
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

  // Fitted stone courtyard patio under every house
  const patio = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.35, 0.26, d + 1.25),
    new THREE.MeshStandardMaterial({
      color: 0xd5cec0,
      map: textures.townStone,
      roughness: 0.88,
    }),
  );
  patio.position.y = 0.13;
  patio.receiveShadow = true;

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.34, 0.16, d + 0.32),
    new THREE.MeshStandardMaterial({ color: 0x9b9182, roughness: 0.9 }),
  );
  plinth.position.y = 0.28;
  plinth.receiveShadow = true;

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(w, wallH, d),
    new THREE.MeshStandardMaterial({
      color: 0xfaf6ee,
      map: textures.stucco,
      bumpMap: textures.stuccoBump,
      bumpScale: 0.08,
      roughness: 0.86,
    }),
  );
  wall.position.y = wallH * 0.5 + 0.3;
  wall.castShadow = true;
  wall.receiveShadow = true;

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(w, d) * 0.75, 1.25, 4),
    new THREE.MeshStandardMaterial({
      color: h.roof,
      map: textures.terracotta,
      bumpMap: textures.terracottaBump,
      bumpScale: 0.22,
      roughness: 0.74,
    }),
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.y = wallH + 0.82;
  roof.castShadow = true;

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 1.0, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x4a3f35, roughness: 0.8 }),
  );
  door.position.set(0, 0.7, d / 2 + 0.03);

  const win = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.48, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xfcd34d, emissive: 0x78350f, emissiveIntensity: 0.35 }),
  );
  win.position.set(w * 0.26, 1.25, d / 2 + 0.03);

  group.add(patio, plinth, wall, roof, door, win);
  return group;
}

export interface PropertyVisualHandles {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  flagMesh: THREE.Mesh | null;
  incomeCoin: THREE.Mesh | null;
  horses: THREE.Group[];
  waterShimmer: THREE.Mesh | null;
}

export function createPropertyGroup(
  p: PropertyInfo,
  myUserId: number,
  playerLevel: number,
  textures: ProceduralTextures,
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

  const horses: THREE.Group[] = [];
  let waterShimmer: THREE.Mesh | null = null;

  // Stone paved courtyard apron under built properties (leave natural pitch & rural ranch grass-bordered)
  if (!isFootball && !isDomingoField) {
    const stoneApron = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1.65, 0.22, d + 1.65),
      new THREE.MeshStandardMaterial({
        color: isBlancaazulHouse || isPool ? '#DCE3E8' : '#CFC7B8',
        map: textures.townStone,
        roughness: 0.88,
      }),
    );
    stoneApron.position.y = 0.11;
    stoneApron.receiveShadow = true;
    group.add(stoneApron);
  }

  // Selection/ownership outline pad sitting neatly above stone apron
  const padColor = isMine
    ? '#3F5A36'
    : isOwned && p.ownerClanColor
      ? p.ownerClanColor
      : isBlancaazulHouse
        ? '#1D6FA5'
        : '#A89E8E';
  const basePad = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.55, 0.18, d + 0.55),
    new THREE.MeshStandardMaterial({
      color: padColor,
      map: isFootball || isDomingoField ? null : textures.townStone,
      roughness: 0.8,
    }),
  );
  basePad.position.y = isFootball || isDomingoField ? 0.1 : 0.24;
  basePad.receiveShadow = true;
  group.add(basePad);

  if (isCastle) {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xd9c3a3,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.18,
      roughness: 0.86,
    });
    const keepMat = new THREE.MeshStandardMaterial({
      color: 0xc9ae86,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.2,
      roughness: 0.88,
    });
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 2.5, d * 0.85), stoneMat);
    curtain.position.y = 1.45;
    curtain.castShadow = true;
    curtain.receiveShadow = true;
    group.add(curtain);

    for (const [tx, tz] of [
      [-w * 0.42, -d * 0.38],
      [w * 0.42, -d * 0.38],
      [-w * 0.42, d * 0.38],
      [w * 0.42, d * 0.38],
    ]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.02, 3.8, 10), stoneMat);
      tower.position.set(tx, 2.0, tz);
      tower.castShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.45, 10), keepMat);
      cap.position.y = 2.05;
      tower.add(cap);
      group.add(tower);
    }

    const keep = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.9, 3.1), keepMat);
    keep.position.y = 2.55;
    keep.castShadow = true;
    const gate = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.5, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.9 }),
    );
    gate.position.set(0, 0.95, d * 0.43);
    group.add(keep, gate);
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
    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.26, d),
      new THREE.MeshStandardMaterial({
        color: locked ? 0x8aa18c : 0xffffff,
        map: textures.turf,
        roughness: 0.88,
      }),
    );
    pitch.position.y = 0.24;
    pitch.receiveShadow = true;
    group.add(pitch);

    // White pitch lines
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const midLine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, d - 1.1), lineMat);
    midLine.position.y = 0.39;
    const centerRing = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.12, 24), lineMat);
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.y = 0.39;
    group.add(midLine, centerRing);

    // Two 3D goals
    const goalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.4 });
    for (const dir of [-1, 1]) {
      const gx = dir * (w * 0.44);
      const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8), goalMat);
      post1.position.set(gx, 0.8, -0.9);
      const post2 = post1.clone();
      post2.position.set(gx, 0.8, 0.9);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.85, 8), goalMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(gx, 1.22, 0);
      group.add(post1, post2, bar);
    }
  } else if (isDomingoField) {
    // Rural pasture base
    const pasture = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.24, d),
      new THREE.MeshStandardMaterial({ color: locked ? 0xcbc4b0 : 0xbcc99a, roughness: 0.92 }),
    );
    pasture.position.y = 0.22;
    pasture.receiveShadow = true;
    group.add(pasture);

    // Wooden Stables (top-left)
    const stableMat = new THREE.MeshStandardMaterial({ color: 0x8c5a32, roughness: 0.86 });
    const stableRoofMat = new THREE.MeshStandardMaterial({ color: 0x6b3f21, roughness: 0.82 });
    const stable = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 2.3), stableMat);
    stable.position.set(-w * 0.25, 1.2, -d * 0.24);
    stable.castShadow = true;
    const sRoof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 0.95, 4), stableRoofMat);
    sRoof.rotation.y = Math.PI / 4;
    sRoof.position.set(-w * 0.25, 2.55, -d * 0.24);
    sRoof.castShadow = true;
    group.add(stable, sRoof);

    // Hay bale
    const hay = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.9 }),
    );
    hay.rotation.z = Math.PI / 2;
    hay.position.set(-w * 0.02, 0.72, -d * 0.24);
    group.add(hay);

    // Finca Farmhouse (top-right)
    const house = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 2.2, 2.6),
      new THREE.MeshStandardMaterial({ color: 0xfaf8f5, map: textures.stucco, roughness: 0.84 }),
    );
    house.position.set(w * 0.25, 1.4, -d * 0.22);
    house.castShadow = true;
    const hRoof = new THREE.Mesh(
      new THREE.ConeGeometry(3.0, 1.1, 4),
      new THREE.MeshStandardMaterial({ color: 0xc2522c, map: textures.terracotta, roughness: 0.72 }),
    );
    hRoof.rotation.y = Math.PI / 4;
    hRoof.position.set(w * 0.25, 3.0, -d * 0.22);
    hRoof.castShadow = true;
    group.add(house, hRoof);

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

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.92, wallH, d * 0.86),
      new THREE.MeshStandardMaterial({
        color: locked ? '#EAE4DA' : '#FFFFFF',
        map: textures.stucco,
        bumpMap: textures.stuccoBump,
        bumpScale: 0.09,
        roughness: 0.85,
      }),
    );
    body.position.y = wallH * 0.5 + 0.22;
    body.castShadow = true;
    body.receiveShadow = true;

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.45, 4),
      new THREE.MeshStandardMaterial({
        color: roofColor,
        map: textures.terracotta,
        bumpMap: textures.terracottaBump,
        bumpScale: 0.24,
        roughness: 0.7,
      }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = wallH + 0.94;
    roof.castShadow = true;

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.25, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.8 }),
    );
    door.position.set(0, 0.85, d * 0.43 + 0.04);

    const winMat = new THREE.MeshStandardMaterial({
      color: 0xfcd34d,
      emissive: 0xd97706,
      emissiveIntensity: 0.3,
    });
    const winL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.58, 0.16), winMat);
    winL.position.set(-w * 0.25, wallH * 0.58 + 0.2, d * 0.43 + 0.04);
    const winR = winL.clone();
    winR.position.x = w * 0.25;

    group.add(body, roof, door, winL, winR);
  }

  // Flagpole if owned
  let flagMesh: THREE.Mesh | null = null;
  if (isOwned) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b2f2f, metalness: 0.4, roughness: 0.5 }),
    );
    pole.position.set(w * 0.38, 3.8, -d * 0.28);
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

  // Floating golden income coin
  let incomeCoin: THREE.Mesh | null = null;
  if (isMine) {
    incomeCoin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.16, 18),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        metalness: 0.85,
        roughness: 0.2,
      }),
    );
    incomeCoin.rotation.x = Math.PI / 2;
    incomeCoin.position.set(0, 5.2, 0);
    incomeCoin.visible = false;
    group.add(incomeCoin);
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
  label.position.set(0, isCastle ? 6.6 : 4.5, d * 0.45);
  group.add(label);

  // Invisible proxy hit box on Layer 1 for snappy raycasting
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.8, 5.5, d + 1.8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 2.6;
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'property', property: p };
  group.add(hitProxy);

  return { group, hitProxy, flagMesh, incomeCoin, horses, waterShimmer };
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
  return makeCustomTex(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.font = '900 42px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LA CORACHA', w / 2, 52);

    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('LONJA & MERCADO DE PESCADO', w / 2, 110);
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
    ctx.fillText('AUTOVÍA DE ALCALÁ', 154, 44);

    // Divider bar
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(22, 76, w - 44, 3);

    // Rule & speed line
    ctx.fillStyle = '#86EFAC';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SOLO COCHE EN PROPIEDAD · +200 KM/H', w / 2, 108);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('PROHIBIDOS COCHES ROBADOS · 3 CARRILES', w / 2, 136);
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
  const isHighway = lm.id === 'autovia-a375';
  const isNaturalZone = lm.zone === 'zona-natural';
  const isChurch = lm.id === 'iglesia-san-jorge' || lm.id === 'iglesia-victoria';

  // Fitted stone courtyard/foundation pad under landmarks (skipped for highway tarmac)
  if (!isHighway) {
    const stonePad = new THREE.Mesh(
      new THREE.BoxGeometry(
        isDealership ? 11.2 : isSalon ? 9.2 : isChurch ? 7.4 : isLaCoracha ? 8.2 : isFountain ? 4.8 : 5.4,
        0.26,
        isDealership ? 7.6 : isSalon ? 6.8 : isChurch ? 6.6 : isLaCoracha ? 6.2 : isFountain ? 4.8 : 4.8,
      ),
      new THREE.MeshStandardMaterial({
        color: isDealership ? 0x1e293b : isNaturalZone ? 0xbcb5a6 : isSalon ? 0x2f2830 : 0xd9d2c4,
        map: isDealership ? undefined : isNaturalZone ? textures.stone : textures.townStone,
        bumpMap: isDealership ? undefined : isNaturalZone ? textures.stoneBump : textures.townStoneBump,
        bumpScale: 0.14,
        roughness: isDealership ? 0.52 : isSalon ? 0.6 : 0.86,
        metalness: isDealership ? 0.18 : 0,
      }),
    );
    stonePad.position.y = 0.13;
    stonePad.receiveShadow = true;
    group.add(stonePad);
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

    const lightMag = new THREE.PointLight(0xff2bd6, 5.5, 13, 1.8);
    lightMag.position.set(-2.6, 3.0, 3.4);
    const lightCyan = new THREE.PointLight(0x00e5ff, 5.5, 13, 1.8);
    lightCyan.position.set(2.6, 3.0, 3.4);
    group.add(lightMag, lightCyan);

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
      lightMag.intensity = 4.2 + Math.sin(elapsed * 3.5) * 1.6;
      lightCyan.intensity = 4.2 + Math.cos(elapsed * 3.2) * 1.6;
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
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.9, 0.55, 20),
      new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.75 }),
    );
    basin.position.y = 0.44;
    basin.castShadow = true;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.38, 0.48, 20),
      new THREE.MeshPhysicalMaterial({
        color: 0x22aef0,
        map: textures.water,
        bumpMap: textures.waterBump,
        bumpScale: 0.08,
        roughness: 0.06,
        clearcoat: 1.0,
      }),
    );
    water.position.y = 0.5;
    const spout = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.35, 1.3, 12),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.82 }),
    );
    spout.position.y = 1.11;
    group.add(basin, water, spout);
  } else if (isLaCoracha) {
    // =========================================================================
    // LA CORACHA — Lonja de Pescado & Mercado Costero Tradicional
    // =========================================================================
    const whiteStucco = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.stucco,
      bumpMap: textures.stuccoBump,
      bumpScale: 0.08,
      roughness: 0.85,
    });
    const blueTileMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.3,
      metalness: 0.15,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x854d0e,
      roughness: 0.88,
    });
    const terracottaRoof = new THREE.MeshStandardMaterial({
      color: 0xc2522c,
      map: textures.terracotta,
      bumpMap: textures.terracottaBump,
      bumpScale: 0.22,
      roughness: 0.75,
    });

    const hall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.6, 4.8), whiteStucco);
    hall.position.y = 1.55;
    hall.castShadow = true;
    hall.receiveShadow = true;

    const zocalo = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.85, 4.9), blueTileMat);
    zocalo.position.y = 0.62;
    zocalo.castShadow = true;

    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 1.4, 4), terracottaRoof);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.55;
    roof.castShadow = true;

    const iceMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.1, metalness: 0.2 });
    for (const cx of [-1.8, 1.8]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 1.1), woodMat);
      base.position.set(cx, 0.75, 2.7);
      base.castShadow = true;
      const topIce = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.18, 0.95), iceMat);
      topIce.position.set(cx, 1.32, 2.7);
      group.add(base, topIce);
    }

    const netMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, wireframe: true, roughness: 0.9 });
    const netMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.8), netMat);
    netMesh.position.set(0, 2.1, 2.45);

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.8, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.7 }),
    );
    door.position.set(0, 1.2, 2.46);

    const signTex = makeFishMarketSignTexture();
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 1.1),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    signMesh.position.set(0, 3.2, 2.48);

    group.add(hall, zocalo, roof, netMesh, door, signMesh);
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
    const heroLambo = createCar3D('#84CC16', {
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
      spec: Car3DAppearance;
    }[] = [
      {
        x: 0.1,
        z: 1.05,
        rotY: -0.35,
        color: '#E11D48',
        spec: { style: 'coupe', wheelStyle: 'sport5', rimColor: '#FFFFFF', spoilerLevel: 2, tintLevel: 1 },
      },
      {
        x: 3.1,
        z: 0.95,
        rotY: -0.65,
        color: '#0EA5E9',
        spec: { style: 'sedan', wheelStyle: 'turbine', rimColor: '#D6D3D1', spoilerLevel: 1, tintLevel: 1 },
      },
      {
        x: -2.85,
        z: -1.35,
        rotY: 0.35,
        color: '#F59E0B',
        spec: { style: 'hatch', wheelStyle: 'gold-mesh', rimColor: '#27272A', spoilerLevel: 2, tintLevel: 1 },
      },
      {
        x: 0.1,
        z: -1.35,
        rotY: 0.15,
        color: '#F8FAFC',
        spec: { style: 'coupe', wheelStyle: 'sport5', rimColor: '#EF4444', spoilerLevel: 1, tintLevel: 2 },
      },
      {
        x: 3.1,
        z: -1.35,
        rotY: -0.35,
        color: '#2563EB',
        spec: { style: 'compact', wheelStyle: 'steel', rimColor: '#D6D3D1', spoilerLevel: 0, tintLevel: 0 },
      },
    ];
    for (const d of interiorFleet) {
      const m = createCar3D(d.color, d.spec);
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

    // Raised earth & gravel bed extending smoothly from the meadow off the western border
    const roadBed = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.22, 7.6), embankmentMat);
    roadBed.position.set(-4.0, 0.09, 0);
    roadBed.receiveShadow = true;
    group.add(roadBed);

    // 3-lane main asphalt surface (width 6.6m -> lanes at z = -2.0, 0, +2.0)
    const asphalt = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.08, 6.7), asphaltMat);
    asphalt.position.set(-3.9, 0.21, 0);
    asphalt.receiveShadow = true;
    group.add(asphalt);

    // East approach apron connecting smoothly with the green meadow
    const entryApron = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 6.2), shoulderMat);
    entryApron.position.set(3.9, 0.17, 0);
    entryApron.receiveShadow = true;
    group.add(entryApron);

    // Solid white edge lines along both shoulders
    for (const sz of [-3.05, 3.05]) {
      const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.02, 0.12), whiteLineMat);
      edgeLine.position.set(-3.9, 0.255, sz);
      group.add(edgeLine);
    }

    // Dashed lane dividers separating the 3 lanes (z = -1.02 & +1.02)
    for (const dz of [-1.02, 1.02]) {
      for (let xPos = 2.4; xPos >= -10.8; xPos -= 1.65) {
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

    // Metallic Armco crash guardrails along North & South shoulders
    for (const gz of [-3.48, 3.48]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.24, 0.12), steelMat);
      rail.position.set(-3.9, 0.66, gz);
      rail.castShadow = true;
      group.add(rail);
      for (let px = 3.2; px >= -11.0; px -= 1.8) {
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

    // Highway streetlights along the western deck
    for (const lx of [-3.5, -8.5]) {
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
  } else {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 2.5, 3.2),
      new THREE.MeshStandardMaterial({
        color: 0xfffdf9,
        map: textures.stucco,
        bumpMap: textures.stuccoBump,
        bumpScale: 0.08,
        roughness: 0.82,
      }),
    );
    body.position.y = 1.42;
    body.castShadow = true;

    const accent = new THREE.Mesh(
      new THREE.ConeGeometry(2.3, 1.3, 4),
      new THREE.MeshStandardMaterial({
        color: isNaturalZone ? 0x3f5a36 : 0xb88414,
        roughness: 0.65,
      }),
    );
    accent.rotation.y = Math.PI / 4;
    accent.position.y = 3.27;
    accent.castShadow = true;
    group.add(body, accent);
  }

  const label = createLabelSprite(lm.name, {
    bg: isHighway ? 'rgba(11, 59, 140, 0.94)' : isDealership ? 'rgba(15, 23, 42, 0.94)' : isSalon ? 'rgba(131, 24, 67, 0.94)' : isChurch ? 'rgba(120, 53, 15, 0.92)' : isLaCoracha ? 'rgba(3, 105, 161, 0.94)' : 'rgba(36, 30, 26, 0.86)',
    border: isHighway ? '#34D399' : isDealership ? '#38BDF8' : isSalon ? '#00E5FF' : isChurch ? '#FCD34D' : isLaCoracha ? '#38BDF8' : 'rgba(255,255,255,0.4)',
    color: '#FFFFFF',
    scale: 0.025,
  });
  label.position.set(isHighway ? 0.5 : 0, isHighway ? 5.95 : isDealership ? 6.45 : isSalon ? 7.85 : isChurch ? 9.15 : isLaCoracha ? 5.8 : 4.2, 0);
  group.add(label);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(isHighway ? 11.5 : isDealership ? 11.2 : isSalon ? 8.8 : isChurch ? 7.2 : isLaCoracha ? 7.6 : 6.4, isHighway ? 5.4 : isDealership ? 5.8 : isChurch ? 8.8 : isLaCoracha ? 5.8 : 7.0, isHighway ? 7.2 : isDealership ? 7.6 : isSalon ? 6.6 : isChurch ? 6.2 : isLaCoracha ? 5.6 : 5.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(isHighway ? -1.8 : 0, isHighway ? 2.6 : isDealership ? 2.7 : isChurch ? 4.2 : isLaCoracha ? 2.8 : 3.2, 0);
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
} {
  const group = new THREE.Group();
  const gy = getTerrainHeight(PLATFORMER_PORTAL.x, PLATFORMER_PORTAL.y);
  group.position.set(to3DX(PLATFORMER_PORTAL.x), gy, to3DZ(PLATFORMER_PORTAL.y));

  // Grassy mound & stone pad
  const mound = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 6.2, 0.35, 28),
    new THREE.MeshStandardMaterial({ color: 0x8fb869, roughness: 0.88 }),
  );
  mound.position.y = 0.16;
  mound.receiveShadow = true;

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.1, 0.32, 24),
    new THREE.MeshStandardMaterial({ color: 0xefe6d5, map: textures.cobble, roughness: 0.85 }),
  );
  pad.position.y = 0.25;
  pad.receiveShadow = true;

  // Glossy green 3D Warp Pipe
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.25,
    metalness: 0.15,
  });
  const pipeBody = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 2.35, 24), pipeMat);
  pipeBody.position.y = 1.45;
  pipeBody.castShadow = true;

  const pipeRim = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.72, 24), pipeMat);
  pipeRim.position.y = 2.75;
  pipeRim.castShadow = true;

  const pipeHole = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.5, 0.12, 20),
    new THREE.MeshBasicMaterial({ color: 0x052e16 }),
  );
  pipeHole.position.y = 3.09;

  // Two '?' bonus blocks flanking the pipe
  const qMat = new THREE.MeshStandardMaterial({
    map: textures.questionBlock,
    roughness: 0.45,
    metalness: 0.1,
  });
  const qGeo = new THREE.BoxGeometry(1.25, 1.25, 1.25);
  const qLeft = new THREE.Mesh(qGeo, qMat);
  qLeft.position.set(-3.4, 1.85, 0);
  qLeft.castShadow = true;
  const qRight = new THREE.Mesh(qGeo, qMat);
  qRight.position.set(3.4, 1.85, 0);
  qRight.castShadow = true;

  // Hovering spinning coin
  const coin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 0.2, 20),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      metalness: 0.85,
      roughness: 0.18,
    }),
  );
  coin.rotation.x = Math.PI / 2;
  coin.position.y = 4.35;

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(2.3, 2.85, 28),
    new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.45;

  const label = createLabelSprite(PLATFORMER_PORTAL.name, {
    bg: 'rgba(20, 83, 45, 0.94)',
    border: '#FCD34D',
    color: '#FFFFFF',
    subText: PLATFORMER_PORTAL.subtitle,
    subColor: '#FDE68A',
    scale: 0.028,
  });
  label.position.set(0, 5.9, 0);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 4.6, 6.0, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 2.8;
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'platformer' };

  group.add(mound, pad, pipeBody, pipeRim, pipeHole, qLeft, qRight, coin, glowRing, label, hitProxy);
  return { group, hitProxy, coin, glowRing };
}

export function createChest3D(opts: {
  isClan: boolean;
  isHourly?: boolean;
  label: string;
  userData: Record<string, unknown>;
}): { group: THREE.Group; bodyGroup: THREE.Group; halo: THREE.Mesh; hitProxy: THREE.Mesh } {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const woodMat = new THREE.MeshStandardMaterial({
    color: opts.isClan ? 0x581c87 : opts.isHourly ? 0x0f766e : 0x92400e,
    roughness: 0.72,
  });
  const lidMat = new THREE.MeshStandardMaterial({
    color: opts.isClan ? 0x7e22ce : opts.isHourly ? 0x0d9488 : 0xb45309,
    roughness: 0.65,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: opts.isHourly ? 0x99f6e4 : 0xfcd34d,
    metalness: 0.85,
    roughness: 0.22,
  });

  const s = opts.isClan ? 1.2 : opts.isHourly ? 1.08 : 1.0;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7 * s, 0.95 * s, 1.15 * s), woodMat);
  base.position.y = 0.48 * s;
  base.castShadow = true;

  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58 * s, 0.58 * s, 1.72 * s, 12, 1, false, 0, Math.PI),
    lidMat,
  );
  lid.rotation.z = Math.PI / 2;
  lid.rotation.y = Math.PI / 2;
  lid.position.y = 0.95 * s;
  lid.castShadow = true;

  const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.16 * s, 1.02 * s, 1.22 * s), goldMat);
  bandL.position.set(-0.55 * s, 0.52 * s, 0);
  const bandR = bandL.clone();
  bandR.position.x = 0.55 * s;

  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.32 * s, 0.36 * s, 0.2 * s), goldMat);
  clasp.position.set(0, 0.9 * s, 0.62 * s);

  bodyGroup.add(base, lid, bandL, bandR, clasp);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(1.15 * s, 1.65 * s, 24),
    new THREE.MeshBasicMaterial({
      color: opts.isClan ? 0xa855f7 : opts.isHourly ? 0x2dd4bf : 0xf59e0b,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.05;
  group.add(halo);

  const sprite = createLabelSprite(opts.label, {
    bg: opts.isClan
      ? 'rgba(59, 7, 100, 0.92)'
      : opts.isHourly
        ? 'rgba(17, 94, 89, 0.92)'
        : 'rgba(28, 25, 23, 0.88)',
    border: opts.isHourly ? '#5EEAD4' : '#FCD34D',
    color: opts.isHourly ? '#CCFBF1' : '#FDE68A',
    scale: 0.024,
  });
  sprite.position.set(0, 2.3 * s, 0);
  group.add(sprite);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 3.0, 2.8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 1.4;
  hitProxy.layers.set(1);
  hitProxy.userData = opts.userData;
  group.add(hitProxy);

  return { group, bodyGroup, halo, hitProxy };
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

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.2,
    metalness: 0.68,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const windowColor = tintLevel >= 2 ? 0x090b10 : tintLevel === 1 ? 0x162230 : 0x2b4f6e;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: windowColor,
    roughness: 0.05,
    metalness: tintLevel >= 2 ? 0.32 : 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.96,
  });

  const mirrorMat =
    tintLevel >= 2
      ? new THREE.MeshPhysicalMaterial({ color: 0x09090b, roughness: 0.12, metalness: 0.6, clearcoat: 1 })
      : tintLevel === 1
        ? new THREE.MeshPhysicalMaterial({ color: 0x334155, roughness: 0.2, metalness: 0.45 })
        : bodyMat;

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.86, roughness: 0.2 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.45, metalness: 0.35 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: 0.62,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.55,
  });

  const chassis = new THREE.Group();
  chassis.position.y = dropOffset;
  car.add(chassis);

  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(bodyLen, bodyHeight, bodyWidth), bodyMat);
  lowerBody.position.y = 0.42;
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  chassis.add(lowerBody);

  // Sport aero nose splitter & side skirts on supercar/coupe
  if (isSupercar || isCoupe) {
    const splitter = new THREE.Mesh(
      new THREE.BoxGeometry(bodyLen + 0.08, 0.06, bodyWidth + 0.04),
      carbonMat,
    );
    splitter.position.y = 0.21;
    chassis.add(splitter);
  }

  // Distinct cabin profile per body style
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
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: bodyWidth - 0.22,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -(bodyWidth - 0.22) / 2);
  const cabin = new THREE.Mesh(cabinGeo, glassMat);
  cabin.position.set(isSupercar ? -0.02 : -0.08, isSupercar ? 0.56 : 0.62, 0);
  cabin.castShadow = true;
  chassis.add(cabin);

  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(isSupercar ? 0.64 : 0.74, 0.07, bodyWidth - 0.24),
    bodyMat,
  );
  roofCap.position.set(isSupercar ? -0.04 : -0.14, isSupercar ? 0.91 : 1.1, 0);
  roofCap.castShadow = true;
  chassis.add(roofCap);

  // Side mirrors (retrovisores) — visibly darkened/tinted with tintLevel
  const mirrorGeo = new THREE.BoxGeometry(0.12, 0.09, 0.16);
  for (const mz of [-(bodyWidth * 0.5 + 0.07), bodyWidth * 0.5 + 0.07]) {
    const mirror = new THREE.Mesh(mirrorGeo, mirrorMat);
    mirror.position.set(0.34, isSupercar ? 0.62 : 0.7, mz);
    mirror.castShadow = true;
    chassis.add(mirror);
  }

  // Headlights & Taillights
  const lightX = bodyLen * 0.5;
  const headlightGeo = new THREE.BoxGeometry(0.08, isSupercar ? 0.09 : 0.14, 0.24);
  for (const lz of [-(bodyWidth * 0.31), bodyWidth * 0.31]) {
    const hl = new THREE.Mesh(headlightGeo, headMat);
    hl.position.set(lightX, isSupercar ? 0.41 : 0.45, lz);
    const tl = new THREE.Mesh(headlightGeo, tailMat);
    tl.position.set(-lightX, isSupercar ? 0.42 : 0.47, lz);
    chassis.add(hl, tl);
  }

  // Rear Spoiler Tiers
  if (spoilerLevel > 0) {
    const rearX = -bodyLen * 0.44;
    if (spoilerLevel === 1) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, bodyWidth - 0.08), bodyMat);
      lip.position.set(rearX, isSupercar ? 0.62 : 0.68, 0);
      chassis.add(lip);
    } else {
      const wingHeight = spoilerLevel >= 3 ? 0.26 : 0.16;
      const wingWidth = spoilerLevel >= 3 ? bodyWidth + 0.14 : bodyWidth - 0.02;
      const wingMat = spoilerLevel >= 3 ? carbonMat : bodyMat;
      for (const sz of [-0.28, 0.28]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, wingHeight, 0.05), carbonMat);
        strut.position.set(rearX, 0.62 + wingHeight * 0.5, sz);
        chassis.add(strut);
      }
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, wingWidth), wingMat);
      blade.position.set(rearX - 0.02, 0.64 + wingHeight, 0);
      blade.castShadow = true;
      chassis.add(blade);
      if (spoilerLevel >= 3) {
        const endPlateGeo = new THREE.BoxGeometry(0.3, 0.16, 0.04);
        for (const ez of [-wingWidth * 0.5, wingWidth * 0.5]) {
          const ep = new THREE.Mesh(endPlateGeo, wingMat);
          ep.position.set(rearX - 0.02, 0.64 + wingHeight, ez);
          chassis.add(ep);
        }
      }
    }
  }

  // Exhaust pipes (Escape)
  const pipeMat = new THREE.MeshStandardMaterial({
    color: exhaustLevel >= 3 ? 0x93c5fd : 0xd4d4d8,
    metalness: 0.9,
    roughness: 0.18,
  });
  const pipeOffsets =
    exhaustLevel >= 3
      ? [-0.34, -0.22, 0.22, 0.34]
      : exhaustLevel === 2
        ? [-0.28, 0.28]
        : [-0.28];
  const pipeGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8);
  pipeGeo.rotateZ(Math.PI / 2);
  for (const pz of pipeOffsets) {
    const pipe = new THREE.Mesh(pipeGeo, pipeMat);
    pipe.position.set(-bodyLen * 0.5 - 0.04, 0.24, pz);
    chassis.add(pipe);
  }

  // Underglow Neon
  if (neonColor) {
    const neonMat = new THREE.MeshBasicMaterial({
      color: neonColor,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const underGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(bodyLen * 0.95, bodyWidth * 1.18),
      neonMat,
    );
    underGlow.rotation.x = -Math.PI / 2;
    underGlow.position.y = 0.04;
    car.add(underGlow);
  }

  // Wheels & Custom Rim Styles
  const wheelGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.18, 16);
  wheelGeo.rotateX(Math.PI / 2);
  const rimRadius = wheelStyle === 'steel' ? 0.12 : wheelStyle === 'carbon-aero' ? 0.18 : 0.16;
  const hubGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, 0.2, 12);
  hubGeo.rotateX(Math.PI / 2);
  const axleX = bodyLen * 0.31;
  const axleZ = bodyWidth * 0.49;

  for (const [wx, wz] of [
    [-axleX, -axleZ],
    [-axleX, axleZ],
    [axleX, -axleZ],
    [axleX, axleZ],
  ]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, 0.25, wz);
    w.castShadow = true;
    const h = new THREE.Mesh(hubGeo, rimMat);
    h.position.set(wx, 0.25, wz);
    car.add(w, h);
    if (wheelStyle === 'sport5' || wheelStyle === 'gold-mesh' || wheelStyle === 'carbon-aero') {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8),
        carbonMat,
      );
      cap.rotation.x = Math.PI / 2;
      cap.position.set(wx, 0.25, wz);
      car.add(cap);
    }
  }

  return car;
}

export function createFairgroundGroup(): {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  ferrisWheel: THREE.Group;
  coasterCart: THREE.Group;
  coasterCurve: THREE.CatmullRomCurve3;
  bumperCars: THREE.Group[];
  glowRing: THREE.Mesh;
} {
  const group = new THREE.Group();
  const baseX = to3DX(FAIRGROUND_SPOT.x);
  const baseZ = to3DZ(FAIRGROUND_SPOT.y);
  const baseY = getTerrainHeight(FAIRGROUND_SPOT.x, FAIRGROUND_SPOT.y);
  group.position.set(baseX, baseY, baseZ);

  // Festive paved plaza
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(16.5, 17.2, 0.35, 32),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.88 }),
  );
  plaza.position.y = 0.08;
  plaza.receiveShadow = true;
  group.add(plaza);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(11.6, 12.6, 36),
    new THREE.MeshBasicMaterial({ color: 0xdb2777, side: THREE.DoubleSide }),
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.28;
  group.add(innerRing);

  // Pulsing clickable perimeter halo
  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(16.3, 17.6, 40),
    new THREE.MeshBasicMaterial({
      color: 0xec4899,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.22;
  group.add(glowRing);

  // Entrance arch on the west side facing Zona Comercial
  const archGroup = new THREE.Group();
  archGroup.position.set(-14.5, 0, 0);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.5 });
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.2, 0.9), pillarMat);
  pillarL.position.set(0, 2.6, -2.6);
  const pillarR = pillarL.clone();
  pillarR.position.z = 2.6;
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.0, 6.2),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }),
  );
  beam.position.set(0, 5.4, 0);
  archGroup.add(pillarL, pillarR, beam);
  group.add(archGroup);

  // --- 1. Ferris Wheel (Noria) ---
  const ferrisBase = new THREE.Group();
  ferrisBase.position.set(-4.5, 0, -5.5);
  const legMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.4, roughness: 0.4 });
  for (const side of [-1.4, 1.4]) {
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9.2, 0.45), legMat);
    legA.position.set(0, 4.3, side);
    legA.rotation.z = 0.28;
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9.2, 0.45), legMat);
    legB.position.set(0, 4.3, side);
    legB.rotation.z = -0.28;
    ferrisBase.add(legA, legB);
  }
  const ferrisWheel = new THREE.Group();
  ferrisWheel.position.set(0, 8.2, 0);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(6.2, 0.26, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xec4899, metalness: 0.5, roughness: 0.3 }),
  );
  const innerRim = new THREE.Mesh(
    new THREE.TorusGeometry(3.2, 0.16, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.5, roughness: 0.3 }),
  );
  ferrisWheel.add(rim, innerRim);

  const gondolaColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899, 0x14b8a6, 0xf97316];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, 12.2, 0.14), legMat);
    spoke.rotation.z = a;
    if (i < 4) ferrisWheel.add(spoke);

    const gondola = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.95, 1.35),
      new THREE.MeshStandardMaterial({ color: gondolaColors[i % gondolaColors.length], roughness: 0.4 }),
    );
    gondola.position.set(Math.cos(a) * 6.2, Math.sin(a) * 6.2, 0);
    gondola.castShadow = true;
    ferrisWheel.add(gondola);
  }
  ferrisBase.add(ferrisWheel);
  group.add(ferrisBase);

  // --- 2. Roller Coaster (Montaña Rusa) ---
  const coasterPoints = [
    new THREE.Vector3(2.5, 1.2, -7.5),
    new THREE.Vector3(8.5, 5.8, -5.0),
    new THREE.Vector3(10.5, 2.2, 0.5),
    new THREE.Vector3(7.5, 7.2, 6.0),
    new THREE.Vector3(1.5, 1.8, 7.0),
    new THREE.Vector3(-1.5, 3.6, 1.5),
  ];
  const coasterCurve = new THREE.CatmullRomCurve3(coasterPoints, true);
  const track = new THREE.Mesh(
    new THREE.TubeGeometry(coasterCurve, 64, 0.28, 8, true),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, metalness: 0.45, roughness: 0.35 }),
  );
  track.castShadow = true;
  group.add(track);

  // Support pillars
  const supportMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 });
  for (let i = 0; i < 12; i++) {
    const pt = coasterCurve.getPoint(i / 12);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, pt.y, 8), supportMat);
    pillar.position.set(pt.x, pt.y / 2, pt.z);
    group.add(pillar);
  }

  const coasterCart = new THREE.Group();
  const cartBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.85, 1.05),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.5, roughness: 0.25 }),
  );
  const cartNose = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.3 }),
  );
  cartNose.position.set(0.95, -0.05, 0);
  coasterCart.add(cartBody, cartNose);
  group.add(coasterCart);

  // --- 3. Bumper Cars Pavilion (Coches de Choque) ---
  const bumperGroup = new THREE.Group();
  bumperGroup.position.set(-5.8, 0, 5.8);
  const arenaFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 5.4, 0.4, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.3, roughness: 0.5 }),
  );
  arenaFloor.position.y = 0.22;
  const arenaBorder = new THREE.Mesh(
    new THREE.TorusGeometry(5.0, 0.25, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 }),
  );
  arenaBorder.rotation.x = Math.PI / 2;
  arenaBorder.position.y = 0.55;

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5.8, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.55 }),
  );
  roof.position.y = 4.6;
  roof.castShadow = true;

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.8, 8), legMat);
    pole.position.set(Math.cos(a) * 4.5, 2.1, Math.sin(a) * 4.5);
    bumperGroup.add(pole);
  }
  bumperGroup.add(arenaFloor, arenaBorder, roof);

  const bumperCars: THREE.Group[] = [];
  const bcColors = [0xf43f5e, 0x3b82f6, 0x22c55e, 0xfacc15];
  for (let i = 0; i < 4; i++) {
    const bc = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.48, 0.8),
      new THREE.MeshStandardMaterial({ color: bcColors[i], roughness: 0.3, metalness: 0.4 }),
    );
    hull.position.y = 0.65;
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6),
      legMat,
    );
    antenna.position.set(-0.4, 1.35, 0);
    bc.add(hull, antenna);
    bumperGroup.add(bc);
    bumperCars.push(bc);
  }
  group.add(bumperGroup);

  // Floating sign label
  const label = createLabelSprite('Parque de Atracciones', {
    bg: 'rgba(131, 24, 67, 0.94)',
    border: '#F9A8D4',
    color: '#FDF2F8',
    scale: 0.034,
  });
  label.position.set(0, 15.6, 0);
  group.add(label);

  // Generous invisible click collider
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(16.5, 16.5, 14, 16),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 7;
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'fairground' };
  group.add(hitProxy);

  return { group, hitProxy, ferrisWheel, coasterCart, coasterCurve, bumperCars, glowRing };
}

export interface RealisticLakeHandles {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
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

  // --- 5. Shoreline Limestone Boulders & Stones ---
  const rockMatLight = new THREE.MeshStandardMaterial({ color: 0x8e8d87, roughness: 0.88, flatShading: true });
  const rockMatDark = new THREE.MeshStandardMaterial({ color: 0x62655e, roughness: 0.92, flatShading: true });
  const rockGeoBase = new THREE.DodecahedronGeometry(0.45, 0);
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const angDistPier = Math.abs(Math.atan2(Math.sin(ang - LAKE_PIER_ANGLE), Math.cos(ang - LAKE_PIER_ANGLE)));
    if (angDistPier < 0.28) continue;

    const rScale = 0.93 + rand() * 0.12;
    const rad = getLakeContourRadius(ang) * rScale * WORLD_SCALE;
    const rock = new THREE.Mesh(rockGeoBase, i % 3 === 0 ? rockMatDark : rockMatLight);
    const s = 0.55 + rand() * 1.15;
    rock.scale.set(s * (0.9 + rand() * 0.5), s * (0.45 + rand() * 0.35), s * (0.9 + rand() * 0.5));
    rock.position.set(Math.cos(ang) * rad, WATER_Y + 0.04, Math.sin(ang) * rad);
    rock.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.4);
    rock.castShadow = !isSoftwareGl;
    rock.receiveShadow = true;
    group.add(rock);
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

  return { group, hitProxy, animate };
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
  animate: (elapsed: number) => void;
}

export function createRealisticForestGroup(
  textures: ProceduralTextures,
  isSoftwareGl = false,
): RealisticForestHandles {
  const group = new THREE.Group();
  group.position.set(to3DX(HUNTING_FOREST_CENTER.x), 0, to3DZ(HUNTING_FOREST_CENTER.y));

  const relX = (px: number) => (px - HUNTING_FOREST_CENTER.x) * WORLD_SCALE;
  const relZ = (py: number) => (py - HUNTING_FOREST_CENTER.y) * WORLD_SCALE;

  // Shared Materials for the Forest
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x4a3424,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.22,
    roughness: 0.92,
  });
  const barkDarkMat = new THREE.MeshStandardMaterial({
    color: 0x382315,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.25,
    roughness: 0.94,
  });
  const pineCrownMats = [
    new THREE.MeshStandardMaterial({ color: 0x1e3b20, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x254722, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0x2d5528, roughness: 0.84 }),
    new THREE.MeshStandardMaterial({ color: 0x355e30, roughness: 0.85 }),
  ];
  const mossRockMat = new THREE.MeshStandardMaterial({
    color: 0x565e4e,
    bumpMap: textures.stoneBump,
    bumpScale: 0.2,
    roughness: 0.95,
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

  // --- 1. Andalusian Stone Pines (Pinus pinea / Pino piñonero) ---
  // Coordinates in map pixels relative to HUNTING_FOREST_CENTER [650, 1360]
  const pineOffsets: [number, number, number, number][] = [
    // [dx, dy, trunkHeight, crownRadius] — generously spaced across the Pinar
    [-142, -88, 5.1, 3.3],
    [-92, -108, 5.5, 3.5],
    [-34, -102, 4.9, 3.2],
    [32, -106, 5.4, 3.5],
    [94, -98, 5.0, 3.3],
    [146, -72, 4.8, 3.1],
    [-148, -28, 5.4, 3.5],
    [-94, -46, 5.2, 3.4],
    [88, -42, 5.1, 3.3],
    [142, -12, 5.5, 3.6],
    [-118, 22, 5.0, 3.3],
    [-64, 18, 5.7, 3.6],
    [62, 20, 5.3, 3.4],
    [122, 38, 4.9, 3.2],
    [-142, 72, 5.2, 3.4],
    [-82, 74, 5.4, 3.5],
    [-22, 68, 5.1, 3.3],
    [34, 78, 5.6, 3.6],
    [92, 74, 5.0, 3.3],
    [148, 80, 4.8, 3.1],
  ];

  for (let i = 0; i < pineOffsets.length; i++) {
    const [pdx, pdy, trunkH, crownR] = pineOffsets[i];
    const mapPx = HUNTING_FOREST_CENTER.x + pdx;
    const mapPy = HUNTING_FOREST_CENTER.y + pdy;
    const gy = getTerrainHeight(mapPx, mapPy);

    const tree = new THREE.Group();
    tree.position.set(pdx * WORLD_SCALE, gy, pdy * WORLD_SCALE);

    // Natural tilt and twist
    tree.rotation.y = (i * 1.37) % (Math.PI * 2);
    const tilt = 0.04 + (i % 3) * 0.02;
    tree.rotation.z = Math.sin(i * 1.7) * tilt;
    tree.rotation.x = Math.cos(i * 1.9) * tilt;

    // Gnarled lower trunk
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, trunkH, 8);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = !isSoftwareGl;
    trunk.receiveShadow = true;
    tree.add(trunk);

    // Two angled boughs branching out high
    for (const side of [-1, 1]) {
      const bough = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.19, trunkH * 0.42, 6),
        barkDarkMat,
      );
      bough.position.set(side * 0.38, trunkH * 0.72, (side > 0 ? 0.2 : -0.2));
      bough.rotation.z = side * -0.48;
      bough.rotation.y = side * 0.35;
      tree.add(bough);
    }

    // Classic Andalusian Stone Pine Umbrella Canopies (3 layered squashed discs)
    const crownMat = pineCrownMats[i % pineCrownMats.length];
    const crownCenterY = trunkH + 0.15;

    // Lower wide umbrella tier
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(crownR * 1.05, 0.95, 9), crownMat);
    c1.position.y = crownCenterY;
    c1.scale.set(1, 0.62, 1);
    c1.castShadow = !isSoftwareGl;
    tree.add(c1);

    // Middle tier
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(crownR * 0.82, 0.85, 9), crownMat);
    c2.position.y = crownCenterY + 0.58;
    c2.scale.set(1, 0.65, 1);
    c2.castShadow = !isSoftwareGl;
    tree.add(c2);

    // Top dome
    const c3 = new THREE.Mesh(new THREE.ConeGeometry(crownR * 0.54, 0.75, 8), crownMat);
    c3.position.y = crownCenterY + 1.08;
    c3.scale.set(1, 0.68, 1);
    tree.add(c3);

    group.add(tree);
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

  for (let i = 0; i < rockOffsets.length; i++) {
    const [rdx, rdy, rScale] = rockOffsets[i];
    const mapPx = HUNTING_FOREST_CENTER.x + rdx;
    const mapPy = HUNTING_FOREST_CENTER.y + rdy;
    const gy = getTerrainHeight(mapPx, mapPy);

    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rScale * 0.82, 1), mossRockMat);
    rock.position.set(rdx * WORLD_SCALE, gy + rScale * 0.35, rdy * WORLD_SCALE);
    rock.rotation.set((i * 0.7) % 3, (i * 1.3) % 3, (i * 0.9) % 3);
    rock.scale.set(1, 0.65, 1.15);
    rock.castShadow = !isSoftwareGl;
    rock.receiveShadow = true;
    group.add(rock);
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

  // --- 6. Soaring Eagles / Birds of Prey (Aves del Pinar) ---
  const eagleMat = new THREE.MeshStandardMaterial({ color: 0x2d2116, roughness: 0.75 });
  const eagleBeakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
  const eagleWingMat = new THREE.MeshStandardMaterial({
    color: 0x3d2f23,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });

  interface SoaringEagle {
    root: THREE.Group;
    wingL: THREE.Group;
    wingR: THREE.Group;
    radius: number;
    altitude: number;
    speed: number;
    phase: number;
  }
  const eagles: SoaringEagle[] = [];

  for (let i = 0; i < 4; i++) {
    const eRoot = new THREE.Group();
    // Fuselage body
    const eBody = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.95, 6), eagleMat);
    eBody.rotation.x = Math.PI / 2;
    // Hooked beak
    const eBeak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.25, 4), eagleBeakMat);
    eBeak.rotation.x = Math.PI / 2;
    eBeak.position.z = 0.55;
    // Tail fan
    const eTail = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.38), eagleWingMat);
    eTail.rotation.x = Math.PI / 2;
    eTail.position.z = -0.52;
    eRoot.add(eBody, eBeak, eTail);

    // Left Wing Pivot
    const wingL = new THREE.Group();
    wingL.position.set(0.15, 0.02, 0.05);
    const wMeshL = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.42), eagleWingMat);
    wMeshL.rotation.x = Math.PI / 2;
    wMeshL.position.x = 0.6;
    wingL.add(wMeshL);
    eRoot.add(wingL);

    // Right Wing Pivot
    const wingR = new THREE.Group();
    wingR.position.set(-0.15, 0.02, 0.05);
    const wMeshR = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.42), eagleWingMat);
    wMeshR.rotation.x = Math.PI / 2;
    wMeshR.position.x = -0.6;
    wingR.add(wMeshR);
    eRoot.add(wingR);

    eRoot.castShadow = !isSoftwareGl;
    group.add(eRoot);

    eagles.push({
      root: eRoot,
      wingL,
      wingR,
      radius: 5.5 + i * 1.8,
      altitude: 13.5 + i * 1.4,
      speed: 0.55 - i * 0.07,
      phase: i * 1.6,
    });
  }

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
    // 1. Soaring Eagles flight orbits & wing flapping
    for (let i = 0; i < eagles.length; i++) {
      const e = eagles[i];
      const ang = elapsed * e.speed + e.phase;
      const ex = Math.cos(ang) * e.radius;
      const ez = Math.sin(ang) * e.radius;
      e.root.position.set(ex, e.altitude + Math.sin(elapsed * 1.2 + i) * 0.6, ez);

      // Point forward along orbit path + banking into the turn
      e.root.rotation.y = -ang + Math.PI / 2;
      e.root.rotation.z = -0.22; // Bank angle

      // Periodic wing flap & glide: flap for a few beats, then soar flat
      const flapCycle = Math.sin(elapsed * 4.2 + i * 1.2);
      const isGliding = Math.sin(elapsed * 0.8 + i) > 0.25;
      const flapAmp = isGliding ? 0.06 : 0.38;
      e.wingL.rotation.z = flapCycle * flapAmp;
      e.wingR.rotation.z = -flapCycle * flapAmp;
    }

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

  return { group, cabinHitProxy, forestHitProxy, animate };
}

