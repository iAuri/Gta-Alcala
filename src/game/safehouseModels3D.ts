/**
 * Sculpted multi-part PBR 3D builders for:
 *  1) All 49 catalog decor items (`buildDecorItem3D`) using beveled ExtrudeGeometry,
 *     LatheGeometry silhouettes, TubeGeometry curves, and normal/roughness/sheen
 *     PBR materials from `SafehouseMaterialLibrary` (zero boxy placeholders).
 *  2) The 3 live functional room anchors (`buildGrowBayAnchor`, `buildVaultBayAnchor`,
 *     `buildGarageBayAnchor`) reusing `createPremiumCar3D()` from showroomCars3D.ts.
 *
 * Every builder seats its bottom pivot cleanly at y = 0 (rugs at y = 0.024)
 * with soft contact shadows so nothing ever floats or Z-fights.
 */
import * as THREE from 'three';
import { CAR_MODELS_BY_SLUG } from '../shared/constants.ts';
import { createPremiumCar3D } from './showroomCars3D.ts';
import { buildCannabisPlantGroup } from './cannabisPlant3D.ts';
import type { SafehouseMaterialLibrary } from './safehouseMaterials3D.ts';
import type { GrowPotInfo, PlayerCarInfo } from '../shared/types.ts';

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  seg: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Creates a 2D rounded rectangle Shape centered at (0, 0). */
function createRoundedShape(w: number, h: number, radius: number): THREE.Shape {
  const r = Math.max(0.004, Math.min(radius, w * 0.46, h * 0.46));
  const hw = w / 2;
  const hh = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

/** Adds a soft rounded beveled solid (pillowed cushions, curved slabs, molded cabinets). */
function addBeveledBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  radius: number,
  bevel: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
  castShadow = true,
): THREE.Mesh {
  const b = Math.min(bevel, d * 0.35, w * 0.25, h * 0.25);
  const shape = createRoundedShape(Math.max(0.01, w - b * 2), Math.max(0.01, h - b * 2), radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.center();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rotX, rotY, rotZ);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Adds a sculpted revolved profile via LatheGeometry (vases, shades, bowls, turned legs). */
function addLathe(
  parent: THREE.Object3D,
  pts: Array<[number, number]>,
  seg: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
): THREE.Mesh {
  const v2 = pts.map(([r, py]) => new THREE.Vector2(Math.max(0.002, r), py));
  const geo = new THREE.LatheGeometry(v2, seg);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Adds a smoothly swept cylindrical curve via TubeGeometry (lamp arcs, stems, armrests). */
function addTube(
  parent: THREE.Object3D,
  pts: Array<[number, number, number]>,
  radius: number,
  tubularSeg: number,
  mat: THREE.Material,
  radialSeg = 10,
  castShadow = true,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, tubularSeg, radius, radialSeg, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Adds a soft arched wooden frame shape (bookshelf crown, headboard, mirror). */
function addArchPanel(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
): THREE.Mesh {
  const r = w / 2;
  const straightH = Math.max(0.05, h - r);
  const s = new THREE.Shape();
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, straightH);
  s.absarc(0, straightH, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: d,
    bevelEnabled: true,
    bevelSize: 0.015,
    bevelThickness: 0.015,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -d / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Adds a glossy oval/rectangular display screen cleanly offset from its bezel. */
function addDisplayPlane(
  parent: THREE.Object3D,
  w: number,
  h: number,
  tex: THREE.Texture,
  x: number,
  y: number,
  z: number,
  rotX = 0,
  rotY = 0,
): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: '#FFFFFF',
    emissiveMap: tex,
    emissiveIntensity: 0.62,
    roughness: 0.14,
    metalness: 0.05,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rotX, rotY, 0);
  parent.add(mesh);
  return mesh;
}

/** Helper for turned wooden mid-century tapered leg. */
function addTurnedLeg(
  parent: THREE.Object3D,
  height: number,
  topR: number,
  botR: number,
  mat: THREE.Material,
  x: number,
  z: number,
  tiltX = 0,
  tiltZ = 0,
): THREE.Mesh {
  const leg = addLathe(
    parent,
    [
      [botR, 0],
      [botR * 1.15, height * 0.18],
      [topR * 0.85, height * 0.72],
      [topR, height],
    ],
    10,
    mat,
    x,
    0,
    z,
    false,
  );
  leg.rotation.set(tiltX, 0, tiltZ);
  return leg;
}

/** Creates a trapezoidal cast-gold ingot geometry with chamfered top bevels. */
function createGoldIngotGeo(length = 0.24, height = 0.082, width = 0.11): THREE.BufferGeometry {
  const hw = width * 0.5;
  const topW = width * 0.34;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(topW, height);
  shape.lineTo(-topW, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  geo.rotateY(Math.PI / 2);
  geo.center();
  return geo;
}

/** Builds a detailed, sculpted multi-part PBR 3D mesh for any catalog furniture ID. */
export function buildDecorItem3D(
  catalogId: string,
  mats: SafehouseMaterialLibrary,
  castShadow = true,
): THREE.Group {
  const group = new THREE.Group();
  group.userData.catalogId = catalogId;

  switch (catalogId) {
    case 'sofa_l': {
      const boucle = mats.boucleSageMat;
      const boucleLight = mats.boucleCreamMat;
      const ochreThrow = new THREE.MeshPhysicalMaterial({
        color: '#BA7E3C',
        normalMap: mats.boucleSageMat.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: mats.boucleSageMat.roughnessMap,
        roughness: 1,
        sheen: 0.65,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color('#E3B678'),
      });
      // Turned tapered walnut legs
      for (const [lx, lz] of [[-1.12, -0.58], [1.12, -0.58], [1.12, 0.12], [-1.12, 0.62], [-0.42, 0.62]]) {
        addTurnedLeg(group, 0.14, 0.036, 0.022, mats.walnutMat, lx, lz);
      }
      // Sculpted rounded walnut plinth
      addBeveledBox(group, 2.48, 0.12, 0.88, 0.09, 0.025, mats.walnutMat, 0, 0.17, -0.24, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.88, 0.12, 0.72, 0.09, 0.025, mats.walnutMat, -0.8, 0.17, 0.36, 0, 0, 0, castShadow);
      // Curved pillowy backrest & wide rolled armrests
      addBeveledBox(group, 2.54, 0.56, 0.25, 0.12, 0.055, boucle, 0, 0.54, -0.56, -0.07, 0, 0, castShadow);
      addBeveledBox(group, 0.24, 0.42, 0.96, 0.12, 0.05, boucle, 1.16, 0.42, -0.2, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.24, 0.42, 1.46, 0.12, 0.05, boucle, -1.16, 0.42, 0.02, 0, 0, 0, castShadow);
      // Soft pillowed seat cushions
      addBeveledBox(group, 0.72, 0.2, 0.7, 0.11, 0.05, boucle, -0.74, 0.31, -0.14, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.74, 0.2, 0.7, 0.11, 0.05, boucle, 0.02, 0.31, -0.14, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.74, 0.2, 0.7, 0.11, 0.05, boucle, 0.78, 0.31, -0.14, 0, 0, 0, castShadow);
      // Chaise rounded lounge cushion
      addBeveledBox(group, 0.74, 0.2, 0.72, 0.12, 0.05, boucle, -0.74, 0.31, 0.42, 0, 0, 0, castShadow);
      // Soft contrast back pillows & draped ochre throw blanket
      addBeveledBox(group, 0.64, 0.38, 0.16, 0.11, 0.045, boucleLight, -0.68, 0.56, -0.39, -0.22, 0.04, 0, false);
      addBeveledBox(group, 0.64, 0.38, 0.16, 0.11, 0.045, boucleLight, 0.06, 0.56, -0.39, -0.2, -0.02, 0, false);
      addBeveledBox(group, 0.64, 0.38, 0.16, 0.11, 0.045, boucleLight, 0.76, 0.56, -0.39, -0.22, -0.05, 0, false);
      addBeveledBox(group, 0.38, 0.33, 0.14, 0.11, 0.04, ochreThrow, -0.84, 0.54, -0.28, -0.28, 0.22, 0.1, false);
      addBeveledBox(group, 0.34, 0.3, 0.14, 0.1, 0.04, mats.leatherCognacMat, 0.88, 0.53, -0.26, -0.26, -0.28, -0.12, false);
      // Woven blanket draped softly over the chaise edge
      addTube(
        group,
        [[-0.95, 0.42, 0.38], [-0.74, 0.43, 0.52], [-0.58, 0.41, 0.74], [-0.62, 0.2, 0.79]],
        0.048,
        14,
        ochreThrow,
        10,
        false,
      );
      group.add(mats.createContactShadow(2.68, 1.58, 0.5));
      break;
    }

    case 'armchair_leather': {
      const cognac = mats.leatherCognacMat;
      // Splayed dark steel legs with brass ferrules
      for (const [lx, lz, tx, tz] of [
        [-0.33, -0.3, -0.1, -0.1],
        [0.33, -0.3, -0.1, 0.1],
        [-0.33, 0.3, 0.1, -0.1],
        [0.33, 0.3, 0.1, 0.1],
      ]) {
        addTurnedLeg(group, 0.22, 0.025, 0.016, mats.darkSteelMat, lx, lz, tx, tz);
        addCyl(group, 0.019, 0.017, 0.055, 8, mats.brassMat, lx * 1.03, 0.03, lz * 1.03, false);
      }
      addBeveledBox(group, 0.86, 0.15, 0.78, 0.1, 0.04, mats.walnutMat, 0, 0.27, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.7, 0.18, 0.66, 0.12, 0.045, cognac, 0, 0.42, 0.04, -0.05, 0, 0, castShadow);
      addBeveledBox(group, 0.76, 0.48, 0.2, 0.14, 0.05, cognac, 0, 0.66, -0.26, -0.18, 0, 0, castShadow);
      // Curved stitched leather & walnut armrests
      addTube(group, [[-0.39, 0.32, -0.3], [-0.41, 0.56, -0.18], [-0.41, 0.54, 0.24], [-0.39, 0.3, 0.3]], 0.052, 16, cognac, 10, castShadow);
      addTube(group, [[0.39, 0.32, -0.3], [0.41, 0.56, -0.18], [0.41, 0.54, 0.24], [0.39, 0.3, 0.3]], 0.052, 16, cognac, 10, castShadow);
      group.add(mats.createContactShadow(1.0, 0.96, 0.44));
      break;
    }

    case 'lounge_chair': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 10, 28), mats.brassMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.025;
      group.add(ring);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addTube(
          group,
          [[Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3], [Math.cos(a) * 0.16, 0.18, Math.sin(a) * 0.16], [0, 0.26, 0]],
          0.016,
          8,
          mats.brassMat,
          8,
          false,
        );
      }
      addLathe(
        group,
        [[0.02, 0.24], [0.36, 0.24], [0.41, 0.3], [0.39, 0.4], [0.02, 0.41]],
        24,
        mats.velvetBlueMat,
        0,
        0,
        0.02,
        castShadow,
      );
      const shellGeo = new THREE.CylinderGeometry(0.41, 0.39, 0.46, 24, 1, true, Math.PI * 0.62, Math.PI * 1.15);
      const shellMat = mats.velvetBlueMat.clone();
      shellMat.side = THREE.DoubleSide;
      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.position.set(0, 0.56, -0.02);
      shell.castShadow = castShadow;
      group.add(shell);
      const crestPts: Array<[number, number, number]> = [];
      for (let i = 0; i <= 14; i++) {
        const ang = Math.PI * 0.62 + (i / 14) * Math.PI * 1.15;
        crestPts.push([Math.sin(ang) * 0.4, 0.77, Math.cos(ang) * 0.4 - 0.02]);
      }
      addTube(group, crestPts, 0.055, 20, mats.velvetBlueMat, 10, castShadow);
      group.add(mats.createContactShadow(0.92, 0.92, 0.4));
      break;
    }

    case 'pouf_knit': {
      addLathe(
        group,
        [
          [0.02, 0.0],
          [0.24, 0.0],
          [0.32, 0.12],
          [0.33, 0.24],
          [0.29, 0.37],
          [0.18, 0.43],
          [0.02, 0.44],
        ],
        24,
        mats.boucleCreamMat,
        0,
        0,
        0,
        castShadow,
      );
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.015, 8, 28), mats.leatherCognacMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.22;
      group.add(band);
      group.add(mats.createContactShadow(0.7, 0.7, 0.38));
      break;
    }

    case 'gaming_chair': {
      const trimCyan = new THREE.MeshPhysicalMaterial({ color: '#0EA5E9', roughness: 0.42, sheen: 0.35 });
      addCyl(group, 0.04, 0.045, 0.36, 12, mats.chromeMat, 0, 0.22, 0, false);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        addTube(
          group,
          [[0, 0.12, 0], [Math.cos(a) * 0.22, 0.09, Math.sin(a) * 0.22], [Math.cos(a) * 0.32, 0.05, Math.sin(a) * 0.32]],
          0.02,
          8,
          mats.brushedSteelMat,
          8,
          false,
        );
        const w = addCyl(group, 0.03, 0.03, 0.025, 10, mats.rubberMat, Math.cos(a) * 0.32, 0.03, Math.sin(a) * 0.32, false);
        w.rotation.x = Math.PI / 2;
      }
      addBeveledBox(group, 0.54, 0.11, 0.52, 0.1, 0.035, mats.leatherBlackMat, 0, 0.44, 0.02, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.52, 0.72, 0.11, 0.14, 0.035, mats.leatherBlackMat, 0, 0.84, -0.22, -0.14, 0, 0, castShadow);
      addBeveledBox(group, 0.32, 0.12, 0.09, 0.06, 0.025, trimCyan, 0, 0.62, -0.14, -0.14, 0, 0, false);
      addBeveledBox(group, 0.24, 0.12, 0.08, 0.06, 0.025, trimCyan, 0, 1.14, -0.22, -0.14, 0, 0, false);
      for (const sx of [-0.29, 0.29]) {
        addTube(group, [[sx * 0.82, 0.42, 0.0], [sx, 0.64, -0.02], [sx, 0.64, 0.18]], 0.024, 10, mats.darkSteelMat, 8, false);
      }
      group.add(mats.createContactShadow(0.76, 0.76, 0.4));
      break;
    }

    /* =========================== MESAS & CREDENZAS =========================== */
    case 'coffee_table': {
      // Sculpted oval walnut table with lower magazine shelf, coffee book & amphora vase
      const oval = new THREE.Shape();
      oval.absellipse(0, 0, 0.68, 0.38, 0, Math.PI * 2, false, 0);
      const topGeo = new THREE.ExtrudeGeometry(oval, {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.02,
        bevelSegments: 3,
        curveSegments: 24,
      });
      topGeo.rotateX(Math.PI / 2);
      const top = new THREE.Mesh(topGeo, mats.walnutMat);
      top.position.y = 0.43;
      top.castShadow = castShadow;
      top.receiveShadow = true;
      group.add(top);

      // Lower oval walnut magazine shelf
      const shelfGeo = new THREE.ExtrudeGeometry(oval, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 2, curveSegments: 20 });
      shelfGeo.rotateX(Math.PI / 2);
      const shelf = new THREE.Mesh(shelfGeo, mats.walnutMat);
      shelf.scale.set(0.8, 1, 0.76);
      shelf.position.y = 0.16;
      shelf.receiveShadow = true;
      group.add(shelf);

      // Fluted tapered legs
      for (const [lx, lz] of [[-0.44, -0.22], [0.44, -0.22], [-0.44, 0.22], [0.44, 0.22]]) {
        addTurnedLeg(group, 0.4, 0.032, 0.018, mats.walnutMat, lx, lz);
      }
      // Hardcover art book & sculpted ceramic vase
      addBeveledBox(group, 0.26, 0.032, 0.2, 0.01, 0.006, new THREE.MeshStandardMaterial({ color: '#2F463B', roughness: 0.7 }), -0.24, 0.46, 0.04, 0, 0.18, 0, false);
      addLathe(
        group,
        [[0.045, 0], [0.068, 0.05], [0.058, 0.12], [0.028, 0.18], [0.038, 0.21]],
        16,
        mats.creamCeramicMat,
        0.26,
        0.445,
        -0.06,
        false,
      );
      group.add(mats.createContactShadow(1.48, 0.88, 0.44));
      break;
    }

    case 'round_marble_table': {
      // Sculpted travertine pedestal base + gleaming round marble tabletop
      addLathe(
        group,
        [[0.26, 0], [0.24, 0.04], [0.11, 0.14], [0.1, 0.34], [0.18, 0.41], [0.02, 0.42]],
        24,
        mats.brassMat,
        0,
        0,
        0,
        castShadow,
      );
      const disc = addLathe(
        group,
        [[0.02, 0], [0.49, 0], [0.5, 0.02], [0.49, 0.045], [0.02, 0.045]],
        32,
        mats.marbleTopMat,
        0,
        0.41,
        0,
        castShadow,
      );
      disc.receiveShadow = true;
      // Decorative brass candle & small glass
      addCyl(group, 0.038, 0.04, 0.08, 12, mats.creamCeramicMat, -0.14, 0.495, 0.06, false);
      addCyl(group, 0.012, 0.012, 0.025, 8, new THREE.MeshBasicMaterial({ color: '#FDE68A' }), -0.14, 0.545, 0.06, false);
      group.add(mats.createContactShadow(1.08, 1.08, 0.42));
      break;
    }

    case 'tv_credenza': {
      // Tapered mid-century steel legs with brass tips
      for (const [lx, lz] of [[-0.95, -0.18], [0.95, -0.18], [-0.95, 0.18], [0.95, 0.18]]) {
        addTurnedLeg(group, 0.18, 0.03, 0.018, mats.darkSteelMat, lx, lz);
      }
      // Rounded walnut credenza body with sculpted slatted oak front
      addBeveledBox(group, 2.16, 0.44, 0.48, 0.08, 0.025, mats.walnutMat, 0, 0.39, 0, 0, 0, 0, castShadow);
      for (let i = -9; i <= 9; i++) {
        addBeveledBox(group, 0.056, 0.36, 0.032, 0.01, 0.005, mats.oakMat, i * 0.102, 0.39, 0.236, 0, 0, 0, false);
      }
      // Calacatta marble countertop
      addBeveledBox(group, 2.18, 0.04, 0.5, 0.08, 0.012, mats.marbleTopMat, 0, 0.62, 0, 0, 0, 0, false);
      // Curved soundbar + brushed steel mesh
      addBeveledBox(group, 1.05, 0.07, 0.1, 0.03, 0.015, mats.darkSteelMat, 0, 0.675, 0.14, 0, 0, 0, false);
      // Sleek 65" OLED TV on brushed steel pedestal
      addBeveledBox(group, 0.55, 0.02, 0.22, 0.02, 0.006, mats.darkSteelMat, 0, 0.65, -0.06, 0, 0, 0, false);
      addCyl(group, 0.025, 0.03, 0.22, 10, mats.brushedSteelMat, 0, 0.76, -0.06, false);
      addBeveledBox(group, 1.62, 0.94, 0.048, 0.035, 0.012, mats.darkSteelMat, 0, 1.15, -0.05, 0, 0, 0, castShadow);
      addDisplayPlane(group, 1.54, 0.86, mats.tvScreenTex, 0, 1.15, -0.02);
      // Small glazed ceramic amphora beside TV
      addLathe(group, [[0.035, 0], [0.065, 0.08], [0.025, 0.22], [0.032, 0.26]], 14, mats.creamCeramicMat, -0.88, 0.64, 0.02, false);
      group.add(mats.createContactShadow(2.26, 0.62, 0.45));
      break;
    }

    case 'gaming_desk': {
      for (const sx of [-0.82, 0.82]) {
        addTube(
          group,
          [[sx, 0, 0.3], [sx, 0.72, 0.3], [sx, 0.72, -0.3], [sx, 0, -0.3]],
          0.024,
          12,
          mats.darkSteelMat,
          8,
          castShadow,
        );
      }
      addBeveledBox(group, 1.78, 0.055, 0.76, 0.06, 0.015, mats.walnutMat, 0, 0.74, 0, 0, 0, 0, castShadow);
      for (const [mx, ry] of [[-0.42, 0.16], [0.16, -0.1]]) {
        addCyl(group, 0.018, 0.02, 0.28, 8, mats.darkSteelMat, mx, 0.9, -0.22, false);
        addBeveledBox(group, 0.56, 0.35, 0.03, 0.02, 0.008, mats.darkSteelMat, mx, 1.07, -0.18, 0, ry, 0, castShadow);
        addDisplayPlane(group, 0.52, 0.31, mats.monitorTex, mx + Math.sin(ry) * 0.018, 1.07, -0.18 + Math.cos(ry) * 0.018, 0, ry);
      }
      addBeveledBox(group, 0.76, 0.008, 0.32, 0.02, 0.002, mats.leatherBlackMat, -0.16, 0.772, 0.14, 0, 0, 0, false);
      addBeveledBox(group, 0.38, 0.028, 0.14, 0.012, 0.005, new THREE.MeshStandardMaterial({ color: '#334155', emissive: '#0EA5E9', emissiveIntensity: 0.25, roughness: 0.4 }), -0.24, 0.785, 0.12, 0, 0, 0, false);
      addBeveledBox(group, 0.065, 0.032, 0.11, 0.028, 0.012, mats.darkSteelMat, 0.08, 0.785, 0.12, 0, 0, 0, false);
      addBeveledBox(group, 0.24, 0.48, 0.46, 0.02, 0.008, mats.darkSteelMat, 0.68, 1.0, -0.04, 0, 0, 0, castShadow);
      for (const fy of [0.89, 1.05]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.009, 8, 18), new THREE.MeshBasicMaterial({ color: '#38BDF8' }));
        ring.position.set(0.68, fy, 0.195);
        group.add(ring);
      }
      group.add(mats.createContactShadow(1.86, 0.86, 0.45));
      break;
    }

    case 'bar_table': {
      addBeveledBox(group, 1.94, 0.96, 0.62, 0.24, 0.03, mats.walnutMat, 0, 0.48, 0, 0, 0, 0, castShadow);
      for (let i = -7; i <= 7; i++) {
        addCyl(group, 0.036, 0.036, 0.9, 10, mats.oakMat, i * 0.105, 0.48, 0.305, false);
      }
      addBeveledBox(group, 2.06, 0.068, 0.76, 0.26, 0.018, mats.darkMarbleMat, 0, 0.995, 0.02, 0, 0, 0, castShadow);
      addTube(group, [[-0.86, 0.2, 0.32], [-0.72, 0.2, 0.4], [0.72, 0.2, 0.4], [0.86, 0.2, 0.32]], 0.018, 18, mats.brassMat, 10, false);
      ['#2D6A4F', '#B45309', '#1E3A5F'].forEach((col, idx) => {
        const bm = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.12, metalness: 0.04, clearcoat: 1 });
        addLathe(
          group,
          [[0.042, 0], [0.046, 0.16], [0.018, 0.24], [0.018, 0.34], [0.024, 0.35]],
          14,
          bm,
          -0.46 + idx * 0.24,
          1.03,
          -0.1,
          false,
        );
      });
      for (const gx of [0.35, 0.56]) {
        addLathe(group, [[0.032, 0], [0.008, 0.01], [0.008, 0.11], [0.048, 0.15]], 12, mats.glassMat, gx, 1.03, 0.06, false);
      }
      group.add(mats.createContactShadow(2.12, 0.86, 0.46));
      break;
    }

    /* =========================== OCIO & TV =========================== */
    case 'smart_tv_stand': {
      for (const [lx, lz, rx, rz] of [
        [-0.58, -0.15, 0.11, -0.09],
        [0.58, -0.15, 0.11, 0.09],
        [0, -0.26, 0.2, 0],
      ]) {
        const leg = addCyl(group, 0.02, 0.026, 1.16, 10, mats.walnutMat, lx, 0.56, lz, castShadow);
        leg.rotation.set(rx, 0, rz);
      }
      addBeveledBox(group, 1.18, 0.05, 0.05, 0.012, 0.008, mats.darkSteelMat, 0, 1.04, -0.07, 0, 0, 0, false);
      addBeveledBox(group, 1.98, 1.12, 0.052, 0.04, 0.014, mats.darkSteelMat, 0, 1.16, 0, 0, 0, 0, castShadow);
      addDisplayPlane(group, 1.9, 1.04, mats.tvScreenTex, 0, 1.16, 0.03);
      addBeveledBox(group, 0.08, 0.1, 0.05, 0.01, 0.005, mats.darkSteelMat, 0, 0.58, 0.0, 0, 0, 0, false);
      addBeveledBox(group, 1.32, 0.075, 0.1, 0.035, 0.015, mats.darkSteelMat, 0, 0.53, 0.05, 0, 0, 0, false);
      addBeveledBox(group, 0.3, 0.36, 0.3, 0.08, 0.02, mats.darkSteelMat, 0.82, 0.18, 0.04, 0, 0, 0, castShadow);
      addCyl(group, 0.09, 0.09, 0.02, 16, mats.brushedSteelMat, 0.82, 0.18, 0.19, false).rotation.x = Math.PI / 2;
      group.add(mats.createContactShadow(2.15, 0.65, 0.45));
      break;
    }

    case 'fireplace_modern': {
      // Sculpted textured limestone surround + veined marble hearth & mantle + cast-iron firebox + charred oak logs & glowing embers
      const stone = mats.limestoneMat;
      const bark = new THREE.MeshStandardMaterial({ color: '#3A2316', normalMap: mats.walnutMat.normalMap, roughness: 0.94 });
      // Hearth base plinth + flanking columns + frieze lintel
      addBeveledBox(group, 1.68, 0.16, 0.58, 0.06, 0.022, stone, 0, 0.08, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.34, 0.94, 0.5, 0.05, 0.018, stone, -0.62, 0.61, -0.02, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.34, 0.94, 0.5, 0.05, 0.018, stone, 0.62, 0.61, -0.02, 0, 0, 0, castShadow);
      addBeveledBox(group, 1.56, 0.24, 0.5, 0.05, 0.018, stone, 0, 1.0, -0.02, 0, 0, 0, castShadow);
      // Chamfered Calacatta marble mantle shelf
      addBeveledBox(group, 1.74, 0.075, 0.6, 0.06, 0.015, mats.marbleTopMat, 0, 1.15, 0, 0, 0, 0, castShadow);
      // Cast-iron firebox lining & beveled brass fire-screen trim
      addBox(group, 0.98, 0.72, 0.36, mats.slateMat, 0, 0.52, -0.08, false);
      addBox(group, 0.96, 0.03, 0.04, mats.brassMat, 0, 0.17, 0.12, false);
      // Iron fire grate bars
      for (let g = -3; g <= 3; g++) {
        addCyl(group, 0.012, 0.012, 0.24, 6, mats.darkSteelMat, g * 0.11, 0.21, 0.0, false).rotation.x = Math.PI / 2;
      }
      // Glowing amber/crimson coal bed + stacked organic oak logs + layered flames
      const emberMat = new THREE.MeshStandardMaterial({
        color: '#9A3412',
        emissive: '#EA580C',
        emissiveIntensity: 1.4,
        roughness: 0.75,
      });
      for (let c = 0; c < 7; c++) {
        const ex = -0.3 + (c / 6) * 0.6;
        const coal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), emberMat);
        coal.position.set(ex, 0.22 + (c % 2) * 0.02, -0.02 + ((c % 3) - 1) * 0.04);
        coal.scale.set(1.3, 0.6, 1.1);
        group.add(coal);
      }
      const log1 = addCyl(group, 0.048, 0.056, 0.56, 10, bark, -0.08, 0.3, 0, false);
      log1.rotation.z = Math.PI / 2 - 0.14;
      const log2 = addCyl(group, 0.042, 0.05, 0.5, 10, bark, 0.1, 0.34, -0.02, false);
      log2.rotation.z = Math.PI / 2 + 0.22;
      const log3 = addCyl(group, 0.036, 0.044, 0.38, 10, bark, 0.02, 0.38, 0.04, false);
      log3.rotation.y = 0.6;
      log3.rotation.z = Math.PI / 2 - 0.28;
      for (const [fx, fy, fh, col] of [
        [-0.14, 0.43, 0.26, '#F97316'],
        [0, 0.49, 0.34, '#FDE047'],
        [0.14, 0.42, 0.25, '#EA580C'],
        [-0.06, 0.45, 0.22, '#FBBF24'],
      ] as Array<[number, number, number, string]>) {
        addLathe(group, [[0.055, 0], [0.068, fh * 0.3], [0.022, fh * 0.82], [0.002, fh]], 10, new THREE.MeshBasicMaterial({ color: col }), fx, fy - fh / 2, 0.01, false);
      }
      group.add(mats.createContactShadow(1.76, 0.68, 0.48));
      break;
    }

    case 'vinyl_console': {
      // Mid-century walnut Hi-Fi credenza with turntable platter, brass tonearm, LP records & speakers
      for (const [lx, lz] of [[-0.58, -0.16], [0.58, -0.16], [-0.58, 0.16], [0.58, 0.16]]) {
        addTurnedLeg(group, 0.34, 0.026, 0.016, mats.walnutMat, lx, lz);
      }
      addBeveledBox(group, 1.32, 0.38, 0.46, 0.06, 0.02, mats.walnutMat, 0, 0.52, 0, 0, 0, 0, castShadow);
      // Vinyl record spines standing in lower cubby
      const sleeveCols = ['#B91C1C', '#1D4ED8', '#D97706', '#047857', '#6D28D9', '#E5E7EB'];
      for (let i = 0; i < 6; i++) {
        addBox(group, 0.025, 0.3, 0.32, new THREE.MeshStandardMaterial({ color: sleeveCols[i], roughness: 0.65 }), -0.45 + i * 0.045, 0.52, 0.04, false);
      }
      // Turntable plinth & grooved LP platter
      addBeveledBox(group, 0.52, 0.055, 0.4, 0.03, 0.01, mats.darkSteelMat, -0.14, 0.74, 0, 0, 0, 0, false);
      const platter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.018, 28),
        new THREE.MeshStandardMaterial({ map: mats.vinylTex, roughness: 0.25, metalness: 0.12 }),
      );
      platter.position.set(-0.18, 0.78, 0);
      group.add(platter);
      // Brass tonearm curve
      addTube(group, [[0.06, 0.8, -0.13], [0.02, 0.81, -0.02], [-0.08, 0.8, 0.04]], 0.008, 10, mats.brassMat, 8, false);
      // Pair of bookshelf speakers with copper cones
      for (const sx of [-0.52, 0.48]) {
        addBeveledBox(group, 0.2, 0.28, 0.22, 0.03, 0.01, mats.darkSteelMat, sx, 0.85, -0.02, 0, 0, 0, castShadow);
        const cone = addCyl(group, 0.058, 0.042, 0.02, 16, mats.brassMat, sx, 0.82, 0.09, false);
        cone.rotation.x = Math.PI / 2;
      }
      group.add(mats.createContactShadow(1.42, 0.56, 0.42));
      break;
    }

    case 'arcade_cabinet': {
      // Classic curved-profile retro upright arcade cabinet with CRT glow & joysticks
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#1E1B3A', roughness: 0.48, metalness: 0.12 });
      const tMold = new THREE.MeshBasicMaterial({ color: '#EC4899' });
      const sideShape = new THREE.Shape();
      sideShape.moveTo(-0.36, 0);
      sideShape.lineTo(0.28, 0);
      sideShape.lineTo(0.28, 0.86);
      sideShape.lineTo(0.4, 0.94);
      sideShape.lineTo(0.4, 1.02);
      sideShape.lineTo(0.2, 1.06);
      sideShape.lineTo(0.14, 1.56);
      sideShape.lineTo(0.32, 1.72);
      sideShape.lineTo(0.28, 1.82);
      sideShape.lineTo(-0.36, 1.82);
      sideShape.closePath();
      const geo = new THREE.ExtrudeGeometry(sideShape, {
        depth: 0.68,
        bevelEnabled: true,
        bevelSize: 0.015,
        bevelThickness: 0.015,
        bevelSegments: 2,
      });
      geo.rotateY(-Math.PI / 2);
      geo.translate(0.34, 0, 0);
      const cab = new THREE.Mesh(geo, bodyMat);
      cab.castShadow = castShadow;
      cab.receiveShadow = true;
      group.add(cab);
      // Pink neon edge trim strips along front corners
      for (const sx of [-0.345, 0.345]) {
        addTube(group, [[sx, 0.04, 0.29], [sx, 0.92, 0.41], [sx, 1.08, 0.21], [sx, 1.74, 0.33]], 0.014, 16, tMold, 8, false);
      }
      // Glowing marquee & recessed angled CRT screen
      addDisplayPlane(group, 0.62, 0.16, mats.arcadeTex, 0, 1.72, 0.28, 0.16, 0);
      addDisplayPlane(group, 0.56, 0.44, mats.arcadeTex, 0, 1.32, 0.18, -0.14, 0);
      // Joysticks & glowing arcade buttons
      for (const jx of [-0.18, 0.08]) {
        addCyl(group, 0.009, 0.009, 0.08, 8, mats.chromeMat, jx, 1.04, 0.32, false);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 12), tMold);
        ball.position.set(jx, 1.09, 0.32);
        group.add(ball);
      }
      ['#38BDF8', '#FACC15', '#4ADE80'].forEach((col, i) => {
        addCyl(group, 0.018, 0.018, 0.02, 10, new THREE.MeshBasicMaterial({ color: col }), 0.18 + (i % 2) * 0.06, 1.01, 0.29 + Math.floor(i / 2) * 0.05, false);
      });
      group.add(mats.createContactShadow(0.84, 0.9, 0.48));
      break;
    }

    case 'pool_table': {
      // Classic sculpted walnut pool table with emerald felt, brass pockets, balls & cue stick
      const feltMat = new THREE.MeshStandardMaterial({ map: mats.poolFeltTex, roughness: 0.92, metalness: 0.0 });
      // 4 turned stout mahogany legs
      for (const [lx, lz] of [[-0.95, -0.5], [0.95, -0.5], [-0.95, 0.5], [0.95, 0.5]]) {
        addLathe(
          group,
          [[0.075, 0], [0.06, 0.08], [0.095, 0.34], [0.072, 0.54], [0.11, 0.66]],
          16,
          mats.walnutMat,
          lx,
          0,
          lz,
          castShadow,
        );
      }
      // Sculpted walnut apron & rounded rails
      addBeveledBox(group, 2.48, 0.22, 1.38, 0.1, 0.03, mats.walnutMat, 0, 0.72, 0, 0, 0, 0, castShadow);
      // Emerald baize playing bed
      const bed = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 1.12), feltMat);
      bed.rotation.x = -Math.PI / 2;
      bed.position.y = 0.842;
      bed.receiveShadow = true;
      group.add(bed);
      // 6 brass pocket rings
      for (const [px, pz] of [[-1.12, -0.57], [0, -0.59], [1.12, -0.57], [-1.12, 0.57], [0, 0.59], [1.12, 0.57]]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 8, 16), mats.brassMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(px, 0.845, pz);
        group.add(ring);
        addCyl(group, 0.056, 0.056, 0.015, 12, mats.rubberMat, px, 0.838, pz, false);
      }
      // Cue ball + racked billiard balls triangle
      const bGeo = new THREE.SphereGeometry(0.028, 12, 12);
      const cueBall = new THREE.Mesh(bGeo, new THREE.MeshPhysicalMaterial({ color: '#F8FAFC', clearcoat: 1, roughness: 0.1 }));
      cueBall.position.set(-0.62, 0.87, 0);
      group.add(cueBall);
      const ballCols = ['#FACC15', '#2563EB', '#DC2626', '#7C3AED', '#EA580C', '#16A34A', '#991B1B', '#111827', '#FACC15', '#2563EB'];
      let bi = 0;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col <= row; col++) {
          const b = new THREE.Mesh(bGeo, new THREE.MeshPhysicalMaterial({ color: ballCols[bi % ballCols.length], clearcoat: 1, roughness: 0.1 }));
          b.position.set(0.45 + row * 0.052, 0.87, (col - row / 2) * 0.058);
          group.add(b);
          bi++;
        }
      }
      // Wooden cue stick resting diagonally across rail
      const cue = addCyl(group, 0.008, 0.015, 1.48, 8, mats.creamCeramicMat, -0.36, 0.875, -0.44, false);
      cue.rotation.set(0.02, 0.25, Math.PI / 2);
      group.add(mats.createContactShadow(2.6, 1.5, 0.5));
      break;
    }

    /* =========================== ILUMINACIÓN =========================== */
    case 'floor_lamp': {
      const shadeMat = new THREE.MeshStandardMaterial({
        color: '#FFF4DC',
        emissive: '#FFCB7D',
        emissiveIntensity: 0.82,
        roughness: 0.55,
        side: THREE.DoubleSide,
      });
      // Weighted travertine marble base
      addLathe(group, [[0.22, 0], [0.22, 0.05], [0.18, 0.07], [0.02, 0.07]], 24, mats.marbleTopMat, 0, 0, 0, castShadow);
      // Graceful arched brass tube stem
      addTube(
        group,
        [[0, 0.07, 0], [0, 1.15, 0], [0.04, 1.62, 0], [0.22, 1.88, 0], [0.46, 1.86, 0], [0.54, 1.72, 0]],
        0.016,
        24,
        mats.brassMat,
        10,
        castShadow,
      );
      // Sculpted dome bell shade + warm bulb
      addLathe(
        group,
        [[0.04, 0.16], [0.12, 0.13], [0.19, 0.04], [0.21, 0]],
        22,
        mats.brassMat,
        0.54,
        1.56,
        0,
        false,
      );
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), shadeMat);
      bulb.position.set(0.54, 1.57, 0);
      group.add(bulb);
      group.add(mats.createContactShadow(0.62, 0.62, 0.36));
      break;
    }

    case 'mushroom_lamp': {
      const amberGlass = new THREE.MeshPhysicalMaterial({
        color: '#FDE68A',
        emissive: '#F59E0B',
        emissiveIntensity: 0.65,
        roughness: 0.18,
        clearcoat: 1,
        transmission: 0.2,
      });
      // Sculpted ceramic flared stem + dome opal glass mushroom cap
      addLathe(
        group,
        [[0.14, 0], [0.12, 0.06], [0.065, 0.22], [0.07, 0.42], [0.11, 0.48]],
        24,
        mats.creamCeramicMat,
        0,
        0,
        0,
        castShadow,
      );
      addLathe(
        group,
        [[0.02, 0.72], [0.14, 0.7], [0.22, 0.62], [0.24, 0.52], [0.16, 0.48], [0.02, 0.48]],
        28,
        amberGlass,
        0,
        0,
        0,
        false,
      );
      group.add(mats.createContactShadow(0.48, 0.48, 0.34));
      break;
    }

    case 'neon_sign': {
      // Sculpted art light: glowing halo ring & warm amber bar on stone plinth
      addBeveledBox(group, 0.54, 0.14, 0.34, 0.1, 0.02, mats.darkSteelMat, 0, 0.07, 0, 0, 0, 0, castShadow);
      addCyl(group, 0.018, 0.018, 0.66, 10, mats.brassMat, 0, 0.44, 0, false);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.024, 14, 36),
        new THREE.MeshBasicMaterial({ color: '#38BDF8' }),
      );
      halo.position.set(0, 1.06, 0);
      group.add(halo);
      const innerRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.016, 10, 28),
        new THREE.MeshBasicMaterial({ color: '#FBBF24' }),
      );
      innerRing.position.set(0, 1.06, 0.02);
      group.add(innerRing);
      group.add(mats.createContactShadow(0.66, 0.44, 0.36));
      break;
    }

    /* =========================== ALMACENAJE & ARTE =========================== */
    case 'bookshelf': {
      addArchPanel(group, 1.62, 2.14, 0.06, mats.walnutMat, 0, 0.02, -0.17, castShadow);
      addBeveledBox(group, 0.055, 1.32, 0.36, 0.015, 0.008, mats.oakMat, -0.78, 0.68, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.055, 1.32, 0.36, 0.015, 0.008, mats.oakMat, 0.78, 0.68, 0, 0, 0, 0, castShadow);
      const shelves: Array<{ y: number; w: number; d: number }> = [
        { y: 0.16, w: 1.54, d: 0.34 },
        { y: 0.62, w: 1.54, d: 0.34 },
        { y: 1.08, w: 1.54, d: 0.34 },
        { y: 1.54, w: 1.32, d: 0.3 },
      ];
      shelves.forEach(({ y, w, d }) =>
        addBeveledBox(group, w, 0.04, d, 0.015, 0.006, mats.oakMat, 0, y, -0.01, 0, 0, 0, castShadow),
      );
      const bookCols = ['#6B3328', '#253D52', '#475A3A', '#8A673B', '#484B52', '#7A3E48'];
      shelves.forEach(({ y }, li) => {
        const count = li === 3 ? 4 : 5;
        const baseX = li === 3 ? 0.12 : -0.54 + (li % 2) * 0.4;
        for (let b = 0; b < count; b++) {
          const bh = 0.23 + ((b * 3 + li) % 3) * 0.03;
          const bx = baseX + b * 0.075;
          const tilt = b === count - 1 && li < 3 ? -0.14 : 0;
          addBeveledBox(
            group,
            0.048,
            bh,
            0.2,
            0.006,
            0.003,
            new THREE.MeshStandardMaterial({ color: bookCols[(b + li) % bookCols.length], roughness: 0.78 }),
            bx,
            y + 0.02 + bh / 2,
            0.01,
            0,
            0,
            tilt,
            false,
          );
        }
      });
      addLathe(group, [[0.048, 0], [0.09, 0.12], [0.038, 0.24], [0.048, 0.28]], 16, mats.creamCeramicMat, 0.48, 1.1, 0.0, false);
      addLathe(group, [[0.055, 0], [0.072, 0.08], [0.048, 0.16]], 14, mats.terracottaMat, -0.34, 1.56, 0.0, false);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), i % 2 === 0 ? mats.leafMat : mats.leafDarkMat);
        leaf.scale.set(1.2, 0.55, 0.9);
        leaf.position.set(-0.34 + Math.cos(a) * 0.055, 1.74 + (i % 2) * 0.025, 0.0 + Math.sin(a) * 0.045);
        leaf.rotation.set(0.25, a, 0.15);
        group.add(leaf);
      }
      addTube(
        group,
        [[-0.36, 1.72, 0.06], [-0.46, 1.62, 0.14], [-0.52, 1.44, 0.15]],
        0.011,
        10,
        mats.leafMat,
        6,
        false,
      );
      group.add(mats.createContactShadow(1.75, 0.52, 0.42));
      break;
    }

    case 'trophy_case': {
      addBeveledBox(group, 1.18, 0.64, 0.52, 0.08, 0.02, mats.walnutMat, 0, 0.32, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 1.18, 0.09, 0.52, 0.08, 0.02, mats.darkSteelMat, 0, 1.98, 0, 0, 0, 0, castShadow);
      for (const [lx, lz] of [[-0.55, -0.23], [0.55, -0.23], [-0.55, 0.23], [0.55, 0.23]]) {
        addCyl(group, 0.018, 0.018, 1.32, 8, mats.brassMat, lx, 1.3, lz, false);
      }
      addBox(group, 1.08, 1.28, 0.02, mats.glassMat, 0, 1.3, 0.23, false);
      addBox(group, 0.02, 1.28, 0.44, mats.glassMat, -0.55, 1.3, 0, false);
      addBox(group, 0.02, 1.28, 0.44, mats.glassMat, 0.55, 1.3, 0, false);
      addBox(group, 1.08, 0.03, 0.44, mats.glassMat, 0, 1.3, 0, false);
      // Sculpted golden chalice trophy via LatheGeometry
      addLathe(group, [[0.08, 0], [0.06, 0.05], [0.025, 0.14], [0.11, 0.28], [0.12, 0.34]], 18, mats.goldMat, 0, 1.32, 0, false);
      addLathe(group, [[0.06, 0], [0.09, 0.12], [0.04, 0.22]], 16, mats.brassMat, -0.28, 0.65, 0, false);
      addLathe(group, [[0.065, 0], [0.02, 0.12], [0.09, 0.24]], 16, mats.goldMat, 0.28, 0.65, 0, false);
      addCyl(group, 0.15, 0.15, 0.02, 16, new THREE.MeshBasicMaterial({ color: '#FEF3C7' }), 0, 1.92, 0, false);
      group.add(mats.createContactShadow(1.26, 0.62, 0.44));
      break;
    }

    case 'gallery_easel': {
      // Sculpted wooden artist tripod easel + framed Andalusian painting
      const l1 = addCyl(group, 0.02, 0.025, 1.72, 8, mats.walnutMat, -0.24, 0.84, 0.04, castShadow);
      l1.rotation.set(-0.12, 0, -0.14);
      const l2 = addCyl(group, 0.02, 0.025, 1.72, 8, mats.walnutMat, 0.24, 0.84, 0.04, castShadow);
      l2.rotation.set(-0.12, 0, 0.14);
      const l3 = addCyl(group, 0.018, 0.024, 1.56, 8, mats.walnutMat, 0, 0.72, -0.28, false);
      l3.rotation.x = 0.28;
      // Framed canvas ledge + abstract artwork
      addBeveledBox(group, 0.76, 0.04, 0.09, 0.01, 0.008, mats.walnutMat, 0, 0.74, 0.1, -0.12, 0, 0, false);
      addBeveledBox(group, 0.68, 0.84, 0.045, 0.015, 0.01, mats.brassMat, 0, 1.18, 0.04, -0.12, 0, 0, castShadow);
      addDisplayPlane(group, 0.6, 0.76, mats.paintingTex, 0, 1.18, 0.072, -0.12, 0);
      group.add(mats.createContactShadow(0.86, 0.68, 0.36));
      break;
    }

    /* =========================== DECORACIÓN & PLANTAS =========================== */
    case 'ornamental_plant': {
      // Ribbed Mediterranean ceramic amphora planter + organic curved olive trunk + layered foliage
      addLathe(
        group,
        [[0.14, 0], [0.22, 0.12], [0.25, 0.32], [0.22, 0.48], [0.18, 0.54], [0.2, 0.56]],
        22,
        mats.creamCeramicMat,
        0,
        0,
        0,
        castShadow,
      );
      addCyl(group, 0.175, 0.175, 0.025, 16, mats.soilDryMat, 0, 0.515, 0, false);
      // Twisted organic olive branches via TubeGeometry
      const trunk = new THREE.MeshStandardMaterial({ color: '#5A4130', roughness: 0.92 });
      addTube(group, [[0, 0.52, 0], [-0.04, 0.86, 0.02], [0.05, 1.18, -0.02], [0.02, 1.38, 0.04]], 0.026, 14, trunk, 8, castShadow);
      addTube(group, [[-0.02, 0.84, 0.01], [-0.18, 1.06, 0.1], [-0.24, 1.18, 0.12]], 0.016, 10, trunk, 8, false);
      addTube(group, [[0.03, 0.98, 0], [0.22, 1.16, -0.08], [0.26, 1.24, -0.06]], 0.015, 10, trunk, 8, false);
      const oliveLeaf = new THREE.MeshStandardMaterial({ color: '#5E7A52', roughness: 0.68, side: THREE.DoubleSide });
      const oliveDark = new THREE.MeshStandardMaterial({ color: '#3F5B3A', roughness: 0.72, side: THREE.DoubleSide });
      const pts: Array<[number, number, number, number]> = [
        [0, 1.36, 0.02, 0.22],
        [-0.2, 1.16, 0.12, 0.18],
        [0.24, 1.22, -0.06, 0.19],
        [-0.08, 1.46, -0.08, 0.16],
        [0.14, 1.38, 0.12, 0.15],
        [-0.16, 1.04, -0.1, 0.15],
      ];
      pts.forEach(([px, py, pz, rad], i) => {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), i % 2 === 0 ? oliveLeaf : oliveDark);
        m.position.set(px, py, pz);
        m.scale.set(1.15, 0.68, 0.95);
        m.castShadow = castShadow;
        group.add(m);
      });
      group.add(mats.createContactShadow(0.68, 0.68, 0.36));
      break;
    }

    case 'monstera_pot': {
      // Mid-century oak plant stand + ribbed terracotta pot + broad curved Monstera leaves
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addCyl(group, 0.02, 0.016, 0.34, 8, mats.walnutMat, Math.cos(a) * 0.21, 0.17, Math.sin(a) * 0.21, false);
      }
      addLathe(
        group,
        [[0.16, 0.16], [0.22, 0.28], [0.24, 0.52], [0.26, 0.54], [0.22, 0.54]],
        20,
        mats.terracottaMat,
        0,
        0,
        0,
        castShadow,
      );
      addCyl(group, 0.21, 0.21, 0.02, 16, mats.soilWetMat, 0, 0.52, 0, false);
      // Curved heart-like Monstera blades fanning outward
      const leafMat = new THREE.MeshStandardMaterial({ color: '#1B5E3A', roughness: 0.44, side: THREE.DoubleSide });
      const leafShape = new THREE.Shape();
      leafShape.moveTo(0, 0);
      leafShape.bezierCurveTo(0.18, 0.04, 0.2, 0.26, 0, 0.34);
      leafShape.bezierCurveTo(-0.2, 0.26, -0.18, 0.04, 0, 0);
      const bladeGeo = new THREE.ShapeGeometry(leafShape, 12);
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2;
        const h = 0.88 + (i % 3) * 0.18;
        const r = 0.22 + (i % 2) * 0.12;
        const ex = Math.cos(ang) * r;
        const ez = Math.sin(ang) * r;
        addTube(group, [[0, 0.52, 0], [ex * 0.45, 0.78, ez * 0.45], [ex, h, ez]], 0.01, 8, leafMat, 6, false);
        const blade = new THREE.Mesh(bladeGeo, leafMat);
        blade.position.set(ex, h, ez);
        blade.rotation.set(0.85 + (i % 2) * 0.2, -ang + Math.PI / 2, 0);
        blade.castShadow = castShadow;
        group.add(blade);
      }
      group.add(mats.createContactShadow(0.7, 0.7, 0.36));
      break;
    }

    case 'ceramic_vase_set': {
      // Fluted travertine plinth + pair of sculptural ceramic amphoras + golden pampas plumes
      addLathe(group, [[0.22, 0], [0.22, 0.52], [0.24, 0.54], [0.02, 0.54]], 24, mats.marbleTopMat, 0, 0, 0, castShadow);
      addLathe(
        group,
        [[0.06, 0], [0.1, 0.1], [0.085, 0.22], [0.036, 0.32], [0.045, 0.36]],
        18,
        mats.creamCeramicMat,
        -0.06,
        0.54,
        -0.02,
        false,
      );
      addLathe(
        group,
        [[0.05, 0], [0.085, 0.09], [0.035, 0.18], [0.042, 0.22]],
        18,
        mats.terracottaMat,
        0.09,
        0.54,
        0.06,
        false,
      );
      // Graceful pampas grass stems
      const pampasMat = new THREE.MeshStandardMaterial({ color: '#E8D8BC', roughness: 0.96 });
      for (const sx of [-0.02, 0.03, -0.05]) {
        addTube(group, [[-0.06, 0.84, -0.02], [-0.06 + sx * 1.6, 1.08, -0.02 + sx], [-0.06 + sx * 2.4, 1.24, -0.01]], 0.005, 8, mats.walnutMat, 6, false);
        const plume = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.16, 4, 8), pampasMat);
        plume.position.set(-0.06 + sx * 2.4, 1.26, -0.01);
        plume.rotation.z = sx * -2.2;
        group.add(plume);
      }
      group.add(mats.createContactShadow(0.56, 0.56, 0.34));
      break;
    }

    case 'persian_rug': {
      // Soft beveled rectangular Persian medallion rug with full weave normal/roughness & woven end fringes
      addBeveledBox(group, 3.08, 0.018, 2.08, 0.02, 0.005, mats.rugMat, 0, 0.022, 0, 0, 0, 0, false);
      // Subtle cream end fringes
      for (const sx of [-1.56, 1.56]) {
        for (let f = -9; f <= 9; f++) {
          addBox(group, 0.05, 0.008, 0.032, mats.boucleCreamMat, sx, 0.018, f * 0.1, false);
        }
      }
      break;
    }

    case 'round_jute_rug': {
      const rug = new THREE.Mesh(
        new THREE.CylinderGeometry(1.14, 1.16, 0.02, 40),
        mats.juteRugMat,
      );
      rug.position.y = 0.024;
      rug.receiveShadow = true;
      group.add(rug);
      break;
    }

    /* =========================== TALLER =========================== */
    case 'tool_cabinet': {
      const red = mats.redEnamelMat;
      addBeveledBox(group, 1.32, 1.22, 0.56, 0.05, 0.02, red, 0, 0.68, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 1.36, 0.05, 0.6, 0.04, 0.012, mats.walnutMat, 0, 1.31, 0, 0, 0, 0, castShadow);
      addTube(group, [[0.66, 1.15, -0.18], [0.76, 1.15, -0.18], [0.76, 1.15, 0.18], [0.66, 1.15, 0.18]], 0.016, 12, mats.chromeMat, 8, false);
      for (const [cx, cz] of [[-0.56, -0.22], [0.56, -0.22], [-0.56, 0.22], [0.56, 0.22]]) {
        const wh = addCyl(group, 0.048, 0.048, 0.036, 12, mats.rubberMat, cx, 0.048, cz, false);
        wh.rotation.x = Math.PI / 2;
      }
      for (let d = 0; d < 5; d++) {
        const dy = 0.22 + d * 0.21;
        addBeveledBox(group, 1.18, 0.15, 0.026, 0.02, 0.006, red, 0, dy, 0.285, 0, 0, 0, false);
        addCyl(group, 0.01, 0.01, 0.92, 8, mats.chromeMat, 0, dy + 0.032, 0.305, false).rotation.z = Math.PI / 2;
      }
      group.add(mats.createContactShadow(1.42, 0.68, 0.44));
      break;
    }

    case 'workshop_bench': {
      for (const sx of [-0.84, 0.84]) {
        addTube(group, [[sx, 0, 0.28], [sx, 0.88, 0.28], [sx, 0.88, -0.28], [sx, 0, -0.28]], 0.03, 12, mats.brushedSteelMat, 8, castShadow);
      }
      addBeveledBox(group, 1.74, 0.035, 0.54, 0.02, 0.008, mats.darkSteelMat, 0, 0.22, 0, 0, 0, 0, false);
      addBeveledBox(group, 1.9, 0.068, 0.7, 0.04, 0.014, mats.walnutMat, 0, 0.91, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.18, 0.13, 0.2, 0.02, 0.008, mats.darkSteelMat, 0.68, 1.0, 0.22, 0, 0, 0, false);
      addCyl(group, 0.014, 0.014, 0.24, 8, mats.chromeMat, 0.68, 0.99, 0.33, false).rotation.z = Math.PI / 2;
      group.add(mats.createContactShadow(1.98, 0.78, 0.45));
      break;
    }

    /* =========================== COCINA MODERNA =========================== */
    case 'kitchen_island': {
      addBeveledBox(group, 2.18, 0.86, 0.94, 0.04, 0.015, mats.oakMat, 0, 0.44, 0, 0, 0, 0, castShadow);
      for (let i = -9; i <= 9; i++) {
        addCyl(group, 0.022, 0.022, 0.78, 8, mats.oakMat, i * 0.105, 0.44, 0.47, false);
      }
      addBeveledBox(group, 2.3, 0.075, 1.05, 0.03, 0.012, mats.marbleTopMat, 0, 0.9, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.075, 0.9, 1.04, 0.02, 0.01, mats.marbleTopMat, -1.11, 0.45, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.075, 0.9, 1.04, 0.02, 0.01, mats.marbleTopMat, 1.11, 0.45, 0, 0, 0, 0, castShadow);
      // Recessed slate sink basin + stainless drain collar + brass gooseneck faucet
      addBeveledBox(group, 0.6, 0.025, 0.46, 0.03, 0.006, mats.brushedSteelMat, -0.35, 0.942, -0.06, 0, 0, 0, false);
      addBeveledBox(group, 0.54, 0.022, 0.4, 0.025, 0.005, mats.slateMat, -0.35, 0.946, -0.06, 0, 0, 0, false);
      addCyl(group, 0.042, 0.042, 0.008, 12, mats.chromeMat, -0.35, 0.958, -0.06, false);
      addTube(group, [[-0.35, 0.94, -0.32], [-0.35, 1.24, -0.32], [-0.35, 1.29, -0.18], [-0.35, 1.18, -0.1]], 0.018, 16, mats.brassMat, 10, false);
      addLathe(group, [[0.01, 0], [0.1, 0.01], [0.18, 0.08], [0.2, 0.12]], 20, mats.creamCeramicMat, 0.52, 0.94, 0.06, false);
      addCyl(group, 0.045, 0.045, 0.07, 10, new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.55 }), 0.49, 1.02, 0.05, false);
      addCyl(group, 0.04, 0.04, 0.065, 10, new THREE.MeshStandardMaterial({ color: '#84CC16', roughness: 0.55 }), 0.57, 1.01, 0.08, false);
      group.add(mats.createContactShadow(2.42, 1.18, 0.46));
      break;
    }

    case 'kitchen_sink_cabinet': {
      // Sculpted oak shaker base + toe-kick plinth + marble counter + undermount sink & faucet
      addBox(group, 1.72, 0.1, 0.56, mats.darkSteelMat, 0, 0.05, -0.02, false);
      addBeveledBox(group, 1.78, 0.76, 0.64, 0.03, 0.012, mats.walnutMat, 0, 0.47, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 1.82, 0.065, 0.68, 0.025, 0.01, mats.marbleTopMat, 0, 0.88, 0, 0, 0, 0, castShadow);
      // Shaker-frame cabinet doors + vertical brass pulls
      for (const sx of [-0.57, 0, 0.57]) {
        addBeveledBox(group, 0.52, 0.68, 0.026, 0.018, 0.006, mats.oakMat, sx, 0.47, 0.324, 0, 0, 0, false);
        addBeveledBox(group, 0.38, 0.54, 0.014, 0.01, 0.004, mats.walnutMat, sx, 0.47, 0.334, 0, 0, 0, false);
        addCyl(group, 0.009, 0.009, 0.16, 8, mats.brassMat, sx + (sx > 0 ? -0.18 : 0.18), 0.62, 0.352, false);
      }
      // Realistic recessed stainless-rimmed slate sink + brass gooseneck tap + side mixer lever
      addBeveledBox(group, 0.68, 0.022, 0.44, 0.03, 0.006, mats.brushedSteelMat, 0, 0.916, 0, 0, 0, 0, false);
      addBeveledBox(group, 0.6, 0.02, 0.38, 0.025, 0.005, mats.slateMat, 0, 0.92, 0, 0, 0, 0, false);
      addCyl(group, 0.04, 0.04, 0.008, 12, mats.chromeMat, 0, 0.931, 0, false);
      addTube(group, [[0, 0.92, -0.24], [0, 1.24, -0.24], [0, 1.28, -0.08], [0, 1.17, -0.02]], 0.016, 16, mats.brassMat, 10, false);
      addCyl(group, 0.022, 0.024, 0.04, 10, mats.brassMat, 0.11, 0.935, -0.23, false);
      group.add(mats.createContactShadow(1.88, 0.76, 0.44));
      break;
    }

    case 'fridge_french_door': {
      addBeveledBox(group, 0.96, 1.88, 0.74, 0.045, 0.018, mats.brushedSteelMat, 0, 0.95, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.455, 1.16, 0.04, 0.02, 0.008, mats.brushedSteelMat, -0.24, 1.26, 0.37, 0, 0, 0, false);
      addBeveledBox(group, 0.455, 1.16, 0.04, 0.02, 0.008, mats.brushedSteelMat, 0.24, 1.26, 0.37, 0, 0, 0, false);
      addBeveledBox(group, 0.93, 0.58, 0.04, 0.02, 0.008, mats.brushedSteelMat, 0, 0.34, 0.37, 0, 0, 0, false);
      addBox(group, 0.2, 0.28, 0.025, mats.darkSteelMat, -0.26, 1.24, 0.39, false);
      addBox(group, 0.14, 0.05, 0.015, new THREE.MeshBasicMaterial({ color: '#38BDF8' }), -0.26, 1.4, 0.396, false);
      addCyl(group, 0.014, 0.014, 0.66, 10, mats.chromeMat, -0.055, 1.24, 0.415, false);
      addCyl(group, 0.014, 0.014, 0.66, 10, mats.chromeMat, 0.055, 1.24, 0.415, false);
      addCyl(group, 0.014, 0.014, 0.58, 10, mats.chromeMat, 0, 0.56, 0.415, false).rotation.z = Math.PI / 2;
      group.add(mats.createContactShadow(1.06, 0.84, 0.48));
      break;
    }

    case 'oven_range': {
      addBeveledBox(group, 0.9, 0.88, 0.66, 0.03, 0.012, mats.darkSteelMat, 0, 0.45, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.92, 0.04, 0.68, 0.02, 0.006, new THREE.MeshPhysicalMaterial({ color: '#101214', roughness: 0.08, clearcoat: 1 }), 0, 0.91, 0, 0, 0, 0, false);
      const ringMat = new THREE.MeshBasicMaterial({ color: '#EF4444' });
      for (const [rx, rz] of [[-0.22, -0.14], [0.22, -0.14], [-0.22, 0.14], [0.22, 0.14]]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.008, 8, 24), ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(rx, 0.935, rz);
        group.add(ring);
      }
      addBeveledBox(group, 0.72, 0.44, 0.03, 0.02, 0.006, mats.glassMat, 0, 0.44, 0.34, 0, 0, 0, false);
      addBox(group, 0.62, 0.28, 0.02, new THREE.MeshBasicMaterial({ color: '#5A3418' }), 0, 0.44, 0.31, false);
      addCyl(group, 0.014, 0.014, 0.66, 10, mats.brassMat, 0, 0.69, 0.37, false).rotation.z = Math.PI / 2;
      for (let k = -2; k <= 2; k++) {
        const knob = addCyl(group, 0.026, 0.026, 0.032, 12, mats.brassMat, k * 0.15, 0.81, 0.345, false);
        knob.rotation.x = Math.PI / 2;
      }
      group.add(mats.createContactShadow(0.98, 0.74, 0.46));
      break;
    }

    case 'range_hood': {
      addBeveledBox(group, 1.02, 0.28, 0.56, 0.04, 0.014, mats.darkSteelMat, 0, 1.62, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 1.04, 0.045, 0.58, 0.02, 0.008, mats.brassMat, 0, 1.47, 0, 0, 0, 0, false);
      addBeveledBox(group, 0.38, 0.95, 0.32, 0.02, 0.01, mats.darkSteelMat, 0, 2.22, -0.1, 0, 0, 0, false);
      addBox(group, 0.74, 0.015, 0.18, new THREE.MeshBasicMaterial({ color: '#FFF3D1' }), 0, 1.45, 0.04, false);
      group.add(mats.createContactShadow(0.95, 0.55, 0.14));
      break;
    }

    case 'bar_stool': {
      for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) {
        addTube(group, [[lx * 1.18, 0, lz * 1.18], [lx * 0.78, 0.68, lz * 0.78]], 0.016, 8, mats.darkSteelMat, 8, castShadow);
      }
      const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.011, 8, 24), mats.brassMat);
      footRing.rotation.x = Math.PI / 2;
      footRing.position.y = 0.28;
      group.add(footRing);
      addLathe(group, [[0.01, 0], [0.19, 0.01], [0.21, 0.06], [0.18, 0.1], [0.01, 0.1]], 20, mats.leatherCognacMat, 0, 0.66, 0, castShadow);
      addBeveledBox(group, 0.38, 0.18, 0.075, 0.07, 0.02, mats.leatherCognacMat, 0, 0.84, -0.16, -0.15, 0, 0, castShadow);
      group.add(mats.createContactShadow(0.54, 0.54, 0.38));
      break;
    }

    case 'dining_table_6': {
      addBeveledBox(group, 2.15, 0.065, 1.05, 0.06, 0.016, mats.walnutMat, 0, 0.74, 0, 0, 0, 0, castShadow);
      for (const lx of [-0.72, 0.72]) {
        addLathe(group, [[0.2, 0], [0.14, 0.12], [0.09, 0.42], [0.15, 0.72]], 18, mats.walnutMat, lx, 0, 0, castShadow);
      }
      for (const sx of [-0.66, 0, 0.66]) {
        for (const sz of [-0.52, 0.52]) {
          const rotY = sz < 0 ? 0 : Math.PI;
          const ch = new THREE.Group();
          ch.position.set(sx, 0, sz);
          ch.rotation.y = rotY;
          addBeveledBox(ch, 0.46, 0.07, 0.44, 0.05, 0.015, mats.boucleCreamMat, 0, 0.46, 0, 0, 0, 0, false);
          addBeveledBox(ch, 0.44, 0.34, 0.06, 0.05, 0.016, mats.boucleCreamMat, 0, 0.68, -0.19, -0.12, 0, 0, false);
          for (const [cx, cz] of [[-0.18, -0.16], [0.18, -0.16], [-0.18, 0.16], [0.18, 0.16]]) {
            addCyl(ch, 0.016, 0.012, 0.45, 8, mats.walnutMat, cx, 0.225, cz, false);
          }
          group.add(ch);
        }
      }
      addLathe(group, [[0.01, 0], [0.08, 0.01], [0.11, 0.11], [0.06, 0.24], [0.08, 0.28]], 18, mats.creamCeramicMat, 0, 0.775, 0, false);
      group.add(mats.createContactShadow(2.45, 1.48, 0.46));
      break;
    }

    /* =========================== BAÑO SPA =========================== */
    case 'freestanding_tub': {
      // Sculpted oval ceramic soaking tub with brass floor-mounted filler faucet
      const tubGrp = new THREE.Group();
      const outer = addLathe(
        tubGrp,
        [[0.02, 0], [0.4, 0], [0.46, 0.1], [0.5, 0.38], [0.52, 0.6], [0.46, 0.62], [0.42, 0.56], [0.37, 0.14], [0.02, 0.1]],
        32,
        mats.creamCeramicMat,
        0,
        0,
        0,
        castShadow,
      );
      outer.scale.set(1.68, 1, 0.84);
      // Shimmering water plane
      const water = new THREE.Mesh(
        new THREE.CircleGeometry(0.41, 28),
        new THREE.MeshPhysicalMaterial({ color: '#7DD3FC', roughness: 0.06, metalness: 0.05, clearcoat: 1, transparent: true, opacity: 0.78 }),
      );
      water.rotation.x = -Math.PI / 2;
      water.scale.set(1.64, 0.82, 1);
      water.position.y = 0.49;
      tubGrp.add(water);
      // Freestanding brass spout
      addTube(group, [[0.84, 0, 0.18], [0.84, 0.86, 0.18], [0.84, 0.94, 0.04], [0.68, 0.84, 0.02]], 0.02, 16, mats.brassMat, 10, castShadow);
      group.add(tubGrp);
      group.add(mats.createContactShadow(1.92, 0.98, 0.46));
      break;
    }

    case 'double_vanity': {
      addBeveledBox(group, 1.62, 0.56, 0.54, 0.035, 0.014, mats.walnutMat, 0, 0.56, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 1.65, 0.06, 0.58, 0.025, 0.01, mats.marbleTopMat, 0, 0.86, 0, 0, 0, 0, castShadow);
      // Twin ceramic vessel basins + brass faucets
      for (const bx of [-0.42, 0.42]) {
        addLathe(group, [[0.01, 0], [0.16, 0], [0.21, 0.08], [0.22, 0.13], [0.19, 0.13], [0.16, 0.04]], 24, mats.creamCeramicMat, bx, 0.89, 0.04, false);
        addTube(group, [[bx, 0.89, -0.18], [bx, 1.12, -0.18], [bx, 1.16, -0.05], [bx, 1.08, 0.0]], 0.014, 14, mats.brassMat, 8, false);
      }
      // Wall-mounted backlit LED mirror
      addBeveledBox(group, 1.48, 0.86, 0.045, 0.05, 0.01, mats.darkSteelMat, 0, 1.56, -0.25, 0, 0, 0, false);
      const mir = new THREE.Mesh(
        new THREE.PlaneGeometry(1.38, 0.76),
        new THREE.MeshBasicMaterial({ map: mats.ledMirrorTex }),
      );
      mir.position.set(0, 1.56, -0.222);
      group.add(mir);
      group.add(mats.createContactShadow(1.68, 0.62, 0.34));
      break;
    }

    case 'rain_shower': {
      addBeveledBox(group, 1.24, 0.065, 1.04, 0.025, 0.008, mats.slateMat, 0, 0.032, 0, 0, 0, 0, false);
      const panelFront = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.12, 0.022), mats.showerGlassMat);
      panelFront.position.set(0, 1.12, 0.51);
      group.add(panelFront);
      const panelSide = new THREE.Mesh(new THREE.BoxGeometry(0.022, 2.12, 1.02), mats.showerGlassMat);
      panelSide.position.set(0.61, 1.12, 0);
      group.add(panelSide);
      addBox(group, 1.25, 0.032, 0.035, mats.darkSteelMat, 0, 2.18, 0.51, false);
      addBox(group, 0.035, 2.15, 0.035, mats.darkSteelMat, 0.61, 1.12, 0.51, false);
      addTube(group, [[0, 0.95, -0.45], [0, 2.15, -0.45], [0, 2.18, -0.08]], 0.018, 16, mats.brassMat, 10, false);
      addCyl(group, 0.18, 0.18, 0.024, 24, mats.brassMat, 0, 2.14, -0.08, false);
      group.add(mats.createContactShadow(1.32, 1.12, 0.36));
      break;
    }

    case 'smart_toilet': {
      addBeveledBox(group, 0.44, 0.38, 0.16, 0.03, 0.01, mats.slateMat, 0, 0.56, -0.26, 0, 0, 0, false);
      const bowl = addLathe(group, [[0.01, 0], [0.16, 0.02], [0.22, 0.22], [0.23, 0.36], [0.19, 0.36]], 22, mats.creamCeramicMat, 0, 0.14, 0.04, castShadow);
      bowl.scale.set(0.88, 1, 1.22);
      addBeveledBox(group, 0.38, 0.04, 0.46, 0.12, 0.012, mats.creamCeramicMat, 0, 0.52, 0.04, 0, 0, 0, false);
      addBox(group, 0.14, 0.08, 0.015, mats.brassMat, 0, 0.66, -0.175, false);
      group.add(mats.createContactShadow(0.56, 0.72, 0.32));
      break;
    }

    case 'towel_ladder': {
      for (const sx of [-0.24, 0.24]) {
        addTube(group, [[sx, 0, 0.12], [sx, 1.68, -0.12]], 0.02, 8, mats.oakMat, 8, castShadow);
      }
      for (let i = 0; i < 4; i++) {
        const y = 0.38 + i * 0.34;
        const z = 0.12 - (i / 4) * 0.2;
        addCyl(group, 0.015, 0.015, 0.48, 8, mats.oakMat, 0, y, z, false).rotation.z = Math.PI / 2;
        if (i === 1 || i === 2) {
          addBeveledBox(
            group,
            0.34,
            0.28,
            0.055,
            0.02,
            0.01,
            i === 1 ? mats.boucleCreamMat : mats.boucleSageMat,
            0,
            y - 0.11,
            z + 0.015,
            0,
            0,
            0,
            false,
          );
        }
      }
      group.add(mats.createContactShadow(0.62, 0.42, 0.3));
      break;
    }

    /* =========================== GYM PRO =========================== */
    case 'treadmill_pro': {
      addBeveledBox(group, 0.86, 0.18, 1.88, 0.05, 0.016, mats.darkSteelMat, 0, 0.1, 0, 0, 0, 0, castShadow);
      addBox(group, 0.64, 0.02, 1.62, mats.rubberMat, 0, 0.2, 0.04, false);
      for (const sx of [-0.36, 0.36]) {
        addTube(group, [[sx, 0.18, -0.78], [sx, 1.18, -0.58], [sx, 1.18, -0.18]], 0.032, 14, mats.darkSteelMat, 10, castShadow);
        addCyl(group, 0.022, 0.022, 0.36, 8, mats.chromeMat, sx, 1.18, -0.34, false).rotation.x = Math.PI / 2;
      }
      addBeveledBox(group, 0.78, 0.46, 0.1, 0.04, 0.012, mats.darkSteelMat, 0, 1.32, -0.62, -0.38, 0, 0, castShadow);
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 0.34),
        new THREE.MeshStandardMaterial({ map: mats.treadmillScreenTex, emissive: '#FFFFFF', emissiveMap: mats.treadmillScreenTex, emissiveIntensity: 0.55, roughness: 0.15 }),
      );
      scr.position.set(0, 1.34, -0.562);
      scr.rotation.x = -0.38;
      group.add(scr);
      group.add(mats.createContactShadow(0.98, 2.02, 0.48));
      break;
    }

    case 'dumbbell_rack': {
      for (const sx of [-0.76, 0.76]) {
        addBeveledBox(group, 0.07, 0.88, 0.58, 0.02, 0.008, mats.darkSteelMat, sx, 0.44, 0, 0, 0, 0, castShadow);
      }
      for (const [ry, rz] of [[0.42, 0.12], [0.78, -0.06]]) {
        addBeveledBox(group, 1.56, 0.055, 0.24, 0.02, 0.006, mats.darkSteelMat, 0, ry, rz, 0.24, 0, 0, false);
        for (let i = -3; i <= 3; i++) {
          const dx = i * 0.21;
          const weight = 0.055 + Math.abs(i + 4) * 0.005;
          const db = new THREE.Group();
          db.position.set(dx, ry + 0.07, rz);
          addCyl(db, 0.015, 0.015, 0.2, 8, mats.chromeMat, 0, 0, 0, false).rotation.x = Math.PI / 2;
          addCyl(db, weight, weight, 0.06, 6, mats.rubberMat, 0, 0, -0.1, false).rotation.x = Math.PI / 2;
          addCyl(db, weight, weight, 0.06, 6, mats.rubberMat, 0, 0, 0.1, false).rotation.x = Math.PI / 2;
          group.add(db);
        }
      }
      group.add(mats.createContactShadow(1.74, 0.7, 0.46));
      break;
    }

    case 'bench_barbell': {
      for (const sx of [-0.58, 0.58]) {
        addBeveledBox(group, 0.08, 1.28, 0.08, 0.02, 0.006, mats.darkSteelMat, sx, 0.64, -0.45, 0, 0, 0, castShadow);
        addBeveledBox(group, 0.1, 0.05, 0.56, 0.015, 0.006, mats.darkSteelMat, sx, 0.025, -0.4, 0, 0, 0, false);
      }
      addCyl(group, 0.018, 0.018, 1.84, 12, mats.chromeMat, 0, 1.06, -0.45, castShadow).rotation.z = Math.PI / 2;
      for (const sx of [-0.74, 0.74]) {
        addCyl(group, 0.21, 0.21, 0.055, 24, mats.redEnamelMat, sx, 1.06, -0.45, castShadow).rotation.z = Math.PI / 2;
        addCyl(group, 0.17, 0.17, 0.045, 24, mats.rubberMat, sx + (sx > 0 ? 0.06 : -0.06), 1.06, -0.45, false).rotation.z = Math.PI / 2;
      }
      addBeveledBox(group, 0.34, 0.08, 1.22, 0.04, 0.014, mats.leatherBlackMat, 0, 0.48, 0.06, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.08, 0.42, 0.08, 0.02, 0.006, mats.darkSteelMat, 0, 0.22, -0.35, 0, 0, 0, false);
      addBeveledBox(group, 0.08, 0.42, 0.08, 0.02, 0.006, mats.darkSteelMat, 0, 0.22, 0.45, 0, 0, 0, false);
      group.add(mats.createContactShadow(1.88, 1.44, 0.46));
      break;
    }

    case 'fitness_mirror': {
      addBeveledBox(group, 0.84, 1.92, 0.06, 0.04, 0.012, mats.darkSteelMat, 0, 0.98, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.78, 0.06, 0.4, 0.02, 0.01, mats.darkSteelMat, 0, 0.03, 0, 0, 0, 0, false);
      const mir = new THREE.Mesh(
        new THREE.PlaneGeometry(0.74, 1.78),
        new THREE.MeshStandardMaterial({ map: mats.ledMirrorTex, emissive: '#E0F2FE', emissiveMap: mats.ledMirrorTex, emissiveIntensity: 0.35, roughness: 0.08, metalness: 0.65 }),
      );
      mir.position.set(0, 0.98, 0.035);
      group.add(mir);
      group.add(mats.createContactShadow(0.92, 0.48, 0.42));
      break;
    }

    case 'kettlebell_rack': {
      addBeveledBox(group, 1.1, 0.06, 0.52, 0.02, 0.008, mats.darkSteelMat, 0, 0.48, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 1.1, 0.06, 0.52, 0.02, 0.008, mats.darkSteelMat, 0, 0.14, 0, 0, 0, 0, false);
      for (const sx of [-0.52, 0.52]) {
        addBeveledBox(group, 0.06, 0.92, 0.5, 0.015, 0.006, mats.darkSteelMat, sx, 0.46, 0, 0, 0, 0, castShadow);
      }
      const colors = ['#10B981', '#38BDF8', '#F59E0B', '#EF4444'];
      colors.forEach((col, idx) => {
        const kx = -0.36 + idx * 0.24;
        const km = new THREE.MeshStandardMaterial({ color: col, roughness: 0.42, metalness: 0.45 });
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), km);
        ball.position.set(kx, 0.58, 0);
        group.add(ball);
        const hdl = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 16, Math.PI), mats.darkSteelMat);
        hdl.position.set(kx, 0.65, 0);
        group.add(hdl);
        const mat = addCyl(group, 0.062, 0.062, 0.46, 14, km, kx, 0.23, 0, false);
        mat.rotation.x = Math.PI / 2;
      });
      group.add(mats.createContactShadow(1.2, 0.62, 0.4));
      break;
    }

    case 'plyo_box': {
      addBeveledBox(group, 0.76, 0.5, 0.6, 0.035, 0.014, mats.oakMat, 0, 0.25, 0, 0, 0, 0, castShadow);
      for (const sx of [-0.382, 0.382]) {
        addBeveledBox(group, 0.02, 0.08, 0.22, 0.03, 0.004, mats.darkSteelMat, sx, 0.32, 0, 0, 0, 0, false);
      }
      group.add(mats.createContactShadow(0.84, 0.68, 0.42));
      break;
    }

    /* =========================== CINE PRIVADO =========================== */
    case 'cinema_screen': {
      addBeveledBox(group, 2.9, 0.42, 0.46, 0.04, 0.012, mats.darkSteelMat, 0, 0.21, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 2.86, 1.56, 0.06, 0.025, 0.01, mats.slateMat, 0, 1.24, -0.1, 0, 0, 0, castShadow);
      addDisplayPlane(group, 2.72, 1.42, mats.cinemaScreenTex, 0, 1.24, -0.066);
      addBeveledBox(group, 1.52, 0.1, 0.12, 0.02, 0.006, mats.darkSteelMat, 0, 0.46, 0.12, 0, 0, 0, false);
      for (const sx of [-1.22, 1.22]) {
        addBox(group, 0.12, 0.12, 0.02, mats.brassMat, sx, 0.22, 0.23, false);
      }
      group.add(mats.createContactShadow(3.0, 0.62, 0.5));
      break;
    }

    case 'cinema_recliner': {
      addBeveledBox(group, 0.98, 0.42, 0.96, 0.08, 0.025, mats.leatherBurgundyMat, 0, 0.26, 0.04, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.72, 0.62, 0.28, 0.09, 0.028, mats.leatherBurgundyMat, 0, 0.72, -0.34, -0.22, 0, 0, castShadow);
      addBeveledBox(group, 0.22, 0.24, 0.86, 0.06, 0.02, mats.leatherBurgundyMat, -0.44, 0.56, 0.02, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.22, 0.24, 0.86, 0.06, 0.02, mats.leatherBurgundyMat, 0.44, 0.56, 0.02, 0, 0, 0, castShadow);
      for (const sx of [-0.44, 0.44]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 8, 18), new THREE.MeshBasicMaterial({ color: '#38BDF8' }));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sx, 0.685, 0.34);
        group.add(ring);
      }
      group.add(mats.createContactShadow(1.12, 1.18, 0.48));
      break;
    }

    case 'popcorn_machine': {
      addBeveledBox(group, 0.56, 0.76, 0.5, 0.03, 0.01, mats.redEnamelMat, 0, 0.44, 0, 0, 0, 0, castShadow);
      for (const sx of [-0.31, 0.31]) {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 22), mats.brassMat);
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(sx, 0.19, -0.05);
        group.add(wheel);
      }
      addBox(group, 0.52, 0.66, 0.46, mats.glassMat, 0, 1.16, 0, false);
      addCyl(group, 0.11, 0.09, 0.12, 14, mats.chromeMat, 0, 1.24, 0, false);
      addBeveledBox(group, 0.62, 0.18, 0.56, 0.04, 0.012, mats.redEnamelMat, 0, 1.56, 0, 0, 0, 0, castShadow);
      addBox(group, 0.46, 0.08, 0.02, new THREE.MeshBasicMaterial({ color: '#FDE047' }), 0, 1.56, 0.285, false);
      group.add(mats.createContactShadow(0.72, 0.64, 0.42));
      break;
    }

    default: {
      addBeveledBox(group, 0.6, 0.6, 0.6, 0.08, 0.02, mats.trimWoodMat, 0, 0.3, 0, 0, 0, 0, castShadow);
    }
  }

  return group;
}

