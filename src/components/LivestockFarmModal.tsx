import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Droplets,
  Eye,
  Lock,
  PackageCheck,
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
import {
  FEED_PURCHASE_PACKAGES,
  FORAGE_HARVEST_COOLDOWN_MS,
  LIVESTOCK_BIRTH_RECOVERY_DAYS,
  LIVESTOCK_FACILITIES,
  LIVESTOCK_PARCEL_PRICE,
  LIVESTOCK_PRODUCTS,
  LIVESTOCK_SPECIES,
  MOTHER_RECOVERY_DURATION_MS,
  formatLivestockParcelName,
  getFacilityPendingUnits,
  getFacilityUpgradeCost,
  getMotherRecoveryRemainingSec,
  type LivestockFacilityId,
  type LivestockParcelDetailResponse,
  type LivestockParcelSummary,
  type LivestockProductId,
  type LivestockSpeciesId,
  type ProducingFacilityId,
} from '../shared/livestock.ts';
import { balancedPropertyIncomeForPrice } from '../shared/constants.ts';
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
  focusNonce?: number;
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

const SECTOR_TO_SPECIES: Partial<Record<LivestockFocusSector, LivestockSpeciesId[]>> = {
  vacas: ['vaca'],
  gallinero: ['gallina'],
  cerdos: ['cerdo'],
  ovino: ['oveja', 'cabra'],
  cabras: ['cabra'],
};

function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  if (sec >= 86400) {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    return `${d}d ${h}h`;
  }
  if (sec >= 3600) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h}h ${m}m`;
  }
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s.toString().padStart(2, '0')}s`;
  }
  return `${sec}s`;
}

function formatPendingBreakdown(
  bucket: Partial<Record<LivestockProductId, number>> | undefined,
): string {
  if (!bucket) return '';
  const parts: string[] = [];
  for (const p of LIVESTOCK_PRODUCTS) {
    const qty = Math.max(0, Math.floor(bucket[p.id] ?? 0));
    if (qty > 0) parts.push(`${qty} ${p.unitLabel} ${p.name.toLowerCase()}`);
  }
  return parts.join(' · ');
}

