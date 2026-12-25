import React, { useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Crosshair,
  Crown,
  Flag,
  Glasses,
  Shirt,
  Sparkles,
  Sun,
  TrendingUp,
  Vault,
} from 'lucide-react';
import type { PassiveItemInfo, PlayerProfile, ShopItemInfo, WalletInfo } from '../shared/types.ts';

interface Props {
  profile: PlayerProfile;
  wallet: WalletInfo;
  shopItems: ShopItemInfo[];
  passiveItems: PassiveItemInfo[];
  busyKey: string | null;
  onBuyShopItem: (id: number) => void;
  onEquipShopItem: (id: number) => void;
  onBuyPassiveItem: (id: number) => void;
}

function renderIcon(name: string, color?: string | null) {
  const cls = 'w-5 h-5';
  const style = color ? { color } : undefined;
  switch (name) {
    case 'crosshair':
      return <Crosshair className={cls} style={style} />;
    case 'sun':
      return <Sun className={cls} style={style} />;
    case 'crown':
      return <Crown className={cls} style={style} />;
    case 'glasses':
      return <Glasses className={cls} style={style} />;
    case 'shirt':
      return <Shirt className={cls} style={style} />;
    case 'vault':
      return <Vault className={cls} style={style} />;
    case 'trending-up':
      return <TrendingUp className={cls} style={style} />;
    case 'clipboard-check':
      return <ClipboardCheck className={cls} style={style} />;
    case 'flag':
      return <Flag className={cls} style={style} />;
    default:
      return <Sparkles className={cls} style={style} />;
  }
}

export const ShopPanel: React.FC<Props> = ({
  profile,
  wallet,
  shopItems,
  passiveItems,
  busyKey,
  onBuyShopItem,
  onEquipShopItem,
  onBuyPassiveItem,
}) => {
  const [cat, setCat] = useState<'todas' | 'pasivos' | 'armas' | 'ropa' | 'economia' | 'clan'>('pasivos');
  const totalFunds = wallet.balance + Number(wallet.vaultBalance ?? 0);

  const filteredShop =
    cat === 'todas' ? shopItems : shopItems.filter((item) => item.category === cat);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#241E1A]">Tienda Central</h2>
          <p className="text-sm text-[#5C4F42]">
            Mejoras de personaje, objetos de renta pasiva discreta, economía y estandartes de clan.
          </p>
        </div>
        <div className="font-mono-num text-sm font-bold text-[#3F5A36]">
          Disponible: {totalFunds.toLocaleString('es-ES')} GZC
        </div>
      </div>

      {/* Categories */}
      <div className="flex items-center gap-1 p-1 bg-[#EDE6D8] rounded-xl w-fit max-w-full overflow-x-auto">
        {[
          { id: 'pasivos', label: 'Objetos pasivos' },
          { id: 'armas', label: 'Armas y Munición' },
          { id: 'economia', label: 'Economía' },
          { id: 'ropa', label: 'Ropa' },
          { id: 'clan', label: 'Clanes' },
          { id: 'todas', label: 'Todo' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setCat(t.id as typeof cat)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
              cat === t.id ? 'bg-white text-[#241E1A] shadow-xs' : 'text-[#6B5B45]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {cat === 'pasivos' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {passiveItems.map((item) => {
            const maxed = item.ownedQty >= item.maxOwned;
            const locked = profile.level < item.unlockLevel;
            const canAfford = totalFunds >= item.effectivePrice;

            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-[#E7E0D3] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#6B5B45] font-mono-num">
                    <span className="font-semibold text-[#3F5A36]">+{item.incomePerHour} GZC/h</span>
                    <span>
                      Tienes {item.ownedQty}/{item.maxOwned}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#241E1A]">{item.name}</h3>
                  <p className="text-sm text-[#4F443A] leading-relaxed">{item.description}</p>
                  <p className="text-xs italic text-[#7B6956]">«{item.humorTag}»</p>
                </div>
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F0EAE0]">
                  <span className="font-mono-num text-base font-bold text-[#241E1A]">
                    {item.effectivePrice.toLocaleString('es-ES')} GZC
                  </span>
                  <button
                    onClick={() => onBuyPassiveItem(item.id)}
                    disabled={maxed || locked || !canAfford || busyKey === `passive-${item.id}`}
                    className="px-4 py-2 rounded-xl bg-[#C2522C] text-white text-xs font-semibold hover:bg-[#A64220] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] transition min-h-[40px]"
                  >
                    {maxed ? 'Máximo' : locked ? `Nv.${item.unlockLevel}+` : 'Comprar'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredShop.map((item) => {
            const isConsumable = item.effectType === 'clan_restore' || item.effectType === 'ammo';
            const canAfford = totalFunds >= item.price;

            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-[#E7E0D3] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F7F3EB] flex items-center justify-center shrink-0">
                      {renderIcon(item.iconName, item.color ?? '#C2522C')}
                    </div>
                    <span className="text-xs text-[#6B5B45] capitalize">{item.category}</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#241E1A]">{item.name}</h3>
                  <p className="text-sm text-[#4F443A] leading-relaxed">{item.description}</p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F0EAE0]">
                  <span className="font-mono-num text-base font-bold text-[#241E1A]">
                    {item.price.toLocaleString('es-ES')} GZC
                  </span>
                  {item.owned && !isConsumable ? (
                    ['hat', 'accessory', 'shirt', 'weapon'].includes(item.effectType) ? (
                      <button
                        onClick={() => onEquipShopItem(item.id)}
                        disabled={busyKey === `eq-${item.id}`}
                        className="px-4 py-2 rounded-xl bg-[#3F5A36] text-white text-xs font-semibold hover:bg-[#32492B] transition min-h-[40px] flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{item.equipped ? 'Equipado' : 'Equipar'}</span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#3F5A36] flex items-center gap-1">
                        <Check className="w-4 h-4" /> Activo
                      </span>
                    )
                  ) : (
                    <button
                      onClick={() => onBuyShopItem(item.id)}
                      disabled={!canAfford || busyKey === `shop-${item.id}`}
                      className="px-4 py-2 rounded-xl bg-[#C2522C] text-white text-xs font-semibold hover:bg-[#A64220] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] transition min-h-[40px]"
                    >
                      {busyKey === `shop-${item.id}` ? 'Comprando…' : 'Comprar'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
