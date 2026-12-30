import * as THREE from 'three';
import type { AvatarEmoteId } from '../shared/emotes.ts';
import { computeTargetPixelRatio, isTouchMobileDevice } from '../lib/graphics.ts';

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface StudioRendererBundle {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  envMap: THREE.Texture;
  maxAnisotropy: number;
  afterDraw: (cb: () => void, setTimerId: (id: number) => void) => void;
}

/**
 * Generates an outdoor Mediterranean sky/ground PMREM environment map so water,
 * car clearcoat, brass, glass, eyes, and whitewashed plaster reflect natural sky
 * azure above, warm golden sunlight on the horizon, and olive/terracotta bounce below.
 */
function buildAndalusianEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(40, 32, 20);
  const sunDir = new THREE.Vector3(0.55, 0.52, 0.45).normalize();

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: sunDir },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        float down = clamp(-d.y, 0.0, 1.0);

        vec3 zenith = vec3(0.18, 0.42, 0.78);
        vec3 horizon = vec3(0.88, 0.89, 0.86);
        vec3 warmBounce = vec3(0.56, 0.47, 0.34);

        vec3 col = mix(horizon, zenith, pow(up, 0.58));
        col = mix(col, warmBounce, pow(down, 0.65));

        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.92, 0.74) * pow(sunAmt, 16.0) * 1.4;
        col += vec3(1.0, 0.97, 0.88) * pow(sunAmt, 160.0) * 3.2;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(skyMesh);

  // Subtle sunlit warm bounce card & soft cool fill card for richer specular highlights
  const bouncePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(32, 32),
    new THREE.MeshBasicMaterial({ color: 0xb7a078, side: THREE.DoubleSide }),
  );
  bouncePlane.rotation.x = -Math.PI / 2;
  bouncePlane.position.y = -12;
  envScene.add(bouncePlane);

  const rt = pmrem.fromScene(envScene, 0.035);
  skyGeo.dispose();
  skyMat.dispose();
  (bouncePlane.geometry as THREE.BufferGeometry).dispose();
  (bouncePlane.material as THREE.Material).dispose();
  pmrem.dispose();

  return rt.texture;
}

/**
 * Procedural Rayleigh sky dome with warm Mediterranean horizon haze and Mie sun disc.
 */
export function createSkyDome(radius = 245): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 36, 20);
  const sunDir = new THREE.Vector3(0.55, 0.46, 0.44).normalize();
  const moonDir = new THREE.Vector3(-0.55, 0.35, -0.38).normalize();

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir },
      uMoonDir: { value: moonDir },
      uZenithColor: { value: new THREE.Color('#3B7CC4') },
      uMidSkyColor: { value: new THREE.Color('#86BBE8') },
      uHorizonColor: { value: new THREE.Color('#DCE9F2') },
      uGroundColor: { value: new THREE.Color('#C4C1AE') },
      uSunGlowColor: { value: new THREE.Color('#FFE6AD') },
      uCloudTint: { value: new THREE.Color('#FBF8F0') },
      uStarIntensity: { value: 0.0 },
      uMoonIntensity: { value: 0.0 },
      uSunIntensity: { value: 1.0 },
      uTime: { value: 0.0 },
      uCloudCover: { value: 0.0 },
      uStormFactor: { value: 0.0 },
      uLightningFlash: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uCloudTint;
      uniform float uStarIntensity;
      uniform float uMoonIntensity;
      uniform float uSunIntensity;
      uniform float uTime;
      uniform float uCloudCover;
      uniform float uStormFactor;
      uniform float uLightningFlash;
      varying vec3 vWorldDir;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);

        vec3 sky = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uZenithColor, smoothstep(0.22, 0.85, h));
        if (d.y < 0.0) {
          sky = mix(uHorizonColor, uGroundColor, smoothstep(0.0, 0.25, -d.y));
        }

        // Crisp procedural night starfield (fades beneath dense storm clouds)
        float clearFactor = clamp(1.0 - uCloudCover * 1.15, 0.0, 1.0);
        if (uStarIntensity * clearFactor > 0.01 && d.y > 0.04) {
          vec2 sp = d.xz / (d.y + 0.35) * 95.0;
          vec2 cell = floor(sp);
          vec2 local = fract(sp) - 0.5;
          float rnd = hash2(cell);
          if (rnd > 0.962) {
            vec2 jitter = (vec2(hash2(cell + 13.7), hash2(cell + 71.3)) - 0.5) * 0.58;
            float dist = length(local - jitter);
            float core = smoothstep(0.16, 0.02, dist);
            float twinkle = 0.72 + 0.28 * sin(uTime * (1.6 + rnd * 2.4) + rnd * 40.0);
            float horizonFade = smoothstep(0.04, 0.28, d.y);
            vec3 starCol = mix(vec3(0.84, 0.91, 1.0), vec3(1.0, 0.94, 0.82), fract(rnd * 17.3));
            sky += starCol * core * twinkle * horizonFade * uStarIntensity * clearFactor * 1.15;
          }
        }

        // Soft wispy Mediterranean cirrus clouds + heavy overcast storm cumulonimbus deck
        if (d.y > 0.02) {
          vec2 cuv = d.xz / (d.y + 0.18) * 1.45;
          float drift = uTime * mix(0.002, 0.018, uCloudCover);
          float c1 = vnoise(cuv * 1.3 + vec2(2.1 + drift, -0.7 + drift * 0.35));
          float c2 = vnoise(cuv * 2.9 - vec2(1.4 - drift * 0.6, 3.2 - drift * 0.4));
          float c3 = uCloudCover > 0.05 ? vnoise(cuv * 5.6 + vec2(drift * 1.4, -drift * 0.7)) : 0.5;
          float cloudVal = c1 * 0.55 + c2 * 0.30 + c3 * 0.15;

          float lowThresh = mix(0.56, 0.16, uCloudCover);
          float highThresh = mix(0.84, 0.58, uCloudCover);
          float cloud = smoothstep(lowThresh, highThresh, cloudVal);
          cloud *= smoothstep(0.02, 0.18, d.y);

          // Day cumulus vs moody brooding storm-slate bellies with silver-blue rim
          vec3 stormDark = mix(vec3(0.11, 0.14, 0.20), vec3(0.045, 0.06, 0.10), smoothstep(0.4, 0.8, c1));
          vec3 cloudCol = mix(uCloudTint, stormDark, clamp(uCloudCover * 0.72 + uStormFactor * 0.28, 0.0, 1.0));
          // Electric sheet-lightning backlighting inside storm cloud bellies
          if (uLightningFlash > 0.01) {
            float pocket = smoothstep(0.32, 0.76, cloudVal);
            cloudCol += vec3(0.62, 0.78, 1.0) * uLightningFlash * (0.45 + pocket * 1.65);
          }

          float cloudAlpha = cloud * mix(0.28 + 0.16 * uSunIntensity, 0.94, uCloudCover);
          sky = mix(sky, cloudCol, clamp(cloudAlpha, 0.0, 0.96));
        }

        // Global atmospheric sheet flash on lightning bolt strike
        if (uLightningFlash > 0.01) {
          sky += vec3(0.35, 0.48, 0.72) * uLightningFlash * (0.28 + 0.35 * h);
        }

        // Warm Mie sun glow + dynamic sunset horizon scatter + sun disc (attenuated by overcast clouds)
        float sunVis = clamp(1.0 - uCloudCover * 0.85, 0.0, 1.0);
        float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
        sky += uSunGlowColor * pow(sunCos, 6.0) * 0.34 * max(0.08, uSunIntensity) * sunVis;
        sky += mix(uSunGlowColor, vec3(1.0, 0.96, 0.85), 0.5) * pow(sunCos, 72.0) * 0.55 * uSunIntensity * sunVis;
        sky += vec3(1.0, 0.99, 0.94) * smoothstep(0.9982, 0.9995, sunCos) * 1.45 * uSunIntensity * sunVis;

        // Soft glowing moon disc & silver halo at night
        if (uMoonIntensity * sunVis > 0.01) {
          float moonCos = max(dot(d, normalize(uMoonDir)), 0.0);
          sky += vec3(0.45, 0.62, 0.88) * pow(moonCos, 16.0) * 0.18 * uMoonIntensity * sunVis;
          sky += vec3(0.86, 0.92, 1.0) * smoothstep(0.9984, 0.9993, moonCos) * 1.15 * uMoonIntensity * sunVis;
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** Shared soft radial amber texture for streetlamp ground light pools (AdditiveBlending). */
export function createLampGroundPoolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 224, 150, 0.95)');
  grad.addColorStop(0.28, 'rgba(255, 198, 108, 0.55)');
  grad.addColorStop(0.62, 'rgba(255, 166, 68, 0.16)');
  grad.addColorStop(1, 'rgba(255, 140, 40, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStudioRenderer(container: HTMLElement): StudioRendererBundle {
  const isSoftwareGl = detectSoftwareGl();
  const isMobile = isTouchMobileDevice();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.setPixelRatio(computeTargetPixelRatio(isSoftwareGl));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';

  const rect = container.getBoundingClientRect();
  const w = Math.max(240, Math.floor(rect.width || container.clientWidth || 640));
  const h = Math.max(180, Math.floor(rect.height || container.clientHeight || 400));
  renderer.setSize(w, h, false);

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const envMap = buildAndalusianEnvMap(renderer);
  const maxAnisotropy = Math.min(isMobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy() || 1);

  const afterDraw = (cb: () => void, setTimerId: (id: number) => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      setTimerId(window.setTimeout(cb, 80));
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED) {
        setTimerId(window.setTimeout(poll, 5));
      } else {
        if (sync) gl.deleteSync(sync);
        setTimerId(window.setTimeout(cb, 80));
      }
    };
    setTimerId(window.setTimeout(poll, 5));
  };

  return {
    renderer,
    isSoftwareGl,
    envMap,
    maxAnisotropy,
    afterDraw,
  };
}

export interface ProceduralTextures {
  stucco: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  terracotta: THREE.CanvasTexture;
  terracottaBump: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  meadow: THREE.CanvasTexture;
  meadowBump: THREE.CanvasTexture;
  townStone: THREE.CanvasTexture;
  townStoneBump: THREE.CanvasTexture;
  turf: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  questionBlock: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  grassTop: THREE.CanvasTexture;
  soilSide: THREE.CanvasTexture;
  dispose: () => void;
}

