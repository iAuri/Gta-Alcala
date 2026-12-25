import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Banknote,
  BedDouble,
  Car,
  Check,
  Droplets,
  Gauge,
  Home,
  Leaf,
  Lock,
  Paintbrush,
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
  GROW_SEED_COST,
  GROW_WATER_DURATION_MS,
  GROW_WATER_THRESHOLD_PCT,
  POLLEN_MAX_SELL_PRICE,
  POLLEN_MIN_SELL_PRICE,
  ZONES,
  computeAdvancedPotState,
  computeEffectiveCarStats,
  getGrowPotStageLabel,
} from '../shared/constants.ts';
import { sfx } from '../lib/audio.ts';
import type {
  CarWheelStyle,
  GrowPotInfo,
  GrowPotStage,
  PlayerCarInfo,
  PlayerProfile,
  PropertyInfo,
  WalletInfo,
} from '../shared/types.ts';
import { CarIllustration } from './CarIllustration.tsx';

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
  onDepositVault?: (amount: number) => Promise<boolean>;
  onWithdrawVault?: (amount: number) => Promise<boolean>;
}

function formatDuration(ms: number): string {
  if (ms <= 0) return 'Lista';
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

/**
 * Custom botanical SVG illustration for each growth stage inside a terracotta pot.
 * Only animates transform/opacity (compositor-friendly).
 */
const GrowPlantSvg: React.FC<{
  stage: GrowPotStage;
  waterPct: number;
  watering: boolean;
}> = ({ stage, waterPct, watering }) => {
  const isWet = waterPct > 35;
  const soilColor = isWet ? '#3A2618' : '#6B513E';
  const soilHighlight = isWet ? '#4C3321' : '#856751';
  const dryTint = stage !== 'empty' && stage !== 'ready' && waterPct <= 15;

  return (
    <div className="relative flex items-end justify-center w-full h-44 sm:h-48 select-none">
      {/* Subtle overhead lamp pool */}
      <div
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-36 h-28 rounded-full opacity-25"
        style={{
          background:
            stage === 'ready'
              ? 'radial-gradient(circle, rgba(245,158,11,0.7) 0%, transparent 72%)'
              : 'radial-gradient(circle, rgba(254,243,199,0.55) 0%, transparent 72%)',
        }}
      />

      {/* Water droplets splash animation */}
      {watering && (
        <div className="pointer-events-none absolute top-10 inset-x-0 flex justify-center gap-3 z-20">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="w-2 h-3 rounded-full bg-sky-400 animate-water-drop"
              style={{ animationDelay: `${i * 75}ms` }}
            />
          ))}
        </div>
      )}

      <svg
        viewBox="0 0 180 185"
        className="w-40 h-44 sm:w-44 sm:h-48 overflow-visible"
        role="img"
        aria-label={`Planta en etapa ${getGrowPotStageLabel(stage)}`}
      >
        <defs>
          <linearGradient id="potGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#9A4528" />
            <stop offset="35%" stopColor="#C4613B" />
            <stop offset="80%" stopColor="#A64D2C" />
            <stop offset="100%" stopColor="#7C341B" />
          </linearGradient>
          <linearGradient id="potRimGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#A84C2D" />
            <stop offset="40%" stopColor="#D36F48" />
            <stop offset="100%" stopColor="#85391E" />
          </linearGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="90" cy="176" rx="46" ry="6" fill="rgba(0,0,0,0.45)" />

        {/* Plant body above soil (sways gently) */}
        {stage !== 'empty' && (
          <g
            className="animate-plant-sway"
            style={{ filter: dryTint ? 'saturate(0.55) sepia(0.2)' : undefined }}
          >
            {stage === 'seed' && (
              <g>
                {/* Tiny cracked seed + emerging green hook */}
                <path
                  d="M90 124 Q88 112 96 108"
                  stroke="#84CC16"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  fill="none"
                />
                <ellipse cx="97" cy="107" rx="4.5" ry="3" fill="#A3E635" transform="rotate(-25 97 107)" />
                <ellipse cx="87" cy="123" rx="5.5" ry="3.5" fill="#A18262" />
              </g>
            )}

            {stage === 'sprout' && (
              <g>
                <path d="M90 125 L90 95" stroke="#4D7C0F" strokeWidth="4" strokeLinecap="round" />
                {/* Cotyledons */}
                <ellipse cx="79" cy="101" rx="10" ry="4.5" fill="#84CC16" transform="rotate(-20 79 101)" />
                <ellipse cx="101" cy="101" rx="10" ry="4.5" fill="#84CC16" transform="rotate(20 101 101)" />
                {/* First serrated tiny leaves */}
                <path d="M90 96 C78 88 68 85 66 78 C75 77 84 84 90 94 Z" fill="#65A30D" />
                <path d="M90 96 C102 88 112 85 114 78 C105 77 96 84 90 94 Z" fill="#65A30D" />
                <path d="M90 94 C86 82 88 72 90 68 C92 72 94 82 90 94 Z" fill="#A3E635" />
              </g>
            )}

            {(stage === 'veg' || stage === 'flowering' || stage === 'ready') && (
              <g>
                {/* Main sturdy stem */}
                <path
                  d={
                    stage === 'veg'
                      ? 'M90 125 L90 64'
                      : stage === 'flowering'
                        ? 'M90 125 L90 42'
                        : 'M90 125 L90 34'
                  }
                  stroke="#3F6212"
                  strokeWidth={stage === 'veg' ? 5 : 6}
                  strokeLinecap="round"
                />

                {/* Side branches */}
                <path d="M90 106 L62 84" stroke="#3F6212" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M90 106 L118 84" stroke="#3F6212" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M90 88 L56 64" stroke="#3F6212" strokeWidth="3" strokeLinecap="round" />
                <path d="M90 88 L124 64" stroke="#3F6212" strokeWidth="3" strokeLinecap="round" />
                {(stage === 'flowering' || stage === 'ready') && (
                  <>
                    <path d="M90 66 L66 44" stroke="#3F6212" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M90 66 L114 44" stroke="#3F6212" strokeWidth="2.8" strokeLinecap="round" />
                  </>
                )}

                {/* Lower fan leaves */}
                <g transform="translate(62 84) rotate(-32)">
                  <path d="M0 0 C-14 -10 -24 -10 -30 -4 C-22 2 -12 4 0 0 Z" fill="#4D7C0F" />
                  <path d="M0 0 C-12 -18 -18 -26 -14 -32 C-6 -24 -2 -12 0 0 Z" fill="#65A30D" />
                  <path d="M0 0 C-4 -16 2 -24 8 -26 C8 -16 5 -6 0 0 Z" fill="#4D7C0F" />
                  <path d="M0 0 C-14 2 -22 6 -26 12 C-16 12 -6 8 0 0 Z" fill="#3F6212" />
                </g>
                <g transform="translate(118 84) rotate(32)">
                  <path d="M0 0 C14 -10 24 -10 30 -4 C22 2 12 4 0 0 Z" fill="#4D7C0F" />
                  <path d="M0 0 C12 -18 18 -26 14 -32 C6 -24 2 -12 0 0 Z" fill="#65A30D" />
                  <path d="M0 0 C4 -16 -2 -24 -8 -26 C-8 -16 -5 -6 0 0 Z" fill="#4D7C0F" />
                  <path d="M0 0 C14 2 22 6 26 12 C16 12 6 8 0 0 Z" fill="#3F6212" />
                </g>

                {/* Upper fan leaves */}
                <g transform="translate(56 64) rotate(-22)">
                  <path d="M0 0 C-14 -6 -22 -4 -26 2 C-18 6 -8 5 0 0 Z" fill="#65A30D" />
                  <path d="M0 0 C-10 -16 -12 -24 -8 -29 C-2 -22 1 -10 0 0 Z" fill="#84CC16" />
                  <path d="M0 0 C-2 -14 6 -20 10 -20 C8 -10 4 -4 0 0 Z" fill="#4D7C0F" />
                </g>
                <g transform="translate(124 64) rotate(22)">
                  <path d="M0 0 C14 -6 22 -4 26 2 C18 6 8 5 0 0 Z" fill="#65A30D" />
                  <path d="M0 0 C10 -16 12 -24 8 -29 C2 -22 -1 -10 0 0 Z" fill="#84CC16" />
                  <path d="M0 0 C2 -14 -6 -20 -10 -20 C-8 -10 -4 -4 0 0 Z" fill="#4D7C0F" />
                </g>

                {/* Center canopy leaves */}
                <g transform="translate(90 66)">
                  <path d="M0 0 C-18 -8 -26 -16 -28 -24 C-18 -20 -8 -12 0 0 Z" fill="#65A30D" />
                  <path d="M0 0 C18 -8 26 -16 28 -24 C18 -20 8 -12 0 0 Z" fill="#65A30D" />
                  <path d="M0 0 C-6 -18 -5 -30 0 -36 C5 -30 6 -18 0 0 Z" fill="#84CC16" />
                </g>

                {/* Developing buds (flowering) */}
                {stage === 'flowering' && (
                  <g>
                    <ellipse cx="90" cy="40" rx="8" ry="13" fill="#84CC16" />
                    <ellipse cx="90" cy="39" rx="5.5" ry="9" fill="#BEF264" />
                    <ellipse cx="66" cy="48" rx="6" ry="9" fill="#84CC16" transform="rotate(-18 66 48)" />
                    <ellipse cx="114" cy="48" rx="6" ry="9" fill="#84CC16" transform="rotate(18 114 48)" />
                    <circle cx="88" cy="35" r="1.4" fill="#F59E0B" />
                    <circle cx="93" cy="41" r="1.2" fill="#F59E0B" />
                  </g>
                )}

                {/* Mature resinous golden-emerald colas (ready to harvest) */}
                {stage === 'ready' && (
                  <g>
                    {/* Main central cola */}
                    <ellipse cx="90" cy="32" rx="12" ry="20" fill="#65A30D" />
                    <ellipse cx="90" cy="31" rx="9" ry="16" fill="#A3E635" />
                    <ellipse cx="90" cy="29" rx="6" ry="11" fill="#D9F99D" opacity="0.85" />
                    {/* Side colas */}
                    <ellipse cx="66" cy="47" rx="9" ry="14" fill="#65A30D" transform="rotate(-20 66 47)" />
                    <ellipse cx="66" cy="46" rx="6" ry="10" fill="#BEF264" transform="rotate(-20 66 46)" />
                    <ellipse cx="114" cy="47" rx="9" ry="14" fill="#65A30D" transform="rotate(20 114 47)" />
                    <ellipse cx="114" cy="46" rx="6" ry="10" fill="#BEF264" transform="rotate(20 114 46)" />
                    {/* Lower satellite buds */}
                    <ellipse cx="58" cy="70" rx="6.5" ry="9" fill="#84CC16" transform="rotate(-25 58 70)" />
                    <ellipse cx="122" cy="70" rx="6.5" ry="9" fill="#84CC16" transform="rotate(25 122 70)" />
                    {/* Amber pistils / resin crystals */}
                    <circle cx="85" cy="26" r="2" fill="#F59E0B" />
                    <circle cx="95" cy="31" r="2.2" fill="#F59E0B" />
                    <circle cx="88" cy="39" r="1.8" fill="#FBBF24" />
                    <circle cx="64" cy="44" r="1.8" fill="#F59E0B" />
                    <circle cx="116" cy="44" r="1.8" fill="#F59E0B" />
                    <circle cx="91" cy="18" r="1.8" fill="#FDE68A" />
                    <circle cx="81" cy="33" r="1.3" fill="#FEF3C7" />
                    <circle cx="99" cy="24" r="1.3" fill="#FEF3C7" />
                  </g>
                )}
              </g>
            )}
          </g>
        )}

        {/* Terracotta pot body */}
        <path d="M52 130 L128 130 L118 174 L62 174 Z" fill="url(#potGrad)" />
        {/* Pot rim */}
        <rect x="46" y="121" width="88" height="12" rx="4" fill="url(#potRimGrad)" />
        {/* Soil inside rim */}
        <ellipse cx="90" cy="123" rx="38" ry="6.5" fill={soilColor} />
        <ellipse cx="88" cy="123" rx="28" ry="4" fill={soilHighlight} opacity="0.65" />
        {/* Soil pebbles */}
        <circle cx="72" cy="123" r="1.8" fill="#9C846E" opacity="0.7" />
        <circle cx="107" cy="124" r="1.5" fill="#9C846E" opacity="0.7" />
        <circle cx="96" cy="121" r="1.2" fill="#B69E86" opacity="0.65" />
      </svg>
    </div>
  );
};

