import { useMemo, useState } from 'react';
import { Coins, Crosshair, Fish, Store, X } from 'lucide-react';
import { FISH_SPECIES_BY_SLUG, HUNT_SPECIES_BY_SLUG } from '../shared/constants.ts';
import type { BootstrapResponse, PlayerFishEntry, PlayerHuntEntry } from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { FishIllustration } from './FishIllustration.tsx';
import { AnimalIllustration } from './AnimalIllustration.tsx';

interface LaCorachaModalProps {
  open: boolean;
  fishInventory: PlayerFishEntry[];
  huntInventory?: PlayerHuntEntry[];
  onClose: () => void;
  onSoldSuccess: (nextState: BootstrapResponse, summary: { soldCount: number; totalGzc: number }) => void;
  onNotify: (msg: string) => void;
}

export function LaCorachaModal({
  open,
  fishInventory,
  huntInventory = [],
  onClose,
  onSoldSuccess,
  onNotify,
}: LaCorachaModalProps) {
  const [activeTab, setActiveTab] = useState<'fish' | 'hunt'>('fish');
  const [busySlug, setBusySlug] = useState<string | null>(null);

  const rarityOrder = { legendario: 0, epico: 1, normal: 2, comun: 3 };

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
        state: BootstrapResponse;
      };
      if (!resRaw.ok) {
        throw new Error(res.error ?? 'No se pudo completar la venta');
      }
      sfx.coin();
      onSoldSuccess(res.state, { soldCount: res.soldCount, totalGzc: res.totalGzc });
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'No se pudo completar la venta');
    } finally {
      setBusySlug(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[88dvh] flex flex-col rounded-2xl border-2 border-[#3F5A36] bg-[#FAF8F5] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#2D4728] px-4 py-3 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Store className="h-5 w-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight">
                La Coracha · Lonja y Mercado
              </h2>
              <p className="text-[11px] font-semibold text-emerald-100">
                Punto oficial de venta de pesca y caza de Alcalá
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
        <div className="grid grid-cols-2 border-b border-[#E6DFD5] bg-[#EFECE6] p-1.5 gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('fish')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-black transition-all ${
              activeTab === 'fish'
                ? 'bg-white text-[#0E7490] shadow-sm'
                : 'text-[#6B5B45] hover:text-[#241E1A]'
            }`}
          >
            <Fish className="h-4 w-4" />
            Pescados ({totalFishCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('hunt')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-black transition-all ${
              activeTab === 'hunt'
                ? 'bg-white text-[#3F5A36] shadow-sm'
                : 'text-[#6B5B45] hover:text-[#241E1A]'
            }`}
          >
            <Crosshair className="h-4 w-4" />
            Caza del Pinar ({totalHuntCount})
          </button>
        </div>

        {/* Summary Banner */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E6DFD5] bg-white px-4 py-3 shrink-0">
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
              (activeTab === 'fish' ? totalFishCount : totalHuntCount) === 0 || busySlug !== null
            }
            onClick={() => void sellItem(activeTab, null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B45309] px-3.5 py-2 text-xs font-extrabold text-white shadow hover:bg-[#92400E] disabled:opacity-45"
          >
            <Coins className="h-3.5 w-3.5" />
            {busySlug === `${activeTab}:ALL` ? 'Vendiendo...' : 'Vender todo'}
          </button>
        </div>

        {/* Items List */}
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
                return (
                  <div
                    key={species.slug}
                    className="flex items-center gap-3 rounded-xl border bg-white p-2.5 shadow-2xs"
                    style={{ borderColor: species.rarityColor }}
                  >
                    <div
                      className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: species.rarityBg }}
                    >
                      <FishIllustration species={species} size={46} />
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
                          ? `${(entry.bestWeightGrams / 1000).toFixed(2)} kg`
                          : `${entry.bestWeightGrams} g`}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <button
                        type="button"
                        disabled={busySlug !== null}
                        onClick={() => void sellItem('fish', species.slug)}
                        className="rounded-lg bg-[#3F5A36] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#31472A] disabled:opacity-50"
                      >
                        +{entry.totalValueGzc.toLocaleString('es-ES')} GZC
                      </button>
                      {entry.quantity > 1 && (
                        <button
                          type="button"
                          disabled={busySlug !== null}
                          onClick={() => void sellItem('fish', species.slug, 1)}
                          className="text-[10px] font-bold text-[#6B5B45] underline"
                        >
                          Vender 1 (+{unitAvg})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : enrichedHunt.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8CBB8] bg-white px-4 py-8 text-center">
              <Crosshair className="mx-auto mb-2 h-9 w-9 text-[#8C7B6B]" />
              <p className="text-sm font-extrabold text-[#241E1A]">No llevas piezas de caza en el zurrón</p>
              <p className="mt-1 text-xs font-medium text-[#5C5147]">
                Adéntrate en el Pinar al sur de la sierra y caza ardillas, osos, jabalíes y ciervos para venderlos aquí.
              </p>
            </div>
          ) : (
            enrichedHunt.map(({ entry, species }) => {
              const unitAvg = Math.max(1, Math.round(entry.totalValueGzc / entry.quantity));
              return (
                <div
                  key={species.slug}
                  className="flex items-center gap-3 rounded-xl border bg-white p-2.5 shadow-2xs"
                  style={{ borderColor: species.rarityColor }}
                >
                  <div
                    className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: species.rarityBg }}
                  >
                    <AnimalIllustration species={species} size={46} />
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
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <button
                      type="button"
                      disabled={busySlug !== null}
                      onClick={() => void sellItem('hunt', species.slug)}
                      className="rounded-lg bg-[#3F5A36] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#31472A] disabled:opacity-50"
                    >
                      +{entry.totalValueGzc.toLocaleString('es-ES')} GZC
                    </button>
                    {entry.quantity > 1 && (
                      <button
                        type="button"
                        disabled={busySlug !== null}
                        onClick={() => void sellItem('hunt', species.slug, 1)}
                        className="text-[10px] font-bold text-[#6B5B45] underline"
                      >
                        Vender 1 (+{unitAvg})
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
