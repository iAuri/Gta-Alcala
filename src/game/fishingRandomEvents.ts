export type LakeEventKind = 'tentacles' | 'nessie' | 'slenderman';

export const LAKE_EVENT_KINDS: readonly LakeEventKind[] = ['tentacles', 'nessie', 'slenderman'] as const;

export const LAKE_EVENT_DURATION_SEC: Record<LakeEventKind, number> = {
  tentacles: 16,
  nessie: 18,
  slenderman: 14,
};

export const LAKE_DAILY_EVENT_STORAGE_KEY = 'alcala:fishing:daily-lake-event:v1';

/** Inclusive range (seconds into a fishing session) when the guaranteed daily event triggers. */
export const DAILY_EVENT_MIN_DELAY_SEC = 18;
export const DAILY_EVENT_MAX_DELAY_SEC = 68;

/** Rare bonus sighting delay range if the player stays fishing after the daily event finishes. */
export const BONUS_EVENT_CHANCE = 0.22;
export const BONUS_EVENT_MIN_DELAY_SEC = 55;
export const BONUS_EVENT_MAX_DELAY_SEC = 120;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DailyLakeEventRecord {
  dateKey: string;
  eventKind: LakeEventKind;
  completed: boolean;
}

export interface LakeEventSchedulerState {
  dateKey: string;
  pendingKind: LakeEventKind | null;
  nextTriggerAtSec: number | null;
  dailyCompleted: boolean;
  isBonusScheduled: boolean;
  activeKind: LakeEventKind | null;
  activeStartedAtSec: number;
  activeDurationSec: number;
  history: LakeEventKind[];
}

export function getCalendarDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function pickRandomLakeEvent(
  rng: () => number = Math.random,
  avoid?: LakeEventKind | null,
): LakeEventKind {
  const pool = avoid ? LAKE_EVENT_KINDS.filter((k) => k !== avoid) : [...LAKE_EVENT_KINDS];
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[idx];
}

function readDailyRecord(storage: StorageLike | null, dateKey: string): DailyLakeEventRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(LAKE_DAILY_EVENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyLakeEventRecord>;
    if (
      parsed.dateKey === dateKey &&
      typeof parsed.eventKind === 'string' &&
      LAKE_EVENT_KINDS.includes(parsed.eventKind as LakeEventKind)
    ) {
      return {
        dateKey,
        eventKind: parsed.eventKind as LakeEventKind,
        completed: Boolean(parsed.completed),
      };
    }
  } catch {
    // Ignore storage parse failures and reschedule cleanly
  }
  return null;
}

function writeDailyRecord(storage: StorageLike | null, record: DailyLakeEventRecord): void {
  if (!storage) return;
  try {
    storage.setItem(LAKE_DAILY_EVENT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota / private-browsing failures
  }
}

export function createLakeEventSchedulerState(
  storage: StorageLike | null = null,
  date: Date = new Date(),
  rng: () => number = Math.random,
): LakeEventSchedulerState {
  const dateKey = getCalendarDateKey(date);
  const existing = readDailyRecord(storage, dateKey);

  if (existing && existing.completed) {
    const bonus = rng() < BONUS_EVENT_CHANCE;
    const bonusDelay =
      BONUS_EVENT_MIN_DELAY_SEC + rng() * (BONUS_EVENT_MAX_DELAY_SEC - BONUS_EVENT_MIN_DELAY_SEC);
    return {
      dateKey,
      pendingKind: bonus ? pickRandomLakeEvent(rng, existing.eventKind) : null,
      nextTriggerAtSec: bonus ? bonusDelay : null,
      dailyCompleted: true,
      isBonusScheduled: bonus,
      activeKind: null,
      activeStartedAtSec: 0,
      activeDurationSec: 0,
      history: [],
    };
  }

  const chosenKind = existing?.eventKind ?? pickRandomLakeEvent(rng);
  const delay =
    DAILY_EVENT_MIN_DELAY_SEC + rng() * (DAILY_EVENT_MAX_DELAY_SEC - DAILY_EVENT_MIN_DELAY_SEC);
  if (!existing) {
    writeDailyRecord(storage, { dateKey, eventKind: chosenKind, completed: false });
  }

  return {
    dateKey,
    pendingKind: chosenKind,
    nextTriggerAtSec: delay,
    dailyCompleted: false,
    isBonusScheduled: false,
    activeKind: null,
    activeStartedAtSec: 0,
    activeDurationSec: 0,
    history: [],
  };
}

export interface LakeEventStepResult {
  triggeredKind: LakeEventKind | null;
  endedKind: LakeEventKind | null;
}

/**
 * Pure step advancing the daily random event scheduler.
 * Guarantees at least 1 of the 3 rare events fires every calendar day the player fishes.
 */
export function stepLakeEventScheduler(
  state: LakeEventSchedulerState,
  elapsedSec: number,
  canTrigger: boolean,
  storage: StorageLike | null = null,
  rng: () => number = Math.random,
): LakeEventStepResult {
  let endedKind: LakeEventKind | null = null;
  let triggeredKind: LakeEventKind | null = null;

  if (state.activeKind) {
    if (elapsedSec - state.activeStartedAtSec >= state.activeDurationSec) {
      endedKind = state.activeKind;
      state.activeKind = null;
      state.activeStartedAtSec = 0;
      state.activeDurationSec = 0;

      // Roll for a rare bonus sighting later in the session
      if (state.dailyCompleted && state.pendingKind === null && rng() < BONUS_EVENT_CHANCE) {
        state.pendingKind = pickRandomLakeEvent(rng, endedKind);
        state.nextTriggerAtSec =
          elapsedSec +
          BONUS_EVENT_MIN_DELAY_SEC +
          rng() * (BONUS_EVENT_MAX_DELAY_SEC - BONUS_EVENT_MIN_DELAY_SEC);
        state.isBonusScheduled = true;
      }
    }
    return { triggeredKind, endedKind };
  }

  if (
    canTrigger &&
    state.pendingKind !== null &&
    state.nextTriggerAtSec !== null &&
    elapsedSec >= state.nextTriggerAtSec
  ) {
    const kind = state.pendingKind;
    state.pendingKind = null;
    state.nextTriggerAtSec = null;
    state.activeKind = kind;
    state.activeStartedAtSec = elapsedSec;
    state.activeDurationSec = LAKE_EVENT_DURATION_SEC[kind];
    state.history.push(kind);
    triggeredKind = kind;

    if (!state.dailyCompleted) {
      state.dailyCompleted = true;
      writeDailyRecord(storage, {
        dateKey: state.dateKey,
        eventKind: kind,
        completed: true,
      });
    }
  }

  return { triggeredKind, endedKind };
}

/** Manually marks an event active (used when forced/replayed cleanly). */
export function forceStartLakeEvent(
  state: LakeEventSchedulerState,
  kind: LakeEventKind,
  elapsedSec: number,
): void {
  state.activeKind = kind;
  state.activeStartedAtSec = elapsedSec;
  state.activeDurationSec = LAKE_EVENT_DURATION_SEC[kind];
}
