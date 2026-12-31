import crypto from 'node:crypto';
import express from 'express';
import {
  CAR_ENGINE_TIERS,
  CAR_EXHAUST_TIERS,
  CAR_MODELS_BY_SLUG,
  CAR_NEON_OPTIONS,
  CAR_PAINT_OPTIONS,
  CAR_RIM_COLORS,
  CAR_SPOILER_TIERS,
  CAR_SUSPENSION_TIERS,
  CAR_TINT_TIERS,
  CAR_WHEEL_STYLES,
  CHEST_COUNT,
  CHEST_RESPAWN_HOURS,
  CHURCH_DAILY_CAP,
  CHURCH_DONATION_MAX_SINGLE,
  CHURCH_DONATION_MIN,
  CHURCH_DONATION_STEP,
  CHURCH_RANK_MIN_DONATION,
  DEFAULT_FISHING_HOOK_SLUG,
  DEFAULT_FISHING_ROD_SLUG,
  DEFAULT_GAME_CONFIG,
  DEFAULT_SEA_VESSEL_SLUG,
  FAIRGROUND_COOLDOWN_SECONDS,
  FAIRGROUND_DAILY_CAP,
  FAIRGROUND_MIN_SECONDS,
  FAIRGROUND_RIDES,
  FISHING_HOOKS_BY_SLUG,
  FISHING_RODS_BY_SLUG,
  FISH_SPECIES_BY_SLUG,
  HOURLY_CHEST_RESPAWN_HOURS,
  HIGHWAY_DAILY_GZC_CAP,
  WALK_DAILY_GZC_CAP,
  COMBAT_KILL_REWARD_GZC,
  PLATFORMER_DAILY_GZC_CAP,
  POLLEN_DAILY_SELL_CAP,
  CLAN_COSMETICS_TABLE,
  HUMOR_QUOTES,
  DEFAULT_HUNTING_SHOTGUN_SLUG,
  HUNTING_AMMO_MAX_STOCK,
  HUNTING_AMMO_PACKS,
  HUNTING_AMMO_UNIT_PRICE,
  HUNTING_SHOTGUNS_BY_SLUG,
  FISH_DAILY_SELL_CAP,
  HUNT_DAILY_SELL_CAP,
  SEA_VESSELS,
  SEA_VESSELS_BY_SLUG,
  SEA_VOYAGE_COOLDOWN_SECONDS,
  getDailyResetWindow,
  getWeeklyResetWindow,
  HUNT_SPECIES_BY_SLUG,
  MEGALODON_PITY_THRESHOLD,
  MEGALODON_SLUG,
  SEED_CLANS,
  SEED_EVENTS,
  SEED_MISSIONS,
  SEED_PASSIVE_ITEMS,
  SEED_PREDICTIONS,
  SEED_PROPERTIES,
  SEED_SHOP_ITEMS,
  computeChurchBasePerHour,
  computeChurchRankBonusPerHour,
  computeCarServiceCost,
  computeHighwayRewardGzc,
  computeHighwayWearAndFuel,
  computeLevelFromXp,
  computeSeaVoyageRewardGzc,
  computeTitleFromPrestige,
  createDefaultFishingGearState,
  createDefaultHuntingGearState,
  getCarHighwayBonus,
  getChurchRankTitle,
  getEffectiveFishingTier,
  getSeaVesselDef,
  GROW_POLLEN_YIELD_MAX,
  GROW_POLLEN_YIELD_MIN,
  GROW_POT_COUNT,
  GROW_SEED_COST,
  GROW_TOTAL_MS,
  POLLEN_MAX_SELL_PRICE,
  POLLEN_MIN_SELL_PRICE,
  TOWN_NPC_NAMES,
  computeAdvancedPotState,
  createDefaultGrowPots,
  getNpcPollenUnitPrice,
  getPropertyMaxLevel,
  isHourlyChestSlot,
  BOUTIQUE_ITEM_INCOME_PER_HOUR,
  balancedBaseIncomeForSpent,
  balancedPropertyIncomeForPrice,
  effectivePropertyIncome,
  propertyIncomeAtLevel,
  propertyUpgradeCost,
  rollRandomHuntCatch,
} from './shared/constants.ts';
import {
  MINE_DAILY_SELL_CAP,
  MINE_ORES_BY_TYPE,
  MINE_PICKAXES_BY_SLUG,
  computeBreakDurationSeconds,
  getBaseBlockAt,
  getOreInventoryTotalValue,
  isMineBedrock,
  isMineInBounds,
  isMineSafeZoneProtectedBlock,
  isMineableBlock,
  type MineOreType,
  type MinePickaxeSlug,
} from './shared/mine.ts';
import {
  ABYSS_BOSSES,
  ABYSS_BOSS_BY_ID,
  ABYSS_SPECIES,
  ABYSS_SPECIES_BY_SLUG,
  SUBMARINE_BOSS_TRIGGER_GZC,
  SUBMARINE_DAILY_CAP,
  SUBMARINE_MAX_DEPTH,
  SUBMARINE_MIN_DEPTH,
  type AbyssBossId,
} from './shared/submarine.ts';
import {
  SUPERMARKET_DAILY_CAP,
  computeCheckoutRewardGzc,
  computeThiefCatchRewardGzc,
} from './shared/supermarket.ts';
import {
  PINE_TEMPLE_DAILY_CAP,
  computePineTempleRewardGzc,
  getPineTempleMedal,
} from './shared/pineTemple.ts';
import { PLATFORMER_LEVELS, getPlatformerLevel } from './shared/platformer.ts';
import {
  DECOR_CATALOG_BY_ID,
  EXPANSION_WINGS_BY_ID,
  FLOOR_FINISHES_BY_ID,
  WALL_FINISHES_BY_ID,
  createDefaultSafehouseLayout,
  normalizeSafehouseLayout,
  type SafehouseExpansionId,
  type SafehouseLayoutState,
} from './shared/safehouseLayout.ts';
import {
  FEED_PURCHASE_PACKAGES,
  FORAGE_HARVEST_COOLDOWN_MS,
  GESTATION_DURATION_MS,
  LIVESTOCK_FACILITIES,
  LIVESTOCK_PRODUCTS,
  LIVESTOCK_PRODUCTS_BY_ID,
  LIVESTOCK_BIRTH_RECOVERY_DAYS,
  LIVESTOCK_SPECIES_BY_ID,
  MAX_OFFSPRING_PER_BIRTH,
  PRODUCING_FACILITY_IDS,
  advanceLivestockParcelState,
  applyLivestockFeedRation,
  buildLivestockParcelSummary,
  computeLivestockEconomics,
  computeMercadonaMarketQuotes,
  computeWelfarePct,
  createInitialLivestockFarmState,
  formatLivestockParcelName,
  LIVESTOCK_PARCEL_PRICE,
  getActiveBreedMinRemainingSec,
  getAllSpeciesCapacities,
  getCleanMaintenanceCostGzc,
  getFacilityUpgradeCost,
  getFeedMaxKg,
  getFreeForageGainKg,
  getMotherRecoveryRemainingSec,
  getPendingUnitsByFacility,
  getSpeciesCapacity,
  getStorageMaxUnits,
  getStorageUsedUnits,
  getTotalPendingUnits,
  getWaterRefillCostGzc,
  type LivestockFarmState,
  type LivestockParcelDetailResponse,
  type LivestockProductId,
  type LivestockSpeciesId,
  type ProducingFacilityId,
} from './shared/livestock.ts';
import {
  FOREST_CHESTS,
  FOREST_ENEMY_SPAWNS,
  FOREST_ITEMS,
  FOREST_QUESTS,
  countDungeonRelics,
  createInitialLostForestState,
  sanitizeLostForestSavePatch,
  syncLostForestSealProgress,
  ensureWeeklyLostForestState,
  LOST_FOREST_ENEMY_KILL_GZC,
  LOST_FOREST_ENEMY_DAILY_GZC_CAP,
  type LostForestSaveState,
} from './shared/lostForest.ts';
import {
  BACKDOOMS_ESCAPE_BONUS_GZC,
  BACKDOOMS_NORMAL_CHEST_GZC,
  generateBackdoomsMap,
  getBackdoomsDayInfo,
} from './shared/backdooms.ts';
import {
  AREA_SUR_GROCERY_MAP,
  AREA_SUR_MOVIE_MAP,
  BOWLING_GAME_PRICE,
  createInitialAreaSurState,
  findAreaSurCatalogItem,
  sanitizeAreaSurSavePatch,
  type AreaSurSaveState,
} from './shared/areaSur.ts';
import {
  pickRandomChestSpot,
  resolveSalonGame,
  rollChestLoot,
  rollClanCosmetic,
  rollRandomFishCatch,
} from './db/service.ts';
import {
  CLAN_CONTRIBUTION_MAX_GZC,
  CLAN_CONTRIBUTION_MIN_GZC,
  CLAN_DAILY_CAP,
  CLAN_DONATION_STEP,
  CLAN_LEAVE_FEE_GZC,
  computeClanMemberIncomeBreakdown,
  computeClanPassiveBreakdown,
  validateClanContributionAmount,
} from './shared/clans.ts';
import type {
  BootstrapResponse,
  ChatMessage,
  ChestInfo,
  ClanChestInfo,
  ClanDonorEntry,
  ClanInfo,
  ClanMemberEntry,
  ClanMembershipInfo,
  GameEventInfo,
  GameHistoryEntry,
  GrowPotInfo,
  HighwayLeaderboardEntry,
  MissionInfo,
  OnlinePlayer,
  PassiveItemInfo,
  PlatformerLevelProgressInfo,
  PlayerCarInfo,
  PlayerClanCosmeticInfo,
  PlayerFishEntry,
  PlayerFishingGearState,
  PlayerHuntEntry,
  PlayerHuntingGearState,
  PlayerProfile,
  PlayerSeaVesselInfo,
  PredictionInfo,
  PropertyInfo,
  SeaPortStateResponse,
  ShopItemInfo,
  TransactionEntry,
  WalletInfo,
  GameConfig,
} from './shared/types.ts';
import {
  DEFAULT_WORLD_TIME_CONTROL,
  type WorldTimeControlState,
} from './shared/worldTime.ts';
import {
  DEFAULT_WORLD_WEATHER_CONTROL,
  type WorldWeatherControlState,
} from './shared/worldWeather.ts';

export interface PlayerActivityOnlinePlayer {
  userId: number;
  nickname: string;
  activity: string | null;
  roomCode: string;
}

export interface PlayerActivityStep {
  id: string;
  timestamp: string;
  eventType: 'join' | 'activity' | 'tx' | 'leave';
  category: string;
  label: string;
  detail: string;
  amountGzc: number | null;
}

export interface PlayerActivitySummaryPart {
  category: string;
  label: string;
  amountGzc: number | null;
  count: number;
}

export interface PlayerActivitySession {
  id: string;
  userId: number;
  nickname: string;
  startedAt: string;
  endedAt: string;
  isLive: boolean;
  endedByLeave: boolean;
  totalNetGzc: number;
  summaryText: string;
  summaryParts: PlayerActivitySummaryPart[];
  steps: PlayerActivityStep[];
}

export interface PlayerActivityResponse {
  ok: true;
  hours: number;
  generatedAt: string;
  onlineNow: PlayerActivityOnlinePlayer[];
  sessions: PlayerActivitySession[];
}

export interface DemoWorldTimeHooks {
  getWorldTime: () => WorldTimeControlState;
  applyWorldTimeAction: (
    payload: unknown,
  ) => Promise<{ ok: true; worldTime: WorldTimeControlState; serverTimeMs: number } | { ok: false; error: string }>;
  getWorldWeather?: () => WorldWeatherControlState;
  applyWorldWeatherAction?: (
    payload: unknown,
  ) => Promise<
    { ok: true; worldWeather: WorldWeatherControlState; serverTimeMs: number } | { ok: false; error: string }
  >;
  getPlayerActivity?: (params: { userId?: number; hours: number }) => PlayerActivityResponse;
}

export const DEMO_UID = 'demo-local-user';
export const DEMO_TOKEN = 'demo-local-token';

export const isDevDemoMode =
  !process.env['SQL_HOST'] && process.env['NODE_ENV'] !== 'production';

interface DemoState {
  profile: PlayerProfile;
  balance: number;
  vaultBalance: number;
  totalEarned: number;
  totalSpent: number;
  lastIncomeCollectedAt: string;
  incomeCapHours: number;
  incomeMultiplierPct: number;
  missionBonusPct: number;
  churchTotalDonated: number;
  churchDonationsCount: number;
  churchDonatedToday: number;
  jerezChurchTotalDonated: number;
  jerezChurchDonationsCount: number;
  jerezChurchDonatedToday: number;
  fairgroundEarnedToday: number;
  fairgroundLastClaimAt: number;
  clanJoinInvestedBaseline: number;
  clanTotalContributed: number;
  clanDonatedToday: number;
  clanDonatedDayKey: string;
  clanJoinedAt: string | null;
  clanDonationsByClanId: Map<number, Map<number, { name: string; totalDonated: number }>>;
  clans: ClanInfo[];
  properties: PropertyInfo[];
  passiveItems: PassiveItemInfo[];
  shopItems: ShopItemInfo[];
  missions: MissionInfo[];
  events: GameEventInfo[];
  chests: ChestInfo[];
  clanChest: ClanChestInfo;
  clanCosmetics: PlayerClanCosmeticInfo[];
  fishInventory: PlayerFishEntry[];
  fishingGear: PlayerFishingGearState;
  huntInventory: PlayerHuntEntry[];
  huntingGear: PlayerHuntingGearState;
  growPots: GrowPotInfo[];
  cars: PlayerCarInfo[];
  platformerProgress: PlatformerLevelProgressInfo[];
  transactions: TransactionEntry[];
  gameHistory: GameHistoryEntry[];
  predictions: PredictionInfo[];
  messages: ChatMessage[];
  nextId: number;
  fishingSessions: Map<string, { speciesSlug: string; weightGrams: number; valueGzc: number; practice?: boolean }>;
  huntingSessions: Map<
    string,
    { speciesSlug: string; weightGrams: number; valueGzc: number; loadedAmmo: number; practice?: boolean; forcedDemo?: boolean }
  >;
  fishSoldToday: number;
  fishSoldDayKey: string;
  huntSoldToday: number;
  huntSoldDayKey: string;
  highwayEarnedToday: number;
  highwayDayKey: string;
  walkEarnedToday: number;
  walkDayKey: string;
  platformerEarnedToday: number;
  platformerDayKey: string;
  pollenSoldToday: number;
  pollenDayKey: string;
  clanBattleWonToday: number;
  clanBattleDayKey: string;
  highwayBest: HighwayLeaderboardEntry | null;
  highwaySessions: Map<string, { carId: number; modelSlug: string; paintColor: string; startedAt: number }>;
  seaVessels: PlayerSeaVesselInfo[];
  seaEarnedToday: number;
  seaDayKey: string;
  seaBestScore: number;
  seaBestDistanceMeters: number;
  seaTotalVoyages: number;
  seaLastCompleteAt: number;
  missionsDayKey: string;
  missionsWeekKey: string;
  chestOpenedAt: Map<number, string>;
  clanChestOpenedAt: string | null;
  adminConfig: GameConfig;
  isSuspended: boolean;
}

function createInitialDemoState(): DemoState {
  const nowIso = new Date().toISOString();
  const usedCoords = new Set<string>();

  const clans: ClanInfo[] = SEED_CLANS.map((c, idx) => {
    const breakdown = computeClanPassiveBreakdown(0, 0);
    return {
      id: idx + 1,
      slug: c.slug,
      name: c.name,
      description: c.description,
      specialty: c.specialty,
      color: c.color,
      secondaryColor: c.secondaryColor,
      shieldIcon: c.shieldIcon,
      bonusType: c.bonusType,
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
      winsCount: 0,
      lossesCount: 0,
      memberCount: 0,
      territoriesCount: 0,
    };
  });

  const properties: PropertyInfo[] = SEED_PROPERTIES.map((p, idx) => {
    const neighborOwner =
      p.slug === 'casa-de-auri'
        ? { userId: 901, name: 'Marisol de la Sierra', clanSlug: 'alcornoques', clanColor: '#2E6F40' }
        : p.slug === 'casa-de-fran'
          ? { userId: 902, name: 'Curro El Corzo', clanSlug: 'corzos', clanColor: '#8B5A2B' }
          : null;
    return {
      id: idx + 1,
      slug: p.slug,
      name: p.name,
      zone: p.zone,
      description: p.description,
      humorTag: p.humorTag,
      category: p.category,
      basePrice: p.basePrice,
      effectivePrice: p.basePrice,
      baseIncomePerHour: balancedPropertyIncomeForPrice(p.basePrice),
      currentIncomePerHour: balancedPropertyIncomeForPrice(p.basePrice),
      upgradeCost: propertyUpgradeCost(p.basePrice, 1),
      prestigeReward: p.prestigeReward,
      unlockLevel: p.unlockLevel,
      mapX: p.mapX,
      mapY: p.mapY,
      width: p.width,
      height: p.height,
      imageKey: p.imageKey,
      ownerUserId: neighborOwner?.userId ?? null,
      ownerName: neighborOwner?.name ?? null,
      ownerClanSlug: neighborOwner?.clanSlug ?? null,
      ownerClanColor: neighborOwner?.clanColor ?? null,
      level: neighborOwner ? 2 : 1,
      totalInvested: neighborOwner ? p.basePrice : 0,
    };
  });

  const passiveItems: PassiveItemInfo[] = SEED_PASSIVE_ITEMS.map((item, idx) => ({
    id: idx + 1,
    slug: item.slug,
    name: item.name,
    description: item.description,
    humorTag: item.humorTag,
    category: item.category,
    price: item.price,
    effectivePrice: item.price,
    incomePerHour: item.incomePerHour,
    maxOwned: item.maxOwned,
    ownedQty: 0,
    prestigeBonus: item.prestigeBonus,
    iconName: item.iconName,
    unlockLevel: item.unlockLevel,
  }));

  const shopItems: ShopItemInfo[] = SEED_SHOP_ITEMS.map((item, idx) => ({
    id: idx + 1,
    slug: item.slug,
    name: item.name,
    description: item.description,
    category: item.category,
    price: item.price,
    effectType: item.effectType,
    effectValue: item.effectValue,
    iconName: item.iconName,
    clanSlug: item.clanSlug,
    color: item.color,
    owned: false,
    equipped: false,
  }));

  const missions: MissionInfo[] = SEED_MISSIONS.map((m, idx) => ({
    id: idx + 1,
    slug: m.slug,
    title: m.title,
    description: m.description,
    period: m.period,
    metric: m.metric,
    target: m.target,
    progress: 0,
    completed: false,
    claimed: false,
    rewardGzc: m.rewardGzc,
    rewardPrestige: m.rewardPrestige,
    rewardTitle: m.rewardTitle,
  }));

  const events: GameEventInfo[] = SEED_EVENTS.map((ev, idx) => ({
    id: idx + 1,
    slug: ev.slug,
    name: ev.name,
    description: ev.description,
    humorQuote: ev.humorQuote,
    zone: ev.zone,
    bonusType: ev.bonusType,
    bonusPct: ev.bonusPct,
    startsAt: nowIso,
    endsAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
    active: true,
  }));

  const chests: ChestInfo[] = Array.from({ length: CHEST_COUNT }, (_, slotIndex) => {
    const spot = pickRandomChestSpot(usedCoords);
    usedCoords.add(`${spot.x},${spot.y}`);
    const hourly = isHourlyChestSlot(slotIndex);
    return {
      id: slotIndex + 1,
      slotIndex,
      mapX: spot.x,
      mapY: spot.y,
      zone: spot.zone,
      available: true,
      respawnAt: null,
      lastReward: null,
      lastRarity: null,
      kind: hourly ? 'hourly' : 'daily',
      respawnHours: hourly ? HOURLY_CHEST_RESPAWN_HOURS : CHEST_RESPAWN_HOURS,
    };
  });

  const clanSpot = pickRandomChestSpot(usedCoords);
  const clanChest: ClanChestInfo = {
    id: 1,
    mapX: clanSpot.x,
    mapY: clanSpot.y,
    zone: clanSpot.zone,
    available: true,
    respawnAt: null,
    lastItemSlug: null,
  };

  const platformerProgress: PlatformerLevelProgressInfo[] = PLATFORMER_LEVELS.map((lvl) => ({
    levelId: lvl.id,
    unlocked: lvl.id === 1 || lvl.id === 5 || lvl.id === 9,
    completed: false,
    bestCoins: 0,
    timesCompleted: 0,
    cooldownSec: 0,
  }));

  const predictions: PredictionInfo[] = SEED_PREDICTIONS.map((p, idx) => ({
    id: idx + 1,
    title: p.title,
    options: p.options,
    status: 'open',
    winningOption: null,
    multiplierPct: p.multiplierPct,
    closesAt: new Date(Date.now() + 3 * 86400_000).toISOString(),
    myBets: [],
  }));

  return {
    profile: {
      id: 1,
      userId: 1,
      username: 'demo',
      nickname: 'Vecino Demo',
      avatarStyle: 'vecino',
      shirtColor: '#C2522C',
      hatStyle: 'ninguno',
      accessory: 'ninguno',
      favoriteColor: '#C2522C',
      clanId: null,
      level: 1,
      xp: 0,
      prestige: 0,
      title: 'Forastero',
      posX: 930,
      posY: 620,
      roomCode: 'global',
      totalBetsWon: 0,
      totalBetsPlayed: 0,
      tournamentsWon: 0,
      propertiesBoughtCount: 0,
      visitedZones: ['alameda'],
      onboardingDone: true,
      ammo: 120,
      safehousePropertyId: null,
      pollenGrams: 0,
      lastDailyClaimAt: null,
    },
    balance: 1_000_000,
    vaultBalance: 0,
    totalEarned: 1_000_000,
    totalSpent: 0,
    lastIncomeCollectedAt: new Date(Date.now() - 3600_000).toISOString(),
    incomeCapHours: 24,
    incomeMultiplierPct: 0,
    missionBonusPct: 0,
    churchTotalDonated: 0,
    churchDonationsCount: 0,
    churchDonatedToday: 0,
    jerezChurchTotalDonated: 0,
    jerezChurchDonationsCount: 0,
    jerezChurchDonatedToday: 0,
    fairgroundEarnedToday: 0,
    fairgroundLastClaimAt: 0,
    clans,
    properties,
    passiveItems,
    shopItems,
    missions,
    events,
    chests,
    clanChest,
    clanCosmetics: [],
    fishInventory: [],
    fishingGear: createDefaultFishingGearState(),
    huntInventory: [],
    huntingGear: createDefaultHuntingGearState(),
    growPots: createDefaultGrowPots(),
    cars: [],
    platformerProgress,
    transactions: [
      {
        id: 1,
        type: 'starter',
        amount: 1_000_000,
        balanceAfter: 1_000_000,
        description: 'Saldo inicial del modo demo local para pruebas (no afecta al servidor real)',
        createdAt: nowIso,
      },
    ],
    gameHistory: [],
    predictions,
    messages: [
      {
        id: 1,
        roomCode: 'global',
        userId: 1,
        senderName: 'Alcalá Demo',
        clanSlug: null,
        clanColor: '#C2522C',
        body: 'Modo demo local activo: aquí puedes probar cambios sin afectar a la app original.',
        createdAt: nowIso,
      },
    ],
    nextId: 100,
    fishingSessions: new Map(),
    huntingSessions: new Map(),
    fishSoldToday: 0,
    fishSoldDayKey: getDailyResetWindow().dayKey,
    huntSoldToday: 0,
    huntSoldDayKey: getDailyResetWindow().dayKey,
    highwayEarnedToday: 0,
    highwayDayKey: getDailyResetWindow().dayKey,
    walkEarnedToday: 0,
    walkDayKey: getDailyResetWindow().dayKey,
    platformerEarnedToday: 0,
    platformerDayKey: getDailyResetWindow().dayKey,
    pollenSoldToday: 0,
    pollenDayKey: getDailyResetWindow().dayKey,
    clanBattleWonToday: 0,
    clanBattleDayKey: getDailyResetWindow().dayKey,
    clanJoinInvestedBaseline: 0,
    clanTotalContributed: 0,
    clanDonatedToday: 0,
    clanDonatedDayKey: getDailyResetWindow().dayKey,
    clanJoinedAt: null,
    clanDonationsByClanId: new Map(),
    highwayBest: null,
    highwaySessions: new Map(),
    seaVessels: [
      {
        id: 1,
        modelSlug: DEFAULT_SEA_VESSEL_SLUG,
        paintColor: getSeaVesselDef(DEFAULT_SEA_VESSEL_SLUG).hullColor,
        isActive: true,
        purchasedAt: nowIso,
      },
    ],
    seaEarnedToday: 0,
    seaDayKey: getDailyResetWindow().dayKey,
    seaBestScore: 0,
    seaBestDistanceMeters: 0,
    seaTotalVoyages: 0,
    seaLastCompleteAt: 0,
    missionsDayKey: getDailyResetWindow().dayKey,
    missionsWeekKey: getWeeklyResetWindow().weekKey,
    chestOpenedAt: new Map<number, string>(),
    clanChestOpenedAt: null as string | null,
    adminConfig: { ...DEFAULT_GAME_CONFIG },
    isSuspended: false,
  };
}

const demoState = createInitialDemoState();

export function getDemoOnlinePlayer(): OnlinePlayer {
  const clan = demoState.clans.find((c) => c.id === demoState.profile.clanId) ?? null;
  return {
    uid: DEMO_UID,
    userId: 1,
    username: demoState.profile.username,
    nickname: demoState.profile.nickname,
    clanSlug: clan?.slug ?? null,
    clanColor: clan?.color ?? null,
    avatarStyle: demoState.profile.avatarStyle,
    shirtColor: demoState.profile.shirtColor,
    hatStyle: demoState.profile.hatStyle,
    posX: demoState.profile.posX,
    posY: demoState.profile.posY,
    yaw: 0,
    hp: 100,
    carId: null,
    carColor: null,
    carName: null,
    carHeading: 0,
    vesselSlug: null,
    vesselHeading: 0,
    activity: null,
    roomCode: demoState.profile.roomCode,
  };
}

export function creditDemoCombatKill(method: 'car' | 'weapon'): number {
  demoState.balance += COMBAT_KILL_REWARD_GZC;
  demoState.totalEarned += COMBAT_KILL_REWARD_GZC;
  recordTx(
    'combat_kill',
    COMBAT_KILL_REWARD_GZC,
    method === 'car'
      ? `Eliminación con coche (+${COMBAT_KILL_REWARD_GZC} GZC)`
      : `Eliminación con arma (+${COMBAT_KILL_REWARD_GZC} GZC)`,
  );
  bumpMission('earn_gzc', COMBAT_KILL_REWARD_GZC);
  return demoState.balance;
}

function recordTx(type: string, amount: number, description: string) {
  demoState.transactions.unshift({
    id: demoState.nextId++,
    type,
    amount,
    balanceAfter: demoState.balance,
    description,
    createdAt: new Date().toISOString(),
  });
  if (demoState.transactions.length > 60) demoState.transactions.length = 60;
}

export function getDemoTransactions(): {
  userId: number;
  nickname: string;
  transactions: TransactionEntry[];
} {
  return {
    userId: 1,
    nickname: demoState.profile.nickname || 'Vecino Demo',
    transactions: demoState.transactions.map((t) => ({ ...t })),
  };
}

function demoTotalFunds(): number {
  return demoState.balance + demoState.vaultBalance;
}

function debitDemoTotal(amount: number): boolean {
  const cost = Math.max(0, amount);
  if (demoTotalFunds() < cost) return false;
  const fromCash = Math.min(demoState.balance, cost);
  demoState.balance -= fromCash;
  demoState.vaultBalance -= cost - fromCash;
  return true;
}

function addXp(xp: number, prestige: number) {
  demoState.profile.xp += Math.max(0, xp);
  demoState.profile.prestige += Math.max(0, prestige);
  demoState.profile.level = computeLevelFromXp(demoState.profile.xp);
  demoState.profile.title = computeTitleFromPrestige(demoState.profile.prestige);
}

function syncDemoDailyResets() {
  const { start: dailyStart, dayKey } = getDailyResetWindow();
  const { weekKey } = getWeeklyResetWindow();
  const dailyStartMs = dailyStart.getTime();
  const nowMs = Date.now();

  if (demoState.missionsDayKey !== dayKey) {
    demoState.missionsDayKey = dayKey;
    for (const m of demoState.missions) {
      if (m.period === 'daily') {
        m.progress = 0;
        m.completed = false;
        m.claimed = false;
      }
    }
  }
  if (demoState.missionsWeekKey !== weekKey) {
    demoState.missionsWeekKey = weekKey;
    for (const m of demoState.missions) {
      if (m.period === 'weekly') {
        m.progress = 0;
        m.completed = false;
        m.claimed = false;
      }
    }
  }

  for (const c of demoState.chests) {
    if (isHourlyChestSlot(c.slotIndex)) continue;
    const openedIso = demoState.chestOpenedAt.get(c.id);
    const openedMs = openedIso ? new Date(openedIso).getTime() : 0;
    const respawnMs = c.respawnAt ? new Date(c.respawnAt).getTime() : 0;
    if (!openedMs || openedMs < dailyStartMs || !respawnMs || respawnMs <= nowMs) {
      c.respawnAt = null;
    }
  }

  const clanOpenedMs = demoState.clanChestOpenedAt ? new Date(demoState.clanChestOpenedAt).getTime() : 0;
  const clanRespawnMs = demoState.clanChest.respawnAt ? new Date(demoState.clanChest.respawnAt).getTime() : 0;
  if (!clanOpenedMs || clanOpenedMs < dailyStartMs || !clanRespawnMs || clanRespawnMs <= nowMs) {
    demoState.clanChest.respawnAt = null;
  }

  if (demoState.clanDonatedDayKey !== dayKey) {
    demoState.clanDonatedDayKey = dayKey;
    demoState.clanDonatedToday = 0;
  }
}

function bumpMission(metric: string, delta: number, absoluteValue?: number) {
  syncDemoDailyResets();
  for (const m of demoState.missions) {
    if (m.metric !== metric || m.claimed) continue;
    m.progress =
      absoluteValue !== undefined
        ? Math.max(m.progress, absoluteValue)
        : Math.min(m.target, m.progress + delta);
    if (m.progress >= m.target) m.completed = true;
  }
}

