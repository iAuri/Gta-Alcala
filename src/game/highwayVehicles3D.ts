import * as THREE from 'three';
import {
  createHeadlightBeamMaterial,
  type HighwayTexturePack,
} from './highwayPBR3D.ts';

export type TrafficVehicleKind = 'sedan' | 'van' | 'coupe' | 'taxi';

export interface TrafficVehicleHandles {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  headlightMats: THREE.MeshBasicMaterial[];
  taillightMats: THREE.MeshBasicMaterial[];
  headlightFlares: THREE.Sprite[];
  brakeGlowSprites: THREE.Sprite[];
  rearPoolMesh: THREE.Mesh;
  headlightBeamGroup: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  taxiSignMat?: THREE.MeshBasicMaterial;
  setLightingMood: (lampFactor: number, wetness: number, isBraking: boolean) => void;
}

function buildExtrudedCarSideGeometry(
  length: number,
  width: number,
  kind: TrafficVehicleKind,
): THREE.BufferGeometry {
  const halfL = length * 0.5;
  const s = new THREE.Shape();

  if (kind === 'van') {
    s.moveTo(-halfL, 0.3);
    s.lineTo(halfL, 0.3);
    s.lineTo(halfL, 1.56);
    s.quadraticCurveTo(halfL, 1.72, halfL - 0.16, 1.74);
    s.lineTo(-halfL + 0.92, 1.74);
    s.lineTo(-halfL + 0.42, 1.15);
    s.lineTo(-halfL + 0.08, 1.0);
    s.quadraticCurveTo(-halfL, 0.92, -halfL, 0.72);
    s.closePath();
  } else if (kind === 'coupe') {
    s.moveTo(-halfL, 0.25);
    s.lineTo(halfL, 0.25);
    s.lineTo(halfL - 0.04, 0.72);
    s.lineTo(halfL - 0.42, 0.88);
    s.lineTo(halfL - 1.1, 1.24);
    s.lineTo(-halfL + 1.5, 1.24);
    s.lineTo(-halfL + 0.85, 0.78);
    s.lineTo(-halfL + 0.08, 0.62);
    s.quadraticCurveTo(-halfL, 0.56, -halfL, 0.42);
    s.closePath();
  } else {
    // Sedan / Taxi sculpted aerodynamic profile
    s.moveTo(-halfL, 0.26);
    s.lineTo(halfL, 0.26);
    s.lineTo(halfL - 0.05, 0.82);
    s.lineTo(halfL - 0.55, 0.92);
    s.lineTo(halfL - 1.05, 1.38);
    s.lineTo(-halfL + 1.48, 1.38);
    s.lineTo(-halfL + 0.88, 0.88);
    s.lineTo(-halfL + 0.1, 0.72);
    s.quadraticCurveTo(-halfL, 0.66, -halfL, 0.48);
    s.closePath();
  }

  const bevel = 0.085;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(1.2, width - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.65,
    bevelSegments: 2,
  });
  // Center along Z (extrusion) and rotate so car front faces -Z (away from camera!)
  geo.translate(0, 0, -(width - bevel * 2) * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Shared reusable geometries & materials across all spawned traffic vehicles
 * to keep draw calls, GPU memory, and GC overhead razor-low!
 */
interface SharedTrafficCache {
  bodyGeos: Record<TrafficVehicleKind, THREE.BufferGeometry>;
  tireGeo: THREE.CylinderGeometry;
  rimGeo: THREE.CylinderGeometry;
  spokeGeo: THREE.BoxGeometry;
  caliperGeo: THREE.BoxGeometry;
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  darkTrimMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  shadowPlaneGeo: THREE.PlaneGeometry;
  shadowPlaneMat: THREE.MeshBasicMaterial;
  beamGeo: THREE.ConeGeometry;
  beamMat: THREE.ShaderMaterial;
  rearPoolGeo: THREE.PlaneGeometry;
  plateMat: THREE.MeshBasicMaterial;
  amberMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

let sharedCache: SharedTrafficCache | null = null;

export function getSharedTrafficCache(
  texPack: HighwayTexturePack,
  useClearcoat: boolean,
): SharedTrafficCache {
  if (sharedCache) return sharedCache;

  const tireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.27, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.28, 0.38, 0.045);
  const caliperGeo = new THREE.BoxGeometry(0.18, 0.14, 0.1);

  const shadowTexCanvas = document.createElement('canvas');
  shadowTexCanvas.width = 64;
  shadowTexCanvas.height = 128;
  const sctx = shadowTexCanvas.getContext('2d')!;
  const sg = sctx.createRadialGradient(32, 64, 6, 32, 64, 34);
  sg.addColorStop(0, 'rgba(0,0,0,0.72)');
  sg.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 64, 128);
  const shadowTex = new THREE.CanvasTexture(shadowTexCanvas);
  shadowTex.colorSpace = THREE.SRGBColorSpace;

  const beamGeo = new THREE.ConeGeometry(1.65, 10.5, 14, 1, true);
  beamGeo.translate(0, -5.25, 0);
  beamGeo.rotateX(Math.PI / 2);

  sharedCache = {
    bodyGeos: {
      sedan: buildExtrudedCarSideGeometry(4.35, 1.98, 'sedan'),
      van: buildExtrudedCarSideGeometry(4.92, 2.16, 'van'),
      coupe: buildExtrudedCarSideGeometry(4.15, 2.0, 'coupe'),
      taxi: buildExtrudedCarSideGeometry(4.35, 1.98, 'taxi'),
    },
    tireGeo,
    rimGeo,
    spokeGeo,
    caliperGeo,
    tireMat: new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.88, metalness: 0.06 }),
    rimMat: new THREE.MeshStandardMaterial({ color: 0xbac7d5, roughness: 0.22, metalness: 0.92 }),
    caliperMat: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.55 }),
    darkTrimMat: new THREE.MeshStandardMaterial({ color: 0x171d26, roughness: 0.62, metalness: 0.22 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.96 }),
    glassMat: new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      roughness: 0.06,
      metalness: 0.72,
      clearcoat: useClearcoat ? 1.0 : 0,
      clearcoatRoughness: 0.04,
    }),
    shadowPlaneGeo: new THREE.PlaneGeometry(2.55, 5.4),
    shadowPlaneMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    }),
    beamGeo,
    beamMat: createHeadlightBeamMaterial(0xfff1d6, 0.14),
    rearPoolGeo: new THREE.PlaneGeometry(2.6, 3.8),
    plateMat: new THREE.MeshBasicMaterial({ map: texPack.plateTex }),
    amberMat: new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    dispose: () => {
      if (!sharedCache) return;
      Object.values(sharedCache.bodyGeos).forEach((g) => g.dispose());
      sharedCache.tireGeo.dispose();
      sharedCache.rimGeo.dispose();
      sharedCache.spokeGeo.dispose();
      sharedCache.caliperGeo.dispose();
      sharedCache.tireMat.dispose();
      sharedCache.rimMat.dispose();
      sharedCache.caliperMat.dispose();
      sharedCache.darkTrimMat.dispose();
      sharedCache.chromeMat.dispose();
      sharedCache.glassMat.dispose();
      sharedCache.shadowPlaneGeo.dispose();
      shadowTex.dispose();
      sharedCache.shadowPlaneMat.dispose();
      sharedCache.beamGeo.dispose();
      sharedCache.beamMat.dispose();
      sharedCache.rearPoolGeo.dispose();
      sharedCache.plateMat.dispose();
      sharedCache.amberMat.dispose();
      sharedCache = null;
    },
  };
  return sharedCache;
}

