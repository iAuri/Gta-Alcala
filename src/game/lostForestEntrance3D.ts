import * as THREE from 'three';
import { LOST_FOREST_ENTRANCE_SPOT } from '../shared/lostForest.ts';
import { getAsphaltRoadTextures, getTerrainHeight, to3DX, to3DZ, WORLD_SCALE } from './alcalaModels3D.ts';
import { createLabelSprite } from './threeShared.ts';
import {
  getRealismTextures,
  createRealisticTreeGroup,
  getStratifiedRockGeometry,
} from './alcalaRealism3D.ts';
import type { BiomeColliderCircle } from './alcalaBiomes3D.ts';

export interface LostForestEntranceBundle {
  group: THREE.Group;
  circleColliders: BiomeColliderCircle[];
  hitProxies: THREE.Mesh[];
  animate: (elapsed: number) => void;
}

function makeSoftGlowTex(
  innerHex: string,
  midHex: string,
  outerHex: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.32, midHex);
  g.addColorStop(1, outerHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCarvedAshlarTex(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#2d332d';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, w, h);

  const rows = 8;
  const rowH = h / rows;
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const offset = r % 2 === 0 ? 0 : (w / cols) * 0.5;
    for (let col = -1; col <= cols; col++) {
      const bx = col * (w / cols) + offset;
      const by = r * rowH;
      const bw = w / cols - 6;
      const bh = rowH - 6;
      const tone = 72 + Math.floor(rnd() * 32);
      const mossTint = rnd() > 0.45 ? Math.floor(rnd() * 20) : 0;
      ctx.fillStyle = `rgb(${tone - 4}, ${tone + mossTint}, ${tone - 6})`;
      ctx.fillRect(bx + 3, by + 3, bw, bh);

      bCtx.fillStyle = `rgb(${155 + Math.floor(rnd() * 55)}, ${155 + Math.floor(rnd() * 55)}, ${155 + Math.floor(rnd() * 55)})`;
      bCtx.fillRect(bx + 3, by + 3, bw, bh);

      // Subtle bevel edge
      ctx.strokeStyle = 'rgba(210, 224, 200, 0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 5, by + 5, bw - 4, bh - 4);
      // Crevice moss creeping into mortar joints
      if (rnd() > 0.3) {
        ctx.fillStyle = `rgba(54, 102, 52, ${0.24 + rnd() * 0.28})`;
        ctx.fillRect(bx + 2, by + bh - 8 * rnd(), bw, 12);
      }
    }
  }

  // Fine mineral grain & weathering speckles
  for (let i = 0; i < 1600; i++) {
    const px = rnd() * w;
    const py = rnd() * h;
    const rad = 1 + rnd() * 4;
    ctx.fillStyle =
      rnd() > 0.55
        ? `rgba(28, 42, 26, ${0.12 + rnd() * 0.16})`
        : `rgba(175, 185, 165, ${0.06 + rnd() * 0.1})`;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

function makeRunePlazaTex(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#3c433b';
  ctx.fillRect(0, 0, 512, 512);

  // Radial flagstone wedges
  const cx = 256;
  const cy = 256;
  ctx.strokeStyle = '#202620';
  ctx.lineWidth = 4;
  for (let ring = 60; ring <= 240; ring += 56) {
    ctx.beginPath();
    ctx.arc(cx, cy, ring, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60);
    ctx.lineTo(cx + Math.cos(a) * 245, cy + Math.sin(a) * 245);
    ctx.stroke();
  }

  // Moss seams
  for (let i = 0; i < 420; i++) {
    const a = (i * 2.399) % (Math.PI * 2);
    const r = 40 + ((i * 53) % 210);
    ctx.fillStyle = 'rgba(56, 118, 62, 0.24)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 4 + (i % 10), 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing carved compass rune circle
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.72)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 172, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 112, 0, Math.PI * 2);
  ctx.stroke();

  // 8-point ancient forest star
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 158 : 78;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeTrailTex(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Earth center blending to mossy edges
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#2e4128');
  grad.addColorStop(0.18, '#554634');
  grad.addColorStop(0.5, '#6e5a42');
  grad.addColorStop(0.82, '#554634');
  grad.addColorStop(1, '#2e4128');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  let s = 9001;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
  // Pebbles & stepping stones
  for (let i = 0; i < 24; i++) {
    const sx = 68 + (rnd() - 0.5) * 90 + 30;
    const sy = (i / 24) * 512 + rnd() * 14;
    ctx.fillStyle = `rgb(${108 + Math.floor(rnd() * 34)}, ${112 + Math.floor(rnd() * 26)}, ${96 + Math.floor(rnd() * 22)})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 14 + rnd() * 14, 9 + rnd() * 8, rnd() * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(26, 36, 22, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Fine grit & fallen leaf specks
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle =
      rnd() > 0.6 ? 'rgba(42, 74, 34, 0.25)' : 'rgba(54, 38, 22, 0.25)';
    ctx.fillRect(rnd() * 256, rnd() * 512, 2 + rnd() * 4, 2 + rnd() * 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeRuneTabletTex(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252d27';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.85)';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, 220, 348);

  // Ancient original woodland sigil (stylized crown-tree spiral)
  ctx.beginPath();
  ctx.moveTo(128, 326);
  ctx.lineTo(128, 92);
  ctx.moveTo(128, 198);
  ctx.lineTo(72, 146);
  ctx.moveTo(128, 198);
  ctx.lineTo(184, 146);
  ctx.moveTo(128, 140);
  ctx.lineTo(86, 98);
  ctx.moveTo(128, 140);
  ctx.lineTo(170, 98);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 118, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 238, 24, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeSignboardTex(anisotropy: number, subtitle = 'Norte de Jerez · Aventura 3D'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3b2819';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.fillStyle = '#ecfdf5';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EL BOSQUE PERDIDO ↑', 256, 68);
  ctx.fillStyle = '#a7f3d0';
  ctx.font = '600 22px sans-serif';
  ctx.fillText(subtitle, 256, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createPortalShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = (vUv - vec2(0.5, 0.42)) * vec2(1.65, 1.9);
        float r = length(p);
        float ang = atan(p.y, p.x);

        // Swirling emerald nebula mist
        float swirl = ang + r * 2.6 - uTime * 0.55;
        vec2 uv1 = vec2(cos(swirl), sin(swirl)) * r * 2.2 + vec2(uTime * 0.14, -uTime * 0.18);
        float n1 = fbm(uv1 + 1.4);
        float n2 = fbm(uv1 * 1.9 - vec2(uTime * 0.22, uTime * 0.15));

        float energy = smoothstep(0.2, 0.85, n1 * 0.65 + n2 * 0.45);
        float ring = smoothstep(0.07, 0.0, abs(r - 0.52 - sin(uTime * 1.3 + ang * 3.0) * 0.03));
        float innerCore = exp(-r * 2.8);

        vec3 deepVoid = vec3(0.04, 0.11, 0.08);
        vec3 jade = vec3(0.11, 0.54, 0.36);
        vec3 mist = vec3(0.45, 0.94, 0.72);
        vec3 gold = vec3(0.98, 0.88, 0.45);

        vec3 col = mix(deepVoid, jade, energy);
        col = mix(col, mist, pow(energy, 2.2) * 0.85 + ring * 0.75);
        col = mix(col, gold, innerCore * 0.7 + ring * 0.35);

        float edgeFade = smoothstep(0.98, 0.28, r);
        float alpha = clamp(0.62 + energy * 0.34 + ring * 0.4, 0.0, 0.96) * max(edgeFade, 0.72);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function addCanopyCluster(
  parent: THREE.Object3D,
  center: THREE.Vector3,
  radius: number,
  mats: THREE.Material[],
  seed: number,
) {
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const puffGeo = new THREE.DodecahedronGeometry(1, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rnd() * 0.45;
    const dist = radius * (0.25 + rnd() * 0.55);
    const m = new THREE.Mesh(puffGeo, mats[i % mats.length]);
    const sx = radius * (0.48 + rnd() * 0.28);
    const sy = radius * (0.34 + rnd() * 0.22);
    const sz = radius * (0.48 + rnd() * 0.26);
    m.scale.set(sx, sy, sz);
    m.position.set(
      center.x + Math.cos(a) * dist,
      center.y + (rnd() - 0.35) * radius * 0.52,
      center.z + Math.sin(a) * dist,
    );
    m.rotation.set(rnd() * 0.5, rnd() * Math.PI, rnd() * 0.4);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
  }
}

/**
 * Builds an AAA monumental woodland sanctuary gate north of Jerez de la Frontera
 * leading into El Bosque Perdido: sculpted pointed ashlar arch with individual
 * voussoirs, living guardian trees entwining the masonry, animated FBM shader
 * portal vortex, rune forecourt plaza, stone fire braziers, hanging wrought-iron
 * lanterns, drifting mist sprites, directional Área Sur signpost, and full
 * click/tap hitProxy support.
 */
export function buildLostForestEntrance3D(anisotropy = 8): LostForestEntranceBundle {
  const group = new THREE.Group();
  const circleColliders: BiomeColliderCircle[] = [];
  const hitProxies: THREE.Mesh[] = [];
  const rt = getRealismTextures(anisotropy);
  const ashlar = makeCarvedAshlarTex(anisotropy);

  const archX = LOST_FOREST_ENTRANCE_SPOT.x; // -2240
  const archY = LOST_FOREST_ENTRANCE_SPOT.y; // -415
  const baseY = getTerrainHeight(archX, archY);

  // Materials
  const stoneMat = new THREE.MeshStandardMaterial({
    map: ashlar.map,
    bumpMap: ashlar.bumpMap,
    bumpScale: 0.22,
    color: 0x9aa392,
    roughness: 0.9,
    metalness: 0.04,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    map: rt.rockAlbedo,
    bumpMap: rt.rockBump,
    bumpScale: 0.16,
    color: 0x4b5449,
    roughness: 0.92,
    metalness: 0.06,
  });

  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x366434,
    roughness: 0.96,
    metalness: 0.0,
  });

  const barkMat = new THREE.MeshStandardMaterial({
    map: rt.barkAlbedo,
    bumpMap: rt.barkBump,
    bumpScale: 0.2,
    color: 0x423325,
    roughness: 0.94,
    metalness: 0.02,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f32,
    roughness: 0.48,
    metalness: 0.78,
  });

  const runeMat = new THREE.MeshStandardMaterial({
    map: makeRuneTabletTex(anisotropy),
    emissive: new THREE.Color(0x34d399),
    emissiveIntensity: 0.85,
    roughness: 0.55,
    metalness: 0.2,
  });

  const foliageMats = [
    new THREE.MeshStandardMaterial({ color: 0x245633, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x2e6f3d, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0x1e4a31, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x3b7d48, roughness: 0.84 }),
  ];

  const trailMat = new THREE.MeshStandardMaterial({
    map: makeTrailTex(anisotropy),
    roughness: 0.95,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const glowSpriteTex = makeSoftGlowTex(
    'rgba(236, 253, 245, 1)',
    'rgba(110, 231, 183, 0.55)',
    'rgba(16, 185, 129, 0)',
  );
  const mistSpriteTex = makeSoftGlowTex(
    'rgba(182, 244, 214, 0.42)',
    'rgba(52, 134, 96, 0.18)',
    'rgba(16, 48, 34, 0)',
  );
  const emberSpriteTex = makeSoftGlowTex(
    'rgba(255, 245, 180, 1)',
    'rgba(249, 115, 22, 0.65)',
    'rgba(234, 88, 12, 0)',
  );

  // 1) Textured dirt-and-flagstone trail curving smoothly around Área Sur's west edge
  const trailPts = [
    new THREE.Vector2(-2505, -20),
    new THREE.Vector2(-2525, -145),
    new THREE.Vector2(-2475, -225),
    new THREE.Vector2(-2355, -268),
    new THREE.Vector2(-2240, -315),
    new THREE.Vector2(-2240, -395),
  ];
  const curve = new THREE.SplineCurve(trailPts);
  const segs = 38;
  const roadW = 5.4;
  const posArr: number[] = [];
  const uvArr: number[] = [];
  const idxArr: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const nx = -tan.y;
    const ny = tan.x;
    const h = getTerrainHeight(p.x, p.y) + 0.09;
    const lx = p.x + nx * (roadW / WORLD_SCALE) * 0.5;
    const ly = p.y + ny * (roadW / WORLD_SCALE) * 0.5;
    const rx = p.x - nx * (roadW / WORLD_SCALE) * 0.5;
    const ry = p.y - ny * (roadW / WORLD_SCALE) * 0.5;
    posArr.push(to3DX(lx), h, to3DZ(ly), to3DX(rx), h, to3DZ(ry));
    uvArr.push(0, t * 7, 1, t * 7);
    if (i < segs) {
      const a = i * 2;
      idxArr.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  trailGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  trailGeo.setIndex(idxArr);
  trailGeo.computeVertexNormals();
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.receiveShadow = true;
  group.add(trailMesh);

  // Subtle carved directional signpost beside Área Sur west trailhead so players find it immediately
  const signG = new THREE.Group();
  signG.position.set(to3DX(-2490), getTerrainHeight(-2490, -48), to3DZ(-48));
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.8, 7), barkMat);
  post.position.y = 1.9;
  post.castShadow = true;
  signG.add(post);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 1.1, 0.16),
    new THREE.MeshStandardMaterial({
      map: makeSignboardTex(anisotropy),
      emissive: new THREE.Color(0x164e34),
      emissiveIntensity: 0.45,
      roughness: 0.72,
    }),
  );
  board.position.set(0, 3.15, 0.12);
  board.rotation.y = 0.25;
  signG.add(board);
  const signLantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshBasicMaterial({ color: 0x6ee7b7 }),
  );
  signLantern.position.set(1.55, 2.55, 0.15);
  signG.add(signLantern);
  group.add(signG);

  // Waystone rune pillars lining the approach trail
  const waystoneCoords: [number, number][] = [
    [-2462, -210],
    [-2330, -252],
    [-2286, -320],
    [-2194, -320],
  ];
  for (let i = 0; i < waystoneCoords.length; i++) {
    const [wx, wy] = waystoneCoords[i];
    const wg = new THREE.Group();
    wg.position.set(to3DX(wx), getTerrainHeight(wx, wy), to3DZ(wy));
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 2.5 + (i % 2) * 0.55, 6), stoneMat);
    ob.position.y = 1.3;
    ob.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
    ob.castShadow = true;
    wg.add(ob);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x6ee7b7 }),
    );
    orb.position.y = 2.95 + (i % 2) * 0.45;
    wg.add(orb);
    group.add(wg);
  }

  // 1B) East Direct Route: exits straight NORTH from the first roundabout after leaving the sea (-1215, 970)
  //     and sweeps smoothly around the east/north of Jerez & Área Sur into El Bosque Perdido (-2240, -395)
  const eastFlameSprites: THREE.Sprite[] = [];
  const eastWispSprites: { sp: THREE.Sprite; base: THREE.Vector3; phase: number }[] = [];
  {
    const rbRoadX = -1215;
    const rbPlazaY = 0.49;
    const roadTexSet = getAsphaltRoadTextures(anisotropy);
    const apronMap = roadTexSet.apronAlbedo.clone();
    apronMap.colorSpace = THREE.SRGBColorSpace;
    apronMap.repeat.set(1.5, 3.0);
    apronMap.anisotropy = anisotropy;
    apronMap.needsUpdate = true;
    const apronBump = roadTexSet.bump.clone();
    apronBump.repeat.set(1.5, 3.0);
    apronBump.anisotropy = anisotropy;
    apronBump.needsUpdate = true;

    const apronMat = new THREE.MeshStandardMaterial({
      color: 0xd0d4dc,
      map: apronMap,
      bumpMap: apronBump,
      bumpScale: 0.08,
      roughness: 0.84,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const apronCurbMat = new THREE.MeshStandardMaterial({
      color: 0xc2beb6,
      map: rt.ashlarAlbedo,
      bumpMap: rt.ashlarBump,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.02,
    });
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });

    // Paved asphalt transition neck leaving the open north mouth of the (-1215, 970) roundabout
    const apronStartY = 900;
    const apronEndY = 768;
    const apronLen = (apronStartY - apronEndY) * WORLD_SCALE;
    const apronMidZ = to3DZ((apronStartY + apronEndY) * 0.5);
    const apronCenterX = to3DX(rbRoadX);

    const apronBed = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.28, apronLen + 1.2), darkTrimMat);
    apronBed.position.set(apronCenterX, rbPlazaY - 0.16, apronMidZ);
    const apronTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, apronLen + 1.4), apronMat);
    apronTop.position.set(apronCenterX, rbPlazaY - 0.015, apronMidZ);
    apronTop.receiveShadow = true;
    group.add(apronBed, apronTop);

    // Granite curbs, white edge stripes & center lane dashes matching the undersea exit boulevard
    for (const side of [-1, 1] as const) {
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, apronLen + 0.4), apronCurbMat);
      kerb.position.set(apronCenterX + side * 2.94, rbPlazaY + 0.02, apronMidZ);
      group.add(kerb);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, apronLen + 0.6), whiteLineMat);
      edge.position.set(apronCenterX + side * 2.45, rbPlazaY + 0.032, apronMidZ);
      group.add(edge);
    }
    for (let dz = -apronLen * 0.42; dz <= apronLen * 0.42; dz += 1.65) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.85), whiteLineMat);
      dash.position.set(apronCenterX, rbPlazaY + 0.032, apronMidZ + dz);
      group.add(dash);
    }

    // Continuous cobblestone-and-earth woodland trail curving seamlessly straight into the rune plaza
    const eastTrailPts = [
      new THREE.Vector2(-1215, 780),
      new THREE.Vector2(-1215, 620),
      new THREE.Vector2(-1215, 380),
      new THREE.Vector2(-1222, 130),
      new THREE.Vector2(-1285, -85),
      new THREE.Vector2(-1465, -198),
      new THREE.Vector2(-1725, -242),
      new THREE.Vector2(-1995, -274),
      new THREE.Vector2(-2185, -318),
      new THREE.Vector2(-2240, -395),
    ];
    const eastCurve = new THREE.SplineCurve(eastTrailPts);
    const eastSegs = 90;
    const eastRoadW = 5.6;
    const ePos: number[] = [];
    const eUv: number[] = [];
    const eIdx: number[] = [];
    for (let i = 0; i <= eastSegs; i++) {
      const t = i / eastSegs;
      const p = eastCurve.getPoint(t);
      const tan = eastCurve.getTangent(t);
      const nx = -tan.y;
      const ny = tan.x;
      // Blend smoothly from the roundabout apron height down onto the natural coastal plain terrain
      const rawH = getTerrainHeight(p.x, p.y) + 0.095;
      const blendT = Math.min(1, t / 0.06);
      const h = (rbPlazaY + 0.025) * (1 - blendT) + rawH * blendT;
      const halfSpan = (eastRoadW / WORLD_SCALE) * 0.5;
      ePos.push(
        to3DX(p.x + nx * halfSpan),
        h,
        to3DZ(p.y + ny * halfSpan),
        to3DX(p.x - nx * halfSpan),
        h,
        to3DZ(p.y - ny * halfSpan),
      );
      eUv.push(0, t * 22, 1, t * 22);
      if (i < eastSegs) {
        const a = i * 2;
        eIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const eastTrailGeo = new THREE.BufferGeometry();
    eastTrailGeo.setAttribute('position', new THREE.Float32BufferAttribute(ePos, 3));
    eastTrailGeo.setAttribute('uv', new THREE.Float32BufferAttribute(eUv, 2));
    eastTrailGeo.setIndex(eIdx);
    eastTrailGeo.computeVertexNormals();
    const eastTrailMesh = new THREE.Mesh(eastTrailGeo, trailMat);
    eastTrailMesh.receiveShadow = true;
    group.add(eastTrailMesh);

    // Carved emerald directional signpost right at the north exit of the first roundabout after leaving the sea
    const eastSignG = new THREE.Group();
    eastSignG.position.set(to3DX(-1168), getTerrainHeight(-1168, 868), to3DZ(868));
    const ePost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.8, 7), barkMat);
    ePost.position.y = 1.9;
    ePost.castShadow = true;
    eastSignG.add(ePost);
    const eBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 1.15, 0.16),
      new THREE.MeshStandardMaterial({
        map: makeSignboardTex(anisotropy, 'Desde la Rotonda · Ruta Este'),
        emissive: new THREE.Color(0x164e34),
        emissiveIntensity: 0.5,
        roughness: 0.72,
      }),
    );
    eBoard.position.set(0, 3.15, 0.12);
    eBoard.rotation.y = -0.35;
    eastSignG.add(eBoard);
    const eSignLantern = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({ color: 0x6ee7b7 }),
    );
    eSignLantern.position.set(-1.62, 2.55, 0.15);
    eastSignG.add(eSignLantern);
    group.add(eastSignG);

    // Twin stone fire braziers marking the threshold where coastal asphalt enters the forest trail
    for (const side of [-1, 1] as const) {
      const bx = rbRoadX + side * 48;
      const by = 772;
      const bg = new THREE.Group();
      bg.position.set(to3DX(bx), getTerrainHeight(bx, by), to3DZ(by));
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.78, 1.55, 8), darkTrimMat);
      ped.position.y = 0.78;
      ped.castShadow = true;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.48, 0.52, 8), ironMat);
      bowl.position.y = 1.72;
      const coal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 0.6, 0.2, 8),
        new THREE.MeshBasicMaterial({ color: 0xf97316 }),
      );
      coal.position.y = 1.9;
      const flame = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: emberSpriteTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      flame.position.y = 2.65;
      flame.scale.set(1.9, 2.4, 1);
      bg.add(ped, bowl, coal, flame);
      group.add(bg);
      eastFlameSprites.push(flame);
      circleColliders.push({ cx: bx, cy: by, r: 10 });
    }

    // Symmetrical waystone rune pillars, emerald firefly wisps & mossy boulders lining the east route
    const eastWaystoneTs = [0.10, 0.22, 0.34, 0.46, 0.58, 0.70, 0.82, 0.92];
    const eastRockGeo = getStratifiedRockGeometry(2, 'crag');
    const eastTreeSpecs: { x: number; y: number; r: number; kind: 'cork' | 'olive' }[] = [];
    for (let i = 0; i < eastWaystoneTs.length; i++) {
      const t = eastWaystoneTs[i];
      const p = eastCurve.getPoint(t);
      const tan = eastCurve.getTangent(t);
      const nx = -tan.y;
      const ny = tan.x;
      const side = i % 2 === 0 ? 1 : -1;
      const wx = p.x + nx * side * 58;
      const wy = p.y + ny * side * 58;

      const wg = new THREE.Group();
      wg.position.set(to3DX(wx), getTerrainHeight(wx, wy), to3DZ(wy));
      const ob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.52, 2.55 + (i % 2) * 0.5, 6),
        stoneMat,
      );
      ob.position.y = 1.3;
      ob.rotation.z = side * 0.06;
      ob.castShadow = true;
      wg.add(ob);
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.21, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x6ee7b7 }),
      );
      orb.position.y = 2.95 + (i % 2) * 0.45;
      wg.add(orb);
      group.add(wg);

      // Soft emerald wisp hovering above each waystone orb
      const wBase = new THREE.Vector3(
        to3DX(wx),
        getTerrainHeight(wx, wy) + 3.45 + (i % 2) * 0.45,
        to3DZ(wy),
      );
      const wsp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowSpriteTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.72,
        }),
      );
      wsp.position.copy(wBase);
      wsp.scale.set(0.95, 0.95, 1);
      group.add(wsp);
      eastWispSprites.push({ sp: wsp, base: wBase, phase: i * 1.15 });

      // Flanking mossy boulders & oak/cork guardian trees safely outside the road margin
      const rx = p.x - nx * side * 66;
      const ry = p.y - ny * side * 66;
      const rm = new THREE.Mesh(eastRockGeo, darkTrimMat);
      rm.position.set(to3DX(rx), getTerrainHeight(rx, ry) + 0.14, to3DZ(ry));
      const rs = 0.85 + (i % 3) * 0.28;
      rm.scale.set(rs, rs * 0.9, rs);
      rm.rotation.y = i * 1.3;
      rm.castShadow = true;
      rm.receiveShadow = true;
      group.add(rm);

      // Only place roadside trees where clearly clear of Jerez buildings (x > -1310 or y < -70)
      for (const tSide of [-1, 1] as const) {
        const tx = p.x + nx * tSide * 86;
        const ty = p.y + ny * tSide * 86;
        if (tx < -1305 && ty > -65) continue;
        if (tx > -1075) continue; // Keep ocean dunes completely clear
        eastTreeSpecs.push({
          x: tx,
          y: ty,
          r: 14 + (i % 3) * 3,
          kind: (i + (tSide > 0 ? 1 : 0)) % 2 === 0 ? 'cork' : 'olive',
        });
      }
    }
    if (eastTreeSpecs.length > 0) {
      const eastTreeBundle = createRealisticTreeGroup(
        eastTreeSpecs,
        getTerrainHeight,
        to3DX,
        to3DZ,
        anisotropy,
      );
      group.add(eastTreeBundle.group);
    }
  }

  // 2) Monumental Ancient Sanctuary Gate at (-2240, -415)
  const arch = new THREE.Group();
  arch.position.set(to3DX(archX), baseY, to3DZ(archY));

  // Circular carved compass rune forecourt plaza
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(8.8, 9.4, 0.36, 28),
    new THREE.MeshStandardMaterial({
      map: makeRunePlazaTex(anisotropy),
      emissive: new THREE.Color(0x1f6e49),
      emissiveIntensity: 0.32,
      roughness: 0.86,
      metalness: 0.08,
    }),
  );
  plaza.position.set(0, 0.14, 3.8);
  plaza.receiveShadow = true;
  arch.add(plaza);

  // 3 stepped stone stairs rising into the gate threshold
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(11.6 - s * 0.9, 0.32, 4.4 - s * 1.1),
      darkTrimMat,
    );
    step.position.set(0, 0.28 + s * 0.28, 1.35 - s * 0.42);
    step.receiveShadow = true;
    step.castShadow = true;
    arch.add(step);
  }

  // Twin sculpted multi-tier buttress piers + side wing walls
  for (const side of [-1, 1] as const) {
    // Broad stepped plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 3.8), darkTrimMat);
    plinth.position.set(side * 5.6, 0.7, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    arch.add(plinth);

    const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 3.4), stoneMat);
    plinthCap.position.set(side * 5.6, 1.62, 0);
    plinthCap.castShadow = true;
    arch.add(plinthCap);

    // Fluted main masonry tower shaft
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.7, 7.6, 2.8), stoneMat);
    shaft.position.set(side * 5.6, 5.6, 0);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    arch.add(shaft);

    // Outer stepped stone buttress
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.8, 2.1), darkTrimMat);
    buttress.position.set(side * 7.2, 3.4, 0.25);
    buttress.rotation.z = side * -0.1;
    buttress.castShadow = true;
    arch.add(buttress);

    // Forged iron structural bands wrapping pier
    for (const by of [3.2, 6.2, 8.8]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.22, 3.02), ironMat);
      band.position.set(side * 5.6, by, 0);
      arch.add(band);
    }

    // Glowing carved rune tablet inlaid on front face of each pier
    const tablet = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.9, 0.22), runeMat);
    tablet.position.set(side * 5.6, 5.3, 1.42);
    arch.add(tablet);

    // Moulded stone capital cornice
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.85, 3.35), darkTrimMat);
    cap.position.set(side * 5.6, 9.7, 0);
    cap.castShadow = true;
    arch.add(cap);

    //Moss cushions resting on ledges
    const mossPad = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), mossMat);
    mossPad.scale.set(1.3, 0.35, 1.1);
    mossPad.position.set(side * 5.8, 10.22, 0.4);
    arch.add(mossPad);

    // Ruined curved flanking wing walls framing the forecourt
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.9, 1.4), stoneMat);
    wing.position.set(side * 8.8, 1.4, 1.2);
    wing.rotation.y = side * -0.45;
    wing.castShadow = true;
    wing.receiveShadow = true;
    arch.add(wing);

    const wingTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.2), darkTrimMat);
    wingTop.position.set(side * 7.8, 3.1, 0.7);
    wingTop.rotation.y = side * -0.45;
    arch.add(wingTop);

    // Carved stone fire brazier flanking the entrance steps
    const brazierPed = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.86, 1.65, 8), darkTrimMat);
    brazierPed.position.set(side * 4.4, 0.95, 5.4);
    brazierPed.castShadow = true;
    arch.add(brazierPed);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.56, 0.62, 8), ironMat);
    bowl.position.set(side * 4.4, 1.98, 5.4);
    arch.add(bowl);
    const coal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.72, 0.24, 8),
      new THREE.MeshBasicMaterial({ color: 0xf97316 }),
    );
    coal.position.set(side * 4.4, 2.18, 5.4);
    arch.add(coal);

    // Hanging forged-iron lantern on curved bracket beneath arch shoulder
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.16, 0.16), ironMat);
    bracket.position.set(side * 3.85, 8.85, 0.75);
    arch.add(bracket);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 6), ironMat);
    chain.position.set(side * 3.25, 8.12, 0.75);
    arch.add(chain);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.36, 6), ironMat);
    lCap.position.set(side * 3.25, 7.36, 0.75);
    arch.add(lCap);
    const lGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.62, 6),
      new THREE.MeshBasicMaterial({ color: 0xa7f3d0 }),
    );
    lGlass.position.set(side * 3.25, 6.96, 0.75);
    arch.add(lGlass);
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.2, 0.24, 6), ironMat);
    lBase.position.set(side * 3.25, 6.56, 0.75);
    arch.add(lBase);

    // Twin Colossal Living Guardian Trees entwining both stone piers
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 8.4, 0.0, -0.4),
      new THREE.Vector3(side * 6.9, 3.0, 0.4),
      new THREE.Vector3(side * 6.2, 6.8, -0.2),
      new THREE.Vector3(side * 4.9, 10.6, 0.1),
      new THREE.Vector3(side * 2.2, 13.4, 0.2),
      new THREE.Vector3(side * 0.2, 14.3, 0.0),
    ]);
    const mainTrunk = new THREE.Mesh(
      new THREE.TubeGeometry(trunkCurve, 28, 0.68, 8, false),
      barkMat,
    );
    mainTrunk.castShadow = true;
    arch.add(mainTrunk);

    // Secondary coiling root wrapping right over the masonry front
    const coilRoot = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 7.8, 0.0, 2.8),
      new THREE.Vector3(side * 6.5, 1.4, 1.8),
      new THREE.Vector3(side * 5.2, 4.2, 1.35),
      new THREE.Vector3(side * 4.5, 8.2, 1.05),
      new THREE.Vector3(side * 2.8, 11.4, 0.65),
    ]);
    const coilMesh = new THREE.Mesh(
      new THREE.TubeGeometry(coilRoot, 22, 0.34, 7, false),
      barkMat,
    );
    coilMesh.castShadow = true;
    arch.add(coilMesh);

    // Sprawling side bough holding lush canopy crown
    const boughCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 6.1, 8.4, -0.3),
      new THREE.Vector3(side * 8.8, 10.9, -0.8),
      new THREE.Vector3(side * 10.6, 12.2, 0.4),
    ]);
    const bough = new THREE.Mesh(
      new THREE.TubeGeometry(boughCurve, 14, 0.36, 7, false),
      barkMat,
    );
    bough.castShadow = true;
    arch.add(bough);

    addCanopyCluster(
      arch,
      new THREE.Vector3(side * 6.6, 13.0, -0.2),
      3.8,
      foliageMats,
      side === -1 ? 412 : 981,
    );
    addCanopyCluster(
      arch,
      new THREE.Vector3(side * 10.2, 12.4, 0.3),
      2.8,
      foliageMats,
      side === -1 ? 523 : 741,
    );

    // Small outer pillar-only collider so center archway stays 100% open & wide!
    circleColliders.push({
      cx: archX + side * (5.8 / WORLD_SCALE),
      cy: archY,
      r: 17,
    });
  }

  // Central overarching canopy crowning the cathedral gate
  addCanopyCluster(arch, new THREE.Vector3(0, 15.6, -0.8), 4.2, foliageMats, 777);

  // Individually sculpted stone voussoirs forming a pointed Gothic/Druidic archway
  const vCount = 15;
  for (let i = 0; i < vCount; i++) {
    const t = i / (vCount - 1); // 0..1 from left springer to right springer
    const sideShift = (t - 0.5) * 2; // -1..1
    const absS = Math.abs(sideShift);
    // Pointed arch equation
    const ax = sideShift * 4.55;
    const ay = 9.0 + (1 - Math.pow(absS, 1.45)) * 3.85;
    const slope = -Math.sign(sideShift) * Math.pow(absS, 0.45) * 0.92;
    const isKeystone = i === Math.floor(vCount / 2);

    const block = new THREE.Mesh(
      new THREE.BoxGeometry(isKeystone ? 1.5 : 1.05, isKeystone ? 2.2 : 1.48, isKeystone ? 2.55 : 2.15),
      isKeystone ? runeMat : i % 2 === 0 ? stoneMat : darkTrimMat,
    );
    block.position.set(ax, ay, 0);
    block.rotation.z = slope * 0.65;
    block.castShadow = true;
    block.receiveShadow = true;
    arch.add(block);
  }

  // Floating luminous relic diamond above the keystone crest
  const keystoneGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.95, 0),
    new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      emissive: new THREE.Color(0x34d399),
      emissiveIntensity: 1.4,
      roughness: 0.18,
      metalness: 0.45,
    }),
  );
  keystoneGem.position.set(0, 14.5, 0.85);
  arch.add(keystoneGem);

  // Hanging ivy vines swaying gently below the pointed arch
  const vines: THREE.Mesh[] = [];
  const vineMat = new THREE.MeshStandardMaterial({ color: 0x2f6d3d, roughness: 0.9 });
  const vineXs = [-3.6, -2.5, -1.6, 1.6, 2.5, 3.6];
  for (let i = 0; i < vineXs.length; i++) {
    const vx = vineXs[i];
    const len = 1.8 + (i % 3) * 0.85;
    const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, len, 5), vineMat);
    const baseH = 9.0 + (1 - Math.pow(Math.abs(vx) / 4.55, 1.45)) * 3.85 - 0.65;
    vine.position.set(vx, baseH - len * 0.5, 0.92);
    arch.add(vine);
    vines.push(vine);
  }

  // Volumetric Animated Shader Portal Vortex filling exact pointed-arch opening
  const portalShape = new THREE.Shape();
  portalShape.moveTo(-4.3, 0.0);
  portalShape.lineTo(-4.3, 8.85);
  portalShape.quadraticCurveTo(-4.0, 11.4, 0, 12.65);
  portalShape.quadraticCurveTo(4.0, 11.4, 4.3, 8.85);
  portalShape.lineTo(4.3, 0.0);
  portalShape.closePath();
  const portalGeo = new THREE.ShapeGeometry(portalShape, 24);
  // Normalize UVs to 0..1 across shape bbox
  const uvAttr = portalGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uvAttr.count; i++) {
    const ux = (uvAttr.getX(i) + 4.3) / 8.6;
    const uy = uvAttr.getY(i) / 12.65;
    uvAttr.setXY(i, ux, uy);
  }
  const portalMat = createPortalShaderMaterial();
  const portalMesh = new THREE.Mesh(portalGeo, portalMat);
  portalMesh.position.set(0, 0.4, -0.35);
  arch.add(portalMesh);

  // Dark deep-forest alcove backdrop behind portal for rich contrast from all angles
  const backMat = new THREE.MeshBasicMaterial({ color: 0x091610, side: THREE.DoubleSide });
  const backCurtain = new THREE.Mesh(portalGeo, backMat);
  backCurtain.position.set(0, 0.4, -1.1);
  arch.add(backCurtain);

  // Soft swirling ground mist sprites drifting out of the portal onto the steps
  const mistSprites: { sp: THREE.Sprite; baseX: number; baseY: number; phase: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mistSpriteTex,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      }),
    );
    const bx = (i - 3.5) * 1.9;
    const by = 1.1 + (i % 3) * 0.7;
    sp.position.set(bx, by, 1.4 + (i % 2) * 1.8);
    sp.scale.set(7.5, 4.2, 1);
    arch.add(sp);
    mistSprites.push({ sp, baseX: bx, baseY: by, phase: i * 1.3 });
  }

  // Soft glowing firefly sprites + brazier flame sprites
  const flameSprites: THREE.Sprite[] = [];
  for (const side of [-1, 1] as const) {
    const flame = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: emberSpriteTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    flame.position.set(side * 4.4, 3.1, 5.4);
    flame.scale.set(2.2, 2.8, 1);
    arch.add(flame);
    flameSprites.push(flame);
  }

  const wispSprites: { sp: THREE.Sprite; base: THREE.Vector3; phase: number }[] = [];
  for (let i = 0; i < 18; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSpriteTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.85,
      }),
    );
    const base = new THREE.Vector3(
      (Math.random() - 0.5) * 15,
      1.6 + Math.random() * 10.5,
      0.5 + (Math.random() - 0.3) * 7.5,
    );
    sp.position.copy(base);
    const sz = 0.72 + Math.random() * 0.55;
    sp.scale.set(sz, sz, 1);
    arch.add(sp);
    wispSprites.push({ sp, base, phase: Math.random() * Math.PI * 2 });
  }

  // Lighting
  const portalLight = new THREE.PointLight(0x6ee7b7, 3.2, 24, 1.6);
  portalLight.position.set(0, 6.2, 2.5);
  arch.add(portalLight);

  const brazierLight = new THREE.PointLight(0xfbbf24, 2.0, 18, 1.8);
  brazierLight.position.set(0, 3.4, 6.4);
  arch.add(brazierLight);

  // Floating entrance sign above canopy
  const label = createLabelSprite('EL BOSQUE PERDIDO', {
    subText: 'Toca el portal o pulsa [E]',
    bg: 'rgba(10, 26, 18, 0.9)',
    border: 'rgba(110, 231, 183, 0.78)',
    color: '#ecfdf5',
    scale: 0.052,
  });
  label.position.set(0, 19.6, 0.5);
  arch.add(label);

  // Generous invisible click/tap hitProxy on layer 1 so tapping anywhere on the gate enters!
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(15.5, 16.5, 11.5),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.set(0, 8.2, 2.0);
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'lost_forest' };
  arch.add(hitProxy);
  hitProxies.push(hitProxy);

  group.add(arch);

  // 3) Dense ancient forest backdrop & boulders hugging the sanctuary north edge
  const treeCoords: [number, number, number, 'pine' | 'oak'][] = [
    [-2330, -340, 1.15, 'oak'],
    [-2150, -335, 1.1, 'oak'],
    [-2395, -400, 1.5, 'pine'],
    [-2085, -395, 1.45, 'pine'],
    [-2455, -455, 1.7, 'oak'],
    [-2025, -450, 1.65, 'oak'],
    [-2320, -468, 1.9, 'pine'],
    [-2160, -470, 1.85, 'pine'],
    [-2285, -520, 2.1, 'oak'],
    [-2195, -525, 2.15, 'pine'],
    [-2385, -530, 1.95, 'pine'],
    [-2095, -530, 2.0, 'oak'],
    [-2545, -295, 1.25, 'oak'],
    [-2495, -245, 0.95, 'oak'],
  ];
  const treeSpecs = treeCoords.map(([tx, ty, scale, kind]) => ({
    x: tx,
    y: ty,
    r: 14 * scale,
    kind: (kind === 'pine' ? 'cork' : 'olive') as 'cork' | 'olive',
  }));
  const treeBundle = createRealisticTreeGroup(
    treeSpecs,
    getTerrainHeight,
    to3DX,
    to3DZ,
    anisotropy,
  );
  group.add(treeBundle.group);

  // Stratified mossy crag boulders flanking approach
  const rockGeo = getStratifiedRockGeometry(2, 'crag');
  const rockSpots: [number, number, number][] = [
    [-2315, -365, 1.35],
    [-2165, -360, 1.3],
    [-2300, -412, 1.65],
    [-2180, -412, 1.6],
    [-2435, -278, 0.95],
    [-2335, -238, 0.88],
  ];
  for (let i = 0; i < rockSpots.length; i++) {
    const [rx, ry, s] = rockSpots[i];
    const rm = new THREE.Mesh(rockGeo, darkTrimMat);
    rm.position.set(to3DX(rx), getTerrainHeight(rx, ry) + 0.15, to3DZ(ry));
    rm.scale.set(s, s * 0.95, s);
    rm.rotation.y = i * 1.1;
    rm.castShadow = true;
    rm.receiveShadow = true;
    group.add(rm);
  }

  const animate = (elapsed: number) => {
    portalMat.uniforms.uTime.value = elapsed;
    keystoneGem.rotation.y = elapsed * 0.95;
    keystoneGem.position.y = 14.5 + Math.sin(elapsed * 2.1) * 0.25;
    portalLight.intensity = 2.9 + Math.sin(elapsed * 2.4) * 0.55;
    brazierLight.intensity = 1.85 + Math.sin(elapsed * 6.5) * 0.35 + Math.cos(elapsed * 4.1) * 0.2;

    for (let i = 0; i < vines.length; i++) {
      vines[i].rotation.z = Math.sin(elapsed * 1.4 + i * 0.8) * 0.06;
    }
    for (let i = 0; i < mistSprites.length; i++) {
      const m = mistSprites[i];
      m.sp.position.x = m.baseX + Math.sin(elapsed * 0.45 + m.phase) * 1.15;
      m.sp.position.y = m.baseY + Math.cos(elapsed * 0.6 + m.phase) * 0.28;
    }
    for (let i = 0; i < flameSprites.length; i++) {
      const fl = flameSprites[i];
      const f = 1 + Math.sin(elapsed * 9.5 + i * 2.1) * 0.12;
      fl.scale.set(2.1 * f, 2.75 * (1 + Math.cos(elapsed * 11.2 + i) * 0.15), 1);
    }
    for (let i = 0; i < eastFlameSprites.length; i++) {
      const fl = eastFlameSprites[i];
      const f = 1 + Math.sin(elapsed * 9.1 + i * 2.6) * 0.13;
      fl.scale.set(1.9 * f, 2.4 * (1 + Math.cos(elapsed * 10.6 + i) * 0.16), 1);
    }
    for (let i = 0; i < wispSprites.length; i++) {
      const w = wispSprites[i];
      w.sp.position.x = w.base.x + Math.sin(elapsed * 0.85 + w.phase) * 0.85;
      w.sp.position.y = w.base.y + Math.sin(elapsed * 1.2 + w.phase * 1.3) * 0.55;
      w.sp.position.z = w.base.z + Math.cos(elapsed * 0.7 + w.phase) * 0.65;
    }
    for (let i = 0; i < eastWispSprites.length; i++) {
      const w = eastWispSprites[i];
      w.sp.position.x = w.base.x + Math.sin(elapsed * 0.75 + w.phase) * 0.45;
      w.sp.position.y = w.base.y + Math.sin(elapsed * 1.35 + w.phase) * 0.35;
      w.sp.position.z = w.base.z + Math.cos(elapsed * 0.65 + w.phase) * 0.45;
    }
  };

  return { group, circleColliders, hitProxies, animate };
}
