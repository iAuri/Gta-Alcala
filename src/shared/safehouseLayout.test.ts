import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DECOR_CATALOG,
  EXPANSION_WINGS,
  FLOOR_FINISHES,
  WALL_FINISHES,
  clampInsideSafehouse,
  createDefaultSafehouseLayout,
  getRoomAtPoint,
  getRotatedFootprint,
  getVisibleRoomsFrom,
  isFacingTarget,
  normalizeSafehouseLayout,
  snapToGrid,
  validateDecorPlacement,
} from './safehouseLayout';

test('snapToGrid rounds to 0.5m increments', () => {
  assert.equal(snapToGrid(1.24), 1.0);
  assert.equal(snapToGrid(1.26), 1.5);
  assert.equal(snapToGrid(-2.74), -2.5);
});

test('getRotatedFootprint swaps width and depth on quarter turns', () => {
  assert.deepEqual(getRotatedFootprint({ width: 2.6, depth: 1.5 }, 0), { width: 2.6, depth: 1.5 });
  assert.deepEqual(getRotatedFootprint({ width: 2.6, depth: 1.5 }, 1), { width: 1.5, depth: 2.6 });
  assert.deepEqual(getRotatedFootprint({ width: 2.6, depth: 1.5 }, 2), { width: 2.6, depth: 1.5 });
  assert.deepEqual(getRotatedFootprint({ width: 2.6, depth: 1.5 }, 3), { width: 1.5, depth: 2.6 });
});

test('room lookup respects locked vs unlocked expansion wings', () => {
  assert.equal(getRoomAtPoint(0, 0, []), 'living');
  assert.equal(getRoomAtPoint(0, -7, []), 'grow');
  assert.equal(getRoomAtPoint(-8, 0, []), 'vault');
  assert.equal(getRoomAtPoint(9, 0, []), 'garage');
  assert.equal(getRoomAtPoint(-3, 7, []), null);
  assert.equal(getRoomAtPoint(-3, 7, ['lounge']), 'lounge');
  assert.equal(getRoomAtPoint(3, 7, ['studio']), 'studio');
});

test('portal visibility culls non-adjacent rooms unless overview mode is active', () => {
  const fromVault = getVisibleRoomsFrom('vault', []);
  assert.equal(fromVault.has('vault'), true);
  assert.equal(fromVault.has('living'), true);
  assert.equal(fromVault.has('garage'), false);
  assert.equal(fromVault.has('grow'), false);

  const fromLiving = getVisibleRoomsFrom('living', ['lounge']);
  assert.equal(fromLiving.has('living'), true);
  assert.equal(fromLiving.has('grow'), true);
  assert.equal(fromLiving.has('vault'), true);
  assert.equal(fromLiving.has('garage'), true);
  assert.equal(fromLiving.has('lounge'), true);
  assert.equal(fromLiving.has('studio'), false);

  const overview = getVisibleRoomsFrom('vault', ['lounge', 'studio'], true);
  assert.equal(overview.size, 6);
});

test('validateDecorPlacement enforces walls, reserved grow/vault/garage sockets, and rug stacking', () => {
  const base = createDefaultSafehouseLayout();

  // Starter items should all pass validation
  for (let i = 0; i < base.placedItems.length; i++) {
    const it = base.placedItems[i];
    const check = validateDecorPlacement(it, base.placedItems, base.unlockedExpansions, it.instanceId);
    assert.equal(check.valid, true, `Starter item ${it.instanceId} should be valid: ${check.reason}`);
  }

  // Blocking grow bay is rejected
  const inGrow = validateDecorPlacement(
    { catalogId: 'armchair_leather', x: 0, z: -8.5, rotSteps: 0 },
    [],
    [],
  );
  assert.equal(inGrow.valid, false);

  // Blocking vault door is rejected
  const inVault = validateDecorPlacement(
    { catalogId: 'bookshelf', x: -10, z: 0, rotSteps: 0 },
    [],
    [],
  );
  assert.equal(inVault.valid, false);

  // Blocking garage lift is rejected
  const inGarage = validateDecorPlacement(
    { catalogId: 'tool_cabinet', x: 10.5, z: 0, rotSteps: 0 },
    [],
    [],
  );
  assert.equal(inGarage.valid, false);

  // Locked lounge is rejected, unlocked lounge succeeds
  const lockedLounge = validateDecorPlacement(
    { catalogId: 'bar_table', x: -3.2, z: 8.2, rotSteps: 0 },
    [],
    [],
  );
  assert.equal(lockedLounge.valid, false);
  const unlockedLounge = validateDecorPlacement(
    { catalogId: 'bar_table', x: -3.2, z: 8.2, rotSteps: 0 },
    [],
    ['lounge'],
  );
  assert.equal(unlockedLounge.valid, true);
  assert.equal(unlockedLounge.roomId, 'lounge');

  // Overlapping solid item fails, rug underneath succeeds
  const overlap = validateDecorPlacement(
    { catalogId: 'coffee_table', x: -2.6, z: -0.3, rotSteps: 0 },
    base.placedItems,
    [],
  );
  assert.equal(overlap.valid, false);
  const rugStack = validateDecorPlacement(
    { catalogId: 'persian_rug', x: -2.6, z: -0.3, rotSteps: 0 },
    base.placedItems,
    [],
  );
  assert.equal(rugStack.valid, true);

  // New entertainment & decor items validate inside living room
  for (const id of ['smart_tv_stand', 'tv_credenza', 'fireplace_modern', 'arcade_cabinet', 'pool_table', 'round_jute_rug']) {
    const res = validateDecorPlacement(
      { catalogId: id, x: 2.2, z: -0.2, rotSteps: 0 },
      [],
      [],
    );
    assert.equal(res.valid, true, `Catalog item ${id} should fit cleanly in living room: ${res.reason}`);
  }
});

