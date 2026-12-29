import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RACE_COUNTDOWN_MS,
  RACE_MAX_PLAYERS,
  RACE_STAGGER_METERS,
  createSeededRng,
} from './raceRooms.ts';

test('createSeededRng produces identical deterministic traffic sequences for identical seeds', () => {
  const rngA = createSeededRng(4829173);
  const rngB = createSeededRng(4829173);
  const rngOther = createSeededRng(991122);

  const seqA = Array.from({ length: 16 }, () => rngA());
  const seqB = Array.from({ length: 16 }, () => rngB());
  const seqOther = Array.from({ length: 16 }, () => rngOther());

  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqOther);
  for (const v of seqA) {
    assert.ok(v >= 0 && v < 1);
  }
});

test('Carrera Online race room constants match 4-player single-file specification', () => {
  assert.equal(RACE_MAX_PLAYERS, 4);
  assert.ok(RACE_STAGGER_METERS > 0);
  assert.ok(RACE_COUNTDOWN_MS >= 3000);
});