/**
 * Live 3D Grow Bay anchor mirrored from `GrowRoom3D.tsx`.
 * Syncs the 3 terracotta pots' visual growth stage, foliage fullness, and wet/dry soil
 * directly to the player's real `GrowPotInfo[]` state without altering core logic.
 */
export function buildGrowBayAnchor(
  mats: SafehouseMaterialLibrary,
  pots: GrowPotInfo[],
  isSoftwareGl: boolean,
): THREE.Group {
  const bay = new THREE.Group();
  bay.name = 'anchor_grow_bay';
  bay.userData.interactId = 'grow_bay';

  const poleCoords = [
    [-2.8, -1.15],
    [2.8, -1.15],
    [-2.8, 1.15],
    [2.8, 1.15],
  ];
  for (const [px, pz] of poleCoords) {
    addCyl(bay, 0.032, 0.032, 3.0, 8, mats.brushedSteelMat, px, 1.5, pz, false);
  }
  const topBar = addCyl(bay, 0.028, 0.028, 5.6, 8, mats.brushedSteelMat, 0, 2.95, -0.1, false);
  topBar.rotation.z = Math.PI / 2;
  const topBarBack = addCyl(bay, 0.024, 0.024, 5.6, 8, mats.brushedSteelMat, 0, 2.88, -1.12, false);
  topBarBack.rotation.z = Math.PI / 2;

  // Carbon scrubber filter + ribbed metallic exhaust ducting
  const filter = addCyl(bay, 0.22, 0.22, 1.25, 16, mats.darkSteelMat, -1.55, 2.74, -0.82, false);
  filter.rotation.z = Math.PI / 2;
  const collar = addCyl(bay, 0.235, 0.235, 0.12, 16, mats.brushedSteelMat, -0.92, 2.74, -0.82, false);
  collar.rotation.z = Math.PI / 2;
  const duct = addCyl(bay, 0.14, 0.14, 2.35, 14, mats.brushedSteelMat, 0.3, 2.74, -0.82, false);
  duct.rotation.z = Math.PI / 2;
  for (let rx = -0.75; rx <= 1.35; rx += 0.16) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.143, 0.012, 6, 14), mats.chromeMat);
    rib.rotation.y = Math.PI / 2;
    rib.position.set(rx, 2.74, -0.82);
    bay.add(rib);
  }

  // CO2 pressurized cylinder + brass dual-gauge regulator
  const co2Mat = new THREE.MeshPhysicalMaterial({ color: '#1F4D36', roughness: 0.32, metalness: 0.65, clearcoat: 0.55 });
  addCyl(bay, 0.15, 0.15, 0.92, 14, co2Mat, -2.35, 0.46, -0.72, !isSoftwareGl);
  const co2Dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), co2Mat);
  co2Dome.position.set(-2.35, 0.92, -0.72);
  bay.add(co2Dome);
  addCyl(bay, 0.025, 0.032, 0.11, 8, mats.brassMat, -2.35, 1.09, -0.72, false);
  addCyl(bay, 0.042, 0.042, 0.025, 10, mats.brassMat, -2.28, 1.12, -0.68, false).rotation.x = Math.PI / 2;

  // Clip-on oscillating circulation fan on left front pole
  const fanGroup = new THREE.Group();
  fanGroup.position.set(-2.65, 1.85, 0.98);
  fanGroup.rotation.y = 0.68;
  addBox(fanGroup, 0.14, 0.14, 0.12, mats.darkSteelMat, -0.1, 0, 0, false);
  const fanMotor = addCyl(fanGroup, 0.075, 0.09, 0.16, 12, mats.darkSteelMat, 0.02, 0, 0, false);
  fanMotor.rotation.x = Math.PI / 2;
  const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.014, 8, 20), mats.brushedSteelMat);
  fanRing.position.set(0.02, 0, 0.12);
  fanGroup.add(fanRing);
  for (let b = 0; b < 4; b++) {
    const ang = (b / 4) * Math.PI * 2 + 0.35;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.17, 0.008), mats.darkSteelMat);
    blade.position.set(0.02 + Math.cos(ang) * 0.1, Math.sin(ang) * 0.1, 0.11);
    blade.rotation.z = ang + Math.PI / 2;
    blade.rotation.y = 0.28;
    fanGroup.add(blade);
  }
  bay.add(fanGroup);

  const hygro = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.44, 0.06),
    new THREE.MeshBasicMaterial({ map: mats.hygrometerTex }),
  );
  hygro.position.set(2.76, 1.72, -0.82);
  hygro.rotation.y = -0.35;
  bay.add(hygro);

  // Heavy waterproof drip tray liner + drainage channels
  addBox(bay, 5.28, 0.08, 1.72, mats.darkSteelMat, 0, 0.12, 0, !isSoftwareGl);
  addBox(bay, 5.0, 0.05, 1.5, mats.rubberMat, 0, 0.175, 0, false);
  for (let gx = -2.2; gx <= 2.2; gx += 0.44) {
    addBox(bay, 0.03, 0.015, 1.42, mats.darkSteelMat, gx, 0.205, 0, false);
  }

  // Quantum board full-spectrum LED grow lights with heatsink fins & diode array
  const ledFrameMat = mats.darkSteelMat;
  const ledEmitMat = new THREE.MeshBasicMaterial({ color: '#FFF7DF' });
  const redDiodeMat = new THREE.MeshBasicMaterial({ color: '#FB7185' });
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#FFE9A8',
    transparent: true,
    opacity: 0.075,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const lx of [-1.45, 0, 1.45]) {
    addBox(bay, 0.94, 0.05, 0.58, ledFrameMat, lx, 2.38, 0, false);
    addBox(bay, 0.84, 0.02, 0.48, ledEmitMat, lx, 2.345, 0, false);
    for (const dz of [-0.14, 0.14]) {
      addBox(bay, 0.78, 0.008, 0.022, redDiodeMat, lx, 2.333, dz, false);
    }
    for (const [cx, cz] of [[-0.38, -0.2], [0.38, -0.2], [-0.38, 0.2], [0.38, 0.2]]) {
      addCyl(bay, 0.007, 0.007, 0.58, 6, mats.brushedSteelMat, lx + cx, 2.66, cz, false);
    }
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.92, 2.02, 16, 1, true), coneMat);
    cone.position.set(lx, 1.32, 0);
    bay.add(cone);
  }

  // Detailed metal watering can with handle & brass sprinkler rose
  const canMat = new THREE.MeshPhysicalMaterial({ color: '#1E6F5C', roughness: 0.34, metalness: 0.45, clearcoat: 0.35 });
  addCyl(bay, 0.14, 0.17, 0.32, 14, canMat, 2.25, 0.36, 0.42, !isSoftwareGl);
  const spout = addCyl(bay, 0.016, 0.032, 0.36, 8, canMat, 2.03, 0.44, 0.42, false);
  spout.rotation.z = 0.82;
  const rose = addCyl(bay, 0.044, 0.018, 0.045, 10, mats.brassMat, 1.9, 0.56, 0.42, false);
  rose.rotation.z = 0.82;
  const canHandle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 8, 16, Math.PI * 1.1), canMat);
  canHandle.position.set(2.38, 0.4, 0.42);
  canHandle.rotation.z = -Math.PI * 0.55;
  bay.add(canHandle);

  // Shared botanical palette for realistic serrated cannabis plants
  const plantPalette = {
    stemMat: new THREE.MeshStandardMaterial({ color: '#4B6F28', roughness: 0.78, metalness: 0.02 }),
    leafDarkMat: mats.leafDarkMat,
    leafBrightMat: mats.leafMat,
    leafSproutMat: new THREE.MeshPhysicalMaterial({
      color: '#79C73E',
      roughness: 0.48,
      metalness: 0.02,
      sheen: 0.35,
      sheenColor: new THREE.Color('#B5EE7A'),
      side: THREE.DoubleSide,
    }),
    budBaseMat: new THREE.MeshStandardMaterial({ color: '#6BB03A', roughness: 0.64, metalness: 0.04 }),
    budBrightMat: new THREE.MeshStandardMaterial({ color: '#9ADE54', roughness: 0.56, metalness: 0.05 }),
    pistilMat: new THREE.MeshStandardMaterial({
      color: '#EA580C',
      emissive: '#9A3412',
      emissiveIntensity: 0.32,
      roughness: 0.55,
    }),
    trichomeMat: new THREE.MeshPhysicalMaterial({
      color: '#FEF9C3',
      emissive: '#FACC15',
      emissiveIntensity: 0.48,
      roughness: 0.22,
      metalness: 0.15,
      clearcoat: 0.9,
    }),
  };

  const potSlots = [-1.45, 0, 1.45];
  potSlots.forEach((px, idx) => {
    const pot = pots.find((p) => p.slotIndex === idx);
    const potGrp = new THREE.Group();
    potGrp.position.set(px, 0.2, 0);

    // Ceramic drainage saucer + rolled terracotta pot + turned collar lip
    addCyl(potGrp, 0.4, 0.36, 0.055, 22, mats.terracottaMat, 0, 0.028, 0, !isSoftwareGl);
    addCyl(potGrp, 0.345, 0.245, 0.5, 22, mats.terracottaMat, 0, 0.28, 0, !isSoftwareGl);
    const rimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.342, 0.045, 10, 24),
      mats.terracottaMat,
    );
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.set(0, 0.525, 0);
    rimMesh.castShadow = !isSoftwareGl;
    potGrp.add(rimMesh);

    const isWet = pot ? pot.stage !== 'empty' && pot.waterLevelPct > 35 : false;
    addCyl(potGrp, 0.312, 0.308, 0.032, 20, isWet ? mats.soilWetMat : mats.soilDryMat, 0, 0.532, 0, false);

    if (pot && pot.stage !== 'empty') {
      const plant = buildCannabisPlantGroup({
        stage: pot.stage,
        progressPct: pot.progressPct,
        readyToHarvest: pot.readyToHarvest,
        slotIndex: idx,
        palette: plantPalette,
        castShadow: !isSoftwareGl,
        maxScale: 0.92,
      });
      plant.position.y = 0.542;
      potGrp.add(plant);
    }

    bay.add(potGrp);
  });

  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.8, 2.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.set(0, 1.4, 0);
  hit.userData.interactId = 'grow_bay';
  bay.add(hit);

  return bay;
}

