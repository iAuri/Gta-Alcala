import crypto from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  churchDonations,
  clanBattles,
  clans,
  events,
  gameConfig,
  gameHistory,
  inventory,
  jerezChurchDonations,
  livestockFarms,
  messages,
  missionProgress,
  missions,
  passiveItems,
  platformerProgress,
  playerChests,
  playerClanChest,
  playerClanCosmetics,
  playerClanMemberships,
  playerCars,
  playerFish,
  playerFishingGear,
  playerFishingHooks,
  playerFishingRods,
  playerGrowPots,
  playerHunt,
  playerHuntingGear,
  playerHuntingShotguns,
  playerPassiveItems,
  predictionBets,
  predictions,
  privateRooms,
  profiles,
  properties,
  shopItems,
  transactions,
  users,
  wallets,
} from './schema.ts';
import {
  CHEST_COUNT,
  CHEST_LOOT_TABLE,
  CHEST_RESPAWN_HOURS,
  CHEST_SPAWN_SPOTS,
  HOURLY_CHEST_RESPAWN_HOURS,
  isHourlyChestSlot,
  CLAN_COSMETICS_TABLE,
  DEFAULT_FISHING_HOOK_SLUG,
  DEFAULT_FISHING_ROD_SLUG,
  DEFAULT_GAME_CONFIG,
  FISH_DAILY_SELL_CAP,
  FISH_SPECIES,
  FISH_SPECIES_BY_SLUG,
  FISHING_HOOKS,
  FISHING_HOOKS_BY_SLUG,
  FISHING_RARITY_PROBS_BY_TIER,
  FISHING_RODS,
  FISHING_RODS_BY_SLUG,
  DEFAULT_HUNTING_SHOTGUN_SLUG,
  GROW_POT_COUNT,
  HUMOR_QUOTES,
  HUNTING_AMMO_STARTER_QTY,
  HUNTING_SHOTGUNS,
  LEGACY_CLAN_COSMETIC_REDIRECT,
  HUNTING_SHOTGUNS_BY_SLUG,
  INITIAL_ADMIN_EMAIL,
  isAuriAdminEmail,
  MEGALODON_PITY_THRESHOLD,
  MEGALODON_SLUG,
  WORLD_SYNC_PADDING,
  computeAdvancedPotState,
  getWorldBounds,
  computeChurchBasePerHour,
  computeChurchRankBonusPerHour,
  computeEffectiveFishingDifficulty,
  computeLevelFromXp,
  computeTitleFromPrestige,
  getChurchRankTitle,
  getDailyResetWindow,
  getWeeklyResetWindow,
  getEffectiveFishingTier,
  BOUTIQUE_ITEM_INCOME_PER_HOUR,
  PROPERTY_LEVEL_MULTIPLIERS,
  balancedBaseIncomeForSpent,
  balancedPropertyIncomeForPrice,
  effectivePropertyIncome,
  getPropertyMaxLevel,
  propertyIncomeAtLevel,
  propertyUpgradeCost,
  type ChestLootTier,
  type ClanCosmeticTier,
} from '../shared/constants.ts';
import {
  CLAN_CONTRIBUTION_MAX_GZC,
  CLAN_CONTRIBUTION_MIN_GZC,
  CLAN_DAILY_CAP,
  CLAN_DONATION_STEP,
  CLAN_LEAVE_FEE_GZC,
  computeClanMemberIncomeBreakdown,
  computeClanPassiveBreakdown,
} from '../shared/clans.ts';
import { PLATFORMER_LEVELS } from '../shared/platformer.ts';
import {
  advanceLivestockParcelState,
  buildLivestockParcelSummary,
  createInitialLivestockFarmState,
  formatLivestockParcelName,
  LIVESTOCK_PARCEL_PRICE,
  normalizeLivestockFarmState,
  type LivestockFarmState,
  type LivestockParcelSummary,
  type LivestockProductId,
} from '../shared/livestock.ts';
import type {
  BootstrapResponse,
  ChestInfo,
  ChurchDevoteeEntry,
  ClanChestInfo,
  ClanDonorEntry,
  ClanInfo,
  ClanMemberEntry,
  ClanMembershipInfo,
  EffectiveFishingDifficulty,
  FishRarity,
  FishSpeciesDef,
  GameConfig,
  MissionInfo,
  PassiveItemInfo,
  PlatformerLevelProgressInfo,
  CarWheelStyle,
  PlayerCarInfo,
  PlayerClanCosmeticInfo,
  PlayerFishEntry,
  PlayerFishingGearState,
  PlayerFishingHookState,
  PlayerFishingRodState,
  PlayerHuntEntry,
  PlayerHuntingGearState,
  PlayerHuntingShotgunState,
  PropertyInfo,
  ShopItemInfo,
  WalletInfo,
} from '../shared/types.ts';
import { ensureSeedData } from './seed.ts';

function todayKey(): string {
  return getDailyResetWindow().dayKey;
}

function weekKey(): string {
  return getWeeklyResetWindow().weekKey;
}

export async function getGameConfig(): Promise<GameConfig> {
  try {
    const rows = await db
      .select()
      .from(gameConfig)
      .where(eq(gameConfig.key, 'economy'))
      .limit(1);
    if (rows[0]) {
      const parsed = JSON.parse(rows[0].value) as Partial<GameConfig>;
      return { ...DEFAULT_GAME_CONFIG, ...parsed };
    }
    return DEFAULT_GAME_CONFIG;
  } catch (error) {
    console.error('Failed to read game config:', error);
    return DEFAULT_GAME_CONFIG;
  }
}

export async function getOrCreateUserAccount(uid: string, email: string, displayName?: string) {
  await ensureSeedData();
  const normalizedEmail = (email || '').trim().toLowerCase();
  const isInitialAdmin = isAuriAdminEmail(normalizedEmail);

  try {
    const [user] = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail || `${uid}@alcala.local`,
        isAdmin: isInitialAdmin,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail || `${uid}@alcala.local`, isAdmin: isInitialAdmin },
      })
      .returning();

    const defaultName =
      (displayName && displayName.trim().slice(0, 24)) ||
      (normalizedEmail.split('@')[0]?.slice(0, 20) || 'Vecino');

    await db
      .insert(profiles)
      .values({
        userId: user.id,
        username: defaultName,
        nickname: defaultName,
        avatarStyle: 'vecino',
        shirtColor: '#C2522C',
        hatStyle: 'ninguno',
        accessory: 'ninguno',
        favoriteColor: '#C2522C',
        posX: 930,
        posY: 620,
      })
      .onConflictDoNothing({ target: profiles.userId });

    const insertedWallet = await db
      .insert(wallets)
      .values({
        userId: user.id,
        balance: 1000,
        totalEarned: 1000,
        totalSpent: 0,
      })
      .onConflictDoNothing({ target: wallets.userId })
      .returning();

    if (insertedWallet.length > 0) {
      await db.insert(transactions).values({
        userId: user.id,
        type: 'initial',
        amount: 1000,
        balanceAfter: 1000,
        description: 'Bienvenida a Alcalá de los Gazules (+1.000 GZC)',
      });
    }

    return user;
  } catch (error) {
    console.error('Database account bootstrap failed:', error);
    throw new Error('No se pudo cargar tu cuenta en la base de datos.', { cause: error });
  }
}

export async function advanceMissionProgress(
  userId: number,
  metric: string,
  incrementBy: number,
  absoluteValue?: number,
) {
  const allMissions = await db
    .select()
    .from(missions)
    .where(and(eq(missions.metric, metric), eq(missions.active, true)));

  for (const m of allMissions) {
    const rDate =
      m.period === 'daily' ? todayKey() : m.period === 'weekly' ? weekKey() : 'permanent';
    const existing = await db
      .select()
      .from(missionProgress)
      .where(and(eq(missionProgress.userId, userId), eq(missionProgress.missionId, m.id)))
      .limit(1);

    if (!existing[0] || (m.period !== 'legendary' && existing[0].resetDate !== rDate)) {
      const nextProgress = Math.min(m.target, absoluteValue ?? incrementBy);
      await db
        .insert(missionProgress)
        .values({
          userId,
          missionId: m.id,
          progress: nextProgress,
          completed: nextProgress >= m.target,
          claimed: false,
          resetDate: rDate,
        })
        .onConflictDoUpdate({
          target: [missionProgress.userId, missionProgress.missionId],
          set: {
            progress: nextProgress,
            completed: nextProgress >= m.target,
            claimed: false,
            resetDate: rDate,
            updatedAt: new Date(),
          },
        });
    } else if (!existing[0].claimed) {
      const nextProgress = Math.min(
        m.target,
        absoluteValue !== undefined
          ? Math.max(existing[0].progress, absoluteValue)
          : existing[0].progress + incrementBy,
      );
      await db
        .update(missionProgress)
        .set({
          progress: nextProgress,
          completed: nextProgress >= m.target,
          updatedAt: new Date(),
        })
        .where(eq(missionProgress.id, existing[0].id));
    }
  }
}

export async function addXpAndPrestige(userId: number, xpGain: number, prestigeGain: number) {
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  if (!profile) return null;

  const actualXp = xpGain;
  const nextXp = profile.xp + Math.max(0, actualXp);
  const nextPrestige = profile.prestige + Math.max(0, prestigeGain);
  const nextLevel = computeLevelFromXp(nextXp);
  const nextTitle =
    profile.title === 'Leyenda del pueblo'
      ? 'Leyenda del pueblo'
      : computeTitleFromPrestige(nextPrestige);

  const [updated] = await db
    .update(profiles)
    .set({
      xp: nextXp,
      level: nextLevel,
      prestige: nextPrestige,
      title: nextTitle,
      lastSeenAt: new Date(),
    })
    .where(eq(profiles.userId, userId))
    .returning();

  return updated;
}

export async function fetchEnrichedClans(): Promise<ClanInfo[]> {
  await ensureClanMembershipTable();
  const clanRows = await db.select().from(clans).orderBy(desc(clans.xp), asc(clans.id));
  const clanNameToId = new Map<string, number>();
  for (const c of clanRows) clanNameToId.set(c.name, c.id);

  const memberRows = await db
    .select({
      userId: profiles.userId,
      clanId: profiles.clanId,
      name: profiles.nickname,
      title: profiles.title,
      level: profiles.level,
    })
    .from(profiles)
    .where(sql`${profiles.clanId} IS NOT NULL`);

  const membershipRows = await db
    .select({
      userId: playerClanMemberships.userId,
      clanId: playerClanMemberships.clanId,
      totalContributed: playerClanMemberships.totalContributed,
      joinedAt: playerClanMemberships.joinedAt,
      name: profiles.nickname,
      currentClanId: profiles.clanId,
    })
    .from(playerClanMemberships)
    .innerJoin(profiles, eq(playerClanMemberships.userId, profiles.userId));

  const investTxRows = await db
    .select({
      userId: transactions.userId,
      amount: transactions.amount,
      description: transactions.description,
      name: profiles.nickname,
      currentClanId: profiles.clanId,
    })
    .from(transactions)
    .innerJoin(profiles, eq(transactions.userId, profiles.userId))
    .where(eq(transactions.type, 'clan_invest'));

  const territoryCounts = await db
    .select({
      clanId: profiles.clanId,
      count: sql<number>`count(*)::int`,
    })
    .from(properties)
    .innerJoin(profiles, eq(properties.ownerUserId, profiles.userId))
    .groupBy(profiles.clanId);

  const tMap = new Map<number, number>();
  for (const row of territoryCounts) {
    if (row.clanId !== null) tMap.set(row.clanId, row.count);
  }

  const membershipByUserId = new Map<
    number,
    { clanId: number; totalContributed: number; joinedAt: Date; name: string; currentClanId: number | null }
  >();
  for (const mr of membershipRows) {
    membershipByUserId.set(mr.userId, {
      clanId: mr.clanId,
      totalContributed: Math.max(0, Number(mr.totalContributed ?? 0)),
      joinedAt: mr.joinedAt ?? new Date(),
      name: mr.name,
      currentClanId: mr.currentClanId,
    });
  }

  // Merge donors per (clanId, userId) using max(membershipTotal, txSum) so there is zero
  // double-counting while still showing pre-migration donations and ex-members' contributions.
  const donorTotalsByClan = new Map<
    number,
    Map<number, { name: string; membershipTotal: number; txTotal: number; isCurrentMember: boolean }>
  >();
  const ensureDonorSlot = (
    clanId: number,
    userId: number,
    name: string,
    isCurrentMember: boolean,
  ) => {
    let inner = donorTotalsByClan.get(clanId);
    if (!inner) {
      inner = new Map();
      donorTotalsByClan.set(clanId, inner);
    }
    let slot = inner.get(userId);
    if (!slot) {
      slot = { name, membershipTotal: 0, txTotal: 0, isCurrentMember };
      inner.set(userId, slot);
    } else {
      slot.name = name || slot.name;
      slot.isCurrentMember = slot.isCurrentMember || isCurrentMember;
    }
    return slot;
  };

  for (const mr of membershipRows) {
    const amt = Math.max(0, Number(mr.totalContributed ?? 0));
    if (amt <= 0) continue;
    const slot = ensureDonorSlot(mr.clanId, mr.userId, mr.name, mr.currentClanId === mr.clanId);
    slot.membershipTotal = Math.max(slot.membershipTotal, amt);
  }

  for (const tx of investTxRows) {
    const amt = Math.max(0, Math.abs(Number(tx.amount ?? 0)));
    if (amt <= 0 || !tx.description) continue;
    const match = /^(?:Aportación|Estandarte) al ([^:]+):/.exec(tx.description);
    const clanId = match ? clanNameToId.get(match[1].trim()) : undefined;
    if (!clanId) continue;
    const slot = ensureDonorSlot(clanId, tx.userId, tx.name, tx.currentClanId === clanId);
    slot.txTotal += amt;
  }

  const membersByClan = new Map<number, ClanMemberEntry[]>();
  for (const m of memberRows) {
    if (m.clanId === null) continue;
    const mr = membershipByUserId.get(m.userId);
    const clanDonorSlot = donorTotalsByClan.get(m.clanId)?.get(m.userId);
    const contributed = Math.max(
      mr && mr.clanId === m.clanId ? mr.totalContributed : 0,
      clanDonorSlot ? Math.max(clanDonorSlot.membershipTotal, clanDonorSlot.txTotal) : 0,
    );
    const entry: ClanMemberEntry = {
      userId: m.userId,
      name: m.name,
      title: m.title,
      level: m.level,
      totalContributed: contributed,
      joinedAt: (mr && mr.clanId === m.clanId ? mr.joinedAt : new Date()).toISOString(),
    };
    const arr = membersByClan.get(m.clanId);
    if (arr) arr.push(entry);
    else membersByClan.set(m.clanId, [entry]);
  }

  for (const arr of membersByClan.values()) {
    arr.sort((a, b) => b.totalContributed - a.totalContributed || b.level - a.level || a.userId - b.userId);
  }

  return clanRows
    .map((c) => {
      const members = membersByClan.get(c.id) ?? [];
      const memberCount = members.length;
      const breakdown = computeClanPassiveBreakdown(memberCount, c.xp);

      const rawDonors = donorTotalsByClan.get(c.id);
      const donors: ClanDonorEntry[] = rawDonors
        ? [...rawDonors.entries()]
            .map(([userId, d]) => ({
              userId,
              name: d.name,
              totalDonated: Math.max(d.membershipTotal, d.txTotal),
              rank: 0,
              isCurrentMember: d.isCurrentMember,
            }))
            .filter((d) => d.totalDonated > 0)
            .sort((a, b) => b.totalDonated - a.totalDonated || a.userId - b.userId)
            .map((d, idx) => ({ ...d, rank: idx + 1 }))
        : [];

      return {
        id: c.id,
        slug: c.slug,
        name: c.name,
        description: c.description,
        specialty: c.specialty,
        color: c.color,
        secondaryColor: c.secondaryColor,
        shieldIcon: c.shieldIcon,
        bonusType: 'equal_alcala',
        bonusPct: 0,
        level: breakdown.level,
        xp: breakdown.investedGzc,
        investedGzc: breakdown.investedGzc,
        memberIncomePerHour: breakdown.memberIncomePerHour,
        investmentIncomePerHour: breakdown.investmentIncomePerHour,
        totalIncomePerHour: breakdown.totalIncomePerHour,
        nextMilestoneRemainingGzc: breakdown.nextMilestoneRemainingGzc,
        resistance: c.resistance,
        maxResistance: c.maxResistance,
        isRecovering: false,
        recoverUntil: null,
        winsCount: c.winsCount,
        lossesCount: c.lossesCount,
        memberCount,
        territoriesCount: tMap.get(c.id) ?? 0,
        topDonor: donors[0] ?? null,
        donors,
        members,
      };
    })
    .sort((a, b) => b.totalIncomePerHour - a.totalIncomePerHour || b.investedGzc - a.investedGzc || a.id - b.id);
}