function computeWallet(): WalletInfo {
  const userClan = demoState.clans.find((c) => c.id === demoState.profile.clanId) ?? null;
  const propertiesIncomePerHour = demoState.properties
    .filter((p) => p.ownerUserId === 1)
    .reduce((sum, p) => sum + p.currentIncomePerHour, 0);
  const boutiqueIncomePerHour =
    demoState.shopItems.filter((item) => item.category === 'boutique' && item.owned).length *
    BOUTIQUE_ITEM_INCOME_PER_HOUR;
  const passiveItemsIncomePerHour =
    demoState.passiveItems.reduce(
      (sum, item) => sum + item.incomePerHour * item.ownedQty,
      0,
    ) + boutiqueIncomePerHour;
  const clanCosmeticsIncomePerHour = demoState.clanCosmetics.reduce(
    (sum, c) => sum + c.incomePerHour * c.quantity,
    0,
  );
  const churchRank = demoState.churchTotalDonated >= CHURCH_RANK_MIN_DONATION ? 1 : null;
  const churchIncomePerHour =
    computeChurchBasePerHour(demoState.churchTotalDonated) +
    computeChurchRankBonusPerHour(churchRank, demoState.churchTotalDonated);
  const clanIncomeBonusPct = 0;
  const clanMembership = computeDemoClanMembership(userClan);
  const clanPassiveIncomePerHour = clanMembership?.personalTotalIncomePerHour ?? 0;
  const propsEffective =
    propertiesIncomePerHour * (1 + (demoState.incomeMultiplierPct + clanIncomeBonusPct) / 100);
  const passivesEffective = passiveItemsIncomePerHour + clanCosmeticsIncomePerHour;
  const effectiveTotalIncomePerHour = Number(
    (propsEffective + passivesEffective + clanPassiveIncomePerHour + churchIncomePerHour).toFixed(2),
  );
  const elapsedHours = Math.min(
    demoState.incomeCapHours,
    Math.max(0, (Date.now() - new Date(demoState.lastIncomeCollectedAt).getTime()) / 3600_000),
  );
  return {
    balance: demoState.balance,
    vaultBalance: demoState.vaultBalance,
    lastIncomeCollectedAt: demoState.lastIncomeCollectedAt,
    incomeCapHours: demoState.incomeCapHours,
    incomeMultiplierPct: demoState.incomeMultiplierPct,
    missionBonusPct: demoState.missionBonusPct,
    totalEarned: demoState.totalEarned,
    totalSpent: demoState.totalSpent,
    propertiesIncomePerHour,
    passiveItemsIncomePerHour,
    clanCosmeticsIncomePerHour,
    clanPassiveIncomePerHour,
    churchIncomePerHour,
    churchTotalDonated: demoState.churchTotalDonated,
    churchRank,
    clanIncomeBonusPct,
    effectiveTotalIncomePerHour,
    pendingIncome: Math.floor(effectiveTotalIncomePerHour * elapsedHours),
    elapsedHours,
  };
}

function computeDemoClanMembership(clan: ClanInfo | null): ClanMembershipInfo | null {
  if (!clan) return null;
  const personal = computeClanMemberIncomeBreakdown({
    memberCount: clan.memberCount,
    clanTotalInvestedGzc: clan.investedGzc,
    joinInvestedBaseline: demoState.clanJoinInvestedBaseline,
  });
  return {
    clanId: clan.id,
    joinedInvestedBaseline: personal.joinInvestedBaseline,
    eligibleInvestedGzc: personal.eligibleInvestedGzc,
    personalMemberIncomePerHour: personal.memberIncomePerHour,
    personalInvestmentIncomePerHour: personal.investmentIncomePerHour,
    personalTotalIncomePerHour: personal.totalIncomePerHour,
    totalContributed: demoState.clanTotalContributed,
    donatedToday: demoState.clanDonatedToday,
    dailyCap: CLAN_DAILY_CAP,
    step: CLAN_DONATION_STEP,
    minDonation: CLAN_CONTRIBUTION_MIN_GZC,
    maxSingleDonation: CLAN_CONTRIBUTION_MAX_GZC,
    leaveFeeGzc: CLAN_LEAVE_FEE_GZC,
    joinedAt: demoState.clanJoinedAt ?? new Date().toISOString(),
  };
}

function recordDemoClanDonation(clanId: number, userId: number, name: string, amount: number) {
  let inner = demoState.clanDonationsByClanId.get(clanId);
  if (!inner) {
    inner = new Map();
    demoState.clanDonationsByClanId.set(clanId, inner);
  }
  const existing = inner.get(userId);
  if (existing) {
    existing.name = name;
    existing.totalDonated += amount;
  } else {
    inner.set(userId, { name, totalDonated: amount });
  }
}

function buildDemoEnrichedClan(c: ClanInfo): ClanInfo {
  const rawDonors = demoState.clanDonationsByClanId.get(c.id);
  const donors: ClanDonorEntry[] = rawDonors
    ? [...rawDonors.entries()]
        .map(([userId, d]) => ({
          userId,
          name: d.name,
          totalDonated: d.totalDonated,
          rank: 0,
          isCurrentMember: userId === demoState.profile.userId && demoState.profile.clanId === c.id,
        }))
        .filter((d) => d.totalDonated > 0)
        .sort((a, b) => b.totalDonated - a.totalDonated || a.userId - b.userId)
        .map((d, idx) => ({ ...d, rank: idx + 1 }))
    : [];

  const members: ClanMemberEntry[] = [];
  if (demoState.profile.clanId === c.id) {
    members.push({
      userId: demoState.profile.userId,
      name: demoState.profile.nickname,
      title: demoState.profile.title,
      level: demoState.profile.level,
      totalContributed: demoState.clanTotalContributed,
      joinedAt: demoState.clanJoinedAt ?? new Date().toISOString(),
    });
  }

  return {
    ...c,
    topDonor: donors[0] ?? null,
    donors,
    members,
  };
}

function buildBootstrap(): BootstrapResponse {
  syncDemoDailyResets();
  const rawClan = demoState.clans.find((c) => c.id === demoState.profile.clanId) ?? null;
  const clan = rawClan ? buildDemoEnrichedClan(rawClan) : null;
  const clanMembership = computeDemoClanMembership(rawClan);
  const now = Date.now();
  const { start: dailyStart } = getDailyResetWindow();
  const dailyStartMs = dailyStart.getTime();
  const chests = demoState.chests.map((c) => {
    const isHourly = isHourlyChestSlot(c.slotIndex);
    const available = isHourly
      ? !c.respawnAt || new Date(c.respawnAt).getTime() <= now
      : (() => {
          const openedIso = demoState.chestOpenedAt.get(c.id);
          const openedMs = openedIso ? new Date(openedIso).getTime() : 0;
          return !openedMs || openedMs < dailyStartMs || !c.respawnAt || new Date(c.respawnAt).getTime() <= now;
        })();
    return {
      ...c,
      respawnAt: available ? null : c.respawnAt,
      available,
    };
  });
  const clanOpenedMs = demoState.clanChestOpenedAt ? new Date(demoState.clanChestOpenedAt).getTime() : 0;
  const clanChestAvailable =
    !clanOpenedMs ||
    clanOpenedMs < dailyStartMs ||
    !demoState.clanChest.respawnAt ||
    new Date(demoState.clanChest.respawnAt).getTime() <= now;
  const clanChest = {
    ...demoState.clanChest,
    respawnAt: clanChestAvailable ? null : demoState.clanChest.respawnAt,
    available: clanChestAvailable,
  };
  const dailyAvailable =
    !demoState.profile.lastDailyClaimAt ||
    new Date(demoState.profile.lastDailyClaimAt).getTime() < dailyStartMs;

  return {
    user: {
      id: 1,
      uid: DEMO_UID,
      email: 'demo@alcala.local',
      isAdmin: true,
      isSuspended: demoState.isSuspended,
    },
    profile: { ...demoState.profile },
    wallet: computeWallet(),
    clan,
    clanMembership,
    clans: demoState.clans.map((c) => buildDemoEnrichedClan(c)),
    properties: demoState.properties.map((p) => ({
      ...p,
      name: formatLivestockParcelName(p.slug, p.name, p.ownerName),
    })),
    passiveItems: demoState.passiveItems.map((i) => ({ ...i })),
    shopItems: demoState.shopItems.map((s) => ({ ...s })),
    missions: demoState.missions.map((m) => ({ ...m })),
    events: demoState.events.map((e) => ({ ...e })),
    chests,
    clanChest,
    clanCosmetics: CLAN_COSMETICS_TABLE.map((c) => {
      const owned = demoState.clanCosmetics.find((dc) => dc.slug === c.slug);
      return {
        ...c,
        quantity: owned?.quantity ?? 0,
      };
    }),
    fishInventory: demoState.fishInventory.map((f) => ({ ...f })),
    fishingGear: {
      equippedRodSlug: demoState.fishingGear.equippedRodSlug,
      equippedHookSlug: demoState.fishingGear.equippedHookSlug,
      effectiveTier: getEffectiveFishingTier(
        demoState.fishingGear.equippedRodSlug,
        demoState.fishingGear.equippedHookSlug,
      ),
      castsSinceLegendary: demoState.fishingGear.castsSinceLegendary,
      megalodonReady: demoState.fishingGear.castsSinceLegendary >= MEGALODON_PITY_THRESHOLD,
      rods: demoState.fishingGear.rods.map((r) => ({ ...r })),
      hooks: demoState.fishingGear.hooks.map((h) => ({ ...h })),
    },
    huntInventory: demoState.huntInventory.map((h) => ({ ...h })),
    huntingGear: {
      equippedShotgunSlug: demoState.huntingGear.equippedShotgunSlug,
      capacity: demoState.huntingGear.capacity,
      ammo: demoState.huntingGear.ammo,
      ownedShotgunSlugs: [...demoState.huntingGear.ownedShotgunSlugs],
      shotguns: demoState.huntingGear.shotguns.map((s) => ({ ...s })),
    },
    growPots: demoState.growPots.map((pot) => {
      if (pot.stage === 'empty' || !pot.plantedAt) return { ...pot };
      const computed = computeAdvancedPotState(
        {
          slotIndex: pot.slotIndex,
          stage: 'growing',
          plantedAt: new Date(pot.plantedAt),
          wateredAt: pot.wateredAt ? new Date(pot.wateredAt) : null,
          lastComputedAt: pot.wateredAt ? new Date(pot.wateredAt) : new Date(pot.plantedAt),
          progressMs: pot.progressMs,
          waterLevelPct: pot.waterLevelPct,
        },
        Date.now(),
      );
      return computed.info;
    }),
    cars: demoState.cars.map((c) => ({ ...c })),
    platformerProgress: demoState.platformerProgress.map((p) => ({ ...p })),
    gameConfig: { ...DEFAULT_GAME_CONFIG },
    humorQuotes: HUMOR_QUOTES,
    dailyAvailable,
  };
}

export interface DevDemoOptions {
  resetForTest?: boolean;
  seedClans?: Array<{ id?: number; slug?: string; memberCount?: number; investedGzc?: number }>;
}

