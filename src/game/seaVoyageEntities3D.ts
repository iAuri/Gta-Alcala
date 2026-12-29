import * as THREE from 'three';
import { createFoamTexture, createSpraySpriteTexture, sampleSeaWave } from './seaVoyageOcean3D.ts';

function makeSeededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createWetRockTextures(maxAnisotropy: number) {
  const size = 256;
  const aC = document.createElement('canvas');
  aC.width = aC.height = size;
  const aCtx = aC.getContext('2d')!;
  const rC = document.createElement('canvas');
  rC.width = rC.height = size;
  const rCtx = rC.getContext('2d')!;
  const bC = document.createElement('canvas');
  bC.width = bC.height = size;
  const bCtx = bC.getContext('2d')!;
  const rand = makeSeededRand(5512);

  aCtx.fillStyle = '#3c454d';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(210,210,210)';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  const wetGrad = aCtx.createLinearGradient(0, size * 0.45, 0, size);
  wetGrad.addColorStop(0, 'rgba(20, 26, 30, 0)');
  wetGrad.addColorStop(0.55, 'rgba(28, 56, 46, 0.46)');
  wetGrad.addColorStop(1, 'rgba(12, 18, 22, 0.85)');
  aCtx.fillStyle = wetGrad;
  aCtx.fillRect(0, 0, size, size);

  const wetR = rCtx.createLinearGradient(0, size * 0.45, 0, size);
  wetR.addColorStop(0, 'rgba(60,60,60,0)');
  wetR.addColorStop(1, 'rgb(36,36,36)');
  rCtx.fillStyle = wetR;
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 2 + rand() * 9;
    const dark = rand() > 0.45;
    aCtx.fillStyle = dark ? 'rgba(22,26,30,0.28)' : 'rgba(116,126,134,0.22)';
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();

    const bv = dark ? 86 : 176;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.45)`;
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();
  }

  const setup = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAnisotropy;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return {
    map: setup(aC, true),
    roughnessMap: setup(rC, false),
    bumpMap: setup(bC, false),
  };
}

function createSharkSkinTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(9981);

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#2c3d4f');
  g.addColorStop(0.55, '#3f5366');
  g.addColorStop(0.75, '#aebcc8');
  g.addColorStop(1, '#dce5ec');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(15,24,36,0.1)';
    ctx.fillRect(rand() * size, rand() * size, 3, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface SeaAssetLibrary {
  foamTex: THREE.CanvasTexture;
  sprayTex: THREE.CanvasTexture;
  rockMat: THREE.MeshPhysicalMaterial;
  surfCollarMat: THREE.ShaderMaterial;
  sharkMat: THREE.MeshPhysicalMaterial;
  sharkBellyMat: THREE.MeshPhysicalMaterial;
  sharkEyeMat: THREE.MeshStandardMaterial;
  sharkWakeMat: THREE.ShaderMaterial;
  fishMat: THREE.MeshPhysicalMaterial;
  dolphinMat: THREE.MeshPhysicalMaterial;
  ringGoldMat: THREE.MeshPhysicalMaterial;
  ringAuraMat: THREE.MeshBasicMaterial;
  rampWaterMat: THREE.MeshPhysicalMaterial;
  rampFoamMat: THREE.MeshBasicMaterial;
  flagRedMat: THREE.MeshStandardMaterial;
  rockGeoMain: THREE.BufferGeometry;
  rockGeoSub: THREE.BufferGeometry;
  surfCollarGeo: THREE.BufferGeometry;
  ringGeo: THREE.BufferGeometry;
  ringAuraGeo: THREE.BufferGeometry;
  fishGeo: THREE.BufferGeometry;
  fishTailGeo: THREE.BufferGeometry;
  rampGeo: THREE.BufferGeometry;
  rampLipGeo: THREE.BufferGeometry;
  sharkWakeGeo: THREE.BufferGeometry;
  updateFxTime: (elapsed: number) => void;
  dispose: () => void;
}

export function createSeaAssetLibrary(maxAnisotropy: number): SeaAssetLibrary {
  const foamTex = createFoamTexture(maxAnisotropy);
  const sprayTex = createSpraySpriteTexture();
  const rockTex = createWetRockTextures(maxAnisotropy);
  const sharkTex = createSharkSkinTexture(maxAnisotropy);

  const fxTimeUniform = { value: 0 };

  const rockMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: rockTex.map,
    roughnessMap: rockTex.roughnessMap,
    bumpMap: rockTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.78,
    metalness: 0.04,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
  });

  // Clean lacy radial surf foam collar shader (zero black pixels, soft outer & inner feather!)
  const surfCollarMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uTime: fxTimeUniform,
      uFoamTex: { value: foamTex },
    },
    vertexShader: /* glsl */ `
      varying vec2 vLocalXZ;
      void main() {
        vLocalXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uFoamTex;
      varying vec2 vLocalXZ;
      void main() {
        float r = length(vLocalXZ);
        float normR = clamp((r - 1.1) / 1.75, 0.0, 1.0);
        float ang = atan(vLocalXZ.y, vLocalXZ.x);
        float wobble = sin(ang * 5.0 + uTime * 2.2) * 0.08 + cos(ang * 3.0 - uTime * 1.7) * 0.06;
        float dist = normR + wobble;

        // Soft pulsing ring waves radiating gently out from wet basalt rock
        float innerRing = smoothstep(0.0, 0.18, dist) * (1.0 - smoothstep(0.32, 0.65, dist));
        float outerRipple = smoothstep(0.45, 0.68, dist) * (1.0 - smoothstep(0.75, 1.0, dist))
                          * (0.45 + 0.55 * sin(uTime * 3.1 - dist * 9.0));
        float web = texture2D(uFoamTex, vLocalXZ * 0.55 + vec2(uTime * 0.04, -uTime * 0.03)).a;
        float alpha = clamp((innerRing * (0.62 + web * 0.55) + outerRipple * (0.35 + web * 0.5)), 0.0, 0.85);
        alpha *= (1.0 - smoothstep(0.82, 1.0, normR));
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(0.86, 0.96, 1.0), vec3(1.0, 1.0, 1.0), innerRing), alpha);
      }
    `,
  });

  const sharkMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: sharkTex,
    roughness: 0.25,
    metalness: 0.08,
    clearcoat: 0.86,
    clearcoatRoughness: 0.14,
  });

  const sharkBellyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9e2ea,
    roughness: 0.34,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
  });

  const sharkEyeMat = new THREE.MeshStandardMaterial({ color: 0x05080c, roughness: 0.08 });

  // Soft feathery translucent V-wake shader behind the shark's dorsal fin!
  const sharkWakeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uTime: fxTimeUniform,
      uFoamTex: { value: foamTex },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uFoamTex;
      varying vec2 vUv;
      void main() {
        // After rotateX(-PI/2): vUv.y = 0 is +Z (dorsal fin), vUv.y = 1 is -Z (trailing behind tail)
        float along = vUv.y;
        float x = (vUv.x - 0.5) * 2.0; // -1 .. +1
        float spread = mix(0.14, 0.88, along);
        float arm = exp(-pow((abs(x) - spread * 0.72) / (0.14 + along * 0.14), 2.0));
        float spine = exp(-pow(x / (0.16 + along * 0.12), 2.0)) * 0.48 * (1.0 - along * 0.5);
        float web = texture2D(uFoamTex, vec2(vUv.x * 1.4, along * 2.4 - uTime * 0.85)).a;
        float fade = smoothstep(0.0, 0.14, along) * (1.0 - smoothstep(0.55, 1.0, along))
                   * (1.0 - smoothstep(0.75, 1.0, abs(x)));
        float alpha = clamp((arm * 0.82 + spine) * (0.48 + web * 0.72) * fade, 0.0, 0.82);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vec3(0.92, 0.98, 1.0), alpha);
      }
    `,
  });

  const fishMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.28,
    metalness: 0.72,
    roughness: 0.14,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    iridescence: 0.85,
    iridescenceIOR: 1.45,
  });

  const dolphinMat = new THREE.MeshPhysicalMaterial({
    color: 0x647f99,
    roughness: 0.2,
    metalness: 0.1,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
  });

  const ringGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.55,
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.6,
  });

  const ringAuraMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const rampWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5a9,
    emissive: 0x0891b2,
    emissiveIntensity: 0.32,
    transparent: true,
    opacity: 0.8,
    roughness: 0.1,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const rampFoamMat = new THREE.MeshBasicMaterial({
    map: foamTex,
    color: 0xf8fcff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const flagRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.65, side: THREE.DoubleSide });

  const deformRock = (geo: THREE.BufferGeometry, seed: number, amp: number) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const rand = makeSeededRand(seed);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = 1 + (Math.sin(vx * 2.1 + vz * 1.7) * 0.16 + (rand() - 0.5) * amp);
      pos.setXYZ(i, vx * n, vy * (vy > 0 ? n * 1.15 : 0.72), vz * n);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const rockGeoMain = deformRock(new THREE.DodecahedronGeometry(1.45, 2), 112, 0.24);
  const rockGeoSub = deformRock(new THREE.DodecahedronGeometry(0.82, 1), 344, 0.3);
  const surfCollarGeo = new THREE.PlaneGeometry(5.9, 5.9, 1, 1);
  surfCollarGeo.rotateX(-Math.PI / 2);

  const sharkWakeGeo = new THREE.PlaneGeometry(2.8, 4.4, 1, 1);
  sharkWakeGeo.rotateX(-Math.PI / 2);

  const ringGeo = new THREE.TorusGeometry(1.68, 0.15, 12, 32);
  const ringAuraGeo = new THREE.RingGeometry(1.45, 1.98, 32);

  const fishGeo = new THREE.SphereGeometry(0.24, 12, 8);
  fishGeo.scale(0.62, 0.86, 2.35);
  const fishTailGeo = new THREE.ConeGeometry(0.24, 0.42, 4);
  fishTailGeo.rotateX(Math.PI / 2);
  fishTailGeo.scale(0.22, 1.0, 1.0);

  const rampGeo = new THREE.BoxGeometry(3.8, 1.35, 5.2, 6, 4, 12);
  const rPos = rampGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const vz = rPos.getZ(i);
    const vy = rPos.getY(i);
    const t = THREE.MathUtils.clamp((2.6 - vz) / 5.2, 0, 1);
    const arch = Math.pow(t, 1.65) * 1.35;
    if (vy > 0) {
      rPos.setY(i, arch - 0.18);
    } else {
      rPos.setY(i, -0.55);
    }
  }
  rampGeo.computeVertexNormals();
  const rampLipGeo = new THREE.CylinderGeometry(0.28, 0.28, 3.88, 12);
  rampLipGeo.rotateZ(Math.PI / 2);

  return {
    foamTex,
    sprayTex,
    rockMat,
    surfCollarMat,
    sharkMat,
    sharkBellyMat,
    sharkEyeMat,
    sharkWakeMat,
    fishMat,
    dolphinMat,
    ringGoldMat,
    ringAuraMat,
    rampWaterMat,
    rampFoamMat,
    flagRedMat,
    rockGeoMain,
    rockGeoSub,
    surfCollarGeo,
    ringGeo,
    ringAuraGeo,
    fishGeo,
    fishTailGeo,
    rampGeo,
    rampLipGeo,
    sharkWakeGeo,
    updateFxTime: (elapsed: number) => {
      fxTimeUniform.value = elapsed;
    },
    dispose: () => {
      foamTex.dispose();
      sprayTex.dispose();
      rockTex.map.dispose();
      rockTex.roughnessMap.dispose();
      rockTex.bumpMap.dispose();
      sharkTex.dispose();
      rockMat.dispose();
      surfCollarMat.dispose();
      sharkMat.dispose();
      sharkBellyMat.dispose();
      sharkEyeMat.dispose();
      sharkWakeMat.dispose();
      fishMat.dispose();
      dolphinMat.dispose();
      ringGoldMat.dispose();
      ringAuraMat.dispose();
      rampWaterMat.dispose();
      rampFoamMat.dispose();
      flagRedMat.dispose();
      rockGeoMain.dispose();
      rockGeoSub.dispose();
      surfCollarGeo.dispose();
      ringGeo.dispose();
      ringAuraGeo.dispose();
      fishGeo.dispose();
      fishTailGeo.dispose();
      rampGeo.dispose();
      rampLipGeo.dispose();
      sharkWakeGeo.dispose();
    },
  };
}