export interface ChurchDevotionSummary {
  rank: number;
  userId: number;
  totalDonated: number;
  donationsCount: number;
  basePerHour: number;
  rankBonusPerHour: number;
  totalPerHour: number;
  title: string;
  lastDonatedAt: Date;
}

export async function computeAllChurchDevotion(): Promise<{
  byUserId: Map<number, ChurchDevotionSummary>;
  entries: ChurchDevoteeEntry[];
}> {
  const rows = await db
    .select({
      userId: churchDonations.userId,
      totalDonated: churchDonations.totalDonated,
      donationsCount: churchDonations.donationsCount,
      lastDonatedAt: churchDonations.lastDonatedAt,
      name: profiles.nickname,
      clanId: profiles.clanId,
    })
    .from(churchDonations)
    .innerJoin(profiles, eq(churchDonations.userId, profiles.userId))
    .where(sql`${churchDonations.totalDonated} > 0`)
    .orderBy(desc(churchDonations.totalDonated), churchDonations.lastDonatedAt);

  const allClans = await db.select().from(clans);
  const clanMap = new Map(allClans.map((c) => [c.id, c]));

  const byUserId = new Map<number, ChurchDevotionSummary>();
  const entries: ChurchDevoteeEntry[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rank = i + 1;
    const totalDonated = Number(r.totalDonated);
    const basePerHour = computeChurchBasePerHour(totalDonated);
    const rankBonusPerHour = computeChurchRankBonusPerHour(rank, totalDonated);
    const totalPerHour = Number((basePerHour + rankBonusPerHour).toFixed(2));
    const title = getChurchRankTitle(rank, totalDonated);
    const c = r.clanId ? clanMap.get(r.clanId) : undefined;

    byUserId.set(r.userId, {
      rank,
      userId: r.userId,
      totalDonated,
      donationsCount: r.donationsCount,
      basePerHour,
      rankBonusPerHour,
      totalPerHour,
      title,
      lastDonatedAt: r.lastDonatedAt,
    });

    entries.push({
      rank,
      userId: r.userId,
      name: r.name,
      clanSlug: c?.slug ?? null,
      clanColor: c?.color ?? null,
      totalDonated,
      donationsCount: r.donationsCount,
      basePerHour,
      rankBonusPerHour,
      totalPerHour,
      title,
      lastDonatedAt: r.lastDonatedAt.toISOString(),
    });
  }

  return { byUserId, entries };
}

let jerezChurchTableReady = false;
export async function ensureJerezChurchTable(): Promise<void> {
  if (jerezChurchTableReady || !process.env['SQL_HOST']) return;
  try {
    const checkRes = await db.execute(
      sql`SELECT to_regclass('public.jerez_church_donations') AS tbl`,
    );
    const rows = (checkRes as unknown as { rows?: Array<{ tbl?: string | null }> }).rows;
    jerezChurchTableReady = Boolean(rows && rows[0]?.tbl);
  } catch {
    // Allow retry on transient errors
    jerezChurchTableReady = false;
  }
}

export async function computeJerezChurchDevotion(): Promise<{
  byUserId: Map<number, ChurchDevotionSummary>;
  entries: ChurchDevoteeEntry[];
}> {
  try {
    await ensureJerezChurchTable();
    const rows = await db
      .select({
        userId: jerezChurchDonations.userId,
        totalDonated: jerezChurchDonations.totalDonated,
        donationsCount: jerezChurchDonations.donationsCount,
        lastDonatedAt: jerezChurchDonations.lastDonatedAt,
        name: profiles.nickname,
        clanId: profiles.clanId,
      })
      .from(jerezChurchDonations)
      .innerJoin(profiles, eq(jerezChurchDonations.userId, profiles.userId))
      .where(sql`${jerezChurchDonations.totalDonated} > 0`)
      .orderBy(desc(jerezChurchDonations.totalDonated), jerezChurchDonations.lastDonatedAt);

    const allClans = await db.select().from(clans);
    const clanMap = new Map(allClans.map((c) => [c.id, c]));

    const byUserId = new Map<number, ChurchDevotionSummary>();
    const entries: ChurchDevoteeEntry[] = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rank = i + 1;
      const totalDonated = Number(r.totalDonated);
      const basePerHour = computeChurchBasePerHour(totalDonated);
      const rankBonusPerHour = computeChurchRankBonusPerHour(rank, totalDonated);
      const totalPerHour = Number((basePerHour + rankBonusPerHour).toFixed(2));
      const title = getChurchRankTitle(rank, totalDonated);
      const c = r.clanId ? clanMap.get(r.clanId) : undefined;

      byUserId.set(r.userId, {
        rank,
        userId: r.userId,
        totalDonated,
        donationsCount: r.donationsCount,
        basePerHour,
        rankBonusPerHour,
        totalPerHour,
        title,
        lastDonatedAt: r.lastDonatedAt,
      });

      entries.push({
        rank,
        userId: r.userId,
        name: r.name,
        clanSlug: c?.slug ?? null,
        clanColor: c?.color ?? null,
        totalDonated,
        donationsCount: r.donationsCount,
        basePerHour,
        rankBonusPerHour,
        totalPerHour,
        title,
        lastDonatedAt: r.lastDonatedAt.toISOString(),
      });
    }

    return { byUserId, entries };
  } catch (err) {
    console.error('Error computing Jerez church devotion:', err);
    return { byUserId: new Map(), entries: [] };
  }
}

let clanMembershipTableReady = false;
export async function ensureClanMembershipTable(): Promise<void> {
  if (clanMembershipTableReady || !process.env['SQL_HOST']) return;
  try {
    const checkRes = await db.execute(
      sql`SELECT to_regclass('public.player_clan_memberships') AS tbl`,
    );
    const rows = (checkRes as unknown as { rows?: Array<{ tbl?: string | null }> }).rows;
    if (!rows || !rows[0]?.tbl) {
      clanMembershipTableReady = false;
      return;
    }
    await db.execute(sql`
      INSERT INTO player_clan_memberships (user_id, clan_id, joined_invested_baseline, total_contributed, joined_at)
      SELECT p.user_id, p.clan_id, COALESCE(c.xp, 0), 0, now()
      FROM profiles p
      JOIN clans c ON c.id = p.clan_id
      WHERE p.clan_id IS NOT NULL
      ON CONFLICT (user_id) DO NOTHING
    `);
    clanMembershipTableReady = true;
  } catch (err) {
    console.warn('[Clans] ensureClanMembershipTable error:', err);
    clanMembershipTableReady = false;
  }
}

export async function getClanDonatedToday(userId: number): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(abs(${transactions.amount})), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'clan_invest'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

export async function fetchPlayerClanMembershipInfo(
  userId: number,
  userClan: ClanInfo | null,
): Promise<ClanMembershipInfo | null> {
  if (!userClan) return null;
  await ensureClanMembershipTable();
  const [row] = await db
    .select()
    .from(playerClanMemberships)
    .where(eq(playerClanMemberships.userId, userId))
    .limit(1);

  const baseline = row && row.clanId === userClan.id ? Number(row.joinedInvestedBaseline ?? 0) : userClan.investedGzc;
  const personal = computeClanMemberIncomeBreakdown({
    memberCount: userClan.memberCount,
    clanTotalInvestedGzc: userClan.investedGzc,
    joinInvestedBaseline: baseline,
  });
  const donatedToday = await getClanDonatedToday(userId);

  return {
    clanId: userClan.id,
    joinedInvestedBaseline: personal.joinInvestedBaseline,
    eligibleInvestedGzc: personal.eligibleInvestedGzc,
    personalMemberIncomePerHour: personal.memberIncomePerHour,
    personalInvestmentIncomePerHour: personal.investmentIncomePerHour,
    personalTotalIncomePerHour: personal.totalIncomePerHour,
    totalContributed: Number(row?.totalContributed ?? 0),
    donatedToday,
    dailyCap: CLAN_DAILY_CAP,
    step: CLAN_DONATION_STEP,
    minDonation: CLAN_CONTRIBUTION_MIN_GZC,
    maxSingleDonation: CLAN_CONTRIBUTION_MAX_GZC,
    leaveFeeGzc: CLAN_LEAVE_FEE_GZC,
    joinedAt: (row?.joinedAt ?? new Date()).toISOString(),
  };
}

export async function computeWalletInfo(
  userId: number,
  userClan: ClanInfo | null,
  clanMembership?: ClanMembershipInfo | null,
): Promise<WalletInfo> {
  const [wallet] = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  if (!wallet) {
    throw new Error('Cartera no encontrada.');
  }

  const ownedProps = await db
    .select()
    .from(properties)
    .where(eq(properties.ownerUserId, userId));

  const propertiesIncomePerHour = ownedProps.reduce(
    (sum, p) => sum + effectivePropertyIncome(p),
    0,
  );

  const ownedPassives = await db
    .select({
      qty: playerPassiveItems.quantity,
      incomePerHour: passiveItems.incomePerHour,
    })
    .from(playerPassiveItems)
    .innerJoin(passiveItems, eq(playerPassiveItems.itemId, passiveItems.id))
    .where(eq(playerPassiveItems.userId, userId));

  const ownedBoutiqueRows = await db
    .select({ id: shopItems.id })
    .from(inventory)
    .innerJoin(shopItems, eq(inventory.shopItemId, shopItems.id))
    .where(and(eq(inventory.userId, userId), eq(shopItems.category, 'boutique')));
  const boutiqueIncomePerHour = ownedBoutiqueRows.length * BOUTIQUE_ITEM_INCOME_PER_HOUR;

  const passiveItemsIncomePerHour =
    ownedPassives.reduce((sum, row) => sum + row.qty * row.incomePerHour, 0) +
    boutiqueIncomePerHour;

  // Add passive income from Clan Chest cosmetics
  const ownedCosmetics = await db
    .select()
    .from(playerClanCosmetics)
    .where(eq(playerClanCosmetics.userId, userId));
  const cosmeticLookup = new Map(CLAN_COSMETICS_TABLE.map((c) => [c.slug, c]));
  const clanCosmeticsIncomePerHour = ownedCosmetics.reduce((sum, row) => {
    const resolvedSlug = LEGACY_CLAN_COSMETIC_REDIRECT[row.itemSlug] ?? row.itemSlug;
    const def = cosmeticLookup.get(resolvedSlug);
    return sum + (def ? def.incomePerHour * row.quantity : 0);
  }, 0);

  // Add passive income from La Parroquia de San Jorge devotion (not multiplied by clan/events)
  const [{ byUserId: churchMap }, { byUserId: jerezChurchMap }] = await Promise.all([
    computeAllChurchDevotion(),
    computeJerezChurchDevotion(),
  ]);
  const myChurch = churchMap.get(userId);
  const myJerezChurch = jerezChurchMap.get(userId);
  const churchIncomePerHour = (myChurch?.totalPerHour ?? 0) + (myJerezChurch?.totalPerHour ?? 0);
  const churchTotalDonated = myChurch?.totalDonated ?? 0;
  const churchRank = myChurch?.rank ?? null;

  // Check active passive_income events
  const activeEvents = await db
    .select()
    .from(events)
    .where(and(eq(events.active, true), eq(events.bonusType, 'passive_income')));
  const eventPassivePct = activeEvents.reduce((acc, ev) => acc + ev.bonusPct, 0);

  const clanIncomeBonusPct = 0;
  let clanPassiveIncomePerHour = 0;
  if (userClan) {
    const resolvedMembership =
      clanMembership !== undefined
        ? clanMembership
        : await fetchPlayerClanMembershipInfo(userId, userClan);
    clanPassiveIncomePerHour = resolvedMembership?.personalTotalIncomePerHour ?? 0;
  }

  const propsEffective =
    propertiesIncomePerHour * ((wallet.incomeMultiplierPct + clanIncomeBonusPct) / 100);
  const passivesEffective =
    (passiveItemsIncomePerHour + clanCosmeticsIncomePerHour) * ((100 + eventPassivePct) / 100);
  const rawTotalPerHour =
    propsEffective + passivesEffective + clanPassiveIncomePerHour + churchIncomePerHour;
  const effectiveTotalIncomePerHour = Number(rawTotalPerHour.toFixed(2));

  const nowMs = Date.now();
  const lastMs = wallet.lastIncomeCollectedAt.getTime();
  const rawElapsedHours = Math.max(0, (nowMs - lastMs) / 3600000);
  const elapsedHours = Math.min(wallet.incomeCapHours, rawElapsedHours);
  const pendingIncome = Math.floor(elapsedHours * rawTotalPerHour);

  return {
    balance: wallet.balance,
    vaultBalance: Number(wallet.vaultBalance ?? 0),
    lastIncomeCollectedAt: wallet.lastIncomeCollectedAt.toISOString(),
    incomeCapHours: wallet.incomeCapHours,
    incomeMultiplierPct: wallet.incomeMultiplierPct,
    missionBonusPct: wallet.missionBonusPct,
    totalEarned: wallet.totalEarned,
    totalSpent: wallet.totalSpent,
    propertiesIncomePerHour,
    passiveItemsIncomePerHour,
    clanCosmeticsIncomePerHour,
    clanPassiveIncomePerHour,
    churchIncomePerHour,
    churchTotalDonated,
    churchRank,
    clanIncomeBonusPct,
    effectiveTotalIncomePerHour,
    pendingIncome,
    elapsedHours: Number(elapsedHours.toFixed(2)),
  };
}

