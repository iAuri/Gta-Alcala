export const CLAN_INCOME_PER_MEMBER_PER_HOUR = 3;
export const CLAN_DONATION_STEP = 5;
export const CLAN_CONTRIBUTION_MIN_GZC = 5;
export const CLAN_CONTRIBUTION_MAX_GZC = 500;
export const CLAN_DAILY_CAP = 2_500;
export const CLAN_CURVE_MAX_PER_HOUR = 50;
export const CLAN_CURVE_HALF_K = 15_000;

export interface ClanPassiveBreakdown {
  memberCount: number;
  investedGzc: number;
  memberIncomePerHour: number;
  investmentIncomePerHour: number;
  totalIncomePerHour: number;
  level: number;
  nextMilestoneGzc: number;
  nextMilestoneRemainingGzc: number;
}

export interface ClanMemberIncomeBreakdown {
  memberCount: number;
  clanTotalInvestedGzc: number;
  joinInvestedBaseline: number;
  eligibleInvestedGzc: number;
  memberIncomePerHour: number;
  investmentIncomePerHour: number;
  totalIncomePerHour: number;
}

/**
 * Computes passive GZC/h using the same balanced diminishing-return curve as the churches:
 *   50 * invested / (invested + 15,000)
 * Caps asymptotically at 50 GZC/h so clan funding stays fair and immune to runaway inflation.
 */
export function computeClanInvestmentIncomePerHour(investedGzc: number): number {
  const safe = Math.max(0, Math.floor(Number.isFinite(investedGzc) ? investedGzc : 0));
  if (safe <= 0) return 0;
  return Number(
    ((CLAN_CURVE_MAX_PER_HOUR * safe) / (safe + CLAN_CURVE_HALF_K)).toFixed(2),
  );
}

export function computeNextClanIncomeStepGzc(investedGzc: number): {
  nextStepGzc: number;
  remainingGzc: number;
} {
  const safe = Math.max(0, Math.floor(Number.isFinite(investedGzc) ? investedGzc : 0));
  const step = 500;
  const rem = step - (safe % step);
  return {
    nextStepGzc: safe + rem,
    remainingGzc: rem,
  };
}

export function computeClanPassiveBreakdown(
  memberCount: number,
  investedGzc: number,
): ClanPassiveBreakdown {
  const safeMembers = Math.max(0, Math.floor(Number.isFinite(memberCount) ? memberCount : 0));
  const safeInvested = Math.max(0, Math.floor(Number.isFinite(investedGzc) ? investedGzc : 0));
  const memberIncomePerHour = safeMembers * CLAN_INCOME_PER_MEMBER_PER_HOUR;
  const investmentIncomePerHour = computeClanInvestmentIncomePerHour(safeInvested);
  const totalIncomePerHour = Number((memberIncomePerHour + investmentIncomePerHour).toFixed(2));
  const level = 1 + Math.floor(safeInvested / 2_500);
  const { nextStepGzc, remainingGzc } = computeNextClanIncomeStepGzc(safeInvested);

  return {
    memberCount: safeMembers,
    investedGzc: safeInvested,
    memberIncomePerHour,
    investmentIncomePerHour,
    totalIncomePerHour,
    level,
    nextMilestoneGzc: nextStepGzc,
    nextMilestoneRemainingGzc: remainingGzc,
  };
}

/**
 * Computes a specific member's real clan income taking into account their join snapshot baseline.
 * Any funds already invested into the clan BEFORE this member entered are excluded so newcomers
 * cannot join an already-funded clan to farm pre-existing rewards.
 */
export function computeClanMemberIncomeBreakdown(params: {
  memberCount: number;
  clanTotalInvestedGzc: number;
  joinInvestedBaseline: number;
}): ClanMemberIncomeBreakdown {
  const safeMembers = Math.max(
    0,
    Math.floor(Number.isFinite(params.memberCount) ? params.memberCount : 0),
  );
  const safeTotal = Math.max(
    0,
    Math.floor(Number.isFinite(params.clanTotalInvestedGzc) ? params.clanTotalInvestedGzc : 0),
  );
  const safeBaseline = Math.max(
    0,
    Math.floor(Number.isFinite(params.joinInvestedBaseline) ? params.joinInvestedBaseline : 0),
  );
  const eligibleInvestedGzc = Math.max(0, safeTotal - safeBaseline);
  const memberIncomePerHour = safeMembers * CLAN_INCOME_PER_MEMBER_PER_HOUR;
  const investmentIncomePerHour = computeClanInvestmentIncomePerHour(eligibleInvestedGzc);
  const totalIncomePerHour = Number((memberIncomePerHour + investmentIncomePerHour).toFixed(2));

  return {
    memberCount: safeMembers,
    clanTotalInvestedGzc: safeTotal,
    joinInvestedBaseline: safeBaseline,
    eligibleInvestedGzc,
    memberIncomePerHour,
    investmentIncomePerHour,
    totalIncomePerHour,
  };
}

export function validateClanContributionAmount(rawAmount: unknown): {
  ok: true;
  amount: number;
} | {
  ok: false;
  error: string;
} {
  const parsed = Number(rawAmount);
  if (
    !Number.isFinite(parsed) ||
    !Number.isInteger(parsed) ||
    parsed < CLAN_CONTRIBUTION_MIN_GZC ||
    parsed > CLAN_CONTRIBUTION_MAX_GZC ||
    parsed % CLAN_DONATION_STEP !== 0
  ) {
    return {
      ok: false,
      error: `La aportación al clan debe ser un múltiplo de ${CLAN_DONATION_STEP} GZC (entre ${CLAN_CONTRIBUTION_MIN_GZC} y ${CLAN_CONTRIBUTION_MAX_GZC} GZC por vez).`,
    };
  }
  return { ok: true, amount: parsed };
}
