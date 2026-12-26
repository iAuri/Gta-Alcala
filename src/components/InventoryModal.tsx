import { useMemo, useState } from 'react';
import {
  Backpack,
  Car,
  Check,
  Coins,
  Crosshair,
  Crown,
  Fish,
  Flag,
  Flame,
  Fuel,
  Glasses,
  Leaf,
  Lock,
  Shirt,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  Vault,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  CAR_MODELS_BY_SLUG,
  FISHING_HOOKS,
  FISHING_HOOKS_BY_SLUG,
  FISHING_RODS,
  FISHING_RODS_BY_SLUG,
  FISH_SPECIES_BY_SLUG,
  HUNT_SPECIES_BY_SLUG,
  computeCarServiceCost,
  createDefaultFishingGearState,
} from '../shared/constants.ts';
import type {
  PassiveItemInfo,
  PlayerCarInfo,
  PlayerClanCosmeticInfo,
  PlayerFishEntry,
  PlayerFishingGearState,
  PlayerHuntEntry,
  PlayerProfile,
  ShopItemInfo,
} from '../shared/types.ts';
import { FishIllustration } from './FishIllustration.tsx';
import { AnimalIllustration } from './AnimalIllustration.tsx';

export type WeaponKind = 'pistola' | 'escopeta' | 'fusil' | 'bazoca';

interface InventoryModalProps {
  open: boolean;
  profile: PlayerProfile;
  ammoCount: number;
  activeWeapon: WeaponKind;
  shopItems: ShopItemInfo[];
  passiveItems: PassiveItemInfo[];
  clanCosmetics: PlayerClanCosmeticInfo[];
  fishInventory: PlayerFishEntry[];
  fishingGear?: PlayerFishingGearState;
  huntInventory?: PlayerHuntEntry[];
  cars?: PlayerCarInfo[];
  busyKey?: string | null;
  onSelectWeapon: (weapon: WeaponKind) => void;
  onSpawnCar?: (car: PlayerCarInfo) => void;
  onSelectCar?: (carId: number) => void;
  onServiceCar?: (carId: number, action: 'repair' | 'refuel' | 'full') => Promise<void>;
  onFocusDealership?: () => void;
  onClose: () => void;
}

const WEAPON_CARDS: {
  id: WeaponKind;
  label: string;
  shopSlug?: string;
  accent: string;
}[] = [
  { id: 'pistola', label: 'Pistola', accent: '#334155' },
  { id: 'escopeta', label: 'Escopeta', shopSlug: 'arma-escopeta', accent: '#9A3412' },
  { id: 'fusil', label: 'Fusil', shopSlug: 'arma-fusil', accent: '#1D4ED8' },
  { id: 'bazoca', label: 'Bazoca', shopSlug: 'arma-bazoca', accent: '#991B1B' },
];

function renderItemGlyph(iconName: string) {
  const cls = 'h-4 w-4 text-[#241E1A]';
  switch (iconName) {
    case 'sun':
      return <Sun className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    case 'glasses':
      return <Glasses className={cls} />;
    case 'shirt':
      return <Shirt className={cls} />;
    case 'vault':
      return <Vault className={cls} />;
    case 'trending-up':
      return <TrendingUp className={cls} />;
    case 'flag':
      return <Flag className={cls} />;
    default:
      return <Sparkles className={cls} />;
  }
}

