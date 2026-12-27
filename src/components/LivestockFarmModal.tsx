import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Droplets,
  Eye,
  Lock,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Sprout,
  TrendingDown,
  TrendingUp,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { getPropertyMaxLevel } from '../shared/constants.ts';
import {
  FEED_PURCHASE_PACKAGES,
  LIVESTOCK_FACILITIES,
  LIVESTOCK_PARCEL_PRICE,
  LIVESTOCK_PRODUCTS,
  LIVESTOCK_SPECIES,
  formatLivestockParcelName,
  getFacilityUpgradeCost,
  type LivestockFacilityId,
  type LivestockParcelDetailResponse,
  type LivestockParcelSummary,
  type LivestockProductId,
  type LivestockSpeciesId,
} from '../shared/livestock.ts';
import type { BootstrapResponse, PlayerProfile, PropertyInfo, WalletInfo } from '../shared/types.ts';

export type FarmHudTab = 'resumen' | 'ganado' | 'cuidados' | 'mercadona';
export type LivestockFocusSector =
  | 'general'
  | 'vacas'
  | 'gallinero'
  | 'cerdos'
  | 'ovino'
  | 'cabras'
  | 'tractor'
  | 'player';

interface Props {
  open: boolean;
  initialPropertyId: number | null;
  initialTab?: FarmHudTab;
  initialSector?: LivestockFocusSector;
  profile: PlayerProfile;
  wallet: WalletInfo;
  properties: PropertyInfo[];
  summaries: LivestockParcelSummary[];
  busyKey: string | null;
  onBuyProperty: (id: number) => Promise<void> | void;
  onUpgradeProperty: (id: number) => Promise<void> | void;
  onFocusSector?: (prop: PropertyInfo, sector: LivestockFocusSector) => void;
  onExpandedChange?: (expanded: boolean) => void;
  onStateSync?: (next: BootstrapResponse) => void;
  onLivestockRefresh?: () => void;
  onNotify?: (text: string) => void;
  onClose: () => void;
}

const SECTOR_BUTTONS: { id: LivestockFocusSector; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'player', label: 'Personaje' },
  { id: 'vacas', label: 'Vacas' },
  { id: 'gallinero', label: 'Gallinas' },
  { id: 'cerdos', label: 'Cerdos' },
  { id: 'ovino', label: 'Ovejas' },
  { id: 'cabras', label: 'Cabras' },
  { id: 'tractor', label: 'Silo' },
];

const FACILITY_TO_SECTOR: Record<LivestockFacilityId, LivestockFocusSector> = {
  establo: 'vacas',
  gallinero: 'gallinero',
  porqueriza: 'cerdos',
  ovino: 'ovino',
  almacen: 'tractor',
};

const SPECIES_TO_SECTOR: Record<LivestockSpeciesId, LivestockFocusSector> = {
  vaca: 'vacas',
  gallina: 'gallinero',
  cerdo: 'cerdos',
  oveja: 'ovino',
  cabra: 'cabras',
};

