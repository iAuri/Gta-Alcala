import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createPremiumCar3D } from '../game/showroomCars3D.ts';
import { detectSoftwareGl } from '../game/threeShared.ts';
import type { CarBodyStyle, CarWheelStyle } from '../shared/types.ts';

export interface CarShowroom3DProps {
  mode: 'dealership' | 'workshop';
  modelSlug: string;
  style?: CarBodyStyle;
  paintColor: string;
  wheelStyle: CarWheelStyle;
  rimColor: string;
  spoilerLevel: number;
  neonColor: string | null;
  tintLevel: number;
  suspensionLevel: number;
  exhaustLevel: number;
  className?: string;
}

function makeSeededHash(a: number, b: number, seed: number): number {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeatX?: number; repeatY?: number; anisotropy?: number; clamp?: boolean },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = opts?.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = opts?.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!opts?.clamp) {
    tex.repeat.set(opts?.repeatX ?? 1, opts?.repeatY ?? 1);
  }
  if (opts?.anisotropy) tex.anisotropy = opts.anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildStageNormalRoughness(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  minR: number,
  maxR: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const nc = document.createElement('canvas');
  nc.width = w;
  nc.height = h;
  const nctx = nc.getContext('2d')!;
  const nimg = nctx.createImageData(w, h);
  const rc = document.createElement('canvas');
  rc.width = w;
  rc.height = h;
  const rctx = rc.getContext('2d')!;
  const rimg = rctx.createImageData(w, h);

  const sample = (x: number, y: number) => src[(((y % h) + h) % h * w + (((x % w) + w) % w)) * 4] / 255;
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const c = sample(x, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);
      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * w + x) * 4;
      nimg.data[idx] = clamp((nx * 0.5 + 0.5) * 255);
      nimg.data[idx + 1] = clamp((ny * 0.5 + 0.5) * 255);
      nimg.data[idx + 2] = clamp((nz * 0.5 + 0.5) * 255);
      nimg.data[idx + 3] = 255;
      const rb = clamp((minR + (1 - c) * (maxR - minR)) * 255);
      rimg.data[idx] = rb;
      rimg.data[idx + 1] = rb;
      rimg.data[idx + 2] = rb;
      rimg.data[idx + 3] = 255;
    }
  }
  nctx.putImageData(nimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nc);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = anisotropy;
  return { normalMap, roughnessMap };
}

/**
 * Disposes geometries and materials inside a dynamically replaced car subtree
 * while keeping shared procedural car textures alive for subsequent rebuilds.
 */
function disposeCarSubtree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry) geos.add(obj.geometry);
      const rawMat = obj.material;
      if (Array.isArray(rawMat)) {
        for (const m of rawMat) if (m) mats.add(m);
      } else if (rawMat) {
        mats.add(rawMat);
      }
    }
  });

  for (const g of geos) g.dispose();
  for (const m of mats) {
    const std = m as THREE.MeshStandardMaterial;
    if (std.map && !std.map.userData?.shared) std.map.dispose();
    if (std.normalMap && !std.normalMap.userData?.shared) std.normalMap.dispose();
    if (std.roughnessMap && !std.roughnessMap.userData?.shared) std.roughnessMap.dispose();
    m.dispose();
  }
}

