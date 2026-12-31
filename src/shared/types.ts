export interface PlayerProfile {
  id: number;
  userId: number;
  username: string;
  nickname: string;
  avatarStyle: string;
  shirtColor: string;
  hatStyle: string;
  accessory: string;
  favoriteColor: string;
  clanId: number | null;
  level: number;
  xp: number;
  prestige: number;
  title: string;
  posX: number;
  posY: number;
  roomCode: string;
  totalBetsWon: number;
  totalBetsPlayed: number;
  tournamentsWon: number;
  propertiesBoughtCount: number;
  visitedZones: string[];
  onboardingDone: boolean;
  ammo: number;
  safehousePropertyId: number | null;
  pollenGrams: number;
  lastDailyClaimAt: string | null;
}

export interface WalletInfo {
  balance: number;
  vaultBalance: number;
  lastIncomeCollectedAt: string;
  incomeCapHours: number;
  incomeMultiplierPct: number;
  missionBonusPct: number;
  totalEarned: number;
  totalSpent: number;
  propertiesIncomePerHour: number;
  passiveItemsIncomePerHour: number;
  clanCosmeticsIncomePerHour: number;
  clanPassiveIncomePerHour: number;
  churchIncomePerHour: number;
  churchTotalDonated: number;
  churchRank: number | null;
  clanIncomeBonusPct: number;
  effectiveTotalIncomePerHour: number;
  pendingIncome: number;
  elapsedHours: number;
}

export interface ClanDonorEntry {
  userId: number;
  name: string;
  totalDonated: number;
  rank: number;
  isCurrentMember: boolean;
}

export interface ClanMemberEntry {
  userId: number;
  name: string;
  title: string;
  level: number;
  totalContributed: number;
  joinedAt: string;
}

export interface ClanInfo {
  id: number;
  slug: string;
  name: string;
  description: string;
  specialty: string;
  color: string;
  secondaryColor: string;
  shieldIcon: string;
  bonusType: string;
  bonusPct: number;
  level: number;
  xp: number;
  investedGzc: number;
  memberIncomePerHour: number;
  investmentIncomePerHour: number;
  totalIncomePerHour: number;
  nextMilestoneRemainingGzc: number;
  resistance: number;
  maxResistance: number;
  isRecovering: boolean;
  recoverUntil: string | null;
  winsCount: number;
  lossesCount: number;
  memberCount: number;
  territoriesCount: number;
  topDonor?: ClanDonorEntry | null;
  donors?: ClanDonorEntry[];
  members?: ClanMemberEntry[];
}

export interface ClanMembershipInfo {
  clanId: number;
  joinedInvestedBaseline: number;
  eligibleInvestedGzc: number;
  personalMemberIncomePerHour: number;
  personalInvestmentIncomePerHour: number;
  personalTotalIncomePerHour: number;
  totalContributed: number;
  donatedToday: number;
  dailyCap: number;
  step: number;
  minDonation: number;
  maxSingleDonation: number;
  leaveFeeGzc?: number;
  joinedAt: string;
}

export interface PropertyInfo {
  id: number;
  slug: string;
  name: string;
  zone: string;
  description: string;
  humorTag: string;
  category: string;
  basePrice: number;
  effectivePrice: number;
  baseIncomePerHour: number;
  currentIncomePerHour: number;
  upgradeCost: number | null;
  prestigeReward: number;
  unlockLevel: number;
  mapX: number;
  mapY: number;
  width: number;
  height: number;
  imageKey: string;
  ownerUserId: number | null;
  ownerName: string | null;
  ownerClanSlug: string | null;
  ownerClanColor: string | null;
  level: number;
  totalInvested: number;
}

export interface PassiveItemInfo {
  id: number;
  slug: string;
  name: string;
  description: string;
  humorTag: string;
  category: string;
  price: number;
  effectivePrice: number;
  incomePerHour: number;
  maxOwned: number;
  ownedQty: number;
  prestigeBonus: number;
  iconName: string;
  unlockLevel: number;
}

export interface ChestInfo {
  id: number;
  slotIndex: number;
  mapX: number;
  mapY: number;
  zone: string;
  available: boolean;
  respawnAt: string | null;
  lastReward: number | null;
  lastRarity: string | null;
  kind?: 'daily' | 'hourly';
  respawnHours?: number;
}

