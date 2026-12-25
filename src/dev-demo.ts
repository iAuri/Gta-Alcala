import crypto from 'node:crypto';
import express from 'express';
import {
  CHEST_COUNT,
  CHEST_RESPAWN_HOURS,
  CHURCH_DAILY_CAP,
  CHURCH_DONATION_MAX_SINGLE,
  CHURCH_DONATION_MIN,
  CHURCH_DONATION_STEP,
  CHURCH_RANK_MIN_DONATION,
  DEFAULT_GAME_CONFIG,
  FAIRGROUND_COOLDOWN_SECONDS,
  FAIRGROUND_DAILY_CAP,
  FAIRGROUND_MIN_SECONDS,
  FAIRGROUND_RIDES,
  FISH_SPECIES_BY_SLUG,
  HOURLY_CHEST_RESPAWN_HOURS,
  HUMOR_QUOTES,
  HUNT_SPECIES_BY_SLUG,
  SEED_CLANS,
  SEED_EVENTS,
  SEED_MISSIONS,
  SEED_PASSIVE_ITEMS,
  SEED_PREDICTIONS,
  SEED_PROPERTIES,
  SEED_SHOP_ITEMS,
  computeChurchBasePerHour,
  computeChurchRankBonusPerHour,
  computeLevelFromXp,
  computeTitleFromPrestige,
  getChurchRankTitle,
  getPropertyMaxLevel,
  isHourlyChestSlot,
  propertyIncomeAtLevel,
  propertyUpgradeCost,
  rollRandomHuntCatch,
} from './shared/constants.ts';
import { PLATFORMER_LEVELS, getPlatformerLevel } from './shared/platformer.ts';
import {
  pickRandomChestSpot,
  resolveSalonGame,
  rollChestLoot,
  rollClanCosmetic,
  rollRandomFishCatch,
} from './db/service.ts';
import type {
  BootstrapResponse,
  ChatMessage,
  ChestInfo,
  ClanBattleEntry,
  ClanChestInfo,
  ClanInfo,
  GameEventInfo,
  GameHistoryEntry,
  MissionInfo,
  OnlinePlayer,
  PassiveItemInfo,
  PlatformerLevelProgressInfo,
  PlayerClanCosmeticInfo,
  PlayerFishEntry,
  PlayerHuntEntry,
  PlayerProfile,
  PredictionInfo,
  PropertyInfo,
  ShopItemInfo,
  TransactionEntry,
  WalletInfo,
} from './shared/types.ts';

export const DEMO_UID = 'demo-local-user';
export const DEMO_TOKEN = 'demo-local-token';

export const isDevDemoMode =
  !process.env['SQL_HOST'] && process.env['NODE_ENV'] !== 'production';

interface DemoState {
  profile: PlayerProfile;
  balance: number;
  totalEarned: number;
  totalSpent: number;
  lastIncomeCollectedAt: string;
  incomeCapHours: number;
  incomeMultiplierPct: number;
  missionBonusPct: number;
  churchTotalDonated: number;
  churchDonationsCount: number;
  churchDonatedToday: number;
  fairgroundEarnedToday: number;
  fairgroundLastClaimAt: number;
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
  huntInventory: PlayerHuntEntry[];
  platformerProgress: PlatformerLevelProgressInfo[];
  transactions: TransactionEntry[];
  gameHistory: GameHistoryEntry[];
  predictions: PredictionInfo[];
  battles: ClanBattleEntry[];
  messages: ChatMessage[];
  nextId: number;
  fishingSessions: Map<string, { speciesSlug: string; weightGrams: number; valueGzc: number }>;
  huntingSessions: Map<string, { speciesSlug: string; weightGrams: number; valueGzc: number }>;
}