function buildDealershipStage(
  scene: THREE.Scene,
  maxAnisotropy: number,
  ownedTextures: THREE.Texture[],
): { turntableGroup: THREE.Group; ringMat: THREE.MeshBasicMaterial; plinthTopY: number } {
  scene.background = new THREE.Color('#090d14');
  scene.fog = new THREE.Fog('#090d14', 10.5, 24);

  const floorTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#0f141d';
      ctx.fillRect(0, 0, w, h);

      // Honed dark basalt stone tiles
      const tile = 128;
      for (let ty = 0; ty < h / tile; ty++) {
        for (let tx = 0; tx < w / tile; tx++) {
          const jitter = Math.floor((makeSeededHash(tx, ty, 19) - 0.5) * 14);
          ctx.fillStyle = `rgb(${16 + jitter}, ${22 + jitter}, ${31 + jitter})`;
          ctx.fillRect(tx * tile + 1, ty * tile + 1, tile - 2, tile - 2);

          // Subtle marble veins
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          const startX = tx * tile + makeSeededHash(tx, ty, 4) * tile;
          const startY = ty * tile;
          ctx.moveTo(startX, startY);
          ctx.bezierCurveTo(
            tx * tile + makeSeededHash(tx, ty, 7) * tile,
            ty * tile + tile * 0.35,
            tx * tile + makeSeededHash(tx, ty, 11) * tile,
            ty * tile + tile * 0.7,
            tx * tile + makeSeededHash(tx, ty, 13) * tile,
            ty * tile + tile,
          );
          ctx.stroke();
        }
      }
      ctx.strokeStyle = 'rgba(7, 10, 15, 0.85)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= w; i += tile) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
    },
    { repeatX: 5, repeatY: 5, anisotropy: maxAnisotropy },
  );
  ownedTextures.push(floorTex);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(18, 64),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.24,
      metalness: 0.38,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Panoramic curved dark showroom wall with vertical LED architectural ribs
  const backWall = new THREE.Mesh(
    new THREE.CylinderGeometry(9.6, 9.6, 6.2, 48, 1, true),
    new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.62,
      metalness: 0.25,
      side: THREE.BackSide,
    }),
  );
  backWall.position.y = 3.05;
  scene.add(backWall);

  const ribMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.35,
    metalness: 0.7,
  });
  const ledStripMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const ribCount = 16;
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.9, 0.22), ribMat);
    rib.position.set(Math.cos(a) * 9.35, 2.95, Math.sin(a) * 9.35);
    rib.lookAt(0, 2.95, 0);
    scene.add(rib);

    if (i % 2 === 0) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 4.4, 0.04), ledStripMat);
      strip.position.set(Math.cos(a) * 9.22, 2.65, Math.sin(a) * 9.22);
      strip.lookAt(0, 2.65, 0);
      scene.add(strip);
    }
  }

  // Showroom brand sign curved high on the back wall
  const signTex = makeCanvasTexture(
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#09101a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ALCALÁ MOTORS', w / 2, h / 2 - 8);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('EXPOSICIÓN EXCLUSIVA', w / 2, h / 2 + 28);
    },
    { clamp: true, anisotropy: maxAnisotropy },
  );
  ownedTextures.push(signTex);
  const signPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 1.1),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  signPlane.position.set(-4.2, 3.05, -7.8);
  signPlane.lookAt(0, 1.5, 0);
  scene.add(signPlane);

  // Subtle floor outer accent ring
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(3.22, 3.28, 72),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    }),
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.01;
  scene.add(outerRing);

  // Overhead softbox diffuser canopy
  const canopyFrame = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.14, 3.2),
    new THREE.MeshStandardMaterial({ color: '#0b1017', roughness: 0.4, metalness: 0.8 }),
  );
  canopyFrame.position.set(0, 4.45, 0);
  scene.add(canopyFrame);

  const softboxMat = new THREE.MeshBasicMaterial({ color: '#eef7ff' });
  const softbox = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.75), softboxMat);
  softbox.rotation.x = Math.PI / 2;
  softbox.position.set(0, 4.37, 0);
  scene.add(softbox);

  // Ceiling perimeter halo ring
  const ceilingRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.6, 0.055, 10, 64),
    new THREE.MeshBasicMaterial({ color: '#bae6fd' }),
  );
  ceilingRing.rotation.x = Math.PI / 2;
  ceilingRing.position.y = 4.6;
  scene.add(ceilingRing);

  // Rotating turntable plinth
  const turntableGroup = new THREE.Group();
  const plinthTopY = 0.18;

  const plinthBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.62, 2.76, plinthTopY, 64),
    new THREE.MeshStandardMaterial({
      color: '#1b2230',
      roughness: 0.26,
      metalness: 0.62,
    }),
  );
  plinthBase.position.y = plinthTopY * 0.5;
  plinthBase.receiveShadow = true;
  turntableGroup.add(plinthBase);

  const chromeTrim = new THREE.Mesh(
    new THREE.TorusGeometry(2.64, 0.032, 12, 64),
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.18,
      metalness: 0.94,
    }),
  );
  chromeTrim.rotation.x = Math.PI / 2;
  chromeTrim.position.y = plinthTopY - 0.01;
  turntableGroup.add(chromeTrim);

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.85,
  });
  const plinthLed = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.025, 10, 64), ringMat);
  plinthLed.rotation.x = Math.PI / 2;
  plinthLed.position.y = 0.035;
  turntableGroup.add(plinthLed);

  const deckDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.58, 64),
    new THREE.MeshStandardMaterial({
      color: '#10151f',
      roughness: 0.16,
      metalness: 0.45,
    }),
  );
  deckDisc.rotation.x = -Math.PI / 2;
  deckDisc.position.y = plinthTopY + 0.002;
  deckDisc.receiveShadow = true;
  turntableGroup.add(deckDisc);

  scene.add(turntableGroup);

  // Studio lighting
  const hemi = new THREE.HemisphereLight('#d6ecff', '#1b2434', 0.85);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fffaf0', 2.4);
  keyLight.position.set(4.5, 7.2, 5.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 20;
  keyLight.shadow.camera.left = -4.2;
  keyLight.shadow.camera.right = 4.2;
  keyLight.shadow.camera.top = 4.2;
  keyLight.shadow.camera.bottom = -4.2;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimCool = new THREE.DirectionalLight('#38bdf8', 1.15);
  rimCool.position.set(-5.5, 3.8, -4.5);
  scene.add(rimCool);

  const frontFill = new THREE.PointLight('#ffffff', 14, 14, 1.5);
  frontFill.position.set(0.5, 2.2, 5.2);
  scene.add(frontFill);

  return { turntableGroup, ringMat, plinthTopY };
}

