import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Backpack,
  Camera,
  Car,
  ChevronDown,
  Clock,
  Compass,
  Crosshair,
  DoorOpen,
  Flame,
  Gamepad2,
  Gauge,
  Gift,
  Heart,
  Home,
  Leaf,
  Lock,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Minus,
  Music,
  Navigation,
  Plus,
  RotateCw,
  Search,
  Shield,
  ShoppingBag,
  Target,
  Trees,
  TrendingUp,
  Volume2,
  Waves,
  X,
} from 'lucide-react';
import { AlcalaMapEngine, type CameraPreset, type SeaHudState, type VehicleHudState } from '../game/AlcalaMapEngine.ts';
import { EyeOpeningTransition } from './EyeOpeningTransition.tsx';
import {
  CONCESIONARIO_SPOT,
  FAIRGROUND_SPOT,
  HIGHWAY_SPOT,
  HUNTING_CABIN_SPOT,
  LAKE_CENTER,
  getPropertyMaxLevel,
  LANDMARKS,
  MINE_SPOT,
  OCEAN_PIER_TIP,
  POLLEN_MAX_SELL_PRICE,
  POLLEN_MIN_SELL_PRICE,
  PROPERTY_LEVEL_NAMES,
  SOUTH_BEACH_CLUB_SPOT,
  SOUTH_PINE_SPOT,
  SUPERMARKET_SPOT,
  ZONES,
  getNpcPollenUnitPrice,
  getOceanShoreX,
  getPollenOfferTier,
  type ChestLootTier,
  type ClanCosmeticTier,
  type ZoneId,
} from '../shared/constants.ts';
import { PLATFORMER_PORTAL } from '../shared/platformer.ts';
import { LOST_FOREST_ENTRANCE_SPOT } from '../shared/lostForest.ts';
import { BACKDOOMS_ENTRANCE_SPOT } from '../shared/backdooms.ts';
import {
  LIVESTOCK_ZONE_BOUNDS,
  MERCADONA_AGRO_DOCK,
  type LivestockParcelSummary,
  type LivestockSpeciesId,
} from '../shared/livestock.ts';
import { authFetch } from '../lib/firebase.ts';
import { getPropertyImage } from '../lib/assets.ts';
import { popMusicOverride, pushMusicOverride, sfx, type MusicScene } from '../lib/audio.ts';
import type {
  BootstrapResponse,
  ChatMessage,
  ChestInfo,
  ClanChestInfo,
  OceanSharkState,
  OnlinePlayer,
  PassiveItemInfo,
  PlatformerCoopRoomInfo,
  PlatformerLevelProgressInfo,
  PlayerCarInfo,
  PlayerClanCosmeticInfo,
  PlayerFishEntry,
  PlayerFishingGearState,
  PlayerHuntEntry,
  PlayerHuntingGearState,
  PlayerProfile,
  PropertyInfo,
  ShopItemInfo,
  WalletInfo,
} from '../shared/types.ts';
import { VirtualJoystick } from './VirtualJoystick.tsx';
import type { WeaponKind } from './InventoryModal.tsx';
import { AREA_SUR_ENTRANCE_SPOT } from '../shared/areaSur.ts';
import type { ActiveNavigationRoute } from '../shared/worldMapRegistry.ts';
import type { FarmHudTab, LivestockFocusSector } from './LivestockFarmModal.tsx';
import { ActivitiesMenuPanel } from './ActivitiesMenuPanel.tsx';

const ChestOpenModal = lazy(() => import('./ChestOpenModal.tsx').then((m) => ({ default: m.ChestOpenModal })));
const ClanChestModal = lazy(() => import('./ClanChestModal.tsx').then((m) => ({ default: m.ClanChestModal })));
const ChurchModal = lazy(() => import('./ChurchModal.tsx').then((m) => ({ default: m.ChurchModal })));
const DealershipModal = lazy(() => import('./DealershipModal.tsx').then((m) => ({ default: m.DealershipModal })));
const FairgroundModal = lazy(() => import('./FairgroundModal.tsx').then((m) => ({ default: m.FairgroundModal })));
const FishingModal = lazy(() => import('./FishingModal.tsx').then((m) => ({ default: m.FishingModal })));
const HighwayModal = lazy(() => import('./HighwayModal.tsx').then((m) => ({ default: m.HighwayModal })));
const HuntingModal = lazy(() => import('./HuntingModal.tsx').then((m) => ({ default: m.HuntingModal })));
const InventoryModal = lazy(() => import('./InventoryModal.tsx').then((m) => ({ default: m.InventoryModal })));
const LaCorachaModal = lazy(() => import('./LaCorachaModal.tsx').then((m) => ({ default: m.LaCorachaModal })));
const LostForestModal = lazy(() => import('./LostForestModal.tsx').then((m) => ({ default: m.LostForestModal })));
const BackdoomsModal = lazy(() => import('./BackdoomsModal.tsx').then((m) => ({ default: m.BackdoomsModal })));
const AreaSurModal = lazy(() => import('./AreaSurModal.tsx').then((m) => ({ default: m.AreaSurModal })));
const MineCaveModal = lazy(() => import('./MineCaveModal.tsx').then((m) => ({ default: m.MineCaveModal })));
const PineTempleModal = lazy(() => import('./PineTempleModal.tsx').then((m) => ({ default: m.PineTempleModal })));
const PlatformerWorldModal = lazy(() => import('./PlatformerWorldModal.tsx').then((m) => ({ default: m.PlatformerWorldModal })));
const RealtimeChatModal = lazy(() => import('./RealtimeChatModal.tsx').then((m) => ({ default: m.RealtimeChatModal })));
const SeaPortModal = lazy(() => import('./SeaPortModal.tsx').then((m) => ({ default: m.SeaPortModal })));
const SupermarketModal = lazy(() => import('./SupermarketModal.tsx').then((m) => ({ default: m.SupermarketModal })));
const WorldMapModal = lazy(() => import('./WorldMapModal.tsx').then((m) => ({ default: m.WorldMapModal })));
const LivestockFarmModal = lazy(() => import('./LivestockFarmModal.tsx').then((m) => ({ default: m.LivestockFarmModal })));
const BoutiqueModal = lazy(() => import('./BoutiqueModal.tsx').then((m) => ({ default: m.BoutiqueModal })));
const RhythmBeatModal = lazy(() => import('./RhythmBeatModal.tsx').then((m) => ({ default: m.RhythmBeatModal })));

const LIVESTOCK_SPECIES_TO_SECTOR: Record<LivestockSpeciesId, LivestockFocusSector> = {
  vaca: 'vacas',
  gallina: 'gallinero',
  cerdo: 'cerdos',
  oveja: 'ovino',
  cabra: 'cabras',
};

type MapAudioBiome = 'town' | 'nature' | 'beach' | 'feria' | 'ranch';

function detectMapAudioBiome(x: number, y: number, zone?: ZoneId): MapAudioBiome {
  // Western expansion: Jerez de la Frontera plays the beach theme; from the bottom edge
  // of Jerez southwards into the livestock parcels zone (y >= LIVESTOCK_ZONE_BOUNDS.minY), play ranchera.
  if (x < -1040) {
    return y >= LIVESTOCK_ZONE_BOUNDS.minY ? 'ranch' : 'beach';
  }
  if (x < 50 && y > 350) return 'beach';
  if (zone === 'feria' || (zone === undefined && x >= 1520 && y >= 420 && y < 860)) return 'feria';
  const isPineForest =
    (y >= 1390 && x >= getOceanShoreX(y) + 275) ||
    Math.hypot(x - HUNTING_CABIN_SPOT.x, y - HUNTING_CABIN_SPOT.y) <= 130;
  if (isPineForest) return 'nature';
  return 'town';
}

interface Props {
  profile: PlayerProfile;
  wallet: WalletInfo;
  properties: PropertyInfo[];
  chests: ChestInfo[];
  clanChest: ClanChestInfo;
  clanCosmetics: PlayerClanCosmeticInfo[];
  myClanName?: string | null;
  myClanColor?: string | null;
  passiveItems: PassiveItemInfo[];
  fishInventory: PlayerFishEntry[];
  fishingGear?: PlayerFishingGearState;
  huntInventory?: PlayerHuntEntry[];
  huntingGear?: PlayerHuntingGearState;
  cars?: PlayerCarInfo[];
  platformerProgress: PlatformerLevelProgressInfo[];
  myUid: string;
  coopRooms: PlatformerCoopRoomInfo[];
  remotePlayers: OnlinePlayer[];
  humorQuotes: string[];
  shopItems: ShopItemInfo[];
  busyKey: string | null;
  focusProperty: PropertyInfo | null;
  onFocusHandled: () => void;
  onMoveEmit: (
    x: number,
    y: number,
    zone: ZoneId,
    extras?: {
      yaw?: number;
      carId?: number | null;
      carColor?: string | null;
      carName?: string | null;
      carHeading?: number;
      vesselSlug?: string | null;
      vesselHeading?: number;
      saveNow?: boolean;
    },
  ) => void;
  isActive?: boolean;
  externalPaused?: boolean;
  activityLabel?: string | null;
  onModalActivityChange?: (activity: string | null) => void;
  onRegisterFlush?: (fn: (() => void) | null) => void;
  onWalkSecond: () => void;
  onNpcKilled?: (method: 'car' | 'weapon') => void;
  onOpenChest: (chestId: number) => Promise<{
    reward: number;
    tier: ChestLootTier;
    respawnAt: string;
  } | null>;
  onOpenClanChest: () => Promise<{
    item: ClanCosmeticTier;
    isDuplicate: boolean;
    respawnAt: string;
  } | null>;
  onCompletePlatformerLevel: (
    levelId: number,
    coinsCollected: number,
    coopRoomId?: string,
  ) => Promise<{
    isFirstClear: boolean;
    coinsCredited: number;
    bonusGzc: number;
    totalEarned: number;
    bestCoins: number;
  } | null>;
  onSendCoopMessage: (payload: Record<string, unknown>) => void;
  onSubscribeCoop: (cb: (msg: Record<string, unknown>) => void) => () => void;
  onSubscribeMine?: (cb: (msg: Record<string, unknown>) => void) => () => void;
  onSubscribeAreaSur?: (cb: (msg: Record<string, unknown>) => void) => () => void;
  onSubscribeFishing?: (cb: (msg: Record<string, unknown>) => void) => () => void;
  onSubscribeRace?: (cb: (msg: Record<string, unknown>) => void) => () => void;
  pendingRaceRoomId?: string | null;
  onClearPendingRaceRoom?: () => void;
  onSubscribeShark?: (cb: (msg: Record<string, unknown>) => void) => () => void;
  onBuyProperty: (id: number) => void;
  onUpgradeProperty: (id: number) => void;
  onSetSafehouse?: (id: number) => void;
  onEnterSafehouse?: (prop: PropertyInfo, initialView?: 'hub' | 'grow' | 'garage' | 'vault') => void;
  onVisitHouse?: (userId: number, propertyId?: number) => void;
  onSellPollen?: (grams: number, npcId: number) => Promise<void>;
  onBuyCar?: (modelSlug: string) => Promise<void>;
  onSelectCar?: (carId: number) => Promise<void>;
  onServiceCar?: (carId: number, action: 'repair' | 'refuel' | 'full') => Promise<void>;
  onCollectIncome: () => void;
  onOpenSalon: () => void;
  onBuyShopItem?: (id: number) => void;
  onEquipShopItem?: (id: number) => void;
  onUnequipShopItem?: (id: number) => void;
  onPlayerDied: () => void;
  onSendCombatMessage: (payload: Record<string, unknown>) => void;
  onSubscribeCombat: (cb: (msg: Record<string, unknown>) => void) => () => void;
  onSubscribeRemoteMove?: (cb: (msg: Record<string, unknown>) => void) => () => void;
  onSendChatMessage?: (text: string) => void | Promise<void>;
  onSubscribeChat?: (cb: (msg: ChatMessage) => void) => () => void;
  onConsumeAmmo?: () => void;
  onApplyState?: (state: BootstrapResponse) => void;
  onGearStateSync?: (gear: PlayerFishingGearState) => void;
  onHuntGearSync?: (gear: PlayerHuntingGearState) => void;
  onRefreshState?: () => void;
  onNotify?: (text: string) => void;
  showUpdateTab?: boolean;
  onOpenUpdates?: () => void;
  focusTarget?: { x: number; y: number; name: string } | null;
  onFocusTargetHandled?: () => void;
  onLivestockModeChange?: (active: boolean) => void;
}

const LUPA_LAST_OPENED_KEY = 'alcala_lupa_last_opened';
const LUPA_SESSION_OPENED_KEY = 'alcala_lupa_session_opened';
const ONE_HOUR_MS = 60 * 60 * 1000;

function PistolIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M2 7h15v4H2z" />
      <path d="M17 8h4v3h-4" />
      <path d="M5 11v7a2 2 0 0 0 2 2h3l1.5-6.5" />
      <path d="M10 11v2.5a1.5 1.5 0 0 0 1.5 1.5H13" />
    </svg>
  );
}

interface InvestigarDropdownProps {
  engineRef: React.RefObject<AlcalaMapEngine | null>;
  showUpdateTab?: boolean;
  onOpenUpdates?: () => void;
  cars?: PlayerCarInfo[];
  platformerProgress: PlatformerLevelProgressInfo[];
}