export interface ClanChestInfo {
  id: number;
  mapX: number;
  mapY: number;
  zone: string;
  available: boolean;
  respawnAt: string | null;
  lastItemSlug: string | null;
}

export interface PlayerClanCosmeticInfo {
  slug: string;
  name: string;
  clanSlug: string;
  clanName: string;
  clanColor: string;
  rarity: string;
  rarityLabel: string;
  rarityColor: string;
  chanceLabel: string;
  incomePerHour: number;
  description: string;
  quantity: number;
}

export interface PlatformerLevelProgressInfo {
  levelId: number;
  unlocked: boolean;
  completed: boolean;
  bestCoins: number;
  timesCompleted: number;
  cooldownSec: number;
}

export interface PlatformerCoopRoomInfo {
  roomId: string;
  levelId: number;
  levelName: string;
  hostUid: string;
  hostName: string;
  hostShirtColor: string;
  hostHatStyle: string;
  guestUid: string | null;
  guestName: string | null;
  guestShirtColor: string | null;
  guestHatStyle: string | null;
  status: 'waiting' | 'playing';
  createdAt: number;
}

export interface PlatformerCoopPartnerState {
  px: number;
  py: number;
  vx: number;
  facing: 1 | -1;
  onGround: boolean;
  invulnTimer: number;
  hearts: number;
  dead: boolean;
}

export interface ShopItemInfo {
  id: number;
  slug: string;
  name: string;
  description: string;
  category: string;
  price: number;
  effectType: string;
  effectValue: string;
  iconName: string;
  clanSlug: string | null;
  color: string | null;
  owned: boolean;
  equipped: boolean;
}

export interface MissionInfo {
  id: number;
  slug: string;
  title: string;
  description: string;
  period: string;
  metric: string;
  target: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  rewardGzc: number;
  rewardPrestige: number;
  rewardTitle: string | null;
}

export interface GameEventInfo {
  id: number;
  slug: string;
  name: string;
  description: string;
  humorQuote: string;
  zone: string;
  bonusType: string;
  bonusPct: number;
  startsAt: string;
  endsAt: string;
  active: boolean;
}

export interface GameHistoryEntry {
  id: number;
  gameType: string;
  betAmount: number;
  choice: string;
  resultText: string;
  multiplierPct: number;
  payout: number;
  won: boolean;
  createdAt: string;
}

export interface PredictionInfo {
  id: number;
  title: string;
  options: string[];
  status: string;
  winningOption: string | null;
  multiplierPct: number;
  closesAt: string;
  myBets: { option: string; amount: number; settled: boolean; payout: number }[];
}

export interface ChatMessage {
  id: number;
  roomCode: string;
  userId: number;
  senderName: string;
  clanSlug: string | null;
  clanColor: string | null;
  body: string;
  createdAt: string;
}

export interface OnlinePlayer {
  uid: string;
  userId: number;
  username: string;
  nickname: string;
  clanSlug: string | null;
  clanColor: string | null;
  avatarStyle: string;
  shirtColor: string;
  hatStyle: string;
  posX: number;
  posY: number;
  yaw?: number;
  hp?: number;
  carId?: number | null;
  carColor?: string | null;
  carName?: string | null;
  carHeading?: number;
  vesselSlug?: string | null;
  vesselHeading?: number;
  activity?: string | null;
  roomCode: string;
}

export interface ClanBattleEntry {
  id: number;
  attackerClanName: string;
  attackerClanColor: string;
  defenderClanName: string;
  defenderClanColor: string;
  zoneName: string;
  challengeType: string;
  damage: number;
  attackerWon: boolean;
  summary: string;
  createdAt: string;
}

export interface TransactionEntry {
  id: number;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
}

export interface IncomeBreakdown {
  totalPerHour: number;
  propertiesBasePerHour: number;
  propertiesBonusPct: number;
  passiveItemsBasePerHour: number;
  clanCosmeticsBasePerHour: number;
  clanPassiveBasePerHour?: number;
  churchBasePerHour: number;
  churchRankBonusPerHour: number;
  churchRank: number | null;
  eventBonusPct: number;
  properties: { name: string; level: number; incomePerHour: number }[];
  passiveItems: { name: string; qty: number; incomePerHour: number }[];
  clanCosmetics: { name: string; qty: number; incomePerHour: number }[];
}