export function createDevDemoRouter(
  worldTimeHooks?: DemoWorldTimeHooks,
  options?: DevDemoOptions,
): express.Router {
  if (options?.resetForTest) {
    Object.assign(demoState, createInitialDemoState());
  }
  if (options?.seedClans) {
    for (const seed of options.seedClans) {
      const target = demoState.clans.find(
        (c) => (seed.id !== undefined && c.id === seed.id) || (seed.slug !== undefined && c.slug === seed.slug),
      );
      if (!target) continue;
      if (seed.memberCount !== undefined) target.memberCount = Math.max(0, seed.memberCount);
      if (seed.investedGzc !== undefined) target.xp = Math.max(0, seed.investedGzc);
      const b = computeClanPassiveBreakdown(target.memberCount, target.xp);
      target.investedGzc = b.investedGzc;
      target.memberIncomePerHour = b.memberIncomePerHour;
      target.investmentIncomePerHour = b.investmentIncomePerHour;
      target.totalIncomePerHour = b.totalIncomePerHour;
      target.nextMilestoneRemainingGzc = b.nextMilestoneRemainingGzc;
      target.level = b.level;
    }
  }
  const router = express.Router();

  router.post('/bootstrap', (_req, res) => {
    res.json(buildBootstrap());
  });

  router.patch('/profile', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.clanId !== undefined) {
      const existingClanId = demoState.profile.clanId;
      if (existingClanId !== null) {
        if (body.clanId !== existingClanId) {
          res.status(403).json({
            error: `Ya perteneces a un clan. Para cambiar, primero sal de tu clan pagando ${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC.`,
          });
          return;
        }
      } else if (typeof body.clanId === 'number') {
        const targetClan = demoState.clans.find((c) => c.id === body.clanId);
        if (!targetClan) {
          res.status(404).json({ error: 'Clan no encontrado.' });
          return;
        }
        demoState.clanJoinInvestedBaseline = targetClan.xp;
        demoState.clanTotalContributed = 0;
        demoState.clanJoinedAt = new Date().toISOString();
        targetClan.memberCount += 1;
        const b = computeClanPassiveBreakdown(targetClan.memberCount, targetClan.xp);
        targetClan.investedGzc = b.investedGzc;
        targetClan.memberIncomePerHour = b.memberIncomePerHour;
        targetClan.investmentIncomePerHour = b.investmentIncomePerHour;
        targetClan.totalIncomePerHour = b.totalIncomePerHour;
        targetClan.nextMilestoneRemainingGzc = b.nextMilestoneRemainingGzc;
        targetClan.level = b.level;
        demoState.profile.clanId = targetClan.id;
      }
    }
    if (typeof body.username === 'string') demoState.profile.username = body.username.slice(0, 22);
    if (typeof body.nickname === 'string') demoState.profile.nickname = body.nickname.slice(0, 22);
    if (typeof body.avatarStyle === 'string') demoState.profile.avatarStyle = body.avatarStyle;
    if (typeof body.shirtColor === 'string') demoState.profile.shirtColor = body.shirtColor;
    if (typeof body.hatStyle === 'string') demoState.profile.hatStyle = body.hatStyle;
    if (typeof body.accessory === 'string') demoState.profile.accessory = body.accessory;
    if (typeof body.favoriteColor === 'string') demoState.profile.favoriteColor = body.favoriteColor;
    if (typeof body.onboardingDone === 'boolean') demoState.profile.onboardingDone = body.onboardingDone;
    res.json(buildBootstrap());
  });

  router.post('/properties/:id/set-safehouse', (req, res) => {
    const id = Number(req.params.id);
    const prop = demoState.properties.find((p) => p.id === id);
    if (!prop || prop.ownerUserId !== demoState.profile.userId) {
      res.status(403).json({ error: 'Solo puedes usar tus propias casas o negocios.' });
      return;
    }
    demoState.profile.safehousePropertyId = prop.id;
    res.json({ property: prop, state: buildBootstrap() });
  });

  router.post('/properties/:id/rename', (req, res) => {
    const id = Number(req.params.id);
    const { name } = (req.body ?? {}) as { name?: string };
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'El nombre de la casa no puede estar vacío.' });
      return;
    }
    const cleanName = name.trim().slice(0, 40);
    const prop = demoState.properties.find((p) => p.id === id);
    if (!prop || prop.ownerUserId !== demoState.profile.userId) {
      res.status(403).json({ error: 'Solo puedes cambiar el nombre de tus propias casas o negocios.' });
      return;
    }
    prop.name = cleanName;
    res.json({ success: true, name: cleanName, state: buildBootstrap() });
  });

  router.post('/safehouse/pots/plant', (req, res) => {
    const slotIndex = Number(req.body?.slotIndex);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= GROW_POT_COUNT) {
      res.status(400).json({ error: 'Maceta inválida.' });
      return;
    }
    if (!demoState.profile.safehousePropertyId) {
      res.status(400).json({ error: 'Primero elige una casa o piso franco.' });
      return;
    }
    if (demoState.growPots[slotIndex]?.stage !== 'empty') {
      res.status(400).json({ error: 'Esta maceta ya tiene una planta.' });
      return;
    }
    const pSoldToday = getDemoPollenSoldToday();
    const pInvVal = Math.max(0, demoState.profile.pollenGrams) * POLLEN_MIN_SELL_PRICE;
    const pRemaining = Math.max(0, POLLEN_DAILY_SELL_CAP - pSoldToday);
    if (pRemaining <= 0) {
      res.status(400).json({ error: `Ya alcanzaste el cupo diario de polen (${POLLEN_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). Vuelve mañana a las 10:00 h.` });
      return;
    }
    if (pInvVal >= pRemaining) {
      res.status(400).json({ error: 'Ya tienes suficiente polen para completar el cupo diario de 4.000 GZC. Véndelo en el pueblo antes de plantar más.' });
      return;
    }
    if (!debitDemoTotal(GROW_SEED_COST)) {
      res.status(400).json({ error: `Necesitas ${GROW_SEED_COST} GZC.` });
      return;
    }
    demoState.totalSpent += GROW_SEED_COST;
    const now = new Date().toISOString();
    demoState.growPots[slotIndex] = {
      slotIndex,
      stage: 'seed',
      plantedAt: now,
      wateredAt: now,
      progressMs: 0,
      totalMs: GROW_TOTAL_MS,
      progressPct: 0,
      waterLevelPct: 100,
      needsWater: false,
      readyToHarvest: false,
      remainingMs: GROW_TOTAL_MS,
    };
    res.json({ ok: true, state: buildBootstrap() });
  });

  router.post('/safehouse/pots/water', (req, res) => {
    const slotIndex = Number(req.body?.slotIndex);
    const pot = demoState.growPots[slotIndex];
    if (!pot || pot.stage === 'empty' || !pot.plantedAt) {
      res.status(400).json({ error: 'Maceta vacía.' });
      return;
    }
    const now = new Date();
    const computed = computeAdvancedPotState(
      {
        slotIndex,
        stage: 'growing',
        plantedAt: new Date(pot.plantedAt),
        wateredAt: pot.wateredAt ? new Date(pot.wateredAt) : null,
        lastComputedAt: pot.wateredAt ? new Date(pot.wateredAt) : new Date(pot.plantedAt),
        progressMs: pot.progressMs,
        waterLevelPct: pot.waterLevelPct,
      },
      now.getTime(),
    );
    demoState.growPots[slotIndex] = {
      ...computed.info,
      wateredAt: now.toISOString(),
      waterLevelPct: 100,
      needsWater: false,
    };
    res.json({ ok: true, state: buildBootstrap() });
  });

  const getDemoPollenSoldToday = () => {
    const { dayKey } = getDailyResetWindow();
    if (demoState.pollenDayKey !== dayKey) {
      demoState.pollenDayKey = dayKey;
      demoState.pollenSoldToday = 0;
    }
    return demoState.pollenSoldToday;
  };

  router.post('/safehouse/pots/harvest', (req, res) => {
    const slotIndex = Number(req.body?.slotIndex);
    const pot = demoState.growPots[slotIndex];
    if (!pot || pot.stage === 'empty' || (!pot.readyToHarvest && pot.progressMs < GROW_TOTAL_MS - 30_000)) {
      res.status(400).json({ error: 'Todavía no está lista para cortar.' });
      return;
    }
    const soldToday = getDemoPollenSoldToday();
    const invVal = Math.max(0, demoState.profile.pollenGrams) * POLLEN_MIN_SELL_PRICE;
    const remaining = Math.max(0, POLLEN_DAILY_SELL_CAP - soldToday);
    if (remaining <= 0 || invVal >= remaining) {
      res.json({
        ok: true,
        practice: true,
        capReadyToSell: remaining > 0 && invVal >= remaining,
        inventoryValue: invVal,
        grams: 0,
        earnedToday: soldToday,
        dailyCap: POLLEN_DAILY_SELL_CAP,
        remaining,
        state: buildBootstrap(),
      });
      return;
    }
    const grams =
      GROW_POLLEN_YIELD_MIN + Math.floor(Math.random() * (GROW_POLLEN_YIELD_MAX - GROW_POLLEN_YIELD_MIN + 1));
    demoState.profile.pollenGrams += grams;
    demoState.growPots[slotIndex] = createDefaultGrowPots()[slotIndex];
    res.json({
      ok: true,
      practice: false,
      capReadyToSell: false,
      inventoryValue: invVal + grams * POLLEN_MIN_SELL_PRICE,
      grams,
      earnedToday: soldToday,
      dailyCap: POLLEN_DAILY_SELL_CAP,
      remaining,
      state: buildBootstrap(),
    });
  });

  router.get('/safehouse/pollen/status', (_req, res) => {
    const earnedToday = getDemoPollenSoldToday();
    const inventoryValue = Math.max(0, demoState.profile.pollenGrams) * POLLEN_MIN_SELL_PRICE;
    const remaining = Math.max(0, POLLEN_DAILY_SELL_CAP - earnedToday);
    const capReadyToSell = remaining > 0 && inventoryValue >= remaining;
    res.json({
      earnedToday,
      dailyCap: POLLEN_DAILY_SELL_CAP,
      remaining,
      inventoryValue,
      capReadyToSell,
      practice: remaining <= 0 || capReadyToSell,
    });
  });

  router.post('/safehouse/pollen/sell', (req, res) => {
    const grams = Math.floor(Number(req.body?.grams));
    const npcId = typeof req.body?.npcId === 'number' ? req.body.npcId : -1;
    if (!Number.isFinite(grams) || grams < 1 || grams > demoState.profile.pollenGrams) {
      res.status(400).json({ error: 'No llevas suficiente polen.' });
      return;
    }
    const soldToday = getDemoPollenSoldToday();
    const remainingCap = Math.max(0, POLLEN_DAILY_SELL_CAP - soldToday);
    if (remainingCap <= 0) {
      res.status(400).json({
        error: `El mercado local de Alcalá ha alcanzado su tope diario de compra (${POLLEN_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy). Vuelve mañana a partir de las 10:00 h.`,
      });
      return;
    }

    const npcName = npcId >= 0 ? TOWN_NPC_NAMES[npcId % TOWN_NPC_NAMES.length] : 'un vecino';
    const unitPrice = getNpcPollenUnitPrice(npcId >= 0 ? npcId : 0);
    const requestedValue = unitPrice * grams;
    const gramsToSell =
      requestedValue <= remainingCap
        ? grams
        : Math.min(grams, Math.max(1, Math.ceil(remainingCap / unitPrice)));
    const earned =
      requestedValue <= remainingCap
        ? requestedValue
        : Math.min(remainingCap, unitPrice * gramsToSell);

    demoState.profile.pollenGrams -= gramsToSell;
    demoState.balance += earned;
    demoState.totalEarned += earned;
    demoState.pollenSoldToday += earned;
    res.json({
      ok: true,
      grams: gramsToSell,
      unitPrice,
      earned,
      npcName,
      dailyCap: POLLEN_DAILY_SELL_CAP,
      remainingCap: Math.max(0, remainingCap - earned),
      state: buildBootstrap(),
    });
  });

  router.post('/safehouse/vault/deposit', (req, res) => {
    const amount = Math.floor(Number(req.body?.amount));
    if (!Number.isFinite(amount) || amount < 1) {
      res.status(400).json({ error: 'Cantidad inválida.' });
      return;
    }
    if (!demoState.profile.safehousePropertyId) {
      res.status(400).json({ error: 'Necesitas establecer una casa (piso franco) para usar la caja fuerte.' });
      return;
    }
    if (demoState.balance < amount) {
      res.status(400).json({ error: 'No llevas suficiente efectivo.' });
      return;
    }
    demoState.balance -= amount;
    demoState.vaultBalance += amount;
    demoState.transactions.unshift({
      id: demoState.nextId++,
      type: 'vault_deposit',
      amount: -amount,
      balanceAfter: demoState.balance,
      description: `Ingreso en caja fuerte privada (${amount.toLocaleString('es-ES')} GZC a salvo)`,
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true, deposited: amount, state: buildBootstrap() });
  });

  router.post('/safehouse/vault/withdraw', (req, res) => {
    const amount = Math.floor(Number(req.body?.amount));
    if (!Number.isFinite(amount) || amount < 1) {
      res.status(400).json({ error: 'Cantidad inválida.' });
      return;
    }
    if (!demoState.profile.safehousePropertyId) {
      res.status(400).json({ error: 'Necesitas establecer una casa (piso franco) para usar la caja fuerte.' });
      return;
    }
    if (demoState.vaultBalance < amount) {
      res.status(400).json({ error: 'No tienes tanto dinero dentro de la caja fuerte.' });
      return;
    }
    demoState.vaultBalance -= amount;
    demoState.balance += amount;
    demoState.transactions.unshift({
      id: demoState.nextId++,
      type: 'vault_withdraw',
      amount,
      balanceAfter: demoState.balance,
      description: `Retirada de caja fuerte privada (+${amount.toLocaleString('es-ES')} GZC a efectivo)`,
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true, withdrawn: amount, state: buildBootstrap() });
  });

  router.post('/safehouse/decor/purchase', (req, res) => {
    const kind = String(req.body?.kind ?? '');
    const id = String(req.body?.id ?? '');
    if (!demoState.profile.safehousePropertyId) {
      res.status(400).json({ error: 'Necesitas establecer una casa (piso franco) para comprar decoración.' });
      return;
    }
    let price = 0;
    let label = '';
    if (kind === 'item') {
      const def = DECOR_CATALOG_BY_ID.get(id);
      if (!def) { res.status(404).json({ error: 'Ese mueble no existe en el catálogo.' }); return; }
      price = def.price;
      label = def.name;
    } else if (kind === 'wall') {
      const def = WALL_FINISHES_BY_ID.get(id);
      if (!def) { res.status(404).json({ error: 'Esa pintura de pared no existe.' }); return; }
      price = def.price;
      label = `Pintura: ${def.name}`;
    } else if (kind === 'floor') {
      const def = FLOOR_FINISHES_BY_ID.get(id);
      if (!def) { res.status(404).json({ error: 'Ese acabado de suelo no existe.' }); return; }
      price = def.price;
      label = `Suelo: ${def.name}`;
    } else if (kind === 'expansion') {
      const def = EXPANSION_WINGS_BY_ID.get(id as SafehouseExpansionId);
      if (!def) { res.status(404).json({ error: 'Esa ampliación no existe.' }); return; }
      price = def.price;
      label = def.name;
    } else {
      res.status(400).json({ error: 'Artículo de decoración inválido.' });
      return;
    }
    if (!debitDemoTotal(price)) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.totalSpent += price;
    demoState.transactions.unshift({
      id: demoState.nextId++,
      type: 'safehouse_decor',
      amount: -price,
      balanceAfter: demoState.balance,
      description: `Compra en casa: ${label} (-${price.toLocaleString('es-ES')} GZC)`,
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true, spent: price, label, state: buildBootstrap() });
  });

  let demoSafehouseLayout: SafehouseLayoutState = createDefaultSafehouseLayout();

  const demoNeighborHouses: Array<{
    ownerUserId: number;
    ownerName: string;
    propertyName: string;
    clanSlug: string | null;
    clanColor: string | null;
    title: string;
    cashBalance: number;
    vaultBalance: number;
    layout: SafehouseLayoutState;
  }> = [
    {
      ownerUserId: 901,
      ownerName: 'Marisol de la Sierra',
      propertyName: 'Villa Los Alcornoques',
      clanSlug: 'alcornoques',
      clanColor: '#2E6F40',
      title: 'Arquitecta del Pueblo',
      cashBalance: 245000,
      vaultBalance: 680000,
      layout: normalizeSafehouseLayout({
        version: 2,
        unlockedExpansions: ['lounge', 'kitchen', 'bathroom'],
        roomFinishes: {
          living: { wall: 'warm_plaster', floor: 'herringbone_oak' },
          lounge: { wall: 'walnut_wainscot', floor: 'walnut_floor' },
          kitchen: { wall: 'zellige_white', floor: 'checker_tile' },
          bathroom: { wall: 'calacatta_marble', floor: 'travertine_marble' },
        },
        placedItems: [
          { instanceId: 'n1_sofa', catalogId: 'sofa_l', x: -2.4, z: -0.5, rotSteps: 1, roomId: 'living' },
          { instanceId: 'n1_rug', catalogId: 'persian_rug', x: -1.8, z: -0.5, rotSteps: 0, roomId: 'living' },
          { instanceId: 'n1_coffee', catalogId: 'coffee_table', x: -1.2, z: -0.5, rotSteps: 0, roomId: 'living' },
          { instanceId: 'n1_tv', catalogId: 'smart_tv_stand', x: 1.9, z: -0.5, rotSteps: 3, roomId: 'living' },
          { instanceId: 'n1_plant', catalogId: 'monstera_pot', x: -4.2, z: 2.5, rotSteps: 0, roomId: 'living' },
          { instanceId: 'n1_lamp', catalogId: 'floor_lamp', x: -4.0, z: -2.8, rotSteps: 0, roomId: 'living' },
          { instanceId: 'n1_island', catalogId: 'kitchen_island', x: -7.8, z: -7.2, rotSteps: 0, roomId: 'kitchen' },
          { instanceId: 'n1_fridge', catalogId: 'fridge_french_door', x: -10.5, z: -9.6, rotSteps: 0, roomId: 'kitchen' },
          { instanceId: 'n1_oven', catalogId: 'oven_range', x: -8.6, z: -9.7, rotSteps: 0, roomId: 'kitchen' },
          { instanceId: 'n1_tub', catalogId: 'freestanding_tub', x: 8.6, z: -8.5, rotSteps: 0, roomId: 'bathroom' },
          { instanceId: 'n1_vanity', catalogId: 'double_vanity', x: 6.0, z: -9.8, rotSteps: 0, roomId: 'bathroom' },
          { instanceId: 'n1_shower', catalogId: 'rain_shower', x: 10.2, z: -5.6, rotSteps: 0, roomId: 'bathroom' },
          { instanceId: 'n1_pool', catalogId: 'pool_table', x: -3.4, z: 7.7, rotSteps: 0, roomId: 'lounge' },
        ],
      }),
    },
    {
      ownerUserId: 902,
      ownerName: 'Curro El Corzo',
      propertyName: 'Ático Cine & Gym',
      clanSlug: 'corzos',
      clanColor: '#8B5A2B',
      title: 'Magnate de Gazul',
      cashBalance: 180000,
      vaultBalance: 920000,
      layout: normalizeSafehouseLayout({
        version: 2,
        unlockedExpansions: ['gym', 'cinema'],
        roomFinishes: {
          living: { wall: 'midnight_blue', floor: 'oak_parquet' },
          gym: { wall: 'raw_concrete', floor: 'gym_rubber' },
          cinema: { wall: 'cinema_acoustic', floor: 'cinema_carpet' },
        },
        placedItems: [
          { instanceId: 'n2_fp', catalogId: 'fireplace_modern', x: 0, z: -3.1, rotSteps: 0, roomId: 'living' },
          { instanceId: 'n2_arm', catalogId: 'armchair_leather', x: -2.0, z: 0.4, rotSteps: 1, roomId: 'living' },
          { instanceId: 'n2_table', catalogId: 'round_marble_table', x: 0, z: 0.4, rotSteps: 0, roomId: 'living' },
          { instanceId: 'n2_tread', catalogId: 'treadmill_pro', x: 8.2, z: 8.8, rotSteps: 0, roomId: 'gym' },
          { instanceId: 'n2_rack', catalogId: 'dumbbell_rack', x: 12.6, z: 9.8, rotSteps: 0, roomId: 'gym' },
          { instanceId: 'n2_bench', catalogId: 'bench_barbell', x: 11.4, z: 6.4, rotSteps: 0, roomId: 'gym' },
          { instanceId: 'n2_screen', catalogId: 'cinema_screen', x: 20.9, z: 0, rotSteps: 3, roomId: 'cinema' },
          { instanceId: 'n2_rec1', catalogId: 'cinema_recliner', x: 16.5, z: -1.4, rotSteps: 1, roomId: 'cinema' },
          { instanceId: 'n2_rec2', catalogId: 'cinema_recliner', x: 16.5, z: 1.4, rotSteps: 1, roomId: 'cinema' },
          { instanceId: 'n2_pop', catalogId: 'popcorn_machine', x: 15.6, z: -3.4, rotSteps: 0, roomId: 'cinema' },
        ],
      }),
    },
  ];

  router.get('/safehouse/layout', (_req, res) => {
    res.json({ layout: demoSafehouseLayout });
  });

  router.put('/safehouse/layout', (req, res) => {
    demoSafehouseLayout = normalizeSafehouseLayout(req.body?.layout);
    res.json({ ok: true, layout: demoSafehouseLayout });
  });

  router.get('/safehouse/visit/:userId', (req, res) => {
    const targetId = Math.floor(Number(req.params.userId));
    const reqPropId = Math.floor(Number(req.query.propertyId));
    const found = demoNeighborHouses.find((h) => h.ownerUserId === targetId);
    if (!found) {
      res.status(404).json({ error: 'Este jugador todavía no tiene casa disponible.' });
      return;
    }
    const ownedProp =
      (Number.isFinite(reqPropId) && reqPropId > 0
        ? demoState.properties.find((p) => p.id === reqPropId && p.ownerUserId === targetId)
        : undefined) ??
      demoState.properties.find((p) => p.ownerUserId === targetId);
    res.json({
      ownerUserId: found.ownerUserId,
      ownerName: found.ownerName,
      propertyId: ownedProp?.id ?? null,
      propertyName: ownedProp?.name ?? found.propertyName,
      layout: found.layout,
    });
  });

  router.post('/cars/buy', (req, res) => {
    const modelSlug = String(req.body?.modelSlug ?? '');
    const model = CAR_MODELS_BY_SLUG.get(modelSlug);
    if (!model) {
      res.status(404).json({ error: 'Ese coche no existe en el concesionario.' });
      return;
    }
    if (demoState.cars.some((c) => c.modelSlug === modelSlug)) {
      res.status(400).json({ error: `Ya tienes el ${model.name} en tu garaje.` });
      return;
    }
    if (!debitDemoTotal(model.price)) {
      res.status(400).json({ error: `Necesitas ${model.price.toLocaleString('es-ES')} GZC.` });
      return;
    }
    demoState.totalSpent += model.price;
    for (const c of demoState.cars) c.isActive = false;
    const car: PlayerCarInfo = {
      id: demoState.nextId++,
      userId: demoState.profile.userId,
      modelSlug: model.slug,
      paintColor: model.defaultColor,
      wheelStyle: 'steel',
      rimColor: '#D6D3D1',
      spoilerLevel: 0,
      neonColor: null,
      tintLevel: 0,
      engineLevel: 1,
      suspensionLevel: 1,
      exhaustLevel: 1,
      conditionPct: 100,
      fuelPct: 100,
      isActive: true,
      purchasedAt: new Date().toISOString(),
    };
    demoState.cars.push(car);
    recordTx('car_purchase', -model.price, `Coche comprado: ${model.name}`);
    res.json({ ok: true, car, model, state: buildBootstrap() });
  });

  router.post('/cars/:id/select', (req, res) => {
    const id = Number(req.params.id);
    const car = demoState.cars.find((c) => c.id === id);
    if (!car) {
      res.status(404).json({ error: 'Coche no encontrado.' });
      return;
    }
    for (const c of demoState.cars) c.isActive = c.id === id;
    res.json({ ok: true, state: buildBootstrap() });
  });

  router.post('/cars/:id/upgrade', (req, res) => {
    if (!demoState.profile.safehousePropertyId) {
      res.status(400).json({ error: 'Primero elige una casa o piso franco.' });
      return;
    }
    const id = Number(req.params.id);
    const car = demoState.cars.find((c) => c.id === id);
    if (!car) {
      res.status(404).json({ error: 'Coche no encontrado.' });
      return;
    }
    const part = String(req.body?.part ?? '');
    const value = req.body?.value;
    let cost = 0;
    let label = '';

    if (part === 'paint') {
      const opt = CAR_PAINT_OPTIONS.find((p) => p.hex === value);
      if (!opt) { res.status(400).json({ error: 'Pintura inválida.' }); return; }
      cost = opt.price; label = `Pintura ${opt.name}`;
      if (demoTotalFunds() < cost) { res.status(400).json({ error: `Necesitas ${cost} GZC.` }); return; }
      car.paintColor = opt.hex;
    } else if (part === 'wheel') {
      const opt = CAR_WHEEL_STYLES.find((w) => w.id === value);
      if (!opt) { res.status(400).json({ error: 'Llanta inválida.' }); return; }
      cost = opt.price; label = `Llantas ${opt.name}`;
      if (demoTotalFunds() < cost) { res.status(400).json({ error: `Necesitas ${cost} GZC.` }); return; }
      car.wheelStyle = opt.id;
    } else if (part === 'rimColor') {
      const opt = CAR_RIM_COLORS.find((r) => r.hex === value);
      if (!opt) { res.status(400).json({ error: 'Color inválido.' }); return; }
      cost = opt.price; label = `Color llanta ${opt.name}`;
      if (demoTotalFunds() < cost) { res.status(400).json({ error: `Necesitas ${cost} GZC.` }); return; }
      car.rimColor = opt.hex;
    } else if (part === 'spoiler') {
      const opt = CAR_SPOILER_TIERS.find((s) => s.level === Number(value));
      if (!opt) { res.status(400).json({ error: 'Alerón inválido.' }); return; }
      cost = opt.price; label = opt.name;
      if (demoTotalFunds() < cost) { res.status(400).json({ error: `Necesitas ${cost} GZC.` }); return; }
      car.spoilerLevel = opt.level;
    } else if (part === 'neon') {
      const opt = CAR_NEON_OPTIONS.find((n) => n.hex === value);
      if (!opt) { res.status(400).json({ error: 'Neón inválido.' }); return; }
      cost = opt.price; label = `Neón ${opt.name}`;
      if (demoTotalFunds() < cost) { res.status(400).json({ error: `Necesitas ${cost} GZC.` }); return; }
      car.neonColor = opt.hex;
    } else if (part === 'tint') {
      const opt = CAR_TINT_TIERS.find((t) => t.level === Number(value));
      if (!opt) { res.status(400).json({ error: 'Tintado inválido.' }); return; }
      cost = opt.price; label = opt.name;
      if (demoTotalFunds() < cost) { res.status(400).json({ error: `Necesitas ${cost} GZC.` }); return; }
      car.tintLevel = opt.level;
    } else if (part === 'engine') {
      const opt = CAR_ENGINE_TIERS.find((e) => e.level === Number(value));
      if (!opt) { res.status(400).json({ error: 'Motor inválido.' }); return; }
      cost = opt.price; label = opt.name;
      if (demoTotalFunds() < cost) { res.status(400).json({ error: `Necesitas ${cost} GZC.` }); return; }
      car.engineLevel = opt.level;
    } else if (part === 'suspension') {
      const opt = CAR_SUSPENSION_TIERS.find((s) => s.level === Number(value));
      if (!opt) { res.status(400).json({ error: 'Suspensión inválida.' }); return; }
      cost = opt.price; label = opt.name;
      if (demoTotalFunds() < cost) { res.status(400).json({ error: `Necesitas ${cost} GZC.` }); return; }
      car.suspensionLevel = opt.level;
    } else if (part === 'exhaust') {
      const opt = CAR_EXHAUST_TIERS.find((ex) => ex.level === Number(value));
      if (!opt) { res.status(400).json({ error: 'Escape inválido.' }); return; }
      cost = opt.price; label = opt.name;
      if (demoTotalFunds() < cost) { res.status(400).json({ error: `Necesitas ${cost} GZC.` }); return; }
      car.exhaustLevel = opt.level;
    } else {
      res.status(400).json({ error: 'Pieza desconocida.' });
      return;
    }

    if (cost > 0) {
      debitDemoTotal(cost);
      demoState.totalSpent += cost;
      recordTx('car_tune', -cost, `Taller: ${label}`);
    }
    res.json({ ok: true, car, label, state: buildBootstrap() });
  });

  router.post('/cars/:id/service', (req, res) => {
    const id = Number(req.params.id);
    const car = demoState.cars.find((c) => c.id === id);
    if (!car) {
      res.status(404).json({ error: 'Coche no encontrado.' });
      return;
    }
    const action = String(req.body?.action ?? '');
    if (action !== 'repair' && action !== 'refuel' && action !== 'full') {
      res.status(400).json({ error: 'Acción inválida.' });
      return;
    }
    const costs = computeCarServiceCost(car.modelSlug, car.conditionPct ?? 100, car.fuelPct ?? 100);
    const cost =
      action === 'repair'
        ? costs.repairCost
        : action === 'refuel'
          ? costs.refuelCost
          : costs.fullCost;
    if (cost <= 0) {
      res.status(400).json({ error: 'El coche ya está al 100%.' });
      return;
    }
    if (!debitDemoTotal(cost)) {
      res.status(400).json({ error: `Necesitas ${cost.toLocaleString('es-ES')} GZC.` });
      return;
    }
    demoState.totalSpent += cost;
    if (action === 'repair' || action === 'full') car.conditionPct = 100;
    if (action === 'refuel' || action === 'full') car.fuelPct = 100;
    const label =
      action === 'repair'
        ? 'Reparación completa'
        : action === 'refuel'
          ? 'Depósito lleno de gasolina'
          : 'Reparación y gasolina al 100%';
    recordTx('car_service', -cost, label);
    res.json({ ok: true, car, cost, label, state: buildBootstrap() });
  });

  router.post('/wallet/collect-income', (_req, res) => {
    const wallet = computeWallet();
    if (wallet.pendingIncome <= 0) {
      res.status(400).json({ error: 'Aún no tienes renta pasiva acumulada.' });
      return;
    }
    const collected = wallet.pendingIncome;
    demoState.balance += collected;
    demoState.totalEarned += collected;
    demoState.lastIncomeCollectedAt = new Date().toISOString();
    recordTx('passive_income', collected, `Renta pasiva cobrada (+${collected} GZC)`);
    bumpMission('collect_income', 1);
    bumpMission('earn_gzc', collected);
    addXp(Math.max(5, Math.floor(collected / 12)), 2);
    res.json({ collected, state: buildBootstrap() });
  });

  router.post('/wallet/daily-reward', (_req, res) => {
    const { start: dailyStart } = getDailyResetWindow();
    if (
      demoState.profile.lastDailyClaimAt &&
      new Date(demoState.profile.lastDailyClaimAt).getTime() >= dailyStart.getTime()
    ) {
      res.status(400).json({ error: 'Ya cobraste tu recompensa diaria de hoy. Vuelve a las 10:00 h.' });
      return;
    }
    const reward = DEFAULT_GAME_CONFIG.dailyRewardBase + demoState.profile.level * 25;
    demoState.balance += reward;
    demoState.totalEarned += reward;
    demoState.profile.lastDailyClaimAt = new Date().toISOString();
    recordTx('daily', reward, `Recompensa diaria demo (+${reward} GZC)`);
    addXp(30, 15);
    res.json({ reward, state: buildBootstrap() });
  });

  const getDemoWalkEarnedToday = () => {
    const { dayKey } = getDailyResetWindow();
    if (demoState.walkDayKey !== dayKey) {
      demoState.walkDayKey = dayKey;
      demoState.walkEarnedToday = 0;
    }
    return demoState.walkEarnedToday;
  };

  router.post('/wallet/walk-income', (req, res) => {
    const seconds = Math.max(1, Math.min(12, Math.floor(Number(req.body?.seconds) || 1)));
    const walkToday = getDemoWalkEarnedToday();
    const remainingCap = Math.max(0, WALK_DAILY_GZC_CAP - walkToday);
    const earned = Math.min(seconds, remainingCap);

    if (earned > 0) {
      demoState.balance += earned;
      demoState.totalEarned += earned;
      demoState.walkEarnedToday += earned;
    }
    res.json({
      earned,
      balance: demoState.balance,
      dailyCap: WALK_DAILY_GZC_CAP,
      remainingToday: Math.max(0, remainingCap - earned),
      dailyCapReached: remainingCap <= 0,
    });
  });

  router.post('/combat/kill-reward', (req, res) => {
    const method = req.body?.method === 'car' ? 'car' : 'weapon';
    const balance = creditDemoCombatKill(method);
    res.json({ earned: COMBAT_KILL_REWARD_GZC, balance });
  });

  router.post('/chests/:id/open', (req, res) => {
    syncDemoDailyResets();
    const id = Number(req.params.id);
    const chest = demoState.chests.find((c) => c.id === id);
    if (!chest) {
      res.status(404).json({ error: 'Cofre no encontrado.' });
      return;
    }
    const isHourly = isHourlyChestSlot(chest.slotIndex);
    const now = new Date();
    const { start: dailyStart, nextReset: nextDailyReset } = getDailyResetWindow();
    if (isHourly) {
      if (chest.respawnAt && new Date(chest.respawnAt).getTime() > now.getTime()) {
        res.status(400).json({ error: 'Este cofre horario aún no ha reaparecido.' });
        return;
      }
    } else {
      const openedIso = demoState.chestOpenedAt.get(chest.id);
      if (
        openedIso &&
        new Date(openedIso).getTime() >= dailyStart.getTime() &&
        chest.respawnAt &&
        new Date(chest.respawnAt).getTime() > now.getTime()
      ) {
        res.status(400).json({ error: 'Este cofre ya fue abierto hoy. Reaparecerá mañana a las 10:00 h.' });
        return;
      }
    }
    const tier = rollChestLoot();
    const usedCoords = new Set(demoState.chests.filter((c) => c.id !== id).map((c) => `${c.mapX},${c.mapY}`));
    const nextSpot = pickRandomChestSpot(usedCoords);
    chest.mapX = nextSpot.x;
    chest.mapY = nextSpot.y;
    chest.zone = nextSpot.zone;
    chest.lastReward = tier.amount;
    chest.lastRarity = tier.rarity;
    chest.respawnAt = isHourly
      ? new Date(now.getTime() + HOURLY_CHEST_RESPAWN_HOURS * 3600_000).toISOString()
      : nextDailyReset.toISOString();
    demoState.chestOpenedAt.set(chest.id, now.toISOString());
    if (tier.amount > 0) {
      demoState.balance += tier.amount;
      demoState.totalEarned += tier.amount;
      recordTx('chest_reward', tier.amount, `Cofre demo (${tier.label}): +${tier.amount} GZC`);
    }
    addXp(12, 8);
    res.json({ reward: tier.amount, tier, respawnAt: chest.respawnAt, state: buildBootstrap() });
  });

  router.post('/clan-chest/open', (_req, res) => {
    syncDemoDailyResets();
    const now = new Date();
    const { start: dailyStart, nextReset: nextDailyReset } = getDailyResetWindow();
    if (
      demoState.clanChestOpenedAt &&
      new Date(demoState.clanChestOpenedAt).getTime() >= dailyStart.getTime() &&
      demoState.clanChest.respawnAt &&
      new Date(demoState.clanChest.respawnAt).getTime() > now.getTime()
    ) {
      res.status(400).json({ error: 'Ya abriste el cofre de clanes de hoy. Reaparecerá mañana a las 10:00 h.' });
      return;
    }
    const item = rollClanCosmetic();
    const existing = demoState.clanCosmetics.find((c) => c.slug === item.slug);
    if (existing) {
      existing.quantity += 1;
    } else {
      demoState.clanCosmetics.push({ ...item, quantity: 1 });
    }
    const nextSpot = pickRandomChestSpot(new Set());
    demoState.clanChest.mapX = nextSpot.x;
    demoState.clanChest.mapY = nextSpot.y;
    demoState.clanChest.zone = nextSpot.zone;
    demoState.clanChest.lastItemSlug = item.slug;
    demoState.clanChest.respawnAt = nextDailyReset.toISOString();
    demoState.clanChestOpenedAt = now.toISOString();
    addXp(25, 18);
    res.json({ item, isDuplicate: Boolean(existing), respawnAt: demoState.clanChest.respawnAt, state: buildBootstrap() });
  });

  router.post('/properties/:id/buy', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.id));
    if (!prop) {
      res.status(404).json({ error: 'Propiedad no encontrada.' });
      return;
    }
    if (prop.ownerUserId === 1) {
      res.status(400).json({ error: 'Ya eres dueño de esta propiedad.' });
      return;
    }
    if (prop.ownerUserId !== null) {
      res.status(409).json({ error: 'Esta propiedad ya pertenece a otro jugador.' });
      return;
    }
    const isLivestockParcel = prop.slug.startsWith('ganaderia-parcela-');
    if (
      isLivestockParcel &&
      demoState.properties.some((p) => p.slug.startsWith('ganaderia-parcela-') && p.ownerUserId === 1)
    ) {
      res.status(400).json({ error: 'Solo puedes tener una parcela ganadera en propiedad por jugador.' });
      return;
    }
    const price = isLivestockParcel ? LIVESTOCK_PARCEL_PRICE : prop.effectivePrice;
    if (!debitDemoTotal(price)) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.totalSpent += price;
    prop.ownerUserId = 1;
    prop.ownerName = demoState.profile.nickname;
    const clan = demoState.clans.find((c) => c.id === demoState.profile.clanId);
    prop.ownerClanSlug = clan?.slug ?? null;
    prop.ownerClanColor = clan?.color ?? null;
    prop.totalInvested = price;
    prop.baseIncomePerHour = balancedBaseIncomeForSpent(price, prop.level);
    prop.currentIncomePerHour = balancedPropertyIncomeForPrice(price);
    const displayName = formatLivestockParcelName(prop.slug, prop.name, prop.ownerName);
    if (isLivestockParcel) {
      demoLivestockFarms.set(prop.id, createInitialLivestockFarmState(Date.now()));
    }
    demoState.profile.propertiesBoughtCount += 1;
    recordTx('property_buy', -price, `Compra demo de ${displayName}`);
    addXp(40, prop.prestigeReward);
    bumpMission('buy_property', 1, demoState.profile.propertiesBoughtCount);
    res.json({ property: { ...prop, name: displayName }, state: buildBootstrap() });
  });

  router.post('/properties/:id/upgrade', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.id));
    if (!prop || prop.ownerUserId !== 1) {
      res.status(403).json({ error: 'No eres propietario de este negocio.' });
      return;
    }
    const maxLevel = getPropertyMaxLevel(prop);
    if (prop.level >= maxLevel || !prop.upgradeCost) {
      res.status(400).json({ error: 'Nivel máximo alcanzado.' });
      return;
    }
    const cost = prop.upgradeCost;
    if (!debitDemoTotal(cost)) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.totalSpent += cost;
    prop.level += 1;
    prop.totalInvested += cost;
    prop.baseIncomePerHour = balancedBaseIncomeForSpent(prop.totalInvested, prop.level);
    prop.currentIncomePerHour = balancedPropertyIncomeForPrice(prop.totalInvested);
    prop.upgradeCost = prop.level < maxLevel ? propertyUpgradeCost(prop.basePrice, prop.level) : null;
    recordTx('property_upgrade', -cost, `Reforma de ${prop.name} a Nivel ${prop.level}`);
    addXp(45, 35 * prop.level);
    bumpMission('upgrade_property', 1);
    res.json({ property: prop, state: buildBootstrap() });
  });

  router.post('/passive-items/:id/buy', (req, res) => {
    const item = demoState.passiveItems.find((i) => i.id === Number(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'Objeto no encontrado.' });
      return;
    }
    if (item.ownedQty >= item.maxOwned) {
      res.status(400).json({ error: 'Máximo alcanzado.' });
      return;
    }
    if (!debitDemoTotal(item.effectivePrice)) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.totalSpent += item.effectivePrice;
    item.ownedQty += 1;
    recordTx('passive_item_buy', -item.effectivePrice, `Objeto pasivo: ${item.name}`);
    addXp(20, item.prestigeBonus);
    bumpMission('buy_passive_item', 1);
    res.json({ item, state: buildBootstrap() });
  });

  router.post('/shop/:id/buy', (req, res) => {
    const item = demoState.shopItems.find((s) => s.id === Number(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'Artículo no encontrado.' });
      return;
    }
    if (item.effectType !== 'ammo' && item.effectType !== 'clan_restore' && item.owned) {
      res.status(400).json({ error: 'Ya posees este artículo.' });
      return;
    }
    if (!debitDemoTotal(item.price)) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.totalSpent += item.price;
    const equipSlots = ['hat', 'accessory', 'shirt', 'weapon', 'pants', 'outfit'];
    if (item.effectType === 'ammo') {
      demoState.profile.ammo += Math.max(1, Number(item.effectValue) || 100);
    } else if (item.effectType === 'clan_restore') {
      syncDemoDailyResets();
      const myClan = demoState.clans.find((c) => c.id === demoState.profile.clanId);
      if (!myClan) {
        res.status(400).json({ error: 'Únete a un clan primero para aportar este estandarte.' });
        return;
      }
      const boostGzc = Math.max(5, Math.min(CLAN_DAILY_CAP, Number(item.effectValue) || 500));
      if (demoState.clanDonatedToday + boostGzc > CLAN_DAILY_CAP) {
        res.status(400).json({
          error: `Límite diario de aportación al clan alcanzado (${demoState.clanDonatedToday.toLocaleString('es-ES')}/${CLAN_DAILY_CAP.toLocaleString('es-ES')} GZC hoy). Vuelve mañana.`,
        });
        return;
      }
      demoState.clanDonatedToday += boostGzc;
      demoState.clanTotalContributed += boostGzc;
      recordDemoClanDonation(myClan.id, demoState.profile.userId, demoState.profile.nickname, boostGzc);
      myClan.xp += boostGzc;
      const breakdown = computeClanPassiveBreakdown(myClan.memberCount, myClan.xp);
      myClan.investedGzc = breakdown.investedGzc;
      myClan.memberIncomePerHour = breakdown.memberIncomePerHour;
      myClan.investmentIncomePerHour = breakdown.investmentIncomePerHour;
      myClan.totalIncomePerHour = breakdown.totalIncomePerHour;
      myClan.nextMilestoneRemainingGzc = breakdown.nextMilestoneRemainingGzc;
      myClan.level = breakdown.level;
    } else {
      if (equipSlots.includes(item.effectType)) {
        for (const s of demoState.shopItems) {
          if (s.effectType === item.effectType) s.equipped = false;
        }
      }
      item.owned = true;
      item.equipped = equipSlots.includes(item.effectType);
    }
    if (item.effectType === 'hat') demoState.profile.hatStyle = item.effectValue;
    if (item.effectType === 'accessory') demoState.profile.accessory = item.effectValue;
    if (item.effectType === 'shirt') demoState.profile.shirtColor = item.effectValue;
    recordTx('shop_buy', -item.price, `Tienda demo: ${item.name}`);
    addXp(18, 12);
    res.json({ item, state: buildBootstrap() });
  });

  router.post('/shop/:id/equip', (req, res) => {
    const item = demoState.shopItems.find((s) => s.id === Number(req.params.id));
    if (!item || !item.owned) {
      res.status(404).json({ error: 'No posees este artículo.' });
      return;
    }
    const equipSlots = ['hat', 'accessory', 'shirt', 'weapon', 'pants', 'outfit'];
    if (equipSlots.includes(item.effectType)) {
      for (const s of demoState.shopItems) {
        if (s.effectType === item.effectType) s.equipped = false;
      }
    }
    if (item.effectType === 'hat') demoState.profile.hatStyle = item.effectValue;
    if (item.effectType === 'accessory') demoState.profile.accessory = item.effectValue;
    if (item.effectType === 'shirt') demoState.profile.shirtColor = item.effectValue;
    item.equipped = true;
    res.json({ state: buildBootstrap() });
  });

  router.post('/shop/:id/unequip', (req, res) => {
    const item = demoState.shopItems.find((s) => s.id === Number(req.params.id));
    if (!item || !item.owned) {
      res.status(404).json({ error: 'No posees este artículo.' });
      return;
    }
    item.equipped = false;
    if (item.effectType === 'hat') demoState.profile.hatStyle = 'ninguno';
    if (item.effectType === 'accessory') demoState.profile.accessory = 'ninguno';
    res.json({ state: buildBootstrap() });
  });

  router.post('/clans/:id/join', (req, res) => {
    if (demoState.profile.clanId !== null) {
      res.status(403).json({
        error: `Ya perteneces a un clan. Para entrar en otro, primero sal pagando ${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC.`,
      });
      return;
    }
    const clan = demoState.clans.find((c) => c.id === Number(req.params.id));
    if (!clan) {
      res.status(404).json({ error: 'Clan no encontrado.' });
      return;
    }
    demoState.clanJoinInvestedBaseline = clan.xp;
    demoState.clanTotalContributed = 0;
    demoState.clanJoinedAt = new Date().toISOString();
    clan.memberCount += 1;
    const b = computeClanPassiveBreakdown(clan.memberCount, clan.xp);
    clan.investedGzc = b.investedGzc;
    clan.memberIncomePerHour = b.memberIncomePerHour;
    clan.investmentIncomePerHour = b.investmentIncomePerHour;
    clan.totalIncomePerHour = b.totalIncomePerHour;
    clan.nextMilestoneRemainingGzc = b.nextMilestoneRemainingGzc;
    clan.level = b.level;
    demoState.profile.clanId = clan.id;
    res.json({ clan: buildDemoEnrichedClan(clan), state: buildBootstrap() });
  });

  router.post('/clans/:id/leave', (req, res) => {
    const clanId = Number(req.params.id);
    if (!Number.isInteger(clanId) || clanId <= 0) {
      res.status(400).json({ error: 'ID de clan inválido.' });
      return;
    }
    if (demoState.profile.clanId === null) {
      res.status(400).json({ error: 'No perteneces a ningún clan actualmente.' });
      return;
    }
    if (demoState.profile.clanId !== clanId) {
      res.status(403).json({ error: 'Solo puedes salir de tu clan actual.' });
      return;
    }
    const clan = demoState.clans.find((c) => c.id === clanId);
    if (!clan) {
      res.status(404).json({ error: 'Clan no encontrado.' });
      return;
    }
    if (!debitDemoTotal(CLAN_LEAVE_FEE_GZC)) {
      res.status(400).json({
        error: `Necesitas ${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC (entre efectivo y caja fuerte) para salir del clan.`,
      });
      return;
    }
    demoState.totalSpent += CLAN_LEAVE_FEE_GZC;
    clan.memberCount = Math.max(0, clan.memberCount - 1);
    const b = computeClanPassiveBreakdown(clan.memberCount, clan.xp);
    clan.investedGzc = b.investedGzc;
    clan.memberIncomePerHour = b.memberIncomePerHour;
    clan.investmentIncomePerHour = b.investmentIncomePerHour;
    clan.totalIncomePerHour = b.totalIncomePerHour;
    clan.nextMilestoneRemainingGzc = b.nextMilestoneRemainingGzc;
    clan.level = b.level;
    demoState.profile.clanId = null;
    demoState.clanJoinInvestedBaseline = 0;
    demoState.clanTotalContributed = 0;
    demoState.clanJoinedAt = null;
    recordTx('clan_leave', -CLAN_LEAVE_FEE_GZC, `Salida del ${clan.name}: -${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC`);
    res.json({
      leftClanName: clan.name,
      feePaid: CLAN_LEAVE_FEE_GZC,
      state: buildBootstrap(),
    });
  });

  router.post('/clans/:id/contribute', (req, res) => {
    syncDemoDailyResets();
    const clanId = Number(req.params.id);
    const check = validateClanContributionAmount(req.body?.amount);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const clan = demoState.clans.find((c) => c.id === clanId);
    if (!clan) {
      res.status(404).json({ error: 'Clan no encontrado.' });
      return;
    }
    if (demoState.profile.clanId !== clan.id) {
      res.status(403).json({ error: 'Solo puedes aportar dinero a tu clan actual.' });
      return;
    }
    if (demoState.clanDonatedToday + check.amount > CLAN_DAILY_CAP) {
      res.status(400).json({
        error: `Límite diario de aportación al clan alcanzado (${demoState.clanDonatedToday.toLocaleString('es-ES')}/${CLAN_DAILY_CAP.toLocaleString('es-ES')} GZC hoy). Vuelve mañana.`,
      });
      return;
    }
    if (!debitDemoTotal(check.amount)) {
      res.status(400).json({ error: `Necesitas ${check.amount.toLocaleString('es-ES')} GZC para aportar.` });
      return;
    }
    demoState.totalSpent += check.amount;
    demoState.clanDonatedToday += check.amount;
    demoState.clanTotalContributed += check.amount;
    recordDemoClanDonation(clan.id, demoState.profile.userId, demoState.profile.nickname, check.amount);
    clan.xp += check.amount;
    const breakdown = computeClanPassiveBreakdown(clan.memberCount, clan.xp);
    clan.investedGzc = breakdown.investedGzc;
    clan.memberIncomePerHour = breakdown.memberIncomePerHour;
    clan.investmentIncomePerHour = breakdown.investmentIncomePerHour;
    clan.totalIncomePerHour = breakdown.totalIncomePerHour;
    clan.nextMilestoneRemainingGzc = breakdown.nextMilestoneRemainingGzc;
    clan.level = breakdown.level;

    const personal = computeClanMemberIncomeBreakdown({
      memberCount: clan.memberCount,
      clanTotalInvestedGzc: clan.investedGzc,
      joinInvestedBaseline: demoState.clanJoinInvestedBaseline,
    });

    recordTx(
      'clan_invest',
      -check.amount,
      `Aportación al ${clan.name}: +${check.amount.toLocaleString('es-ES')} GZC (tu renta: ${personal.totalIncomePerHour} GZC/h)`,
    );
    bumpMission('clan_invest', 1);
    addXp(
      Math.max(2, Math.floor(check.amount / 15)),
      Math.max(1, Math.floor(check.amount / 50)),
    );
    res.json({
      contributed: check.amount,
      totalIncomePerHour: personal.totalIncomePerHour,
      state: buildBootstrap(),
    });
  });

  router.post('/clans/:id/challenge', (_req, res) => {
    res.status(410).json({ error: 'Las batallas entre clanes han sido sustituidas por aportaciones pasivas.' });
  });

  router.post('/clans/:id/recover', (_req, res) => {
    res.status(410).json({ error: 'Los clanes ya no usan resistencia ni combates.' });
  });

  router.get('/clans/battles', (_req, res) => {
    res.json({ battles: [] });
  });

  router.post('/missions/track', (req, res) => {
    const zone = req.body?.zone;
    if (typeof zone === 'string' && !demoState.profile.visitedZones.includes(zone)) {
      demoState.profile.visitedZones.push(zone);
      if (zone === 'plaza-alta') bumpMission('visit_plaza_alta', 1);
    }
    res.json({ ok: true, state: buildBootstrap() });
  });

  router.post('/missions/:id/claim', (req, res) => {
    const mission = demoState.missions.find((m) => m.id === Number(req.params.id));
    if (!mission || !mission.completed || mission.claimed) {
      res.status(400).json({ error: 'Misión no disponible para reclamar.' });
      return;
    }
    mission.claimed = true;
    demoState.balance += mission.rewardGzc;
    demoState.totalEarned += mission.rewardGzc;
    addXp(35, mission.rewardPrestige);
    recordTx('mission_reward', mission.rewardGzc, `Misión completada: ${mission.title}`);
    res.json({ state: buildBootstrap() });
  });

  router.post('/salon/play', (req, res) => {
    const gameType = String(req.body?.gameType ?? 'ruleta');
    const betAmount = Math.floor(Number(req.body?.betAmount) || 0);
    const choice = String(req.body?.choice ?? 'rojo');
    if (betAmount < 1) {
      res.status(400).json({ error: 'Introduce una apuesta válida (mínimo 1 GZC).' });
      return;
    }
    if (!debitDemoTotal(betAmount)) {
      res.status(400).json({ error: 'Saldo insuficiente para esa apuesta.' });
      return;
    }
    demoState.totalSpent += betAmount;
    const outcome = resolveSalonGame(gameType, betAmount, choice, DEFAULT_GAME_CONFIG);
    if (outcome.payout > 0) {
      demoState.balance += outcome.payout;
      demoState.totalEarned += outcome.payout;
    }
    demoState.profile.totalBetsPlayed += 1;
    if (outcome.won) {
      demoState.profile.totalBetsWon += 1;
      bumpMission('win_games', 1);
    }
    const entry: GameHistoryEntry = {
      id: demoState.nextId++,
      gameType,
      betAmount,
      choice,
      resultText: outcome.resultText,
      multiplierPct: outcome.multiplierPct,
      payout: outcome.payout,
      won: outcome.won,
      createdAt: new Date().toISOString(),
    };
    demoState.gameHistory.unshift(entry);
    res.json({ outcome, historyEntry: entry, state: buildBootstrap() });
  });

  router.get('/salon/history', (_req, res) => {
    res.json({ history: demoState.gameHistory.slice(0, 30) });
  });

  router.get('/salon/predictions', (_req, res) => {
    res.json({ predictions: demoState.predictions });
  });

  router.post('/salon/predictions/:id/bet', (req, res) => {
    const pred = demoState.predictions.find((p) => p.id === Number(req.params.id));
    const amount = Math.floor(Number(req.body?.amount) || 0);
    const option = String(req.body?.option ?? '');
    if (!pred || amount < 1 || !debitDemoTotal(amount)) {
      res.status(400).json({ error: 'Apuesta no válida.' });
      return;
    }
    pred.myBets.push({ option, amount, settled: false, payout: 0 });
    res.json({ state: buildBootstrap() });
  });

  const getDemoPlatformerEarnedToday = () => {
    const { dayKey } = getDailyResetWindow();
    if (demoState.platformerDayKey !== dayKey) {
      demoState.platformerDayKey = dayKey;
      demoState.platformerEarnedToday = 0;
    }
    return demoState.platformerEarnedToday;
  };

  router.post('/platformer/complete', (req, res) => {
    const levelId = Number(req.body?.levelId);
    const level = getPlatformerLevel(levelId);
    if (!level) {
      res.status(404).json({ error: 'Nivel no encontrado.' });
      return;
    }
    const coinsCollected = Math.min(level.maxCoins, Math.max(0, Math.floor(Number(req.body?.coinsCollected) || 0)));
    const entry = demoState.platformerProgress.find((p) => p.levelId === levelId);
    const isFirstClear = !entry || entry.timesCompleted === 0;
    const nominalBonus = isFirstClear ? level.clearBonusFirst : level.clearBonusReplay;
    const nominalTotal = coinsCollected + nominalBonus;

    const platToday = getDemoPlatformerEarnedToday();
    const remainingCap = Math.max(0, PLATFORMER_DAILY_GZC_CAP - platToday);
    const totalEarned = Math.min(nominalTotal, remainingCap);
    const coinsCredited = nominalTotal > 0 ? Math.min(coinsCollected, totalEarned) : 0;
    const bonusGzc = Math.max(0, totalEarned - coinsCredited);

    if (entry) {
      entry.completed = true;
      entry.timesCompleted += 1;
      entry.bestCoins = Math.max(entry.bestCoins, coinsCollected);
    }
    const next = demoState.platformerProgress.find((p) => p.levelId === levelId + 1);
    if (next) next.unlocked = true;

    if (totalEarned > 0) {
      demoState.balance += totalEarned;
      demoState.totalEarned += totalEarned;
      demoState.platformerEarnedToday += totalEarned;
    }

    addXp(level.xpReward, isFirstClear ? levelId * 10 : 3);
    res.json({
      levelId,
      isFirstClear,
      coinsCredited,
      bonusGzc,
      totalEarned,
      bestCoins: entry?.bestCoins ?? coinsCollected,
      dailyCap: PLATFORMER_DAILY_GZC_CAP,
      remainingToday: Math.max(0, remainingCap - totalEarned),
      dailyCapReached: remainingCap <= 0,
      state: buildBootstrap(),
    });
  });

  router.post('/fishing/gear/buy-rod', (req, res) => {
    const rodSlug = typeof req.body?.rodSlug === 'string' ? req.body.rodSlug : '';
    const def = FISHING_RODS_BY_SLUG.get(rodSlug);
    if (!def || def.price <= 0 || def.maxDurability <= 0) {
      res.status(400).json({ error: 'Esa caña no está en venta.' });
      return;
    }
    const existing = demoState.fishingGear.rods.find((r) => r.slug === def.slug);
    const currentUses = existing ? Math.max(0, existing.usesLeft) : 0;
    if (currentUses + def.maxDurability > def.maxStackDurability) {
      res.status(400).json({ error: `No puedes acumular más de ${def.maxStackDurability} usos de ${def.name}.` });
      return;
    }
    if (!debitDemoTotal(def.price)) {
      res.status(400).json({ error: `Necesitas ${def.price.toLocaleString('es-ES')} GZC para comprar ${def.name}.` });
      return;
    }
    demoState.totalSpent += def.price;
    const nextUses = currentUses + def.maxDurability;
    if (existing) {
      existing.usesLeft = nextUses;
      existing.maxDurability = def.maxDurability;
    } else {
      demoState.fishingGear.rods.push({ slug: def.slug, usesLeft: nextUses, maxDurability: def.maxDurability });
    }
    demoState.fishingGear.equippedRodSlug = def.slug;
    demoState.fishingGear.effectiveTier = getEffectiveFishingTier(
      demoState.fishingGear.equippedRodSlug,
      demoState.fishingGear.equippedHookSlug,
    );
    recordTx('fishing_gear_buy', -def.price, `La Coracha: ${def.name} (${nextUses} usos)`);
    res.json({ rod: def, usesLeft: nextUses, state: buildBootstrap() });
  });

  router.post('/fishing/gear/buy-hook', (req, res) => {
    const hookSlug = typeof req.body?.hookSlug === 'string' ? req.body.hookSlug : '';
    const def = FISHING_HOOKS_BY_SLUG.get(hookSlug);
    if (!def || def.packPrice <= 0 || def.packSize <= 0) {
      res.status(400).json({ error: 'Ese pack de anzuelos no está en venta.' });
      return;
    }
    const existing = demoState.fishingGear.hooks.find((h) => h.slug === def.slug);
    const currentQty = existing ? Math.max(0, existing.quantity) : 0;
    if (currentQty + def.packSize > def.maxQuantity) {
      res.status(400).json({ error: `No puedes llevar más de ${def.maxQuantity} uds. de ${def.name}.` });
      return;
    }
    if (!debitDemoTotal(def.packPrice)) {
      res.status(400).json({ error: `Necesitas ${def.packPrice.toLocaleString('es-ES')} GZC para este pack de ${def.name}.` });
      return;
    }
    demoState.totalSpent += def.packPrice;
    const nextQty = currentQty + def.packSize;
    if (existing) {
      existing.quantity = nextQty;
    } else {
      demoState.fishingGear.hooks.push({ slug: def.slug, quantity: nextQty });
    }
    demoState.fishingGear.equippedHookSlug = def.slug;
    demoState.fishingGear.effectiveTier = getEffectiveFishingTier(
      demoState.fishingGear.equippedRodSlug,
      demoState.fishingGear.equippedHookSlug,
    );
    recordTx('fishing_gear_buy', -def.packPrice, `La Coracha: pack x${def.packSize} ${def.name}`);
    res.json({ hook: def, quantity: nextQty, state: buildBootstrap() });
  });

  router.post('/fishing/gear/equip', (req, res) => {
    const rodSlug = typeof req.body?.rodSlug === 'string' ? req.body.rodSlug : undefined;
    const hookSlug = typeof req.body?.hookSlug === 'string' ? req.body.hookSlug : undefined;
    if (!rodSlug && !hookSlug) {
      res.status(400).json({ error: 'Equipo inválido.' });
      return;
    }
    if (rodSlug) {
      const def = FISHING_RODS_BY_SLUG.get(rodSlug);
      if (!def) {
        res.status(400).json({ error: 'Caña desconocida.' });
        return;
      }
      const owned = demoState.fishingGear.rods.find((r) => r.slug === def.slug);
      if (def.maxDurability > 0 && (!owned || owned.usesLeft <= 0)) {
        res.status(400).json({ error: `No te quedan usos de ${def.name}. Cómprala en La Coracha.` });
        return;
      }
      demoState.fishingGear.equippedRodSlug = def.slug;
    }
    if (hookSlug) {
      const def = FISHING_HOOKS_BY_SLUG.get(hookSlug);
      if (!def) {
        res.status(400).json({ error: 'Anzuelo desconocido.' });
        return;
      }
      const owned = demoState.fishingGear.hooks.find((h) => h.slug === def.slug);
      if (def.packSize > 0 && (!owned || owned.quantity <= 0)) {
        res.status(400).json({ error: `No te quedan ${def.name}. Compra un pack en La Coracha.` });
        return;
      }
      demoState.fishingGear.equippedHookSlug = def.slug;
    }
    demoState.fishingGear.effectiveTier = getEffectiveFishingTier(
      demoState.fishingGear.equippedRodSlug,
      demoState.fishingGear.equippedHookSlug,
    );
    res.json({ state: buildBootstrap() });
  });

  const getDemoFishSoldToday = () => {
    const { dayKey } = getDailyResetWindow();
    if (demoState.fishSoldDayKey !== dayKey) {
      demoState.fishSoldDayKey = dayKey;
      demoState.fishSoldToday = 0;
    }
    return demoState.fishSoldToday;
  };

  const getDemoFishInvValue = () =>
    demoState.fishInventory.reduce((s, f) => s + Math.max(0, f.quantity > 0 ? f.totalValueGzc : 0), 0);

  router.post('/fishing/start', (_req, res) => {
    const soldToday = getDemoFishSoldToday();
    const fishInvVal = getDemoFishInvValue();
    const remBefore = Math.max(0, FISH_DAILY_SELL_CAP - soldToday);
    if (remBefore <= 0) {
      res.status(400).json({
        error: `Ya has alcanzado el cupo diario de pesca (${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). No puedes pescar ni guardar más hasta las 10:00 h.`,
        capBlocked: true,
        capReadyToSell: false,
        soldToday,
        remaining: 0,
        inventoryValue: fishInvVal,
      });
      return;
    }
    if (fishInvVal >= remBefore) {
      res.status(400).json({
        error: `Ya tienes suficientes peces para completar el cupo diario de ${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC. Véndelos en La Coracha antes de seguir pescando.`,
        capBlocked: true,
        capReadyToSell: true,
        soldToday,
        remaining: remBefore,
        inventoryValue: fishInvVal,
      });
      return;
    }
    const isPractice = false;
    let activeRodSlug = demoState.fishingGear.equippedRodSlug;
    let activeHookSlug = demoState.fishingGear.equippedHookSlug;
    let brokeRodName: string | null = null;
    let ranOutHooksName: string | null = null;

    if (!isPractice) {
      const rodDef = FISHING_RODS_BY_SLUG.get(activeRodSlug) ?? FISHING_RODS_BY_SLUG.get(DEFAULT_FISHING_ROD_SLUG)!;
      if (rodDef.maxDurability > 0) {
        const owned = demoState.fishingGear.rods.find((r) => r.slug === rodDef.slug);
        if (!owned || owned.usesLeft <= 0) {
          activeRodSlug = DEFAULT_FISHING_ROD_SLUG;
          demoState.fishingGear.equippedRodSlug = DEFAULT_FISHING_ROD_SLUG;
        } else {
          owned.usesLeft -= 1;
          if (owned.usesLeft <= 0) {
            demoState.fishingGear.equippedRodSlug = DEFAULT_FISHING_ROD_SLUG;
            brokeRodName = rodDef.name;
          }
        }
      }

      const hookDef = FISHING_HOOKS_BY_SLUG.get(activeHookSlug) ?? FISHING_HOOKS_BY_SLUG.get(DEFAULT_FISHING_HOOK_SLUG)!;
      if (hookDef.packSize > 0) {
        const owned = demoState.fishingGear.hooks.find((h) => h.slug === hookDef.slug);
        if (!owned || owned.quantity <= 0) {
          activeHookSlug = DEFAULT_FISHING_HOOK_SLUG;
          demoState.fishingGear.equippedHookSlug = DEFAULT_FISHING_HOOK_SLUG;
        } else {
          owned.quantity -= 1;
          if (owned.quantity <= 0) {
            demoState.fishingGear.equippedHookSlug = DEFAULT_FISHING_HOOK_SLUG;
            ranOutHooksName = hookDef.name;
          }
        }
      }

      demoState.fishingGear.effectiveTier = getEffectiveFishingTier(
        demoState.fishingGear.equippedRodSlug,
        demoState.fishingGear.equippedHookSlug,
      );
    }

    const forceMegalodon = !isPractice && demoState.fishingGear.castsSinceLegendary >= MEGALODON_PITY_THRESHOLD;
    const roll = rollRandomFishCatch(activeRodSlug, activeHookSlug, { forceMegalodon });
    const token = crypto.randomUUID();
    demoState.fishingSessions.set(token, {
      speciesSlug: roll.species.slug,
      weightGrams: roll.weightGrams,
      valueGzc: roll.valueGzc,
      practice: isPractice,
    });
    const gearSnapshot: PlayerFishingGearState = {
      equippedRodSlug: demoState.fishingGear.equippedRodSlug,
      equippedHookSlug: demoState.fishingGear.equippedHookSlug,
      effectiveTier: demoState.fishingGear.effectiveTier,
      castsSinceLegendary: demoState.fishingGear.castsSinceLegendary,
      megalodonReady: demoState.fishingGear.castsSinceLegendary >= MEGALODON_PITY_THRESHOLD,
      rods: demoState.fishingGear.rods.map((r) => ({ ...r })),
      hooks: demoState.fishingGear.hooks.map((h) => ({ ...h })),
    };
    res.json({
      token,
      species: roll.species,
      weightGrams: roll.weightGrams,
      valueGzc: roll.valueGzc,
      effectiveDifficulty: roll.effectiveDifficulty,
      effectiveTier: roll.effectiveTier,
      isMegalodon: roll.isMegalodon,
      usedRodSlug: activeRodSlug,
      usedHookSlug: activeHookSlug,
      brokeRodName,
      ranOutHooksName,
      practice: isPractice,
      soldToday: getDemoFishSoldToday(),
      remaining: Math.max(0, FISH_DAILY_SELL_CAP - getDemoFishSoldToday()),
      fishingGear: gearSnapshot,
    });
  });

  router.post('/fishing/complete', (req, res) => {
    const token = String(req.body?.token ?? '');
    const session = demoState.fishingSessions.get(token);
    if (!session) {
      res.status(400).json({ error: 'Sesión de pesca caducada.' });
      return;
    }
    demoState.fishingSessions.delete(token);
    const caught = req.body?.caught === undefined ? true : Boolean(req.body?.caught);
    const species = FISH_SPECIES_BY_SLUG.get(session.speciesSlug);
    const soldTodayNow = getDemoFishSoldToday();
    const fishInvNow = getDemoFishInvValue();
    const remNow = Math.max(0, FISH_DAILY_SELL_CAP - soldTodayNow);
    const capReadyNow = remNow > 0 && fishInvNow >= remNow;
    if (session.practice || remNow <= 0 || capReadyNow) {
      res.json({
        caught: species
          ? { species, weightGrams: session.weightGrams, valueGzc: 0 }
          : caught,
        practice: true,
        capReadyToSell: capReadyNow,
        inventoryValue: fishInvNow,
        soldToday: soldTodayNow,
        remaining: remNow,
      });
      return;
    }
    if (caught && species) {
      const existing = demoState.fishInventory.find((f) => f.speciesSlug === session.speciesSlug);
      if (existing) {
        existing.quantity += 1;
        existing.bestWeightGrams = Math.max(existing.bestWeightGrams, session.weightGrams);
        existing.totalValueGzc += session.valueGzc;
      } else {
        demoState.fishInventory.push({
          speciesSlug: session.speciesSlug,
          quantity: 1,
          bestWeightGrams: session.weightGrams,
          totalValueGzc: session.valueGzc,
        });
      }
      if (species.rarity === 'legendario') {
        demoState.fishingGear.castsSinceLegendary = 0;
      } else {
        demoState.fishingGear.castsSinceLegendary += 1;
      }
      demoState.fishingGear.megalodonReady =
        demoState.fishingGear.castsSinceLegendary >= MEGALODON_PITY_THRESHOLD;
    }
    const updatedFishInv = getDemoFishInvValue();
    res.json({
      caught: species
        ? { species, weightGrams: session.weightGrams, valueGzc: session.valueGzc }
        : caught,
      practice: false,
      remaining: remNow,
      inventoryValue: updatedFishInv,
      capReadyToSell: remNow > 0 && updatedFishInv >= remNow,
      state: buildBootstrap(),
    });
  });

  router.post('/fishing/miss', (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const surrender = Boolean(req.body?.surrender);
    let sessionIsMegalodon = false;
    if (token) {
      const session = demoState.fishingSessions.get(token);
      if (session) {
        sessionIsMegalodon = session.speciesSlug === MEGALODON_SLUG;
        demoState.fishingSessions.delete(token);
      }
    }
    if (
      surrender &&
      (sessionIsMegalodon || demoState.fishingGear.castsSinceLegendary >= MEGALODON_PITY_THRESHOLD)
    ) {
      demoState.fishingGear.castsSinceLegendary = 0;
      demoState.fishingGear.megalodonReady = false;
      const gearSnapshot: PlayerFishingGearState = {
        equippedRodSlug: demoState.fishingGear.equippedRodSlug,
        equippedHookSlug: demoState.fishingGear.equippedHookSlug,
        effectiveTier: demoState.fishingGear.effectiveTier,
        castsSinceLegendary: demoState.fishingGear.castsSinceLegendary,
        megalodonReady: false,
        rods: demoState.fishingGear.rods.map((r) => ({ ...r })),
        hooks: demoState.fishingGear.hooks.map((h) => ({ ...h })),
      };
      res.json({ ok: true, surrenderedMegalodon: true, fishingGear: gearSnapshot });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/fishing/sell-status', (_req, res) => {
    const earnedToday = getDemoFishSoldToday();
    const inventoryValue = getDemoFishInvValue();
    const remaining = Math.max(0, FISH_DAILY_SELL_CAP - earnedToday);
    const capReadyToSell = remaining > 0 && inventoryValue >= remaining;
    res.json({
      earnedToday,
      dailyCap: FISH_DAILY_SELL_CAP,
      remaining,
      inventoryValue,
      capReadyToSell,
      practice: remaining <= 0 || capReadyToSell,
    });
  });

  router.post('/fishing/sell', (req, res) => {
    const slug = typeof req.body?.speciesSlug === 'string' ? req.body.speciesSlug : null;
    const requestedQtyRaw = Number(req.body?.quantity);
    const quantity = Number.isInteger(requestedQtyRaw) && requestedQtyRaw > 0 ? requestedQtyRaw : undefined;

    const soldToday = getDemoFishSoldToday();
    const remainingCap = Math.max(0, FISH_DAILY_SELL_CAP - soldToday);
    if (remainingCap <= 0) {
      res.status(400).json({
        error: `Has alcanzado el límite diario de venta de pesca (${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy). Puedes seguir pescando y vender el resto mañana.`,
      });
      return;
    }

    const targets = demoState.fishInventory.filter((f) => f.quantity > 0 && (!slug || f.speciesSlug === slug));
    if (targets.length === 0) {
      res.status(400).json({ error: 'No tienes peces para vender en La Coracha.' });
      return;
    }

    let budget = remainingCap;
    let soldCount = 0;
    let totalGzc = 0;
    let skippedCount = 0;
    const nextInventory: PlayerFishEntry[] = [];
    const leftoverIndices: Array<{ idx: number; requestedLeft: number }> = [];

    for (const f of demoState.fishInventory) {
      if (f.quantity <= 0) continue;
      if (slug && f.speciesSlug !== slug) {
        nextInventory.push(f);
        continue;
      }

      const fallback = FISH_SPECIES_BY_SLUG.get(f.speciesSlug)?.basePrice ?? 10;
      const stackVal = f.totalValueGzc || f.quantity * fallback;
      const requestedQty = slug && quantity ? Math.min(f.quantity, quantity) : f.quantity;
      const unitApprox = Math.max(1, Math.round(stackVal / f.quantity));

      let sellQty = 0;
      let payout = 0;
      if (requestedQty >= f.quantity && stackVal <= budget) {
        sellQty = f.quantity;
        payout = stackVal;
      } else {
        const maxUnits = Math.min(requestedQty, Math.floor(budget / unitApprox));
        if (maxUnits > 0) {
          sellQty = maxUnits;
          payout =
            sellQty >= f.quantity
              ? stackVal
              : Math.max(1, Math.round((stackVal / f.quantity) * sellQty));
          while (sellQty > 0 && payout > budget) {
            sellQty -= 1;
            payout =
              sellQty <= 0
                ? 0
                : Math.max(1, Math.round((stackVal / f.quantity) * sellQty));
          }
        }
      }

      const requestedLeft = requestedQty - sellQty;
      if (sellQty <= 0 || payout <= 0) {
        const idx = nextInventory.length;
        nextInventory.push({ ...f, totalValueGzc: stackVal });
        leftoverIndices.push({ idx, requestedLeft: requestedQty });
        continue;
      }

      budget -= payout;
      soldCount += sellQty;
      totalGzc += payout;

      const leftQty = f.quantity - sellQty;
      if (leftQty > 0) {
        const idx = nextInventory.length;
        nextInventory.push({
          ...f,
          quantity: leftQty,
          totalValueGzc: Math.max(0, stackVal - payout),
        });
        if (requestedLeft > 0) {
          leftoverIndices.push({ idx, requestedLeft });
        }
      }
    }

    if (budget > 0 && leftoverIndices.length > 0) {
      leftoverIndices.sort((a, b) => {
        const fa = nextInventory[a.idx];
        const fb = nextInventory[b.idx];
        return fa.totalValueGzc / Math.max(1, fa.quantity) - fb.totalValueGzc / Math.max(1, fb.quantity);
      });
      const pick = leftoverIndices[0];
      const item = nextInventory[pick.idx];
      const unitApprox = Math.max(1, Math.round(item.totalValueGzc / Math.max(1, item.quantity)));
      totalGzc += budget;
      soldCount += 1;
      budget = 0;
      pick.requestedLeft = Math.max(0, pick.requestedLeft - 1);
      if (item.quantity - 1 <= 0) {
        nextInventory.splice(pick.idx, 1);
      } else {
        item.quantity -= 1;
        item.totalValueGzc = Math.max(0, item.totalValueGzc - unitApprox);
      }
    }
    for (const lr of leftoverIndices) skippedCount += lr.requestedLeft;

    if (soldCount <= 0 || totalGzc <= 0) {
      res.status(400).json({ error: 'No tienes peces válidos para vender.' });
      return;
    }

    demoState.fishInventory = nextInventory;
    demoState.balance += totalGzc;
    demoState.totalEarned += totalGzc;
    demoState.fishSoldToday = soldToday + totalGzc;
    const remaining = Math.max(0, FISH_DAILY_SELL_CAP - demoState.fishSoldToday);
    const inventoryValue = getDemoFishInvValue();

    res.json({
      soldCount,
      totalGzc,
      skippedCount,
      earnedToday: demoState.fishSoldToday,
      dailyCap: FISH_DAILY_SELL_CAP,
      remaining,
      inventoryValue,
      capReadyToSell: remaining > 0 && inventoryValue >= remaining,
      hitCap: remaining <= 0,
      state: buildBootstrap(),
    });
  });

  router.post('/hunting/gear/buy-shotgun', (req, res) => {
    const slug = String(req.body?.shotgunSlug ?? '');
    const def = HUNTING_SHOTGUNS_BY_SLUG.get(slug);
    if (!def || def.price <= 0 || def.maxDurability <= 0) {
      res.status(400).json({ error: 'Esa escopeta no está a la venta.' });
      return;
    }
    const existing = demoState.huntingGear.shotguns.find((s) => s.slug === def.slug);
    const currentUses = existing ? Math.max(0, existing.usesLeft) : 0;
    if (currentUses + def.maxDurability > def.maxStackDurability) {
      res.status(400).json({ error: `No puedes acumular más de ${def.maxStackDurability} usos de ${def.name}.` });
      return;
    }
    if (!debitDemoTotal(def.price)) {
      res.status(400).json({ error: `Necesitas ${def.price} GZC.` });
      return;
    }
    demoState.totalSpent += def.price;
    const nextUses = currentUses + def.maxDurability;
    if (existing) {
      existing.usesLeft = nextUses;
      existing.maxDurability = def.maxDurability;
    } else {
      demoState.huntingGear.shotguns.push({
        slug: def.slug,
        usesLeft: nextUses,
        maxDurability: def.maxDurability,
      });
    }
    if (!demoState.huntingGear.ownedShotgunSlugs.includes(def.slug)) {
      demoState.huntingGear.ownedShotgunSlugs.push(def.slug);
    }
    demoState.huntingGear.equippedShotgunSlug = def.slug;
    demoState.huntingGear.capacity = def.capacity;
    res.json({ ok: true, usesLeft: nextUses, state: buildBootstrap() });
  });

  router.post('/hunting/gear/buy-ammo', (req, res) => {
    const qty = Math.floor(Number(req.body?.quantity ?? 0));
    if (!HUNTING_AMMO_PACKS.includes(qty as (typeof HUNTING_AMMO_PACKS)[number])) {
      res.status(400).json({ error: 'Cantidad de balas inválida.' });
      return;
    }
    if (demoState.huntingGear.ammo + qty > HUNTING_AMMO_MAX_STOCK) {
      res.status(400).json({ error: `Máximo ${HUNTING_AMMO_MAX_STOCK} cartuchos.` });
      return;
    }
    const cost = qty * HUNTING_AMMO_UNIT_PRICE;
    if (!debitDemoTotal(cost)) {
      res.status(400).json({ error: `Necesitas ${cost} GZC.` });
      return;
    }
    demoState.totalSpent += cost;
    demoState.huntingGear.ammo += qty;
    res.json({ ok: true, ammo: demoState.huntingGear.ammo, cost, state: buildBootstrap() });
  });

  router.post('/hunting/gear/equip', (req, res) => {
    const slug = String(req.body?.shotgunSlug ?? '');
    const def = HUNTING_SHOTGUNS_BY_SLUG.get(slug);
    if (!def) {
      res.status(400).json({ error: 'Escopeta inválida.' });
      return;
    }
    const owned = demoState.huntingGear.shotguns.find((s) => s.slug === def.slug);
    if (def.maxDurability > 0 && (!owned || owned.usesLeft <= 0)) {
      res.status(400).json({ error: `No te quedan usos de ${def.name}. Cómprala en La Coracha.` });
      return;
    }
    demoState.huntingGear.equippedShotgunSlug = def.slug;
    demoState.huntingGear.capacity = def.capacity;
    res.json({ ok: true, state: buildBootstrap() });
  });

  const getDemoHuntSoldToday = (): number => {
    const { dayKey } = getDailyResetWindow();
    if (demoState.huntSoldDayKey !== dayKey) {
      demoState.huntSoldDayKey = dayKey;
      demoState.huntSoldToday = 0;
    }
    return demoState.huntSoldToday;
  };

  const getDemoHuntInvValue = () =>
    demoState.huntInventory.reduce((s, h) => s + Math.max(0, h.quantity > 0 ? h.totalValueGzc : 0), 0);

  router.post('/hunting/start', (req, res) => {
    const rawForce = typeof req.body?.forceSlug === 'string' ? req.body.forceSlug.trim() : '';
    const forcedSpecies = rawForce ? HUNT_SPECIES_BY_SLUG.get(rawForce) ?? null : null;

    const soldToday = getDemoHuntSoldToday();
    const huntInvVal = getDemoHuntInvValue();
    const remBefore = Math.max(0, HUNT_DAILY_SELL_CAP - soldToday);
    if (!forcedSpecies && remBefore <= 0) {
      res.status(400).json({
        error: `Ya has alcanzado el cupo diario de caza (${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). No puedes cazar ni guardar más hasta las 10:00 h.`,
        capBlocked: true,
        capReadyToSell: false,
        soldToday,
        remaining: 0,
        inventoryValue: huntInvVal,
      });
      return;
    }
    if (!forcedSpecies && huntInvVal >= remBefore) {
      res.status(400).json({
        error: `Ya tienes suficientes piezas para completar el cupo diario de ${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC. Véndelas en La Coracha antes de seguir cazando.`,
        capBlocked: true,
        capReadyToSell: true,
        soldToday,
        remaining: remBefore,
        inventoryValue: huntInvVal,
      });
      return;
    }
    const isPractice = false;
    if (!forcedSpecies && !isPractice && demoState.huntingGear.ammo <= 0) {
      res.status(400).json({
        error: 'No tienes balas. Compra cartuchos en la Armería de La Coracha.',
      });
      return;
    }
    let activeSlug = demoState.huntingGear.equippedShotgunSlug;
    let activeDef = HUNTING_SHOTGUNS_BY_SLUG.get(activeSlug) ?? HUNTING_SHOTGUNS_BY_SLUG.get(DEFAULT_HUNTING_SHOTGUN_SLUG)!;
    let brokeShotgunName: string | null = null;
    if (!forcedSpecies && !isPractice && activeDef.maxDurability > 0) {
      const owned = demoState.huntingGear.shotguns.find((s) => s.slug === activeDef.slug);
      if (!owned || owned.usesLeft <= 0) {
        activeSlug = DEFAULT_HUNTING_SHOTGUN_SLUG;
        activeDef = HUNTING_SHOTGUNS_BY_SLUG.get(DEFAULT_HUNTING_SHOTGUN_SLUG)!;
        demoState.huntingGear.equippedShotgunSlug = DEFAULT_HUNTING_SHOTGUN_SLUG;
        demoState.huntingGear.capacity = activeDef.capacity;
      } else {
        owned.usesLeft -= 1;
        if (owned.usesLeft <= 0) {
          demoState.huntingGear.ownedShotgunSlugs = demoState.huntingGear.ownedShotgunSlugs.filter(
            (s) => s !== activeDef.slug,
          );
          demoState.huntingGear.equippedShotgunSlug = DEFAULT_HUNTING_SHOTGUN_SLUG;
          demoState.huntingGear.capacity = HUNTING_SHOTGUNS_BY_SLUG.get(DEFAULT_HUNTING_SHOTGUN_SLUG)!.capacity;
          brokeShotgunName = activeDef.name;
        }
      }
    }
    if (forcedSpecies && demoState.huntingGear.ammo < activeDef.capacity) {
      demoState.huntingGear.ammo = Math.max(demoState.huntingGear.ammo, activeDef.capacity * 4);
    }
    const loadedAmmo = isPractice || forcedSpecies
      ? activeDef.capacity
      : Math.min(activeDef.capacity, demoState.huntingGear.ammo);
    if (!isPractice && !forcedSpecies) {
      demoState.huntingGear.ammo -= loadedAmmo;
    }
    const roll = forcedSpecies
      ? (() => {
          const weightGrams = Math.round(
            forcedSpecies.minGrams + Math.random() * (forcedSpecies.maxGrams - forcedSpecies.minGrams),
          );
          const weightRatio =
            (weightGrams - forcedSpecies.minGrams) /
            Math.max(1, forcedSpecies.maxGrams - forcedSpecies.minGrams);
          const valueGzc = Math.round(forcedSpecies.basePrice * (0.85 + weightRatio * 0.45));
          return { species: forcedSpecies, weightGrams, valueGzc };
        })()
      : rollRandomHuntCatch();
    const token = crypto.randomUUID();
    demoState.huntingSessions.set(token, {
      speciesSlug: roll.species.slug,
      weightGrams: roll.weightGrams,
      valueGzc: roll.valueGzc,
      loadedAmmo,
      practice: isPractice,
      forcedDemo: Boolean(forcedSpecies),
    });
    res.json({
      token,
      species: roll.species,
      weightGrams: roll.weightGrams,
      valueGzc: roll.valueGzc,
      loadedAmmo,
      usedShotgunSlug: activeSlug,
      brokeShotgunName,
      practice: isPractice,
      soldToday: getDemoHuntSoldToday(),
      remaining: Math.max(0, HUNT_DAILY_SELL_CAP - getDemoHuntSoldToday()),
      inventoryValue: huntInvVal,
      capReadyToSell: remBefore > 0 && huntInvVal >= remBefore,
      huntingGear: {
        ...demoState.huntingGear,
        ownedShotgunSlugs: [...demoState.huntingGear.ownedShotgunSlugs],
        shotguns: demoState.huntingGear.shotguns.map((s) => ({ ...s })),
      },
    });
  });

  router.post('/hunting/complete', (req, res) => {
    const token = String(req.body?.token ?? '');
    const session = demoState.huntingSessions.get(token);
    if (!session) {
      res.status(400).json({ error: 'Sesión de caza caducada.' });
      return;
    }
    demoState.huntingSessions.delete(token);
    const species = HUNT_SPECIES_BY_SLUG.get(session.speciesSlug);
    const soldTodayNow = getDemoHuntSoldToday();
    const huntInvNow = getDemoHuntInvValue();
    const remNow = Math.max(0, HUNT_DAILY_SELL_CAP - soldTodayNow);
    const capReadyNow = remNow > 0 && huntInvNow >= remNow;
    if (session.practice || remNow <= 0 || capReadyNow) {
      if (!session.practice && !session.forcedDemo && session.loadedAmmo > 0) {
        demoState.huntingGear.ammo += session.loadedAmmo;
      }
      res.json({
        caught: {
          species,
          weightGrams: session.weightGrams,
          valueGzc: 0,
        },
        practice: true,
        capReadyToSell: capReadyNow,
        inventoryValue: huntInvNow,
        soldToday: soldTodayNow,
        remaining: remNow,
        huntingGear: {
          ...demoState.huntingGear,
          ownedShotgunSlugs: [...demoState.huntingGear.ownedShotgunSlugs],
          shotguns: demoState.huntingGear.shotguns.map((s) => ({ ...s })),
        },
      });
      return;
    }
    const shotsFired = Math.max(
      1,
      Math.min(session.loadedAmmo, Math.floor(Number(req.body?.shotsFired ?? 1))),
    );
    if (!session.forcedDemo) {
      demoState.huntingGear.ammo += Math.max(0, session.loadedAmmo - shotsFired);
    }
    if (species) {
      const existing = demoState.huntInventory.find((h) => h.speciesSlug === session.speciesSlug);
      if (existing) {
        existing.quantity += 1;
        existing.bestWeightGrams = Math.max(existing.bestWeightGrams, session.weightGrams);
        existing.totalValueGzc += session.valueGzc;
      } else {
        demoState.huntInventory.push({
          speciesSlug: session.speciesSlug,
          quantity: 1,
          bestWeightGrams: session.weightGrams,
          totalValueGzc: session.valueGzc,
        });
      }
    }
    const updatedHuntInv = getDemoHuntInvValue();
    res.json({
      caught: {
        species,
        weightGrams: session.weightGrams,
        valueGzc: session.valueGzc,
      },
      practice: false,
      remaining: remNow,
      inventoryValue: updatedHuntInv,
      capReadyToSell: remNow > 0 && updatedHuntInv >= remNow,
      huntingGear: {
        ...demoState.huntingGear,
        ownedShotgunSlugs: [...demoState.huntingGear.ownedShotgunSlugs],
        shotguns: demoState.huntingGear.shotguns.map((s) => ({ ...s })),
      },
      state: buildBootstrap(),
    });
  });

  router.post('/hunting/miss', (req, res) => {
    const token = String(req.body?.token ?? '');
    const session = demoState.huntingSessions.get(token);
    if (session) {
      demoState.huntingSessions.delete(token);
      if (!session.practice && !session.forcedDemo) {
        const shotsFired = Math.max(
          0,
          Math.min(session.loadedAmmo, Math.floor(Number(req.body?.shotsFired ?? session.loadedAmmo))),
        );
        demoState.huntingGear.ammo += Math.max(0, session.loadedAmmo - shotsFired);
      }
    }
    res.json({
      ok: true,
      huntingGear: {
        ...demoState.huntingGear,
        ownedShotgunSlugs: [...demoState.huntingGear.ownedShotgunSlugs],
        shotguns: demoState.huntingGear.shotguns.map((s) => ({ ...s })),
      },
    });
  });

  router.get('/hunting/sell-status', (_req, res) => {
    const earnedToday = getDemoHuntSoldToday();
    const inventoryValue = getDemoHuntInvValue();
    const remaining = Math.max(0, HUNT_DAILY_SELL_CAP - earnedToday);
    const capReadyToSell = remaining > 0 && inventoryValue >= remaining;
    res.json({
      earnedToday,
      dailyCap: HUNT_DAILY_SELL_CAP,
      remaining,
      inventoryValue,
      capReadyToSell,
      practice: remaining <= 0 || capReadyToSell,
    });
  });

  router.post('/hunting/sell', (req, res) => {
    const slug = typeof req.body?.speciesSlug === 'string' ? req.body.speciesSlug : null;
    const requestedQtyRaw = Number(req.body?.quantity);
    const quantity = Number.isInteger(requestedQtyRaw) && requestedQtyRaw > 0 ? requestedQtyRaw : undefined;

    const soldToday = getDemoHuntSoldToday();
    const remainingCap = Math.max(0, HUNT_DAILY_SELL_CAP - soldToday);
    if (remainingCap <= 0) {
      res.status(400).json({
        error: `Has alcanzado el límite diario de venta de caza (${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy). Puedes seguir cazando y vender el resto mañana.`,
      });
      return;
    }

    const targets = demoState.huntInventory.filter((h) => h.quantity > 0 && (!slug || h.speciesSlug === slug));
    if (targets.length === 0) {
      res.status(400).json({ error: 'No tienes piezas de caza para vender en La Coracha.' });
      return;
    }

    let budget = remainingCap;
    let soldCount = 0;
    let totalGzc = 0;
    let skippedCount = 0;
    const nextInventory: PlayerHuntEntry[] = [];
    const leftoverIndices: Array<{ idx: number; requestedLeft: number }> = [];

    for (const h of demoState.huntInventory) {
      if (h.quantity <= 0) continue;
      if (slug && h.speciesSlug !== slug) {
        nextInventory.push(h);
        continue;
      }

      const fallback = HUNT_SPECIES_BY_SLUG.get(h.speciesSlug)?.basePrice ?? 15;
      const stackVal = h.totalValueGzc || h.quantity * fallback;
      const requestedQty = slug && quantity ? Math.min(h.quantity, quantity) : h.quantity;
      const unitApprox = Math.max(1, Math.round(stackVal / h.quantity));

      let sellQty = 0;
      let payout = 0;
      if (requestedQty >= h.quantity && stackVal <= budget) {
        sellQty = h.quantity;
        payout = stackVal;
      } else {
        const maxUnits = Math.min(requestedQty, Math.floor(budget / unitApprox));
        if (maxUnits > 0) {
          sellQty = maxUnits;
          payout =
            sellQty >= h.quantity
              ? stackVal
              : Math.max(1, Math.round((stackVal / h.quantity) * sellQty));
          while (sellQty > 0 && payout > budget) {
            sellQty -= 1;
            payout =
              sellQty <= 0
                ? 0
                : Math.max(1, Math.round((stackVal / h.quantity) * sellQty));
          }
        }
      }

      const requestedLeft = requestedQty - sellQty;
      if (sellQty <= 0 || payout <= 0) {
        const idx = nextInventory.length;
        nextInventory.push({ ...h, totalValueGzc: stackVal });
        leftoverIndices.push({ idx, requestedLeft: requestedQty });
        continue;
      }

      budget -= payout;
      soldCount += sellQty;
      totalGzc += payout;

      const leftQty = h.quantity - sellQty;
      if (leftQty > 0) {
        const idx = nextInventory.length;
        nextInventory.push({
          ...h,
          quantity: leftQty,
          totalValueGzc: Math.max(0, stackVal - payout),
        });
        if (requestedLeft > 0) {
          leftoverIndices.push({ idx, requestedLeft });
        }
      }
    }

    if (budget > 0 && leftoverIndices.length > 0) {
      leftoverIndices.sort((a, b) => {
        const ha = nextInventory[a.idx];
        const hb = nextInventory[b.idx];
        return ha.totalValueGzc / Math.max(1, ha.quantity) - hb.totalValueGzc / Math.max(1, hb.quantity);
      });
      const pick = leftoverIndices[0];
      const item = nextInventory[pick.idx];
      const unitApprox = Math.max(1, Math.round(item.totalValueGzc / Math.max(1, item.quantity)));
      totalGzc += budget;
      soldCount += 1;
      budget = 0;
      pick.requestedLeft = Math.max(0, pick.requestedLeft - 1);
      if (item.quantity - 1 <= 0) {
        nextInventory.splice(pick.idx, 1);
      } else {
        item.quantity -= 1;
        item.totalValueGzc = Math.max(0, item.totalValueGzc - unitApprox);
      }
    }
    for (const lr of leftoverIndices) skippedCount += lr.requestedLeft;

    if (soldCount <= 0 || totalGzc <= 0) {
      res.status(400).json({ error: 'No tienes piezas de caza válidas para vender.' });
      return;
    }

    demoState.huntInventory = nextInventory;
    demoState.balance += totalGzc;
    demoState.totalEarned += totalGzc;
    demoState.huntSoldToday = soldToday + totalGzc;
    const remaining = Math.max(0, HUNT_DAILY_SELL_CAP - demoState.huntSoldToday);
    const inventoryValue = getDemoHuntInvValue();

    res.json({
      soldCount,
      totalGzc,
      skippedCount,
      earnedToday: demoState.huntSoldToday,
      dailyCap: HUNT_DAILY_SELL_CAP,
      remaining,
      inventoryValue,
      capReadyToSell: remaining > 0 && inventoryValue >= remaining,
      hitCap: remaining <= 0,
      state: buildBootstrap(),
    });
  });

  router.get('/church/status', (_req, res) => {
    const rank = demoState.churchTotalDonated >= CHURCH_RANK_MIN_DONATION ? 1 : null;
    const basePerHour = computeChurchBasePerHour(demoState.churchTotalDonated);
    const rankBonusPerHour = computeChurchRankBonusPerHour(rank, demoState.churchTotalDonated);
    res.json({
      donatedToday: demoState.churchDonatedToday,
      dailyCap: CHURCH_DAILY_CAP,
      step: CHURCH_DONATION_STEP,
      minDonation: CHURCH_DONATION_MIN,
      maxSingleDonation: CHURCH_DONATION_MAX_SINGLE,
      rankMinDonation: CHURCH_RANK_MIN_DONATION,
      me: {
        totalDonated: demoState.churchTotalDonated,
        donationsCount: demoState.churchDonationsCount,
        rank,
        title: getChurchRankTitle(rank, demoState.churchTotalDonated),
        basePerHour,
        rankBonusPerHour,
        totalPerHour: basePerHour + rankBonusPerHour,
      },
      devotees: [],
    });
  });

  router.post('/church/donate', (req, res) => {
    const amount = Math.floor(Number(req.body?.amount) || 0);
    if (amount < CHURCH_DONATION_MIN || amount > CHURCH_DONATION_MAX_SINGLE || !debitDemoTotal(amount)) {
      res.status(400).json({ error: 'Cantidad de donativo no válida.' });
      return;
    }
    demoState.totalSpent += amount;
    demoState.churchTotalDonated += amount;
    demoState.churchDonationsCount += 1;
    demoState.churchDonatedToday += amount;
    res.json({ state: buildBootstrap() });
  });

  // Independent demo routes for Catedral de Jerez
  const buildJerezDemoChurch = () => {
    const rank = demoState.jerezChurchTotalDonated >= CHURCH_RANK_MIN_DONATION ? 1 : null;
    const basePerHour = computeChurchBasePerHour(demoState.jerezChurchTotalDonated);
    const rankBonusPerHour = computeChurchRankBonusPerHour(rank, demoState.jerezChurchTotalDonated);
    return {
      donatedToday: demoState.jerezChurchDonatedToday,
      dailyCap: CHURCH_DAILY_CAP,
      step: CHURCH_DONATION_STEP,
      minDonation: CHURCH_DONATION_MIN,
      maxSingleDonation: CHURCH_DONATION_MAX_SINGLE,
      rankMinDonation: CHURCH_RANK_MIN_DONATION,
      me: {
        totalDonated: demoState.jerezChurchTotalDonated,
        donationsCount: demoState.jerezChurchDonationsCount,
        rank,
        title: getChurchRankTitle(rank, demoState.jerezChurchTotalDonated),
        basePerHour,
        rankBonusPerHour,
        totalPerHour: basePerHour + rankBonusPerHour,
      },
      devotees: [],
    };
  };

  router.get('/church/jerez/status', (_req, res) => {
    res.json(buildJerezDemoChurch());
  });

  router.post('/church/jerez/donate', (req, res) => {
    const amount = Math.floor(Number(req.body?.amount) || 0);
    if (amount < CHURCH_DONATION_MIN || amount > CHURCH_DONATION_MAX_SINGLE || !debitDemoTotal(amount)) {
      res.status(400).json({ error: 'Cantidad de donativo no válida.' });
      return;
    }
    demoState.totalSpent += amount;
    demoState.jerezChurchTotalDonated += amount;
    demoState.jerezChurchDonationsCount += 1;
    demoState.jerezChurchDonatedToday += amount;
    res.json({ donated: amount, church: buildJerezDemoChurch(), state: buildBootstrap() });
  });

  router.get('/fairground/status', (_req, res) => {
    const cooldownLeft = Math.max(
      0,
      Math.ceil((demoState.fairgroundLastClaimAt + FAIRGROUND_COOLDOWN_SECONDS * 1000 - Date.now()) / 1000),
    );
    res.json({
      rides: FAIRGROUND_RIDES,
      earnedToday: demoState.fairgroundEarnedToday,
      dailyCap: FAIRGROUND_DAILY_CAP,
      cooldownSeconds: FAIRGROUND_COOLDOWN_SECONDS,
      cooldownLeft,
      minSeconds: FAIRGROUND_MIN_SECONDS,
    });
  });

  router.post('/fairground/start', (req, res) => {
    res.json({ token: crypto.randomUUID(), rideId: req.body?.rideId ?? 'noria' });
  });

  router.post('/fairground/finish', (_req, res) => {
    const reward = 50;
    demoState.balance += reward;
    demoState.totalEarned += reward;
    demoState.fairgroundEarnedToday += reward;
    demoState.fairgroundLastClaimAt = Date.now();
    res.json({ reward, state: buildBootstrap() });
  });

  const getDemoHighwayEarnedToday = (): number => {
    const { dayKey } = getDailyResetWindow();
    if (demoState.highwayDayKey !== dayKey) {
      demoState.highwayDayKey = dayKey;
      demoState.highwayEarnedToday = 0;
    }
    return demoState.highwayEarnedToday;
  };

  router.get('/highway/leaderboard', (req, res) => {
    const reqCarId = Number(req.query.carId);
    const refCar =
      (Number.isInteger(reqCarId) && reqCarId > 0
        ? demoState.cars.find((c) => c.id === reqCarId)
        : undefined) ??
      demoState.cars.find((c) => c.isActive) ??
      demoState.cars[0];
    const carBonus = refCar
      ? getCarHighwayBonus(refCar.modelSlug)
      : {
          tier: 0,
          tierLabel: 'Sin coche',
          multiplier: 1,
          bonusPctLabel: 'Requiere coche propio',
          maxRunReward: 450,
          dailyCap: HIGHWAY_DAILY_GZC_CAP,
        };
    const leaderboard = demoState.highwayBest ? [demoState.highwayBest] : [];
    res.json({
      leaderboard,
      personalBest: demoState.highwayBest,
      earnedToday: getDemoHighwayEarnedToday(),
      dailyCap: carBonus.dailyCap,
      rewardMultiplier: carBonus.multiplier,
      carBonusPctLabel: carBonus.bonusPctLabel,
    });
  });

  router.post('/highway/start', (req, res) => {
    const carId = Number(req.body?.carId);
    const ownedCar = demoState.cars.find((c) => c.id === carId);
    if (!ownedCar) {
      res.status(403).json({
        error: 'Solo puedes entrar a Carrera Online con un coche en propiedad. Los coches robados tienen el acceso prohibido.',
      });
      return;
    }
    const curCond = Math.max(0, Math.min(100, Number(ownedCar.conditionPct ?? 100)));
    const curFuel = Math.max(0, Math.min(100, Number(ownedCar.fuelPct ?? 100)));
    if (curCond <= 0 || curFuel <= 0) {
      res.status(400).json({
        error:
          curCond <= 0 && curFuel <= 0
            ? 'Tu coche está averiado y sin gasolina. Repáralo y reposta antes de entrar.'
            : curCond <= 0
              ? 'Tu coche necesita reparación (0%).'
              : 'Tu coche se quedó sin gasolina (0%).',
      });
      return;
    }
    const carBonus = getCarHighwayBonus(ownedCar.modelSlug);
    const earnedToday = getDemoHighwayEarnedToday();
    if (earnedToday >= carBonus.dailyCap) {
      res.status(403).json({
        error: `Has alcanzado el límite diario de ${carBonus.dailyCap.toLocaleString('es-ES')} GZC en un jugador. Puedes seguir creando y jugando carreras multijugador (sin ganar monedas hasta mañana).`,
      });
      return;
    }
    const runToken = crypto.randomUUID();
    demoState.highwaySessions.set(runToken, {
      carId: ownedCar.id,
      modelSlug: ownedCar.modelSlug,
      paintColor: ownedCar.paintColor,
      startedAt: Date.now(),
    });
    res.json({
      runToken,
      carId: ownedCar.id,
      modelSlug: ownedCar.modelSlug,
      conditionPct: curCond,
      fuelPct: curFuel,
      earnedToday,
      dailyCap: carBonus.dailyCap,
      rewardMultiplier: carBonus.multiplier,
      isMultiplayer: false,
      multiplayerMultiplier: 1,
      maxRunReward: carBonus.maxRunReward,
    });
  });

  router.post('/highway/finish', (req, res) => {
    const runToken = String(req.body?.runToken ?? '');
    const run = demoState.highwaySessions.get(runToken);
    if (!run) {
      res.status(400).json({ error: 'Sesión de Carrera Online caducada.' });
      return;
    }
    demoState.highwaySessions.delete(runToken);
    const distanceMeters = Math.max(0, Math.floor(Number(req.body?.distanceMeters) || 0));
    const topSpeedKmh = Math.max(0, Math.floor(Number(req.body?.topSpeedKmh) || 0));
    const dodgedCount = Math.max(0, Math.floor(Number(req.body?.dodgedCount) || 0));
    const nearMissCount = Math.max(0, Math.floor(Number(req.body?.nearMissCount) || 0));

    const { wearLostPct, fuelLostPct } = computeHighwayWearAndFuel(distanceMeters);
    const carObj = demoState.cars.find((c) => c.id === run.carId);
    if (carObj) {
      carObj.conditionPct = Math.max(0, Math.min(100, (carObj.conditionPct ?? 100) - wearLostPct));
      carObj.fuelPct = Math.max(0, Math.min(100, (carObj.fuelPct ?? 100) - fuelLostPct));
    }

    const carBonus = getCarHighwayBonus(run.modelSlug);
    const earnedSoFar = getDemoHighwayEarnedToday();
    const remaining = Math.max(0, carBonus.dailyCap - earnedSoFar);
    const elapsedSec = Math.max(0.5, (Date.now() - run.startedAt) / 1000);
    const rewardGzc = Math.min(
      remaining,
      computeHighwayRewardGzc(distanceMeters, dodgedCount, nearMissCount, run.modelSlug, elapsedSec),
    );
    if (rewardGzc > 0) {
      demoState.balance += rewardGzc;
      demoState.totalEarned += rewardGzc;
      demoState.highwayEarnedToday = earnedSoFar + rewardGzc;
    }

    const clan = demoState.clans.find((c) => c.id === demoState.profile.clanId) ?? null;
    const prev = demoState.highwayBest;
    const isNewRecord =
      !prev ||
      distanceMeters > prev.bestDistanceMeters ||
      (distanceMeters === prev.bestDistanceMeters && topSpeedKmh > prev.bestTopSpeedKmh);
    demoState.highwayBest = {
      rank: 1,
      userId: 1,
      name: demoState.profile.nickname,
      clanSlug: clan?.slug ?? null,
      clanColor: clan?.color ?? null,
      title: demoState.profile.title,
      bestDistanceMeters: isNewRecord ? distanceMeters : (prev?.bestDistanceMeters ?? 0),
      bestTopSpeedKmh: Math.max(prev?.bestTopSpeedKmh ?? 0, topSpeedKmh),
      carModelSlug: isNewRecord ? run.modelSlug : (prev?.carModelSlug ?? run.modelSlug),
      carPaintColor: isNewRecord ? run.paintColor : (prev?.carPaintColor ?? run.paintColor),
      totalRuns: (prev?.totalRuns ?? 0) + 1,
      totalDodged: (prev?.totalDodged ?? 0) + dodgedCount,
    };

    const xpGained = Math.min(120, Math.floor(distanceMeters / 160));
    demoState.profile.xp += xpGained;
    demoState.profile.level = computeLevelFromXp(demoState.profile.xp);
    const prestigeGained = isNewRecord && distanceMeters >= 1000 ? Math.min(35, Math.floor(distanceMeters / 500)) : 0;
    demoState.profile.prestige += prestigeGained;
    demoState.profile.title = computeTitleFromPrestige(demoState.profile.prestige);

    res.json({
      ok: true,
      rewardGzc,
      xpGained,
      prestigeGained,
      isNewRecord,
      personalBest: demoState.highwayBest,
      leaderboard: demoState.highwayBest ? [demoState.highwayBest] : [],
      dailyCap: carBonus.dailyCap,
      dailyRemainingGzc: Math.max(0, remaining - rewardGzc),
      rewardMultiplier: carBonus.multiplier,
      carBonusPctLabel: carBonus.bonusPctLabel,
      carConditionPct: carObj?.conditionPct ?? 100,
      carFuelPct: carObj?.fuelPct ?? 100,
      wearLostPct,
      fuelLostPct,
      state: buildBootstrap(),
    });
  });

  const buildDemoSeaState = (): SeaPortStateResponse => {
    const { dayKey, nextReset } = getDailyResetWindow();
    const nextResetIso = nextReset.toISOString();
    if (demoState.seaDayKey !== dayKey) {
      demoState.seaDayKey = dayKey;
      demoState.seaEarnedToday = 0;
    }
    const active = demoState.seaVessels.find((v) => v.isActive) ?? demoState.seaVessels[0];
    const activeDef = getSeaVesselDef(active?.modelSlug ?? DEFAULT_SEA_VESSEL_SLUG);
    const cooldownLeftSec = Math.max(
      0,
      Math.ceil(SEA_VOYAGE_COOLDOWN_SECONDS - (Date.now() - demoState.seaLastCompleteAt) / 1000),
    );
    return {
      vessels: SEA_VESSELS,
      ownedVessels: demoState.seaVessels,
      activeVesselSlug: activeDef.slug,
      earnedToday: demoState.seaEarnedToday,
      dailyCap: activeDef.dailyCap,
      remainingCap: Math.max(0, activeDef.dailyCap - demoState.seaEarnedToday),
      bestScore: demoState.seaBestScore,
      bestDistanceMeters: demoState.seaBestDistanceMeters,
      totalVoyages: demoState.seaTotalVoyages,
      cooldownLeftSec,
      nextResetIso,
      balance: demoState.balance,
      leaderboard:
        demoState.seaTotalVoyages > 0
          ? [
              {
                rank: 1,
                userId: 1,
                nickname: demoState.profile.nickname,
                bestScore: demoState.seaBestScore,
                bestDistanceMeters: demoState.seaBestDistanceMeters,
                totalVoyages: demoState.seaTotalVoyages,
                vesselSlug: activeDef.slug,
                isCurrentUser: true,
              },
            ]
          : [],
    };
  };

  router.get('/sea/state', (_req, res) => {
    res.json(buildDemoSeaState());
  });

  router.post('/sea/buy', (req, res) => {
    const modelSlug = String(req.body?.modelSlug ?? '');
    const def = SEA_VESSELS_BY_SLUG.get(modelSlug);
    if (!def) {
      res.status(404).json({ error: 'Embarcación o tabla no encontrada.' });
      return;
    }
    if (demoState.seaVessels.some((v) => v.modelSlug === def.slug)) {
      res.status(400).json({ error: 'Ya tienes esta embarcación.' });
      return;
    }
    if (demoState.balance < def.price) {
      res.status(400).json({ error: `Necesitas ${def.price.toLocaleString('es-ES')} GZC.` });
      return;
    }
    demoState.balance -= def.price;
    demoState.totalSpent += def.price;
    for (const v of demoState.seaVessels) v.isActive = false;
    demoState.seaVessels.push({
      id: demoState.nextId++,
      modelSlug: def.slug,
      paintColor: def.hullColor,
      isActive: true,
      purchasedAt: new Date().toISOString(),
    });
    if (def.price > 0) {
      recordTx('sea_vessel_buy', -def.price, `Muelle de Alta Mar: ${def.name}`);
      demoState.profile.xp += Math.min(180, Math.max(15, Math.round(def.price / 90)));
      demoState.profile.level = computeLevelFromXp(demoState.profile.xp);
    }
    res.json({ ok: true, vessel: def, seaState: buildDemoSeaState(), state: buildBootstrap() });
  });

  router.post('/sea/select', (req, res) => {
    const modelSlug = String(req.body?.modelSlug ?? '');
    const found = demoState.seaVessels.find((v) => v.modelSlug === modelSlug);
    if (!found) {
      res.status(403).json({ error: 'Todavía no tienes esa embarcación.' });
      return;
    }
    for (const v of demoState.seaVessels) v.isActive = v.modelSlug === modelSlug;
    res.json({ ok: true, activeVesselSlug: modelSlug, seaState: buildDemoSeaState() });
  });

  router.post('/sea/complete', (req, res) => {
    const now = Date.now();
    const elapsedCooldown = (now - demoState.seaLastCompleteAt) / 1000;
    if (demoState.seaLastCompleteAt > 0 && elapsedCooldown < SEA_VOYAGE_COOLDOWN_SECONDS) {
      res.status(429).json({
        error: `Descansa ${Math.ceil(SEA_VOYAGE_COOLDOWN_SECONDS - elapsedCooldown)} s antes de volver a zarpar.`,
      });
      return;
    }
    const distanceMeters = Math.max(0, Math.floor(Number(req.body?.distanceMeters) || 0));
    const rings = Math.max(0, Math.floor(Number(req.body?.rings) || 0));
    const fishCaught = Math.max(0, Math.floor(Number(req.body?.fishCaught) || 0));
    const tricks = Math.max(0, Math.floor(Number(req.body?.tricks) || 0));
    const durationSec = Math.max(2, Math.min(90, Number(req.body?.durationSec) || 10));
    const vesselSlug = String(req.body?.vesselSlug ?? DEFAULT_SEA_VESSEL_SLUG);
    if (
      vesselSlug !== DEFAULT_SEA_VESSEL_SLUG &&
      !demoState.seaVessels.some((v) => v.modelSlug === vesselSlug)
    ) {
      res.status(403).json({ error: 'No posees esa embarcación.' });
      return;
    }

    const vesselDef = getSeaVesselDef(vesselSlug);
    const { dayKey } = getDailyResetWindow();
    if (demoState.seaDayKey !== dayKey) {
      demoState.seaDayKey = dayKey;
      demoState.seaEarnedToday = 0;
    }
    const remainingCap = Math.max(0, vesselDef.dailyCap - demoState.seaEarnedToday);
    const rawReward = computeSeaVoyageRewardGzc({
      distanceMeters,
      rings,
      fishCaught,
      tricks,
      durationSec,
      vesselSlug,
    });
    const rewardGzc = Math.min(remainingCap, rawReward);
    const zeroReason: 'cap' | 'short' | null =
      rewardGzc > 0
        ? null
        : remainingCap <= 0
          ? 'cap'
          : rawReward <= 0
            ? 'short'
            : 'cap';
    const score = Math.round(distanceMeters * 0.6 + rings * 85 + fishCaught * 110 + tricks * 95);
    const isNewRecord = score > demoState.seaBestScore;
    demoState.seaBestScore = Math.max(demoState.seaBestScore, score);
    demoState.seaBestDistanceMeters = Math.max(demoState.seaBestDistanceMeters, distanceMeters);
    demoState.seaTotalVoyages += 1;
    demoState.seaLastCompleteAt = now;

    if (rewardGzc > 0) {
      demoState.balance += rewardGzc;
      demoState.totalEarned += rewardGzc;
      demoState.seaEarnedToday += rewardGzc;
      recordTx('sea_voyage', rewardGzc, `Alta Mar (${vesselDef.name}): ${score} pts`);
      bumpMission('earn_gzc', rewardGzc);
    }
    const xpGained = Math.min(85, Math.max(6, Math.round(score / 70)));
    const prestigeGained = isNewRecord && score >= 900 ? Math.min(18, Math.floor(score / 400)) : 0;
    demoState.profile.xp += xpGained;
    demoState.profile.level = computeLevelFromXp(demoState.profile.xp);
    demoState.profile.prestige += prestigeGained;
    demoState.profile.title = computeTitleFromPrestige(demoState.profile.prestige);

    res.json({
      ok: true,
      rewardGzc,
      zeroReason,
      remainingCap: Math.max(0, remainingCap - rewardGzc),
      xpGained,
      prestigeGained,
      isNewRecord,
      score,
      seaState: buildDemoSeaState(),
      state: buildBootstrap(),
    });
  });

  router.post('/combat/death', (_req, res) => {
    const penalty = Math.round(demoState.balance * 0.25);
    demoState.balance = Math.max(0, demoState.balance - penalty);
    res.json({ penalty, state: buildBootstrap() });
  });

  router.post('/combat/ammo/consume', (req, res) => {
    const count = Math.max(1, Math.min(20, Math.floor(Number(req.body?.count) || 1)));
    demoState.profile.ammo = Math.max(0, demoState.profile.ammo - count);
    res.json({ ammo: demoState.profile.ammo });
  });

  router.get('/rankings', (_req, res) => {
    const wallet = computeWallet();
    const clan = demoState.clans.find((c) => c.id === demoState.profile.clanId) ?? null;
    const clanIncomeBonusPct = 0;
    const propsList = demoState.properties
      .filter((p) => p.ownerUserId === 1)
      .map((p) => ({ name: p.name, level: p.level, incomePerHour: p.currentIncomePerHour }))
      .sort((a, b) => b.incomePerHour - a.incomePerHour);
    const passivesList = demoState.passiveItems
      .filter((it) => it.ownedQty > 0)
      .map((it) => ({ name: it.name, qty: it.ownedQty, incomePerHour: it.incomePerHour * it.ownedQty }))
      .sort((a, b) => b.incomePerHour - a.incomePerHour);
    const cosmeticsList = demoState.clanCosmetics
      .filter((c) => c.quantity > 0 && c.incomePerHour > 0)
      .map((c) => ({ name: c.name, qty: c.quantity, incomePerHour: c.incomePerHour * c.quantity }))
      .sort((a, b) => b.incomePerHour - a.incomePerHour);
    const churchRank = demoState.churchTotalDonated >= CHURCH_RANK_MIN_DONATION ? 1 : null;
    const incomeBreakdown = {
      totalPerHour: wallet.effectiveTotalIncomePerHour,
      propertiesBasePerHour: wallet.propertiesIncomePerHour,
      propertiesBonusPct: demoState.incomeMultiplierPct + clanIncomeBonusPct,
      passiveItemsBasePerHour: wallet.passiveItemsIncomePerHour,
      clanCosmeticsBasePerHour: wallet.clanCosmeticsIncomePerHour,
      clanPassiveBasePerHour: wallet.clanPassiveIncomePerHour,
      churchBasePerHour: computeChurchBasePerHour(demoState.churchTotalDonated),
      churchRankBonusPerHour: computeChurchRankBonusPerHour(churchRank, demoState.churchTotalDonated),
      churchRank,
      eventBonusPct: 0,
      properties: propsList,
      passiveItems: passivesList,
      clanCosmetics: cosmeticsList,
    };
    const neighborRows = demoNeighborHouses.map((h, i) => ({
      rank: i + 2,
      userId: h.ownerUserId,
      name: h.ownerName,
      clanSlug: h.clanSlug,
      clanColor: h.clanColor,
      title: h.title,
      value: h.cashBalance + h.vaultBalance,
      extra: 'GZC',
      cashBalance: h.cashBalance,
      vaultBalance: h.vaultBalance,
      incomePerHour: 120 + i * 65,
      hasSafehouse: true,
    }));
    const entry = (value: number, extra?: string) => [
      {
        rank: 1,
        userId: 1,
        name: demoState.profile.nickname,
        clanSlug: clan?.slug ?? null,
        clanColor: clan?.color ?? null,
        title: demoState.profile.title,
        value,
        extra,
        cashBalance: demoState.balance,
        vaultBalance: demoState.vaultBalance,
        incomePerHour: wallet.effectiveTotalIncomePerHour,
        incomeBreakdown,
        hasSafehouse: Boolean(demoState.profile.safehousePropertyId),
      },
      ...neighborRows,
    ];
    res.json({
      richest: entry(demoState.balance + demoState.vaultBalance, 'GZC'),
      mostProps: entry(demoState.profile.propertiesBoughtCount, 'propiedades'),
      highestLevel: entry(demoState.profile.level, `Nv. (${demoState.profile.xp} XP)`),
      mostBetWins: entry(demoState.profile.totalBetsWon, 'victorias'),
      bestBusiness: entry(wallet.propertiesIncomePerHour, 'Demo'),
      mostPrestige: entry(demoState.profile.prestige, 'prestigio'),
      mostVeteran: entry(1, 'días'),
      topClans: demoState.clans,
      highwayTop: demoState.highwayBest ? [demoState.highwayBest] : [],
    });
  });

  router.get('/transactions', (_req, res) => {
    res.json({ transactions: demoState.transactions });
  });

  router.get('/messages', (_req, res) => {
    res.json({ messages: demoState.messages });
  });

  router.post('/messages', (req, res) => {
    const body = String(req.body?.body ?? '').trim().slice(0, 280);
    if (!body) {
      res.status(400).json({ error: 'Mensaje vacío.' });
      return;
    }
    const clan = demoState.clans.find((c) => c.id === demoState.profile.clanId) ?? null;
    const message: ChatMessage = {
      id: demoState.nextId++,
      roomCode: demoState.profile.roomCode,
      userId: 1,
      senderName: demoState.profile.nickname,
      clanSlug: clan?.slug ?? null,
      clanColor: clan?.color ?? null,
      body,
      createdAt: new Date().toISOString(),
    };
    demoState.messages.push(message);
    res.json({ message });
  });

  router.post('/rooms', (req, res) => {
    const code = String(req.body?.name ?? 'PRIV').slice(0, 6).toUpperCase();
    demoState.profile.roomCode = code;
    res.json({ room: { code }, state: buildBootstrap() });
  });

  router.post('/rooms/join', (req, res) => {
    const code = String(req.body?.roomCode ?? 'global').trim() || 'global';
    demoState.profile.roomCode = code;
    res.json({ roomCode: code, state: buildBootstrap() });
  });

  // Local demo mine state (resets automatically when dayKey flips at 10:00 AM)
  const demoMine = {
    dayKey: getDailyResetWindow().dayKey,
    minedCoords: new Map<string, [number, number, number]>(),
    equippedPickaxe: 'madera',
    ownedPickaxes: ['madera'] as string[],
    pickaxeUses: { madera: MINE_PICKAXES_BY_SLUG.get('madera')!.maxUses } as Record<string, number>,
    ores: {} as Record<string, number>,
    totalBlocksMined: 0,
    soldToday: 0,
    soldDayKey: getDailyResetWindow().dayKey,
    weeklyWeekKey: getWeeklyResetWindow().weekKey,
    weeklySoldGzc: 0,
    weeklySalesCount: 0,
  };
  const syncDemoMineDay = () => {
    const { dayKey, nextReset } = getDailyResetWindow();
    if (demoMine.dayKey !== dayKey) {
      demoMine.dayKey = dayKey;
      demoMine.minedCoords.clear();
    }
    if (demoMine.soldDayKey !== dayKey) {
      demoMine.soldDayKey = dayKey;
      demoMine.soldToday = 0;
    }
    const weekly = getWeeklyResetWindow();
    if (demoMine.weeklyWeekKey !== weekly.weekKey) {
      demoMine.weeklyWeekKey = weekly.weekKey;
      demoMine.weeklySoldGzc = 0;
      demoMine.weeklySalesCount = 0;
    }
    return { dayKey, nextReset, weekly };
  };
  const getDemoMineWeeklyRanking = () => {
    const { weekly } = syncDemoMineDay();
    const myEntry =
      demoMine.weeklySoldGzc > 0
        ? {
            rank: 1,
            userId: 1,
            nickname: demoState.profile.nickname || 'Minero',
            totalSoldGzc: demoMine.weeklySoldGzc,
            salesCount: demoMine.weeklySalesCount,
            isCurrentUser: true,
          }
        : null;
    return {
      weekKey: weekly.weekKey,
      weekStartIso: weekly.start.toISOString(),
      nextResetIso: weekly.nextReset.toISOString(),
      entries: myEntry ? [myEntry] : [],
      myEntry,
    };
  };
  const getDemoMinePlayerState = () => ({
    equippedPickaxe: demoMine.equippedPickaxe,
    ownedPickaxes: [...demoMine.ownedPickaxes],
    pickaxeUses: { ...demoMine.pickaxeUses },
    ores: { ...demoMine.ores },
    totalBlocksMined: demoMine.totalBlocksMined,
  });

  router.get('/mine/state', (_req, res) => {
    const { dayKey, nextReset } = syncDemoMineDay();
    const inventoryValue = getOreInventoryTotalValue(demoMine.ores);
    const remainingCap = Math.max(0, MINE_DAILY_SELL_CAP - demoMine.soldToday);
    const capReadyToSell = remainingCap > 0 && inventoryValue >= remainingCap;
    res.json({
      dayKey,
      nextResetIso: nextReset.toISOString(),
      minedCoords: [...demoMine.minedCoords.values()],
      playerState: getDemoMinePlayerState(),
      soldToday: demoMine.soldToday,
      dailyCap: MINE_DAILY_SELL_CAP,
      remainingCap,
      inventoryValue,
      capReadyToSell,
      practice: remainingCap <= 0 || capReadyToSell,
      balance: demoState.balance,
      activeMiners: [],
      weeklyRanking: getDemoMineWeeklyRanking(),
    });
  });

  router.get('/mine/ranking', (_req, res) => {
    res.json(getDemoMineWeeklyRanking());
  });

  router.post('/mine/break', (req, res) => {
    const { dayKey } = syncDemoMineDay();
    const x = Math.round(Number(req.body?.x));
    const y = Math.round(Number(req.body?.y));
    const z = Math.round(Number(req.body?.z));
    if (
      !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) ||
      !isMineInBounds(x, y, z) || isMineBedrock(x, y, z) || isMineSafeZoneProtectedBlock(x, y, z)
    ) {
      res.status(400).json({ error: 'Este bloque no se puede romper (zona protegida).' });
      return;
    }
    const key = `${x},${y},${z}`;
    if (demoMine.minedCoords.has(key)) {
      res.status(409).json({ alreadyMined: true, error: 'Ya picaste este bloque.', dayKey, playerState: getDemoMinePlayerState() });
      return;
    }
    const base = getBaseBlockAt(dayKey, x, y, z);
    if (!isMineableBlock(base)) {
      res.status(400).json({ error: 'No hay bloque minable ahí.' });
      return;
    }
    const pickSlug = demoMine.equippedPickaxe as MinePickaxeSlug;
    const pickDef = MINE_PICKAXES_BY_SLUG.get(pickSlug)!;
    const check = computeBreakDurationSeconds(base, pickSlug);
    if (!check.canHarvest) {
      res.status(400).json({ error: `Necesitas ${check.requiredPickaxeName ?? 'un pico mejor'} para picar esto.` });
      return;
    }
    const mineRem = Math.max(0, MINE_DAILY_SELL_CAP - demoMine.soldToday);
    const mineInvVal = getOreInventoryTotalValue(demoMine.ores);
    if (mineRem <= 0 || mineInvVal >= mineRem) {
      res.json({
        ok: true,
        practice: true,
        capReadyToSell: mineRem > 0 && mineInvVal >= mineRem,
        inventoryValue: mineInvVal,
        dayKey,
        x,
        y,
        z,
        oreType: base,
        oreValueGzc: 0,
        soldToday: demoMine.soldToday,
        dailyCap: MINE_DAILY_SELL_CAP,
        remainingCap: mineRem,
        brokePickaxe: null,
        replacedWood: false,
        playerState: getDemoMinePlayerState(),
      });
      return;
    }
    demoMine.minedCoords.set(key, [x, y, z]);
    const oreDef = MINE_ORES_BY_TYPE.get(base)!;
    if (oreDef.valueGzc > 0) {
      demoMine.ores[base] = (demoMine.ores[base] ?? 0) + 1;
    }
    demoMine.totalBlocksMined += 1;

    let brokePickaxe: string | null = null;
    let replacedWood = false;
    const rem = (demoMine.pickaxeUses[pickSlug] ?? pickDef.maxUses) - 1;
    if (rem <= 0) {
      if (pickSlug === 'madera') {
        demoMine.pickaxeUses.madera = pickDef.maxUses;
        replacedWood = true;
      } else {
        brokePickaxe = pickDef.name;
        demoMine.ownedPickaxes = demoMine.ownedPickaxes.filter((s) => s !== pickSlug);
        if (!demoMine.ownedPickaxes.includes('madera')) demoMine.ownedPickaxes.unshift('madera');
        delete demoMine.pickaxeUses[pickSlug];
        const best = demoMine.ownedPickaxes
          .map((s) => MINE_PICKAXES_BY_SLUG.get(s as MinePickaxeSlug))
          .filter((d): d is NonNullable<typeof d> => Boolean(d))
          .sort((a, b) => b.tier - a.tier || b.power - a.power)[0];
        demoMine.equippedPickaxe = best?.slug ?? 'madera';
        if ((demoMine.pickaxeUses[demoMine.equippedPickaxe] ?? 0) <= 0) {
          demoMine.pickaxeUses[demoMine.equippedPickaxe] =
            MINE_PICKAXES_BY_SLUG.get(demoMine.equippedPickaxe as MinePickaxeSlug)?.maxUses ?? 18;
        }
      }
    } else {
      demoMine.pickaxeUses[pickSlug] = rem;
    }

    res.json({
      ok: true,
      practice: false,
      dayKey,
      x,
      y,
      z,
      oreType: base,
      oreValueGzc: oreDef.valueGzc,
      soldToday: demoMine.soldToday,
      dailyCap: MINE_DAILY_SELL_CAP,
      remainingCap: Math.max(0, MINE_DAILY_SELL_CAP - demoMine.soldToday),
      brokePickaxe,
      replacedWood,
      playerState: getDemoMinePlayerState(),
    });
  });

  router.post('/mine/pickaxe/buy', (req, res) => {
    const slug = String(req.body?.slug ?? '');
    const def = MINE_PICKAXES_BY_SLUG.get(slug as MinePickaxeSlug);
    if (!def) {
      res.status(404).json({ error: 'Pico no encontrado.' });
      return;
    }
    if (!demoMine.ownedPickaxes.includes(def.slug)) {
      if (demoState.balance < def.price) {
        res.status(400).json({ error: 'No tienes suficientes GZC.' });
        return;
      }
      demoState.balance -= def.price;
      demoMine.ownedPickaxes.push(def.slug);
      demoMine.pickaxeUses[def.slug] = def.maxUses;
    }
    demoMine.equippedPickaxe = def.slug;
    res.json({
      ok: true,
      balance: demoState.balance,
      playerState: getDemoMinePlayerState(),
      state: buildBootstrap(),
    });
  });

  router.post('/mine/pickaxe/equip', (req, res) => {
    const slug = String(req.body?.slug ?? '');
    if (!demoMine.ownedPickaxes.includes(slug)) {
      res.status(400).json({ error: 'Todavía no tienes ese pico.' });
      return;
    }
    demoMine.equippedPickaxe = slug;
    res.json({ ok: true, playerState: getDemoMinePlayerState() });
  });

  router.post('/mine/sell', (_req, res) => {
    syncDemoMineDay();
    const remainingCap = Math.max(0, MINE_DAILY_SELL_CAP - demoMine.soldToday);
    if (remainingCap <= 0) {
      res.status(400).json({ error: `Has alcanzado el tope diario de venta (${MINE_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC).` });
      return;
    }
    const entries = Object.entries(demoMine.ores)
      .filter(([k, qty]) => qty > 0 && (MINE_ORES_BY_TYPE.get(k as MineOreType)?.valueGzc ?? 0) > 0)
      .sort((a, b) => (MINE_ORES_BY_TYPE.get(b[0] as MineOreType)?.valueGzc ?? 0) - (MINE_ORES_BY_TYPE.get(a[0] as MineOreType)?.valueGzc ?? 0));
    if (entries.length === 0) {
      res.status(400).json({ error: 'No llevas minerales para vender.' });
      return;
    }
    let earned = 0;
    let soldCount = 0;
    let capLeft = remainingCap;
    for (const [k, qty] of entries) {
      const def = MINE_ORES_BY_TYPE.get(k as MineOreType);
      if (!def || def.valueGzc <= 0) continue;
      const sellQty = Math.min(qty, Math.floor(capLeft / def.valueGzc));
      if (sellQty <= 0) continue;
      earned += sellQty * def.valueGzc;
      soldCount += sellQty;
      capLeft -= sellQty * def.valueGzc;
      if (qty - sellQty > 0) demoMine.ores[k] = qty - sellQty;
      else delete demoMine.ores[k];
    }
    if (capLeft > 0) {
      const remOres = Object.entries(demoMine.ores)
        .filter(([k, qty]) => qty > 0 && (MINE_ORES_BY_TYPE.get(k as MineOreType)?.valueGzc ?? 0) > 0)
        .sort((a, b) => (MINE_ORES_BY_TYPE.get(a[0] as MineOreType)?.valueGzc ?? 0) - (MINE_ORES_BY_TYPE.get(b[0] as MineOreType)?.valueGzc ?? 0));
      if (remOres.length > 0) {
        const [ck, cq] = remOres[0];
        earned += capLeft;
        soldCount += 1;
        capLeft = 0;
        if (cq - 1 > 0) demoMine.ores[ck] = cq - 1;
        else delete demoMine.ores[ck];
      }
    }
    if (earned <= 0) {
      res.status(400).json({ error: 'No llevas minerales válidos para vender.' });
      return;
    }
    demoState.balance += earned;
    demoMine.soldToday += earned;
    demoMine.weeklySoldGzc += earned;
    demoMine.weeklySalesCount += 1;
    const newRem = Math.max(0, MINE_DAILY_SELL_CAP - demoMine.soldToday);
    const newInvVal = getOreInventoryTotalValue(demoMine.ores);
    res.json({
      ok: true,
      earned,
      soldCount,
      balance: demoState.balance,
      soldToday: demoMine.soldToday,
      remainingCap: newRem,
      inventoryValue: newInvVal,
      capReadyToSell: newRem > 0 && newInvVal >= newRem,
      playerState: getDemoMinePlayerState(),
      hitCap: newRem <= 0,
      state: buildBootstrap(),
      weeklyRanking: getDemoMineWeeklyRanking(),
    });
  });

  // Submarino Abisal (demo local con tope diario estricto 5.000 GZC)
  const demoSubmarine = {
    dayKey: '',
    earnedToday: 0,
    totalCatchesToday: 0,
    bossSeenToday: false,
    bossDefeatedToday: false,
    sessions: new Map<string, { practice: boolean; lastAt: number; count: number; activeBossId: AbyssBossId | null }>(),
  };

  function syncDemoSubmarineDay() {
    const { dayKey, nextReset } = getDailyResetWindow();
    if (demoSubmarine.dayKey !== dayKey) {
      demoSubmarine.dayKey = dayKey;
      demoSubmarine.earnedToday = 0;
      demoSubmarine.totalCatchesToday = 0;
      demoSubmarine.bossSeenToday = false;
      demoSubmarine.bossDefeatedToday = false;
    }
    return nextReset.toISOString();
  }

  router.get('/submarine/state', (_req, res) => {
    const nextResetIso = syncDemoSubmarineDay();
    const remainingCap = Math.max(0, SUBMARINE_DAILY_CAP - demoSubmarine.earnedToday);
    res.json({
      earnedToday: demoSubmarine.earnedToday,
      dailyCap: SUBMARINE_DAILY_CAP,
      remainingCap,
      practice: remainingCap <= 0,
      balance: demoState.balance,
      nextResetIso,
      totalCatchesToday: demoSubmarine.totalCatchesToday,
      species: ABYSS_SPECIES,
    });
  });

  router.post('/submarine/start', (_req, res) => {
    const nextResetIso = syncDemoSubmarineDay();
    const remainingCap = Math.max(0, SUBMARINE_DAILY_CAP - demoSubmarine.earnedToday);
    const sessionId = crypto.randomBytes(20).toString('hex');
    const practice = remainingCap <= 0;
    demoSubmarine.sessions.set(sessionId, { practice, lastAt: 0, count: 0, activeBossId: null });
    res.json({
      ok: true,
      sessionId,
      practice,
      earnedToday: demoSubmarine.earnedToday,
      dailyCap: SUBMARINE_DAILY_CAP,
      remainingCap,
      nextResetIso,
      bossAvailableToday: !demoSubmarine.bossSeenToday && remainingCap > 0,
    });
  });

  router.post('/submarine/capture', (req, res) => {
    syncDemoSubmarineDay();
    const sessionId = String(req.body?.sessionId ?? '');
    const speciesSlug = String(req.body?.speciesSlug ?? '');
    const depth = Math.max(
      SUBMARINE_MIN_DEPTH,
      Math.min(SUBMARINE_MAX_DEPTH, Math.round(Number(req.body?.depthMeters ?? 120))),
    );
    const sess = demoSubmarine.sessions.get(sessionId);
    const species = ABYSS_SPECIES_BY_SLUG.get(speciesSlug);
    if (!sess || !species) {
      res.status(400).json({ error: 'Captura o sesión inválida.' });
      return;
    }
    const remBefore = Math.max(0, SUBMARINE_DAILY_CAP - demoSubmarine.earnedToday);
    const isPractice = sess.practice || remBefore <= 0;
    let rewardGzc = 0;
    if (!isPractice) {
      rewardGzc = Math.min(species.valueGzc, remBefore);
      demoState.balance += rewardGzc;
      demoSubmarine.earnedToday += rewardGzc;
      demoSubmarine.totalCatchesToday += 1;
      if (demoSubmarine.earnedToday >= SUBMARINE_DAILY_CAP) {
        sess.practice = true;
      }
    }
    const remAfter = Math.max(0, SUBMARINE_DAILY_CAP - demoSubmarine.earnedToday);
    res.json({
      ok: true,
      species,
      rewardGzc,
      practice: isPractice,
      hitCap: remAfter <= 0,
      earnedToday: demoSubmarine.earnedToday,
      dailyCap: SUBMARINE_DAILY_CAP,
      remainingCap: remAfter,
      balance: demoState.balance,
      xpGained: !isPractice && rewardGzc > 0 ? Math.min(45, Math.max(6, Math.round(rewardGzc / 28))) : 0,
      prestigeGained: !isPractice && species.rarity === 'legendario' ? 12 : 0,
      state: !isPractice && rewardGzc > 0 ? buildBootstrap() : undefined,
    });
  });

  router.post('/submarine/boss-trigger', (req, res) => {
    const nextResetIso = syncDemoSubmarineDay();
    const sessionId = String(req.body?.sessionId ?? '');
    const sess = demoSubmarine.sessions.get(sessionId);
    if (!sess) {
      res.status(403).json({ error: 'Sesión inválida.' });
      return;
    }
    const rem = Math.max(0, SUBMARINE_DAILY_CAP - demoSubmarine.earnedToday);
    if (demoSubmarine.bossSeenToday || sess.practice || rem <= 0 || demoSubmarine.earnedToday < SUBMARINE_BOSS_TRIGGER_GZC) {
      res.json({
        ok: true,
        allowed: false,
        bossId: null,
        alreadySeenToday: demoSubmarine.bossSeenToday,
        nextResetIso,
      });
      return;
    }
    const pick = ABYSS_BOSSES[Math.floor(Math.random() * ABYSS_BOSSES.length)];
    demoSubmarine.bossSeenToday = true;
    sess.activeBossId = pick.id;
    res.json({
      ok: true,
      allowed: true,
      bossId: pick.id,
      alreadySeenToday: false,
      nextResetIso,
    });
  });

  router.post('/submarine/boss-defeat', (req, res) => {
    syncDemoSubmarineDay();
    const sessionId = String(req.body?.sessionId ?? '');
    const bossId = String(req.body?.bossId ?? '') as AbyssBossId;
    const sess = demoSubmarine.sessions.get(sessionId);
    const bossDef = ABYSS_BOSS_BY_ID.get(bossId);
    if (!sess || !bossDef || sess.activeBossId !== bossId) {
      res.status(403).json({ error: 'Encuentro abisal inválido.' });
      return;
    }
    let rewardGzc = 0;
    const remBefore = Math.max(0, SUBMARINE_DAILY_CAP - demoSubmarine.earnedToday);
    if (!demoSubmarine.bossDefeatedToday && remBefore > 0) {
      rewardGzc = remBefore;
      demoState.balance += rewardGzc;
      demoSubmarine.earnedToday += rewardGzc;
      demoSubmarine.bossSeenToday = true;
      demoSubmarine.bossDefeatedToday = true;
    }
    sess.practice = true;
    sess.activeBossId = null;
    const remAfter = Math.max(0, SUBMARINE_DAILY_CAP - demoSubmarine.earnedToday);
    res.json({
      ok: true,
      rewardGzc,
      earnedToday: demoSubmarine.earnedToday,
      dailyCap: SUBMARINE_DAILY_CAP,
      remainingCap: remAfter,
      balance: demoState.balance,
      xpGained: rewardGzc > 0 ? 80 : 0,
      prestigeGained: rewardGzc > 0 ? 30 : 0,
      state: rewardGzc > 0 ? buildBootstrap() : undefined,
    });
  });

  // Supermercado Mercadona (tope diario 2.500 GZC)
  const demoMarket = {
    dayKey: '',
    earnedToday: 0,
    checkoutsToday: 0,
    thievesCaughtToday: 0,
    sessions: new Map<string, { practice: boolean }>(),
  };

  function syncDemoMarketDay(): string {
    const { dayKey, nextReset } = getDailyResetWindow();
    if (demoMarket.dayKey !== dayKey) {
      demoMarket.dayKey = dayKey;
      demoMarket.earnedToday = 0;
      demoMarket.checkoutsToday = 0;
      demoMarket.thievesCaughtToday = 0;
      demoMarket.sessions.clear();
    }
    return nextReset.toISOString();
  }

  router.get('/supermarket/state', (_req, res) => {
    const nextResetIso = syncDemoMarketDay();
    const remainingCap = Math.max(0, SUPERMARKET_DAILY_CAP - demoMarket.earnedToday);
    res.json({
      earnedToday: demoMarket.earnedToday,
      dailyCap: SUPERMARKET_DAILY_CAP,
      remainingCap,
      practice: remainingCap <= 0,
      balance: demoState.balance,
      nextResetIso,
      checkoutsToday: demoMarket.checkoutsToday,
      thievesCaughtToday: demoMarket.thievesCaughtToday,
    });
  });

  router.post('/supermarket/start', (_req, res) => {
    const nextResetIso = syncDemoMarketDay();
    const remainingCap = Math.max(0, SUPERMARKET_DAILY_CAP - demoMarket.earnedToday);
    const sessionId = crypto.randomBytes(20).toString('hex');
    const practice = remainingCap <= 0;
    demoMarket.sessions.set(sessionId, { practice });
    res.json({
      ok: true,
      sessionId,
      practice,
      earnedToday: demoMarket.earnedToday,
      dailyCap: SUPERMARKET_DAILY_CAP,
      remainingCap,
      nextResetIso,
    });
  });

  router.post('/supermarket/event', (req, res) => {
    syncDemoMarketDay();
    const sessionId = String(req.body?.sessionId ?? '');
    const kind = req.body?.kind === 'thief_caught' ? 'thief_caught' : 'checkout';
    const itemCount = Math.max(1, Math.min(6, Math.round(Number(req.body?.itemCount ?? 1))));
    const wave = Math.max(1, Math.min(40, Math.round(Number(req.body?.wave ?? 1))));
    const streak = Math.max(0, Math.min(120, Math.round(Number(req.body?.streak ?? 0))));
    const sess = demoMarket.sessions.get(sessionId);
    if (!sess) {
      res.status(400).json({ error: 'Sesión de supermercado inválida.' });
      return;
    }
    const baseReward =
      kind === 'checkout'
        ? computeCheckoutRewardGzc(itemCount, wave, streak)
        : computeThiefCatchRewardGzc(wave, streak);
    const remBefore = Math.max(0, SUPERMARKET_DAILY_CAP - demoMarket.earnedToday);
    const isPractice = sess.practice || remBefore <= 0;
    let rewardGzc = 0;
    if (!isPractice) {
      rewardGzc = Math.min(baseReward, remBefore);
      demoState.balance += rewardGzc;
      demoMarket.earnedToday += rewardGzc;
      if (kind === 'checkout') demoMarket.checkoutsToday += 1;
      else demoMarket.thievesCaughtToday += 1;
      if (rewardGzc > 0) {
        recordTx(
          'supermarket_shift',
          rewardGzc,
          kind === 'thief_caught'
            ? 'Supermercado: ladrón detenido'
            : `Supermercado: cobro en caja (${itemCount} art.)`,
        );
      }
      if (demoMarket.earnedToday >= SUPERMARKET_DAILY_CAP) {
        sess.practice = true;
      }
    }
    const remAfter = Math.max(0, SUPERMARKET_DAILY_CAP - demoMarket.earnedToday);
    res.json({
      ok: true,
      kind,
      rewardGzc,
      practice: isPractice,
      hitCap: remAfter <= 0,
      earnedToday: demoMarket.earnedToday,
      dailyCap: SUPERMARKET_DAILY_CAP,
      remainingCap: remAfter,
      balance: demoState.balance,
      xpGained: !isPractice && rewardGzc > 0 ? Math.min(35, Math.max(5, Math.round(rewardGzc / 24))) : 0,
      prestigeGained: !isPractice ? (kind === 'thief_caught' ? 2 : 1) : 0,
      state: !isPractice && rewardGzc > 0 ? buildBootstrap() : undefined,
    });
  });

  // El Sendero del Ídolo — Gran Pinar del Sur (Temple Run 3D)
  const demoPineTemple = {
    dayKey: '',
    earnedToday: 0,
    runsToday: 0,
    bestDistanceM: 0,
    bestScore: 0,
    sessions: new Map<string, { practice: boolean; finished: boolean }>(),
  };

  function syncDemoPineTempleDay(): string {
    const { dayKey, nextReset } = getDailyResetWindow();
    if (demoPineTemple.dayKey !== dayKey) {
      demoPineTemple.dayKey = dayKey;
      demoPineTemple.earnedToday = 0;
      demoPineTemple.runsToday = 0;
      demoPineTemple.sessions.clear();
    }
    return nextReset.toISOString();
  }

  router.get('/pine-temple/state', (_req, res) => {
    const nextResetIso = syncDemoPineTempleDay();
    const remainingCap = Math.max(0, PINE_TEMPLE_DAILY_CAP - demoPineTemple.earnedToday);
    res.json({
      earnedToday: demoPineTemple.earnedToday,
      dailyCap: PINE_TEMPLE_DAILY_CAP,
      remainingCap,
      practice: remainingCap <= 0,
      balance: demoState.balance,
      nextResetIso,
      runsToday: demoPineTemple.runsToday,
      bestDistanceM: demoPineTemple.bestDistanceM,
      bestScore: demoPineTemple.bestScore,
      leaderboard:
        demoPineTemple.bestDistanceM > 0
          ? [
              {
                rank: 1,
                userId: 1,
                name: demoState.profile.nickname,
                bestDistanceM: demoPineTemple.bestDistanceM,
                bestScore: demoPineTemple.bestScore,
                medalName: getPineTempleMedal(demoPineTemple.bestDistanceM).name,
              },
            ]
          : [],
    });
  });

  router.post('/pine-temple/start', (_req, res) => {
    const nextResetIso = syncDemoPineTempleDay();
    const remainingCap = Math.max(0, PINE_TEMPLE_DAILY_CAP - demoPineTemple.earnedToday);
    const sessionId = crypto.randomBytes(20).toString('hex');
    const practice = remainingCap <= 0;
    demoPineTemple.sessions.set(sessionId, { practice, finished: false });
    res.json({
      ok: true,
      sessionId,
      practice,
      earnedToday: demoPineTemple.earnedToday,
      dailyCap: PINE_TEMPLE_DAILY_CAP,
      remainingCap,
      nextResetIso,
    });
  });

  router.post('/pine-temple/finish', (req, res) => {
    syncDemoPineTempleDay();
    const sessionId = String(req.body?.sessionId ?? '');
    const sess = demoPineTemple.sessions.get(sessionId);
    if (!sess || sess.finished) {
      res.status(403).json({ error: 'Sesión de carrera inválida.' });
      return;
    }
    sess.finished = true;
    const distanceM = Math.max(0, Math.min(20_000, Math.round(Number(req.body?.distanceM ?? 0))));
    const score = Math.max(0, Math.round(Number(req.body?.score ?? 0)));
    const relics = Math.max(0, Math.round(Number(req.body?.relics ?? 0)));
    const idols = Math.max(0, Math.round(Number(req.body?.idols ?? 0)));
    const maxCombo = Math.max(1, Math.round(Number(req.body?.maxCombo ?? 1)));
    const nearMisses = Math.max(0, Math.round(Number(req.body?.nearMisses ?? 0)));

    const medal = getPineTempleMedal(distanceM);
    const newRecord = distanceM > demoPineTemple.bestDistanceM;
    demoPineTemple.bestDistanceM = Math.max(demoPineTemple.bestDistanceM, distanceM);
    demoPineTemple.bestScore = Math.max(demoPineTemple.bestScore, score);
    demoPineTemple.runsToday += 1;

    const remBefore = Math.max(0, PINE_TEMPLE_DAILY_CAP - demoPineTemple.earnedToday);
    const isPractice = sess.practice || remBefore <= 0;
    const baseReward = computePineTempleRewardGzc({ distanceM, relics, idols, maxCombo, nearMisses });
    let rewardGzc = 0;
    if (!isPractice && baseReward > 0) {
      rewardGzc = Math.min(baseReward, remBefore);
      demoState.balance += rewardGzc;
      demoPineTemple.earnedToday += rewardGzc;
    }
    const remAfter = Math.max(0, PINE_TEMPLE_DAILY_CAP - demoPineTemple.earnedToday);
    res.json({
      ok: true,
      rewardGzc,
      practice: isPractice,
      hitCap: remAfter <= 0,
      earnedToday: demoPineTemple.earnedToday,
      dailyCap: PINE_TEMPLE_DAILY_CAP,
      remainingCap: remAfter,
      balance: demoState.balance,
      xpGained: !isPractice && rewardGzc > 0 ? Math.min(55, Math.max(6, Math.round(rewardGzc / 14))) : 0,
      prestigeGained: !isPractice && distanceM >= 220 ? 2 : 0,
      newRecord,
      bestDistanceM: demoPineTemple.bestDistanceM,
      bestScore: demoPineTemple.bestScore,
      medal,
      state: !isPractice && rewardGzc > 0 ? buildBootstrap() : undefined,
    });
  });

  const demoLivestockFarms = new Map<number, LivestockFarmState>();

  const getOrAdvanceDemoFarm = (propId: number, propLevel: number): LivestockFarmState => {
    const nowMs = Date.now();
    const cur = demoLivestockFarms.get(propId) ?? createInitialLivestockFarmState(nowMs);
    const next = advanceLivestockParcelState(cur, propLevel, nowMs);
    demoLivestockFarms.set(propId, next);
    return next;
  };

  const getDemoMarketLoad = (): Partial<Record<LivestockProductId, number>> => {
    const totals: Partial<Record<LivestockProductId, number>> = {};
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const farm of demoLivestockFarms.values()) {
      for (const s of farm.recentSales) {
        if (Date.parse(s.atIso) >= cutoff) {
          totals[s.productId] = (totals[s.productId] ?? 0) + s.units;
        }
      }
    }
    return totals;
  };

  const buildDemoLivestockDetail = (
    prop: (typeof demoState.properties)[number],
    farm: LivestockFarmState,
  ): LivestockParcelDetailResponse => {
    const nowMs = Date.now();
    const forageMs = farm.lastForageAt ? Date.parse(farm.lastForageAt) : 0;
    const quotes = computeMercadonaMarketQuotes(nowMs, getDemoMarketLoad());
    const totalAnimals = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
    const investedBase = prop.ownerUserId ? Math.max(prop.effectivePrice, prop.totalInvested || prop.effectivePrice) : prop.effectivePrice;
    const passiveIncomePerHour = prop.ownerUserId
      ? effectivePropertyIncome(prop)
      : balancedPropertyIncomeForPrice(prop.effectivePrice);
    const pendingUnitsByFacility = getPendingUnitsByFacility(farm.pendingByFacility);
    const pendingTotalUnits = getTotalPendingUnits(farm.pendingByFacility);
    return {
      propertyId: prop.id,
      slug: prop.slug,
      name: formatLivestockParcelName(prop.slug, prop.name, prop.ownerName),
      ownerUserId: prop.ownerUserId,
      ownerName: prop.ownerName,
      level: prop.level,
      effectivePrice: prop.effectivePrice,
      upgradeCost: prop.upgradeCost,
      farm,
      economics: computeLivestockEconomics(farm, investedBase, prop.level, quotes, passiveIncomePerHour),
      capacities: getAllSpeciesCapacities(farm.facilities, prop.level),
      feedMaxKg: getFeedMaxKg(farm.facilities, prop.level),
      storageMaxUnits: getStorageMaxUnits(farm.facilities, prop.level),
      storageUsedUnits: getStorageUsedUnits(farm.inventory),
      pendingTotalUnits,
      pendingUnitsByFacility,
      freeForageGainKg: getFreeForageGainKg(farm.facilities),
      waterRefillCostGzc: getWaterRefillCostGzc(farm.waterPct, totalAnimals),
      cleanCostGzc: getCleanMaintenanceCostGzc(farm.cleanlinessPct, totalAnimals),
      quotes,
      forageReadyInSec: forageMs > 0 ? Math.max(0, Math.ceil((forageMs + FORAGE_HARVEST_COOLDOWN_MS - nowMs) / 1000)) : 0,
      breedAssistReadyInSec: getActiveBreedMinRemainingSec(farm, nowMs),
    };
  };

  router.get('/livestock/summaries', (_req, res) => {
    const parcelProps = demoState.properties.filter((p) => p.slug.startsWith('ganaderia-parcela-'));
    const summaries = parcelProps
      .map((p) => {
        const farm = getOrAdvanceDemoFarm(p.id, p.level);
        return buildLivestockParcelSummary(
          p.id,
          p.slug,
          p.name,
          p.ownerUserId,
          p.ownerName,
          p.ownerClanColor,
          p.level,
          farm,
        );
      })
      .sort((a, b) => a.slug.localeCompare(b.slug));
    res.json({
      summaries,
      quotes: computeMercadonaMarketQuotes(Date.now(), getDemoMarketLoad()),
    });
  });

  router.get('/livestock/parcels/:propertyId', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.propertyId));
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-')) {
      res.status(404).json({ error: 'Parcela ganadera no encontrada.' });
      return;
    }
    const farm = getOrAdvanceDemoFarm(prop.id, prop.level);
    res.json(buildDemoLivestockDetail(prop, farm));
  });

  router.post('/livestock/parcels/:propertyId/buy-animals', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.propertyId));
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-')) {
      res.status(404).json({ error: 'Parcela ganadera no encontrada.' });
      return;
    }
    if (prop.ownerUserId !== 1) {
      res.status(403).json({ error: 'Compra esta parcela antes de adquirir ganado.' });
      return;
    }
    const speciesId = String(req.body?.speciesId ?? '') as LivestockSpeciesId;
    const age = req.body?.age === 'young' ? 'young' : 'adult';
    const qty = Math.max(1, Math.min(20, Math.floor(Number(req.body?.quantity ?? 1))));
    const sp = LIVESTOCK_SPECIES_BY_ID.get(speciesId);
    if (!sp) {
      res.status(400).json({ error: 'Especie no válida.' });
      return;
    }
    const farm = getOrAdvanceDemoFarm(prop.id, prop.level);
    const herd = farm.herds[speciesId];
    const cap = getSpeciesCapacity(speciesId, farm.facilities, prop.level);
    if (cap <= 0) {
      res.status(400).json({ error: `Construye primero la instalación correspondiente (${sp.facilityId}) antes de comprar ganado.` });
      return;
    }
    if (herd.adults + herd.young + qty > cap) {
      res.status(400).json({ error: `Capacidad insuficiente (${herd.adults + herd.young}/${cap}). Mejora el corral.` });
      return;
    }
    const unitPrice = age === 'young' ? sp.youngPrice : sp.adultPrice;
    const totalCost = unitPrice * qty;
    if (!debitDemoTotal(totalCost)) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.totalSpent += totalCost;
    if (age === 'young') herd.young += qty;
    else herd.adults += qty;
    farm.animalExpensesGzc += totalCost;
    farm.totalExpensesGzc += totalCost;
    const totalAnimalsAfterBuy = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
    farm.welfarePct = computeWelfarePct(
      farm.feedKg,
      totalAnimalsAfterBuy,
      farm.waterPct,
      farm.cleanlinessPct,
      farm.feedSatietyPct,
    );
    prop.totalInvested = Math.max(prop.effectivePrice, prop.totalInvested) + totalCost;
    prop.baseIncomePerHour = balancedBaseIncomeForSpent(prop.totalInvested, prop.level);
    prop.currentIncomePerHour = balancedPropertyIncomeForPrice(prop.totalInvested);
    recordTx('livestock_buy', -totalCost, `Ganado: ${qty}x ${age === 'young' ? sp.offspringName : sp.name} en ${prop.name}`);
    addXp(14, Math.max(4, qty * 2));
    res.json({ ok: true, detail: buildDemoLivestockDetail(prop, farm), state: buildBootstrap() });
  });

  router.post('/livestock/parcels/:propertyId/buy-feed', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.propertyId));
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== 1) {
      res.status(403).json({ error: 'Solo el propietario puede comprar pienso para esta parcela.' });
      return;
    }
    const pkg = FEED_PURCHASE_PACKAGES.find((p) => p.id === String(req.body?.packageId ?? ''));
    if (!pkg) {
      res.status(400).json({ error: 'Paquete de pienso no válido.' });
      return;
    }
    const farm = getOrAdvanceDemoFarm(prop.id, prop.level);
    const maxKg = getFeedMaxKg(farm.facilities, prop.level);
    if (farm.feedKg >= maxKg) {
      res.status(400).json({ error: 'El silo de pienso ya está lleno.' });
      return;
    }
    if (!debitDemoTotal(pkg.costGzc)) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.totalSpent += pkg.costGzc;
    farm.feedKg = Math.min(maxKg, Math.round((farm.feedKg + pkg.feedKg) * 10) / 10);
    farm.feedExpensesGzc += pkg.costGzc;
    farm.totalExpensesGzc += pkg.costGzc;
    prop.totalInvested = Math.max(prop.effectivePrice, prop.totalInvested) + pkg.costGzc;
    prop.baseIncomePerHour = balancedBaseIncomeForSpent(prop.totalInvested, prop.level);
    prop.currentIncomePerHour = balancedPropertyIncomeForPrice(prop.totalInvested);
    const totalAnimals = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
    farm.welfarePct = computeWelfarePct(
      farm.feedKg,
      totalAnimals,
      farm.waterPct,
      farm.cleanlinessPct,
      farm.feedSatietyPct,
    );
    recordTx('livestock_feed', -pkg.costGzc, `Pienso (${pkg.feedKg} kg) para ${prop.name}`);
    addXp(8, 2);
    res.json({ ok: true, detail: buildDemoLivestockDetail(prop, farm), state: buildBootstrap() });
  });

  router.post('/livestock/parcels/:propertyId/produce-forage', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.propertyId));
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== 1) {
      res.status(403).json({ error: 'Solo el propietario puede cosechar forraje.' });
      return;
    }
    const farm = getOrAdvanceDemoFarm(prop.id, prop.level);
    const nowMs = Date.now();
    const lastMs = farm.lastForageAt ? Date.parse(farm.lastForageAt) : 0;
    if (lastMs > 0 && nowMs < lastMs + FORAGE_HARVEST_COOLDOWN_MS) {
      const leftSec = Math.ceil((lastMs + FORAGE_HARVEST_COOLDOWN_MS - nowMs) / 1000);
      const h = Math.floor(leftSec / 3600);
      const m = Math.floor((leftSec % 3600) / 60);
      const label = h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
      res.status(429).json({ error: `El forraje gratuito estará disponible en ${label}.` });
      return;
    }
    const maxKg = getFeedMaxKg(farm.facilities, prop.level);
    const gainKg = getFreeForageGainKg(farm.facilities);
    farm.feedKg = Math.min(maxKg, Math.round((farm.feedKg + gainKg) * 10) / 10);
    farm.lastForageAt = new Date(nowMs).toISOString();
    const totalAnimals = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
    farm.welfarePct = computeWelfarePct(
      farm.feedKg,
      totalAnimals,
      farm.waterPct,
      farm.cleanlinessPct,
      farm.feedSatietyPct,
    );
    addXp(10, 3);
    res.json({ ok: true, gainKg, detail: buildDemoLivestockDetail(prop, farm), state: buildBootstrap() });
  });

  router.post('/livestock/parcels/:propertyId/care', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.propertyId));
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== 1) {
      res.status(403).json({ error: 'Solo el propietario puede cuidar el ganado.' });
      return;
    }
    const action = String(req.body?.action ?? '');
    const farm = getOrAdvanceDemoFarm(prop.id, prop.level);
    const totalAnimalsBefore = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
    let manureCollected = 0;
    let actionCostGzc = 0;
    if (action === 'water') {
      const cost = getWaterRefillCostGzc(farm.waterPct, totalAnimalsBefore);
      if (cost <= 0) {
        res.status(400).json({ error: 'Los bebederos ya están llenos.' });
        return;
      }
      if (!debitDemoTotal(cost)) {
        res.status(400).json({ error: `Necesitas ${cost.toLocaleString('es-ES')} GZC para rellenar el agua.` });
        return;
      }
      actionCostGzc = cost;
      demoState.totalSpent += cost;
      farm.waterPct = 100;
      farm.maintenanceExpensesGzc += cost;
      farm.totalExpensesGzc += cost;
      recordTx('livestock_care', -cost, `Agua y riego en ${prop.name}`);
    } else if (action === 'clean') {
      const cost = getCleanMaintenanceCostGzc(farm.cleanlinessPct, totalAnimalsBefore);
      if (cost <= 0) {
        res.status(400).json({ error: 'Los corrales ya están limpios.' });
        return;
      }
      if (!debitDemoTotal(cost)) {
        res.status(400).json({ error: `Necesitas ${cost.toLocaleString('es-ES')} GZC para limpieza y desinfección.` });
        return;
      }
      actionCostGzc = cost;
      demoState.totalSpent += cost;
      const prevClean = farm.cleanlinessPct;
      farm.cleanlinessPct = 100;
      farm.maintenanceExpensesGzc += cost;
      farm.totalExpensesGzc += cost;
      const capLeft = Math.max(0, getStorageMaxUnits(farm.facilities, prop.level) - getStorageUsedUnits(farm.inventory));
      manureCollected =
        totalAnimalsBefore > 0 && prevClean < 97 && capLeft > 0
          ? Math.min(capLeft, 2 + Math.max(1, farm.facilities.almacen))
          : 0;
      farm.inventory.abono = (farm.inventory.abono ?? 0) + manureCollected;
      recordTx('livestock_care', -cost, `Limpieza de corrales en ${prop.name}`);
    } else if (action === 'feed') {
      const ration = applyLivestockFeedRation(farm);
      if (!ration.ok) {
        res.status(400).json({ error: ration.error });
        return;
      }
    } else {
      res.status(400).json({ error: 'Acción de cuidado no válida.' });
      return;
    }
    if (actionCostGzc > 0) {
      prop.totalInvested = Math.max(prop.effectivePrice, prop.totalInvested) + actionCostGzc;
      prop.baseIncomePerHour = balancedBaseIncomeForSpent(prop.totalInvested, prop.level);
      prop.currentIncomePerHour = balancedPropertyIncomeForPrice(prop.totalInvested);
    }
    const totalAnimals = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
    farm.welfarePct = computeWelfarePct(
      farm.feedKg,
      totalAnimals,
      farm.waterPct,
      farm.cleanlinessPct,
      farm.feedSatietyPct,
    );
    addXp(8, 2);
    res.json({ ok: true, manureCollected, costGzc: actionCostGzc, detail: buildDemoLivestockDetail(prop, farm), state: buildBootstrap() });
  });

  router.post('/livestock/parcels/:propertyId/breed', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.propertyId));
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== 1) {
      res.status(403).json({ error: 'Solo el propietario puede gestionar la reproducción.' });
      return;
    }
    const speciesId = String(req.body?.speciesId ?? '') as LivestockSpeciesId;
    const sp = LIVESTOCK_SPECIES_BY_ID.get(speciesId);
    if (!sp) {
      res.status(400).json({ error: 'Especie no válida.' });
      return;
    }
    const farm = getOrAdvanceDemoFarm(prop.id, prop.level);
    const nowMs = Date.now();
    const herd = farm.herds[speciesId];
    if (herd.breeding) {
      const dueMs = Date.parse(herd.breeding.dueAt);
      const leftSec = Math.max(1, Math.ceil((dueMs - nowMs) / 1000));
      const d = Math.floor(leftSec / 86400);
      const h = Math.floor((leftSec % 86400) / 3600);
      const label = d > 0 ? `${d}d ${h}h` : `${Math.max(1, h)}h`;
      res.status(409).json({ error: `Los animales de esta especie ya están en gestación. Faltan ${label} para el nacimiento.` });
      return;
    }
    const recoveryRemSec = getMotherRecoveryRemainingSec(herd, nowMs);
    if (recoveryRemSec > 0) {
      const d = Math.floor(recoveryRemSec / 86400);
      const h = Math.floor((recoveryRemSec % 86400) / 3600);
      const m = Math.floor((recoveryRemSec % 3600) / 60);
      const label = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}min`;
      res.status(409).json({
        error: `La madre está en recuperación postparto tras el último nacimiento. Faltan ${label} para volver a reproducirse.`,
      });
      return;
    }
    const cap = getSpeciesCapacity(speciesId, farm.facilities, prop.level);
    if (herd.adults < 2) {
      res.status(400).json({ error: `Necesitas al menos 2 adultos de ${sp.name} para iniciar la reproducción.` });
      return;
    }
    if (farm.welfarePct < 55) {
      res.status(400).json({ error: 'Mejora el bienestar (agua, pienso y limpieza) por encima del 55% para iniciar la reproducción.' });
      return;
    }
    if (herd.adults + herd.young >= cap) {
      res.status(400).json({ error: `El recinto está al máximo (${cap} plazas). Amplía la instalación.` });
      return;
    }
    const expectedOffspring = MAX_OFFSPRING_PER_BIRTH;
    const startedIso = new Date(nowMs).toISOString();
    const dueIso = new Date(nowMs + GESTATION_DURATION_MS).toISOString();
    herd.breeding = {
      startedAt: startedIso,
      dueAt: dueIso,
      expectedOffspring,
      adultsReserved: 2,
    };
    herd.breedProgress = 0;
    farm.lastBreedAssistAt = startedIso;
    addXp(12, 3);
    res.json({
      ok: true,
      breeding: herd.breeding,
      gestationDays: 7,
      recoveryDays: LIVESTOCK_BIRTH_RECOVERY_DAYS,
      detail: buildDemoLivestockDetail(prop, farm),
      state: buildBootstrap(),
    });
  });

  router.post('/livestock/parcels/:propertyId/collect-production', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.propertyId));
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== 1) {
      res.status(403).json({ error: 'Solo el propietario puede recoger la producción.' });
      return;
    }
    const facilityParam = String(req.body?.facilityId ?? 'all');
    const targets: ProducingFacilityId[] =
      facilityParam === 'all'
        ? PRODUCING_FACILITY_IDS
        : PRODUCING_FACILITY_IDS.includes(facilityParam as ProducingFacilityId)
          ? [facilityParam as ProducingFacilityId]
          : [];
    if (targets.length === 0) {
      res.status(400).json({ error: 'Instalación no válida.' });
      return;
    }
    const farm = getOrAdvanceDemoFarm(prop.id, prop.level);
    const storageMax = getStorageMaxUnits(farm.facilities, prop.level);
    let usedUnits = getStorageUsedUnits(farm.inventory);
    let collectedUnits = 0;
    const collectedByProduct: Partial<Record<LivestockProductId, number>> = {};

    for (const fid of targets) {
      const bucket = farm.pendingByFacility[fid];
      if (!bucket) continue;
      for (const pDef of LIVESTOCK_PRODUCTS) {
        const avail = Math.max(0, Math.floor(bucket[pDef.id] ?? 0));
        if (avail <= 0) continue;
        const space = Math.max(0, storageMax - usedUnits);
        if (space <= 0) break;
        const take = Math.min(avail, space);
        bucket[pDef.id] = avail - take;
        if ((bucket[pDef.id] ?? 0) <= 0) delete bucket[pDef.id];
        farm.inventory[pDef.id] = (farm.inventory[pDef.id] ?? 0) + take;
        usedUnits += take;
        collectedUnits += take;
        collectedByProduct[pDef.id] = (collectedByProduct[pDef.id] ?? 0) + take;
      }
    }

    if (collectedUnits <= 0) {
      const totalPend = targets.reduce(
        (sum, fid) =>
          sum +
          LIVESTOCK_PRODUCTS.reduce(
            (s, p) => s + Math.max(0, Math.floor(farm.pendingByFacility[fid]?.[p.id] ?? 0)),
            0,
          ),
        0,
      );
      if (totalPend > 0 && usedUnits >= storageMax) {
        res.status(400).json({ error: 'La cámara frigorífica está llena. Vende en Mercadona o mejora el Silo.' });
        return;
      }
      res.status(400).json({ error: 'No hay producción pendiente de recoger en esta instalación todavía.' });
      return;
    }

    const lines = LIVESTOCK_PRODUCTS
      .map((p) => {
        const q = collectedByProduct[p.id] ?? 0;
        return q > 0 ? `${q} ${p.unitLabel} ${p.name}` : null;
      })
      .filter((x): x is string => Boolean(x));

    addXp(Math.min(20, 4 + Math.floor(collectedUnits / 4)), 2);
    res.json({
      ok: true,
      collectedUnits,
      collectedSummary: lines.join(' · '),
      leftPending: getTotalPendingUnits(farm.pendingByFacility),
      detail: buildDemoLivestockDetail(prop, farm),
      state: buildBootstrap(),
    });
  });

  router.post('/livestock/parcels/:propertyId/upgrade-facility', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.propertyId));
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== 1) {
      res.status(403).json({ error: 'Solo el propietario puede ampliar las instalaciones.' });
      return;
    }
    const facilityId = String(req.body?.facilityId ?? '') as keyof LivestockFarmState['facilities'];
    const facDef = LIVESTOCK_FACILITIES.find((f) => f.id === facilityId);
    if (!facDef) {
      res.status(400).json({ error: 'Instalación no válida.' });
      return;
    }
    const farm = getOrAdvanceDemoFarm(prop.id, prop.level);
    const curLvl = farm.facilities[facilityId] ?? 0;
    const cost = getFacilityUpgradeCost(facilityId, curLvl);
    if (cost === null) {
      res.status(400).json({ error: 'Instalación ya al nivel máximo.' });
      return;
    }
    if (!debitDemoTotal(cost)) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.totalSpent += cost;
    farm.facilities[facilityId] = curLvl + 1;
    farm.facilityExpensesGzc += cost;
    farm.totalExpensesGzc += cost;
    prop.totalInvested = Math.max(prop.effectivePrice, prop.totalInvested) + cost;
    prop.baseIncomePerHour = balancedBaseIncomeForSpent(prop.totalInvested, prop.level);
    prop.currentIncomePerHour = balancedPropertyIncomeForPrice(prop.totalInvested);
    recordTx('livestock_upgrade', -cost, `${curLvl === 0 ? 'Construcción' : 'Ampliación'} ${facDef.name} Nv.${curLvl + 1} (${prop.name})`);
    addXp(25, 10 + curLvl * 4);
    res.json({ ok: true, detail: buildDemoLivestockDetail(prop, farm), state: buildBootstrap() });
  });

  router.post('/livestock/parcels/:propertyId/sell-mercadona', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.propertyId));
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== 1) {
      res.status(403).json({ error: 'Solo el propietario puede vender la producción a Mercadona.' });
      return;
    }
    const productParam = String(req.body?.productId ?? 'all');
    const farm = getOrAdvanceDemoFarm(prop.id, prop.level);
    const nowMs = Date.now();
    const quotes = computeMercadonaMarketQuotes(nowMs, getDemoMarketLoad());
    const quoteById = new Map(quotes.map((q) => [q.productId, q]));

    let totalRevenue = 0;
    let totalUnits = 0;
    const soldLines: string[] = [];

    const sellOne = (pid: LivestockProductId, requestedQty?: number) => {
      const avail = Math.max(0, farm.inventory[pid] ?? 0);
      const qty = requestedQty !== undefined ? Math.min(avail, Math.max(0, Math.floor(requestedQty))) : avail;
      if (qty <= 0) return;
      const q = quoteById.get(pid);
      const pDef = LIVESTOCK_PRODUCTS_BY_ID.get(pid);
      if (!q || !pDef) return;
      const gzc = qty * q.unitPrice;
      farm.inventory[pid] = avail - qty;
      totalRevenue += gzc;
      totalUnits += qty;
      soldLines.push(`${qty} ${pDef.unitLabel} ${pDef.name}`);
      farm.recentSales.unshift({
        id: `${nowMs}-${pid}`,
        atIso: new Date(nowMs).toISOString(),
        productId: pid,
        productName: pDef.name,
        units: qty,
        unitPrice: q.unitPrice,
        totalGzc: gzc,
      });
    };

    if (productParam === 'all') {
      for (const p of LIVESTOCK_PRODUCTS) sellOne(p.id);
    } else {
      const pid = productParam as LivestockProductId;
      if (!LIVESTOCK_PRODUCTS_BY_ID.has(pid)) {
        res.status(400).json({ error: 'Producto no válido.' });
        return;
      }
      const reqQty = req.body?.quantity !== undefined ? Number(req.body.quantity) : undefined;
      sellOne(pid, reqQty);
    }

    if (totalUnits <= 0 || totalRevenue <= 0) {
      res.status(400).json({ error: 'No hay mercancía disponible para vender a Mercadona.' });
      return;
    }

    farm.recentSales = farm.recentSales.slice(0, 12);
    farm.totalRevenueGzc += totalRevenue;
    farm.salesCount += 1;
    demoState.balance += totalRevenue;
    demoState.totalEarned += totalRevenue;
    recordTx('mercadona_agro_sale', totalRevenue, `Venta a Mercadona Agro (${prop.name}): ${soldLines.join(', ')}`);
    addXp(Math.min(45, 10 + Math.floor(totalUnits / 4)), Math.max(4, Math.floor(totalRevenue / 450)));
    bumpMission('earn_gzc', totalRevenue);

    res.json({
      ok: true,
      revenueGzc: totalRevenue,
      soldUnits: totalUnits,
      soldSummary: soldLines.join(' · '),
      detail: buildDemoLivestockDetail(prop, farm),
      state: buildBootstrap(),
    });
  });

  // -------------------------------------------------------------------------
  // El Bosque Perdido (Demo Mode mirroring real server routes 1:1)
  // -------------------------------------------------------------------------
  let demoLostForestState: LostForestSaveState = createInitialLostForestState();
  let demoLfKillDayKey = getDailyResetWindow().dayKey;
  let demoLfKillEarned = 0;

  function resolveDemoLfReward(rewardId: string) {
    if (rewardId === 'altar:tres_sellos') {
      return {
        gzc: 3500,
        label: 'Ofrenda del Altar Ancestral',
        items: [
          { itemId: 'llave_arbol_ancestral', qty: 1 },
          { itemId: 'corazon_sagrado', qty: 1 },
        ],
        arrows: 10,
        kind: 'altar' as const,
        refKey: 'altar_tres_sellos',
      };
    }
    if (rewardId.startsWith('trial:')) {
      const parts = rewardId.split(':');
      const dungeonId = parts[1];
      const variant = Number(parts[2]);
      if (
        (dungeonId === 'dungeon_raices' || dungeonId === 'dungeon_aguas' || dungeonId === 'dungeon_niebla') &&
        Number.isInteger(variant) &&
        variant >= 0 &&
        variant <= 2
      ) {
        return {
          gzc: 850,
          label: `Desafío del Santuario (${dungeonId.replace('dungeon_', '')} #${variant + 1})`,
          items: [
            { itemId: 'fragmento_reliquia', qty: 1 },
            { itemId: 'elixir_rocio', qty: 1 },
          ],
          arrows: 6,
          kind: 'trial' as const,
          refKey: `${dungeonId}:${variant}`,
        };
      }
      return null;
    }
    if (rewardId.startsWith('chest:')) {
      const id = rewardId.slice(6);
      const chest = FOREST_CHESTS.find((c) => c.id === id);
      if (!chest) return null;
      return { gzc: chest.rewardGzc, label: chest.label, items: chest.items, arrows: chest.arrows ?? 0, kind: 'chest' as const, refKey: id };
    }
    if (rewardId.startsWith('boss:')) {
      const id = rewardId.slice(5);
      const boss = FOREST_ENEMY_SPAWNS.find((e) => e.id === id && e.isBoss);
      if (!boss) return null;
      return { gzc: boss.rewardGzc ?? 0, label: boss.name, items: boss.relicItemId ? [{ itemId: boss.relicItemId, qty: 1 }] : [], arrows: 0, kind: 'boss' as const, refKey: id };
    }
    if (rewardId.startsWith('quest:')) {
      const id = rewardId.slice(6);
      const quest = FOREST_QUESTS.find((q) => q.id === id);
      if (!quest) return null;
      return { gzc: quest.rewardGzc, label: quest.title, items: quest.rewardItems ?? [], arrows: 0, kind: 'quest' as const, refKey: id };
    }
    return null;
  }

  router.get('/lost-forest/state', (_req, res) => {
    demoLostForestState = ensureWeeklyLostForestState(demoLostForestState);
    res.json({ ok: true, forestState: demoLostForestState, balance: demoState.balance });
  });

  router.post('/lost-forest/save', (req, res) => {
    demoLostForestState = ensureWeeklyLostForestState(demoLostForestState);
    demoLostForestState = ensureWeeklyLostForestState(sanitizeLostForestSavePatch(req.body?.forestState, demoLostForestState));
    res.json({ ok: true, forestState: demoLostForestState });
  });

  router.post('/lost-forest/claim-reward', (req, res) => {
    const rewardId = typeof req.body?.rewardId === 'string' ? req.body.rewardId : '';
    const def = resolveDemoLfReward(rewardId);
    if (!def) {
      res.status(404).json({ error: 'Recompensa del bosque no encontrada.' });
      return;
    }
    demoLostForestState = ensureWeeklyLostForestState(demoLostForestState);
    if (def.kind === 'altar' && countDungeonRelics(demoLostForestState.inventory) < 3) {
      res.status(400).json({ error: 'Necesitas los tres Sellos sagrados para realizar la ofrenda.' });
      return;
    }
    if (demoLostForestState.claimedRewards.includes(rewardId)) {
      res.json({ ok: true, rewarded: false, alreadyClaimed: true, rewardGzc: 0, items: [], arrows: 0, forestState: demoLostForestState, state: buildBootstrap() });
      return;
    }
    demoLostForestState.claimedRewards.push(rewardId);
    if (def.kind === 'chest' && !demoLostForestState.openedChests.includes(def.refKey)) {
      demoLostForestState.openedChests.push(def.refKey);
      demoLostForestState.stats.chestsOpened += 1;
    }
    if (def.kind === 'boss' && !demoLostForestState.defeatedBosses.includes(def.refKey)) {
      demoLostForestState.defeatedBosses.push(def.refKey);
    }
    if (def.kind === 'boss' && def.refKey === 'boss_malvorn') {
      demoLostForestState.weeklyCompletedAt = new Date().toISOString();
    }
    if (def.kind === 'altar') {
      demoLostForestState.altarUnlocked = true;
      demoLostForestState.maxHp = 3;
      demoLostForestState.hp = Math.min(3, Math.max(1, demoLostForestState.hp));
    }
    if (def.kind === 'trial' && !demoLostForestState.dungeonTrialClears.includes(def.refKey)) {
      demoLostForestState.dungeonTrialClears.push(def.refKey);
    }
    if (def.kind === 'quest' && !demoLostForestState.completedQuests.includes(def.refKey)) {
      demoLostForestState.completedQuests.push(def.refKey);
      demoLostForestState.activeQuests = demoLostForestState.activeQuests.filter((q) => q !== def.refKey);
    }
    for (const it of def.items) {
      demoLostForestState.inventory[it.itemId] = Math.min(99, (demoLostForestState.inventory[it.itemId] ?? 0) + it.qty);
    }
    if (def.arrows > 0) demoLostForestState.arrows = Math.min(99, demoLostForestState.arrows + def.arrows);
    demoLostForestState = syncLostForestSealProgress(demoLostForestState);
    if (def.gzc > 0) {
      demoState.balance += def.gzc;
      demoState.totalEarned += def.gzc;
      recordTx('lost_forest_reward', def.gzc, `El Bosque Perdido · ${def.label}`);
      addXp(def.kind === 'boss' || def.kind === 'altar' ? 80 : 30, def.kind === 'boss' || def.kind === 'altar' ? 40 : 12);
      bumpMission('earn_gzc', def.gzc);
    }
    demoLostForestState.updatedAt = new Date().toISOString();
    res.json({
      ok: true,
      rewarded: true,
      alreadyClaimed: false,
      rewardGzc: def.gzc,
      items: def.items,
      arrows: def.arrows,
      forestState: demoLostForestState,
      state: buildBootstrap(),
    });
  });

  router.post('/lost-forest/enemy-kill', (_req, res) => {
    const { dayKey } = getDailyResetWindow();
    if (demoLfKillDayKey !== dayKey) {
      demoLfKillDayKey = dayKey;
      demoLfKillEarned = 0;
    }
    if (demoLfKillEarned + LOST_FOREST_ENEMY_KILL_GZC > LOST_FOREST_ENEMY_DAILY_GZC_CAP) {
      res.json({ ok: true, rewarded: false, limitReached: true, rewardGzc: 0, state: buildBootstrap() });
      return;
    }
    demoLfKillEarned += LOST_FOREST_ENEMY_KILL_GZC;
    demoState.balance += LOST_FOREST_ENEMY_KILL_GZC;
    demoState.totalEarned += LOST_FOREST_ENEMY_KILL_GZC;
    recordTx('lost_forest_enemy_kill', LOST_FOREST_ENEMY_KILL_GZC, 'El Bosque Perdido · Enemigo derrotado');
    bumpMission('earn_gzc', LOST_FOREST_ENEMY_KILL_GZC);
    res.json({ ok: true, rewarded: true, limitReached: false, rewardGzc: LOST_FOREST_ENEMY_KILL_GZC, state: buildBootstrap() });
  });

  router.post('/lost-forest/buy-item', (req, res) => {
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const item = FOREST_ITEMS[itemId];
    if (!item || !item.buyPrice) {
      res.status(404).json({ error: 'Bram no vende este objeto.' });
      return;
    }
    if ((item.category === 'arma' || item.category === 'escudo') && demoLostForestState.inventory[item.id]) {
      res.status(400).json({ error: 'Ya tienes este equipo en tu alforja.' });
      return;
    }
    if (demoState.balance < item.buyPrice) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.balance -= item.buyPrice;
    demoState.totalSpent += item.buyPrice;
    recordTx('lost_forest_shop', -item.buyPrice, `Bram el Buhonero · ${item.name}`);
    if (item.id === 'flechas_pack') {
      demoLostForestState.arrows = Math.min(99, demoLostForestState.arrows + 10);
    } else {
      demoLostForestState.inventory[item.id] = Math.min(99, (demoLostForestState.inventory[item.id] ?? 0) + 1);
    }
    demoLostForestState.updatedAt = new Date().toISOString();
    res.json({ ok: true, forestState: demoLostForestState, state: buildBootstrap(), boughtName: item.name });
  });

  // Las BackDooms — Local/Demo handlers (daily 10:00 Europe/Madrid reset)
  const demoBackdoomsOpenedByDay = new Map<string, Set<string>>();
  const demoBackdoomsEscapedDays = new Set<string>();
  const getDemoBackdoomsOpened = (dayKey: string) => {
    let set = demoBackdoomsOpenedByDay.get(dayKey);
    if (!set) {
      set = new Set<string>();
      demoBackdoomsOpenedByDay.set(dayKey, set);
    }
    return set;
  };

  router.get('/backdooms/state', (_req, res) => {
    const dayInfo = getBackdoomsDayInfo();
    const dailyMap = generateBackdoomsMap(dayInfo.dayKey);
    const openedSet = getDemoBackdoomsOpened(dayInfo.dayKey);
    const openedChestIds = [...openedSet];
    const escapedToday = demoBackdoomsEscapedDays.has(dayInfo.dayKey);
    const earnedToday =
      openedChestIds.length * BACKDOOMS_NORMAL_CHEST_GZC +
      (escapedToday ? BACKDOOMS_ESCAPE_BONUS_GZC : 0);
    const vaultBalance = Number(demoState.vaultBalance ?? 0);

    // Match production security contract: never send keyChestId to client.
    res.json({
      ok: true,
      dayInfo,
      openedChestIds,
      totalChests: dailyMap.chests.length,
      normalChestGzc: BACKDOOMS_NORMAL_CHEST_GZC,
      escapeBonusGzc: BACKDOOMS_ESCAPE_BONUS_GZC,
      hasKey: openedSet.has(dailyMap.keyChestId),
      escapedToday,
      earnedToday,
      balance: demoState.balance,
      vaultBalance,
      totalBalance: demoState.balance + vaultBalance,
    });
  });

  router.post('/backdooms/open-chest', (req, res) => {
    const chestId = typeof req.body?.chestId === 'string' ? req.body.chestId.trim() : '';
    const clientDayKey = typeof req.body?.dayKey === 'string' ? req.body.dayKey.trim() : '';
    if (!/^[a-zA-Z0-9_-]{2,64}$/.test(chestId)) {
      res.status(400).json({ error: 'Identificador de cofre no válido.' });
      return;
    }
    const dayInfo = getBackdoomsDayInfo();
    if (clientDayKey && clientDayKey !== dayInfo.dayKey) {
      res.status(409).json({
        error: 'El laberinto acaba de reiniciarse a las 10:00. Vuelve a entrar para abrir los nuevos cofres.',
        rotated: true,
      });
      return;
    }
    const dailyMap = generateBackdoomsMap(dayInfo.dayKey);
    const chestDef = dailyMap.chests.find((c) => c.id === chestId);
    if (!chestDef) {
      res.status(404).json({ error: 'Ese cofre no existe en el laberinto de hoy.' });
      return;
    }
    const openedSet = getDemoBackdoomsOpened(dayInfo.dayKey);
    const isKeyChest = chestDef.id === dailyMap.keyChestId;
    const vaultBalance = Number(demoState.vaultBalance ?? 0);
    if (openedSet.has(chestDef.id)) {
      const openedChestIds = [...openedSet];
      const earnedToday =
        openedChestIds.length * BACKDOOMS_NORMAL_CHEST_GZC +
        (demoBackdoomsEscapedDays.has(dayInfo.dayKey) ? BACKDOOMS_ESCAPE_BONUS_GZC : 0);
      res.json({
        ok: true,
        saved: true,
        alreadyOpened: true,
        rewardGzc: 0,
        isKeyChest,
        hasKey: openedSet.has(dailyMap.keyChestId),
        openedChestIds,
        earnedToday,
        balance: demoState.balance,
        vaultBalance,
        totalBalance: demoState.balance + vaultBalance,
      });
      return;
    }
    openedSet.add(chestDef.id);
    demoState.balance += BACKDOOMS_NORMAL_CHEST_GZC;
    demoState.totalEarned += BACKDOOMS_NORMAL_CHEST_GZC;
    recordTx(
      'backdooms_chest',
      BACKDOOMS_NORMAL_CHEST_GZC,
      isKeyChest ? 'Las BackDooms · Cofre de la llave' : 'Las BackDooms · Cofre',
    );
    bumpMission('earn_gzc', BACKDOOMS_NORMAL_CHEST_GZC);
    const openedChestIds = [...openedSet];
    const earnedToday =
      openedChestIds.length * BACKDOOMS_NORMAL_CHEST_GZC +
      (demoBackdoomsEscapedDays.has(dayInfo.dayKey) ? BACKDOOMS_ESCAPE_BONUS_GZC : 0);
    res.json({
      ok: true,
      saved: true,
      alreadyOpened: false,
      rewardGzc: BACKDOOMS_NORMAL_CHEST_GZC,
      isKeyChest,
      hasKey: openedSet.has(dailyMap.keyChestId),
      openedChestIds,
      earnedToday,
      balance: demoState.balance,
      vaultBalance,
      totalBalance: demoState.balance + vaultBalance,
    });
  });

  router.post('/backdooms/escape', (req, res) => {
    const dayInfo = getBackdoomsDayInfo();
    const clientDayKey = typeof req.body?.dayKey === 'string' ? req.body.dayKey.trim() : '';
    if (clientDayKey && clientDayKey !== dayInfo.dayKey) {
      res.status(409).json({
        error: 'El laberinto acaba de reiniciarse a las 10:00. Vuelve a entrar.',
        rotated: true,
      });
      return;
    }
    const dailyMap = generateBackdoomsMap(dayInfo.dayKey);
    const openedSet = getDemoBackdoomsOpened(dayInfo.dayKey);
    if (!openedSet.has(dailyMap.keyChestId)) {
      res.status(400).json({ error: 'Necesitas encontrar la llave antes de escapar.' });
      return;
    }
    const vaultBalance = Number(demoState.vaultBalance ?? 0);
    if (demoBackdoomsEscapedDays.has(dayInfo.dayKey)) {
      const earnedToday =
        openedSet.size * BACKDOOMS_NORMAL_CHEST_GZC + BACKDOOMS_ESCAPE_BONUS_GZC;
      res.json({
        ok: true,
        firstEscapeToday: false,
        bonusGzc: 0,
        earnedToday,
        balance: demoState.balance,
        vaultBalance,
        totalBalance: demoState.balance + vaultBalance,
      });
      return;
    }
    demoBackdoomsEscapedDays.add(dayInfo.dayKey);
    demoState.balance += BACKDOOMS_ESCAPE_BONUS_GZC;
    demoState.totalEarned += BACKDOOMS_ESCAPE_BONUS_GZC;
    recordTx('backdooms_escape', BACKDOOMS_ESCAPE_BONUS_GZC, 'Las BackDooms · Escape diario');
    bumpMission('earn_gzc', BACKDOOMS_ESCAPE_BONUS_GZC);
    const earnedToday =
      openedSet.size * BACKDOOMS_NORMAL_CHEST_GZC + BACKDOOMS_ESCAPE_BONUS_GZC;
    res.json({
      ok: true,
      firstEscapeToday: true,
      bonusGzc: BACKDOOMS_ESCAPE_BONUS_GZC,
      earnedToday,
      balance: demoState.balance,
      vaultBalance,
      totalBalance: demoState.balance + vaultBalance,
    });
  });

  // Centro Comercial Área Sur (Jerez) demo handlers
  let demoAreaSurState: AreaSurSaveState = createInitialAreaSurState();

  router.get('/area-sur/state', (_req, res) => {
    res.json({ ok: true, mallState: demoAreaSurState, state: buildBootstrap() });
  });

  router.post('/area-sur/save', (req, res) => {
    demoAreaSurState = sanitizeAreaSurSavePatch(req.body?.mallState, demoAreaSurState);
    res.json({ ok: true, mallState: demoAreaSurState });
  });

  router.post('/area-sur/buy', (req, res) => {
    const kind = req.body?.kind;
    let totalCost = 0;
    let boughtLabel = '';
    let txDesc = '';
    if (kind === 'bowling_game') {
      totalCost = BOWLING_GAME_PRICE;
      boughtLabel = 'Partida de bolos en Ilusiona';
      txDesc = 'Área Sur · Ilusiona Bolera';
    } else if (kind === 'cinema_ticket') {
      const movie = AREA_SUR_MOVIE_MAP.get(String(req.body?.movieId ?? ''));
      if (!movie) {
        res.status(404).json({ error: 'Película no encontrada.' });
        return;
      }
      totalCost = movie.price;
      const showtime = movie.showtimes.includes(req.body?.showtime) ? req.body.showtime : movie.showtimes[0];
      boughtLabel = `Entrada: ${movie.title} (${showtime})`;
      txDesc = `Área Sur · Cines Yelmo · ${movie.title}`;
      demoAreaSurState.cinemaTickets.unshift({
        id: `tk-${Date.now()}`,
        movieId: movie.id,
        movieTitle: movie.title,
        auditorium: movie.auditorium,
        showtime,
        purchasedAt: new Date().toISOString(),
      });
    } else {
      const storeId = String(req.body?.storeId ?? '');
      const itemId = String(req.body?.itemId ?? '');
      const found = findAreaSurCatalogItem(storeId, itemId);
      if (!found) {
        res.status(404).json({ error: 'Producto no disponible.' });
        return;
      }
      totalCost = found.item.price;
      boughtLabel = found.item.name;
      txDesc = `Área Sur · ${found.storeName} · ${found.item.name}`;
      const existing = demoAreaSurState.inventory.find((e) => e.itemId === found.item.id && e.storeId === storeId);
      if (existing) {
        existing.qty = Math.min(99, existing.qty + 1);
      } else {
        demoAreaSurState.inventory.unshift({
          itemId: found.item.id,
          name: found.item.name,
          storeId,
          storeName: found.storeName,
          category: found.category,
          price: found.item.price,
          qty: 1,
          color: found.item.color,
        });
      }
      if (found.category === 'restauracion') demoAreaSurState.mealsConsumed += 1;
    }
    if (demoState.balance < totalCost) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.balance -= totalCost;
    demoState.totalSpent += totalCost;
    recordTx('area_sur_purchase', -totalCost, txDesc);
    demoAreaSurState.totalSpentGzc += totalCost;
    demoAreaSurState.updatedAt = new Date().toISOString();
    res.json({ ok: true, mallState: demoAreaSurState, state: buildBootstrap(), boughtLabel, cost: totalCost });
  });

  router.post('/area-sur/mercadona-checkout', (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    let totalCost = 0;
    const valid: Array<{ id: string; name: string; price: number; qty: number; color: string }> = [];
    for (const entry of items) {
      const item = AREA_SUR_GROCERY_MAP.get(String(entry?.itemId ?? ''));
      const qty = Math.max(1, Math.min(30, Math.round(Number(entry?.qty ?? 1))));
      if (!item) continue;
      valid.push({ id: item.id, name: item.name, price: item.price, qty, color: item.color });
      totalCost += item.price * qty;
    }
    if (valid.length === 0) {
      res.status(400).json({ error: 'La cesta está vacía.' });
      return;
    }
    if (demoState.balance < totalCost) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.balance -= totalCost;
    demoState.totalSpent += totalCost;
    recordTx('area_sur_mercadona', -totalCost, `Área Sur · Mercadona (${valid.reduce((a, b) => a + b.qty, 0)} uds)`);
    for (const ln of valid) {
      const existing = demoAreaSurState.inventory.find((e) => e.itemId === ln.id && e.storeId === 'mercadona');
      if (existing) existing.qty = Math.min(99, existing.qty + ln.qty);
      else {
        demoAreaSurState.inventory.unshift({
          itemId: ln.id,
          name: ln.name,
          storeId: 'mercadona',
          storeName: 'Mercadona',
          category: 'supermercado',
          price: ln.price,
          qty: ln.qty,
          color: ln.color,
        });
      }
    }
    demoAreaSurState.totalSpentGzc += totalCost;
    demoAreaSurState.updatedAt = new Date().toISOString();
    res.json({ ok: true, mallState: demoAreaSurState, state: buildBootstrap(), totalCost });
  });

  // ---- Demo Admin endpoints (mirrors production AdminPanel cleanly) ----
  router.get('/admin/overview', (_req, res) => {
    const ownedCount = demoState.properties.filter((p) => p.ownerUserId === 1).length;
    res.json({
      players: [
        {
          userId: 1,
          email: 'demo@alcala.local',
          isAdmin: true,
          isSuspended: demoState.isSuspended,
          nickname: demoState.profile.nickname,
          level: demoState.profile.level,
          prestige: demoState.profile.prestige,
          balance: demoState.balance,
          ownedPropertiesCount: ownedCount,
        },
      ],
      transactions: demoState.transactions,
      config: demoState.adminConfig,
      properties: demoState.properties,
      passiveItems: demoState.passiveItems,
      clans: demoState.clans,
      events: demoState.events,
    });
  });

  router.get('/admin/player/:id/audit', (_req, res) => {
    const ownedProps = demoState.properties
      .filter((p) => p.ownerUserId === 1)
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        zone: p.zone,
        basePrice: p.basePrice,
        baseIncomePerHour: p.baseIncomePerHour,
        currentIncomePerHour: p.currentIncomePerHour,
        roiPer100k: p.basePrice > 0 ? Math.round((p.currentIncomePerHour / p.basePrice) * 100_000) : 0,
        level: p.level,
        totalInvested: p.totalInvested,
      }));
    const ownedPassives = demoState.passiveItems
      .filter((it) => it.ownedQty > 0)
      .map((it) => ({
        itemId: it.id,
        name: it.name,
        price: it.price,
        quantity: it.ownedQty,
      }));
    res.json({
      wallet: {
        balance: demoState.balance,
        totalEarned: demoState.totalEarned,
        totalSpent: demoState.totalSpent,
      },
      ownedProperties: ownedProps,
      ownedPassives,
      gameStats: [],
      transactions: demoState.transactions,
    });
  });

  router.get('/admin/economy-audit', (_req, res) => {
    const ownedProps = demoState.properties.filter((p) => p.ownerUserId === 1);
    let incTotal = 0;
    let spentTotal = 0;
    let levelSum = 0;
    const rows = ownedProps.map((p) => {
      incTotal += p.currentIncomePerHour;
      spentTotal += p.totalInvested || p.basePrice;
      levelSum += p.level;
      return {
        propertyId: p.id,
        slug: p.slug,
        name: p.name,
        zone: p.zone,
        ownerUserId: 1,
        ownerName: demoState.profile.nickname,
        level: p.level,
        catalogPrice: p.basePrice,
        catalogEquivalentInvested: p.totalInvested || p.basePrice,
        storedTotalInvested: p.totalInvested || p.basePrice,
        buySpent: p.basePrice,
        upgradeSpent: Math.max(0, (p.totalInvested || p.basePrice) - p.basePrice),
        actualSpent: p.totalInvested || p.basePrice,
        spentSource: 'total_invested' as const,
        boughtBeforePriceIncrease: false,
        incomeBeforePerHour: p.currentIncomePerHour,
        incomeAfterPerHour: p.currentIncomePerHour,
        diffPerHour: 0,
        roiBeforePer100k: p.basePrice > 0 ? Math.round((p.currentIncomePerHour / p.basePrice) * 100_000) : 0,
        roiAfterPer100k: p.basePrice > 0 ? Math.round((p.currentIncomePerHour / p.basePrice) * 100_000) : 0,
      };
    });
    const report = {
      generatedAt: new Date().toISOString(),
      totalOwnedProperties: rows.length,
      adjustedPropertiesCount: 0,
      boughtBeforeIncreaseCount: 0,
      players: [
        {
          userId: 1,
          nickname: demoState.profile.nickname,
          propertiesCount: rows.length,
          buySpent: rows.reduce((a, r) => a + r.buySpent, 0),
          upgradeSpent: rows.reduce((a, r) => a + r.upgradeSpent, 0),
          totalSpent: spentTotal,
          totalLevelSum: levelSum,
          incomeBeforePerHour: incTotal,
          incomeAfterPerHour: incTotal,
          diffPerHour: 0,
          roiBeforePer100k: spentTotal > 0 ? Math.round((incTotal / spentTotal) * 100_000) : 0,
          roiAfterPer100k: spentTotal > 0 ? Math.round((incTotal / spentTotal) * 100_000) : 0,
        },
      ],
      properties: rows,
    };
    res.json({ current: report, initialSnapshot: null });
  });

  router.post('/admin/economy-rebalance', (_req, res) => {
    res.json({ ok: true });
  });

  router.post('/admin/adjust-balance', (req, res) => {
    const delta = Math.round(Number(req.body?.delta ?? 0));
    const reason = String(req.body?.reason ?? 'Ajuste admin demo');
    demoState.balance = Math.max(0, demoState.balance + delta);
    if (delta > 0) demoState.totalEarned += delta;
    recordTx('admin_adjust', delta, reason);
    res.json({ ok: true, balance: demoState.balance });
  });

  router.post('/admin/set-balance', (req, res) => {
    const next = Math.max(0, Math.round(Number(req.body?.balance ?? 0)));
    const reason = String(req.body?.reason ?? `Saldo fijado a ${next}`);
    const diff = next - demoState.balance;
    demoState.balance = next;
    recordTx('admin_set', diff, reason);
    res.json({ ok: true, balance: demoState.balance });
  });

  router.post('/admin/properties/:id/revoke', (req, res) => {
    const propId = Number(req.params.id);
    const prop = demoState.properties.find((p) => p.id === propId);
    if (prop) {
      prop.ownerUserId = null;
      prop.ownerName = null;
      prop.ownerClanColor = null;
      prop.level = 1;
    }
    res.json({ ok: true });
  });

  router.post('/admin/player/:id/passive-items/:itemId/revoke', (req, res) => {
    const itemId = Number(req.params.itemId);
    const item = demoState.passiveItems.find((i) => i.id === itemId);
    if (item && item.ownedQty > 0) {
      item.ownedQty -= 1;
    }
    res.json({ ok: true });
  });

  router.post('/admin/users/:id/suspend', (req, res) => {
    demoState.isSuspended = Boolean(req.body?.suspended);
    res.json({ ok: true });
  });

  router.post('/admin/config', (req, res) => {
    demoState.adminConfig = {
      maxBet: Math.max(50, Number(req.body?.maxBet ?? demoState.adminConfig.maxBet)),
      minBet: Math.max(1, Number(req.body?.minBet ?? demoState.adminConfig.minBet)),
      inflationMultiplier: Math.max(0.5, Number(req.body?.inflationMultiplier ?? demoState.adminConfig.inflationMultiplier)),
      dailyRewardBase: Math.max(50, Number(req.body?.dailyRewardBase ?? demoState.adminConfig.dailyRewardBase)),
      rouletteZeroHouseEdge: Boolean(req.body?.rouletteZeroHouseEdge ?? true),
    };
    res.json({ ok: true, config: demoState.adminConfig });
  });

  router.post('/admin/events', (req, res) => {
    const now = Date.now();
    const id = demoState.nextId++;
    const name = String(req.body?.name ?? 'Evento especial');
    demoState.events.unshift({
      id,
      slug: `demo-event-${id}`,
      name,
      description: String(req.body?.description ?? ''),
      humorQuote: String(req.body?.humorQuote ?? ''),
      zone: String(req.body?.zone ?? 'alameda'),
      bonusType: 'passive_income',
      bonusPct: Number(req.body?.bonusPct ?? 20),
      startsAt: new Date(now).toISOString(),
      endsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
      active: true,
    });
    res.json({ ok: true });
  });

  router.get('/admin/world-time', (_req, res) => {
    res.json({
      ok: true,
      worldTime: worldTimeHooks ? worldTimeHooks.getWorldTime() : { ...DEFAULT_WORLD_TIME_CONTROL },
      serverTimeMs: Date.now(),
    });
  });

  router.post('/admin/world-time', async (req, res) => {
    if (!worldTimeHooks) {
      res.status(503).json({ error: 'Control de reloj no inicializado.' });
      return;
    }
    const result = await worldTimeHooks.applyWorldTimeAction(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  router.get('/admin/world-weather', (_req, res) => {
    res.json({
      ok: true,
      worldWeather: worldTimeHooks?.getWorldWeather
        ? worldTimeHooks.getWorldWeather()
        : { ...DEFAULT_WORLD_WEATHER_CONTROL },
      serverTimeMs: Date.now(),
    });
  });

  router.post('/admin/world-weather', async (req, res) => {
    if (!worldTimeHooks?.applyWorldWeatherAction) {
      res.status(503).json({ error: 'Control de clima no inicializado.' });
      return;
    }
    const result = await worldTimeHooks.applyWorldWeatherAction(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  router.get('/admin/player-activity', (req, res) => {
    const rawHours = Number(req.query.hours ?? 48);
    const hours = Number.isFinite(rawHours) ? Math.min(168, Math.max(1, Math.round(rawHours))) : 48;
    const rawUserId = req.query.userId ? Number(req.query.userId) : undefined;
    const userId =
      rawUserId !== undefined && Number.isInteger(rawUserId) && rawUserId > 0 ? rawUserId : undefined;
    if (worldTimeHooks?.getPlayerActivity) {
      res.json(worldTimeHooks.getPlayerActivity({ userId, hours }));
      return;
    }
    res.json({
      ok: true,
      hours,
      generatedAt: new Date().toISOString(),
      onlineNow: [
        {
          userId: 1,
          nickname: demoState.profile.nickname,
          activity: 'En el mapa',
          roomCode: 'global',
        },
      ],
      sessions: [],
    } satisfies PlayerActivityResponse);
  });

  router.use((_req, res) => {
    res.status(501).json({ error: 'Acción no simulada en el modo demo local.' });
  });

  return router;
}
