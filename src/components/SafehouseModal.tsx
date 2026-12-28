import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Banknote,
  BedDouble,
  Car,
  Check,
  Droplets,
  Fuel,
  Gauge,
  Home,
  Leaf,
  Lock,
  Paintbrush,
  Pencil,
  Scissors,
  ShieldCheck,
  Sparkles,
  Sprout,
  Vault,
  Wrench,
  X,
} from 'lucide-react';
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
  GROW_POLLEN_YIELD_MAX,
  GROW_POLLEN_YIELD_MIN,
  GROW_SEED_COST,
  GROW_WATER_DURATION_MS,
  GROW_WATER_THRESHOLD_PCT,
  POLLEN_DAILY_SELL_CAP,
  POLLEN_MAX_SELL_PRICE,
  POLLEN_MIN_SELL_PRICE,
  ZONES,
  computeAdvancedPotState,
  computeCarServiceCost,
  computeEffectiveCarStats,
  getGrowPotStageLabel,
} from '../shared/constants.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import type {
  CarWheelStyle,
  GrowPotInfo,
  PlayerCarInfo,
  PlayerProfile,
  PropertyInfo,
  WalletInfo,
} from '../shared/types.ts';
import { CarShowroom3D } from './CarShowroom3D.tsx';
import { GrowRoom3D } from './GrowRoom3D.tsx';
import { VaultRoom3D } from './VaultRoom3D.tsx';

type WorkshopCategory = 'paint' | 'wheels' | 'spoiler' | 'tint' | 'neon' | 'perf';

interface TuningDraft {
  part:
    | 'paint'
    | 'wheel'
    | 'rimColor'
    | 'spoiler'
    | 'neon'
    | 'tint'
    | 'engine'
    | 'suspension'
    | 'exhaust';
  value: string | number | null;
  label: string;
  price: number;
}

interface Props {
  open: boolean;
  property: PropertyInfo | null;
  initialView?: 'hub' | 'grow' | 'garage' | 'vault';
  profile: PlayerProfile;
  wallet: WalletInfo;
  growPots: GrowPotInfo[];
  cars?: PlayerCarInfo[];
  busyKey: string | null;
  onClose: () => void;
  onPlantPot: (slotIndex: number) => Promise<void>;
  onWaterPot: (slotIndex: number) => Promise<void>;
  onHarvestPot: (slotIndex: number) => Promise<number | null>;
  onSelectCar?: (carId: number) => Promise<void>;
  onUpgradeCar?: (
    carId: number,
    part: TuningDraft['part'],
    value: string | number | null,
  ) => Promise<void>;
  onServiceCar?: (carId: number, action: 'repair' | 'refuel' | 'full') => Promise<void>;
  onDepositVault?: (amount: number) => Promise<boolean>;
  onWithdrawVault?: (amount: number) => Promise<boolean>;
  onRenameProperty?: (propId: number, newName: string) => Promise<void>;
}

