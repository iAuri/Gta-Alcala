import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { and, asc, desc, eq, gt, gte, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { isValidAvatarEmoteId } from './src/shared/emotes.ts';
import {
  RACE_COUNTDOWN_MS,
  RACE_MAX_PLAYERS,
  type RaceRoomMember,
  type RaceRoomSnapshot,
} from './src/shared/raceRooms.ts';
import {
  ACTIVITY_PROTECTION_MESSAGE,
  isProtectedMoneyActivity,
} from './src/shared/activityProtection.ts';
import {
  DECOR_CATALOG_BY_ID,
  EXPANSION_WINGS_BY_ID,
  FLOOR_FINISHES_BY_ID,
  WALL_FINISHES_BY_ID,
  createDefaultSafehouseLayout,
  normalizeSafehouseLayout,
  type SafehouseExpansionId,
} from './src/shared/safehouseLayout.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { db } from './src/db/index.ts';
import { ensureSeedData } from './src/db/seed.ts';
import {
  churchDonations,
  clans,
  events,
  gameConfig,
  gameHistory,
  highwayRecords,
  inventory,
  jerezChurchDonations,
  messages,
  mineMinedBlocks,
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
  playerMiningState,
  playerPassiveItems,
  playerSeaVessels,
  lostForestSaves,
  areaSurSaves,
  predictionBets,
  predictions,
  privateRooms,
  profiles,
  properties,
  seaVoyageRecords,
  shopItems,
  transactions,
  users,
  wallets,
} from './src/db/schema.ts';
import {
  ECONOMY_REBALANCE_AUDIT_KEY,
  addXpAndPrestige,
  advanceMissionProgress,
  computeAllChurchDevotion,
  computeEconomyAudit,
  computeJerezChurchDevotion,
  computeWalletInfo,
  rebalanceAuriTo170Once,
  rebalanceAuriTo360Once,
  rebalanceAuriTo360V2Once,
  refundLastPropertyForAuriOnce,
  reconcileOwnedPropertiesByActualSpend,
  ensureClanMembershipTable,
  ensureJerezChurchTable,
  fetchEnrichedClans,
  fetchEnrichedMissions,
  fetchEnrichedPassiveItems,
  fetchEnrichedProperties,
  fetchEnrichedShopItems,
  fetchLivestockSummaries,
  fetchPlayerClanMembershipInfo,
  fetchPlayerFishingGear,
  fetchPlayerHuntingGear,
  getBootstrapState,
  getClanDonatedToday,
  getGameConfig,
  getOrCreateUserAccount,
  getRecentLivestockMarketLoad,
  loadAndAdvanceLivestockFarm,
  pickRandomChestSpot,
  resolveSalonGame,
  rollChestLoot,
  rollClanCosmetic,
  rollRandomFishCatch,
  sanitizeClampPosition,
  saveLivestockFarmState,
} from './src/db/service.ts';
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
  CHEST_RESPAWN_HOURS,
  CHURCH_DAILY_CAP,
  CHURCH_DONATION_MAX_SINGLE,
  CHURCH_DONATION_MIN,
  CHURCH_DONATION_STEP,
  CHURCH_RANK_MIN_DONATION,
  CLAN_COSMETICS_TABLE,
  DEFAULT_FISHING_HOOK_SLUG,
  DEFAULT_FISHING_ROD_SLUG,
  FAIRGROUND_COOLDOWN_SECONDS,
  FAIRGROUND_DAILY_CAP,
  FAIRGROUND_MIN_SECONDS,
  FAIRGROUND_RIDES,
  FISH_SPECIES_BY_SLUG,
  FISHING_HOOKS_BY_SLUG,
  FISHING_RODS_BY_SLUG,
  DEFAULT_HUNTING_SHOTGUN_SLUG,
  GROW_POLLEN_YIELD_MAX,
  GROW_POLLEN_YIELD_MIN,
  GROW_POT_COUNT,
  GROW_SEED_COST,
  GROW_TOTAL_MS,
  FISH_DAILY_SELL_CAP,
  HUNT_DAILY_SELL_CAP,
  getDailyResetWindow,
  getWeeklyResetWindow,
  HUNT_SPECIES_BY_SLUG,
  HUNTING_AMMO_MAX_STOCK,
  HUNTING_AMMO_PACKS,
  HUNTING_AMMO_STARTER_QTY,
  HUNTING_AMMO_UNIT_PRICE,
  HUNTING_SHOTGUNS,
  HUNTING_SHOTGUNS_BY_SLUG,
  HOURLY_CHEST_RESPAWN_HOURS,
  HIGHWAY_COOLDOWN_SECONDS,
  HIGHWAY_DAILY_GZC_CAP,
  WALK_DAILY_GZC_CAP,
  COMBAT_KILL_REWARD_GZC,
  PLATFORMER_DAILY_GZC_CAP,
  POLLEN_DAILY_SELL_CAP,
  LEGACY_CLAN_COSMETIC_REDIRECT,
  MEGALODON_PITY_THRESHOLD,
  MEGALODON_SLUG,
  POLLEN_MAX_SELL_PRICE,
  POLLEN_MIN_SELL_PRICE,
  TOWN_NPC_NAMES,
  SHARK_HOME_POS,
  SEA_VESSELS,
  SEA_VESSELS_BY_SLUG,
  DEFAULT_SEA_VESSEL_SLUG,
  SEA_VOYAGE_COOLDOWN_SECONDS,
  WORLD_MIN_X,
  WORLD_MIN_Y,
  WORLD_MAX_Y,
  clampWorldBroadcastPosition,
  computeAdvancedPotState,
  computeCarServiceCost,
  computeHighwayRewardGzc,
  computeHighwayWearAndFuel,
  computeSeaVoyageRewardGzc,
  formatFishWeight,
  getCarHighwayBonus,
  getNpcPollenUnitPrice,
  getOceanShoreX,
  getWestOceanShoreX,
  getPropertyMaxLevel,
  getSeaVesselDef,
  isAuriAdminEmail,
  isHourlyChestSlot,
  isPointInOceanWater,
  BOUTIQUE_ITEM_INCOME_PER_HOUR,
  balancedBaseIncomeForSpent,
  balancedPropertyIncomeForPrice,
  effectivePropertyIncome,
  propertyIncomeAtLevel,
  propertyUpgradeCost,
  rollRandomHuntCatch,
} from './src/shared/constants.ts';
import {
  CLAN_DAILY_CAP,
  CLAN_LEAVE_FEE_GZC,
  computeClanMemberIncomeBreakdown,
  computeClanPassiveBreakdown,
  validateClanContributionAmount,
} from './src/shared/clans.ts';
import {
  DEFAULT_WORLD_TIME_CONTROL,
  WORLD_DAY_CYCLE_MS,
  WORLD_TIME_EPOCH_MS,
  computeControlledWorldHour,
  type WorldTimeControlState,
} from './src/shared/worldTime.ts';
import {
  DEFAULT_WORLD_WEATHER_CONTROL,
  evaluateWorldWeather,
  getWorldGameDayIndex,
  type LightningStrikeEvent,
  type WeatherMode,
  type WorldWeatherControlState,
} from './src/shared/worldWeather.ts';
import { getPlatformerLevel } from './src/shared/platformer.ts';
import {
  BACKDOOMS_ESCAPE_BONUS_GZC,
  BACKDOOMS_NORMAL_CHEST_GZC,
  generateBackdoomsMap,
  getBackdoomsDayInfo,
} from './src/shared/backdooms.ts';
import {
  MINE_BOUNDS,
  MINE_DAILY_SELL_CAP,
  MINE_ORES_BY_TYPE,
  MINE_PICKAXES_BY_SLUG,
  MINE_SPAWN_POS,
  computeBreakDurationSeconds,
  getBaseBlockAt,
  getOreInventoryTotalValue,
  isMineBedrock,
  isMineInBounds,
  isMineSafeZoneProtectedBlock,
  isMineableBlock,
  type MineOreType,
  type MinePickaxeSlug,
} from './src/shared/mine.ts';
import {
  ABYSS_BOSSES,
  ABYSS_BOSS_BY_ID,
  ABYSS_SPECIES,
  ABYSS_SPECIES_BY_SLUG,
  SUBMARINE_BOSS_TRIGGER_GZC,
  SUBMARINE_DAILY_CAP,
  SUBMARINE_MAX_CAPTURES_PER_SESSION,
  SUBMARINE_MAX_DEPTH,
  SUBMARINE_MIN_CAPTURE_INTERVAL_MS,
  SUBMARINE_MIN_DEPTH,
  SUBMARINE_SESSION_TTL_MS,
  type AbyssBossId,
} from './src/shared/submarine.ts';
import {
  SUPERMARKET_DAILY_CAP,
  SUPERMARKET_MAX_EVENTS_PER_SESSION,
  SUPERMARKET_MIN_EVENT_INTERVAL_MS,
  SUPERMARKET_SESSION_TTL_MS,
  computeCheckoutRewardGzc,
  computeThiefCatchRewardGzc,
} from './src/shared/supermarket.ts';
import {
  RHYTHM_DAILY_REWARD_GZC,
  getDailyRhythmTrack,
} from './src/shared/rhythmBeat.ts';
import {
  PINE_TEMPLE_DAILY_CAP,
  PINE_TEMPLE_MIN_ELAPSED_MS,
  PINE_TEMPLE_SESSION_TTL_MS,
  computePineTempleRewardGzc,
  getPineTempleMedal,
  type PineTempleLeaderboardEntry,
} from './src/shared/pineTemple.ts';
import {
  FEED_PURCHASE_PACKAGES,
  FORAGE_HARVEST_COOLDOWN_MS,
  GESTATION_DURATION_MS,
  LIVESTOCK_BIRTH_RECOVERY_DAYS,
  LIVESTOCK_FACILITIES,
  LIVESTOCK_PRODUCTS,
  LIVESTOCK_PRODUCTS_BY_ID,
  LIVESTOCK_PARCEL_PRICE,
  LIVESTOCK_SPECIES_BY_ID,
  MAX_OFFSPRING_PER_BIRTH,
  PRODUCING_FACILITY_IDS,
  applyLivestockFeedRation,
  computeLivestockEconomics,
  computeMercadonaMarketQuotes,
  computeWelfarePct,
  formatLivestockParcelName,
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
  type LivestockFacilityId,
  type LivestockFarmState,
  type LivestockParcelDetailResponse,
  type LivestockProductId,
  type LivestockSpeciesId,
  type ProducingFacilityId,
} from './src/shared/livestock.ts';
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
  getWeeklyResetKey,
  isWeeklyRewardId,
  LOST_FOREST_ENEMY_KILL_GZC,
  LOST_FOREST_ENEMY_DAILY_GZC_CAP,
  type LostForestSaveState,
} from './src/shared/lostForest.ts';
import {
  AREA_SUR_GROCERY_MAP,
  AREA_SUR_MOVIE_MAP,
  BOWLING_GAME_PRICE,
  MALL_FLOOR_HEIGHT,
  MALL_HALF_D,
  MALL_HALF_W,
  createInitialAreaSurState,
  findAreaSurCatalogItem,
  sanitizeAreaSurSavePatch,
  type AreaSurFloor,
  type AreaSurRemotePlayer,
  type AreaSurSaveState,
} from './src/shared/areaSur.ts';
import { getLakeBoatSlotTransform } from './src/shared/fishingLake.ts';
import type {
  FishingLakeRemotePlayer,
  SafehouseRemotePlayer,
  HighwayLeaderboardEntry,
  LakeFishingPhase,
  MinePlayerStateInfo,
  MineRemotePlayer,
  MineWeeklyRankingEntry,
  MineWeeklyRankingResponse,
  OceanSharkState,
  OnlinePlayer,
  PlatformerCoopRoomInfo,
  PlayerSeaVesselInfo,
  SeaLeaderboardEntry,
  SeaPortStateResponse,
} from './src/shared/types.ts';
import {
  DEMO_TOKEN,
  DEMO_UID,
  createDevDemoRouter,
  creditDemoCombatKill,
  getDemoOnlinePlayer,
  getDemoTransactions,
  isDevDemoMode,
  type PlayerActivityOnlinePlayer,
  type PlayerActivityResponse,
  type PlayerActivitySession,
  type PlayerActivityStep,
  type PlayerActivitySummaryPart,
} from './src/dev-demo.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProd = process.env['NODE_ENV'] === 'production';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Track live WebSocket players keyed by user UID
interface WsClient {
  ws: WebSocket;
  player: OnlinePlayer;
  deadUntil?: number;
}
const liveClients = new Map<string, WsClient>();

// ---------------------------------------------------------------------------
// Player Activity Timeline ("Control de jugadores" in AdminPanel)
// ---------------------------------------------------------------------------
interface RawPlayerActivityEvent {
  id: string;
  userId: number;
  nickname: string;
  eventType: 'join' | 'activity' | 'tx' | 'leave';
  category: string;
  label: string;
  detail: string;
  amountGzc: number | null;
  createdAtMs: number;
}

const MAX_RECENT_PLAYER_ACTIVITY = 400;
const recentPlayerActivity: RawPlayerActivityEvent[] = [];
let playerActivitySeq = 1;
let playerActivityTableReady = false;
let playerActivityWritesSincePrune = 0;

async function ensurePlayerActivityTable() {
  if (playerActivityTableReady || !process.env['SQL_HOST']) return;
  try {
    const checkRes = await db.execute(
      sql`SELECT to_regclass('public.player_activity_logs') AS tbl`,
    );
    const rows = (checkRes as unknown as { rows?: Array<{ tbl?: string | null }> }).rows;
    playerActivityTableReady = Boolean(rows && rows[0]?.tbl);
  } catch (err) {
    console.warn('[AdminActivity] ensurePlayerActivityTable error:', err);
    playerActivityTableReady = false;
  }
}

function mapLiveActivityToCategoryAndLabel(raw: string): { category: string; label: string } | null {
  const clean = raw.trim();
  const low = clean.toLowerCase();
  if (!clean) return null;
  // Filter out pure UI tabs / overlays so the timeline only keeps real world places & actions
  if (
    low.includes('ajustes') ||
    low.includes('viendo negocio') ||
    low === 'en negocios' ||
    low.includes('abriendo cofre') ||
    low.includes('misiones') ||
    low.includes('ranking') ||
    low.includes('clasificación') ||
    low.includes('clanes') ||
    low.includes('perfil') ||
    low.includes('bóveda') ||
    low.includes('boveda') ||
    low.includes('en el mapa') ||
    low === 'mapa' ||
    low.includes('panel') ||
    low.includes('admin') ||
    low.includes('menú') ||
    low.includes('menu')
  ) {
    return null;
  }
  if (low.includes('mina')) return { category: 'mine', label: 'fue a Mina' };
  if (low.includes('bosque perdido') || low.includes('bosque')) {
    return { category: 'lost_forest', label: 'fue al Bosque Perdido' };
  }
  if (low.includes('área sur') || low.includes('area sur')) {
    return { category: 'area_sur', label: 'fue a Área Sur' };
  }
  if (low.includes('atracci') || low.includes('feria') || low.includes('tómbola') || low.includes('tombola')) {
    return { category: 'fairground', label: 'fue a Atracciones' };
  }
  if (low.includes('pesc') || low.includes('coracha')) {
    return { category: 'fishing', label: 'fue a La Coracha' };
  }
  if (low.includes('caza') || low.includes('monter') || low.includes('sierra')) {
    return { category: 'hunting', label: 'fue de Caza' };
  }
  if (low.includes('supermercado') || low.includes('mercadona')) {
    return { category: 'supermarket', label: 'fue al Supermercado' };
  }
  if (low.includes('iglesia')) return { category: 'church', label: 'fue a la Iglesia' };
  if (low.includes('barco') || low.includes('puerto') || low.includes('mar')) {
    return { category: 'sea', label: 'fue al Puerto' };
  }
  if (low.includes('submar')) return { category: 'submarine', label: 'fue a Caza submarina' };
  if (low.includes('ganad') || low.includes('granja')) {
    return { category: 'livestock', label: 'fue a Ganadería' };
  }
  if (low.includes('salón') || low.includes('salon') || low.includes('juego') || low.includes('apuest')) {
    return { category: 'salon', label: 'fue al Salón' };
  }
  if (low.includes('tienda')) return { category: 'shop', label: 'fue a la Tienda' };
  if (low.includes('taller') || low.includes('concesionario') || low.includes('coche')) {
    return { category: 'cars', label: 'fue al Taller' };
  }
  if (low.includes('casa')) return { category: 'home', label: 'entró en su casa' };
  return { category: `act:${low.slice(0, 24)}`, label: clean };
}

function mapTxToCategoryAndLabel(type: string, description: string): { category: string; label: string } | null {
  switch (type) {
    case 'walk_income':
    case 'starter':
      return null;
    case 'mine_sale':
    case 'mine_pickaxe_buy':
      return { category: 'mine', label: 'fue a Mina' };
    case 'fairground_reward':
      return { category: 'fairground', label: 'fue a Atracciones' };
    case 'fish_sale':
    case 'fishing_gear_buy':
      return { category: 'fishing', label: 'fue a La Coracha (Pesca)' };
    case 'hunt_sale':
    case 'hunting_gear_buy':
    case 'hunting_ammo_buy':
      return { category: 'hunting', label: 'fue a La Coracha (Caza)' };
    case 'lost_forest_reward':
    case 'lost_forest_enemy_kill':
    case 'lost_forest_shop':
      return { category: 'lost_forest', label: 'fue al Bosque Perdido' };
    case 'backdooms_chest':
    case 'backdooms_escape':
      return { category: 'backdooms', label: 'entró en Las BackDooms' };
    case 'area_sur_mercadona':
    case 'area_sur_purchase':
      return { category: 'area_sur', label: 'fue a Área Sur' };
    case 'supermarket_shift':
    case 'mercadona_agro_sale':
      return { category: 'supermarket', label: 'fue al Supermercado' };
    case 'church_donation':
    case 'jerez_church_donation':
      return { category: 'church', label: 'donó en la Iglesia' };
    case 'sea_voyage':
    case 'sea_vessel_buy':
      return { category: 'sea', label: 'salió en barco' };
    case 'submarine_hunt':
      return { category: 'submarine', label: 'fue a Caza submarina' };
    case 'livestock_buy':
    case 'livestock_care':
    case 'livestock_feed':
    case 'livestock_upgrade':
      return { category: 'livestock', label: 'fue a Ganadería' };
    case 'car_purchase':
    case 'car_service':
    case 'car_tune':
      return { category: 'cars', label: 'fue al Taller' };
    case 'property_buy':
      return { category: 'property_buy', label: 'compró propiedad' };
    case 'property_upgrade':
      return { category: 'property_upgrade', label: 'mejoró propiedad' };
    case 'shop_buy':
    case 'passive_item_buy':
      return { category: 'shop', label: 'compró en la Tienda' };
    case 'bet_loss':
    case 'platformer_reward':
    case 'highway_reward':
    case 'rhythm_daily':
    case 'pine_temple_run':
      return { category: 'salon', label: 'fue a juegos/atracciones' };
    case 'daily':
      return { category: 'daily', label: 'reclamó recompensa diaria' };
    case 'chest_reward':
      return { category: 'chest', label: 'abrió cofre' };
    case 'mission_reward':
      return { category: 'mission', label: 'completó misión' };
    case 'clan_reward':
      return { category: 'clan', label: 'participó en clan' };
    case 'combat_kill':
      return { category: 'combat', label: 'combate (victoria)' };
    case 'combat_death':
      return { category: 'combat', label: 'combate (derrota)' };
    case 'passive_income':
      return { category: 'passive', label: 'recogió ingresos' };
    case 'pollen_sale':
    case 'safehouse_plant':
      return { category: 'home', label: 'estuvo en su casa' };
    case 'safehouse_decor':
      return { category: 'home', label: 'decoró su casa' };
    case 'vault_deposit':
    case 'vault_withdraw':
      return { category: 'bank', label: 'fue al Banco' };
    case 'admin_adjust':
      return { category: 'admin', label: 'ajuste de admin' };
    default: {
      const shortDesc = (description || type).slice(0, 36);
      return { category: `tx:${type}`, label: shortDesc };
    }
  }
}

function recordPlayerActivity(params: {
  userId: number;
  nickname: string;
  eventType: 'join' | 'activity' | 'leave';
  label: string;
  amountGzc?: number | null;
}) {
  const createdAtMs = Date.now();
  const safeNickname = (params.nickname || 'Vecino').trim().slice(0, 40) || 'Vecino';
  const mapped =
    params.eventType === 'activity'
      ? mapLiveActivityToCategoryAndLabel(params.label)
      : { category: params.eventType, label: params.label.slice(0, 80) };
  if (!mapped) return;

  const entry: RawPlayerActivityEvent = {
    id: `mem-${createdAtMs}-${playerActivitySeq++}`,
    userId: params.userId,
    nickname: safeNickname,
    eventType: params.eventType,
    category: mapped.category,
    label: mapped.label,
    detail: params.label.slice(0, 120),
    amountGzc: params.amountGzc ?? null,
    createdAtMs,
  };
  recentPlayerActivity.push(entry);
  if (recentPlayerActivity.length > MAX_RECENT_PLAYER_ACTIVITY) {
    recentPlayerActivity.splice(0, recentPlayerActivity.length - MAX_RECENT_PLAYER_ACTIVITY);
  }

  if (process.env['SQL_HOST']) {
    void (async () => {
      try {
        await ensurePlayerActivityTable();
        if (!playerActivityTableReady) return;
        await db.execute(sql`
          INSERT INTO player_activity_logs (user_id, nickname, event_type, label, amount_gzc, created_at)
          VALUES (${params.userId}, ${safeNickname}, ${params.eventType}, ${params.label.slice(0, 120)}, ${params.amountGzc ?? null}, to_timestamp(${createdAtMs / 1000}))
        `);
        playerActivityWritesSincePrune++;
        if (playerActivityWritesSincePrune >= 120) {
          playerActivityWritesSincePrune = 0;
          await db.execute(sql`
            DELETE FROM player_activity_logs
            WHERE created_at < now() - interval '30 days'
          `);
        }
      } catch {
        // non-blocking logging
      }
    })();
  }
}

function formatGzcCompact(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('es-ES');
  return `${amount > 0 ? '+' : amount < 0 ? '-' : ''}${abs} GZC`;
}

function buildPlayerActivitySessions(params: {
  events: RawPlayerActivityEvent[];
  onlineNow: PlayerActivityOnlinePlayer[];
  hours: number;
}): PlayerActivityResponse {
  const SESSION_GAP_MS = 45 * 60 * 1000;
  const onlineSet = new Set(params.onlineNow.map((p) => p.userId));
  const byUser = new Map<number, RawPlayerActivityEvent[]>();

  for (const ev of params.events) {
    const arr = byUser.get(ev.userId);
    if (arr) arr.push(ev);
    else byUser.set(ev.userId, [ev]);
  }

  const sessions: PlayerActivitySession[] = [];

  for (const [userId, userEvents] of byUser.entries()) {
    userEvents.sort((a, b) => a.createdAtMs - b.createdAtMs);
    const groups: RawPlayerActivityEvent[][] = [];
    let current: RawPlayerActivityEvent[] = [];

    for (const ev of userEvents) {
      if (current.length === 0) {
        current = [ev];
        continue;
      }
      const prev = current[current.length - 1]!;
      const gap = ev.createdAtMs - prev.createdAtMs;
      if (ev.eventType === 'join') {
        if (prev.eventType === 'join' && gap < 90_000) {
          // Ignore rapid reconnect duplicate join
          continue;
        }
        groups.push(current);
        current = [ev];
        continue;
      }
      if (gap > SESSION_GAP_MS) {
        groups.push(current);
        current = [ev];
        continue;
      }
      current.push(ev);
      if (ev.eventType === 'leave') {
        groups.push(current);
        current = [];
      }
    }
    if (current.length > 0) groups.push(current);

    for (let gi = 0; gi < groups.length; gi++) {
      const grp = groups[gi]!;
      if (grp.length === 0) continue;
      const first = grp[0]!;
      const last = grp[grp.length - 1]!;
      const nickname = grp[grp.length - 1]!.nickname || first.nickname || 'Vecino';
      const endedByLeave = last.eventType === 'leave';
      const isLatestGroup = gi === groups.length - 1;
      const isLive = isLatestGroup && !endedByLeave && onlineSet.has(userId);

      // Build collapsed summary parts so repeated same-zone events read cleanly
      const summaryParts: PlayerActivitySummaryPart[] = [];
      let totalNetGzc = 0;

      for (const ev of grp) {
        if (ev.eventType === 'join' || ev.eventType === 'leave') continue;
        if (ev.amountGzc !== null && Number.isFinite(ev.amountGzc)) {
          totalNetGzc += Math.round(ev.amountGzc);
        }
        const prevPart = summaryParts[summaryParts.length - 1];
        if (prevPart && prevPart.category === ev.category) {
          prevPart.count += 1;
          if (ev.amountGzc !== null && Number.isFinite(ev.amountGzc)) {
            prevPart.amountGzc = (prevPart.amountGzc ?? 0) + Math.round(ev.amountGzc);
          }
          continue;
        }
        // Skip noisy pure map transitions if we already have plenty of real steps
        if (ev.category === 'map' && ev.eventType === 'activity') continue;
        summaryParts.push({
          category: ev.category,
          label: ev.label,
          amountGzc: ev.amountGzc !== null && Number.isFinite(ev.amountGzc) ? Math.round(ev.amountGzc) : null,
          count: 1,
        });
      }

      const startPhrase = first.eventType === 'join' ? `${nickname} entró al mundo` : `${nickname} estuvo activo`;
      const middlePhrases = summaryParts.slice(0, 8).map((p) => {
        if (p.amountGzc !== null && p.amountGzc !== 0) {
          return `${p.label} (${formatGzcCompact(p.amountGzc)})`;
        }
        return p.label;
      });
      if (summaryParts.length > 8) {
        middlePhrases.push(`+${summaryParts.length - 8} pasos más`);
      }
      const endPhrase = endedByLeave ? 'se desconectó' : isLive ? 'sigue conectado' : 'terminó sesión';
      const summaryText = [startPhrase, ...middlePhrases, endPhrase].join(', ');

      const steps: PlayerActivityStep[] = grp.map((ev) => ({
        id: ev.id,
        timestamp: new Date(ev.createdAtMs).toISOString(),
        eventType: ev.eventType,
        category: ev.category,
        label: ev.label,
        detail: ev.detail,
        amountGzc: ev.amountGzc !== null && Number.isFinite(ev.amountGzc) ? Math.round(ev.amountGzc) : null,
      }));

      sessions.push({
        id: `sess-${userId}-${first.createdAtMs}-${gi}`,
        userId,
        nickname,
        startedAt: new Date(first.createdAtMs).toISOString(),
        endedAt: new Date(last.createdAtMs).toISOString(),
        isLive,
        endedByLeave,
        totalNetGzc,
        summaryText,
        summaryParts,
        steps,
      });
    }
  }

  sessions.sort((a, b) => {
    if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
    return Date.parse(b.endedAt) - Date.parse(a.endedAt);
  });

  return {
    ok: true,
    hours: params.hours,
    generatedAt: new Date().toISOString(),
    onlineNow: params.onlineNow,
    sessions: sessions.slice(0, 60),
  };
}

function getOnlinePlayersSummary(): PlayerActivityOnlinePlayer[] {
  const list: PlayerActivityOnlinePlayer[] = [];
  for (const c of liveClients.values()) {
    list.push({
      userId: c.player.userId,
      nickname: c.player.nickname || c.player.username || 'Vecino',
      activity: c.player.activity ?? null,
      roomCode: c.player.roomCode || 'global',
    });
  }
  return list;
}

function buildLiveDemoPlayerActivity(params: { userId?: number; hours: number }): PlayerActivityResponse {
  const cutoffMs = Date.now() - params.hours * 3600 * 1000;
  const mergedEvents: RawPlayerActivityEvent[] = [];

  for (const ev of recentPlayerActivity) {
    if (ev.createdAtMs < cutoffMs) continue;
    if (params.userId && ev.userId !== params.userId) continue;
    if (ev.eventType === 'activity') {
      const check = mapLiveActivityToCategoryAndLabel(ev.detail);
      if (!check) continue;
    }
    mergedEvents.push(ev);
  }

  // Merge real demo economy transactions (chests, property buys/upgrades, shop, supermarket, etc.)
  const demoTx = getDemoTransactions();
  if (!params.userId || params.userId === demoTx.userId) {
    for (const tx of demoTx.transactions) {
      const mapped = mapTxToCategoryAndLabel(tx.type, tx.description);
      if (!mapped) continue;
      const createdAtMs = new Date(tx.createdAt).getTime();
      if (!Number.isFinite(createdAtMs) || createdAtMs < cutoffMs) continue;
      mergedEvents.push({
        id: `demo-tx-${tx.id}`,
        userId: demoTx.userId,
        nickname: demoTx.nickname,
        eventType: 'tx',
        category: mapped.category,
        label: mapped.label,
        detail: tx.description?.trim() || mapped.label,
        amountGzc: Number(tx.amount ?? 0),
        createdAtMs,
      });
    }
  }

  return buildPlayerActivitySessions({
    events: mergedEvents,
    onlineNow: getOnlinePlayersSummary(),
    hours: params.hours,
  });
}

interface RoomSharkRuntime {
  x: number;
  y: number;
  yaw: number;
  chasing: boolean;
  targetUid: string | null;
  cooldownSec: number;
  patrolPhase: number;
  lastBroadcastAt: number;
}
const roomSharks = new Map<string, RoomSharkRuntime>();

function getOrInitRoomShark(roomCode: string): RoomSharkRuntime {
  let shark = roomSharks.get(roomCode);
  if (!shark) {
    shark = {
      x: SHARK_HOME_POS.x,
      y: SHARK_HOME_POS.y,
      yaw: 0,
      chasing: false,
      targetUid: null,
      cooldownSec: 0,
      patrolPhase: 0,
      lastBroadcastAt: 0,
    };
    roomSharks.set(roomCode, shark);
  }
  return shark;
}

function toSharkPayload(shark: RoomSharkRuntime): OceanSharkState {
  return {
    x: Math.round(shark.x * 10) / 10,
    y: Math.round(shark.y * 10) / 10,
    yaw: Math.round(shark.yaw * 1000) / 1000,
    chasing: shark.chasing,
    targetUid: shark.targetUid,
  };
}

function broadcastToRoom(roomCode: string, payload: Record<string, unknown>, excludeUid?: string) {
  const data = JSON.stringify(payload);
  for (const [uid, client] of liveClients.entries()) {
    if (excludeUid && uid === excludeUid) continue;
    if (client.player.roomCode === roomCode && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

function broadcastGlobal(payload: Record<string, unknown>) {
  const data = JSON.stringify(payload);
  for (const client of liveClients.values()) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

// Server-authoritative global 2-hour Day / Sunset / Night clock control
const WORLD_TIME_CONFIG_KEY = 'world_time';
let worldTimeControl: WorldTimeControlState = { ...DEFAULT_WORLD_TIME_CONTROL };

function sanitizeWorldTimeControl(raw: unknown): WorldTimeControlState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_WORLD_TIME_CONTROL };
  const obj = raw as Record<string, unknown>;
  const mode = obj.mode === 'frozen' ? 'frozen' : 'auto';
  const frozenHour =
    typeof obj.frozenHour === 'number' && Number.isFinite(obj.frozenHour)
      ? ((obj.frozenHour % 24) + 24) % 24
      : DEFAULT_WORLD_TIME_CONTROL.frozenHour;
  const speedMultiplier =
    typeof obj.speedMultiplier === 'number' &&
    Number.isFinite(obj.speedMultiplier) &&
    obj.speedMultiplier >= 0.25 &&
    obj.speedMultiplier <= 240
      ? obj.speedMultiplier
      : 1;
  const anchorRealMs =
    typeof obj.anchorRealMs === 'number' && Number.isFinite(obj.anchorRealMs)
      ? obj.anchorRealMs
      : DEFAULT_WORLD_TIME_CONTROL.anchorRealMs;
  const anchorHour =
    typeof obj.anchorHour === 'number' && Number.isFinite(obj.anchorHour)
      ? ((obj.anchorHour % 24) + 24) % 24
      : DEFAULT_WORLD_TIME_CONTROL.anchorHour;
  const updatedAtMs =
    typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
      ? obj.updatedAtMs
      : Date.now();
  return { mode, frozenHour, speedMultiplier, anchorRealMs, anchorHour, updatedAtMs };
}

async function loadWorldTimeControlFromDb() {
  try {
    const [row] = await db
      .select({ value: gameConfig.value })
      .from(gameConfig)
      .where(eq(gameConfig.key, WORLD_TIME_CONFIG_KEY))
      .limit(1);
    if (row?.value) {
      worldTimeControl = sanitizeWorldTimeControl(JSON.parse(row.value));
    }
  } catch (err) {
    console.warn('Could not load world_time config:', err);
  }
}

async function saveWorldTimeControlToDb(state: WorldTimeControlState) {
  if (!process.env['SQL_HOST']) return;
  await db
    .insert(gameConfig)
    .values({ key: WORLD_TIME_CONFIG_KEY, value: JSON.stringify(state), updatedAt: new Date() })
    .onConflictDoUpdate({
      target: gameConfig.key,
      set: { value: JSON.stringify(state), updatedAt: new Date() },
    });
}

const worldTimeActionSchema = z.object({
  action: z.enum(['set_hour', 'freeze', 'resume', 'set_speed', 'reset']),
  hour: z.number().min(0).max(24).optional(),
  speedMultiplier: z.number().min(0.25).max(240).optional(),
  keepFrozen: z.boolean().optional(),
});

async function handleWorldTimeAction(
  body: unknown,
): Promise<
  | { ok: true; worldTime: WorldTimeControlState; serverTimeMs: number }
  | { ok: false; error: string }
> {
  const parsed = worldTimeActionSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, error: 'Control de reloj inválido.' };
  }

  const nowMs = Date.now();
  const curHour = computeControlledWorldHour(worldTimeControl, nowMs);
  const { action, hour, speedMultiplier, keepFrozen } = parsed.data;
  const normHour = (h: number) => ((h % 24) + 24) % 24;

  if (action === 'reset') {
    worldTimeControl = {
      ...DEFAULT_WORLD_TIME_CONTROL,
      updatedAtMs: nowMs,
    };
  } else if (action === 'set_hour') {
    const targetHour = normHour(typeof hour === 'number' ? hour : curHour);
    const freezeNow = typeof keepFrozen === 'boolean' ? keepFrozen : worldTimeControl.mode === 'frozen';
    worldTimeControl = {
      mode: freezeNow ? 'frozen' : 'auto',
      frozenHour: targetHour,
      speedMultiplier: worldTimeControl.speedMultiplier,
      anchorRealMs: nowMs,
      anchorHour: targetHour,
      updatedAtMs: nowMs,
    };
  } else if (action === 'freeze') {
    const targetHour = normHour(typeof hour === 'number' ? hour : curHour);
    worldTimeControl = {
      mode: 'frozen',
      frozenHour: targetHour,
      speedMultiplier: worldTimeControl.speedMultiplier,
      anchorRealMs: nowMs,
      anchorHour: targetHour,
      updatedAtMs: nowMs,
    };
  } else if (action === 'resume') {
    worldTimeControl = {
      mode: 'auto',
      frozenHour: curHour,
      speedMultiplier: worldTimeControl.speedMultiplier,
      anchorRealMs: nowMs,
      anchorHour: curHour,
      updatedAtMs: nowMs,
    };
  } else if (action === 'set_speed') {
    const nextSpeed = typeof speedMultiplier === 'number' ? speedMultiplier : 1;
    worldTimeControl = {
      mode: worldTimeControl.mode,
      frozenHour: curHour,
      speedMultiplier: nextSpeed,
      anchorRealMs: nowMs,
      anchorHour: curHour,
      updatedAtMs: nowMs,
    };
  }

  await saveWorldTimeControlToDb(worldTimeControl);
  broadcastGlobal({
    type: 'worldTime:state',
    worldTime: worldTimeControl,
    serverTimeMs: nowMs,
  });
  return { ok: true, worldTime: worldTimeControl, serverTimeMs: nowMs };
}

// Server-authoritative global Weather, Storm & synchronized Lightning controller
const WORLD_WEATHER_CONFIG_KEY = 'world_weather';
let worldWeatherControl: WorldWeatherControlState = { ...DEFAULT_WORLD_WEATHER_CONTROL };
let nextAutoLightningAtMs = 0;
let lightningSeq = 1;
let pendingLightningTimer: ReturnType<typeof setTimeout> | null = null;

function sanitizeWorldWeatherControl(raw: unknown): WorldWeatherControlState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_WORLD_WEATHER_CONTROL };
  const obj = raw as Record<string, unknown>;
  const mode: WeatherMode =
    obj.mode === 'clear' || obj.mode === 'rain' || obj.mode === 'storm' ? obj.mode : 'auto';
  return {
    mode,
    nextLightningAtMs: 0,
    forceEndsAtMs:
      typeof obj.forceEndsAtMs === 'number' && Number.isFinite(obj.forceEndsAtMs)
        ? obj.forceEndsAtMs
        : 0,
    daySeedOffset:
      typeof obj.daySeedOffset === 'number' && Number.isFinite(obj.daySeedOffset)
        ? Math.floor(obj.daySeedOffset)
        : 0,
    updatedAtMs:
      typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
        ? obj.updatedAtMs
        : Date.now(),
  };
}

async function loadWorldWeatherControlFromDb() {
  try {
    const [row] = await db
      .select({ value: gameConfig.value })
      .from(gameConfig)
      .where(eq(gameConfig.key, WORLD_WEATHER_CONFIG_KEY))
      .limit(1);
    if (row?.value) {
      worldWeatherControl = sanitizeWorldWeatherControl(JSON.parse(row.value));
    }
  } catch (err) {
    console.warn('Could not load world_weather config:', err);
  }
}

async function saveWorldWeatherControlToDb(state: WorldWeatherControlState) {
  if (!process.env['SQL_HOST']) return;
  await db
    .insert(gameConfig)
    .values({
      key: WORLD_WEATHER_CONFIG_KEY,
      value: JSON.stringify({ ...state, nextLightningAtMs: 0 }),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: gameConfig.key,
      set: {
        value: JSON.stringify({ ...state, nextLightningAtMs: 0 }),
        updatedAt: new Date(),
      },
    });
}

function createAndBroadcastLightningStrike(nearBias = true): LightningStrikeEvent {
  const nowMs = Date.now();
  // Pick a dramatic strike point around Alcalá, nearby hills, or Jerez plain so bolts read clearly
  const baseSpots: [number, number][] = [
    [940, 610],
    [760, 480],
    [1180, 560],
    [540, 320],
    [1360, 790],
    [990, 290],
    [430, 860],
    [-2240, 970],
  ];
  const anchor = nearBias
    ? baseSpots[Math.floor(Math.random() * 6)]
    : baseSpots[Math.floor(Math.random() * baseSpots.length)];
  const strike: LightningStrikeEvent = {
    id: `bolt-${nowMs}-${lightningSeq++}`,
    triggeredAtMs: nowMs,
    seed: Math.floor(Math.random() * 1_000_000),
    targetX: anchor[0] + (Math.random() - 0.5) * 340,
    targetY: anchor[1] + (Math.random() - 0.5) * 280,
    intensity: 0.9 + Math.random() * 0.35,
    // Realistic close-to-mid rumble delay (140..720ms) so flash hits first, thunder booms right after!
    thunderDelayMs: Math.round(140 + Math.random() * 560),
  };
  broadcastGlobal({
    type: 'weather:lightning',
    strike,
    serverTimeMs: nowMs,
  });
  return strike;
}

function schedulePendingLightning(targetAtMs: number) {
  if (pendingLightningTimer) {
    clearTimeout(pendingLightningTimer);
    pendingLightningTimer = null;
  }
  const delayMs = Math.max(0, targetAtMs - Date.now());
  pendingLightningTimer = setTimeout(() => {
    pendingLightningTimer = null;
    if (worldWeatherControl.nextLightningAtMs <= 0) return;
    worldWeatherControl = {
      ...worldWeatherControl,
      nextLightningAtMs: 0,
      updatedAtMs: Date.now(),
    };
    createAndBroadcastLightningStrike(true);
    broadcastGlobal({
      type: 'weather:state',
      worldWeather: worldWeatherControl,
      serverTimeMs: Date.now(),
    });
  }, delayMs);
}

// Natural random lightning scheduler during active storms (auto 2h storm or forced 'storm')
setInterval(() => {
  const nowMs = Date.now();
  const gameHour = computeControlledWorldHour(worldTimeControl, nowMs);
  const gameDay = getWorldGameDayIndex(nowMs, WORLD_TIME_EPOCH_MS, WORLD_DAY_CYCLE_MS);
  const evaluated = evaluateWorldWeather(worldWeatherControl, gameDay, gameHour, nowMs);

  // Auto-expire temporary forced modes if forceEndsAtMs elapsed
  if (worldWeatherControl.forceEndsAtMs > 0 && nowMs >= worldWeatherControl.forceEndsAtMs) {
    worldWeatherControl = {
      ...worldWeatherControl,
      mode: 'auto',
      forceEndsAtMs: 0,
      updatedAtMs: nowMs,
    };
    broadcastGlobal({
      type: 'weather:state',
      worldWeather: worldWeatherControl,
      serverTimeMs: nowMs,
    });
  }

  if (evaluated.phase === 'storm' && liveClients.size > 0) {
    if (nextAutoLightningAtMs <= 0) {
      nextAutoLightningAtMs = nowMs + (6000 + Math.random() * 12000);
    } else if (nowMs >= nextAutoLightningAtMs) {
      nextAutoLightningAtMs = nowMs + (9000 + Math.random() * 16000);
      createAndBroadcastLightningStrike(false);
    }
  } else {
    nextAutoLightningAtMs = 0;
  }
}, 1000);

const worldWeatherActionSchema = z.object({
  action: z.enum(['set_mode', 'lightning_5s', 'toggle_rain_day']),
  mode: z.enum(['auto', 'clear', 'rain', 'storm']).optional(),
});

async function handleWorldWeatherAction(
  body: unknown,
): Promise<
  | { ok: true; worldWeather: WorldWeatherControlState; serverTimeMs: number }
  | { ok: false; error: string }
> {
  const parsed = worldWeatherActionSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, error: 'Control de clima inválido.' };
  }
  const nowMs = Date.now();
  const { action, mode } = parsed.data;

  if (action === 'set_mode') {
    const nextMode: WeatherMode = mode ?? 'auto';
    worldWeatherControl = {
      ...worldWeatherControl,
      mode: nextMode,
      forceEndsAtMs: 0,
      updatedAtMs: nowMs,
    };
    if (nextMode === 'storm') {
      // Trigger first dramatic bolt soon after storm starts
      nextAutoLightningAtMs = nowMs + 3500;
    } else {
      nextAutoLightningAtMs = 0;
    }
    await saveWorldWeatherControlToDb(worldWeatherControl);
  } else if (action === 'lightning_5s') {
    const strikeAtMs = nowMs + 5000;
    worldWeatherControl = {
      ...worldWeatherControl,
      nextLightningAtMs: strikeAtMs,
      updatedAtMs: nowMs,
    };
    schedulePendingLightning(strikeAtMs);
  } else if (action === 'toggle_rain_day') {
    worldWeatherControl = {
      ...worldWeatherControl,
      daySeedOffset: (worldWeatherControl.daySeedOffset + 1) % 2,
      updatedAtMs: nowMs,
    };
    await saveWorldWeatherControlToDb(worldWeatherControl);
  }

  broadcastGlobal({
    type: 'weather:state',
    worldWeather: worldWeatherControl,
    serverTimeMs: nowMs,
  });
  return { ok: true, worldWeather: worldWeatherControl, serverTimeMs: nowMs };
}

// Active Mundo Saltarín 2-player co-op rooms, ready votes & recent co-op authorizations
const coopRooms = new Map<string, PlatformerCoopRoomInfo>();
const coopReadyVotes = new Map<
  string,
  { hostLevelId: number | null; guestLevelId: number | null }
>();
const recentCoopAuth = new Map<string, number>(); // key: `${uid}:${levelId}` -> expiresAt

function getCoopRoomsList(): PlatformerCoopRoomInfo[] {
  return [...coopRooms.values()].sort((a, b) => b.createdAt - a.createdAt);
}

function broadcastCoopRooms() {
  broadcastGlobal({ type: 'coop:rooms', rooms: getCoopRoomsList() });
}

function sendToUid(uid: string, payload: Record<string, unknown>) {
  const client = liveClients.get(uid);
  if (client && client.ws.readyState === WebSocket.OPEN) {
    client.ws.send(JSON.stringify(payload));
  }
}

function cleanupPlayerCoopRooms(uid: string) {
  let changed = false;
  for (const [roomId, room] of coopRooms.entries()) {
    if (room.hostUid === uid || room.guestUid === uid) {
      const otherUid = room.hostUid === uid ? room.guestUid : room.hostUid;
      const leaverName = room.hostUid === uid ? room.hostName : room.guestName ?? 'Compañero';
      coopRooms.delete(roomId);
      coopReadyVotes.delete(roomId);
      changed = true;
      if (otherUid) {
        sendToUid(otherUid, {
          type: 'coop:partner-left',
          roomId,
          partnerName: leaverName,
        });
      }
    }
  }
  if (changed) {
    broadcastCoopRooms();
  }
}

// Active shared players inside "Mina de la Sierra" 3D excavation cave
const minePlayers = new Map<string, MineRemotePlayer>();
const lastMineBreakByUid = new Map<string, number>();

function broadcastMine(payload: Record<string, unknown>, excludeUid?: string) {
  const data = JSON.stringify(payload);
  for (const [uid, client] of liveClients.entries()) {
    if (excludeUid && uid === excludeUid) continue;
    if (minePlayers.has(uid) && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

// Active shared players inside Centro Comercial Área Sur (Jerez)
const areaSurPlayers = new Map<string, AreaSurRemotePlayer>();
const AREA_SUR_ALLOWED_OUTFITS = new Set(['default', 'traje', 'streetwear', 'gabardina', 'chaleco', 'chandal']);
const AREA_SUR_ALLOWED_ACTIVITIES = new Set(['walk', 'idle', 'escalator', 'elevator', 'bowling', 'cinema', 'shop']);

function broadcastAreaSur(payload: Record<string, unknown>, excludeUid?: string) {
  const data = JSON.stringify(payload);
  for (const [uid, client] of liveClients.entries()) {
    if (excludeUid && uid === excludeUid) continue;
    if (areaSurPlayers.has(uid) && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

// Active multiplayer anglers inside Lago del Pinar (non-overlapping boats)
const fishingLakePlayers = new Map<string, FishingLakeRemotePlayer>();
const ALLOWED_FISHING_PHASES = new Set<LakeFishingPhase>([
  'idle',
  'charging',
  'flying',
  'waiting',
  'bite',
  'reeling',
  'caught',
  'escaped',
]);

function allocateFishingSlot(): number {
  const used = new Set<number>();
  for (const fp of fishingLakePlayers.values()) {
    used.add(fp.slotIndex);
  }
  let idx = 0;
  while (used.has(idx)) idx++;
  return idx;
}

function broadcastFishingLake(payload: Record<string, unknown>, excludeUid?: string) {
  const data = JSON.stringify(payload);
  for (const [uid, client] of liveClients.entries()) {
    if (excludeUid && uid === excludeUid) continue;
    if (fishingLakePlayers.has(uid) && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

// Active multiplayer players (owners + guests) inside Safehouse 3D interiors
const safehousePlayers = new Map<string, SafehouseRemotePlayer>();
const SAFEHOUSE_ALLOWED_ROOMS = new Set([
  'living',
  'grow',
  'vault',
  'garage',
  'lounge',
  'studio',
  'kitchen',
  'bathroom',
  'gym',
  'cinema',
]);

function broadcastSafehouse(ownerUserId: number, payload: Record<string, unknown>, excludeUid?: string) {
  const data = JSON.stringify(payload);
  for (const [uid, client] of liveClients.entries()) {
    if (excludeUid && uid === excludeUid) continue;
    const sp = safehousePlayers.get(uid);
    if (sp && sp.ownerUserId === ownerUserId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

// Server-authoritative 4-player Carrera Online multiplayer rooms
interface RaceRoomServer {
  roomId: string;
  hostUid: string;
  hostName: string;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  trafficSeed: number;
  startAtMs: number;
  createdAtMs: number;
  initialPlayerCount: number;
  members: Map<string, RaceRoomMember>;
}

const raceRooms = new Map<string, RaceRoomServer>();

function serializeRaceRoom(room: RaceRoomServer): RaceRoomSnapshot {
  const members = [...room.members.values()].sort((a, b) => a.slotIndex - b.slotIndex);
  return {
    roomId: room.roomId,
    hostUid: room.hostUid,
    hostName: room.hostName,
    status: room.status,
    maxPlayers: RACE_MAX_PLAYERS,
    trafficSeed: room.trafficSeed,
    startAtMs: room.startAtMs,
    createdAtMs: room.createdAtMs,
    members,
  };
}

function broadcastRaceRoom(room: RaceRoomServer, payload: Record<string, unknown>, excludeUid?: string) {
  const data = JSON.stringify(payload);
  for (const uid of room.members.keys()) {
    if (excludeUid && uid === excludeUid) continue;
    const client = liveClients.get(uid);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

function broadcastRaceGlobal(payload: Record<string, unknown>) {
  const data = JSON.stringify(payload);
  for (const [uid, client] of liveClients.entries()) {
    if (uid === DEMO_UID) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

function listOpenRaceRooms(): RaceRoomSnapshot[] {
  const cutoff = Date.now() - 30 * 60 * 1000;
  const out: RaceRoomSnapshot[] = [];
  for (const [id, room] of raceRooms.entries()) {
    if (room.members.size === 0 || room.createdAtMs < cutoff) {
      raceRooms.delete(id);
      continue;
    }
    if (room.status === 'lobby' && room.members.size < RACE_MAX_PLAYERS) {
      out.push(serializeRaceRoom(room));
    }
  }
  return out.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function allocateRaceSlot(room: RaceRoomServer): number {
  const used = new Set<number>();
  for (const m of room.members.values()) used.add(m.slotIndex);
  for (let i = 0; i < RACE_MAX_PLAYERS; i++) {
    if (!used.has(i)) return i;
  }
  return 0;
}

function cleanupPlayerRaceRooms(uid: string) {
  for (const [id, room] of raceRooms.entries()) {
    const departed = room.members.get(uid);
    if (!departed) continue;
    room.members.delete(uid);
    if (room.members.size === 0) {
      raceRooms.delete(id);
      broadcastRaceGlobal({ type: 'race:room_closed', roomId: id });
      continue;
    }
    if (room.status === 'countdown' || room.status === 'racing') {
      // Immediately notify spectators & remaining racers that this driver left/crashed
      broadcastRaceRoom(room, {
        type: 'race:player_updated',
        roomId: id,
        member: {
          ...departed,
          crashed: true,
          speedKmh: 0,
          isBraking: true,
        },
        disconnected: true,
      });
    }
    if (room.hostUid === uid) {
      const nextHost = [...room.members.values()].sort((a, b) => a.slotIndex - b.slotIndex)[0];
      if (nextHost) {
        room.hostUid = nextHost.uid;
        room.hostName = nextHost.nickname;
        nextHost.ready = true;
      }
    }
    const snap = serializeRaceRoom(room);
    broadcastRaceRoom(room, { type: 'race:room_updated', room: snap });
    broadcastRaceGlobal({ type: 'race:rooms_updated', rooms: listOpenRaceRooms() });
  }
}

function parseOwnedPickaxes(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      const set = new Set<string>(['madera']);
      for (const s of arr) {
        if (typeof s === 'string' && MINE_PICKAXES_BY_SLUG.has(s as MinePickaxeSlug)) {
          set.add(s);
        }
      }
      return [...set];
    }
  } catch {
    // ignore malformed json
  }
  return ['madera'];
}

function parseOresJson(raw: string): Record<string, number> {
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (
          typeof v === 'number' &&
          Number.isFinite(v) &&
          v > 0 &&
          MINE_ORES_BY_TYPE.has(k as MineOreType)
        ) {
          out[k] = Math.floor(v);
        }
      }
      return out;
    }
  } catch {
    // ignore malformed json
  }
  return {};
}

function parsePickaxeUsesJson(raw: string | null | undefined, owned: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  let parsed: Record<string, unknown> = {};
  if (raw) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        parsed = obj as Record<string, unknown>;
      }
    } catch {
      parsed = {};
    }
  }
  for (const slug of owned) {
    const def = MINE_PICKAXES_BY_SLUG.get(slug as MinePickaxeSlug);
    if (!def) continue;
    const val = parsed[slug];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      out[slug] = Math.min(def.maxUses, Math.floor(val));
    } else {
      out[slug] = def.maxUses;
    }
  }
  return out;
}

function toMinePlayerStateInfo(row: {
  equippedPickaxe: string;
  ownedPickaxesJson: string;
  pickaxeUsesJson?: string | null;
  oresJson: string;
  totalBlocksMined: number;
}): MinePlayerStateInfo {
  const owned = parseOwnedPickaxes(row.ownedPickaxesJson);
  const equipped = owned.includes(row.equippedPickaxe) ? row.equippedPickaxe : 'madera';
  return {
    equippedPickaxe: equipped,
    ownedPickaxes: owned,
    pickaxeUses: parsePickaxeUsesJson(row.pickaxeUsesJson, owned),
    ores: parseOresJson(row.oresJson),
    totalBlocksMined: Math.max(0, row.totalBlocksMined ?? 0),
  };
}

async function getOrCreateMiningState(
  userId: number,
  client: Pick<typeof db, 'select' | 'insert'> = db,
) {
  const [existing] = await client
    .select()
    .from(playerMiningState)
    .where(eq(playerMiningState.userId, userId))
    .limit(1);
  if (existing) return existing;
  await client.insert(playerMiningState).values({ userId }).onConflictDoNothing();
  const [created] = await client
    .select()
    .from(playerMiningState)
    .where(eq(playerMiningState.userId, userId))
    .limit(1);
  return created!;
}

async function getMineSoldToday(
  userId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await client
    .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'mine_sale'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

async function getFishInventoryValue(
  userId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<number> {
  const [row] = await client
    .select({ total: sql<number>`coalesce(sum(${playerFish.totalValueGzc}), 0)::bigint` })
    .from(playerFish)
    .where(and(eq(playerFish.userId, userId), gt(playerFish.quantity, 0)));
  return Math.max(0, Number(row?.total ?? 0));
}

async function getHuntInventoryValue(
  userId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<number> {
  const [row] = await client
    .select({ total: sql<number>`coalesce(sum(${playerHunt.totalValueGzc}), 0)::bigint` })
    .from(playerHunt)
    .where(and(eq(playerHunt.userId, userId), gt(playerHunt.quantity, 0)));
  return Math.max(0, Number(row?.total ?? 0));
}

async function getPollenInventoryMinValue(
  userId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<number> {
  const [row] = await client
    .select({ pollenGrams: profiles.pollenGrams })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  return Math.max(0, Number(row?.pollenGrams ?? 0)) * POLLEN_MIN_SELL_PRICE;
}

async function getMineWeeklyRanking(
  currentUserId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<MineWeeklyRankingResponse> {
  const { start, nextReset, weekKey } = getWeeklyResetWindow();
  const totalExpr = sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint`;
  const countExpr = sql<number>`count(*)::int`;

  const rows = await client
    .select({
      userId: transactions.userId,
      nickname: profiles.nickname,
      totalSoldGzc: totalExpr,
      salesCount: countExpr,
    })
    .from(transactions)
    .leftJoin(profiles, eq(profiles.userId, transactions.userId))
    .where(and(eq(transactions.type, 'mine_sale'), gte(transactions.createdAt, start)))
    .groupBy(transactions.userId, profiles.nickname)
    .orderBy(desc(totalExpr), desc(countExpr), asc(profiles.nickname))
    .limit(50);

  const entries: MineWeeklyRankingEntry[] = rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row.userId,
    nickname: row.nickname?.trim() || 'Minero',
    totalSoldGzc: Math.max(0, Number(row.totalSoldGzc ?? 0)),
    salesCount: Math.max(0, Number(row.salesCount ?? 0)),
    isCurrentUser: row.userId === currentUserId,
  }));

  let myEntry: MineWeeklyRankingEntry | null = entries.find((e) => e.isCurrentUser) ?? null;
  if (!myEntry) {
    const [myAgg] = await client
      .select({
        userId: transactions.userId,
        nickname: profiles.nickname,
        totalSoldGzc: totalExpr,
        salesCount: countExpr,
      })
      .from(transactions)
      .leftJoin(profiles, eq(profiles.userId, transactions.userId))
      .where(
        and(
          eq(transactions.userId, currentUserId),
          eq(transactions.type, 'mine_sale'),
          gte(transactions.createdAt, start),
        ),
      )
      .groupBy(transactions.userId, profiles.nickname);

    const myTotal = Math.max(0, Number(myAgg?.totalSoldGzc ?? 0));
    if (myAgg && myTotal > 0) {
      const [higherRow] = await client
        .select({
          higherCount: sql<number>`count(*)::int`,
        })
        .from(
          sql`(
            select ${transactions.userId} as uid, coalesce(sum(${transactions.amount}), 0)::bigint as total
            from ${transactions}
            where ${transactions.type} = 'mine_sale' and ${transactions.createdAt} >= ${start}
            group by ${transactions.userId}
            having coalesce(sum(${transactions.amount}), 0)::bigint > ${myTotal}
          ) as ranked_miners`,
        );
      myEntry = {
        rank: Number(higherRow?.higherCount ?? 0) + 1,
        userId: currentUserId,
        nickname: myAgg.nickname?.trim() || 'Minero',
        totalSoldGzc: myTotal,
        salesCount: Math.max(0, Number(myAgg.salesCount ?? 0)),
        isCurrentUser: true,
      };
    }
  }

  return {
    weekKey,
    weekStartIso: start.toISOString(),
    nextResetIso: nextReset.toISOString(),
    entries,
    myEntry,
  };
}

const DEMO_ROOM_CODE = 'demo-isolated';
const PREVIEW_HOST_REGEX = /^ais-dev-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app$/;
const PUBLISHED_PRE_HOST_REGEX = /^ais-pre-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app$/;

function extractCleanHostname(raw: string | string[] | undefined): string | null {
  if (!raw) return null;
  const first = (Array.isArray(raw) ? raw[0] : raw).split(',')[0]?.trim().toLowerCase() ?? '';
  if (!first) return null;
  try {
    if (first.includes('://')) {
      return new URL(first).hostname.toLowerCase();
    }
    return new URL(`http://${first}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isLocalhostName(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function isPreviewDemoAllowedForRequest(req: {
  headers: Record<string, string | string[] | undefined>;
}): boolean {
  const appUrlHost = extractCleanHostname(process.env['APP_URL']);
  if (appUrlHost && PUBLISHED_PRE_HOST_REGEX.test(appUrlHost)) {
    return false;
  }
  if (appUrlHost && !PREVIEW_HOST_REGEX.test(appUrlHost) && !isLocalhostName(appUrlHost)) {
    return false;
  }

  const host = extractCleanHostname(req.headers['host']);
  const fwdHost = extractCleanHostname(req.headers['x-forwarded-host']);
  const originHost = extractCleanHostname(req.headers['origin']);

  const hosts = [host, fwdHost, originHost].filter((h): h is string => Boolean(h));
  for (const h of hosts) {
    if (PUBLISHED_PRE_HOST_REGEX.test(h)) return false;
    if (!PREVIEW_HOST_REGEX.test(h) && !isLocalhostName(h)) return false;
  }

  if (hosts.some((h) => PREVIEW_HOST_REGEX.test(h))) {
    return true;
  }

  // If running strictly on the AI Studio preview container (APP_URL=ais-dev-*.run.app)
  // and reverse-proxied from localhost without X-Forwarded-Host, allow demo.
  if (appUrlHost && PREVIEW_HOST_REGEX.test(appUrlHost)) {
    return true;
  }

  return isDevDemoMode;
}

const previewDemoRouter = createDevDemoRouter({
  getWorldTime: () => worldTimeControl,
  applyWorldTimeAction: async (payload) => {
    if (isDevDemoMode) {
      return handleWorldTimeAction(payload);
    }
    return {
      ok: false,
      error: 'El modo demo no modifica el reloj global de los jugadores reales.',
    };
  },
  getWorldWeather: () => worldWeatherControl,
  applyWorldWeatherAction: async (payload) => {
    if (isDevDemoMode) {
      return handleWorldWeatherAction(payload);
    }
    return {
      ok: false,
      error: 'El modo demo no modifica el clima global de los jugadores reales.',
    };
  },
  getPlayerActivity: (params) => {
    if (isDevDemoMode) {
      return buildLiveDemoPlayerActivity(params);
    }
    return {
      ok: true,
      hours: params.hours,
      generatedAt: new Date().toISOString(),
      onlineNow: [
        {
          userId: 1,
          nickname: getDemoOnlinePlayer().nickname,
          activity: 'Modo demo aislado',
          roomCode: DEMO_ROOM_CODE,
        },
      ],
      sessions: [],
    };
  },
});

if (isDevDemoMode) {
  console.warn('[AI Studio] SQL_HOST not set in dev — local demo mode enabled.');
}

// Health endpoint
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    databaseConfigured: Boolean(process.env['SQL_HOST']),
    demoMode: isPreviewDemoAllowedForRequest(req),
  });
});

app.use('/api', (req, res, next) => {
  const authHeader = req.headers.authorization;
  const isDemoBearer =
    typeof authHeader === 'string' && authHeader.trim() === `Bearer ${DEMO_TOKEN}`;

  if (isDemoBearer) {
    if (!isPreviewDemoAllowedForRequest(req)) {
      res.status(403).json({
        error: 'El modo demo solo está disponible en la URL de pruebas.',
      });
      return;
    }
    previewDemoRouter(req, res, next);
    return;
  }

  if (isDevDemoMode) {
    previewDemoRouter(req, res, next);
    return;
  }

  if (!process.env['SQL_HOST']) {
    res.status(503).json({
      error:
        'Base de datos PostgreSQL no conectada. Provisiona Cloud SQL desde el menú de integraciones para jugar y guardar progreso.',
    });
    return;
  }
  next();
});

// Middleware to ensure DB account exists and is not suspended
async function loadAccount(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
  const user = await getOrCreateUserAccount(uid, email, name);
  if (user.isSuspended) {
    const err = new Error('Tu cuenta está temporalmente suspendida.');
    (err as Error & { status?: number }).status = 403;
    throw err;
  }
  return user;
}

function handleError(res: express.Response, error: unknown, fallback = 'Error interno del servidor') {
  console.error(fallback, error);
  const status =
    error instanceof Error && 'status' in error && typeof (error as { status?: number }).status === 'number'
      ? (error as { status: number }).status
      : 500;
  const message = error instanceof Error ? error.message : fallback;
  res.status(status).json({ error: message });
}

// 1. Bootstrap full authenticated player state
app.post('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const state = await getBootstrapState(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : undefined,
    );
    res.json(state);
  } catch (error) {
    handleError(res, error, 'Error cargando Alcalá');
  }
});

// 2. Profile customization & onboarding
const profileSchema = z.object({
  username: z.string().trim().min(2).max(22).optional(),
  nickname: z.string().trim().min(2).max(22).optional(),
  avatarStyle: z.enum(['vecino', 'alcalde', 'explorador', 'feria', 'estratega']).optional(),
  shirtColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  hatStyle: z.string().trim().min(1).max(32).optional(),
  accessory: z.string().trim().min(1).max(32).optional(),
  favoriteColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  clanId: z.number().int().positive().nullable().optional(),
  onboardingDone: z.boolean().optional(),
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de perfil inválidos.' });
      return;
    }
    const user = await loadAccount(req);
    const data = parsed.data;
    const updateSet: Record<string, unknown> = { lastSeenAt: new Date() };
    if (data.username !== undefined) updateSet.username = data.username;
    if (data.nickname !== undefined) updateSet.nickname = data.nickname;
    if (data.avatarStyle !== undefined) updateSet.avatarStyle = data.avatarStyle;
    if (data.shirtColor !== undefined) updateSet.shirtColor = data.shirtColor;
    if (data.hatStyle !== undefined) updateSet.hatStyle = data.hatStyle;
    if (data.accessory !== undefined) updateSet.accessory = data.accessory;
    if (data.favoriteColor !== undefined) updateSet.favoriteColor = data.favoriteColor;
    if (data.onboardingDone !== undefined) updateSet.onboardingDone = data.onboardingDone;

    if (data.clanId !== undefined) {
      await ensureClanMembershipTable();
      const [currentProfile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .limit(1);

      if (currentProfile?.clanId !== null && currentProfile?.clanId !== undefined) {
        if (data.clanId !== currentProfile.clanId) {
          res.status(403).json({
            error: `Ya perteneces a un clan. Para cambiar, primero sal de tu clan pagando ${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC.`,
          });
          return;
        }
      } else if (data.clanId !== null) {
        const targetClanId = data.clanId;
        await db.transaction(async (tx) => {
          const [lockedProfile] = await tx
            .select()
            .from(profiles)
            .where(eq(profiles.userId, user.id))
            .for('update')
            .limit(1);
          if (lockedProfile?.clanId !== null && lockedProfile?.clanId !== undefined) {
            if (targetClanId !== lockedProfile.clanId) {
              throw Object.assign(
                new Error(`Ya perteneces a un clan. Primero sal pagando ${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC.`),
                { status: 403 },
              );
            }
            await tx.update(profiles).set(updateSet).where(eq(profiles.userId, user.id));
            return;
          }
          const [clanRow] = await tx
            .select()
            .from(clans)
            .where(eq(clans.id, targetClanId))
            .for('update')
            .limit(1);
          if (!clanRow) {
            throw Object.assign(new Error('Clan no encontrado.'), { status: 404 });
          }
          const updated = await tx
            .update(profiles)
            .set({ ...updateSet, clanId: clanRow.id })
            .where(and(eq(profiles.userId, user.id), isNull(profiles.clanId)))
            .returning({ userId: profiles.userId });
          if (updated.length === 0) {
            throw Object.assign(
              new Error(`Ya perteneces a un clan. Primero sal pagando ${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC.`),
              { status: 403 },
            );
          }
          await tx
            .insert(playerClanMemberships)
            .values({
              userId: user.id,
              clanId: clanRow.id,
              joinedInvestedBaseline: clanRow.xp,
              totalContributed: 0,
              joinedAt: new Date(),
            })
            .onConflictDoNothing({ target: playerClanMemberships.userId });
        });
        const state = await getBootstrapState(user.uid, user.email);
        res.json(state);
        return;
      }
    }

    await db.update(profiles).set(updateSet).where(eq(profiles.userId, user.id));
    const state = await getBootstrapState(user.uid, user.email);
    res.json(state);
  } catch (error) {
    handleError(res, error, 'No se pudo actualizar el personaje.');
  }
});

// 3. Collect passive income (properties + passive items)
app.post('/api/wallet/collect-income', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const allClans = await fetchEnrichedClans();
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
    const userClan = allClans.find((c) => c.id === profile?.clanId) ?? null;
    const preview = await computeWalletInfo(user.id, userClan);

    if (preview.pendingIncome <= 0) {
      res.status(400).json({
        error: 'Aún no tienes GazulCoins pasivos acumulados para recoger. Espera un poco o compra un negocio u objeto pasivo.',
      });
      return;
    }

    const collected = preview.pendingIncome;
    await db.transaction(async (tx) => {
      const [w] = await tx.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
      if (!w) throw new Error('Cartera no encontrada.');
      const nextBalance = w.balance + collected;
      await tx
        .update(wallets)
        .set({
          balance: nextBalance,
          totalEarned: w.totalEarned + collected,
          lastIncomeCollectedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id));

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'passive_income',
        amount: collected,
        balanceAfter: nextBalance,
        description: `Renta pasiva cobrada (${preview.propertiesIncomePerHour} GZC/h negocios · ${preview.passiveItemsIncomePerHour} GZC/h objetos${preview.clanPassiveIncomePerHour > 0 ? ` · ${preview.clanPassiveIncomePerHour} GZC/h clan` : ''}${preview.churchIncomePerHour > 0 ? ` · ${preview.churchIncomePerHour} GZC/h parroquia` : ''})`,
      });
    });

    await advanceMissionProgress(user.id, 'collect_income', 1);
    await advanceMissionProgress(user.id, 'earn_gzc', collected);
    await addXpAndPrestige(user.id, Math.max(5, Math.floor(collected / 12)), 2);

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ collected, state });
  } catch (error) {
    handleError(res, error, 'No se pudo recoger la renta pasiva.');
  }
});

// 4. Daily login reward
app.post('/api/wallet/daily-reward', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const cfg = await getGameConfig();
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
    if (!profile) {
      res.status(404).json({ error: 'Perfil no encontrado.' });
      return;
    }

    const { start: dailyStart } = getDailyResetWindow();
    if (
      profile.lastDailyClaimAt &&
      profile.lastDailyClaimAt.getTime() >= dailyStart.getTime()
    ) {
      res.status(400).json({ error: 'Ya cobraste tu recompensa diaria de hoy. Vuelve a las 10:00 h.' });
      return;
    }

    const reward = Math.round(cfg.dailyRewardBase + profile.level * 25);

    await db.transaction(async (tx) => {
      const [w] = await tx.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
      if (!w) throw new Error('Cartera no encontrada.');
      const nextBalance = w.balance + reward;
      await tx
        .update(wallets)
        .set({
          balance: nextBalance,
          totalEarned: w.totalEarned + reward,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id));
      await tx
        .update(profiles)
        .set({ lastDailyClaimAt: new Date() })
        .where(eq(profiles.userId, user.id));
      await tx.insert(transactions).values({
        userId: user.id,
        type: 'daily',
        amount: reward,
        balanceAfter: nextBalance,
        description: `Recompensa diaria de Alcalá (+${reward} GZC)`,
      });
    });

    await addXpAndPrestige(user.id, 30, 15);
    await advanceMissionProgress(user.id, 'earn_gzc', reward);
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ reward, state });
  } catch (error) {
    handleError(res, error, 'Error reclamando recompensa diaria.');
  }
});

// 4b. Walking passive reward (strictly capped server-side at 1 GZC/second, with daily reset cap)
const walkIncomeSchema = z.object({
  seconds: z.number().int().min(1).max(12),
});

async function getWalkIncomeToday(
  userId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await client
    .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'walk_income'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

app.post('/api/wallet/walk-income', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = walkIncomeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Tiempo de paseo inválido.' });
      return;
    }

    const user = await loadAccount(req);
    const now = new Date();

    const result = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .limit(1);
      if (!profile) {
        throw Object.assign(new Error('Perfil no encontrado.'), { status: 404 });
      }

      const elapsedSec = profile.lastWalkRewardAt
        ? Math.floor((now.getTime() - profile.lastWalkRewardAt.getTime()) / 1000)
        : parsed.data.seconds;

      // Allow small 1s network jitter grace while enforcing strictly ~1 GZC/sec
      const maxAllowed = Math.max(0, Math.min(12, elapsedSec + 1));
      const requested = Math.min(parsed.data.seconds, maxAllowed);

      const walkToday = await getWalkIncomeToday(user.id, tx);
      const remainingCap = Math.max(0, WALK_DAILY_GZC_CAP - walkToday);
      const earned = Math.min(requested, remainingCap);

      if (earned <= 0) {
        const [wNow] = await tx.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
        return {
          earned: 0,
          balance: wNow?.balance ?? 0,
          dailyCap: WALK_DAILY_GZC_CAP,
          remainingToday: remainingCap,
          dailyCapReached: remainingCap <= 0,
        };
      }

      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${earned}`,
          totalEarned: sql`${wallets.totalEarned} + ${earned}`,
          updatedAt: now,
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      await tx
        .update(profiles)
        .set({ lastWalkRewardAt: now, lastSeenAt: now })
        .where(eq(profiles.userId, user.id));

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'walk_income',
        amount: earned,
        balanceAfter: updatedWallet.balance,
        description: `Paseo por Alcalá (+${earned} GZC)`,
      });

      return {
        earned,
        balance: updatedWallet?.balance ?? 0,
        dailyCap: WALK_DAILY_GZC_CAP,
        remainingToday: Math.max(0, remainingCap - earned),
        dailyCapReached: false,
      };
    });

    if (result.earned > 0) {
      await advanceMissionProgress(user.id, 'earn_gzc', result.earned);
    }

    res.json(result);
  } catch (error) {
    handleError(res, error, 'Error acreditando GazulCoins de paseo.');
  }
});

// 4c. Open random chest (CS-style weighted probability, 24h respawn at a NEW random location)
app.post('/api/chests/:id/open', requireAuth, async (req: AuthRequest, res) => {
  try {
    const chestId = Number(req.params.id);
    if (!Number.isInteger(chestId) || chestId <= 0) {
      res.status(400).json({ error: 'Cofre inválido.' });
      return;
    }

    const user = await loadAccount(req);
    const now = new Date();

    const outcome = await db.transaction(async (tx) => {
      const [chest] = await tx
        .select()
        .from(playerChests)
        .where(and(eq(playerChests.id, chestId), eq(playerChests.userId, user.id)))
        .limit(1);

      if (!chest) {
        throw Object.assign(new Error('Cofre no encontrado.'), { status: 404 });
      }
      const isHourly = isHourlyChestSlot(chest.slotIndex);
      const { start: dailyStart, nextReset: nextDailyReset } = getDailyResetWindow(now);
      const respawnAt = isHourly
        ? new Date(now.getTime() + HOURLY_CHEST_RESPAWN_HOURS * 60 * 60 * 1000)
        : nextDailyReset;

      const stillOnCooldown = isHourly
        ? Boolean(chest.respawnAt && chest.respawnAt.getTime() > now.getTime())
        : Boolean(
            chest.openedAt &&
              chest.openedAt.getTime() >= dailyStart.getTime() &&
              chest.respawnAt &&
              chest.respawnAt.getTime() > now.getTime(),
          );

      if (stillOnCooldown) {
        throw Object.assign(
          new Error(
            isHourly
              ? 'Este cofre horario ya fue abierto. Reaparecerá en otro sitio en 1 hora.'
              : 'Este cofre ya fue abierto hoy. Reaparecerá mañana a las 10:00 h.',
          ),
          { status: 400 },
        );
      }

      const otherChests = await tx
        .select()
        .from(playerChests)
        .where(eq(playerChests.userId, user.id));
      const usedCoords = new Set(
        otherChests.filter((c) => c.id !== chest.id).map((c) => `${c.mapX},${c.mapY}`),
      );
      const nextSpot = pickRandomChestSpot(usedCoords);
      const tier = rollChestLoot();

      await tx
        .update(playerChests)
        .set({
          mapX: nextSpot.x,
          mapY: nextSpot.y,
          zone: nextSpot.zone,
          lastReward: tier.amount,
          lastRarity: tier.rarity,
          openedAt: now,
          respawnAt,
        })
        .where(eq(playerChests.id, chest.id));

      let finalBalance = 0;
      const [w] = await tx.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
      if (!w) throw Object.assign(new Error('Cartera no encontrada.'), { status: 404 });

      if (tier.amount > 0) {
        const [updatedW] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${tier.amount}`,
            totalEarned: sql`${wallets.totalEarned} + ${tier.amount}`,
            updatedAt: now,
          })
          .where(eq(wallets.userId, user.id))
          .returning();
        finalBalance = updatedW.balance;

        await tx.insert(transactions).values({
          userId: user.id,
          type: 'chest_reward',
          amount: tier.amount,
          balanceAfter: finalBalance,
          description:
            tier.rarity === 'mitico'
              ? `¡Premio Mítico Dorado en cofre! (+${tier.amount} GZC)`
              : `Cofre abierto (${tier.label}): +${tier.amount} GZC`,
          refId: `chest-${chest.slotIndex}`,
        });
      } else {
        finalBalance = w.balance;
      }

      return { tier, nextSpot, respawnAt: respawnAt.toISOString(), finalBalance };
    });

    if (outcome.tier.amount > 0) {
      await advanceMissionProgress(user.id, 'earn_gzc', outcome.tier.amount);
    }
    await addXpAndPrestige(
      user.id,
      outcome.tier.rarity === 'mitico' ? 120 : 12,
      outcome.tier.rarity === 'mitico' ? 180 : outcome.tier.amount >= 2000 ? 30 : 5,
    );

    if (outcome.tier.rarity === 'mitico') {
      const [prof] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
      broadcastGlobal({
        type: 'world:event',
        text: `¡BRUTAL! ${prof?.nickname ?? 'Un vecino'} ha sacado el Premio Mítico Dorado (+${outcome.tier.amount.toLocaleString('es-ES')} GZC) en un cofre de Alcalá!`,
      });
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({
      reward: outcome.tier.amount,
      tier: outcome.tier,
      respawnAt: outcome.respawnAt,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo abrir el cofre.');
  }
});

// 4d. Open daily Clan Cosmetics Chest (1 per player, resets daily at 10:00 Europe/Madrid)
app.post('/api/clan-chest/open', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const now = new Date();
    const { start: dailyStart, nextReset: nextDailyReset } = getDailyResetWindow(now);
    const respawnAt = nextDailyReset;

    const outcome = await db.transaction(async (tx) => {
      const [chest] = await tx
        .select()
        .from(playerClanChest)
        .where(eq(playerClanChest.userId, user.id))
        .limit(1);

      if (!chest) {
        throw Object.assign(new Error('Cofre de clanes no encontrado.'), { status: 404 });
      }
      const stillOnCooldown = Boolean(
        chest.openedAt &&
          chest.openedAt.getTime() >= dailyStart.getTime() &&
          chest.respawnAt &&
          chest.respawnAt.getTime() > now.getTime(),
      );
      if (stillOnCooldown) {
        throw Object.assign(
          new Error('Ya abriste el Cofre de Clanes hoy. Vuelve mañana a las 10:00 h.'),
          { status: 400 },
        );
      }

      const coinChests = await tx
        .select()
        .from(playerChests)
        .where(eq(playerChests.userId, user.id));
      const usedCoords = new Set(coinChests.map((c) => `${c.mapX},${c.mapY}`));
      const nextSpot = pickRandomChestSpot(usedCoords);
      const item = rollClanCosmetic();

      await tx
        .update(playerClanChest)
        .set({
          mapX: nextSpot.x,
          mapY: nextSpot.y,
          zone: nextSpot.zone,
          lastItemSlug: item.slug,
          openedAt: now,
          respawnAt,
        })
        .where(eq(playerClanChest.id, chest.id));

      const [existing] = await tx
        .select()
        .from(playerClanCosmetics)
        .where(
          and(
            eq(playerClanCosmetics.userId, user.id),
            eq(playerClanCosmetics.itemSlug, item.slug),
          ),
        )
        .limit(1);

      if (existing) {
        await tx
          .update(playerClanCosmetics)
          .set({ quantity: existing.quantity + 1 })
          .where(eq(playerClanCosmetics.id, existing.id));
      } else {
        await tx.insert(playerClanCosmetics).values({
          userId: user.id,
          itemSlug: item.slug,
          quantity: 1,
        });
      }

      return { item, respawnAt: respawnAt.toISOString(), isDuplicate: Boolean(existing) };
    });

    await addXpAndPrestige(
      user.id,
      outcome.item.rarity === 'legendario' ? 95 : 25,
      outcome.item.rarity === 'legendario' ? 120 : outcome.item.rarity === 'epico' ? 50 : 18,
    );

    if (outcome.item.rarity === 'legendario') {
      const [prof] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
      broadcastGlobal({
        type: 'world:event',
        text: `¡LEGENDARIO! ${prof?.nickname ?? 'Un vecino'} consiguió ${outcome.item.name} (${outcome.item.clanName}) en el Cofre de Clanes!`,
      });
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({
      item: outcome.item,
      isDuplicate: outcome.isDuplicate,
      respawnAt: outcome.respawnAt,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo abrir el Cofre de Clanes.');
  }
});

async function getPlatformerEarnedToday(
  userId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await client
    .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'platformer_reward'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

// 4e. Complete a level in Mundo Saltarín (server-authoritative coin/bonus payout, daily capped)
app.post('/api/platformer/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        levelId: z.number().int().min(1).max(13),
        coinsCollected: z.number().int().min(0).max(700),
        coopRoomId: z.string().max(80).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de nivel no válidos.' });
      return;
    }

    const level = getPlatformerLevel(parsed.data.levelId);
    if (!level) {
      res.status(404).json({ error: 'Nivel no encontrado.' });
      return;
    }

    const user = await loadAccount(req);
    const now = new Date();
    const clampedCoins = Math.min(parsed.data.coinsCollected, level.maxCoins);
    const coopRoom = parsed.data.coopRoomId ? coopRooms.get(parsed.data.coopRoomId) : undefined;
    const isAuthorizedCoop =
      Boolean(
        coopRoom &&
          coopRoom.levelId === level.id &&
          (coopRoom.hostUid === user.uid || coopRoom.guestUid === user.uid),
      ) ||
      (recentCoopAuth.get(`${user.uid}:${level.id}`) ?? 0) > Date.now();

    const outcome = await db.transaction(async (tx) => {
      const isWorldStart = level.id === 1 || level.id === 5 || level.id === 9;
      if (!isWorldStart && !isAuthorizedCoop && level.id > 1) {
        const [prev] = await tx
          .select()
          .from(platformerProgress)
          .where(
            and(
              eq(platformerProgress.userId, user.id),
              eq(platformerProgress.levelId, level.id - 1),
            ),
          )
          .limit(1);
        if (!prev || prev.timesCompleted <= 0) {
          throw Object.assign(
            new Error(`Completa primero el nivel ${level.id - 1} para desbloquear este.`),
            { status: 400 },
          );
        }
      }

      const [existing] = await tx
        .select()
        .from(platformerProgress)
        .where(
          and(
            eq(platformerProgress.userId, user.id),
            eq(platformerProgress.levelId, level.id),
          ),
        )
        .limit(1);

      if (existing?.lastRewardAt && now.getTime() - existing.lastRewardAt.getTime() < 20_000) {
        throw Object.assign(
          new Error('Espera unos segundos antes de volver a cobrar este nivel.'),
          { status: 429 },
        );
      }

      const isFirstClear = !existing || existing.timesCompleted === 0;
      const nominalBonus = isFirstClear ? level.clearBonusFirst : level.clearBonusReplay;
      const nominalCoins = clampedCoins;
      const nominalTotal = nominalCoins + nominalBonus;

      const platEarnedToday = await getPlatformerEarnedToday(user.id, tx);
      const remainingPlatCap = Math.max(0, PLATFORMER_DAILY_GZC_CAP - platEarnedToday);
      const totalEarned = Math.min(nominalTotal, remainingPlatCap);

      const coinsCredited = nominalTotal > 0 ? Math.min(nominalCoins, totalEarned) : 0;
      const bonusGzc = Math.max(0, totalEarned - coinsCredited);
      const bestCoins = Math.max(existing?.bestCoins ?? 0, clampedCoins);

      if (existing) {
        await tx
          .update(platformerProgress)
          .set({
            bestCoins,
            timesCompleted: existing.timesCompleted + 1,
            firstCompletedAt: existing.firstCompletedAt ?? now,
            lastRewardAt: now,
          })
          .where(eq(platformerProgress.id, existing.id));
      } else {
        await tx.insert(platformerProgress).values({
          userId: user.id,
          levelId: level.id,
          bestCoins,
          timesCompleted: 1,
          firstCompletedAt: now,
          lastRewardAt: now,
        });
      }

      let balance = 0;
      if (totalEarned > 0) {
        const [updatedWallet] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${totalEarned}`,
            totalEarned: sql`${wallets.totalEarned} + ${totalEarned}`,
            updatedAt: now,
          })
          .where(eq(wallets.userId, user.id))
          .returning();
        balance = updatedWallet.balance;

        await tx.insert(transactions).values({
          userId: user.id,
          type: 'platformer_reward',
          amount: totalEarned,
          balanceAfter: balance,
          description: `Mundo Saltarín · ${level.name} (${coinsCredited} monedas + ${bonusGzc} bono)`,
          refId: level.slug,
        });
      } else {
        const [wNow] = await tx.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1);
        balance = wNow?.balance ?? 0;
      }

      return {
        isFirstClear,
        coinsCredited,
        bonusGzc,
        totalEarned,
        bestCoins,
        dailyCap: PLATFORMER_DAILY_GZC_CAP,
        remainingToday: Math.max(0, remainingPlatCap - totalEarned),
        dailyCapReached: remainingPlatCap <= 0,
      };
    });

    await addXpAndPrestige(
      user.id,
      outcome.isFirstClear ? level.xpReward : Math.round(level.xpReward * 0.45),
      outcome.isFirstClear ? level.id * 10 : 3,
    );

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ...outcome, levelId: level.id, state });
  } catch (error) {
    handleError(res, error, 'No se pudo guardar el progreso del nivel.');
  }
});

// Helper: atomically debit cash first, taking any shortfall from vaultBalance.
// Vault deposits and combat death penalties remain strictly cash-only.
async function debitTotalFunds(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userId: number,
  amount: number,
  now: Date = new Date(),
) {
  const [updated] = await tx
    .update(wallets)
    .set({
      balance: sql`GREATEST(0, ${wallets.balance} - ${amount})`,
      vaultBalance: sql`${wallets.vaultBalance} - GREATEST(0, ${amount} - ${wallets.balance})`,
      totalSpent: sql`${wallets.totalSpent} + ${amount}`,
      updatedAt: now,
    })
    .where(and(eq(wallets.userId, userId), sql`(${wallets.balance} + ${wallets.vaultBalance}) >= ${amount}`))
    .returning();
  return updated ?? null;
}

// 5. Properties: Buy & Upgrade
app.post('/api/properties/:id/buy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.id);
    if (!Number.isInteger(propId) || propId <= 0) {
      res.status(400).json({ error: 'Propiedad no válida.' });
      return;
    }

    const user = await loadAccount(req);
    const cfg = await getGameConfig();
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
    const discountPct = 0;

    const purchasedProp = await db.transaction(async (tx) => {
      const [prop] = await tx.select().from(properties).where(eq(properties.id, propId)).limit(1);
      if (!prop) throw Object.assign(new Error('Propiedad no encontrada.'), { status: 404 });
      if (prop.ownerUserId === user.id) {
        throw Object.assign(new Error('Ya eres dueño de esta propiedad.'), { status: 400 });
      }
      if (prop.ownerUserId !== null) {
        throw Object.assign(new Error('Esta propiedad ya pertenece a otro jugador.'), { status: 409 });
      }
      if ((profile?.level ?? 1) < prop.unlockLevel) {
        throw Object.assign(
          new Error(`Necesitas nivel ${prop.unlockLevel} para comprar ${prop.name}.`),
          { status: 400 },
        );
      }

      const isLivestockParcel = prop.slug.startsWith('ganaderia-parcela-');
      if (isLivestockParcel) {
        const existingOwnedParcel = await tx
          .select({ id: properties.id })
          .from(properties)
          .where(and(eq(properties.ownerUserId, user.id), sql`${properties.slug} LIKE 'ganaderia-parcela-%'`))
          .limit(1);
        if (existingOwnedParcel.length > 0) {
          throw Object.assign(
            new Error('Solo puedes tener una parcela ganadera en propiedad por jugador.'),
            { status: 400 },
          );
        }
      }

      const price = isLivestockParcel
        ? LIVESTOCK_PARCEL_PRICE
        : Math.round(prop.basePrice * cfg.inflationMultiplier * (1 - discountPct / 100));
      const updatedWallet = await debitTotalFunds(tx, user.id, price);

      if (!updatedWallet) {
        throw Object.assign(
          new Error(`No tienes suficientes GazulCoins. Necesitas ${price.toLocaleString('es-ES')} GZC.`),
          { status: 400 },
        );
      }

      const [updatedProp] = await tx
        .update(properties)
        .set({
          ownerUserId: user.id,
          level: 1,
          baseIncomePerHour: balancedBaseIncomeForSpent(price, 1),
          totalInvested: price,
          updatedAt: new Date(),
        })
        .where(and(eq(properties.id, prop.id), sql`${properties.ownerUserId} IS NULL`))
        .returning();

      if (!updatedProp) {
        throw Object.assign(new Error('Otro jugador acaba de comprar esta propiedad.'), { status: 409 });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'property_buy',
        amount: -price,
        balanceAfter: updatedWallet.balance,
        description: `Compra de ${prop.name}`,
        refId: prop.slug,
      });

      await tx
        .update(profiles)
        .set({ propertiesBoughtCount: sql`${profiles.propertiesBoughtCount} + 1` })
        .where(eq(profiles.userId, user.id));

      return { prop: updatedProp, price };
    });

    await addXpAndPrestige(user.id, Math.max(40, Math.floor(purchasedProp.prop.prestigeReward / 2)), purchasedProp.prop.prestigeReward);
    const ownedCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(properties)
      .where(eq(properties.ownerUserId, user.id));
    await advanceMissionProgress(user.id, 'buy_property', 1, ownedCount[0]?.count ?? 1);

    const displayBoughtName = formatLivestockParcelName(
      purchasedProp.prop.slug,
      purchasedProp.prop.name,
      profile?.nickname ?? null,
    );
    if (purchasedProp.prop.slug.startsWith('ganaderia-parcela-')) {
      await loadAndAdvanceLivestockFarm(purchasedProp.prop.id, purchasedProp.prop.level, user.id);
    }

    broadcastGlobal({
      type: 'world:event',
      text: `${profile?.nickname ?? 'Un vecino'} acaba de comprar ${displayBoughtName}!`,
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ property: { ...purchasedProp.prop, name: displayBoughtName }, state });
  } catch (error) {
    handleError(res, error, 'No se pudo comprar la propiedad.');
  }
});

app.post('/api/properties/:id/upgrade', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.id);
    const user = await loadAccount(req);
    const cfg = await getGameConfig();

    const upgraded = await db.transaction(async (tx) => {
      const [prop] = await tx.select().from(properties).where(eq(properties.id, propId)).limit(1);
      if (!prop) throw Object.assign(new Error('Propiedad no encontrada.'), { status: 404 });
      if (prop.ownerUserId !== user.id) {
        throw Object.assign(new Error('Solo el propietario puede mejorar este negocio.'), { status: 403 });
      }
      const maxLevel = getPropertyMaxLevel(prop);
      if (prop.level >= maxLevel) {
        throw Object.assign(new Error(`Esta propiedad ya está al nivel máximo (${maxLevel}/${maxLevel}).`), { status: 400 });
      }

      const isLivestockParcel = prop.slug.startsWith('ganaderia-parcela-');
      const inflated = isLivestockParcel
        ? LIVESTOCK_PARCEL_PRICE
        : Math.round(prop.basePrice * cfg.inflationMultiplier);
      const cost = propertyUpgradeCost(inflated, prop.level);

      const w = await debitTotalFunds(tx, user.id, cost);

      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${cost.toLocaleString('es-ES')} GZC para reformar ${prop.name}.`),
          { status: 400 },
        );
      }

      const nextLevel = prop.level + 1;
      const nextTotalInvested = prop.totalInvested + cost;
      const nextIncome = balancedPropertyIncomeForPrice(nextTotalInvested);
      const nextBaseIncome = balancedBaseIncomeForSpent(nextTotalInvested, nextLevel);
      const [updatedProp] = await tx
        .update(properties)
        .set({
          level: nextLevel,
          baseIncomePerHour: nextBaseIncome,
          totalInvested: nextTotalInvested,
          updatedAt: new Date(),
        })
        .where(eq(properties.id, prop.id))
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'property_upgrade',
        amount: -cost,
        balanceAfter: w.balance,
        description: `Reforma de ${prop.name} a Nivel ${nextLevel}`,
        refId: prop.slug,
      });

      return { prop: updatedProp, cost, nextIncome };
    });

    await addXpAndPrestige(user.id, 45, 35 * upgraded.prop.level);
    await advanceMissionProgress(user.id, 'upgrade_property', 1);

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ property: upgraded.prop, state });
  } catch (error) {
    handleError(res, error, 'No se pudo mejorar la propiedad.');
  }
});

// 5b. Safehouse / Piso franco selection & indoor grow-room
app.post('/api/properties/:id/set-safehouse', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.id);
    if (!Number.isInteger(propId) || propId <= 0) {
      res.status(400).json({ error: 'Propiedad inválida.' });
      return;
    }
    const user = await loadAccount(req);

    const [prop] = await db.select().from(properties).where(eq(properties.id, propId)).limit(1);
    if (!prop) {
      res.status(404).json({ error: 'Propiedad no encontrada.' });
      return;
    }
    if (prop.ownerUserId !== user.id) {
      res.status(403).json({ error: 'Solo puedes usar tus propias casas o negocios como piso franco.' });
      return;
    }

    await db
      .update(profiles)
      .set({ safehousePropertyId: prop.id })
      .where(eq(profiles.userId, user.id));

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ property: prop, state });
  } catch (error) {
    handleError(res, error, 'No se pudo establecer el piso franco.');
  }
});

app.post('/api/properties/:id/rename', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.id);
    if (!Number.isInteger(propId) || propId <= 0) {
      res.status(400).json({ error: 'Propiedad inválida.' });
      return;
    }
    const { name } = (req.body ?? {}) as { name?: string };
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'El nombre de la casa no puede estar vacío.' });
      return;
    }
    const cleanName = name.trim().slice(0, 40);
    const user = await loadAccount(req);

    const [prop] = await db.select().from(properties).where(eq(properties.id, propId)).limit(1);
    if (!prop) {
      res.status(404).json({ error: 'Propiedad no encontrada.' });
      return;
    }
    if (prop.ownerUserId !== user.id) {
      res.status(403).json({ error: 'Solo puedes cambiar el nombre de tus propias casas o negocios.' });
      return;
    }

    await db
      .update(properties)
      .set({ name: cleanName, updatedAt: new Date() })
      .where(eq(properties.id, prop.id));

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ success: true, name: cleanName, state });
  } catch (error) {
    handleError(res, error, 'No se pudo cambiar el nombre de la propiedad.');
  }
});

const safehouseSlotSchema = z.object({
  slotIndex: z.number().int().min(0).max(GROW_POT_COUNT - 1),
});

app.post('/api/safehouse/pots/plant', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = safehouseSlotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Maceta inválida.' });
      return;
    }
    const { slotIndex } = parsed.data;
    const user = await loadAccount(req);

    await db.transaction(async (tx) => {
      const [prof] = await tx
        .select({ safehousePropertyId: profiles.safehousePropertyId })
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .limit(1);
      if (!prof?.safehousePropertyId) {
        throw Object.assign(
          new Error('Primero establece una de tus propiedades como piso franco o casa.'),
          { status: 400 },
        );
      }

      const [existing] = await tx
        .select()
        .from(playerGrowPots)
        .where(and(eq(playerGrowPots.userId, user.id), eq(playerGrowPots.slotIndex, slotIndex)))
        .limit(1);

      if (existing && existing.stage !== 'empty') {
        throw Object.assign(new Error('Esta maceta ya tiene una planta.'), { status: 400 });
      }

      const [pollenSoldToday, pollenInvVal] = await Promise.all([
        getPollenSoldToday(user.id, tx),
        getPollenInventoryMinValue(user.id, tx),
      ]);
      const pollenRemaining = Math.max(0, POLLEN_DAILY_SELL_CAP - pollenSoldToday);
      if (pollenRemaining <= 0) {
        throw Object.assign(
          new Error(`Ya alcanzaste el cupo diario de polen (${POLLEN_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). Vuelve mañana a las 10:00 h.`),
          { status: 400 },
        );
      }
      if (pollenInvVal >= pollenRemaining) {
        throw Object.assign(
          new Error('Ya tienes suficiente polen para completar el cupo diario de 4.000 GZC. Véndelo en el pueblo antes de plantar más.'),
          { status: 400 },
        );
      }

      const w = await debitTotalFunds(tx, user.id, GROW_SEED_COST);

      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${GROW_SEED_COST} GZC para plantar una semilla.`),
          { status: 400 },
        );
      }

      const now = new Date();
      if (existing) {
        await tx
          .update(playerGrowPots)
          .set({
            stage: 'growing',
            plantedAt: now,
            wateredAt: now,
            lastComputedAt: now,
            progressMs: 0,
            waterLevelPct: 100,
            updatedAt: now,
          })
          .where(eq(playerGrowPots.id, existing.id));
      } else {
        await tx.insert(playerGrowPots).values({
          userId: user.id,
          slotIndex,
          stage: 'growing',
          plantedAt: now,
          wateredAt: now,
          lastComputedAt: now,
          progressMs: 0,
          waterLevelPct: 100,
          updatedAt: now,
        });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'safehouse_plant',
        amount: -GROW_SEED_COST,
        balanceAfter: w.balance,
        description: `Semilla plantada en maceta #${slotIndex + 1}`,
        refId: `pot-${slotIndex}`,
      });
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, state });
  } catch (error) {
    handleError(res, error, 'No se pudo plantar en la maceta.');
  }
});

app.post('/api/safehouse/pots/water', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = safehouseSlotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Maceta inválida.' });
      return;
    }
    const { slotIndex } = parsed.data;
    const user = await loadAccount(req);

    await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(playerGrowPots)
        .where(and(eq(playerGrowPots.userId, user.id), eq(playerGrowPots.slotIndex, slotIndex)))
        .limit(1);

      if (!row || row.stage === 'empty' || !row.plantedAt) {
        throw Object.assign(new Error('No hay ninguna planta en esta maceta.'), { status: 400 });
      }

      const now = new Date();
      const computed = computeAdvancedPotState(row, now.getTime());
      if (computed.info.readyToHarvest) {
        throw Object.assign(new Error('Esta planta ya está lista para cortar.'), { status: 400 });
      }

      await tx
        .update(playerGrowPots)
        .set({
          progressMs: computed.nextProgressMs,
          waterLevelPct: 100,
          wateredAt: now,
          lastComputedAt: now,
          updatedAt: now,
        })
        .where(eq(playerGrowPots.id, row.id));
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, state });
  } catch (error) {
    handleError(res, error, 'No se pudo regar la maceta.');
  }
});

app.post('/api/safehouse/pots/harvest', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = safehouseSlotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Maceta inválida.' });
      return;
    }
    const { slotIndex } = parsed.data;
    const user = await loadAccount(req);

    const harvested = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(playerGrowPots)
        .where(and(eq(playerGrowPots.userId, user.id), eq(playerGrowPots.slotIndex, slotIndex)))
        .limit(1);

      if (!row || row.stage === 'empty' || !row.plantedAt) {
        throw Object.assign(new Error('No hay ninguna planta lista para cortar.'), { status: 400 });
      }

      const now = new Date();
      const computed = computeAdvancedPotState(row, now.getTime());
      if (!computed.info.readyToHarvest && computed.nextProgressMs < GROW_TOTAL_MS - 30_000) {
        throw Object.assign(new Error('La planta todavía no ha terminado de crecer.'), { status: 400 });
      }

      const [soldToday, pollenInvVal] = await Promise.all([
        getPollenSoldToday(user.id, tx),
        getPollenInventoryMinValue(user.id, tx),
      ]);
      const remaining = Math.max(0, POLLEN_DAILY_SELL_CAP - soldToday);
      if (remaining <= 0 || pollenInvVal >= remaining) {
        return {
          practice: true as const,
          capReadyToSell: remaining > 0 && pollenInvVal >= remaining,
          grams: 0,
          soldToday,
          inventoryValue: pollenInvVal,
        };
      }

      const grams = crypto.randomInt(GROW_POLLEN_YIELD_MIN, GROW_POLLEN_YIELD_MAX + 1);

      await tx
        .update(playerGrowPots)
        .set({
          stage: 'empty',
          plantedAt: null,
          wateredAt: null,
          lastComputedAt: null,
          progressMs: 0,
          waterLevelPct: 0,
          updatedAt: now,
        })
        .where(eq(playerGrowPots.id, row.id));

      await tx
        .update(profiles)
        .set({
          pollenGrams: sql`${profiles.pollenGrams} + ${grams}`,
        })
        .where(eq(profiles.userId, user.id));

      return { practice: false as const, capReadyToSell: false, grams, soldToday, inventoryValue: pollenInvVal + grams * POLLEN_MIN_SELL_PRICE };
    });

    if (harvested.practice) {
      const state = await getBootstrapState(user.uid, user.email);
      res.json({
        ok: true,
        practice: true,
        capReadyToSell: harvested.capReadyToSell,
        inventoryValue: harvested.inventoryValue,
        grams: 0,
        earnedToday: harvested.soldToday,
        dailyCap: POLLEN_DAILY_SELL_CAP,
        remaining: Math.max(0, POLLEN_DAILY_SELL_CAP - harvested.soldToday),
        state,
      });
      return;
    }

    await addXpAndPrestige(user.id, 30, 12);
    const state = await getBootstrapState(user.uid, user.email);
    res.json({
      ok: true,
      practice: false,
      capReadyToSell: false,
      inventoryValue: harvested.inventoryValue,
      grams: harvested.grams,
      earnedToday: harvested.soldToday,
      dailyCap: POLLEN_DAILY_SELL_CAP,
      remaining: Math.max(0, POLLEN_DAILY_SELL_CAP - harvested.soldToday),
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo cosechar la planta.');
  }
});

const sellPollenSchema = z.object({
  grams: z.number().int().min(1).max(999),
  npcId: z.number().int().min(0).max(50).optional(),
});

async function getPollenSoldToday(
  userId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await client
    .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'pollen_sale'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

app.get('/api/safehouse/pollen/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const [earnedToday, inventoryValue] = await Promise.all([
      getPollenSoldToday(user.id),
      getPollenInventoryMinValue(user.id),
    ]);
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
  } catch (error) {
    handleError(res, error, 'No se pudo consultar el límite diario de polen.');
  }
});

app.post('/api/safehouse/pollen/sell', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = sellPollenSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Cantidad inválida.' });
      return;
    }
    const { grams, npcId } = parsed.data;
    const user = await loadAccount(req);
    const npcName =
      typeof npcId === 'number' && npcId >= 0
        ? TOWN_NPC_NAMES[npcId % TOWN_NPC_NAMES.length]
        : 'un vecino';

    const sale = await db.transaction(async (tx) => {
      const soldToday = await getPollenSoldToday(user.id, tx);
      const remainingCap = Math.max(0, POLLEN_DAILY_SELL_CAP - soldToday);
      if (remainingCap <= 0) {
        throw Object.assign(
          new Error(
            `El mercado local de Alcalá ha alcanzado su tope diario de compra (${POLLEN_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy). Vuelve mañana a partir de las 10:00 h.`,
          ),
          { status: 400 },
        );
      }

      const [userProf] = await tx
        .select({ pollenGrams: profiles.pollenGrams })
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .limit(1);

      if (!userProf || userProf.pollenGrams < grams) {
        throw Object.assign(new Error('No llevas suficiente polen en el inventario.'), { status: 400 });
      }

      const unitPrice = getNpcPollenUnitPrice(typeof npcId === 'number' && npcId >= 0 ? npcId : 0);
      const requestedValue = unitPrice * grams;
      const gramsToSell =
        requestedValue <= remainingCap
          ? grams
          : Math.min(grams, Math.max(1, Math.ceil(remainingCap / unitPrice)));
      const earned =
        requestedValue <= remainingCap
          ? requestedValue
          : Math.min(remainingCap, unitPrice * gramsToSell);

      const [updatedProfile] = await tx
        .update(profiles)
        .set({
          pollenGrams: sql`${profiles.pollenGrams} - ${gramsToSell}`,
        })
        .where(and(eq(profiles.userId, user.id), gte(profiles.pollenGrams, gramsToSell)))
        .returning();

      if (!updatedProfile) {
        throw Object.assign(new Error('No llevas suficiente polen en el inventario.'), { status: 400 });
      }

      const [w] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${earned}`,
          totalEarned: sql`${wallets.totalEarned} + ${earned}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'pollen_sale',
        amount: earned,
        balanceAfter: w.balance,
        description: `Venta de ${gramsToSell}g de polen a ${npcName} (${unitPrice} GZC/g)`,
        refId: `pollen-${npcName.toLowerCase()}`,
      });

      return {
        grams: gramsToSell,
        unitPrice,
        earned,
        npcName,
        dailyCap: POLLEN_DAILY_SELL_CAP,
        remainingCap: Math.max(0, remainingCap - earned),
      };
    });

    await addXpAndPrestige(user.id, Math.min(60, 8 * sale.grams), Math.min(25, 3 * sale.grams));
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, ...sale, state });
  } catch (error) {
    handleError(res, error, 'No se pudo vender el polen.');
  }
});

// 5b-2. Caja fuerte privada en Piso Franco (protege GZC de robos y muertes)
const vaultAmountSchema = z.object({
  amount: z.number().int().min(1).max(1_000_000_000),
});

app.post('/api/safehouse/vault/deposit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = vaultAmountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Cantidad inválida para guardar en la caja fuerte.' });
      return;
    }
    const { amount } = parsed.data;
    const user = await loadAccount(req);

    await db.transaction(async (tx) => {
      const [prof] = await tx
        .select({ safehousePropertyId: profiles.safehousePropertyId })
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .limit(1);
      if (!prof?.safehousePropertyId) {
        throw Object.assign(new Error('Necesitas establecer una casa (piso franco) para usar la caja fuerte.'), { status: 400 });
      }

      const [updatedW] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} - ${amount}`,
          vaultBalance: sql`${wallets.vaultBalance} + ${amount}`,
          updatedAt: new Date(),
        })
        .where(and(eq(wallets.userId, user.id), sql`${wallets.balance} >= ${amount}`))
        .returning();
      if (!updatedW) {
        throw Object.assign(new Error('No llevas suficiente efectivo para guardar esa cantidad.'), { status: 400 });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'vault_deposit',
        amount: -amount,
        balanceAfter: updatedW.balance,
        description: `Ingreso en caja fuerte privada (${amount.toLocaleString('es-ES')} GZC a salvo)`,
        refId: 'safehouse-vault',
      });
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, deposited: amount, state });
  } catch (error) {
    handleError(res, error, 'No se pudo guardar el dinero en la caja fuerte.');
  }
});

app.post('/api/safehouse/vault/withdraw', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = vaultAmountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Cantidad inválida para retirar de la caja fuerte.' });
      return;
    }
    const { amount } = parsed.data;
    const user = await loadAccount(req);

    await db.transaction(async (tx) => {
      const [prof] = await tx
        .select({ safehousePropertyId: profiles.safehousePropertyId })
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .limit(1);
      if (!prof?.safehousePropertyId) {
        throw Object.assign(new Error('Necesitas establecer una casa (piso franco) para usar la caja fuerte.'), { status: 400 });
      }

      const [updatedW] = await tx
        .update(wallets)
        .set({
          vaultBalance: sql`${wallets.vaultBalance} - ${amount}`,
          balance: sql`${wallets.balance} + ${amount}`,
          updatedAt: new Date(),
        })
        .where(and(eq(wallets.userId, user.id), sql`${wallets.vaultBalance} >= ${amount}`))
        .returning();
      if (!updatedW) {
        throw Object.assign(new Error('No tienes tanto dinero dentro de la caja fuerte.'), { status: 400 });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'vault_withdraw',
        amount,
        balanceAfter: updatedW.balance,
        description: `Retirada de caja fuerte privada (+${amount.toLocaleString('es-ES')} GZC a efectivo)`,
        refId: 'safehouse-vault',
      });
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, withdrawn: amount, state });
  } catch (error) {
    handleError(res, error, 'No se pudo retirar el dinero de la caja fuerte.');
  }
});

const decorPurchaseSchema = z.object({
  kind: z.enum(['item', 'wall', 'floor', 'expansion']),
  id: z.string().min(1).max(64),
});

app.post('/api/safehouse/decor/purchase', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = decorPurchaseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Artículo de decoración inválido.' });
      return;
    }
    const { kind, id } = parsed.data;

    let price = 0;
    let label = '';
    if (kind === 'item') {
      const def = DECOR_CATALOG_BY_ID.get(id);
      if (!def) {
        res.status(404).json({ error: 'Ese mueble no existe en el catálogo.' });
        return;
      }
      price = def.price;
      label = def.name;
    } else if (kind === 'wall') {
      const def = WALL_FINISHES_BY_ID.get(id);
      if (!def) {
        res.status(404).json({ error: 'Esa pintura de pared no existe.' });
        return;
      }
      price = def.price;
      label = `Pintura: ${def.name}`;
    } else if (kind === 'floor') {
      const def = FLOOR_FINISHES_BY_ID.get(id);
      if (!def) {
        res.status(404).json({ error: 'Ese acabado de suelo no existe.' });
        return;
      }
      price = def.price;
      label = `Suelo: ${def.name}`;
    } else {
      const def = EXPANSION_WINGS_BY_ID.get(id as SafehouseExpansionId);
      if (!def) {
        res.status(404).json({ error: 'Esa ampliación no existe.' });
        return;
      }
      price = def.price;
      label = def.name;
    }

    if (!Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'Precio no válido.' });
      return;
    }

    const user = await loadAccount(req);
    await db.transaction(async (tx) => {
      const [prof] = await tx
        .select({ safehousePropertyId: profiles.safehousePropertyId })
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .limit(1);
      if (!prof?.safehousePropertyId) {
        throw Object.assign(new Error('Necesitas establecer una casa (piso franco) para comprar decoración.'), { status: 400 });
      }

      const updatedW = await debitTotalFunds(tx, user.id, price);
      if (!updatedW) {
        throw Object.assign(new Error('No tienes suficientes GazulCoins.'), { status: 400 });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'safehouse_decor',
        amount: -price,
        balanceAfter: updatedW.balance,
        description: `Compra en casa: ${label} (-${price.toLocaleString('es-ES')} GZC)`,
        refId: `${kind}:${id}`,
      });
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, spent: price, label, state });
  } catch (error) {
    handleError(res, error, 'No se pudo completar la compra de decoración.');
  }
});

let safehouseLayoutsTableReady = false;

async function ensureSafehouseLayoutsTable() {
  if (safehouseLayoutsTableReady) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS safehouse_layouts (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        property_name TEXT,
        layout_json JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    safehouseLayoutsTableReady = true;
  } catch (err) {
    console.warn('[Safehouse] ensureSafehouseLayoutsTable error:', err);
  }
}

app.get('/api/safehouse/layout', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    await ensureSafehouseLayoutsTable();
    const result = await db.execute(
      sql`SELECT layout_json FROM safehouse_layouts WHERE user_id = ${user.id} LIMIT 1`,
    );
    const rows = (result as unknown as { rows?: Array<{ layout_json?: unknown }> }).rows ?? [];
    const layout = rows[0]?.layout_json
      ? normalizeSafehouseLayout(rows[0].layout_json)
      : createDefaultSafehouseLayout();
    res.json({ layout });
  } catch (error) {
    handleError(res, error, 'No se pudo cargar el diseño de tu casa.');
  }
});

app.put('/api/safehouse/layout', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    await ensureSafehouseLayoutsTable();
    const normalized = normalizeSafehouseLayout(req.body?.layout);
    const [prof] = await db
      .select({ safehousePropertyId: profiles.safehousePropertyId })
      .from(profiles)
      .where(eq(profiles.userId, user.id))
      .limit(1);
    let propName: string | null = null;
    if (prof?.safehousePropertyId) {
      const [prop] = await db
        .select({ name: properties.name })
        .from(properties)
        .where(eq(properties.id, prof.safehousePropertyId))
        .limit(1);
      propName = prop?.name ?? null;
    }
    const serialized = JSON.stringify(normalized);
    await db.execute(sql`
      INSERT INTO safehouse_layouts (user_id, property_name, layout_json, updated_at)
      VALUES (${user.id}, ${propName}, ${serialized}::jsonb, NOW())
      ON CONFLICT (user_id)
      DO UPDATE SET
        property_name = EXCLUDED.property_name,
        layout_json = EXCLUDED.layout_json,
        updated_at = NOW()
    `);
    res.json({ ok: true, layout: normalized });
    // Live-sync renovations to any guests currently visiting this owner's house
    broadcastSafehouse(user.id, {
      type: 'safehouse:layout_updated',
      ownerUserId: user.id,
      layout: normalized,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo guardar el diseño de tu casa.');
  }
});

app.get('/api/safehouse/visit/:userId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const targetUserId = Math.floor(Number(req.params.userId));
    const requestedPropId = req.query.propertyId ? Math.floor(Number(req.query.propertyId)) : null;
    if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
      res.status(400).json({ error: 'Jugador no válido.' });
      return;
    }
    await ensureSafehouseLayoutsTable();
    const [target] = await db
      .select({
        userId: profiles.userId,
        nickname: profiles.nickname,
        safehousePropertyId: profiles.safehousePropertyId,
      })
      .from(profiles)
      .where(eq(profiles.userId, targetUserId))
      .limit(1);
    if (!target) {
      res.status(404).json({ error: 'Jugador no encontrado.' });
      return;
    }
    // Allow visiting from ANY owned property (not only safehousePropertyId)
    let prop: { id: number; name: string } | undefined;
    if (requestedPropId && Number.isFinite(requestedPropId) && requestedPropId > 0) {
      const [reqProp] = await db
        .select({ id: properties.id, name: properties.name })
        .from(properties)
        .where(and(eq(properties.id, requestedPropId), eq(properties.ownerUserId, target.userId)))
        .limit(1);
      prop = reqProp;
    }
    if (!prop && target.safehousePropertyId) {
      const [mainProp] = await db
        .select({ id: properties.id, name: properties.name })
        .from(properties)
        .where(eq(properties.id, target.safehousePropertyId))
        .limit(1);
      prop = mainProp;
    }
    if (!prop) {
      const [anyProp] = await db
        .select({ id: properties.id, name: properties.name })
        .from(properties)
        .where(eq(properties.ownerUserId, target.userId))
        .limit(1);
      prop = anyProp;
    }
    if (!prop) {
      res.status(404).json({ error: 'Este jugador todavía no tiene propiedades compradas.' });
      return;
    }
    const layoutRes = await db.execute(
      sql`SELECT layout_json FROM safehouse_layouts WHERE user_id = ${target.userId} LIMIT 1`,
    );
    const rows = (layoutRes as unknown as { rows?: Array<{ layout_json?: unknown }> }).rows ?? [];
    const layout = rows[0]?.layout_json
      ? normalizeSafehouseLayout(rows[0].layout_json)
      : createDefaultSafehouseLayout();
    res.json({
      ownerUserId: target.userId,
      ownerName: target.nickname,
      propertyId: prop.id,
      propertyName: prop.name ?? 'Casa de Alcalá',
      layout,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo visitar esta casa.');
  }
});

// 5c. Concesionario & Taller de coches en Piso Franco
const buyCarSchema = z.object({
  modelSlug: z.string().min(1).max(60),
});

app.post('/api/cars/buy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = buyCarSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Modelo de coche inválido.' });
      return;
    }
    const model = CAR_MODELS_BY_SLUG.get(parsed.data.modelSlug);
    if (!model) {
      res.status(404).json({ error: 'Ese coche no existe en el concesionario.' });
      return;
    }

    const user = await loadAccount(req);
    const created = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(playerCars)
        .where(and(eq(playerCars.userId, user.id), eq(playerCars.modelSlug, model.slug)))
        .limit(1);

      if (existing) {
        throw Object.assign(new Error(`Ya tienes el ${model.name} en tu garaje.`), { status: 400 });
      }

      const w = await debitTotalFunds(tx, user.id, model.price);

      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${model.price.toLocaleString('es-ES')} GZC para comprar este coche.`),
          { status: 400 },
        );
      }

      await tx
        .update(playerCars)
        .set({ isActive: false })
        .where(eq(playerCars.userId, user.id));

      const [inserted] = await tx
        .insert(playerCars)
        .values({
          userId: user.id,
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
        })
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'car_purchase',
        amount: -model.price,
        balanceAfter: w.balance,
        description: `Coche comprado en Concesionario: ${model.name}`,
        refId: model.slug,
      });

      return inserted;
    });

    await addXpAndPrestige(user.id, 60, Math.max(25, Math.round(model.price / 250)));
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, car: created, model, state });
  } catch (error) {
    handleError(res, error, 'No se pudo comprar el coche.');
  }
});

app.post('/api/cars/:id/select', requireAuth, async (req: AuthRequest, res) => {
  try {
    const carId = Number(req.params.id);
    if (!Number.isInteger(carId) || carId <= 0) {
      res.status(400).json({ error: 'Coche inválido.' });
      return;
    }
    const user = await loadAccount(req);
    await db.transaction(async (tx) => {
      const [car] = await tx
        .select()
        .from(playerCars)
        .where(and(eq(playerCars.id, carId), eq(playerCars.userId, user.id)))
        .limit(1);

      if (!car) {
        throw Object.assign(new Error('Ese coche no está en tu garaje.'), { status: 404 });
      }

      await tx.update(playerCars).set({ isActive: false }).where(eq(playerCars.userId, user.id));
      await tx.update(playerCars).set({ isActive: true, updatedAt: new Date() }).where(eq(playerCars.id, car.id));
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, state });
  } catch (error) {
    handleError(res, error, 'No se pudo seleccionar el coche.');
  }
});

const carUpgradeSchema = z.object({
  part: z.enum([
    'paint',
    'wheel',
    'rimColor',
    'spoiler',
    'neon',
    'tint',
    'engine',
    'suspension',
    'exhaust',
  ]),
  value: z.union([z.string(), z.number(), z.null()]),
});

app.post('/api/cars/:id/upgrade', requireAuth, async (req: AuthRequest, res) => {
  try {
    const carId = Number(req.params.id);
    if (!Number.isInteger(carId) || carId <= 0) {
      res.status(400).json({ error: 'Coche inválido.' });
      return;
    }
    const parsed = carUpgradeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Mejora de taller inválida.' });
      return;
    }
    const { part, value } = parsed.data;
    const user = await loadAccount(req);

    const updatedInfo = await db.transaction(async (tx) => {
      const [prof] = await tx
        .select({ safehousePropertyId: profiles.safehousePropertyId })
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .limit(1);
      if (!prof?.safehousePropertyId) {
        throw Object.assign(
          new Error('Primero establece una de tus casas como piso franco para usar su taller.'),
          { status: 400 },
        );
      }

      const [car] = await tx
        .select()
        .from(playerCars)
        .where(and(eq(playerCars.id, carId), eq(playerCars.userId, user.id)))
        .limit(1);

      if (!car) {
        throw Object.assign(new Error('Ese coche no te pertenece.'), { status: 404 });
      }

      let cost = 0;
      let label = '';
      const updates: Partial<typeof playerCars.$inferInsert> = { updatedAt: new Date() };

      if (part === 'paint') {
        const opt = CAR_PAINT_OPTIONS.find((p) => p.hex === value);
        if (!opt) throw Object.assign(new Error('Pintura no disponible.'), { status: 400 });
        if (car.paintColor === opt.hex) throw Object.assign(new Error('El coche ya lleva esa pintura.'), { status: 400 });
        cost = opt.price;
        label = `Pintura ${opt.name}`;
        updates.paintColor = opt.hex;
      } else if (part === 'wheel') {
        const opt = CAR_WHEEL_STYLES.find((w) => w.id === value);
        if (!opt) throw Object.assign(new Error('Llanta no disponible.'), { status: 400 });
        if (car.wheelStyle === opt.id) throw Object.assign(new Error('Ya llevas esas llantas.'), { status: 400 });
        cost = opt.price;
        label = `Llantas ${opt.name}`;
        updates.wheelStyle = opt.id;
      } else if (part === 'rimColor') {
        const opt = CAR_RIM_COLORS.find((r) => r.hex === value);
        if (!opt) throw Object.assign(new Error('Color de llanta inválido.'), { status: 400 });
        if (car.rimColor === opt.hex) throw Object.assign(new Error('Ya llevas ese acabado.'), { status: 400 });
        cost = opt.price;
        label = `Color de llanta ${opt.name}`;
        updates.rimColor = opt.hex;
      } else if (part === 'spoiler') {
        const opt = CAR_SPOILER_TIERS.find((s) => s.level === Number(value));
        if (!opt) throw Object.assign(new Error('Alerón no disponible.'), { status: 400 });
        if (car.spoilerLevel === opt.level) throw Object.assign(new Error('Ya llevas ese alerón.'), { status: 400 });
        cost = opt.price;
        label = opt.name;
        updates.spoilerLevel = opt.level;
      } else if (part === 'neon') {
        const opt = CAR_NEON_OPTIONS.find((n) => n.hex === value);
        if (!opt) throw Object.assign(new Error('Color de neón inválido.'), { status: 400 });
        if ((car.neonColor ?? null) === opt.hex) throw Object.assign(new Error('Ya llevas ese neón.'), { status: 400 });
        cost = opt.price;
        label = `Neón ${opt.name}`;
        updates.neonColor = opt.hex;
      } else if (part === 'tint') {
        const opt = CAR_TINT_TIERS.find((t) => t.level === Number(value));
        if (!opt) throw Object.assign(new Error('Tintado inválido.'), { status: 400 });
        if (car.tintLevel === opt.level) throw Object.assign(new Error('Ya llevas ese tintado.'), { status: 400 });
        cost = opt.price;
        label = opt.name;
        updates.tintLevel = opt.level;
      } else if (part === 'engine') {
        const opt = CAR_ENGINE_TIERS.find((e) => e.level === Number(value));
        if (!opt) throw Object.assign(new Error('Nivel de motor inválido.'), { status: 400 });
        if (car.engineLevel === opt.level) throw Object.assign(new Error('Ya llevas ese motor.'), { status: 400 });
        cost = opt.price;
        label = opt.name;
        updates.engineLevel = opt.level;
      } else if (part === 'suspension') {
        const opt = CAR_SUSPENSION_TIERS.find((s) => s.level === Number(value));
        if (!opt) throw Object.assign(new Error('Suspensión inválida.'), { status: 400 });
        if (car.suspensionLevel === opt.level) throw Object.assign(new Error('Ya llevas esa suspensión.'), { status: 400 });
        cost = opt.price;
        label = opt.name;
        updates.suspensionLevel = opt.level;
      } else if (part === 'exhaust') {
        const opt = CAR_EXHAUST_TIERS.find((ex) => ex.level === Number(value));
        if (!opt) throw Object.assign(new Error('Escape inválido.'), { status: 400 });
        if (car.exhaustLevel === opt.level) throw Object.assign(new Error('Ya llevas ese escape.'), { status: 400 });
        cost = opt.price;
        label = opt.name;
        updates.exhaustLevel = opt.level;
      }

      let balanceAfter = 0;
      if (cost > 0) {
        const w = await debitTotalFunds(tx, user.id, cost);

        if (!w) {
          throw Object.assign(
            new Error(`Necesitas ${cost.toLocaleString('es-ES')} GZC para instalar ${label}.`),
            { status: 400 },
          );
        }
        balanceAfter = w.balance;
      }

      const [updated] = await tx
        .update(playerCars)
        .set(updates)
        .where(eq(playerCars.id, car.id))
        .returning();

      if (cost > 0) {
        const model = CAR_MODELS_BY_SLUG.get(car.modelSlug);
        await tx.insert(transactions).values({
          userId: user.id,
          type: 'car_tune',
          amount: -cost,
          balanceAfter,
          description: `Taller (${model?.name ?? car.modelSlug}): ${label}`,
          refId: `${car.modelSlug}-${part}`,
        });
      }

      return { updated, cost, label };
    });

    if (updatedInfo.cost > 0) {
      await addXpAndPrestige(user.id, 25, Math.max(8, Math.round(updatedInfo.cost / 600)));
    }
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, car: updatedInfo.updated, label: updatedInfo.label, state });
  } catch (error) {
    handleError(res, error, 'No se pudo instalar la mejora.');
  }
});

const carServiceSchema = z.object({
  action: z.enum(['repair', 'refuel', 'full']),
});

app.post('/api/cars/:id/service', requireAuth, async (req: AuthRequest, res) => {
  try {
    const carId = Number(req.params.id);
    if (!Number.isInteger(carId) || carId <= 0) {
      res.status(400).json({ error: 'Coche inválido.' });
      return;
    }
    const parsed = carServiceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Acción de mantenimiento inválida.' });
      return;
    }
    const { action } = parsed.data;
    const user = await loadAccount(req);

    const out = await db.transaction(async (tx) => {
      const [car] = await tx
        .select()
        .from(playerCars)
        .where(and(eq(playerCars.id, carId), eq(playerCars.userId, user.id)))
        .limit(1);

      if (!car) {
        throw Object.assign(new Error('Ese coche no está en tu garaje.'), { status: 404 });
      }

      const curCond = Math.max(0, Math.min(100, Number(car.conditionPct ?? 100)));
      const curFuel = Math.max(0, Math.min(100, Number(car.fuelPct ?? 100)));
      const costs = computeCarServiceCost(car.modelSlug, curCond, curFuel);

      const cost =
        action === 'repair'
          ? costs.repairCost
          : action === 'refuel'
            ? costs.refuelCost
            : costs.fullCost;

      if (cost <= 0) {
        throw Object.assign(
          new Error(
            action === 'repair'
              ? 'Este coche no necesita reparación.'
              : action === 'refuel'
                ? 'El depósito de gasolina ya está lleno.'
                : 'El coche ya está al 100% de mecánica y gasolina.',
          ),
          { status: 400 },
        );
      }

      const w = await debitTotalFunds(tx, user.id, cost);
      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${cost.toLocaleString('es-ES')} GZC para realizar este mantenimiento.`),
          { status: 400 },
        );
      }

      const nextCond = action === 'repair' || action === 'full' ? 100 : curCond;
      const nextFuel = action === 'refuel' || action === 'full' ? 100 : curFuel;
      const model = CAR_MODELS_BY_SLUG.get(car.modelSlug);
      const label =
        action === 'repair'
          ? 'Reparación completa'
          : action === 'refuel'
            ? 'Depósito lleno de gasolina'
            : 'Reparación y gasolina al 100%';

      const [updated] = await tx
        .update(playerCars)
        .set({
          conditionPct: nextCond,
          fuelPct: nextFuel,
          updatedAt: new Date(),
        })
        .where(eq(playerCars.id, car.id))
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'car_service',
        amount: -cost,
        balanceAfter: w.balance,
        description: `${label} (${model?.name ?? car.modelSlug})`,
        refId: `${car.modelSlug}-${action}`,
      });

      return { updated, cost, label };
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, car: out.updated, cost: out.cost, label: out.label, state });
  } catch (error) {
    handleError(res, error, 'No se pudo realizar el mantenimiento del coche.');
  }
});

// 6. Passive items (modest passive-income collectibles)
app.post('/api/passive-items/:id/buy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      res.status(400).json({ error: 'Objeto pasivo inválido.' });
      return;
    }

    const user = await loadAccount(req);
    const cfg = await getGameConfig();
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
    const discountPct = 0;

    const purchased = await db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(passiveItems)
        .where(eq(passiveItems.id, itemId))
        .limit(1);
      if (!item) throw Object.assign(new Error('Objeto no encontrado.'), { status: 404 });
      if ((profile?.level ?? 1) < item.unlockLevel) {
        throw Object.assign(
          new Error(`Necesitas nivel ${item.unlockLevel} para conseguir ${item.name}.`),
          { status: 400 },
        );
      }

      const [existing] = await tx
        .select()
        .from(playerPassiveItems)
        .where(and(eq(playerPassiveItems.userId, user.id), eq(playerPassiveItems.itemId, item.id)))
        .limit(1);

      const currentQty = existing?.quantity ?? 0;
      if (currentQty >= item.maxOwned) {
        throw Object.assign(
          new Error(`Ya tienes el máximo permitido de ${item.name} (${item.maxOwned}/${item.maxOwned}).`),
          { status: 400 },
        );
      }

      const price = Math.round(item.price * cfg.inflationMultiplier * (1 - discountPct / 100));
      const w = await debitTotalFunds(tx, user.id, price);

      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${price.toLocaleString('es-ES')} GZC para comprar ${item.name}.`),
          { status: 400 },
        );
      }

      if (existing) {
        await tx
          .update(playerPassiveItems)
          .set({ quantity: existing.quantity + 1 })
          .where(eq(playerPassiveItems.id, existing.id));
      } else {
        await tx.insert(playerPassiveItems).values({
          userId: user.id,
          itemId: item.id,
          quantity: 1,
        });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'passive_item_buy',
        amount: -price,
        balanceAfter: w.balance,
        description: `Objeto pasivo: ${item.name} (+${item.incomePerHour} GZC/h)`,
        refId: item.slug,
      });

      return item;
    });

    await addXpAndPrestige(user.id, 20, purchased.prestigeBonus);
    await advanceMissionProgress(user.id, 'buy_passive_item', 1);

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ item: purchased, state });
  } catch (error) {
    handleError(res, error, 'No se pudo comprar el objeto pasivo.');
  }
});

// 7. Shop items (cosmetics, economy upgrades, clan boosts)
app.post('/api/shop/:id/buy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const shopId = Number(req.params.id);
    const user = await loadAccount(req);
    await ensureClanMembershipTable();

    const boughtItem = await db.transaction(async (tx) => {
      const [item] = await tx.select().from(shopItems).where(eq(shopItems.id, shopId)).limit(1);
      if (!item) throw Object.assign(new Error('Artículo no encontrado.'), { status: 404 });

      if (item.effectType !== 'clan_restore' && item.effectType !== 'ammo') {
        const [owned] = await tx
          .select()
          .from(inventory)
          .where(and(eq(inventory.userId, user.id), eq(inventory.shopItemId, item.id)))
          .limit(1);
        if (owned) {
          throw Object.assign(new Error('Ya posees este artículo.'), { status: 400 });
        }
      }

      const w = await debitTotalFunds(tx, user.id, item.price);

      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${item.price.toLocaleString('es-ES')} GZC.`),
          { status: 400 },
        );
      }

      if (item.effectType === 'income_cap') {
        await tx
          .update(wallets)
          .set({ incomeCapHours: sql`${wallets.incomeCapHours} + ${Number(item.effectValue)}` })
          .where(eq(wallets.userId, user.id));
      } else if (item.effectType === 'income_mult') {
        await tx
          .update(wallets)
          .set({
            incomeMultiplierPct: sql`${wallets.incomeMultiplierPct} + ${Number(item.effectValue)}`,
          })
          .where(eq(wallets.userId, user.id));
      } else if (item.effectType === 'mission_bonus') {
        await tx
          .update(wallets)
          .set({ missionBonusPct: sql`${wallets.missionBonusPct} + ${Number(item.effectValue)}` })
          .where(eq(wallets.userId, user.id));
      } else if (item.effectType === 'ammo') {
        const ammoGain = Math.max(1, Number(item.effectValue) || 100);
        await tx
          .update(profiles)
          .set({ ammo: sql`${profiles.ammo} + ${ammoGain}` })
          .where(eq(profiles.userId, user.id));
      } else if (item.effectType === 'clan_restore') {
        const [prof] = await tx
          .select()
          .from(profiles)
          .where(eq(profiles.userId, user.id))
          .for('update')
          .limit(1);
        if (!prof?.clanId) {
          throw Object.assign(new Error('Únete a un clan primero para aportar este estandarte.'), { status: 400 });
        }
        const [clanRow] = await tx
          .select()
          .from(clans)
          .where(eq(clans.id, prof.clanId))
          .for('update')
          .limit(1);
        if (!clanRow) {
          throw Object.assign(new Error('Clan no encontrado.'), { status: 404 });
        }
        const boostGzc = Math.max(5, Math.min(CLAN_DAILY_CAP, Number(item.effectValue) || 500));
        const { start: startOfDay } = getDailyResetWindow();
        const [todayRow] = await tx
          .select({ total: sql<number>`coalesce(sum(abs(${transactions.amount})), 0)::bigint` })
          .from(transactions)
          .where(
            and(
              eq(transactions.userId, user.id),
              eq(transactions.type, 'clan_invest'),
              gte(transactions.createdAt, startOfDay),
            ),
          );
        const donatedToday = Math.max(0, Number(todayRow?.total ?? 0));
        if (donatedToday + boostGzc > CLAN_DAILY_CAP) {
          throw Object.assign(
            new Error(
              `Límite diario de aportación al clan alcanzado (${donatedToday.toLocaleString('es-ES')}/${CLAN_DAILY_CAP.toLocaleString('es-ES')} GZC hoy). Vuelve mañana.`,
            ),
            { status: 400 },
          );
        }
        const [updatedClan] = await tx
          .update(clans)
          .set({
            xp: sql`${clans.xp} + ${boostGzc}`,
          })
          .where(eq(clans.id, prof.clanId))
          .returning({ xp: clans.xp });
        const nextInvested = Number(updatedClan?.xp ?? clanRow.xp + boostGzc);
        const breakdown = computeClanPassiveBreakdown(1, nextInvested);
        if (breakdown.level !== clanRow.level) {
          await tx
            .update(clans)
            .set({ level: breakdown.level })
            .where(eq(clans.id, prof.clanId));
        }
        await tx
          .insert(playerClanMemberships)
          .values({
            userId: user.id,
            clanId: prof.clanId,
            joinedInvestedBaseline: clanRow.xp,
            totalContributed: boostGzc,
            joinedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: playerClanMemberships.userId,
            set: {
              totalContributed: sql`${playerClanMemberships.totalContributed} + ${boostGzc}`,
            },
          });
        await tx.insert(transactions).values({
          userId: user.id,
          type: 'clan_invest',
          amount: -boostGzc,
          balanceAfter: w.balance,
          description: `Estandarte al ${clanRow.name}: +${boostGzc.toLocaleString('es-ES')} GZC`,
        });
      }

      const equipSlots = ['hat', 'accessory', 'shirt', 'weapon', 'pants', 'outfit'];
      if (item.effectType !== 'clan_restore' && item.effectType !== 'ammo') {
        if (equipSlots.includes(item.effectType)) {
          const sameSlotItems = await tx
            .select({ id: shopItems.id })
            .from(shopItems)
            .where(eq(shopItems.effectType, item.effectType));
          for (const slotItem of sameSlotItems) {
            await tx
              .update(inventory)
              .set({ equipped: false })
              .where(and(eq(inventory.userId, user.id), eq(inventory.shopItemId, slotItem.id)));
          }
        }
        await tx.insert(inventory).values({
          userId: user.id,
          shopItemId: item.id,
          equipped: equipSlots.includes(item.effectType),
        });
      }

      if (item.effectType === 'hat') {
        await tx.update(profiles).set({ hatStyle: item.effectValue }).where(eq(profiles.userId, user.id));
      } else if (item.effectType === 'accessory') {
        await tx.update(profiles).set({ accessory: item.effectValue }).where(eq(profiles.userId, user.id));
      } else if (item.effectType === 'shirt') {
        await tx.update(profiles).set({ shirtColor: item.effectValue }).where(eq(profiles.userId, user.id));
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'shop_buy',
        amount: -item.price,
        balanceAfter: w.balance,
        description: `Compra en tienda: ${item.name}`,
        refId: item.slug,
      });

      return item;
    });

    await addXpAndPrestige(user.id, 18, 12);
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ item: boughtItem, state });
  } catch (error) {
    handleError(res, error, 'No se pudo completar la compra.');
  }
});

app.post('/api/shop/:id/equip', requireAuth, async (req: AuthRequest, res) => {
  try {
    const shopId = Number(req.params.id);
    const user = await loadAccount(req);
    const [inv] = await db
      .select({ inv: inventory, item: shopItems })
      .from(inventory)
      .innerJoin(shopItems, eq(inventory.shopItemId, shopItems.id))
      .where(and(eq(inventory.userId, user.id), eq(inventory.shopItemId, shopId)))
      .limit(1);

    if (!inv) {
      res.status(404).json({ error: 'No posees este artículo.' });
      return;
    }

    const equipSlots = ['hat', 'accessory', 'shirt', 'weapon', 'pants', 'outfit'];
    if (equipSlots.includes(inv.item.effectType)) {
      const sameSlotItems = await db
        .select({ id: shopItems.id })
        .from(shopItems)
        .where(eq(shopItems.effectType, inv.item.effectType));
      for (const slotItem of sameSlotItems) {
        await db
          .update(inventory)
          .set({ equipped: false })
          .where(and(eq(inventory.userId, user.id), eq(inventory.shopItemId, slotItem.id)));
      }
    }

    if (inv.item.effectType === 'hat') {
      await db.update(profiles).set({ hatStyle: inv.item.effectValue }).where(eq(profiles.userId, user.id));
    } else if (inv.item.effectType === 'accessory') {
      await db.update(profiles).set({ accessory: inv.item.effectValue }).where(eq(profiles.userId, user.id));
    } else if (inv.item.effectType === 'shirt') {
      await db.update(profiles).set({ shirtColor: inv.item.effectValue }).where(eq(profiles.userId, user.id));
    }

    await db.update(inventory).set({ equipped: true }).where(eq(inventory.id, inv.inv.id));
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ state });
  } catch (error) {
    handleError(res, error, 'No se pudo equipar el artículo.');
  }
});

app.post('/api/shop/:id/unequip', requireAuth, async (req: AuthRequest, res) => {
  try {
    const shopId = Number(req.params.id);
    const user = await loadAccount(req);
    const [inv] = await db
      .select({ inv: inventory, item: shopItems })
      .from(inventory)
      .innerJoin(shopItems, eq(inventory.shopItemId, shopItems.id))
      .where(and(eq(inventory.userId, user.id), eq(inventory.shopItemId, shopId)))
      .limit(1);

    if (!inv) {
      res.status(404).json({ error: 'No posees este artículo.' });
      return;
    }

    await db.update(inventory).set({ equipped: false }).where(eq(inventory.id, inv.inv.id));
    if (inv.item.effectType === 'hat') {
      await db.update(profiles).set({ hatStyle: 'ninguno' }).where(eq(profiles.userId, user.id));
    } else if (inv.item.effectType === 'accessory') {
      await db.update(profiles).set({ accessory: 'ninguno' }).where(eq(profiles.userId, user.id));
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ state });
  } catch (error) {
    handleError(res, error, 'No se pudo quitar el artículo.');
  }
});

// 7b. Player combat death penalty (-25% coins)
app.post('/api/combat/death', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const [w] = await db.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
    if (!w) {
      res.status(404).json({ error: 'Cartera no encontrada.' });
      return;
    }

    const penalty = Math.round(w.balance * 0.25);
    let finalBalance = w.balance;

    if (penalty > 0) {
      const [updatedW] = await db
        .update(wallets)
        .set({
          balance: sql`GREATEST(0, ${wallets.balance} - ${penalty})`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();
      finalBalance = updatedW.balance;

      await db.insert(transactions).values({
        userId: user.id,
        type: 'combat_death',
        amount: -penalty,
        balanceAfter: finalBalance,
        description: `Derrota en combate (-25% del efectivo; caja fuerte a salvo)`,
      });
    }

    const live = liveClients.get(user.uid);
    if (live) {
      live.player.hp = 100;
      live.player.posX = 930;
      live.player.posY = 620;
      live.player.carId = null;
      live.player.carColor = null;
      live.player.carName = null;
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ penalty, state });
  } catch (error) {
    handleError(res, error, 'No se pudo procesar la derrota.');
  }
});

// 7b-2. Persistent ammo deduction when shooting
app.post('/api/combat/ammo/consume', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ count: z.number().int().min(1).max(20).default(1) }).safeParse(req.body);
    const count = parsed.success ? parsed.data.count : 1;
    const user = await loadAccount(req);

    const [updated] = await db
      .update(profiles)
      .set({ ammo: sql`GREATEST(0, ${profiles.ammo} - ${count})` })
      .where(and(eq(profiles.userId, user.id), gte(profiles.ammo, 1)))
      .returning({ ammo: profiles.ammo });

    if (!updated) {
      res.status(400).json({ error: 'Sin balas disponibles. Compra munición en la Tienda.', ammo: 0 });
      return;
    }
    res.json({ ammo: updated.ammo });
  } catch (error) {
    handleError(res, error, 'No se pudo descontar munición.');
  }
});

// 7b-2b. Unlimited +20 GZC reward per kill with car or firearm
app.post('/api/combat/kill-reward', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ method: z.enum(['car', 'weapon']).default('weapon') }).safeParse(req.body ?? {});
    const method = parsed.success ? parsed.data.method : 'weapon';
    const user = await loadAccount(req);
    const now = new Date();
    const reward = COMBAT_KILL_REWARD_GZC;

    const updatedWallet = await db.transaction(async (tx) => {
      const [wallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${reward}`,
          totalEarned: sql`${wallets.totalEarned} + ${reward}`,
          updatedAt: now,
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      await tx
        .update(profiles)
        .set({ lastSeenAt: now })
        .where(eq(profiles.userId, user.id));

      if (wallet) {
        await tx.insert(transactions).values({
          userId: user.id,
          type: 'combat_kill',
          amount: reward,
          balanceAfter: wallet.balance,
          description:
            method === 'car'
              ? `Eliminación con coche (+${reward} GZC)`
              : `Eliminación con arma (+${reward} GZC)`,
        });
      }

      return wallet;
    });

    await advanceMissionProgress(user.id, 'earn_gzc', reward);
    res.json({ earned: reward, balance: updatedWallet?.balance ?? 0 });
  } catch (error) {
    handleError(res, error, 'No se pudo acreditar la recompensa por eliminación.');
  }
});

// 7b-3. Fishing sessions (server-rolled catch targets + gear wear/hooks + anti-abuse + La Coracha market)
const fishingSessions = new Map<
  string,
  {
    userId: number;
    speciesSlug: string;
    weightGrams: number;
    valueGzc: number;
    minFightMs: number;
    startedAt: number;
    used: boolean;
    practice?: boolean;
  }
>();
const lastFishingCastAt = new Map<number, number>();

app.post('/api/fishing/gear/buy-rod', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ rodSlug: z.string().min(1).max(60) }).safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Caña inválida.' });
      return;
    }
    const def = FISHING_RODS_BY_SLUG.get(parsed.data.rodSlug);
    if (!def || def.price <= 0 || def.maxDurability <= 0) {
      res.status(400).json({ error: 'Esa caña no está en venta.' });
      return;
    }

    const user = await loadAccount(req);
    const now = new Date();

    const result = await db.transaction(async (tx) => {
      const [existingRod] = await tx
        .select()
        .from(playerFishingRods)
        .where(and(eq(playerFishingRods.userId, user.id), eq(playerFishingRods.rodSlug, def.slug)))
        .limit(1);

      const currentUses = Math.max(0, existingRod?.usesLeft ?? 0);
      if (currentUses >= def.maxStackDurability) {
        throw Object.assign(
          new Error(`Ya tienes el máximo de usos acumulados (${def.maxStackDurability}) para ${def.name}.`),
          { status: 400 },
        );
      }

      const debited = await debitTotalFunds(tx, user.id, def.price, now);

      if (!debited) {
        throw Object.assign(
          new Error(`Necesitas ${def.price.toLocaleString('es-ES')} GZC para comprar ${def.name}.`),
          { status: 400 },
        );
      }

      const nextUses = Math.min(def.maxStackDurability, currentUses + def.maxDurability);
      await tx
        .insert(playerFishingRods)
        .values({
          userId: user.id,
          rodSlug: def.slug,
          usesLeft: nextUses,
          maxDurability: def.maxDurability,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [playerFishingRods.userId, playerFishingRods.rodSlug],
          set: {
            usesLeft: nextUses,
            maxDurability: def.maxDurability,
            updatedAt: now,
          },
        });

      await tx
        .insert(playerFishingGear)
        .values({
          userId: user.id,
          equippedRodSlug: def.slug,
          equippedHookSlug: DEFAULT_FISHING_HOOK_SLUG,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: playerFishingGear.userId,
          set: { equippedRodSlug: def.slug, updatedAt: now },
        });

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'fishing_gear_buy',
        amount: -def.price,
        balanceAfter: debited.balance,
        description: `La Coracha: ${def.name} (${nextUses} usos)`,
        refId: def.slug,
      });

      return { nextUses };
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ rod: def, usesLeft: result.nextUses, state });
  } catch (error) {
    handleError(res, error, 'No se pudo comprar la caña.');
  }
});

app.post('/api/fishing/gear/buy-hook', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ hookSlug: z.string().min(1).max(60) }).safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Anzuelo inválido.' });
      return;
    }
    const def = FISHING_HOOKS_BY_SLUG.get(parsed.data.hookSlug);
    if (!def || def.packPrice <= 0 || def.packSize <= 0) {
      res.status(400).json({ error: 'Ese pack de anzuelos no está en venta.' });
      return;
    }

    const user = await loadAccount(req);
    const now = new Date();

    const result = await db.transaction(async (tx) => {
      const [existingHook] = await tx
        .select()
        .from(playerFishingHooks)
        .where(and(eq(playerFishingHooks.userId, user.id), eq(playerFishingHooks.hookSlug, def.slug)))
        .limit(1);

      const currentQty = Math.max(0, existingHook?.quantity ?? 0);
      if (currentQty + def.packSize > def.maxQuantity) {
        throw Object.assign(
          new Error(`No puedes llevar más de ${def.maxQuantity} uds. de ${def.name}.`),
          { status: 400 },
        );
      }

      const debited = await debitTotalFunds(tx, user.id, def.packPrice, now);

      if (!debited) {
        throw Object.assign(
          new Error(`Necesitas ${def.packPrice.toLocaleString('es-ES')} GZC para este pack de ${def.name}.`),
          { status: 400 },
        );
      }

      const nextQty = currentQty + def.packSize;
      await tx
        .insert(playerFishingHooks)
        .values({
          userId: user.id,
          hookSlug: def.slug,
          quantity: nextQty,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [playerFishingHooks.userId, playerFishingHooks.hookSlug],
          set: { quantity: nextQty, updatedAt: now },
        });

      await tx
        .insert(playerFishingGear)
        .values({
          userId: user.id,
          equippedRodSlug: DEFAULT_FISHING_ROD_SLUG,
          equippedHookSlug: def.slug,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: playerFishingGear.userId,
          set: { equippedHookSlug: def.slug, updatedAt: now },
        });

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'fishing_gear_buy',
        amount: -def.packPrice,
        balanceAfter: debited.balance,
        description: `La Coracha: pack x${def.packSize} ${def.name}`,
        refId: def.slug,
      });

      return { nextQty };
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ hook: def, quantity: result.nextQty, state });
  } catch (error) {
    handleError(res, error, 'No se pudo comprar el pack de anzuelos.');
  }
});

app.post('/api/fishing/gear/equip', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        rodSlug: z.string().min(1).max(60).optional(),
        hookSlug: z.string().min(1).max(60).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success || (!parsed.data.rodSlug && !parsed.data.hookSlug)) {
      res.status(400).json({ error: 'Equipo inválido.' });
      return;
    }

    const user = await loadAccount(req);
    const current = await fetchPlayerFishingGear(user.id);
    let nextRod = current.equippedRodSlug;
    let nextHook = current.equippedHookSlug;

    if (parsed.data.rodSlug) {
      const def = FISHING_RODS_BY_SLUG.get(parsed.data.rodSlug);
      if (!def) {
        res.status(400).json({ error: 'Caña desconocida.' });
        return;
      }
      const owned = current.rods.find((r) => r.slug === def.slug);
      if (def.maxDurability > 0 && (!owned || owned.usesLeft <= 0)) {
        res.status(400).json({ error: `No te quedan usos de ${def.name}. Cómprala en La Coracha.` });
        return;
      }
      nextRod = def.slug;
    }

    if (parsed.data.hookSlug) {
      const def = FISHING_HOOKS_BY_SLUG.get(parsed.data.hookSlug);
      if (!def) {
        res.status(400).json({ error: 'Anzuelo desconocido.' });
        return;
      }
      const owned = current.hooks.find((h) => h.slug === def.slug);
      if (def.packSize > 0 && (!owned || owned.quantity <= 0)) {
        res.status(400).json({ error: `No te quedan ${def.name}. Compra un pack en La Coracha.` });
        return;
      }
      nextHook = def.slug;
    }

    await db
      .insert(playerFishingGear)
      .values({
        userId: user.id,
        equippedRodSlug: nextRod,
        equippedHookSlug: nextHook,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: playerFishingGear.userId,
        set: { equippedRodSlug: nextRod, equippedHookSlug: nextHook, updatedAt: new Date() },
      });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ state });
  } catch (error) {
    handleError(res, error, 'No se pudo equipar el equipo de pesca.');
  }
});

app.post('/api/fishing/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const nowMs = Date.now();
    const prevCast = lastFishingCastAt.get(user.id) ?? 0;
    if (nowMs - prevCast < 1200) {
      res.status(429).json({ error: 'Espera un momento antes de volver a lanzar.' });
      return;
    }
    lastFishingCastAt.set(user.id, nowMs);

    // Invalidate any previous unused session for this user (prevents token hoarding/rerolling)
    for (const s of fishingSessions.values()) {
      if (s.userId === user.id && !s.used) {
        s.used = true;
      }
    }

    const [soldToday, fishInvValue] = await Promise.all([
      getFishSoldToday(user.id),
      getFishInventoryValue(user.id),
    ]);
    const remainingBefore = Math.max(0, FISH_DAILY_SELL_CAP - soldToday);
    if (remainingBefore <= 0) {
      res.status(400).json({
        error: `Ya has alcanzado el cupo diario de pesca (${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). No puedes pescar ni guardar más hasta las 10:00 h.`,
        capBlocked: true,
        capReadyToSell: false,
        soldToday,
        remaining: 0,
        inventoryValue: fishInvValue,
      });
      return;
    }
    if (fishInvValue >= remainingBefore) {
      res.status(400).json({
        error: `Ya tienes suficientes peces para completar el cupo diario de ${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC. Véndelos en La Coracha antes de seguir pescando.`,
        capBlocked: true,
        capReadyToSell: true,
        soldToday,
        remaining: remainingBefore,
        inventoryValue: fishInvValue,
      });
      return;
    }
    const isPractice = false;
    const now = new Date();

    const wear = isPractice
      ? await (async () => {
          const [gearRow] = await db
            .select()
            .from(playerFishingGear)
            .where(eq(playerFishingGear.userId, user.id))
            .limit(1);
          return {
            activeRodSlug: gearRow?.equippedRodSlug ?? DEFAULT_FISHING_ROD_SLUG,
            activeHookSlug: gearRow?.equippedHookSlug ?? DEFAULT_FISHING_HOOK_SLUG,
            brokeRodName: null as string | null,
            ranOutHooksName: null as string | null,
            castsSinceLegendary: gearRow?.castsSinceLegendary ?? 0,
          };
        })()
      : await db.transaction(async (tx) => {
          const [gearRow] = await tx
            .select()
            .from(playerFishingGear)
            .where(eq(playerFishingGear.userId, user.id))
            .limit(1);

          let activeRodSlug = gearRow?.equippedRodSlug ?? DEFAULT_FISHING_ROD_SLUG;
          let activeHookSlug = gearRow?.equippedHookSlug ?? DEFAULT_FISHING_HOOK_SLUG;
          let nextEquippedRod = activeRodSlug;
          let nextEquippedHook = activeHookSlug;
          let brokeRodName: string | null = null;
          let ranOutHooksName: string | null = null;

          // Consume 1 rod durability use atomically
          const rodDef = FISHING_RODS_BY_SLUG.get(activeRodSlug) ?? FISHING_RODS_BY_SLUG.get(DEFAULT_FISHING_ROD_SLUG)!;
          if (rodDef.maxDurability > 0) {
            const [updatedRod] = await tx
              .update(playerFishingRods)
              .set({
                usesLeft: sql`${playerFishingRods.usesLeft} - 1`,
                updatedAt: now,
              })
              .where(
                and(
                  eq(playerFishingRods.userId, user.id),
                  eq(playerFishingRods.rodSlug, rodDef.slug),
                  gte(playerFishingRods.usesLeft, 1),
                ),
              )
              .returning();

            if (!updatedRod) {
              activeRodSlug = DEFAULT_FISHING_ROD_SLUG;
              nextEquippedRod = DEFAULT_FISHING_ROD_SLUG;
            } else if (updatedRod.usesLeft <= 0) {
              nextEquippedRod = DEFAULT_FISHING_ROD_SLUG;
              brokeRodName = rodDef.name;
            }
          }

          // Consume 1 hook atomically
          const hookDef = FISHING_HOOKS_BY_SLUG.get(activeHookSlug) ?? FISHING_HOOKS_BY_SLUG.get(DEFAULT_FISHING_HOOK_SLUG)!;
          if (hookDef.packSize > 0) {
            const [updatedHook] = await tx
              .update(playerFishingHooks)
              .set({
                quantity: sql`${playerFishingHooks.quantity} - 1`,
                updatedAt: now,
              })
              .where(
                and(
                  eq(playerFishingHooks.userId, user.id),
                  eq(playerFishingHooks.hookSlug, hookDef.slug),
                  gte(playerFishingHooks.quantity, 1),
                ),
              )
              .returning();

            if (!updatedHook) {
              activeHookSlug = DEFAULT_FISHING_HOOK_SLUG;
              nextEquippedHook = DEFAULT_FISHING_HOOK_SLUG;
            } else if (updatedHook.quantity <= 0) {
              nextEquippedHook = DEFAULT_FISHING_HOOK_SLUG;
              ranOutHooksName = hookDef.name;
            }
          }

          if (nextEquippedRod !== gearRow?.equippedRodSlug || nextEquippedHook !== gearRow?.equippedHookSlug) {
            await tx
              .insert(playerFishingGear)
              .values({
                userId: user.id,
                equippedRodSlug: nextEquippedRod,
                equippedHookSlug: nextEquippedHook,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: playerFishingGear.userId,
                set: { equippedRodSlug: nextEquippedRod, equippedHookSlug: nextEquippedHook, updatedAt: now },
              });
          }

          const castsSinceLegendary = gearRow?.castsSinceLegendary ?? 0;
          return {
            activeRodSlug,
            activeHookSlug,
            brokeRodName,
            ranOutHooksName,
            castsSinceLegendary,
          };
        });

    const forceMegalodon = !isPractice && wear.castsSinceLegendary >= MEGALODON_PITY_THRESHOLD;
    const catchRoll = rollRandomFishCatch(wear.activeRodSlug, wear.activeHookSlug, {
      forceMegalodon,
    });
    const minFightMs = Math.max(
      1800,
      Math.floor((72 / Math.max(8, catchRoll.effectiveDifficulty.gainRate)) * 0.72 * 1000),
    );
    const token = crypto.randomUUID();
    fishingSessions.set(token, {
      userId: user.id,
      speciesSlug: catchRoll.species.slug,
      weightGrams: catchRoll.weightGrams,
      valueGzc: catchRoll.valueGzc,
      minFightMs,
      startedAt: nowMs,
      used: false,
      practice: isPractice,
    });

    if (fishingSessions.size > 600) {
      const cutoff = nowMs - 5 * 60 * 1000;
      for (const [k, s] of fishingSessions.entries()) {
        if (s.startedAt < cutoff || s.used) fishingSessions.delete(k);
      }
    }

    const fishingGear = await fetchPlayerFishingGear(user.id);
    res.json({
      token,
      species: catchRoll.species,
      weightGrams: catchRoll.weightGrams,
      valueGzc: catchRoll.valueGzc,
      effectiveDifficulty: catchRoll.effectiveDifficulty,
      effectiveTier: catchRoll.effectiveTier,
      usedRodSlug: wear.activeRodSlug,
      usedHookSlug: wear.activeHookSlug,
      brokeRodName: wear.brokeRodName,
      ranOutHooksName: wear.ranOutHooksName,
      isMegalodon: catchRoll.isMegalodon,
      practice: isPractice,
      soldToday,
      remaining: Math.max(0, FISH_DAILY_SELL_CAP - soldToday),
      fishingGear,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo iniciar la pesca.');
  }
});

app.post('/api/fishing/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ token: z.string().min(8).max(80) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Sesión de pesca inválida.' });
      return;
    }
    const user = await loadAccount(req);
    const session = fishingSessions.get(parsed.data.token);
    if (!session || session.used || session.userId !== user.id) {
      res.status(400).json({ error: 'Captura caducada o ya reclamada.' });
      return;
    }
    if (Date.now() - session.startedAt < session.minFightMs) {
      res.status(400).json({ error: 'Aún no ha terminado la pelea con el pez.' });
      return;
    }
    session.used = true;

    const species = FISH_SPECIES_BY_SLUG.get(session.speciesSlug);
    if (!species) {
      res.status(400).json({ error: 'Especie desconocida.' });
      return;
    }

    const [soldTodayNow, fishInvValueNow] = await Promise.all([
      getFishSoldToday(user.id),
      getFishInventoryValue(user.id),
    ]);
    const remainingNow = Math.max(0, FISH_DAILY_SELL_CAP - soldTodayNow);
    const capReadyNow = remainingNow > 0 && fishInvValueNow >= remainingNow;
    const isPracticeNow = session.practice || remainingNow <= 0 || capReadyNow;
    if (isPracticeNow) {
      res.json({
        caught: {
          species,
          weightGrams: session.weightGrams,
          valueGzc: 0,
        },
        practice: true,
        capReadyToSell: capReadyNow,
        inventoryValue: fishInvValueNow,
        soldToday: soldTodayNow,
        remaining: remainingNow,
      });
      return;
    }

    const now = new Date();
    await db
      .insert(playerFish)
      .values({
        userId: user.id,
        speciesSlug: species.slug,
        quantity: 1,
        bestWeightGrams: session.weightGrams,
        totalValueGzc: session.valueGzc,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [playerFish.userId, playerFish.speciesSlug],
        set: {
          quantity: sql`${playerFish.quantity} + 1`,
          bestWeightGrams: sql`GREATEST(${playerFish.bestWeightGrams}, ${session.weightGrams})`,
          totalValueGzc: sql`${playerFish.totalValueGzc} + ${session.valueGzc}`,
          updatedAt: now,
        },
      });

    const isMegalodon = species.slug === MEGALODON_SLUG;
    const isLegendary = species.rarity === 'legendario';

    // Update pity counter atomically: reset on any legendary catch, increment otherwise.
    // Note: escaping/cancelling does NOT increment the counter so players cannot spam-cancel to farm Megalodón.
    await db
      .insert(playerFishingGear)
      .values({
        userId: user.id,
        equippedRodSlug: DEFAULT_FISHING_ROD_SLUG,
        equippedHookSlug: DEFAULT_FISHING_HOOK_SLUG,
        castsSinceLegendary: isLegendary ? 0 : 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: playerFishingGear.userId,
        set: {
          castsSinceLegendary: isLegendary
            ? 0
            : sql`${playerFishingGear.castsSinceLegendary} + 1`,
          updatedAt: now,
        },
      });

    const xpGain = isMegalodon
      ? 120
      : isLegendary
        ? 40
        : species.rarity === 'epico'
          ? 24
          : species.rarity === 'normal'
            ? 12
            : 6;
    const prestigeGain = isMegalodon
      ? 100
      : isLegendary
        ? 35
        : species.rarity === 'epico'
          ? 12
          : species.rarity === 'normal'
            ? 4
            : 1;
    await addXpAndPrestige(user.id, xpGain, prestigeGain);

    if (isLegendary) {
      const [prof] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
      const formattedWeight = formatFishWeight(session.weightGrams);
      broadcastGlobal({
        type: 'world:event',
        text: isMegalodon
          ? `¡LEYENDA ABISMAL! ${prof?.nickname ?? 'Un pescador'} ha vencido y sacado al ${species.name} (${formattedWeight}) del Lago de La Coracha!`
          : `¡PESCA LEGENDARIA! ${prof?.nickname ?? 'Un pescador'} sacó un ${species.name} (${formattedWeight}) del Lago de La Coracha.`,
      });
    }

    const [state, updatedFishInv] = await Promise.all([
      getBootstrapState(user.uid, user.email),
      getFishInventoryValue(user.id),
    ]);
    const capReadyAfter = remainingNow > 0 && updatedFishInv >= remainingNow;
    res.json({
      caught: {
        species,
        weightGrams: session.weightGrams,
        valueGzc: session.valueGzc,
      },
      practice: false,
      remaining: remainingNow,
      inventoryValue: updatedFishInv,
      capReadyToSell: capReadyAfter,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo guardar el pez capturado.');
  }
});

app.post('/api/fishing/miss', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        token: z.string().min(8).max(80).optional(),
        surrender: z.boolean().optional(),
      })
      .safeParse(req.body);
    const user = await loadAccount(req);
    let sessionIsMegalodon = false;
    if (parsed.success && parsed.data.token) {
      const s = fishingSessions.get(parsed.data.token);
      if (s && s.userId === user.id) {
        sessionIsMegalodon = s.speciesSlug === MEGALODON_SLUG;
        s.used = true;
      }
    }
    if (parsed.success && parsed.data.surrender) {
      const [gearRow] = await db
        .select()
        .from(playerFishingGear)
        .where(eq(playerFishingGear.userId, user.id))
        .limit(1);
      const canResetMegalodon =
        sessionIsMegalodon || (gearRow?.castsSinceLegendary ?? 0) >= MEGALODON_PITY_THRESHOLD;
      if (canResetMegalodon) {
        const now = new Date();
        await db
          .insert(playerFishingGear)
          .values({
            userId: user.id,
            equippedRodSlug: DEFAULT_FISHING_ROD_SLUG,
            equippedHookSlug: DEFAULT_FISHING_HOOK_SLUG,
            castsSinceLegendary: 0,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: playerFishingGear.userId,
            set: {
              castsSinceLegendary: 0,
              updatedAt: now,
            },
          });
        const fishingGear = await fetchPlayerFishingGear(user.id);
        res.json({ ok: true, surrenderedMegalodon: true, fishingGear });
        return;
      }
    }
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Error cerrando intento de pesca.');
  }
});

async function getFishSoldToday(
  userId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await client
    .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'fish_sale'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

app.get('/api/fishing/sell-status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const [earnedToday, inventoryValue] = await Promise.all([
      getFishSoldToday(user.id),
      getFishInventoryValue(user.id),
    ]);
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
  } catch (error) {
    handleError(res, error, 'No se pudo consultar el límite diario de pesca.');
  }
});

app.post('/api/fishing/sell', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        speciesSlug: z.string().min(1).max(60).nullable().optional(),
        quantity: z.number().int().min(1).max(999).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Solicitud de venta inválida.' });
      return;
    }

    const user = await loadAccount(req);
    const { speciesSlug, quantity } = parsed.data;
    const now = new Date();

    const sale = await db.transaction(async (tx) => {
      const soldToday = await getFishSoldToday(user.id, tx);
      const remainingCap = Math.max(0, FISH_DAILY_SELL_CAP - soldToday);
      if (remainingCap <= 0) {
        throw Object.assign(
          new Error(
            `Has alcanzado el límite diario de venta de pesca (${FISH_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy). Puedes seguir pescando y vender el resto mañana.`,
          ),
          { status: 400 },
        );
      }

      const rows = await tx
        .select()
        .from(playerFish)
        .where(
          speciesSlug
            ? and(eq(playerFish.userId, user.id), eq(playerFish.speciesSlug, speciesSlug))
            : eq(playerFish.userId, user.id),
        );

      const nonEmpty = rows.filter((r) => r.quantity > 0);
      if (nonEmpty.length === 0) {
        throw Object.assign(new Error('No tienes peces para vender en La Coracha.'), { status: 400 });
      }

      let budget = remainingCap;
      let soldCount = 0;
      let totalGzc = 0;
      let skippedCount = 0;
      const leftoverRows: Array<{ row: (typeof nonEmpty)[number]; requestedLeft: number; stackVal: number }> = [];

      for (const row of nonEmpty) {
        const requestedQty = speciesSlug && quantity ? Math.min(row.quantity, quantity) : row.quantity;
        if (requestedQty <= 0) continue;

        const stackVal = Number(row.totalValueGzc ?? 0);
        const unitApprox = Math.max(1, Math.round(stackVal / row.quantity));

        let sellQty = 0;
        let payout = 0;
        if (requestedQty >= row.quantity && stackVal <= budget) {
          sellQty = row.quantity;
          payout = stackVal;
        } else {
          const maxUnits = Math.min(requestedQty, Math.floor(budget / unitApprox));
          if (maxUnits > 0) {
            sellQty = maxUnits;
            payout =
              sellQty >= row.quantity
                ? stackVal
                : Math.max(1, Math.round((stackVal / row.quantity) * sellQty));
            while (sellQty > 0 && payout > budget) {
              sellQty -= 1;
              payout =
                sellQty <= 0
                  ? 0
                  : Math.max(1, Math.round((stackVal / row.quantity) * sellQty));
            }
          }
        }

        const requestedLeft = requestedQty - sellQty;
        if (sellQty <= 0 || payout <= 0) {
          leftoverRows.push({ row, requestedLeft: requestedQty, stackVal });
          continue;
        }

        budget -= payout;
        soldCount += sellQty;
        totalGzc += payout;

        const leftQty = row.quantity - sellQty;
        const leftVal = Math.max(0, stackVal - payout);
        if (leftQty <= 0) {
          await tx.delete(playerFish).where(eq(playerFish.id, row.id));
        } else {
          await tx
            .update(playerFish)
            .set({
              quantity: leftQty,
              totalValueGzc: leftVal,
              updatedAt: now,
            })
            .where(eq(playerFish.id, row.id));
          if (requestedLeft > 0) {
            leftoverRows.push({
              row: { ...row, quantity: leftQty, totalValueGzc: leftVal },
              requestedLeft,
              stackVal: leftVal,
            });
          }
        }
      }

      // Exact-cap top-up: if budget > 0 remains (e.g. 9,980 / 10,000), consume 1 cheapest
      // requested fish for exactly `budget` GZC so the player NEVER gets stuck short of 10,000.
      if (budget > 0 && leftoverRows.length > 0) {
        leftoverRows.sort((a, b) => {
          const ua = a.stackVal / Math.max(1, a.row.quantity);
          const ub = b.stackVal / Math.max(1, b.row.quantity);
          return ua - ub;
        });
        const topUp = leftoverRows[0];
        const payout = budget;
        budget = 0;
        soldCount += 1;
        totalGzc += payout;
        const leftQty = topUp.row.quantity - 1;
        const leftVal = Math.max(0, topUp.stackVal - Math.max(1, Math.round(topUp.stackVal / Math.max(1, topUp.row.quantity))));
        if (leftQty <= 0) {
          await tx.delete(playerFish).where(eq(playerFish.id, topUp.row.id));
        } else {
          await tx
            .update(playerFish)
            .set({
              quantity: leftQty,
              totalValueGzc: leftVal,
              updatedAt: now,
            })
            .where(eq(playerFish.id, topUp.row.id));
        }
        topUp.requestedLeft = Math.max(0, topUp.requestedLeft - 1);
      }

      for (const lr of leftoverRows) {
        skippedCount += lr.requestedLeft;
      }

      if (soldCount <= 0 || totalGzc <= 0) {
        throw Object.assign(
          new Error('No tienes peces válidos para vender.'),
          { status: 400 },
        );
      }

      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${totalGzc}`,
          totalEarned: sql`${wallets.totalEarned} + ${totalGzc}`,
          updatedAt: now,
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'fish_sale',
        amount: totalGzc,
        balanceAfter: updatedWallet.balance,
        description: `Lonja de La Coracha: venta de ${soldCount} ${soldCount === 1 ? 'pez' : 'peces'} (+${totalGzc} GZC)`,
        refId: speciesSlug ?? 'all-fish',
      });

      const earnedToday = soldToday + totalGzc;
      const remaining = Math.max(0, FISH_DAILY_SELL_CAP - earnedToday);
      const inventoryValue = await getFishInventoryValue(user.id, tx);
      return {
        soldCount,
        totalGzc,
        skippedCount,
        earnedToday,
        dailyCap: FISH_DAILY_SELL_CAP,
        remaining,
        inventoryValue,
        capReadyToSell: remaining > 0 && inventoryValue >= remaining,
        hitCap: remaining <= 0,
      };
    });

    await advanceMissionProgress(user.id, 'earn_gzc', sale.totalGzc);
    await addXpAndPrestige(user.id, Math.max(4, Math.floor(sale.soldCount * 3)), Math.max(1, Math.floor(sale.totalGzc / 250)));

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ...sale, state });
  } catch (error) {
    handleError(res, error, 'No se pudieron vender los peces en La Coracha.');
  }
});

// 7b-4. Hunting sessions & shop (3 shotguns + ammo at 8 GZC/bullet; odds untouched)
const huntingSessions = new Map<
  string,
  {
    userId: number;
    speciesSlug: string;
    weightGrams: number;
    valueGzc: number;
    loadedAmmo: number;
    startedAt: number;
    used: boolean;
    practice?: boolean;
  }
>();

app.post('/api/hunting/gear/buy-shotgun', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ shotgunSlug: z.string().min(1).max(60) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Escopeta inválida.' });
      return;
    }
    const def = HUNTING_SHOTGUNS_BY_SLUG.get(parsed.data.shotgunSlug);
    if (!def || def.price <= 0) {
      res.status(400).json({ error: 'Esa escopeta no está a la venta.' });
      return;
    }

    const user = await loadAccount(req);
    const now = new Date();

    const nextUses = await db.transaction(async (tx) => {
      const [already] = await tx
        .select()
        .from(playerHuntingShotguns)
        .where(
          and(
            eq(playerHuntingShotguns.userId, user.id),
            eq(playerHuntingShotguns.shotgunSlug, def.slug),
          ),
        )
        .limit(1);

      const currentUses = Math.max(0, already?.usesLeft ?? 0);
      if (def.maxDurability > 0 && currentUses + def.maxDurability > def.maxStackDurability) {
        throw Object.assign(
          new Error(`No puedes acumular más de ${def.maxStackDurability} usos de ${def.name}.`),
          { status: 400 },
        );
      }

      const updatedWallet = await debitTotalFunds(tx, user.id, def.price, now);

      if (!updatedWallet) {
        throw Object.assign(
          new Error(`Necesitas ${def.price.toLocaleString('es-ES')} GZC para comprar ${def.name}.`),
          { status: 400 },
        );
      }

      const totalUses = currentUses + def.maxDurability;
      await tx
        .insert(playerHuntingShotguns)
        .values({
          userId: user.id,
          shotgunSlug: def.slug,
          usesLeft: totalUses,
          maxDurability: def.maxDurability,
          ownedAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [playerHuntingShotguns.userId, playerHuntingShotguns.shotgunSlug],
          set: {
            usesLeft: totalUses,
            maxDurability: def.maxDurability,
            updatedAt: now,
          },
        });

      await tx
        .insert(playerHuntingGear)
        .values({
          userId: user.id,
          equippedShotgunSlug: def.slug,
          ammo: HUNTING_AMMO_STARTER_QTY,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: playerHuntingGear.userId,
          set: { equippedShotgunSlug: def.slug, updatedAt: now },
        });

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'hunting_gear_buy',
        amount: -def.price,
        balanceAfter: updatedWallet.balance,
        refId: def.slug,
        description: `Compra escopeta: ${def.name} (${def.capacity} balas, +${def.maxDurability} usos)`,
      });

      return totalUses;
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, usesLeft: nextUses, state });
  } catch (error) {
    handleError(res, error, 'No se pudo comprar la escopeta.');
  }
});

app.post('/api/hunting/gear/buy-ammo', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({ quantity: z.number().int().min(1).max(100) })
      .safeParse(req.body);
    if (!parsed.success || !HUNTING_AMMO_PACKS.includes(parsed.data.quantity as (typeof HUNTING_AMMO_PACKS)[number])) {
      res.status(400).json({ error: 'Cantidad de balas inválida.' });
      return;
    }
    const qty = parsed.data.quantity;
    const cost = qty * HUNTING_AMMO_UNIT_PRICE;
    const user = await loadAccount(req);
    const now = new Date();

    const nextAmmo = await db.transaction(async (tx) => {
      let [gearRow] = await tx
        .select()
        .from(playerHuntingGear)
        .where(eq(playerHuntingGear.userId, user.id))
        .limit(1);

      if (!gearRow) {
        const [inserted] = await tx
          .insert(playerHuntingGear)
          .values({
            userId: user.id,
            equippedShotgunSlug: DEFAULT_HUNTING_SHOTGUN_SLUG,
            ammo: HUNTING_AMMO_STARTER_QTY,
            updatedAt: now,
          })
          .onConflictDoNothing()
          .returning();
        gearRow =
          inserted ??
          (
            await tx
              .select()
              .from(playerHuntingGear)
              .where(eq(playerHuntingGear.userId, user.id))
              .limit(1)
          )[0];
      }

      const currentAmmo = gearRow?.ammo ?? 0;
      if (currentAmmo + qty > HUNTING_AMMO_MAX_STOCK) {
        throw Object.assign(
          new Error(`Máximo ${HUNTING_AMMO_MAX_STOCK} cartuchos en el zurrón.`),
          { status: 400 },
        );
      }

      const updatedWallet = await debitTotalFunds(tx, user.id, cost, now);

      if (!updatedWallet) {
        throw Object.assign(
          new Error(`Necesitas ${cost.toLocaleString('es-ES')} GZC para comprar ${qty} ${qty === 1 ? 'bala' : 'balas'}.`),
          { status: 400 },
        );
      }

      const [updatedGear] = await tx
        .update(playerHuntingGear)
        .set({
          ammo: sql`${playerHuntingGear.ammo} + ${qty}`,
          updatedAt: now,
        })
        .where(eq(playerHuntingGear.userId, user.id))
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'hunting_ammo_buy',
        amount: -cost,
        balanceAfter: updatedWallet.balance,
        refId: `ammo-${qty}`,
        description: `Compra cartuchos de caza x${qty} (${HUNTING_AMMO_UNIT_PRICE} GZC/bala)`,
      });

      return updatedGear?.ammo ?? currentAmmo + qty;
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, ammo: nextAmmo, cost, state });
  } catch (error) {
    handleError(res, error, 'No se pudieron comprar cartuchos.');
  }
});

app.post('/api/hunting/gear/equip', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ shotgunSlug: z.string().min(1).max(60) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Escopeta inválida.' });
      return;
    }
    const def = HUNTING_SHOTGUNS_BY_SLUG.get(parsed.data.shotgunSlug);
    if (!def) {
      res.status(400).json({ error: 'Escopeta desconocida.' });
      return;
    }
    const user = await loadAccount(req);
    const now = new Date();

    if (def.slug !== DEFAULT_HUNTING_SHOTGUN_SLUG) {
      const [owned] = await db
        .select()
        .from(playerHuntingShotguns)
        .where(
          and(
            eq(playerHuntingShotguns.userId, user.id),
            eq(playerHuntingShotguns.shotgunSlug, def.slug),
            gte(playerHuntingShotguns.usesLeft, 1),
          ),
        )
        .limit(1);
      if (!owned) {
        res.status(400).json({ error: `No te quedan usos de ${def.name}. Cómprala en la Armería de La Coracha.` });
        return;
      }
    }

    await db
      .insert(playerHuntingGear)
      .values({
        userId: user.id,
        equippedShotgunSlug: def.slug,
        ammo: HUNTING_AMMO_STARTER_QTY,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: playerHuntingGear.userId,
        set: { equippedShotgunSlug: def.slug, updatedAt: now },
      });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, state });
  } catch (error) {
    handleError(res, error, 'No se pudo equipar la escopeta.');
  }
});

app.post('/api/hunting/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const now = new Date();

    // Ensure hunting gear row exists
    await fetchPlayerHuntingGear(user.id);
    const [soldToday, huntInvValue] = await Promise.all([
      getHuntSoldToday(user.id),
      getHuntInventoryValue(user.id),
    ]);
    const remainingBefore = Math.max(0, HUNT_DAILY_SELL_CAP - soldToday);
    if (remainingBefore <= 0) {
      res.status(400).json({
        error: `Ya has alcanzado el cupo diario de caza (${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). No puedes cazar ni guardar más hasta las 10:00 h.`,
        capBlocked: true,
        capReadyToSell: false,
        soldToday,
        remaining: 0,
        inventoryValue: huntInvValue,
      });
      return;
    }
    if (huntInvValue >= remainingBefore) {
      res.status(400).json({
        error: `Ya tienes suficientes piezas para completar el cupo diario de ${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC. Véndelas en La Coracha antes de seguir cazando.`,
        capBlocked: true,
        capReadyToSell: true,
        soldToday,
        remaining: remainingBefore,
        inventoryValue: huntInvValue,
      });
      return;
    }
    const isPractice = false;

    const startResult = isPractice
      ? await (async () => {
          const [row] = await db
            .select()
            .from(playerHuntingGear)
            .where(eq(playerHuntingGear.userId, user.id))
            .limit(1);
          const activeSlug = row?.equippedShotgunSlug ?? DEFAULT_HUNTING_SHOTGUN_SLUG;
          const activeDef = HUNTING_SHOTGUNS_BY_SLUG.get(activeSlug) ?? HUNTING_SHOTGUNS[0];
          return {
            loadedAmmo: activeDef.capacity,
            usedShotgunSlug: activeSlug,
            brokeShotgunName: null as string | null,
          };
        })()
      : await db.transaction(async (tx) => {
          const [row] = await tx
            .select()
            .from(playerHuntingGear)
            .where(eq(playerHuntingGear.userId, user.id))
            .limit(1);

          const available = Math.max(0, row?.ammo ?? 0);
          if (available <= 0) {
            throw Object.assign(
              new Error('No tienes balas. Compra cartuchos en la Tienda de Caza de La Coracha.'),
              { status: 400 },
            );
          }

          let activeSlug = row?.equippedShotgunSlug ?? DEFAULT_HUNTING_SHOTGUN_SLUG;
          let activeDef = HUNTING_SHOTGUNS_BY_SLUG.get(activeSlug) ?? HUNTING_SHOTGUNS[0];
          let brokeShotgunName: string | null = null;
          let shouldResetEquipped = false;

          if (activeDef.maxDurability > 0) {
            const [decremented] = await tx
              .update(playerHuntingShotguns)
              .set({
                usesLeft: sql`${playerHuntingShotguns.usesLeft} - 1`,
                updatedAt: now,
              })
              .where(
                and(
                  eq(playerHuntingShotguns.userId, user.id),
                  eq(playerHuntingShotguns.shotgunSlug, activeDef.slug),
                  gte(playerHuntingShotguns.usesLeft, 1),
                ),
              )
              .returning();

            if (!decremented) {
              activeSlug = DEFAULT_HUNTING_SHOTGUN_SLUG;
              activeDef = HUNTING_SHOTGUNS[0];
              shouldResetEquipped = true;
            } else if (decremented.usesLeft <= 0) {
              brokeShotgunName = activeDef.name;
              shouldResetEquipped = true;
            }
          }

          const toLoad = Math.min(activeDef.capacity, available);
          const [updated] = await tx
            .update(playerHuntingGear)
            .set({
              ammo: sql`${playerHuntingGear.ammo} - ${toLoad}`,
              ...(shouldResetEquipped ? { equippedShotgunSlug: DEFAULT_HUNTING_SHOTGUN_SLUG } : {}),
              updatedAt: now,
            })
            .where(and(eq(playerHuntingGear.userId, user.id), gte(playerHuntingGear.ammo, toLoad)))
            .returning();

          if (!updated) {
            throw Object.assign(
              new Error('No tienes balas suficientes. Compra cartuchos en La Coracha.'),
              { status: 400 },
            );
          }
          return { loadedAmmo: toLoad, usedShotgunSlug: activeSlug, brokeShotgunName };
        });

    const huntRoll = rollRandomHuntCatch();
    const token = crypto.randomUUID();
    huntingSessions.set(token, {
      userId: user.id,
      speciesSlug: huntRoll.species.slug,
      weightGrams: huntRoll.weightGrams,
      valueGzc: huntRoll.valueGzc,
      loadedAmmo: startResult.loadedAmmo,
      startedAt: Date.now(),
      used: false,
      practice: isPractice,
    });

    if (huntingSessions.size > 600) {
      const cutoff = Date.now() - 5 * 60 * 1000;
      for (const [k, s] of huntingSessions.entries()) {
        if (s.startedAt < cutoff || s.used) huntingSessions.delete(k);
      }
    }

    const huntingGear = await fetchPlayerHuntingGear(user.id);
    res.json({
      token,
      species: huntRoll.species,
      weightGrams: huntRoll.weightGrams,
      valueGzc: huntRoll.valueGzc,
      loadedAmmo: startResult.loadedAmmo,
      usedShotgunSlug: startResult.usedShotgunSlug,
      brokeShotgunName: startResult.brokeShotgunName,
      practice: isPractice,
      soldToday,
      remaining: Math.max(0, HUNT_DAILY_SELL_CAP - soldToday),
      inventoryValue: huntInvValue,
      capReadyToSell: false,
      huntingGear,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo iniciar la cacería.');
  }
});

app.post('/api/hunting/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        token: z.string().min(8).max(80),
        shotsFired: z.number().int().min(1).max(10).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Sesión de caza inválida.' });
      return;
    }
    const user = await loadAccount(req);
    const session = huntingSessions.get(parsed.data.token);
    if (!session || session.used || session.userId !== user.id) {
      res.status(400).json({ error: 'Pieza de caza caducada o ya cobrada.' });
      return;
    }
    if (Date.now() - session.startedAt < 1400) {
      res.status(400).json({ error: 'Aún no has fijado el blanco con suficiente precisión.' });
      return;
    }
    session.used = true;

    const species = HUNT_SPECIES_BY_SLUG.get(session.speciesSlug);
    if (!species) {
      res.status(400).json({ error: 'Especie cinegética desconocida.' });
      return;
    }

    const [soldTodayNow, huntInvValueNow] = await Promise.all([
      getHuntSoldToday(user.id),
      getHuntInventoryValue(user.id),
    ]);
    const remainingNow = Math.max(0, HUNT_DAILY_SELL_CAP - soldTodayNow);
    const capReadyNow = remainingNow > 0 && huntInvValueNow >= remainingNow;
    const isPracticeNow = session.practice || remainingNow <= 0 || capReadyNow;
    if (isPracticeNow) {
      let huntingGear = undefined;
      if (!session.practice && session.loadedAmmo > 0) {
        await db
          .update(playerHuntingGear)
          .set({
            ammo: sql`${playerHuntingGear.ammo} + ${session.loadedAmmo}`,
            updatedAt: new Date(),
          })
          .where(eq(playerHuntingGear.userId, user.id));
        huntingGear = await fetchPlayerHuntingGear(user.id);
      }
      res.json({
        caught: {
          species,
          weightGrams: session.weightGrams,
          valueGzc: 0,
        },
        practice: true,
        capReadyToSell: capReadyNow,
        inventoryValue: huntInvValueNow,
        soldToday: soldTodayNow,
        remaining: remainingNow,
        ...(huntingGear ? { huntingGear } : {}),
      });
      return;
    }

    const now = new Date();
    const clampedShots = Math.max(1, Math.min(session.loadedAmmo, parsed.data.shotsFired ?? 1));
    const refundAmmo = Math.max(0, session.loadedAmmo - clampedShots);

    if (refundAmmo > 0) {
      await db
        .update(playerHuntingGear)
        .set({
          ammo: sql`${playerHuntingGear.ammo} + ${refundAmmo}`,
          updatedAt: now,
        })
        .where(eq(playerHuntingGear.userId, user.id));
    }

    await db
      .insert(playerHunt)
      .values({
        userId: user.id,
        speciesSlug: species.slug,
        quantity: 1,
        bestWeightGrams: session.weightGrams,
        totalValueGzc: session.valueGzc,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [playerHunt.userId, playerHunt.speciesSlug],
        set: {
          quantity: sql`${playerHunt.quantity} + 1`,
          bestWeightGrams: sql`GREATEST(${playerHunt.bestWeightGrams}, ${session.weightGrams})`,
          totalValueGzc: sql`${playerHunt.totalValueGzc} + ${session.valueGzc}`,
          updatedAt: now,
        },
      });

    const xpGain =
      species.rarity === 'mitico'
        ? 85
        : species.rarity === 'legendario'
          ? 50
          : species.rarity === 'epico'
            ? 30
            : species.rarity === 'normal'
              ? 16
              : 8;
    const prestigeGain =
      species.rarity === 'mitico'
        ? 75
        : species.rarity === 'legendario'
          ? 45
          : species.rarity === 'epico'
            ? 18
            : species.rarity === 'normal'
              ? 6
              : 2;
    await addXpAndPrestige(user.id, xpGain, prestigeGain);

    if (species.rarity === 'legendario' || species.rarity === 'mitico') {
      const [prof] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
      broadcastGlobal({
        type: 'world:event',
        text:
          species.rarity === 'mitico'
            ? `¡EVENTO MÍTICO! ${prof?.nickname ?? 'Un cazador'} ha sobrevivido y abatido a ${species.name} (${(session.weightGrams / 1000).toFixed(1)} kg) en el Pinar de Alcalá.`
            : `¡GRAN CACERÍA! ${prof?.nickname ?? 'Un cazador'} ha abatido un majestuoso ${species.name} (${(session.weightGrams / 1000).toFixed(1)} kg) en el Pinar de Alcalá.`,
      });
    }

    const [state, updatedHuntInv, huntingGear] = await Promise.all([
      getBootstrapState(user.uid, user.email),
      getHuntInventoryValue(user.id),
      fetchPlayerHuntingGear(user.id),
    ]);
    const capReadyAfter = remainingNow > 0 && updatedHuntInv >= remainingNow;
    res.json({
      caught: {
        species,
        weightGrams: session.weightGrams,
        valueGzc: session.valueGzc,
      },
      practice: false,
      remaining: remainingNow,
      inventoryValue: updatedHuntInv,
      capReadyToSell: capReadyAfter,
      huntingGear,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo registrar la pieza cazada.');
  }
});

app.post('/api/hunting/miss', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        token: z.string().min(8).max(80),
        shotsFired: z.number().int().min(0).max(10).optional(),
      })
      .safeParse(req.body);
    let huntingGear = undefined;
    if (parsed.success) {
      const s = huntingSessions.get(parsed.data.token);
      const user = await loadAccount(req);
      if (s && !s.used && s.userId === user.id) {
        s.used = true;
        if (!s.practice) {
          const shotsFired = Math.max(0, Math.min(s.loadedAmmo, parsed.data.shotsFired ?? s.loadedAmmo));
          const refundAmmo = Math.max(0, s.loadedAmmo - shotsFired);
          if (refundAmmo > 0) {
            await db
              .update(playerHuntingGear)
              .set({
                ammo: sql`${playerHuntingGear.ammo} + ${refundAmmo}`,
                updatedAt: new Date(),
              })
              .where(eq(playerHuntingGear.userId, user.id));
          }
        }
        huntingGear = await fetchPlayerHuntingGear(user.id);
      }
    }
    res.json({ ok: true, huntingGear });
  } catch (error) {
    handleError(res, error, 'Error cerrando lance de caza.');
  }
});

async function getHuntSoldToday(
  userId: number,
  client: Pick<typeof db, 'select'> = db,
): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await client
    .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'hunt_sale'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

app.get('/api/hunting/sell-status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const [earnedToday, inventoryValue] = await Promise.all([
      getHuntSoldToday(user.id),
      getHuntInventoryValue(user.id),
    ]);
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
  } catch (error) {
    handleError(res, error, 'No se pudo consultar el límite diario de caza.');
  }
});

app.post('/api/hunting/sell', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        speciesSlug: z.string().min(1).max(60).nullable().optional(),
        quantity: z.number().int().min(1).max(999).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Solicitud de venta de caza inválida.' });
      return;
    }

    const user = await loadAccount(req);
    const { speciesSlug, quantity } = parsed.data;
    const now = new Date();

    const sale = await db.transaction(async (tx) => {
      const soldToday = await getHuntSoldToday(user.id, tx);
      const remainingCap = Math.max(0, HUNT_DAILY_SELL_CAP - soldToday);
      if (remainingCap <= 0) {
        throw Object.assign(
          new Error(
            `Has alcanzado el límite diario de venta de caza (${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy). Puedes seguir cazando y vender el resto mañana.`,
          ),
          { status: 400 },
        );
      }

      const rows = await tx
        .select()
        .from(playerHunt)
        .where(
          speciesSlug
            ? and(eq(playerHunt.userId, user.id), eq(playerHunt.speciesSlug, speciesSlug))
            : eq(playerHunt.userId, user.id),
        );

      const nonEmpty = rows.filter((r) => r.quantity > 0);
      if (nonEmpty.length === 0) {
        throw Object.assign(new Error('No tienes piezas de caza para vender en La Coracha.'), { status: 400 });
      }

      let budget = remainingCap;
      let soldCount = 0;
      let totalGzc = 0;
      let skippedCount = 0;
      const leftoverRows: Array<{ row: (typeof nonEmpty)[number]; requestedLeft: number; stackVal: number }> = [];

      for (const row of nonEmpty) {
        const requestedQty = speciesSlug && quantity ? Math.min(row.quantity, quantity) : row.quantity;
        if (requestedQty <= 0) continue;

        const stackVal = Number(row.totalValueGzc ?? 0);
        const unitApprox = Math.max(1, Math.round(stackVal / row.quantity));

        let sellQty = 0;
        let payout = 0;
        if (requestedQty >= row.quantity && stackVal <= budget) {
          sellQty = row.quantity;
          payout = stackVal;
        } else {
          const maxUnits = Math.min(requestedQty, Math.floor(budget / unitApprox));
          if (maxUnits > 0) {
            sellQty = maxUnits;
            payout =
              sellQty >= row.quantity
                ? stackVal
                : Math.max(1, Math.round((stackVal / row.quantity) * sellQty));
            while (sellQty > 0 && payout > budget) {
              sellQty -= 1;
              payout =
                sellQty <= 0
                  ? 0
                  : Math.max(1, Math.round((stackVal / row.quantity) * sellQty));
            }
          }
        }

        const requestedLeft = requestedQty - sellQty;
        if (sellQty <= 0 || payout <= 0) {
          leftoverRows.push({ row, requestedLeft: requestedQty, stackVal });
          continue;
        }

        budget -= payout;
        soldCount += sellQty;
        totalGzc += payout;

        const leftQty = row.quantity - sellQty;
        const leftVal = Math.max(0, stackVal - payout);
        if (leftQty <= 0) {
          await tx.delete(playerHunt).where(eq(playerHunt.id, row.id));
        } else {
          await tx
            .update(playerHunt)
            .set({
              quantity: leftQty,
              totalValueGzc: leftVal,
              updatedAt: now,
            })
            .where(eq(playerHunt.id, row.id));
          if (requestedLeft > 0) {
            leftoverRows.push({
              row: { ...row, quantity: leftQty, totalValueGzc: leftVal },
              requestedLeft,
              stackVal: leftVal,
            });
          }
        }
      }

      // Exact-cap top-up: if budget > 0 remains (e.g. 9,980 / 10,000), consume 1 cheapest
      // requested piece for exactly `budget` GZC so the player reaches 10,000 cleanly.
      if (budget > 0 && leftoverRows.length > 0) {
        leftoverRows.sort((a, b) => {
          const ua = a.stackVal / Math.max(1, a.row.quantity);
          const ub = b.stackVal / Math.max(1, b.row.quantity);
          return ua - ub;
        });
        const topUp = leftoverRows[0];
        const payout = budget;
        budget = 0;
        soldCount += 1;
        totalGzc += payout;
        const leftQty = topUp.row.quantity - 1;
        const leftVal = Math.max(0, topUp.stackVal - Math.max(1, Math.round(topUp.stackVal / Math.max(1, topUp.row.quantity))));
        if (leftQty <= 0) {
          await tx.delete(playerHunt).where(eq(playerHunt.id, topUp.row.id));
        } else {
          await tx
            .update(playerHunt)
            .set({
              quantity: leftQty,
              totalValueGzc: leftVal,
              updatedAt: now,
            })
            .where(eq(playerHunt.id, topUp.row.id));
        }
        topUp.requestedLeft = Math.max(0, topUp.requestedLeft - 1);
      }

      for (const lr of leftoverRows) {
        skippedCount += lr.requestedLeft;
      }

      if (soldCount <= 0 || totalGzc <= 0) {
        throw Object.assign(
          new Error('No tienes piezas de caza válidas para vender.'),
          { status: 400 },
        );
      }

      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${totalGzc}`,
          totalEarned: sql`${wallets.totalEarned} + ${totalGzc}`,
          updatedAt: now,
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'hunt_sale',
        amount: totalGzc,
        balanceAfter: updatedWallet.balance,
        description: `Puesto de La Coracha: venta de ${soldCount} ${soldCount === 1 ? 'pieza' : 'piezas'} de caza (+${totalGzc} GZC)`,
        refId: speciesSlug ?? 'all-game',
      });

      const earnedToday = soldToday + totalGzc;
      const remaining = Math.max(0, HUNT_DAILY_SELL_CAP - earnedToday);
      const inventoryValue = await getHuntInventoryValue(user.id, tx);
      return {
        soldCount,
        totalGzc,
        skippedCount,
        earnedToday,
        dailyCap: HUNT_DAILY_SELL_CAP,
        remaining,
        inventoryValue,
        capReadyToSell: remaining > 0 && inventoryValue >= remaining,
        hitCap: remaining <= 0,
      };
    });

    await advanceMissionProgress(user.id, 'earn_gzc', sale.totalGzc);
    await addXpAndPrestige(user.id, Math.max(4, Math.floor(sale.soldCount * 4)), Math.max(1, Math.floor(sale.totalGzc / 200)));

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ...sale, state });
  } catch (error) {
    handleError(res, error, 'No se pudieron vender las piezas de caza en La Coracha.');
  }
});

// 7c. Parque de Atracciones (server-validated dodge mini-games with daily cap & cooldown)
const fairgroundRuns = new Map<string, { userId: number; rideId: string; startedAt: number; used: boolean }>();
const fairgroundLastReward = new Map<number, number>();

async function getChurchDonatedToday(userId: number): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(abs(${transactions.amount})), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'church_donation'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

async function buildChurchStatusPayload(userId: number) {
  const [donatedToday, devotion] = await Promise.all([
    getChurchDonatedToday(userId),
    computeAllChurchDevotion(),
  ]);
  const mine = devotion.byUserId.get(userId);
  return {
    donatedToday,
    dailyCap: CHURCH_DAILY_CAP,
    step: CHURCH_DONATION_STEP,
    minDonation: CHURCH_DONATION_MIN,
    maxSingleDonation: CHURCH_DONATION_MAX_SINGLE,
    rankMinDonation: CHURCH_RANK_MIN_DONATION,
    me: {
      totalDonated: mine?.totalDonated ?? 0,
      donationsCount: mine?.donationsCount ?? 0,
      rank: mine?.rank ?? null,
      title: mine?.title ?? 'Visitante',
      basePerHour: mine?.basePerHour ?? 0,
      rankBonusPerHour: mine?.rankBonusPerHour ?? 0,
      totalPerHour: mine?.totalPerHour ?? 0,
    },
    devotees: devotion.entries.slice(0, 30),
  };
}

app.get('/api/church/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const church = await buildChurchStatusPayload(user.id);
    res.json(church);
  } catch (error) {
    handleError(res, error, 'No se pudo cargar la Iglesia de la Victoria.');
  }
});

app.post('/api/church/donate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const parsed = z
      .object({
        amount: z.number().int().min(CHURCH_DONATION_MIN).max(CHURCH_DONATION_MAX_SINGLE),
        churchName: z
          .enum(['Iglesia de la Victoria', 'Iglesia de San Jorge'])
          .optional()
          .default('Iglesia de la Victoria'),
      })
      .safeParse(req.body);

    if (!parsed.success || parsed.data.amount % CHURCH_DONATION_STEP !== 0) {
      res.status(400).json({
        error: `La ofrenda debe ser un múltiplo de ${CHURCH_DONATION_STEP} GZC (entre ${CHURCH_DONATION_MIN} y ${CHURCH_DONATION_MAX_SINGLE} GZC por vez).`,
      });
      return;
    }

    const { amount, churchName } = parsed.data;
    const { start: startOfDay } = getDailyResetWindow();

    await db.transaction(async (tx) => {
      const [todayRow] = await tx
        .select({ total: sql<number>`coalesce(sum(abs(${transactions.amount})), 0)::bigint` })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'church_donation'),
            gte(transactions.createdAt, startOfDay),
          ),
        );
      const donatedToday = Math.max(0, Number(todayRow?.total ?? 0));
      if (donatedToday + amount > CHURCH_DAILY_CAP) {
        throw new Error(
          `Límite diario de ofrenda alcanzado (${donatedToday.toLocaleString('es-ES')}/${CHURCH_DAILY_CAP.toLocaleString('es-ES')} GZC hoy). Vuelve mañana.`,
        );
      }

      const debitedWallet = await debitTotalFunds(tx, user.id, amount);
      if (!debitedWallet) {
        throw new Error('No tienes suficientes GazulCoins para realizar esta ofrenda.');
      }

      const nextBalance = debitedWallet.balance;

      const [existing] = await tx
        .select()
        .from(churchDonations)
        .where(eq(churchDonations.userId, user.id))
        .limit(1);

      if (existing) {
        await tx
          .update(churchDonations)
          .set({
            totalDonated: Number(existing.totalDonated) + amount,
            donationsCount: existing.donationsCount + 1,
            lastDonatedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(churchDonations.userId, user.id));
      } else {
        await tx.insert(churchDonations).values({
          userId: user.id,
          totalDonated: amount,
          donationsCount: 1,
          lastDonatedAt: new Date(),
          updatedAt: new Date(),
        });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'church_donation',
        amount: -amount,
        balanceAfter: nextBalance,
        description: `Ofrenda en ${churchName} (${amount} GZC)`,
      });
    });

    await addXpAndPrestige(user.id, Math.max(2, Math.floor(amount / 15)), Math.max(1, Math.floor(amount / 50)));

    const [church, state] = await Promise.all([
      buildChurchStatusPayload(user.id),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({ donated: amount, church, state });
  } catch (error) {
    handleError(res, error, 'No se pudo completar la ofrenda.');
  }
});

// Independent church endpoints for Catedral de Jerez (separate table, daily cap, rank & progress)
async function getJerezChurchDonatedToday(userId: number): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(abs(${transactions.amount})), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'jerez_church_donation'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

async function buildJerezChurchStatusPayload(userId: number) {
  await ensureJerezChurchTable();
  const [donatedToday, devotion] = await Promise.all([
    getJerezChurchDonatedToday(userId),
    computeJerezChurchDevotion(),
  ]);
  const mine = devotion.byUserId.get(userId);
  return {
    donatedToday,
    dailyCap: CHURCH_DAILY_CAP,
    step: CHURCH_DONATION_STEP,
    minDonation: CHURCH_DONATION_MIN,
    maxSingleDonation: CHURCH_DONATION_MAX_SINGLE,
    rankMinDonation: CHURCH_RANK_MIN_DONATION,
    me: {
      totalDonated: mine?.totalDonated ?? 0,
      donationsCount: mine?.donationsCount ?? 0,
      rank: mine?.rank ?? null,
      title: mine?.title ?? 'Visitante',
      basePerHour: mine?.basePerHour ?? 0,
      rankBonusPerHour: mine?.rankBonusPerHour ?? 0,
      totalPerHour: mine?.totalPerHour ?? 0,
    },
    devotees: devotion.entries.slice(0, 30),
  };
}

app.get('/api/church/jerez/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const church = await buildJerezChurchStatusPayload(user.id);
    res.json(church);
  } catch (error) {
    handleError(res, error, 'No se pudo cargar la Catedral de Jerez.');
  }
});

app.post('/api/church/jerez/donate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    await ensureJerezChurchTable();
    const parsed = z
      .object({
        amount: z.number().int().min(CHURCH_DONATION_MIN).max(CHURCH_DONATION_MAX_SINGLE),
        churchName: z.string().optional().default('Catedral de Jerez'),
      })
      .safeParse(req.body);

    if (!parsed.success || parsed.data.amount % CHURCH_DONATION_STEP !== 0) {
      res.status(400).json({
        error: `La ofrenda debe ser un múltiplo de ${CHURCH_DONATION_STEP} GZC (entre ${CHURCH_DONATION_MIN} y ${CHURCH_DONATION_MAX_SINGLE} GZC por vez).`,
      });
      return;
    }

    const { amount } = parsed.data;
    const { start: startOfDay } = getDailyResetWindow();

    await db.transaction(async (tx) => {
      const [todayRow] = await tx
        .select({ total: sql<number>`coalesce(sum(abs(${transactions.amount})), 0)::bigint` })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'jerez_church_donation'),
            gte(transactions.createdAt, startOfDay),
          ),
        );
      const donatedToday = Math.max(0, Number(todayRow?.total ?? 0));
      if (donatedToday + amount > CHURCH_DAILY_CAP) {
        throw new Error(
          `Límite diario de ofrenda alcanzado en Catedral de Jerez (${donatedToday.toLocaleString('es-ES')}/${CHURCH_DAILY_CAP.toLocaleString('es-ES')} GZC hoy). Vuelve mañana.`,
        );
      }

      const debitedWallet = await debitTotalFunds(tx, user.id, amount);
      if (!debitedWallet) {
        throw new Error('No tienes suficientes GazulCoins para realizar esta ofrenda.');
      }

      const nextBalance = debitedWallet.balance;

      const [existing] = await tx
        .select()
        .from(jerezChurchDonations)
        .where(eq(jerezChurchDonations.userId, user.id))
        .limit(1);

      if (existing) {
        await tx
          .update(jerezChurchDonations)
          .set({
            totalDonated: Number(existing.totalDonated) + amount,
            donationsCount: existing.donationsCount + 1,
            lastDonatedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(jerezChurchDonations.userId, user.id));
      } else {
        await tx.insert(jerezChurchDonations).values({
          userId: user.id,
          totalDonated: amount,
          donationsCount: 1,
          lastDonatedAt: new Date(),
          updatedAt: new Date(),
        });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'jerez_church_donation',
        amount: -amount,
        balanceAfter: nextBalance,
        description: `Ofrenda en Catedral de Jerez (${amount} GZC)`,
      });
    });

    await addXpAndPrestige(user.id, Math.max(2, Math.floor(amount / 15)), Math.max(1, Math.floor(amount / 50)));

    const [church, state] = await Promise.all([
      buildJerezChurchStatusPayload(user.id),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({ donated: amount, church, state });
  } catch (error) {
    handleError(res, error, 'No se pudo completar la ofrenda en la Catedral de Jerez.');
  }
});

async function getFairgroundEarnedToday(userId: number): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'fairground_reward'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

app.get('/api/fairground/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const earnedToday = await getFairgroundEarnedToday(user.id);
    const lastTs = fairgroundLastReward.get(user.id) ?? 0;
    const elapsedSec = Math.floor((Date.now() - lastTs) / 1000);
    const cooldownLeftSec = Math.max(0, FAIRGROUND_COOLDOWN_SECONDS - elapsedSec);
    res.json({ earnedToday, dailyCap: FAIRGROUND_DAILY_CAP, cooldownLeftSec });
  } catch (error) {
    handleError(res, error, 'No se pudo consultar el estado de la feria.');
  }
});

app.post('/api/fairground/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ rideId: z.enum(['choques', 'montana', 'rally']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Atracción no válida.' });
      return;
    }
    const user = await loadAccount(req);
    const token = `${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    fairgroundRuns.set(token, {
      userId: user.id,
      rideId: parsed.data.rideId,
      startedAt: Date.now(),
      used: false,
    });
    // Prune stale tokens
    if (fairgroundRuns.size > 500) {
      const cutoff = Date.now() - 10 * 60 * 1000;
      for (const [k, v] of fairgroundRuns.entries()) {
        if (v.startedAt < cutoff || v.used) fairgroundRuns.delete(k);
      }
    }
    res.json({ runToken: token });
  } catch (error) {
    handleError(res, error, 'No se pudo iniciar la atracción.');
  }
});

app.post('/api/fairground/finish', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        rideId: z.enum(['choques', 'montana', 'rally']),
        score: z.number().finite().min(0).max(5000),
        runToken: z.string().nullable().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Resultado no válido.' });
      return;
    }

    const user = await loadAccount(req);
    const ride = FAIRGROUND_RIDES.find((r) => r.id === parsed.data.rideId)!;
    const earnedToday = await getFairgroundEarnedToday(user.id);
    const lastTs = fairgroundLastReward.get(user.id) ?? 0;
    const elapsedCooldown = (Date.now() - lastTs) / 1000;

    if (!parsed.data.runToken) {
      res.json({ reward: 0, earnedToday, dailyCap: FAIRGROUND_DAILY_CAP, cooldownLeftSec: 0, reason: 'Partida de práctica sin boleto.' });
      return;
    }

    const run = fairgroundRuns.get(parsed.data.runToken);
    if (!run || run.used || run.userId !== user.id || run.rideId !== parsed.data.rideId) {
      res.json({ reward: 0, earnedToday, dailyCap: FAIRGROUND_DAILY_CAP, cooldownLeftSec: 0, reason: 'Boleto de partida no válido o ya cobrado.' });
      return;
    }

    run.used = true;
    const durationSec = (Date.now() - run.startedAt) / 1000;
    if (durationSec < FAIRGROUND_MIN_SECONDS) {
      res.json({
        reward: 0,
        earnedToday,
        dailyCap: FAIRGROUND_DAILY_CAP,
        cooldownLeftSec: 0,
        reason: `Dura al menos ${FAIRGROUND_MIN_SECONDS}s para cobrar premio.`,
      });
      return;
    }

    if (elapsedCooldown < FAIRGROUND_COOLDOWN_SECONDS) {
      const left = Math.ceil(FAIRGROUND_COOLDOWN_SECONDS - elapsedCooldown);
      res.json({
        reward: 0,
        earnedToday,
        dailyCap: FAIRGROUND_DAILY_CAP,
        cooldownLeftSec: left,
        reason: `Descanso activo: espera ${left}s antes del próximo premio.`,
      });
      return;
    }

    if (earnedToday >= FAIRGROUND_DAILY_CAP) {
      res.json({
        reward: 0,
        earnedToday,
        dailyCap: FAIRGROUND_DAILY_CAP,
        cooldownLeftSec: 0,
        reason: 'Ya alcanzaste el límite diario de premios en la feria.',
      });
      return;
    }

    const clampedScore = Math.min(900, Math.floor(parsed.data.score));
    const rawReward = Math.min(ride.maxReward, Math.floor(clampedScore * 0.25));
    const remaining = Math.max(0, FAIRGROUND_DAILY_CAP - earnedToday);
    const reward = Math.min(rawReward, remaining);

    if (reward > 0) {
      fairgroundLastReward.set(user.id, Date.now());
      await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${reward}`,
            totalEarned: sql`${wallets.totalEarned} + ${reward}`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, user.id))
          .returning();
        await tx.insert(transactions).values({
          userId: user.id,
          type: 'fairground_reward',
          amount: reward,
          balanceAfter: updated.balance,
          description: `Feria (${ride.name}): ${clampedScore} pts`,
          refId: `fairground-${ride.id}`,
        });
      });
      await addXpAndPrestige(user.id, 10, reward >= 120 ? 6 : 2);
      await advanceMissionProgress(user.id, 'earn_gzc', reward);
    }

    res.json({
      reward,
      earnedToday: earnedToday + reward,
      dailyCap: FAIRGROUND_DAILY_CAP,
      cooldownLeftSec: reward > 0 ? FAIRGROUND_COOLDOWN_SECONDS : 0,
      reason: reward > 0 ? undefined : 'Consigue más puntos en la próxima vuelta.',
    });
  } catch (error) {
    handleError(res, error, 'Error procesando premio de la feria.');
  }
});

// 7d. Autovía de Alcalá (200+ km/h first-person racing — strictly owned cars only)
const highwayRuns = new Map<
  string,
  {
    userId: number;
    carId: number;
    modelSlug: string;
    paintColor: string;
    startedAt: number;
    isMultiplayer: boolean;
    used: boolean;
  }
>();
const highwayLastStartByUser = new Map<number, number>();

async function getHighwayEarnedToday(userId: number): Promise<number> {
  const { start: startOfDay } = getDailyResetWindow();
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint` })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'highway_reward'),
        gte(transactions.createdAt, startOfDay),
      ),
    );
  return Math.max(0, Number(row?.total ?? 0));
}

async function fetchHighwayLeaderboard(limit = 20): Promise<HighwayLeaderboardEntry[]> {
  const rows = await db
    .select({
      record: highwayRecords,
      nickname: profiles.nickname,
      title: profiles.title,
      clanId: profiles.clanId,
    })
    .from(highwayRecords)
    .innerJoin(profiles, eq(highwayRecords.userId, profiles.userId))
    .orderBy(desc(highwayRecords.bestDistanceMeters), desc(highwayRecords.bestTopSpeedKmh))
    .limit(limit);

  const allClans = await fetchEnrichedClans();
  const clanMap = new Map(allClans.map((c) => [c.id, c]));

  return rows.map((row, idx) => {
    const clan = row.clanId ? clanMap.get(row.clanId) : undefined;
    return {
      rank: idx + 1,
      userId: row.record.userId,
      name: row.nickname,
      clanSlug: clan?.slug ?? null,
      clanColor: clan?.color ?? null,
      title: row.title,
      bestDistanceMeters: row.record.bestDistanceMeters,
      bestTopSpeedKmh: row.record.bestTopSpeedKmh,
      carModelSlug: row.record.carModelSlug,
      carPaintColor: row.record.carPaintColor,
      totalRuns: row.record.totalRuns,
      totalDodged: row.record.totalDodged,
    };
  });
}

app.get('/api/highway/leaderboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const reqCarId = Number(req.query.carId);
    const [leaderboard, earnedToday, userCars] = await Promise.all([
      fetchHighwayLeaderboard(25),
      getHighwayEarnedToday(user.id),
      db.select().from(playerCars).where(eq(playerCars.userId, user.id)),
    ]);
    const requestedCar =
      Number.isInteger(reqCarId) && reqCarId > 0
        ? userCars.find((c) => c.id === reqCarId)
        : undefined;
    const referenceCar =
      requestedCar ??
      userCars.find((c) => c.isActive) ??
      [...userCars].sort(
        (a, b) => getCarHighwayBonus(b.modelSlug).tier - getCarHighwayBonus(a.modelSlug).tier,
      )[0];
    const carBonus = referenceCar
      ? getCarHighwayBonus(referenceCar.modelSlug)
      : {
          tier: 0,
          tierLabel: 'Sin coche',
          multiplier: 1,
          bonusPctLabel: 'Requiere coche propio',
          maxRunReward: 450,
          dailyCap: HIGHWAY_DAILY_GZC_CAP,
        };
    let personalBest = leaderboard.find((e) => e.userId === user.id) ?? null;
    if (!personalBest) {
      const [mine] = await db
        .select({
          record: highwayRecords,
          nickname: profiles.nickname,
          title: profiles.title,
        })
        .from(highwayRecords)
        .innerJoin(profiles, eq(highwayRecords.userId, profiles.userId))
        .where(eq(highwayRecords.userId, user.id))
        .limit(1);
      if (mine) {
        const [{ count }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(highwayRecords)
          .where(sql`${highwayRecords.bestDistanceMeters} > ${mine.record.bestDistanceMeters}`);
        personalBest = {
          rank: Number(count ?? 0) + 1,
          userId: user.id,
          name: mine.nickname,
          clanSlug: null,
          clanColor: null,
          title: mine.title,
          bestDistanceMeters: mine.record.bestDistanceMeters,
          bestTopSpeedKmh: mine.record.bestTopSpeedKmh,
          carModelSlug: mine.record.carModelSlug,
          carPaintColor: mine.record.carPaintColor,
          totalRuns: mine.record.totalRuns,
          totalDodged: mine.record.totalDodged,
        };
      }
    }
    res.json({
      leaderboard,
      personalBest,
      earnedToday,
      dailyCap: carBonus.dailyCap,
      rewardMultiplier: carBonus.multiplier,
      carBonusPctLabel: carBonus.bonusPctLabel,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo cargar el ranking de Carrera Online.');
  }
});

app.post('/api/highway/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        carId: z.number().int().positive(),
        roomId: z.string().min(4).max(40).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(403).json({
        error: 'Solo puedes entrar a Carrera Online con un coche en propiedad. Los coches robados tienen el acceso prohibido.',
      });
      return;
    }

    const user = await loadAccount(req);
    const [ownedCar] = await db
      .select()
      .from(playerCars)
      .where(and(eq(playerCars.id, parsed.data.carId), eq(playerCars.userId, user.id)))
      .limit(1);

    if (!ownedCar) {
      res.status(403).json({
        error: 'Solo puedes entrar a Carrera Online con un coche en propiedad. Los coches robados tienen el acceso prohibido.',
      });
      return;
    }

    const curCond = Math.max(0, Math.min(100, Number(ownedCar.conditionPct ?? 100)));
    const curFuel = Math.max(0, Math.min(100, Number(ownedCar.fuelPct ?? 100)));
    if (curCond <= 0 && curFuel <= 0) {
      res.status(400).json({
        error: 'Tu coche está averiado (0%) y sin gasolina (0%). Repáralo y reposta antes de entrar a Carrera Online.',
      });
      return;
    }
    if (curCond <= 0) {
      res.status(400).json({
        error: 'Tu coche necesita reparación (0% de estado). Repáralo antes de volver a Carrera Online.',
      });
      return;
    }
    if (curFuel <= 0) {
      res.status(400).json({
        error: 'Tu coche se ha quedado sin gasolina (0%). Reposta antes de volver a Carrera Online.',
      });
      return;
    }

    const [earnedToday, carBonus] = await Promise.all([
      getHighwayEarnedToday(user.id),
      Promise.resolve(getCarHighwayBonus(ownedCar.modelSlug)),
    ]);

    const reqRoomId = parsed.data.roomId?.trim().toUpperCase();
    const raceRoom = reqRoomId ? raceRooms.get(reqRoomId) : undefined;
    const isValidRaceMember = Boolean(
      raceRoom &&
        raceRoom.members.has(user.uid) &&
        (raceRoom.status === 'countdown' || raceRoom.status === 'racing'),
    );
    const isMultiplayerRace = Boolean(
      isValidRaceMember &&
        raceRoom &&
        Math.max(raceRoom.members.size, raceRoom.initialPlayerCount) >= 2,
    );

    if (!isMultiplayerRace && earnedToday >= carBonus.dailyCap) {
      res.status(403).json({
        error: `Has alcanzado el límite diario de ${carBonus.dailyCap.toLocaleString('es-ES')} GZC en un jugador. Puedes seguir creando y jugando carreras multijugador (sin ganar monedas hasta mañana).`,
      });
      return;
    }

    const lastStart = highwayLastStartByUser.get(user.id) ?? 0;
    const elapsedSec = (Date.now() - lastStart) / 1000;
    if (elapsedSec < HIGHWAY_COOLDOWN_SECONDS) {
      const waitLeft = Math.ceil(HIGHWAY_COOLDOWN_SECONDS - elapsedSec);
      res.status(429).json({
        error: `Calentando neumáticos: espera ${waitLeft}s antes de salir otra vez.`,
      });
      return;
    }

    highwayLastStartByUser.set(user.id, Date.now());
    const runToken = crypto.randomUUID();
    highwayRuns.set(runToken, {
      userId: user.id,
      carId: ownedCar.id,
      modelSlug: ownedCar.modelSlug,
      paintColor: ownedCar.paintColor,
      startedAt: Date.now(),
      isMultiplayer: isMultiplayerRace,
      used: false,
    });

    if (highwayRuns.size > 400) {
      const cutoff = Date.now() - 25 * 60 * 1000;
      for (const [k, v] of highwayRuns.entries()) {
        if (v.startedAt < cutoff || v.used) highwayRuns.delete(k);
      }
    }

    res.json({
      runToken,
      carId: ownedCar.id,
      modelSlug: ownedCar.modelSlug,
      conditionPct: curCond,
      fuelPct: curFuel,
      earnedToday,
      dailyCap: carBonus.dailyCap,
      rewardMultiplier: carBonus.multiplier,
      isMultiplayer: isMultiplayerRace,
      multiplayerMultiplier: isMultiplayerRace ? 2 : 1,
      maxRunReward: isMultiplayerRace ? carBonus.maxRunReward * 2 : carBonus.maxRunReward,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo iniciar la Carrera Online.');
  }
});

app.post('/api/highway/finish', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        runToken: z.string().min(8).max(120),
        distanceMeters: z.number().int().min(0).max(250000),
        topSpeedKmh: z.number().int().min(0).max(460),
        dodgedCount: z.number().int().min(0).max(5000),
        nearMissCount: z.number().int().min(0).max(2000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de carrera no válidos.' });
      return;
    }

    const user = await loadAccount(req);
    const run = highwayRuns.get(parsed.data.runToken);
    if (!run || run.used || run.userId !== user.id) {
      res.status(400).json({ error: 'Sesión de Carrera Online caducada o ya registrada.' });
      return;
    }
    run.used = true;

    const serverElapsedSec = Math.max(0.5, (Date.now() - run.startedAt) / 1000);
    // Max plausible speed ~420 km/h (117 m/s) + 3s grace buffer
    const maxPlausibleMeters = Math.ceil((serverElapsedSec + 3) * 120);
    const validatedDistance = Math.min(parsed.data.distanceMeters, maxPlausibleMeters);
    const validatedTopSpeed = Math.min(parsed.data.topSpeedKmh, 440);
    const validatedDodged = Math.min(parsed.data.dodgedCount, Math.ceil(validatedDistance / 12) + 5);
    const validatedNearMiss = Math.min(parsed.data.nearMissCount, validatedDodged + 5);

    const [carRow] = await db
      .select()
      .from(playerCars)
      .where(and(eq(playerCars.id, run.carId), eq(playerCars.userId, user.id)))
      .limit(1);
    const modelSlug = carRow?.modelSlug ?? run.modelSlug;
    const paintColor = carRow?.paintColor ?? run.paintColor;

    const earnedToday = await getHighwayEarnedToday(user.id);
    const carBonus = getCarHighwayBonus(modelSlug);
    const remainingCap = Math.max(0, carBonus.dailyCap - earnedToday);
    const rawBaseReward = computeHighwayRewardGzc(
      validatedDistance,
      validatedDodged,
      validatedNearMiss,
      modelSlug,
      serverElapsedSec,
    );
    const rawReward = run.isMultiplayer ? rawBaseReward * 2 : rawBaseReward;
    const rewardGzc = Math.min(rawReward, remainingCap);

    const { wearLostPct, fuelLostPct } = computeHighwayWearAndFuel(validatedDistance);
    const prevCond = Math.max(0, Math.min(100, Number(carRow?.conditionPct ?? 100)));
    const prevFuel = Math.max(0, Math.min(100, Number(carRow?.fuelPct ?? 100)));
    const nextCond = Math.max(0, prevCond - wearLostPct);
    const nextFuel = Math.max(0, prevFuel - fuelLostPct);

    let isNewRecord = false;

    await db.transaction(async (tx) => {
      if (carRow) {
        await tx
          .update(playerCars)
          .set({
            conditionPct: nextCond,
            fuelPct: nextFuel,
            updatedAt: new Date(),
          })
          .where(eq(playerCars.id, carRow.id));
      }

      const [existing] = await tx
        .select()
        .from(highwayRecords)
        .where(eq(highwayRecords.userId, user.id))
        .limit(1);

      if (!existing) {
        isNewRecord = validatedDistance > 0;
        await tx.insert(highwayRecords).values({
          userId: user.id,
          bestDistanceMeters: validatedDistance,
          bestTopSpeedKmh: validatedTopSpeed,
          carModelSlug: modelSlug,
          carPaintColor: paintColor,
          totalRuns: 1,
          totalDodged: validatedDodged,
          bestAt: new Date(),
          updatedAt: new Date(),
        });
      } else {
        isNewRecord =
          validatedDistance > existing.bestDistanceMeters ||
          (validatedDistance === existing.bestDistanceMeters &&
            validatedTopSpeed > existing.bestTopSpeedKmh);
        await tx
          .update(highwayRecords)
          .set({
            bestDistanceMeters: isNewRecord ? validatedDistance : existing.bestDistanceMeters,
            bestTopSpeedKmh: isNewRecord
              ? Math.max(existing.bestTopSpeedKmh, validatedTopSpeed)
              : Math.max(existing.bestTopSpeedKmh, validatedTopSpeed),
            carModelSlug: isNewRecord ? modelSlug : existing.carModelSlug,
            carPaintColor: isNewRecord ? paintColor : existing.carPaintColor,
            bestAt: isNewRecord ? new Date() : existing.bestAt,
            totalRuns: existing.totalRuns + 1,
            totalDodged: existing.totalDodged + validatedDodged,
            updatedAt: new Date(),
          })
          .where(eq(highwayRecords.userId, user.id));
      }

      if (rewardGzc > 0) {
        const [updatedWallet] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${rewardGzc}`,
            totalEarned: sql`${wallets.totalEarned} + ${rewardGzc}`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, user.id))
          .returning();

        await tx.insert(transactions).values({
          userId: user.id,
          type: 'highway_reward',
          amount: rewardGzc,
          balanceAfter: updatedWallet.balance,
          description: `Carrera Online${run.isMultiplayer ? ' (x2 Multijugador)' : ''}: ${validatedDistance.toLocaleString('es-ES')} m (${validatedTopSpeed} km/h)`,
          refId: `highway-${modelSlug}`,
        });
      }
    });

    const xpGained = Math.min(120, Math.floor(validatedDistance / 160));
    const prestigeGained =
      isNewRecord && validatedDistance >= 1000
        ? Math.min(35, Math.floor(validatedDistance / 500))
        : Math.floor(validatedDistance / 1400);

    if (xpGained > 0 || prestigeGained > 0) {
      await addXpAndPrestige(user.id, xpGained, prestigeGained);
    }
    if (rewardGzc > 0) {
      await advanceMissionProgress(user.id, 'earn_gzc', rewardGzc);
    }

    const [leaderboard, state] = await Promise.all([
      fetchHighwayLeaderboard(25),
      getBootstrapState(user.uid, user.email),
    ]);
    const personalBest = leaderboard.find((e) => e.userId === user.id) ?? null;

    res.json({
      ok: true,
      rewardGzc,
      xpGained,
      prestigeGained,
      isNewRecord,
      personalBest,
      leaderboard,
      dailyCap: carBonus.dailyCap,
      dailyRemainingGzc: Math.max(0, remainingCap - rewardGzc),
      rewardMultiplier: carBonus.multiplier,
      isMultiplayer: Boolean(run.isMultiplayer),
      multiplayerMultiplier: run.isMultiplayer ? 2 : 1,
      carBonusPctLabel: carBonus.bonusPctLabel,
      carConditionPct: nextCond,
      carFuelPct: nextFuel,
      wearLostPct,
      fuelLostPct,
      state,
    });
  } catch (error) {
    handleError(res, error, 'Error guardando la marca en Carrera Online.');
  }
});

// 7e. Playa del Sur & Muelle de Alta Mar: Barcos, Motos de Agua & Surf 3D
const seaLastCompleteByUser = new Map<number, number>();
let seaTablesReady = false;

interface MemoryVessel {
  id: number;
  userId: number;
  modelSlug: string;
  paintColor: string;
  isActive: boolean;
  purchasedAt: Date;
}

interface MemoryVoyageRecord {
  id: number;
  userId: number;
  bestScore: number;
  bestDistanceMeters: number;
  totalVoyages: number;
  vesselSlug: string;
  bestAt: Date;
  updatedAt: Date;
}

const memoryVesselsStore = new Map<number, MemoryVessel[]>();
const memoryVoyageRecordsStore = new Map<number, MemoryVoyageRecord>();

async function ensureSeaTables() {
  if (seaTablesReady || !process.env['SQL_HOST']) return;
  try {
    const checkRes = await db.execute(
      sql`SELECT to_regclass('public.player_sea_vessels') AS v_tbl, to_regclass('public.sea_voyage_records') AS r_tbl`,
    );
    const rows = (
      checkRes as unknown as { rows?: Array<{ v_tbl?: string | null; r_tbl?: string | null }> }
    ).rows;
    seaTablesReady = Boolean(rows && rows[0]?.v_tbl && rows[0]?.r_tbl);
  } catch {
    seaTablesReady = false;
  }
}

async function getSeaEarnedToday(userId: number): Promise<number> {
  try {
    const { start: startOfDay } = getDailyResetWindow();
    const [row] = await db
      .select({ total: sql<number>`coalesce(sum(${transactions.amount}), 0)::bigint` })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.type, 'sea_voyage'),
          gte(transactions.createdAt, startOfDay),
        ),
      );
    return Math.max(0, Number(row?.total ?? 0));
  } catch {
    return 0;
  }
}

async function ensureStarterSeaVessel(userId: number) {
  try {
    await ensureSeaTables();
    if (!seaTablesReady) throw new Error('Sea tables not ready');
    const existing = await db
      .select()
      .from(playerSeaVessels)
      .where(eq(playerSeaVessels.userId, userId));
    if (!existing.some((v) => v.modelSlug === DEFAULT_SEA_VESSEL_SLUG)) {
      const def = getSeaVesselDef(DEFAULT_SEA_VESSEL_SLUG);
      await db
        .insert(playerSeaVessels)
        .values({
          userId,
          modelSlug: def.slug,
          paintColor: def.hullColor,
          isActive: existing.length === 0,
        })
        .onConflictDoNothing();
    }
  } catch {
    // Fallback to memory
    let list = memoryVesselsStore.get(userId);
    if (!list || list.length === 0) {
      const def = getSeaVesselDef(DEFAULT_SEA_VESSEL_SLUG);
      list = [{
        id: userId * 100 + 1,
        userId,
        modelSlug: def.slug,
        paintColor: def.hullColor,
        isActive: true,
        purchasedAt: new Date(),
      }];
      memoryVesselsStore.set(userId, list);
    }
  }
}

async function buildSeaPortState(userId: number): Promise<SeaPortStateResponse> {
  await ensureStarterSeaVessel(userId);
  let rows: Array<{ id: number; userId: number; modelSlug: string; paintColor: string; isActive: boolean; purchasedAt: Date }> = [];
  let myRecord: { bestScore: number; bestDistanceMeters: number; totalVoyages: number; vesselSlug: string } | undefined = undefined;
  let leaderboard: SeaLeaderboardEntry[] = [];
  let walletBalance = 0;

  let fetchedEarnedToday: number | null = null;
  try {
    const [dbRows, earnedTodayVal, walletRes, dbRecord, leaderboardRows] = await Promise.all([
      db.select().from(playerSeaVessels).where(eq(playerSeaVessels.userId, userId)).orderBy(asc(playerSeaVessels.id)),
      getSeaEarnedToday(userId),
      db.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, userId)).limit(1),
      db.select().from(seaVoyageRecords).where(eq(seaVoyageRecords.userId, userId)).limit(1),
      db.select({ record: seaVoyageRecords, nickname: profiles.nickname })
        .from(seaVoyageRecords)
        .innerJoin(profiles, eq(seaVoyageRecords.userId, profiles.userId))
        .orderBy(desc(seaVoyageRecords.bestScore), desc(seaVoyageRecords.bestDistanceMeters))
        .limit(20),
    ]);
    rows = dbRows.length > 0 ? dbRows : (memoryVesselsStore.get(userId) ?? []);
    fetchedEarnedToday = earnedTodayVal;
    myRecord = dbRecord[0];
    walletBalance = Number(walletRes[0]?.balance ?? 0);
    leaderboard = leaderboardRows.map((entry, idx) => ({
      rank: idx + 1,
      userId: entry.record.userId,
      nickname: entry.nickname,
      bestScore: entry.record.bestScore,
      bestDistanceMeters: entry.record.bestDistanceMeters,
      totalVoyages: entry.record.totalVoyages,
      vesselSlug: entry.record.vesselSlug,
      isCurrentUser: entry.record.userId === userId,
    }));
  } catch {
    // Memory fallback
    rows = memoryVesselsStore.get(userId) ?? [{
      id: userId * 100 + 1,
      userId,
      modelSlug: DEFAULT_SEA_VESSEL_SLUG,
      paintColor: getSeaVesselDef(DEFAULT_SEA_VESSEL_SLUG).hullColor,
      isActive: true,
      purchasedAt: new Date(),
    }];
    const memRec = memoryVoyageRecordsStore.get(userId);
    myRecord = memRec ? { bestScore: memRec.bestScore, bestDistanceMeters: memRec.bestDistanceMeters, totalVoyages: memRec.totalVoyages, vesselSlug: memRec.vesselSlug } : undefined;
    try {
      const [w] = await db.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
      walletBalance = Number(w?.balance ?? 0);
    } catch {
      walletBalance = 0;
    }
  }

  const earnedToday = fetchedEarnedToday ?? (await getSeaEarnedToday(userId));
  const ownedVessels: PlayerSeaVesselInfo[] = rows.map((r) => ({
    id: r.id,
    modelSlug: r.modelSlug,
    paintColor: r.paintColor,
    isActive: r.isActive,
    purchasedAt: r.purchasedAt instanceof Date ? r.purchasedAt.toISOString() : new Date().toISOString(),
  }));
  if (!ownedVessels.some((v) => v.modelSlug === DEFAULT_SEA_VESSEL_SLUG)) {
    const starterDef = getSeaVesselDef(DEFAULT_SEA_VESSEL_SLUG);
    ownedVessels.unshift({
      id: 0,
      modelSlug: starterDef.slug,
      paintColor: starterDef.hullColor,
      isActive: ownedVessels.length === 0,
      purchasedAt: new Date().toISOString(),
    });
  }

  let activeRow = ownedVessels.find((v) => v.isActive) ?? ownedVessels[0];
  if (!activeRow) {
    activeRow = {
      id: 0,
      modelSlug: DEFAULT_SEA_VESSEL_SLUG,
      paintColor: getSeaVesselDef(DEFAULT_SEA_VESSEL_SLUG).hullColor,
      isActive: true,
      purchasedAt: new Date().toISOString(),
    };
  }
  const activeDef = getSeaVesselDef(activeRow.modelSlug);
  const { nextReset } = getDailyResetWindow();
  const nextResetIso = nextReset.toISOString();
  const lastAt = seaLastCompleteByUser.get(userId) ?? 0;
  const cooldownLeftSec = Math.max(
    0,
    Math.ceil(SEA_VOYAGE_COOLDOWN_SECONDS - (Date.now() - lastAt) / 1000),
  );

  return {
    vessels: SEA_VESSELS,
    ownedVessels,
    activeVesselSlug: activeDef.slug,
    earnedToday,
    dailyCap: activeDef.dailyCap,
    remainingCap: Math.max(0, activeDef.dailyCap - earnedToday),
    bestScore: myRecord?.bestScore ?? 0,
    bestDistanceMeters: myRecord?.bestDistanceMeters ?? 0,
    totalVoyages: myRecord?.totalVoyages ?? 0,
    cooldownLeftSec,
    nextResetIso,
    balance: walletBalance,
    leaderboard,
  };
}

app.get('/api/sea/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const seaState = await buildSeaPortState(user.id);
    res.json(seaState);
  } catch (error) {
    handleError(res, error, 'Error cargando el Puerto de Alta Mar.');
  }
});

app.post('/api/sea/buy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const modelSlug = String(req.body?.modelSlug ?? '');
    const def = SEA_VESSELS_BY_SLUG.get(modelSlug);
    if (!def) {
      res.status(404).json({ error: 'Embarcación o tabla no encontrada.' });
      return;
    }

    const user = await loadAccount(req);
    await ensureStarterSeaVessel(user.id);

    let isOwned = false;
    try {
      const existing = await db
        .select()
        .from(playerSeaVessels)
        .where(and(eq(playerSeaVessels.userId, user.id), eq(playerSeaVessels.modelSlug, def.slug)))
        .limit(1);
      isOwned = existing.length > 0;
    } catch {
      const ownedList = memoryVesselsStore.get(user.id) ?? [];
      isOwned = ownedList.some((v) => v.modelSlug === def.slug);
    }

    if (isOwned) {
      res.status(400).json({ error: 'Ya tienes esta embarcación en tu amarre.' });
      return;
    }

    try {
      await db.transaction(async (tx) => {
        const [wallet] = await tx
          .select()
          .from(wallets)
          .where(eq(wallets.userId, user.id))
          .limit(1);
        if (!wallet || wallet.balance < def.price) {
          throw Object.assign(new Error(`Necesitas ${def.price.toLocaleString('es-ES')} GZC para adquirir ${def.name}.`), {
            status: 400,
          });
        }

        const [updatedWallet] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} - ${def.price}`,
            totalSpent: sql`${wallets.totalSpent} + ${def.price}`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, user.id))
          .returning();

        await tx
          .update(playerSeaVessels)
          .set({ isActive: false })
          .where(eq(playerSeaVessels.userId, user.id));

        await tx.insert(playerSeaVessels).values({
          userId: user.id,
          modelSlug: def.slug,
          paintColor: def.hullColor,
          isActive: true,
        });

        if (def.price > 0) {
          await tx.insert(transactions).values({
            userId: user.id,
            type: 'sea_vessel_buy',
            amount: -def.price,
            balanceAfter: updatedWallet.balance,
            description: `Muelle de Alta Mar: ${def.name}`,
            refId: def.slug,
          });
        }
      });
    } catch {
      // Memory fallback for buy
      const [wallet] = await db.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
      if (!wallet || wallet.balance < def.price) {
        res.status(400).json({ error: `Necesitas ${def.price.toLocaleString('es-ES')} GZC para adquirir ${def.name}.` });
        return;
      }
      await db.update(wallets).set({ balance: wallet.balance - def.price, totalSpent: wallet.totalSpent + def.price }).where(eq(wallets.userId, user.id));
      
      const list = memoryVesselsStore.get(user.id) ?? [];
      for (const v of list) v.isActive = false;
      list.push({
        id: user.id * 100 + list.length + 1,
        userId: user.id,
        modelSlug: def.slug,
        paintColor: def.hullColor,
        isActive: true,
        purchasedAt: new Date(),
      });
      memoryVesselsStore.set(user.id, list);

      if (def.price > 0) {
        await db.insert(transactions).values({
          userId: user.id,
          type: 'sea_vessel_buy',
          amount: -def.price,
          balanceAfter: wallet.balance - def.price,
          description: `Muelle de Alta Mar: ${def.name}`,
          refId: def.slug,
        });
      }
    }

    if (def.price > 0) {
      await addXpAndPrestige(user.id, Math.min(180, Math.max(15, Math.round(def.price / 90))), Math.min(35, def.tier * 6));
    }

    const [seaState, state] = await Promise.all([
      buildSeaPortState(user.id),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({ ok: true, vessel: def, seaState, state });
  } catch (error) {
    handleError(res, error, 'No se pudo completar la compra náutica.');
  }
});

app.post('/api/sea/select', requireAuth, async (req: AuthRequest, res) => {
  try {
    const modelSlug = String(req.body?.modelSlug ?? '');
    const def = SEA_VESSELS_BY_SLUG.get(modelSlug);
    if (!def) {
      res.status(404).json({ error: 'Embarcación no encontrada.' });
      return;
    }

    const user = await loadAccount(req);
    await ensureStarterSeaVessel(user.id);

    try {
      const [owned] = await db
        .select()
        .from(playerSeaVessels)
        .where(and(eq(playerSeaVessels.userId, user.id), eq(playerSeaVessels.modelSlug, def.slug)))
        .limit(1);

      if (!owned && def.slug !== DEFAULT_SEA_VESSEL_SLUG) {
        res.status(403).json({ error: 'Todavía no has adquirido esta embarcación.' });
        return;
      }

      if (owned) {
        await db.transaction(async (tx) => {
          await tx
            .update(playerSeaVessels)
            .set({ isActive: false })
            .where(eq(playerSeaVessels.userId, user.id));
          await tx
            .update(playerSeaVessels)
            .set({ isActive: true })
            .where(eq(playerSeaVessels.id, owned.id));
        });
      } else {
        // Starter surfboard always available even if DB row was missing
        await db
          .update(playerSeaVessels)
          .set({ isActive: false })
          .where(eq(playerSeaVessels.userId, user.id));
        await db
          .insert(playerSeaVessels)
          .values({
            userId: user.id,
            modelSlug: def.slug,
            paintColor: def.hullColor,
            isActive: true,
          })
          .onConflictDoNothing();
      }
    } catch {
      // Memory fallback select
      const list = memoryVesselsStore.get(user.id) ?? [];
      if (def.slug === DEFAULT_SEA_VESSEL_SLUG && !list.some((v) => v.modelSlug === def.slug)) {
        list.push({
          id: user.id * 100 + 1,
          userId: user.id,
          modelSlug: def.slug,
          paintColor: def.hullColor,
          isActive: true,
          purchasedAt: new Date(),
        });
      }
      const target = list.find((v) => v.modelSlug === def.slug);
      if (!target) {
        res.status(403).json({ error: 'Todavía no has adquirido esta embarcación.' });
        return;
      }
      for (const v of list) v.isActive = v.modelSlug === def.slug;
      memoryVesselsStore.set(user.id, list);
    }

    const seaState = await buildSeaPortState(user.id);
    res.json({ ok: true, activeVesselSlug: def.slug, seaState });
  } catch (error) {
    handleError(res, error, 'No se pudo cambiar de embarcación.');
  }
});

app.post('/api/sea/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        distanceMeters: z.number().int().min(0).max(8000),
        rings: z.number().int().min(0).max(50),
        fishCaught: z.number().int().min(0).max(40),
        tricks: z.number().int().min(0).max(40),
        durationSec: z.number().min(2).max(120),
        vesselSlug: z.string().max(48).optional(),
        score: z.number().int().min(0).max(20000).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de travesía no válidos.' });
      return;
    }

    const user = await loadAccount(req);
    await ensureStarterSeaVessel(user.id);

    const lastAt = seaLastCompleteByUser.get(user.id) ?? 0;
    const elapsedCooldown = (Date.now() - lastAt) / 1000;
    if (lastAt > 0 && elapsedCooldown < SEA_VOYAGE_COOLDOWN_SECONDS) {
      const waitLeft = Math.ceil(SEA_VOYAGE_COOLDOWN_SECONDS - elapsedCooldown);
      res.status(429).json({
        error: `Descansa ${waitLeft} s en el espigón antes de registrar otra travesía.`,
      });
      return;
    }

    const ownedSlugs = new Set<string>([DEFAULT_SEA_VESSEL_SLUG]);
    let activeSlug = DEFAULT_SEA_VESSEL_SLUG;
    try {
      const ownedRows = await db
        .select()
        .from(playerSeaVessels)
        .where(eq(playerSeaVessels.userId, user.id));
      for (const r of ownedRows) {
        ownedSlugs.add(r.modelSlug);
        if (r.isActive) activeSlug = r.modelSlug;
      }
      if (ownedRows.length === 0) {
        const list = memoryVesselsStore.get(user.id) ?? [];
        for (const r of list) {
          ownedSlugs.add(r.modelSlug);
          if (r.isActive) activeSlug = r.modelSlug;
        }
      }
    } catch {
      const list = memoryVesselsStore.get(user.id) ?? [];
      for (const r of list) {
        ownedSlugs.add(r.modelSlug);
        if (r.isActive) activeSlug = r.modelSlug;
      }
    }

    const requestedSlug = parsed.data.vesselSlug ?? activeSlug;
    if (!ownedSlugs.has(requestedSlug)) {
      res.status(403).json({ error: 'No puedes navegar con una embarcación que no posees.' });
      return;
    }

    const vesselDef = getSeaVesselDef(requestedSlug);
    const safeDur = Math.max(2, Math.min(90, parsed.data.durationSec));
    const maxPlausibleDist = Math.round(safeDur * 95 + 140);
    const validatedDist = Math.min(parsed.data.distanceMeters, maxPlausibleDist);
    const validatedRings = Math.min(parsed.data.rings, Math.ceil(safeDur * 1.1) + 4);
    const validatedFish = Math.min(parsed.data.fishCaught, Math.ceil(safeDur * 0.9) + 3);
    const validatedTricks = Math.min(parsed.data.tricks, Math.ceil(safeDur * 0.8) + 2);
    const computedScore = Math.max(
      0,
      Math.round(validatedDist * 0.6 + validatedRings * 85 + validatedFish * 110 + validatedTricks * 95),
    );

    const earnedToday = await getSeaEarnedToday(user.id);
    const remainingCap = Math.max(0, vesselDef.dailyCap - earnedToday);
    const rawReward = computeSeaVoyageRewardGzc({
      distanceMeters: validatedDist,
      rings: validatedRings,
      fishCaught: validatedFish,
      tricks: validatedTricks,
      durationSec: safeDur,
      vesselSlug: vesselDef.slug,
    });
    const rewardGzc = Math.min(rawReward, remainingCap);
    const zeroReason: 'cap' | 'short' | null =
      rewardGzc > 0
        ? null
        : remainingCap <= 0
          ? 'cap'
          : rawReward <= 0
            ? 'short'
            : 'cap';
    seaLastCompleteByUser.set(user.id, Date.now());

    let isNewRecord = false;
    try {
      await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(seaVoyageRecords)
          .where(eq(seaVoyageRecords.userId, user.id))
          .limit(1);

        if (!existing) {
          isNewRecord = computedScore > 0;
          await tx.insert(seaVoyageRecords).values({
            userId: user.id,
            bestScore: computedScore,
            bestDistanceMeters: validatedDist,
            totalVoyages: 1,
            vesselSlug: vesselDef.slug,
            bestAt: new Date(),
            updatedAt: new Date(),
          });
        } else {
          isNewRecord = computedScore > existing.bestScore;
          await tx
            .update(seaVoyageRecords)
            .set({
              bestScore: isNewRecord ? computedScore : existing.bestScore,
              bestDistanceMeters: Math.max(existing.bestDistanceMeters, validatedDist),
              totalVoyages: existing.totalVoyages + 1,
              vesselSlug: isNewRecord ? vesselDef.slug : existing.vesselSlug,
              bestAt: isNewRecord ? new Date() : existing.bestAt,
              updatedAt: new Date(),
            })
            .where(eq(seaVoyageRecords.userId, user.id));
        }

        if (rewardGzc > 0) {
          const [updatedWallet] = await tx
            .update(wallets)
            .set({
              balance: sql`${wallets.balance} + ${rewardGzc}`,
              totalEarned: sql`${wallets.totalEarned} + ${rewardGzc}`,
              updatedAt: new Date(),
            })
            .where(eq(wallets.userId, user.id))
            .returning();

          if (updatedWallet) {
            await tx.insert(transactions).values({
              userId: user.id,
              type: 'sea_voyage',
              amount: rewardGzc,
              balanceAfter: updatedWallet.balance,
              description: `Alta Mar (${vesselDef.name}): ${computedScore} pts · ${validatedDist} m`,
              refId: `sea-${vesselDef.slug}`,
            });
          }
        }
      });
    } catch {
      // Memory fallback voyage record & atomic wallet reward
      let rec = memoryVoyageRecordsStore.get(user.id);
      if (!rec) {
        isNewRecord = computedScore > 0;
        rec = {
          id: user.id * 100 + 9,
          userId: user.id,
          bestScore: computedScore,
          bestDistanceMeters: validatedDist,
          totalVoyages: 1,
          vesselSlug: vesselDef.slug,
          bestAt: new Date(),
          updatedAt: new Date(),
        };
      } else {
        isNewRecord = computedScore > rec.bestScore;
        rec.bestScore = isNewRecord ? computedScore : rec.bestScore;
        rec.bestDistanceMeters = Math.max(rec.bestDistanceMeters, validatedDist);
        rec.totalVoyages += 1;
        if (isNewRecord) {
          rec.vesselSlug = vesselDef.slug;
          rec.bestAt = new Date();
        }
        rec.updatedAt = new Date();
      }
      memoryVoyageRecordsStore.set(user.id, rec);

      if (rewardGzc > 0) {
        const [updatedWallet] = await db
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${rewardGzc}`,
            totalEarned: sql`${wallets.totalEarned} + ${rewardGzc}`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, user.id))
          .returning();
        if (updatedWallet) {
          await db.insert(transactions).values({
            userId: user.id,
            type: 'sea_voyage',
            amount: rewardGzc,
            balanceAfter: updatedWallet.balance,
            description: `Alta Mar (${vesselDef.name}): ${computedScore} pts · ${validatedDist} m`,
            refId: `sea-${vesselDef.slug}`,
          });
        }
      }
    }

    const xpGained = Math.min(85, Math.max(6, Math.round(computedScore / 70)));
    const prestigeGained = isNewRecord && computedScore >= 900 ? Math.min(18, Math.floor(computedScore / 400)) : 0;
    await addXpAndPrestige(user.id, xpGained, prestigeGained);
    if (rewardGzc > 0) {
      await advanceMissionProgress(user.id, 'earn_gzc', rewardGzc);
    }

    const [seaState, state] = await Promise.all([
      buildSeaPortState(user.id),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({
      ok: true,
      rewardGzc,
      zeroReason,
      remainingCap: Math.max(0, remainingCap - rewardGzc),
      xpGained,
      prestigeGained,
      isNewRecord,
      score: computedScore,
      seaState,
      state,
    });
  } catch (error) {
    handleError(res, error, 'Error registrando la travesía marítima.');
  }
});

// 7b. Submarino Abisal — Caza con arpón (Tope diario estricto 5.000 GZC, 10:00 Europe/Madrid)
interface SubmarineSession {
  userId: number;
  startedAtMs: number;
  expiresAtMs: number;
  practice: boolean;
  lastCaptureAtMs: number;
  captureCount: number;
  activeBossId: AbyssBossId | null;
}
const submarineSessions = new Map<string, SubmarineSession>();
const submarineBossSeenByUser = new Map<number, string>();
const submarineBossDefeatedByUser = new Map<number, string>();

async function hasSeenSubmarineBossToday(
  userId: number,
  nextResetIso: string,
  client: Pick<typeof db, 'select'> = db,
): Promise<boolean> {
  if (submarineBossSeenByUser.get(userId) === nextResetIso) return true;
  const { start } = getDailyResetWindow();
  const rows = await client
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'submarine_hunt'),
        inArray(transactions.refId, ['sub-boss-seen', 'sub-boss-victory']),
        gte(transactions.createdAt, start),
      ),
    )
    .limit(1);
  if (rows.length > 0) {
    submarineBossSeenByUser.set(userId, nextResetIso);
    return true;
  }
  return false;
}

async function hasDefeatedSubmarineBossToday(
  userId: number,
  nextResetIso: string,
  client: Pick<typeof db, 'select'> = db,
): Promise<boolean> {
  if (submarineBossDefeatedByUser.get(userId) === nextResetIso) return true;
  const { start } = getDailyResetWindow();
  const rows = await client
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'submarine_hunt'),
        eq(transactions.refId, 'sub-boss-victory'),
        gte(transactions.createdAt, start),
      ),
    )
    .limit(1);
  if (rows.length > 0) {
    submarineBossDefeatedByUser.set(userId, nextResetIso);
    return true;
  }
  return false;
}

function pruneSubmarineSessions(nowMs = Date.now()) {
  if (submarineSessions.size < 64) return;
  for (const [id, sess] of submarineSessions.entries()) {
    if (sess.expiresAtMs <= nowMs) {
      submarineSessions.delete(id);
    }
  }
}

async function getSubmarineStatsToday(userId: number, client: Pick<typeof db, 'select'> = db) {
  const { start, nextReset } = getDailyResetWindow();
  const nextResetIso = nextReset.toISOString();
  const [row] = await client
    .select({
      earned: sql<number>`COALESCE(SUM(${transactions.amount}), 0)::int`,
      catches: sql<number>`COUNT(*)::int`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'submarine_hunt'),
        gt(transactions.amount, 0),
        gte(transactions.createdAt, start),
      ),
    );
  const earnedToday = Math.max(0, Number(row?.earned ?? 0));
  const totalCatchesToday = Math.max(0, Number(row?.catches ?? 0));
  const remainingCap = Math.max(0, SUBMARINE_DAILY_CAP - earnedToday);
  return { earnedToday, totalCatchesToday, remainingCap, nextResetIso };
}

app.get('/api/submarine/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const [{ earnedToday, totalCatchesToday, remainingCap, nextResetIso }, walletRow] =
      await Promise.all([
        getSubmarineStatsToday(user.id),
        db.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1),
      ]);
    res.json({
      earnedToday,
      dailyCap: SUBMARINE_DAILY_CAP,
      remainingCap,
      practice: remainingCap <= 0,
      balance: walletRow[0]?.balance ?? 0,
      nextResetIso,
      totalCatchesToday,
      species: ABYSS_SPECIES,
    });
  } catch (error) {
    handleError(res, error, 'Error cargando el Submarino Abisal.');
  }
});

app.post('/api/submarine/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const nowMs = Date.now();
    pruneSubmarineSessions(nowMs);
    const { earnedToday, remainingCap, nextResetIso } = await getSubmarineStatsToday(user.id);
    const seenToday = await hasSeenSubmarineBossToday(user.id, nextResetIso);
    const sessionId = crypto.randomBytes(24).toString('hex');
    const practice = remainingCap <= 0;
    submarineSessions.set(sessionId, {
      userId: user.id,
      startedAtMs: nowMs,
      expiresAtMs: nowMs + SUBMARINE_SESSION_TTL_MS,
      practice,
      lastCaptureAtMs: 0,
      captureCount: 0,
      activeBossId: null,
    });
    res.json({
      ok: true,
      sessionId,
      practice,
      earnedToday,
      dailyCap: SUBMARINE_DAILY_CAP,
      remainingCap,
      nextResetIso,
      bossAvailableToday: !seenToday && remainingCap > 0,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo iniciar la inmersión del submarino.');
  }
});

app.post('/api/submarine/capture', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        sessionId: z.string().min(16).max(96),
        speciesSlug: z.string().min(2).max(64),
        depthMeters: z.number().min(SUBMARINE_MIN_DEPTH).max(SUBMARINE_MAX_DEPTH),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de captura abisal no válidos.' });
      return;
    }

    const user = await loadAccount(req);
    const sess = submarineSessions.get(parsed.data.sessionId);
    const nowMs = Date.now();
    if (!sess || sess.userId !== user.id || sess.expiresAtMs <= nowMs) {
      res.status(403).json({ error: 'Sesión de inmersión inválida o caducada.' });
      return;
    }

    const species = ABYSS_SPECIES_BY_SLUG.get(parsed.data.speciesSlug);
    if (!species) {
      res.status(404).json({ error: 'Especie abisal desconocida.' });
      return;
    }

    const depth = Math.round(parsed.data.depthMeters);
    if (depth < species.minDepth - 45 || depth > species.maxDepth + 45) {
      res.status(400).json({ error: 'Profundidad no compatible con esa especie.' });
      return;
    }

    if (sess.lastCaptureAtMs > 0 && nowMs - sess.lastCaptureAtMs < SUBMARINE_MIN_CAPTURE_INTERVAL_MS) {
      res.status(429).json({ error: 'Recargando el torno del arpón…' });
      return;
    }
    if (sess.captureCount >= SUBMARINE_MAX_CAPTURES_PER_SESSION) {
      res.status(429).json({ error: 'Bodega del submarino llena. Regresa a la superficie.' });
      return;
    }

    sess.lastCaptureAtMs = nowMs;
    sess.captureCount += 1;

    let rewardGzc = 0;
    let earnedToday = 0;
    let remainingCap = 0;
    let balance = 0;
    let isPractice = sess.practice;
    let xpGained = 0;
    let prestigeGained = 0;

    await db.transaction(async (tx) => {
      const stats = await getSubmarineStatsToday(user.id, tx);
      earnedToday = stats.earnedToday;
      remainingCap = stats.remainingCap;

      if (remainingCap <= 0 || sess.practice) {
        isPractice = true;
        sess.practice = true;
        const [w] = await tx.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1);
        balance = w?.balance ?? 0;
        return;
      }

      rewardGzc = Math.min(species.valueGzc, remainingCap);
      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${rewardGzc}`,
          totalEarned: sql`${wallets.totalEarned} + ${rewardGzc}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      balance = updatedWallet.balance;
      earnedToday += rewardGzc;
      remainingCap = Math.max(0, SUBMARINE_DAILY_CAP - earnedToday);

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'submarine_hunt',
        amount: rewardGzc,
        balanceAfter: updatedWallet.balance,
        description: `Submarino Abisal (${depth} m): ${species.name}`,
        refId: `sub-${species.slug}`,
      });
    });

    if (!isPractice && rewardGzc > 0) {
      xpGained = Math.min(45, Math.max(6, Math.round(rewardGzc / 28)));
      prestigeGained = species.rarity === 'legendario' ? 12 : species.rarity === 'epico' ? 5 : 0;
      await addXpAndPrestige(user.id, xpGained, prestigeGained);
      await advanceMissionProgress(user.id, 'earn_gzc', rewardGzc);
    }

    const state = !isPractice && rewardGzc > 0
      ? await getBootstrapState(user.uid, user.email)
      : undefined;

    res.json({
      ok: true,
      species,
      rewardGzc,
      practice: isPractice,
      hitCap: remainingCap <= 0,
      earnedToday,
      dailyCap: SUBMARINE_DAILY_CAP,
      remainingCap,
      balance,
      xpGained,
      prestigeGained,
      state,
    });
  } catch (error) {
    handleError(res, error, 'Error registrando la captura del arpón.');
  }
});

app.post('/api/submarine/boss-trigger', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({ sessionId: z.string().min(16).max(96) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Sesión de inmersión no válida.' });
      return;
    }

    const user = await loadAccount(req);
    const sess = submarineSessions.get(parsed.data.sessionId);
    const nowMs = Date.now();
    if (!sess || sess.userId !== user.id || sess.expiresAtMs <= nowMs) {
      res.status(403).json({ error: 'Sesión de inmersión inválida o caducada.' });
      return;
    }

    const { earnedToday, remainingCap, nextResetIso } = await getSubmarineStatsToday(user.id);
    const seenToday = await hasSeenSubmarineBossToday(user.id, nextResetIso);

    if (seenToday || sess.practice || remainingCap <= 0 || earnedToday < SUBMARINE_BOSS_TRIGGER_GZC) {
      res.json({
        ok: true,
        allowed: false,
        bossId: null,
        alreadySeenToday: seenToday,
        nextResetIso,
      });
      return;
    }

    const pick = ABYSS_BOSSES[Math.floor(Math.random() * ABYSS_BOSSES.length)];
    const bossId: AbyssBossId = pick.id;
    submarineBossSeenByUser.set(user.id, nextResetIso);
    sess.activeBossId = bossId;

    const [walletRow] = await db
      .select({ balance: wallets.balance })
      .from(wallets)
      .where(eq(wallets.userId, user.id))
      .limit(1);
    await db.insert(transactions).values({
      userId: user.id,
      type: 'submarine_hunt',
      amount: 0,
      balanceAfter: walletRow?.balance ?? 0,
      description: `Avistamiento abisal: ${pick.name}`,
      refId: 'sub-boss-seen',
    });

    res.json({
      ok: true,
      allowed: true,
      bossId,
      alreadySeenToday: false,
      nextResetIso,
    });
  } catch (error) {
    handleError(res, error, 'Error activando el encuentro abisal.');
  }
});

app.post('/api/submarine/boss-defeat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        sessionId: z.string().min(16).max(96),
        bossId: z.enum(['fauces-abismo', 'vigia-ojos', 'leviatan-palido']),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de victoria abisal no válidos.' });
      return;
    }

    const user = await loadAccount(req);
    const sess = submarineSessions.get(parsed.data.sessionId);
    const nowMs = Date.now();
    if (!sess || sess.userId !== user.id || sess.expiresAtMs <= nowMs) {
      res.status(403).json({ error: 'Sesión de inmersión inválida o caducada.' });
      return;
    }

    const bossDef = ABYSS_BOSS_BY_ID.get(parsed.data.bossId);
    if (!bossDef || sess.activeBossId !== parsed.data.bossId) {
      res.status(403).json({ error: 'Este coloso no está activo en tu inmersión.' });
      return;
    }

    let rewardGzc = 0;
    let earnedToday = 0;
    let remainingCap = 0;
    let balance = 0;
    let xpGained = 0;
    let prestigeGained = 0;
    let alreadyDefeated = false;

    await db.transaction(async (tx) => {
      const stats = await getSubmarineStatsToday(user.id, tx);
      earnedToday = stats.earnedToday;
      remainingCap = stats.remainingCap;
      alreadyDefeated = await hasDefeatedSubmarineBossToday(user.id, stats.nextResetIso, tx);

      if (alreadyDefeated || remainingCap <= 0) {
        sess.practice = true;
        sess.activeBossId = null;
        const [w] = await tx.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1);
        balance = w?.balance ?? 0;
        return;
      }

      rewardGzc = Math.max(0, SUBMARINE_DAILY_CAP - earnedToday);
      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${rewardGzc}`,
          totalEarned: sql`${wallets.totalEarned} + ${rewardGzc}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      balance = updatedWallet.balance;
      earnedToday += rewardGzc;
      remainingCap = Math.max(0, SUBMARINE_DAILY_CAP - earnedToday);
      submarineBossSeenByUser.set(user.id, stats.nextResetIso);
      submarineBossDefeatedByUser.set(user.id, stats.nextResetIso);
      sess.practice = true;
      sess.activeBossId = null;

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'submarine_hunt',
        amount: rewardGzc,
        balanceAfter: updatedWallet.balance,
        description: `Victoria abisal: ${bossDef.name}`,
        refId: 'sub-boss-victory',
      });
    });

    if (!alreadyDefeated && rewardGzc > 0) {
      xpGained = 80;
      prestigeGained = 30;
      await addXpAndPrestige(user.id, xpGained, prestigeGained);
      await advanceMissionProgress(user.id, 'earn_gzc', rewardGzc);
    }

    const state = !alreadyDefeated && rewardGzc > 0
      ? await getBootstrapState(user.uid, user.email)
      : undefined;

    res.json({
      ok: true,
      rewardGzc,
      earnedToday,
      dailyCap: SUBMARINE_DAILY_CAP,
      remainingCap,
      balance,
      xpGained,
      prestigeGained,
      state,
    });
  } catch (error) {
    handleError(res, error, 'Error registrando la victoria abisal.');
  }
});

// 7b. Supermercado Mercadona (Arriba del Campo de Fútbol — Tope diario estricto 2.500 GZC)
interface SupermarketSession {
  userId: number;
  startedAtMs: number;
  expiresAtMs: number;
  practice: boolean;
  lastEventAtMs: number;
  eventCount: number;
}
const supermarketSessions = new Map<string, SupermarketSession>();

function pruneSupermarketSessions(nowMs = Date.now()) {
  if (supermarketSessions.size < 64) return;
  for (const [id, sess] of supermarketSessions.entries()) {
    if (sess.expiresAtMs <= nowMs) {
      supermarketSessions.delete(id);
    }
  }
}

async function getSupermarketStatsToday(userId: number, client: Pick<typeof db, 'select'> = db) {
  const { start, nextReset } = getDailyResetWindow();
  const nextResetIso = nextReset.toISOString();
  const [row] = await client
    .select({
      earned: sql<number>`COALESCE(SUM(${transactions.amount}), 0)::int`,
      checkouts: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.refId} = 'market-checkout' THEN 1 ELSE 0 END), 0)::int`,
      thieves: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.refId} = 'market-thief' THEN 1 ELSE 0 END), 0)::int`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, 'supermarket_shift'),
        gt(transactions.amount, 0),
        gte(transactions.createdAt, start),
      ),
    );
  const earnedToday = Math.max(0, Number(row?.earned ?? 0));
  const checkoutsToday = Math.max(0, Number(row?.checkouts ?? 0));
  const thievesCaughtToday = Math.max(0, Number(row?.thieves ?? 0));
  const remainingCap = Math.max(0, SUPERMARKET_DAILY_CAP - earnedToday);
  return { earnedToday, checkoutsToday, thievesCaughtToday, remainingCap, nextResetIso };
}

app.get('/api/supermarket/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const [{ earnedToday, checkoutsToday, thievesCaughtToday, remainingCap, nextResetIso }, walletRow] =
      await Promise.all([
        getSupermarketStatsToday(user.id),
        db.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1),
      ]);
    res.json({
      earnedToday,
      dailyCap: SUPERMARKET_DAILY_CAP,
      remainingCap,
      practice: remainingCap <= 0,
      balance: walletRow[0]?.balance ?? 0,
      nextResetIso,
      checkoutsToday,
      thievesCaughtToday,
    });
  } catch (error) {
    handleError(res, error, 'Error cargando el Supermercado Mercadona.');
  }
});

app.post('/api/supermarket/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const nowMs = Date.now();
    pruneSupermarketSessions(nowMs);
    const { earnedToday, remainingCap, nextResetIso } = await getSupermarketStatsToday(user.id);
    const sessionId = crypto.randomBytes(24).toString('hex');
    const practice = remainingCap <= 0;
    supermarketSessions.set(sessionId, {
      userId: user.id,
      startedAtMs: nowMs,
      expiresAtMs: nowMs + SUPERMARKET_SESSION_TTL_MS,
      practice,
      lastEventAtMs: 0,
      eventCount: 0,
    });
    res.json({
      ok: true,
      sessionId,
      practice,
      earnedToday,
      dailyCap: SUPERMARKET_DAILY_CAP,
      remainingCap,
      nextResetIso,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo abrir la caja del supermercado.');
  }
});

app.post('/api/supermarket/event', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        sessionId: z.string().min(16).max(96),
        kind: z.enum(['checkout', 'thief_caught']),
        itemCount: z.number().int().min(1).max(6).default(1),
        wave: z.number().int().min(1).max(40).default(1),
        streak: z.number().int().min(0).max(120).default(0),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de caja no válidos.' });
      return;
    }

    const user = await loadAccount(req);
    const sess = supermarketSessions.get(parsed.data.sessionId);
    const nowMs = Date.now();
    if (!sess || sess.userId !== user.id || sess.expiresAtMs <= nowMs) {
      res.status(403).json({ error: 'Sesión de supermercado inválida o caducada.' });
      return;
    }

    if (sess.lastEventAtMs > 0 && nowMs - sess.lastEventAtMs < SUPERMARKET_MIN_EVENT_INTERVAL_MS) {
      res.status(429).json({ error: 'Demasiado rápido en Caja 1.' });
      return;
    }
    if (sess.eventCount >= SUPERMARKET_MAX_EVENTS_PER_SESSION) {
      res.status(429).json({ error: 'Turno completado. Abre un nuevo turno.' });
      return;
    }

    sess.lastEventAtMs = nowMs;
    sess.eventCount += 1;

    const baseReward =
      parsed.data.kind === 'checkout'
        ? computeCheckoutRewardGzc(parsed.data.itemCount, parsed.data.wave, parsed.data.streak)
        : computeThiefCatchRewardGzc(parsed.data.wave, parsed.data.streak);

    let rewardGzc = 0;
    let earnedToday = 0;
    let remainingCap = 0;
    let balance = 0;
    let isPractice = sess.practice;
    let xpGained = 0;
    let prestigeGained = 0;

    await db.transaction(async (tx) => {
      const stats = await getSupermarketStatsToday(user.id, tx);
      earnedToday = stats.earnedToday;
      remainingCap = stats.remainingCap;

      if (remainingCap <= 0 || sess.practice) {
        isPractice = true;
        sess.practice = true;
        const [w] = await tx.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1);
        balance = w?.balance ?? 0;
        return;
      }

      rewardGzc = Math.min(baseReward, remainingCap);
      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${rewardGzc}`,
          totalEarned: sql`${wallets.totalEarned} + ${rewardGzc}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      balance = updatedWallet.balance;
      earnedToday += rewardGzc;
      remainingCap = Math.max(0, SUPERMARKET_DAILY_CAP - earnedToday);

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'supermarket_shift',
        amount: rewardGzc,
        balanceAfter: updatedWallet.balance,
        description:
          parsed.data.kind === 'checkout'
            ? `Supermercado Mercadona: cobro en Caja 1 (${parsed.data.itemCount} art.)`
            : 'Supermercado Mercadona: ladrón atrapado antes de salir',
        refId: parsed.data.kind === 'checkout' ? 'market-checkout' : 'market-thief',
      });
    });

    if (!isPractice && rewardGzc > 0) {
      xpGained = Math.min(35, Math.max(5, Math.round(rewardGzc / 24)));
      prestigeGained = parsed.data.kind === 'thief_caught' ? 2 : 1;
      await addXpAndPrestige(user.id, xpGained, prestigeGained);
      await advanceMissionProgress(user.id, 'earn_gzc', rewardGzc);
    }

    const state =
      !isPractice && rewardGzc > 0 ? await getBootstrapState(user.uid, user.email) : undefined;

    res.json({
      ok: true,
      kind: parsed.data.kind,
      rewardGzc,
      practice: isPractice,
      hitCap: remainingCap <= 0,
      earnedToday,
      dailyCap: SUPERMARKET_DAILY_CAP,
      remainingCap,
      balance,
      xpGained,
      prestigeGained,
      state,
    });
  } catch (error) {
    handleError(res, error, 'Error registrando la acción del supermercado.');
  }
});

// 7.d El Sendero del Ídolo — Gran Pinar del Sur (Temple Run 3D)
interface PineTempleSession {
  userId: number;
  startedAtMs: number;
  expiresAtMs: number;
  practice: boolean;
  finished: boolean;
}
const pineTempleSessions = new Map<string, PineTempleSession>();

function prunePineTempleSessions(nowMs = Date.now()) {
  if (pineTempleSessions.size < 64) return;
  for (const [id, sess] of pineTempleSessions.entries()) {
    if (sess.expiresAtMs <= nowMs || sess.finished) {
      pineTempleSessions.delete(id);
    }
  }
}

async function getPineTempleStats(userId: number, client: Pick<typeof db, 'select'> = db) {
  const { start, nextReset } = getDailyResetWindow();
  const nextResetIso = nextReset.toISOString();

  const [[earnedRow], [bestRow]] = await Promise.all([
    client
      .select({
        earned: sql<number>`COALESCE(SUM(${transactions.amount}), 0)::int`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.type, 'pine_temple_run'),
          gt(transactions.amount, 0),
          gte(transactions.createdAt, start),
        ),
      ),
    client
      .select({
        bestDistanceM: sql<number>`COALESCE(MAX(${gameHistory.multiplierPct}), 0)::int`,
        bestScore: sql<number>`COALESCE(MAX(${gameHistory.payout}), 0)::int`,
        runsToday: sql<number>`COALESCE(SUM(CASE WHEN ${gameHistory.createdAt} >= ${start} THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(gameHistory)
      .where(
        and(
          eq(gameHistory.userId, userId),
          eq(gameHistory.gameType, 'pine_temple'),
        ),
      ),
  ]);

  const earnedToday = Math.max(0, Number(earnedRow?.earned ?? 0));
  const remainingCap = Math.max(0, PINE_TEMPLE_DAILY_CAP - earnedToday);
  const bestDistanceM = Math.max(0, Number(bestRow?.bestDistanceM ?? 0));
  const bestScore = Math.max(0, Number(bestRow?.bestScore ?? 0));
  const runsToday = Math.max(0, Number(bestRow?.runsToday ?? 0));

  return { earnedToday, remainingCap, nextResetIso, bestDistanceM, bestScore, runsToday };
}

async function fetchPineTempleLeaderboard(): Promise<PineTempleLeaderboardEntry[]> {
  const rows = await db
    .select({
      userId: gameHistory.userId,
      nickname: profiles.nickname,
      username: profiles.username,
      bestDistanceM: sql<number>`COALESCE(MAX(${gameHistory.multiplierPct}), 0)::int`,
      bestScore: sql<number>`COALESCE(MAX(${gameHistory.payout}), 0)::int`,
    })
    .from(gameHistory)
    .innerJoin(profiles, eq(profiles.userId, gameHistory.userId))
    .where(eq(gameHistory.gameType, 'pine_temple'))
    .groupBy(gameHistory.userId, profiles.nickname, profiles.username)
    .orderBy(desc(sql`MAX(${gameHistory.multiplierPct})`), desc(sql`MAX(${gameHistory.payout})`))
    .limit(10);

  return rows.map((r, i) => {
    const dist = Math.max(0, Number(r.bestDistanceM ?? 0));
    return {
      rank: i + 1,
      userId: r.userId,
      name: r.nickname || r.username || 'Explorador',
      bestDistanceM: dist,
      bestScore: Math.max(0, Number(r.bestScore ?? 0)),
      medalName: getPineTempleMedal(dist).name,
    };
  });
}

app.get('/api/pine-temple/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const [stats, walletRow, leaderboard] = await Promise.all([
      getPineTempleStats(user.id),
      db.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1),
      fetchPineTempleLeaderboard(),
    ]);
    res.json({
      earnedToday: stats.earnedToday,
      dailyCap: PINE_TEMPLE_DAILY_CAP,
      remainingCap: stats.remainingCap,
      practice: stats.remainingCap <= 0,
      balance: walletRow[0]?.balance ?? 0,
      nextResetIso: stats.nextResetIso,
      runsToday: stats.runsToday,
      bestDistanceM: stats.bestDistanceM,
      bestScore: stats.bestScore,
      leaderboard,
    });
  } catch (error) {
    handleError(res, error, 'Error cargando el Sendero del Ídolo en el Pinar.');
  }
});

app.post('/api/pine-temple/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const nowMs = Date.now();
    prunePineTempleSessions(nowMs);
    const stats = await getPineTempleStats(user.id);
    const sessionId = crypto.randomBytes(24).toString('hex');
    const practice = stats.remainingCap <= 0;
    pineTempleSessions.set(sessionId, {
      userId: user.id,
      startedAtMs: nowMs,
      expiresAtMs: nowMs + PINE_TEMPLE_SESSION_TTL_MS,
      practice,
      finished: false,
    });
    res.json({
      ok: true,
      sessionId,
      practice,
      earnedToday: stats.earnedToday,
      dailyCap: PINE_TEMPLE_DAILY_CAP,
      remainingCap: stats.remainingCap,
      nextResetIso: stats.nextResetIso,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo iniciar la carrera en el Sendero del Pinar.');
  }
});

app.post('/api/pine-temple/finish', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        sessionId: z.string().min(16).max(96),
        distanceM: z.number().int().min(0).max(50_000),
        score: z.number().int().min(0).max(2_000_000),
        relics: z.number().int().min(0).max(5_000),
        idols: z.number().int().min(0).max(200).default(0),
        maxCombo: z.number().int().min(1).max(200).default(1),
        nearMisses: z.number().int().min(0).max(500).default(0),
        elapsedMs: z.number().int().min(0).max(3_600_000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de carrera no válidos.' });
      return;
    }

    const user = await loadAccount(req);
    const sess = pineTempleSessions.get(parsed.data.sessionId);
    const nowMs = Date.now();
    if (!sess || sess.userId !== user.id || sess.expiresAtMs <= nowMs || sess.finished) {
      res.status(403).json({ error: 'Sesión de carrera inválida o ya finalizada.' });
      return;
    }

    sess.finished = true;
    const serverElapsedMs = Math.max(PINE_TEMPLE_MIN_ELAPSED_MS, nowMs - sess.startedAtMs);
    const plausibleMaxDist = Math.max(90, Math.round((serverElapsedMs / 1000) * 38));
    const safeDistanceM = Math.min(parsed.data.distanceM, plausibleMaxDist);
    const safeRelics = Math.min(parsed.data.relics, Math.max(5, Math.round(safeDistanceM * 0.65)));
    const safeIdols = Math.min(parsed.data.idols, Math.max(0, Math.floor(safeDistanceM / 30) + 1));

    const medal = getPineTempleMedal(safeDistanceM);
    const baseReward = computePineTempleRewardGzc({
      distanceM: safeDistanceM,
      relics: safeRelics,
      idols: safeIdols,
      maxCombo: parsed.data.maxCombo,
      nearMisses: parsed.data.nearMisses,
    });

    let rewardGzc = 0;
    let earnedToday = 0;
    let remainingCap = 0;
    let balance = 0;
    let isPractice = sess.practice;
    let bestDistanceM = safeDistanceM;
    let bestScore = parsed.data.score;
    let newRecord = false;

    await db.transaction(async (tx) => {
      const stats = await getPineTempleStats(user.id, tx);
      earnedToday = stats.earnedToday;
      remainingCap = stats.remainingCap;
      newRecord = safeDistanceM > stats.bestDistanceM;
      bestDistanceM = Math.max(stats.bestDistanceM, safeDistanceM);
      bestScore = Math.max(stats.bestScore, parsed.data.score);

      await tx.insert(gameHistory).values({
        userId: user.id,
        gameType: 'pine_temple',
        betAmount: safeRelics,
        choice: `${safeDistanceM}m`,
        resultText: medal.name,
        multiplierPct: safeDistanceM,
        payout: parsed.data.score,
        won: true,
      });

      if (remainingCap <= 0 || sess.practice || baseReward <= 0) {
        isPractice = remainingCap <= 0 || sess.practice;
        const [w] = await tx
          .select({ balance: wallets.balance })
          .from(wallets)
          .where(eq(wallets.userId, user.id))
          .limit(1);
        balance = w?.balance ?? 0;
        return;
      }

      rewardGzc = Math.min(baseReward, remainingCap);
      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${rewardGzc}`,
          totalEarned: sql`${wallets.totalEarned} + ${rewardGzc}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      balance = updatedWallet.balance;
      earnedToday += rewardGzc;
      remainingCap = Math.max(0, PINE_TEMPLE_DAILY_CAP - earnedToday);

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'pine_temple_run',
        amount: rewardGzc,
        balanceAfter: updatedWallet.balance,
        description: `Sendero del Ídolo (${safeDistanceM} m · ${safeRelics} reliquias)`,
        refId: `pine-temple-${safeDistanceM}m`,
      });
    });

    const xpGained = !isPractice && rewardGzc > 0 ? Math.min(55, Math.max(6, Math.round(rewardGzc / 14))) : 0;
    const prestigeGained = !isPractice && safeDistanceM >= 220 ? (safeDistanceM >= 480 ? 4 : 2) : 0;
    if (!isPractice && rewardGzc > 0) {
      await addXpAndPrestige(user.id, xpGained, prestigeGained);
      await advanceMissionProgress(user.id, 'earn_gzc', rewardGzc);
    }

    const state =
      !isPractice && rewardGzc > 0 ? await getBootstrapState(user.uid, user.email) : undefined;

    res.json({
      ok: true,
      rewardGzc,
      practice: isPractice,
      hitCap: remainingCap <= 0,
      earnedToday,
      dailyCap: PINE_TEMPLE_DAILY_CAP,
      remainingCap,
      balance,
      xpGained,
      prestigeGained,
      newRecord,
      bestDistanceM,
      bestScore,
      medal,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo guardar el resultado del Sendero del Pinar.');
  }
});

// 8. Salón de Juegos (Server-authoritative CSPRNG betting)
const salonSchema = z.object({
  gameType: z.enum(['ruleta', 'moneda', 'tombola', 'dados', 'galgos', 'rasca', 'poquer']),
  betAmount: z.number().int().min(1).max(10_000_000),
  choice: z.string().max(40).default('banca'),
});

const salonCooldownMs = 500;
const lastSalonPlayByUser = new Map<number, number>();

app.post('/api/salon/play', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = salonSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Introduce una apuesta válida (mínimo 1 GZC).' });
      return;
    }

    const user = await loadAccount(req);
    const nowMs = Date.now();
    const prevPlay = lastSalonPlayByUser.get(user.id) ?? 0;
    if (nowMs - prevPlay < salonCooldownMs) {
      res.status(429).json({ error: 'Espera un instante antes de volver a apostar.' });
      return;
    }
    lastSalonPlayByUser.set(user.id, nowMs);

    const cfg = await getGameConfig();
    const { gameType, betAmount, choice } = parsed.data;

    const outcome = resolveSalonGame(gameType, betAmount, choice, cfg);

    const txResult = await db.transaction(async (tx) => {
      const debited = await debitTotalFunds(tx, user.id, betAmount);

      if (!debited) {
        throw Object.assign(new Error('No tienes suficientes GazulCoins para esta apuesta.'), { status: 400 });
      }

      let finalBalance = debited.balance;
      if (outcome.payout > 0) {
        const [credited] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${outcome.payout}`,
            totalEarned: sql`${wallets.totalEarned} + ${outcome.payout}`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, user.id))
          .returning();
        finalBalance = credited.balance;
      }

      const net = outcome.payout - betAmount;
      await tx.insert(transactions).values({
        userId: user.id,
        type: net >= 0 ? 'bet_win' : 'bet_loss',
        amount: net,
        balanceAfter: finalBalance,
        description: `Salón (${gameType}): ${outcome.resultText}`,
      });

      const [hist] = await tx
        .insert(gameHistory)
        .values({
          userId: user.id,
          gameType,
          betAmount,
          choice,
          resultText: outcome.resultText,
          multiplierPct: outcome.multiplierPct,
          payout: outcome.payout,
          won: outcome.won,
        })
        .returning();

      await tx
        .update(profiles)
        .set({
          totalBetsPlayed: sql`${profiles.totalBetsPlayed} + 1`,
          totalBetsWon: outcome.won ? sql`${profiles.totalBetsWon} + 1` : profiles.totalBetsWon,
        })
        .where(eq(profiles.userId, user.id));

      return { finalBalance, hist };
    });

    if (outcome.won) {
      await advanceMissionProgress(user.id, 'win_games', 1);
      await advanceMissionProgress(user.id, 'earn_gzc', outcome.payout);
      await addXpAndPrestige(user.id, 14, outcome.multiplierPct >= 500 ? 35 : 5);
    } else {
      await addXpAndPrestige(user.id, 4, 0);
    }

    if (outcome.payout >= 2000) {
      const [prof] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
      broadcastGlobal({
        type: 'world:event',
        text: `¡Premio gordo! ${prof?.nickname ?? 'Un vecino'} ganó ${outcome.payout.toLocaleString('es-ES')} GZC en ${gameType}.`,
      });
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({
      outcome,
      historyEntry: txResult.hist,
      state,
    });
  } catch (error) {
    handleError(res, error, 'Error ejecutando la partida.');
  }
});

app.get('/api/salon/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const rows = await db
      .select()
      .from(gameHistory)
      .where(eq(gameHistory.userId, user.id))
      .orderBy(desc(gameHistory.createdAt))
      .limit(30);
    res.json({
      history: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    });
  } catch (error) {
    handleError(res, error, 'Error cargando historial del salón.');
  }
});

app.get('/api/salon/predictions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const preds = await db.select().from(predictions).orderBy(desc(predictions.createdAt));
    const myBetsRows = await db
      .select()
      .from(predictionBets)
      .where(eq(predictionBets.userId, user.id));

    const result = preds.map((p) => ({
      id: p.id,
      title: p.title,
      options: JSON.parse(p.optionsJson) as string[],
      status: p.status,
      winningOption: p.winningOption,
      multiplierPct: p.multiplierPct,
      closesAt: p.closesAt.toISOString(),
      myBets: myBetsRows
        .filter((b) => b.predictionId === p.id)
        .map((b) => ({
          option: b.option,
          amount: b.amount,
          settled: b.settled,
          payout: b.payout,
        })),
    }));
    res.json({ predictions: result });
  } catch (error) {
    handleError(res, error, 'Error cargando predicciones.');
  }
});

app.post('/api/salon/predictions/:id/bet', requireAuth, async (req: AuthRequest, res) => {
  try {
    const predId = Number(req.params.id);
    const parsed = z
      .object({ option: z.string().min(1).max(80), amount: z.number().int().min(1).max(10_000_000) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Introduce una apuesta válida (mínimo 1 GZC).' });
      return;
    }

    const user = await loadAccount(req);

    await db.transaction(async (tx) => {
      const [pred] = await tx.select().from(predictions).where(eq(predictions.id, predId)).limit(1);
      if (!pred || pred.status !== 'open') {
        throw Object.assign(new Error('Esta predicción ya está cerrada.'), { status: 400 });
      }
      const options = JSON.parse(pred.optionsJson) as string[];
      if (!options.includes(parsed.data.option)) {
        throw Object.assign(new Error('Opción no válida.'), { status: 400 });
      }
      const w = await debitTotalFunds(tx, user.id, parsed.data.amount);
      if (!w) {
        throw Object.assign(new Error('Saldo insuficiente en GazulCoins.'), { status: 400 });
      }
      await tx.insert(predictionBets).values({
        predictionId: predId,
        userId: user.id,
        option: parsed.data.option,
        amount: parsed.data.amount,
      });
      await tx.insert(transactions).values({
        userId: user.id,
        type: 'bet_loss',
        amount: -parsed.data.amount,
        balanceAfter: w.balance,
        description: `Predicción: ${parsed.data.option} (${pred.title})`,
      });
    });

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ state });
  } catch (error) {
    handleError(res, error, 'Error registrando predicción.');
  }
});

// 9. Clans & Passive Investment
app.get('/api/clans/battles', requireAuth, async (_req, res) => {
  res.json({ battles: [] });
});

app.post('/api/clans/:id/join', requireAuth, async (req: AuthRequest, res) => {
  try {
    const clanId = Number(req.params.id);
    if (!Number.isInteger(clanId) || clanId <= 0) {
      res.status(400).json({ error: 'ID de clan inválido.' });
      return;
    }
    const user = await loadAccount(req);
    await ensureClanMembershipTable();

    const joinedClan = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .for('update')
        .limit(1);

      if (profile?.clanId !== null && profile?.clanId !== undefined) {
        throw Object.assign(
          new Error(
            `Ya perteneces a un clan. Para entrar en otro, primero sal pagando ${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC.`,
          ),
          { status: 403 },
        );
      }

      const [clan] = await tx
        .select()
        .from(clans)
        .where(eq(clans.id, clanId))
        .for('update')
        .limit(1);
      if (!clan) {
        throw Object.assign(new Error('Clan no encontrado.'), { status: 404 });
      }

      const updated = await tx
        .update(profiles)
        .set({ clanId: clan.id })
        .where(and(eq(profiles.userId, user.id), isNull(profiles.clanId)))
        .returning({ userId: profiles.userId });

      if (updated.length === 0) {
        throw Object.assign(
          new Error(`Ya perteneces a un clan. Primero sal pagando ${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC.`),
          { status: 403 },
        );
      }

      await tx
        .insert(playerClanMemberships)
        .values({
          userId: user.id,
          clanId: clan.id,
          joinedInvestedBaseline: clan.xp,
          totalContributed: 0,
          joinedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: playerClanMemberships.userId,
          set: {
            clanId: clan.id,
            joinedInvestedBaseline: clan.xp,
            totalContributed: 0,
            joinedAt: new Date(),
          },
        });

      return clan;
    });

    const live = liveClients.get(user.uid);
    if (live) {
      live.player.clanSlug = joinedClan.slug;
      live.player.clanColor = joinedClan.color;
      broadcastToRoom(live.player.roomCode, { type: 'player:joined', player: live.player }, user.uid);
    }

    await addXpAndPrestige(user.id, 25, 20);
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ state });
  } catch (error) {
    handleError(res, error, 'No se pudo unir al clan.');
  }
});

app.post('/api/clans/:id/leave', requireAuth, async (req: AuthRequest, res) => {
  try {
    const clanId = Number(req.params.id);
    if (!Number.isInteger(clanId) || clanId <= 0) {
      res.status(400).json({ error: 'ID de clan inválido.' });
      return;
    }
    const user = await loadAccount(req);
    await ensureClanMembershipTable();

    const result = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .for('update')
        .limit(1);

      if (!profile?.clanId) {
        throw Object.assign(new Error('No perteneces a ningún clan actualmente.'), { status: 400 });
      }
      if (profile.clanId !== clanId) {
        throw Object.assign(new Error('Solo puedes salir de tu clan actual.'), { status: 403 });
      }

      const [clanRow] = await tx
        .select()
        .from(clans)
        .where(eq(clans.id, clanId))
        .for('update')
        .limit(1);
      if (!clanRow) {
        throw Object.assign(new Error('Clan no encontrado.'), { status: 404 });
      }

      const w = await debitTotalFunds(tx, user.id, CLAN_LEAVE_FEE_GZC);
      if (!w) {
        throw Object.assign(
          new Error(
            `Necesitas ${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC (entre efectivo y caja fuerte) para salir del clan.`,
          ),
          { status: 400 },
        );
      }

      await tx
        .update(profiles)
        .set({ clanId: null })
        .where(and(eq(profiles.userId, user.id), eq(profiles.clanId, clanId)));

      await tx
        .delete(playerClanMemberships)
        .where(eq(playerClanMemberships.userId, user.id));

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'clan_leave',
        amount: -CLAN_LEAVE_FEE_GZC,
        balanceAfter: w.balance,
        description: `Salida del ${clanRow.name}: -${CLAN_LEAVE_FEE_GZC.toLocaleString('es-ES')} GZC`,
      });

      return { leftClanName: clanRow.name };
    });

    const live = liveClients.get(user.uid);
    if (live) {
      live.player.clanSlug = null;
      live.player.clanColor = null;
      broadcastToRoom(live.player.roomCode, { type: 'player:joined', player: live.player }, user.uid);
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({
      leftClanName: result.leftClanName,
      feePaid: CLAN_LEAVE_FEE_GZC,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo salir del clan.');
  }
});

app.post('/api/clans/:id/contribute', requireAuth, async (req: AuthRequest, res) => {
  try {
    const clanId = Number(req.params.id);
    if (!Number.isInteger(clanId) || clanId <= 0) {
      res.status(400).json({ error: 'ID de clan inválido.' });
      return;
    }
    const check = validateClanContributionAmount(req.body?.amount);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const amount = check.amount;

    const user = await loadAccount(req);
    await ensureClanMembershipTable();
    const { start: startOfDay } = getDailyResetWindow();

    const result = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.userId, user.id))
        .for('update')
        .limit(1);
      if (!profile?.clanId) {
        throw Object.assign(
          new Error('Primero debes unirte a un clan de Alcalá para aportar fondos.'),
          { status: 400 },
        );
      }
      if (profile.clanId !== clanId) {
        throw Object.assign(new Error('Solo puedes aportar dinero a tu clan actual.'), {
          status: 403,
        });
      }

      const [clanRow] = await tx
        .select()
        .from(clans)
        .where(eq(clans.id, clanId))
        .for('update')
        .limit(1);
      if (!clanRow) {
        throw Object.assign(new Error('Clan no encontrado.'), { status: 404 });
      }

      const [todayRow] = await tx
        .select({ total: sql<number>`coalesce(sum(abs(${transactions.amount})), 0)::bigint` })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'clan_invest'),
            gte(transactions.createdAt, startOfDay),
          ),
        );
      const donatedToday = Math.max(0, Number(todayRow?.total ?? 0));
      if (donatedToday + amount > CLAN_DAILY_CAP) {
        throw Object.assign(
          new Error(
            `Límite diario de aportación al clan alcanzado (${donatedToday.toLocaleString('es-ES')}/${CLAN_DAILY_CAP.toLocaleString('es-ES')} GZC hoy). Vuelve mañana.`,
          ),
          { status: 400 },
        );
      }

      const w = await debitTotalFunds(tx, user.id, amount);
      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${amount.toLocaleString('es-ES')} GZC para aportar al clan.`),
          { status: 400 },
        );
      }

      const [{ count: memberCount }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(profiles)
        .where(eq(profiles.clanId, clanId));

      const [updatedClan] = await tx
        .update(clans)
        .set({
          xp: sql`${clans.xp} + ${amount}`,
        })
        .where(eq(clans.id, clanId))
        .returning({ xp: clans.xp });
      const nextInvested = Number(updatedClan?.xp ?? clanRow.xp + amount);
      const breakdown = computeClanPassiveBreakdown(Number(memberCount ?? 1), nextInvested);
      if (breakdown.level !== clanRow.level) {
        await tx
          .update(clans)
          .set({ level: breakdown.level })
          .where(eq(clans.id, clanId));
      }

      await tx
        .insert(playerClanMemberships)
        .values({
          userId: user.id,
          clanId,
          joinedInvestedBaseline: clanRow.xp,
          totalContributed: amount,
          joinedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: playerClanMemberships.userId,
          set: {
            totalContributed: sql`${playerClanMemberships.totalContributed} + ${amount}`,
          },
        });

      const [membershipRow] = await tx
        .select()
        .from(playerClanMemberships)
        .where(eq(playerClanMemberships.userId, user.id))
        .limit(1);

      const personal = computeClanMemberIncomeBreakdown({
        memberCount: Number(memberCount ?? 1),
        clanTotalInvestedGzc: nextInvested,
        joinInvestedBaseline: Number(membershipRow?.joinedInvestedBaseline ?? clanRow.xp),
      });

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'clan_invest',
        amount: -amount,
        balanceAfter: w.balance,
        description: `Aportación al ${clanRow.name}: +${amount.toLocaleString('es-ES')} GZC (tu renta: ${personal.totalIncomePerHour} GZC/h)`,
      });

      return {
        clanName: clanRow.name,
        contributed: amount,
        totalIncomePerHour: personal.totalIncomePerHour,
      };
    });

    await advanceMissionProgress(user.id, 'clan_invest', 1);
    const xpGain = Math.max(2, Math.floor(amount / 15));
    const prestigeGain = Math.max(1, Math.floor(amount / 50));
    await addXpAndPrestige(user.id, xpGain, prestigeGain);

    const state = await getBootstrapState(user.uid, user.email);
    res.json({
      contributed: result.contributed,
      totalIncomePerHour: result.totalIncomePerHour,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo aportar dinero al clan.');
  }
});

app.post('/api/clans/:id/challenge', requireAuth, async (_req, res) => {
  res.status(410).json({ error: 'Las batallas entre clanes se han sustituido por aportaciones pasivas en equipo.' });
});

app.post('/api/clans/:id/recover', requireAuth, async (_req, res) => {
  res.status(410).json({ error: 'Los clanes ya no tienen resistencia ni combates.' });
});

// 10. Missions tracking & claiming
app.post('/api/missions/track', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ zone: z.string().min(2).max(40) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Zona inválida.' });
      return;
    }
    const user = await loadAccount(req);
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
    let visited: string[] = ['alameda'];
    try {
      visited = JSON.parse(profile?.visitedZones ?? '["alameda"]');
    } catch {
      visited = ['alameda'];
    }
    if (!visited.includes(parsed.data.zone)) {
      visited.push(parsed.data.zone);
      await db
        .update(profiles)
        .set({ visitedZones: JSON.stringify(visited) })
        .where(eq(profiles.userId, user.id));
    }
    if (parsed.data.zone === 'plaza-alta') {
      await advanceMissionProgress(user.id, 'visit_plaza_alta', 1, 1);
    }
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ state });
  } catch (error) {
    handleError(res, error, 'Error registrando exploración.');
  }
});

app.post('/api/missions/:id/claim', requireAuth, async (req: AuthRequest, res) => {
  try {
    const missionId = Number(req.params.id);
    const user = await loadAccount(req);

    const reward = await db.transaction(async (tx) => {
      const [m] = await tx.select().from(missions).where(eq(missions.id, missionId)).limit(1);
      if (!m) throw Object.assign(new Error('Misión no encontrada.'), { status: 404 });

      const [mp] = await tx
        .select()
        .from(missionProgress)
        .where(and(eq(missionProgress.userId, user.id), eq(missionProgress.missionId, m.id)))
        .limit(1);
      const expectedResetDate =
        m.period === 'daily'
          ? getDailyResetWindow().dayKey
          : m.period === 'weekly'
            ? getWeeklyResetWindow().weekKey
            : 'permanent';
      if (!mp || (m.period !== 'legendary' && mp.resetDate !== expectedResetDate) || !mp.completed) {
        throw Object.assign(new Error('Aún no has completado esta misión en el periodo actual.'), { status: 400 });
      }
      if (mp.claimed) {
        throw Object.assign(new Error('Ya reclamaste esta recompensa.'), { status: 400 });
      }

      const [w] = await tx.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
      const totalBonus = w?.missionBonusPct ?? 0;
      const gzc = Math.round(m.rewardGzc * (1 + totalBonus / 100));
      const nextBal = (w?.balance ?? 0) + gzc;

      await tx
        .update(missionProgress)
        .set({ claimed: true, updatedAt: new Date() })
        .where(eq(missionProgress.id, mp.id));

      await tx
        .update(wallets)
        .set({
          balance: nextBal,
          totalEarned: (w?.totalEarned ?? 0) + gzc,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id));

      if (m.rewardTitle) {
        await tx
          .update(profiles)
          .set({ title: m.rewardTitle })
          .where(eq(profiles.userId, user.id));
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'mission_reward',
        amount: gzc,
        balanceAfter: nextBal,
        description: `Misión completada: ${m.title}`,
        refId: m.slug,
      });

      return { gzc, prestige: m.rewardPrestige };
    });

    await addXpAndPrestige(user.id, 40, reward.prestige);
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ reward, state });
  } catch (error) {
    handleError(res, error, 'Error reclamando misión.');
  }
});

// 11. Rankings (all 8 categories)
app.get('/api/rankings', requireAuth, async (_req, res) => {
  try {
    const allProfiles = await db
      .select({
        profile: profiles,
        balance: wallets.balance,
        vaultBalance: wallets.vaultBalance,
        incomeMultiplierPct: wallets.incomeMultiplierPct,
        createdAt: users.createdAt,
      })
      .from(profiles)
      .innerJoin(wallets, eq(profiles.userId, wallets.userId))
      .innerJoin(users, eq(profiles.userId, users.id));

    const allClans = await fetchEnrichedClans();
    const clanMap = new Map(allClans.map((c) => [c.id, c]));

    const allOwnedProps = await db
      .select({
        ownerUserId: properties.ownerUserId,
        name: properties.name,
        level: properties.level,
        baseIncome: properties.baseIncomePerHour,
        totalInvested: properties.totalInvested,
      })
      .from(properties)
      .where(sql`${properties.ownerUserId} IS NOT NULL`);

    const pCountMap = new Map<number, { count: number; maxInvested: number }>();
    const bestPropMap = new Map<number, { name: string; income: number; level: number }>();
    const userPropsMap = new Map<number, { name: string; level: number; incomePerHour: number }[]>();

    for (const bp of allOwnedProps) {
      if (bp.ownerUserId === null) continue;
      const inc = effectivePropertyIncome({
        ownerUserId: bp.ownerUserId,
        baseIncomePerHour: bp.baseIncome,
        level: bp.level,
        totalInvested: bp.totalInvested,
      });

      const pc = pCountMap.get(bp.ownerUserId) ?? { count: 0, maxInvested: 0 };
      pc.count += 1;
      if (bp.totalInvested > pc.maxInvested) pc.maxInvested = bp.totalInvested;
      pCountMap.set(bp.ownerUserId, pc);

      const currBest = bestPropMap.get(bp.ownerUserId);
      if (!currBest || inc > currBest.income) {
        bestPropMap.set(bp.ownerUserId, { name: bp.name, income: inc, level: bp.level });
      }

      const list = userPropsMap.get(bp.ownerUserId) ?? [];
      list.push({ name: bp.name, level: bp.level, incomePerHour: inc });
      userPropsMap.set(bp.ownerUserId, list);
    }

    // Fetch passive items, clan cosmetics, and active events for exact GZC/h breakdown
    const allUserPassives = await db
      .select({
        userId: playerPassiveItems.userId,
        name: passiveItems.name,
        qty: playerPassiveItems.quantity,
        incomePerHour: passiveItems.incomePerHour,
      })
      .from(playerPassiveItems)
      .innerJoin(passiveItems, eq(playerPassiveItems.itemId, passiveItems.id));

    const userPassivesMap = new Map<number, { name: string; qty: number; incomePerHour: number }[]>();
    for (const row of allUserPassives) {
      const list = userPassivesMap.get(row.userId) ?? [];
      list.push({ name: row.name, qty: row.qty, incomePerHour: row.qty * row.incomePerHour });
      userPassivesMap.set(row.userId, list);
    }

    const allUserBoutique = await db
      .select({
        userId: inventory.userId,
        count: sql<number>`count(*)::int`,
      })
      .from(inventory)
      .innerJoin(shopItems, eq(inventory.shopItemId, shopItems.id))
      .where(eq(shopItems.category, 'boutique'))
      .groupBy(inventory.userId);
    const userBoutiqueMap = new Map<number, number>(
      allUserBoutique.map((r) => [r.userId, Number(r.count ?? 0)]),
    );

    const allUserCosmetics = await db
      .select({
        userId: playerClanCosmetics.userId,
        itemSlug: playerClanCosmetics.itemSlug,
        quantity: playerClanCosmetics.quantity,
      })
      .from(playerClanCosmetics);
    const cosmeticLookup = new Map(CLAN_COSMETICS_TABLE.map((c) => [c.slug, c]));
    const userCosmeticsMap = new Map<number, { name: string; qty: number; incomePerHour: number }[]>();
    for (const row of allUserCosmetics) {
      const resolvedSlug = LEGACY_CLAN_COSMETIC_REDIRECT[row.itemSlug] ?? row.itemSlug;
      const def = cosmeticLookup.get(resolvedSlug);
      if (!def || def.incomePerHour <= 0) continue;
      const list = userCosmeticsMap.get(row.userId) ?? [];
      list.push({ name: def.name, qty: row.quantity, incomePerHour: def.incomePerHour * row.quantity });
      userCosmeticsMap.set(row.userId, list);
    }

    const activePassiveEvents = await db
      .select({ bonusPct: events.bonusPct })
      .from(events)
      .where(and(eq(events.active, true), eq(events.bonusType, 'passive_income')));
    const eventPassivePct = activePassiveEvents.reduce((acc, ev) => acc + ev.bonusPct, 0);

    await ensureClanMembershipTable();
    const allMemberships = await db.select().from(playerClanMemberships);
    const membershipMap = new Map(allMemberships.map((m) => [m.userId, m]));

    const [{ byUserId: churchDevotionMap }, { byUserId: jerezChurchDevotionMap }] = await Promise.all([
      computeAllChurchDevotion(),
      computeJerezChurchDevotion(),
    ]);

    const buildIncomeBreakdown = (row: (typeof allProfiles)[number]) => {
      const c = row.profile.clanId ? clanMap.get(row.profile.clanId) : undefined;
      const clanIncomeBonusPct = 0;
      const membership = membershipMap.get(row.profile.userId);
      const baseline =
        c && membership && membership.clanId === c.id
          ? Number(membership.joinedInvestedBaseline ?? 0)
          : (c?.investedGzc ?? 0);
      const clanPassiveBasePerHour = c
        ? computeClanMemberIncomeBreakdown({
            memberCount: c.memberCount,
            clanTotalInvestedGzc: c.investedGzc,
            joinInvestedBaseline: baseline,
          }).totalIncomePerHour
        : 0;
      const propsBonusPct = row.incomeMultiplierPct + clanIncomeBonusPct;

      const propsList = [...(userPropsMap.get(row.profile.userId) ?? [])].sort(
        (a, b) => b.incomePerHour - a.incomePerHour,
      );
      const passivesList = [...(userPassivesMap.get(row.profile.userId) ?? [])].sort(
        (a, b) => b.incomePerHour - a.incomePerHour,
      );
      const cosmeticsList = [...(userCosmeticsMap.get(row.profile.userId) ?? [])].sort(
        (a, b) => b.incomePerHour - a.incomePerHour,
      );

      const propertiesBasePerHour = propsList.reduce((s, p) => s + p.incomePerHour, 0);
      const boutiqueIncomePerHour =
        (userBoutiqueMap.get(row.profile.userId) ?? 0) * BOUTIQUE_ITEM_INCOME_PER_HOUR;
      const passiveItemsBasePerHour =
        passivesList.reduce((s, p) => s + p.incomePerHour, 0) + boutiqueIncomePerHour;
      const clanCosmeticsBasePerHour = cosmeticsList.reduce((s, p) => s + p.incomePerHour, 0);
      const myChurch = churchDevotionMap.get(row.profile.userId);
      const myJerezChurch = jerezChurchDevotionMap.get(row.profile.userId);
      const churchBasePerHour = (myChurch?.basePerHour ?? 0) + (myJerezChurch?.basePerHour ?? 0);
      const churchRankBonusPerHour = (myChurch?.rankBonusPerHour ?? 0) + (myJerezChurch?.rankBonusPerHour ?? 0);
      const churchRank = myChurch?.rank ?? null;

      const totalPerHour = Number(
        (
          propertiesBasePerHour * (propsBonusPct / 100) +
          (passiveItemsBasePerHour + clanCosmeticsBasePerHour) * ((100 + eventPassivePct) / 100) +
          clanPassiveBasePerHour +
          churchBasePerHour +
          churchRankBonusPerHour
        ).toFixed(2),
      );

      return {
        totalPerHour,
        propertiesBasePerHour,
        propertiesBonusPct: propsBonusPct - 100,
        passiveItemsBasePerHour,
        clanCosmeticsBasePerHour,
        clanPassiveBasePerHour,
        churchBasePerHour,
        churchRankBonusPerHour,
        churchRank,
        eventBonusPct: eventPassivePct,
        properties: propsList,
        passiveItems: passivesList,
        clanCosmetics: cosmeticsList,
      };
    };

    const incomeCache = new Map<number, ReturnType<typeof buildIncomeBreakdown>>();
    for (const row of allProfiles) {
      incomeCache.set(row.profile.userId, buildIncomeBreakdown(row));
    }

    const mapEntry = (
      row: (typeof allProfiles)[number],
      idx: number,
      value: number,
      extra?: string,
    ) => {
      const c = row.profile.clanId ? clanMap.get(row.profile.clanId) : undefined;
      const breakdown = incomeCache.get(row.profile.userId);
      return {
        rank: idx + 1,
        userId: row.profile.userId,
        name: row.profile.nickname,
        clanSlug: c?.slug ?? null,
        clanColor: c?.color ?? null,
        title: row.profile.title,
        value,
        extra,
        cashBalance: Number(row.balance ?? 0),
        vaultBalance: Number(row.vaultBalance ?? 0),
        incomePerHour: breakdown?.totalPerHour ?? 0,
        incomeBreakdown: breakdown,
        hasSafehouse: Boolean(
          row.profile.safehousePropertyId || (pCountMap.get(row.profile.userId)?.count ?? 0) > 0,
        ),
      };
    };

    const richest = [...allProfiles]
      .sort(
        (a, b) =>
          Number(b.balance ?? 0) + Number(b.vaultBalance ?? 0) -
          (Number(a.balance ?? 0) + Number(a.vaultBalance ?? 0)),
      )
      .slice(0, 20)
      .map((r, i) =>
        mapEntry(r, i, Number(r.balance ?? 0) + Number(r.vaultBalance ?? 0), 'GZC'),
      );

    const mostProps = [...allProfiles]
      .sort((a, b) => (pCountMap.get(b.profile.userId)?.count ?? 0) - (pCountMap.get(a.profile.userId)?.count ?? 0))
      .slice(0, 20)
      .map((r, i) => mapEntry(r, i, pCountMap.get(r.profile.userId)?.count ?? 0, 'propiedades'));

    const highestLevel = [...allProfiles]
      .sort((a, b) => b.profile.level - a.profile.level || b.profile.xp - a.profile.xp)
      .slice(0, 20)
      .map((r, i) => mapEntry(r, i, r.profile.level, `Nv. (${r.profile.xp} XP)`));

    const mostBetWins = [...allProfiles]
      .sort((a, b) => b.profile.totalBetsWon - a.profile.totalBetsWon)
      .slice(0, 20)
      .map((r, i) => mapEntry(r, i, r.profile.totalBetsWon, 'victorias'));

    const bestBusiness = [...allProfiles]
      .sort((a, b) => (bestPropMap.get(b.profile.userId)?.income ?? 0) - (bestPropMap.get(a.profile.userId)?.income ?? 0))
      .slice(0, 20)
      .map((r, i) => {
        const bp = bestPropMap.get(r.profile.userId);
        return mapEntry(r, i, bp?.income ?? 0, bp ? `${bp.name} (Nv.${bp.level})` : 'Sin negocios');
      });

    const mostPrestige = [...allProfiles]
      .sort((a, b) => b.profile.prestige - a.profile.prestige)
      .slice(0, 20)
      .map((r, i) => mapEntry(r, i, r.profile.prestige, 'prestigio'));

    const mostVeteran = [...allProfiles]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, 20)
      .map((r, i) =>
        mapEntry(
          r,
          i,
          Math.max(1, Math.floor((Date.now() - r.createdAt.getTime()) / 86400000) + 1),
          'días',
        ),
      );

    const topClans = [...allClans].sort((a, b) => b.xp - a.xp || b.territoriesCount - a.territoriesCount);
    const highwayTop = await fetchHighwayLeaderboard(20);

    res.json({
      richest,
      mostProps,
      topClans,
      highestLevel,
      mostBetWins,
      bestBusiness,
      mostPrestige,
      mostVeteran,
      highwayTop,
    });
  } catch (error) {
    handleError(res, error, 'Error cargando rankings.');
  }
});

// 12. Private rooms, friends & chat messages
app.get('/api/rooms', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const rooms = await db
      .select()
      .from(privateRooms)
      .orderBy(desc(privateRooms.createdAt))
      .limit(20);
    const online = [...liveClients.values()].map((c) => c.player);
    res.json({ rooms, online, currentUserId: user.id });
  } catch (error) {
    handleError(res, error, 'Error cargando salas privadas.');
  }
});

app.post('/api/rooms', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ name: z.string().trim().min(2).max(36) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Nombre de partida inválido.' });
      return;
    }
    const user = await loadAccount(req);
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    const [room] = await db
      .insert(privateRooms)
      .values({ code, name: parsed.data.name, hostUserId: user.id })
      .returning();
    await db.update(profiles).set({ roomCode: code }).where(eq(profiles.userId, user.id));
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ room, state });
  } catch (error) {
    handleError(res, error, 'Error creando sala privada.');
  }
});

app.post('/api/rooms/join', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ code: z.string().trim().min(2).max(16) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Código no válido.' });
      return;
    }
    const user = await loadAccount(req);
    const code = parsed.data.code.toLowerCase() === 'global' ? 'global' : parsed.data.code.toUpperCase();
    if (code !== 'global') {
      const [room] = await db
        .select()
        .from(privateRooms)
        .where(eq(privateRooms.code, code))
        .limit(1);
      if (!room) {
        res.status(404).json({ error: 'No existe ninguna partida con ese código.' });
        return;
      }
    }
    await db.update(profiles).set({ roomCode: code }).where(eq(profiles.userId, user.id));
    const client = liveClients.get(user.uid);
    if (client) client.player.roomCode = code;
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ state });
  } catch (error) {
    handleError(res, error, 'No se pudo unir a la sala.');
  }
});

app.get('/api/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
    const roomCode = profile?.roomCode ?? 'global';
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.roomCode, roomCode))
      .orderBy(desc(messages.createdAt))
      .limit(50);
    res.json({
      roomCode,
      messages: rows.reverse().map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
    });
  } catch (error) {
    handleError(res, error, 'Error cargando mensajes.');
  }
});

app.post('/api/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ body: z.string().trim().min(1).max(240) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'El mensaje no puede estar vacío.' });
      return;
    }
    const user = await loadAccount(req);
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
    const clan = profile?.clanId
      ? (await db.select().from(clans).where(eq(clans.id, profile.clanId)).limit(1))[0]
      : null;

    const roomCode = profile?.roomCode ?? 'global';
    const [msg] = await db
      .insert(messages)
      .values({
        roomCode,
        userId: user.id,
        senderName: profile?.nickname ?? 'Vecino',
        clanSlug: clan?.slug ?? null,
        clanColor: clan?.color ?? null,
        body: parsed.data.body,
      })
      .returning();

    const payload = { ...msg, createdAt: msg.createdAt.toISOString() };
    broadcastToRoom(roomCode, { type: 'chat:message', message: payload });
    res.json({ message: payload });
  } catch (error) {
    handleError(res, error, 'Error enviando mensaje.');
  }
});

// 13. Transaction history
app.get('/api/transactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const rows = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, user.id))
      .orderBy(desc(transactions.createdAt))
      .limit(40);
    res.json({
      transactions: rows.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() })),
    });
  } catch (error) {
    handleError(res, error, 'Error cargando movimientos.');
  }
});

// 14. Admin panel (strictly role-checked on the server)
async function requireAdmin(req: AuthRequest, res: express.Response, next: express.NextFunction) {
  try {
    const user = await loadAccount(req);
    if (!user.isAdmin || !isAuriAdminEmail(user.email)) {
      res.status(403).json({ error: 'Acceso exclusivo para el administrador.' });
      return;
    }
    next();
  } catch (error) {
    handleError(res, error);
  }
}

app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const playerRows = await db
      .select({
        userId: users.id,
        email: users.email,
        isAdmin: users.isAdmin,
        isSuspended: users.isSuspended,
        nickname: profiles.nickname,
        level: profiles.level,
        prestige: profiles.prestige,
        balance: wallets.balance,
      })
      .from(users)
      .leftJoin(profiles, eq(users.id, profiles.userId))
      .leftJoin(wallets, eq(users.id, wallets.userId))
      .orderBy(desc(wallets.balance));

    const recentTx = await db
      .select()
      .from(transactions)
      .orderBy(desc(transactions.createdAt))
      .limit(35);

    const cfg = await getGameConfig();
    const allProps = await db.select().from(properties).orderBy(properties.basePrice);
    const allPassives = await db.select().from(passiveItems).orderBy(passiveItems.price);
    const allClans = await fetchEnrichedClans();
    const allEvents = await db.select().from(events).orderBy(desc(events.startsAt));

    const propCounts = new Map<number, number>();
    for (const p of allProps) {
      if (p.ownerUserId) {
        propCounts.set(p.ownerUserId, (propCounts.get(p.ownerUserId) ?? 0) + 1);
      }
    }

    res.json({
      players: playerRows.map((pl) => ({
        ...pl,
        ownedPropertiesCount: propCounts.get(pl.userId) ?? 0,
      })),
      transactions: recentTx.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() })),
      config: cfg,
      properties: allProps,
      passiveItems: allPassives,
      clans: allClans,
      events: allEvents.map((e) => ({
        ...e,
        startsAt: e.startsAt.toISOString(),
        endsAt: e.endsAt.toISOString(),
      })),
    });
  } catch (error) {
    handleError(res, error, 'Error cargando panel admin.');
  }
});

app.get('/api/admin/player/:id/audit', requireAuth, requireAdmin, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'ID de jugador inválido.' });
      return;
    }

    const [wallet] = await db.select().from(wallets).where(eq(wallets.userId, targetId)).limit(1);
    const ownedProps = await db
      .select({
        id: properties.id,
        slug: properties.slug,
        name: properties.name,
        zone: properties.zone,
        basePrice: properties.basePrice,
        baseIncomePerHour: properties.baseIncomePerHour,
        level: properties.level,
        totalInvested: properties.totalInvested,
      })
      .from(properties)
      .where(eq(properties.ownerUserId, targetId))
      .orderBy(desc(properties.totalInvested));

    const ownedPassives = await db
      .select({
        itemId: passiveItems.id,
        name: passiveItems.name,
        price: passiveItems.price,
        quantity: playerPassiveItems.quantity,
      })
      .from(playerPassiveItems)
      .innerJoin(passiveItems, eq(playerPassiveItems.itemId, passiveItems.id))
      .where(eq(playerPassiveItems.userId, targetId));

    const gameStats = await db
      .select({
        gameType: gameHistory.gameType,
        plays: sql<number>`count(*)::int`,
        wagered: sql<number>`coalesce(sum(${gameHistory.betAmount}), 0)::bigint`,
        payout: sql<number>`coalesce(sum(${gameHistory.payout}), 0)::bigint`,
      })
      .from(gameHistory)
      .where(eq(gameHistory.userId, targetId))
      .groupBy(gameHistory.gameType);

    const recentTx = await db
      .select({
        id: transactions.id,
        type: transactions.type,
        amount: transactions.amount,
        balanceAfter: transactions.balanceAfter,
        description: transactions.description,
        refId: transactions.refId,
        createdAt: transactions.createdAt,
      })
      .from(transactions)
      .where(eq(transactions.userId, targetId))
      .orderBy(desc(transactions.createdAt))
      .limit(80);

    res.json({
      wallet: wallet
        ? {
            balance: wallet.balance,
            totalEarned: wallet.totalEarned,
            totalSpent: wallet.totalSpent,
          }
        : null,
      ownedProperties: ownedProps.map((op) => {
        const currentIncomePerHour = effectivePropertyIncome({
          ownerUserId: targetId,
          baseIncomePerHour: op.baseIncomePerHour,
          level: op.level,
          totalInvested: op.totalInvested,
        });
        const roiPer100k =
          op.totalInvested > 0
            ? Number(((currentIncomePerHour / op.totalInvested) * 100000).toFixed(2))
            : 0;
        return { ...op, currentIncomePerHour, roiPer100k };
      }),
      ownedPassives,
      gameStats: gameStats.map((g) => ({
        gameType: g.gameType,
        plays: Number(g.plays),
        wagered: Number(g.wagered),
        payout: Number(g.payout),
        net: Number(g.payout) - Number(g.wagered),
      })),
      transactions: recentTx.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() })),
    });
  } catch (error) {
    handleError(res, error, 'Error cargando auditoría del jugador.');
  }
});

app.get('/api/admin/economy-audit', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [current, savedRow] = await Promise.all([
      computeEconomyAudit(),
      db
        .select({ value: gameConfig.value })
        .from(gameConfig)
        .where(eq(gameConfig.key, ECONOMY_REBALANCE_AUDIT_KEY))
        .limit(1),
    ]);
    let initialSnapshot = null;
    if (savedRow[0]?.value) {
      try {
        initialSnapshot = JSON.parse(savedRow[0].value);
      } catch {
        initialSnapshot = null;
      }
    }
    res.json({ current, initialSnapshot });
  } catch (error) {
    handleError(res, error, 'Error ejecutando la auditoría económica.');
  }
});

app.post('/api/admin/economy-rebalance', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const before = await reconcileOwnedPropertiesByActualSpend();
    const after = await computeEconomyAudit();
    res.json({ ok: true, before, after });
  } catch (error) {
    handleError(res, error, 'Error rebalanceando las propiedades.');
  }
});

app.post('/api/admin/set-balance', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        userId: z.number().int().positive(),
        balance: z.number().int().min(0).max(50000000),
        reason: z.string().trim().min(2).max(120).default('Reajuste de saldo por administración'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Saldo inválido.' });
      return;
    }

    await db.transaction(async (tx) => {
      const [w] = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userId, parsed.data.userId))
        .limit(1);
      if (!w) throw Object.assign(new Error('Usuario no encontrado.'), { status: 404 });
      const delta = parsed.data.balance - w.balance;
      await tx
        .update(wallets)
        .set({ balance: parsed.data.balance, updatedAt: new Date() })
        .where(eq(wallets.userId, parsed.data.userId));
      await tx.insert(transactions).values({
        userId: parsed.data.userId,
        type: 'admin_adjust',
        amount: delta,
        balanceAfter: parsed.data.balance,
        description: parsed.data.reason,
      });
    });

    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Error fijando el saldo.');
  }
});

app.post('/api/admin/properties/:id/revoke', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const propId = Number(_req.params.id);
    if (!Number.isInteger(propId) || propId <= 0) {
      res.status(400).json({ error: 'ID de propiedad inválido.' });
      return;
    }

    await db.transaction(async (tx) => {
      const [prop] = await tx.select().from(properties).where(eq(properties.id, propId)).limit(1);
      if (!prop) throw Object.assign(new Error('Propiedad no encontrada.'), { status: 404 });
      const ownerId = prop.ownerUserId;

      await tx
        .update(properties)
        .set({ ownerUserId: null, level: 1, totalInvested: 0, updatedAt: new Date() })
        .where(eq(properties.id, propId));

      if (ownerId) {
        const [{ count }] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(properties)
          .where(eq(properties.ownerUserId, ownerId));
        await tx
          .update(profiles)
          .set({ propertiesBoughtCount: Number(count) })
          .where(eq(profiles.userId, ownerId));

        const [w] = await tx.select().from(wallets).where(eq(wallets.userId, ownerId)).limit(1);
        await tx.insert(transactions).values({
          userId: ownerId,
          type: 'admin_adjust',
          amount: 0,
          balanceAfter: w?.balance ?? 0,
          description: `Propiedad retirada por administración: ${prop.name}`,
          refId: prop.slug,
        });
      }
    });

    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Error retirando la propiedad.');
  }
});

app.post(
  '/api/admin/player/:userId/passive-items/:itemId/revoke',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const userId = Number(req.params.userId);
      const itemId = Number(req.params.itemId);
      if (!Number.isInteger(userId) || userId <= 0 || !Number.isInteger(itemId) || itemId <= 0) {
        res.status(400).json({ error: 'Parámetros inválidos.' });
        return;
      }

      await db.transaction(async (tx) => {
        const [item] = await tx.select().from(passiveItems).where(eq(passiveItems.id, itemId)).limit(1);
        await tx
          .delete(playerPassiveItems)
          .where(and(eq(playerPassiveItems.userId, userId), eq(playerPassiveItems.itemId, itemId)));

        const [w] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
        await tx.insert(transactions).values({
          userId,
          type: 'admin_adjust',
          amount: 0,
          balanceAfter: w?.balance ?? 0,
          description: `Objeto pasivo retirado por administración: ${item?.name ?? `#${itemId}`}`,
        });
      });

      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Error retirando el objeto pasivo.');
    }
  },
);

app.post('/api/admin/adjust-balance', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        userId: z.number().int().positive(),
        delta: z.number().int().min(-10000000).max(10000000),
        reason: z.string().trim().min(2).max(100).default('Ajuste de administración'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de ajuste inválidos.' });
      return;
    }

    await db.transaction(async (tx) => {
      const [w] = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userId, parsed.data.userId))
        .limit(1);
      if (!w) throw Object.assign(new Error('Usuario no encontrado.'), { status: 404 });
      const nextBal = Math.max(0, w.balance + parsed.data.delta);
      await tx
        .update(wallets)
        .set({ balance: nextBal, updatedAt: new Date() })
        .where(eq(wallets.userId, parsed.data.userId));
      await tx.insert(transactions).values({
        userId: parsed.data.userId,
        type: 'admin_adjust',
        amount: parsed.data.delta,
        balanceAfter: nextBal,
        description: parsed.data.reason,
      });
    });

    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Error ajustando saldo.');
  }
});

app.post('/api/admin/properties/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = z
      .object({
        basePrice: z.number().int().positive().optional(),
        baseIncomePerHour: z.number().int().min(0).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valores inválidos.' });
      return;
    }
    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.basePrice !== undefined) updateData.basePrice = parsed.data.basePrice;
    if (parsed.data.baseIncomePerHour !== undefined) {
      updateData.baseIncomePerHour = parsed.data.baseIncomePerHour;
    }
    await db.update(properties).set(updateData).where(eq(properties.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Error editando propiedad.');
  }
});

app.post('/api/admin/passive-items/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = z
      .object({
        price: z.number().int().positive().optional(),
        incomePerHour: z.number().int().min(0).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valores inválidos.' });
      return;
    }
    const updateData: Record<string, unknown> = {};
    if (parsed.data.price !== undefined) updateData.price = parsed.data.price;
    if (parsed.data.incomePerHour !== undefined) {
      updateData.incomePerHour = parsed.data.incomePerHour;
    }
    await db.update(passiveItems).set(updateData).where(eq(passiveItems.id, id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Error editando objeto pasivo.');
  }
});

app.post('/api/admin/config', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        maxBet: z.number().int().min(50).max(500000),
        minBet: z.number().int().min(1).max(10000),
        inflationMultiplier: z.number().min(0.5).max(5),
        dailyRewardBase: z.number().int().min(50).max(50000),
        rouletteZeroHouseEdge: z.boolean(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Configuración inválida.' });
      return;
    }
    await db
      .insert(gameConfig)
      .values({ key: 'economy', value: JSON.stringify(parsed.data), updatedAt: new Date() })
      .onConflictDoUpdate({
        target: gameConfig.key,
        set: { value: JSON.stringify(parsed.data), updatedAt: new Date() },
      });
    res.json({ ok: true, config: parsed.data });
  } catch (error) {
    handleError(res, error, 'Error guardando configuración.');
  }
});

app.get('/api/admin/world-time', requireAuth, requireAdmin, async (_req, res) => {
  res.json({
    ok: true,
    worldTime: worldTimeControl,
    serverTimeMs: Date.now(),
  });
});

app.post('/api/admin/world-time', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const result = await handleWorldTimeAction(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch (error) {
    handleError(res, error, 'Error actualizando el reloj del mundo.');
  }
});

app.get('/api/admin/world-weather', requireAuth, requireAdmin, async (_req, res) => {
  res.json({
    ok: true,
    worldWeather: worldWeatherControl,
    serverTimeMs: Date.now(),
  });
});

app.post('/api/admin/world-weather', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const result = await handleWorldWeatherAction(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  } catch (error) {
    handleError(res, error, 'Error actualizando el clima del mundo.');
  }
});

app.get('/api/admin/player-activity', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const rawHours = Number(req.query.hours ?? 48);
    const hours = Number.isFinite(rawHours) ? Math.min(168, Math.max(1, Math.round(rawHours))) : 48;
    const rawUserId = req.query.userId ? Number(req.query.userId) : undefined;
    const filterUserId =
      rawUserId !== undefined && Number.isInteger(rawUserId) && rawUserId > 0 ? rawUserId : undefined;
    const sinceDate = new Date(Date.now() - hours * 3600 * 1000);
    const sinceMs = sinceDate.getTime();

    await ensurePlayerActivityTable();

    const mergedEvents: RawPlayerActivityEvent[] = [];

    // 1. Persisted WS join / activity / leave logs
    if (playerActivityTableReady) {
      const logRes = filterUserId
        ? await db.execute(sql`
            SELECT id, user_id, nickname, event_type, label, amount_gzc, created_at
            FROM player_activity_logs
            WHERE created_at >= ${sinceDate} AND user_id = ${filterUserId}
            ORDER BY created_at DESC
            LIMIT 600
          `)
        : await db.execute(sql`
            SELECT id, user_id, nickname, event_type, label, amount_gzc, created_at
            FROM player_activity_logs
            WHERE created_at >= ${sinceDate}
            ORDER BY created_at DESC
            LIMIT 600
          `);
      const rows = (logRes as unknown as {
        rows?: Array<{
          id: number;
          user_id: number;
          nickname: string;
          event_type: string;
          label: string;
          amount_gzc: string | number | null;
          created_at: string | Date;
        }>;
      }).rows ?? [];
      for (const r of rows) {
        const et =
          r.event_type === 'join' || r.event_type === 'leave' || r.event_type === 'activity'
            ? r.event_type
            : 'activity';
        const mapped =
          et === 'activity'
            ? mapLiveActivityToCategoryAndLabel(String(r.label ?? ''))
            : { category: et, label: String(r.label ?? '') };
        if (!mapped) continue;
        const createdAtMs = new Date(r.created_at).getTime();
        if (!Number.isFinite(createdAtMs)) continue;
        mergedEvents.push({
          id: `log-${r.id}`,
          userId: Number(r.user_id),
          nickname: String(r.nickname || 'Vecino'),
          eventType: et,
          category: mapped.category,
          label: mapped.label,
          detail: String(r.label ?? mapped.label),
          amountGzc: r.amount_gzc !== null && r.amount_gzc !== undefined ? Number(r.amount_gzc) : null,
          createdAtMs,
        });
      }
    } else {
      // Fallback to in-memory buffer if table couldn't initialize
      for (const ev of recentPlayerActivity) {
        if (ev.createdAtMs < sinceMs) continue;
        if (filterUserId && ev.userId !== filterUserId) continue;
        if (ev.eventType === 'activity' && !mapLiveActivityToCategoryAndLabel(ev.detail)) continue;
        mergedEvents.push(ev);
      }
    }

    // 2. Real economy transactions so timelines immediately show places & exact GZC
    const txQueryWhere = filterUserId
      ? and(eq(transactions.userId, filterUserId), gte(transactions.createdAt, sinceDate))
      : gte(transactions.createdAt, sinceDate);

    const txRows = await db
      .select({
        id: transactions.id,
        userId: transactions.userId,
        type: transactions.type,
        amount: transactions.amount,
        description: transactions.description,
        createdAt: transactions.createdAt,
        nickname: profiles.nickname,
      })
      .from(transactions)
      .leftJoin(profiles, eq(profiles.userId, transactions.userId))
      .where(txQueryWhere)
      .orderBy(desc(transactions.createdAt))
      .limit(800);

    for (const tx of txRows) {
      const mapped = mapTxToCategoryAndLabel(tx.type, tx.description);
      if (!mapped) continue;
      const createdAtMs = new Date(tx.createdAt).getTime();
      if (!Number.isFinite(createdAtMs)) continue;
      mergedEvents.push({
        id: `tx-${tx.id}`,
        userId: tx.userId,
        nickname: tx.nickname?.trim() || 'Vecino',
        eventType: 'tx',
        category: mapped.category,
        label: mapped.label,
        detail: tx.description?.trim() || mapped.label,
        amountGzc: Number(tx.amount ?? 0),
        createdAtMs,
      });
    }

    const payload = buildPlayerActivitySessions({
      events: mergedEvents,
      onlineNow: getOnlinePlayersSummary(),
      hours,
    });
    res.json(payload);
  } catch (error) {
    handleError(res, error, 'Error cargando la cronología de jugadores.');
  }
});

app.post('/api/admin/users/:id/suspend', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    const parsed = z.object({ suspended: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Parámetro inválido.' });
      return;
    }
    await db
      .update(users)
      .set({ isSuspended: parsed.data.suspended })
      .where(eq(users.id, targetId));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Error actualizando estado de usuario.');
  }
});

app.post('/api/admin/events', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        name: z.string().trim().min(3).max(60),
        description: z.string().trim().min(3).max(180),
        humorQuote: z.string().trim().min(3).max(140),
        zone: z.string().default('alameda'),
        bonusType: z.enum(['passive_income', 'clan_xp']).default('passive_income'),
        bonusPct: z.number().int().min(5).max(100).default(20),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos del evento inválidos.' });
      return;
    }
    const now = new Date();
    const ends = new Date(now.getTime() + 7 * 86400000);
    const slug = `${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
    await db.insert(events).values({
      slug,
      name: parsed.data.name,
      description: parsed.data.description,
      humorQuote: parsed.data.humorQuote,
      zone: parsed.data.zone,
      bonusType: parsed.data.bonusType,
      bonusPct: parsed.data.bonusPct,
      startsAt: now,
      endsAt: ends,
      active: true,
    });
    broadcastGlobal({
      type: 'world:event',
      text: `Nuevo evento en Alcalá: ${parsed.data.name} (+${parsed.data.bonusPct}%).`,
    });
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Error creando evento.');
  }
});

// ---------------------------------------------------------------------------
// MINA DE LA SIERRA — Shared Daily 3D Excavation Cave (resets 10:00 AM Madrid)
// ---------------------------------------------------------------------------
app.get('/api/mine/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const { dayKey, nextReset } = getDailyResetWindow();
    const [minedRows, miningRow, soldToday, walletRow, weeklyRanking] = await Promise.all([
      db
        .select({ x: mineMinedBlocks.x, y: mineMinedBlocks.y, z: mineMinedBlocks.z })
        .from(mineMinedBlocks)
        .where(eq(mineMinedBlocks.dayKey, dayKey)),
      getOrCreateMiningState(user.id),
      getMineSoldToday(user.id),
      db
        .select({ balance: wallets.balance })
        .from(wallets)
        .where(eq(wallets.userId, user.id))
        .limit(1),
      getMineWeeklyRanking(user.id),
    ]);

    const pState = toMinePlayerStateInfo(miningRow);
    const inventoryValue = getOreInventoryTotalValue(pState.ores);
    const remainingCap = Math.max(0, MINE_DAILY_SELL_CAP - soldToday);
    const capReadyToSell = remainingCap > 0 && inventoryValue >= remainingCap;

    res.json({
      dayKey,
      nextResetIso: nextReset.toISOString(),
      minedCoords: minedRows.map((r) => [r.x, r.y, r.z] as [number, number, number]),
      playerState: pState,
      soldToday,
      dailyCap: MINE_DAILY_SELL_CAP,
      remainingCap,
      inventoryValue,
      capReadyToSell,
      practice: remainingCap <= 0 || capReadyToSell,
      balance: Number(walletRow[0]?.balance ?? 0),
      activeMiners: [...minePlayers.values()].filter((m) => m.uid !== req.user!.uid),
      weeklyRanking,
    });
  } catch (error) {
    handleError(res, error, 'Error cargando el estado de la mina.');
  }
});

app.get('/api/mine/ranking', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const ranking = await getMineWeeklyRanking(user.id);
    res.json(ranking);
  } catch (error) {
    handleError(res, error, 'Error cargando el ranking semanal de la mina.');
  }
});

const mineBreakSchema = z.object({
  x: z.number().int().min(MINE_BOUNDS.minX).max(MINE_BOUNDS.maxX),
  y: z.number().int().min(MINE_BOUNDS.minY).max(MINE_BOUNDS.maxY),
  z: z.number().int().min(MINE_BOUNDS.minZ).max(MINE_BOUNDS.maxZ),
});

app.post('/api/mine/break', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = mineBreakSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Coordenadas de bloque inválidas.' });
      return;
    }
    const { x, y, z } = parsed.data;
    if (!isMineInBounds(x, y, z) || isMineBedrock(x, y, z) || isMineSafeZoneProtectedBlock(x, y, z)) {
      res.status(400).json({ error: 'Este bloque no se puede romper (zona protegida).' });
      return;
    }

    const uid = req.user!.uid;
    const nowMs = Date.now();
    const prevBreak = lastMineBreakByUid.get(uid) ?? 0;
    if (nowMs - prevBreak < 140) {
      res.status(429).json({ error: 'Demasiado rápido.' });
      return;
    }
    lastMineBreakByUid.set(uid, nowMs);

    const user = await loadAccount(req);
    const { dayKey } = getDailyResetWindow();
    const baseBlock = getBaseBlockAt(dayKey, x, y, z);
    if (!isMineableBlock(baseBlock)) {
      res.status(400).json({ error: 'No hay bloque minable en esa posición.' });
      return;
    }

    const [profileRow] = await db
      .select({ nickname: profiles.nickname })
      .from(profiles)
      .where(eq(profiles.userId, user.id))
      .limit(1);

    const result = await db.transaction(async (tx) => {
      const mRow = await getOrCreateMiningState(user.id, tx);
      const pState = toMinePlayerStateInfo(mRow);
      const pickSlug = pState.equippedPickaxe as MinePickaxeSlug;
      const check = computeBreakDurationSeconds(baseBlock, pickSlug);
      if (!check.canHarvest) {
        throw Object.assign(
          new Error(`Necesitas ${check.requiredPickaxeName ?? 'un pico mejor'} para picar esto.`),
          { status: 400 },
        );
      }

      const soldToday = await getMineSoldToday(user.id, tx);
      const remainingCap = Math.max(0, MINE_DAILY_SELL_CAP - soldToday);
      const oreInvVal = getOreInventoryTotalValue(pState.ores);
      if (remainingCap <= 0 || oreInvVal >= remainingCap) {
        return {
          alreadyMined: false as const,
          practice: true as const,
          capReadyToSell: remainingCap > 0 && oreInvVal >= remainingCap,
          inventoryValue: oreInvVal,
          remainingCap,
          soldToday,
          oreType: baseBlock,
          playerState: pState,
        };
      }

      const [inserted] = await tx
        .insert(mineMinedBlocks)
        .values({
          dayKey,
          x,
          y,
          z,
          oreType: baseBlock,
          minedByUserId: user.id,
        })
        .onConflictDoNothing()
        .returning();

      if (!inserted) {
        return { alreadyMined: true as const, practice: false as const, playerState: pState };
      }

      const oreDef = MINE_ORES_BY_TYPE.get(baseBlock)!;
      const nextOres = { ...pState.ores };
      if (oreDef.valueGzc > 0) {
        nextOres[baseBlock] = (nextOres[baseBlock] ?? 0) + 1;
      }
      const nextTotal = pState.totalBlocksMined + 1;

      // Balanced pickaxe durability decrement
      const pickDef = MINE_PICKAXES_BY_SLUG.get(pickSlug)!;
      let nextOwned = [...pState.ownedPickaxes];
      const nextUses: Record<string, number> = { ...pState.pickaxeUses };
      let nextEquipped = pickSlug;
      let brokePickaxe: string | null = null;
      let replacedWood = false;

      const curUses = typeof nextUses[pickSlug] === 'number' ? nextUses[pickSlug] : pickDef.maxUses;
      const remUses = curUses - 1;
      if (remUses <= 0) {
        if (pickSlug === 'madera') {
          nextUses.madera = pickDef.maxUses;
          replacedWood = true;
        } else {
          brokePickaxe = pickDef.name;
          nextOwned = nextOwned.filter((s) => s !== pickSlug);
          if (!nextOwned.includes('madera')) nextOwned.unshift('madera');
          delete nextUses[pickSlug];
          // Auto-switch to the best remaining owned pickaxe
          const bestRemaining = nextOwned
            .map((s) => MINE_PICKAXES_BY_SLUG.get(s as MinePickaxeSlug))
            .filter((d): d is NonNullable<typeof d> => Boolean(d))
            .sort((a, b) => b.tier - a.tier || b.power - a.power)[0];
          nextEquipped = bestRemaining?.slug ?? 'madera';
          if (typeof nextUses[nextEquipped] !== 'number' || nextUses[nextEquipped] <= 0) {
            nextUses[nextEquipped] = MINE_PICKAXES_BY_SLUG.get(nextEquipped)?.maxUses ?? 18;
          }
        }
      } else {
        nextUses[pickSlug] = remUses;
      }

      await tx
        .update(playerMiningState)
        .set({
          equippedPickaxe: nextEquipped,
          ownedPickaxesJson: JSON.stringify(nextOwned),
          pickaxeUsesJson: JSON.stringify(nextUses),
          oresJson: JSON.stringify(nextOres),
          totalBlocksMined: nextTotal,
          updatedAt: new Date(),
        })
        .where(eq(playerMiningState.userId, user.id));

      return {
        alreadyMined: false as const,
        practice: false as const,
        soldToday,
        oreType: baseBlock,
        oreValueGzc: oreDef.valueGzc,
        brokePickaxe,
        replacedWood,
        playerState: {
          equippedPickaxe: nextEquipped,
          ownedPickaxes: nextOwned,
          pickaxeUses: nextUses,
          ores: nextOres,
          totalBlocksMined: nextTotal,
        },
      };
    });

    if (result.alreadyMined) {
      res.status(409).json({
        alreadyMined: true,
        error: 'Otro jugador ya picó este bloque.',
        dayKey,
        playerState: result.playerState,
      });
      return;
    }

    if (result.practice) {
      res.json({
        ok: true,
        practice: true,
        capReadyToSell: result.capReadyToSell,
        inventoryValue: result.inventoryValue,
        dayKey,
        x,
        y,
        z,
        oreType: result.oreType,
        oreValueGzc: 0,
        soldToday: result.soldToday,
        dailyCap: MINE_DAILY_SELL_CAP,
        remainingCap: result.remainingCap,
        brokePickaxe: null,
        replacedWood: false,
        playerState: result.playerState,
      });
      return;
    }

    if (result.brokePickaxe) {
      const mp = minePlayers.get(uid);
      if (mp) {
        mp.pickaxeSlug = result.playerState.equippedPickaxe;
        broadcastMine({ type: 'mine:player_moved', player: mp }, uid);
      }
    }

    broadcastMine(
      {
        type: 'mine:block_broken',
        dayKey,
        x,
        y,
        z,
        oreType: result.oreType,
        byUid: uid,
        byName: profileRow?.nickname ?? 'Minero',
      },
      uid,
    );

    res.json({
      ok: true,
      practice: false,
      dayKey,
      x,
      y,
      z,
      oreType: result.oreType,
      oreValueGzc: result.oreValueGzc,
      soldToday: result.soldToday,
      dailyCap: MINE_DAILY_SELL_CAP,
      remainingCap: Math.max(0, MINE_DAILY_SELL_CAP - result.soldToday),
      brokePickaxe: result.brokePickaxe,
      replacedWood: result.replacedWood,
      playerState: result.playerState,
    });
  } catch (error) {
    handleError(res, error, 'Error picando el bloque.');
  }
});

const minePickaxeSchema = z.object({
  slug: z.string().min(1).max(32),
});

app.post('/api/mine/pickaxe/buy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = minePickaxeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Pico inválido.' });
      return;
    }
    const def = MINE_PICKAXES_BY_SLUG.get(parsed.data.slug as MinePickaxeSlug);
    if (!def) {
      res.status(404).json({ error: 'Ese pico no existe en la tienda.' });
      return;
    }
    const user = await loadAccount(req);

    const out = await db.transaction(async (tx) => {
      const mRow = await getOrCreateMiningState(user.id, tx);
      const pState = toMinePlayerStateInfo(mRow);
      if (pState.ownedPickaxes.includes(def.slug)) {
        await tx
          .update(playerMiningState)
          .set({ equippedPickaxe: def.slug, updatedAt: new Date() })
          .where(eq(playerMiningState.userId, user.id));
        const [w] = await tx.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1);
        return {
          alreadyOwned: true,
          balance: Number(w?.balance ?? 0),
          playerState: { ...pState, equippedPickaxe: def.slug },
        };
      }

      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} - ${def.price}`,
          totalSpent: sql`${wallets.totalSpent} + ${def.price}`,
          updatedAt: new Date(),
        })
        .where(and(eq(wallets.userId, user.id), gte(wallets.balance, def.price)))
        .returning();

      if (!updatedWallet) {
        throw Object.assign(new Error('No tienes suficientes GZC para comprar este pico.'), { status: 400 });
      }

      const nextOwned = [...pState.ownedPickaxes, def.slug];
      const nextUses = { ...pState.pickaxeUses, [def.slug]: def.maxUses };
      await tx
        .update(playerMiningState)
        .set({
          ownedPickaxesJson: JSON.stringify(nextOwned),
          pickaxeUsesJson: JSON.stringify(nextUses),
          equippedPickaxe: def.slug,
          updatedAt: new Date(),
        })
        .where(eq(playerMiningState.userId, user.id));

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'mine_pickaxe_buy',
        amount: -def.price,
        balanceAfter: Number(updatedWallet.balance),
        description: `Compra en Forja de la Mina: ${def.name} (${def.maxUses} usos)`,
        refId: `pickaxe:${def.slug}`,
      });

      return {
        alreadyOwned: false,
        balance: Number(updatedWallet.balance),
        playerState: {
          ...pState,
          ownedPickaxes: nextOwned,
          pickaxeUses: nextUses,
          equippedPickaxe: def.slug,
        },
      };
    });

    const mp = minePlayers.get(req.user!.uid);
    if (mp) {
      mp.pickaxeSlug = out.playerState.equippedPickaxe;
      broadcastMine({ type: 'mine:player_moved', player: mp }, req.user!.uid);
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, ...out, state });
  } catch (error) {
    handleError(res, error, 'Error comprando pico.');
  }
});

app.post('/api/mine/pickaxe/equip', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = minePickaxeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Pico inválido.' });
      return;
    }
    const def = MINE_PICKAXES_BY_SLUG.get(parsed.data.slug as MinePickaxeSlug);
    if (!def) {
      res.status(404).json({ error: 'Pico no encontrado.' });
      return;
    }
    const user = await loadAccount(req);
    const mRow = await getOrCreateMiningState(user.id);
    const pState = toMinePlayerStateInfo(mRow);
    if (!pState.ownedPickaxes.includes(def.slug)) {
      res.status(400).json({ error: 'Todavía no tienes ese pico.' });
      return;
    }
    await db
      .update(playerMiningState)
      .set({ equippedPickaxe: def.slug, updatedAt: new Date() })
      .where(eq(playerMiningState.userId, user.id));

    const mp = minePlayers.get(req.user!.uid);
    if (mp) {
      mp.pickaxeSlug = def.slug;
      broadcastMine({ type: 'mine:player_moved', player: mp }, req.user!.uid);
    }

    res.json({ ok: true, playerState: { ...pState, equippedPickaxe: def.slug } });
  } catch (error) {
    handleError(res, error, 'Error equipando pico.');
  }
});

app.post('/api/mine/sell', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);

    const out = await db.transaction(async (tx) => {
      const soldToday = await getMineSoldToday(user.id, tx);
      const remainingCap = Math.max(0, MINE_DAILY_SELL_CAP - soldToday);
      if (remainingCap <= 0) {
        throw Object.assign(
          new Error(
            `Has alcanzado el tope diario de venta en la mina (${MINE_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). Vuelve mañana a partir de las 10:00 h.`,
          ),
          { status: 400 },
        );
      }

      const mRow = await getOrCreateMiningState(user.id, tx);
      const pState = toMinePlayerStateInfo(mRow);

      // Sell highest-value ores first so the player maximizes profit under the 10k cap
      const entries = Object.entries(pState.ores)
        .filter(([k, qty]) => qty > 0 && (MINE_ORES_BY_TYPE.get(k as MineOreType)?.valueGzc ?? 0) > 0)
        .sort(
          (a, b) =>
            (MINE_ORES_BY_TYPE.get(b[0] as MineOreType)?.valueGzc ?? 0) -
            (MINE_ORES_BY_TYPE.get(a[0] as MineOreType)?.valueGzc ?? 0),
        );

      if (entries.length === 0) {
        throw Object.assign(new Error('No llevas minerales para vender.'), { status: 400 });
      }

      let earned = 0;
      let soldCount = 0;
      const nextOres: Record<string, number> = { ...pState.ores };
      let capLeft = remainingCap;

      for (const [oreKey, qty] of entries) {
        const oreDef = MINE_ORES_BY_TYPE.get(oreKey as MineOreType);
        if (!oreDef || oreDef.valueGzc <= 0) continue;
        const maxCanSell = Math.floor(capLeft / oreDef.valueGzc);
        if (maxCanSell <= 0) continue;
        const sellQty = Math.min(qty, maxCanSell);
        if (sellQty <= 0) continue;

        const sub = sellQty * oreDef.valueGzc;
        earned += sub;
        soldCount += sellQty;
        capLeft -= sub;
        const rem = qty - sellQty;
        if (rem > 0) nextOres[oreKey] = rem;
        else delete nextOres[oreKey];
      }

      // Exact-cap top-up: if capLeft > 0 and player still has ores, consume 1 cheapest ore
      // for exactly `capLeft` GZC so they hit 10,000 / 10,000 cleanly instead of getting stuck at 9,980.
      if (capLeft > 0) {
        const remainingOres = Object.entries(nextOres)
          .filter(([k, qty]) => qty > 0 && (MINE_ORES_BY_TYPE.get(k as MineOreType)?.valueGzc ?? 0) > 0)
          .sort(
            (a, b) =>
              (MINE_ORES_BY_TYPE.get(a[0] as MineOreType)?.valueGzc ?? 0) -
              (MINE_ORES_BY_TYPE.get(b[0] as MineOreType)?.valueGzc ?? 0),
          );
        if (remainingOres.length > 0) {
          const [cheapestKey, cheapestQty] = remainingOres[0];
          earned += capLeft;
          soldCount += 1;
          capLeft = 0;
          if (cheapestQty - 1 > 0) nextOres[cheapestKey] = cheapestQty - 1;
          else delete nextOres[cheapestKey];
        }
      }

      if (earned <= 0) {
        throw Object.assign(
          new Error('No llevas minerales válidos para vender.'),
          { status: 400 },
        );
      }

      await tx
        .update(playerMiningState)
        .set({ oresJson: JSON.stringify(nextOres), updatedAt: new Date() })
        .where(eq(playerMiningState.userId, user.id));

      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${earned}`,
          totalEarned: sql`${wallets.totalEarned} + ${earned}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'mine_sale',
        amount: earned,
        balanceAfter: Number(updatedWallet.balance),
        description: `Venta de ${soldCount} minerales en la Mina de la Sierra`,
        refId: `mine:${getDailyResetWindow().dayKey}`,
      });

      const xpGain = Math.min(120, Math.max(10, Math.floor(earned / 35)));

      const newSoldToday = soldToday + earned;
      const newRemainingCap = Math.max(0, MINE_DAILY_SELL_CAP - newSoldToday);
      const newInvVal = getOreInventoryTotalValue(nextOres);
      return {
        earned,
        soldCount,
        xpGain,
        balance: Number(updatedWallet.balance),
        soldToday: newSoldToday,
        remainingCap: newRemainingCap,
        inventoryValue: newInvVal,
        capReadyToSell: newRemainingCap > 0 && newInvVal >= newRemainingCap,
        playerState: { ...pState, ores: nextOres },
        hitCap: newRemainingCap <= 0,
      };
    });

    await addXpAndPrestige(user.id, out.xpGain, 0);
    const [state, weeklyRanking] = await Promise.all([
      getBootstrapState(user.uid, user.email),
      getMineWeeklyRanking(user.id),
    ]);
    res.json({ ok: true, ...out, state, weeklyRanking });
  } catch (error) {
    handleError(res, error, 'Error vendiendo minerales.');
  }
});

// 17. Explotaciones Ganaderas & Mercadona Agro Market
async function buildServerLivestockDetail(
  prop: typeof properties.$inferSelect,
  farm: LivestockFarmState,
  executor: Pick<typeof db, 'select'> = db,
): Promise<LivestockParcelDetailResponse> {
  const nowMs = Date.now();
  const cfg = await getGameConfig();
  let ownerName: string | null = null;
  if (prop.ownerUserId) {
    const [prof] = await executor
      .select({ nickname: profiles.nickname })
      .from(profiles)
      .where(eq(profiles.userId, prop.ownerUserId))
      .limit(1);
    ownerName = prof?.nickname ?? null;
  }
  const marketLoad = await getRecentLivestockMarketLoad(executor);
  const fixedPrice = LIVESTOCK_PARCEL_PRICE;
  const maxLvl = getPropertyMaxLevel(prop);
  const upgradeCost = prop.level < maxLvl ? propertyUpgradeCost(fixedPrice, prop.level) : null;
  const forageMs = farm.lastForageAt ? Date.parse(farm.lastForageAt) : 0;
  const quotes = computeMercadonaMarketQuotes(nowMs, marketLoad);
  const totalAnimals = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
  const investedBase = prop.ownerUserId ? Math.max(fixedPrice, prop.totalInvested || fixedPrice) : fixedPrice;
  const passiveIncomePerHour = prop.ownerUserId
    ? effectivePropertyIncome(prop)
    : balancedPropertyIncomeForPrice(fixedPrice);
  const pendingUnitsByFacility = getPendingUnitsByFacility(farm.pendingByFacility);
  const pendingTotalUnits = getTotalPendingUnits(farm.pendingByFacility);
  return {
    propertyId: prop.id,
    slug: prop.slug,
    name: formatLivestockParcelName(prop.slug, prop.name, ownerName),
    ownerUserId: prop.ownerUserId,
    ownerName,
    level: prop.level,
    effectivePrice: fixedPrice,
    upgradeCost,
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
}

app.get('/api/livestock/summaries', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const [summaries, marketLoad] = await Promise.all([
      fetchLivestockSummaries(),
      getRecentLivestockMarketLoad(),
    ]);
    res.json({
      summaries,
      quotes: computeMercadonaMarketQuotes(Date.now(), marketLoad),
    });
  } catch (error) {
    handleError(res, error, 'Error cargando las parcelas ganaderas.');
  }
});

async function resolveLivestockParcelProp(propId: number, userId?: number, tx?: any) {
  const q = tx || db;
  let [prop] = await q.select().from(properties).where(eq(properties.id, propId)).limit(1);
  if (!prop || !prop.slug.startsWith('ganaderia-parcela-')) {
    if (userId) {
      const [userProp] = await q.select().from(properties).where(and(eq(properties.ownerUserId, userId), sql`${properties.slug} LIKE 'ganaderia-parcela-%'`)).limit(1);
      if (userProp) return userProp;
    }
    const [anyProp] = await q.select().from(properties).where(sql`${properties.slug} LIKE 'ganaderia-parcela-%'`).limit(1);
    return anyProp ?? null;
  }
  return prop;
}

app.get('/api/livestock/parcels/:propertyId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.propertyId);
    if (!Number.isInteger(propId) || propId <= 0) {
      res.status(400).json({ error: 'Parcela no válida.' });
      return;
    }
    const user = await loadAccount(req);
    const prop = await resolveLivestockParcelProp(propId, user.id);
    if (!prop || !prop.slug.startsWith('ganaderia-parcela-')) {
      res.status(404).json({ error: 'Parcela ganadera no encontrada.' });
      return;
    }
    const farm = await loadAndAdvanceLivestockFarm(prop.id, prop.level, prop.ownerUserId);
    const detail = await buildServerLivestockDetail(prop, farm);
    res.json(detail);
  } catch (error) {
    handleError(res, error, 'No se pudo cargar la explotación ganadera.');
  }
});

app.post('/api/livestock/parcels/:propertyId/buy-animals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.propertyId);
    const parsed = z
      .object({
        speciesId: z.enum(['vaca', 'gallina', 'cerdo', 'oveja', 'cabra']),
        age: z.enum(['adult', 'young']).default('adult'),
        quantity: z.number().int().min(1).max(20).default(1),
      })
      .safeParse(req.body);
    if (!Number.isInteger(propId) || propId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Datos de compra de ganado no válidos.' });
      return;
    }
    const user = await loadAccount(req);
    const { speciesId, age, quantity } = parsed.data;
    const sp = LIVESTOCK_SPECIES_BY_ID.get(speciesId)!;

    const result = await db.transaction(async (tx) => {
      const prop = await resolveLivestockParcelProp(propId, user.id, tx);
      if (!prop || !prop.slug.startsWith('ganaderia-parcela-')) {
        throw Object.assign(new Error('Parcela ganadera no encontrada.'), { status: 404 });
      }
      if (prop.ownerUserId !== user.id) {
        throw Object.assign(new Error('Compra esta parcela antes de adquirir ganado.'), { status: 403 });
      }
      const farm = await loadAndAdvanceLivestockFarm(prop.id, prop.level, prop.ownerUserId, tx);
      const herd = farm.herds[speciesId];
      const cap = getSpeciesCapacity(speciesId, farm.facilities, prop.level);
      if (cap <= 0) {
        throw Object.assign(
          new Error(`Construye primero el recinto correspondiente (${sp.facilityId}) antes de comprar ganado.`),
          { status: 400 },
        );
      }
      if (herd.adults + herd.young + quantity > cap) {
        throw Object.assign(
          new Error(`Capacidad insuficiente (${herd.adults + herd.young}/${cap}). Amplía el recinto primero.`),
          { status: 400 },
        );
      }
      const totalCost = (age === 'young' ? sp.youngPrice : sp.adultPrice) * quantity;
      const w = await debitTotalFunds(tx, user.id, totalCost);
      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${totalCost.toLocaleString('es-ES')} GZC para comprar este ganado.`),
          { status: 400 },
        );
      }
      if (age === 'young') herd.young += quantity;
      else herd.adults += quantity;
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
      await saveLivestockFarmState(prop.id, prop.ownerUserId, farm, tx);
      const nextTotalInvested = Math.max(LIVESTOCK_PARCEL_PRICE, prop.totalInvested) + totalCost;
      const [updatedProp] = await tx
        .update(properties)
        .set({
          totalInvested: nextTotalInvested,
          baseIncomePerHour: balancedBaseIncomeForSpent(nextTotalInvested, prop.level),
          updatedAt: new Date(),
        })
        .where(eq(properties.id, prop.id))
        .returning();
      await tx.insert(transactions).values({
        userId: user.id,
        type: 'livestock_buy',
        amount: -totalCost,
        balanceAfter: w.balance,
        description: `Ganado (${quantity}x ${age === 'young' ? sp.offspringName : sp.name}) en ${prop.name}`,
        refId: prop.slug,
      });
      return { prop: updatedProp ?? prop, farm };
    });

    await addXpAndPrestige(user.id, 14, Math.max(4, quantity * 2));
    const [detail, state] = await Promise.all([
      buildServerLivestockDetail(result.prop, result.farm),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({ ok: true, detail, state });
  } catch (error) {
    handleError(res, error, 'No se pudo comprar el ganado.');
  }
});

app.post('/api/livestock/parcels/:propertyId/buy-feed', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.propertyId);
    const parsed = z.object({ packageId: z.string().min(3).max(40) }).safeParse(req.body);
    if (!Number.isInteger(propId) || propId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Paquete de pienso no válido.' });
      return;
    }
    const pkg = FEED_PURCHASE_PACKAGES.find((p) => p.id === parsed.data.packageId);
    if (!pkg) {
      res.status(400).json({ error: 'Paquete de pienso desconocido.' });
      return;
    }
    const user = await loadAccount(req);
    const result = await db.transaction(async (tx) => {
      const prop = await resolveLivestockParcelProp(propId, user.id, tx);
      if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== user.id) {
        throw Object.assign(new Error('Solo el propietario puede comprar pienso para esta parcela.'), { status: 403 });
      }
      const farm = await loadAndAdvanceLivestockFarm(prop.id, prop.level, prop.ownerUserId, tx);
      const maxKg = getFeedMaxKg(farm.facilities, prop.level);
      if (farm.feedKg >= maxKg) {
        throw Object.assign(new Error('El silo de pienso ya está lleno.'), { status: 400 });
      }
      const w = await debitTotalFunds(tx, user.id, pkg.costGzc);
      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${pkg.costGzc.toLocaleString('es-ES')} GZC para comprar pienso.`),
          { status: 400 },
        );
      }
      farm.feedKg = Math.min(maxKg, Math.round((farm.feedKg + pkg.feedKg) * 10) / 10);
      farm.feedExpensesGzc += pkg.costGzc;
      farm.totalExpensesGzc += pkg.costGzc;
      const totalAnimals = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
      farm.welfarePct = computeWelfarePct(
        farm.feedKg,
        totalAnimals,
        farm.waterPct,
        farm.cleanlinessPct,
        farm.feedSatietyPct,
      );
      await saveLivestockFarmState(prop.id, prop.ownerUserId, farm, tx);
      const nextTotalInvested = Math.max(LIVESTOCK_PARCEL_PRICE, prop.totalInvested) + pkg.costGzc;
      const [updatedProp] = await tx
        .update(properties)
        .set({
          totalInvested: nextTotalInvested,
          baseIncomePerHour: balancedBaseIncomeForSpent(nextTotalInvested, prop.level),
          updatedAt: new Date(),
        })
        .where(eq(properties.id, prop.id))
        .returning();
      await tx.insert(transactions).values({
        userId: user.id,
        type: 'livestock_feed',
        amount: -pkg.costGzc,
        balanceAfter: w.balance,
        description: `Pienso (${pkg.feedKg} kg) en ${prop.name}`,
        refId: prop.slug,
      });
      return { prop: updatedProp ?? prop, farm };
    });

    await addXpAndPrestige(user.id, 8, 2);
    const [detail, state] = await Promise.all([
      buildServerLivestockDetail(result.prop, result.farm),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({ ok: true, detail, state });
  } catch (error) {
    handleError(res, error, 'No se pudo comprar pienso.');
  }
});

app.post('/api/livestock/parcels/:propertyId/produce-forage', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.propertyId);
    if (!Number.isInteger(propId) || propId <= 0) {
      res.status(400).json({ error: 'Parcela no válida.' });
      return;
    }
    const user = await loadAccount(req);
    const result = await db.transaction(async (tx) => {
      const prop = await resolveLivestockParcelProp(propId, user.id, tx);
      if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== user.id) {
        throw Object.assign(new Error('Solo el propietario puede cosechar forraje en esta parcela.'), { status: 403 });
      }
      const farm = await loadAndAdvanceLivestockFarm(prop.id, prop.level, prop.ownerUserId, tx);
      const nowMs = Date.now();
      const lastMs = farm.lastForageAt ? Date.parse(farm.lastForageAt) : 0;
      if (lastMs > 0 && nowMs < lastMs + FORAGE_HARVEST_COOLDOWN_MS) {
        const leftSec = Math.ceil((lastMs + FORAGE_HARVEST_COOLDOWN_MS - nowMs) / 1000);
        const h = Math.floor(leftSec / 3600);
        const m = Math.floor((leftSec % 3600) / 60);
        const label = h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
        throw Object.assign(new Error(`El forraje gratuito estará disponible en ${label}.`), { status: 429 });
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
      await saveLivestockFarmState(prop.id, prop.ownerUserId, farm, tx);
      return { prop, farm, gainKg };
    });

    await addXpAndPrestige(user.id, 10, 3);
    const [detail, state] = await Promise.all([
      buildServerLivestockDetail(result.prop, result.farm),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({ ok: true, gainKg: result.gainKg, detail, state });
  } catch (error) {
    handleError(res, error, 'No se pudo cosechar forraje.');
  }
});

app.post('/api/livestock/parcels/:propertyId/care', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.propertyId);
    const parsed = z.object({ action: z.enum(['feed', 'water', 'clean']) }).safeParse(req.body);
    if (!Number.isInteger(propId) || propId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Acción de cuidado no válida.' });
      return;
    }
    const user = await loadAccount(req);
    const { action } = parsed.data;
    const result = await db.transaction(async (tx) => {
      const prop = await resolveLivestockParcelProp(propId, user.id, tx);
      if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== user.id) {
        throw Object.assign(new Error('Solo el propietario puede cuidar el ganado.'), { status: 403 });
      }
      const farm = await loadAndAdvanceLivestockFarm(prop.id, prop.level, prop.ownerUserId, tx);
      const totalAnimalsBefore = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
      let manureCollected = 0;
      let actionCostGzc = 0;
      if (action === 'water') {
        const cost = getWaterRefillCostGzc(farm.waterPct, totalAnimalsBefore);
        if (cost <= 0) {
          throw Object.assign(new Error('Los bebederos ya están llenos.'), { status: 400 });
        }
        const w = await debitTotalFunds(tx, user.id, cost);
        if (!w) {
          throw Object.assign(
            new Error(`Necesitas ${cost.toLocaleString('es-ES')} GZC para rellenar el agua.`),
            { status: 400 },
          );
        }
        actionCostGzc = cost;
        farm.waterPct = 100;
        farm.maintenanceExpensesGzc += cost;
        farm.totalExpensesGzc += cost;
        await tx.insert(transactions).values({
          userId: user.id,
          type: 'livestock_care',
          amount: -cost,
          balanceAfter: w.balance,
          description: `Riego y agua en ${prop.name}`,
          refId: prop.slug,
        });
      } else if (action === 'clean') {
        const cost = getCleanMaintenanceCostGzc(farm.cleanlinessPct, totalAnimalsBefore);
        if (cost <= 0) {
          throw Object.assign(new Error('Los corrales ya están limpios.'), { status: 400 });
        }
        const w = await debitTotalFunds(tx, user.id, cost);
        if (!w) {
          throw Object.assign(
            new Error(`Necesitas ${cost.toLocaleString('es-ES')} GZC para limpieza y desinfección.`),
            { status: 400 },
          );
        }
        actionCostGzc = cost;
        const prevClean = farm.cleanlinessPct;
        farm.cleanlinessPct = 100;
        farm.maintenanceExpensesGzc += cost;
        farm.totalExpensesGzc += cost;
        const capLeft = Math.max(
          0,
          getStorageMaxUnits(farm.facilities, prop.level) - getStorageUsedUnits(farm.inventory),
        );
        manureCollected =
          totalAnimalsBefore > 0 && prevClean < 97 && capLeft > 0
            ? Math.min(capLeft, 2 + Math.max(1, farm.facilities.almacen))
            : 0;
        farm.inventory.abono = (farm.inventory.abono ?? 0) + manureCollected;
        await tx.insert(transactions).values({
          userId: user.id,
          type: 'livestock_care',
          amount: -cost,
          balanceAfter: w.balance,
          description: `Limpieza de corrales en ${prop.name}`,
          refId: prop.slug,
        });
      } else if (action === 'feed') {
        const ration = applyLivestockFeedRation(farm);
        if (!ration.ok) {
          throw Object.assign(new Error(ration.error), { status: 400 });
        }
      }
      const totalAnimals = Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0);
      farm.welfarePct = computeWelfarePct(
        farm.feedKg,
        totalAnimals,
        farm.waterPct,
        farm.cleanlinessPct,
        farm.feedSatietyPct,
      );
      await saveLivestockFarmState(prop.id, prop.ownerUserId, farm, tx);
      let nextProp = prop;
      if (actionCostGzc > 0) {
        const nextTotalInvested = Math.max(LIVESTOCK_PARCEL_PRICE, prop.totalInvested) + actionCostGzc;
        const [updatedProp] = await tx
          .update(properties)
          .set({
            totalInvested: nextTotalInvested,
            baseIncomePerHour: balancedBaseIncomeForSpent(nextTotalInvested, prop.level),
            updatedAt: new Date(),
          })
          .where(eq(properties.id, prop.id))
          .returning();
        if (updatedProp) nextProp = updatedProp;
      }
      return { prop: nextProp, farm, manureCollected, actionCostGzc };
    });

    await addXpAndPrestige(user.id, 8, 2);
    const [detail, state] = await Promise.all([
      buildServerLivestockDetail(result.prop, result.farm),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({ ok: true, manureCollected: result.manureCollected, costGzc: result.actionCostGzc, detail, state });
  } catch (error) {
    handleError(res, error, 'No se pudo completar la tarea de cuidado.');
  }
});

app.post('/api/livestock/parcels/:propertyId/breed', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.propertyId);
    const parsed = z
      .object({ speciesId: z.enum(['vaca', 'gallina', 'cerdo', 'oveja', 'cabra']) })
      .safeParse(req.body);
    if (!Number.isInteger(propId) || propId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Especie no válida.' });
      return;
    }
    const user = await loadAccount(req);
    const { speciesId } = parsed.data;
    const sp = LIVESTOCK_SPECIES_BY_ID.get(speciesId)!;

    const result = await db.transaction(async (tx) => {
      const prop = await resolveLivestockParcelProp(propId, user.id, tx);
      if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== user.id) {
        throw Object.assign(new Error('Solo el propietario puede gestionar la reproducción.'), { status: 403 });
      }
      const farm = await loadAndAdvanceLivestockFarm(prop.id, prop.level, prop.ownerUserId, tx);
      const nowMs = Date.now();
      const herd = farm.herds[speciesId];
      if (herd.breeding) {
        const dueMs = Date.parse(herd.breeding.dueAt);
        const leftSec = Math.max(1, Math.ceil((dueMs - nowMs) / 1000));
        const d = Math.floor(leftSec / 86400);
        const h = Math.floor((leftSec % 86400) / 3600);
        const label = d > 0 ? `${d}d ${h}h` : `${Math.max(1, h)}h`;
        throw Object.assign(
          new Error(`Los animales de esta especie ya están en gestación. Faltan ${label} para el nacimiento.`),
          { status: 409 },
        );
      }
      const recoveryRemSec = getMotherRecoveryRemainingSec(herd, nowMs);
      if (recoveryRemSec > 0) {
        const d = Math.floor(recoveryRemSec / 86400);
        const h = Math.floor((recoveryRemSec % 86400) / 3600);
        const m = Math.floor((recoveryRemSec % 3600) / 60);
        const label = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}min`;
        throw Object.assign(
          new Error(`La madre está en recuperación postparto tras el último nacimiento. Faltan ${label} para volver a reproducirse.`),
          { status: 409 },
        );
      }
      const cap = getSpeciesCapacity(speciesId, farm.facilities, prop.level);
      if (herd.adults < 2) {
        throw Object.assign(new Error(`Necesitas al menos 2 adultos de ${sp.name} para iniciar la reproducción.`), { status: 400 });
      }
      if (farm.welfarePct < 55) {
        throw Object.assign(
          new Error('Mantén el bienestar (pienso, agua y limpieza) al 55% o más para iniciar la reproducción.'),
          { status: 400 },
        );
      }
      if (herd.adults + herd.young >= cap) {
        throw Object.assign(
          new Error(`El recinto está lleno (${cap} plazas). Amplía la instalación para iniciar otra reproducción.`),
          { status: 400 },
        );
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
      await saveLivestockFarmState(prop.id, prop.ownerUserId, farm, tx);
      return { prop, farm, breeding: herd.breeding };
    });

    await addXpAndPrestige(user.id, 12, 3);
    const [detail, state] = await Promise.all([
      buildServerLivestockDetail(result.prop, result.farm),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({
      ok: true,
      breeding: result.breeding,
      gestationDays: 7,
      recoveryDays: LIVESTOCK_BIRTH_RECOVERY_DAYS,
      detail,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo iniciar la reproducción.');
  }
});

app.post('/api/livestock/parcels/:propertyId/collect-production', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.propertyId);
    const parsed = z
      .object({
        facilityId: z.enum(['all', 'establo', 'gallinero', 'porqueriza', 'ovino']).default('all'),
      })
      .safeParse(req.body);
    if (!Number.isInteger(propId) || propId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Instalación no válida.' });
      return;
    }
    const user = await loadAccount(req);
    const { facilityId } = parsed.data;

    const result = await db.transaction(async (tx) => {
      const prop = await resolveLivestockParcelProp(propId, user.id, tx);
      if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== user.id) {
        throw Object.assign(new Error('Solo el propietario puede recoger la producción de esta parcela.'), { status: 403 });
      }
      const farm = await loadAndAdvanceLivestockFarm(prop.id, prop.level, prop.ownerUserId, tx);
      const storageMax = getStorageMaxUnits(farm.facilities, prop.level);
      let usedUnits = getStorageUsedUnits(farm.inventory);
      const targets: ProducingFacilityId[] =
        facilityId === 'all' ? PRODUCING_FACILITY_IDS : [facilityId];

      let collectedUnits = 0;
      const lines: string[] = [];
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
          throw Object.assign(
            new Error('La cámara frigorífica está llena. Vende producción en Mercadona o mejora el Silo.'),
            { status: 400 },
          );
        }
        throw Object.assign(
          new Error('No hay producción pendiente de recoger en esta instalación todavía.'),
          { status: 400 },
        );
      }

      for (const pDef of LIVESTOCK_PRODUCTS) {
        const q = collectedByProduct[pDef.id] ?? 0;
        if (q > 0) lines.push(`${q} ${pDef.unitLabel} ${pDef.name}`);
      }

      await saveLivestockFarmState(prop.id, prop.ownerUserId, farm, tx);
      return {
        prop,
        farm,
        collectedUnits,
        collectedSummary: lines.join(' · '),
        leftPending: getTotalPendingUnits(farm.pendingByFacility),
      };
    });

    await addXpAndPrestige(user.id, Math.min(20, 4 + Math.floor(result.collectedUnits / 4)), 2);
    const [detail, state] = await Promise.all([
      buildServerLivestockDetail(result.prop, result.farm),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({
      ok: true,
      collectedUnits: result.collectedUnits,
      collectedSummary: result.collectedSummary,
      leftPending: result.leftPending,
      detail,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo recoger la producción.');
  }
});

app.post('/api/livestock/parcels/:propertyId/upgrade-facility', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.propertyId);
    const parsed = z
      .object({ facilityId: z.enum(['establo', 'gallinero', 'porqueriza', 'ovino', 'almacen']) })
      .safeParse(req.body);
    if (!Number.isInteger(propId) || propId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Instalación no válida.' });
      return;
    }
    const user = await loadAccount(req);
    const facilityId = parsed.data.facilityId as LivestockFacilityId;
    const facDef = LIVESTOCK_FACILITIES.find((f) => f.id === facilityId)!;

    const result = await db.transaction(async (tx) => {
      const prop = await resolveLivestockParcelProp(propId, user.id, tx);
      if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== user.id) {
        throw Object.assign(new Error('Solo el propietario puede ampliar las instalaciones.'), { status: 403 });
      }
      const farm = await loadAndAdvanceLivestockFarm(prop.id, prop.level, prop.ownerUserId, tx);
      const curLvl = farm.facilities[facilityId] ?? 0;
      const cost = getFacilityUpgradeCost(facilityId, curLvl);
      if (cost === null) {
        throw Object.assign(new Error('Instalación ya al nivel máximo.'), { status: 400 });
      }
      const w = await debitTotalFunds(tx, user.id, cost);
      if (!w) {
        throw Object.assign(
          new Error(`Necesitas ${cost.toLocaleString('es-ES')} GZC para ${curLvl === 0 ? 'construir' : 'ampliar'} ${facDef.name}.`),
          { status: 400 },
        );
      }
      farm.facilities[facilityId] = curLvl + 1;
      farm.facilityExpensesGzc += cost;
      farm.totalExpensesGzc += cost;
      await saveLivestockFarmState(prop.id, prop.ownerUserId, farm, tx);
      const nextTotalInvested = Math.max(LIVESTOCK_PARCEL_PRICE, prop.totalInvested) + cost;
      const [updatedProp] = await tx
        .update(properties)
        .set({
          totalInvested: nextTotalInvested,
          baseIncomePerHour: balancedBaseIncomeForSpent(nextTotalInvested, prop.level),
          updatedAt: new Date(),
        })
        .where(eq(properties.id, prop.id))
        .returning();
      await tx.insert(transactions).values({
        userId: user.id,
        type: 'livestock_upgrade',
        amount: -cost,
        balanceAfter: w.balance,
        description: `${curLvl === 0 ? 'Construcción' : 'Ampliación'} ${facDef.name} Nv.${curLvl + 1} (${prop.name})`,
        refId: prop.slug,
      });
      return { prop: updatedProp ?? prop, farm, nextLevel: curLvl + 1 };
    });

    await addXpAndPrestige(user.id, 25, 10 + result.nextLevel * 4);
    const [detail, state] = await Promise.all([
      buildServerLivestockDetail(result.prop, result.farm),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({ ok: true, detail, state });
  } catch (error) {
    handleError(res, error, 'No se pudo ampliar la instalación.');
  }
});

app.post('/api/livestock/parcels/:propertyId/sell-mercadona', requireAuth, async (req: AuthRequest, res) => {
  try {
    const propId = Number(req.params.propertyId);
    const parsed = z
      .object({
        productId: z.enum(['all', 'leche', 'huevos', 'carne', 'lana', 'queso', 'abono']).default('all'),
        quantity: z.number().int().min(1).max(10000).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(propId) || propId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Solicitud de venta a Mercadona no válida.' });
      return;
    }
    const user = await loadAccount(req);
    const { productId, quantity } = parsed.data;

    const result = await db.transaction(async (tx) => {
      const prop = await resolveLivestockParcelProp(propId, user.id, tx);
      if (!prop || !prop.slug.startsWith('ganaderia-parcela-') || prop.ownerUserId !== user.id) {
        throw Object.assign(new Error('Solo el propietario puede vender producción a Mercadona.'), { status: 403 });
      }
      const farm = await loadAndAdvanceLivestockFarm(prop.id, prop.level, prop.ownerUserId, tx);
      const nowMs = Date.now();
      const marketLoad = await getRecentLivestockMarketLoad(tx);
      const quotes = computeMercadonaMarketQuotes(nowMs, marketLoad);
      const quoteById = new Map(quotes.map((q) => [q.productId, q]));

      let totalRevenue = 0;
      let totalUnits = 0;
      const soldLines: string[] = [];

      const sellOne = (pid: LivestockProductId, reqQty?: number) => {
        const avail = Math.max(0, farm.inventory[pid] ?? 0);
        const qty = reqQty !== undefined ? Math.min(avail, reqQty) : avail;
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

      if (productId === 'all') {
        for (const p of LIVESTOCK_PRODUCTS) sellOne(p.id);
      } else {
        sellOne(productId, quantity);
      }

      if (totalUnits <= 0 || totalRevenue <= 0) {
        throw Object.assign(new Error('No hay mercancía almacenada para entregar a Mercadona.'), { status: 400 });
      }

      farm.recentSales = farm.recentSales.slice(0, 12);
      farm.totalRevenueGzc += totalRevenue;
      farm.salesCount += 1;
      await saveLivestockFarmState(prop.id, prop.ownerUserId, farm, tx);

      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${totalRevenue}`,
          totalEarned: sql`${wallets.totalEarned} + ${totalRevenue}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'mercadona_agro_sale',
        amount: totalRevenue,
        balanceAfter: updatedWallet.balance,
        description: `Venta a Mercadona Agro (${prop.name}): ${soldLines.join(', ')}`,
        refId: prop.slug,
      });

      return { prop, farm, totalRevenue, totalUnits, soldSummary: soldLines.join(' · ') };
    });

    await addXpAndPrestige(
      user.id,
      Math.min(45, 10 + Math.floor(result.totalUnits / 4)),
      Math.max(4, Math.floor(result.totalRevenue / 450)),
    );
    await advanceMissionProgress(user.id, 'earn_gzc', result.totalRevenue);

    const [detail, state] = await Promise.all([
      buildServerLivestockDetail(result.prop, result.farm),
      getBootstrapState(user.uid, user.email),
    ]);
    res.json({
      ok: true,
      revenueGzc: result.totalRevenue,
      soldUnits: result.totalUnits,
      soldSummary: result.soldSummary,
      detail,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo completar la venta a Mercadona.');
  }
});

// ---------------------------------------------------------------------------
// Pasos al Ritmo: Daily rotating song (10:00 AM Europe/Madrid) + 3,000 GZC
// server-verified once-per-cycle reward for 0-miss completion.
// ---------------------------------------------------------------------------
app.get('/api/rhythm/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const { start, nextReset, dayKey } = getDailyResetWindow();
    const dailyTrack = getDailyRhythmTrack(dayKey);
    const refId = `rhythm:${dayKey}`;

    const [existing] = await db
      .select({ id: transactions.id, amount: transactions.amount })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, user.id),
          eq(transactions.type, 'rhythm_daily'),
          eq(transactions.refId, refId),
        ),
      )
      .limit(1);

    res.json({
      dayKey,
      dailyStartAt: start.toISOString(),
      nextResetAt: nextReset.toISOString(),
      dailyTrackId: dailyTrack.id,
      dailyTrackTitle: dailyTrack.title,
      rewardGzc: RHYTHM_DAILY_REWARD_GZC,
      claimedToday: Boolean(existing),
      claimedAmount: existing ? existing.amount : 0,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo cargar el estado de Pasos al Ritmo.');
  }
});

app.post('/api/rhythm/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        trackId: z.string().min(1).max(64),
        score: z.number().int().min(1).max(5_000_000),
        stepsHit: z.number().int().min(0).max(5000),
        totalSteps: z.number().int().min(1).max(5000),
        miss: z.number().int().min(0).max(5000),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Resultado no válido.' });
      return;
    }

    const { trackId, stepsHit, totalSteps, miss } = parsed.data;
    const user = await loadAccount(req);
    const { start, nextReset, dayKey } = getDailyResetWindow();
    const dailyTrack = getDailyRhythmTrack(dayKey);

    if (trackId !== dailyTrack.id) {
      res.status(400).json({
        error: `Hoy solo está disponible la canción del día: ${dailyTrack.title}.`,
        dailyTrackId: dailyTrack.id,
      });
      return;
    }

    if (miss !== 0 || stepsHit !== totalSteps || totalSteps !== dailyTrack.notes.length) {
      res.status(400).json({
        error: 'Para ganar los 3.000 GZC debes completar la canción del día sin fallar ninguna nota.',
      });
      return;
    }

    const refId = `rhythm:${dayKey}`;
    const rewardGzc = RHYTHM_DAILY_REWARD_GZC;

    const outcome = await db.transaction(async (tx) => {
      // Lock the user's wallet row so concurrent completion calls cannot double-claim.
      await tx.execute(sql`SELECT id FROM wallets WHERE user_id = ${user.id} FOR UPDATE`);

      const [existing] = await tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'rhythm_daily'),
            eq(transactions.refId, refId),
          ),
        )
        .limit(1);

      if (existing) {
        return { rewarded: false, alreadyClaimed: true };
      }

      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${rewardGzc}`,
          totalEarned: sql`${wallets.totalEarned} + ${rewardGzc}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      if (!updatedWallet) {
        throw Object.assign(new Error('Cartera no encontrada.'), { status: 404 });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'rhythm_daily',
        amount: rewardGzc,
        balanceAfter: updatedWallet.balance,
        description: `Pasos al Ritmo · Perfecto diario (${dailyTrack.title})`,
        refId,
      });

      return { rewarded: true, alreadyClaimed: false };
    });

    if (outcome.rewarded) {
      await addXpAndPrestige(user.id, 35, 12);
      await advanceMissionProgress(user.id, 'earn_gzc', rewardGzc);
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({
      ok: true,
      rewarded: outcome.rewarded,
      alreadyClaimed: outcome.alreadyClaimed,
      rewardGzc: outcome.rewarded ? rewardGzc : 0,
      dayKey,
      dailyStartAt: start.toISOString(),
      nextResetAt: nextReset.toISOString(),
      dailyTrackId: dailyTrack.id,
      dailyTrackTitle: dailyTrack.title,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo validar la recompensa diaria de Pasos al Ritmo.');
  }
});

// ---------------------------------------------------------------------------
// El Bosque Perdido — Independent 3D Adventure Persistence & Economy Routes
// ---------------------------------------------------------------------------
let lostForestTableReady = false;
async function ensureLostForestTable() {
  if (lostForestTableReady || !process.env['SQL_HOST']) return;
  try {
    const checkRes = await db.execute(
      sql`SELECT to_regclass('public.lost_forest_saves') AS tbl`,
    );
    const rows = (checkRes as unknown as { rows?: Array<{ tbl?: string | null }> }).rows;
    lostForestTableReady = Boolean(rows && rows[0]?.tbl);
  } catch (err) {
    console.warn('[LostForest] ensureLostForestTable error:', err);
    lostForestTableReady = false;
  }
}

async function loadUserLostForestState(userId: number): Promise<LostForestSaveState> {
  await ensureLostForestTable();
  const [row] = await db
    .select()
    .from(lostForestSaves)
    .where(eq(lostForestSaves.userId, userId))
    .limit(1);
  if (!row) return createInitialLostForestState();
  try {
    const parsed = JSON.parse(row.stateJson) as unknown;
    return sanitizeLostForestSavePatch(parsed, createInitialLostForestState());
  } catch {
    return createInitialLostForestState();
  }
}

async function saveUserLostForestState(userId: number, state: LostForestSaveState) {
  await ensureLostForestTable();
  const payload = JSON.stringify(state);
  await db
    .insert(lostForestSaves)
    .values({ userId, stateJson: payload, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: lostForestSaves.userId,
      set: { stateJson: payload, updatedAt: new Date() },
    });
}

function resolveLostForestReward(rewardId: string): {
  gzc: number;
  label: string;
  items: { itemId: string; qty: number }[];
  arrows: number;
  kind: 'chest' | 'boss' | 'quest' | 'altar' | 'trial';
  refKey: string;
} | null {
  if (rewardId === 'altar:tres_sellos') {
    return {
      gzc: 3500,
      label: 'Ofrenda del Altar Ancestral',
      items: [
        { itemId: 'llave_arbol_ancestral', qty: 1 },
        { itemId: 'corazon_sagrado', qty: 1 },
      ],
      arrows: 10,
      kind: 'altar',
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
        kind: 'trial',
        refKey: `${dungeonId}:${variant}`,
      };
    }
    return null;
  }
  if (rewardId.startsWith('chest:')) {
    const id = rewardId.slice(6);
    const chest = FOREST_CHESTS.find((c) => c.id === id);
    if (!chest) return null;
    return {
      gzc: chest.rewardGzc,
      label: chest.label,
      items: chest.items,
      arrows: chest.arrows ?? 0,
      kind: 'chest',
      refKey: id,
    };
  }
  if (rewardId.startsWith('boss:')) {
    const id = rewardId.slice(5);
    const boss = FOREST_ENEMY_SPAWNS.find((e) => e.id === id && e.isBoss);
    if (!boss) return null;
    return {
      gzc: boss.rewardGzc ?? 0,
      label: boss.name,
      items: boss.relicItemId ? [{ itemId: boss.relicItemId, qty: 1 }] : [],
      arrows: 0,
      kind: 'boss',
      refKey: id,
    };
  }
  if (rewardId.startsWith('quest:')) {
    const id = rewardId.slice(6);
    const quest = FOREST_QUESTS.find((q) => q.id === id);
    if (!quest) return null;
    return {
      gzc: quest.rewardGzc,
      label: quest.title,
      items: quest.rewardItems ?? [],
      arrows: 0,
      kind: 'quest',
      refKey: id,
    };
  }
  return null;
}

app.get('/api/lost-forest/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const loaded = await loadUserLostForestState(user.id);
    const forestState = ensureWeeklyLostForestState(loaded);
    if (forestState.weeklyResetKey !== loaded.weeklyResetKey) {
      await saveUserLostForestState(user.id, forestState);
    }
    const [wallet] = await db.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
    res.json({
      ok: true,
      forestState,
      balance: wallet?.balance ?? 0,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo cargar El Bosque Perdido.');
  }
});

app.post('/api/lost-forest/save', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const current = ensureWeeklyLostForestState(await loadUserLostForestState(user.id));
    const next = ensureWeeklyLostForestState(sanitizeLostForestSavePatch(req.body?.forestState, current));
    await saveUserLostForestState(user.id, next);
    res.json({ ok: true, forestState: next });
  } catch (error) {
    handleError(res, error, 'No se pudo guardar el progreso del bosque.');
  }
});

app.post('/api/lost-forest/claim-reward', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        rewardId: z.string().min(3).max(96),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Recompensa no válida.' });
      return;
    }

    const def = resolveLostForestReward(parsed.data.rewardId);
    if (!def) {
      res.status(404).json({ error: 'Recompensa del bosque no encontrada.' });
      return;
    }

    const user = await loadAccount(req);
    const preState = ensureWeeklyLostForestState(await loadUserLostForestState(user.id));
    if (def.kind === 'altar' && countDungeonRelics(preState.inventory) < 3) {
      res.status(400).json({ error: 'Necesitas los tres Sellos sagrados para realizar la ofrenda.' });
      return;
    }
    const weekKey = preState.weeklyResetKey ?? getWeeklyResetKey();
    const refId = isWeeklyRewardId(parsed.data.rewardId)
      ? `lf:${weekKey}:${parsed.data.rewardId}`
      : `lf:${parsed.data.rewardId}`;

    const outcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM wallets WHERE user_id = ${user.id} FOR UPDATE`);

      const [existing] = await tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'lost_forest_reward'),
            eq(transactions.refId, refId),
          ),
        )
        .limit(1);

      if (existing) {
        return { rewarded: false, alreadyClaimed: true };
      }

      if (def.gzc > 0) {
        const [updatedWallet] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${def.gzc}`,
            totalEarned: sql`${wallets.totalEarned} + ${def.gzc}`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, user.id))
          .returning();

        if (!updatedWallet) {
          throw Object.assign(new Error('Cartera no encontrada.'), { status: 404 });
        }

        await tx.insert(transactions).values({
          userId: user.id,
          type: 'lost_forest_reward',
          amount: def.gzc,
          balanceAfter: updatedWallet.balance,
          description: `El Bosque Perdido · ${def.label}`,
          refId,
        });
      }
      return { rewarded: true, alreadyClaimed: false };
    });

    const loaded = ensureWeeklyLostForestState(await loadUserLostForestState(user.id));
    let current = loaded;
    if (outcome.rewarded) {
      if (!current.claimedRewards.includes(parsed.data.rewardId)) {
        current.claimedRewards.push(parsed.data.rewardId);
      }
      if (def.kind === 'chest' && !current.openedChests.includes(def.refKey)) {
        current.openedChests.push(def.refKey);
        current.stats.chestsOpened += 1;
      }
      if (def.kind === 'boss' && !current.defeatedBosses.includes(def.refKey)) {
        current.defeatedBosses.push(def.refKey);
      }
      if (def.kind === 'boss' && def.refKey === 'boss_malvorn') {
        current.weeklyCompletedAt = new Date().toISOString();
      }
      if (def.kind === 'altar') {
        current.altarUnlocked = true;
        current.maxHp = 3;
        current.hp = Math.min(3, Math.max(1, current.hp));
      }
      if (def.kind === 'trial' && !current.dungeonTrialClears.includes(def.refKey)) {
        current.dungeonTrialClears.push(def.refKey);
      }
      if (def.kind === 'quest' && !current.completedQuests.includes(def.refKey)) {
        current.completedQuests.push(def.refKey);
        current.activeQuests = current.activeQuests.filter((q) => q !== def.refKey);
      }
      for (const it of def.items) {
        current.inventory[it.itemId] = Math.min(99, (current.inventory[it.itemId] ?? 0) + it.qty);
      }
      if (def.arrows > 0) {
        current.arrows = Math.min(99, current.arrows + def.arrows);
      }
      current = syncLostForestSealProgress(current);
      current.updatedAt = new Date().toISOString();
      await saveUserLostForestState(user.id, current);
      if (def.gzc > 0) {
        await addXpAndPrestige(user.id, def.kind === 'boss' || def.kind === 'altar' ? 80 : 30, def.kind === 'boss' || def.kind === 'altar' ? 40 : 12);
        await advanceMissionProgress(user.id, 'earn_gzc', def.gzc);
      }
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({
      ok: true,
      rewarded: outcome.rewarded,
      alreadyClaimed: outcome.alreadyClaimed,
      rewardGzc: outcome.rewarded ? def.gzc : 0,
      items: outcome.rewarded ? def.items : [],
      arrows: outcome.rewarded ? def.arrows : 0,
      forestState: current,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo reclamar la recompensa del bosque.');
  }
});

// Hidden daily cap of 5,000 GZC for enemy kills inside El Bosque Perdido (50 GZC per kill)
app.post('/api/lost-forest/enemy-kill', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const { start: startOfDay } = getDailyResetWindow();

    const outcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM wallets WHERE user_id = ${user.id} FOR UPDATE`);

      const [sumRow] = await tx
        .select({
          total: sql<number>`coalesce(sum(${transactions.amount}), 0)::int`,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'lost_forest_enemy_kill'),
            gte(transactions.createdAt, startOfDay),
          ),
        );

      const earnedToday = Number(sumRow?.total ?? 0);
      if (earnedToday + LOST_FOREST_ENEMY_KILL_GZC > LOST_FOREST_ENEMY_DAILY_GZC_CAP) {
        return { rewarded: false, limitReached: true, rewardGzc: 0 };
      }

      const [updatedWallet] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} + ${LOST_FOREST_ENEMY_KILL_GZC}`,
          totalEarned: sql`${wallets.totalEarned} + ${LOST_FOREST_ENEMY_KILL_GZC}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();

      if (!updatedWallet) {
        throw Object.assign(new Error('Cartera no encontrada.'), { status: 404 });
      }

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'lost_forest_enemy_kill',
        amount: LOST_FOREST_ENEMY_KILL_GZC,
        balanceAfter: updatedWallet.balance,
        description: 'El Bosque Perdido · Enemigo derrotado',
      });

      return { rewarded: true, limitReached: false, rewardGzc: LOST_FOREST_ENEMY_KILL_GZC };
    });

    if (outcome.rewarded) {
      await advanceMissionProgress(user.id, 'earn_gzc', outcome.rewardGzc);
    }

    const state = await getBootstrapState(user.uid, user.email);
    res.json({
      ok: true,
      rewarded: outcome.rewarded,
      limitReached: outcome.limitReached,
      rewardGzc: outcome.rewardGzc,
      state,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo procesar la recompensa del enemigo.');
  }
});

app.post('/api/lost-forest/buy-item', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        itemId: z.string().min(1).max(64),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Objeto no válido.' });
      return;
    }

    const item = FOREST_ITEMS[parsed.data.itemId];
    if (!item || !item.buyPrice) {
      res.status(404).json({ error: 'Bram no vende este objeto.' });
      return;
    }

    const user = await loadAccount(req);
    const current = ensureWeeklyLostForestState(await loadUserLostForestState(user.id));
    if ((item.category === 'arma' || item.category === 'escudo') && current.inventory[item.id]) {
      res.status(400).json({ error: 'Ya tienes este equipo en tu alforja.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM wallets WHERE user_id = ${user.id} FOR UPDATE`);
      const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
      if (!wallet || wallet.balance < item.buyPrice!) {
        throw Object.assign(new Error('No tienes suficientes GazulCoins.'), { status: 400 });
      }
      const [updated] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} - ${item.buyPrice!}`,
          totalSpent: sql`${wallets.totalSpent} + ${item.buyPrice!}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();
      await tx.insert(transactions).values({
        userId: user.id,
        type: 'lost_forest_shop',
        amount: -item.buyPrice!,
        balanceAfter: updated.balance,
        description: `Bram el Buhonero · ${item.name}`,
      });
    });

    if (item.id === 'flechas_pack') {
      current.arrows = Math.min(99, current.arrows + 10);
    } else {
      current.inventory[item.id] = Math.min(99, (current.inventory[item.id] ?? 0) + 1);
    }
    current.updatedAt = new Date().toISOString();
    await saveUserLostForestState(user.id, current);
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, forestState: current, state, boughtName: item.name });
  } catch (error) {
    handleError(res, error, 'No se pudo completar la compra con Bram.');
  }
});

// ---------------------------------------------------------------------------
// LAS BACKDOOMS — Daily Procedural Survival Horror (10:00 Europe/Madrid)
// ---------------------------------------------------------------------------
app.get('/api/backdooms/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const dayInfo = getBackdoomsDayInfo();
    const dailyMap = generateBackdoomsMap(dayInfo.dayKey);
    const chestPrefix = `bd:${dayInfo.dayKey}:`;
    const escapeRef = `bd:escape:${dayInfo.dayKey}`;

    const rows = await db
      .select({
        type: transactions.type,
        refId: transactions.refId,
        amount: transactions.amount,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, user.id),
          sql`(${transactions.type} IN ('backdooms_chest', 'backdooms_escape'))`,
          sql`(${transactions.refId} LIKE ${`${chestPrefix}%`} OR ${transactions.refId} = ${escapeRef})`,
        ),
      );

    const openedChestIds: string[] = [];
    let escapedToday = false;
    let earnedToday = 0;

    for (const r of rows) {
      if (r.type === 'backdooms_chest' && r.refId?.startsWith(chestPrefix)) {
        const chestId = r.refId.slice(chestPrefix.length);
        if (chestId && !openedChestIds.includes(chestId)) {
          openedChestIds.push(chestId);
        }
        earnedToday += Math.max(0, Number(r.amount) || 0);
      } else if (r.type === 'backdooms_escape' && r.refId === escapeRef) {
        escapedToday = true;
        earnedToday += Math.max(0, Number(r.amount) || 0);
      }
    }

    const [wallet] = await db
      .select({ balance: wallets.balance, vaultBalance: wallets.vaultBalance })
      .from(wallets)
      .where(eq(wallets.userId, user.id))
      .limit(1);

    const cashBalance = Number(wallet?.balance ?? 0);
    const vaultBalance = Number(wallet?.vaultBalance ?? 0);

    // SECURITY: Never send dailyMap.keyChestId to client so the key location cannot be spoiled.
    res.json({
      ok: true,
      dayInfo,
      openedChestIds,
      totalChests: dailyMap.chests.length,
      normalChestGzc: BACKDOOMS_NORMAL_CHEST_GZC,
      escapeBonusGzc: BACKDOOMS_ESCAPE_BONUS_GZC,
      hasKey: openedChestIds.includes(dailyMap.keyChestId),
      escapedToday,
      earnedToday,
      balance: cashBalance,
      vaultBalance,
      totalBalance: cashBalance + vaultBalance,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo cargar el estado de Las BackDooms.');
  }
});

app.post('/api/backdooms/open-chest', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        chestId: z.string().min(2).max(64).regex(/^[a-zA-Z0-9_-]+$/),
        dayKey: z.string().min(8).max(40).regex(/^[a-zA-Z0-9_-]+$/).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Identificador de cofre no válido.' });
      return;
    }

    const user = await loadAccount(req);
    const dayInfo = getBackdoomsDayInfo();
    if (parsed.data.dayKey && parsed.data.dayKey !== dayInfo.dayKey) {
      res.status(409).json({
        error: 'El laberinto acaba de reiniciarse a las 10:00. Vuelve a entrar para abrir los nuevos cofres.',
        rotated: true,
      });
      return;
    }
    const dailyMap = generateBackdoomsMap(dayInfo.dayKey);
    const chestDef = dailyMap.chests.find((c) => c.id === parsed.data.chestId);
    if (!chestDef) {
      res.status(404).json({ error: 'Ese cofre no existe en el laberinto de hoy.' });
      return;
    }

    const refId = `bd:${dayInfo.dayKey}:${chestDef.id}`;
    const chestPrefix = `bd:${dayInfo.dayKey}:`;
    const escapeRef = `bd:escape:${dayInfo.dayKey}`;
    const isKeyChest = chestDef.id === dailyMap.keyChestId;

    const outcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM wallets WHERE user_id = ${user.id} FOR UPDATE`);

      const [existing] = await tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'backdooms_chest'),
            eq(transactions.refId, refId),
          ),
        )
        .limit(1);

      let walletRow: { balance: number; vaultBalance: number } | undefined;
      let alreadyOpened = false;
      let rewardGzc = 0;

      if (existing) {
        alreadyOpened = true;
        const [curWallet] = await tx
          .select({ balance: wallets.balance, vaultBalance: wallets.vaultBalance })
          .from(wallets)
          .where(eq(wallets.userId, user.id))
          .limit(1);
        walletRow = curWallet;
      } else {
        const [updatedWallet] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${BACKDOOMS_NORMAL_CHEST_GZC}`,
            totalEarned: sql`${wallets.totalEarned} + ${BACKDOOMS_NORMAL_CHEST_GZC}`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, user.id))
          .returning();

        if (!updatedWallet) {
          throw Object.assign(new Error('Cartera no encontrada.'), { status: 404 });
        }

        await tx.insert(transactions).values({
          userId: user.id,
          type: 'backdooms_chest',
          amount: BACKDOOMS_NORMAL_CHEST_GZC,
          balanceAfter: updatedWallet.balance,
          description: isKeyChest
            ? 'Las BackDooms · Cofre de la llave'
            : 'Las BackDooms · Cofre',
          refId,
        });

        walletRow = {
          balance: Number(updatedWallet.balance),
          vaultBalance: Number(updatedWallet.vaultBalance ?? 0),
        };
        rewardGzc = BACKDOOMS_NORMAL_CHEST_GZC;
      }

      const todayRows = await tx
        .select({ type: transactions.type, refId: transactions.refId, amount: transactions.amount })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            sql`(${transactions.type} IN ('backdooms_chest', 'backdooms_escape'))`,
            sql`(${transactions.refId} LIKE ${`${chestPrefix}%`} OR ${transactions.refId} = ${escapeRef})`,
          ),
        );

      const openedChestIds: string[] = [];
      let earnedToday = 0;
      for (const r of todayRows) {
        if (r.type === 'backdooms_chest' && r.refId?.startsWith(chestPrefix)) {
          const cid = r.refId.slice(chestPrefix.length);
          if (cid && !openedChestIds.includes(cid)) openedChestIds.push(cid);
          earnedToday += Math.max(0, Number(r.amount) || 0);
        } else if (r.type === 'backdooms_escape' && r.refId === escapeRef) {
          earnedToday += Math.max(0, Number(r.amount) || 0);
        }
      }

      const cashBalance = Number(walletRow?.balance ?? 0);
      const vaultBalance = Number(walletRow?.vaultBalance ?? 0);

      return {
        alreadyOpened,
        rewardGzc,
        balance: cashBalance,
        vaultBalance,
        totalBalance: cashBalance + vaultBalance,
        openedChestIds,
        earnedToday,
        hasKey: openedChestIds.includes(dailyMap.keyChestId),
      };
    });

    res.json({
      ok: true,
      saved: true,
      alreadyOpened: outcome.alreadyOpened,
      rewardGzc: outcome.rewardGzc,
      isKeyChest,
      hasKey: outcome.hasKey,
      openedChestIds: outcome.openedChestIds,
      earnedToday: outcome.earnedToday,
      balance: outcome.balance,
      vaultBalance: outcome.vaultBalance,
      totalBalance: outcome.totalBalance,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo abrir el cofre.');
  }
});

app.post('/api/backdooms/escape', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsedBody = z
      .object({
        dayKey: z.string().min(8).max(40).regex(/^[a-zA-Z0-9_-]+$/).optional(),
        doorId: z.string().max(64).optional(),
      })
      .safeParse(req.body ?? {});

    const user = await loadAccount(req);
    const dayInfo = getBackdoomsDayInfo();
    if (parsedBody.success && parsedBody.data.dayKey && parsedBody.data.dayKey !== dayInfo.dayKey) {
      res.status(409).json({
        error: 'El laberinto acaba de reiniciarse a las 10:00. Vuelve a entrar.',
        rotated: true,
      });
      return;
    }
    const dailyMap = generateBackdoomsMap(dayInfo.dayKey);
    const chestPrefix = `bd:${dayInfo.dayKey}:`;
    const keyRef = `bd:${dayInfo.dayKey}:${dailyMap.keyChestId}`;
    const escapeRef = `bd:escape:${dayInfo.dayKey}`;

    const outcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM wallets WHERE user_id = ${user.id} FOR UPDATE`);

      const [keyFound] = await tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'backdooms_chest'),
            eq(transactions.refId, keyRef),
          ),
        )
        .limit(1);

      if (!keyFound) {
        throw Object.assign(
          new Error('Necesitas encontrar la llave antes de escapar.'),
          { status: 400 },
        );
      }

      const [existingEscape] = await tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'backdooms_escape'),
            eq(transactions.refId, escapeRef),
          ),
        )
        .limit(1);

      let walletRow: { balance: number; vaultBalance: number } | undefined;
      let firstEscapeToday = false;
      let bonusGzc = 0;

      if (existingEscape) {
        const [curWallet] = await tx
          .select({ balance: wallets.balance, vaultBalance: wallets.vaultBalance })
          .from(wallets)
          .where(eq(wallets.userId, user.id))
          .limit(1);
        walletRow = curWallet;
      } else {
        const [updatedWallet] = await tx
          .update(wallets)
          .set({
            balance: sql`${wallets.balance} + ${BACKDOOMS_ESCAPE_BONUS_GZC}`,
            totalEarned: sql`${wallets.totalEarned} + ${BACKDOOMS_ESCAPE_BONUS_GZC}`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, user.id))
          .returning();

        if (!updatedWallet) {
          throw Object.assign(new Error('Cartera no encontrada.'), { status: 404 });
        }

        await tx.insert(transactions).values({
          userId: user.id,
          type: 'backdooms_escape',
          amount: BACKDOOMS_ESCAPE_BONUS_GZC,
          balanceAfter: updatedWallet.balance,
          description: 'Las BackDooms · Escape diario',
          refId: escapeRef,
        });

        walletRow = {
          balance: Number(updatedWallet.balance),
          vaultBalance: Number(updatedWallet.vaultBalance ?? 0),
        };
        firstEscapeToday = true;
        bonusGzc = BACKDOOMS_ESCAPE_BONUS_GZC;
      }

      const todayRows = await tx
        .select({ type: transactions.type, refId: transactions.refId, amount: transactions.amount })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            sql`(${transactions.type} IN ('backdooms_chest', 'backdooms_escape'))`,
            sql`(${transactions.refId} LIKE ${`${chestPrefix}%`} OR ${transactions.refId} = ${escapeRef})`,
          ),
        );
      let earnedToday = 0;
      for (const r of todayRows) {
        earnedToday += Math.max(0, Number(r.amount) || 0);
      }

      const cashBalance = Number(walletRow?.balance ?? 0);
      const vaultBalance = Number(walletRow?.vaultBalance ?? 0);
      return {
        firstEscapeToday,
        bonusGzc,
        earnedToday,
        balance: cashBalance,
        vaultBalance,
        totalBalance: cashBalance + vaultBalance,
      };
    });

    res.json({
      ok: true,
      firstEscapeToday: outcome.firstEscapeToday,
      bonusGzc: outcome.bonusGzc,
      earnedToday: outcome.earnedToday,
      balance: outcome.balance,
      vaultBalance: outcome.vaultBalance,
      totalBalance: outcome.totalBalance,
    });
  } catch (error) {
    handleError(res, error, 'No se pudo completar el escape.');
  }
});

// ---------------------------------------------------------------------------
// CENTRO COMERCIAL ÁREA SUR (JEREZ) — Persistence & Real Economy Endpoints
// ---------------------------------------------------------------------------
let areaSurTableReady = false;
async function ensureAreaSurTable() {
  if (areaSurTableReady || !process.env['SQL_HOST']) return;
  try {
    const checkRes = await db.execute(
      sql`SELECT to_regclass('public.area_sur_saves') AS tbl`,
    );
    const rows = (checkRes as unknown as { rows?: Array<{ tbl?: string | null }> }).rows;
    areaSurTableReady = Boolean(rows && rows[0]?.tbl);
  } catch (err) {
    console.warn('[AreaSur] ensureAreaSurTable error:', err);
    areaSurTableReady = false;
  }
}

async function loadUserAreaSurState(userId: number): Promise<AreaSurSaveState> {
  await ensureAreaSurTable();
  const [row] = await db
    .select()
    .from(areaSurSaves)
    .where(eq(areaSurSaves.userId, userId))
    .limit(1);
  if (!row) return createInitialAreaSurState();
  try {
    const parsed = JSON.parse(row.stateJson) as AreaSurSaveState;
    return {
      ...createInitialAreaSurState(),
      ...parsed,
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
      cinemaTickets: Array.isArray(parsed.cinemaTickets) ? parsed.cinemaTickets : [],
    };
  } catch {
    return createInitialAreaSurState();
  }
}

async function saveUserAreaSurState(userId: number, state: AreaSurSaveState) {
  await ensureAreaSurTable();
  const json = JSON.stringify(state);
  await db
    .insert(areaSurSaves)
    .values({ userId, stateJson: json, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: areaSurSaves.userId,
      set: { stateJson: json, updatedAt: new Date() },
    });
}

app.get('/api/area-sur/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const mallState = await loadUserAreaSurState(user.id);
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, mallState, state });
  } catch (error) {
    handleError(res, error, 'No se pudo cargar Área Sur.');
  }
});

app.post('/api/area-sur/save', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await loadAccount(req);
    const current = await loadUserAreaSurState(user.id);
    const next = sanitizeAreaSurSavePatch(req.body?.mallState, current);
    await saveUserAreaSurState(user.id, next);
    res.json({ ok: true, mallState: next });
  } catch (error) {
    handleError(res, error, 'No se pudo guardar tu progreso en Área Sur.');
  }
});

app.post('/api/area-sur/buy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        kind: z.enum(['store_item', 'cinema_ticket', 'bowling_game']),
        storeId: z.string().max(64).optional(),
        itemId: z.string().max(64).optional(),
        movieId: z.string().max(64).optional(),
        showtime: z.string().max(16).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Solicitud de compra no válida.' });
      return;
    }

    const user = await loadAccount(req);
    const mallState = await loadUserAreaSurState(user.id);
    const { kind } = parsed.data;

    let totalCost = 0;
    let txDesc = '';
    let boughtLabel = '';

    if (kind === 'bowling_game') {
      totalCost = BOWLING_GAME_PRICE;
      txDesc = 'Área Sur · Ilusiona Bolera (Partida)';
      boughtLabel = 'Partida de bolos en Ilusiona';
    } else if (kind === 'cinema_ticket') {
      const movie = parsed.data.movieId ? AREA_SUR_MOVIE_MAP.get(parsed.data.movieId) : null;
      if (!movie) {
        res.status(404).json({ error: 'Película no encontrada.' });
        return;
      }
      totalCost = movie.price;
      const showtime = movie.showtimes.includes(parsed.data.showtime ?? '')
        ? parsed.data.showtime!
        : movie.showtimes[0];
      txDesc = `Área Sur · Cines Yelmo · ${movie.title} (${showtime})`;
      boughtLabel = `Entrada: ${movie.title} (${showtime})`;
      mallState.cinemaTickets.unshift({
        id: `tk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        movieId: movie.id,
        movieTitle: movie.title,
        auditorium: movie.auditorium,
        showtime,
        purchasedAt: new Date().toISOString(),
      });
      if (mallState.cinemaTickets.length > 20) mallState.cinemaTickets.length = 20;
    } else {
      const found = findAreaSurCatalogItem(parsed.data.storeId ?? '', parsed.data.itemId ?? '');
      if (!found) {
        res.status(404).json({ error: 'Producto no disponible en esta tienda.' });
        return;
      }
      totalCost = found.item.price;
      txDesc = `Área Sur · ${found.storeName} · ${found.item.name}`;
      boughtLabel = found.item.name;
      const existing = mallState.inventory.find(
        (e) => e.itemId === found.item.id && e.storeId === (parsed.data.storeId ?? ''),
      );
      if (existing) {
        existing.qty = Math.min(99, existing.qty + 1);
      } else {
        mallState.inventory.unshift({
          itemId: found.item.id,
          name: found.item.name,
          storeId: parsed.data.storeId ?? '',
          storeName: found.storeName,
          category: found.category,
          price: found.item.price,
          qty: 1,
          color: found.item.color,
        });
      }
      if (found.category === 'restauracion') {
        mallState.mealsConsumed += 1;
      }
    }

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM wallets WHERE user_id = ${user.id} FOR UPDATE`);
      const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
      if (!wallet || wallet.balance < totalCost) {
        throw Object.assign(new Error('No tienes suficientes GazulCoins para esta compra.'), { status: 400 });
      }
      const [updated] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} - ${totalCost}`,
          totalSpent: sql`${wallets.totalSpent} + ${totalCost}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();
      await tx.insert(transactions).values({
        userId: user.id,
        type: 'area_sur_purchase',
        amount: -totalCost,
        balanceAfter: updated.balance,
        description: txDesc,
      });
    });

    mallState.totalSpentGzc += totalCost;
    mallState.updatedAt = new Date().toISOString();
    await saveUserAreaSurState(user.id, mallState);
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, mallState, state, boughtLabel, cost: totalCost });
  } catch (error) {
    handleError(res, error, 'No se pudo completar la compra en Área Sur.');
  }
});

app.post('/api/area-sur/mercadona-checkout', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        items: z
          .array(
            z.object({
              itemId: z.string().min(1).max(64),
              qty: z.number().int().min(1).max(30),
            }),
          )
          .min(1)
          .max(40),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Cesta de la compra no válida.' });
      return;
    }

    const lines: Array<{ id: string; name: string; price: number; qty: number; color: string }> = [];
    let totalCost = 0;
    for (const entry of parsed.data.items) {
      const item = AREA_SUR_GROCERY_MAP.get(entry.itemId);
      if (!item) continue;
      lines.push({ id: item.id, name: item.name, price: item.price, qty: entry.qty, color: item.color });
      totalCost += item.price * entry.qty;
    }
    if (lines.length === 0 || totalCost <= 0) {
      res.status(400).json({ error: 'La cesta está vacía.' });
      return;
    }

    const user = await loadAccount(req);
    const mallState = await loadUserAreaSurState(user.id);

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM wallets WHERE user_id = ${user.id} FOR UPDATE`);
      const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, user.id)).limit(1);
      if (!wallet || wallet.balance < totalCost) {
        throw Object.assign(new Error('No tienes suficientes GazulCoins para pagar la compra.'), { status: 400 });
      }
      const [updated] = await tx
        .update(wallets)
        .set({
          balance: sql`${wallets.balance} - ${totalCost}`,
          totalSpent: sql`${wallets.totalSpent} + ${totalCost}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, user.id))
        .returning();
      await tx.insert(transactions).values({
        userId: user.id,
        type: 'area_sur_mercadona',
        amount: -totalCost,
        balanceAfter: updated.balance,
        description: `Área Sur · Mercadona (${lines.reduce((a, b) => a + b.qty, 0)} productos)`,
      });
    });

    for (const ln of lines) {
      const existing = mallState.inventory.find((e) => e.itemId === ln.id && e.storeId === 'mercadona');
      if (existing) {
        existing.qty = Math.min(99, existing.qty + ln.qty);
      } else {
        mallState.inventory.unshift({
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
    mallState.totalSpentGzc += totalCost;
    mallState.updatedAt = new Date().toISOString();
    await saveUserAreaSurState(user.id, mallState);
    const state = await getBootstrapState(user.uid, user.email);
    res.json({ ok: true, mallState, state, totalCost });
  } catch (error) {
    handleError(res, error, 'No se pudo procesar el pago en Mercadona.');
  }
});

// Create HTTP server & attach WebSocket server cleanly on /ws only
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  try {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
      return;
    }
  } catch {
    // ignore malformed URL
  }
  socket.destroy();
});

wss.on('connection', (ws, request) => {
  const allowDemoForSocket = isPreviewDemoAllowedForRequest(request);
  let authedUid: string | null = null;
  let lastDbSaveAt = 0;
  let lastShotAt = 0;
  let lastHitAt = 0;

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as Record<string, unknown>;

      if (msg.type === 'auth' && typeof msg.token === 'string') {
        if (msg.token === DEMO_TOKEN) {
          if (!allowDemoForSocket) {
            ws.send(
              JSON.stringify({
                type: 'error',
                message: 'El modo demo solo está disponible en la URL de pruebas.',
              }),
            );
            ws.close();
            return;
          }
          authedUid = DEMO_UID;
          const player: OnlinePlayer = {
            ...getDemoOnlinePlayer(),
            roomCode: DEMO_ROOM_CODE,
          };
          liveClients.set(DEMO_UID, { ws, player, deadUntil: 0 });
          if (isDevDemoMode) {
            recordPlayerActivity({
              userId: player.userId,
              nickname: player.nickname,
              eventType: 'join',
              label: 'entró al mundo',
            });
          }
          ws.send(
            JSON.stringify({
              type: 'presence:init',
              players: [player],
              shark: toSharkPayload(getOrInitRoomShark(player.roomCode)),
              serverTimeMs: Date.now(),
              worldTime: worldTimeControl,
              worldWeather: worldWeatherControl,
            }),
          );
          ws.send(JSON.stringify({ type: 'coop:rooms', rooms: [] }));
          return;
        }
        const decoded = await adminAuth.verifyIdToken(msg.token);
        const user = await getOrCreateUserAccount(
          decoded.uid,
          decoded.email ?? '',
          typeof decoded.name === 'string' ? decoded.name : undefined,
        );
        const [profile] = await db
          .select()
          .from(profiles)
          .where(eq(profiles.userId, user.id))
          .limit(1);
        const clan = profile?.clanId
          ? (await db.select().from(clans).where(eq(clans.id, profile.clanId)).limit(1))[0]
          : null;

        authedUid = decoded.uid;
        const player: OnlinePlayer = {
          uid: decoded.uid,
          userId: user.id,
          username: profile?.username ?? 'Vecino',
          nickname: profile?.nickname ?? 'Vecino',
          clanSlug: clan?.slug ?? null,
          clanColor: clan?.color ?? null,
          avatarStyle: profile?.avatarStyle ?? 'vecino',
          shirtColor: profile?.shirtColor ?? '#C2522C',
          hatStyle: profile?.hatStyle ?? 'ninguno',
          posX: profile?.posX ?? 960,
          posY: profile?.posY ?? 620,
          yaw: 0,
          hp: 100,
          carId: null,
          carColor: null,
          carName: null,
          carHeading: 0,
          vesselSlug: null,
          vesselHeading: 0,
          activity: null,
          roomCode: profile?.roomCode ?? 'global',
        };
        liveClients.set(decoded.uid, { ws, player, deadUntil: 0 });
        recordPlayerActivity({
          userId: player.userId,
          nickname: player.nickname,
          eventType: 'join',
          label: 'entró al mundo',
        });

        const roomPlayers = [...liveClients.values()]
          .filter((c) => c.player.roomCode === player.roomCode)
          .map((c) => c.player);

        ws.send(
          JSON.stringify({
            type: 'presence:init',
            players: roomPlayers,
            serverTimeMs: Date.now(),
            worldTime: worldTimeControl,
            worldWeather: worldWeatherControl,
            shark: toSharkPayload(getOrInitRoomShark(player.roomCode)),
          }),
        );
        ws.send(JSON.stringify({ type: 'coop:rooms', rooms: getCoopRoomsList() }));
        broadcastToRoom(player.roomCode, { type: 'player:joined', player }, decoded.uid);
        return;
      }

      if (!authedUid) return;
      const client = liveClients.get(authedUid);
      if (!client) return;

      if (msg.type === 'move' && typeof msg.x === 'number' && typeof msg.y === 'number') {
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
        const { x: liveX, y: liveY } = clampWorldBroadcastPosition(msg.x, msg.y);
        const yaw = typeof msg.yaw === 'number' && Number.isFinite(msg.yaw) ? msg.yaw : client.player.yaw ?? 0;
        const carId = typeof msg.carId === 'number' && Number.isInteger(msg.carId) ? msg.carId : null;
        const carColor = carId !== null && typeof msg.carColor === 'string' ? msg.carColor.slice(0, 24) : null;
        const carName = carId !== null && typeof msg.carName === 'string' ? msg.carName.slice(0, 48) : null;
        const carHeading =
          carId !== null && typeof msg.carHeading === 'number' && Number.isFinite(msg.carHeading)
            ? msg.carHeading
            : 0;
        const vesselSlug =
          carId === null && typeof msg.vesselSlug === 'string' && SEA_VESSELS_BY_SLUG.has(msg.vesselSlug)
            ? msg.vesselSlug
            : null;
        const vesselHeading =
          vesselSlug !== null && typeof msg.vesselHeading === 'number' && Number.isFinite(msg.vesselHeading)
            ? msg.vesselHeading
            : 0;

        client.player.posX = liveX;
        client.player.posY = liveY;
        client.player.yaw = yaw;
        client.player.carId = carId;
        client.player.carColor = carColor;
        client.player.carName = carName;
        client.player.carHeading = carHeading;
        client.player.vesselSlug = vesselSlug;
        client.player.vesselHeading = vesselHeading;

        broadcastToRoom(
          client.player.roomCode,
          {
            type: 'player:moved',
            uid: authedUid,
            posX: liveX,
            posY: liveY,
            yaw,
            carId,
            carColor,
            carName,
            carHeading,
            vesselSlug,
            vesselHeading,
          },
          authedUid,
        );

        const now = Date.now();
        const saveNow = msg.saveNow === true;
        if (authedUid !== DEMO_UID && (saveNow || now - lastDbSaveAt > 4000)) {
          lastDbSaveAt = now;
          const clamped = await sanitizeClampPosition(liveX, liveY);
          void db
            .update(profiles)
            .set({ posX: clamped.x, posY: clamped.y, lastSeenAt: new Date() })
            .where(eq(profiles.userId, client.player.userId))
            .catch(() => {});
        }
        return;
      }

      if (msg.type === 'ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
        return;
      }

      if (msg.type === 'activity') {
        const rawActivity = typeof msg.activity === 'string' ? msg.activity.trim() : '';
        const nextActivity = rawActivity.length > 0 ? rawActivity.slice(0, 32) : null;
        if (client.player.activity !== nextActivity) {
          client.player.activity = nextActivity;
          if (nextActivity && (authedUid !== DEMO_UID || isDevDemoMode)) {
            recordPlayerActivity({
              userId: client.player.userId,
              nickname: client.player.nickname,
              eventType: 'activity',
              label: nextActivity,
            });
          }
          broadcastToRoom(
            client.player.roomCode,
            {
              type: 'player:activity',
              uid: authedUid,
              activity: nextActivity,
            },
            authedUid,
          );
        }
        return;
      }

      if (msg.type === 'player:emote') {
        const nextEmote = msg.emote === null ? null : isValidAvatarEmoteId(msg.emote) ? msg.emote : null;
        if (msg.emote !== null && !nextEmote) return;
        broadcastToRoom(
          client.player.roomCode,
          {
            type: 'player:emote',
            uid: authedUid,
            emote: nextEmote,
          },
          authedUid,
        );
        return;
      }

      if (msg.type === 'combat:shot') {
        const now = Date.now();
        if (now - lastShotAt < 85) return;
        const validWeapons = new Set(['pistola', 'escopeta', 'fusil', 'bazoca']);
        const weaponType = typeof msg.weaponType === 'string' && validWeapons.has(msg.weaponType)
          ? msg.weaponType
          : 'pistola';
        if (typeof msg.angle !== 'number' || !Number.isFinite(msg.angle)) return;
        lastShotAt = now;

        const originX =
          typeof msg.x === 'number' && Number.isFinite(msg.x) && Math.abs(msg.x - client.player.posX) < 260
            ? msg.x
            : client.player.posX;
        const originY =
          typeof msg.y === 'number' && Number.isFinite(msg.y) && Math.abs(msg.y - client.player.posY) < 260
            ? msg.y
            : client.player.posY;

        broadcastToRoom(
          client.player.roomCode,
          {
            type: 'combat:shot',
            shooterUid: authedUid,
            shooterName: client.player.nickname,
            x: originX,
            y: originY,
            angle: msg.angle,
            weaponType,
          },
          authedUid,
        );
        return;
      }

      if (msg.type === 'combat:hit' && typeof msg.targetUid === 'string') {
        const now = Date.now();
        if (now - lastHitAt < 70) return;
        if (msg.targetUid === authedUid) return;
        const targetClient = liveClients.get(msg.targetUid);
        if (!targetClient || targetClient.player.roomCode !== client.player.roomCode) return;
        if (now < (targetClient.deadUntil ?? 0)) return;
        if (isProtectedMoneyActivity(targetClient.player.activity)) {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'combat:protected',
                targetUid: targetClient.player.uid,
                targetName: targetClient.player.nickname,
                activity: targetClient.player.activity,
                message: ACTIVITY_PROTECTION_MESSAGE,
              }),
            );
          }
          return;
        }

        const dist = Math.hypot(
          client.player.posX - targetClient.player.posX,
          client.player.posY - targetClient.player.posY,
        );
        if (dist > 950) return;

        const validHitWeapons: Record<string, number> = {
          pistola: 18,
          escopeta: 20,
          fusil: 28,
          bazoca: 65,
          car: 34,
        };
        const weaponType = typeof msg.weaponType === 'string' && validHitWeapons[msg.weaponType]
          ? msg.weaponType
          : 'pistola';
        const damage = validHitWeapons[weaponType];
        lastHitAt = now;

        const nextHp = Math.max(0, (targetClient.player.hp ?? 100) - damage);
        targetClient.player.hp = nextHp;

        broadcastToRoom(client.player.roomCode, {
          type: 'combat:damaged',
          targetUid: targetClient.player.uid,
          attackerUid: authedUid,
          attackerName: client.player.nickname,
          hp: nextHp,
          maxHp: 100,
          damage,
          weaponType,
        });

        if (nextHp <= 0) {
          targetClient.deadUntil = now + 2000;
          targetClient.player.hp = 100;
          targetClient.player.posX = 930;
          targetClient.player.posY = 620;
          targetClient.player.carId = null;
          targetClient.player.carColor = null;
          targetClient.player.carName = null;
          broadcastToRoom(client.player.roomCode, {
            type: 'combat:killed',
            victimUid: targetClient.player.uid,
            victimName: targetClient.player.nickname,
            killerUid: authedUid,
            killerName: client.player.nickname,
            weaponType,
            rewardGzc: COMBAT_KILL_REWARD_GZC,
          });

          const killMethod = weaponType === 'car' ? 'car' : 'weapon';
          if (authedUid === DEMO_UID) {
            if (allowDemoForSocket) {
              const nextBal = creditDemoCombatKill(killMethod);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'wallet:update', balance: nextBal }));
              }
            }
          } else {
            const killerUserId = client.player.userId;
            const killerName = targetClient.player.nickname;
            void db
              .transaction(async (tx) => {
                const nowDate = new Date();
                const [w] = await tx
                  .update(wallets)
                  .set({
                    balance: sql`${wallets.balance} + ${COMBAT_KILL_REWARD_GZC}`,
                    totalEarned: sql`${wallets.totalEarned} + ${COMBAT_KILL_REWARD_GZC}`,
                    updatedAt: nowDate,
                  })
                  .where(eq(wallets.userId, killerUserId))
                  .returning();
                if (w) {
                  await tx.insert(transactions).values({
                    userId: killerUserId,
                    type: 'combat_kill',
                    amount: COMBAT_KILL_REWARD_GZC,
                    balanceAfter: w.balance,
                    description:
                      killMethod === 'car'
                        ? `Atropello a ${killerName} (+${COMBAT_KILL_REWARD_GZC} GZC)`
                        : `Eliminación a ${killerName} (+${COMBAT_KILL_REWARD_GZC} GZC)`,
                  });
                }
                return w;
              })
              .then(async (w) => {
                await advanceMissionProgress(killerUserId, 'earn_gzc', COMBAT_KILL_REWARD_GZC);
                if (w && ws.readyState === WebSocket.OPEN) {
                  ws.send(JSON.stringify({ type: 'wallet:update', balance: w.balance }));
                }
              })
              .catch(() => {});
          }
        }
        return;
      }

      if (msg.type === 'combat:syncHp' && typeof msg.hp === 'number' && Number.isFinite(msg.hp)) {
        client.player.hp = Math.max(0, Math.min(100, Math.round(msg.hp)));
        return;
      }

      if (msg.type === 'coop:create' && typeof msg.levelId === 'number') {
        if (authedUid === DEMO_UID) return;
        const lvl = getPlatformerLevel(msg.levelId);
        if (!lvl) return;
        cleanupPlayerCoopRooms(authedUid);
        const roomId = `coop_${authedUid.slice(0, 6)}_${Date.now().toString(36)}`;
        const room: PlatformerCoopRoomInfo = {
          roomId,
          levelId: lvl.id,
          levelName: lvl.name,
          hostUid: authedUid,
          hostName: client.player.nickname,
          hostShirtColor: client.player.shirtColor,
          hostHatStyle: client.player.hatStyle,
          guestUid: null,
          guestName: null,
          guestShirtColor: null,
          guestHatStyle: null,
          status: 'waiting',
          createdAt: Date.now(),
        };
        coopRooms.set(roomId, room);
        ws.send(JSON.stringify({ type: 'coop:created', room }));
        broadcastCoopRooms();
        return;
      }

      if (msg.type === 'coop:join' && typeof msg.roomId === 'string') {
        if (authedUid === DEMO_UID) return;
        const room = coopRooms.get(msg.roomId);
        if (!room || room.status !== 'waiting' || room.hostUid === authedUid) {
          ws.send(JSON.stringify({ type: 'coop:error', message: 'Esa sala ya no está disponible.' }));
          return;
        }
        cleanupPlayerCoopRooms(authedUid);
        room.guestUid = authedUid;
        room.guestName = client.player.nickname;
        room.guestShirtColor = client.player.shirtColor;
        room.guestHatStyle = client.player.hatStyle;
        room.status = 'playing';
        coopReadyVotes.delete(room.roomId);

        const authUntil = Date.now() + 10 * 60_000;
        recentCoopAuth.set(`${room.hostUid}:${room.levelId}`, authUntil);
        recentCoopAuth.set(`${authedUid}:${room.levelId}`, authUntil);

        sendToUid(room.hostUid, { type: 'coop:started', room });
        sendToUid(authedUid, { type: 'coop:started', room });
        broadcastCoopRooms();
        return;
      }

      if (msg.type === 'coop:ready-next' && typeof msg.roomId === 'string') {
        const room = coopRooms.get(msg.roomId);
        if (!room || !room.guestUid) return;
        const isHost = room.hostUid === authedUid;
        const isGuest = room.guestUid === authedUid;
        if (!isHost && !isGuest) return;

        const requestedLevelId =
          msg.levelId === null
            ? null
            : typeof msg.levelId === 'number' && getPlatformerLevel(msg.levelId)
              ? msg.levelId
              : null;

        const vote = coopReadyVotes.get(room.roomId) ?? {
          hostLevelId: null,
          guestLevelId: null,
        };
        if (isHost) vote.hostLevelId = requestedLevelId;
        else vote.guestLevelId = requestedLevelId;

        if (vote.hostLevelId !== null && vote.hostLevelId === vote.guestLevelId) {
          const nextLvl = getPlatformerLevel(vote.hostLevelId);
          if (!nextLvl) return;
          coopReadyVotes.delete(room.roomId);
          room.levelId = nextLvl.id;
          room.levelName = nextLvl.name;
          room.status = 'playing';

          const authUntil = Date.now() + 10 * 60_000;
          recentCoopAuth.set(`${room.hostUid}:${nextLvl.id}`, authUntil);
          recentCoopAuth.set(`${room.guestUid}:${nextLvl.id}`, authUntil);

          sendToUid(room.hostUid, { type: 'coop:started', room });
          sendToUid(room.guestUid, { type: 'coop:started', room });
          broadcastCoopRooms();
        } else {
          coopReadyVotes.set(room.roomId, vote);
          const payload = {
            type: 'coop:ready-state',
            roomId: room.roomId,
            hostLevelId: vote.hostLevelId,
            guestLevelId: vote.guestLevelId,
          };
          sendToUid(room.hostUid, payload);
          sendToUid(room.guestUid, payload);
        }
        return;
      }

      if (msg.type === 'coop:leave') {
        cleanupPlayerCoopRooms(authedUid);
        return;
      }

      if (msg.type === 'coop:state' && typeof msg.roomId === 'string' && msg.state) {
        const room = coopRooms.get(msg.roomId);
        if (!room || room.status !== 'playing') return;
        const partnerUid =
          room.hostUid === authedUid ? room.guestUid : room.guestUid === authedUid ? room.hostUid : null;
        if (!partnerUid) return;
        sendToUid(partnerUid, {
          type: 'coop:state',
          roomId: room.roomId,
          fromUid: authedUid,
          state: msg.state,
        });
        return;
      }

      if (msg.type === 'coop:event' && typeof msg.roomId === 'string' && typeof msg.kind === 'string') {
        const room = coopRooms.get(msg.roomId);
        if (!room) return;
        const partnerUid =
          room.hostUid === authedUid ? room.guestUid : room.guestUid === authedUid ? room.hostUid : null;
        if (!partnerUid) return;
        sendToUid(partnerUid, {
          type: 'coop:event',
          roomId: room.roomId,
          fromUid: authedUid,
          kind: msg.kind,
          index: typeof msg.index === 'number' ? msg.index : undefined,
          coins: typeof msg.coins === 'number' ? msg.coins : undefined,
        });
        return;
      }

      // Live shared mine presence & movement sync
      if (msg.type === 'mine:enter') {
        if (authedUid === DEMO_UID) return;
        const pickSlug =
          typeof msg.pickaxeSlug === 'string' && MINE_PICKAXES_BY_SLUG.has(msg.pickaxeSlug as MinePickaxeSlug)
            ? msg.pickaxeSlug
            : 'madera';
        const mp: MineRemotePlayer = {
          uid: authedUid,
          nickname: client.player.nickname,
          shirtColor: client.player.shirtColor,
          hatStyle: client.player.hatStyle,
          pickaxeSlug: pickSlug,
          x: MINE_SPAWN_POS.x + 0.5,
          y: MINE_SPAWN_POS.y,
          z: MINE_SPAWN_POS.z,
          yaw: MINE_SPAWN_POS.yaw,
          pitch: 0,
        };
        minePlayers.set(authedUid, mp);
        ws.send(
          JSON.stringify({
            type: 'mine:presence_init',
            players: [...minePlayers.values()].filter((p) => p.uid !== authedUid),
          }),
        );
        broadcastMine({ type: 'mine:player_joined', player: mp }, authedUid);
        return;
      }

      if (msg.type === 'mine:leave') {
        if (minePlayers.delete(authedUid)) {
          broadcastMine({ type: 'mine:player_left', uid: authedUid }, authedUid);
        }
        return;
      }

      if (msg.type === 'mine:move' && typeof msg.x === 'number' && typeof msg.y === 'number' && typeof msg.z === 'number') {
        const mp = minePlayers.get(authedUid);
        if (!mp) return;
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y) || !Number.isFinite(msg.z)) return;
        mp.x = Math.max(MINE_BOUNDS.minX, Math.min(MINE_BOUNDS.maxX, Math.round(msg.x * 100) / 100));
        mp.y = Math.max(MINE_BOUNDS.minY, Math.min(MINE_BOUNDS.maxY, Math.round(msg.y * 100) / 100));
        mp.z = Math.max(MINE_BOUNDS.minZ, Math.min(MINE_BOUNDS.maxZ, Math.round(msg.z * 100) / 100));
        if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) mp.yaw = msg.yaw;
        if (typeof msg.pitch === 'number' && Number.isFinite(msg.pitch)) mp.pitch = msg.pitch;
        if (typeof msg.pickaxeSlug === 'string' && MINE_PICKAXES_BY_SLUG.has(msg.pickaxeSlug as MinePickaxeSlug)) {
          mp.pickaxeSlug = msg.pickaxeSlug;
        }
        broadcastMine({ type: 'mine:player_moved', player: mp }, authedUid);
        return;
      }

      if (msg.type === 'mine:swing') {
        const mp = minePlayers.get(authedUid);
        if (!mp) return;
        broadcastMine({ type: 'mine:player_swing', uid: authedUid }, authedUid);
        return;
      }

      // Live shared Centro Comercial Área Sur presence & movement sync
      if (msg.type === 'areasur:enter') {
        if (authedUid === DEMO_UID) return;
        let profileAccessory = 'ninguno';
        try {
          const [prof] = await db
            .select({ accessory: profiles.accessory })
            .from(profiles)
            .where(eq(profiles.userId, client.player.userId))
            .limit(1);
          if (prof?.accessory) profileAccessory = prof.accessory;
        } catch {
          // fallback cleanly
        }
        const safePants =
          typeof msg.pantsColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.pantsColor) ? msg.pantsColor : '#1e293b';
        const safeOutfit =
          typeof msg.outfitStyle === 'string' && AREA_SUR_ALLOWED_OUTFITS.has(msg.outfitStyle) ? msg.outfitStyle : 'default';
        const safeAccessory =
          typeof msg.accessory === 'string' && msg.accessory.length <= 32 ? msg.accessory : profileAccessory;
        const startFloor: AreaSurFloor = msg.floor === 1 || msg.floor === 2 ? msg.floor : 0;
        const sx = typeof msg.x === 'number' && Number.isFinite(msg.x)
          ? Math.max(-MALL_HALF_W + 1, Math.min(MALL_HALF_W - 1, Math.round(msg.x * 100) / 100))
          : 0;
        const sz = typeof msg.z === 'number' && Number.isFinite(msg.z)
          ? Math.max(-MALL_HALF_D + 1, Math.min(MALL_HALF_D - 1, Math.round(msg.z * 100) / 100))
          : 39;
        const ap: AreaSurRemotePlayer = {
          uid: authedUid,
          nickname: client.player.nickname,
          shirtColor: client.player.shirtColor,
          hatStyle: client.player.hatStyle,
          accessory: safeAccessory || profileAccessory,
          pantsColor: safePants,
          outfitStyle: safeOutfit,
          clanSlug: client.player.clanSlug ?? null,
          clanColor: client.player.clanColor ?? null,
          floor: startFloor,
          x: sx,
          y: startFloor * MALL_FLOOR_HEIGHT,
          z: sz,
          yaw: typeof msg.yaw === 'number' && Number.isFinite(msg.yaw) ? msg.yaw : 0,
          moving: false,
          activity: 'idle',
          updatedAt: Date.now(),
        };
        areaSurPlayers.set(authedUid, ap);
        ws.send(
          JSON.stringify({
            type: 'areasur:presence_init',
            players: [...areaSurPlayers.values()].filter((p) => p.uid !== authedUid),
          }),
        );
        broadcastAreaSur({ type: 'areasur:player_joined', player: ap }, authedUid);
        return;
      }

      if (msg.type === 'areasur:leave') {
        if (areaSurPlayers.delete(authedUid)) {
          broadcastAreaSur({ type: 'areasur:player_left', uid: authedUid }, authedUid);
        }
        return;
      }

      if (msg.type === 'areasur:move' && typeof msg.x === 'number' && typeof msg.z === 'number') {
        const ap = areaSurPlayers.get(authedUid);
        if (!ap) return;
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.z)) return;
        ap.floor = msg.floor === 1 || msg.floor === 2 ? msg.floor : 0;
        ap.x = Math.max(-MALL_HALF_W + 0.5, Math.min(MALL_HALF_W - 0.5, Math.round(msg.x * 100) / 100));
        ap.z = Math.max(-MALL_HALF_D + 0.5, Math.min(MALL_HALF_D - 0.5, Math.round(msg.z * 100) / 100));
        if (typeof msg.y === 'number' && Number.isFinite(msg.y)) {
          ap.y = Math.max(0, Math.min(MALL_FLOOR_HEIGHT * 2 + 2, Math.round(msg.y * 100) / 100));
        } else {
          ap.y = ap.floor * MALL_FLOOR_HEIGHT;
        }
        if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) ap.yaw = msg.yaw;
        ap.moving = Boolean(msg.moving);
        if (typeof msg.activity === 'string' && AREA_SUR_ALLOWED_ACTIVITIES.has(msg.activity)) {
          ap.activity = msg.activity as AreaSurRemotePlayer['activity'];
        }
        ap.updatedAt = Date.now();
        broadcastAreaSur({ type: 'areasur:player_moved', player: ap }, authedUid);
        return;
      }

      // Live shared multiplayer presence inside player Safehouses (owners + guests see each other)
      if (msg.type === 'safehouse:enter') {
        const ownerUserId = Math.floor(Number(msg.ownerUserId));
        if (!Number.isFinite(ownerUserId) || ownerUserId <= 0) return;
        const prev = safehousePlayers.get(authedUid);
        if (prev && prev.ownerUserId !== ownerUserId) {
          safehousePlayers.delete(authedUid);
          broadcastSafehouse(prev.ownerUserId, { type: 'safehouse:player_left', uid: authedUid }, authedUid);
        }
        const safePants =
          typeof msg.pantsColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.pantsColor) ? msg.pantsColor : '#1E293B';
        const sx =
          typeof msg.x === 'number' && Number.isFinite(msg.x)
            ? Math.max(-24, Math.min(24, Math.round(msg.x * 100) / 100))
            : 0;
        const sz =
          typeof msg.z === 'number' && Number.isFinite(msg.z)
            ? Math.max(-24, Math.min(24, Math.round(msg.z * 100) / 100))
            : 2.8;
        const roomId =
          typeof msg.roomId === 'string' && SAFEHOUSE_ALLOWED_ROOMS.has(msg.roomId) ? msg.roomId : 'living';
        const sp: SafehouseRemotePlayer = {
          uid: authedUid,
          userId: client.player.userId,
          nickname: client.player.nickname,
          shirtColor: client.player.shirtColor,
          pantsColor: safePants,
          hatStyle: client.player.hatStyle,
          clanSlug: client.player.clanSlug ?? null,
          clanColor: client.player.clanColor ?? null,
          isOwner: client.player.userId === ownerUserId,
          ownerUserId,
          roomId,
          x: sx,
          z: sz,
          yaw: typeof msg.yaw === 'number' && Number.isFinite(msg.yaw) ? msg.yaw : 0,
          moving: false,
          updatedAt: Date.now(),
        };
        safehousePlayers.set(authedUid, sp);
        ws.send(
          JSON.stringify({
            type: 'safehouse:presence_init',
            ownerUserId,
            players: [...safehousePlayers.values()].filter(
              (p) => p.ownerUserId === ownerUserId && p.uid !== authedUid,
            ),
          }),
        );
        broadcastSafehouse(ownerUserId, { type: 'safehouse:player_joined', player: sp }, authedUid);
        return;
      }

      if (msg.type === 'safehouse:leave') {
        const sp = safehousePlayers.get(authedUid);
        if (sp) {
          safehousePlayers.delete(authedUid);
          broadcastSafehouse(sp.ownerUserId, { type: 'safehouse:player_left', uid: authedUid }, authedUid);
        }
        return;
      }

      if (msg.type === 'safehouse:move' && typeof msg.x === 'number' && typeof msg.z === 'number') {
        const sp = safehousePlayers.get(authedUid);
        if (!sp) return;
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.z)) return;
        sp.x = Math.max(-24, Math.min(24, Math.round(msg.x * 100) / 100));
        sp.z = Math.max(-24, Math.min(24, Math.round(msg.z * 100) / 100));
        if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) sp.yaw = msg.yaw;
        if (typeof msg.roomId === 'string' && SAFEHOUSE_ALLOWED_ROOMS.has(msg.roomId)) sp.roomId = msg.roomId;
        sp.moving = Boolean(msg.moving);
        sp.updatedAt = Date.now();
        broadcastSafehouse(sp.ownerUserId, { type: 'safehouse:player_moved', player: sp }, authedUid);
        return;
      }

      if (msg.type === 'fishing:enter') {
        if (authedUid === DEMO_UID) {
          const selfSlot = getLakeBoatSlotTransform(0);
          ws.send(
            JSON.stringify({
              type: 'fishing:presence_init',
              self: {
                uid: authedUid,
                nickname: client.player.nickname,
                shirtColor: client.player.shirtColor,
                hatStyle: client.player.hatStyle,
                clanSlug: client.player.clanSlug ?? null,
                clanColor: client.player.clanColor ?? null,
                slotIndex: 0,
                boatX: selfSlot.x,
                boatZ: selfSlot.z,
                boatYaw: selfSlot.yaw,
                lookYaw: selfSlot.yaw,
                lookPitch: -0.06,
                phase: 'idle',
                rodTier: 1,
                hookTier: 1,
                castCharge: 0,
                castWhipAt: 0,
                reeling: false,
                rodBendX: 0,
                rodBendDown: 0,
                lineTension: 0,
                bobberX: selfSlot.x,
                bobberY: 0,
                bobberZ: selfSlot.z,
                hookX: selfSlot.x,
                hookY: -0.5,
                hookZ: selfSlot.z,
                fishSpeciesSlug: null,
                fishJumpArc: 0,
                fishSideVel: 0,
                updatedAt: Date.now(),
              } satisfies FishingLakeRemotePlayer,
              players: [],
            }),
          );
          return;
        }
        const existing = fishingLakePlayers.get(authedUid);
        const slotIndex = existing ? existing.slotIndex : allocateFishingSlot();
        const slot = getLakeBoatSlotTransform(slotIndex);
        const rodTier =
          typeof msg.rodTier === 'number' && Number.isFinite(msg.rodTier)
            ? Math.max(1, Math.min(4, Math.round(msg.rodTier)))
            : 1;
        const hookTier =
          typeof msg.hookTier === 'number' && Number.isFinite(msg.hookTier)
            ? Math.max(1, Math.min(4, Math.round(msg.hookTier)))
            : 1;
        const fp: FishingLakeRemotePlayer = {
          uid: authedUid,
          nickname: client.player.nickname,
          shirtColor: client.player.shirtColor,
          hatStyle: client.player.hatStyle,
          clanSlug: client.player.clanSlug ?? null,
          clanColor: client.player.clanColor ?? null,
          slotIndex,
          boatX: slot.x,
          boatZ: slot.z,
          boatYaw: slot.yaw,
          lookYaw: slot.yaw,
          lookPitch: -0.06,
          phase: 'idle',
          rodTier,
          hookTier,
          castCharge: 0,
          castWhipAt: 0,
          reeling: false,
          rodBendX: 0,
          rodBendDown: 0,
          lineTension: 0,
          bobberX: slot.x,
          bobberY: 0,
          bobberZ: slot.z,
          hookX: slot.x,
          hookY: -0.5,
          hookZ: slot.z,
          fishSpeciesSlug: null,
          fishJumpArc: 0,
          fishSideVel: 0,
          updatedAt: Date.now(),
        };
        fishingLakePlayers.set(authedUid, fp);
        ws.send(
          JSON.stringify({
            type: 'fishing:presence_init',
            self: fp,
            players: [...fishingLakePlayers.values()].filter((p) => p.uid !== authedUid),
          }),
        );
        broadcastFishingLake({ type: 'fishing:player_joined', player: fp }, authedUid);
        return;
      }

      if (msg.type === 'fishing:leave') {
        if (fishingLakePlayers.delete(authedUid)) {
          broadcastFishingLake({ type: 'fishing:player_left', uid: authedUid }, authedUid);
        }
        return;
      }

      if (msg.type === 'fishing:state') {
        const fp = fishingLakePlayers.get(authedUid);
        if (!fp) return;
        const clampNum = (val: unknown, min: number, max: number, fallback: number) =>
          typeof val === 'number' && Number.isFinite(val)
            ? Math.max(min, Math.min(max, val))
            : fallback;

        fp.lookYaw = clampNum(msg.lookYaw, -Math.PI * 16, Math.PI * 16, fp.lookYaw);
        fp.lookPitch = clampNum(msg.lookPitch, -1.5, 1.5, fp.lookPitch);
        if (typeof msg.phase === 'string' && ALLOWED_FISHING_PHASES.has(msg.phase as LakeFishingPhase)) {
          fp.phase = msg.phase as LakeFishingPhase;
        }
        fp.rodTier = Math.round(clampNum(msg.rodTier, 1, 4, fp.rodTier));
        fp.hookTier = Math.round(clampNum(msg.hookTier, 1, 4, fp.hookTier));
        fp.castCharge = clampNum(msg.castCharge, 0, 1, fp.castCharge);
        if (typeof msg.castWhipAt === 'number' && Number.isFinite(msg.castWhipAt)) {
          fp.castWhipAt = Math.max(fp.castWhipAt, msg.castWhipAt);
        }
        if (typeof msg.reeling === 'boolean') fp.reeling = msg.reeling;
        fp.rodBendX = clampNum(msg.rodBendX, -1, 1, fp.rodBendX);
        fp.rodBendDown = clampNum(msg.rodBendDown, 0, 1, fp.rodBendDown);
        fp.lineTension = clampNum(msg.lineTension, 0, 1, fp.lineTension);
        fp.bobberX = clampNum(msg.bobberX, -120, 120, fp.bobberX);
        fp.bobberY = clampNum(msg.bobberY, -10, 40, fp.bobberY);
        fp.bobberZ = clampNum(msg.bobberZ, -120, 120, fp.bobberZ);
        fp.hookX = clampNum(msg.hookX, -120, 120, fp.hookX);
        fp.hookY = clampNum(msg.hookY, -15, 40, fp.hookY);
        fp.hookZ = clampNum(msg.hookZ, -120, 120, fp.hookZ);
        if (msg.fishSpeciesSlug === null) {
          fp.fishSpeciesSlug = null;
        } else if (typeof msg.fishSpeciesSlug === 'string' && FISH_SPECIES_BY_SLUG.has(msg.fishSpeciesSlug)) {
          fp.fishSpeciesSlug = msg.fishSpeciesSlug;
        }
        fp.fishJumpArc = clampNum(msg.fishJumpArc, 0, 1, 0);
        fp.fishSideVel = clampNum(msg.fishSideVel, -30, 30, 0);
        fp.nickname = client.player.nickname;
        fp.shirtColor = client.player.shirtColor;
        fp.hatStyle = client.player.hatStyle;
        fp.clanColor = client.player.clanColor ?? null;
        fp.updatedAt = Date.now();
        broadcastFishingLake({ type: 'fishing:player_updated', player: fp }, authedUid);
        return;
      }

      if (msg.type === 'fishing:splash') {
        if (!fishingLakePlayers.has(authedUid)) return;
        const sx = typeof msg.x === 'number' && Number.isFinite(msg.x) ? Math.max(-110, Math.min(110, msg.x)) : null;
        const sz = typeof msg.z === 'number' && Number.isFinite(msg.z) ? Math.max(-110, Math.min(110, msg.z)) : null;
        if (sx === null || sz === null) return;
        const amp = typeof msg.amp === 'number' && Number.isFinite(msg.amp) ? Math.max(0.2, Math.min(2.5, msg.amp)) : 1.0;
        const particles =
          typeof msg.particles === 'number' && Number.isFinite(msg.particles)
            ? Math.max(0, Math.min(48, Math.round(msg.particles)))
            : 16;
        broadcastFishingLake({ type: 'fishing:splash', uid: authedUid, x: sx, z: sz, amp, particles }, authedUid);
        return;
      }

      // =========================================================================
      // CARRERA ONLINE — Real-Time 4-Player Synchronized Highway Rooms
      // =========================================================================
      if (msg.type === 'race:list') {
        if (authedUid === DEMO_UID) {
          ws.send(JSON.stringify({ type: 'race:rooms_updated', rooms: [] }));
          return;
        }
        ws.send(JSON.stringify({ type: 'race:rooms_updated', rooms: listOpenRaceRooms() }));
        return;
      }

      if (msg.type === 'race:create') {
        if (authedUid === DEMO_UID) {
          ws.send(JSON.stringify({ type: 'race:error', error: 'El modo demo no puede crear salas online.' }));
          return;
        }
        cleanupPlayerRaceRooms(authedUid);
        const carRaw = (msg.car && typeof msg.car === 'object' ? msg.car : {}) as Record<string, unknown>;
        const roomId = `RACE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const member: RaceRoomMember = {
          uid: authedUid,
          userId: client.player.userId,
          nickname: client.player.nickname,
          paintColor: typeof carRaw.paintColor === 'string' ? carRaw.paintColor.slice(0, 24) : '#DC2626',
          neonColor: typeof carRaw.neonColor === 'string' ? carRaw.neonColor.slice(0, 24) : '#38BDF8',
          carStyle: typeof carRaw.carStyle === 'string' ? carRaw.carStyle.slice(0, 24) : 'coupe',
          carName: typeof carRaw.carName === 'string' ? carRaw.carName.slice(0, 40) : 'Deportivo',
          engineLevel:
            typeof carRaw.engineLevel === 'number' && Number.isFinite(carRaw.engineLevel)
              ? Math.max(1, Math.min(10, Math.round(carRaw.engineLevel)))
              : 1,
          slotIndex: 0,
          ready: true,
          lane: 1,
          x: 0,
          distanceM: 0,
          speedKmh: 0,
          dodged: 0,
          crashed: false,
          isBraking: false,
        };
        const room: RaceRoomServer = {
          roomId,
          hostUid: authedUid,
          hostName: client.player.nickname,
          status: 'lobby',
          trafficSeed: 1,
          startAtMs: 0,
          createdAtMs: Date.now(),
          initialPlayerCount: 1,
          members: new Map([[authedUid, member]]),
        };
        raceRooms.set(roomId, room);
        const snap = serializeRaceRoom(room);
        ws.send(JSON.stringify({ type: 'race:joined', room: snap }));
        // Notify ALL real connected players on screen so anyone can click Unirse!
        broadcastRaceGlobal({ type: 'race:invite', room: snap });
        broadcastRaceGlobal({ type: 'race:rooms_updated', rooms: listOpenRaceRooms() });
        return;
      }

      if (msg.type === 'race:join') {
        if (authedUid === DEMO_UID) {
          ws.send(JSON.stringify({ type: 'race:error', error: 'El modo demo no puede unirse a salas online.' }));
          return;
        }
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
        const room = raceRooms.get(roomId);
        if (!room) {
          ws.send(JSON.stringify({ type: 'race:error', error: 'La sala ya no existe.' }));
          return;
        }
        if (room.status !== 'lobby') {
          ws.send(JSON.stringify({ type: 'race:error', error: 'La carrera ya ha comenzado.' }));
          return;
        }
        if (!room.members.has(authedUid) && room.members.size >= RACE_MAX_PLAYERS) {
          ws.send(JSON.stringify({ type: 'race:error', error: 'La sala ya está llena (4/4).' }));
          return;
        }
        if (!room.members.has(authedUid)) {
          cleanupPlayerRaceRooms(authedUid);
        }
        const carRaw = (msg.car && typeof msg.car === 'object' ? msg.car : {}) as Record<string, unknown>;
        const existing = room.members.get(authedUid);
        const member: RaceRoomMember = {
          uid: authedUid,
          userId: client.player.userId,
          nickname: client.player.nickname,
          paintColor: typeof carRaw.paintColor === 'string' ? carRaw.paintColor.slice(0, 24) : '#2563EB',
          neonColor: typeof carRaw.neonColor === 'string' ? carRaw.neonColor.slice(0, 24) : '#38BDF8',
          carStyle: typeof carRaw.carStyle === 'string' ? carRaw.carStyle.slice(0, 24) : 'coupe',
          carName: typeof carRaw.carName === 'string' ? carRaw.carName.slice(0, 40) : 'Deportivo',
          engineLevel:
            typeof carRaw.engineLevel === 'number' && Number.isFinite(carRaw.engineLevel)
              ? Math.max(1, Math.min(10, Math.round(carRaw.engineLevel)))
              : 1,
          slotIndex: existing ? existing.slotIndex : allocateRaceSlot(room),
          ready: true,
          lane: 1,
          x: 0,
          distanceM: 0,
          speedKmh: 0,
          dodged: 0,
          crashed: false,
          isBraking: false,
        };
        room.members.set(authedUid, member);
        const snap = serializeRaceRoom(room);
        ws.send(JSON.stringify({ type: 'race:joined', room: snap }));
        broadcastRaceRoom(room, { type: 'race:room_updated', room: snap });
        broadcastRaceGlobal({ type: 'race:rooms_updated', rooms: listOpenRaceRooms() });
        return;
      }

      if (msg.type === 'race:leave') {
        if (authedUid === DEMO_UID) return;
        cleanupPlayerRaceRooms(authedUid);
        ws.send(JSON.stringify({ type: 'race:left' }));
        return;
      }

      if (msg.type === 'race:ready') {
        if (authedUid === DEMO_UID) return;
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
        const room = raceRooms.get(roomId);
        if (!room) return;
        const m = room.members.get(authedUid);
        if (!m) return;
        m.ready = typeof msg.ready === 'boolean' ? msg.ready : !m.ready;
        const snap = serializeRaceRoom(room);
        broadcastRaceRoom(room, { type: 'race:room_updated', room: snap });
        return;
      }

      if (msg.type === 'race:start') {
        if (authedUid === DEMO_UID) return;
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
        const room = raceRooms.get(roomId);
        if (!room) return;
        if (room.hostUid !== authedUid) {
          ws.send(JSON.stringify({ type: 'race:error', error: 'Solo el anfitrión puede iniciar la carrera.' }));
          return;
        }
        if (room.status !== 'lobby') return;
        room.trafficSeed = Math.floor(Math.random() * 2147483000) + 1;
        room.startAtMs = Date.now() + RACE_COUNTDOWN_MS;
        room.status = 'countdown';
        room.initialPlayerCount = room.members.size;
        for (const m of room.members.values()) {
          m.distanceM = 0;
          m.speedKmh = 0;
          m.dodged = 0;
          m.crashed = false;
          m.isBraking = false;
        }
        const snap = serializeRaceRoom(room);
        broadcastRaceRoom(room, { type: 'race:started', room: snap, serverTimeMs: Date.now() });
        broadcastRaceGlobal({ type: 'race:rooms_updated', rooms: listOpenRaceRooms() });
        return;
      }

      if (msg.type === 'race:state') {
        if (authedUid === DEMO_UID) return;
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
        const room = raceRooms.get(roomId);
        if (!room) return;
        const m = room.members.get(authedUid);
        if (!m) return;
        if (room.status === 'countdown' && Date.now() >= room.startAtMs) {
          room.status = 'racing';
        }
        // Prevent late in-flight alive packets from overriding a crashed racer
        if (m.crashed && msg.crashed !== true) return;
        if (msg.lane === 0 || msg.lane === 1 || msg.lane === 2) m.lane = msg.lane;
        if (typeof msg.x === 'number' && Number.isFinite(msg.x)) {
          m.x = Math.max(-5, Math.min(5, msg.x));
        }
        if (typeof msg.distanceM === 'number' && Number.isFinite(msg.distanceM)) {
          m.distanceM = Math.max(m.distanceM, Math.min(250000, msg.distanceM));
        }
        if (typeof msg.speedKmh === 'number' && Number.isFinite(msg.speedKmh)) {
          m.speedKmh = msg.crashed === true ? 0 : Math.max(0, Math.min(460, msg.speedKmh));
        }
        if (typeof msg.dodged === 'number' && Number.isFinite(msg.dodged)) {
          m.dodged = Math.max(0, Math.min(5000, Math.round(msg.dodged)));
        }
        if (typeof msg.crashed === 'boolean') m.crashed = msg.crashed;
        if (typeof msg.isBraking === 'boolean') m.isBraking = msg.isBraking;
        broadcastRaceRoom(
          room,
          {
            type: 'race:player_updated',
            roomId,
            member: m,
          },
          authedUid,
        );
        return;
      }
    } catch (error) {
      console.error('WS message handling error:', error);
    }
  });

  ws.on('close', () => {
    if (authedUid) {
      const existing = liveClients.get(authedUid);
      // If a newer socket already replaced this uid (e.g. mobile resume/reconnect),
      // do NOT delete the player's new live session or kick them out of active rooms!
      if (existing && existing.ws !== ws) {
        return;
      }
      cleanupPlayerCoopRooms(authedUid);
      cleanupPlayerRaceRooms(authedUid);
      if (minePlayers.delete(authedUid)) {
        broadcastMine({ type: 'mine:player_left', uid: authedUid }, authedUid);
      }
      if (areaSurPlayers.delete(authedUid)) {
        broadcastAreaSur({ type: 'areasur:player_left', uid: authedUid }, authedUid);
      }
      if (fishingLakePlayers.delete(authedUid)) {
        broadcastFishingLake({ type: 'fishing:player_left', uid: authedUid }, authedUid);
      }
      const leftSafehouse = safehousePlayers.get(authedUid);
      if (leftSafehouse) {
        safehousePlayers.delete(authedUid);
        broadcastSafehouse(leftSafehouse.ownerUserId, { type: 'safehouse:player_left', uid: authedUid }, authedUid);
      }
      if (existing) {
        liveClients.delete(authedUid);
        if (authedUid !== DEMO_UID || isDevDemoMode) {
          recordPlayerActivity({
            userId: existing.player.userId,
            nickname: existing.player.nickname,
            eventType: 'leave',
            label: 'se desconectó',
          });
        }
        broadcastToRoom(existing.player.roomCode, { type: 'player:left', uid: authedUid });
      }
    }
  });
});

async function runMercedesTombolaRollbackOnce() {
  const FLAG_KEY = 'fix_mercedes_tombola_2026_12_v1';
  try {
    const [done] = await db
      .select()
      .from(gameConfig)
      .where(eq(gameConfig.key, FLAG_KEY))
      .limit(1);
    if (done) return;

    const candidates = await db
      .select({
        userId: users.id,
        email: users.email,
        nickname: profiles.nickname,
        username: profiles.username,
        balance: wallets.balance,
      })
      .from(users)
      .innerJoin(profiles, eq(users.id, profiles.userId))
      .innerJoin(wallets, eq(users.id, wallets.userId))
      .where(
        sql`(lower(${profiles.nickname}) like '%mercedes%' or lower(${profiles.username}) like '%mercedes%' or lower(${users.email}) like '%mercedes%')`,
      );

    if (candidates.length === 0) return;

    for (const target of candidates) {
      const text = `${target.nickname} ${target.username} ${target.email}`.toLowerCase();
      const matchesName =
        text.includes('sanchez') || text.includes('sánchez') || text.includes('herrera');
      if (!matchesName) continue;

      const tombolaRows = await db
        .select({
          betAmount: gameHistory.betAmount,
          payout: gameHistory.payout,
          createdAt: gameHistory.createdAt,
        })
        .from(gameHistory)
        .where(and(eq(gameHistory.userId, target.userId), eq(gameHistory.gameType, 'tombola')))
        .orderBy(gameHistory.createdAt);

      if (tombolaRows.length === 0) continue;

      const tombolaNet = tombolaRows.reduce((s, r) => s + (r.payout - r.betAmount), 0);
      if (tombolaNet < 15000) continue;

      let runningNet = 0;
      let exploitStartAt = new Date(tombolaRows[0].createdAt.getTime() - 60_000);
      for (const row of tombolaRows) {
        runningNet += row.payout - row.betAmount;
        if (runningNet >= 5000) {
          exploitStartAt = new Date(row.createdAt.getTime() - 60_000);
          break;
        }
      }
      const TARGET_BALANCE = 15000;

      await db.transaction(async (tx) => {
        const boughtTx = await tx
          .select({ refId: transactions.refId, description: transactions.description })
          .from(transactions)
          .where(
            and(
              eq(transactions.userId, target.userId),
              eq(transactions.type, 'property_buy'),
              gte(transactions.createdAt, exploitStartAt),
            ),
          );

        const slugsToRevoke = new Set(
          boughtTx.map((t) => t.refId).filter((s): s is string => Boolean(s)),
        );

        const ownedProps = await tx
          .select({ id: properties.id, slug: properties.slug, name: properties.name })
          .from(properties)
          .where(eq(properties.ownerUserId, target.userId));

        const revokedNames: string[] = [];
        for (const prop of ownedProps) {
          if (slugsToRevoke.has(prop.slug)) {
            await tx
              .update(properties)
              .set({ ownerUserId: null, level: 1, totalInvested: 0, updatedAt: new Date() })
              .where(eq(properties.id, prop.id));
            revokedNames.push(prop.name);
          }
        }

        const [{ remainingCount }] = await tx
          .select({ remainingCount: sql<number>`count(*)::int` })
          .from(properties)
          .where(eq(properties.ownerUserId, target.userId));

        await tx
          .update(profiles)
          .set({ propertiesBoughtCount: Number(remainingCount) })
          .where(eq(profiles.userId, target.userId));

        const [wallet] = await tx
          .select()
          .from(wallets)
          .where(eq(wallets.userId, target.userId))
          .limit(1);

        if (wallet) {
          const delta = TARGET_BALANCE - wallet.balance;
          await tx
            .update(wallets)
            .set({ balance: TARGET_BALANCE, updatedAt: new Date() })
            .where(eq(wallets.userId, target.userId));
          await tx.insert(transactions).values({
            userId: target.userId,
            type: 'admin_adjust',
            amount: delta,
            balanceAfter: TARGET_BALANCE,
            description:
              revokedNames.length > 0
                ? `Reajuste tómbola a 15.000 GZC. Propiedades retiradas: ${revokedNames.join(', ')}`
                : 'Reajuste tómbola a 15.000 GZC.',
          });
        }

        await tx
          .insert(gameConfig)
          .values({
            key: FLAG_KEY,
            value: JSON.stringify({
              userId: target.userId,
              nickname: target.nickname,
              previousBalance: target.balance,
              newBalance: TARGET_BALANCE,
              tombolaNet,
              revokedNames,
              executedAt: new Date().toISOString(),
            }),
            updatedAt: new Date(),
          })
          .onConflictDoNothing();

        console.log(
          `[ROLLBACK] Mercedes (${target.nickname}, id=${target.userId}) reset ${target.balance} -> ${TARGET_BALANCE} GZC; tombolaNet=${tombolaNet}; revoked=${revokedNames.join(', ') || 'none'}`,
        );
      });
    }
  } catch (err) {
    console.error('[ROLLBACK] Error running Mercedes tómbola rollback:', err);
  }
}

async function runGrantAndreaPiscinaOnce() {
  const FLAG_KEY = 'grant_andrea_piscina_blancaazul_2026_12_v1';
  try {
    const [done] = await db
      .select()
      .from(gameConfig)
      .where(eq(gameConfig.key, FLAG_KEY))
      .limit(1);
    if (done) return;

    const candidates = await db
      .select({
        userId: users.id,
        email: users.email,
        nickname: profiles.nickname,
        username: profiles.username,
        lastSeenAt: profiles.lastSeenAt,
      })
      .from(users)
      .innerJoin(profiles, eq(users.id, profiles.userId))
      .where(
        sql`(lower(${profiles.nickname}) like '%andrea%' or lower(${profiles.username}) like '%andrea%' or lower(${users.email}) like '%andrea%')`,
      );

    if (candidates.length === 0) return;

    const sorted = [...candidates].sort((a, b) => {
      const aExact =
        a.nickname.trim().toLowerCase() === 'andrea' || a.username.trim().toLowerCase() === 'andrea'
          ? 1
          : 0;
      const bExact =
        b.nickname.trim().toLowerCase() === 'andrea' || b.username.trim().toLowerCase() === 'andrea'
          ? 1
          : 0;
      if (aExact !== bExact) return bExact - aExact;
      return b.lastSeenAt.getTime() - a.lastSeenAt.getTime();
    });
    const target = sorted[0];

    const result = await db.transaction(async (tx) => {
      const [prop] = await tx
        .select()
        .from(properties)
        .where(eq(properties.slug, 'piscina-blancaazul'))
        .limit(1);
      if (!prop) return null;

      if (prop.ownerUserId === target.userId) {
        await tx
          .insert(gameConfig)
          .values({
            key: FLAG_KEY,
            value: JSON.stringify({
              userId: target.userId,
              nickname: target.nickname,
              alreadyOwned: true,
              executedAt: new Date().toISOString(),
            }),
            updatedAt: new Date(),
          })
          .onConflictDoNothing();
        return { prop, alreadyOwned: true };
      }

      const previousOwnerId = prop.ownerUserId;
      const [wallet] = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userId, target.userId))
        .limit(1);

      await tx
        .update(properties)
        .set({
          ownerUserId: target.userId,
          level: 1,
          totalInvested: prop.basePrice,
          updatedAt: new Date(),
        })
        .where(eq(properties.id, prop.id));

      const [{ newCount }] = await tx
        .select({ newCount: sql<number>`count(*)::int` })
        .from(properties)
        .where(eq(properties.ownerUserId, target.userId));

      await tx
        .update(profiles)
        .set({ propertiesBoughtCount: Number(newCount) })
        .where(eq(profiles.userId, target.userId));

      if (previousOwnerId !== null && previousOwnerId !== target.userId) {
        const [{ prevCount }] = await tx
          .select({ prevCount: sql<number>`count(*)::int` })
          .from(properties)
          .where(eq(properties.ownerUserId, previousOwnerId));
        await tx
          .update(profiles)
          .set({ propertiesBoughtCount: Number(prevCount) })
          .where(eq(profiles.userId, previousOwnerId));
      }

      await tx.insert(transactions).values({
        userId: target.userId,
        type: 'property_buy',
        amount: 0,
        balanceAfter: wallet?.balance ?? 0,
        description: `Compra de ${prop.name}`,
        refId: prop.slug,
      });

      await tx
        .insert(gameConfig)
        .values({
          key: FLAG_KEY,
          value: JSON.stringify({
            userId: target.userId,
            nickname: target.nickname,
            propertySlug: prop.slug,
            previousOwnerId,
            executedAt: new Date().toISOString(),
          }),
          updatedAt: new Date(),
        })
        .onConflictDoNothing();

      return { prop, alreadyOwned: false, ownedCount: Number(newCount) };
    });

    if (result && !result.alreadyOwned) {
      await addXpAndPrestige(
        target.userId,
        Math.max(40, Math.floor(result.prop.prestigeReward / 2)),
        result.prop.prestigeReward,
      );
      await advanceMissionProgress(target.userId, 'buy_property', 1, result.ownedCount);
      console.log(
        `[GRANT] Piscina de Blancaazul assigned to Andrea (${target.nickname}, id=${target.userId})`,
      );
    }
  } catch (err) {
    console.error('[GRANT] Error assigning Piscina de Blancaazul to Andrea:', err);
  }
}

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client which attempts an HMR WebSocket connection even when hmr/ws are false.
    // Serve Vite's transformed client with the unconditional transport.connect call removed.
    app.use(async (req, res, next) => {
      if (req.path !== '/@vite/client') return next();
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed) return next();
        const patched = transformed.code
          .replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
            '/* vite hmr websocket disabled */',
          )
          .replace(
            /else throw new SendBeforeConnectError\("send was called before connect"\);/g,
            'else return;',
          )
          .replace(
            /else throw new SendBeforeConnectError\("invoke was called before connect"\);/g,
            'else return;',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'Ruta de API no encontrada.' });
    });
    const distPath = path.resolve(import.meta.dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'registerSW.js' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  if (process.env['SQL_HOST']) {
    await ensureSeedData();
    await reconcileOwnedPropertiesByActualSpend();
    await rebalanceAuriTo170Once();
    await rebalanceAuriTo360Once();
    await rebalanceAuriTo360V2Once();
    await refundLastPropertyForAuriOnce();
    await ensureSeaTables();
  }

  // Server-authoritative shared Ocean Shark loop across every multiplayer room
  const SHARK_TICK_MS = 100;
  setInterval(() => {
    if (liveClients.size === 0) return;
    const now = Date.now();
    const dt = SHARK_TICK_MS / 1000;

    const clientsByRoom = new Map<string, WsClient[]>();
    for (const c of liveClients.values()) {
      if (c.ws.readyState !== WebSocket.OPEN) continue;
      const list = clientsByRoom.get(c.player.roomCode) ?? [];
      list.push(c);
      clientsByRoom.set(c.player.roomCode, list);
    }

    for (const [roomCode, clients] of clientsByRoom.entries()) {
      const shark = getOrInitRoomShark(roomCode);
      if (shark.cooldownSec > 0) {
        shark.cooldownSec = Math.max(0, shark.cooldownSec - dt);
      }

      let bestSwimmer: WsClient | null = null;
      let bestDist = Infinity;
      let anyNearOcean = false;

      for (const c of clients) {
        if (c.player.posX < 380) anyNearOcean = true;
        if (now < (c.deadUntil ?? 0)) continue;
        if (c.player.carId != null) continue;
        if (c.player.vesselSlug && getSeaVesselDef(c.player.vesselSlug).sharkImmune) continue;
        if (!isPointInOceanWater(c.player.posX, c.player.posY)) continue;
        const d = Math.hypot(c.player.posX - shark.x, c.player.posY - shark.y);
        if (d < bestDist) {
          bestDist = d;
          bestSwimmer = c;
        }
      }

      if (bestSwimmer) {
        const dxS = bestSwimmer.player.posX - shark.x;
        const dyS = bestSwimmer.player.posY - shark.y;
        const distS = Math.hypot(dxS, dyS) || 1;
        const chaseSpeed = shark.cooldownSec > 0 ? 118 : 162;
        let dirX = dxS / distS;
        let dirY = dyS / distS;

        if (shark.cooldownSec > 0) {
          const perpX = -dyS / distS;
          const perpY = dxS / distS;
          const radialPull = distS > 52 ? 0.45 : distS < 28 ? -0.35 : 0.1;
          dirX = perpX * 0.85 + (dxS / distS) * radialPull;
          dirY = perpY * 0.85 + (dyS / distS) * radialPull;
          const dm = Math.hypot(dirX, dirY) || 1;
          dirX /= dm;
          dirY /= dm;
        }

        const candY = Math.max(
          WORLD_MIN_Y + 60,
          Math.min(WORLD_MAX_Y - 60, shark.y + dirY * chaseSpeed * dt),
        );
        const candX = Math.max(getWestOceanShoreX(candY) + 16, shark.x + dirX * chaseSpeed * dt);
        shark.x = Math.min(getOceanShoreX(candY) - 16, candX);
        shark.y = candY;
        shark.yaw = Math.atan2(dirX, dirY);
        shark.chasing = true;
        shark.targetUid = bestSwimmer.player.uid;

        if (distS < 22 && shark.cooldownSec <= 0) {
          shark.cooldownSec = 2.6;
          const biteDmg = 50;
          const nextHp = Math.max(0, (bestSwimmer.player.hp ?? 100) - biteDmg);
          bestSwimmer.player.hp = nextHp;

          broadcastToRoom(roomCode, {
            type: 'shark:bite',
            targetUid: bestSwimmer.player.uid,
            damage: biteDmg,
            hp: nextHp,
            x: Math.round(shark.x * 10) / 10,
            y: Math.round(shark.y * 10) / 10,
          });

          if (nextHp <= 0) {
            bestSwimmer.deadUntil = now + 2000;
            bestSwimmer.player.hp = 100;
            bestSwimmer.player.posX = 930;
            bestSwimmer.player.posY = 620;
            bestSwimmer.player.carId = null;
            bestSwimmer.player.carColor = null;
            bestSwimmer.player.carName = null;
            bestSwimmer.player.vesselSlug = null;
            bestSwimmer.player.vesselHeading = 0;

            broadcastToRoom(roomCode, {
              type: 'combat:killed',
              victimUid: bestSwimmer.player.uid,
              victimName: bestSwimmer.player.nickname,
              killerUid: 'shark',
              killerName: 'Tiburón de Alcalá',
              weaponType: 'shark',
              rewardGzc: 0,
            });
          }
        }
      } else {
        shark.patrolPhase += dt * 0.32;
        const targetPx = SHARK_HOME_POS.x + Math.cos(shark.patrolPhase) * 95;
        const targetPy = SHARK_HOME_POS.y + Math.sin(shark.patrolPhase * 0.7) * 290;
        const dxP = targetPx - shark.x;
        const dyP = targetPy - shark.y;
        const distP = Math.hypot(dxP, dyP) || 1;
        const stepP = Math.min(distP, 68 * dt);
        const nxP = dxP / distP;
        const nyP = dyP / distP;
        const nextSharkY = shark.y + nyP * stepP;
        shark.x = Math.max(
          getWestOceanShoreX(nextSharkY) + 22,
          Math.min(getOceanShoreX(nextSharkY) - 22, shark.x + nxP * stepP),
        );
        shark.y = nextSharkY;
        shark.yaw = Math.atan2(nxP, nyP);
        shark.chasing = false;
        shark.targetUid = null;
      }

      const broadcastInterval = shark.chasing || anyNearOcean ? 95 : 420;
      if (now - shark.lastBroadcastAt >= broadcastInterval) {
        shark.lastBroadcastAt = now;
        broadcastToRoom(roomCode, {
          type: 'shark:state',
          shark: toSharkPayload(shark),
        });
      }
    }
  }, SHARK_TICK_MS);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ALCALÁ: EL PODER DEL PUEBLO listening on http://0.0.0.0:${PORT}`);
    if (process.env['SQL_HOST']) {
      void (async () => {
        await loadWorldTimeControlFromDb();
        await loadWorldWeatherControlFromDb();
        await runMercedesTombolaRollbackOnce();
        await runGrantAndreaPiscinaOnce();
      })();
    }
  });
}

void startServer();