export const SafehouseModal: React.FC<Props> = ({
  open,
  property,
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
  onDepositVault,
  onWithdrawVault,
}) => {
  const [view, setView] = useState<'hub' | 'grow' | 'garage' | 'vault'>('hub');
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [wateringSlot, setWateringSlot] = useState<number | null>(null);
  const [selectedCarId, setSelectedCarId] = useState<number | null>(null);
  const [workshopTab, setWorkshopTab] = useState<WorkshopCategory>('paint');
  const [draft, setDraft] = useState<TuningDraft | null>(null);
  const [vaultMode, setVaultMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [vaultInput, setVaultInput] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setView('hub');
    setDraft(null);
    setVaultInput('');
    setVaultMode('deposit');
    const timer = window.setInterval(() => setClockNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [open]);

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
    setWateringSlot(slotIndex);
    sfx.tap();
    await onWaterPot(slotIndex);
    window.setTimeout(() => setWateringSlot((cur) => (cur === slotIndex ? null : cur)), 850);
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
                setView('hub');
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] transition"
              aria-label="Volver al salón"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3F5A36] text-[#D9F99D]">
              <Home className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold leading-tight truncate text-white">
              {view === 'grow'
                ? 'Cuarto de cultivo'
                : view === 'garage'
                  ? 'Taller de coches'
                  : view === 'vault'
                    ? 'Caja fuerte privada'
                    : property.name}
            </h2>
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
          <div className="max-w-5xl mx-auto space-y-6">
            {/* Grow room overhead info */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                  Tus 3 macetas de cultivo
                </h1>
                <p className="text-xs sm:text-sm text-[#B7BEB0] mt-0.5">
                  Tardan 5 horas en madurar. El riego dura ~{Math.round((GROW_WATER_DURATION_MS / 3600000) * 10) / 10}h;
                  si se seca, el crecimiento se pausa hasta que vuelvas a regar.
                </p>
              </div>
              <div className="text-xs font-mono-num text-[#D7DDD0] shrink-0">
                Semilla: {GROW_SEED_COST} GZC · Cosecha: 3–6g polen
              </div>
            </div>

            {/* 3 Pots shelf */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {livePots.map((pot) => {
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
                    className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition ${
                      pot.readyToHarvest
                        ? 'bg-[#242B1E] border-amber-400/60'
                        : isDry
                          ? 'bg-[#241E1B] border-red-400/45'
                          : 'bg-[#1E241C] border-white/10'
                    }`}
                  >
                    {/* Header line */}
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

                    {/* Overhead lamp strip */}
                    <div className="mx-auto w-28 h-2 rounded-full bg-amber-200/80 shadow-[0_6px_22px_rgba(251,191,36,0.45)]" />

                    {/* Animated botanical SVG */}
                    <GrowPlantSvg
                      stage={pot.stage}
                      waterPct={pot.waterLevelPct}
                      watering={wateringSlot === pot.slotIndex || isWatering}
                    />

                    {/* Meters */}
                    <div className="space-y-2.5 text-xs font-mono-num">
                      {/* Growth bar */}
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
                        <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              pot.readyToHarvest ? 'bg-amber-400' : 'bg-lime-500'
                            }`}
                            style={{ width: `${pot.progressPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Water bar */}
                      <div>
                        <div className="flex items-center justify-between text-[#D7DDD0] mb-1">
                          <span className="flex items-center gap-1">
                            <Droplets className="h-3.5 w-3.5 text-sky-400" />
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
                        <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden">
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
                    <div className="pt-1">
                      {pot.stage === 'empty' ? (
                        <button
                          type="button"
                          disabled={anyBusy || wallet.balance + Number(wallet.vaultBalance ?? 0) < GROW_SEED_COST}
                          onClick={() => void onPlantPot(pot.slotIndex)}
                          className="w-full h-11 rounded-xl bg-[#3F5A36] hover:bg-[#4C6D41] disabled:bg-white/10 disabled:text-[#8F998A] text-white text-sm font-semibold transition flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                          <Sprout className="h-4 w-4" />
                          <span>
                            {isPlanting ? 'Plantando…' : `Plantar (${GROW_SEED_COST} GZC)`}
                          </span>
                        </button>
                      ) : pot.readyToHarvest ? (
                        <button
                          type="button"
                          disabled={anyBusy}
                          onClick={() => void onHarvestPot(pot.slotIndex)}
                          className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#1E1910] text-sm font-bold transition flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                          <Scissors className="h-4 w-4" />
                          <span>{isHarvesting ? 'Cortando…' : 'Cortar y recoger polen'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={anyBusy || !canWater}
                          onClick={() => void handleWaterClick(pot.slotIndex)}
                          className={`w-full h-11 rounded-xl text-sm font-semibold transition flex items-center justify-center gap-2 whitespace-nowrap ${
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
                  </div>
                );
              })}
            </div>

            {/* Bottom tip */}
            <div className="rounded-xl bg-white/5 px-4 py-3 text-xs text-[#C4CCC0] leading-relaxed">
              Cuando cortes una planta madura, el polen se guarda automáticamente en tu inventario.
              Sal a la calle en el mapa y acércate a cualquier vecino del pueblo para vendérselo por{' '}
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
                setVaultInput('');
              }
            };

            const setFraction = (pct: number) => {
              sfx.tap();
              const next = pct === 1 ? maxAvailable : Math.floor(maxAvailable * pct);
              setVaultInput(next > 0 ? String(next) : '');
            };

            return (
              <div className="max-w-2xl mx-auto space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="rounded-2xl border border-amber-500/35 bg-[#24201A] p-5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                      <Banknote className="h-4 w-4" />
                      <span>En efectivo (fuera)</span>
                    </div>
                    <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                      {cash.toLocaleString('es-ES')} <span className="text-sm text-[#B7BEB0]">GZC</span>
                    </div>
                    <p className="text-[11px] text-[#C8C0B4]">
                      Expuesto: si te matan en la calle pierdes el 25% de tu efectivo.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-emerald-500/45 bg-[#192823] p-5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                      <ShieldCheck className="h-4 w-4" />
                      <span>En caja fuerte (protegido)</span>
                    </div>
                    <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                      {vault.toLocaleString('es-ES')} <span className="text-sm text-[#A7C4B9]">GZC</span>
                    </div>
                    <p className="text-[11px] text-[#B7D1C6]">
                      100% a salvo: no te lo pueden robar ni se pierde al morir.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-[#C4CCC0]">Patrimonio total (efectivo + caja fuerte)</span>
                  <span className="font-mono-num font-bold text-white">
                    {totalWealth.toLocaleString('es-ES')} GZC
                  </span>
                </div>

                <form
                  onSubmit={(e) => void handleVaultSubmit(e)}
                  className="rounded-2xl border border-white/10 bg-[#1D211B] p-5 space-y-4"
                >
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/30 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        sfx.tap();
                        setVaultMode('deposit');
                        setVaultInput('');
                      }}
                      className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold transition ${
                        vaultMode === 'deposit'
                          ? 'bg-emerald-600 text-white shadow'
                          : 'text-[#B7BEB0] hover:text-white'
                      }`}
                    >
                      <ArrowDownToLine className="h-4 w-4" />
                      Guardar dinero
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.tap();
                        setVaultMode('withdraw');
                        setVaultInput('');
                      }}
                      className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold transition ${
                        vaultMode === 'withdraw'
                          ? 'bg-amber-600 text-white shadow'
                          : 'text-[#B7BEB0] hover:text-white'
                      }`}
                    >
                      <ArrowUpFromLine className="h-4 w-4" />
                      Sacar dinero
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#C4CCC0]">
                      <span>
                        {vaultMode === 'deposit'
                          ? 'Cantidad a guardar en la caja'
                          : 'Cantidad a retirar al efectivo'}
                      </span>
                      <span className="font-mono-num text-[#9EA899]">
                        Máx: {maxAvailable.toLocaleString('es-ES')} GZC
                      </span>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={vaultInput}
                      onChange={(e) => setVaultInput(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="0"
                      className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-xl font-mono-num font-bold text-white outline-none focus:border-emerald-400"
                    />
                    <div className="grid grid-cols-4 gap-2">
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
                          className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/15 py-2 text-xs font-semibold text-[#E5E9E2] disabled:opacity-40 transition"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!validAmount || isVaultBusy}
                    className={`w-full rounded-xl py-3.5 text-sm font-extrabold text-white transition disabled:opacity-40 ${
                      vaultMode === 'deposit'
                        ? 'bg-emerald-600 hover:bg-emerald-500'
                        : 'bg-amber-600 hover:bg-amber-500'
                    }`}
                  >
                    {isVaultBusy
                      ? 'Procesando...'
                      : vaultMode === 'deposit'
                        ? `Guardar ${validAmount ? parsedAmount.toLocaleString('es-ES') : '0'} GZC en la caja fuerte`
                        : `Sacar ${validAmount ? parsedAmount.toLocaleString('es-ES') : '0'} GZC al efectivo`}
                  </button>
                </form>

                <p className="text-center text-xs text-[#9EA899]">
                  Tu patrimonio total (efectivo + caja fuerte) aparece desglosado en el Ranking del pueblo.
                </p>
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

        {/* Visual Showroom Lift Stage */}
        <div className="relative rounded-2xl bg-[#0D100E] border border-white/10 px-4 py-5 flex flex-col items-center justify-center overflow-hidden">
          <div
            className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-80 h-32 rounded-full opacity-25"
            style={{
              background: 'radial-gradient(circle, rgba(245,158,11,0.7) 0%, transparent 72%)',
            }}
          />
          <div className="w-full max-w-md z-10">
            <CarIllustration
              modelSlug={car.modelSlug}
              paintColor={previewCar.paintColor}
              wheelStyle={previewCar.wheelStyle}
              rimColor={previewCar.rimColor}
              spoilerLevel={previewCar.spoilerLevel}
              neonColor={previewCar.neonColor}
              tintLevel={previewCar.tintLevel}
              suspensionLevel={previewCar.suspensionLevel}
              exhaustLevel={previewCar.exhaustLevel}
              className="w-full h-auto"
            />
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
