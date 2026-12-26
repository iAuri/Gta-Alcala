import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Coins, Flame, Play, RotateCcw, Sparkles, Ticket, X } from 'lucide-react';
import { FAIRGROUND_DAILY_CAP, FAIRGROUND_RIDES, type FairgroundRideDef } from '../shared/constants.ts';
import { authFetch } from '../lib/firebase.ts';
import { popMusicOverride, pushMusicOverride, sfx } from '../lib/audio.ts';

type RideId = FairgroundRideDef['id'];

interface Props {
  onClose: () => void;
  onRefreshState: () => void;
  onNotify: (text: string) => void;
}

interface FairgroundStatus {
  earnedToday: number;
  dailyCap: number;
  cooldownLeftSec: number;
}

interface RunResult {
  score: number;
  reward: number;
  earnedToday: number;
  dailyCap: number;
  reason?: string;
}

const W = 360;
const H = 420;

export const FairgroundModal: React.FC<Props> = ({ onClose, onRefreshState, onNotify }) => {
  const [status, setStatus] = useState<FairgroundStatus>({
    earnedToday: 0,
    dailyCap: FAIRGROUND_DAILY_CAP,
    cooldownLeftSec: 0,
  });
  const [selectedRide, setSelectedRide] = useState<RideId | null>(null);
  const [phase, setPhase] = useState<'menu' | 'playing' | 'over'>('menu');
  const [hudScore, setHudScore] = useState(0);
  const [hudLives, setHudLives] = useState(3);
  const [hudTime, setHudTime] = useState(30);
  const [result, setResult] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runTokenRef = useRef<string | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const rafRef = useRef<number | null>(null);
  const finishOnceRef = useRef(false);

  const loadStatus = async () => {
    try {
      const res = await authFetch('/api/fairground/status');
      if (res.ok) {
        const data = (await res.json()) as FairgroundStatus;
        setStatus(data);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadStatus();
    pushMusicOverride('fairground', 'lounge');
    const timer = window.setInterval(() => {
      setStatus((prev) =>
        prev.cooldownLeftSec > 0 ? { ...prev, cooldownLeftSec: prev.cooldownLeftSec - 1 } : prev,
      );
    }, 1000);
    return () => {
      window.clearInterval(timer);
      popMusicOverride('fairground');
    };
  }, []);

  const stopLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopLoop();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'].includes(k)) {
        e.preventDefault();
        keysRef.current.add(k);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const finishRun = async (rideId: RideId, finalScore: number) => {
    if (finishOnceRef.current) return;
    finishOnceRef.current = true;
    stopLoop();
    setPhase('over');
    setHudScore(finalScore);
    setBusy(true);

    const token = runTokenRef.current;
    runTokenRef.current = null;

    try {
      const res = await authFetch('/api/fairground/finish', {
        method: 'POST',
        body: JSON.stringify({ rideId, score: finalScore, runToken: token }),
      });
      const data = await res.json();
      if (res.ok) {
        const reward = Number(data.reward ?? 0);
        setResult({
          score: finalScore,
          reward,
          earnedToday: Number(data.earnedToday ?? status.earnedToday),
          dailyCap: Number(data.dailyCap ?? status.dailyCap),
          reason: typeof data.reason === 'string' ? data.reason : undefined,
        });
        setStatus((prev) => ({
          ...prev,
          earnedToday: Number(data.earnedToday ?? prev.earnedToday),
          cooldownLeftSec: Number(data.cooldownLeftSec ?? 20),
        }));
        if (reward > 0) {
          sfx.win();
          onNotify(`¡Parque de Atracciones! +${reward.toLocaleString('es-ES')} GZC`);
          onRefreshState();
        } else {
          sfx.coin();
        }
      } else {
        setResult({
          score: finalScore,
          reward: 0,
          earnedToday: status.earnedToday,
          dailyCap: status.dailyCap,
          reason: data.error ?? 'No se pudo cobrar la recompensa.',
        });
      }
    } catch {
      setResult({
        score: finalScore,
        reward: 0,
        earnedToday: status.earnedToday,
        dailyCap: status.dailyCap,
        reason: 'Error de conexión al guardar la puntuación.',
      });
    } finally {
      setBusy(false);
    }
  };

  const startRide = async (rideId: RideId) => {
    stopLoop();
    sfx.tap();
    setSelectedRide(rideId);
    setResult(null);
    setHudScore(0);
    setHudLives(3);
    setHudTime(30);
    finishOnceRef.current = false;
    keysRef.current.clear();

    try {
      const res = await authFetch('/api/fairground/start', {
        method: 'POST',
        body: JSON.stringify({ rideId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { runToken: string };
        runTokenRef.current = data.runToken;
      } else {
        runTokenRef.current = null;
      }
    } catch {
      runTokenRef.current = null;
    }

    setPhase('playing');
  };

  // Main Canvas game loop per ride type
  useEffect(() => {
    if (phase !== 'playing' || !selectedRide || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let lastTs = performance.now();
    let elapsed = 0;
    let score = 0;
    let lives = 3;
    let invuln = 0;
    let spawnTimer = 0;
    let coinTimer = 0;

    // Shared entities
    let playerX = W / 2;
    let playerY = H - 82;
    let lane = 1; // 0, 1, 2 for lane-based games
    let laneSwitchCd = 0;

    type Item = { x: number; y: number; vx: number; vy: number; r: number; kind: 'hazard' | 'coin'; color: string; lane?: number };
    const items: Item[] = [];

    const laneX = (l: number) => 75 + l * 105;

    if (selectedRide === 'choques') {
      playerX = W / 2;
      playerY = H / 2 + 60;
    } else {
      playerX = laneX(1);
      playerY = H - 82;
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;
      if (invuln > 0) invuln -= dt;
      if (laneSwitchCd > 0) laneSwitchCd -= dt;

      const keys = keysRef.current;
      const moveL = keys.has('arrowleft') || keys.has('a');
      const moveR = keys.has('arrowright') || keys.has('d');
      const moveU = keys.has('arrowup') || keys.has('w');
      const moveD = keys.has('arrowdown') || keys.has('s');

      // Time survival bonus
      score += dt * 12;

      if (selectedRide === 'choques') {
        // Free 2D bumper cars arena
        const speed = 215;
        if (moveL) playerX -= speed * dt;
        if (moveR) playerX += speed * dt;
        if (moveU) playerY -= speed * dt;
        if (moveD) playerY += speed * dt;
        playerX = Math.max(32, Math.min(W - 32, playerX));
        playerY = Math.max(32, Math.min(H - 32, playerY));

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTimer = Math.max(0.75, 1.55 - elapsed * 0.025);
          const edge = Math.floor(Math.random() * 4);
          let sx = 20;
          let sy = 20;
          if (edge === 0) {
            sx = Math.random() * W;
            sy = -20;
          } else if (edge === 1) {
            sx = Math.random() * W;
            sy = H + 20;
          } else if (edge === 2) {
            sx = -20;
            sy = Math.random() * H;
          } else {
            sx = W + 20;
            sy = Math.random() * H;
          }
          const ang = Math.atan2(playerY - sy, playerX - sx);
          const spd = 115 + elapsed * 2.8 + Math.random() * 40;
          items.push({
            x: sx,
            y: sy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: 18,
            kind: 'hazard',
            color: ['#ef4444', '#8b5cf6', '#f97316', '#06b6d4'][Math.floor(Math.random() * 4)],
          });
        }

        coinTimer -= dt;
        if (coinTimer <= 0) {
          coinTimer = 1.6;
          items.push({
            x: 42 + Math.random() * (W - 84),
            y: 42 + Math.random() * (H - 84),
            vx: 0,
            vy: 0,
            r: 12,
            kind: 'coin',
            color: '#facc15',
          });
        }
      } else {
        // 3-lane dodge (Montaña Rusa / Rally de la Feria)
        if (laneSwitchCd <= 0) {
          if (moveL && lane > 0) {
            lane -= 1;
            laneSwitchCd = 0.14;
            sfx.tap();
          } else if (moveR && lane < 2) {
            lane += 1;
            laneSwitchCd = 0.14;
            sfx.tap();
          }
        }
        playerX += (laneX(lane) - playerX) * Math.min(1, dt * 16);

        const baseSpd = selectedRide === 'montana' ? 255 : 225;
        const speed = baseSpd + elapsed * 7.5;

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTimer = Math.max(0.42, (selectedRide === 'montana' ? 0.85 : 0.95) - elapsed * 0.015);
          const l = Math.floor(Math.random() * 3);
          items.push({
            x: laneX(l),
            y: -30,
            vx: 0,
            vy: speed,
            r: selectedRide === 'montana' ? 22 : 20,
            kind: 'hazard',
            color: selectedRide === 'montana' ? '#e11d48' : '#f97316',
            lane: l,
          });
        }

        coinTimer -= dt;
        if (coinTimer <= 0) {
          coinTimer = 1.25;
          const l = Math.floor(Math.random() * 3);
          items.push({
            x: laneX(l),
            y: -25,
            vx: 0,
            vy: speed * 0.95,
            r: 13,
            kind: 'coin',
            color: '#facc15',
            lane: l,
          });
        }
      }

      // Move & collide
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.x += it.vx * dt;
        it.y += it.vy * dt;

        if (it.x < -60 || it.x > W + 60 || it.y < -60 || it.y > H + 60) {
          items.splice(i, 1);
          continue;
        }

        const dist = Math.hypot(it.x - playerX, it.y - playerY);
        if (dist < it.r + 18) {
          if (it.kind === 'coin') {
            score += 35;
            sfx.coin();
            items.splice(i, 1);
          } else if (invuln <= 0) {
            lives -= 1;
            invuln = 1.1;
            sfx.lose();
            items.splice(i, 1);
          }
        }
      }

      // Render background
      if (selectedRide === 'choques') {
        const floorGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.5, H * 0.72);
        floorGrad.addColorStop(0, '#334155');
        floorGrad.addColorStop(0.55, '#1e293b');
        floorGrad.addColorStop(1, '#090d16');
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, 0, W, H);

        // Brushed steel plates grid
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx <= W; gx += 36) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, H);
          ctx.stroke();
        }
        for (let gy = 0; gy <= H; gy += 36) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(W, gy);
          ctx.stroke();
        }
        // Subtle overhead festoon glow & padded guardrail border
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, W - 10, H - 10);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 10, W - 20, H - 20);
      } else if (selectedRide === 'montana') {
        const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
        skyGrad.addColorStop(0, '#0f172a');
        skyGrad.addColorStop(0.55, '#1e1b4b');
        skyGrad.addColorStop(1, '#312e81');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, W, H);

        // Track bed & steel rails with crossties
        const scroll = (elapsed * 320) % 32;
        for (let l = 0; l < 3; l++) {
          const lx = laneX(l);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
          ctx.fillRect(lx - 30, 0, 60, H);

          // Steel/timber crossties
          ctx.fillStyle = '#475569';
          for (let ty = scroll - 32; ty < H; ty += 32) {
            ctx.fillRect(lx - 28, ty, 56, 6);
          }

          // Twin tubular steel rails with highlight
          for (const rx of [lx - 22, lx + 22]) {
            ctx.strokeStyle = '#b45309';
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.moveTo(rx, 0);
            ctx.lineTo(rx, H);
            ctx.stroke();
            ctx.strokeStyle = '#fde68a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(rx - 1, 0);
            ctx.lineTo(rx - 1, H);
            ctx.stroke();
          }
        }
      } else {
        const roadGrad = ctx.createLinearGradient(0, 0, W, 0);
        roadGrad.addColorStop(0, '#1e293b');
        roadGrad.addColorStop(0.5, '#334155');
        roadGrad.addColorStop(1, '#1e293b');
        ctx.fillStyle = roadGrad;
        ctx.fillRect(0, 0, W, H);
        // Grass shoulders + white/red apex curb
        ctx.fillStyle = '#14532d';
        ctx.fillRect(0, 0, 22, H);
        ctx.fillRect(W - 22, 0, 22, H);
        const curbScroll = (elapsed * 290) % 40;
        for (let cy = curbScroll - 40; cy < H; cy += 40) {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(20, cy, 5, 20);
          ctx.fillRect(W - 25, cy, 5, 20);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(20, cy + 20, 5, 20);
          ctx.fillRect(W - 25, cy + 20, 5, 20);
        }
        // Dashed road lines
        const scroll = (elapsed * 290) % 48;
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
        ctx.lineWidth = 3;
        ctx.setLineDash([24, 24]);
        ctx.lineDashOffset = -scroll;
        for (const divX of [127, 233]) {
          ctx.beginPath();
          ctx.moveTo(divX, 0);
          ctx.lineTo(divX, H);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      // Draw items
      for (const it of items) {
        if (it.kind === 'coin') {
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath();
          ctx.arc(it.x + 2, it.y + 3, it.r, 0, Math.PI * 2);
          ctx.fill();

          const coinGrad = ctx.createRadialGradient(it.x - 3, it.y - 3, 2, it.x, it.y, it.r);
          coinGrad.addColorStop(0, '#fef9c3');
          coinGrad.addColorStop(0.55, '#facc15');
          coinGrad.addColorStop(1, '#b45309');
          ctx.beginPath();
          ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
          ctx.fillStyle = coinGrad;
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#713f12';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('G', it.x, it.y + 0.5);
        } else if (selectedRide === 'choques') {
          // Ground shadow + black rubber bumper ring + shaded hull + seat & mast
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.beginPath();
          ctx.ellipse(it.x + 2, it.y + 5, it.r + 1, it.r - 1, 0, 0, Math.PI * 2);
          ctx.fill();

          const hullGrad = ctx.createRadialGradient(it.x - 5, it.y - 6, 3, it.x, it.y, it.r);
          hullGrad.addColorStop(0, '#ffffff');
          hullGrad.addColorStop(0.32, it.color);
          hullGrad.addColorStop(1, '#1e293b');
          ctx.fillStyle = hullGrad;
          ctx.beginPath();
          ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 5;
          ctx.stroke();

          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(it.x, it.y + 2, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.arc(it.x, it.y - 4, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (selectedRide === 'montana') {
          // Steel barrier hurdle with warning stripes & spark beacon
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.fillRect(it.x - 24, it.y - 6, 50, 22);
          const barGrad = ctx.createLinearGradient(it.x - 24, it.y - 10, it.x + 24, it.y + 10);
          barGrad.addColorStop(0, '#9f1239');
          barGrad.addColorStop(0.5, '#e11d48');
          barGrad.addColorStop(1, '#881337');
          ctx.fillStyle = barGrad;
          ctx.fillRect(it.x - 24, it.y - 10, 48, 20);
          ctx.strokeStyle = '#fda4af';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(it.x - 24, it.y - 10, 48, 20);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(it.x - 18, it.y - 5, 10, 10);
          ctx.fillRect(it.x + 8, it.y - 5, 10, 10);
        } else {
          // Rally truck / obstacle car with tires, cab shadow & headlights
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.fillRect(it.x - 19, it.y - 21, 41, 48);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(it.x - 21, it.y - 18, 4, 11);
          ctx.fillRect(it.x + 17, it.y - 18, 4, 11);
          ctx.fillRect(it.x - 21, it.y + 8, 4, 11);
          ctx.fillRect(it.x + 17, it.y + 8, 4, 11);

          const truckGrad = ctx.createLinearGradient(it.x - 18, it.y, it.x + 18, it.y);
          truckGrad.addColorStop(0, '#9a3412');
          truckGrad.addColorStop(0.5, '#f97316');
          truckGrad.addColorStop(1, '#9a3412');
          ctx.fillStyle = truckGrad;
          ctx.fillRect(it.x - 18, it.y - 24, 36, 48);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(it.x - 13, it.y - 13, 26, 12);
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(it.x - 12, it.y - 12, 24, 9);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(it.x - 15, it.y + 18, 8, 5);
          ctx.fillRect(it.x + 7, it.y + 18, 8, 5);
        }
      }

      // Draw player
      if (!(invuln > 0 && Math.floor(invuln * 14) % 2 === 0)) {
        if (selectedRide === 'choques') {
          ctx.fillStyle = 'rgba(0,0,0,0.48)';
          ctx.beginPath();
          ctx.ellipse(playerX + 2, playerY + 5, 21, 19, 0, 0, Math.PI * 2);
          ctx.fill();

          const pGrad = ctx.createRadialGradient(playerX - 6, playerY - 7, 3, playerX, playerY, 20);
          pGrad.addColorStop(0, '#fbcfe8');
          pGrad.addColorStop(0.45, '#db2777');
          pGrad.addColorStop(1, '#831843');
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(playerX, playerY, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(playerX, playerY - 4, 7, 0, Math.PI * 2);
          ctx.fill();
        } else if (selectedRide === 'montana') {
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.fillRect(playerX - 16, playerY - 19, 36, 44);
          const cartGrad = ctx.createLinearGradient(playerX - 18, playerY, playerX + 18, playerY);
          cartGrad.addColorStop(0, '#1d4ed8');
          cartGrad.addColorStop(0.5, '#60a5fa');
          cartGrad.addColorStop(1, '#1e3a8a');
          ctx.fillStyle = cartGrad;
          ctx.fillRect(playerX - 18, playerY - 22, 36, 44);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(playerX - 12, playerY - 24, 24, 9);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(playerX - 12, playerY - 2, 24, 18);
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(playerX, playerY + 5, 6.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(playerX - 16, playerY - 21, 36, 48);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(playerX - 20, playerY - 17, 4, 11);
          ctx.fillRect(playerX + 16, playerY - 17, 4, 11);
          ctx.fillRect(playerX - 20, playerY + 9, 4, 11);
          ctx.fillRect(playerX + 16, playerY + 9, 4, 11);

          const carGrad = ctx.createLinearGradient(playerX - 18, playerY, playerX + 18, playerY);
          carGrad.addColorStop(0, '#991b1b');
          carGrad.addColorStop(0.5, '#ef4444');
          carGrad.addColorStop(1, '#991b1b');
          ctx.fillStyle = carGrad;
          ctx.fillRect(playerX - 18, playerY - 24, 36, 48);
          // Racing hood stripes
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.fillRect(playerX - 4, playerY - 24, 3, 48);
          ctx.fillRect(playerX + 1, playerY - 24, 3, 48);
          // Windshield + headlights
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(playerX - 13, playerY - 12, 26, 13);
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(playerX - 11, playerY - 10, 22, 9);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(playerX - 14, playerY - 25, 8, 4);
          ctx.fillRect(playerX + 6, playerY - 25, 8, 4);
        }
      }

      const timeLeft = Math.max(0, 30 - elapsed);
      setHudScore(Math.floor(score));
      setHudLives(lives);
      setHudTime(Math.ceil(timeLeft));

      if (lives <= 0 || timeLeft <= 0) {
        void finishRun(selectedRide, Math.floor(score));
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => stopLoop();
  }, [phase, selectedRide]);

  const holdKey = (k: string, active: boolean) => {
    if (active) keysRef.current.add(k);
    else keysRef.current.delete(k);
  };

  const activeDef = FAIRGROUND_RIDES.find((r) => r.id === selectedRide) ?? null;
  const capPct = Math.min(100, Math.round((status.earnedToday / Math.max(1, status.dailyCap)) * 100));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#1C1917] text-white border border-pink-400/35 shadow-2xl overflow-hidden max-h-[95dvh] flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-[#831843] to-[#4C1D95] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center text-pink-200">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold leading-tight">
                {activeDef ? activeDef.name : 'Parque de Atracciones'}
              </h3>
              <p className="text-[11px] text-pink-100/80">
                Límite diario: {status.earnedToday.toLocaleString('es-ES')} /{' '}
                {status.dailyCap.toLocaleString('es-ES')} GZC
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-white/15 text-white flex items-center justify-center"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Daily cap progress bar */}
          {phase === 'menu' && (
            <>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-300 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-amber-400" />
                    Premios cobrados hoy
                  </span>
                  <span className="font-mono-num font-bold text-amber-300">
                    {status.earnedToday.toLocaleString('es-ES')} /{' '}
                    {status.dailyCap.toLocaleString('es-ES')} GZC
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-pink-500 to-amber-400 transition-all"
                    style={{ width: `${capPct}%` }}
                  />
                </div>
                {status.cooldownLeftSec > 0 && (
                  <div className="text-[11px] text-amber-300 font-medium">
                    Espera {status.cooldownLeftSec}s para cobrar el siguiente premio (puedes jugar igual).
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                {FAIRGROUND_RIDES.map((ride) => (
                  <div
                    key={ride.id}
                    className="rounded-xl bg-white/5 border border-white/10 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: ride.accent }}
                        />
                        <h4 className="font-bold text-sm text-white truncate">{ride.name}</h4>
                      </div>
                      <p className="text-xs text-stone-300 mt-1">{ride.subtitle}</p>
                      <div className="text-[11px] text-amber-300 font-mono-num mt-1">
                        Hasta +{ride.maxReward} GZC por partida · 30s
                      </div>
                    </div>
                    <button
                      onClick={() => void startRide(ride.id)}
                      className="shrink-0 px-3.5 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Montar</span>
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {phase === 'playing' && selectedRide && (
            <div className="space-y-3">
              {/* HUD */}
              <div className="flex items-center justify-between text-xs font-mono-num bg-white/5 rounded-xl px-3.5 py-2 border border-white/10">
                <span className="text-amber-300 font-bold">PTS: {hudScore}</span>
                <span className="text-pink-300 font-bold">⏱ {hudTime}s</span>
                <span className="text-rose-400 font-bold">{'❤️'.repeat(Math.max(0, hudLives))}</span>
              </div>

              <div className="flex justify-center">
                <canvas
                  ref={canvasRef}
                  width={W}
                  height={H}
                  className="rounded-xl border border-white/15 bg-slate-950 max-w-full h-auto touch-none"
                />
              </div>

              {/* Touch controls for mobile */}
              {selectedRide === 'choques' ? (
                <div className="grid grid-cols-3 gap-1.5 max-w-[200px] mx-auto select-none">
                  <div />
                  <button
                    onPointerDown={() => holdKey('arrowup', true)}
                    onPointerUp={() => holdKey('arrowup', false)}
                    onPointerLeave={() => holdKey('arrowup', false)}
                    className="h-11 rounded-xl bg-white/10 active:bg-pink-600 flex items-center justify-center"
                    aria-label="Arriba"
                  >
                    <ArrowUp className="w-5 h-5" />
                  </button>
                  <div />
                  <button
                    onPointerDown={() => holdKey('arrowleft', true)}
                    onPointerUp={() => holdKey('arrowleft', false)}
                    onPointerLeave={() => holdKey('arrowleft', false)}
                    className="h-11 rounded-xl bg-white/10 active:bg-pink-600 flex items-center justify-center"
                    aria-label="Izquierda"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <button
                    onPointerDown={() => holdKey('arrowdown', true)}
                    onPointerUp={() => holdKey('arrowdown', false)}
                    onPointerLeave={() => holdKey('arrowdown', false)}
                    className="h-11 rounded-xl bg-white/10 active:bg-pink-600 flex items-center justify-center"
                    aria-label="Abajo"
                  >
                    <ArrowDown className="w-5 h-5" />
                  </button>
                  <button
                    onPointerDown={() => holdKey('arrowright', true)}
                    onPointerUp={() => holdKey('arrowright', false)}
                    onPointerLeave={() => holdKey('arrowright', false)}
                    className="h-11 rounded-xl bg-white/10 active:bg-pink-600 flex items-center justify-center"
                    aria-label="Derecha"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 select-none">
                  <button
                    onPointerDown={() => holdKey('arrowleft', true)}
                    onPointerUp={() => holdKey('arrowleft', false)}
                    onPointerLeave={() => holdKey('arrowleft', false)}
                    className="h-12 rounded-xl bg-white/12 active:bg-pink-600 flex items-center justify-center gap-1.5 text-sm font-bold"
                  >
                    <ArrowLeft className="w-5 h-5" /> Izquierda
                  </button>
                  <button
                    onPointerDown={() => holdKey('arrowright', true)}
                    onPointerUp={() => holdKey('arrowright', false)}
                    onPointerLeave={() => holdKey('arrowright', false)}
                    className="h-12 rounded-xl bg-white/12 active:bg-pink-600 flex items-center justify-center gap-1.5 text-sm font-bold"
                  >
                    Derecha <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {phase === 'over' && (
            <div className="rounded-xl bg-white/5 border border-white/10 p-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-300 mx-auto flex items-center justify-center">
                {result && result.reward > 0 ? (
                  <Sparkles className="w-6 h-6" />
                ) : (
                  <Flame className="w-6 h-6" />
                )}
              </div>
              <div className="font-display text-2xl font-bold">
                {busy
                  ? 'Calculando premio…'
                  : result && result.reward > 0
                    ? `+${result.reward.toLocaleString('es-ES')} GZC`
                    : `${hudScore} puntos`}
              </div>
              <p className="text-xs text-stone-300">
                Puntuación: <strong className="font-mono-num">{hudScore}</strong>
                {result?.reason ? ` · ${result.reason}` : ''}
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                {selectedRide && (
                  <button
                    onClick={() => void startRide(selectedRide)}
                    disabled={busy}
                    className="px-4 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-xs font-bold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Jugar otra vez
                  </button>
                )}
                <button
                  onClick={() => {
                    setPhase('menu');
                    setSelectedRide(null);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
                >
                  Otra atracción
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
