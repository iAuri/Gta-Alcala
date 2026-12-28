import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Clock,
  Film,
  LogOut,
  Map as MapIcon,
  Navigation,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { BootstrapResponse } from '../shared/types.ts';
import {
  AREA_SUR_CINEMA_BOUNDS,
  AREA_SUR_CINEMA_SNACKS,
  AREA_SUR_ILUSIONA_BOUNDS,
  AREA_SUR_MERCADONA_BOUNDS,
  AREA_SUR_MERCADONA_ITEMS,
  AREA_SUR_MOVIES,
  AREA_SUR_MOVIE_MAP,
  AREA_SUR_RESTAURANT_MAP,
  AREA_SUR_STORE_MAP,
  AREA_SUR_TERRACE_BOUNDS,
  ATRIUM_HALF_D,
  ATRIUM_HALF_W,
  BOWLING_GAME_PRICE,
  F1_BRIDGE_HALF_D,
  MALL_HALF_D,
  MALL_HALF_W,
  MERCADONA_AISLE_META,
  buildDirectoryPoints,
  createInitialAreaSurState,
  getAreaSurSchedule,
  type AreaSurDirectoryPoint,
  type AreaSurFloor,
  type AreaSurGroceryItem,
  type AreaSurRemotePlayer,
  type AreaSurSaveState,
  type AreaSurScheduleInfo,
} from '../shared/areaSur.ts';
import {
  AreaSurEngine,
  type AreaSurInteractionTarget,
  type BowlingHudState,
} from '../game/areaSurEngine.ts';
import { VirtualJoystick } from './VirtualJoystick.tsx';

interface AreaSurModalProps {
  open: boolean;
  balance: number;
  myUid?: string;
  myAppearance?: {
    nickname: string;
    shirtColor: string;
    hatStyle: string;
    accessory: string;
    pantsColor: string;
    outfitStyle: string;
  };
  onSendWs?: (payload: Record<string, unknown>) => void;
  onSubscribeAreaSur?: (cb: (msg: Record<string, unknown>) => void) => () => void;
  onClose: () => void;
  onApplyState?: (state: BootstrapResponse) => void;
  onNotify?: (text: string) => void;
}

type OverlayState =
  | { kind: 'none' }
  | { kind: 'directory' }
  | { kind: 'bag' }
  | { kind: 'elevator' }
  | { kind: 'store'; storeId: string }
  | { kind: 'restaurant'; restaurantId: string }
  | { kind: 'mercadona_aisle'; aisle: AreaSurGroceryItem['aisle'] }
  | { kind: 'mercadona_checkout' }
  | { kind: 'cinema_boxoffice' }
  | { kind: 'cinema_snacks' }
  | { kind: 'cinema_screening'; auditorium: 1 | 2 | 3 }
  | { kind: 'schedule' };

const INITIAL_BOWLING: BowlingHudState = {
  active: false,
  frame: 0,
  rollInFrame: 1,
  pinsRemaining: 10,
  score: 0,
  frames: [],
  phase: 'aim',
  aimOffset: 0,
  power: 0.82,
  spin: 0,
  ballColor: '#22d3ee',
  statusText: 'LISTO',
  lastKnockdown: 0,
};

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

