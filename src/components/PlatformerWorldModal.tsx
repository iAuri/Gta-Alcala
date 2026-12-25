import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Coins,
  Flame,
  Heart,
  Lock,
  Play,
  RotateCcw,
  Skull,
  Sparkles,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  getLevelHeartPickup,
  getLevelMaxHearts,
  getPlatformerLevel,
  PLATFORMER_LEVELS,
  type PlatformerLevelDef,
} from '../shared/platformer.ts';
import type {
  PlatformerCoopPartnerState,
  PlatformerCoopRoomInfo,
  PlatformerLevelProgressInfo,
  PlayerProfile,
} from '../shared/types.ts';
import { sfx } from '../lib/audio.ts';
import { PlatformerScene3D, type LivePartnerSnapshot } from '../game/platformerScene3D.ts';

interface Props {
  profile: PlayerProfile;
  myUid: string;
  progress: PlatformerLevelProgressInfo[];
  coopRooms: PlatformerCoopRoomInfo[];
  onClose: () => void;
  onCompleteLevel: (
    levelId: number,
    coinsCollected: number,
    coopRoomId?: string,
  ) => Promise<{
    isFirstClear: boolean;
    coinsCredited: number;
    bonusGzc: number;
    totalEarned: number;
    bestCoins: number;
  } | null>;
  onSendCoopMessage: (payload: Record<string, unknown>) => void;
  onSubscribeCoop: (cb: (msg: Record<string, unknown>) => void) => () => void;
}

const LOGICAL_W = 860;
const LOGICAL_H = 540;
const PLAYER_W = 28;
const PLAYER_H = 38;
const GRAVITY = 1520;
const MOVE_SPEED = 275;
const JUMP_VEL = -625;
const SPRING_VEL = -820;

interface LivePlatform {
  baseX: number;
  baseY: number;
  prevX: number;
  prevY: number;
  x: number;
  y: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
  kind: 'ground' | 'brick' | 'stone' | 'pipe' | 'moving';
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  moveSpeed?: number;
  sticky?: boolean;
}

interface LiveBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  remaining: number;
  bumpOffset: number;
}

interface LiveCoin {
  x: number;
  y: number;
  value: number;
  collected: boolean;
}

interface LiveEnemy {
  x: number;
  y: number;
  w: number;
  h: number;
  minX: number;
  maxX: number;
  speed: number;
  dir: 1 | -1;
  kind: 'bichito' | 'escarabajo' | 'diablillo' | 'babosa';
  alive: boolean;
  squashTimer: number;
  slimeDropTimer: number;
}

interface LiveFireball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  ttl: number;
}

interface LiveSlimePatch {
  id: number;
  x: number;
  y: number;
  w: number;
  age: number;
  ttl: number;
}

interface FloatingFx {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  ttl: number;
}

interface WorldRuntime {
  level: PlatformerLevelDef;
  elapsed: number;
  camX: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  ridingPlatIdx: number | null;
  coyoteTimer: number;
  jumpBufferTimer: number;
  invulnTimer: number;
  warpCooldown: number;
  stickyLabelCooldown: number;
  safeX: number;
  safeY: number;
  hearts: number;
  maxHearts: number;
  coins: number;
  cleared: boolean;
  flagProgress: number;
  dead: boolean;
  spectating: boolean;
  platforms: LivePlatform[];
  blocks: LiveBlock[];
  coinItems: LiveCoin[];
  heartPickup: { x: number; y: number; collected: boolean };
  enemies: LiveEnemy[];
  fireballs: LiveFireball[];
  slimes: LiveSlimePatch[];
  shooterTimers: { timer: number; burstLeft: number; burstDelay: number }[];
  popups: FloatingFx[];
}

function createRuntime(level: PlatformerLevelDef): WorldRuntime {
  const maxHearts = getLevelMaxHearts(level);
  const heartPos = getLevelHeartPickup(level);
  return {
    level,
    elapsed: 0,
    camX: 0,
    px: level.spawnX,
    py: level.spawnY,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    ridingPlatIdx: null,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    invulnTimer: 0,
    warpCooldown: 0,
    stickyLabelCooldown: 0,
    safeX: level.spawnX,
    safeY: level.spawnY,
    hearts: maxHearts,
    maxHearts,
    coins: 0,
    cleared: false,
    flagProgress: 0,
    dead: false,
    spectating: false,
    platforms: level.platforms.map((p) => ({
      baseX: p.x,
      baseY: p.y,
      prevX: p.x,
      prevY: p.y,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      dx: 0,
      dy: 0,
      kind: p.kind,
      moveAxis: p.moveAxis,
      moveRange: p.moveRange,
      moveSpeed: p.moveSpeed,
      sticky: p.sticky,
    })),
    blocks: level.bonusBlocks.map((b) => ({
      x: b.x,
      y: b.y,
      w: 36,
      h: 36,
      remaining: b.coins,
      bumpOffset: 0,
    })),
    coinItems: level.coins.map((c) => ({ ...c, collected: false })),
    heartPickup: { x: heartPos.x, y: heartPos.y, collected: false },
    enemies: level.enemies.map((e, idx) => ({
      x: e.x,
      y: e.y,
      w: 30,
      h: 28,
      minX: e.minX,
      maxX: e.maxX,
      speed: e.speed,
      dir: 1,
      kind: e.kind,
      alive: true,
      squashTimer: 0,
      slimeDropTimer: 0.35 + (idx % 3) * 0.2,
    })),
    fireballs: [],
    slimes: [],
    shooterTimers: (level.fireShooters ?? []).map((fs) => ({
      timer: Math.max(0.1, fs.interval - (fs.phase ?? 0)),
      burstLeft: 0,
      burstDelay: 0,
    })),
    popups: [],
  };
}

function overlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function circleRectOverlap(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

export const PlatformerWorldModal: React.FC<Props> = ({
  profile,
  myUid,
  progress,
  coopRooms,
  onClose,
  onCompleteLevel,
  onSendCoopMessage,
  onSubscribeCoop,
}) => {
  const [activeWorldTab, setActiveWorldTab] = useState<1 | 2 | 3>(3);
  const [pendingLevel, setPendingLevel] = useState<PlatformerLevelDef | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<PlatformerLevelDef | null>(null);
  const [waitingRoom, setWaitingRoom] = useState<PlatformerCoopRoomInfo | null>(null);
  const [activeCoopRoom, setActiveCoopRoom] = useState<PlatformerCoopRoomInfo | null>(null);
  const [coopReadyVote, setCoopReadyVote] = useState<{
    myLevelId: number | null;
    partnerLevelId: number | null;
  }>({ myLevelId: null, partnerLevelId: null });
  const [coopNotice, setCoopNotice] = useState<string | null>(null);
  const [partnerHearts, setPartnerHearts] = useState<number>(3);
  const [spectatingPartner, setSpectatingPartner] = useState(false);

  const [hudCoins, setHudCoins] = useState(0);
  const [hudHearts, setHudHearts] = useState(3);
  const [hudMaxHearts, setHudMaxHearts] = useState(3);
  const [phase, setPhase] = useState<
    'select' | 'lobby' | 'playing' | 'gameover' | 'clearing' | 'victory'
  >('select');
  const [rewardInfo, setRewardInfo] = useState<{
    isFirstClear: boolean;
    coinsCredited: number;
    bonusGzc: number;
    totalEarned: number;
    bestCoins: number;
  } | null>(null);
  const [rewardError, setRewardError] = useState<string | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<WorldRuntime | null>(null);
  const nextPopupIdRef = useRef(1);
  const inputRef = useRef({ left: false, right: false, jumpHeld: false });
  const dpadPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);
  const [touchState, setTouchState] = useState({ left: false, right: false, jump: false });
  const clearedSentRef = useRef(false);
  const victoryTimeoutRef = useRef<number | null>(null);
  const resultShownAtRef = useRef(0);
  const wasCoopSessionRef = useRef(false);

  const activeCoopRoomRef = useRef<PlatformerCoopRoomInfo | null>(null);
  activeCoopRoomRef.current = activeCoopRoom;
  const waitingRoomRef = useRef<PlatformerCoopRoomInfo | null>(null);
  waitingRoomRef.current = waitingRoom;
  const partnerTargetRef = useRef<PlatformerCoopPartnerState | null>(null);
  const partnerSmoothRef = useRef<LivePartnerSnapshot | null>(null);
  const finishLevelRef = useRef<
    ((levelId: number, coinsCollected: number, coopRoomId?: string) => Promise<void>) | null
  >(null);

  const clearVictoryTimeout = useCallback(() => {
    if (victoryTimeoutRef.current !== null) {
      window.clearTimeout(victoryTimeoutRef.current);
      victoryTimeoutRef.current = null;
    }
  }, []);

  const startLevel = useCallback(
    (lvl: PlatformerLevelDef, coopRoom: PlatformerCoopRoomInfo | null = null) => {
      sfx.tap();
      clearVictoryTimeout();
      clearedSentRef.current = false;
      wasCoopSessionRef.current = Boolean(coopRoom);
      setRewardInfo(null);
      setRewardError(null);
      setCoopNotice(null);
      setCoopReadyVote({ myLevelId: null, partnerLevelId: null });
      setSpectatingPartner(false);
      setPendingLevel(null);
      setWaitingRoom(null);
      setActiveCoopRoom(coopRoom);
      setSelectedLevel(lvl);
      const maxH = getLevelMaxHearts(lvl);
      setPartnerHearts(maxH);

      if (coopRoom) {
        const initPartner: PlatformerCoopPartnerState = {
          px: lvl.spawnX + 18,
          py: lvl.spawnY,
          vx: 0,
          facing: 1,
          onGround: false,
          invulnTimer: 0,
          hearts: maxH,
          dead: false,
        };
        partnerTargetRef.current = initPartner;
        partnerSmoothRef.current = { ...initPartner };
      } else {
        partnerTargetRef.current = null;
        partnerSmoothRef.current = null;
      }

      const rt = createRuntime(lvl);
      runtimeRef.current = rt;
      setHudCoins(0);
      setHudMaxHearts(maxH);
      setHudHearts(maxH);
      dpadPointerIdRef.current = null;
      jumpPointerIdRef.current = null;
      inputRef.current = { left: false, right: false, jumpHeld: false };
      setTouchState({ left: false, right: false, jump: false });
      setPhase('playing');
    },
    [clearVictoryTimeout],
  );

  const openLevelLobby = useCallback(
    (lvl: PlatformerLevelDef) => {
      sfx.tap();
      clearVictoryTimeout();
      wasCoopSessionRef.current = false;
      setCoopNotice(null);
      setCoopReadyVote({ myLevelId: null, partnerLevelId: null });
      setWaitingRoom(null);
      setActiveCoopRoom(null);
      setPendingLevel(lvl);
      setSelectedLevel(lvl);
      setPhase('lobby');
    },
    [clearVictoryTimeout],
  );

  const leaveCoopAndReset = useCallback(() => {
    clearVictoryTimeout();
    if (waitingRoomRef.current || activeCoopRoomRef.current) {
      onSendCoopMessage({ type: 'coop:leave' });
    }
    wasCoopSessionRef.current = false;
    setWaitingRoom(null);
    setActiveCoopRoom(null);
    setCoopReadyVote({ myLevelId: null, partnerLevelId: null });
    partnerTargetRef.current = null;
    partnerSmoothRef.current = null;
    setSpectatingPartner(false);
  }, [clearVictoryTimeout, onSendCoopMessage]);

  useEffect(() => {
    return () => {
      clearVictoryTimeout();
      if (waitingRoomRef.current || activeCoopRoomRef.current) {
        onSendCoopMessage({ type: 'coop:leave' });
      }
    };
  }, [clearVictoryTimeout, onSendCoopMessage]);

  // Subscribe to WebSocket co-op events
  useEffect(() => {
    return onSubscribeCoop((msg) => {
      const type = String(msg.type ?? '');
      if (type === 'coop:created' && msg.room) {
        setWaitingRoom(msg.room as PlatformerCoopRoomInfo);
        setCoopNotice(null);
      } else if (type === 'coop:error' && typeof msg.message === 'string') {
        setCoopNotice(msg.message);
      } else if (type === 'coop:started' && msg.room) {
        const room = msg.room as PlatformerCoopRoomInfo;
        const lvl = getPlatformerLevel(room.levelId);
        if (lvl) {
          startLevel(lvl, room);
        }
      } else if (type === 'coop:ready-state') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : '';
        const room = activeCoopRoomRef.current;
        if (!room || room.roomId !== roomId) return;
        const isHost = room.hostUid === myUid;
        const hostLevelId = typeof msg.hostLevelId === 'number' ? msg.hostLevelId : null;
        const guestLevelId = typeof msg.guestLevelId === 'number' ? msg.guestLevelId : null;
        setCoopReadyVote({
          myLevelId: isHost ? hostLevelId : guestLevelId,
          partnerLevelId: isHost ? guestLevelId : hostLevelId,
        });
      } else if (type === 'coop:partner-left') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : '';
        const pname = typeof msg.partnerName === 'string' ? msg.partnerName : 'Tu compañero';
        if (activeCoopRoomRef.current?.roomId === roomId) {
          setActiveCoopRoom(null);
          setCoopReadyVote({ myLevelId: null, partnerLevelId: null });
          partnerTargetRef.current = null;
          partnerSmoothRef.current = null;
          setCoopNotice(`${pname} ha salido de la sala.`);
          const rt = runtimeRef.current;
          if (rt && rt.spectating && !rt.cleared) {
            resultShownAtRef.current = Date.now();
            setPhase('gameover');
          } else if (rt && !rt.cleared) {
            rt.popups.push({
              id: nextPopupIdRef.current++,
              x: rt.px + PLAYER_W / 2,
              y: rt.py - 18,
              text: `${pname} salió`,
              color: '#FCA5A5',
              age: 0,
              ttl: 1.5,
            });
          }
        }
      } else if (type === 'coop:state' && msg.state) {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : '';
        if (activeCoopRoomRef.current?.roomId !== roomId) return;
        const st = msg.state as PlatformerCoopPartnerState;
        partnerTargetRef.current = st;
        setPartnerHearts(st.hearts);
        const rt = runtimeRef.current;
        if (st.dead && rt && rt.spectating && !rt.cleared) {
          resultShownAtRef.current = Date.now();
          setPhase('gameover');
        }
      } else if (type === 'coop:event') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : '';
        if (activeCoopRoomRef.current?.roomId !== roomId) return;
        const rt = runtimeRef.current;
        if (!rt) return;
        const kind = String(msg.kind ?? '');
        const index = typeof msg.index === 'number' ? msg.index : -1;

        if (kind === 'coin' && index >= 0 && rt.coinItems[index] && !rt.coinItems[index].collected) {
          const c = rt.coinItems[index];
          c.collected = true;
          rt.coins += c.value;
          setHudCoins(rt.coins);
          sfx.coin();
          rt.popups.push({
            id: nextPopupIdRef.current++,
            x: c.x,
            y: c.y - 8,
            text: `+${c.value}`,
            color: '#FDE047',
            age: 0,
            ttl: 0.55,
          });
        } else if (kind === 'block' && index >= 0 && rt.blocks[index] && rt.blocks[index].remaining > 0) {
          const b = rt.blocks[index];
          b.remaining -= 1;
          b.bumpOffset = 10;
          rt.coins += 3;
          setHudCoins(rt.coins);
          sfx.blockHit();
          rt.popups.push({
            id: nextPopupIdRef.current++,
            x: b.x + b.w / 2,
            y: b.y - 6,
            text: '+3 GZC',
            color: '#FDE047',
            age: 0,
            ttl: 0.75,
          });
        } else if (kind === 'enemy' && index >= 0 && rt.enemies[index] && rt.enemies[index].alive) {
          const e = rt.enemies[index];
          e.alive = false;
          e.squashTimer = 0.45;
          const bonus = e.kind === 'babosa' ? 8 : 5;
          rt.coins += bonus;
          setHudCoins(rt.coins);
          sfx.stomp();
          rt.popups.push({
            id: nextPopupIdRef.current++,
            x: e.x + e.w / 2,
            y: e.y - 6,
            text: `+${bonus} GZC`,
            color: '#86EFAC',
            age: 0,
            ttl: 0.75,
          });
        } else if (kind === 'heart' && !rt.heartPickup.collected) {
          rt.heartPickup.collected = true;
          if (rt.hearts < rt.maxHearts) {
            rt.hearts += 1;
            setHudHearts(rt.hearts);
            rt.popups.push({
              id: nextPopupIdRef.current++,
              x: rt.heartPickup.x,
              y: rt.heartPickup.y - 10,
              text: '+1 ♥',
              color: '#FB7185',
              age: 0,
              ttl: 0.85,
            });
          } else {
            rt.coins += 5;
            setHudCoins(rt.coins);
            rt.popups.push({
              id: nextPopupIdRef.current++,
              x: rt.heartPickup.x,
              y: rt.heartPickup.y - 10,
              text: 'LLENO · +5',
              color: '#FDE047',
              age: 0,
              ttl: 0.85,
            });
          }
          sfx.coin();
        } else if (kind === 'goal' && !rt.cleared) {
          const sharedCoins = typeof msg.coins === 'number' ? Math.max(rt.coins, msg.coins) : rt.coins;
          rt.coins = sharedCoins;
          setHudCoins(sharedCoins);
          rt.cleared = true;
          sfx.levelClear();
          void finishLevelRef.current?.(rt.level.id, sharedCoins, roomId);
        }
      }
    });
  }, [myUid, onSubscribeCoop, startLevel]);

  const triggerJump = useCallback(() => {
    const rt = runtimeRef.current;
    if (rt && !rt.cleared && !rt.dead) {
      rt.jumpBufferTimer = 0.12;
    }
    inputRef.current.jumpHeld = true;
    setTouchState((s) => (s.jump ? s : { ...s, jump: true }));
  }, []);

  const releaseJump = useCallback(() => {
    inputRef.current.jumpHeld = false;
    setTouchState((s) => (!s.jump ? s : { ...s, jump: false }));
    const rt = runtimeRef.current;
    if (rt && rt.vy < -230) {
      rt.vy *= 0.62;
    }
  }, []);

  const updateDpadFromPointer = useCallback((el: HTMLDivElement, clientX: number) => {
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left;
    const isLeft = relX < rect.width / 2;
    inputRef.current.left = isLeft;
    inputRef.current.right = !isLeft;
    setTouchState((s) =>
      s.left === isLeft && s.right === !isLeft ? s : { ...s, left: isLeft, right: !isLeft },
    );
  }, []);

  const releaseDpad = useCallback(() => {
    dpadPointerIdRef.current = null;
    inputRef.current.left = false;
    inputRef.current.right = false;
    setTouchState((s) => (!s.left && !s.right ? s : { ...s, left: false, right: false }));
  }, []);

  // Keyboard controls while playing
  useEffect(() => {
    if (phase !== 'playing' && phase !== 'clearing') return;
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', ' ', 'KeyA', 'KeyD', 'KeyW'].includes(e.key) || ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', 'KeyA', 'KeyD', 'KeyW'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputRef.current.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') inputRef.current.right = true;
      if ((e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') && !e.repeat) {
        triggerJump();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') inputRef.current.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') releaseJump();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [phase, triggerJump, releaseJump]);

  const isStageActive = phase === 'playing' || phase === 'clearing';

  // Game loop (3D WebGL + exact physics + co-op sync)
  useEffect(() => {
    if (!isStageActive || !canvasMountRef.current || !selectedLevel) {
      return;
    }

    const coop = activeCoopRoomRef.current;
    const partnerCfg = coop
      ? coop.hostUid === myUid
        ? coop.guestName
          ? {
              name: coop.guestName,
              shirtColor: coop.guestShirtColor || '#2563EB',
              hatStyle: coop.guestHatStyle || 'ninguno',
            }
          : null
        : {
            name: coop.hostName,
            shirtColor: coop.hostShirtColor || '#C2522C',
            hatStyle: coop.hostHatStyle || 'ninguno',
          }
      : null;

    const scene3d = new PlatformerScene3D(
      canvasMountRef.current,
      selectedLevel,
      profile.shirtColor || '#C2522C',
      profile.hatStyle || 'ninguno',
      partnerCfg,
    );

    let rafId = 0;
    let swTimerId = 0;
    let disposed = false;
    let lastTs = performance.now();
    let lastNetEmitAt = 0;

    const finishLevel = async (levelId: number, coinsCollected: number, coopRoomId?: string) => {
      if (clearedSentRef.current) return;
      clearedSentRef.current = true;
      setPhase('clearing');
      const res = await onCompleteLevel(levelId, coinsCollected, coopRoomId);
      if (disposed) return;
      if (res) {
        setRewardInfo(res);
      } else {
        setRewardError('No se pudo registrar el premio ahora mismo. Inténtalo de nuevo.');
      }
      clearVictoryTimeout();
      victoryTimeoutRef.current = window.setTimeout(() => {
        victoryTimeoutRef.current = null;
        if (disposed) return;
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        resultShownAtRef.current = Date.now();
        setPhase('victory');
      }, 950);
    };
    finishLevelRef.current = finishLevel;

    const handleLocalDeath = (rt: WorldRuntime) => {
      rt.dead = true;
      const room = activeCoopRoomRef.current;
      const partnerAlive = Boolean(room && partnerTargetRef.current && !partnerTargetRef.current.dead);
      if (room) {
        onSendCoopMessage({
          type: 'coop:state',
          roomId: room.roomId,
          state: {
            px: rt.px,
            py: rt.py,
            vx: 0,
            facing: rt.facing,
            onGround: false,
            invulnTimer: 0,
            hearts: 0,
            dead: true,
          },
        });
      }
      if (partnerAlive) {
        rt.spectating = true;
        setSpectatingPartner(true);
      } else {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        resultShownAtRef.current = Date.now();
        setPhase('gameover');
      }
    };

    const step = (dt: number) => {
      const rt = runtimeRef.current;
      if (!rt) return;
      rt.elapsed += dt;

      // Update moving platforms & record previous positions
      for (const p of rt.platforms) {
        p.prevX = p.x;
        p.prevY = p.y;
        p.dx = 0;
        p.dy = 0;
        if (p.kind !== 'moving' || !p.moveRange || !p.moveSpeed) continue;
        const wave = Math.sin(rt.elapsed * p.moveSpeed) * p.moveRange;
        if (p.moveAxis === 'x') p.x = p.baseX + wave;
        else p.y = p.baseY + wave;
        p.dx = p.x - p.prevX;
        p.dy = p.y - p.prevY;
      }

      // Update block bump animation
      for (const b of rt.blocks) {
        if (b.bumpOffset > 0) b.bumpOffset = Math.max(0, b.bumpOffset - dt * 80);
      }

      // Update floating popups
      for (let i = rt.popups.length - 1; i >= 0; i--) {
        const pop = rt.popups[i];
        pop.age += dt;
        pop.y -= 36 * dt;
        if (pop.age >= pop.ttl) rt.popups.splice(i, 1);
      }

      // Smoothly interpolate partner 3D avatar if in co-op
      if (partnerTargetRef.current) {
        if (!partnerSmoothRef.current) {
          partnerSmoothRef.current = { ...partnerTargetRef.current };
        } else {
          const t = Math.min(1, dt * 18);
          partnerSmoothRef.current.px += (partnerTargetRef.current.px - partnerSmoothRef.current.px) * t;
          partnerSmoothRef.current.py += (partnerTargetRef.current.py - partnerSmoothRef.current.py) * t;
          partnerSmoothRef.current.vx = partnerTargetRef.current.vx;
          partnerSmoothRef.current.facing = partnerTargetRef.current.facing;
          partnerSmoothRef.current.onGround = partnerTargetRef.current.onGround;
          partnerSmoothRef.current.invulnTimer = partnerTargetRef.current.invulnTimer;
          partnerSmoothRef.current.dead = partnerTargetRef.current.dead;
        }
      }

      if (rt.cleared) {
        rt.flagProgress = Math.min(1, rt.flagProgress + dt * 1.4);
        return;
      }
      if (rt.dead) {
        if (rt.spectating && partnerSmoothRef.current && !partnerSmoothRef.current.dead) {
          const targetCam = Math.max(
            0,
            Math.min(rt.level.width - LOGICAL_W, partnerSmoothRef.current.px - LOGICAL_W * 0.36),
          );
          rt.camX += (targetCam - rt.camX) * Math.min(1, dt * 6);
        }
        return;
      }

      // Carry player smoothly with the moving platform they were riding BEFORE collision resolution
      if (rt.ridingPlatIdx !== null) {
        const rp = rt.platforms[rt.ridingPlatIdx];
        if (rp && rp.kind === 'moving') {
          rt.px += rp.dx;
          rt.py += rp.dy;
        }
      }

      // If a horizontal moving slab pushed into the player's side, slide them smoothly rather than clipping
      for (const p of rt.platforms) {
        if (p.kind !== 'moving' || Math.abs(p.dx) < 0.0001) continue;
        if (overlap(rt.px, rt.py, PLAYER_W, PLAYER_H, p.x, p.y, p.w, p.h)) {
          const vertOverlap = Math.min(rt.py + PLAYER_H, p.y + p.h) - Math.max(rt.py, p.y);
          if (vertOverlap > 6) {
            if (p.dx > 0) rt.px = p.x + p.w;
            else rt.px = p.x - PLAYER_W;
          }
        }
      }

      if (rt.invulnTimer > 0) rt.invulnTimer = Math.max(0, rt.invulnTimer - dt);
      if (rt.coyoteTimer > 0) rt.coyoteTimer = Math.max(0, rt.coyoteTimer - dt);
      if (rt.jumpBufferTimer > 0) rt.jumpBufferTimer = Math.max(0, rt.jumpBufferTimer - dt);
      if (rt.warpCooldown > 0) rt.warpCooldown = Math.max(0, rt.warpCooldown - dt);
      if (rt.stickyLabelCooldown > 0) rt.stickyLabelCooldown = Math.max(0, rt.stickyLabelCooldown - dt);

      // Update slime patch lifetimes
      for (let i = rt.slimes.length - 1; i >= 0; i--) {
        rt.slimes[i].age += dt;
        if (rt.slimes[i].age >= rt.slimes[i].ttl) rt.slimes.splice(i, 1);
      }

      // Check sticky slime friction (sticky platform or babosa slime trail under player's feet)
      const standingPlat =
        rt.onGround && rt.ridingPlatIdx !== null ? rt.platforms[rt.ridingPlatIdx] : null;
      let onStickySlime = Boolean(standingPlat?.sticky);
      if (!onStickySlime && rt.onGround) {
        for (const sl of rt.slimes) {
          if (overlap(rt.px, rt.py + PLAYER_H - 6, PLAYER_W, 10, sl.x, sl.y - 6, sl.w, 12)) {
            onStickySlime = true;
            break;
          }
        }
      }

      // Horizontal input
      const speedMult = onStickySlime ? 0.48 : 1;
      const move = (inputRef.current.right ? 1 : 0) - (inputRef.current.left ? 1 : 0);
      if (move !== 0) {
        rt.vx = move * MOVE_SPEED * speedMult;
        rt.facing = move > 0 ? 1 : -1;
        if (onStickySlime && rt.stickyLabelCooldown <= 0) {
          rt.stickyLabelCooldown = 1.5;
          rt.popups.push({
            id: nextPopupIdRef.current++,
            x: rt.px + PLAYER_W / 2,
            y: rt.py - 8,
            text: '¡PEGAJOSO!',
            color: '#BEF264',
            age: 0,
            ttl: 0.65,
          });
        }
      } else {
        rt.vx *= Math.pow(0.001, dt);
        if (Math.abs(rt.vx) < 8) rt.vx = 0;
      }

      // Jump with coyote time & buffer
      if (rt.jumpBufferTimer > 0 && rt.coyoteTimer > 0) {
        rt.vy = JUMP_VEL;
        rt.onGround = false;
        rt.ridingPlatIdx = null;
        rt.coyoteTimer = 0;
        rt.jumpBufferTimer = 0;
        sfx.jump();
      }

      // Gravity
      rt.vy = Math.min(920, rt.vy + GRAVITY * dt);

      // Black Holes gravitational pull (applied before positional integration)
      const blackHoles = rt.level.blackHoles ?? [];
      if (blackHoles.length > 0) {
        const pcx = rt.px + PLAYER_W * 0.5;
        const pcy = rt.py + PLAYER_H * 0.5;
        for (const bh of blackHoles) {
          const dx = bh.x - pcx;
          const dy = bh.y - pcy;
          const dist = Math.hypot(dx, dy);
          if (dist < bh.pullRadius && dist > 1) {
            if (bh.mode === 'warp' && rt.warpCooldown > 0) continue;
            const factor = (1 - dist / bh.pullRadius) * bh.pullStrength;
            const nx = dx / dist;
            const ny = dy / dist;
            rt.vx += nx * factor * dt * 2.25;
            rt.vy += ny * factor * dt * 2.25;
            if (bh.mode === 'pull') {
              rt.px += nx * factor * 0.14 * dt;
            }
          }
        }
      }

      const solids: {
        x: number;
        y: number;
        prevY: number;
        w: number;
        h: number;
        platIdx?: number;
        ref?: LivePlatform;
        block?: LiveBlock;
      }[] = [
        ...rt.platforms.map((p, platIdx) => ({
          x: p.x,
          y: p.y,
          prevY: p.prevY,
          w: p.w,
          h: p.h,
          platIdx,
          ref: p,
        })),
        ...rt.blocks.map((b) => ({ x: b.x, y: b.y, prevY: b.y, w: b.w, h: b.h, block: b })),
      ];

      // Horizontal move & collide (only resolve genuine wall overlaps > 6px vertically)
      rt.px = Math.max(0, Math.min(rt.level.width - PLAYER_W, rt.px + rt.vx * dt));
      for (const s of solids) {
        if (overlap(rt.px, rt.py, PLAYER_W, PLAYER_H, s.x, s.y, s.w, s.h)) {
          const vertOverlap = Math.min(rt.py + PLAYER_H, s.y + s.h) - Math.max(rt.py, s.y);
          if (vertOverlap <= 6) continue;
          if (rt.vx > 0) rt.px = s.x - PLAYER_W;
          else if (rt.vx < 0) rt.px = s.x + s.w;
          else {
            const pCenter = rt.px + PLAYER_W * 0.5;
            const sCenter = s.x + s.w * 0.5;
            rt.px = pCenter < sCenter ? s.x - PLAYER_W : s.x + s.w;
          }
          rt.vx = 0;
        }
      }

      // Vertical move & collide (respecting previous Y so side grazes never teleport player vertically)
      const preStepY = rt.py;
      rt.py += rt.vy * dt;
      let landed = false;
      let landedPlatIdx: number | null = null;
      for (const s of solids) {
        if (overlap(rt.px, rt.py, PLAYER_W, PLAYER_H, s.x, s.y, s.w, s.h)) {
          const cameFromAbove = preStepY + PLAYER_H <= s.prevY + 14;
          const cameFromBelow = preStepY >= s.prevY + s.h - 14;

          if (rt.vy >= 0 && (cameFromAbove || !cameFromBelow)) {
            rt.py = s.y - PLAYER_H;
            rt.vy = 0;
            landed = true;
            if (s.ref && s.platIdx !== undefined) {
              landedPlatIdx = s.platIdx;
              if ((s.ref.kind === 'ground' || s.ref.kind === 'stone') && s.ref.w >= 110) {
                rt.safeX = rt.px;
                rt.safeY = s.y - PLAYER_H - 6;
              }
            }
          } else if (rt.vy < 0 && cameFromBelow) {
            rt.py = s.y + s.h;
            rt.vy = 40;
            if (s.block && s.block.remaining > 0) {
              s.block.remaining -= 1;
              s.block.bumpOffset = 10;
              rt.coins += 3;
              setHudCoins(rt.coins);
              sfx.blockHit();
              const blockIdx = rt.blocks.indexOf(s.block);
              if (activeCoopRoomRef.current && blockIdx >= 0) {
                onSendCoopMessage({
                  type: 'coop:event',
                  roomId: activeCoopRoomRef.current.roomId,
                  kind: 'block',
                  index: blockIdx,
                });
              }
              rt.popups.push({
                id: nextPopupIdRef.current++,
                x: s.block.x + s.block.w / 2,
                y: s.block.y - 6,
                text: '+3 GZC',
                color: '#FDE047',
                age: 0,
                ttl: 0.75,
              });
            }
          } else {
            // Side graze: nudge horizontally instead of snapping vertically
            const pCenter = rt.px + PLAYER_W * 0.5;
            const sCenter = s.x + s.w * 0.5;
            rt.px = pCenter < sCenter ? s.x - PLAYER_W : s.x + s.w;
          }
        }
      }

      if (landed) {
        rt.onGround = true;
        rt.coyoteTimer = 0.12;
        rt.ridingPlatIdx = landedPlatIdx;
      } else {
        rt.onGround = false;
        rt.ridingPlatIdx = null;
      }

      // Spring pads
      for (const sp of rt.level.springs) {
        if (overlap(rt.px, rt.py + PLAYER_H - 12, PLAYER_W, 14, sp.x - 2, sp.y, 42, 16) && rt.vy >= 0) {
          rt.vy = SPRING_VEL;
          rt.onGround = false;
          rt.coyoteTimer = 0;
          sfx.spring();
          rt.popups.push({
            id: nextPopupIdRef.current++,
            x: sp.x + 19,
            y: sp.y - 8,
            text: '¡BOING!',
            color: '#86EFAC',
            age: 0,
            ttl: 0.55,
          });
        }
      }

      // Collect coins
      for (let ci = 0; ci < rt.coinItems.length; ci++) {
        const c = rt.coinItems[ci];
        if (c.collected) continue;
        if (overlap(rt.px, rt.py, PLAYER_W, PLAYER_H, c.x - 12, c.y - 12, 24, 24)) {
          c.collected = true;
          rt.coins += c.value;
          setHudCoins(rt.coins);
          sfx.coin();
          if (activeCoopRoomRef.current) {
            onSendCoopMessage({
              type: 'coop:event',
              roomId: activeCoopRoomRef.current.roomId,
              kind: 'coin',
              index: ci,
            });
          }
          rt.popups.push({
            id: nextPopupIdRef.current++,
            x: c.x,
            y: c.y - 8,
            text: `+${c.value}`,
            color: '#FDE047',
            age: 0,
            ttl: 0.55,
          });
        }
      }

      // Collect mid-level heart pickup
      if (
        !rt.heartPickup.collected &&
        overlap(rt.px, rt.py, PLAYER_W, PLAYER_H, rt.heartPickup.x - 16, rt.heartPickup.y - 16, 32, 32)
      ) {
        rt.heartPickup.collected = true;
        if (rt.hearts < rt.maxHearts) {
          rt.hearts += 1;
          setHudHearts(rt.hearts);
          rt.popups.push({
            id: nextPopupIdRef.current++,
            x: rt.heartPickup.x,
            y: rt.heartPickup.y - 12,
            text: '+1 ♥',
            color: '#FB7185',
            age: 0,
            ttl: 0.9,
          });
        } else {
          rt.coins += 5;
          setHudCoins(rt.coins);
          rt.popups.push({
            id: nextPopupIdRef.current++,
            x: rt.heartPickup.x,
            y: rt.heartPickup.y - 12,
            text: 'LLENO · +5',
            color: '#FDE047',
            age: 0,
            ttl: 0.9,
          });
        }
        sfx.coin();
        if (activeCoopRoomRef.current) {
          onSendCoopMessage({
            type: 'coop:event',
            roomId: activeCoopRoomRef.current.roomId,
            kind: 'heart',
          });
        }
      }

      // Enemies patrol & collisions
      for (let ei = 0; ei < rt.enemies.length; ei++) {
        const e = rt.enemies[ei];
        if (!e.alive) {
          if (e.squashTimer > 0) e.squashTimer = Math.max(0, e.squashTimer - dt);
          continue;
        }
        e.x += e.dir * e.speed * dt;
        if (e.x <= e.minX) {
          e.x = e.minX;
          e.dir = 1;
        } else if (e.x + e.w >= e.maxX) {
          e.x = e.maxX - e.w;
          e.dir = -1;
        }

        // Babosas leave toxic slowing slime trails
        if (e.kind === 'babosa') {
          e.slimeDropTimer -= dt;
          if (e.slimeDropTimer <= 0) {
            e.slimeDropTimer = 0.78;
            if (rt.slimes.length < 28) {
              rt.slimes.push({
                id: nextPopupIdRef.current++,
                x: e.x + 2,
                y: e.y + e.h,
                w: 26,
                age: 0,
                ttl: 3.1,
              });
            }
          }
        }

        if (overlap(rt.px, rt.py, PLAYER_W, PLAYER_H, e.x, e.y, e.w, e.h)) {
          const stomping = rt.vy > 0 && rt.py + PLAYER_H - rt.vy * dt <= e.y + 14;
          if (stomping) {
            e.alive = false;
            e.squashTimer = 0.45;
            rt.vy = e.kind === 'babosa' ? -470 : -410;
            const bonus = e.kind === 'babosa' ? 8 : 5;
            rt.coins += bonus;
            setHudCoins(rt.coins);
            sfx.stomp();
            if (activeCoopRoomRef.current) {
              onSendCoopMessage({
                type: 'coop:event',
                roomId: activeCoopRoomRef.current.roomId,
                kind: 'enemy',
                index: ei,
              });
            }
            rt.popups.push({
              id: nextPopupIdRef.current++,
              x: e.x + e.w / 2,
              y: e.y - 6,
              text: `+${bonus} GZC`,
              color: '#86EFAC',
              age: 0,
              ttl: 0.75,
            });
          } else if (rt.invulnTimer <= 0) {
            rt.hearts -= 1;
            setHudHearts(rt.hearts);
            rt.invulnTimer = 1.4;
            rt.vy = -310;
            rt.px += rt.px < e.x ? -24 : 24;
            sfx.hurt();
            if (rt.hearts <= 0) {
              handleLocalDeath(rt);
              return;
            }
          }
        }
      }

      // Fire Shooters & Fireballs
      const fireShooters = rt.level.fireShooters ?? [];
      const spawnFireball = (fsIdx: number) => {
        const fs = fireShooters[fsIdx];
        if (!fs) return;
        let fvx = fs.vx;
        let fvy = fs.vy;
        if (fs.aimAtPlayer) {
          const dx = rt.px + PLAYER_W * 0.5 - fs.x;
          const dy = rt.py + PLAYER_H * 0.5 - fs.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          const spd = fs.speed ?? 275;
          fvx = (dx / len) * spd;
          fvy = (dy / len) * spd;
        }
        rt.fireballs.push({
          id: nextPopupIdRef.current++,
          x: fs.x,
          y: fs.y,
          vx: fvx,
          vy: fvy,
          r: 9,
          age: 0,
          ttl: 4.5,
        });
      };

      for (let i = 0; i < fireShooters.length; i++) {
        const fs = fireShooters[i];
        const st = rt.shooterTimers[i];
        if (!st) continue;
        const nearPlayer = Math.abs(fs.x - (rt.px + PLAYER_W * 0.5)) < 980;
        if (!nearPlayer) continue;
        if (st.burstLeft > 0) {
          st.burstDelay -= dt;
          if (st.burstDelay <= 0) {
            spawnFireball(i);
            st.burstLeft -= 1;
            st.burstDelay = 0.18;
          }
        }
        st.timer -= dt;
        if (st.timer <= 0) {
          st.timer += fs.interval;
          spawnFireball(i);
          if (fs.burstCount && fs.burstCount > 1) {
            st.burstLeft = fs.burstCount - 1;
            st.burstDelay = 0.18;
          }
        }
      }

      for (let i = rt.fireballs.length - 1; i >= 0; i--) {
        const fb = rt.fireballs[i];
        fb.x += fb.vx * dt;
        fb.y += fb.vy * dt;
        fb.age += dt;
        if (
          fb.age >= fb.ttl ||
          fb.x < -80 ||
          fb.x > rt.level.width + 80 ||
          fb.y < -80 ||
          fb.y > LOGICAL_H + 80
        ) {
          rt.fireballs.splice(i, 1);
          continue;
        }
        if (circleRectOverlap(fb.x, fb.y, fb.r - 2, rt.px, rt.py, PLAYER_W, PLAYER_H)) {
          rt.fireballs.splice(i, 1);
          if (rt.invulnTimer <= 0) {
            rt.hearts -= 1;
            setHudHearts(rt.hearts);
            rt.invulnTimer = 1.4;
            rt.vy = -305;
            rt.px += rt.px < fb.x ? -20 : 20;
            sfx.hurt();
            rt.popups.push({
              id: nextPopupIdRef.current++,
              x: rt.px + PLAYER_W / 2,
              y: rt.py - 8,
              text: '¡QUEMADO!',
              color: '#FB923C',
              age: 0,
              ttl: 0.7,
            });
            if (rt.hearts <= 0) {
              handleLocalDeath(rt);
              return;
            }
          }
        }
      }

      // Spinning Firebars
      for (const bar of rt.level.firebars ?? []) {
        const angle = rt.elapsed * bar.speed + (bar.phase ?? 0);
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        for (let k = 1; k <= bar.count; k++) {
          const ox = bar.x + cosA * k * bar.spacing;
          const oy = bar.y + sinA * k * bar.spacing;
          if (circleRectOverlap(ox, oy, 7.5, rt.px, rt.py, PLAYER_W, PLAYER_H)) {
            if (rt.invulnTimer <= 0) {
              rt.hearts -= 1;
              setHudHearts(rt.hearts);
              rt.invulnTimer = 1.4;
              rt.vy = -315;
              sfx.hurt();
              rt.popups.push({
                id: nextPopupIdRef.current++,
                x: rt.px + PLAYER_W / 2,
                y: rt.py - 8,
                text: '¡QUEMADO!',
                color: '#F97316',
                age: 0,
                ttl: 0.7,
              });
              if (rt.hearts <= 0) {
                handleLocalDeath(rt);
                return;
              }
            }
            break;
          }
        }
      }

      // Black Holes event horizon (kill or warp)
      if (blackHoles.length > 0) {
        const pcx = rt.px + PLAYER_W * 0.5;
        const pcy = rt.py + PLAYER_H * 0.5;
        for (const bh of blackHoles) {
          const dist = Math.hypot(bh.x - pcx, bh.y - pcy);
          if (dist <= bh.killRadius) {
            if (
              bh.mode === 'warp' &&
              rt.warpCooldown <= 0 &&
              bh.targetX !== undefined &&
              bh.targetY !== undefined
            ) {
              rt.px = bh.targetX - PLAYER_W * 0.5;
              rt.py = bh.targetY - PLAYER_H * 0.5;
              rt.vx = bh.exitVx ?? 160;
              rt.vy = bh.exitVy ?? -180;
              rt.ridingPlatIdx = null;
              rt.onGround = false;
              rt.warpCooldown = 0.55;
              sfx.spring();
              rt.popups.push({
                id: nextPopupIdRef.current++,
                x: bh.targetX,
                y: bh.targetY - 16,
                text: '¡PORTAL!',
                color: '#22D3EE',
                age: 0,
                ttl: 0.75,
              });
              break;
            } else if (bh.mode === 'pull') {
              rt.hearts -= 1;
              setHudHearts(rt.hearts);
              sfx.hurt();
              rt.popups.push({
                id: nextPopupIdRef.current++,
                x: bh.x,
                y: bh.y - 18,
                text: '¡ABSORBIDO!',
                color: '#E879F9',
                age: 0,
                ttl: 0.8,
              });
              if (rt.hearts <= 0) {
                handleLocalDeath(rt);
                return;
              }
              rt.px = rt.safeX;
              rt.py = rt.safeY;
              rt.vx = 0;
              rt.vy = 0;
              rt.invulnTimer = 1.4;
              break;
            }
          }
        }
      }

      // Pit fall check
      if (rt.py > LOGICAL_H + 55) {
        rt.hearts -= 1;
        setHudHearts(rt.hearts);
        sfx.hurt();
        if (rt.hearts <= 0) {
          handleLocalDeath(rt);
          return;
        }
        rt.px = rt.safeX;
        rt.py = rt.safeY;
        rt.vx = 0;
        rt.vy = 0;
        rt.invulnTimer = 1.3;
      }

      // Goal flagpole check
      if (rt.px + PLAYER_W >= rt.level.goalX - 10 && rt.px <= rt.level.goalX + 26) {
        rt.cleared = true;
        sfx.levelClear();
        const room = activeCoopRoomRef.current;
        if (room) {
          onSendCoopMessage({
            type: 'coop:event',
            roomId: room.roomId,
            kind: 'goal',
            coins: rt.coins,
          });
        }
        void finishLevel(rt.level.id, rt.coins, room?.roomId);
      }

      // Smooth camera follow
      const targetCam = Math.max(
        0,
        Math.min(rt.level.width - LOGICAL_W, rt.px - LOGICAL_W * 0.36),
      );
      rt.camX += (targetCam - rt.camX) * Math.min(1, dt * 8);

      // Emit co-op player state ~22 times/sec
      if (activeCoopRoomRef.current) {
        const nowMs = performance.now();
        if (nowMs - lastNetEmitAt >= 45) {
          lastNetEmitAt = nowMs;
          onSendCoopMessage({
            type: 'coop:state',
            roomId: activeCoopRoomRef.current.roomId,
            state: {
              px: Math.round(rt.px * 10) / 10,
              py: Math.round(rt.py * 10) / 10,
              vx: Math.round(rt.vx),
              facing: rt.facing,
              onGround: rt.onGround,
              invulnTimer: Math.round(rt.invulnTimer * 100) / 100,
              hearts: rt.hearts,
              dead: rt.dead,
            },
          });
        }
      }
    };

    const scheduleNext = () => {
      if (disposed) return;
      if (scene3d.isSoftwareGl) {
        scene3d.afterDraw(tick, (id) => {
          swTimerId = id;
        });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (disposed) return;
      const ts = performance.now();
      const dt = Math.min(0.033, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      step(dt);
      const rt = runtimeRef.current;
      if (rt) {
        scene3d.renderFrame({
          elapsed: rt.elapsed,
          camX: rt.camX,
          px: rt.px,
          py: rt.py,
          vx: rt.vx,
          facing: rt.facing,
          onGround: rt.onGround,
          invulnTimer: rt.invulnTimer,
          spectating: rt.spectating,
          flagProgress: rt.flagProgress,
          platforms: rt.platforms,
          blocks: rt.blocks,
          coins: rt.coinItems,
          heartCollected: rt.heartPickup.collected,
          enemies: rt.enemies,
          fireballs: rt.fireballs,
          slimes: rt.slimes,
          popups: rt.popups,
          partner: partnerSmoothRef.current,
        });
      }
      scheduleNext();
    };

    scheduleNext();
    return () => {
      disposed = true;
      clearVictoryTimeout();
      cancelAnimationFrame(rafId);
      clearTimeout(swTimerId);
      scene3d.dispose();
    };
  }, [
    isStageActive,
    selectedLevel,
    myUid,
    profile.shirtColor,
    profile.hatStyle,
    clearVictoryTimeout,
    onCompleteLevel,
    onSendCoopMessage,
  ]);

  const progressMap = new Map(progress.map((p) => [p.levelId, p]));
  const visibleLevels = PLATFORMER_LEVELS.filter((l) => l.world === activeWorldTab);

  const renderLevelCard = (lvl: PlatformerLevelDef) => {
    const info = progressMap.get(lvl.id);
    const isWorldStart = lvl.id === 1 || lvl.id === 5 || lvl.id === 9;
    const unlocked = info?.unlocked ?? isWorldStart;
    const completed = info?.completed ?? false;
    const isAlmostImpossible = lvl.id === 13;
    const themeBg =
      lvl.theme === 'sunny'
        ? 'from-sky-600/35 to-emerald-900/50 border-sky-400/35'
        : lvl.theme === 'aqueduct'
          ? 'from-blue-600/35 to-indigo-950/50 border-blue-400/35'
          : lvl.theme === 'cave'
            ? 'from-purple-900/50 to-slate-950/70 border-purple-400/35'
            : lvl.theme === 'sunset'
              ? 'from-orange-600/40 to-amber-950/60 border-amber-400/40'
              : lvl.theme === 'infernal_brimstone'
                ? 'from-red-900/65 to-stone-950/90 border-red-500/45'
                : lvl.theme === 'infernal_magma'
                  ? 'from-orange-800/65 to-red-950/90 border-orange-500/45'
                  : lvl.theme === 'infernal_obsidian'
                    ? 'from-fuchsia-950/70 to-zinc-950/95 border-rose-500/45'
                    : lvl.theme === 'infernal_throne'
                      ? 'from-rose-900/75 to-black/95 border-amber-500/55'
                      : lvl.theme === 'burrapeca_slime'
                        ? 'from-lime-900/70 to-emerald-950/95 border-lime-400/50'
                        : lvl.theme === 'burrapeca_firestorm'
                          ? 'from-orange-900/75 to-rose-950/95 border-orange-400/55'
                          : lvl.theme === 'burrapeca_void'
                            ? 'from-violet-900/75 to-slate-950/95 border-cyan-400/50'
                            : lvl.theme === 'burrapeca_chaos'
                              ? 'from-fuchsia-900/80 to-indigo-950/95 border-fuchsia-400/60'
                              : 'from-purple-950/90 via-rose-950/85 to-black border-fuchsia-400/80';

    return (
      <button
        key={lvl.id}
        disabled={!unlocked}
        onClick={() => openLevelLobby(lvl)}
        className={`text-left rounded-2xl p-4 border bg-gradient-to-br transition flex flex-col justify-between gap-3 ${themeBg} ${
          isAlmostImpossible ? 'sm:col-span-2 ring-1 ring-fuchsia-400/45' : ''
        } ${
          unlocked
            ? 'hover:scale-[1.01] hover:border-amber-300 cursor-pointer'
            : 'opacity-50 cursor-not-allowed grayscale-[40%]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-base font-bold text-white">{lvl.name}</span>
              {isAlmostImpossible && (
                <span className="px-2 py-0.5 rounded bg-fuchsia-600/80 border border-fuchsia-300/60 text-[10px] font-black uppercase tracking-wider text-white">
                  CASI IMPOSIBLE
                </span>
              )}
            </div>
            <p className="text-xs text-stone-200/85 mt-0.5">{lvl.subtitle}</p>
          </div>
          {!unlocked ? (
            <Lock className="w-5 h-5 text-stone-300 shrink-0" />
          ) : completed ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
          ) : lvl.world === 3 ? (
            <Skull className="w-5 h-5 text-fuchsia-300 shrink-0" />
          ) : lvl.world === 2 ? (
            <Flame className="w-5 h-5 text-orange-400 shrink-0 fill-orange-500/40" />
          ) : (
            <Play className="w-5 h-5 text-amber-300 shrink-0 fill-amber-300" />
          )}
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono-num">
          <span className="text-amber-300 font-bold">
            Bono: +{completed ? lvl.clearBonusReplay : lvl.clearBonusFirst} GZC
            {!completed && ' (1ª vez)'}
          </span>
          <span
            className={
              lvl.world === 3
                ? 'text-fuchsia-200'
                : lvl.world === 2
                  ? 'text-orange-200'
                  : 'text-emerald-200'
            }
          >
            {info && info.bestCoins > 0
              ? `Récord: ${info.bestCoins} GZC`
              : `Máx. ${lvl.maxCoins} monedas`}
          </span>
        </div>
      </button>
    );
  };

  const activeWorld = selectedLevel?.world ?? activeWorldTab;
  const isInfernalSelected = activeWorld === 2;
  const isBurrapecaSelected = activeWorld === 3;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-1.5 sm:p-4">
      <div
        className={`w-full max-w-4xl max-h-[96dvh] flex flex-col rounded-2xl text-white shadow-2xl overflow-hidden border ${
          isBurrapecaSelected
            ? 'bg-[#120720] border-fuchsia-500/50'
            : isInfernalSelected
              ? 'bg-[#200C0D] border-rose-500/45'
              : 'bg-[#18221A] border-emerald-500/40'
        }`}
      >
        {/* Top Bar */}
        <div
          className={`px-4 py-3 flex items-center justify-between border-b border-white/10 shrink-0 ${
            isBurrapecaSelected
              ? 'bg-[#0C0416]'
              : isInfernalSelected
                ? 'bg-[#170708]'
                : 'bg-[#121A14]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                isBurrapecaSelected
                  ? 'bg-fuchsia-600/30 border-fuchsia-400/55 text-fuchsia-300'
                  : isInfernalSelected
                    ? 'bg-red-600/30 border-orange-400/50 text-orange-300'
                    : 'bg-emerald-600/30 border-emerald-400/50 text-emerald-300'
              }`}
            >
              {isBurrapecaSelected ? (
                <Skull className="w-5 h-5" />
              ) : isInfernalSelected ? (
                <Flame className="w-5 h-5" />
              ) : (
                <Trophy className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-bold leading-tight truncate">
                {selectedLevel
                  ? selectedLevel.name
                  : isBurrapecaSelected
                    ? "Mundo 3 · BURRAPECA'S WORLD"
                    : isInfernalSelected
                      ? 'Mundo 2 · Infierno Volcánico'
                      : 'Mundo Saltarín · Alcalá'}
              </h3>
              <p
                className={`text-[11px] truncate ${
                  isBurrapecaSelected
                    ? 'text-fuchsia-200/80'
                    : isInfernalSelected
                      ? 'text-orange-200/80'
                      : 'text-emerald-200/80'
                }`}
              >
                {selectedLevel
                  ? 'Llega a la bandera para cobrar tus GazulCoins'
                  : "13 niveles en 3 mundos · Incluye el caos extremo de Burrapeca's World"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(phase === 'playing' || phase === 'clearing') && (
              <>
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/45 text-amber-300 font-mono-num text-xs font-bold">
                  <Coins className="w-3.5 h-3.5" />
                  <span>{hudCoins}</span>
                </div>
                <div className="flex items-center gap-0.5 px-2 py-1 rounded-lg bg-black/45">
                  {Array.from({ length: hudMaxHearts }, (_, h) => (
                    <Heart
                      key={h}
                      className={`w-3.5 h-3.5 ${
                        h < hudHearts ? 'text-rose-500 fill-rose-500' : 'text-stone-600'
                      }`}
                    />
                  ))}
                </div>
                {activeCoopRoom && (
                  <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-900/60 border border-cyan-400/45 text-cyan-100 text-[11px] font-semibold">
                    <Users className="w-3.5 h-3.5 text-cyan-300" />
                    <span className="truncate max-w-[110px]">
                      {activeCoopRoom.hostUid === myUid
                        ? activeCoopRoom.guestName
                        : activeCoopRoom.hostName}
                    </span>
                    <span className="font-mono-num text-rose-300">♥{partnerHearts}</span>
                  </div>
                )}
                <button
                  onClick={() => {
                    leaveCoopAndReset();
                    setSelectedLevel(null);
                    setPendingLevel(null);
                    setPhase('select');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
                >
                  Niveles
                </button>
              </>
            )}
            <button
              onClick={() => {
                leaveCoopAndReset();
                onClose();
              }}
              className="w-8 h-8 rounded-lg hover:bg-white/10 text-stone-300 flex items-center justify-center"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        {phase === 'select' && (
          <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
            {/* Live Co-op Friend Lobbies */}
            {(() => {
              const friendRooms = coopRooms.filter((r) => r.hostUid !== myUid);
              if (friendRooms.length === 0) return null;
              return (
                <div className="rounded-2xl bg-cyan-950/60 border border-cyan-400/50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
                      <Users className="w-4 h-4" />
                      <span>Amigos en Mundos ahora</span>
                    </div>
                    <span className="text-[11px] text-cyan-200/80">Únete al instante</span>
                  </div>
                  <div className="space-y-2">
                    {friendRooms.map((r) => (
                      <div
                        key={r.roomId}
                        className="flex items-center justify-between gap-3 rounded-xl bg-black/40 border border-white/10 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">
                            {r.hostName} · <span className="text-cyan-300">{r.levelName}</span>
                          </div>
                          <div className="text-[11px] text-stone-300">
                            {r.status === 'waiting'
                              ? 'Esperando compañero para empezar…'
                              : `Jugando junto a ${r.guestName ?? 'compañero'}`}
                          </div>
                        </div>
                        {r.status === 'waiting' ? (
                          <button
                            type="button"
                            onClick={() => {
                              sfx.tap();
                              onSendCoopMessage({ type: 'coop:join', roomId: r.roomId });
                            }}
                            className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#082F49] font-extrabold text-xs shrink-0 min-h-[36px]"
                          >
                            ¡Unirme!
                          </button>
                        ) : (
                          <span className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] text-stone-300 shrink-0">
                            En partida
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {coopNotice && (
              <div className="rounded-xl bg-rose-950/70 border border-rose-400/50 px-3.5 py-2 text-xs text-rose-200">
                {coopNotice}
              </div>
            )}

            {/* World Selector Tabs */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setActiveWorldTab(1)}
                className={`px-3 py-2.5 rounded-xl border text-left transition ${
                  activeWorldTab === 1
                    ? 'bg-emerald-600/35 border-emerald-400 text-white'
                    : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                }`}
              >
                <div className="text-[11px] uppercase tracking-wider font-bold text-emerald-300">
                  Mundo 1
                </div>
                <div className="text-xs sm:text-sm font-display font-bold truncate">Alcalá (1-1 a 1-4)</div>
              </button>
              <button
                type="button"
                onClick={() => setActiveWorldTab(2)}
                className={`px-3 py-2.5 rounded-xl border text-left transition ${
                  activeWorldTab === 2
                    ? 'bg-red-700/40 border-orange-400 text-white'
                    : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                }`}
              >
                <div className="text-[11px] uppercase tracking-wider font-bold text-orange-300 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  <span>Mundo 2</span>
                </div>
                <div className="text-xs sm:text-sm font-display font-bold truncate">Infierno (2-1 a 2-4)</div>
              </button>
              <button
                type="button"
                onClick={() => setActiveWorldTab(3)}
                className={`px-3 py-2.5 rounded-xl border text-left transition ${
                  activeWorldTab === 3
                    ? 'bg-fuchsia-700/45 border-fuchsia-400 text-white shadow-lg shadow-fuchsia-950/50'
                    : 'bg-white/5 border-white/10 text-stone-300 hover:bg-white/10'
                }`}
              >
                <div className="text-[11px] uppercase tracking-wider font-bold text-fuchsia-300 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Mundo 3 · Kaizo</span>
                </div>
                <div className="text-xs sm:text-sm font-display font-bold truncate">
                  Burrapeca (3-1 a 3-5)
                </div>
              </button>
            </div>

            {activeWorldTab === 3 && (
              <div className="rounded-xl bg-fuchsia-950/50 border border-fuchsia-400/35 px-3.5 py-2.5 text-xs text-fuchsia-100/90 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Peligros nuevos: <strong>Babosas</strong> (baba pegajosa que frena),{' '}
                  <strong>Cañones y Ruedas de Fuego</strong>, y <strong>Agujeros Negros</strong>{' '}
                  (violetas absorben · cian teletransportan).
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visibleLevels.map(renderLevelCard)}
            </div>

            <p className="text-[11px] text-stone-300/75 text-center">
              Pulsa un nivel para <strong>jugar solo</strong> o <strong>esperar compañero</strong>.
            </p>
          </div>
        )}

        {/* Solo vs Wait-for-Partner Lobby Screen */}
        {phase === 'lobby' && pendingLevel && (
          <div className="p-6 sm:p-8 flex-1 overflow-y-auto flex flex-col items-center justify-center text-center space-y-5">
            <div className="space-y-1.5 max-w-md">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <span>Sala de partida</span>
              </div>
              <h4 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {pendingLevel.name}
              </h4>
              <p className="text-xs sm:text-sm text-stone-300">{pendingLevel.subtitle}</p>
            </div>

            {coopNotice && (
              <div className="rounded-xl bg-rose-950/70 border border-rose-400/50 px-4 py-2 text-xs text-rose-200 max-w-md">
                {coopNotice}
              </div>
            )}

            {!waitingRoom ? (
              <div className="w-full max-w-md grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => startLevel(pendingLevel, null)}
                  className="p-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/50 text-left space-y-1.5 transition shadow-lg"
                >
                  <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
                    <Play className="w-5 h-5 fill-white" />
                    <span>Jugar solo</span>
                  </div>
                  <p className="text-xs text-emerald-100/90">
                    Empieza al instante por tu cuenta.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    onSendCoopMessage({ type: 'coop:create', levelId: pendingLevel.id });
                  }}
                  className="p-4 rounded-2xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/60 text-left space-y-1.5 transition shadow-lg"
                >
                  <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
                    <Users className="w-5 h-5" />
                    <span>Esperar compañero</span>
                  </div>
                  <p className="text-xs text-cyan-50/90">
                    Tus amigos te verán en «Mundos» y empezará cuando uno se una.
                  </p>
                </button>
              </div>
            ) : (
              <div className="w-full max-w-md rounded-2xl bg-black/45 border border-cyan-400/55 p-5 space-y-4">
                <div className="flex items-center justify-center gap-2 text-cyan-300 font-display text-lg font-bold">
                  <Users className="w-5 h-5" />
                  <span>Esperando compañero…</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-left">
                  <div className="rounded-xl bg-white/10 border border-emerald-400/40 p-3">
                    <div className="text-[10px] uppercase font-bold text-emerald-300">Jugador 1</div>
                    <div className="text-sm font-bold text-white truncate mt-0.5">
                      {profile.nickname}
                    </div>
                    <div className="text-[11px] text-emerald-200">Listo</div>
                  </div>
                  <div className="rounded-xl bg-white/5 border border-dashed border-cyan-300/50 p-3">
                    <div className="text-[10px] uppercase font-bold text-cyan-300">Jugador 2</div>
                    <div className="text-xs text-stone-300 mt-0.5">
                      Esperando a que entre un amigo…
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-cyan-100/80">
                  Cuando tu amigo abra <strong>Mundos</strong> y pulse <strong>¡Unirme!</strong>, la partida arrancará para los dos a la vez.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      leaveCoopAndReset();
                      startLevel(pendingLevel, null);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold min-h-[40px]"
                  >
                    Empezar solo ahora
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      leaveCoopAndReset();
                      setPendingLevel(null);
                      setSelectedLevel(null);
                      setPhase('select');
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold min-h-[40px]"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {!waitingRoom && (
              <button
                type="button"
                onClick={() => {
                  setPendingLevel(null);
                  setSelectedLevel(null);
                  setPhase('select');
                }}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-stone-200"
              >
                ← Volver a niveles
              </button>
            )}
          </div>
        )}

        {(phase === 'playing' || phase === 'clearing') && (
          <div className="relative bg-black flex flex-col flex-1 min-h-0">
            <div className="relative flex-1 min-h-0 flex items-center justify-center bg-black overflow-hidden">
              <div
                ref={canvasMountRef}
                className="w-full h-full max-h-[60dvh] aspect-[860/540] touch-none select-none overflow-hidden"
              />
              {spectatingPartner && activeCoopRoom && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-xl bg-black/80 border border-cyan-400/60 text-xs font-semibold text-cyan-200 text-center shadow-lg">
                  Sin vidas · Viendo a{' '}
                  <strong>
                    {activeCoopRoom.hostUid === myUid
                      ? activeCoopRoom.guestName
                      : activeCoopRoom.hostName}
                  </strong>
                  . ¡Si llega a la bandera ganáis los dos!
                </div>
              )}
            </div>
            {/* Mobile & Touch Controls (multi-touch D-pad + jump) */}
            <div
              onContextMenu={(e) => e.preventDefault()}
              className="px-3 sm:px-4 py-2.5 sm:py-3 bg-[#101812] border-t border-white/10 flex items-center justify-between gap-3 shrink-0 select-none touch-none"
            >
              <div
                role="group"
                aria-label="Cruceta de movimiento"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dpadPointerIdRef.current = e.pointerId;
                  updateDpadFromPointer(e.currentTarget, e.clientX);
                }}
                onPointerMove={(e) => {
                  if (dpadPointerIdRef.current !== e.pointerId) return;
                  updateDpadFromPointer(e.currentTarget, e.clientX);
                }}
                onPointerUp={(e) => {
                  if (dpadPointerIdRef.current !== e.pointerId) return;
                  releaseDpad();
                }}
                onPointerCancel={(e) => {
                  if (dpadPointerIdRef.current !== e.pointerId) return;
                  releaseDpad();
                }}
                className="grid grid-cols-2 gap-2 touch-none select-none"
              >
                <div
                  aria-label="Izquierda"
                  className={`w-16 sm:w-14 h-14 sm:h-12 rounded-xl border flex items-center justify-center transition-colors ${
                    touchState.left
                      ? 'bg-emerald-500/80 border-emerald-200 text-white scale-95'
                      : 'bg-white/15 border-white/25 text-white'
                  }`}
                >
                  <ArrowLeft className="w-7 h-7 sm:w-6 sm:h-6 pointer-events-none" />
                </div>
                <div
                  aria-label="Derecha"
                  className={`w-16 sm:w-14 h-14 sm:h-12 rounded-xl border flex items-center justify-center transition-colors ${
                    touchState.right
                      ? 'bg-emerald-500/80 border-emerald-200 text-white scale-95'
                      : 'bg-white/15 border-white/25 text-white'
                  }`}
                >
                  <ArrowRight className="w-7 h-7 sm:w-6 sm:h-6 pointer-events-none" />
                </div>
              </div>
              <div className="hidden md:block text-[11px] text-emerald-200/70 text-center">
                Salta sobre los bichitos para aplastarlos (+5 GZC) y golpea los bloques «?»
              </div>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  jumpPointerIdRef.current = e.pointerId;
                  triggerJump();
                }}
                onPointerUp={(e) => {
                  if (jumpPointerIdRef.current !== e.pointerId) return;
                  jumpPointerIdRef.current = null;
                  releaseJump();
                }}
                onPointerCancel={(e) => {
                  if (jumpPointerIdRef.current !== e.pointerId) return;
                  jumpPointerIdRef.current = null;
                  releaseJump();
                }}
                className={`px-7 sm:px-6 h-14 sm:h-12 rounded-xl border font-extrabold text-sm flex items-center gap-1.5 touch-none shadow-lg transition-transform ${
                  touchState.jump
                    ? 'bg-emerald-400 border-white text-[#0D1A10] scale-95'
                    : 'bg-emerald-600 border-emerald-300/60 text-white'
                }`}
              >
                <ArrowUp className="w-5 h-5 pointer-events-none" />
                <span className="pointer-events-none">SALTAR</span>
              </button>
            </div>
          </div>
        )}

        {(phase === 'gameover' || phase === 'victory') &&
          selectedLevel &&
          (() => {
            const partnerName = activeCoopRoom
              ? activeCoopRoom.hostUid === myUid
                ? activeCoopRoom.guestName ?? 'Compañero'
                : activeCoopRoom.hostName
              : null;
            const nextLvl = PLATFORMER_LEVELS.find((l) => l.id === selectedLevel.id + 1) ?? null;
            const partnerProposedLvl = coopReadyVote.partnerLevelId
              ? getPlatformerLevel(coopReadyVote.partnerLevelId)
              : null;
            const myProposedLvl = coopReadyVote.myLevelId
              ? getPlatformerLevel(coopReadyVote.myLevelId)
              : null;
            const canClickResult = () => Date.now() - resultShownAtRef.current > 400;

            const requestOrStartLevel = (targetLvl: PlatformerLevelDef) => {
              if (!canClickResult()) return;
              sfx.tap();
              if (activeCoopRoom) {
                onSendCoopMessage({
                  type: 'coop:ready-next',
                  roomId: activeCoopRoom.roomId,
                  levelId: targetLvl.id,
                });
                return;
              }
              if (wasCoopSessionRef.current) {
                openLevelLobby(targetLvl);
                return;
              }
              startLevel(targetLvl, null);
            };

            const cancelCoopReady = () => {
              if (!activeCoopRoom) return;
              onSendCoopMessage({
                type: 'coop:ready-next',
                roomId: activeCoopRoom.roomId,
                levelId: null,
              });
            };

            const coopBanner = activeCoopRoom ? (
              <div className="max-w-md mx-auto rounded-2xl bg-cyan-950/60 border border-cyan-400/50 p-3.5 text-left space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-cyan-200">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-cyan-300" />
                    <span>En sala con {partnerName}</span>
                  </span>
                  {myProposedLvl && !partnerProposedLvl && (
                    <button
                      type="button"
                      onClick={cancelCoopReady}
                      className="text-[11px] underline text-cyan-300 hover:text-white"
                    >
                      Cancelar listo
                    </button>
                  )}
                </div>
                {myProposedLvl ? (
                  <p className="text-xs text-cyan-100">
                    Estás listo para <strong>{myProposedLvl.name}</strong>. Esperando a que{' '}
                    <strong>{partnerName}</strong> confirme para empezar los dos a la vez…
                  </p>
                ) : partnerProposedLvl ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-amber-200">
                      <strong>{partnerName}</strong> quiere jugar{' '}
                      <strong>{partnerProposedLvl.name}</strong> juntos.
                    </p>
                    <button
                      type="button"
                      onClick={() => requestOrStartLevel(partnerProposedLvl)}
                      className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#082F49] font-extrabold text-xs"
                    >
                      ¡Confirmar juntos!
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-cyan-100/85">
                    El siguiente nivel no empezará solo: pulsa qué queréis hacer y arrancará cuando ambos confirméis.
                  </p>
                )}
              </div>
            ) : coopNotice ? (
              <div className="max-w-md mx-auto rounded-xl bg-rose-950/70 border border-rose-400/50 px-3.5 py-2 text-xs text-rose-200">
                {coopNotice}
              </div>
            ) : null;

            if (phase === 'gameover') {
              return (
                <div className="p-7 text-center space-y-4 overflow-y-auto">
                  <div className="font-display text-3xl font-bold text-rose-400">
                    ¡Se acabaron las vidas!
                  </div>
                  <p className="text-sm text-stone-300 max-w-sm mx-auto">
                    Conseguiste <strong>{hudCoins} monedas</strong>, pero hay que llegar a la bandera de meta para ingresarlas en tu cuenta.
                  </p>
                  {coopBanner}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => requestOrStartLevel(selectedLevel)}
                      className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center gap-2 min-h-[44px]"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>
                        {activeCoopRoom
                          ? coopReadyVote.myLevelId === selectedLevel.id
                            ? 'Esperando compañero…'
                            : 'Reintentar juntos'
                          : 'Reintentar'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!canClickResult()) return;
                        leaveCoopAndReset();
                        setSelectedLevel(null);
                        setPendingLevel(null);
                        setPhase('select');
                      }}
                      className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm min-h-[44px]"
                    >
                      Elegir nivel
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div className="p-7 text-center space-y-4 overflow-y-auto">
                <div className="inline-flex items-center gap-1.5 text-amber-300 text-xs font-bold uppercase tracking-wider">
                  <Sparkles className="w-4 h-4" />
                  <span>{rewardInfo?.isFirstClear ? '¡Nivel completado por 1ª vez!' : '¡Nivel superado!'}</span>
                </div>
                <div className="font-display text-3xl font-bold text-white">
                  {selectedLevel.name}
                </div>
                {rewardInfo ? (
                  <div className="max-w-xs mx-auto rounded-2xl bg-black/40 border border-amber-400/40 p-4 space-y-1.5 font-mono-num">
                    <div className="flex justify-between text-xs text-stone-300">
                      <span>Monedas recogidas</span>
                      <span className="text-amber-300 font-bold">+{rewardInfo.coinsCredited} GZC</span>
                    </div>
                    <div className="flex justify-between text-xs text-stone-300">
                      <span>Bono de meta</span>
                      <span className="text-emerald-300 font-bold">+{rewardInfo.bonusGzc} GZC</span>
                    </div>
                    <div className="border-t border-white/15 pt-1.5 flex justify-between text-base font-extrabold text-amber-200">
                      <span>Total ganado</span>
                      <span>+{rewardInfo.totalEarned} GZC</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-amber-200">{rewardError}</p>
                )}

                {coopBanner}

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  {nextLvl && (
                    <button
                      type="button"
                      onClick={() => requestOrStartLevel(nextLvl)}
                      className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1C1917] font-extrabold text-sm min-h-[44px]"
                    >
                      {activeCoopRoom
                        ? coopReadyVote.myLevelId === nextLvl.id
                          ? 'Esperando compañero…'
                          : coopReadyVote.partnerLevelId === nextLvl.id
                            ? `¡Ir a ${nextLvl.name} juntos! →`
                            : 'Siguiente nivel juntos →'
                        : 'Siguiente nivel →'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => requestOrStartLevel(selectedLevel)}
                    className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm min-h-[44px]"
                  >
                    {activeCoopRoom
                      ? coopReadyVote.myLevelId === selectedLevel.id
                        ? 'Esperando compañero…'
                        : 'Repetir juntos'
                      : 'Repetir'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canClickResult()) return;
                      leaveCoopAndReset();
                      setSelectedLevel(null);
                      setPendingLevel(null);
                      setPhase('select');
                    }}
                    className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm min-h-[44px]"
                  >
                    Ver niveles
                  </button>
                </div>
              </div>
            );
          })()}
      </div>
    </div>
  );
};
