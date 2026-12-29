import * as THREE from 'three';
import type { LightningStrikeEvent } from '../shared/worldWeather.ts';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a soft layered volumetric storm cloud CanvasTexture (no external files)
 */
function buildStormCloudTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);

  const puffs: [number, number, number, number][] = [
    [128, 128, 86, 0.52],
    [82, 134, 62, 0.44],
    [176, 132, 64, 0.46],
    [108, 102, 58, 0.42],
    [152, 104, 56, 0.4],
    [60, 146, 42, 0.28],
    [198, 146, 44, 0.28],
  ];
  for (const [px, py, r, alpha] of puffs) {
    const g = ctx.createRadialGradient(px, py - r * 0.16, r * 0.08, px, py, r);
    g.addColorStop(0, `rgba(176, 190, 212, ${alpha})`);
    g.addColorStop(0.45, `rgba(82, 95, 118, ${alpha * 0.82})`);
    g.addColorStop(0.78, `rgba(38, 46, 62, ${alpha * 0.48})`);
    g.addColorStop(1, 'rgba(26, 32, 46, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an expanding plasma impact glow / corona texture for lightning strikes
 */
function buildGlowSpriteTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.18, 'rgba(205, 232, 255, 0.92)');
  g.addColorStop(0.45, 'rgba(110, 170, 255, 0.48)');
  g.addColorStop(1, 'rgba(56, 120, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a single GPU-driven slanted rain-streak Mesh (1 draw call for 1,000+ raindrops!)
 */
function buildGpuRainMesh(dropCount: number): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const vertsPerDrop = 4;
  const trisPerDrop = 2;
  const positions = new Float32Array(dropCount * vertsPerDrop * 3);
  const cornerUv = new Float32Array(dropCount * vertsPerDrop * 2);
  const seeds = new Float32Array(dropCount * vertsPerDrop * 4);
  const indices = new Uint32Array(dropCount * trisPerDrop * 3);

  const areaW = 92;
  const areaH = 44;
  const rand = mulberry32(42071);

  for (let i = 0; i < dropCount; i++) {
    const ox = (rand() - 0.5) * areaW;
    const oz = (rand() - 0.5) * areaW;
    const phase = rand();
    const speed = 0.8 + rand() * 0.65;
    const lenScale = 0.72 + rand() * 0.7;

    const baseV = i * vertsPerDrop;
    const baseI = i * 6;
    const corners: [number, number][] = [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ];
    for (let c = 0; c < 4; c++) {
      const vi = baseV + c;
      positions[vi * 3] = ox;
      positions[vi * 3 + 1] = phase * areaH;
      positions[vi * 3 + 2] = oz;

      cornerUv[vi * 2] = corners[c][0];
      cornerUv[vi * 2 + 1] = corners[c][1];

      seeds[vi * 4] = phase;
      seeds[vi * 4 + 1] = speed;
      seeds[vi * 4 + 2] = lenScale;
      seeds[vi * 4 + 3] = rand();
    }

    indices[baseI] = baseV;
    indices[baseI + 1] = baseV + 1;
    indices[baseI + 2] = baseV + 2;
    indices[baseI + 3] = baseV;
    indices[baseI + 4] = baseV + 2;
    indices[baseI + 5] = baseV + 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aCorner', new THREE.BufferAttribute(cornerUv, 2));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uRainIntensity: { value: 0 },
      uFlash: { value: 0 },
      uAreaW: { value: areaW },
      uAreaH: { value: areaH },
      uWind: { value: new THREE.Vector2(0.24, 0.08) },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aCorner;
      attribute vec4 aSeed;
      uniform float uTime;
      uniform vec3 uCenter;
      uniform float uAreaW;
      uniform float uAreaH;
      uniform float uRainIntensity;
      uniform vec2 uWind;
      varying float vAlong;
      varying float vAlpha;

      void main() {
        float phase = aSeed.x;
        float speed = aSeed.y;
        float lenScale = aSeed.z;

        // Continuous wrap in local camera-centered box so rain never runs out anywhere on the map
        float fallSpeed = 30.0 * speed;
        float yLocal = mod(position.y - uTime * fallSpeed, uAreaH);
        float xWrap = mod(position.x + uWind.x * uTime * 11.0 - uCenter.x + uAreaW * 0.5, uAreaW) - uAreaW * 0.5;
        float zWrap = mod(position.z + uWind.y * uTime * 11.0 - uCenter.z + uAreaW * 0.5, uAreaW) - uAreaW * 0.5;

        vec3 base = vec3(uCenter.x + xWrap, uCenter.y + yLocal - 8.0, uCenter.z + zWrap);

        // Slanted ribbon direction aligned with wind velocity
        vec3 streakDir = normalize(vec3(uWind.x * 1.15, -1.0, uWind.y * 1.15));
        float streakLen = (1.15 + uRainIntensity * 1.65) * lenScale;
        float halfWidth = 0.032 + uRainIntensity * 0.018;

        // Camera-facing billboard right axis perpendicular to streak
        vec3 toCam = normalize(cameraPosition - base);
        vec3 right = normalize(cross(toCam, streakDir));

        vec3 wp = base + streakDir * (aCorner.y * streakLen) + right * (aCorner.x * halfWidth);

        vAlong = aCorner.y;
        // Fade gently near top/bottom of volume & outside visibility circle
        float distFade = 1.0 - smoothstep(uAreaW * 0.34, uAreaW * 0.49, length(vec2(xWrap, zWrap)));
        float topFade = smoothstep(uAreaH, uAreaH - 5.0, yLocal);
        vAlpha = distFade * topFade * (0.45 + 0.55 * aSeed.w) * uRainIntensity;

        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFlash;
      varying float vAlong;
      varying float vAlpha;

      void main() {
        // Sharp glistening head tapering upward to a delicate tail
        float taper = smoothstep(0.0, 0.25, vAlong) * smoothstep(1.0, 0.65, vAlong);
        float a = taper * vAlpha * 0.58;
        if (a < 0.01) discard;
        vec3 baseCol = vec3(0.76, 0.86, 0.98);
        vec3 flashCol = vec3(0.92, 0.97, 1.0);
        vec3 col = mix(baseCol, flashCol, clamp(uFlash, 0.0, 1.0)) * (1.0 + uFlash * 1.2);
        gl_FragColor = vec4(col, a);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.visible = false;
  return { mesh, material };
}

/**
 * Builds a single GPU-driven ground rain splash-ripple Mesh (1 draw call for 180+ puddle rings!)
 */
function buildGpuSplashMesh(splashCount: number): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const vertsPer = 4;
  const positions = new Float32Array(splashCount * vertsPer * 3);
  const uvs = new Float32Array(splashCount * vertsPer * 2);
  const seeds = new Float32Array(splashCount * vertsPer * 2);
  const indices = new Uint32Array(splashCount * 6);
  const rand = mulberry32(81913);
  const span = 58;

  for (let i = 0; i < splashCount; i++) {
    const ox = (rand() - 0.5) * span;
    const oz = (rand() - 0.5) * span;
    const phase = rand();
    const rate = 1.6 + rand() * 1.1;
    const bv = i * vertsPer;
    const bi = i * 6;
    const cs: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (let c = 0; c < 4; c++) {
      const vi = bv + c;
      positions[vi * 3] = ox;
      positions[vi * 3 + 1] = 0;
      positions[vi * 3 + 2] = oz;
      uvs[vi * 2] = cs[c][0];
      uvs[vi * 2 + 1] = cs[c][1];
      seeds[vi * 2] = phase;
      seeds[vi * 2 + 1] = rate;
    }
    indices[bi] = bv;
    indices[bi + 1] = bv + 1;
    indices[bi + 2] = bv + 2;
    indices[bi + 3] = bv;
    indices[bi + 4] = bv + 2;
    indices[bi + 5] = bv + 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uRainIntensity: { value: 0 },
      uFlash: { value: 0 },
      uSpan: { value: span },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aUv;
      attribute vec2 aSeed;
      uniform float uTime;
      uniform vec3 uCenter;
      uniform float uSpan;
      varying vec2 vUv;
      varying float vLife;
      varying float vFade;

      void main() {
        float life = fract(aSeed.x + uTime * aSeed.y);
        float xWrap = mod(position.x - uCenter.x + uSpan * 0.5, uSpan) - uSpan * 0.5;
        float zWrap = mod(position.z - uCenter.z + uSpan * 0.5, uSpan) - uSpan * 0.5;
        float r = mix(0.08, 0.72, life);
        vec3 wp = vec3(uCenter.x + xWrap + aUv.x * r, uCenter.y + 0.14, uCenter.z + zWrap + aUv.y * r);
        vUv = aUv;
        vLife = life;
        vFade = 1.0 - smoothstep(uSpan * 0.3, uSpan * 0.48, length(vec2(xWrap, zWrap)));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainIntensity;
      uniform float uFlash;
      varying vec2 vUv;
      varying float vLife;
      varying float vFade;

      void main() {
        float d = length(vUv);
        float ring = smoothstep(0.68, 0.84, d) * smoothstep(1.0, 0.86, d);
        float a = ring * (1.0 - vLife) * uRainIntensity * vFade * 0.48;
        if (a < 0.01) discard;
        vec3 col = mix(vec3(0.75, 0.86, 0.98), vec3(1.0, 1.0, 1.0), clamp(uFlash, 0.0, 1.0));
        gl_FragColor = vec4(col, a);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  return { mesh, material };
}

/**
 * Generates an epic multi-branch jagged 3D lightning bolt with glowing halo, forks & ground plasma
 */
function buildLightningBoltGroup(
  seed: number,
  worldX: number,
  groundY: number,
  worldZ: number,
  glowTex: THREE.CanvasTexture,
): { group: THREE.Group; disposables: (THREE.BufferGeometry | THREE.Material)[] } {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];

  const topY = groundY + 115;
  const startX = worldX + (rand() - 0.5) * 28;
  const startZ = worldZ + (rand() - 0.5) * 24;

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x6cb8ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sparkMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xdff0ff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  disposables.push(coreMat, haloMat, sparkMat);

  const buildBranch = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    segs: number,
    jitter: number,
    radiusCore: number,
    radiusHalo: number,
    forkDepth: number,
  ) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(p0, p1, t);
      if (i > 0 && i < segs) {
        const env = Math.sin(t * Math.PI);
        p.x += (rand() - 0.5) * jitter * (0.45 + env * 0.75);
        p.z += (rand() - 0.5) * jitter * (0.45 + env * 0.75);
      }
      pts.push(p);
    }

    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.12);
    const coreGeo = new THREE.TubeGeometry(curve, segs * 2, radiusCore, 5, false);
    const haloGeo = new THREE.TubeGeometry(curve, segs * 2, radiusHalo, 5, false);
    disposables.push(coreGeo, haloGeo);

    group.add(new THREE.Mesh(coreGeo, coreMat));
    group.add(new THREE.Mesh(haloGeo, haloMat));

    // Spawn dramatic sharp secondary/tertiary forks along the main trunk
    if (forkDepth > 0) {
      const forkCount = forkDepth === 2 ? 4 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 2);
      for (let f = 0; f < forkCount; f++) {
        const idx = Math.max(1, Math.min(segs - 2, Math.floor((0.18 + rand() * 0.6) * segs)));
        const origin = pts[idx];
        const dirAngle = rand() * Math.PI * 2;
        const reach = (forkDepth === 2 ? 18 : 9) + rand() * 14;
        const drop = (forkDepth === 2 ? 26 : 13) + rand() * 18;
        const end = new THREE.Vector3(
          origin.x + Math.cos(dirAngle) * reach,
          Math.max(groundY + 4, origin.y - drop),
          origin.z + Math.sin(dirAngle) * reach,
        );
        buildBranch(
          origin,
          end,
          forkDepth === 2 ? 8 : 5,
          forkDepth === 2 ? 5.2 : 2.8,
          radiusCore * 0.52,
          radiusHalo * 0.58,
          forkDepth - 1,
        );
      }
    }
  };

  buildBranch(
    new THREE.Vector3(startX, topY, startZ),
    new THREE.Vector3(worldX, groundY, worldZ),
    15,
    11.5,
    0.42,
    1.35,
    2,
  );

  // Blinding cloud-exit flash sprite & ground strike corona
  const cloudGlow = new THREE.Sprite(sparkMat);
  cloudGlow.position.set(startX, topY - 4, startZ);
  cloudGlow.scale.set(58, 34, 1);
  group.add(cloudGlow);

  const groundGlow = new THREE.Sprite(sparkMat);
  groundGlow.position.set(worldX, groundY + 2.4, worldZ);
  groundGlow.scale.set(22, 18, 1);
  group.add(groundGlow);

  // Expanding electric shockwave ring at impact point
  const ringGeo = new THREE.RingGeometry(1.1, 2.5, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xaad6ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.set(worldX, groundY + 0.35, worldZ);
  ringMesh.name = 'shock-ring';
  disposables.push(ringGeo, ringMat);
  group.add(ringMesh);

  group.userData = { coreMat, haloMat, sparkMat, ringMat, ringMesh };
  return { group, disposables };
}

interface ActiveBolt {
  group: THREE.Group;
  disposables: (THREE.BufferGeometry | THREE.Material)[];
  age: number;
  duration: number;
  intensity: number;
  worldX: number;
  groundY: number;
  worldZ: number;
}

export interface WeatherSystem3D {
  group: THREE.Group;
  triggerLightning: (
    strike: LightningStrikeEvent,
    worldTargetX: number,
    worldTargetZ: number,
    groundY: number,
  ) => void;
  update: (
    dt: number,
    elapsed: number,
    camTargetX: number,
    camTargetY: number,
    camTargetZ: number,
    cloudCover: number,
    rainIntensity: number,
    stormFactor: number,
  ) => { flashIntensity: number };
  dispose: () => void;
}

export function createWeatherSystem3D(isSoftwareGl: boolean): WeatherSystem3D {
  const group = new THREE.Group();
  group.name = 'weather-system-3d';

  const rainDropCount = isSoftwareGl ? 520 : 1280;
  const splashCount = isSoftwareGl ? 90 : 190;

  const rain = buildGpuRainMesh(rainDropCount);
  const splashes = buildGpuSplashMesh(splashCount);
  group.add(rain.mesh, splashes.mesh);

  const cloudTex = buildStormCloudTexture();
  const glowTex = buildGlowSpriteTexture();

  // Drifting low volumetric storm-cloud deck hovering over the town & sierra
  const cloudSprites: {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    ox: number;
    oz: number;
    y: number;
    speed: number;
    baseScale: number;
  }[] = [];
  const cloudCount = isSoftwareGl ? 7 : 12;
  const rand = mulberry32(90210);
  for (let i = 0; i < cloudCount; i++) {
    const mat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const ox = (rand() - 0.5) * 190;
    const oz = (rand() - 0.5) * 190;
    const y = 48 + rand() * 24;
    const baseScale = 64 + rand() * 44;
    sprite.scale.set(baseScale * 1.45, baseScale * 0.62, 1);
    sprite.visible = false;
    group.add(sprite);
    cloudSprites.push({ sprite, mat, ox, oz, y, speed: 2.2 + rand() * 2.6, baseScale });
  }

  // Dedicated dynamic electric-blue lightning flash light (0 intensity when idle!)
  const flashLight = new THREE.PointLight(0xbbe0ff, 0, 190, 1.2);
  flashLight.position.set(0, -200, 0);
  group.add(flashLight);

  const activeBolts: ActiveBolt[] = [];
  const seenStrikeIds = new Set<string>();
  const _cloudTintDark = new THREE.Color(0x526078);
  const _cloudTintFlash = new THREE.Color(0xcce4ff);

  const triggerLightning = (
    strike: LightningStrikeEvent,
    worldTargetX: number,
    worldTargetZ: number,
    groundY: number,
  ) => {
    if (seenStrikeIds.has(strike.id)) return;
    seenStrikeIds.add(strike.id);
    if (seenStrikeIds.size > 32) {
      const oldest = seenStrikeIds.values().next().value;
      if (oldest) seenStrikeIds.delete(oldest);
    }

    const built = buildLightningBoltGroup(
      strike.seed,
      worldTargetX,
      groundY,
      worldTargetZ,
      glowTex,
    );
    group.add(built.group);
    activeBolts.push({
      group: built.group,
      disposables: built.disposables,
      age: 0,
      duration: 0.92,
      intensity: strike.intensity || 1.0,
      worldX: worldTargetX,
      groundY,
      worldZ: worldTargetZ,
    });
  };

  /** Natural double-pulse lightning luminance envelope (0..1.4) */
  const evalBoltPulse = (age: number, duration: number): number => {
    const t = age / duration;
    if (t >= 1) return 0;
    if (t < 0.06) return 1.35 * (t / 0.06); // blinding initial leader strike
    if (t < 0.14) return THREE.MathUtils.lerp(1.35, 0.25, (t - 0.06) / 0.08);
    if (t < 0.22) return THREE.MathUtils.lerp(0.25, 1.15, (t - 0.14) / 0.08); // intense re-strike pulse!
    if (t < 0.34) return THREE.MathUtils.lerp(1.15, 0.48, (t - 0.22) / 0.12);
    const fade = 1 - (t - 0.34) / 0.66;
    const crackle = 0.8 + 0.2 * Math.sin(age * 64);
    return fade * fade * 0.55 * crackle;
  };

  const update = (
    dt: number,
    elapsed: number,
    camTargetX: number,
    camTargetY: number,
    camTargetZ: number,
    cloudCover: number,
    rainIntensity: number,
    _stormFactor: number,
  ): { flashIntensity: number } => {
    // 1. Update active lightning bolts & compute combined strobe flash
    let flashIntensity = 0;
    let strongestBolt: ActiveBolt | null = null;
    for (let i = activeBolts.length - 1; i >= 0; i--) {
      const b = activeBolts[i];
      b.age += dt;
      if (b.age >= b.duration) {
        group.remove(b.group);
        for (const d of b.disposables) d.dispose();
        activeBolts.splice(i, 1);
        continue;
      }
      const p = evalBoltPulse(b.age, b.duration) * b.intensity;
      if (p > flashIntensity) {
        flashIntensity = p;
        strongestBolt = b;
      }
      const ud = b.group.userData as {
        coreMat: THREE.MeshBasicMaterial;
        haloMat: THREE.MeshBasicMaterial;
        sparkMat: THREE.SpriteMaterial;
        ringMat: THREE.MeshBasicMaterial;
        ringMesh: THREE.Mesh;
      };
      const vis = Math.min(1, p);
      ud.coreMat.opacity = vis;
      ud.haloMat.opacity = vis * 0.72;
      ud.sparkMat.opacity = Math.min(1, p * 0.9);
      const ringT = b.age / b.duration;
      ud.ringMesh.scale.setScalar(1 + ringT * 14);
      ud.ringMat.opacity = (1 - ringT) * (1 - ringT) * 0.85;
    }

    if (strongestBolt && flashIntensity > 0.02) {
      flashLight.position.set(strongestBolt.worldX, strongestBolt.groundY + 26, strongestBolt.worldZ);
      flashLight.intensity = flashIntensity * 140;
    } else {
      flashLight.intensity = 0;
    }

    // 2. Toggle & update rain streaks (ZERO draw calls / shader cost when sunny!)
    if (rainIntensity > 0.015) {
      rain.mesh.visible = true;
      rain.material.uniforms.uTime.value = elapsed;
      rain.material.uniforms.uCenter.value.set(camTargetX, camTargetY, camTargetZ);
      rain.material.uniforms.uRainIntensity.value = rainIntensity;
      rain.material.uniforms.uFlash.value = flashIntensity;

      splashes.mesh.visible = true;
      splashes.material.uniforms.uTime.value = elapsed;
      splashes.material.uniforms.uCenter.value.set(camTargetX, camTargetY - 1.2, camTargetZ);
      splashes.material.uniforms.uRainIntensity.value = rainIntensity;
      splashes.material.uniforms.uFlash.value = flashIntensity;
    } else {
      rain.mesh.visible = false;
      splashes.mesh.visible = false;
    }

    // 3. Drifting volumetric low storm clouds (hidden when clear sky!)
    if (cloudCover > 0.08) {
      for (let i = 0; i < cloudSprites.length; i++) {
        const c = cloudSprites[i];
        c.sprite.visible = true;
        const dx = ((((c.ox + elapsed * c.speed) + 110) % 220) + 220) % 220 - 110;
        const dz = ((((c.oz + elapsed * c.speed * 0.35) + 110) % 220) + 220) % 220 - 110;
        c.sprite.position.set(camTargetX + dx, c.y, camTargetZ + dz);
        c.mat.opacity = Math.min(0.68, cloudCover * 0.56);
        if (flashIntensity > 0.02) {
          c.mat.color.copy(_cloudTintDark).lerp(_cloudTintFlash, Math.min(1, flashIntensity * 0.9));
        } else {
          c.mat.color.copy(_cloudTintDark);
        }
      }
    } else {
      for (let i = 0; i < cloudSprites.length; i++) {
        cloudSprites[i].sprite.visible = false;
      }
    }

    return { flashIntensity };
  };

  const dispose = () => {
    for (const b of activeBolts) {
      group.remove(b.group);
      for (const d of b.disposables) d.dispose();
    }
    activeBolts.length = 0;
    rain.mesh.geometry.dispose();
    rain.material.dispose();
    splashes.mesh.geometry.dispose();
    splashes.material.dispose();
    cloudTex.dispose();
    glowTex.dispose();
    for (const c of cloudSprites) c.mat.dispose();
  };

  return { group, triggerLightning, update, dispose };
}
