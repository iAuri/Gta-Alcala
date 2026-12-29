import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpToLine,
  Check,
  Coins,
  Gem,
  LogOut,
  Pickaxe,
  RefreshCw,
  ShoppingBag,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  MINE_DAILY_SELL_CAP,
  MINE_ORES_BY_TYPE,
  MINE_PICKAXES,
  MINE_PICKAXES_BY_SLUG,
  MINE_SELLABLE_ORES,
  getOreInventoryTotalCount,
  getOreInventoryTotalValue,
  type MineOreType,
  type MinePickaxeSlug,
} from '../shared/mine.ts';
import type {
  BootstrapResponse,
  MinePlayerStateInfo,
  MineRemotePlayer,
  MineStateResponse,
  MineWeeklyRankingResponse,
} from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import {
  MineCave3D,
  type MineCave3DHandle,
  type MineNearStation,
  type MineTargetInfo,
} from './MineCave3D.tsx';

export interface MineCaveModalProps {
  open: boolean;
  onClose: () => void;
  onApplyState?: (state: BootstrapResponse) => void;
  onNotify?: (text: string) => void;
  onSendWs?: (payload: Record<string, unknown>) => void;
  onSubscribeMine?: (cb: (msg: Record<string, unknown>) => void) => () => void;
}

type SubPanel = 'none' | 'shop' | 'sell' | 'ranking';

