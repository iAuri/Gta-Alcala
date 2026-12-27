import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Coins, Crosshair, RotateCcw, ShoppingBag, Sparkles, Target, Trophy, X } from 'lucide-react';
import {
  HUNTING_AMMO_UNIT_PRICE,
  HUNTING_SHOTGUNS,
  HUNTING_SHOTGUNS_BY_SLUG,
  HUNT_DAILY_SELL_CAP,
  HUNT_MAX_SHOTS,
  HUNT_SPECIES_BY_SLUG,
  createDefaultHuntingGearState,
  getHuntTargetParams,
} from '../shared/constants.ts';
import type {
  BootstrapResponse,
  HuntSpeciesDef,
  PlayerHuntingGearState,
} from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import { GAME_ASSETS, getHuntPhotoUrl } from '../lib/assets.ts';
import { AnimalIllustration } from './AnimalIllustration.tsx';

async function postJson<T>(url: string, payload?: Record<string, unknown>): Promise<T> {
  const res = await authFetch(url, {
    method: 'POST',
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? 'Error de conexión');
  }
  return data as T;
}

type HuntPhase = 'idle' | 'spotting' | 'aiming' | 'caught' | 'escaped';

interface RolledHuntResponse {
  token: string;
  species: HuntSpeciesDef;
  weightGrams: number;
  valueGzc: number;
  loadedAmmo?: number;
  usedShotgunSlug?: string;
  brokeShotgunName?: string | null;
  huntingGear?: PlayerHuntingGearState;
  practice?: boolean;
  remaining?: number;
  soldToday?: number;
}

interface ShotMark {
  id: number;
  x: number;
  y: number;
  hit: boolean;
}

interface HuntingModalProps {
  open: boolean;
  nearCabin: boolean;
  huntingGear?: PlayerHuntingGearState;
  onClose: () => void;
  onHuntSuccess: (
    nextState: BootstrapResponse,
    caught: { species: HuntSpeciesDef; weightGrams: number; valueGzc: number },
  ) => void;
  onHuntGearSync?: (gear: PlayerHuntingGearState) => void;
  onOpenHuntShop?: () => void;
  onNotify: (msg: string) => void;
}