const InvestigarDropdown: React.FC<InvestigarDropdownProps> = ({
  engineRef,
  showUpdateTab,
  onOpenUpdates,
  cars = [],
  platformerProgress,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [zonesOpen, setZonesOpen] = useState(false);
  const [activitiesOpen, setActivitiesOpen] = useState(false);
  const [activitiesBlinking, setActivitiesBlinking] = useState(false);

  // Blinking logic:
  // "Cuando entré por primera vez al juego después de 1 hora que el borde de la lupa se ilumine parpadeando. 
  // Cuando lo abra que deje de hacerlo hasta pasado después de 1 hora o cuando entre de nuevo al juego."
  const [isLupaBlinking, setIsLupaBlinking] = useState<boolean>(() => {
    try {
      const sessionOpened = sessionStorage.getItem(LUPA_SESSION_OPENED_KEY);
      if (!sessionOpened) {
        // First time entering the game in this session / entering anew!
        return true;
      }
      const lastOpened = localStorage.getItem(LUPA_LAST_OPENED_KEY);
      if (!lastOpened) return true;
      const elapsed = Date.now() - Number(lastOpened);
      return elapsed >= ONE_HOUR_MS;
    } catch {
      return true;
    }
  });

  // Check 1-hour interval while actively playing in this session
  useEffect(() => {
    if (isLupaBlinking) return;

    let remainingMs = ONE_HOUR_MS;
    try {
      const lastOpened = localStorage.getItem(LUPA_LAST_OPENED_KEY);
      if (lastOpened) {
        const elapsed = Date.now() - Number(lastOpened);
        remainingMs = Math.max(0, ONE_HOUR_MS - elapsed);
      }
    } catch {
      remainingMs = ONE_HOUR_MS;
    }

    const timer = window.setTimeout(() => {
      setIsLupaBlinking(true);
    }, remainingMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isLupaBlinking]);

  const handleToggleMenu = () => {
    sfx.tap();
    const willOpen = !menuOpen;
    setMenuOpen(willOpen);

    if (willOpen) {
      // "cuando se abra la lupa, que actividades también se ponga como la lupa parpadeando y que se pare al abrirlo"
      if (!activitiesOpen) {
        setActivitiesBlinking(true);
      }

      if (isLupaBlinking) {
        // User opened the magnifying glass menu: stop blinking until 1 hour passes or next entry
        setIsLupaBlinking(false);
        try {
          const now = Date.now();
          localStorage.setItem(LUPA_LAST_OPENED_KEY, String(now));
          sessionStorage.setItem(LUPA_SESSION_OPENED_KEY, 'true');
        } catch {
          // ignore storage errors
        }
      }
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleToggleMenu}
          className={`touch-none relative w-10 h-10 rounded-xl bg-white/95 shadow-md flex items-center justify-center hover:bg-white transition min-h-[38px] min-w-[38px] shrink-0 ${
            isLupaBlinking
              ? 'border-2 border-[#C2522C] animate-lupa-border-blink ring-2 ring-[#C2522C]/40'
              : 'border border-[#E7E0D3]'
          }`}
          title="Investigar zonas y actividades"
          aria-label="Menú de investigación"
        >
          <Search className={`w-4 h-4 text-[#C2522C] ${isLupaBlinking ? 'animate-pulse' : ''}`} />
          {isLupaBlinking && (
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 pointer-events-none">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#C2522C] opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#C2522C] border border-white" />
            </span>
          )}
        </button>
        {showUpdateTab && onOpenUpdates && (
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              onOpenUpdates();
            }}
            className="touch-none h-10 px-2.5 sm:px-3 rounded-xl border-2 shadow-lg flex items-center gap-1.5 font-extrabold text-[11px] sm:text-xs tracking-tight animate-update-blink active:scale-95 transition whitespace-nowrap"
            title="Ver lo último añadido en el juego"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-85" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-current" />
            </span>
            <span>Actualización</span>
          </button>
        )}
      </div>
      {menuOpen && (
        <div className="absolute top-full left-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] max-h-[72dvh] overflow-y-auto rounded-2xl bg-white/98 border border-[#E7E0D3] shadow-2xl p-2.5 space-y-2 z-30">
          {/* Zonas Section */}
          <div>
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setZonesOpen((v) => !v);
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-[#241E1A] bg-[#F7F3EB] hover:bg-[#EFEAE0] transition flex items-center justify-between"
            >
              <span>Zonas</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${zonesOpen ? 'rotate-180' : ''}`} />
            </button>
            {zonesOpen && (
              <div className="mt-1 pl-2 space-y-1">
                {ZONES.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      engineRef.current?.focusZone(z.id);
                      setZonesOpen(false);
                      setMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-[#3F362E] hover:bg-[#F7F3EB] transition flex items-center justify-between"
                  >
                    <span>{z.name}</span>
                    <span className="text-[10px] text-[#8C7B6B] font-normal">{z.shortName}</span>
                  </button>
                ))}
                {[
                  { name: 'Sierra Norte y Mina', shortName: 'Norte · Mina 3D', x: MINE_SPOT.x, y: MINE_SPOT.y + 30 },
                  { name: 'Muelle y Playa del Sur', shortName: 'Oeste · Mar 3D', x: OCEAN_PIER_TIP.x + 95, y: OCEAN_PIER_TIP.y },
                  { name: 'Gran Pinar del Sur', shortName: 'Sur · Pinar', x: SOUTH_PINE_SPOT.x, y: SOUTH_PINE_SPOT.y },
                ].map((b) => (
                  <button
                    key={b.name}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      engineRef.current?.focusCoordinates(b.x, b.y);
                      setZonesOpen(false);
                      setMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1E4E79] hover:bg-[#F7F3EB] transition flex items-center justify-between"
                  >
                    <span>{b.name}</span>
                    <span className="text-[10px] text-[#8C7B6B] font-normal">{b.shortName}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Actividades Section */}
          <div>
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                const willOpenActivities = !activitiesOpen;
                setActivitiesOpen(willOpenActivities);
                if (willOpenActivities && activitiesBlinking) {
                  setActivitiesBlinking(false);
                }
              }}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-between relative ${
                activitiesBlinking
                  ? 'text-[#C2522C] bg-amber-50/90 border-2 border-[#C2522C] animate-lupa-border-blink ring-2 ring-[#C2522C]/40'
                  : 'text-[#241E1A] bg-[#F7F3EB] hover:bg-[#EFEAE0] border border-transparent'
              }`}
              title="Actividades disponibles en Alcalá"
            >
              <div className="flex items-center gap-1.5">
                <span>Actividades</span>
                {activitiesBlinking && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#C2522C] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#C2522C]" />
                  </span>
                )}
              </div>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${activitiesOpen ? 'rotate-180' : ''}`} />
            </button>
            <ActivitiesMenuPanel
              open={activitiesOpen}
              cars={cars}
              platformerProgress={platformerProgress}
              onFocusCoords={(x, y) => {
                engineRef.current?.focusCoordinates(x, y);
                setActivitiesOpen(false);
                setMenuOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </>
  );
};

export const MapWorkspace: React.FC<Props> = ({
  profile,
  wallet,
  properties,
  chests,
  clanChest,
  clanCosmetics,
  myClanName = null,
  myClanColor = null,
  passiveItems,
  fishInventory,
  fishingGear,
  huntInventory = [],
  huntingGear,
  cars = [],
  platformerProgress,
  myUid,
  coopRooms,
  remotePlayers,
  humorQuotes,
  shopItems,
  busyKey,
  focusProperty,
  onFocusHandled,
  onMoveEmit,
  isActive = true,
  externalPaused = false,
  activityLabel = null,
  onModalActivityChange,
  onRegisterFlush,
  onWalkSecond,
  onNpcKilled,
  onOpenChest,
  onOpenClanChest,
  onCompletePlatformerLevel,
  onSendCoopMessage,
  onSubscribeCoop,
  onSubscribeMine,
  onSubscribeAreaSur,
  onSubscribeFishing,
  onSubscribeRace,
  pendingRaceRoomId,
  onClearPendingRaceRoom,
  onSubscribeShark,
  onBuyProperty,
  onUpgradeProperty,
  onSetSafehouse,
  onEnterSafehouse,
  onVisitHouse,
  onSellPollen,
  onBuyCar,
  onSelectCar,
  onServiceCar,
  onCollectIncome,
  onOpenSalon,
  onBuyShopItem,
  onEquipShopItem,
  onUnequipShopItem,
  onPlayerDied,
  onSendCombatMessage,
  onSubscribeCombat,
  onSubscribeRemoteMove,
  onSendChatMessage,
  onSubscribeChat,
  onConsumeAmmo,
  onApplyState,
  onGearStateSync,
  onHuntGearSync,
  onRefreshState,
  onNotify,
  showUpdateTab = false,
  onOpenUpdates,
  focusTarget,
  onFocusTargetHandled,
  onLivestockModeChange,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AlcalaMapEngine | null>(null);
  const walkCbRef = useRef(onWalkSecond);
  walkCbRef.current = onWalkSecond;
  const npcKilledCbRef = useRef(onNpcKilled);
  npcKilledCbRef.current = onNpcKilled;
  const diedCbRef = useRef(onPlayerDied);
  diedCbRef.current = onPlayerDied;
  const sendCombatRef = useRef(onSendCombatMessage);
  sendCombatRef.current = onSendCombatMessage;
  const onMoveEmitRef = useRef(onMoveEmit);
  onMoveEmitRef.current = onMoveEmit;

  const [health, setHealth] = useState({ hp: 100, maxHp: 100 });
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('lejos');
  const [combatOpen, setCombatOpen] = useState(false);
  const [selectedProp, setSelectedProp] = useState<PropertyInfo | null>(null);
  const [selectedLandmark, setSelectedLandmark] = useState<(typeof LANDMARKS)[number] | null>(null);
  const [selectedChest, setSelectedChest] = useState<ChestInfo | null>(null);
  const [clanChestModalMode, setClanChestModalMode] = useState<'hud' | 'map' | null>(null);
  const [clanMenuOpen, setClanMenuOpen] = useState(false);
  const totalFunds = wallet.balance + Number(wallet.vaultBalance ?? 0);
  const [platformerOpen, setPlatformerOpen] = useState(false);
  const [fairgroundOpen, setFairgroundOpen] = useState(false);
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const [worldMapPlayerState, setWorldMapPlayerState] = useState<{ x: number; y: number; yaw: number }>({
    x: 930,
    y: 634,
    yaw: 0,
  });
  const [activeNavRoute, setActiveNavRoute] = useState<ActiveNavigationRoute | null>(null);
  const [navRemainingMeters, setNavRemainingMeters] = useState<number | null>(null);
  const [churchOpen, setChurchOpen] = useState(false);
  const [fishingOpen, setFishingOpen] = useState(false);
  const [huntingOpen, setHuntingOpen] = useState(false);
  const [laCorachaOpen, setLaCorachaOpen] = useState(false);
  const [laCorachaDefaultTab, setLaCorachaDefaultTab] = useState<
    'fish' | 'hunt' | 'gear' | 'hunt-gear'
  >('fish');
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [dealershipOpen, setDealershipOpen] = useState(false);
  const [highwayOpen, setHighwayOpen] = useState(false);
  const [joinRaceRoomId, setJoinRaceRoomId] = useState<string | null>(null);
  const [mineOpen, setMineOpen] = useState(false);
  const [seaPortOpen, setSeaPortOpen] = useState(false);
  const [seaPortMode, setSeaPortMode] = useState<'menu' | 'surf' | 'submarine'>('menu');
  const [supermarketOpen, setSupermarketOpen] = useState(false);
  const [livestockOpen, setLivestockOpen] = useState(false);
  const [livestockPropId, setLivestockPropId] = useState<number | null>(null);
  const [livestockTab, setLivestockTab] = useState<FarmHudTab>('resumen');
  const [livestockSector, setLivestockSector] = useState<LivestockFocusSector>('general');
  const [livestockFocusNonce, setLivestockFocusNonce] = useState(0);
  const [livestockExpanded, setLivestockExpanded] = useState(true);
  const [livestockSummaries, setLivestockSummaries] = useState<LivestockParcelSummary[]>([]);
  const livestockOpenRef = useRef(false);
  livestockOpenRef.current = livestockOpen;
  const livestockPropIdRef = useRef<number | null>(null);
  livestockPropIdRef.current = livestockPropId;
  const [boutiqueOpen, setBoutiqueOpen] = useState(false);
  const [pineTempleOpen, setPineTempleOpen] = useState(false);
  const [lostForestOpen, setLostForestOpen] = useState(false);
  const [backdoomsOpen, setBackdoomsOpen] = useState(false);
  const [areaSurOpen, setAreaSurOpen] = useState(false);
  const [rhythmOpen, setRhythmOpen] = useState(false);
  const [seaPortTitle, setSeaPortTitle] = useState('Muelle de Alta Mar & Playa del Sur');
  const [chatOpen, setChatOpen] = useState(false);
  const [nearLake, setNearLake] = useState(false);
  const [nearForest, setNearForest] = useState(false);
  const [nearPineTemple, setNearPineTemple] = useState(false);
  const [nearLostForest, setNearLostForest] = useState(false);
  const [nearBackdooms, setNearBackdooms] = useState(false);
  const [nearAreaSur, setNearAreaSur] = useState(false);
  const [nearHighway, setNearHighway] = useState(false);
  const [nearSeaPort, setNearSeaPort] = useState(false);
  const [nearBoutique, setNearBoutique] = useState(false);
  const [nearMusicVenue, setNearMusicVenue] = useState(false);
  const [mapBiome, setMapBiome] = useState<MapAudioBiome>(() =>
    detectMapAudioBiome(profile.posX, profile.posY),
  );
  const [nearNpc, setNearNpc] = useState<{ id: number; name: string } | null>(null);
  const [sellingNpc, setSellingNpc] = useState<{ id: number; name: string } | null>(null);
  const [activeChurchName, setActiveChurchName] = useState('Iglesia de la Victoria');
  const [activeChurchKey, setActiveChurchKey] = useState<'alcala' | 'jerez'>('alcala');
  const [, setHudClockTick] = useState(0);
  const [activeQuote, setActiveQuote] = useState<string>(humorQuotes[0] ?? '');

  const [activeWeapon, setActiveWeapon] = useState<WeaponKind>('pistola');
  const [ammoCount, setAmmoCount] = useState<number>(profile.ammo ?? 75);
  const [weaponMenuOpen, setWeaponMenuOpen] = useState(false);
  const [vehicleHud, setVehicleHud] = useState<VehicleHudState>({
    drivingCar: null,
    nearbyCar: null,
  });
  const [seaHud, setSeaHud] = useState<SeaHudState>({
    ridingVesselSlug: null,
    ridingVesselName: null,
    speedKmh: 0,
    sharkImmune: false,
    nearLaunchSpot: false,
  });
  const vehicleHudRef = useRef(vehicleHud);
  vehicleHudRef.current = vehicleHud;
  const nearHighwayRef = useRef(nearHighway);
  nearHighwayRef.current = nearHighway;
  const nearForestRef = useRef(nearForest);
  nearForestRef.current = nearForest;
  const nearPineTempleRef = useRef(nearPineTemple);
  nearPineTempleRef.current = nearPineTemple;
  const nearLostForestRef = useRef(nearLostForest);
  nearLostForestRef.current = nearLostForest;
  const nearBackdoomsRef = useRef(nearBackdooms);
  nearBackdoomsRef.current = nearBackdooms;
  const nearAreaSurRef = useRef(nearAreaSur);
  nearAreaSurRef.current = nearAreaSur;
  const nearSeaPortRef = useRef(nearSeaPort);
  nearSeaPortRef.current = nearSeaPort;
  const nearBoutiqueRef = useRef(nearBoutique);
  nearBoutiqueRef.current = nearBoutique;
  const playerPosRef = useRef({ x: profile.posX, y: profile.posY });

  const isNearSpot = (x: number, y: number, radius: number) =>
    Math.hypot(playerPosRef.current.x - x, playerPosRef.current.y - y) <= radius;

  const isNearParcel = (
    p: { mapX: number; mapY: number; width: number; height: number },
    margin = 95,
  ) => {
    const { x, y } = playerPosRef.current;
    return (
      x >= p.mapX - p.width / 2 - margin &&
      x <= p.mapX + p.width / 2 + margin &&
      y >= p.mapY - p.height / 2 - margin &&
      y <= p.mapY + p.height / 2 + margin
    );
  };

  useEffect(() => {
    if (!pendingRaceRoomId) return;
    setJoinRaceRoomId(pendingRaceRoomId);
    setPlatformerOpen(false);
    setFairgroundOpen(false);
    setChurchOpen(false);
    setFishingOpen(false);
    setHuntingOpen(false);
    setLaCorachaOpen(false);
    setInventoryOpen(false);
    setDealershipOpen(false);
    setMineOpen(false);
    setSeaPortOpen(false);
    setSupermarketOpen(false);
    setBoutiqueOpen(false);
    setPineTempleOpen(false);
    setLostForestOpen(false);
    setBackdoomsOpen(false);
    setAreaSurOpen(false);
    setRhythmOpen(false);
    setChatOpen(false);
    setHighwayOpen(true);
    onClearPendingRaceRoom?.();
  }, [pendingRaceRoomId, onClearPendingRaceRoom]);

  const tryEnterHighway = () => {
    const driving = vehicleHudRef.current.drivingCar;
    if (cars.length === 0) {
      sfx.lose();
      onNotify?.('Necesitas comprar un coche en el Concesionario para entrar a Carrera Online.');
      return;
    }
    if (driving && (!driving.isOwned || !driving.personalCarId)) {
      sfx.tap();
      onNotify?.('Entrando a Carrera Online con tu coche en propiedad del garaje.');
    }
    if (!nearHighwayRef.current) {
      sfx.tap();
      setHighwayOpen(true);
      return;
    }
    sfx.tap();
    setHighwayOpen(true);
  };

  useEffect(() => {
    if (typeof profile.ammo === 'number') {
      setAmmoCount(profile.ammo);
    }
  }, [profile.ammo]);

  const ownedWeapons = shopItems.filter(
    (i) => i.category === 'armas' && (i.owned || i.effectValue === 'pistola'),
  );

  const totalFishCount = fishInventory.reduce((sum, f) => sum + f.quantity, 0);
  const totalHuntCount = huntInventory.reduce((sum, h) => sum + h.quantity, 0);
  const pollenCount = profile.pollenGrams ?? 0;
  const totalInventoryBadge = totalFishCount + totalHuntCount + pollenCount;

  const handleFire = () => {
    if (ammoCount <= 0) {
      sfx.lose();
      onNotify?.('Sin balas · Compra munición en la Tienda');
      return;
    }
    setAmmoCount((c) => Math.max(0, c - 1));
    onConsumeAmmo?.();
    sfx.tap();
    engineRef.current?.fireWeapon(activeWeapon);
  };

  useEffect(() => {
    const equippedWeapon = shopItems.find(
      (i) => i.category === 'armas' && i.effectType === 'weapon' && i.equipped,
    );
    if (
      equippedWeapon &&
      (equippedWeapon.effectValue === 'pistola' ||
        equippedWeapon.effectValue === 'escopeta' ||
        equippedWeapon.effectValue === 'fusil' ||
        equippedWeapon.effectValue === 'bazoca')
    ) {
      setActiveWeapon(equippedWeapon.effectValue);
    }
  }, [shopItems]);

  useEffect(() => {
    const fullscreenOpaqueModal =
      platformerOpen ||
      fairgroundOpen ||
      churchOpen ||
      fishingOpen ||
      huntingOpen ||
      laCorachaOpen ||
      inventoryOpen ||
      dealershipOpen ||
      highwayOpen ||
      mineOpen ||
      seaPortOpen ||
      supermarketOpen ||
      boutiqueOpen ||
      pineTempleOpen ||
      lostForestOpen ||
      backdoomsOpen ||
      areaSurOpen ||
      rhythmOpen ||
      worldMapOpen ||
      externalPaused;
    const modalOpen =
      fullscreenOpaqueModal ||
      chatOpen ||
      Boolean(sellingNpc) ||
      Boolean(selectedChest) ||
      Boolean(clanChestModalMode);
    engineRef.current?.setInputPaused(!isActive || modalOpen);
    engineRef.current?.setRenderPaused(!isActive || fullscreenOpaqueModal);
  }, [
    isActive,
    externalPaused,
    platformerOpen,
    fairgroundOpen,
    worldMapOpen,
    churchOpen,
    fishingOpen,
    huntingOpen,
    laCorachaOpen,
    inventoryOpen,
    dealershipOpen,
    highwayOpen,
    mineOpen,
    seaPortOpen,
    supermarketOpen,
    boutiqueOpen,
    pineTempleOpen,
    lostForestOpen,
    backdoomsOpen,
    areaSurOpen,
    rhythmOpen,
    chatOpen,
    sellingNpc,
    selectedChest,
    clanChestModalMode,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'm') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        !isActive ||
        chatOpen ||
        platformerOpen ||
        fairgroundOpen ||
        churchOpen ||
        fishingOpen ||
        huntingOpen ||
        laCorachaOpen ||
        inventoryOpen ||
        dealershipOpen ||
        highwayOpen ||
        mineOpen ||
        seaPortOpen ||
        supermarketOpen ||
        boutiqueOpen ||
        pineTempleOpen ||
        lostForestOpen ||
        backdoomsOpen ||
        areaSurOpen ||
        rhythmOpen
      ) {
        return;
      }
      e.preventDefault();
      sfx.tap();
      setWorldMapOpen((prev) => {
        if (!prev && engineRef.current) {
          setWorldMapPlayerState(engineRef.current.getPlayerNavState());
        }
        return !prev;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isActive,
    chatOpen,
    platformerOpen,
    fairgroundOpen,
    churchOpen,
    fishingOpen,
    huntingOpen,
    laCorachaOpen,
    inventoryOpen,
    dealershipOpen,
    highwayOpen,
    mineOpen,
    seaPortOpen,
    supermarketOpen,
    boutiqueOpen,
    pineTempleOpen,
    lostForestOpen,
    backdoomsOpen,
    areaSurOpen,
    rhythmOpen,
  ]);

  useEffect(() => {
    if (lostForestOpen) {
      engineRef.current?.placePlayerAtLostForestExit(true);
    }
  }, [lostForestOpen]);

  useEffect(() => {
    if (backdoomsOpen) {
      engineRef.current?.placePlayerAtBackdoomsExit(true);
    }
  }, [backdoomsOpen]);

  useEffect(() => {
    if (rhythmOpen) {
      engineRef.current?.stopPlayerInPlace();
    }
  }, [rhythmOpen]);

  useEffect(() => {
    engineRef.current?.setTalkingNpcId(sellingNpc?.id ?? null);
    return () => {
      engineRef.current?.setTalkingNpcId(null);
    };
  }, [sellingNpc]);

  useEffect(() => {
    if (sellingNpc && (!isActive || pollenCount <= 0)) {
      setSellingNpc(null);
    }
  }, [sellingNpc, isActive, pollenCount]);

  useEffect(() => {
    if (!sellingNpc) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSellingNpc(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [sellingNpc]);

  useEffect(() => {
    onLivestockModeChange?.(Boolean(isActive && livestockOpen));
  }, [isActive, livestockOpen, onLivestockModeChange]);

  useEffect(() => {
    return () => {
      onLivestockModeChange?.(false);
    };
  }, [onLivestockModeChange]);

  useEffect(() => {
    const modalActivity = backdoomsOpen
      ? 'En Las BackDooms'
      : areaSurOpen
      ? 'Explorando Área Sur'
      : lostForestOpen
      ? 'Explorando los bosques'
      : rhythmOpen
      ? 'Jugando a Ritmo Musical'
      : pineTempleOpen
      ? 'En el Sendero del Ídolo'
      : livestockOpen
      ? 'En Explotación Ganadera'
      : supermarketOpen
      ? 'En el Mercadona'
      : boutiqueOpen
      ? 'En Boutique Cristal'
      : seaPortOpen
      ? 'En Alta Mar'
      : mineOpen
        ? 'En la Mina'
        : highwayOpen
          ? 'En Carrera Online'
          : fishingOpen
            ? 'Pescando'
            : huntingOpen
              ? 'Cazando'
              : laCorachaOpen
                ? 'En La Coracha'
                : inventoryOpen
                  ? 'En Inventario'
                  : dealershipOpen
                    ? 'En Concesionario'
                    : churchOpen
                      ? 'En la Iglesia'
                      : fairgroundOpen
                        ? 'En Atracciones'
                        : platformerOpen
                          ? 'En Mundos'
                          : selectedChest || clanChestModalMode
                            ? 'Abriendo cofre'
                            : selectedProp
                              ? 'Viendo negocio'
                              : seaHud.ridingVesselSlug
                                ? 'Navegando'
                                : null;
    onModalActivityChange?.(modalActivity);
  }, [
    lostForestOpen,
    backdoomsOpen,
    areaSurOpen,
    rhythmOpen,
    pineTempleOpen,
    livestockOpen,
    supermarketOpen,
    boutiqueOpen,
    seaPortOpen,
    mineOpen,
    highwayOpen,
    fishingOpen,
    huntingOpen,
    laCorachaOpen,
    inventoryOpen,
    dealershipOpen,
    churchOpen,
    fairgroundOpen,
    platformerOpen,
    selectedChest,
    clanChestModalMode,
    selectedProp,
    seaHud.ridingVesselSlug,
    onModalActivityChange,
  ]);

  useEffect(() => {
    if (!isActive) {
      popMusicOverride('map-workspace');
      return;
    }

    let next: MusicScene = 'map';
    let priority = 10;

    if (lostForestOpen || backdoomsOpen) {
      next = 'silent';
      priority = 35;
    } else if (areaSurOpen) {
      next = 'silent';
      priority = 25;
    } else if (rhythmOpen) {
      next = 'silent';
      priority = 30;
    } else if (pineTempleOpen) {
      next = 'pine-temple';
      priority = 20;
    } else if (livestockOpen) {
      next = livestockTab === 'mercadona' ? 'mercadona' : 'map-ranch';
      priority = 20;
    } else if (supermarketOpen) {
      next = 'mercadona';
      priority = 20;
    } else if (seaPortOpen) {
      next = seaPortMode === 'submarine' ? 'submarine' : seaPortMode === 'surf' ? 'surf' : 'map-beach';
      priority = 20;
    } else if (mineOpen) {
      next = 'mine';
      priority = 20;
    } else if (huntingOpen) {
      next = 'hunting';
      priority = 20;
    } else if (fishingOpen) {
      next = 'fishing';
      priority = 20;
    } else if (fairgroundOpen) {
      next = 'fairground';
      priority = 20;
    } else if (platformerOpen) {
      next = 'platformer';
      priority = 20;
    } else if (highwayOpen) {
      next = 'highway';
      priority = 20;
    } else if (churchOpen) {
      next = 'church';
      priority = 20;
    } else if (dealershipOpen || laCorachaOpen || inventoryOpen || boutiqueOpen) {
      next = 'shop';
      priority = 20;
    } else if (seaHud.ridingVesselSlug || nearSeaPort || mapBiome === 'beach') {
      next = 'map-beach';
      priority = 10;
    } else if (mapBiome === 'ranch') {
      next = 'map-ranch';
      priority = 10;
    } else if (mapBiome === 'feria') {
      next = 'map-feria';
      priority = 10;
    } else if (mapBiome === 'nature') {
      next = 'map-nature';
      priority = 10;
    }

    pushMusicOverride('map-workspace', next, priority);
  }, [
    isActive,
    lostForestOpen,
    backdoomsOpen,
    areaSurOpen,
    rhythmOpen,
    pineTempleOpen,
    livestockOpen,
    livestockTab,
    supermarketOpen,
    boutiqueOpen,
    seaPortOpen,
    seaPortMode,
    mineOpen,
    huntingOpen,
    fishingOpen,
    fairgroundOpen,
    platformerOpen,
    highwayOpen,
    churchOpen,
    dealershipOpen,
    laCorachaOpen,
    inventoryOpen,
    seaHud.ridingVesselSlug,
    nearSeaPort,
    mapBiome,
  ]);

  useEffect(() => {
    return () => {
      popMusicOverride('map-workspace');
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setSelfActivity(activityLabel ?? null);
  }, [activityLabel]);

  useEffect(() => {
    if (!onRegisterFlush) return;
    onRegisterFlush(() => {
      engineRef.current?.flushCurrentPosition();
    });
    return () => onRegisterFlush(null);
  }, [onRegisterFlush]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        !isActive ||
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        platformerOpen ||
        fairgroundOpen ||
        churchOpen ||
        fishingOpen ||
        huntingOpen ||
        laCorachaOpen ||
        inventoryOpen ||
        dealershipOpen ||
        highwayOpen ||
        mineOpen ||
        seaPortOpen ||
        supermarketOpen ||
        livestockOpen ||
        boutiqueOpen ||
        pineTempleOpen ||
        lostForestOpen ||
        backdoomsOpen ||
        areaSurOpen ||
        chatOpen ||
        Boolean(selectedChest) ||
        Boolean(clanChestModalMode) ||
        Boolean(selectedProp)
      ) {
        return;
      }
      if (e.key === ' ' || e.key.toLowerCase() === 'f') {
        if (document.activeElement instanceof HTMLButtonElement) {
          document.activeElement.blur();
        }
        e.preventDefault();
        if (e.key === ' ' && seaHud.ridingVesselSlug) {
          engineRef.current?.jumpSeaWave();
        } else {
          setCombatOpen(true);
          handleFire();
        }
      } else if (e.key.toLowerCase() === 'e') {
        e.preventDefault();
        if (seaHud.ridingVesselSlug) {
          engineRef.current?.dismountSeaVessel(true);
        } else if (vehicleHud.drivingCar) {
          engineRef.current?.exitDrivenCar();
        } else if (vehicleHud.nearbyCar) {
          engineRef.current?.stealNearbyCar();
        } else if (nearLake) {
          setFishingOpen(true);
        } else if (nearForest) {
          setHuntingOpen(true);
        } else if (nearPineTemple) {
          setPineTempleOpen(true);
        } else if (nearLostForest) {
          setLostForestOpen(true);
        } else if (nearBackdooms) {
          setBackdoomsOpen(true);
        } else if (nearAreaSur) {
          setAreaSurOpen(true);
        } else if (nearSeaPort) {
          setSeaPortTitle('Playa del Sur & Muelle de Alta Mar');
          setSeaPortOpen(true);
        } else if (nearBoutique) {
          setBoutiqueOpen(true);
        } else if (nearMusicVenue) {
          setRhythmOpen(true);
        } else if (nearNpc && pollenCount > 0) {
          setSellingNpc({ id: nearNpc.id, name: nearNpc.name });
        } else if (nearHighway) {
          tryEnterHighway();
        }
      } else if (e.key.toLowerCase() === 'g') {
        if (nearHighway) {
          e.preventDefault();
          tryEnterHighway();
        }
      } else if (e.key.toLowerCase() === 'h') {
        if (vehicleHud.drivingCar) {
          e.preventDefault();
          engineRef.current?.honkCar();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isActive,
    activeWeapon,
    ammoCount,
    vehicleHud,
    seaHud.ridingVesselSlug,
    nearLake,
    nearForest,
    nearPineTemple,
    nearLostForest,
    nearBackdooms,
    nearAreaSur,
    nearHighway,
    nearSeaPort,
    nearBoutique,
    nearMusicVenue,
    nearNpc,
    pollenCount,
    platformerOpen,
    fairgroundOpen,
    churchOpen,
    fishingOpen,
    huntingOpen,
    laCorachaOpen,
    inventoryOpen,
    dealershipOpen,
    highwayOpen,
    mineOpen,
    seaPortOpen,
    supermarketOpen,
    livestockOpen,
    boutiqueOpen,
    pineTempleOpen,
    lostForestOpen,
    backdoomsOpen,
    areaSurOpen,
    chatOpen,
    selectedChest,
    clanChestModalMode,
    selectedProp,
  ]);

  useEffect(() => {
    const intervalMs = clanMenuOpen ? 1000 : 30000;
    const t = window.setInterval(() => setHudClockTick((v) => v + 1), intervalMs);
    return () => window.clearInterval(t);
  }, [clanMenuOpen]);

  useEffect(() => {
    if (!clanMenuOpen) return;
    const close = () => setClanMenuOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [clanMenuOpen]);

  const formatChestCountdown = (respawnAt: string | null): string => {
    if (!respawnAt) return 'Espera';
    const diff = new Date(respawnAt).getTime() - Date.now();
    if (diff <= 0) return '¡Listo!';
    const totalSec = Math.floor(diff / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
    return `${s}s`;
  };

  const clanChestCooldownLabel = (() => {
    if (clanChest.available || !clanChest.respawnAt) return null;
    const diff = new Date(clanChest.respawnAt).getTime() - Date.now();
    if (diff <= 0) return null;
    return formatChestCountdown(clanChest.respawnAt);
  })();

  useEffect(() => {
    if (!canvasMountRef.current) return;
    const engine = new AlcalaMapEngine(canvasMountRef.current, {
      onSelectProperty: (p) => {
        setSelectedLandmark(null);
        setSelectedChest(null);
        if (p.slug.startsWith('ganaderia-parcela-')) {
          setSelectedProp(null);
          sfx.tap();
          if (!isNearParcel(p)) {
            onNotify?.(`Acércate a la entrada de ${p.name} para entrar y gestionarla`);
            return;
          }
          const switchingParcel =
            !livestockOpenRef.current || livestockPropIdRef.current !== p.id;
          if (switchingParcel) {
            engineRef.current?.enterLivestockParcel(p, false);
            setLivestockPropId(p.id);
            setLivestockTab('resumen');
            setLivestockSector('general');
          }
          setLivestockOpen(true);
          return;
        }
        setSelectedProp(p);
      },
      onSelectLivestockFacility: (prop, sector, facilityId) => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        sfx.tap();
        if (!isNearParcel(prop)) {
          onNotify?.(`Acércate a ${prop.name} para gestionar sus instalaciones`);
          return;
        }
        setLivestockPropId(prop.id);
        setLivestockTab(facilityId === 'almacen' ? 'cuidados' : 'ganado');
        setLivestockSector(sector);
        setLivestockFocusNonce((n) => n + 1);
        setLivestockOpen(true);
        engineRef.current?.focusLivestockSector(prop, sector);
      },
      onSelectLivestockAnimal: (prop, speciesId) => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        sfx.tap();
        if (!isNearParcel(prop)) {
          onNotify?.(`Acércate a ${prop.name} para gestionar tu ganado`);
          return;
        }
        const sector = LIVESTOCK_SPECIES_TO_SECTOR[speciesId];
        setLivestockPropId(prop.id);
        setLivestockTab('ganado');
        setLivestockSector(sector);
        setLivestockFocusNonce((n) => n + 1);
        setLivestockOpen(true);
        engineRef.current?.focusLivestockSector(prop, sector);
      },
      onEnterOwnedParcel: (prop) => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        sfx.tap();
        if (!isNearParcel(prop)) {
          engineRef.current?.focusCoordinates(prop.mapX, prop.mapY);
          onNotify?.(`Acércate a ${prop.name} para entrar dentro y gestionarla`);
          return;
        }
        engineRef.current?.enterLivestockParcel(prop, true);
        setLivestockPropId(prop.id);
        setLivestockTab('resumen');
        setLivestockSector('general');
        setLivestockOpen(true);
      },
      onSelectLandmark: (lm) => {
        setSelectedProp(null);
        setSelectedChest(null);
        if (lm.id === 'iglesia-victoria' || lm.id === 'iglesia-san-jorge') {
          if (!isNearSpot(lm.x, lm.y, 150)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.(`Acércate a la entrada de ${lm.name} para entrar`);
            return;
          }
          setSelectedLandmark(null);
          setActiveChurchName(lm.name);
          setActiveChurchKey('alcala');
          setChurchOpen(true);
          return;
        }
        if (lm.id === 'jerez-catedral') {
          if (!isNearSpot(lm.x, lm.y, 175)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate a la entrada de la Catedral de Jerez para entrar');
            return;
          }
          setSelectedLandmark(null);
          setActiveChurchName('Catedral de Jerez');
          setActiveChurchKey('jerez');
          setChurchOpen(true);
          return;
        }
        if (lm.id === 'la-coracha') {
          if (!isNearSpot(lm.x, lm.y, 150)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate a La Coracha para entrar');
            return;
          }
          setSelectedLandmark(null);
          setLaCorachaDefaultTab('fish');
          setLaCorachaOpen(true);
          return;
        }
        if (lm.id === 'cabana-caza') {
          if (!nearForestRef.current && !isNearSpot(HUNTING_CABIN_SPOT.x, HUNTING_CABIN_SPOT.y, 150)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate a la Cabaña del Pinar para cazar');
            return;
          }
          setSelectedLandmark(null);
          setHuntingOpen(true);
          return;
        }
        if (lm.id === 'concesionario') {
          if (!isNearSpot(CONCESIONARIO_SPOT.x, CONCESIONARIO_SPOT.y, 160)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate a la entrada del Concesionario para entrar');
            return;
          }
          setSelectedLandmark(null);
          setDealershipOpen(true);
          return;
        }
        if (lm.id === 'autovia-a375') {
          setSelectedLandmark(null);
          tryEnterHighway();
          return;
        }
        if (lm.id === 'mina-sierra') {
          if (!isNearSpot(MINE_SPOT.x, MINE_SPOT.y, 150)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate a la entrada de la Mina de la Sierra para entrar');
            return;
          }
          setSelectedLandmark(null);
          sfx.tap();
          setMineOpen(true);
          return;
        }
        if (lm.id === 'muelle-alta-mar' || lm.id === 'playa-sur') {
          if (
            !nearSeaPortRef.current &&
            !isNearSpot(OCEAN_PIER_TIP.x, OCEAN_PIER_TIP.y, 210) &&
            !isNearSpot(lm.x, lm.y, 180)
          ) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate al muelle o a la playa para entrar');
            return;
          }
          setSelectedLandmark(null);
          sfx.tap();
          setSeaPortTitle(lm.name);
          setSeaPortOpen(true);
          return;
        }
        if (lm.id === 'supermercado-mercadona') {
          if (!isNearSpot(SUPERMARKET_SPOT.x, SUPERMARKET_SPOT.y, 150)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate a la entrada del Supermercado Mercadona para entrar');
            return;
          }
          setSelectedLandmark(null);
          sfx.tap();
          setSupermarketOpen(true);
          return;
        }
        if (lm.id === 'mercadona-agro') {
          if (!isNearSpot(MERCADONA_AGRO_DOCK.x, MERCADONA_AGRO_DOCK.y, 180)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate al muelle de Mercadona Agro para entregar mercancía');
            return;
          }
          setSelectedLandmark(null);
          sfx.tap();
          engineRef.current?.focusCoordinates(MERCADONA_AGRO_DOCK.x, MERCADONA_AGRO_DOCK.y);
          setLivestockPropId(null);
          setLivestockTab('mercadona');
          setLivestockOpen(true);
          return;
        }
        if (lm.id === 'boutique-cristal') {
          if (!nearBoutiqueRef.current && !isNearSpot(lm.x, lm.y, 145)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate a la entrada de la Boutique Cristal para entrar');
            return;
          }
          setSelectedLandmark(null);
          sfx.tap();
          setBoutiqueOpen(true);
          return;
        }
        if (lm.id === 'pinar-profundo') {
          if (!nearPineTempleRef.current && !isNearSpot(SOUTH_PINE_SPOT.x, SOUTH_PINE_SPOT.y, 175)) {
            setSelectedLandmark(lm);
            sfx.tap();
            onNotify?.('Acércate a las ruinas del Gran Pinar para entrar en El Sendero del Ídolo');
            return;
          }
          setSelectedLandmark(null);
          sfx.tap();
          setPineTempleOpen(true);
          return;
        }
        if (lm.id === 'jerez-musica') {
          setSelectedLandmark(lm);
          sfx.tap();
          onNotify?.('Acércate a la entrada de Pasos al Ritmo en La Granja para jugar');
          return;
        }
        setSelectedLandmark(lm);
        if (lm.id === 'salon-juegos') {
          if (!isNearSpot(lm.x, lm.y, 150)) {
            sfx.tap();
            onNotify?.('Acércate a la entrada del Salón de Juegos para entrar');
            return;
          }
          onOpenSalon();
        }
      },
      onSelectChest: (c) => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setClanChestModalMode(null);
        setSelectedChest(c);
      },
      onSelectClanChest: () => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode('map');
      },
      onOpenPlatformer: () => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (!isNearSpot(PLATFORMER_PORTAL.x, PLATFORMER_PORTAL.y, 150)) {
          sfx.tap();
          onNotify?.('Acércate al portal de Mundo Saltarín para entrar');
          return;
        }
        setFairgroundOpen(false);
        setPlatformerOpen(true);
      },
      onOpenFairground: () => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (!isNearSpot(FAIRGROUND_SPOT.x, FAIRGROUND_SPOT.y, 220)) {
          sfx.tap();
          onNotify?.('Acércate al parque de Atracciones para entrar');
          return;
        }
        setPlatformerOpen(false);
        setFairgroundOpen(true);
      },
      onOpenHighway: () => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        tryEnterHighway();
      },
      onHighwayProximityChange: (near) => {
        setNearHighway(near);
      },
      onOpenFishing: (near) => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (!near) {
          sfx.tap();
          onNotify?.('Acércate al embarcadero del lago para pescar');
          return;
        }
        setFishingOpen(true);
      },
      onFishingProximityChange: (near) => {
        setNearLake(near);
      },
      onOpenHunting: (near) => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (!near) {
          sfx.tap();
          onNotify?.('Acércate a la Cabaña del Pinar para cazar');
          return;
        }
        setHuntingOpen(true);
      },
      onHuntingProximityChange: (near) => {
        setNearForest(near);
      },
      onOpenPineTemple: () => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (!nearPineTempleRef.current && !isNearSpot(SOUTH_PINE_SPOT.x, SOUTH_PINE_SPOT.y, 175)) {
          sfx.tap();
          onNotify?.('Acércate a las ruinas del Gran Pinar para entrar en El Sendero del Ídolo');
          return;
        }
        sfx.tap();
        setPineTempleOpen(true);
      },
      onPineTempleProximityChange: (near) => {
        setNearPineTemple(near);
      },
      onOpenLostForest: () => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (
          !nearLostForestRef.current &&
          !isNearSpot(LOST_FOREST_ENTRANCE_SPOT.x, LOST_FOREST_ENTRANCE_SPOT.y, 220)
        ) {
          sfx.tap();
          engineRef.current?.focusCoordinates(
            LOST_FOREST_ENTRANCE_SPOT.x,
            LOST_FOREST_ENTRANCE_SPOT.y,
          );
          onNotify?.(
            'El portal está al norte de Jerez (rodea Área Sur por el oeste). Acércate para cruzarlo o púlsalo de cerca.',
          );
          return;
        }
        sfx.tap();
        setLostForestOpen(true);
      },
      onLostForestProximityChange: (near) => {
        setNearLostForest(near);
      },
      onOpenBackdooms: () => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (
          !nearBackdoomsRef.current &&
          !isNearSpot(BACKDOOMS_ENTRANCE_SPOT.x, BACKDOOMS_ENTRANCE_SPOT.y, 220)
        ) {
          sfx.tap();
          engineRef.current?.focusCoordinates(
            BACKDOOMS_ENTRANCE_SPOT.x,
            BACKDOOMS_ENTRANCE_SPOT.y,
          );
          onNotify?.(
            'La entrada a Las BackDooms está en el claro amarillo cerca de Casa de la Laja.',
          );
          return;
        }
        sfx.tap();
        setBackdoomsOpen(true);
      },
      onBackdoomsProximityChange: (near) => {
        setNearBackdooms(near);
      },
      onOpenAreaSur: () => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (
          !nearAreaSurRef.current &&
          !isNearSpot(AREA_SUR_ENTRANCE_SPOT.x, AREA_SUR_ENTRANCE_SPOT.y, 290)
        ) {
          sfx.tap();
          engineRef.current?.focusCoordinates(
            AREA_SUR_ENTRANCE_SPOT.x,
            AREA_SUR_ENTRANCE_SPOT.y,
          );
          onNotify?.('Acércate a la entrada principal de Área Sur (cristaleras sur) para entrar.');
          return;
        }
        sfx.tap();
        setAreaSurOpen(true);
      },
      onAreaSurProximityChange: (near) => {
        setNearAreaSur(near);
      },
      onOpenSeaPort: () => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (!nearSeaPortRef.current && !isNearSpot(OCEAN_PIER_TIP.x, OCEAN_PIER_TIP.y, 210)) {
          sfx.tap();
          onNotify?.('Acércate al muelle o a la playa para entrar');
          return;
        }
        setSeaPortTitle('Playa del Sur & Muelle de Alta Mar');
        setSeaPortOpen(true);
      },
      onSeaProximityChange: (near) => {
        setNearSeaPort(near);
      },
      onNavigationProgress: (meters, route) => {
        setActiveNavRoute(route);
        setNavRemainingMeters(route ? meters : null);
      },
      onNavigationArrive: (destName) => {
        setActiveNavRoute(null);
        setNavRemainingMeters(null);
        onNotify?.(`Has llegado a ${destName}`);
      },
      onNavigationReroute: (nextRoute) => {
        setActiveNavRoute(nextRoute);
        setNavRemainingMeters(nextRoute.totalDistanceMeters);
      },
      onBoutiqueProximityChange: (near) => {
        setNearBoutique(near);
      },
      onOpenMusicVenue: (near) => {
        setSelectedProp(null);
        setSelectedLandmark(null);
        setSelectedChest(null);
        setClanChestModalMode(null);
        if (!near) {
          sfx.tap();
          onNotify?.('Acércate a la entrada de Pasos al Ritmo en La Granja para jugar');
          return;
        }
        setRhythmOpen(true);
      },
      onMusicVenueProximityChange: (near) => {
        setNearMusicVenue(near);
      },
      onSeaStateChange: (state) => {
        setSeaHud(state);
      },
      onNpcProximityChange: (npc) => {
        setNearNpc(npc);
      },
      onPlayerMove: (x, y, zone, extras) => {
        playerPosRef.current = { x, y };
        const nextBiome = detectMapAudioBiome(x, y, zone);
        setMapBiome((prev) => (prev === nextBiome ? prev : nextBiome));
        onMoveEmitRef.current(x, y, zone, extras);
      },
      onWalkSecond: () => {
        walkCbRef.current();
      },
      onNpcKilled: (method) => {
        npcKilledCbRef.current?.(method);
      },
      onHealthChange: (hp, maxHp) => {
        setHealth({ hp, maxHp });
        sendCombatRef.current({ type: 'combat:syncHp', hp });
      },
      onPlayerDied: () => {
        diedCbRef.current();
      },
      onLocalShot: (payload) => {
        sendCombatRef.current({ type: 'combat:shot', ...payload });
      },
      onLocalHitPlayer: (payload) => {
        sendCombatRef.current({ type: 'combat:hit', ...payload });
      },
      onVehicleStateChange: (state) => {
        setVehicleHud(state);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!onSubscribeRemoteMove) return;
    return onSubscribeRemoteMove((msg) => {
      if (msg.type === 'player:moved' && typeof msg.uid === 'string') {
        engineRef.current?.applyRemotePlayerMove({
          uid: msg.uid,
          posX: Number(msg.posX),
          posY: Number(msg.posY),
          yaw: typeof msg.yaw === 'number' ? msg.yaw : undefined,
          carId: typeof msg.carId === 'number' ? msg.carId : null,
          carColor: typeof msg.carColor === 'string' ? msg.carColor : null,
          carName: typeof msg.carName === 'string' ? msg.carName : null,
          carHeading: typeof msg.carHeading === 'number' ? msg.carHeading : undefined,
          vesselSlug:
            typeof msg.vesselSlug === 'string'
              ? msg.vesselSlug
              : msg.vesselSlug === null
                ? null
                : undefined,
          vesselHeading:
            typeof msg.vesselHeading === 'number' ? msg.vesselHeading : undefined,
        });
      } else if (msg.type === 'player:activity' && typeof msg.uid === 'string') {
        engineRef.current?.applyRemotePlayerActivity(
          msg.uid,
          typeof msg.activity === 'string' ? msg.activity : null,
        );
      } else if (msg.type === 'player:emote' && typeof msg.uid === 'string') {
        engineRef.current?.playRemoteEmote(
          msg.uid,
          typeof msg.emote === 'string' ? msg.emote : null,
        );
      }
    });
  }, [onSubscribeRemoteMove]);

  useEffect(() => {
    if (!onSubscribeShark) return;
    return onSubscribeShark((msg) => {
      if (msg.type === 'shark:state' && msg.shark && typeof msg.shark === 'object') {
        engineRef.current?.applyServerSharkState(msg.shark as OceanSharkState);
      } else if (
        msg.type === 'shark:bite' &&
        typeof msg.targetUid === 'string' &&
        typeof msg.damage === 'number' &&
        typeof msg.hp === 'number'
      ) {
        engineRef.current?.applyServerSharkBite({
          targetUid: msg.targetUid,
          damage: msg.damage,
          hp: msg.hp,
          x: Number(msg.x ?? 0),
          y: Number(msg.y ?? 0),
        });
      }
    });
  }, [onSubscribeShark]);

  useEffect(() => {
    if (!onSubscribeChat) return;
    return onSubscribeChat((msg) => {
      engineRef.current?.showPlayerSpeech(msg.userId, msg.body, msg.id, 22.0);
    });
  }, [onSubscribeChat]);

  useEffect(() => {
    let lastProtectedToastAt = 0;
    return onSubscribeCombat((msg) => {
      if (
        msg.type === 'combat:shot' &&
        typeof msg.shooterUid === 'string' &&
        typeof msg.x === 'number' &&
        typeof msg.y === 'number' &&
        typeof msg.angle === 'number' &&
        typeof msg.weaponType === 'string'
      ) {
        engineRef.current?.spawnRemotePlayerShot(
          msg.shooterUid,
          msg.x,
          msg.y,
          msg.angle,
          msg.weaponType,
        );
      } else if (
        msg.type === 'combat:damaged' &&
        typeof msg.targetUid === 'string' &&
        typeof msg.hp === 'number' &&
        typeof msg.damage === 'number'
      ) {
        engineRef.current?.applyRemoteDamageEvent({
          targetUid: msg.targetUid,
          attackerUid: typeof msg.attackerUid === 'string' ? msg.attackerUid : '',
          attackerName: typeof msg.attackerName === 'string' ? msg.attackerName : 'Vecino',
          hp: msg.hp,
          damage: msg.damage,
        });
      } else if (
        msg.type === 'combat:killed' &&
        typeof msg.victimUid === 'string' &&
        typeof msg.killerUid === 'string'
      ) {
        engineRef.current?.applyRemoteKillEvent({
          victimUid: msg.victimUid,
          victimName: typeof msg.victimName === 'string' ? msg.victimName : 'Vecino',
          killerUid: msg.killerUid,
          killerName: typeof msg.killerName === 'string' ? msg.killerName : 'Vecino',
        });
      } else if (
        msg.type === 'combat:protected' &&
        typeof msg.targetUid === 'string'
      ) {
        const text =
          typeof msg.message === 'string' && msg.message.trim()
            ? msg.message.trim()
            : 'Protección por actividad';
        engineRef.current?.applyProtectedHitEvent({
          targetUid: msg.targetUid,
          targetName: typeof msg.targetName === 'string' ? msg.targetName : undefined,
          activity: typeof msg.activity === 'string' ? msg.activity : null,
          message: text,
        });
        const now = performance.now();
        if (now - lastProtectedToastAt > 1200) {
          lastProtectedToastAt = now;
          onNotify?.(text);
        }
      }
    });
  }, [onSubscribeCombat]);

  useEffect(() => {
    engineRef.current?.updateState(
      profile,
      properties,
      chests,
      clanChest,
      remotePlayers,
      wallet.pendingIncome > 0,
      myUid,
      shopItems,
      myClanName,
      myClanColor,
    );
    engineRef.current?.syncOwnedCars(cars);
    if (selectedProp) {
      const fresh = properties.find((p) => p.id === selectedProp.id);
      if (fresh) setSelectedProp(fresh);
    }
  }, [profile, properties, chests, clanChest, remotePlayers, wallet.pendingIncome, myUid, cars, shopItems, myClanName, myClanColor]);

  const refreshLivestockSummaries = useCallback(async () => {
    try {
      const res = await authFetch('/api/livestock/summaries');
      if (!res.ok) return;
      const json = (await res.json()) as { summaries?: LivestockParcelSummary[] };
      if (Array.isArray(json.summaries)) {
        setLivestockSummaries(json.summaries);
        engineRef.current?.setLivestockSummaries(json.summaries);
      }
    } catch {
      // ignore transient network errors during background livestock sync
    }
  }, []);

  const livestockPropsSig = properties
    .filter((p) => p.slug.startsWith('ganaderia-parcela-'))
    .map((p) => `${p.id}:${p.ownerUserId ?? ''}:${p.ownerName ?? ''}:${p.level}`)
    .join('|');

  useEffect(() => {
    void refreshLivestockSummaries();
    if (!isActive) return;
    const t = window.setInterval(() => {
      void refreshLivestockSummaries();
    }, 22000);
    return () => window.clearInterval(t);
  }, [isActive, livestockPropsSig, refreshLivestockSummaries]);

  useEffect(() => {
    if (livestockSummaries.length > 0) {
      engineRef.current?.setLivestockSummaries(livestockSummaries);
    }
  }, [livestockSummaries]);

  useEffect(() => {
    if (isActive && focusProperty && engineRef.current) {
      engineRef.current.refreshSize();
      if (focusProperty.slug.startsWith('ganaderia-parcela-')) {
        setSelectedProp(null);
        if (isNearParcel(focusProperty)) {
          engineRef.current.enterLivestockParcel(focusProperty, false);
          setLivestockPropId(focusProperty.id);
          setLivestockTab('resumen');
          setLivestockSector('general');
          setLivestockOpen(true);
        } else {
          engineRef.current.focusCoordinates(focusProperty.mapX, focusProperty.mapY);
          onNotify?.(`Acércate a ${focusProperty.name} para entrar y gestionarla`);
        }
      } else {
        engineRef.current.focusZone(focusProperty.zone as ZoneId);
        setSelectedProp(focusProperty);
      }
      onFocusHandled();
    }
  }, [isActive, focusProperty]);

  useEffect(() => {
    if (isActive && focusTarget && engineRef.current) {
      engineRef.current.refreshSize();
      engineRef.current.focusCoordinates(focusTarget.x, focusTarget.y);
      onFocusTargetHandled?.();
    }
  }, [isActive, focusTarget, onFocusTargetHandled]);

  useEffect(() => {
    if (humorQuotes.length === 0) return;
    const timer = window.setInterval(() => {
      setActiveQuote(humorQuotes[Math.floor(Math.random() * humorQuotes.length)]);
    }, 11000);
    return () => window.clearInterval(timer);
  }, [humorQuotes]);

  const isMine = selectedProp?.ownerUserId === profile.userId;
  const isOtherOwned = selectedProp?.ownerUserId !== null && selectedProp && !isMine;
  const isLocked = selectedProp ? profile.level < selectedProp.unlockLevel && !selectedProp.ownerUserId : false;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#D9E8F2] select-none">
      <EyeOpeningTransition onComplete={() => {}} />
      <div ref={canvasMountRef} className="block w-full h-full touch-none" />

      {/* Top-left Investigar dropdown (oculto dentro de parcela ganadera) */}
      {!livestockOpen && (
        <div className="absolute top-3 left-3 z-20 pointer-events-auto">
          <div className="relative">
            <InvestigarDropdown
              engineRef={engineRef}
              showUpdateTab={showUpdateTab}
              onOpenUpdates={onOpenUpdates}
              cars={cars}
              platformerProgress={platformerProgress}
            />
          </div>
        </div>
      )}

      {/* Top-right Player Health Bar & Mini Chests + Clan Chest Dropdown (oculto dentro de parcela) */}
      {!livestockOpen && (
        <div className={`absolute top-3 right-3 pointer-events-auto ${clanMenuOpen ? 'z-30' : 'z-20'}`}>
        <div
          className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/95 border shadow-md min-h-[38px] transition ${
            health.hp <= 30 ? 'border-red-500 bg-red-50/95' : 'border-[#E7E0D3]'
          }`}
          title="Tu barra de vida. Si caes en combate perderás el 25% de tus monedas."
        >
          <Heart
            className={`w-4 h-4 shrink-0 transition-transform ${
              health.hp <= 30
                ? 'text-red-600 fill-red-600 animate-bounce'
                : 'text-rose-500 fill-rose-500'
            }`}
          />
          <div className="flex flex-col w-28 sm:w-36">
            <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-[#241E1A] font-mono-num leading-tight">
              <span>VIDA</span>
              <span>
                {health.hp}/{health.maxHp}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#E5DEC7] overflow-hidden mt-0.5">
              <div
                className={`h-full transition-all duration-300 ${
                  health.hp > 50
                    ? 'bg-emerald-500'
                    : health.hp > 25
                    ? 'bg-amber-500'
                    : 'bg-red-600'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, (health.hp / health.maxHp) * 100))}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 mt-1 pt-1 border-t border-[#E7E0D3]/60 text-[9px] font-mono-num font-bold text-[#5C5147]">
              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-0.5" title="Cofres diarios abiertos / totales">
                  <Gift className="w-3 h-3 text-[#B45309]" />
                  <span>{chests.filter((c) => c.kind !== 'hourly' && !c.available).length}/{chests.filter((c) => c.kind !== 'hourly').length}</span>
                </div>
                <div className="flex items-center gap-0.5" title="Cofres horarios abiertos / totales">
                  <Gift className="w-3 h-3 text-[#0E7490]" />
                  <span>{chests.filter((c) => c.kind === 'hourly' && !c.available).length}/{chests.filter((c) => c.kind === 'hourly').length}</span>
                </div>
                <div className="flex items-center gap-0.5" title="Cofre de Clanes abierto / total">
                  <Shield className={`w-3 h-3 ${clanChest.available ? 'text-purple-600' : 'text-slate-400'}`} />
                  <span>{clanChest.available ? '0/1' : '1/1'}</span>
                </div>
              </div>

              {/* Dropdown with Clan Chest + countdown timers for all daily & hourly chests */}
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    sfx.tap();
                    setClanMenuOpen((v) => !v);
                  }}
                  className="touch-none w-5 h-5 -m-0.5 rounded hover:bg-purple-100 text-purple-600 flex items-center justify-center transition"
                  title="Ver tiempos de cofres y cofre de clanes"
                  aria-label="Ver tiempos de cofres y cofre de clanes"
                >
                  <ChevronDown className={`w-3 h-3 transition-transform ${clanMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {clanMenuOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-full right-12 sm:right-14 mt-1.5 w-60 sm:w-64 max-w-[calc(100vw-4.75rem)] rounded-xl bg-white/98 border border-[#E7E0D3] shadow-2xl p-2 space-y-2 z-30 max-h-80 overflow-y-auto"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        sfx.tap();
                        setClanMenuOpen(false);
                        setClanChestModalMode('hud');
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 transition flex items-center gap-2"
                    >
                      <span
                        className={`text-[10px] font-mono-num font-bold shrink-0 px-1.5 py-0.5 rounded-md ${
                          clanChest.available ? 'bg-emerald-100 text-emerald-700' : 'bg-purple-100 text-purple-700'
                        }`}
                      >
                        {clanChest.available ? '¡Listo!' : clanChestCooldownLabel || 'Espera'}
                      </span>
                      <span className="flex items-center gap-1.5 truncate">
                        <Shield className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Cofre de Clanes</span>
                      </span>
                    </button>

                    <div className="border-t border-[#E7E0D3]/70 pt-1.5 space-y-1">
                      <div className="flex items-center justify-between px-1 text-[9px] font-bold uppercase tracking-wider text-[#92400E]">
                        <span className="flex items-center gap-1">
                          <Gift className="w-3 h-3 text-[#B45309]" />
                          Cofres diarios (10:00 h)
                        </span>
                        <span className="font-mono-num">
                          {chests.filter((c) => c.kind !== 'hourly' && c.available).length}/
                          {chests.filter((c) => c.kind !== 'hourly').length}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {[...chests]
                          .filter((c) => c.kind !== 'hourly')
                          .sort((a, b) => a.slotIndex - b.slotIndex)
                          .map((c, idx) => {
                            const zoneLabel = ZONES.find((z) => z.id === c.zone)?.shortName ?? c.zone;
                            const ready = c.available || (c.respawnAt ? new Date(c.respawnAt).getTime() <= Date.now() : false);
                            return (
                              <div
                                key={c.id}
                                className="flex items-center gap-2 px-2 py-1 rounded-lg bg-[#F7F3EB]/80 text-[10px]"
                              >
                                <span
                                  className={`font-mono-num font-bold shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded ${
                                    ready ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100/80 text-[#B45309]'
                                  }`}
                                >
                                  {!ready && <Clock className="w-2.5 h-2.5" />}
                                  {ready ? '¡Listo!' : formatChestCountdown(c.respawnAt)}
                                </span>
                                <span className="truncate font-semibold text-[#241E1A]">
                                  #{idx + 1} · {zoneLabel}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    <div className="border-t border-[#E7E0D3]/70 pt-1.5 space-y-1">
                      <div className="flex items-center justify-between px-1 text-[9px] font-bold uppercase tracking-wider text-[#0E7490]">
                        <span className="flex items-center gap-1">
                          <Gift className="w-3 h-3 text-[#0E7490]" />
                          Cofres horarios (1h)
                        </span>
                        <span className="font-mono-num">
                          {chests.filter((c) => c.kind === 'hourly' && c.available).length}/
                          {chests.filter((c) => c.kind === 'hourly').length}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {[...chests]
                          .filter((c) => c.kind === 'hourly')
                          .sort((a, b) => a.slotIndex - b.slotIndex)
                          .map((c, idx) => {
                            const zoneLabel = ZONES.find((z) => z.id === c.zone)?.shortName ?? c.zone;
                            const ready = c.available || (c.respawnAt ? new Date(c.respawnAt).getTime() <= Date.now() : false);
                            return (
                              <div
                                key={c.id}
                                className="flex items-center gap-2 px-2 py-1 rounded-lg bg-cyan-50/80 text-[10px]"
                              >
                                <span
                                  className={`font-mono-num font-bold shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded ${
                                    ready ? 'bg-emerald-100 text-emerald-700' : 'bg-cyan-100 text-[#0E7490]'
                                  }`}
                                >
                                  {!ready && <Clock className="w-2.5 h-2.5" />}
                                  {ready ? '¡Listo!' : formatChestCountdown(c.respawnAt)}
                                </span>
                                <span className="truncate font-semibold text-[#241E1A]">
                                  #{idx + 1} · {zoneLabel}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* Subtle humor banner */}
      {!livestockOpen && activeQuote && (
        <div className="hidden sm:block absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none max-w-md px-4 py-1.5 rounded-xl bg-[#241E1A]/88 text-white text-xs text-center shadow-md">
          «{activeQuote}»
        </div>
      )}

      {/* Pending passive income pill CTA (mobile top-14, desktop bottom stack) */}
      {!livestockOpen && wallet.pendingIncome > 0 && (
        <button
          onClick={onCollectIncome}
          disabled={busyKey === 'collect'}
          className={`touch-none sm:hidden absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-2.5 rounded-xl bg-[#3F5A36] text-white text-xs font-bold shadow-lg border border-white/40 hover:bg-[#32492B] transition whitespace-nowrap min-h-[42px]`}
        >
          Recoger +{wallet.pendingIncome.toLocaleString('es-ES')} GZC
        </button>
      )}

      {/* Vehicle Steal / Exit HUD, Sea Vessel HUD, Fishing, Hunting, Sea Port & Desktop Bottom-Center CTA Stack */}
      {!livestockOpen && (vehicleHud.drivingCar || vehicleHud.nearbyCar || seaHud.ridingVesselSlug || nearLake || nearForest || nearPineTemple || nearLostForest || nearBackdooms || nearAreaSur || nearSeaPort || nearBoutique || nearMusicVenue || (nearNpc && pollenCount > 0) || wallet.pendingIncome > 0) && (
        <div
          className={`absolute bottom-2.5 sm:bottom-3 left-[116px] right-[64px] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-none ${
            !vehicleHud.drivingCar && !vehicleHud.nearbyCar && !seaHud.ridingVesselSlug && !nearLake && !nearForest && !nearPineTemple && !nearLostForest && !nearBackdooms && !nearAreaSur && !nearSeaPort && !nearBoutique && !nearMusicVenue && !(nearNpc && pollenCount > 0) ? 'hidden sm:flex' : ''
          }`}
        >
          {seaHud.ridingVesselSlug ? (
            <div className="pointer-events-auto flex flex-nowrap items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-2xl bg-[#0C4A6E]/95 text-white border border-sky-300/40 shadow-xl">
              <div className="flex items-center gap-1.5 px-0.5 sm:px-1 shrink-0">
                <Anchor className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="hidden sm:inline text-xs font-bold truncate max-w-[140px]">
                  {seaHud.ridingVesselName}
                </span>
                <span className="text-[11px] sm:text-xs font-mono-num font-bold text-sky-200 bg-white/10 px-1.5 sm:px-2 py-0.5 rounded-lg whitespace-nowrap">
                  {seaHud.speedKmh} <span className="text-[9px] opacity-80">km/h</span>
                </span>
                {seaHud.sharkImmune && (
                  <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300 bg-emerald-950/60 px-1.5 py-0.5 rounded-md border border-emerald-400/30">
                    <Shield className="w-3 h-3" />
                    Anti-tiburón
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.jumpSeaWave()}
                className="touch-none px-2 sm:px-2.5 h-8 sm:h-9 rounded-xl bg-sky-500/30 hover:bg-sky-500/45 text-sky-100 border border-sky-300/40 text-xs font-bold flex items-center justify-center gap-1 transition shrink-0"
                title="Saltar ola (tecla Espacio)"
              >
                <Waves className="w-3.5 h-3.5" />
                <span>Saltar</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.dismountSeaVessel(true)}
                className="touch-none px-2.5 sm:px-3.5 h-8 sm:h-9 rounded-xl bg-gradient-to-r from-red-600 to-rose-700 hover:brightness-110 active:scale-95 text-white text-[11px] sm:text-xs font-bold shadow-md border border-red-400/45 flex items-center justify-center gap-1 transition whitespace-nowrap shrink-0"
                title="Volver a la orilla (tecla E)"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Orilla</span>
                <span className="hidden sm:inline">Desembarcar</span>
                <span className="hidden sm:inline text-[10px] opacity-80 font-mono-num">[E]</span>
              </button>
            </div>
          ) : vehicleHud.drivingCar ? (
            <div className="pointer-events-auto flex flex-nowrap items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 rounded-2xl bg-[#18181B]/94 text-white border border-white/20 shadow-xl">
              <div className="flex items-center gap-1.5 px-0.5 sm:px-1 shrink-0">
                <span
                  className="hidden sm:inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-white/50"
                  style={{ backgroundColor: vehicleHud.drivingCar.color }}
                />
                <span className="hidden sm:inline text-xs font-bold truncate max-w-[140px]">
                  {vehicleHud.drivingCar.name}
                </span>
                <span className="text-[11px] sm:text-xs font-mono-num font-bold text-amber-300 bg-white/10 px-1.5 sm:px-2 py-0.5 rounded-lg whitespace-nowrap">
                  {vehicleHud.drivingCar.speedKmh} <span className="text-[9px] opacity-80">km/h</span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.honkCar()}
                className="touch-none px-2 sm:px-2.5 h-8 sm:h-9 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-400/40 text-xs font-bold flex items-center justify-center gap-1 transition shrink-0"
                title="Tocar claxon (tecla H)"
                aria-label="Tocar bocina"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Bocina</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.exitDrivenCar()}
                className="touch-none px-2.5 sm:px-3.5 h-8 sm:h-9 rounded-xl bg-gradient-to-r from-red-600 to-rose-700 hover:brightness-110 active:scale-95 text-white text-[11px] sm:text-xs font-bold shadow-md border border-red-400/45 flex items-center justify-center gap-1 transition whitespace-nowrap shrink-0"
                title="Bajar del coche (tecla E)"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Bajar</span>
                <span className="hidden sm:inline">Bajar del coche</span>
                <span className="hidden sm:inline text-[10px] opacity-80 font-mono-num">[E]</span>
              </button>
            </div>
          ) : vehicleHud.nearbyCar ? (
            <button
              type="button"
              onClick={() => engineRef.current?.stealNearbyCar()}
              className="touch-none pointer-events-auto px-3 sm:px-4 h-10 sm:h-11 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-110 active:scale-95 text-white text-xs font-bold shadow-xl border border-amber-200/50 flex items-center gap-1.5 sm:gap-2 transition whitespace-nowrap"
              title="Robar / subir al coche (tecla E)"
            >
              <Car className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">
                {vehicleHud.nearbyCar.isParked ? 'Subir' : 'Robar coche'}
              </span>
              <span className="hidden sm:inline">
                {vehicleHud.nearbyCar.isParked ? 'Subir al coche' : 'Robar coche'} ·{' '}
                {vehicleHud.nearbyCar.name}
              </span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-black/25 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearLake ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setFishingOpen(true);
              }}
              className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-gradient-to-r from-[#0E7490] to-[#0369A1] hover:brightness-110 active:scale-95 text-white text-xs font-bold shadow-xl border border-cyan-200/60 flex items-center gap-2 transition whitespace-nowrap"
              title="Lanzar caña de pescar (tecla E)"
            >
              <Anchor className="w-4 h-4 shrink-0 text-cyan-200" />
              <span>Pescar en el lago</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-black/25 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearForest ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setHuntingOpen(true);
              }}
              className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-gradient-to-r from-[#2B5329] to-[#1E3B20] hover:brightness-110 active:scale-95 text-white text-xs font-bold shadow-xl border border-emerald-300/50 flex items-center gap-2 transition whitespace-nowrap"
              title="Cazar en el pinar (tecla E)"
            >
              <Crosshair className="w-4 h-4 shrink-0 text-emerald-300" />
              <span>Cazar en el Pinar</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-black/25 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearPineTemple ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setPineTempleOpen(true);
              }}
              className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-gradient-to-r from-[#92400E] via-[#B45309] to-[#78350F] hover:brightness-110 active:scale-95 text-amber-50 text-xs font-bold shadow-xl border border-amber-300/60 flex items-center gap-2 transition whitespace-nowrap"
              title="Entrar en El Sendero del Ídolo 3D (tecla E)"
            >
              <Compass className="w-4 h-4 shrink-0 text-amber-300" />
              <span>Sendero del Ídolo 3D</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-black/25 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearAreaSur ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setAreaSurOpen(true);
              }}
              className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-gradient-to-r from-[#0F172A] via-[#1E3A5F] to-[#0F172A] hover:brightness-110 active:scale-95 text-amber-100 text-xs font-bold shadow-xl border border-amber-400/70 flex items-center gap-2 transition whitespace-nowrap"
              title="Entrar al Centro Comercial Área Sur 3D (tecla E)"
            >
              <ShoppingBag className="w-4 h-4 shrink-0 text-amber-400" />
              <span>Entrar a Área Sur 3D</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-black/25 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearBackdooms ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setBackdoomsOpen(true);
              }}
              className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-gradient-to-r from-[#2c250b] via-[#544714] to-[#1e1907] hover:brightness-110 active:scale-95 text-amber-100 text-xs font-bold shadow-xl border border-amber-300/70 flex items-center gap-2 transition whitespace-nowrap"
              title="Entrar en Las BackDooms (tecla E)"
            >
              <DoorOpen className="w-4 h-4 shrink-0 text-amber-300" />
              <span>Entrar en Las BackDooms</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-black/25 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearLostForest ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setLostForestOpen(true);
              }}
              className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-gradient-to-r from-[#0F2A1D] via-[#1B4332] to-[#0A1F16] hover:brightness-110 active:scale-95 text-emerald-50 text-xs font-bold shadow-xl border border-emerald-300/60 flex items-center gap-2 transition whitespace-nowrap"
              title="Entrar en El Bosque Perdido: El Corazón del Bosque (tecla E)"
            >
              <Trees className="w-4 h-4 shrink-0 text-amber-300" />
              <span>Explorar El Bosque Perdido</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-black/25 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearSeaPort ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setSeaPortTitle('Playa del Sur & Muelle de Alta Mar');
                setSeaPortOpen(true);
              }}
              className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#0369A1] hover:brightness-110 active:scale-95 text-white text-xs font-bold shadow-xl border border-sky-200/60 flex items-center gap-2 transition whitespace-nowrap"
              title="Abrir Muelle de Alta Mar y Playa del Sur (tecla E)"
            >
              <Anchor className="w-4 h-4 shrink-0 text-amber-300" />
              <span>Puerto & Surf 3D</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-black/25 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearBoutique ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setBoutiqueOpen(true);
              }}
              className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-[#18181B] hover:bg-[#27272A] active:scale-95 text-amber-100 text-xs font-bold shadow-xl border border-amber-400/60 flex items-center gap-2 transition whitespace-nowrap"
              title="Entrar en Boutique Cristal · Moda Alcalá (tecla E)"
            >
              <ShoppingBag className="w-4 h-4 shrink-0 text-amber-300" />
              <span>Entrar en Boutique Cristal</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearMusicVenue ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setRhythmOpen(true);
              }}
              className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-[#0D0A1A] hover:bg-[#1A1230] active:scale-95 text-white text-xs font-bold shadow-xl border border-amber-400/70 flex items-center gap-2 transition whitespace-nowrap"
              title="Entrar en Pasos al Ritmo (tecla E)"
            >
              <Music className="w-4 h-4 shrink-0 text-amber-300" />
              <span>Pasos al Ritmo</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-mono-num">
                [E]
              </span>
            </button>
          ) : nearNpc && pollenCount > 0 ? (
            (() => {
              const offerPrice = getNpcPollenUnitPrice(nearNpc.id);
              const tier = getPollenOfferTier(offerPrice);
              const tierAccent =
                tier === 'high'
                  ? 'text-emerald-300'
                  : tier === 'low'
                    ? 'text-rose-300'
                    : 'text-amber-300';
              return (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    setSellingNpc({ id: nearNpc.id, name: nearNpc.name });
                  }}
                  className="touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl bg-[#241E1A] hover:bg-[#352C26] active:scale-95 text-amber-200 text-xs font-bold shadow-xl border border-amber-400/50 flex items-center gap-2 transition whitespace-nowrap"
                  title={`Vender polen a ${nearNpc.name} (${offerPrice} GZC/g, tecla E)`}
                >
                  <Leaf className="w-4 h-4 shrink-0 text-amber-300" />
                  <span>
                    {nearNpc.name}: <span className={`font-mono-num ${tierAccent}`}>{offerPrice} GZC/g</span> ({pollenCount}g)
                  </span>
                  <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-mono-num">
                    [E]
                  </span>
                </button>
              );
            })()
          ) : null}

          {nearHighway && (
            <button
              type="button"
              onClick={tryEnterHighway}
              className={`touch-none pointer-events-auto px-4 h-10 sm:h-11 rounded-2xl text-white text-xs font-extrabold shadow-xl border flex items-center gap-2 transition active:scale-95 whitespace-nowrap ${
                vehicleHud.drivingCar?.isOwned
                  ? 'bg-gradient-to-r from-blue-600 to-emerald-600 hover:brightness-110 border-emerald-300/70'
                  : 'bg-gradient-to-r from-rose-700 to-amber-700 hover:brightness-110 border-amber-300/50'
              }`}
              title="Carrera Online · Solo o multijugador hasta 4 jugadores (tecla G)"
            >
              <Gauge className="w-4 h-4 shrink-0" />
              <span>
                {vehicleHud.drivingCar?.isOwned
                  ? 'Entrar a Carrera Online (+200 km/h)'
                  : vehicleHud.drivingCar
                    ? 'Carrera Online: prohibido coche robado'
                    : 'Carrera Online: requiere tu coche propio'}
              </span>
              {vehicleHud.drivingCar?.isOwned && (
                <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-black/25 text-[10px] font-mono-num">
                  [G]
                </span>
              )}
            </button>
          )}

          {wallet.pendingIncome > 0 && (
            <button
              onClick={onCollectIncome}
              disabled={busyKey === 'collect'}
              className="touch-none pointer-events-auto hidden sm:inline-flex items-center px-4 py-2.5 rounded-xl bg-[#3F5A36] text-white text-xs font-bold shadow-lg border border-white/40 hover:bg-[#32492B] transition whitespace-nowrap min-h-[42px]"
            >
              Recoger +{wallet.pendingIncome.toLocaleString('es-ES')} GZC
            </button>
          )}
        </div>
      )}

      {/* Bottom-left Dynamic Floating Virtual Joystick (visible fuera de parcela o en Ver 3D) */}
      {(!livestockOpen || !livestockExpanded) && (
        <div className="absolute bottom-[max(0.25rem,env(safe-area-inset-bottom))] left-[max(0.25rem,env(safe-area-inset-left))] z-10">
          <VirtualJoystick onMove={(dx, dy) => engineRef.current?.setJoystick(dx, dy)} />
        </div>
      )}

      {/* Compact camera zoom/rotate inside livestock mode (no combat/chat clutter) */}
      {livestockOpen && (
        <div
          className={`absolute right-2.5 z-20 flex flex-col gap-1 bg-white/95 rounded-lg p-1 border border-[#E7E0D3] shadow-md transition-all ${
            livestockExpanded ? 'top-2' : 'bottom-4'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              const next = engineRef.current?.cycleCameraPreset() || 'lejos';
              setCameraPreset(next);
            }}
            className="touch-none w-8 h-8 rounded-md flex flex-col items-center justify-center hover:bg-[#F7F3EB] text-[#241E1A] transition active:scale-95"
            aria-label={`Cambiar cámara (${cameraPreset})`}
            title={`Cámara: ${
              cameraPreset === 'cerca'
                ? 'Cerca'
                : cameraPreset === 'lejos'
                ? 'Lejos'
                : 'Medio'
            } (clic para alternar: Cerca / Medio / Lejos)`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="text-[7px] font-bold uppercase tracking-tighter leading-none mt-0.5 text-[#C2522C]">
              {cameraPreset === 'cerca' ? 'Cerca' : cameraPreset === 'lejos' ? 'Lejos' : 'Medio'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.rotateCamera(Math.PI / 4)}
            className="touch-none w-8 h-8 rounded-md flex items-center justify-center hover:bg-[#F7F3EB] text-[#241E1A]"
            aria-label="Rotar cámara 3D"
            title="Rotar cámara 3D (Q / R)"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom-right map actions & compact combat icons (oculto dentro de parcela ganadera) */}
      {!livestockOpen && (
        <div className="absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3.5 z-20 flex flex-col items-end gap-1.5">
          {/* Compact vertical combat icon stack (only shown when combatOpen is true) */}
          {combatOpen && (
            <div className="flex flex-col items-end gap-1.5 animate-fadeIn">
              {/* Shoot icon button */}
              <button
                type="button"
                onClick={handleFire}
                className="touch-none w-11 h-11 rounded-xl bg-gradient-to-br from-red-600 to-rose-700 active:scale-95 text-white shadow-lg border border-red-400/50 flex items-center justify-center hover:brightness-110 transition select-none"
                title={`Disparar (${activeWeapon}) · tecla Espacio o F`}
                aria-label="Disparar"
              >
                <Flame className="w-5 h-5" />
              </button>

              {/* Weapon selector icon button with compact ammo badge */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    setWeaponMenuOpen((v) => !v);
                  }}
                  className="touch-none relative w-11 h-11 rounded-xl bg-white/95 border border-[#E7E0D3] shadow-md text-[#C2522C] flex items-center justify-center hover:bg-white transition"
                  title={`Arma: ${activeWeapon} (${ammoCount} balas)`}
                  aria-label="Cambiar arma"
                >
                  <Target className="w-5 h-5" />
                  <span className="absolute -top-1.5 -left-1.5 px-1 min-w-[18px] h-[16px] rounded-md bg-[#241E1A] text-white text-[9px] font-mono-num font-bold leading-[16px] text-center shadow-xs">
                    {ammoCount}
                  </span>
                </button>

                {weaponMenuOpen && (
                  <div className="absolute bottom-0 right-full mr-2 w-48 rounded-2xl bg-white/98 border border-[#E7E0D3] shadow-2xl p-2 space-y-1 z-30">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6B5B45] border-b border-[#E7E0D3]/60 flex items-center justify-between">
                      <span>Armas</span>
                      <span>{ammoCount} balas</span>
                    </div>
                    {[
                      { id: 'pistola' as const, name: 'Pistola chispa', dmg: '1 dmg' },
                      { id: 'escopeta' as const, name: 'Escopeta caza', dmg: 'x3 balines' },
                      { id: 'fusil' as const, name: 'Fusil táctico', dmg: '1.5 dmg' },
                      { id: 'bazoca' as const, name: 'Lanzacohetes', dmg: '5 dmg área' },
                    ].map((w) => {
                      const isOwned =
                        w.id === 'pistola' ||
                        ownedWeapons.some((ow) => ow.effectValue === w.id);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          disabled={!isOwned}
                          onClick={() => {
                            sfx.tap();
                            setActiveWeapon(w.id);
                            setWeaponMenuOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between transition ${
                            activeWeapon === w.id
                              ? 'bg-[#C2522C]/10 text-[#C2522C] font-bold'
                              : isOwned
                              ? 'text-[#241E1A] hover:bg-[#F7F3EB]'
                              : 'text-[#9E9182] opacity-40 cursor-not-allowed'
                          }`}
                        >
                          <span>{w.name}</span>
                          <span className="text-[10px] font-mono-num font-normal">{isOwned ? w.dmg : 'Tienda'}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5 bg-white/95 rounded-xl p-1 border border-[#E7E0D3] shadow-md">
            {/* Small Pistol button placed directly above the new camera button */}
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setCombatOpen((prev) => !prev);
              }}
              className={`touch-none w-9 h-9 rounded-lg flex items-center justify-center transition active:scale-95 ${
                combatOpen
                  ? 'bg-red-50 text-red-600 border border-red-300 shadow-xs'
                  : 'hover:bg-[#F7F3EB] text-[#241E1A]'
              }`}
              aria-label={combatOpen ? 'Guardar arma' : 'Sacar arma'}
              title={
                combatOpen
                  ? 'Guardar arma (ocultar controles de combate para limpiar pantalla)'
                  : 'Sacar arma / abrir controles de combate'
              }
            >
              <PistolIcon className="w-4 h-4" />
            </button>

            {/* Single camera button with 3 presets: cerca, medio, lejos */}
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                const next = engineRef.current?.cycleCameraPreset() || 'lejos';
                setCameraPreset(next);
              }}
              className="touch-none relative w-9 h-9 rounded-lg flex flex-col items-center justify-center hover:bg-[#F7F3EB] text-[#241E1A] transition active:scale-95"
              aria-label={`Cambiar vista de cámara (actual: ${cameraPreset})`}
              title={`Cámara: ${
                cameraPreset === 'cerca'
                  ? 'Cerca (Zoom 1.65)'
                  : cameraPreset === 'lejos'
                  ? 'Lejos (Panorámica 0.55)'
                  : 'Medio (Normal 1.05)'
              } · Clic para alternar (Cerca / Medio / Lejos)`}
            >
              <Camera className="w-4 h-4" />
              <span className="text-[7.5px] font-bold uppercase tracking-tighter leading-none mt-0.5 text-[#C2522C]">
                {cameraPreset === 'cerca' ? 'Cerca' : cameraPreset === 'lejos' ? 'Lejos' : 'Medio'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.rotateCamera(Math.PI / 4)}
              className="touch-none w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[#F7F3EB] text-[#241E1A] transition active:scale-95"
              aria-label="Rotar cámara 3D"
              title="Rotar cámara 3D (Q / R)"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                if (engineRef.current) {
                  setWorldMapPlayerState(engineRef.current.getPlayerNavState());
                }
                setWorldMapOpen(true);
              }}
              className={`touch-none w-9 h-9 rounded-lg flex items-center justify-center transition active:scale-95 ${
                activeNavRoute
                  ? 'bg-sky-50 text-sky-700 border border-sky-300 shadow-xs'
                  : 'hover:bg-[#F7F3EB] text-[#241E1A]'
              }`}
              aria-label="Abrir mapa del mundo"
              title="Mapa mundial y navegación (M)"
            >
              <MapIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setChatOpen(true);
              }}
              className="touch-none w-9 h-9 rounded-lg flex items-center justify-center bg-[#241E1A] hover:bg-[#3A2F29] text-amber-200 transition active:scale-95"
              aria-label="Hablar en tiempo real"
              title="Hablar en tiempo real con los vecinos"
            >
              <MessageSquare className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              sfx.tap();
              setInventoryOpen(true);
            }}
            className="touch-none relative w-11 h-11 rounded-xl bg-[#241E1A] border border-amber-400/50 shadow-lg flex items-center justify-center text-amber-300 hover:bg-[#342C26] active:scale-95 transition"
            aria-label="Abrir inventario"
            title="Inventario (armas, balas, peces y objetos)"
          >
            <Backpack className="w-5 h-5" />
            {totalInventoryBadge > 0 && (
              <span className="absolute -top-1.5 -left-1.5 px-1 min-w-[18px] h-[16px] rounded-md bg-[#0E7490] text-white text-[9px] font-mono-num font-bold leading-[16px] text-center shadow-xs border border-cyan-200/40">
                {totalInventoryBadge}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Property bottom sheet */}
      {selectedProp && (
        <div className="fixed inset-x-0 bottom-0 sm:inset-auto sm:bottom-6 sm:left-1/2 sm:-translate-x-1/2 z-40 sm:w-[440px] max-w-full bg-white rounded-t-3xl sm:rounded-2xl border border-[#E7E0D3] shadow-2xl overflow-hidden">
          <div className="relative h-36 bg-[#E5DEC7]">
            <img
              src={getPropertyImage(selectedProp.imageKey)}
              alt={selectedProp.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
            <button
              onClick={() => setSelectedProp(null)}
              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"
              aria-label="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="absolute bottom-3 left-4 right-4 text-white">
              <div className="text-xs text-white/85">
                {selectedProp.category} · Nv.{selectedProp.level}/{getPropertyMaxLevel(selectedProp)}
              </div>
              <h3 className="font-display text-xl font-bold">{selectedProp.name}</h3>
            </div>
          </div>

          <div className="p-5 space-y-3">
            <p className="text-sm text-[#4F443A] leading-relaxed">{selectedProp.description}</p>
            <p className="text-xs italic text-[#7B6956]">«{selectedProp.humorTag}»</p>

            <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
              <div className="rounded-xl bg-[#F7F3EB] p-3">
                <div className="text-[#6B5B45]">Propietario</div>
                <div className="font-bold text-[#241E1A] mt-0.5 truncate">
                  {isMine
                    ? `Tú (${PROPERTY_LEVEL_NAMES[selectedProp.level - 1] ?? `Nivel ${selectedProp.level}`})`
                    : selectedProp.ownerName ?? 'Disponible'}
                </div>
              </div>
              <div className="rounded-xl bg-[#EDF3EB] p-3">
                <div className="text-[#3F5A36]">Ingresos pasivos</div>
                <div className="font-mono-num font-bold text-[#23361D] mt-0.5 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  +{selectedProp.currentIncomePerHour} GZC/h
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <div className="font-mono-num">
                <div className="text-[11px] text-[#6B5B45]">
                  {isMine ? 'Siguiente reforma' : 'Precio'}
                </div>
                <div className="text-lg font-bold text-[#241E1A]">
                  {isMine
                    ? selectedProp.upgradeCost
                      ? `${selectedProp.upgradeCost.toLocaleString('es-ES')} GZC`
                      : 'Máximo'
                    : `${selectedProp.effectivePrice.toLocaleString('es-ES')} GZC`}
                </div>
              </div>

              {isMine ? (
                <div className="flex items-center gap-2">
                  {profile.safehousePropertyId === selectedProp.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProp(null);
                        onEnterSafehouse?.(selectedProp);
                      }}
                      className="px-3.5 py-3 rounded-xl bg-[#241E1A] text-amber-200 text-xs font-bold hover:bg-[#352C26] transition min-h-[44px] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Home className="w-4 h-4" />
                      <span>Entrar a casa</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSetSafehouse?.(selectedProp.id)}
                      disabled={busyKey === `safe-${selectedProp.id}`}
                      className="px-3.5 py-3 rounded-xl border border-[#3F5A36]/40 bg-[#EDF3EB] text-[#2B4323] text-xs font-bold hover:bg-[#E1ECE0] disabled:opacity-50 transition min-h-[44px] whitespace-nowrap"
                    >
                      Usar piso franco
                    </button>
                  )}
                  <button
                    onClick={() => onUpgradeProperty(selectedProp.id)}
                    disabled={
                      !selectedProp.upgradeCost ||
                      totalFunds < selectedProp.upgradeCost ||
                      busyKey === `upg-${selectedProp.id}`
                    }
                    className="px-4 py-3 rounded-xl bg-[#3F5A36] text-white text-xs font-bold hover:bg-[#32492B] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] transition min-h-[44px] whitespace-nowrap"
                  >
                    {!selectedProp.upgradeCost
                      ? `Máximo (${selectedProp.level}/${getPropertyMaxLevel(selectedProp)})`
                      : `Mejorar Nv.${selectedProp.level + 1}`}
                  </button>
                </div>
              ) : isOtherOwned ? (
                selectedProp.ownerUserId && onVisitHouse ? (
                  <button
                    type="button"
                    onClick={() => {
                      const uid = selectedProp.ownerUserId!;
                      const pid = selectedProp.id;
                      setSelectedProp(null);
                      sfx.tap();
                      onVisitHouse(uid, pid);
                    }}
                    className="px-4 py-3 rounded-xl bg-[#2E4B3E] hover:bg-[#233A30] text-white text-xs font-bold transition flex items-center gap-1.5 min-h-[44px] whitespace-nowrap"
                  >
                    <Home className="w-4 h-4" />
                    <span>Visitar casa</span>
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-[#6B5B45] bg-[#F7F3EB] px-4 py-2.5 rounded-xl">
                    Ya tiene dueño
                  </span>
                )
              ) : (
                <button
                  onClick={() => onBuyProperty(selectedProp.id)}
                  disabled={
                    isLocked ||
                    totalFunds < selectedProp.effectivePrice ||
                    busyKey === `buy-${selectedProp.id}`
                  }
                  className="px-5 py-3 rounded-xl bg-[#C2522C] text-white text-sm font-bold hover:bg-[#A64220] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] transition flex items-center gap-1.5 min-h-[44px]"
                >
                  {isLocked && <Lock className="w-4 h-4" />}
                  <span>
                    {isLocked ? `Nivel ${selectedProp.unlockLevel}` : 'Comprar'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sell pollen to nearby NPC modal (uses snapshot so NPC walking away never soft-locks input) */}
      {sellingNpc && pollenCount > 0 && (() => {
        const activeNpc = sellingNpc;
        const unitPrice = getNpcPollenUnitPrice(activeNpc.id);
        const tier = getPollenOfferTier(unitPrice);
        const tierLabel =
          tier === 'high'
            ? 'Oferta alta'
            : tier === 'low'
              ? 'Oferta baja'
              : 'Precio justo';
        const tierClasses =
          tier === 'high'
            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
            : tier === 'low'
              ? 'bg-rose-100 text-rose-800 border-rose-300'
              : 'bg-amber-100 text-amber-800 border-amber-300';
        const pricePct = Math.round(
          ((unitPrice - POLLEN_MIN_SELL_PRICE) /
            Math.max(1, POLLEN_MAX_SELL_PRICE - POLLEN_MIN_SELL_PRICE)) *
            100,
        );
        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-3 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSellingNpc(null);
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E7E0D3] shadow-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                    <Leaf className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#241E1A] leading-tight">
                      Trato con {activeNpc.name}
                    </h3>
                    <p className="text-xs text-[#6B5B45]">
                      Llevas {pollenCount}g · Rango hoy: {POLLEN_MIN_SELL_PRICE}–{POLLEN_MAX_SELL_PRICE} GZC/g
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSellingNpc(null)}
                  className="w-8 h-8 rounded-lg hover:bg-[#F7F3EB] text-[#6B5B45] flex items-center justify-center"
                  aria-label="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl border border-[#E7E0D3] bg-[#FBF8F3] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#6B5B45]">Oferta de {activeNpc.name}</span>
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${tierClasses}`}>
                    {tierLabel}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono-num text-2xl font-extrabold text-[#241E1A]">
                    {unitPrice} <span className="text-xs font-semibold text-[#6B5B45]">GZC/g</span>
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-[#4F443A]">
                    Todo: {(unitPrice * pollenCount).toLocaleString('es-ES')} GZC
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E7E0D3] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      tier === 'high' ? 'bg-emerald-500' : tier === 'low' ? 'bg-rose-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.max(8, pricePct)}%` }}
                  />
                </div>
              </div>

              <p className="text-xs text-[#6B5B45] leading-relaxed">
                Cada vecino ofrece un precio distinto al día (cambia a las 10:00 h). Compara ofertas antes de vender toda tu cosecha.
              </p>

              <div className="grid grid-cols-3 gap-2">
                {[1, Math.min(5, pollenCount), pollenCount]
                  .filter((v, idx, arr) => v >= 1 && arr.indexOf(v) === idx)
                  .map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      disabled={busyKey === 'sell-pollen'}
                      onClick={async () => {
                        try {
                          await onSellPollen?.(qty, activeNpc.id);
                        } finally {
                          setSellingNpc(null);
                        }
                      }}
                      className="py-2.5 px-2 rounded-xl bg-[#241E1A] hover:bg-[#362D27] disabled:opacity-50 text-amber-200 transition font-mono-num min-h-[50px] flex flex-col items-center justify-center leading-tight gap-0.5"
                    >
                      <span className="text-xs font-bold">
                        {qty === pollenCount && qty > 1 ? `Todo (${qty}g)` : `${qty}g`}
                      </span>
                      <span className="text-[10px] text-amber-100/80">
                        +{(qty * unitPrice).toLocaleString('es-ES')}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Landmark info modal */}
      {selectedLandmark && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 w-[355px] max-w-[92vw] rounded-2xl bg-white border border-[#E7E0D3] shadow-2xl p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              {selectedLandmark.humor.includes('PRÓXIMAMENTE') && (
                <span className="inline-block mb-1.5 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black tracking-wider uppercase">
                  Próximamente
                </span>
              )}
              <h4 className="font-display text-lg font-bold text-[#241E1A]">{selectedLandmark.name}</h4>
              <p className="text-sm text-[#4F443A] mt-1 leading-relaxed">{selectedLandmark.humor}</p>
            </div>
            <button
              onClick={() => setSelectedLandmark(null)}
              className="p-1.5 rounded-lg hover:bg-[#F7F3EB] text-[#6B5B45]"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
      {/* CS-style treasure chest modal */}
      {selectedChest && (
        <ChestOpenModal
          chest={selectedChest}
          onClose={() => setSelectedChest(null)}
          onOpenChest={onOpenChest}
        />
      )}

      {/* Daily Clan Cosmetics Chest modal */}
      {clanChestModalMode && (
        <ClanChestModal
          clanChest={clanChest}
          cosmetics={clanCosmetics}
          openedFromMap={clanChestModalMode === 'map'}
          onClose={() => setClanChestModalMode(null)}
          onOpenClanChest={onOpenClanChest}
        />
      )}

      {/* Side-scrolling Platformer World (Mundo Saltarín) */}
      {platformerOpen && (
        <PlatformerWorldModal
          profile={profile}
          myUid={myUid}
          progress={platformerProgress}
          coopRooms={coopRooms}
          onClose={() => setPlatformerOpen(false)}
          onCompleteLevel={onCompletePlatformerLevel}
          onSendCoopMessage={onSendCoopMessage}
          onSubscribeCoop={onSubscribeCoop}
        />
      )}

      {/* Parque de Atracciones (Fairground dodge mini-games) */}
      {fairgroundOpen && (
        <FairgroundModal
          onClose={() => setFairgroundOpen(false)}
          onRefreshState={() => onRefreshState?.()}
          onNotify={(text) => onNotify?.(text)}
        />
      )}
      </Suspense>

      {/* Discreet Active Route Bar on World HUD */}
      {activeNavRoute && !worldMapOpen && (
        <div className="fixed top-[68px] sm:top-[76px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 rounded-xl bg-[#0d1822]/92 border border-sky-400/45 shadow-xl px-3 py-1.5 text-white max-w-[90vw]">
          <Navigation className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <div className="min-w-0 leading-tight">
            <div className="text-[11.5px] font-semibold truncate">{activeNavRoute.destinationName}</div>
            <div className="text-[10px] text-sky-200 font-mono">
              {navRemainingMeters ?? activeNavRoute.totalDistanceMeters} m
              {activeNavRoute.usesUnderseaTunnel ? ' · Túnel A-375' : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              engineRef.current?.clearNavigationRoute();
            }}
            className="ml-1 w-6 h-6 rounded-md bg-white/10 hover:bg-red-500/30 flex items-center justify-center text-slate-200 transition shrink-0"
            aria-label="Cancelar ruta"
            title="Cancelar ruta"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <Suspense fallback={null}>
      {/* Interactive AAA World Map */}
      {worldMapOpen && (
        <WorldMapModal
          playerX={worldMapPlayerState.x}
          playerY={worldMapPlayerState.y}
          playerYaw={worldMapPlayerState.yaw}
          activeRoute={activeNavRoute}
          remainingDistanceMeters={navRemainingMeters}
          properties={properties}
          onClose={() => setWorldMapOpen(false)}
          onStartRoute={(route) => {
            sfx.tap();
            engineRef.current?.setNavigationRoute(route);
            onNotify?.(`Ruta trazada hacia ${route.destinationName}`);
          }}
          onCancelRoute={() => {
            sfx.tap();
            engineRef.current?.clearNavigationRoute();
            onNotify?.('Ruta cancelada');
          }}
        />
      )}

      {/* Iglesias de Alcalá: Victoria y San Jorge (Devoción y ofrendas pasivas) */}
      {churchOpen && (
        <ChurchModal
          churchName={activeChurchName}
          churchKey={activeChurchKey}
          balance={totalFunds}
          currentUserId={profile.userId}
          onClose={() => setChurchOpen(false)}
          onRefreshState={() => onRefreshState?.()}
          onNotify={(text) => onNotify?.(text)}
        />
      )}

      {/* Lago de La Coracha (Sistema de Pesca) */}
      {fishingOpen && (
        <FishingModal
          open={fishingOpen}
          nearPier={nearLake}
          fishingGear={fishingGear}
          onClose={() => setFishingOpen(false)}
          onCatchSuccess={(nextState, caught) => {
            onApplyState?.(nextState);
            onNotify?.(
              `¡Pescado ${caught.species.name} (${caught.species.rarityLabel}) · +${caught.valueGzc} GZC en La Coracha!`,
            );
          }}
          onGearStateSync={(nextGear) => onGearStateSync?.(nextGear)}
          shopOpen={laCorachaOpen}
          onOpenGearShop={() => {
            setLaCorachaDefaultTab('gear');
            setLaCorachaOpen(true);
          }}
          onNotify={(text) => onNotify?.(text)}
          onSendWs={onSendCoopMessage}
          onSubscribeFishing={onSubscribeFishing}
        />
      )}

      {/* Pinar de Alcalá (Sistema de Caza 3-5 disparos según escopeta) */}
      {huntingOpen && (
        <HuntingModal
          open={huntingOpen}
          nearCabin={nearForest}
          huntingGear={huntingGear}
          onClose={() => setHuntingOpen(false)}
          onHuntSuccess={(nextState, caught) => {
            onApplyState?.(nextState);
            onNotify?.(
              `¡Cazado ${caught.species.name} (${caught.species.rarityLabel}) · +${caught.valueGzc} GZC en La Coracha!`,
            );
          }}
          onHuntGearSync={(nextGear) => onHuntGearSync?.(nextGear)}
          shopOpen={laCorachaOpen}
          onOpenHuntShop={() => {
            setLaCorachaDefaultTab('hunt-gear');
            setLaCorachaOpen(true);
          }}
          onNotify={(text) => onNotify?.(text)}
        />
      )}

      {/* Gran Pinar del Sur · El Sendero del Ídolo 3D (Templo / Bola Gigante) */}
      {pineTempleOpen && (
        <PineTempleModal
          open={pineTempleOpen}
          shirtColor={profile.shirtColor}
          hatStyle={profile.hatStyle}
          onClose={() => setPineTempleOpen(false)}
          onStateSync={(nextState) => onApplyState?.(nextState)}
          onNotify={(text) => onNotify?.(text)}
        />
      )}

      {/* Norte de Jerez · El Bosque Perdido: El Corazón del Bosque */}
      {lostForestOpen && (
        <LostForestModal
          open={lostForestOpen}
          balance={totalFunds}
          onClose={() => {
            setLostForestOpen(false);
            engineRef.current?.placePlayerAtLostForestExit();
          }}
          onApplyState={(nextState) => onApplyState?.(nextState)}
          onNotify={(text) => onNotify?.(text)}
        />
      )}

      {/* Costa Este · Las BackDooms (Terror en 1ª persona con reset diario 10:00 Europe/Madrid) */}
      {backdoomsOpen && (
        <BackdoomsModal
          open={backdoomsOpen}
          balance={totalFunds}
          onClose={() => {
            setBackdoomsOpen(false);
            engineRef.current?.placePlayerAtBackdoomsExit();
            onRefreshState?.();
          }}
          onBalanceSync={() => {
            onRefreshState?.();
          }}
          onNotify={(text) => onNotify?.(text)}
        />
      )}

      {/* Centro Comercial Área Sur (Jerez) — Interior 3D de 3 plantas */}
      {areaSurOpen && (
        <AreaSurModal
          open={areaSurOpen}
          balance={totalFunds}
          myUid={myUid}
          myAppearance={{
            nickname: profile.nickname,
            shirtColor: profile.shirtColor,
            hatStyle: profile.hatStyle,
            accessory: profile.accessory || 'ninguno',
            pantsColor: shopItems.find((s) => s.effectType === 'pants' && s.equipped)?.effectValue || '#1e293b',
            outfitStyle: shopItems.find((s) => s.effectType === 'outfit' && s.equipped)?.effectValue || 'default',
          }}
          onSendWs={onSendCoopMessage}
          onSubscribeAreaSur={onSubscribeAreaSur}
          onClose={() => {
            setAreaSurOpen(false);
            engineRef.current?.placePlayerAtAreaSurExit();
          }}
          onApplyState={(nextState) => onApplyState?.(nextState)}
          onNotify={(text) => onNotify?.(text)}
        />
      )}

      {/* Lonja de La Coracha (Venta de peces y caza + Tiendas de Pesca y Caza) */}
      {laCorachaOpen && (
        <LaCorachaModal
          open={laCorachaOpen}
          fishInventory={fishInventory}
          huntInventory={huntInventory}
          fishingGear={fishingGear}
          huntingGear={huntingGear}
          balance={totalFunds}
          defaultTab={laCorachaDefaultTab}
          onClose={() => setLaCorachaOpen(false)}
          onSoldSuccess={(nextState, summary) => {
            onApplyState?.(nextState);
            onNotify?.(
              `Vendidos ${summary.soldCount} ${summary.soldCount === 1 ? 'ejemplar' : 'ejemplares'} en La Coracha: +${summary.totalGzc.toLocaleString('es-ES')} GZC`,
            );
          }}
          onGearUpdate={(nextState) => onApplyState?.(nextState)}
          onNotify={(text) => onNotify?.(text)}
        />
      )}

      {/* Concesionario de Alcalá */}
      {dealershipOpen && (
        <DealershipModal
          open={dealershipOpen}
          balance={totalFunds}
          ownedCars={cars}
          busyKey={busyKey}
          onBuyCar={async (slug) => {
            await onBuyCar?.(slug);
          }}
          onSelectCar={async (carId) => {
            await onSelectCar?.(carId);
          }}
          onSpawnCar={(car) => {
            engineRef.current?.spawnPlayerCar(car);
          }}
          onClose={() => setDealershipOpen(false)}
        />
      )}

      {/* Carrera Online (Solo / Multijugador hasta 4 jugadores en 1ª persona) */}
      {highwayOpen && (
        <HighwayModal
          drivingCar={vehicleHud.drivingCar}
          ownedCars={cars}
          currentUserId={profile.userId}
          currentUserUid={myUid}
          onClose={() => {
            setHighwayOpen(false);
            setJoinRaceRoomId(null);
          }}
          onApplyState={(next) => onApplyState?.(next)}
          onNotify={(text) => onNotify?.(text)}
          onSendWs={onSendCoopMessage}
          onSubscribeRace={onSubscribeRace}
          initialJoinRoomId={joinRaceRoomId}
          onConsumedJoinRoomId={() => setJoinRaceRoomId(null)}
        />
      )}

      {/* Mina de la Sierra — Cueva 3D compartida en 1ª persona */}
      {mineOpen && (
        <MineCaveModal
          open={mineOpen}
          onClose={() => setMineOpen(false)}
          onApplyState={(next) => onApplyState?.(next)}
          onNotify={(text) => onNotify?.(text)}
          onSendWs={onSendCoopMessage}
          onSubscribeMine={onSubscribeMine}
        />
      )}

      {/* Muelle de Alta Mar & Playa del Sur — Barcos, Motos de Agua, Surf & Regata 3D */}
      {seaPortOpen && (
        <SeaPortModal
          open={seaPortOpen}
          spotTitle={seaPortTitle}
          shirtColor={profile?.shirtColor}
          hatStyle={profile?.hatStyle}
          onClose={() => setSeaPortOpen(false)}
          onModeChange={setSeaPortMode}
          onLaunchMapVessel={(slug) => {
            engineRef.current?.launchSeaVessel(slug);
          }}
          onApplyState={(next) => onApplyState?.(next)}
          onNotify={(text) => onNotify?.(text)}
        />
      )}

      {/* Supermercado Mercadona — Arriba del Campo de Fútbol El Prado */}
      {supermarketOpen && (
        <SupermarketModal
          open={supermarketOpen}
          onClose={() => setSupermarketOpen(false)}
          onStateSync={(next) => onApplyState?.(next)}
        />
      )}

      {/* Explotaciones Ganaderas 3D & Muelle Agroalimentario Mercadona (Sur de Jerez) */}
      {livestockOpen && (
        <LivestockFarmModal
          open={livestockOpen}
          initialPropertyId={livestockPropId}
          initialTab={livestockTab}
          initialSector={livestockSector}
          focusNonce={livestockFocusNonce}
          profile={profile}
          wallet={wallet}
          properties={properties}
          summaries={livestockSummaries}
          busyKey={busyKey}
          onBuyProperty={onBuyProperty}
          onUpgradeProperty={onUpgradeProperty}
          onFocusSector={(prop, sector) => {
            setLivestockSector(sector);
            engineRef.current?.focusLivestockSector(prop, sector);
          }}
          onExpandedChange={setLivestockExpanded}
          onStateSync={(next) => {
            onApplyState?.(next);
            void refreshLivestockSummaries();
          }}
          onLivestockRefresh={() => {
            void refreshLivestockSummaries();
          }}
          onNotify={(text) => onNotify?.(text)}
          onClose={() => {
            engineRef.current?.exitLivestockParcel();
            setLivestockOpen(false);
            setLivestockSector('general');
            setLivestockExpanded(true);
          }}
        />
      )}

      {/* Boutique Cristal · Moda Alcalá — A la derecha del Mercadona */}
      {boutiqueOpen && (
        <BoutiqueModal
          open={boutiqueOpen}
          profile={profile}
          wallet={wallet}
          shopItems={shopItems}
          busyKey={busyKey}
          onBuyShopItem={(id) => onBuyShopItem?.(id)}
          onEquipShopItem={(id) => onEquipShopItem?.(id)}
          onUnequipShopItem={(id) => onUnequipShopItem?.(id)}
          onClose={() => setBoutiqueOpen(false)}
        />
      )}

      {/* Inventario en cuadrículas sin deslizar */}
      {inventoryOpen && (
        <InventoryModal
          open={inventoryOpen}
          profile={profile}
          ammoCount={ammoCount}
          activeWeapon={activeWeapon}
          shopItems={shopItems}
          passiveItems={passiveItems}
          clanCosmetics={clanCosmetics}
          fishInventory={fishInventory}
          fishingGear={fishingGear}
          huntInventory={huntInventory}
          cars={cars}
          busyKey={busyKey}
          onSelectWeapon={(w) => {
            sfx.tap();
            setActiveWeapon(w);
          }}
          onSpawnCar={(car) => {
            engineRef.current?.spawnPlayerCar(car);
          }}
          onSelectCar={(carId) => {
            sfx.tap();
            void onSelectCar?.(carId);
          }}
          onServiceCar={onServiceCar}
          onFocusDealership={() => {
            engineRef.current?.focusCoordinates(CONCESIONARIO_SPOT.x, CONCESIONARIO_SPOT.y);
          }}
          onClose={() => setInventoryOpen(false)}
        />
      )}

      {chatOpen && (
        <RealtimeChatModal
          onClose={() => setChatOpen(false)}
          onSendGlobalMessage={(text) => {
            void onSendChatMessage?.(text);
          }}
          onTriggerEmote={(emoteId) => {
            engineRef.current?.playSelfEmote(emoteId);
            onSendCombatMessage?.({ type: 'player:emote', emote: emoteId });
          }}
        />
      )}

      {rhythmOpen && (
        <RhythmBeatModal
          onClose={() => setRhythmOpen(false)}
          onApplyState={onApplyState}
          onNotify={onNotify}
        />
      )}
      </Suspense>
    </div>
  );
};