function formatCountdown(iso: string): string {
  const diffMs = Math.max(0, new Date(iso).getTime() - Date.now());
  const totalMin = Math.floor(diffMs / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

function formatWeeklyCountdown(iso: string): string {
  const diffMs = Math.max(0, new Date(iso).getTime() - Date.now());
  const totalMin = Math.floor(diffMs / 60000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}d ${h}h`;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

export const MineCaveModal: React.FC<MineCaveModalProps> = ({
  open,
  onClose,
  onApplyState,
  onNotify,
  onSendWs,
  onSubscribeMine,
}) => {
  const engineRef = useRef<MineCave3DHandle | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dayKey, setDayKey] = useState<string>('');
  const [nextResetIso, setNextResetIso] = useState<string>('');
  const [initialMinedCoords, setInitialMinedCoords] = useState<[number, number, number][]>([]);
  const [playerState, setPlayerState] = useState<MinePlayerStateInfo>({
    equippedPickaxe: 'madera',
    ownedPickaxes: ['madera'],
    pickaxeUses: { madera: 18 },
    ores: {},
    totalBlocksMined: 0,
  });
  const [balance, setBalance] = useState(0);
  const [soldToday, setSoldToday] = useState(0);
  const [dailyCap, setDailyCap] = useState(MINE_DAILY_SELL_CAP);
  const [remainingCap, setRemainingCap] = useState(MINE_DAILY_SELL_CAP);
  const [activeMinersCount, setActiveMinersCount] = useState(1);
  const oreTotalValue = useMemo(
    () => getOreInventoryTotalValue(playerState.ores),
    [playerState.ores],
  );
  const isCapDone = remainingCap <= 0;
  const capReadyToSell = !isCapDone && oreTotalValue >= remainingCap;
  const isPracticeMode = isCapDone || capReadyToSell;

  const [target, setTarget] = useState<MineTargetInfo | null>(null);
  const [nearStation, setNearStation] = useState<MineNearStation>(null);
  const [depth, setDepth] = useState(0);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [subPanel, setSubPanel] = useState<SubPanel>('none');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [weeklyRanking, setWeeklyRanking] = useState<MineWeeklyRankingResponse | null>(null);
  const [rankingLoading, setRankingLoading] = useState(false);

  const remoteMapRef = useRef<Map<string, MineRemotePlayer>>(new Map());
  const touchLookRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const mineTouchRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const touchJoyRef = useRef<{
    id: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ active: boolean; ox: number; oy: number; kx: number; ky: number }>({
    active: false,
    ox: 0,
    oy: 0,
    kx: 0,
    ky: 0,
  });

  const bannerTimerRef = useRef<number | null>(null);
  const flashBanner = useCallback((text: string) => {
    setBanner(text);
    if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), 2600);
  }, []);

  useEffect(() => {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
    setIsTouchDevice(Boolean(coarse));
  }, []);

  const loadMineState = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await authFetch('/api/mine/state', { method: 'GET' });
      const data = (await res.json()) as MineStateResponse & { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'No se pudo entrar en la mina.');

      setDayKey(data.dayKey);
      setNextResetIso(data.nextResetIso);
      setInitialMinedCoords(data.minedCoords ?? []);
      setPlayerState(data.playerState);
      setBalance(data.balance);
      setSoldToday(data.soldToday);
      setDailyCap(data.dailyCap);
      setRemainingCap(data.practice ? 0 : data.remainingCap);
      if (data.weeklyRanking) {
        setWeeklyRanking(data.weeklyRanking);
      }

      remoteMapRef.current.clear();
      for (const p of data.activeMiners ?? []) {
        remoteMapRef.current.set(p.uid, p);
      }
      setActiveMinersCount(1 + remoteMapRef.current.size);

      onSendWs?.({
        type: 'mine:enter',
        pickaxeSlug: data.playerState.equippedPickaxe,
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Error cargando la mina.');
    } finally {
      setLoading(false);
    }
  }, [onSendWs]);

  useEffect(() => {
    if (!open) return;
    setSubPanel('none');
    void loadMineState();
    return () => {
      onSendWs?.({ type: 'mine:leave' });
    };
  }, [open, loadMineState, onSendWs]);

  // Clear stuck mobile touch controls whenever a subpanel opens or modal unmounts
  useEffect(() => {
    if (subPanel !== 'none' || !open) {
      touchJoyRef.current = null;
      touchLookRef.current = null;
      mineTouchRef.current = null;
      setJoyKnob({ active: false, ox: 0, oy: 0, kx: 0, ky: 0 });
      engineRef.current?.setTouchMove(0, 0);
      engineRef.current?.setTouchMining(false);
    }
  }, [subPanel, open]);

  // Sync initial remote miners after engine mounts
  useEffect(() => {
    if (!loading && open) {
      engineRef.current?.syncRemotePlayers([...remoteMapRef.current.values()]);
    }
  }, [loading, open, dayKey]);

  // Keep the 3D entrance leaderboard texture synchronized with live ranking data
  useEffect(() => {
    if (!loading && open && weeklyRanking) {
      engineRef.current?.updateRankingBoard(weeklyRanking.entries);
    }
  }, [loading, open, weeklyRanking]);

  const loadWeeklyRanking = useCallback(async () => {
    setRankingLoading(true);
    try {
      const res = await authFetch('/api/mine/ranking', { method: 'GET' });
      if (!res.ok) return;
      const data = (await res.json()) as MineWeeklyRankingResponse;
      setWeeklyRanking(data);
    } catch {
      // keep existing cached ranking silently
    } finally {
      setRankingLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && subPanel === 'ranking') {
      void loadWeeklyRanking();
    }
  }, [open, subPanel, loadWeeklyRanking]);

  // Subscribe to real-time WebSocket mine events
  useEffect(() => {
    if (!open || !onSubscribeMine) return;
    return onSubscribeMine((msg) => {
      const t = msg.type;
      if (t === 'mine:presence_init' && Array.isArray(msg.players)) {
        remoteMapRef.current.clear();
        for (const p of msg.players as MineRemotePlayer[]) {
          remoteMapRef.current.set(p.uid, p);
        }
        setActiveMinersCount(1 + remoteMapRef.current.size);
        engineRef.current?.syncRemotePlayers([...remoteMapRef.current.values()]);
      } else if (t === 'mine:player_joined' && msg.player) {
        const p = msg.player as MineRemotePlayer;
        remoteMapRef.current.set(p.uid, p);
        setActiveMinersCount(1 + remoteMapRef.current.size);
        engineRef.current?.upsertRemotePlayer(p);
        flashBanner(`${p.nickname} ha bajado a la mina`);
      } else if (t === 'mine:player_moved' && msg.player) {
        const p = msg.player as MineRemotePlayer;
        remoteMapRef.current.set(p.uid, p);
        engineRef.current?.upsertRemotePlayer(p);
      } else if (t === 'mine:player_left' && typeof msg.uid === 'string') {
        remoteMapRef.current.delete(msg.uid);
        setActiveMinersCount(1 + remoteMapRef.current.size);
        engineRef.current?.removeRemotePlayer(msg.uid);
      } else if (t === 'mine:player_swing' && typeof msg.uid === 'string') {
        engineRef.current?.triggerRemoteSwing(msg.uid);
      } else if (
        t === 'mine:block_broken' &&
        typeof msg.x === 'number' &&
        typeof msg.y === 'number' &&
        typeof msg.z === 'number'
      ) {
        if (typeof msg.dayKey === 'string' && dayKey && msg.dayKey !== dayKey) {
          void loadMineState();
          return;
        }
        engineRef.current?.applyRemoteBlockBroken(
          msg.x,
          msg.y,
          msg.z,
          typeof msg.oreType === 'string' ? msg.oreType : undefined,
        );
      }
    });
  }, [open, onSubscribeMine, dayKey, loadMineState, flashBanner]);

  // Keyboard shortcuts for safe-zone stations & exit
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyT') {
        e.preventDefault();
        engineRef.current?.exitPointerLock();
        setSubPanel((cur) => (cur === 'shop' ? 'none' : 'shop'));
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        engineRef.current?.exitPointerLock();
        setSubPanel((cur) => (cur === 'sell' ? 'none' : 'sell'));
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        engineRef.current?.exitPointerLock();
        setSubPanel((cur) => (cur === 'ranking' ? 'none' : 'ranking'));
      } else if (e.code === 'KeyR') {
        engineRef.current?.teleportToSpawn();
        flashBanner('Regresaste a la entrada segura');
      } else if (e.code === 'KeyE') {
        if (subPanel !== 'none') return;
        if (nearStation === 'exit') {
          engineRef.current?.exitPointerLock();
          onClose();
        } else if (nearStation === 'shop') {
          engineRef.current?.exitPointerLock();
          setSubPanel('shop');
        } else if (nearStation === 'sell') {
          engineRef.current?.exitPointerLock();
          setSubPanel('sell');
        } else if (nearStation === 'ranking') {
          engineRef.current?.exitPointerLock();
          setSubPanel('ranking');
        }
      } else if (e.code === 'Escape' && subPanel !== 'none') {
        setSubPanel('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, nearStation, subPanel, onClose, flashBanner]);

  const handleAttemptBreak = useCallback(
    async (x: number, y: number, z: number, blockType: MineOreType) => {
      try {
        const res = await authFetch('/api/mine/break', {
          method: 'POST',
          body: JSON.stringify({ x, y, z }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          practice?: boolean;
          alreadyMined?: boolean;
          error?: string;
          oreType?: MineOreType;
          oreValueGzc?: number;
          soldToday?: number;
          dailyCap?: number;
          remainingCap?: number;
          brokePickaxe?: string | null;
          replacedWood?: boolean;
          playerState?: MinePlayerStateInfo;
          dayKey?: string;
        };

        if (res.status === 409 && data.alreadyMined) {
          if (data.playerState) setPlayerState(data.playerState);
          flashBanner('¡Otro minero picó ese bloque antes!');
          return;
        }
        if (!res.ok) {
          engineRef.current?.restoreBlock(x, y, z);
          if (data.error) flashBanner(data.error);
          return;
        }
        if (typeof data.soldToday === 'number') setSoldToday(data.soldToday);
        if (typeof data.dailyCap === 'number') setDailyCap(data.dailyCap);
        if (typeof data.remainingCap === 'number') setRemainingCap(data.remainingCap);
        if (data.playerState) {
          setPlayerState(data.playerState);
        }
        if (data.practice) {
          engineRef.current?.restoreBlock(x, y, z);
          if (typeof data.remainingCap === 'number') setRemainingCap(data.remainingCap);
          flashBanner(
            (data.remainingCap ?? remainingCap) > 0
              ? `Ya tienes minerales suficientes para llegar a ${dailyCap.toLocaleString('es-ES')} GZC · Véndelos antes de seguir picando`
              : `Cupo diario completado (${dailyCap.toLocaleString('es-ES')} GZC) · No se puede picar más hasta las 10:00 h`,
          );
          return;
        }
        if (data.dayKey && dayKey && data.dayKey !== dayKey) {
          flashBanner('¡La cueva se ha reiniciado (10:00 h)! Cargando nueva mina...');
          void loadMineState();
          return;
        }
        const def = MINE_ORES_BY_TYPE.get(blockType);
        const oreText = def && def.valueGzc > 0 ? `+1 ${def.shortName} (${def.valueGzc} GZC)` : '';
        if (data.brokePickaxe) {
          sfx.lose();
          flashBanner(
            oreText
              ? `${oreText} · ¡Se rompió tu ${data.brokePickaxe}!`
              : `¡Se rompió tu ${data.brokePickaxe}! Cambiado al siguiente pico`,
          );
        } else if (data.replacedWood) {
          flashBanner(
            oreText
              ? `${oreText} · Pico de Madera renovado gratis`
              : '¡Tu Pico de Madera se desgastó! Sacaste uno nuevo gratis',
          );
        } else if (oreText) {
          flashBanner(oreText);
        }
      } catch {
        engineRef.current?.restoreBlock(x, y, z);
        flashBanner('Sin conexión con la mina. Reintentando...');
      }
    },
    [dayKey, flashBanner, loadMineState],
  );

  const handlePracticeBreak = useCallback(
    (_x: number, _y: number, _z: number, _blockType: MineOreType) => {
      flashBanner(
        capReadyToSell
          ? `Ya tienes minerales suficientes para llegar a ${dailyCap.toLocaleString('es-ES')} GZC · Pulsa [V] para vender`
          : `Cupo diario completado (${dailyCap.toLocaleString('es-ES')} GZC) · Vuelve mañana a las 10:00 h`,
      );
    },
    [capReadyToSell, dailyCap, flashBanner],
  );

  const handleBuyOrEquipPickaxe = useCallback(
    async (slug: MinePickaxeSlug, isOwned: boolean) => {
      setBusyKey(`pick-${slug}`);
      try {
        const url = isOwned ? '/api/mine/pickaxe/equip' : '/api/mine/pickaxe/buy';
        const res = await authFetch(url, {
          method: 'POST',
          body: JSON.stringify({ slug }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          balance?: number;
          playerState?: MinePlayerStateInfo;
          state?: BootstrapResponse;
        };
        if (!res.ok) {
          flashBanner(data.error ?? 'No se pudo completar la operación.');
          return;
        }
        if (data.playerState) setPlayerState(data.playerState);
        if (typeof data.balance === 'number') setBalance(data.balance);
        if (data.state) onApplyState?.(data.state);
        sfx.buy();
        const def = MINE_PICKAXES_BY_SLUG.get(slug);
        flashBanner(isOwned ? `Equipado: ${def?.name}` : `¡Comprado y equipado: ${def?.name}!`);
      } catch {
        flashBanner('Error conectando con la tienda.');
      } finally {
        setBusyKey(null);
      }
    },
    [onApplyState, flashBanner],
  );

  const handleSellOres = useCallback(async () => {
    setBusyKey('sell-ores');
    try {
      const res = await authFetch('/api/mine/sell', { method: 'POST', body: JSON.stringify({}) });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        earned?: number;
        soldCount?: number;
        balance?: number;
        soldToday?: number;
        remainingCap?: number;
        playerState?: MinePlayerStateInfo;
        hitCap?: boolean;
        state?: BootstrapResponse;
        weeklyRanking?: MineWeeklyRankingResponse;
      };
      if (!res.ok) {
        flashBanner(data.error ?? 'No se pudo vender los minerales.');
        return;
      }
      if (data.playerState) setPlayerState(data.playerState);
      if (typeof data.balance === 'number') setBalance(data.balance);
      if (typeof data.soldToday === 'number') setSoldToday(data.soldToday);
      if (typeof data.remainingCap === 'number') setRemainingCap(data.remainingCap);
      if (data.weeklyRanking) setWeeklyRanking(data.weeklyRanking);
      if (data.state) onApplyState?.(data.state);
      sfx.coin();
      const msg = `Vendiste ${data.soldCount ?? 0} minerales por +${(data.earned ?? 0).toLocaleString('es-ES')} GZC`;
      flashBanner(data.hitCap ? `${msg} · Límite diario alcanzado: Modo práctica activado` : msg);
      onNotify?.(data.hitCap ? `${msg}. Modo práctica activado hasta las 10:00.` : msg);
    } catch {
      flashBanner('Error vendiendo minerales.');
    } finally {
      setBusyKey(null);
    }
  }, [onApplyState, onNotify, flashBanner]);

  const equippedDef =
    MINE_PICKAXES_BY_SLUG.get(playerState.equippedPickaxe as MinePickaxeSlug) ?? MINE_PICKAXES[0];
  const equippedUses =
    playerState.pickaxeUses?.[equippedDef.slug] ?? equippedDef.maxUses;
  const equippedPct = Math.max(
    0,
    Math.min(100, Math.round((equippedUses / Math.max(1, equippedDef.maxUses)) * 100)),
  );
  const equippedLow = equippedPct <= 20;

  const oreTotalCount = useMemo(
    () => getOreInventoryTotalCount(playerState.ores),
    [playerState.ores],
  );

  const targetLabel = useMemo(() => {
    if (!target) return null;
    if (target.blockType === 'bedrock') return { name: 'Piedra madre (límite)', sub: 'Indestructible', warn: true };
    if (target.blockType === 'safe_stone') return { name: 'Zona segura', sub: 'Protegida', warn: false };
    const def = MINE_ORES_BY_TYPE.get(target.blockType as MineOreType);
    if (!def) return null;
    if (!target.canHarvest && target.requiredPickaxeName) {
      return {
        name: def.name,
        sub: `Requiere ${target.requiredPickaxeName}`,
        warn: true,
      };
    }
    return {
      name: def.name,
      sub: def.valueGzc > 0 ? `${def.valueGzc} GZC · ${def.rarityLabel}` : def.rarityLabel,
      warn: false,
    };
  }, [target]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#0b0d12] text-white overflow-hidden select-none">
      {/* Isolated Fullscreen 3D Cave Canvas */}
      {loading ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0f1116]">
          <Pickaxe className="h-9 w-9 text-amber-400" />
          <div className="font-display text-lg font-bold text-white">Descendiendo a la Mina de la Sierra...</div>
          <div className="text-xs text-slate-400">Cargando cueva compartida del día</div>
        </div>
      ) : loadError ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#0f1116] p-6 text-center">
          <div className="font-display text-xl font-bold text-rose-300">{loadError}</div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void loadMineState()}
              className="h-10 px-4 rounded-xl bg-amber-500 text-[#18120B] font-bold text-sm"
            >
              Reintentar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl bg-white/10 text-white font-semibold text-sm"
            >
              Volver al mapa
            </button>
          </div>
        </div>
      ) : (
        <MineCave3D
          ref={engineRef}
          dayKey={dayKey}
          initialMinedCoords={initialMinedCoords}
          equippedPickaxe={playerState.equippedPickaxe}
          uiLocked={subPanel !== 'none'}
          practiceMode={isPracticeMode}
          weeklyRanking={weeklyRanking?.entries}
          onAttemptBreak={(x, y, z, bt) => void handleAttemptBreak(x, y, z, bt)}
          onPracticeBreak={handlePracticeBreak}
          onTargetChange={setTarget}
          onNearStationChange={setNearStation}
          onDepthChange={setDepth}
          onPointerLockChange={setPointerLocked}
          onMoveSync={(x, y, z, yaw, pitch) => {
            onSendWs?.({
              type: 'mine:move',
              x,
              y,
              z,
              yaw,
              pitch,
              pickaxeSlug: playerState.equippedPickaxe,
            });
          }}
          onSwingSync={() => {
            onSendWs?.({ type: 'mine:swing' });
          }}
        />
      )}

      {/* Touch input overlays (active only on touch devices and when no sub-panel is open) */}
      {!loading && !loadError && subPanel === 'none' && isTouchDevice && (
        <>
          {/* Left dynamic floating thumbstick zone */}
          <div
            className="absolute bottom-24 left-0 w-[44vw] h-[42vh] z-10 touch-none"
            onTouchStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (touchJoyRef.current) return;
              const t = e.changedTouches[0];
              if (!t) return;
              touchJoyRef.current = { id: t.identifier, originX: t.clientX, originY: t.clientY };
              setJoyKnob({ active: true, ox: t.clientX, oy: t.clientY, kx: 0, ky: 0 });
            }}
            onTouchMove={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const j = touchJoyRef.current;
              if (!j) return;
              const t = Array.from(e.changedTouches).find((x) => x.identifier === j.id);
              if (!t) return;
              const maxR = 46;
              let dx = t.clientX - j.originX;
              let dy = t.clientY - j.originY;
              const dist = Math.hypot(dx, dy);
              // Dynamic follow center if finger drifts beyond joystick radius
              if (dist > maxR) {
                const pull = (dist - maxR) / dist;
                j.originX += dx * pull * 0.65;
                j.originY += dy * pull * 0.65;
                dx = t.clientX - j.originX;
                dy = t.clientY - j.originY;
              }
              const newDist = Math.hypot(dx, dy);
              const clamped = newDist > maxR ? maxR / newDist : 1;
              const cx = dx * clamped;
              const cy = dy * clamped;
              setJoyKnob({ active: true, ox: j.originX, oy: j.originY, kx: cx, ky: cy });
              engineRef.current?.setTouchMove(cx / maxR, cy / maxR);
            }}
            onTouchEnd={(e) => {
              const j = touchJoyRef.current;
              if (!j || Array.from(e.changedTouches).some((x) => x.identifier === j.id)) {
                touchJoyRef.current = null;
                setJoyKnob((p) => ({ ...p, active: false, kx: 0, ky: 0 }));
                engineRef.current?.setTouchMove(0, 0);
              }
            }}
            onTouchCancel={(e) => {
              const j = touchJoyRef.current;
              if (!j || Array.from(e.changedTouches).some((x) => x.identifier === j.id)) {
                touchJoyRef.current = null;
                setJoyKnob((p) => ({ ...p, active: false, kx: 0, ky: 0 }));
                engineRef.current?.setTouchMove(0, 0);
              }
            }}
          >
            {joyKnob.active ? (
              <div
                className="pointer-events-none fixed w-24 h-24 rounded-full border border-white/30 bg-white/[0.08] -translate-x-1/2 -translate-y-1/2"
                style={{ left: joyKnob.ox, top: joyKnob.oy }}
              >
                <div
                  className="absolute left-1/2 top-1/2 w-10 h-10 rounded-full bg-white/45 -translate-x-1/2 -translate-y-1/2"
                  style={{ transform: `translate(calc(-50% + ${joyKnob.kx}px), calc(-50% + ${joyKnob.ky}px))` }}
                />
              </div>
            ) : (
              <div className="pointer-events-none absolute bottom-6 left-6 w-20 h-20 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center">
                <div className="w-8 h-8 rounded-full bg-white/15" />
              </div>
            )}
          </div>

          {/* Right swipe-to-look zone */}
          <div
            className="absolute inset-y-16 right-0 w-[56vw] z-10 touch-none"
            onTouchStart={(e) => {
              if (touchLookRef.current) return;
              const t = e.changedTouches[0];
              if (!t) return;
              touchLookRef.current = { id: t.identifier, lastX: t.clientX, lastY: t.clientY };
            }}
            onTouchMove={(e) => {
              const lr = touchLookRef.current;
              if (!lr) return;
              const t = Array.from(e.changedTouches).find((x) => x.identifier === lr.id);
              if (!t) return;
              engineRef.current?.addTouchLook(t.clientX - lr.lastX, t.clientY - lr.lastY);
              lr.lastX = t.clientX;
              lr.lastY = t.clientY;
            }}
            onTouchEnd={(e) => {
              const lr = touchLookRef.current;
              if (!lr || Array.from(e.changedTouches).some((x) => x.identifier === lr.id)) {
                touchLookRef.current = null;
              }
            }}
            onTouchCancel={(e) => {
              const lr = touchLookRef.current;
              if (!lr || Array.from(e.changedTouches).some((x) => x.identifier === lr.id)) {
                touchLookRef.current = null;
              }
            }}
          />

          {/* Tactile Mobile Mine / Jump Buttons */}
          <div className="absolute bottom-24 right-4 z-20 flex flex-col gap-2.5">
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const t = e.changedTouches[0];
                if (t) {
                  mineTouchRef.current = { id: t.identifier, lastX: t.clientX, lastY: t.clientY };
                }
                engineRef.current?.setTouchMining(true);
              }}
              onTouchMove={(e) => {
                e.stopPropagation();
                const mr = mineTouchRef.current;
                if (!mr) return;
                const t = Array.from(e.changedTouches).find((x) => x.identifier === mr.id);
                if (!t) return;
                engineRef.current?.addTouchLook(t.clientX - mr.lastX, t.clientY - mr.lastY);
                mr.lastX = t.clientX;
                mr.lastY = t.clientY;
              }}
              onTouchEnd={(e) => {
                const mr = mineTouchRef.current;
                if (!mr || Array.from(e.changedTouches).some((x) => x.identifier === mr.id)) {
                  mineTouchRef.current = null;
                  engineRef.current?.setTouchMining(false);
                }
              }}
              onTouchCancel={(e) => {
                const mr = mineTouchRef.current;
                if (!mr || Array.from(e.changedTouches).some((x) => x.identifier === mr.id)) {
                  mineTouchRef.current = null;
                  engineRef.current?.setTouchMining(false);
                }
              }}
              className="w-16 h-16 rounded-2xl bg-amber-500/85 border-2 border-amber-200/80 text-[#18120B] font-extrabold text-[11px] flex flex-col items-center justify-center gap-0.5 active:scale-95 shadow-lg touch-none"
            >
              <Pickaxe className="h-5 w-5" />
              PICAR
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.preventDefault();
                e.stopPropagation();
                engineRef.current?.triggerJump();
              }}
              className="w-16 h-12 rounded-2xl bg-[#11151e]/85 border border-white/25 text-white font-bold text-[11px] flex items-center justify-center active:scale-95 shadow-lg touch-none"
            >
              SALTAR
            </button>
          </div>
        </>
      )}

      {/* Top Solid Compact HUD Bar */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-20 flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3.5">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl bg-[#0e1218]/92 border border-white/15 px-3 py-1.5 text-xs">
          <Pickaxe className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="font-display font-bold text-white">Mina de la Sierra</span>
          <span className="text-slate-500">|</span>
          <span className="font-mono-num text-cyan-300 font-semibold">-{depth}m</span>
          <span className="hidden sm:inline text-slate-500">|</span>
          <span className="hidden sm:inline-flex items-center gap-1 text-emerald-300 font-semibold">
            <Users className="h-3.5 w-3.5" />
            {activeMinersCount}
          </span>
          <span className="hidden md:inline text-slate-500">|</span>
          <span className="hidden md:inline font-mono-num text-amber-300 font-semibold">
            Tope hoy: {soldToday.toLocaleString('es-ES')} / {dailyCap.toLocaleString('es-ES')} GZC
          </span>
          {isPracticeMode && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
              <AlertTriangle className="h-3 w-3 text-amber-300" />
              {capReadyToSell ? 'VENDE (CUPO LISTO)' : 'CUPO LLENO'}
            </span>
          )}
          {nextResetIso && (
            <span className="hidden lg:inline text-[11px] text-slate-400">
              Reinicio 10:00 ({formatCountdown(nextResetIso)})
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              engineRef.current?.teleportToSpawn();
              flashBanner('Has vuelto a la entrada segura');
            }}
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#0e1218]/92 hover:bg-[#1b2230] border border-white/15 text-xs font-semibold text-sky-200 flex items-center gap-1.5"
            title="Subir a la entrada segura [R]"
          >
            <ArrowUpToLine className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Entrada</span>
          </button>
          <button
            type="button"
            onClick={() => {
              engineRef.current?.exitPointerLock();
              setSubPanel('ranking');
            }}
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#0e1218]/92 hover:bg-[#1b2230] border border-yellow-400/35 text-xs font-bold text-yellow-300 flex items-center gap-1.5"
            title="Ranking semanal de la mina [K]"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ranking</span>
          </button>
          <button
            type="button"
            onClick={() => {
              engineRef.current?.exitPointerLock();
              setSubPanel('shop');
            }}
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#0e1218]/92 hover:bg-[#1b2230] border border-amber-400/35 text-xs font-bold text-amber-300 flex items-center gap-1.5"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Picos</span>
          </button>
          <button
            type="button"
            onClick={() => {
              engineRef.current?.exitPointerLock();
              setSubPanel('sell');
            }}
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-emerald-600/95 hover:bg-emerald-500 border border-emerald-300/35 text-xs font-bold text-white flex items-center gap-1.5"
          >
            <Coins className="h-3.5 w-3.5" />
            <span>Vender ({oreTotalValue.toLocaleString('es-ES')})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              engineRef.current?.exitPointerLock();
              onClose();
            }}
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-rose-600/90 hover:bg-rose-500 border border-rose-300/30 text-xs font-bold text-white flex items-center gap-1.5"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </div>

      {/* Minecraft Crosshair & Targeted Block Info */}
      {!loading && !loadError && subPanel === 'none' && (
        <div className="pointer-events-none fixed inset-0 flex flex-col items-center justify-center z-10">
          <div className="relative w-5 h-5">
            <div className="absolute left-1/2 top-0 -translate-x-1/2 w-[2px] h-5 bg-white/90" />
            <div className="absolute top-1/2 left-0 -translate-y-1/2 h-[2px] w-5 bg-white/90" />
          </div>
          {targetLabel && (
            <div className="mt-4 rounded-lg bg-[#0d1016]/88 border border-white/15 px-2.5 py-1 text-center min-w-[140px]">
              <div className="text-[11px] font-bold text-white leading-tight">{targetLabel.name}</div>
              <div className={`text-[10px] leading-tight ${targetLabel.warn ? 'text-rose-300 font-semibold' : 'text-amber-300'}`}>
                {targetLabel.sub}
              </div>
              {target && target.progress > 0.02 && (
                <div className="mt-1 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.round(target.progress * 100)}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Nearby Station Quick Prompt */}
      {!loading && !loadError && subPanel === 'none' && nearStation && (
        <div className="pointer-events-auto absolute top-16 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => {
              engineRef.current?.exitPointerLock();
              if (nearStation === 'exit') onClose();
              else if (nearStation === 'shop') setSubPanel('shop');
              else if (nearStation === 'sell') setSubPanel('sell');
              else if (nearStation === 'ranking') setSubPanel('ranking');
            }}
            className="rounded-xl bg-[#0e1218]/95 border border-amber-400/50 px-4 py-2 text-xs font-bold text-amber-200 shadow-lg hover:bg-[#1a202c]"
          >
            {nearStation === 'exit'
              ? '[E] Salir a Alcalá de los Gazules'
              : nearStation === 'shop'
                ? '[E] Abrir Tienda de Picos'
                : nearStation === 'ranking'
                  ? '[E] Ver Ranking Semanal de la Mina'
                  : '[E] Vender tus minerales'}
          </button>
        </div>
      )}

      {/* Transient Event Banner */}
      {banner && (
        <div className="pointer-events-none absolute top-28 left-1/2 -translate-x-1/2 z-30 rounded-xl bg-[#0c1017]/95 border border-amber-400/40 px-4 py-1.5 text-xs font-bold text-amber-200 shadow-xl">
          {banner}
        </div>
      )}

      {/* Bottom Minecraft-style Hotbar (Pickaxe + Mined Ores) */}
      {!loading && !loadError && (
        <div className="pointer-events-none absolute bottom-2.5 inset-x-0 z-20 flex flex-col items-center gap-1.5 px-2">
          {!isTouchDevice && !pointerLocked && subPanel === 'none' && (
            <div className="rounded-lg bg-[#0d1118]/85 border border-white/10 px-3 py-1 text-[11px] text-slate-300">
              Haz clic para mirar · WASD mover · Espacio saltar · Mantén clic para picar · T tienda · V vender · K ranking
            </div>
          )}
          <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto max-w-full rounded-2xl bg-[#0e1218]/92 border border-white/15 px-2.5 py-2 shadow-2xl">
            <button
              type="button"
              onClick={() => {
                engineRef.current?.exitPointerLock();
                setSubPanel('shop');
              }}
              className={`shrink-0 flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left ${
                equippedLow
                  ? 'border-rose-400/70 bg-rose-500/15'
                  : 'border-amber-400/45 bg-amber-500/15'
              }`}
            >
              <Pickaxe className="h-4 w-4 shrink-0" style={{ color: equippedDef.headColor }} />
              <div className="leading-tight min-w-[82px]">
                <div className="text-[11px] font-bold text-white">{equippedDef.name}</div>
                <div
                  className={`text-[10px] font-mono-num ${
                    equippedLow ? 'text-rose-300 font-bold' : 'text-amber-300'
                  }`}
                >
                  Nv.{equippedDef.tier} · {equippedUses}/{equippedDef.maxUses} usos
                </div>
                <div className="mt-0.5 h-1 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full transition-all ${equippedLow ? 'bg-rose-400' : 'bg-emerald-400'}`}
                    style={{ width: `${equippedPct}%` }}
                  />
                </div>
              </div>
            </button>

            <div className="h-7 w-px bg-white/10 shrink-0" />

            {MINE_SELLABLE_ORES.map((ore) => {
              const qty = playerState.ores[ore.type] ?? 0;
              return (
                <div
                  key={ore.type}
                  className={`shrink-0 flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs ${
                    qty > 0
                      ? 'border-white/25 bg-white/10 text-white'
                      : 'border-white/5 bg-white/[0.03] text-slate-500'
                  }`}
                  title={`${ore.name} · ${ore.valueGzc} GZC c/u`}
                >
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-xs shrink-0 border border-black/40"
                    style={{ backgroundColor: ore.veinColor }}
                  />
                  <span className="font-mono-num font-bold text-[11px]">{qty}</span>
                  <span className="hidden md:inline text-[10px]">{ore.shortName}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tienda de Picos Modal */}
      {subPanel === 'shop' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSubPanel('none');
          }}
        >
          <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl border border-amber-400/35 bg-[#14171f] text-white overflow-hidden shadow-2xl">
            <header className="flex items-center justify-between px-5 py-3.5 bg-[#1c202b] border-b border-white/10">
              <div>
                <h3 className="font-display text-lg font-bold flex items-center gap-2">
                  <Pickaxe className="h-5 w-5 text-amber-400" />
                  Forja de la Mina · Tienda de Picos
                </h3>
                <p className="text-xs text-slate-300">
                  Mejora tu pico para picar más rápido y romper menas raras
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-mono-num font-bold text-amber-300">
                  {balance.toLocaleString('es-ES')} GZC
                </span>
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MINE_PICKAXES.map((pick) => {
                const owned = playerState.ownedPickaxes.includes(pick.slug);
                const equipped = playerState.equippedPickaxe === pick.slug;
                const canAfford = balance >= pick.price;
                const busy = busyKey === `pick-${pick.slug}`;
                const usesLeft = owned
                  ? (playerState.pickaxeUses?.[pick.slug] ?? pick.maxUses)
                  : pick.maxUses;
                const usesPct = Math.max(0, Math.min(100, Math.round((usesLeft / Math.max(1, pick.maxUses)) * 100)));
                const isLow = owned && usesPct <= 20;
                return (
                  <div
                    key={pick.slug}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                      equipped
                        ? 'border-amber-400 bg-amber-500/10'
                        : 'border-white/10 bg-[#1a1f29]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Pickaxe className="h-5 w-5" style={{ color: pick.headColor }} />
                          <span className="font-display font-bold text-sm">{pick.name}</span>
                        </div>
                        <span className="text-[10px] font-mono-num font-bold text-cyan-300">
                          Nivel {pick.tier} · x{pick.power.toFixed(1)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-snug">{pick.description}</p>
                      <div className="pt-0.5 space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-mono-num">
                          <span className="text-slate-400">Durabilidad</span>
                          <span className={isLow ? 'text-rose-300 font-bold' : 'text-emerald-300 font-semibold'}>
                            {owned ? `${usesLeft} / ${pick.maxUses} usos` : `${pick.maxUses} usos`}
                          </span>
                        </div>
                        {owned && (
                          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full transition-all ${isLow ? 'bg-rose-400' : 'bg-emerald-400'}`}
                              style={{ width: `${usesPct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={equipped || busy || (!owned && !canAfford)}
                      onClick={() => void handleBuyOrEquipPickaxe(pick.slug, owned)}
                      className={`h-9 w-full rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 cursor-default'
                          : owned
                            ? 'bg-white/10 hover:bg-white/20 text-white'
                            : canAfford
                              ? 'bg-amber-500 hover:bg-amber-400 text-[#18120B]'
                              : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Equipado
                        </>
                      ) : owned ? (
                        'Equipar'
                      ) : (
                        `Comprar · ${pick.price.toLocaleString('es-ES')} GZC`
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Venta de Minerales Modal */}
      {subPanel === 'sell' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSubPanel('none');
          }}
        >
          <div className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-2xl border border-emerald-400/35 bg-[#121917] text-white overflow-hidden shadow-2xl">
            <header className="flex items-center justify-between px-5 py-3.5 bg-[#192420] border-b border-white/10">
              <div>
                <h3 className="font-display text-lg font-bold flex items-center gap-2">
                  <Gem className="h-5 w-5 text-emerald-400" />
                  Venta de Minerales
                </h3>
                <p className="text-xs text-slate-300">
                  Tope diario compartido: {soldToday.toLocaleString('es-ES')} / {dailyCap.toLocaleString('es-ES')} GZC (reinicia 10:00 h)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {MINE_SELLABLE_ORES.map((ore) => {
                const qty = playerState.ores[ore.type] ?? 0;
                const sub = qty * ore.valueGzc;
                return (
                  <div
                    key={ore.type}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      qty > 0
                        ? 'border-emerald-400/25 bg-white/5'
                        : 'border-white/5 bg-white/[0.02] text-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 rounded-sm border border-black/40"
                        style={{ backgroundColor: ore.veinColor }}
                      />
                      <div>
                        <div className="font-bold text-white">{ore.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {ore.valueGzc} GZC / ud · {ore.rarityLabel}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="font-bold">x{qty}</div>
                      {qty > 0 && <div className="text-[10px] text-emerald-300">+{sub.toLocaleString('es-ES')} GZC</div>}
                    </div>
                  </div>
                );
              })}
            </div>

            <footer className="p-4 border-t border-white/10 bg-[#17201d] space-y-2.5">
              {isPracticeMode && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-100">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
                  <span>
                    {capReadyToSell ? (
                      <>
                        <strong>Cupo listo para completar:</strong> ya llevas suficientes minerales para llegar exactamente a <strong>{dailyCap.toLocaleString('es-ES')} GZC</strong>. Véndelos ahora antes de seguir picando.
                      </>
                    ) : (
                      <>
                        <strong>Cupo diario completado ({dailyCap.toLocaleString('es-ES')} GZC):</strong> no puedes picar ni guardar más minerales hasta mañana a las <strong>10:00</strong>.
                      </>
                    )}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Disponible de tu tope diario hoy</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {remainingCap.toLocaleString('es-ES')} GZC
                </span>
              </div>
              <button
                type="button"
                disabled={oreTotalCount === 0 || remainingCap <= 0 || busyKey === 'sell-ores'}
                onClick={() => void handleSellOres()}
                className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-[#052e16] font-extrabold text-sm flex items-center justify-center gap-2 transition"
              >
                <Coins className="h-4 w-4" />
                {busyKey === 'sell-ores'
                  ? 'Vendiendo...'
                  : remainingCap <= 0
                    ? `Cupo diario (${dailyCap.toLocaleString('es-ES')} GZC) completado · Vuelve a las 10:00`
                    : oreTotalCount === 0
                      ? 'Bolsa vacía — ¡pica minerales!'
                      : `Vender minerales (+${Math.min(oreTotalValue, remainingCap).toLocaleString('es-ES')} GZC)`}
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Ranking Semanal de la Mina Modal */}
      {subPanel === 'ranking' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSubPanel('none');
          }}
        >
          <div className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-2xl border border-yellow-400/35 bg-[#121620] text-white overflow-hidden shadow-2xl">
            <header className="flex items-center justify-between px-5 py-3.5 bg-[#191f2e] border-b border-white/10">
              <div>
                <h3 className="font-display text-lg font-bold flex items-center gap-2 text-yellow-200">
                  <Trophy className="h-5 w-5 text-yellow-400" />
                  Ranking Semanal de la Mina
                </h3>
                <p className="text-xs text-slate-300">
                  Total de minerales vendidos · Se reinicia cada lunes a las 10:00 h
                  {weeklyRanking?.nextResetIso
                    ? ` (faltan ${formatWeeklyCountdown(weeklyRanking.nextResetIso)})`
                    : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={rankingLoading}
                  onClick={() => void loadWeeklyRanking()}
                  className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-50 flex items-center justify-center"
                  title="Actualizar ranking"
                >
                  <RefreshCw className={`h-4 w-4 ${rankingLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setSubPanel('none')}
                  className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {weeklyRanking?.myEntry && (
              <div className="mx-4 mt-3.5 rounded-xl border border-emerald-400/40 bg-emerald-500/12 px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono-num text-sm font-extrabold text-emerald-300 shrink-0">
                    #{weeklyRanking.myEntry.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      Tu posición esta semana ({weeklyRanking.myEntry.nickname})
                    </div>
                    <div className="text-[11px] text-emerald-200/80">
                      {weeklyRanking.myEntry.salesCount}{' '}
                      {weeklyRanking.myEntry.salesCount === 1 ? 'venta' : 'ventas'} realizadas
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-sm font-extrabold text-emerald-300 shrink-0">
                  {weeklyRanking.myEntry.totalSoldGzc.toLocaleString('es-ES')} GZC
                </span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {rankingLoading && (!weeklyRanking || weeklyRanking.entries.length === 0) ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  Cargando clasificación semanal...
                </div>
              ) : !weeklyRanking || weeklyRanking.entries.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Trophy className="h-10 w-10 text-yellow-500/40 mx-auto" />
                  <div className="font-display text-base font-bold text-slate-200">
                    Todavía no hay ventas esta semana
                  </div>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    Pica minerales en la cueva y véndelos en la entrada para estrenar el marcador semanal.
                  </p>
                </div>
              ) : (
                weeklyRanking.entries.map((entry) => {
                  const isGold = entry.rank === 1;
                  const isSilver = entry.rank === 2;
                  const isBronze = entry.rank === 3;
                  return (
                    <div
                      key={entry.userId}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                        entry.isCurrentUser
                          ? 'border-emerald-400/50 bg-emerald-500/12'
                          : isGold
                            ? 'border-yellow-400/45 bg-yellow-500/10'
                            : isSilver
                              ? 'border-slate-300/35 bg-white/8'
                              : isBronze
                                ? 'border-orange-400/35 bg-orange-500/8'
                                : 'border-white/8 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 text-center font-mono-num text-sm font-extrabold shrink-0 ${
                            isGold
                              ? 'text-yellow-300'
                              : isSilver
                                ? 'text-slate-200'
                                : isBronze
                                  ? 'text-orange-300'
                                  : 'text-slate-400'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate flex items-center gap-1.5">
                            <span className="truncate">{entry.nickname}</span>
                            {entry.isCurrentUser && (
                              <span className="text-[10px] font-bold text-emerald-300 shrink-0">
                                (Tú)
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {entry.salesCount} {entry.salesCount === 1 ? 'venta' : 'ventas'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-mono-num font-extrabold text-sm shrink-0 ${
                          isGold ? 'text-yellow-300' : 'text-emerald-300'
                        }`}
                      >
                        {entry.totalSoldGzc.toLocaleString('es-ES')} GZC
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