/** Clustered wet basalt reef rock with pulsing lacy animated surf collar staying perfectly flat on water. */
export function buildPbrReefRock(lib: SeaAssetLibrary, castShadow: boolean): {
  group: THREE.Group;
  collar: THREE.Mesh;
} {
  const group = new THREE.Group();
  const main = new THREE.Mesh(lib.rockGeoMain, lib.rockMat);
  main.scale.set(1.05, 1.0 + Math.random() * 0.45, 0.98);
  main.position.y = 0.48;
  main.rotation.y = Math.random() * Math.PI * 2;
  main.castShadow = castShadow;
  main.receiveShadow = true;
  group.add(main);

  for (let i = 0; i < 2; i++) {
    const sub = new THREE.Mesh(lib.rockGeoSub, lib.rockMat);
    const a = i * Math.PI + Math.random() * 1.4;
    sub.position.set(Math.cos(a) * 1.15, 0.16, Math.sin(a) * 0.9);
    sub.rotation.set(Math.random(), Math.random() * 3, Math.random());
    sub.castShadow = castShadow;
    group.add(sub);
  }

  const collar = new THREE.Mesh(lib.surfCollarGeo, lib.surfCollarMat);
  collar.position.y = 0.14;
  group.add(collar);
  return { group, collar };
}

