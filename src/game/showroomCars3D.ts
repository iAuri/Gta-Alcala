import * as THREE from 'three';
import type { CarBodyStyle, CarWheelStyle } from '../shared/types.ts';
import { attachCarHeadlightsAndTaillights, getSharedCarLightCache } from './carLights3D.ts';

export interface PremiumCar3DAppearance {
  modelSlug?: string;
  style?: CarBodyStyle;
  wheelStyle?: CarWheelStyle;
  rimColor?: string;
  spoilerLevel?: number;
  neonColor?: string | null;
  tintLevel?: number;
  exhaustLevel?: number;
  suspensionLevel?: number;
  /** Enables a slightly higher-resolution showroom build (more wheel/bevel segments) */
  showroom?: boolean;
}

interface SharedCarTextures {
  carbon: THREE.CanvasTexture;
  grille: THREE.CanvasTexture;
  plate: THREE.CanvasTexture;
  underglow: THREE.CanvasTexture;
}

let _sharedCarTex: SharedCarTextures | null = null;

function makeSharedCarTextures(): SharedCarTextures {
  if (_sharedCarTex) return _sharedCarTex;

  // Carbon-fiber diagonal 2x2 twill weave
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 64;
  cCanvas.height = 64;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = '#141518';
  cCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      cCtx.fillStyle = diag ? '#2B2E35' : '#181A1F';
      cCtx.fillRect(x, y, 4, 8);
      cCtx.fillStyle = diag ? '#1B1D23' : '#32363F';
      cCtx.fillRect(x + 4, y, 4, 8);
    }
  }
  const carbon = new THREE.CanvasTexture(cCanvas);
  carbon.colorSpace = THREE.SRGBColorSpace;
  carbon.wrapS = THREE.RepeatWrapping;
  carbon.wrapT = THREE.RepeatWrapping;
  carbon.repeat.set(3, 3);
  carbon.userData = { shared: true };

  // Perforated honeycomb air intake grille
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 64;
  gCanvas.height = 64;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#07080A';
  gCtx.fillRect(0, 0, 64, 64);
  gCtx.strokeStyle = '#333842';
  gCtx.lineWidth = 2;
  const step = 12;
  for (let r = -1; r < 7; r++) {
    for (let c = -1; c < 7; c++) {
      const ox = c * step + (r % 2 === 0 ? 0 : step / 2);
      const oy = r * (step * 0.85);
      gCtx.beginPath();
      gCtx.arc(ox, oy, 4.2, 0, Math.PI * 2);
      gCtx.stroke();
    }
  }
  const grille = new THREE.CanvasTexture(gCanvas);
  grille.colorSpace = THREE.SRGBColorSpace;
  grille.wrapS = THREE.RepeatWrapping;
  grille.wrapT = THREE.RepeatWrapping;
  grille.repeat.set(3, 1.4);
  grille.userData = { shared: true };

  // Spanish-style EU license plate ("ALC")
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 128;
  pCanvas.height = 32;
  const pCtx = pCanvas.getContext('2d')!;
  pCtx.fillStyle = '#F8FAFC';
  pCtx.fillRect(0, 0, 128, 32);
  pCtx.fillStyle = '#1D4ED8';
  pCtx.fillRect(0, 0, 18, 32);
  pCtx.fillStyle = '#FACC15';
  pCtx.beginPath();
  pCtx.arc(9, 10, 4, 0, Math.PI * 2);
  pCtx.strokeStyle = '#FACC15';
  pCtx.lineWidth = 1.5;
  pCtx.stroke();
  pCtx.fillStyle = '#FFFFFF';
  pCtx.font = '800 9px sans-serif';
  pCtx.textAlign = 'center';
  pCtx.fillText('E', 9, 27);
  pCtx.fillStyle = '#0F172A';
  pCtx.font = '900 18px "JetBrains Mono", monospace';
  pCtx.textAlign = 'center';
  pCtx.textBaseline = 'middle';
  pCtx.fillText('ALC 777', 73, 17);
  const plate = new THREE.CanvasTexture(pCanvas);
  plate.colorSpace = THREE.SRGBColorSpace;
  plate.userData = { shared: true };

  // Soft radial feathered underglow texture
  const uCanvas = document.createElement('canvas');
  uCanvas.width = 256;
  uCanvas.height = 128;
  const uCtx = uCanvas.getContext('2d')!;
  const grad = uCtx.createRadialGradient(128, 64, 14, 128, 64, 120);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.52)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  uCtx.fillStyle = grad;
  uCtx.fillRect(0, 0, 256, 128);
  const underglow = new THREE.CanvasTexture(uCanvas);
  underglow.colorSpace = THREE.SRGBColorSpace;
  underglow.userData = { shared: true };

  _sharedCarTex = { carbon, grille, plate, underglow };
  return _sharedCarTex;
}