export function HuntingModal({
  open,
  nearCabin,
  huntingGear,
  onClose,
  onHuntSuccess,
  onHuntGearSync,
  onOpenHuntShop,
  onNotify,
}: HuntingModalProps) {
  const huntGear = huntingGear ?? createDefaultHuntingGearState();
  const equippedShotgunDef =
    HUNTING_SHOTGUNS_BY_SLUG.get(huntGear.equippedShotgunSlug) ?? HUNTING_SHOTGUNS[0];
  const equippedShotgunState = huntGear.shotguns?.find(
    (s) => s.slug === equippedShotgunDef.slug,
  );
  const equippedShotgunUsesLabel =
    equippedShotgunDef.maxDurability === 0
      ? '∞ usos'
      : `${equippedShotgunState?.usesLeft ?? 0} usos`;
  const [phase, setPhase] = useState<HuntPhase>('idle');
  const [rolled, setRolled] = useState<RolledHuntResponse | null>(null);
  const [missReason, setMissReason] = useState<string>('El animal se adentró en el pinar y huyó.');
  const [submitting, setSubmitting] = useState(false);
  const [huntRemaining, setHuntRemaining] = useState<number>(HUNT_DAILY_SELL_CAP);
  const [huntCapReady, setHuntCapReady] = useState(false);
  const isCapDone = huntRemaining <= 0;
  const isPracticeMode = isCapDone || huntCapReady;

  // Live multi-shot target refs (hit detection reads refs directly for zero visual lag)
  const preyXRef = useRef(50);
  const preyYRef = useRef(52);
  const preyVxRef = useRef(40);
  const preyVyRef = useRef(25);
  const dirTimerRef = useRef(0);
  const spookTimerRef = useRef(0);
  const trailRef = useRef<Array<{ x: number; y: number }>>([]);
  const facingLeftRef = useRef(false);
  const loadedAmmoRef = useRef(HUNT_MAX_SHOTS);
  const shotsLeftRef = useRef(HUNT_MAX_SHOTS);
  const shotsFiredRef = useRef(0);
  const resolvingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const spotTimerRef = useRef<number | null>(null);
  const recoilTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const shotSeqRef = useRef(0);
  const activeTokenRef = useRef<string | null>(null);
  const rolledRef = useRef<RolledHuntResponse | null>(null);

  const [preyUi, setPreyUi] = useState({ x: 50, y: 52, facingLeft: false });
  const [trailUi, setTrailUi] = useState<Array<{ x: number; y: number }>>([]);
  const [cursorUi, setCursorUi] = useState({ x: 50, y: 50, visible: false });
  const [loadedAmmoUi, setLoadedAmmoUi] = useState(HUNT_MAX_SHOTS);
  const [shotsLeftUi, setShotsLeftUi] = useState(HUNT_MAX_SHOTS);
  const [shotMarks, setShotMarks] = useState<ShotMark[]>([]);
  const [recoilUi, setRecoilUi] = useState(false);
  const [flashUi, setFlashUi] = useState<'none' | 'shot' | 'hit'>('none');
  const [lastShotLabel, setLastShotLabel] = useState<string | null>(null);

  const clearTimersAndRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (spotTimerRef.current !== null) {
      window.clearTimeout(spotTimerRef.current);
      spotTimerRef.current = null;
    }
    if (recoilTimerRef.current !== null) {
      window.clearTimeout(recoilTimerRef.current);
      recoilTimerRef.current = null;
    }
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    setRecoilUi(false);
    setFlashUi('none');
  }, []);

  const onHuntGearSyncRef = useRef(onHuntGearSync);
  onHuntGearSyncRef.current = onHuntGearSync;
  const shotgunCapacityRef = useRef(equippedShotgunDef.capacity);
  shotgunCapacityRef.current = equippedShotgunDef.capacity;

  useEffect(() => {
    let cancelled = false;
    if (open) {
      void authFetch('/api/hunting/sell-status')
        .then(async (res) => {
          if (!res.ok || cancelled) return;
          const data = (await res.json()) as {
            earnedToday?: number;
            dailyCap?: number;
            remaining?: number;
            capReadyToSell?: boolean;
          };
          if (cancelled) return;
          const dailyCap = Number(data.dailyCap ?? HUNT_DAILY_SELL_CAP);
          const earnedToday = Math.max(0, Number(data.earnedToday ?? 0));
          setHuntRemaining(Math.max(0, Number(data.remaining ?? dailyCap - earnedToday)));
          setHuntCapReady(Boolean(data.capReadyToSell));
        })
        .catch(() => {});
    } else {
      const token = activeTokenRef.current;
      const fired = shotsFiredRef.current;
      activeTokenRef.current = null;
      if (token) {
        void postJson<{ ok: boolean; huntingGear?: PlayerHuntingGearState }>('/api/hunting/miss', {
          token,
          shotsFired: fired,
        })
          .then((res) => {
            if (res.huntingGear) onHuntGearSyncRef.current?.(res.huntingGear);
          })
          .catch(() => {});
      }
      clearTimersAndRaf();
      setPhase('idle');
      setRolled(null);
      rolledRef.current = null;
      resolvingRef.current = false;
      setShotMarks([]);
      setTrailUi([]);
      setLastShotLabel(null);
      setLoadedAmmoUi(shotgunCapacityRef.current);
      setShotsLeftUi(shotgunCapacityRef.current);
      shotsFiredRef.current = 0;
    }
    return () => {
      cancelled = true;
      clearTimersAndRaf();
    };
  }, [open, clearTimersAndRaf]);

  const finishMiss = useCallback(
    async (reason: string) => {
      clearTimersAndRaf();
      const token = activeTokenRef.current;
      const fired = shotsFiredRef.current;
      activeTokenRef.current = null;
      resolvingRef.current = false;
      sfx.fishEscape();
      setMissReason(reason);
      setPhase('escaped');
      if (token) {
        void postJson<{ ok: boolean; huntingGear?: PlayerHuntingGearState }>('/api/hunting/miss', {
          token,
          shotsFired: fired,
        })
          .then((res) => {
            if (res.huntingGear) onHuntGearSync?.(res.huntingGear);
          })
          .catch(() => {});
      }
    },
    [clearTimersAndRaf, onHuntGearSync],
  );

  const finishCaught = useCallback(async () => {
    clearTimersAndRaf();
    const token = activeTokenRef.current;
    const currentRolled = rolledRef.current;
    activeTokenRef.current = null;
    if (!token || !currentRolled) return;

    setSubmitting(true);
    try {
      const res = await postJson<{
        caught: { species: HuntSpeciesDef; weightGrams: number; valueGzc: number };
        practice?: boolean;
        capReadyToSell?: boolean;
        remaining?: number;
        huntingGear?: PlayerHuntingGearState;
        state?: BootstrapResponse;
      }>('/api/hunting/complete', { token, shotsFired: Math.max(1, shotsFiredRef.current) });
      const species = HUNT_SPECIES_BY_SLUG.get(res.caught.species.slug) ?? currentRolled.species;
      const isPractice = Boolean(res.practice);
      if (typeof res.capReadyToSell === 'boolean') {
        setHuntCapReady(res.capReadyToSell);
      }
      if (typeof res.remaining === 'number') {
        setHuntRemaining(Math.max(0, res.remaining));
      } else if (isPractice) {
        setHuntRemaining(0);
      }
      if (res.huntingGear) {
        onHuntGearSyncRef.current?.(res.huntingGear);
      }
      if (species.rarity === 'mitico') {
        sfx.megalodonCatch();
      } else if (species.rarity === 'legendario' || species.rarity === 'epico') {
        sfx.legendary();
      } else {
        sfx.fishCatch();
      }
      setRolled({
        token,
        species,
        weightGrams: res.caught.weightGrams,
        valueGzc: res.caught.valueGzc,
        practice: isPractice,
      });
      setPhase('caught');
      if (!isPractice && res.state) {
        onHuntSuccess(res.state, {
          species,
          weightGrams: res.caught.weightGrams,
          valueGzc: res.caught.valueGzc,
        });
      } else {
        onNotify('Acierto de práctica: sin gasto ni recompensa. El cupo diario se restablece a las 10:00.');
      }
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'El animal se escabulló');
      setMissReason('Se escapó entre la maleza.');
      setPhase('escaped');
    } finally {
      resolvingRef.current = false;
      setSubmitting(false);
    }
  }, [clearTimersAndRaf, onHuntSuccess, onNotify]);

  const pickNewVelocity = useCallback((speed: number) => {
    const angle = Math.random() * Math.PI * 2;
    preyVxRef.current = Math.cos(angle) * speed;
    preyVyRef.current = Math.sin(angle) * speed * 0.85;
  }, []);

  const beginAimingLoop = useCallback(
    (catchData: RolledHuntResponse) => {
      const params = getHuntTargetParams(catchData.species);
      preyXRef.current = 18 + Math.random() * 64;
      preyYRef.current = 24 + Math.random() * 54;
      pickNewVelocity(params.speedPctPerSec);
      dirTimerRef.current =
        params.changeMinSec + Math.random() * (params.changeMaxSec - params.changeMinSec);
      spookTimerRef.current = 0;
      trailRef.current = [];
      const loaded = Math.max(1, catchData.loadedAmmo ?? equippedShotgunDef.capacity);
      loadedAmmoRef.current = loaded;
      shotsLeftRef.current = loaded;
      shotsFiredRef.current = 0;
      resolvingRef.current = false;

      setLoadedAmmoUi(loaded);
      setShotsLeftUi(loaded);
      setShotMarks([]);
      setTrailUi([]);
      setLastShotLabel(null);
      setPreyUi({ x: preyXRef.current, y: preyYRef.current, facingLeft: preyVxRef.current < 0 });
      setPhase('aiming');

      let lastTs = performance.now();

      const step = (now: number) => {
        if (resolvingRef.current) return;
        const dt = Math.min(0.035, Math.max(0.004, (now - lastTs) / 1000));
        lastTs = now;

        const spooked = spookTimerRef.current > 0;
        if (spookTimerRef.current > 0) {
          spookTimerRef.current = Math.max(0, spookTimerRef.current - dt);
        }

        // Sharp erratic direction changes scaled by rarity
        dirTimerRef.current -= dt;
        if (dirTimerRef.current <= 0) {
          const speedNow = params.speedPctPerSec * (spooked ? params.spookBoost : 1);
          pickNewVelocity(speedNow * (0.9 + Math.random() * 0.25));
          dirTimerRef.current =
            (params.changeMinSec + Math.random() * (params.changeMaxSec - params.changeMinSec)) *
            (spooked ? 0.65 : 1);
        }

        const speedMult = spooked ? 1.15 : 1;
        let nx = preyXRef.current + preyVxRef.current * speedMult * dt;
        let ny = preyYRef.current + preyVyRef.current * speedMult * dt;

        // Hard bounce inside the visible forest clearing
        const minX = 11;
        const maxX = 89;
        const minY = 17;
        const maxY = 85;
        if (nx <= minX) {
          nx = minX;
          preyVxRef.current = Math.abs(preyVxRef.current);
        } else if (nx >= maxX) {
          nx = maxX;
          preyVxRef.current = -Math.abs(preyVxRef.current);
        }
        if (ny <= minY) {
          ny = minY;
          preyVyRef.current = Math.abs(preyVyRef.current);
        } else if (ny >= maxY) {
          ny = maxY;
          preyVyRef.current = -Math.abs(preyVyRef.current);
        }

        preyXRef.current = nx;
        preyYRef.current = ny;
        facingLeftRef.current = preyVxRef.current < 0;

        if (params.showTrail) {
          const nextTrail = [{ x: nx, y: ny }, ...trailRef.current].slice(
            0,
            catchData.species.rarity === 'legendario' || catchData.species.rarity === 'mitico'
              ? 5
              : 3,
          );
          trailRef.current = nextTrail;
          setTrailUi(nextTrail);
        }

        setPreyUi({ x: nx, y: ny, facingLeft: facingLeftRef.current });
        rafRef.current = requestAnimationFrame(step);
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [pickNewVelocity],
  );

  const handleFireShot = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const currentRolled = rolledRef.current;
      if (phase !== 'aiming' || !currentRolled || resolvingRef.current || shotsLeftRef.current <= 0) {
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const clickY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      setCursorUi({ x: clickX, y: clickY, visible: true });

      const params = getHuntTargetParams(currentRolled.species);
      // Compare exact live position (weighted slightly for vertical aspect of container)
      const dx = clickX - preyXRef.current;
      const dy = (clickY - preyYRef.current) * 0.72;
      const dist = Math.hypot(dx, dy);
      const isHit = dist <= params.hitRadiusPct;

      const nextShots = shotsLeftRef.current - 1;
      shotsLeftRef.current = nextShots;
      shotsFiredRef.current += 1;
      setShotsLeftUi(nextShots);

      const markId = ++shotSeqRef.current;
      setShotMarks((prev) => [...prev.slice(-4), { id: markId, x: clickX, y: clickY, hit: isHit }]);

      sfx.gunshot();
      setRecoilUi(true);
      if (recoilTimerRef.current !== null) window.clearTimeout(recoilTimerRef.current);
      recoilTimerRef.current = window.setTimeout(() => setRecoilUi(false), 180);

      setFlashUi(isHit ? 'hit' : 'shot');
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setFlashUi('none'), isHit ? 220 : 90);

      if (isHit) {
        resolvingRef.current = true;
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        sfx.huntHit();
        setLastShotLabel('¡IMPACTO CERTERO!');
        spotTimerRef.current = window.setTimeout(() => {
          void finishCaught();
        }, 320);
        return;
      }

      // Miss! Spook the animal so it bursts even faster in a new direction
      sfx.huntMiss();
      spookTimerRef.current = 0.75;
      pickNewVelocity(params.speedPctPerSec * params.spookBoost);
      setLastShotLabel(nextShots > 0 ? `¡FALLO! Quedan ${nextShots} disparo${nextShots === 1 ? '' : 's'}` : '¡SIN CARTUCHOS!');

      if (nextShots <= 0) {
        resolvingRef.current = true;
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        const escapedName = currentRolled.species.name;
        const isMythic = currentRolled.species.rarity === 'mitico';
        const isLegend = currentRolled.species.rarity === 'legendario';
        const used = loadedAmmoRef.current;
        spotTimerRef.current = window.setTimeout(() => {
          void finishMiss(
            isMythic
              ? `¡El evento mítico se desvaneció! ${escapedName} desapareció en la bruma tras tus ${used} disparos.`
              : isLegend
                ? `¡Imposible seguirlo! El ${escapedName} desapareció como un relámpago tras tus ${used} disparos.`
                : `Agotaste tus ${used} disparos y el ${escapedName} escapó entre los pinos.`,
          );
        }, 420);
      }
    },
    [phase, finishCaught, finishMiss, pickNewVelocity],
  );

  const handleStartHunt = useCallback(async () => {
    if (!nearCabin || submitting) return;
    if (isPracticeMode) {
      onNotify(
        huntCapReady
          ? 'Ya tienes suficientes piezas para llegar a 10.000 GZC. Véndelas en La Coracha antes de volver a cazar.'
          : `Cupo diario de caza completado (${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC). Vuelve mañana a las 10:00.`,
      );
      return;
    }
    if (huntGear.ammo <= 0) {
      onNotify(`No tienes balas. Compra cartuchos (${HUNTING_AMMO_UNIT_PRICE} GZC/bala) en la Armería de La Coracha.`);
      return;
    }
    clearTimersAndRaf();
    setPhase('spotting');
    setRolled(null);
    rolledRef.current = null;
    resolvingRef.current = false;
    setShotMarks([]);
    setTrailUi([]);
    shotsFiredRef.current = 0;
    setLastShotLabel(null);
    sfx.tap();

    try {
      const started = await postJson<RolledHuntResponse>('/api/hunting/start');
      activeTokenRef.current = started.token;
      rolledRef.current = started;
      setRolled(started);
      if (started.practice) {
        setHuntRemaining(0);
      } else if (typeof started.remaining === 'number') {
        setHuntRemaining(Math.max(0, started.remaining));
      }
      if (started.huntingGear) {
        onHuntGearSyncRef.current?.(started.huntingGear);
      }
      if (started.brokeShotgunName) {
        onNotify(`¡Último uso con tu ${started.brokeShotgunName}! Pasas a la Escopeta Básica.`);
      }
      const loaded = Math.max(1, started.loadedAmmo ?? shotgunCapacityRef.current);
      loadedAmmoRef.current = loaded;
      setLoadedAmmoUi(loaded);
      setShotsLeftUi(loaded);

      const isMythicSpawn = started.species.rarity === 'mitico';
      if (isMythicSpawn) {
        sfx.megalodonAlert();
      }

      // 1.55s spotting delay clears server anti-cheat timing cleanly (1400ms)
      spotTimerRef.current = window.setTimeout(() => {
        if (!isMythicSpawn) {
          sfx.waterBite();
        }
        beginAimingLoop(started);
      }, 1550);
    } catch (e) {
      setPhase('idle');
      onNotify(e instanceof Error ? e.message : 'No se pudo iniciar la cacería');
      void authFetch('/api/hunting/sell-status')
        .then(async (r) => {
          if (!r.ok) return;
          const d = (await r.json()) as { remaining?: number; capReadyToSell?: boolean };
          if (typeof d.remaining === 'number') setHuntRemaining(Math.max(0, d.remaining));
          setHuntCapReady(Boolean(d.capReadyToSell));
        })
        .catch(() => {});
    }
  }, [nearCabin, submitting, isPracticeMode, huntCapReady, huntGear.ammo, clearTimersAndRaf, beginAimingLoop, onNotify]);

  if (!open) return null;

  const activeSpecies = rolled?.species ?? rolledRef.current?.species ?? null;
  const activeParams = activeSpecies ? getHuntTargetParams(activeSpecies) : null;
  const isActiveMythic = activeSpecies?.rarity === 'mitico';
  const forestBackdrop = isActiveMythic ? GAME_ASSETS.huntingForestMythic : GAME_ASSETS.huntingForestDay;
  const caughtPhotoUrl = phase === 'caught' && rolled ? getHuntPhotoUrl(rolled.species.slug) : null;
  const isCaughtMythic = phase === 'caught' && rolled?.species.rarity === 'mitico';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040906]/82 backdrop-blur-sm p-3 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative w-full max-w-md rounded-2xl border overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.75)] bg-[#0A1510] text-white ${
          isActiveMythic ? 'border-fuchsia-400/70 animate-mega-glow' : 'border-white/15'
        } ${recoilUi ? 'animate-mega-shake' : ''}`}
      >
        {/* Full-bleed atmospheric forest header */}
        <div className="relative px-4 py-3.5 overflow-hidden border-b border-white/12">
          <img
            src={forestBackdrop}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-50"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07110C]/92 via-[#0F2017]/75 to-[#07110C]/92" />
          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-black/40 text-amber-300">
                <Crosshair className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold leading-tight text-white truncate">
                  Caza en el Pinar
                </h2>
                <p className="text-[11px] font-medium text-emerald-100/85 truncate font-mono-num">
                  {equippedShotgunDef.name} · {equippedShotgunDef.capacity} balas · {equippedShotgunUsesLabel} · {huntGear.ammo} zurrón
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/40 border border-white/15 text-slate-100 hover:bg-black/60 transition"
              aria-label="Cerrar caza"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative p-4">
          {!nearCabin ? (
            <div className="relative overflow-hidden rounded-xl border border-white/15 p-5 text-center bg-[#0D1A13]">
              <img
                src={GAME_ASSETS.huntingForestDay}
                alt="Bosque de Los Alcornocales"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07110C]/70 to-[#07110C]/95" />
              <div className="relative">
                <Target className="mx-auto mb-2 h-8 w-8 text-emerald-300" />
                <p className="text-sm font-bold text-white">
                  Acércate a la Cabaña de Caza
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Camina hasta la Cabaña del Bosque y Caza en la Zona Natural para iniciar la cacería.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-4 w-full rounded-xl bg-emerald-700 hover:bg-emerald-600 py-2.5 text-sm font-bold text-white transition"
                >
                  Volver al mapa
                </button>
              </div>
            </div>
          ) : phase === 'idle' ? (
            <div className="space-y-3">
              {/* Photographic cork oak forest hero */}
              <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#08130E]">
                <img
                  src={GAME_ASSETS.huntingForestDay}
                  alt="Pinar y alcornocal de Alcalá"
                  referrerPolicy="no-referrer"
                  className="h-36 w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06100B] via-[#06100B]/48 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3.5 text-left">
                  <p className="font-display text-base font-bold text-white leading-tight drop-shadow">
                    Sierra de los Alcornocales
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-200/90 leading-snug">
                    Con tu <strong className="text-amber-200">{equippedShotgunDef.name}</strong> tienes hasta <strong className="font-mono-num text-white">{equippedShotgunDef.capacity} disparos</strong> por encuentro.
                  </p>
                </div>
              </div>

              {/* Clean unboxed difficulty strip */}
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-1 text-[11px] text-slate-300">
                <span><strong className="text-lime-300">Común</strong> Rápido</span>
                <span className="text-white/20">·</span>
                <span><strong className="text-sky-300">Normal</strong> Muy rápido</span>
                <span className="text-white/20">·</span>
                <span><strong className="text-violet-300">Épico</strong> Vertiginoso</span>
                <span className="text-white/20">·</span>
                <span><strong className="text-amber-300">Legend.</strong> Casi imposible</span>
                <span className="w-full text-center text-[10px] text-fuchsia-200/90 pt-0.5">
                  Mítico · Eventos sorpresa aleatorios
                </span>
              </div>

              <div className="rounded-xl border border-white/12 bg-black/30 p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-200/80">
                      <Crosshair className="h-3 w-3 text-emerald-300" />
                      Escopeta
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-white">
                      {equippedShotgunDef.name}
                    </p>
                    <p className="font-mono-num text-[10px] text-slate-300">
                      {equippedShotgunDef.capacity} balas · {equippedShotgunUsesLabel}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-200/80">
                      <Target className="h-3 w-3 text-amber-300" />
                      Cartuchos
                    </div>
                    <p className="mt-0.5 font-mono-num text-sm font-bold text-white">
                      {huntGear.ammo} balas
                    </p>
                    <p className="font-mono-num text-[10px] text-slate-300">
                      {HUNTING_AMMO_UNIT_PRICE} GZC / disparo
                    </p>
                  </div>
                </div>
                {onOpenHuntShop && (
                  <button
                    type="button"
                    onClick={onOpenHuntShop}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300/30 bg-amber-500/12 py-2 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/22 transition"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    Comprar escopetas y balas en La Coracha
                  </button>
                )}
              </div>

              {isPracticeMode && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/50 bg-amber-950/55 p-3 text-left text-amber-100">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div className="text-[11px] leading-snug">
                    <p className="font-bold">
                      {huntCapReady
                        ? 'Cupo listo para vender · Caza bloqueada'
                        : 'Cupo diario completado · Caza bloqueada'}
                    </p>
                    <p className="mt-0.5 text-amber-200/90">
                      {huntCapReady
                        ? `Ya llevas suficientes piezas para llegar a los ${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy. Véndelas en La Coracha antes de seguir cazando.`
                        : `Ya has completado el máximo de ${HUNT_DAILY_SELL_CAP.toLocaleString('es-ES')} GZC hoy. No se pueden cazar ni guardar más piezas hasta mañana a las `}
                      {!huntCapReady && <strong>10:00</strong>}
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={isPracticeMode || huntGear.ammo <= 0}
                onClick={() => void handleStartHunt()}
                className="w-full rounded-xl bg-gradient-to-b from-[#3F6B36] to-[#2B4B24] hover:from-[#4A7D40] hover:to-[#345B2C] py-3.5 text-sm font-bold text-white shadow-lg border border-emerald-300/25 active:scale-[0.99] transition disabled:cursor-not-allowed disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400 disabled:border-white/10"
              >
                {huntCapReady
                  ? 'Vende en La Coracha (Cupo listo)'
                  : isCapDone
                    ? 'Cupo diario completo (10:00 h)'
                    : huntGear.ammo <= 0
                      ? 'Sin balas · Visita la Armería de La Coracha'
                      : `Cargar ${Math.min(equippedShotgunDef.capacity, huntGear.ammo)} ${
                          Math.min(equippedShotgunDef.capacity, huntGear.ammo) === 1 ? 'bala' : 'balas'
                        } y entrar al bosque`}
              </button>
            </div>
          ) : phase === 'spotting' ? (
            <div className="space-y-3">
              <div
                className={`relative flex h-64 flex-col items-center justify-center overflow-hidden rounded-2xl border px-4 text-center text-white ${
                  isActiveMythic ? 'border-fuchsia-400/80 animate-mega-glow' : 'border-white/20'
                }`}
              >
                <img
                  src={forestBackdrop}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
                />
                <div
                  className={`pointer-events-none absolute inset-0 ${
                    isActiveMythic
                      ? 'bg-gradient-to-b from-[#230938]/65 via-[#3B0617]/55 to-[#060508]/88'
                      : 'bg-gradient-to-b from-[#07140D]/45 via-[#091C12]/55 to-[#040B07]/88'
                  }`}
                />
                <span className="relative flex h-16 w-16 items-center justify-center">
                  <span
                    className={`absolute h-16 w-16 animate-ping rounded-full ${
                      isActiveMythic ? 'bg-fuchsia-400/40' : 'bg-amber-300/35'
                    }`}
                  />
                  {isActiveMythic ? (
                    <Sparkles className="h-9 w-9 text-amber-300 animate-pulse" />
                  ) : (
                    <Crosshair className="h-9 w-9 text-amber-200" />
                  )}
                </span>
                {isActiveMythic && activeSpecies?.eventTitle ? (
                  <div className="relative mt-3">
                    <span className="text-[11px] font-bold tracking-wide text-fuchsia-200">
                      Evento sorpresa mítico
                    </span>
                    <p className="mt-1 font-display text-lg font-bold text-amber-200 drop-shadow">
                      {activeSpecies.eventTitle}
                    </p>
                    <p className="mt-0.5 text-[11px] text-fuchsia-100/90">
                      Una presencia única cruza el claro · {loadedAmmoUi}{' '}
                      {loadedAmmoUi === 1 ? 'disparo' : 'disparos'}
                    </p>
                  </div>
                ) : (
                  <div className="relative mt-3">
                    <p className="text-sm font-bold tracking-wide text-white drop-shadow">
                      Rastreando movimiento entre los alcornoques...
                    </p>
                    <p className="mt-0.5 text-[11px] text-emerald-100/90">
                      Tienes {loadedAmmoUi} {loadedAmmoUi === 1 ? 'disparo' : 'disparos'} listos
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : phase === 'aiming' && activeSpecies && activeParams ? (
            <div className="space-y-2.5">
              {/* Top HUD: Species + Brass Shotgun Shells */}
              <div className="flex items-center justify-between rounded-xl border border-white/12 bg-black/35 px-3 py-2">
                <div className="min-w-0">
                  <span className="text-[10px] text-slate-300">
                    Objetivo en movimiento
                  </span>
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-bold text-white">
                      {activeSpecies.name}
                    </p>
                    <span
                      className="text-[11px] font-semibold shrink-0"
                      style={{
                        color:
                          activeSpecies.rarity === 'comun'
                            ? '#BEF264'
                            : activeSpecies.rarity === 'normal'
                              ? '#7DD3FC'
                              : activeSpecies.rarity === 'epico'
                                ? '#C4B5FD'
                                : activeSpecies.rarity === 'legendario'
                                  ? '#FCD34D'
                                  : '#F0ABFC',
                      }}
                    >
                      · {activeSpecies.rarityLabel}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 flex flex-col items-end">
                  <span className="text-[9px] text-slate-400">Cartuchos</span>
                  <div className="flex items-center gap-1.5 mt-0.5" aria-label={`${shotsLeftUi} disparos restantes`}>
                    {Array.from({ length: loadedAmmoUi }).map((_, idx) => {
                      const active = idx < shotsLeftUi;
                      return (
                        <span
                          key={idx}
                          className={`inline-block h-5 w-2.5 rounded-t-xs border transition-all ${
                            active
                              ? 'border-amber-200/80 bg-gradient-to-b from-amber-300 via-red-700 to-red-900 shadow-sm'
                              : 'border-white/15 bg-white/10 opacity-35 scale-90'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Photorealistic Cork Oak Forest Shooting Field */}
              <div
                className={`relative h-72 w-full overflow-hidden rounded-2xl border shadow-[inset_0_0_40px_rgba(0,0,0,0.65)] touch-none ${
                  isActiveMythic
                    ? 'border-fuchsia-400/85 animate-mega-glow'
                    : activeSpecies.rarity === 'legendario'
                      ? 'border-amber-400/85 animate-mega-glow'
                      : 'border-white/22'
                } cursor-crosshair`}
                onPointerMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                  const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                  setCursorUi({ x, y, visible: true });
                }}
                onPointerLeave={() => {
                  setCursorUi((prev) => ({ ...prev, visible: false }));
                }}
                onPointerDown={handleFireShot}
              >
                <img
                  src={forestBackdrop}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
                />
                {/* Subtle optical vignette so depth & animal pop clearly */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: isActiveMythic
                      ? 'radial-gradient(circle at 50% 48%, transparent 25%, rgba(15,4,22,0.72) 100%)'
                      : 'radial-gradient(circle at 50% 48%, transparent 32%, rgba(5,12,8,0.66) 100%)',
                  }}
                />

                {/* Mythic Event Top Caption */}
                {isActiveMythic && activeSpecies.eventTitle && (
                  <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-lg bg-black/65 border border-fuchsia-300/45 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-200 backdrop-blur-sm">
                    <Sparkles className="h-3 w-3 text-fuchsia-300" />
                    {activeSpecies.eventTitle}
                  </div>
                )}

                {/* Muzzle / Hit Flash */}
                {flashUi !== 'none' && (
                  <div
                    className={`pointer-events-none absolute inset-0 transition-opacity ${
                      flashUi === 'hit' ? 'bg-amber-300/30' : 'bg-white/28'
                    }`}
                  />
                )}

                {/* Bullet Impact / Hitmarker Decals */}
                {shotMarks.map((mark) => (
                  <div
                    key={mark.id}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${mark.x}%`, top: `${mark.y}%` }}
                  >
                    {mark.hit ? (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-amber-300 bg-red-600/40 text-lg font-black text-amber-200 animate-ping">
                        ×
                      </div>
                    ) : (
                      <div className="h-3.5 w-3.5 rounded-full border border-stone-200/75 bg-stone-950/80 shadow" />
                    )}
                  </div>
                ))}

                {/* Motion Trail Ghosts for Epic / Legendary */}
                {activeParams.showTrail &&
                  trailUi.map((pt, idx) => (
                    <div
                      key={idx}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                      style={{
                        left: `${pt.x}%`,
                        top: `${pt.y}%`,
                        opacity: Math.max(0.08, 0.34 - idx * 0.07),
                        transform: `translate(-50%, -50%) scale(${1 - idx * 0.08})`,
                      }}
                    >
                      <AnimalIllustration species={activeSpecies} size={activeParams.spriteSize} />
                    </div>
                  ))}

                {/* Live Moving Wildlife Target (pixel-matched hitbox, grounded directly in forest!) */}
                <div
                  className="pointer-events-none absolute flex items-center justify-center"
                  style={{
                    left: `${preyUi.x}%`,
                    top: `${preyUi.y}%`,
                    transform: `translate(-50%, -50%) scaleX(${preyUi.facingLeft ? -1 : 1})`,
                    filter: isActiveMythic
                      ? 'drop-shadow(0 0 12px rgba(232,121,249,0.8)) drop-shadow(0 8px 12px rgba(0,0,0,0.75))'
                      : activeSpecies.rarity === 'legendario'
                        ? 'drop-shadow(0 0 10px rgba(251,191,36,0.65)) drop-shadow(0 8px 12px rgba(0,0,0,0.75))'
                        : 'drop-shadow(0 8px 12px rgba(0,0,0,0.75))',
                  }}
                >
                  <AnimalIllustration
                    species={activeSpecies}
                    size={Math.round(activeParams.spriteSize * 1.15)}
                  />
                </div>

                {/* Optical Mildot Rifle Scope Reticle */}
                {cursorUi.visible && (
                  <div
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${cursorUi.x}%`, top: `${cursorUi.y}%` }}
                  >
                    <svg width="56" height="56" viewBox="0 0 56 56" fill="none" className="drop-shadow-[0_0_5px_rgba(0,0,0,0.85)]">
                      <circle cx="28" cy="28" r="24" stroke="rgba(255,255,255,0.85)" strokeWidth="1.2" />
                      <circle cx="28" cy="28" r="19" stroke="rgba(0,0,0,0.55)" strokeWidth="0.8" />
                      <path d="M2 28 H22 M34 28 H54 M28 2 V22 M28 34 V54" stroke="rgba(255,255,255,0.9)" strokeWidth="1.1" />
                      {/* Mildot ticks */}
                      <path d="M16 26 V30 M40 26 V30 M26 16 H30 M26 40 H30" stroke="rgba(255,255,255,0.75)" strokeWidth="0.9" />
                      <circle cx="28" cy="28" r="2" fill="#EF4444" stroke="#FFFFFF" strokeWidth="0.6" />
                    </svg>
                  </div>
                )}

                {/* Status Callout Banner */}
                {lastShotLabel && (
                  <div
                    className={`pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-lg px-3 py-1 text-[11px] font-bold tracking-wide shadow ${
                      lastShotLabel.includes('IMPACTO')
                        ? 'bg-amber-400 text-[#1F070A]'
                        : 'bg-black/75 text-white border border-white/15'
                    }`}
                  >
                    {lastShotLabel}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-300 px-1">
                <span>Toca o haz clic sobre la pieza para disparar.</span>
                <span className="font-mono-num font-bold text-amber-200">{shotsLeftUi}/{loadedAmmoUi}</span>
              </div>
            </div>
          ) : phase === 'caught' && rolled ? (
            <div className="space-y-3 text-center">
              <div
                className={`relative overflow-hidden rounded-2xl border ${
                  isCaughtMythic ? 'border-fuchsia-400/80 animate-mega-glow' : 'border-white/18'
                }`}
              >
                {/* Photographic trophy showcase */}
                <div className="relative h-52 w-full overflow-hidden bg-[#08130E]">
                  <img
                    src={caughtPhotoUrl ?? (isCaughtMythic ? GAME_ASSETS.huntingForestMythic : GAME_ASSETS.huntingForestDay)}
                    alt={rolled.species.name}
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover ${
                      caughtPhotoUrl ? 'object-center' : 'object-center opacity-58'
                    }`}
                  />
                  <div
                    className={`pointer-events-none absolute inset-0 ${
                      caughtPhotoUrl
                        ? 'bg-gradient-to-t from-[#091510] via-transparent to-[#091510]/55'
                        : 'bg-gradient-to-t from-[#091510] via-[#091510]/45 to-[#091510]/65'
                    }`}
                  />

                  {/* Hyper-detailed natural specimen render when no photo exists for that species */}
                  {!caughtPhotoUrl && (
                    <div className="absolute inset-0 flex items-center justify-center pb-5 px-4">
                      <AnimalIllustration
                        species={rolled.species}
                        size={170}
                        className="drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)]"
                      />
                    </div>
                  )}

                  {/* Top status caption */}
                  <div className="absolute top-3 inset-x-3 flex items-center justify-center gap-1.5 text-[11px] font-bold tracking-wide text-amber-200 drop-shadow">
                    <Trophy className="h-3.5 w-3.5" />
                    <span>
                      {rolled.practice
                        ? 'Acierto de práctica'
                        : rolled.species.eventTitle
                          ? `${rolled.species.eventTitle}`
                          : `Caza exitosa · ${rolled.species.rarityLabel}`}
                    </span>
                  </div>

                  {/* Specimen title over measured scrim */}
                  <div className="absolute bottom-2.5 inset-x-4 text-left">
                    <h3 className="font-display text-2xl font-bold text-white leading-tight drop-shadow">
                      {rolled.species.name}
                    </h3>
                  </div>
                </div>

                {/* Details panel */}
                <div className="bg-[#091510] p-3.5 text-left space-y-3">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {rolled.species.description}
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 pt-3">
                    <div>
                      <span className="block text-[10px] text-slate-400">Peso</span>
                      <span className="font-mono-num text-base font-bold text-white">
                        {rolled.weightGrams >= 1000
                          ? `${(rolled.weightGrams / 1000).toFixed(2)} kg`
                          : `${rolled.weightGrams} g`}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] text-slate-400">
                        {rolled.practice ? 'Modo' : 'Valor La Coracha'}
                      </span>
                      {rolled.practice ? (
                        <span className="font-mono-num text-sm font-bold text-amber-300">
                          Práctica (0 GZC)
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-end gap-1 font-mono-num text-base font-bold text-amber-300">
                          <Coins className="h-3.5 w-3.5" />
                          {rolled.valueGzc.toLocaleString('es-ES')} GZC
                        </span>
                      )}
                    </div>
                  </div>
                  {rolled.practice && (
                    <p className="text-[11px] text-amber-200/90 border-t border-amber-400/20 pt-2">
                      No se guarda en el inventario ni gasta equipo (límite diario hasta las 10:00 h).
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] py-3 text-sm font-bold text-white transition"
                >
                  {rolled.practice ? 'Salir' : 'Guardar en inventario'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleStartHunt()}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-bold text-white border transition ${
                    rolled.practice
                      ? 'border-amber-300/40 bg-amber-600 hover:bg-amber-500'
                      : 'border-emerald-300/30 bg-[#32572B] hover:bg-[#3C6833]'
                  }`}
                >
                  <Sparkles className="h-4 w-4" />
                  {rolled.practice ? 'Seguir practicando' : 'Seguir cazando'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <div
                className={`rounded-2xl border p-5 ${
                  activeSpecies?.rarity === 'mitico'
                    ? 'border-fuchsia-400/45 bg-fuchsia-950/45'
                    : 'border-red-400/35 bg-red-950/45'
                }`}
              >
                <p className="font-display text-xl font-bold text-white">
                  {activeSpecies?.rarity === 'mitico'
                    ? 'Se desvaneció el evento mítico'
                    : 'Se escapó la pieza'}
                </p>
                <p className="mt-1 text-xs text-slate-200">{missReason}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] py-3 text-sm font-bold text-white transition"
                >
                  Salir
                </button>
                <button
                  type="button"
                  onClick={() => void handleStartHunt()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300/30 bg-[#32572B] hover:bg-[#3C6833] py-3 text-sm font-bold text-white transition"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reintentar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