// Fast deterministic periodic hash for seamless tileable noise
function periodicHash(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicSmoothNoise(u: number, v: number, period: number, seed: number): number {
  const fx = u * period;
  const fy = v * period;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = periodicHash(ix, iy, period, seed);
  const b = periodicHash(ix + 1, iy, period, seed);
  const c = periodicHash(ix, iy + 1, period, seed);
  const d = periodicHash(ix + 1, iy + 1, period, seed);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicSmoothNoise(u, v, p, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function makeCanvasTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isLinear = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Limewash Andalusian stucco (albedo + tactile micro-plaster bump)
  const stucco = makeCanvasTex(
    256,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const data = img.data;
      for (let y = 0; y < s; y++) {
        const v = y / s;
        for (let x = 0; x < s; x++) {
          const u = x / s;
          const n = periodicFbm(u, v, 6, 4, 17);
          const fine = periodicSmoothNoise(u, v, 48, 91);
          const val = 0.91 + (n - 0.5) * 0.1 + (fine - 0.5) * 0.05;
          const idx = (y * s + x) * 4;
          data[idx] = Math.min(255, Math.max(0, Math.round(252 * val)));
          data[idx + 1] = Math.min(255, Math.max(0, Math.round(246 * val)));
          data[idx + 2] = Math.min(255, Math.max(0, Math.round(236 * val)));
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    maxAnisotropy,
    1.5,
    1.5,
  );

  const stuccoBump = makeCanvasTex(
    256,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const data = img.data;
      for (let y = 0; y < s; y++) {
        const v = y / s;
        for (let x = 0; x < s; x++) {
          const u = x / s;
          const n = periodicFbm(u, v, 10, 4, 29);
          const g = Math.round(Math.min(255, Math.max(0, 128 + (n - 0.5) * 210)));
          const idx = (y * s + x) * 4;
          data[idx] = g;
          data[idx + 1] = g;
          data[idx + 2] = g;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    maxAnisotropy,
    1.5,
    1.5,
    true,
  );

  // 2. Curved Spanish barrel-tile terracotta roof (albedo + cylinder-ridge bump)
  const terracotta = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#5A2414';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 10;
      const rw = s / cols;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const jitter = periodicHash(c, r, 16, 41);
          const baseR = Math.round(186 + (jitter - 0.5) * 34);
          const baseG = Math.round(80 + (jitter - 0.5) * 24);
          const baseB = Math.round(44 + (jitter - 0.5) * 18);
          const x = c * rw;
          const y = r * rh;
          const grad = ctx.createLinearGradient(x, y, x + rw, y);
          grad.addColorStop(0, `rgb(${Math.max(40, baseR - 46)},${Math.max(20, baseG - 28)},${Math.max(12, baseB - 18)})`);
          grad.addColorStop(0.45, `rgb(${Math.min(255, baseR + 20)},${Math.min(255, baseG + 14)},${Math.min(255, baseB + 8)})`);
          grad.addColorStop(1, `rgb(${Math.max(40, baseR - 50)},${Math.max(20, baseG - 32)},${Math.max(12, baseB - 20)})`);
          ctx.fillStyle = grad;
          ctx.fillRect(x + 0.5, y + 1, rw - 1, rh - 1.5);
          // Overlapping course shadow lip at bottom of each barrel tile
          ctx.fillStyle = 'rgba(30,10,5,0.34)';
          ctx.fillRect(x, y + rh - 3.5, rw, 3.5);
          ctx.fillStyle = 'rgba(255,220,185,0.12)';
          ctx.fillRect(x + rw * 0.3, y + 1.5, rw * 0.32, rh - 6);
        }
      }
    },
    maxAnisotropy,
    2,
    2,
  );

  const terracottaBump = makeCanvasTex(
    256,
    (ctx, s) => {
      const rows = 8;
      const cols = 10;
      const rw = s / cols;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * rw;
          const y = r * rh;
          const grad = ctx.createLinearGradient(x, y, x + rw, y);
          grad.addColorStop(0, '#181818');
          grad.addColorStop(0.48, '#F2F2F2');
          grad.addColorStop(1, '#181818');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, rw, rh);
          ctx.fillStyle = '#080808';
          ctx.fillRect(x, y + rh - 3, rw, 3);
        }
      }
    },
    maxAnisotropy,
    2,
    2,
    true,
  );

  // 3. Cobblestone
  const cobble = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#756C5E';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * 16;
        for (let c = -1; c < 9; c++) {
          const j = periodicHash(c + 2, r, 16, 73);
          const x = c * 32 + off;
          const y = r * rh;
          const l = Math.round(196 + (j - 0.5) * 30);
          ctx.fillStyle = `rgb(${l + 8},${l + 2},${l - 10})`;
          ctx.beginPath();
          ctx.roundRect(x + 2, y + 2, 28, rh - 4, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.fillRect(x + 4, y + 3, 24, 3);
        }
      }
    },
    maxAnisotropy,
    18,
    18,
  );

  // 4. Seamless organic fBm Mediterranean meadow grass (ZERO diagonal streaks/aliasing!)
  const meadow = makeCanvasTex(
    512,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const data = img.data;
      for (let y = 0; y < s; y++) {
        const v = y / s;
        for (let x = 0; x < s; x++) {
          const u = x / s;
          const macro = periodicFbm(u, v, 4, 3, 101);
          const mid = periodicFbm(u, v, 12, 3, 211);
          const fine = periodicSmoothNoise(u, v, 56, 307);
          const micro = periodicHash(x, y, 512, 409);

          // Gentle sunlit grass / olive-sage / warm dry earth mottling
          const dry = Math.max(0, Math.min(1, (macro - 0.42) * 1.9));
          let r = 216 + (mid - 0.5) * 36 + dry * 22 + (fine - 0.5) * 18 + (micro - 0.5) * 10;
          let g = 228 + (mid - 0.5) * 28 - dry * 6 + (fine - 0.5) * 16 + (micro - 0.5) * 10;
          let b = 198 + (mid - 0.5) * 24 - dry * 12 + (fine - 0.5) * 12 + (micro - 0.5) * 8;

          const idx = (y * s + x) * 4;
          data[idx] = Math.min(255, Math.max(0, Math.round(r)));
          data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
          data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    maxAnisotropy,
    18,
    14,
  );

  const meadowBump = makeCanvasTex(
    256,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const data = img.data;
      for (let y = 0; y < s; y++) {
        const v = y / s;
        for (let x = 0; x < s; x++) {
          const u = x / s;
          const n = periodicFbm(u, v, 10, 4, 511);
          const fine = periodicHash(x, y, 256, 613);
          const g = Math.round(Math.min(255, Math.max(0, 128 + (n - 0.5) * 160 + (fine - 0.5) * 55)));
          const idx = (y * s + x) * 4;
          data[idx] = g;
          data[idx + 1] = g;
          data[idx + 2] = g;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    maxAnisotropy,
    18,
    14,
    true,
  );

  // 5. Crisp Andalusian fitted limestone flagstones (albedo + mortar-recess bump)
  const townStone = makeCanvasTex(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#6D655A';
      ctx.fillRect(0, 0, s, s);
      const rows = 10;
      const rh = s / rows;
      const palette = ['#CEC6B6', '#C2BAA9', '#D6CEC0', '#B9B1A1', '#C8C0B0', '#CFC8BA'];
      for (let r = 0; r < rows; r++) {
        const rowShift = ((r * 59) % 72) - 36;
        let xCursor = rowShift;
        let colIdx = 0;
        while (xCursor < s + 72) {
          const slabW = 54 + ((r * 23 + colIdx * 37) % 38);
          const col = palette[(r * 3 + colIdx * 5) % palette.length];
          const drawX = xCursor;
          const drawY = r * rh;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(drawX + 3, drawY + 3, slabW - 6, rh - 6, 5);
          ctx.fill();
          // Soft sun bevel highlight + recessed lower edge
          ctx.fillStyle = 'rgba(255,252,244,0.22)';
          ctx.fillRect(drawX + 5, drawY + 4, slabW - 10, 4);
          ctx.fillStyle = 'rgba(42,36,30,0.16)';
          ctx.fillRect(drawX + 5, drawY + rh - 8, slabW - 10, 4);
          // Mineral weathering speckles
          for (let k = 0; k < 5; k++) {
            const sx = drawX + 8 + periodicHash(colIdx + k, r, 32, 811) * (slabW - 16);
            const sy = drawY + 10 + periodicHash(r + k, colIdx, 32, 919) * (rh - 20);
            ctx.fillStyle = k % 2 === 0 ? 'rgba(60,54,46,0.1)' : 'rgba(255,255,255,0.12)';
            ctx.fillRect(sx, sy, 3 + (k % 3), 2 + (k % 2));
          }
          xCursor += slabW;
          colIdx++;
        }
      }
    },
    maxAnisotropy,
    4,
    4,
  );

  const townStoneBump = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#1C1C1C';
      ctx.fillRect(0, 0, s, s);
      const rows = 10;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const rowShift = ((r * 29.5) % 36) - 18;
        let xCursor = rowShift;
        let colIdx = 0;
        while (xCursor < s + 36) {
          const slabW = 27 + ((r * 11.5 + colIdx * 18.5) % 19);
          const shade = Math.round(188 + (periodicHash(colIdx, r, 16, 443) - 0.5) * 44);
          ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
          ctx.beginPath();
          ctx.roundRect(xCursor + 1.5, r * rh + 1.5, slabW - 3, rh - 3, 2.5);
          ctx.fill();
          xCursor += slabW;
          colIdx++;
        }
      }
    },
    maxAnisotropy,
    4,
    4,
    true,
  );

  const turf = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#2F7D4E';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 8; i += 2) {
        ctx.fillStyle = '#389059';
        ctx.fillRect((i * s) / 8, 0, s / 8, s);
      }
      for (let i = 0; i < 900; i++) {
        const x = periodicHash(i, 1, 2048, 33) * s;
        const y = periodicHash(i, 2, 2048, 77) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,40,20,0.08)';
        ctx.fillRect(x, y, 2, 3);
      }
    },
    maxAnisotropy,
  );

  const water = makeCanvasTex(
    256,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, '#38BDF8');
      grad.addColorStop(0.5, '#0EA5E9');
      grad.addColorStop(1, '#0369A1');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 24) {
        ctx.strokeStyle = 'rgba(224,242,254,0.34)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(s * 0.3, y - 10, s * 0.7, y + 10, s, y);
        ctx.stroke();
      }
    },
    maxAnisotropy,
    2,
    2,
  );

  const waterBump = makeCanvasTex(
    256,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const data = img.data;
      for (let y = 0; y < s; y++) {
        const v = y / s;
        for (let x = 0; x < s; x++) {
          const u = x / s;
          const r1 = periodicFbm(u, v, 6, 3, 701);
          const r2 = Math.sin((u * 6 + v * 3) * Math.PI * 2) * 0.14;
          const g = Math.round(Math.min(255, Math.max(0, 128 + (r1 - 0.5 + r2) * 180)));
          const idx = (y * s + x) * 4;
          data[idx] = g;
          data[idx + 1] = g;
          data[idx + 2] = g;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    maxAnisotropy,
    2,
    2,
    true,
  );

  const questionBlock = makeCanvasTex(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, s - 10, s - 10);
      ctx.fillStyle = '#78350F';
      for (const [rx, ry] of [
        [16, 16],
        [s - 16, 16],
        [16, s - 16],
        [s - 16, s - 16],
      ]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#78350F';
      ctx.font = '900 76px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', s / 2 + 3, s / 2 + 5);
      ctx.fillStyle = '#FFFBEB';
      ctx.fillText('?', s / 2, s / 2 + 2);
    },
    maxAnisotropy,
  );

  const brick = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#6D331B';
      ctx.fillRect(0, 0, s, s);
      for (let r = 0; r < 6; r++) {
        const off = (r % 2) * 32;
        for (let c = -1; c < 5; c++) {
          const j = periodicHash(c + 3, r, 16, 97);
          const br = Math.round(190 + (j - 0.5) * 36);
          const bg = Math.round(86 + (j - 0.5) * 24);
          const bb = Math.round(50 + (j - 0.5) * 18);
          ctx.fillStyle = `rgb(${br},${bg},${bb})`;
          ctx.beginPath();
          ctx.roundRect(c * 64 + off + 3, r * (s / 6) + 3, 58, s / 6 - 6, 3);
          ctx.fill();
        }
      }
    },
    maxAnisotropy,
    2,
    1,
  );

  const stone = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#766E62';
      ctx.fillRect(0, 0, s, s);
      const rows = 6;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * 32;
        for (let c = -1; c < 5; c++) {
          const j = periodicHash(c + 2, r, 16, 193);
          const v = Math.round(176 + (j - 0.5) * 38);
          ctx.fillStyle = `rgb(${v + 6},${v - 2},${v - 14})`;
          ctx.beginPath();
          ctx.roundRect(c * 64 + off + 2.5, r * rh + 2.5, 59, rh - 5, 4);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,250,240,0.14)';
          ctx.fillRect(c * 64 + off + 5, r * rh + 4, 54, 3);
        }
      }
    },
    maxAnisotropy,
    2,
    1,
  );

  const stoneBump = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#181818';
      ctx.fillRect(0, 0, s, s);
      const rows = 6;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * 32;
        for (let c = -1; c < 5; c++) {
          const v = Math.round(190 + (periodicHash(c + 2, r, 16, 193) - 0.5) * 40);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.beginPath();
          ctx.roundRect(c * 64 + off + 3, r * rh + 3, 58, rh - 6, 4);
          ctx.fill();
        }
      }
    },
    maxAnisotropy,
    2,
    1,
    true,
  );

  const grassTop = makeCanvasTex(
    256,
    (ctx, s) => {
      const img = ctx.createImageData(s, s);
      const data = img.data;
      for (let y = 0; y < s; y++) {
        const v = y / s;
        for (let x = 0; x < s; x++) {
          const u = x / s;
          const n = periodicFbm(u, v, 8, 4, 881);
          const idx = (y * s + x) * 4;
          data[idx] = Math.round(74 + n * 44);
          data[idx + 1] = Math.round(122 + n * 58);
          data[idx + 2] = Math.round(38 + n * 24);
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
    maxAnisotropy,
    3,
    1,
  );

  const soilSide = makeCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#8A5630';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 65; i++) {
        const px = periodicHash(i, 1, 512, 55) * s;
        const py = 38 + periodicHash(i, 2, 512, 88) * (s - 50);
        const rw = 8 + periodicHash(i, 3, 512, 99) * 18;
        const rh = 6 + periodicHash(i, 4, 512, 111) * 10;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(90,50,24,0.45)' : 'rgba(165,112,68,0.35)';
        ctx.beginPath();
        ctx.roundRect(px, py, rw, rh, 4);
        ctx.fill();
      }
      ctx.fillStyle = '#477228';
      ctx.fillRect(0, 0, s, 38);
      ctx.fillStyle = '#65A30D';
      ctx.fillRect(0, 0, s, 14);
    },
    maxAnisotropy,
    3,
    1,
  );

  return {
    stucco,
    stuccoBump,
    terracotta,
    terracottaBump,
    cobble,
    meadow,
    meadowBump,
    townStone,
    townStoneBump,
    turf,
    water,
    waterBump,
    questionBlock,
    brick,
    stone,
    stoneBump,
    grassTop,
    soilSide,
    dispose: () => {
      stucco.dispose();
      stuccoBump.dispose();
      terracotta.dispose();
      terracottaBump.dispose();
      cobble.dispose();
      meadow.dispose();
      meadowBump.dispose();
      townStone.dispose();
      townStoneBump.dispose();
      turf.dispose();
      water.dispose();
      waterBump.dispose();
      questionBlock.dispose();
      brick.dispose();
      stone.dispose();
      stoneBump.dispose();
      grassTop.dispose();
      soilSide.dispose();
    },
  };
}