export async function fetchEnrichedProperties(
  cfg: GameConfig,
  userClan: ClanInfo | null,
): Promise<PropertyInfo[]> {
  const rows = await db
    .select({
      prop: properties,
      ownerName: profiles.nickname,
      ownerClanId: profiles.clanId,
    })
    .from(properties)
    .leftJoin(profiles, eq(properties.ownerUserId, profiles.userId))
    .orderBy(properties.basePrice);

  const allClans = await db.select().from(clans);
  const clanMap = new Map(allClans.map((c) => [c.id, c]));
  const discountPct = 0;

  return rows.map(({ prop, ownerName, ownerClanId }) => {
    const ownerClan = ownerClanId ? clanMap.get(ownerClanId) : undefined;
    const isLivestockParcel = prop.slug.startsWith('ganaderia-parcela-');
    const resolvedBasePrice = isLivestockParcel ? LIVESTOCK_PARCEL_PRICE : prop.basePrice;
    const inflated = isLivestockParcel
      ? LIVESTOCK_PARCEL_PRICE
      : Math.round(prop.basePrice * cfg.inflationMultiplier);
    const effectivePrice = isLivestockParcel
      ? LIVESTOCK_PARCEL_PRICE
      : Math.round(inflated * (1 - discountPct / 100));
    const currentIncomePerHour = effectivePropertyIncome(prop);
    const maxLevel = getPropertyMaxLevel(prop);
    const upgradeCost =
      prop.level < maxLevel ? propertyUpgradeCost(inflated, prop.level) : null;

    return {
      id: prop.id,
      slug: prop.slug,
      name: formatLivestockParcelName(prop.slug, prop.name, ownerName ?? null),
      zone: prop.zone,
      description: prop.description,
      humorTag: prop.humorTag,
      category: prop.category,
      basePrice: resolvedBasePrice,
      effectivePrice,
      baseIncomePerHour: prop.baseIncomePerHour,
      currentIncomePerHour,
      upgradeCost,
      prestigeReward: prop.prestigeReward,
      unlockLevel: prop.unlockLevel,
      mapX: prop.mapX,
      mapY: prop.mapY,
      width: prop.width,
      height: prop.height,
      imageKey: prop.imageKey,
      ownerUserId: prop.ownerUserId,
      ownerName: ownerName ?? null,
      ownerClanSlug: ownerClan?.slug ?? null,
      ownerClanColor: ownerClan?.color ?? null,
      level: prop.level,
      totalInvested: prop.totalInvested,
    };
  });
}

export async function fetchEnrichedPassiveItems(
  userId: number,
  cfg: GameConfig,
  userClan: ClanInfo | null,
): Promise<PassiveItemInfo[]> {
  const catalog = await db.select().from(passiveItems).orderBy(passiveItems.price);
  const owned = await db
    .select()
    .from(playerPassiveItems)
    .where(eq(playerPassiveItems.userId, userId));
  const qtyMap = new Map(owned.map((o) => [o.itemId, o.quantity]));
  const discountPct = 0;

  return catalog.map((item) => {
    const effectivePrice = Math.round(
      item.price * cfg.inflationMultiplier * (1 - discountPct / 100),
    );
    return {
      id: item.id,
      slug: item.slug,
      name: item.name,
      description: item.description,
      humorTag: item.humorTag,
      category: item.category,
      price: item.price,
      effectivePrice,
      incomePerHour: item.incomePerHour,
      maxOwned: item.maxOwned,
      ownedQty: qtyMap.get(item.id) ?? 0,
      prestigeBonus: item.prestigeBonus,
      iconName: item.iconName,
      unlockLevel: item.unlockLevel,
    };
  });
}

export async function fetchEnrichedShopItems(userId: number): Promise<ShopItemInfo[]> {
  const catalog = await db.select().from(shopItems).orderBy(shopItems.category, shopItems.price);
  const owned = await db.select().from(inventory).where(eq(inventory.userId, userId));
  const invMap = new Map(owned.map((o) => [o.shopItemId, o]));

  return catalog.map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    description: s.description,
    category: s.category,
    price: s.price,
    effectType: s.effectType,
    effectValue: s.effectValue,
    iconName: s.iconName,
    clanSlug: s.clanSlug,
    color: s.color,
    owned: invMap.has(s.id),
    equipped: invMap.get(s.id)?.equipped ?? false,
  }));
}

export async function fetchEnrichedMissions(userId: number): Promise<MissionInfo[]> {
  const allMissions = await db
    .select()
    .from(missions)
    .where(eq(missions.active, true))
    .orderBy(missions.period, missions.rewardGzc);
  const progressRows = await db
    .select()
    .from(missionProgress)
    .where(eq(missionProgress.userId, userId));
  const pMap = new Map(progressRows.map((p) => [p.missionId, p]));

  return allMissions.map((m) => {
    const rDate =
      m.period === 'daily' ? todayKey() : m.period === 'weekly' ? weekKey() : 'permanent';
    const row = pMap.get(m.id);
    const valid = row && (m.period === 'legendary' || row.resetDate === rDate);
    return {
      id: m.id,
      slug: m.slug,
      title: m.title,
      description: m.description,
      period: m.period,
      metric: m.metric,
      target: m.target,
      progress: valid ? row.progress : 0,
      completed: valid ? row.completed : false,
      claimed: valid ? row.claimed : false,
      rewardGzc: m.rewardGzc,
      rewardPrestige: m.rewardPrestige,
      rewardTitle: m.rewardTitle,
    };
  });
}

export function pickRandomChestSpot(usedCoords: Set<string>): { x: number; y: number; zone: string } {
  const available = CHEST_SPAWN_SPOTS.filter((s) => !usedCoords.has(`${s.x},${s.y}`));
  const pool = available.length > 0 ? available : CHEST_SPAWN_SPOTS;
  const idx = crypto.randomInt(0, pool.length);
  return pool[idx];
}

export function rollChestLoot(): ChestLootTier {
  const totalWeight = CHEST_LOOT_TABLE.reduce((sum, t) => sum + t.weight, 0);
  let r = crypto.randomInt(0, totalWeight);
  for (const tier of CHEST_LOOT_TABLE) {
    if (r < tier.weight) return tier;
    r -= tier.weight;
  }
  return CHEST_LOOT_TABLE[0];
}

export async function fetchPlayerChests(userId: number): Promise<ChestInfo[]> {
  let rows = await db
    .select()
    .from(playerChests)
    .where(eq(playerChests.userId, userId))
    .orderBy(playerChests.slotIndex);

  if (rows.length < CHEST_COUNT) {
    const existingSlots = new Set(rows.map((r) => r.slotIndex));
    const usedCoords = new Set(rows.map((r) => `${r.mapX},${r.mapY}`));
    const toInsert: {
      userId: number;
      slotIndex: number;
      mapX: number;
      mapY: number;
      zone: string;
    }[] = [];

    for (let slot = 0; slot < CHEST_COUNT; slot++) {
      if (existingSlots.has(slot)) continue;
      const spot = pickRandomChestSpot(usedCoords);
      usedCoords.add(`${spot.x},${spot.y}`);
      toInsert.push({
        userId,
        slotIndex: slot,
        mapX: spot.x,
        mapY: spot.y,
        zone: spot.zone,
      });
    }

    if (toInsert.length > 0) {
      await db
        .insert(playerChests)
        .values(toInsert)
        .onConflictDoNothing({ target: [playerChests.userId, playerChests.slotIndex] });
      rows = await db
        .select()
        .from(playerChests)
        .where(eq(playerChests.userId, userId))
        .orderBy(playerChests.slotIndex);
    }
  }

  const nowMs = Date.now();
  const { start: dailyStart } = getDailyResetWindow(new Date(nowMs));
  const dailyStartMs = dailyStart.getTime();
  return rows.map((r) => {
    const hourly = isHourlyChestSlot(r.slotIndex);
    const available = hourly
      ? !r.respawnAt || r.respawnAt.getTime() <= nowMs
      : !r.openedAt ||
        r.openedAt.getTime() < dailyStartMs ||
        !r.respawnAt ||
        r.respawnAt.getTime() <= nowMs;
    return {
      id: r.id,
      slotIndex: r.slotIndex,
      mapX: r.mapX,
      mapY: r.mapY,
      zone: r.zone,
      available,
      respawnAt: available ? null : r.respawnAt ? r.respawnAt.toISOString() : null,
      lastReward: r.lastReward,
      lastRarity: r.lastRarity,
      kind: hourly ? 'hourly' : 'daily',
      respawnHours: hourly ? HOURLY_CHEST_RESPAWN_HOURS : CHEST_RESPAWN_HOURS,
    };
  });
}

export function rollClanCosmetic(): ClanCosmeticTier {
  const totalWeight = CLAN_COSMETICS_TABLE.reduce((sum, t) => sum + t.weight, 0);
  let r = crypto.randomInt(0, totalWeight);
  for (const tier of CLAN_COSMETICS_TABLE) {
    if (r < tier.weight) return tier;
    r -= tier.weight;
  }
  return CLAN_COSMETICS_TABLE[0];
}

export async function fetchPlayerClanChest(userId: number, usedCoords: Set<string>): Promise<ClanChestInfo> {
  const existing = await db
    .select()
    .from(playerClanChest)
    .where(eq(playerClanChest.userId, userId))
    .limit(1);

  let row = existing[0];
  if (!row) {
    const spot = pickRandomChestSpot(usedCoords);
    const [inserted] = await db
      .insert(playerClanChest)
      .values({
        userId,
        mapX: spot.x,
        mapY: spot.y,
        zone: spot.zone,
      })
      .onConflictDoNothing({ target: playerClanChest.userId })
      .returning();
    if (inserted) {
      row = inserted;
    } else {
      const refetch = await db
        .select()
        .from(playerClanChest)
        .where(eq(playerClanChest.userId, userId))
        .limit(1);
      row = refetch[0];
    }
  }

  const nowMs = Date.now();
  const { start: dailyStart } = getDailyResetWindow(new Date(nowMs));
  const dailyStartMs = dailyStart.getTime();
  const available =
    !row.openedAt ||
    row.openedAt.getTime() < dailyStartMs ||
    !row.respawnAt ||
    row.respawnAt.getTime() <= nowMs;
  return {
    id: row.id,
    mapX: row.mapX,
    mapY: row.mapY,
    zone: row.zone,
    available,
    respawnAt: available ? null : row.respawnAt ? row.respawnAt.toISOString() : null,
    lastItemSlug: row.lastItemSlug,
  };
}

export async function fetchPlayerClanCosmetics(userId: number): Promise<PlayerClanCosmeticInfo[]> {
  const rows = await db
    .select()
    .from(playerClanCosmetics)
    .where(eq(playerClanCosmetics.userId, userId));
  const qtyMap = new Map<string, number>();
  for (const r of rows) {
    const resolvedSlug = LEGACY_CLAN_COSMETIC_REDIRECT[r.itemSlug] ?? r.itemSlug;
    qtyMap.set(resolvedSlug, (qtyMap.get(resolvedSlug) ?? 0) + r.quantity);
  }
  return CLAN_COSMETICS_TABLE.map((c) => ({
    slug: c.slug,
    name: c.name,
    clanSlug: c.clanSlug,
    clanName: c.clanName,
    clanColor: c.clanColor,
    rarity: c.rarity,
    rarityLabel: c.rarityLabel,
    rarityColor: c.rarityColor,
    chanceLabel: c.chanceLabel,
    incomePerHour: c.incomePerHour,
    description: c.description,
    quantity: qtyMap.get(c.slug) ?? 0,
  }));
}

export async function fetchPlatformerProgress(
  userId: number,
): Promise<PlatformerLevelProgressInfo[]> {
  const rows = await db
    .select()
    .from(platformerProgress)
    .where(eq(platformerProgress.userId, userId));
  const byLevel = new Map(rows.map((r) => [r.levelId, r]));
  const now = Date.now();

  return PLATFORMER_LEVELS.map((lvl, idx) => {
    const row = byLevel.get(lvl.id);
    const prevRow = idx === 0 ? null : byLevel.get(PLATFORMER_LEVELS[idx - 1].id);
    const isWorldStart = lvl.id === 1 || lvl.id === 5 || lvl.id === 9;
    const unlocked = isWorldStart || Boolean(prevRow && prevRow.timesCompleted > 0);
    const cooldownMs =
      row?.lastRewardAt ? Math.max(0, row.lastRewardAt.getTime() + 20_000 - now) : 0;
    return {
      levelId: lvl.id,
      unlocked,
      completed: Boolean(row && row.timesCompleted > 0),
      bestCoins: row?.bestCoins ?? 0,
      timesCompleted: row?.timesCompleted ?? 0,
      cooldownSec: Math.ceil(cooldownMs / 1000),
    };
  });
}

export function rollRandomFishCatch(
  rodSlug: string = DEFAULT_FISHING_ROD_SLUG,
  hookSlug: string = DEFAULT_FISHING_HOOK_SLUG,
  options?: { forceMegalodon?: boolean },
): {
  species: FishSpeciesDef;
  weightGrams: number;
  valueGzc: number;
  effectiveDifficulty: EffectiveFishingDifficulty;
  effectiveTier: 1 | 2 | 3 | 4;
  isMegalodon: boolean;
} {
  const rod = FISHING_RODS_BY_SLUG.get(rodSlug) ?? FISHING_RODS[0];
  const hook = FISHING_HOOKS_BY_SLUG.get(hookSlug) ?? FISHING_HOOKS[0];
  const effectiveTier = getEffectiveFishingTier(rod.slug, hook.slug);

  let chosen: FishSpeciesDef;
  let isMegalodon = false;

  if (options?.forceMegalodon) {
    const mega = FISH_SPECIES_BY_SLUG.get(MEGALODON_SLUG);
    if (mega) {
      chosen = mega;
      isMegalodon = true;
    } else {
      chosen = FISH_SPECIES[0];
    }
  } else {
    const probs = FISHING_RARITY_PROBS_BY_TIER[effectiveTier];
    // 1. Roll rarity from the original fish distribution gated by gear tier
    const rarityRoll = crypto.randomInt(0, 100);
    let rarity: FishRarity = 'comun';
    let cursor = 0;
    for (const r of ['legendario', 'epico', 'normal', 'comun'] as FishRarity[]) {
      cursor += probs[r];
      if (rarityRoll < cursor) {
        rarity = r;
        break;
      }
    }

    const pool = FISH_SPECIES.filter((s) => s.rarity === rarity && s.weight > 0);
    const activePool = pool.length > 0 ? pool : FISH_SPECIES.filter((s) => s.rarity === 'comun' && s.weight > 0);
    const totalWeight = activePool.reduce((sum, s) => sum + s.weight, 0);
    let rw = crypto.randomInt(0, Math.max(1, totalWeight));
    chosen = activePool[0];
    for (const s of activePool) {
      if (rw < s.weight) {
        chosen = s;
        break;
      }
      rw -= s.weight;
    }
  }

  // 2. Subtle weight bias toward plumper specimens with better rod + hook
  const span = Math.max(1, chosen.maxGrams - chosen.minGrams);
  const weightBias = Math.min(1.8, Math.max(1.0, rod.weightBias + hook.weightBiasBonus));
  const u = crypto.randomInt(0, 10000) / 10000;
  const biasedRatio = Math.min(1, Math.max(0, Math.pow(u, 1 / weightBias)));
  const weightGrams = Math.round(chosen.minGrams + biasedRatio * span);
  const valueMult = 1 + rod.valueBonusPct / 100;
  const rawValueGzc = Math.max(1, Math.round(chosen.basePrice * (0.88 + biasedRatio * 0.44) * valueMult));
  const valueGzc = isMegalodon ? Math.min(FISH_DAILY_SELL_CAP, rawValueGzc) : rawValueGzc;
  const effectiveDifficulty = computeEffectiveFishingDifficulty(chosen, rod.slug, hook.slug);

  return { species: chosen, weightGrams, valueGzc, effectiveDifficulty, effectiveTier, isMegalodon };
}