function createInitialDemoState(): DemoState {
  const nowIso = new Date().toISOString();
  const usedCoords = new Set<string>();

  const clans: ClanInfo[] = SEED_CLANS.map((c, idx) => ({
    id: idx + 1,
    slug: c.slug,
    name: c.name,
    description: c.description,
    specialty: c.specialty,
    color: c.color,
    secondaryColor: c.secondaryColor,
    shieldIcon: c.shieldIcon,
    bonusType: c.bonusType,
    bonusPct: c.bonusPct,
    level: 1,
    xp: 0,
    resistance: c.resistance,
    maxResistance: c.maxResistance,
    isRecovering: false,
    recoverUntil: null,
    winsCount: 0,
    lossesCount: 0,
    memberCount: 1,
    territoriesCount: 0,
  }));

  const properties: PropertyInfo[] = SEED_PROPERTIES.map((p, idx) => ({
    id: idx + 1,
    slug: p.slug,
    name: p.name,
    zone: p.zone,
    description: p.description,
    humorTag: p.humorTag,
    category: p.category,
    basePrice: p.basePrice,
    effectivePrice: p.basePrice,
    baseIncomePerHour: p.baseIncomePerHour,
    currentIncomePerHour: p.baseIncomePerHour,
    upgradeCost: propertyUpgradeCost(p.basePrice, 1),
    prestigeReward: p.prestigeReward,
    unlockLevel: p.unlockLevel,
    mapX: p.mapX,
    mapY: p.mapY,
    width: p.width,
    height: p.height,
    imageKey: p.imageKey,
    ownerUserId: null,
    ownerName: null,
    ownerClanSlug: null,
    ownerClanColor: null,
    level: 1,
    totalInvested: 0,
  }));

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
      lastDailyClaimAt: null,
    },
    balance: 25000,
    totalEarned: 25000,
    totalSpent: 0,
    lastIncomeCollectedAt: new Date(Date.now() - 3600_000).toISOString(),
    incomeCapHours: 24,
    incomeMultiplierPct: 0,
    missionBonusPct: 0,
    churchTotalDonated: 0,
    churchDonationsCount: 0,
    churchDonatedToday: 0,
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
    huntInventory: [],
    platformerProgress,
    transactions: [
      {
        id: 1,
        type: 'starter',
        amount: 25000,
        balanceAfter: 25000,
        description: 'Saldo inicial del modo demo local (no afecta al servidor real)',
        createdAt: nowIso,
      },
    ],
    gameHistory: [],
    predictions,
    battles: [],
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
    roomCode: demoState.profile.roomCode,
  };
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

function addXp(xp: number, prestige: number) {
  demoState.profile.xp += Math.max(0, xp);
  demoState.profile.prestige += Math.max(0, prestige);
  demoState.profile.level = computeLevelFromXp(demoState.profile.xp);
  demoState.profile.title = computeTitleFromPrestige(demoState.profile.prestige);
}

function bumpMission(metric: string, delta: number, absoluteValue?: number) {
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
  const passiveItemsIncomePerHour = demoState.passiveItems.reduce(
    (sum, item) => sum + item.incomePerHour * item.ownedQty,
    0,
  );
  const clanCosmeticsIncomePerHour = demoState.clanCosmetics.reduce(
    (sum, c) => sum + c.incomePerHour * c.quantity,
    0,
  );
  const churchRank = demoState.churchTotalDonated >= CHURCH_RANK_MIN_DONATION ? 1 : null;
  const churchIncomePerHour =
    computeChurchBasePerHour(demoState.churchTotalDonated) +
    computeChurchRankBonusPerHour(churchRank, demoState.churchTotalDonated);
  const clanIncomeBonusPct = userClan?.bonusType === 'income' ? userClan.bonusPct : 0;
  const baseTotal =
    propertiesIncomePerHour +
    passiveItemsIncomePerHour +
    clanCosmeticsIncomePerHour +
    churchIncomePerHour;
  const effectiveTotalIncomePerHour = Math.round(
    baseTotal * (1 + (demoState.incomeMultiplierPct + clanIncomeBonusPct) / 100),
  );
  const elapsedHours = Math.min(
    demoState.incomeCapHours,
    Math.max(0, (Date.now() - new Date(demoState.lastIncomeCollectedAt).getTime()) / 3600_000),
  );
  return {
    balance: demoState.balance,
    lastIncomeCollectedAt: demoState.lastIncomeCollectedAt,
    incomeCapHours: demoState.incomeCapHours,
    incomeMultiplierPct: demoState.incomeMultiplierPct,
    missionBonusPct: demoState.missionBonusPct,
    totalEarned: demoState.totalEarned,
    totalSpent: demoState.totalSpent,
    propertiesIncomePerHour,
    passiveItemsIncomePerHour,
    clanCosmeticsIncomePerHour,
    churchIncomePerHour,
    churchTotalDonated: demoState.churchTotalDonated,
    churchRank,
    clanIncomeBonusPct,
    effectiveTotalIncomePerHour,
    pendingIncome: Math.floor(effectiveTotalIncomePerHour * elapsedHours),
    elapsedHours,
  };
}

