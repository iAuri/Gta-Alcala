import * as THREE from 'three';
import { sampleSeaWave } from './seaVoyageOcean3D.ts';
import {
  createVolumetricRayMaterial,
  type SubmarineQualityConfig,
  type SubmarineTexturePack,
} from './submarinePBR3D.ts';
import {
  WORLD_DAY_CYCLE_MS,
  WORLD_TIME_EPOCH_MS,
  evaluateWorldLighting,
  getWorldHourFloat,
  getSyncedNowMs,
} from '../shared/worldTime.ts';
import {
  evaluateWorldWeather,
  getWorldGameDayIndex,
  getWorldWeatherControl,
} from '../shared/worldWeather.ts';

export interface LaunchRigHandle {
  root: THREE.Group;
  oceanMesh: THREE.Mesh;
  oceanMat: THREE.ShaderMaterial;
  underwaterSurfaceMesh: THREE.Mesh;
  underwaterSurfaceMat: THREE.ShaderMaterial;
  skyDome: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  shipGroup: THREE.Group;
  craneArmPivot: THREE.Group;
  cableMesh: THREE.Mesh;
  hookGroup: THREE.Group;
  subExternal: THREE.Group;
  beaconLight: THREE.PointLight;
  beaconBulb: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  rainPoints: THREE.Points | null;
  splashGroup: THREE.Group;
  surfaceRays: THREE.Group;
  update: (
    launchT: number,
    elapsed: number,
    dt: number,
    camera: THREE.PerspectiveCamera,
    outFogColor: THREE.Color,
    outFogDensity: { val: number },
    outRipple: { val: number },
    outBlur: { val: number },
    outPhaseLabel: { val: string },
    onSfxEvent: (kind: 'crane' | 'release' | 'splash' | 'submerge') => void,
  ) => void;
  setDepthFade: (fade: number, elapsed: number) => void;
}

export const LAUNCH_DURATION_SEC = 5.9;

interface SplashDrop {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  active: boolean;
  life: number;
  maxLife: number;
}

/**
 * Builds the photorealistic open-sea launch sequence triggered on "Sumergirse":
 * - Real-time world day/night sky dome + dynamic weather (rain, mist, swell height)
 * - Multi-part oceanographic vessel with deck grating, wheelhouse, radar, warning beacons
 * - Articulated hydraulic A-frame gantry crane suspending & releasing the yellow/steel bathyscaphe
 * - Gerstner-wave ocean shader with Fresnel sky reflection, sun glint, and foam crests
 * - Splash spray plume + expanding water rings + underwater meniscus breach + volumetric god-rays!
 */