export async function fetchPlayerFishingGear(userId: number): Promise<PlayerFishingGearState> {
  const [gearRow] = await db
    .select()
    .from(playerFishingGear)
    .where(eq(playerFishingGear.userId, userId))
    .limit(1);

  const rodRows = await db
    .select()
    .from(playerFishingRods)
    .where(eq(playerFishingRods.userId, userId));

  const hookRows = await db
    .select()
    .from(playerFishingHooks)
    .where(eq(playerFishingHooks.userId, userId));

  const rodMap = new Map(rodRows.map((r) => [r.rodSlug, r]));
  const hookMap = new Map(hookRows.map((h) => [h.hookSlug, h]));

  const rods: PlayerFishingRodState[] = FISHING_RODS.map((def) => {
    if (def.maxDurability === 0) {
      return { slug: def.slug, usesLeft: -1, maxDurability: 0 };
    }
    const row = rodMap.get(def.slug);
    return {
      slug: def.slug,
      usesLeft: Math.max(0, row?.usesLeft ?? 0),
      maxDurability: def.maxDurability,
    };
  });

  const hooks: PlayerFishingHookState[] = FISHING_HOOKS.map((def) => {
    if (def.packSize === 0) {
      return { slug: def.slug, quantity: -1 };
    }
    const row = hookMap.get(def.slug);
    return {
      slug: def.slug,
      quantity: Math.max(0, row?.quantity ?? 0),
    };
  });

  let equippedRodSlug = gearRow?.equippedRodSlug ?? DEFAULT_FISHING_ROD_SLUG;
  let equippedHookSlug = gearRow?.equippedHookSlug ?? DEFAULT_FISHING_HOOK_SLUG;

  const rodState = rods.find((r) => r.slug === equippedRodSlug);
  if (!rodState || (rodState.usesLeft !== -1 && rodState.usesLeft <= 0)) {
    equippedRodSlug = DEFAULT_FISHING_ROD_SLUG;
  }
  const hookState = hooks.find((h) => h.slug === equippedHookSlug);
  if (!hookState || (hookState.quantity !== -1 && hookState.quantity <= 0)) {
    equippedHookSlug = DEFAULT_FISHING_HOOK_SLUG;
  }

  const castsSinceLegendary = Math.max(0, gearRow?.castsSinceLegendary ?? 0);

  return {
    equippedRodSlug,
    equippedHookSlug,
    effectiveTier: getEffectiveFishingTier(equippedRodSlug, equippedHookSlug),
    castsSinceLegendary,
    megalodonReady: castsSinceLegendary >= MEGALODON_PITY_THRESHOLD,
    rods,
    hooks,
  };
}

export async function fetchPlayerFishInventory(userId: number): Promise<PlayerFishEntry[]> {
  const rows = await db
    .select()
    .from(playerFish)
    .where(eq(playerFish.userId, userId));
  return rows
    .filter((r) => r.quantity > 0)
    .map((r) => ({
      speciesSlug: r.speciesSlug,
      quantity: r.quantity,
      bestWeightGrams: r.bestWeightGrams,
      totalValueGzc: Number(r.totalValueGzc ?? 0),
    }));
}

export async function fetchPlayerHuntInventory(userId: number): Promise<PlayerHuntEntry[]> {
  const rows = await db
    .select()
    .from(playerHunt)
    .where(eq(playerHunt.userId, userId));
  return rows
    .filter((r) => r.quantity > 0)
    .map((r) => ({
      speciesSlug: r.speciesSlug,
      quantity: r.quantity,
      bestWeightGrams: r.bestWeightGrams,
      totalValueGzc: Number(r.totalValueGzc ?? 0),
    }));
}

export async function fetchPlayerHuntingGear(userId: number): Promise<PlayerHuntingGearState> {
  let [gearRow] = await db
    .select()
    .from(playerHuntingGear)
    .where(eq(playerHuntingGear.userId, userId))
    .limit(1);

  if (!gearRow) {
    const [inserted] = await db
      .insert(playerHuntingGear)
      .values({
        userId,
        equippedShotgunSlug: DEFAULT_HUNTING_SHOTGUN_SLUG,
        ammo: HUNTING_AMMO_STARTER_QTY,
        updatedAt: new Date(),
      })
      .onConflictDoNothing()
      .returning();
    gearRow =
      inserted ??
      (
        await db
          .select()
          .from(playerHuntingGear)
          .where(eq(playerHuntingGear.userId, userId))
          .limit(1)
      )[0];
  }

  const ownedRows = await db
    .select()
    .from(playerHuntingShotguns)
    .where(eq(playerHuntingShotguns.userId, userId));

  const rowMap = new Map(ownedRows.map((r) => [r.shotgunSlug, r]));
  const shotguns: PlayerHuntingShotgunState[] = HUNTING_SHOTGUNS.map((def) => {
    if (def.maxDurability === 0) {
      return { slug: def.slug, usesLeft: -1, maxDurability: 0 };
    }
    const row = rowMap.get(def.slug);
    return {
      slug: def.slug,
      usesLeft: Math.max(0, row?.usesLeft ?? 0),
      maxDurability: def.maxDurability,
    };
  });

  const usableSet = new Set<string>(
    shotguns.filter((s) => s.usesLeft === -1 || s.usesLeft > 0).map((s) => s.slug),
  );

  let equippedShotgunSlug = gearRow?.equippedShotgunSlug ?? DEFAULT_HUNTING_SHOTGUN_SLUG;
  if (!usableSet.has(equippedShotgunSlug)) {
    equippedShotgunSlug = DEFAULT_HUNTING_SHOTGUN_SLUG;
  }
  const shotgunDef =
    HUNTING_SHOTGUNS_BY_SLUG.get(equippedShotgunSlug) ?? HUNTING_SHOTGUNS[0];

  return {
    equippedShotgunSlug: shotgunDef.slug,
    capacity: shotgunDef.capacity,
    ammo: Math.max(0, gearRow?.ammo ?? HUNTING_AMMO_STARTER_QTY),
    ownedShotgunSlugs: [...usableSet],
    shotguns,
  };
}

export async function fetchPlayerGrowPots(userId: number) {
  let rows = await db
    .select()
    .from(playerGrowPots)
    .where(eq(playerGrowPots.userId, userId));

  const existingSlots = new Set(rows.map((r) => r.slotIndex));
  const missing: { userId: number; slotIndex: number; stage: string; progressMs: number; waterLevelPct: number }[] = [];
  for (let i = 0; i < GROW_POT_COUNT; i++) {
    if (!existingSlots.has(i)) {
      missing.push({ userId, slotIndex: i, stage: 'empty', progressMs: 0, waterLevelPct: 0 });
    }
  }
  if (missing.length > 0) {
    await db
      .insert(playerGrowPots)
      .values(missing)
      .onConflictDoNothing();
    rows = await db
      .select()
      .from(playerGrowPots)
      .where(eq(playerGrowPots.userId, userId));
  }

  const now = new Date();
  const nowMs = now.getTime();
  const sorted = rows.sort((a, b) => a.slotIndex - b.slotIndex);
  const infos = [];

  for (const row of sorted) {
    const computed = computeAdvancedPotState(row, nowMs);
    if (computed.changed) {
      await db
        .update(playerGrowPots)
        .set({
          progressMs: computed.nextProgressMs,
          waterLevelPct: computed.nextWaterPct,
          lastComputedAt: now,
          stage: computed.info.stage === 'empty' ? 'empty' : 'growing',
          updatedAt: now,
        })
        .where(eq(playerGrowPots.id, row.id));
    }
    infos.push(computed.info);
  }

  return infos;
}

export async function fetchPlayerCars(userId: number): Promise<PlayerCarInfo[]> {
  const rows = await db
    .select()
    .from(playerCars)
    .where(eq(playerCars.userId, userId));

  return rows
    .sort((a, b) => a.purchasedAt.getTime() - b.purchasedAt.getTime())
    .map((r) => ({
      id: r.id,
      userId: r.userId,
      modelSlug: r.modelSlug,
      paintColor: r.paintColor,
      wheelStyle: r.wheelStyle as CarWheelStyle,
      rimColor: r.rimColor,
      spoilerLevel: r.spoilerLevel,
      neonColor: r.neonColor ?? null,
      tintLevel: r.tintLevel,
      engineLevel: r.engineLevel,
      suspensionLevel: r.suspensionLevel,
      exhaustLevel: r.exhaustLevel,
      conditionPct: Math.max(0, Math.min(100, Number(r.conditionPct ?? 100))),
      fuelPct: Math.max(0, Math.min(100, Number(r.fuelPct ?? 100))),
      isActive: r.isActive,
      purchasedAt: r.purchasedAt.toISOString(),
    }));
}

export async function getBootstrapState(
  uid: string,
  email: string,
  displayName?: string,
): Promise<BootstrapResponse> {
  const user = await getOrCreateUserAccount(uid, email, displayName);
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, user.id))
    .limit(1);

  const cfg = await getGameConfig();
  const allClans = await fetchEnrichedClans();
  const userClan = allClans.find((c) => c.id === profile.clanId) ?? null;
  const clanMembership = await fetchPlayerClanMembershipInfo(user.id, userClan);
  const wallet = await computeWalletInfo(user.id, userClan, clanMembership);
  const props = await fetchEnrichedProperties(cfg, userClan);
  const passives = await fetchEnrichedPassiveItems(user.id, cfg, userClan);
  const shop = await fetchEnrichedShopItems(user.id);
  const miss = await fetchEnrichedMissions(user.id);
  const chests = await fetchPlayerChests(user.id);
  const usedCoords = new Set(chests.map((c) => `${c.mapX},${c.mapY}`));
  const clanChest = await fetchPlayerClanChest(user.id, usedCoords);
  const clanCosmetics = await fetchPlayerClanCosmetics(user.id);
  const fishInventory = await fetchPlayerFishInventory(user.id);
  const fishingGear = await fetchPlayerFishingGear(user.id);
  const huntInventory = await fetchPlayerHuntInventory(user.id);
  const huntingGear = await fetchPlayerHuntingGear(user.id);
  const growPots = await fetchPlayerGrowPots(user.id);
  const cars = await fetchPlayerCars(user.id);
  const platProgress = await fetchPlatformerProgress(user.id);
  const evRows = await db.select().from(events).where(eq(events.active, true));

  let visitedZones: string[] = ['alameda'];
  try {
    visitedZones = JSON.parse(profile.visitedZones);
  } catch {
    visitedZones = ['alameda'];
  }

  const { start: dailyStart } = getDailyResetWindow();
  const dailyAvailable =
    !profile.lastDailyClaimAt ||
    profile.lastDailyClaimAt.getTime() < dailyStart.getTime();

  return {
    user: {
      id: user.id,
      uid: user.uid,
      email: user.email,
      isAdmin: isAuriAdminEmail(user.email),
      isSuspended: user.isSuspended,
    },
    profile: {
      id: profile.id,
      userId: profile.userId,
      username: profile.username,
      nickname: profile.nickname,
      avatarStyle: profile.avatarStyle,
      shirtColor: profile.shirtColor,
      hatStyle: profile.hatStyle,
      accessory: profile.accessory,
      favoriteColor: profile.favoriteColor,
      clanId: profile.clanId,
      level: profile.level,
      xp: profile.xp,
      prestige: profile.prestige,
      title: profile.title,
      posX: profile.posX,
      posY: profile.posY,
      roomCode: profile.roomCode,
      totalBetsWon: profile.totalBetsWon,
      totalBetsPlayed: profile.totalBetsPlayed,
      tournamentsWon: profile.tournamentsWon,
      propertiesBoughtCount: profile.propertiesBoughtCount,
      visitedZones,
      onboardingDone: profile.onboardingDone,
      ammo: profile.ammo ?? 75,
      safehousePropertyId: profile.safehousePropertyId ?? null,
      pollenGrams: profile.pollenGrams ?? 0,
      lastDailyClaimAt: profile.lastDailyClaimAt ? profile.lastDailyClaimAt.toISOString() : null,
    },
    wallet,
    clan: userClan,
    clanMembership,
    clans: allClans,
    properties: props,
    passiveItems: passives,
    shopItems: shop,
    missions: miss,
    events: evRows.map((ev) => ({
      id: ev.id,
      slug: ev.slug,
      name: ev.name,
      description: ev.description,
      humorQuote: ev.humorQuote,
      zone: ev.zone,
      bonusType: ev.bonusType,
      bonusPct: ev.bonusPct,
      startsAt: ev.startsAt.toISOString(),
      endsAt: ev.endsAt.toISOString(),
      active: ev.active,
    })),
    chests,
    clanChest,
    clanCosmetics,
    fishInventory,
    fishingGear,
    huntInventory,
    huntingGear,
    growPots,
    cars,
    platformerProgress: platProgress,
    gameConfig: cfg,
    humorQuotes: HUMOR_QUOTES,
    dailyAvailable,
  };
}

