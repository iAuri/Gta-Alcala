export interface WorldSectorCullSpec {
  id: string;
  wx: number;
  wz: number;
  radius: number;
}

/**
 * Bounding cull sphere (2D map coords x/y, 3D world-unit radius) centered across
 * both El Bosque Perdido's portal (-2240, -415) and its East Direct Route apron
 * leaving the tunnel exit roundabout (-1215, 970). Prevents the route from popping
 * out when moving south of the roundabout while staying culled in Alcalá.
 */
export const LOST_FOREST_CULL_BOUNDS = {
  x: -1750,
  y: 220,
  radius: 215,
} as const;

export function isWithinCullRadiusSq(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  radius: number,
): boolean {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz <= radius * radius;
}

/**
 * Pure helper evaluating which major world biome/district sectors sit within
 * render distance of the camera target (with generous margins so nothing pops).
 */
export function evaluateVisibleSectors(
  camX3d: number,
  camZ3d: number,
  sectors: readonly WorldSectorCullSpec[],
  hysteresisPad = 0,
): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  for (let i = 0; i < sectors.length; i++) {
    const s = sectors[i];
    result[s.id] = isWithinCullRadiusSq(camX3d, camZ3d, s.wx, s.wz, s.radius + hysteresisPad);
  }
  return result;
}

const TEXTURE_MATERIAL_KEYS = [
  'map',
  'bumpMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'alphaMap',
  'aoMap',
  'lightMap',
] as const;

export interface TextureLikeObject3D {
  material?: unknown;
  children?: readonly TextureLikeObject3D[];
}

function collectFromMaterial<T extends object>(
  mat: unknown,
  seen: Set<T>,
  out: T[],
): void {
  if (!mat || typeof mat !== 'object') return;
  const record = mat as Record<string, unknown>;
  for (let i = 0; i < TEXTURE_MATERIAL_KEYS.length; i++) {
    const tex = record[TEXTURE_MATERIAL_KEYS[i]];
    if (tex && typeof tex === 'object' && 'isTexture' in tex && (tex as { isTexture?: boolean }).isTexture) {
      const typed = tex as T;
      if (!seen.has(typed)) {
        seen.add(typed);
        out.push(typed);
      }
    }
  }
}

/**
 * Walks an Object3D-like subtree and extracts all unique texture objects
 * attached to standard/physical/basic/sprite materials without importing Three.js.
 */
export function extractUniqueTexturesFromTree<T extends object>(
  roots: readonly TextureLikeObject3D[],
  alreadySeen?: Set<T>,
): T[] {
  const seen = alreadySeen ?? new Set<T>();
  const out: T[] = [];
  const stack: TextureLikeObject3D[] = [];
  for (let i = roots.length - 1; i >= 0; i--) {
    if (roots[i]) stack.push(roots[i]);
  }
  while (stack.length > 0) {
    const node = stack.pop()!;
    const mat = node.material;
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i++) {
        collectFromMaterial(mat[i], seen, out);
      }
    } else if (mat) {
      collectFromMaterial(mat, seen, out);
    }
    const children = node.children;
    if (children && children.length > 0) {
      for (let i = children.length - 1; i >= 0; i--) {
        stack.push(children[i]);
      }
    }
  }
  return out;
}

/**
 * Progressively uploads GPU textures from a FIFO queue within strict per-frame
 * count and millisecond budgets so entering heavy districts never freezes to 0 FPS.
 */
export function drainWarmupQueueBatch<T extends object>(
  queue: T[],
  warmed: Set<T>,
  uploadFn: (item: T) => void,
  maxCount: number,
  maxMs: number,
  nowFn: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
): number {
  if (queue.length === 0 || maxCount <= 0) return 0;
  const startMs = nowFn();
  let uploaded = 0;
  while (queue.length > 0 && uploaded < maxCount) {
    const tex = queue.shift()!;
    if (warmed.has(tex)) continue;
    warmed.add(tex);
    uploadFn(tex);
    uploaded++;
    if (maxMs > 0 && uploaded < maxCount && nowFn() - startMs >= maxMs) {
      break;
    }
  }
  return uploaded;
}