export const LivestockFarmModal: React.FC<Props> = ({
  open,
  initialPropertyId,
  initialTab = 'resumen',
  initialSector = 'general',
  focusNonce = 0,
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
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const livestockPropsRef = useRef(livestockProps);
  livestockPropsRef.current = livestockProps;
  const dueRefetchedRef = useRef<Set<string>>(new Set());
  const speciesCardRefs = useRef<Partial<Record<LivestockSpeciesId, HTMLDivElement | null>>>({});
  const lastOpenSyncRef = useRef<{
    open: boolean;
    focusNonce: number;
    initialPropertyId: number | null;
  }>({ open: false, focusNonce: 0, initialPropertyId: null });

  useEffect(() => {
    if (!open) {
      lastOpenSyncRef.current.open = false;
      return;
    }
    const prev = lastOpenSyncRef.current;
    const isFreshSync =
      !prev.open ||
      prev.focusNonce !== focusNonce ||
      prev.initialPropertyId !== initialPropertyId;
    if (!isFreshSync) return;

    lastOpenSyncRef.current = { open: true, focusNonce, initialPropertyId };
    const list = livestockPropsRef.current;
    setTab(initialTab);
    setExpanded(true);
    setActiveSector(initialSector);
    setNowMs(Date.now());
    if (initialPropertyId && list.some((p) => p.id === initialPropertyId)) {
      setSelectedPropId(initialPropertyId);
    } else {
      const firstMine = list.find((p) => p.ownerUserId === profile.userId);
      setSelectedPropId(firstMine?.id ?? list[0]?.id ?? null);
    }
  }, [open, initialPropertyId, initialTab, initialSector, focusNonce, profile.userId]);

  useEffect(() => {
    if (!open || tab !== 'ganado') return;
    const targets = SECTOR_TO_SPECIES[activeSector];
    if (!targets || targets.length === 0) return;
    const primaryEl = speciesCardRefs.current[targets[0]];
    if (!primaryEl) return;
    const raf = window.requestAnimationFrame(() => {
      primaryEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, tab, activeSector, focusNonce, detail?.propertyId]);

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

  useEffect(() => {
    if (!open) return;
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(tick);
  }, [open]);

  useEffect(() => {
    if (!open || !activeProp || !detail?.farm) return;
    const herds = detail.farm.herds;
    for (const sp of LIVESTOCK_SPECIES) {
      const h = herds[sp.id];
      const b = h?.breeding;
      if (b?.dueAt) {
        const key = `${activeProp.id}:${sp.id}:${b.dueAt}`;
        if (nowMs >= Date.parse(b.dueAt) && !dueRefetchedRef.current.has(key)) {
          dueRefetchedRef.current.add(key);
          void fetchDetail(activeProp.id);
          break;
        }
      }
      if (h?.recoveryUntil) {
        const recKey = `${activeProp.id}:${sp.id}:rec:${h.recoveryUntil}`;
        if (nowMs >= Date.parse(h.recoveryUntil) && !dueRefetchedRef.current.has(recKey)) {
          dueRefetchedRef.current.add(recKey);
          void fetchDetail(activeProp.id);
          break;
        }
      }
    }
  }, [open, activeProp, detail?.farm, nowMs, fetchDetail]);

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
  const initialParcelHourlyIncome = balancedPropertyIncomeForPrice(fixedPrice);
  const parcelHourlyIncome =
    detail?.economics.passiveIncomePerHour && detail.economics.passiveIncomePerHour > 0
      ? detail.economics.passiveIncomePerHour
      : activeProp.currentIncomePerHour;

  const totalAnimals = farm
    ? Object.values(farm.herds).reduce((s, h) => s + h.adults + h.young, 0)
    : summaryFallback?.totalAnimals ?? 0;

  const welfarePct = Math.round(farm?.welfarePct ?? summaryFallback?.welfarePct ?? 100);
  const pendingTotalUnits = detail?.pendingTotalUnits ?? summaryFallback?.pendingTotalUnits ?? 0;
  const liveForageReadyInSec = farm?.lastForageAt
    ? Math.max(0, Math.ceil((Date.parse(farm.lastForageAt) + FORAGE_HARVEST_COOLDOWN_MS - nowMs) / 1000))
    : detail?.forageReadyInSec ?? 0;

  const collectProduction = (facilityId: 'all' | ProducingFacilityId) => {
    void runLivestockAction(
      `collect-${facilityId}`,
      '/collect-production',
      { facilityId },
      (j) =>
        j.collectedSummary
          ? `Producción recogida: ${String(j.collectedSummary)}.`
          : `Recogidas ${String(j.collectedUnits ?? 0)} unidades al almacén.`,
    );
  };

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
        <div className="bg-[#1B241B]/95 text-white border border-emerald-400/35 rounded-xl shadow-xl px-2.5 py-1.5 flex items-center justify-between gap-2">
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
                  <span className="text-emerald-300 font-bold">
                    +{parcelHourlyIncome.toLocaleString('es-ES')} GZC/h
                  </span>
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
                  {pendingTotalUnits > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-amber-300 font-bold">+{pendingTotalUnits} u.</span>
                    </>
                  )}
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
                    <span className="text-[#6B5B45] font-sans">Renta pasiva inicial (sube según gastes)</span>
                    <strong className="text-emerald-700">
                      +{initialParcelHourlyIncome.toLocaleString('es-ES')} GZC/h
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
            {pendingTotalUnits > 0 ? ` · ${pendingTotalUnits} u. por recoger` : ''}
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
                  <span className="text-[#6B5B45] font-sans">Renta por hora</span>
                  <strong className="text-emerald-700">
                    +{parcelHourlyIncome.toLocaleString('es-ES')} GZC/h
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#6B5B45] font-sans">Pendiente</span>
                  <strong className={pendingTotalUnits > 0 ? 'text-amber-700' : 'text-[#6B5B45]'}>
                    {pendingTotalUnits} u.
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#6B5B45] font-sans">Cámara</span>
                  <strong className="text-emerald-800">
                    {detail.storageUsedUnits}/{detail.storageMaxUnits} u.
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#6B5B45] font-sans">Beneficio/día</span>
                  <strong className={economics.dailyNetProfitGzc >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                    {economics.dailyNetProfitGzc >= 0 ? '+' : ''}
                    {economics.dailyNetProfitGzc.toLocaleString('es-ES')}
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-1 col-span-2">
                  <span className="text-[#6B5B45] font-sans">En stock</span>
                  <strong className="text-[#1F1A17]">
                    {economics.storedValueGzc.toLocaleString('es-ES')} GZC
                  </strong>
                </div>
              </div>

              {pendingTotalUnits > 0 && (
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => collectProduction('all')}
                  className="w-full h-9 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-[#1C1917] text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                >
                  <PackageCheck className="w-4 h-4 shrink-0" />
                  <span>Recoger todo ({pendingTotalUnits} u. pendientes)</span>
                </button>
              )}

              {farm.recentBirths && farm.recentBirths.length > 0 && (
                <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950">
                  <strong>Últimos nacimientos:</strong>{' '}
                  {farm.recentBirths
                    .slice(0, 3)
                    .map((b) => {
                      const spName =
                        LIVESTOCK_SPECIES.find((sp) => sp.id === b.speciesId)?.offspringName ??
                        b.speciesId;
                      return `+${b.count} ${spName}${b.count > 1 ? 's' : ''}`;
                    })
                    .join(', ')}
                </div>
              )}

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
                    <span className="text-[#5C5147] font-sans">Invertido real (parcela + gastos)</span>
                    <strong>{economics.totalInvestmentGzc.toLocaleString('es-ES')} GZC</strong>
                  </div>
                  <div className="py-1 flex justify-between">
                    <span className="text-[#5C5147] font-sans">Renta pasiva/hora</span>
                    <strong className="text-emerald-700">+{parcelHourlyIncome.toLocaleString('es-ES')} GZC/h</strong>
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
                  const isProducingFac = f.id !== 'almacen';
                  const facId = isProducingFac ? (f.id as ProducingFacilityId) : null;
                  const facPending = facId
                    ? getFacilityPendingUnits(farm.pendingByFacility, facId)
                    : 0;
                  const facBreakdown = facId
                    ? formatPendingBreakdown(farm.pendingByFacility[facId])
                    : '';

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
                        <div className="flex items-center gap-1 shrink-0">
                          {facPending > 0 && (
                            <span className="text-[10px] font-mono-num font-extrabold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                              +{facPending} u.
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded ${
                              lvl <= 0 ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {lvl <= 0 ? 'Nv.0' : `Nv.${lvl}/${f.maxLevel}`}
                          </span>
                        </div>
                      </div>

                      {facId && lvl >= 1 && (
                        <div
                          className={`px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 ${
                            facPending > 0
                              ? 'bg-amber-50 border border-amber-200'
                              : 'bg-[#FAF8F3] border border-[#ECE7DC]'
                          }`}
                        >
                          <div className="min-w-0 text-[10px] sm:text-[11px] font-mono-num text-[#4F443A] truncate">
                            {facPending > 0 ? (
                              <>
                                <strong className="text-amber-900">Pendiente:</strong> {facBreakdown}
                              </>
                            ) : (
                              <span className="font-sans text-[#7A6B58]">Sin producción acumulada</span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={facPending <= 0 || actionBusy !== null}
                            onClick={() => collectProduction(facId)}
                            className="h-7 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-[#1C1917] text-[10px] sm:text-[11px] font-extrabold transition shrink-0 flex items-center gap-1"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>Recoger producción</span>
                          </button>
                        </div>
                      )}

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
              const activeBreed = herd.breeding ?? null;
              const breedStartedMs = activeBreed ? Date.parse(activeBreed.startedAt) : 0;
              const breedDueMs = activeBreed ? Date.parse(activeBreed.dueAt) : 0;
              const breedTotalMs = Math.max(1, breedDueMs - breedStartedMs);
              const breedPct = activeBreed
                ? Math.max(0, Math.min(100, ((nowMs - breedStartedMs) / breedTotalMs) * 100))
                : 0;
              const breedRemSec = activeBreed
                ? Math.max(0, Math.ceil((breedDueMs - nowMs) / 1000))
                : 0;
              const recoveryRemSec = getMotherRecoveryRemainingSec(herd, nowMs);
              const isRecovering = !activeBreed && recoveryRemSec > 0;
              const recoveryTotalSec = MOTHER_RECOVERY_DURATION_MS / 1000;
              const recoveryPct = isRecovering
                ? Math.max(0, Math.min(100, ((recoveryTotalSec - recoveryRemSec) / Math.max(1, recoveryTotalSec)) * 100))
                : 0;
              const canBreed =
                cap > 0 &&
                herd.adults >= 2 &&
                !full &&
                farm.welfarePct >= 55 &&
                !activeBreed &&
                !isRecovering;
              const sector = SPECIES_TO_SECTOR[sp.id];
              const facPending = getFacilityPendingUnits(farm.pendingByFacility, sp.facilityId);
              const isFocusedSpecies = Boolean(SECTOR_TO_SPECIES[activeSector]?.includes(sp.id));

              return (
                <div
                  key={sp.id}
                  ref={(el) => {
                    speciesCardRefs.current[sp.id] = el;
                  }}
                  className={`px-3 py-2 space-y-1.5 transition-colors ${
                    isFocusedSpecies ? 'bg-[#EDF5EF]/75 ring-1 ring-inset ring-[#0F6B36]/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-xs sm:text-sm text-[#1F1A17] truncate flex items-center gap-1.5">
                        <span className="truncate">{sp.pluralName}</span>
                        {isFocusedSpecies && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0F6B36] text-white text-[9px] font-bold uppercase tracking-wide shrink-0">
                            Instalación activa
                          </span>
                        )}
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
                      {activeBreed && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono-num text-emerald-950">
                            <span className="font-sans font-bold">
                              Gestación en curso ({activeBreed.adultsReserved} adultos ocupados)
                            </span>
                            <strong>{formatDuration(breedRemSec)}</strong>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-emerald-200/80 overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 transition-all"
                              style={{ width: `${breedPct.toFixed(1)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-emerald-900/85 font-mono-num">
                            <span>{Math.round(breedPct)}% completado</span>
                            <span>
                              Nacimiento previsto: +1 {sp.offspringName}
                            </span>
                          </div>
                        </div>
                      )}

                      {isRecovering && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono-num text-rose-950">
                            <span className="font-sans font-bold">
                              Recuperación de la madre tras el parto
                            </span>
                            <strong>{formatDuration(recoveryRemSec)}</strong>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-rose-200/80 overflow-hidden">
                            <div
                              className="h-full bg-rose-500 transition-all"
                              style={{ width: `${recoveryPct.toFixed(1)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-rose-900/85 font-mono-num">
                            <span>{Math.round(recoveryPct)}% recuperada</span>
                            <span>Espera de {LIVESTOCK_BIRTH_RECOVERY_DAYS} días postparto</span>
                          </div>
                        </div>
                      )}

                      {facPending > 0 && (
                        <div className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                          <span className="text-[10px] sm:text-[11px] text-amber-950 font-mono-num truncate">
                            {facPending} u. listas en {reqFac?.shortName ?? 'la instalación'}
                          </span>
                          <button
                            type="button"
                            disabled={actionBusy !== null}
                            onClick={() => collectProduction(sp.facilityId)}
                            className="h-6 px-2 rounded-md bg-amber-500 hover:bg-amber-600 text-[#1C1917] text-[10px] font-extrabold shrink-0"
                          >
                            Recoger producción
                          </button>
                        </div>
                      )}

                      <div className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F3] border border-[#E6DFD1] text-[11px] text-[#5C5147] space-y-0.5">
                        <div className="font-semibold text-[#4F443A] flex items-center justify-between gap-2">
                          <span>Producción y gestación</span>
                          <span className="font-mono-num text-[10px] text-[#6B5B45]">
                            {herd.young > 0
                              ? `${Math.round(herd.growthProgress)}% crecer (2d)`
                              : '2d crecer'}{' '}
                            · 7d gest. · {LIVESTOCK_BIRTH_RECOVERY_DAYS}d recup.
                          </span>
                        </div>
                        <p className="font-mono-num text-[#241E1A]">
                          Consumo: {sp.feedKgPerAnimalHour} kg/h ·{' '}
                          {sp.outputs
                            .map((o) => `${(o.unitsPerAdultHour * 24).toFixed(1)}/día ${o.productId}`)
                            .join(' + ')}
                        </p>
                      </div>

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
                              () => {
                                return `Gestación iniciada (7 días reales). Previsto: +1 ${sp.offspringName} (+${LIVESTOCK_BIRTH_RECOVERY_DAYS} días de recuperación).`;
                              },
                            )
                          }
                          className="h-8 sm:h-9 px-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[10px] sm:text-xs font-bold transition truncate"
                        >
                          {activeBreed
                            ? formatDuration(breedRemSec)
                            : isRecovering
                              ? `Recup. ${formatDuration(recoveryRemSec)}`
                              : herd.adults < 2
                                ? '2+ adultos'
                                : full
                                  ? 'Lleno'
                                  : farm.welfarePct < 55
                                    ? 'Bienestar <55%'
                                    : sp.breedActionLabel}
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
        {tab === 'cuidados' && farm && detail && (() => {
          const totalCuidadosAnimals = Object.values(farm.herds).reduce(
            (s, h) => s + h.adults + h.young,
            0,
          );
          const satietyPct = Math.round(farm.feedSatietyPct ?? 100);
          const rationKg = farm.feedKg >= 4 ? 4 : Math.round(farm.feedKg * 10) / 10;
          return (
          <>
            {/* Compact Live Gauges */}
            <div className="px-3 py-2 bg-[#FAF8F3] grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] font-mono-num">
              <div className="space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-sans font-bold text-[#1F1A17]">Pienso (Silo)</span>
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
                  <span className="font-sans font-bold text-[#1F1A17]">Comida (Comederos)</span>
                  <strong>{satietyPct}%</strong>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E5DEC7] overflow-hidden">
                  <div
                    className={`h-full ${satietyPct >= 70 ? 'bg-amber-600' : satietyPct >= 45 ? 'bg-amber-500' : 'bg-rose-600'}`}
                    style={{ width: `${satietyPct}%` }}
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
              <div className="space-y-0.5 col-span-2">
                <div className="flex justify-between">
                  <span className="font-sans font-bold text-[#1F1A17]">Bienestar general</span>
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
                disabled={
                  totalCuidadosAnimals <= 0 ||
                  farm.feedKg < 1 ||
                  satietyPct >= 99 ||
                  actionBusy !== null
                }
                onClick={() =>
                  void runLivestockAction(
                    'care-feed',
                    '/care',
                    { action: 'feed' },
                    () => `Ración fresca repartida (-${rationKg} kg silo · comederos satisfechos).`,
                  )
                }
                className="h-9 sm:h-10 px-2 rounded-lg bg-[#8A5A2B] hover:bg-[#734A22] disabled:bg-[#E5DFD2] disabled:text-[#8A7B68] text-white text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 truncate"
              >
                <Sprout className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {totalCuidadosAnimals <= 0
                    ? 'Sin animales'
                    : satietyPct >= 99
                      ? 'Comederos 100%'
                      : farm.feedKg < 1
                        ? 'Sin pienso'
                        : `Ración (-${rationKg}kg)`}
                </span>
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
                disabled={liveForageReadyInSec > 0 || actionBusy !== null}
                onClick={() =>
                  void runLivestockAction(
                    'forage',
                    '/produce-forage',
                    undefined,
                    (j) => `Forraje segado: +${String(j.gainKg ?? detail.freeForageGainKg)} kg de pienso (próximo en 24h).`,
                  )
                }
                className="h-9 sm:h-10 px-2 rounded-lg border border-emerald-700 text-emerald-800 hover:bg-emerald-50 disabled:opacity-45 text-[11px] sm:text-xs font-bold font-mono-num transition truncate"
              >
                {liveForageReadyInSec > 0
                  ? `Forraje (${formatDuration(liveForageReadyInSec)})`
                  : `Forraje gratis +${detail.freeForageGainKg}kg`}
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
          );
        })()}

        {/* TAB 4: MERCADONA AGRO */}
        {tab === 'mercadona' && farm && detail && (
          <>
            {pendingTotalUnits > 0 && (
              <div className="px-3 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
                <span className="text-[11px] text-amber-950">
                  Tienes <strong>{pendingTotalUnits} u.</strong> pendientes en las instalaciones (no se venden solas).
                </span>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => collectProduction('all')}
                  className="h-7 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-[#1C1917] text-[11px] font-extrabold shrink-0"
                >
                  Recoger todo
                </button>
              </div>
            )}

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