export interface ChurchDevoteeEntry {
  rank: number;
  userId: number;
  name: string;
  clanSlug: string | null;
  clanColor: string | null;
  totalDonated: number;
  donationsCount: number;
  basePerHour: number;
  rankBonusPerHour: number;
  totalPerHour: number;
  title: string;
  lastDonatedAt: string;
}

export interface ChurchStatusResponse {
  donatedToday: number;
  dailyCap: number;
  step: number;
  minDonation: number;
  maxSingleDonation: number;
  rankMinDonation: number;
  me: {
    totalDonated: number;
    donationsCount: number;
    rank: number | null;
    title: string;
    basePerHour: number;
    rankBonusPerHour: number;
    totalPerHour: number;
  };
  devotees: ChurchDevoteeEntry[];
}

export interface RankingEntry {
  rank: number;
  userId: number;
  name: string;
  clanSlug: string | null;
  clanColor: string | null;
  title: string;
  value: number;
  extra?: string;
  cashBalance?: number;
  vaultBalance?: number;
  incomePerHour?: number;
  incomeBreakdown?: IncomeBreakdown;
  hasSafehouse?: boolean;
}

export interface GameConfig {
  maxBet: number;
  minBet: number;
  inflationMultiplier: number;
  rouletteZeroHouseEdge: boolean;
  dailyRewardBase: number;
}

export type FishRarity = 'comun' | 'normal' | 'epico' | 'legendario';

export interface FishSpeciesDef {
  slug: string;
  name: string;
  rarity: FishRarity;
  rarityLabel: string;
  rarityColor: string;
  rarityBg: string;
  weight: number;
  basePrice: number;
  minGrams: number;
  maxGrams: number;
  description: string;
  bodyColor: string;
  bellyColor: string;
  finColor: string;
  pattern: 'stripe' | 'spots' | 'sleek' | 'armored' | 'crown' | 'shark';
  difficulty: {
    barHeightPct: number;
    fishSpeed: number;
    agility: number;
    dartChance: number;
    gainRate: number;
    drainRate: number;
  };
}

export interface EffectiveFishingDifficulty {
  barHeightPct: number;
  barSpeed: number;
  fishSpeed: number;
  agility: number;
  dartChance: number;
  gainRate: number;
  drainRate: number;
}

export interface FishingRodDef {
  slug: string;
  name: string;
  tier: 1 | 2 | 3 | 4;
  price: number;
  maxDurability: number; // 0 = infinite
  maxStackDurability: number; // 0 = infinite
  maxRarity: FishRarity;
  fishSpeedMult: number;
  agilityMult: number;
  barHeightBonus: number;
  barSpeedBonus: number;
  gainBonus: number;
  weightBias: number; // 1.0 = neutral, higher slightly favors heavier fish
  valueBonusPct: number; // mild bonus % on catch value
  accentColor: string;
  description: string;
}

export interface FishingHookDef {
  slug: string;
  name: string;
  tier: 1 | 2 | 3 | 4;
  packPrice: number;
  packSize: number; // 0 = infinite
  maxQuantity: number; // 0 = infinite
  maxRarity: FishRarity;
  fishSpeedMult: number;
  agilityMult: number;
  dartMult: number;
  drainMult: number;
  barHeightBonus: number;
  weightBiasBonus: number;
  accentColor: string;
  description: string;
}

export interface PlayerFishingRodState {
  slug: string;
  usesLeft: number; // -1 = infinite
  maxDurability: number;
}

export interface PlayerFishingHookState {
  slug: string;
  quantity: number; // -1 = infinite
}

export interface PlayerFishingGearState {
  equippedRodSlug: string;
  equippedHookSlug: string;
  effectiveTier: 1 | 2 | 3 | 4;
  castsSinceLegendary: number;
  megalodonReady: boolean;
  rods: PlayerFishingRodState[];
  hooks: PlayerFishingHookState[];
}

export interface PlayerFishEntry {
  speciesSlug: string;
  quantity: number;
  bestWeightGrams: number;
  totalValueGzc: number;
}

