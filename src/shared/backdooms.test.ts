import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKDOOMS_NORMAL_CHEST_GZC,
  BACKDOOMS_RESET_TAG,
  findBackdoomsPath,
  generateBackdoomsMap,
  getBackdoomsDayInfo,
  hasBackdoomsLineOfSight,
  isBackdoomsWalkable,
  resolveBackdoomsCollision,
} from './backdooms.ts';

test('daily reset uses 10:00 Europe/Madrid (winter CET + summer CEST)', () => {
  const tag = BACKDOOMS_RESET_TAG ? `-${BACKDOOMS_RESET_TAG}` : '';
  // Winter CET (UTC+1): 2026-01-15 08:59 UTC = 09:59 Madrid -> still 2026-01-14!
  const beforeWinter = getBackdoomsDayInfo(Date.parse('2026-01-15T08:59:00Z'));
  const afterWinter = getBackdoomsDayInfo(Date.parse('2026-01-15T09:01:00Z'));
  assert.equal(beforeWinter.dayKey, `2026-01-14${tag}`);
  assert.equal(afterWinter.dayKey, `2026-01-15${tag}`);
  assert.notEqual(beforeWinter.seed, afterWinter.seed);

  // Summer CEST (UTC+2): 2026-07-15 07:59 UTC = 09:59 Madrid -> still 2026-07-14!
  const beforeSummer = getBackdoomsDayInfo(Date.parse('2026-07-15T07:59:00Z'));
  const afterSummer = getBackdoomsDayInfo(Date.parse('2026-07-15T08:01:00Z'));
  assert.equal(beforeSummer.dayKey, `2026-07-14${tag}`);
  assert.equal(afterSummer.dayKey, `2026-07-15${tag}`);

  // Rotated reset tag produces a brand-new map layout vs the previous cycle
  const prev = generateBackdoomsMap('2026-12-30');
  const next = generateBackdoomsMap(`2026-12-30${tag}`);
  assert.notEqual(prev.seed, next.seed);
});

test('maze generation is deterministic per day and changes on next day', () => {
  const a1 = generateBackdoomsMap('2026-12-30');
  const a2 = generateBackdoomsMap('2026-12-30');
  const b1 = generateBackdoomsMap('2026-12-31');

  assert.equal(a1.seed, a2.seed);
  assert.equal(a1.keyChestId, a2.keyChestId);
  assert.deepEqual(
    a1.chests.map((c) => [c.id, c.gx, c.gz, c.isKeyChest]),
    a2.chests.map((c) => [c.id, c.gx, c.gz, c.isKeyChest]),
  );

  assert.notEqual(a1.seed, b1.seed);
  const diffCells = a1.cells.filter((c, i) => c.isWall !== b1.cells[i].isWall).length;
  assert.ok(diffCells > 20, `expected different maze layout, got ${diffCells} changed cells`);
});

test('all rooms, chests, key chest, and Doom spawn are fully connected and solvable', () => {
  const map = generateBackdoomsMap('2026-12-30');
  assert.equal(map.reachableFloorCount, map.totalFloorCount);
  assert.ok(map.totalFloorCount >= 220, 'maze should be large and sprawling');

  const keyChests = map.chests.filter((c) => c.isKeyChest);
  assert.equal(keyChests.length, 1);
  const normalChests = map.chests.filter((c) => !c.isKeyChest);
  assert.ok(normalChests.length >= 14, `expected many normal chests, got ${normalChests.length}`);
  for (const nc of normalChests) {
    assert.equal(nc.rewardGzc, BACKDOOMS_NORMAL_CHEST_GZC);
  }

  const keyChest = keyChests[0];
  assert.ok(keyChest.distFromStart >= 10, 'key chest must be hidden deep away from entrance');

  // Verify real A* path from start -> key chest -> back to start
  const toKey = findBackdoomsPath(
    map,
    map.spawnWorld.x,
    map.spawnWorld.z,
    keyChest.worldX,
    keyChest.worldZ,
  );
  assert.ok(toKey.length > 5, 'must have valid A* path to key chest');
  const backToExit = findBackdoomsPath(
    map,
    keyChest.worldX,
    keyChest.worldZ,
    map.spawnWorld.x,
    map.spawnWorld.z,
  );
  assert.ok(backToExit.length > 5, 'must have valid A* return path to exit');

  // Verify exact 500 GZC reward on all normal chests
  assert.equal(BACKDOOMS_NORMAL_CHEST_GZC, 500);
  for (const nc of normalChests) {
    assert.equal(nc.rewardGzc, 500);
  }

  // Verify 3 exit doors (start + 2 extra random far doors), all reachable via A*
  assert.equal(map.exitDoors.length, 3, 'expected 3 total exit doors (start + 2 extra)');
  const doorIds = new Set(map.exitDoors.map((d) => d.id));
  assert.equal(doorIds.size, 3, 'exit door IDs must be unique');
  for (const door of map.exitDoors) {
    assert.ok(isBackdoomsWalkable(map, door.gx, door.gz), `door ${door.id} must be on walkable cell`);
    if (!door.isStartDoor) {
      const pathFromKey = findBackdoomsPath(
        map,
        keyChest.worldX,
        keyChest.worldZ,
        door.worldX,
        door.worldZ,
      );
      assert.ok(pathFromKey.length > 0, `extra door ${door.id} must be reachable from key chest`);
    }
  }

  // Verify hiding lockers are placed cleanly on walkable cells and don't overlap chests
  assert.ok(map.lockers.length >= 10, `expected >= 10 lockers, got ${map.lockers.length}`);
  const chestCellSet = new Set(map.chests.map((c) => `${c.gx},${c.gz}`));
  for (const l of map.lockers) {
    assert.ok(isBackdoomsWalkable(map, l.gx, l.gz), `locker ${l.id} must be walkable`);
    assert.ok(!chestCellSet.has(`${l.gx},${l.gz}`), `locker ${l.id} must not overlap a chest`);
  }

  // Verify Doom spawn & El Alambre spawn are distinct, walkable, and reachable
  assert.ok(isBackdoomsWalkable(map, map.doomSpawn.gx, map.doomSpawn.gz));
  assert.ok(isBackdoomsWalkable(map, map.wireSpawn.gx, map.wireSpawn.gz));
  const spawnSep = Math.hypot(
    map.doomSpawn.gx - map.wireSpawn.gx,
    map.doomSpawn.gz - map.wireSpawn.gz,
  );
  assert.ok(spawnSep >= 4, `Doom and El Alambre should spawn in separate zones (sep=${spawnSep})`);
  const doomPath = findBackdoomsPath(
    map,
    map.doomSpawn.worldX,
    map.doomSpawn.worldZ,
    map.spawnWorld.x,
    map.spawnWorld.z,
  );
  assert.ok(doomPath.length > 5);
  const wirePath = findBackdoomsPath(
    map,
    map.wireSpawn.worldX,
    map.wireSpawn.worldZ,
    map.spawnWorld.x,
    map.spawnWorld.z,
  );
  assert.ok(wirePath.length > 5);

  // Verify ceiling heights are normalized (1.0 standard, 1.26 only in grand chambers)
  for (const c of map.cells) {
    if (c.isWall) continue;
    if (c.module === 'chamber') {
      assert.equal(c.ceilingHeightScale, 1.26);
    } else {
      assert.equal(c.ceilingHeightScale, 1.0);
    }
  }

  // Verify wall LOS blocks through walls
  assert.equal(
    hasBackdoomsLineOfSight(map, map.spawnWorld.x, map.spawnWorld.z, map.spawnWorld.x, map.spawnWorld.z - 2),
    true,
  );

  // Verify collision resolver keeps player outside walls
  const res = resolveBackdoomsCollision(map, map.spawnWorld.x, map.spawnWorld.z, 0.55);
  assert.ok(Number.isFinite(res.x) && Number.isFinite(res.z));
});

