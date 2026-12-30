import * as THREE from 'three';
import {
  WORLD_SCALE,
  to3DX,
  to3DZ,
  getTerrainHeight,
  createCar3D,
} from './alcalaModels3D.ts';
import type { BiomeColliderCircle } from './alcalaBiomes3D.ts';
import { createLabelSprite, createLampGroundPoolTexture, type ProceduralTextures } from './threeShared.ts';
import {
  getRealismTextures,
  createRealisticTreeGroup,
  createHyperRealFountainGroup,
  createHyperRealFootballStadiumGroup,
} from './alcalaRealism3D.ts';
import type { ZoneId } from '../shared/constants.ts';
import type { CarBodyStyle } from '../shared/types.ts';
import type { WorldLightingState } from '../shared/worldTime.ts';

export const JEREZ_BOUNDS = {
  minX: -3320,
  maxX: -1340,
  minY: -60,
  maxY: 1895,
  groundY: 0.49,
} as const;

export const JEREZ_LANDMARKS: Array<{
  id: string;
  name: string;
  zone: ZoneId;
  x: number;
  y: number;
  humor: string;
}> = [
  {
    id: 'jerez-catedral',
    name: 'Catedral de Jerez',
    zone: 'zona-natural',
    x: -2440,
    y: 648,
    humor:
      'Majestuosa catedral de San Salvador en piedra ostionera dorada, con su gran cúpula octogonal sobre tambor, fachada barroca y torre campanario exenta.',
  },
  {
    id: 'jerez-plaza-arenal',
    name: 'Plaza del Arenal',
    zone: 'zona-natural',
    x: -2240,
    y: 970,
    humor:
      'Corazón monumental de Jerez de la Frontera: monumento ecuestre en bronce, fuentes gemelas iluminadas, palmeras, terrazas y edificios históricos alrededor.',
  },
  {
    id: 'jerez-gallo-azul',
    name: 'El Gallo Azul',
    zone: 'zona-natural',
    x: -1961,
    y: 752,
    humor:
      'Emblemático edificio circular de Aníbal González en plena calle comercial, con soportales arqueados, balcones de azulejo y veleta dorada.',
  },
  {
    id: 'jerez-bodegas',
    name: 'Bodegas de Jerez',
    zone: 'zona-natural',
    x: -2840,
    y: 715,
    humor:
      'Tradicionales cascos de bodega encalados con cubierta de teja árabe, patios empedrados con emparrados y botas centenarias de fino y oloroso.',
  },
  {
    id: 'jerez-area-sur',
    name: 'Centro Comercial Área Sur',
    zone: 'zona-natural',
    x: -2240,
    y: 52,
    humor:
      'Gran complejo comercial de uso público con galerías acristaladas, tiendas, restauración y amplio aparcamiento.',
  },
  {
    id: 'jerez-musica',
    name: 'Pasos al Ritmo',
    zone: 'zona-natural',
    x: -1690,
    y: 646,
    humor:
      'Sala musical moderna de La Granja. Acércate a su entrada iluminada para jugar a Pasos al Ritmo.',
  },
  {
    id: 'jerez-gasolinera',
    name: 'Estación de Servicio Jerez 24H',
    zone: 'zona-natural',
    x: -1690,
    y: 845,
    humor:
      'Gasolinera pública 24 horas en el acceso principal desde el Túnel Submarino.',
  },
];

export const JEREZ_BUILDING_ROOF_HEIGHTS: Record<string, number> = {
  'jerez-torre-altillo': 18.2,
  'jerez-edificio-mopu': 24.4,
  'jerez-torre-pozoalbero': 16.7,
  'jerez-residencial-montealto': 13.7,
  'jerez-bloque-icovesa': 18.2,
  'jerez-edificio-chicle': 26.2,
  'jerez-torre-la-plata': 16.7,
  'jerez-bloque-picaduenas': 19.7,
  'jerez-edificio-chapin': 12.2,
  'jerez-oficinas-la-granja': 12.1,
  'jerez-bloque-el-peliron': 12.2,
  'jerez-residencial-las-delicias': 13.7,
  'jerez-casa-calle-larga': 7.8,
  'jerez-edificio-santo-domingo': 7.8,
  'jerez-casa-barriada-espana': 9.3,
  'jerez-casa-la-vid': 7.8,
  'jerez-palacete-san-telmo': 7.8,
  'jerez-edificio-la-constancia': 7.8,
  'jerez-edificio-el-retiro': 9.3,
  'jerez-casa-los-naranjos': 7.8,
  'jerez-bloque-la-asuncion': 10.7,
  'jerez-casa-san-benito': 9.3,
  'jerez-bloque-la-marquesa': 12.2,
  'jerez-oficinas-princijerez': 12.1,
  'jerez-torre-torresblancas': 16.7,
  'jerez-edificio-federico-mayo': 22.6,
  'jerez-bloque-santo-tomas': 15.2,
  'jerez-bloque-vallesequillo': 13.7,
  'jerez-torre-el-almendral': 19.1,
  'jerez-residencial-las-torres': 15.2,
  'jerez-edificio-guadalcacin': 12.2,
  'jerez-casa-la-pita': 10.7,
};

export interface JerezCityBoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface JerezCityBundle {
  group: THREE.Group;
  circleColliders: BiomeColliderCircle[];
  boxColliders: JerezCityBoxCollider[];
  hitProxies: THREE.Mesh[];
  lampWorldCoords: Array<[number, number, number]>;
  dynamicObjects: THREE.Object3D[];
  applyDayNight: (lighting: WorldLightingState) => void;
  animate: (elapsed: number) => void;
}

// Verified road routes strictly on asphalt lanes curving smoothly around roundabouts
export const JEREZ_CAR_LOOPS: Array<{
  id: string;
  pts: [number, number][];
  laneOffset: number;
}> = [
  {
    id: 'jerez-outer-ring',
    pts: [
      [-1462, 970],
      [-1480, 922],
      [-1520, 905],
      [-1520, 460],
      [-2182, 460],
      [-2212, 412],
      [-2268, 412],
      [-2298, 460],
      [-3040, 460],
      [-3040, 912],
      [-3098, 945],
      [-3098, 995],
      [-3040, 1028],
      [-3040, 1480],
      [-2298, 1480],
      [-2268, 1528],
      [-2212, 1528],
      [-2182, 1480],
      [-1520, 1480],
      [-1520, 1035],
      [-1480, 1018],
    ],
    laneOffset: 7.5,
  },
  {
    id: 'jerez-arenal-ring',
    pts: [
      [-2055, 810],
      [-2425, 810],
      [-2425, 1130],
      [-2055, 1130],
    ],
    laneOffset: 6.2,
  },
  {
    id: 'jerez-east-connector',
    pts: [
      [-1272, 970],
      [-1462, 970],
      [-1485, 920],
      [-1520, 905],
      [-1520, 460],
      [-1860, 460],
      [-1860, 1480],
      [-1520, 1480],
      [-1520, 1035],
      [-1485, 1020],
      [-1462, 970],
    ],
    laneOffset: 6.8,
  },
  {
    id: 'jerez-west-loop',
    pts: [
      [-2640, 460],
      [-3040, 460],
      [-3040, 912],
      [-3098, 945],
      [-3098, 995],
      [-3040, 1028],
      [-3040, 1480],
      [-2640, 1480],
    ],
    laneOffset: 6.8,
  },
];

