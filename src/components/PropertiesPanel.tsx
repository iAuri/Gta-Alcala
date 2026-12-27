import React, { useState } from 'react';
import {
  Award,
  Bike,
  Building2,
  CircleDot,
  Droplets,
  Flower2,
  Grid,
  Home,
  Leaf,
  Lock,
  Package,
  Radio,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react';
import { getPropertyMaxLevel, PROPERTY_LEVEL_NAMES, ZONES } from '../shared/constants.ts';
import type {
  PassiveItemInfo,
  PlayerProfile,
  PropertyInfo,
  WalletInfo,
} from '../shared/types.ts';
import { getPropertyImage } from '../lib/assets.ts';
import { sfx } from '../lib/audio.ts';

interface Props {
  profile: PlayerProfile;
  wallet: WalletInfo;
  properties: PropertyInfo[];
  passiveItems: PassiveItemInfo[];
  busyKey: string | null;
  onBuyProperty: (id: number) => void;
  onUpgradeProperty: (id: number) => void;
  onBuyPassiveItem: (id: number) => void;
  onCollectIncome: () => void;
  onFocusOnMap: (prop: PropertyInfo) => void;
  onSetSafehouse: (id: number) => void;
  onEnterSafehouse: (prop: PropertyInfo, initialView?: 'hub' | 'grow' | 'garage' | 'vault') => void;
  onNotify?: (text: string) => void;
}

function renderPassiveIcon(iconName: string) {
  const cls = 'w-5 h-5 text-[#3F5A36]';
  switch (iconName) {
    case 'flower':
      return <Flower2 className={cls} />;
    case 'droplet':
      return <Droplets className={cls} />;
    case 'utensils':
      return <UtensilsCrossed className={cls} />;
    case 'radio':
      return <Radio className={cls} />;
    case 'leaf':
      return <Leaf className={cls} />;
    case 'grid':
      return <Grid className={cls} />;
    case 'bike':
      return <Bike className={cls} />;
    case 'package':
      return <Package className={cls} />;
    case 'circle-dot':
      return <CircleDot className={cls} />;
    case 'award':
      return <Award className={cls} />;
    default:
      return <Sparkles className={cls} />;
  }
}

export const PropertiesPanel: React.FC<Props> = ({
  profile,
  wallet,
  properties,
  passiveItems,
  busyKey,
  onBuyProperty,
  onUpgradeProperty,
  onBuyPassiveItem,
  onCollectIncome,
  onFocusOnMap,
  onSetSafehouse,
  onEnterSafehouse,
  onNotify,
}) => {
  const [tab, setTab] = useState<'mias' | 'pasivos' | 'propiedades'>('mias');
  const [zoneFilter, setZoneFilter] = useState<string>('todas');
  const totalFunds = wallet.balance + Number(wallet.vaultBalance ?? 0);

  const myProps = properties.filter((p) => p.ownerUserId === profile.userId);
  const filteredProps =
    zoneFilter === 'todas' ? properties : properties.filter((p) => p.zone === zoneFilter);
  const ownedPassivesCount = passiveItems.reduce((sum, item) => sum + item.ownedQty, 0);

  const handleOpenVault = () => {
    sfx.tap();
    const mySafehouse =
      (profile.safehousePropertyId ? properties.find((p) => p.id === profile.safehousePropertyId) : null) ??
      myProps[0];
    if (mySafehouse) {
      if (!profile.safehousePropertyId) {
        onSetSafehouse(mySafehouse.id);
      }
      onEnterSafehouse(mySafehouse, 'vault');
    } else {
      onNotify?.('Compra primero una casa o propiedad para tener acceso a tu caja fuerte privada.');
      setTab('propiedades');
    }
  };

  return (
    <div className="space-y-5">
      {/* Income summary card */}
      <div className="rounded-2xl bg-white border border-[#E7E0D3] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-[#6B5B45]">
            Ingresos pasivos acumulados · Máx. {wallet.incomeCapHours}h
          </div>
          <div className="flex items-baseline gap-3">
            <span className="font-mono-num text-3xl font-bold text-[#241E1A]">
              {wallet.pendingIncome.toLocaleString('es-ES')} GZC
            </span>
            <span className="text-sm font-semibold text-[#3F5A36] font-mono-num">
              +{wallet.effectiveTotalIncomePerHour.toLocaleString('es-ES', { maximumFractionDigits: 2 })} GZC/h
            </span>
          </div>
          <div className="text-xs text-[#6B5B45]">
            Negocios: {wallet.propertiesIncomePerHour} GZC/h · Objetos pasivos:{' '}
            {wallet.passiveItemsIncomePerHour} GZC/h · Cosméticos clan:{' '}
            {wallet.clanCosmeticsIncomePerHour} GZC/h · Iglesias:{' '}
            {wallet.churchIncomePerHour.toLocaleString('es-ES', { maximumFractionDigits: 2 })} GZC/h · Multiplicador:{' '}
            {wallet.incomeMultiplierPct + wallet.clanIncomeBonusPct}%
          </div>
        </div>
        <div className="flex flex-col gap-2 shrink-0 w-full sm:w-auto">
          <button
            onClick={onCollectIncome}
            disabled={wallet.pendingIncome <= 0 || busyKey === 'collect'}
            className="w-full px-5 py-3 rounded-xl bg-[#3F5A36] text-white text-sm font-semibold hover:bg-[#32492B] disabled:opacity-45 disabled:cursor-not-allowed transition whitespace-nowrap shrink-0 min-h-[44px] flex items-center justify-center gap-2 shadow-xs"
          >
            {busyKey === 'collect' ? 'Recogiendo…' : 'Recoger renta'}
          </button>
          <button
            onClick={handleOpenVault}
            className="w-full px-5 py-2.5 rounded-xl bg-[#241E1A] text-amber-200 hover:bg-[#352C26] hover:text-amber-100 text-xs font-bold transition whitespace-nowrap shrink-0 min-h-[40px] flex items-center justify-center gap-2 border border-amber-900/30 shadow-xs"
            title="Entrar directamente a la caja fuerte privada y cámara acorazada"
          >
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Caja fuerte privada</span>
          </button>
        </div>
      </div>

      {/* Section tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EDE6D8] rounded-xl w-fit max-w-full overflow-x-auto">
        <button
          onClick={() => setTab('mias')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
            tab === 'mias'
              ? 'bg-white text-[#241E1A] shadow-xs'
              : 'text-[#6B5B45] hover:text-[#241E1A]'
          }`}
        >
          Mis negocios ({myProps.length})
        </button>
        <button
          onClick={() => setTab('pasivos')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
            tab === 'pasivos'
              ? 'bg-white text-[#241E1A] shadow-xs'
              : 'text-[#6B5B45] hover:text-[#241E1A]'
          }`}
        >
          Mis objetos pasivos ({ownedPassivesCount})
        </button>
        <button
          onClick={() => setTab('propiedades')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition whitespace-nowrap shrink-0 ${
            tab === 'propiedades'
              ? 'bg-white text-[#241E1A] shadow-xs'
              : 'text-[#6B5B45] hover:text-[#241E1A]'
          }`}
        >
          Propiedades ({properties.length})
        </button>
      </div>

      {tab === 'pasivos' ? (
        <div className="space-y-4">
          <p className="text-sm text-[#5C4F42] max-w-2xl">
            Pequeños objetos cotidianos de Alcalá que suman una renta pasiva discreta pero constante.
            No te hacen millonario en cinco minutos, pero ayudan a llegar a tu próximo negocio.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...passiveItems]
              .sort((a, b) => Number(b.ownedQty > 0) - Number(a.ownedQty > 0))
              .map((item) => {
              const maxed = item.ownedQty >= item.maxOwned;
              const locked = profile.level < item.unlockLevel;
              const canAfford = totalFunds >= item.effectivePrice;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white border border-[#E7E0D3] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#EDF3EB] flex items-center justify-center shrink-0">
                        {renderPassiveIcon(item.iconName)}
                      </div>
                      <div className="text-right text-xs text-[#6B5B45] font-mono-num">
                        {item.ownedQty}/{item.maxOwned} en posesión
                      </div>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#241E1A]">{item.name}</h3>
                      <div className="text-xs text-[#6B5B45] mt-0.5">
                        +{item.incomePerHour} GZC/h · +{item.prestigeBonus} prestigio · Nv.{item.unlockLevel}+
                      </div>
                    </div>
                    <p className="text-sm text-[#4F443A] leading-relaxed">{item.description}</p>
                    <p className="text-xs italic text-[#7B6956]">«{item.humorTag}»</p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F0EAE0]">
                    <div className="font-mono-num text-base font-bold text-[#241E1A]">
                      {item.effectivePrice.toLocaleString('es-ES')} GZC
                    </div>
                    <button
                      onClick={() => onBuyPassiveItem(item.id)}
                      disabled={maxed || locked || !canAfford || busyKey === `passive-${item.id}`}
                      className="px-4 py-2 rounded-xl bg-[#C2522C] text-white text-xs font-semibold hover:bg-[#A64220] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] disabled:cursor-not-allowed transition min-h-[40px] whitespace-nowrap shrink-0"
                    >
                      {maxed
                        ? 'Máximo'
                        : locked
                          ? `Nivel ${item.unlockLevel}`
                          : busyKey === `passive-${item.id}`
                            ? 'Comprando…'
                            : 'Comprar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {tab === 'propiedades' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                onClick={() => setZoneFilter('todas')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                  zoneFilter === 'todas'
                    ? 'bg-[#241E1A] text-white'
                    : 'bg-white border border-[#E7E0D3] text-[#5C4F42] hover:bg-[#F7F3EB]'
                }`}
              >
                Todas las zonas
              </button>
              {ZONES.map((z) => (
                <button
                  key={z.id}
                  onClick={() => setZoneFilter(z.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                    zoneFilter === z.id
                      ? 'bg-[#241E1A] text-white'
                      : 'bg-white border border-[#E7E0D3] text-[#5C4F42] hover:bg-[#F7F3EB]'
                  }`}
                >
                  {z.shortName}
                </button>
              ))}
            </div>
          )}

          {(tab === 'mias' ? myProps : filteredProps).length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E7E0D3] p-8 text-center">
              <Building2 className="w-8 h-8 mx-auto text-[#B5A592]" />
              <p className="mt-3 text-sm font-semibold text-[#241E1A]">
                Todavía no tienes propiedades en esta lista.
              </p>
              <p className="mt-1 text-xs text-[#6B5B45]">
                Empieza con la Confitería Fini o un pequeño objeto pasivo para generar tus primeros ingresos.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(tab === 'mias' ? myProps : filteredProps).map((p) => {
                const isMine = p.ownerUserId === profile.userId;
                const isOtherOwned = p.ownerUserId !== null && !isMine;
                const locked = profile.level < p.unlockLevel && p.ownerUserId === null;
                const zoneMeta = ZONES.find((z) => z.id === p.zone);

                return (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-white border border-[#E7E0D3] overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative h-36 bg-[#E5DEC7]">
                        <img
                          src={getPropertyImage(p.imageKey)}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                        <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2 text-white">
                          <div>
                            <div className="text-[11px] font-medium text-white/85">
                              {zoneMeta?.name ?? p.zone} · {p.category}
                            </div>
                            <h3 className="font-display text-lg font-bold leading-tight">
                              {p.name}
                            </h3>
                          </div>
                          {isMine && (
                            <span className="text-xs font-mono-num font-bold bg-[#3F5A36] px-2 py-0.5 rounded-md shrink-0">
                              Nv.{p.level}/{getPropertyMaxLevel(p)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="text-xs text-[#6B5B45]">
                          {isMine
                            ? `Tuya · ${PROPERTY_LEVEL_NAMES[p.level - 1] ?? `Nivel ${p.level}`}`
                            : isOtherOwned
                              ? `Propietario: ${p.ownerName ?? 'Vecino'} · Nv.${p.level}`
                              : `Disponible · Nv.${p.unlockLevel}+ · +${p.prestigeReward} prestigio`}
                        </div>
                        <p className="text-sm text-[#4F443A] leading-relaxed">{p.description}</p>
                        <p className="text-xs italic text-[#7B6956]">«{p.humorTag}»</p>

                        <div className="flex items-center justify-between pt-2 text-xs font-mono-num">
                          <span className="text-[#3F5A36] font-semibold flex items-center gap-1">
                            <TrendingUp className="w-3.5 h-3.5" />
                            +{p.currentIncomePerHour} GZC/h
                          </span>
                          <span className="text-[#241E1A] font-bold">
                            {isMine
                              ? p.upgradeCost
                                ? `Reforma: ${p.upgradeCost.toLocaleString('es-ES')} GZC`
                                : `Nivel máximo (${p.level}/${getPropertyMaxLevel(p)})`
                              : `${p.effectivePrice.toLocaleString('es-ES')} GZC`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-1 flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => onFocusOnMap(p)}
                        className="px-3 py-2 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#4F443A] hover:bg-[#F7F3EB] transition min-h-[40px] whitespace-nowrap"
                      >
                        Ver en mapa
                      </button>

                      {isMine ? (
                        <>
                          {profile.safehousePropertyId === p.id ? (
                            <button
                              type="button"
                              onClick={() => onEnterSafehouse(p)}
                              className="px-3 py-2 rounded-xl bg-[#241E1A] text-amber-200 text-xs font-semibold hover:bg-[#352C26] transition min-h-[40px] flex items-center justify-center gap-1.5 whitespace-nowrap"
                            >
                              <Home className="w-3.5 h-3.5" />
                              <span>Entrar a casa</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSetSafehouse(p.id)}
                              disabled={busyKey === `safe-${p.id}`}
                              className="px-3 py-2 rounded-xl border border-[#3F5A36]/40 bg-[#EDF3EB] text-[#2B4323] text-xs font-semibold hover:bg-[#E1ECE0] disabled:opacity-50 transition min-h-[40px] flex items-center justify-center gap-1.5 whitespace-nowrap"
                            >
                              <Home className="w-3.5 h-3.5" />
                              <span>
                                {busyKey === `safe-${p.id}` ? 'Guardando…' : 'Usar como piso franco'}
                              </span>
                            </button>
                          )}
                          <button
                            onClick={() => onUpgradeProperty(p.id)}
                            disabled={!p.upgradeCost || totalFunds < p.upgradeCost || busyKey === `upg-${p.id}`}
                            className="flex-1 px-4 py-2 rounded-xl bg-[#3F5A36] text-white text-xs font-semibold hover:bg-[#32492B] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] transition min-h-[40px] whitespace-nowrap"
                          >
                            {!p.upgradeCost
                              ? 'Al máximo'
                              : busyKey === `upg-${p.id}`
                                ? 'Reformando…'
                                : `Mejorar a Nv.${p.level + 1}`}
                          </button>
                        </>
                      ) : isOtherOwned ? (
                        <div className="flex-1 text-center py-2 text-xs font-semibold text-[#6B5B45] bg-[#F7F3EB] rounded-xl min-h-[40px] flex items-center justify-center">
                          Ocupada
                        </div>
                      ) : (
                        <button
                          onClick={() => onBuyProperty(p.id)}
                          disabled={locked || totalFunds < p.effectivePrice || busyKey === `buy-${p.id}`}
                          className="flex-1 px-4 py-2 rounded-xl bg-[#C2522C] text-white text-xs font-semibold hover:bg-[#A64220] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] transition min-h-[40px] flex items-center justify-center gap-1 whitespace-nowrap"
                        >
                          {locked && <Lock className="w-3.5 h-3.5" />}
                          <span>
                            {locked
                              ? `Nivel ${p.unlockLevel}`
                              : busyKey === `buy-${p.id}`
                                ? 'Comprando…'
                                : 'Comprar'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
