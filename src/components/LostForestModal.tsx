import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Clock,
  Compass,
  Crown,
  Heart,
  LogOut,
  Map as MapIcon,
  Pause,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
  Store,
  Sword,
  Target,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  isMusicEnabled,
  isSoundEnabled,
  setMusicEnabled,
  setSoundEnabled,
  subscribeAudioSettings,
} from '../lib/audio.ts';

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = path.startsWith('/api/') ? path : `/api${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await authFetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error HTTP ${res.status}`);
  }
  return data as T;
}
import {
  ALTAR_SELLOS_SPOT,
  FOREST_CHESTS,
  FOREST_ITEMS,
  FOREST_NPCS,
  FOREST_PORTALS,
  FOREST_QUESTS,
  LOST_FOREST_REGIONS,
  countDungeonRelics,
  createInitialLostForestState,
  ensureWeeklyLostForestState,
  formatWeeklyCountdown,
  getCurrentForestObjective,
  syncLostForestSealProgress,
  type ForestChestDef,
  type ForestCollectibleDef,
  type ForestEnemySpawnDef,
  type ForestInscriptionDef,
  type ForestNpcDef,
  type LostForestSaveState,
} from '../shared/lostForest.ts';
import type { BootstrapResponse } from '../shared/types.ts';
import { LostForestAudio } from '../game/lostForestAudio.ts';
import { LostForestEngine, type ForestHudSnapshot } from '../game/lostForestEngine.ts';
import { VirtualJoystick } from './VirtualJoystick.tsx';

interface LostForestModalProps {
  open: boolean;
  balance: number;
  onClose: () => void;
  onApplyState?: (state: BootstrapResponse) => void;
  onNotify?: (text: string) => void;
}

type DrawerTab = 'none' | 'inventory' | 'map' | 'quests' | 'merchant' | 'pause';

const INITIAL_HUD: ForestHudSnapshot = {
  region: 'sendero',
  regionName: 'El Sendero de los Susurros',
  regionSubtitle: 'Donde la niebla borra el camino de vuelta',
  hp: 3,
  maxHp: 3,
  stamina: 100,
  arrows: 12,
  activeTool: 'weapon',
  equippedWeapon: 'espada_guardabosques',
  equippedShield: 'escudo_corteza',
  playerX: 0,
  playerZ: 86,
  playerYaw: 0,
  interactPrompt: null,
  activeBoss: null,
  dungeonTrial: null,
  introActive: true,
  introShot: 1,
  introTitleVisible: false,
  isBlocking: false,
  inWater: false,
  damageFlash: 0,
  hitMarker: 0,
};

function getNpcDialogue(npcId: string, state: LostForestSaveState): string {
  const obj = getCurrentForestObjective(state);
  const stage = obj.stage;
  switch (npcId) {
    case 'npc_orel':
      if (stage === 'altar') {
        return '«¡Al fin llevas los tres Sellos sagrados! Camina unos pasos hasta el Altar Ancestral que tienes aquí al lado, en el Sendero de los Susurros, y haz tu ofrenda para forjar la Llave del Gran Árbol.»';
      }
      if (stage === 'tree') {
        return '«El Altar ha hablado y la Llave Ancestral ya es tuya. Sigue el sendero hacia el norte, hasta Aurelio, y cruza el umbral abierto en su tronco.»';
      }
      if (stage === 'done') {
        return '«El bosque respira en paz gracias a ti. La niebla se ha vuelto benigna y las aves cantan de nuevo en cada claro.»';
      }
      return '«Bienvenido al Bosque Perdido, viajero. Cruza los tres portales antiguos (Gigantes, Claro de las Hadas y Ruinas) y regresa luego al Altar Ancestral que ves cerca de mí. Si me traes 3 Semillas de Luz, te recompensaré.»';
    case 'npc_lina':
      if (stage === 'altar') {
        return '«¡Lo lograste! Ya tienes los tres Sellos. Vuelve al sur, al Sendero de los Susurros, y deposítalos en el Altar de los Tres Sellos.»';
      }
      if (stage === 'tree') {
        return '«He trazado la ruta directa al Corazón del Bosque: la entrada se ha abierto en el mismísimo rostro de Aurelio. ¡Buena suerte!»';
      }
      if (stage === 'done') {
        return '«¡Por fin mi brújula apunta al norte sin girar! Aunque todavía quedan pruebas ocultas en los tres portales.»';
      }
      return '«Mi mapa enloqueció al entrar al Bosque de los Gigantes. En las raíces profundas aguarda el Santuario de las Raíces, y su prueba cambia según el misterio que encuentres dentro.»';
    case 'npc_sira':
      if (stage === 'altar') {
        return '«Las aguas cantan tu nombre: los tres Sellos brillan en tu alforja. Regresa al Altar del Sendero de los Susurros para despertar la Llave del Gran Árbol.»';
      }
      if (stage === 'tree') {
        return '«La barrera ancestral del Gran Árbol ha caído. Presenta tu Llave frente a Aurelio y purifica su corazón.»';
      }
      if (stage === 'done') {
        return '«Las cascadas del Claro resplandecen como nunca. Puedes volver a cruzar los portales cuando desees contemplar el bosque sereno.»';
      }
      return '«Las aguas del Claro curan las heridas del alma. Tras la cascada luminosa se oculta un cofre con la Reliquia del Eco... y cerca hallarás la entrada al Templo de las Aguas.»';
    case 'npc_bram':
      if (stage === 'altar') {
        return '«¡Tres Sellos en mano! Antes de ofrecerlos en el Altar Ancestral del sur, llévate unos elixires: la batalla final contra Malvorn no será paseo.»';
      }
      if (stage === 'tree') {
        return '«¡Qué brillo tiene esa Llave Ancestral! Prepárate bien: el interior de Aurelio guarda a la Raíz Sombría.»';
      }
      return '«¡Oh! Un visitante con GazulCoins reales. Te vendo elixires, flechas y hojas rúnicas para sobrevivir a la niebla. No preguntes cómo llegué aquí.»';
    case 'npc_nera':
      if (stage === 'altar') {
        return '«Las estelas confirman la profecía: con los tres Sellos reunidos debes volver al Altar del Sendero de los Susurros. Allí se forjará la llave del trono de raíces.»';
      }
      if (stage === 'tree') {
        return '«El Corazón del Bosque aguarda bajo la corteza de Aurelio. Lleva tu Llave Ancestral hasta su umbral.»';
      }
      if (stage === 'done') {
        return '«La crónica de las ruinas al fin tiene un final luminoso. Gracias, guardián.»';
      }
      return '«Las Ruinas Olvidadas custodian el Santuario de la Niebla. Observa con cuidado el orden de las columnas y usa tu ingenio. Si me traes 3 Piedras Rúnicas, te ayudaré en tu travesía.»';
    case 'npc_aurelio':
      if (stage === 'altar') {
        return '«Siento el pulso de los tres Sellos en tu alforja... pero mi barrera aún no cederá. Regresa al Altar Ancestral en el Sendero de los Susurros, entrégalos allí y regresa con la Llave Ancestral del Corazón.»';
      }
      if (stage === 'tree') {
        return '«Mi sello ancestral se ha abierto... Acércate a mi umbral con la Llave del Corazón y desciende para derrotar a Malvorn, la Raíz Sombría. El destino del bosque descansa en tu espada.»';
      }
      if (stage === 'done') {
        return '«Gracias, valiente viajero... Siento de nuevo la savia dorada correr por mis ramas. Mientras viva el bosque, tu nombre resonará en el viento.»';
      }
      return `«Soy Aurelio, la memoria del bosque... Aún te faltan ${Math.max(0, 3 - obj.seals)} Sellos. Supera los tres portales antiguos y preséntalos después en el Altar Ancestral del Sendero de los Susurros.»`;
    default:
      return '...';
  }
}