export function createPBRTrafficVehicle(
  kind: TrafficVehicleKind,
  colorHex: number,
  texPack: HighwayTexturePack,
  useClearcoat: boolean,
  enableBeams: boolean,
): TrafficVehicleHandles {
  const c = getSharedTrafficCache(texPack, useClearcoat);
  const g = new THREE.Group();
  const isVan = kind === 'van';
  const isCoupe = kind === 'coupe';
  const width = isVan ? 2.16 : isCoupe ? 2.0 : 1.98;
  const len = isVan ? 4.92 : isCoupe ? 4.15 : 4.35;

  // Ground contact shadow plane (keeps vehicle solidly planted on asphalt)
  const contact = new THREE.Mesh(c.shadowPlaneGeo, c.shadowPlaneMat);
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.02;
  contact.scale.set(width / 2.0, len / 4.35, 1);
  g.add(contact);

  // Sculpted clearcoat metallic-flake chassis
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: kind === 'taxi' ? 0xfacc15 : kind === 'van' ? 0xf1f5f9 : colorHex,
    normalMap: texPack.paintFlakeNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: isVan ? 0.36 : 0.2,
    metalness: isVan ? 0.28 : 0.58,
    clearcoat: useClearcoat ? 1.0 : 0.35,
    clearcoatRoughness: 0.08,
  });
  const bodyMesh = new THREE.Mesh(c.bodyGeos[kind], bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  g.add(bodyMesh);

  // Tinted reflective rear windshield & side glazing
  if (isVan) {
    const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.52, 0.08), c.glassMat);
    rearWin.position.set(0, 1.32, len * 0.5 + 0.01);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.03, 0.2, len * 0.88),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.3 }),
    );
    stripe.position.set(0, 0.94, 0.08);
    g.add(rearWin, stripe);
  } else {
    const rearGlass = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.72, isCoupe ? 0.34 : 0.42, 0.14),
      c.glassMat,
    );
    rearGlass.position.set(0, isCoupe ? 1.04 : 1.15, len * 0.5 - (isCoupe ? 0.76 : 0.8));
    rearGlass.rotation.x = isCoupe ? -0.92 : -0.78;
    g.add(rearGlass);

    const sideGlass = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.86, isCoupe ? 0.28 : 0.34, len * 0.42),
      c.glassMat,
    );
    sideGlass.position.set(0, isCoupe ? 1.06 : 1.16, 0.08);
    g.add(sideGlass);
  }

  // Sculpted rear diffuser, twin chrome exhaust pipes & Spanish license plate
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.24, 0.18), c.darkTrimMat);
  bumper.position.set(0, 0.33, len * 0.5 + 0.01);
  g.add(bumper);

  for (const sx of [-0.54, 0.54]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.16, 10), c.chromeMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(sx, 0.28, len * 0.5 + 0.08);
    g.add(ex);
  }

  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.15), c.plateMat);
  plate.position.set(0, 0.54, len * 0.5 + 0.04);
  g.add(plate);

  // Side aerodynamic wing mirrors
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.14), bodyMat);
    mirror.position.set(side * (width * 0.5 + 0.06), isVan ? 1.12 : 0.92, -len * 0.16);
    g.add(mirror);
  }

  // Taxi illuminated roof sign OR Coupe GT spoiler
  let taxiSignMat: THREE.MeshBasicMaterial | undefined;
  if (kind === 'taxi') {
    taxiSignMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.24), taxiSignMat);
    sign.position.set(0, 1.54, 0.05);
    g.add(sign);
  } else if (isCoupe) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, 0.055, 0.26), c.darkTrimMat);
    wing.position.set(0, 0.98, len * 0.5 - 0.18);
    for (const sx of [-0.52, 0.52]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.16), c.darkTrimMat);
      strut.position.set(sx, 0.88, len * 0.5 - 0.22);
      g.add(strut);
    }
    g.add(wing);
  }

  // Vivid LED Brake / Tail Light Cluster + Additive Halos + Red Ground Reflection Pool!
  const taillightMats: THREE.MeshBasicMaterial[] = [];
  const brakeGlowSprites: THREE.Sprite[] = [];
  const tailY = isVan ? 0.82 : 0.68;
  for (const side of [-1, 1]) {
    const tMat = new THREE.MeshBasicMaterial({ color: 0xff1f2f });
    taillightMats.push(tMat);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.09), tMat);
    bar.position.set(side * width * 0.34, tailY, len * 0.5 + 0.03);
    g.add(bar);

    const spriteMat = new THREE.SpriteMaterial({
      map: texPack.brakeGlow,
      color: 0xff2233,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(spriteMat);
    sp.position.set(side * width * 0.34, tailY, len * 0.5 + 0.14);
    sp.scale.set(1.15, 0.72, 1);
    g.add(sp);
    brakeGlowSprites.push(sp);

    // Side amber corner pips
    const ind = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.08), c.amberMat);
    ind.position.set(side * width * 0.45, tailY, len * 0.5 + 0.035);
    g.add(ind);
  }

  // High-mount 3rd brake light bar
  const chmslMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  taillightMats.push(chmslMat);
  const chmsl = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.055, 0.06), chmslMat);
  chmsl.position.set(0, isVan ? 1.62 : isCoupe ? 1.24 : 1.38, isVan ? len * 0.5 + 0.02 : len * 0.5 - 0.85);
  g.add(chmsl);

  // Red tail reflection pool on asphalt behind car (intensifies dramatically on wet night road!)
  const rearPoolMat = new THREE.MeshBasicMaterial({
    map: texPack.brakeGlow,
    color: 0xff1e2d,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rearPoolMesh = new THREE.Mesh(c.rearPoolGeo, rearPoolMat);
  rearPoolMesh.rotation.x = -Math.PI / 2;
  rearPoolMesh.position.set(0, 0.03, len * 0.5 + 1.45);
  g.add(rearPoolMesh);

  // Front Headlights (illuminating road ahead & visible in wet reflections!)
  const headlightMats: THREE.MeshBasicMaterial[] = [];
  const headlightFlares: THREE.Sprite[] = [];
  const headlightBeamGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    const hMat = new THREE.MeshBasicMaterial({ color: 0xfff8e7 });
    headlightMats.push(hMat);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), hMat);
    hl.position.set(side * width * 0.34, isVan ? 0.72 : 0.6, -len * 0.5 - 0.02);
    g.add(hl);

    const flareMat = new THREE.SpriteMaterial({
      map: texPack.headlightFlare,
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fl = new THREE.Sprite(flareMat);
    fl.position.set(side * width * 0.34, isVan ? 0.72 : 0.6, -len * 0.5 - 0.12);
    fl.scale.set(0.9, 0.55, 1);
    g.add(fl);
    headlightFlares.push(fl);

    if (enableBeams) {
      const beam = new THREE.Mesh(c.beamGeo, c.beamMat);
      beam.position.set(side * width * 0.34, isVan ? 0.66 : 0.52, -len * 0.5 - 0.12);
      beam.rotation.x = 0.07;
      headlightBeamGroup.add(beam);
    }
  }
  headlightBeamGroup.visible = false;
  g.add(headlightBeamGroup);

  // 4 Detailed Spinning Multi-Spoke Alloy Wheels + Red Brake Calipers
  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [-width * 0.49, -len * 0.31],
    [width * 0.49, -len * 0.31],
    [-width * 0.49, len * 0.31],
    [width * 0.49, len * 0.31],
  ]) {
    const wp = new THREE.Group();
    wp.position.set(wx, 0.35, wz);
    const tire = new THREE.Mesh(c.tireGeo, c.tireMat);
    const rim = new THREE.Mesh(c.rimGeo, c.rimMat);
    const sp1 = new THREE.Mesh(c.spokeGeo, c.rimMat);
    const sp2 = sp1.clone();
    sp2.rotation.x = Math.PI / 3;
    const sp3 = sp1.clone();
    sp3.rotation.x = (Math.PI * 2) / 3;
    wp.add(tire, rim, sp1, sp2, sp3);
    g.add(wp);
    wheels.push(wp);

    // Non-rotating brake caliper tucked neatly inside rim
    const cal = new THREE.Mesh(c.caliperGeo, c.caliperMat);
    cal.position.set(wx * 0.94, 0.38, wz + 0.08);
    g.add(cal);
  }

  const setLightingMood = (lampFactor: number, wetness: number, isBraking: boolean) => {
    const brakeBoost = isBraking ? 1.0 : 0.48 + lampFactor * 0.42;
    for (const tm of taillightMats) {
      tm.color.setRGB(
        isBraking ? 1.8 : 0.85 + lampFactor * 0.45,
        isBraking ? 0.14 : 0.06,
        isBraking ? 0.14 : 0.08,
      );
    }
    for (const sp of brakeGlowSprites) {
      const m = sp.material as THREE.SpriteMaterial;
      m.opacity = Math.min(0.95, brakeBoost * (0.45 + lampFactor * 0.35 + wetness * 0.18));
      const sc = isBraking ? 1.55 : 0.95 + lampFactor * 0.35;
      sp.scale.set(1.15 * sc, 0.72 * sc, 1);
    }
    rearPoolMat.opacity = Math.min(
      0.85,
      (0.08 + lampFactor * 0.36) * (0.65 + wetness * 1.15) * (isBraking ? 1.5 : 1.0),
    );
    headlightBeamGroup.visible = enableBeams && lampFactor > 0.22;
    for (const fl of headlightFlares) {
      (fl.material as THREE.SpriteMaterial).opacity = 0.06 + lampFactor * 0.7;
    }
  };

  return {
    group: g,
    wheels,
    headlightMats,
    taillightMats,
    headlightFlares,
    brakeGlowSprites,
    rearPoolMesh,
    headlightBeamGroup,
    bodyMat,
    taxiSignMat,
    setLightingMood,
  };
}