/** Articulated PBR Great White / Mediterranean Shark slicing waves with sweeping tail & feathery V-wake! */
export function buildPbrShark(lib: SeaAssetLibrary, castShadow: boolean): {
  group: THREE.Group;
  tailPivot: THREE.Group;
  wake: THREE.Mesh;
} {
  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), lib.sharkMat);
  body.scale.set(0.68, 0.56, 2.75);
  body.position.set(0, -0.22, 0);
  body.castShadow = castShadow;
  group.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8), lib.sharkBellyMat);
  belly.scale.set(0.62, 0.4, 2.25);
  belly.position.set(0, -0.36, 0.12);
  group.add(belly);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.15, 12), lib.sharkMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.2, 1.65);
  group.add(snout);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), lib.sharkEyeMat);
    eye.position.set(s * 0.25, -0.14, 1.38);
    group.add(eye);
  }

  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.quadraticCurveTo(0.24, 0.72, -0.28, 1.24);
  finShape.quadraticCurveTo(-0.36, 0.56, -0.78, 0);
  finShape.closePath();
  const dorsal = new THREE.Mesh(
    new THREE.ExtrudeGeometry(finShape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }),
    lib.sharkMat,
  );
  dorsal.rotation.y = Math.PI / 2;
  dorsal.position.set(-0.06, 0.02, 0.18);
  dorsal.castShadow = castShadow;
  group.add(dorsal);

  const pecGeo = new THREE.BoxGeometry(1.15, 0.07, 0.48);
  for (const s of [-1, 1]) {
    const pec = new THREE.Mesh(pecGeo, lib.sharkMat);
    pec.position.set(s * 0.56, -0.34, 0.45);
    pec.rotation.set(0.1, s * -0.45, s * -0.24);
    group.add(pec);
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.16, -1.42);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.1, 0.85, 8), lib.sharkMat);
  stalk.rotation.x = Math.PI / 2;
  stalk.position.z = -0.35;
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.quadraticCurveTo(-0.4, 0.65, -0.68, 1.15);
  tailShape.lineTo(-0.42, 0.08);
  tailShape.lineTo(-0.62, -0.72);
  tailShape.quadraticCurveTo(-0.26, -0.3, 0, 0);
  const caudal = new THREE.Mesh(
    new THREE.ExtrudeGeometry(tailShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }),
    lib.sharkMat,
  );
  caudal.rotation.y = Math.PI / 2;
  caudal.position.set(-0.04, 0.06, -0.72);
  tailPivot.add(stalk, caudal);
  group.add(tailPivot);

  const wake = new THREE.Mesh(lib.sharkWakeGeo, lib.sharkWakeMat);
  wake.position.set(0, 0.11, -1.95);
  group.add(wake);

  return { group, tailPivot, wake };
}

