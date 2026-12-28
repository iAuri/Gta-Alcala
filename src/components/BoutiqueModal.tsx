import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Glasses,
  Shirt,
  ShoppingBag,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { PlayerProfile, ShopItemInfo, WalletInfo } from '../shared/types.ts';
import { sfx } from '../lib/audio.ts';

type BoutiqueCategory = 'todo' | 'outfit' | 'shirt' | 'pants' | 'hat' | 'accessory';

interface BoutiqueModalProps {
  open: boolean;
  profile: PlayerProfile;
  wallet: WalletInfo;
  shopItems: ShopItemInfo[];
  busyKey: string | null;
  onBuyShopItem: (id: number) => void;
  onEquipShopItem: (id: number) => void;
  onUnequipShopItem: (id: number) => void;
  onClose: () => void;
}

const CATEGORY_TABS: { id: BoutiqueCategory; label: string }[] = [
  { id: 'todo', label: 'Todo el escaparate' },
  { id: 'outfit', label: 'Atuendos completos' },
  { id: 'shirt', label: 'Camisas y chaquetas' },
  { id: 'pants', label: 'Pantalones' },
  { id: 'hat', label: 'Gorras y sombreros' },
  { id: 'accessory', label: 'Gafas y accesorios' },
];

const TYPE_LABEL: Record<string, string> = {
  outfit: 'Atuendo',
  shirt: 'Parte superior',
  pants: 'Pantalón',
  hat: 'Cabeza',
  accessory: 'Complemento',
};

function renderItemIcon(effectType: string, iconName: string, color?: string | null) {
  const cls = 'w-5 h-5';
  const col = color && color.toLowerCase() !== '#f8fafc' ? color : '#18181B';
  if (effectType === 'hat' && iconName === 'crown') return <Crown className={cls} style={{ color: col }} />;
  if (effectType === 'hat') return <Sun className={cls} style={{ color: col }} />;
  if (effectType === 'accessory' && iconName === 'glasses') {
    return <Glasses className={cls} style={{ color: col }} />;
  }
  if (effectType === 'shirt' || effectType === 'outfit') {
    return <Shirt className={cls} style={{ color: col }} />;
  }
  return <Sparkles className={cls} style={{ color: col }} />;
}

