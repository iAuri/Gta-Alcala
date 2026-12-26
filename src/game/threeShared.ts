import * as THREE from 'three';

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

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir },
      uZenithColor: { value: new THREE.Color('#3B7CC4') },
      uMidSkyColor: { value: new THREE.Color('#86BBE8') },
      uHorizonColor: { value: new THREE.Color('#DCE9F2') },
      uGroundColor: { value: new THREE.Color('#C4C1AE') },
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
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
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

        // Soft wispy high Mediterranean cirrus clouds
        if (d.y > 0.04) {
          vec2 cuv = d.xz / (d.y + 0.18) * 1.45;
          float c1 = vnoise(cuv * 1.3 + vec2(2.1, -0.7));
          float c2 = vnoise(cuv * 2.9 - vec2(1.4, 3.2));
          float cloud = smoothstep(0.56, 0.84, c1 * 0.65 + c2 * 0.35);
          cloud *= smoothstep(0.04, 0.22, d.y) * smoothstep(0.95, 0.38, d.y);
          sky = mix(sky, vec3(0.99, 0.98, 0.95), cloud * 0.42);
        }

        // Warm Mie sun glow + subtle sun disc
        float sunCos = max(dot(d, uSunDir), 0.0);
        sky += vec3(1.0, 0.91, 0.72) * pow(sunCos, 10.0) * 0.28;
        sky += vec3(1.0, 0.96, 0.85) * pow(sunCos, 96.0) * 0.55;
        sky += vec3(1.0, 0.99, 0.94) * smoothstep(0.9985, 0.9996, sunCos) * 1.4;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export function createStudioRenderer(container: HTMLElement): StudioRendererBundle {
  const isSoftwareGl = detectSoftwareGl();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
  const maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 1);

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
  canvas.width = cw;
  canvas.height = ch;

  ctx.fillStyle = opts.bg ?? 'rgba(36, 30, 26, 0.88)';
  ctx.strokeStyle = opts.border ?? 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(3, 3, cw - 6, ch - 6, 12);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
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
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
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

  canvas.width = cw;
  canvas.height = ch;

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
  tex.minFilter = THREE.LinearFilter;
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
    if (spr.isSprite && spr.material) {
      spr.material.map?.dispose();
      spr.material.dispose();
    }
  });
}

// ---------------------------------------------------------------------------
// Shared cached textures & sculpted geometries for realistic human characters
// ---------------------------------------------------------------------------
let _cachedShadowTex: THREE.CanvasTexture | null = null;
let _cachedFabricBump: THREE.CanvasTexture | null = null;
let _cachedShirtTex: THREE.CanvasTexture | null = null;
let _cachedDenimTex: THREE.CanvasTexture | null = null;
let _cachedSkinDetailTex: THREE.CanvasTexture | null = null;
let _cachedSkinBump: THREE.CanvasTexture | null = null;
let _cachedSkinRoughness: THREE.CanvasTexture | null = null;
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

