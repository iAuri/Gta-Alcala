import { useEffect, useMemo, useState } from 'react';
import { Anchor, Check, Coins, Crosshair, Fish, ShoppingBag, Store, Wrench, X } from 'lucide-react';
import {
  FISHING_HOOKS,
  FISHING_HOOKS_BY_SLUG,
  FISHING_RARITY_LABELS,
  FISHING_RARITY_PROBS_BY_TIER,
  FISHING_RODS,
  FISHING_RODS_BY_SLUG,
  FISH_SPECIES_BY_SLUG,
  HUNTING_AMMO_MAX_STOCK,
  HUNTING_AMMO_PACKS,
  HUNTING_AMMO_UNIT_PRICE,
  HUNTING_SHOTGUNS,
  HUNTING_SHOTGUNS_BY_SLUG,
  FISH_DAILY_SELL_CAP,
  HUNT_DAILY_SELL_CAP,
  HUNT_SPECIES_BY_SLUG,
  MEGALODON_PITY_THRESHOLD,
  createDefaultFishingGearState,
  createDefaultHuntingGearState,
  formatFishWeight,
} from '../shared/constants.ts';
import type {
  BootstrapResponse,
  PlayerFishEntry,
  PlayerFishingGearState,
  PlayerHuntEntry,
  PlayerHuntingGearState,
} from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { FishIllustration } from './FishIllustration.tsx';
import { AnimalIllustration } from './AnimalIllustration.tsx';

type LaCorachaTab = 'fish' | 'hunt' | 'gear' | 'hunt-gear';

interface LaCorachaModalProps {
  open: boolean;
  fishInventory: PlayerFishEntry[];
  huntInventory?: PlayerHuntEntry[];
  fishingGear?: PlayerFishingGearState;
  huntingGear?: PlayerHuntingGearState;
  balance?: number;
  defaultTab?: LaCorachaTab;
  onClose: () => void;
  onSoldSuccess: (nextState: BootstrapResponse, summary: { soldCount: number; totalGzc: number }) => void;
  onGearUpdate?: (nextState: BootstrapResponse) => void;
  onNotify: (msg: string) => void;
}