function buildBootstrap(): BootstrapResponse {
  const clan = demoState.clans.find((c) => c.id === demoState.profile.clanId) ?? null;
  const now = Date.now();
  const chests = demoState.chests.map((c) => ({
    ...c,
    available: !c.respawnAt || new Date(c.respawnAt).getTime() <= now,
  }));
  const clanChest = {
    ...demoState.clanChest,
    available: !demoState.clanChest.respawnAt || new Date(demoState.clanChest.respawnAt).getTime() <= now,
  };
  const dailyAvailable =
    !demoState.profile.lastDailyClaimAt ||
    now - new Date(demoState.profile.lastDailyClaimAt).getTime() >= 20 * 3600_000;

  return {
    user: {
      id: 1,
      uid: DEMO_UID,
      email: 'demo@alcala.local',
      isAdmin: false,
      isSuspended: false,
    },
    profile: { ...demoState.profile },
    wallet: computeWallet(),
    clan,
    clans: demoState.clans.map((c) => ({ ...c })),
    properties: demoState.properties.map((p) => ({ ...p })),
    passiveItems: demoState.passiveItems.map((i) => ({ ...i })),
    shopItems: demoState.shopItems.map((s) => ({ ...s })),
    missions: demoState.missions.map((m) => ({ ...m })),
    events: demoState.events.map((e) => ({ ...e })),
    chests,
    clanChest,
    clanCosmetics: demoState.clanCosmetics.map((c) => ({ ...c })),
    fishInventory: demoState.fishInventory.map((f) => ({ ...f })),
    huntInventory: demoState.huntInventory.map((h) => ({ ...h })),
    platformerProgress: demoState.platformerProgress.map((p) => ({ ...p })),
    gameConfig: { ...DEFAULT_GAME_CONFIG },
    humorQuotes: HUMOR_QUOTES,
    dailyAvailable,
  };
}

