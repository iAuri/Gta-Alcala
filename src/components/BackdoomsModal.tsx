import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Coins,
  DoorOpen,
  EyeOff,
  Footprints,
  KeyRound,
  LogOut,
  RotateCcw,
  Skull,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  BACKDOOMS_ESCAPE_BONUS_GZC,
  BACKDOOMS_NAME,
  BACKDOOMS_NORMAL_CHEST_GZC,
  generateBackdoomsMap,
  type BackdoomsDayInfo,
} from '../shared/backdooms.ts';
import {
  BackdoomsEngine,
  type BackdoomsMonsterId,
  type BackdoomsPrompt,
} from '../game/BackdoomsEngine.ts';
import { VirtualJoystick } from './VirtualJoystick.tsx';

type BackdoomsPhase = 'loading' | 'intro' | 'briefing' | 'playing' | 'dead' | 'victory';

interface BackdoomsStateResponse {
  ok: boolean;
  dayInfo: BackdoomsDayInfo;
  openedChestIds: string[];
  totalChests: number;
  normalChestGzc: number;
  escapeBonusGzc?: number;
  hasKey: boolean;
  escapedToday: boolean;
  earnedToday: number;
  balance: number;
  vaultBalance?: number;
  totalBalance?: number;
}

interface BackdoomsOpenChestResponse {
  ok: boolean;
  saved?: boolean;
  alreadyOpened: boolean;
  rewardGzc: number;
  isKeyChest: boolean;
  hasKey: boolean;
  openedChestIds?: string[];
  earnedToday?: number;
  balance: number;
  vaultBalance?: number;
  totalBalance?: number;
}

interface BackdoomsEscapeResponse {
  ok: boolean;
  firstEscapeToday: boolean;
  bonusGzc: number;
  earnedToday?: number;
  balance: number;
  vaultBalance?: number;
  totalBalance?: number;
}

interface BackdoomsModalProps {
  open: boolean;
  balance: number;
  onClose: () => void;
  onBalanceSync?: (nextBalance: number) => void;
  onNotify?: (text: string) => void;
}

const INTRO_VIDEO_SRC = '/assets/backdooms-intro.mp4';

async function backdoomsApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

function formatResetCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

