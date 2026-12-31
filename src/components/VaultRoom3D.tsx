import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { detectSoftwareGl } from '../game/threeShared.ts';

export interface VaultRoom3DProps {
  vaultBalance: number;
  cashBalance: number;
  transferPulseKey: number;
  transferDirection: 'deposit' | 'withdraw' | null;
}

interface FlyingCoin {
  mesh: THREE.Mesh;
  active: boolean;
  progress: number;
  duration: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  arcHeight: number;
}

function makeSeededHash(a: number, b: number, seed: number): number {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  opts?: { repeatX?: number; repeatY?: number; isLinear?: boolean; anisotropy?: number },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts?.isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(opts?.repeatX ?? 1, opts?.repeatY ?? 1);
  if (opts?.anisotropy) tex.anisotropy = opts.anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildHeightDerivedMaps(
  heightCanvas: HTMLCanvasElement,
  normalStrength: number,
  minRough: number,
  maxRough: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(w, h);
  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(w, h);

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };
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
      let nx = -dX * normalStrength;
      let ny = -dY * normalStrength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * w + x) * 4;
      nImg.data[idx] = clamp((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = clamp((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = clamp((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
      const rb = clamp((minRough + (1 - c) * (maxRough - minRough)) * 255);
      rImg.data[idx] = rb;
      rImg.data[idx + 1] = rb;
      rImg.data[idx + 2] = rb;
      rImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.anisotropy = anisotropy;
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = anisotropy;
  return { normalMap, roughnessMap };
}

export const VaultRoom3D: React.FC<VaultRoom3DProps> = ({
  vaultBalance,
  cashBalance,
  transferPulseKey,
  transferDirection,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const balancesRef = useRef({ vault: vaultBalance, cash: cashBalance });
  balancesRef.current = { vault: vaultBalance, cash: cashBalance };

  const pulseRef = useRef({ key: transferPulseKey, dir: transferDirection });
  pulseRef.current = { key: transferPulseKey, dir: transferDirection };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    const rect = container.getBoundingClientRect();
    const initW = Math.max(240, Math.floor(rect.width || container.clientWidth || 640));
    const initH = Math.max(200, Math.floor(rect.height || container.clientHeight || 340));
    renderer.setSize(initW, initH, false);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0F1517');
    scene.fog = new THREE.FogExp2('#0F1517', 0.048);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.035);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 50);
    camera.position.set(2.3, 2.15, 5.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.15, -0.35);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.9;
    controls.maxDistance = 7.6;
    controls.minPolarAngle = 0.6;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minAzimuthAngle = -Math.PI * 0.36;
    controls.maxAzimuthAngle = Math.PI * 0.36;
    controls.update();

    const ownedTextures: THREE.Texture[] = [];
    const regTex = (t: THREE.CanvasTexture) => {
      ownedTextures.push(t);
      return t;
    };

    const texSz = isSoftwareGl ? 256 : 512;

    // Brushed steel procedural albedo + normal/roughness
    const steelHCanvas = document.createElement('canvas');
    steelHCanvas.width = 256;
    steelHCanvas.height = 256;
    const steelHCtx = steelHCanvas.getContext('2d')!;
    const brushedSteelTex = regTex(
      makeCanvasTexture(
        256,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#9BA4AA';
          ctx.fillRect(0, 0, w, h);
          steelHCtx.fillStyle = '#808080';
          steelHCtx.fillRect(0, 0, 256, 256);
          for (let y = 0; y < h; y++) {
            const j = makeSeededHash(y, 1, 71);
            const lum = Math.round(145 + (j - 0.5) * 40);
            ctx.fillStyle = `rgb(${lum},${lum + 4},${lum + 8})`;
            ctx.fillRect(0, y, w, 1);
            const hl = Math.round(115 + j * 36);
            steelHCtx.fillStyle = `rgb(${hl},${hl},${hl})`;
            steelHCtx.fillRect(0, y, 256, 1);
          }
          for (let i = 0; i < 140; i++) {
            const y = makeSeededHash(i, 2, 19) * h;
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.fillRect(0, y, w, 1);
          }
        },
        { repeatX: 1, repeatY: 1, anisotropy: maxAnisotropy },
      ),
    );
    const steelMaps = buildHeightDerivedMaps(steelHCanvas, 0.85, 0.18, 0.36, 1, 1, maxAnisotropy);
    regTex(steelMaps.normalMap);
    regTex(steelMaps.roughnessMap);

    // Armored concrete panel albedo + normal/roughness
    const concHCanvas = document.createElement('canvas');
    concHCanvas.width = texSz;
    concHCanvas.height = texSz;
    const concHCtx = concHCanvas.getContext('2d')!;
    const concreteTex = regTex(
      makeCanvasTexture(
        texSz,
        texSz,
        (ctx, w, h) => {
          ctx.fillStyle = '#2A3134';
          ctx.fillRect(0, 0, w, h);
          concHCtx.fillStyle = '#282828';
          concHCtx.fillRect(0, 0, w, h);
          const step = w / 2;
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 2; c++) {
              const j = makeSeededHash(c, r, 31);
              const lum = Math.round(46 + (j - 0.5) * 12);
              ctx.fillStyle = `rgb(${lum},${lum + 5},${lum + 8})`;
              ctx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);
              concHCtx.fillStyle = '#929292';
              concHCtx.fillRect(c * step + 4, r * step + 4, step - 8, step - 8);
              for (let k = 0; k < 220; k++) {
                const px = c * step + 6 + makeSeededHash(k, c + r * 5, 13) * (step - 12);
                const py = r * step + 6 + makeSeededHash(c * 11 + k, r, 53) * (step - 12);
                ctx.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
                ctx.fillRect(px, py, 2, 2);
                concHCtx.fillStyle = k % 2 === 0 ? '#ACACAC' : '#707070';
                concHCtx.fillRect(px, py, 2, 2);
              }
            }
          }
        },
        { repeatX: 3, repeatY: 2.5, anisotropy: maxAnisotropy },
      ),
    );
    const concMaps = buildHeightDerivedMaps(concHCanvas, 1.4, 0.72, 0.92, 3, 2.5, maxAnisotropy);
    regTex(concMaps.normalMap);
    regTex(concMaps.roughnessMap);

    // Floor diamond-plate metallic sheen + normal/roughness
    const flHCanvas = document.createElement('canvas');
    flHCanvas.width = texSz;
    flHCanvas.height = texSz;
    const flHCtx = flHCanvas.getContext('2d')!;
    const floorTex = regTex(
      makeCanvasTexture(
        texSz,
        texSz,
        (ctx, w, h) => {
          ctx.fillStyle = '#1E2427';
          ctx.fillRect(0, 0, w, h);
          flHCtx.fillStyle = '#252525';
          flHCtx.fillRect(0, 0, w, h);
          const step = w / 4;
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
              const j = makeSeededHash(c, r, 89);
              const l = Math.round(35 + (j - 0.5) * 10);
              ctx.fillStyle = `rgb(${l},${l + 4},${l + 7})`;
              ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
              flHCtx.fillStyle = '#888888';
              flHCtx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);
              ctx.fillStyle = 'rgba(200,215,225,0.18)';
              flHCtx.fillStyle = '#E0E0E0';
              for (const [rx, ry] of [
                [8, 8],
                [step - 8, 8],
                [8, step - 8],
                [step - 8, step - 8],
              ]) {
                ctx.beginPath();
                ctx.arc(c * step + rx, r * step + ry, 2.2, 0, Math.PI * 2);
                ctx.fill();
                flHCtx.beginPath();
                flHCtx.arc(c * step + rx, r * step + ry, 2.4, 0, Math.PI * 2);
                flHCtx.fill();
              }
            }
          }
        },
        { repeatX: 3, repeatY: 2.5, anisotropy: maxAnisotropy },
      ),
    );
    const flMaps = buildHeightDerivedMaps(flHCanvas, 1.3, 0.34, 0.58, 3, 2.5, maxAnisotropy);
    regTex(flMaps.normalMap);
    regTex(flMaps.roughnessMap);

    // Banknote texture for cash stacks
    const billTex = regTex(
      makeCanvasTexture(128, 64, (ctx, w, h) => {
        ctx.fillStyle = '#2E6A4E';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#7DC39E';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = '#D1FAE5';
        ctx.font = '800 18px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GZC', w / 2, h / 2);
        // paper band
        ctx.fillStyle = '#FDE68A';
        ctx.fillRect(w * 0.36, 0, w * 0.14, h);
      }),
    );

    // Lights — cool architectural steel vault + warm golden treasure spot
    scene.add(new THREE.HemisphereLight('#CBD5E1', '#1E293B', 0.48));

    const keyDir = new THREE.DirectionalLight('#E2E8F0', 1.25);
    keyDir.position.set(3.2, 5.2, 4.4);
    if (!isSoftwareGl) {
      keyDir.castShadow = true;
      keyDir.shadow.mapSize.set(1024, 1024);
      keyDir.shadow.camera.near = 1;
      keyDir.shadow.camera.far = 16;
      keyDir.shadow.camera.left = -4;
      keyDir.shadow.camera.right = 4;
      keyDir.shadow.camera.top = 4;
      keyDir.shadow.camera.bottom = -2.5;
      keyDir.shadow.bias = -0.0005;
    }
    scene.add(keyDir);

    const interiorGoldLight = new THREE.PointLight('#FCD34D', 3.4, 5.5, 1.8);
    interiorGoldLight.position.set(0, 2.05, -1.35);
    scene.add(interiorGoldLight);

    const accentEmeraldLight = new THREE.PointLight('#34D399', 1.4, 4.8, 2);
    accentEmeraldLight.position.set(-1.6, 2.35, 1.1);
    scene.add(accentEmeraldLight);

    const accentWarmLight = new THREE.PointLight('#F59E0B', 1.1, 4.2, 2);
    accentWarmLight.position.set(1.65, 1.9, 1.35);
    scene.add(accentWarmLight);

    // Shared Materials with synchronized Normal & Roughness maps
    const steelMat = new THREE.MeshStandardMaterial({
      map: brushedSteelTex,
      normalMap: steelMaps.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: steelMaps.roughnessMap,
      color: '#B8C2C8',
      roughness: 1,
      metalness: 0.92,
      envMapIntensity: 1.32,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#252E33',
      normalMap: steelMaps.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: steelMaps.roughnessMap,
      roughness: 1.15,
      metalness: 0.86,
      envMapIntensity: 1.1,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#D4AF37',
      normalMap: steelMaps.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.2,
      metalness: 0.96,
      envMapIntensity: 1.45,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#F5C445',
      normalMap: steelMaps.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.16,
      metalness: 0.98,
      emissive: '#784A00',
      emissiveIntensity: 0.14,
      envMapIntensity: 1.55,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      normalMap: concMaps.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: concMaps.roughnessMap,
      roughness: 1,
      metalness: 0.1,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      normalMap: flMaps.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: flMaps.roughnessMap,
      roughness: 1,
      metalness: 0.45,
      envMapIntensity: 1.0,
    });

    // Room floor & walls
    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 5.2), floorMat);
    floor.position.set(0, -0.09, -0.1);
    floor.receiveShadow = true;
    scene.add(floor);

    // Threshold brushed steel plate in front of vault
    const threshold = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.03, 0.72), darkSteelMat);
    threshold.position.set(0, 0.015, -0.15);
    threshold.receiveShadow = true;
    scene.add(threshold);

    // Vault back bulkhead wall split around doorway opening (interior visible behind!)
    const wallZ = -0.58;
    const leftWallBulk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 0.42), concreteMat);
    leftWallBulk.position.set(-2.25, 1.6, wallZ);
    leftWallBulk.receiveShadow = true;
    scene.add(leftWallBulk);
    const rightWallBulk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 0.42), concreteMat);
    rightWallBulk.position.set(2.25, 1.6, wallZ);
    rightWallBulk.receiveShadow = true;
    scene.add(rightWallBulk);
    const topWallBulk = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.85, 0.42), concreteMat);
    topWallBulk.position.set(0, 2.78, wallZ);
    scene.add(topWallBulk);

    // Side concrete walls framing the interior chamber
    const outerLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 4.6), concreteMat);
    outerLeftWall.position.set(-3.2, 1.6, -0.15);
    scene.add(outerLeftWall);
    const outerRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 4.6), concreteMat);
    outerRightWall.position.set(3.2, 1.6, -0.15);
    scene.add(outerRightWall);

    // Interior vault chamber (behind z = -0.58)
    const innerBackWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.8, 0.16), darkSteelMat);
    innerBackWall.position.set(0, 1.4, -2.55);
    innerBackWall.receiveShadow = true;
    scene.add(innerBackWall);
    const innerLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 2.1), darkSteelMat);
    innerLeft.position.set(-1.62, 1.4, -1.55);
    scene.add(innerLeft);
    const innerRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 2.1), darkSteelMat);
    innerRight.position.set(1.62, 1.4, -1.55);
    scene.add(innerRight);
    const innerCeil = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 2.1), darkSteelMat);
    innerCeil.position.set(0, 2.65, -1.55);
    scene.add(innerCeil);

    // Ceiling recessed LED strips
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      emissive: '#E0F2FE',
      emissiveIntensity: 1.6,
    });
    const innerLed = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.12), ledMat);
    innerLed.position.set(0, 2.54, -1.48);
    scene.add(innerLed);

    // Interior safety deposit box grid along inner left wall
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 3; col++) {
        const boxFace = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.42), steelMat);
        boxFace.position.set(-1.51, 0.55 + row * 0.42, -1.1 - col * 0.52);
        scene.add(boxFace);
        const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 10), brassMat);
        keyhole.rotation.z = Math.PI / 2;
        keyhole.position.set(-1.47, 0.55 + row * 0.42, -0.98 - col * 0.52);
        scene.add(keyhole);
      }
    }

    // Steel pallet inside chamber holding Gold Ingot reserves (scaled to vaultBalance)
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.25), darkSteelMat);
    pallet.position.set(0.08, 0.07, -1.58);
    pallet.receiveShadow = true;
    scene.add(pallet);

    // Beveled trapezoidal cast-gold ingot ExtrudeGeometry
    const ingotShape = new THREE.Shape();
    ingotShape.moveTo(-0.056, 0);
    ingotShape.lineTo(0.056, 0);
    ingotShape.lineTo(0.038, 0.088);
    ingotShape.lineTo(-0.038, 0.088);
    ingotShape.closePath();
    const goldBarGeo = new THREE.ExtrudeGeometry(ingotShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 2,
    });
    goldBarGeo.rotateY(Math.PI / 2);
    goldBarGeo.center();
    const goldBars: THREE.Mesh[] = [];
    // Up to 45 gold bars arranged neatly in pyramid layers
    const layers: [number, number, number][] = [
      [5, 3, 0],
      [4, 2, 1],
      [3, 2, 2],
      [3, 1, 3],
      [2, 1, 4],
    ];
    for (const [cols, rows, layerIdx] of layers) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const bar = new THREE.Mesh(goldBarGeo, goldMat);
          const x = 0.08 + (c - (cols - 1) / 2) * 0.27;
          const z = -1.58 + (r - (rows - 1) / 2) * 0.16;
          const y = 0.19 + layerIdx * 0.102;
          bar.position.set(x, y, z);
          bar.rotation.y = (makeSeededHash(c, r, layerIdx + 5) - 0.5) * 0.06;
          bar.castShadow = true;
          bar.receiveShadow = true;
          bar.visible = false;
          scene.add(bar);
          goldBars.push(bar);
        }
      }
    }

    // Heavy circular armored steel bulkhead frame
    const frameOuter = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.13, 16, 42), darkSteelMat);
    frameOuter.position.set(0, 1.22, -0.34);
    scene.add(frameOuter);

    const frameBevel = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 12, 42), steelMat);
    frameBevel.position.set(0, 1.22, -0.27);
    scene.add(frameBevel);

    // Status LED beacon above vault door
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#10B981',
      emissive: '#10B981',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const beaconHousing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.12), darkSteelMat);
    beaconHousing.position.set(0, 2.48, -0.34);
    scene.add(beaconHousing);
    const beaconLed = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.04), beaconMat);
    beaconLed.position.set(0, 2.48, -0.27);
    scene.add(beaconLed);

    // Hinged vault door pivot on the left side (-1.04, 1.22, -0.29)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-1.04, 1.22, -0.29);
    scene.add(doorPivot);

    // Dual heavy brass/steel hinges
    for (const hy of [-0.52, 0.52]) {
      const hingeKnuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.28, 14), brassMat);
      hingeKnuckle.position.set(0, hy, 0.03);
      doorPivot.add(hingeKnuckle);
      const hingeArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.11, 0.08), steelMat);
      hingeArm.position.set(0.28, hy, 0.04);
      doorPivot.add(hingeArm);
    }

    // Thick circular vault door body (offset +1.04 so it centers in the doorway)
    const doorGroup = new THREE.Group();
    doorGroup.position.set(1.04, 0, -0.02);
    doorPivot.add(doorGroup);

    const doorMain = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.22, 42), steelMat);
    doorMain.rotation.x = Math.PI / 2;
    doorMain.castShadow = true;
    doorMain.receiveShadow = true;
    doorGroup.add(doorMain);

    const doorRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.038, 10, 36), darkSteelMat);
    doorRing.position.z = 0.115;
    doorGroup.add(doorRing);

    const doorPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.05, 32), darkSteelMat);
    doorPlate.rotation.x = Math.PI / 2;
    doorPlate.position.z = 0.125;
    doorGroup.add(doorPlate);

    // Radial locking steel bolts around door edge
    const bolts: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 10), brassMat);
      bolt.rotation.z = ang + Math.PI / 2;
      bolt.position.set(Math.cos(ang) * 0.88, Math.sin(ang) * 0.88, 0.0);
      bolt.userData.ang = ang;
      doorGroup.add(bolt);
      bolts.push(bolt);
    }

    // Combination dial above wheel
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 20), brassMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 0.36, 0.16);
    doorGroup.add(dial);
    const dialCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.075, 16), darkSteelMat);
    dialCenter.rotation.x = Math.PI / 2;
    dialCenter.position.set(0, 0.36, 0.165);
    doorGroup.add(dialCenter);

    // 6-spoke polished brass captain's wheel
    const wheel = new THREE.Group();
    wheel.position.set(0, -0.06, 0.22);
    doorGroup.add(wheel);

    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.026, 12, 32), brassMat);
    wheel.add(wheelRim);
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.14, 16), brassMat);
    wheelHub.rotation.x = Math.PI / 2;
    wheelHub.position.z = -0.03;
    wheel.add(wheelHub);
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.35, 8), brassMat);
      const a = (i / 6) * Math.PI * 2;
      spoke.position.set(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0);
      spoke.rotation.z = a - Math.PI / 2;
      wheel.add(spoke);
    }

    // Foreground walnut + steel counting table holding cash stacks + leather desk blotter + banker lamp
    const tableGroup = new THREE.Group();
    tableGroup.position.set(1.55, 0, 1.38);
    tableGroup.rotation.y = -0.34;
    scene.add(tableGroup);

    const walnutDeckMat = new THREE.MeshPhysicalMaterial({
      color: '#5B3A23',
      roughness: 0.36,
      metalness: 0.05,
      clearcoat: 0.38,
      clearcoatRoughness: 0.24,
    });
    const tableTrim = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.055, 0.72), darkSteelMat);
    tableTrim.position.y = 0.675;
    tableTrim.castShadow = true;
    tableTrim.receiveShadow = true;
    tableGroup.add(tableTrim);
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.025, 0.64), walnutDeckMat);
    tableTop.position.y = 0.708;
    tableTop.receiveShadow = true;
    tableGroup.add(tableTop);
    const blotter = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.008, 0.44),
      new THREE.MeshStandardMaterial({ color: '#171A1E', roughness: 0.56 }),
    );
    blotter.position.set(0.05, 0.724, 0.02);
    tableGroup.add(blotter);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.045, 0.26, 10), brassMat);
    lampStem.position.set(-0.46, 0.85, -0.18);
    tableGroup.add(lampStem);
    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.16, 12, 1, false, 0, Math.PI),
      new THREE.MeshPhysicalMaterial({ color: '#065F46', emissive: '#10B981', emissiveIntensity: 0.42, roughness: 0.14, clearcoat: 1 }),
    );
    lampShade.rotation.z = Math.PI / 2;
    lampShade.position.set(-0.43, 0.99, -0.18);
    tableGroup.add(lampShade);
    for (const lx of [-0.52, 0.52]) {
      for (const lz of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.68, 10), steelMat);
        leg.position.set(lx, 0.34, lz);
        tableGroup.add(leg);
      }
    }

    const billMat = new THREE.MeshStandardMaterial({
      map: billTex,
      roughness: 0.72,
      metalness: 0.05,
    });
    const billGeo = new THREE.BoxGeometry(0.24, 0.065, 0.12);
    const cashStacks: THREE.Mesh[] = [];
    for (let i = 0; i < 18; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3) % 2;
      const layer = Math.floor(i / 6);
      const stack = new THREE.Mesh(billGeo, billMat);
      stack.position.set(
        (col - 1) * 0.29,
        0.745 + layer * 0.068,
        (row - 0.5) * 0.17,
      );
      stack.rotation.y = (makeSeededHash(i, 3, 61) - 0.5) * 0.1;
      stack.castShadow = true;
      stack.visible = false;
      tableGroup.add(stack);
      cashStacks.push(stack);
    }

    // Animated transfer gold coins pool
    const coinGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.022, 16);
    coinGeo.rotateX(Math.PI / 2);
    const flyingCoins: FlyingCoin[] = Array.from({ length: 16 }, () => {
      const mesh = new THREE.Mesh(coinGeo, goldMat);
      mesh.visible = false;
      scene.add(mesh);
      return {
        mesh,
        active: false,
        progress: 0,
        duration: 0.85,
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        arcHeight: 0.9,
      };
    });

    const tableWorldPos = new THREE.Vector3(1.55, 0.9, 1.38);
    const vaultInsidePos = new THREE.Vector3(0.08, 0.65, -1.55);

    const launchCoinTransfer = (dir: 'deposit' | 'withdraw') => {
      for (let i = 0; i < flyingCoins.length; i++) {
        const fc = flyingCoins[i];
        fc.active = true;
        fc.progress = -i * 0.045;
        fc.duration = 0.72 + Math.random() * 0.25;
        fc.arcHeight = 0.6 + Math.random() * 0.7;
        fc.from.copy(dir === 'deposit' ? tableWorldPos : vaultInsidePos);
        fc.from.x += (Math.random() - 0.5) * 0.35;
        fc.to.copy(dir === 'deposit' ? vaultInsidePos : tableWorldPos);
        fc.to.x += (Math.random() - 0.5) * 0.35;
        fc.mesh.visible = false;
      }
    };

    const resizeObs = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(180, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObs.observe(container);

    let lastPulseKey = pulseRef.current.key;
    let doorTargetAngle = -1.78; // slightly ajar so player can see inside treasure chamber
    let doorAngle = -1.15;
    let wheelSpeed = 0;
    let operateTimer = 0;
    let rafId = 0;
    let timerId = 0;
    let destroyed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        timerId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (destroyed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (st === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 70);
        }
      };
      timerId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (destroyed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      // Update visible gold bars & cash bundles smoothly based on real balances
      const { vault, cash } = balancesRef.current;
      // Logarithmic curve so both 1,000 GZC and 500,000+ GZC look gratifying
      const vaultCount =
        vault <= 0 ? 0 : Math.min(goldBars.length, Math.max(1, Math.round(Math.log10(vault + 10) * 7.6)));
      for (let i = 0; i < goldBars.length; i++) {
        goldBars[i].visible = i < vaultCount;
      }
      const cashCount =
        cash <= 0 ? 0 : Math.min(cashStacks.length, Math.max(1, Math.round(Math.log10(cash + 10) * 3.1)));
      for (let i = 0; i < cashStacks.length; i++) {
        cashStacks[i].visible = i < cashCount;
      }

      // Trigger door swing & coin flight on deposit / withdraw
      if (pulseRef.current.key !== lastPulseKey) {
        lastPulseKey = pulseRef.current.key;
        const dir = pulseRef.current.dir;
        if (dir) {
          launchCoinTransfer(dir);
          operateTimer = 2.0;
          wheelSpeed = dir === 'deposit' ? -6.5 : 6.5;
          doorTargetAngle = -2.18; // swing wider open during transfer
        }
      }

      if (operateTimer > 0) {
        operateTimer = Math.max(0, operateTimer - dt);
        beaconMat.color.set('#FBBF24');
        beaconMat.emissive.set('#F59E0B');
        if (operateTimer === 0) {
          doorTargetAngle = -1.78;
        }
      } else {
        beaconMat.color.set('#10B981');
        beaconMat.emissive.set('#10B981');
      }

      // Smooth heavy hydraulic door hinge swing
      doorAngle = THREE.MathUtils.damp(doorAngle, doorTargetAngle, 2.4, dt);
      doorPivot.rotation.y = doorAngle;

      // Wheel spin decays smoothly
      wheelSpeed = THREE.MathUtils.damp(wheelSpeed, 0, 2.2, dt);
      wheel.rotation.z += wheelSpeed * dt;

      // Retract bolts slightly when open
      const boltExt = doorAngle > -0.25 ? 0.94 : 0.85;
      for (const b of bolts) {
        const ang = b.userData.ang as number;
        b.position.x = Math.cos(ang) * boltExt;
        b.position.y = Math.sin(ang) * boltExt;
      }

      // Flying coins parabolic arc
      for (const fc of flyingCoins) {
        if (!fc.active) continue;
        fc.progress += dt / fc.duration;
        if (fc.progress < 0) {
          fc.mesh.visible = false;
          continue;
        }
        if (fc.progress >= 1) {
          fc.active = false;
          fc.mesh.visible = false;
          continue;
        }
        fc.mesh.visible = true;
        const t = fc.progress;
        fc.mesh.position.lerpVectors(fc.from, fc.to, t);
        fc.mesh.position.y += Math.sin(t * Math.PI) * fc.arcHeight;
        fc.mesh.rotation.y += dt * 11;
        fc.mesh.rotation.z += dt * 6;
      }

      // Subtle shimmer in gold vault lighting
      interiorGoldLight.intensity = 3.2 + Math.sin(elapsed * 1.8) * 0.35;

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      tick();
    } else {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      resizeObs.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          ms.forEach((m) => m.dispose());
        }
      });
      ownedTextures.forEach((t) => t.dispose());
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="w-full h-full relative rounded-2xl overflow-hidden bg-[#0F1517] select-none cursor-grab active:cursor-grabbing"
      aria-label="Caja fuerte privada en 3D interactiva"
    />
  );
};
