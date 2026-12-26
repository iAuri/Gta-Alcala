import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { detectSoftwareGl } from '../game/threeShared.ts';
import type { GrowPotInfo, GrowPotStage } from '../shared/types.ts';

export interface GrowRoom3DProps {
  pots: GrowPotInfo[];
  selectedSlot: number;
  wateringSlot: number | null;
  harvestPulseKey: number;
  harvestPulseSlot: number | null;
  onSelectSlot: (slotIndex: number) => void;
}

interface WaterDropParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  active: boolean;
  life: number;
  maxLife: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  active: boolean;
  life: number;
  maxLife: number;
}

interface PotRig {
  slotIndex: number;
  hitTarget: THREE.Mesh;
  group: THREE.Group;
  soilMesh: THREE.Mesh;
  soilMat: THREE.MeshStandardMaterial;
  selectionRing: THREE.Mesh;
  selectionMat: THREE.MeshBasicMaterial;
  lampBarMat: THREE.MeshStandardMaterial;
  lampLight: THREE.PointLight;
  beamMat: THREE.ShaderMaterial;
  plantContainer: THREE.Group;
  currentStage: GrowPotStage | null;
  swayPhase: number;
  droopFactor: number;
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
  opts?: { repeatX?: number; repeatY?: number; isLinear?: boolean; anisotropy?: number },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts?.isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(opts?.repeatX ?? 1, opts?.repeatY ?? 1);
  if (opts?.anisotropy) tex.anisotropy = opts.anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createFanLeafGeometry(length: number, width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-width * 0.45, length * 0.2, -width * 0.62, length * 0.55, -width * 0.3, length * 0.8);
  shape.lineTo(0, length);
  shape.lineTo(width * 0.3, length * 0.8);
  shape.bezierCurveTo(width * 0.62, length * 0.55, width * 0.45, length * 0.2, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: false,
    curveSegments: 8,
  });
  // Orient leaf extending along +Z from pivot (0,0,0), slight arch
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = Math.min(1, Math.max(0, Math.abs(z) / Math.max(0.01, length)));
    const arch = Math.sin(t * Math.PI) * length * 0.09 - t * t * length * 0.14;
    pos.setY(i, pos.getY(i) + arch);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildFanLeafCluster(
  bladeGeoSmall: THREE.BufferGeometry,
  bladeGeoMed: THREE.BufferGeometry,
  bladeGeoBig: THREE.BufferGeometry,
  matDark: THREE.Material,
  matBright: THREE.Material,
  scale = 1,
  bladesCount = 7,
): THREE.Group {
  const g = new THREE.Group();
  const angles =
    bladesCount >= 7
      ? [-1.22, -0.82, -0.4, 0, 0.4, 0.82, 1.22]
      : bladesCount === 5
        ? [-0.95, -0.46, 0, 0.46, 0.95]
        : [-0.52, 0, 0.52];

  angles.forEach((ang, i) => {
    const distFromCenter = Math.abs(i - (angles.length - 1) / 2);
    const bladeScale =
      scale * (distFromCenter < 0.1 ? 1.08 : distFromCenter <= 1.1 ? 0.86 : distFromCenter <= 2.1 ? 0.68 : 0.48);
    const geo = distFromCenter < 0.1 ? bladeGeoBig : distFromCenter <= 1.1 ? bladeGeoMed : bladeGeoSmall;
    const mat = i % 2 === 0 ? matDark : matBright;
    const m = new THREE.Mesh(geo, mat);
    m.rotation.y = ang;
    m.rotation.x = 0.08 + distFromCenter * 0.06;
    m.scale.setScalar(bladeScale);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  });
  return g;
}

function createLightConeShaderMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: 0.22 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float verticalFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
        float edgeFade = abs(dot(normalize(vNormalView), normalize(vViewPos)));
        float alpha = verticalFade * pow(edgeFade, 0.9) * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

function disposeSubtree(root: THREE.Object3D, skipGeos: Set<THREE.BufferGeometry>, skipMats: Set<THREE.Material>) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !skipGeos.has(mesh.geometry)) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!skipMats.has(m)) {
          m.dispose();
        }
      }
    }
  });
}

