import * as THREE from 'three';
import {
  MINE_ORES_BY_TYPE,
  MINE_PICKAXES_BY_SLUG,
  type MineBlockType,
  type MineOreType,
  type MinePickaxeSlug,
} from '../shared/mine.ts';
import type { MineWeeklyRankingEntry } from '../shared/types.ts';
import { createLabelSprite } from './threeShared.ts';

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export interface MineMaterialSet {
  materials: Map<Exclude<MineBlockType, 'air'>, THREE.MeshStandardMaterial>;
  crackTextures: THREE.CanvasTexture[];
  ownedTextures: THREE.Texture[];
  dispose: () => void;
}

function makeVoxelTexture(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  maxAnisotropy: number,
  transparent = false,
): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  if (transparent) ctx.clearRect(0, 0, size, size);
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Slight crispness while keeping realistic lighting shading
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function paintStoneBase(
  ctx: CanvasRenderingContext2D,
  size: number,
  baseHex: string,
  seed: number,
  contrast = 20,
) {
  const c = new THREE.Color(baseHex);
  const br = Math.round(c.r * 255);
  const bg = Math.round(c.g * 255);
  const bb = Math.round(c.b * 255);
  const step = 4; // Crisp 16x16 Minecraft-meets-realistic pixel grain

  for (let py = 0; py < size; py += step) {
    for (let px = 0; px < size; px += step) {
      const n = (hash2D(px, py, seed) - 0.5) * 2;
      const strata = Math.sin((py / size) * Math.PI * 3 + seed) * 0.35;
      const delta = Math.round((n + strata * 0.5) * contrast);
      const r = Math.max(0, Math.min(255, br + delta));
      const g = Math.max(0, Math.min(255, bg + delta));
      const b = Math.max(0, Math.min(255, bb + delta));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(px, py, step, step);
    }
  }

  // Subtle carved fracture lines for tactile realism
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let i = 0; i < 6; i++) {
    const sx = Math.floor(hash2D(i, 1, seed + 55) * 14) * step;
    const sy = Math.floor(hash2D(i, 2, seed + 55) * 14) * step;
    ctx.fillRect(sx, sy, step * 2, step * 0.5);
  }
}

function paintOreInclusions(
  ctx: CanvasRenderingContext2D,
  size: number,
  veinHex: string,
  seed: number,
  crystalline: boolean,
) {
  const base = new THREE.Color(veinHex);
  const dark = base.clone().multiplyScalar(0.55);
  const bright = base.clone().lerp(new THREE.Color('#ffffff'), 0.58);
  const step = 4;

  const clusterCount = crystalline ? 7 : 9;
  for (let i = 0; i < clusterCount; i++) {
    const cx = Math.floor(2 + hash2D(i, 3, seed + 91) * 12) * step;
    const cy = Math.floor(2 + hash2D(i, 7, seed + 91) * 12) * step;

    // Dark socket shadow around mineral pocket
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(cx - step * 0.5, cy + step * 0.5, step * 2, step * 1.5);

    // Core ore body
    ctx.fillStyle = `#${dark.getHexString()}`;
    ctx.fillRect(cx, cy, step * 2, step * 2);

    ctx.fillStyle = `#${base.getHexString()}`;
    if (crystalline) {
      ctx.fillRect(cx, cy, step * 1.5, step * 1.5);
      ctx.fillRect(cx + step, cy - step * 0.5, step, step);
    } else {
      ctx.fillRect(cx - step * 0.25, cy - step * 0.25, step * 2, step * 1.5);
    }

    // Specular highlight pixel
    ctx.fillStyle = `#${bright.getHexString()}`;
    ctx.fillRect(cx, cy, step * 0.75, step * 0.75);
  }
}