/**
 * Live 3D Armored Bank Vault anchor mirrored from `VaultRoom3D.tsx`.
 * Scales gold ingot pyramid to `vaultBalance` and cash bundles on the counting table to `cashBalance`.
 */
export function buildVaultBayAnchor(
  mats: SafehouseMaterialLibrary,
  vaultBalance: number,
  cashBalance: number,
  isSoftwareGl: boolean,
): THREE.Group {
  const vault = new THREE.Group();
  vault.name = 'anchor_vault_bay';
  vault.userData.interactId = 'vault_bay';

  // Everything stays strictly inside x >= -0.76 (wall inner face is -0.795 relative to anchor)
  // Recessed dark armored bulkhead framing an open illuminated vault throat
  addBeveledBox(vault, 0.72, 3.04, 1.15, 0.03, 0.015, mats.darkSteelMat, -0.39, 1.52, -1.78, 0, 0, 0, !isSoftwareGl);
  addBeveledBox(vault, 0.72, 3.04, 1.15, 0.03, 0.015, mats.darkSteelMat, -0.39, 1.52, 1.78, 0, 0, 0, !isSoftwareGl);
  addBeveledBox(vault, 0.72, 0.66, 2.45, 0.03, 0.015, mats.darkSteelMat, -0.39, 2.71, 0, 0, 0, 0, !isSoftwareGl);
  // Inner recessed back vault chamber wall (strictly inside west wall at -0.75)
  addBox(vault, 0.08, 2.42, 2.45, mats.slateMat, -0.72, 1.21, 0, false);
  // Warm gold interior light strip inside the open throat
  addBox(vault, 0.14, 0.04, 1.65, new THREE.MeshBasicMaterial({ color: '#FDE68A' }), -0.42, 2.34, 0, false);
  // Interior steel threshold plate
  addBox(vault, 0.86, 0.025, 2.52, mats.brushedSteelMat, -0.32, 0.012, 0, false);

  // Heavy circular brushed-steel collar ring on bulkhead face (x = 0.01)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.11, 14, 36), mats.darkSteelMat);
  collar.rotation.y = Math.PI / 2;
  collar.position.set(0.01, 1.32, 0);
  vault.add(collar);
  const collarBevel = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.042, 12, 36), mats.brushedSteelMat);
  collarBevel.rotation.y = Math.PI / 2;
  collarBevel.position.set(0.04, 1.32, 0);
  vault.add(collarBevel);

  // Hinged circular armored vault door swinging cleanly open into the bay
  const hingePivot = new THREE.Group();
  hingePivot.position.set(0.12, 1.32, -1.06);
  hingePivot.rotation.y = 0.62;
  for (const hy of [-0.48, 0.48]) {
    addCyl(hingePivot, 0.065, 0.065, 0.22, 12, mats.brassMat, 0, hy, 0, false);
    addBeveledBox(hingePivot, 0.06, 0.09, 0.48, 0.015, 0.006, mats.brushedSteelMat, 0.06, hy, 0.24, 0, 0, 0, false);
  }
  const doorDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.2, 36), mats.darkSteelMat);
  doorDrum.rotation.z = Math.PI / 2;
  doorDrum.position.set(0.08, 0, 1.06);
  doorDrum.castShadow = !isSoftwareGl;
  hingePivot.add(doorDrum);
  const doorRimRing = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.045, 10, 36), mats.brushedSteelMat);
  doorRimRing.rotation.y = Math.PI / 2;
  doorRimRing.position.set(0.18, 0, 1.06);
  hingePivot.add(doorRimRing);
  const doorBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.05, 28), mats.slateMat);
  doorBoss.rotation.z = Math.PI / 2;
  doorBoss.position.set(0.19, 0, 1.06);
  hingePivot.add(doorBoss);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 8), mats.chromeMat);
    bolt.rotation.x = Math.PI / 2 + a;
    bolt.position.set(0.08, Math.sin(a) * 0.92, 1.06 + Math.cos(a) * 0.92);
    hingePivot.add(bolt);
  }
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.05, 16), mats.brassMat);
  dial.rotation.z = Math.PI / 2;
  dial.position.set(0.23, 0.34, 1.06);
  hingePivot.add(dial);
  const wheelGrp = new THREE.Group();
  wheelGrp.position.set(0.27, -0.05, 1.06);
  wheelGrp.rotation.y = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 12), mats.brassMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = -0.04;
  wheelGrp.add(hub);
  wheelGrp.add(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 10, 24), mats.brassMat));
  for (let s = 0; s < 6; s++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.64, 8), mats.brassMat);
    spoke.rotation.z = (s / 6) * Math.PI;
    wheelGrp.add(spoke);
  }
  hingePivot.add(wheelGrp);
  vault.add(hingePivot);

  // Security LED status beacon above bulkhead collar
  const beaconMat = new THREE.MeshBasicMaterial({ color: vaultBalance > 0 ? '#10B981' : '#F59E0B' });
  addBeveledBox(vault, 0.14, 0.12, 0.42, 0.02, 0.008, mats.darkSteelMat, 0.02, 2.74, 0, 0, 0, 0, false);
  addBox(vault, 0.06, 0.05, 0.28, beaconMat, 0.09, 2.74, 0, false);

  // Safety deposit locker columns flanking the bulkhead with brass keyhole tumblers
  for (const sz of [-1.78, 1.78]) {
    addBeveledBox(vault, 0.42, 2.12, 0.88, 0.02, 0.01, mats.darkSteelMat, 0.18, 1.06, sz, 0, 0, 0, !isSoftwareGl);
    for (let r = 0; r < 5; r++) {
      for (const cOff of [-0.21, 0.21]) {
        addBeveledBox(vault, 0.03, 0.34, 0.38, 0.01, 0.004, mats.brushedSteelMat, 0.39, 0.28 + r * 0.4, sz + cOff, 0, 0, 0, false);
        addCyl(vault, 0.018, 0.018, 0.02, 8, mats.brassMat, 0.41, 0.28 + r * 0.4, sz + cOff + 0.11, false).rotation.z = Math.PI / 2;
      }
    }
  }

  // Steel reserve pallet with beveled trapezoidal cast-gold ingots
  addBeveledBox(vault, 1.15, 0.14, 1.05, 0.03, 0.012, mats.darkSteelMat, 1.28, 0.07, -1.25, 0, 0, 0, !isSoftwareGl);
  const goldCount = Math.min(24, Math.max(2, Math.floor(vaultBalance / 2500) + 1));
  const barGeo = createGoldIngotGeo(0.24, 0.082, 0.11);
  let placedBars = 0;
  for (let layer = 0; layer < 4 && placedBars < goldCount; layer++) {
    const perRow = Math.max(1, 3 - layer);
    for (let r = 0; r < perRow && placedBars < goldCount; r++) {
      for (let c = 0; c < 2 && placedBars < goldCount; c++) {
        const bar = new THREE.Mesh(barGeo, mats.goldMat);
        bar.castShadow = !isSoftwareGl;
        bar.receiveShadow = true;
        bar.position.set(
          1.12 + c * 0.32 + layer * 0.04,
          0.185 + layer * 0.086,
          -1.48 + r * 0.22 + layer * 0.08,
        );
        vault.add(bar);
        placedBars++;
      }
    }
  }

  // Sculpted walnut & dark-steel counting desk + leather desk blotter + brass banker's lamp + GZC banknote bundles
  addBeveledBox(vault, 0.96, 0.06, 1.72, 0.04, 0.014, mats.walnutMat, 1.56, 0.77, 1.18, 0, 0, 0, !isSoftwareGl);
  for (const [lx, lz] of [[1.16, 0.42], [1.96, 0.42], [1.16, 1.94], [1.96, 1.94]]) {
    addCyl(vault, 0.028, 0.022, 0.75, 10, mats.darkSteelMat, lx, 0.375, lz, false);
  }
  addBeveledBox(vault, 0.54, 0.01, 0.88, 0.02, 0.004, mats.leatherBlackMat, 1.52, 0.805, 1.18, 0, 0, 0, false);
  // Classic banker's lamp on desk corner
  addLathe(vault, [[0.08, 0], [0.06, 0.03], [0.015, 0.22], [0.02, 0.3]], 12, mats.brassMat, 1.32, 0.8, 1.82, false);
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.18, 12, 1, false, 0, Math.PI),
    new THREE.MeshPhysicalMaterial({ color: '#065F46', emissive: '#10B981', emissiveIntensity: 0.35, roughness: 0.14, clearcoat: 1 }),
  );
  lampShade.rotation.z = Math.PI / 2;
  lampShade.position.set(1.36, 1.11, 1.82);
  vault.add(lampShade);

  const cashStacks = Math.min(14, Math.max(1, Math.floor(cashBalance / 1500) + 1));
  const noteMat = new THREE.MeshStandardMaterial({ map: mats.banknoteTex, roughness: 0.76 });
  const stackGeo = new THREE.BoxGeometry(0.18, 0.055, 0.1);
  for (let i = 0; i < cashStacks; i++) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const st = new THREE.Mesh(stackGeo, noteMat);
    st.castShadow = !isSoftwareGl;
    st.position.set(1.38 + (col % 2) * 0.24, 0.835 + Math.floor(row / 2) * 0.056, 0.72 + (row % 2) * 0.3 + (col > 1 ? 0.5 : 0));
    vault.add(st);
  }

  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 2.8, 4.4),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.set(0.95, 1.4, 0);
  hit.userData.interactId = 'vault_bay';
  vault.add(hit);

  return vault;
}

