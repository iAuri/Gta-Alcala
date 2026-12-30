import * as THREE from 'three';

export interface CarLightMood {
  headFlareOpacity: number;
  tailFlareOpacity: number;
  headBeamOpacity: number;
  frontPoolOpacity: number;
  rearPoolOpacity: number;
  headEmissiveIntensity: number;
  tailEmissiveIntensity: number;
  flareScaleMult: number;
}

export function evaluateCarLightMood(lampFactor: number, wetness = 0): CarLightMood {
  const lamp = Math.max(0, Math.min(1, Number.isFinite(lampFactor) ? lampFactor : 0));
  const wet = Math.max(0, Math.min(1, Number.isFinite(wetness) ? wetness : 0));
  return {
    headFlareOpacity: 0.56 + lamp * 0.38,
    tailFlareOpacity: 0.62 + lamp * 0.36,
    headBeamOpacity: 0.34 + lamp * 0.66,
    frontPoolOpacity: 0.22 + lamp * 0.54 + wet * 0.1,
    rearPoolOpacity: 0.26 + lamp * 0.52 + wet * 0.14,
    headEmissiveIntensity: 1.45 + lamp * 1.1,
    tailEmissiveIntensity: 1.35 + lamp * 1.15,
    flareScaleMult: 0.92 + lamp * 0.26,
  };
}

function markShared<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T): T {
  item.userData.shared = true;
  return item;
}

function createGlowSpriteTexture(innerRgba: string, midRgba: string, outerRgba: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.26, midRgba);
  g.addColorStop(0.62, outerRgba);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return markShared(tex);
}

function createForwardPoolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  // Origin on the left (-X, near car nose), fanning rightward (+X, ahead on asphalt)
  const g = ctx.createRadialGradient(46, 64, 4, 128, 64, 126);
  g.addColorStop(0, 'rgba(255, 250, 228, 0.96)');
  g.addColorStop(0.32, 'rgba(255, 243, 198, 0.56)');
  g.addColorStop(0.68, 'rgba(255, 232, 175, 0.16)');
  g.addColorStop(1, 'rgba(255, 228, 160, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(10, 46);
  ctx.lineTo(250, 6);
  ctx.lineTo(250, 122);
  ctx.lineTo(10, 82);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return markShared(tex);
}

function createRearPoolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 42, 56, 0.92)');
  g.addColorStop(0.38, 'rgba(235, 24, 40, 0.45)');
  g.addColorStop(0.75, 'rgba(185, 16, 28, 0.14)');
  g.addColorStop(1, 'rgba(160, 12, 20, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return markShared(tex);
}

interface SharedCarLightCache {
  headLensMat: THREE.MeshStandardMaterial;
  tailLensMat: THREE.MeshStandardMaterial;
  headFlareMat: THREE.SpriteMaterial;
  tailFlareMat: THREE.SpriteMaterial;
  beamMat: THREE.ShaderMaterial;
  frontPoolMat: THREE.MeshBasicMaterial;
  rearPoolMat: THREE.MeshBasicMaterial;
  unitBeamGeo: THREE.ConeGeometry;
  unitPoolGeo: THREE.PlaneGeometry;
  unitChmslGeo: THREE.BoxGeometry;
  lastLampKey: number;
  lastWetKey: number;
}

let lightCache: SharedCarLightCache | null = null;

