import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_EVENT_MAX_DELAY_SEC,
  DAILY_EVENT_MIN_DELAY_SEC,
  LAKE_EVENT_DURATION_SEC,
  LAKE_EVENT_KINDS,
  createLakeEventSchedulerState,
  getCalendarDateKey,
  stepLakeEventScheduler,
  type StorageLike,
} from './fishingRandomEvents.ts';

function makeMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

test('guarantees exactly 1 random event within configured delay window on first fishing visit of the day', () => {
  const storage = makeMemoryStorage();
  const day = new Date(2026, 11, 30, 14, 0, 0);
  const state = createLakeEventSchedulerState(storage, day, () => 0.42);

  assert.equal(state.dailyCompleted, false);
  assert.ok(state.pendingKind && LAKE_EVENT_KINDS.includes(state.pendingKind));
  assert.ok(state.nextTriggerAtSec !== null);
  assert.ok(
    state.nextTriggerAtSec! >= DAILY_EVENT_MIN_DELAY_SEC &&
      state.nextTriggerAtSec! <= DAILY_EVENT_MAX_DELAY_SEC,
  );

  // Before delay expires -> nothing triggers
  const early = stepLakeEventScheduler(state, DAILY_EVENT_MIN_DELAY_SEC - 0.5, true, storage, () => 0.99);
  assert.equal(early.triggeredKind, null);
  assert.equal(state.activeKind, null);

  // At delay when allowed -> triggers the daily guaranteed event & persists completion
  const triggerAt = state.nextTriggerAtSec!;
  const fired = stepLakeEventScheduler(state, triggerAt + 0.01, true, storage, () => 0.99);
  assert.ok(fired.triggeredKind && LAKE_EVENT_KINDS.includes(fired.triggeredKind));
  assert.equal(state.activeKind, fired.triggeredKind);
  assert.equal(state.dailyCompleted, true);
  assert.equal(state.history.length, 1);

  // Wait until full duration elapses -> ends cleanly
  const dur = LAKE_EVENT_DURATION_SEC[fired.triggeredKind];
  const mid = stepLakeEventScheduler(state, triggerAt + dur * 0.5, true, storage, () => 0.99);
  assert.equal(mid.endedKind, null);
  assert.equal(state.activeKind, fired.triggeredKind);

  const ended = stepLakeEventScheduler(state, triggerAt + dur + 0.05, true, storage, () => 0.99);
  assert.equal(ended.endedKind, fired.triggeredKind);
  assert.equal(state.activeKind, null);
});

test('waits until canTrigger is true before firing overdue guaranteed event', () => {
  const storage = makeMemoryStorage();
  const state = createLakeEventSchedulerState(storage, new Date(2026, 11, 30), () => 0.1);
  const due = state.nextTriggerAtSec!;

  // Blocked (e.g. caught showcase overlay open)
  const blocked = stepLakeEventScheduler(state, due + 10, false, storage, () => 0.99);
  assert.equal(blocked.triggeredKind, null);
  assert.equal(state.dailyCompleted, false);

  // Released -> fires immediately
  const released = stepLakeEventScheduler(state, due + 11, true, storage, () => 0.99);
  assert.ok(released.triggeredKind !== null);
  assert.equal(state.dailyCompleted, true);
});

test('remembers completed day in storage and resets automatically on a new calendar day', () => {
  const storage = makeMemoryStorage();
  const day1 = new Date(2026, 11, 30);
  const day2 = new Date(2026, 11, 31);

  const s1 = createLakeEventSchedulerState(storage, day1, () => 0.0);
  stepLakeEventScheduler(s1, s1.nextTriggerAtSec! + 1, true, storage, () => 0.99);
  assert.equal(s1.dailyCompleted, true);

  // Reload same day with high rng (no bonus) -> already completed, no forced re-fire
  const s1Again = createLakeEventSchedulerState(storage, day1, () => 0.95);
  assert.equal(s1Again.dailyCompleted, true);
  assert.equal(s1Again.pendingKind, null);

  // Next calendar day -> resets guarantee!
  const s2 = createLakeEventSchedulerState(storage, day2, () => 0.5);
  assert.equal(s2.dateKey, getCalendarDateKey(day2));
  assert.equal(s2.dailyCompleted, false);
  assert.ok(s2.pendingKind !== null);
});

test('supports rare bonus sighting on same day when rng falls below bonus chance', () => {
  const storage = makeMemoryStorage();
  const day = new Date(2026, 11, 30);

  const s1 = createLakeEventSchedulerState(storage, day, () => 0.0);
  stepLakeEventScheduler(s1, s1.nextTriggerAtSec! + 1, true, storage, () => 0.99);

  // Return later same day with rng = 0.05 (< BONUS_EVENT_CHANCE)
  const sBonus = createLakeEventSchedulerState(storage, day, () => 0.05);
  assert.equal(sBonus.dailyCompleted, true);
  assert.equal(sBonus.isBonusScheduled, true);
  assert.ok(sBonus.pendingKind !== null);
  assert.notEqual(sBonus.pendingKind, s1.history[0]);
});