export function createMineMaterialSet(maxAnisotropy: number): MineMaterialSet {
  const ownedTextures: THREE.Texture[] = [];
  const materials = new Map<Exclude<MineBlockType, 'air'>, THREE.MeshStandardMaterial>();

  const registerBlock = (
    type: Exclude<MineBlockType, 'air'>,
    draw: (ctx: CanvasRenderingContext2D, size: number) => void,
    opts: { roughness: number; metalness: number; emissive?: string; emissiveIntensity?: number },
  ) => {
    const tex = makeVoxelTexture(draw, maxAnisotropy);
    ownedTextures.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: opts.roughness,
      metalness: opts.metalness,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
      emissiveIntensity: opts.emissiveIntensity ?? 0,
    });
    materials.set(type, mat);
  };

  registerBlock(
    'bedrock',
    (ctx, size) => {
      paintStoneBase(ctx, size, '#1d1f24', 11, 28);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      for (let i = 0; i < 18; i++) {
        const px = Math.floor(hash2D(i, 1, 902) * 16) * 4;
        const py = Math.floor(hash2D(i, 2, 902) * 16) * 4;
        ctx.fillRect(px, py, 8, 8);
      }
      ctx.fillStyle = 'rgba(148,163,184,0.12)';
      for (let i = 0; i < 10; i++) {
        const px = Math.floor(hash2D(i, 5, 909) * 16) * 4;
        const py = Math.floor(hash2D(i, 6, 909) * 16) * 4;
        ctx.fillRect(px, py, 4, 4);
      }
    },
    { roughness: 0.96, metalness: 0.1 },
  );

  registerBlock(
    'safe_stone',
    (ctx, size) => {
      paintStoneBase(ctx, size, '#5c554c', 23, 14);
      // Warm carved ashlar stone bricks + subtle mortar border
      ctx.strokeStyle = 'rgba(30, 24, 18, 0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
      ctx.beginPath();
      ctx.moveTo(0, size * 0.5);
      ctx.lineTo(size, size * 0.5);
      ctx.moveTo(size * 0.5, 0);
      ctx.lineTo(size * 0.5, size * 0.5);
      ctx.moveTo(size * 0.25, size * 0.5);
      ctx.lineTo(size * 0.25, size);
      ctx.stroke();
    },
    { roughness: 0.86, metalness: 0.06 },
  );

  const oreTypes: MineOreType[] = [
    'stone',
    'deepslate',
    'coal',
    'bronze',
    'iron',
    'silver',
    'gold',
    'emerald',
    'ruby',
    'diamond',
    'amethyst',
  ];

  oreTypes.forEach((oreType, idx) => {
    const def = MINE_ORES_BY_TYPE.get(oreType)!;
    const crystalline =
      oreType === 'emerald' ||
      oreType === 'ruby' ||
      oreType === 'diamond' ||
      oreType === 'amethyst';
    const metallic =
      oreType === 'bronze' || oreType === 'iron' || oreType === 'silver' || oreType === 'gold';

    registerBlock(
      oreType,
      (ctx, size) => {
        paintStoneBase(ctx, size, def.color, 40 + idx * 17, oreType === 'deepslate' ? 16 : 22);
        if (oreType !== 'stone' && oreType !== 'deepslate') {
          paintOreInclusions(ctx, size, def.veinColor, 100 + idx * 29, crystalline);
        }
        // Subtle bevel edge for readable Minecraft voxel faces
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, size - 2, size - 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.strokeRect(size - 2, size - 2, 2, 2);
      },
      {
        roughness: crystalline ? 0.34 : metallic ? 0.48 : 0.9,
        metalness: metallic ? 0.55 : crystalline ? 0.22 : 0.04,
        emissive: def.emissiveIntensity > 0 ? def.emissive : undefined,
        emissiveIntensity: def.emissiveIntensity * 0.65,
      },
    );
  });

  // 10-stage fracture crack overlay textures
  const crackTextures: THREE.CanvasTexture[] = [];
  for (let stage = 0; stage < 10; stage++) {
    const tex = makeVoxelTexture(
      (ctx, size) => {
        const rays = 2 + Math.floor((stage / 9) * 10);
        const reach = (0.14 + (stage / 9) * 0.42) * size;
        ctx.strokeStyle = `rgba(10, 10, 12, ${0.48 + stage * 0.045})`;
        ctx.lineWidth = 1.8 + (stage / 9) * 2.2;
        const cx = size * 0.5;
        const cy = size * 0.5;

        for (let r = 0; r < rays; r++) {
          const angle = (r / rays) * Math.PI * 2 + hash2D(r, stage, 303) * 0.5;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          const midX = cx + Math.cos(angle + 0.18) * (reach * 0.52);
          const midY = cy + Math.sin(angle + 0.18) * (reach * 0.52);
          const endX = cx + Math.cos(angle) * reach;
          const endY = cy + Math.sin(angle) * reach;
          ctx.lineTo(midX, midY);
          ctx.lineTo(endX, endY);
          ctx.stroke();
        }
      },
      maxAnisotropy,
      true,
    );
    crackTextures.push(tex);
    ownedTextures.push(tex);
  }

  return {
    materials,
    crackTextures,
    ownedTextures,
    dispose: () => {
      for (const m of materials.values()) m.dispose();
      for (const t of ownedTextures) t.dispose();
    },
  };
}