/** Iridescent leaping fish school (with animated flapping tails!). */
export function buildPbrFishSchool(lib: SeaAssetLibrary): {
  group: THREE.Group;
  tails: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const tails: THREE.Mesh[] = [];
  const offsets: Array<[number, number, number]> = [
    [0, 0.15, 0],
    [-0.68, -0.05, 0.45],
    [0.68, -0.02, 0.42],
    [-0.32, -0.18, 0.92],
    [0.34, -0.12, 0.9],
  ];
  for (const [ox, oy, oz] of offsets) {
    const fg = new THREE.Group();
    const body = new THREE.Mesh(lib.fishGeo, lib.fishMat);
    const tail = new THREE.Mesh(lib.fishTailGeo, lib.fishMat);
    tail.position.z = -0.58;
    fg.add(body, tail);
    fg.position.set(ox, oy, oz);
    fg.rotation.y = Math.PI;
    group.add(fg);
    tails.push(tail);
  }
  return { group, tails };
}

/** Sculpted translucent turquoise curling wave ramp with soft white churning crest foam lip. */
export function buildPbrWaveRamp(lib: SeaAssetLibrary): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(lib.rampGeo, lib.rampWaterMat);
  body.position.y = 0.08;
  const lip = new THREE.Mesh(lib.rampLipGeo, lib.rampFoamMat);
  lip.position.set(0, 1.18, -2.55);
  group.add(body, lip);
  return group;
}