export const LostForestModal: React.FC<LostForestModalProps> = ({
  open,
  balance,
  onClose,
  onApplyState,
  onNotify,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LostForestEngine | null>(null);
  const audioRef = useRef<LostForestAudio | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const forestStateRef = useRef<LostForestSaveState>(createInitialLostForestState());
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [forestState, setForestState] = useState<LostForestSaveState>(createInitialLostForestState);
  const [hud, setHud] = useState<ForestHudSnapshot>(INITIAL_HUD);
  const [drawer, setDrawer] = useState<DrawerTab>('none');
  const [toast, setToast] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [musicOn, setMusicOn] = useState(() => isMusicEnabled());

  useEffect(() => {
    return subscribeAudioSettings(() => {
      setSoundOn(isSoundEnabled());
      setMusicOn(isMusicEnabled());
    });
  }, []);
  const [dialogNpc, setDialogNpc] = useState<ForestNpcDef | null>(null);
  const [inscription, setInscription] = useState<ForestInscriptionDef | null>(null);
  const [chestReveal, setChestReveal] = useState<{ label: string; gzc: number; items: string[]; arrows: number } | null>(null);
  const [altarReveal, setAltarReveal] = useState<{ gzc: number; arrows: number; maxHp: number } | null>(null);
  const [isDead, setIsDead] = useState(false);
  const [endingOpen, setEndingOpen] = useState(false);
  const [busyBuy, setBusyBuy] = useState<string | null>(null);
  const [sprintOn, setSprintOn] = useState(false);
  const [countdownNow, setCountdownNow] = useState(() => Date.now());
  const lastInteractAtRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    setCountdownNow(Date.now());
    const id = window.setInterval(() => setCountdownNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [open]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const persistSave = async (next: LostForestSaveState) => {
    try {
      await apiFetch('/lost-forest/save', {
        method: 'POST',
        body: JSON.stringify({ forestState: next }),
      });
    } catch {
      // Keep client playing smoothly even if transient network glitch occurs
    }
  };

  const applyForestPatch = (patch: Partial<LostForestSaveState>, immediateSave = false) => {
    const next: LostForestSaveState = { ...forestStateRef.current, ...patch, updatedAt: new Date().toISOString() };
    forestStateRef.current = next;
    setForestState(next);
    engineRef.current?.syncState(next);
    if (immediateSave) {
      void persistSave(next);
    } else if (saveTimerRef.current === null) {
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void persistSave(forestStateRef.current);
      }, 1800);
    }
  };

  const claimServerReward = async (rewardId: string) => {
    try {
      const res = await apiFetch<{
        ok: boolean;
        rewarded: boolean;
        rewardGzc: number;
        items: { itemId: string; qty: number }[];
        arrows: number;
        forestState: LostForestSaveState;
        state: BootstrapResponse;
      }>('/lost-forest/claim-reward', {
        method: 'POST',
        body: JSON.stringify({ rewardId }),
      });
      if (res.forestState) {
        const cur = forestStateRef.current;
        // Preserve already-unlocked dungeon doors/switches against stale server snapshots
        const mergedSolved = Array.from(new Set([...(cur.solvedPuzzles ?? []), ...(res.forestState.solvedPuzzles ?? [])]));
        const mergedState: LostForestSaveState = {
          ...res.forestState,
          solvedPuzzles: mergedSolved,
          maxHp: 3,
          hp: res.forestState.maxHp > 3 ? Math.max(1, Math.min(3, Math.ceil((res.forestState.hp / res.forestState.maxHp) * 3))) : Math.max(1, Math.min(3, res.forestState.hp)),
        };
        forestStateRef.current = mergedState;
        setForestState(mergedState);
        engineRef.current?.syncState(mergedState);
      }
      if (res.state) {
        onApplyState?.(res.state);
      }
      return res;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setHud(INITIAL_HUD);
    setDrawer('none');
    setDialogNpc(null);
    setInscription(null);
    setChestReveal(null);
    setAltarReveal(null);
    setIsDead(false);
    setEndingOpen(false);

    const audio = new LostForestAudio();
    audio.prepare();
    audioRef.current = audio;

    (async () => {
      let initial = createInitialLostForestState();
      try {
        const res = await apiFetch<{ ok: boolean; forestState: LostForestSaveState }>('/lost-forest/state');
        if (res.forestState) initial = res.forestState;
      } catch {
        // Fallback to starter state cleanly
      }
      initial = {
        ...ensureWeeklyLostForestState(initial),
        introSeen: false,
        position: { region: 'sendero', x: 0, z: 86, yaw: 0 },
      };
      if (cancelled || !mountRef.current) {
        audio.dispose();
        if (audioRef.current === audio) audioRef.current = null;
        return;
      }
      forestStateRef.current = initial;
      setForestState(initial);
      setLoading(false);

      const engine = new LostForestEngine(mountRef.current, initial, audio, {
        onHudUpdate: (snap) => setHud(snap),
        onOpenChest: async (def: ForestChestDef) => {
          const res = await claimServerReward(`chest:${def.id}`);
          if (res) {
            setChestReveal({
              label: def.label,
              gzc: res.rewardGzc,
              items: (res.items ?? []).map((it) => `${it.qty}× ${FOREST_ITEMS[it.itemId]?.name ?? it.itemId}`),
              arrows: res.arrows ?? 0,
            });
            setDrawer('none');
          } else {
            showToast(`Cofre abierto: ${def.label} (recompensa pendiente de conexión)`);
          }
        },
        onCollectItem: (def: ForestCollectibleDef) => {
          const cur = forestStateRef.current;
          const isMushroom = def.itemId === 'seta_bosque';
          if (!isMushroom && cur.collectedItems.includes(def.id)) return;
          const nextInv = { ...cur.inventory, [def.itemId]: Math.min(99, (cur.inventory[def.itemId] ?? 0) + 1) };
          applyForestPatch({
            collectedItems: isMushroom ? cur.collectedItems : [...cur.collectedItems, def.id],
            inventory: nextInv,
          }, true);
          showToast(
            isMushroom
              ? 'Recogida: Seta del Bosque (+1 ♥ con el botón inferior derecho)'
              : `Recogido: ${FOREST_ITEMS[def.itemId]?.name ?? def.itemId}`,
          );
        },
        onInteractNpc: (def: ForestNpcDef) => {
          if (!forestStateRef.current.metNpcs.includes(def.id)) {
            applyForestPatch({ metNpcs: [...forestStateRef.current.metNpcs, def.id] });
          }
          setDialogNpc(def);
          if (def.isMerchant) {
            setDrawer('merchant');
          }
        },
        onReadInscription: (def: ForestInscriptionDef) => {
          if (!forestStateRef.current.readInscriptions.includes(def.id)) {
            applyForestPatch({ readInscriptions: [...forestStateRef.current.readInscriptions, def.id] });
          }
          setInscription(def);
        },
        onExitToJerez: () => {
          void persistSave({
            ...forestStateRef.current,
            introSeen: false,
            position: { region: 'sendero', x: 0, z: 86, yaw: 0 },
          });
          onClose();
        },
        onBossDefeated: async (def: ForestEnemySpawnDef) => {
          const res = await claimServerReward(`boss:${def.id}`);
          const synced = syncLostForestSealProgress(forestStateRef.current);
          forestStateRef.current = synced;
          setForestState(synced);
          engineRef.current?.syncState(synced);
          if (def.id === 'boss_malvorn') {
            await claimServerReward('quest:q_main_malvorn');
            setEndingOpen(true);
            applyForestPatch({ endingSeen: true }, true);
          } else {
            const gzc = res?.rewardGzc ?? def.rewardGzc ?? 0;
            const totalSeals = countDungeonRelics(synced.inventory);
            if (totalSeals >= 3 && !synced.altarUnlocked) {
              await claimServerReward('quest:q_main_sellos');
              showToast('¡Has reunido los 3 Sellos! Regresa al Altar Ancestral en el Sendero de los Susurros.');
            } else {
              showToast(`¡${def.name} derrotado! +${gzc.toLocaleString('es-ES')} GZC (${totalSeals}/3 Sellos)`);
            }
          }
        },
        onEnemyKilled: async () => {
          try {
            const res = await apiFetch<{
              ok: boolean;
              rewarded: boolean;
              limitReached: boolean;
              rewardGzc: number;
              state?: BootstrapResponse;
            }>('/lost-forest/enemy-kill', { method: 'POST' });
            if (res.state) onApplyState?.(res.state);
            if (res.rewarded && res.rewardGzc > 0) {
              showToast(`+${res.rewardGzc} GazulCoins`);
            } else if (res.limitReached) {
              showToast('Has alcanzado el límite de GazulCoins por enemigos.');
            }
          } catch {
            // Silent on transient connection drop
          }
        },
        onPlayerDied: () => {
          setIsDead(true);
        },
        onNotify: (msg) => showToast(msg),
        onStateMutated: (patch) => applyForestPatch(patch, Boolean(patch.solvedPuzzles || patch.hp !== undefined)),
        onSpiritDeerEncounter: async () => {
          showToast('¡Has avistado al legendario Ciervo Espectral!');
          await claimServerReward('quest:q_side_ciervo');
        },
        onIntroFinished: () => {
          applyForestPatch({ introSeen: true }, true);
        },
        onAltarOffering: async () => {
          const res = await claimServerReward('altar:tres_sellos');
          if (res?.rewarded) {
            setAltarReveal({
              gzc: res.rewardGzc ?? 3500,
              arrows: res.arrows ?? 10,
              maxHp: res.forestState?.maxHp ?? Math.max(130, forestStateRef.current.maxHp),
            });
            showToast('¡Llave Ancestral forjada! Acércate a Aurelio para entrar al Gran Árbol.');
          } else if (forestStateRef.current.altarUnlocked) {
            showToast('El Altar ya ha bendecido tu Llave Ancestral. Ve frente a Aurelio.');
          } else {
            showToast('Aún no puedes completar la ofrenda. Comprueba que llevas los 3 Sellos.');
          }
        },
        onTrialCompleted: async (dungeonId: string, variant: number) => {
          const res = await claimServerReward(`trial:${dungeonId}:${variant}`);
          if (res?.rewarded) {
            showToast(`¡Prueba superada! +${(res.rewardGzc ?? 850).toLocaleString('es-ES')} GZC y botín ancestral`);
          }
        },
      });
      engineRef.current = engine;
    })();

    return () => {
      cancelled = true;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (engineRef.current) {
        void persistSave({
          ...forestStateRef.current,
          introSeen: false,
          position: { region: 'sendero', x: 0, z: 86, yaw: 0 },
        });
        engineRef.current.dispose();
        engineRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.dispose();
        audioRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Pause 3D engine whenever an overlay drawer/modal is open
  useEffect(() => {
    const isAnyOverlay =
      drawer !== 'none' ||
      Boolean(dialogNpc) ||
      Boolean(inscription) ||
      Boolean(chestReveal) ||
      Boolean(altarReveal) ||
      isDead ||
      endingOpen;
    engineRef.current?.setPaused(isAnyOverlay);
  }, [drawer, dialogNpc, inscription, chestReveal, altarReveal, isDead, endingOpen]);

  // Animate the Great Tree's carved mouth while Aurelio is speaking
  useEffect(() => {
    engineRef.current?.setTreeSpeaking(Boolean(dialogNpc?.isTree));
  }, [dialogNpc]);

  // Draw rich antique cartographic fantasy map whenever Map drawer opens
  useEffect(() => {
    if (drawer !== 'map' || !mapCanvasRef.current) return;
    const canvas = mapCanvasRef.current;
    const ctx = canvas.getContext('2d')!;
    const W = canvas.width;
    const H = canvas.height;

    const toX = (wx: number) => 22 + ((wx + 104) / 208) * (W - 44);
    const toY = (wz: number) => 22 + ((wz + 104) / 208) * (H - 44);

    // 1. Aged parchment / forest cartography background
    const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 24, W / 2, H / 2, W * 0.72);
    bgGrad.addColorStop(0, '#2a3d2d');
    bgGrad.addColorStop(0.65, '#19291e');
    bgGrad.addColorStop(1, '#0e1711');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle antique cartographic grid lines
    ctx.strokeStyle = 'rgba(226, 204, 148, 0.08)';
    ctx.lineWidth = 1;
    for (let g = -80; g <= 80; g += 40) {
      ctx.beginPath();
      ctx.moveTo(toX(g), 18);
      ctx.lineTo(toX(g), H - 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(18, toY(g));
      ctx.lineTo(W - 18, toY(g));
      ctx.stroke();
    }

    // 2. Organic region washes & biome contours
    const regionMeta: { id: string; cx: number; cz: number; rx: number; ry: number; fill: string; trees: [number, number][] }[] = [
      { id: 'sendero', cx: 0, cz: 70, rx: 32, ry: 28, fill: '#4f7a48', trees: [[-20, 82], [-18, 60], [19, 80], [20, 56]] },
      { id: 'gigantes', cx: -60, cz: 10, rx: 40, ry: 34, fill: '#3f6b3a', trees: [[-82, 28], [-86, -8], [-42, -8], [-46, 30], [-74, 22]] },
      { id: 'hadas', cx: 58, cz: 10, rx: 40, ry: 34, fill: '#2c6f78', trees: [[32, 28], [46, -12], [86, 26], [86, -8]] },
      { id: 'ruinas', cx: 58, cz: -66, rx: 40, ry: 34, fill: '#5b5169', trees: [[32, -82], [84, -84], [86, -46], [30, -50]] },
      { id: 'pantano', cx: -58, cz: -64, rx: 40, ry: 34, fill: '#3a5443', trees: [[-84, -82], [-84, -46], [-34, -82], [-32, -46]] },
      { id: 'corazon', cx: 0, cz: -18, rx: 28, ry: 26, fill: '#6c6a34', trees: [[-18, -32], [18, -32], [-20, -4], [20, -4]] },
    ];

    for (const rm of regionMeta) {
      const disc = forestState.discoveredRegions.includes(rm.id as any);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(toX(rm.cx), toY(rm.cz), (rm.rx / 208) * (W - 44), (rm.ry / 208) * (H - 44), 0, 0, Math.PI * 2);
      ctx.fillStyle = disc ? `${rm.fill}99` : 'rgba(15, 25, 19, 0.72)';
      ctx.fill();
      ctx.strokeStyle = disc ? 'rgba(234, 211, 150, 0.25)' : 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash(disc ? [] : [4, 4]);
      ctx.stroke();
      ctx.restore();

      // Stylized woodland canopy silhouettes
      for (const [tx, tz] of rm.trees) {
        const px = toX(tx);
        const py = toY(tz);
        ctx.fillStyle = disc ? 'rgba(24, 54, 28, 0.85)' : 'rgba(16, 26, 20, 0.65)';
        ctx.beginPath();
        ctx.arc(px, py, 6.2, 0, Math.PI * 2);
        ctx.fill();
        if (disc) {
          ctx.fillStyle = 'rgba(104, 168, 92, 0.42)';
          ctx.beginPath();
          ctx.arc(px - 1.5, py - 1.5, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 3. Water bodies (Claro de las Hadas pond & waterfall + Pantano pools)
    const drawPool = (wx: number, wz: number, rx: number, rz: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(toX(wx), toY(wz), (rx / 208) * (W - 44), (rz / 208) * (H - 44), 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    drawPool(66, 8, 17, 13, 'rgba(56, 189, 248, 0.45)');
    drawPool(-56, -64, 19, 14, 'rgba(52, 110, 96, 0.5)');

    // 4. Winding golden-parchment trails connecting all regions
    const drawTrail = (pts: [number, number][]) => {
      ctx.strokeStyle = 'rgba(224, 196, 130, 0.55)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([x, z], i) => {
        if (i === 0) ctx.moveTo(toX(x), toY(z));
        else ctx.lineTo(toX(x), toY(z));
      });
      ctx.stroke();
      ctx.strokeStyle = 'rgba(110, 88, 52, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    drawTrail([[0, 96], [0, 70], [0, 38], [0, -16]]);
    drawTrail([[0, 42], [-30, 28], [-72, 12]]);
    drawTrail([[0, 42], [32, 26], [80, 14]]);
    drawTrail([[0, -16], [30, -42], [58, -86]]);
    drawTrail([[0, -16], [-32, -40], [-58, -64]]);

    // 5. Region labels (clean legible serif banner style)
    for (const r of Object.values(LOST_FOREST_REGIONS)) {
      if (r.isDungeon || !r.center) continue;
      const disc = forestState.discoveredRegions.includes(r.id);
      const lx = toX(r.center.x);
      const ly = toY(r.center.z) - 18;
      ctx.font = '700 9.5px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(8, 14, 10, 0.8)';
      ctx.fillText(disc ? r.name : '???', lx + 1, ly + 1);
      ctx.fillStyle = disc ? '#f5ebd1' : 'rgba(200, 210, 195, 0.45)';
      ctx.fillText(disc ? r.name : '???', lx, ly);
    }

    // 6. Subtle explored-step aura
    for (const cell of forestState.fogCells) {
      const [cx, cz] = cell.split(',').map(Number);
      if (!Number.isFinite(cx) || !Number.isFinite(cz)) continue;
      ctx.fillStyle = 'rgba(234, 218, 166, 0.08)';
      ctx.beginPath();
      ctx.arc(toX(cx * 10), toY(cz * 10), 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Discovered NPCs
    for (const npc of FOREST_NPCS) {
      if (npc.isTree) continue;
      if (!forestState.metNpcs.includes(npc.id) && !forestState.discoveredRegions.includes(npc.region)) continue;
      const nx = toX(npc.x);
      const ny = toY(npc.z);
      ctx.fillStyle = npc.isMerchant ? '#f59e0b' : '#93c5fd';
      ctx.beginPath();
      ctx.arc(nx, ny, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 8. Treasure Chests (gold box closed, muted dot open)
    for (const c of FOREST_CHESTS) {
      if (c.region.startsWith('dungeon_')) continue;
      const cx = toX(c.x);
      const cy = toY(c.z);
      const opened = forestState.openedChests.includes(c.id);
      if (opened) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
        ctx.fillRect(cx - 2.2, cy - 2.2, 4.4, 4.4);
      } else {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx - 3.6, cy - 3.0, 7.2, 6.0);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - 3.6, cy - 3.0, 7.2, 6.0);
      }
    }

    // 9. Portal Archway Runes
    for (const p of FOREST_PORTALS) {
      if (p.fromRegion.startsWith('dungeon_') || p.fromRegion === 'camara_final') continue;
      const px = toX(p.x);
      const py = toY(p.z);
      ctx.fillStyle = `${p.color}44`;
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, Math.PI, 0, false);
      ctx.lineTo(px + 5.5, py + 4);
      ctx.lineTo(px - 5.5, py + 4);
      ctx.closePath();
      ctx.stroke();
    }

    // 10. Altar of the Three Seals ornate star/diamond
    const ax = toX(ALTAR_SELLOS_SPOT.x);
    const ay = toY(ALTAR_SELLOS_SPOT.z);
    ctx.fillStyle = forestState.altarUnlocked ? '#34d399' : '#fde047';
    ctx.beginPath();
    ctx.moveTo(ax, ay - 8.5);
    ctx.lineTo(ax + 3, ay - 3);
    ctx.lineTo(ax + 8.5, ay);
    ctx.lineTo(ax + 3, ay + 3);
    ctx.lineTo(ax, ay + 8.5);
    ctx.lineTo(ax - 3, ay + 3);
    ctx.lineTo(ax - 8.5, ay);
    ctx.lineTo(ax - 3, ay - 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 11. Active Objective target highlight ring
    const obj = getCurrentForestObjective(forestState);
    if (obj.stage !== 'done') {
      const ox = toX(obj.targetX);
      const oy = toY(obj.targetZ);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ox, oy, 12.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(ox, oy, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 12. Player directional arrow showing facing yaw (only in overworld)
    if (!hud.region.startsWith('dungeon_') && hud.region !== 'camara_final') {
      const plx = toX(hud.playerX);
      const ply = toY(hud.playerZ);
      ctx.save();
      ctx.translate(plx, ply);
      ctx.rotate(-hud.playerYaw);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(5.8, 6);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-5.8, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 13. Ornate double brass border + cardinal rose
    ctx.strokeStyle = 'rgba(217, 179, 92, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(5, 5, W - 10, H - 10);
    ctx.strokeStyle = 'rgba(217, 179, 92, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    // Compass Rose (bottom-right corner)
    const rx = W - 34;
    const ry = H - 34;
    ctx.fillStyle = 'rgba(12, 20, 15, 0.85)';
    ctx.beginPath();
    ctx.arc(rx, ry, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 179, 92, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(rx, ry - 14);
    ctx.lineTo(rx + 4, ry);
    ctx.lineTo(rx - 4, ry);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(rx, ry + 14);
    ctx.lineTo(rx + 3.5, ry);
    ctx.lineTo(rx - 3.5, ry);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 8px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('N', rx, ry - 20);
  }, [drawer, forestState, hud.playerX, hud.playerZ, hud.playerYaw, hud.region]);

  // Keyboard shortcuts for Inventory (I/Tab), Map (M), Pause (Esc)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'i' || k === 'tab') {
        e.preventDefault();
        setDrawer((d) => (d === 'inventory' ? 'none' : 'inventory'));
      } else if (k === 'm') {
        setDrawer((d) => (d === 'map' ? 'none' : 'map'));
      } else if (k === 'escape') {
        setDialogNpc(null);
        setInscription(null);
        setChestReveal(null);
        setDrawer((d) => (d === 'none' ? 'pause' : 'none'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    audioRef.current?.syncMute();
  };

  const toggleMusic = () => {
    const next = !musicOn;
    setMusicEnabled(next);
    setMusicOn(next);
    audioRef.current?.syncMute();
  };

  const eatMushroomForHeart = () => {
    const count = forestState.inventory.seta_bosque ?? 0;
    if (count <= 0) {
      showToast('No tienes setas. Recoge setas rojas en el bosque para recuperar corazones.');
      return;
    }
    if (forestState.hp >= 3) {
      showToast('Ya tienes los 3 corazones llenos.');
      return;
    }
    const nextHp = Math.min(3, forestState.hp + 1);
    applyForestPatch({
      hp: nextHp,
      maxHp: 3,
      inventory: { ...forestState.inventory, seta_bosque: count - 1 },
    }, true);
    showToast(`+1 ♥ Corazón recuperado (${nextHp}/3)`);
  };

  const handleBuyMerchant = async (itemId: string) => {
    setBusyBuy(itemId);
    try {
      const res = await apiFetch<{
        ok: boolean;
        forestState: LostForestSaveState;
        state: BootstrapResponse;
        boughtName: string;
      }>('/lost-forest/buy-item', {
        method: 'POST',
        body: JSON.stringify({ itemId }),
      });
      if (res.forestState) {
        forestStateRef.current = res.forestState;
        setForestState(res.forestState);
        engineRef.current?.syncState(res.forestState);
      }
      if (res.state) onApplyState?.(res.state);
      showToast(`Comprado: ${res.boughtName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo comprar.');
    } finally {
      setBusyBuy(null);
    }
  };

  const handleQuestTurnIn = async (npcId: string) => {
    if (npcId === 'npc_orel' && (forestState.inventory.semilla_luz ?? 0) >= 3 && !forestState.completedQuests.includes('q_side_semillas')) {
      const res = await claimServerReward('quest:q_side_semillas');
      if (res?.rewarded) {
        showToast('¡Misión completada: Semillas de Esperanza! +1.500 GZC');
      }
    }
    if (npcId === 'npc_nera' && (forestState.inventory.piedra_runica ?? 0) >= 3 && !forestState.completedQuests.includes('q_side_ruinas')) {
      const res = await claimServerReward('quest:q_side_ruinas');
      if (res?.rewarded) {
        showToast('¡Misión completada: Ecos de Piedra! +2.000 GZC');
      }
    }
  };

  const relicsCount = countDungeonRelics(forestState.inventory);
  const currentObjective = getCurrentForestObjective(forestState);
  const merchantStock = Object.values(FOREST_ITEMS).filter((it) => Boolean(it.buyPrice));

  return (
    <div className="fixed inset-0 z-[90] bg-[#0a120d] text-[#efe8d3] overflow-hidden select-none font-sans">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 touch-none" />

      {/* Damage screen vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle, transparent 48%, rgba(220,38,38,${Math.min(0.65, hud.damageFlash * 1.4)}) 100%)`,
          }}
        />
      )}

      {/* Loading screen */}
      {loading && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#0a120d]">
          <Sparkles className="w-10 h-10 text-emerald-300 mb-3" />
          <h2 className="text-xl font-bold tracking-widest text-amber-200 uppercase">El Bosque Perdido</h2>
          <p className="text-xs text-emerald-200/70 mt-1">Cargando el sendero bajo la niebla...</p>
        </div>
      )}

      {/* Opening Cinematic Title Overlay */}
      {!loading && hud.introActive && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-between p-6 pointer-events-none">
          <div className="w-full flex justify-end">
            <button
              type="button"
              onClick={() => engineRef.current?.skipIntro()}
              className="pointer-events-auto px-3 py-1.5 rounded-lg bg-black/70 border border-amber-300/40 text-xs text-amber-100 font-semibold"
            >
              Saltar intro
            </button>
          </div>
          {hud.introTitleVisible && (
            <div className="text-center mb-16">
              <p className="text-xs tracking-[0.3em] uppercase text-emerald-300/80 mb-2">Aventura en Jerez Norte</p>
              <h1 className="text-3xl sm:text-5xl font-serif font-bold tracking-wider text-amber-200 drop-shadow-lg">
                EL BOSQUE PERDIDO
              </h1>
              <p className="text-sm sm:text-base italic text-[#e9e2cc]/90 mt-2">
                Algunos caminos no quieren ser encontrados
              </p>
            </div>
          )}
          <div />
        </div>
      )}

      {/* Main Active HUD (Hidden during intro) */}
      {!loading && !hud.introActive && (
        <>
          {/* Top-Left: 3-Heart System, Region & Compact Objective Tracker */}
          <div className="absolute top-2 left-2 z-20 flex flex-col gap-1 max-w-[186px] sm:max-w-[235px]">
            <div className="px-2 py-1.5 rounded-xl bg-[#0d1611]/90 border border-emerald-400/25">
              <div className="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px] font-bold text-amber-200">
                <span className="truncate">{hud.regionName}</span>
                <span className="text-emerald-300 shrink-0">{relicsCount}/3</span>
              </div>
              {/* Strict 3-Heart System (NO 100% bar!) */}
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1" aria-label={`Corazones: ${hud.hp} de 3`}>
                  {[0, 1, 2].map((idx) => {
                    const filled = idx < hud.hp;
                    return (
                      <Heart
                        key={idx}
                        className={`w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform ${
                          filled
                            ? 'text-rose-500 fill-rose-500 drop-shadow-[0_0_4px_rgba(244,63,94,0.55)]'
                            : 'text-white/25 fill-black/50'
                        }`}
                      />
                    );
                  })}
                </div>
                <span className="text-[10px] font-mono text-amber-200 shrink-0">🏹{hud.arrows}</span>
              </div>
              {/* Compact Stamina strip */}
              <div className="mt-1 h-1 rounded-full bg-black/60 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
                />
              </div>
            </div>

            {/* Compact Persistent Objective Tracker (collapsed during Boss fights so nothing overlaps!) */}
            {!hud.activeBoss && (
              <div className="px-2 py-1 rounded-xl bg-[#0d1611]/88 border border-amber-300/30">
                <div className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  {forestState.weeklyCompletedAt ? (
                    <Clock className="w-3 h-3 shrink-0 text-emerald-300" />
                  ) : (
                    <Compass className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate">
                    {forestState.weeklyCompletedAt ? 'Aventura semanal completada' : currentObjective.title}
                  </span>
                </div>
                <p className="text-[9px] leading-snug text-[#e9e2cc]/85 mt-0.5 line-clamp-2">
                  {forestState.weeklyCompletedAt
                    ? `Las mazmorras se reinician en ${formatWeeklyCountdown(forestState.weeklyResetAt, countdownNow)}`
                    : currentObjective.detail}
                </p>
              </div>
            )}

            {/* Active Dungeon Trial Badge (hidden while fighting boss to keep screen clear) */}
            {hud.dungeonTrial && !hud.activeBoss && (
              <div className="px-2 py-1 rounded-xl bg-[#101c16]/90 border border-sky-300/40">
                <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] font-bold text-sky-200">
                  <span className="truncate">{hud.dungeonTrial.name}</span>
                  <div className="flex items-center gap-1 shrink-0 font-mono">
                    <span className="text-amber-300">{hud.dungeonTrial.progress}</span>
                    {hud.dungeonTrial.timeLeft !== null && (
                      <span className={hud.dungeonTrial.timeLeft <= 20 ? 'text-rose-300' : 'text-emerald-300'}>
                        {Math.ceil(hud.dungeonTrial.timeLeft)}s
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-[8.5px] leading-snug text-white/75 mt-0.5 line-clamp-2">{hud.dungeonTrial.hint}</p>
              </div>
            )}
          </div>

          {/* Top-Right: Compact Adventure Menu Buttons (Volume icon moved inside Pause menu so zero overlap!) */}
          <div className="absolute top-2 right-1.5 z-20 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDrawer((d) => (d === 'inventory' ? 'none' : 'inventory'))}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#0d1611]/90 border border-amber-300/30 flex items-center justify-center text-amber-200"
              title="Inventario (I)"
            >
              <Backpack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawer((d) => (d === 'map' ? 'none' : 'map'))}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#0d1611]/90 border border-amber-300/30 flex items-center justify-center text-emerald-300"
              title="Mapa (M)"
            >
              <MapIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawer((d) => (d === 'quests' ? 'none' : 'quests'))}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#0d1611]/90 border border-amber-300/30 flex items-center justify-center text-sky-300"
              title="Misiones y Diario"
            >
              <ScrollText className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawer((d) => (d === 'pause' ? 'none' : 'pause'))}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#0d1611]/90 border border-amber-300/30 flex items-center justify-center text-amber-100"
              title="Pausa, Sonido y Guardar"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Non-overlapping Compact Boss Health Bar */}
          {hud.activeBoss && (
            <div className="absolute top-[74px] sm:top-2.5 left-1/2 -translate-x-1/2 z-20 w-[min(280px,76vw)] px-3 py-1.5 rounded-xl bg-[#1a0d16]/92 border border-amber-400/55 shadow-lg">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-200 mb-1">
                <span className="truncate">{hud.activeBoss.name}</span>
                <span className="shrink-0 ml-2 text-rose-300">Fase {hud.activeBoss.phase}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/75 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-600 to-amber-400 transition-all"
                  style={{ width: `${Math.max(0, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Subtle Center Crosshair */}
          <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
            <div
              className={`w-2 h-2 rounded-full border ${hud.hitMarker > 0.02 ? 'bg-amber-300 border-white scale-150' : 'bg-white/60 border-black/60'}`}
            />
          </div>

          {/* Toast Feedback (placed cleanly below Boss bar / top HUD with zero overlap!) */}
          {toast && (
            <div
              className={`absolute ${
                hud.activeBoss ? 'top-[130px] sm:top-[64px]' : 'top-[146px] sm:top-[132px]'
              } left-1/2 -translate-x-1/2 z-30 max-w-[88vw] px-3 py-1.5 rounded-xl bg-[#0d1611]/95 border border-emerald-400/50 text-[11px] font-semibold text-emerald-200 shadow-lg text-center`}
            >
              {toast}
            </div>
          )}

          {/* Contextual Interact Button (clear of BOTH VirtualJoystick & Combat Cluster on mobile + desktop!) */}
          {hud.interactPrompt && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const now = performance.now();
                if (now - lastInteractAtRef.current < 260) return;
                lastInteractAtRef.current = now;
                engineRef.current?.triggerInteract();
              }}
              onClick={(e) => {
                e.stopPropagation();
                const now = performance.now();
                if (now - lastInteractAtRef.current < 260) return;
                lastInteractAtRef.current = now;
                engineRef.current?.triggerInteract();
              }}
              className="absolute bottom-[184px] sm:bottom-[198px] left-1/2 -translate-x-1/2 z-30 max-w-[90vw] px-4 py-2.5 rounded-xl bg-[#0f2619]/95 border-2 border-amber-300/80 text-xs sm:text-sm font-bold text-amber-100 shadow-2xl flex items-center gap-2 touch-none active:scale-95"
            >
              <span className="px-1.5 py-0.5 rounded bg-amber-300/20 border border-amber-200/60 text-[10px] font-mono text-amber-200">
                E
              </span>
              <span className="truncate">{hud.interactPrompt}</span>
            </button>
          )}

          {/* Bottom-Left: Touch Joystick (works on mobile & desktop mouse) */}
          <div className="absolute bottom-1 left-1 z-20">
            <VirtualJoystick
              onMove={(dx, dy) => engineRef.current?.setJoystick(dx, dy)}
            />
          </div>

          {/* Bottom-Right: Compact Non-Overlapping Combat & Tool Action Cluster */}
          <div className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-1.5 touch-none select-none">
            {/* Tool & sprint bar */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const next = !sprintOn;
                  setSprintOn(next);
                  engineRef.current?.setSprint(next);
                }}
                className={`px-2 h-8 rounded-lg border text-[10px] font-extrabold tracking-wide ${sprintOn ? 'bg-amber-500/35 border-amber-300 text-amber-100' : 'bg-[#0d1611]/90 border-white/20 text-white/75'}`}
                title="Alternar correr (Shift)"
              >
                CORRER
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.switchTool('weapon');
                }}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center ${hud.activeTool === 'weapon' ? 'bg-amber-500/30 border-amber-300 text-amber-200' : 'bg-[#0d1611]/90 border-white/20 text-white/70'}`}
                title="Espada [1]"
              >
                <Sword className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.switchTool('bow');
                }}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center ${hud.activeTool === 'bow' ? 'bg-emerald-500/30 border-emerald-300 text-emerald-200' : 'bg-[#0d1611]/90 border-white/20 text-white/70'}`}
                title="Arco [2]"
              >
                <Target className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.switchTool('relic');
                }}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center ${hud.activeTool === 'relic' ? 'bg-yellow-500/30 border-yellow-300 text-yellow-200' : 'bg-[#0d1611]/90 border-white/20 text-white/70'}`}
                title="Reliquia del Eco [3]"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  eatMushroomForHeart();
                }}
                className={`px-2 h-8 rounded-lg border text-[10px] font-bold flex items-center gap-1 ${
                  (forestState.inventory.seta_bosque ?? 0) > 0 && hud.hp < 3
                    ? 'bg-rose-700/95 border-amber-200/80 text-white'
                    : 'bg-[#0d1611]/85 border-rose-400/35 text-rose-200/80'
                }`}
                title="Ofrecer vida (comer 1 seta para +1 corazón)"
              >
                <span>🍄</span>
                <span>{forestState.inventory.seta_bosque ?? 0}</span>
                <span className="text-[9px] text-rose-200">+♥</span>
              </button>
            </div>

            {/* Secondary row: Shield, Dash & Heavy Attack */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.setBlocking(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  engineRef.current?.setBlocking(false);
                }}
                onPointerCancel={() => engineRef.current?.setBlocking(false)}
                onPointerLeave={() => engineRef.current?.setBlocking(false)}
                className="w-10 h-10 rounded-full bg-[#0d1611]/90 border border-sky-300/45 flex items-center justify-center text-sky-200 active:scale-95"
                title="Bloquear (B / Clic der.)"
              >
                <Shield className="w-4 h-4" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.triggerDash();
                }}
                className="w-10 h-10 rounded-full bg-[#0d1611]/90 border border-emerald-300/45 text-[9px] font-bold text-emerald-200 active:scale-95"
                title="Esquivar (F)"
              >
                DASH
              </button>
              {hud.activeTool === 'weapon' && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    engineRef.current?.triggerAttack(true);
                  }}
                  className="px-2.5 h-9 rounded-full bg-rose-700/90 border border-amber-200/70 text-[10px] font-extrabold text-amber-50 shadow-lg active:scale-95"
                  title="Tajo fuerte (Q)"
                >
                  FUERTE
                </button>
              )}
            </div>

            {/* Primary thumb row: Jump & Attack */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.triggerJump();
                }}
                className="w-12 h-12 rounded-full bg-[#0d1611]/90 border border-amber-200/50 text-[10px] font-bold text-amber-100 shadow-lg active:scale-95"
                title="Saltar (Espacio)"
              >
                SALTO
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.triggerAttack(false);
                }}
                className="w-14 h-14 rounded-full bg-amber-600/95 border-2 border-amber-200 text-xs font-extrabold text-white shadow-xl active:scale-95"
                title="Atacar"
              >
                {hud.activeTool === 'bow' ? 'TIRO' : hud.activeTool === 'relic' ? 'ECO' : 'ATACAR'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Drawers (Inventory / Map / Quests / Merchant / Pause) */}
      {drawer !== 'none' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-3">
          <div className="w-full max-w-md max-h-[84vh] overflow-y-auto rounded-2xl bg-[#101a14] border border-amber-300/40 p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-emerald-300/20">
              <div className="flex items-center gap-2 text-amber-200 font-bold">
                {drawer === 'inventory' && <><Backpack className="w-4 h-4" /> Alforja del Aventurero</>}
                {drawer === 'map' && <><Compass className="w-4 h-4" /> Mapa del Bosque</>}
                {drawer === 'quests' && <><ScrollText className="w-4 h-4" /> Misiones y Diario</>}
                {drawer === 'merchant' && <><Store className="w-4 h-4" /> Bram el Buhonero</>}
                {drawer === 'pause' && <><Pause className="w-4 h-4" /> Pausa</>}
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrawer('none');
                  setDialogNpc(null);
                }}
                className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawer === 'inventory' && (
              <div className="space-y-2">
                <p className="text-[11px] text-emerald-200/80">Cartera GTA-Alcalá: <span className="font-bold text-amber-200">{balance.toLocaleString('es-ES')} GZC</span></p>
                <div className="grid grid-cols-1 gap-1.5">
                  {Object.entries(forestState.inventory)
                    .filter(([, qty]) => qty > 0)
                    .map(([id, qty]) => {
                      const def = FOREST_ITEMS[id];
                      if (!def) return null;
                      const isEquipped = forestState.equippedWeapon === id || forestState.equippedShield === id;
                      return (
                        <div key={id} className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/35 border border-white/10">
                          <div>
                            <div className="text-xs font-bold" style={{ color: def.color }}>{def.name} <span className="text-white/60">×{qty}</span></div>
                            <div className="text-[10px] text-white/65">{def.description}</div>
                          </div>
                          {def.category === 'arma' && (
                            <button
                              type="button"
                              onClick={() => applyForestPatch({ equippedWeapon: id, activeTool: 'weapon' }, true)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold ${isEquipped ? 'bg-emerald-700 text-white' : 'bg-amber-600 text-white'}`}
                            >
                              {isEquipped ? 'Equipada' : 'Equipar'}
                            </button>
                          )}
                          {def.category === 'escudo' && (
                            <button
                              type="button"
                              onClick={() => applyForestPatch({ equippedShield: id }, true)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold ${isEquipped ? 'bg-emerald-700 text-white' : 'bg-sky-700 text-white'}`}
                            >
                              {isEquipped ? 'Equipado' : 'Equipar'}
                            </button>
                          )}
                          {id === 'seta_bosque' && (
                            <button
                              type="button"
                              onClick={eatMushroomForHeart}
                              className="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-600 text-white"
                            >
                              Comer (+1 ♥)
                            </button>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {drawer === 'map' && (
              <div className="flex flex-col items-center gap-2">
                <canvas ref={mapCanvasRef} width={360} height={360} className="rounded-xl border border-amber-300/45 w-full max-w-[360px] shadow-2xl" />
                {(hud.region.startsWith('dungeon_') || hud.region === 'camara_final') && (
                  <p className="text-[10px] text-amber-200/90 bg-amber-950/50 border border-amber-400/30 rounded-lg px-2.5 py-1 text-center">
                    Estás dentro de: <span className="font-bold">{hud.regionName}</span>
                  </p>
                )}
                <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-white/80">
                  <span>▲ Flecha: Tú</span>
                  <span className="text-yellow-300">✦ Altar Ancestral</span>
                  <span className="text-amber-300">◎ Objetivo</span>
                  <span className="text-amber-300">■ Cofres</span>
                  <span className="text-emerald-300">∩ Portales</span>
                  <span className="text-sky-300">● NPCs</span>
                </div>
              </div>
            )}

            {drawer === 'quests' && (
              <div className="space-y-2">
                {FOREST_QUESTS.map((q) => {
                  const done = forestState.completedQuests.includes(q.id);
                  return (
                    <div key={q.id} className={`p-2.5 rounded-xl border ${done ? 'bg-emerald-950/50 border-emerald-400/40' : 'bg-black/35 border-white/10'}`}>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className={done ? 'text-emerald-300 line-through' : 'text-amber-200'}>{q.title}</span>
                        <span className="text-[10px] text-amber-300">+{q.rewardGzc.toLocaleString('es-ES')} GZC</span>
                      </div>
                      <p className="text-[11px] text-white/75 mt-1">{q.description}</p>
                    </div>
                  );
                })}
                <div className="pt-2 border-t border-white/10 text-[11px] text-emerald-200/80">
                  Enemigos derrotados: {forestState.stats.enemiesDefeated} · Cofres abiertos: {forestState.stats.chestsOpened}/{FOREST_CHESTS.length} · Estelas leídas: {forestState.readInscriptions.length}
                </div>
              </div>
            )}

            {drawer === 'merchant' && (
              <div className="space-y-2">
                <p className="text-xs text-amber-100/90 italic mb-2">{getNpcDialogue('npc_bram', forestState)}</p>
                <p className="text-[11px] text-amber-300 font-semibold">Tus GazulCoins: {balance.toLocaleString('es-ES')} GZC</p>
                {merchantStock.map((it) => {
                  const ownedGear = (it.category === 'arma' || it.category === 'escudo') && Boolean(forestState.inventory[it.id]);
                  return (
                    <div key={it.id} className="flex items-center justify-between p-2 rounded-xl bg-black/35 border border-white/10">
                      <div>
                        <div className="text-xs font-bold text-amber-200">{it.name}</div>
                        <div className="text-[10px] text-white/65">{it.description}</div>
                      </div>
                      <button
                        type="button"
                        disabled={ownedGear || busyBuy === it.id}
                        onClick={() => void handleBuyMerchant(it.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 disabled:bg-white/15 text-[10px] font-bold text-white shrink-0"
                      >
                        {ownedGear ? 'Tuyo' : `${it.buyPrice?.toLocaleString('es-ES')} GZC`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {drawer === 'pause' && (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setDrawer('none')}
                  className="w-full py-2.5 rounded-xl bg-emerald-700 font-bold text-sm"
                >
                  Continuar Explorando
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const pos = engineRef.current?.getCurrentPosition();
                    if (pos) await persistSave({ ...forestStateRef.current, position: pos });
                    showToast('Progreso guardado en la nube.');
                    onNotify?.('Partida de El Bosque Perdido guardada.');
                  }}
                  className="w-full py-2.5 rounded-xl bg-amber-700 font-bold text-sm"
                >
                  Guardar Partida
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawer('none');
                    engineRef.current?.respawnAtCheckpoint();
                  }}
                  className="w-full py-2.5 rounded-xl bg-white/10 font-bold text-sm flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> Ir frente al Altar de los Sellos
                </button>
                <button
                  type="button"
                  onClick={toggleMusic}
                  className="w-full py-2 rounded-xl bg-white/10 border border-white/15 font-bold text-sm flex items-center justify-center gap-2"
                >
                  {musicOn && soundOn ? <Volume2 className="w-4 h-4 text-emerald-300" /> : <VolumeX className="w-4 h-4 text-amber-300" />}
                  Música: {musicOn ? 'Activada' : 'Quitada'}
                </button>
                <button
                  type="button"
                  onClick={toggleSound}
                  className="w-full py-2 rounded-xl bg-white/10 border border-white/15 font-bold text-sm flex items-center justify-center gap-2"
                >
                  {soundOn ? <Volume2 className="w-4 h-4 text-emerald-300" /> : <VolumeX className="w-4 h-4 text-rose-300" />}
                  Sonido total: {soundOn ? 'Activado' : 'Silenciado'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 rounded-xl bg-rose-900/80 border border-rose-400/40 font-bold text-sm flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" /> Salir a Jerez de la Frontera
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* NPC Dialog Box */}
      {dialogNpc && drawer === 'none' && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 w-[min(460px,92vw)] rounded-2xl bg-[#101a14]/95 border border-amber-300/50 p-4 shadow-2xl">
          <div className="flex items-center justify-between mb-1.5">
            <div>
              <div className="text-sm font-bold text-amber-200">{dialogNpc.name}</div>
              <div className="text-[10px] text-emerald-300/80">{dialogNpc.role}</div>
            </div>
            <button type="button" onClick={() => setDialogNpc(null)} className="p-1 text-white/70">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[#efe8d3]">{getNpcDialogue(dialogNpc.id, forestState)}</p>
          <div className="mt-3 flex justify-end gap-2">
            {(dialogNpc.id === 'npc_orel' && (forestState.inventory.semilla_luz ?? 0) >= 3 && !forestState.completedQuests.includes('q_side_semillas')) && (
              <button
                type="button"
                onClick={() => void handleQuestTurnIn(dialogNpc.id)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-xs font-bold"
              >
                Entregar 3 Semillas de Luz
              </button>
            )}
            {(dialogNpc.id === 'npc_nera' && (forestState.inventory.piedra_runica ?? 0) >= 3 && !forestState.completedQuests.includes('q_side_ruinas')) && (
              <button
                type="button"
                onClick={() => void handleQuestTurnIn(dialogNpc.id)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-xs font-bold"
              >
                Entregar 3 Piedras Rúnicas
              </button>
            )}
            <button type="button" onClick={() => setDialogNpc(null)} className="px-3 py-1.5 rounded-lg bg-amber-700 text-xs font-bold">
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Inscription Reader */}
      {inscription && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#161c17] border border-sky-300/45 p-5 text-center">
            <h3 className="text-base font-serif font-bold text-amber-200">{inscription.title}</h3>
            <p className="text-sm italic text-sky-100/90 mt-3 leading-relaxed">{inscription.text}</p>
            <button type="button" onClick={() => setInscription(null)} className="mt-4 px-4 py-1.5 rounded-xl bg-amber-700 text-xs font-bold">
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Chest Reward Modal */}
      {chestReveal && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-[#182016] border border-amber-300/70 p-5 text-center shadow-2xl">
            <Crown className="w-8 h-8 text-amber-300 mx-auto mb-2" />
            <h3 className="text-base font-bold text-amber-200">{chestReveal.label}</h3>
            {chestReveal.gzc > 0 && (
              <p className="text-sm font-bold text-emerald-300 mt-2">+{chestReveal.gzc.toLocaleString('es-ES')} GazulCoins</p>
            )}
            {chestReveal.items.map((line) => (
              <p key={line} className="text-xs text-[#efe8d3] mt-1">{line}</p>
            ))}
            {chestReveal.arrows > 0 && <p className="text-xs text-amber-100 mt-1">+{chestReveal.arrows} Flechas</p>}
            <button type="button" onClick={() => setChestReveal(null)} className="mt-4 px-4 py-2 rounded-xl bg-amber-600 text-xs font-bold w-full">
              ¡Continuar!
            </button>
          </div>
        </div>
      )}

      {/* Altar of the Three Seals Reward Ceremony */}
      {altarReveal && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#152218] border-2 border-yellow-300/80 p-6 text-center shadow-2xl">
            <Sparkles className="w-10 h-10 text-yellow-300 mx-auto mb-2" />
            <h3 className="text-lg font-serif font-bold text-amber-200">El Altar Ha Respondido</h3>
            <p className="text-xs text-emerald-100/90 mt-2 leading-relaxed">
              Los tres Sellos se funden en una sola llama dorada y forjan la llave del Gran Árbol Sabio.
            </p>
            <div className="mt-3 space-y-1.5 text-xs font-semibold">
              <p className="text-yellow-300">✦ Llave Ancestral del Corazón</p>
              <p className="text-rose-300">♥ Corazón Sagrado (Reliquia ancestral)</p>
              <p className="text-emerald-300">+{altarReveal.gzc.toLocaleString('es-ES')} GazulCoins</p>
              {altarReveal.arrows > 0 && <p className="text-amber-100">+{altarReveal.arrows} Flechas</p>}
            </div>
            <p className="text-[11px] text-amber-200/90 mt-3 italic">
              Siguiente paso: dirígete al norte, frente a Aurelio, y entra al Interior del Gran Árbol.
            </p>
            <button type="button" onClick={() => setAltarReveal(null)} className="mt-4 px-4 py-2 rounded-xl bg-amber-600 text-xs font-bold w-full">
              ¡Hacia el Gran Árbol!
            </button>
          </div>
        </div>
      )}

      {/* Death & Checkpoint Respawn Overlay */}
      {isDead && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-6 text-center">
          <h2 className="text-3xl font-serif font-bold text-rose-400">Has caído en la espesura</h2>
          <p className="text-sm text-white/75 mt-2 max-w-xs">
            Tu progreso, sellos, llaves y cofres abiertos permanecen a salvo. Regresarás al inicio, frente al Altar de las runas.
          </p>
          <button
            type="button"
            onClick={() => {
              setIsDead(false);
              engineRef.current?.respawnAtCheckpoint();
            }}
            className="mt-5 px-5 py-2.5 rounded-xl bg-emerald-700 font-bold text-sm"
          >
            Despertar frente al Altar de los Sellos
          </button>
        </div>
      )}

      {/* Ending Victory Sequence */}
      {endingOpen && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#09140d]/95 p-6 text-center">
          <Crown className="w-12 h-12 text-amber-300 mb-3" />
          <h2 className="text-3xl sm:text-4xl font-serif font-bold text-amber-200">El Corazón Late de Nuevo</h2>
          <p className="text-sm text-emerald-100/90 mt-3 max-w-md leading-relaxed">
            Has derrotado a Malvorn, la Raíz Sombría. La niebla se abre sobre el Gran Árbol Ancestral y la luz dorada
            vuelve a iluminar los senderos del Bosque Perdido. ¡Has recibido 12.000 GazulCoins y el emblema supremo!
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-black/55 border border-emerald-400/40 px-4 py-2 text-xs text-emerald-200 font-semibold">
            <Clock className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Próximo reinicio semanal en {formatWeeklyCountdown(forestState.weeklyResetAt, countdownNow)}</span>
          </div>
          <div className="mt-6 flex gap-3">
            <button type="button" onClick={() => setEndingOpen(false)} className="px-4 py-2 rounded-xl bg-emerald-700 font-bold text-xs">
              Seguir explorando
            </button>
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-amber-600 font-bold text-xs">
              Volver a Jerez
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