export const LivestockFarmModal: React.FC<Props> = ({
  open,
  initialPropertyId,
  initialTab = 'resumen',
  initialSector = 'general',
  profile,
  wallet,
  properties,
  summaries,
  busyKey,
  onBuyProperty,
  onUpgradeProperty,
  onFocusSector,
  onExpandedChange,
  onStateSync,
  onLivestockRefresh,
  onNotify,
  onClose,
}) => {
  const livestockProps = useMemo(
    () =>
      properties
        .filter((p) => p.slug.startsWith('ganaderia-parcela-'))
        .sort((a, b) => a.slug.localeCompare(b.slug)),
    [properties],
  );

  const [selectedPropId, setSelectedPropId] = useState<number | null>(initialPropertyId);
  const [tab, setTab] = useState<FarmHudTab>(initialTab);
  const [expanded, setExpanded] = useState(true);
  const [detail, setDetail] = useState<LivestockParcelDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [activeSector, setActiveSector] = useState<LivestockFocusSector>(initialSector);
  const livestockPropsRef = useRef(livestockProps);
  livestockPropsRef.current = livestockProps;

  useEffect(() => {
    if (!open) return;
    const list = livestockPropsRef.current;
    setTab(initialTab);
    setExpanded(true);
    setActiveSector(initialSector);
    if (initialPropertyId && list.some((p) => p.id === initialPropertyId)) {
      setSelectedPropId(initialPropertyId);
    } else {
      const firstMine = list.find((p) => p.ownerUserId === profile.userId);
      setSelectedPropId(firstMine?.id ?? list[0]?.id ?? null);
    }
  }, [open, initialPropertyId, initialTab, initialSector, profile.userId]);

  useEffect(() => {
    onExpandedChange?.(open ? expanded : false);
  }, [open, expanded, onExpandedChange]);

  const activeProp = useMemo(
    () => livestockProps.find((p) => p.id === selectedPropId) ?? livestockProps[0] ?? null,
    [livestockProps, selectedPropId],
  );

  const fetchDetail = useCallback(
    async (propId: number) => {
      setLoading(true);
      try {
        const res = await authFetch(`/api/livestock/parcels/${propId}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'No se pudo cargar la parcela');
        setDetail(json as LivestockParcelDetailResponse);
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Error cargando explotación');
      } finally {
        setLoading(false);
      }
    },
    [onNotify],
  );

  useEffect(() => {
    if (!open || !activeProp) return;
    void fetchDetail(activeProp.id);
    const id = window.setInterval(() => {
      void fetchDetail(activeProp.id);
    }, 15000);
    return () => window.clearInterval(id);
  }, [open, activeProp?.id, fetchDetail]);

  if (!open || !activeProp) return null;

  const isMine = activeProp.ownerUserId === profile.userId;
  const isOtherOwned = activeProp.ownerUserId !== null && !isMine;
  const totalFunds = wallet.balance + Number(wallet.vaultBalance ?? 0);
  const farm = detail?.farm ?? null;
  const economics = detail?.economics ?? null;
  const summaryFallback = summaries.find((s) => s.propertyId === activeProp.id);
  const displayName = formatLivestockParcelName(
    activeProp.slug,
    activeProp.name,
    activeProp.ownerName,
  );
  const myOwnedParcel = livestockProps.find((p) => p.ownerUserId === profile.userId) ?? null;
  const fixedPrice = LIVESTOCK_PARCEL_PRICE;

  const totalAnimals = farm
    ? Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0)
    : summaryFallback?.totalAnimals ?? 0;

  const welfarePct = Math.round(farm?.welfarePct ?? summaryFallback?.welfarePct ?? 100);

  const focus3DSector = (sector: LivestockFocusSector, propToFocus: PropertyInfo = activeProp) => {
    sfx.tap();
    setActiveSector(sector);
    onFocusSector?.(propToFocus, sector);
  };

  const runLivestockAction = async (
    key: string,
    path: string,
    body?: Record<string, unknown>,
    successMsg?: (json: Record<string, unknown>) => string | null,
  ) => {
    setActionBusy(key);
    try {
      const res = await authFetch(`/api/livestock/parcels/${activeProp.id}${path}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok) throw new Error(String(json.error || 'Operación no completada'));
      if (json.detail) setDetail(json.detail as LivestockParcelDetailResponse);
      if (json.state) onStateSync?.(json.state as BootstrapResponse);
      onLivestockRefresh?.();
      sfx.win();
      const msg = successMsg?.(json);
      if (msg) onNotify?.(msg);
    } catch (err) {
      sfx.lose();
      onNotify?.(err instanceof Error ? err.message : 'Error en la explotación');
    } finally {
      setActionBusy(null);
    }
  };

  const totalInventoryValue =
    farm && detail
      ? LIVESTOCK_PRODUCTS.reduce((sum, p) => {
          const qty = farm.inventory[p.id] ?? 0;
          const q = detail.quotes.find((item) => item.productId === p.id);
          return sum + qty * (q?.unitPrice ?? p.basePriceGzc);
        }, 0)
      : 0;

  const jumpToOwnedParcel = (targetProp: PropertyInfo) => {
    sfx.tap();
    setSelectedPropId(targetProp.id);
    setActiveSector('general');
    onFocusSector?.(targetProp, 'general');
  };

  // COLLAPSED IN-WORLD WALKING HUD (compact slim bar at top so 92%+ of viewport is pure 3D + joystick)
  if (!expanded) {
    return (
      <div className="fixed top-2 inset-x-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[540px] z-30 pointer-events-auto">
        <div className="bg-[#1B241B]/95 backdrop-blur-md text-white border border-emerald-400/35 rounded-xl shadow-xl px-2.5 py-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sprout className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="font-display font-bold text-xs sm:text-sm truncate">{displayName}</span>
            </div>
            <div className="flex items-center gap-2 text-[10px] sm:text-xs font-mono-num text-emerald-100/90 leading-tight">
              <span>{totalFunds.toLocaleString('es-ES')} GZC</span>
              {isMine && (
                <>
                  <span>·</span>
                  <span>{totalAnimals} anim.</span>
                  <span>·</span>
                  <span
                    className={
                      welfarePct >= 75
                        ? 'text-emerald-300'
                        : welfarePct >= 50
                          ? 'text-amber-300'
                          : 'text-rose-300'
                    }
                  >
                    {welfarePct}%
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                setExpanded(true);
              }}
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-[11px] sm:text-xs font-bold transition flex items-center gap-1"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Gestionar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                onClose();
              }}
              className="h-8 sm:h-9 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition flex items-center gap-1"
              aria-label="Salir de la parcela"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // UNOWNED OR OTHER PLAYER'S PARCEL: compact single-surface bottom sheet keeping 3D parcel visible above
  if (!isMine) {
    const blockedByExistingOwnership = !isOtherOwned && Boolean(myOwnedParcel);

    return (
      <div className="fixed inset-x-0 bottom-0 sm:bottom-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-[480px] max-w-full z-40 pointer-events-auto">
        <div className="bg-[#FBF8F3] border-t sm:border border-[#D8D0C0] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden text-[#1F1A17]">
          {/* Compact Top Header */}
          <div className="bg-[#1B241B] text-white px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {isOtherOwned ? (
                  <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                ) : (
                  <Sprout className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
                <h2 className="font-display font-bold text-xs sm:text-sm truncate">{displayName}</h2>
              </div>
              <div className="text-[11px] font-mono-num text-emerald-100/85">
                Tu saldo: {totalFunds.toLocaleString('es-ES')} GZC
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  sfx.tap();
                  setExpanded(false);
                }}
                className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1 transition"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Ver 3D</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.tap();
                  onClose();
                }}
                className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1 transition"
                aria-label="Salir"
              >
                <X className="w-3.5 h-3.5" />
                <span>Salir</span>
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-3 sm:p-4 space-y-2.5 bg-white">
            {isOtherOwned ? (
              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm text-amber-950 bg-amber-50 border border-amber-200 rounded-xl p-2.5 leading-snug">
                  Parcela privada de <strong>{activeProp.ownerName ?? 'otro jugador'}</strong>. Su cancela
                  permanece cerrada con candado.
                </p>
                {myOwnedParcel && (
                  <button
                    type="button"
                    onClick={() => jumpToOwnedParcel(myOwnedParcel)}
                    className="w-full h-9 sm:h-10 px-3 rounded-xl bg-[#0F6B36] hover:bg-[#0D592D] text-white text-xs sm:text-sm font-bold transition"
                  >
                    Ir a {formatLivestockParcelName(myOwnedParcel.slug, myOwnedParcel.name, myOwnedParcel.ownerName)}
                  </button>
                )}
              </div>
            ) : blockedByExistingOwnership && myOwnedParcel ? (
              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm text-[#4F443A] bg-[#F5F2EA] border border-[#DED6C6] rounded-xl p-2.5 leading-snug">
                  Solo se permite <strong>una parcela ganadera por jugador</strong>. Ya eres propietario de{' '}
                  <strong>{formatLivestockParcelName(myOwnedParcel.slug, myOwnedParcel.name, myOwnedParcel.ownerName)}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => jumpToOwnedParcel(myOwnedParcel)}
                  className="w-full h-9 sm:h-10 px-3 rounded-xl bg-[#0F6B36] hover:bg-[#0D592D] text-white text-xs sm:text-sm font-bold transition"
                >
                  Ir a tu parcela
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-[#4F443A] leading-snug">
                  Parcela cercada lista para escriturar a tu nombre. Empieza desde cero para construir tus naves y criar tu ganado.
                </p>

                <div className="divide-y divide-[#ECE7DC] border-y border-[#ECE7DC] text-xs font-mono-num">
                  <div className="py-1.5 flex items-center justify-between">
                    <span className="text-[#6B5B45] font-sans">Precio fijo</span>
                    <strong className="text-[#1F1A17] text-sm">
                      {fixedPrice.toLocaleString('es-ES')} GZC
                    </strong>
                  </div>
                  <div className="py-1.5 flex items-center justify-between">
                    <span className="text-[#6B5B45] font-sans">Tu saldo disponible</span>
                    <strong className={totalFunds >= fixedPrice ? 'text-emerald-700' : 'text-rose-700'}>
                      {totalFunds.toLocaleString('es-ES')} GZC
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={totalFunds < fixedPrice || busyKey === `buy-${activeProp.id}`}
                  onClick={async () => {
                    await onBuyProperty(activeProp.id);
                    await fetchDetail(activeProp.id);
                    onLivestockRefresh?.();
                    onFocusSector?.(activeProp, 'general');
                  }}
                  className="w-full h-10 sm:h-11 px-4 rounded-xl bg-[#C2522C] hover:bg-[#A64220] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] text-white text-xs sm:text-sm font-extrabold transition font-mono-num"
                >
                  {busyKey === `buy-${activeProp.id}`
                    ? 'Escriturando parcela...'
                    : `Comprar Parcela · ${fixedPrice.toLocaleString('es-ES')} GZC`}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // OWNED PARCEL EXPANDED COMPACT MOBILE-FIRST HUD DRAWER (leaves 60%+ upper/central viewport pure 3D!)
  return (
    <div className="fixed inset-x-0 bottom-0 sm:bottom-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-[760px] sm:max-w-[95vw] max-h-[39dvh] sm:max-h-[52dvh] z-40 flex flex-col bg-[#FBF8F3] border-t sm:border border-[#D8D0C0] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden text-[#1F1A17] pointer-events-auto">
      {/* Compact Dark Header: Parcela de <Owner> + Key metrics + Refresh + Ver 3D + Salir */}
      <div className="bg-[#1B241B] text-white px-2.5 sm:px-3.5 py-1.5 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sprout className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <h2 className="font-display font-bold text-xs sm:text-sm truncate">
              {displayName} · Nv.{activeProp.level}
            </h2>
          </div>
          <div className="text-[10px] sm:text-xs font-mono-num text-emerald-200/90 truncate leading-tight">
            {totalFunds.toLocaleString('es-ES')} GZC · {totalAnimals} anim. · {welfarePct}% bienestar
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void fetchDetail(activeProp.id)}
            disabled={loading}
            className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition"
            aria-label="Actualizar datos"
            title="Actualizar datos"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              setExpanded(false);
            }}
            className="h-8 sm:h-9 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 transition"
            title="Minimizar menú para explorar libremente el 3D"
          >
            <ChevronDown className="w-3.5 h-3.5" />
            <span>Ver 3D</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              onClose();
            }}
            className="h-8 sm:h-9 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 transition"
            aria-label="Salir de la parcela"
            title="Salir de la explotación"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </div>

      {/* Slim Single-Row Camera Focus Strip (NO #1 switcher, hidden scrollbar) */}
      <div className="bg-[#EFECE3] border-b border-[#DED6C6] px-2 sm:px-3 py-1 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <Compass className="w-3.5 h-3.5 text-[#6B5B45] shrink-0 mr-0.5" />
          {SECTOR_BUTTONS.map((sb) => (
            <button
              key={sb.id}
              type="button"
              onClick={() => focus3DSector(sb.id)}
              className={`h-7 sm:h-8 px-2.5 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap transition shrink-0 ${
                activeSector === sb.id
                  ? 'bg-[#1B241B] text-white'
                  : 'bg-white border border-[#D4CBB8] text-[#3A312A] hover:bg-[#FAF8F3]'
              }`}
            >
              {sb.label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact 4 Tabs */}
      <div className="grid grid-cols-4 border-b border-[#DED6C6] bg-white shrink-0">
        {(
          [
            { id: 'resumen', label: 'Resumen' },
            { id: 'ganado', label: 'Animales' },
            { id: 'cuidados', label: 'Cuidados' },
            { id: 'mercadona', label: 'Mercadona' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              sfx.tap();
              setTab(t.id);
            }}
            className={`h-8 sm:h-10 px-1 text-[11px] sm:text-xs font-bold border-b-2 transition text-center truncate ${
              tab === t.id
                ? 'border-[#0F6B36] text-[#0F6B36] bg-[#EDF5EF]/60'
                : 'border-transparent text-[#6B5B45] hover:text-[#1F1A17]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Scrollable Compact Body (Flat hairline lists & collapsible folders — zero cards) */}
      <div className="flex-1 overflow-y-auto overscroll-contain bg-white divide-y divide-[#ECE7DC]">
        {/* TAB 1: RESUMEN + INSTALACIONES */}
        {tab === 'resumen' && farm && detail && economics && (
          <>
            <div className="px-3 py-2 space-y-2">
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:text-xs font-mono-num">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#6B5B45] font-sans">Beneficio/día</span>
                  <strong className={economics.dailyNetProfitGzc >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                    {economics.dailyNetProfitGzc >= 0 ? '+' : ''}
                    {economics.dailyNetProfitGzc.toLocaleString('es-ES')}
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#6B5B45] font-sans">Cámara</span>
                  <strong className="text-emerald-800">
                    {detail.storageUsedUnits}/{detail.storageMaxUnits} u.
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#6B5B45] font-sans">En stock</span>
                  <strong className="text-[#1F1A17]">
                    {economics.storedValueGzc.toLocaleString('es-ES')} GZC
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#6B5B45] font-sans">Nivel</span>
                  <strong className="text-emerald-800">
                    {activeProp.level}/{getPropertyMaxLevel(activeProp)}
                  </strong>
                </div>
              </div>

              {activeProp.upgradeCost ? (
                <button
                  type="button"
                  disabled={totalFunds < activeProp.upgradeCost || busyKey === `upg-${activeProp.id}`}
                  onClick={async () => {
                    await onUpgradeProperty(activeProp.id);
                    await fetchDetail(activeProp.id);
                    onLivestockRefresh?.();
                  }}
                  className="w-full h-8 sm:h-9 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[11px] sm:text-xs font-bold font-mono-num transition"
                >
                  Subir Parcela ({activeProp.level} → {activeProp.level + 1}) ·{' '}
                  {activeProp.upgradeCost.toLocaleString('es-ES')} GZC
                </button>
              ) : (
                <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Parcela al nivel máximo ({activeProp.level})
                </div>
              )}

              <details className="group border-t border-[#ECE7DC] pt-1.5">
                <summary className="cursor-pointer list-none flex items-center justify-between text-[11px] font-bold text-[#4F443A]">
                  <span>Balance financiero detallado</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#6B5B45] transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-1.5 divide-y divide-[#F0ECE2] text-[11px] sm:text-xs font-mono-num">
                  <div className="py-1 flex justify-between">
                    <span className="text-[#5C5147] font-sans">Inversión total</span>
                    <strong>{economics.totalInvestmentGzc.toLocaleString('es-ES')} GZC</strong>
                  </div>
                  <div className="py-1 flex justify-between">
                    <span className="text-[#5C5147] font-sans">Ingresos diarios</span>
                    <strong className="text-emerald-700">+{economics.dailyRevenueGzc.toLocaleString('es-ES')} GZC</strong>
                  </div>
                  <div className="py-1 flex justify-between">
                    <span className="text-[#5C5147] font-sans">Gastos (pienso/mant.)</span>
                    <strong className="text-rose-700">-{economics.dailyExpensesGzc.toLocaleString('es-ES')} GZC</strong>
                  </div>
                </div>
              </details>
            </div>

            {/* Collapsible Installations Folder */}
            <details open className="group">
              <summary className="px-3 py-2 bg-[#FAF8F3] cursor-pointer list-none flex items-center justify-between gap-2 font-display font-bold text-xs sm:text-sm text-[#1F1A17]">
                <span className="flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-[#6B5B45]" />
                  Construcción y Mejoras 3D (Nv. 0 → 5)
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#6B5B45] transition-transform group-open:rotate-180" />
              </summary>
              <div className="divide-y divide-[#ECE7DC]">
                {LIVESTOCK_FACILITIES.map((f) => {
                  const lvl = farm.facilities[f.id] ?? 0;
                  const cost = getFacilityUpgradeCost(f.id as LivestockFacilityId, lvl);
                  const sector = FACILITY_TO_SECTOR[f.id];
                  return (
                    <div key={f.id} className="px-3 py-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-xs sm:text-sm text-[#1F1A17] truncate">
                            {f.shortName}
                          </div>
                          <div className="text-[10px] sm:text-xs text-[#6B5B45] truncate">
                            {f.effectLabel}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded ${
                            lvl <= 0 ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {lvl <= 0 ? 'Nv.0' : `Nv.${lvl}/${f.maxLevel}`}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {cost !== null ? (
                          <button
                            type="button"
                            disabled={totalFunds < cost || actionBusy !== null}
                            onClick={() =>
                              void runLivestockAction(
                                `upg-f-${f.id}`,
                                '/upgrade-facility',
                                { facilityId: f.id },
                                () => {
                                  onFocusSector?.(activeProp, sector);
                                  setActiveSector(sector);
                                  return lvl === 0
                                    ? `${f.shortName} construido en la parcela.`
                                    : `${f.shortName} ampliado a Nv.${lvl + 1}.`;
                                },
                              )
                            }
                            className="flex-1 h-8 sm:h-9 px-2.5 rounded-lg bg-[#0F6B36] hover:bg-[#0D592D] disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[11px] sm:text-xs font-bold font-mono-num transition truncate"
                          >
                            {lvl <= 0
                              ? `Construir · ${cost.toLocaleString('es-ES')} GZC`
                              : `Mejorar Nv.${lvl + 1} · ${cost.toLocaleString('es-ES')} GZC`}
                          </button>
                        ) : (
                          <div className="flex-1 h-8 flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Máximo
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => focus3DSector(sector)}
                          className="h-8 sm:h-9 px-2.5 rounded-lg border border-[#CFC5B4] text-[#3A312A] hover:bg-[#FAF8F3] text-[11px] font-bold transition shrink-0"
                        >
                          3D
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </details>
          </>
        )}

        {/* TAB 2: ANIMALES */}
        {tab === 'ganado' && farm && detail && (
          <div className="divide-y divide-[#ECE7DC]">
            {LIVESTOCK_SPECIES.map((sp) => {
              const herd = farm.herds[sp.id];
              const cap = detail.capacities[sp.id];
              const total = herd.adults + herd.young;
              const full = cap > 0 && total >= cap;
              const reqFac = LIVESTOCK_FACILITIES.find((f) => f.id === sp.facilityId);
              const canBreed =
                cap > 0 &&
                herd.adults >= 2 &&
                !full &&
                farm.welfarePct >= 55 &&
                detail.breedAssistReadyInSec <= 0;
              const sector = SPECIES_TO_SECTOR[sp.id];

              return (
                <div key={sp.id} className="px-3 py-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-xs sm:text-sm text-[#1F1A17] truncate">
                        {sp.pluralName}
                      </div>
                      <div className="text-[10px] sm:text-xs font-mono-num text-[#4F443A]">
                        Ad: <strong className="text-emerald-800">{herd.adults}</strong> ·{' '}
                        {sp.offspringName}s: <strong className="text-amber-700">{herd.young}</strong> ·{' '}
                        <strong>{total}/{cap}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => focus3DSector(sector)}
                      className="h-7 sm:h-8 px-2.5 rounded-lg border border-[#CFC5B4] text-[11px] font-bold text-[#3A312A] hover:bg-[#FAF8F3] shrink-0"
                    >
                      Ver 3D
                    </button>
                  </div>

                  {cap <= 0 ? (
                    <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-amber-950 truncate">
                        Requiere <strong>{reqFac?.shortName ?? 'instalación'}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.tap();
                          setTab('resumen');
                        }}
                        className="h-7 px-2.5 rounded-lg bg-[#0F6B36] hover:bg-[#0D592D] text-white text-[11px] font-bold shrink-0"
                      >
                        Construir
                      </button>
                    </div>
                  ) : (
                    <>
                      <details className="text-[11px] text-[#5C5147]">
                        <summary className="cursor-pointer font-semibold text-[#4F443A]">
                          Producción y cría ({Math.round(herd.growthProgress)}% crecer ·{' '}
                          {Math.round(herd.breedProgress)}% parto)
                        </summary>
                        <p className="pt-1 font-mono-num text-[#241E1A]">
                          Consumo: {sp.feedKgPerAnimalHour} kg/h ·{' '}
                          {sp.outputs.map((o) => `${o.unitsPerAdultHour}/h ${o.productId}`).join(' + ')}
                        </p>
                      </details>

                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          disabled={full || totalFunds < sp.adultPrice || actionBusy !== null}
                          onClick={() =>
                            void runLivestockAction(
                              `buy-a-${sp.id}`,
                              '/buy-animals',
                              { speciesId: sp.id, age: 'adult', quantity: 1 },
                              () => {
                                onFocusSector?.(activeProp, sector);
                                setActiveSector(sector);
                                return `+1 ${sp.name} en la parcela.`;
                              },
                            )
                          }
                          className="h-8 sm:h-9 px-1.5 rounded-lg bg-[#1B241B] hover:bg-[#2B382B] disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[10px] sm:text-xs font-bold font-mono-num transition truncate"
                        >
                          +Ad · {sp.adultPrice.toLocaleString('es-ES')}
                        </button>
                        <button
                          type="button"
                          disabled={full || totalFunds < sp.youngPrice || actionBusy !== null}
                          onClick={() =>
                            void runLivestockAction(
                              `buy-y-${sp.id}`,
                              '/buy-animals',
                              { speciesId: sp.id, age: 'young', quantity: 1 },
                              () => {
                                onFocusSector?.(activeProp, sector);
                                setActiveSector(sector);
                                return `+1 ${sp.offspringName} en la parcela.`;
                              },
                            )
                          }
                          className="h-8 sm:h-9 px-1.5 rounded-lg border border-[#C9C0AF] hover:bg-[#F1ECE0] disabled:opacity-45 text-[#1F1A17] text-[10px] sm:text-xs font-bold font-mono-num transition truncate"
                        >
                          +Cría · {sp.youngPrice.toLocaleString('es-ES')}
                        </button>
                        <button
                          type="button"
                          disabled={!canBreed || actionBusy !== null}
                          onClick={() =>
                            void runLivestockAction(
                              `breed-${sp.id}`,
                              '/breed',
                              { speciesId: sp.id as LivestockSpeciesId },
                              (j) => `Cría: +${String(j.births ?? 1)} ${sp.offspringName}(s).`,
                            )
                          }
                          className="h-8 sm:h-9 px-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[10px] sm:text-xs font-bold transition truncate"
                        >
                          {detail.breedAssistReadyInSec > 0
                            ? `${detail.breedAssistReadyInSec}s`
                            : herd.adults < 2
                              ? '2+ adultos'
                              : 'Asistir Cría'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: CUIDADOS */}
        {tab === 'cuidados' && farm && detail && (
          <>
            {/* Compact 2x2 Live Gauges */}
            <div className="px-3 py-2 bg-[#FAF8F3] grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] font-mono-num">
              <div className="space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-sans font-bold text-[#1F1A17]">Pienso</span>
                  <strong>
                    {Math.round(farm.feedKg)}/{detail.feedMaxKg}kg
                  </strong>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E5DEC7] overflow-hidden">
                  <div
                    className="h-full bg-amber-600"
                    style={{
                      width: `${Math.min(100, Math.round((farm.feedKg / Math.max(1, detail.feedMaxKg)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-sans font-bold text-[#1F1A17]">Agua</span>
                  <strong>{Math.round(farm.waterPct)}%</strong>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E5DEC7] overflow-hidden">
                  <div className="h-full bg-sky-600" style={{ width: `${Math.round(farm.waterPct)}%` }} />
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-sans font-bold text-[#1F1A17]">Limpieza</span>
                  <strong>{Math.round(farm.cleanlinessPct)}%</strong>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E5DEC7] overflow-hidden">
                  <div
                    className="h-full bg-emerald-600"
                    style={{ width: `${Math.round(farm.cleanlinessPct)}%` }}
                  />
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-sans font-bold text-[#1F1A17]">Bienestar</span>
                  <strong>{Math.round(farm.welfarePct)}%</strong>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E5DEC7] overflow-hidden">
                  <div
                    className={`h-full ${
                      farm.welfarePct >= 75
                        ? 'bg-emerald-600'
                        : farm.welfarePct >= 50
                          ? 'bg-amber-500'
                          : 'bg-rose-600'
                    }`}
                    style={{ width: `${Math.round(farm.welfarePct)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Compact 2x2 Care Buttons */}
            <div className="p-2.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={farm.feedKg < 4 || actionBusy !== null}
                onClick={() =>
                  void runLivestockAction(
                    'care-feed',
                    '/care',
                    { action: 'feed' },
                    () => 'Ración fresca repartida (-4 kg pienso).',
                  )
                }
                className="h-9 sm:h-10 px-2 rounded-lg bg-[#8A5A2B] hover:bg-[#734A22] disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 truncate"
              >
                <Sprout className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Ración (-4kg)</span>
              </button>

              <button
                type="button"
                disabled={detail.waterRefillCostGzc <= 0 || totalFunds < detail.waterRefillCostGzc || actionBusy !== null}
                onClick={() =>
                  void runLivestockAction(
                    'care-water',
                    '/care',
                    { action: 'water' },
                    (j) =>
                      Number(j.costGzc ?? 0) > 0
                        ? `Bebederos llenos (-${Number(j.costGzc)} GZC).`
                        : 'Bebederos al 100%.',
                  )
                }
                className="h-9 sm:h-10 px-2 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[11px] sm:text-xs font-bold font-mono-num transition flex items-center justify-center gap-1 truncate"
              >
                <Droplets className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {detail.waterRefillCostGzc > 0 ? `Agua · ${detail.waterRefillCostGzc}` : 'Agua 100%'}
                </span>
              </button>

              <button
                type="button"
                disabled={detail.cleanCostGzc <= 0 || totalFunds < detail.cleanCostGzc || actionBusy !== null}
                onClick={() =>
                  void runLivestockAction(
                    'care-clean',
                    '/care',
                    { action: 'clean' },
                    (j) =>
                      Number(j.manureCollected ?? 0) > 0
                        ? `Corrales limpios (-${Number(j.costGzc ?? 0)} GZC) y +${String(j.manureCollected)} abono.`
                        : `Corrales limpios (-${Number(j.costGzc ?? 0)} GZC).`,
                  )
                }
                className="h-9 sm:h-10 px-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[11px] sm:text-xs font-bold font-mono-num transition flex items-center justify-center gap-1 truncate"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {detail.cleanCostGzc > 0 ? `Limpiar · ${detail.cleanCostGzc}` : 'Limpio 100%'}
                </span>
              </button>

              <button
                type="button"
                disabled={detail.forageReadyInSec > 0 || actionBusy !== null}
                onClick={() =>
                  void runLivestockAction(
                    'forage',
                    '/produce-forage',
                    undefined,
                    (j) => `Forraje segado: +${String(j.gainKg ?? 45)} kg de pienso.`,
                  )
                }
                className="h-9 sm:h-10 px-2 rounded-lg border border-emerald-700 text-emerald-800 hover:bg-emerald-50 disabled:opacity-45 text-[11px] sm:text-xs font-bold font-mono-num transition truncate"
              >
                {detail.forageReadyInSec > 0
                  ? `Forraje (${detail.forageReadyInSec}s)`
                  : 'Forraje gratis +45kg'}
              </button>
            </div>

            {/* Collapsible Feed Purchases Folder */}
            <details className="group">
              <summary className="px-3 py-2 bg-[#F5F2EA] cursor-pointer list-none flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#6B5B45]">
                <span>Comprar sacos de pienso</span>
                <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
              </summary>
              <div className="divide-y divide-[#ECE7DC]">
                {FEED_PURCHASE_PACKAGES.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#1F1A17] truncate">{pkg.label}</div>
                      <div className="text-[11px] font-mono-num text-[#6B5B45]">
                        +{pkg.feedKg} kg · <strong className="text-[#C2522C]">{pkg.costGzc.toLocaleString('es-ES')} GZC</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={
                        farm.feedKg >= detail.feedMaxKg ||
                        totalFunds < pkg.costGzc ||
                        actionBusy !== null
                      }
                      onClick={() =>
                        void runLivestockAction(
                          `feed-${pkg.id}`,
                          '/buy-feed',
                          { packageId: pkg.id },
                          () => `+${pkg.feedKg} kg añadidos al silo.`,
                        )
                      }
                      className="h-8 px-2.5 rounded-lg bg-[#1B241B] hover:bg-[#2B382B] disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[11px] font-bold font-mono-num transition shrink-0"
                    >
                      {farm.feedKg >= detail.feedMaxKg
                        ? 'Lleno'
                        : `${pkg.costGzc.toLocaleString('es-ES')}`}
                    </button>
                  </div>
                ))}
              </div>
            </details>
          </>
        )}

        {/* TAB 4: MERCADONA AGRO */}
        {tab === 'mercadona' && farm && detail && (
          <>
            <div className="px-3 py-2 bg-[#EDF5EF] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Truck className="w-4 h-4 text-[#0F6B36] shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-xs text-[#0F6B36] truncate">
                    Mercadona Agro
                  </div>
                  <div className="text-[10px] font-mono-num text-[#34543F]">
                    Cámara: {detail.storageUsedUnits}/{detail.storageMaxUnits} u.
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={totalInventoryValue <= 0 || actionBusy !== null}
                onClick={() =>
                  void runLivestockAction(
                    'sell-all',
                    '/sell-mercadona',
                    { productId: 'all' },
                    (j) =>
                      `Vendido a Mercadona: +${Number(j.revenueGzc ?? 0).toLocaleString('es-ES')} GZC.`,
                  )
                }
                className="h-8 sm:h-9 px-3 rounded-lg bg-[#0F6B36] hover:bg-[#0C572C] disabled:bg-[#D5DED7] disabled:text-[#68796D] text-white text-[11px] sm:text-xs font-extrabold font-mono-num transition flex items-center gap-1.5 shrink-0"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>Vender todo (+{totalInventoryValue.toLocaleString('es-ES')})</span>
              </button>
            </div>

            <div className="divide-y divide-[#ECE7DC]">
              {detail.quotes.map((q) => {
                const qty = farm.inventory[q.productId] ?? 0;
                const lineVal = qty * q.unitPrice;
                return (
                  <div
                    key={q.productId}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-xs text-[#1F1A17] truncate">{q.name}</span>
                        {q.isHighDemand && (
                          <span className="px-1 py-0.5 bg-amber-200 text-amber-900 text-[9px] font-bold rounded shrink-0">
                            ALTA
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-mono-num text-[#6B5B45]">
                        <span>
                          <strong className="text-[#1F1A17]">{qty}</strong> {q.unitLabel}
                        </span>
                        <span>·</span>
                        <span className="font-bold text-[#1F1A17]">
                          {q.unitPrice} GZC
                        </span>
                        <span className={q.deltaPct >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          ({q.deltaPct >= 0 ? `+${q.deltaPct}%` : `${q.deltaPct}%`})
                        </span>
                        {q.trend === 'subiendo' ? (
                          <TrendingUp className="w-3 h-3 text-emerald-700 shrink-0" />
                        ) : q.trend === 'bajando' ? (
                          <TrendingDown className="w-3 h-3 text-rose-700 shrink-0" />
                        ) : null}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={qty <= 0 || actionBusy !== null}
                      onClick={() =>
                        void runLivestockAction(
                          `sell-${q.productId}`,
                          '/sell-mercadona',
                          { productId: q.productId as LivestockProductId },
                          (j) =>
                            `Vendido: +${Number(j.revenueGzc ?? 0).toLocaleString('es-ES')} GZC.`,
                        )
                      }
                      className="h-8 px-2.5 rounded-lg bg-[#0F6B36] hover:bg-[#0C572C] disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[11px] font-bold font-mono-num transition shrink-0"
                    >
                      {qty > 0 ? `+${lineVal.toLocaleString('es-ES')}` : '0'}
                    </button>
                  </div>
                );
              })}
            </div>

            {farm.recentSales.length > 0 && (
              <details className="group bg-[#FAF8F3]">
                <summary className="px-3 py-2 cursor-pointer list-none text-[11px] font-bold text-[#4F443A] flex items-center justify-between">
                  <span>Últimas entregas ({farm.recentSales.length})</span>
                  <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="divide-y divide-[#ECE7DC] bg-white">
                  {farm.recentSales.map((s) => (
                    <div
                      key={s.id}
                      className="px-3 py-1.5 flex items-center justify-between text-[11px] font-mono-num"
                    >
                      <span className="font-sans font-semibold text-[#1F1A17] truncate">
                        {s.units}× {s.productName}
                      </span>
                      <strong className="text-emerald-700 shrink-0">
                        +{s.totalGzc.toLocaleString('es-ES')} GZC
                      </strong>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </div>
    </div>
  );
};
