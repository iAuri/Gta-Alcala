import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Building2,
  Coins,
  Dices,
  LogOut,
  Map as MapIcon,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Target,
  Trophy,
} from 'lucide-react';
import {
  auth,
  authFetch,
  getCurrentIdToken,
  logOut,
  setDemoAuthToken,
  signInWithGoogle,
} from './lib/firebase.ts';
import { GAME_ASSETS } from './lib/assets.ts';
import {
  popMusicOverride,
  pushMusicOverride,
  setMusicScene,
  setWorldAmbientPhase,
  sfx,
} from './lib/audio.ts';
import {
  applyWorldTimeControl,
  getWorldTimeSnapshot,
  syncWorldClockOffset,
  type WorldDayPhase,
  type WorldTimeControlState,
} from './shared/worldTime.ts';
import {
  applyWorldWeatherControl,
  emitLightningStrikeEvent,
  type LightningStrikeEvent,
  type WorldWeatherControlState,
} from './shared/worldWeather.ts';
import type {
  BootstrapResponse,
  ChatMessage,
  OceanSharkState,
  OnlinePlayer,
  PlatformerCoopRoomInfo,
  PropertyInfo,
} from './shared/types.ts';
import type { RaceRoomSnapshot } from './shared/raceRooms.ts';
import type { SafehouseLayoutState } from './shared/safehouseLayout.ts';
import {
  COMBAT_KILL_REWARD_GZC,
  getDailyResetWindow,
  getWorldAreaActivityLabel,
  isAuriAdminEmail,
  type ChestLootTier,
  type ClanCosmeticTier,
  type ZoneId,
} from './shared/constants.ts';
import { MapWorkspace } from './components/MapWorkspace.tsx';
import { LATEST_PATCH_VERSION } from './shared/patchVersion.ts';
import { AutoPWAInstallBanner, OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';

const PropertiesPanel = lazy(() => import('./components/PropertiesPanel.tsx').then((m) => ({ default: m.PropertiesPanel })));
const SalonPanel = lazy(() => import('./components/SalonPanel.tsx').then((m) => ({ default: m.SalonPanel })));
const ClansPanel = lazy(() => import('./components/ClansPanel.tsx').then((m) => ({ default: m.ClansPanel })));
const ShopPanel = lazy(() => import('./components/ShopPanel.tsx').then((m) => ({ default: m.ShopPanel })));
const MissionsPanel = lazy(() => import('./components/MissionsPanel.tsx').then((m) => ({ default: m.MissionsPanel })));
const SocialRankingPanel = lazy(() => import('./components/SocialRankingPanel.tsx').then((m) => ({ default: m.SocialRankingPanel })));
const AdminPanel = lazy(() => import('./components/AdminPanel.tsx').then((m) => ({ default: m.AdminPanel })));
const OnboardingModal = lazy(() => import('./components/OnboardingModal.tsx').then((m) => ({ default: m.OnboardingModal })));
const SafehouseModal = lazy(() => import('./components/SafehouseModal.tsx').then((m) => ({ default: m.SafehouseModal })));
const PatchNotesModal = lazy(() => import('./components/PatchNotesModal.tsx').then((m) => ({ default: m.PatchNotesModal })));
const SettingsModal = lazy(() => import('./components/SettingsModal.tsx').then((m) => ({ default: m.SettingsModal })));

type TabId = 'mapa' | 'negocios' | 'salon' | 'clanes' | 'tienda' | 'misiones' | 'ranking' | 'admin';

const WorldClockBadge = React.memo(function WorldClockBadge({
  ambientActive,
}: {
  ambientActive: boolean;
}) {
  const [snap, setSnap] = useState(() => getWorldTimeSnapshot());
  const lastPhaseRef = useRef<WorldDayPhase | null>(null);

  useEffect(() => {
    const tick = () => {
      const next = getWorldTimeSnapshot();
      setSnap((prev) =>
        prev.timeLabel === next.timeLabel && prev.phase === next.phase ? prev : next,
      );
      if (ambientActive) {
        if (lastPhaseRef.current !== next.phase) {
          lastPhaseRef.current = next.phase;
          setWorldAmbientPhase(next.phase);
        }
      } else if (lastPhaseRef.current !== null) {
        lastPhaseRef.current = null;
        setWorldAmbientPhase(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, [ambientActive]);

  useEffect(() => {
    return () => {
      setWorldAmbientPhase(null);
    };
  }, []);

  return (
    <span
      className="inline-flex items-center gap-0.5 px-1 py-[1px] rounded bg-[#F7F3EB] border border-[#E7E0D3] text-[9px] font-mono-num font-bold leading-none text-[#241E1A] whitespace-nowrap shrink-0 select-none"
      title={`Hora del juego · ${snap.phaseLabel}`}
    >
      <span aria-hidden="true" className="text-[9px] leading-none">
        {snap.icon}
      </span>
      <span>{snap.timeLabel}</span>
    </span>
  );
});

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [demoAvailable, setDemoAvailable] = useState(false);
  const [demoSession, setDemoSession] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [gameState, setGameState] = useState<BootstrapResponse | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const activeUid = demoSession ? 'demo-local-user' : authUser?.uid ?? null;

  const [tab, setTab] = useState<TabId>('mapa');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' | 'info' } | null>(null);
  const [joinNotice, setJoinNotice] = useState<{
    id: number;
    name: string;
    clanColor: string | null;
  } | null>(null);
  const joinNoticeTimerRef = useRef<number | null>(null);
  const recentJoinUidRef = useRef<Map<string, number>>(new Map());
  const joinSeqRef = useRef(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusProp, setFocusProp] = useState<PropertyInfo | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ x: number; y: number; name: string } | null>(null);
  const [onlineDropdownOpen, setOnlineDropdownOpen] = useState(false);
  const [safehouseProp, setSafehouseProp] = useState<PropertyInfo | null>(null);
  const [safehouseView, setSafehouseView] = useState<'hub' | 'grow' | 'garage' | 'vault'>('hub');
  const [visitingHouse, setVisitingHouse] = useState<{
    ownerUserId: number;
    ownerName: string;
    propertyId?: number | null;
    propertyName: string;
    layout: SafehouseLayoutState;
  } | null>(null);

  const handleEnterSafehouse = useCallback(
    (prop: PropertyInfo, initialView: 'hub' | 'grow' | 'garage' | 'vault' = 'hub') => {
      setVisitingHouse(null);
      setSafehouseView(initialView);
      setSafehouseProp(prop);
    },
    [],
  );

  const handleVisitHouse = useCallback(async (userId: number, propertyId?: number) => {
    try {
      const qs = propertyId && propertyId > 0 ? `?propertyId=${propertyId}` : '';
      const res = await authFetch(`/api/safehouse/visit/${userId}${qs}`);
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo entrar en esa casa.', 'err');
        return;
      }
      setSafehouseProp(null);
      setVisitingHouse({
        ownerUserId: Number(data.ownerUserId),
        ownerName: String(data.ownerName ?? 'Vecino'),
        propertyId: typeof data.propertyId === 'number' ? data.propertyId : null,
        propertyName: String(data.propertyName ?? 'Casa de Alcalá'),
        layout: data.layout as SafehouseLayoutState,
      });
    } catch {
      showToast('Error al conectar con esa casa.', 'err');
    }
  }, []);
  const [showUpdateTab, setShowUpdateTab] = useState(false);
  const [showPatchNotes, setShowPatchNotes] = useState(false);

  const getUpdateDismissToken = useCallback(
    () => `${LATEST_PATCH_VERSION}::${getDailyResetWindow().dayKey}`,
    [],
  );

  const syncUpdateTabVisibility = useCallback(() => {
    try {
      const seenToken = localStorage.getItem('alcala_seen_patch');
      setShowUpdateTab(seenToken !== getUpdateDismissToken());
    } catch {
      setShowUpdateTab(true);
    }
  }, [getUpdateDismissToken]);

  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayer[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [coopRooms, setCoopRooms] = useState<PlatformerCoopRoomInfo[]>([]);
  const coopListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const mineListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const areaSurListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const fishingListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const raceListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const sharkListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const safehouseListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const [raceInviteNotice, setRaceInviteNotice] = useState<{
    id: number;
    room: RaceRoomSnapshot;
  } | null>(null);
  const raceInviteTimerRef = useRef<number | null>(null);
  const raceInviteSeqRef = useRef(0);
  const [pendingRaceRoomId, setPendingRaceRoomId] = useState<string | null>(null);
  const latestSharkRef = useRef<OceanSharkState | null>(null);
  const combatListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const presenceMoveListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const chatBubbleListenersRef = useRef<Set<(msg: ChatMessage) => void>>(new Set());
  const lastPresenceReactSyncRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const visitedRef = useRef<Set<string>>(new Set(['alameda']));
  const bootInFlightRef = useRef<Promise<void> | null>(null);
  const hasLoadedGameRef = useRef(false);
  const [modalActivity, setModalActivity] = useState<string | null>(null);
  const [inLivestockMode, setInLivestockMode] = useState(false);
  const livePlayerPosRef = useRef<{ x: number; y: number } | null>(null);
  const mapFlushRef = useRef<(() => void) | null>(null);
  const wsActivityRef = useRef<string | null>(null);
  const walkPendingRef = useRef(0);
  const walkFlushTimerRef = useRef<number | null>(null);
  const pendingKillRewardsRef = useRef(0);
  const killRewardChainRef = useRef<Promise<void>>(Promise.resolve());

  const tabActivityLabel =
    tab === 'negocios'
      ? 'En Negocios'
      : tab === 'salon'
        ? 'En el Salón'
        : tab === 'clanes'
          ? 'En Clanes'
          : tab === 'tienda'
            ? 'En la Tienda'
            : tab === 'misiones'
              ? 'En Misiones'
              : tab === 'ranking'
                ? 'En Ranking'
                : tab === 'admin'
                  ? 'En Ajustes'
                  : null;
  const currentActivity = safehouseProp
    ? 'En su casa'
    : tab === 'mapa'
      ? modalActivity
      : tabActivityLabel;
  wsActivityRef.current = currentActivity;

  const showToast = useCallback((text: string, tone: 'ok' | 'err' | 'info' = 'info') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Este dominio (${window.location.hostname}) no está autorizado en Firebase Authentication. Añádelo en Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('El navegador bloqueó la ventana de Google. Permite ventanas emergentes e inténtalo de nuevo.');
      } else {
        setAuthError('No se pudo iniciar sesión con Google. Inténtalo de nuevo.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const loadBootstrap = useCallback(async () => {
    if (bootInFlightRef.current) {
      return bootInFlightRef.current;
    }

    const run = (async () => {
      const isInitialLoad = !hasLoadedGameRef.current;
      if (isInitialLoad) {
        setBootError(null);
      }
      const backoffMs = [700, 1400, 2100, 3000];
      const maxAttempts = backoffMs.length + 1;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 12000);
        try {
          const res = await authFetch('/api/bootstrap', {
            method: 'POST',
            signal: controller.signal,
          });
          window.clearTimeout(timeoutId);
          if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < maxAttempts) {
            await new Promise((r) => window.setTimeout(r, backoffMs[attempt - 1] ?? 1500));
            continue;
          }
          const rawText = await res.text();
          let data: Record<string, unknown> = {};
          try {
            data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
          } catch {
            if (isInitialLoad) {
              setBootError(`Error del servidor (${res.status}). Inténtalo de nuevo en unos segundos.`);
            }
            return;
          }
          if (!res.ok) {
            if (isInitialLoad) {
              setBootError(
                typeof data.error === 'string'
                  ? data.error
                  : `Error cargando tu partida (${res.status}).`,
              );
            }
            return;
          }
          const boot = data as unknown as BootstrapResponse;
          if (livePlayerPosRef.current) {
            boot.profile.posX = livePlayerPosRef.current.x;
            boot.profile.posY = livePlayerPosRef.current.y;
          } else {
            livePlayerPosRef.current = { x: boot.profile.posX, y: boot.profile.posY };
          }
          hasLoadedGameRef.current = true;
          setBootError(null);
          setGameState(boot);
          visitedRef.current = new Set(boot.profile.visitedZones);

          // Check whether the blinking "Actualización" tab should be visible for this patch/10:00 AM window
          syncUpdateTabVisibility();

          return;
        } catch (err) {
          window.clearTimeout(timeoutId);
          const isAuthError = err instanceof Error && err.message.includes('iniciar sesión');
          if (isAuthError) {
            if (isInitialLoad) {
              setBootError('Tu sesión ha caducado. Vuelve a iniciar sesión.');
            }
            return;
          }
          if (attempt < maxAttempts) {
            await new Promise((r) => window.setTimeout(r, backoffMs[attempt - 1] ?? 1500));
            continue;
          }
          if (isInitialLoad) {
            console.error('Bootstrap connection error:', err);
            setBootError('No se pudo conectar con el servidor del pueblo.');
          }
          return;
        }
      }
    })();

    bootInFlightRef.current = run;
    try {
      await run;
    } finally {
      bootInFlightRef.current = null;
    }
  }, [syncUpdateTabVisibility]);

  useEffect(() => {
    const id = window.setInterval(syncUpdateTabVisibility, 60_000);
    window.addEventListener('focus', syncUpdateTabVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncUpdateTabVisibility);
    };
  }, [syncUpdateTabVisibility]);

  const loadMessages = useCallback(async () => {
    try {
      const res = await authFetch('/api/messages');
      if (res.ok) {
        const data = (await res.json()) as { messages: ChatMessage[] };
        setChatMessages(data.messages);
      }
    } catch {
      // ignore
    }
  }, []);

  // Check whether server is running in local dev demo mode (never true with SQL_HOST or in production)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { demoMode?: boolean } | null) => {
        if (!cancelled) {
          setDemoAvailable(data?.demoMode === true);
        }
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleEnterDemo = useCallback(() => {
    setAuthError(null);
    setDemoAuthToken('demo-local-token');
    setDemoSession(true);
    void loadBootstrap();
    void loadMessages();
  }, [loadBootstrap, loadMessages]);

  const handleLogout = useCallback(async () => {
    hasLoadedGameRef.current = false;
    livePlayerPosRef.current = null;
    if (demoSession) {
      setDemoAuthToken(null);
      setDemoSession(false);
      setGameState(null);
      wsRef.current?.close();
      return;
    }
    await logOut();
  }, [demoSession]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthLoading(false);
      if (user) {
        setDemoAuthToken(null);
        setDemoSession(false);
        void loadBootstrap();
        void loadMessages();
      } else if (!demoSession) {
        hasLoadedGameRef.current = false;
        livePlayerPosRef.current = null;
        setGameState(null);
        wsRef.current?.close();
      }
    });
    return () => unsub();
  }, [demoSession, loadBootstrap, loadMessages]);

  // Real-time WebSocket multiplayer sync
  useEffect(() => {
    if (!activeUid || !gameState) return;
    let closedByCleanup = false;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let pongCheckTimer: number | null = null;
    let lastPongAt = Date.now();
    let connecting = false;

    const scheduleReconnect = (delayMs = 2000) => {
      if (closedByCleanup || reconnectTimer !== null) return;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, delayMs);
    };

    const forceReconnectNow = () => {
      if (closedByCleanup) return;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      const cur = wsRef.current;
      if (cur && (cur.readyState === WebSocket.OPEN || cur.readyState === WebSocket.CONNECTING)) {
        try {
          cur.close();
        } catch {
          // ignore
        }
      }
      void connect();
    };

    const connect = async () => {
      if (closedByCleanup || connecting) return;
      connecting = true;
      try {
        const token = await getCurrentIdToken();
        if (closedByCleanup) return;
        const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
        const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
        wsRef.current = ws;

        ws.onopen = () => {
          lastPongAt = Date.now();
          ws.send(JSON.stringify({ type: 'auth', token }));
        };

        ws.onmessage = (evt) => {
          lastPongAt = Date.now();
          try {
            const msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
            if (msg.type === 'pong') {
              return;
            }
            if (msg.type === 'worldTime:state' && msg.worldTime && typeof msg.worldTime === 'object') {
              applyWorldTimeControl(
                msg.worldTime as Partial<WorldTimeControlState>,
                typeof msg.serverTimeMs === 'number' ? msg.serverTimeMs : undefined,
              );
              return;
            }
            if (msg.type === 'weather:state' && msg.worldWeather && typeof msg.worldWeather === 'object') {
              if (typeof msg.serverTimeMs === 'number') {
                syncWorldClockOffset(msg.serverTimeMs);
              }
              applyWorldWeatherControl(msg.worldWeather as Partial<WorldWeatherControlState>);
              return;
            }
            if (msg.type === 'weather:lightning' && msg.strike && typeof msg.strike === 'object') {
              if (typeof msg.serverTimeMs === 'number') {
                syncWorldClockOffset(msg.serverTimeMs);
              }
              emitLightningStrikeEvent(msg.strike as LightningStrikeEvent);
              return;
            }
            if (msg.type === 'presence:init' && Array.isArray(msg.players)) {
              if (msg.worldTime && typeof msg.worldTime === 'object') {
                applyWorldTimeControl(
                  msg.worldTime as Partial<WorldTimeControlState>,
                  typeof msg.serverTimeMs === 'number' ? msg.serverTimeMs : undefined,
                );
              } else if (typeof msg.serverTimeMs === 'number') {
                syncWorldClockOffset(msg.serverTimeMs);
              }
              if (msg.worldWeather && typeof msg.worldWeather === 'object') {
                applyWorldWeatherControl(msg.worldWeather as Partial<WorldWeatherControlState>);
              }
              setOnlinePlayers(msg.players as OnlinePlayer[]);
              if (msg.shark && typeof msg.shark === 'object') {
                latestSharkRef.current = msg.shark as OceanSharkState;
                const sharkEvent = { type: 'shark:state', shark: msg.shark };
                for (const cb of sharkListenersRef.current) {
                  cb(sharkEvent);
                }
              }
              if (wsActivityRef.current && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'activity', activity: wsActivityRef.current }));
              }
            } else if (msg.type === 'player:joined' && msg.player) {
              const p = msg.player as OnlinePlayer;
              setOnlinePlayers((prev) =>
                prev.some((x) => x.uid === p.uid)
                  ? prev.map((x) => (x.uid === p.uid ? p : x))
                  : [...prev, p],
              );
              if (p.uid !== activeUid && p.nickname) {
                const nowMs = Date.now();
                const lastNotified = recentJoinUidRef.current.get(p.uid) ?? 0;
                if (nowMs - lastNotified > 12_000) {
                  recentJoinUidRef.current.set(p.uid, nowMs);
                  const id = ++joinSeqRef.current;
                  setJoinNotice({ id, name: p.nickname, clanColor: p.clanColor ?? null });
                  if (joinNoticeTimerRef.current !== null) {
                    window.clearTimeout(joinNoticeTimerRef.current);
                  }
                  joinNoticeTimerRef.current = window.setTimeout(() => {
                    setJoinNotice((cur) => (cur?.id === id ? null : cur));
                  }, 3800);
                }
              }
            } else if (msg.type === 'player:left' && typeof msg.uid === 'string') {
              setOnlinePlayers((prev) => prev.filter((x) => x.uid !== msg.uid));
            } else if (msg.type === 'player:activity' && typeof msg.uid === 'string') {
              for (const cb of presenceMoveListenersRef.current) {
                cb(msg);
              }
              const nextAct = typeof msg.activity === 'string' ? msg.activity : null;
              setOnlinePlayers((prev) =>
                prev.map((x) => (x.uid === msg.uid ? { ...x, activity: nextAct } : x)),
              );
            } else if (msg.type === 'player:emote' && typeof msg.uid === 'string') {
              for (const cb of presenceMoveListenersRef.current) {
                cb(msg);
              }
            } else if (msg.type === 'player:moved' && typeof msg.uid === 'string') {
              for (const cb of presenceMoveListenersRef.current) {
                cb(msg);
              }
              const now = performance.now();
              if (now - lastPresenceReactSyncRef.current >= 750) {
                lastPresenceReactSyncRef.current = now;
                setOnlinePlayers((prev) =>
                  prev.map((x) =>
                    x.uid === msg.uid
                      ? {
                          ...x,
                          posX: Number(msg.posX),
                          posY: Number(msg.posY),
                          yaw: typeof msg.yaw === 'number' ? msg.yaw : x.yaw,
                          carId: typeof msg.carId === 'number' ? msg.carId : null,
                          carColor: typeof msg.carColor === 'string' ? msg.carColor : null,
                          carName: typeof msg.carName === 'string' ? msg.carName : null,
                          carHeading: typeof msg.carHeading === 'number' ? msg.carHeading : x.carHeading,
                          vesselSlug:
                            typeof msg.vesselSlug === 'string'
                              ? msg.vesselSlug
                              : msg.vesselSlug === null
                                ? null
                                : x.vesselSlug,
                          vesselHeading:
                            typeof msg.vesselHeading === 'number' ? msg.vesselHeading : x.vesselHeading,
                        }
                      : x,
                  ),
                );
              }
            } else if (msg.type === 'chat:message' && msg.message) {
              const m = msg.message as ChatMessage;
              setChatMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
              for (const cb of chatBubbleListenersRef.current) {
                cb(m);
              }
            } else if (msg.type === 'world:event' && typeof msg.text === 'string') {
              showToast(msg.text, 'info');
            } else if (msg.type === 'coop:rooms' && Array.isArray(msg.rooms)) {
              setCoopRooms(msg.rooms as PlatformerCoopRoomInfo[]);
            }
            if (typeof msg.type === 'string' && msg.type.startsWith('coop:')) {
              for (const cb of coopListenersRef.current) {
                cb(msg);
              }
            } else if (typeof msg.type === 'string' && msg.type.startsWith('mine:')) {
              for (const cb of mineListenersRef.current) {
                cb(msg);
              }
            } else if (typeof msg.type === 'string' && msg.type.startsWith('areasur:')) {
              for (const cb of areaSurListenersRef.current) {
                cb(msg);
              }
            } else if (typeof msg.type === 'string' && msg.type.startsWith('fishing:')) {
              for (const cb of fishingListenersRef.current) {
                cb(msg);
              }
            } else if (typeof msg.type === 'string' && msg.type.startsWith('safehouse:')) {
              for (const cb of safehouseListenersRef.current) {
                cb(msg);
              }
            } else if (typeof msg.type === 'string' && msg.type.startsWith('race:')) {
              if (msg.type === 'race:invite' && msg.room && typeof msg.room === 'object') {
                const room = msg.room as RaceRoomSnapshot;
                if (room.hostUid !== activeUid) {
                  raceInviteSeqRef.current += 1;
                  const seq = raceInviteSeqRef.current;
                  setRaceInviteNotice({ id: seq, room });
                  if (raceInviteTimerRef.current) {
                    window.clearTimeout(raceInviteTimerRef.current);
                  }
                  raceInviteTimerRef.current = window.setTimeout(() => {
                    setRaceInviteNotice((prev) => (prev?.id === seq ? null : prev));
                  }, 18000);
                }
              } else if (msg.type === 'race:room_closed' && typeof msg.roomId === 'string') {
                setRaceInviteNotice((prev) => (prev?.room.roomId === msg.roomId ? null : prev));
              } else if (msg.type === 'race:rooms_updated' && Array.isArray(msg.rooms)) {
                const openIds = new Set(
                  (msg.rooms as RaceRoomSnapshot[]).map((r) => r.roomId),
                );
                setRaceInviteNotice((prev) =>
                  prev && !openIds.has(prev.room.roomId) ? null : prev,
                );
              }
              for (const cb of raceListenersRef.current) {
                cb(msg);
              }
            } else if (msg.type === 'shark:state' || msg.type === 'shark:bite') {
              if (msg.type === 'shark:state' && msg.shark && typeof msg.shark === 'object') {
                latestSharkRef.current = msg.shark as OceanSharkState;
              }
              for (const cb of sharkListenersRef.current) {
                cb(msg);
              }
            } else if (msg.type === 'wallet:update' && typeof msg.balance === 'number') {
              setGameState((prev) =>
                prev ? { ...prev, wallet: { ...prev.wallet, balance: Number(msg.balance) } } : prev,
              );
            } else if (typeof msg.type === 'string' && msg.type.startsWith('combat:')) {
              if (msg.type === 'combat:killed' && typeof msg.killerName === 'string' && typeof msg.victimName === 'string') {
                if (msg.killerUid === activeUid) {
                  sfx.coin();
                  const killBonus =
                    typeof msg.rewardGzc === 'number' ? msg.rewardGzc : COMBAT_KILL_REWARD_GZC;
                  showToast(`💀 ¡Eliminaste a ${msg.victimName}! +${killBonus} GZC`, 'ok');
                } else if (msg.victimUid !== activeUid) {
                  showToast(`⚔️ ${msg.killerName} eliminó a ${msg.victimName}`, 'info');
                }
              }
              for (const cb of combatListenersRef.current) {
                cb(msg);
              }
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onclose = () => {
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
          if (!closedByCleanup) {
            scheduleReconnect(2200);
          }
        };
      } catch {
        scheduleReconnect(3000);
      } finally {
        connecting = false;
      }
    };

    const verifySocketAlive = () => {
      if (closedByCleanup) return;
      const cur = wsRef.current;
      if (!cur || cur.readyState !== WebSocket.OPEN) {
        if (!cur || cur.readyState === WebSocket.CLOSED || cur.readyState === WebSocket.CLOSING) {
          forceReconnectNow();
        }
        return;
      }
      const pingSentAt = Date.now();
      try {
        cur.send(JSON.stringify({ type: 'ping', ts: pingSentAt }));
        if (wsActivityRef.current) {
          cur.send(JSON.stringify({ type: 'activity', activity: wsActivityRef.current }));
        }
      } catch {
        forceReconnectNow();
        return;
      }
      if (pongCheckTimer !== null) window.clearTimeout(pongCheckTimer);
      pongCheckTimer = window.setTimeout(() => {
        pongCheckTimer = null;
        if (!closedByCleanup && lastPongAt < pingSentAt) {
          forceReconnectNow();
        }
      }, 2500);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        mapFlushRef.current?.();
      } else {
        verifySocketAlive();
      }
    };
    const onPageHide = () => {
      mapFlushRef.current?.();
    };
    const onWindowFocus = () => {
      if (!document.hidden) verifySocketAlive();
    };
    const onOnline = () => {
      verifySocketAlive();
    };

    heartbeatTimer = window.setInterval(() => {
      if (document.hidden) return;
      const cur = wsRef.current;
      if (cur?.readyState === WebSocket.OPEN) {
        try {
          cur.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        } catch {
          forceReconnectNow();
        }
      } else {
        forceReconnectNow();
      }
    }, 12000);

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('online', onOnline);

    void connect();
    return () => {
      closedByCleanup = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      if (pongCheckTimer !== null) window.clearTimeout(pongCheckTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('online', onOnline);
      wsRef.current?.close();
    };
  }, [activeUid, gameState?.user.id]);

  // Passive income tick preview refresh every 60s
  useEffect(() => {
    if (!activeUid) return;
    const t = window.setInterval(() => void loadBootstrap(), 60000);
    return () => window.clearInterval(t);
  }, [activeUid, loadBootstrap]);

  const hasLoadedGame = Boolean(gameState);

  // Sync procedural soundtrack playlists with current tab & safehouse modal
  useEffect(() => {
    if (!activeUid || !hasLoadedGame) {
      setMusicScene(null);
      return;
    }
    if (tab === 'mapa') {
      setMusicScene('map');
    } else if (tab === 'tienda') {
      setMusicScene('shop');
    } else if (tab === 'salon') {
      setMusicScene('salon');
    } else {
      setMusicScene('lounge');
    }
  }, [activeUid, hasLoadedGame, tab]);

  useEffect(() => {
    if (activeUid && hasLoadedGame && safehouseProp) {
      pushMusicOverride('safehouse', 'safehouse', 30);
      return () => popMusicOverride('safehouse');
    }
    popMusicOverride('safehouse');
    return undefined;
  }, [activeUid, hasLoadedGame, safehouseProp]);

  // Broadcast live activity status to multiplayer room whenever tab or map modal changes
  useEffect(() => {
    if (!activeUid) return;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'activity', activity: currentActivity }));
    }
    setOnlinePlayers((prev) =>
      prev.map((p) => (p.uid === activeUid ? { ...p, activity: currentActivity } : p)),
    );
  }, [activeUid, currentActivity]);

  // Flush exact live position immediately when leaving map tab or closing page
  const prevTabRef = useRef<TabId>(tab);
  useEffect(() => {
    if (prevTabRef.current === 'mapa' && tab !== 'mapa') {
      mapFlushRef.current?.();
    }
    prevTabRef.current = tab;
  }, [tab]);

  useEffect(() => {
    const onBeforeUnload = () => {
      mapFlushRef.current?.();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const handleMoveEmit = useCallback(
    (
      x: number,
      y: number,
      zone: ZoneId,
      extras?: {
        yaw?: number;
        carId?: number | null;
        carColor?: string | null;
        carName?: string | null;
        carHeading?: number;
        vesselSlug?: string | null;
        vesselHeading?: number;
        saveNow?: boolean;
      },
    ) => {
      livePlayerPosRef.current = { x, y };
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'move', x, y, ...extras }));
      }
    if (!visitedRef.current.has(zone)) {
      visitedRef.current.add(zone);
      void authFetch('/api/missions/track', {
        method: 'POST',
        body: JSON.stringify({ zone }),
      }).then(async (res) => {
        if (res.ok) {
          const data = (await res.json()) as { state?: BootstrapResponse };
          if (data?.state) setGameState(data.state);
        }
      });
    }
  }, []);

  const flushWalkIncome = useCallback(async () => {
    const secs = walkPendingRef.current;
    if (secs <= 0) return;
    walkPendingRef.current = 0;
    try {
      const res = await authFetch('/api/wallet/walk-income', {
        method: 'POST',
        body: JSON.stringify({ seconds: Math.min(12, secs) }),
      });
      if (res.ok) {
        const data = (await res.json()) as { earned: number; balance: number };
        setGameState((prev) =>
          prev
            ? { ...prev, wallet: { ...prev.wallet, balance: data.balance } }
            : prev,
        );
      }
    } catch {
      // ignore transient network glitches
    }
  }, []);

  const handleWalkSecond = useCallback(() => {
    walkPendingRef.current += 1;
    // Optimistically reflect +1 GZC right away while walking
    setGameState((prev) =>
      prev ? { ...prev, wallet: { ...prev.wallet, balance: prev.wallet.balance + 1 } } : prev,
    );
    if (walkFlushTimerRef.current) window.clearTimeout(walkFlushTimerRef.current);
    if (walkPendingRef.current >= 4) {
      void flushWalkIncome();
    } else {
      walkFlushTimerRef.current = window.setTimeout(() => {
        void flushWalkIncome();
      }, 1500);
    }
  }, [flushWalkIncome]);

  const handleNpcKilled = useCallback((method: 'car' | 'weapon') => {
    pendingKillRewardsRef.current += 1;
    setGameState((prev) =>
      prev
        ? {
            ...prev,
            wallet: {
              ...prev.wallet,
              balance: prev.wallet.balance + COMBAT_KILL_REWARD_GZC,
            },
          }
        : prev,
    );

    killRewardChainRef.current = killRewardChainRef.current
      .then(async () => {
        try {
          const res = await authFetch('/api/combat/kill-reward', {
            method: 'POST',
            body: JSON.stringify({ method }),
          });
          if (res.ok) {
            const data = (await res.json()) as { earned: number; balance: number };
            pendingKillRewardsRef.current = Math.max(0, pendingKillRewardsRef.current - 1);
            if (pendingKillRewardsRef.current === 0) {
              setGameState((prev) =>
                prev ? { ...prev, wallet: { ...prev.wallet, balance: data.balance } } : prev,
              );
            }
            return;
          }
        } catch {
          // ignore transient network glitches
        }
        pendingKillRewardsRef.current = Math.max(0, pendingKillRewardsRef.current - 1);
      });
  }, []);

  useEffect(() => {
    return () => {
      if (walkFlushTimerRef.current) window.clearTimeout(walkFlushTimerRef.current);
    };
  }, []);

  const handleOpenChest = useCallback(
    async (
      chestId: number,
    ): Promise<{ reward: number; tier: ChestLootTier; respawnAt: string } | null> => {
      const res = await authFetch(`/api/chests/${chestId}/open`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo abrir el cofre.', 'err');
        return null;
      }
      setGameState(data.state as BootstrapResponse);
      const tier = data.tier as ChestLootTier;
      return {
        reward: data.reward as number,
        tier,
        respawnAt: data.respawnAt as string,
      };
    },
    [showToast],
  );

  const handleOpenClanChest = useCallback(async (): Promise<{
    item: ClanCosmeticTier;
    isDuplicate: boolean;
    respawnAt: string;
  } | null> => {
    const res = await authFetch('/api/clan-chest/open', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'No se pudo abrir el cofre de clanes.', 'err');
      return null;
    }
    setGameState(data.state as BootstrapResponse);
    return {
      item: data.item as ClanCosmeticTier,
      isDuplicate: Boolean(data.isDuplicate),
      respawnAt: data.respawnAt as string,
    };
  }, [showToast]);

  const sendCoopMessage = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const subscribeCoopMessages = useCallback((cb: (msg: Record<string, unknown>) => void) => {
    coopListenersRef.current.add(cb);
    return () => {
      coopListenersRef.current.delete(cb);
    };
  }, []);

  const subscribeMineMessages = useCallback((cb: (msg: Record<string, unknown>) => void) => {
    mineListenersRef.current.add(cb);
    return () => {
      mineListenersRef.current.delete(cb);
    };
  }, []);

  const subscribeAreaSurMessages = useCallback((cb: (msg: Record<string, unknown>) => void) => {
    areaSurListenersRef.current.add(cb);
    return () => {
      areaSurListenersRef.current.delete(cb);
    };
  }, []);

  const subscribeFishingMessages = useCallback((cb: (msg: Record<string, unknown>) => void) => {
    fishingListenersRef.current.add(cb);
    return () => {
      fishingListenersRef.current.delete(cb);
    };
  }, []);

  const subscribeSafehouseMessages = useCallback((cb: (msg: Record<string, unknown>) => void) => {
    safehouseListenersRef.current.add(cb);
    return () => {
      safehouseListenersRef.current.delete(cb);
    };
  }, []);

  const subscribeRaceMessages = useCallback((cb: (msg: Record<string, unknown>) => void) => {
    raceListenersRef.current.add(cb);
    return () => {
      raceListenersRef.current.delete(cb);
    };
  }, []);

  const subscribeSharkMessages = useCallback((cb: (msg: Record<string, unknown>) => void) => {
    sharkListenersRef.current.add(cb);
    if (latestSharkRef.current) {
      cb({ type: 'shark:state', shark: latestSharkRef.current });
    }
    return () => {
      sharkListenersRef.current.delete(cb);
    };
  }, []);

  const subscribeCombatMessages = useCallback((cb: (msg: Record<string, unknown>) => void) => {
    combatListenersRef.current.add(cb);
    return () => {
      combatListenersRef.current.delete(cb);
    };
  }, []);

  const subscribePresenceMoves = useCallback((cb: (msg: Record<string, unknown>) => void) => {
    presenceMoveListenersRef.current.add(cb);
    return () => {
      presenceMoveListenersRef.current.delete(cb);
    };
  }, []);

  const subscribeChatMessages = useCallback((cb: (msg: ChatMessage) => void) => {
    chatBubbleListenersRef.current.add(cb);
    return () => {
      chatBubbleListenersRef.current.delete(cb);
    };
  }, []);

  const handleCompletePlatformerLevel = useCallback(
    async (
      levelId: number,
      coinsCollected: number,
      coopRoomId?: string,
    ): Promise<{
      isFirstClear: boolean;
      coinsCredited: number;
      bonusGzc: number;
      totalEarned: number;
      bestCoins: number;
    } | null> => {
      const res = await authFetch('/api/platformer/complete', {
        method: 'POST',
        body: JSON.stringify({ levelId, coinsCollected, coopRoomId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo cobrar el premio del nivel.', 'err');
        return null;
      }
      setGameState(data.state as BootstrapResponse);
      showToast(
        `¡Mundo Saltarín! +${data.totalEarned.toLocaleString('es-ES')} GZC guardados.`,
        'ok',
      );
      return {
        isFirstClear: Boolean(data.isFirstClear),
        coinsCredited: Number(data.coinsCredited),
        bonusGzc: Number(data.bonusGzc),
        totalEarned: Number(data.totalEarned),
        bestCoins: Number(data.bestCoins),
      };
    },
    [showToast],
  );

  const handleCollectIncome = async () => {
    setBusyKey('collect');
    try {
      const res = await authFetch('/api/wallet/collect-income', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No hay ingresos pendientes.', 'err');
      } else {
        sfx.coin();
        setGameState(data.state as BootstrapResponse);
        showToast(`¡Recogidos +${data.collected.toLocaleString('es-ES')} GZC pasivos!`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuyProperty = async (id: number) => {
    setBusyKey(`buy-${id}`);
    try {
      const res = await authFetch(`/api/properties/${id}/buy`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo comprar.', 'err');
      } else {
        if (data.property?.slug === 'castillo-de-alcala') sfx.legendary();
        else sfx.buy();
        setGameState(data.state as BootstrapResponse);
        showToast(`¡Enhorabuena! Ahora eres dueño de ${data.property.name}.`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpgradeProperty = async (id: number) => {
    setBusyKey(`upg-${id}`);
    try {
      const res = await authFetch(`/api/properties/${id}/upgrade`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo mejorar.', 'err');
      } else {
        sfx.buy();
        setGameState(data.state as BootstrapResponse);
        showToast(`${data.property.name} subió a Nivel ${data.property.level}.`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSetSafehouse = async (id: number) => {
    setBusyKey(`safe-${id}`);
    try {
      const res = await authFetch(`/api/properties/${id}/set-safehouse`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo establecer como piso franco.', 'err');
      } else {
        sfx.tap();
        setGameState(data.state as BootstrapResponse);
        showToast(`${data.property.name} ahora es tu piso franco / casa.`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleRenameProperty = async (propId: number, newName: string) => {
    const cleanName = newName.trim().slice(0, 40);
    if (!cleanName) return;
    setBusyKey(`rename-${propId}`);
    try {
      const res = await authFetch(`/api/properties/${propId}/rename`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo cambiar el nombre de la propiedad.', 'err');
        throw new Error(data.error ?? 'No se pudo cambiar el nombre.');
      } else {
        if (data.state) {
          setGameState(data.state as BootstrapResponse);
        } else {
          setGameState((prev) => {
            if (!prev) return null;
            return {
              ...prev,
              properties: prev.properties.map((p) =>
                p.id === propId ? { ...p, name: cleanName } : p,
              ),
            };
          });
        }
        setSafehouseProp((prev) => (prev && prev.id === propId ? { ...prev, name: cleanName } : prev));
        showToast(`Nombre cambiado a "${cleanName}".`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handlePlantPot = async (slotIndex: number) => {
    setBusyKey(`pot-plant-${slotIndex}`);
    try {
      const res = await authFetch('/api/safehouse/pots/plant', {
        method: 'POST',
        body: JSON.stringify({ slotIndex }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo plantar.', 'err');
      } else {
        sfx.buy();
        setGameState(data.state as BootstrapResponse);
        showToast(`Semilla plantada en maceta #${slotIndex + 1}.`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleWaterPot = async (slotIndex: number) => {
    setBusyKey(`pot-water-${slotIndex}`);
    try {
      const res = await authFetch('/api/safehouse/pots/water', {
        method: 'POST',
        body: JSON.stringify({ slotIndex }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo regar.', 'err');
      } else {
        setGameState(data.state as BootstrapResponse);
        showToast(`Maceta #${slotIndex + 1} regada al 100%.`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleHarvestPot = async (slotIndex: number): Promise<number | null> => {
    setBusyKey(`pot-harvest-${slotIndex}`);
    try {
      const res = await authFetch('/api/safehouse/pots/harvest', {
        method: 'POST',
        body: JSON.stringify({ slotIndex }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo cosechar.', 'err');
        return null;
      }
      setGameState(data.state as BootstrapResponse);
      if (data.practice) {
        showToast(
          'Modo práctica: alcanzaste el límite diario de polen (4.000 GZC). No se guarda nada y tu maceta sigue lista para las 10:00 h.',
          'ok',
        );
        return 0;
      }
      sfx.win();
      showToast(`¡Cosechaste ${data.grams}g de polen! Guardado en tu inventario.`, 'ok');
      return Number(data.grams ?? 0);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDepositVault = async (amount: number): Promise<boolean> => {
    setBusyKey('vault-deposit');
    try {
      const res = await authFetch('/api/safehouse/vault/deposit', {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo guardar en la caja fuerte.', 'err');
        return false;
      }
      sfx.buy();
      setGameState(data.state as BootstrapResponse);
      showToast(
        `Guardaste ${Number(data.deposited ?? amount).toLocaleString('es-ES')} GZC en tu caja fuerte.`,
        'ok',
      );
      return true;
    } finally {
      setBusyKey(null);
    }
  };

  const handlePurchaseSafehouseDecor = async (
    kind: 'item' | 'wall' | 'floor' | 'expansion',
    id: string,
  ): Promise<{ ok: boolean; error?: string; spent?: number }> => {
    try {
      const res = await authFetch('/api/safehouse/decor/purchase', {
        method: 'POST',
        body: JSON.stringify({ kind, id }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error ?? 'No se pudo completar la compra.';
        showToast(msg, 'err');
        return { ok: false, error: msg };
      }
      sfx.buy();
      setGameState(data.state as BootstrapResponse);
      return { ok: true, spent: Number(data.spent ?? 0) };
    } catch {
      const msg = 'Error de conexión al comprar decoración.';
      showToast(msg, 'err');
      return { ok: false, error: msg };
    }
  };

  const handleWithdrawVault = async (amount: number): Promise<boolean> => {
    setBusyKey('vault-withdraw');
    try {
      const res = await authFetch('/api/safehouse/vault/withdraw', {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo retirar de la caja fuerte.', 'err');
        return false;
      }
      sfx.coin();
      setGameState(data.state as BootstrapResponse);
      showToast(
        `Retiraste ${Number(data.withdrawn ?? amount).toLocaleString('es-ES')} GZC a tu efectivo.`,
        'ok',
      );
      return true;
    } finally {
      setBusyKey(null);
    }
  };

  const handleSellPollen = async (grams: number, npcId: number) => {
    setBusyKey('sell-pollen');
    try {
      const res = await authFetch('/api/safehouse/pollen/sell', {
        method: 'POST',
        body: JSON.stringify({ grams, npcId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo vender el polen.', 'err');
      } else {
        sfx.coin();
        setGameState(data.state as BootstrapResponse);
        showToast(
          `Vendiste ${data.grams}g a ${data.npcName} por +${Number(data.earned).toLocaleString('es-ES')} GZC (${data.unitPrice} GZC/g).`,
          'ok',
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuyCar = async (modelSlug: string) => {
    setBusyKey(`buy-car-${modelSlug}`);
    try {
      const res = await authFetch('/api/cars/buy', {
        method: 'POST',
        body: JSON.stringify({ modelSlug }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo comprar el coche.', 'err');
      } else {
        sfx.buy();
        setGameState(data.state as BootstrapResponse);
        showToast(
          `¡Enhorabuena! Compraste ${data.model?.name ?? 'tu nuevo coche'}. Ya puedes generarlo desde la mochila o tunearlo en casa.`,
          'ok',
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSelectCar = async (carId: number) => {
    setBusyKey(`select-car-${carId}`);
    try {
      const res = await authFetch(`/api/cars/${carId}/select`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo cambiar de coche.', 'err');
      } else {
        sfx.tap();
        setGameState(data.state as BootstrapResponse);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpgradeCar = async (
    carId: number,
    part: string,
    value: string | number | null,
  ) => {
    setBusyKey(`upgrade-car-${carId}`);
    try {
      const res = await authFetch(`/api/cars/${carId}/upgrade`, {
        method: 'POST',
        body: JSON.stringify({ part, value }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo instalar la mejora en el coche.', 'err');
      } else {
        sfx.buy();
        setGameState(data.state as BootstrapResponse);
        showToast(`Instalado en taller: ${data.label ?? 'pieza nueva'}.`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleServiceCar = async (carId: number, action: 'repair' | 'refuel' | 'full') => {
    setBusyKey(`service-car-${carId}-${action}`);
    try {
      const res = await authFetch(`/api/cars/${carId}/service`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo realizar el mantenimiento del coche.', 'err');
      } else {
        sfx.buy();
        setGameState(data.state as BootstrapResponse);
        const costTxt =
          typeof data.cost === 'number' && data.cost > 0
            ? ` (-${Number(data.cost).toLocaleString('es-ES')} GZC)`
            : '';
        showToast(`${data.label ?? 'Puesta a punto completada'}${costTxt}.`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuyPassiveItem = async (id: number) => {
    setBusyKey(`passive-${id}`);
    try {
      const res = await authFetch(`/api/passive-items/${id}/buy`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo comprar el objeto pasivo.', 'err');
      } else {
        sfx.coin();
        setGameState(data.state as BootstrapResponse);
        showToast(`Comprado: ${data.item.name} (+${data.item.incomePerHour} GZC/h).`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuyShopItem = async (id: number) => {
    setBusyKey(`shop-${id}`);
    try {
      const res = await authFetch(`/api/shop/${id}/buy`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo comprar.', 'err');
      } else {
        sfx.buy();
        setGameState(data.state as BootstrapResponse);
        showToast(`Comprado: ${data.item.name}.`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleEquipShopItem = async (id: number) => {
    setBusyKey(`eq-${id}`);
    try {
      const res = await authFetch(`/api/shop/${id}/equip`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        sfx.tap();
        setGameState(data.state as BootstrapResponse);
        showToast('Artículo equipado en tu personaje.', 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnequipShopItem = async (id: number) => {
    setBusyKey(`eq-${id}`);
    try {
      const res = await authFetch(`/api/shop/${id}/unequip`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        sfx.tap();
        setGameState(data.state as BootstrapResponse);
        showToast('Prenda quitada del personaje.', 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handlePlayerDied = async () => {
    try {
      const res = await authFetch('/api/combat/death', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setGameState(data.state as BootstrapResponse);
        sfx.lose();
        showToast(
          `¡Has caído en combate! Pierdes ${Number(data.penalty).toLocaleString('es-ES')} GZC (25%). Reapareces en la Alameda.`,
          'err',
        );
      }
    } catch {
      // silent
    }
  };

  const handleSalonPlay = async (
    gameType: 'ruleta' | 'moneda' | 'tombola' | 'dados' | 'galgos' | 'rasca' | 'poquer',
    betAmount: number,
    choice: string,
  ) => {
    const res = await authFetch('/api/salon/play', {
      method: 'POST',
      body: JSON.stringify({ gameType, betAmount, choice }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Error en la partida.', 'err');
      return null;
    }
    setGameState(data.state as BootstrapResponse);
    if (data.outcome.won) {
      if (data.outcome.multiplierPct >= 1000) sfx.legendary();
      else sfx.win();
    } else {
      sfx.lose();
    }
    return data.outcome;
  };

  const handleJoinClan = async (clanId: number) => {
    setBusyKey(`join-${clanId}`);
    try {
      const res = await authFetch(`/api/clans/${clanId}/join`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        sfx.win();
        setGameState(data.state as BootstrapResponse);
        showToast('¡Bienvenido a tu nuevo clan!', 'ok');
      } else {
        showToast(data.error ?? 'No se pudo unir al clan.', 'err');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleContributeClan = async (clanId: number, amount: number): Promise<boolean> => {
    setBusyKey(`contrib-${clanId}`);
    try {
      const res = await authFetch(`/api/clans/${clanId}/contribute`, {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo aportar dinero al clan.', 'err');
        return false;
      }
      setGameState(data.state as BootstrapResponse);
      sfx.coin();
      showToast(
        `+${Number(data.contributed).toLocaleString('es-ES')} GZC aportados al clan (+${data.totalIncomePerHour} GZC/h).`,
        'ok',
      );
      return true;
    } finally {
      setBusyKey(null);
    }
  };

  const handleLeaveClan = async (clanId: number): Promise<boolean> => {
    setBusyKey(`leave-${clanId}`);
    try {
      const res = await authFetch(`/api/clans/${clanId}/leave`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo salir del clan.', 'err');
        return false;
      }
      setGameState(data.state as BootstrapResponse);
      sfx.coin();
      showToast(
        `Has salido de ${data.leftClanName ?? 'tu clan'} pagando ${Number(data.feePaid ?? 5000).toLocaleString('es-ES')} GZC.`,
        'ok',
      );
      return true;
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimMission = async (missionId: number) => {
    setBusyKey(`miss-${missionId}`);
    try {
      const res = await authFetch(`/api/missions/${missionId}/claim`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'No se pudo reclamar.', 'err');
      } else {
        sfx.win();
        setGameState(data.state as BootstrapResponse);
        showToast(`+${data.reward.gzc.toLocaleString('es-ES')} GZC por completar la misión.`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimDaily = async () => {
    setBusyKey('daily');
    try {
      const res = await authFetch('/api/wallet/daily-reward', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'Vuelve mañana.', 'err');
      } else {
        sfx.coin();
        setGameState(data.state as BootstrapResponse);
        showToast(`¡Recompensa diaria cobrada: +${data.reward} GZC!`, 'ok');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveOnboarding = async (payload: {
    nickname: string;
    username: string;
    shirtColor: string;
    hatStyle: 'ninguno' | 'gorra' | 'sombrero';
    clanId: number | null;
    onboardingDone: boolean;
  }) => {
    const res = await authFetch('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      sfx.buy();
      setGameState(data as BootstrapResponse);
      showToast('¡Personaje creado! Ya puedes conquistar Alcalá.', 'ok');
    } else {
      showToast(data.error ?? 'No se pudo guardar.', 'err');
    }
  };

  const handleSendMessage = async (body: string) => {
    const res = await authFetch('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    if (res.ok) {
      const data = (await res.json()) as { message: ChatMessage };
      setChatMessages((prev) =>
        prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message],
      );
      for (const cb of chatBubbleListenersRef.current) {
        cb(data.message);
      }
    }
  };

  const handleCreateRoom = async (name: string): Promise<string | null> => {
    const res = await authFetch('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const data = await res.json();
      setGameState(data.state as BootstrapResponse);
      void loadMessages();
      return data.room.code as string;
    }
    return null;
  };

  const handleJoinRoom = async (code: string) => {
    const res = await authFetch('/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error ?? 'Código no válido.', 'err');
      return;
    }
    setGameState(data.state as BootstrapResponse);
    void loadMessages();
  };

  // 1. Loading screen
  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0C0F17] text-white p-6 relative overflow-hidden select-none">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,168,83,0.15)_0%,transparent_70%)]" />
        <div className="relative z-10 flex flex-col items-center space-y-6 text-center max-w-md">
          {/* Glowing Diamond Emblem Logo */}
          <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-amber-600 via-yellow-500 to-amber-300 opacity-35 blur-xl animate-pulse" />
            <div className="relative w-full h-full rounded-3xl bg-gradient-to-br from-[#1E293B] via-[#0F172A] to-black border-2 border-amber-400/60 shadow-2xl flex items-center justify-center rotate-45">
              <span className="font-display text-4xl sm:text-5xl font-black text-amber-300 drop-shadow-[0_0_15px_rgba(251,191,36,0.8)] -rotate-45">
                ◆
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.3em] text-amber-400">
              Grand Theft Auto
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-wider text-white uppercase drop-shadow-md">
              Alcalá de los Gazules
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 font-medium tracking-wide">
              Abriendo las puertas del gran imperio andaluz…
            </p>
          </div>

          <div className="w-48 h-1.5 rounded-full bg-slate-800 border border-slate-700 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 animate-pulse w-3/4 rounded-full" />
          </div>
        </div>
      </div>
    );
  }

  // 2. Sign-in hero screen
  if (!activeUid) {
    return (
      <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#F7F3EB] flex flex-col">
        <OfflineIndicator />
        <main className="flex-1 flex flex-col lg:flex-row items-stretch lg:h-[calc(100vh-28px)]">
          <div className="relative flex-1 min-h-[350px] lg:min-h-0 lg:h-full bg-[#121814] flex items-center justify-center p-2 lg:p-4 overflow-hidden">
            <img
              src={GAME_ASSETS.heroPanorama}
              alt="Alcalá de los Gazules ilustrado en 2.5D"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain max-h-full"
            />
          </div>

          <div className="w-full lg:w-[440px] bg-white p-5 sm:p-7 flex flex-col justify-center gap-3.5 border-t lg:border-t-0 lg:border-l border-[#E7E0D3] lg:h-full lg:overflow-y-auto">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#C2522C]">
                GTA Alcalá de los Gazules · Multijugador online · Cádiz
              </div>
              <h1 className="hidden lg:block font-display text-2xl sm:text-3xl font-bold text-[#241E1A] leading-tight">
                GTA ALCALÁ DE LOS GAZULES
              </h1>
              <p className="text-xs sm:text-sm text-[#4F443A] leading-normal">
                El objetivo principal es convertirte en el rey del pueblo: <strong>quien consiga más propiedades y conquiste el majestuoso Castillo de 15 millones de GZC es quien gana la partida</strong>. Explora el vasto mapa en 3D y 2.5D, atiende Mercadona, pica oro en la Mina, surfea en la Playa e invierte en tu clan.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[11px] text-[#4F443A]">
              <div className="rounded-xl bg-[#F7F3EB] p-2.5">
                <strong className="text-[#241E1A] block">6 zonas reales</strong>
                Plaza Alta, Alameda, SAFA y más
              </div>
              <div className="rounded-xl bg-[#F7F3EB] p-2.5">
                <strong className="text-[#241E1A] block">7 clanes de Alcalá</strong>
                Corzos, Alcornoque, Águila Imperial y más
              </div>
              <div className="rounded-xl bg-[#F7F3EB] p-2.5">
                <strong className="text-[#241E1A] block">Negocios + Renta</strong>
                Guardada en servidor persistente
              </div>
              <div className="rounded-xl bg-[#F7F3EB] p-2.5">
                <strong className="text-[#241E1A] block">100% ficticio</strong>
                Sin dinero real ni pagos
              </div>
            </div>

            <div className="space-y-2.5 pt-0.5">
              {demoAvailable && (
                <button
                  onClick={handleEnterDemo}
                  className="w-full py-3 px-4 rounded-xl bg-[#C2522C] text-white text-xs sm:text-sm font-bold hover:bg-[#A64220] transition shadow-sm min-h-[44px]"
                >
                  Entrar en modo demo (local)
                </button>
              )}
              <button
                onClick={() => void handleSignIn()}
                disabled={signingIn}
                className={`w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-bold disabled:opacity-60 transition shadow-sm min-h-[44px] ${
                  demoAvailable
                    ? 'bg-white text-[#241E1A] border border-[#D8CFC0] hover:bg-[#F7F3EB]'
                    : 'bg-[#C2522C] text-white hover:bg-[#A64220]'
                }`}
              >
                {signingIn ? 'Abriendo Google…' : 'Entrar con Google'}
              </button>
              {authError && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#E7B5A5] bg-[#FDF1EC] px-3 py-2 text-xs text-[#8A2F16] leading-relaxed"
                >
                  {authError}
                </p>
              )}
              <div className="flex items-center justify-center">
                <PWAInstallButton />
              </div>
            </div>

            <p className="text-[11px] text-center text-[#7B6956]">
              «El Castillo no se compra con cuatro monedas, criatura».
            </p>
          </div>
        </main>
      </div>
    );
  }

  // 3. Authenticated loading / error state
  if (!gameState) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0C0F17] text-white p-6 relative overflow-hidden select-none">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,168,83,0.18)_0%,transparent_75%)]" />
        <div className="relative z-10 flex flex-col items-center space-y-6 text-center max-w-md">
          {/* Animated Cycling Logo Emblem */}
          <div className="relative w-28 h-28 flex items-center justify-center">
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-amber-600 via-yellow-500 to-amber-300 opacity-40 blur-xl animate-pulse" />
            <div className="relative w-full h-full rounded-3xl bg-gradient-to-br from-[#1E293B] via-[#0F172A] to-black border-2 border-amber-400/70 shadow-2xl flex items-center justify-center rotate-45 transform transition-transform duration-700 hover:scale-105">
              <span className="font-display text-4xl font-black text-amber-300 drop-shadow-[0_0_15px_rgba(251,191,36,0.9)] -rotate-45 animate-bounce">
                ◆
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.35em] text-amber-400">
              Grand Theft Auto
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-wider text-white uppercase drop-shadow-lg">
              Alcalá de los Gazules
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 font-medium tracking-wide">
              {bootError ? bootError : 'Sincronizando partida y conectando con el servidor…'}
            </p>
          </div>

          {bootError ? (
            <button
              onClick={() => void loadBootstrap()}
              className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black uppercase tracking-wider transition shadow-lg"
            >
              Reintentar Conexión
            </button>
          ) : (
            <div className="w-56 h-2 rounded-full bg-slate-800 border border-slate-700 overflow-hidden shadow-inner">
              <div className="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 animate-pulse w-4/5 rounded-full" />
            </div>
          )}
        </div>
      </div>
    );
  }

  const navItems: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'mapa', label: 'Mapa', icon: <MapIcon className="w-5 h-5" /> },
    { id: 'negocios', label: 'Negocios', icon: <Building2 className="w-5 h-5" /> },
    { id: 'salon', label: 'Salón', icon: <Dices className="w-5 h-5" /> },
    { id: 'clanes', label: 'Clanes', icon: <Shield className="w-5 h-5" /> },
    { id: 'tienda', label: 'Tienda', icon: <ShoppingBag className="w-5 h-5" /> },
    { id: 'misiones', label: 'Misiones', icon: <Target className="w-5 h-5" /> },
    { id: 'ranking', label: 'Ranking', icon: <Trophy className="w-5 h-5" /> },
  ];
  const canAccessAdmin = Boolean(
    (gameState.user.isAdmin && isAuriAdminEmail(gameState.user.email)) ||
      (demoSession && gameState.user.isAdmin),
  );
  if (canAccessAdmin) {
    navItems.push({ id: 'admin', label: 'Admin', icon: <ShieldAlert className="w-5 h-5" /> });
  }

  return (
    <div className="h-screen flex flex-col bg-[#F7F3EB] overflow-hidden">
      <OfflineIndicator />

      {/* Top HUD bar (oculto dentro de una parcela ganadera para maximizar el mundo 3D) */}
      {!(inLivestockMode && tab === 'mapa') && (
      <header className="h-14 shrink-0 bg-white border-b border-[#E7E0D3] px-2 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-3 z-30 touch-manipulation">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
          <div className="flex flex-col leading-tight select-none shrink-0" title="GTA - Alcalá de los Gazules">
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-black uppercase tracking-[0.18em] sm:tracking-[0.25em] text-[#C2522C] whitespace-nowrap">GTA -</span>
              <WorldClockBadge ambientActive={tab === 'mapa'} />
            </div>
            <span className="font-display text-[15px] sm:text-lg font-black tracking-wide sm:tracking-wider text-[#241E1A] uppercase">Alcalá</span>
          </div>
          <span className="hidden md:inline text-xs text-[#6B5B45] truncate">
            {gameState.profile.nickname} · Nv.{gameState.profile.level} · {gameState.profile.title}
            {gameState.clan ? ` · ${gameState.clan.name}` : ''}
          </span>
        </div>

        {/* Desktop nav */}
        <nav className="hidden lg:flex items-center gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                sfx.tap();
                setTab(item.id);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#241E1A] text-white'
                  : 'text-[#5C4F42] hover:bg-[#F7F3EB]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Currency & utility controls */}
        <div className="flex items-center justify-end gap-1 sm:gap-2 shrink-0 ml-auto">
          {/* Active online players dropdown (LEFT) */}
          {(() => {
            const distinctOtherPlayers = Array.from(
              new Map(
                onlinePlayers
                  .filter((op) => op.uid !== activeUid && op.userId !== gameState.profile.userId)
                  .map((op) => [op.userId || op.uid, op]),
              ).values(),
            );
            const totalOnlineCount = distinctOtherPlayers.length + 1;

            return (
              <div className="relative shrink-0">
                <button
                  onClick={() => setOnlineDropdownOpen(!onlineDropdownOpen)}
                  className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 h-[32px] sm:h-[34px] rounded-lg sm:rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] sm:text-xs font-bold hover:bg-emerald-100 transition shadow-xs whitespace-nowrap"
                  title="Jugadores activos en línea"
                >
                  <span className="relative flex h-1.5 w-1.5 sm:h-2 sm:w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-emerald-500" />
                  </span>
                  <span className="text-xs sm:text-sm leading-none">👥</span>
                  <span>{totalOnlineCount}</span>
                </button>

                {onlineDropdownOpen && (
                  <>
                    {/* Backdrop overlay */}
                    <div
                      className="fixed inset-0 z-40 bg-black/45"
                      onClick={() => setOnlineDropdownOpen(false)}
                    />
                    <div className="fixed top-16 left-1/2 -translate-x-1/2 w-[calc(100vw-24px)] max-w-sm sm:max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                      <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
                          <span className="text-emerald-400">🟢</span>
                          <span>Jugadores en Línea ({totalOnlineCount})</span>
                        </div>
                        <button
                          onClick={() => setOnlineDropdownOpen(false)}
                          className="text-slate-400 hover:text-white text-xs font-bold w-6 h-6 flex items-center justify-center rounded-lg hover:bg-slate-800 transition"
                          aria-label="Cerrar desglose"
                        >
                          ✕
                        </button>
                      </div>

                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 p-2 space-y-1">
                        {/* Self */}
                        <div className="p-2 rounded-xl bg-amber-50/60 border border-amber-200/60 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {gameState.profile.nickname} <span className="text-[10px] text-amber-700 font-medium">(Tú)</span>
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 truncate mt-0.5">
                              {currentActivity ||
                                getWorldAreaActivityLabel(
                                  livePlayerPosRef.current?.x ?? gameState.profile.posX,
                                  livePlayerPosRef.current?.y ?? gameState.profile.posY,
                                )}
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              setTab('mapa');
                              setFocusTarget({ x: gameState.profile.posX, y: gameState.profile.posY, name: gameState.profile.nickname });
                              setOnlineDropdownOpen(false);
                            }}
                            className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold rounded-lg shrink-0 transition"
                          >
                            Ver
                          </button>
                        </div>

                        {/* Remote players */}
                        {distinctOtherPlayers.length === 0 ? (
                          <div className="py-4 text-center text-xs text-slate-400 italic">
                            No hay otros jugadores conectados en este momento. ¡Pronto se unirán más vecinos!
                          </div>
                        ) : (
                          distinctOtherPlayers.map((op) => (
                            <div key={op.uid} className="p-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-2 transition">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                                  <span className="text-xs font-bold text-slate-900 truncate">
                                    {op.nickname || op.username}
                                  </span>
                                  {op.clanSlug && (
                                    <span
                                      className="text-[9px] font-bold px-1.5 py-0.5 rounded text-white"
                                      style={{ backgroundColor: op.clanColor || '#241E1A' }}
                                    >
                                      {op.clanSlug}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {op.activity || getWorldAreaActivityLabel(op.posX, op.posY)}
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  setTab('mapa');
                                  setFocusTarget({ x: op.posX, y: op.posY, name: op.nickname || op.username });
                                  setOnlineDropdownOpen(false);
                                }}
                                className="px-2.5 py-1 bg-slate-900 hover:bg-black text-white text-[10px] font-bold rounded-lg shrink-0 transition"
                                title="Ir hacia la ubicación de este jugador"
                              >
                                Ir 📍
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* Money button (RIGHT) */}
          {(() => {
            const cash = Number(gameState.wallet.balance ?? 0);
            const vault = Number(gameState.wallet.vaultBalance ?? 0);
            const total = cash + vault;
            const fmtShort = (n: number) =>
              Math.abs(n) >= 1_000_000
                ? `${(n / 1_000_000).toFixed(1).replace('.', ',')}M`
                : Math.abs(n) >= 10_000
                  ? `${Math.round(n / 1_000)}k`
                  : n.toLocaleString('es-ES');
            return (
              <button
                onClick={() => setTab('negocios')}
                className="flex items-center gap-1 sm:gap-2 rounded-lg sm:rounded-xl bg-[#FDF6E7] border border-[#E7D4A3] px-1.5 sm:px-2.5 h-[32px] sm:h-[36px] font-mono-num whitespace-nowrap shrink-0"
                title={`Total: ${total.toLocaleString('es-ES')} GZC · Efectivo: ${cash.toLocaleString('es-ES')} GZC · Caja fuerte: ${vault.toLocaleString('es-ES')} GZC`}
              >
                <div className="flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[#6E4D08] leading-none">
                  <Coins className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#B88414] shrink-0" />
                  <span className="sm:hidden">{fmtShort(total)}</span>
                  <span className="hidden sm:inline">{total.toLocaleString('es-ES')} GZC</span>
                </div>
                <span className="h-4 sm:h-5 w-px bg-[#E7D4A3] shrink-0" aria-hidden="true" />
                <div className="flex flex-col justify-center leading-[1.06] text-[8.5px] sm:text-[9px] font-bold text-left">
                  <span className="text-emerald-800">
                    Ef: <span className="sm:hidden">{fmtShort(cash)}</span>
                    <span className="hidden sm:inline">{cash.toLocaleString('es-ES')}</span>
                  </span>
                  <span className="text-amber-800">
                    Cj: <span className="sm:hidden">{fmtShort(vault)}</span>
                    <span className="hidden sm:inline">{vault.toLocaleString('es-ES')}</span>
                  </span>
                </div>
              </button>
            );
          })()}

          <PWAInstallButton compact />

          <button
            type="button"
            onClick={() => {
              sfx.tap();
              setSettingsOpen(true);
            }}
            className="w-7 h-8 sm:w-9 sm:h-9 rounded-lg hover:bg-[#F7F3EB] text-[#5C4F42] flex items-center justify-center transition shrink-0"
            aria-label="Ajustes"
            title="Ajustes"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={() => void handleLogout()}
            className="w-7 h-8 sm:w-9 sm:h-9 rounded-lg hover:bg-[#F7F3EB] text-[#5C4F42] flex items-center justify-center shrink-0"
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>
      )}

      {/* Main viewport (MapWorkspace stays mounted so switching tabs never resets position or vehicle) */}
      <main className="flex-1 min-h-0 overflow-hidden relative">
        <div
          className={`absolute inset-0 ${
            tab === 'mapa' ? 'visible opacity-100 pointer-events-auto' : 'invisible opacity-0 pointer-events-none'
          }`}
        >
          <MapWorkspace
            profile={gameState.profile}
            wallet={gameState.wallet}
            properties={gameState.properties}
            chests={gameState.chests}
            clanChest={gameState.clanChest}
            clanCosmetics={gameState.clanCosmetics}
            myClanName={gameState.clan?.name ?? null}
            myClanColor={gameState.clan?.color ?? null}
            passiveItems={gameState.passiveItems}
            fishInventory={gameState.fishInventory}
            fishingGear={gameState.fishingGear}
            huntInventory={gameState.huntInventory ?? []}
            huntingGear={gameState.huntingGear}
            cars={gameState.cars ?? []}
            platformerProgress={gameState.platformerProgress}
            myUid={activeUid}
            coopRooms={coopRooms}
            remotePlayers={onlinePlayers}
            humorQuotes={gameState.humorQuotes}
            busyKey={busyKey}
            focusProperty={focusProp}
            onFocusHandled={() => setFocusProp(null)}
            focusTarget={focusTarget}
            onFocusTargetHandled={() => setFocusTarget(null)}
            isActive={tab === 'mapa'}
            externalPaused={Boolean(safehouseProp || visitingHouse)}
            activityLabel={currentActivity}
            onModalActivityChange={setModalActivity}
            onRegisterFlush={(fn) => {
              mapFlushRef.current = fn;
            }}
            onMoveEmit={handleMoveEmit}
            onWalkSecond={handleWalkSecond}
            onNpcKilled={handleNpcKilled}
            onOpenChest={handleOpenChest}
            onOpenClanChest={handleOpenClanChest}
            onCompletePlatformerLevel={handleCompletePlatformerLevel}
            onSendCoopMessage={sendCoopMessage}
            onSubscribeCoop={subscribeCoopMessages}
            onSubscribeMine={subscribeMineMessages}
            onSubscribeAreaSur={subscribeAreaSurMessages}
            onSubscribeFishing={subscribeFishingMessages}
            onSubscribeRace={subscribeRaceMessages}
            pendingRaceRoomId={pendingRaceRoomId}
            onClearPendingRaceRoom={() => setPendingRaceRoomId(null)}
            onSubscribeShark={subscribeSharkMessages}
            onBuyProperty={(id) => void handleBuyProperty(id)}
            onUpgradeProperty={(id) => void handleUpgradeProperty(id)}
            onSetSafehouse={(id) => void handleSetSafehouse(id)}
            onEnterSafehouse={handleEnterSafehouse}
            onVisitHouse={(uid, pid) => void handleVisitHouse(uid, pid)}
            onSellPollen={handleSellPollen}
            onBuyCar={handleBuyCar}
            onSelectCar={handleSelectCar}
            onServiceCar={handleServiceCar}
            onCollectIncome={() => void handleCollectIncome()}
            onOpenSalon={() => setTab('salon')}
            shopItems={gameState.shopItems}
            onBuyShopItem={(id) => void handleBuyShopItem(id)}
            onEquipShopItem={(id) => void handleEquipShopItem(id)}
            onUnequipShopItem={(id) => void handleUnequipShopItem(id)}
            onPlayerDied={handlePlayerDied}
            onSendCombatMessage={sendCoopMessage}
            onSubscribeCombat={subscribeCombatMessages}
            onSubscribeRemoteMove={subscribePresenceMoves}
            onSendChatMessage={handleSendMessage}
            onSubscribeChat={subscribeChatMessages}
            onConsumeAmmo={() => {
              setGameState((prev) =>
                prev
                  ? {
                      ...prev,
                      profile: {
                        ...prev.profile,
                        ammo: Math.max(0, (prev.profile.ammo ?? 0) - 1),
                      },
                    }
                  : prev,
              );
              void authFetch('/api/combat/ammo/consume', {
                method: 'POST',
                body: JSON.stringify({ count: 1 }),
              });
            }}
            onApplyState={(nextState) =>
              setGameState(() => {
                if (livePlayerPosRef.current) {
                  nextState.profile.posX = livePlayerPosRef.current.x;
                  nextState.profile.posY = livePlayerPosRef.current.y;
                }
                return nextState;
              })
            }
            onGearStateSync={(nextGear) =>
              setGameState((prev) => (prev ? { ...prev, fishingGear: nextGear } : prev))
            }
            onHuntGearSync={(nextGear) =>
              setGameState((prev) => (prev ? { ...prev, huntingGear: nextGear } : prev))
            }
            onRefreshState={() => void loadBootstrap()}
            onNotify={(text) => showToast(text, 'ok')}
            showUpdateTab={showUpdateTab}
            onOpenUpdates={() => setShowPatchNotes(true)}
            onLivestockModeChange={setInLivestockMode}
          />
        </div>
        {tab !== 'mapa' && (
          <div className="relative z-10 h-full overflow-y-auto bg-[#F7F3EB] px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-8">
            <div className="max-w-6xl mx-auto">
              <Suspense
                fallback={
                  <div className="py-12 text-center text-sm font-medium text-[#6B5B45]">
                    Cargando panel...
                  </div>
                }
              >
              {tab === 'negocios' && (
                <PropertiesPanel
                  profile={gameState.profile}
                  wallet={gameState.wallet}
                  properties={gameState.properties}
                  passiveItems={gameState.passiveItems}
                  busyKey={busyKey}
                  onBuyProperty={(id) => void handleBuyProperty(id)}
                  onUpgradeProperty={(id) => void handleUpgradeProperty(id)}
                  onBuyPassiveItem={(id) => void handleBuyPassiveItem(id)}
                  onCollectIncome={() => void handleCollectIncome()}
                  onFocusOnMap={(prop) => {
                    setFocusProp(prop);
                    setTab('mapa');
                  }}
                  onSetSafehouse={(id) => void handleSetSafehouse(id)}
                  onEnterSafehouse={handleEnterSafehouse}
                  onVisitHouse={(uid, pid) => void handleVisitHouse(uid, pid)}
                  onNotify={(text) => showToast(text, 'info')}
                />
              )}

              {tab === 'salon' && (
                <SalonPanel
                  wallet={gameState.wallet}
                  gameConfig={gameState.gameConfig}
                  onResult={handleSalonPlay}
                  onRefreshState={() => void loadBootstrap()}
                />
              )}

              {tab === 'clanes' && (
                <ClansPanel
                  clans={gameState.clans}
                  myClan={gameState.clan}
                  clanMembership={gameState.clanMembership}
                  wallet={gameState.wallet}
                  currentUserId={gameState.profile.userId}
                  busyKey={busyKey}
                  onJoinClan={(id) => void handleJoinClan(id)}
                  onLeaveClan={handleLeaveClan}
                  onContributeClan={handleContributeClan}
                />
              )}

              {tab === 'tienda' && (
                <ShopPanel
                  profile={gameState.profile}
                  wallet={gameState.wallet}
                  shopItems={gameState.shopItems}
                  passiveItems={gameState.passiveItems}
                  busyKey={busyKey}
                  onBuyShopItem={(id) => void handleBuyShopItem(id)}
                  onEquipShopItem={(id) => void handleEquipShopItem(id)}
                  onBuyPassiveItem={(id) => void handleBuyPassiveItem(id)}
                />
              )}

              {tab === 'misiones' && (
                <MissionsPanel
                  missions={gameState.missions}
                  events={gameState.events}
                  dailyAvailable={gameState.dailyAvailable}
                  busyKey={busyKey}
                  onClaimMission={(id) => void handleClaimMission(id)}
                  onClaimDaily={() => void handleClaimDaily()}
                />
              )}

              {tab === 'ranking' && (
                <SocialRankingPanel
                  profile={gameState.profile}
                  onlinePlayers={onlinePlayers}
                  chatMessages={chatMessages}
                  onSendMessage={handleSendMessage}
                  onJoinRoom={handleJoinRoom}
                  onCreateRoom={handleCreateRoom}
                  onVisitHouse={(uid) => void handleVisitHouse(uid)}
                />
              )}

              {tab === 'admin' && canAccessAdmin && (
                <AdminPanel onRefreshGame={() => void loadBootstrap()} />
              )}
              </Suspense>
            </div>
          </div>
        )}
      </main>

      {/* Mobile bottom tab bar (oculto dentro de una parcela ganadera) */}
      {!(inLivestockMode && tab === 'mapa') && (
        <nav className="lg:hidden h-16 pb-safe shrink-0 bg-white border-t border-[#E7E0D3] flex items-center justify-around overflow-x-auto px-1 z-30 touch-manipulation">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  sfx.tap();
                  setTab(item.id);
                }}
                className={`flex flex-col items-center justify-center min-w-[48px] h-12 rounded-xl transition ${
                  active ? 'text-[#C2522C]' : 'text-[#6B5B45]'
                }`}
              >
                {item.icon}
                <span className="text-[10px] font-semibold mt-0.5 leading-none">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <Suspense fallback={null}>
      {/* Onboarding modal */}
      {!gameState.profile.onboardingDone && (
        <OnboardingModal
          profile={gameState.profile}
          clans={gameState.clans}
          onSave={handleSaveOnboarding}
        />
      )}

      {/* Fullscreen Safehouse / Home interior modal */}
      {Boolean(safehouseProp) && (
        <SafehouseModal
          open={Boolean(safehouseProp)}
          property={safehouseProp}
          initialView={safehouseView}
          profile={gameState.profile}
          wallet={gameState.wallet}
          growPots={gameState.growPots ?? []}
          cars={gameState.cars ?? []}
          busyKey={busyKey}
          onClose={() => {
            setSafehouseProp(null);
            setSafehouseView('hub');
            setTab('mapa');
          }}
          onPlantPot={handlePlantPot}
          onWaterPot={handleWaterPot}
          onHarvestPot={handleHarvestPot}
          onSelectCar={handleSelectCar}
          onUpgradeCar={handleUpgradeCar}
          onServiceCar={handleServiceCar}
          onDepositVault={handleDepositVault}
          onWithdrawVault={handleWithdrawVault}
          onPurchaseDecor={handlePurchaseSafehouseDecor}
          onRenameProperty={handleRenameProperty}
          myUid={activeUid}
          onSendWs={sendCoopMessage}
          onSubscribeSafehouse={subscribeSafehouseMessages}
        />
      )}

      {/* Fullscreen Read-Only Guest Visit Safehouse Modal */}
      {Boolean(visitingHouse) && visitingHouse && (
        <SafehouseModal
          open={Boolean(visitingHouse)}
          readOnly
          guestOwnerName={visitingHouse.ownerName}
          guestLayout={visitingHouse.layout}
          property={{
            id: visitingHouse.propertyId ?? -visitingHouse.ownerUserId,
            slug: `guest-${visitingHouse.ownerUserId}`,
            name: visitingHouse.propertyName,
            zone: 'centro',
            category: 'Vivienda',
            description: 'Casa visitada como invitado',
            humorTag: '',
            basePrice: 0,
            effectivePrice: 0,
            baseIncomePerHour: 0,
            currentIncomePerHour: 0,
            prestigeReward: 0,
            unlockLevel: 1,
            imageKey: 'casa',
            mapX: 0,
            mapY: 0,
            width: 0,
            height: 0,
            ownerUserId: visitingHouse.ownerUserId,
            ownerName: visitingHouse.ownerName,
            ownerClanSlug: null,
            ownerClanColor: null,
            level: 1,
            totalInvested: 0,
            upgradeCost: null,
          }}
          initialView="hub"
          profile={gameState.profile}
          wallet={gameState.wallet}
          growPots={[]}
          cars={[]}
          busyKey={null}
          onClose={() => setVisitingHouse(null)}
          onPlantPot={async () => {}}
          onWaterPot={async () => {}}
          onHarvestPot={async () => null}
          myUid={activeUid}
          onSendWs={sendCoopMessage}
          onSubscribeSafehouse={subscribeSafehouseMessages}
        />
      )}

      {/* Settings modal */}
      {settingsOpen && (
        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onOpenPatchNotes={() => setShowPatchNotes(true)}
        />
      )}

      {/* Automatic non-intrusive install banner when device supports installation */}
      <AutoPWAInstallBanner />

      {/* Patch Notes / What's New Popup */}
      {showPatchNotes && (
        <PatchNotesModal
          onClose={() => {
            try {
              localStorage.setItem('alcala_seen_patch', getUpdateDismissToken());
            } catch {
              // ignore
            }
            setShowPatchNotes(false);
            setShowUpdateTab(false);
          }}
        />
      )}
      </Suspense>

      {/* Global Carrera Online room invite banner (visible above all modals) */}
      {raceInviteNotice && (
        <div
          key={`race-invite-${raceInviteNotice.id}`}
          role="alert"
          aria-live="assertive"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[10000] w-[min(92vw,420px)] rounded-2xl border-2 border-emerald-400 bg-slate-950/95 px-3.5 py-2.5 text-white shadow-2xl flex items-center justify-between gap-3"
        >
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 animate-ping" />
            <div className="min-w-0">
              <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300 leading-none">
                Carrera Online · Sala abierta
              </div>
              <div className="text-xs font-bold text-white truncate mt-0.5">
                <span className="text-amber-300">{raceInviteNotice.room.hostName}</span> te invita ({raceInviteNotice.room.members.length}/{raceInviteNotice.room.maxPlayers})
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                const roomId = raceInviteNotice.room.roomId;
                setRaceInviteNotice(null);
                if (raceInviteTimerRef.current) {
                  window.clearTimeout(raceInviteTimerRef.current);
                }
                setTab('mapa');
                setPendingRaceRoomId(roomId);
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] uppercase tracking-wide shadow transition active:scale-95"
            >
              Unirse
            </button>
            <button
              type="button"
              onClick={() => {
                setRaceInviteNotice(null);
                if (raceInviteTimerRef.current) {
                  window.clearTimeout(raceInviteTimerRef.current);
                }
              }}
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center text-xs font-bold"
              aria-label="Cerrar aviso"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Global player-joined notification (visible above all modals for ~3.8s) */}
      {joinNotice && !raceInviteNotice && (
        <div
          key={joinNotice.id}
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-[9999] max-w-[90vw] rounded-2xl border border-emerald-400/70 bg-[#162219] px-4 py-2.5 text-xs font-extrabold text-white shadow-2xl flex items-center gap-2.5"
        >
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/30"
            style={{ backgroundColor: joinNotice.clanColor || '#34D399' }}
          />
          <span className="truncate">
            <span className="text-emerald-300">{joinNotice.name}</span> se ha conectado al mundo
          </span>
        </div>
      )}

      {/* Toast notification */}
      {toast && (
        <div
          className={`fixed top-16 right-4 z-[9990] max-w-xs rounded-xl px-4 py-3 text-xs font-semibold shadow-xl border ${
            toast.tone === 'ok'
              ? 'bg-[#3F5A36] text-white border-[#32492B]'
              : toast.tone === 'err'
                ? 'bg-[#9B1C1C] text-white border-[#7F1D1D]'
                : 'bg-[#241E1A] text-white border-[#3B302A]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