export function InventoryModal({
  open,
  profile,
  ammoCount,
  activeWeapon,
  shopItems,
  passiveItems,
  clanCosmetics,
  fishInventory,
  fishingGear,
  huntInventory = [],
  cars = [],
  busyKey = null,
  onSelectWeapon,
  onSpawnCar,
  onSelectCar,
  onServiceCar,
  onFocusDealership,
  onClose,
}: InventoryModalProps) {
  const [subTab, setSubTab] = useState<'fish' | 'hunt'>('fish');
  const activeCar = useMemo(
    () => cars.find((c) => c.isActive) ?? cars[0] ?? null,
    [cars],
  );
  const activeCarModel = activeCar ? CAR_MODELS_BY_SLUG.get(activeCar.modelSlug) ?? null : null;
  const gear = fishingGear ?? createDefaultFishingGearState();
  const equippedRodDef = FISHING_RODS_BY_SLUG.get(gear.equippedRodSlug) ?? FISHING_RODS[0];
  const equippedHookDef = FISHING_HOOKS_BY_SLUG.get(gear.equippedHookSlug) ?? FISHING_HOOKS[0];
  const equippedRodState = gear.rods.find((r) => r.slug === equippedRodDef.slug);
  const equippedHookState = gear.hooks.find((h) => h.slug === equippedHookDef.slug);

  const ownedSlugs = useMemo(
    () => new Set(shopItems.filter((s) => s.owned).map((s) => s.slug)),
    [shopItems],
  );

  const rarityOrder = { mitico: -1, legendario: 0, epico: 1, normal: 2, comun: 3 };

  const enrichedFish = useMemo(() => {
    return fishInventory
      .filter((f) => f.quantity > 0)
      .map((entry) => ({
        entry,
        species: FISH_SPECIES_BY_SLUG.get(entry.speciesSlug) ?? null,
      }))
      .filter(
        (x): x is { entry: PlayerFishEntry; species: NonNullable<typeof x.species> } =>
          x.species !== null,
      )
      .sort((a, b) => rarityOrder[a.species.rarity] - rarityOrder[b.species.rarity]);
  }, [fishInventory]);

  const enrichedHunt = useMemo(() => {
    return huntInventory
      .filter((h) => h.quantity > 0)
      .map((entry) => ({
        entry,
        species: HUNT_SPECIES_BY_SLUG.get(entry.speciesSlug) ?? null,
      }))
      .filter(
        (x): x is { entry: PlayerHuntEntry; species: NonNullable<typeof x.species> } =>
          x.species !== null,
      )
      .sort((a, b) => rarityOrder[a.species.rarity] - rarityOrder[b.species.rarity]);
  }, [huntInventory]);

  const ownedGearTiles = useMemo(() => {
    const list: {
      key: string;
      name: string;
      qty: number;
      icon: string;
      badge?: string;
    }[] = [];

    for (const s of shopItems) {
      if (s.owned && s.category !== 'armas') {
        list.push({
          key: `shop-${s.id}`,
          name: s.name,
          qty: 1,
          icon: s.iconName,
          badge: s.equipped ? 'Eq.' : undefined,
        });
      }
    }
    for (const p of passiveItems) {
      if (p.ownedQty > 0) {
        list.push({
          key: `pas-${p.id}`,
          name: p.name,
          qty: p.ownedQty,
          icon: p.iconName,
        });
      }
    }
    for (const c of clanCosmetics) {
      if (c.quantity > 0) {
        list.push({
          key: `clan-${c.slug}`,
          name: c.name,
          qty: c.quantity,
          icon: 'flag',
        });
      }
    }
    return list;
  }, [shopItems, passiveItems, clanCosmetics]);

  const pollenGrams = profile.pollenGrams ?? 0;

  if (!open) return null;

  const totalFishQty = enrichedFish.reduce((sum, x) => sum + x.entry.quantity, 0);
  const totalFishGzc = enrichedFish.reduce((sum, x) => sum + x.entry.totalValueGzc, 0);

  const totalHuntQty = enrichedHunt.reduce((sum, x) => sum + x.entry.quantity, 0);
  const totalHuntGzc = enrichedHunt.reduce((sum, x) => sum + x.entry.totalValueGzc, 0);

  const gearDisplayLimit = 7;
  const visibleGear = ownedGearTiles.slice(0, gearDisplayLimit);
  const hiddenGearCount = Math.max(0, ownedGearTiles.length - gearDisplayLimit);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2.5 sm:p-4 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Single-screen grid inventory (scrollable safeguard on compact phones) */}
      <div className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl border-2 border-[#3E352D] bg-[#FAF8F5] shadow-2xl overflow-hidden">
        {/* Compact Header */}
        <div className="shrink-0 flex items-center justify-between bg-[#241E1A] px-3.5 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Backpack className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold leading-tight">
                Tu Inventario
              </h2>
              <p className="text-[10px] font-semibold text-stone-300">
                Armas, coche, peces y posesiones en Alcalá
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25"
            aria-label="Cerrar inventario"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-2.5 space-y-2.5 overflow-y-auto">
          {/* Mi Garaje / Generar Coche */}
          {activeCar ? (
            <div className="rounded-xl border border-[#3E352D]/25 bg-[#1B1F26] text-white p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/25"
                    style={{ backgroundColor: activeCar.paintColor }}
                  >
                    <Car className="h-3.5 w-3.5 text-white drop-shadow" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold leading-tight text-white">
                      {activeCarModel?.name ?? activeCar.modelSlug}
                    </p>
                    <p className="text-[9px] text-slate-300 leading-tight">
                      Motor Nv.{activeCar.engineLevel} · Alerón Nv.{activeCar.spoilerLevel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSpawnCar?.(activeCar);
                    onClose();
                  }}
                  className="shrink-0 h-8 px-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-[#18120B] text-[11px] font-black flex items-center gap-1 transition whitespace-nowrap"
                >
                  <Car className="h-3.5 w-3.5" />
                  <span>Generar coche</span>
                </button>
              </div>
              {(() => {
                const cond = activeCar.conditionPct ?? 100;
                const fuel = activeCar.fuelPct ?? 100;
                const svc = computeCarServiceCost(activeCar.modelSlug, cond, fuel);
                const servicingThis = Boolean(busyKey?.startsWith(`service-car-${activeCar.id}-`));
                return (
                  <div className="space-y-1.5 pt-1 border-t border-white/10">
                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-slate-300">
                          <span className="flex items-center gap-1 font-semibold">
                            <Wrench className="h-3 w-3 text-sky-400" />
                            Estado
                          </span>
                          <span className="font-mono font-bold text-white">{cond}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              cond <= 20 ? 'bg-rose-500' : cond <= 45 ? 'bg-amber-400' : 'bg-emerald-400'
                            }`}
                            style={{ width: `${cond}%` }}
                          />
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between text-slate-300">
                          <span className="flex items-center gap-1 font-semibold">
                            <Fuel className="h-3 w-3 text-amber-400" />
                            Gasolina
                          </span>
                          <span className="font-mono font-bold text-white">{fuel}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              fuel <= 20 ? 'bg-rose-500' : fuel <= 45 ? 'bg-amber-400' : 'bg-sky-400'
                            }`}
                            style={{ width: `${fuel}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {onServiceCar && (svc.needsRepair || svc.needsRefuel) && (
                      <div className="flex flex-wrap gap-1">
                        {svc.needsRepair && (
                          <button
                            type="button"
                            disabled={servicingThis}
                            onClick={() => void onServiceCar(activeCar.id, 'repair')}
                            className="flex-1 py-1 px-2 rounded-md bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-[10px] font-bold text-sky-200 transition disabled:opacity-50"
                          >
                            Reparar ({svc.repairCost})
                          </button>
                        )}
                        {svc.needsRefuel && (
                          <button
                            type="button"
                            disabled={servicingThis}
                            onClick={() => void onServiceCar(activeCar.id, 'refuel')}
                            className="flex-1 py-1 px-2 rounded-md bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-[10px] font-bold text-amber-200 transition disabled:opacity-50"
                          >
                            Gasolina ({svc.refuelCost})
                          </button>
                        )}
                        {svc.needsRepair && svc.needsRefuel && (
                          <button
                            type="button"
                            disabled={servicingThis}
                            onClick={() => void onServiceCar(activeCar.id, 'full')}
                            className="flex-1 py-1 px-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[10px] font-extrabold text-white transition disabled:opacity-50"
                          >
                            Todo ({svc.fullCost})
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              {cars.length > 1 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {cars.map((c) => {
                    const m = CAR_MODELS_BY_SLUG.get(c.modelSlug);
                    const isSel = c.id === activeCar.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectCar?.(c.id)}
                        className={`px-2 py-0.5 rounded-md text-[9px] font-bold border transition flex items-center gap-1 ${
                          isSel
                            ? 'bg-amber-400 text-[#18120B] border-amber-300'
                            : 'bg-white/10 text-slate-200 border-white/10 hover:bg-white/20'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: c.paintColor }}
                        />
                        <span className="truncate max-w-[100px]">{m?.brand ?? c.modelSlug}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#D8CBB8] bg-white px-2.5 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE6D8] text-[#5C5147]">
                  <Car className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold text-[#241E1A] leading-tight">
                    Garaje vacío
                  </p>
                  <p className="text-[9px] text-[#8C7B6B] leading-tight truncate">
                    Compra un coche en el Concesionario para generarlo aquí
                  </p>
                </div>
              </div>
              {onFocusDealership && (
                <button
                  type="button"
                  onClick={() => {
                    onFocusDealership();
                    onClose();
                  }}
                  className="shrink-0 px-2.5 h-7 rounded-lg bg-[#1E293B] text-cyan-200 text-[10px] font-bold hover:bg-[#334155] transition whitespace-nowrap"
                >
                  Ver concesionario
                </button>
              )}
            </div>
          )}
          {/* GRID 1: Armas y Munición */}
          <div>
            <div className="mb-1 flex items-center justify-between px-0.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#6B5B45]">
                Armas y Munición
              </span>
              <span className="font-mono text-[10px] font-bold text-[#9A3412]">
                {ammoCount} balas disponibles
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {/* Balas cell */}
              <div className="flex flex-col items-center justify-center rounded-xl border border-[#E2B23B] bg-[#FFFBEB] p-1.5 text-center">
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
                  <Crosshair className="h-3.5 w-3.5" />
                </div>
                <span className="mt-0.5 font-mono text-xs font-black text-[#241E1A] leading-none">
                  {ammoCount}
                </span>
                <span className="text-[9px] font-bold text-[#8C7B6B] leading-tight">
                  Balas
                </span>
              </div>

              {/* 4 Weapon slots */}
              {WEAPON_CARDS.map((w) => {
                const owned = !w.shopSlug || ownedSlugs.has(w.shopSlug);
                const equipped = activeWeapon === w.id && owned;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => onSelectWeapon(w.id)}
                    className={`relative flex flex-col items-center justify-center rounded-xl border p-1.5 text-center transition ${
                      equipped
                        ? 'border-[#C2522C] bg-[#FFF5F0] ring-1 ring-[#C2522C]'
                        : owned
                          ? 'border-[#D8CBB8] bg-white hover:border-[#8C7B6B]'
                          : 'border-[#E6DFD5] bg-[#F2ECE2] opacity-55'
                    }`}
                  >
                    <div
                      className="flex h-6 w-6 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: owned ? w.accent : '#9CA3AF' }}
                    >
                      {!owned ? (
                        <Lock className="h-3 w-3" />
                      ) : w.id === 'bazoca' ? (
                        <Flame className="h-3.5 w-3.5" />
                      ) : (
                        <Zap className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <span className="mt-0.5 truncate w-full text-[9px] font-extrabold text-[#241E1A] leading-tight">
                      {w.label}
                    </span>
                    <span className="text-[8px] font-bold text-[#6B5B45] leading-none">
                      {equipped ? 'Activa' : owned ? 'Usar' : 'Tienda'}
                    </span>
                    {equipped && (
                      <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#C2522C] text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Equipo de pesca activo */}
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex items-center gap-2 rounded-xl border border-[#CBE5EC] bg-[#F0F9FF] px-2.5 py-1.5">
              <div
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: equippedRodDef.accentColor }}
              >
                <Wrench className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-extrabold text-[#241E1A] leading-tight">
                  {equippedRodDef.name}
                </p>
                <p className="font-mono text-[9px] font-bold text-[#0E7490] leading-tight">
                  Nv.{equippedRodDef.tier} ·{' '}
                  {equippedRodDef.maxDurability === 0
                    ? '∞ usos'
                    : `${equippedRodState?.usesLeft ?? 0} usos`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1.5">
              <div
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: equippedHookDef.accentColor }}
              >
                <Fish className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-extrabold text-[#241E1A] leading-tight">
                  {equippedHookDef.name}
                </p>
                <p className="font-mono text-[9px] font-bold text-[#6D28D9] leading-tight">
                  Nv.{equippedHookDef.tier} ·{' '}
                  {equippedHookDef.packSize === 0
                    ? '∞ uds.'
                    : `x${equippedHookState?.quantity ?? 0}`}
                </p>
              </div>
            </div>
          </div>

          {/* Polen cosechado (visible si llevas encima) */}
          {pollenGrams > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D9B95B] bg-[#FFFBEB] px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-800">
                  <Leaf className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#241E1A] leading-tight">
                    Polen de tu cultivo
                  </p>
                  <p className="text-[10px] text-[#785A14] leading-tight">
                    Acércate a un vecino del pueblo para venderlo
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-sm font-bold text-amber-800 shrink-0">
                {pollenGrams}g
              </span>
            </div>
          )}

          {/* GRID 2: Capturas Naturales (Toggle Peces / Caza) */}
          <div>
            <div className="mb-1 flex items-center justify-between px-0.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSubTab('fish')}
                  className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-black uppercase tracking-wider transition ${
                    subTab === 'fish'
                      ? 'bg-[#0E7490] text-white shadow-xs'
                      : 'bg-stone-200 text-[#5C5147] hover:bg-stone-300'
                  }`}
                >
                  <Fish className="h-3 w-3" />
                  Peces ({totalFishQty})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('hunt')}
                  className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-black uppercase tracking-wider transition ${
                    subTab === 'hunt'
                      ? 'bg-[#3F5A36] text-white shadow-xs'
                      : 'bg-stone-200 text-[#5C5147] hover:bg-stone-300'
                  }`}
                >
                  <Target className="h-3 w-3" />
                  Caza ({totalHuntQty})
                </button>
              </div>

              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-extrabold text-[#B45309]">
                <Coins className="h-3 w-3" />
                {(subTab === 'fish' ? totalFishGzc : totalHuntGzc).toLocaleString('es-ES')} GZC en La Coracha
              </span>
            </div>

            {subTab === 'fish' ? (
              enrichedFish.length === 0 ? (
                <div className="grid grid-cols-4 gap-1.5">
                  {[0, 1, 2, 3].map((slot) => (
                    <div
                      key={slot}
                      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBE5EC] bg-white/75 py-2 text-center"
                    >
                      <Fish className="h-4 w-4 text-[#94A3B8]" />
                      <span className="mt-0.5 text-[9px] font-bold text-[#8C7B6B]">
                        {slot === 0 ? 'Vacío' : 'Ranura'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-1.5">
                  {enrichedFish.slice(0, 10).map(({ entry, species }) => (
                    <div
                      key={species.slug}
                      className="relative flex flex-col items-center justify-between rounded-xl border p-1 text-center shadow-2xs"
                      style={{
                        backgroundColor: species.rarityBg,
                        borderColor: species.rarityColor,
                      }}
                      title={`${species.name} (${species.rarityLabel}) · x${entry.quantity} · ${entry.totalValueGzc} GZC`}
                    >
                      <span
                        className="absolute top-0.5 right-1 font-mono text-[9px] font-black"
                        style={{ color: species.rarityColor }}
                      >
                        x{entry.quantity}
                      </span>
                      <FishIllustration species={species} size={30} />
                      <span className="w-full truncate text-[9px] font-extrabold text-[#241E1A] leading-tight">
                        {species.name.split(' ')[0]}
                      </span>
                      <span className="font-mono text-[8px] font-bold text-[#6B5B45] leading-none">
                        {entry.totalValueGzc} GZC
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : enrichedHunt.length === 0 ? (
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#BBF7D0] bg-white/75 py-2 text-center"
                  >
                    <Target className="h-4 w-4 text-[#86EFAC]" />
                    <span className="mt-0.5 text-[9px] font-bold text-[#8C7B6B]">
                      {slot === 0 ? 'Sin piezas' : 'Ranura'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-1.5">
                {enrichedHunt.slice(0, 10).map(({ entry, species }) => (
                  <div
                    key={species.slug}
                    className="relative flex flex-col items-center justify-between rounded-xl border p-1 text-center shadow-2xs"
                    style={{
                      backgroundColor: species.rarityBg,
                      borderColor: species.rarityColor,
                    }}
                    title={`${species.name} (${species.rarityLabel}) · x${entry.quantity} · ${entry.totalValueGzc} GZC`}
                  >
                    <span
                      className="absolute top-0.5 right-1 font-mono text-[9px] font-black"
                      style={{ color: species.rarityColor }}
                    >
                      x{entry.quantity}
                    </span>
                    <AnimalIllustration species={species} size={30} />
                    <span className="w-full truncate text-[9px] font-extrabold text-[#241E1A] leading-tight">
                      {species.name.split(' ')[0]}
                    </span>
                    <span className="font-mono text-[8px] font-bold text-[#6B5B45] leading-none">
                      {entry.totalValueGzc} GZC
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* GRID 3: Objetos y Equipo */}
          <div>
            <div className="mb-1 flex items-center justify-between px-0.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#6B5B45]">
                Posesiones y Equipo ({ownedGearTiles.length})
              </span>
              <span className="text-[9px] font-bold text-[#8C7B6B]">
                Ropa, pasivos y trofeos
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {visibleGear.map((item) => (
                <div
                  key={item.key}
                  className="relative flex flex-col items-center justify-center rounded-xl border border-[#D8CBB8] bg-white p-1.5 text-center"
                  title={item.name}
                >
                  {item.qty > 1 && (
                    <span className="absolute top-0.5 right-1 font-mono text-[8px] font-black text-[#3F5A36]">
                      x{item.qty}
                    </span>
                  )}
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EDE6D8]">
                    {renderItemGlyph(item.icon)}
                  </div>
                  <span className="mt-0.5 w-full truncate text-[9px] font-extrabold text-[#241E1A] leading-tight">
                    {item.name}
                  </span>
                  <span className="text-[8px] font-bold text-[#8C7B6B] leading-none">
                    {item.badge ?? 'En mochila'}
                  </span>
                </div>
              ))}

              {hiddenGearCount > 0 && (
                <div className="flex flex-col items-center justify-center rounded-xl border border-[#D8CBB8] bg-[#EDE6D8] p-1.5 text-center">
                  <span className="font-mono text-xs font-black text-[#241E1A]">
                    +{hiddenGearCount}
                  </span>
                  <span className="text-[8px] font-bold text-[#5C5147] leading-tight">
                    más objetos
                  </span>
                </div>
              )}

              {visibleGear.length === 0 && (
                <div className="col-span-4 flex items-center justify-center rounded-xl border border-dashed border-[#D8CBB8] bg-white/70 px-2 py-2 text-center">
                  <span className="text-[10px] font-semibold text-[#8C7B6B]">
                    Sin objetos aún · Visita el Ayuntamiento / Tienda
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