function getSkinDetailTexture(): THREE.CanvasTexture {
  if (_cachedSkinDetailTex) return _cachedSkinDetailTex;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const macro = (periodicFbm(x / s, y / s, 4, 3, 811) - 0.5) * 16;
      const pore = (periodicHash(x, y, s, 829) - 0.5) * 9;
      const r = Math.max(220, Math.min(255, Math.round(246 + macro + pore)));
      const g = Math.max(210, Math.min(252, Math.round(240 + macro * 0.85 + pore)));
      const b = Math.max(202, Math.min(248, Math.round(235 + macro * 0.7 + pore)));
      const idx = (y * s + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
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
  _cachedSkinDetailTex = tex;
  return tex;
}

function getSkinBumpTexture(): THREE.CanvasTexture {
  if (_cachedSkinBump) return _cachedSkinBump;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const n = periodicHash(x, y, s, 777);
      const micro = periodicFbm(x / s, y / s, 12, 2, 733);
      const g = Math.max(0, Math.min(255, Math.round(112 + n * 24 + (micro - 0.5) * 28)));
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
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  _cachedSkinBump = tex;
  return tex;
}

function getSkinRoughnessTexture(): THREE.CanvasTexture {
  if (_cachedSkinRoughness) return _cachedSkinRoughness;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const m = periodicFbm(x / s, y / s, 6, 3, 911);
      const g = Math.max(150, Math.min(235, Math.round(178 + (m - 0.5) * 48)));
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
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  _cachedSkinRoughness = tex;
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
  eyelid: THREE.BufferGeometry;
  lipUpper: THREE.BufferGeometry;
  lipLower: THREE.BufferGeometry;
  hairCap: THREE.BufferGeometry;
  hairFringe: THREE.BufferGeometry;
  sideburn: THREE.BufferGeometry;
  sombreroGeo: THREE.BufferGeometry;
  sombreroRibbon: THREE.BufferGeometry;
  gorraDome: THREE.BufferGeometry;
  gorraVisor: THREE.BufferGeometry;
  shadowDisc: THREE.BufferGeometry;
}

let _humanGeo: HumanGeoCache | null = null;

function getHumanGeometries(): HumanGeoCache {
  if (_humanGeo) return _humanGeo;

  // Tapered anatomical thigh (pivoted at hip y = 0, extends down to -0.56)
  const thigh = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.05),
        new THREE.Vector2(0.118, 0.03),
        new THREE.Vector2(0.132, -0.08),
        new THREE.Vector2(0.124, -0.26),
        new THREE.Vector2(0.104, -0.46),
        new THREE.Vector2(0.092, -0.56),
        new THREE.Vector2(0.0, -0.57),
      ],
      14,
    ),
  );

  // Tapered calf / shin (pivoted at knee y = 0, extends down to -0.56)
  const calf = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.02),
        new THREE.Vector2(0.088, 0.0),
        new THREE.Vector2(0.098, -0.14),
        new THREE.Vector2(0.091, -0.28),
        new THREE.Vector2(0.072, -0.46),
        new THREE.Vector2(0.062, -0.55),
        new THREE.Vector2(0.0, -0.56),
      ],
      14,
    ),
  );

  const knee = markShared(new THREE.SphereGeometry(0.092, 12, 10));

  // Sculpted sneaker/boot (sole + rounded toe upper)
  const shoeSole = markShared(new THREE.BoxGeometry(0.165, 0.045, 0.34));
  shoeSole.translate(0, 0.022, 0.065);
  const shoeUpper = markShared(new THREE.CapsuleGeometry(0.078, 0.16, 6, 12));
  shoeUpper.rotateX(Math.PI / 2);
  shoeUpper.scale(1.02, 0.72, 1.0);
  shoeUpper.translate(0, 0.075, 0.075);

  // Sculpted adult male/unisex torso (broad shoulders/chest, natural waist taper)
  const torso = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.21, 0.02),
        new THREE.Vector2(0.20, 0.16),
        new THREE.Vector2(0.235, 0.36),
        new THREE.Vector2(0.268, 0.52),
        new THREE.Vector2(0.245, 0.61),
        new THREE.Vector2(0.12, 0.65),
        new THREE.Vector2(0.0, 0.66),
      ],
      18,
    ),
  );
  torso.scale(1.22, 1.0, 0.74);

  // Contoured hips / pelvis sitting snugly under belt
  const pelvis = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.14),
        new THREE.Vector2(0.205, -0.12),
        new THREE.Vector2(0.228, -0.02),
        new THREE.Vector2(0.212, 0.08),
        new THREE.Vector2(0.0, 0.1),
      ],
      16,
    ),
  );
  pelvis.scale(1.2, 1.0, 0.78);

  const collar = markShared(new THREE.TorusGeometry(0.112, 0.026, 8, 18));
  collar.rotateX(Math.PI / 2);
  collar.scale(1.08, 1.0, 0.96);

  const belt = markShared(new THREE.CylinderGeometry(0.218, 0.222, 0.055, 18));
  belt.scale(1.2, 1.0, 0.77);

  const buckle = markShared(new THREE.BoxGeometry(0.082, 0.058, 0.028));

  // Shoulder deltoid cap + short sleeve + bare biceps/elbow + tapered forearm + hand
  const shoulderCap = markShared(new THREE.SphereGeometry(0.112, 12, 10));
  shoulderCap.scale(0.95, 1.04, 0.92);

  const upperSleeve = markShared(new THREE.CylinderGeometry(0.096, 0.088, 0.23, 12));
  upperSleeve.translate(0, -0.115, 0);

  const upperSkinArm = markShared(new THREE.CylinderGeometry(0.078, 0.068, 0.2, 12));
  upperSkinArm.translate(0, -0.27, 0);

  const forearm = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.02),
        new THREE.Vector2(0.068, 0.0),
        new THREE.Vector2(0.072, -0.08),
        new THREE.Vector2(0.056, -0.24),
        new THREE.Vector2(0.048, -0.31),
        new THREE.Vector2(0.0, -0.32),
      ],
      12,
    ),
  );

  const hand = markShared(new THREE.SphereGeometry(0.058, 10, 8));
  hand.scale(0.68, 1.18, 0.92);
  hand.translate(0, -0.37, 0.01);

  const thumb = markShared(new THREE.CapsuleGeometry(0.018, 0.04, 4, 6));
  thumb.rotateX(0.45);
  thumb.translate(0, -0.355, 0.052);

  // Neck tapering slightly into skull base
  const neck = markShared(new THREE.CylinderGeometry(0.078, 0.095, 0.2, 14));

  // Anatomically sculpted human skull (chin → jaw → cheeks → brow → cranium, NOT a sphere!)
  const head = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, -0.195), // chin bottom
        new THREE.Vector2(0.062, -0.185),
        new THREE.Vector2(0.112, -0.145), // jawline
        new THREE.Vector2(0.142, -0.08), // lower cheeks
        new THREE.Vector2(0.156, 0.0), // cheekbones
        new THREE.Vector2(0.16, 0.085), // temples / brow
        new THREE.Vector2(0.152, 0.165), // forehead
        new THREE.Vector2(0.118, 0.222), // upper cranium
        new THREE.Vector2(0.062, 0.25),
        new THREE.Vector2(0.0, 0.258),
      ],
      20,
    ),
  );
  head.scale(0.95, 1.0, 1.09);

  // Sculpted ears
  const ear = markShared(new THREE.SphereGeometry(0.044, 8, 8));
  ear.scale(0.42, 1.15, 0.72);

  // Subtle nose bridge + tip
  const nose = markShared(new THREE.ConeGeometry(0.028, 0.098, 6));
  nose.scale(0.82, 1.0, 1.15);
  nose.rotateX(0.28);

  // Sculpted arched eyebrow
  const brow = markShared(new THREE.BoxGeometry(0.064, 0.015, 0.022));

  // Multi-layer realistic eyes
  const sclera = markShared(new THREE.SphereGeometry(0.028, 12, 10));
  sclera.scale(1.12, 0.78, 0.65);
  const iris = markShared(new THREE.CircleGeometry(0.0145, 14));
  const pupil = markShared(new THREE.CircleGeometry(0.0072, 10));
  const eyelid = markShared(new THREE.SphereGeometry(0.031, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45));
  eyelid.scale(1.15, 0.85, 0.72);

  // Subtle realistic lips
  const lipUpper = markShared(new THREE.CapsuleGeometry(0.009, 0.044, 4, 8));
  lipUpper.rotateZ(Math.PI / 2);
  lipUpper.scale(1.0, 0.72, 0.68);
  const lipLower = markShared(new THREE.CapsuleGeometry(0.011, 0.036, 4, 8));
  lipLower.rotateZ(Math.PI / 2);
  lipLower.scale(1.0, 0.82, 0.72);

  // Layered realistic hair cap wrapping cranium, back, and sides cleanly (never below brow line!)
  const hairCap = markShared(
    new THREE.SphereGeometry(0.162, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.49),
  );
  hairCap.scale(0.95, 0.92, 1.08);

  const hairFringe = markShared(new THREE.SphereGeometry(0.105, 14, 10));
  hairFringe.scale(1.06, 0.24, 0.56);

  const sideburn = markShared(new THREE.BoxGeometry(0.026, 0.1, 0.044));

  // Crisp Sombrero Cordobés felt silhouette (LatheGeometry with smooth flat brim & subtle crown)
  const sombreroGeo = markShared(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.18),
        new THREE.Vector2(0.175, 0.175),
        new THREE.Vector2(0.188, 0.155),
        new THREE.Vector2(0.195, 0.03),
        new THREE.Vector2(0.39, 0.025),
        new THREE.Vector2(0.415, 0.032),
        new THREE.Vector2(0.415, 0.012),
        new THREE.Vector2(0.39, 0.0),
        new THREE.Vector2(0.18, 0.0),
      ],
      28,
    ),
  );
  const sombreroRibbon = markShared(new THREE.CylinderGeometry(0.199, 0.2, 0.038, 24));

  // Low-profile athletic Gorra de Feria
  const gorraDome = markShared(
    new THREE.SphereGeometry(0.176, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
  );
  gorraDome.scale(0.99, 0.94, 1.15);

  const visorShape = new THREE.Shape();
  visorShape.absarc(0, 0, 0.165, Math.PI * 0.08, Math.PI * 0.92, false);
  visorShape.lineTo(-0.14, 0.18);
  visorShape.quadraticCurveTo(0, 0.26, 0.14, 0.18);
  const gorraVisor = markShared(
    new THREE.ExtrudeGeometry(visorShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
    }),
  );
  gorraVisor.rotateX(Math.PI / 2 + 0.12);
  gorraVisor.translate(0, 0.03, 0.09);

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
    eyelid,
    lipUpper,
    lipLower,
    hairCap,
    hairFringe,
    sideburn,
    sombreroGeo,
    sombreroRibbon,
    gorraDome,
    gorraVisor,
    shadowDisc,
  };
  return _humanGeo;
}

