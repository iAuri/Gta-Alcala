import * as THREE from 'three';
import {
  createGodRayMaterial,
  createHuntingMaterials,
  createHuntingSkyDome,
  type HuntingMaterialLibrary,
} from './huntingPBR3D.ts';

/** Daytime sun direction sweeping golden reflections across the mountain pine lake. */
export const LAKE_SUN_DIR = new THREE.Vector3(0.46, 0.34, -0.82).normalize();
export const LAKE_RADIUS = 56;
export const MAX_LAKE_RIPPLES = 8;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shared continuous 360° terrain heightfield of the pine-rimmed Sierra lake cove. */
export function getLakeGroundHeight(x: number, z: number): number {
  const ang = Math.atan2(z, x);
  const shoreR =
    LAKE_RADIUS +
    Math.sin(ang * 3.0 + 0.6) * 5.2 +
    Math.cos(ang * 5.0 - 0.9) * 2.8 +
    Math.sin(ang * 8.0 + 1.4) * 1.1;
  const dist = Math.hypot(x, z);
  const d = dist - shoreR; // < 0 submerged lakebed, 0 shoreline, > 0 rising forest hills

  if (d < 0) {
    return Math.max(-6.5, d * 0.22 - 0.35 + Math.sin(x * 0.14 + z * 0.11) * 0.25);
  }
  const gentleBank = Math.min(2.6, d * 0.22);
  const rolling =
    Math.sin(x * 0.04 + 0.4) * Math.cos(z * 0.036 - 0.2) * 2.4 +
    Math.cos(x * 0.019 + z * 0.021) * 3.8;
  const ridge = Math.max(0, (d - 12) * 0.21) + Math.max(0, Math.sin(ang * 4.0 + 1.1) * Math.max(0, (d - 24) * 0.14));
  return gentleBank + Math.max(0, rolling * Math.min(1, d / 24)) + ridge;
}

/** Shared shore radius helper matching the water shader depth gradient. */
export function getLakeShoreRadius(x: number, z: number): number {
  const ang = Math.atan2(z, x);
  return (
    LAKE_RADIUS +
    Math.sin(ang * 3.0 + 0.6) * 5.2 +
    Math.cos(ang * 5.0 - 0.9) * 2.8 +
    Math.sin(ang * 8.0 + 1.4) * 1.1
  );
}

/** Exact CPU wave height sampler matching the GLSL lake surface so boat, bobber & splashes sit flush. */
export function sampleLakeWave(x: number, z: number, t: number, bossAmt = 0): number {
  const amp = 1.0 + bossAmt * 2.2;
  return (
    (Math.sin(x * 0.22 + z * 0.17 - t * 1.45) * 0.065 +
      Math.cos(x * -0.19 + z * 0.28 - t * 1.85) * 0.045 +
      Math.sin(x * 0.48 - z * 0.41 + t * 2.35) * 0.022) *
    amp
  );
}