function formatDuration(ms: number): string {
  if (ms <= 0) return 'Lista';
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

export const SafehouseModal: React.FC<Props> = ({
  open,
  property,
  initialView = 'hub',
  profile,
  wallet,
  growPots,
  cars = [],
  busyKey,
  onClose,
  onPlantPot,
  onWaterPot,
  onHarvestPot,
  onSelectCar,
  onUpgradeCar,
  onServiceCar,
  onDepositVault,
  onWithdrawVault,
  onRenameProperty,
}) => {
  const [view, setView] = useState<'hub' | 'grow' | 'garage' | 'vault'>(initialView);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [selectedPotSlot, setSelectedPotSlot] = useState<number>(0);
  const [wateringSlot, setWateringSlot] = useState<number | null>(null);
  const [harvestPulseKey, setHarvestPulseKey] = useState(0);
  const [harvestPulseSlot, setHarvestPulseSlot] = useState<number | null>(null);
  const [selectedCarId, setSelectedCarId] = useState<number | null>(null);
  const [workshopTab, setWorkshopTab] = useState<WorkshopCategory>('paint');
  const [draft, setDraft] = useState<TuningDraft | null>(null);
  const [vaultMode, setVaultMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameInput, setRenameInput] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [vaultInput, setVaultInput] = useState<string>('');
  const [vaultTransferKey, setVaultTransferKey] = useState(0);
  const [vaultTransferDir, setVaultTransferDir] = useState<'deposit' | 'withdraw' | null>(null);
  const [pollenRemaining, setPollenRemaining] = useState<number>(POLLEN_DAILY_SELL_CAP);
  const [pollenCapReady, setPollenCapReady] = useState(false);
  const isPollenCapDone = pollenRemaining <= 0;
  const isPollenPracticeMode = isPollenCapDone || pollenCapReady;

  useEffect(() => {
    if (!open) return;
    setView(initialView ?? 'hub');
    setDraft(null);
    setVaultInput('');
    setVaultMode('deposit');
    setSelectedPotSlot(0);
    setIsRenaming(false);
    setRenameError(null);
    const timer = window.setInterval(() => setClockNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [open, initialView]);

  const handleSaveRename = async () => {
    if (!property) return;
    const clean = renameInput.trim().slice(0, 40);
    if (!clean) {
      setRenameError('El nombre no puede estar vacío.');
      return;
    }
    try {
      setIsSavingName(true);
      setRenameError(null);
      if (onRenameProperty) {
        await onRenameProperty(property.id, clean);
      } else {
        const res = await authFetch(`/api/properties/${property.id}/rename`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: clean }),
        });
        if (!res.ok) {
          const data = (await res.json()) as { error?: string };
          throw new Error(data.error || 'No se pudo cambiar el nombre.');
        }
      }
      sfx.win();
      setIsRenaming(false);
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : 'Error al guardar.');
    } finally {
      setIsSavingName(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void authFetch('/api/safehouse/pollen/status')
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          remaining?: number;
          practice?: boolean;
          capReadyToSell?: boolean;
        };
        if (cancelled) return;
        setPollenCapReady(Boolean(data.capReadyToSell));
        if (typeof data.remaining === 'number') setPollenRemaining(Math.max(0, data.remaining));
        else if (data.practice) setPollenRemaining(0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, view, profile.pollenGrams]);

  useEffect(() => {
    if (cars.length === 0) {
      setSelectedCarId(null);
      return;
    }
    if (!selectedCarId || !cars.some((c) => c.id === selectedCarId)) {
      const active = cars.find((c) => c.isActive) ?? cars[0];
      setSelectedCarId(active.id);
    }
  }, [cars, selectedCarId]);

  if (!open || !property) return null;

  const zoneMeta = ZONES.find((z) => z.id === property.zone);

  // Live local preview of pots between server updates
  const livePots = growPots.map((pot) => {
    if (pot.stage === 'empty' || !pot.plantedAt) return pot;
    const baseTime = pot.wateredAt ? new Date(pot.wateredAt) : new Date(pot.plantedAt);
    const computed = computeAdvancedPotState(
      {
        slotIndex: pot.slotIndex,
        stage: 'growing',
        plantedAt: new Date(pot.plantedAt),
        wateredAt: pot.wateredAt ? new Date(pot.wateredAt) : null,
        lastComputedAt: baseTime,
        progressMs: pot.progressMs,
        waterLevelPct: pot.waterLevelPct,
      },
      clockNow,
    );
    return computed.info;
  });

  const growingCount = livePots.filter((p) => p.stage !== 'empty' && !p.readyToHarvest).length;
  const readyCount = livePots.filter((p) => p.readyToHarvest).length;
  const needsWaterCount = livePots.filter((p) => p.needsWater).length;

  const growSummaryText =
    readyCount > 0
      ? `${readyCount} lista${readyCount > 1 ? 's' : ''} para cortar`
      : needsWaterCount > 0
        ? `${needsWaterCount} necesita${needsWaterCount > 1 ? 'n' : ''} agua`
        : growingCount > 0
          ? `${growingCount} en crecimiento`
          : '3 macetas vacías';

  const handleWaterClick = async (slotIndex: number) => {
    setSelectedPotSlot(slotIndex);
    setWateringSlot(slotIndex);
    sfx.tap();
    await onWaterPot(slotIndex);
    window.setTimeout(() => setWateringSlot((cur) => (cur === slotIndex ? null : cur)), 1400);
  };

  const handleHarvestClick = async (slotIndex: number) => {
    setSelectedPotSlot(slotIndex);
    const grams = await onHarvestPot(slotIndex);
    if (grams && grams > 0) {
      setHarvestPulseSlot(slotIndex);
      setHarvestPulseKey((k) => k + 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#161915] text-[#F4F1EA] select-none overflow-hidden">
      {/* Top Bar */}
      <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#1D211B] pt-safe">
        <div className="flex items-center gap-3 min-w-0">
          {view !== 'hub' ? (
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setDraft(null);
                onClose();
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] transition"
              aria-label="Salir al mapa"
              title="Salir directamente al mapa"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3F5A36] text-[#D9F99D]">
              <Home className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold leading-tight truncate text-white">
                {view === 'grow'
                  ? 'Cuarto de cultivo'
                  : view === 'garage'
                    ? 'Taller de coches'
                    : view === 'vault'
                      ? 'Caja fuerte privada'
                      : property.name}
              </h2>
              {view === 'hub' && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    setRenameInput(property.name);
                    setRenameError(null);
                    setIsRenaming(true);
                  }}
                  className="p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition shrink-0"
                  title="Cambiar nombre de la casa"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#D9F99D]" />
                </button>
              )}
            </div>
            <p className="text-xs text-[#B7BEB0] truncate">
              {view === 'grow'
                ? `${property.name} · 3 macetas interiores`
                : view === 'garage'
                  ? `${property.name} · Personalización y mecánica`
                  : view === 'vault'
                    ? `${property.name} · Dinero protegido ante muertes y robos`
                    : `Piso franco · ${zoneMeta?.name ?? property.zone}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-3 text-xs font-mono-num text-[#D7DDD0]">
            <span>{wallet.balance.toLocaleString('es-ES')} GZC</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              {Number(wallet.vaultBalance ?? 0).toLocaleString('es-ES')}
            </span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span className="text-amber-300 font-semibold">
              {profile.pollenGrams}g polen
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              onClose();
            }}
            className="flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition whitespace-nowrap"
          >
            <X className="h-4 w-4" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      {/* Mobile compact balance & vault strip */}
      <div className="sm:hidden shrink-0 flex items-center justify-between gap-2 px-4 py-2 bg-[#1A1E18] border-b border-white/5 text-[11px] font-mono-num text-[#D7DDD0]">
        <span>Efectivo: {wallet.balance.toLocaleString('es-ES')}</span>
        <span className="text-emerald-300 font-semibold">
          Caja: {Number(wallet.vaultBalance ?? 0).toLocaleString('es-ES')}
        </span>
        <span className="text-amber-300 font-semibold">{profile.pollenGrams}g</span>
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 pb-safe">
        {view === 'hub' ? (
          <div className="max-w-4xl mx-auto space-y-6">
            {/* House rename card right where circled by the user */}
            <div className="rounded-2xl bg-[#1E251B] border border-[#3D5236] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#374C30] border border-[#527248] text-[#D9F99D] flex items-center justify-center shrink-0 shadow-inner">
                  <Home className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-[#A7C499] uppercase tracking-wider flex items-center gap-1.5">
                    <span>Nombre de la casa</span>
                    <span className="text-white/20">·</span>
                    <span className="text-[#84947E] font-normal">{zoneMeta?.name ?? property.zone}</span>
                  </div>
                  <div className="text-base sm:text-lg font-bold text-white truncate font-display">
                    {property.name}
                  </div>
                </div>
              </div>

              {!isRenaming && (
                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    setRenameInput(property.name);
                    setRenameError(null);
                    setIsRenaming(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#374C30] hover:bg-[#46603E] active:scale-95 text-white text-xs font-bold transition flex items-center justify-center gap-2 shrink-0 border border-[#587B4E] shadow-sm min-h-[40px]"
                  title="Cambiar el nombre de tu casa"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#D9F99D]" />
                  <span>Cambiar nombre</span>
                </button>
              )}
            </div>

            {/* Inline Rename Form */}
            {isRenaming && (
              <div className="rounded-2xl bg-[#172015] border-2 border-emerald-500/70 p-4 sm:p-5 space-y-3 shadow-2xl animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Cambiar nombre de la casa</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsRenaming(false)}
                    className="p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={renameInput}
                    onChange={(e) => setRenameInput(e.target.value)}
                    maxLength={40}
                    placeholder="Escribe el nuevo nombre de la casa..."
                    className="flex-1 px-4 py-2.5 rounded-xl bg-black/40 border border-white/20 text-white text-sm focus:outline-none focus:border-emerald-400 placeholder:text-white/30"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSaveRename();
                      if (e.key === 'Escape') setIsRenaming(false);
                    }}
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleSaveRename()}
                      disabled={isSavingName || !renameInput.trim()}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm min-h-[40px]"
                    >
                      <Check className="w-4 h-4" />
                      <span>{isSavingName ? 'Guardando…' : 'Guardar nombre'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRenaming(false)}
                      className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white/80 text-xs font-semibold transition min-h-[40px]"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
                {renameError && (
                  <p className="text-xs text-rose-400 font-semibold">{renameError}</p>
                )}
                <p className="text-[11px] text-[#8C9A86]">
                  Este nombre se actualizará en tu mapa 3D, panel de negocios y a todos los jugadores conectados.
                </p>
              </div>
            )}
            {/* Atmospheric interior hero banner */}
            <div className="rounded-2xl bg-[#20261E] border border-white/10 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2 max-w-xl">
                <p className="text-xs font-medium text-[#A7C499]">Interior de tu piso franco</p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
                  Tu refugio privado en {zoneMeta?.name ?? property.zone}
                </h1>
                <p className="text-sm text-[#C4CCC0] leading-relaxed">
                  Elige una actividad dentro de casa. Cuida tus macetas interiores para cosechar
                  polen y véndeselo a los vecinos del pueblo cuando lo lleves encima.
                </p>
              </div>
              <div className="text-left sm:text-right font-mono-num shrink-0">
                <div className="text-xs text-[#9EA899]">Polen guardado</div>
                <div className="text-2xl font-bold text-amber-300">{profile.pollenGrams}g</div>
                <div className="text-[11px] text-[#9EA899] mt-0.5">
                  Venta en pueblo: {POLLEN_MIN_SELL_PRICE}–{POLLEN_MAX_SELL_PRICE} GZC/g
                </div>
              </div>
            </div>

            {/* Activities grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Active activity: Cultivo interior */}
              <button
                type="button"
                onClick={() => {
                  sfx.tap();
                  setView('grow');
                }}
                className="group text-left rounded-2xl bg-[#212B1E] hover:bg-[#273423] border border-[#4B6B40] p-5 sm:p-6 transition flex flex-col justify-between gap-4 min-h-[156px]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#3F5A36] text-[#D9F99D]">
                    <Leaf className="h-6 w-6" />
                  </div>
                  <span className="text-xs font-semibold text-amber-300">{growSummaryText}</span>
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    Plantación interior
                  </h3>
                  <p className="text-sm text-[#C2CEBC] mt-1 leading-relaxed">
                    3 macetas con crecimiento en tiempo real (5h). Riégalas cuando se sequen,
                    córtalas al madurar y guarda el polen en tu inventario.
                  </p>
                </div>
              </button>

              {/* Upcoming activity 1 */}
              <div className="rounded-2xl bg-[#1C201B] border border-white/10 p-5 sm:p-6 flex flex-col justify-between gap-4 min-h-[156px] opacity-70">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-[#C4CCC0]">
                    <BedDouble className="h-6 w-6" />
                  </div>
                  <span className="flex items-center gap-1 text-xs text-[#9EA899]">
                    <Lock className="h-3.5 w-3.5" />
                    Próximamente
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Zona de descanso</h3>
                  <p className="text-sm text-[#9EA899] mt-1 leading-relaxed">
                    Próxima actividad disponible para recuperar salud y descansar tras moverte por
                    Alcalá.
                  </p>
                </div>
              </div>

              {/* Active activity: Caja fuerte privada */}
              <button
                type="button"
                onClick={() => {
                  sfx.tap();
                  setVaultInput('');
                  setVaultMode('deposit');
                  setView('vault');
                }}
                className="group text-left rounded-2xl bg-[#1A2622] hover:bg-[#21312C] border border-emerald-500/45 p-5 sm:p-6 transition flex flex-col justify-between gap-4 min-h-[156px]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                    <Vault className="h-6 w-6" />
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-emerald-300">
                    {Number(wallet.vaultBalance ?? 0).toLocaleString('es-ES')} GZC
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Caja fuerte privada</h3>
                  <p className="text-sm text-[#BFD0C9] mt-1 leading-relaxed">
                    Guarda tus GazulCoins bajo llave para protegerlos de robos y muertes en la calle.
                  </p>
                </div>
              </button>

              {/* Active activity 2: Taller de coches */}
              <button
                type="button"
                onClick={() => {
                  sfx.tap();
                  setDraft(null);
                  setView('garage');
                }}
                className="group text-left rounded-2xl bg-[#24201A] hover:bg-[#2E281F] border border-amber-500/45 p-5 sm:p-6 transition flex flex-col justify-between gap-4 min-h-[156px]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                    <Wrench className="h-6 w-6" />
                  </div>
                  <span className="text-xs font-semibold text-amber-300">
                    {cars.length > 0
                      ? `${cars.length} coche${cars.length > 1 ? 's' : ''} en garaje`
                      : 'Sin coche aún'}
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Taller de coches</h3>
                  <p className="text-sm text-[#D6CEC2] mt-1 leading-relaxed">
                    Cambia la pintura, llantas, alerón, cristales y espejos tintados, neón y motor de
                    tu coche con vista en vivo.
                  </p>
                </div>
              </button>
            </div>
          </div>
        ) : view === 'grow' ? (
          <div className="max-w-5xl mx-auto space-y-4">
            {/* Header strip */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                  Cuarto de cultivo 3D
                </h1>
                <p className="text-xs text-[#B7BEB0] mt-0.5">
                  Arrastra para girar la cámara · Toca una maceta para seleccionarla · Riego ~{Math.round((GROW_WATER_DURATION_MS / 3600000) * 10) / 10}h
                </p>
              </div>
              <div className="text-xs font-mono-num text-[#D7DDD0] shrink-0">
                Semilla: {GROW_SEED_COST} GZC · Cosecha: {GROW_POLLEN_YIELD_MIN}–{GROW_POLLEN_YIELD_MAX}g
              </div>
            </div>

            {isPollenPracticeMode && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/60 bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-100">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
                <span>
                  {pollenCapReady ? (
                    <>
                      <strong>Cupo listo para vender · Cultivo pausado.</strong> Ya llevas suficiente polen para llegar a los {POLLEN_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy. Véndelo en el pueblo antes de plantar o cortar más.
                    </>
                  ) : (
                    <>
                      <strong>Cupo diario completado ({POLLEN_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC).</strong> No puedes plantar ni guardar más polen hoy; tus plantas listas se conservan intactas hasta las <strong>10:00</strong>.
                    </>
                  )}
                </span>
              </div>
            )}

            {/* Interactive 3D Grow Room Stage */}
            <div className="w-full h-[300px] sm:h-[360px] lg:h-[395px] rounded-2xl border border-white/10 overflow-hidden bg-[#141914] shadow-2xl">
              <GrowRoom3D
                pots={livePots}
                selectedSlot={selectedPotSlot}
                wateringSlot={wateringSlot}
                harvestPulseKey={harvestPulseKey}
                harvestPulseSlot={harvestPulseSlot}
                onSelectSlot={(slot) => {
                  sfx.tap();
                  setSelectedPotSlot(slot);
                }}
              />
            </div>

            {/* Compact 3-pot selector & action dock */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {livePots.map((pot) => {
                const isSelected = selectedPotSlot === pot.slotIndex;
                const isPlanting = busyKey === `pot-plant-${pot.slotIndex}`;
                const isWatering = busyKey === `pot-water-${pot.slotIndex}`;
                const isHarvesting = busyKey === `pot-harvest-${pot.slotIndex}`;
                const anyBusy = isPlanting || isWatering || isHarvesting;
                const canWater =
                  pot.stage !== 'empty' &&
                  !pot.readyToHarvest &&
                  pot.waterLevelPct < GROW_WATER_THRESHOLD_PCT;
                const isDry = pot.stage !== 'empty' && !pot.readyToHarvest && pot.waterLevelPct <= 0;

                return (
                  <div
                    key={pot.slotIndex}
                    onClick={() => setSelectedPotSlot(pot.slotIndex)}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition cursor-pointer ${
                      pot.readyToHarvest
                        ? isSelected
                          ? 'bg-[#29321F] border-amber-400 shadow-lg'
                          : 'bg-[#242B1E] border-amber-400/55 hover:border-amber-400/80'
                        : isDry
                          ? isSelected
                            ? 'bg-[#2B1F1C] border-red-400 shadow-lg'
                            : 'bg-[#241E1B] border-red-400/45'
                          : isSelected
                            ? 'bg-[#232B20] border-lime-400/75 shadow-lg'
                            : 'bg-[#1E241C] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">Maceta {pot.slotIndex + 1}</span>
                      <span
                        className={`font-semibold ${
                          pot.readyToHarvest
                            ? 'text-amber-300'
                            : isDry
                              ? 'text-red-300'
                              : pot.stage === 'empty'
                                ? 'text-[#8F998A]'
                                : 'text-[#A3E635]'
                        }`}
                      >
                        {getGrowPotStageLabel(pot.stage)}
                      </span>
                    </div>

                    {/* Meters */}
                    <div className="space-y-2 text-[11px] font-mono-num">
                      <div>
                        <div className="flex items-center justify-between text-[#D7DDD0] mb-1">
                          <span>Crecimiento</span>
                          <span>
                            {pot.stage === 'empty'
                              ? '—'
                              : pot.readyToHarvest
                                ? '100% · Lista'
                                : `${pot.progressPct}% · ${formatDuration(pot.remainingMs)}`}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-black/45 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              pot.readyToHarvest ? 'bg-amber-400' : 'bg-lime-500'
                            }`}
                            style={{ width: `${pot.progressPct}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[#D7DDD0] mb-1">
                          <span className="flex items-center gap-1">
                            <Droplets className="h-3 w-3 text-sky-400" />
                            Agua
                          </span>
                          <span
                            className={
                              isDry
                                ? 'text-red-300 font-bold'
                                : pot.needsWater
                                  ? 'text-amber-300'
                                  : 'text-sky-300'
                            }
                          >
                            {pot.stage === 'empty'
                              ? '—'
                              : isDry
                                ? '0% · En pausa'
                                : `${pot.waterLevelPct}%`}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-black/45 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              pot.waterLevelPct > 35
                                ? 'bg-sky-400'
                                : pot.waterLevelPct > 15
                                  ? 'bg-amber-400'
                                  : 'bg-red-500'
                            }`}
                            style={{ width: `${pot.stage === 'empty' ? 0 : pot.waterLevelPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Action button */}
                    {pot.stage === 'empty' ? (
                      <button
                        type="button"
                        disabled={
                          anyBusy ||
                          isPollenPracticeMode ||
                          wallet.balance + Number(wallet.vaultBalance ?? 0) < GROW_SEED_COST
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPotSlot(pot.slotIndex);
                          void onPlantPot(pot.slotIndex);
                        }}
                        className="w-full h-10 rounded-xl bg-[#3F5A36] hover:bg-[#4C6D41] disabled:bg-white/10 disabled:text-[#8F998A] text-white text-xs font-bold transition flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <Sprout className="h-4 w-4" />
                        <span>
                          {isPlanting
                            ? 'Plantando…'
                            : pollenCapReady
                              ? 'Vende tu polen primero'
                              : isPollenCapDone
                                ? 'Cupo completo (10:00 h)'
                                : `Plantar (${GROW_SEED_COST} GZC)`}
                        </span>
                      </button>
                    ) : pot.readyToHarvest ? (
                      <button
                        type="button"
                        disabled={anyBusy || isPollenPracticeMode}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleHarvestClick(pot.slotIndex);
                        }}
                        className="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 disabled:text-[#8F998A] text-[#1E1910] text-xs font-extrabold transition flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <Scissors className="h-4 w-4" />
                        <span>
                          {isHarvesting
                            ? 'Cortando…'
                            : pollenCapReady
                              ? 'Vende tu polen primero'
                              : isPollenCapDone
                                ? 'Cupo completo (10:00 h)'
                                : 'Cortar y recoger polen'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={anyBusy || !canWater}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleWaterClick(pot.slotIndex);
                        }}
                        className={`w-full h-10 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 whitespace-nowrap ${
                          canWater
                            ? 'bg-sky-600 hover:bg-sky-500 text-white'
                            : 'bg-white/10 text-[#9EA899] cursor-not-allowed'
                        }`}
                      >
                        <Droplets className="h-4 w-4" />
                        <span>
                          {isWatering
                            ? 'Regando…'
                            : canWater
                              ? isDry
                                ? 'Regar ahora'
                                : 'Regar planta'
                              : 'Tierra húmeda'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl bg-white/5 px-4 py-2.5 text-xs text-[#C4CCC0] leading-relaxed">
              Las 3 macetas juntas producen entre{' '}
              <span className="font-mono-num text-white font-semibold">
                {GROW_POLLEN_YIELD_MIN * 3}–{GROW_POLLEN_YIELD_MAX * 3}g
              </span>{' '}
              (~2.500 GZC de media). Cada vecino del pueblo ofrece un precio distinto al día entre{' '}
              <span className="font-mono-num text-amber-300 font-semibold">
                {POLLEN_MIN_SELL_PRICE}–{POLLEN_MAX_SELL_PRICE} GZC/g
              </span>
              .
            </div>
          </div>
        ) : view === 'vault' ? (
          (() => {
            const cash = Math.max(0, Number(wallet.balance ?? 0));
            const vault = Math.max(0, Number(wallet.vaultBalance ?? 0));
            const totalWealth = cash + vault;
            const maxAvailable = vaultMode === 'deposit' ? cash : vault;
            const parsedAmount = Math.floor(Number(vaultInput.replace(/[^0-9]/g, '')));
            const validAmount = Number.isFinite(parsedAmount) && parsedAmount >= 1 && parsedAmount <= maxAvailable;
            const isVaultBusy = busyKey === 'vault-deposit' || busyKey === 'vault-withdraw';

            const handleVaultSubmit = async (e: React.FormEvent) => {
              e.preventDefault();
              if (!validAmount || isVaultBusy) return;
              const ok =
                vaultMode === 'deposit'
                  ? await onDepositVault?.(parsedAmount)
                  : await onWithdrawVault?.(parsedAmount);
              if (ok) {
                setVaultTransferDir(vaultMode);
                setVaultTransferKey((k) => k + 1);
                setVaultInput('');
              }
            };

            const setFraction = (pct: number) => {
              sfx.tap();
              const next = pct === 1 ? maxAvailable : Math.floor(maxAvailable * pct);
              setVaultInput(next > 0 ? String(next) : '');
            };

            return (
              <div className="max-w-4xl mx-auto space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                      Cámara acorazada 3D
                    </h1>
                    <p className="text-xs text-[#B7BEB0] mt-0.5">
                      Arrastra para inspeccionar tus lingotes y fajos · 100% protegido ante muertes y robos
                    </p>
                  </div>
                  <div className="text-xs font-mono-num text-[#D7DDD0] shrink-0">
                    Total: <span className="font-bold text-white">{totalWealth.toLocaleString('es-ES')} GZC</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  {/* Interactive 3D Bank Vault Stage */}
                  <div className="lg:col-span-7 h-[280px] sm:h-[340px] lg:h-auto lg:min-h-[370px] rounded-2xl border border-white/10 overflow-hidden bg-[#0F1517] shadow-2xl">
                    <VaultRoom3D
                      vaultBalance={vault}
                      cashBalance={cash}
                      transferPulseKey={vaultTransferKey}
                      transferDirection={vaultTransferDir}
                    />
                  </div>

                  {/* Controls & balances column */}
                  <div className="lg:col-span-5 flex flex-col gap-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-2xl border border-amber-500/35 bg-[#24201A] p-3.5 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                          <Banknote className="h-3.5 w-3.5" />
                          <span>Efectivo</span>
                        </div>
                        <div className="font-mono-num text-lg sm:text-xl font-bold text-white truncate">
                          {cash.toLocaleString('es-ES')}
                        </div>
                        <p className="text-[10px] text-[#C8C0B4] leading-snug">
                          Expuesto en la calle
                        </p>
                      </div>

                      <div className="rounded-2xl border border-emerald-500/45 bg-[#192823] p-3.5 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Protegido</span>
                        </div>
                        <div className="font-mono-num text-lg sm:text-xl font-bold text-white truncate">
                          {vault.toLocaleString('es-ES')}
                        </div>
                        <p className="text-[10px] text-[#B7D1C6] leading-snug">
                          A salvo bajo llave
                        </p>
                      </div>
                    </div>

                    <form
                      onSubmit={(e) => void handleVaultSubmit(e)}
                      className="flex-1 rounded-2xl border border-white/10 bg-[#1D211B] p-4 flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/30 p-1">
                          <button
                            type="button"
                            onClick={() => {
                              sfx.tap();
                              setVaultMode('deposit');
                              setVaultInput('');
                            }}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                              vaultMode === 'deposit'
                                ? 'bg-emerald-600 text-white shadow'
                                : 'text-[#B7BEB0] hover:text-white'
                            }`}
                          >
                            <ArrowDownToLine className="h-3.5 w-3.5" />
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              sfx.tap();
                              setVaultMode('withdraw');
                              setVaultInput('');
                            }}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                              vaultMode === 'withdraw'
                                ? 'bg-amber-600 text-white shadow'
                                : 'text-[#B7BEB0] hover:text-white'
                            }`}
                          >
                            <ArrowUpFromLine className="h-3.5 w-3.5" />
                            Sacar
                          </button>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-[#C4CCC0]">
                            <span>
                              {vaultMode === 'deposit' ? 'Cantidad a guardar' : 'Cantidad a retirar'}
                            </span>
                            <span className="font-mono-num text-[#9EA899]">
                              Máx: {maxAvailable.toLocaleString('es-ES')}
                            </span>
                          </div>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={vaultInput}
                            onChange={(e) => setVaultInput(e.target.value.replace(/[^0-9]/g, ''))}
                            placeholder="0"
                            className="w-full rounded-xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-xl font-mono-num font-bold text-white outline-none focus:border-emerald-400"
                          />
                          <div className="grid grid-cols-4 gap-1.5">
                            {[
                              { label: '25%', frac: 0.25 },
                              { label: '50%', frac: 0.5 },
                              { label: '75%', frac: 0.75 },
                              { label: 'Todo', frac: 1 },
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                disabled={maxAvailable <= 0}
                                onClick={() => setFraction(opt.frac)}
                                className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/15 py-1.5 text-[11px] font-semibold text-[#E5E9E2] disabled:opacity-40 transition"
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={!validAmount || isVaultBusy}
                        className={`w-full rounded-xl py-3 text-xs sm:text-sm font-extrabold text-white transition disabled:opacity-40 ${
                          vaultMode === 'deposit'
                            ? 'bg-emerald-600 hover:bg-emerald-500'
                            : 'bg-amber-600 hover:bg-amber-500'
                        }`}
                      >
                        {isVaultBusy
                          ? 'Procesando…'
                          : vaultMode === 'deposit'
                            ? `Guardar ${validAmount ? parsedAmount.toLocaleString('es-ES') : '0'} GZC`
                            : `Sacar ${validAmount ? parsedAmount.toLocaleString('es-ES') : '0'} GZC`}
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          <CarWorkshopView
            cars={cars}
            selectedCarId={selectedCarId}
            onSelectCarId={async (carId) => {
              setSelectedCarId(carId);
              setDraft(null);
              if (onSelectCar) await onSelectCar(carId);
            }}
            workshopTab={workshopTab}
            onWorkshopTabChange={(next) => {
              setWorkshopTab(next);
              setDraft(null);
            }}
            draft={draft}
            onSetDraft={setDraft}
            balance={wallet.balance + Number(wallet.vaultBalance ?? 0)}
            busyKey={busyKey}
            onInstallDraft={async (carId, d) => {
              if (!onUpgradeCar) return;
              await onUpgradeCar(carId, d.part, d.value);
              setDraft(null);
            }}
            onServiceCar={onServiceCar}
          />
        )}
      </main>
    </div>
  );
};

const CarWorkshopView: React.FC<{
  cars: PlayerCarInfo[];
  selectedCarId: number | null;
  onSelectCarId: (carId: number) => Promise<void>;
  workshopTab: WorkshopCategory;
  onWorkshopTabChange: (tab: WorkshopCategory) => void;
  draft: TuningDraft | null;
  onSetDraft: (d: TuningDraft | null) => void;
  balance: number;
  busyKey: string | null;
  onInstallDraft: (carId: number, d: TuningDraft) => Promise<void>;
  onServiceCar?: (carId: number, action: 'repair' | 'refuel' | 'full') => Promise<void>;
}> = ({
  cars,
  selectedCarId,
  onSelectCarId,
  workshopTab,
  onWorkshopTabChange,
  draft,
  onSetDraft,
  balance,
  busyKey,
  onInstallDraft,
  onServiceCar,
}) => {
  if (cars.length === 0) {
    return (
      <div className="max-w-xl mx-auto mt-8 rounded-2xl bg-[#1E221D] border border-white/10 p-6 sm:p-8 text-center space-y-3">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300">
          <Car className="h-7 w-7" />
        </div>
        <h3 className="font-display text-xl font-bold text-white">Tu garaje está vacío</h3>
        <p className="text-sm text-[#B7BEB0] leading-relaxed">
          Todavía no tienes ningún coche en propiedad. Pásate por el{' '}
          <strong className="text-amber-300">Concesionario de Alcalá</strong> (junto al Parque de
          Atracciones en el mapa) para comprarte tu primer coche y empezar a modificarlo aquí.
        </p>
      </div>
    );
  }

  const car = cars.find((c) => c.id === selectedCarId) ?? cars[0];
  const model = CAR_MODELS_BY_SLUG.get(car.modelSlug);

  // Merge live preview draft onto the displayed car illustration
  const previewCar: PlayerCarInfo = {
    ...car,
    paintColor: draft?.part === 'paint' && typeof draft.value === 'string' ? draft.value : car.paintColor,
    wheelStyle:
      draft?.part === 'wheel' && typeof draft.value === 'string'
        ? (draft.value as CarWheelStyle)
        : car.wheelStyle,
    rimColor: draft?.part === 'rimColor' && typeof draft.value === 'string' ? draft.value : car.rimColor,
    spoilerLevel:
      draft?.part === 'spoiler' && typeof draft.value === 'number' ? draft.value : car.spoilerLevel,
    neonColor: draft?.part === 'neon' ? (draft.value as string | null) : car.neonColor,
    tintLevel: draft?.part === 'tint' && typeof draft.value === 'number' ? draft.value : car.tintLevel,
    engineLevel:
      draft?.part === 'engine' && typeof draft.value === 'number' ? draft.value : car.engineLevel,
    suspensionLevel:
      draft?.part === 'suspension' && typeof draft.value === 'number'
        ? draft.value
        : car.suspensionLevel,
    exhaustLevel:
      draft?.part === 'exhaust' && typeof draft.value === 'number' ? draft.value : car.exhaustLevel,
  };

  const effectiveStats = model ? computeEffectiveCarStats(model, previewCar) : null;
  const isDraftSameAsInstalled = (() => {
    if (!draft) return true;
    switch (draft.part) {
      case 'paint':
        return car.paintColor === draft.value;
      case 'wheel':
        return car.wheelStyle === draft.value;
      case 'rimColor':
        return car.rimColor === draft.value;
      case 'spoiler':
        return car.spoilerLevel === draft.value;
      case 'neon':
        return (car.neonColor ?? null) === draft.value;
      case 'tint':
        return car.tintLevel === draft.value;
      case 'engine':
        return car.engineLevel === draft.value;
      case 'suspension':
        return car.suspensionLevel === draft.value;
      case 'exhaust':
        return car.exhaustLevel === draft.value;
    }
  })();

  const isInstalling = busyKey === `upgrade-car-${car.id}`;
  const canAffordDraft = draft ? balance >= draft.price : false;

  const tabs: { id: WorkshopCategory; label: string }[] = [
    { id: 'paint', label: 'Pintura' },
    { id: 'wheels', label: 'Llantas' },
    { id: 'spoiler', label: 'Alerón' },
    { id: 'tint', label: 'Cristales y Espejos' },
    { id: 'neon', label: 'Neón' },
    { id: 'perf', label: 'Motor y Suspensión' },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Garage Car Selector Strip */}
      {cars.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {cars.map((c) => {
            const m = CAR_MODELS_BY_SLUG.get(c.modelSlug);
            const active = c.id === car.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  sfx.tap();
                  void onSelectCarId(c.id);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-2 ${
                  active
                    ? 'bg-amber-500 text-[#1A140B] border-amber-400'
                    : 'bg-[#1F241D] text-[#D7DDD0] border-white/10 hover:border-white/25'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-black/40"
                  style={{ backgroundColor: c.paintColor }}
                />
                <span>{m?.name ?? c.modelSlug}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive Live Visual Preview Bay */}
      <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#1E231D] to-[#121512] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              {model?.brand ?? 'Vehículo'} · Vista previa interactiva
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
              {model?.name ?? car.modelSlug}
            </h3>
          </div>
          {effectiveStats && (
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num text-[#D7DDD0]">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 border border-white/10">
                <Gauge className="h-3.5 w-3.5 text-amber-300" />
                {effectiveStats.displayKmh} km/h
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 border border-white/10">
                Motor Nv.{previewCar.engineLevel} · Susp. Nv.{previewCar.suspensionLevel}
              </span>
            </div>
          )}
        </div>

        {/* Mechanical Condition & Refuel Service Strip */}
        {(() => {
          const cond = car.conditionPct ?? 100;
          const fuel = car.fuelPct ?? 100;
          const svc = computeCarServiceCost(car.modelSlug, cond, fuel);
          const isServicing = Boolean(busyKey?.startsWith(`service-car-${car.id}-`));
          return (
            <div className="rounded-xl bg-black/30 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="grid grid-cols-2 gap-3 flex-1">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 text-[#C4CCC0] font-semibold">
                      <Wrench className="h-3.5 w-3.5 text-sky-400" />
                      Estado
                    </span>
                    <span className="font-mono-num font-bold text-white">{cond}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        cond <= 20 ? 'bg-rose-500' : cond <= 45 ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${cond}%` }}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 text-[#C4CCC0] font-semibold">
                      <Fuel className="h-3.5 w-3.5 text-amber-400" />
                      Gasolina
                    </span>
                    <span className="font-mono-num font-bold text-white">{fuel}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        fuel <= 20 ? 'bg-rose-500' : fuel <= 45 ? 'bg-amber-400' : 'bg-sky-400'
                      }`}
                      style={{ width: `${fuel}%` }}
                    />
                  </div>
                </div>
              </div>
              {onServiceCar && (svc.needsRepair || svc.needsRefuel) && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {svc.needsRepair && (
                    <button
                      type="button"
                      disabled={isServicing || balance < svc.repairCost}
                      onClick={() => void onServiceCar(car.id, 'repair')}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/40 text-[11px] font-bold text-sky-200 disabled:opacity-40 transition"
                    >
                      Reparar ({svc.repairCost} GZC)
                    </button>
                  )}
                  {svc.needsRefuel && (
                    <button
                      type="button"
                      disabled={isServicing || balance < svc.refuelCost}
                      onClick={() => void onServiceCar(car.id, 'refuel')}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/40 text-[11px] font-bold text-amber-200 disabled:opacity-40 transition"
                    >
                      Gasolina ({svc.refuelCost} GZC)
                    </button>
                  )}
                  {svc.needsRepair && svc.needsRefuel && (
                    <button
                      type="button"
                      disabled={isServicing || balance < svc.fullCost}
                      onClick={() => void onServiceCar(car.id, 'full')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-extrabold text-white disabled:opacity-40 transition"
                    >
                      Todo 100% ({svc.fullCost} GZC)
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Visual 3D Workshop Hydraulic Lift Stage */}
        <div className="relative rounded-2xl bg-[#10110f] border border-amber-400/20 overflow-hidden h-[250px] sm:h-[320px] lg:h-[360px]">
          <CarShowroom3D
            mode="workshop"
            modelSlug={car.modelSlug}
            style={model?.style}
            paintColor={previewCar.paintColor}
            wheelStyle={previewCar.wheelStyle}
            rimColor={previewCar.rimColor}
            spoilerLevel={previewCar.spoilerLevel}
            neonColor={previewCar.neonColor}
            tintLevel={previewCar.tintLevel}
            suspensionLevel={previewCar.suspensionLevel}
            exhaustLevel={previewCar.exhaustLevel}
          />
          <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-lg bg-[#10110f]/85 border border-amber-400/25 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-200">
            Elevador 3D en vivo
          </div>
          <div className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-lg bg-[#10110f]/85 border border-white/10 px-2.5 py-1 text-[10px] text-slate-300">
            Arrastra para girar · Zoom con rueda o pellizco
          </div>
        </div>

        {/* Preview / Install Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          {draft && !isDraftSameAsInstalled ? (
            <>
              <div className="text-xs sm:text-sm text-[#D7DDD0]">
                Previsualizando: <strong className="text-amber-300">{draft.label}</strong> ·{' '}
                <span className="font-mono-num font-bold text-white">
                  {draft.price.toLocaleString('es-ES')} GZC
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    onSetDraft(null);
                  }}
                  className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition"
                >
                  Restablecer
                </button>
                <button
                  type="button"
                  disabled={isInstalling || !canAffordDraft}
                  onClick={() => void onInstallDraft(car.id, draft)}
                  className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 disabled:text-[#8F998A] text-[#1A140B] text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {isInstalling
                      ? 'Instalando…'
                      : canAffordDraft
                        ? `Instalar (${draft.price.toLocaleString('es-ES')} GZC)`
                        : `Faltan ${(draft.price - balance).toLocaleString('es-ES')} GZC`}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <div className="text-xs text-[#9EA899]">
              Toca cualquier pieza o acabado abajo para probar cómo le queda al coche antes de instalarlo.
            </div>
          )}
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              sfx.tap();
              onWorkshopTabChange(t.id);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              workshopTab === t.id
                ? 'bg-[#3F5A36] text-white border-[#65A30D]'
                : 'bg-[#1D221B] text-[#C4CCC0] border-white/10 hover:border-white/25'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Options Grid per Tab */}
      {workshopTab === 'paint' && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {CAR_PAINT_OPTIONS.map((p) => {
            const installed = car.paintColor === p.hex;
            const selected = previewCar.paintColor === p.hex;
            return (
              <button
                key={p.hex}
                type="button"
                onClick={() => {
                  sfx.tap();
                  onSetDraft({ part: 'paint', value: p.hex, label: p.name, price: p.price });
                }}
                className={`text-left rounded-xl border p-3 transition flex flex-col gap-2 ${
                  selected
                    ? 'bg-[#262D22] border-amber-400'
                    : 'bg-[#1B201A] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="w-6 h-6 rounded-lg border border-white/30 shadow-inner"
                    style={{ backgroundColor: p.hex }}
                  />
                  {installed ? (
                    <span className="text-[10px] font-bold text-lime-400 flex items-center gap-0.5">
                      <Check className="h-3 w-3" /> Puesta
                    </span>
                  ) : (
                    <Paintbrush className="h-3.5 w-3.5 text-[#9EA899]" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-white leading-tight">{p.name}</div>
                  <div className="text-[10px] text-[#9EA899]">{p.finish}</div>
                  {!installed && (
                    <div className="mt-1 font-mono-num text-[11px] font-bold text-amber-300">
                      {p.price.toLocaleString('es-ES')} GZC
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {workshopTab === 'wheels' && (
        <div className="space-y-4">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#B7BEB0] mb-2">
              Diseño de llantas
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {CAR_WHEEL_STYLES.map((w) => {
                const installed = car.wheelStyle === w.id;
                const selected = previewCar.wheelStyle === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      onSetDraft({ part: 'wheel', value: w.id, label: `Llantas ${w.name}`, price: w.price });
                    }}
                    className={`text-left rounded-xl border p-3 transition flex flex-col justify-between gap-2 ${
                      selected
                        ? 'bg-[#262D22] border-amber-400'
                        : 'bg-[#1B201A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">{w.name}</span>
                        {installed && <Check className="h-3.5 w-3.5 text-lime-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-[#9EA899] mt-1">{w.description}</p>
                    </div>
                    <div className="font-mono-num text-xs font-bold text-amber-300">
                      {installed ? 'Instaladas' : `${w.price.toLocaleString('es-ES')} GZC`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#B7BEB0] mb-2">
              Color y acabado de llanta
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {CAR_RIM_COLORS.map((rc) => {
                const installed = car.rimColor === rc.hex;
                const selected = previewCar.rimColor === rc.hex;
                return (
                  <button
                    key={rc.hex}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      onSetDraft({
                        part: 'rimColor',
                        value: rc.hex,
                        label: `Acabado ${rc.name}`,
                        price: rc.price,
                      });
                    }}
                    className={`text-left rounded-xl border p-2.5 transition flex flex-col gap-1.5 ${
                      selected
                        ? 'bg-[#262D22] border-amber-400'
                        : 'bg-[#1B201A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="w-5 h-5 rounded-full border border-white/40"
                        style={{ backgroundColor: rc.hex }}
                      />
                      {installed && <Check className="h-3.5 w-3.5 text-lime-400" />}
                    </div>
                    <div className="text-xs font-bold text-white leading-tight">{rc.name}</div>
                    <div className="font-mono-num text-[11px] font-bold text-amber-300">
                      {installed ? 'Puesto' : `${rc.price.toLocaleString('es-ES')} GZC`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {workshopTab === 'spoiler' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {CAR_SPOILER_TIERS.map((s) => {
            const installed = car.spoilerLevel === s.level;
            const selected = previewCar.spoilerLevel === s.level;
            return (
              <button
                key={s.level}
                type="button"
                onClick={() => {
                  sfx.tap();
                  onSetDraft({ part: 'spoiler', value: s.level, label: s.name, price: s.price });
                }}
                className={`text-left rounded-xl border p-3.5 transition flex flex-col justify-between gap-2 ${
                  selected
                    ? 'bg-[#262D22] border-amber-400'
                    : 'bg-[#1B201A] border-white/10 hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{s.name}</span>
                    {installed && <Check className="h-4 w-4 text-lime-400 shrink-0" />}
                  </div>
                  <p className="text-xs text-[#9EA899] mt-1">{s.description}</p>
                </div>
                <div className="font-mono-num text-xs font-bold text-amber-300">
                  {installed ? 'Instalado' : `${s.price.toLocaleString('es-ES')} GZC`}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {workshopTab === 'tint' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {CAR_TINT_TIERS.map((t) => {
            const installed = car.tintLevel === t.level;
            const selected = previewCar.tintLevel === t.level;
            return (
              <button
                key={t.level}
                type="button"
                onClick={() => {
                  sfx.tap();
                  onSetDraft({ part: 'tint', value: t.level, label: t.name, price: t.price });
                }}
                className={`text-left rounded-xl border p-4 transition flex flex-col justify-between gap-2 ${
                  selected
                    ? 'bg-[#262D22] border-amber-400'
                    : 'bg-[#1B201A] border-white/10 hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{t.name}</span>
                    {installed && <Check className="h-4 w-4 text-lime-400 shrink-0" />}
                  </div>
                  <p className="text-xs text-[#9EA899] mt-1 leading-relaxed">{t.description}</p>
                </div>
                <div className="font-mono-num text-xs font-bold text-amber-300">
                  {installed ? 'Instalado' : `${t.price.toLocaleString('es-ES')} GZC`}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {workshopTab === 'neon' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {CAR_NEON_OPTIONS.map((n) => {
            const installed = (car.neonColor ?? null) === n.hex;
            const selected = (previewCar.neonColor ?? null) === n.hex;
            return (
              <button
                key={n.name}
                type="button"
                onClick={() => {
                  sfx.tap();
                  onSetDraft({ part: 'neon', value: n.hex, label: `Neón ${n.name}`, price: n.price });
                }}
                className={`text-left rounded-xl border p-3 transition flex flex-col justify-between gap-2 ${
                  selected
                    ? 'bg-[#262D22] border-amber-400'
                    : 'bg-[#1B201A] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="w-5 h-5 rounded-full border border-white/30"
                    style={{
                      backgroundColor: n.hex ?? '#27272A',
                      boxShadow: n.hex ? `0 0 10px ${n.hex}` : undefined,
                    }}
                  />
                  {installed && <Check className="h-3.5 w-3.5 text-lime-400" />}
                </div>
                <div className="text-xs font-bold text-white leading-tight">{n.name}</div>
                <div className="font-mono-num text-[11px] font-bold text-amber-300">
                  {installed ? 'Puesto' : `${n.price.toLocaleString('es-ES')} GZC`}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {workshopTab === 'perf' && (
        <div className="space-y-4">
          {/* Motor / Turbo */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#B7BEB0] mb-2">
              Motor y Reprogramación
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {CAR_ENGINE_TIERS.map((e) => {
                const installed = car.engineLevel === e.level;
                const selected = previewCar.engineLevel === e.level;
                return (
                  <button
                    key={e.level}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      onSetDraft({ part: 'engine', value: e.level, label: e.name, price: e.price });
                    }}
                    className={`text-left rounded-xl border p-3 transition flex flex-col justify-between gap-2 ${
                      selected
                        ? 'bg-[#262D22] border-amber-400'
                        : 'bg-[#1B201A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">{e.name}</span>
                        {installed && <Check className="h-3.5 w-3.5 text-lime-400" />}
                      </div>
                      <p className="text-[11px] text-[#9EA899] mt-1">{e.description}</p>
                    </div>
                    <div className="font-mono-num text-xs font-bold text-amber-300">
                      {installed ? 'Instalado' : `${e.price.toLocaleString('es-ES')} GZC`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Suspensión */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#B7BEB0] mb-2">
              Suspensión y Altura
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {CAR_SUSPENSION_TIERS.map((s) => {
                const installed = car.suspensionLevel === s.level;
                const selected = previewCar.suspensionLevel === s.level;
                return (
                  <button
                    key={s.level}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      onSetDraft({ part: 'suspension', value: s.level, label: s.name, price: s.price });
                    }}
                    className={`text-left rounded-xl border p-3 transition flex flex-col justify-between gap-2 ${
                      selected
                        ? 'bg-[#262D22] border-amber-400'
                        : 'bg-[#1B201A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">{s.name}</span>
                        {installed && <Check className="h-3.5 w-3.5 text-lime-400" />}
                      </div>
                      <p className="text-[11px] text-[#9EA899] mt-1">{s.description}</p>
                    </div>
                    <div className="font-mono-num text-xs font-bold text-amber-300">
                      {installed ? 'Instalada' : `${s.price.toLocaleString('es-ES')} GZC`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Escape */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#B7BEB0] mb-2">
              Sistema de Escape
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {CAR_EXHAUST_TIERS.map((ex) => {
                const installed = car.exhaustLevel === ex.level;
                const selected = previewCar.exhaustLevel === ex.level;
                return (
                  <button
                    key={ex.level}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      onSetDraft({ part: 'exhaust', value: ex.level, label: ex.name, price: ex.price });
                    }}
                    className={`text-left rounded-xl border p-3 transition flex flex-col justify-between gap-2 ${
                      selected
                        ? 'bg-[#262D22] border-amber-400'
                        : 'bg-[#1B201A] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">{ex.name}</span>
                        {installed && <Check className="h-3.5 w-3.5 text-lime-400" />}
                      </div>
                      <p className="text-[11px] text-[#9EA899] mt-1">{ex.description}</p>
                    </div>
                    <div className="font-mono-num text-xs font-bold text-amber-300">
                      {installed ? 'Instalado' : `${ex.price.toLocaleString('es-ES')} GZC`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