export const BoutiqueModal: React.FC<BoutiqueModalProps> = ({
  open,
  profile,
  wallet,
  shopItems,
  busyKey,
  onBuyShopItem,
  onEquipShopItem,
  onUnequipShopItem,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<BoutiqueCategory>('todo');
  const [onlyOwned, setOnlyOwned] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  const boutiqueItems = useMemo(
    () =>
      shopItems.filter(
        (item) =>
          item.category === 'boutique' ||
          (item.category === 'ropa' &&
            ['hat', 'accessory', 'shirt', 'pants', 'outfit'].includes(item.effectType)),
      ),
    [shopItems],
  );

  const ownedCount = useMemo(
    () => boutiqueItems.filter((item) => item.category === 'boutique' && item.owned).length,
    [boutiqueItems],
  );

  const filteredItems = useMemo(() => {
    return boutiqueItems.filter((item) => {
      if (onlyOwned && !item.owned) return false;
      if (activeTab === 'todo') return true;
      return item.effectType === activeTab;
    });
  }, [boutiqueItems, activeTab, onlyOwned]);

  const equippedOutfit = shopItems.find((s) => s.effectType === 'outfit' && s.equipped);
  const equippedPants = shopItems.find((s) => s.effectType === 'pants' && s.equipped);
  const equippedHatItem = shopItems.find(
    (s) => s.effectType === 'hat' && (s.equipped || s.effectValue === profile.hatStyle),
  );
  const equippedAccItem = shopItems.find(
    (s) => s.effectType === 'accessory' && (s.equipped || s.effectValue === profile.accessory),
  );

  if (!open) return null;

  const totalFunds = wallet.balance + Number(wallet.vaultBalance ?? 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2.5 sm:p-4 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Boutique Cristal Moda Alcalá"
        className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl border border-[#E5E0D8] bg-[#FAF9F6] text-[#18181B] shadow-2xl overflow-hidden"
      >
        {/* Editorial Glass Boutique Header */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-white border-b border-[#E5E0D8]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#18181B] text-[#FDE68A] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#18181B] truncate">
                  Boutique Cristal · Moda Alcalá
                </h2>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#92400E] bg-[#FEF3C7] border border-[#FCD34D] px-2 py-0.5 rounded-md">
                  +2 GZC/h por prenda · Cosmético
                </span>
              </div>
              <p className="text-xs text-[#6B5B45] truncate">
                Escaparate acristalado junto a Mercadona · {boutiqueItems.length} piezas exclusivas ({ownedCount} en tu armario)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-[#6B5B45]">
                Tu saldo
              </div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#18181B]">
                {totalFunds.toLocaleString('es-ES')} GZC
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                onClose();
              }}
              className="w-9 h-9 rounded-lg border border-[#E5E0D8] bg-[#FAF9F6] hover:bg-[#EFECE6] text-[#18181B] flex items-center justify-center transition"
              title="Cerrar boutique"
              aria-label="Cerrar boutique"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Equipped Look Summary Bar */}
        <div className="shrink-0 px-4 sm:px-6 py-2.5 bg-[#F4F1EA] border-b border-[#E5E0D8] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-semibold text-[#18181B]">Tu look actual:</span>
            <span className="inline-flex items-center gap-1.5 text-[#4F443A]">
              <span
                className="w-3 h-3 rounded-sm border border-black/20 inline-block"
                style={{ backgroundColor: profile.shirtColor || '#C2522C' }}
              />
              <span>Camisa</span>
            </span>
            <span className="text-[#4F443A]">
              Atuendo:{' '}
              <strong className="text-[#18181B]">
                {equippedOutfit ? equippedOutfit.name : 'Base'}
              </strong>
            </span>
            <span className="text-[#4F443A]">
              Pantalón:{' '}
              <strong className="text-[#18181B]">
                {equippedPants ? equippedPants.name : 'Clásico'}
              </strong>
            </span>
            <span className="text-[#4F443A]">
              Cabeza:{' '}
              <strong className="text-[#18181B]">
                {equippedHatItem && profile.hatStyle !== 'ninguno' ? equippedHatItem.name : 'Sin gorro'}
              </strong>
            </span>
            <span className="text-[#4F443A]">
              Accesorio:{' '}
              <strong className="text-[#18181B]">
                {equippedAccItem && profile.accessory !== 'ninguno' ? equippedAccItem.name : 'Ninguno'}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              sfx.tap();
              setOnlyOwned((v) => !v);
            }}
            className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition ${
              onlyOwned
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-white text-[#4F443A] border-[#D8D0C5] hover:bg-[#FAF9F6]'
            }`}
          >
            {onlyOwned ? 'Mostrando mi armario' : 'Ver solo mi armario'}
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="shrink-0 px-4 sm:px-6 pt-3 pb-2 bg-[#FAF9F6] border-b border-[#E5E0D8] flex items-center gap-1.5 overflow-x-auto">
          {CATEGORY_TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  sfx.tap();
                  setActiveTab(t.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition ${
                  active
                    ? 'bg-[#18181B] text-white border-[#18181B]'
                    : 'bg-white text-[#4F443A] border-[#E5E0D8] hover:border-[#C5BEB2]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Garment Catalog Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#6B5B45]">
              Aún no tienes prendas compradas en esta categoría. Explora el escaparate completo.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredItems.map((item) => {
                const canAfford = totalFunds >= item.price;
                const isBuying = busyKey === `shop-${item.id}`;
                const isEquiping = busyKey === `eq-${item.id}`;
                const isEquipped =
                  item.equipped ||
                  (item.effectType === 'shirt' &&
                    item.effectValue.toLowerCase() === (profile.shirtColor || '').toLowerCase()) ||
                  (item.effectType === 'hat' && item.effectValue === profile.hatStyle) ||
                  (item.effectType === 'accessory' && item.effectValue === profile.accessory);
                const canUnequip = item.owned && isEquipped && item.effectType !== 'shirt';
                const swatchColor = item.color ?? '#C2522C';

                return (
                  <article
                    key={item.id}
                    className={`rounded-xl bg-white border p-4 flex flex-col justify-between gap-3 transition ${
                      isEquipped
                        ? 'border-[#18181B] ring-1 ring-[#18181B]/15'
                        : 'border-[#E5E0D8] hover:border-[#C8C0B4]'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-10 h-10 rounded-lg border border-[#E5E0D8] flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${swatchColor}20` }}
                          >
                            {renderItemIcon(item.effectType, item.iconName, swatchColor)}
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B5B45] block">
                              {TYPE_LABEL[item.effectType] ?? 'Cosmético'}
                            </span>
                            <h3 className="font-display text-sm font-bold text-[#18181B] leading-snug">
                              {item.name}
                            </h3>
                          </div>
                        </div>

                        <div
                          className="w-5 h-5 rounded-md border border-black/20 shrink-0"
                          style={{ backgroundColor: swatchColor }}
                          title={`Color ${swatchColor}`}
                        />
                      </div>

                      <p className="text-xs text-[#5C4F42] leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-[#F0ECE3] flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono-num text-sm font-bold text-[#18181B]">
                          {item.price.toLocaleString('es-ES')} GZC
                        </div>
                        {item.category === 'boutique' && (
                          <div className="font-mono-num text-[10px] font-semibold text-[#6B5B45]">
                            +2 GZC/h simbólico
                          </div>
                        )}
                      </div>

                      {item.owned ? (
                        <div className="flex items-center gap-1.5">
                          {isEquipped ? (
                            <>
                              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
                                <Check className="w-3.5 h-3.5" />
                                Puesto
                              </span>
                              {canUnequip && (
                                <button
                                  type="button"
                                  onClick={() => onUnequipShopItem(item.id)}
                                  disabled={isEquiping}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#D8D0C5] bg-white hover:bg-[#FAF9F6] text-xs font-semibold text-[#4F443A] transition"
                                >
                                  Quitar
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEquipShopItem(item.id)}
                              disabled={isEquiping}
                              className="px-3.5 py-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold transition"
                            >
                              {isEquiping ? 'Poniendo…' : 'Ponerse'}
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onBuyShopItem(item.id)}
                          disabled={!canAfford || isBuying}
                          className="px-3.5 py-1.5 rounded-lg bg-[#B45309] hover:bg-[#92400E] disabled:bg-[#E5E0D8] disabled:text-[#78716C] text-white text-xs font-semibold transition"
                        >
                          {isBuying ? 'Comprando…' : canAfford ? 'Comprar' : 'Sin saldo'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