interface ModelSpec {
  length: number;
  width: number;
  wheelRadius: number;
  wheelWidth: number;
  axleFrontX: number;
  axleRearX: number;
  groundClearance: number;
  beltY: number;
  roofY: number;
  cabFrontX: number;
  cabPeakFrontX: number;
  cabPeakRearX: number;
  cabRearX: number;
  noseSlope: number;
  rearHaunch: number;
  hasWideRear: boolean;
  hasLightBar: boolean;
  hasLouverBay: boolean;
  hasKidneyGrille: boolean;
  hasGtiStripe: boolean;
  hasSharkFin: boolean;
  hasRoundLights: boolean;
  hasHexLights: boolean;
  hasSharpDrls: boolean;
  caliperColor: string;
}

function resolveModelSpec(slug: string | undefined, style: CarBodyStyle): ModelSpec {
  switch (slug) {
    case 'lamborghini-huracan':
      return {
        length: 2.74,
        width: 1.38,
        wheelRadius: 0.285,
        wheelWidth: 0.22,
        axleFrontX: 0.86,
        axleRearX: -0.84,
        groundClearance: 0.14,
        beltY: 0.56,
        roofY: 0.91,
        cabFrontX: 0.72,
        cabPeakFrontX: 0.12,
        cabPeakRearX: -0.36,
        cabRearX: -1.02,
        noseSlope: 0.31,
        rearHaunch: 0.08,
        hasWideRear: true,
        hasLightBar: false,
        hasLouverBay: true,
        hasKidneyGrille: false,
        hasGtiStripe: false,
        hasSharkFin: false,
        hasRoundLights: false,
        hasHexLights: true,
        hasSharpDrls: true,
        caliperColor: '#F59E0B',
      };
    case 'porsche-911':
      return {
        length: 2.66,
        width: 1.32,
        wheelRadius: 0.28,
        wheelWidth: 0.21,
        axleFrontX: 0.82,
        axleRearX: -0.82,
        groundClearance: 0.16,
        beltY: 0.62,
        roofY: 1.04,
        cabFrontX: 0.62,
        cabPeakFrontX: 0.16,
        cabPeakRearX: -0.32,
        cabRearX: -1.06,
        noseSlope: 0.42,
        rearHaunch: 0.07,
        hasWideRear: true,
        hasLightBar: true,
        hasLouverBay: false,
        hasKidneyGrille: false,
        hasGtiStripe: false,
        hasSharkFin: false,
        hasRoundLights: true,
        hasHexLights: false,
        hasSharpDrls: false,
        caliperColor: '#EF4444',
      };
    case 'bmw-m3':
      return {
        length: 2.7,
        width: 1.28,
        wheelRadius: 0.275,
        wheelWidth: 0.2,
        axleFrontX: 0.86,
        axleRearX: -0.84,
        groundClearance: 0.17,
        beltY: 0.66,
        roofY: 1.11,
        cabFrontX: 0.56,
        cabPeakFrontX: 0.18,
        cabPeakRearX: -0.48,
        cabRearX: -0.96,
        noseSlope: 0.52,
        rearHaunch: 0.04,
        hasWideRear: true,
        hasLightBar: false,
        hasLouverBay: false,
        hasKidneyGrille: true,
        hasGtiStripe: false,
        hasSharkFin: true,
        hasRoundLights: false,
        hasHexLights: false,
        hasSharpDrls: true,
        caliperColor: '#0EA5E9',
      };
    case 'vw-golf-gti':
      return {
        length: 2.48,
        width: 1.24,
        wheelRadius: 0.265,
        wheelWidth: 0.19,
        axleFrontX: 0.78,
        axleRearX: -0.78,
        groundClearance: 0.18,
        beltY: 0.67,
        roofY: 1.15,
        cabFrontX: 0.56,
        cabPeakFrontX: 0.16,
        cabPeakRearX: -0.66,
        cabRearX: -1.1,
        noseSlope: 0.5,
        rearHaunch: 0.02,
        hasWideRear: false,
        hasLightBar: false,
        hasLouverBay: false,
        hasKidneyGrille: false,
        hasGtiStripe: true,
        hasSharkFin: true,
        hasRoundLights: false,
        hasHexLights: false,
        hasSharpDrls: true,
        caliperColor: '#DC2626',
      };
    case 'seat-leon-fr':
      return {
        length: 2.48,
        width: 1.23,
        wheelRadius: 0.265,
        wheelWidth: 0.19,
        axleFrontX: 0.78,
        axleRearX: -0.77,
        groundClearance: 0.18,
        beltY: 0.66,
        roofY: 1.12,
        cabFrontX: 0.62,
        cabPeakFrontX: 0.18,
        cabPeakRearX: -0.62,
        cabRearX: -1.08,
        noseSlope: 0.48,
        rearHaunch: 0.03,
        hasWideRear: false,
        hasLightBar: true,
        hasLouverBay: false,
        hasKidneyGrille: false,
        hasGtiStripe: false,
        hasSharkFin: true,
        hasRoundLights: false,
        hasHexLights: false,
        hasSharpDrls: true,
        caliperColor: '#EF4444',
      };
    case 'renault-clio':
      return {
        length: 2.34,
        width: 1.2,
        wheelRadius: 0.255,
        wheelWidth: 0.18,
        axleFrontX: 0.72,
        axleRearX: -0.73,
        groundClearance: 0.19,
        beltY: 0.66,
        roofY: 1.14,
        cabFrontX: 0.54,
        cabPeakFrontX: 0.14,
        cabPeakRearX: -0.58,
        cabRearX: -1.04,
        noseSlope: 0.47,
        rearHaunch: 0.025,
        hasWideRear: false,
        hasLightBar: false,
        hasLouverBay: false,
        hasKidneyGrille: false,
        hasGtiStripe: false,
        hasSharkFin: false,
        hasRoundLights: false,
        hasHexLights: false,
        hasSharpDrls: true,
        caliperColor: '#DC2626',
      };
    case 'citroen-saxo':
      return {
        length: 2.24,
        width: 1.16,
        wheelRadius: 0.245,
        wheelWidth: 0.175,
        axleFrontX: 0.69,
        axleRearX: -0.7,
        groundClearance: 0.19,
        beltY: 0.65,
        roofY: 1.13,
        cabFrontX: 0.48,
        cabPeakFrontX: 0.12,
        cabPeakRearX: -0.68,
        cabRearX: -1.02,
        noseSlope: 0.51,
        rearHaunch: 0.02,
        hasWideRear: false,
        hasLightBar: false,
        hasLouverBay: false,
        hasKidneyGrille: false,
        hasGtiStripe: false,
        hasSharkFin: false,
        hasRoundLights: false,
        hasHexLights: false,
        hasSharpDrls: false,
        caliperColor: '#F59E0B',
      };
    default:
      if (style === 'supercar') return resolveModelSpec('lamborghini-huracan', style);
      if (style === 'coupe') return resolveModelSpec('porsche-911', style);
      if (style === 'sedan') return resolveModelSpec('bmw-m3', style);
      if (style === 'compact') return resolveModelSpec('citroen-saxo', style);
      return resolveModelSpec('seat-leon-fr', style);
  }
}