// ---------------------------------------------------------------------------
// Hyperrealistic First-Person Owned Car Cockpit Builder
// ---------------------------------------------------------------------------
export interface PlayerCockpitHandles {
  root: THREE.Group;
  wheelPivot: THREE.Group;
  wiperL: THREE.Group;
  wiperR: THREE.Group;
  wetGlass: THREE.Mesh;
  wetGlassMat: THREE.MeshPhysicalMaterial;
  headlightL: THREE.SpotLight;
  headlightR: THREE.SpotLight;
  beamGroup: THREE.Group;
  beamMatL: THREE.ShaderMaterial;
  beamMatR: THREE.ShaderMaterial;
  dashTrimMat: THREE.MeshBasicMaterial;
  mirrorGlassL: THREE.Mesh;
  mirrorGlassR: THREE.Mesh;
}

export function buildPlayerCockpitPBR(opts: {
  paintColorHex: string;
  neonColorHex: string;
  tintLevel: number;
  carStyle: string;
  texPack: HighwayTexturePack;
  useClearcoat: boolean;
  isSoftwareGl: boolean;
}): PlayerCockpitHandles {
  const { paintColorHex, neonColorHex, tintLevel, carStyle, texPack, useClearcoat, isSoftwareGl } = opts;
  const root = new THREE.Group();

  const hoodMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintColorHex),
    normalMap: texPack.paintFlakeNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.16,
    metalness: 0.62,
    clearcoat: useClearcoat ? 1.0 : 0.4,
    clearcoatRoughness: 0.06,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    map: texPack.dashLeather.map,
    normalMap: texPack.dashLeather.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: texPack.dashLeather.roughnessMap,
    roughness: 0.85,
    metalness: 0.12,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.24,
    metalness: 0.92,
  });
  const neonDashMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(neonColorHex),
  });
  const mirrorMat = new THREE.MeshPhysicalMaterial({
    color: tintLevel >= 1 ? 0x090d16 : new THREE.Color(paintColorHex),
    roughness: 0.18,
    metalness: 0.55,
    clearcoat: useClearcoat ? 1.0 : 0,
  });
  const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    roughness: 0.05,
    metalness: 0.95,
    clearcoat: 1.0,
  });

  // Sculpted clearcoat metallic car hood + aerodynamic power dome & washer nozzles
  const hoodWidth = carStyle === 'supercar' ? 1.92 : 1.82;
  const hoodLen = carStyle === 'supercar' ? 1.88 : carStyle === 'compact' ? 1.48 : 1.72;
  const hoodMesh = new THREE.Mesh(
    new THREE.BoxGeometry(hoodWidth, 0.18, hoodLen),
    hoodMat,
  );
  hoodMesh.position.set(0, 0.66, -1.68);
  hoodMesh.rotation.x = carStyle === 'supercar' ? 0.1 : 0.065;
  hoodMesh.receiveShadow = true;
  root.add(hoodMesh);

  const hoodRidge = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.065, hoodLen * 0.8),
    hoodMat,
  );
  hoodRidge.position.set(0, 0.75, -1.62);
  hoodRidge.rotation.x = hoodMesh.rotation.x;
  root.add(hoodRidge);

  for (const sx of [-0.54, 0.54]) {
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, hoodLen * 0.82), hoodMat);
    crease.position.set(sx, 0.74, -1.64);
    crease.rotation.x = hoodMesh.rotation.x;
    crease.rotation.y = sx < 0 ? 0.07 : -0.07;
    root.add(crease);
  }

  // Sculpted windshield A-pillars framing left/right subtly
  const pillarGeo = new THREE.BoxGeometry(0.085, 0.94, 0.13);
  const pillarL = new THREE.Mesh(pillarGeo, dashMat);
  pillarL.position.set(-1.05, 1.18, -0.78);
  pillarL.rotation.set(0.32, 0, -0.18);
  const pillarR = new THREE.Mesh(pillarGeo, dashMat);
  pillarR.position.set(1.05, 1.18, -0.78);
  pillarR.rotation.set(0.32, 0, 0.18);
  root.add(pillarL, pillarR);

  // Aerodynamic side mirrors with reflective glass & LED amber strip
  let mirrorGlassL!: THREE.Mesh;
  let mirrorGlassR!: THREE.Mesh;
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.08), dashMat);
    arm.position.set(side * 1.04, 0.88, -0.92);
    const mHousing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.145, 0.18), mirrorMat);
    mHousing.position.set(side * 1.17, 0.9, -0.92);
    const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.105), mirrorGlassMat);
    mGlass.position.set(side * 1.17, 0.9, -0.825);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.018, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    );
    led.position.set(side * 1.17, 0.84, -0.84);
    root.add(arm, mHousing, mGlass, led);
    if (side < 0) mirrorGlassL = mGlass;
    else mirrorGlassR = mGlass;
  }

  // Rear-view mirror tucked cleanly at top center edge
  const rvStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.1, 6), dashMat);
  rvStem.position.set(0, 1.56, -0.82);
  const rvBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.085, 0.06), dashMat);
  rvBody.position.set(0, 1.49, -0.82);
  const rvGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.065), mirrorGlassMat);
  rvGlass.position.set(0, 1.49, -0.788);
  root.add(rvStem, rvBody, rvGlass);

  // Upper windshield tinted sun-strip (matches owned car tintLevel!)
  const tintOpacity = tintLevel === 2 ? 0.56 : tintLevel === 1 ? 0.36 : 0.15;
  const sunVisor = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.24),
    new THREE.MeshBasicMaterial({
      color: 0x050811,
      transparent: true,
      opacity: tintOpacity,
      depthWrite: false,
    }),
  );
  sunVisor.position.set(0, 1.56, -0.86);
  root.add(sunVisor);

  // Subtle wet windshield droplet normal overlay (activates smoothly during rain!)
  const wetGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    normalMap: texPack.glassDropletNormal,
    normalScale: new THREE.Vector2(0.0, 0.0),
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: useClearcoat ? 0.9 : 0,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const wetGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 1.15), wetGlassMat);
  wetGlass.position.set(0, 1.18, -0.9);
  wetGlass.renderOrder = 3;
  root.add(wetGlass);

  // Articulated windshield wipers (sweep automatically when raining!)
  const createWiper = (baseX: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(baseX, 0.78, -0.96);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.018, 0.022), dashMat);
    arm.position.set(0.34, 0, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.026, 0.016), alloyMat);
    blade.position.set(0.42, 0.015, 0.01);
    pivot.add(arm, blade);
    pivot.rotation.z = 0.04;
    return pivot;
  };
  const wiperL = createWiper(-0.62);
  const wiperR = createWiper(0.02);
  root.add(wiperL, wiperR);

  // Stitched leather dashboard + glowing ambient neon strip + binnacle cluster
  const dashBody = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.34, 0.56), dashMat);
  dashBody.position.set(0, 0.65, -0.72);
  const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.024, 0.03), neonDashMat);
  dashTrim.position.set(0, 0.81, -0.49);
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.14), dashMat);
  binnacle.position.set(0, 0.86, -0.66);
  const clusterScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.135),
    new THREE.MeshBasicMaterial({ map: texPack.dashClusterTex }),
  );
  clusterScreen.position.set(0, 0.84, -0.588);
  root.add(dashBody, dashTrim, binnacle, clusterScreen);

  // Sport flat-bottom leather steering wheel with brushed alloy spokes & race marker
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(0, 0.84, -0.48);
  wheelPivot.rotation.x = 0.25;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 12, 28), dashMat);
  const topBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.056, 0.062),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(paintColorHex) }),
  );
  topBand.position.set(0, 0.2, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.042, 16), dashMat);
  hub.rotation.x = Math.PI / 2;
  const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.024, 12), alloyMat);
  emblem.position.set(0, 0, 0.023);
  const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.034, 0.024), alloyMat);
  spokeL.position.set(-0.11, -0.02, 0);
  const spokeR = spokeL.clone();
  spokeR.position.x = 0.11;
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.024), alloyMat);
  spokeB.position.set(0, -0.11, 0);
  // Subtle paddle shifters behind wheel
  const paddleL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.09, 0.012), alloyMat);
  paddleL.position.set(-0.12, 0.04, -0.03);
  const paddleR = paddleL.clone();
  paddleR.position.x = 0.12;
  wheelPivot.add(wheelRim, topBand, hub, emblem, spokeL, spokeR, spokeB, paddleL, paddleR);
  root.add(wheelPivot);

  // Twin Player Headlights (Real SpotLights cutting forward down the highway!)
  const headlightL = new THREE.SpotLight(0xfff4dc, 0, 86, Math.PI * 0.24, 0.65, 1.15);
  headlightL.position.set(-0.78, 0.56, -2.15);
  headlightL.target.position.set(-0.45, -0.25, -34);
  const headlightR = new THREE.SpotLight(0xfff4dc, 0, 86, Math.PI * 0.24, 0.65, 1.15);
  headlightR.position.set(0.78, 0.56, -2.15);
  headlightR.target.position.set(0.45, -0.25, -34);
  if (!isSoftwareGl) {
    root.add(headlightL, headlightL.target, headlightR, headlightR.target);
  }

  // Twin Volumetric Headlight Light Cones (visible at night / heavy rain)
  const beamGroup = new THREE.Group();
  const beamGeo = new THREE.ConeGeometry(3.2, 26, 16, 1, true);
  beamGeo.translate(0, -13, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMatL = createHeadlightBeamMaterial(0xdbeafe, 0.11);
  const beamMatR = createHeadlightBeamMaterial(0xdbeafe, 0.11);
  const beamL = new THREE.Mesh(beamGeo, beamMatL);
  beamL.position.set(-0.82, 0.45, -2.25);
  beamL.rotation.x = 0.05;
  beamL.rotation.y = -0.025;
  const beamR = new THREE.Mesh(beamGeo, beamMatR);
  beamR.position.set(0.82, 0.45, -2.25);
  beamR.rotation.x = 0.05;
  beamR.rotation.y = 0.025;
  beamGroup.add(beamL, beamR);
  beamGroup.visible = false;
  root.add(beamGroup);

  return {
    root,
    wheelPivot,
    wiperL,
    wiperR,
    wetGlass,
    wetGlassMat,
    headlightL,
    headlightR,
    beamGroup,
    beamMatL,
    beamMatR,
    dashTrimMat: neonDashMat,
    mirrorGlassL,
    mirrorGlassR,
  };
}