export function makeMineSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = '#fefce8';
  ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 62);
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, 114);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeMineRankingBoardTexture(
  entries: MineWeeklyRankingEntry[],
  weekLabel?: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 490;
  const ctx = canvas.getContext('2d')!;

  // Background slate with warm mining contrast
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#181410');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Double metallic/gold border
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  // Header band
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.fillRect(24, 24, canvas.width - 48, 88);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 40px system-ui, -apple-system, sans-serif';
  ctx.fillText('RANKING SEMANAL', canvas.width / 2, 56);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    weekLabel ?? 'MINERALES VENDIDOS · REINICIO LUN 10:00',
    canvas.width / 2,
    92,
  );

  // Column labels
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('POS', 44, 134);
  ctx.fillText('MINERO', 112, 134);
  ctx.textAlign = 'right';
  ctx.fillText('VENDIDO (GZC)', canvas.width - 44, 134);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, 150);
  ctx.lineTo(canvas.width - 36, 150);
  ctx.stroke();

  const top = entries.slice(0, 6);
  if (top.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText('Aún sin ventas esta semana', canvas.width / 2, 265);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px system-ui, -apple-system, sans-serif';
    ctx.fillText('¡Sé el primero en aparecer aquí!', canvas.width / 2, 305);
  } else {
    top.forEach((entry, idx) => {
      const y = 178 + idx * 45;
      const isTop3 = idx < 3;
      const badgeColor =
        idx === 0 ? '#facc15' : idx === 1 ? '#e2e8f0' : idx === 2 ? '#fb923c' : '#94a3b8';

      // Row background
      ctx.fillStyle = entry.isCurrentUser
        ? 'rgba(16, 185, 129, 0.22)'
        : idx % 2 === 0
          ? 'rgba(255, 255, 255, 0.06)'
          : 'rgba(255, 255, 255, 0.025)';
      ctx.fillRect(34, y - 19, canvas.width - 68, 38);

      if (entry.isCurrentUser) {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
        ctx.lineWidth = 2;
        ctx.strokeRect(34, y - 19, canvas.width - 68, 38);
      }

      // Rank
      ctx.textAlign = 'left';
      ctx.fillStyle = badgeColor;
      ctx.font = `bold ${isTop3 ? 25 : 22}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(`#${entry.rank}`, 44, y + 1);

      // Player nickname (truncated safely)
      const rawName = entry.nickname || 'Minero';
      const displayName = rawName.length > 16 ? `${rawName.slice(0, 15)}…` : rawName;
      ctx.fillStyle = entry.isCurrentUser ? '#a7f3d0' : '#f8fafc';
      ctx.font = 'bold 23px system-ui, -apple-system, sans-serif';
      ctx.fillText(displayName, 112, y + 1);

      // Total sold GZC
      ctx.textAlign = 'right';
      ctx.fillStyle = idx === 0 ? '#fde047' : '#34d399';
      ctx.font = 'bold 23px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`${entry.totalSoldGzc.toLocaleString('es-ES')} GZC`, canvas.width - 44, y + 1);
    });
  }

  // Footer prompt
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(24, canvas.height - 56, canvas.width - 48, 34);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
  ctx.fillText('[E] o [K] para ver el ranking completo', canvas.width / 2, canvas.height - 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Composite multi-part 3D Pickaxe used for both the first-person viewmodel
 * and remote miners' hands inside the shared cave.
 */
export function createPickaxe3D(slug: string): THREE.Group {
  const def = MINE_PICKAXES_BY_SLUG.get(slug as MinePickaxeSlug) ?? MINE_PICKAXES_BY_SLUG.get('madera')!;
  const group = new THREE.Group();

  const handleMat = new THREE.MeshStandardMaterial({
    color: def.handleColor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: '#292524',
    roughness: 0.88,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: def.headColor,
    roughness: def.slug === 'diamante' ? 0.16 : def.slug === 'oro' ? 0.2 : def.slug === 'madera' ? 0.82 : 0.34,
    metalness: def.slug === 'madera' ? 0.02 : def.slug === 'piedra' ? 0.12 : 0.82,
    emissive: def.emissive ? new THREE.Color(def.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: def.emissive ? 0.45 : 0,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.38,
    metalness: 0.75,
  });

  // Wooden shaft + leather bottom grip wrap
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.055), handleMat);
  shaft.position.y = 0.26;
  group.add(shaft);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.2, 0.068), gripMat);
  grip.position.y = -0.02;
  group.add(grip);

  const ferrule = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.08, 0.095), collarMat);
  ferrule.position.y = 0.56;
  group.add(ferrule);

  // Curved twin-point pickaxe head (built from tapered multi-part blades)
  const centerHead = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.18), headMat);
  centerHead.position.y = 0.58;
  group.add(centerHead);

  for (const dir of [-1, 1]) {
    const midArm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.18), headMat);
    midArm.position.set(0, 0.565, dir * 0.155);
    midArm.rotation.x = dir * 0.2;
    group.add(midArm);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.19, 4), headMat);
    tip.position.set(0, 0.525, dir * 0.305);
    tip.rotation.x = dir > 0 ? Math.PI * 0.62 : -Math.PI * 0.62;
    tip.rotation.y = Math.PI * 0.25;
    group.add(tip);
  }

  return group;
}

