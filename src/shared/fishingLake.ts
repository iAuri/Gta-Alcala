export interface LakeBoatSlot {
  slotIndex: number;
  x: number;
  z: number;
  yaw: number;
}

/** Maximum number of active boats carved out of the water surface shader at once. */
export const MAX_LAKE_SHADER_BOATS = 12;

/**
 * Deterministic, well-spaced non-overlapping boat anchor slots across the central basin
 * of Lago del Pinar (LAKE_RADIUS = 56). Adjacent boats stay >= 9.5m apart so hulls never
 * clip or overlap, while staying comfortably visible to one another across the water.
 */
const PRESET_LAKE_BOAT_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0], // Slot 0: classic solo center view facing north (-Z)
  [10.8, -2.4, 0.22], // Slot 1: right-front companion boat
  [-10.8, -2.4, -0.22], // Slot 2: left-front companion boat
  [18.8, 6.4, 0.52], // Slot 3: outer right
  [-18.8, 6.4, -0.52], // Slot 4: outer left
  [7.8, 11.4, 0.16], // Slot 5: behind-right
  [-7.8, 11.4, -0.16], // Slot 6: behind-left
  [16.8, -12.6, 0.44], // Slot 7: far front-right
  [-16.8, -12.6, -0.44], // Slot 8: far front-left
  [0, -16.8, 0], // Slot 9: front center
  [26.8, -3.6, 0.72], // Slot 10: east wing
  [-26.8, -3.6, -0.72], // Slot 11: west wing
  [23.8, 16.6, 0.85], // Slot 12: southeast wing
  [-23.8, 16.6, -0.85], // Slot 13: southwest wing
  [12.8, 22.2, 0.35], // Slot 14: south-right
  [-12.8, 22.2, -0.35], // Slot 15: south-left
];

export function getLakeBoatSlotTransform(slotIndex: number): LakeBoatSlot {
  const safeIdx = Math.max(0, Math.floor(slotIndex));
  if (safeIdx < PRESET_LAKE_BOAT_SLOTS.length) {
    const [x, z, yaw] = PRESET_LAKE_BOAT_SLOTS[safeIdx];
    return { slotIndex: safeIdx, x, z, yaw };
  }
  const extra = safeIdx - PRESET_LAKE_BOAT_SLOTS.length;
  const ring = Math.floor(extra / 12);
  const angleIdx = extra % 12;
  const radius = Math.min(40, 32 + ring * 6);
  const angle = (angleIdx / 12) * Math.PI * 2 + ring * 0.26;
  const x = Math.round(Math.cos(angle) * radius * 100) / 100;
  const z = Math.round(Math.sin(angle) * radius * 100) / 100;
  // Face toward lake center (0, 0) where -Z is local forward
  const yaw = Math.round(Math.atan2(x, z) * 1000) / 1000;
  return { slotIndex: safeIdx, x, z, yaw };
}