export type HuntRarity = 'comun' | 'normal' | 'epico' | 'legendario' | 'mitico';

export interface HuntSpeciesDef {
  slug: string;
  name: string;
  rarity: HuntRarity;
  rarityLabel: string;
  rarityColor: string;
  rarityBg: string;
  basePrice: number;
  minGrams: number;
  maxGrams: number;
  description: string;
  isInsect?: boolean;
  eventTitle?: string;
  difficulty: {
    reticleSpeed: number;
    evasion: number;
    gainRate: number;
    drainRate: number;
  };
}

export interface PlayerHuntEntry {
  speciesSlug: string;
  quantity: number;
  bestWeightGrams: number;
  totalValueGzc: number;
}

export interface HuntingShotgunDef {
  slug: string;
  name: string;
  tier: 1 | 2 | 3 | 4;
  capacity: number;
  price: number;
  maxDurability: number; // 0 = infinite
  maxStackDurability: number;
  accentColor: string;
  description: string;
}

export interface PlayerHuntingShotgunState {
  slug: string;
  usesLeft: number; // -1 = infinite
  maxDurability: number;
}

export interface PlayerHuntingGearState {
  equippedShotgunSlug: string;
  capacity: number;
  ammo: number;
  ownedShotgunSlugs: string[];
  shotguns: PlayerHuntingShotgunState[];
}

export type GrowPotStage = 'empty' | 'seed' | 'sprout' | 'veg' | 'flowering' | 'ready';

export interface GrowPotInfo {
  slotIndex: number;
  stage: GrowPotStage;
  plantedAt: string | null;
  wateredAt: string | null;
  progressMs: number;
  totalMs: number;
  progressPct: number;
  waterLevelPct: number;
  needsWater: boolean;
  readyToHarvest: boolean;
  remainingMs: number;
}

export type CarBodyStyle = 'compact' | 'hatch' | 'sedan' | 'coupe' | 'supercar';
export type CarWheelStyle = 'steel' | 'sport5' | 'turbine' | 'gold-mesh' | 'carbon-aero';

export interface CarModelDef {
  slug: string;
  name: string;
  brand: string;
  style: CarBodyStyle;
  price: number;
  baseSpeed: number;
  displayKmh: number;
  defaultColor: string;
  tagline: string;
  unlockLevel: number;
}

export interface PlayerCarInfo {
  id: number;
  userId: number;
  modelSlug: string;
  paintColor: string;
  wheelStyle: CarWheelStyle;
  rimColor: string;
  spoilerLevel: number;
  neonColor: string | null;
  tintLevel: number;
  engineLevel: number;
  suspensionLevel: number;
  exhaustLevel: number;
  conditionPct: number;
  fuelPct: number;
  isActive: boolean;
  purchasedAt: string;
}

export interface BootstrapResponse {
  user: { id: number; uid: string; email: string; isAdmin: boolean; isSuspended: boolean };
  profile: PlayerProfile;
  wallet: WalletInfo;
  clan: ClanInfo | null;
  clanMembership: ClanMembershipInfo | null;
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
  gameConfig: GameConfig;
  humorQuotes: string[];
  dailyAvailable: boolean;
  unreadNotice?: string;
}

export interface HighwayLeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  clanSlug: string | null;
  clanColor: string | null;
  title: string;
  bestDistanceMeters: number;
  bestTopSpeedKmh: number;
  carModelSlug: string;
  carPaintColor: string;
  totalRuns: number;
  totalDodged: number;
}

export interface HighwayFinishResult {
  ok: boolean;
  rewardGzc: number;
  xpGained: number;
  prestigeGained: number;
  isNewRecord: boolean;
  personalBest: HighwayLeaderboardEntry | null;
  leaderboard: HighwayLeaderboardEntry[];
  dailyCap?: number;
  dailyRemainingGzc: number;
  rewardMultiplier?: number;
  isMultiplayer?: boolean;
  multiplayerMultiplier?: number;
  carBonusPctLabel?: string;
  carConditionPct?: number;
  carFuelPct?: number;
  wearLostPct?: number;
  fuelLostPct?: number;
  state?: BootstrapResponse;
}

