import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Layers, MapPin, Navigation, X } from 'lucide-react';
import {
  LAKE_CENTER,
  LAKE_PIER_LAND,
  LAKE_PIER_TIP,
  OCEAN_PIER_LAND,
  OCEAN_PIER_TIP,
  UNDERSEA_TUNNEL,
  getLakeContourRadius,
  getOceanShoreX,
  getWestOceanShoreX,
} from '../shared/constants.ts';
import { LIVESTOCK_PARCELS, LIVESTOCK_ZONE_BOUNDS } from '../shared/livestock.ts';
import { LOST_FOREST_ENTRANCE_SPOT } from '../shared/lostForest.ts';
import {
  JEREZ_MAP_BOUNDS,
  JEREZ_ROUNDABOUTS,
  MAP_WORLD_SCALE,
  WORLD_CATEGORY_META,
  WORLD_MAP_ROADS,
  buildWorldPoiRegistry,
  computeWorldRoute,
  getWorldMapBounds,
  type ActiveNavigationRoute,
  type WorldPoiCategory,
  type WorldPoiDef,
} from '../shared/worldMapRegistry.ts';
import { getTerrainHeight } from '../game/alcalaModels3D.ts';

interface WorldMapModalProps {
  playerX: number;
  playerY: number;
  playerYaw: number;
  activeRoute: ActiveNavigationRoute | null;
  remainingDistanceMeters: number | null;
  properties: Array<{ slug: string; name?: string; ownerName?: string | null; ownerUserId?: number | null }>;
  onClose: () => void;
  onStartRoute: (route: ActiveNavigationRoute) => void;
  onCancelRoute: () => void;
}

const BOUNDS = getWorldMapBounds();
const BASE_TEX_W = 1170; // ~7800 / 6.66 (fast bake, crisp hillshading, ~16ms)
const BASE_TEX_H = Math.round((BOUNDS.height / BOUNDS.width) * BASE_TEX_W);