export function getSharedCarLightCache(): SharedCarLightCache {
  if (lightCache) return lightCache;

  const initialMood = evaluateCarLightMood(0, 0);

  const headLensMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3c4,
      emissiveIntensity: initialMood.headEmissiveIntensity,
      roughness: 0.1,
    }),
  );

  const tailLensMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xff2b3d,
      emissive: 0xef1e2d,
      emissiveIntensity: initialMood.tailEmissiveIntensity,
      roughness: 0.14,
    }),
  );

  const headFlareTex = createGlowSpriteTexture(
    'rgba(255, 255, 245, 1)',
    'rgba(255, 245, 204, 0.8)',
    'rgba(255, 232, 158, 0.22)',
  );
  const tailFlareTex = createGlowSpriteTexture(
    'rgba(255, 110, 120, 1)',
    'rgba(255, 28, 42, 0.78)',
    'rgba(210, 12, 24, 0.22)',
  );

  const headFlareMat = markShared(
    new THREE.SpriteMaterial({
      map: headFlareTex,
      color: 0xfff8de,
      transparent: true,
      opacity: initialMood.headFlareOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const tailFlareMat = markShared(
    new THREE.SpriteMaterial({
      map: tailFlareTex,
      color: 0xff2b3a,
      transparent: true,
      opacity: initialMood.tailFlareOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const beamMat = markShared(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xfff4d6) },
        uOpacity: { value: initialMood.headBeamOpacity },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float along = 1.0 - vUv.y;
          float fade = pow(clamp(1.0 - along, 0.0, 1.0), 1.4);
          float alpha = smoothstep(0.0, 0.14, along) * fade * uOpacity * 0.42;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    }),
  );

  const frontPoolMat = markShared(
    new THREE.MeshBasicMaterial({
      map: createForwardPoolTexture(),
      transparent: true,
      opacity: initialMood.frontPoolOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );

  const rearPoolMat = markShared(
    new THREE.MeshBasicMaterial({
      map: createRearPoolTexture(),
      transparent: true,
      opacity: initialMood.rearPoolOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );

  // Unit cone with apex at (0,0,0) flaring outward toward +X (1 unit long, 1 unit radius)
  const unitBeamGeo = markShared(new THREE.ConeGeometry(1, 1, 10, 1, true));
  unitBeamGeo.translate(0, -0.5, 0);
  unitBeamGeo.rotateZ(Math.PI / 2);

  const unitPoolGeo = markShared(new THREE.PlaneGeometry(1, 1));
  unitPoolGeo.rotateX(-Math.PI / 2);

  const unitChmslGeo = markShared(new THREE.BoxGeometry(0.05, 0.036, 0.36));

  lightCache = {
    headLensMat,
    tailLensMat,
    headFlareMat,
    tailFlareMat,
    beamMat,
    frontPoolMat,
    rearPoolMat,
    unitBeamGeo,
    unitPoolGeo,
    unitChmslGeo,
    lastLampKey: -1,
    lastWetKey: -1,
  };
  return lightCache;
}

export function updateSharedCarLightingMood(lampFactor: number, wetness: number): void {
  const cache = getSharedCarLightCache();
  const lampKey = Math.round(lampFactor * 250);
  const wetKey = Math.round(wetness * 250);
  if (lampKey === cache.lastLampKey && wetKey === cache.lastWetKey) return;
  cache.lastLampKey = lampKey;
  cache.lastWetKey = wetKey;

  const mood = evaluateCarLightMood(lampFactor, wetness);
  cache.headLensMat.emissiveIntensity = mood.headEmissiveIntensity;
  cache.tailLensMat.emissiveIntensity = mood.tailEmissiveIntensity;
  cache.headFlareMat.opacity = mood.headFlareOpacity;
  cache.tailFlareMat.opacity = mood.tailFlareOpacity;
  cache.beamMat.uniforms.uOpacity.value = mood.headBeamOpacity;
  cache.frontPoolMat.opacity = mood.frontPoolOpacity;
  cache.rearPoolMat.opacity = mood.rearPoolOpacity;
}

export interface AttachCarLightsOptions {
  car: THREE.Group;
  chassis: THREE.Group;
  frontX: number;
  rearX: number;
  headY: number;
  tailY: number;
  lightZ: number;
  bodyWidth: number;
  chmslX: number;
  chmslY: number;
  showroom?: boolean;
}

/**
 * Attaches always-ON highway-style front headlights (flares, volumetric +X cones,
 * forward asphalt pool) and rear taillights (red lenses, 3rd brake light, red halos,
 * rear red asphalt reflection) using zero-allocation shared materials and geometries.
 */
export function attachCarHeadlightsAndTaillights(opts: AttachCarLightsOptions): void {
  const {
    car,
    chassis,
    frontX,
    rearX,
    headY,
    tailY,
    lightZ,
    bodyWidth,
    chmslX,
    chmslY,
    showroom = false,
  } = opts;
  const cache = getSharedCarLightCache();

  for (const side of [-1, 1] as const) {
    const lz = side * lightZ;

    // Front headlight additive flare
    const headFlare = new THREE.Sprite(cache.headFlareMat);
    headFlare.position.set(frontX + 0.06, headY, lz);
    headFlare.scale.set(0.68, 0.68, 1);
    headFlare.renderOrder = 6;
    chassis.add(headFlare);

    // Rear taillight additive red halo
    const tailFlare = new THREE.Sprite(cache.tailFlareMat);
    tailFlare.position.set(rearX - 0.06, tailY, lz);
    tailFlare.scale.set(0.76, 0.76, 1);
    tailFlare.renderOrder = 6;
    chassis.add(tailFlare);

    if (!showroom) {
      // Volumetric forward +X headlight beam cone pitched slightly downward onto the asphalt
      const beam = new THREE.Mesh(cache.unitBeamGeo, cache.beamMat);
      beam.position.set(frontX + 0.04, headY - 0.02, lz);
      beam.scale.set(3.9, 0.76, 0.76);
      beam.rotation.z = -0.095;
      beam.renderOrder = 5;
      chassis.add(beam);
    }
  }

  // Center High-Mount 3rd Brake Light (CHMSL)
  const chmsl = new THREE.Mesh(cache.unitChmslGeo, cache.tailLensMat);
  chmsl.position.set(chmslX, chmslY, 0);
  chassis.add(chmsl);

  if (!showroom) {
    // Forward warm-white road projection ahead of +X nose
    const frontPool = new THREE.Mesh(cache.unitPoolGeo, cache.frontPoolMat);
    frontPool.position.set(frontX + 2.05, 0.046, 0);
    frontPool.scale.set(4.2, 1, bodyWidth * 1.48);
    frontPool.renderOrder = 4;
    car.add(frontPool);

    // Rear red asphalt glow reflection behind -X bumper
    const rearPool = new THREE.Mesh(cache.unitPoolGeo, cache.rearPoolMat);
    rearPool.position.set(rearX - 1.25, 0.044, 0);
    rearPool.scale.set(2.55, 1, bodyWidth * 1.3);
    rearPool.renderOrder = 4;
    car.add(rearPool);
  }
}