// Server-authoritative Casino / Salón de Juegos CSPRNG engine
export function resolveSalonGame(
  gameType: string,
  betAmount: number,
  choice: string,
  cfg: GameConfig,
): { won: boolean; multiplierPct: number; payout: number; resultText: string; detail: Record<string, unknown> } {
  const redNumbers = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

  if (gameType === 'ruleta') {
    // Always enforce European 0 pocket house edge (37 slots)
    const rolled = crypto.randomInt(0, 37);
    const color = rolled === 0 ? 'verde' : redNumbers.has(rolled) ? 'rojo' : 'negro';
    let won = false;
    let multPct = 0;

    if (choice === 'rojo' || choice === 'negro') {
      won = color === choice;
      multPct = won ? 200 : 0;
    } else if (choice === 'par') {
      won = rolled !== 0 && rolled % 2 === 0;
      multPct = won ? 200 : 0;
    } else if (choice === 'impar') {
      won = rolled % 2 === 1;
      multPct = won ? 200 : 0;
    } else if (choice === 'verde') {
      won = rolled === 0;
      multPct = won ? 1800 : 0;
    } else {
      const targetNum = Number(choice);
      if (Number.isInteger(targetNum) && targetNum >= 0 && targetNum <= 36) {
        won = rolled === targetNum;
        multPct = won ? 1800 : 0;
      }
    }

    const payout = won ? Math.floor((betAmount * multPct) / 100) : 0;
    return {
      won,
      multiplierPct: multPct,
      payout,
      resultText: `Salió el ${rolled} (${color.toUpperCase()})`,
      detail: { rolled, color },
    };
  }

  if (gameType === 'moneda') {
    const flip = crypto.randomInt(0, 2) === 0 ? 'cara' : 'cruz';
    const won = flip === choice;
    // 50% hit * 1.8x = 90% RTP (10% house edge)
    const multPct = won ? 180 : 0;
    const payout = won ? Math.floor((betAmount * multPct) / 100) : 0;
    return {
      won,
      multiplierPct: multPct,
      payout,
      resultText: `La moneda cayó en ${flip.toUpperCase()}`,
      detail: { flip },
    };
  }

  if (gameType === 'tombola') {
    const roll = crypto.randomInt(0, 1000);
    // Hard/risky odds: 62% loss (0x), 17% 0.5x, 10% 1x, 6.5% 2x, 2.8% 5x, 1.2% 10x, 0.4% 25x, 0.1% 50x
    // Exact RTP = 72.5% (27.5% house edge; previously was 154% RTP exploit!)
    let multPct = 0;
    let label = 'Sin premio';
    if (roll >= 999) {
      multPct = 5000;
      label = 'Premio Legendario del Castillo (50x)';
    } else if (roll >= 995) {
      multPct = 2500;
      label = 'Premio Gordo de la Plaza (25x)';
    } else if (roll >= 983) {
      multPct = 1000;
      label = 'Jamón de oro ficticio (10x)';
    } else if (roll >= 955) {
      multPct = 500;
      label = 'Cesta de feria (5x)';
    } else if (roll >= 890) {
      multPct = 200;
      label = 'Doble GazulCoin (2x)';
    } else if (roll >= 790) {
      multPct = 100;
      label = 'Reintegro (1x)';
    } else if (roll >= 620) {
      multPct = 50;
      label = 'Pedrea (0,5x)';
    }
    const payout = Math.floor((betAmount * multPct) / 100);
    return {
      won: payout > betAmount,
      multiplierPct: multPct,
      payout,
      resultText: label,
      detail: { label, mult: multPct / 100 },
    };
  }

  if (gameType === 'dados') {
    const p1 = crypto.randomInt(1, 7);
    const p2 = crypto.randomInt(1, 7);
    const b1 = crypto.randomInt(1, 7);
    const b2 = crypto.randomInt(1, 7);
    const pSum = p1 + p2;
    const bSum = b1 + b2;

    let won = false;
    let multPct = 0;
    let text = `Tus dados: ${p1}+${p2}=${pSum} · Banca: ${b1}+${b2}=${bSum}`;

    if (choice === 'siete') {
      won = pSum === 7;
      multPct = won ? 450 : 0;
      text = `Sacaste ${p1}+${p2}=${pSum} (${won ? '¡SIETE!' : 'no es 7'})`;
    } else if (choice === 'dobles') {
      won = p1 === p2;
      multPct = won ? 500 : 0;
      text = `Sacaste ${p1} y ${p2} (${won ? '¡DOBLES!' : 'distintos'})`;
    } else {
      // Bank wins ties -> (575 * 2) / 1296 = 88.73% RTP (11.27% house edge)
      if (pSum > bSum) {
        won = true;
        multPct = 200;
      } else if (pSum === bSum) {
        text = `Empate (${p1}+${p2}=${pSum} vs ${b1}+${b2}=${bSum}) — gana la banca`;
      }
    }
    const payout = Math.floor((betAmount * multPct) / 100);
    return {
      won,
      multiplierPct: multPct,
      payout,
      resultText: text,
      detail: { playerDice: [p1, p2], bankDice: [b1, b2], pSum, bSum },
    };
  }

  if (gameType === 'galgos') {
    const dogs = [
      { id: '1', name: 'Relámpago', weight: 30, multPct: 260 },
      { id: '2', name: 'Levante', weight: 25, multPct: 320 },
      { id: '3', name: 'Aceituna', weight: 20, multPct: 400 },
      { id: '4', name: 'Gazulillo', weight: 15, multPct: 520 },
      { id: '5', name: 'Alcornoque', weight: 10, multPct: 750 },
    ];
    const totalW = dogs.reduce((s, d) => s + d.weight, 0);
    let r = crypto.randomInt(0, totalW);
    let winner = dogs[0];
    for (const d of dogs) {
      if (r < d.weight) {
        winner = d;
        break;
      }
      r -= d.weight;
    }
    const won = winner.id === choice;
    const multPct = won ? winner.multPct : 0;
    const payout = won ? Math.floor((betAmount * multPct) / 100) : 0;
    return {
      won,
      multiplierPct: multPct,
      payout,
      resultText: `Ganó #${winner.id} ${winner.name}`,
      detail: { winnerId: winner.id, winnerName: winner.name },
    };
  }

  if (gameType === 'rasca') {
    const roll = crypto.randomInt(0, 1000);
    // Hard/risky odds: 62% loss (0x), 17% 1x, 10.5% 1.5x, 6.5% 2.5x, 3.2% 5x, 0.8% 15x
    // Exact RTP = 77.0% (23.0% house edge; previously was 115.5% RTP exploit!)
    let multPct = 0;
    let symbols = ['🪨', '🌵', '🪨'];
    if (roll >= 992) {
      multPct = 1500;
      symbols = ['🏰', '🏰', '🏰'];
    } else if (roll >= 960) {
      multPct = 500;
      symbols = ['👑', '👑', '👑'];
    } else if (roll >= 895) {
      multPct = 250;
      symbols = ['🪙', '🪙', '🪙'];
    } else if (roll >= 790) {
      multPct = 150;
      symbols = ['🍊', '🍊', '🍊'];
    } else if (roll >= 620) {
      multPct = 100;
      symbols = ['🌿', '🌿', '🌿'];
    }
    const payout = Math.floor((betAmount * multPct) / 100);
    return {
      won: payout > betAmount,
      multiplierPct: multPct,
      payout,
      resultText: `Rasca: ${symbols.join(' ')} (${multPct / 100}x)`,
      detail: { symbols },
    };
  }

  // Póquer Gazuleño (simple 5-card draw evaluation against table)
  const suits = ['♠', '♥', '♦', '♣'];
  const ranks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const deck: { r: number; s: string }[] = [];
  for (const s of suits) {
    for (const r of ranks) deck.push({ r, s });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  const hand = deck.slice(0, 5);
  const rankCounts = new Map<number, number>();
  for (const c of hand) rankCounts.set(c.r, (rankCounts.get(c.r) ?? 0) + 1);
  const counts = [...rankCounts.values()].sort((a, b) => b - a);
  const isFlush = hand.every((c) => c.s === hand[0].s);
  const sortedR = [...hand].map((c) => c.r).sort((a, b) => a - b);
  const isStraight = sortedR.every((v, idx) => idx === 0 || v === sortedR[idx - 1] + 1);

  let multPct = 0;
  let handName = 'Carta alta';
  if (isFlush && isStraight) {
    multPct = 2000;
    handName = 'Escalera de color';
  } else if (counts[0] === 4) {
    multPct = 1200;
    handName = 'Póquer';
  } else if (counts[0] === 3 && counts[1] === 2) {
    multPct = 700;
    handName = 'Full';
  } else if (isFlush) {
    multPct = 500;
    handName = 'Color';
  } else if (isStraight) {
    multPct = 400;
    handName = 'Escalera';
  } else if (counts[0] === 3) {
    multPct = 300;
    handName = 'Trío';
  } else if (counts[0] === 2 && counts[1] === 2) {
    multPct = 200;
    handName = 'Doble pareja';
  } else if (counts[0] === 2 && [...rankCounts.entries()].some(([r, cnt]) => cnt === 2 && r >= 11)) {
    multPct = 120;
    handName = 'Pareja alta (J+)';
  }
  const labelMap: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const cardsText = hand.map((c) => `${labelMap[c.r] ?? c.r}${c.s}`);
  const payout = Math.floor((betAmount * multPct) / 100);
  return {
    won: payout > betAmount,
    multiplierPct: multPct,
    payout,
    resultText: `${handName}: ${cardsText.join(' ')}`,
    detail: { handName, cards: cardsText },
  };
}

export async function sanitizeClampPosition(posX: number, posY: number) {
  const safeX = Number.isFinite(posX) ? posX : 930;
  const safeY = Number.isFinite(posY) ? posY : 620;
  const bounds = getWorldBounds(WORLD_SYNC_PADDING);
  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, Math.round(safeX))),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, Math.round(safeY))),
  };
}

let livestockTableReady = false;
export async function ensureLivestockFarmsTable(): Promise<void> {
  if (livestockTableReady || !process.env['SQL_HOST']) return;
  try {
    const checkRes = await db.execute(
      sql`SELECT to_regclass('public.livestock_farms') AS tbl`,
    );
    const rows = (checkRes as unknown as { rows?: Array<{ tbl?: string | null }> }).rows;
    livestockTableReady = Boolean(rows && rows[0]?.tbl);
  } catch {
    livestockTableReady = false;
  }
}

export async function loadAndAdvanceLivestockFarm(
  propertyId: number,
  propertyLevel: number,
  ownerUserId: number | null,
  executor: Pick<typeof db, 'select' | 'insert' | 'update'> = db,
): Promise<LivestockFarmState> {
  await ensureLivestockFarmsTable();
  const nowMs = Date.now();
  const [existing] = await executor
    .select()
    .from(livestockFarms)
    .where(eq(livestockFarms.propertyId, propertyId))
    .limit(1);

  if (!existing) {
    const initial = createInitialLivestockFarmState(nowMs);
    await executor
      .insert(livestockFarms)
      .values({
        propertyId,
        ownerUserId,
        stateJson: JSON.stringify(initial),
        totalRevenueGzc: 0,
        totalExpensesGzc: 0,
        lastTickAt: new Date(nowMs),
        updatedAt: new Date(nowMs),
      })
      .onConflictDoNothing();
    return initial;
  }

  let parsedRaw: unknown = null;
  try {
    parsedRaw = JSON.parse(existing.stateJson);
  } catch {
    parsedRaw = null;
  }
  const normalized = normalizeLivestockFarmState(parsedRaw, nowMs);
  const advanced = advanceLivestockParcelState(normalized, propertyLevel, nowMs);
  const advancedJson = JSON.stringify(advanced);

  if (advancedJson !== existing.stateJson || existing.ownerUserId !== ownerUserId) {
    await executor
      .update(livestockFarms)
      .set({
        ownerUserId,
        stateJson: advancedJson,
        totalRevenueGzc: advanced.totalRevenueGzc,
        totalExpensesGzc: advanced.totalExpensesGzc,
        lastTickAt: new Date(nowMs),
        updatedAt: new Date(nowMs),
      })
      .where(eq(livestockFarms.propertyId, propertyId));
  }

  return advanced;
}

export async function saveLivestockFarmState(
  propertyId: number,
  ownerUserId: number | null,
  state: LivestockFarmState,
  executor: Pick<typeof db, 'update'> = db,
): Promise<void> {
  const now = new Date();
  await executor
    .update(livestockFarms)
    .set({
      ownerUserId,
      stateJson: JSON.stringify(state),
      totalRevenueGzc: state.totalRevenueGzc,
      totalExpensesGzc: state.totalExpensesGzc,
      lastTickAt: now,
      updatedAt: now,
    })
    .where(eq(livestockFarms.propertyId, propertyId));
}

export async function getRecentLivestockMarketLoad(
  executor: Pick<typeof db, 'select'> = db,
): Promise<Partial<Record<LivestockProductId, number>>> {
  await ensureLivestockFarmsTable();
  const rows = await executor.select({ stateJson: livestockFarms.stateJson }).from(livestockFarms);
  const totals: Partial<Record<LivestockProductId, number>> = {};
  const cutoffMs = Date.now() - 30 * 60 * 1000;
  for (const row of rows) {
    try {
      const st = JSON.parse(row.stateJson) as Partial<LivestockFarmState>;
      for (const s of st.recentSales ?? []) {
        const ts = Date.parse(s.atIso);
        if (Number.isFinite(ts) && ts >= cutoffMs) {
          totals[s.productId] = (totals[s.productId] ?? 0) + Math.max(0, Number(s.units ?? 0));
        }
      }
    } catch {
      // ignore malformed JSON
    }
  }
  return totals;
}

export async function fetchLivestockSummaries(): Promise<LivestockParcelSummary[]> {
  await ensureLivestockFarmsTable();
  const parcelRows = await db
    .select({
      id: properties.id,
      slug: properties.slug,
      name: properties.name,
      ownerUserId: properties.ownerUserId,
      level: properties.level,
      ownerName: profiles.nickname,
      ownerClanColor: clans.color,
    })
    .from(properties)
    .leftJoin(profiles, eq(properties.ownerUserId, profiles.userId))
    .leftJoin(clans, eq(profiles.clanId, clans.id))
    .where(sql`${properties.slug} LIKE 'ganaderia-parcela-%'`);

  const nowMs = Date.now();
  const summaries: LivestockParcelSummary[] = [];
  for (const row of parcelRows) {
    const farm = await loadAndAdvanceLivestockFarm(row.id, row.level, row.ownerUserId);
    // Keep lastTickAt consistent if newly initialized
    void nowMs;
    summaries.push(
      buildLivestockParcelSummary(
        row.id,
        row.slug,
        row.name,
        row.ownerUserId,
        row.ownerName ?? null,
        row.ownerClanColor ?? null,
        row.level,
        farm,
      ),
    );
  }
  summaries.sort((a, b) => a.slug.localeCompare(b.slug));
  return summaries;
}

export interface EconomyAuditPropertyRow {
  propertyId: number;
  slug: string;
  name: string;
  zone: string;
  ownerUserId: number;
  ownerName: string;
  level: number;
  catalogPrice: number;
  catalogEquivalentInvested: number;
  storedTotalInvested: number;
  buySpent: number;
  upgradeSpent: number;
  actualSpent: number;
  spentSource: 'transactions' | 'total_invested';
  boughtBeforePriceIncrease: boolean;
  oldBaseIncomePerHour: number;
  newBaseIncomePerHour: number;
  incomeBeforePerHour: number;
  incomeAfterPerHour: number;
  diffPerHour: number;
  roiBeforePer100k: number;
  roiAfterPer100k: number;
}

export interface EconomyAuditPlayerRow {
  userId: number;
  nickname: string;
  propertiesCount: number;
  buySpent: number;
  upgradeSpent: number;
  totalSpent: number;
  totalLevelSum: number;
  incomeBeforePerHour: number;
  incomeAfterPerHour: number;
  diffPerHour: number;
  roiBeforePer100k: number;
  roiAfterPer100k: number;
}

export interface EconomyAuditReport {
  generatedAt: string;
  totalOwnedProperties: number;
  adjustedPropertiesCount: number;
  boughtBeforeIncreaseCount: number;
  players: EconomyAuditPlayerRow[];
  properties: EconomyAuditPropertyRow[];
}

export const ECONOMY_REBALANCE_AUDIT_KEY = 'economy_rebalance_audit_v1';