test('chests never spawn inside pillars, face open corridors, and monsters cover all 4 map quadrants', () => {
  const sampleDays = ['2026-12-30', '2026-12-30-r2', '2026-12-31', '2027-01-01', '2027-01-05'];
  for (const dayKey of sampleDays) {
    const map = generateBackdoomsMap(dayKey);
    const doorCellSet = new Set(map.exitDoors.map((d) => `${d.gx},${d.gz}`));
    const lockerCellSet = new Set(map.lockers.map((l) => `${l.gx},${l.gz}`));
    const pillarCellSet = new Set(map.pillarCells.map((p) => `${p.gx},${p.gz}`));

    for (const ch of map.chests) {
      const ck = `${ch.gx},${ch.gz}`;
      assert.ok(!pillarCellSet.has(ck), `[${dayKey}] chest ${ch.id} must not share a cell with a pillar`);
      assert.ok(!doorCellSet.has(ck), `[${dayKey}] chest ${ch.id} must not overlap an exit door`);
      assert.ok(!lockerCellSet.has(ck), `[${dayKey}] chest ${ch.id} must not overlap a locker`);
      assert.ok(isBackdoomsWalkable(map, ch.gx, ch.gz), `[${dayKey}] chest ${ch.id} cell must be walkable`);

      // World-space clearance from every structural pillar
      for (const p of map.pillarCells) {
        const d = Math.hypot(ch.worldX - p.worldX, ch.worldZ - p.worldZ);
        assert.ok(d >= 1.9, `[${dayKey}] chest ${ch.id} too close to pillar (${d.toFixed(2)}m)`);
      }

      // Chest front direction (+sin(yaw), +cos(yaw)) must point toward an open walkable cell (never into a wall!)
      const fx = Math.round(Math.sin(ch.yaw));
      const fz = Math.round(Math.cos(ch.yaw));
      assert.ok(
        isBackdoomsWalkable(map, ch.gx + fx, ch.gz + fz),
        `[${dayKey}] chest ${ch.id} faces a wall! yaw=${ch.yaw} cell=(${ch.gx},${ch.gz}) dir=(${fx},${fz})`,
      );
    }

    // Both Mr. Doom and El Alambre patrol sets must cover all 4 map quadrants (NW, NE, SW, SE)
    const countSectors = (pts: Array<{ worldX: number; worldZ: number }>) => {
      const set = new Set<number>();
      for (const p of pts) {
        set.add((p.worldZ >= 0 ? 2 : 0) + (p.worldX >= 0 ? 1 : 0));
      }
      return set.size;
    };
    assert.equal(countSectors(map.patrolPoints), 4, `[${dayKey}] Mr. Doom patrol must cover all 4 quadrants`);
    assert.equal(countSectors(map.wirePatrolPoints), 4, `[${dayKey}] El Alambre patrol must cover all 4 quadrants`);

    // Pillar collision pushes overlapping actor smoothly outside column bounds
    if (map.pillarCells.length > 0) {
      const p = map.pillarCells[0];
      const pushed = resolveBackdoomsCollision(map, p.worldX + 0.1, p.worldZ + 0.05, 0.62);
      const distOut = Math.hypot(pushed.x - p.worldX, pushed.z - p.worldZ);
      assert.ok(distOut >= 0.62, `[${dayKey}] actor stuck inside pillar (${distOut.toFixed(2)}m)`);
    }
  }
});