// Cached module-level offscreen terrain canvas so reopening the map is instant (0ms re-bake!)
let cachedBaseMapCanvas: HTMLCanvasElement | null = null;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function getOrBakeTopographicBase(): HTMLCanvasElement {
  if (cachedBaseMapCanvas) return cachedBaseMapCanvas;

  const canvas = document.createElement('canvas');
  canvas.width = BASE_TEX_W;
  canvas.height = BASE_TEX_H;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(BASE_TEX_W, BASE_TEX_H);
  const data = img.data;

  // Height grid for crisp hillshading & contour isolines
  const hGrid = new Float32Array(BASE_TEX_W * BASE_TEX_H);
  for (let py = 0; py < BASE_TEX_H; py++) {
    const wy = BOUNDS.minY + (py / (BASE_TEX_H - 1)) * BOUNDS.height;
    for (let px = 0; px < BASE_TEX_W; px++) {
      const wx = BOUNDS.minX + (px / (BASE_TEX_W - 1)) * BOUNDS.width;
      hGrid[py * BASE_TEX_W + px] = getTerrainHeight(wx, wy);
    }
  }

  const cDeepSea: [number, number, number] = [20, 62, 92];
  const cMidSea: [number, number, number] = [31, 96, 128];
  const cShallowSea: [number, number, number] = [56, 146, 162];
  const cFoam: [number, number, number] = [196, 228, 226];
  const cSand: [number, number, number] = [220, 198, 152];
  const cLowGrass: [number, number, number] = [132, 160, 102];
  const cMeadow: [number, number, number] = [112, 146, 86];
  const cPineForest: [number, number, number] = [58, 96, 62];
  const cDeepForest: [number, number, number] = [44, 78, 52];
  const cSierraGreen: [number, number, number] = [136, 134, 98];
  const cSierraRock: [number, number, number] = [154, 146, 134];
  const cAlcalaUrban: [number, number, number] = [208, 198, 182];
  const cJerezUrban: [number, number, number] = [188, 180, 166];
  const cPasture: [number, number, number] = [126, 164, 92];

  const lx = -0.64;
  const ly = -0.58;
  const lz = 0.5;

  for (let py = 0; py < BASE_TEX_H; py++) {
    const wy = BOUNDS.minY + (py / (BASE_TEX_H - 1)) * BOUNDS.height;
    const eastShore = getOceanShoreX(wy);
    const westShore = getWestOceanShoreX(wy);

    for (let px = 0; px < BASE_TEX_W; px++) {
      const wx = BOUNDS.minX + (px / (BASE_TEX_W - 1)) * BOUNDS.width;
      const idx = py * BASE_TEX_W + px;
      const h = hGrid[idx];

      // Slope normal from neighboring grid heights
      const hL = hGrid[py * BASE_TEX_W + Math.max(0, px - 1)];
      const hR = hGrid[py * BASE_TEX_W + Math.min(BASE_TEX_W - 1, px + 1)];
      const hU = hGrid[Math.max(0, py - 1) * BASE_TEX_W + px];
      const hD = hGrid[Math.min(BASE_TEX_H - 1, py + 1) * BASE_TEX_W + px];
      let nx = (hL - hR) * 2.15;
      let ny = (hU - hD) * 2.15;
      const nz = 1.0;
      const nLen = Math.hypot(nx, ny, nz);
      nx /= nLen;
      ny /= nLen;
      const ndl = clamp(nx * lx + ny * ly + (nz / nLen) * lz, 0.25, 1.0);
      const shade = 0.62 + ndl * 0.52;

      const dSea = Math.min(eastShore - wx, wx - westShore);
      let rgb: [number, number, number];

      if (dSea > 14) {
        // Real ocean strait bathymetry
        if (dSea < 34) {
          rgb = mixRgb(cFoam, cShallowSea, (dSea - 14) / 20);
        } else if (dSea < 105) {
          rgb = mixRgb(cShallowSea, cMidSea, (dSea - 34) / 71);
        } else {
          rgb = mixRgb(cMidSea, cDeepSea, clamp((dSea - 105) / 180, 0, 1));
        }
        // Subtle wave bathymetry ripple
        const ripple = Math.sin(wx * 0.032 + wy * 0.018) * 3;
        rgb = [rgb[0] + ripple, rgb[1] + ripple * 1.1, rgb[2] + ripple * 1.3];
      } else {
        // Land biomes
        const noise = (hash2d(Math.floor(wx / 42), Math.floor(wy / 42)) - 0.5) * 14;
        const elevT = clamp((h - 0.2) / 5.5, 0, 1);
        rgb = mixRgb(cMeadow, cLowGrass, clamp(h * 0.35, 0, 1));
        if (elevT > 0.28) {
          rgb = mixRgb(rgb, cSierraGreen, clamp((elevT - 0.28) / 0.35, 0, 1));
        }
        if (elevT > 0.62) {
          rgb = mixRgb(rgb, cSierraRock, clamp((elevT - 0.62) / 0.38, 0, 1));
        }

        // Golden beach band along both shores
        const dCoast = -dSea;
        if (dCoast < 88) {
          const sandW = 1 - clamp((dCoast - 22) / 66, 0, 1);
          rgb = mixRgb(rgb, cSand, sandW * 0.92);
        }

        // Gran Pinar del Sur & Pinar de Caza lush forest canopy
        const dSouthPine = Math.hypot((wx - 580) * 0.72, wy - 1830);
        if (dSouthPine < 660) {
          const fW = 1 - clamp((dSouthPine - 180) / 480, 0, 1);
          rgb = mixRgb(rgb, cPineForest, fW * 0.76);
        }

        // El Bosque Perdido north of Jerez
        const dLostForest = Math.hypot((wx - LOST_FOREST_ENTRANCE_SPOT.x) * 0.72, wy - (LOST_FOREST_ENTRANCE_SPOT.y - 240));
        if (dLostForest < 860) {
          const fW = 1 - clamp((dLostForest - 240) / 620, 0, 1);
          rgb = mixRgb(rgb, cDeepForest, fW * 0.85);
        }

        // La Coracha woodland near lake
        const dCoracha = Math.hypot(wx - 340, wy - 860);
        if (dCoracha < 280) {
          rgb = mixRgb(rgb, cPineForest, (1 - dCoracha / 280) * 0.55);
        }

        // Urban Alcalá de los Gazules warm limestone fabric
        if (wx > 220 && wx < 1640 && wy > 110 && wy < 1180) {
          const uDist = Math.hypot((wx - 940) / 720, (wy - 590) / 560);
          if (uDist < 1) {
            rgb = mixRgb(rgb, cAlcalaUrban, (1 - uDist) * 0.58);
          }
        }

        // Jerez de la Frontera urban district footprint
        if (
          wx >= JEREZ_MAP_BOUNDS.minX + 160 &&
          wx <= JEREZ_MAP_BOUNDS.maxX - 100 &&
          wy >= 340 &&
          wy <= 1620
        ) {
          rgb = mixRgb(rgb, cJerezUrban, 0.72);
        }

        // Zona Ganadera agricultural pasture grid
        if (
          wx >= LIVESTOCK_ZONE_BOUNDS.minX &&
          wx <= LIVESTOCK_ZONE_BOUNDS.maxX &&
          wy >= LIVESTOCK_ZONE_BOUNDS.minY &&
          wy <= LIVESTOCK_ZONE_BOUNDS.maxY
        ) {
          rgb = mixRgb(rgb, cPasture, 0.6);
        }

        // Apply subtle topographic contour isolines on land hills/mountains
        const contourMod = Math.abs(((h * 1.15) % 1) - 0.5);
        const contourDarken = h > 1.25 && contourMod < 0.045 ? 0.84 : 1.0;

        rgb = [
          (rgb[0] + noise) * shade * contourDarken,
          (rgb[1] + noise) * shade * contourDarken,
          (rgb[2] + noise * 0.8) * shade * contourDarken,
        ];
      }

      const o = idx * 4;
      data[o] = clamp(Math.round(rgb[0]), 0, 255);
      data[o + 1] = clamp(Math.round(rgb[1]), 0, 255);
      data[o + 2] = clamp(Math.round(rgb[2]), 0, 255);
      data[o + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const toCanvasX = (wx: number) => ((wx - BOUNDS.minX) / BOUNDS.width) * BASE_TEX_W;
  const toCanvasY = (wy: number) => ((wy - BOUNDS.minY) / BOUNDS.height) * BASE_TEX_H;
  const pxScale = BASE_TEX_W / BOUNDS.width;

  // --- Soft forested canopy clusters (subtle aerial AAA texture) ---
  ctx.save();
  const drawForestCluster = (cx: number, cy: number, rx: number, ry: number, count: number, color: string) => {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const a = hash2d(i * 1.3, cx * 0.01) * Math.PI * 2;
      const r = Math.sqrt(hash2d(i * 2.1, cy * 0.01));
      const tx = cx + Math.cos(a) * rx * r;
      const ty = cy + Math.sin(a) * ry * r;
      if (tx < getOceanShoreX(ty) + 45 && tx > getWestOceanShoreX(ty) - 45) continue;
      const rad = (10 + hash2d(i, cx) * 14) * pxScale;
      ctx.beginPath();
      ctx.arc(toCanvasX(tx), toCanvasY(ty), Math.max(1.5, rad), 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawForestCluster(580, 1820, 560, 420, 180, 'rgba(32, 68, 42, 0.34)');
  drawForestCluster(LOST_FOREST_ENTRANCE_SPOT.x, LOST_FOREST_ENTRANCE_SPOT.y - 260, 680, 480, 220, 'rgba(24, 54, 36, 0.38)');
  drawForestCluster(480, -320, 480, 260, 90, 'rgba(48, 82, 46, 0.25)');
  ctx.restore();

  // --- Fishing Lake (exact contour polygon!) ---
  ctx.save();
  ctx.beginPath();
  const lakeSteps = 64;
  for (let i = 0; i <= lakeSteps; i++) {
    const ang = (i / lakeSteps) * Math.PI * 2;
    const r = getLakeContourRadius(ang);
    const lx2 = toCanvasX(LAKE_CENTER.x + Math.cos(ang) * r);
    const ly2 = toCanvasY(LAKE_CENTER.y + Math.sin(ang) * r);
    if (i === 0) ctx.moveTo(lx2, ly2);
    else ctx.lineTo(lx2, ly2);
  }
  ctx.closePath();
  ctx.fillStyle = '#2d8ba3';
  ctx.fill();
  ctx.strokeStyle = '#dfd0a8';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Lake pier
  ctx.beginPath();
  ctx.moveTo(toCanvasX(LAKE_PIER_LAND.x), toCanvasY(LAKE_PIER_LAND.y));
  ctx.lineTo(toCanvasX(LAKE_PIER_TIP.x), toCanvasY(LAKE_PIER_TIP.y));
  ctx.strokeStyle = '#8b623c';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Ocean pier
  ctx.beginPath();
  ctx.moveTo(toCanvasX(OCEAN_PIER_LAND.x), toCanvasY(OCEAN_PIER_LAND.y));
  ctx.lineTo(toCanvasX(OCEAN_PIER_TIP.x), toCanvasY(OCEAN_PIER_TIP.y));
  ctx.strokeStyle = '#9c7246';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // --- Urban block footprints (Alcalá white roofs & Jerez blocks) ---
  ctx.save();
  // Livestock 6 parcels (exact rectangles)
  for (const parcel of LIVESTOCK_PARCELS) {
    const x0 = toCanvasX(parcel.mapX - parcel.width * 0.5);
    const y0 = toCanvasY(parcel.mapY - parcel.height * 0.5);
    const w = parcel.width * pxScale;
    const h = parcel.height * (BASE_TEX_H / BOUNDS.height);
    ctx.fillStyle = 'rgba(148, 184, 96, 0.58)';
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = 'rgba(92, 118, 56, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x0, y0, w, h);
  }

  // Área Sur commercial mall roof footprint
  ctx.fillStyle = 'rgba(226, 224, 218, 0.88)';
  ctx.strokeStyle = 'rgba(120, 128, 138, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.fillRect(toCanvasX(-2470), toCanvasY(-70), 460 * pxScale, 220 * (BASE_TEX_H / BOUNDS.height));
  ctx.strokeRect(toCanvasX(-2470), toCanvasY(-70), 460 * pxScale, 220 * (BASE_TEX_H / BOUNDS.height));

  // Subtle Jerez architectural blocks between avenues
  ctx.fillStyle = 'rgba(218, 206, 188, 0.68)';
  const jerezBlockX = [-2960, -2560, -2160, -1780];
  const jerezBlockY = [540, 1020, 1280];
  for (const bx of jerezBlockX) {
    for (const by of jerezBlockY) {
      if (bx === -2160 && by === 1020) continue; // Keep Plaza del Arenal open
      ctx.fillRect(toCanvasX(bx), toCanvasY(by), 260 * pxScale, 155 * (BASE_TEX_H / BOUNDS.height));
    }
  }

  // Plaza del Arenal warm stone diamond
  ctx.fillStyle = '#e5dac7';
  ctx.strokeStyle = '#b4a58c';
  ctx.lineWidth = 1;
  ctx.fillRect(toCanvasX(-2395), toCanvasY(845), 310 * pxScale, 250 * (BASE_TEX_H / BOUNDS.height));
  ctx.strokeRect(toCanvasX(-2395), toCanvasY(845), 310 * pxScale, 250 * (BASE_TEX_H / BOUNDS.height));

  // Alcalá historical whitewashed rooftops scatter (light & organic)
  for (let i = 0; i < 65; i++) {
    const rx = 460 + hash2d(i * 3.1, 1.7) * 980;
    const ry = 220 + hash2d(i * 1.9, 8.3) * 740;
    if (Math.hypot(rx - LAKE_CENTER.x, ry - LAKE_CENTER.y) < 165) continue;
    if (Math.abs(ry - 790) < 34) continue;
    const rw = (22 + hash2d(i, 4.1) * 26) * pxScale;
    const rh = (18 + hash2d(i, 7.2) * 20) * (BASE_TEX_H / BOUNDS.height);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(182, 118, 86, 0.45)' : 'rgba(244, 240, 232, 0.6)';
    ctx.fillRect(toCanvasX(rx), toCanvasY(ry), rw, rh);
  }
  ctx.restore();

  // --- Road Network (two-pass casing + surface for razor-sharp cartography) ---
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawRoadPass = (pass: 'casing' | 'fill') => {
    for (const road of WORLD_MAP_ROADS) {
      if (road.invisible || road.pts.length < 2) continue;
      ctx.beginPath();
      road.pts.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(toCanvasX(x), toCanvasY(y));
        else ctx.lineTo(toCanvasX(x), toCanvasY(y));
      });

      const baseW = Math.max(1.2, road.widthPx * pxScale);
      if (road.kind === 'tunnel') {
        if (pass === 'casing') {
          ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(12, 74, 110, 0.85)';
          ctx.lineWidth = Math.max(4.5, baseW + 2.6);
          ctx.stroke();
        } else {
          ctx.setLineDash([7, 5]);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = Math.max(2.2, baseW * 0.56);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      } else if (road.kind === 'trail') {
        if (pass === 'casing') continue;
        ctx.setLineDash([4, 3.5]);
        ctx.strokeStyle = 'rgba(198, 174, 128, 0.88)';
        ctx.lineWidth = Math.max(1.3, baseW * 0.52);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (road.kind === 'stone') {
        if (pass === 'casing') {
          ctx.strokeStyle = 'rgba(104, 92, 76, 0.5)';
          ctx.lineWidth = baseW + 1.4;
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#efe9dc';
          ctx.lineWidth = Math.max(1.5, baseW * 0.78);
          ctx.stroke();
        }
      } else if (road.kind === 'highway') {
        if (pass === 'casing') {
          ctx.strokeStyle = 'rgba(30, 38, 46, 0.88)';
          ctx.lineWidth = baseW + 2.2;
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#e5dcc9';
          ctx.lineWidth = Math.max(2.6, baseW * 0.78);
          ctx.stroke();
        }
      } else if (road.kind === 'jerez-avenue' || road.kind === 'car') {
        if (pass === 'casing') {
          ctx.strokeStyle = 'rgba(38, 44, 52, 0.78)';
          ctx.lineWidth = baseW + 1.8;
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#e6e0d4';
          ctx.lineWidth = Math.max(2.2, baseW * 0.74);
          ctx.stroke();
        }
      } else {
        if (pass === 'casing') {
          ctx.strokeStyle = 'rgba(54, 58, 64, 0.6)';
          ctx.lineWidth = baseW + 1.2;
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#ebe6dc';
          ctx.lineWidth = Math.max(1.5, baseW * 0.7);
          ctx.stroke();
        }
      }
    }
  };

  drawRoadPass('casing');
  drawRoadPass('fill');

  // Jerez roundabouts
  for (const rb of JEREZ_ROUNDABOUTS) {
    const cx = toCanvasX(rb.cx);
    const cy = toCanvasY(rb.cy);
    ctx.beginPath();
    ctx.arc(cx, cy, rb.outerPx * pxScale, 0, Math.PI * 2);
    ctx.fillStyle = '#e6e0d4';
    ctx.fill();
    ctx.strokeStyle = 'rgba(38, 44, 52, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, rb.innerPx * pxScale, 0, Math.PI * 2);
    ctx.fillStyle = '#759d62';
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 72, 54, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();

  // --- Subtle cartographic graticule ---
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = -3000; gx <= 3000; gx += 1000) {
    const cx = toCanvasX(gx);
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, BASE_TEX_H);
    ctx.stroke();
  }
  for (let gy = -2000; gy <= 3000; gy += 1000) {
    const cy = toCanvasY(gy);
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(BASE_TEX_W, cy);
    ctx.stroke();
  }
  ctx.restore();

  // Tunnel entrance portals
  ctx.save();
  for (const px of [UNDERSEA_TUNNEL.eastPortalX, UNDERSEA_TUNNEL.westPortalX]) {
    ctx.beginPath();
    ctx.arc(toCanvasX(px), toCanvasY(UNDERSEA_TUNNEL.y), 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#0ea5e9';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();

  // Soft cartographic vignette framing edges
  const vig = ctx.createRadialGradient(
    BASE_TEX_W * 0.5,
    BASE_TEX_H * 0.5,
    BASE_TEX_W * 0.34,
    BASE_TEX_W * 0.5,
    BASE_TEX_H * 0.5,
    BASE_TEX_W * 0.68,
  );
  vig.addColorStop(0, 'rgba(8, 16, 24, 0)');
  vig.addColorStop(1, 'rgba(8, 16, 24, 0.36)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, BASE_TEX_W, BASE_TEX_H);

  cachedBaseMapCanvas = canvas;
  return canvas;
}

function drawGlyph(ctx: CanvasRenderingContext2D, glyph: string, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 1.65;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (glyph) {
    case 'activity': {
      // Dynamic diamond/star burst
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.62);
      ctx.lineTo(cx + r * 0.52, cy);
      ctx.lineTo(cx, cy + r * 0.62);
      ctx.lineTo(cx - r * 0.52, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'compass': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.68);
      ctx.lineTo(cx + r * 0.36, cy + r * 0.44);
      ctx.lineTo(cx, cy + r * 0.22);
      ctx.lineTo(cx - r * 0.36, cy + r * 0.44);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'spark': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.65);
      ctx.lineTo(cx + r * 0.2, cy - r * 0.2);
      ctx.lineTo(cx + r * 0.65, cy);
      ctx.lineTo(cx + r * 0.2, cy + r * 0.2);
      ctx.lineTo(cx, cy + r * 0.65);
      ctx.lineTo(cx - r * 0.2, cy + r * 0.2);
      ctx.lineTo(cx - r * 0.65, cy);
      ctx.lineTo(cx - r * 0.2, cy - r * 0.2);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'shop': {
      ctx.strokeRect(cx - r * 0.46, cy - r * 0.22, r * 0.92, r * 0.72);
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.22, r * 0.28, Math.PI, 0, false);
      ctx.stroke();
      break;
    }
    case 'farm': {
      // Barn roofline
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.56, cy + r * 0.05);
      ctx.lineTo(cx, cy - r * 0.55);
      ctx.lineTo(cx + r * 0.56, cy + r * 0.05);
      ctx.stroke();
      ctx.strokeRect(cx - r * 0.4, cy + r * 0.04, r * 0.8, r * 0.48);
      break;
    }
    case 'route': {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.48, cy + r * 0.4);
      ctx.quadraticCurveTo(cx - r * 0.1, cy - r * 0.45, cx + r * 0.48, cy - r * 0.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - r * 0.46, cy + r * 0.4, r * 0.16, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.46, cy - r * 0.25, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default: {
      // Monument / landmark pillar
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.5, cy + r * 0.48);
      ctx.lineTo(cx + r * 0.5, cy + r * 0.48);
      ctx.moveTo(cx - r * 0.34, cy - r * 0.16);
      ctx.lineTo(cx - r * 0.34, cy + r * 0.44);
      ctx.moveTo(cx, cy - r * 0.16);
      ctx.lineTo(cx, cy + r * 0.44);
      ctx.moveTo(cx + r * 0.34, cy - r * 0.16);
      ctx.lineTo(cx + r * 0.34, cy + r * 0.44);
      ctx.moveTo(cx - r * 0.52, cy - r * 0.18);
      ctx.lineTo(cx, cy - r * 0.58);
      ctx.lineTo(cx + r * 0.52, cy - r * 0.18);
      ctx.closePath();
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  playerX,
  playerY,
  playerYaw,
  activeRoute,
  remainingDistanceMeters,
  properties,
  onClose,
  onStartRoute,
  onCancelRoute,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedPoi, setSelectedPoi] = useState<WorldPoiDef | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);

  const pois = useMemo(() => buildWorldPoiRegistry({ properties }), [properties]);

  // Camera state lives in a ref for smooth 60fps gestures without React re-render lag
  const viewRef = useRef({
    cx: -650,
    cy: 900,
    zoom: 1.0,
    targetCx: -650,
    targetCy: 900,
    targetZoom: 1.0,
    fitScale: 0.15,
    width: 1000,
    height: 700,
  });

  // Active pointer tracker for smooth mouse drag + multi-touch pinch-to-zoom
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<{
    isDragging: boolean;
    movedDist: number;
    lastMidX: number;
    lastMidY: number;
    lastPinchDist: number | null;
    downX: number;
    downY: number;
  }>({
    isDragging: false,
    movedDist: 0,
    lastMidX: 0,
    lastMidY: 0,
    lastPinchDist: null,
    downX: 0,
    downY: 0,
  });

  // Rendered clickable markers for accurate pointer hit testing
  const hitMarkersRef = useRef<Array<{ poi: WorldPoiDef; sx: number; sy: number; r: number }>>([]);
  const selectedPoiIdRef = useRef<string | null>(null);
  selectedPoiIdRef.current = selectedPoi?.id ?? null;

  const activeRouteRef = useRef<ActiveNavigationRoute | null>(activeRoute);
  activeRouteRef.current = activeRoute;

  const playerRef = useRef({ x: playerX, y: playerY, yaw: playerYaw });
  playerRef.current = { x: playerX, y: playerY, yaw: playerYaw };

  const clampCamera = useCallback((cx: number, cy: number, zoom: number) => {
    const v = viewRef.current;
    const z = clamp(zoom, 0.78, 5.4);
    const scale = v.fitScale * z;
    const halfW = v.width / (2 * scale);
    const halfH = v.height / (2 * scale);
    const padX = 520;
    const padY = 480;
    const minX = BOUNDS.minX - padX + Math.min(halfW, BOUNDS.width * 0.45);
    const maxX = BOUNDS.maxX + padX - Math.min(halfW, BOUNDS.width * 0.45);
    const minY = BOUNDS.minY - padY + Math.min(halfH, BOUNDS.height * 0.45);
    const maxY = BOUNDS.maxY + padY - Math.min(halfH, BOUNDS.height * 0.45);
    return {
      cx: minX <= maxX ? clamp(cx, minX, maxX) : (BOUNDS.minX + BOUNDS.maxX) * 0.5,
      cy: minY <= maxY ? clamp(cy, minY, maxY) : (BOUNDS.minY + BOUNDS.maxY) * 0.5,
      zoom: z,
    };
  }, []);

  // Compute crisp initial framing showing all playable regions comfortably
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const w = Math.max(320, rect.width);
    const h = Math.max(320, rect.height);
    const v = viewRef.current;
    v.width = w;
    v.height = h;
    // Frame the full active landmass (from Jerez west edge to East Alcalá & Bosque Perdido to Ganadería)
    v.fitScale = Math.min(w / 6200, h / 4600);
    // Start nicely framed showing both Alcalá and Jerez + strait
    const startZoom = w < 640 ? 1.0 : 1.08;
    const startCx = w < 640 ? -620 : -560;
    const startCy = 960;
    v.cx = startCx;
    v.cy = startCy;
    v.zoom = startZoom;
    v.targetCx = startCx;
    v.targetCy = startCy;
    v.targetZoom = startZoom;
  }, []);

  // Close with Esc or M
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'm') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Main render loop (smooth easing + animated blue route flow)
  useEffect(() => {
    const baseCanvas = getOrBakeTopographicBase();
    let raf = 0;
    let lastT = performance.now();
    let animT = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastT) * 0.001);
      lastT = now;
      animT += dt;

      const el = containerRef.current;
      const canvas = canvasRef.current;
      if (!el || !canvas) {
        raf = requestAnimationFrame(renderFrame);
        return;
      }

      const rect = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(320, Math.round(rect.width));
      const ch = Math.max(320, Math.round(rect.height));

      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }

      const v = viewRef.current;
      v.width = cw;
      v.height = ch;
      v.fitScale = Math.min(cw / 6200, ch / 4600);

      // Smooth exponential damping for wheel zoom and recenter transitions
      const damp = 1 - Math.exp(-13 * dt);
      v.cx += (v.targetCx - v.cx) * damp;
      v.cy += (v.targetCy - v.cy) * damp;
      v.zoom += (v.targetZoom - v.zoom) * damp;

      const scale = v.fitScale * v.zoom;
      const toScreenX = (wx: number) => cw * 0.5 + (wx - v.cx) * scale;
      const toScreenY = (wy: number) => ch * 0.5 + (wy - v.cy) * scale;

      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep ocean slate background around world edges
      ctx.fillStyle = '#0e2436';
      ctx.fillRect(0, 0, cw, ch);

      // Draw cached high-detail topographic world
      const dstX = toScreenX(BOUNDS.minX);
      const dstY = toScreenY(BOUNDS.minY);
      const dstW = BOUNDS.width * scale;
      const dstH = BOUNDS.height * scale;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(baseCanvas, dstX, dstY, dstW, dstH);

      // --- Subtle Water Typography ---
      ctx.save();
      const straitX = toScreenX(-520);
      const straitY = toScreenY(260);
      ctx.font = 'italic 600 12px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(210, 238, 250, 0.52)';
      ctx.letterSpacing = '3px';
      ctx.fillText('ESTRECHO DEL OESTE', straitX, straitY);
      ctx.restore();

      // --- Active Blue Glowing Route ---
      const route = activeRouteRef.current;
      if (route && route.waypoints.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const traceRoute = () => {
          ctx.beginPath();
          route.waypoints.forEach((wp, i) => {
            const sx = toScreenX(wp.x);
            const sy = toScreenY(wp.y);
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          });
        };

        // Soft outer halo
        traceRoute();
        ctx.strokeStyle = 'rgba(14, 165, 233, 0.34)';
        ctx.lineWidth = Math.max(8, 12 * Math.min(1.3, v.zoom * 0.7));
        ctx.stroke();

        // Crisp blue core
        traceRoute();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = Math.max(3.6, 5 * Math.min(1.25, v.zoom * 0.65));
        ctx.stroke();

        // Animated marching light pulses flowing toward destination
        traceRoute();
        ctx.setLineDash([12, 16]);
        ctx.lineDashOffset = -animT * 52;
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.setLineDash([]);

        // Destination beacon ring
        const dx = toScreenX(route.destinationX);
        const dy = toScreenY(route.destinationY);
        const pulseR = 11 + ((animT * 1.1) % 1) * 14;
        ctx.beginPath();
        ctx.arc(dx, dy, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - ((animT * 1.1) % 1)) * 0.85})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // --- Collision-aware Region Typography & Category POI Markers ---
      const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const hits: Array<{ poi: WorldPoiDef; sx: number; sy: number; r: number }> = [];

      const overlaps = (x1: number, y1: number, x2: number, y2: number) => {
        for (const b of placedBoxes) {
          if (x1 < b.x2 && x2 > b.x1 && y1 < b.y2 && y2 > b.y1) return true;
        }
        return false;
      };

      // Pass 1: Macro city & region titles
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const poi of pois) {
        if (!poi.isRegionLabel) continue;
        const sx = toScreenX(poi.x);
        const sy = toScreenY(poi.y);
        if (sx < -120 || sx > cw + 120 || sy < -60 || sy > ch + 60) continue;

        const label = (poi.shortName ?? poi.name).toUpperCase();
        const isMainCity = poi.id === 'region-alcala' || poi.id === 'region-jerez';
        const fontSize = isMainCity ? clamp(13 + v.zoom * 2.5, 13, 21) : clamp(10 + v.zoom * 1.4, 10, 15);
        // Gently fade macro city titles when deeply zoomed in so street icons stay clean
        const alpha = isMainCity ? clamp(1.35 - v.zoom * 0.16, 0.42, 0.96) : clamp(1.2 - v.zoom * 0.14, 0.35, 0.86);

        ctx.font = `800 ${fontSize}px "Inter", system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = `rgba(12, 20, 28, ${alpha * 0.88})`;
        ctx.strokeText(label, sx, sy);
        ctx.fillStyle = `rgba(255, 252, 244, ${alpha})`;
        ctx.fillText(label, sx, sy);

        hits.push({ poi, sx, sy, r: 28 });
        const tw = ctx.measureText(label).width;
        placedBoxes.push({ x1: sx - tw * 0.5 - 4, y1: sy - fontSize * 0.6, x2: sx + tw * 0.5 + 4, y2: sy + fontSize * 0.6 });
      }
      ctx.restore();

      // Pass 2: Important POI Markers sorted by priority (highest first)
      const visiblePois = pois
        .filter((p) => !p.isRegionLabel && (v.zoom >= p.minZoom || p.id === selectedPoiIdRef.current || p.id === route?.destinationId))
        .sort((a, b) => {
          const aSel = a.id === selectedPoiIdRef.current || a.id === route?.destinationId ? 1000 : 0;
          const bSel = b.id === selectedPoiIdRef.current || b.id === route?.destinationId ? 1000 : 0;
          return bSel + b.priority - (aSel + a.priority);
        });

      const isMobile = cw < 640;
      for (const poi of visiblePois) {
        const sx = toScreenX(poi.x);
        const sy = toScreenY(poi.y);
        if (sx < -32 || sx > cw + 32 || sy < -32 || sy > ch + 32) continue;

        const isSelected = poi.id === selectedPoiIdRef.current;
        const isRouteDest = poi.id === route?.destinationId;
        const meta = WORLD_CATEGORY_META[poi.category];
        const r = isSelected || isRouteDest ? 13 : isMobile ? 10.5 : 11;

        // Avoid overlapping icons unless selected / active route destination
        if (!isSelected && !isRouteDest && overlaps(sx - r - 2, sy - r - 2, sx + r + 2, sy + r + 2)) {
          continue;
        }

        // Crisp circular marker badge
        ctx.save();
        ctx.shadowColor = isRouteDest ? 'rgba(56, 189, 248, 0.9)' : 'rgba(0, 0, 0, 0.42)';
        ctx.shadowBlur = isSelected || isRouteDest ? 12 : 6;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = isRouteDest ? '#0284c7' : meta.bg;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = isSelected || isRouteDest ? 2.6 : 1.7;
        ctx.strokeStyle = isSelected ? '#fde047' : '#ffffff';
        ctx.stroke();

        drawGlyph(ctx, meta.glyph, sx, sy, r * 0.85);
        ctx.restore();

        hits.push({ poi, sx, sy, r: r + 8 });
        placedBoxes.push({ x1: sx - r - 2, y1: sy - r - 2, x2: sx + r + 2, y2: sy + r + 2 });

        // Adaptive label below marker (only if room exists or selected)
        const text = poi.shortName ?? poi.name;
        const showLabel =
          isSelected ||
          isRouteDest ||
          v.zoom >= Math.max(poi.minZoom + 0.12, isMobile ? 1.0 : 0.82);

        if (showLabel) {
          ctx.save();
          ctx.font = `${isSelected || isRouteDest ? '700' : '600'} ${isMobile ? 10 : 11}px "Inter", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const tw = ctx.measureText(text).width;
          const lx1 = sx - tw * 0.5 - 4;
          const lx2 = sx + tw * 0.5 + 4;
          const ly1 = sy + r + 3;
          const ly2 = ly1 + 14;
          if (isSelected || isRouteDest || !overlaps(lx1, ly1, lx2, ly2)) {
            ctx.lineWidth = 3.2;
            ctx.strokeStyle = 'rgba(10, 16, 24, 0.9)';
            ctx.strokeText(text, sx, ly1);
            ctx.fillStyle = isSelected ? '#fef08a' : isRouteDest ? '#bae6fd' : '#f8fafc';
            ctx.fillText(text, sx, ly1);
            placedBoxes.push({ x1: lx1, y1: ly1, x2: lx2, y2: ly2 });
          }
          ctx.restore();
        }
      }

      hitMarkersRef.current = hits;

      // --- Player Live Position & Heading Arrow ---
      const pl = playerRef.current;
      const psx = toScreenX(pl.x);
      const psy = toScreenY(pl.y);
      ctx.save();
      ctx.translate(psx, psy);
      // Soft blue ground ring
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Orientation arrow (map yaw aligns with 3D yaw where 0 = south/+Z, PI = north/-Z)
      ctx.rotate(-pl.yaw + Math.PI);
      ctx.beginPath();
      ctx.moveTo(0, -10.5);
      ctx.lineTo(7, 7);
      ctx.lineTo(0, 3.2);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fillStyle = '#0284c7';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // --- Minimal Compass Rose (bottom-right) ---
      const compX = cw - 36;
      const compY = ch - 36;
      ctx.save();
      ctx.beginPath();
      ctx.arc(compX, compY, 18, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(13, 24, 34, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(compX, compY - 12);
      ctx.lineTo(compX + 3.5, compY);
      ctx.lineTo(compX - 3.5, compY);
      ctx.closePath();
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(compX, compY + 12);
      ctx.lineTo(compX + 3.5, compY);
      ctx.lineTo(compX - 3.5, compY);
      ctx.closePath();
      ctx.fillStyle = 'rgba(248, 250, 252, 0.75)';
      ctx.fill();
      ctx.font = '700 8px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('N', compX, compY - 13.5);
      ctx.restore();

      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, [pois]);

  // --- Mouse Wheel Zoom (Desktop, anchored cleanly at cursor) ---
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const v = viewRef.current;
      const prevScale = v.fitScale * v.targetZoom;
      const worldX = v.targetCx + (mx - v.width * 0.5) / prevScale;
      const worldY = v.targetCy + (my - v.height * 0.5) / prevScale;

      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      const nextZoom = clamp(v.targetZoom * factor, 0.78, 5.4);
      const nextScale = v.fitScale * nextZoom;

      const nextCx = worldX - (mx - v.width * 0.5) / nextScale;
      const nextCy = worldY - (my - v.height * 0.5) / nextScale;
      const clamped = clampCamera(nextCx, nextCy, nextZoom);
      v.targetCx = clamped.cx;
      v.targetCy = clamped.cy;
      v.targetZoom = clamped.zoom;
    },
    [clampCamera],
  );

  // --- Pointer & Multi-Touch Pinch-to-Zoom + Pan (Desktop & Mobile) ---
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const map = pointersRef.current;
    map.set(e.pointerId, { x: px, y: py });

    const g = gestureRef.current;
    if (map.size === 1) {
      g.isDragging = true;
      g.movedDist = 0;
      g.downX = px;
      g.downY = py;
      g.lastMidX = px;
      g.lastMidY = py;
      g.lastPinchDist = null;
    } else if (map.size >= 2) {
      const pts = Array.from(map.values());
      g.lastMidX = (pts[0].x + pts[1].x) * 0.5;
      g.lastMidY = (pts[0].y + pts[1].y) * 0.5;
      g.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      g.movedDist = 999; // Never trigger click after pinch
    }
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const map = pointersRef.current;
      if (!map.has(e.pointerId)) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      map.set(e.pointerId, { x: px, y: py });

      const v = viewRef.current;
      const g = gestureRef.current;

      if (map.size >= 2) {
        // Two-finger natural pinch-to-zoom + midpoint pan
        const pts = Array.from(map.values());
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);

        const prevScale = v.fitScale * v.targetZoom;
        const anchorWx = v.targetCx + (g.lastMidX - v.width * 0.5) / prevScale;
        const anchorWy = v.targetCy + (g.lastMidY - v.height * 0.5) / prevScale;

        let nextZoom = v.targetZoom;
        if (g.lastPinchDist && g.lastPinchDist > 8) {
          nextZoom = clamp(v.targetZoom * (dist / g.lastPinchDist), 0.78, 5.4);
        }
        const nextScale = v.fitScale * nextZoom;
        const nextCx = anchorWx - (midX - v.width * 0.5) / nextScale;
        const nextCy = anchorWy - (midY - v.height * 0.5) / nextScale;
        const clamped = clampCamera(nextCx, nextCy, nextZoom);
        v.targetCx = clamped.cx;
        v.targetCy = clamped.cy;
        v.targetZoom = clamped.zoom;
        // Immediate follow while pinching feels direct and crisp
        v.cx = clamped.cx;
        v.cy = clamped.cy;
        v.zoom = clamped.zoom;

        g.lastMidX = midX;
        g.lastMidY = midY;
        g.lastPinchDist = dist;
        g.movedDist = 999;
      } else if (g.isDragging) {
        const dx = px - g.lastMidX;
        const dy = py - g.lastMidY;
        g.movedDist += Math.hypot(dx, dy);
        g.lastMidX = px;
        g.lastMidY = py;

        const scale = v.fitScale * v.targetZoom;
        const clamped = clampCamera(v.targetCx - dx / scale, v.targetCy - dy / scale, v.targetZoom);
        v.targetCx = clamped.cx;
        v.targetCy = clamped.cy;
        v.cx = clamped.cx;
        v.cy = clamped.cy;
      }
    },
    [clampCamera],
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const map = pointersRef.current;
    const g = gestureRef.current;
    const wasSingle = map.size === 1;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    map.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (map.size === 1) {
      // Smoothly transition from 2-finger pinch back to 1-finger pan
      const remaining = Array.from(map.values())[0];
      g.lastMidX = remaining.x;
      g.lastMidY = remaining.y;
      g.lastPinchDist = null;
      return;
    }

    if (map.size === 0) {
      g.isDragging = false;
      g.lastPinchDist = null;
      // Treat as marker tap only if player did NOT drag or pinch
      if (wasSingle && g.movedDist < 10) {
        let best: { poi: WorldPoiDef; d: number } | null = null;
        for (const h of hitMarkersRef.current) {
          const d = Math.hypot(px - h.sx, py - h.sy);
          if (d <= h.r && (!best || d < best.d)) {
            best = { poi: h.poi, d };
          }
        }
        setSelectedPoi(best ? best.poi : null);
      }
    }
  }, []);

  const handleCenterPlayer = useCallback(() => {
    const v = viewRef.current;
    const nextZoom = Math.max(v.targetZoom, 1.85);
    const clamped = clampCamera(playerX, playerY, nextZoom);
    v.targetCx = clamped.cx;
    v.targetCy = clamped.cy;
    v.targetZoom = clamped.zoom;
  }, [clampCamera, playerX, playerY]);

  const handleStartRoute = useCallback(() => {
    if (!selectedPoi) return;
    const route = computeWorldRoute(playerX, playerY, selectedPoi);
    onStartRoute(route);
    onClose();
  }, [onClose, onStartRoute, playerX, playerY, selectedPoi]);

  const selectedDistMeters = useMemo(() => {
    if (!selectedPoi) return 0;
    const tx = selectedPoi.routeTargetX ?? selectedPoi.x;
    const ty = selectedPoi.routeTargetY ?? selectedPoi.y;
    return Math.round(Math.hypot(tx - playerX, ty - playerY) * MAP_WORLD_SCALE);
  }, [playerX, playerY, selectedPoi]);

  const legendCategories: WorldPoiCategory[] = [
    'activity',
    'adventure',
    'leisure',
    'shop',
    'landmark',
    'facility',
    'livestock',
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0d1822] text-white select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Mapa Mundial de GTA-Alcalá"
    >
      {/* Top Cartographic Bar (Zero + / - Zoom Buttons!) */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-5 h-13 bg-[#0d1822]/96 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold tracking-wide text-slate-50 leading-none truncate">
              MAPA
            </h2>
            <p className="text-[10.5px] text-slate-400 leading-tight truncate mt-0.5">
              Alcalá · Jerez · Área Sur · Bosque Perdido · Ganadería
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCenterPlayer}
            className="h-9 px-2.5 rounded-lg bg-white/8 hover:bg-white/14 active:scale-95 text-sky-200 border border-white/12 flex items-center gap-1.5 text-xs font-semibold transition"
            aria-label="Centrar en mi ubicación"
            title="Centrar en mi posición actual"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mi posición</span>
          </button>

          <button
            type="button"
            onClick={() => setLegendOpen((p) => !p)}
            className={`h-9 w-9 rounded-lg border flex items-center justify-center transition active:scale-95 ${
              legendOpen
                ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                : 'bg-white/8 hover:bg-white/14 border-white/12 text-slate-200'
            }`}
            aria-label="Mostrar leyenda"
            title="Leyenda de iconos"
          >
            <Layers className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-lg bg-white/8 hover:bg-red-500/25 border border-white/12 text-slate-100 flex items-center justify-center transition active:scale-95"
            aria-label="Cerrar mapa"
            title="Cerrar mapa (M / Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Interactive Full-Viewport Map Canvas */}
      <div ref={containerRef} className="relative flex-1 min-h-0 overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block w-full h-full touch-none cursor-grab active:cursor-grabbing"
        />

        {/* Active Route Bar */}
        {activeRoute && !selectedPoi && (
          <div className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 z-10 w-[min(92vw,420px)] rounded-xl bg-[#0d1822]/94 border border-sky-400/40 shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                Ruta activa
              </div>
              <div className="text-sm font-semibold text-white truncate">
                {activeRoute.destinationName}
              </div>
              <div className="text-[11px] text-slate-300">
                {remainingDistanceMeters ?? activeRoute.totalDistanceMeters} m
                {activeRoute.regionTransition ? ` · ${activeRoute.regionTransition}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={onCancelRoute}
              className="shrink-0 h-9 px-3 rounded-lg bg-white/10 hover:bg-red-500/25 border border-white/15 text-xs font-semibold text-slate-100 transition active:scale-95"
            >
              Cancelar ruta
            </button>
          </div>
        )}

        {/* Discreet Toggleable Legend */}
        {legendOpen && (
          <div className="absolute top-3 right-3 z-20 w-52 rounded-xl bg-[#0d1822]/95 border border-white/15 shadow-2xl p-3 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Leyenda
            </div>
            <div className="space-y-1.5">
              {legendCategories.map((cat) => {
                const m = WORLD_CATEGORY_META[cat];
                return (
                  <div key={cat} className="flex items-center gap-2 text-xs text-slate-200">
                    <span
                      className="w-3 h-3 rounded-full border border-white/75 shrink-0"
                      style={{ backgroundColor: m.bg }}
                    />
                    <span className="truncate">{m.label}</span>
                  </div>
                );
              })}
            </div>
            <div className="pt-2 border-t border-white/10 flex items-center gap-2 text-xs text-sky-200">
              <span className="w-5 h-0.5 border-t-2 border-dashed border-sky-400 shrink-0" />
              <span>Túnel Submarino A-375</span>
            </div>
          </div>
        )}

        {/* Selected Location Card with «CÓMO LLEGAR» */}
        {selectedPoi && (
          <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 sm:left-4 sm:translate-x-0 z-20 w-[min(94vw,356px)] rounded-2xl bg-[#0f1c28]/96 border border-white/15 shadow-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-sky-300 uppercase tracking-wider">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: WORLD_CATEGORY_META[selectedPoi.category].bg }}
                  />
                  <span>{WORLD_CATEGORY_META[selectedPoi.category].label}</span>
                </div>
                <h3 className="text-base font-bold text-white leading-snug mt-0.5">
                  {selectedPoi.name}
                </h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {selectedPoi.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPoi(null)}
                className="shrink-0 w-8 h-8 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition"
                aria-label="Cerrar ficha"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-slate-300 border-t border-white/10 pt-2.5">
              <span className="flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="truncate">{selectedPoi.regionLabel}</span>
              </span>
              <span className="font-mono font-semibold text-slate-100 shrink-0 ml-2">
                {selectedDistMeters} m
              </span>
            </div>

            {selectedPoi.accessHint && (
              <p className="text-[11px] text-sky-200/90 bg-sky-500/12 border border-sky-400/25 rounded-lg px-2.5 py-1.5">
                {selectedPoi.accessHint}
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleStartRoute}
                className="flex-1 h-11 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.99] text-slate-950 font-extrabold text-xs tracking-wider uppercase flex items-center justify-center gap-2 shadow-lg transition"
              >
                <Navigation className="w-4 h-4" />
                <span>CÓMO LLEGAR</span>
              </button>
              {activeRoute?.destinationId === selectedPoi.id && (
                <button
                  type="button"
                  onClick={onCancelRoute}
                  className="h-11 px-3 rounded-xl bg-white/10 hover:bg-red-500/25 border border-white/15 text-xs font-semibold text-slate-100 transition active:scale-95"
                >
                  Cancelar
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