export async function computeEconomyAudit(): Promise<EconomyAuditReport> {
  const ownedRows = await db
    .select({
      prop: properties,
      ownerName: profiles.nickname,
    })
    .from(properties)
    .leftJoin(profiles, eq(properties.ownerUserId, profiles.userId))
    .where(isNotNull(properties.ownerUserId));

  const ownerIds = Array.from(
    new Set(ownedRows.map((r) => r.prop.ownerUserId).filter((id): id is number => id !== null)),
  );

  const txRows =
    ownerIds.length > 0
      ? await db
          .select({
            id: transactions.id,
            userId: transactions.userId,
            type: transactions.type,
            amount: transactions.amount,
            refId: transactions.refId,
          })
          .from(transactions)
          .where(
            and(
              inArray(transactions.userId, ownerIds),
            inArray(transactions.type, [
              'property_buy',
              'property_upgrade',
              'property_downgrade',
              'livestock_buy',
              'livestock_upgrade',
              'livestock_feed',
              'livestock_care',
            ]),
            isNotNull(transactions.refId),
          ),
        )
        .orderBy(asc(transactions.id))
      : [];

  const txByUserAndSlug = new Map<string, typeof txRows>();
  for (const tx of txRows) {
    if (!tx.refId) continue;
    const key = `${tx.userId}:${tx.refId}`;
    const list = txByUserAndSlug.get(key) ?? [];
    list.push(tx);
    txByUserAndSlug.set(key, list);
  }

  const propAuditRows: EconomyAuditPropertyRow[] = [];
  const playerMap = new Map<number, EconomyAuditPlayerRow>();

  for (const { prop, ownerName } of ownedRows) {
    if (prop.ownerUserId === null) continue;
    const isLivestockParcel = prop.slug.startsWith('ganaderia-parcela-');
    const catalogPrice = isLivestockParcel ? LIVESTOCK_PARCEL_PRICE : Number(prop.basePrice);
    const maxIdx = PROPERTY_LEVEL_MULTIPLIERS.length - 1;
    const levelMult = PROPERTY_LEVEL_MULTIPLIERS[Math.max(0, Math.min(maxIdx, prop.level - 1))] ?? 1;
    const catalogEquivalentInvested = Math.round(catalogPrice * levelMult);

    const key = `${prop.ownerUserId}:${prop.slug}`;
    const propTxs = txByUserAndSlug.get(key) ?? [];
    // Count only transactions from the most recent purchase forward so prior ownership cycles never bleed in.
    let lastBuyIdx = -1;
    for (let i = propTxs.length - 1; i >= 0; i--) {
      if (propTxs[i].type === 'property_buy') {
        lastBuyIdx = i;
        break;
      }
    }
    const relevantTxs = lastBuyIdx >= 0 ? propTxs.slice(lastBuyIdx) : propTxs;

    let txBuySpent = 0;
    let txUpgradeSpent = 0;
    for (const t of relevantTxs) {
      const absAmount = Math.abs(Number(t.amount));
      if (t.type === 'property_buy') txBuySpent += absAmount;
      else if (
        t.type === 'property_upgrade' ||
        (isLivestockParcel &&
          (t.type === 'livestock_buy' ||
            t.type === 'livestock_upgrade' ||
            t.type === 'livestock_feed' ||
            t.type === 'livestock_care'))
      ) {
        txUpgradeSpent += absAmount;
      } else if (t.type === 'property_downgrade') {
        txUpgradeSpent -= absAmount;
      }
    }
    txUpgradeSpent = Math.max(0, txUpgradeSpent);
    const txTotalSpent = txBuySpent + txUpgradeSpent;
    const storedTotalInvested = Math.max(0, Number(prop.totalInvested));

    const useTx = txTotalSpent > 0;
    const actualSpent = useTx ? txTotalSpent : storedTotalInvested;
    const buySpent = useTx ? txBuySpent : Math.min(actualSpent, catalogPrice);
    const upgradeSpent = useTx ? txUpgradeSpent : Math.max(0, actualSpent - buySpent);
    const spentSource: 'transactions' | 'total_invested' = useTx ? 'transactions' : 'total_invested';

    const incomeBeforePerHour = propertyIncomeAtLevel(prop.baseIncomePerHour, prop.level);
    const incomeAfterPerHour =
      actualSpent > 0 ? balancedPropertyIncomeForPrice(actualSpent) : incomeBeforePerHour;
    const newBaseIncomePerHour =
      actualSpent > 0 ? balancedBaseIncomeForSpent(actualSpent, prop.level) : prop.baseIncomePerHour;
    const diffPerHour = incomeAfterPerHour - incomeBeforePerHour;

    const roiBeforePer100k =
      actualSpent > 0 ? Number(((incomeBeforePerHour / actualSpent) * 100000).toFixed(2)) : 0;
    const roiAfterPer100k =
      actualSpent > 0 ? Number(((incomeAfterPerHour / actualSpent) * 100000).toFixed(2)) : 0;
    const boughtBeforePriceIncrease =
      actualSpent > 0 && actualSpent < Math.round(catalogEquivalentInvested * 0.95);

    const resolvedOwnerName = ownerName ?? `Usuario #${prop.ownerUserId}`;
    propAuditRows.push({
      propertyId: prop.id,
      slug: prop.slug,
      name: formatLivestockParcelName(prop.slug, prop.name, ownerName ?? null),
      zone: prop.zone,
      ownerUserId: prop.ownerUserId,
      ownerName: resolvedOwnerName,
      level: prop.level,
      catalogPrice,
      catalogEquivalentInvested,
      storedTotalInvested,
      buySpent,
      upgradeSpent,
      actualSpent,
      spentSource,
      boughtBeforePriceIncrease,
      oldBaseIncomePerHour: prop.baseIncomePerHour,
      newBaseIncomePerHour,
      incomeBeforePerHour,
      incomeAfterPerHour,
      diffPerHour,
      roiBeforePer100k,
      roiAfterPer100k,
    });

    const pRow = playerMap.get(prop.ownerUserId) ?? {
      userId: prop.ownerUserId,
      nickname: resolvedOwnerName,
      propertiesCount: 0,
      buySpent: 0,
      upgradeSpent: 0,
      totalSpent: 0,
      totalLevelSum: 0,
      incomeBeforePerHour: 0,
      incomeAfterPerHour: 0,
      diffPerHour: 0,
      roiBeforePer100k: 0,
      roiAfterPer100k: 0,
    };
    pRow.propertiesCount += 1;
    pRow.buySpent += buySpent;
    pRow.upgradeSpent += upgradeSpent;
    pRow.totalSpent += actualSpent;
    pRow.totalLevelSum += prop.level;
    pRow.incomeBeforePerHour += incomeBeforePerHour;
    pRow.incomeAfterPerHour += incomeAfterPerHour;
    pRow.diffPerHour = pRow.incomeAfterPerHour - pRow.incomeBeforePerHour;
    playerMap.set(prop.ownerUserId, pRow);
  }

  const players = Array.from(playerMap.values())
    .map((p) => ({
      ...p,
      roiBeforePer100k:
        p.totalSpent > 0 ? Number(((p.incomeBeforePerHour / p.totalSpent) * 100000).toFixed(2)) : 0,
      roiAfterPer100k:
        p.totalSpent > 0 ? Number(((p.incomeAfterPerHour / p.totalSpent) * 100000).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.totalSpent - a.totalSpent);

  propAuditRows.sort((a, b) => Math.abs(b.diffPerHour) - Math.abs(a.diffPerHour));

  const adjustedPropertiesCount = propAuditRows.filter(
    (p) =>
      p.diffPerHour !== 0 ||
      p.oldBaseIncomePerHour !== p.newBaseIncomePerHour ||
      (p.spentSource === 'transactions' && p.actualSpent !== p.storedTotalInvested),
  ).length;
  const boughtBeforeIncreaseCount = propAuditRows.filter((p) => p.boughtBeforePriceIncrease).length;

  return {
    generatedAt: new Date().toISOString(),
    totalOwnedProperties: propAuditRows.length,
    adjustedPropertiesCount,
    boughtBeforeIncreaseCount,
    players,
    properties: propAuditRows,
  };
}

export async function reconcileOwnedPropertiesByActualSpend(): Promise<EconomyAuditReport> {
  const report = await computeEconomyAudit();

  for (const row of report.properties) {
    if (row.actualSpent <= 0) continue;
    const needsIncomeUpdate = row.oldBaseIncomePerHour !== row.newBaseIncomePerHour;
    const needsInvestedUpdate =
      row.spentSource === 'transactions' && row.actualSpent !== row.storedTotalInvested;

    if (!needsIncomeUpdate && !needsInvestedUpdate) continue;

    await db
      .update(properties)
      .set({
        ...(needsInvestedUpdate ? { totalInvested: row.actualSpent } : {}),
        ...(needsIncomeUpdate ? { baseIncomePerHour: row.newBaseIncomePerHour } : {}),
        updatedAt: new Date(),
      })
      .where(eq(properties.id, row.propertyId));

    console.info(
      `[economy-rebalance] ${row.slug} (${row.ownerName}, Nv.${row.level}): gastado=${row.actualSpent} (${row.spentSource}, catálogo eq=${row.catalogEquivalentInvested}), renta ${row.incomeBeforePerHour} -> ${row.incomeAfterPerHour} GZC/h (${row.diffPerHour >= 0 ? '+' : ''}${row.diffPerHour})`,
    );
  }

  // Persist the initial before/after snapshot once so admins can always review the retroactive correction.
  const [existing] = await db
    .select({ key: gameConfig.key })
    .from(gameConfig)
    .where(eq(gameConfig.key, ECONOMY_REBALANCE_AUDIT_KEY))
    .limit(1);

  if (!existing && report.adjustedPropertiesCount > 0) {
    await db
      .insert(gameConfig)
      .values({
        key: ECONOMY_REBALANCE_AUDIT_KEY,
        value: JSON.stringify(report),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: gameConfig.key });
  }

  return report;
}

export const AURI_DOWNGRADE_170_KEY = 'auri_downgrade_to_170_v1';

export async function rebalanceAuriTo170Once(): Promise<void> {
  const [alreadyDone] = await db
    .select({ key: gameConfig.key })
    .from(gameConfig)
    .where(eq(gameConfig.key, AURI_DOWNGRADE_170_KEY))
    .limit(1);
  if (alreadyDone) return;

  const targetPreX2 = 170;

  // Locate Auri by admin email first, then fallback to nickname match.
  const allUsers = await db
    .select({
      userId: users.id,
      email: users.email,
      nickname: profiles.nickname,
    })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id));

  const auri =
    allUsers.find((u) => isAuriAdminEmail(u.email)) ??
    allUsers.find((u) => (u.nickname ?? '').trim().toLowerCase() === 'auri');

  if (!auri) {
    return;
  }

  const ownedProps = await db
    .select()
    .from(properties)
    .where(eq(properties.ownerUserId, auri.userId));

  if (ownedProps.length === 0) {
    await db
      .insert(gameConfig)
      .values({
        key: AURI_DOWNGRADE_170_KEY,
        value: JSON.stringify({ skipped: true, reason: 'no_owned_properties', at: new Date().toISOString() }),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: gameConfig.key });
    return;
  }

  const working = ownedProps.map((p) => ({
    prop: p,
    startLevel: p.level,
    level: p.level,
    startInvested: Math.max(0, Number(p.totalInvested)),
    invested: Math.max(0, Number(p.totalInvested)),
  }));

  const preX2Of = (invested: number, prop: typeof properties.$inferSelect, level: number) =>
    invested > 0
      ? balancedPropertyIncomeForPrice(invested, 1)
      : Math.max(1, Math.round(propertyIncomeAtLevel(prop.baseIncomePerHour, level) / 2));

  const totalPreX2 = () => working.reduce((s, w) => s + preX2Of(w.invested, w.prop, w.level), 0);

  const initialTotalPreX2 = totalPreX2();
  if (initialTotalPreX2 <= targetPreX2) {
    await db
      .insert(gameConfig)
      .values({
        key: AURI_DOWNGRADE_170_KEY,
        value: JSON.stringify({
          skipped: true,
          reason: 'already_at_or_below_target',
          initialTotalPreX2,
          targetPreX2,
          at: new Date().toISOString(),
        }),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: gameConfig.key });
    return;
  }

  // Greedily remove single upgrade levels (never dropping below Lv.1 or deleting any property)
  // picking at each step the downgrade that brings Auri's pre-x2 base closest to 170 GZC/h.
  const maxIdx = PROPERTY_LEVEL_MULTIPLIERS.length - 1;
  while (true) {
    const currTotal = totalPreX2();
    const currErr = Math.abs(currTotal - targetPreX2);
    let bestIdx = -1;
    let bestErr = currErr;
    let bestNextInvested = 0;

    for (let i = 0; i < working.length; i++) {
      const w = working[i];
      if (w.level <= 1 || w.invested <= 0) continue;
      const mCurr = PROPERTY_LEVEL_MULTIPLIERS[Math.max(0, Math.min(maxIdx, w.level - 1))] ?? 1;
      const mPrev = PROPERTY_LEVEL_MULTIPLIERS[Math.max(0, Math.min(maxIdx, w.level - 2))] ?? 1;
      const nextInvested = Math.max(1, Math.round(w.invested * (mPrev / mCurr)));
      const oldInc = preX2Of(w.invested, w.prop, w.level);
      const newInc = preX2Of(nextInvested, w.prop, w.level - 1);
      const candidateTotal = currTotal - oldInc + newInc;
      const candidateErr = Math.abs(candidateTotal - targetPreX2);

      if (candidateErr < bestErr) {
        bestErr = candidateErr;
        bestIdx = i;
        bestNextInvested = nextInvested;
      }
    }

    if (bestIdx < 0) break;
    working[bestIdx].level -= 1;
    working[bestIdx].invested = bestNextInvested;
  }

  const finalTotalPreX2 = totalPreX2();
  const changes: {
    slug: string;
    name: string;
    oldLevel: number;
    newLevel: number;
    oldInvested: number;
    newInvested: number;
    removedInvested: number;
    oldPreX2: number;
    newPreX2: number;
  }[] = [];

  await db.transaction(async (tx) => {
    const [wallet] = await tx
      .select({ balance: wallets.balance })
      .from(wallets)
      .where(eq(wallets.userId, auri.userId))
      .limit(1);
    const balanceNow = wallet?.balance ?? 0;

    for (const w of working) {
      if (w.level === w.startLevel) continue;
      const removedInvested = Math.max(0, w.startInvested - w.invested);
      const nextBaseIncome = balancedBaseIncomeForSpent(w.invested, w.level);
      await tx
        .update(properties)
        .set({
          level: w.level,
          totalInvested: w.invested,
          baseIncomePerHour: nextBaseIncome,
          updatedAt: new Date(),
        })
        .where(eq(properties.id, w.prop.id));

      if (removedInvested > 0) {
        await tx.insert(transactions).values({
          userId: auri.userId,
          type: 'property_downgrade',
          amount: removedInvested,
          balanceAfter: balanceNow,
          description: `Ajuste de equilibrio: ${w.prop.name} Nv.${w.startLevel} → Nv.${w.level}`,
          refId: w.prop.slug,
        });
      }

      changes.push({
        slug: w.prop.slug,
        name: w.prop.name,
        oldLevel: w.startLevel,
        newLevel: w.level,
        oldInvested: w.startInvested,
        newInvested: w.invested,
        removedInvested,
        oldPreX2: preX2Of(w.startInvested, w.prop, w.startLevel),
        newPreX2: preX2Of(w.invested, w.prop, w.level),
      });
    }

    await tx
      .insert(gameConfig)
      .values({
        key: AURI_DOWNGRADE_170_KEY,
        value: JSON.stringify({
          userId: auri.userId,
          nickname: auri.nickname,
          targetPreX2,
          initialTotalPreX2,
          finalTotalPreX2,
          finalTotalWithX2: finalTotalPreX2 * 2,
          changes,
          executedAt: new Date().toISOString(),
        }),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: gameConfig.key });
  });

  console.info(
    `[auri-rebalance-170] ${auri.nickname ?? auri.email}: pre-x2 ${initialTotalPreX2} -> ${finalTotalPreX2} GZC/h (con x2: ${finalTotalPreX2 * 2} GZC/h). Cambios: ${changes.map((c) => `${c.slug} Nv.${c.oldLevel}->${c.newLevel}`).join(', ') || 'ninguno'}`,
  );
}

export const AURI_DOWNGRADE_360_KEY = 'auri_downgrade_to_360_v1';

export async function rebalanceAuriTo360Once(): Promise<void> {
  const [alreadyDone] = await db
    .select({ key: gameConfig.key })
    .from(gameConfig)
    .where(eq(gameConfig.key, AURI_DOWNGRADE_360_KEY))
    .limit(1);
  if (alreadyDone) return;

  const targetTotalGzcPerHour = 360;

  // Locate Auri by admin email first, then fallback to nickname match.
  const allUsers = await db
    .select({
      userId: users.id,
      email: users.email,
      nickname: profiles.nickname,
    })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id));

  const auri =
    allUsers.find((u) => isAuriAdminEmail(u.email)) ??
    allUsers.find((u) => (u.nickname ?? '').trim().toLowerCase() === 'auri');

  if (!auri) {
    return;
  }

  const ownedProps = await db
    .select()
    .from(properties)
    .where(eq(properties.ownerUserId, auri.userId));

  if (ownedProps.length === 0) {
    await db
      .insert(gameConfig)
      .values({
        key: AURI_DOWNGRADE_360_KEY,
        value: JSON.stringify({ skipped: true, reason: 'no_owned_properties', at: new Date().toISOString() }),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: gameConfig.key });
    return;
  }

  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, auri.userId))
    .limit(1);
  const allClans = await fetchEnrichedClans();
  const userClan = allClans.find((c) => c.id === profile?.clanId) ?? null;
  const walletBefore = await computeWalletInfo(auri.userId, userClan);

  if (walletBefore.effectiveTotalIncomePerHour <= targetTotalGzcPerHour) {
    await db
      .insert(gameConfig)
      .values({
        key: AURI_DOWNGRADE_360_KEY,
        value: JSON.stringify({
          skipped: true,
          reason: 'already_at_or_below_target',
          initialTotalGzcPerHour: walletBefore.effectiveTotalIncomePerHour,
          targetTotalGzcPerHour,
          at: new Date().toISOString(),
        }),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: gameConfig.key });
    return;
  }

  const multFactor =
    Math.max(1, walletBefore.incomeMultiplierPct + walletBefore.clanIncomeBonusPct) / 100;
  const fixedNonPropPerHour = Math.max(
    0,
    Number(
      (
        walletBefore.effectiveTotalIncomePerHour -
        walletBefore.propertiesIncomePerHour * multFactor
      ).toFixed(4),
    ),
  );

  // Track original purchase prices per slug so a Lv.1 downgrade never drops below purchase spend.
  const buyTxRows = await db
    .select({
      refId: transactions.refId,
      amount: transactions.amount,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, auri.userId),
        eq(transactions.type, 'property_buy'),
        isNotNull(transactions.refId),
      ),
    )
    .orderBy(asc(transactions.id));
  const lastBuyPriceBySlug = new Map<string, number>();
  for (const row of buyTxRows) {
    if (row.refId) {
      lastBuyPriceBySlug.set(row.refId, Math.abs(Number(row.amount)));
    }
  }

  const maxIdx = PROPERTY_LEVEL_MULTIPLIERS.length - 1;
  let fixedLv1PropIncome = 0;

  interface DowngradeOption {
    level: number;
    invested: number;
    income: number;
    removedLevels: number;
    penalty: number;
  }

  const sortedByRecency = [...ownedProps].sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  );
  const recencyRankById = new Map<number, number>();
  sortedByRecency.forEach((p, idx) => recencyRankById.set(p.id, idx));

  const downgradeables: {
    prop: typeof properties.$inferSelect;
    startLevel: number;
    startInvested: number;
    startIncome: number;
    options: DowngradeOption[];
  }[] = [];

  for (const prop of ownedProps) {
    const startInvested = Math.max(0, Number(prop.totalInvested));
    const startIncome = effectivePropertyIncome(prop);
    if (prop.level <= 1 || startInvested <= 0) {
      fixedLv1PropIncome += startIncome;
      continue;
    }

    const buyPrice = lastBuyPriceBySlug.get(prop.slug) ?? 0;
    const minInvestedFloor =
      buyPrice > 0 && buyPrice < startInvested ? buyPrice : 1;
    const mCurr = PROPERTY_LEVEL_MULTIPLIERS[Math.min(maxIdx, prop.level - 1)] ?? 1;
    const isHouse = prop.category.trim().toLowerCase() === 'vivienda';
    const recencyRank = recencyRankById.get(prop.id) ?? 0;

    const options: DowngradeOption[] = [];
    for (let lvl = prop.level; lvl >= 1; lvl--) {
      const mLvl = PROPERTY_LEVEL_MULTIPLIERS[Math.min(maxIdx, lvl - 1)] ?? 1;
      const invested =
        lvl === prop.level
          ? startInvested
          : Math.max(
              minInvestedFloor,
              Math.min(startInvested - 1, Math.round(startInvested * (mLvl / mCurr))),
            );
      const income = balancedPropertyIncomeForPrice(invested);
      const removedLevels = prop.level - lvl;
      const penalty =
        removedLevels === 0
          ? 0
          : removedLevels * (100 + (isHouse ? 0 : 45) + recencyRank * 2);

      options.push({
        level: lvl,
        invested,
        income,
        removedLevels,
        penalty,
      });
    }

    downgradeables.push({
      prop,
      startLevel: prop.level,
      startInvested,
      startIncome,
      options,
    });
  }

  // Exact sparse subset DP across downgradeable properties to hit 360 GZC/h as closely as possible,
  // preferring Vivienda houses & recently updated properties with the fewest total level drops.
  let chosenOptions = downgradeables.map((d) => d.options[0]); // defaults to no change

  if (downgradeables.length > 0) {
    type DpState = { penalty: number };
    type BackPtr = { prevSum: number; optionIdx: number };

    let states = new Map<number, DpState>([[fixedLv1PropIncome, { penalty: 0 }]]);
    const backLayers: Map<number, BackPtr>[] = [];
    let dpAborted = false;

    for (let i = 0; i < downgradeables.length; i++) {
      const opts = downgradeables[i].options;
      const nextStates = new Map<number, DpState>();
      const backMap = new Map<number, BackPtr>();

      for (const [sum, st] of states.entries()) {
        for (let oi = 0; oi < opts.length; oi++) {
          const opt = opts[oi];
          const ns = sum + opt.income;
          const np = st.penalty + opt.penalty;
          const existing = nextStates.get(ns);
          if (!existing || np < existing.penalty) {
            nextStates.set(ns, { penalty: np });
            backMap.set(ns, { prevSum: sum, optionIdx: oi });
          }
        }
      }

      if (nextStates.size > 20000) {
        dpAborted = true;
        break;
      }

      states = nextStates;
      backLayers.push(backMap);
    }

    if (!dpAborted && states.size > 0) {
      let bestSum = -1;
      let bestErr = Infinity;
      let bestOverPenalty = 1;
      let bestPenalty = Infinity;

      for (const [propSum, st] of states.entries()) {
        const candTotal = Number((propSum * multFactor + fixedNonPropPerHour).toFixed(2));
        const err = Math.abs(candTotal - targetTotalGzcPerHour);
        const over = candTotal > targetTotalGzcPerHour ? 1 : 0;

        if (
          err < bestErr - 0.001 ||
          (Math.abs(err - bestErr) <= 0.001 &&
            (over < bestOverPenalty || (over === bestOverPenalty && st.penalty < bestPenalty)))
        ) {
          bestErr = err;
          bestOverPenalty = over;
          bestPenalty = st.penalty;
          bestSum = propSum;
        }
      }

      if (bestSum >= 0) {
        let traceSum = bestSum;
        for (let i = downgradeables.length - 1; i >= 0; i--) {
          const ptr = backLayers[i].get(traceSum);
          if (!ptr) break;
          chosenOptions[i] = downgradeables[i].options[ptr.optionIdx];
          traceSum = ptr.prevSum;
        }
      }
    } else {
      // Greedy fallback if state space is unexpectedly huge
      const workingIdx = downgradeables.map(() => 0);
      while (true) {
        const propSum =
          fixedLv1PropIncome +
          workingIdx.reduce((s, oi, i) => s + downgradeables[i].options[oi].income, 0);
        const currTotal = Number((propSum * multFactor + fixedNonPropPerHour).toFixed(2));
        const currErr = Math.abs(currTotal - targetTotalGzcPerHour);
        if (currErr <= 0.5) break;

        let bestI = -1;
        let bestErr = currErr;
        for (let i = 0; i < downgradeables.length; i++) {
          const nextOi = workingIdx[i] + 1;
          if (nextOi >= downgradeables[i].options.length) continue;
          const delta =
            downgradeables[i].options[nextOi].income -
            downgradeables[i].options[workingIdx[i]].income;
          const candTotal = Number(
            ((propSum + delta) * multFactor + fixedNonPropPerHour).toFixed(2),
          );
          const candErr = Math.abs(candTotal - targetTotalGzcPerHour);
          if (candErr < bestErr) {
            bestErr = candErr;
            bestI = i;
          }
        }
        if (bestI < 0) break;
        workingIdx[bestI] += 1;
      }
      chosenOptions = workingIdx.map((oi, i) => downgradeables[i].options[oi]);
    }
  }

  const finalPropSum =
    fixedLv1PropIncome + chosenOptions.reduce((s, opt) => s + opt.income, 0);
  const finalTotalGzcPerHour = Number(
    (finalPropSum * multFactor + fixedNonPropPerHour).toFixed(2),
  );

  const changes: {
    slug: string;
    name: string;
    category: string;
    oldLevel: number;
    newLevel: number;
    oldInvested: number;
    newInvested: number;
    removedInvested: number;
    oldIncome: number;
    newIncome: number;
  }[] = [];

  await db.transaction(async (tx) => {
    const [wallet] = await tx
      .select({ balance: wallets.balance })
      .from(wallets)
      .where(eq(wallets.userId, auri.userId))
      .limit(1);
    const balanceNow = wallet?.balance ?? 0;

    for (let i = 0; i < downgradeables.length; i++) {
      const item = downgradeables[i];
      const opt = chosenOptions[i];
      if (opt.level === item.startLevel) continue;

      const removedInvested = Math.max(0, item.startInvested - opt.invested);
      const nextBaseIncome = balancedBaseIncomeForSpent(opt.invested, opt.level);

      await tx
        .update(properties)
        .set({
          level: opt.level,
          totalInvested: opt.invested,
          baseIncomePerHour: nextBaseIncome,
          updatedAt: new Date(),
        })
        .where(eq(properties.id, item.prop.id));

      if (removedInvested > 0) {
        await tx.insert(transactions).values({
          userId: auri.userId,
          type: 'property_downgrade',
          amount: removedInvested,
          balanceAfter: balanceNow,
          description: `Ajuste de equilibrio (360 GZC/h): ${item.prop.name} Nv.${item.startLevel} → Nv.${opt.level}`,
          refId: item.prop.slug,
        });
      }

      changes.push({
        slug: item.prop.slug,
        name: item.prop.name,
        category: item.prop.category,
        oldLevel: item.startLevel,
        newLevel: opt.level,
        oldInvested: item.startInvested,
        newInvested: opt.invested,
        removedInvested,
        oldIncome: item.startIncome,
        newIncome: opt.income,
      });
    }

    await tx
      .insert(gameConfig)
      .values({
        key: AURI_DOWNGRADE_360_KEY,
        value: JSON.stringify({
          userId: auri.userId,
          nickname: auri.nickname,
          targetTotalGzcPerHour,
          initialTotalGzcPerHour: walletBefore.effectiveTotalIncomePerHour,
          finalTotalGzcPerHour,
          initialPropertiesIncomePerHour: walletBefore.propertiesIncomePerHour,
          finalPropertiesIncomePerHour: finalPropSum,
          fixedNonPropPerHour,
          multFactor,
          changes,
          executedAt: new Date().toISOString(),
        }),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: gameConfig.key });
  });

  console.info(
    `[auri-rebalance-360] ${auri.nickname ?? auri.email}: total ${walletBefore.effectiveTotalIncomePerHour} -> ${finalTotalGzcPerHour} GZC/h (propiedades ${walletBefore.propertiesIncomePerHour} -> ${finalPropSum} GZC/h). Cambios: ${changes.map((c) => `${c.slug} Nv.${c.oldLevel}->${c.newLevel}`).join(', ') || 'ninguno'}`,
  );
}