function formatElapsed(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const BackdoomsModal: React.FC<BackdoomsModalProps> = ({
  open,
  balance,
  onClose,
  onBalanceSync,
  onNotify,
}) => {
  const [phase, setPhase] = useState<BackdoomsPhase>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dayInfo, setDayInfo] = useState<BackdoomsDayInfo | null>(null);
  const [openedChestIds, setOpenedChestIds] = useState<string[]>([]);
  const [totalChests, setTotalChests] = useState<number>(19);
  const [hasKey, setHasKey] = useState(false);
  const [escapedToday, setEscapedToday] = useState(false);
  const [earnedToday, setEarnedToday] = useState(0);
  const [localBalance, setLocalBalance] = useState(balance);
  const [countdownMs, setCountdownMs] = useState(0);
  const [runElapsedSec, setRunElapsedSec] = useState(0);
  const [escapeBonusEarned, setEscapeBonusEarned] = useState(0);

  // Video intro state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoMuted, setVideoMuted] = useState(false);
  const [videoFitCover, setVideoFitCover] = useState(true);

  // In-game HUD state
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BackdoomsEngine | null>(null);
  const [muted, setMuted] = useState(false);
  const [prompt, setPrompt] = useState<BackdoomsPrompt>(null);
  const [danger, setDanger] = useState({ level: 0, chasing: false });
  const [dualDanger, setDualDanger] = useState({ doom: 0, wire: 0, chasing: false });
  const [isHiding, setIsHiding] = useState(false);
  const [lockerDanger, setLockerDanger] = useState(false);
  const [killerId, setKillerId] = useState<BackdoomsMonsterId>('doom');
  const [stamina, setStamina] = useState(1);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [keyBannerText, setKeyBannerText] = useState<string | null>(null);
  const [mobileSprint, setMobileSprint] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [runToast, setRunToast] = useState<string | null>(null);

  // Refs synced for engine callbacks
  const openedRef = useRef<string[]>([]);
  openedRef.current = openedChestIds;
  const hasKeyRef = useRef(false);
  hasKeyRef.current = hasKey;
  const runStartAtRef = useRef<number>(0);
  const lookTouchIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const toastTimerRef = useRef<number | null>(null);
  const keyBannerTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalBalance(balance);
  }, [balance]);

  useEffect(() => {
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches ||
          /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent)),
    );
  }, []);

  const showRunToast = useCallback((text: string) => {
    setRunToast(text);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setRunToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const showKeyBanner = useCallback((text: string) => {
    setKeyBannerText(text);
    if (keyBannerTimerRef.current !== null) window.clearTimeout(keyBannerTimerRef.current);
    keyBannerTimerRef.current = window.setTimeout(() => {
      setKeyBannerText(null);
      keyBannerTimerRef.current = null;
    }, 6500);
  }, []);

  const onBalanceSyncRef = useRef(onBalanceSync);
  onBalanceSyncRef.current = onBalanceSync;

  // Load daily state from server when modal opens
  useEffect(() => {
    if (!open) {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
      setPhase('loading');
      setErrorMsg(null);
      setPrompt(null);
      setDanger({ level: 0, chasing: false });
      setDualDanger({ doom: 0, wire: 0, chasing: false });
      setIsHiding(false);
      setLockerDanger(false);
      setKillerId('doom');
      setStamina(1);
      setKeyBannerText(null);
      setRunToast(null);
      setMobileSprint(false);
      return;
    }

    let cancelled = false;
    setPhase('loading');
    setErrorMsg(null);
    setVideoMuted(false);

    (async () => {
      try {
        const data = await backdoomsApi<BackdoomsStateResponse>('/api/backdooms/state');
        if (cancelled) return;
        setDayInfo(data.dayInfo);
        setOpenedChestIds(data.openedChestIds ?? []);
        setTotalChests(data.totalChests || 19);
        setHasKey(Boolean(data.hasKey));
        setEscapedToday(Boolean(data.escapedToday));
        setEarnedToday(data.earnedToday || 0);
        const syncedBal = data.totalBalance ?? data.balance;
        setLocalBalance(syncedBal);
        setCountdownMs(Math.max(0, data.dayInfo.msUntilReset ?? (Date.parse(data.dayInfo.nextResetIso) - Date.now())));
        onBalanceSyncRef.current?.(syncedBal);
        setPhase('intro');
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'No se pudo cargar Las BackDooms.';
        setErrorMsg(msg);
        setPhase('briefing');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  // Countdown tick toward 10:00 Europe/Madrid reset
  useEffect(() => {
    if (!open || !dayInfo) return;
    const id = window.setInterval(() => {
      setCountdownMs(Math.max(0, Date.parse(dayInfo.nextResetIso) - Date.now()));
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, dayInfo]);

  // Try playing intro video unmuted; fallback to muted autoplay if browser blocks audio
  useEffect(() => {
    if (!open || phase !== 'intro') return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = 0;
    vid.muted = false;
    const playPromise = vid.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        if (!videoRef.current) return;
        videoRef.current.muted = true;
        setVideoMuted(true);
        videoRef.current.play().catch(() => {
          // If even muted playback fails, advance smoothly to briefing
          setPhase('briefing');
        });
      });
    }
  }, [open, phase]);

  const dailyMap = useMemo(() => {
    if (!dayInfo) return null;
    return generateBackdoomsMap(dayInfo.dayKey);
  }, [dayInfo]);

  // Mount Three.js BackdoomsEngine only while phase === 'playing' (or keep mounted through 'dead' for instant respawn)
  useEffect(() => {
    if (!open || !dailyMap || (phase !== 'playing' && phase !== 'dead')) {
      if (engineRef.current && phase !== 'playing' && phase !== 'dead') {
        engineRef.current.destroy();
        engineRef.current = null;
      }
      return;
    }

    if (engineRef.current || !mountRef.current) return;

    runStartAtRef.current = performance.now();
    const engine = new BackdoomsEngine(
      mountRef.current,
      dailyMap,
      openedRef.current,
      hasKeyRef.current,
      {
        onPromptChange: (next) => setPrompt(next),
        onInteractChest: async (chestId) => {
          try {
            const resp = await backdoomsApi<BackdoomsOpenChestResponse>(
              '/api/backdooms/open-chest',
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ chestId, dayKey: dailyMap.dayKey }),
              },
            );
            if (resp.openedChestIds && Array.isArray(resp.openedChestIds)) {
              setOpenedChestIds(resp.openedChestIds);
            } else {
              setOpenedChestIds((prev) => (prev.includes(chestId) ? prev : [...prev, chestId]));
            }
            if (typeof resp.earnedToday === 'number') {
              setEarnedToday(resp.earnedToday);
            } else if (!resp.alreadyOpened && resp.rewardGzc > 0) {
              setEarnedToday((prev) => prev + resp.rewardGzc);
            }
            const syncedBal = resp.totalBalance ?? resp.balance;
            setLocalBalance(syncedBal);
            onBalanceSyncRef.current?.(syncedBal);
            if (resp.hasKey || resp.isKeyChest) {
              setHasKey(true);
              showKeyBanner('Has encontrado la llave. Ahora vuelve a la entrada.');
            }
            if (!resp.alreadyOpened && resp.rewardGzc > 0) {
              showRunToast(
                resp.isKeyChest
                  ? `¡Llave encontrada! +${resp.rewardGzc} GZC guardados`
                  : `Cofre abierto · +${resp.rewardGzc} GZC guardados`,
              );
            } else if (resp.alreadyOpened && resp.isKeyChest) {
              showKeyBanner('Has encontrado la llave. Ahora vuelve a la entrada.');
            }
            return {
              rewardGzc: resp.rewardGzc,
              isKeyChest: resp.isKeyChest,
              alreadyOpened: resp.alreadyOpened,
            };
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'No se pudo abrir el cofre.';
            showRunToast(msg);
            return null;
          }
        },
        onAttemptEscape: async (doorId) => {
          try {
            const resp = await backdoomsApi<BackdoomsEscapeResponse>('/api/backdooms/escape', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ doorId: doorId ?? 'exit-start', dayKey: dailyMap.dayKey }),
            });
            setEscapedToday(true);
            if (resp.firstEscapeToday && resp.bonusGzc > 0) {
              setEscapeBonusEarned(resp.bonusGzc);
            } else {
              setEscapeBonusEarned(0);
            }
            if (typeof resp.earnedToday === 'number') {
              setEarnedToday(resp.earnedToday);
            } else if (resp.firstEscapeToday && resp.bonusGzc > 0) {
              setEarnedToday((prev) => prev + resp.bonusGzc);
            }
            const syncedBal = resp.totalBalance ?? resp.balance;
            setLocalBalance(syncedBal);
            onBalanceSyncRef.current?.(syncedBal);
            setRunElapsedSec((performance.now() - runStartAtRef.current) / 1000);
            setPhase('victory');
            return true;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Necesitas la llave para escapar.';
            showRunToast(msg);
            return false;
          }
        },
        onPlayerKilled: (killer) => {
          setKillerId(killer ?? 'doom');
          setIsHiding(false);
          setLockerDanger(false);
          setRunElapsedSec((performance.now() - runStartAtRef.current) / 1000);
          setMobileSprint(false);
          setPhase('dead');
        },
        onDoomDangerChange: (level, chasing) => setDanger({ level, chasing }),
        onDualDangerChange: (doom, wire, chasing) => setDualDanger({ doom, wire, chasing }),
        onHidingChange: (hiding, dangerNear) => {
          setIsHiding(hiding);
          setLockerDanger(dangerNear);
        },
        onStaminaChange: (val) => setStamina(val),
        onPointerLockChange: (locked) => setPointerLocked(locked),
        onNotify: (text) => showRunToast(text),
      },
    );
    engine.setMuted(muted);
    engine.startAudio();
    engineRef.current = engine;

    if (hasKeyRef.current) {
      showKeyBanner('Ya tienes la llave de hoy. Vuelve a la puerta de entrada.');
    }

    return () => {
      // Engine cleanup is triggered on phase exit/unmount below
    };
  }, [open, dailyMap, phase, showKeyBanner, showRunToast]);

  // Ensure engine is destroyed whenever modal unmounts or closes
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (keyBannerTimerRef.current !== null) window.clearTimeout(keyBannerTimerRef.current);
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
    };
  }, []);

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  };

  const handleRetrySameDay = () => {
    if (!engineRef.current) {
      setPhase('playing');
      return;
    }
    setDanger({ level: 0, chasing: false });
    setDualDanger({ doom: 0, wire: 0, chasing: false });
    setIsHiding(false);
    setLockerDanger(false);
    setPrompt(null);
    setStamina(1);
    setMobileSprint(false);
    runStartAtRef.current = performance.now();
    engineRef.current.respawnSameDay(openedRef.current, hasKeyRef.current);
    setPhase('playing');
  };

  const handleCloseExit = () => {
    if (engineRef.current) {
      engineRef.current.destroy();
      engineRef.current = null;
    }
    onNotify?.('Has salido de Las BackDooms.');
    onClose();
  };

  // Mobile look pad touch handlers
  const handleLookTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchIdRef.current !== null || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    lookTouchIdRef.current = t.identifier;
    lookLastRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchIdRef.current === null || !engineRef.current) return;
    for (let i = 0; i < e.changedTouches.length; i += 1) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchIdRef.current) {
        const dx = t.clientX - lookLastRef.current.x;
        const dy = t.clientY - lookLastRef.current.y;
        lookLastRef.current = { x: t.clientX, y: t.clientY };
        engineRef.current.addTouchLook(dx * 1.45, dy * 1.2);
        break;
      }
    }
  };

  const handleLookTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i += 1) {
      if (e.changedTouches[i].identifier === lookTouchIdRef.current) {
        lookTouchIdRef.current = null;
        break;
      }
    }
  };

  if (!open) return null;

  const modalNode = (
    <div
      className="fixed inset-0 z-[200] h-[100dvh] w-screen overflow-hidden select-none overscroll-none"
      style={{ backgroundColor: '#0c0b06' }}
      role="dialog"
      aria-modal="true"
      aria-label={BACKDOOMS_NAME}
    >
      {/* ---------------- LOADING ---------------- */}
      {phase === 'loading' && (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-4 text-amber-100/90"
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          <div className="h-10 w-10 rounded-full border-2 border-amber-400/25 border-t-amber-300 animate-spin" />
          <p className="text-xs tracking-[0.22em] uppercase text-amber-200/80">
            Accediendo a {BACKDOOMS_NAME}...
          </p>
        </div>
      )}

      {/* ---------------- FULLSCREEN VIDEO INTRO ---------------- */}
      {phase === 'intro' && (
        <div className="relative h-full w-full overflow-hidden bg-[#0b0905]">
          <video
            ref={videoRef}
            src={INTRO_VIDEO_SRC}
            playsInline
            autoPlay
            preload="auto"
            onEnded={() => setPhase('briefing')}
            onError={() => setPhase('briefing')}
            className={`absolute inset-0 h-full w-full object-center ${
              videoFitCover ? 'object-cover' : 'object-contain'
            }`}
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-end gap-2 px-4 sm:px-7"
            style={{
              paddingBottom: 'max(20px, calc(env(safe-area-inset-bottom) + 14px))',
              paddingLeft: 'max(16px, env(safe-area-inset-left))',
              paddingRight: 'max(16px, env(safe-area-inset-right))',
            }}
          >
            <button
              type="button"
              onClick={() => setVideoFitCover((prev) => !prev)}
              className="pointer-events-auto rounded-lg border border-white/20 bg-black/65 px-3 py-2 text-[11px] font-medium text-white/85 transition hover:bg-black/85 min-h-[40px]"
            >
              {videoFitCover ? 'Ver completo' : 'Llenar pantalla'}
            </button>
            {videoMuted && (
              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) {
                    videoRef.current.muted = false;
                    setVideoMuted(false);
                    videoRef.current.play().catch(() => {});
                  }
                }}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-black/70 px-3.5 py-2 text-xs font-medium text-white/90 transition hover:bg-black/90 min-h-[40px]"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Activar sonido
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                videoRef.current?.pause();
                setPhase('briefing');
              }}
              className="pointer-events-auto rounded-lg border border-amber-200/40 bg-black/75 px-4 py-2 text-xs font-semibold tracking-wide text-amber-100 transition hover:border-amber-200/75 hover:bg-black/95 min-h-[40px]"
            >
              Saltar intro
            </button>
          </div>
        </div>
      )}

      {/* ---------------- BRIEFING ---------------- */}
      {phase === 'briefing' && (
        <div
          className="flex h-full w-full items-start sm:items-center justify-center overflow-y-auto overscroll-contain px-3.5 sm:px-8"
          style={{
            background:
              'radial-gradient(circle at 50% 25%, rgba(168,142,58,0.22) 0%, rgba(18,16,8,0.98) 65%)',
            paddingTop: 'max(16px, env(safe-area-inset-top))',
            paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
          }}
        >
          <div
            className="my-auto w-full max-w-lg rounded-2xl border border-amber-300/30 p-4 sm:p-7 shadow-2xl"
            style={{ backgroundColor: 'rgba(20, 18, 10, 0.96)' }}
          >
            <div className="flex items-start justify-between gap-4 border-b border-amber-300/15 pb-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.26em] uppercase text-amber-300/80">
                  Actividad de Terror · 1ª Persona
                </p>
                <h2 className="mt-1 text-2xl sm:text-3xl font-black tracking-tight text-amber-100">
                  {BACKDOOMS_NAME}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCloseExit}
                className="rounded-lg border border-white/15 bg-white/5 p-2 text-amber-100/80 hover:bg-white/10"
                title="Salir"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-4 rounded-xl border border-red-400/40 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100">
                {errorMsg}
              </div>
            )}

            <div className="mt-5 space-y-3 text-sm leading-relaxed text-amber-50/90">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300/90">
                Cómo escapar con las monedas
              </p>
              <div className="grid gap-2.5 text-xs sm:text-[13px]">
                <div className="flex items-start gap-3 rounded-xl border border-amber-300/15 bg-amber-500/5 p-3">
                  <Coins className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    Explora el laberinto amarillo y abre los cofres. Cada cofre te da{' '}
                    <strong className="text-amber-200">{BACKDOOMS_NORMAL_CHEST_GZC} GZC</strong>{' '}
                    guardados al instante en tu cuenta.
                  </span>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-amber-300/15 bg-amber-500/5 p-3">
                  <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    Uno de los cofres más lejanos esconde la{' '}
                    <strong className="text-amber-200">llave de salida</strong>. Abre{' '}
                    <strong className="text-amber-200">cualquiera de las 3 puertas</strong> para
                    escapar y sumar{' '}
                    <strong className="text-amber-200">+{BACKDOOMS_ESCAPE_BONUS_GZC} GZC</strong>.
                  </span>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-emerald-400/20 bg-emerald-950/35 p-3">
                  <Skull className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  <span>
                    <strong className="text-emerald-200">Mr. Doom</strong> y{' '}
                    <strong className="text-amber-200">El Alambre</strong> cazan por separado.
                    Puedes esconderte en los <strong className="text-amber-100">armarios</strong>:
                    verás el pasillo por la rejilla y te protegerán hasta que se marchen.
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-[11px] text-amber-100/80">
              <span>
                Cofres hoy:{' '}
                <strong className="text-amber-200">
                  {openedChestIds.length}/{totalChests}
                </strong>
                {hasKey ? ' · Llave encontrada' : ''}
                {escapedToday ? ' · Escapado hoy' : ''}
              </span>
              <span className="font-mono">
                Nuevo mapa en {formatResetCountdown(countdownMs)}
              </span>
            </div>

            <p className="mt-3 text-[11px] text-amber-200/60">
              PC: WASD mover · Ratón mirar · Shift correr · E interactuar. Móvil: joystick y dedo
              derecho para mirar. El laberinto cambia cada día a las 10:00 (España).
            </p>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                disabled={!dailyMap}
                onClick={() => setPhase('playing')}
                className="flex-1 rounded-xl border border-amber-300/60 bg-amber-400 px-5 py-3 text-sm font-black tracking-wide text-[#1a1506] shadow-lg transition hover:bg-amber-300 disabled:opacity-45"
              >
                {openedChestIds.length > 0 ? 'Continuar en Las BackDooms' : 'Entrar en Las BackDooms'}
              </button>
              <button
                type="button"
                onClick={handleCloseExit}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-semibold text-amber-100/90 transition hover:bg-white/10"
              >
                Volver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- 3D GAME VIEWPORT (mounted for playing & dead) ---------------- */}
      {(phase === 'playing' || phase === 'dead') && (
        <div className="relative h-full w-full overflow-hidden">
          <div ref={mountRef} className="h-full w-full cursor-crosshair touch-none" />

          {/* Dynamic red dread vignette (Mr. Doom) */}
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-200"
            style={{
              opacity: Math.min(0.88, Math.max(dualDanger.doom, danger.level * 0.5) * (dualDanger.chasing ? 0.85 : 0.45)),
              background:
                'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 42%, rgba(125,10,10,0.84) 100%)',
            }}
          />

          {/* Secondary sickly amber-static vignette (El Alambre) */}
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-150"
            style={{
              opacity: Math.min(0.75, dualDanger.wire * (dualDanger.chasing ? 0.72 : 0.34)),
              background:
                'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 48%, rgba(168,128,16,0.58) 100%)',
            }}
          />

          {/* Steel slatted locker-vent peephole overlay: crystal-clear open slits looking out into the hallway */}
          {phase === 'playing' && isHiding && (
            <div className="pointer-events-none absolute inset-0 z-[5]">
              {/* Solid dark steel frame above/below & sides with clean transparent horizontal viewing slats */}
              <div
                className="h-full w-full"
                style={{
                  backgroundImage:
                    'linear-gradient(180deg, rgba(7,9,11,0.96) 0%, rgba(7,9,11,0.96) 16%, rgba(0,0,0,0) 16%, rgba(0,0,0,0) 31%, rgba(7,9,11,0.93) 31%, rgba(7,9,11,0.93) 36%, rgba(0,0,0,0) 36%, rgba(0,0,0,0) 53%, rgba(7,9,11,0.93) 53%, rgba(7,9,11,0.93) 58%, rgba(0,0,0,0) 58%, rgba(0,0,0,0) 75%, rgba(7,9,11,0.96) 75%, rgba(7,9,11,0.96) 100%)',
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  background: lockerDanger
                    ? 'linear-gradient(90deg, rgba(7,9,11,0.96) 0%, rgba(7,9,11,0.96) 8%, rgba(90,10,10,0.22) 15%, rgba(0,0,0,0) 24%, rgba(0,0,0,0) 76%, rgba(90,10,10,0.22) 85%, rgba(7,9,11,0.96) 92%, rgba(7,9,11,0.96) 100%)'
                    : 'linear-gradient(90deg, rgba(7,9,11,0.96) 0%, rgba(7,9,11,0.96) 8%, rgba(0,0,0,0.28) 15%, rgba(0,0,0,0) 24%, rgba(0,0,0,0) 76%, rgba(0,0,0,0.28) 85%, rgba(7,9,11,0.96) 92%, rgba(7,9,11,0.96) 100%)',
                }}
              />
            </div>
          )}

          {/* Subtle warm claustrophobic corners */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 60%, rgba(10,8,2,0.58) 100%)',
            }}
          />

          {/* Subtle desktop center dot */}
          {phase === 'playing' && !isTouchDevice && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: prompt
                    ? 'rgba(253, 224, 71, 0.95)'
                    : 'rgba(254, 243, 199, 0.45)',
                  boxShadow: prompt ? '0 0 8px rgba(250, 204, 21, 0.8)' : 'none',
                }}
              />
            </div>
          )}

          {/* Top-left minimal HUD (safe-area aware for notch/status bar) */}
          {phase === 'playing' && (
            <div
              className="pointer-events-none absolute z-10 flex flex-col gap-1.5 max-w-[66vw] sm:max-w-[260px]"
              style={{
                top: 'max(10px, calc(env(safe-area-inset-top) + 6px))',
                left: 'max(10px, calc(env(safe-area-inset-left) + 6px))',
              }}
            >
              <div
                className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-xl border border-amber-300/25 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-amber-100"
                style={{ backgroundColor: 'rgba(14, 12, 6, 0.8)' }}
              >
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Coins className="h-3.5 w-3.5 shrink-0" />
                  {earnedToday.toLocaleString('es-ES')} GZC
                </span>
                <span className="text-amber-100/45">|</span>
                <span>
                  {openedChestIds.length}/{totalChests}
                </span>
                {hasKey && (
                  <>
                    <span className="text-amber-100/45">|</span>
                    <span className="inline-flex items-center gap-1 text-yellow-300">
                      <KeyRound className="h-3.5 w-3.5 shrink-0" />
                      LLAVE
                    </span>
                  </>
                )}
              </div>
              <div
                className="inline-flex items-center rounded-lg border border-white/10 px-2.5 py-1 text-[10px] sm:text-[11px] leading-tight text-amber-100/85"
                style={{ backgroundColor: 'rgba(14, 12, 6, 0.7)' }}
              >
                {isHiding
                  ? lockerDanger
                    ? 'Estás a salvo dentro · Espera a que se marche'
                    : 'Escondido en el armario · Mira por la rejilla'
                  : hasKey
                    ? 'Busca cualquiera de las 3 puertas de salida'
                    : 'Encuentra cofres, llave secreta y 3 salidas'}
              </div>
            </div>
          )}

          {/* Top-right compact controls (safe-area aware) */}
          {phase === 'playing' && (
            <div
              className="absolute z-20 flex items-center gap-1.5 sm:gap-2"
              style={{
                top: 'max(10px, calc(env(safe-area-inset-top) + 6px))',
                right: 'max(10px, calc(env(safe-area-inset-right) + 6px))',
              }}
            >
              <button
                type="button"
                onClick={handleToggleMute}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/25 text-amber-100/90 transition hover:bg-white/10 active:scale-95"
                style={{ backgroundColor: 'rgba(14, 12, 6, 0.82)' }}
                title={muted ? 'Activar sonido' : 'Silenciar'}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleCloseExit}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-300/25 px-3 text-xs font-semibold text-amber-100/90 transition hover:bg-white/10 active:scale-95"
                style={{ backgroundColor: 'rgba(14, 12, 6, 0.82)' }}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">Salir</span>
              </button>
            </div>
          )}

          {/* Key-found discreet banner */}
          {phase === 'playing' && keyBannerText && (
            <div
              className="pointer-events-none absolute inset-x-0 z-20 flex justify-center px-3"
              style={{ top: 'max(78px, calc(env(safe-area-inset-top) + 70px))' }}
            >
              <div
                className="inline-flex max-w-[92vw] items-center gap-2 rounded-xl border border-yellow-300/60 px-3.5 py-2 text-xs sm:text-sm font-bold text-yellow-100 shadow-lg"
                style={{ backgroundColor: 'rgba(28, 22, 6, 0.92)' }}
              >
                <KeyRound className="h-4 w-4 text-yellow-300 shrink-0" />
                <span>{keyBannerText}</span>
              </div>
            </div>
          )}

          {/* Transient loot/action toast */}
          {phase === 'playing' && runToast && !keyBannerText && (
            <div
              className="pointer-events-none absolute inset-x-0 z-20 flex justify-center px-3"
              style={{ top: 'max(78px, calc(env(safe-area-inset-top) + 70px))' }}
            >
              <div
                className="max-w-[92vw] rounded-xl border border-amber-200/35 px-3.5 py-1.5 text-xs font-semibold text-amber-100"
                style={{ backgroundColor: 'rgba(16, 14, 7, 0.88)' }}
              >
                {runToast}
              </div>
            </div>
          )}

          {/* PC hint when pointer lock isn't active */}
          {phase === 'playing' && !isTouchDevice && !pointerLocked && (
            <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center px-4">
              <span
                className="rounded-lg border border-white/15 px-3 py-1 text-[11px] text-amber-100/75"
                style={{ backgroundColor: 'rgba(10, 9, 4, 0.72)' }}
              >
                Haz clic o arrastra para girar la cámara · ESC libera el ratón
              </span>
            </div>
          )}

          {/* Contextual interact prompt */}
          {phase === 'playing' && prompt && (
            <div
              className="absolute inset-x-0 z-10 flex justify-center px-4 pointer-events-none"
              style={{
                bottom: isTouchDevice
                  ? 'max(148px, calc(env(safe-area-inset-bottom) + 140px))'
                  : '48px',
              }}
            >
              <button
                type="button"
                onClick={() =>
                  prompt.kind === 'locker' && prompt.hiding
                    ? engineRef.current?.exitLocker()
                    : engineRef.current?.triggerInteract()
                }
                className="pointer-events-auto inline-flex max-w-[90vw] items-center gap-2 rounded-xl border border-amber-300/65 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold text-amber-100 shadow-lg transition hover:brightness-110 active:scale-95"
                style={{ backgroundColor: 'rgba(20, 17, 6, 0.92)' }}
              >
                {prompt.kind === 'exit' ? (
                  <DoorOpen className="h-4 w-4 shrink-0 text-amber-300" />
                ) : prompt.kind === 'locker' ? (
                  <EyeOff className="h-4 w-4 shrink-0 text-amber-300" />
                ) : (
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
                )}
                <span>{prompt.label}</span>
                {!isTouchDevice && (
                  <span className="rounded bg-amber-300/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                    E
                  </span>
                )}
              </button>
            </div>
          )}

          {/* Minimal stamina bar (only visible when draining/recharging) */}
          {phase === 'playing' && stamina < 0.98 && (
            <div
              className="pointer-events-none absolute inset-x-0 z-10 flex justify-center"
              style={{ bottom: 'max(18px, calc(env(safe-area-inset-bottom) + 14px))' }}
            >
              <div className="h-1.5 w-32 overflow-hidden rounded-full bg-black/60 border border-white/15">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${Math.round(stamina * 100)}%`,
                    backgroundColor: stamina < 0.25 ? '#ef4444' : '#facc15',
                  }}
                />
              </div>
            </div>
          )}

          {/* Mobile Touch Controls (safe-area aware + full right-half drag look + tap/hold sprint) */}
          {phase === 'playing' && isTouchDevice && (
            <>
              {/* Right half touch-look drag zone */}
              <div
                onTouchStart={handleLookTouchStart}
                onTouchMove={handleLookTouchMove}
                onTouchEnd={handleLookTouchEnd}
                onTouchCancel={handleLookTouchEnd}
                className="absolute inset-y-14 right-0 w-[56%] touch-none"
                aria-label="Girar cámara"
              />
              {/* Left virtual joystick */}
              <div
                className="absolute z-20 touch-none"
                style={{
                  bottom: 'max(8px, env(safe-area-inset-bottom))',
                  left: 'max(4px, env(safe-area-inset-left))',
                }}
              >
                <VirtualJoystick
                  onMove={(dx, dy) => engineRef.current?.setJoystick(dx, dy)}
                />
              </div>
              {/* Right run (tap toggle or hold) & interact buttons */}
              <div
                className="absolute z-20 flex flex-col items-end gap-2.5"
                style={{
                  bottom: 'max(18px, calc(env(safe-area-inset-bottom) + 12px))',
                  right: 'max(16px, calc(env(safe-area-inset-right) + 10px))',
                }}
              >
                {prompt && (
                  <button
                    type="button"
                    onClick={() =>
                      prompt.kind === 'locker' && prompt.hiding
                        ? engineRef.current?.exitLocker()
                        : engineRef.current?.triggerInteract()
                    }
                    className="flex h-12 min-w-[88px] items-center justify-center gap-1.5 rounded-2xl border border-amber-300/85 px-4 text-xs font-black text-[#1c1605] shadow-lg active:scale-95"
                    style={{ backgroundColor: '#facc15' }}
                  >
                    {prompt.kind === 'exit' ? (
                      <DoorOpen className="h-4 w-4 shrink-0" />
                    ) : prompt.kind === 'locker' ? (
                      <EyeOff className="h-4 w-4 shrink-0" />
                    ) : (
                      <Sparkles className="h-4 w-4 shrink-0" />
                    )}
                    {prompt.kind === 'locker' && prompt.hiding ? 'SALIR' : 'USAR'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileSprint((prev) => {
                      const next = !prev;
                      engineRef.current?.setMobileSprint(next);
                      return next;
                    });
                  }}
                  className="flex h-12 min-w-[54px] items-center justify-center gap-1.5 rounded-full border px-3 text-[11px] font-bold shadow-lg transition active:scale-95"
                  style={{
                    backgroundColor: mobileSprint
                      ? 'rgba(250, 204, 21, 0.94)'
                      : 'rgba(18, 16, 8, 0.84)',
                    borderColor: mobileSprint
                      ? 'rgba(253, 224, 71, 0.95)'
                      : 'rgba(253, 224, 71, 0.4)',
                    color: mobileSprint ? '#1a1506' : '#fef3c7',
                  }}
                  title={mobileSprint ? 'Dejar de correr' : 'Correr'}
                >
                  <Footprints className="h-4 w-4 shrink-0" />
                  <span>{mobileSprint ? 'ON' : 'CORRER'}</span>
                </button>
              </div>
            </>
          )}

          {/* ---------------- DEATH OVERLAY ---------------- */}
          {phase === 'dead' && (
            <div
              className="absolute inset-0 flex items-center justify-center p-5"
              style={{ backgroundColor: 'rgba(18, 2, 2, 0.84)' }}
            >
              <div
                className="w-full max-w-sm rounded-2xl border border-red-400/40 p-6 text-center shadow-2xl"
                style={{ backgroundColor: 'rgba(22, 8, 8, 0.96)' }}
              >
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-red-400/50 bg-red-950/70">
                  <Skull className="h-6 w-6 text-red-300" />
                </div>
                <h3 className="mt-4 text-2xl font-black text-red-100">
                  {killerId === 'wire' ? 'El Alambre te ha atrapado' : 'Mr. Doom te ha atrapado'}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-red-100/80">
                  Las monedas que abriste hoy se han guardado en tu cuenta ({earnedToday.toLocaleString('es-ES')} GZC).
                  El laberinto de hoy sigue intacto.
                </p>
                <div className="mt-5 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleRetrySameDay}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300/60 bg-amber-400 py-3 text-sm font-black text-[#1a1506] transition hover:bg-amber-300"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reintentar
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseExit}
                    className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-amber-100/85 transition hover:bg-white/10"
                  >
                    Salir a Alcalá
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------------- VICTORY / ESCAPE SCREEN ---------------- */}
      {phase === 'victory' && (
        <div
          className="flex h-full w-full items-center justify-center overflow-y-auto overscroll-contain p-4 sm:p-6"
          style={{
            background:
              'radial-gradient(circle at 50% 25%, rgba(254, 240, 138, 0.35) 0%, rgba(16, 15, 10, 0.96) 72%)',
            paddingTop: 'max(16px, env(safe-area-inset-top))',
            paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
          }}
        >
          <div
            className="my-auto w-full max-w-md rounded-2xl border border-amber-300/45 p-5 sm:p-7 text-center shadow-2xl"
            style={{ backgroundColor: 'rgba(20, 18, 10, 0.96)' }}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-300/60 bg-amber-400/15">
              <DoorOpen className="h-7 w-7 text-amber-300" />
            </div>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.26em] text-amber-300/85">
              Escape completado
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-black text-amber-100">
              Has escapado de {BACKDOOMS_NAME}
            </h2>
            <p className="mt-2 text-xs text-amber-100/75">
              {escapeBonusEarned > 0
                ? `Recompensa diaria por escapar: +${escapeBonusEarned.toLocaleString('es-ES')} GZC.`
                : 'Ya habías completado el escape diario de hoy.'}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-amber-300/20 bg-black/40 p-3 text-center">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-amber-200/60">Tiempo</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-amber-100">
                  {formatElapsed(runElapsedSec)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-amber-200/60">Cofres</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-amber-100">
                  {openedChestIds.length}/{totalChests}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-amber-200/60">Hoy</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-amber-300">
                  +{earnedToday.toLocaleString('es-ES')}
                </p>
              </div>
            </div>

            <p className="mt-3 text-[11px] text-amber-100/65">
              Saldo actual: <strong className="text-amber-200">{localBalance.toLocaleString('es-ES')} GZC</strong>
              {' · '}Nuevo laberinto en {formatResetCountdown(countdownMs)}
            </p>

            <button
              type="button"
              onClick={handleCloseExit}
              className="mt-6 w-full rounded-xl border border-amber-300/70 bg-amber-400 py-3 text-sm font-black text-[#1a1506] shadow-lg transition hover:bg-amber-300"
            >
              Volver a Alcalá
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
