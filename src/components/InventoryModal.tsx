import { useMemo, useState } from 'react';
import {
  Backpack,
  Check,
  Coins,
  Crosshair,
  Crown,
  Fish,
  Flag,
  Flame,
  Glasses,
  Lock,
  Shirt,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  Vault,
  X,
  Zap,
} from 'lucide-react';
import { FISH_SPECIES_BY_SLUG, HUNT_SPECIES_BY_SLUG } from '../shared/constants.ts';
import type {
  PassiveItemInfo,
  PlayerClanCosmeticInfo,
  PlayerFishEntry,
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
  huntInventory?: PlayerHuntEntry[];
  onSelectWeapon: (weapon: WeaponKind) => void;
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
  ammoCount,
  activeWeapon,
  shopItems,
  passiveItems,
  clanCosmetics,
  fishInventory,
  huntInventory = [],
  onSelectWeapon,
  onClose,
}: InventoryModalProps) {
  const [subTab, setSubTab] = useState<'fish' | 'hunt'>('fish');

  const ownedSlugs = useMemo(
    () => new Set(shopItems.filter((s) => s.owned).map((s) => s.slug)),
    [shopItems],
  );

  const rarityOrder = { legendario: 0, epico: 1, normal: 2, comun: 3 };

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
      {/* No-scroll single-screen grid inventory */}
      <div className="w-full max-w-md rounded-2xl border-2 border-[#3E352D] bg-[#FAF8F5] shadow-2xl overflow-hidden">
        {/* Compact Header */}
        <div className="flex items-center justify-between bg-[#241E1A] px-3.5 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Backpack className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold leading-tight">
                Tu Inventario
              </h2>
              <p className="text-[10px] font-semibold text-stone-300">
                Armas, munición, peces y piezas de caza en Alcalá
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

        <div className="p-2.5 space-y-2.5">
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
