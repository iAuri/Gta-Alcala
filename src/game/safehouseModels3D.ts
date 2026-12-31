/**
 * Sculpted multi-part PBR 3D builders for:
 *  1) All 28 catalog decor items (`buildDecorItem3D`) using beveled ExtrudeGeometry,
 *     LatheGeometry silhouettes, TubeGeometry curves, and custom CanvasTextures —
 *     inspired by The Sims 4, House Flipper, and My Dream Setup (zero boxy placeholders).
 *  2) The 3 live functional room anchors (`buildGrowBayAnchor`, `buildVaultBayAnchor`,
 *     `buildGarageBayAnchor`) reusing `createPremiumCar3D()` from showroomCars3D.ts
 *     and mirroring the exact visual language of GrowRoom3D and VaultRoom3D.
 *
 * Every builder seats its bottom pivot cleanly at y = 0 (rugs at y = 0.024)
 * with soft contact shadows so nothing ever floats or Z-fights.
 */
import * as THREE from 'three';
import { CAR_MODELS_BY_SLUG } from '../shared/constants.ts';
import { createPremiumCar3D } from './showroomCars3D.ts';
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

/** Builds a detailed, sculpted multi-part PBR 3D mesh for any catalog furniture ID. */
export function buildDecorItem3D(
  catalogId: string,
  mats: SafehouseMaterialLibrary,
  castShadow = true,
): THREE.Group {
  const group = new THREE.Group();
  group.userData.catalogId = catalogId;

  switch (catalogId) {
    /* ============================== ASIENTOS ============================== */
    case 'sofa_l': {
      const boucle = new THREE.MeshStandardMaterial({
        color: '#6E7F6B',
        bumpMap: mats.boucleBumpTex,
        bumpScale: 0.012,
        roughness: 0.92,
        metalness: 0.02,
      });
      const boucleLight = new THREE.MeshStandardMaterial({
        color: '#81927D',
        bumpMap: mats.boucleBumpTex,
        bumpScale: 0.014,
        roughness: 0.9,
        metalness: 0.02,
      });
      const ochreThrow = new THREE.MeshStandardMaterial({
        color: '#C79652',
        bumpMap: mats.boucleBumpTex,
        bumpScale: 0.01,
        roughness: 0.88,
      });
      const creamPillow = new THREE.MeshStandardMaterial({
        color: '#E7E0D3',
        bumpMap: mats.boucleBumpTex,
        bumpScale: 0.01,
        roughness: 0.9,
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
      addBeveledBox(group, 0.72, 0.2, 0.7, 0.11, 0.05, boucleLight, -0.74, 0.31, -0.14, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.74, 0.2, 0.7, 0.11, 0.05, boucleLight, 0.02, 0.31, -0.14, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.74, 0.2, 0.7, 0.11, 0.05, boucleLight, 0.78, 0.31, -0.14, 0, 0, 0, castShadow);
      // Chaise rounded lounge cushion
      addBeveledBox(group, 0.74, 0.2, 0.72, 0.12, 0.05, boucleLight, -0.74, 0.31, 0.42, 0, 0, 0, castShadow);
      // Soft back pillows & draped ochre throw blanket
      addBeveledBox(group, 0.66, 0.38, 0.16, 0.11, 0.045, boucleLight, -0.68, 0.56, -0.39, -0.22, 0.04, 0, false);
      addBeveledBox(group, 0.66, 0.38, 0.16, 0.11, 0.045, boucleLight, 0.06, 0.56, -0.39, -0.2, -0.02, 0, false);
      addBeveledBox(group, 0.66, 0.38, 0.16, 0.11, 0.045, boucleLight, 0.76, 0.56, -0.39, -0.22, -0.05, 0, false);
      addBeveledBox(group, 0.4, 0.34, 0.14, 0.11, 0.04, ochreThrow, -0.84, 0.54, -0.28, -0.28, 0.22, 0.1, false);
      addBeveledBox(group, 0.36, 0.32, 0.14, 0.1, 0.04, creamPillow, 0.88, 0.53, -0.26, -0.26, -0.28, -0.12, false);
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
      const cognac = new THREE.MeshPhysicalMaterial({
        color: '#8E4E27',
        roughness: 0.36,
        metalness: 0.06,
        clearcoat: 0.28,
        clearcoatRoughness: 0.42,
      });
      const cognacDark = new THREE.MeshStandardMaterial({ color: '#643419', roughness: 0.48, metalness: 0.06 });
      // Splayed dark steel legs
      for (const [lx, lz, tx, tz] of [
        [-0.33, -0.3, -0.1, -0.1],
        [0.33, -0.3, -0.1, 0.1],
        [-0.33, 0.3, 0.1, -0.1],
        [0.33, 0.3, 0.1, 0.1],
      ]) {
        addTurnedLeg(group, 0.22, 0.025, 0.016, mats.darkSteelMat, lx, lz, tx, tz);
      }
      addBeveledBox(group, 0.86, 0.16, 0.78, 0.1, 0.04, cognacDark, 0, 0.28, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.7, 0.17, 0.66, 0.12, 0.045, cognac, 0, 0.42, 0.04, -0.05, 0, 0, castShadow);
      addBeveledBox(group, 0.76, 0.48, 0.2, 0.14, 0.05, cognac, 0, 0.66, -0.26, -0.18, 0, 0, castShadow);
      // Curved tubular brass/leather armrests
      addTube(group, [[-0.39, 0.32, -0.3], [-0.41, 0.56, -0.18], [-0.41, 0.54, 0.24], [-0.39, 0.3, 0.3]], 0.052, 16, cognacDark, 10, castShadow);
      addTube(group, [[0.39, 0.32, -0.3], [0.41, 0.56, -0.18], [0.41, 0.54, 0.24], [0.39, 0.3, 0.3]], 0.052, 16, cognacDark, 10, castShadow);
      group.add(mats.createContactShadow(1.0, 0.96, 0.44));
      break;
    }

    case 'lounge_chair': {
      // Sculpted shell velvet armchair with golden brass ring base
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
      // Plush rounded velvet seat drum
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
      // Curved embracing shell backrest
      const shellGeo = new THREE.CylinderGeometry(0.41, 0.39, 0.46, 24, 1, true, Math.PI * 0.62, Math.PI * 1.15);
      const shellMat = mats.velvetBlueMat.clone();
      shellMat.side = THREE.DoubleSide;
      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.position.set(0, 0.56, -0.02);
      shell.castShadow = castShadow;
      group.add(shell);
      // Thick rolled crest along top of backrest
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
      const knitMat = new THREE.MeshStandardMaterial({
        color: '#CBB9A0',
        bumpMap: mats.boucleBumpTex,
        bumpScale: 0.026,
        roughness: 0.96,
      });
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
        knitMat,
        0,
        0,
        0,
        castShadow,
      );
      // Subtle stitched horizontal band accent
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.015, 8, 28), mats.trimWoodMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.22;
      group.add(band);
      group.add(mats.createContactShadow(0.7, 0.7, 0.38));
      break;
    }

    case 'gaming_chair': {
      const shellMat = new THREE.MeshStandardMaterial({ color: '#1A202C', roughness: 0.56, metalness: 0.12 });
      const trimCyan = new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.45, metalness: 0.2 });
      // 5-star caster base
      addCyl(group, 0.04, 0.045, 0.36, 12, mats.chromeMat, 0, 0.22, 0, false);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        addTube(
          group,
          [[0, 0.12, 0], [Math.cos(a) * 0.22, 0.09, Math.sin(a) * 0.22], [Math.cos(a) * 0.32, 0.05, Math.sin(a) * 0.32]],
          0.02,
          8,
          mats.darkSteelMat,
          8,
          false,
        );
        const w = addCyl(group, 0.03, 0.03, 0.025, 10, mats.rubberMat, Math.cos(a) * 0.32, 0.03, Math.sin(a) * 0.32, false);
        w.rotation.x = Math.PI / 2;
      }
      // Sculpted bucket seat + winged backrest + lumbar & head pillows
      addBeveledBox(group, 0.54, 0.11, 0.52, 0.1, 0.035, shellMat, 0, 0.44, 0.02, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.52, 0.72, 0.11, 0.14, 0.035, shellMat, 0, 0.84, -0.22, -0.14, 0, 0, castShadow);
      addBeveledBox(group, 0.32, 0.12, 0.09, 0.06, 0.025, trimCyan, 0, 0.62, -0.14, -0.14, 0, 0, false);
      addBeveledBox(group, 0.24, 0.12, 0.08, 0.06, 0.025, trimCyan, 0, 1.14, -0.22, -0.14, 0, 0, false);
      // Curved armrests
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

      // Lower oval shelf
      const shelfGeo = new THREE.ExtrudeGeometry(oval, { depth: 0.02, bevelEnabled: false, curveSegments: 20 });
      shelfGeo.rotateX(Math.PI / 2);
      const shelf = new THREE.Mesh(shelfGeo, mats.darkSteelMat);
      shelf.scale.set(0.82, 1, 0.78);
      shelf.position.y = 0.16;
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
      const oak = new THREE.MeshStandardMaterial({ color: '#8A5E3B', roughness: 0.52, metalness: 0.04 });
      // Tapered mid-century legs
      for (const [lx, lz] of [[-0.95, -0.18], [0.95, -0.18], [-0.95, 0.18], [0.95, 0.18]]) {
        addTurnedLeg(group, 0.18, 0.03, 0.018, mats.darkSteelMat, lx, lz);
      }
      // Rounded credenza body with slatted oak front
      addBeveledBox(group, 2.16, 0.44, 0.48, 0.08, 0.025, mats.walnutMat, 0, 0.39, 0, 0, 0, 0, castShadow);
      for (let i = -9; i <= 9; i++) {
        addBox(group, 0.052, 0.36, 0.025, oak, i * 0.102, 0.39, 0.235, false);
      }
      // Marble countertop
      addBeveledBox(group, 2.18, 0.04, 0.5, 0.08, 0.012, mats.marbleTopMat, 0, 0.62, 0, 0, 0, 0, false);
      // Curved soundbar
      addBeveledBox(group, 1.05, 0.07, 0.1, 0.03, 0.015, mats.darkSteelMat, 0, 0.675, 0.14, 0, 0, 0, false);
      // Sleek 65" OLED TV on brushed brass neck stand
      addBeveledBox(group, 0.55, 0.02, 0.22, 0.02, 0.006, mats.darkSteelMat, 0, 0.65, -0.06, 0, 0, 0, false);
      addCyl(group, 0.025, 0.03, 0.22, 10, mats.brushedSteelMat, 0, 0.76, -0.06, false);
      addBeveledBox(group, 1.62, 0.94, 0.048, 0.035, 0.012, mats.darkSteelMat, 0, 1.15, -0.05, 0, 0, 0, castShadow);
      addDisplayPlane(group, 1.54, 0.86, mats.tvScreenTex, 0, 1.15, -0.02);
      // Small ceramic vase beside TV
      addLathe(group, [[0.035, 0], [0.065, 0.08], [0.025, 0.22], [0.032, 0.26]], 14, mats.creamCeramicMat, -0.88, 0.64, 0.02, false);
      group.add(mats.createContactShadow(2.26, 0.62, 0.45));
      break;
    }

    case 'gaming_desk': {
      // Sculpted walnut desk with metal frame, dual curved monitors, RGB PC tower & keyboard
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
      // Dual sleek monitors angled subtly inward
      for (const [mx, ry] of [[-0.42, 0.16], [0.16, -0.1]]) {
        addCyl(group, 0.018, 0.02, 0.28, 8, mats.darkSteelMat, mx, 0.9, -0.22, false);
        addBeveledBox(group, 0.56, 0.35, 0.03, 0.02, 0.008, mats.darkSteelMat, mx, 1.07, -0.18, 0, ry, 0, castShadow);
        addDisplayPlane(group, 0.52, 0.31, mats.monitorTex, mx + Math.sin(ry) * 0.018, 1.07, -0.18 + Math.cos(ry) * 0.018, 0, ry);
      }
      // Mechanical keyboard + mouse pad + mouse
      addBeveledBox(group, 0.76, 0.008, 0.32, 0.02, 0.002, new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.9 }), -0.16, 0.772, 0.14, 0, 0, 0, false);
      addBeveledBox(group, 0.38, 0.028, 0.14, 0.012, 0.005, new THREE.MeshStandardMaterial({ color: '#334155', emissive: '#0EA5E9', emissiveIntensity: 0.25, roughness: 0.4 }), -0.24, 0.785, 0.12, 0, 0, 0, false);
      addBeveledBox(group, 0.065, 0.032, 0.11, 0.028, 0.012, mats.darkSteelMat, 0.08, 0.785, 0.12, 0, 0, 0, false);
      // Glass PC Tower with glowing cyan fan rings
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
      const darkMarble = new THREE.MeshPhysicalMaterial({
        color: '#1C2024',
        roughness: 0.2,
        metalness: 0.14,
        clearcoat: 0.7,
      });
      // Rounded fluted oak counter body
      addBeveledBox(group, 1.94, 0.96, 0.62, 0.24, 0.03, mats.walnutMat, 0, 0.48, 0, 0, 0, 0, castShadow);
      for (let i = -7; i <= 7; i++) {
        addCyl(group, 0.036, 0.036, 0.9, 10, mats.trimWoodMat, i * 0.105, 0.48, 0.305, false);
      }
      // Overhanging curved dark marble slab
      addBeveledBox(group, 2.06, 0.068, 0.76, 0.26, 0.018, darkMarble, 0, 0.995, 0.02, 0, 0, 0, castShadow);
      // Curved brass footrail
      addTube(group, [[-0.86, 0.2, 0.32], [-0.72, 0.2, 0.4], [0.72, 0.2, 0.4], [0.86, 0.2, 0.32]], 0.018, 18, mats.brassMat, 10, false);
      // Sculpted glass liquor bottles via LatheGeometry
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
      // Coupe glasses
      for (const gx of [0.35, 0.56]) {
        addLathe(group, [[0.032, 0], [0.008, 0.01], [0.008, 0.11], [0.048, 0.15]], 12, mats.glassMat, gx, 1.03, 0.06, false);
      }
      group.add(mats.createContactShadow(2.12, 0.86, 0.46));
      break;
    }

    /* =========================== OCIO & TV =========================== */
    case 'smart_tv_stand': {
      // Sculpted architectural easel stand + 75" panoramic OLED Cinema TV + subwoofer
      for (const [lx, lz, rx, rz] of [
        [-0.58, -0.14, 0.12, -0.08],
        [0.58, -0.14, 0.12, 0.08],
        [0, 0.22, -0.22, 0],
      ]) {
        const leg = addCyl(group, 0.022, 0.028, 1.18, 10, mats.walnutMat, lx, 0.56, lz, castShadow);
        leg.rotation.set(rx, 0, rz);
      }
      addBeveledBox(group, 1.98, 1.12, 0.052, 0.04, 0.014, mats.darkSteelMat, 0, 1.16, 0, 0, 0, 0, castShadow);
      addDisplayPlane(group, 1.9, 1.04, mats.tvScreenTex, 0, 1.16, 0.03);
      // Floating curved soundbar mounted beneath frame
      addBeveledBox(group, 1.32, 0.075, 0.1, 0.035, 0.015, mats.darkSteelMat, 0, 0.53, 0.06, 0, 0, 0, false);
      // Rounded floor subwoofer drum beside stand
      addBeveledBox(group, 0.3, 0.36, 0.3, 0.08, 0.02, mats.darkSteelMat, 0.82, 0.18, 0.04, 0, 0, 0, castShadow);
      addCyl(group, 0.09, 0.09, 0.02, 16, mats.brushedSteelMat, 0.82, 0.18, 0.19, false).rotation.x = Math.PI / 2;
      group.add(mats.createContactShadow(2.15, 0.65, 0.45));
      break;
    }

    case 'fireplace_modern': {
      // Sculpted limestone hearth surround + recessed firebox + glowing logs & embers
      const stone = new THREE.MeshStandardMaterial({ color: '#D4CCC0', roughness: 0.84, metalness: 0.02 });
      const bark = new THREE.MeshStandardMaterial({ color: '#3E271A', roughness: 0.94 });
      addBeveledBox(group, 1.66, 0.16, 0.58, 0.08, 0.025, stone, 0, 0.08, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.34, 0.96, 0.52, 0.06, 0.02, stone, -0.62, 0.6, -0.02, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.34, 0.96, 0.52, 0.06, 0.02, stone, 0.62, 0.6, -0.02, 0, 0, 0, castShadow);
      addBeveledBox(group, 1.56, 0.24, 0.52, 0.06, 0.02, stone, 0, 1.0, -0.02, 0, 0, 0, castShadow);
      // Mantle slab in veined marble
      addBeveledBox(group, 1.72, 0.075, 0.6, 0.08, 0.015, mats.marbleTopMat, 0, 1.15, 0, 0, 0, 0, castShadow);
      // Recessed dark steel firebox
      addBox(group, 0.98, 0.72, 0.34, mats.darkSteelMat, 0, 0.52, -0.08, false);
      // Glowing ember bed + crossed birch logs + flame tongues
      addBeveledBox(group, 0.78, 0.08, 0.24, 0.03, 0.01, new THREE.MeshBasicMaterial({ color: '#C2410C' }), 0, 0.22, -0.02, 0, 0, 0, false);
      const log1 = addCyl(group, 0.048, 0.056, 0.54, 10, bark, -0.08, 0.31, 0, false);
      log1.rotation.z = Math.PI / 2 - 0.14;
      const log2 = addCyl(group, 0.042, 0.05, 0.48, 10, bark, 0.1, 0.34, -0.02, false);
      log2.rotation.z = Math.PI / 2 + 0.22;
      for (const [fx, fy, fh, col] of [
        [-0.14, 0.42, 0.26, '#F97316'],
        [0, 0.48, 0.34, '#FBBF24'],
        [0.14, 0.41, 0.24, '#EA580C'],
      ] as Array<[number, number, number, string]>) {
        addLathe(group, [[0.06, 0], [0.075, fh * 0.3], [0.025, fh * 0.85], [0.002, fh]], 10, new THREE.MeshBasicMaterial({ color: col }), fx, fy - fh / 2, 0, false);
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
      const oak = new THREE.MeshStandardMaterial({ color: '#8A6340', roughness: 0.54, metalness: 0.04 });
      // Sculpted arched oak backing silhouette
      addArchPanel(group, 1.62, 2.14, 0.06, mats.walnutMat, 0, 0.02, -0.17, castShadow);
      // Curved side rails
      addBeveledBox(group, 0.06, 1.38, 0.38, 0.02, 0.01, oak, -0.78, 0.72, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 0.06, 1.38, 0.38, 0.02, 0.01, oak, 0.78, 0.72, 0, 0, 0, 0, castShadow);
      const levels = [0.16, 0.62, 1.08, 1.54];
      levels.forEach((y) => addBeveledBox(group, 1.54, 0.042, 0.36, 0.02, 0.008, oak, 0, y, 0.01, 0, 0, 0, castShadow));
      // Books, amphora vases & trailing plant
      const bookCols = ['#7C2D12', '#1E3A5F', '#365314', '#92400E', '#3F3F46', '#9F1239'];
      levels.forEach((y, li) => {
        for (let b = 0; b < 5; b++) {
          const bh = 0.24 + ((b * 3 + li) % 3) * 0.035;
          const bx = -0.56 + b * 0.1 + (li % 2) * 0.42;
          addBeveledBox(group, 0.052, bh, 0.22, 0.008, 0.004, new THREE.MeshStandardMaterial({ color: bookCols[(b + li) % bookCols.length], roughness: 0.76 }), bx, y + 0.02 + bh / 2, 0.03, 0, 0, 0, false);
        }
      });
      addLathe(group, [[0.048, 0], [0.092, 0.12], [0.04, 0.24], [0.05, 0.28]], 16, mats.creamCeramicMat, 0.48, 1.1, 0.02, false);
      addLathe(group, [[0.06, 0], [0.075, 0.08], [0.045, 0.18]], 14, mats.terracottaMat, -0.45, 1.56, 0.02, false);
      const trail = addTube(group, [[-0.42, 1.72, 0.12], [-0.46, 1.52, 0.21], [-0.4, 1.24, 0.2]], 0.015, 12, mats.leafMat, 8, false);
      trail.receiveShadow = false;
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
      // Soft beveled rectangular Persian medallion rug elevated cleanly at y=0.024
      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(3.08, 0.018, 2.08),
        new THREE.MeshStandardMaterial({
          map: mats.rugTex,
          roughness: 0.96,
          metalness: 0.0,
        }),
      );
      rug.position.y = 0.024;
      rug.receiveShadow = true;
      group.add(rug);
      break;
    }

    case 'round_jute_rug': {
      // Circular braided jute spiral rug elevated cleanly to prevent Z-fighting
      const rug = new THREE.Mesh(
        new THREE.CylinderGeometry(1.14, 1.16, 0.02, 40),
        new THREE.MeshStandardMaterial({
          map: mats.juteRugTex,
          roughness: 0.96,
          metalness: 0.0,
        }),
      );
      rug.position.y = 0.024;
      rug.receiveShadow = true;
      group.add(rug);
      break;
    }

    /* =========================== TALLER =========================== */
    case 'tool_cabinet': {
      const red = new THREE.MeshPhysicalMaterial({
        color: '#B91C1C',
        roughness: 0.28,
        metalness: 0.58,
        clearcoat: 0.45,
      });
      addBeveledBox(group, 1.32, 1.22, 0.56, 0.05, 0.02, red, 0, 0.68, 0, 0, 0, 0, castShadow);
      addBeveledBox(group, 1.36, 0.05, 0.6, 0.04, 0.012, mats.walnutMat, 0, 1.31, 0, 0, 0, 0, castShadow);
      // Curved side push handle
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
      const legMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.72 });
      for (const sx of [-0.84, 0.84]) {
        addTube(group, [[sx, 0, 0.28], [sx, 0.88, 0.28], [sx, 0.88, -0.28], [sx, 0, -0.28]], 0.03, 12, legMat, 8, castShadow);
      }
      addBeveledBox(group, 1.74, 0.035, 0.54, 0.02, 0.008, mats.darkSteelMat, 0, 0.22, 0, 0, 0, 0, false);
      addBeveledBox(group, 1.9, 0.068, 0.7, 0.04, 0.014, mats.walnutMat, 0, 0.91, 0, 0, 0, 0, castShadow);
      // Cast-iron bench vise + chrome lever handle
      addBeveledBox(group, 0.18, 0.13, 0.2, 0.02, 0.008, mats.darkSteelMat, 0.68, 1.0, 0.22, 0, 0, 0, false);
      addCyl(group, 0.014, 0.014, 0.24, 8, mats.chromeMat, 0.68, 0.99, 0.33, false).rotation.z = Math.PI / 2;
      group.add(mats.createContactShadow(1.98, 0.78, 0.45));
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
  const filter = addCyl(bay, 0.22, 0.22, 1.25, 16, mats.brushedSteelMat, -1.55, 2.75, -0.78, false);
  filter.rotation.z = Math.PI / 2;
  const duct = addCyl(bay, 0.14, 0.14, 2.2, 12, mats.darkSteelMat, 0.1, 2.75, -0.78, false);
  duct.rotation.z = Math.PI / 2;

  const hygro = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.42, 0.06),
    new THREE.MeshBasicMaterial({ map: mats.hygrometerTex }),
  );
  hygro.position.set(2.8, 1.72, -0.82);
  hygro.rotation.y = -0.35;
  bay.add(hygro);

  addBox(bay, 5.2, 0.08, 1.65, mats.darkSteelMat, 0, 0.12, 0, !isSoftwareGl);
  addBox(bay, 4.95, 0.05, 1.45, new THREE.MeshStandardMaterial({ color: '#141918', roughness: 0.3, metalness: 0.4 }), 0, 0.175, 0, false);

  const ledFrameMat = mats.darkSteelMat;
  const ledEmitMat = new THREE.MeshBasicMaterial({ color: '#FFF6D8' });
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#FFE9A8',
    transparent: true,
    opacity: 0.085,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const lx of [-1.45, 0, 1.45]) {
    addBox(bay, 0.92, 0.055, 0.56, ledFrameMat, lx, 2.38, 0, false);
    addBox(bay, 0.84, 0.02, 0.48, ledEmitMat, lx, 2.345, 0, false);
    for (const [cx, cz] of [[-0.38, -0.2], [0.38, -0.2]]) {
      addCyl(bay, 0.008, 0.008, 0.58, 6, mats.brushedSteelMat, lx + cx, 2.66, cz, false);
    }
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.92, 2.05, 16, 1, true), coneMat);
    cone.position.set(lx, 1.32, 0);
    bay.add(cone);
  }

  const canMat = new THREE.MeshStandardMaterial({ color: '#2F7D4E', roughness: 0.42, metalness: 0.12 });
  addCyl(bay, 0.14, 0.16, 0.3, 12, canMat, 2.25, 0.35, 0.42, false);
  const spout = addCyl(bay, 0.018, 0.032, 0.34, 8, canMat, 2.04, 0.42, 0.42, false);
  spout.rotation.z = 0.82;

  const potSlots = [-1.45, 0, 1.45];
  potSlots.forEach((px, idx) => {
    const pot = pots.find((p) => p.slotIndex === idx);
    const potGrp = new THREE.Group();
    potGrp.position.set(px, 0.2, 0);
    addCyl(potGrp, 0.34, 0.24, 0.5, 16, mats.terracottaMat, 0, 0.25, 0, !isSoftwareGl);
    const rimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.335, 0.042, 10, 22),
      mats.terracottaMat,
    );
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.set(0, 0.505, 0);
    potGrp.add(rimMesh);

    const isWet = pot ? pot.stage !== 'empty' && pot.waterLevelPct > 35 : false;
    addCyl(potGrp, 0.305, 0.305, 0.03, 16, isWet ? mats.soilWetMat : mats.soilDryMat, 0, 0.512, 0, false);

    if (pot && pot.stage !== 'empty') {
      const progress = Math.max(0.18, Math.min(1, pot.progressPct / 100));
      const stemH = 0.22 + progress * 0.86;
      const stemMat = new THREE.MeshStandardMaterial({ color: '#3F6A2B', roughness: 0.78 });
      addCyl(potGrp, 0.016 + progress * 0.012, 0.028 + progress * 0.014, stemH, 8, stemMat, 0, 0.52 + stemH / 2, 0, false);

      const tierCount = Math.max(2, Math.floor(2 + progress * 4));
      for (let t = 0; t < tierCount; t++) {
        const y = 0.62 + (t / tierCount) * (stemH - 0.12);
        const radius = (0.14 + progress * 0.28) * (1 - t / (tierCount * 1.45));
        const leafCount = 5;
        for (let l = 0; l < leafCount; l++) {
          const angle = (l / leafCount) * Math.PI * 2 + t * 0.65;
          const blade = new THREE.Mesh(
            new THREE.BoxGeometry(radius, 0.022, radius * 0.42),
            t % 2 === 0 ? mats.leafMat : mats.leafDarkMat,
          );
          blade.position.set(
            Math.cos(angle) * (radius * 0.52),
            y,
            Math.sin(angle) * (radius * 0.52),
          );
          blade.rotation.y = -angle;
          blade.rotation.z = -0.25 + (t / tierCount) * 0.38;
          potGrp.add(blade);
        }
      }

      if (pot.readyToHarvest || pot.progressPct >= 82) {
        const budMat = new THREE.MeshStandardMaterial({
          color: '#A3E635',
          emissive: pot.readyToHarvest ? '#65A30D' : '#365314',
          emissiveIntensity: pot.readyToHarvest ? 0.55 : 0.18,
          roughness: 0.65,
        });
        const bud = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11 * progress, 1), budMat);
        bud.position.set(0, 0.58 + stemH, 0);
        potGrp.add(bud);
      }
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

  addBox(vault, 1.0, 3.1, 4.4, mats.darkSteelMat, -0.5, 1.55, 0, !isSoftwareGl);
  addBox(vault, 0.18, 2.65, 2.65, mats.brushedSteelMat, 0.04, 1.38, 0, false);

  const hingePivot = new THREE.Group();
  hingePivot.position.set(0.14, 1.38, -1.05);
  hingePivot.rotation.y = 0.42;
  const doorDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.24, 28), mats.brushedSteelMat);
  doorDrum.rotation.z = Math.PI / 2;
  doorDrum.position.set(0.08, 0, 1.05);
  doorDrum.castShadow = !isSoftwareGl;
  hingePivot.add(doorDrum);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8), mats.chromeMat);
    bolt.rotation.x = Math.PI / 2 + a;
    bolt.position.set(0.08, Math.sin(a) * 1.02, 1.05 + Math.cos(a) * 1.02);
    hingePivot.add(bolt);
  }
  const wheelGrp = new THREE.Group();
  wheelGrp.position.set(0.28, 0, 1.05);
  wheelGrp.rotation.y = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.14, 12), mats.brassMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = -0.05;
  wheelGrp.add(hub);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 10, 24), mats.brassMat);
  wheelGrp.add(rim);
  for (let s = 0; s < 6; s++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8), mats.brassMat);
    spoke.rotation.z = (s / 6) * Math.PI;
    wheelGrp.add(spoke);
  }
  hingePivot.add(wheelGrp);
  vault.add(hingePivot);

  const beaconMat = new THREE.MeshBasicMaterial({ color: vaultBalance > 0 ? '#10B981' : '#F59E0B' });
  addBox(vault, 0.14, 0.12, 0.44, mats.darkSteelMat, 0.12, 2.86, 0, false);
  addBox(vault, 0.16, 0.06, 0.26, beaconMat, 0.14, 2.86, 0, false);

  for (const sz of [-1.75, 1.75]) {
    addBox(vault, 0.48, 2.1, 0.76, mats.darkSteelMat, 0.28, 1.05, sz, false);
    for (let r = 0; r < 5; r++) {
      addBox(vault, 0.03, 0.34, 0.62, mats.brushedSteelMat, 0.53, 0.28 + r * 0.4, sz, false);
    }
  }

  addBox(vault, 1.15, 0.14, 1.05, mats.darkSteelMat, 1.35, 0.07, -1.25, false);
  const goldCount = Math.min(20, Math.max(2, Math.floor(vaultBalance / 2500) + 1));
  const barGeo = new THREE.BoxGeometry(0.24, 0.085, 0.11);
  let placedBars = 0;
  for (let layer = 0; layer < 4 && placedBars < goldCount; layer++) {
    const perRow = Math.max(1, 3 - layer);
    for (let r = 0; r < perRow && placedBars < goldCount; r++) {
      for (let c = 0; c < 2 && placedBars < goldCount; c++) {
        const bar = new THREE.Mesh(barGeo, mats.goldMat);
        bar.position.set(
          1.18 + c * 0.32 + layer * 0.04,
          0.18 + layer * 0.088,
          -1.48 + r * 0.22 + layer * 0.08,
        );
        vault.add(bar);
        placedBars++;
      }
    }
  }

  addBox(vault, 0.95, 0.06, 1.75, mats.trimWoodMat, 1.55, 0.78, 1.15, !isSoftwareGl);
  for (const [lx, lz] of [[1.15, 0.38], [1.95, 0.38], [1.15, 1.92], [1.95, 1.92]]) {
    addBox(vault, 0.06, 0.76, 0.06, mats.darkSteelMat, lx, 0.38, lz, false);
  }
  const cashStacks = Math.min(14, Math.max(1, Math.floor(cashBalance / 1500) + 1));
  const noteMat = new THREE.MeshStandardMaterial({ map: mats.banknoteTex, roughness: 0.78 });
  const stackGeo = new THREE.BoxGeometry(0.18, 0.055, 0.1);
  for (let i = 0; i < cashStacks; i++) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const st = new THREE.Mesh(stackGeo, noteMat);
    st.position.set(1.38 + (col % 2) * 0.26, 0.838 + Math.floor(row / 2) * 0.056, 0.65 + (row % 2) * 0.36 + (col > 1 ? 0.56 : 0));
    vault.add(st);
  }

  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.8, 4.4),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.set(1.0, 1.4, 0);
  hit.userData.interactId = 'vault_bay';
  vault.add(hit);

  return vault;
}