export interface RemoteMinerRig {
  group: THREE.Group;
  pickaxePivot: THREE.Group;
  pickaxeSlug: string;
  targetPos: THREE.Vector3;
  targetYaw: number;
  swingTimer: number;
  setPickaxe: (slug: string) => void;
}

export function createRemoteMinerRig(
  nickname: string,
  shirtColor: string,
  pickaxeSlug: string,
  enableDynamicLight = true,
): RemoteMinerRig {
  const group = new THREE.Group();

  const safeShirtColor = shirtColor || '#C2522C';
  const pantsMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.78,
    emissive: new THREE.Color('#1e293b'),
    emissiveIntensity: 0.35,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: safeShirtColor,
    roughness: 0.65,
    emissive: new THREE.Color(safeShirtColor),
    emissiveIntensity: 0.28,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.45,
    emissive: new THREE.Color('#d97706'),
    emissiveIntensity: 0.45,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#eab696',
    roughness: 0.72,
    emissive: new THREE.Color('#7c4a32'),
    emissiveIntensity: 0.24,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    roughness: 0.28,
    metalness: 0.15,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.32,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.22), pantsMat);
  leftLeg.position.set(-0.14, 0.31, 0);
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.14;
  group.add(leftLeg, rightLeg);

  // Torso + reflective safety harness band so miners stay unmistakable from any angle/height
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.28), shirtMat);
  torso.position.y = 0.94;
  group.add(torso);

  const safetyBand = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.31), vestMat);
  safetyBand.position.y = 0.96;
  group.add(safetyBand);

  // Head + Miner Hard-Hat with bright glowing Headlamp
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.position.y = 1.45;
  group.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.44), helmetMat);
  helmet.position.y = 1.66;
  group.add(helmet);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.56), helmetMat);
  brim.position.set(0, 1.59, -0.05);
  group.add(brim);

  const headlamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.08), lampMat);
  headlamp.position.set(0, 1.68, -0.24);
  group.add(headlamp);

  // 360-degree helmet beacon cap so miners are clearly spotted from behind or above/below shafts
  const beaconDot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), lampMat);
  beaconDot.position.set(0, 1.77, 0);
  group.add(beaconDot);

  if (enableDynamicLight) {
    const minerGlow = new THREE.PointLight('#fde68a', 6.5, 11, 1.35);
    minerGlow.position.set(0, 1.68, -0.35);
    group.add(minerGlow);
  }

  // Left arm + Right arm holding pickaxe
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.54, 0.18), shirtMat);
  leftArm.position.set(-0.35, 0.98, 0);
  group.add(leftArm);

  const pickaxePivot = new THREE.Group();
  pickaxePivot.position.set(0.35, 1.15, -0.1);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.18), shirtMat);
  rightArm.position.set(0, -0.18, -0.08);
  rightArm.rotation.x = 0.55;
  pickaxePivot.add(rightArm);

  let currentPick = createPickaxe3D(pickaxeSlug);
  currentPick.scale.setScalar(0.82);
  currentPick.position.set(0.02, -0.15, -0.35);
  currentPick.rotation.x = -0.35;
  pickaxePivot.add(currentPick);
  group.add(pickaxePivot);

  const label = createLabelSprite(nickname || 'Minero', {
    bg: 'rgba(15, 23, 42, 0.92)',
    border: '#f59e0b',
    color: '#fef3c7',
    scale: 0.013,
  });
  label.position.set(0, 2.18, 0);
  label.renderOrder = 30;
  group.add(label);

  // Prevent view-frustum bounding-sphere culling when looking steeply up or down vertical mine shafts
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });

  const rig: RemoteMinerRig = {
    group,
    pickaxePivot,
    pickaxeSlug,
    targetPos: new THREE.Vector3(),
    targetYaw: 0,
    swingTimer: 0,
    setPickaxe: (nextSlug: string) => {
      if (rig.pickaxeSlug === nextSlug) return;
      rig.pickaxeSlug = nextSlug;
      pickaxePivot.remove(currentPick);
      currentPick.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
      currentPick = createPickaxe3D(nextSlug);
      currentPick.scale.setScalar(0.82);
      currentPick.position.set(0.02, -0.15, -0.35);
      currentPick.rotation.x = -0.35;
      currentPick.traverse((obj) => {
        obj.frustumCulled = false;
      });
      pickaxePivot.add(currentPick);
    },
  };

  return rig;
}
