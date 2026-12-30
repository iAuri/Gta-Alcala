import * as THREE from 'three';
import {
  UNDERSEA_TUNNEL,
  getUnderseaTunnelRoadY,
  isPointInUnderseaTunnelCorridor,
  isPointOnPavedRoad,
} from '../shared/constants.ts';
import type { ActiveNavigationRoute } from '../shared/worldMapRegistry.ts';
import { getTerrainHeight, to3DX, to3DZ, WORLD_SCALE } from './alcalaModels3D.ts';
import { disposeObject3D } from './threeShared.ts';

function sampleNavSurfaceY(px: number, py: number): number {
  if (isPointInUnderseaTunnelCorridor(px, py, 2)) {
    return getUnderseaTunnelRoadY(px) + 0.19;
  }
  if (
    px >= -1290 &&
    px <= UNDERSEA_TUNNEL.westRampEndX + 2 &&
    Math.abs(py - UNDERSEA_TUNNEL.y) <= 58
  ) {
    return UNDERSEA_TUNNEL.surfaceY + 0.21;
  }
  // Account for Jerez flat boulevard slab (0.49), asphalt roads (+0.145), and natural terrain slopes
  const baseH = getTerrainHeight(px, py);
  const roadLift = isPointOnPavedRoad(px, py, 4) ? 0.29 : 0.25;
  return baseH + roadLift;
}

function createTrailChevronTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Soft longitudinal guide rails so the path reads smoothly even between pulses
  const railGrad = ctx.createLinearGradient(0, 0, w, 0);
  railGrad.addColorStop(0.0, 'rgba(37, 145, 255, 0)');
  railGrad.addColorStop(0.18, 'rgba(56, 189, 248, 0.28)');
  railGrad.addColorStop(0.5, 'rgba(125, 211, 252, 0.52)');
  railGrad.addColorStop(0.82, 'rgba(56, 189, 248, 0.28)');
  railGrad.addColorStop(1.0, 'rgba(37, 145, 255, 0)');
  ctx.fillStyle = railGrad;
  ctx.fillRect(0, 0, w, h);

  // Two crisp forward-pointing luminous chevrons per repeat tile
  const drawChevron = (cy: number, alpha: number) => {
    ctx.save();
    ctx.strokeStyle = `rgba(210, 242, 255, ${alpha})`;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(14, 165, 233, 0.95)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(22, cy + 28);
    ctx.lineTo(w * 0.5, cy - 16);
    ctx.lineTo(w - 22, cy + 28);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.85})`;
    ctx.lineWidth = 4;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(24, cy + 28);
    ctx.lineTo(w * 0.5, cy - 16);
    ctx.lineTo(w - 24, cy + 28);
    ctx.stroke();
    ctx.restore();
  };

  drawChevron(68, 0.95);
  drawChevron(196, 0.72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBeaconRingTexture(): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 16, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, 'rgba(56, 189, 248, 0.08)');
  g.addColorStop(0.58, 'rgba(56, 189, 248, 0.06)');
  g.addColorStop(0.74, 'rgba(125, 211, 252, 0.92)');
  g.addColorStop(0.84, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.93, 'rgba(14, 165, 233, 0.45)');
  g.addColorStop(1.0, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPillarGradientTexture(): THREE.CanvasTexture {
  const w = 8;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, h, 0, 0);
  g.addColorStop(0.0, 'rgba(56, 189, 248, 0.65)');
  g.addColorStop(0.35, 'rgba(14, 165, 233, 0.25)');
  g.addColorStop(1.0, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbonGeometry(
  pts: Array<{ x: number; y: number }>,
  startIndex: number,
  halfWidth3: number,
  vScale: number,
  startPlayerX?: number,
  startPlayerY?: number,
): THREE.BufferGeometry | null {
  const dense: Array<{ x: number; y: number; h: number }> = [];

  const pushPt = (px: number, py: number) => {
    const h = sampleNavSurfaceY(px, py);
    const prev = dense[dense.length - 1];
    if (!prev || Math.hypot(px - prev.x, py - prev.y) >= 1.5) {
      dense.push({ x: px, y: py, h });
    }
  };

  if (startPlayerX !== undefined && startPlayerY !== undefined) {
    pushPt(startPlayerX, startPlayerY);
  }

  for (let i = Math.max(0, startIndex); i < pts.length; i++) {
    const curr = pts[i];
    const prev = dense[dense.length - 1];
    if (prev) {
      const segPx = Math.hypot(curr.x - prev.x, curr.y - prev.y);
      if (segPx > 28) {
        const steps = Math.min(8, Math.ceil(segPx / 22));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          pushPt(prev.x + (curr.x - prev.x) * t, prev.y + (curr.y - prev.y) * t);
        }
      }
    }
    pushPt(curr.x, curr.y);
  }

  if (dense.length < 2) return null;

  const positions = new Float32Array(dense.length * 2 * 3);
  const uvs = new Float32Array(dense.length * 2 * 2);
  const indices: number[] = [];

  let accumDist3 = 0;
  for (let i = 0; i < dense.length; i++) {
    const p = dense[i];
    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(dense.length - 1, i + 1)];
    if (i > 0) {
      accumDist3 += Math.hypot(p.x - prev.x, p.y - prev.y) * WORLD_SCALE;
    }

    const wx = to3DX(p.x);
    const wz = to3DZ(p.y);
    let tx = to3DX(next.x) - to3DX(prev.x);
    let tz = to3DZ(next.y) - to3DZ(prev.y);
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;

    // Perpendicular right vector on XZ plane
    const nx = -tz;
    const nz = tx;

    const vBase = i * 2;
    positions[vBase * 3] = wx - nx * halfWidth3;
    positions[vBase * 3 + 1] = p.h;
    positions[vBase * 3 + 2] = wz - nz * halfWidth3;

    positions[(vBase + 1) * 3] = wx + nx * halfWidth3;
    positions[(vBase + 1) * 3 + 1] = p.h;
    positions[(vBase + 1) * 3 + 2] = wz + nz * halfWidth3;

    const vCoord = -accumDist3 / vScale;
    uvs[vBase * 2] = 0;
    uvs[vBase * 2 + 1] = vCoord;
    uvs[(vBase + 1) * 2] = 1;
    uvs[(vBase + 1) * 2 + 1] = vCoord;

    if (i < dense.length - 1) {
      const a = vBase;
      const b = vBase + 1;
      const c = vBase + 2;
      const d = vBase + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export class WorldNavTrail3D {
  public readonly group = new THREE.Group();
  private readonly coreTex: THREE.CanvasTexture;
  private readonly ringTex: THREE.CanvasTexture;
  private readonly pillarTex: THREE.CanvasTexture;
  private readonly coreMat: THREE.MeshBasicMaterial;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly ringInnerMat: THREE.MeshBasicMaterial;
  private readonly pillarMat: THREE.MeshBasicMaterial;

  private coreMesh: THREE.Mesh | null = null;
  private haloMesh: THREE.Mesh | null = null;
  private beaconGroup = new THREE.Group();
  private outerRing: THREE.Mesh;
  private innerRing: THREE.Mesh;
  private pillar: THREE.Mesh;

  private currentRoute: ActiveNavigationRoute | null = null;
  private lastCutIndex = -1;
  private animTime = 0;

  constructor() {
    this.group.name = 'world_nav_trail';
    this.coreTex = createTrailChevronTexture();
    this.ringTex = createBeaconRingTexture();
    this.pillarTex = createPillarGradientTexture();

    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      toneMapped: false,
    });

    this.coreMat = new THREE.MeshBasicMaterial({
      map: this.coreTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
      toneMapped: false,
    });

    this.ringMat = new THREE.MeshBasicMaterial({
      map: this.ringTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    this.ringInnerMat = new THREE.MeshBasicMaterial({
      map: this.ringTex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    this.pillarMat = new THREE.MeshBasicMaterial({
      map: this.pillarTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    const ringGeo = new THREE.PlaneGeometry(5.6, 5.6);
    ringGeo.rotateX(-Math.PI / 2);
    this.outerRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.outerRing.position.y = 0.08;
    this.outerRing.renderOrder = 8;

    const ringInGeo = new THREE.PlaneGeometry(3.2, 3.2);
    ringInGeo.rotateX(-Math.PI / 2);
    this.innerRing = new THREE.Mesh(ringInGeo, this.ringInnerMat);
    this.innerRing.position.y = 0.14;
    this.innerRing.renderOrder = 9;

    const pillarGeo = new THREE.CylinderGeometry(0.18, 0.72, 6.2, 16, 1, true);
    this.pillar = new THREE.Mesh(pillarGeo, this.pillarMat);
    this.pillar.position.y = 3.1;
    this.pillar.renderOrder = 7;

    this.beaconGroup.add(this.outerRing, this.innerRing, this.pillar);
    this.beaconGroup.visible = false;
    this.group.add(this.beaconGroup);
  }

  public setRoute(route: ActiveNavigationRoute | null, startIndex = 0, playerX?: number, playerY?: number) {
    this.currentRoute = route;
    this.lastCutIndex = -1;
    if (!route || route.waypoints.length < 2) {
      this.clearMeshes();
      this.beaconGroup.visible = false;
      return;
    }

    const goalY = sampleNavSurfaceY(route.destinationX, route.destinationY);
    this.beaconGroup.position.set(to3DX(route.destinationX), goalY, to3DZ(route.destinationY));
    this.beaconGroup.visible = true;

    this.rebuildFromIndex(startIndex, playerX, playerY);
  }

  /**
   * Progressively truncates passed segments behind the player so the trail stays clean and focused.
   */
  public updateProgress(closestIndex: number, playerX: number, playerY: number) {
    if (!this.currentRoute) return;
    // Only rebuild geometry when the player advances to a new waypoint segment (zero GC churn!)
    if (closestIndex !== this.lastCutIndex) {
      this.rebuildFromIndex(closestIndex + 1, playerX, playerY);
      this.lastCutIndex = closestIndex;
    }
  }

  private clearMeshes() {
    if (this.coreMesh) {
      this.group.remove(this.coreMesh);
      this.coreMesh.geometry.dispose();
      this.coreMesh = null;
    }
    if (this.haloMesh) {
      this.group.remove(this.haloMesh);
      this.haloMesh.geometry.dispose();
      this.haloMesh = null;
    }
  }

  private rebuildFromIndex(startIndex: number, playerX?: number, playerY?: number) {
    this.clearMeshes();
    if (!this.currentRoute) return;
    const pts = this.currentRoute.waypoints;
    if (startIndex >= pts.length && playerX === undefined) return;

    const safeStart = Math.max(0, Math.min(pts.length - 1, startIndex));

    const haloGeo = buildRibbonGeometry(pts, safeStart, 0.56, 4.8, playerX, playerY);
    if (haloGeo) {
      this.haloMesh = new THREE.Mesh(haloGeo, this.haloMat);
      this.haloMesh.renderOrder = 5;
      this.haloMesh.frustumCulled = false;
      this.group.add(this.haloMesh);
    }

    const coreGeo = buildRibbonGeometry(pts, safeStart, 0.3, 4.4, playerX, playerY);
    if (coreGeo) {
      this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
      this.coreMesh.renderOrder = 6;
      this.coreMesh.frustumCulled = false;
      this.group.add(this.coreMesh);
    }
  }

  public update(dt: number, isNight = false) {
    if (!this.currentRoute) return;
    this.animTime += dt;

    // Smooth forward flowing chevron pulse
    this.coreTex.offset.y = -(this.animTime * 0.92) % 1;

    const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 3.1);
    const dayBoost = isNight ? 1.0 : 0.92;
    this.coreMat.opacity = (0.76 + pulse * 0.22) * dayBoost;
    this.haloMat.opacity = (isNight ? 0.28 : 0.21) + pulse * 0.14;

    if (this.beaconGroup.visible) {
      const ringScale = 0.9 + ((this.animTime * 0.55) % 1) * 0.65;
      this.outerRing.scale.set(ringScale, ringScale, 1);
      this.ringMat.opacity = (1 - ((this.animTime * 0.55) % 1)) * 0.9;
      const inScale = 0.92 + Math.sin(this.animTime * 2.8) * 0.08;
      this.innerRing.scale.set(inScale, inScale, 1);
      this.pillarMat.opacity = (isNight ? 0.52 : 0.4) + pulse * 0.15;
    }
  }

  public clear() {
    this.currentRoute = null;
    this.lastCutIndex = -1;
    this.clearMeshes();
    this.beaconGroup.visible = false;
  }

  public dispose() {
    this.clear();
    disposeObject3D(this.beaconGroup);
    this.coreMat.dispose();
    this.haloMat.dispose();
    this.ringMat.dispose();
    this.ringInnerMat.dispose();
    this.pillarMat.dispose();
    this.coreTex.dispose();
    this.ringTex.dispose();
    this.pillarTex.dispose();
  }
}
