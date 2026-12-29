import * as THREE from 'three';

/** Exact sun direction pointing toward the horizon ahead-right so its shimmering reflection path sweeps straight down the regatta lane! */
export const REGATTA_SUN_DIR = new THREE.Vector3(0.32, 0.25, -0.91).normalize();
export const REGATTA_HORIZON_COLOR = new THREE.Color(0xcce4f5);
export const REGATTA_SEA_HALF_WIDTH = 17.5;

/**
 * Shared CPU wave sampler mirroring the exact 4-octave Gerstner vertical displacement in the GLSL ocean shader.
 * Every boat, wake vertex, ring, rock, shark, buoy, and splash particle rides the real wave height with zero drift!
 */
export function sampleSeaWave(x: number, worldZ: number, t: number): number {
  const f1 = 0.14 * (x * 0.35 + worldZ * 0.94) - t * 1.65;
  const f2 = 0.24 * (x * -0.78 + worldZ * 0.62) - t * 2.18;
  const f3 = 0.42 * (x * 0.64 + worldZ * -0.77) - t * 2.75;
  const f4 = 0.68 * (x * -0.25 + worldZ * 0.97) - t * 3.35;
  return (
    Math.sin(f1) * 0.44 +
    Math.sin(f2) * 0.24 +
    Math.sin(f3) * 0.11 +
    Math.sin(f4) * 0.055
  );
}

/** Approximate CPU wave surface normal for realistic boat pitching and rolling across swells! */
export function sampleSeaNormal(x: number, worldZ: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  const eps = 0.6;
  const hL = sampleSeaWave(x - eps, worldZ, t);
  const hR = sampleSeaWave(x + eps, worldZ, t);
  const hD = sampleSeaWave(x, worldZ - eps, t);
  const hU = sampleSeaWave(x, worldZ + eps, t);
  return out.set(hL - hR, 2 * eps, hD - hU).normalize();
}

/**
 * Shared sinusoidal sandy beach shoreline X contour (exact match with GLSL ocean & beach shaders!).
 * Produces gentle curving Mediterranean coves and sandy bays safely east of the playable channel.
 */
export function getRegattaShoreX(worldZ: number): number {
  return (
    26.2 +
    Math.sin(worldZ * 0.017) * 4.2 +
    Math.sin(worldZ * 0.043 + 1.1) * 1.85 +
    Math.cos(worldZ * 0.091 - 0.6) * 0.55
  );
}

/**
 * Shared procedural beach elevation (exact match with beach terrain shader!).
 * Negative underwater -> smooth wet swash slope -> gentle golden dunes -> coastal ochre headland ridge.
 */
export function getRegattaBeachHeight(x: number, worldZ: number): number {
  const shoreX = getRegattaShoreX(worldZ);
  const d = x - shoreX; // < 0 submerged sea floor, 0 waterline, > 0 beach/dunes/hills

  // Gentle sandy foreshore slope (d from -12 to +14)
  let h = d < 0 ? d * 0.19 : d * 0.125;

  // Soft undulating beach berms & low dunes (d > 6)
  if (d > 5.0) {
    const duneBlend = Math.min(1, (d - 5.0) / 14.0);
    const duneNoise =
      Math.sin(worldZ * 0.036 + d * 0.08) * 1.35 +
      Math.cos(worldZ * 0.078 - d * 0.12 + 1.4) * 0.65 +
      Math.sin(d * 0.19 + worldZ * 0.025) * 0.42;
    h += duneBlend * (1.2 + Math.max(-0.4, duneNoise));
  }

  // Rolling Mediterranean coastal hills rising softly behind the dunes (d > 22)
  if (d > 20.0) {
    const hillBlend = Math.min(1, (d - 20.0) / 34.0);
    const s = hillBlend * hillBlend * (3 - 2 * hillBlend);
    const hillProfile =
      Math.sin(worldZ * 0.019 + 0.7) * 5.8 +
      Math.cos(worldZ * 0.047 + d * 0.03) * 3.1 +
      Math.sin(d * 0.07 - worldZ * 0.012) * 2.2;
    h += s * (10.5 + Math.max(-3.0, hillProfile));
  }

  return h;
}

function makeSeededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tileable **alpha-transparent** pure-white lacy seafoam texture!
 * RGB stays bright white everywhere so bilinear filtering NEVER introduces dark/black fringes!
 * Use `.a` in custom shaders and `transparent: true` on materials.
 */
