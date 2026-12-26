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
  const mythicFieldBg =
    activeSpecies?.slug === 'espiritu-alcornocal'
      ? 'linear-gradient(180deg, #1a0609 0%, #450a0a 45%, #09090b 100%)'
      : activeSpecies?.slug === 'ciervo-albino'
        ? 'linear-gradient(180deg, #0c192c 0%, #1e3a5f 44%, #0f2933 100%)'
        : activeSpecies?.slug === 'ciervo-volante-oro'
          ? 'linear-gradient(180deg, #1c1917 0%, #451a03 45%, #14261c 100%)'
          : 'linear-gradient(180deg, #1e0b36 0%, #4a1d6e 44%, #0f172a 100%)';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-md rounded-2xl border-2 border-[#3F5A36] bg-[#FAF8F5] shadow-2xl overflow-hidden ${
          recoilUi ? 'animate-mega-shake' : ''
        }`}
      >
        <div className="flex items-center justify-between bg-[#2F4728] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Crosshair className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight">
                Caza en el Pinar
              </h2>
              <p className="text-[11px] font-semibold text-emerald-100">
                {equippedShotgunDef.name} ({equippedShotgunDef.capacity} balas · {equippedShotgunUsesLabel}) · {huntGear.ammo} en zurrón
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25"
            aria-label="Cerrar caza"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          {!nearCabin ? (
            <div className="rounded-xl border border-[#D8CBB8] bg-white p-5 text-center">
              <Target className="mx-auto mb-2 h-9 w-9 text-[#3F5A36]" />
              <p className="text-sm font-extrabold text-[#241E1A]">
                Acércate a la Cabaña de Caza
              </p>
              <p className="mt-1 text-xs font-medium text-[#5C5147]">
                Camina hasta la Cabaña del Bosque y Caza en la Zona Natural para iniciar la cacería.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 w-full rounded-xl bg-[#3F5A36] py-2.5 text-sm font-extrabold text-white"
              >
                Volver al mapa
              </button>
            </div>
          ) : phase === 'idle' ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#C5E0B4] bg-gradient-to-b from-[#ECFCCB] via-[#DCFCE7] to-[#2F4728] p-4 text-center text-[#1E3A1A]">
                <Target className="mx-auto mb-1.5 h-9 w-9 text-[#2F4728]" />
                <p className="text-base font-extrabold">Tiro al Blanco en el Pinar</p>
                <p className="mt-1 text-[11px] font-semibold text-[#1E3A1A]/90">
                  Con tu <strong>{equippedShotgunDef.name}</strong> dispones de hasta{' '}
                  <strong>{equippedShotgunDef.capacity} disparos</strong> por encuentro. Caza fauna, insectos raros y eventos míticos.
                </p>

                <div className="mt-3 grid grid-cols-2 gap-1.5 text-left text-[10px] font-extrabold">
                  <div className="rounded-lg bg-white/85 px-2.5 py-1.5 text-lime-800">
                    Común · Rápido
                  </div>
                  <div className="rounded-lg bg-white/85 px-2.5 py-1.5 text-sky-800">
                    Normal · Muy rápido
                  </div>
                  <div className="rounded-lg bg-white/85 px-2.5 py-1.5 text-violet-800">
                    Épico · Vertiginoso
                  </div>
                  <div className="rounded-lg bg-amber-100 px-2.5 py-1.5 text-amber-900">
                    Legendario · Casi imposible
                  </div>
                  <div className="col-span-2 flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-fuchsia-600 via-rose-500 to-amber-500 px-2.5 py-1.5 text-white shadow-sm">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    Mítico · Eventos sorpresa aleatorios
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6DFD5] bg-white p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-[#FAF8F5] border border-[#EFECE6] px-2.5 py-1.5">
                    <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#8C7B6B]">
                      <Crosshair className="h-3 w-3 text-[#3F5A36]" />
                      Escopeta
                    </div>
                    <p className="truncate text-xs font-extrabold text-[#241E1A]">
                      {equippedShotgunDef.name}
                    </p>
                    <p className="font-mono text-[10px] font-bold text-[#5C5147]">
                      {equippedShotgunDef.capacity} balas · {equippedShotgunUsesLabel}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F5] border border-[#EFECE6] px-2.5 py-1.5">
                    <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#8C7B6B]">
                      <Target className="h-3 w-3 text-[#B45309]" />
                      Cartuchos
                    </div>
                    <p className="font-mono text-sm font-black text-[#241E1A]">
                      {huntGear.ammo} balas
                    </p>
                    <p className="text-[10px] font-bold text-[#5C5147]">
                      {HUNTING_AMMO_UNIT_PRICE} GZC / disparo
                    </p>
                  </div>
                </div>
                {onOpenHuntShop && (
                  <button
                    type="button"
                    onClick={onOpenHuntShop}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8CBB8] bg-[#F7FEE7] py-1.5 text-[11px] font-extrabold text-[#365314] hover:bg-[#ECFCCB]"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    Comprar escopetas y balas en La Coracha
                  </button>
                )}
              </div>

              {isPracticeMode && (
                <div className="flex items-start gap-2.5 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-left text-amber-950">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="text-[11px] leading-snug">
                    <p className="font-extrabold">
                      {huntCapReady
                        ? 'Cupo listo para vender · Caza bloqueada'
                        : 'Cupo diario completado · Caza bloqueada'}
                    </p>
                    <p className="mt-0.5 font-medium text-amber-900">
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
                className="w-full rounded-xl bg-[#3F5A36] py-3.5 text-base font-extrabold text-white shadow-md hover:bg-[#32492C] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#DDD5C7] disabled:text-[#6B5B45]"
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
                className={`flex h-64 flex-col items-center justify-center rounded-2xl border-2 px-4 text-center text-white ${
                  isActiveMythic
                    ? 'border-fuchsia-400 bg-gradient-to-b from-[#2e1065] via-[#4c0519] to-[#09090b] animate-mega-glow'
                    : 'border-[#86EFAC] bg-gradient-to-b from-[#14532D] to-[#052E16]'
                }`}
              >
                <span className="relative flex h-16 w-16 items-center justify-center">
                  <span
                    className={`absolute h-16 w-16 animate-ping rounded-full ${
                      isActiveMythic ? 'bg-fuchsia-400/40' : 'bg-emerald-400/30'
                    }`}
                  />
                  {isActiveMythic ? (
                    <Sparkles className="h-10 w-10 text-amber-300 animate-pulse" />
                  ) : (
                    <Crosshair className="h-10 w-10 text-emerald-300 animate-spin" />
                  )}
                </span>
                {isActiveMythic && activeSpecies?.eventTitle ? (
                  <>
                    <span className="mt-3 rounded-full bg-fuchsia-500/30 border border-fuchsia-300/60 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-fuchsia-200">
                      ¡Evento Sorpresa Mítico!
                    </span>
                    <p className="mt-1.5 text-base font-black tracking-wide text-amber-200">
                      {activeSpecies.eventTitle}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-fuchsia-100">
                      Una presencia única cruza el pinar. ¡Tienes {loadedAmmoUi}{' '}
                      {loadedAmmoUi === 1 ? 'disparo' : 'disparos'}!
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-3 text-sm font-extrabold tracking-wide">
                      Rastreando movimiento entre los pinos...
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-emerald-200">
                      ¡Tendrás {loadedAmmoUi} {loadedAmmoUi === 1 ? 'disparo' : 'disparos'}! Prepárate...
                    </p>
                  </>
                )}
              </div>
            </div>
          ) : phase === 'aiming' && activeSpecies && activeParams ? (
            <div className="space-y-2.5">
              {/* Top HUD: Species + Brass Cartridges */}
              <div className="flex items-center justify-between rounded-xl border border-[#E6DFD5] bg-white px-3 py-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8C7B6B]">
                    Objetivo en movimiento
                  </span>
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-extrabold text-[#241E1A]">
                      {activeSpecies.name}
                    </p>
                    <span
                      className="shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase"
                      style={{
                        backgroundColor: activeSpecies.rarityBg,
                        color: activeSpecies.rarityColor,
                      }}
                    >
                      {activeSpecies.rarityLabel}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 flex flex-col items-end">
                  <span className="text-[9px] font-extrabold uppercase text-[#8C7B6B]">
                    Disparos
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5" aria-label={`${shotsLeftUi} disparos restantes`}>
                    {Array.from({ length: loadedAmmoUi }).map((_, idx) => {
                      const active = idx < shotsLeftUi;
                      return (
                        <span
                          key={idx}
                          className={`inline-block h-5 w-2.5 rounded-t-full border transition-all ${
                            active
                              ? 'border-amber-900 bg-gradient-to-b from-amber-300 via-amber-500 to-red-700 shadow-sm'
                              : 'border-slate-300 bg-slate-200 opacity-40 scale-90'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Forest Clearing Shooting Field */}
              <div
                className={`relative h-72 w-full overflow-hidden rounded-2xl border-4 shadow-inner touch-none ${
                  isActiveMythic
                    ? 'border-fuchsia-400 animate-mega-glow'
                    : activeSpecies.rarity === 'legendario'
                      ? 'border-amber-500 animate-mega-glow'
                      : 'border-[#1E293B]'
                } cursor-crosshair`}
                style={{
                  background: isActiveMythic
                    ? mythicFieldBg
                    : activeSpecies.rarity === 'legendario'
                      ? 'linear-gradient(180deg, #1E1B18 0%, #3F2A1A 38%, #1A2E1A 100%)'
                      : 'linear-gradient(180deg, #1E3A2F 0%, #2D5A3D 44%, #143622 100%)',
                }}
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
                {/* Layered Pine Forest Backdrop SVG */}
                <svg
                  viewBox="0 0 400 260"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
                >
                  {/* Sunbeam haze */}
                  <ellipse cx="200" cy="70" rx="150" ry="65" fill="#D9F99D" opacity="0.16" />
                  {/* Distant pine silhouettes */}
                  <path
                    d="M0 155 L28 95 L56 155 L84 85 L112 155 L146 100 L178 155 L212 90 L248 155 L280 88 L314 155 L348 100 L380 155 L400 115 L400 260 L0 260 Z"
                    fill="#0F291A"
                  />
                  {/* Midground rolling forest floor */}
                  <path
                    d="M0 190 Q95 162 200 182 T400 176 L400 260 L0 260 Z"
                    fill="#1B4332"
                  />
                  {/* Framing foreground pine trunks */}
                  <rect x="0" y="0" width="16" height="260" fill="#2A1D12" />
                  <rect x="384" y="0" width="16" height="260" fill="#2A1D12" />
                  {/* Tall grass tufts */}
                  <path
                    d="M36 240 L42 222 L48 240 M120 246 L127 226 L133 246 M268 242 L274 220 L282 242 M338 248 L345 228 L352 248"
                    stroke={isActiveMythic ? '#a855f7' : '#4D7C0F'}
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  {/* Mystic star/moon particles for mythic events */}
                  {isActiveMythic && (
                    <>
                      <circle
                        cx="320"
                        cy="46"
                        r="24"
                        fill={activeSpecies.slug === 'espiritu-alcornocal' ? '#dc2626' : '#f5d0fe'}
                        opacity="0.35"
                      />
                      <circle cx="64" cy="40" r="2.5" fill="#fef08a" opacity="0.9" />
                      <circle cx="140" cy="28" r="2" fill="#f0abfc" opacity="0.85" />
                      <circle cx="220" cy="52" r="2.2" fill="#67e8f9" opacity="0.8" />
                      <circle cx="280" cy="26" r="2" fill="#fef08a" opacity="0.9" />
                      <circle cx="96" cy="86" r="2" fill="#f0abfc" opacity="0.7" />
                    </>
                  )}
                </svg>

                {/* Mythic Event Top Badge */}
                {isActiveMythic && activeSpecies.eventTitle && (
                  <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-fuchsia-300/70 bg-black/60 px-2.5 py-0.5 text-[10px] font-black tracking-wide text-amber-200 backdrop-blur-sm">
                    <Sparkles className="h-3 w-3 text-fuchsia-300" />
                    {activeSpecies.eventTitle}
                  </div>
                )}

                {/* Muzzle / Hit Flash */}
                {flashUi !== 'none' && (
                  <div
                    className={`pointer-events-none absolute inset-0 transition-opacity ${
                      flashUi === 'hit' ? 'bg-amber-300/35' : 'bg-white/30'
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
                      <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-amber-300 bg-red-600/45 text-lg font-black text-amber-200 animate-ping">
                        ×
                      </div>
                    ) : (
                      <div className="h-4 w-4 rounded-full border-2 border-stone-200/80 bg-stone-900/75 shadow" />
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

                {/* Live Moving Animal Target (no CSS transition lag so hitbox matches pixels!) */}
                <div
                  className="pointer-events-none absolute flex items-center justify-center"
                  style={{
                    left: `${preyUi.x}%`,
                    top: `${preyUi.y}%`,
                    transform: `translate(-50%, -50%) scaleX(${preyUi.facingLeft ? -1 : 1})`,
                  }}
                >
                  <div
                    className={`rounded-full p-1 shadow-lg border ${
                      isActiveMythic
                        ? 'bg-fuchsia-950/65 border-fuchsia-300/90 shadow-[0_0_22px_rgba(232,121,249,0.85)]'
                        : activeSpecies.rarity === 'legendario'
                          ? 'bg-amber-950/60 border-amber-300/80 shadow-[0_0_16px_rgba(251,191,36,0.75)]'
                          : 'bg-black/35 border-white/30'
                    }`}
                  >
                    <AnimalIllustration species={activeSpecies} size={activeParams.spriteSize} />
                  </div>
                </div>

                {/* Live Rifle Reticle (desktop pointer follow) */}
                {cursorUi.visible && (
                  <div
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${cursorUi.x}%`, top: `${cursorUi.y}%` }}
                  >
                    <div className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-red-400/90 shadow-[0_0_8px_rgba(0,0,0,0.65)]">
                      <div className="absolute h-full w-[1.5px] bg-red-400/70" />
                      <div className="absolute h-[1.5px] w-full bg-red-400/70" />
                      <div className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                    </div>
                  </div>
                )}

                {/* Status Callout Banner */}
                {lastShotLabel && (
                  <div
                    className={`pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-lg px-3 py-1 text-[11px] font-black tracking-wide shadow ${
                      lastShotLabel.includes('IMPACTO')
                        ? 'bg-amber-400 text-[#1F070A]'
                        : 'bg-black/75 text-white'
                    }`}
                  >
                    {lastShotLabel}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] font-bold text-[#5C5147] px-1">
                <span>Toca o haz clic encima del animal para disparar.</span>
                <span className="font-mono text-[#3F5A36]">{shotsLeftUi}/{loadedAmmoUi}</span>
              </div>
            </div>
          ) : phase === 'caught' && rolled ? (
            <div className="space-y-3 text-center">
              <div
                className="rounded-2xl border-2 p-4"
                style={{
                  backgroundColor: rolled.species.rarityBg,
                  borderColor: rolled.species.rarityColor,
                }}
              >
                <div className="mb-1 flex items-center justify-center gap-1.5">
                  <Trophy className="h-4 w-4" style={{ color: rolled.species.rarityColor }} />
                  <span
                    className="text-xs font-black uppercase tracking-wider"
                    style={{ color: rolled.practice ? '#B45309' : rolled.species.rarityColor }}
                  >
                    {rolled.practice
                      ? '¡Acierto de práctica!'
                      : `¡Caza Exitosa (${rolled.species.rarityLabel})!`}
                  </span>
                </div>
                {rolled.species.eventTitle && (
                  <div className="mx-auto mb-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-black shadow-sm" style={{ color: rolled.species.rarityColor }}>
                    <Sparkles className="h-3 w-3" />
                    {rolled.species.eventTitle}
                  </div>
                )}
                <div className="mx-auto my-2 flex h-20 w-24 items-center justify-center rounded-2xl bg-white shadow-sm">
                  <AnimalIllustration species={rolled.species} size={68} />
                </div>
                <h3 className="font-display text-xl font-extrabold text-[#241E1A]">
                  {rolled.species.name}
                </h3>
                <p className="mt-1 text-xs font-medium text-[#5C5147]">
                  {rolled.species.description}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white/90 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-[#8C7B6B]">Peso</span>
                    <span className="font-mono text-sm font-extrabold text-[#241E1A]">
                      {rolled.weightGrams >= 1000
                        ? `${(rolled.weightGrams / 1000).toFixed(2)} kg`
                        : `${rolled.weightGrams} g`}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/90 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-[#8C7B6B]">
                      {rolled.practice ? 'Modo' : 'Valor La Coracha'}
                    </span>
                    {rolled.practice ? (
                      <span className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-amber-700">
                        Práctica (0 GZC)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-[#B45309]">
                        <Coins className="h-3.5 w-3.5" />
                        {rolled.valueGzc.toLocaleString('es-ES')} GZC
                      </span>
                    )}
                  </div>
                </div>
                {rolled.practice && (
                  <p className="mt-2.5 rounded-lg bg-amber-100/90 px-2.5 py-1.5 text-[10px] font-bold text-amber-900">
                    No se guarda en el inventario ni gasta equipo (límite diario hasta las 10:00).
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#D8CBB8] bg-white py-3 text-sm font-extrabold text-[#241E1A]"
                >
                  {rolled.practice ? 'Salir' : 'Guardar en inventario'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleStartHunt()}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-extrabold text-white ${
                    rolled.practice ? 'bg-amber-600' : 'bg-[#3F5A36]'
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
                    ? 'border-fuchsia-300 bg-fuchsia-50'
                    : 'border-red-200 bg-red-50'
                }`}
              >
                <p
                  className={`text-lg font-extrabold ${
                    activeSpecies?.rarity === 'mitico' ? 'text-fuchsia-950' : 'text-red-900'
                  }`}
                >
                  {activeSpecies?.rarity === 'mitico'
                    ? '¡Se desvaneció el evento mítico!'
                    : '¡Se escapó la pieza!'}
                </p>
                <p
                  className={`mt-1 text-xs font-semibold ${
                    activeSpecies?.rarity === 'mitico' ? 'text-fuchsia-800' : 'text-red-700'
                  }`}
                >
                  {missReason}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#D8CBB8] bg-white py-3 text-sm font-extrabold text-[#241E1A]"
                >
                  Salir
                </button>
                <button
                  type="button"
                  onClick={() => void handleStartHunt()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3F5A36] py-3 text-sm font-extrabold text-white"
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