function createSculptedWheel(
  radius: number,
  width: number,
  wheelStyle: CarWheelStyle,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  carbonMat: THREE.Material,
  caliperMat: THREE.Material,
  isLeftSide: boolean,
  segs: number,
): THREE.Group {
  const wheel = new THREE.Group();
  const faceSign = isLeftSide ? 1 : -1;

  // Main tire tread cylinder (aligned along Z axis)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, segs);
  tireGeo.rotateX(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Rounded tire sidewall bevels so wheels never look like flat cylinders
  const rimR = radius * 0.72;
  const sidewallGeo = new THREE.TorusGeometry(radius * 0.84, width * 0.24, 8, segs);
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(sidewallGeo, tireMat);
    sw.position.z = s * (width * 0.34);
    sw.scale.set(1, 1, 0.58);
    wheel.add(sw);
  }

  // Deep alloy barrel rim ring
  const lipGeo = new THREE.TorusGeometry(rimR, radius * 0.068, 10, segs);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  lip.position.z = faceSign * (width * 0.43);
  wheel.add(lip);

  // Dark inner recess barrel
  const barrelGeo = new THREE.CylinderGeometry(rimR * 0.96, rimR * 0.96, width * 0.82, Math.max(12, segs - 4));
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, carbonMat);
  wheel.add(barrel);

  // Ventilated brake rotor disc
  const rotorMat = new THREE.MeshStandardMaterial({
    color: wheelStyle === 'carbon-aero' ? '#4B5563' : '#94A3B8',
    metalness: 0.88,
    roughness: 0.34,
  });
  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.76, rimR * 0.76, 0.025, 16);
  rotorGeo.rotateX(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.z = faceSign * (width * 0.24);
  wheel.add(rotor);

  // Painted Brembo-style brake caliper
  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(rimR * 0.36, rimR * 0.52, 0.065),
    caliperMat,
  );
  caliper.position.set(rimR * 0.54, 0, faceSign * (width * 0.29));
  wheel.add(caliper);

  // Hub cap
  const hubZ = faceSign * (width * 0.44);
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.26, 0.05, 12);
  hubGeo.rotateX(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, wheelStyle === 'carbon-aero' ? caliperMat : rimMat);
  hub.position.z = hubZ;
  wheel.add(hub);

  // True 3D spoke geometry matching selected wheelStyle
  const spokeZ = faceSign * (width * 0.42);
  if (wheelStyle === 'steel') {
    const discGeo = new THREE.CylinderGeometry(rimR * 0.88, rimR * 0.88, 0.022, 16);
    discGeo.rotateX(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, rimMat);
    disc.position.z = spokeZ;
    wheel.add(disc);
  } else if (wheelStyle === 'sport5') {
    const spokeGeo = new THREE.BoxGeometry(rimR * 0.16, rimR * 0.92, 0.032);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.position.set(Math.cos(a) * rimR * 0.46, Math.sin(a) * rimR * 0.46, spokeZ);
      sp.rotation.z = a - Math.PI / 2;
      wheel.add(sp);
    }
  } else if (wheelStyle === 'turbine') {
    const spokeGeo = new THREE.BoxGeometry(rimR * 0.11, rimR * 0.94, 0.028);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.position.set(Math.cos(a) * rimR * 0.45, Math.sin(a) * rimR * 0.45, spokeZ);
      sp.rotation.z = a - Math.PI / 2 + 0.34;
      wheel.add(sp);
    }
  } else if (wheelStyle === 'gold-mesh') {
    const spokeGeo = new THREE.BoxGeometry(rimR * 0.075, rimR * 0.96, 0.028);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.position.set(Math.cos(a) * rimR * 0.46, Math.sin(a) * rimR * 0.46, spokeZ);
      sp.rotation.z = a - Math.PI / 2 + (i % 2 === 0 ? 0.19 : -0.19);
      wheel.add(sp);
    }
  } else {
    // carbon-aero forged Y-spokes + outer aero ring
    const aeroRing = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.86, 0.018, 8, segs), carbonMat);
    aeroRing.position.z = spokeZ + faceSign * 0.012;
    wheel.add(aeroRing);
    const spokeGeo = new THREE.BoxGeometry(rimR * 0.13, rimR * 0.92, 0.032);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = new THREE.Mesh(spokeGeo, carbonMat);
      sp.position.set(Math.cos(a) * rimR * 0.45, Math.sin(a) * rimR * 0.45, spokeZ);
      sp.rotation.z = a - Math.PI / 2 + 0.16;
      wheel.add(sp);
      const sp2 = new THREE.Mesh(spokeGeo, rimMat);
      sp2.position.set(Math.cos(a + 0.16) * rimR * 0.45, Math.sin(a + 0.16) * rimR * 0.45, spokeZ);
      sp2.rotation.z = a - Math.PI / 2 - 0.12;
      wheel.add(sp2);
    }
  }

  return wheel;
}