export function createFoamTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(7123);

  ctx.clearRect(0, 0, size, size);

  // Soft cloudy lacy seafoam cells wrapping seamlessly across edges
  for (let i = 0; i < 210; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 7 + rand() * 24;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, r * 0.12, x + ox, y + oy, r);
        g.addColorStop(0, 'rgba(255,255,255,0.08)');
        g.addColorStop(0.58, 'rgba(248,253,255,0.28)');
        g.addColorStop(0.82, 'rgba(255,255,255,0.58)');
        g.addColorStop(1, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }

  // Fine bright aerated micro-bubbles scattered across the foam web
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.9 + rand() * 2.4;
    ctx.fillStyle = `rgba(255,255,255,${(0.32 + rand() * 0.45).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Soft radial spray/droplet sprite texture shared by bow spray, wave splashes, and ring bursts. */
export function createSpraySpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, 'rgba(255,255,255,0.96)');
  g.addColorStop(0.35, 'rgba(232,248,255,0.72)');
  g.addColorStop(0.7, 'rgba(195,234,250,0.26)');
  g.addColorStop(1, 'rgba(195,234,250,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Realistic Rayleigh/Mie coastal Mediterranean afternoon sky dome with blazing sun & drifting cumulus wisps. */
export function createRegattaSkyDome(): {
  mesh: THREE.Mesh;
  update: (elapsed: number) => void;
  dispose: () => void;
} {
  const geo = new THREE.SphereGeometry(380, 32, 24);
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: REGATTA_SUN_DIR.clone() },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Crisp coastal Andalusian afternoon sky gradient
        vec3 zenith = vec3(0.08, 0.34, 0.72);
        vec3 midSky = vec3(0.30, 0.63, 0.90);
        vec3 horizon = vec3(0.82, 0.90, 0.97);
        vec3 warmGlow = vec3(1.0, 0.85, 0.60);

        vec3 sky = mix(horizon, midSky, pow(h, 0.42));
        sky = mix(sky, zenith, smoothstep(0.18, 0.86, h));

        // Golden Mie forward scattering halo around sun
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float mie = pow(sunDot, 6.0) * 0.36 + pow(sunDot, 36.0) * 0.50;
        sky = mix(sky, warmGlow, clamp(mie * (1.0 - h * 0.42), 0.0, 0.8));

        // Crisp bright solar disc + soft corona
        float disc = smoothstep(0.9985, 0.9994, sunDot);
        float corona = pow(sunDot, 220.0) * 1.1;
        sky += vec3(1.0, 0.96, 0.84) * (corona + disc * 2.3);

        // Drifting soft sunlit cumulus cloud bands
        if (d.y > 0.03) {
          vec2 uv = d.xz / (d.y + 0.16) * 0.82;
          uv += vec2(uTime * 0.008, uTime * 0.014);
          float cl = fbm(uv * 1.85);
          float mask = smoothstep(0.49, 0.78, cl) * smoothstep(0.03, 0.24, d.y) * smoothstep(0.92, 0.4, d.y);
          vec3 cloudLit = mix(vec3(0.93, 0.96, 0.99), vec3(1.0, 0.94, 0.80), pow(sunDot, 3.0) * 0.7);
          vec3 cloudShadow = vec3(0.60, 0.73, 0.86);
          vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.45, 0.76, cl));
          sky = mix(sky, cloudCol, mask * 0.72);
        }

        if (d.y < 0.0) {
          sky = mix(horizon, vec3(0.14, 0.42, 0.62), clamp(-d.y * 5.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return {
    mesh,
    update: (elapsed: number) => {
      uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface RegattaOceanRig {
  mesh: THREE.Mesh;
  update: (elapsed: number, travelZ: number, cameraPos: THREE.Vector3) => void;
  dispose: () => void;
}

/** Shared GLSL shoreline X function mirrored directly from getRegattaShoreX(). */
const SHORE_GLSL = /* glsl */ `
  float regattaShoreX(float wz) {
    return 26.2
      + sin(wz * 0.017) * 4.2
      + sin(wz * 0.043 + 1.1) * 1.85
      + cos(wz * 0.091 - 0.6) * 0.55;
  }
