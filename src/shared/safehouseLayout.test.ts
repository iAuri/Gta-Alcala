import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DECOR_CATALOG,
  DOORWAY_DEFS,
  EXPANSION_WINGS,
  FLOOR_FINISHES,
  ROOM_DEFS,
  ROOM_ORDER,
  WALL_FINISHES,
  clampInsideSafehouse,
  createDefaultSafehouseLayout,
  getRoomAtPoint,
  getRotatedFootprint,
  getVisibleRoomsFrom,
  isFacingTarget,
  isRoomAbandoned,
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

test('all 10 rooms have zero pairwise interior overlaps', () => {
  assert.equal(ROOM_ORDER.length, 10);
  const eps = 1e-6;
  for (let i = 0; i < ROOM_ORDER.length; i++) {
    const a = ROOM_DEFS[ROOM_ORDER[i]];
    for (let j = i + 1; j < ROOM_ORDER.length; j++) {
      const b = ROOM_DEFS[ROOM_ORDER[j]];
      const overlapX = Math.min(a.bounds.maxX, b.bounds.maxX) - Math.max(a.bounds.minX, b.bounds.minX);
      const overlapZ = Math.min(a.bounds.maxZ, b.bounds.maxZ) - Math.max(a.bounds.minZ, b.bounds.minZ);
      assert.ok(
        overlapX <= eps || overlapZ <= eps,
        `Rooms ${a.id} and ${b.id} overlap (${overlapX.toFixed(2)}m x ${overlapZ.toFixed(2)}m)`,
      );
    }
  }
});

test('every doorway connects two rooms on a shared wall segment', () => {
  const eps = 0.05;
  for (const d of DOORWAY_DEFS) {
    const a = ROOM_DEFS[d.from].bounds;
    const b = ROOM_DEFS[d.to].bounds;
    assert.ok(a && b, `Doorway ${d.id} references unknown room`);
    if (d.orientation === 'ns') {
      const sharesHorizontal =
        Math.abs(a.minZ - b.maxZ) < eps || Math.abs(a.maxZ - b.minZ) < eps;
      assert.ok(sharesHorizontal, `Doorway ${d.id} ns rooms do not share a Z wall`);
    } else {
      const sharesVertical =
        Math.abs(a.minX - b.maxX) < eps || Math.abs(a.maxX - b.minX) < eps;
      assert.ok(sharesVertical, `Doorway ${d.id} ew rooms do not share an X wall`);
    }
  }
});

test('starter safehouse is completely empty, abandoned, and all 6 expansions start raw', () => {
  const base = createDefaultSafehouseLayout();
  assert.equal(base.version, 2);
  assert.equal(base.placedItems.length, 0);
  assert.equal(base.ownedCatalogIds.length, 0);
  assert.deepEqual(base.unlockedExpansions, []);

  assert.equal(base.roomFinishes.living.wall, 'abandoned_plaster');
  assert.equal(base.roomFinishes.living.floor, 'worn_subfloor');
  assert.equal(isRoomAbandoned(base.roomFinishes.living), true);

  for (const wing of EXPANSION_WINGS) {
    const rf = base.roomFinishes[wing.roomId];
    assert.equal(rf.wall, 'abandoned_plaster', `Expansion ${wing.roomId} must start with abandoned plaster`);
    assert.equal(rf.floor, 'worn_subfloor', `Expansion ${wing.roomId} must start with worn subfloor`);
    assert.equal(isRoomAbandoned(rf), true);
  }

  assert.equal(isRoomAbandoned({ wall: 'warm_plaster', floor: 'oak_parquet' }), false);
});

test('room lookup respects locked vs unlocked expansion wings', () => {
  assert.equal(getRoomAtPoint(0, 0, []), 'living');
  assert.equal(getRoomAtPoint(0, -7, []), 'grow');
  assert.equal(getRoomAtPoint(-8, 0, []), 'vault');
  assert.equal(getRoomAtPoint(9, 0, []), 'garage');
  assert.equal(getRoomAtPoint(-3, 7, []), null);
  assert.equal(getRoomAtPoint(-3, 7, ['lounge']), 'lounge');
  assert.equal(getRoomAtPoint(3, 7, ['studio']), 'studio');
  assert.equal(getRoomAtPoint(-7.8, -7.5, []), null);
  assert.equal(getRoomAtPoint(-7.8, -7.5, ['kitchen']), 'kitchen');
  assert.equal(getRoomAtPoint(7.8, -7.5, ['bathroom']), 'bathroom');
  assert.equal(getRoomAtPoint(10.0, 7.5, ['gym']), 'gym');
  assert.equal(getRoomAtPoint(18.0, 0, ['cinema']), 'cinema');
});