function buildWorkshopStage(
  scene: THREE.Scene,
  maxAnisotropy: number,
  ownedTextures: THREE.Texture[],
): { turntableGroup: THREE.Group; plinthTopY: number } {
  scene.background = new THREE.Color('#10110f');
  scene.fog = new THREE.Fog('#10110f', 10, 22);

  // Industrial speckled epoxy garage bay floor with joint normals & calibrated sheen
  const epoxyH = document.createElement('canvas');
  epoxyH.width = 512;
  epoxyH.height = 512;
  const epoxyHCtx = epoxyH.getContext('2d')!;
  const epoxyTex = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#1f2321';
      ctx.fillRect(0, 0, w, h);
      epoxyHCtx.fillStyle = '#A8A8A8';
      epoxyHCtx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(10, 12, 10, 0.55)';
      ctx.lineWidth = 3;
      epoxyHCtx.strokeStyle = '#303030';
      epoxyHCtx.lineWidth = 4;
      for (const [rx, ry] of [
        [2, 2],
        [w / 2 + 2, 2],
        [2, h / 2 + 2],
        [w / 2 + 2, h / 2 + 2],
      ]) {
        ctx.strokeRect(rx, ry, w / 2 - 4, h / 2 - 4);
        epoxyHCtx.strokeRect(rx, ry, w / 2 - 4, h / 2 - 4);
      }

      for (let i = 0; i < 650; i++) {
        const x = makeSeededHash(i, 1, 88) * w;
        const y = makeSeededHash(i, 2, 88) * h;
        const r = 1 + makeSeededHash(i, 3, 88) * 1.8;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(203,213,225,0.08)' : 'rgba(15,23,42,0.16)';
        ctx.fillRect(x, y, r, r);
        epoxyHCtx.fillStyle = i % 3 === 0 ? '#C0C0C0' : '#8A8A8A';
        epoxyHCtx.fillRect(x, y, r, r);
      }
    },
    { repeatX: 5, repeatY: 5, anisotropy: maxAnisotropy },
  );
  ownedTextures.push(epoxyTex);
  const epoxyMaps = buildStageNormalRoughness(epoxyH, 0.9, 0.24, 0.52, 5, 5, maxAnisotropy);
  ownedTextures.push(epoxyMaps.normalMap, epoxyMaps.roughnessMap);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshStandardMaterial({
      map: epoxyTex,
      normalMap: epoxyMaps.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: epoxyMaps.roughnessMap,
      roughness: 1,
      metalness: 0.22,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Yellow hazard bay boundary rectangle around the lift (single continuous strips, zero corner overlap)
  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.58,
    metalness: 0.08,
  });
  const frontStripe = new THREE.Mesh(new THREE.PlaneGeometry(5.28, 0.09), stripeMat);
  frontStripe.rotation.x = -Math.PI / 2;
  frontStripe.position.set(0, 0.008, 1.95);
  scene.add(frontStripe);
  const backStripe = frontStripe.clone();
  backStripe.position.z = -1.95;
  scene.add(backStripe);
  const leftStripe = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 3.81), stripeMat);
  leftStripe.rotation.x = -Math.PI / 2;
  leftStripe.position.set(-2.595, 0.008, 0);
  scene.add(leftStripe);
  const rightStripe = leftStripe.clone();
  rightStripe.position.x = 2.595;
  scene.add(rightStripe);

  // Ribbed industrial steel back & side walls with corrugated normal/roughness maps
  const wallH = document.createElement('canvas');
  wallH.width = 256;
  wallH.height = 256;
  const wallHCtx = wallH.getContext('2d')!;
  const wallTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#252825';
      ctx.fillRect(0, 0, w, h);
      wallHCtx.fillStyle = '#909090';
      wallHCtx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 24) {
        ctx.fillStyle = '#1b1d1b';
        ctx.fillRect(x, 0, 8, h);
        ctx.fillStyle = '#30342f';
        ctx.fillRect(x + 8, 0, 4, h);
        wallHCtx.fillStyle = '#484848';
        wallHCtx.fillRect(x, 0, 8, h);
        wallHCtx.fillStyle = '#C8C8C8';
        wallHCtx.fillRect(x + 8, 0, 4, h);
      }
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, h * 0.6, w, 6);
    },
    { repeatX: 6, repeatY: 1, anisotropy: maxAnisotropy },
  );
  ownedTextures.push(wallTex);
  const wallMaps = buildStageNormalRoughness(wallH, 1.35, 0.44, 0.78, 6, 1, maxAnisotropy);
  ownedTextures.push(wallMaps.normalMap, wallMaps.roughnessMap);

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    normalMap: wallMaps.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: wallMaps.roughnessMap,
    roughness: 1,
    metalness: 0.42,
    side: THREE.DoubleSide,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 5.6), wallMat);
  backWall.position.set(0, 2.8, -5.6);
  scene.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 5.6), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-7.2, 2.8, 1);
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 5.6), wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(7.2, 2.8, 1);
  scene.add(rightWall);

  // Overhead workshop LED tubes
  const tubeMat = new THREE.MeshBasicMaterial({ color: '#fef9e7' });
  const housingMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5, metalness: 0.7 });
  for (const zOff of [-1.25, 1.25]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, 0.24), housingMat);
    housing.position.set(0, 4.15, zOff);
    scene.add(housing);

    const tube = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.03, 0.12), tubeMat);
    tube.position.set(0, 4.09, zOff);
    scene.add(tube);
  }

  // Rolling red mechanic tool chest on the back-left corner
  const chestGroup = new THREE.Group();
  chestGroup.position.set(-3.2, 0, -3.55);
  chestGroup.rotation.y = 0.28;
  const redPaint = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.34, metalness: 0.45 });
  const chromeHandle = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.92 });
  const chestBody = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.12, 0.62), redPaint);
  chestBody.position.y = 0.66;
  chestBody.castShadow = true;
  chestGroup.add(chestBody);
  const chestTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.06, 0.66),
    new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.7 }),
  );
  chestTop.position.y = 1.24;
  chestGroup.add(chestTop);
  for (let i = 0; i < 4; i++) {
    const drawer = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 0.03), redPaint);
    drawer.position.set(0, 0.32 + i * 0.23, 0.31);
    chestGroup.add(drawer);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.035, 0.045), chromeHandle);
    pull.position.set(0, 0.34 + i * 0.23, 0.335);
    chestGroup.add(pull);
  }
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.85 });
  for (const wx of [-0.52, 0.52]) {
    for (const wz of [-0.22, 0.22]) {
      const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12), wheelMat);
      caster.rotation.z = Math.PI / 2;
      caster.position.set(wx, 0.06, wz);
      chestGroup.add(caster);
    }
  }
  scene.add(chestGroup);

  // Spare performance tire rack + metal oil drum on the back-right corner
  const rackGroup = new THREE.Group();
  rackGroup.position.set(3.25, 0, -3.55);
  rackGroup.rotation.y = -0.3;
  const rackPostMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.48, metalness: 0.75 });
  for (const rx of [-0.72, 0.72]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.55, 0.55), rackPostMat);
    post.position.set(rx, 0.775, 0);
    rackGroup.add(post);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.06), rackPostMat);
  bar.position.set(0, 0.55, -0.18);
  rackGroup.add(bar);
  const barFront = bar.clone();
  barFront.position.z = 0.18;
  rackGroup.add(barFront);

  const tireMat = new THREE.MeshStandardMaterial({ color: '#151517', roughness: 0.82 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: '#d4d4d8', roughness: 0.26, metalness: 0.88 });
  for (let i = 0; i < 4; i++) {
    const tx = -0.46 + i * 0.31;
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.088, 12, 24), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.position.set(tx, 0.83, 0);
    rackGroup.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.11, 14), alloyMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(tx, 0.83, 0);
    rackGroup.add(rim);
  }
  scene.add(rackGroup);

  const oilDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.86, 20),
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.42, metalness: 0.55 }),
  );
  oilDrum.position.set(4.55, 0.43, -2.55);
  oilDrum.castShadow = true;
  scene.add(oilDrum);
  const drumBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.287, 0.287, 0.18, 20),
    new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55 }),
  );
  drumBand.position.set(4.55, 0.43, -2.55);
  scene.add(drumBand);

  // Back wall workshop neon/painted emblem sign
  const signTex = makeCanvasTexture(
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#141311';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 5;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 44px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TALLER ALCALÁ', w / 2, h / 2 - 8);
      ctx.fillStyle = '#f59e0b';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('TUNING · PINTURA · MOTOR', w / 2, h / 2 + 29);
    },
    { clamp: true, anisotropy: maxAnisotropy },
  );
  ownedTextures.push(signTex);
  const wallSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.9),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  wallSign.position.set(0, 3.05, -5.5);
  scene.add(wallSign);

  // Heavy-duty hydraulic scissor-lift runways with crossbeams & rubber wheel chocks
  const turntableGroup = new THREE.Group();
  const plinthTopY = 0.16;
  const liftSteel = new THREE.MeshStandardMaterial({ color: '#2B3034', roughness: 0.38, metalness: 0.76 });
  const liftAmber = new THREE.MeshPhysicalMaterial({ color: '#D97706', roughness: 0.32, metalness: 0.38, clearcoat: 0.45 });
  const jackPadMat = new THREE.MeshStandardMaterial({ color: '#141517', roughness: 0.88 });

  for (const zSide of [-0.78, 0.78]) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.08, 0.64), liftSteel);
    deck.position.set(0, plinthTopY - 0.04, zSide);
    deck.receiveShadow = true;
    turntableGroup.add(deck);

    const railOuter = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.095, 0.075), liftAmber);
    railOuter.position.set(0, plinthTopY - 0.032, zSide + Math.sign(zSide) * 0.31);
    turntableGroup.add(railOuter);

    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.22), liftAmber);
    legA.position.set(-1.1, 0.06, zSide);
    turntableGroup.add(legA);
    const legB = legA.clone();
    legB.position.x = 1.1;
    turntableGroup.add(legB);

    const chock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.5), jackPadMat);
    chock.position.set(1.85, plinthTopY + 0.03, zSide);
    turntableGroup.add(chock);

    const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.6), liftSteel);
    ramp.position.set(-2.14, 0.055, zSide);
    ramp.rotation.z = 0.24;
    turntableGroup.add(ramp);
  }
  // Hydraulic equalizer bridge bar between runways
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 1.56), liftSteel);
  bridge.position.set(0, 0.04, 0);
  turntableGroup.add(bridge);

  scene.add(turntableGroup);

  // Warm industrial garage lighting
  const hemi = new THREE.HemisphereLight('#fde68a', '#1c1917', 0.8);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fff5db', 2.35);
  keyLight.position.set(4.2, 6.8, 4.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 20;
  keyLight.shadow.camera.left = -4.5;
  keyLight.shadow.camera.right = 4.5;
  keyLight.shadow.camera.top = 4.5;
  keyLight.shadow.camera.bottom = -4.5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimWarm = new THREE.DirectionalLight('#f59e0b', 1.0);
  rimWarm.position.set(-5.2, 3.2, -3.5);
  scene.add(rimWarm);

  const fillLight = new THREE.PointLight('#e0f2fe', 12, 14, 1.4);
  fillLight.position.set(-0.8, 2.4, 4.6);
  scene.add(fillLight);

  return { turntableGroup, plinthTopY };
}