export const GrowRoom3D: React.FC<GrowRoom3DProps> = ({
  pots,
  selectedSlot,
  wateringSlot,
  harvestPulseKey,
  harvestPulseSlot,
  onSelectSlot,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const potsRef = useRef<GrowPotInfo[]>(pots);
  potsRef.current = pots;

  const selectedSlotRef = useRef<number>(selectedSlot);
  selectedSlotRef.current = selectedSlot;

  const wateringSlotRef = useRef<number | null>(wateringSlot);
  wateringSlotRef.current = wateringSlot;

  const onSelectSlotRef = useRef(onSelectSlot);
  onSelectSlotRef.current = onSelectSlot;

  const harvestTriggerRef = useRef<{ key: number; slot: number | null }>({
    key: harvestPulseKey,
    slot: harvestPulseSlot,
  });
  harvestTriggerRef.current = { key: harvestPulseKey, slot: harvestPulseSlot };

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
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    const rect = container.getBoundingClientRect();
    const initW = Math.max(240, Math.floor(rect.width || container.clientWidth || 640));
    const initH = Math.max(200, Math.floor(rect.height || container.clientHeight || 360));
    renderer.setSize(initW, initH, false);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#141914');
    scene.fog = new THREE.FogExp2('#141914', 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 60);
    camera.position.set(0.2, 2.7, 5.95);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.05, 0.05);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.2;
    controls.maxDistance = 8.4;
    controls.minPolarAngle = 0.55;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minAzimuthAngle = -Math.PI * 0.36;
    controls.maxAzimuthAngle = Math.PI * 0.36;
    controls.update();

    // Shared textures (disposed on unmount)
    const ownedTextures: THREE.Texture[] = [];
    const registerTex = (t: THREE.CanvasTexture) => {
      ownedTextures.push(t);
      return t;
    };

    const floorTex = registerTex(
      makeCanvasTexture(
        256,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#383C3A';
          ctx.fillRect(0, 0, w, h);
          const tiles = 4;
          const step = w / tiles;
          for (let r = 0; r < tiles; r++) {
            for (let c = 0; c < tiles; c++) {
              const j = makeSeededHash(c, r, 11);
              const lum = Math.round(62 + (j - 0.5) * 16);
              ctx.fillStyle = `rgb(${lum},${lum + 2},${lum})`;
              ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
              // faint mineral speckles
              for (let k = 0; k < 40; k++) {
                const sx = c * step + 4 + makeSeededHash(k, c * 7 + r, 23) * (step - 8);
                const sy = r * step + 4 + makeSeededHash(r * 13 + k, c, 37) * (step - 8);
                ctx.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
                ctx.fillRect(sx, sy, 2, 2);
              }
            }
          }
        },
        { repeatX: 3, repeatY: 2.5, anisotropy: maxAnisotropy },
      ),
    );

    const floorBump = registerTex(
      makeCanvasTexture(
        256,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#242424';
          ctx.fillRect(0, 0, w, h);
          const step = w / 4;
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
              ctx.fillStyle = '#C8C8C8';
              ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
            }
          }
        },
        { repeatX: 3, repeatY: 2.5, isLinear: true, anisotropy: maxAnisotropy },
      ),
    );

    const mylarTex = registerTex(
      makeCanvasTexture(
        256,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#B8C0C4';
          ctx.fillRect(0, 0, w, h);
          const cell = 16;
          for (let y = 0; y < h; y += cell) {
            for (let x = 0; x < w; x += cell) {
              const j = makeSeededHash(x / cell, y / cell, 91);
              const v = Math.round(176 + (j - 0.5) * 44);
              ctx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
              ctx.beginPath();
              ctx.moveTo(x + cell / 2, y + 1);
              ctx.lineTo(x + cell - 1, y + cell / 2);
              ctx.lineTo(x + cell / 2, y + cell - 1);
              ctx.lineTo(x + 1, y + cell / 2);
              ctx.closePath();
              ctx.fill();
            }
          }
          ctx.strokeStyle = 'rgba(70,80,86,0.28)';
          ctx.lineWidth = 1;
          for (let i = 0; i < w; i += cell) {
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
        { repeatX: 3.5, repeatY: 2, anisotropy: maxAnisotropy },
      ),
    );

    const terracottaTex = registerTex(
      makeCanvasTexture(
        256,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#9E4B2E';
          ctx.fillRect(0, 0, w, h);
          for (let y = 0; y < h; y++) {
            const band = Math.sin(y * 0.08) * 8 + (makeSeededHash(y, 1, 7) - 0.5) * 14;
            ctx.fillStyle = `rgba(${158 + band},${75 + band * 0.5},${46 + band * 0.35},0.35)`;
            ctx.fillRect(0, y, w, 1);
          }
          // subtle mineral lime bloom near rim/base
          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, 'rgba(235,215,190,0.22)');
          grad.addColorStop(0.25, 'rgba(0,0,0,0)');
          grad.addColorStop(0.85, 'rgba(40,18,10,0.2)');
          grad.addColorStop(1, 'rgba(220,200,180,0.18)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        },
        { repeatX: 1, repeatY: 1, anisotropy: maxAnisotropy },
      ),
    );

    const soilTex = registerTex(
      makeCanvasTexture(
        128,
        128,
        (ctx, w, h) => {
          ctx.fillStyle = '#3B281B';
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 650; i++) {
            const x = makeSeededHash(i, 1, 55) * w;
            const y = makeSeededHash(i, 2, 77) * h;
            const r = 1 + makeSeededHash(i, 3, 99) * 2.4;
            const pick = i % 16;
            if (pick === 0) {
              // perlite white fleck
              ctx.fillStyle = 'rgba(224,218,204,0.85)';
            } else if (pick < 6) {
              ctx.fillStyle = 'rgba(84,56,36,0.65)';
            } else {
              ctx.fillStyle = 'rgba(28,18,12,0.58)';
            }
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        },
        { repeatX: 1, repeatY: 1 },
      ),
    );

    const contactShadowTex = registerTex(
      makeCanvasTexture(128, 128, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(0,0,0,0.65)');
        g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
    );

    // Wall hygrometer gauge canvas
    const gaugeCanvas = document.createElement('canvas');
    gaugeCanvas.width = 256;
    gaugeCanvas.height = 140;
    const gaugeCtx = gaugeCanvas.getContext('2d')!;
    const gaugeTex = registerTex(new THREE.CanvasTexture(gaugeCanvas));
    gaugeTex.colorSpace = THREE.SRGBColorSpace;
    const drawGauge = (temp: number, rh: number) => {
      gaugeCtx.fillStyle = '#0E1612';
      gaugeCtx.fillRect(0, 0, 256, 140);
      gaugeCtx.strokeStyle = '#33413A';
      gaugeCtx.lineWidth = 6;
      gaugeCtx.strokeRect(3, 3, 250, 134);
      gaugeCtx.fillStyle = '#7FB08F';
      gaugeCtx.font = '600 18px "JetBrains Mono", monospace';
      gaugeCtx.fillText('TEMP / HR', 20, 32);
      gaugeCtx.fillStyle = '#FBBF24';
      gaugeCtx.font = '700 44px "JetBrains Mono", monospace';
      gaugeCtx.fillText(`${temp.toFixed(1)}°`, 20, 86);
      gaugeCtx.fillStyle = '#38BDF8';
      gaugeCtx.font = '700 40px "JetBrains Mono", monospace';
      gaugeCtx.fillText(`${Math.round(rh)}%`, 154, 86);
      gaugeCtx.fillStyle = '#94A39B';
      gaugeCtx.font = '600 15px "JetBrains Mono", monospace';
      gaugeCtx.fillText('CICLO LED · 18/6', 20, 120);
      gaugeTex.needsUpdate = true;
    };
    drawGauge(24.6, 56);

    // Lighting — warm/full-spectrum indoor contrast
    const hemi = new THREE.HemisphereLight('#D8E5D4', '#2A231B', 0.65);
    scene.add(hemi);

    const keyDir = new THREE.DirectionalLight('#FFF1D6', 1.35);
    keyDir.position.set(2.4, 5.4, 4.2);
    if (!isSoftwareGl) {
      keyDir.castShadow = true;
      keyDir.shadow.mapSize.set(1024, 1024);
      keyDir.shadow.camera.near = 1;
      keyDir.shadow.camera.far = 16;
      keyDir.shadow.camera.left = -4.2;
      keyDir.shadow.camera.right = 4.2;
      keyDir.shadow.camera.top = 4.2;
      keyDir.shadow.camera.bottom = -3;
      keyDir.shadow.bias = -0.0005;
      keyDir.shadow.normalBias = 0.025;
    }
    scene.add(keyDir);

    const rimLight = new THREE.DirectionalLight('#7DD3FC', 0.45);
    rimLight.position.set(-4.2, 2.8, -2.5);
    scene.add(rimLight);

    // Grow tent room architecture
    const roomW = 6.6;
    const roomD = 3.8;
    const roomH = 3.35;

    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      bumpMap: floorBump,
      bumpScale: 0.025,
      roughness: 0.72,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.16, roomD), floorMat);
    floor.position.set(0, -0.08, 0);
    floor.receiveShadow = true;
    scene.add(floor);

    const mylarMat = new THREE.MeshStandardMaterial({
      map: mylarTex,
      roughness: 0.34,
      metalness: 0.86,
      envMapIntensity: 0.9,
    });
    const darkCanvasMat = new THREE.MeshStandardMaterial({
      color: '#191F1C',
      roughness: 0.9,
      metalness: 0.05,
    });
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#D8DEE2',
      roughness: 0.35,
      metalness: 0.82,
    });
    const blackMetalMat = new THREE.MeshStandardMaterial({
      color: '#1C2220',
      roughness: 0.45,
      metalness: 0.75,
    });

    // Back wall (mylar interior + dark exterior backing)
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW - 0.1, roomH), mylarMat);
    backWall.position.set(0, roomH / 2, -roomD / 2 + 0.06);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const backOuter = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.1), darkCanvasMat);
    backOuter.position.set(0, roomH / 2, -roomD / 2);
    scene.add(backOuter);

    // Side walls (partial height cutaway feel so camera orbits cleanly)
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, roomH, roomD), darkCanvasMat);
    leftWall.position.set(-roomW / 2, roomH / 2, 0);
    scene.add(leftWall);
    const leftMylar = new THREE.Mesh(new THREE.PlaneGeometry(roomD - 0.12, roomH), mylarMat);
    leftMylar.rotation.y = Math.PI / 2;
    leftMylar.position.set(-roomW / 2 + 0.06, roomH / 2, 0);
    leftMylar.receiveShadow = true;
    scene.add(leftMylar);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, roomH, roomD), darkCanvasMat);
    rightWall.position.set(roomW / 2, roomH / 2, 0);
    scene.add(rightWall);
    const rightMylar = new THREE.Mesh(new THREE.PlaneGeometry(roomD - 0.12, roomH), mylarMat);
    rightMylar.rotation.y = -Math.PI / 2;
    rightMylar.position.set(roomW / 2 - 0.06, roomH / 2, 0);
    rightMylar.receiveShadow = true;
    scene.add(rightMylar);

    // Drip tray liner on floor
    const trayMat = new THREE.MeshStandardMaterial({
      color: '#1A1E1C',
      roughness: 0.62,
      metalness: 0.15,
    });
    const dripTray = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.06, 2.25), trayMat);
    dripTray.position.set(0, 0.03, 0.05);
    dripTray.receiveShadow = true;
    scene.add(dripTray);

    // Raised lip around drip tray
    const lipLongGeo = new THREE.BoxGeometry(5.95, 0.09, 0.06);
    const lipShortGeo = new THREE.BoxGeometry(0.06, 0.09, 2.35);
    for (const zOff of [-1.09, 1.19]) {
      const lip = new THREE.Mesh(lipLongGeo, blackMetalMat);
      lip.position.set(0, 0.045, zOff);
      scene.add(lip);
    }
    for (const xOff of [-2.94, 2.94]) {
      const lip = new THREE.Mesh(lipShortGeo, blackMetalMat);
      lip.position.set(xOff, 0.045, 0.05);
      scene.add(lip);
    }

    // Steel grow tent frame poles & corners
    const poleGeoV = new THREE.CylinderGeometry(0.038, 0.038, roomH, 10);
    const corners: [number, number][] = [
      [-roomW / 2 + 0.08, -roomD / 2 + 0.08],
      [roomW / 2 - 0.08, -roomD / 2 + 0.08],
      [-roomW / 2 + 0.08, roomD / 2 - 0.08],
      [roomW / 2 - 0.08, roomD / 2 - 0.08],
    ];
    for (const [cx, cz] of corners) {
      const pole = new THREE.Mesh(poleGeoV, poleMat);
      pole.position.set(cx, roomH / 2, cz);
      scene.add(pole);
    }
    const topBackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, roomW - 0.16, 10), poleMat);
    topBackBar.rotation.z = Math.PI / 2;
    topBackBar.position.set(0, roomH - 0.06, -roomD / 2 + 0.08);
    scene.add(topBackBar);
    const topMidBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, roomW - 0.16, 10), poleMat);
    topMidBar.rotation.z = Math.PI / 2;
    topMidBar.position.set(0, roomH - 0.16, 0.05);
    scene.add(topMidBar);

    // Inline carbon filter + exhaust ducting along top rear
    const ductMat = new THREE.MeshStandardMaterial({
      color: '#C7CFD4',
      roughness: 0.3,
      metalness: 0.88,
    });
    const carbonFilter = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.35, 18), blackMetalMat);
    carbonFilter.rotation.z = Math.PI / 2;
    carbonFilter.position.set(-1.35, 2.86, -1.2);
    scene.add(carbonFilter);
    const filterCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.12, 18), ductMat);
    filterCollar.rotation.z = Math.PI / 2;
    filterCollar.position.set(-0.68, 2.86, -1.2);
    scene.add(filterCollar);
    const ductCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.64, 2.86, -1.2),
      new THREE.Vector3(0.45, 2.86, -1.2),
      new THREE.Vector3(1.55, 2.9, -1.18),
      new THREE.Vector3(2.45, 2.92, -1.32),
      new THREE.Vector3(3.25, 2.92, -1.32),
    ]);
    const ductTube = new THREE.Mesh(new THREE.TubeGeometry(ductCurve, 28, 0.15, 14, false), ductMat);
    scene.add(ductTube);

    // Hygrometer panel on back wall
    const gaugeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.06), blackMetalMat);
    gaugeFrame.position.set(2.15, 1.85, -roomD / 2 + 0.11);
    scene.add(gaugeFrame);
    const gaugeScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.36),
      new THREE.MeshBasicMaterial({ map: gaugeTex }),
    );
    gaugeScreen.position.set(2.15, 1.85, -roomD / 2 + 0.145);
    scene.add(gaugeScreen);

    // Oscillating clip-on fan on left front pole
    const fanPivot = new THREE.Group();
    fanPivot.position.set(-roomW / 2 + 0.22, 1.95, 0.95);
    fanPivot.rotation.y = 0.72;
    scene.add(fanPivot);

    const fanClip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.14), blackMetalMat);
    fanClip.position.set(-0.1, 0, 0);
    fanPivot.add(fanClip);

    const fanHead = new THREE.Group();
    fanHead.rotation.x = 0.18;
    fanPivot.add(fanHead);

    const fanMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.18, 12), blackMetalMat);
    fanMotor.rotation.x = Math.PI / 2;
    fanHead.add(fanMotor);

    const fanCage = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.015, 8, 22),
      new THREE.MeshStandardMaterial({ color: '#A3AEB3', roughness: 0.35, metalness: 0.85 }),
    );
    fanCage.position.z = 0.12;
    fanHead.add(fanCage);

    const fanBlades = new THREE.Group();
    fanBlades.position.z = 0.11;
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#2F393D', roughness: 0.5, metalness: 0.2 });
    const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), bladeMat);
    fanHub.rotation.x = Math.PI / 2;
    fanBlades.add(fanHub);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.19, 0.01), bladeMat);
      const ang = (i / 4) * Math.PI * 2;
      b.position.set(Math.cos(ang) * 0.11, Math.sin(ang) * 0.11, 0);
      b.rotation.z = ang + Math.PI / 2;
      b.rotation.y = 0.28;
      fanBlades.add(b);
    }
    fanHead.add(fanBlades);

    // Watering can prop seated on floor right corner
    const canGroup = new THREE.Group();
    canGroup.position.set(2.38, 0.06, 0.86);
    canGroup.rotation.y = -0.58;
    scene.add(canGroup);
    const canMat = new THREE.MeshStandardMaterial({ color: '#1F6E8C', roughness: 0.38, metalness: 0.35 });
    const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.38, 16), canMat);
    canBody.position.y = 0.19;
    canBody.castShadow = true;
    canGroup.add(canBody);
    const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.055, 0.42, 10), canMat);
    canSpout.position.set(-0.24, 0.28, 0);
    canSpout.rotation.z = 0.72;
    canGroup.add(canSpout);
    const canRose = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.028, 0.06, 12), poleMat);
    canRose.position.set(-0.4, 0.44, 0);
    canRose.rotation.z = 0.72;
    canGroup.add(canRose);
    const canHandle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 8, 16, Math.PI * 1.15), canMat);
    canHandle.position.set(0.18, 0.24, 0);
    canHandle.rotation.z = -Math.PI * 0.55;
    canGroup.add(canHandle);

    // Shared plant geometries & materials (kept alive for whole mount)
    const sharedGeos = new Set<THREE.BufferGeometry>();
    const sharedMats = new Set<THREE.Material>();
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      sharedGeos.add(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      sharedMats.add(m);
      return m;
    };

    const bladeGeoSmall = regGeo(createFanLeafGeometry(0.24, 0.085));
    const bladeGeoMed = regGeo(createFanLeafGeometry(0.36, 0.125));
    const bladeGeoBig = regGeo(createFanLeafGeometry(0.46, 0.155));

    const stemMat = regMat(
      new THREE.MeshStandardMaterial({ color: '#456B24', roughness: 0.78, metalness: 0.02 }),
    );
    const leafDarkMat = regMat(
      new THREE.MeshStandardMaterial({
        color: '#2F6F1E',
        roughness: 0.56,
        metalness: 0.04,
        side: THREE.DoubleSide,
      }),
    );
    const leafBrightMat = regMat(
      new THREE.MeshStandardMaterial({
        color: '#4F9E2B',
        roughness: 0.52,
        metalness: 0.04,
        side: THREE.DoubleSide,
      }),
    );
    const leafSproutMat = regMat(
      new THREE.MeshStandardMaterial({
        color: '#76C43B',
        roughness: 0.48,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    const budBaseMat = regMat(
      new THREE.MeshStandardMaterial({
        color: '#6BB238',
        roughness: 0.65,
        metalness: 0.04,
      }),
    );
    const budBrightMat = regMat(
      new THREE.MeshStandardMaterial({
        color: '#9BE052',
        roughness: 0.58,
        metalness: 0.06,
      }),
    );
    const pistilMat = regMat(
      new THREE.MeshStandardMaterial({
        color: '#F59E0B',
        emissive: '#92400E',
        emissiveIntensity: 0.35,
        roughness: 0.55,
      }),
    );
    const trichomeMat = regMat(
      new THREE.MeshStandardMaterial({
        color: '#FEF9C3',
        emissive: '#FDE047',
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.3,
      }),
    );

    const potTerracottaMat = regMat(
      new THREE.MeshStandardMaterial({
        map: terracottaTex,
        roughness: 0.78,
        metalness: 0.04,
      }),
    );
    const saucerMat = regMat(
      new THREE.MeshStandardMaterial({
        color: '#6D3520',
        roughness: 0.75,
        metalness: 0.05,
      }),
    );

    const buildPlantForStage = (stage: GrowPotStage, slotIndex: number): THREE.Group => {
      const root = new THREE.Group();
      root.position.y = 0.63; // Soil top level

      if (stage === 'empty') {
        return root;
      }

      if (stage === 'seed') {
        const seedShell = new THREE.Mesh(
          new THREE.SphereGeometry(0.042, 10, 8),
          new THREE.MeshStandardMaterial({ color: '#A3825C', roughness: 0.75 }),
        );
        seedShell.scale.set(1.2, 0.85, 0.9);
        seedShell.position.set(-0.025, 0.025, 0.01);
        root.add(seedShell);

        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.01, 0.01, 0),
          new THREE.Vector3(0.01, 0.08, 0),
          new THREE.Vector3(0.03, 0.14, 0.02),
        ]);
        const hook = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.014, 8, false), leafSproutMat);
        hook.castShadow = true;
        root.add(hook);

        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), leafSproutMat);
        tip.scale.set(1.4, 0.4, 0.9);
        tip.position.set(0.045, 0.145, 0.025);
        tip.rotation.z = -0.35;
        root.add(tip);
        return root;
      }

      if (stage === 'sprout') {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.28, 8), stemMat);
        stem.position.y = 0.14;
        stem.castShadow = true;
        root.add(stem);

        for (const side of [-1, 1]) {
          const cot = new THREE.Mesh(bladeGeoSmall, leafSproutMat);
          cot.position.set(0, 0.17, 0);
          cot.rotation.y = side * Math.PI * 0.5;
          cot.rotation.x = 0.35;
          cot.scale.setScalar(0.65);
          root.add(cot);
        }
        const fan = buildFanLeafCluster(bladeGeoSmall, bladeGeoMed, bladeGeoBig, leafDarkMat, leafSproutMat, 0.58, 3);
        fan.position.y = 0.26;
        fan.rotation.y = slotIndex * 0.9;
        root.add(fan);
        return root;
      }

      // veg | flowering | ready
      const isFlowering = stage === 'flowering' || stage === 'ready';
      const isReady = stage === 'ready';
      const height = isReady ? 1.18 : isFlowering ? 0.98 : 0.72;

      const mainStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.048, height, 10),
        stemMat,
      );
      mainStem.position.y = height / 2;
      mainStem.castShadow = true;
      root.add(mainStem);

      const branchCount = isReady ? 9 : isFlowering ? 7 : 5;
      for (let i = 0; i < branchCount; i++) {
        const frac = 0.24 + (i / branchCount) * 0.62;
        const yPos = frac * height;
        const yaw = i * 2.39996 + slotIndex * 0.85; // golden angle phyllotaxis
        const brLen = (1 - frac * 0.48) * (isReady ? 0.46 : isFlowering ? 0.38 : 0.3);

        const branch = new THREE.Group();
        branch.position.y = yPos;
        branch.rotation.y = yaw;

        const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.017, brLen, 6), stemMat);
        twig.rotation.z = -0.95;
        twig.position.set(Math.sin(0.95) * (brLen / 2), Math.cos(0.95) * (brLen / 2), 0);
        twig.castShadow = true;
        branch.add(twig);

        const leafTip = buildFanLeafCluster(
          bladeGeoSmall,
          bladeGeoMed,
          bladeGeoBig,
          leafDarkMat,
          leafBrightMat,
          (isReady ? 0.92 : isFlowering ? 0.84 : 0.74) * (1 - frac * 0.28),
          frac > 0.55 ? 5 : 7,
        );
        leafTip.position.set(Math.sin(0.95) * brLen * 0.92, Math.cos(0.95) * brLen * 0.92, 0);
        leafTip.rotation.y = Math.PI / 2;
        leafTip.rotation.x = 0.16;
        branch.add(leafTip);

        // Side buds on flowering/ready
        if (isFlowering && i >= 1) {
          const budGroup = new THREE.Group();
          budGroup.position.set(Math.sin(0.95) * brLen * 0.62, Math.cos(0.95) * brLen * 0.62 + 0.05, 0);
          const bRad = isReady ? 0.072 : 0.052;
          const bH = isReady ? 0.19 : 0.13;
          const bud = new THREE.Mesh(new THREE.CapsuleGeometry(bRad, bH * 0.6, 5, 10), i % 2 === 0 ? budBaseMat : budBrightMat);
          bud.castShadow = true;
          budGroup.add(bud);

          // Amber pistils & golden trichomes
          const pistilCount = isReady ? 6 : 3;
          for (let p = 0; p < pistilCount; p++) {
            const pAng = (p / pistilCount) * Math.PI * 2;
            const pist = new THREE.Mesh(
              new THREE.SphereGeometry(isReady ? 0.015 : 0.011, 6, 6),
              p % 2 === 0 ? pistilMat : trichomeMat,
            );
            pist.position.set(
              Math.cos(pAng) * (bRad * 0.95),
              (makeSeededHash(i, p, 41) - 0.5) * bH * 0.75,
              Math.sin(pAng) * (bRad * 0.95),
            );
            budGroup.add(pist);
          }
          branch.add(budGroup);
        }

        root.add(branch);
      }

      // Main apical crown / cola
      const topLeaf = buildFanLeafCluster(
        bladeGeoSmall,
        bladeGeoMed,
        bladeGeoBig,
        leafDarkMat,
        leafBrightMat,
        isReady ? 0.7 : 0.64,
        5,
      );
      topLeaf.position.y = height - 0.16;
      topLeaf.rotation.y = slotIndex * 1.1;
      root.add(topLeaf);

      if (isFlowering) {
        const cola = new THREE.Group();
        cola.position.y = height + (isReady ? 0.06 : 0.02);
        const coreH = isReady ? 0.34 : 0.22;
        const coreR = isReady ? 0.1 : 0.072;
        for (let k = 0; k < 4; k++) {
          const lobe = new THREE.Mesh(
            new THREE.CapsuleGeometry(coreR * (1 - k * 0.14), coreH * 0.55, 6, 12),
            k % 2 === 0 ? budBaseMat : budBrightMat,
          );
          lobe.position.set(
            Math.cos(k * 1.7) * 0.022,
            k * 0.065 - 0.05,
            Math.sin(k * 1.7) * 0.022,
          );
          lobe.castShadow = true;
          cola.add(lobe);
        }
        const speckCount = isReady ? 22 : 10;
        for (let s = 0; s < speckCount; s++) {
          const ang = s * 2.4;
          const ry = (makeSeededHash(s, slotIndex, 77) - 0.3) * coreH;
          const sp = new THREE.Mesh(
            new THREE.OctahedronGeometry(isReady ? 0.017 : 0.012, 0),
            s % 3 === 0 ? pistilMat : trichomeMat,
          );
          sp.position.set(
            Math.cos(ang) * (coreR * 0.96),
            ry,
            Math.sin(ang) * (coreR * 0.96),
          );
          cola.add(sp);
        }
        root.add(cola);
      }

      return root;
    };

    // Build 3 pot bays + hanging LED lights
    const potSpacing = 1.72;
    const potRigs: PotRig[] = [];
    const hitTargets: THREE.Object3D[] = [];

    for (let slot = 0; slot < 3; slot++) {
      const px = (slot - 1) * potSpacing;
      const pz = 0.05;
      const group = new THREE.Group();
      group.position.set(px, 0.06, pz);
      scene.add(group);

      // Soft contact shadow disc
      const shadowDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(1.18, 1.18),
        new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          depthWrite: false,
        }),
      );
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.004;
      group.add(shadowDisc);

      // Selection ring on drip tray
      const selectionMat = new THREE.MeshBasicMaterial({
        color: '#A3E635',
        transparent: true,
        opacity: slot === selectedSlotRef.current ? 0.92 : 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const selectionRing = new THREE.Mesh(new THREE.RingGeometry(0.49, 0.56, 36), selectionMat);
      selectionRing.rotation.x = -Math.PI / 2;
      selectionRing.position.y = 0.012;
      group.add(selectionRing);

      // Ceramic saucer
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.39, 0.06, 24), saucerMat);
      saucer.position.y = 0.03;
      saucer.receiveShadow = true;
      saucer.castShadow = true;
      group.add(saucer);

      // Terracotta pot body + rim
      const potBody = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.27, 0.56, 28), potTerracottaMat);
      potBody.position.y = 0.34;
      potBody.castShadow = true;
      potBody.receiveShadow = true;
      group.add(potBody);

      const potRim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.405, 0.09, 28), potTerracottaMat);
      potRim.position.y = 0.62;
      potRim.castShadow = true;
      potRim.receiveShadow = true;
      group.add(potRim);

      // Soil disc
      const soilMat = new THREE.MeshStandardMaterial({
        map: soilTex,
        color: '#9C7D62',
        roughness: 0.94,
        metalness: 0.02,
      });
      const soilMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.365, 0.36, 0.04, 24), soilMat);
      soilMesh.position.y = 0.615;
      soilMesh.receiveShadow = true;
      group.add(soilMesh);

      // Plant container
      const plantContainer = new THREE.Group();
      group.add(plantContainer);

      // Invisible generous click target for easy touch/mouse pot selection
      const hitTarget = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.58, 1.9, 10),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitTarget.position.y = 0.95;
      hitTarget.userData.slotIndex = slot;
      group.add(hitTarget);
      hitTargets.push(hitTarget);

      // Suspended LED quantum board above each pot
      const fixtureGroup = new THREE.Group();
      fixtureGroup.position.set(px, 2.52, pz);
      scene.add(fixtureGroup);

      // Steel hanging cables to topMidBar
      for (const sx of [-0.36, 0.36]) {
        const cable = new THREE.Mesh(
          new THREE.CylinderGeometry(0.009, 0.009, 0.72, 6),
          poleMat,
        );
        cable.position.set(sx, 0.36, 0);
        fixtureGroup.add(cable);
      }

      // Aluminum heatsink body
      const heatsink = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.075, 0.44), blackMetalMat);
      heatsink.castShadow = true;
      fixtureGroup.add(heatsink);

      // Cooling fins on top
      for (let f = -3; f <= 3; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.045, 0.02), poleMat);
        fin.position.set(0, 0.055, f * 0.055);
        fixtureGroup.add(fin);
      }

      // Glowing diode underside
      const lampBarMat = new THREE.MeshStandardMaterial({
        color: '#FFFBEB',
        emissive: '#FFE8A3',
        emissiveIntensity: 1.5,
        roughness: 0.25,
      });
      const lampStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.36), lampBarMat);
      lampStrip.rotation.x = Math.PI / 2;
      lampStrip.position.y = -0.04;
      fixtureGroup.add(lampStrip);

      // Soft volumetric light cone
      const beamMat = createLightConeShaderMaterial('#FFE4A8');
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.88, 2.25, 22, 1, true), beamMat);
      beam.position.y = -1.18;
      fixtureGroup.add(beam);

      // Local practical light
      const lampLight = new THREE.PointLight('#FFE7BA', 1.9, 5.2, 1.8);
      lampLight.position.set(0, -0.15, 0);
      fixtureGroup.add(lampLight);

      potRigs.push({
        slotIndex: slot,
        hitTarget,
        group,
        soilMesh,
        soilMat,
        selectionRing,
        selectionMat,
        lampBarMat,
        lampLight,
        beamMat,
        plantContainer,
        currentStage: null,
        swayPhase: slot * 1.9,
        droopFactor: 0,
      });
    }

    // Floating dust motes under LED lights
    const dustCount = 56;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (makeSeededHash(i, 1, 13) - 0.5) * 5.2;
      dustPositions[i * 3 + 1] = 0.5 + makeSeededHash(i, 2, 29) * 2.1;
      dustPositions[i * 3 + 2] = (makeSeededHash(i, 3, 47) - 0.5) * 2.0;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#FEF3C7',
      size: 0.035,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Watering droplets pool
    const dropGeo = new THREE.SphereGeometry(0.025, 6, 6);
    const dropMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.9,
      roughness: 0.1,
    });
    const drops: WaterDropParticle[] = Array.from({ length: 34 }, () => {
      const mesh = new THREE.Mesh(dropGeo, dropMat);
      mesh.visible = false;
      mesh.scale.set(0.75, 1.5, 0.75);
      scene.add(mesh);
      return { mesh, vel: new THREE.Vector3(), active: false, life: 0, maxLife: 0.65 };
    });

    // Harvest pollen sparkle burst pool
    const sparkGeo = new THREE.OctahedronGeometry(0.032, 0);
    const sparkMat = new THREE.MeshStandardMaterial({
      color: '#FDE047',
      emissive: '#F59E0B',
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.5,
    });
    const sparks: SparkParticle[] = Array.from({ length: 30 }, () => {
      const mesh = new THREE.Mesh(sparkGeo, sparkMat);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, vel: new THREE.Vector3(), active: false, life: 0, maxLife: 1.1 };
    });

    const spawnWaterDrops = (slotIdx: number) => {
      const px = (slotIdx - 1) * potSpacing;
      for (let i = 0; i < 3; i++) {
        const d = drops.find((p) => !p.active);
        if (!d) break;
        d.active = true;
        d.life = 0;
        d.maxLife = 0.45 + Math.random() * 0.22;
        d.mesh.visible = true;
        const r = Math.random() * 0.28;
        const a = Math.random() * Math.PI * 2;
        d.mesh.position.set(px + Math.cos(a) * r, 1.55 + Math.random() * 0.2, 0.05 + Math.sin(a) * r);
        d.vel.set((Math.random() - 0.5) * 0.22, -1.6 - Math.random() * 0.9, (Math.random() - 0.5) * 0.22);
      }
    };

    const spawnHarvestSparks = (slotIdx: number) => {
      const px = (slotIdx - 1) * potSpacing;
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.active = true;
        s.life = 0;
        s.maxLife = 0.8 + Math.random() * 0.55;
        s.mesh.visible = true;
        s.mesh.position.set(
          px + (Math.random() - 0.5) * 0.35,
          0.95 + Math.random() * 0.45,
          0.05 + (Math.random() - 0.5) * 0.35,
        );
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.65 + Math.random() * 1.45;
        s.vel.set(Math.cos(ang) * spd, 1.4 + Math.random() * 1.6, Math.sin(ang) * spd);
      }
    };

    // Click/tap raycasting to select a pot inside 3D view
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 7) return;
      const b = renderer.domElement.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) return;
      pointerNdc.x = ((e.clientX - b.left) / b.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - b.top) / b.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length > 0) {
        const slot = hits[0].object.userData.slotIndex as number;
        if (typeof slot === 'number') {
          onSelectSlotRef.current(slot);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for responsive container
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

    let lastHarvestKey = harvestTriggerRef.current.key;
    let rafId = 0;
    let timerId = 0;
    let destroyed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let waterSpawnTimer = 0;
    let gaugeTimer = 0;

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

      // Sync pots & rebuild geometry only when stage changes
      const curPots = potsRef.current;
      const curSelected = selectedSlotRef.current;
      for (const rig of potRigs) {
        const p = curPots.find((it) => it.slotIndex === rig.slotIndex);
        const stage: GrowPotStage = p?.stage ?? 'empty';
        const waterPct = p?.waterLevelPct ?? 0;
        const isReady = stage === 'ready';
        const isDry = stage !== 'empty' && !isReady && waterPct <= 15;

        if (rig.currentStage !== stage) {
          while (rig.plantContainer.children.length > 0) {
            const child = rig.plantContainer.children[0];
            rig.plantContainer.remove(child);
            disposeSubtree(child, sharedGeos, sharedMats);
          }
          const built = buildPlantForStage(stage, rig.slotIndex);
          rig.plantContainer.add(built);
          rig.currentStage = stage;
        }

        // Wet vs dry soil appearance
        const wetT = Math.min(1, Math.max(0, waterPct / 100));
        rig.soilMat.color.setRGB(
          THREE.MathUtils.lerp(0.68, 0.34, wetT),
          THREE.MathUtils.lerp(0.54, 0.25, wetT),
          THREE.MathUtils.lerp(0.42, 0.19, wetT),
        );
        rig.soilMat.roughness = THREE.MathUtils.lerp(0.98, 0.72, wetT);

        // Selection ring
        const isSel = rig.slotIndex === curSelected;
        rig.selectionMat.opacity = isSel ? 0.85 : 0.0;
        rig.selectionMat.color.set(isReady ? '#FBBF24' : isDry ? '#F87171' : '#A3E635');

        // Lamp tone responds to plant state (amber bloom when ready)
        if (isReady) {
          rig.lampBarMat.emissive.set('#FCD34D');
          rig.lampBarMat.emissiveIntensity = 1.6 + Math.sin(elapsed * 2.5 + rig.slotIndex) * 0.2;
          rig.lampLight.color.set('#FDE68A');
          rig.lampLight.intensity = 2.35;
          rig.beamMat.uniforms.uColor.value.set('#FCD34D');
          rig.beamMat.uniforms.uIntensity.value = 0.28;
        } else if (stage === 'flowering') {
          rig.lampBarMat.emissive.set('#FBCFE8');
          rig.lampBarMat.emissiveIntensity = 1.4;
          rig.lampLight.color.set('#FCE7F3');
          rig.lampLight.intensity = 2.05;
          rig.beamMat.uniforms.uColor.value.set('#F9A8D4');
          rig.beamMat.uniforms.uIntensity.value = 0.22;
        } else if (stage === 'empty') {
          rig.lampBarMat.emissive.set('#E2E8F0');
          rig.lampBarMat.emissiveIntensity = 0.85;
          rig.lampLight.color.set('#E2E8F0');
          rig.lampLight.intensity = 1.25;
          rig.beamMat.uniforms.uColor.value.set('#CBD5E1');
          rig.beamMat.uniforms.uIntensity.value = 0.14;
        } else {
          rig.lampBarMat.emissive.set('#E0F2FE');
          rig.lampBarMat.emissiveIntensity = 1.35;
          rig.lampLight.color.set('#E0F2FE');
          rig.lampLight.intensity = 1.95;
          rig.beamMat.uniforms.uColor.value.set('#BAE6FD');
          rig.beamMat.uniforms.uIntensity.value = 0.2;
        }

        // Organic gentle fan sway + dry droop
        rig.droopFactor = THREE.MathUtils.lerp(rig.droopFactor, isDry ? 0.12 : 0, dt * 3);
        const swayX = Math.sin(elapsed * 1.45 + rig.swayPhase) * 0.025 + rig.droopFactor;
        const swayZ = Math.cos(elapsed * 1.1 + rig.swayPhase) * 0.028;
        rig.plantContainer.rotation.set(swayX, 0, swayZ);
      }

      // Spin & oscillate fan
      fanBlades.rotation.z -= dt * 16;
      fanPivot.rotation.y = 0.72 + Math.sin(elapsed * 0.65) * 0.34;

      // Ambient dust drift
      const dAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < dustCount; i++) {
        let y = dAttr.getY(i) + Math.sin(elapsed * 0.7 + i) * dt * 0.03;
        if (y > 2.55) y = 0.55;
        dAttr.setY(i, y);
      }
      dAttr.needsUpdate = true;

      // Watering droplet stream
      const wSlot = wateringSlotRef.current;
      if (wSlot !== null) {
        waterSpawnTimer += dt;
        if (waterSpawnTimer >= 0.035) {
          waterSpawnTimer = 0;
          spawnWaterDrops(wSlot);
        }
      }
      for (const d of drops) {
        if (!d.active) continue;
        d.life += dt;
        d.vel.y -= 5.2 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        if (d.life >= d.maxLife || d.mesh.position.y <= 0.66) {
          d.active = false;
          d.mesh.visible = false;
        }
      }

      // Harvest sparkle trigger
      if (harvestTriggerRef.current.key !== lastHarvestKey) {
        lastHarvestKey = harvestTriggerRef.current.key;
        if (harvestTriggerRef.current.slot !== null) {
          spawnHarvestSparks(harvestTriggerRef.current.slot);
        }
      }
      for (const s of sparks) {
        if (!s.active) continue;
        s.life += dt;
        s.vel.y -= 2.4 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.rotation.x += dt * 4;
        s.mesh.rotation.y += dt * 5;
        const t = 1 - s.life / s.maxLife;
        s.mesh.scale.setScalar(Math.max(0.01, t));
        if (s.life >= s.maxLife) {
          s.active = false;
          s.mesh.visible = false;
        }
      }

      // Gently refresh hygrometer readout every second
      gaugeTimer += dt;
      if (gaugeTimer >= 1.2) {
        gaugeTimer = 0;
        drawGauge(24.4 + Math.sin(elapsed * 0.25) * 0.4, 54 + Math.cos(elapsed * 0.2) * 3);
      }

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
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      for (const rig of potRigs) {
        disposeSubtree(rig.plantContainer, sharedGeos, sharedMats);
      }
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          ms.forEach((m) => m.dispose());
        }
      });
      sharedGeos.forEach((g) => g.dispose());
      sharedMats.forEach((m) => m.dispose());
      ownedTextures.forEach((t) => t.dispose());
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="w-full h-full relative rounded-2xl overflow-hidden bg-[#141914] select-none cursor-grab active:cursor-grabbing"
      aria-label="Cuarto de cultivo en 3D interactivo"
    />
  );
};