export function createDevDemoRouter(): express.Router {
  const router = express.Router();

  router.post('/bootstrap', (_req, res) => {
    res.json(buildBootstrap());
  });

  router.patch('/profile', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (typeof body.username === 'string') demoState.profile.username = body.username.slice(0, 22);
    if (typeof body.nickname === 'string') demoState.profile.nickname = body.nickname.slice(0, 22);
    if (typeof body.avatarStyle === 'string') demoState.profile.avatarStyle = body.avatarStyle;
    if (typeof body.shirtColor === 'string') demoState.profile.shirtColor = body.shirtColor;
    if (typeof body.hatStyle === 'string') demoState.profile.hatStyle = body.hatStyle;
    if (typeof body.accessory === 'string') demoState.profile.accessory = body.accessory;
    if (typeof body.favoriteColor === 'string') demoState.profile.favoriteColor = body.favoriteColor;
    if (typeof body.onboardingDone === 'boolean') demoState.profile.onboardingDone = body.onboardingDone;
    if (typeof body.clanId === 'number') demoState.profile.clanId = body.clanId;
    res.json(buildBootstrap());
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
    const reward = DEFAULT_GAME_CONFIG.dailyRewardBase + demoState.profile.level * 25;
    demoState.balance += reward;
    demoState.totalEarned += reward;
    demoState.profile.lastDailyClaimAt = new Date().toISOString();
    recordTx('daily', reward, `Recompensa diaria demo (+${reward} GZC)`);
    addXp(30, 15);
    res.json({ reward, state: buildBootstrap() });
  });

  router.post('/wallet/walk-income', (req, res) => {
    const seconds = Math.max(1, Math.min(12, Math.floor(Number(req.body?.seconds) || 1)));
    demoState.balance += seconds;
    demoState.totalEarned += seconds;
    res.json({ earned: seconds, balance: demoState.balance });
  });

  router.post('/chests/:id/open', (req, res) => {
    const id = Number(req.params.id);
    const chest = demoState.chests.find((c) => c.id === id);
    if (!chest) {
      res.status(404).json({ error: 'Cofre no encontrado.' });
      return;
    }
    const tier = rollChestLoot();
    const usedCoords = new Set(demoState.chests.filter((c) => c.id !== id).map((c) => `${c.mapX},${c.mapY}`));
    const nextSpot = pickRandomChestSpot(usedCoords);
    chest.mapX = nextSpot.x;
    chest.mapY = nextSpot.y;
    chest.zone = nextSpot.zone;
    chest.lastReward = tier.amount;
    chest.lastRarity = tier.rarity;
    chest.respawnAt = new Date(
      Date.now() + (isHourlyChestSlot(chest.slotIndex) ? HOURLY_CHEST_RESPAWN_HOURS : CHEST_RESPAWN_HOURS) * 3600_000,
    ).toISOString();
    if (tier.amount > 0) {
      demoState.balance += tier.amount;
      demoState.totalEarned += tier.amount;
      recordTx('chest_reward', tier.amount, `Cofre demo (${tier.label}): +${tier.amount} GZC`);
    }
    addXp(12, 8);
    res.json({ reward: tier.amount, tier, respawnAt: chest.respawnAt, state: buildBootstrap() });
  });

  router.post('/clan-chest/open', (_req, res) => {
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
    demoState.clanChest.respawnAt = new Date(Date.now() + CHEST_RESPAWN_HOURS * 3600_000).toISOString();
    addXp(25, 18);
    res.json({ item, isDuplicate: Boolean(existing), respawnAt: demoState.clanChest.respawnAt, state: buildBootstrap() });
  });

  router.post('/properties/:id/buy', (req, res) => {
    const prop = demoState.properties.find((p) => p.id === Number(req.params.id));
    if (!prop) {
      res.status(404).json({ error: 'Propiedad no encontrada.' });
      return;
    }
    if (demoState.balance < prop.effectivePrice) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.balance -= prop.effectivePrice;
    demoState.totalSpent += prop.effectivePrice;
    prop.ownerUserId = 1;
    prop.ownerName = demoState.profile.nickname;
    const clan = demoState.clans.find((c) => c.id === demoState.profile.clanId);
    prop.ownerClanSlug = clan?.slug ?? null;
    prop.ownerClanColor = clan?.color ?? null;
    prop.totalInvested = prop.effectivePrice;
    demoState.profile.propertiesBoughtCount += 1;
    recordTx('property_buy', -prop.effectivePrice, `Compra demo de ${prop.name}`);
    addXp(40, prop.prestigeReward);
    bumpMission('buy_property', 1, demoState.profile.propertiesBoughtCount);
    res.json({ property: prop, state: buildBootstrap() });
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
    if (demoState.balance < prop.upgradeCost) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    const cost = prop.upgradeCost;
    demoState.balance -= cost;
    demoState.totalSpent += cost;
    prop.level += 1;
    prop.totalInvested += cost;
    prop.currentIncomePerHour = propertyIncomeAtLevel(prop.baseIncomePerHour, prop.level);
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
    if (demoState.balance < item.effectivePrice) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.balance -= item.effectivePrice;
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
    if (demoState.balance < item.price) {
      res.status(400).json({ error: 'No tienes suficientes GazulCoins.' });
      return;
    }
    demoState.balance -= item.price;
    demoState.totalSpent += item.price;
    if (item.effectType === 'ammo') {
      demoState.profile.ammo += Math.max(1, Number(item.effectValue) || 100);
    } else if (item.effectType !== 'clan_restore') {
      item.owned = true;
      item.equipped = true;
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
    if (item.effectType === 'hat') demoState.profile.hatStyle = item.effectValue;
    if (item.effectType === 'accessory') demoState.profile.accessory = item.effectValue;
    if (item.effectType === 'shirt') demoState.profile.shirtColor = item.effectValue;
    item.equipped = true;
    res.json({ state: buildBootstrap() });
  });

  router.post('/clans/:id/join', (req, res) => {
    const clan = demoState.clans.find((c) => c.id === Number(req.params.id));
    if (!clan) {
      res.status(404).json({ error: 'Clan no encontrado.' });
      return;
    }
    demoState.profile.clanId = clan.id;
    res.json({ clan, state: buildBootstrap() });
  });

  router.post('/clans/:id/challenge', (req, res) => {
    const defender = demoState.clans.find((c) => c.id === Number(req.params.id));
    const attacker = demoState.clans.find((c) => c.id === demoState.profile.clanId);
    if (!defender || !attacker) {
      res.status(400).json({ error: 'Únete a un clan primero.' });
      return;
    }
    const attackerWon = Math.random() >= 0.45;
    const damage = Math.floor(15 + Math.random() * 20);
    const battle: ClanBattleEntry = {
      id: demoState.nextId++,
      attackerClanName: attacker.name,
      attackerClanColor: attacker.color,
      defenderClanName: defender.name,
      defenderClanColor: defender.color,
      zoneName: 'Plaza Alta',
      challengeType: String(req.body?.challengeType ?? 'duelo'),
      damage,
      attackerWon,
      summary: attackerWon ? `Victoria demo de ${attacker.name}` : `${defender.name} defendió su plaza`,
      createdAt: new Date().toISOString(),
    };
    demoState.battles.unshift(battle);
    res.json({ battle, state: buildBootstrap() });
  });

  router.post('/clans/:id/recover', (_req, res) => {
    res.json({ state: buildBootstrap() });
  });

  router.get('/clans/battles', (_req, res) => {
    res.json({ battles: demoState.battles });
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
    const betAmount = Math.max(10, Math.min(5000, Math.floor(Number(req.body?.betAmount) || 50)));
    const choice = String(req.body?.choice ?? 'rojo');
    if (demoState.balance < betAmount) {
      res.status(400).json({ error: 'Saldo insuficiente para esa apuesta.' });
      return;
    }
    demoState.balance -= betAmount;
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
    res.json({ ...outcome, historyEntry: entry, state: buildBootstrap() });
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
    if (!pred || amount < 10 || demoState.balance < amount) {
      res.status(400).json({ error: 'Apuesta no válida.' });
      return;
    }
    demoState.balance -= amount;
    pred.myBets.push({ option, amount, settled: false, payout: 0 });
    res.json({ state: buildBootstrap() });
  });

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
    const bonusGzc = isFirstClear ? level.clearBonusFirst : level.clearBonusReplay;
    const totalEarned = coinsCollected + bonusGzc;
    if (entry) {
      entry.completed = true;
      entry.timesCompleted += 1;
      entry.bestCoins = Math.max(entry.bestCoins, coinsCollected);
    }
    const next = demoState.platformerProgress.find((p) => p.levelId === levelId + 1);
    if (next) next.unlocked = true;
    demoState.balance += totalEarned;
    demoState.totalEarned += totalEarned;
    addXp(level.xpReward, isFirstClear ? levelId * 10 : 3);
    res.json({
      levelId,
      isFirstClear,
      coinsCredited: coinsCollected,
      bonusGzc,
      totalEarned,
      bestCoins: entry?.bestCoins ?? coinsCollected,
      state: buildBootstrap(),
    });
  });

  router.post('/fishing/start', (_req, res) => {
    const roll = rollRandomFishCatch();
    const token = crypto.randomUUID();
    demoState.fishingSessions.set(token, {
      speciesSlug: roll.species.slug,
      weightGrams: roll.weightGrams,
      valueGzc: roll.valueGzc,
    });
    res.json({ token, species: roll.species, weightGrams: roll.weightGrams, valueGzc: roll.valueGzc });
  });

  router.post('/fishing/complete', (req, res) => {
    const token = String(req.body?.token ?? '');
    const session = demoState.fishingSessions.get(token);
    if (!session) {
      res.status(400).json({ error: 'Sesión de pesca caducada.' });
      return;
    }
    demoState.fishingSessions.delete(token);
    const caught = Boolean(req.body?.caught);
    if (caught) {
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
    }
    res.json({ caught, state: buildBootstrap() });
  });

  router.post('/fishing/sell', (req, res) => {
    const slug = typeof req.body?.speciesSlug === 'string' ? req.body.speciesSlug : null;
    let earned = 0;
    demoState.fishInventory = demoState.fishInventory.filter((f) => {
      if (!slug || f.speciesSlug === slug) {
        const fallback = FISH_SPECIES_BY_SLUG.get(f.speciesSlug)?.basePrice ?? 10;
        earned += f.totalValueGzc || f.quantity * fallback;
        return false;
      }
      return true;
    });
    demoState.balance += earned;
    demoState.totalEarned += earned;
    res.json({ earned, state: buildBootstrap() });
  });

  router.post('/hunting/start', (_req, res) => {
    const roll = rollRandomHuntCatch();
    const token = crypto.randomUUID();
    demoState.huntingSessions.set(token, {
      speciesSlug: roll.species.slug,
      weightGrams: roll.weightGrams,
      valueGzc: roll.valueGzc,
    });
    res.json({ token, species: roll.species, weightGrams: roll.weightGrams, valueGzc: roll.valueGzc });
  });

  router.post('/hunting/complete', (req, res) => {
    const token = String(req.body?.token ?? '');
    const session = demoState.huntingSessions.get(token);
    if (!session) {
      res.status(400).json({ error: 'Sesión de caza caducada.' });
      return;
    }
    demoState.huntingSessions.delete(token);
    const caught = Boolean(req.body?.caught);
    if (caught) {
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
    res.json({ caught, state: buildBootstrap() });
  });

  router.post('/hunting/miss', (req, res) => {
    const token = String(req.body?.token ?? '');
    demoState.huntingSessions.delete(token);
    res.json({ ok: true });
  });

  router.post('/hunting/sell', (req, res) => {
    const slug = typeof req.body?.speciesSlug === 'string' ? req.body.speciesSlug : null;
    let earned = 0;
    demoState.huntInventory = demoState.huntInventory.filter((h) => {
      if (!slug || h.speciesSlug === slug) {
        const fallback = HUNT_SPECIES_BY_SLUG.get(h.speciesSlug)?.basePrice ?? 15;
        earned += h.totalValueGzc || h.quantity * fallback;
        return false;
      }
      return true;
    });
    demoState.balance += earned;
    demoState.totalEarned += earned;
    res.json({ earned, state: buildBootstrap() });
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
    if (amount < CHURCH_DONATION_MIN || amount > CHURCH_DONATION_MAX_SINGLE || demoState.balance < amount) {
      res.status(400).json({ error: 'Cantidad de donativo no válida.' });
      return;
    }
    demoState.balance -= amount;
    demoState.totalSpent += amount;
    demoState.churchTotalDonated += amount;
    demoState.churchDonationsCount += 1;
    demoState.churchDonatedToday += amount;
    res.json({ state: buildBootstrap() });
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
    const entry = (value: number) => [
      {
        rank: 1,
        userId: 1,
        name: demoState.profile.nickname,
        clanSlug: clan?.slug ?? null,
        clanColor: clan?.color ?? null,
        title: demoState.profile.title,
        value,
        incomePerHour: wallet.effectiveTotalIncomePerHour,
      },
    ];
    res.json({
      rich: entry(demoState.balance),
      prestige: entry(demoState.profile.prestige),
      income: entry(wallet.effectiveTotalIncomePerHour),
      properties: entry(demoState.profile.propertiesBoughtCount),
      clans: demoState.clans.map((c, idx) => ({
        rank: idx + 1,
        id: c.id,
        name: c.name,
        color: c.color,
        winsCount: c.winsCount,
        level: c.level,
      })),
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

  router.use((_req, res) => {
    res.status(501).json({ error: 'Acción no simulada en el modo demo local.' });
  });

  return router;
}