export interface MinePlayerStateInfo {
  equippedPickaxe: string;
  ownedPickaxes: string[];
  pickaxeUses: Record<string, number>;
  ores: Record<string, number>;
  totalBlocksMined: number;
}

export interface MineRemotePlayer {
  uid: string;
  nickname: string;
  shirtColor: string;
  hatStyle: string;
  pickaxeSlug: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  swingAt?: number;
}

export type LakeFishingPhase =
  | 'idle'
  | 'charging'
  | 'flying'
  | 'waiting'
  | 'bite'
  | 'reeling'
  | 'caught'
  | 'escaped';

export interface FishingLakeRemotePlayer {
  uid: string;
  nickname: string;
  shirtColor: string;
  hatStyle: string;
  clanSlug?: string | null;
  clanColor: string | null;
  slotIndex: number;
  boatX: number;
  boatZ: number;
  boatYaw: number;
  lookYaw: number;
  lookPitch: number;
  phase: LakeFishingPhase;
  rodTier: number;
  hookTier: number;
  castCharge: number;
  castWhipAt: number;
  reeling: boolean;
  rodBendX: number;
  rodBendDown: number;
  lineTension: number;
  bobberX: number;
  bobberY: number;
  bobberZ: number;
  hookX: number;
  hookY: number;
  hookZ: number;
  fishSpeciesSlug: string | null;
  fishJumpArc: number;
  fishSideVel: number;
  updatedAt: number;
}

export interface SafehouseRemotePlayer {
  uid: string;
  userId: number;
  nickname: string;
  shirtColor: string;
  pantsColor: string;
  hatStyle: string;
  clanSlug?: string | null;
  clanColor: string | null;
  isOwner: boolean;
  ownerUserId: number;
  roomId: string;
  x: number;
  z: number;
  yaw: number;
  moving: boolean;
  updatedAt: number;
}

export interface MineWeeklyRankingEntry {
  rank: number;
  userId: number;
  nickname: string;
  totalSoldGzc: number;
  salesCount: number;
  isCurrentUser?: boolean;
}

export interface MineWeeklyRankingResponse {
  weekKey: string;
  weekStartIso: string;
  nextResetIso: string;
  entries: MineWeeklyRankingEntry[];
  myEntry: MineWeeklyRankingEntry | null;
}

export interface MineStateResponse {
  dayKey: string;
  nextResetIso: string;
  minedCoords: [number, number, number][];
  playerState: MinePlayerStateInfo;
  soldToday: number;
  dailyCap: number;
  remainingCap: number;
  inventoryValue?: number;
  capReadyToSell?: boolean;
  practice?: boolean;
  balance: number;
  activeMiners: MineRemotePlayer[];
  weeklyRanking?: MineWeeklyRankingResponse;
}

export type SeaVesselCategory = 'surf' | 'jetski' | 'boat';

export interface SeaVesselDef {
  slug: string;
  name: string;
  category: SeaVesselCategory;
  tier: number;
  price: number;
  speed: number;
  turnRate: number;
  waveJumpPower: number;
  sharkImmune: boolean;
  hullColor: string;
  accentColor: string;
  multiplier: number;
  maxRunReward: number;
  dailyCap: number;
  description: string;
}

export interface PlayerSeaVesselInfo {
  id: number;
  modelSlug: string;
  paintColor: string;
  isActive: boolean;
  purchasedAt: string;
}

export interface OceanSharkState {
  x: number;
  y: number;
  yaw: number;
  chasing: boolean;
  targetUid: string | null;
}

export interface SeaLeaderboardEntry {
  rank: number;
  userId: number;
  nickname: string;
  bestScore: number;
  bestDistanceMeters: number;
  totalVoyages: number;
  vesselSlug: string;
  isCurrentUser?: boolean;
}

export interface SeaPortStateResponse {
  vessels: SeaVesselDef[];
  ownedVessels: PlayerSeaVesselInfo[];
  activeVesselSlug: string;
  earnedToday: number;
  dailyCap: number;
  remainingCap: number;
  bestScore: number;
  bestDistanceMeters: number;
  totalVoyages: number;
  cooldownLeftSec: number;
  nextResetIso: string;
  balance: number;
  leaderboard: SeaLeaderboardEntry[];
}