export const AreaSurModal: React.FC<AreaSurModalProps> = ({
  open,
  balance,
  myUid,
  myAppearance,
  onSendWs,
  onSubscribeAreaSur,
  onClose,
  onApplyState,
  onNotify,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AreaSurEngine | null>(null);
  const remotePlayersRef = useRef<Map<string, AreaSurRemotePlayer>>(new Map());
  const onSendWsRef = useRef(onSendWs);
  onSendWsRef.current = onSendWs;
  const onSubscribeRef = useRef(onSubscribeAreaSur);
  onSubscribeRef.current = onSubscribeAreaSur;
  const myUidRef = useRef(myUid);
  myUidRef.current = myUid;
  const myAppearanceRef = useRef(myAppearance);
  myAppearanceRef.current = myAppearance;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const [mallState, setMallState] = useState<AreaSurSaveState>(() => createInitialAreaSurState());
  const [liveBalance, setLiveBalance] = useState(balance);
  const [remoteCount, setRemoteCount] = useState(1);
  const [overlay, setOverlay] = useState<OverlayState>({ kind: 'none' });
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirFloor, setDirFloor] = useState<AreaSurFloor>(0);
  const [dirQuery, setDirQuery] = useState('');
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [selectedShowtimes, setSelectedShowtimes] = useState<Record<string, string>>({});
  const [eatingBanner, setEatingBanner] = useState<string | null>(null);
  const [bowling, setBowling] = useState<BowlingHudState>(INITIAL_BOWLING);
  const [overrideHour, setOverrideHour] = useState<number | null>(null);
  const [hud, setHud] = useState<{
    floor: AreaSurFloor;
    zoneLabel: string;
    x: number;
    z: number;
    yaw: number;
    prompt: AreaSurInteractionTarget | null;
    schedule: AreaSurScheduleInfo;
    ridingElevator: boolean;
  }>({
    floor: 0,
    zoneLabel: 'Galería Planta Baja',
    x: 0,
    z: 39,
    yaw: 0,
    prompt: null,
    schedule: getAreaSurSchedule(),
    ridingElevator: false,
  });

  const directoryPoints = useMemo(() => buildDirectoryPoints(), []);
  const basketCount = useMemo(() => Object.values(basket).reduce((a, b) => a + b, 0), [basket]);
  const basketTotal = useMemo(
    () =>
      Object.entries(basket).reduce((sum, [id, qty]) => {
        const it = AREA_SUR_MERCADONA_ITEMS.find((m) => m.id === id);
        return sum + (it ? it.price * qty : 0);
      }, 0),
    [basket],
  );

  useEffect(() => {
    setLiveBalance(balance);
  }, [balance]);

  const persistProgress = useCallback(
    async (patch: Partial<AreaSurSaveState>) => {
      try {
        const pos = engineRef.current?.getPositionSnapshot();
        const res = await apiFetch<{ ok: boolean; mallState: AreaSurSaveState }>('/api/area-sur/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mallState: {
              ...patch,
              ...(pos ? { lastPos: pos } : {}),
            },
          }),
        });
        if (res.mallState) setMallState(res.mallState);
      } catch {
        // Silent background save error
      }
    },
    [],
  );

  const handleEngineInteract = useCallback((target: AreaSurInteractionTarget) => {
    if (target.kind === 'exit') {
      void persistProgress({});
      onClose();
    } else if (target.kind === 'store') {
      setOverlay({ kind: 'store', storeId: target.storeId });
    } else if (target.kind === 'restaurant') {
      setOverlay({ kind: 'restaurant', restaurantId: target.restaurantId });
    } else if (target.kind === 'mercadona_aisle') {
      setOverlay({ kind: 'mercadona_aisle', aisle: target.aisle });
    } else if (target.kind === 'mercadona_checkout') {
      setOverlay({ kind: 'mercadona_checkout' });
    } else if (target.kind === 'elevator') {
      setOverlay({ kind: 'elevator' });
    } else if (target.kind === 'directory') {
      setDirFloor(hud.floor);
      setOverlay({ kind: 'directory' });
    } else if (target.kind === 'cinema_boxoffice') {
      setOverlay({ kind: 'cinema_boxoffice' });
    } else if (target.kind === 'cinema_snacks') {
      setOverlay({ kind: 'cinema_snacks' });
    } else if (target.kind === 'cinema_room') {
      setOverlay({ kind: 'cinema_screening', auditorium: target.auditorium });
    } else if (target.kind === 'bowling') {
      engineRef.current?.startBowlingGame();
    }
  }, [hud.floor, onClose, persistProgress]);

  const handleInteractRef = useRef(handleEngineInteract);
  handleInteractRef.current = handleEngineInteract;

  // Lock movement when modal overlays are open
  useEffect(() => {
    engineRef.current?.setInputLocked(overlay.kind !== 'none');
  }, [overlay.kind]);

  // Mount / unmount 3D WebGL engine
  useEffect(() => {
    if (!open || !mountRef.current) return;
    let cancelled = false;

    const engine = new AreaSurEngine(mountRef.current, {
      onHudUpdate: (data) => {
        if (!cancelled) setHud(data);
      },
      onInteract: (target) => {
        if (!cancelled) handleInteractRef.current(target);
      },
      onExitToJerez: () => {
        if (!cancelled) {
          void persistProgress({});
          onClose();
        }
      },
      onBowlingUpdate: (st) => {
        if (!cancelled) setBowling(st);
      },
      onBowlingFinished: (score, strikes) => {
        if (cancelled) return;
        const best = Math.max(mallState.bowlingBestScore, score);
        setMallState((prev) => ({
          ...prev,
          bowlingBestScore: Math.max(prev.bowlingBestScore, score),
          bowlingGamesPlayed: prev.bowlingGamesPlayed + 1,
          bowlingStrikes: prev.bowlingStrikes + strikes,
        }));
        void persistProgress({
          bowlingBestScore: best,
          bowlingGamesPlayed: mallState.bowlingGamesPlayed + 1,
          bowlingStrikes: mallState.bowlingStrikes + strikes,
        });
        onNotifyRef.current?.(`Partida terminada en Ilusiona · ${score} puntos`);
      },
      onLocalMove: (pos) => {
        if (!cancelled) {
          onSendWsRef.current?.({
            type: 'areasur:move',
            floor: pos.floor,
            x: pos.x,
            y: pos.y,
            z: pos.z,
            yaw: pos.yaw,
            moving: pos.moving,
            activity: pos.activity,
          });
        }
      },
    });
    engineRef.current = engine;
    remotePlayersRef.current.clear();
    setRemoteCount(1);

    // Subscribe to real-time Área Sur multiplayer presence messages
    const unsubscribeWs = onSubscribeRef.current?.((msg) => {
      if (cancelled || !engineRef.current) return;
      const type = msg.type;
      const selfUid = myUidRef.current;

      if (type === 'areasur:presence_init' && Array.isArray(msg.players)) {
        const list = (msg.players as AreaSurRemotePlayer[]).filter((p) => p && p.uid && p.uid !== selfUid);
        remotePlayersRef.current.clear();
        for (const p of list) remotePlayersRef.current.set(p.uid, p);
        engineRef.current.syncRemotePlayers(list);
        setRemoteCount(1 + remotePlayersRef.current.size);
      } else if (type === 'areasur:player_joined' && msg.player) {
        const p = msg.player as AreaSurRemotePlayer;
        if (!p.uid || p.uid === selfUid) return;
        const already = remotePlayersRef.current.has(p.uid);
        remotePlayersRef.current.set(p.uid, p);
        engineRef.current.upsertRemotePlayer(p);
        setRemoteCount(1 + remotePlayersRef.current.size);
        if (!already) onNotifyRef.current?.(`${p.nickname} ha entrado en Área Sur`);
      } else if (type === 'areasur:player_moved' && msg.player) {
        const p = msg.player as AreaSurRemotePlayer;
        if (!p.uid || p.uid === selfUid) return;
        remotePlayersRef.current.set(p.uid, p);
        engineRef.current.upsertRemotePlayer(p);
      } else if (type === 'areasur:player_left' && typeof msg.uid === 'string') {
        if (remotePlayersRef.current.delete(msg.uid)) {
          engineRef.current.removeRemotePlayer(msg.uid);
          setRemoteCount(1 + remotePlayersRef.current.size);
        }
      }
    });

    // Announce entry to real multiplayer WebSocket room
    const app = myAppearanceRef.current;
    const initSnap = engine.getPositionSnapshot();
    onSendWsRef.current?.({
      type: 'areasur:enter',
      floor: initSnap.floor,
      x: initSnap.x,
      z: initSnap.z,
      yaw: initSnap.yaw,
      ...(app
        ? {
            accessory: app.accessory,
            pantsColor: app.pantsColor,
            outfitStyle: app.outfitStyle,
          }
        : {}),
    });

    // Fetch saved inventory & stats asynchronously
    void apiFetch<{ ok: boolean; mallState: AreaSurSaveState; state?: BootstrapResponse }>('/api/area-sur/state')
      .then((res) => {
        if (cancelled) return;
        if (res.mallState) setMallState(res.mallState);
        if (res.state) {
          onApplyState?.(res.state);
          setLiveBalance(res.state.wallet.balance);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      unsubscribeWs?.();
      onSendWsRef.current?.({ type: 'areasur:leave' });
      remotePlayersRef.current.clear();
      setRemoteCount(1);
      engine.dispose();
      engineRef.current = null;
      setOverlay({ kind: 'none' });
      setBowling(INITIAL_BOWLING);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const buyStoreOrFood = async (storeId: string, itemId: string, isFood = false) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        mallState: AreaSurSaveState;
        state: BootstrapResponse;
        boughtLabel: string;
        cost: number;
      }>('/api/area-sur/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'store_item', storeId, itemId }),
      });
      setMallState(res.mallState);
      onApplyState?.(res.state);
      setLiveBalance(res.state.wallet.balance);
      engineRef.current?.playSfx(isFood ? 'eat' : 'buy');
      onNotify?.(`Comprado: ${res.boughtLabel} (-${res.cost} GZC)`);
      if (isFood) {
        setEatingBanner(`Disfrutando tu ${res.boughtLabel}... ¡Buen provecho!`);
        setTimeout(() => setEatingBanner(null), 3200);
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'No se pudo completar la compra.');
    } finally {
      setBusy(false);
    }
  };

  const buyCinemaTicket = async (movieId: string, showtime: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        mallState: AreaSurSaveState;
        state: BootstrapResponse;
        boughtLabel: string;
        cost: number;
      }>('/api/area-sur/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'cinema_ticket', movieId, showtime }),
      });
      setMallState(res.mallState);
      onApplyState?.(res.state);
      setLiveBalance(res.state.wallet.balance);
      engineRef.current?.playSfx('buy');
      onNotify?.(`🎟️ ${res.boughtLabel} (-${res.cost} GZC)`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'No se pudo comprar la entrada.');
    } finally {
      setBusy(false);
    }
  };

  const payBowlingFeeAndRestart = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        mallState: AreaSurSaveState;
        state: BootstrapResponse;
        cost: number;
      }>('/api/area-sur/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'bowling_game' }),
      });
      setMallState(res.mallState);
      onApplyState?.(res.state);
      setLiveBalance(res.state.wallet.balance);
      engineRef.current?.playSfx('buy');
      engineRef.current?.startBowlingGame();
      onNotify?.(`Nueva partida en Ilusiona (-${res.cost} GZC)`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Sin saldo suficiente para la partida.');
    } finally {
      setBusy(false);
    }
  };

  const checkoutMercadona = async () => {
    if (busy || basketCount === 0) return;
    setBusy(true);
    try {
      const items = Object.entries(basket)
        .filter(([, q]) => q > 0)
        .map(([itemId, qty]) => ({ itemId, qty }));
      const res = await apiFetch<{
        ok: boolean;
        mallState: AreaSurSaveState;
        state: BootstrapResponse;
        totalCost: number;
      }>('/api/area-sur/mercadona-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      setMallState(res.mallState);
      onApplyState?.(res.state);
      setLiveBalance(res.state.wallet.balance);
      setBasket({});
      setOverlay({ kind: 'none' });
      engineRef.current?.playSfx('buy');
      onNotify?.(`Compra en Mercadona pagada (-${res.totalCost} GZC)`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'No se pudo pagar en caja.');
    } finally {
      setBusy(false);
    }
  };

  const selectDirectoryPoint = (pt: AreaSurDirectoryPoint, teleport = false) => {
    engineRef.current?.setWaypoint(pt);
    if (teleport) {
      const offsetZ = pt.z > 0 ? -3.2 : 3.2;
      engineRef.current?.teleportToFloorPoint(pt.floor, Math.max(-MALL_HALF_W + 3, Math.min(MALL_HALF_W - 3, pt.x)), Math.max(-MALL_HALF_D + 3, Math.min(MALL_HALF_D - 3, pt.z + offsetZ)), 0);
      setOverlay({ kind: 'none' });
      onNotify?.(`Has ido a ${pt.name} (Planta ${pt.floor})`);
    } else {
      setOverlay({ kind: 'none' });
      onNotify?.(`Destino marcado en Planta ${pt.floor}: ${pt.name}`);
    }
  };

  const activeStore = overlay.kind === 'store' ? AREA_SUR_STORE_MAP.get(overlay.storeId) ?? null : null;
  const activeRest = overlay.kind === 'restaurant' ? AREA_SUR_RESTAURANT_MAP.get(overlay.restaurantId) ?? null : null;
  const filteredDir = directoryPoints.filter(
    (p) =>
      p.floor === dirFloor &&
      (!dirQuery.trim() || p.name.toLowerCase().includes(dirQuery.toLowerCase()) || p.subtitle.toLowerCase().includes(dirQuery.toLowerCase())),
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white select-none overflow-hidden">
      {/* Isolated full-bleed WebGL canvas */}
      <div ref={mountRef} className="w-full h-full touch-none" />

      {/* Top-Left Compact Location & Balance HUD */}
      <div className="pointer-events-auto absolute top-3 left-3 flex flex-wrap items-center gap-2 max-w-[65vw]">
        <div className="rounded-xl bg-slate-950/90 border border-amber-500/35 px-3 py-1.5 shadow-lg">
          <div className="flex items-center gap-2">
            <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
              P{hud.floor}
            </span>
            <span className="text-xs font-extrabold tracking-wide text-amber-100 truncate max-w-[170px]">
              ÁREA SUR · {hud.zoneLabel}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2.5 text-[11px] font-semibold text-slate-300">
            <span className="text-emerald-400 font-black">{liveBalance.toLocaleString('es-ES')} GZC</span>
            <button
              onClick={() => setOverlay({ kind: 'schedule' })}
              className="flex items-center gap-1 text-slate-300 hover:text-amber-300 transition"
            >
              <Clock className="w-3 h-3" />
              {hud.schedule.timeLabel}
            </button>
            <span className="flex items-center gap-1 text-sky-300 font-bold" title="Jugadores reales dentro de Área Sur">
              <Users className="w-3 h-3" />
              {remoteCount} en Área Sur
            </span>
          </div>
        </div>

        {basketCount > 0 && (
          <button
            onClick={() => setOverlay({ kind: 'mercadona_checkout' })}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-700 border border-emerald-400/50 px-2.5 py-1.5 text-xs font-bold shadow-lg"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>{basketCount} ({basketTotal} GZC)</span>
          </button>
        )}
      </div>

      {/* Top-Right Compact Actions */}
      <div className="pointer-events-auto absolute top-3 right-3 flex items-center gap-1.5">
        <button
          title="Directorio y Mapa (3 plantas)"
          onClick={() => {
            setDirFloor(hud.floor);
            setOverlay(overlay.kind === 'directory' ? { kind: 'none' } : { kind: 'directory' });
          }}
          className="rounded-xl bg-slate-950/90 border border-white/15 p-2 text-amber-300 hover:bg-slate-800 shadow-lg"
        >
          <MapIcon className="w-4 h-4" />
        </button>
        <button
          title="Bolsa de compras y entradas"
          onClick={() => setOverlay(overlay.kind === 'bag' ? { kind: 'none' } : { kind: 'bag' })}
          className="relative rounded-xl bg-slate-950/90 border border-white/15 p-2 text-sky-300 hover:bg-slate-800 shadow-lg"
        >
          <ShoppingBag className="w-4 h-4" />
          {mallState.inventory.length > 0 && (
            <span className="absolute -top-1 -right-1 rounded-full bg-amber-500 px-1 text-[9px] font-black text-slate-950">
              {mallState.inventory.reduce((a, b) => a + b.qty, 0)}
            </span>
          )}
        </button>
        <button
          title="Sonido"
          onClick={() => {
            const next = !muted;
            setMuted(next);
            engineRef.current?.setMuted(next);
          }}
          className="rounded-xl bg-slate-950/90 border border-white/15 p-2 text-slate-200 hover:bg-slate-800 shadow-lg"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          title="Salir a Jerez"
          onClick={() => {
            void persistProgress({});
            onClose();
          }}
          className="flex items-center gap-1 rounded-xl bg-rose-900/90 border border-rose-400/40 px-2.5 py-2 text-xs font-bold text-rose-100 hover:bg-rose-800 shadow-lg"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Salir</span>
        </button>
      </div>

      {/* Eating feedback banner */}
      {eatingBanner && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 shadow-xl flex items-center gap-2">
          <Utensils className="w-4 h-4" />
          {eatingBanner}
        </div>
      )}

      {/* Subtle Elevator Ride Indicator */}
      {hud.ridingElevator && (
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-slate-950/95 border border-amber-400/60 px-6 py-4 text-center shadow-2xl">
          <ArrowUpDown className="w-6 h-6 text-amber-400 mx-auto mb-1" />
          <div className="text-sm font-black text-amber-100">Ascensor Panorámico en marcha…</div>
        </div>
      )}

      {/* Contextual Interaction Button (PC [E] & Mobile Tap) */}
      {hud.prompt && overlay.kind === 'none' && !bowling.active && (
        <button
          onClick={() => engineRef.current?.triggerInteract()}
          className="pointer-events-auto absolute bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-2xl bg-amber-500 border-2 border-amber-200 px-5 py-2.5 text-sm font-black text-slate-950 shadow-2xl active:scale-95 transition"
        >
          <span className="rounded bg-slate-950/20 px-1.5 py-0.5 text-[11px]">E</span>
          <span>{hud.prompt.label}</span>
        </button>
      )}

      {/* Mobile Virtual Joystick (hidden during bowling or open drawer) */}
      {overlay.kind === 'none' && !bowling.active && (
        <div className="pointer-events-auto absolute bottom-4 left-4 sm:opacity-80">
          <VirtualJoystick
            onMove={(dx, dy) => engineRef.current?.setTouchMove(dx, dy)}
          />
        </div>
      )}

      {/* Subtle Desktop Controls Hint */}
      {overlay.kind === 'none' && !bowling.active && (
        <div className="hidden md:flex pointer-events-none absolute bottom-4 right-4 items-center gap-2 rounded-xl bg-slate-950/85 border border-white/10 px-3 py-1.5 text-[11px] font-semibold text-slate-300">
          <span>WASD mover</span>·<span>Arrastrar mirar</span>·<span>E interactuar</span>
        </div>
      )}

      {/* ==================== ILUSIONA PLAYABLE BOWLING HUD ==================== */}
      {bowling.active && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-3 px-3 flex flex-col items-center gap-2">
          <div className="w-full max-w-xl rounded-2xl bg-slate-950/95 border border-cyan-400/50 p-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div>
                <div className="text-xs font-black tracking-wider text-cyan-300">ILUSIONA · PISTA 2</div>
                <div className="text-sm font-black text-white">{bowling.statusText} · {bowling.score} PTS</div>
              </div>
              <div className="flex items-center gap-1">
                {bowling.frames.slice(0, 5).map((f, i) => (
                  <div key={i} className="w-10 rounded bg-slate-900 border border-slate-700 px-1 py-0.5 text-center">
                    <div className="text-[9px] text-slate-400">R{i + 1}</div>
                    <div className="text-[11px] font-black text-amber-300">{f.label}</div>
                  </div>
                ))}
              </div>
              <button
                onClick={() => engineRef.current?.exitBowlingGame()}
                className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {bowling.phase === 'finished' ? (
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="text-xs text-slate-300">
                  ¡Partida completada! Récord personal: <strong className="text-amber-300">{Math.max(mallState.bowlingBestScore, bowling.score)} pts</strong>
                </div>
                <button
                  disabled={busy}
                  onClick={() => void payBowlingFeeAndRestart()}
                  className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-cyan-400"
                >
                  Otra partida ({BOWLING_GAME_PRICE} GZC)
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <label className="text-[11px] font-bold text-slate-300">
                  Dirección ({bowling.aimOffset.toFixed(2)})
                  <input
                    type="range"
                    min={-0.85}
                    max={0.85}
                    step={0.05}
                    value={bowling.aimOffset}
                    disabled={bowling.phase !== 'aim'}
                    onChange={(e) => engineRef.current?.updateBowlingControls({ aimOffset: Number(e.target.value) })}
                    className="w-full accent-cyan-400"
                  />
                </label>
                <label className="text-[11px] font-bold text-slate-300">
                  Potencia ({Math.round(bowling.power * 100)}%)
                  <input
                    type="range"
                    min={0.35}
                    max={1}
                    step={0.05}
                    value={bowling.power}
                    disabled={bowling.phase !== 'aim'}
                    onChange={(e) => engineRef.current?.updateBowlingControls({ power: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </label>
                <label className="text-[11px] font-bold text-slate-300">
                  Efecto ({bowling.spin.toFixed(1)})
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.1}
                    value={bowling.spin}
                    disabled={bowling.phase !== 'aim'}
                    onChange={(e) => engineRef.current?.updateBowlingControls({ spin: Number(e.target.value) })}
                    className="w-full accent-fuchsia-400"
                  />
                </label>
                <div className="sm:col-span-3 flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    {['#22d3ee', '#ef4444', '#facc15', '#a855f7', '#10b981'].map((col) => (
                      <button
                        key={col}
                        onClick={() => engineRef.current?.updateBowlingControls({ ballColor: col })}
                        style={{ backgroundColor: col }}
                        className={`w-6 h-6 rounded-full border-2 ${bowling.ballColor === col ? 'border-white scale-110' : 'border-transparent'}`}
                      />
                    ))}
                  </div>
                  <button
                    disabled={bowling.phase !== 'aim'}
                    onClick={() => engineRef.current?.throwBowlingBall()}
                    className="rounded-xl bg-gradient-to-r from-cyan-400 to-amber-400 px-6 py-2 text-xs font-black text-slate-950 shadow-lg disabled:opacity-40"
                  >
                    {bowling.phase === 'aim' ? 'LANZAR BOLA [ESPACIO]' : 'Rodando…'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== BRAND-THEMED RETAIL STORE DRAWER ==================== */}
      {activeStore && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/75 flex items-center justify-center p-3">
          <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-slate-900 border border-white/15 overflow-hidden shadow-2xl">
            <div style={{ backgroundColor: activeStore.brandBg, color: activeStore.brandFg }} className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xl font-black tracking-wide">{activeStore.name.toUpperCase()}</div>
                <div className="text-xs opacity-90">{activeStore.tagline} · Planta {activeStore.floor}</div>
              </div>
              <button onClick={() => setOverlay({ kind: 'none' })} className="rounded-lg bg-black/25 p-1.5 hover:bg-black/40">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!hud.schedule.retailOpen && (
                <div className="sm:col-span-2 rounded-xl bg-amber-500/20 border border-amber-400/40 p-2.5 text-xs text-amber-200">
                  La tienda está cerrada por horario ({hud.schedule.timeLabel}). Cambia el reloj arriba para probar en horario comercial.
                </div>
              )}
              {activeStore.products.map((prod) => (
                <div key={prod.id} className="rounded-xl bg-slate-800/90 border border-white/10 p-3 flex flex-col gap-2">
                  <div className="flex items-start gap-2.5">
                    <div style={{ backgroundColor: prod.color }} className="w-10 h-10 shrink-0 rounded-lg border border-white/20" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white leading-tight">{prod.name}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{prod.desc}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-sm font-black text-emerald-400">{prod.price} GZC</span>
                    <button
                      disabled={busy || liveBalance < prod.price || !hud.schedule.retailOpen}
                      onClick={() => void buyStoreOrFood(activeStore.id, prod.id, false)}
                      className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                    >
                      Comprar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== RESTAURANT MENU & ORDER DRAWER ==================== */}
      {activeRest && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/75 flex items-center justify-center p-3">
          <div className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-2xl bg-slate-900 border border-white/15 overflow-hidden shadow-2xl">
            <div style={{ backgroundColor: activeRest.brandBg, color: activeRest.brandFg }} className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xl font-black">{activeRest.name}</div>
                <div className="text-xs opacity-90">{activeRest.cuisine} · {activeRest.tagline}</div>
              </div>
              <button onClick={() => setOverlay({ kind: 'none' })} className="rounded-lg bg-black/25 p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5">
              {activeRest.menu.map((item) => (
                <div key={item.id} className="rounded-xl bg-slate-800 border border-white/10 p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div style={{ backgroundColor: item.color }} className="w-9 h-9 rounded-lg shrink-0 border border-white/20" />
                    <div>
                      <div className="text-sm font-bold">{item.name}</div>
                      <div className="text-[11px] text-slate-400">{item.desc}</div>
                    </div>
                  </div>
                  <button
                    disabled={busy || liveBalance < item.price}
                    onClick={() => void buyStoreOrFood(activeRest.id, item.id, true)}
                    className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                  >
                    Pedir · {item.price} GZC
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MERCADONA AISLE PICKER ==================== */}
      {overlay.kind === 'mercadona_aisle' && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/75 flex items-center justify-center p-3">
          <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-emerald-500/40 overflow-hidden shadow-2xl">
            <div className="bg-emerald-800 p-4 flex items-center justify-between">
              <div>
                <div className="text-lg font-black">MERCADONA · {MERCADONA_AISLE_META[overlay.aisle].label}</div>
                <div className="text-xs text-emerald-100">Añade productos a la cesta y paga en caja</div>
              </div>
              <button onClick={() => setOverlay({ kind: 'none' })} className="rounded-lg bg-black/25 p-1.5">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-2.5">
              {AREA_SUR_MERCADONA_ITEMS.filter((it) => it.aisle === overlay.aisle).map((it) => {
                const qty = basket[it.id] ?? 0;
                return (
                  <div key={it.id} className="rounded-xl bg-slate-800 border border-white/10 p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div style={{ backgroundColor: it.color }} className="w-8 h-8 rounded-lg border border-white/20" />
                      <div>
                        <div className="text-sm font-bold">{it.name}</div>
                        <div className="text-[11px] text-slate-400">{it.desc} · <strong className="text-emerald-400">{it.price} GZC</strong></div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setBasket((p) => ({ ...p, [it.id]: Math.max(0, (p[it.id] ?? 0) - 1) }))}
                        className="w-7 h-7 rounded-lg bg-slate-700 font-black"
                      >
                        -
                      </button>
                      <span className="w-5 text-center text-sm font-black">{qty}</span>
                      <button
                        onClick={() => setBasket((p) => ({ ...p, [it.id]: Math.min(30, (p[it.id] ?? 0) + 1) }))}
                        className="w-7 h-7 rounded-lg bg-emerald-600 font-black"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setOverlay({ kind: 'mercadona_checkout' })}
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950"
                >
                  Ver cesta ({basketCount} · {basketTotal} GZC)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MERCADONA CHECKOUT ==================== */}
      {overlay.kind === 'mercadona_checkout' && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/75 flex items-center justify-center p-3">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-emerald-500/40 overflow-hidden shadow-2xl">
            <div className="bg-emerald-800 p-4 flex items-center justify-between">
              <div className="text-lg font-black flex items-center gap-2"><ShoppingCart className="w-5 h-5" /> Caja Mercadona</div>
              <button onClick={() => setOverlay({ kind: 'none' })} className="rounded-lg bg-black/25 p-1.5"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 space-y-2 max-h-[60vh] overflow-y-auto">
              {basketCount === 0 ? (
                <div className="text-center text-sm text-slate-400 py-6">Tu cesta está vacía. Recorre los pasillos para añadir productos.</div>
              ) : (
                Object.entries(basket)
                  .filter(([, q]) => q > 0)
                  .map(([id, qty]) => {
                    const it = AREA_SUR_MERCADONA_ITEMS.find((m) => m.id === id);
                    if (!it) return null;
                    return (
                      <div key={id} className="flex items-center justify-between text-xs bg-slate-800 rounded-lg px-3 py-2">
                        <span>{it.name} ×{qty}</span>
                        <span className="font-bold text-emerald-400">{it.price * qty} GZC</span>
                      </div>
                    );
                  })
              )}
            </div>
            {basketCount > 0 && (
              <div className="p-4 border-t border-white/10 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-400">Total a pagar</div>
                  <div className="text-lg font-black text-emerald-400">{basketTotal} GZC</div>
                </div>
                <button
                  disabled={busy || liveBalance < basketTotal}
                  onClick={() => void checkoutMercadona()}
                  className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-black text-slate-950 disabled:opacity-40"
                >
                  Pagar Compra
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== CINES YELMO BOX OFFICE ==================== */}
      {overlay.kind === 'cinema_boxoffice' && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/80 flex items-center justify-center p-3">
          <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-slate-900 border border-red-500/40 overflow-hidden shadow-2xl">
            <div className="bg-red-900 p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Film className="w-5 h-5 text-amber-300" />
                <div>
                  <div className="text-lg font-black">CINES YELMO · CARTELERA</div>
                  <div className="text-xs text-red-100">Compra tu entrada y entra a cualquiera de nuestras 3 salas</div>
                </div>
              </div>
              <button onClick={() => setOverlay({ kind: 'none' })} className="rounded-lg bg-black/25 p-1.5"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {AREA_SUR_MOVIES.map((m) => {
                const chosen = selectedShowtimes[m.id] ?? m.showtimes[0];
                return (
                  <div key={m.id} style={{ borderColor: m.posterAccent }} className="rounded-xl bg-slate-800 border p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-950 text-amber-300">{m.genre} · {m.rating}</span>
                      <span className="text-[11px] text-slate-400">Sala {m.auditorium} · {m.durationMin}m</span>
                    </div>
                    <div className="text-sm font-black text-white">{m.title}</div>
                    <div className="text-[11px] text-slate-300">{m.tagline}</div>
                    <div className="flex items-center gap-1.5">
                      {m.showtimes.map((st) => (
                        <button
                          key={st}
                          onClick={() => setSelectedShowtimes((p) => ({ ...p, [m.id]: st }))}
                          className={`rounded px-2 py-0.5 text-[11px] font-bold ${chosen === st ? 'bg-amber-400 text-slate-950' : 'bg-slate-700 text-slate-200'}`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                    <button
                      disabled={busy || liveBalance < m.price}
                      onClick={() => void buyCinemaTicket(m.id, chosen)}
                      className="mt-1 rounded-lg bg-red-600 py-1.5 text-xs font-black text-white hover:bg-red-500 disabled:opacity-40"
                    >
                      Comprar entrada · {m.price} GZC
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== CINES YELMO SNACKS ==================== */}
      {overlay.kind === 'cinema_snacks' && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/75 flex items-center justify-center p-3">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-amber-500/40 overflow-hidden shadow-2xl">
            <div className="bg-red-900 p-4 flex items-center justify-between">
              <div className="text-lg font-black">Palomitas y Refrescos</div>
              <button onClick={() => setOverlay({ kind: 'none' })} className="rounded-lg bg-black/25 p-1.5"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 space-y-2.5">
              {AREA_SUR_CINEMA_SNACKS.map((sn) => (
                <div key={sn.id} className="rounded-xl bg-slate-800 p-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold">{sn.name}</div>
                    <div className="text-[11px] text-slate-400">{sn.desc}</div>
                  </div>
                  <button
                    disabled={busy || liveBalance < sn.price}
                    onClick={() => void buyStoreOrFood('cines-yelmo', sn.id, true)}
                    className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-black text-slate-950 disabled:opacity-40"
                  >
                    {sn.price} GZC
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== CINES YELMO AUDITORIUM SCREENING ==================== */}
      {overlay.kind === 'cinema_screening' && (
        <div className="pointer-events-auto absolute inset-0 bg-black flex flex-col items-center justify-center p-4">
          {(() => {
            const ticket = mallState.cinemaTickets.find((t) => t.auditorium === overlay.auditorium);
            const mov = ticket ? AREA_SUR_MOVIE_MAP.get(ticket.movieId) : AREA_SUR_MOVIES[overlay.auditorium - 1];
            return (
              <div className="w-full max-w-2xl rounded-2xl border border-amber-500/40 bg-slate-950 overflow-hidden shadow-2xl">
                <div
                  style={{ background: `linear-gradient(135deg, ${mov?.posterBg ?? '#0f172a'}, ${mov?.posterAccent2 ?? '#38bdf8'})` }}
                  className="aspect-video flex flex-col items-center justify-center text-center p-6 relative"
                >
                  <Sparkles className="w-10 h-10 text-amber-300 mb-3 animate-pulse" />
                  <div className="text-xs font-black tracking-widest uppercase text-amber-200">PROYECTANDO · SALA {overlay.auditorium}</div>
                  <div className="text-2xl sm:text-3xl font-black text-white mt-2">{mov?.title}</div>
                  <div className="text-sm text-white/85 mt-2 max-w-md">{mov?.tagline}</div>
                  {!ticket && (
                    <div className="mt-4 rounded-lg bg-black/50 px-3 py-1.5 text-xs text-amber-200">
                      Consejo: compra una entrada en taquilla para guardar tu pase en la bolsa.
                    </div>
                  )}
                </div>
                <div className="p-3 flex justify-between items-center bg-slate-900">
                  <span className="text-xs text-slate-300">{ticket ? `Entrada válida · Sesión ${ticket.showtime}` : 'Avance promocional en sala'}</span>
                  <button onClick={() => setOverlay({ kind: 'none' })} className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-black text-slate-950">
                    Volver al vestíbulo
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ==================== ELEVATOR FLOOR SELECTOR ==================== */}
      {overlay.kind === 'elevator' && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl bg-slate-900 border border-amber-500/40 p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-black text-amber-300 flex items-center gap-2"><ArrowUpDown className="w-4 h-4" /> Ascensor Panorámico</div>
              <button onClick={() => setOverlay({ kind: 'none' })} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2">
              {([
                [2, 'P2 · Restauración, Cines, Ilusiona & Terraza'],
                [1, 'P1 · Moda, Tecnología, Belleza & Hogar'],
                [0, 'P0 · Mercadona, Primark, Deportes & Salida'],
              ] as Array<[AreaSurFloor, string]>).map(([fl, desc]) => (
                <button
                  key={fl}
                  onClick={() => {
                    engineRef.current?.rideElevatorTo(fl);
                    setOverlay({ kind: 'none' });
                  }}
                  className={`w-full rounded-xl p-3 text-left border transition ${
                    hud.floor === fl ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'bg-slate-800 border-white/10 hover:bg-slate-700 text-white'
                  }`}
                >
                  <div className="text-xs font-black">{desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== INTERACTIVE 3-FLOOR DIRECTORY MAP ==================== */}
      {overlay.kind === 'directory' && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/80 flex items-center justify-center p-3">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-slate-900 border border-amber-500/40 overflow-hidden shadow-2xl">
            <div className="bg-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <MapIcon className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-black">Directorio Área Sur</span>
                <div className="flex items-center gap-1 ml-2">
                  {([0, 1, 2] as AreaSurFloor[]).map((f) => (
                    <button
                      key={f}
                      onClick={() => setDirFloor(f)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-black ${dirFloor === f ? 'bg-amber-500 text-slate-950' : 'bg-slate-700 text-slate-200'}`}
                    >
                      Planta {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={dirQuery}
                  onChange={(e) => setDirQuery(e.target.value)}
                  placeholder="Buscar tienda…"
                  className="rounded-lg bg-slate-950 border border-white/15 px-2.5 py-1 text-xs text-white w-36"
                />
                <button onClick={() => setOverlay({ kind: 'none' })} className="rounded-lg bg-slate-700 p-1.5"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 flex-1 min-h-0 overflow-y-auto p-3 gap-3">
              {/* Interactive SVG Floor Plan */}
              <div className="rounded-xl bg-slate-950 border border-white/10 p-2 flex items-center justify-center">
                <svg viewBox={`${-MALL_HALF_W} ${-MALL_HALF_D} ${MALL_HALF_W * 2} ${MALL_HALF_D * 2}`} className="w-full h-auto max-h-[340px]">
                  <rect x={-MALL_HALF_W} y={-MALL_HALF_D} width={MALL_HALF_W * 2} height={MALL_HALF_D * 2} fill="#1e293b" stroke="#475569" strokeWidth="1" />
                  {dirFloor === 0 && (
                    <rect
                      x={AREA_SUR_MERCADONA_BOUNDS.x - AREA_SUR_MERCADONA_BOUNDS.w / 2}
                      y={AREA_SUR_MERCADONA_BOUNDS.z - AREA_SUR_MERCADONA_BOUNDS.d / 2}
                      width={AREA_SUR_MERCADONA_BOUNDS.w}
                      height={AREA_SUR_MERCADONA_BOUNDS.d}
                      fill="#064e3b"
                      fillOpacity="0.55"
                      stroke="#10b981"
                      strokeWidth="0.6"
                    />
                  )}
                  {dirFloor === 2 && (
                    <>
                      <rect
                        x={AREA_SUR_CINEMA_BOUNDS.lobbyX - AREA_SUR_CINEMA_BOUNDS.lobbyW / 2}
                        y={AREA_SUR_CINEMA_BOUNDS.lobbyZ - AREA_SUR_CINEMA_BOUNDS.lobbyD / 2}
                        width={AREA_SUR_CINEMA_BOUNDS.lobbyW}
                        height={AREA_SUR_CINEMA_BOUNDS.lobbyD}
                        fill="#7f1d1d"
                        fillOpacity="0.45"
                        stroke="#ef4444"
                        strokeWidth="0.6"
                      />
                      <rect
                        x={AREA_SUR_ILUSIONA_BOUNDS.x - AREA_SUR_ILUSIONA_BOUNDS.w / 2}
                        y={AREA_SUR_ILUSIONA_BOUNDS.z - AREA_SUR_ILUSIONA_BOUNDS.d / 2}
                        width={AREA_SUR_ILUSIONA_BOUNDS.w}
                        height={AREA_SUR_ILUSIONA_BOUNDS.d}
                        fill="#312e81"
                        fillOpacity="0.55"
                        stroke="#6366f1"
                        strokeWidth="0.6"
                      />
                      <rect
                        x={AREA_SUR_TERRACE_BOUNDS.x - AREA_SUR_TERRACE_BOUNDS.w / 2}
                        y={AREA_SUR_TERRACE_BOUNDS.z - AREA_SUR_TERRACE_BOUNDS.d / 2}
                        width={AREA_SUR_TERRACE_BOUNDS.w}
                        height={AREA_SUR_TERRACE_BOUNDS.d}
                        fill="#0c4a6e"
                        fillOpacity="0.48"
                        stroke="#38bdf8"
                        strokeWidth="0.6"
                      />
                    </>
                  )}
                  {dirFloor > 0 && (
                    <rect
                      x={-ATRIUM_HALF_W}
                      y={-ATRIUM_HALF_D}
                      width={ATRIUM_HALF_W * 2}
                      height={ATRIUM_HALF_D * 2}
                      fill="#0f172a"
                      stroke="#64748b"
                      strokeDasharray="2 2"
                      strokeWidth="0.8"
                    />
                  )}
                  {dirFloor === 1 && (
                    <rect
                      x={-ATRIUM_HALF_W}
                      y={-F1_BRIDGE_HALF_D}
                      width={ATRIUM_HALF_W * 2}
                      height={F1_BRIDGE_HALF_D * 2}
                      fill="#334155"
                      stroke="#f59e0b"
                      strokeWidth="0.5"
                    />
                  )}
                  {directoryPoints
                    .filter((p) => p.floor === dirFloor)
                    .map((pt) => (
                      <g key={pt.id} className="cursor-pointer" onClick={() => selectDirectoryPoint(pt, false)}>
                        <circle cx={pt.x} cy={pt.z} r={2.3} fill={pt.color} stroke="#ffffff" strokeWidth="0.45" />
                      </g>
                    ))}
                  {[...remotePlayersRef.current.values()]
                    .filter((rp) => rp.floor === dirFloor)
                    .map((rp) => (
                      <g key={rp.uid}>
                        <circle cx={rp.x} cy={rp.z} r={2.2} fill={rp.shirtColor || '#38bdf8'} stroke="#ffffff" strokeWidth="0.6" />
                      </g>
                    ))}
                  {hud.floor === dirFloor && (
                    <circle cx={hud.x} cy={hud.z} r={2.6} fill="#ef4444" stroke="#fde047" strokeWidth="0.8" />
                  )}
                </svg>
              </div>
              {/* Destination List */}
              <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                {filteredDir.map((pt) => (
                  <div key={pt.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-800 border border-white/10 px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{pt.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">{pt.subtitle}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        title="Marcar ruta"
                        onClick={() => selectDirectoryPoint(pt, false)}
                        className="rounded bg-amber-500/20 border border-amber-400/50 p-1.5 text-amber-300"
                      >
                        <Navigation className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => selectDirectoryPoint(pt, true)}
                        className="rounded bg-amber-500 px-2 py-1 text-[10px] font-black text-slate-950"
                      >
                        Ir
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MALL BAG / INVENTORY DRAWER ==================== */}
      {overlay.kind === 'bag' && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/75 flex items-center justify-center p-3">
          <div className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-2xl bg-slate-900 border border-sky-500/40 overflow-hidden shadow-2xl">
            <div className="bg-slate-800 p-4 flex items-center justify-between border-b border-white/10">
              <div className="text-base font-black flex items-center gap-2"><ShoppingBag className="w-4 h-4 text-sky-400" /> Mi Bolsa en Área Sur</div>
              <button onClick={() => setOverlay({ kind: 'none' })} className="rounded-lg bg-slate-700 p-1.5"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-slate-800 p-2"><div className="text-[10px] text-slate-400">Récord Bolos</div><div className="text-sm font-black text-cyan-300">{mallState.bowlingBestScore}</div></div>
                <div className="rounded-lg bg-slate-800 p-2"><div className="text-[10px] text-slate-400">Comidas</div><div className="text-sm font-black text-amber-300">{mallState.mealsConsumed}</div></div>
                <div className="rounded-lg bg-slate-800 p-2"><div className="text-[10px] text-slate-400">Entradas Cine</div><div className="text-sm font-black text-rose-300">{mallState.cinemaTickets.length}</div></div>
              </div>
              {mallState.inventory.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-4">Aún no has comprado ningún artículo en Área Sur.</div>
              ) : (
                <div className="space-y-1.5">
                  {mallState.inventory.map((entry) => (
                    <div key={`${entry.storeId}-${entry.itemId}`} className="flex items-center justify-between rounded-lg bg-slate-800 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span style={{ backgroundColor: entry.color }} className="w-4 h-4 rounded border border-white/20" />
                        <div>
                          <div className="font-bold">{entry.name} ×{entry.qty}</div>
                          <div className="text-[10px] text-slate-400">{entry.storeName}</div>
                        </div>
                      </div>
                      <span className="font-bold text-emerald-400">{entry.price * entry.qty} GZC</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SCHEDULE SELECTOR ==================== */}
      {overlay.kind === 'schedule' && (
        <div className="pointer-events-auto absolute inset-0 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl bg-slate-900 border border-amber-500/40 p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-black text-amber-300">Horario · {hud.schedule.timeLabel}</span>
              <button onClick={() => setOverlay({ kind: 'none' })}><X className="w-4 h-4" /></button>
            </div>
            <div className="text-xs text-slate-300 mb-3">{hud.schedule.label}</div>
            <div className="space-y-1.5">
              {[
                { label: 'Hora real', hour: null },
                { label: 'Mañana comercial (12:00)', hour: 12 },
                { label: 'Tarde dorada (18:00)', hour: 18 },
                { label: 'Noche de ocio (23:00)', hour: 23 },
                { label: 'Cerrado madrugada (03:00)', hour: 3 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  onClick={() => {
                    setOverrideHour(opt.hour);
                    engineRef.current?.setOverrideHour(opt.hour);
                    setOverlay({ kind: 'none' });
                  }}
                  className={`w-full rounded-lg px-3 py-2 text-left text-xs font-bold ${overrideHour === opt.hour ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
