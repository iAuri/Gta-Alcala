import type { BootstrapResponse } from './types.ts';

export type PineTempleMedalId = 'explorador' | 'cazatesoros' | 'guardian' | 'leyenda';

export interface PineTempleMedalDef {
  id: PineTempleMedalId;
  name: string;
  minDistanceM: number;
  accentHex: string;
}

export interface PineTempleLeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  bestDistanceM: number;
  bestScore: number;
  medalName: string;
}

export interface PineTempleStateResponse {
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  practice: boolean;
  balance: number;
  nextResetIso: string;
  runsToday: number;
  bestDistanceM: number;
  bestScore: number;
  leaderboard: PineTempleLeaderboardEntry[];
}

export interface PineTempleStartResponse {
  ok: boolean;
  sessionId: string;
  practice: boolean;
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  nextResetIso: string;
}

export interface PineTempleFinishResponse {
  ok: boolean;
  rewardGzc: number;
  practice: boolean;
  hitCap: boolean;
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  balance: number;
  xpGained: number;
  prestigeGained: number;
  newRecord: boolean;
  bestDistanceM: number;
  bestScore: number;
  medal: PineTempleMedalDef;
  state?: BootstrapResponse;
}

export const PINE_TEMPLE_DAILY_CAP = 4_000;
export const PINE_TEMPLE_SESSION_TTL_MS = 1000 * 60 * 20;
export const PINE_TEMPLE_MIN_ELAPSED_MS = 2_000;
export const PINE_TEMPLE_MAX_SINGLE_REWARD = 2_500;

export const PINE_TEMPLE_MEDALS: readonly PineTempleMedalDef[] = [
  { id: 'explorador', name: 'Explorador del Pinar', minDistanceM: 0, accentHex: '#a8a29e' },
  { id: 'cazatesoros', name: 'Cazatesoros del Arroyo', minDistanceM: 220, accentHex: '#f59e0b' },
  { id: 'guardian', name: 'Guardián de Piedra Seca', minDistanceM: 480, accentHex: '#10b981' },
  { id: 'leyenda', name: 'Leyenda del Gran Pinar', minDistanceM: 820, accentHex: '#fde047' },
];

export function getPineTempleMedal(distanceM: number): PineTempleMedalDef {
  let chosen = PINE_TEMPLE_MEDALS[0];
  for (const medal of PINE_TEMPLE_MEDALS) {
    if (distanceM >= medal.minDistanceM) {
      chosen = medal;
    }
  }
  return chosen;
}

export function computePineTempleRewardGzc(params: {
  distanceM: number;
  relics: number;
  idols: number;
  maxCombo: number;
  nearMisses: number;
}): number {
  const safeDist = Math.max(0, Math.min(20_000, Math.round(params.distanceM)));
  const safeRelics = Math.max(0, Math.min(2_000, Math.round(params.relics)));
  const safeIdols = Math.max(0, Math.min(100, Math.round(params.idols)));
  const safeCombo = Math.max(0, Math.min(200, Math.round(params.maxCombo)));
  const safeNear = Math.max(0, Math.min(100, Math.round(params.nearMisses)));

  if (safeDist < 25 && safeRelics === 0 && safeIdols === 0) return 0;

  const distPts = Math.round(safeDist * 0.42);
  const relicPts = safeRelics * 5 + safeIdols * 26;
  const skillPts = Math.min(85, safeCombo * 2) + Math.min(60, safeNear * 8);
  const medalBonus =
    safeDist >= 820 ? 95 : safeDist >= 480 ? 55 : safeDist >= 220 ? 25 : 0;

  return Math.max(
    8,
    Math.min(PINE_TEMPLE_MAX_SINGLE_REWARD, distPts + relicPts + skillPts + medalBonus),
  );
}