test('visibility always returns all unlocked rooms to prevent black doorway walls', () => {
  const fromVault = getVisibleRoomsFrom('vault', []);
  assert.equal(fromVault.has('vault'), true);
  assert.equal(fromVault.has('living'), true);
  assert.equal(fromVault.has('garage'), true);
  assert.equal(fromVault.has('grow'), true);
  assert.equal(fromVault.has('kitchen'), false);

  const withKitchen = getVisibleRoomsFrom('vault', ['kitchen', 'gym']);
  assert.equal(withKitchen.has('kitchen'), true);
  assert.equal(withKitchen.has('gym'), true);
  assert.equal(withKitchen.has('cinema'), false);

  const overview = getVisibleRoomsFrom('living', EXPANSION_WINGS.map((w) => w.id), true);
  assert.equal(overview.size, 10);
});

test('validateDecorPlacement enforces walls, reserved bays, expansion locks, and rug stacking', () => {
  // Blocking grow bay is rejected
  assert.equal(
    validateDecorPlacement({ catalogId: 'armchair_leather', x: 0, z: -8.5, rotSteps: 0 }, [], []).valid,
    false,
  );
  // Blocking vault door is rejected
  assert.equal(
    validateDecorPlacement({ catalogId: 'bookshelf', x: -10, z: 0, rotSteps: 0 }, [], []).valid,
    false,
  );
  // Blocking garage lift is rejected
  assert.equal(
    validateDecorPlacement({ catalogId: 'tool_cabinet', x: 10.5, z: 0, rotSteps: 0 }, [], []).valid,
    false,
  );

  // Locked expansion rejected, unlocked succeeds
  assert.equal(
    validateDecorPlacement({ catalogId: 'kitchen_island', x: -7.8, z: -7.2, rotSteps: 0 }, [], []).valid,
    false,
  );
  const kitchenOk = validateDecorPlacement(
    { catalogId: 'kitchen_island', x: -7.8, z: -7.2, rotSteps: 0 },
    [],
    ['kitchen'],
  );
  assert.equal(kitchenOk.valid, true);
  assert.equal(kitchenOk.roomId, 'kitchen');

  const bathOk = validateDecorPlacement(
    { catalogId: 'freestanding_tub', x: 8.6, z: -8.5, rotSteps: 0 },
    [],
    ['bathroom'],
  );
  assert.equal(bathOk.valid, true);
  assert.equal(bathOk.roomId, 'bathroom');

  const gymOk = validateDecorPlacement(
    { catalogId: 'treadmill_pro', x: 8.2, z: 8.8, rotSteps: 0 },
    [],
    ['gym'],
  );
  assert.equal(gymOk.valid, true);
  assert.equal(gymOk.roomId, 'gym');

  const cinemaOk = validateDecorPlacement(
    { catalogId: 'cinema_screen', x: 20.9, z: 0, rotSteps: 3 },
    [],
    ['cinema'],
  );
  assert.equal(cinemaOk.valid, true);
  assert.equal(cinemaOk.roomId, 'cinema');

  // Overlapping solid item fails, rug underneath succeeds
  const existing = [
    { instanceId: 'c1', catalogId: 'coffee_table', x: -2.6, z: -0.3, rotSteps: 0 as const, roomId: 'living' as const },
  ];
  assert.equal(
    validateDecorPlacement({ catalogId: 'armchair_leather', x: -2.6, z: -0.3, rotSteps: 0 }, existing, []).valid,
    false,
  );
  assert.equal(
    validateDecorPlacement({ catalogId: 'persian_rug', x: -2.6, z: -0.3, rotSteps: 0 }, existing, []).valid,
    true,
  );
});