export interface LabelSpriteOptions {
  bg?: string;
  border?: string;
  color?: string;
  subText?: string;
  subColor?: string;
  scale?: number;
}

export function createLabelSprite(text: string, opts: LabelSpriteOptions = {}): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const hasSub = Boolean(opts.subText);

  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  const w1 = ctx.measureText(text).width;
  ctx.font = '600 18px "JetBrains Mono", monospace';
  const w2 = hasSub ? ctx.measureText(opts.subText!).width : 0;

  const padX = 22;
  const cw = Math.max(120, Math.ceil(Math.max(w1, w2) + padX * 2));
  const ch = hasSub ? 70 : 44;
  const isMobile = isTouchMobileDevice();
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2;
  const maxSsForWidth = 1024 / Math.max(1, cw);
  const maxSsForHeight = 1024 / Math.max(1, ch);
  const desiredSs = !isMobile && dpr >= 2.25 ? 3 : 2;
  const ss = Math.max(1, Math.min(desiredSs, Math.floor(maxSsForWidth) || 1, Math.floor(maxSsForHeight) || 1));
  canvas.width = Math.round(cw * ss);
  canvas.height = Math.round(ch * ss);
  ctx.scale(canvas.width / cw, canvas.height / ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.fillStyle = opts.bg ?? 'rgba(36, 30, 26, 0.90)';
  ctx.strokeStyle = opts.border ?? 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(3, 3, cw - 6, ch - 6, 12);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.fillStyle = opts.color ?? '#FFFFFF';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(text, cw / 2, hasSub ? 24 : ch / 2);

  if (hasSub && opts.subText) {
    ctx.fillStyle = opts.subColor ?? '#FDE68A';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(opts.subText, cw / 2, 49);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = isMobile ? 2 : 4;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const sprite = new THREE.Sprite(mat);
  const scale = opts.scale ?? 0.036;
  sprite.scale.set(cw * scale, ch * scale, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export function createSpeechBubbleSprite(text: string): THREE.Sprite {
  const clean = text.trim().replace(/\s+/g, ' ').slice(0, 140);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.font = font;

  const maxLinePx = 310;
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxLinePx || !current) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length === 4) {
        current = '';
        break;
      }
      current = word;
    }
  }
  if (current && lines.length < 4) {
    lines.push(current);
  }
  if (lines.length === 0) lines.push(clean);
  if (lines.length === 4 && words.join(' ').length > lines.join(' ').length) {
    lines[3] = lines[3].replace(/\.{0,3}$/, '…');
  }

  // Clamp any single very long word line
  const maxTextW = Math.min(
    maxLinePx + 24,
    Math.max(96, ...lines.map((l) => ctx.measureText(l).width)),
  );
  const padX = 24;
  const padY = 18;
  const lineH = 29;
  const tailH = 14;
  const cw = Math.ceil(maxTextW + padX * 2);
  const bodyH = Math.ceil(lines.length * lineH + padY * 2);
  const ch = bodyH + tailH;

  const ss = 2;
  canvas.width = cw * ss;
  canvas.height = ch * ss;
  ctx.scale(ss, ss);

  // Rounded speech bubble body with bottom pointer tail
  const r = 16;
  const x0 = 4;
  const y0 = 4;
  const x1 = cw - 4;
  const y1 = bodyH - 2;
  const tx = cw / 2;

  ctx.fillStyle = 'rgba(255, 252, 245, 0.97)';
  ctx.strokeStyle = '#241E1A';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.lineTo(x1 - r, y0);
  ctx.quadraticCurveTo(x1, y0, x1, y0 + r);
  ctx.lineTo(x1, y1 - r);
  ctx.quadraticCurveTo(x1, y1, x1 - r, y1);
  ctx.lineTo(tx + 12, y1);
  ctx.lineTo(tx, ch - 3);
  ctx.lineTo(tx - 12, y1);
  ctx.lineTo(x0 + r, y1);
  ctx.quadraticCurveTo(x0, y1, x0, y1 - r);
  ctx.lineTo(x0, y0 + r);
  ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1C1917';
  ctx.font = font;
  const startY = y0 + padY + lineH / 2 - 1;
  lines.forEach((line, idx) => {
    ctx.fillText(line, cw / 2, startY + idx * lineH, cw - padX * 1.6);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.center.set(0.5, 0);
  const scale = 0.0225;
  sprite.scale.set(cw * scale, ch * scale, 1);
  sprite.renderOrder = 25;
  sprite.userData.isSpeechBubble = true;
  return sprite;
}

export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.shared) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m.userData?.shared) continue;
        const anyMat = m as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
        if (anyMat.map && anyMat.map.userData?.ownTexture) {
          anyMat.map.dispose();
        }
        m.dispose();
      }
    }
    const spr = obj as THREE.Sprite;
    if (spr.isSprite && spr.material && !spr.material.userData?.shared) {
      if (spr.material.map && !spr.material.map.userData?.shared) {
        spr.material.map.dispose();
      }
      spr.material.dispose();
    }
  });
}

/**
 * Computes world matrices once and disables per-frame matrixAutoUpdate on static
 * scenery objects so Three.js doesn't traverse & multiply thousands of motionless transforms.
 */
export function freezeStaticHierarchy(root: THREE.Object3D, exclude?: Set<THREE.Object3D>) {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (exclude?.has(obj)) return;
    obj.matrixAutoUpdate = false;
  });
}

export interface SpatialCollider2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Uniform spatial grid accelerator for 2D circle & AABB colliders. */
export class SpatialColliderGrid2D<T extends { kind: 'circle'; cx: number; cy: number; r: number } | { kind: 'box'; minX: number; maxX: number; minY: number; maxY: number }> {
  private readonly cellSize: number;
  private readonly cells = new Map<number, T[]>();
  private readonly seenStamp = new Map<T, number>();
  private queryId = 0;

  constructor(cellSize = 140) {
    this.cellSize = cellSize;
  }

  private hashCell(gx: number, gy: number): number {
    return ((gx + 2048) << 12) ^ (gy + 2048);
  }