export const AURI_REBALANCE_360_V2_KEY = 'auri_rebalance_to_360_v2';

export async function rebalanceAuriTo360V2Once(): Promise<void> {
  const [alreadyDone] = await db
    .select({ key: gameConfig.key })
    .from(gameConfig)
    .where(eq(gameConfig.key, AURI_REBALANCE_360_V2_KEY))
    .limit(1);
  if (alreadyDone) return;

  const targetTotalGzcPerHour = 360;

  // Locate Auri by admin email first, then fallback to nickname match ('auri' or 'aurii').
  const allUsers = await db
    .select({
      userId: users.id,
      email: users.email,
      nickname: profiles.nickname,
    })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id));

  const auri =
    allUsers.find((u) => isAuriAdminEmail(u.email)) ??
    allUsers.find((u) => {
      const nick = (u.nickname ?? '').trim().toLowerCase();
      return nick === 'auri' || nick === 'aurii';
    });

  if (!auri) {
    return;
  }

  const ownedProps = await db
    .select()
    .from(properties)
    .where(eq(properties.ownerUserId, auri.userId));

  if (ownedProps.length === 0) {
    await db
      .insert(gameConfig)
      .values({
        key: AURI_REBALANCE_360_V2_KEY,
        value: JSON.stringify({ skipped: true, reason: 'no_owned_properties', at: new Date().toISOString() }),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: gameConfig.key });
    return;
  }

  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, auri.userId))
    .limit(1);
  const allClans = await fetchEnrichedClans();
  const userClan = allClans.find((c) => c.id === profile?.clanId) ?? null;
  const walletBefore = await computeWalletInfo(auri.userId, userClan);

  // Read active passive_income event bonus and boutique items (which live in inventory, not playerPassiveItems)
  const activeEvents = await db
    .select()
    .from(events)
    .where(and(eq(events.active, true), eq(events.bonusType, 'passive_income')));
  const eventPassivePct = activeEvents.reduce((acc, ev) => acc + ev.bonusPct, 0);
  const eventFactor = (100 + eventPassivePct) / 100;

  const ownedPassiveRows = await db
    .select({
      rowId: playerPassiveItems.id,
      itemId: passiveItems.id,
      slug: passiveItems.slug,
      name: passiveItems.name,
      quantity: playerPassiveItems.quantity,
      incomePerHour: passiveItems.incomePerHour,
    })
    .from(playerPassiveItems)
    .innerJoin(passiveItems, eq(playerPassiveItems.itemId, passiveItems.id))
    .where(eq(playerPassiveItems.userId, auri.userId));

  const passiveRowsSum = ownedPassiveRows.reduce(
    (s, r) => s + r.quantity * r.incomePerHour,
    0,
  );
  const boutiqueBase = Math.max(0, walletBefore.passiveItemsIncomePerHour - passiveRowsSum);

  const multFactor =
    Math.max(1, walletBefore.incomeMultiplierPct + walletBefore.clanIncomeBonusPct) / 100;

  // Fixed GZC/h that never changes (clan cosmetics + boutique passives + church devotion)
  const fixedNonEditablePerHour = Number(
    (
      (boutiqueBase + walletBefore.clanCosmeticsIncomePerHour) * eventFactor +
      walletBefore.churchIncomePerHour
    ).toFixed(4),
  );

  // Recover pre-v1 levels/invested from auri_downgrade_to_360_v1 if available
  const [v1AuditRow] = await db
    .select({ value: gameConfig.value })
    .from(gameConfig)
    .where(eq(gameConfig.key, AURI_DOWNGRADE_360_KEY))
    .limit(1);
  const v1SnapBySlug = new Map<string, { oldLevel: number; oldInvested: number }>();
  if (v1AuditRow?.value) {
    try {
      const parsed = JSON.parse(v1AuditRow.value) as {
        changes?: { slug: string; oldLevel: number; oldInvested: number }[];
      };
      for (const ch of parsed.changes ?? []) {
        if (ch.slug && ch.oldLevel > 0 && ch.oldInvested > 0) {
          v1SnapBySlug.set(ch.slug, { oldLevel: ch.oldLevel, oldInvested: ch.oldInvested });
        }
      }
    } catch {
      // ignore malformed audit json
    }
  }

  const maxIdx = PROPERTY_LEVEL_MULTIPLIERS.length - 1;

  interface PropCandidate {
    level: number;
    invested: number;
    income: number;
    penalty: number;
  }

  const propEntries: {
    prop: typeof properties.$inferSelect;
    startLevel: number;
    startInvested: number;
    startIncome: number;
    options: PropCandidate[];
  }[] = [];

  for (const prop of ownedProps) {
    const startInvested = Math.max(1, Number(prop.totalInvested) || Number(prop.basePrice));
    const startIncome = effectivePropertyIncome(prop);
    const isCasa = prop.category.trim().toLowerCase() === 'vivienda';
    const maxAllowed = getPropertyMaxLevel(prop);
    const minLevel = isCasa ? Math.min(maxAllowed, 2) : 1;
    const snap = v1SnapBySlug.get(prop.slug);
    const upperLevel = Math.min(
      maxAllowed,
      Math.max(minLevel, prop.level, snap?.oldLevel ?? 1, isCasa ? 4 : 3),
    );

    const refLevel = snap ? snap.oldLevel : prop.level;
    const refInvested = snap ? snap.oldInvested : startInvested;
    const mRef = PROPERTY_LEVEL_MULTIPLIERS[Math.min(maxIdx, Math.max(0, refLevel - 1))] ?? 1;

    const options: PropCandidate[] = [];
    for (let lvl = minLevel; lvl <= upperLevel; lvl++) {
      const mLvl = PROPERTY_LEVEL_MULTIPLIERS[Math.min(maxIdx, lvl - 1)] ?? 1;
      const invested =
        snap && lvl === snap.oldLevel
          ? snap.oldInvested
          : lvl === prop.level
            ? startInvested
            : Math.max(1, Math.round(refInvested * (mLvl / mRef)));
      const income = balancedPropertyIncomeForPrice(invested);
      // Small tie-breaker preferring levels closer to pre-v1 upgrades and higher levels overall
      const distFromPrev = snap ? Math.abs(lvl - snap.oldLevel) * 15 : 0;
      const penalty = distFromPrev + (isCasa ? 0 : 12);
      options.push({ level: lvl, invested, income, penalty });
    }

    propEntries.push({
      prop,
      startLevel: prop.level,
      startInvested,
      startIncome,
      options,
    });
  }

  // Stage 1 DP: all reachable total property base incomes
  type PropDpState = { penalty: number; totalLevels: number };
  type BackPtr = { prevSum: number; optIdx: number };

  let propStates = new Map<number, PropDpState>([[0, { penalty: 0, totalLevels: 0 }]]);
  const propBackLayers: Map<number, BackPtr>[] = [];

  for (let i = 0; i < propEntries.length; i++) {
    const opts = propEntries[i].options;
    const next = new Map<number, PropDpState>();
    const back = new Map<number, BackPtr>();

    for (const [sum, st] of propStates.entries()) {
      for (let oi = 0; oi < opts.length; oi++) {
        const opt = opts[oi];
        const ns = sum + opt.income;
        const nl = st.totalLevels + opt.level;
        const np = st.penalty + opt.penalty;
        const existing = next.get(ns);
        if (
          !existing ||
          nl > existing.totalLevels ||
          (nl === existing.totalLevels && np < existing.penalty)
        ) {
          next.set(ns, { penalty: np, totalLevels: nl });
          back.set(ns, { prevSum: sum, optIdx: oi });
        }
      }
    }

    propStates = next;
    propBackLayers.push(back);
  }

  // Stage 2 DP: all reachable total passive-item base incomes (0..quantity per item)
  type PasDpState = { penalty: number; totalQty: number };
  let pasStates = new Map<number, PasDpState>([[0, { penalty: 0, totalQty: 0 }]]);
  const pasBackLayers: Map<number, BackPtr>[] = [];

  for (let i = 0; i < ownedPassiveRows.length; i++) {
    const row = ownedPassiveRows[i];
    const next = new Map<number, PasDpState>();
    const back = new Map<number, BackPtr>();

    for (const [sum, st] of pasStates.entries()) {
      for (let q = 0; q <= row.quantity; q++) {
        const ns = sum + q * row.incomePerHour;
        const nq = st.totalQty + q;
        const np = st.penalty + (row.quantity - q) * 5;
        const existing = next.get(ns);
        if (!existing || nq > existing.totalQty || (nq === existing.totalQty && np < existing.penalty)) {
          next.set(ns, { penalty: np, totalQty: nq });
          back.set(ns, { prevSum: sum, optIdx: q });
        }
      }
    }

    pasStates = next;
    pasBackLayers.push(back);
  }

  // Pick global optimum across (properties x passiveItems) hitting closest to 360 GZC/h
  let bestPropSum = -1;
  let bestPasSum = -1;
  let bestErr = Infinity;
  let bestTotalLevels = -1;
  let bestPasQty = -1;
  let bestPenalty = Infinity;

  for (const [propSum, pSt] of propStates.entries()) {
    for (const [pasSum, sSt] of pasStates.entries()) {
      const candTotal = Number(
        (propSum * multFactor + pasSum * eventFactor + fixedNonEditablePerHour).toFixed(2),
      );
      const err = Math.abs(candTotal - targetTotalGzcPerHour);

      if (
        err < bestErr - 0.005 ||
        (Math.abs(err - bestErr) <= 0.005 &&
          (pSt.totalLevels > bestTotalLevels ||
            (pSt.totalLevels === bestTotalLevels &&
              (sSt.totalQty > bestPasQty ||
                (sSt.totalQty === bestPasQty && pSt.penalty + sSt.penalty < bestPenalty)))))
      ) {
        bestErr = err;
        bestPropSum = propSum;
        bestPasSum = pasSum;
        bestTotalLevels = pSt.totalLevels;
        bestPasQty = sSt.totalQty;
        bestPenalty = pSt.penalty + sSt.penalty;
      }
    }
  }

  const chosenPropOpts = propEntries.map((pe) => pe.options[0]);
  if (bestPropSum >= 0) {
    let trace = bestPropSum;
    for (let i = propEntries.length - 1; i >= 0; i--) {
      const ptr = propBackLayers[i].get(trace);
      if (!ptr) break;
      chosenPropOpts[i] = propEntries[i].options[ptr.optIdx];
      trace = ptr.prevSum;
    }
  }

  const chosenPassiveQty = ownedPassiveRows.map((r) => r.quantity);
  if (bestPasSum >= 0) {
    let trace = bestPasSum;
    for (let i = ownedPassiveRows.length - 1; i >= 0; i--) {
      const ptr = pasBackLayers[i].get(trace);
      if (!ptr) break;
      chosenPassiveQty[i] = ptr.optIdx;
      trace = ptr.prevSum;
    }
  }

  const finalPropSum = chosenPropOpts.reduce((s, o) => s + o.income, 0);
  const finalPasSum = ownedPassiveRows.reduce((s, r, i) => s + chosenPassiveQty[i] * r.incomePerHour, 0);
  const finalTotalGzcPerHour = Number(
    (finalPropSum * multFactor + finalPasSum * eventFactor + fixedNonEditablePerHour).toFixed(2),
  );

  const propChanges: {
    slug: string;
    name: string;
    oldLevel: number;
    newLevel: number;
    oldInvested: number;
    newInvested: number;
    oldIncome: number;
    newIncome: number;
  }[] = [];

  const passiveChanges: {
    slug: string;
    name: string;
    oldQty: number;
    newQty: number;
  }[] = [];

  await db.transaction(async (tx) => {
    const [wallet] = await tx
      .select({ balance: wallets.balance })
      .from(wallets)
      .where(eq(wallets.userId, auri.userId))
      .limit(1);
    const balanceNow = wallet?.balance ?? 0;

    for (let i = 0; i < propEntries.length; i++) {
      const entry = propEntries[i];
      const opt = chosenPropOpts[i];
      if (opt.level === entry.startLevel && opt.invested === entry.startInvested) continue;

      const deltaInvested = opt.invested - entry.startInvested;
      const nextBaseIncome = balancedBaseIncomeForSpent(opt.invested, opt.level);

      await tx
        .update(properties)
        .set({
          level: opt.level,
          totalInvested: opt.invested,
          baseIncomePerHour: nextBaseIncome,
          updatedAt: new Date(),
        })
        .where(eq(properties.id, entry.prop.id));

      if (deltaInvested !== 0) {
        await tx.insert(transactions).values({
          userId: auri.userId,
          type: deltaInvested > 0 ? 'property_upgrade' : 'property_downgrade',
          amount: deltaInvested > 0 ? -deltaInvested : Math.abs(deltaInvested),
          balanceAfter: balanceNow,
          description: `Ajuste mezcla 360 GZC/h: ${entry.prop.name} Nv.${entry.startLevel} → Nv.${opt.level}`,
          refId: entry.prop.slug,
        });
      }

      propChanges.push({
        slug: entry.prop.slug,
        name: entry.prop.name,
        oldLevel: entry.startLevel,
        newLevel: opt.level,
        oldInvested: entry.startInvested,
        newInvested: opt.invested,
        oldIncome: entry.startIncome,
        newIncome: opt.income,
      });
    }

    for (let i = 0; i < ownedPassiveRows.length; i++) {
      const row = ownedPassiveRows[i];
      const newQty = chosenPassiveQty[i];
      if (newQty === row.quantity) continue;

      if (newQty <= 0) {
        await tx.delete(playerPassiveItems).where(eq(playerPassiveItems.id, row.rowId));
      } else {
        await tx
          .update(playerPassiveItems)
          .set({ quantity: newQty })
          .where(eq(playerPassiveItems.id, row.rowId));
      }

      passiveChanges.push({
        slug: row.slug,
        name: row.name,
        oldQty: row.quantity,
        newQty,
      });
    }

    await tx
      .insert(gameConfig)
      .values({
        key: AURI_REBALANCE_360_V2_KEY,
        value: JSON.stringify({
          userId: auri.userId,
          nickname: auri.nickname,
          targetTotalGzcPerHour,
          initialTotalGzcPerHour: walletBefore.effectiveTotalIncomePerHour,
          finalTotalGzcPerHour,
          initialPropertiesIncomePerHour: walletBefore.propertiesIncomePerHour,
          finalPropertiesIncomePerHour: finalPropSum,
          initialPassiveItemsIncomePerHour: walletBefore.passiveItemsIncomePerHour,
          finalPassiveItemsIncomePerHour: finalPasSum + boutiqueBase,
          propChanges,
          passiveChanges,
          executedAt: new Date().toISOString(),
        }),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: gameConfig.key });
  });

  console.info(
    `[auri-rebalance-360-v2] ${auri.nickname ?? auri.email}: total ${walletBefore.effectiveTotalIncomePerHour} -> ${finalTotalGzcPerHour} GZC/h | propiedades=${finalPropSum} | pasivos=${finalPasSum + boutiqueBase} | props=${propChanges.map((c) => `${c.slug} Nv.${c.oldLevel}->${c.newLevel}`).join(', ')} | pasivosQuitados=${passiveChanges.map((p) => `${p.slug} ${p.oldQty}->${p.newQty}`).join(', ')}`,
  );
}