test('clampInsideSafehouse allows open doorways and blocks locked expansion wings', () => {
  const intoGrow = clampInsideSafehouse(0, -3.5, 0, -4.6, []);
  assert.equal(intoGrow.z, -4.6);

  const blockedLounge = clampInsideSafehouse(-3.25, 4.0, -3.25, 5.2, []);
  assert.ok(blockedLounge.z <= 4.16);

  const openLounge = clampInsideSafehouse(-3.25, 4.0, -3.25, 5.2, ['lounge']);
  assert.equal(openLounge.roomId, 'lounge');

  const blockedKitchen = clampInsideSafehouse(-3.6, -5.45, -5.2, -5.45, []);
  assert.ok(blockedKitchen.x >= -4.2);

  const openKitchen = clampInsideSafehouse(-3.6, -5.45, -5.2, -5.45, ['kitchen']);
  assert.equal(openKitchen.roomId, 'kitchen');

  const openBathroom = clampInsideSafehouse(3.6, -5.45, 5.2, -5.45, ['bathroom']);
  assert.equal(openBathroom.roomId, 'bathroom');

  const openGym = clampInsideSafehouse(10.0, 3.6, 10.0, 5.2, ['gym']);
  assert.equal(openGym.roomId, 'gym');

  const openCinema = clampInsideSafehouse(13.8, 0, 15.6, 0, ['cinema']);
  assert.equal(openCinema.roomId, 'cinema');
});

test('isFacingTarget gates exit door prompt by camera direction', () => {
  assert.equal(isFacingTarget(0, 3.2, 0, 0, 4.2, 0.58), false);
  assert.equal(isFacingTarget(0, 3.2, Math.PI, 0, 4.2, 0.58), true);
  assert.equal(isFacingTarget(0, 3.2, Math.PI / 2, 0, 4.2, 0.58), false);
  assert.equal(isFacingTarget(0, 3.2, Math.PI - 0.5, 0, 4.2, 0.58), true);
  assert.equal(isFacingTarget(0, 3.2, Math.PI - 1.1, 0, 4.2, 0.58), false);
});

test('all decor items, expansions, and non-starter finishes carry positive GZC prices', () => {
  assert.ok(DECOR_CATALOG.length >= 45, `Expected >=45 catalog items, got ${DECOR_CATALOG.length}`);
  assert.equal(EXPANSION_WINGS.length, 6);
  for (const item of DECOR_CATALOG) {
    assert.ok(item.price > 0, `Decor item ${item.id} must have price > 0`);
  }
  for (const wf of WALL_FINISHES) {
    if (wf.isStarterAbandoned) {
      assert.equal(wf.price, 0, `Starter wall ${wf.id} must cost 0`);
    } else {
      assert.ok(wf.price > 0, `Wall finish ${wf.id} must have price > 0`);
    }
  }
  for (const ff of FLOOR_FINISHES) {
    if (ff.isStarterAbandoned) {
      assert.equal(ff.price, 0, `Starter floor ${ff.id} must cost 0`);
    } else {
      assert.ok(ff.price > 0, `Floor finish ${ff.id} must have price > 0`);
    }
  }
  for (const wing of EXPANSION_WINGS) {
    assert.ok(wing.price > 0, `Expansion wing ${wing.id} must have price > 0`);
  }
});

test('normalizeSafehouseLayout handles empty arrays, invalid IDs, and all 6 expansions', () => {
  const empty = normalizeSafehouseLayout({ placedItems: [], unlockedExpansions: [] });
  assert.equal(empty.placedItems.length, 0);
  assert.equal(empty.unlockedExpansions.length, 0);

  const recovered = normalizeSafehouseLayout({
    lightingMood: 'invalid',
    unlockedExpansions: ['lounge', 'kitchen', 'bathroom', 'gym', 'cinema', 'studio', 'nope'],
    placedItems: [
      { instanceId: 'ok', catalogId: 'floor_lamp', x: -4.2, z: 1.5, rotSteps: 1 },
      { instanceId: 'bad', catalogId: 'missing_item', x: 0, z: 0, rotSteps: 0 },
      { instanceId: 'blocked', catalogId: 'sofa_l', x: 0, z: -8.5, rotSteps: 0 },
    ],
  });
  assert.equal(recovered.lightingMood, 'warm');
  assert.deepEqual(recovered.unlockedExpansions, ['lounge', 'kitchen', 'bathroom', 'gym', 'cinema', 'studio']);
  assert.equal(recovered.placedItems.length, 1);
  assert.equal(recovered.placedItems[0].instanceId, 'ok');
});