test('clampInsideSafehouse allows open doorways and blocks locked wings', () => {
  // Walk north from living into grow through open doorway
  const intoGrow = clampInsideSafehouse(0, -3.5, 0, -4.6, []);
  assert.equal(intoGrow.z, -4.6);

  // Try walking south into locked lounge -> blocked at wall
  const blockedLounge = clampInsideSafehouse(-3.25, 4.0, -3.25, 5.2, []);
  assert.ok(blockedLounge.z <= 4.16);

  // Once unlocked, walking straight into lounge works
  const openLounge = clampInsideSafehouse(-3.25, 4.0, -3.25, 5.2, ['lounge']);
  assert.equal(openLounge.roomId, 'lounge');
});

test('isFacingTarget gates exit door prompt by camera direction', () => {
  // Standing near front exit door (0, 3.2), door is at (0, 4.2) (south, +Z).
  // yaw = 0 looks toward -Z (north, into living room) -> must NOT match
  assert.equal(isFacingTarget(0, 3.2, 0, 0, 4.2, 0.58), false);
  // yaw = Math.PI looks toward +Z (south, straight at the door) -> MUST match
  assert.equal(isFacingTarget(0, 3.2, Math.PI, 0, 4.2, 0.58), true);
  // yaw = Math.PI / 2 looks sideways (-X, west) -> must NOT match
  assert.equal(isFacingTarget(0, 3.2, Math.PI / 2, 0, 4.2, 0.58), false);
  // Slightly angled toward door (~30 deg off center) -> MUST match
  assert.equal(isFacingTarget(0, 3.2, Math.PI - 0.5, 0, 4.2, 0.58), true);
  // Slightly over threshold (~60 deg off center) -> must NOT match
  assert.equal(isFacingTarget(0, 3.2, Math.PI - 1.1, 0, 4.2, 0.58), false);
});

test('every decor item, wall finish, floor finish, and expansion carries a positive GZC price', () => {
  assert.ok(DECOR_CATALOG.length >= 25);
  for (const item of DECOR_CATALOG) {
    assert.ok(item.price > 0, `Decor item ${item.id} must have price > 0`);
  }
  for (const wf of WALL_FINISHES) {
    assert.ok(wf.price > 0, `Wall finish ${wf.id} must have price > 0`);
  }
  for (const ff of FLOOR_FINISHES) {
    assert.ok(ff.price > 0, `Floor finish ${ff.id} must have price > 0`);
  }
  for (const wing of EXPANSION_WINGS) {
    assert.ok(wing.price > 0, `Expansion wing ${wing.id} must have price > 0`);
  }
});

test('normalizeSafehouseLayout safely recovers from malformed input', () => {
  const recovered = normalizeSafehouseLayout({
    lightingMood: 'invalid',
    unlockedExpansions: ['lounge', 'nope'],
    placedItems: [
      { instanceId: 'ok', catalogId: 'floor_lamp', x: -4.2, z: 1.5, rotSteps: 1 },
      { instanceId: 'bad', catalogId: 'missing_item', x: 0, z: 0, rotSteps: 0 },
      { instanceId: 'blocked', catalogId: 'sofa_l', x: 0, z: -8.5, rotSteps: 0 },
    ],
  });
  assert.equal(recovered.lightingMood, 'warm');
  assert.deepEqual(recovered.unlockedExpansions, ['lounge']);
  assert.equal(recovered.placedItems.length, 1);
  assert.equal(recovered.placedItems[0].instanceId, 'ok');
});
