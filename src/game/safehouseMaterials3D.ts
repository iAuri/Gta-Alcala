/**
 * Procedural PBR CanvasTexture & material cache for the multi-room 3D Safehouse.
 * Every albedo map uses SRGBColorSpace; bump/roughness maps use linear NoColorSpace.
 * Tracks all generated textures/materials for deterministic disposal on unmount.
 */
import * as THREE from 'three';
import {
  FLOOR_FINISHES_BY_ID,
  WALL_FINISHES_BY_ID,
  type FloorPatternKind,
  type SurfaceFinishDef,
  type WallPatternKind,
} from '../shared/safehouseLayout.ts';

function seededHash(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function makeTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  opts: {
    linear?: boolean;
    repeatX?: number;
    repeatY?: number;
    clamp?: boolean;
    anisotropy?: number;
  } = {},
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!opts.clamp) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

export class SafehouseMaterialLibrary {
  private readonly anisotropy: number;
  private readonly textures: THREE.Texture[] = [];
  private readonly materials = new Map<string, THREE.Material>();
  private readonly finishMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly roomSignMaterials = new Map<string, THREE.MeshBasicMaterial>();

  readonly contactShadowTex: THREE.CanvasTexture;
  readonly rugTex: THREE.CanvasTexture;
  readonly juteRugTex: THREE.CanvasTexture;
  readonly boucleBumpTex: THREE.CanvasTexture;
  readonly tvScreenTex: THREE.CanvasTexture;
  readonly monitorTex: THREE.CanvasTexture;
  readonly arcadeTex: THREE.CanvasTexture;
  readonly paintingTex: THREE.CanvasTexture;
  readonly vinylTex: THREE.CanvasTexture;
  readonly poolFeltTex: THREE.CanvasTexture;
  readonly banknoteTex: THREE.CanvasTexture;
  readonly hygrometerTex: THREE.CanvasTexture;
  readonly ceilingMat: THREE.MeshStandardMaterial;
  readonly trimWoodMat: THREE.MeshStandardMaterial;
  readonly walnutMat: THREE.MeshStandardMaterial;
  readonly marbleTopMat: THREE.MeshStandardMaterial;
  readonly velvetBlueMat: THREE.MeshStandardMaterial;
  readonly creamCeramicMat: THREE.MeshStandardMaterial;
  readonly darkSteelMat: THREE.MeshStandardMaterial;
  readonly brushedSteelMat: THREE.MeshStandardMaterial;
  readonly brassMat: THREE.MeshStandardMaterial;
  readonly goldMat: THREE.MeshStandardMaterial;
  readonly chromeMat: THREE.MeshStandardMaterial;
  readonly glassMat: THREE.MeshPhysicalMaterial;
  readonly terracottaMat: THREE.MeshStandardMaterial;
  readonly soilDryMat: THREE.MeshStandardMaterial;
  readonly soilWetMat: THREE.MeshStandardMaterial;
  readonly leafMat: THREE.MeshStandardMaterial;
  readonly leafDarkMat: THREE.MeshStandardMaterial;
  readonly rubberMat: THREE.MeshStandardMaterial;