  rebuild(items: readonly T[]) {
    this.cells.clear();
    this.seenStamp.clear();
    const cs = this.cellSize;
    for (let i = 0; i < items.length; i++) {
      const c = items[i];
      const minX = c.kind === 'circle' ? c.cx - c.r : c.minX;
      const maxX = c.kind === 'circle' ? c.cx + c.r : c.maxX;
      const minY = c.kind === 'circle' ? c.cy - c.r : c.minY;
      const maxY = c.kind === 'circle' ? c.cy + c.r : c.maxY;
      const gx0 = Math.floor(minX / cs);
      const gx1 = Math.floor(maxX / cs);
      const gy0 = Math.floor(minY / cs);
      const gy1 = Math.floor(maxY / cs);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gy = gy0; gy <= gy1; gy++) {
          const key = this.hashCell(gx, gy);
          let bucket = this.cells.get(key);
          if (!bucket) {
            bucket = [];
            this.cells.set(key, bucket);
          }
          bucket.push(c);
        }
      }
    }
  }

  query(x: number, y: number, radius: number, visitor: (c: T) => void) {
    const cs = this.cellSize;
    const gx0 = Math.floor((x - radius) / cs);
    const gx1 = Math.floor((x + radius) / cs);
    const gy0 = Math.floor((y - radius) / cs);
    const gy1 = Math.floor((y + radius) / cs);
    const qid = ++this.queryId;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const bucket = this.cells.get(this.hashCell(gx, gy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (this.seenStamp.get(item) === qid) continue;
          this.seenStamp.set(item, qid);
          visitor(item);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Shared cached textures & sculpted geometries for realistic human characters
// ---------------------------------------------------------------------------
let _cachedShadowTex: THREE.CanvasTexture | null = null;
let _cachedFabricBump: THREE.CanvasTexture | null = null;
let _cachedShirtTex: THREE.CanvasTexture | null = null;
let _cachedDenimTex: THREE.CanvasTexture | null = null;
let _cachedHairTex: THREE.CanvasTexture | null = null;
let _cachedHairBump: THREE.CanvasTexture | null = null;
let _cachedLeatherTex: THREE.CanvasTexture | null = null;

function getRadialShadowTexture(): THREE.CanvasTexture {
  if (_cachedShadowTex) return _cachedShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18, 14, 10, 0.58)');
  grad.addColorStop(0.45, 'rgba(18, 14, 10, 0.28)');
  grad.addColorStop(0.8, 'rgba(18, 14, 10, 0.06)');
  grad.addColorStop(1, 'rgba(18, 14, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _cachedShadowTex = tex;
  return tex;
}

function getFabricBumpTexture(): THREE.CanvasTexture {
  if (_cachedFabricBump) return _cachedFabricBump;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const twill = ((x + y * 2) % 4 < 2 ? 22 : -22) + ((x * 2 - y + s) % 4 === 0 ? 10 : -8);
      const fiber = (periodicHash(x, y, s, 303) - 0.5) * 28;
      const crease = (periodicFbm(x / s, y / s, 4, 3, 55) - 0.5) * 34;
      const g = Math.max(0, Math.min(255, Math.round(128 + twill + fiber + crease)));
      const idx = (y * s + x) * 4;
      img.data[idx] = g;
      img.data[idx + 1] = g;
      img.data[idx + 2] = g;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.needsUpdate = true;
  _cachedFabricBump = tex;
  return tex;
}

function getShirtFabricTexture(): THREE.CanvasTexture {
  if (_cachedShirtTex) return _cachedShirtTex;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const weave = ((x % 3 === 0) !== (y % 3 === 0)) ? 10 : -8;
      const slub = (periodicFbm(x / s, y / s, 6, 3, 141) - 0.5) * 18;
      const speckle = (periodicHash(x, y, s, 199) - 0.5) * 12;
      const lum = Math.max(198, Math.min(254, Math.round(238 + weave + slub + speckle)));
      const idx = (y * s + x) * 4;
      img.data[idx] = lum;
      img.data[idx + 1] = Math.max(195, lum - 2);
      img.data[idx + 2] = Math.max(190, lum - 5);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  _cachedShirtTex = tex;
  return tex;
}

function getDenimTexture(): THREE.CanvasTexture {
  if (_cachedDenimTex) return _cachedDenimTex;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const diag = (x + y) % 4;
      const rib = diag === 0 ? 16 : diag === 1 ? 6 : -12;
      const fade = (periodicFbm(x / s, y / s, 5, 3, 271) - 0.5) * 24;
      const speck = (periodicHash(x, y, s, 313) - 0.5) * 14;
      const lum = Math.max(185, Math.min(252, Math.round(230 + rib + fade + speck)));
      const idx = (y * s + x) * 4;
      img.data[idx] = lum;
      img.data[idx + 1] = lum;
      img.data[idx + 2] = Math.min(255, lum + 5);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  _cachedDenimTex = tex;
  return tex;
}

function getHairTexture(): THREE.CanvasTexture {
  if (_cachedHairTex) return _cachedHairTex;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const strand = Math.sin(x * 0.85 + periodicSmoothNoise(x / s, y / s, 8, 501) * 3.0);
      const lock = periodicFbm(x / s, (y * 0.25) / s, 10, 3, 509);
      const lum = Math.max(155, Math.min(252, Math.round(212 + strand * 22 + (lock - 0.5) * 36)));
      const idx = (y * s + x) * 4;
      img.data[idx] = lum;
      img.data[idx + 1] = lum;
      img.data[idx + 2] = lum;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  _cachedHairTex = tex;
  return tex;
}

function getHairBumpTexture(): THREE.CanvasTexture {
  if (_cachedHairBump) return _cachedHairBump;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const strand = Math.sin(x * 1.15 + periodicSmoothNoise(x / s, y / s, 10, 617) * 3.4);
      const g = Math.max(0, Math.min(255, Math.round(128 + strand * 72)));
      const idx = (y * s + x) * 4;
      img.data[idx] = g;
      img.data[idx + 1] = g;
      img.data[idx + 2] = g;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  _cachedHairBump = tex;
  return tex;
}

function getLeatherTexture(): THREE.CanvasTexture {
  if (_cachedLeatherTex) return _cachedLeatherTex;
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const grain = periodicFbm(x / s, y / s, 12, 3, 991);
      const lum = Math.max(180, Math.min(250, Math.round(224 + (grain - 0.5) * 42)));
      const idx = (y * s + x) * 4;
      img.data[idx] = lum;
      img.data[idx + 1] = lum;
      img.data[idx + 2] = lum;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  _cachedLeatherTex = tex;
  return tex;
}

function markShared<T extends THREE.BufferGeometry | THREE.Material>(obj: T): T {
  obj.userData.shared = true;
  return obj;
}

interface HumanGeoCache {
  thigh: THREE.BufferGeometry;
  calf: THREE.BufferGeometry;
  knee: THREE.BufferGeometry;
  shoeUpper: THREE.BufferGeometry;
  shoeSole: THREE.BufferGeometry;
  torso: THREE.BufferGeometry;
  pelvis: THREE.BufferGeometry;
  collar: THREE.BufferGeometry;
  belt: THREE.BufferGeometry;
  buckle: THREE.BufferGeometry;
  shoulderCap: THREE.BufferGeometry;
  upperSleeve: THREE.BufferGeometry;
  upperSkinArm: THREE.BufferGeometry;
  forearm: THREE.BufferGeometry;
  hand: THREE.BufferGeometry;
  thumb: THREE.BufferGeometry;
  neck: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  ear: THREE.BufferGeometry;
  nose: THREE.BufferGeometry;
  brow: THREE.BufferGeometry;
  sclera: THREE.BufferGeometry;
  iris: THREE.BufferGeometry;
  pupil: THREE.BufferGeometry;
  catchlight: THREE.BufferGeometry;
  smile: THREE.BufferGeometry;
  hairCap: THREE.BufferGeometry;
  hairFringe: THREE.BufferGeometry;
  sombreroGeo: THREE.BufferGeometry;
  sombreroRibbon: THREE.BufferGeometry;
  gorraDome: THREE.BufferGeometry;
  gorraVisor: THREE.BufferGeometry;
  shadowDisc: THREE.BufferGeometry;
}

let _humanGeo: HumanGeoCache | null = null;

function getHumanGeometries(): HumanGeoCache {
  if (_humanGeo) return _humanGeo;

  const thigh = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.05),
        new THREE.Vector2(0.114, 0.03),
        new THREE.Vector2(0.126, -0.08),
        new THREE.Vector2(0.116, -0.26),
        new THREE.Vector2(0.098, -0.46),
        new THREE.Vector2(0.088, -0.56),
        new THREE.Vector2(0.0, -0.57),
      ],
      14,
    ),
  );

  const calf = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.02),
        new THREE.Vector2(0.086, 0.0),
        new THREE.Vector2(0.094, -0.14),
        new THREE.Vector2(0.086, -0.28),
        new THREE.Vector2(0.07, -0.46),
        new THREE.Vector2(0.06, -0.55),
        new THREE.Vector2(0.0, -0.56),
      ],
      14,
    ),
  );

  const knee = markShared(new THREE.SphereGeometry(0.088, 12, 10));

  // Modern low-top trainer silhouette
  const shoeSole = markShared(new THREE.BoxGeometry(0.16, 0.044, 0.33));
  shoeSole.translate(0, 0.022, 0.062);
  const shoeUpper = markShared(new THREE.CapsuleGeometry(0.076, 0.155, 6, 12));
  shoeUpper.rotateX(Math.PI / 2);
  shoeUpper.scale(1.0, 0.72, 1.0);
  shoeUpper.translate(0, 0.074, 0.07);

  // Clean stylized athletic torso
  const torso = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.205, 0.02),
        new THREE.Vector2(0.198, 0.16),
        new THREE.Vector2(0.232, 0.36),
        new THREE.Vector2(0.262, 0.52),
        new THREE.Vector2(0.238, 0.61),
        new THREE.Vector2(0.116, 0.65),
        new THREE.Vector2(0.0, 0.66),
      ],
      20,
    ),
  );
  torso.scale(1.18, 1.0, 0.72);

  const pelvis = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.14),
        new THREE.Vector2(0.198, -0.12),
        new THREE.Vector2(0.22, -0.02),
        new THREE.Vector2(0.206, 0.08),
        new THREE.Vector2(0.0, 0.1),
      ],
      16,
    ),
  );
  pelvis.scale(1.16, 1.0, 0.75);

  const collar = markShared(new THREE.TorusGeometry(0.112, 0.024, 8, 20));
  collar.rotateX(Math.PI / 2);
  collar.scale(1.06, 1.0, 0.94);

  const belt = markShared(new THREE.CylinderGeometry(0.21, 0.214, 0.052, 20));
  belt.scale(1.16, 1.0, 0.75);

  const buckle = markShared(new THREE.BoxGeometry(0.076, 0.054, 0.026));

  const shoulderCap = markShared(new THREE.SphereGeometry(0.106, 12, 10));
  shoulderCap.scale(0.95, 1.02, 0.92);

  const upperSleeve = markShared(new THREE.CylinderGeometry(0.092, 0.084, 0.23, 12));
  upperSleeve.translate(0, -0.115, 0);

  const upperSkinArm = markShared(new THREE.CylinderGeometry(0.074, 0.064, 0.2, 12));
  upperSkinArm.translate(0, -0.27, 0);

  const forearm = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.02),
        new THREE.Vector2(0.066, 0.0),
        new THREE.Vector2(0.069, -0.08),
        new THREE.Vector2(0.054, -0.24),
        new THREE.Vector2(0.046, -0.31),
        new THREE.Vector2(0.0, -0.32),
      ],
      12,
    ),
  );

  const hand = markShared(new THREE.SphereGeometry(0.055, 10, 8));
  hand.scale(0.7, 1.14, 0.9);
  hand.translate(0, -0.365, 0.01);

  const thumb = markShared(new THREE.CapsuleGeometry(0.017, 0.036, 4, 6));
  thumb.rotateX(0.45);
  thumb.translate(0, -0.35, 0.048);

  const neck = markShared(new THREE.CylinderGeometry(0.076, 0.092, 0.19, 16));

  // Smooth stylized-modern oval head (zero jagged cheek shelves -> clean illumination!)
  const head = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.19),
        new THREE.Vector2(0.066, -0.178),
        new THREE.Vector2(0.118, -0.135),
        new THREE.Vector2(0.148, -0.065),
        new THREE.Vector2(0.162, 0.01),
        new THREE.Vector2(0.164, 0.09),
        new THREE.Vector2(0.152, 0.165),
        new THREE.Vector2(0.118, 0.22),
        new THREE.Vector2(0.064, 0.25),
        new THREE.Vector2(0.0, 0.258),
      ],
      24,
    ),
  );
  head.scale(0.97, 1.0, 1.04);

  const ear = markShared(new THREE.SphereGeometry(0.04, 10, 8));
  ear.scale(0.42, 1.1, 0.7);

  // Soft minimal sculpted nose bridge (rounded capsule -> no harsh triangular shadow)
  const nose = markShared(new THREE.CapsuleGeometry(0.017, 0.036, 4, 8));
  nose.rotateX(-0.22);

  // Clean arched eyebrows
  const brow = markShared(new THREE.CapsuleGeometry(0.008, 0.044, 4, 8));
  brow.rotateZ(Math.PI / 2);

  // Crisp expressive eyes flush in front of face surface
  const sclera = markShared(new THREE.SphereGeometry(0.025, 14, 10));
  sclera.scale(1.06, 0.92, 0.48);
  const iris = markShared(new THREE.CircleGeometry(0.0155, 16));
  const pupil = markShared(new THREE.CircleGeometry(0.0085, 12));
  const catchlight = markShared(new THREE.CircleGeometry(0.0038, 8));

  // Friendly clean single smile
  const smile = markShared(new THREE.CapsuleGeometry(0.0075, 0.046, 4, 8));
  smile.rotateZ(Math.PI / 2);

  // Sleek modern hair cap hugging cranium smoothly
  const hairCap = markShared(
    new THREE.SphereGeometry(0.17, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
  );
  hairCap.scale(0.98, 0.94, 1.05);

  const hairFringe = markShared(new THREE.CapsuleGeometry(0.046, 0.145, 6, 12));
  hairFringe.rotateZ(Math.PI / 2);
  hairFringe.scale(1.0, 0.72, 0.85);

  // Crisp Sombrero Cordobés felt silhouette (generous crown clearance so skull NEVER clips!)
  const sombreroGeo = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.21),
        new THREE.Vector2(0.196, 0.205),
        new THREE.Vector2(0.208, 0.18),
        new THREE.Vector2(0.214, 0.032),
        new THREE.Vector2(0.415, 0.028),
        new THREE.Vector2(0.435, 0.035),
        new THREE.Vector2(0.435, 0.012),
        new THREE.Vector2(0.41, 0.0),
        new THREE.Vector2(0.195, 0.0),
      ],
      32,
    ),
  );
  const sombreroRibbon = markShared(new THREE.CylinderGeometry(0.218, 0.22, 0.042, 28));

  // Athletic Gorra with full crown clearance over forehead & temples
  const gorraDome = markShared(
    new THREE.SphereGeometry(0.188, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
  );
  gorraDome.scale(1.03, 1.02, 1.13);

  const visorShape = new THREE.Shape();
  visorShape.absarc(0, 0, 0.178, Math.PI * 0.08, Math.PI * 0.92, false);
  visorShape.lineTo(-0.15, 0.195);
  visorShape.quadraticCurveTo(0, 0.28, 0.15, 0.195);
  const gorraVisor = markShared(
    new THREE.ExtrudeGeometry(visorShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
    }),
  );
  gorraVisor.rotateX(Math.PI / 2 + 0.1);
  gorraVisor.translate(0, 0.014, 0.098);

  const shadowDisc = markShared(new THREE.PlaneGeometry(1.55, 1.55));
  shadowDisc.rotateX(-Math.PI / 2);

  _humanGeo = {
    thigh,
    calf,
    knee,
    shoeUpper,
    shoeSole,
    torso,
    pelvis,
    collar,
    belt,
    buckle,
    shoulderCap,
    upperSleeve,
    upperSkinArm,
    forearm,
    hand,
    thumb,
    neck,
    head,
    ear,
    nose,
    brow,
    sclera,
    iris,
    pupil,
    catchlight,
    smile,
    hairCap,
    hairFringe,
    sombreroGeo,
    sombreroRibbon,
    gorraDome,
    gorraVisor,
    shadowDisc,
  };
  return _humanGeo;
}

export interface AvatarAppearanceExtras {
  accessory?: string;
  pantsColor?: string;
  outfitStyle?: string;
}

export interface AvatarRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  torsoMat: THREE.MeshStandardMaterial;
  hatSombrero: THREE.Group;
  hatGorra: THREE.Group;
  selfRing: THREE.Mesh | null;
  labelSlot: THREE.Group;
  setAppearance: (shirtColor: string, hatStyle: string, extras?: AvatarAppearanceExtras) => void;
  animateWalk: (elapsed: number, moving: boolean, yawRad?: number) => void;
  animateSwim: (elapsed: number, moving: boolean, yawRad?: number) => void;
  animateSurf: (elapsed: number, carving: number, yawRad?: number, airborne?: boolean) => void;
  animateAwakening: (elapsed: number) => void;
  animateEmote: (emoteId: AvatarEmoteId, emoteElapsed: number, yawRad?: number) => void;
}

const SKIN_TONES = [0xf4d2b8, 0xe8bc9b, 0xdda784, 0xedc1a3, 0xd19771, 0xba7d55, 0x926040, 0x6d4428];
const HAIR_COLORS = [0x1c1816, 0x261a14, 0x3a261b, 0x5c3822, 0x7c4a26, 0xa87932, 0xc9a86a, 0x8a8f96, 0x6b2f1c];
const PANTS_COLORS = [0x1e3556, 0x283649, 0x3a322a, 0x1f2d45, 0x2b3e52, 0x4b5563, 0x5c4738, 0x2f3f36];

function colorHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Clean stylized-modern 3D human character rig:
 * - Zero facial overlap or self-shadow beard artifacts (smooth clean face sculpting, expressive eyes, modern hair)
 * - Supports Boutique Cristal hats, eyewear, scarves, backpacks, chains, outfits & trousers
 * - Smooth natural gait blending with outward arm clearance so limbs never clip into hips
 */