export const AURI_REFUND_LAST_PROPERTY_KEY = 'auri_refund_last_property_v1';

export async function refundLastPropertyForAuriOnce(): Promise<void> {
  const [alreadyDone] = await db
    .select({ key: gameConfig.key })
    .from(gameConfig)
    .where(eq(gameConfig.key, AURI_REFUND_LAST_PROPERTY_KEY))
    .limit(1);
  if (alreadyDone) return;

  const allUsers = await db
    .select({
      userId: users.id,
      email: users.email,
      nickname: profiles.nickname,
    })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id));

  const auri =
    allUsers.find((u) => isAuriAdminEmail(u.email)) ??
    allUsers.find((u) => {
      const nick = (u.nickname ?? '').trim().toLowerCase();
      return nick === 'auri' || nick === 'aurii';
    });

  if (!auri) {
    return;
  }

  await db.transaction(async (tx) => {
    const [lastBuyTx] = await tx
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, auri.userId),
          eq(transactions.type, 'property_buy'),
        ),
      )
      .orderBy(desc(transactions.createdAt))
      .limit(1);

    let propToRefund: typeof properties.$inferSelect | undefined;
    let refundAmount = 50000;

    if (lastBuyTx) {
      refundAmount = Math.abs(Number(lastBuyTx.amount || 0));
      const refSlug = lastBuyTx.refId;
      if (refSlug) {
        const [p] = await tx
          .select()
          .from(properties)
          .where(and(eq(properties.ownerUserId, auri.userId), eq(properties.slug, refSlug)))
          .limit(1);
        propToRefund = p;
      }
    }

    if (!propToRefund) {
      const owned = await tx
        .select()
        .from(properties)
        .where(eq(properties.ownerUserId, auri.userId))
        .orderBy(desc(properties.updatedAt))
        .limit(1);
      propToRefund = owned[0];
      if (propToRefund) {
        refundAmount = Math.max(refundAmount, Number(propToRefund.totalInvested || propToRefund.basePrice || 50000));
      }
    }

    if (propToRefund) {
      await tx
        .update(properties)
        .set({
          ownerUserId: null,
          level: 1,
          baseIncomePerHour: 0,
          totalInvested: 0,
          updatedAt: new Date(),
        })
        .where(eq(properties.id, propToRefund.id));
    }

    const [wallet] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userId, auri.userId))
      .limit(1);

    const newBalance = Number(wallet?.balance ?? 0) + refundAmount;
    const newTotalEarned = Number(wallet?.totalEarned ?? 0) + refundAmount;

    await tx
      .update(wallets)
      .set({
        balance: newBalance,
        totalEarned: newTotalEarned,
        updatedAt: new Date(),
      })
      .where(eq(wallets.userId, auri.userId));

    await tx.insert(transactions).values({
      userId: auri.userId,
      type: 'property_refund',
      amount: refundAmount,
      balanceAfter: newBalance,
      description: `Devolución por compra errónea${propToRefund ? ` de ${propToRefund.name}` : ''}`,
      refId: propToRefund?.slug ?? lastBuyTx?.refId ?? 'refund',
    });

    const [prof] = await tx
      .select({ propertiesBoughtCount: profiles.propertiesBoughtCount })
      .from(profiles)
      .where(eq(profiles.userId, auri.userId))
      .limit(1);

    const currentCount = Math.max(0, Number(prof?.propertiesBoughtCount ?? 1) - 1);
    await tx
      .update(profiles)
      .set({ propertiesBoughtCount: currentCount })
      .where(eq(profiles.userId, auri.userId));

    await tx
      .insert(gameConfig)
      .values({
        key: AURI_REFUND_LAST_PROPERTY_KEY,
        value: JSON.stringify({
          refundedProperty: propToRefund?.name ?? lastBuyTx?.refId ?? 'desconocida',
          refundAmount,
          at: new Date().toISOString(),
        }),
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
  });
}