  constructor(maxAnisotropy: number) {
    this.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

    this.contactShadowTex = this.trackTex(
      makeTexture(
        128,
        128,
        (ctx, s) => {
          const g = ctx.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s / 2 - 2);
          g.addColorStop(0, 'rgba(10, 8, 6, 0.56)');
          g.addColorStop(0.55, 'rgba(10, 8, 6, 0.24)');
          g.addColorStop(1, 'rgba(10, 8, 6, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
        },
        { clamp: true, anisotropy: 2 },
      ),
    );

    this.rugTex = this.trackTex(
      makeTexture(
        256,
        256,
        (ctx, s) => {
          ctx.fillStyle = '#7D3025';
          ctx.fillRect(0, 0, s, s);
          // Cream and indigo Mediterranean woven borders
          ctx.strokeStyle = '#DFC9A6';
          ctx.lineWidth = 10;
          ctx.strokeRect(14, 14, s - 28, s - 28);
          ctx.strokeStyle = '#243447';
          ctx.lineWidth = 6;
          ctx.strokeRect(28, 28, s - 56, s - 56);
          ctx.strokeStyle = '#C99B58';
          ctx.lineWidth = 3;
          ctx.strokeRect(42, 42, s - 84, s - 84);
          // Central geometric diamond medallion
          ctx.fillStyle = '#243447';
          ctx.beginPath();
          ctx.moveTo(s / 2, 62);
          ctx.lineTo(s - 62, s / 2);
          ctx.lineTo(s / 2, s - 62);
          ctx.lineTo(62, s / 2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#DFC9A6';
          ctx.beginPath();
          ctx.moveTo(s / 2, 86);
          ctx.lineTo(s - 86, s / 2);
          ctx.lineTo(s / 2, s - 86);
          ctx.lineTo(86, s / 2);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#8B3A2E';
          ctx.beginPath();
          ctx.moveTo(s / 2, 108);
          ctx.lineTo(s - 108, s / 2);
          ctx.lineTo(s / 2, s - 108);
          ctx.lineTo(108, s / 2);
          ctx.closePath();
          ctx.fill();
          // Subtle textile weave grain
          for (let y = 0; y < s; y += 2) {
            ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
            ctx.fillRect(0, y, s, 1);
          }
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );

    this.juteRugTex = this.trackTex(
      makeTexture(
        256,
        256,
        (ctx, s) => {
          const cx = s / 2;
          const cy = s / 2;
          ctx.fillStyle = '#B49164';
          ctx.fillRect(0, 0, s, s);
          for (let r = 8; r < s / 2; r += 8) {
            ctx.strokeStyle = r % 16 === 0 ? '#D2B488' : '#8F6C42';
            ctx.lineWidth = 6.5;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = 'rgba(60, 40, 18, 0.25)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );

    this.boucleBumpTex = this.trackTex(
      makeTexture(
        128,
        128,
        (ctx, s) => {
          ctx.fillStyle = '#7A7A7A';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 1400; i++) {
            const x = seededHash(i, 1, 211) * s;
            const y = seededHash(i, 2, 211) * s;
            const v = Math.round(90 + seededHash(i, 3, 211) * 130);
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.beginPath();
            ctx.arc(x, y, 1.8 + (i % 2) * 0.8, 0, Math.PI * 2);
            ctx.fill();
          }
        },
        { linear: true, repeatX: 4, repeatY: 4, anisotropy: this.anisotropy },
      ),
    );

    this.tvScreenTex = this.trackTex(
      makeTexture(
        512,
        288,
        (ctx, w, h) => {
          // Mediterranean golden sunset over sea & Andalusian hills
          const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
          sky.addColorStop(0, '#0F2544');
          sky.addColorStop(0.42, '#4A3B69');
          sky.addColorStop(0.75, '#D97745');
          sky.addColorStop(1, '#FCD34D');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, w, h);
          // Warm sun glow
          const sun = ctx.createRadialGradient(w * 0.56, h * 0.52, 8, w * 0.56, h * 0.52, 92);
          sun.addColorStop(0, 'rgba(255, 250, 214, 1)');
          sun.addColorStop(0.35, 'rgba(253, 200, 90, 0.72)');
          sun.addColorStop(1, 'rgba(253, 200, 90, 0)');
          ctx.fillStyle = sun;
          ctx.fillRect(0, 0, w, h);
          // Distant mountain silhouette
          ctx.fillStyle = '#2B2438';
          ctx.beginPath();
          ctx.moveTo(0, h * 0.64);
          ctx.quadraticCurveTo(w * 0.18, h * 0.42, w * 0.38, h * 0.59);
          ctx.quadraticCurveTo(w * 0.58, h * 0.48, w * 0.76, h * 0.58);
          ctx.quadraticCurveTo(w * 0.9, h * 0.45, w, h * 0.56);
          ctx.lineTo(w, h);
          ctx.lineTo(0, h);
          ctx.closePath();
          ctx.fill();
          // Shimmering ocean band
          const sea = ctx.createLinearGradient(0, h * 0.64, 0, h);
          sea.addColorStop(0, '#1C3554');
          sea.addColorStop(1, '#0B1726');
          ctx.fillStyle = sea;
          ctx.fillRect(0, h * 0.64, w, h * 0.36);
          for (let i = 0; i < 24; i++) {
            const ry = h * 0.66 + i * 4.2;
            const rw = 16 + (i * 7) % 58;
            ctx.fillStyle = `rgba(252, 211, 77, ${0.42 - i * 0.014})`;
            ctx.fillRect(w * 0.56 - rw / 2, ry, rw, 2);
          }
          // Subtle smart TV streaming UI bar at bottom
          ctx.fillStyle = 'rgba(10, 14, 20, 0.56)';
          ctx.fillRect(0, h - 42, w, 42);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 16px system-ui, sans-serif';
          ctx.fillText('ALCALÁ CINEMA 4K', 20, h - 16);
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(w - 140, h - 22, 74, 4);
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(w - 66, h - 22, 46, 4);
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );

    this.monitorTex = this.trackTex(
      makeTexture(
        256,
        160,
        (ctx, w, h) => {
          const bg = ctx.createLinearGradient(0, 0, w, h);
          bg.addColorStop(0, '#0F172A');
          bg.addColorStop(0.55, '#1E1B4B');
          bg.addColorStop(1, '#0D9488');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          // Glowing desktop window panels
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(14, 18, 128, 108);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
          ctx.fillRect(22, 32, 68, 6);
          ctx.fillStyle = 'rgba(167, 139, 250, 0.68)';
          ctx.fillRect(22, 46, 94, 5);
          ctx.fillRect(22, 58, 52, 5);
          ctx.fillStyle = 'rgba(52, 211, 153, 0.72)';
          ctx.fillRect(22, 70, 84, 5);
          ctx.fillRect(22, 82, 40, 5);
          // Side dashboard chart card
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(154, 18, 88, 108);
          for (let b = 0; b < 5; b++) {
            const bh = 22 + ((b * 19) % 58);
            ctx.fillStyle = b % 2 === 0 ? '#38BDF8' : '#2DD4BF';
            ctx.fillRect(166 + b * 14, 114 - bh, 9, bh);
          }
          // Dock bar
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.fillRect(72, h - 18, w - 144, 10);
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );

    this.arcadeTex = this.trackTex(
      makeTexture(
        256,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#090314';
          ctx.fillRect(0, 0, w, h);
          // Retro neon perspective grid floor
          ctx.strokeStyle = '#EC4899';
          ctx.lineWidth = 2;
          for (let y = h * 0.54; y < h; y += 16) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }
          for (let x = -60; x <= w + 60; x += 36) {
            ctx.beginPath();
            ctx.moveTo(w / 2, h * 0.52);
            ctx.lineTo(x, h);
            ctx.stroke();
          }
          // Synthwave sun
          const g = ctx.createLinearGradient(0, 44, 0, 128);
          g.addColorStop(0, '#FDE047');
          g.addColorStop(1, '#F43F5E');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(w / 2, 92, 46, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#090314';
          for (let s = 0; s < 5; s++) {
            ctx.fillRect(w / 2 - 50, 88 + s * 9, 100, 3);
          }
          // Crisp arcade title text
          ctx.fillStyle = '#38BDF8';
          ctx.font = 'bold 28px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('ALCALÁ 86', w / 2, 34);
          ctx.fillStyle = '#FACC15';
          ctx.font = 'bold 16px monospace';
          ctx.fillText('INSERT COIN', w / 2, h - 22);
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );

    this.paintingTex = this.trackTex(
      makeTexture(
        256,
        320,
        (ctx, w, h) => {
          // Warm abstract Andalusian arches & terracotta landscape
          ctx.fillStyle = '#EAE0CE';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#B85A3A';
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.42, 74, Math.PI, 0);
          ctx.lineTo(w * 0.5 + 74, h * 0.88);
          ctx.lineTo(w * 0.5 - 74, h * 0.88);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#D99E4E';
          ctx.beginPath();
          ctx.arc(w * 0.56, h * 0.3, 34, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#364A3D';
          ctx.beginPath();
          ctx.moveTo(22, h * 0.88);
          ctx.quadraticCurveTo(w * 0.38, h * 0.58, w * 0.68, h * 0.72);
          ctx.quadraticCurveTo(w * 0.82, h * 0.66, w - 22, h * 0.78);
          ctx.lineTo(w - 22, h * 0.88);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#241B14';
          ctx.lineWidth = 4;
          ctx.strokeRect(20, 20, w - 40, h - 40);
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );

    this.vinylTex = this.trackTex(
      makeTexture(
        256,
        256,
        (ctx, s) => {
          const c = s / 2;
          ctx.fillStyle = '#141416';
          ctx.fillRect(0, 0, s, s);
          for (let r = 34; r < 118; r += 3) {
            ctx.strokeStyle = r % 9 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.04)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(c, c, r, 0, Math.PI * 2);
            ctx.stroke();
          }
          // Warm amber record label
          ctx.fillStyle = '#D97706';
          ctx.beginPath();
          ctx.arc(c, c, 32, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF3C7';
          ctx.beginPath();
          ctx.arc(c, c, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#111827';
          ctx.beginPath();
          ctx.arc(c, c, 4.5, 0, Math.PI * 2);
          ctx.fill();
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );

    this.poolFeltTex = this.trackTex(
      makeTexture(
        256,
        128,
        (ctx, w, h) => {
          ctx.fillStyle = '#0D5E4C';
          ctx.fillRect(0, 0, w, h);
          // Subtle baize felt fiber noise
          for (let i = 0; i < 900; i++) {
            const x = seededHash(i, 1, 313) * w;
            const y = seededHash(i, 2, 313) * h;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
            ctx.fillRect(x, y, 2, 2);
          }
          // Break line & foot spot
          ctx.strokeStyle = 'rgba(255,255,255,0.32)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(w * 0.25, 0);
          ctx.lineTo(w * 0.25, h);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.beginPath();
          ctx.arc(w * 0.72, h * 0.5, 3, 0, Math.PI * 2);
          ctx.fill();
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );

    this.banknoteTex = this.trackTex(
      makeTexture(
        128,
        64,
        (ctx, w, h) => {
          ctx.fillStyle = '#2E6A48';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#9BD1AC';
          ctx.lineWidth = 3;
          ctx.strokeRect(5, 5, w - 10, h - 10);
          ctx.fillStyle = '#D9F99D';
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1E4630';
          ctx.font = 'bold 14px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('GZC', w / 2, h / 2);
          // Bank strap
          ctx.fillStyle = '#F5E7C1';
          ctx.fillRect(w / 2 - 6, 0, 12, h);
        },
        { clamp: true, anisotropy: 2 },
      ),
    );

    this.hygrometerTex = this.trackTex(
      makeTexture(
        128,
        128,
        (ctx, s) => {
          ctx.fillStyle = '#111618';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 6;
          ctx.strokeRect(6, 6, s - 12, s - 12);
          ctx.fillStyle = '#22D3EE';
          ctx.font = 'bold 28px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('24.5°', s / 2, 48);
          ctx.fillStyle = '#4ADE80';
          ctx.font = 'bold 24px monospace';
          ctx.fillText('58% HR', s / 2, 84);
          ctx.fillStyle = '#94A3B8';
          ctx.font = '600 12px sans-serif';
          ctx.fillText('CLIMA ÓPTIMO', s / 2, 108);
        },
        { clamp: true, anisotropy: 2 },
      ),
    );

    const terracottaTex = this.trackTex(
      makeTexture(
        128,
        128,
        (ctx, s) => {
          ctx.fillStyle = '#A85838';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 420; i++) {
            const x = seededHash(i, 1, 71) * s;
            const y = seededHash(i, 2, 71) * s;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,190,0.08)' : 'rgba(60,24,12,0.12)';
            ctx.fillRect(x, y, 4, 3);
          }
        },
        { repeatX: 2, repeatY: 1, anisotropy: this.anisotropy },
      ),
    );

    this.ceilingMat = this.trackMat(
      'ceiling',
      new THREE.MeshStandardMaterial({ color: '#CFC8BC', roughness: 0.94, metalness: 0.02 }),
    );
    this.trimWoodMat = this.trackMat(
      'trimWood',
      new THREE.MeshStandardMaterial({ color: '#4A3323', roughness: 0.62, metalness: 0.05 }),
    );
    this.walnutMat = this.trackMat(
      'walnut',
      new THREE.MeshStandardMaterial({ color: '#5A3820', roughness: 0.42, metalness: 0.05 }),
    );
    this.marbleTopMat = this.trackMat(
      'marbleTop',
      new THREE.MeshPhysicalMaterial({
        color: '#DDD5C7',
        roughness: 0.22,
        metalness: 0.04,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14,
      }),
    );
    this.velvetBlueMat = this.trackMat(
      'velvetBlue',
      new THREE.MeshStandardMaterial({
        color: '#2F5262',
        bumpMap: this.boucleBumpTex,
        bumpScale: 0.008,
        roughness: 0.88,
        metalness: 0.04,
      }),
    );
    this.creamCeramicMat = this.trackMat(
      'creamCeramic',
      new THREE.MeshPhysicalMaterial({
        color: '#E7E0D4',
        roughness: 0.28,
        metalness: 0.02,
        clearcoat: 0.5,
      }),
    );
    this.darkSteelMat = this.trackMat(
      'darkSteel',
      new THREE.MeshStandardMaterial({ color: '#1F2529', roughness: 0.42, metalness: 0.8 }),
    );
    this.brushedSteelMat = this.trackMat(
      'brushedSteel',
      new THREE.MeshStandardMaterial({ color: '#9DA5AC', roughness: 0.28, metalness: 0.88 }),
    );
    this.brassMat = this.trackMat(
      'brass',
      new THREE.MeshStandardMaterial({ color: '#C8A045', roughness: 0.26, metalness: 0.92 }),
    );
    this.goldMat = this.trackMat(
      'gold',
      new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.18, metalness: 0.95 }),
    );
    this.chromeMat = this.trackMat(
      'chrome',
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.12, metalness: 0.96 }),
    );
    this.glassMat = this.trackMat(
      'glass',
      new THREE.MeshPhysicalMaterial({
        color: '#D8ECF8',
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        metalness: 0.1,
        transmission: 0.25,
      }),
    ) as THREE.MeshPhysicalMaterial;
    this.terracottaMat = this.trackMat(
      'terracotta',
      new THREE.MeshStandardMaterial({ map: terracottaTex, roughness: 0.82, metalness: 0.02 }),
    );
    this.soilDryMat = this.trackMat(
      'soilDry',
      new THREE.MeshStandardMaterial({ color: '#5A3E2B', roughness: 0.96, metalness: 0.0 }),
    );
    this.soilWetMat = this.trackMat(
      'soilWet',
      new THREE.MeshStandardMaterial({ color: '#271910', roughness: 0.42, metalness: 0.05 }),
    );
    this.leafMat = this.trackMat(
      'leaf',
      new THREE.MeshStandardMaterial({ color: '#3F7D38', roughness: 0.56, metalness: 0.02, side: THREE.DoubleSide }),
    );
    this.leafDarkMat = this.trackMat(
      'leafDark',
      new THREE.MeshStandardMaterial({ color: '#2A5928', roughness: 0.62, metalness: 0.02, side: THREE.DoubleSide }),
    );
    this.rubberMat = this.trackMat(
      'rubber',
      new THREE.MeshStandardMaterial({ color: '#181A1C', roughness: 0.88, metalness: 0.04 }),
    );
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex);
    return tex;
  }

  private trackMat<T extends THREE.Material>(key: string, mat: T): T {
    this.materials.set(key, mat);
    return mat;
  }

  /** Returns a cached PBR material for a wall finish ID, sized to wall repeat. */
  getWallMaterial(finishId: string): THREE.MeshStandardMaterial {
    const cacheKey = `wall_${finishId}`;
    const existing = this.finishMaterials.get(cacheKey);
    if (existing) return existing;

    const def = WALL_FINISHES_BY_ID.get(finishId) ?? WALL_FINISHES_BY_ID.get('warm_plaster')!;
    const mat = this.createSurfaceMaterial(def, 'wall');
    this.finishMaterials.set(cacheKey, mat);
    return mat;
  }

  /** Returns a cached PBR material for a floor finish ID, sized to floor repeat. */
  getFloorMaterial(finishId: string): THREE.MeshStandardMaterial {
    const cacheKey = `floor_${finishId}`;
    const existing = this.finishMaterials.get(cacheKey);
    if (existing) return existing;

    const def = FLOOR_FINISHES_BY_ID.get(finishId) ?? FLOOR_FINISHES_BY_ID.get('oak_parquet')!;
    const mat = this.createSurfaceMaterial(def, 'floor');
    this.finishMaterials.set(cacheKey, mat);
    return mat;
  }

  private createSurfaceMaterial(
    def: SurfaceFinishDef,
    kind: 'wall' | 'floor',
  ): THREE.MeshStandardMaterial {
    const repeatX = kind === 'floor' ? 4 : 2.6;
    const repeatY = kind === 'floor' ? 4 : 1.4;

    const albedo = this.trackTex(
      makeTexture(
        256,
        256,
        (ctx, s) => {
          this.drawPatternAlbedo(ctx, s, def);
        },
        { repeatX, repeatY, anisotropy: this.anisotropy },
      ),
    );
    const bump = this.trackTex(
      makeTexture(
        256,
        256,
        (ctx, s) => {
          this.drawPatternBump(ctx, s, def.pattern);
        },
        { linear: true, repeatX, repeatY, anisotropy: this.anisotropy },
      ),
    );

    return new THREE.MeshStandardMaterial({
      map: albedo,
      bumpMap: bump,
      bumpScale: def.bumpScale,
      roughness: def.roughness,
      metalness: def.metalness,
      envMapIntensity: def.metalness > 0.4 ? 1.15 : 0.72,
    });
  }

  private drawPatternAlbedo(ctx: CanvasRenderingContext2D, s: number, def: SurfaceFinishDef): void {
    ctx.fillStyle = def.baseColor;
    ctx.fillRect(0, 0, s, s);
    const p = def.pattern;

    if (p === 'parquet' || p === 'walnut') {
      const planks = 6;
      const ph = s / planks;
      for (let r = 0; r < planks; r++) {
        const y = r * ph;
        const shift = (r % 2) * (s * 0.35);
        for (let c = -1; c < 3; c++) {
          const x = c * (s * 0.5) + shift;
          const tint = (seededHash(c + 2, r, 11) - 0.5) * 0.16;
          ctx.fillStyle = tint > 0 ? def.baseColor : def.secondaryColor;
          ctx.globalAlpha = 0.86 + Math.abs(tint);
          ctx.fillRect(x + 1, y + 1, s * 0.5 - 2, ph - 2);
          ctx.globalAlpha = 1;
          // Wood grain streaks
          ctx.fillStyle = 'rgba(20,12,6,0.12)';
          for (let g = 0; g < 6; g++) {
            const gy = y + 3 + (g * (ph - 6)) / 6;
            ctx.fillRect(x + 2, gy, s * 0.5 - 4, 1.5);
          }
          // Plank seam
          ctx.fillStyle = 'rgba(12,8,4,0.34)';
          ctx.fillRect(x, y, s * 0.5, 1.5);
          ctx.fillRect(x, y, 1.5, ph);
        }
      }
      return;
    }

    if (p === 'travertine' || p === 'terracotta' || p === 'slate') {
      const tiles = 4;
      const tw = s / tiles;
      for (let r = 0; r < tiles; r++) {
        for (let c = 0; c < tiles; c++) {
          const jitter = seededHash(c, r, 23);
          ctx.fillStyle = jitter > 0.5 ? def.baseColor : def.secondaryColor;
          ctx.fillRect(c * tw + 2, r * tw + 2, tw - 4, tw - 4);
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(c * tw + 3, r * tw + 3, tw - 6, 4);
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.fillRect(c * tw, r * tw, tw, 2);
          ctx.fillRect(c * tw, r * tw, 2, tw);
          if (p === 'travertine') {
            ctx.strokeStyle = 'rgba(120,104,84,0.18)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(c * tw + 6, r * tw + tw * 0.35 + jitter * 12);
            ctx.bezierCurveTo(
              c * tw + tw * 0.35,
              r * tw + tw * 0.2,
              c * tw + tw * 0.65,
              r * tw + tw * 0.72,
              c * tw + tw - 6,
              r * tw + tw * 0.45,
            );
            ctx.stroke();
          }
        }
      }
      return;
    }

    if (p === 'epoxy') {
      // Glossy epoxy concrete with subtle micro-flakes and expansion joints
      for (let i = 0; i < 600; i++) {
        const x = seededHash(i, 1, 91) * s;
        const y = seededHash(i, 2, 91) * s;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(210,220,225,0.12)' : 'rgba(15,20,20,0.16)';
        ctx.fillRect(x, y, 2.5, 2.5);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, s - 2, s - 2);
      return;
    }

    if (p === 'herringbone') {
      // Diagonal chevron/herringbone oak parquet
      const step = 32;
      for (let row = -2; row < s / step + 3; row++) {
        for (let col = -2; col < s / step + 3; col++) {
          const cx = col * step;
          const cy = row * step;
          const dir = (col + row) % 2 === 0 ? 1 : -1;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(dir * (Math.PI / 4));
          ctx.fillStyle = seededHash(col + 5, row + 5, 67) > 0.46 ? def.baseColor : def.secondaryColor;
          ctx.fillRect(0, 0, step * 1.4, step * 0.68);
          ctx.strokeStyle = 'rgba(20,12,6,0.34)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(0, 0, step * 1.4, step * 0.68);
          ctx.fillStyle = 'rgba(255,235,205,0.08)';
          ctx.fillRect(2, 2, step * 1.35, 3);
          ctx.restore();
        }
      }
      return;
    }

    if (p === 'wainscot') {
      // Classic molded walnut wainscoting panels
      ctx.fillStyle = def.baseColor;
      ctx.fillRect(0, 0, s, s);
      const pw = s / 2;
      const ph = s / 2;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const x = c * pw;
          const y = r * ph;
          ctx.strokeStyle = def.secondaryColor;
          ctx.lineWidth = 8;
          ctx.strokeRect(x + 14, y + 14, pw - 28, ph - 28);
          ctx.strokeStyle = 'rgba(255,220,180,0.16)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 22, y + 22, pw - 44, ph - 44);
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(x, y, pw, 4);
        }
      }
      return;
    }

    if (p === 'wood_slats') {
      const slats = 16;
      const sw = s / slats;
      for (let i = 0; i < slats; i++) {
        ctx.fillStyle = def.secondaryColor;
        ctx.fillRect(i * sw, 0, sw * 0.32, s);
        const shade = seededHash(i, 3, 55);
        ctx.fillStyle = shade > 0.4 ? def.baseColor : '#795435';
        ctx.fillRect(i * sw + sw * 0.32, 0, sw * 0.68, s);
        ctx.fillStyle = 'rgba(255,220,180,0.09)';
        ctx.fillRect(i * sw + sw * 0.36, 0, 2, s);
      }
      return;
    }

    if (p === 'brick') {
      ctx.fillStyle = '#B8AD9E';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const j = seededHash(c + 2, r, 41);
          ctx.fillStyle = j > 0.45 ? def.baseColor : def.secondaryColor;
          ctx.fillRect(c * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
          ctx.fillStyle = 'rgba(255,235,215,0.12)';
          ctx.fillRect(c * cw + off + 3, r * rh + 3, cw - 6, 3);
        }
      }
      return;
    }

    if (p === 'mylar') {
      const cell = 16;
      for (let y = 0; y < s; y += cell) {
        for (let x = 0; x < s; x += cell) {
          const bright = ((x + y) / cell) % 2 === 0;
          ctx.fillStyle = bright ? '#DCE2E6' : '#A9B2B8';
          ctx.beginPath();
          ctx.moveTo(x + cell / 2, y);
          ctx.lineTo(x + cell, y + cell / 2);
          ctx.lineTo(x + cell / 2, y + cell);
          ctx.lineTo(x, y + cell / 2);
          ctx.closePath();
          ctx.fill();
        }
      }
      return;
    }

    if (p === 'marble') {
      for (let v = 0; v < 7; v++) {
        ctx.strokeStyle = v % 2 === 0 ? 'rgba(226,232,240,0.28)' : 'rgba(212,175,55,0.18)';
        ctx.lineWidth = v % 2 === 0 ? 2 : 1;
        ctx.beginPath();
        let px = seededHash(v, 1, 77) * s;
        let py = 0;
        ctx.moveTo(px, py);
        for (let step = 1; step <= 6; step++) {
          px += (seededHash(v, step, 13) - 0.5) * 62;
          py = (step * s) / 6;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      return;
    }

    // Plaster / painted / concrete mottled finish
    const count = p === 'concrete' ? 950 : 620;
    for (let i = 0; i < count; i++) {
      const x = seededHash(i, 1, 31) * s;
      const y = seededHash(i, 2, 31) * s;
      const r = p === 'concrete' ? 4 + (i % 7) : 6 + (i % 10);
      ctx.fillStyle = i % 2 === 0 ? def.secondaryColor : 'rgba(255,255,255,0.08)';
      ctx.globalAlpha = p === 'painted' ? 0.06 : 0.12;
      ctx.fillRect(x, y, r, r);
    }
    ctx.globalAlpha = 1;
    if (p === 'concrete') {
      // Architectural formwork grid lines & tie holes
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      for (const [hx, hy] of [
        [24, 24],
        [s - 24, 24],
        [24, s - 24],
        [s - 24, s - 24],
      ]) {
        ctx.beginPath();
        ctx.arc(hx, hy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawPatternBump(
    ctx: CanvasRenderingContext2D,
    s: number,
    pattern: WallPatternKind | FloorPatternKind,
  ): void {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    if (pattern === 'wainscot') {
      const pw = s / 2;
      const ph = s / 2;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          ctx.strokeStyle = '#EFEFEF';
          ctx.lineWidth = 8;
          ctx.strokeRect(c * pw + 14, r * ph + 14, pw - 28, ph - 28);
        }
      }
      return;
    }
    if (pattern === 'herringbone') {
      const step = 32;
      for (let row = -2; row < s / step + 3; row++) {
        for (let col = -2; col < s / step + 3; col++) {
          const dir = (col + row) % 2 === 0 ? 1 : -1;
          ctx.save();
          ctx.translate(col * step, row * step);
          ctx.rotate(dir * (Math.PI / 4));
          ctx.strokeStyle = '#202020';
          ctx.lineWidth = 2;
          ctx.strokeRect(0, 0, step * 1.4, step * 0.68);
          ctx.restore();
        }
      }
      return;
    }
    if (pattern === 'wood_slats') {
      const slats = 16;
      const sw = s / slats;
      for (let i = 0; i < slats; i++) {
        ctx.fillStyle = '#181818';
        ctx.fillRect(i * sw, 0, sw * 0.32, s);
        ctx.fillStyle = '#EAEAEA';
        ctx.fillRect(i * sw + sw * 0.32, 0, sw * 0.68, s);
      }
      return;
    }
    if (pattern === 'brick') {
      ctx.fillStyle = '#202020';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          ctx.fillStyle = '#DCDCDC';
          ctx.fillRect(c * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
        }
      }
      return;
    }
    if (pattern === 'parquet' || pattern === 'walnut') {
      const planks = 6;
      const ph = s / planks;
      for (let r = 0; r < planks; r++) {
        ctx.fillStyle = '#222222';
        ctx.fillRect(0, r * ph, s, 2);
      }
      return;
    }
    if (pattern === 'travertine' || pattern === 'terracotta' || pattern === 'slate') {
      const tiles = 4;
      const tw = s / tiles;
      for (let r = 0; r < tiles; r++) {
        for (let c = 0; c < tiles; c++) {
          ctx.fillStyle = '#DADADA';
          ctx.fillRect(c * tw + 2, r * tw + 2, tw - 4, tw - 4);
        }
      }
      return;
    }
    if (pattern === 'mylar') {
      const cell = 16;
      for (let y = 0; y < s; y += cell) {
        for (let x = 0; x < s; x += cell) {
          ctx.fillStyle = ((x + y) / cell) % 2 === 0 ? '#EAEAEA' : '#585858';
          ctx.fillRect(x, y, cell, cell);
        }
      }
      return;
    }
    for (let i = 0; i < 800; i++) {
      const x = seededHash(i, 1, 89) * s;
      const y = seededHash(i, 2, 89) * s;
      const v = Math.round(90 + seededHash(i, 3, 89) * 90);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 4, 4);
    }
  }

  /** Crisp architectural plaque texture mounted above each doorway. */
  getSignMaterial(title: string, subtitle: string, accentHex: string): THREE.MeshBasicMaterial {
    const key = `${title}|${subtitle}|${accentHex}`;
    const existing = this.roomSignMaterials.get(key);
    if (existing) return existing;

    const tex = this.trackTex(
      makeTexture(
        512,
        128,
        (ctx, w, h) => {
          ctx.fillStyle = '#151916';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = accentHex;
          ctx.lineWidth = 6;
          ctx.strokeRect(6, 6, w - 12, h - 12);
          ctx.fillStyle = '#F8FAFC';
          ctx.font = '700 42px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(title, w / 2, h * 0.42);
          ctx.fillStyle = accentHex;
          ctx.font = '600 22px monospace';
          ctx.fillText(subtitle, w / 2, h * 0.77);
        },
        { clamp: true, anisotropy: this.anisotropy },
      ),
    );
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    this.roomSignMaterials.set(key, mat);
    return mat;
  }

  /** Soft grounding contact decal beneath furniture/props. */
  createContactShadow(width: number, depth: number, opacity = 0.45): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(width * 1.18, depth * 1.18);
    const mat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.012;
    mesh.renderOrder = 1;
    return mesh;
  }

  dispose(): void {
    for (const tex of this.textures) tex.dispose();
    this.textures.length = 0;
    for (const mat of this.materials.values()) mat.dispose();
    this.materials.clear();
    for (const mat of this.finishMaterials.values()) mat.dispose();
    this.finishMaterials.clear();
    for (const mat of this.roomSignMaterials.values()) mat.dispose();
    this.roomSignMaterials.clear();
  }
}