export function createAvatarRig(options: {
  shirtColor: string;
  hatStyle: string;
  accessory?: string;
  pantsColor?: string;
  outfitStyle?: string;
  isSelf?: boolean;
  masked?: boolean;
  seed?: number;
  scale?: number;
  castShadow?: boolean;
}): AvatarRig {
  const geo = getHumanGeometries();
  const group = new THREE.Group();
  const s = options.scale ?? 1;
  group.scale.setScalar(s);

  const castShadow = options.castShadow ?? true;
  const variantHash = options.isSelf
    ? 0
    : options.seed !== undefined
      ? Math.abs(Math.floor(options.seed))
      : colorHash(`${options.shirtColor}|${options.hatStyle}`);
  const skinHex = SKIN_TONES[variantHash % SKIN_TONES.length];
  const hairHex = HAIR_COLORS[(variantHash >> 2) % HAIR_COLORS.length];
  const defaultPantsHex = options.isSelf ? 0x1e293b : PANTS_COLORS[(variantHash >> 3) % PANTS_COLORS.length];

  const shadowMat = markShared(
    new THREE.MeshBasicMaterial({
      map: getRadialShadowTexture(),
      transparent: true,
      depthWrite: false,
    }),
  );
  const shadowDisc = new THREE.Mesh(geo.shadowDisc, shadowMat);
  shadowDisc.position.y = 0.03;
  group.add(shadowDisc);

  let selfRing: THREE.Mesh | null = null;
  if (options.isSelf) {
    const ringGeo = new THREE.RingGeometry(0.84, 1.04, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc2522c,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    selfRing = new THREE.Mesh(ringGeo, ringMat);
    selfRing.rotation.x = -Math.PI / 2;
    selfRing.position.y = 0.04;
    group.add(selfRing);
  }

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(1.06);
  group.add(bodyPivot);

  const fabricBump = getFabricBumpTexture();
  const shirtTex = getShirtFabricTexture();
  const denimTex = getDenimTexture();
  const hairTex = getHairTexture();
  const hairBump = getHairBumpTexture();
  const leatherTex = getLeatherTexture();

  // Lightweight PBR matte skin/fabric/hair materials (avoids expensive Physical+Sheen shader on every NPC)
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.68,
    metalness: 0.0,
  });

  const torsoMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.shirtColor || '#C2522C'),
    map: shirtTex,
    roughness: 0.86,
    metalness: 0.0,
    bumpMap: fabricBump,
    bumpScale: 0.014,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    color: options.pantsColor ? new THREE.Color(options.pantsColor) : defaultPantsHex,
    map: denimTex,
    roughness: 0.9,
    metalness: 0.0,
    bumpMap: fabricBump,
    bumpScale: 0.018,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: hairHex,
    map: hairTex,
    bumpMap: hairBump,
    bumpScale: 0.018,
    roughness: 0.72,
    metalness: 0.0,
  });

  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    map: leatherTex,
    bumpMap: leatherTex,
    bumpScale: 0.012,
    roughness: 0.56,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b94c, metalness: 0.9, roughness: 0.2 });
  const shoeUpperMat = new THREE.MeshStandardMaterial({
    color: 0x26262a,
    map: leatherTex,
    bumpMap: leatherTex,
    bumpScale: 0.01,
    roughness: 0.58,
  });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 });
  const laceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfcfaf7, roughness: 0.22 });
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: variantHash % 3 === 0 ? 0x3e2a1d : variantHash % 3 === 1 ? 0x2f5a4a : 0x2e4a73,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lipMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinHex).lerp(new THREE.Color(0xa6584b), 0.42),
    roughness: 0.58,
  });

  // ----- Articulated Legs (Hip → Thigh → Knee → Calf → Shoe) -----
  const makeLeg = (sideX: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, 1.18, 0);

    const thighMesh = new THREE.Mesh(geo.thigh, pantsMat);
    thighMesh.castShadow = castShadow;
    hip.add(thighMesh);

    const trackStripeThigh = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.48, 0.055),
      shoeSoleMat,
    );
    trackStripeThigh.position.set(sideX < 0 ? -0.118 : 0.118, -0.26, 0);
    hip.add(trackStripeThigh);

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(0, -0.55, 0);
    const kneeMesh = new THREE.Mesh(geo.knee, pantsMat);
    kneeMesh.castShadow = castShadow;
    const calfMesh = new THREE.Mesh(geo.calf, pantsMat);
    calfMesh.castShadow = castShadow;
    const trackStripeCalf = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.44, 0.048),
      shoeSoleMat,
    );
    trackStripeCalf.position.set(sideX < 0 ? -0.09 : 0.09, -0.26, 0);
    const ankleCuff = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.015, 6, 14), pantsMat);
    ankleCuff.rotation.x = Math.PI / 2;
    ankleCuff.position.y = -0.525;
    kneeGroup.add(kneeMesh, calfMesh, trackStripeCalf, ankleCuff);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.63, 0);
    const soleMesh = new THREE.Mesh(geo.shoeSole, shoeSoleMat);
    soleMesh.castShadow = castShadow;
    const upperMesh = new THREE.Mesh(geo.shoeUpper, shoeUpperMat);
    upperMesh.castShadow = castShadow;
    const laceStrip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.015, 0.092), laceMat);
    laceStrip.position.set(0, 0.122, 0.062);
    laceStrip.rotation.x = 0.22;
    shoeGroup.add(soleMesh, upperMesh, laceStrip);
    kneeGroup.add(shoeGroup);

    hip.add(kneeGroup);
    return { hip, kneeGroup, shoeGroup, trackStripeThigh, trackStripeCalf };
  };

  const lLeg = makeLeg(-0.145);
  const rLeg = makeLeg(0.145);
  bodyPivot.add(lLeg.hip, rLeg.hip);

  // ----- Upper Body Group -----
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.24, 0);
  bodyPivot.add(upperBody);

  const pelvisMesh = new THREE.Mesh(geo.pelvis, pantsMat);
  pelvisMesh.position.y = -0.02;
  pelvisMesh.castShadow = castShadow;
  upperBody.add(pelvisMesh);

  const beltMesh = new THREE.Mesh(geo.belt, beltMat);
  beltMesh.position.y = 0.04;
  upperBody.add(beltMesh);

  const buckleMesh = new THREE.Mesh(geo.buckle, brassMat);
  buckleMesh.position.set(0, 0.04, 0.168);
  upperBody.add(buckleMesh);

  const torsoMesh = new THREE.Mesh(geo.torso, torsoMat);
  torsoMesh.position.y = 0.05;
  torsoMesh.castShadow = castShadow;
  upperBody.add(torsoMesh);

  const collarMesh = new THREE.Mesh(geo.collar, torsoMat);
  collarMesh.position.y = 0.682;
  upperBody.add(collarMesh);

  // Boutique Outfit Overlay Group (Suit Lapels/Tie, Hoodie Cords, Trench Coat Hem, Puffer Vest)
  const outfitGroup = new THREE.Group();
  upperBody.add(outfitGroup);

  const crispWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });

  // Traje (Suit lapels + shirt V + tie)
  const suitGroup = new THREE.Group();
  const suitShirtV = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.25, 0.022), crispWhiteMat);
  suitShirtV.position.set(0, 0.54, 0.184);
  const suitTie = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.24, 0.024), darkSlateMat);
  suitTie.position.set(0, 0.5, 0.194);
  const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.28, 0.024), torsoMat);
  lapelL.position.set(-0.072, 0.54, 0.184);
  lapelL.rotation.z = -0.22;
  const lapelR = lapelL.clone();
  lapelR.position.x = 0.072;
  lapelR.rotation.z = 0.22;
  suitGroup.add(suitShirtV, suitTie, lapelL, lapelR);
  outfitGroup.add(suitGroup);

  // Streetwear Hoodie Hood & Drawcords
  const streetwearGroup = new THREE.Group();
  const hoodBack = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.048, 8, 18), torsoMat);
  hoodBack.rotation.x = Math.PI * 0.42;
  hoodBack.position.set(0, 0.69, -0.055);
  const cordL = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.13, 4, 6), crispWhiteMat);
  cordL.position.set(-0.046, 0.56, 0.192);
  const cordR = cordL.clone();
  cordR.position.x = 0.046;
  const kangaPocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.035), torsoMat);
  kangaPocket.position.set(0, 0.2, 0.168);
  streetwearGroup.add(hoodBack, cordL, cordR, kangaPocket);
  outfitGroup.add(streetwearGroup);

  // Gabardina (Trench Coat flared skirt & collar)
  const gabardinaGroup = new THREE.Group();
  const coatSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.225, 0.275, 0.38, 18, 1, true),
    torsoMat,
  );
  coatSkirt.scale.set(1.18, 1.0, 0.78);
  coatSkirt.material = torsoMat.clone();
  coatSkirt.material.side = THREE.DoubleSide;
  coatSkirt.position.set(0, -0.14, 0);
  const coatCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.095, 16, 1, true), coatSkirt.material);
  coatCollar.position.set(0, 0.71, -0.01);
  gabardinaGroup.add(coatSkirt, coatCollar);
  outfitGroup.add(gabardinaGroup);

  // Chaleco acolchado (Puffer Vest over contrasting undershirt)
  const chalecoGroup = new THREE.Group();
  for (let rib = 0; rib < 3; rib++) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.236 + rib * 0.012, 0.228 + rib * 0.012, 0.12, 18),
      torsoMat,
    );
    band.scale.set(1.21, 1.0, 0.77);
    band.position.set(0, 0.17 + rib * 0.15, 0);
    chalecoGroup.add(band);
  }
  outfitGroup.add(chalecoGroup);

  // ----- Articulated Arms (outward Z rest offset so hands NEVER clip into thighs!) -----
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.345, 0.59, 0);
    shoulder.rotation.z = side * 0.115;

    const cap = new THREE.Mesh(geo.shoulderCap, torsoMat);
    cap.castShadow = castShadow;
    const sleeve = new THREE.Mesh(geo.upperSleeve, torsoMat);
    sleeve.castShadow = castShadow;
    const upperSkin = new THREE.Mesh(geo.upperSkinArm, skinMat);
    upperSkin.castShadow = castShadow;
    const sleeveStripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.042), shoeSoleMat);
    sleeveStripe.position.set(side * 0.09, -0.11, 0);
    shoulder.add(cap, sleeve, upperSkin, sleeveStripe);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.35, 0);
    elbow.rotation.x = -0.22;
    const fore = new THREE.Mesh(geo.forearm, skinMat);
    fore.castShadow = castShadow;
    const hand = new THREE.Mesh(geo.hand, skinMat);
    hand.castShadow = castShadow;
    const thumb = new THREE.Mesh(geo.thumb, skinMat);
    thumb.position.x = -side * 0.032;
    elbow.add(fore, hand, thumb);

    shoulder.add(elbow);
    return { shoulder, elbow, sleeveStripe };
  };

  const lArm = makeArm(-1);
  const rArm = makeArm(1);
  upperBody.add(lArm.shoulder, rArm.shoulder);

  // ----- Neck & Clean Sculpted Head (ZERO shadow acne / ZERO beard artifact!) -----
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0.01);
  upperBody.add(headGroup);

  const neckMesh = new THREE.Mesh(geo.neck, skinMat);
  neckMesh.position.set(0, 0.04, -0.01);
  neckMesh.castShadow = castShadow;
  headGroup.add(neckMesh);

  const skull = new THREE.Mesh(geo.head, skinMat);
  skull.position.set(0, 0.25, 0);
  // Facial meshes do NOT cast shadows onto themselves — completely eliminates patchy beard speckles!
  skull.castShadow = false;
  skull.receiveShadow = false;
  headGroup.add(skull);

  const lEar = new THREE.Mesh(geo.ear, skinMat);
  lEar.position.set(-0.152, 0.258, -0.01);
  lEar.rotation.y = -0.2;
  const rEar = lEar.clone();
  rEar.position.x = 0.152;
  rEar.rotation.y = 0.2;
  headGroup.add(lEar, rEar);

  // Clean sculpted nose
  const nose = new THREE.Mesh(geo.nose, skinMat);
  nose.position.set(0, 0.252, 0.172);
  headGroup.add(nose);

  // Crisp expressive eyes facing +Z with specular catchlights
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.056, 0.295, 0.156);
    eyeGroup.rotation.y = side * 0.1;

    const scleraMesh = new THREE.Mesh(geo.sclera, scleraMat);
    const irisMesh = new THREE.Mesh(geo.iris, irisMat);
    irisMesh.position.set(0, 0, 0.0128);
    const pupilMesh = new THREE.Mesh(geo.pupil, pupilMat);
    pupilMesh.position.set(0, 0, 0.0136);
    const glintMesh = new THREE.Mesh(geo.catchlight, catchlightMat);
    glintMesh.position.set(0.0055, 0.006, 0.0144);

    eyeGroup.add(scleraMesh, irisMesh, pupilMesh, glintMesh);
    headGroup.add(eyeGroup);

    const browMesh = new THREE.Mesh(geo.brow, hairMat);
    browMesh.position.set(side * 0.057, 0.34, 0.165);
    browMesh.rotation.z = side * -0.08;
    browMesh.rotation.y = side * 0.15;
    headGroup.add(browMesh);
  }

  // Clean friendly smile
  const smileMesh = new THREE.Mesh(geo.smile, lipMat);
  smileMesh.position.set(0, 0.176, 0.154);
  headGroup.add(smileMesh);

  // Modern layered hair crown + swept front crest
  const hairCap = new THREE.Mesh(geo.hairCap, hairMat);
  hairCap.position.set(0, 0.352, -0.014);
  hairCap.rotation.x = -0.24;
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.156, 18, 12), hairMat);
  hairBack.scale.set(0.96, 0.9, 0.7);
  hairBack.position.set(0, 0.285, -0.09);
  headGroup.add(hairBack);

  const hairFringe = new THREE.Mesh(geo.hairFringe, hairMat);
  hairFringe.position.set(0.012, 0.445, 0.086);
  hairFringe.rotation.set(-0.22, 0.12, -0.08);
  headGroup.add(hairFringe);

  // Extra hairstyles strictly behind ears or above brows
  const isMasked = Boolean(options.masked);
  const hairStyleIdx = options.isSelf || isMasked ? 0 : (variantHash >> 4) % 4;
  if (isMasked) {
    hairCap.visible = false;
    hairBack.visible = false;
    hairFringe.visible = false;
    lEar.visible = false;
    rEar.visible = false;
    nose.visible = false;
    smileMesh.visible = false;

    const knitMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      map: fabricBump,
      bumpMap: fabricBump,
      bumpScale: 0.025,
      roughness: 0.92,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      map: fabricBump,
      bumpMap: fabricBump,
      bumpScale: 0.03,
      roughness: 0.95,
    });

    const lowerMask = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.142, 0.22, 18), knitMat);
    lowerMask.scale.set(0.99, 1.0, 1.15);
    lowerMask.position.set(0, 0.165, 0.008);
    headGroup.add(lowerMask);

    const backHood = new THREE.Mesh(new THREE.SphereGeometry(0.18, 22, 14), knitMat);
    backHood.scale.set(1.02, 1.09, 1.11);
    backHood.position.set(0, 0.305, -0.02);
    headGroup.add(backHood);

    const eyeMaskBand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.088, 0.075), knitMat);
    eyeMaskBand.position.set(0, 0.292, 0.152);
    headGroup.add(eyeMaskBand);

    for (const side of [-1, 1]) {
      const slitSkin = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.038, 0.018), skinMat);
      slitSkin.position.set(side * 0.056, 0.292, 0.188);
      headGroup.add(slitSkin);
      const slitEye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), scleraMat);
      slitEye.scale.set(1.25, 0.78, 0.5);
      slitEye.position.set(side * 0.056, 0.292, 0.197);
      const slitPupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), pupilMat);
      slitPupil.position.set(side * 0.056, 0.292, 0.202);
      headGroup.add(slitEye, slitPupil);
    }

    const beanieCrown = new THREE.Mesh(new THREE.SphereGeometry(0.185, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), knitMat);
    beanieCrown.scale.set(1.04, 1.14, 1.13);
    beanieCrown.position.set(0, 0.348, -0.006);
    beanieCrown.rotation.x = -0.06;
    headGroup.add(beanieCrown);

    const beanieCuff = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.038, 10, 28), cuffMat);
    beanieCuff.rotation.x = Math.PI / 2 - 0.05;
    beanieCuff.scale.set(1.04, 1.12, 1.0);
    beanieCuff.position.set(0, 0.348, -0.002);
    headGroup.add(beanieCuff);

    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.88 });
    for (const [sy, rad] of [
      [0.21, 0.21],
      [0.36, 0.232],
      [0.5, 0.258],
    ] as const) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.98, 0.052, 18), stripeMat);
      band.scale.set(1.23, 1.0, 0.75);
      band.position.set(0, sy, 0);
      upperBody.add(band);
    }
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.88 });
    const lootBag = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), bagMat);
    lootBag.scale.set(1.02, 1.25, 0.72);
    lootBag.position.set(0, 0.36, -0.255);
    lootBag.castShadow = castShadow;
    const bagTie = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.1, 10), cuffMat);
    bagTie.position.set(0, 0.58, -0.245);
    upperBody.add(lootBag, bagTie);
  }
  if (hairStyleIdx === 1) {
    const bobBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.16, 6, 10), hairMat);
    bobBack.scale.set(1.2, 1.0, 0.52);
    bobBack.position.set(0, 0.17, -0.098);
    headGroup.add(bobBack);
  } else if (hairStyleIdx === 2) {
    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.011, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5 }),
    );
    tie.position.set(0, 0.28, -0.172);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.15, 6, 10), hairMat);
    tail.position.set(0, 0.18, -0.2);
    tail.rotation.x = 0.28;
    headGroup.add(tie, tail);
  } else if (hairStyleIdx === 3) {
    for (const [cx, cy, cz, cr] of [
      [-0.08, 0.44, 0.015, 0.064],
      [0.08, 0.44, 0.015, 0.064],
      [0, 0.472, -0.015, 0.074],
      [-0.072, 0.43, -0.072, 0.064],
      [0.072, 0.43, -0.072, 0.064],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(cr, 9, 7), hairMat);
      puff.position.set(cx, cy, cz);
      headGroup.add(puff);
    }
  }

  // ----- Headwear / Boutique Hats (mathematically cleared outside skull & forehead!) -----
  const hatSombrero = new THREE.Group();
  hatSombrero.position.set(0, 0.392, -0.006);
  hatSombrero.rotation.x = -0.03;
  const sombMat = new THREE.MeshStandardMaterial({ color: 0x201a16, roughness: 0.82 });
  const sombMesh = new THREE.Mesh(geo.sombreroGeo, sombMat);
  sombMesh.castShadow = castShadow;
  const sombRibbonMat = new THREE.MeshStandardMaterial({ color: 0xc2522c, roughness: 0.52 });
  const ribbonMesh = new THREE.Mesh(geo.sombreroRibbon, sombRibbonMat);
  ribbonMesh.position.y = 0.048;
  hatSombrero.add(sombMesh, ribbonMesh);
  headGroup.add(hatSombrero);

  const hatGorra = new THREE.Group();
  hatGorra.position.set(0, 0.362, -0.004);
  const gorraMat = new THREE.MeshStandardMaterial({
    color: 0xc2522c,
    roughness: 0.74,
    bumpMap: fabricBump,
    bumpScale: 0.008,
  });
  const capDome = new THREE.Mesh(geo.gorraDome, gorraMat);
  capDome.castShadow = castShadow;
  // Inner sweatband rim prevents any skin slice from peeking under the cap edge
  const capBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.018, 8, 26),
    new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.9 }),
  );
  capBand.rotation.x = Math.PI / 2;
  capBand.scale.set(1.03, 1.11, 1.0);
  capBand.position.y = 0.004;
  const visor = new THREE.Mesh(geo.gorraVisor, gorraMat);
  visor.castShadow = castShadow;
  hatGorra.add(capDome, capBand, visor);
  headGroup.add(hatGorra);

  // Beret ("boina") with snug leather headband
  const hatBoina = new THREE.Group();
  hatBoina.position.set(-0.012, 0.422, -0.006);
  hatBoina.rotation.z = 0.14;
  const boinaMat = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.88, bumpMap: fabricBump, bumpScale: 0.01 });
  const boinaBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.184, 0.182, 0.055, 24),
    new THREE.MeshStandardMaterial({ color: 0x241a18, roughness: 0.68 }),
  );
  boinaBand.scale.set(1.0, 1.0, 1.08);
  boinaBand.position.y = -0.036;
  const boinaBody = new THREE.Mesh(new THREE.SphereGeometry(0.214, 22, 14), boinaMat);
  boinaBody.scale.set(1.06, 0.46, 1.08);
  boinaBody.position.y = 0.016;
  const boinaStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.045, 8), boinaMat);
  boinaStem.position.y = 0.105;
  hatBoina.add(boinaBand, boinaBody, boinaStem);
  headGroup.add(hatBoina);

  // Knit Beanie ("beanie") — thick ribbed cuff wraps COMPLETELY outside the forehead!
  const hatBeanie = new THREE.Group();
  hatBeanie.position.set(0, 0.352, -0.004);
  const beanieMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.94,
    bumpMap: fabricBump,
    bumpScale: 0.022,
  });
  const bDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.184, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    beanieMat,
  );
  bDome.scale.set(1.04, 1.12, 1.12);
  bDome.position.y = 0.012;
  const bCuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.178, 0.036, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95, bumpMap: fabricBump, bumpScale: 0.026 }),
  );
  bCuff.rotation.x = Math.PI / 2;
  bCuff.scale.set(1.04, 1.12, 1.0);
  bCuff.position.y = 0.014;
  const bPom = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), beanieMat);
  bPom.position.y = 0.228;
  hatBeanie.add(bDome, bCuff, bPom);
  headGroup.add(hatBeanie);

  // Headband ("bandana") — clean radial clearance outside forehead (zero z-fighting!)
  const hatBandana = new THREE.Group();
  hatBandana.position.set(0, 0.365, 0);
  const bandRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.179, 0.178, 0.056, 26, 1, false),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.72, bumpMap: fabricBump, bumpScale: 0.008 }),
  );
  bandRing.scale.set(1.01, 1.0, 1.1);
  hatBandana.add(bandRing);
  headGroup.add(hatBandana);

  // Sport Visor ("visera")
  const hatVisera = new THREE.Group();
  hatVisera.position.set(0, 0.368, -0.004);
  const visBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.183, 0.182, 0.048, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, side: THREE.DoubleSide }),
  );
  visBand.scale.set(1.02, 1.0, 1.09);
  const visBrim = new THREE.Mesh(
    geo.gorraVisor,
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.38 }),
  );
  hatVisera.add(visBand, visBrim);
  headGroup.add(hatVisera);

  // Fashion Crown ("corona")
  const hatCorona = new THREE.Group();
  hatCorona.position.set(0, 0.455, 0);
  const crownBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.152, 0.138, 0.082, 18),
    brassMat,
  );
  hatCorona.add(crownBase);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.072, 6), brassMat);
    spike.position.set(Math.cos(ang) * 0.132, 0.064, Math.sin(ang) * 0.132);
    hatCorona.add(spike);
  }
  headGroup.add(hatCorona);

  // ----- Boutique Accessories (Glasses, Scarf, Backpack, Gold Chain, Headphones) -----
  const accGlasses = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.25, metalness: 0.72 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.82,
  });
  const glassBridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.011, 0.01), frameMat);
  glassBridge.position.set(0, 0.296, 0.186);
  accGlasses.add(glassBridge);
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.034, 0.012), lensMat);
    lens.position.set(side * 0.056, 0.295, 0.185);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.04, 0.008), frameMat);
    rim.position.set(side * 0.056, 0.295, 0.183);
    accGlasses.add(rim, lens);
  }
  headGroup.add(accGlasses);

  const accScarf = new THREE.Group();
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.88 });
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.042, 8, 20), scarfMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.set(0, 0.695, 0.01);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.24, 0.025), scarfMat);
  scarfTail.position.set(0.06, 0.56, 0.195);
  scarfTail.rotation.z = 0.08;
  accScarf.add(scarfRing, scarfTail);
  upperBody.add(accScarf);

  const accBackpack = new THREE.Group();
  const packMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.36, 0.14), packMat);
  packBody.position.set(0, 0.39, -0.22);
  packBody.castShadow = castShadow;
  const packPocket = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.16, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }),
  );
  packPocket.position.set(0, 0.31, -0.3);
  accBackpack.add(packBody, packPocket);
  upperBody.add(accBackpack);

  const accChain = new THREE.Group();
  const chainTorus = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.014, 8, 20), brassMat);
  chainTorus.rotation.x = Math.PI * 0.42;
  chainTorus.position.set(0, 0.635, 0.045);
  const chainPendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), brassMat);
  chainPendant.position.set(0, 0.54, 0.188);
  accChain.add(chainTorus, chainPendant);
  upperBody.add(accChain);

  const accHeadphones = new THREE.Group();
  const hpBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.175, 0.016, 8, 22, Math.PI),
    darkSlateMat,
  );
  hpBand.position.set(0, 0.285, -0.006);
  accHeadphones.add(hpBand);
  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.036, 14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.4 }),
    );
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.168, 0.268, -0.006);
    accHeadphones.add(cup);
  }
  headGroup.add(accHeadphones);

  const labelSlot = new THREE.Group();
  labelSlot.position.y = 3.18;
  group.add(labelSlot);

  const setAppearance = (shirtColor: string, hatStyle: string, extras?: AvatarAppearanceExtras) => {
    torsoMat.color.set(shirtColor || '#C2522C');
    if (extras?.pantsColor) {
      pantsMat.color.set(extras.pantsColor);
    } else if (options.isSelf) {
      pantsMat.color.setHex(0x1e293b);
    }

    const hat = isMasked ? 'ninguno' : hatStyle || 'ninguno';
    hatSombrero.visible = hat === 'sombrero' || hat === 'fedora';
    if (hat === 'fedora') {
      sombMat.color.setHex(0xeadbc8);
      sombRibbonMat.color.setHex(0x451a03);
    } else {
      sombMat.color.setHex(0x201a16);
      sombRibbonMat.color.setHex(0xc2522c);
    }

    hatGorra.visible = hat === 'gorra' || hat === 'gorra-blanca' || hat === 'gorra-negra';
    if (hat === 'gorra-blanca') gorraMat.color.setHex(0xf8fafc);
    else if (hat === 'gorra-negra') gorraMat.color.setHex(0x18181b);
    else gorraMat.color.setHex(0xc2522c);

    hatBoina.visible = hat === 'boina';
    hatBeanie.visible = hat === 'beanie';
    hatBandana.visible = hat === 'bandana';
    hatVisera.visible = hat === 'visera';
    hatCorona.visible = hat === 'corona';

    const fullCoverHat =
      hatSombrero.visible || hatGorra.visible || hatBoina.visible || hatBeanie.visible;
    hairCap.visible = !isMasked && !fullCoverHat;
    hairBack.visible = !isMasked && !fullCoverHat;
    hairFringe.visible = !isMasked && !fullCoverHat;

    // Accessory styling
    const acc = isMasked ? 'ninguno' : extras?.accessory || 'ninguno';
    const hasNpcGlasses = !options.isSelf && !isMasked && acc === 'ninguno' && (variantHash >> 6) % 5 === 0;
    accGlasses.visible =
      !isMasked && (hasNpcGlasses || acc === 'gafas' || acc === 'gafas-aviador' || acc === 'gafas-oro');
    if (acc === 'gafas-oro') {
      frameMat.color.setHex(0xeab308);
      lensMat.color.setHex(0x451a03);
    } else if (acc === 'gafas-aviador') {
      frameMat.color.setHex(0xcbd5e1);
      lensMat.color.setHex(0x0f172a);
    } else {
      frameMat.color.setHex(0x18181b);
      lensMat.color.setHex(0x0f172a);
    }
    accScarf.visible = !isMasked && acc === 'bufanda';
    accBackpack.visible = !isMasked && acc === 'mochila';
    accChain.visible = !isMasked && acc === 'cadena';
    accHeadphones.visible = !isMasked && acc === 'auriculares';

    // Outfit overlay styling
    const outfit = isMasked ? 'default' : extras?.outfitStyle || 'default';
    suitGroup.visible = outfit === 'traje';
    streetwearGroup.visible = outfit === 'streetwear';
    gabardinaGroup.visible = outfit === 'gabardina';
    chalecoGroup.visible = outfit === 'chaleco';
    const isTrack = outfit === 'chandal';
    lLeg.trackStripeThigh.visible = isTrack;
    rLeg.trackStripeThigh.visible = isTrack;
    lLeg.trackStripeCalf.visible = isTrack;
    rLeg.trackStripeCalf.visible = isTrack;
    lArm.sleeveStripe.visible = isTrack;
    rArm.sleeveStripe.visible = isTrack;
  };

  setAppearance(options.shirtColor, options.hatStyle, {
    accessory: options.accessory,
    pantsColor: options.pantsColor,
    outfitStyle: options.outfitStyle,
  });

  // Smooth walk cycle blender for natural human locomotion
  let walkBlend = 0;

  const animateWalk = (elapsed: number, moving: boolean, yawRad?: number) => {
    bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 0, 0.25);
    if (yawRad !== undefined) {
      bodyPivot.rotation.y = yawRad;
    }

    walkBlend = THREE.MathUtils.lerp(walkBlend, moving ? 1 : 0, moving ? 0.22 : 0.16);
    const phase = elapsed * 9.2;
    const stride = Math.sin(phase) * walkBlend;
    const cosBounce = (Math.cos(phase * 2) - 1) * 0.02 * walkBlend;
    const idleBreath = Math.sin(elapsed * 2.1) * (1 - walkBlend);

    // Legs with natural swing-phase knee bend & heel strike
    lLeg.hip.rotation.x = stride * 0.52;
    rLeg.hip.rotation.x = -stride * 0.52;
    lLeg.hip.rotation.z = THREE.MathUtils.lerp(lLeg.hip.rotation.z, 0, 0.24);
    rLeg.hip.rotation.z = THREE.MathUtils.lerp(rLeg.hip.rotation.z, 0, 0.24);
    lLeg.kneeGroup.rotation.x = Math.max(0, -stride) * 0.65 + 0.04;
    rLeg.kneeGroup.rotation.x = Math.max(0, stride) * 0.65 + 0.04;
    lLeg.shoeGroup.rotation.x = Math.max(-0.22, Math.min(0.25, -stride * 0.28));
    rLeg.shoeGroup.rotation.x = Math.max(-0.22, Math.min(0.25, stride * 0.28));

    // Opposite arms with clean outward clearance (-0.115 / +0.115 rad Z) so hands NEVER touch hips
    lArm.shoulder.rotation.x = -stride * 0.46;
    rArm.shoulder.rotation.x = stride * 0.46;
    lArm.shoulder.rotation.y = THREE.MathUtils.lerp(lArm.shoulder.rotation.y, 0, 0.24);
    rArm.shoulder.rotation.y = THREE.MathUtils.lerp(rArm.shoulder.rotation.y, 0, 0.24);
    lArm.elbow.rotation.x = -0.22 - Math.max(0, stride) * 0.34;
    rArm.elbow.rotation.x = -0.22 - Math.max(0, -stride) * 0.34;
    lArm.elbow.rotation.z = THREE.MathUtils.lerp(lArm.elbow.rotation.z, 0, 0.24);
    rArm.elbow.rotation.z = THREE.MathUtils.lerp(rArm.elbow.rotation.z, 0, 0.24);
    lArm.shoulder.rotation.z = THREE.MathUtils.lerp(lArm.shoulder.rotation.z, -0.115 - walkBlend * 0.03, 0.2);
    rArm.shoulder.rotation.z = THREE.MathUtils.lerp(rArm.shoulder.rotation.z, 0.115 + walkBlend * 0.03, 0.2);

    // Natural pelvis sway, upper torso counter-twist, and relaxed head glance
    bodyPivot.rotation.z = -stride * 0.028;
    bodyPivot.position.y = Math.max(-0.02, cosBounce + idleBreath * 0.012);
    upperBody.rotation.x = walkBlend * 0.055 + idleBreath * 0.014;
    upperBody.rotation.y = stride * 0.078;
    upperBody.rotation.z = THREE.MathUtils.lerp(upperBody.rotation.z, 0, 0.24);
    headGroup.rotation.y = -stride * 0.055 + Math.sin(elapsed * 0.85) * 0.05 * (1 - walkBlend);
    headGroup.rotation.x = -walkBlend * 0.03;
    headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, 0, 0.24);
  };

  const animateSwim = (elapsed: number, moving: boolean, yawRad?: number) => {
    if (yawRad !== undefined) {
      bodyPivot.rotation.y = yawRad;
    }
    bodyPivot.rotation.z = THREE.MathUtils.lerp(bodyPivot.rotation.z, 0, 0.2);
    if (moving) {
      const stroke = elapsed * 5.6;
      const kick = Math.sin(elapsed * 11.2);
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 1.18, 0.18);
      bodyPivot.position.y = Math.sin(elapsed * 3.8) * 0.04;
      upperBody.rotation.x = 0.08;
      upperBody.rotation.y = Math.sin(stroke) * 0.24;
      headGroup.rotation.x = -0.95;
      headGroup.rotation.y = -Math.sin(stroke) * 0.14;

      lArm.shoulder.rotation.x = Math.cos(stroke) * 1.1 - 0.55;
      rArm.shoulder.rotation.x = Math.cos(stroke + Math.PI) * 1.1 - 0.55;
      lArm.shoulder.rotation.z = 0.28 + Math.max(0, Math.sin(stroke)) * 0.35;
      rArm.shoulder.rotation.z = -0.28 - Math.max(0, -Math.sin(stroke)) * 0.35;
      lArm.elbow.rotation.x = -0.45 - Math.max(0, -Math.sin(stroke)) * 0.55;
      rArm.elbow.rotation.x = -0.45 - Math.max(0, Math.sin(stroke)) * 0.55;

      lLeg.hip.rotation.x = kick * 0.42;
      rLeg.hip.rotation.x = -kick * 0.42;
      lLeg.kneeGroup.rotation.x = Math.max(0, -kick) * 0.38;
      rLeg.kneeGroup.rotation.x = Math.max(0, kick) * 0.38;
    } else {
      const tread = elapsed * 3.4;
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 0.18, 0.15);
      bodyPivot.position.y = Math.sin(elapsed * 2.8) * 0.065;
      upperBody.rotation.x = 0.04;
      upperBody.rotation.y = Math.sin(tread * 0.6) * 0.08;
      headGroup.rotation.x = -0.18;
      headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.08;

      lArm.shoulder.rotation.x = -0.35 + Math.sin(tread) * 0.25;
      rArm.shoulder.rotation.x = -0.35 - Math.sin(tread) * 0.25;
      lArm.shoulder.rotation.z = 0.55 + Math.cos(tread) * 0.28;
      rArm.shoulder.rotation.z = -0.55 - Math.cos(tread) * 0.28;
      lArm.elbow.rotation.x = -0.55;
      rArm.elbow.rotation.x = -0.55;

      lLeg.hip.rotation.x = Math.sin(tread * 1.3) * 0.3;
      rLeg.hip.rotation.x = -Math.sin(tread * 1.3) * 0.3;
      lLeg.kneeGroup.rotation.x = 0.35;
      rLeg.kneeGroup.rotation.x = 0.35;
    }
  };

  const animateSurf = (
    elapsed: number,
    carving: number,
    yawRad?: number,
    airborne = false,
  ) => {
    const c = Math.max(-1, Math.min(1, carving));
    const stanceYaw = (yawRad ?? 0) + 1.18;
    bodyPivot.rotation.y = stanceYaw;
    bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 0.08 + (airborne ? 0.14 : 0), 0.22);
    bodyPivot.rotation.z = THREE.MathUtils.lerp(bodyPivot.rotation.z, -c * 0.22, 0.22);

    const waveBob = airborne ? 0 : Math.sin(elapsed * 4.2) * 0.025;
    const crouchDrop = airborne ? -0.09 : -0.06 - Math.abs(c) * 0.03;
    bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, crouchDrop + waveBob, 0.28);

    lLeg.hip.rotation.x = THREE.MathUtils.lerp(lLeg.hip.rotation.x, -0.36 - (airborne ? 0.28 : 0), 0.25);
    lLeg.kneeGroup.rotation.x = THREE.MathUtils.lerp(lLeg.kneeGroup.rotation.x, 0.62 + (airborne ? 0.35 : 0), 0.25);
    rLeg.hip.rotation.x = THREE.MathUtils.lerp(rLeg.hip.rotation.x, 0.22 - (airborne ? 0.24 : 0), 0.25);
    rLeg.kneeGroup.rotation.x = THREE.MathUtils.lerp(rLeg.kneeGroup.rotation.x, 0.56 + (airborne ? 0.38 : 0), 0.25);

    upperBody.rotation.y = THREE.MathUtils.lerp(upperBody.rotation.y, -0.78 + c * 0.25, 0.22);
    upperBody.rotation.x = THREE.MathUtils.lerp(upperBody.rotation.x, 0.16 + Math.abs(c) * 0.1, 0.22);

    headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, -0.38 + c * 0.15, 0.22);
    headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, -0.12, 0.22);

    const sway = Math.sin(elapsed * 3.1) * 0.08;
    lArm.shoulder.rotation.z = THREE.MathUtils.lerp(lArm.shoulder.rotation.z, -1.05 - c * 0.22 + sway, 0.2);
    rArm.shoulder.rotation.z = THREE.MathUtils.lerp(rArm.shoulder.rotation.z, 1.05 - c * 0.22 - sway, 0.2);
    lArm.shoulder.rotation.x = THREE.MathUtils.lerp(lArm.shoulder.rotation.x, -0.25 + Math.abs(c) * 0.15, 0.2);
    rArm.shoulder.rotation.x = THREE.MathUtils.lerp(rArm.shoulder.rotation.x, 0.18 - (airborne ? 0.45 : 0), 0.2);
    lArm.elbow.rotation.x = THREE.MathUtils.lerp(lArm.elbow.rotation.x, -0.45, 0.2);
    rArm.elbow.rotation.x = THREE.MathUtils.lerp(rArm.elbow.rotation.x, -0.38, 0.2);
  };

  const animateAwakening = (elapsed: number) => {
    const lookYaw = Math.sin(elapsed * 1.6) * 0.75;
    const lookPitch = -0.08 + Math.sin(elapsed * 0.8) * 0.08;
    headGroup.rotation.y = lookYaw;
    headGroup.rotation.x = lookPitch;
    upperBody.rotation.y = lookYaw * 0.35;
    upperBody.rotation.x = 0.12;
    bodyPivot.position.y = -0.06;
    lArm.shoulder.rotation.z = -1.1;
    rArm.shoulder.rotation.z = 1.1;
  };

  const animateEmote = (emoteId: AvatarEmoteId, emoteElapsed: number, yawRad?: number) => {
    if (yawRad !== undefined) {
      bodyPivot.rotation.y = yawRad;
    }
    const t = Math.max(0, emoteElapsed);
    const lerp = 0.28;

    let bodyX = 0;
    let bodyZ = 0;
    let bodyY = 0;
    let torsoX = 0;
    let torsoY = 0;
    let torsoZ = 0;
    let headX = 0;
    let headY = 0;
    let headZ = 0;
    let lShX = 0;
    let lShY = 0;
    let lShZ = -0.15;
    let lElX = -0.2;
    let lElZ = 0;
    let rShX = 0;
    let rShY = 0;
    let rShZ = 0.15;
    let rElX = -0.2;
    let rElZ = 0;
    let lHipX = 0;
    let lHipZ = -0.06;
    let lKneeX = 0.06;
    let rHipX = 0;
    let rHipZ = 0.06;
    let rKneeX = 0.06;

    if (emoteId === 'floss') {
      const beat = t * 6.6;
      const swing = Math.sin(beat);
      const frontBack = Math.cos(beat * 2);
      torsoZ = -swing * 0.24;
      bodyZ = swing * 0.14;
      bodyY = Math.abs(Math.cos(beat)) * 0.045 - 0.03;
      lShZ = -0.22 + swing * 0.62;
      rShZ = 0.22 + swing * 0.62;
      lShX = frontBack * 0.44 - 0.06;
      rShX = -frontBack * 0.44 - 0.06;
      lElX = -0.12;
      rElX = -0.12;
      lHipZ = -0.14;
      rHipZ = 0.14;
      lKneeX = 0.12 + Math.abs(swing) * 0.16;
      rKneeX = 0.12 + Math.abs(swing) * 0.16;
      headY = -swing * 0.12;
    } else if (emoteId === 'victory') {
      const beat = t * 7.4;
      const step = Math.sin(beat);
      const hop = Math.abs(Math.sin(beat));
      bodyY = hop * 0.16;
      torsoZ = step * 0.15;
      torsoY = step * 0.26;
      headY = -step * 0.16;
      headX = -0.1;
      lHipX = -Math.max(0, step) * 0.78;
      lKneeX = Math.max(0, step) * 0.96 + 0.1;
      rHipX = -Math.max(0, -step) * 0.78;
      rKneeX = Math.max(0, -step) * 0.96 + 0.1;
      lHipZ = -0.12;
      rHipZ = 0.12;
      lShZ = -1.65 - Math.max(0, step) * 0.95;
      rShZ = 1.65 + Math.max(0, -step) * 0.95;
      lShX = -0.28;
      rShX = -0.28;
      lElX = -0.58;
      rElX = -0.58;
    } else if (emoteId === 'disco') {
      const cycle = t * 3.8;
      const dir = Math.sin(cycle) >= 0 ? 1 : -1;
      const pulse = Math.abs(Math.sin(cycle * 2));
      bodyY = -0.05 + pulse * 0.065;
      torsoZ = -dir * 0.22;
      torsoY = dir * 0.14;
      headZ = dir * 0.12;
      headX = -0.08;
      lHipZ = -0.18;
      rHipZ = 0.18;
      lKneeX = 0.22 + pulse * 0.18;
      rKneeX = 0.22 + pulse * 0.18;
      if (dir > 0) {
        rShZ = 2.48 + pulse * 0.22;
        rShX = -0.35;
        rElX = -0.12;
        lShZ = -0.68;
        lElX = -1.35;
        lElZ = 0.78;
      } else {
        lShZ = -2.48 - pulse * 0.22;
        lShX = -0.35;
        lElX = -0.12;
        rShZ = 0.68;
        rElX = -1.35;
        rElZ = -0.78;
      }
    } else if (emoteId === 'robot') {
      const stepRaw = t * 3.2;
      const idx = Math.floor(stepRaw) % 4;
      const prevIdx = (idx + 3) % 4;
      const f = stepRaw - Math.floor(stepRaw);
      const snap = Math.min(1, f / 0.26);
      const eased = snap * snap * (3 - 2 * snap);
      const poses = [
        // [lShZ, lShX, lElX, rShZ, rShX, rElX, torsoY, headY, headZ]
        [-1.45, -0.1, -1.45, 0.25, -1.35, -1.35, 0.28, -0.32, 0.08],
        [-0.25, -1.35, -1.35, 1.45, -0.1, -1.45, -0.28, 0.32, -0.08],
        [-1.55, 0, -1.5, 1.55, 0, -1.5, 0, 0, 0.2],
        [-1.35, -1.2, -0.2, 1.35, -1.2, -0.2, 0.16, -0.24, -0.16],
      ];
      const p0 = poses[prevIdx];
      const p1 = poses[idx];
      lShZ = THREE.MathUtils.lerp(p0[0], p1[0], eased);
      lShX = THREE.MathUtils.lerp(p0[1], p1[1], eased);
      lElX = THREE.MathUtils.lerp(p0[2], p1[2], eased);
      rShZ = THREE.MathUtils.lerp(p0[3], p1[3], eased);
      rShX = THREE.MathUtils.lerp(p0[4], p1[4], eased);
      rElX = THREE.MathUtils.lerp(p0[5], p1[5], eased);
      torsoY = THREE.MathUtils.lerp(p0[6], p1[6], eased);
      headY = THREE.MathUtils.lerp(p0[7], p1[7], eased);
      headZ = THREE.MathUtils.lerp(p0[8], p1[8], eased);
      bodyY = -0.04;
      lHipZ = -0.12;
      rHipZ = 0.12;
      lKneeX = 0.14;
      rKneeX = 0.14;
    } else if (emoteId === 'dab') {
      const pulse = Math.sin(t * 5.8) * 0.03;
      bodyY = -0.14 + pulse;
      torsoX = 0.18;
      torsoZ = -0.16;
      headX = 0.54;
      headY = 0.44;
      headZ = 0.14;
      rShZ = 2.08;
      rShX = -0.42;
      rElX = -0.05;
      lShX = -1.36;
      lShZ = 0.55;
      lElX = -1.55;
      lElZ = 0.65;
      lHipZ = -0.28;
      rHipZ = 0.28;
      lHipX = -0.26;
      rHipX = -0.26;
      lKneeX = 0.52;
      rKneeX = 0.52;
    } else if (emoteId === 'flip') {
      const dur = 2.0;
      const u = Math.min(1, t / dur);
      if (u < 0.16) {
        const w = u / 0.16;
        bodyY = -0.18 * w;
        torsoX = 0.25 * w;
        lHipX = -0.45 * w;
        rHipX = -0.45 * w;
        lKneeX = 0.85 * w;
        rKneeX = 0.85 * w;
        lShX = 0.8 * w;
        rShX = 0.8 * w;
      } else if (u < 0.74) {
        const air = (u - 0.16) / 0.58;
        bodyY = Math.sin(air * Math.PI) * 2.15;
        bodyX = -air * Math.PI * 2;
        lHipX = -0.95;
        rHipX = -0.95;
        lKneeX = 1.45;
        rKneeX = 1.45;
        lShX = -1.2;
        rShX = -1.2;
        lElX = -1.3;
        rElX = -1.3;
      } else {
        const land = (u - 0.74) / 0.26;
        const settle = Math.sin(land * Math.PI);
        bodyY = -0.16 * settle;
        lHipZ = -0.2;
        rHipZ = 0.2;
        lKneeX = 0.45 * settle + 0.08;
        rKneeX = 0.45 * settle + 0.08;
        lShZ = -1.95 * (1 - settle * 0.4);
        rShZ = 1.95 * (1 - settle * 0.4);
        lElX = -0.25;
        rElX = -0.25;
        headX = -0.1;
      }
    } else if (emoteId === 'saludo') {
      const wave = Math.sin(t * 9.8);
      bodyY = Math.abs(Math.sin(t * 4.5)) * 0.04;
      torsoZ = -0.08;
      headZ = wave * 0.1;
      headX = -0.08;
      rShZ = 2.38 + wave * 0.34;
      rShX = -0.24;
      rElX = -0.58 + Math.cos(t * 9.8) * 0.24;
      lShZ = -0.58;
      lElX = -1.12;
      lElZ = 0.55;
      lHipZ = -0.1;
      rHipZ = 0.1;
      lKneeX = 0.1;
      rKneeX = 0.1;
    } else if (emoteId === 'risa') {
      const clap = Math.abs(Math.sin(t * 10.5));
      bodyY = Math.abs(Math.sin(t * 5.25)) * 0.065;
      torsoX = 0.06;
      headX = -0.1 + Math.sin(t * 10.5) * 0.12;
      lShX = -1.06;
      rShX = -1.06;
      lShZ = 0.2 - clap * 0.28;
      rShZ = -0.2 + clap * 0.28;
      lElX = -1.08;
      rElX = -1.08;
      lElZ = 0.52;
      rElZ = -0.52;
      lHipZ = -0.1;
      rHipZ = 0.1;
      lKneeX = 0.12 + clap * 0.08;
      rKneeX = 0.12 + clap * 0.08;
    }

    if (emoteId === 'flip') {
      bodyPivot.rotation.x = bodyX;
      bodyPivot.position.y = bodyY;
    } else {
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, bodyX, lerp);
      bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, bodyY, lerp);
    }
    bodyPivot.rotation.z = THREE.MathUtils.lerp(bodyPivot.rotation.z, bodyZ, lerp);
    upperBody.rotation.x = THREE.MathUtils.lerp(upperBody.rotation.x, torsoX, lerp);
    upperBody.rotation.y = THREE.MathUtils.lerp(upperBody.rotation.y, torsoY, lerp);
    upperBody.rotation.z = THREE.MathUtils.lerp(upperBody.rotation.z, torsoZ, lerp);
    headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, headX, lerp);
    headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, headY, lerp);
    headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, headZ, lerp);

    lArm.shoulder.rotation.x = THREE.MathUtils.lerp(lArm.shoulder.rotation.x, lShX, lerp);
    lArm.shoulder.rotation.y = THREE.MathUtils.lerp(lArm.shoulder.rotation.y, lShY, lerp);
    lArm.shoulder.rotation.z = THREE.MathUtils.lerp(lArm.shoulder.rotation.z, lShZ, lerp);
    lArm.elbow.rotation.x = THREE.MathUtils.lerp(lArm.elbow.rotation.x, lElX, lerp);
    lArm.elbow.rotation.z = THREE.MathUtils.lerp(lArm.elbow.rotation.z, lElZ, lerp);

    rArm.shoulder.rotation.x = THREE.MathUtils.lerp(rArm.shoulder.rotation.x, rShX, lerp);
    rArm.shoulder.rotation.y = THREE.MathUtils.lerp(rArm.shoulder.rotation.y, rShY, lerp);
    rArm.shoulder.rotation.z = THREE.MathUtils.lerp(rArm.shoulder.rotation.z, rShZ, lerp);
    rArm.elbow.rotation.x = THREE.MathUtils.lerp(rArm.elbow.rotation.x, rElX, lerp);
    rArm.elbow.rotation.z = THREE.MathUtils.lerp(rArm.elbow.rotation.z, rElZ, lerp);

    lLeg.hip.rotation.x = THREE.MathUtils.lerp(lLeg.hip.rotation.x, lHipX, lerp);
    lLeg.hip.rotation.z = THREE.MathUtils.lerp(lLeg.hip.rotation.z, lHipZ, lerp);
    lLeg.kneeGroup.rotation.x = THREE.MathUtils.lerp(lLeg.kneeGroup.rotation.x, lKneeX, lerp);
    lLeg.shoeGroup.rotation.x = THREE.MathUtils.lerp(lLeg.shoeGroup.rotation.x, 0, lerp);

    rLeg.hip.rotation.x = THREE.MathUtils.lerp(rLeg.hip.rotation.x, rHipX, lerp);
    rLeg.hip.rotation.z = THREE.MathUtils.lerp(rLeg.hip.rotation.z, rHipZ, lerp);
    rLeg.kneeGroup.rotation.x = THREE.MathUtils.lerp(rLeg.kneeGroup.rotation.x, rKneeX, lerp);
    rLeg.shoeGroup.rotation.x = THREE.MathUtils.lerp(rLeg.shoeGroup.rotation.x, 0, lerp);
  };

  return {
    group,
    bodyPivot,
    leftLeg: lLeg.hip,
    rightLeg: rLeg.hip,
    leftArm: lArm.shoulder,
    rightArm: rArm.shoulder,
    torsoMat,
    hatSombrero,
    hatGorra,
    selfRing,
    labelSlot,
    setAppearance,
    animateWalk,
    animateSwim,
    animateSurf,
    animateAwakening,
    animateEmote,
  };
}