/** Brushed gold nautical regatta ring with glowing inner aura and fluttering corner buoys. */
export function buildPbrRegattaRing(lib: SeaAssetLibrary): {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const ringMesh = new THREE.Mesh(lib.ringGeo, lib.ringGoldMat);
  const aura = new THREE.Mesh(lib.ringAuraGeo, lib.ringAuraMat);
  group.add(ringMesh, aura);

  for (const s of [-1, 1]) {
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), lib.flagRedMat);
    flag.position.set(s * 1.98, 0.45, 0);
    group.add(flag);
  }
  return { group, ringMesh };
}

interface SeaParticle {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

/** High-FPS pooled sea spray, crown landing splashes, golden ring bursts & collision foam! */
export function createSeaParticles3D(scene: THREE.Scene, sprayTex: THREE.Texture) {
  const particles: SeaParticle[] = [];

  const emit = (
    pos: THREE.Vector3,
    count: number,
    colorHex: number,
    spread: number,
    upSpeed: number,
    size: number,
    lifeSec: number,
  ) => {
    for (let i = 0; i < count; i++) {
      if (particles.length >= 160) break;
      const mat = new THREE.SpriteMaterial({
        map: sprayTex,
        color: colorHex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos);
      sp.position.x += (Math.random() - 0.5) * 0.6;
      sp.position.z += (Math.random() - 0.5) * 0.6;
      const sc = size * (0.7 + Math.random() * 0.65);
      sp.scale.setScalar(sc);
      scene.add(sp);
      const a = Math.random() * Math.PI * 2;
      const spd = spread * (0.4 + Math.random() * 0.85);
      particles.push({
        sprite: sp,
        vel: new THREE.Vector3(Math.cos(a) * spd, upSpeed * (0.65 + Math.random() * 0.6), Math.sin(a) * spd + 3.5),
        life: 0,
        maxLife: lifeSec * (0.75 + Math.random() * 0.45),
        baseScale: sc,
      });
    }
  };

  const update = (dt: number) => {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      const t = p.life / p.maxLife;
      p.vel.y -= 13.5 * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.setScalar(p.baseScale * (1 + t * 1.15));
      (p.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, (1 - t) * 0.85);
      if (p.life >= p.maxLife) {
        scene.remove(p.sprite);
        (p.sprite.material as THREE.SpriteMaterial).dispose();
        particles.splice(i, 1);
      }
    }
  };

  const dispose = () => {
    particles.forEach((p) => {
      scene.remove(p.sprite);
      (p.sprite.material as THREE.SpriteMaterial).dispose();
    });
    particles.length = 0;
  };

  return { emit, update, dispose };
}

/**
 * Brand-new fluid, carving-curved, wave-hugging GLSL Kelvin V-wake ribbon!
 * - Tracks the real lateral carving trail (`trailX[]`) as the board/vessel turns left & right
 * - Evaluates `sampleSeaWave(x, z - travelZ, elapsed)` at every vertex so it NEVER clips or floats
 * - Custom GLSL fragment shader draws twin feathery Kelvin V-wake arms + churning fin/prop boil
 *   with alpha-transparent lacy foam and smooth Gaussian fades on all four edges (zero hard edges!)
 */
export function createHullWakeTrail(foamTex: THREE.CanvasTexture, halfWidthBase: number) {
  const segsZ = 24;
  const cols = 3; // left, center crest, right
  const vertCount = (segsZ + 1) * cols;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let iz = 0; iz <= segsZ; iz++) {
    const v = iz / segsZ; // 0 right behind hull -> 1 far trailing end
    for (let ix = 0; ix < cols; ix++) {
      const idx = iz * cols + ix;
      uvs[idx * 2] = ix / (cols - 1); // 0 .. 1 across
      uvs[idx * 2 + 1] = v;
    }
    if (iz < segsZ) {
      for (let ix = 0; ix < cols - 1; ix++) {
        const a = iz * cols + ix;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const uniforms = {
    uTime: { value: 0 },
    uFoamTex: { value: foamTex },
    uOpacity: { value: 0.9 },
    uBoost: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uFoamTex;
      uniform float uOpacity;
      uniform float uBoost;
      varying vec2 vUv;

      void main() {
        float t = vUv.y; // 0 stern -> 1 far back
        float x = (vUv.x - 0.5) * 2.0; // -1 .. +1 across width

        // Twin feathery Kelvin V-wake arms diverging outward cleanly
        float armPos = mix(0.24, 0.72, pow(t, 0.78));
        float armWidth = mix(0.16, 0.24, t);
        float kelvinArms = exp(-pow((abs(x) - armPos) / armWidth, 2.0));

        // Turbulent bubbling center boil directly behind the surfboard fin / boat prop
        float boilWidth = mix(0.24, 0.42, t);
        float centerBoil = exp(-pow(x / boilWidth, 2.0)) * (0.92 - t * 0.62);

        // Dual-scrolling lacy seafoam textures so the wake flows backward fluidly!
        float f1 = texture2D(uFoamTex, vec2(vUv.x * 1.6, t * 2.6 - uTime * 2.15)).a;
        float f2 = texture2D(uFoamTex, vec2(vUv.x * 2.5 + 0.35, t * 3.8 - uTime * 2.95)).a;
        float lace = clamp(f1 * 0.65 + f2 * 0.55, 0.0, 1.0);

        // Soft feathered fades at ALL 4 borders -> 100% zero hard lines or rectangles!
        float bowFade = smoothstep(0.0, 0.09, t);
        float tailFade = 1.0 - smoothstep(0.32, 1.0, t);
        float sideFade = 1.0 - smoothstep(0.72, 1.0, abs(x));

        float shape = max(kelvinArms * (0.72 + uBoost * 0.28), centerBoil * 0.85);
        float density = shape * mix(0.35, 1.25, lace) * bowFade * tailFade * sideFade;

        // Fresh aerated turquoise-to-white foam transition behind the stern
        vec3 foamCol = mix(vec3(0.72, 0.94, 0.99), vec3(1.0, 1.0, 1.0), clamp(centerBoil * 0.9 + kelvinArms * 0.7, 0.0, 1.0));
        float alpha = clamp(density * uOpacity, 0.0, 0.88);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(foamCol, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  // Smooth lateral trail ring buffer following the player's carving path!
  const trailX = new Float32Array(segsZ + 1);
  let targetOpacity = 0.88;

  const update = (
    dt: number,
    elapsed: number,
    playerX: number,
    travelZ: number,
    boostFactor: number,
    airborne: boolean,
  ) => {
    // Shift history backward smoothly scaled by dt so carving S-curves flow organically
    const followRate = Math.min(1, dt * 22);
    trailX[0] = playerX;
    for (let iz = 1; iz <= segsZ; iz++) {
      trailX[iz] = THREE.MathUtils.lerp(trailX[iz], trailX[iz - 1], followRate);
    }

    const wakeLen = 11.5 + boostFactor * 4.5;
    for (let iz = 0; iz <= segsZ; iz++) {
      const t = iz / segsZ;
      const zLocal = 0.45 + t * wakeLen; // starts right behind the stern (z=0.45)
      const cx = trailX[iz];
      const hw = halfWidthBase + t * (2.6 + boostFactor * 1.15);

      for (let ix = 0; ix < cols; ix++) {
        const s = ix - 1; // -1, 0, +1
        const vx = cx + s * hw;
        // Exact ocean wave height at EVERY SINGLE vertex so wake hugs waves seamlessly!
        const wy = sampleSeaWave(vx, zLocal - travelZ, elapsed) + 0.075;
        const idx = (iz * cols + ix) * 3;
        positions[idx] = vx;
        positions[idx + 1] = wy;
        positions[idx + 2] = zLocal;
      }
    }
    posAttr.needsUpdate = true;

    const wantAlpha = airborne ? 0.0 : 0.86 + boostFactor * 0.14;
    targetOpacity = THREE.MathUtils.lerp(targetOpacity, wantAlpha, Math.min(1, dt * (airborne ? 9 : 7)));
    uniforms.uTime.value = elapsed;
    uniforms.uBoost.value = boostFactor;
    uniforms.uOpacity.value = targetOpacity;
    mesh.visible = targetOpacity > 0.02;
  };

  return {
    mesh,
    update,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