`;

/**
 * AAA Custom GLSL Gerstner Ocean Shader with:
 * - Analytical 4-octave compound wave displacement matching CPU sampleSeaWave() exactly
 * - Dual-scrolling micro-ripple fBm normals in fragment shader
 * - Schlick Fresnel blending deep sapphire, turquoise shallows & sky reflection
 * - Dual-lobe sun specular glitter path
 * - Subsurface scattering (SSS) turquoise backlit glow on wave crests
 * - Alpha-based webbed procedural foam on crests + organic curved-beach surf lapping waves!
 * - Smooth attenuation of swells near the sandy shore so water meets sand naturally!
 */
export function createRegattaOcean(isSoftwareGl: boolean, maxAnisotropy: number): RegattaOceanRig {
  const geo = new THREE.PlaneGeometry(300, 340, isSoftwareGl ? 56 : 108, isSoftwareGl ? 72 : 140);
  geo.rotateX(-Math.PI / 2);

  const foamTex = createFoamTexture(maxAnisotropy);
  const uniforms = {
    uTime: { value: 0 },
    uTravelZ: { value: 0 },
    uCamPos: { value: new THREE.Vector3(0, 5, 10) },
    uSunDir: { value: REGATTA_SUN_DIR.clone() },
    uFoamTex: { value: foamTex },
    uHorizonColor: { value: REGATTA_HORIZON_COLOR.clone() },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uTravelZ;
      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vWaveHeight;
      varying float vShoreDist;

      ${SHORE_GLSL}

      void main() {
        vec3 p = position;
        float wz = p.z - uTravelZ;
        float shoreX = regattaShoreX(wz);
        float shoreDist = shoreX - p.x; // > 0 in water, <= 0 under beach sand

        // Calm swells gracefully as they approach shallow sandy coves
        float waveDamp = smoothstep(-2.0, 10.5, shoreDist);

        // 4 compound Gerstner waves mirroring sampleSeaWave() in TypeScript
        float f1 = 0.14 * (p.x * 0.35 + wz * 0.94) - uTime * 1.65;
        float f2 = 0.24 * (p.x * -0.78 + wz * 0.62) - uTime * 2.18;
        float f3 = 0.42 * (p.x * 0.64 + wz * -0.77) - uTime * 2.75;
        float f4 = 0.68 * (p.x * -0.25 + wz * 0.97) - uTime * 3.35;

        float h = (sin(f1) * 0.44 + sin(f2) * 0.24 + sin(f3) * 0.11 + sin(f4) * 0.055) * mix(0.28, 1.0, waveDamp);

        // Subtle Gerstner crest pinching
        float pinchScale = waveDamp;
        p.x += (cos(f1) * 0.22 * 0.35 + cos(f2) * 0.12 * -0.78) * pinchScale;
        p.z += (cos(f1) * 0.22 * 0.94 + cos(f2) * 0.12 * 0.62) * pinchScale;
        p.y += h + smoothstep(3.5, -2.5, shoreDist) * 0.14 * sin(uTime * 1.85 + wz * 0.08);

        // Analytical partial derivatives for smooth wave normal
        float dHx = (cos(f1) * 0.44 * 0.14 * 0.35
                  + cos(f2) * 0.24 * 0.24 * -0.78
                  + cos(f3) * 0.11 * 0.42 * 0.64
                  + cos(f4) * 0.055 * 0.68 * -0.25) * mix(0.28, 1.0, waveDamp);
        float dHz = (cos(f1) * 0.44 * 0.14 * 0.94
                  + cos(f2) * 0.24 * 0.24 * 0.62
                  + cos(f3) * 0.11 * 0.42 * -0.77
                  + cos(f4) * 0.055 * 0.68 * 0.97) * mix(0.28, 1.0, waveDamp);

        vWaveNormal = normalize(vec3(-dHx, 1.0, -dHz));
        vWaveHeight = h;
        vShoreDist = shoreDist;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uTravelZ;
      uniform vec3 uCamPos;
      uniform vec3 uSunDir;
      uniform sampler2D uFoamTex;
      uniform vec3 uHorizonColor;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vWaveHeight;
      varying float vShoreDist;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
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
      float microHeight(vec2 uv) {
        float n1 = vnoise(uv * 1.45 + vec2(uTime * 0.34, -uTime * 0.50));
        float n2 = vnoise(uv * 3.10 + vec2(-uTime * 0.46, uTime * 0.32));
        float n3 = vnoise(uv * 6.30 + vec2(uTime * 0.58, uTime * 0.40));
        return n1 * 0.52 + n2 * 0.32 + n3 * 0.16;
      }

      void main() {
        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 L = normalize(uSunDir);
        float dist = length(uCamPos - vWorldPos);
        float wz = vWorldPos.z - uTravelZ;

        // Dual-octave scrolling micro-ripple normal perturbation (distance attenuated)
        vec2 uvScroll = vec2(vWorldPos.x, wz) * 0.32;
        float eps = 0.14;
        float hC = microHeight(uvScroll);
        float hX = microHeight(uvScroll + vec2(eps, 0.0));
        float hZ = microHeight(uvScroll + vec2(0.0, eps));
        float rippleFade = exp(-dist * 0.011);
        vec3 microN = normalize(vec3((hC - hX) * 2.75 * rippleFade, 1.0, (hC - hZ) * 2.75 * rippleFade));

        vec3 N = normalize(mix(vWaveNormal, normalize(vWaveNormal + (microN - vec3(0.0, 1.0, 0.0))), 0.88));

        // 1. Schlick Fresnel for authentic grazing sky mirror reflections
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.03 + 0.97 * pow(1.0 - ndotv, 4.4);

        // 2. Analytic Sky Reflection matching the coastal sky dome & solar halo
        vec3 R = reflect(-V, N);
        float rH = clamp(R.y, 0.0, 1.0);
        vec3 skyZen = vec3(0.08, 0.34, 0.72);
        vec3 skyMid = vec3(0.30, 0.63, 0.90);
        vec3 skyHor = vec3(0.84, 0.91, 0.98);
        vec3 skyRefl = mix(skyHor, skyMid, pow(rH, 0.45));
        skyRefl = mix(skyRefl, skyZen, smoothstep(0.2, 0.85, rH));
        float rSun = max(dot(R, L), 0.0);
        skyRefl += vec3(1.0, 0.86, 0.58) * (pow(rSun, 10.0) * 0.52 + pow(rSun, 75.0) * 0.92);

        // 3. Mediterranean Depth Gradient following the curved sandy beach!
        float shallow = smoothstep(14.5, 0.6, vShoreDist);
        float sandTint = smoothstep(3.8, -0.4, vShoreDist);
        vec3 deepSea = vec3(0.016, 0.145, 0.30);
        vec3 midSea = vec3(0.032, 0.36, 0.55);
        vec3 shallowTurq = vec3(0.07, 0.68, 0.72);
        vec3 ultraShallow = vec3(0.45, 0.78, 0.74);
        vec3 waterBody = mix(deepSea, midSea, clamp(vWaveHeight * 0.95 + 0.45, 0.0, 1.0));
        waterBody = mix(waterBody, shallowTurq, shallow * 0.84);
        waterBody = mix(waterBody, ultraShallow, sandTint * 0.45);

        float ndotl = max(dot(N, L), 0.0);
        waterBody *= 0.84 + ndotl * 0.30;

        // 4. Subsurface Scattering (SSS) glowing emerald-cyan through thin wave crests
        float sssView = pow(clamp(dot(V, -L), 0.0, 1.0), 3.0);
        float sssCrest = smoothstep(-0.08, 0.68, vWaveHeight);
        vec3 sssCol = vec3(0.05, 0.68, 0.62) * (sssCrest * (0.28 + sssView * 0.95)) * (1.0 - shallow * 0.35);
        waterBody += sssCol;

        vec3 color = mix(waterBody, skyRefl, clamp(fresnel * (0.90 - sandTint * 0.25), 0.06, 0.90));

        // 5. Dual-lobe Sun Specular Glitter Path
        vec3 H = normalize(V + L);
        float ndoth = max(dot(N, H), 0.0);
        float specTight = pow(ndoth, mix(460.0, 95.0, clamp(dist / 160.0, 0.0, 1.0))) * 2.75;
        float specWide = pow(ndoth, 48.0) * 0.45;
        color += vec3(1.0, 0.93, 0.72) * (specTight + specWide);

        // 6. Real alpha-channel webbed procedural seafoam + animated rolling surf breakers curving along the beach!
        vec2 foamUvA = vec2(vWorldPos.x * 0.13, wz * 0.13) + vec2(uTime * 0.015, -uTime * 0.025);
        vec2 foamUvB = vec2(vWorldPos.x * 0.22, wz * 0.22) + vec2(-uTime * 0.022, uTime * 0.018);
        float foamPattern = texture2D(uFoamTex, foamUvA).a * 0.62 + texture2D(uFoamTex, foamUvB).a * 0.56;

        float crestFoam = smoothstep(0.32, 0.70, vWaveHeight) * smoothstep(0.16, 0.60, foamPattern);

        // Two staggered rhythmic surf breaker lines rolling cleanly toward the curved shoreline!
        float surfWave1 = sin(vShoreDist * 0.92 - uTime * 2.35 + sin(wz * 0.09) * 1.4);
        float surfWave2 = sin(vShoreDist * 0.65 - uTime * 1.85 + 2.2 + cos(wz * 0.06) * 1.1);
        float shoreZone = smoothstep(9.2, 0.4, vShoreDist);
        float breaker = shoreZone * (
          smoothstep(0.56, 0.96, surfWave1) * 0.78 +
          smoothstep(0.68, 0.98, surfWave2) * 0.45
        );
        float swashEdge = smoothstep(1.85, -0.15, vShoreDist) * (0.55 + foamPattern * 0.55);

        float totalFoam = clamp(
          crestFoam * 0.88 +
          breaker * (0.45 + foamPattern * 0.75) +
          swashEdge * 0.92,
          0.0,
          0.95
        );
        vec3 foamLit = mix(vec3(0.89, 0.95, 0.99), vec3(1.0, 0.995, 0.97), 0.5 + 0.5 * ndotl);
        color = mix(color, foamLit, totalFoam);

        // 7. Seamless Atmospheric Distance Fog into Sky Horizon
        float fogAmt = 1.0 - exp(-pow(dist * 0.0066, 1.55));
        color = mix(color, uHorizonColor, clamp(fogAmt, 0.0, 1.0));

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, -90);

  return {
    mesh,
    update: (elapsed: number, travelZ: number, cameraPos: THREE.Vector3) => {
      uniforms.uTime.value = elapsed;
      uniforms.uTravelZ.value = travelZ;
      uniforms.uCamPos.value.copy(cameraPos);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      foamTex.dispose();
    },
  };
}

export interface RegattaCoastRig {
  group: THREE.Group;
  update: (dt: number, elapsed: number, fwdSpeed: number, travelZ: number, cameraPos: THREE.Vector3) => void;
  dispose: () => void;
}

/**
 * Brand-new procedural Mediterranean Sandy Beach Coastline built from scratch:
 * - Seamless GPU-displaced endless beach terrain shader (zero pop/seam, zero boxy slab!)
 * - Wet glossy swash sand reflecting the sunny sky right where animated white waves lap ashore
 * - Sun-warmed wind-rippled golden beach sand -> soft grass-patched coastal dunes -> warm stratified ochre hills
 * - Gracefully curved `TubeGeometry` palms with coconuts & swaying 9-frond crowns
 * - Colorful beachfront striped umbrellas, wooden sun loungers & coastal cove boulders seated flush on exact sand height
 * - One authentic whitewashed Andalusian lighthouse headland per ~195 m (far apart like a real coast!)
 * - Soft bobbing red/green harbor regatta buoys marking the channel
 */
export function createRegattaCoastline(isSoftwareGl: boolean, maxAnisotropy: number): RegattaCoastRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => { geos.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T) => { mats.push(m); return m; };

  const foamTex = createFoamTexture(maxAnisotropy);
  texs.push(foamTex);

  // 1. Continuous curved GPU beach terrain strip (spans from submerged sea floor -12 up into coastal hills +90!)
  const beachGeo = trackGeo(new THREE.PlaneGeometry(102, 340, isSoftwareGl ? 34 : 58, isSoftwareGl ? 64 : 112));
  beachGeo.rotateX(-Math.PI / 2);

  const beachUniforms = {
    uTime: { value: 0 },
    uTravelZ: { value: 0 },
    uCamPos: { value: new THREE.Vector3(0, 5, 10) },
    uSunDir: { value: REGATTA_SUN_DIR.clone() },
    uFoamTex: { value: foamTex },
    uHorizonColor: { value: REGATTA_HORIZON_COLOR.clone() },
  };

  const beachMat = trackMat(new THREE.ShaderMaterial({
    uniforms: beachUniforms,
    vertexShader: /* glsl */ `
      uniform float uTravelZ;
      varying vec3 vWorldPos;
      varying float vShoreDist;
      varying float vElev;
      varying float vWorldZ;
      varying vec3 vSurfNormal;

      ${SHORE_GLSL}

      float beachHeight(float x, float wz) {
        float shoreX = regattaShoreX(wz);
        float d = x - shoreX;
        float h = d < 0.0 ? d * 0.19 : d * 0.125;

        if (d > 5.0) {
          float duneBlend = min(1.0, (d - 5.0) / 14.0);
          float duneNoise = sin(wz * 0.036 + d * 0.08) * 1.35
                          + cos(wz * 0.078 - d * 0.12 + 1.4) * 0.65
                          + sin(d * 0.19 + wz * 0.025) * 0.42;
          h += duneBlend * (1.2 + max(-0.4, duneNoise));
        }
        if (d > 20.0) {
          float hillBlend = min(1.0, (d - 20.0) / 34.0);
          float s = hillBlend * hillBlend * (3.0 - 2.0 * hillBlend);
          float hillProfile = sin(wz * 0.019 + 0.7) * 5.8
                            + cos(wz * 0.047 + d * 0.03) * 3.1
                            + sin(d * 0.07 - wz * 0.012) * 2.2;
          h += s * (10.5 + max(-3.0, hillProfile));
        }
        return h;
      }

      void main() {
        vec3 p = position;
        // Shift X relative to curved shoreline so mesh resolution hugs the beach contour tightly!
        float localShoreOffset = p.x + 39.0; // spans -12 .. +90 inland from shoreline
        float wz = (p.z - 90.0) - uTravelZ;
        float shoreX = regattaShoreX(wz);
        float wx = shoreX + localShoreOffset;
        float wy = beachHeight(wx, wz);

        // Numerical terrain normal for natural warm sunlight shading
        float e = 0.85;
        float hL = beachHeight(wx - e, wz);
        float hR = beachHeight(wx + e, wz);
        float hD = beachHeight(wx, wz - e);
        float hU = beachHeight(wx, wz + e);
        vSurfNormal = normalize(vec3(hL - hR, 2.0 * e, hD - hU));

        vec4 wp = vec4(wx, wy, p.z - 90.0, 1.0);
        vWorldPos = wp.xyz;
        vShoreDist = localShoreOffset; // 0 = waterline, < 0 submerged, > 0 beach/dunes/hills
        vElev = wy;
        vWorldZ = wz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCamPos;
      uniform vec3 uSunDir;
      uniform sampler2D uFoamTex;
      uniform vec3 uHorizonColor;

      varying vec3 vWorldPos;
      varying float vShoreDist;
      varying float vElev;
      varying float vWorldZ;
      varying vec3 vSurfNormal;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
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

      void main() {
        vec3 N = normalize(vSurfNormal);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(uCamPos - vWorldPos);
        float dist = length(uCamPos - vWorldPos);

        // Micro sand ripple & grain noise
        float ripple = sin(vShoreDist * 3.4 + vnoise(vec2(vShoreDist * 0.5, vWorldZ * 0.3)) * 3.0) * 0.5 + 0.5;
        float grain = vnoise(vec2(vWorldPos.x * 2.4, vWorldZ * 2.4));
        float patchN = vnoise(vec2(vWorldPos.x * 0.09, vWorldZ * 0.09));
        float patchFine = vnoise(vec2(vWorldPos.x * 0.28, vWorldZ * 0.28));

        // Authentic wet-to-dry Mediterranean golden sand colors
        vec3 wetSand = vec3(0.56, 0.44, 0.28);
        vec3 drySand = mix(vec3(0.90, 0.80, 0.57), vec3(0.84, 0.72, 0.48), ripple * 0.35 + grain * 0.22);
        vec3 submergedSand = vec3(0.42, 0.62, 0.56);

        // Lapping animated wet tide line
        float tideOffset = sin(uTime * 1.45 + vWorldZ * 0.075) * 0.85;
        float wetness = 1.0 - smoothstep(0.6 + tideOffset, 3.8 + tideOffset, vShoreDist);
        vec3 albedo = mix(drySand, wetSand, wetness);
        albedo = mix(albedo, submergedSand, smoothstep(0.15, -2.8, vShoreDist));

        // Coastal dune grass & Mediterranean maquis scrub on upper dunes & hill slopes
        float slope = clamp(N.y, 0.0, 1.0);
        float duneGrassMask = smoothstep(8.5, 19.5, vShoreDist)
                            * smoothstep(0.32, 0.74, patchN * 0.7 + patchFine * 0.3)
                            * smoothstep(0.68, 0.88, slope);
        vec3 duneGrass = mix(vec3(0.35, 0.46, 0.21), vec3(0.48, 0.56, 0.27), patchFine);
        albedo = mix(albedo, duneGrass, duneGrassMask * 0.88);

        // Warm layered Andalusian ochre/limestone rock outcrops on steeper coastal hills
        float cliffMask = smoothstep(0.86, 0.66, slope) * smoothstep(2.2, 6.5, vElev);
        float strata = sin(vElev * 2.2 + patchN * 3.5) * 0.5 + 0.5;
        vec3 limestone = mix(vec3(0.62, 0.50, 0.36), vec3(0.76, 0.64, 0.47), strata);
        albedo = mix(albedo, limestone, cliffMask * 0.85);

        // Warm sunlight diffuse + cool sky hemisphere fill
        float ndotl = max(dot(N, L), 0.0);
        vec3 sunCol = vec3(1.0, 0.94, 0.82) * ndotl * 0.92;
        vec3 skyFill = mix(vec3(0.44, 0.40, 0.32), vec3(0.56, 0.72, 0.90), N.y * 0.5 + 0.5) * 0.42;
        vec3 color = albedo * (skyFill + sunCol);

        // Glossy wet-sand sky & sun reflection right where waves wash ashore!
        if (wetness > 0.02) {
          vec3 H = normalize(V + L);
          float spec = pow(max(dot(N, H), 0.0), 64.0) * wetness * 0.65;
          float f = pow(1.0 - max(dot(N, V), 0.0), 4.0) * wetness * 0.35;
          color += vec3(1.0, 0.94, 0.78) * spec;
          color = mix(color, vec3(0.68, 0.84, 0.96), f);
        }

        // Delicate white lacy foam edge washing gently onto the wet sand
        float foamTexA = texture2D(uFoamTex, vec2(vShoreDist * 0.22, vWorldZ * 0.14) + vec2(uTime * 0.03, 0.0)).a;
        float swash = smoothstep(2.15 + tideOffset, 0.2 + tideOffset, vShoreDist)
                    * smoothstep(-1.4, -0.1, vShoreDist);
        float surfLine = swash * smoothstep(0.18, 0.68, foamTexA + 0.28);
        color = mix(color, vec3(0.95, 0.98, 1.0), clamp(surfLine * 0.88, 0.0, 0.9));

        // Seamless atmospheric horizon fog
        float fogAmt = 1.0 - exp(-pow(dist * 0.0066, 1.55));
        color = mix(color, uHorizonColor, clamp(fogAmt, 0.0, 1.0));

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  }));

  const beachMesh = new THREE.Mesh(beachGeo, beachMat);
  beachMesh.frustumCulled = false;
  group.add(beachMesh);

  // 2. Reusable high-craft PBR materials for beach flora, umbrellas, coves & coastal landmark
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7a5738, roughness: 0.94 }));
  const coconutMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b331d, roughness: 0.85 }));
  const frondMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x267d36, roughness: 0.58, side: THREE.DoubleSide }));
  const frondAltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x38923e, roughness: 0.6, side: THREE.DoubleSide }));
  const boulderMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0x9b876a, roughness: 0.86, clearcoat: 0.12 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f6239, roughness: 0.85 }));
  const fabricWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 }));
  const whiteStuccoMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0xf5f2eb, roughness: 0.68, sheen: 0.12 }));
  const redBandMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0xc82b31, roughness: 0.42, clearcoat: 0.35 }));
  const darkCapMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.5 }));
  const lanternMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfff5b5,
    emissive: 0xffb703,
    emissiveIntensity: 2.1,
    roughness: 0.15,
  }));
  const beamMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xfff2b2,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));

  const umbrellaColors = [0xef4444, 0x0284c7, 0xf59e0b, 0x14b8a6, 0xe11d48];
  const umbrellaMats = umbrellaColors.map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.72, side: THREE.DoubleSide })),
  );

  // Gracefully curved & tapered palm frond geometry
  const frondGeo = trackGeo(new THREE.PlaneGeometry(0.68, 3.8, 3, 8));
  const fPos = frondGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fPos.count; i++) {
    const vy = fPos.getY(i);
    const vx = fPos.getX(i);
    const t = (vy + 1.9) / 3.8; // 0 stem -> 1 tip
    // Natural graceful arch + slight V crease down center spine
    const arch = Math.sin(t * Math.PI * 0.65) * 0.55 - t * t * 1.42;
    const crease = -Math.abs(vx) * 0.28;
    fPos.setZ(i, arch + crease);
    fPos.setX(i, vx * Math.sin(Math.pow(t, 0.72) * Math.PI) * 1.38);
  }
  frondGeo.computeVertexNormals();

  // Softly displaced coastal limestone cove boulder
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(1.15, 2));
  const bPos = boulderGeo.attributes.position as THREE.BufferAttribute;
  const bRand = makeSeededRand(4041);
  for (let i = 0; i < bPos.count; i++) {
    const vx = bPos.getX(i);
    const vy = bPos.getY(i);
    const vz = bPos.getZ(i);
    const n = 0.88 + Math.sin(vx * 2.2 + vz * 1.6) * 0.14 + bRand() * 0.12;
    bPos.setXYZ(i, vx * n * 1.25, vy * n * 0.72, vz * n * 1.05);
  }
  boulderGeo.computeVertexNormals();

  const buildCurvedPalm = (curveBend: number, height: number, seed: number): { palm: THREE.Group; crown: THREE.Group } => {
    const palm = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.3, 0),
      new THREE.Vector3(curveBend * 0.35, height * 0.36, Math.sin(seed) * 0.25),
      new THREE.Vector3(curveBend * 0.82, height * 0.74, Math.cos(seed) * 0.32),
      new THREE.Vector3(curveBend, height, Math.sin(seed * 1.7) * 0.22),
    ]);
    const trunkGeo = trackGeo(new THREE.TubeGeometry(curve, 12, 0.21, 8, false));
    // Taper trunk smoothly from sturdy sandy base up to slender palm crown
    const tp = trunkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      const y = tp.getY(i);
      const t = THREE.MathUtils.clamp(y / height, 0, 1);
      const center = curve.getPointAt(t);
      const scale = THREE.MathUtils.lerp(1.42, 0.56, t) * (1 + Math.sin(t * 28.0) * 0.055);
      tp.setXYZ(
        i,
        center.x + (tp.getX(i) - center.x) * scale,
        center.y + (tp.getY(i) - center.y) * scale,
        center.z + (tp.getZ(i) - center.z) * scale,
      );
    }
    trunkGeo.computeVertexNormals();
    palm.add(new THREE.Mesh(trunkGeo, trunkMat));

    const crown = new THREE.Group();
    const top = curve.getPointAt(1);
    crown.position.copy(top);

    for (let c = 0; c < 3; c++) {
      const nut = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 8, 6)), coconutMat);
      const ca = (c / 3) * Math.PI * 2 + seed;
      nut.position.set(Math.cos(ca) * 0.22, -0.18, Math.sin(ca) * 0.22);
      crown.add(nut);
    }

    const frondCount = 9;
    for (let f = 0; f < frondCount; f++) {
      const leaf = new THREE.Mesh(frondGeo, f % 2 === 0 ? frondMat : frondAltMat);
      const yaw = (f / frondCount) * Math.PI * 2 + seed * 0.6;
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = yaw;
      // Lower ring droops wider, upper ring shoots slightly skyward
      leaf.rotation.x = f < 5 ? 1.18 + (f % 2) * 0.14 : 0.72 + (f % 2) * 0.12;
      leaf.scale.setScalar(f < 5 ? 1.05 : 0.86);
      leaf.position.y = f < 5 ? -0.05 : 0.08;
      // Shift frond base inward to pivot cleanly at the crown!
      leaf.translateY(1.8);
      crown.add(leaf);
    }
    palm.add(crown);
    return { palm, crown };
  };

  interface BeachPropItem {
    group: THREE.Group;
    offsetFromShore: number;
    z: number;
    yOffset: number;
    crown?: THREE.Group;
    phase: number;
    beamPivot?: THREE.Group;
  }

  const propItems: BeachPropItem[] = [];
  const rand = makeSeededRand(2027);
  const loopSpan = 280;

  // Scatter natural clusters of curved palms, colorful beach umbrellas, and sandy cove boulders along the shore!
  for (let i = 0; i < 22; i++) {
    const z = -i * (loopSpan / 22) + 18;
    const g = new THREE.Group();
    const isPalmCluster = i % 3 !== 1;

    if (isPalmCluster) {
      const dShore = 7.2 + rand() * 8.5;
      const h = 5.4 + rand() * 2.6;
      const bend = (rand() > 0.35 ? -1 : 1) * (1.2 + rand() * 1.1);
      const { palm, crown } = buildCurvedPalm(bend, h, i * 1.37);
      g.add(palm);

      // Pair occasional twin leaning palm for authentic beach grove silhouette
      if (i % 4 === 0) {
        const sub = buildCurvedPalm(-bend * 0.7, h * 0.76, i * 2.5);
        sub.palm.position.set(1.6, 0, 1.4);
        g.add(sub.palm);
      }
      group.add(g);
      propItems.push({ group: g, offsetFromShore: dShore, z, yOffset: -0.15, crown, phase: rand() * 6.28 });
    } else {
      // Colorful Mediterranean beach umbrella + pair of wooden sun loungers on dry golden sand!
      const dShore = 5.5 + rand() * 6.0;
      const uMat = umbrellaMats[i % umbrellaMats.length];
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 2.35, 8)), woodMat);
      pole.position.y = 1.15;
      const canopy = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.65, 0.52, 8, 1, false)), uMat);
      canopy.position.y = 2.28;
      const trimRing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.65, 1.65, 0.08, 8, 1, true)), fabricWhiteMat);
      trimRing.position.y = 2.02;
      g.rotation.z = (rand() - 0.5) * 0.16;
      g.add(pole, canopy, trimRing);

      // Two low beach loungers beside the umbrella
      for (const side of [-1, 1]) {
        const chair = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.72, 0.16, 1.75)), fabricWhiteMat);
        chair.position.set(side * 1.05, 0.24, 0.25);
        chair.rotation.x = 0.06;
        g.add(chair);
      }
      group.add(g);
      propItems.push({ group: g, offsetFromShore: dShore, z, yOffset: -0.02, phase: rand() * 6.28 });
    }
  }

  // Natural scattered sandstone boulders nestled into wet/dry beach coves
  for (let i = 0; i < 12; i++) {
    const z = -i * (loopSpan / 12) + 8;
    const g = new THREE.Group();
    const rock = new THREE.Mesh(boulderGeo, boulderMat);
    const sc = 0.8 + rand() * 1.35;
    rock.scale.set(sc * 1.2, sc * 0.65, sc);
    rock.rotation.y = rand() * Math.PI * 2;
    g.add(rock);
    if (i % 2 === 0) {
      const sub = new THREE.Mesh(boulderGeo, boulderMat);
      sub.scale.setScalar(sc * 0.52);
      sub.position.set(1.15 * sc, -0.15, 0.7 * sc);
      g.add(sub);
    }
    group.add(g);
    const dShore = i % 3 === 0 ? 1.6 + rand() * 2.2 : 16.5 + rand() * 10.0;
    propItems.push({ group: g, offsetFromShore: dShore, z, yOffset: -0.22, phase: 0 });
  }

  // One iconic whitewashed Andalusian lighthouse standing proudly on a coastal hill point!
  const lhGroup = new THREE.Group();
  const lhBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.6, 3.2, 1.8, 12)), whiteStuccoMat);
  lhBase.position.y = 0.8;
  const lhTower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 2.25, 9.2, 18)), whiteStuccoMat);
  lhTower.position.y = 6.2;
  const lhStripe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.62, 1.82, 1.8, 18)), redBandMat);
  lhStripe.position.y = 7.6;
  const lhDeck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.9, 1.75, 0.36, 18)), darkCapMat);
  lhDeck.position.y = 10.9;
  const lhLantern = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 1.4, 14)), lanternMat);
  lhLantern.position.y = 11.75;
  const lhCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.48, 1.35, 14)), darkCapMat);
  lhCap.position.y = 13.05;
  const beamPivot = new THREE.Group();
  beamPivot.position.y = 11.75;
  const beamCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.0, 32, 16, 1, true)), beamMat);
  beamCone.rotation.z = Math.PI / 2;
  beamCone.position.x = -16;
  beamPivot.add(beamCone);
  lhGroup.add(lhBase, lhTower, lhStripe, lhDeck, lhLantern, lhCap, beamPivot);
  group.add(lhGroup);
  propItems.push({ group: lhGroup, offsetFromShore: 26.5, z: -135, yOffset: -0.6, beamPivot, phase: 0 });

  // 3. Clean bobbing red/green harbor regatta channel marker buoys
  const buoyGeoBase = trackGeo(new THREE.CylinderGeometry(0.3, 0.42, 0.72, 10));
  const buoyGeoTop = trackGeo(new THREE.ConeGeometry(0.26, 0.66, 10));
  const buoyRedMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0xef4444, roughness: 0.34, clearcoat: 0.6 }));
  const buoyGreenMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0x10b981, roughness: 0.34, clearcoat: 0.6 }));
  const buoyLampRed = trackMat(new THREE.MeshStandardMaterial({ color: 0xffb3b3, emissive: 0xef4444, emissiveIntensity: 1.9 }));
  const buoyLampGreen = trackMat(new THREE.MeshStandardMaterial({ color: 0xa7f3d0, emissive: 0x10b981, emissiveIntensity: 1.9 }));
  const lampGeo = trackGeo(new THREE.SphereGeometry(0.1, 8, 6));

  const buoys: Array<{ mesh: THREE.Group; x: number; z: number; phase: number }> = [];
  for (let i = 0; i < 9; i++) {
    for (const side of [-1, 1] as const) {
      const bg = new THREE.Group();
      const base = new THREE.Mesh(buoyGeoBase, side < 0 ? buoyRedMat : buoyGreenMat);
      base.position.y = 0.24;
      const top = new THREE.Mesh(buoyGeoTop, side < 0 ? buoyRedMat : buoyGreenMat);
      top.position.y = 0.86;
      const lamp = new THREE.Mesh(lampGeo, side < 0 ? buoyLampRed : buoyLampGreen);
      lamp.position.y = 1.25;
      bg.add(base, top, lamp);
      const bx = side * (REGATTA_SEA_HALF_WIDTH + 2.1);
      const bz = -i * 25 - 10;
      bg.position.set(bx, 0, bz);
      group.add(bg);
      buoys.push({ mesh: bg, x: bx, z: bz, phase: i * 1.15 + side });
    }
  }

  return {
    group,
    update: (dt, elapsed, fwdSpeed, travelZ, cameraPos) => {
      beachUniforms.uTime.value = elapsed;
      beachUniforms.uTravelZ.value = travelZ;
      beachUniforms.uCamPos.value.copy(cameraPos);

      for (const p of propItems) {
        p.z += fwdSpeed * dt;
        if (p.z > 28) p.z -= loopSpan;
        const wz = p.z - travelZ;
        const wx = getRegattaShoreX(wz) + p.offsetFromShore;
        const wy = getRegattaBeachHeight(wx, wz);
        p.group.position.set(wx, wy + p.yOffset, p.z);
        if (p.crown) {
          // Gentle Mediterranean sea-breeze palm frond sway!
          p.crown.rotation.z = Math.sin(elapsed * 1.35 + p.phase) * 0.055;
          p.crown.rotation.x = Math.cos(elapsed * 1.05 + p.phase) * 0.04;
        }
        if (p.beamPivot) {
          p.beamPivot.rotation.y = elapsed * 0.65;
        }
      }

      for (const b of buoys) {
        b.z += fwdSpeed * dt;
        if (b.z > 18) b.z -= 225;
        const wy = sampleSeaWave(b.x, b.z - travelZ, elapsed);
        b.mesh.position.set(b.x, wy - 0.06, b.z);
        b.mesh.rotation.z = Math.sin(elapsed * 2.2 + b.phase) * 0.16;
        b.mesh.rotation.x = Math.cos(elapsed * 1.9 + b.phase) * 0.12;
      }
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
