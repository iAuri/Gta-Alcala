import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  isAdmin: boolean('is_admin').notNull().default(false),
  isSuspended: boolean('is_suspended').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const clans = pgTable('clans', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  specialty: text('specialty').notNull(),
  color: text('color').notNull(),
  secondaryColor: text('secondary_color').notNull(),
  shieldIcon: text('shield_icon').notNull(),
  bonusType: text('bonus_type').notNull(),
  bonusPct: integer('bonus_pct').notNull().default(10),
  level: integer('level').notNull().default(1),
  xp: integer('xp').notNull().default(0),
  resistance: integer('resistance').notNull().default(200),
  maxResistance: integer('max_resistance').notNull().default(200),
  isRecovering: boolean('is_recovering').notNull().default(false),
  recoverUntil: timestamp('recover_until'),
  leaderUserId: integer('leader_user_id').references(() => users.id),
  winsCount: integer('wins_count').notNull().default(0),
  lossesCount: integer('losses_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  username: text('username').notNull(),
  nickname: text('nickname').notNull(),
  avatarStyle: text('avatar_style').notNull().default('vecino'),
  shirtColor: text('shirt_color').notNull().default('#C2522C'),
  hatStyle: text('hat_style').notNull().default('ninguno'),
  accessory: text('accessory').notNull().default('ninguno'),
  favoriteColor: text('favorite_color').notNull().default('#C2522C'),
  clanId: integer('clan_id').references(() => clans.id),
  level: integer('level').notNull().default(1),
  xp: integer('xp').notNull().default(0),
  prestige: integer('prestige').notNull().default(0),
  title: text('title').notNull().default('Forastero'),
  posX: integer('pos_x').notNull().default(930),
  posY: integer('pos_y').notNull().default(620),
  roomCode: text('room_code').notNull().default('global'),
  totalBetsWon: integer('total_bets_won').notNull().default(0),
  totalBetsPlayed: integer('total_bets_played').notNull().default(0),
  tournamentsWon: integer('tournaments_won').notNull().default(0),
  propertiesBoughtCount: integer('properties_bought_count').notNull().default(0),
  visitedZones: text('visited_zones').notNull().default('["alameda"]'),
  onboardingDone: boolean('onboarding_done').notNull().default(false),
  ammo: integer('ammo').notNull().default(75),
  safehousePropertyId: integer('safehouse_property_id'),
  pollenGrams: integer('pollen_grams').notNull().default(0),
  lastDailyClaimAt: timestamp('last_daily_claim_at'),
  lastWalkRewardAt: timestamp('last_walk_reward_at'),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wallets = pgTable('wallets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  balance: bigint('balance', { mode: 'number' }).notNull().default(1000),
  vaultBalance: bigint('vault_balance', { mode: 'number' }).notNull().default(0),
  lastIncomeCollectedAt: timestamp('last_income_collected_at').defaultNow().notNull(),
  incomeCapHours: integer('income_cap_hours').notNull().default(24),
  incomeMultiplierPct: integer('income_multiplier_pct').notNull().default(100),
  missionBonusPct: integer('mission_bonus_pct').notNull().default(0),
  totalEarned: bigint('total_earned', { mode: 'number' }).notNull().default(1000),
  totalSpent: bigint('total_spent', { mode: 'number' }).notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  type: text('type').notNull(),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  balanceAfter: bigint('balance_after', { mode: 'number' }).notNull(),
  description: text('description').notNull(),
  refId: text('ref_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const properties = pgTable('properties', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  zone: text('zone').notNull(),
  description: text('description').notNull(),
  humorTag: text('humor_tag').notNull(),
  category: text('category').notNull(),
  basePrice: bigint('base_price', { mode: 'number' }).notNull(),
  baseIncomePerHour: integer('base_income_per_hour').notNull(),
  prestigeReward: integer('prestige_reward').notNull().default(25),
  unlockLevel: integer('unlock_level').notNull().default(1),
  mapX: integer('map_x').notNull(),
  mapY: integer('map_y').notNull(),
  width: integer('width').notNull().default(90),
  height: integer('height').notNull().default(70),
  imageKey: text('image_key').notNull().default('alameda'),
  ownerUserId: integer('owner_user_id').references(() => users.id),
  level: integer('level').notNull().default(1),
  totalInvested: bigint('total_invested', { mode: 'number' }).notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const passiveItems = pgTable('passive_items', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  humorTag: text('humor_tag').notNull(),
  category: text('category').notNull(),
  price: integer('price').notNull(),
  incomePerHour: integer('income_per_hour').notNull(),
  maxOwned: integer('max_owned').notNull().default(3),
  prestigeBonus: integer('prestige_bonus').notNull().default(5),
  iconName: text('icon_name').notNull(),
  unlockLevel: integer('unlock_level').notNull().default(1),
});

export const playerPassiveItems = pgTable(
  'player_passive_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    itemId: integer('item_id')
      .references(() => passiveItems.id)
      .notNull(),
    quantity: integer('quantity').notNull().default(1),
    purchasedAt: timestamp('purchased_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_passive_items_user_item_idx').on(table.userId, table.itemId)],
);

export const shopItems = pgTable('shop_items', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(),
  price: integer('price').notNull(),
  effectType: text('effect_type').notNull(),
  effectValue: text('effect_value').notNull(),
  iconName: text('icon_name').notNull(),
  clanSlug: text('clan_slug'),
  color: text('color'),
});

export const inventory = pgTable(
  'inventory',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    shopItemId: integer('shop_item_id')
      .references(() => shopItems.id)
      .notNull(),
    equipped: boolean('equipped').notNull().default(false),
    purchasedAt: timestamp('purchased_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('inventory_user_item_idx').on(table.userId, table.shopItemId)],
);

export const clanBattles = pgTable('clan_battles', {
  id: serial('id').primaryKey(),
  attackerClanId: integer('attacker_clan_id')
    .references(() => clans.id)
    .notNull(),
  defenderClanId: integer('defender_clan_id')
    .references(() => clans.id)
    .notNull(),
  initiatedByUserId: integer('initiated_by_user_id')
    .references(() => users.id)
    .notNull(),
  zoneName: text('zone_name').notNull(),
  challengeType: text('challenge_type').notNull(),
  damage: integer('damage').notNull(),
  attackerWon: boolean('attacker_won').notNull(),
  summary: text('summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gameHistory = pgTable('game_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  gameType: text('game_type').notNull(),
  betAmount: bigint('bet_amount', { mode: 'number' }).notNull(),
  choice: text('choice').notNull(),
  resultText: text('result_text').notNull(),
  multiplierPct: integer('multiplier_pct').notNull(),
  payout: bigint('payout', { mode: 'number' }).notNull(),
  won: boolean('won').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const missions = pgTable('missions', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  period: text('period').notNull(),
  metric: text('metric').notNull(),
  target: integer('target').notNull(),
  rewardGzc: integer('reward_gzc').notNull(),
  rewardPrestige: integer('reward_prestige').notNull(),
  rewardTitle: text('reward_title'),
  active: boolean('active').notNull().default(true),
});

export const missionProgress = pgTable(
  'mission_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    missionId: integer('mission_id')
      .references(() => missions.id)
      .notNull(),
    progress: integer('progress').notNull().default(0),
    completed: boolean('completed').notNull().default(false),
    claimed: boolean('claimed').notNull().default(false),
    resetDate: text('reset_date').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('mission_progress_user_mission_idx').on(table.userId, table.missionId)],
);

export const events = pgTable('events', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  humorQuote: text('humor_quote').notNull(),
  zone: text('zone').notNull(),
  bonusType: text('bonus_type').notNull(),
  bonusPct: integer('bonus_pct').notNull().default(15),
  startsAt: timestamp('starts_at').notNull(),
  endsAt: timestamp('ends_at').notNull(),
  active: boolean('active').notNull().default(true),
});

export const predictions = pgTable('predictions', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  optionsJson: text('options_json').notNull(),
  status: text('status').notNull().default('open'),
  winningOption: text('winning_option'),
  multiplierPct: integer('multiplier_pct').notNull().default(250),
  closesAt: timestamp('closes_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const predictionBets = pgTable('prediction_bets', {
  id: serial('id').primaryKey(),
  predictionId: integer('prediction_id')
    .references(() => predictions.id)
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  option: text('option').notNull(),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  settled: boolean('settled').notNull().default(false),
  payout: bigint('payout', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const privateRooms = pgTable('private_rooms', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  hostUserId: integer('host_user_id')
    .references(() => users.id)
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  roomCode: text('room_code').notNull().default('global'),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  senderName: text('sender_name').notNull(),
  clanSlug: text('clan_slug'),
  clanColor: text('clan_color'),
  body: text('body').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gameConfig = pgTable('game_config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const playerChests = pgTable(
  'player_chests',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    slotIndex: integer('slot_index').notNull(),
    mapX: integer('map_x').notNull(),
    mapY: integer('map_y').notNull(),
    zone: text('zone').notNull(),
    lastReward: integer('last_reward'),
    lastRarity: text('last_rarity'),
    openedAt: timestamp('opened_at'),
    respawnAt: timestamp('respawn_at'),
  },
  (table) => [uniqueIndex('player_chests_user_slot_idx').on(table.userId, table.slotIndex)],
);

export const playerClanChest = pgTable('player_clan_chest', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  mapX: integer('map_x').notNull(),
  mapY: integer('map_y').notNull(),
  zone: text('zone').notNull(),
  lastItemSlug: text('last_item_slug'),
  openedAt: timestamp('opened_at'),
  respawnAt: timestamp('respawn_at'),
});

export const playerClanCosmetics = pgTable(
  'player_clan_cosmetics',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    itemSlug: text('item_slug').notNull(),
    quantity: integer('quantity').notNull().default(1),
    obtainedAt: timestamp('obtained_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_clan_cosmetics_user_slug_idx').on(table.userId, table.itemSlug)],
);

export const platformerProgress = pgTable(
  'platformer_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    levelId: integer('level_id').notNull(),
    bestCoins: integer('best_coins').notNull().default(0),
    timesCompleted: integer('times_completed').notNull().default(0),
    firstCompletedAt: timestamp('first_completed_at'),
    lastRewardAt: timestamp('last_reward_at'),
  },
  (table) => [uniqueIndex('platformer_progress_user_level_idx').on(table.userId, table.levelId)],
);

export const churchDonations = pgTable('church_donations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  totalDonated: bigint('total_donated', { mode: 'number' }).notNull().default(0),
  donationsCount: integer('donations_count').notNull().default(0),
  lastDonatedAt: timestamp('last_donated_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Completely independent donations table for Catedral de Jerez (does not share state with Alcalá churches)
export const jerezChurchDonations = pgTable('jerez_church_donations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  totalDonated: bigint('total_donated', { mode: 'number' }).notNull().default(0),
  donationsCount: integer('donations_count').notNull().default(0),
  lastDonatedAt: timestamp('last_donated_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const playerClanMemberships = pgTable('player_clan_memberships', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  clanId: integer('clan_id')
    .references(() => clans.id)
    .notNull(),
  joinedInvestedBaseline: bigint('joined_invested_baseline', { mode: 'number' }).notNull().default(0),
  totalContributed: bigint('total_contributed', { mode: 'number' }).notNull().default(0),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
});

export const playerFish = pgTable(
  'player_fish',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    speciesSlug: text('species_slug').notNull(),
    quantity: integer('quantity').notNull().default(1),
    bestWeightGrams: integer('best_weight_grams').notNull().default(0),
    totalValueGzc: bigint('total_value_gzc', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_fish_user_species_idx').on(table.userId, table.speciesSlug)],
);

export const playerHunt = pgTable(
  'player_hunt',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    speciesSlug: text('species_slug').notNull(),
    quantity: integer('quantity').notNull().default(1),
    bestWeightGrams: integer('best_weight_grams').notNull().default(0),
    totalValueGzc: bigint('total_value_gzc', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_hunt_user_species_idx').on(table.userId, table.speciesSlug)],
);

export const playerFishingGear = pgTable('player_fishing_gear', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  equippedRodSlug: text('equipped_rod_slug').notNull().default('cana-bambu'),
  equippedHookSlug: text('equipped_hook_slug').notNull().default('anzuelo-hierro'),
  castsSinceLegendary: integer('casts_since_legendary').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const playerFishingRods = pgTable(
  'player_fishing_rods',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    rodSlug: text('rod_slug').notNull(),
    usesLeft: integer('uses_left').notNull().default(0),
    maxDurability: integer('max_durability').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_fishing_rods_user_slug_idx').on(table.userId, table.rodSlug)],
);

export const playerFishingHooks = pgTable(
  'player_fishing_hooks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    hookSlug: text('hook_slug').notNull(),
    quantity: integer('quantity').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_fishing_hooks_user_slug_idx').on(table.userId, table.hookSlug)],
);

export const playerHuntingGear = pgTable('player_hunting_gear', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  equippedShotgunSlug: text('equipped_shotgun_slug').notNull().default('escopeta-basica'),
  ammo: integer('ammo').notNull().default(6),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const playerHuntingShotguns = pgTable(
  'player_hunting_shotguns',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    shotgunSlug: text('shotgun_slug').notNull(),
    usesLeft: integer('uses_left').notNull().default(14),
    maxDurability: integer('max_durability').notNull().default(14),
    ownedAt: timestamp('owned_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('player_hunting_shotguns_user_slug_idx').on(table.userId, table.shotgunSlug),
  ],
);

export const playerGrowPots = pgTable(
  'player_grow_pots',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    slotIndex: integer('slot_index').notNull(),
    stage: text('stage').notNull().default('empty'),
    plantedAt: timestamp('planted_at'),
    wateredAt: timestamp('watered_at'),
    lastComputedAt: timestamp('last_computed_at'),
    progressMs: integer('progress_ms').notNull().default(0),
    waterLevelPct: integer('water_level_pct').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_grow_pots_user_slot_idx').on(table.userId, table.slotIndex)],
);

export const playerCars = pgTable(
  'player_cars',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    modelSlug: text('model_slug').notNull(),
    paintColor: text('paint_color').notNull(),
    wheelStyle: text('wheel_style').notNull().default('steel'),
    rimColor: text('rim_color').notNull().default('#D6D3D1'),
    spoilerLevel: integer('spoiler_level').notNull().default(0),
    neonColor: text('neon_color'),
    tintLevel: integer('tint_level').notNull().default(0),
    engineLevel: integer('engine_level').notNull().default(1),
    suspensionLevel: integer('suspension_level').notNull().default(1),
    exhaustLevel: integer('exhaust_level').notNull().default(1),
    conditionPct: integer('condition_pct').notNull().default(100),
    fuelPct: integer('fuel_pct').notNull().default(100),
    isActive: boolean('is_active').notNull().default(true),
    purchasedAt: timestamp('purchased_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_cars_user_model_idx').on(table.userId, table.modelSlug)],
);

export const highwayRecords = pgTable(
  'highway_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    bestDistanceMeters: integer('best_distance_meters').notNull().default(0),
    bestTopSpeedKmh: integer('best_top_speed_kmh').notNull().default(0),
    carModelSlug: text('car_model_slug').notNull(),
    carPaintColor: text('car_paint_color').notNull(),
    totalRuns: integer('total_runs').notNull().default(0),
    totalDodged: integer('total_dodged').notNull().default(0),
    bestAt: timestamp('best_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('highway_records_user_idx').on(table.userId)],
);

export const mineMinedBlocks = pgTable(
  'mine_mined_blocks',
  {
    id: serial('id').primaryKey(),
    dayKey: text('day_key').notNull(),
    x: integer('x').notNull(),
    y: integer('y').notNull(),
    z: integer('z').notNull(),
    oreType: text('ore_type').notNull(),
    minedByUserId: integer('mined_by_user_id').references(() => users.id),
    minedAt: timestamp('mined_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('mine_blocks_day_xyz_idx').on(table.dayKey, table.x, table.y, table.z)],
);

export const playerMiningState = pgTable('player_mining_state', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  equippedPickaxe: text('equipped_pickaxe').notNull().default('madera'),
  ownedPickaxesJson: text('owned_pickaxes_json').notNull().default('["madera"]'),
  pickaxeUsesJson: text('pickaxe_uses_json').notNull().default('{}'),
  oresJson: text('ores_json').notNull().default('{}'),
  totalBlocksMined: integer('total_blocks_mined').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const playerSeaVessels = pgTable(
  'player_sea_vessels',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    modelSlug: text('model_slug').notNull(),
    paintColor: text('paint_color').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    purchasedAt: timestamp('purchased_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_sea_vessels_user_model_idx').on(table.userId, table.modelSlug)],
);

export const seaVoyageRecords = pgTable(
  'sea_voyage_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    bestScore: integer('best_score').notNull().default(0),
    bestDistanceMeters: integer('best_distance_meters').notNull().default(0),
    totalVoyages: integer('total_voyages').notNull().default(0),
    vesselSlug: text('vessel_slug').notNull().default('tabla-surf'),
    bestAt: timestamp('best_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('sea_voyage_records_user_idx').on(table.userId)],
);

export const livestockFarms = pgTable('livestock_farms', {
  id: serial('id').primaryKey(),
  propertyId: integer('property_id')
    .references(() => properties.id)
    .notNull()
    .unique(),
  ownerUserId: integer('owner_user_id').references(() => users.id),
  stateJson: text('state_json').notNull(),
  totalRevenueGzc: integer('total_revenue_gzc').notNull().default(0),
  totalExpensesGzc: integer('total_expenses_gzc').notNull().default(0),
  lastTickAt: timestamp('last_tick_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Independent save state for El Bosque Perdido (separate from GTA-Alcalá inventory)
export const lostForestSaves = pgTable('lost_forest_saves', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  stateJson: text('state_json').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Persistent save state for Centro Comercial Área Sur (Jerez)
export const areaSurSaves = pgTable('area_sur_saves', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  stateJson: text('state_json').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Admin player activity timeline logs
export const playerActivityLogs = pgTable(
  'player_activity_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').notNull(),
    nickname: text('nickname').notNull(),
    eventType: text('event_type').notNull(),
    label: text('label').notNull(),
    amountGzc: bigint('amount_gzc', { mode: 'number' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_player_activity_logs_created_at').on(table.createdAt),
    index('idx_player_activity_logs_user_created').on(table.userId, table.createdAt),
  ],
);