export function LaCorachaModal({
  open,
  fishInventory,
  huntInventory = [],
  fishingGear,
  huntingGear,
  balance = 0,
  defaultTab = 'fish',
  onClose,
  onSoldSuccess,
  onGearUpdate,
  onNotify,
}: LaCorachaModalProps) {
  const [activeTab, setActiveTab] = useState<LaCorachaTab>(defaultTab);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [fishSellStatus, setFishSellStatus] = useState<{
    earnedToday: number;
    dailyCap: number;
    remaining: number;
  }>({
    earnedToday: 0,
    dailyCap: FISH_DAILY_SELL_CAP,
    remaining: FISH_DAILY_SELL_CAP,
  });
  const [huntSellStatus, setHuntSellStatus] = useState<{
    earnedToday: number;
    dailyCap: number;
    remaining: number;
  }>({
    earnedToday: 0,
    dailyCap: HUNT_DAILY_SELL_CAP,
    remaining: HUNT_DAILY_SELL_CAP,
  });

  useEffect(() => {
    if (open) {
      setActiveTab(defaultTab);
      void authFetch('/api/fishing/sell-status')
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as {
            earnedToday?: number;
            dailyCap?: number;
            remaining?: number;
          };
          const dailyCap = Number(data.dailyCap ?? FISH_DAILY_SELL_CAP);
          const earnedToday = Math.max(0, Number(data.earnedToday ?? 0));
          setFishSellStatus({
            earnedToday,
            dailyCap,
            remaining: Math.max(0, Number(data.remaining ?? dailyCap - earnedToday)),
          });
        })
        .catch(() => {});
      void authFetch('/api/hunting/sell-status')
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as {
            earnedToday?: number;
            dailyCap?: number;
            remaining?: number;
          };
          const dailyCap = Number(data.dailyCap ?? HUNT_DAILY_SELL_CAP);
          const earnedToday = Math.max(0, Number(data.earnedToday ?? 0));
          setHuntSellStatus({
            earnedToday,
            dailyCap,
            remaining: Math.max(0, Number(data.remaining ?? dailyCap - earnedToday)),
          });
        })
        .catch(() => {});
    }
  }, [open, defaultTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  const gear = fishingGear ?? createDefaultFishingGearState();
  const huntGear = huntingGear ?? createDefaultHuntingGearState();
  const equippedShotgunDef =
    HUNTING_SHOTGUNS_BY_SLUG.get(huntGear.equippedShotgunSlug) ?? HUNTING_SHOTGUNS[0];
  const equippedShotgunState = huntGear.shotguns?.find(
    (s) => s.slug === equippedShotgunDef.slug,
  );
  const equippedRodDef = FISHING_RODS_BY_SLUG.get(gear.equippedRodSlug) ?? FISHING_RODS[0];
  const equippedHookDef = FISHING_HOOKS_BY_SLUG.get(gear.equippedHookSlug) ?? FISHING_HOOKS[0];
  const equippedRodState = gear.rods.find((r) => r.slug === equippedRodDef.slug);
  const equippedHookState = gear.hooks.find((h) => h.slug === equippedHookDef.slug);
  const activeProbs = FISHING_RARITY_PROBS_BY_TIER[gear.effectiveTier] ?? FISHING_RARITY_PROBS_BY_TIER[1];

  const rarityOrder = { mitico: -1, legendario: 0, epico: 1, normal: 2, comun: 3 };

  const enrichedFish = useMemo(() => {
    return fishInventory
      .filter((f) => f.quantity > 0)
      .map((entry) => ({
        entry,
        species: FISH_SPECIES_BY_SLUG.get(entry.speciesSlug) ?? null,
      }))
      .filter((x): x is { entry: PlayerFishEntry; species: NonNullable<typeof x.species> } => x.species !== null)
      .sort((a, b) => rarityOrder[a.species.rarity] - rarityOrder[b.species.rarity]);
  }, [fishInventory]);

  const enrichedHunt = useMemo(() => {
    return huntInventory
      .filter((h) => h.quantity > 0)
      .map((entry) => ({
        entry,
        species: HUNT_SPECIES_BY_SLUG.get(entry.speciesSlug) ?? null,
      }))
      .filter((x): x is { entry: PlayerHuntEntry; species: NonNullable<typeof x.species> } => x.species !== null)
      .sort((a, b) => rarityOrder[a.species.rarity] - rarityOrder[b.species.rarity]);
  }, [huntInventory]);

  const totalFishCount = enrichedFish.reduce((sum, x) => sum + x.entry.quantity, 0);
  const totalFishGzc = enrichedFish.reduce((sum, x) => sum + x.entry.totalValueGzc, 0);

  const totalHuntCount = enrichedHunt.reduce((sum, x) => sum + x.entry.quantity, 0);
  const totalHuntGzc = enrichedHunt.reduce((sum, x) => sum + x.entry.totalValueGzc, 0);

  if (!open) return null;

  const sellItem = async (kind: 'fish' | 'hunt', speciesSlug: string | null, quantity?: number) => {
    const key = speciesSlug ? `${kind}:${speciesSlug}:${quantity ?? 'all'}` : `${kind}:ALL`;
    setBusySlug(key);
    try {
      const endpoint = kind === 'fish' ? '/api/fishing/sell' : '/api/hunting/sell';
      const resRaw = await authFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          speciesSlug,
          ...(quantity ? { quantity } : {}),
        }),
      });
      const res = (await resRaw.json().catch(() => ({}))) as {
        error?: string;
        soldCount: number;
        totalGzc: number;
        skippedCount?: number;
        earnedToday?: number;
        dailyCap?: number;
        remaining?: number;
        state: BootstrapResponse;
      };
      if (!resRaw.ok) {
        throw new Error(res.error ?? 'No se pudo completar la venta');
      }
      if (kind === 'fish' && typeof res.earnedToday === 'number') {
        const dailyCap = Number(res.dailyCap ?? FISH_DAILY_SELL_CAP);
        const earnedToday = Math.max(0, res.earnedToday);
        setFishSellStatus({
          earnedToday,
          dailyCap,
          remaining: Math.max(0, Number(res.remaining ?? dailyCap - earnedToday)),
        });
      }
      if (kind === 'hunt' && typeof res.earnedToday === 'number') {
        const dailyCap = Number(res.dailyCap ?? HUNT_DAILY_SELL_CAP);
        const earnedToday = Math.max(0, res.earnedToday);
        setHuntSellStatus({
          earnedToday,
          dailyCap,
          remaining: Math.max(0, Number(res.remaining ?? dailyCap - earnedToday)),
        });
      }
      sfx.coin();
      onSoldSuccess(res.state, { soldCount: res.soldCount, totalGzc: res.totalGzc });
      if ((res.skippedCount ?? 0) > 0) {
        const capLabel = kind === 'fish' ? FISH_DAILY_SELL_CAP : HUNT_DAILY_SELL_CAP;
        const unitLabel = kind === 'fish'
          ? (res.soldCount === 1 ? 'pez' : 'peces')
          : (res.soldCount === 1 ? 'pieza' : 'piezas');
        const bagLabel = kind === 'fish' ? 'cesto' : 'zurrón';
        const verbLabel = kind === 'fish'
          ? (res.soldCount === 1 ? 'Vendido' : 'Vendidos')
          : (res.soldCount === 1 ? 'Vendida' : 'Vendidas');
        onNotify(
          `${verbLabel} ${res.soldCount} ${unitLabel} (+${res.totalGzc.toLocaleString('es-ES')} GZC). ${res.skippedCount} siguen en tu ${bagLabel} por el límite diario de ${(res.dailyCap ?? capLabel).toLocaleString('es-ES')} GZC.`,
        );
      }
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudo completar la venta');
    } finally {
      setBusySlug(null);
    }
  };

  const handleBuyRod = async (rodSlug: string, label: string) => {
    setBusySlug(`buy-rod:${rodSlug}`);
    try {
      const resRaw = await authFetch('/api/fishing/gear/buy-rod', {
        method: 'POST',
        body: JSON.stringify({ rodSlug }),
      });
      const res = (await resRaw.json().catch(() => ({}))) as {
        error?: string;
        usesLeft?: number;
        state?: BootstrapResponse;
      };
      if (!resRaw.ok || !res.state) {
        throw new Error(res.error ?? 'No se pudo comprar la caña');
      }
      sfx.buy();
      onGearUpdate?.(res.state);
      onNotify(`Equipada ${label} (${res.usesLeft ?? 0} usos disponibles).`);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudo comprar la caña');
    } finally {
      setBusySlug(null);
    }
  };

  const handleBuyHook = async (hookSlug: string, label: string, packSize: number) => {
    setBusySlug(`buy-hook:${hookSlug}`);
    try {
      const resRaw = await authFetch('/api/fishing/gear/buy-hook', {
        method: 'POST',
        body: JSON.stringify({ hookSlug }),
      });
      const res = (await resRaw.json().catch(() => ({}))) as {
        error?: string;
        quantity?: number;
        state?: BootstrapResponse;
      };
      if (!resRaw.ok || !res.state) {
        throw new Error(res.error ?? 'No se pudo comprar el pack de anzuelos');
      }
      sfx.buy();
      onGearUpdate?.(res.state);
      onNotify(`Comprado pack x${packSize} de ${label} (total: ${res.quantity ?? 0}).`);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudo comprar el pack de anzuelos');
    } finally {
      setBusySlug(null);
    }
  };

  const handleEquip = async (payload: { rodSlug?: string; hookSlug?: string }, label: string) => {
    const key = payload.rodSlug ? `eq-rod:${payload.rodSlug}` : `eq-hook:${payload.hookSlug}`;
    setBusySlug(key);
    try {
      const resRaw = await authFetch('/api/fishing/gear/equip', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const res = (await resRaw.json().catch(() => ({}))) as {
        error?: string;
        state?: BootstrapResponse;
      };
      if (!resRaw.ok || !res.state) {
        throw new Error(res.error ?? 'No se pudo equipar');
      }
      sfx.tap();
      onGearUpdate?.(res.state);
      onNotify(`Equipado: ${label}.`);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudo equipar');
    } finally {
      setBusySlug(null);
    }
  };

  const handleBuyShotgun = async (shotgunSlug: string, label: string, capacity: number) => {
    setBusySlug(`buy-gun:${shotgunSlug}`);
    try {
      const resRaw = await authFetch('/api/hunting/gear/buy-shotgun', {
        method: 'POST',
        body: JSON.stringify({ shotgunSlug }),
      });
      const res = (await resRaw.json().catch(() => ({}))) as {
        error?: string;
        usesLeft?: number;
        state?: BootstrapResponse;
      };
      if (!resRaw.ok || !res.state) {
        throw new Error(res.error ?? 'No se pudo comprar la escopeta');
      }
      sfx.buy();
      onGearUpdate?.(res.state);
      onNotify(
        `Equipada ${label} (${capacity} balas · ${res.usesLeft ?? 0} usos disponibles).`,
      );
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudo comprar la escopeta');
    } finally {
      setBusySlug(null);
    }
  };

  const handleEquipShotgun = async (shotgunSlug: string, label: string) => {
    setBusySlug(`eq-gun:${shotgunSlug}`);
    try {
      const resRaw = await authFetch('/api/hunting/gear/equip', {
        method: 'POST',
        body: JSON.stringify({ shotgunSlug }),
      });
      const res = (await resRaw.json().catch(() => ({}))) as {
        error?: string;
        state?: BootstrapResponse;
      };
      if (!resRaw.ok || !res.state) {
        throw new Error(res.error ?? 'No se pudo equipar la escopeta');
      }
      sfx.tap();
      onGearUpdate?.(res.state);
      onNotify(`Equipada: ${label}.`);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudo equipar la escopeta');
    } finally {
      setBusySlug(null);
    }
  };

  const handleBuyAmmo = async (quantity: number) => {
    setBusySlug(`buy-ammo:${quantity}`);
    try {
      const resRaw = await authFetch('/api/hunting/gear/buy-ammo', {
        method: 'POST',
        body: JSON.stringify({ quantity }),
      });
      const res = (await resRaw.json().catch(() => ({}))) as {
        error?: string;
        ammo?: number;
        state?: BootstrapResponse;
      };
      if (!resRaw.ok || !res.state) {
        throw new Error(res.error ?? 'No se pudieron comprar cartuchos');
      }
      sfx.buy();
      onGearUpdate?.(res.state);
      onNotify(
        `Compradas ${quantity} ${quantity === 1 ? 'bala' : 'balas'} (total: ${res.ammo ?? 0}).`,
      );
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudieron comprar cartuchos');
    } finally {
      setBusySlug(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-3 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl border-2 border-[#3F5A36] bg-[#FAF8F5] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#2D4728] px-4 py-3 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Store className="h-5 w-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight">
                La Coracha · Lonja y Tienda
              </h2>
              <p className="text-[11px] font-semibold text-emerald-100">
                Venta de capturas, cañas con desgaste y anzuelos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25"
            aria-label="Cerrar La Coracha"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="grid grid-cols-4 border-b border-[#E6DFD5] bg-[#EFECE6] p-1.5 gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('fish')}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-black transition-all ${
              activeTab === 'fish'
                ? 'bg-white text-[#0E7490] shadow-sm'
                : 'text-[#6B5B45] hover:text-[#241E1A]'
            }`}
          >
            <Fish className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Peces ({totalFishCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('hunt')}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-black transition-all ${
              activeTab === 'hunt'
                ? 'bg-white text-[#3F5A36] shadow-sm'
                : 'text-[#6B5B45] hover:text-[#241E1A]'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Caza ({totalHuntCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gear')}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-black transition-all ${
              activeTab === 'gear'
                ? 'bg-white text-[#B45309] shadow-sm'
                : 'text-[#6B5B45] hover:text-[#241E1A]'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Pesca</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('hunt-gear')}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-black transition-all ${
              activeTab === 'hunt-gear'
                ? 'bg-white text-[#4D7C0F] shadow-sm'
                : 'text-[#6B5B45] hover:text-[#241E1A]'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Armería</span>
          </button>
        </div>

        {/* Summary Banner */}
        {activeTab === 'fish' || activeTab === 'hunt' ? (
          <div className="border-b border-[#E6DFD5] bg-white px-4 py-3 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8C7B6B]">
                  {activeTab === 'fish' ? 'Total en cesto' : 'Piezas en zurrón'}
                </span>
                <p className="text-sm font-extrabold text-[#241E1A]">
                  {activeTab === 'fish' ? totalFishCount : totalHuntCount}{' '}
                  {activeTab === 'fish'
                    ? totalFishCount === 1
                      ? 'pez'
                      : 'peces'
                    : totalHuntCount === 1
                      ? 'pieza'
                      : 'piezas'}{' '}
                  ·{' '}
                  <span className="text-[#B45309] font-mono">
                    {(activeTab === 'fish' ? totalFishGzc : totalHuntGzc).toLocaleString('es-ES')} GZC
                  </span>
                </p>
              </div>
              <button
                type="button"
                disabled={
                  (activeTab === 'fish' ? totalFishCount : totalHuntCount) === 0 ||
                  (activeTab === 'fish' ? fishSellStatus.remaining : huntSellStatus.remaining) <= 0 ||
                  busySlug !== null
                }
                onClick={() => void sellItem(activeTab, null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B45309] px-3.5 py-2 text-xs font-extrabold text-white shadow hover:bg-[#92400E] disabled:opacity-45"
              >
                <Coins className="h-3.5 w-3.5" />
                {busySlug === `${activeTab}:ALL`
                  ? 'Vendiendo...'
                  : (activeTab === 'fish' ? fishSellStatus.remaining : huntSellStatus.remaining) <= 0
                    ? 'Cupo lleno'
                    : (activeTab === 'fish' ? totalFishGzc : totalHuntGzc) >
                        (activeTab === 'fish' ? fishSellStatus.remaining : huntSellStatus.remaining)
                      ? 'Vender hasta cupo'
                      : 'Vender todo'}
              </button>
            </div>
            {(() => {
              const status = activeTab === 'fish' ? fishSellStatus : huntSellStatus;
              const bagVal = activeTab === 'fish' ? totalFishGzc : totalHuntGzc;
              const label = activeTab === 'fish' ? 'pesca' : 'caza';
              const readyToFill = status.remaining > 0 && bagVal >= status.remaining;
              return (
                <div className="rounded-xl border border-[#D8CBB8] bg-[#FAF8F5] px-3 py-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold">
                    <span className={status.remaining <= 0 ? 'text-red-700' : readyToFill ? 'text-amber-700' : 'text-[#3F5A36]'}>
                      {status.remaining <= 0
                        ? 'Cupo diario completado · Bloqueado hasta las 10:00'
                        : readyToFill
                          ? `¡Ya puedes completar los ${status.dailyCap.toLocaleString('es-ES')} GZC! Vende ahora`
                          : `Cupo diario de ${label} · Quedan ${status.remaining.toLocaleString('es-ES')} GZC`}
                    </span>
                    <span className="font-mono text-[#241E1A]">
                      {status.earnedToday.toLocaleString('es-ES')} /{' '}
                      {status.dailyCap.toLocaleString('es-ES')}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6DFD5]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (status.earnedToday / Math.max(1, status.dailyCap)) * 100,
                          ),
                        )}%`,
                        backgroundColor: status.remaining <= 0 ? '#DC2626' : readyToFill ? '#D97706' : '#3F5A36',
                      }}
                    />
                  </div>
                </div>
              );
            })()}
          </div>
        ) : activeTab === 'gear' ? (
          <div className="border-b border-[#E6DFD5] bg-white px-4 py-2.5 shrink-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8C7B6B]">
                  Equipo activo · Nivel {gear.effectiveTier}
                </span>
                <p className="truncate text-xs font-extrabold text-[#241E1A]">
                  {equippedRodDef.name}{' '}
                  <span className="text-[#6B5B45] font-mono">
                    (
                    {equippedRodDef.maxDurability === 0
                      ? '∞'
                      : `${equippedRodState?.usesLeft ?? 0} usos`}
                    )
                  </span>{' '}
                  + {equippedHookDef.name}{' '}
                  <span className="text-[#6B5B45] font-mono">
                    ({equippedHookDef.packSize === 0 ? '∞' : `x${equippedHookState?.quantity ?? 0}`})
                  </span>
                </p>
              </div>
              <div className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#FEF3C7] border border-[#E7D4A3] px-2.5 py-1 text-xs font-mono font-black text-[#92400E]">
                <Coins className="h-3.5 w-3.5" />
                {balance.toLocaleString('es-ES')}
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1 text-center text-[10px] font-extrabold">
              <div className="rounded-lg bg-slate-100 py-1 text-slate-700">
                Común {activeProbs.comun}%
              </div>
              <div className="rounded-lg bg-emerald-100 py-1 text-emerald-800">
                Normal {activeProbs.normal}%
              </div>
              <div className="rounded-lg bg-violet-100 py-1 text-violet-800">
                Épico {activeProbs.epico}%
              </div>
              <div className="rounded-lg bg-amber-100 py-1 text-amber-800">
                Legend. {activeProbs.legendario}%
              </div>
            </div>
            <div
              className={`flex items-center justify-between rounded-lg px-2.5 py-1 text-[10px] font-black ${
                gear.megalodonReady
                  ? 'bg-[#7F1D1D] text-amber-200 animate-mega-glow'
                  : 'bg-[#F3EFE8] text-[#5C5147]'
              }`}
            >
              <span>
                {gear.megalodonReady
                  ? '¡Megalodón Abismal listo en tu próximo lance!'
                  : 'Racha hacia Megalodón (sin legendario)'}
              </span>
              <span className="font-mono">
                {Math.min(gear.castsSinceLegendary ?? 0, MEGALODON_PITY_THRESHOLD)}/{MEGALODON_PITY_THRESHOLD}
              </span>
            </div>
          </div>
        ) : (
          <div className="border-b border-[#E6DFD5] bg-white px-4 py-2.5 shrink-0 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8C7B6B]">
                Armería de Caza · {equippedShotgunDef.capacity} balas/salida
              </span>
              <p className="truncate text-xs font-extrabold text-[#241E1A]">
                {equippedShotgunDef.name}{' '}
                <span className="text-[#6B5B45] font-mono">
                  (
                  {equippedShotgunDef.maxDurability === 0
                    ? '∞'
                    : `${equippedShotgunState?.usesLeft ?? 0} usos`}
                  )
                </span>{' '}
                ·{' '}
                <span className="font-mono text-[#3F5A36]">
                  Cartuchos: {huntGear.ammo}/{HUNTING_AMMO_MAX_STOCK}
                </span>
              </p>
            </div>
            <div className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#FEF3C7] border border-[#E7D4A3] px-2.5 py-1 text-xs font-mono font-black text-[#92400E]">
              <Coins className="h-3.5 w-3.5" />
              {balance.toLocaleString('es-ES')}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {activeTab === 'fish' ? (
            enrichedFish.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D8CBB8] bg-white px-4 py-8 text-center">
                <Fish className="mx-auto mb-2 h-9 w-9 text-[#8C7B6B]" />
                <p className="text-sm font-extrabold text-[#241E1A]">No llevas peces en el cesto</p>
                <p className="mt-1 text-xs font-medium text-[#5C5147]">
                  Pesca en el lago al norte de La Coracha para vender aquí tus capturas.
                </p>
              </div>
            ) : (
              enrichedFish.map(({ entry, species }) => {
                const unitAvg = Math.max(1, Math.round(entry.totalValueGzc / entry.quantity));
                const capReached = fishSellStatus.remaining <= 0;
                const partialStack =
                  !capReached && entry.totalValueGzc > fishSellStatus.remaining;
                const payoutLabel = Math.min(entry.totalValueGzc, fishSellStatus.remaining);
                const oneLabel = Math.min(unitAvg, fishSellStatus.remaining);
                return (
                  <div
                    key={species.slug}
                    className="flex items-center gap-3 rounded-xl border bg-white p-2.5 shadow-2xs"
                    style={{ borderColor: species.rarityColor }}
                  >
                    <div
                      className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-gradient-to-b from-[#0E3340] to-[#06181F]"
                      style={{ borderColor: species.rarityColor }}
                    >
                      <FishIllustration species={species} size={64} variant="photo" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-[#241E1A]">
                          {species.name}
                        </span>
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase"
                          style={{
                            backgroundColor: species.rarityBg,
                            color: species.rarityColor,
                          }}
                        >
                          {species.rarityLabel}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-[#5C5147]">
                        x{entry.quantity} · Récord {formatFishWeight(entry.bestWeightGrams)}
                      </p>
                      {!capReached && partialStack && (
                        <p className="text-[10px] font-bold text-amber-700">
                          Completa tu cupo diario exacto (+{payoutLabel.toLocaleString('es-ES')} GZC)
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <button
                        type="button"
                        disabled={busySlug !== null || capReached}
                        onClick={() => void sellItem('fish', species.slug)}
                        className="rounded-lg bg-[#3F5A36] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#31472A] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45]"
                      >
                        {partialStack
                          ? `Completar (+${payoutLabel.toLocaleString('es-ES')})`
                          : `+${entry.totalValueGzc.toLocaleString('es-ES')} GZC`}
                      </button>
                      {entry.quantity > 1 && (
                        <button
                          type="button"
                          disabled={busySlug !== null || capReached}
                          onClick={() => void sellItem('fish', species.slug, 1)}
                          className="text-[10px] font-bold text-[#6B5B45] underline disabled:opacity-45"
                        >
                          Vender 1 (+{oneLabel})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : activeTab === 'hunt' ? (
            enrichedHunt.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D8CBB8] bg-white px-4 py-8 text-center">
                <Crosshair className="mx-auto mb-2 h-9 w-9 text-[#8C7B6B]" />
                <p className="text-sm font-extrabold text-[#241E1A]">
                  No llevas piezas de caza en el zurrón
                </p>
                <p className="mt-1 text-xs font-medium text-[#5C5147]">
                  Adéntrate en el Pinar al sur de la sierra y caza ardillas, osos, jabalíes y ciervos para venderlos aquí.
                </p>
              </div>
            ) : (
              enrichedHunt.map(({ entry, species }) => {
                const unitAvg = Math.max(1, Math.round(entry.totalValueGzc / entry.quantity));
                const capReached = huntSellStatus.remaining <= 0;
                const partialStack =
                  !capReached && entry.totalValueGzc > huntSellStatus.remaining;
                const payoutLabel = Math.min(entry.totalValueGzc, huntSellStatus.remaining);
                const oneLabel = Math.min(unitAvg, huntSellStatus.remaining);
                return (
                  <div
                    key={species.slug}
                    className="flex items-center gap-3 rounded-xl border bg-white p-2.5 shadow-2xs"
                    style={{ borderColor: species.rarityColor }}
                  >
                    <div
                      className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-gradient-to-b from-[#1B3022] to-[#09140E]"
                      style={{ borderColor: species.rarityColor }}
                    >
                      <AnimalIllustration species={species} size={64} variant="photo" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-[#241E1A]">
                          {species.name}
                        </span>
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase"
                          style={{
                            backgroundColor: species.rarityBg,
                            color: species.rarityColor,
                          }}
                        >
                          {species.rarityLabel}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-[#5C5147]">
                        x{entry.quantity} · Récord{' '}
                        {entry.bestWeightGrams >= 1000
                          ? `${(entry.bestWeightGrams / 1000).toFixed(1)} kg`
                          : `${entry.bestWeightGrams} g`}
                      </p>
                      {!capReached && partialStack && (
                        <p className="text-[10px] font-bold text-amber-700">
                          Completa tu cupo diario exacto (+{payoutLabel.toLocaleString('es-ES')} GZC)
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <button
                        type="button"
                        disabled={busySlug !== null || capReached}
                        onClick={() => void sellItem('hunt', species.slug)}
                        className="rounded-lg bg-[#3F5A36] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#31472A] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45]"
                      >
                        {partialStack
                          ? `Completar (+${payoutLabel.toLocaleString('es-ES')})`
                          : `+${entry.totalValueGzc.toLocaleString('es-ES')} GZC`}
                      </button>
                      {entry.quantity > 1 && (
                        <button
                          type="button"
                          disabled={busySlug !== null || capReached}
                          onClick={() => void sellItem('hunt', species.slug, 1)}
                          className="text-[10px] font-bold text-[#6B5B45] underline disabled:opacity-45"
                        >
                          Vender 1 (+{oneLabel})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : activeTab === 'gear' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#D8CBB8] bg-[#FFFBEB] px-3 py-2 text-[11px] font-semibold text-[#78350F]">
                Cada lance gasta <strong>1 uso de caña</strong> y <strong>1 anzuelo</strong>. El nivel efectivo es el menor entre ambos: combina buena caña y anzuelos del mismo nivel para frenar y capturar Épicos y Legendarios.
              </div>

              {/* Cañas */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 px-0.5 text-xs font-black uppercase tracking-wider text-[#241E1A]">
                  <Wrench className="h-3.5 w-3.5 text-[#0E7490]" />
                  Cañas de Pescar
                </div>
                {FISHING_RODS.map((rod) => {
                  const owned = gear.rods.find((r) => r.slug === rod.slug);
                  const isInfinite = rod.maxDurability === 0;
                  const usesLeft = isInfinite ? -1 : owned?.usesLeft ?? 0;
                  const canEquip = isInfinite || usesLeft > 0;
                  const isEquipped = gear.equippedRodSlug === rod.slug;
                  const stackFull =
                    !isInfinite && usesLeft + rod.maxDurability > rod.maxStackDurability;
                  const canAfford = balance >= rod.price;
                  const slowPct = Math.round((1 - rod.fishSpeedMult) * 100);
                  const durPct = isInfinite
                    ? 100
                    : Math.min(100, Math.round((usesLeft / Math.max(1, rod.maxDurability)) * 100));

                  return (
                    <div
                      key={rod.slug}
                      className={`rounded-xl border-2 bg-white p-3 transition ${
                        isEquipped ? 'shadow-sm' : 'border-[#E6DFD5]'
                      }`}
                      style={isEquipped ? { borderColor: rod.accentColor } : undefined}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-[#241E1A]">
                              {rod.name}
                            </span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase text-white"
                              style={{ backgroundColor: rod.accentColor }}
                            >
                              Nv.{rod.tier}
                            </span>
                            <span className="rounded bg-[#F3EFE8] px-1.5 py-0.5 text-[9px] font-bold text-[#5C5147]">
                              Ideal: {FISHING_RARITY_LABELS[rod.maxRarity]}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] font-medium text-[#5C5147]">
                            {rod.description}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] font-bold text-[#3E352D]">
                            {slowPct > 0 && (
                              <span className="text-[#0E7490]">Pez -{slowPct}% vel.</span>
                            )}
                            {rod.barHeightBonus > 0 && (
                              <span className="text-[#15803D]">
                                Barra +{rod.barHeightBonus}%
                              </span>
                            )}
                            {rod.valueBonusPct > 0 && (
                              <span className="text-[#B45309]">Valor +{rod.valueBonusPct}%</span>
                            )}
                            <span className="text-[#6B5B45] font-mono">
                              {isInfinite
                                ? 'Durabilidad: ∞'
                                : `Usos: ${usesLeft}/${rod.maxStackDurability}`}
                            </span>
                          </div>
                          {!isInfinite && (
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${durPct}%`,
                                  backgroundColor:
                                    usesLeft > 8 ? rod.accentColor : usesLeft > 0 ? '#F59E0B' : '#DC2626',
                                }}
                              />
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          {isEquipped ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black text-white"
                              style={{ backgroundColor: rod.accentColor }}
                            >
                              <Check className="h-3 w-3" />
                              Equipada
                            </span>
                          ) : canEquip ? (
                            <button
                              type="button"
                              disabled={busySlug !== null}
                              onClick={() => void handleEquip({ rodSlug: rod.slug }, rod.name)}
                              className="rounded-lg border border-[#D8CBB8] bg-[#FAF8F5] px-2.5 py-1 text-[10px] font-extrabold text-[#241E1A] hover:bg-[#EFECE6] disabled:opacity-50"
                            >
                              Equipar
                            </button>
                          ) : null}

                          {!isInfinite && (
                            <button
                              type="button"
                              disabled={busySlug !== null || stackFull || !canAfford}
                              onClick={() => void handleBuyRod(rod.slug, rod.name)}
                              className="rounded-lg bg-[#B45309] px-2.5 py-1.5 text-[10px] font-extrabold text-white hover:bg-[#92400E] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45]"
                            >
                              {stackFull
                                ? 'Llena'
                                : busySlug === `buy-rod:${rod.slug}`
                                  ? '...'
                                  : `${usesLeft > 0 ? '+' : ''}${rod.maxDurability} usos · ${rod.price.toLocaleString('es-ES')}`}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Anzuelos */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-1.5 px-0.5 text-xs font-black uppercase tracking-wider text-[#241E1A]">
                  <Anchor className="h-3.5 w-3.5 text-[#7C3AED]" />
                  Anzuelos (1 por lance)
                </div>
                {FISHING_HOOKS.map((hook) => {
                  const owned = gear.hooks.find((h) => h.slug === hook.slug);
                  const isInfinite = hook.packSize === 0;
                  const qty = isInfinite ? -1 : owned?.quantity ?? 0;
                  const canEquip = isInfinite || qty > 0;
                  const isEquipped = gear.equippedHookSlug === hook.slug;
                  const stackFull = !isInfinite && qty + hook.packSize > hook.maxQuantity;
                  const canAfford = balance >= hook.packPrice;
                  const slowPct = Math.round((1 - hook.fishSpeedMult) * 100);
                  const dartPct = Math.round((1 - hook.dartMult) * 100);
                  const drainPct = Math.round((1 - hook.drainMult) * 100);

                  return (
                    <div
                      key={hook.slug}
                      className={`rounded-xl border-2 bg-white p-3 transition ${
                        isEquipped ? 'shadow-sm' : 'border-[#E6DFD5]'
                      }`}
                      style={isEquipped ? { borderColor: hook.accentColor } : undefined}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-[#241E1A]">
                              {hook.name}
                            </span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase text-white"
                              style={{ backgroundColor: hook.accentColor }}
                            >
                              Nv.{hook.tier}
                            </span>
                            <span className="rounded bg-[#F3EFE8] px-1.5 py-0.5 text-[9px] font-bold text-[#5C5147]">
                              Ideal: {FISHING_RARITY_LABELS[hook.maxRarity]}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] font-medium text-[#5C5147]">
                            {hook.description}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] font-bold text-[#3E352D]">
                            {slowPct > 0 && (
                              <span className="text-[#0E7490]">Pez -{slowPct}% vel.</span>
                            )}
                            {dartPct > 0 && (
                              <span className="text-[#7C3AED]">Fintas -{dartPct}%</span>
                            )}
                            {drainPct > 0 && (
                              <span className="text-[#15803D]">Drenaje -{drainPct}%</span>
                            )}
                            {hook.barHeightBonus > 0 && (
                              <span className="text-[#15803D]">
                                Barra +{hook.barHeightBonus}%
                              </span>
                            )}
                            <span className="text-[#6B5B45] font-mono">
                              {isInfinite ? 'Stock: ∞' : `Stock: ${qty}/${hook.maxQuantity}`}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          {isEquipped ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black text-white"
                              style={{ backgroundColor: hook.accentColor }}
                            >
                              <Check className="h-3 w-3" />
                              Equipado
                            </span>
                          ) : canEquip ? (
                            <button
                              type="button"
                              disabled={busySlug !== null}
                              onClick={() => void handleEquip({ hookSlug: hook.slug }, hook.name)}
                              className="rounded-lg border border-[#D8CBB8] bg-[#FAF8F5] px-2.5 py-1 text-[10px] font-extrabold text-[#241E1A] hover:bg-[#EFECE6] disabled:opacity-50"
                            >
                              Equipar
                            </button>
                          ) : null}

                          {!isInfinite && (
                            <button
                              type="button"
                              disabled={busySlug !== null || stackFull || !canAfford}
                              onClick={() =>
                                void handleBuyHook(hook.slug, hook.name, hook.packSize)
                              }
                              className="rounded-lg bg-[#3F5A36] px-2.5 py-1.5 text-[10px] font-extrabold text-white hover:bg-[#31472A] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45]"
                            >
                              {stackFull
                                ? 'Lleno'
                                : busySlug === `buy-hook:${hook.slug}`
                                  ? '...'
                                  : `x${hook.packSize} · ${hook.packPrice.toLocaleString('es-ES')} GZC`}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#C5E0B4] bg-[#F7FEE7] px-3 py-2 text-[11px] font-semibold text-[#365314]">
                Cada salida al bosque consume <strong>1 uso de escopeta</strong> (salvo la Básica) y cada disparo real gasta <strong>1 cartucho ({HUNTING_AMMO_UNIT_PRICE} GZC)</strong>. Las escopetas mejores añaden <strong>+1 bala extra</strong>. Probabilidades sin cambios.
              </div>

              {/* Compra de balas */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-xs font-black uppercase tracking-wider text-[#241E1A]">
                    Cartuchos de Caza ({HUNTING_AMMO_UNIT_PRICE} GZC / bala)
                  </span>
                  <span className="font-mono text-[11px] font-extrabold text-[#3F5A36]">
                    Stock: {huntGear.ammo}/{HUNTING_AMMO_MAX_STOCK}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {HUNTING_AMMO_PACKS.map((qty) => {
                    const cost = qty * HUNTING_AMMO_UNIT_PRICE;
                    const stockFull = huntGear.ammo + qty > HUNTING_AMMO_MAX_STOCK;
                    const canAfford = balance >= cost;
                    return (
                      <button
                        key={qty}
                        type="button"
                        disabled={busySlug !== null || stockFull || !canAfford}
                        onClick={() => void handleBuyAmmo(qty)}
                        className="rounded-xl border-2 border-[#D8CBB8] bg-white p-2.5 text-center transition hover:border-[#3F5A36] disabled:opacity-45"
                      >
                        <div className="mx-auto mb-1 flex items-center justify-center gap-0.5">
                          {Array.from({ length: qty === 1 ? 1 : qty === 10 ? 2 : 3 }).map((_, i) => (
                            <span
                              key={i}
                              className="inline-block h-4 w-2 rounded-t-full border border-amber-900 bg-gradient-to-b from-amber-300 via-amber-500 to-red-700"
                            />
                          ))}
                        </div>
                        <p className="text-xs font-black text-[#241E1A]">
                          +{qty} {qty === 1 ? 'bala' : 'balas'}
                        </p>
                        <p className="font-mono text-[10px] font-extrabold text-[#B45309]">
                          {stockFull ? 'Lleno' : `${cost} GZC`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Escopetas */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-1.5 px-0.5 text-xs font-black uppercase tracking-wider text-[#241E1A]">
                  <Crosshair className="h-3.5 w-3.5 text-[#3F5A36]" />
                  Escopetas (capacidad de balas)
                </div>
                {HUNTING_SHOTGUNS.map((gun) => {
                  const gunState = huntGear.shotguns?.find((s) => s.slug === gun.slug);
                  const isInfinite = gun.maxDurability === 0;
                  const usesLeft = isInfinite ? -1 : gunState?.usesLeft ?? 0;
                  const canEquip = isInfinite || usesLeft > 0;
                  const isEquipped = huntGear.equippedShotgunSlug === gun.slug;
                  const stackFull =
                    !isInfinite && usesLeft + gun.maxDurability > gun.maxStackDurability;
                  const canAfford = balance >= gun.price;
                  const durPct = isInfinite
                    ? 100
                    : Math.min(100, Math.round((usesLeft / Math.max(1, gun.maxDurability)) * 100));

                  return (
                    <div
                      key={gun.slug}
                      className={`rounded-xl border-2 bg-white p-3 transition ${
                        isEquipped ? 'shadow-sm' : 'border-[#E6DFD5]'
                      }`}
                      style={isEquipped ? { borderColor: gun.accentColor } : undefined}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-[#241E1A]">
                              {gun.name}
                            </span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase text-white"
                              style={{ backgroundColor: gun.accentColor }}
                            >
                              {gun.capacity} balas
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] font-medium text-[#5C5147]">
                            {gun.description}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <div className="flex items-center gap-1">
                              {Array.from({ length: gun.capacity }).map((_, i) => (
                                <span
                                  key={i}
                                  className="inline-block h-4 w-2 rounded-t-full border border-amber-900 bg-gradient-to-b from-amber-300 via-amber-500 to-red-700"
                                />
                              ))}
                            </div>
                            <span className="font-mono text-[10px] font-bold text-[#6B5B45]">
                              {isInfinite
                                ? 'Durabilidad: ∞'
                                : `Usos: ${usesLeft}/${gun.maxStackDurability}`}
                            </span>
                          </div>
                          {!isInfinite && (
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${durPct}%`,
                                  backgroundColor:
                                    usesLeft > 5 ? gun.accentColor : usesLeft > 0 ? '#F59E0B' : '#DC2626',
                                }}
                              />
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          {isEquipped ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black text-white"
                              style={{ backgroundColor: gun.accentColor }}
                            >
                              <Check className="h-3 w-3" />
                              Equipada
                            </span>
                          ) : canEquip ? (
                            <button
                              type="button"
                              disabled={busySlug !== null}
                              onClick={() => void handleEquipShotgun(gun.slug, gun.name)}
                              className="rounded-lg border border-[#D8CBB8] bg-[#FAF8F5] px-2.5 py-1 text-[10px] font-extrabold text-[#241E1A] hover:bg-[#EFECE6] disabled:opacity-50"
                            >
                              Equipar
                            </button>
                          ) : null}

                          {!isInfinite && (
                            <button
                              type="button"
                              disabled={busySlug !== null || stackFull || !canAfford}
                              onClick={() =>
                                void handleBuyShotgun(gun.slug, gun.name, gun.capacity)
                              }
                              className="rounded-lg bg-[#3F5A36] px-2.5 py-1.5 text-[10px] font-extrabold text-white hover:bg-[#31472A] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45]"
                            >
                              {stackFull
                                ? 'Llena'
                                : busySlug === `buy-gun:${gun.slug}`
                                  ? '...'
                                  : `${usesLeft > 0 ? '+' : ''}${gun.maxDurability} usos · ${gun.price.toLocaleString('es-ES')}`}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