/**
 * Live 3D Car Workshop Bay anchor.
 * Reuses `createPremiumCar3D()` directly from `src/game/showroomCars3D.ts`
 * so the player sees their exact painted, tuned, and active vehicle parked inside!
 */
export function buildGarageBayAnchor(
  mats: SafehouseMaterialLibrary,
  activeCar: PlayerCarInfo | null,
  isSoftwareGl: boolean,
): THREE.Group {
  const garage = new THREE.Group();
  garage.name = 'anchor_garage_bay';
  garage.userData.interactId = 'garage_bay';

  const padMat = new THREE.MeshStandardMaterial({ color: '#1F2422', roughness: 0.28, metalness: 0.22 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.62, metalness: 0.05 });
  addBox(garage, 5.2, 0.04, 3.2, padMat, 0, 0.02, 0, false);
  addBox(garage, 5.32, 0.042, 0.14, hazardMat, 0, 0.021, -1.62, false);
  addBox(garage, 5.32, 0.042, 0.14, hazardMat, 0, 0.021, 1.62, false);
  addBox(garage, 0.14, 0.042, 3.38, hazardMat, -2.62, 0.021, 0, false);
  addBox(garage, 0.14, 0.042, 3.38, hazardMat, 2.62, 0.021, 0, false);

  const liftMat = new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.38, metalness: 0.7 });
  for (const lz of [-1.42, 1.42]) {
    addBox(garage, 0.28, 2.85, 0.24, liftMat, 0.1, 1.425, lz, !isSoftwareGl);
    addBox(garage, 0.48, 0.06, 0.44, mats.darkSteelMat, 0.1, 0.03, lz, false);
  }
  addBox(garage, 0.18, 0.14, 3.04, mats.darkSteelMat, 0.1, 2.86, 0, false);

  const tubeMat = new THREE.MeshBasicMaterial({ color: '#F1F5F9' });
  for (const tz of [-0.95, 0.95]) {
    addBox(garage, 3.6, 0.08, 0.14, mats.darkSteelMat, 0, 3.35, tz, false);
    addBox(garage, 3.45, 0.025, 0.09, tubeMat, 0, 3.305, tz, false);
  }

  const chest = buildDecorItem3D('tool_cabinet', mats, !isSoftwareGl);
  chest.position.set(1.5, 0, -2.55);
  chest.rotation.y = 0;
  garage.add(chest);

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
    showroom: !isSoftwareGl,
  });
  car3D.position.set(0.05, 0.04, 0);
  car3D.rotation.y = Math.PI + 0.18;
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