export const CarShowroom3D: React.FC<CarShowroom3DProps> = ({
  mode,
  modelSlug,
  style,
  paintColor,
  wheelStyle,
  rimColor,
  spoilerLevel,
  neonColor,
  tintLevel,
  suspensionLevel,
  exhaustLevel,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({
    modelSlug,
    style,
    paintColor,
    wheelStyle,
    rimColor,
    spoilerLevel,
    neonColor,
    tintLevel,
    suspensionLevel,
    exhaustLevel,
  });

  propsRef.current = {
    modelSlug,
    style,
    paintColor,
    wheelStyle,
    rimColor,
    spoilerLevel,
    neonColor,
    tintLevel,
    suspensionLevel,
    exhaustLevel,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(container.clientWidth, 120);
    const height = Math.max(container.clientHeight, 120);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = mode === 'dealership' ? 1.18 : 1.14;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', mode === 'dealership' ? 'Concesionario 3D' : 'Taller 3D');

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();

    // Realistic studio reflections on clearcoat paint, chrome rims, and epoxy floors
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    if (mode === 'dealership') {
      camera.position.set(4.55, 2.05, 4.35);
    } else {
      camera.position.set(4.35, 1.9, 4.55);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.target.set(0, 0.72, 0);
    controls.minPolarAngle = 0.34;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 3.2;
    controls.maxDistance = 8.4;
    controls.update();

    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy() || 1, 8);
    const ownedTextures: THREE.Texture[] = [];

    let plinthTopY = 0.16;
    let turntableGroup: THREE.Group;
    let dealershipRingMat: THREE.MeshBasicMaterial | null = null;

    if (mode === 'dealership') {
      const stage = buildDealershipStage(scene, maxAnisotropy, ownedTextures);
      turntableGroup = stage.turntableGroup;
      dealershipRingMat = stage.ringMat;
      plinthTopY = stage.plinthTopY;
    } else {
      const stage = buildWorkshopStage(scene, maxAnisotropy, ownedTextures);
      turntableGroup = stage.turntableGroup;
      plinthTopY = stage.plinthTopY;
    }

    // Dynamic underglow bounce light for neon tuning kits
    const neonBounceLight = new THREE.PointLight('#38bdf8', 0, 5.2, 1.6);
    neonBounceLight.position.set(0, plinthTopY + 0.12, 0);
    turntableGroup.add(neonBounceLight);

    const carScale = 1.32;
    let currentCarMesh: THREE.Group | null = null;
    let lastSig = '';

    const rebuildCarIfChanged = () => {
      const p = propsRef.current;
      const sig = `${p.modelSlug}|${p.style ?? ''}|${p.paintColor}|${p.wheelStyle}|${p.rimColor}|${p.spoilerLevel}|${p.neonColor ?? ''}|${p.tintLevel}|${p.suspensionLevel}|${p.exhaustLevel}`;
      if (sig === lastSig) return;
      lastSig = sig;

      if (currentCarMesh) {
        turntableGroup.remove(currentCarMesh);
        disposeCarSubtree(currentCarMesh);
        currentCarMesh = null;
      }

      const next = createPremiumCar3D(p.paintColor, {
        modelSlug: p.modelSlug,
        style: p.style,
        wheelStyle: p.wheelStyle,
        rimColor: p.rimColor,
        spoilerLevel: p.spoilerLevel,
        neonColor: p.neonColor,
        tintLevel: p.tintLevel,
        suspensionLevel: p.suspensionLevel,
        exhaustLevel: p.exhaustLevel,
        showroom: true,
      });
      next.scale.setScalar(carScale);
      next.position.set(0, plinthTopY + 0.002, 0);
      next.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      turntableGroup.add(next);
      currentCarMesh = next;

      if (p.neonColor) {
        neonBounceLight.color.set(p.neonColor);
        neonBounceLight.intensity = mode === 'workshop' ? 9.5 : 5.5;
        if (dealershipRingMat) dealershipRingMat.color.set(p.neonColor);
      } else {
        neonBounceLight.intensity = 0;
        if (dealershipRingMat) dealershipRingMat.color.set('#38bdf8');
      }
    };

    // Initial car mount
    rebuildCarIfChanged();
    if (mode === 'workshop') {
      // Orient workshop car facing front-right towards the camera
      turntableGroup.rotation.y = -0.22;
    } else {
      turntableGroup.rotation.y = -0.45;
    }

    let userInteracting = false;
    let lastInteractTime = 0;
    const onStart = () => {
      userInteracting = true;
    };
    const onEnd = () => {
      userInteracting = false;
      lastInteractTime = performance.now();
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('end', onEnd);

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let contextLost = false;
    let lastFrameTime = performance.now();

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const ro = new ResizeObserver((entries) => {
      if (disposed) return;
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height, false);
    });
    ro.observe(container);

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        timerId = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(tick);
        }, 42);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      if (disposed || contextLost) return;
      const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
      lastFrameTime = now;

      rebuildCarIfChanged();

      // Gentle showroom turntable rotation when user isn't dragging
      const idleMs = now - lastInteractTime;
      if (mode === 'dealership' && !userInteracting && idleMs > 1800) {
        turntableGroup.rotation.y += dt * 0.24;
      }

      controls.update();
      renderer.render(scene, camera);
      scheduleNext();
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      ro.disconnect();
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      if (currentCarMesh) {
        turntableGroup.remove(currentCarMesh);
        disposeCarSubtree(currentCarMesh);
        currentCarMesh = null;
      }

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          const raw = obj.material;
          if (Array.isArray(raw)) {
            for (const m of raw) m?.dispose();
          } else {
            raw?.dispose();
          }
        }
      });

      for (const tex of ownedTextures) tex.dispose();
      envTarget.dispose();
      scene.environment = null;
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mode]);

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full overflow-hidden touch-none select-none ${className}`}
    />
  );
};