export interface AvatarRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  torsoMat: THREE.MeshPhysicalMaterial;
  hatSombrero: THREE.Group;
  hatGorra: THREE.Group;
  selfRing: THREE.Mesh | null;
  labelSlot: THREE.Group;
  setAppearance: (shirtColor: string, hatStyle: string) => void;
  animateWalk: (elapsed: number, moving: boolean, yawRad?: number) => void;
  animateSwim: (elapsed: number, moving: boolean, yawRad?: number) => void;
  animateSurf: (elapsed: number, carving: number, yawRad?: number, airborne?: boolean) => void;
}

const SKIN_TONES = [0xf2d1b6, 0xe6b898, 0xdba683, 0xebbfa0, 0xcf946d, 0xb87a52, 0x8f5d3c, 0x6b4226];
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
 * Semi-realistic, anatomically proportioned 3D human character rig (~7-head proportions,
 * sculpted cranium/jaw/nose/ears, multi-layer glossy eyes, hair, articulated elbows/knees,
 * hands, tailored shirt with collar & belt, sneakers, and natural walk kinematics).
 */
export function createAvatarRig(options: {
  shirtColor: string;
  hatStyle: string;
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
  const pantsHex = options.isSelf ? 0x1d3557 : PANTS_COLORS[(variantHash >> 3) % PANTS_COLORS.length];

  // Soft feathered radial contact shadow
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
  // Slight scale-up so realistic adult height reads heroically on the town map & Mundos
  bodyPivot.scale.setScalar(1.06);
  group.add(bodyPivot);

  const fabricBump = getFabricBumpTexture();
  const shirtTex = getShirtFabricTexture();
  const denimTex = getDenimTexture();
  const skinDetailTex = getSkinDetailTexture();
  const skinBump = getSkinBumpTexture();
  const skinRoughnessTex = getSkinRoughnessTexture();
  const hairTex = getHairTexture();
  const hairBump = getHairBumpTexture();
  const leatherTex = getLeatherTexture();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: skinHex,
    map: skinDetailTex,
    roughness: 0.72,
    roughnessMap: skinRoughnessTex,
    metalness: 0.0,
    specularIntensity: 0.24,
    sheen: 0.22,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0xc96b52),
    bumpMap: skinBump,
    bumpScale: 0.008,
  });

  const cheekBlushMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(skinHex).lerp(new THREE.Color(0xc76653), 0.26),
    map: skinDetailTex,
    roughness: 0.74,
    roughnessMap: skinRoughnessTex,
    metalness: 0.0,
    specularIntensity: 0.2,
    bumpMap: skinBump,
    bumpScale: 0.007,
  });

  const torsoMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.shirtColor || '#C2522C'),
    map: shirtTex,
    roughness: 0.92,
    metalness: 0.0,
    specularIntensity: 0.18,
    sheen: 0.42,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color(0xf5ece2),
    bumpMap: fabricBump,
    bumpScale: 0.018,
  });

  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: pantsHex,
    map: denimTex,
    roughness: 0.93,
    metalness: 0.0,
    specularIntensity: 0.16,
    sheen: 0.2,
    sheenRoughness: 0.92,
    bumpMap: fabricBump,
    bumpScale: 0.022,
  });

  const hairMat = new THREE.MeshPhysicalMaterial({
    color: hairHex,
    map: hairTex,
    bumpMap: hairBump,
    bumpScale: 0.024,
    roughness: 0.78,
    metalness: 0.0,
    specularIntensity: 0.3,
    sheen: 0.28,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color(0xefe2d0),
  });

  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    map: leatherTex,
    bumpMap: leatherTex,
    bumpScale: 0.012,
    roughness: 0.58,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a448, metalness: 0.88, roughness: 0.24 });
  const shoeUpperMat = new THREE.MeshStandardMaterial({
    color: 0x2a2420,
    map: leatherTex,
    bumpMap: leatherTex,
    bumpScale: 0.012,
    roughness: 0.68,
  });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xe3ddd2, roughness: 0.88 });
  const laceMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.9 });
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0xdcd2c2, roughness: 0.45, metalness: 0.08 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf3efe9, roughness: 0.26 });
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: variantHash % 3 === 0 ? 0x4f3524 : variantHash % 3 === 1 ? 0x3b5848 : 0x364961,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0a09 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xb16d5e, roughness: 0.62 });

  // ----- Articulated Legs (Hip → Thigh → Knee → Calf → Shoe with laces & cuff) -----
  const makeLeg = (sideX: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, 1.18, 0);

    const thighMesh = new THREE.Mesh(geo.thigh, pantsMat);
    thighMesh.castShadow = castShadow;
    hip.add(thighMesh);

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(0, -0.55, 0);
    const kneeMesh = new THREE.Mesh(geo.knee, pantsMat);
    kneeMesh.castShadow = castShadow;
    const calfMesh = new THREE.Mesh(geo.calf, pantsMat);
    calfMesh.castShadow = castShadow;
    const ankleCuff = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 6, 14), pantsMat);
    ankleCuff.rotation.x = Math.PI / 2;
    ankleCuff.position.y = -0.525;
    kneeGroup.add(kneeMesh, calfMesh, ankleCuff);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.63, 0);
    const soleMesh = new THREE.Mesh(geo.shoeSole, shoeSoleMat);
    soleMesh.castShadow = castShadow;
    const upperMesh = new THREE.Mesh(geo.shoeUpper, shoeUpperMat);
    upperMesh.castShadow = castShadow;
    const laceStrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.016, 0.095), laceMat);
    laceStrip.position.set(0, 0.125, 0.065);
    laceStrip.rotation.x = 0.22;
    shoeGroup.add(soleMesh, upperMesh, laceStrip);
    kneeGroup.add(shoeGroup);

    hip.add(kneeGroup);
    return { hip, kneeGroup };
  };

  const lLeg = makeLeg(-0.145);
  const rLeg = makeLeg(0.145);
  bodyPivot.add(lLeg.hip, rLeg.hip);

  // ----- Upper Body Group (allows natural forward lean & hip twist) -----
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
  buckleMesh.position.set(0, 0.04, 0.175);
  upperBody.add(buckleMesh);

  const torsoMesh = new THREE.Mesh(geo.torso, torsoMat);
  torsoMesh.position.y = 0.05;
  torsoMesh.castShadow = castShadow;
  upperBody.add(torsoMesh);

  const collarMesh = new THREE.Mesh(geo.collar, torsoMat);
  collarMesh.position.y = 0.685;
  upperBody.add(collarMesh);

  // Tailored shirt placket + buttons + pocket detail
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.26, 0.014), torsoMat);
  placket.position.set(0, 0.51, 0.184);
  upperBody.add(placket);
  for (const by of [0.58, 0.49, 0.4]) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.008, 8), buttonMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, by, 0.193);
    upperBody.add(btn);
  }
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.095, 0.012), torsoMat);
  pocket.position.set(0.115, 0.47, 0.172);
  pocket.rotation.y = 0.16;
  upperBody.add(pocket);

  // ----- Articulated Arms (Shoulder → Sleeve → Biceps → Elbow → Forearm → Hand + Thumb) -----
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.34, 0.59, 0);

    const cap = new THREE.Mesh(geo.shoulderCap, torsoMat);
    cap.castShadow = castShadow;
    const sleeve = new THREE.Mesh(geo.upperSleeve, torsoMat);
    sleeve.castShadow = castShadow;
    const upperSkin = new THREE.Mesh(geo.upperSkinArm, skinMat);
    upperSkin.castShadow = castShadow;
    shoulder.add(cap, sleeve, upperSkin);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.35, 0);
    elbow.rotation.x = -0.22; // relaxed natural arm bend
    const fore = new THREE.Mesh(geo.forearm, skinMat);
    fore.castShadow = castShadow;
    const hand = new THREE.Mesh(geo.hand, skinMat);
    hand.castShadow = castShadow;
    const thumb = new THREE.Mesh(geo.thumb, skinMat);
    thumb.position.x = -side * 0.032;
    elbow.add(fore, hand, thumb);

    shoulder.add(elbow);
    return { shoulder, elbow };
  };

  const lArm = makeArm(-1);
  const rArm = makeArm(1);
  upperBody.add(lArm.shoulder, rArm.shoulder);

  // ----- Neck & Anatomically Sculpted Head -----
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0.01);
  upperBody.add(headGroup);

  const neckMesh = new THREE.Mesh(geo.neck, skinMat);
  neckMesh.position.set(0, 0.04, -0.01);
  neckMesh.castShadow = castShadow;
  headGroup.add(neckMesh);

  const skull = new THREE.Mesh(geo.head, skinMat);
  skull.position.set(0, 0.25, 0);
  skull.castShadow = castShadow;
  headGroup.add(skull);

  // Ears
  const lEar = new THREE.Mesh(geo.ear, skinMat);
  lEar.position.set(-0.15, 0.255, -0.01);
  lEar.rotation.y = -0.25;
  const rEar = lEar.clone();
  rEar.position.x = 0.15;
  rEar.rotation.y = 0.25;
  headGroup.add(lEar, rEar);

  // Subtle cheekbone warmth & sculpted nostrils
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), cheekBlushMat);
    cheek.scale.set(1.15, 0.72, 0.45);
    cheek.position.set(side * 0.088, 0.228, 0.145);
    headGroup.add(cheek);

    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), cheekBlushMat);
    nostril.scale.set(0.95, 0.75, 0.9);
    nostril.position.set(side * 0.018, 0.212, 0.178);
    headGroup.add(nostril);
  }

  // Nose
  const nose = new THREE.Mesh(geo.nose, skinMat);
  nose.position.set(0, 0.245, 0.184);
  headGroup.add(nose);

  // Multi-layer realistic eyes facing +Z
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.056, 0.292, 0.166);
    eyeGroup.rotation.y = side * 0.12;

    const scleraMesh = new THREE.Mesh(geo.sclera, scleraMat);
    const irisMesh = new THREE.Mesh(geo.iris, irisMat);
    irisMesh.position.set(0, 0, 0.0195);
    const pupilMesh = new THREE.Mesh(geo.pupil, pupilMat);
    pupilMesh.position.set(0, 0, 0.0205);
    const lidMesh = new THREE.Mesh(geo.eyelid, skinMat);
    lidMesh.position.set(0, 0.005, 0.002);
    lidMesh.rotation.x = -0.22;

    eyeGroup.add(scleraMesh, irisMesh, pupilMesh, lidMesh);
    headGroup.add(eyeGroup);

    const browMesh = new THREE.Mesh(geo.brow, hairMat);
    browMesh.position.set(side * 0.058, 0.336, 0.174);
    browMesh.rotation.z = side * -0.1;
    browMesh.rotation.y = side * 0.18;
    headGroup.add(browMesh);
  }

  // Subtle natural lips
  const upperLip = new THREE.Mesh(geo.lipUpper, lipMat);
  upperLip.position.set(0, 0.178, 0.164);
  const lowerLip = new THREE.Mesh(geo.lipLower, lipMat);
  lowerLip.position.set(0, 0.162, 0.159);
  headGroup.add(upperLip, lowerLip);

  // Natural layered hair wrapping cranium cleanly above forehead & eyes
  const hairCap = new THREE.Mesh(geo.hairCap, hairMat);
  hairCap.position.set(0, 0.365, -0.024);
  hairCap.rotation.x = -0.34;
  hairCap.castShadow = castShadow;
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.148, 16, 10), hairMat);
  hairBack.scale.set(0.95, 0.88, 0.64);
  hairBack.position.set(0, 0.275, -0.098);
  hairBack.castShadow = castShadow;
  headGroup.add(hairBack);

  const hairFringe = new THREE.Mesh(geo.hairFringe, hairMat);
  hairFringe.position.set(0.008, 0.436, 0.094);
  hairFringe.rotation.set(-0.24, 0.08, -0.06);
  headGroup.add(hairFringe);

  const lSideburn = new THREE.Mesh(geo.sideburn, hairMat);
  lSideburn.position.set(-0.142, 0.285, -0.006);
  const rSideburn = lSideburn.clone();
  rSideburn.position.x = 0.142;
  headGroup.add(lSideburn, rSideburn);

  // Extra procedural hairstyle diversity (all positioned strictly BEHIND ears or ABOVE brow line!)
  const isMasked = Boolean(options.masked);
  const hairStyleIdx = options.isSelf || isMasked ? 0 : (variantHash >> 4) % 4;
  if (isMasked) {
    // Classic shoplifter disguise: knit pasamontañas + rolled black beanie + crisp eye slit + bandit loot bag
    hairCap.visible = false;
    hairBack.visible = false;
    hairFringe.visible = false;
    lSideburn.visible = false;
    rSideburn.visible = false;
    lEar.visible = false;
    rEar.visible = false;
    nose.visible = false;
    upperLip.visible = false;
    lowerLip.visible = false;

    const knitMat = new THREE.MeshPhysicalMaterial({
      color: 0x111827,
      map: fabricBump,
      bumpMap: fabricBump,
      bumpScale: 0.025,
      roughness: 0.92,
      sheen: 0.25,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0x334155),
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      map: fabricBump,
      bumpMap: fabricBump,
      bumpScale: 0.03,
      roughness: 0.95,
    });

    // Snug lower balaclava wrapping neck, chin, mouth & cheeks
    const lowerMask = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.142, 0.22, 18), knitMat);
    lowerMask.scale.set(0.99, 1.0, 1.15);
    lowerMask.position.set(0, 0.165, 0.008);
    lowerMask.castShadow = castShadow;
    headGroup.add(lowerMask);

    // Side temple straps linking lower mask to upper beanie
    const backHood = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 12), knitMat);
    backHood.scale.set(0.99, 1.08, 1.08);
    backHood.position.set(0, 0.305, -0.022);
    backHood.castShadow = castShadow;
    headGroup.add(backHood);

    // Bandit eye-band / antifaz frame across the face
    const eyeMaskBand = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.082, 0.06), knitMat);
    eyeMaskBand.position.set(0, 0.292, 0.155);
    headGroup.add(eyeMaskBand);

    // Bright subtle skin/eye cutouts + expressive eyes visible inside the ski-mask slit
    for (const side of [-1, 1]) {
      const slitSkin = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.038, 0.018), skinMat);
      slitSkin.position.set(side * 0.056, 0.292, 0.184);
      headGroup.add(slitSkin);
      const slitEye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), scleraMat);
      slitEye.scale.set(1.25, 0.78, 0.5);
      slitEye.position.set(side * 0.056, 0.292, 0.193);
      const slitPupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), pupilMat);
      slitPupil.position.set(side * 0.056, 0.292, 0.198);
      headGroup.add(slitEye, slitPupil);
    }

    // Thick rolled black beanie cuff + crown dome
    const beanieCrown = new THREE.Mesh(new THREE.SphereGeometry(0.168, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), knitMat);
    beanieCrown.scale.set(1.0, 1.15, 1.14);
    beanieCrown.position.set(0, 0.355, -0.008);
    beanieCrown.rotation.x = -0.08;
    beanieCrown.castShadow = castShadow;
    headGroup.add(beanieCrown);

    const beanieCuff = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.034, 10, 22), cuffMat);
    beanieCuff.rotation.x = Math.PI / 2 - 0.06;
    beanieCuff.scale.set(1.01, 1.12, 1.0);
    beanieCuff.position.set(0, 0.352, -0.002);
    beanieCuff.castShadow = castShadow;
    headGroup.add(beanieCuff);

    // Classic horizontal thief sweater stripes fitted to torso cross-section + loot bag
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.88 });
    for (const [sy, rad] of [
      [0.21, 0.21],
      [0.36, 0.232],
      [0.50, 0.258],
    ] as const) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(rad, rad * 0.98, 0.052, 18),
        stripeMat,
      );
      band.scale.set(1.23, 1.0, 0.75);
      band.position.set(0, sy, 0);
      upperBody.add(band);
    }
    placket.visible = false;
    pocket.visible = false;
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
    // Melena / bob draping cleanly down the back & sides behind the ears
    const bobBack = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.24, 0.115), hairMat);
    bobBack.position.set(0, 0.16, -0.095);
    bobBack.castShadow = castShadow;
    const bobL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.085), hairMat);
    bobL.position.set(-0.135, 0.18, -0.035);
    const bobR = bobL.clone();
    bobR.position.x = 0.135;
    headGroup.add(bobBack, bobL, bobR);
  } else if (hairStyleIdx === 2) {
    // Coleta / ponytail with elastic band behind the skull
    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.012, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5 }),
    );
    tie.position.set(0, 0.275, -0.175);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.16, 6, 10), hairMat);
    tail.position.set(0, 0.175, -0.205);
    tail.rotation.x = 0.28;
    tail.castShadow = castShadow;
    headGroup.add(tie, tail);
  } else if (hairStyleIdx === 3) {
    // Rizado / volumetric top curls cleanly above forehead
    for (const [cx, cy, cz, cr] of [
      [-0.085, 0.435, 0.015, 0.068],
      [0.085, 0.435, 0.015, 0.068],
      [0, 0.468, -0.015, 0.078],
      [-0.075, 0.425, -0.075, 0.068],
      [0.075, 0.425, -0.075, 0.068],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(cr, 9, 7), hairMat);
      puff.position.set(cx, cy, cz);
      headGroup.add(puff);
    }
  }

  // Optional stylish sunglasses/glasses (sit cleanly over eye bridge)
  if (!options.isSelf && !isMasked && ((variantHash >> 6) % 5 === 0)) {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.28, metalness: 0.65 });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.4,
      transparent: true,
      opacity: 0.72,
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.012), frameMat);
    bridge.position.set(0, 0.295, 0.198);
    headGroup.add(bridge);
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.036, 0.012), lensMat);
      lens.position.set(side * 0.056, 0.294, 0.196);
      headGroup.add(lens);
    }
  }

  // Optional subtle beard/goatee strictly below lips (never touching nose/cheeks)
  if (!options.isSelf && !isMasked && hairStyleIdx !== 1 && hairStyleIdx !== 2 && ((variantHash >> 7) % 3 === 0)) {
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.052, 0.045), hairMat);
    beard.position.set(0, 0.112, 0.132);
    headGroup.add(beard);
  }

  // ----- Upgraded Hats (sit cleanly over hair) -----
  const hatSombrero = new THREE.Group();
  hatSombrero.position.set(0, 0.438, -0.005);
  hatSombrero.rotation.x = -0.05;
  const sombMat = new THREE.MeshStandardMaterial({ color: 0x201a16, roughness: 0.78 });
  const sombMesh = new THREE.Mesh(geo.sombreroGeo, sombMat);
  sombMesh.castShadow = castShadow;
  const ribbonMesh = new THREE.Mesh(
    geo.sombreroRibbon,
    new THREE.MeshStandardMaterial({ color: 0xc2522c, roughness: 0.48 }),
  );
  ribbonMesh.position.y = 0.044;
  hatSombrero.add(sombMesh, ribbonMesh);
  headGroup.add(hatSombrero);

  const hatGorra = new THREE.Group();
  hatGorra.position.set(0, 0.395, -0.005);
  const gorraMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2522c,
    roughness: 0.65,
    sheen: 0.28,
    bumpMap: fabricBump,
    bumpScale: 0.006,
  });
  const capDome = new THREE.Mesh(geo.gorraDome, gorraMat);
  capDome.castShadow = castShadow;
  const visor = new THREE.Mesh(geo.gorraVisor, gorraMat);
  visor.castShadow = castShadow;
  hatGorra.add(capDome, visor);
  headGroup.add(hatGorra);

  const labelSlot = new THREE.Group();
  labelSlot.position.y = 3.18;
  group.add(labelSlot);

  const setAppearance = (shirtColor: string, hatStyle: string) => {
    torsoMat.color.set(shirtColor || '#C2522C');
    const wearingSombrero = !isMasked && hatStyle === 'sombrero';
    const wearingGorra = !isMasked && hatStyle === 'gorra';
    hatSombrero.visible = wearingSombrero;
    hatGorra.visible = wearingGorra;
    hairFringe.visible = !isMasked && !wearingSombrero && !wearingGorra;
  };

  setAppearance(options.shirtColor, options.hatStyle);

  const animateWalk = (elapsed: number, moving: boolean, yawRad?: number) => {
    bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 0, 0.25);
    if (yawRad !== undefined) {
      bodyPivot.rotation.y = yawRad;
    }
    if (moving) {
      const phase = elapsed * 10.5;
      const stride = Math.sin(phase);
      const lift = Math.abs(Math.sin(phase));

      // Hip stride + natural knee flexion when swinging backward/forward
      lLeg.hip.rotation.x = stride * 0.56;
      rLeg.hip.rotation.x = -stride * 0.56;
      lLeg.kneeGroup.rotation.x = Math.max(0, -stride) * 0.62 + 0.06;
      rLeg.kneeGroup.rotation.x = Math.max(0, stride) * 0.62 + 0.06;

      // Opposite arm swing + realistic elbow bend
      lArm.shoulder.rotation.x = -stride * 0.44;
      rArm.shoulder.rotation.x = stride * 0.44;
      lArm.elbow.rotation.x = -0.26 - Math.max(0, stride) * 0.35;
      rArm.elbow.rotation.x = -0.26 - Math.max(0, -stride) * 0.35;
      lArm.shoulder.rotation.z = THREE.MathUtils.lerp(lArm.shoulder.rotation.z, 0, 0.2);
      rArm.shoulder.rotation.z = THREE.MathUtils.lerp(rArm.shoulder.rotation.z, 0, 0.2);

      // Subtle forward momentum lean, opposite shoulder twist, & head stabilization
      upperBody.rotation.x = 0.07;
      upperBody.rotation.y = stride * 0.07;
      headGroup.rotation.y = -stride * 0.06;
      headGroup.rotation.x = -0.04;
      bodyPivot.position.y = lift * 0.065;
    } else {
      lLeg.hip.rotation.x = THREE.MathUtils.lerp(lLeg.hip.rotation.x, 0, 0.18);
      rLeg.hip.rotation.x = THREE.MathUtils.lerp(rLeg.hip.rotation.x, 0, 0.18);
      lLeg.kneeGroup.rotation.x = THREE.MathUtils.lerp(lLeg.kneeGroup.rotation.x, 0.03, 0.18);
      rLeg.kneeGroup.rotation.x = THREE.MathUtils.lerp(rLeg.kneeGroup.rotation.x, 0.03, 0.18);
      lArm.shoulder.rotation.x = THREE.MathUtils.lerp(lArm.shoulder.rotation.x, 0, 0.18);
      rArm.shoulder.rotation.x = THREE.MathUtils.lerp(rArm.shoulder.rotation.x, 0, 0.18);
      lArm.elbow.rotation.x = THREE.MathUtils.lerp(lArm.elbow.rotation.x, -0.2, 0.18);
      rArm.elbow.rotation.x = THREE.MathUtils.lerp(rArm.elbow.rotation.x, -0.2, 0.18);
      lArm.shoulder.rotation.z = THREE.MathUtils.lerp(lArm.shoulder.rotation.z, 0, 0.2);
      rArm.shoulder.rotation.z = THREE.MathUtils.lerp(rArm.shoulder.rotation.z, 0, 0.2);
      upperBody.rotation.x = THREE.MathUtils.lerp(upperBody.rotation.x, Math.sin(elapsed * 1.9) * 0.015, 0.15);
      upperBody.rotation.y = THREE.MathUtils.lerp(upperBody.rotation.y, 0, 0.15);
      headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, Math.sin(elapsed * 0.9) * 0.06, 0.08);
      headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, 0, 0.15);
      bodyPivot.position.y = Math.sin(elapsed * 2.0) * 0.016;
    }
  };

  const animateSwim = (elapsed: number, moving: boolean, yawRad?: number) => {
    if (yawRad !== undefined) {
      bodyPivot.rotation.y = yawRad;
    }
    if (moving) {
      const stroke = elapsed * 5.6;
      const kick = Math.sin(elapsed * 11.2);
      // Horizontal freestyle swim posture pitched forward with head lifted clear of waves
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 1.18, 0.18);
      bodyPivot.position.y = Math.sin(elapsed * 3.8) * 0.04;
      upperBody.rotation.x = 0.08;
      upperBody.rotation.y = Math.sin(stroke) * 0.24;
      headGroup.rotation.x = -0.95;
      headGroup.rotation.y = -Math.sin(stroke) * 0.14;

      // Alternating crawl arm cycles
      lArm.shoulder.rotation.x = Math.cos(stroke) * 1.1 - 0.55;
      rArm.shoulder.rotation.x = Math.cos(stroke + Math.PI) * 1.1 - 0.55;
      lArm.shoulder.rotation.z = 0.28 + Math.max(0, Math.sin(stroke)) * 0.35;
      rArm.shoulder.rotation.z = -0.28 - Math.max(0, -Math.sin(stroke)) * 0.35;
      lArm.elbow.rotation.x = -0.45 - Math.max(0, -Math.sin(stroke)) * 0.55;
      rArm.elbow.rotation.x = -0.45 - Math.max(0, Math.sin(stroke)) * 0.55;

      // Flutter kick
      lLeg.hip.rotation.x = kick * 0.42;
      rLeg.hip.rotation.x = -kick * 0.42;
      lLeg.kneeGroup.rotation.x = Math.max(0, -kick) * 0.38;
      rLeg.kneeGroup.rotation.x = Math.max(0, kick) * 0.38;
    } else {
      // Treading water: upright buoyant float + sculling arms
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
    // Athletic sideways stance (feet perpendicular across board stringer, looking toward nose!)
    const stanceYaw = (yawRad ?? 0) + 1.18;
    bodyPivot.rotation.y = stanceYaw;
    bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 0.08 + (airborne ? 0.14 : 0), 0.22);
    bodyPivot.rotation.z = THREE.MathUtils.lerp(bodyPivot.rotation.z, -c * 0.22, 0.22);

    const waveBob = airborne ? 0 : Math.sin(elapsed * 4.2) * 0.025;
    // Lower pelvis slightly so knees bend naturally while keeping feet flush on the board deck
    const crouchDrop = airborne ? -0.09 : -0.06 - Math.abs(c) * 0.03;
    bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, crouchDrop + waveBob, 0.28);

    // Asymmetric surfing stance: front leg forward & angled, back knee bent deeper
    lLeg.hip.rotation.x = THREE.MathUtils.lerp(lLeg.hip.rotation.x, -0.36 - (airborne ? 0.28 : 0), 0.25);
    lLeg.kneeGroup.rotation.x = THREE.MathUtils.lerp(lLeg.kneeGroup.rotation.x, 0.62 + (airborne ? 0.35 : 0), 0.25);
    rLeg.hip.rotation.x = THREE.MathUtils.lerp(rLeg.hip.rotation.x, 0.22 - (airborne ? 0.24 : 0), 0.25);
    rLeg.kneeGroup.rotation.x = THREE.MathUtils.lerp(rLeg.kneeGroup.rotation.x, 0.56 + (airborne ? 0.38 : 0), 0.25);

    // Torso twisted forward into the wave, leaning subtly into carves
    upperBody.rotation.y = THREE.MathUtils.lerp(upperBody.rotation.y, -0.78 + c * 0.25, 0.22);
    upperBody.rotation.x = THREE.MathUtils.lerp(upperBody.rotation.x, 0.16 + Math.abs(c) * 0.1, 0.22);

    // Look straight down the line toward the board's nose
    headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, -0.38 + c * 0.15, 0.22);
    headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, -0.12, 0.22);

    // Outstretched surfing arms dynamically balancing on carves & airs
    const sway = Math.sin(elapsed * 3.1) * 0.08;
    lArm.shoulder.rotation.z = THREE.MathUtils.lerp(lArm.shoulder.rotation.z, -1.05 - c * 0.22 + sway, 0.2);
    rArm.shoulder.rotation.z = THREE.MathUtils.lerp(rArm.shoulder.rotation.z, 1.05 - c * 0.22 - sway, 0.2);
    lArm.shoulder.rotation.x = THREE.MathUtils.lerp(lArm.shoulder.rotation.x, -0.25 + Math.abs(c) * 0.15, 0.2);
    rArm.shoulder.rotation.x = THREE.MathUtils.lerp(rArm.shoulder.rotation.x, 0.18 - (airborne ? 0.45 : 0), 0.2);
    lArm.elbow.rotation.x = THREE.MathUtils.lerp(lArm.elbow.rotation.x, -0.45, 0.2);
    rArm.elbow.rotation.x = THREE.MathUtils.lerp(rArm.elbow.rotation.x, -0.38, 0.2);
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
  };
}