/** Build a sculpted Mediterranean Stone Pine trunk (shared aesthetic with Caza del Pinar). */
function buildPineTrunkGeo(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.5, 0),
    new THREE.Vector3(0.22, 3.0, -0.12),
    new THREE.Vector3(0.35, 6.4, 0.1),
    new THREE.Vector3(0.16, 10.2, -0.06),
  ]);
  const geo = new THREE.TubeGeometry(curve, 9, 0.36, 7, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = Math.max(0, Math.min(1, v.y / 10.2));
    const cPt = curve.getPoint(t);
    const flare = t < 0.18 ? 1.0 + Math.pow(1 - t / 0.18, 2) * 0.72 : 1.0;
    const taper = (1.16 - t * 0.56) * flare;
    pos.setXYZ(i, cPt.x + (v.x - cPt.x) * taper, v.y, cPt.z + (v.z - cPt.z) * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildUmbrellaCrownGeo(radius: number, heightScale: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    const bump =
      1.0 +
      Math.sin(n.x * 4.2 + n.y * 3.1 + seed) * 0.16 +
      Math.cos(n.z * 5.0 - n.x * 2.8 + seed * 1.3) * 0.12;
    v.multiplyScalar(bump);
    v.y *= heightScale;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createWoodPlankTextures(maxAnisotropy: number, baseHex: string, darkHex: string) {
  const size = 512;
  const rand = mulberry32(3194);
  const aC = document.createElement('canvas');
  aC.width = aC.height = size;
  const aCtx = aC.getContext('2d')!;
  const bC = document.createElement('canvas');
  bC.width = bC.height = size;
  const bCtx = bC.getContext('2d')!;
  const rC = document.createElement('canvas');
  rC.width = rC.height = size;
  const rCtx = rC.getContext('2d')!;

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(165,165,165)';
  rCtx.fillRect(0, 0, size, size);

  // Subtle plank seams & baked crevice AO
  const plankCount = 6;
  const ph = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const py = p * ph;
    aCtx.fillStyle = `rgba(${p % 2 === 0 ? '255,235,200,0.06' : '25,15,5,0.08'})`;
    aCtx.fillRect(0, py, size, ph);

    // Rich wood grain fibers
    for (let g = 0; g < 65; g++) {
      const gy = py + rand() * ph;
      aCtx.strokeStyle = rand() > 0.45 ? 'rgba(65,38,18,0.16)' : 'rgba(218,176,128,0.12)';
      aCtx.lineWidth = 1 + rand() * 1.8;
      aCtx.beginPath();
      aCtx.moveTo(0, gy);
      aCtx.bezierCurveTo(
        size * 0.33,
        gy + (rand() - 0.5) * 6,
        size * 0.66,
        gy + (rand() - 0.5) * 6,
        size,
        gy + (rand() - 0.5) * 4,
      );
      aCtx.stroke();
    }

    // Dark plank seam crease + AO shadow band
    const seamG = aCtx.createLinearGradient(0, py, 0, py + 12);
    seamG.addColorStop(0, darkHex);
    seamG.addColorStop(0.35, 'rgba(30,18,10,0.4)');
    seamG.addColorStop(1, 'rgba(30,18,10,0)');
    aCtx.fillStyle = seamG;
    aCtx.fillRect(0, py, size, 12);

    bCtx.fillStyle = 'rgb(40,40,40)';
    bCtx.fillRect(0, py, size, 4);
    rCtx.fillStyle = 'rgb(235,235,235)';
    rCtx.fillRect(0, py, size, 6);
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
    bumpMap: setup(bC, false),
    roughnessMap: setup(rC, false),
  };
}

function createLakeSplashSpriteTex(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, 'rgba(255,255,255,0.96)');
  g.addColorStop(0.38, 'rgba(225,248,255,0.72)');
  g.addColorStop(0.72, 'rgba(180,232,248,0.24)');
  g.addColorStop(1, 'rgba(180,232,248,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface FishingLakeEnvironment {
  group: THREE.Group;
  boatGroup: THREE.Group;
  huntingMats: HuntingMaterialLibrary;
  splashTex: THREE.CanvasTexture;
  addRipple: (x: number, z: number, amp?: number) => void;
  setBossAtmosphere: (amount: number) => void;
  update: (elapsed: number, cameraPos: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * Full 360° Ray-Traced-Look Daytime Pine-Forest Lake Environment:
 * - Sky dome (reused from Caza del Pinar) + layered distant pine hills + rocky cove
 * - Real-time GLSL lake water with Fresnel 360° sky & pine-ring reflections, underwater sunlit caustics,
 *   ACES HDR sun glitter sparkles, and 8 live interactive expanding splash ripples!
 * - Dense instanced Mediterranean Stone Pines, lakeside boulders, reeds, lily pads, weathered pier
 * - Volumetric crepuscular god-ray shafts + drifting sunlit mist/pollen motes + soaring forest birds
 * - Detailed PBR oak wooden rowboat with damp floorboards, crevice AO, brass oarlocks, stowed oars, tackle box & net
 */
export function createFishingLakeEnvironment(
  isSoftwareGl: boolean,
  maxAnisotropy: number,
): FishingLakeEnvironment {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => { geos.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T) => { mats.push(m); return m; };

  const huntingMats = createHuntingMaterials(maxAnisotropy);
  const splashTex = createLakeSplashSpriteTex();
  texs.push(splashTex);

  // 1. Daytime Andalusian Sky Dome (reused from Caza del Pinar!)
  const sky = createHuntingSkyDome();
  group.add(sky.mesh);

  // 2. 360° Rolling Forest & Rocky Sierra Terrain framing the lake in EVERY direction
  const terrainSize = 310;
  const terrainSegs = isSoftwareGl ? 58 : 96;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const tColors = new Float32Array(tPos.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const y = getLakeGroundHeight(x, z);
    tPos.setY(i, y);

    const dist = Math.hypot(x, z);
    const shoreR = getLakeShoreRadius(x, z);
    const d = dist - shoreR;

    // Baked vertex Ambient Occlusion + wet shoreline dark rock/pebble band + pine forest moss!
    if (d < -1.0) {
      cTmp.setRGB(0.24, 0.31, 0.25); // sunlit olive/pebble lakebed
    } else if (d < 2.2) {
      const wet = 1 - Math.max(0, (d + 1.0) / 3.2);
      cTmp.setRGB(0.46 - wet * 0.2, 0.42 - wet * 0.16, 0.32 - wet * 0.12); // wet shoreline bank AO!
    } else if (d < 16) {
      cTmp.setRGB(0.62, 0.68, 0.46); // mossy pine needle clearing
    } else {
      cTmp.setRGB(0.46, 0.56, 0.36); // deeper shaded forest floor
    }
    tColors[i * 3] = cTmp.r;
    tColors[i * 3 + 1] = cTmp.g;
    tColors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(huntingMats.groundMat.clone());
  terrainMat.vertexColors = true;
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 3. Real-Time GLSL Lake Water with 360° Fresnel Reflections (Sky + Sun + Pine Forest Ring), Caustics & 8 Live Ripples!
  const rippleData = Array.from({ length: MAX_LAKE_RIPPLES }, () => new THREE.Vector4(999, 999, -99, 0));
  let rippleCursor = 0;
  let lastElapsed = 0;

  const waterGeo = trackGeo(new THREE.CircleGeometry(LAKE_RADIUS + 14, isSoftwareGl ? 48 : 80));
  waterGeo.rotateX(-Math.PI / 2);
  const waterUniforms = {
    uTime: { value: 0 },
    uCamPos: { value: new THREE.Vector3(0, 1.8, 0) },
    uSunDir: { value: LAKE_SUN_DIR.clone() },
    uBossAmt: { value: 0 },
    uRipples: { value: rippleData },
    uFogColor: { value: new THREE.Color(0xcde2ec) },
  };

  const waterMat = trackMat(new THREE.ShaderMaterial({
    transparent: true,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uBossAmt;
      varying vec3 vWorldPos;
      varying float vWaveH;
      varying float vDistCenter;
      void main() {
        vec3 p = position;
        float amp = 1.0 + uBossAmt * 2.2;
        float h = (
          sin(p.x * 0.22 + p.z * 0.17 - uTime * 1.45) * 0.065 +
          cos(p.x * -0.19 + p.z * 0.28 - uTime * 1.85) * 0.045 +
          sin(p.x * 0.48 - p.z * 0.41 + uTime * 2.35) * 0.022
        ) * amp;
        p.y += h;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vWaveH = h;
        vDistCenter = length(wp.xz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCamPos;
      uniform vec3 uSunDir;
      uniform float uBossAmt;
      uniform vec4 uRipples[${MAX_LAKE_RIPPLES}];
      uniform vec3 uFogColor;

      varying vec3 vWorldPos;
      varying float vWaveH;
      varying float vDistCenter;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float lakeMicro(vec2 p) {
        float n = vnoise(p * 0.85 + vec2(uTime * 0.22, -uTime * 0.18)) * 0.52;
        n += vnoise(p * 2.1 + vec2(-uTime * 0.28, uTime * 0.24)) * 0.30;
        n += vnoise(p * 4.5 + vec2(uTime * 0.35, uTime * 0.26)) * 0.18;
        return n;
      }

      void main() {
        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 L = normalize(uSunDir);
        float camDist = length(uCamPos - vWorldPos);

        // Micro capillary wind ripple normal + interactive circular ripple ring normals!
        float eps = 0.14;
        float mc = lakeMicro(vWorldPos.xz);
        float mx = lakeMicro(vWorldPos.xz + vec2(eps, 0.0));
        float mz = lakeMicro(vWorldPos.xz + vec2(0.0, eps));
        float rippleFade = exp(-camDist * 0.012);
        vec2 nOff = vec2((mc - mx) * 1.45, (mc - mz) * 1.45) * rippleFade;

        float ringFoam = 0.0;
        for (int i = 0; i < ${MAX_LAKE_RIPPLES}; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 4.2 && rp.w > 0.01) {
            vec2 dv = vWorldPos.xz - rp.xy;
            float r = length(dv) + 0.001;
            float front = age * 2.8;
            float diff = r - front;
            float env = exp(-diff * diff * 2.2) * exp(-age * 0.88) * rp.w;
            float osc = sin(diff * 8.5);
            nOff += (dv / r) * (osc * env * 0.85);
            ringFoam += env * smoothstep(-0.2, 0.9, osc) * 0.65;
          }
        }

        vec3 N = normalize(vec3(nOff.x, 1.0, nOff.y));

        // 1. Schlick Fresnel blending emerald-turquoise lake body & 360° real reflected sky + forest silhouette!
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);

        vec3 R = reflect(-V, N);
        float rH = clamp(R.y, 0.0, 1.0);
        vec3 skyZen = mix(vec3(0.11, 0.38, 0.72), vec3(0.08, 0.04, 0.07), uBossAmt);
        vec3 skyMid = mix(vec3(0.42, 0.70, 0.90), vec3(0.28, 0.07, 0.09), uBossAmt);
        vec3 skyHor = mix(vec3(0.84, 0.91, 0.96), vec3(0.36, 0.10, 0.12), uBossAmt);
        vec3 reflCol = mix(skyHor, skyMid, pow(rH, 0.48));
        reflCol = mix(reflCol, skyZen, smoothstep(0.2, 0.82, rH));

        // Reflected pine forest treeline band right around the horizon in 360°!
        float rAng = atan(R.z, R.x);
        float pineSil = 0.10 + sin(rAng * 17.0) * 0.032 + cos(rAng * 31.0) * 0.022 + sin(rAng * 7.0) * 0.04;
        float pineMask = 1.0 - smoothstep(pineSil - 0.035, pineSil + 0.035, rH);
        vec3 pineRefl = mix(vec3(0.08, 0.21, 0.11), vec3(0.16, 0.29, 0.14), vnoise(vec2(rAng * 12.0, rH * 14.0)));
        pineRefl = mix(pineRefl, vec3(0.06, 0.03, 0.04), uBossAmt);
        reflCol = mix(reflCol, pineRefl, pineMask * 0.72);

        // Soft solar halo inside the water reflection
        float rSun = max(dot(R, L), 0.0);
        reflCol += mix(vec3(1.0, 0.90, 0.66), vec3(0.95, 0.25, 0.15), uBossAmt)
                 * (pow(rSun, 12.0) * 0.42 + pow(rSun, 85.0) * 1.15);

        // 2. Depth gradient matching curved lake cove + sunlit shallow caustics!
        float ang = atan(vWorldPos.z, vWorldPos.x);
        float shoreR = ${LAKE_RADIUS.toFixed(1)}
                     + sin(ang * 3.0 + 0.6) * 5.2
                     + cos(ang * 5.0 - 0.9) * 2.8
                     + sin(ang * 8.0 + 1.4) * 1.1;
        float shoreDist = shoreR - vDistCenter;
        float shallow = smoothstep(14.0, 0.5, shoreDist);

        // Subtle animated underwater caustic web visible in shallow sunlit water
        float c1 = vnoise(vWorldPos.xz * 1.1 + vec2(uTime * 0.35, uTime * 0.28));
        float c2 = vnoise(vWorldPos.xz * 1.75 - vec2(uTime * 0.24, -uTime * 0.31));
        float caustic = pow(clamp(c1 * c2 * 2.4, 0.0, 1.0), 2.2) * (0.25 + shallow * 0.75);

        vec3 deepWater = mix(vec3(0.03, 0.18, 0.24), vec3(0.06, 0.03, 0.06), uBossAmt);
        vec3 midWater = mix(vec3(0.06, 0.36, 0.36), vec3(0.18, 0.04, 0.06), uBossAmt);
        vec3 shallowWater = mix(vec3(0.18, 0.52, 0.44), vec3(0.24, 0.08, 0.08), uBossAmt);
        vec3 body = mix(deepWater, midWater, clamp(vWaveH * 2.0 + 0.48, 0.0, 1.0));
        body = mix(body, shallowWater, shallow * 0.72);
        body += vec3(0.45, 0.85, 0.72) * caustic * 0.26 * (1.0 - uBossAmt);

        vec3 col = mix(body, reflCol, clamp(fresnel * 0.88 + 0.08, 0.08, 0.92));

        // 3. HDR crisp sun specular sparkles across ripples
        vec3 H = normalize(V + L);
        float ndoth = max(dot(N, H), 0.0);
        float specTight = pow(ndoth, mix(420.0, 90.0, clamp(camDist / 120.0, 0.0, 1.0))) * 2.6;
        float specWide = pow(ndoth, 42.0) * 0.32;
        col += mix(vec3(1.0, 0.95, 0.78), vec3(1.0, 0.35, 0.22), uBossAmt) * (specTight + specWide);

        // 4. Interactive splash ripple foam highlights + shoreline gentle lap foam
        float shoreLap = smoothstep(2.2, 0.1, shoreDist) * (0.35 + 0.45 * sin(shoreDist * 2.4 - uTime * 2.1));
        float totalFoam = clamp(ringFoam + shoreLap * 0.65, 0.0, 0.92);
        col = mix(col, vec3(0.95, 0.98, 1.0), totalFoam * (1.0 - uBossAmt * 0.4));

        // 5. Seamless atmospheric horizon fog
        float fogAmt = 1.0 - exp(-pow(camDist * 0.0085, 1.55));
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 1.0));

        // Soft shoreline transparency fade into sunlit pebble bank
        float alpha = clamp(smoothstep(-0.8, 2.8, shoreDist) * 0.88 + 0.12, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  }));
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0.0;
  waterMesh.renderOrder = 1;
  group.add(waterMesh);

  // 4. Dense Instanced Pine Forest (matching Caza del Pinar!), Shore Boulders, Reeds & Lily Pads around 360°!
  const rand = mulberry32(2026);
  const pineTrunkGeo = trackGeo(buildPineTrunkGeo());
  const pineCrownGeo = trackGeo(buildUmbrellaCrownGeo(3.6, 0.44, 1.2));
  const pineCrownGeo2 = trackGeo(buildUmbrellaCrownGeo(2.8, 0.48, 3.8));
  const treeCount = isSoftwareGl ? 130 : 210;

  const trunkInst = new THREE.InstancedMesh(pineTrunkGeo, huntingMats.pineBarkMat, treeCount);
  const crownInst = new THREE.InstancedMesh(pineCrownGeo, huntingMats.foliageMat, treeCount);
  const crownInst2 = new THREE.InstancedMesh(pineCrownGeo2, huntingMats.foliageMat, treeCount);
  trunkInst.castShadow = !isSoftwareGl;
  crownInst.castShadow = !isSoftwareGl;
  crownInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < treeCount * 2 && placed < treeCount; i++) {
    const ang = (i / (treeCount * 1.15)) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    const shoreR =
      LAKE_RADIUS +
      Math.sin(ang * 3.0 + 0.6) * 5.2 +
      Math.cos(ang * 5.0 - 0.9) * 2.8 +
      Math.sin(ang * 8.0 + 1.4) * 1.1;
    const r = shoreR + 4.5 + Math.pow(rand(), 0.72) * 68;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const y = getLakeGroundHeight(x, z);
    const sc = 0.85 + rand() * 0.68;

    dummy.position.set(x, y - 0.25, z);
    dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.28), sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x + 0.16 * sc, y + 10.0 * sc, z - 0.06 * sc);
    dummy.scale.set(sc * (0.95 + rand() * 0.25), sc, sc * (0.95 + rand() * 0.25));
    dummy.updateMatrix();
    crownInst.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x + (rand() - 0.5) * 2.4 * sc, y + 8.6 * sc, z + (rand() - 0.5) * 2.4 * sc);
    dummy.scale.setScalar(sc * (0.75 + rand() * 0.35));
    dummy.updateMatrix();
    crownInst2.setMatrixAt(placed, dummy.matrix);

    const gShade = 0.78 + rand() * 0.42;
    tint.setRGB(gShade * 0.88, gShade, gShade * 0.78);
    crownInst.setColorAt(placed, tint);
    tint.multiplyScalar(0.92);
    crownInst2.setColorAt(placed, tint);
    placed++;
  }
  trunkInst.count = placed;
  crownInst.count = placed;
  crownInst2.count = placed;
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  crownInst2.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  if (crownInst2.instanceColor) crownInst2.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  crownInst2.computeBoundingSphere();
  group.add(trunkInst, crownInst, crownInst2);

  // Mossy lakeside boulders lining coves (grounded with dark wet base!)
  const rockGeo = trackGeo(new THREE.IcosahedronGeometry(1.15, 2));
  const rp = rockGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rp.count; i++) {
    const vx = rp.getX(i), vy = rp.getY(i), vz = rp.getZ(i);
    const n = 0.86 + Math.sin(vx * 2.6 + vz * 1.9) * 0.16 + Math.cos(vy * 3.1) * 0.08;
    rp.setXYZ(i, vx * n * 1.25, vy * n * 0.65, vz * n);
  }
  rockGeo.computeVertexNormals();
  const rockInst = new THREE.InstancedMesh(rockGeo, huntingMats.rockMat, 56);
  for (let i = 0; i < 56; i++) {
    const ang = (i / 56) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const sr = getLakeShoreRadius(Math.cos(ang) * 50, Math.sin(ang) * 50);
    const r = sr + (rand() - 0.45) * 5.2;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    dummy.position.set(x, Math.max(-0.2, getLakeGroundHeight(x, z)) - 0.15, z);
    dummy.rotation.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
    const sc = 0.75 + rand() * 1.65;
    dummy.scale.set(sc * 1.2, sc * 0.85, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // Lakeside cattail reeds & floating water lily pads near the boat's outer ring & shore coves
  const reedGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.045, 2.2, 5));
  const reedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4f7836, roughness: 0.78 }));
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, 160);
  for (let i = 0; i < 160; i++) {
    const ang = rand() * Math.PI * 2;
    const sr = getLakeShoreRadius(Math.cos(ang) * 50, Math.sin(ang) * 50);
    const r = sr - 2.6 + rand() * 3.8;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    dummy.position.set(x, 0.55 + (rand() - 0.5) * 0.2, z);
    dummy.rotation.set((rand() - 0.5) * 0.22, rand() * 6.28, (rand() - 0.5) * 0.22);
    dummy.scale.set(1, 0.75 + rand() * 0.65, 1);
    dummy.updateMatrix();
    reedInst.setMatrixAt(i, dummy.matrix);
  }
  reedInst.instanceMatrix.needsUpdate = true;
  reedInst.computeBoundingSphere();
  group.add(reedInst);

  const lilyGeo = trackGeo(new THREE.CircleGeometry(0.62, 12, 0.2, Math.PI * 1.85));
  lilyGeo.rotateX(-Math.PI / 2);
  const lilyMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0x2d7a3e, roughness: 0.48, clearcoat: 0.42, side: THREE.DoubleSide }));
  const lilyInst = new THREE.InstancedMesh(lilyGeo, lilyMat, 48);
  const lotusGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.22, 6));
  lotusGeo.rotateX(Math.PI);
  const lotusMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0xf9a8d4, roughness: 0.55, sheen: 0.4 }));
  const lotusInst = new THREE.InstancedMesh(lotusGeo, lotusMat, 14);
  for (let i = 0; i < 48; i++) {
    const ang = rand() * Math.PI * 2;
    const r = 14 + rand() * 26;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    dummy.position.set(x, 0.08, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.65 + rand() * 0.75);
    dummy.updateMatrix();
    lilyInst.setMatrixAt(i, dummy.matrix);
    if (i < 14) {
      dummy.position.set(x, 0.19, z);
      dummy.rotation.set(0, rand() * 6.28, 0);
      dummy.scale.setScalar(0.85 + rand() * 0.35);
      dummy.updateMatrix();
      lotusInst.setMatrixAt(i, dummy.matrix);
    }
  }
  lilyInst.instanceMatrix.needsUpdate = true;
  lotusInst.instanceMatrix.needsUpdate = true;
  lilyInst.computeBoundingSphere();
  lotusInst.computeBoundingSphere();
  group.add(lilyInst, lotusInst);

  // Weathered wooden fishing pier jutting from the far shoreline (La Coracha callback!)
  const pierWoodTex = createWoodPlankTextures(maxAnisotropy, '#6d5037', '#26180d');
  texs.push(pierWoodTex.map, pierWoodTex.bumpMap, pierWoodTex.roughnessMap);
  const pierMat = trackMat(new THREE.MeshStandardMaterial({
    map: pierWoodTex.map,
    bumpMap: pierWoodTex.bumpMap,
    roughnessMap: pierWoodTex.roughnessMap,
    bumpScale: 0.08,
    roughness: 0.88,
  }));
  const pierGroup = new THREE.Group();
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.25, 16)), pierMat);
  deck.position.set(0, 1.15, 0);
  pierGroup.add(deck);
  for (let p = -6; p <= 6; p += 4) {
    for (const s of [-1.8, 1.8]) {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 3.8, 8)), pierMat);
      post.position.set(s, 0.1, p);
      pierGroup.add(post);
    }
  }
  pierGroup.position.set(-16, 0, -LAKE_RADIUS + 4);
  pierGroup.rotation.y = 0.24;
  group.add(pierGroup);

  // 5. Volumetric Crepuscular God-Ray Sunbeams cutting through the pine canopy over the lake!
  const godRayMat = trackMat(createGodRayMaterial());
  godRayMat.uniforms.uIntensity.value = 0.12;
  const rayGeo = trackGeo(new THREE.ConeGeometry(8.5, 48, 14, 1, true));
  const rayCoords: Array<[number, number, number, number]> = [
    [22, 18, -32, 0.9],
    [34, 21, -18, 0.72],
    [10, 19, -42, 0.8],
    [38, 16, 6, 0.58],
    [-8, 22, -48, 0.65],
  ];
  for (const [rx, ry, rz, sc] of rayCoords) {
    const shaft = new THREE.Mesh(rayGeo, godRayMat);
    shaft.position.set(rx, ry, rz);
    shaft.scale.set(sc, 1, sc);
    shaft.lookAt(rx - LAKE_SUN_DIR.x * 20, ry - LAKE_SUN_DIR.y * 20, rz - LAKE_SUN_DIR.z * 20);
    shaft.rotateX(Math.PI / 2);
    group.add(shaft);
  }

  // Drifting sunlit lake mist / golden pollen motes floating around the boat
  const moteCount = 90;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 3 + rand() * 34;
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = 0.5 + rand() * 8.5;
    motePos[i * 3 + 2] = Math.sin(a) * r;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = trackMat(new THREE.PointsMaterial({
    color: 0xfff3c4,
    size: 0.18,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  // Distant circling lake birds gliding high above the pines
  const birdGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.95, 3));
  birdGeo.rotateZ(Math.PI / 2);
  const birdMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x1e293b }));
  const birds: Array<{ mesh: THREE.Mesh; radius: number; speed: number; y: number; phase: number }> = [];
  for (let i = 0; i < 6; i++) {
    const bm = new THREE.Mesh(birdGeo, birdMat);
    bm.scale.set(1.8, 0.18, 0.7);
    group.add(bm);
    birds.push({ mesh: bm, radius: 28 + i * 6, speed: 0.16 + (i % 3) * 0.04, y: 18 + i * 2.2, phase: i * 1.1 });
  }

  // 6. Ultra-Detailed PBR Wooden Fishing Rowboat encircling the player in 360°!
  const boatTex = createWoodPlankTextures(maxAnisotropy, '#7c5332', '#26160a');
  const gunwaleTex = createWoodPlankTextures(maxAnisotropy, '#4d321c', '#1a0f06');
  texs.push(boatTex.map, boatTex.bumpMap, boatTex.roughnessMap, gunwaleTex.map, gunwaleTex.bumpMap, gunwaleTex.roughnessMap);

  const boatHullMat = trackMat(new THREE.MeshPhysicalMaterial({
    map: boatTex.map,
    bumpMap: boatTex.bumpMap,
    roughnessMap: boatTex.roughnessMap,
    bumpScale: 0.06,
    roughness: 0.68,
    clearcoat: 0.34, // weathered marine varnish
    clearcoatRoughness: 0.38,
  }));
  const boatTrimMat = trackMat(new THREE.MeshPhysicalMaterial({
    map: gunwaleTex.map,
    bumpMap: gunwaleTex.bumpMap,
    roughness: 0.56,
    clearcoat: 0.45,
    clearcoatRoughness: 0.32,
  }));
  const brassMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xd4a44d,
    metalness: 0.92,
    roughness: 0.24,
    clearcoat: 0.4,
  }));
  const boatAoMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0x0b0704,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  }));
  const tackleMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0xb91c1c, roughness: 0.36, clearcoat: 0.55 }));
  const ropeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2a878, roughness: 0.92 }));

  const boatGroup = new THREE.Group();

  // Outer sculpted oval hull rim (hollow interior so looking down shows slatted floorboards & water edges!)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -2.55); // bow (-Z)
  hullShape.bezierCurveTo(1.18, -1.7, 1.38, 0.2, 1.12, 1.75);
  hullShape.quadraticCurveTo(0, 2.38, -1.12, 1.75); // stern (+Z)
  hullShape.bezierCurveTo(-1.38, 0.2, -1.18, -1.7, 0, -2.55);

  const innerHole = new THREE.Path();
  innerHole.moveTo(0, -2.28);
  innerHole.bezierCurveTo(0.98, -1.5, 1.16, 0.2, 0.92, 1.56);
  innerHole.quadraticCurveTo(0, 2.12, -0.92, 1.56);
  innerHole.bezierCurveTo(-1.16, 0.2, -0.98, -1.5, 0, -2.28);
  hullShape.holes.push(innerHole);

  const hullWallsGeo = trackGeo(new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 20,
  }));
  hullWallsGeo.rotateX(Math.PI / 2);
  const hullWalls = new THREE.Mesh(hullWallsGeo, boatHullMat);
  hullWalls.position.y = 0.68;
  hullWalls.castShadow = !isSoftwareGl;
  hullWalls.receiveShadow = true;
  boatGroup.add(hullWalls);

  // Solid varnished teak gunwale rail cap ringing the rim
  const railGeo = trackGeo(new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 20,
  }));
  railGeo.rotateX(Math.PI / 2);
  const railMesh = new THREE.Mesh(railGeo, boatTrimMat);
  railMesh.position.y = 0.74;
  railMesh.scale.set(1.03, 1, 1.02);
  boatGroup.add(railMesh);

  // Boat floorboards + dark crevice AO plane under benches
  const floorShape = new THREE.Shape();
  floorShape.moveTo(0, -2.25);
  floorShape.bezierCurveTo(0.96, -1.48, 1.14, 0.2, 0.9, 1.54);
  floorShape.quadraticCurveTo(0, 2.1, -0.9, 1.54);
  floorShape.bezierCurveTo(-1.14, 0.2, -0.96, -1.48, 0, -2.25);
  const floorGeo = trackGeo(new THREE.ShapeGeometry(floorShape, 20));
  floorGeo.rotateX(Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, boatHullMat);
  floorMesh.position.y = 0.06;
  floorMesh.receiveShadow = true;
  boatGroup.add(floorMesh);

  // Baked inner floor AO shadow strip along bottom walls
  const floorAo = new THREE.Mesh(floorGeo, boatAoMat);
  floorAo.position.y = 0.072;
  floorAo.scale.set(0.99, 1, 0.99);
  boatGroup.add(floorAo);

  // Wooden bench thwarts (bow, middle & stern)
  const thwartSpecs: Array<[number, number, number]> = [
    [-1.42, 1.55, 0.34],
    [0.12, 2.02, 0.38],
    [1.36, 1.66, 0.42],
  ];
  for (const [tz, tw, td] of thwartSpecs) {
    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tw, 0.065, td)), boatTrimMat);
    bench.position.set(0, 0.44, tz);
    bench.castShadow = !isSoftwareGl;
    bench.receiveShadow = true;
    boatGroup.add(bench);

    // Subtle bench underside contact AO
    const ao = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(tw * 0.94, td * 0.95)), boatAoMat);
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(0, 0.078, tz);
    boatGroup.add(ao);
  }

  // Brass oarlocks + stowed wooden oars resting cleanly inside both gunwales!
  for (const s of [-1, 1]) {
    const lock = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.06, 0.015, 8, 12, Math.PI * 1.4)), brassMat);
    lock.position.set(s * 1.24, 0.80, -0.05);
    lock.rotation.z = s * 0.25;
    boatGroup.add(lock);

    const oarShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.028, 2.5, 8)), boatTrimMat);
    oarShaft.rotation.x = Math.PI / 2;
    oarShaft.position.set(s * 0.94, 0.50, 0.15);
    oarShaft.rotation.y = s * -0.06;
    boatGroup.add(oarShaft);

    const oarBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.022, 0.58)), boatHullMat);
    oarBlade.position.set(s * 0.86, 0.50, 1.45);
    boatGroup.add(oarBlade);
  }

  // Red painted metal tackle box with brass latches resting on the bow bench!
  const tackleBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.22, 0.26)), tackleMat);
  tackleBox.position.set(0.36, 0.58, -1.42);
  tackleBox.rotation.y = -0.28;
  boatGroup.add(tackleBox);
  for (const ls of [-0.12, 0.12]) {
    const latch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.06, 0.03)), brassMat);
    latch.position.set(0.36 + ls * 0.95, 0.59, -1.42 + 0.13);
    boatGroup.add(latch);
  }

  // Coiled mooring rope on the bow deck
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.14 + i * 0.045, 0.022, 8, 18)), ropeMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-0.34, 0.495 + (i % 2) * 0.012, -1.42);
    boatGroup.add(coil);
  }

  // Brass bow cleat ring
  const bowCleat = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.055, 0.014, 8, 14)), brassMat);
  bowCleat.position.set(0, 0.78, -2.35);
  boatGroup.add(bowCleat);

  // Soft outer water contact AO shadow hugging the boat hull
  const boatWaterAo = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.4, 5.6)), boatAoMat);
  boatWaterAo.rotation.x = -Math.PI / 2;
  boatWaterAo.position.y = 0.01;
  boatGroup.add(boatWaterAo);

  group.add(boatGroup);

  const addRipple = (x: number, z: number, amp = 1.0) => {
    rippleData[rippleCursor].set(x, z, lastElapsed, amp);
    rippleCursor = (rippleCursor + 1) % MAX_LAKE_RIPPLES;
  };

  let targetBoss = 0;
  let curBoss = 0;
  const _dayFog = new THREE.Color(0xcde2ec);
  const _bossFog = new THREE.Color(0x281014);

  return {
    group,
    boatGroup,
    huntingMats,
    splashTex,
    addRipple,
    setBossAtmosphere: (amount: number) => {
      targetBoss = THREE.MathUtils.clamp(amount, 0, 1);
    },
    update: (elapsed: number, cameraPos: THREE.Vector3) => {
      lastElapsed = elapsed;
      curBoss = THREE.MathUtils.lerp(curBoss, targetBoss, 0.04);

      sky.uniforms.uTime.value = elapsed;
      sky.uniforms.uSunDir.value.copy(LAKE_SUN_DIR);
      sky.uniforms.uBloodMix.value = curBoss * 0.72;
      sky.uniforms.uStormMix.value = curBoss * 0.85;
      waterUniforms.uTime.value = elapsed;
      waterUniforms.uCamPos.value.copy(cameraPos);
      waterUniforms.uBossAmt.value = curBoss;
      waterUniforms.uFogColor.value.lerpColors(_dayFog, _bossFog, curBoss);
      godRayMat.uniforms.uTime.value = elapsed;
      godRayMat.uniforms.uIntensity.value = 0.12 * (1 - curBoss * 0.85);

      // Gentle buoyant wooden rowboat bobbing + pitching across lake ripples
      const boatY = sampleLakeWave(0, 0, elapsed, curBoss);
      boatGroup.position.y = boatY - 0.18;
      boatGroup.rotation.z = Math.sin(elapsed * 1.15) * (0.018 + curBoss * 0.032);
      boatGroup.rotation.x = Math.cos(elapsed * 0.92 + 0.5) * (0.014 + curBoss * 0.025);

      // Gently animate distant circling birds
      for (const b of birds) {
        const a = elapsed * b.speed + b.phase;
        b.mesh.position.set(Math.cos(a) * b.radius, b.y + Math.sin(elapsed * 1.4 + b.phase) * 0.8, Math.sin(a) * b.radius);
        b.mesh.rotation.y = -a + Math.PI / 2;
      }

      // Gently float sunlit motes
      motes.rotation.y = elapsed * 0.015;
    },
    dispose: () => {
      sky.dispose();
      huntingMats.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