export function buildSubmarineLaunchRig(
  texPack: SubmarineTexturePack,
  quality: SubmarineQualityConfig,
  isSoftwareGl: boolean,
): LaunchRigHandle {
  const root = new THREE.Group();

  // Read live world time & weather so launch matches Alkalá's dynamic cycle!
  const nowMs = getSyncedNowMs();
  const worldHour = getWorldHourFloat(nowMs);
  const lighting = evaluateWorldLighting(worldHour);
  const weather = evaluateWorldWeather(
    getWorldWeatherControl(),
    getWorldGameDayIndex(nowMs, WORLD_TIME_EPOCH_MS, WORLD_DAY_CYCLE_MS),
    worldHour,
    nowMs,
  );
  const isNight = lighting.isNightLight;
  const isSunset = lighting.phase === 'sunset' || lighting.phase === 'dawn';
  const isStormy = weather.phase === 'rain' || weather.phase === 'storm';
  const sunElev = Math.max(0.08, Math.sin(((worldHour - 6) / 12) * Math.PI) * 0.72 + (isNight ? 0.14 : 0));
  const sunDir = new THREE.Vector3(
    Math.cos(worldHour * 0.28) * 0.48,
    sunElev,
    -0.82,
  ).normalize();

  // ------------------------------------------------------------------
  // 1) Dynamic Atmospheric Sky Dome (day/dusk/night + storm clouds)
  // ------------------------------------------------------------------
  const skyZenith = isNight
    ? new THREE.Color(0x050e1c)
    : isStormy
      ? new THREE.Color(0x283848)
      : isSunset
        ? new THREE.Color(0x2b3e68)
        : new THREE.Color(0x1f6fb2);
  const skyHorizon = isNight
    ? new THREE.Color(0x13273d)
    : isStormy
      ? new THREE.Color(0x526475)
      : isSunset
        ? new THREE.Color(0xd98055)
        : new THREE.Color(0xa6d2ec);
  const sunColor = isNight
    ? new THREE.Color(0xc2dcff)
    : isSunset
      ? new THREE.Color(0xffb470)
      : new THREE.Color(0xfff4d8);

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: skyZenith },
      uHorizon: { value: skyHorizon },
      uSunDir: { value: sunDir.clone() },
      uSunColor: { value: sunColor },
      uTime: { value: 0 },
      uStorm: { value: isStormy ? 0.72 : 0.15 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uStorm;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));

        // Layered drifting volumetric-feel ocean clouds
        if (d.y > 0.02) {
          vec2 cuv = d.xz / (d.y + 0.18) * 1.45 + vec2(uTime * 0.015, uTime * 0.008);
          float c = noise(cuv) * 0.6 + noise(cuv * 2.2 + 4.3) * 0.3 + noise(cuv * 4.5) * 0.1;
          float cloudMask = smoothstep(0.46 - uStorm * 0.22, 0.78, c) * smoothstep(0.02, 0.24, d.y);
          vec3 cloudCol = mix(uHorizon * 1.15, vec3(0.95, 0.97, 1.0), 0.38 - uStorm * 0.2);
          col = mix(col, cloudCol, cloudMask * (0.55 + uStorm * 0.28));
        }

        // Sun / Moon disc + atmospheric halo scattering
        float sd = max(0.0, dot(d, normalize(uSunDir)));
        col += uSunColor * pow(sd, 9.0) * (0.34 - uStorm * 0.16);
        col += uSunColor * pow(sd, 240.0) * (2.1 * (1.0 - uStorm * 0.55));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(78, 28, 18), skyMat);
  skyDome.frustumCulled = false;
  root.add(skyDome);

  // Directional Sun/Moon key light casting real crisp shadows on vessel & submarine
  const sunLight = new THREE.DirectionalLight(sunColor.getHex(), isNight ? 1.05 : isStormy ? 1.65 : 2.95);
  sunLight.position.set(sunDir.x * 26, Math.max(8, sunDir.y * 28), sunDir.z * 26);
  if (quality.shadows && !isSoftwareGl) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 64;
    sunLight.shadow.camera.left = -16;
    sunLight.shadow.camera.right = 16;
    sunLight.shadow.camera.top = 16;
    sunLight.shadow.camera.bottom = -16;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
  }
  root.add(sunLight);

  // ------------------------------------------------------------------
  // 2) Gerstner Wave Ocean Surface (top side) + Underwater Meniscus (bottom)
  // ------------------------------------------------------------------
  const oceanGeo = new THREE.PlaneGeometry(140, 140, quality.oceanSegments, quality.oceanSegments);
  oceanGeo.rotateX(-Math.PI / 2);

  const oceanMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone() },
      uSunColor: { value: sunColor.clone() },
      uSkyHorizon: { value: skyHorizon.clone() },
      uSkyZenith: { value: skyZenith.clone() },
      uDeepColor: { value: new THREE.Color(isNight ? 0x03111c : 0x042538) },
      uShallowColor: { value: new THREE.Color(isNight ? 0x0b3a4f : 0x0d748f) },
      uOpacity: { value: 0.94 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveH;
      varying vec3 vNormalW;

      float waveH(vec2 p, float t) {
        float f1 = 0.14 * (p.x * 0.35 + p.y * 0.94) - t * 1.65;
        float f2 = 0.24 * (p.x * -0.78 + p.y * 0.62) - t * 2.18;
        float f3 = 0.42 * (p.x * 0.64 + p.y * -0.77) - t * 2.75;
        float f4 = 0.68 * (p.x * -0.25 + p.y * 0.97) - t * 3.35;
        return sin(f1) * 0.44 + sin(f2) * 0.24 + sin(f3) * 0.11 + sin(f4) * 0.055;
      }

      void main() {
        vec3 pos = position;
        float h = waveH(pos.xz, uTime);
        pos.y += h;
        float eps = 0.55;
        float hL = waveH(pos.xz - vec2(eps, 0.0), uTime);
        float hR = waveH(pos.xz + vec2(eps, 0.0), uTime);
        float hD = waveH(pos.xz - vec2(0.0, eps), uTime);
        float hU = waveH(pos.xz + vec2(0.0, eps), uTime);
        vNormalW = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
        vWaveH = h;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform float uOpacity;
      varying vec3 vWorldPos;
      varying float vWaveH;
      varying vec3 vNormalW;

      void main() {
        // High-frequency capillary wave normal perturbation for crisp sunlight sparkles
        vec2 wp = vWorldPos.xz;
        float r1 = sin(wp.x * 2.4 + uTime * 2.9) * cos(wp.y * 2.1 - uTime * 2.3);
        float r2 = sin(wp.x * 5.2 - wp.y * 4.4 + uTime * 3.8);
        vec3 N = normalize(vNormalW + vec3(r1 * 0.09 + r2 * 0.04, 0.0, r2 * 0.08 - r1 * 0.04));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.6);
        fresnel = mix(0.04, 0.96, fresnel);

        // Subsurface teal scattering through wave crests
        float sss = pow(max(0.0, vWaveH + 0.35), 1.8) * (0.45 + 0.55 * max(0.0, dot(V, -L)));
        vec3 waterCol = mix(uDeepColor, uShallowColor, clamp(sss * 0.85, 0.0, 1.0));

        // Sky reflection tint (SSR-like horizon bounce)
        vec3 R = reflect(-V, N);
        vec3 reflCol = mix(uSkyHorizon, uSkyZenith, clamp(pow(max(0.0, R.y), 0.6), 0.0, 1.0));

        // Razor-sharp sun specular shimmer across choppy sea
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), 140.0) * 2.8 + pow(max(0.0, dot(N, H)), 24.0) * 0.32;

        // Whitecap lacy seafoam on highest crests
        float foam = smoothstep(0.36, 0.64, vWaveH + r1 * 0.12) * 0.72;

        vec3 col = mix(waterCol, reflCol, fresnel) + uSunColor * spec;
        col = mix(col, vec3(0.92, 0.97, 1.0), foam);

        // Distance horizon fog blend
        float dist = length(vWorldPos.xz);
        float fogF = smoothstep(26.0, 68.0, dist);
        col = mix(col, uSkyHorizon, fogF);

        gl_FragColor = vec4(col, uOpacity);
      }
    `,
    transparent: true,
    side: THREE.FrontSide,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = 0;
  oceanMesh.receiveShadow = true;
  root.add(oceanMesh);

  // Shimmering underside of the ocean surface seen as the submarine plunges downward!
  const underwaterSurfaceMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
      uSunColor: { value: new THREE.Color(isNight ? 0x38bdf8 : 0x7dd3fc) },
      uCausticMap: { value: texPack.caustic },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uSunColor;
      uniform sampler2D uCausticMap;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec2 cUv1 = vUv * 5.0 + vec2(uTime * 0.04, uTime * 0.025);
        vec2 cUv2 = vUv * 7.0 - vec2(uTime * 0.03, uTime * 0.05);
        vec3 c1 = texture2D(uCausticMap, cUv1).rgb;
        vec3 c2 = texture2D(uCausticMap, cUv2).rgb;
        float dist = length(vUv - 0.5) * 2.0;
        float snell = smoothstep(1.0, 0.1, dist);
        vec3 col = uSunColor * (0.35 + (c1.r + c2.r) * 1.15) * snell;
        col += vec3(0.85, 0.96, 1.0) * pow(max(0.0, snell), 4.0) * 1.25;
        gl_FragColor = vec4(col, snell * uOpacity * 0.95);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
  const underwaterSurfaceMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    underwaterSurfaceMat,
  );
  underwaterSurfaceMesh.rotation.x = -Math.PI / 2;
  underwaterSurfaceMesh.position.set(0, 0.05, -6);
  root.add(underwaterSurfaceMesh);

  // ------------------------------------------------------------------
  // 3) Multi-Part Oceanographic Research Vessel + Hydraulic Gantry Crane
  // ------------------------------------------------------------------
  const shipGroup = new THREE.Group();
  shipGroup.position.set(-4.8, 0.25, -13.5);
  shipGroup.rotation.y = 0.26;
  root.add(shipGroup);

  const hullPaintMat = new THREE.MeshStandardMaterial({
    map: texPack.hull.map,
    normalMap: texPack.hull.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: texPack.hull.roughnessMap,
    metalnessMap: texPack.hull.metalnessMap,
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.72,
  });
  const redAntiFoulMat = new THREE.MeshStandardMaterial({
    map: texPack.hull.map,
    normalMap: texPack.hull.normalMap,
    color: 0x7f1d1d,
    roughness: 0.58,
    metalness: 0.25,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: texPack.deck.map,
    normalMap: texPack.deck.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: texPack.deck.roughnessMap,
    color: 0x475569,
    roughness: 0.68,
    metalness: 0.45,
  });
  const craneYellowMat = new THREE.MeshPhysicalMaterial({
    map: texPack.hull.map,
    normalMap: texPack.hull.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: texPack.hull.roughnessMap,
    color: 0xeab308,
    roughness: 0.42,
    metalness: 0.55,
    clearcoat: quality.enableClearcoat ? 0.55 : 0,
    clearcoatRoughness: 0.28,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: texPack.hazard,
    roughness: 0.55,
    metalness: 0.22,
  });
  const cabinWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    normalMap: texPack.hull.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.5,
    metalness: 0.22,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: isNight ? 2.4 : 0.9,
    roughness: 0.12,
    metalness: 0.3,
  });

  // Lower hull + red waterline + steel aft deck
  const hullBody = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.5, 6.2), hullPaintMat);
  hullBody.position.set(-2.2, 0.95, 0);
  hullBody.castShadow = quality.shadows && !isSoftwareGl;
  hullBody.receiveShadow = true;
  shipGroup.add(hullBody);

  const bowWaterline = new THREE.Mesh(new THREE.BoxGeometry(11.1, 1.1, 6.35), redAntiFoulMat);
  bowWaterline.position.set(-2.2, -0.15, 0);
  shipGroup.add(bowWaterline);

  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.24, 5.9), deckMat);
  mainDeck.position.set(-2.1, 2.28, 0);
  mainDeck.receiveShadow = true;
  shipGroup.add(mainDeck);

  const aftHazardEdge = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, 5.9), hazardMat);
  aftHazardEdge.position.set(2.85, 2.31, 0);
  shipGroup.add(aftHazardEdge);

  // Wheelhouse bridge superstructure
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.7, 4.4), cabinWhiteMat);
  cabin.position.set(-4.9, 3.65, 0);
  cabin.castShadow = quality.shadows && !isSoftwareGl;
  shipGroup.add(cabin);

  const bridgeTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 3.8), cabinWhiteMat);
  bridgeTop.position.set(-4.9, 5.75, 0);
  bridgeTop.castShadow = quality.shadows && !isSoftwareGl;
  shipGroup.add(bridgeTop);

  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 3.2), windowGlowMat);
  bridgeGlass.position.set(-3.28, 5.85, 0);
  shipGroup.add(bridgeGlass);

  // Radar mast + orange beacon strobe
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 2.8, 8), cabinWhiteMat);
  mast.position.set(-4.9, 7.9, 0);
  shipGroup.add(mast);

  const beaconBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xf97316 }),
  );
  beaconBulb.position.set(-4.9, 9.35, 0);
  shipGroup.add(beaconBulb);

  const beaconLight = new THREE.PointLight(0xf97316, 6.0, 22, 1.8);
  beaconLight.position.set(-4.9, 9.4, 0);
  shipGroup.add(beaconLight);

  // Steel safety deck railings
  for (const rz of [-2.82, 2.82]) {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.08, 0.08), cabinWhiteMat);
    topRail.position.set(-0.8, 3.3, rz);
    shipGroup.add(topRail);
    for (let px = -3.4; px <= 2.6; px += 1.5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), cabinWhiteMat);
      post.position.set(px, 2.8, rz);
      shipGroup.add(post);
    }
  }

  // Heavy Articulated Aft A-Frame Gantry Crane!
  const craneBase = new THREE.Group();
  craneBase.position.set(2.55, 2.38, 0);
  shipGroup.add(craneBase);

  const craneArmPivot = new THREE.Group();
  craneArmPivot.position.set(0, 0.2, 0);
  craneBase.add(craneArmPivot);

  for (const sideZ of [-2.05, 2.05]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 6.6, 0.46), craneYellowMat);
    leg.position.set(0, 3.2, sideZ);
    leg.castShadow = quality.shadows && !isSoftwareGl;
    craneArmPivot.add(leg);

    // Hydraulic piston strut
    const piston = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 3.8, 10),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.2 }),
    );
    piston.position.set(-1.35, 1.85, sideZ);
    piston.rotation.z = -0.52;
    craneArmPivot.add(piston);

    // Gusset bracket foot
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.72), hazardMat);
    foot.position.set(0, 0.18, sideZ);
    craneArmPivot.add(foot);
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 4.75), craneYellowMat);
  crossBeam.position.set(0, 6.45, 0);
  crossBeam.castShadow = quality.shadows && !isSoftwareGl;
  craneArmPivot.add(crossBeam);

  // Sheave winch block hanging at center of crane beam
  const sheave = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.28, 14),
    hullPaintMat,
  );
  sheave.rotation.x = Math.PI / 2;
  sheave.position.set(0, 6.08, 0);
  craneArmPivot.add(sheave);

  // Steel hoist cable & spreader hook
  const cableMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 1.0, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.28 }),
  );
  root.add(cableMesh);

  const hookGroup = new THREE.Group();
  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.42), hazardMat);
  const hookRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.055, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.24 }),
  );
  hookRing.position.y = -0.35;
  hookGroup.add(hookBlock, hookRing);
  root.add(hookGroup);

  // ------------------------------------------------------------------
  // 4) Exterior Hero Bathyscaphe Model (dropped into ocean by the crane!)
  // ------------------------------------------------------------------
  const subExternal = new THREE.Group();
  const subBodyMat = new THREE.MeshPhysicalMaterial({
    map: texPack.hull.map,
    normalMap: texPack.hull.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: texPack.hull.roughnessMap,
    color: 0xf59e0b,
    roughness: 0.34,
    metalness: 0.38,
    clearcoat: quality.enableClearcoat ? 0.85 : 0,
    clearcoatRoughness: 0.16,
  });
  const subDarkMat = new THREE.MeshStandardMaterial({
    map: texPack.hull.map,
    normalMap: texPack.hull.normalMap,
    roughnessMap: texPack.hull.roughnessMap,
    color: 0x1f2937,
    roughness: 0.48,
    metalness: 0.82,
  });

  const pressureHull = new THREE.Mesh(new THREE.SphereGeometry(1.42, 24, 18), subBodyMat);
  pressureHull.scale.set(1.08, 0.96, 1.32);
  pressureHull.castShadow = quality.shadows && !isSoftwareGl;
  subExternal.add(pressureHull);

  const dorsalTower = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 1.15), subBodyMat);
  dorsalTower.position.set(0, 1.28, -0.15);
  subExternal.add(dorsalTower);

  const frontCollar = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.16, 12, 24), subDarkMat);
  frontCollar.position.set(0, 0.05, 1.52);
  subExternal.add(frontCollar);

  const frontGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.88, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.65,
    }),
  );
  frontGlass.rotation.x = Math.PI / 2;
  frontGlass.position.set(0, 0.05, 1.38);
  subExternal.add(frontGlass);

  // Twin side ballast skids + thruster pods
  for (const sx of [-1.25, 1.25]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.5, 12), subDarkMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, -0.92, 0);
    subExternal.add(skid);

    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
    );
    lamp.position.set(sx * 0.85, 0.15, 1.48);
    subExternal.add(lamp);
  }
  const liftShackle = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.06, 8, 16),
    subDarkMat,
  );
  liftShackle.position.set(0, 1.88, -0.15);
  subExternal.add(liftShackle);
  root.add(subExternal);

  // ------------------------------------------------------------------
  // 5) Splash Spray Plume & Expanding Foam Rings
  // ------------------------------------------------------------------
  const splashGroup = new THREE.Group();
  splashGroup.visible = false;
  root.add(splashGroup);

  const dropGeo = new THREE.SphereGeometry(0.22, 6, 5);
  const dropMat = new THREE.MeshBasicMaterial({
    color: 0xeef9ff,
    transparent: true,
    opacity: 0.85,
  });
  const splashDrops: SplashDrop[] = [];
  const dropCount = isSoftwareGl ? 18 : 38;
  for (let i = 0; i < dropCount; i++) {
    const m = new THREE.Mesh(dropGeo, dropMat);
    splashGroup.add(m);
    splashDrops.push({ mesh: m, vx: 0, vy: 0, vz: 0, active: false, life: 0, maxLife: 1 });
  }
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xdff6ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const splashRing1 = new THREE.Mesh(new THREE.RingGeometry(1.1, 2.35, 32), ringMat);
  splashRing1.rotation.x = -Math.PI / 2;
  splashRing1.position.y = 0.18;
  splashGroup.add(splashRing1);

  // ------------------------------------------------------------------
  // 6) Volumetric God-Ray Shafts Piercing Down from the Ocean Surface!
  // ------------------------------------------------------------------
  const surfaceRays = new THREE.Group();
  const rayMaterials: THREE.ShaderMaterial[] = [];
  if (quality.enableVolumetrics) {
    const rayCount = isSoftwareGl ? 4 : 7;
    const rayGeo = new THREE.CylinderGeometry(1.1, 5.2, 34, 14, 1, true);
    for (let i = 0; i < rayCount; i++) {
      const rm = createVolumetricRayMaterial(isNight ? 0x38bdf8 : 0x7dd3fc, isNight ? 0.11 : 0.24);
      rayMaterials.push(rm);
      const mesh = new THREE.Mesh(rayGeo, rm);
      mesh.position.set(
        (i - (rayCount - 1) * 0.5) * 3.6 + (Math.sin(i * 2.1) * 1.1),
        -12,
        -11 - (i % 3) * 4.2,
      );
      mesh.rotation.z = sunDir.x * 0.42 + (i - 3) * 0.04;
      mesh.rotation.x = -0.18;
      surfaceRays.add(mesh);
    }
  }
  root.add(surfaceRays);

  // ------------------------------------------------------------------
  // 7) Optional Dynamic Rain Streaks for Stormy Weather
  // ------------------------------------------------------------------
  let rainPoints: THREE.Points | null = null;
  if (quality.enableRain && isStormy) {
    const rc = isSoftwareGl ? 160 : 420;
    const rPos = new Float32Array(rc * 3);
    for (let i = 0; i < rc; i++) {
      rPos[i * 3] = (Math.random() - 0.5) * 36;
      rPos[i * 3 + 1] = Math.random() * 18;
      rPos[i * 3 + 2] = -2 - Math.random() * 24;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    const rMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.18,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    rainPoints = new THREE.Points(rGeo, rMat);
    root.add(rainPoints);
  }

  // Internal animation state
  const firedSfx = { crane: false, release: false, splash: false, submerge: false };
  let splashTriggered = false;
  let splashAge = 0;
  const _sheaveWorld = new THREE.Vector3();
  const _hookPos = new THREE.Vector3();

  const update: LaunchRigHandle['update'] = (
    launchT,
    elapsed,
    dt,
    camera,
    outFogColor,
    outFogDensity,
    outRipple,
    outBlur,
    outPhaseLabel,
    onSfxEvent,
  ) => {
    skyMat.uniforms.uTime.value = elapsed;
    oceanMat.uniforms.uTime.value = elapsed;
    underwaterSurfaceMat.uniforms.uTime.value = elapsed;
    for (const rm of rayMaterials) rm.uniforms.uTime.value = elapsed;

    // Gentle ocean bobbing & pitch for the research vessel
    const shipWave = sampleSeaWave(shipGroup.position.x, shipGroup.position.z, elapsed);
    shipGroup.position.y = 0.25 + shipWave * 0.42;
    shipGroup.rotation.z = Math.sin(elapsed * 0.95) * 0.032;
    shipGroup.rotation.x = Math.cos(elapsed * 0.72) * 0.022;

    // Flashing orange maritime deck beacon
    const beaconPulse = Math.sin(elapsed * 7.5) > 0.25 ? 1 : 0.15;
    beaconLight.intensity = beaconPulse * 8.5;
    (beaconBulb.material as THREE.MeshBasicMaterial).color.setHex(beaconPulse > 0.5 ? 0xfb923c : 0x7c2d12);

    // Rain falling diagonally in wind
    if (rainPoints && launchT < 3.9) {
      const rArr = (rainPoints.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < rArr.length; i += 3) {
        rArr[i] -= 2.4 * dt;
        rArr[i + 1] -= 18 * dt;
        if (rArr[i + 1] < 0) {
          rArr[i + 1] = 16 + Math.random() * 4;
          rArr[i] = (Math.random() - 0.5) * 36;
        }
      }
      rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    // --------------------------------------------------------------
    // 3-PHASE CHOREOGRAPHY (0.0 -> 5.9s)
    // --------------------------------------------------------------
    if (launchT < 2.35) {
      // PHASE 1: Gantry crane swings out over open sea carrying bathyscaphe
      outPhaseLabel.val = 'Desplegando grúa en altamar…';
      if (!firedSfx.crane) {
        firedSfx.crane = true;
        onSfxEvent('crane');
      }
      const p = THREE.MathUtils.smoothstep(launchT, 0, 2.25);
      craneArmPivot.rotation.z = THREE.MathUtils.lerp(-0.18, -0.58, p);
      shipGroup.updateMatrixWorld(true);
      sheave.getWorldPosition(_sheaveWorld);

      const cableLen = THREE.MathUtils.lerp(2.2, 3.6, p);
      _hookPos.set(_sheaveWorld.x, _sheaveWorld.y - cableLen, _sheaveWorld.z);
      cableMesh.visible = true;
      cableMesh.position.set(_sheaveWorld.x, _sheaveWorld.y - cableLen * 0.5, _sheaveWorld.z);
      cableMesh.scale.set(1, cableLen, 1);

      hookGroup.visible = true;
      hookGroup.position.copy(_hookPos);

      subExternal.visible = true;
      subExternal.position.set(_hookPos.x, _hookPos.y - 2.08, _hookPos.z);
      subExternal.rotation.set(
        Math.sin(elapsed * 2.1) * 0.04,
        -0.35 + p * 0.28,
        Math.sin(elapsed * 1.8) * 0.075,
      );

      // Cinematic orbit camera sweeping from bow quarter toward the suspended sub
      camera.position.set(
        THREE.MathUtils.lerp(8.8, 7.2, p),
        THREE.MathUtils.lerp(6.4, 4.9, p),
        THREE.MathUtils.lerp(-1.2, -3.5, p),
      );
      camera.lookAt(subExternal.position.x - 0.5, subExternal.position.y + 0.5, subExternal.position.z);

      outFogColor.copy(skyHorizon);
      outFogDensity.val = isStormy ? 0.019 : 0.011;
      outRipple.val = 0;
      outBlur.val = 0.08 * (1 - p);
      underwaterSurfaceMesh.visible = false;
      surfaceRays.visible = false;
    } else if (launchT < 3.95) {
      // PHASE 2: Hook releases! Gravity plunge into choppy Atlantic with massive splash!
      outPhaseLabel.val = '¡Liberando batiscafo al océano!';
      if (!firedSfx.release) {
        firedSfx.release = true;
        onSfxEvent('release');
      }
      craneArmPivot.rotation.z = -0.58;
      shipGroup.updateMatrixWorld(true);
      sheave.getWorldPosition(_sheaveWorld);

      const tDrop = launchT - 2.35;
      const startY = _sheaveWorld.y - 5.68;
      const dropDist = Math.min(14, 0.5 * 14.5 * tDrop * tDrop);
      const subY = startY - dropDist;

      // Retracting loose cable after release
      const looseLen = Math.max(1.2, 3.6 - tDrop * 1.4);
      cableMesh.position.set(_sheaveWorld.x, _sheaveWorld.y - looseLen * 0.5, _sheaveWorld.z);
      cableMesh.scale.set(1, looseLen, 1);
      hookGroup.position.set(_sheaveWorld.x, _sheaveWorld.y - looseLen, _sheaveWorld.z);

      subExternal.position.set(_sheaveWorld.x, subY, _sheaveWorld.z);
      subExternal.rotation.x = Math.min(0.42, tDrop * 0.35);

      if (subY <= 0.35 && !splashTriggered) {
        splashTriggered = true;
        splashGroup.visible = true;
        splashGroup.position.set(_sheaveWorld.x, 0, _sheaveWorld.z);
        splashAge = 0;
        if (!firedSfx.splash) {
          firedSfx.splash = true;
          onSfxEvent('splash');
        }
        for (let i = 0; i < splashDrops.length; i++) {
          const ang = (i / splashDrops.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
          const spd = 2.8 + Math.random() * 5.2;
          const sd = splashDrops[i];
          sd.active = true;
          sd.life = 0;
          sd.maxLife = 0.8 + Math.random() * 0.55;
          sd.vx = Math.cos(ang) * spd;
          sd.vy = 4.6 + Math.random() * 5.8;
          sd.vz = Math.sin(ang) * spd;
          sd.mesh.position.set(0, 0.1, 0);
          sd.mesh.scale.setScalar(0.8 + Math.random() * 1.3);
        }
      }

      // Dynamic chase camera diving toward the splash impact!
      const dp = THREE.MathUtils.smoothstep(tDrop, 0, 1.55);
      const impactShake = splashTriggered && splashAge < 0.45 ? (1 - splashAge / 0.45) * 0.35 : 0;
      camera.position.set(
        THREE.MathUtils.lerp(7.2, _sheaveWorld.x + 1.6, dp) + (Math.random() - 0.5) * impactShake,
        THREE.MathUtils.lerp(4.9, 1.4, dp) + (Math.random() - 0.5) * impactShake,
        THREE.MathUtils.lerp(-3.5, _sheaveWorld.z + 5.6, dp),
      );
      camera.lookAt(_sheaveWorld.x, Math.max(-2.5, subY), _sheaveWorld.z);

      outFogColor.copy(skyHorizon).lerp(new THREE.Color(0x093b52), Math.max(0, dp - 0.55) * 1.4);
      outFogDensity.val = isStormy ? 0.02 : 0.013;
      outRipple.val = splashTriggered ? Math.max(0, 0.45 - splashAge * 0.35) : 0;
      outBlur.val = Math.min(0.65, tDrop * 0.42);
    } else {
      // PHASE 3: Submerging beneath surface! Volumetric god-rays & caustics lead into the abyss!
      outPhaseLabel.val = 'Sumergiéndose hacia la Fosa Abisal…';
      if (!firedSfx.submerge) {
        firedSfx.submerge = true;
        onSfxEvent('submerge');
      }
      const sp = THREE.MathUtils.smoothstep(launchT, 3.95, LAUNCH_DURATION_SEC);
      shipGroup.visible = sp < 0.72;
      subExternal.visible = false;
      cableMesh.visible = false;
      hookGroup.visible = false;
      if (rainPoints) rainPoints.visible = false;

      // Underwater camera glides smoothly from surface meniscus down into cockpit origin (0,0,0)
      camera.position.set(
        0,
        THREE.MathUtils.lerp(1.5, 0, sp),
        THREE.MathUtils.lerp(-0.4, 0, sp),
      );
      camera.rotation.set(THREE.MathUtils.lerp(-0.18, 0, sp), 0, 0);

      // Show overhead sunlit ocean meniscus + shimmering god-rays descending!
      underwaterSurfaceMesh.visible = true;
      underwaterSurfaceMesh.position.y = THREE.MathUtils.lerp(1.8, 12.5, sp);
      underwaterSurfaceMat.uniforms.uOpacity.value = Math.max(0, 1 - sp * 0.42);

      surfaceRays.visible = quality.enableVolumetrics;
      surfaceRays.position.y = THREE.MathUtils.lerp(2.5, 9.5, sp);

      oceanMat.uniforms.uOpacity.value = Math.max(0, 0.9 - sp * 0.9);
      oceanMesh.visible = sp < 0.85;
      skyDome.visible = sp < 0.55;

      outFogColor.set(0x0b4b63).lerp(new THREE.Color(0x06151f), sp);
      outFogDensity.val = THREE.MathUtils.lerp(0.018, 0.024, sp);
      outRipple.val = (1 - sp) * 0.85;
      outBlur.val = (1 - sp) * 0.45;
    }

    // Animate splash spray droplets & ring wave
    if (splashTriggered) {
      splashAge += dt;
      for (const sd of splashDrops) {
        if (!sd.active) continue;
        sd.life += dt;
        sd.vy -= 14.2 * dt;
        sd.mesh.position.x += sd.vx * dt;
        sd.mesh.position.y += sd.vy * dt;
        sd.mesh.position.z += sd.vz * dt;
        sd.mesh.scale.setScalar(Math.max(0.05, 1.3 - sd.life * 0.85));
        if (sd.life >= sd.maxLife || sd.mesh.position.y < -0.5) {
          sd.active = false;
          sd.mesh.visible = false;
        }
      }
      const ringProg = Math.min(1, splashAge / 1.45);
      splashRing1.scale.setScalar(1 + ringProg * 6.5);
      ringMat.opacity = (1 - ringProg) * 0.85;
      if (ringProg >= 1) splashGroup.visible = false;
    }
  };

  const setDepthFade = (fade: number, elapsed: number) => {
    // fade: 1 = shallow twilight (80m), 0 = dark midwater (380m+)
    const clamped = Math.max(0, Math.min(1, fade));
    shipGroup.visible = false;
    oceanMesh.visible = false;
    skyDome.visible = false;
    subExternal.visible = false;
    cableMesh.visible = false;
    hookGroup.visible = false;
    splashGroup.visible = false;
    if (rainPoints) rainPoints.visible = false;
    sunLight.intensity = clamped * 0.85;

    underwaterSurfaceMesh.visible = clamped > 0.04;
    underwaterSurfaceMesh.position.y = 12.5 + (1 - clamped) * 14;
    underwaterSurfaceMat.uniforms.uTime.value = elapsed;
    underwaterSurfaceMat.uniforms.uOpacity.value = clamped * 0.65;

    surfaceRays.visible = quality.enableVolumetrics && clamped > 0.04;
    surfaceRays.position.y = 9.5 + (1 - clamped) * 8;
    for (const rm of rayMaterials) {
      rm.uniforms.uTime.value = elapsed;
      rm.uniforms.uOpacity.value = clamped * (isNight ? 0.09 : 0.19);
    }
  };

  return {
    root,
    oceanMesh,
    oceanMat,
    underwaterSurfaceMesh,
    underwaterSurfaceMat,
    skyDome,
    skyMat,
    shipGroup,
    craneArmPivot,
    cableMesh,
    hookGroup,
    subExternal,
    beaconLight,
    beaconBulb,
    sunLight,
    rainPoints,
    splashGroup,
    surfaceRays,
    update,
    setDepthFade,
  };
}