export const JEREZ_PEDESTRIANS: Array<{
  id: number;
  x: number;
  y: number;
  shirt: string;
  hat: 'none' | 'gorra' | 'sombrero' | 'bandana';
  seed: number;
  quotes: string[];
}> = [
  {
    id: 201,
    x: -2295,
    y: 945,
    shirt: '#b91c1c',
    hat: 'sombrero',
    seed: 12001,
    quotes: [
      '¡Qué preciosa está la Plaza del Arenal hoy!',
      'Una copita de fino junto a la fuente y a pasear.',
      'Por el túnel submarino se llega en nada a Alcalá.',
    ],
  },
  {
    id: 202,
    x: -2175,
    y: 1005,
    shirt: '#0284c7',
    hat: 'none',
    seed: 12002,
    quotes: [
      'Vamos a tomar café al Gallo Azul.',
      'La cúpula de la Catedral de Jerez se ve desde toda la avenida.',
      '¡Menuda ciudad ha quedado en la llanura!',
    ],
  },
  {
    id: 203,
    x: -2440,
    y: 742,
    shirt: '#d97706',
    hat: 'gorra',
    seed: 12003,
    quotes: [
      'Subir por la escalinata de la Catedral impone.',
      'La torre campanario en piedra ostionera es una maravilla.',
    ],
  },
  {
    id: 204,
    x: -2810,
    y: 875,
    shirt: '#7c2d12',
    hat: 'sombrero',
    seed: 12004,
    quotes: [
      'Aquí envejecen las mejores botas de oloroso de Jerez.',
      'Pasa al patio empedrado bajo el emparrado.',
    ],
  },
  {
    id: 205,
    x: -2180,
    y: 170,
    shirt: '#2563eb',
    hat: 'gorra',
    seed: 12005,
    quotes: [
      'En Área Sur siempre hay aparcamiento libre.',
      'Voy a entrar un momento a las tiendas del centro comercial.',
    ],
  },
  {
    id: 206,
    x: -1961,
    y: 822,
    shirt: '#059669',
    hat: 'none',
    seed: 12006,
    quotes: [
      'El Gallo Azul es el rincón más bonito de Calle Larga.',
      'A los turistas les encanta la cerámica y la veleta dorada.',
    ],
  },
  {
    id: 207,
    x: -1710,
    y: 1125,
    shirt: '#6d28d9',
    hat: 'bandana',
    seed: 12007,
    quotes: [
      'Menudo parque más tranquilo tenemos cerca del polideportivo.',
      'Después del partido nos vamos al Arenal.',
    ],
  },
  {
    id: 208,
    x: -1690,
    y: 895,
    shirt: '#ea580c',
    hat: 'gorra',
    seed: 12008,
    quotes: [
      'Repostando antes de cruzar el Túnel Submarino hacia Alcalá.',
      '¡La Avenida de la Constitución tiene un tráfico buenísimo!',
    ],
  },
];

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Metric UV Scaling Helpers (zero texture stretching across varying Box/Cyl sizes)
// ---------------------------------------------------------------------------
function scaleBoxUVs(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  tileU: number,
  tileV = tileU,
): THREE.BoxGeometry {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (ny > 0.5) {
      uv.setXY(i, (x + w * 0.5) / tileU, (z + d * 0.5) / tileV);
    } else if (nx > 0.5) {
      uv.setXY(i, (z + d * 0.5) / tileU, (y + h * 0.5) / tileV);
    } else {
      uv.setXY(i, (x + w * 0.5) / tileU, (y + h * 0.5) / tileV);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function scaleCylinderUVs(
  geo: THREE.CylinderGeometry,
  r: number,
  h: number,
  tileU: number,
  tileV = tileU,
): THREE.CylinderGeometry {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const circ = Math.max(0.5, 2 * Math.PI * r);
  for (let i = 0; i < pos.count; i++) {
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.5) {
      uv.setXY(i, (pos.getX(i) + r) / tileU, (pos.getZ(i) + r) / tileV);
    } else {
      uv.setXY(i, uv.getX(i) * (circ / tileU), uv.getY(i) * (h / tileV));
    }
  }
  uv.needsUpdate = true;
  return geo;
}

// ---------------------------------------------------------------------------
// High-Resolution Procedural PBR Albedo & Bump Textures (repeat 1x1 metric UVs)
// ---------------------------------------------------------------------------
function makeAsphaltRoadTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2B3038';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle multi-directional weathered tarmac variation (seamless 1x1 tileable)
  for (let i = 0; i < 28; i++) {
    const px = (i * 157) % 512;
    const py = (i * 239) % 512;
    const rad = 28 + (i % 5) * 14;
    const g = ctx.createRadialGradient(px, py, 4, px, py, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(62,69,78,0.2)' : 'rgba(18,21,26,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine mineral aggregate stone speckle + subtle micro-cracks
  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bCtx = b.getContext('2d')!;
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 3200; i++) {
    const x = (i * 197 + (i % 7) * 19) % 512;
    const y = (i * 313 + (i % 5) * 31) % 512;
    const v = 26 + (i % 46);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 3, 3);
    const bv = 90 + (i % 90);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 3, 3);
  }
  ctx.strokeStyle = 'rgba(18, 20, 24, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(70, 0);
  ctx.lineTo(84, 160);
  ctx.lineTo(66, 310);
  ctx.lineTo(70, 512);
  ctx.stroke();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeJerezSidewalkTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#8F6A4E';
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, s, s);

  const rows = 8;
  const cols = 8;
  const pw = s / cols;
  const ph = s / rows;
  const tones = ['#D8B08A', '#CFA47C', '#DFBA94', '#C79B73', '#D4A982'];
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (pw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const px = col * pw + shift;
      const py = r * ph;
      ctx.fillStyle = tones[(r * 5 + Math.abs(col) * 3) % tones.length];
      ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
      ctx.fillStyle = 'rgba(255,244,230,0.16)';
      ctx.fillRect(px + 3, py + 3, pw - 6, 4);
      const bVal = 175 + ((r * 11 + Math.abs(col) * 19) % 35);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
    }
  }
  for (let i = 0; i < 1300; i++) {
    const x = (i * 149) % s;
    const y = (i * 251) % s;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(60,52,40,0.08)';
    ctx.fillRect(x, y, 3, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeGraniteCurbTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#ABA59B';
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#B8B8B8';
  bCtx.fillRect(0, 0, s, s);

  for (let x = 0; x < s; x += 64) {
    ctx.fillStyle = x % 128 === 0 ? '#B2ACA2' : '#A49E94';
    ctx.fillRect(x + 2, 0, 60, s);
    ctx.fillStyle = 'rgba(42,38,34,0.35)';
    ctx.fillRect(x, 0, 2, s);
    bCtx.fillStyle = '#484848';
    bCtx.fillRect(x, 0, 3, s);
  }
  for (let i = 0; i < 1100; i++) {
    const x = (i * 89) % s;
    const y = (i * 173) % s;
    const light = i % 3 === 0;
    ctx.fillStyle = light ? 'rgba(255,255,250,0.2)' : 'rgba(48,44,40,0.22)';
    ctx.fillRect(x, y, 3, 3);
    bCtx.fillStyle = light ? '#D8D8D8' : '#808080';
    bCtx.fillRect(x, y, 3, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeJerezParkGrassTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#4B7B32';
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#7A7A7A';
  bCtx.fillRect(0, 0, s, s);

  for (let i = 0; i < 24; i++) {
    const px = (i * 149) % s;
    const py = (i * 227) % s;
    const rad = 36 + (i % 4) * 18;
    const g = ctx.createRadialGradient(px, py, 6, px, py, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(116,162,64,0.22)' : 'rgba(46,82,30,0.2)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const rnd = seededRand(8831);
  for (let i = 0; i < 1800; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const len = 4 + rnd() * 7;
    const ang = -Math.PI / 2 + (rnd() - 0.5) * 1.4;
    ctx.strokeStyle = rnd() > 0.45 ? 'rgba(138,184,78,0.38)' : 'rgba(44,78,28,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
    bCtx.fillStyle = rnd() > 0.5 ? '#B6B6B6' : '#585858';
    bCtx.fillRect(x, y, 3, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeAshlarStoneTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#8D7F6B';
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, s, s);

  const rows = 8;
  const rh = s / rows;
  const tones = ['#D5C6AE', '#C9B99E', '#DDD0BA', '#C2B094'];
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 48;
    for (let x = -96; x < s + 96; x += 96) {
      ctx.fillStyle = tones[(r * 5 + Math.abs(Math.floor(x / 96)) * 3) % tones.length];
      ctx.fillRect(x + off + 3, r * rh + 3, 90, rh - 6);
      ctx.fillStyle = 'rgba(255,250,238,0.16)';
      ctx.fillRect(x + off + 4, r * rh + 4, 88, 4);
      bCtx.fillStyle = '#D4D4D4';
      bCtx.fillRect(x + off + 3, r * rh + 3, 90, rh - 6);
    }
  }
  for (let i = 0; i < 1000; i++) {
    const x = (i * 113) % s;
    const y = (i * 197) % s;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,244,0.08)' : 'rgba(72,60,44,0.1)';
    ctx.fillRect(x, y, 3, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeLimeStuccoTextures(baseHex: string, anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, s, s);

  for (let i = 0; i < 1000; i++) {
    const x = (i * 97) % s;
    const y = (i * 181) % s;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(65,48,28,0.09)';
    ctx.fillRect(x, y, 4, 4);
    bCtx.fillStyle = i % 2 === 0 ? '#AEAEAE' : '#747474';
    bCtx.fillRect(x, y, 3, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeSlateDomeTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = s;
  r.height = s;
  const rCtx = r.getContext('2d')!;

  ctx.fillStyle = '#4A5563';
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#707070';
  rCtx.fillRect(0, 0, s, s);

  const cols = 16;
  const rows = 16;
  const cw = s / cols;
  const rh = s / rows;
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const px = col * cw + off;
      const py = row * rh;
      const v = 64 + ((row * 13 + Math.abs(col) * 17) % 24);
      ctx.fillStyle = `rgb(${v},${v + 9},${v + 20})`;
      ctx.fillRect(px + 1, py + 1, cw - 2, rh - 2);
      ctx.fillStyle = 'rgba(200,220,240,0.12)';
      ctx.fillRect(px + 1, py + 1, cw - 2, 3);
      ctx.fillStyle = 'rgba(18,24,32,0.45)';
      ctx.fillRect(px, py + rh - 2, cw, 2);
      bCtx.fillStyle = '#D4D4D4';
      bCtx.fillRect(px + 1, py + 1, cw - 2, rh - 2);
      const rVal = 84 + ((row * 7 + Math.abs(col) * 11) % 36);
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(px + 1, py + 1, cw - 2, rh - 2);
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(r);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 2);
  roughnessMap.anisotropy = anisotropy;
  return { map, bumpMap, roughnessMap };
}

function makeWovenCanvasTextures(baseHex: string, anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 4) {
    ctx.fillStyle = 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, s, 1);
    ctx.fillRect(y, 0, 1, s);
    bCtx.fillStyle = '#686868';
    bCtx.fillRect(0, y, s, 1);
    bCtx.fillRect(y, 0, 1, s);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeWoodLouverTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;
  ctx.fillStyle = '#946944';
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(62,38,18,0.18)' : 'rgba(232,190,145,0.12)';
    ctx.fillRect(0, y, s, 3);
    bCtx.fillStyle = y % 12 === 0 ? '#747474' : '#ACACAC';
    bCtx.fillRect(0, y, s, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeArchitecturalConcreteTextures(baseHex: string, anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, y, s, 2);
    bCtx.fillStyle = '#484848';
    bCtx.fillRect(0, y, s, 2);
  }
  for (let i = 0; i < 900; i++) {
    const x = (i * 83) % s;
    const y = (i * 157) % s;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 3, 3);
    bCtx.fillStyle = i % 2 === 0 ? '#A4A4A4' : '#6A6A6A';
    bCtx.fillRect(x, y, 3, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeRedCarpetTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#8B1630';
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, s, s);
  // Gold woven trim border along carpet sides
  ctx.fillStyle = '#D4A448';
  ctx.fillRect(10, 0, 8, s);
  ctx.fillRect(s - 18, 0, 8, s);
  for (let i = 0; i < 1000; i++) {
    const x = (i * 71) % s;
    const y = (i * 139) % s;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,210,210,0.08)' : 'rgba(40,4,12,0.14)';
    ctx.fillRect(x, y, 3, 3);
    bCtx.fillStyle = i % 2 === 0 ? '#A2A2A2' : '#646464';
    bCtx.fillRect(x, y, 3, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeOstioneraStoneTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#B89B6D';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, 512, 512);

  const rows = 14;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const off = (r % 2) * 34;
    for (let x = -68; x < 580; x += 68) {
      const shade = ((r * 19 + x * 5) % 24) - 12;
      ctx.fillStyle = `rgb(${202 + shade},${172 + shade},${123 + shade})`;
      ctx.fillRect(x + off + 2, y + 2, 64, rowH - 4);
      ctx.fillStyle = 'rgba(255,244,218,0.12)';
      ctx.fillRect(x + off + 3, y + 3, 62, 5);
      bCtx.fillStyle = `rgb(${180 + shade},${180 + shade},${180 + shade})`;
      bCtx.fillRect(x + off + 3, y + 3, 62, rowH - 6);
    }
  }
  // Authentic porous fossil-shell stone pitting of Jerez's piedra ostionera
  for (let i = 0; i < 1800; i++) {
    const x = (i * 97 + (i % 13) * 11) % 512;
    const y = (i * 193 + (i % 7) * 23) % 512;
    const dark = i % 3 !== 0;
    ctx.fillStyle = dark ? 'rgba(88,65,36,0.24)' : 'rgba(248,236,208,0.2)';
    ctx.fillRect(x, y, dark ? 3 : 2, dark ? 3 : 2);
    bCtx.fillStyle = dark ? '#383838' : '#e0e0e0';
    bCtx.fillRect(x, y, 3, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeFacadeTextures(
  baseHex: string,
  shutterHex: string,
  rows: number,
  cols: number,
  anisotropy: number,
  hasShopGround = false,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bCtx = b.getContext('2d')!;
  const e = document.createElement('canvas');
  e.width = 512;
  e.height = 512;
  const eCtx = e.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);
  const seed = baseHex.charCodeAt(1) * 31 + shutterHex.charCodeAt(1) * 17 + rows * 13;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#B8B8B8';
  bCtx.fillRect(0, 0, 512, 512);

  // Rich Mediterranean lime-stucco plaster variation
  for (let i = 0; i < 1100; i++) {
    const x = (i * 137) % 512;
    const y = (i * 211) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(65,48,30,0.09)';
    ctx.fillRect(x, y, 5, 5);
    bCtx.fillStyle = i % 2 === 0 ? '#CECECE' : '#A0A0A0';
    bCtx.fillRect(x, y, 4, 4);
  }

  // Stone base plinth course along ground floor
  const floorH = 512 / rows;
  if (hasShopGround) {
    ctx.fillStyle = 'rgba(130, 120, 106, 0.42)';
    ctx.fillRect(0, 512 - floorH, 512, floorH);
    ctx.fillStyle = 'rgba(65, 58, 48, 0.4)';
    ctx.fillRect(0, 512 - 14, 512, 14);
  }

  const cellW = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const yTop = r * floorH;
    // Projecting stone cornice band + ambient shadow line under each floor
    ctx.fillStyle = 'rgba(70, 56, 42, 0.32)';
    ctx.fillRect(0, yTop + floorH - 7, 512, 7);
    ctx.fillStyle = 'rgba(255, 250, 238, 0.42)';
    ctx.fillRect(0, yTop + floorH - 12, 512, 5);
    bCtx.fillStyle = '#FFFFFF';
    bCtx.fillRect(0, yTop + floorH - 12, 512, 6);

    const isGround = r === rows - 1 && hasShopGround;
    for (let col = 0; col < cols; col++) {
      const cx = col * cellW;
      if (isGround) {
        const sw = cellW * 0.78;
        const sh = floorH * 0.72;
        const sx = cx + (cellW - sw) * 0.5;
        const sy = yTop + floorH * 0.16;
        // Stone surround + warm illuminated storefront glass interior
        ctx.fillStyle = '#E5DAC6';
        ctx.fillRect(sx - 5, sy - 5, sw + 10, sh + 10);
        const grad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
        grad.addColorStop(0, '#6B8FA8');
        grad.addColorStop(0.45, '#2A4052');
        grad.addColorStop(1, '#1A2630');
        ctx.fillStyle = grad;
        ctx.fillRect(sx, sy, sw, sh);
        // Subtle warm interior display glow + reflection slash
        ctx.fillStyle = 'rgba(255, 224, 160, 0.22)';
        ctx.fillRect(sx + 6, sy + sh * 0.55, sw - 12, sh * 0.38);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.moveTo(sx + 8, sy);
        ctx.lineTo(sx + 22, sy);
        ctx.lineTo(sx + 6, sy + sh);
        ctx.lineTo(sx, sy + sh);
        ctx.closePath();
        ctx.fill();
        bCtx.fillStyle = '#262626';
        bCtx.fillRect(sx, sy, sw, sh);
        // Ground-floor storefronts brightly illuminated at dusk & night
        const sRnd = ((seed + col * 73) * 2654435761) >>> 0;
        const sg = eCtx.createLinearGradient(sx, sy, sx, sy + sh);
        if ((sRnd % 5) === 0) {
          sg.addColorStop(0, '#c8e4ff');
          sg.addColorStop(1, '#fff1cc');
        } else {
          sg.addColorStop(0, '#ffd485');
          sg.addColorStop(1, '#f59e0b');
        }
        eCtx.fillStyle = sg;
        eCtx.fillRect(sx + 3, sy + 3, sw - 6, sh - 6);
      } else {
        const ww = cellW * 0.42;
        const wh = floorH * 0.62;
        const wx = cx + (cellW - ww) * 0.5;
        const wy = yTop + floorH * 0.18;
        // Ornate lintel & sill molding
        ctx.fillStyle = '#F3EAD8';
        ctx.fillRect(wx - ww * 0.34, wy - 7, ww * 1.68, 7);
        ctx.fillRect(wx - ww * 0.36, wy + wh, ww * 1.72, 6);
        bCtx.fillStyle = '#FFFFFF';
        bCtx.fillRect(wx - ww * 0.34, wy - 7, ww * 1.68, 7);
        // Louvered Andalusian shutters with horizontal slat shadow lines
        for (const sx of [wx - ww * 0.3, wx + ww + 2]) {
          ctx.fillStyle = shutterHex;
          ctx.fillRect(sx, wy, ww * 0.28, wh);
          ctx.fillStyle = 'rgba(0,0,0,0.24)';
          for (let ly = wy + 4; ly < wy + wh; ly += 6) {
            ctx.fillRect(sx + 1, ly, ww * 0.28 - 2, 2);
          }
          bCtx.fillStyle = '#D8D8D8';
          bCtx.fillRect(sx, wy, ww * 0.28, wh);
        }
        // Deep recessed window glass with sky reflection
        ctx.fillStyle = '#1C2630';
        ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        grad.addColorStop(0, '#8DB4D0');
        grad.addColorStop(0.5, '#304960');
        grad.addColorStop(1, '#19242E');
        ctx.fillStyle = grad;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = '#F7F1E5';
        ctx.fillRect(wx + ww * 0.47, wy, 3, wh);
        ctx.fillRect(wx, wy + wh * 0.44, ww, 3);
        bCtx.fillStyle = '#1E1E1E';
        bCtx.fillRect(wx, wy, ww, wh);
        // Varied natural lived-in apartment lighting (~48% lit with warm/soft tones, rest dark)
        const wHash = (((seed + r * 97 + col * 193) * 2654435761) >>> 0) % 100;
        if (wHash < 48) {
          const wg = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
          if (wHash < 24) {
            wg.addColorStop(0, '#ffe29c');
            wg.addColorStop(1, '#d98a2b');
          } else if (wHash < 40) {
            wg.addColorStop(0, '#ffcb7a');
            wg.addColorStop(1, '#c46f24');
          } else {
            wg.addColorStop(0, '#e0f0ff');
            wg.addColorStop(1, '#a3c8eb');
          }
          eCtx.fillStyle = wg;
          eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
          // Dark mullions remain crisp over lit panes
          eCtx.fillStyle = '#161412';
          eCtx.fillRect(wx + ww * 0.47, wy, 3, wh);
          eCtx.fillRect(wx, wy + wh * 0.44, ww, 3);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;

  const emissiveMap = new THREE.CanvasTexture(e);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = anisotropy;
  return { map, bumpMap, emissiveMap };
}

function makeGlassTowerTextures(baseHex: string, anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bCtx = b.getContext('2d')!;
  const e = document.createElement('canvas');
  e.width = 512;
  e.height = 512;
  const eCtx = e.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#F0F0F0';
  bCtx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 12;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = '#D5DEE8';
    ctx.fillRect(0, r * rh, 512, 6);
    for (let col = 0; col < cols; col++) {
      const gx = col * cw + 3;
      const gy = r * rh + 7;
      const grad = ctx.createLinearGradient(gx, gy, gx + cw - 6, gy + rh - 9);
      const bright = (r * 3 + col * 7) % 5 === 0;
      grad.addColorStop(0, bright ? '#BAE6FD' : '#7BA0BE');
      grad.addColorStop(0.5, '#1E3A5F');
      grad.addColorStop(1, '#0D1826');
      ctx.fillStyle = grad;
      ctx.fillRect(gx, gy, cw - 6, rh - 9);
      if ((r + col) % 4 === 0) {
        ctx.fillStyle = 'rgba(255,240,196,0.16)';
        ctx.fillRect(gx + 4, gy + 4, cw - 14, rh - 17);
      }
      bCtx.fillStyle = '#252525';
      bCtx.fillRect(gx, gy, cw - 6, rh - 9);
      const h = (((r * 131 + col * 257 + 19) * 2654435761) >>> 0) % 100;
      if (h < 42) {
        eCtx.fillStyle = h < 18 ? '#ffe29c' : h < 31 ? '#dbeeff' : '#ffd178';
        eCtx.fillRect(gx + 3, gy + 3, cw - 12, rh - 15);
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;

  const emissiveMap = new THREE.CanvasTexture(e);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = anisotropy;
  return { map, bumpMap, emissiveMap };
}

function makeSignTexture(
  title: string,
  subtitle: string,
  bg: string,
  fg: string,
  accent: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 1004, 236);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 90px Georgia, serif';
  ctx.fillText(title, 512, subtitle ? 105 : 128);
  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillText(subtitle, 512, 188);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makePlazaTileTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#B8B0A2';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#484848';
  bCtx.fillRect(0, 0, 512, 512);
  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const checker = (x / step + y / step) % 2 === 0;
      ctx.fillStyle = checker ? '#ECE7DE' : '#D5CEC2';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      bCtx.fillStyle = checker ? '#DCDCDC' : '#C2C2C2';
      bCtx.fillRect(x + 3, y + 3, step - 6, step - 6);
    }
  }
  for (let i = 0; i < 1000; i++) {
    const x = (i * 109) % 512;
    const y = (i * 179) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(70,58,42,0.09)';
    ctx.fillRect(x, y, 3, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeRoofTileTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#A84E32';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    const g = ctx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, '#722E19');
    g.addColorStop(0.45, '#C86442');
    g.addColorStop(1, '#5E2514');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 16, 256);
  }
  for (let y = 0; y < 256; y += 22) {
    ctx.fillStyle = 'rgba(42,16,8,0.42)';
    ctx.fillRect(0, y, 256, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeStripedUmbrellaTexture(c1: string, c2: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.fillRect(i * 32, 0, 32, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// ÁREA SUR HYPERREALISTIC ARCHITECTURAL PBR TEXTURES (L35 / Sonae Sierra)
// ---------------------------------------------------------------------------
function makePrecastConcreteTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;

  ctx.fillStyle = '#E6E4DE';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#D4D4D4';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#C8C8C8';
  rCtx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 4;
  const pw = size / cols;
  const ph = size / rows;
  const shades = ['#ECEAE4', '#E5E2DC', '#E1DED7', '#EAE7E0', '#DFDCD4', '#E8E5DF'];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const px = col * pw;
      const py = row * ph;
      const shade = shades[(row * 5 + col * 3) % shades.length];
      ctx.fillStyle = shade;
      ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);

      // Subtle architectural vertical weathering / rainwater wash under upper seam
      const wash = ctx.createLinearGradient(px, py, px, py + ph);
      wash.addColorStop(0, 'rgba(92,88,80,0.09)');
      wash.addColorStop(0.18, 'rgba(92,88,80,0.02)');
      wash.addColorStop(0.84, 'rgba(255,255,255,0.0)');
      wash.addColorStop(1, 'rgba(78,74,68,0.08)');
      ctx.fillStyle = wash;
      ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);

      // Slight roughness variation per panel so sun catches individual slabs
      const rVal = 192 + ((row * 7 + col * 11) % 36);
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(px + 2, py + 2, pw - 4, ph - 4);

      // Recessed precast expansion joints
      ctx.fillStyle = '#9C9890';
      ctx.fillRect(px, py, pw, 3);
      ctx.fillRect(px, py, 3, ph);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(px + 3, py + 3, pw - 3, 2);
      ctx.fillRect(px + 3, py + 3, 2, ph - 3);

      bCtx.fillStyle = '#404040';
      bCtx.fillRect(px, py, pw, 3);
      bCtx.fillRect(px, py, 3, ph);
      rCtx.fillStyle = '#F0F0F0';
      rCtx.fillRect(px, py, pw, 3);
      rCtx.fillRect(px, py, 3, ph);

      // Subtle tie-rod cone plug dimples (authentic architectural concrete)
      for (const tx of [px + pw * 0.22, px + pw * 0.78]) {
        for (const ty of [py + ph * 0.25, py + ph * 0.75]) {
          ctx.fillStyle = 'rgba(90,86,78,0.28)';
          ctx.beginPath();
          ctx.arc(tx, ty, 2.2, 0, Math.PI * 2);
          ctx.fill();
          bCtx.fillStyle = '#606060';
          bCtx.beginPath();
          bCtx.arc(tx, ty, 2.2, 0, Math.PI * 2);
          bCtx.fill();
        }
      }
    }
  }

  // Fine mineral concrete grain
  for (let i = 0; i < 1800; i++) {
    const x = (i * 151) % size;
    const y = (i * 227) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(60,56,50,0.08)';
    ctx.fillRect(x, y, 3, 3);
    bCtx.fillStyle = i % 2 === 0 ? '#E2E2E2' : '#BEBEBE';
    bCtx.fillRect(x, y, 3, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(r);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;
  return { map, bumpMap, roughnessMap };
}

function makeCurtainWallTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  // Dark anodized graphite aluminum structural grid
  ctx.fillStyle = '#1E232B';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#F5F5F5';
  bCtx.fillRect(0, 0, size, size);

  const cols = 6;
  const rows = 5;
  const cw = size / cols;
  const rh = size / rows;

  for (let row = 0; row < rows; row++) {
    // Spandrel structural floor slab band
    const isSpandrel = row === 2;
    for (let col = 0; col < cols; col++) {
      const gx = col * cw + 4;
      const gy = row * rh + 4;
      const gw = cw - 8;
      const gh = rh - 8;
      if (isSpandrel) {
        ctx.fillStyle = '#252C36';
        ctx.fillRect(gx, gy, gw, gh);
        bCtx.fillStyle = '#D0D0D0';
        bCtx.fillRect(gx, gy, gw, gh);
        continue;
      }
      // Subtle pane-to-pane reflection angle variation (realistic architectural glass!)
      const jitter = ((row * 13 + col * 7) % 5) / 5;
      const grad = ctx.createLinearGradient(gx, gy, gx + gw * 0.4, gy + gh);
      if (row < 2) {
        // Upper sky reflection
        grad.addColorStop(0, jitter > 0.5 ? '#A8C3D8' : '#8BA9C2');
        grad.addColorStop(0.45, '#4A6882');
        grad.addColorStop(1, '#1F3040');
      } else {
        // Ground-level commercial gallery depth with warm interior lights
        grad.addColorStop(0, '#5B768B');
        grad.addColorStop(0.48, '#263440');
        grad.addColorStop(1, '#182028');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(gx, gy, gw, gh);

      // Interior warm architectural gallery glow on lower panes
      if (row >= 3) {
        const ig = ctx.createLinearGradient(gx, gy + gh * 0.25, gx, gy + gh);
        ig.addColorStop(0, 'rgba(255, 226, 178, 0.04)');
        ig.addColorStop(0.55, 'rgba(255, 214, 150, 0.16)');
        ig.addColorStop(1, 'rgba(255, 198, 120, 0.22)');
        ctx.fillStyle = ig;
        ctx.fillRect(gx + 3, gy + gh * 0.25, gw - 6, gh * 0.72);
      }

      // Faint diagonal glass specular sheen
      ctx.fillStyle = `rgba(255,255,255,${0.06 + jitter * 0.07})`;
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.12, gy);
      ctx.lineTo(gx + gw * 0.34, gy);
      ctx.lineTo(gx + gw * 0.08, gy + gh);
      ctx.lineTo(gx, gy + gh);
      ctx.closePath();
      ctx.fill();

      // Secondary inner mullion shadow line
      ctx.fillStyle = 'rgba(18,22,28,0.45)';
      ctx.fillRect(gx, gy + gh - 3, gw, 3);
      bCtx.fillStyle = '#181818';
      bCtx.fillRect(gx, gy, gw, gh);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeCinemaMosaicTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  // Real L35 / Cines Yelmo Área Sur facade: muted architectural PVDF metallic sandwich-panel mosaic
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#252A30';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, size, size);

  const palette = [
    '#8B2B2B', // deep crimson
    '#B55B2B', // burnt terracotta orange
    '#C4962C', // muted ochre mustard
    '#2E5778', // petrol slate blue
    '#4A6E47', // olive sage green
    '#525861', // anodized graphite
    '#9A958C', // brushed warm aluminum
    '#7D3E32', // rust red-brown
  ];

  const rows = 8;
  const cols = 8;
  const pw = size / cols;
  const ph = size / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // Deterministic rich mosaic rhythm (no garish checkerboard)
      const h = Math.abs((row * 17 + col * 29 + row * col * 7) % 100);
      const hex =
        h < 18
          ? palette[5]
          : h < 34
            ? palette[6]
            : h < 48
              ? palette[0]
              : h < 61
                ? palette[1]
                : h < 73
                  ? palette[2]
                  : h < 85
                    ? palette[3]
                    : h < 94
                      ? palette[4]
                      : palette[7];
      const px = col * pw + 3;
      const py = row * ph + 3;
      const w = pw - 6;
      const hh = ph - 6;

      ctx.fillStyle = hex;
      ctx.fillRect(px, py, w, hh);

      // Subtle anodized metal sheen gradient across each sandwich panel
      const grad = ctx.createLinearGradient(px, py, px, py + hh);
      grad.addColorStop(0, 'rgba(255,255,255,0.16)');
      grad.addColorStop(0.45, 'rgba(255,255,255,0.0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, w, hh);

      // Fine horizontal sandwich-panel micro-ribbing
      ctx.fillStyle = 'rgba(0,0,0,0.09)';
      for (let ry = py + 8; ry < py + hh - 4; ry += 10) {
        ctx.fillRect(px + 2, ry, w - 4, 1);
      }

      // Highlight top/left bevel edge for depth
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(px, py, w, 2);
      ctx.fillRect(px, py, 2, hh);

      bCtx.fillStyle = '#DCDCDC';
      bCtx.fillRect(px, py, w, hh);
      bCtx.fillStyle = '#B0B0B0';
      for (let ry = py + 8; ry < py + hh - 4; ry += 10) {
        bCtx.fillRect(px + 2, ry, w - 4, 1);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeAreaSurLogoTexture(
  anisotropy: number,
  darkBackdrop = true,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = darkBackdrop ? '#1C222B' : '#F2F0EB';
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle brushed aluminum sheen across fascia box
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, darkBackdrop ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.02)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Restrained architectural accent bar (inspired by Área Sur's warm mosaic tones)
  const barColors = ['#8B2B2B', '#B55B2B', '#C4962C', '#4A6E47', '#2E5778'];
  const bw = 96;
  const startX = 512 - (bw * barColors.length) / 2;
  barColors.forEach((col, idx) => {
    ctx.fillStyle = col;
    ctx.fillRect(startX + idx * bw, 224, bw - 4, 8);
  });

  // Clean geometric modern logo emblem (minimal "A" arc on left)
  const fg = darkBackdrop ? '#F5F4F0' : '#1E242B';
  ctx.save();
  ctx.translate(152, 118);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, 44, Math.PI * 0.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.fillStyle = '#C4962C';
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(22, 22);
  ctx.lineTo(9, 22);
  ctx.lineTo(0, 2);
  ctx.lineTo(-9, 22);
  ctx.lineTo(-22, 22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Corporate sans-serif typography
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 104px "Helvetica Neue", Arial, system-ui, sans-serif';
  ctx.fillText('ÁREA SUR', 228, 108);

  ctx.fillStyle = darkBackdrop ? '#C2C7D0' : '#555C66';
  ctx.font = '600 28px "Helvetica Neue", Arial, system-ui, sans-serif';
  ctx.fillText('CENTRO COMERCIAL  ·  JEREZ DE LA FRONTERA', 234, 178);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeBrandSignTexture(
  title: string,
  subtitle: string,
  bg: string,
  fg: string,
  accent: string,
  anisotropy: number,
  w = 512,
  h = 160,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle metallic housing rim
  ctx.fillStyle = accent;
  ctx.fillRect(0, h - 10, w, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(h * (subtitle ? 0.36 : 0.44))}px "Helvetica Neue", Arial, system-ui, sans-serif`;
  ctx.fillText(title, w / 2, subtitle ? h * 0.42 : h * 0.48);
  if (subtitle) {
    ctx.fillStyle = 'rgba(235,238,242,0.82)';
    ctx.font = `600 ${Math.round(h * 0.16)}px "Helvetica Neue", Arial, system-ui, sans-serif`;
    ctx.fillText(subtitle, w / 2, h * 0.74);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function makeParkingAsphaltTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#383C42';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle tire-wear & weathered aggregate patches
  for (let i = 0; i < 40; i++) {
    const x = (i * 127) % size;
    const y = (i * 211) % size;
    const rad = 32 + (i % 4) * 18;
    const g = ctx.createRadialGradient(x, y, 4, x, y, rad);
    const dark = i % 2 === 0;
    g.addColorStop(0, dark ? 'rgba(20,22,26,0.16)' : 'rgba(130,134,140,0.1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 2800; i++) {
    const x = (i * 193) % size;
    const y = (i * 317) % size;
    const light = i % 3 === 0;
    ctx.fillStyle = light ? 'rgba(180,184,190,0.18)' : 'rgba(16,18,22,0.24)';
    ctx.fillRect(x, y, 3, 3);
    bCtx.fillStyle = light ? '#B4B4B4' : '#585858';
    bCtx.fillRect(x, y, 3, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

function makeGravelRoofTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#7E7D78';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % size;
    const y = (i * 139) % size;
    const t = i % 4;
    ctx.fillStyle =
      t === 0 ? '#96948D' : t === 1 ? '#6A6964' : t === 2 ? '#8A8479' : '#595854';
    ctx.fillRect(x, y, 3, 3);
    bCtx.fillStyle = t === 0 ? '#D0D0D0' : t === 1 ? '#505050' : '#A0A0A0';
    bCtx.fillRect(x, y, 3, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

// ---------------------------------------------------------------------------
// MAIN CITY BUILDER (100% Visual Parity with Alcalá Hyper-Realism)
// ---------------------------------------------------------------------------
export function createJerezCityGroup(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): JerezCityBundle {
  const group = new THREE.Group();
  group.name = 'JerezDeLaFronteraCity';
  const circleColliders: BiomeColliderCircle[] = [];
  const boxColliders: JerezCityBoxCollider[] = [];
  const hitProxies: THREE.Mesh[] = [];
  const fountainAnimators: ((elapsed: number) => void)[] = [];
  const dynamicObjects: THREE.Object3D[] = [];
  const rand = seededRand(11408);

  const anisotropy = textures.townStone.anisotropy || 8;
  const baseY = JEREZ_BOUNDS.groundY;
  const rt = getRealismTextures(anisotropy);

  // Shared High-Fidelity PBR Materials (repeat 1x1 paired with metric UV scaling)
  const asphaltTex = makeAsphaltRoadTextures(anisotropy);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltTex.map,
    bumpMap: asphaltTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.86,
    metalness: 0.05,
  });
  const sidewalkTex = makeJerezSidewalkTextures(anisotropy);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex.map,
    bumpMap: sidewalkTex.bumpMap,
    bumpScale: 0.09,
    roughness: 0.84,
  });
  const curbTex = makeGraniteCurbTextures(anisotropy);
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex.map,
    bumpMap: curbTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.86,
  });
  const laneWhiteMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const ostioneraTex = makeOstioneraStoneTextures(anisotropy);
  const ostioneraMat = new THREE.MeshStandardMaterial({
    map: ostioneraTex.map,
    bumpMap: ostioneraTex.bumpMap,
    bumpScale: 0.22,
    roughness: 0.84,
  });
  const ashlarTex = makeAshlarStoneTextures(anisotropy);
  const ashlarTrimMat = new THREE.MeshStandardMaterial({
    map: ashlarTex.map,
    bumpMap: ashlarTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.78,
  });
  const whiteStuccoTex = makeLimeStuccoTextures('#F6F2E8', anisotropy);
  const whiteStuccoMat = new THREE.MeshStandardMaterial({
    map: whiteStuccoTex.map,
    bumpMap: whiteStuccoTex.bumpMap,
    bumpScale: 0.06,
    roughness: 0.84,
  });
  const ochreStuccoTex = makeLimeStuccoTextures('#D69F3A', anisotropy);
  const ochreTrimMat = new THREE.MeshStandardMaterial({
    map: ochreStuccoTex.map,
    bumpMap: ochreStuccoTex.bumpMap,
    bumpScale: 0.09,
    roughness: 0.78,
  });
  const slateDomeTex = makeSlateDomeTextures(anisotropy);
  const slateDomeMat = new THREE.MeshStandardMaterial({
    map: slateDomeTex.map,
    bumpMap: slateDomeTex.bumpMap,
    bumpScale: 0.12,
    roughnessMap: slateDomeTex.roughnessMap,
    roughness: 0.44,
    metalness: 0.42,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x826037,
    metalness: 0.86,
    roughness: 0.28,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe8bc4e,
    metalness: 0.94,
    roughness: 0.18,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    metalness: 0.78,
    roughness: 0.34,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b4423,
    map: rt.barkAlbedo,
    bumpMap: rt.barkBump,
    bumpScale: 0.1,
    roughness: 0.88,
  });
  const glassBlueMat = new THREE.MeshStandardMaterial({
    color: 0x4690b5,
    map: rt.windowGlassTex,
    roughness: 0.14,
    metalness: 0.48,
    envMapIntensity: 1.35,
  });
  const roofTileTex = makeRoofTileTexture(anisotropy);
  const roofTileMat = new THREE.MeshStandardMaterial({
    map: roofTileTex,
    bumpMap: roofTileTex,
    bumpScale: 0.18,
    roughness: 0.82,
  });
  const plazaTileTex = makePlazaTileTextures(anisotropy);
  const plazaTileMat = new THREE.MeshStandardMaterial({
    map: plazaTileTex.map,
    bumpMap: plazaTileTex.bumpMap,
    bumpScale: 0.1,
    roughness: 0.78,
  });
  const parkGrassTex = makeJerezParkGrassTextures(anisotropy);
  const grassParkMat = new THREE.MeshStandardMaterial({
    map: parkGrassTex.map,
    bumpMap: parkGrassTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.92,
  });
  const azulejoMat = new THREE.MeshStandardMaterial({
    map: rt.azulejoAlbedo,
    roughness: 0.22,
    metalness: 0.18,
    envMapIntensity: 1.2,
  });
  const umbrellaCreamStripe = new THREE.MeshStandardMaterial({
    map: makeStripedUmbrellaTexture('#F8F2E4', '#B91C1C'),
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const umbrellaCanvasTex = makeWovenCanvasTextures('#F8F3E6', anisotropy);
  const umbrellaWhiteMat = new THREE.MeshStandardMaterial({
    map: umbrellaCanvasTex.map,
    bumpMap: umbrellaCanvasTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });

  // Dynamic night illumination handles (windows, streetlamps, ground light pools, Área Sur exterior)
  const nightWindowMats: THREE.MeshStandardMaterial[] = [];
  const nightSignBasicMats: Array<{ mat: THREE.MeshBasicMaterial; dayCol: THREE.Color; nightCol: THREE.Color }> = [];
  const lampWorldCoords: Array<[number, number, number]> = [];
  let lampHeadMatRef: THREE.MeshStandardMaterial | null = null;
  let lampPoolMatRef: THREE.MeshBasicMaterial | null = null;
  let areaSurCurtainMatRef: THREE.MeshStandardMaterial | null = null;

  // Facade PBR materials (albedo + bump + night emissive window maps!)
  const midFacadeSpecs: [string, string, number, number][] = [
    ['#F6F0E4', '#166534', 4, 5],
    ['#ECD7B0', '#7C2D12', 4, 5],
    ['#E4B89B', '#1E3A5F', 4, 5],
    ['#EEE7DA', '#334155', 5, 5],
  ];
  const midFacadeMats = midFacadeSpecs.map(([bg, sh, r, c]) => {
    const t = makeFacadeTextures(bg, sh, r, c, anisotropy, true);
    const mat = new THREE.MeshStandardMaterial({
      map: t.map,
      bumpMap: t.bumpMap,
      bumpScale: 0.12,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: t.emissiveMap,
      emissiveIntensity: 0,
      roughness: 0.78,
    });
    nightWindowMats.push(mat);
    return mat;
  });

  const highRiseSpecs: THREE.MeshStandardMaterial[] = (() => {
    const gTex = makeGlassTowerTextures('#2B4258', anisotropy);
    const m1 = makeFacadeTextures('#E3E8EF', '#334155', 8, 5, anisotropy, true);
    const m2 = makeFacadeTextures('#DBD2C3', '#475569', 7, 5, anisotropy, true);
    const arr = [
      new THREE.MeshStandardMaterial({
        map: gTex.map,
        bumpMap: gTex.bumpMap,
        bumpScale: 0.1,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: gTex.emissiveMap,
        emissiveIntensity: 0,
        roughness: 0.24,
        metalness: 0.56,
      }),
      new THREE.MeshStandardMaterial({
        map: m1.map,
        bumpMap: m1.bumpMap,
        bumpScale: 0.1,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: m1.emissiveMap,
        emissiveIntensity: 0,
        roughness: 0.58,
        metalness: 0.18,
      }),
      new THREE.MeshStandardMaterial({
        map: m2.map,
        bumpMap: m2.bumpMap,
        bumpScale: 0.12,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: m2.emissiveMap,
        emissiveIntensity: 0,
        roughness: 0.66,
      }),
    ];
    nightWindowMats.push(...arr);
    return arr;
  })();

  const awningMats = [
    new THREE.MeshStandardMaterial({ map: makeStripedUmbrellaTexture('#991B1B', '#F8F4EC'), roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ map: makeStripedUmbrellaTexture('#14532D', '#F8F4EC'), roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ map: makeStripedUmbrellaTexture('#1E3A8A', '#F8F4EC'), roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ map: makeStripedUmbrellaTexture('#B45309', '#F8F4EC'), roughness: 0.88 }),
  ];

  // Grounded box helper with optional metric world UV scaling
  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    lx: number,
    ly: number,
    lz: number,
    mat: THREE.Material,
    castShadow = false,
    uvTile?: number,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (uvTile && uvTile > 0) scaleBoxUVs(geo, w, h, d, uvTile);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(lx, ly + h * 0.5, lz);
    if (castShadow && !isSoftwareGl) m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Clickable landmark proxy (non-purchasable public/monument/church venues)
  const addHitProxy = (lmId: string, px: number, py: number, w3d: number, h3d: number, d3d: number) => {
    const lm = JEREZ_LANDMARKS.find((l) => l.id === lmId);
    if (!lm) return;
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(w3d, h3d, d3d),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    proxy.position.set(to3DX(px), baseY + h3d * 0.5, to3DZ(py));
    proxy.layers.set(1);
    proxy.userData = { kind: 'landmark', landmark: lm };
    group.add(proxy);
    hitProxies.push(proxy);
  };

  // Visible non-purchasable label sprite for public/community establishments & monuments
  const addPublicLabel = (
    text: string,
    px: number,
    py: number,
    yHeight: number,
    opts?: { church?: boolean; subText?: string },
  ) => {
    const spr = createLabelSprite(text, {
      bg: opts?.church ? 'rgba(120, 53, 15, 0.92)' : 'rgba(36, 30, 26, 0.86)',
      border: opts?.church ? '#FCD34D' : 'rgba(255,255,255,0.42)',
      color: '#FFFFFF',
      subText: opts?.subText,
      subColor: '#FDE68A',
      scale: 0.026,
    });
    spr.position.set(to3DX(px), baseY + yHeight, to3DZ(py));
    group.add(spr);
  };

  // Realistic tree list fed directly to Alcalá's createRealisticTreeGroup!
  const jerezTrees: { x: number; y: number; r: number; kind: 'olive' | 'cork' | 'orange' | 'palm' }[] = [];
  const grassTuftPositions: [number, number, number][] = [];
  const lampPositions: [number, number, number][] = [];
  const benchPositions: [number, number, number][] = [];
  const binPositions: [number, number][] = [];
  const parkedCarSpecs: { px: number; py: number; yaw: number; color: string; style: CarBodyStyle }[] = [];
  const trafficLightBulbs: {
    red: THREE.MeshBasicMaterial;
    amber: THREE.MeshBasicMaterial;
    green: THREE.MeshBasicMaterial;
    phase: number;
  }[] = [];

  // ---------------------------------------------------------------------------
  // 1. SPLIT ROAD NETWORK, INTERSECTIONS, SIDEWALKS & ROUNDABOUTS (Zero Overlaps)
  // ---------------------------------------------------------------------------
  type RoadH = { y: number; x1: number; x2: number; w: number; withSidewalks?: boolean };
  type RoadV = { x: number; y1: number; y2: number; w: number; withSidewalks?: boolean };
  type RoundaboutSpec = {
    cx: number;
    cy: number;
    outerR: number;
    islandR: number;
    openings: { ang: number; halfSpan: number }[];
  };

  const hRoads: RoadH[] = [
    { y: 460, x1: -3082, x2: -1478, w: 84 },
    { y: 715, x1: -1898, x2: -1478, w: 58 },
    { y: 810, x1: -2456, x2: -2024, w: 62 },
    { y: 970, x1: -2086, x2: -1295, w: 84 },
    { y: 970, x1: -3082, x2: -2394, w: 84 },
    { y: 1130, x1: -2456, x2: -2024, w: 62 },
    { y: 1225, x1: -3082, x2: -2202, w: 58 },
    { y: 1225, x1: -1898, x2: -1478, w: 58 },
    { y: 1480, x1: -3082, x2: -1478, w: 84 },
  ];

  const vRoads: RoadV[] = [
    { x: -3040, y1: 418, y2: 1522, w: 84 },
    { x: -2640, y1: 418, y2: 1522, w: 76 },
    { x: -2425, y1: 779, y2: 1161, w: 62 },
    { x: -2240, y1: 418, y2: 841, w: 76 },
    { x: -2240, y1: 1099, y2: 1522, w: 76 },
    { x: -2055, y1: 779, y2: 1161, w: 62 },
    { x: -1860, y1: 418, y2: 1522, w: 76 },
    { x: -1520, y1: 418, y2: 1522, w: 84 },
    // Dual vehicle access driveways into Área Sur parking lot (no sidewalks)
    { x: -2415, y1: 368, y2: 460, w: 62, withSidewalks: false },
    { x: -2065, y1: 368, y2: 460, w: 62, withSidewalks: false },
  ];

  const roundabouts: RoundaboutSpec[] = [
    {
      cx: -1520,
      cy: 970,
      outerR: 6.2,
      islandR: 2.75,
      openings: [
        { ang: 0, halfSpan: 0.56 },
        { ang: Math.PI * 0.5, halfSpan: 0.56 },
        { ang: Math.PI, halfSpan: 0.56 },
        { ang: Math.PI * 1.5, halfSpan: 0.56 },
      ],
    },
    {
      cx: -2240,
      cy: 460,
      outerR: 5.8,
      islandR: 2.55,
      openings: [
        { ang: 0, halfSpan: 0.6 },
        { ang: Math.PI * 0.5, halfSpan: 0.55 },
        { ang: Math.PI, halfSpan: 0.6 },
      ],
    },
    {
      cx: -3040,
      cy: 970,
      outerR: 5.8,
      islandR: 2.55,
      openings: [
        { ang: 0, halfSpan: 0.6 },
        { ang: Math.PI * 0.5, halfSpan: 0.6 },
        { ang: Math.PI * 1.5, halfSpan: 0.6 },
      ],
    },
    {
      cx: -2240,
      cy: 1480,
      outerR: 6.0,
      islandR: 2.65,
      openings: [
        { ang: 0, halfSpan: 0.58 },
        { ang: Math.PI, halfSpan: 0.58 },
        { ang: Math.PI * 1.5, halfSpan: 0.53 },
      ],
    },
  ];

  const subtractIntervals = (baseMin: number, baseMax: number, cuts: [number, number][]): [number, number][] => {
    let spans: [number, number][] = [[baseMin, baseMax]];
    for (const [cMin, cMax] of cuts) {
      if (cMax <= cMin) continue;
      const next: [number, number][] = [];
      for (const [sMin, sMax] of spans) {
        if (cMax <= sMin || cMin >= sMax) {
          next.push([sMin, sMax]);
        } else {
          if (cMin > sMin) next.push([sMin, cMin]);
          if (cMax < sMax) next.push([cMax, sMax]);
        }
      }
      spans = next;
    }
    return spans.filter(([a, b]) => b - a >= 1.5);
  };

  const swWidthPx = 1.32 / WORLD_SCALE; // 16.5px
  const swWidth3 = 1.32;
  const curbWidth3 = 0.16;

  // Helper to emit a single road-axis asphalt + markings span cleanly between cuts
  const emitAsphaltSpan = (
    horiz: boolean,
    fixedCoord: number,
    aPx: number,
    bPx: number,
    roadWpx: number,
    drawCenterDashes = true,
  ) => {
    const lenPx = bPx - aPx;
    if (lenPx < 2) return;
    const len3 = lenPx * WORLD_SCALE;
    const w3 = roadWpx * WORLD_SCALE;
    const midSpan = (aPx + bPx) * 0.5;
    const cx = horiz ? midSpan : fixedCoord;
    const cy = horiz ? fixedCoord : midSpan;

    const rg = new THREE.Group();
    rg.position.set(to3DX(cx), baseY, to3DZ(cy));
    if (!horiz) rg.rotation.y = Math.PI / 2;

    const roadGeo = new THREE.BoxGeometry(len3, 0.08, w3);
    scaleBoxUVs(roadGeo, len3, 0.08, w3, 3.2);
    const road = new THREE.Mesh(roadGeo, asphaltMat);
    road.position.set(0, 0.016, 0);
    road.receiveShadow = true;
    rg.add(road);

    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(len3, 0.11), laneWhiteMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(0, 0.068, side * (w3 * 0.5 - 0.34));
      rg.add(sh);
    }

    if (drawCenterDashes && len3 > 2.4) {
      for (let lx = -len3 * 0.5 + 1.25; lx < len3 * 0.5 - 1.25; lx += 2.55) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.12), laneWhiteMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(lx, 0.07, 0);
        rg.add(dash);
      }
    }
    group.add(rg);
  };

  // Emit sidewalk & curb strip spans cleanly (never crossing asphalt or roundabout circles)
  const emitSidewalkStrip = (
    horiz: boolean,
    fixedCenterPx: number,
    curbEdgePx: number,
    aPx: number,
    bPx: number,
  ) => {
    const lenPx = bPx - aPx;
    if (lenPx < 1.5) return;
    const len3 = lenPx * WORLD_SCALE;
    const mid = (aPx + bPx) * 0.5;
    const swGeo = new THREE.BoxGeometry(len3, 0.14, swWidth3);
    scaleBoxUVs(swGeo, len3, 0.14, swWidth3, 2.4);
    const sw = new THREE.Mesh(swGeo, sidewalkMat);
    sw.position.set(
      to3DX(horiz ? mid : fixedCenterPx),
      baseY + 0.058,
      to3DZ(horiz ? fixedCenterPx : mid),
    );
    if (!horiz) sw.rotation.y = Math.PI / 2;
    sw.receiveShadow = true;
    group.add(sw);

    const curbGeo = new THREE.BoxGeometry(len3, 0.17, curbWidth3);
    scaleBoxUVs(curbGeo, len3, 0.17, curbWidth3, 1.6, 0.8);
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(
      to3DX(horiz ? mid : curbEdgePx),
      baseY + 0.075,
      to3DZ(horiz ? curbEdgePx : mid),
    );
    if (!horiz) curb.rotation.y = Math.PI / 2;
    curb.receiveShadow = true;
    group.add(curb);
  };

  const emitCurbOnlyStrip = (horiz: boolean, curbEdgePx: number, aPx: number, bPx: number) => {
    const lenPx = bPx - aPx;
    if (lenPx < 1.5) return;
    const len3 = lenPx * WORLD_SCALE;
    const mid = (aPx + bPx) * 0.5;
    const curbGeo = new THREE.BoxGeometry(len3, 0.17, curbWidth3);
    scaleBoxUVs(curbGeo, len3, 0.17, curbWidth3, 1.6, 0.8);
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(
      to3DX(horiz ? mid : curbEdgePx),
      baseY + 0.075,
      to3DZ(horiz ? curbEdgePx : mid),
    );
    if (!horiz) curb.rotation.y = Math.PI / 2;
    curb.receiveShadow = true;
    group.add(curb);
  };

  // Emit single non-overlapping asphalt intersection pads for every non-roundabout H×V crossing
  for (const h of hRoads) {
    for (const v of vRoads) {
      if (v.x < h.x1 - 1 || v.x > h.x2 + 1 || h.y < v.y1 - 1 || h.y > v.y2 + 1) continue;
      if (v.withSidewalks === false) continue; // Driveways terminate cleanly at north edge of y=460
      const isRb = roundabouts.some((rb) => Math.hypot(rb.cx - v.x, rb.cy - h.y) < 30);
      if (isRb) continue;
      const w3 = v.w * WORLD_SCALE;
      const d3 = h.w * WORLD_SCALE;
      const padGeo = new THREE.BoxGeometry(w3, 0.08, d3);
      scaleBoxUVs(padGeo, w3, 0.08, d3, 3.2);
      const pad = new THREE.Mesh(padGeo, asphaltMat);
      pad.position.set(to3DX(v.x), baseY + 0.016, to3DZ(h.y));
      pad.receiveShadow = true;
      group.add(pad);
    }
  }

  // Horizontal road asphalt spans + sidewalks + curbs + streetlights
  for (const h of hRoads) {
    const halfW = h.w * 0.5;
    const asphaltCuts: [number, number][] = [];
    for (const v of vRoads) {
      if (v.withSidewalks === false) continue;
      if (h.y >= v.y1 - 1 && h.y <= v.y2 + 1) {
        asphaltCuts.push([v.x - v.w * 0.5, v.x + v.w * 0.5]);
      }
    }
    for (const rb of roundabouts) {
      if (Math.abs(h.y - rb.cy) < 20) {
        const rbAsphCut = (rb.outerR * 0.72) / WORLD_SCALE;
        asphaltCuts.push([rb.cx - rbAsphCut, rb.cx + rbAsphCut]);
      }
    }
    for (const [a, b] of subtractIntervals(h.x1, h.x2, asphaltCuts)) {
      emitAsphaltSpan(true, h.y, a, b, h.w);
    }

    if (h.withSidewalks !== false) {
      for (const side of [-1, 1] as const) {
        const swCenterY = h.y + side * (halfW + swWidthPx * 0.5);
        const curbY = h.y + side * (halfW + 1.0);
        const swCuts: [number, number][] = [];
        for (const v of vRoads) {
          const touchesSide =
            side < 0 ? v.y1 < h.y - halfW - 0.5 && v.y2 >= h.y - halfW - 2 : v.y2 > h.y + halfW + 0.5 && v.y1 <= h.y + halfW + 2;
          if (touchesSide) {
            swCuts.push([v.x - v.w * 0.5, v.x + v.w * 0.5]);
          }
        }
        for (const rb of roundabouts) {
          if (Math.abs(h.y - rb.cy) < 20) {
            const rcPx = (rb.outerR + 0.15) / WORLD_SCALE;
            const dxEdge = Math.sqrt(Math.max(0, rcPx * rcPx - halfW * halfW));
            swCuts.push([rb.cx - dxEdge, rb.cx + dxEdge]);
          }
        }
        // Extend outer NW/NE/SW/SE ring & Arenal outer corners cleanly around vertical sidewalk edges
        const isOuterCap =
          h.y === 460 ||
          h.y === 1480 ||
          (h.y === 810 && side < 0) ||
          (h.y === 1130 && side > 0);
        const extL = isOuterCap ? swWidthPx : 0;
        const extR = isOuterCap ? swWidthPx : 0;
        for (const [a, b] of subtractIntervals(h.x1 - extL, h.x2 + extR, swCuts)) {
          emitSidewalkStrip(true, swCenterY, curbY, a, b);
        }
      }
    }

    for (let px = h.x1 + 135; px < h.x2 - 135; px += 195) {
      if (vRoads.some((v) => Math.abs(v.x - px) < v.w * 0.85)) continue;
      if (roundabouts.some((rb) => Math.hypot(rb.cx - px, rb.cy - h.y) < rb.outerR / WORLD_SCALE + 35)) continue;
      for (const side of [-1, 1]) {
        const py = h.y + side * (halfW + 12);
        const lampYaw = side < 0 ? -Math.PI / 2 : Math.PI / 2;
        lampPositions.push([px, py, lampYaw]);
      }
    }
  }

  // Vertical road asphalt spans + sidewalks + curbs + streetlights
  for (const v of vRoads) {
    const halfW = v.w * 0.5;
    const asphaltCuts: [number, number][] = [];
    for (const h of hRoads) {
      if (v.x >= h.x1 - 1 && v.x <= h.x2 + 1) {
        asphaltCuts.push([h.y - h.w * 0.5, h.y + h.w * 0.5]);
      }
    }
    for (const rb of roundabouts) {
      if (Math.abs(v.x - rb.cx) < 20) {
        const rbAsphCut = (rb.outerR * 0.72) / WORLD_SCALE;
        asphaltCuts.push([rb.cy - rbAsphCut, rb.cy + rbAsphCut]);
      }
    }
    for (const [a, b] of subtractIntervals(v.y1, v.y2, asphaltCuts)) {
      emitAsphaltSpan(false, v.x, a, b, v.w, v.withSidewalks !== false);
    }

    if (v.withSidewalks !== false) {
      for (const side of [-1, 1] as const) {
        const swCenterX = v.x + side * (halfW + swWidthPx * 0.5);
        const curbX = v.x + side * (halfW + 1.0);
        const swCuts: [number, number][] = [];
        const curbCuts: [number, number][] = [];
        for (const h of hRoads) {
          const touchesSide =
            side < 0 ? h.x1 < v.x - halfW - 0.5 && h.x2 >= v.x - halfW - 2 : h.x2 > v.x + halfW + 0.5 && h.x1 <= v.x + halfW + 2;
          if (touchesSide) {
            swCuts.push([h.y - h.w * 0.5 - swWidthPx, h.y + h.w * 0.5 + swWidthPx]);
            curbCuts.push([h.y - h.w * 0.5, h.y + h.w * 0.5]);
          }
        }
        for (const rb of roundabouts) {
          if (Math.abs(v.x - rb.cx) < 20) {
            const rcPx = (rb.outerR + 0.15) / WORLD_SCALE;
            const dyEdge = Math.sqrt(Math.max(0, rcPx * rcPx - halfW * halfW));
            swCuts.push([rb.cy - dyEdge, rb.cy + dyEdge]);
            curbCuts.push([rb.cy - dyEdge, rb.cy + dyEdge]);
          }
        }
        // Emit V-sidewalk strictly between H-sidewalk outer edges (zero corner overlap!)
        for (const [a, b] of subtractIntervals(v.y1, v.y2, swCuts)) {
          const swGeo = new THREE.BoxGeometry(lenOrMin(b - a), 0.14, swWidth3);
          scaleBoxUVs(swGeo, lenOrMin(b - a), 0.14, swWidth3, 2.4);
          const sw = new THREE.Mesh(swGeo, sidewalkMat);
          sw.position.set(to3DX(swCenterX), baseY + 0.058, to3DZ((a + b) * 0.5));
          sw.rotation.y = Math.PI / 2;
          sw.receiveShadow = true;
          group.add(sw);
        }
        // Emit V-curb along V's asphalt edge (including the 16.5px corner sidewalk edge!)
        for (const [a, b] of subtractIntervals(v.y1, v.y2, curbCuts)) {
          emitCurbOnlyStrip(false, curbX, a, b);
        }
      }
    }

    if (v.withSidewalks !== false) {
      for (let py = v.y1 + 135; py < v.y2 - 135; py += 195) {
        if (hRoads.some((h) => Math.abs(h.y - py) < h.w * 0.85)) continue;
        if (roundabouts.some((rb) => Math.hypot(rb.cx - v.x, rb.cy - py) < rb.outerR / WORLD_SCALE + 35)) continue;
        for (const side of [-1, 1]) {
          const px = v.x + side * (halfW + 12);
          const lampYaw = side < 0 ? 0 : Math.PI;
          lampPositions.push([px, py, lampYaw]);
        }
      }
    }
  }

  function lenOrMin(px: number): number {
    return Math.max(0.15, px * WORLD_SCALE);
  }

  // Zebra crosswalks & stop lines (pulled cleanly outside roundabout outer diameters)
  const addCrosswalk = (px: number, py: number, horiz: boolean, roadHalfSpan = 2.3) => {
    const g = new THREE.Group();
    g.position.set(to3DX(px), baseY + 0.074, to3DZ(py));
    if (!horiz) g.rotation.y = Math.PI / 2;
    for (let s = -roadHalfSpan; s <= roadHalfSpan + 0.01; s += 0.66) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.3), laneWhiteMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.z = s;
      g.add(bar);
    }
    const stopLine = new THREE.Mesh(new THREE.PlaneGeometry(0.16, roadHalfSpan * 2 + 0.45), laneWhiteMat);
    stopLine.rotation.x = -Math.PI / 2;
    stopLine.position.x = 1.18;
    g.add(stopLine);
    group.add(g);
  };
  for (const [cx, cy, h, span] of [
    [-1520, 882, false, 2.3],
    [-1520, 1058, false, 2.3],
    [-1608, 970, true, 2.3],
    [-1860, 912, false, 2.1],
    [-1860, 1028, false, 2.1],
    [-1995, 970, true, 2.3],
    [-2055, 870, false, 1.8],
    [-2240, 755, false, 2.1],
    [-2240, 1185, false, 2.1],
    [-2640, 912, false, 2.1],
    [-2640, 1028, false, 2.1],
    [-2640, 1422, false, 2.1],
    [-3040, 886, false, 2.3],
    [-2240, 1392, false, 2.1],
    [-2240, 548, false, 2.1],
  ] as [number, number, boolean, number][]) {
    addCrosswalk(cx, cy, h, span);
  }

  // Roundabouts with segmented curbs open at road entries, textured asphalt/grass & palm plinths
  const rbAsphaltMat = asphaltMat.clone();
  rbAsphaltMat.polygonOffset = true;
  rbAsphaltMat.polygonOffsetFactor = -1;
  rbAsphaltMat.polygonOffsetUnits = -1;

  for (const rb of roundabouts) {
    const rg = new THREE.Group();
    rg.position.set(to3DX(rb.cx), baseY, to3DZ(rb.cy));

    const outerGeo = new THREE.CylinderGeometry(rb.outerR, rb.outerR + 0.25, 0.12, 44);
    scaleCylinderUVs(outerGeo, rb.outerR, 0.12, 3.2);
    const outer = new THREE.Mesh(outerGeo, rbAsphaltMat);
    outer.position.y = 0.0;
    outer.receiveShadow = true;
    rg.add(outer);

    // Segmented outer roundabout curbs: leave every road entrance completely unobstructed!
    const sortedOpen = [...rb.openings].sort((a, b) => a.ang - b.ang);
    for (let i = 0; i < sortedOpen.length; i++) {
      const curr = sortedOpen[i];
      const next = sortedOpen[(i + 1) % sortedOpen.length];
      const startAng = curr.ang + curr.halfSpan;
      const endAng = (i === sortedOpen.length - 1 ? next.ang + Math.PI * 2 : next.ang) - next.halfSpan;
      const arcLen = endAng - startAng;
      if (arcLen <= 0.12) continue;
      const arcSegs = Math.max(4, Math.round(arcLen * 12));
      const curbArc = new THREE.Mesh(
        new THREE.TorusGeometry(rb.outerR + 0.15, 0.15, 8, arcSegs, arcLen),
        curbMat,
      );
      curbArc.rotation.x = Math.PI / 2;
      curbArc.rotation.z = startAng;
      curbArc.position.y = 0.095;
      curbArc.receiveShadow = true;
      rg.add(curbArc);
    }

    const islandGeo = new THREE.CylinderGeometry(rb.islandR, rb.islandR + 0.22, 0.28, 32);
    scaleCylinderUVs(islandGeo, rb.islandR, 0.28, 3.0);
    const island = new THREE.Mesh(islandGeo, grassParkMat);
    island.position.y = 0.12;
    island.receiveShadow = true;
    const innerCurb = new THREE.Mesh(new THREE.TorusGeometry(rb.islandR + 0.08, 0.14, 8, 32), ashlarTrimMat);
    innerCurb.rotation.x = Math.PI / 2;
    innerCurb.position.y = 0.21;
    const plinthGeo = new THREE.CylinderGeometry(0.82, 1.08, 0.58, 12);
    scaleCylinderUVs(plinthGeo, 1.08, 0.58, 1.8);
    const plinth = new THREE.Mesh(plinthGeo, ostioneraMat);
    plinth.position.y = 0.48;
    plinth.castShadow = !isSoftwareGl;
    const rimGeo = new THREE.CylinderGeometry(0.95, 0.92, 0.14, 12);
    scaleCylinderUVs(rimGeo, 0.95, 0.14, 1.8);
    const rim = new THREE.Mesh(rimGeo, ashlarTrimMat);
    rim.position.y = 0.78;
    rg.add(island, innerCurb, plinth, rim);
    group.add(rg);

    jerezTrees.push({ x: rb.cx, y: rb.cy, r: 24, kind: 'palm' });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      grassTuftPositions.push([rb.cx + Math.cos(a) * 18, rb.cy + Math.sin(a) * 18, 0.9]);
    }
    circleColliders.push({ cx: rb.cx, cy: rb.cy, r: Math.round(rb.islandR / WORLD_SCALE) });
  }

  // Animated traffic lights
  const addTrafficLight = (px: number, py: number, yaw: number, phase: number) => {
    const tg = new THREE.Group();
    tg.position.set(to3DX(px), baseY, to3DZ(py));
    tg.rotation.y = yaw;
    addBox(tg, 0.16, 0.22, 0.16, 0, 0, 0, curbMat);
    addBox(tg, 0.13, 3.3, 0.13, 0, 0.2, 0, darkIronMat);
    addBox(tg, 0.1, 0.1, 1.48, 0, 3.22, 0.72, darkIronMat);
    addBox(tg, 0.3, 0.88, 0.3, 0, 2.8, 1.38, darkIronMat);
    const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const amberMat = new THREE.MeshBasicMaterial({ color: 0x3f2e08 });
    const greenMat = new THREE.MeshBasicMaterial({ color: 0x052e16 });
    const lGeo = new THREE.CircleGeometry(0.088, 12);
    for (const [m, ly] of [
      [redMat, 3.48],
      [amberMat, 3.24],
      [greenMat, 3.0],
    ] as [THREE.MeshBasicMaterial, number][]) {
      const lm = new THREE.Mesh(lGeo, m);
      lm.position.set(0.16, ly, 1.38);
      lm.rotation.y = Math.PI / 2;
      tg.add(lm);
    }
    group.add(tg);
    trafficLightBulbs.push({ red: redMat, amber: amberMat, green: greenMat, phase });
  };
  addTrafficLight(-1808, 916, 0, 0);
  addTrafficLight(-1912, 1024, Math.PI, Math.PI);
  addTrafficLight(-2588, 916, 0, 1.1);
  addTrafficLight(-2692, 1024, Math.PI, 4.2);
  addTrafficLight(-2588, 1426, 0, 2.4);
  addTrafficLight(-1808, 1426, 0, 0.6);

  // Welcome Highway Overhead Arch (dual single-sided East/West faces + South-facing camera banner)
  {
    const g = new THREE.Group();
    g.position.set(to3DX(-1375), baseY, to3DZ(970));
    addBox(g, 0.38, 5.4, 0.38, 0, 0, -4.5, darkIronMat, true);
    addBox(g, 0.38, 5.4, 0.38, 0, 0, 4.5, darkIronMat, true);
    addBox(g, 0.32, 0.36, 9.4, 0, 5.05, 0, darkIronMat, true);
    const signTex = makeSignTexture(
      'JEREZ DE LA FRONTERA',
      'CATEDRAL · PLAZA DEL ARENAL · BODEGAS · ÁREA SUR',
      '#0A2C5C',
      '#FFFFFF',
      '#FBBF24',
      anisotropy,
    );
    // Solid sign cabinet spanning road with separate non-mirrored East & West single-sided faces
    addBox(g, 0.28, 1.92, 7.6, 0, 4.09, 0, darkIronMat, true);
    const boardEast = new THREE.Mesh(
      new THREE.PlaneGeometry(7.4, 1.8),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    boardEast.position.set(0.16, 5.05, 0);
    boardEast.rotation.y = Math.PI / 2;
    const boardWest = new THREE.Mesh(
      new THREE.PlaneGeometry(7.4, 1.8),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    boardWest.position.set(-0.16, 5.05, 0);
    boardWest.rotation.y = -Math.PI / 2;
    // South-facing banner mounted above south portal pillar so text reads straight from camera
    addBox(g, 5.8, 1.24, 0.22, 0, 5.48, 4.55, darkIronMat, true);
    const boardSouth = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.12),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    boardSouth.position.set(0, 6.1, 4.68);
    g.add(boardEast, boardWest, boardSouth);
    group.add(g);
  }

  // ---------------------------------------------------------------------------
  // 2. LANDMARK 1: CATEDRAL DE JEREZ — (-2440, 648)
  // ---------------------------------------------------------------------------
  {
    const cx = -2440;
    const cy = 648;
    const g = new THREE.Group();
    g.position.set(to3DX(cx), baseY, to3DZ(cy));

    addBox(g, 21.2, 0.16, 16.6, 0, 0.02, 0, plazaTileMat, false, 5.4);
    for (let st = 0; st < 4; st++) {
      addBox(g, 11.8 - st * 0.4, 0.14, 0.72, 0, st * 0.14, 6.2 - st * 0.55, ashlarTrimMat, false, 2.4);
    }

    const bodyY = 0.56;
    addBox(g, 13.8, 5.4, 10.6, 0, bodyY, -0.4, ostioneraMat, true, 3.2);
    addBox(g, 6.6, 8.2, 10.4, 0, bodyY, -0.4, ostioneraMat, true, 3.2);
    // Clerestory side windows + flying buttresses & ornate stone pinnacles
    for (const side of [-1, 1]) {
      for (const bz of [-4.2, -1.8, 0.6, 3.0]) {
        addBox(g, 1.45, 6.2, 0.78, side * 6.55, bodyY, bz, ashlarTrimMat, true, 2.4);
        addBox(g, 0.25, 2.2, 0.65, side * 3.32, bodyY + 5.6, bz, glassBlueMat);
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.15, 4), ashlarTrimMat);
        fin.position.set(side * 6.55, bodyY + 6.75, bz);
        fin.rotation.y = Math.PI / 4;
        g.add(fin);
      }
      addBox(g, 1.05, 0.65, 11.0, side * 6.95, bodyY + 5.2, -0.4, ashlarTrimMat, false, 2.4);
      addBox(g, 0.72, 0.55, 10.6, side * 3.35, bodyY + 8.1, -0.4, ashlarTrimMat, false, 2.4);
    }

    // Baroque Main South Facade
    addBox(g, 14.5, 6.1, 1.15, 0, bodyY, 4.9, ostioneraMat, true, 3.2);
    addBox(g, 7.7, 9.6, 1.25, 0, bodyY, 4.95, ostioneraMat, true, 3.2);
    for (const px of [-6.4, -3.5, -1.4, 1.4, 3.5, 6.4]) {
      const hPil = Math.abs(px) < 4 ? 9.4 : 6.0;
      addBox(g, 0.56, hPil, 1.5, px, bodyY, 5.08, ashlarTrimMat, false, 2.4);
      addBox(g, 0.72, 0.36, 1.66, px, bodyY + hPil, 5.08, ashlarTrimMat, false, 2.0);
    }
    for (const dx of [-3.6, 0, 3.6]) {
      const wD = dx === 0 ? 1.85 : 1.15;
      const hD = dx === 0 ? 3.2 : 2.3;
      addBox(g, wD, hD, 0.24, dx, bodyY, 5.56, woodMat);
      const arch = new THREE.Mesh(
        new THREE.CylinderGeometry(wD * 0.52, wD * 0.52, 0.26, 16),
        ashlarTrimMat,
      );
      arch.rotation.x = Math.PI / 2;
      arch.position.set(dx, bodyY + hD, 5.55);
      g.add(arch);
    }
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.28, 24), glassBlueMat);
    rose.rotation.x = Math.PI / 2;
    rose.position.set(0, bodyY + 6.45, 5.62);
    const roseRim = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.18, 8, 24), ashlarTrimMat);
    roseRim.position.set(0, bodyY + 6.45, 5.68);
    g.add(rose, roseRim);
    // Baroque Main Triangular Pediment (proper ExtrudeGeometry flush with central bay — zero skewed cone!)
    const entabY = bodyY + 9.52;
    addBox(g, 8.48, 0.42, 1.74, 0, entabY, 5.05, ashlarTrimMat, true, 2.4);
    addBox(g, 8.15, 0.14, 1.56, 0, entabY - 0.14, 5.02, ashlarTrimMat, false, 2.4);

    const pedBaseY = entabY + 0.42;
    const pedHalfW = 3.76;
    const pedH = 2.02;
    const tympShape = new THREE.Shape();
    tympShape.moveTo(-pedHalfW, 0);
    tympShape.lineTo(0, pedH);
    tympShape.lineTo(pedHalfW, 0);
    tympShape.closePath();
    const tympGeo = new THREE.ExtrudeGeometry(tympShape, { depth: 1.24, bevelEnabled: false });
    tympGeo.translate(0, 0, -0.62);
    tympGeo.computeVertexNormals();
    const tymp = new THREE.Mesh(tympGeo, ostioneraMat);
    tymp.position.set(0, pedBaseY, 4.95);
    tymp.castShadow = !isSoftwareGl;
    tymp.receiveShadow = true;
    g.add(tymp);

    // Molded ashlar raking cornice slopes hugging both sides of the triangular tympanum
    const rakingRun = 4.28;
    const rakingRise = 2.24;
    const rakingLen = Math.hypot(rakingRun, rakingRise);
    const rakingAng = Math.atan2(rakingRise, rakingRun);
    for (const side of [-1, 1] as const) {
      const corniceGeo = new THREE.BoxGeometry(rakingLen + 0.24, 0.34, 1.72);
      scaleBoxUVs(corniceGeo, rakingLen + 0.24, 0.34, 1.72, 2.4);
      const cornice = new THREE.Mesh(corniceGeo, ashlarTrimMat);
      cornice.position.set(side * (rakingRun * 0.5), pedBaseY + rakingRise * 0.5 + 0.08, 5.04);
      cornice.rotation.z = -side * rakingAng;
      cornice.castShadow = !isSoftwareGl;
      cornice.receiveShadow = true;
      g.add(cornice);

      // Corner Baroque stone acroteria finials
      addBox(g, 0.52, 0.36, 0.52, side * 3.92, pedBaseY, 5.1, ashlarTrimMat, true);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), ashlarTrimMat);
      orb.position.set(side * 3.92, pedBaseY + 0.54, 5.1);
      g.add(orb);
    }
    // Small sculpted pedestal & cross finial at pediment apex
    addBox(g, 0.48, 0.45, 0.48, 0, pedBaseY + rakingRise + 0.08, 5.04, ashlarTrimMat, true);
    addBox(g, 0.12, 1.12, 0.12, 0, pedBaseY + rakingRise + 0.5, 5.04, goldMat);
    addBox(g, 0.62, 0.12, 0.12, 0, pedBaseY + rakingRise + 1.12, 5.04, goldMat);

    // Octagonal Crossing Drum, Ribs & Dome
    const drumGeo = new THREE.CylinderGeometry(2.95, 3.12, 3.15, 8);
    scaleCylinderUVs(drumGeo, 3.12, 3.15, 3.2);
    const drum = new THREE.Mesh(drumGeo, ostioneraMat);
    drum.position.set(0, bodyY + 9.4, -1.6);
    drum.castShadow = !isSoftwareGl;
    g.add(drum);
    const drumCorniceGeo = new THREE.CylinderGeometry(3.34, 3.15, 0.45, 8);
    scaleCylinderUVs(drumCorniceGeo, 3.34, 0.45, 2.4);
    const drumCornice = new THREE.Mesh(drumCorniceGeo, ashlarTrimMat);
    drumCornice.position.set(0, bodyY + 10.95, -1.6);
    g.add(drumCornice);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.5, 0.22), glassBlueMat);
      win.position.set(Math.cos(a) * 2.98, bodyY + 9.35, -1.6 + Math.sin(a) * 2.98);
      win.rotation.y = -a + Math.PI / 2;
      g.add(win);
      // Raised stone ribs curving over dome silhouette
      const rib = new THREE.Mesh(new THREE.TorusGeometry(2.98, 0.08, 6, 16, Math.PI * 0.5), ashlarTrimMat);
      rib.position.set(0, bodyY + 11.1, -1.6);
      rib.rotation.y = a;
      rib.scale.set(1, 1.25, 1);
      g.add(rib);
    }
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.95, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      slateDomeMat,
    );
    dome.position.set(0, bodyY + 11.1, -1.6);
    dome.scale.set(1, 1.25, 1);
    dome.castShadow = !isSoftwareGl;
    g.add(dome);
    const lanternGeo = new THREE.CylinderGeometry(0.66, 0.72, 1.55, 8);
    scaleCylinderUVs(lanternGeo, 0.72, 1.55, 2.0);
    const lantern = new THREE.Mesh(lanternGeo, ashlarTrimMat);
    lantern.position.set(0, bodyY + 15.1, -1.6);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.2, 8), slateDomeMat);
    cap.position.set(0, bodyY + 16.38, -1.6);
    addBox(g, 0.14, 1.35, 0.14, 0, bodyY + 16.85, -1.6, goldMat);
    addBox(g, 0.82, 0.14, 0.14, 0, bodyY + 17.65, -1.6, goldMat);
    g.add(lantern, cap);

    // Freestanding Iconic Bell Tower
    const tx = 8.4;
    const tz = 4.6;
    addBox(g, 3.65, 8.8, 3.65, tx, 0.18, tz, ostioneraMat, true, 3.2);
    addBox(g, 4.0, 0.5, 4.0, tx, 8.8, tz, ashlarTrimMat, false, 2.4);
    const belfryGeo = new THREE.CylinderGeometry(1.58, 1.68, 4.5, 8);
    scaleCylinderUVs(belfryGeo, 1.68, 4.5, 3.0);
    const belfry = new THREE.Mesh(belfryGeo, ostioneraMat);
    belfry.position.set(tx, 11.4, tz);
    belfry.castShadow = !isSoftwareGl;
    g.add(belfry);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.58, 10), bronzeMat);
      bell.position.set(tx + Math.cos(a) * 1.36, 11.35, tz + Math.sin(a) * 1.36);
      g.add(bell);
    }
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.72, 3.65, 8), roofTileMat);
    spire.position.set(tx, 15.4, tz);
    spire.castShadow = !isSoftwareGl;
    addBox(g, 0.12, 1.15, 0.12, tx, 17.05, tz, goldMat);
    addBox(g, 0.65, 0.12, 0.12, tx, 17.7, tz, goldMat);
    g.add(spire);

    group.add(g);
    boxColliders.push({ minX: cx - 102, maxX: cx + 102, minY: cy - 75, maxY: cy + 56 });
    boxColliders.push({ minX: cx + 78, maxX: cx + 132, minY: cy + 32, maxY: cy + 84 });
    addHitProxy('jerez-catedral', cx, cy, 22, 18, 16);
    addPublicLabel('Catedral de Jerez', cx, cy + 12, 19.6, {
      church: true,
      subText: 'Iglesia independiente · Ofrendas',
    });
    jerezTrees.push({ x: cx - 122, y: cy + 78, r: 22, kind: 'palm' });
    jerezTrees.push({ x: cx + 128, y: cy - 68, r: 24, kind: 'orange' });
  }

  // ---------------------------------------------------------------------------
  // 3. LANDMARK 2: PLAZA DEL ARENAL — (-2240, 970)
  // ---------------------------------------------------------------------------
  {
    const cx = -2240;
    const cy = 970;
    const g = new THREE.Group();
    g.position.set(to3DX(cx), baseY, to3DZ(cy));

    const sqGeo = new THREE.BoxGeometry(22.0, 0.14, 18.0);
    scaleBoxUVs(sqGeo, 22.0, 0.14, 18.0, 2.6);
    const square = new THREE.Mesh(sqGeo, plazaTileMat);
    square.position.y = 0.058;
    square.receiveShadow = true;
    g.add(square);

    const arenalCenterMat = (() => {
      const s = 512;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = s;
      b.height = s;
      const bCtx = b.getContext('2d')!;
      ctx.fillStyle = '#7E5834';
      ctx.fillRect(0, 0, s, s);
      bCtx.fillStyle = '#383838';
      bCtx.fillRect(0, 0, s, s);
      const rows = 10;
      const rh = s / rows;
      const brickTones = ['#D29456', '#C48548', '#DB9F62', '#B97B40', '#CC8D50'];
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * 44;
        for (let x = -88; x < s + 88; x += 88) {
          ctx.fillStyle = brickTones[(r * 7 + Math.abs(Math.floor(x / 88)) * 3) % brickTones.length];
          ctx.fillRect(x + off + 3, r * rh + 3, 82, rh - 6);
          ctx.fillStyle = 'rgba(255,232,196,0.16)';
          ctx.fillRect(x + off + 4, r * rh + 4, 80, 4);
          bCtx.fillStyle = '#D4D4D4';
          bCtx.fillRect(x + off + 3, r * rh + 3, 82, rh - 6);
        }
      }
      for (let i = 0; i < 1000; i++) {
        const x = (i * 113) % s;
        const y = (i * 197) % s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,205,0.09)' : 'rgba(68,40,18,0.12)';
        ctx.fillRect(x, y, 3, 3);
      }
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = anisotropy;
      const bumpMap = new THREE.CanvasTexture(b);
      bumpMap.colorSpace = THREE.NoColorSpace;
      bumpMap.wrapS = THREE.RepeatWrapping;
      bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.anisotropy = anisotropy;
      return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.16,
        roughness: 0.82,
      });
    })();
    const bfGeo = new THREE.BoxGeometry(10.8, 0.16, 10.8);
    scaleBoxUVs(bfGeo, 10.8, 0.16, 10.8, 3.2);
    const borderFrame = new THREE.Mesh(bfGeo, arenalCenterMat);
    borderFrame.position.y = 0.068;
    borderFrame.receiveShadow = true;
    g.add(borderFrame);

    // Monumental Equestrian Statue (Monumento ecuestre en bronce sobre pedestal)
    addBox(g, 3.85, 0.56, 4.65, 0, 0.12, 0, ashlarTrimMat, true, 2.4);
    addBox(g, 2.55, 2.85, 3.45, 0, 0.65, 0, ostioneraMat, true, 2.4);
    addBox(g, 2.9, 0.32, 3.8, 0, 3.42, 0, ashlarTrimMat, false, 2.4);
    for (const side of [-1, 1]) {
      addBox(g, 0.08, 1.15, 1.85, side * 1.3, 1.55, 0, bronzeMat);
    }
    const statue = new THREE.Group();
    statue.position.set(0, 3.74, 0);
    addBox(statue, 0.72, 0.78, 1.75, 0, 0.85, 0, bronzeMat, true);
    const neck = addBox(statue, 0.42, 0.95, 0.52, 0, 1.35, 0.85, bronzeMat, true);
    neck.rotation.x = 0.55;
    addBox(statue, 0.36, 0.38, 0.72, 0, 1.98, 1.28, bronzeMat, true);
    const tail = addBox(statue, 0.18, 0.85, 0.24, 0, 0.75, -0.95, bronzeMat);
    tail.rotation.x = -0.35;
    for (const [lx, lz, lift] of [
      [-0.24, 0.66, 0.22],
      [0.24, 0.66, 0],
      [-0.24, -0.64, 0],
      [0.24, -0.64, 0],
    ]) {
      addBox(statue, 0.16, 0.9 - lift, 0.16, lx, lift, lz, bronzeMat);
    }
    addBox(statue, 0.46, 0.76, 0.36, 0, 1.62, -0.05, bronzeMat, true);
    const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), bronzeMat);
    rHead.position.set(0, 2.58, -0.05);
    statue.add(rHead);
    const swordArm = addBox(statue, 0.14, 0.58, 0.14, 0.34, 2.05, 0.18, bronzeMat);
    swordArm.rotation.x = -0.5;
    g.add(statue);

    // TWIN HYPER-REAL AZULEJO FOUNTAINS (same quality as Alameda de Alcalá!)
    for (const fx of [-6.4, 6.4]) {
      const f = createHyperRealFountainGroup(
        textures.water,
        textures.waterBump,
        anisotropy,
        0.72,
      );
      f.group.position.set(fx, 0.12, 0);
      g.add(f.group);
      dynamicObjects.push(f.group);
      fountainAnimators.push(f.animate);
      circleColliders.push({
        cx: cx + fx / WORLD_SCALE,
        cy,
        r: Math.round(2.5 / WORLD_SCALE),
      });
    }

    // Perimeter planter beds with real palms & wildflower grass tufts
    for (const [tx, tz] of [
      [-8.4, -6.4],
      [-4.2, -6.4],
      [4.2, -6.4],
      [8.4, -6.4],
      [-8.4, 6.4],
      [-4.2, 6.4],
      [4.2, 6.4],
      [8.4, 6.4],
    ]) {
      addBox(g, 2.15, 0.24, 2.15, tx, 0.06, tz, ashlarTrimMat, false, 2.4);
      addBox(g, 1.82, 0.28, 1.82, tx, 0.08, tz, grassParkMat, false, 3.0);
      const tpx = cx + tx / WORLD_SCALE;
      const tpy = cy + tz / WORLD_SCALE;
      jerezTrees.push({ x: tpx, y: tpy, r: 22, kind: Math.abs(tx) > 6 ? 'palm' : 'orange' });
      grassTuftPositions.push([tpx - 6, tpy - 5, 0.72], [tpx + 6, tpy + 5, 0.68]);
    }
    for (const bx of [-6.5, -2.5, 2.5, 6.5]) {
      benchPositions.push([cx + bx / WORLD_SCALE, cy - 50, 0]);
      benchPositions.push([cx + bx / WORLD_SCALE, cy + 50, Math.PI]);
    }
    binPositions.push([cx - 102, cy - 32], [cx + 102, cy + 32], [cx - 102, cy + 32], [cx + 102, cy - 32]);

    // Outdoor café terraces with striped umbrellas, round marble tables & wooden chairs
    for (const ux of [-7.2, -4.8, 4.8, 7.2]) {
      for (const uz of [-4.2, 4.2]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.05, 8), darkIronMat);
        pole.position.set(ux, 1.12, uz);
        const umb = new THREE.Mesh(
          new THREE.ConeGeometry(1.16, 0.45, 8),
          (ux + uz) > 0 ? umbrellaCreamStripe : umbrellaWhiteMat,
        );
        umb.position.set(ux, 2.08, uz);
        umb.castShadow = !isSoftwareGl;
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.07, 12), ashlarTrimMat);
        tbl.position.set(ux, 0.74, uz);
        const tblLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.64, 8), darkIronMat);
        tblLeg.position.set(ux, 0.42, uz);
        g.add(pole, umb, tbl, tblLeg);
        for (const ch of [-0.62, 0.62]) {
          addBox(g, 0.34, 0.06, 0.34, ux + ch, 0.44, uz, woodMat);
          addBox(g, 0.06, 0.36, 0.34, ux + ch + (ch > 0 ? 0.14 : -0.14), 0.52, uz, woodMat);
        }
      }
    }

    group.add(g);
    circleColliders.push({ cx, cy, r: 26 });
    addHitProxy('jerez-plaza-arenal', cx, cy, 12, 8, 12);
    addPublicLabel('Plaza del Arenal', cx, cy, 8.8);
  }

  // ---------------------------------------------------------------------------
  // 4. LANDMARK 3: EL GALLO AZUL — (-1961, 752)
  // ---------------------------------------------------------------------------
  {
    const cx = -1961;
    const cy = 752;
    const g = new THREE.Group();
    g.position.set(to3DX(cx), baseY, to3DZ(cy));

    const plinthGeo = new THREE.CylinderGeometry(3.55, 3.65, 0.16, 24);
    scaleCylinderUVs(plinthGeo, 3.65, 0.16, 2.6);
    const plinth = new THREE.Mesh(plinthGeo, plazaTileMat);
    plinth.position.y = 0.06;
    plinth.receiveShadow = true;
    g.add(plinth);

    const gDrumGeo = new THREE.CylinderGeometry(2.75, 2.85, 3.25, 24);
    scaleCylinderUVs(gDrumGeo, 2.85, 3.25, 3.6);
    const groundDrum = new THREE.Mesh(gDrumGeo, whiteStuccoMat);
    groundDrum.position.y = 1.72;
    groundDrum.castShadow = !isSoftwareGl;
    groundDrum.receiveShadow = true;
    g.add(groundDrum);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.1, 0.34), glassBlueMat);
      arch.position.set(Math.cos(a) * 2.74, 1.25, Math.sin(a) * 2.74);
      arch.rotation.y = -a + Math.PI / 2;
      g.add(arch);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.75, 10), ashlarTrimMat);
      col.position.set(Math.cos(a + Math.PI / 8) * 2.98, 1.45, Math.sin(a + Math.PI / 8) * 2.98);
      g.add(col);
    }

    // Real glazed painted Andalusian azulejo ceramic frieze + wrought-iron balcony balusters
    const balcFloorGeo = new THREE.CylinderGeometry(3.32, 3.05, 0.28, 24);
    scaleCylinderUVs(balcFloorGeo, 3.32, 0.28, 2.4);
    const balcFloor = new THREE.Mesh(balcFloorGeo, ashlarTrimMat);
    balcFloor.position.y = 3.38;
    const balcRail = new THREE.Mesh(new THREE.TorusGeometry(3.16, 0.1, 8, 28), darkIronMat);
    balcRail.rotation.x = Math.PI / 2;
    balcRail.position.y = 3.92;
    const tileBandGeo = new THREE.CylinderGeometry(2.8, 2.8, 0.62, 24);
    scaleCylinderUVs(tileBandGeo, 2.8, 0.62, 2.2);
    const tileBand = new THREE.Mesh(tileBandGeo, azulejoMat);
    tileBand.position.y = 3.1;
    g.add(balcFloor, balcRail, tileBand);
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI * 2) / 20;
      const bal = addBox(g, 0.06, 0.54, 0.06, Math.cos(a) * 3.16, 3.4, Math.sin(a) * 3.16, darkIronMat);
      bal.rotation.y = -a;
    }

    const uDrumGeo = new THREE.CylinderGeometry(2.5, 2.6, 3.28, 24);
    scaleCylinderUVs(uDrumGeo, 2.6, 3.28, 3.6);
    const upperDrum = new THREE.Mesh(uDrumGeo, whiteStuccoMat);
    upperDrum.position.y = 5.15;
    upperDrum.castShadow = !isSoftwareGl;
    g.add(upperDrum);
    const upperRing = new THREE.Mesh(new THREE.CylinderGeometry(2.82, 2.6, 0.36, 24), ochreTrimMat);
    upperRing.position.y = 6.72;
    g.add(upperRing);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.6, 0.24), glassBlueMat);
      win.position.set(Math.cos(a) * 2.52, 5.12, Math.sin(a) * 2.52);
      win.rotation.y = -a + Math.PI / 2;
      g.add(win);
    }

    const cupola = new THREE.Mesh(new THREE.ConeGeometry(2.85, 2.55, 20), roofTileMat);
    cupola.position.y = 8.1;
    cupola.castShadow = !isSoftwareGl;
    const goldMast = addBox(g, 0.1, 1.32, 0.1, 0, 9.2, 0, goldMat);
    const rooster = addBox(g, 0.7, 0.4, 0.16, 0.2, 10.35, 0, goldMat);
    g.add(cupola, goldMast, rooster);

    addBox(g, 4.0, 6.2, 3.1, 0.4, 0.16, -3.2, midFacadeMats[0], true);
    addBox(g, 4.25, 0.48, 3.35, 0.4, 6.35, -3.2, roofTileMat, false, 2.2);

    // Outdoor terrace umbrellas cleanly on the South plaza inside the block
    for (const ux of [-1.9, 1.9]) {
      const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6), darkIronMat);
      uPole.position.set(ux, 1.05, 4.6);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(1.0, 0.38, 8), umbrellaCreamStripe);
      umb.position.set(ux, 1.95, 4.6);
      g.add(uPole, umb);
    }

    group.add(g);
    circleColliders.push({ cx, cy, r: 36 });
    addHitProxy('jerez-gallo-azul', cx, cy, 10, 12, 10);
    addPublicLabel('El Gallo Azul', cx, cy, 13.0);
  }

  // ---------------------------------------------------------------------------
  // 5. LANDMARK 4: CENTRO COMERCIAL ÁREA SUR — (-2240, 160) [Top Central]
  //    Hyperrealistic architectural reproduction (L35 / Sonae Sierra):
  //    - Large-format white precast concrete panels w/ recessed expansion joints
  //    - Reflective multi-story curtain wall glazing w/ dark aluminum mullions
  //    - Iconic Cines Yelmo wing clad in multicolored metallic sandwich-panel mosaic
  //    - Cantilevered glass & steel main entrance marquee + bioclimatic louver terrace
  //    - Freestanding exterior signage totem tower beside west access driveway
  //    - Weathered parking lot w/ steel shade canopies (marquesinas), PMR stalls,
  //      crosswalks, bollards, dual-arm LED masts & landscaped curb islands
  // ---------------------------------------------------------------------------
  {
    const cx = -2240;
    const cy = 160;
    const mallZ = -8.56;
    const lotZ = 10.2;
    const g = new THREE.Group();
    g.position.set(to3DX(cx), baseY, to3DZ(cy));

    // Dedicated hyperrealistic PBR materials for Área Sur
    const precastTex = makePrecastConcreteTextures(anisotropy);
    precastTex.map.repeat.set(3.5, 1.3);
    precastTex.bumpMap.repeat.set(3.5, 1.3);
    precastTex.roughnessMap.repeat.set(3.5, 1.3);
    const precastWhiteMat = new THREE.MeshStandardMaterial({
      map: precastTex.map,
      bumpMap: precastTex.bumpMap,
      bumpScale: 0.14,
      roughnessMap: precastTex.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
    });

    const precastSideTex = makePrecastConcreteTextures(anisotropy);
    precastSideTex.map.repeat.set(2.0, 1.3);
    precastSideTex.bumpMap.repeat.set(2.0, 1.3);
    precastSideTex.roughnessMap.repeat.set(2.0, 1.3);
    const precastSideMat = new THREE.MeshStandardMaterial({
      map: precastSideTex.map,
      bumpMap: precastSideTex.bumpMap,
      bumpScale: 0.14,
      roughnessMap: precastSideTex.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
    });

    const curtainTex = makeCurtainWallTextures(anisotropy);
    const curtainGlassMat = new THREE.MeshStandardMaterial({
      map: curtainTex.map,
      bumpMap: curtainTex.bumpMap,
      bumpScale: 0.09,
      emissive: new THREE.Color(0xffdfa3),
      emissiveIntensity: 0,
      roughness: 0.14,
      metalness: 0.45,
      envMapIntensity: 1.35,
    });
    areaSurCurtainMatRef = curtainGlassMat;

    const canopyGlassMat = new THREE.MeshStandardMaterial({
      color: 0xaad0e6,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });

    const mosaicTex = makeCinemaMosaicTextures(anisotropy);
    mosaicTex.map.repeat.set(1.5, 1.15);
    mosaicTex.bumpMap.repeat.set(1.5, 1.15);
    const cinemaMosaicMat = new THREE.MeshStandardMaterial({
      map: mosaicTex.map,
      bumpMap: mosaicTex.bumpMap,
      bumpScale: 0.18,
      roughness: 0.34,
      metalness: 0.42,
    });

    const steelDarkMat = new THREE.MeshStandardMaterial({
      color: 0x22272f,
      metalness: 0.78,
      roughness: 0.34,
    });
    const steelGalvMat = new THREE.MeshStandardMaterial({
      color: 0x8e959e,
      metalness: 0.72,
      roughness: 0.32,
    });
    const louverWoodTex = makeWoodLouverTextures(anisotropy);
    const louverWoodAluMat = new THREE.MeshStandardMaterial({
      map: louverWoodTex.map,
      bumpMap: louverWoodTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.54,
      metalness: 0.16,
    });
    const solarPanelMat = new THREE.MeshStandardMaterial({
      color: 0x162436,
      roughness: 0.2,
      metalness: 0.76,
      envMapIntensity: 1.25,
    });
    const warmCeilingGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff1d4 });
    const ledStripMat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff });
    nightSignBasicMats.push(
      { mat: warmCeilingGlowMat, dayCol: new THREE.Color(0xd9ceb8), nightCol: new THREE.Color(0xfff4d6) },
      { mat: ledStripMat, dayCol: new THREE.Color(0xcfdbe6), nightCol: new THREE.Color(0xffffff) },
    );
    const pmrBlueMat = new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const parkAsphaltTex = makeParkingAsphaltTextures(anisotropy);
    const parkAsphaltMat = new THREE.MeshStandardMaterial({
      map: parkAsphaltTex.map,
      bumpMap: parkAsphaltTex.bumpMap,
      bumpScale: 0.11,
      roughness: 0.88,
      metalness: 0.04,
    });
    const gravelTex = makeGravelRoofTextures(anisotropy);
    const gravelRoofMat = new THREE.MeshStandardMaterial({
      map: gravelTex.map,
      bumpMap: gravelTex.bumpMap,
      bumpScale: 0.14,
      roughness: 0.94,
    });
    const graniteCurbMat = new THREE.MeshStandardMaterial({
      color: 0x9b9790,
      map: curbTex.map,
      bumpMap: curbTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.84,
    });
    const mallPromenadeMat = new THREE.MeshStandardMaterial({
      color: 0xd4cec2,
      map: plazaTileTex.map,
      bumpMap: plazaTileTex.bumpMap,
      bumpScale: 0.09,
      roughness: 0.82,
    });
    const interiorGlowMat = new THREE.MeshBasicMaterial({ color: 0xf7e1b5 });
    nightSignBasicMats.push({
      mat: interiorGlowMat,
      dayCol: new THREE.Color(0xb8a582),
      nightCol: new THREE.Color(0xffe8b5),
    });

    // -------------------------------------------------------------------------
    // A. PARKING LOT, ACCESS LANES, CROSSWALKS, PMR STALLS & PROMENADE
    // -------------------------------------------------------------------------
    const lotGeo = new THREE.BoxGeometry(36.0, 0.08, 15.8);
    scaleBoxUVs(lotGeo, 36.0, 0.08, 15.8, 4.2);
    const lot = new THREE.Mesh(lotGeo, parkAsphaltMat);
    lot.position.set(0, 0.02, lotZ);
    lot.receiveShadow = true;
    g.add(lot);

    // Subtle perimeter granite curbs along north, west, east edges (leaving dual driveways open at ±14.0)
    addBox(g, 20.6, 0.18, 0.34, 0, 0.02, 17.95, graniteCurbMat, false, 1.8);
    addBox(g, 1.5, 0.18, 0.34, -17.25, 0.02, 17.95, graniteCurbMat, false, 1.8);
    addBox(g, 1.5, 0.18, 0.34, 17.25, 0.02, 17.95, graniteCurbMat, false, 1.8);
    addBox(g, 0.34, 0.18, 15.8, -17.85, 0.02, lotZ, graniteCurbMat, false, 1.8);
    addBox(g, 0.34, 0.18, 15.8, 17.85, 0.02, lotZ, graniteCurbMat, false, 1.8);

    // Raised granite-paved pedestrian entrance promenade hugging front of mall
    const promGeo = new THREE.BoxGeometry(34.8, 0.14, 4.15);
    scaleBoxUVs(promGeo, 34.8, 0.14, 4.15, 2.6);
    const prom = new THREE.Mesh(promGeo, mallPromenadeMat);
    prom.position.set(0, 0.055, 0.32);
    prom.receiveShadow = true;
    g.add(prom);
    addBox(g, 34.8, 0.16, 0.22, 0, 0.02, 2.38, graniteCurbMat, false, 1.8);

    // Stainless steel protective bollards along the entire front promenade
    for (let bx = -15.4; bx <= 15.4; bx += 2.2) {
      if (Math.abs(bx) < 2.1) continue; // Keep central entrance crosswalk ramp completely open
      const bollard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.075, 0.72, 10),
        steelDarkMat,
      );
      bollard.position.set(bx, 0.48, 2.12);
      bollard.castShadow = !isSoftwareGl;
      g.add(bollard);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.08, 10), steelGalvMat);
      cap.position.set(bx, 0.84, 2.12);
      g.add(cap);
    }

    // Grand central pedestrian crosswalk aligning straight with main entrance doors
    for (let sx = -2.0; sx <= 2.0; sx += 0.66) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 2.8), laneWhiteMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(sx, 0.075, 9.95);
      g.add(bar);
    }
    // Central raised pedestrian refuge path from south lot to promenade
    addBox(g, 3.2, 0.06, 4.2, 0, 0.04, 5.2, mallPromenadeMat, false, 2.4);
    addBox(g, 3.2, 0.06, 4.2, 0, 0.04, 14.5, mallPromenadeMat, false, 2.4);

    // Crisp parking stall stripes + concrete wheel stops (west block & east block)
    const stallXOffsets = [-10.4, -7.8, -5.2, 5.2, 7.8, 10.4];
    for (const rowZ of [lotZ - 4.5, lotZ + 4.0]) {
      for (const blockCenter of [-7.8, 7.8]) {
        for (let i = 0; i <= 3; i++) {
          const lx = blockCenter - 3.9 + i * 2.6;
          const line = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 3.9), laneWhiteMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(lx, 0.072, rowZ);
          g.add(line);
        }
      }
      // Concrete wheel stops inside each bay
      const stopDir = rowZ < lotZ ? -1.45 : 1.45;
      for (const sx of stallXOffsets) {
        addBox(g, 1.48, 0.1, 0.14, sx, 0.06, rowZ + stopDir, graniteCurbMat, false, 1.4);
      }
    }

    // Blue PMR accessible parking stalls flanking the central entrance walkway (north row)
    for (const pmrX of [-2.85, 2.85]) {
      const bluePad = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 3.6), pmrBlueMat);
      bluePad.rotation.x = -Math.PI / 2;
      bluePad.position.set(pmrX, 0.068, lotZ - 4.5);
      g.add(bluePad);
      const borderL = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 3.9), laneWhiteMat);
      borderL.rotation.x = -Math.PI / 2;
      borderL.position.set(pmrX - 1.12, 0.074, lotZ - 4.5);
      const borderR = borderL.clone();
      borderR.position.x = pmrX + 1.12;
      g.add(borderL, borderR);
      addBox(g, 1.45, 0.1, 0.14, pmrX, 0.06, lotZ - 5.95, graniteCurbMat);
    }

    // Subtle painted directional arrows along the east-west parking drive aisle
    for (const ax of [-11.5, 11.5]) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.16), laneWhiteMat);
      shaft.rotation.x = -Math.PI / 2;
      shaft.position.set(ax, 0.073, lotZ - 0.25);
      g.add(shaft);
    }

    // -------------------------------------------------------------------------
    // B. CANTILEVERED STEEL & SOLAR PARKING SHADE CANOPIES (MARQUESINAS)
    // -------------------------------------------------------------------------
    const addParkingCanopy = (centerX: number, centerZ: number, facingSouth: boolean) => {
      const cg = new THREE.Group();
      cg.position.set(centerX, 0.06, centerZ);
      const width = 8.4;
      const depth = 3.95;
      const rearZ = facingSouth ? -depth * 0.42 : depth * 0.42;

      // 3 galvanized structural columns seated on chamfered concrete plinths at back edge of bays
      for (const px of [-3.35, 0, 3.35]) {
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.42, 8), graniteCurbMat);
        plinth.position.set(px, 0.21, rearZ);
        plinth.castShadow = !isSoftwareGl;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.75, 10), steelDarkMat);
        post.position.set(px, 1.7, rearZ);
        post.castShadow = !isSoftwareGl;
        cg.add(plinth, post);

        // Angled cantilevered support arm reaching over parked cars
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, depth * 0.92), steelDarkMat);
        arm.position.set(px, 3.16, 0);
        arm.rotation.x = facingSouth ? -0.14 : 0.14;
        arm.castShadow = !isSoftwareGl;
        cg.add(arm);
      }

      // Sloped steel fascia roof clad with subtle photovoltaic solar sheet
      const roofFrame = new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, depth), steelDarkMat);
      roofFrame.position.set(0, 3.28, 0);
      roofFrame.rotation.x = facingSouth ? -0.14 : 0.14;
      roofFrame.castShadow = !isSoftwareGl;
      roofFrame.receiveShadow = true;
      cg.add(roofFrame);

      const solarSheet = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.34, 0.04, depth - 0.34),
        solarPanelMat,
      );
      solarSheet.position.set(0, 3.37, 0);
      solarSheet.rotation.x = facingSouth ? -0.14 : 0.14;
      cg.add(solarSheet);

      // Clean white LED under-canopy strips
      const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 1.2, 0.05, 0.18), ledStripMat);
      strip.position.set(0, 3.19, 0);
      cg.add(strip);

      g.add(cg);
    };
    // Cover west & east stalls on both north & south rows (leaving central crosswalk & driveways open)
    addParkingCanopy(-7.8, lotZ - 4.5, true);
    addParkingCanopy(7.8, lotZ - 4.5, true);
    addParkingCanopy(-7.8, lotZ + 4.0, false);
    addParkingCanopy(7.8, lotZ + 4.0, false);

    // Glazed shopping-cart corral shelter beside east crosswalk island
    {
      const corral = new THREE.Group();
      corral.position.set(13.6, 0.08, lotZ - 4.6);
      for (const lx of [-0.95, 0.95]) {
        for (const lz of [-1.25, 1.25]) {
          addBox(corral, 0.07, 1.9, 0.07, lx, 0, lz, steelGalvMat);
        }
        const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.35, 2.4), canopyGlassMat);
        sideGlass.position.set(lx, 0.95, 0);
        corral.add(sideGlass);
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 2.75), canopyGlassMat);
      roof.position.set(0, 1.92, 0);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.08, 0.12), steelDarkMat);
      frame.position.set(0, 1.92, 1.32);
      const frameB = frame.clone();
      frameB.position.z = -1.32;
      corral.add(roof, frame, frameB);
      g.add(corral);
    }

    // Modern dual-arm architectural LED parking light masts
    for (const [mx, mz] of [
      [-15.8, lotZ - 0.2],
      [-5.2, lotZ - 0.2],
      [5.2, lotZ - 0.2],
      [15.8, lotZ - 0.2],
    ]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.55, 8), graniteCurbMat);
      base.position.set(mx, 0.3, mz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6.2, 8), steelDarkMat);
      pole.position.set(mx, 3.4, mz);
      pole.castShadow = !isSoftwareGl;
      g.add(base, pole);
      for (const side of [-1, 1]) {
        addBox(g, 0.12, 0.1, 1.05, mx, 6.45, mz + side * 0.52, steelDarkMat);
        addBox(g, 0.42, 0.08, 0.58, mx, 6.38, mz + side * 0.96, warmCeilingGlowMat);
      }
    }

    // Curved landscaped granite-curb islands flanking the parking lot corners (clear of dual driveways)
    for (const [ix, iz, iw, id] of [
      [-17.1, 16.5, 1.45, 1.65],
      [17.1, 16.5, 1.45, 1.65],
      [-15.8, 3.7, 2.1, 1.9],
      [15.8, 3.7, 2.1, 1.9],
    ]) {
      addBox(g, iw, 0.22, id, ix, 0.04, iz, graniteCurbMat, false, 1.8);
      addBox(g, iw - 0.26, 0.25, id - 0.26, ix, 0.05, iz, grassParkMat, false, 3.0);
      jerezTrees.push({
        x: cx + ix / WORLD_SCALE,
        y: cy + iz / WORLD_SCALE,
        r: 18,
        kind: iz > 10 ? 'palm' : 'orange',
      });
    }

    // Entrance plaza planters & architectural benches flanking the south glass doors
    for (const bx of [-5.8, -4.1, 4.1, 5.8]) {
      addBox(g, 1.35, 0.46, 0.85, bx, 0.12, 1.45, graniteCurbMat, false, 1.8);
      addBox(g, 1.15, 0.5, 0.65, bx, 0.12, 1.45, grassParkMat, false, 3.0);
      grassTuftPositions.push([cx + bx / WORLD_SCALE, cy + 1.45 / WORLD_SCALE, 0.65]);
    }
    for (const bx of [-9.4, 9.4]) {
      benchPositions.push([cx + bx / WORLD_SCALE, cy + 1.2 / WORLD_SCALE, 0]);
      binPositions.push([cx + (bx + 1.4) / WORLD_SCALE, cy + 1.2 / WORLD_SCALE]);
    }

    // Properly aligned 3D multi-part parked cars squarely inside bays (zero clipping)
    const parkColors = [
      '#334155', // slate metallic
      '#E2E8F0', // pearl white
      '#1E293B', // obsidian
      '#7F1D1D', // burgundy
      '#1D4ED8', // deep blue
      '#64748B', // silver grey
      '#92400E', // bronze
    ];
    const parkStyles: CarBodyStyle[] = ['hatch', 'sedan', 'compact', 'coupe'];
    stallXOffsets.forEach((sx, idx) => {
      // North stall row (nose facing building / north)
      parkedCarSpecs.push({
        px: cx + sx / WORLD_SCALE,
        py: cy + (lotZ - 4.5) / WORLD_SCALE,
        yaw: -Math.PI / 2,
        color: parkColors[idx % parkColors.length],
        style: parkStyles[idx % parkStyles.length],
      });
      // South stall row (nose facing away / south)
      parkedCarSpecs.push({
        px: cx + sx / WORLD_SCALE,
        py: cy + (lotZ + 4.0) / WORLD_SCALE,
        yaw: Math.PI / 2,
        color: parkColors[(idx + 3) % parkColors.length],
        style: parkStyles[(idx + 1) % parkStyles.length],
      });
    });

    // -------------------------------------------------------------------------
    // C. MAIN MULTI-VOLUME PRECAST CONCRETE BUILDING + CURTAIN WALLS
    // -------------------------------------------------------------------------
    const mainW = 33.4;
    const mainD = 13.6;
    const mainH = 7.45;
    // Lower dark architectural plinth grounding the building flush on the promenade
    addBox(g, mainW + 0.2, 0.72, mainD + 0.2, 0, 0, mallZ, graniteCurbMat, true);

    // Core precast concrete volume (front/rear white precast slabs, sides matching precast)
    const mainBodyMats = [
      precastSideMat,
      precastSideMat,
      gravelRoofMat,
      gravelRoofMat,
      precastWhiteMat,
      precastWhiteMat,
    ];
    const mainBody = new THREE.Mesh(
      new THREE.BoxGeometry(mainW, mainH - 0.7, mainD),
      mainBodyMats,
    );
    mainBody.position.set(0, 0.7 + (mainH - 0.7) * 0.5, mallZ);
    mainBody.castShadow = !isSoftwareGl;
    mainBody.receiveShadow = true;
    g.add(mainBody);

    // Stepped perimeter parapet coping walls with crisp dark anodized aluminum cap flashing
    addBox(g, mainW + 0.48, 0.42, mainD + 0.48, 0, mainH, mallZ, precastWhiteMat, true);
    addBox(g, mainW + 0.62, 0.16, mainD + 0.62, 0, mainH + 0.42, mallZ, steelDarkMat);

    // Central raised glazed atrium clerestory spine spanning north–south
    addBox(g, 11.4, 2.15, mainD + 0.55, 0, mainH + 0.12, mallZ, precastWhiteMat, true);
    addBox(g, 11.66, 0.18, mainD + 0.76, 0, mainH + 2.25, mallZ, steelDarkMat);

    // Vertical structural precast pilasters & dark aluminum expansion ribs around all facades
    for (const dir of [-1, 1] as const) {
      const fz = mallZ + dir * (mainD * 0.5);
      for (const px of [-16.2, -11.4, -6.2, 6.2, 11.4, 16.2]) {
        addBox(g, 0.52, mainH + 0.25, 0.34, px, 0.12, fz + dir * 0.12, precastWhiteMat, true);
        addBox(g, 0.14, mainH + 0.25, 0.42, px, 0.12, fz + dir * 0.14, steelDarkMat);
      }
      // Continuous horizontal dark metal architectural stringcourse separating ground & upper floor
      addBox(g, mainW + 0.36, 0.22, 0.32, 0, 3.85, fz + dir * 0.12, steelDarkMat);
    }

    // -------------------------------------------------------------------------
    // D. ICONIC CINES YELMO WING — MULTICOLORED METALLIC SANDWICH-PANEL MOSAIC
    //    (Real signature contrast of Área Sur Jerez on the East leisure block!)
    // -------------------------------------------------------------------------
    const cineCenterX = 11.65;
    const cineW = 10.6;
    const cineH = 9.4;
    const cineD = 13.9;
    const cineZ = mallZ + 0.45;

    // Main projecting upper cinema auditorium mass wrapped in the colorful mosaic cladding
    addBox(g, cineW, cineH, cineD, cineCenterX, 0.12, cineZ, cinemaMosaicMat, true);
    // Dark structural steel picture-frame border wrapping the cinema mosaic facade
    addBox(g, cineW + 0.36, 0.34, cineD + 0.36, cineCenterX, 0.12 + cineH, cineZ, steelDarkMat, true);
    addBox(g, 0.32, cineH + 0.2, 0.42, cineCenterX - cineW * 0.5, 0.12, cineZ + cineD * 0.5, steelDarkMat);
    addBox(g, 0.32, cineH + 0.2, 0.42, cineCenterX + cineW * 0.5, 0.12, cineZ + cineD * 0.5, steelDarkMat);
    addBox(g, 0.32, cineH + 0.2, 0.42, cineCenterX - cineW * 0.5, 0.12, cineZ - cineD * 0.5, steelDarkMat);
    addBox(g, 0.32, cineH + 0.2, 0.42, cineCenterX + cineW * 0.5, 0.12, cineZ - cineD * 0.5, steelDarkMat);

    // Stepped secondary mosaic accent cube projecting forward (classic L35 cinema articulation)
    const accentMosaicMats = [
      new THREE.MeshStandardMaterial({ color: 0x8b2b2b, roughness: 0.36, metalness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0xc4962c, roughness: 0.34, metalness: 0.42 }),
      new THREE.MeshStandardMaterial({ color: 0x2e5778, roughness: 0.34, metalness: 0.42 }),
      new THREE.MeshStandardMaterial({ color: 0xb55b2b, roughness: 0.36, metalness: 0.4 }),
    ];
    addBox(g, 4.4, 2.8, 0.48, cineCenterX - 2.6, 4.8, cineZ + cineD * 0.5 + 0.14, accentMosaicMats[0], true);
    addBox(g, 2.4, 1.9, 0.58, cineCenterX + 1.1, 6.0, cineZ + cineD * 0.5 + 0.18, accentMosaicMats[1], true);
    addBox(g, 3.1, 2.0, 0.44, cineCenterX + 2.8, 3.8, cineZ + cineD * 0.5 + 0.12, accentMosaicMats[2], true);
    addBox(g, 2.1, 1.3, 0.52, cineCenterX - 3.1, 3.6, cineZ + cineD * 0.5 + 0.16, accentMosaicMats[3], true);

    // Crisp vertical architectural steel brise-soleil fins along the east flank of the cinema wing
    for (let fz = cineZ - 5.2; fz <= cineZ + 5.2; fz += 1.15) {
      addBox(g, 0.38, cineH - 0.8, 0.1, cineCenterX + cineW * 0.5 + 0.2, 0.52, fz, steelDarkMat);
    }

    // Glowing glazed cinema lobby bay at ground level facing South + Cines Yelmo sign cabinet
    const yelmoSignTex = makeBrandSignTexture(
      'CINES YELMO',
      '11 SALAS · OCIO Y RESTAURACIÓN',
      '#181D24',
      '#F8FAFC',
      '#C4962C',
      anisotropy,
    );
    addBox(g, 6.6, 3.33, 0.4, cineCenterX, 0.12, cineZ + cineD * 0.5 + 0.08, curtainGlassMat);
    addBox(g, 6.9, 0.24, 1.35, cineCenterX, 3.45, cineZ + cineD * 0.5 + 0.58, steelDarkMat, true);
    addBox(g, 5.4, 1.48, 0.22, cineCenterX, 7.35, cineZ + cineD * 0.5 + 0.36, steelDarkMat, true);
    const yelmoSign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.15, 1.32),
      new THREE.MeshBasicMaterial({ map: yelmoSignTex }),
    );
    yelmoSign.position.set(cineCenterX, 8.09, cineZ + cineD * 0.5 + 0.49);
    g.add(yelmoSign);

    // -------------------------------------------------------------------------
    // E. DUAL GRAND ENTRANCES (SOUTH main + NORTH rear) — CURTAIN WALL,
    //    CANTILEVERED GLASS MARQUEE, BIOCLIMATIC LOUVERS & ÁREA SUR LOGO
    // -------------------------------------------------------------------------
    const areaSurLogoTex = makeAreaSurLogoTexture(anisotropy, true);
    const primarkSignTex = makeBrandSignTexture('PRIMARK', 'MODA Y HOGAR', '#1B2B3C', '#F1F5F9', '#3B82F6', anisotropy);
    const mercadonaSignTex = makeBrandSignTexture('MERCADONA', 'SUPERMERCADO', '#0F4C3A', '#F1F5F9', '#10B981', anisotropy);
    const foodSignTex = makeBrandSignTexture('RESTAURACIÓN', 'TERRAZAS · CAFÉS', '#2C2622', '#F8F4EC', '#C4962C', anisotropy);

    for (const dir of [-1, 1] as const) {
      const fz = mallZ + dir * (mainD * 0.5);

      // Central full-height reflective curtain wall atrium projecting slightly forward
      addBox(g, 11.2, mainH + 1.85, 1.15, 0, 0.14, fz + dir * 0.48, curtainGlassMat, true);
      // Dark aluminum vertical structural mullions spanning the full glass atrium
      for (const mx of [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5]) {
        addBox(g, 0.16, mainH + 1.9, 1.34, mx, 0.14, fz + dir * 0.5, steelDarkMat);
      }
      // Subtle horizontal aluminum transoms
      for (const ty of [3.7, 6.2, 8.1]) {
        addBox(g, 11.4, 0.14, 1.34, 0, ty, fz + dir * 0.5, steelDarkMat);
      }

      // Ground-floor double automatic sliding glass entrance vestibule with warm interior light
      addBox(g, 5.4, 2.95, 1.35, 0, 0.14, fz + dir * 1.12, interiorGlowMat);
      addBox(g, 5.65, 3.1, 1.5, 0, 0.14, fz + dir * 1.15, curtainGlassMat);
      for (const dx of [-2.75, -1.2, 0, 1.2, 2.75]) {
        addBox(g, 0.12, 3.05, 1.58, dx, 0.14, fz + dir * 1.16, steelDarkMat);
      }
      addBox(g, 5.8, 0.24, 1.65, 0, 3.12, fz + dir * 1.16, steelDarkMat);

      // Dramatic cantilevered GLASS & STEEL ENTRANCE MARQUEE CANOPY w/ tension rods!
      const canopyW = 12.8;
      const canopyD = 3.85;
      const canopyZ = fz + dir * (1.0 + canopyD * 0.5);
      // Perimeter steel canopy frame
      addBox(g, canopyW, 0.26, 0.24, 0, 4.18, canopyZ + dir * (canopyD * 0.5 - 0.12), steelDarkMat, true);
      addBox(g, canopyW, 0.26, 0.24, 0, 4.18, canopyZ - dir * (canopyD * 0.5 - 0.12), steelDarkMat, true);
      for (const cxm of [-6.28, -3.14, 0, 3.14, 6.28]) {
        addBox(g, 0.16, 0.26, canopyD, cxm, 4.18, canopyZ, steelDarkMat, true);
      }
      // Sky-tinted glass skylight roof inside steel canopy frame
      const cGlass = new THREE.Mesh(
        new THREE.BoxGeometry(canopyW - 0.36, 0.08, canopyD - 0.36),
        canopyGlassMat,
      );
      cGlass.position.set(0, 4.32, canopyZ);
      g.add(cGlass);
      // Warm LED recessed soffit under leading edge of entrance canopy
      const soffitLed = new THREE.Mesh(
        new THREE.BoxGeometry(canopyW - 0.8, 0.06, 0.18),
        ledStripMat,
      );
      soffitLed.position.set(0, 4.16, canopyZ + dir * (canopyD * 0.36));
      g.add(soffitLed);

      // Slender cylindrical steel support columns & angled tie-rods holding marquee
      for (const sx of [-5.8, 5.8]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.1, 10), steelDarkMat);
        col.position.set(sx, 2.15, canopyZ + dir * (canopyD * 0.38));
        col.castShadow = !isSoftwareGl;
        g.add(col);
      }
      for (const tx of [-3.14, 0, 3.14]) {
        const rodLen = Math.hypot(2.2, canopyD * 0.85);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, rodLen, 6), steelGalvMat);
        rod.position.set(tx, 5.4, canopyZ - dir * 0.18);
        rod.rotation.x = -dir * Math.atan2(canopyD * 0.85, 2.2);
        g.add(rod);
      }

      // Authentic corporate ÁREA SUR backlit architectural fascia sign above canopy
      addBox(g, 9.6, 2.25, 0.32, 0, 6.72, fz + dir * 1.12, steelDarkMat, true);
      const logoPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(9.2, 2.08),
        new THREE.MeshBasicMaterial({ map: areaSurLogoTex }),
      );
      logoPlane.position.set(0, 7.84, fz + dir * 1.3);
      logoPlane.rotation.y = dir === 1 ? 0 : Math.PI;
      g.add(logoPlane);

      // West commercial wing: reflective retail shopfronts, bioclimatic louvers upper terrace & brand plaques
      const westX = -11.3;
      addBox(g, 9.2, 3.45, 0.24, westX, 0.24, fz + dir * 0.06, curtainGlassMat);
      addBox(g, 9.4, 0.22, 1.15, westX, 3.68, fz + dir * 0.45, steelDarkMat, true);
      for (const bx of [-13.6, -9.0]) {
        const plaqueTex = bx < -11 ? primarkSignTex : mercadonaSignTex;
        addBox(g, 3.45, 0.96, 0.18, bx, 3.92, fz + dir * 0.22, steelDarkMat);
        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(3.25, 0.84),
          new THREE.MeshBasicMaterial({ map: plaqueTex }),
        );
        plaque.position.set(bx, 4.4, fz + dir * 0.33);
        plaque.rotation.y = dir === 1 ? 0 : Math.PI;
        g.add(plaque);
      }

      // Upper-level renovated terrace w/ real 3D bioclimatic louver pergola (lamas bioclimáticas!)
      addBox(g, 8.8, 0.14, 1.75, westX, 5.1, fz + dir * 0.72, steelDarkMat);
      const railGlass = new THREE.Mesh(
        new THREE.BoxGeometry(8.8, 0.92, 0.06),
        canopyGlassMat,
      );
      railGlass.position.set(westX, 5.68, fz + dir * 1.54);
      g.add(railGlass);
      addBox(g, 8.8, 2.0, 0.16, westX, 5.15, fz + dir * 0.08, curtainGlassMat);
      for (let lx = westX - 4.0; lx <= westX + 4.0; lx += 0.55) {
        addBox(g, 0.12, 0.09, 1.65, lx, 7.22, fz + dir * 0.76, louverWoodAluMat);
      }
      addBox(g, 9.0, 0.14, 1.75, westX, 7.22, fz + dir * 0.76, steelDarkMat);
      for (const lx of [westX - 4.35, westX, westX + 4.35]) {
        addBox(g, 0.12, 2.15, 0.12, lx, 5.1, fz + dir * 1.54, steelDarkMat);
      }
      // Subtle "RESTAURACIÓN" sign on upper west pergola fascia (south side)
      if (dir === 1) {
        addBox(g, 3.8, 0.78, 0.18, westX, 7.45, fz + 0.18, steelDarkMat);
        const fPlaque = new THREE.Mesh(
          new THREE.PlaneGeometry(3.6, 0.68),
          new THREE.MeshBasicMaterial({ map: foodSignTex }),
        );
        fPlaque.position.set(westX, 7.84, fz + 0.29);
        g.add(fPlaque);
      }
    }

    // -------------------------------------------------------------------------
    // F. REALISTIC COMMERCIAL ROOFTOP — GLAZED SKYLIGHTS (LUCERNARIOS),
    //    SOLAR ARRAYS, HVAC CHILLERS & DUCTWORK
    // -------------------------------------------------------------------------
    // Long arched/pitched glass gallery skylights running along roof spine
    for (const sz of [mallZ - 3.6, mallZ + 2.4]) {
      const skyBase = addBox(g, 5.8, 0.42, 3.8, 0, mainH + 2.38, sz, steelDarkMat, true);
      skyBase.receiveShadow = true;
      const skyVault = new THREE.Mesh(
        new THREE.CylinderGeometry(1.78, 1.78, 5.6, 14, 1, false, 0, Math.PI),
        curtainGlassMat,
      );
      skyVault.rotation.z = Math.PI / 2;
      skyVault.position.set(0, mainH + 2.75, sz);
      g.add(skyVault);
      for (const ribX of [-2.4, -0.8, 0.8, 2.4]) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(1.82, 0.06, 6, 14, Math.PI),
          steelDarkMat,
        );
        rib.rotation.y = Math.PI / 2;
        rib.position.set(ribX, mainH + 2.75, sz);
        g.add(rib);
      }
    }

    // Tilted photovoltaic solar arrays on west flat gravel roof
    for (const rowZ of [mallZ - 4.0, mallZ - 1.2, mallZ + 1.6, mallZ + 4.2]) {
      for (const colX of [-14.2, -10.4, -7.4]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.65), solarPanelMat);
        rack.position.set(colX, mainH + 0.86, rowZ);
        rack.rotation.x = 0.24;
        rack.castShadow = !isSoftwareGl;
        g.add(rack);
        addBox(g, 2.2, 0.48, 0.14, colX, mainH + 0.42, rowZ - 0.62, steelGalvMat);
      }
    }

    // Rooftop HVAC chiller units & galvanized sheet-metal ducts above cinema & east wing
    for (const [hx, hz] of [
      [8.6, mallZ - 3.6],
      [12.4, mallZ - 3.6],
      [12.4, mallZ + 0.8],
    ]) {
      const hy = hx > 6 ? 0.12 + cineH + 0.34 : mainH + 0.45;
      addBox(g, 2.6, 1.15, 1.85, hx, hy, hz, steelGalvMat, true);
      addBox(g, 0.24, 0.55, 1.85, hx - 1.1, hy + 0.1, hz, steelDarkMat);
      for (const fx of [-0.6, 0.6]) {
        const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 12), steelDarkMat);
        fan.position.set(hx + fx, hy + 1.2, hz);
        g.add(fan);
      }
    }

    // -------------------------------------------------------------------------
    // G. TALL FREESTANDING EXTERIOR SIGNAGE TOTEM TOWER (TÓTEM ÁREA SUR)
    //    Located cleanly beside the west access driveway (x = -2480, y = 362)
    // -------------------------------------------------------------------------
    {
      const totem = new THREE.Group();
      const tx = -19.2;
      const tz = 16.2;
      totem.position.set(tx, 0, tz);

      // Chamfered architectural concrete base plinth
      addBox(totem, 3.8, 0.65, 1.55, 0, 0, 0, graniteCurbMat, true);
      addBox(totem, 3.2, 0.35, 1.25, 0, 0.65, 0, steelDarkMat);

      // Tall precast concrete pylon spine + dark structural steel side fins
      addBox(totem, 2.95, 14.6, 0.72, 0, 1.0, 0, precastWhiteMat, true);
      addBox(totem, 0.26, 15.2, 0.96, -1.52, 0.8, 0, steelDarkMat, true);
      addBox(totem, 0.26, 15.2, 0.96, 1.52, 0.8, 0, steelDarkMat, true);
      addBox(totem, 3.45, 0.32, 1.05, 0, 15.65, 0, steelDarkMat, true);

      // Illuminated dual-sided (non-mirrored!) ÁREA SUR crown + anchor brand panels
      const totemSpecs: [number, number, THREE.CanvasTexture][] = [
        [13.45, 2.55, areaSurLogoTex],
        [10.75, 1.45, yelmoSignTex],
        [8.95, 1.45, primarkSignTex],
        [7.15, 1.45, mercadonaSignTex],
        [5.35, 1.45, foodSignTex],
      ];
      for (const [py, ph, pTex] of totemSpecs) {
        addBox(totem, 3.2, ph, 0.92, 0, py - ph * 0.5, 0, steelDarkMat, true);
        for (const sDir of [-1, 1] as const) {
          const face = new THREE.Mesh(
            new THREE.PlaneGeometry(3.04, ph - 0.14),
            new THREE.MeshBasicMaterial({ map: pTex }),
          );
          face.position.set(0, py, sDir * 0.48);
          face.rotation.y = sDir === 1 ? 0 : Math.PI;
          totem.add(face);
        }
      }
      g.add(totem);
      // Small collider strictly around totem base so players don't walk through it
      boxColliders.push({
        minX: cx - 262,
        maxX: cx - 218,
        minY: cy + 190,
        maxY: cy + 216,
      });
    }

    group.add(g);
    boxColliders.push({ minX: cx - 210, maxX: cx + 210, minY: cy - 196, maxY: cy - 18 });
    addHitProxy('jerez-area-sur', cx, cy - 107, 34, 10.5, 15);
    addPublicLabel('Centro Comercial Área Sur', cx, cy - 107, 13.8);
  }

  // ---------------------------------------------------------------------------
  // 6. LANDMARK 5: BODEGAS DE JEREZ — (-2840, 715)
  // ---------------------------------------------------------------------------
  {
    const cx = -2840;
    const cy = 715;
    const g = new THREE.Group();
    g.position.set(to3DX(cx), baseY, to3DZ(cy));

    addBox(g, 22.6, 0.12, 30.2, 0, 0.01, 0, plazaTileMat, false, 5.4);
    addBox(g, 22.6, 1.55, 0.5, 0, 0.1, -14.7, whiteStuccoMat, false, 3.6);
    addBox(g, 22.6, 0.18, 0.65, 0, 1.65, -14.7, roofTileMat, false, 2.2);
    addBox(g, 0.5, 1.55, 30.2, -11.0, 0.1, 0, whiteStuccoMat, false, 3.6);
    addBox(g, 0.65, 0.18, 30.2, -11.0, 1.65, 0, roofTileMat, false, 2.2);
    addBox(g, 0.9, 4.2, 10.2, 11.0, 0.1, 0, whiteStuccoMat, true, 3.6);
    addBox(g, 1.1, 0.35, 10.6, 11.0, 4.25, 0, ochreTrimMat, false, 2.4);
    const bodegaSignTex = makeSignTexture(
      'BODEGAS DE JEREZ',
      'FINO · AMONTILLADO · OLOROSO · TRADICIÓN',
      '#7C2D12',
      '#FEF3C7',
      '#F59E0B',
      anisotropy,
    );
    // Non-mirrored East & West gatehouse faces
    const bSignEast = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 1.65),
      new THREE.MeshBasicMaterial({ map: bodegaSignTex }),
    );
    bSignEast.position.set(11.68, 3.2, 0);
    bSignEast.rotation.y = Math.PI / 2;
    const bSignWest = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 1.65),
      new THREE.MeshBasicMaterial({ map: bodegaSignTex }),
    );
    bSignWest.position.set(10.72, 3.2, 0);
    bSignWest.rotation.y = -Math.PI / 2;
    // South-facing facade sign above southern winery hall door (clearly readable from camera!)
    addBox(g, 8.2, 1.85, 0.24, -1.8, 3.55, 12.6, darkIronMat);
    const bSignSouth = new THREE.Mesh(
      new THREE.PlaneGeometry(7.9, 1.65),
      new THREE.MeshBasicMaterial({ map: bodegaSignTex }),
    );
    bSignSouth.position.set(-1.8, 4.48, 12.74);
    g.add(bSignEast, bSignWest, bSignSouth);

    const buildWineryHall = (lz: number, lenX: number) => {
      addBox(g, lenX, 5.2, 8.6, -1.8, 0.1, lz, whiteStuccoMat, true);
      addBox(g, lenX + 0.16, 0.98, 8.76, -1.8, 0.1, lz, ochreTrimMat);
      for (let px = -lenX * 0.45; px <= lenX * 0.45; px += 4.2) {
        addBox(g, 0.42, 5.2, 8.9, -1.8 + px, 0.1, lz, ochreTrimMat);
      }
      for (let wx = -lenX * 0.32; wx <= lenX * 0.32; wx += 4.2) {
        addBox(g, 1.45, 1.0, 8.88, -1.8 + wx, 3.4, lz, woodMat);
      }
      // Large arched oak carriage doors
      addBox(g, 2.4, 2.8, 8.86, -1.8, 0.1, lz, woodMat);
      const rShape = new THREE.Shape();
      rShape.moveTo(-4.7, 0);
      rShape.lineTo(0, 2.75);
      rShape.lineTo(4.7, 0);
      rShape.closePath();
      const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: lenX + 0.85, bevelEnabled: false });
      rGeo.translate(0, 0, -(lenX + 0.85) * 0.5);
      rGeo.rotateY(Math.PI / 2);
      const rMesh = new THREE.Mesh(rGeo, roofTileMat);
      rMesh.position.set(-1.8, 5.3, lz);
      rMesh.castShadow = !isSoftwareGl;
      rMesh.receiveShadow = true;
      g.add(rMesh);
    };
    buildWineryHall(-8.2, 16.5);
    buildWineryHall(8.2, 16.5);

    // Authentic oak sherry barrels ("botas de Jerez") with iron hoops
    for (let bx = -5.5; bx <= 3.5; bx += 1.65) {
      for (const bz of [-1.8, 1.8]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.25, 14), woodMat);
        barrel.rotation.z = Math.PI / 2;
        barrel.position.set(bx, 0.68, bz);
        barrel.castShadow = !isSoftwareGl;
        g.add(barrel);
        for (const ho of [-0.42, 0.42]) {
          const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.04, 6, 14), darkIronMat);
          hoop.rotation.y = Math.PI / 2;
          hoop.position.set(bx + ho, 0.68, bz);
          g.add(hoop);
        }
      }
    }
    // Timber vine pergola draped with alpha-cutout olive/vine sprigs (NO flat green box!)
    const vineCardMat = new THREE.MeshStandardMaterial({
      color: 0xbdd4a0,
      map: rt.oliveCard,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.86,
    });
    for (let px = -5.8; px <= 4.2; px += 3.3) {
      addBox(g, 0.22, 3.2, 0.22, px, 0.1, -3.2, woodMat);
      addBox(g, 0.22, 3.2, 0.22, px, 0.1, 3.2, woodMat);
      addBox(g, 0.18, 0.18, 6.8, px, 3.25, 0, woodMat);
      for (let vz = -2.2; vz <= 2.2; vz += 2.2) {
        const sprig = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), vineCardMat);
        sprig.rotation.x = -Math.PI / 2 + (vz * 0.05);
        sprig.position.set(px + 1.1, 3.45, vz);
        g.add(sprig);
      }
    }

    group.add(g);
    boxColliders.push({ minX: cx - 140, maxX: cx + 105, minY: cy - 160, maxY: cy - 32 });
    boxColliders.push({ minX: cx - 140, maxX: cx + 105, minY: cy + 32, maxY: cy + 160 });
    addHitProxy('jerez-bodegas', cx, cy, 24, 9, 28);
    addPublicLabel('Bodegas de Jerez', cx, cy, 10.6);
  }

  // ---------------------------------------------------------------------------
  // 7. REALISTIC SPANISH BUILDINGS, SUPERMARKET, GAS STATION, PARK & STADIUM
  // ---------------------------------------------------------------------------
  let shopCounter = 0;
  const addSpanishBuilding = (
    px: number,
    py: number,
    wPx: number,
    dPx: number,
    floors: number,
    kind: 'historic' | 'modern' | 'office',
    awningIdx = -1,
  ) => {
    const w = wPx * WORLD_SCALE;
    const d = dPx * WORLD_SCALE;
    const h = floors * (kind === 'office' ? 1.75 : 1.52);
    const g = new THREE.Group();
    g.position.set(to3DX(px), baseY, to3DZ(py));

    const mat =
      kind === 'office'
        ? highRiseSpecs[0]
        : kind === 'modern'
          ? highRiseSpecs[1 + Math.floor(rand() * 2)]
          : midFacadeMats[Math.floor(rand() * midFacadeMats.length)];

    addBox(g, w, h, d, 0, 0, 0, mat, true);

    if (kind === 'historic') {
      addBox(g, w + 0.38, 0.42, d + 0.38, 0, h, 0, roofTileMat, false, 2.2);
      addBox(g, w * 0.42, 1.05, d * 0.42, -w * 0.14, h + 0.38, 0, whiteStuccoMat, false, 3.2);
      addBox(g, 0.36, 0.72, 0.36, w * 0.24, h + 0.38, 0.2, ashlarTrimMat); // Chimney stack
    } else {
      addBox(g, w + 0.28, 0.48, d + 0.28, 0, h, 0, curbMat, false, 2.2);
      addBox(g, w * 0.36, 1.15, d * 0.36, 0, h + 0.45, 0, darkIronMat);
      addBox(g, 1.2, 0.65, 0.9, w * 0.22, h + 0.45, 0.2, curbMat, false, 1.8); // HVAC unit
      if (floors >= 9) {
        addBox(g, w + 0.3, 0.12, d + 0.3, 0, h + 0.5, 0, new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
      }
    }

    // Real 3D projecting balconies with top rail + corner posts (skip fl=1 on south when shopfront occupies ground floor)
    const balcLevels = Math.min(floors - 1, kind === 'historic' ? 3 : 4);
    for (let fl = 1; fl <= balcLevels; fl++) {
      const by = fl * (h / floors) - 0.1;
      for (const side of [-1, 1]) {
        if (side === 1 && fl === 1 && awningIdx >= 0) continue;
        const bw = w * 0.74;
        const bSlabGeo = new THREE.BoxGeometry(bw, 0.12, 0.58);
        scaleBoxUVs(bSlabGeo, bw, 0.12, 0.58, 2.0);
        const bSlab = new THREE.Mesh(bSlabGeo, ashlarTrimMat);
        bSlab.position.set(0, by, side * (d * 0.5 + 0.26));
        const bRail = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.08, 0.08), darkIronMat);
        bRail.position.set(0, by + 0.42, side * (d * 0.5 + 0.52));
        g.add(bSlab, bRail);
        for (const pxOff of [-bw * 0.48, -bw * 0.16, bw * 0.16, bw * 0.48]) {
          addBox(g, 0.06, 0.38, 0.06, pxOff, by + 0.04, side * (d * 0.5 + 0.52), darkIronMat);
        }
      }
    }

    if (awningIdx >= 0) {
      const shopLabels: [string, string, string, string][] = [
        ['TABERNA JEREZ', 'TAPAS · FINO · TERRAZA', '#7C2D12', '#FDE68A'],
        ['CAFETERÍA ARENAL', 'DESAYUNOS · CAFÉ · HELADOS', '#14532D', '#BBF7D0'],
        ['BOUTIQUE SUR', 'MODA · COMPLEMENTOS', '#1E3A8A', '#BFDBFE'],
        ['PANADERÍA', 'HORNO DE LEÑA · DULCES', '#92400E', '#FDE68A'],
        ['FARMACIA', 'PARAFARMACIA · 12H', '#065F46', '#6EE7B7'],
        ['RESTAURANTE', 'PESCAÍTO · MARISCOS', '#881337', '#FECDD3'],
        ['ÓPTICA CENTRO', 'GAFAS · SALUD VISUAL', '#0F2942', '#7DD3FC'],
        ['LIBRERÍA', 'PRENSA · PAPELERÍA', '#3F3F46', '#FDE047'],
      ];
      const [sTitle, sSub, sBg, sAcc] = shopLabels[shopCounter++ % shopLabels.length];
      // Ground-floor glass storefront + recessed wooden entrance door facing SOUTH (+Z)
      const sfW = Math.min(w * 0.82, 8.2);
      addBox(g, sfW, 1.32, 0.14, 0, 0.02, d * 0.5 + 0.04, darkIronMat);
      addBox(g, sfW * 0.42, 1.12, 0.18, -sfW * 0.24, 0.08, d * 0.5 + 0.06, glassBlueMat);
      addBox(g, sfW * 0.42, 1.12, 0.18, sfW * 0.24, 0.08, d * 0.5 + 0.06, glassBlueMat);
      addBox(g, 1.05, 1.18, 0.2, 0, 0.02, d * 0.5 + 0.07, woodMat);
      // Sloped striped awning facing SOUTH (+Z)
      const aw = new THREE.Mesh(
        new THREE.BoxGeometry(sfW + 0.5, 0.12, 1.15),
        awningMats[awningIdx % awningMats.length],
      );
      aw.position.set(0, 1.56, d * 0.5 + 0.54);
      aw.rotation.x = 0.28;
      g.add(aw);
      // Crisp readable shopfront fascia signboard facing SOUTH (rotation.y = 0)
      const signW = Math.min(sfW + 0.2, 6.2);
      addBox(g, signW + 0.16, 0.78, 0.14, 0, 1.84, d * 0.5 + 0.05, darkIronMat);
      const stex = makeSignTexture(sTitle, sSub, sBg, '#FFFFFF', sAcc, anisotropy);
      const sPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(signW, 0.68),
        new THREE.MeshBasicMaterial({ map: stex }),
      );
      sPlane.position.set(0, 2.23, d * 0.5 + 0.14);
      g.add(sPlane);
    }

    group.add(g);
    boxColliders.push({
      minX: px - wPx * 0.5,
      maxX: px + wPx * 0.5,
      minY: py - dPx * 0.5,
      maxY: py + dPx * 0.5,
    });
  };

  addSpanishBuilding(-3020, 310, 130, 110, 11, 'modern');
  addSpanishBuilding(-2800, 300, 145, 115, 13, 'office');
  // Top central block (-2560..-2070, y=300) cleared for relocated Centro Comercial Área Sur
  addSpanishBuilding(-1810, 305, 135, 110, 10, 'modern');
  addSpanishBuilding(-1560, 305, 130, 110, 8, 'modern');

  addSpanishBuilding(-3195, 620, 120, 140, 11, 'modern');
  addSpanishBuilding(-3195, 825, 120, 135, 14, 'office');
  addSpanishBuilding(-3195, 1135, 120, 140, 10, 'modern');
  addSpanishBuilding(-3195, 1335, 120, 130, 12, 'modern');

  addSpanishBuilding(-1400, 620, 110, 135, 7, 'modern', 1);
  addSpanishBuilding(-1400, 815, 110, 115, 6, 'office');
  addSpanishBuilding(-1400, 1130, 110, 120, 7, 'modern', 0);
  addSpanishBuilding(-1400, 1320, 110, 130, 8, 'modern', 2);

  addSpanishBuilding(-2115, 600, 125, 115, 4, 'historic', 0);
  addSpanishBuilding(-1980, 600, 115, 115, 4, 'historic', 1);
  addSpanishBuilding(-2120, 1320, 130, 115, 5, 'historic', 2);
  addSpanishBuilding(-1975, 1320, 120, 115, 4, 'historic', 3);
  addSpanishBuilding(-2522, 1075, 96, 112, 4, 'historic', 0);
  addSpanishBuilding(-2505, 1325, 125, 115, 4, 'historic', 1);
  addSpanishBuilding(-2355, 1325, 125, 115, 5, 'historic', 3);
  addSpanishBuilding(-1961, 1075, 88, 112, 4, 'historic', 2);

  addSpanishBuilding(-2895, 1110, 130, 110, 6, 'modern', 1);
  addSpanishBuilding(-2745, 1110, 120, 110, 5, 'historic', 0);
  addSpanishBuilding(-2895, 1345, 130, 110, 7, 'modern', 2);
  addSpanishBuilding(-2745, 1345, 120, 110, 6, 'office');

  // Displaced north-central buildings reorganized neatly into the vacated bottom-left boulevard
  addSpanishBuilding(-3155, 1655, 130, 110, 10, 'modern', 0);
  addSpanishBuilding(-2945, 1655, 135, 110, 12, 'office');
  addSpanishBuilding(-2725, 1655, 135, 105, 9, 'modern', 2);
  addSpanishBuilding(-2475, 1655, 145, 120, 8, 'modern', 1);
  addSpanishBuilding(-2240, 1655, 155, 120, 10, 'office');
  addSpanishBuilding(-2005, 1655, 145, 120, 9, 'modern', 3);
  addSpanishBuilding(-1750, 1655, 150, 120, 7, 'modern', 0);
  addSpanishBuilding(-1510, 1655, 125, 120, 6, 'historic', 2);

  // PASOS AL RITMO · SALA MUSICAL (-1690, 594) — replaces Supermercado de La Granja
  {
    const sx = -1690;
    const sy = 594;
    const mg = new THREE.Group();
    mg.position.set(to3DX(sx), baseY, to3DZ(sy));

    // --- Procedural PBR textures for Pasos al Ritmo ---
    const makeFlutedFacadeTextures = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = 512;
      b.height = 512;
      const bCtx = b.getContext('2d')!;

      ctx.fillStyle = '#181A22';
      ctx.fillRect(0, 0, 512, 512);
      bCtx.fillStyle = '#505050';
      bCtx.fillRect(0, 0, 512, 512);

      // Vertical architectural acoustic fluting slats
      for (let x = 0; x < 512; x += 16) {
        const g = ctx.createLinearGradient(x, 0, x + 16, 0);
        g.addColorStop(0, '#0F1117');
        g.addColorStop(0.22, '#242733');
        g.addColorStop(0.7, '#1B1E28');
        g.addColorStop(1, '#0C0E14');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 16, 512);

        bCtx.fillStyle = '#1A1A1A';
        bCtx.fillRect(x, 0, 3, 512);
        bCtx.fillStyle = '#C8C8C8';
        bCtx.fillRect(x + 3, 0, 10, 512);
        bCtx.fillStyle = '#282828';
        bCtx.fillRect(x + 13, 0, 3, 512);
      }
      // Subtle horizontal reveal seams
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      for (let y = 128; y < 512; y += 128) {
        ctx.fillRect(0, y, 512, 2);
      }

      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(3, 1);
      map.anisotropy = anisotropy;

      const bumpMap = new THREE.CanvasTexture(b);
      bumpMap.colorSpace = THREE.NoColorSpace;
      bumpMap.wrapS = THREE.RepeatWrapping;
      bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.repeat.set(3, 1);
      bumpMap.anisotropy = anisotropy;
      return { map, bumpMap };
    };

    const makeGranitePlazaTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = 512;
      b.height = 512;
      const bCtx = b.getContext('2d')!;
      ctx.fillStyle = '#23262E';
      ctx.fillRect(0, 0, 512, 512);
      bCtx.fillStyle = '#4A4A4A';
      bCtx.fillRect(0, 0, 512, 512);
      const step = 64;
      for (let y = 0; y < 512; y += step) {
        for (let x = 0; x < 512; x += step) {
          const v = ((x / step) * 7 + (y / step) * 13) % 5;
          const shade = 31 + v * 3;
          ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 7})`;
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
          bCtx.fillStyle = `rgb(${155 + v * 7}, ${155 + v * 7}, ${155 + v * 7})`;
          bCtx.fillRect(x + 2, y + 2, step - 4, step - 4);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = anisotropy;
      const bump = new THREE.CanvasTexture(b);
      bump.colorSpace = THREE.NoColorSpace;
      bump.wrapS = THREE.RepeatWrapping;
      bump.wrapT = THREE.RepeatWrapping;
      bump.anisotropy = anisotropy;
      return { map: tex, bumpMap: bump };
    };

    const makeClubInteriorTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const bg = ctx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, '#090714');
      bg.addColorStop(0.55, '#2A0C2E');
      bg.addColorStop(1, '#120816');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 256);

      // Soft warm/neon spotlight cones inside the lobby
      const spots: [number, string][] = [
        [105, 'rgba(34,211,238,0.42)'],
        [256, 'rgba(250,204,21,0.48)'],
        [407, 'rgba(244,63,94,0.45)'],
      ];
      for (const [cx, col] of spots) {
        const rg = ctx.createRadialGradient(cx, 55, 8, cx, 130, 145);
        rg.addColorStop(0, col);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, 512, 256);
      }
      // Subtle truss & bar silhouette
      ctx.fillStyle = 'rgba(10,10,15,0.85)';
      ctx.fillRect(140, 178, 232, 78);
      ctx.fillStyle = 'rgba(250,204,21,0.65)';
      ctx.fillRect(148, 184, 216, 4);
      // Warm amber back-bar shelf glow
      ctx.fillStyle = 'rgba(251,191,36,0.45)';
      ctx.fillRect(42, 138, 70, 5);
      ctx.fillRect(400, 138, 70, 5);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = anisotropy;
      return tex;
    };

    const makeMarqueeTexture = () => {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 224;
      const ctx = c.getContext('2d')!;
      const bg = ctx.createLinearGradient(0, 0, 1024, 224);
      bg.addColorStop(0, '#090914');
      bg.addColorStop(0.5, '#171026');
      bg.addColorStop(1, '#0A0D18');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 224);

      const border = ctx.createLinearGradient(0, 0, 1024, 0);
      border.addColorStop(0, '#22D3EE');
      border.addColorStop(0.5, '#FACC15');
      border.addColorStop(1, '#F43F5E');
      ctx.strokeStyle = border;
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, 1004, 204);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(250,204,21,0.55)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 84px system-ui, -apple-system, sans-serif';
      ctx.fillText('PASOS AL RITMO', 512, 92);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#FACC15';
      ctx.font = '700 32px system-ui, -apple-system, sans-serif';
      ctx.fillText('SALA MUSICAL  ·  LA GRANJA', 512, 168);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = anisotropy;
      return tex;
    };

    const makeVerticalBladeTexture = () => {
      const c = document.createElement('canvas');
      c.width = 192;
      c.height = 768;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#090912';
      ctx.fillRect(0, 0, 192, 768);
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 176, 752);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(22, 22, 148, 8);
      ctx.fillRect(22, 738, 148, 8);

      const letters = ['R', 'I', 'T', 'M', 'O'];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 86px system-ui, -apple-system, sans-serif';
      ctx.shadowColor = 'rgba(244,63,94,0.8)';
      ctx.shadowBlur = 14;
      letters.forEach((ch, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#FDE047';
        ctx.fillText(ch, 96, 152 + idx * 116);
      });

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = anisotropy;
      return tex;
    };

    const fluted = makeFlutedFacadeTextures();
    const darkFlutedMat = new THREE.MeshStandardMaterial({
      map: fluted.map,
      bumpMap: fluted.bumpMap,
      bumpScale: 0.08,
      roughness: 0.68,
      metalness: 0.22,
    });
    const brushedBrassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a448,
      roughness: 0.28,
      metalness: 0.85,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x161922,
      roughness: 0.36,
      metalness: 0.72,
    });
    const archConcreteTex = makeArchitecturalConcreteTextures('#3E424C', anisotropy);
    const concretePlanterMat = new THREE.MeshStandardMaterial({
      map: archConcreteTex.map,
      bumpMap: archConcreteTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.85,
      metalness: 0.05,
    });
    const redCarpetTex = makeRedCarpetTextures(anisotropy);
    const carpetMat = new THREE.MeshStandardMaterial({
      map: redCarpetTex.map,
      bumpMap: redCarpetTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.92,
      metalness: 0.02,
    });
    const tintedGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0b1220,
      roughness: 0.12,
      metalness: 0.45,
      transparent: true,
      opacity: 0.52,
    });
    const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const neonMagentaMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const neonGoldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const granPlazaTex = makeGranitePlazaTexture();
    const plazaMat = new THREE.MeshStandardMaterial({
      map: granPlazaTex.map,
      bumpMap: granPlazaTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.62,
      metalness: 0.14,
    });

    // 1. Dark granite entrance plaza flush with ground, framed with crisp light stone curb (cleanly inside block)
    const plazaGeo = new THREE.BoxGeometry(15.8, 0.1, 11.8);
    scaleBoxUVs(plazaGeo, 15.8, 0.1, 11.8, 2.8);
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.set(0, 0.03, 0);
    plaza.receiveShadow = true;
    mg.add(plaza);
    addBox(mg, 16.0, 0.12, 0.28, 0, 0.0, 5.9, curbMat, false, 1.8);
    addBox(mg, 16.0, 0.12, 0.28, 0, 0.0, -5.9, curbMat, false, 1.8);
    addBox(mg, 0.28, 0.12, 11.8, -7.9, 0.0, 0, curbMat, false, 1.8);
    addBox(mg, 0.28, 0.12, 11.8, 7.9, 0.0, 0, curbMat, false, 1.8);

    // 2. Main architectural dark fluted club volume (north side of block, south-facing facade)
    addBox(mg, 12.8, 5.2, 6.6, 0, 0.08, -2.4, darkFlutedMat, true);
    // Raised center acoustic crown / penthouse volume
    addBox(mg, 8.6, 1.35, 5.2, 0, 5.28, -2.6, darkSteelMat, true);
    // Brushed gold cornice trim strips around parapet
    addBox(mg, 13.05, 0.18, 6.85, 0, 5.18, -2.4, brushedBrassMat);
    addBox(mg, 8.85, 0.16, 5.45, 0, 6.56, -2.6, brushedBrassMat);
    // Subtle rooftop skylight glass strip & HVAC housing for aerial silhouette
    const skylight = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 1.9), glassBlueMat);
    skylight.position.set(0, 6.72, -2.6);
    mg.add(skylight);
    addBox(mg, 1.4, 0.65, 1.1, -3.1, 6.63, -3.95, concretePlanterMat, false, 1.6);
    addBox(mg, 1.2, 0.55, 1.0, 3.2, 6.63, -3.85, concretePlanterMat, false, 1.6);

    // Flanking brushed-brass architectural pilasters framing the glass atrium
    for (const px of [-6.35, -3.05, 3.05, 6.35]) {
      addBox(mg, 0.28, 5.15, 0.36, px, 0.08, 0.97, brushedBrassMat, true);
    }

    // 3. Full-height glowing glass atrium curtain wall + visible club interior stage depth
    const interiorBack = new THREE.Mesh(
      new THREE.PlaneGeometry(5.85, 3.65),
      new THREE.MeshBasicMaterial({ map: makeClubInteriorTexture() }),
    );
    interiorBack.position.set(0, 1.95, 0.69);
    mg.add(interiorBack);
    // Slim dark glass front pane with vertical aluminum mullions
    const glassPane = new THREE.Mesh(new THREE.BoxGeometry(5.88, 3.7, 0.12), tintedGlassMat);
    glassPane.position.set(0, 1.93, 0.93);
    mg.add(glassPane);
    for (const mx of [-2.9, -1.45, 0, 1.45, 2.9]) {
      addBox(mg, 0.1, 3.75, 0.18, mx, 0.08, 0.95, darkSteelMat);
    }
    // Horizontal door transom & brass double-door pull handles
    addBox(mg, 5.95, 0.12, 0.2, 0, 2.52, 0.95, darkSteelMat);
    addBox(mg, 0.08, 0.62, 0.14, -0.18, 0.92, 1.03, brushedBrassMat);
    addBox(mg, 0.08, 0.62, 0.14, 0.18, 0.92, 1.03, brushedBrassMat);

    // 4. Cantilevered entrance marquee canopy with warm underside glow & crisp backlit signage
    addBox(mg, 7.6, 0.52, 2.8, 0, 3.45, 2.15, darkSteelMat, true);
    addBox(mg, 7.72, 0.08, 2.92, 0, 3.42, 2.15, neonGoldMat);
    addBox(mg, 7.72, 0.08, 2.92, 0, 3.94, 2.15, brushedBrassMat);
    for (const cx of [-3.35, 3.35]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.42, 12), darkSteelMat);
      col.position.set(cx, 1.78, 3.22);
      col.castShadow = !isSoftwareGl;
      mg.add(col);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 12), brushedBrassMat);
      collar.position.set(cx, 0.14, 3.22);
      mg.add(collar);
    }
    const underLight = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.3), warmGlowMat);
    underLight.rotation.x = Math.PI / 2;
    underLight.position.set(0, 3.41, 2.15);
    mg.add(underLight);
    const marqueeMat = new THREE.MeshBasicMaterial({ map: makeMarqueeTexture() });
    const marqueeSign = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.35), marqueeMat);
    marqueeSign.position.set(0, 4.48, 1.11);
    mg.add(marqueeSign);
    addBox(mg, 7.05, 1.52, 0.22, 0, 3.74, 0.99, darkSteelMat);
    const lipCyan = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.07, 0.08), neonCyanMat);
    lipCyan.position.set(-1.88, 3.72, 3.56);
    const lipMag = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.07, 0.08), neonMagentaMat);
    lipMag.position.set(1.88, 3.72, 3.56);
    mg.add(lipCyan, lipMag);

    // 5. Sculptural rooftop emblem (glowing twin acoustic rings flanking center crown)
    const pulseRings: THREE.Mesh[] = [];
    for (const [rx, mat] of [
      [-1.7, neonCyanMat],
      [1.7, neonMagentaMat],
    ] as [number, THREE.MeshBasicMaterial][]) {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.22, 24), darkSteelMat);
      housing.rotation.x = Math.PI / 2;
      housing.position.set(rx, 5.95, 0.1);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 10, 28), mat);
      ring.position.set(rx, 5.95, 0.23);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 0.14, 18), brushedBrassMat);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(rx, 5.95, 0.21);
      mg.add(housing, ring, cone);
      pulseRings.push(ring);
      dynamicObjects.push(ring);
    }

    // 6. Sculptural vertical blade landmark tower on west facade corner
    addBox(mg, 0.56, 8.95, 0.56, -5.55, 0.08, 1.5, darkSteelMat, true);
    const bladeTex = makeVerticalBladeTexture();
    const bladeMat = new THREE.MeshBasicMaterial({ map: bladeTex });
    const bladeFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 6.2, 0.26), darkSteelMat);
    bladeFrame.position.set(-5.55, 5.95, 2.16);
    bladeFrame.castShadow = !isSoftwareGl;
    const bladeFront = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 5.9), bladeMat);
    bladeFront.position.set(-5.55, 5.95, 2.3);
    const bladeBack = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 5.9), bladeMat);
    bladeBack.position.set(-5.55, 5.95, 2.02);
    bladeBack.rotation.y = Math.PI;
    const bladeEdgeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6.25, 0.3), neonCyanMat);
    bladeEdgeL.position.set(-6.34, 5.95, 2.16);
    const bladeEdgeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6.25, 0.3), neonMagentaMat);
    bladeEdgeR.position.set(-4.76, 5.95, 2.16);
    mg.add(bladeFrame, bladeFront, bladeBack, bladeEdgeL, bladeEdgeR);

    // 7. Animated 3D facade equalizer LED fins on left & right wings (pulsed at 95 BPM!)
    const eqBars: { mesh: THREE.Mesh; phase: number; baseH: number }[] = [];
    const eqColors = [0x22d3ee, 0x38bdf8, 0xfacc15, 0xf43f5e, 0xfb7185, 0xfacc15];
    const wingXs = [-5.8, -5.28, -4.76, -4.24, -3.72, -3.35, 3.35, 3.72, 4.24, 4.76, 5.28, 5.8];
    wingXs.forEach((wx, idx) => {
      const colHex = eqColors[idx % eqColors.length];
      const barMat = new THREE.MeshBasicMaterial({ color: colHex });
      const baseH = 1.65;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26, baseH, 0.14), barMat);
      bar.position.set(wx, 1.2 + baseH * 0.5, 1.03);
      mg.add(bar);
      eqBars.push({ mesh: bar, phase: idx * 0.72, baseH });
      dynamicObjects.push(bar);

      addBox(mg, 0.34, 3.55, 0.06, wx, 0.7, 0.93, darkSteelMat);
    });

    // 8. VIP red carpet runner + inset LED guide strips + polished brass stanchions & velvet ropes
    const carpetGeo = new THREE.BoxGeometry(2.55, 0.04, 4.55);
    scaleBoxUVs(carpetGeo, 2.55, 0.04, 4.55, 2.4);
    const carpet = new THREE.Mesh(carpetGeo, carpetMat);
    carpet.position.set(0, 0.095, 3.3);
    carpet.receiveShadow = true;
    mg.add(carpet);
    for (const lx of [-1.42, 1.42]) {
      const ledStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.045, 4.55),
        lx < 0 ? neonCyanMat : neonMagentaMat,
      );
      ledStrip.position.set(lx, 0.095, 3.3);
      mg.add(ledStrip);
    }
    const postMat = brushedBrassMat;
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x5f0f24, roughness: 0.78, metalness: 0.1 });
    for (const side of [-1, 1]) {
      const px = side * 1.62;
      const zStops = [1.65, 3.2, 4.75];
      for (const pz of zStops) {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 12), postMat);
        base.position.set(px, 0.11, pz);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.76, 8), postMat);
        stem.position.set(px, 0.52, pz);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), postMat);
        finial.position.set(px, 0.92, pz);
        mg.add(base, stem, finial);
      }
      for (let i = 0; i < zStops.length - 1; i++) {
        const zMid = (zStops[i] + zStops[i + 1]) * 0.5;
        const rope = new THREE.Mesh(
          new THREE.CylinderGeometry(0.025, 0.025, zStops[i + 1] - zStops[i] - 0.1, 8),
          ropeMat,
        );
        rope.rotation.x = Math.PI / 2;
        rope.position.set(px, 0.78, zMid);
        mg.add(rope);
      }
    }

    // 9. Twin architectural concrete planters with lush foliage clusters + uplights
    const foliageDark = new THREE.MeshStandardMaterial({ color: 0x1e4d32, roughness: 0.88 });
    const foliageLight = new THREE.MeshStandardMaterial({ color: 0x2f754a, roughness: 0.85 });
    for (const px of [-3.35, 3.35]) {
      addBox(mg, 1.55, 0.62, 1.25, px, 0.08, 1.95, concretePlanterMat, true, 1.6);
      addBox(mg, 1.61, 0.06, 1.31, px, 0.68, 1.95, brushedBrassMat);
      for (const [ox, oz, r, m] of [
        [-0.36, 0.08, 0.42, foliageDark],
        [0.34, -0.1, 0.38, foliageLight],
        [0.02, 0.14, 0.46, foliageLight],
        [0.0, -0.18, 0.34, foliageDark],
      ] as [number, number, number, THREE.MeshStandardMaterial][]) {
        const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), m);
        shrub.position.set(px + ox, 0.96 + r * 0.25, 1.95 + oz);
        shrub.castShadow = !isSoftwareGl;
        mg.add(shrub);
      }
    }

    // 10. Sleek illuminated entrance plaza bollards along front sidewalk edge
    for (const bx of [-7.0, -3.9, -2.15, 2.15, 3.9, 7.0]) {
      const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.78, 10), darkSteelMat);
      bBody.position.set(bx, 0.47, 5.45);
      const bLight = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.16, 10), warmGlowMat);
      bLight.position.set(bx, 0.74, 5.45);
      const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.06, 10), darkSteelMat);
      bCap.position.set(bx, 0.86, 5.45);
      mg.add(bBody, bLight, bCap);
    }

    // Register smooth 95 BPM music-club animation into existing Jerez animate loop
    fountainAnimators.push((elapsed: number) => {
      const beatPhase = elapsed * ((95 / 60) * Math.PI * 2);
      const pulse = Math.pow(Math.max(0, Math.sin(beatPhase * 0.5)), 2);
      for (let i = 0; i < eqBars.length; i++) {
        const b = eqBars[i];
        const wave = 0.42 + 0.58 * Math.abs(Math.sin(beatPhase * 0.5 + b.phase));
        const scaleY = 0.48 + wave * 1.12;
        b.mesh.scale.y = scaleY;
        b.mesh.position.y = 1.05 + (b.baseH * scaleY) * 0.5;
      }
      const ringScale = 1 + pulse * 0.075;
      for (let i = 0; i < pulseRings.length; i++) {
        pulseRings[i].scale.setScalar(ringScale);
      }
    });

    group.add(mg);
    boxColliders.push({ minX: sx - 82, maxX: sx + 82, minY: sy - 74, maxY: sy + 14 });
    addHitProxy('jerez-musica', sx, sy - 30, 13.8, 6.2, 7.6);
    addPublicLabel('Pasos al Ritmo', sx, sy - 30, 7.8);

    // Two sleek valet cars parked parallel on outer wings of the plaza (central VIP entrance wide open)
    parkedCarSpecs.push(
      { px: sx - 66, py: sy + 42, yaw: 0, color: '#111827', style: 'coupe' },
      { px: sx + 66, py: sy + 42, yaw: Math.PI, color: '#CBD5E1', style: 'sedan' },
    );
  }

  // GAS STATION (-1690, 845)
  {
    const gx = -1690;
    const gy = 845;
    const gg = new THREE.Group();
    gg.position.set(to3DX(gx), baseY, to3DZ(gy));
    const padGeo = new THREE.BoxGeometry(14.5, 0.08, 9.8);
    scaleBoxUVs(padGeo, 14.5, 0.08, 9.8, 3.2);
    const pad = new THREE.Mesh(padGeo, asphaltMat);
    pad.position.set(0, 0.026, 0);
    pad.receiveShadow = true;
    gg.add(pad);
    const gasRedTex = makeArchitecturalConcreteTextures('#B91C1C', anisotropy);
    const gasRedMat = new THREE.MeshStandardMaterial({
      map: gasRedTex.map,
      bumpMap: gasRedTex.bumpMap,
      bumpScale: 0.07,
      roughness: 0.42,
      metalness: 0.25,
    });
    for (const px of [-4.2, 4.2]) {
      addBox(gg, 0.44, 4.0, 0.44, px, 0, 1.2, whiteStuccoMat, true, 2.4);
    }
    addBox(gg, 11.2, 0.72, 5.2, 0, 3.85, 1.2, whiteStuccoMat, true, 2.8);
    addBox(gg, 11.3, 0.25, 5.3, 0, 4.5, 1.2, gasRedMat, false, 2.8);
    for (const ix of [-2.4, 2.4]) {
      addBox(gg, 1.6, 0.18, 0.85, ix, 0.05, 1.2, curbMat, false, 1.6);
      addBox(gg, 0.75, 1.55, 0.48, ix, 0.22, 1.2, gasRedMat, false, 1.4);
    }
    addBox(gg, 7.6, 3.1, 3.2, 0, 0, -3.1, whiteStuccoMat, true, 2.8);
    addBox(gg, 4.2, 2.0, 0.2, 0, 0, -1.42, glassBlueMat);
    addBox(gg, 1.4, 5.2, 0.45, -6.2, 0, 3.4, darkIronMat, true);
    const pylonTex = makeSignTexture('24H', 'G-95 · DIÉSEL · GLP', '#991B1B', '#FFFFFF', '#FDE047', anisotropy);
    const pSouth = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 3.4), new THREE.MeshBasicMaterial({ map: pylonTex }));
    pSouth.position.set(-6.2, 3.15, 3.64);
    const pNorth = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 3.4), new THREE.MeshBasicMaterial({ map: pylonTex }));
    pNorth.position.set(-6.2, 3.15, 3.16);
    pNorth.rotation.y = Math.PI;
    const gasTex = makeSignTexture('GASOLINERA', '24H · DIÉSEL · 95 · TIENDA', '#991B1B', '#FFFFFF', '#FDE047', anisotropy);
    const gs = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.1), new THREE.MeshBasicMaterial({ map: gasTex }));
    gs.position.set(0, 4.22, 3.87);
    gg.add(pSouth, pNorth, gs);
    group.add(gg);
    boxColliders.push({ minX: gx - 50, maxX: gx + 50, minY: gy - 62, maxY: gy - 18 });
    addHitProxy('jerez-gasolinera', gx, gy, 12, 5.5, 9);
    addPublicLabel('Estación de Servicio Jerez 24H', gx, gy, 7.0);
  }

  // URBAN PARK (-1690, 1100) with real Alcalá azulejo fountain, trees & grass tufts
  {
    const px = -1690;
    const py = 1100;
    const pg = new THREE.Group();
    pg.position.set(to3DX(px), baseY, to3DZ(py));
    const lawnGeo = new THREE.BoxGeometry(16.2, 0.1, 10.6);
    scaleBoxUVs(lawnGeo, 16.2, 0.1, 10.6, 3.0);
    const lawn = new THREE.Mesh(lawnGeo, grassParkMat);
    lawn.position.y = 0.04;
    lawn.receiveShadow = true;
    const crossAGeo = new THREE.BoxGeometry(16.2, 0.12, 2.2);
    scaleBoxUVs(crossAGeo, 16.2, 0.12, 2.2, 5.4);
    const crossA = new THREE.Mesh(crossAGeo, plazaTileMat);
    crossA.position.y = 0.05;
    crossA.receiveShadow = true;
    const crossBGeo = new THREE.BoxGeometry(2.2, 0.12, 10.6);
    scaleBoxUVs(crossBGeo, 2.2, 0.12, 10.6, 5.4);
    const crossB = new THREE.Mesh(crossBGeo, plazaTileMat);
    crossB.position.y = 0.05;
    crossB.receiveShadow = true;
    const parkFountain = createHyperRealFountainGroup(
      textures.water,
      textures.waterBump,
      anisotropy,
      0.56,
    );
    parkFountain.group.position.set(0, 0.08, 0);
    dynamicObjects.push(parkFountain.group);
    fountainAnimators.push(parkFountain.animate);
    pg.add(lawn, crossA, crossB, parkFountain.group);
    group.add(pg);
    for (const [tx, ty] of [
      [-68, -42],
      [68, -42],
      [-68, 42],
      [68, 42],
    ]) {
      jerezTrees.push({ x: px + tx, y: py + ty, r: 24, kind: tx > 0 ? 'olive' : 'cork' });
      grassTuftPositions.push([px + tx * 0.7, py + ty * 0.7, 0.9]);
    }
    benchPositions.push([px - 42, py - 18, 0], [px + 42, py + 18, Math.PI]);
    binPositions.push([px - 75, py], [px + 75, py]);
  }

  // SPORTS COMPLEX / POLIDEPORTIVO (-1690, 1345) — 100% El Prado FIFA Hyper-Real Stadium!
  {
    const px = -1690;
    const py = 1345;
    const stadium = createHyperRealFootballStadiumGroup(15.2, 9.2, false, anisotropy);
    stadium.position.set(to3DX(px), baseY, to3DZ(py));
    // Low south-facing perimeter signboard so it identifies the venue without blocking the pitch
    addBox(stadium, 5.4, 0.92, 0.16, 0, 0.08, 5.25, darkIronMat);
    const stadTex = makeSignTexture('ESTADIO MUNICIPAL', 'POLIDEPORTIVO DE JEREZ', '#14532D', '#FFFFFF', '#86EFAC', anisotropy);
    const sSign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.78), new THREE.MeshBasicMaterial({ map: stadTex }));
    sSign.position.set(0, 0.54, 5.35);
    stadium.add(sSign);
    group.add(stadium);
  }

  // Avenue ornamental palms & Mediterranean shade trees (real Alcalá volumetric foliage!)
  for (let tx = -2950; tx <= -1600; tx += 220) {
    if (Math.abs(tx - -2240) >= 310) {
      jerezTrees.push({ x: tx, y: 405, r: 22, kind: 'palm' });
    }
    if (Math.abs(tx - -2240) >= 120) {
      jerezTrees.push({ x: tx, y: 1535, r: 22, kind: 'palm' });
    }
  }
  for (let ty = 560; ty <= 1380; ty += 220) {
    if (Math.abs(ty - 970) < 120) continue;
    jerezTrees.push({ x: -1472, y: ty, r: 23, kind: ty % 440 === 0 ? 'orange' : 'olive' });
    jerezTrees.push({ x: -3092, y: ty, r: 23, kind: ty % 440 === 0 ? 'cork' : 'olive' });
  }

  // Subtle green belt shrubs & grass tufts framing outer border of Jerez into surrounding meadow
  for (let i = 0; i < 42; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const gx = side < 0 ? -3315 + rand() * 80 : -1360 + rand() * 60;
    const gy = 280 + rand() * 1500;
    if (Math.abs(gy - 970) < 80) continue;
    grassTuftPositions.push([gx, gy, 0.95 + rand() * 0.65]);
  }

  // ---------------------------------------------------------------------------
  // 8. REALISTIC ALCALÁ TREES, GRASS TUFTS, MULTI-PART FURNITURE & CARS
  // ---------------------------------------------------------------------------
  const realTreesBundle = createRealisticTreeGroup(
    jerezTrees,
    getTerrainHeight,
    to3DX,
    to3DZ,
    anisotropy,
  );
  group.add(realTreesBundle.group);
  for (const t of jerezTrees) {
    circleColliders.push({ cx: t.x, cy: t.y, r: Math.max(4.5, Math.round(t.r * 0.24)) });
  }

  // Alpha-cutout volumetric grass tufts & garden shrubs
  if (grassTuftPositions.length > 0) {
    const g1 = new THREE.PlaneGeometry(1.15, 0.85);
    g1.translate(0, 0.36, 0);
    const tuftMat = new THREE.MeshStandardMaterial({
      color: 0xc2d89f,
      map: rt.grassTuftCard,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.9,
    });
    const instA = new THREE.InstancedMesh(g1, tuftMat, grassTuftPositions.length);
    const instB = new THREE.InstancedMesh(g1, tuftMat, grassTuftPositions.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < grassTuftPositions.length; i++) {
      const [px, py, sc] = grassTuftPositions[i];
      const yaw = rand() * Math.PI * 2;
      dummy.position.set(to3DX(px), baseY + 0.02, to3DZ(py));
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      instA.setMatrixAt(i, dummy.matrix);
      dummy.rotation.set(0, yaw + Math.PI * 0.5, 0);
      dummy.updateMatrix();
      instB.setMatrixAt(i, dummy.matrix);
    }
    instA.instanceMatrix.needsUpdate = true;
    instB.instanceMatrix.needsUpdate = true;
    instA.computeBoundingSphere();
    instB.computeBoundingSphere();
    group.add(instA, instB);
  }

  // Multi-part Spanish LED streetlamps (base, tapered pole, arm, emissive fixture + radial ground light pool!)
  if (lampPositions.length > 0) {
    const baseGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.55, 8);
    baseGeo.translate(0, 0.275, 0);
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.08, 3.35, 8);
    poleGeo.translate(0, 2.2, 0);
    const armGeo = new THREE.BoxGeometry(0.82, 0.08, 0.09);
    armGeo.translate(0.38, 3.84, 0);
    const headGeo = new THREE.BoxGeometry(0.38, 0.11, 0.22);
    headGeo.translate(0.75, 3.8, 0);
    const poolGeo = new THREE.PlaneGeometry(7.6, 7.6);
    poolGeo.rotateX(-Math.PI / 2);

    const lampHeadMat = new THREE.MeshStandardMaterial({
      color: 0xe6e0d4,
      emissive: new THREE.Color(0xffd07a),
      emissiveIntensity: 0,
      roughness: 0.25,
    });
    lampHeadMatRef = lampHeadMat;

    const lampPoolMat = new THREE.MeshBasicMaterial({
      map: createLampGroundPoolTexture(),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    lampPoolMatRef = lampPoolMat;

    const bInst = new THREE.InstancedMesh(baseGeo, darkIronMat, lampPositions.length);
    const pInst = new THREE.InstancedMesh(poleGeo, darkIronMat, lampPositions.length);
    const aInst = new THREE.InstancedMesh(armGeo, darkIronMat, lampPositions.length);
    const hInst = new THREE.InstancedMesh(headGeo, lampHeadMat, lampPositions.length);
    const poolInst = new THREE.InstancedMesh(poolGeo, lampPoolMat, lampPositions.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < lampPositions.length; i++) {
      const [px, py, yaw] = lampPositions[i];
      const wx = to3DX(px);
      const wz = to3DZ(py);
      dummy.position.set(wx, baseY, wz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bInst.setMatrixAt(i, dummy.matrix);
      pInst.setMatrixAt(i, dummy.matrix);
      aInst.setMatrixAt(i, dummy.matrix);
      hInst.setMatrixAt(i, dummy.matrix);

      // Position soft ground light pool directly under the overhanging LED fixture
      const hx = wx + Math.cos(yaw) * 0.75;
      const hz = wz - Math.sin(yaw) * 0.75;
      lampWorldCoords.push([hx, baseY + 3.6, hz]);
      dummy.position.set(hx, baseY + 0.14, hz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poolInst.setMatrixAt(i, dummy.matrix);
    }
    for (const inst of [bInst, pInst, aInst, hInst, poolInst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
  }

  // Multi-part park benches (wooden seat + backrest + cast-iron legs)
  for (const [px, py, yaw] of benchPositions) {
    const bg = new THREE.Group();
    bg.position.set(to3DX(px), baseY + 0.06, to3DZ(py));
    bg.rotation.y = yaw;
    addBox(bg, 1.56, 0.09, 0.5, 0, 0.42, 0, woodMat);
    addBox(bg, 1.56, 0.36, 0.08, 0, 0.56, -0.22, woodMat);
    for (const lx of [-0.64, 0.64]) {
      addBox(bg, 0.09, 0.46, 0.46, lx, 0, 0, darkIronMat);
    }
    group.add(bg);
  }

  // Multi-part trash bins (cylindrical body + domed lid rim)
  for (const [px, py] of binPositions) {
    const tg = new THREE.Group();
    tg.position.set(to3DX(px), baseY + 0.06, to3DZ(py));
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.68, 10), darkIronMat);
    body.position.y = 0.34;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 10), woodMat);
    lid.position.y = 0.72;
    tg.add(body, lid);
    group.add(tg);
  }

  // Real multi-part 3D parked cars (identical quality to Alcalá's cars!)
  for (const pc of parkedCarSpecs) {
    const car = createCar3D(pc.color, { style: pc.style });
    car.position.set(to3DX(pc.px), getTerrainHeight(pc.px, pc.py), to3DZ(pc.py));
    car.rotation.y = -pc.yaw;
    group.add(car);
  }

  // Animated update loop (shimmering azulejo fountains + traffic lights + palm breeze!)
  const palmCrowns = realTreesBundle.palmCrowns;
  for (let i = 0; i < palmCrowns.length; i++) {
    dynamicObjects.push(palmCrowns[i]);
  }
  const animate = (elapsed: number) => {
    for (let i = 0; i < fountainAnimators.length; i++) {
      fountainAnimators[i](elapsed);
    }
    for (let i = 0; i < palmCrowns.length; i++) {
      palmCrowns[i].rotation.z = Math.sin(elapsed * 1.15 + i * 0.9) * 0.045;
      palmCrowns[i].rotation.x = Math.cos(elapsed * 0.85 + i * 1.3) * 0.035;
    }
    for (let i = 0; i < trafficLightBulbs.length; i++) {
      const tl = trafficLightBulbs[i];
      const cyc = (elapsed + tl.phase) % 10;
      tl.green.color.setHex(cyc < 5.0 ? 0x22c55e : 0x052e16);
      tl.amber.color.setHex(cyc >= 5.0 && cyc < 6.4 ? 0xf59e0b : 0x3f2e08);
      tl.red.color.setHex(cyc >= 6.4 ? 0xef4444 : 0x450a0a);
    }
  };

  // Smooth Day / Sunset / Night response across Jerez windows, streetlamps, light pools & Área Sur exterior
  const applyDayNight = (lighting: WorldLightingState) => {
    const winInt = lighting.windowFactor * 1.15;
    for (let i = 0; i < nightWindowMats.length; i++) {
      nightWindowMats[i].emissiveIntensity = winInt;
    }
    if (lampHeadMatRef) {
      lampHeadMatRef.emissiveIntensity = lighting.lampFactor * 2.8;
    }
    if (lampPoolMatRef) {
      lampPoolMatRef.opacity = lighting.lampFactor * 0.56;
    }
    if (areaSurCurtainMatRef) {
      areaSurCurtainMatRef.emissiveIntensity = lighting.shopSignFactor * 0.42;
    }
    for (let i = 0; i < nightSignBasicMats.length; i++) {
      const entry = nightSignBasicMats[i];
      entry.mat.color.copy(entry.dayCol).lerp(entry.nightCol, lighting.shopSignFactor);
    }
  };

  return { group, circleColliders, boxColliders, hitProxies, lampWorldCoords, dynamicObjects, applyDayNight, animate };
}