/**
 * High-detail sculpted 3D dealership vehicle shared across the world map,
 * the 3D Showroom (DealershipModal), and the 3D Tuner Workshop (SafehouseModal).
 * Convention: +X forward, -X rear, +Y up, ±Z left/right, bottom-center grounded at y = 0.
 */
export function createPremiumCar3D(
  colorHex: string,
  appearance: PremiumCar3DAppearance = {},
): THREE.Group {
  const car = new THREE.Group();
  const tex = makeSharedCarTextures();

  const style = appearance.style ?? 'hatch';
  const wheelStyle = appearance.wheelStyle ?? 'sport5';
  const rimColor = appearance.rimColor ?? '#D6D3D1';
  const spoilerLevel = appearance.spoilerLevel ?? 0;
  const neonColor = appearance.neonColor ?? null;
  const tintLevel = appearance.tintLevel ?? 0;
  const exhaustLevel = appearance.exhaustLevel ?? 1;
  const suspensionLevel = appearance.suspensionLevel ?? 1;
  const segs = appearance.showroom ? 24 : 16;

  const spec = resolveModelSpec(appearance.modelSlug, style);
  const halfL = spec.length / 2;
  const halfW = spec.width / 2;
  const dropOffset = suspensionLevel >= 3 ? -0.075 : suspensionLevel === 2 ? -0.038 : 0;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.17,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.25,
  });

  const markSh = <T extends THREE.Material>(m: T): T => {
    m.userData.shared = true;
    return m;
  };
  const sharedPremMats = (createPremiumCar3D as unknown as {
    _cache?: Map<string, THREE.Material>;
  })._cache ??= new Map<string, THREE.Material>();
  const cachedMat = <T extends THREE.Material>(k: string, build: () => T): T => {
    let m = sharedPremMats.get(k) as T | undefined;
    if (!m) {
      m = markSh(build());
      sharedPremMats.set(k, m);
    }
    return m;
  };

  const carbonMat = cachedMat('carbon', () =>
    new THREE.MeshStandardMaterial({
      map: tex.carbon,
      color: '#FFFFFF',
      roughness: 0.34,
      metalness: 0.38,
      envMapIntensity: 0.9,
    }),
  );

  const matteTrimMat = cachedMat('matteTrim', () =>
    new THREE.MeshStandardMaterial({
      color: '#121316',
      roughness: 0.72,
      metalness: 0.18,
    }),
  );

  const grilleMat = cachedMat('grille', () =>
    new THREE.MeshStandardMaterial({
      map: tex.grille,
      color: '#FFFFFF',
      roughness: 0.55,
      metalness: 0.4,
    }),
  );

  const tintBucket = tintLevel >= 2 ? 2 : tintLevel === 1 ? 1 : 0;
  const windowColor = tintBucket === 2 ? '#05070B' : tintBucket === 1 ? '#111E2D' : '#1E3A54';
  const glassMat = cachedMat(`glass:${tintBucket}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: windowColor,
      roughness: 0.04,
      metalness: tintBucket === 2 ? 0.38 : 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 1.4,
    }),
  );

  const mirrorMat =
    tintBucket === 2
      ? cachedMat('mirror:2', () => new THREE.MeshStandardMaterial({ color: '#09090B', roughness: 0.12, metalness: 0.75 }))
      : tintBucket === 1
        ? cachedMat('mirror:1', () => new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.2, metalness: 0.6 }))
        : bodyMat;

  const tireMat = cachedMat('tire', () => new THREE.MeshStandardMaterial({ color: '#17181B', roughness: 0.9, metalness: 0.04 }));
  const rimMat = cachedMat(`rim:${rimColor}`, () =>
    new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.9, roughness: 0.18, envMapIntensity: 1.2 }),
  );
  const caliperMat = cachedMat(`caliper:${spec.caliperColor}`, () =>
    new THREE.MeshStandardMaterial({ color: spec.caliperColor, roughness: 0.32, metalness: 0.35 }),
  );

  const lightCache = getSharedCarLightCache();
  const drlMat = lightCache.headLensMat;
  const tailMat = lightCache.tailLensMat;
  const plateMat = cachedMat('plate', () =>
    new THREE.MeshStandardMaterial({
      map: tex.plate,
      roughness: 0.35,
      metalness: 0.12,
    }),
  );

  const chassis = new THREE.Group();
  chassis.position.y = dropOffset;
  car.add(chassis);

  // 1. Sculpted lower aerodynamic body profile extruded sideways
  const bodyShape = new THREE.Shape();
  const base = spec.groundClearance;
  const belt = spec.beltY;
  bodyShape.moveTo(-halfL + 0.04, base + 0.04);
  bodyShape.lineTo(halfL - 0.12, base);
  bodyShape.quadraticCurveTo(halfL + 0.04, base + 0.04, halfL + 0.02, spec.noseSlope - 0.06);
  bodyShape.quadraticCurveTo(halfL - 0.04, spec.noseSlope + 0.08, spec.cabFrontX, belt);
  bodyShape.lineTo(spec.cabRearX + 0.04, belt + 0.04);
  bodyShape.quadraticCurveTo(-halfL + 0.02, belt + 0.02, -halfL - 0.02, belt - 0.12);
  bodyShape.lineTo(-halfL + 0.02, base + 0.06);
  bodyShape.closePath();

  const innerW = spec.width - 0.16;
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.055,
    bevelSegments: appearance.showroom ? 4 : 2,
    curveSegments: appearance.showroom ? 12 : 8,
  });
  bodyGeo.translate(0, 0, -innerW / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  chassis.add(bodyMesh);

  // 2. Sculpted flared fender wheel arches (gives dramatic muscular stance vs street cars)
  const archW = spec.hasWideRear ? 0.13 : 0.075;
  for (const [ax, extraW] of [
    [spec.axleFrontX, 0.04],
    [spec.axleRearX, archW],
  ]) {
    const flareGeo = new THREE.TorusGeometry(spec.wheelRadius + 0.055, 0.058 + extraW * 0.25, 8, 18, Math.PI);
    for (const side of [-1, 1]) {
      const flare = new THREE.Mesh(flareGeo, bodyMat);
      flare.position.set(ax, spec.wheelRadius + 0.02 - dropOffset * 0.45, side * (halfW - 0.035));
      flare.scale.set(1.06, 0.88, 1.0);
      chassis.add(flare);
    }
  }

  // Dark wheel-well cutouts so tires look recessed inside real arches
  const wellGeo = new THREE.CylinderGeometry(spec.wheelRadius + 0.06, spec.wheelRadius + 0.06, 0.26, 14);
  wellGeo.rotateX(Math.PI / 2);
  for (const ax of [spec.axleFrontX, spec.axleRearX]) {
    for (const side of [-1, 1]) {
      const well = new THREE.Mesh(wellGeo, matteTrimMat);
      well.position.set(ax, spec.wheelRadius + 0.02 - dropOffset * 0.5, side * (halfW - 0.16));
      chassis.add(well);
    }
  }

  // 3. Carbon-fiber aero front splitter, side skirts & rear diffuser
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.04, spec.width + 0.06),
    carbonMat,
  );
  splitter.position.set(halfL - 0.1, base + 0.01, 0);
  chassis.add(splitter);

  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(spec.axleFrontX - spec.axleRearX - spec.wheelRadius * 1.4, 0.055, 0.09),
      carbonMat,
    );
    skirt.position.set(0, base + 0.01, side * (halfW + 0.015));
    chassis.add(skirt);

    // Side air intake blade (distinct sporty crease)
    const intake = new THREE.Mesh(
      new THREE.BoxGeometry(style === 'supercar' ? 0.48 : 0.28, style === 'supercar' ? 0.2 : 0.1, 0.05),
      matteTrimMat,
    );
    intake.position.set(style === 'supercar' ? -0.32 : 0.42, belt - 0.17, side * (halfW - 0.02));
    chassis.add(intake);
  }

  const diffuser = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.14, spec.width - 0.06),
    carbonMat,
  );
  diffuser.position.set(-halfL + 0.08, base + 0.05, 0);
  chassis.add(diffuser);

  // Diffuser vertical aero fins
  for (const fz of [-0.32, -0.11, 0.11, 0.32]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.025), carbonMat);
    fin.position.set(-halfL - 0.01, base + 0.055, fz);
    chassis.add(fin);
  }

  // 4. Sculpted Curved Cabin Greenhouse (Windows + Painted Roof)
  const cabShape = new THREE.Shape();
  cabShape.moveTo(spec.cabRearX, belt - 0.02);
  cabShape.quadraticCurveTo(spec.cabRearX * 0.72, spec.roofY - 0.04, spec.cabPeakRearX, spec.roofY);
  cabShape.lineTo(spec.cabPeakFrontX, spec.roofY);
  cabShape.quadraticCurveTo(
    (spec.cabPeakFrontX + spec.cabFrontX) * 0.54,
    (spec.roofY + belt) * 0.55,
    spec.cabFrontX,
    belt - 0.02,
  );
  cabShape.closePath();

  const glassW = spec.width - 0.26;
  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: glassW,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: appearance.showroom ? 3 : 2,
    curveSegments: 10,
  });
  cabGeo.translate(0, 0, -glassW / 2);
  const cabin = new THREE.Mesh(cabGeo, glassMat);
  cabin.castShadow = true;
  chassis.add(cabin);

  // Painted roof skin sitting cleanly atop the greenhouse
  const roofLen = spec.cabPeakFrontX - spec.cabPeakRearX + 0.12;
  const roofMesh = new THREE.Mesh(
    new THREE.BoxGeometry(roofLen, 0.055, glassW - 0.04),
    appearance.modelSlug === 'lamborghini-huracan' ? carbonMat : bodyMat,
  );
  roofMesh.position.set((spec.cabPeakFrontX + spec.cabPeakRearX) / 2, spec.roofY + 0.022, 0);
  chassis.add(roofMesh);

  // Gloss black B-pillar dividers
  const bPillarX = (spec.cabPeakFrontX + spec.cabPeakRearX) / 2 - 0.04;
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, spec.roofY - belt + 0.04, 0.03),
      matteTrimMat,
    );
    pillar.position.set(bPillarX, (spec.roofY + belt) / 2, side * (glassW / 2 + 0.028));
    chassis.add(pillar);
  }

  // Optional shark-fin roof antenna
  if (spec.hasSharkFin) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.095, 4), matteTrimMat);
    fin.position.set(spec.cabPeakRearX + 0.08, spec.roofY + 0.08, 0);
    fin.scale.set(1.8, 1, 0.55);
    chassis.add(fin);
  }

  // Mid-mounted V10 glass louver engine deck on Huracán
  if (spec.hasLouverBay) {
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.68), carbonMat);
      slat.position.set(-0.62 - i * 0.11, belt + 0.14 - i * 0.032, 0);
      slat.rotation.z = 0.24;
      chassis.add(slat);
    }
    const v10Block = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.08, 0.44),
      new THREE.MeshStandardMaterial({ color: '#991B1B', metalness: 0.7, roughness: 0.3 }),
    );
    v10Block.position.set(-0.74, belt + 0.01, 0);
    chassis.add(v10Block);
  }

  // 5. Aerodynamic Side Mirrors (tinted with tintLevel) + Door Handles
  for (const side of [-1, 1]) {
    const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.11), matteTrimMat);
    mirrorStalk.position.set(spec.cabFrontX - 0.16, belt + 0.07, side * (halfW - 0.02));
    chassis.add(mirrorStalk);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.16), mirrorMat);
    mirrorCap.position.set(spec.cabFrontX - 0.19, belt + 0.09, side * (halfW + 0.07));
    mirrorCap.rotation.y = side * -0.18;
    chassis.add(mirrorCap);

    // Door handle strip
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.022), matteTrimMat);
    handle.position.set(-0.08, belt - 0.1, side * (halfW + 0.01));
    chassis.add(handle);
  }

  // 6. Front Fascia: Honeycomb Grille, Signature Accents & License Plate
  const frontGrille = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, spec.hasKidneyGrille ? 0.22 : 0.16, spec.width * 0.56),
    grilleMat,
  );
  frontGrille.position.set(halfL + 0.02, base + 0.15, 0);
  chassis.add(frontGrille);

  if (spec.hasKidneyGrille) {
    // BMW M3 twin kidney grille divider + chrome surround
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.06), matteTrimMat);
    divider.position.set(halfL + 0.025, base + 0.16, 0);
    chassis.add(divider);
  }

  if (spec.hasGtiStripe) {
    const redStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.032, spec.width * 0.84),
      new THREE.MeshStandardMaterial({ color: '#DC2626', emissive: '#7F1D1D', emissiveIntensity: 0.4 }),
    );
    redStripe.position.set(halfL + 0.03, spec.noseSlope + 0.02, 0);
    chassis.add(redStripe);
  }

  // Front & rear license plates
  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.08), plateMat);
  frontPlate.position.set(halfL + 0.056, base + 0.14, 0);
  frontPlate.rotation.y = Math.PI / 2;
  chassis.add(frontPlate);

  const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.085), plateMat);
  rearPlate.position.set(-halfL - 0.048, base + 0.24, 0);
  rearPlate.rotation.y = -Math.PI / 2;
  chassis.add(rearPlate);

  // 7. LED Headlights & Signature Taillights
  for (const side of [-1, 1]) {
    if (spec.hasRoundLights) {
      // Iconic Porsche 911 round tilted headlights
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.09, 16), drlMat);
      pod.rotation.z = Math.PI / 2 - 0.35;
      pod.position.set(halfL - 0.14, spec.noseSlope + 0.075, side * (halfW * 0.64));
      chassis.add(pod);
    } else if (spec.hasHexLights) {
      // Huracán sharp angular LED blades
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.22), drlMat);
      blade.position.set(halfL - 0.12, spec.noseSlope + 0.02, side * (halfW * 0.66));
      blade.rotation.z = -0.22;
      blade.rotation.y = side * -0.26;
      chassis.add(blade);
    } else {
      const hl = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, spec.hasSharpDrls ? 0.06 : 0.1, 0.26),
        drlMat,
      );
      hl.position.set(halfL - 0.04, spec.noseSlope + 0.02, side * (halfW * 0.64));
      hl.rotation.y = side * -0.15;
      chassis.add(hl);
    }

    // Taillight pods (unless full-width bar covers center)
    const tl = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, spec.hasHexLights ? 0.055 : 0.09, 0.28),
      tailMat,
    );
    tl.position.set(-halfL - 0.015, belt - 0.12, side * (halfW * 0.64));
    chassis.add(tl);
  }

  if (spec.hasLightBar) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.036, spec.width * 0.86), tailMat);
    bar.position.set(-halfL - 0.02, belt - 0.12, 0);
    chassis.add(bar);
  }

  attachCarHeadlightsAndTaillights({
    car,
    chassis,
    frontX: halfL - 0.02,
    rearX: -halfL - 0.02,
    headY: spec.noseSlope + 0.025,
    tailY: belt - 0.12,
    lightZ: halfW * 0.64,
    bodyWidth: spec.width,
    chmslX: spec.cabPeakRearX - 0.06,
    chmslY: spec.roofY - 0.015,
    showroom: appearance.showroom,
  });

  // 8. Rear Spoiler Upgrades
  if (spoilerLevel > 0) {
    const rearX = -halfL + 0.14;
    if (spoilerLevel === 1) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, spec.width - 0.06), carbonMat);
      lip.position.set(rearX, belt + 0.06, 0);
      lip.rotation.z = 0.24;
      chassis.add(lip);
    } else {
      const wingH = spoilerLevel >= 3 ? 0.28 : 0.17;
      const wingW = spoilerLevel >= 3 ? spec.width + 0.18 : spec.width + 0.02;
      const wingMat = spoilerLevel >= 3 ? carbonMat : bodyMat;
      for (const sz of [-0.28, 0.28]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, wingH, 0.042), carbonMat);
        strut.position.set(rearX, belt + 0.03 + wingH * 0.5, sz);
        strut.rotation.z = 0.18;
        chassis.add(strut);
      }
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, wingW), wingMat);
      blade.position.set(rearX - 0.03, belt + 0.06 + wingH, 0);
      blade.rotation.z = 0.12;
      chassis.add(blade);
      if (spoilerLevel >= 3) {
        const endGeo = new THREE.BoxGeometry(0.36, 0.19, 0.035);
        for (const ez of [-wingW / 2, wingW / 2]) {
          const ep = new THREE.Mesh(endGeo, wingMat);
          ep.position.set(rearX - 0.03, belt + 0.06 + wingH, ez);
          chassis.add(ep);
        }
      }
    }
  }

  // 9. Exhaust Tips (Chrome Single / Dual Sport / Quad Burnt-Blue Titanium)
  const pipeMat = new THREE.MeshStandardMaterial({
    color: exhaustLevel >= 3 ? '#60A5FA' : '#E2E8F0',
    metalness: 0.94,
    roughness: 0.16,
  });
  const pipeOffsets =
    exhaustLevel >= 3
      ? [-0.36, -0.23, 0.23, 0.36]
      : exhaustLevel === 2
        ? [-0.29, 0.29]
        : [-0.27];
  const pipeGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.18, 12);
  pipeGeo.rotateZ(Math.PI / 2);
  for (const pz of pipeOffsets) {
    const tip = new THREE.Mesh(pipeGeo, pipeMat);
    tip.position.set(-halfL - 0.04, base + 0.075, pz);
    chassis.add(tip);
  }

  // 10. Underglow Neon (Feathered glow spill + emissive sill light bars)
  if (neonColor) {
    const neonSpillMat = new THREE.MeshBasicMaterial({
      map: tex.underglow,
      color: neonColor,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const spill = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.length * 1.18, spec.width * 1.48),
      neonSpillMat,
    );
    spill.rotation.x = -Math.PI / 2;
    spill.position.y = 0.025;
    car.add(spill);

    const barMat = new THREE.MeshBasicMaterial({ color: neonColor });
    for (const side of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(spec.length * 0.62, 0.024, 0.028), barMat);
      bar.position.set(0, base + 0.015, side * (halfW - 0.04));
      chassis.add(bar);
    }
  }

  // 11. Four Custom Sculpted Multi-Spoke Wheels (grounded flush at y = 0)
  const wheelZ = halfW - spec.wheelWidth * 0.25;
  for (const [wx, wz, isLeft] of [
    [spec.axleRearX, -wheelZ, false],
    [spec.axleRearX, wheelZ, true],
    [spec.axleFrontX, -wheelZ, false],
    [spec.axleFrontX, wheelZ, true],
  ] as [number, number, boolean][]) {
    const w = createSculptedWheel(
      spec.wheelRadius,
      spec.wheelWidth,
      wheelStyle,
      tireMat,
      rimMat,
      carbonMat,
      caliperMat,
      isLeft,
      segs,
    );
    w.position.set(wx, spec.wheelRadius, wz);
    car.add(w);
  }

  return car;
}