/**
 * Live 3D Car Workshop Bay anchor.
 * Reuses `createPremiumCar3D()` directly from `src/game/showroomCars3D.ts` with `showroom: true`
 * (preventing outdoor road headlight floodlight cones inside the house) and mounts a full 2-post
 * hydraulic lift with telescoping arms, rubber pads, power unit, tire rack, and tool chest.
 */
export function buildGarageBayAnchor(
  mats: SafehouseMaterialLibrary,
  activeCar: PlayerCarInfo | null,
  isSoftwareGl: boolean,
): THREE.Group {
  const garage = new THREE.Group();
  garage.name = 'anchor_garage_bay';
  garage.userData.interactId = 'garage_bay';

  // Non-overlapping recessed work mat + mitered yellow/black hazard stripe curbing (zero Z-fighting!)
  addBox(garage, 5.04, 0.022, 3.16, mats.slateMat, 0, 0.011, 0, false);
  addBox(garage, 5.28, 0.026, 0.12, mats.hazardStripeMat, 0, 0.013, -1.64, false);
  addBox(garage, 5.28, 0.026, 0.12, mats.hazardStripeMat, 0, 0.013, 1.64, false);
  addBox(garage, 0.12, 0.026, 3.16, mats.hazardStripeMat, -2.58, 0.013, 0, false);
  addBox(garage, 0.12, 0.026, 3.16, mats.hazardStripeMat, 2.58, 0.013, 0, false);
  // Stainless oil drip pan centered cleanly on floor under engine bay
  addBeveledBox(garage, 1.15, 0.012, 0.78, 0.03, 0.004, mats.brushedSteelMat, -0.35, 0.026, 0, 0, 0, 0, false);

  // Full 2-post asymmetrical hydraulic lift (H-columns, baseplates, pistons, 4 telescoping swing arms + rubber pads, pump motor, overhead arch)
  for (const lz of [-1.52, 1.52]) {
    const dirToCenter = lz < 0 ? 1 : -1;
    // Heavy bolted steel baseplate
    addBeveledBox(garage, 0.54, 0.04, 0.48, 0.02, 0.008, mats.darkSteelMat, 0.1, 0.02, lz, 0, 0, 0, false);
    for (const [bx, bz] of [[-0.2, -0.17], [0.2, -0.17], [-0.2, 0.17], [0.2, 0.17]]) {
      addCyl(garage, 0.016, 0.016, 0.052, 6, mats.chromeMat, 0.1 + bx, 0.026, lz + bz, false);
    }
    // Chamfered blue steel H-column + inner channel + chrome hydraulic cylinder rod
    addBeveledBox(garage, 0.28, 2.94, 0.22, 0.02, 0.008, mats.liftBlueMat, 0.1, 1.5, lz, 0, 0, 0, !isSoftwareGl);
    addBox(garage, 0.14, 2.86, 0.08, mats.darkSteelMat, 0.1, 1.48, lz + dirToCenter * 0.085, false);
    addCyl(garage, 0.028, 0.028, 2.55, 10, mats.chromeMat, 0.1, 1.35, lz + dirToCenter * 0.095, false);
    // Sliding steel carriage block
    addBeveledBox(garage, 0.34, 0.44, 0.16, 0.02, 0.008, mats.darkSteelMat, 0.1, 0.34, lz + dirToCenter * 0.14, 0, 0, 0, !isSoftwareGl);
    // Front & rear telescoping swing arms + rubber jacking pads tucked neatly around car
    for (const ax of [-1.05, 1.05]) {
      const armPivotZ = lz + dirToCenter * 0.2;
      const padZ = lz + dirToCenter * 0.56;
      const padX = 0.1 + ax * 0.92;
      addTube(
        garage,
        [
          [0.1 + ax * 0.12, 0.24, armPivotZ],
          [0.1 + ax * 0.56, 0.22, (armPivotZ + padZ) * 0.5],
          [padX, 0.14, padZ],
        ],
        0.042,
        10,
        mats.liftBlueMat,
        6,
        !isSoftwareGl,
      );
      addCyl(garage, 0.085, 0.09, 0.042, 14, mats.rubberMat, padX, 0.14, padZ, false);
    }
  }
  // Hydraulic power unit motor + red oil reservoir + control box mounted on rear post (-1.52)
  addCyl(garage, 0.095, 0.095, 0.42, 14, mats.redEnamelMat, 0.34, 1.32, -1.52, false);
  addCyl(garage, 0.075, 0.075, 0.24, 12, mats.darkSteelMat, 0.34, 1.65, -1.52, false);
  addBeveledBox(garage, 0.14, 0.24, 0.16, 0.015, 0.006, mats.darkSteelMat, 0.32, 1.08, -1.42, 0, 0, 0, false);
  addBox(garage, 0.02, 0.04, 0.04, new THREE.MeshBasicMaterial({ color: '#22C55E' }), 0.39, 1.12, -1.42, false);

  // Overhead hydraulic equalizer crossbeam + padded shutoff bar
  addBeveledBox(garage, 0.24, 0.16, 3.24, 0.02, 0.008, mats.liftBlueMat, 0.1, 2.98, 0, 0, 0, 0, !isSoftwareGl);
  addCyl(garage, 0.02, 0.02, 2.86, 8, mats.rubberMat, 0.1, 2.87, 0, false).rotation.x = Math.PI / 2;

  // Overhead workshop LED luminaire housings (clear beneath ceilingY = 4.05)
  const tubeMat = new THREE.MeshBasicMaterial({ color: '#F8FAFC' });
  for (const tz of [-0.95, 0.95]) {
    addBeveledBox(garage, 3.6, 0.08, 0.16, 0.02, 0.006, mats.darkSteelMat, 0, 3.56, tz, 0, 0, 0, false);
    addBox(garage, 3.45, 0.022, 0.1, tubeMat, 0, 3.515, tz, false);
  }

  // Workshop equipment neatly stationed along north wall (z = -3.4, clear of gym & cinema doorways)
  const bench = buildDecorItem3D('workshop_bench', mats, !isSoftwareGl);
  bench.position.set(-1.35, 0, -3.45);
  garage.add(bench);

  const chest = buildDecorItem3D('tool_cabinet', mats, !isSoftwareGl);
  chest.position.set(1.05, 0, -3.48);
  garage.add(chest);

  // Performance spare tire rack + vertical compressor tank at north-east corner
  const rackGrp = new THREE.Group();
  rackGrp.position.set(2.85, 0, -3.38);
  rackGrp.rotation.y = -0.22;
  for (const rx of [-0.62, 0.62]) {
    addBeveledBox(rackGrp, 0.06, 1.38, 0.48, 0.015, 0.005, mats.darkSteelMat, rx, 0.69, 0, 0, 0, 0, !isSoftwareGl);
  }
  addBox(rackGrp, 1.28, 0.05, 0.05, mats.darkSteelMat, 0, 0.48, -0.16, false);
  addBox(rackGrp, 1.28, 0.05, 0.05, mats.darkSteelMat, 0, 0.48, 0.16, false);
  for (let i = 0; i < 4; i++) {
    const tx = -0.39 + i * 0.26;
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 12, 22), mats.rubberMat);
    tire.rotation.y = Math.PI / 2;
    tire.position.set(tx, 0.74, 0);
    rackGrp.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), mats.brushedSteelMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(tx, 0.74, 0);
    rackGrp.add(rim);
  }
  garage.add(rackGrp);

  // Red industrial air compressor & brass oil drum beside bench
  addCyl(garage, 0.24, 0.24, 0.84, 16, mats.redEnamelMat, -3.15, 0.46, -3.35, !isSoftwareGl);
  addCyl(garage, 0.25, 0.25, 0.14, 14, mats.darkSteelMat, -3.15, 0.94, -3.35, false);

  // Active player car centered cleanly inside lift bay — ALWAYS pass showroom:true so zero outdoor road headlight cones blast across floor!
  const carColor = activeCar?.paintColor ?? '#2E5A44';
  const modelMeta = activeCar ? CAR_MODELS_BY_SLUG.get(activeCar.modelSlug) : undefined;
  const car3D = createPremiumCar3D(carColor, {
    modelSlug: activeCar?.modelSlug ?? 'seat_leon',
    style: modelMeta?.style ?? 'hatch',
    wheelStyle: activeCar?.wheelStyle ?? 'sport5',
    rimColor: activeCar?.rimColor ?? '#D6D3D1',
    spoilerLevel: activeCar?.spoilerLevel ?? 0,
    neonColor: activeCar?.neonColor ?? null,
    tintLevel: activeCar?.tintLevel ?? 0,
    exhaustLevel: activeCar?.exhaustLevel ?? 1,
    suspensionLevel: activeCar?.suspensionLevel ?? 1,
    showroom: true,
  });
  car3D.position.set(0.05, 0.025, 0);
  car3D.rotation.y = Math.PI + 0.14;
  garage.add(car3D);

  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(5.4, 2.4, 3.4),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.set(0, 1.2, 0);
  hit.userData.interactId = 'garage_bay';
  garage.add(hit);

  return garage;
}
