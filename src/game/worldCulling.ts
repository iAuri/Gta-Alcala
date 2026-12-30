export interface WorldSectorCullSpec {
  id: string;
  wx: number;
  wz: number;
  radius: number;
}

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
