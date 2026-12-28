import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Coins, Lock, Play, RotateCcw, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import {
  RHYTHM_DAILY_REWARD_GZC,
  RHYTHM_DIFFICULTY_CONFIG,
  RHYTHM_TRACKS,
  getBiomeAtTime,
  getDailyRhythmTrack,
  getHighwayCurveOffset,
  projectHighwayDepth,
  type RhythmBiome,
  type RhythmDifficulty,
  type RhythmLane,
  type RhythmLyricLine,
  type RhythmNote,
  type RhythmTrackDefinition,
} from '../shared/rhythmBeat.ts';
import { getDailyResetWindow } from '../shared/constants.ts';
import type { BootstrapResponse } from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { isSoundEnabled, subscribeAudioSettings } from '../lib/audio.ts';

type GamePhase = 'TITLE' | 'PLAYING' | 'FAILED' | 'RESULTS';
type Judgement = 'PERFECT' | 'GOOD' | 'MISS';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingJudgement {
  text: Judgement;
  hint?: 'TEMPRANO' | 'TARDE';
  lane: RhythmLane;
  color: string;
  life: number;
  maxLife: number;
}

interface NoteState {
  note: RhythmNote;
  judged: boolean;
  hitType: Judgement | null;
  holding: boolean;
  holdCompleted: boolean;
  holdTickAccum: number;
}

interface ResultsSummary {
  score: number;
  stepsHit: number;
  totalSteps: number;
  perfect: number;
  good: number;
  miss: number;
  maxCombo: number;
  accuracy: number;
  avgOffsetMs: number;
  isNewBest: boolean;
  bestScore: number;
}

interface FailSummary {
  stepsHit: number;
  totalSteps: number;
  score: number;
  maxCombo: number;
  perfect: number;
  good: number;
}

interface DailyRhythmStatus {
  dayKey: string;
  nextResetAt: string;
  dailyTrackId: string;
  dailyTrackTitle: string;
  rewardGzc: number;
  claimedToday: boolean;
}

type RewardClaimState =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'rewarded'; amount: number }
  | { status: 'already_claimed' }
  | { status: 'error'; message: string };

const CANVAS_W = 360;
const CANVAS_H = 640;
const HORIZON_Y = 238;
const HIT_Y = 482;
const LOCKED_DIFFICULTY: RhythmDifficulty = 'hard';
const BEST_SCORE_KEY_PREFIX = 'gta_alcala_rhythm_best_';

function laneCenterX(lane: RhythmLane, depth: number, curveOffset = 0): number {
  const halfSpreadBottom = 86;
  const halfSpreadTop = 10;
  const spread = halfSpreadTop + (halfSpreadBottom - halfSpreadTop) * depth;
  return CANVAS_W / 2 + curveOffset + (lane === 'left' ? -spread : spread);
}

function laneHalfWidth(depth: number): number {
  return 7 + (50 - 7) * depth;
}

function projectY(depth: number): number {
  return HORIZON_Y + (HIT_Y - HORIZON_Y) * depth;
}

function readBestScore(trackId: string): number {
  try {
    const raw = window.localStorage.getItem(`${BEST_SCORE_KEY_PREFIX}${trackId}_hard`);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(trackId: string, score: number): boolean {
  const prev = readBestScore(trackId);
  if (score <= prev) return false;
  try {
    window.localStorage.setItem(`${BEST_SCORE_KEY_PREFIX}${trackId}_hard`, String(score));
  } catch {
    // ignore storage quota
  }
  return true;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function drawPixelTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  biome: RhythmBiome,
) {
  const px = Math.max(1, Math.round(scale));
  const trunkH = Math.round(14 * scale);
  const trunkW = Math.max(2, Math.round(5 * scale));
  ctx.fillStyle = biome === 'aurora' ? '#2B2240' : '#6B4226';
  ctx.fillRect(Math.round(x - trunkW / 2), Math.round(y - trunkH), trunkW, trunkH);

  if (biome === 'sakura' || biome === 'finale') {
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(Math.round(x - 13 * scale), Math.round(y - trunkH - 18 * scale), Math.round(26 * scale), Math.round(18 * scale));
    ctx.fillStyle = '#FBCFE8';
    ctx.fillRect(Math.round(x - 9 * scale), Math.round(y - trunkH - 23 * scale), Math.round(18 * scale), Math.round(10 * scale));
  } else if (biome === 'autumn') {
    ctx.fillStyle = '#D97706';
    ctx.fillRect(Math.round(x - 12 * scale), Math.round(y - trunkH - 18 * scale), Math.round(24 * scale), Math.round(18 * scale));
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(Math.round(x - 8 * scale), Math.round(y - trunkH - 23 * scale), Math.round(16 * scale), Math.round(10 * scale));
  } else if (biome === 'aurora') {
    for (let i = 0; i < 3; i++) {
      const w = Math.round((24 - i * 6) * scale);
      ctx.fillStyle = i === 2 ? '#CBD5E1' : '#334155';
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - trunkH - (i + 1) * 9 * scale), w, Math.round(10 * scale));
      ctx.fillStyle = '#E0E7FF';
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - trunkH - (i + 1) * 9 * scale), w, px * 2);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const w = Math.round((24 - i * 6) * scale);
      ctx.fillStyle = i % 2 === 0 ? '#15803D' : '#16A34A';
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - trunkH - (i + 1) * 9 * scale), w, Math.round(10 * scale));
    }
  }
}

function drawPixelFoot(
  ctx: CanvasRenderingContext2D,
  lane: RhythmLane,
  centerX: number,
  topY: number,
  pressed: boolean,
  happyTimer: number,
  hasWings: boolean,
  time: number,
) {
  const isLeft = lane === 'left';
  const accent = isLeft ? '#F472B6' : '#38BDF8';
  const darkRim = isLeft ? '#BE185D' : '#0369A1';
  const bounce = pressed ? 6 : 0;
  const x = Math.round(centerX - 30);
  const y = Math.round(topY + bounce);

  // Angelic wings on hold notes / heaven biome
  if (hasWings) {
    const flap = Math.round(Math.sin(time * 16) * 5);
    const wingSide = isLeft ? -1 : 1;
    const wx = isLeft ? x - 18 : x + 58;
    ctx.fillStyle = '#FFFBEB';
    ctx.fillRect(wx, y + 18 + flap, 20, 8);
    ctx.fillRect(wx + wingSide * 4, y + 10 + flap, 16, 8);
    ctx.fillRect(wx + wingSide * 2, y + 26 + flap, 14, 6);
    ctx.fillStyle = '#FCD34D';
    ctx.fillRect(wx + (isLeft ? 16 : 0), y + 16 + flap, 4, 12);
  }

  // Soft colored aura under the foot
  ctx.fillStyle = isLeft ? 'rgba(244,114,182,0.28)' : 'rgba(56,189,248,0.28)';
  ctx.fillRect(x - 4, y + 48, 68, 12);

  // Foot silhouette (pixel outline)
  ctx.fillStyle = '#3B2314';
  ctx.fillRect(x - 2, y + 10, 64, 48);
  ctx.fillRect(x + 2, y + 2, 10, 12);
  ctx.fillRect(x + 15, y, 10, 12);
  ctx.fillRect(x + 28, y + 1, 10, 11);
  ctx.fillRect(x + 41, y + 3, 10, 10);
  ctx.fillRect(x + 51, y + 7, 8, 8);

  // Main warm tan body
  ctx.fillStyle = '#D9A781';
  ctx.fillRect(x + 1, y + 12, 58, 43);

  // Pixel rim highlight
  ctx.fillStyle = accent;
  ctx.fillRect(x + 1, y + 12, 58, 3);
  ctx.fillStyle = darkRim;
  ctx.fillRect(x + 1, y + 52, 58, 3);

  // Toes (left foot has big toe on inner right, right foot on inner left)
  const toeCols = isLeft
    ? [
        [4, 9, 8],
        [17, 6, 8],
        [30, 5, 8],
        [43, 3, 8],
        [52, 7, 6],
      ]
    : [
        [2, 7, 6],
        [9, 3, 8],
        [22, 5, 8],
        [35, 6, 8],
        [48, 9, 8],
      ];

  for (const [tx, ty, tw] of toeCols) {
    ctx.fillStyle = '#E6BC9B';
    ctx.fillRect(x + tx, y + ty, tw, 12);
    ctx.fillStyle = accent;
    ctx.fillRect(x + tx + 1, y + ty + 1, tw - 2, 3);
  }

  // Cute pixel face
  ctx.fillStyle = '#2B170E';
  if (happyTimer > 0) {
    // Happy > < eyes
    ctx.fillRect(x + 13, y + 29, 4, 3);
    ctx.fillRect(x + 17, y + 32, 4, 3);
    ctx.fillRect(x + 13, y + 35, 4, 3);

    ctx.fillRect(x + 43, y + 29, 4, 3);
    ctx.fillRect(x + 39, y + 32, 4, 3);
    ctx.fillRect(x + 43, y + 35, 4, 3);

    // Smiling mouth
    ctx.fillRect(x + 25, y + 40, 10, 3);
    ctx.fillRect(x + 23, y + 38, 3, 3);
    ctx.fillRect(x + 34, y + 38, 3, 3);
  } else {
    // Calm blinking eyes
    const blink = Math.sin(time * 2.1 + (isLeft ? 0 : 1.7)) > 0.96;
    if (blink) {
      ctx.fillRect(x + 14, y + 32, 7, 2);
      ctx.fillRect(x + 39, y + 32, 7, 2);
    } else {
      ctx.fillRect(x + 14, y + 28, 6, 9);
      ctx.fillRect(x + 40, y + 28, 6, 9);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x + 15, y + 29, 2, 2);
      ctx.fillRect(x + 41, y + 29, 2, 2);
    }
    ctx.fillStyle = '#2B170E';
    ctx.fillRect(x + 26, y + 39, 8, 3);
  }

  // Blush cheeks
  ctx.fillStyle = 'rgba(244,114,182,0.55)';
  ctx.fillRect(x + 8, y + 37, 5, 3);
  ctx.fillRect(x + 47, y + 37, 5, 3);

  // Label below foot
  ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(isLeft ? 'LEFT FOOT' : 'RIGHT FOOT', centerX + 1, y + 73);
  ctx.fillStyle = isLeft ? '#FBCFE8' : '#BAE6FD';
  ctx.fillText(isLeft ? 'LEFT FOOT' : 'RIGHT FOOT', centerX, y + 72);
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  biome: RhythmBiome,
  t: number,
  beatPulse: number,
) {
  // Sky gradient per biome
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
  if (biome === 'meadow') {
    sky.addColorStop(0, '#3B82F6');
    sky.addColorStop(0.65, '#93C5FD');
    sky.addColorStop(1, '#FEF3C7');
  } else if (biome === 'aurora') {
    sky.addColorStop(0, '#1E1B4B');
    sky.addColorStop(0.55, '#312E81');
    sky.addColorStop(1, '#6D28D9');
  } else if (biome === 'heaven') {
    sky.addColorStop(0, '#FDE68A');
    sky.addColorStop(0.5, '#FEF3C7');
    sky.addColorStop(1, '#FFFBEB');
  } else if (biome === 'sakura') {
    sky.addColorStop(0, '#A5B4FC');
    sky.addColorStop(0.5, '#F5D0FE');
    sky.addColorStop(1, '#FFE4E6');
  } else if (biome === 'autumn') {
    sky.addColorStop(0, '#7C3AED');
    sky.addColorStop(0.45, '#F97316');
    sky.addColorStop(1, '#FDE047');
  } else if (biome === 'synthwave') {
    sky.addColorStop(0, '#1E103C');
    sky.addColorStop(0.55, '#581C87');
    sky.addColorStop(1, '#EC4899');
  } else {
    sky.addColorStop(0, '#312E81');
    sky.addColorStop(0.45, '#C084FC');
    sky.addColorStop(1, '#FDBA74');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_W, HORIZON_Y);

  // Biome-specific sky details
  if (biome === 'aurora') {
    // Twinkling stars
    for (let i = 0; i < 42; i++) {
      const sx = (i * 73 + 17) % CANVAS_W;
      const sy = (i * 41 + 11) % (HORIZON_Y - 50);
      const twinkle = (Math.sin(t * 4 + i * 1.9) + 1) * 0.5;
      ctx.fillStyle = `rgba(255,255,255,${(0.35 + twinkle * 0.65).toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
    }
    // Aurora ribbons
    for (let r = 0; r < 3; r++) {
      for (let x = 0; x < CANVAS_W; x += 6) {
        const y = 78 + r * 20 + Math.sin(x * 0.025 + t * 1.4 + r * 1.5) * 16;
        ctx.fillStyle =
          r === 0
            ? 'rgba(52,211,153,0.28)'
            : r === 1
              ? 'rgba(129,140,248,0.28)'
              : 'rgba(232,121,249,0.24)';
        ctx.fillRect(x, Math.round(y), 6, 26);
      }
    }
    // Rising radiant sun flash heading into Heaven (9.0s -> 11.2s)
    if (t > 8.8) {
      const flash = Math.min(1, (t - 8.8) / 2.3);
      const rad = 18 + flash * 165;
      const g = ctx.createRadialGradient(CANVAS_W / 2, HORIZON_Y - 18, 4, CANVAS_W / 2, HORIZON_Y - 18, rad);
      g.addColorStop(0, `rgba(255,255,255,${0.95})`);
      g.addColorStop(0.5, `rgba(253,230,138,${0.65 * flash})`);
      g.addColorStop(1, 'rgba(253,230,138,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
  } else if (biome === 'heaven') {
    const sunR = 64 + beatPulse * 14;
    const sunG = ctx.createRadialGradient(CANVAS_W / 2, HORIZON_Y - 38, 12, CANVAS_W / 2, HORIZON_Y - 38, sunR * 2);
    sunG.addColorStop(0, '#FFFFFF');
    sunG.addColorStop(0.45, '#FEF08A');
    sunG.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(0, 0, CANVAS_W, HORIZON_Y + 60);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(CANVAS_W / 2, HORIZON_Y - 38, 44 + beatPulse * 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (biome === 'synthwave') {
    // Striped retro sun
    const sy = HORIZON_Y - 46;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(CANVAS_W / 2, sy, 48 + beatPulse * 5, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#9D174D';
      ctx.fillRect(CANVAS_W / 2 - 52, sy + 6 + i * 7, 104, 2 + Math.floor(i / 2));
    }
    // Equalizer skyline bars
    const barCount = 18;
    const bw = CANVAS_W / barCount;
    for (let i = 0; i < barCount; i++) {
      const h = 18 + Math.abs(Math.sin(t * 7 + i * 0.65)) * 42 + beatPulse * 14;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(56,189,248,0.65)' : 'rgba(244,114,182,0.65)';
      ctx.fillRect(Math.round(i * bw), Math.round(HORIZON_Y - h), Math.ceil(bw - 2), Math.round(h));
    }
    // City buildings
    const bldgs = [
      [0, 128, 34],
      [30, 96, 36],
      [64, 146, 28],
      [270, 134, 30],
      [298, 92, 34],
      [330, 122, 32],
    ];
    for (const [bx, by, w] of bldgs) {
      ctx.fillStyle = '#1E1B4B';
      ctx.fillRect(bx, by, w, HORIZON_Y - by);
      ctx.fillStyle = '#F472B6';
      for (let wy = by + 8; wy < HORIZON_Y - 12; wy += 12) {
        for (let wx = bx + 5; wx < bx + w - 6; wx += 8) {
          if ((wx + wy) % 3 !== 0) {
            ctx.fillRect(wx, wy, 4, 5);
          }
        }
      }
    }
  } else {
    // Distant fluffy pixel clouds
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 105 + t * 8) % (CANVAS_W + 90)) - 45;
      const cy = 96 + (i % 2) * 26;
      ctx.fillStyle = biome === 'autumn' ? 'rgba(254,215,170,0.85)' : 'rgba(255,255,255,0.85)';
      ctx.fillRect(Math.round(cx), cy, 42, 10);
      ctx.fillRect(Math.round(cx + 8), cy - 8, 24, 8);
    }
    // Mountains
    const mColor =
      biome === 'autumn'
        ? '#9A3412'
        : biome === 'sakura'
          ? '#C084FC'
          : biome === 'finale'
            ? '#6D28D9'
            : '#64748B';
    const peakColor = biome === 'autumn' ? '#FDBA74' : '#F8FAFC';
    const peaks = [
      [40, 152, 85],
      [120, 166, 70],
      [245, 164, 72],
      [325, 148, 86],
    ];
    for (const [px, py, hw] of peaks) {
      ctx.fillStyle = mColor;
      ctx.beginPath();
      ctx.moveTo(px - hw, HORIZON_Y);
      ctx.lineTo(px, py);
      ctx.lineTo(px + hw, HORIZON_Y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = peakColor;
      ctx.beginPath();
      ctx.moveTo(px - hw * 0.28, lerp(py, HORIZON_Y, 0.28));
      ctx.lineTo(px, py);
      ctx.lineTo(px + hw * 0.28, lerp(py, HORIZON_Y, 0.28));
      ctx.closePath();
      ctx.fill();
    }
  }

  // Ground plane
  const groundColor =
    biome === 'meadow'
      ? '#4ADE80'
      : biome === 'aurora'
        ? '#1E293B'
        : biome === 'heaven'
          ? '#FEF3C7'
          : biome === 'sakura'
            ? '#E9D5FF'
            : biome === 'autumn'
              ? '#EA580C'
              : biome === 'synthwave'
                ? '#1E103C'
                : '#3B0764';
  const groundFar =
    biome === 'meadow'
      ? '#86EFAC'
      : biome === 'aurora'
        ? '#312E81'
        : biome === 'heaven'
          ? '#FFFBEB'
          : biome === 'sakura'
            ? '#FCE7F3'
            : biome === 'autumn'
              ? '#FDBA74'
              : biome === 'synthwave'
                ? '#4C1D95'
                : '#7E22CE';

  const gg = ctx.createLinearGradient(0, HORIZON_Y, 0, CANVAS_H);
  gg.addColorStop(0, groundFar);
  gg.addColorStop(1, groundColor);
  ctx.fillStyle = gg;
  ctx.fillRect(0, HORIZON_Y, CANVAS_W, CANVAS_H - HORIZON_Y);

  // Sparkling winding river on the right side (meadow, aurora, autumn)
  if (biome === 'meadow' || biome === 'aurora' || biome === 'autumn') {
    ctx.fillStyle = biome === 'aurora' ? '#38BDF8' : biome === 'autumn' ? '#0EA5E9' : '#3B82F6';
    ctx.beginPath();
    ctx.moveTo(CANVAS_W / 2 + 22, HORIZON_Y);
    ctx.lineTo(CANVAS_W / 2 + 38, HORIZON_Y);
    ctx.lineTo(CANVAS_W, CANVAS_H - 95);
    ctx.lineTo(CANVAS_W - 88, CANVAS_H - 95);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 10; i++) {
      const d = ((i / 10) + t * 0.45) % 1;
      const ry = projectY(d);
      const rx = CANVAS_W / 2 + 28 + d * 125;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(Math.round(rx), Math.round(ry), Math.round(4 + d * 14), 2);
    }
  }

  // Synthwave grid lines on ground
  if (biome === 'synthwave') {
    ctx.strokeStyle = 'rgba(236,72,153,0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      const d = Math.pow(((i / 10) + t * 0.7) % 1, 1.7);
      const gy = projectY(d);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(CANVAS_W, gy);
      ctx.stroke();
    }
  }

  // Perspective runway road
  ctx.fillStyle =
    biome === 'aurora'
      ? '#475569'
      : biome === 'heaven'
        ? '#D6B89C'
        : biome === 'sakura'
          ? '#A78BFA'
          : biome === 'synthwave'
            ? '#312E81'
            : '#B08968';
  ctx.beginPath();
  ctx.moveTo(CANVAS_W / 2 - 20, HORIZON_Y);
  ctx.lineTo(CANVAS_W / 2 + 20, HORIZON_Y);
  ctx.lineTo(CANVAS_W / 2 + 150, CANVAS_H);
  ctx.lineTo(CANVAS_W / 2 - 150, CANVAS_H);
  ctx.closePath();
  ctx.fill();

  // Moving wooden-stone plank stripes on road
  const plankCount = 14;
  for (let i = 0; i < plankCount; i++) {
    const raw = (i / plankCount + t * 1.15) % 1;
    const d = Math.pow(raw, 1.75);
    const py = HORIZON_Y + d * (CANVAS_H - HORIZON_Y);
    const hw = 20 + d * 130;
    ctx.fillStyle = biome === 'synthwave' ? 'rgba(56,189,248,0.35)' : 'rgba(60,38,24,0.22)';
    ctx.fillRect(Math.round(CANVAS_W / 2 - hw), Math.round(py), Math.round(hw * 2), Math.max(1, Math.round(1 + d * 3)));
  }

  // Center lane divider line
  ctx.strokeStyle = biome === 'synthwave' ? '#F472B6' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(CANVAS_W / 2, HORIZON_Y);
  ctx.lineTo(CANVAS_W / 2, CANVAS_H);
  ctx.stroke();

  // Side lane outer rails
  ctx.strokeStyle = 'rgba(244,114,182,0.55)';
  ctx.beginPath();
  ctx.moveTo(CANVAS_W / 2 - 20, HORIZON_Y);
  ctx.lineTo(CANVAS_W / 2 - 150, CANVAS_H);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(56,189,248,0.55)';
  ctx.beginPath();
  ctx.moveTo(CANVAS_W / 2 + 20, HORIZON_Y);
  ctx.lineTo(CANVAS_W / 2 + 150, CANVAS_H);
  ctx.stroke();

  // Scrolling biome props along both sides
  const propCount = 6;
  for (let i = 0; i < propCount; i++) {
    const raw = (i / propCount + t * 0.52) % 1;
    const d = Math.pow(raw, 1.8);
    const py = HORIZON_Y + d * (CANVAS_H - HORIZON_Y - 70);
    const scale = 0.5 + d * 1.45;
    const leftX = CANVAS_W / 2 - (38 + d * 145);
    const rightX = CANVAS_W / 2 + (38 + d * 145);

    if (biome === 'heaven') {
      // Marble columns
      for (const cx of [leftX, rightX]) {
        const w = Math.round(10 * scale);
        const h = Math.round(42 * scale);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(Math.round(cx - w / 2), Math.round(py - h), w, h);
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(Math.round(cx - w / 2 - 3 * scale), Math.round(py - h), Math.round(w + 6 * scale), Math.round(5 * scale));
      }
      // Floating clouds
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(leftX - 18 * scale), Math.round(py - 8 * scale), Math.round(34 * scale), Math.round(10 * scale));
      ctx.fillRect(Math.round(rightX - 16 * scale), Math.round(py - 8 * scale), Math.round(34 * scale), Math.round(10 * scale));
    } else if (biome === 'synthwave') {
      // Neon speakers & cassettes
      for (const [sideIdx, sx] of [[0, leftX], [1, rightX]] as const) {
        const w = Math.round(18 * scale);
        const h = Math.round(28 * scale);
        ctx.fillStyle = '#18181B';
        ctx.fillRect(Math.round(sx - w / 2), Math.round(py - h), w, h);
        ctx.fillStyle = sideIdx === 0 ? '#F472B6' : '#38BDF8';
        ctx.beginPath();
        ctx.arc(sx, py - h * 0.35, Math.max(2, (4.5 + beatPulse * 1.4) * scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#A855F7';
        ctx.beginPath();
        ctx.arc(sx, py - h * 0.72, Math.max(1.5, 3 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      drawPixelTree(ctx, leftX, py, scale, biome);
      if (i % 2 === 0 || biome === 'sakura' || biome === 'finale') {
        drawPixelTree(ctx, rightX, py, scale, biome);
      }
    }
  }

  // Hot air balloons in Sakura biome
  if (biome === 'sakura') {
    const balloons: [number, number, string][] = [
      [56, 130 + Math.sin(t * 1.5) * 6, '#2DD4BF'],
      [304, 152 + Math.cos(t * 1.3) * 7, '#FB7185'],
    ];
    for (const [bx, by, col] of balloons) {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(bx - 16), Math.round(by - 20), 32, 26);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(bx - 6), Math.round(by - 20), 12, 26);
      ctx.fillStyle = '#78350F';
      ctx.fillRect(Math.round(bx - 6), Math.round(by + 12), 12, 8);
    }
  }

  // Drifting golden/white feathers in Heaven biome
  if (biome === 'heaven') {
    for (let i = 0; i < 12; i++) {
      const fx = (i * 47 + Math.sin(t * 1.2 + i) * 28 + CANVAS_W) % CANVAS_W;
      const fy = (i * 67 + t * 52) % CANVAS_H;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(fx), Math.round(fy), 8, 3);
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(Math.round(fx + 6), Math.round(fy + 1), 3, 2);
    }
  }

  // Expanding concentric beat rings in Sakura, Synthwave & Finale
  if (biome === 'sakura' || biome === 'synthwave' || biome === 'finale') {
    for (let i = 0; i < 3; i++) {
      const ringProgress = ((t * 0.9 + i / 3) % 1);
      const radius = 16 + ringProgress * 155;
      ctx.strokeStyle =
        biome === 'synthwave'
          ? `rgba(250,204,21,${(1 - ringProgress) * 0.75})`
          : `rgba(244,114,182,${(1 - ringProgress) * 0.6})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(CANVAS_W / 2, HORIZON_Y - 12, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Glowing Sakura Finale Tree (last 5 seconds!)
  if (biome === 'finale' && t >= 50.0) {
    const grow = Math.min(1, (t - 50.0) / 6.0);
    const scale = 0.7 + grow * 2.2;
    const tx = CANVAS_W / 2;
    const ty = HORIZON_Y + 26 * grow;
    const glowG = ctx.createRadialGradient(tx, ty - 28 * scale, 4, tx, ty - 28 * scale, 65 * scale);
    glowG.addColorStop(0, 'rgba(255,255,255,0.9)');
    glowG.addColorStop(0.45, 'rgba(251,207,232,0.55)');
    glowG.addColorStop(1, 'rgba(251,207,232,0)');
    ctx.fillStyle = glowG;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#4C1D95';
    ctx.fillRect(Math.round(tx - 5 * scale), Math.round(ty - 24 * scale), Math.round(10 * scale), Math.round(24 * scale));
    ctx.fillStyle = '#F9A8D4';
    ctx.fillRect(Math.round(tx - 24 * scale), Math.round(ty - 48 * scale), Math.round(48 * scale), Math.round(26 * scale));
    ctx.fillStyle = '#FFF1F2';
    ctx.fillRect(Math.round(tx - 16 * scale), Math.round(ty - 56 * scale), Math.round(32 * scale), Math.round(16 * scale));
  }
}

function mixColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return `rgb(${r},${g},${bl})`;
}

/**
 * Progressive Golden Hour environment:
 * - 0s..10.45s: Dim sepia-violet twilight piano room gently warming with glitter dust
 * - 10.45s..15.5s: Amber & rose sunrise pouring down as tension rises
 * - 15.5s..16.095s: Breathless suspense dip right before the vocal scream
 * - 16.095s+: SHINE supernova bloom, rotating golden god rays, shockwaves, golden bokeh & curving sunset highway
 */
function drawGoldenHourScene(
  ctx: CanvasRenderingContext2D,
  track: RhythmTrackDefinition,
  t: number,
  beatPulse: number,
) {
  const shineAt = track.shineAtSec ?? 16.095;
  const preWake = Math.max(0, Math.min(1, t / shineAt));
  const afterShine = t >= shineAt;
  const shineElapsed = afterShine ? t - shineAt : -1;
  const goldenHourBoost = t >= 19.75 ? Math.min(1, (t - 19.75) / 2.2) : 0;

  // Color ramp from dim intimate twilight -> warm honey rose -> liquid golden sunset
  const topSky = afterShine
    ? mixColor([180, 92, 42], [116, 48, 86], goldenHourBoost)
    : mixColor([22, 18, 38], [134, 62, 68], Math.pow(preWake, 1.35));
  const midSky = afterShine
    ? mixColor([251, 178, 72], [244, 114, 78], goldenHourBoost)
    : mixColor([52, 38, 62], [218, 128, 78], Math.pow(preWake, 1.15));
  const horSky = afterShine
    ? mixColor([255, 244, 184], [254, 210, 118], goldenHourBoost)
    : mixColor([108, 76, 68], [253, 218, 146], Math.pow(preWake, 1.05));

  const skyG = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 34);
  skyG.addColorStop(0, topSky);
  skyG.addColorStop(0.55, midSky);
  skyG.addColorStop(1, horSky);
  ctx.fillStyle = skyG;
  ctx.fillRect(0, 0, CANVAS_W, HORIZON_Y + 40);

  // Horizon sun tracks the curving road vanishing point so steering feels alive
  const horCurve = getHighwayCurveOffset(track, 0, t);
  const sunX = CANVAS_W / 2 + horCurve * 0.48;
  const sunRise = afterShine ? 1 : Math.pow(preWake, 1.5) * 0.72;
  const sunY = HORIZON_Y + 26 - sunRise * 44;
  const sunR = (afterShine ? 42 + goldenHourBoost * 10 : 18 + preWake * 20) + beatPulse * 10;

  // Rotating golden god rays (soft before SHINE, radiant blazing burst after SHINE!)
  const rayAlpha = afterShine
    ? Math.min(0.42, 0.24 + beatPulse * 0.16)
    : Math.max(0, (preWake - 0.35) * 0.25);
  if (rayAlpha > 0.01) {
    ctx.save();
    ctx.translate(sunX, sunY);
    const rayCount = afterShine ? 12 : 8;
    const rotSpeed = afterShine ? 0.22 : 0.08;
    ctx.rotate(t * rotSpeed);
    for (let i = 0; i < rayCount; i++) {
      ctx.rotate((Math.PI * 2) / rayCount);
      ctx.fillStyle = `rgba(255,244,186,${rayAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-14 - (afterShine ? 8 : 0), -420);
      ctx.lineTo(14 + (afterShine ? 8 : 0), -420);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Radiant sun halo & core
  const haloR = sunR * (afterShine ? 3.8 : 2.5);
  const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.25, sunX, sunY, haloR);
  halo.addColorStop(0, afterShine ? 'rgba(255,255,235,0.96)' : 'rgba(255,238,186,0.72)');
  halo.addColorStop(0.32, afterShine ? 'rgba(253,200,72,0.58)' : 'rgba(245,168,94,0.28)');
  halo.addColorStop(1, 'rgba(245,158,11,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.fillStyle = afterShine ? '#FFFBEB' : mixColor([214, 172, 134], [254, 240, 170], preWake);
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Warm silhouetted rolling hills behind the highway (shift softly against the curve)
  const hillDark = afterShine
    ? mixColor([112, 46, 28], [64, 24, 34], goldenHourBoost)
    : mixColor([24, 16, 30], [72, 36, 34], preWake);
  const hillRim = afterShine
    ? mixColor([252, 186, 86], [245, 138, 72], goldenHourBoost)
    : mixColor([56, 38, 52], [164, 96, 62], preWake);

  const hillShift = -horCurve * 0.25;
  ctx.fillStyle = hillRim;
  ctx.beginPath();
  ctx.moveTo(0, HORIZON_Y + 26);
  ctx.lineTo(0, HORIZON_Y - 12);
  ctx.lineTo(70 + hillShift, HORIZON_Y - 34);
  ctx.lineTo(155 + hillShift, HORIZON_Y - 16);
  ctx.lineTo(240 + hillShift, HORIZON_Y - 40);
  ctx.lineTo(315 + hillShift, HORIZON_Y - 14);
  ctx.lineTo(CANVAS_W, HORIZON_Y - 26);
  ctx.lineTo(CANVAS_W, HORIZON_Y + 26);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = hillDark;
  ctx.beginPath();
  ctx.moveTo(0, HORIZON_Y + 34);
  ctx.lineTo(0, HORIZON_Y - 4);
  ctx.lineTo(84 + hillShift * 1.15, HORIZON_Y - 22);
  ctx.lineTo(165 + hillShift * 1.15, HORIZON_Y - 6);
  ctx.lineTo(265 + hillShift * 1.15, HORIZON_Y - 26);
  ctx.lineTo(CANVAS_W, HORIZON_Y - 8);
  ctx.lineTo(CANVAS_W, HORIZON_Y + 34);
  ctx.closePath();
  ctx.fill();

  // Ground plane transitioning warmly with the song
  const groundG = ctx.createLinearGradient(0, HORIZON_Y, 0, CANVAS_H);
  if (afterShine) {
    groundG.addColorStop(0, mixColor([138, 64, 34], [96, 38, 42], goldenHourBoost));
    groundG.addColorStop(1, '#261014');
  } else {
    groundG.addColorStop(0, mixColor([26, 20, 32], [86, 46, 42], preWake));
    groundG.addColorStop(1, mixColor([12, 10, 18], [32, 18, 22], preWake));
  }
  ctx.fillStyle = groundG;
  ctx.fillRect(0, HORIZON_Y, CANVAS_W, CANVAS_H - HORIZON_Y);

  // Winding S-curve perspective highway drawn in crisp stacked strips
  const strips = 96;
  for (let i = 0; i < strips; i++) {
    const d0 = i / strips;
    const d1 = (i + 1) / strips;
    const y0 = projectY(d0 * 1.32);
    const y1 = projectY(d1 * 1.32);
    if (y0 > CANVAS_H) break;

    const c0 = getHighwayCurveOffset(track, d0 * 1.32, t);
    const c1 = getHighwayCurveOffset(track, d1 * 1.32, t);

    const lx0 = laneCenterX('left', d0 * 1.32, c0) - laneHalfWidth(d0 * 1.32) - 4;
    const rx0 = laneCenterX('right', d0 * 1.32, c0) + laneHalfWidth(d0 * 1.32) + 4;
    const lx1 = laneCenterX('left', d1 * 1.32, c1) - laneHalfWidth(d1 * 1.32) - 4;
    const rx1 = laneCenterX('right', d1 * 1.32, c1) + laneHalfWidth(d1 * 1.32) + 4;

    const stripeAlt = Math.floor(d0 * 18 + t * (afterShine ? 8.5 : 5.2)) % 2 === 0;
    const roadFill = afterShine
      ? stripeAlt
        ? 'rgba(54,28,18,0.88)'
        : 'rgba(72,38,20,0.88)'
      : stripeAlt
        ? 'rgba(20,16,30,0.88)'
        : 'rgba(28,22,40,0.88)';

    ctx.fillStyle = roadFill;
    ctx.beginPath();
    ctx.moveTo(lx0, y0);
    ctx.lineTo(rx0, y0);
    ctx.lineTo(rx1, y1 + 1);
    ctx.lineTo(lx1, y1 + 1);
    ctx.closePath();
    ctx.fill();

    // Glowing golden guardrails (dim bronze early, blazing liquid gold after SHINE!)
    const railColor = afterShine
      ? stripeAlt
        ? '#FEF08A'
        : '#F59E0B'
      : stripeAlt
        ? mixColor([110, 88, 122], [238, 178, 92], preWake)
        : mixColor([68, 52, 82], [178, 114, 58], preWake);
    const railW = Math.max(2, Math.round(3 + d0 * 4));
    ctx.fillStyle = railColor;
    ctx.fillRect(Math.round(lx0 - railW), Math.round(y0), railW, Math.ceil(y1 - y0 + 1));
    ctx.fillRect(Math.round(rx0), Math.round(y0), railW, Math.ceil(y1 - y0 + 1));

    // Subtle center divider line bending with the road
    const mid0 = (lx0 + rx0) / 2;
    if (stripeAlt) {
      ctx.fillStyle = afterShine ? 'rgba(254,240,138,0.52)' : `rgba(253,224,132,${(0.16 + preWake * 0.25).toFixed(3)})`;
      ctx.fillRect(Math.round(mid0 - 1), Math.round(y0), 2, Math.ceil(y1 - y0 + 1));
    }
  }

  // Drifting golden glitter specks & warm bokeh orbs (more intense as song rises & explodes at SHINE!)
  const glitterCount = afterShine ? 36 : Math.round(10 + preWake * 16);
  for (let i = 0; i < glitterCount; i++) {
    const seed = i * 97.3;
    const gx = (seed * 3.1 + Math.sin(t * (0.65 + (i % 5) * 0.14) + i) * 38 + CANVAS_W * 4) % CANVAS_W;
    const speed = afterShine ? 55 + (i % 6) * 22 : 18 + (i % 4) * 10;
    const gy = (CANVAS_H + 30 - ((t * speed + seed * 5.7) % (CANVAS_H + 50)));
    const sparkle = 0.45 + 0.55 * Math.sin(t * 4.5 + i * 1.9);
    if (afterShine && i % 4 === 0) {
      // Soft glowing lens bokeh circle (inspired by the Golden Hour music video!)
      const r = 7 + (i % 4) * 5;
      ctx.fillStyle = `rgba(254,226,138,${(0.12 + sparkle * 0.16).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const sz = afterShine && i % 3 === 0 ? 4 : 2;
      ctx.fillStyle = afterShine
        ? `rgba(255,248,196,${(0.55 + sparkle * 0.45).toFixed(3)})`
        : `rgba(253,218,136,${((0.18 + preWake * 0.42) * sparkle).toFixed(3)})`;
      ctx.fillRect(Math.round(gx), Math.round(gy), sz, sz);
    }
  }

  // Dramatic silence suspense vignette right before SHINE (15.45s -> 16.095s)
  if (t >= 15.4 && t < shineAt) {
    const dip = Math.sin(((t - 15.4) / (shineAt - 15.4)) * Math.PI);
    ctx.fillStyle = `rgba(12,6,18,${(dip * 0.48).toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  // === SIGNATURE SHINE EXPLOSION FX (16.095s+) ===
  if (afterShine) {
    // 4 expanding concentric golden shockwave rings radiating from the horizon sun
    for (let i = 0; i < 4; i++) {
      const ringProg = ((shineElapsed * 1.15 + i / 4) % 1);
      const radius = 14 + ringProg * 210;
      const alpha = (1 - ringProg) * (shineElapsed < 3.2 ? 0.85 : 0.42);
      ctx.strokeStyle = `rgba(255,244,158,${alpha.toFixed(3)})`;
      ctx.lineWidth = shineElapsed < 3.2 ? 4 : 2;
      ctx.beginPath();
      ctx.arc(sunX, sunY, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Blinding white-gold supernova bloom flash right on SHINE (0.95s smooth decay)
    if (shineElapsed >= 0 && shineElapsed < 1.1) {
      const flash = Math.pow(1 - shineElapsed / 1.1, 2.2);
      ctx.fillStyle = `rgba(255,248,200,${(flash * 0.82).toFixed(3)})`;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    // Luminous pixel "SHINE" title callout rising near the sun during 16.095..18.9s
    if (shineElapsed >= 0 && shineElapsed < 2.8) {
      const pop = Math.min(1, shineElapsed / 0.18);
      const fade = shineElapsed > 1.9 ? Math.max(0, 1 - (shineElapsed - 1.9) / 0.9) : 1;
      const scale = 0.85 + pop * 0.25 + beatPulse * 0.08;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(sunX, 168 - shineElapsed * 6);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = 'rgba(120,53,15,0.85)';
      ctx.fillText('SHINE', 2, 2);
      ctx.fillStyle = '#FFFBEB';
      ctx.fillText('SHINE', 0, 0);
      ctx.restore();
    }
  }
}

/**
 * Track 3 ('NEBLINA') stage renderer:
 * - 0s..18.484s: Dark obsidian urban night, gold hallway light shafts & crimson-violet tension mist
 * - 18.484s+ ("Lo sé, lo supe desde el inicio"): Club spotlight lasers, live EQ skyline,
 *   rotating neon cyber-prism, shockwave rings & electrified curving dembow highway
 * - 26.95s+ ("Me diste alas..."): Neon cyber-wings fanning from the horizon
 */
function drawNoirVicioScene(
  ctx: CanvasRenderingContext2D,
  track: RhythmTrackDefinition,
  t: number,
  beatPulse: number,
) {
  const dropAt = track.dropAtSec ?? 18.484;
  const afterDrop = t >= dropAt;
  const dropElapsed = afterDrop ? t - dropAt : -1;
  const climaxBoost = t >= 26.95 ? Math.min(1, (t - 26.95) / 1.8) : 0;
  const preTension = afterDrop ? 1 : Math.max(0, Math.min(1, t / dropAt));

  // Deep obsidian -> crimson-violet nightclub sky
  const skyG = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 28);
  if (afterDrop) {
    skyG.addColorStop(0, mixColor([12, 8, 22], [28, 8, 34], climaxBoost));
    skyG.addColorStop(0.55, mixColor([48, 12, 42], [74, 14, 52], climaxBoost));
    skyG.addColorStop(1, mixColor([118, 24, 58], [148, 28, 76], climaxBoost));
  } else {
    skyG.addColorStop(0, '#06060A');
    skyG.addColorStop(0.6, mixColor([16, 12, 18], [34, 12, 24], preTension));
    skyG.addColorStop(1, mixColor([36, 24, 16], [66, 20, 32], preTension));
  }
  ctx.fillStyle = skyG;
  ctx.fillRect(0, 0, CANVAS_W, HORIZON_Y + 32);

  // Subtle dark amber architectural light pillars (echoing the clip's gold hallway backdrop)
  const horCurve = getHighwayCurveOffset(track, 0, t);
  const centerX = CANVAS_W / 2 + horCurve * 0.45;
  const pillarPositions = [28, 72, 288, 332];
  for (let i = 0; i < pillarPositions.length; i++) {
    const px = pillarPositions[i] - horCurve * 0.14;
    const flicker = 0.72 + 0.28 * Math.sin(t * 2.7 + i * 1.6);
    const alpha = afterDrop
      ? (0.12 + beatPulse * 0.14) * flicker
      : (0.08 + preTension * 0.08) * flicker;
    const pg = ctx.createLinearGradient(px - 10, 0, px + 10, 0);
    pg.addColorStop(0, 'rgba(0,0,0,0)');
    pg.addColorStop(0.5, afterDrop ? `rgba(251,113,133,${alpha.toFixed(3)})` : `rgba(245,180,66,${alpha.toFixed(3)})`);
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pg;
    ctx.fillRect(Math.round(px - 12), 0, 24, HORIZON_Y + 8);
  }

  // After drop ("Lo sé, lo supe desde el inicio"): volumetric club spotlight lasers!
  if (afterDrop) {
    const beamCount = 4;
    for (let i = 0; i < beamCount; i++) {
      const originX = (i + 0.5) * (CANVAS_W / beamCount);
      const sweep = Math.sin(t * 2.4 + i * 1.35) * 95;
      const beamAlpha = (0.14 + beatPulse * 0.18).toFixed(3);
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(244,63,94,${beamAlpha})`
          : i % 3 === 1
            ? `rgba(34,211,238,${beamAlpha})`
            : `rgba(250,204,21,${beamAlpha})`;
      ctx.beginPath();
      ctx.moveTo(originX - 6, 0);
      ctx.lineTo(originX + 6, 0);
      ctx.lineTo(centerX + sweep + 44, HORIZON_Y + 8);
      ctx.lineTo(centerX + sweep - 44, HORIZON_Y + 8);
      ctx.closePath();
      ctx.fill();
    }
  } else if (t >= 16.0) {
    // Tightening tension spotlights right before the drop
    const closeProg = Math.min(1, (t - 16.0) / (dropAt - 16.0));
    const spread = (1 - closeProg) * 140;
    for (const dir of [-1, 1]) {
      ctx.fillStyle = `rgba(244,63,94,${(0.1 + closeProg * 0.18).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(CANVAS_W / 2 + dir * 130, 0);
      ctx.lineTo(CANVAS_W / 2 + dir * 145, 0);
      ctx.lineTo(centerX + dir * spread + 20, HORIZON_Y + 6);
      ctx.lineTo(centerX + dir * spread - 20, HORIZON_Y + 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Horizon cyber-wings during climax ("Me diste alas para volar en tu precipicio")
  if (climaxBoost > 0.05) {
    ctx.save();
    ctx.globalAlpha = climaxBoost * (0.45 + beatPulse * 0.3);
    const flap = Math.sin(t * 7.5) * 8;
    for (const dir of [-1, 1]) {
      for (let f = 0; f < 4; f++) {
        ctx.fillStyle = f % 2 === 0 ? '#22D3EE' : '#FB7185';
        ctx.beginPath();
        ctx.moveTo(centerX + dir * 16, HORIZON_Y - 10);
        ctx.lineTo(centerX + dir * (78 + f * 24), HORIZON_Y - 46 - f * 10 + flap);
        ctx.lineTo(centerX + dir * (58 + f * 22), HORIZON_Y - 22 - f * 6 + flap);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Horizon rotating cyber-diamond / pulse halo
  const coreR = (afterDrop ? 30 + beatPulse * 14 : 14 + preTension * 10 + beatPulse * 5);
  const coreGlow = ctx.createRadialGradient(centerX, HORIZON_Y - 10, 2, centerX, HORIZON_Y - 10, coreR * 3.1);
  coreGlow.addColorStop(0, afterDrop ? 'rgba(255,244,196,0.92)' : 'rgba(251,146,60,0.45)');
  coreGlow.addColorStop(0.35, afterDrop ? 'rgba(244,63,94,0.48)' : 'rgba(190,18,60,0.20)');
  coreGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = coreGlow;
  ctx.fillRect(0, HORIZON_Y - 110, CANVAS_W, 180);

  if (afterDrop) {
    ctx.save();
    ctx.translate(centerX, HORIZON_Y - 10);
    ctx.rotate(t * 1.4);
    const dSize = 16 + beatPulse * 9;
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2;
    ctx.strokeRect(-dSize, -dSize, dSize * 2, dSize * 2);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#22D3EE';
    ctx.strokeRect(-dSize * 0.85, -dSize * 0.85, dSize * 1.7, dSize * 1.7);
    ctx.restore();
  }

  // Dark urban skyline + live audio equalizer silhouettes
  const eqCount = 24;
  const eqW = CANVAS_W / eqCount;
  for (let i = 0; i < eqCount; i++) {
    const distFromCenter = Math.abs(i - (eqCount - 1) / 2) / (eqCount / 2);
    const eqAmp = afterDrop
      ? (14 + Math.abs(Math.sin(t * 8.5 + i * 0.72)) * 34 + beatPulse * 20) * (0.45 + distFromCenter * 0.65)
      : (6 + Math.abs(Math.sin(t * 3.1 + i * 0.6)) * 14) * (0.4 + distFromCenter * 0.6);
    ctx.fillStyle = afterDrop
      ? i % 3 === 0
        ? 'rgba(244,63,94,0.52)'
        : i % 3 === 1
          ? 'rgba(34,211,238,0.45)'
          : 'rgba(250,204,21,0.42)'
      : 'rgba(245,158,11,0.22)';
    ctx.fillRect(Math.round(i * eqW), Math.round(HORIZON_Y - eqAmp), Math.ceil(eqW - 2), Math.round(eqAmp));
  }

  const towers = [
    [0, 178, 28],
    [26, 152, 26],
    [50, 190, 24],
    [286, 186, 26],
    [310, 148, 28],
    [336, 172, 24],
  ];
  for (const [bx, by, bw] of towers) {
    const shiftX = Math.round(bx - horCurve * 0.18);
    ctx.fillStyle = '#090910';
    ctx.fillRect(shiftX, by, bw, HORIZON_Y - by + 4);
    ctx.fillStyle = afterDrop ? '#FB7185' : '#D97706';
    for (let wy = by + 7; wy < HORIZON_Y - 8; wy += 9) {
      for (let wx = shiftX + 4; wx < shiftX + bw - 5; wx += 7) {
        if ((wx + wy + Math.floor(t * (afterDrop ? 4 : 1))) % 4 === 0) {
          ctx.fillRect(wx, wy, 3, 4);
        }
      }
    }
  }

  // Ground plane
  const groundG = ctx.createLinearGradient(0, HORIZON_Y, 0, CANVAS_H);
  if (afterDrop) {
    groundG.addColorStop(0, mixColor([58, 12, 40], [74, 14, 52], climaxBoost));
    groundG.addColorStop(1, '#09060E');
  } else {
    groundG.addColorStop(0, '#140E18');
    groundG.addColorStop(1, '#060509');
  }
  ctx.fillStyle = groundG;
  ctx.fillRect(0, HORIZON_Y, CANVAS_W, CANVAS_H - HORIZON_Y);

  // Subtle dark-club horizon grid lines outside road
  ctx.strokeStyle = afterDrop ? 'rgba(244,63,94,0.34)' : 'rgba(245,158,11,0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const d = Math.pow(((i / 8) + t * (afterDrop ? 0.78 : 0.35)) % 1, 1.75);
    const gy = projectY(d * 1.32);
    if (gy <= CANVAS_H) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(CANVAS_W, gy);
      ctx.stroke();
    }
  }

  // Curving neon highway road strips
  const strips = 96;
  for (let i = 0; i < strips; i++) {
    const d0 = i / strips;
    const d1 = (i + 1) / strips;
    const y0 = projectY(d0 * 1.32);
    const y1 = projectY(d1 * 1.32);
    if (y0 > CANVAS_H) break;

    const c0 = getHighwayCurveOffset(track, d0 * 1.32, t);
    const c1 = getHighwayCurveOffset(track, d1 * 1.32, t);
    const lx0 = laneCenterX('left', d0 * 1.32, c0) - laneHalfWidth(d0 * 1.32) - 4;
    const rx0 = laneCenterX('right', d0 * 1.32, c0) + laneHalfWidth(d0 * 1.32) + 4;
    const lx1 = laneCenterX('left', d1 * 1.32, c1) - laneHalfWidth(d1 * 1.32) - 4;
    const rx1 = laneCenterX('right', d1 * 1.32, c1) + laneHalfWidth(d1 * 1.32) + 4;

    const stripeAlt = Math.floor(d0 * 18 + t * (afterDrop ? 9.5 : 4.8)) % 2 === 0;
    ctx.fillStyle = afterDrop
      ? stripeAlt
        ? 'rgba(18,12,28,0.92)'
        : 'rgba(30,14,42,0.92)'
      : stripeAlt
        ? 'rgba(14,12,18,0.92)'
        : 'rgba(20,16,24,0.92)';

    ctx.beginPath();
    ctx.moveTo(lx0, y0);
    ctx.lineTo(rx0, y0);
    ctx.lineTo(rx1, y1 + 1);
    ctx.lineTo(lx1, y1 + 1);
    ctx.closePath();
    ctx.fill();

    const railW = Math.max(2, Math.round(3 + d0 * 4));
    ctx.fillStyle = afterDrop
      ? stripeAlt
        ? '#FB7185'
        : '#FACC15'
      : stripeAlt
        ? '#D97706'
        : '#52525B';
    ctx.fillRect(Math.round(lx0 - railW), Math.round(y0), railW, Math.ceil(y1 - y0 + 1));

    ctx.fillStyle = afterDrop
      ? stripeAlt
        ? '#22D3EE'
        : '#F43F5E'
      : stripeAlt
        ? '#EAB308'
        : '#52525B';
    ctx.fillRect(Math.round(rx0), Math.round(y0), railW, Math.ceil(y1 - y0 + 1));

    if (stripeAlt) {
      const mid0 = (lx0 + rx0) / 2;
      ctx.fillStyle = afterDrop ? 'rgba(34,211,238,0.52)' : 'rgba(250,204,21,0.22)';
      ctx.fillRect(Math.round(mid0 - 1), Math.round(y0), 2, Math.ceil(y1 - y0 + 1));
    }
  }

  // Rising club embers & laser sparks
  const sparkCount = afterDrop ? 34 : Math.round(10 + preTension * 12);
  for (let i = 0; i < sparkCount; i++) {
    const seed = i * 83.7;
    const gx = (seed * 3.7 + Math.sin(t * (1.2 + (i % 4) * 0.2) + i) * 32 + CANVAS_W * 3) % CANVAS_W;
    const spd = afterDrop ? 75 + (i % 5) * 26 : 24 + (i % 4) * 12;
    const gy = CANVAS_H + 20 - ((t * spd + seed * 6.3) % (CANVAS_H + 40));
    const col = afterDrop
      ? i % 3 === 0
        ? 'rgba(251,113,133,0.85)'
        : i % 3 === 1
          ? 'rgba(34,211,238,0.85)'
          : 'rgba(250,204,21,0.9)'
      : 'rgba(245,158,11,0.45)';
    ctx.fillStyle = col;
    const sz = afterDrop && i % 4 === 0 ? 4 : 2;
    ctx.fillRect(Math.round(gx), Math.round(gy), sz, sz);
  }

  // Pre-drop breath vignette (17.7s..18.505s)
  if (t >= 17.6 && t < dropAt) {
    const dip = Math.sin(((t - 17.6) / (dropAt - 17.6)) * Math.PI);
    ctx.fillStyle = `rgba(0,0,0,${(dip * 0.5).toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  // === BEAT DROP EXPLOSION FX AT "LO SÉ, LO SUPE DESDE EL INICIO" (18.505s+) ===
  if (afterDrop) {
    // Concentric neon shockwaves radiating from the horizon
    for (let i = 0; i < 4; i++) {
      const prog = ((dropElapsed * 1.25 + i / 4) % 1);
      const radius = 12 + prog * 215;
      const alpha = (1 - prog) * (dropElapsed < 3.4 ? 0.85 : 0.38);
      ctx.strokeStyle =
        i % 2 === 0
          ? `rgba(251,113,133,${alpha.toFixed(3)})`
          : `rgba(34,211,238,${alpha.toFixed(3)})`;
      ctx.lineWidth = dropElapsed < 3.4 ? 3.5 : 2;
      ctx.beginPath();
      ctx.arc(centerX, HORIZON_Y - 10, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Sharp crimson-gold flash on exact drop downbeat
    if (dropElapsed >= 0 && dropElapsed < 0.85) {
      const flash = Math.pow(1 - dropElapsed / 0.85, 2.2);
      ctx.fillStyle = `rgba(254,226,226,${(flash * 0.72).toFixed(3)})`;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
  }
}

/**
 * Elastic snap-whip beat oscillator with real overshoot inertia:
 * Snaps HARD to +1 (RIGHT) -> BUM! -> -1 (LEFT) -> BUM! on every single beat,
 * with a punchy spring overshoot instead of gentle wind sine waves.
 */
function tropicalBeatWhip(beatFloat: number): number {
  const idx = Math.floor(beatFloat);
  const f = beatFloat - idx;
  const target = idx % 2 === 0 ? 1 : -1;
  const prev = -target;
  // Crisp fast overshoot: surges past 1.0 around f=0.18, rings back slightly with inertia
  const spring = 1 - Math.exp(-8.2 * f) * Math.cos(f * 14.2);
  return prev + (target - prev) * spring;
}

/**
 * Rich multi-layered tropical palm tree with ringed curved trunk, coconuts,
 * and 9 feathery fronds exhibiting delayed crown whip inertia.
 */
function drawTropicalPalm(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  height: number,
  leanDir: number,
  trunkWhip: number,
  crownWhip: number,
  silColor: string,
  rimColor: string,
  withCoconuts = true,
) {
  ctx.save();
  ctx.translate(baseX, baseY);

  const bendX = trunkWhip * height * 0.42;
  const tipX = leanDir * height * 0.24 + bendX;
  const tipY = -height * (0.98 - Math.min(0.16, Math.abs(trunkWhip) * 0.08));
  const ctrlX = leanDir * height * 0.06 + bendX * 0.38;
  const ctrlY = -height * 0.52;

  // Rim-lit sunset highlight edge along trunk
  ctx.beginPath();
  ctx.moveTo(leanDir * 2.5, 0);
  ctx.quadraticCurveTo(ctrlX + leanDir * 2.5, ctrlY, tipX + leanDir * 1.8, tipY);
  ctx.lineWidth = Math.max(4.5, height * 0.078);
  ctx.lineCap = 'round';
  ctx.strokeStyle = rimColor;
  ctx.stroke();

  // Solid dark curved trunk
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
  ctx.lineWidth = Math.max(4, height * 0.068);
  ctx.strokeStyle = silColor;
  ctx.stroke();

  // Ringed bark notches along trunk for crisp silhouette texture
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.38;
  for (let s = 1; s <= 6; s++) {
    const u = s / 7;
    const inv = 1 - u;
    const nx = inv * inv * 0 + 2 * inv * u * ctrlX + u * u * tipX;
    const ny = inv * inv * 0 + 2 * inv * u * ctrlY + u * u * tipY;
    const w = Math.max(2.5, height * 0.032);
    ctx.beginPath();
    ctx.moveTo(nx - w, ny);
    ctx.lineTo(nx + w, ny - 1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Crown rotates with delayed whip inertia (heavier snappy lag!)
  ctx.translate(tipX, tipY);
  ctx.rotate(crownWhip * 0.58);

  if (withCoconuts) {
    ctx.fillStyle = silColor;
    for (const [cx, cy] of [[-4, 5], [4, 5], [0, 8]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2.8, height * 0.032), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 9 full feathery palm fronds radiating & arching powerfully
  const frondAngles = [-2.75, -2.35, -1.92, -1.52, -1.08, -0.62, -0.18, 0.28, 0.72];
  const frondLen = height * 0.5;
  for (let i = 0; i < frondAngles.length; i++) {
    const a = frondAngles[i];
    const len = frondLen * (i % 3 === 0 ? 0.86 : i % 2 === 0 ? 1.08 : 0.96);
    const fx = Math.cos(a) * len;
    const fy = Math.sin(a) * len + len * 0.28;
    const mx = fx * 0.52;
    const my = Math.sin(a) * len * 0.68 - len * 0.16;

    // Main curved frond blade
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(mx, my, fx, fy);
    ctx.quadraticCurveTo(mx + (i < 4 ? -3 : 3), my + 8.5, 0, 2);
    ctx.closePath();
    ctx.fillStyle = silColor;
    ctx.fill();

    // Rim highlight spine catching the neon sunset
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(mx, my, fx, fy);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = rimColor;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Animated party dancer silhouette with head, torso, bouncing legs,
 * whip-waving arms, optional ponytail & glowing neon wristband glow!
 */
function drawDancingPerson(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  scale: number,
  whip: number,
  beatBounce: number,
  phase: number,
  style: number,
  bodyColor: string,
  neonColor: string,
  afterDrop: boolean,
) {
  ctx.save();
  const hop = afterDrop ? Math.abs(Math.sin(beatBounce + phase)) * 7.5 * scale : Math.abs(Math.sin(beatBounce * 0.5 + phase)) * 2 * scale;
  const lean = afterDrop ? whip * 0.22 * (style % 2 === 0 ? 1 : -1) : whip * 0.06;
  const hipX = x + (afterDrop ? whip * 4.5 * scale : 0);
  ctx.translate(hipX, footY - hop);
  ctx.rotate(lean);

  const legH = 14 * scale;
  const torsoH = 15 * scale;
  const headR = 4.6 * scale;
  const kneeSpread = 4.2 * scale + (afterDrop ? Math.abs(whip) * 2.5 * scale : 0);

  ctx.strokeStyle = bodyColor;
  ctx.fillStyle = bodyColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs (grooving bend)
  ctx.lineWidth = Math.max(2.2, 3.2 * scale);
  ctx.beginPath();
  ctx.moveTo(-2.2 * scale, -legH);
  ctx.lineTo(-kneeSpread, -legH * 0.45);
  ctx.lineTo(-3.2 * scale, 0);
  ctx.moveTo(2.2 * scale, -legH);
  ctx.lineTo(kneeSpread, -legH * 0.45);
  ctx.lineTo(3.2 * scale, 0);
  ctx.stroke();

  // Torso
  ctx.beginPath();
  ctx.roundRect(-4.8 * scale, -legH - torsoH, 9.6 * scale, torsoH + 2 * scale, 3 * scale);
  ctx.fill();

  // Head
  const headY = -legH - torsoH - headR - 1 * scale;
  ctx.beginPath();
  ctx.arc(0, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Dynamic ponytail / hair whip on every second dancer
  if (style % 2 === 1) {
    ctx.beginPath();
    ctx.moveTo(0, headY - 1 * scale);
    ctx.quadraticCurveTo(
      (-whip * 8 - 4) * scale,
      headY + 2 * scale,
      (-whip * 11 - 2) * scale,
      headY + 8 * scale,
    );
    ctx.lineWidth = Math.max(1.8, 2.4 * scale);
    ctx.stroke();
  }

  // Arms waving HIGH left <-> right with the beat!
  const shY = -legH - torsoH + 2.5 * scale;
  const armWave = afterDrop ? whip * 8 * scale : Math.sin(beatBounce + phase) * 3 * scale;
  const lHandX = (-9 + (style % 3 === 0 ? -1 : 1)) * scale + armWave;
  const lHandY = shY - (afterDrop ? 13 : 6) * scale + Math.sin(phase) * 3 * scale;
  const rHandX = (9 + (style % 3 === 1 ? 1 : -1)) * scale + armWave;
  const rHandY = shY - (afterDrop ? 13 : 6) * scale - Math.sin(phase) * 3 * scale;

  ctx.lineWidth = Math.max(2, 2.7 * scale);
  ctx.beginPath();
  ctx.moveTo(-4.4 * scale, shY);
  ctx.lineTo(lHandX, lHandY);
  ctx.moveTo(4.4 * scale, shY);
  ctx.lineTo(rHandX, rHandY);
  ctx.stroke();

  // Glowing neon wristbands / glowsticks waving in the air after drop!
  if (afterDrop) {
    ctx.fillStyle = neonColor;
    ctx.shadowColor = neonColor;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(lHandX, lHandY, Math.max(1.8, 2.2 * scale), 0, Math.PI * 2);
    ctx.arc(rHandX, rHandY, Math.max(1.8, 2.2 * scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Tiny cool glowing shades visor on foreground dancers
    if (scale >= 0.85) {
      ctx.fillRect(-headR * 0.68, headY - 1 * scale, headR * 1.36, Math.max(1.4, 2 * scale));
    }
  }

  ctx.restore();
}

/**
 * Festive firework burst exploding cleanly in the sunset sky on major drops & downbeats
 */
function drawFestivalFirework(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  progress: number,
  radius: number,
  colorA: string,
  colorB: string,
) {
  if (progress <= 0 || progress >= 1) return;
  const ease = 1 - Math.pow(1 - progress, 3);
  const fade = Math.pow(1 - progress, 1.5);
  const rays = 14;
  ctx.save();
  ctx.globalAlpha = fade * 0.92;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const r0 = radius * ease * 0.25;
    const r1 = radius * ease;
    ctx.strokeStyle = i % 2 === 0 ? colorA : colorB;
    ctx.lineWidth = Math.max(1, 2.8 * fade);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, Math.max(0.9, 2.1 * fade), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Track 4 ('COSMÉTICOS' — Myke Towers) festival beach club renderer:
 * - 14 layered tropical palms swaying HARD LEFT <-> RIGHT with snap-whip inertia
 * - Animated crowd of dancing people + DJ booth with pumping twin bass subwoofers
 * - Swaying festoon string lights, sunset fireworks, crisscrossing lasers,
 *   micro-tilt bass camera punch, neon highway chevrons & flying festival confetti
 */
function drawTropicalCosmeticosScene(
  ctx: CanvasRenderingContext2D,
  track: RhythmTrackDefinition,
  t: number,
  beatPulse: number,
) {
  const dropAt = track.dropAtSec ?? 10.184;
  const afterDrop = t >= dropAt;
  const dropElapsed = afterDrop ? t - dropAt : 0;
  const climaxBoost = t >= 30.85 ? Math.min(1, (t - 30.85) / 1.5) : 0;
  const beatSec = 60 / 89.9;
  const beatFloat = afterDrop ? dropElapsed / beatSec : 0;
  const beatIdx = Math.floor(beatFloat);
  const beatFrac = beatFloat - beatIdx;

  // HARD elastic whip alternating RIGHT (+1) -> LEFT (-1) on every beat!
  const trunkWhip = afterDrop
    ? tropicalBeatWhip(beatFloat) * (0.46 + climaxBoost * 0.1)
    : Math.sin(t * 1.1) * 0.08;
  // Heavy palm crowns lag ~0.14 beat behind trunk for juicy whip inertia!
  const crownWhip = afterDrop
    ? tropicalBeatWhip(beatFloat - 0.14) * (0.62 + climaxBoost * 0.14)
    : Math.sin(t * 1.1 - 0.4) * 0.1;
  const crowdWhip = afterDrop ? tropicalBeatWhip(beatFloat) : Math.sin(t * 1.2) * 0.18;

  // Subtle camera bass punch + dutch-angle micro-tilt strictly on the scenery (pads stay locked!)
  ctx.save();
  if (afterDrop) {
    const zoom = 1 + beatPulse * 0.028 + climaxBoost * 0.015;
    const tilt = crowdWhip * (0.018 + climaxBoost * 0.008);
    ctx.translate(CANVAS_W / 2, HORIZON_Y);
    ctx.rotate(tilt);
    ctx.scale(zoom, zoom);
    ctx.translate(-CANVAS_W / 2, -HORIZON_Y);
  }

  // 1. Over-the-top vibrant sunset sky gradient (deep violet -> electric magenta -> mango -> gold)
  const sky = ctx.createLinearGradient(0, -24, 0, HORIZON_Y + 12);
  sky.addColorStop(0, afterDrop ? '#14042E' : '#1B0E36');
  sky.addColorStop(0.28, afterDrop ? '#5E1159' : '#4C1B57');
  sky.addColorStop(0.56, afterDrop ? '#E12D6A' : '#B93E62');
  sky.addColorStop(0.8, '#FF7D45');
  sky.addColorStop(1, '#FFE066');
  ctx.fillStyle = sky;
  ctx.fillRect(-30, -30, CANVAS_W + 60, HORIZON_Y + 45);

  // Twinkling twilight stars
  for (let i = 0; i < 30; i++) {
    const sx = ((i * 73 + 19) % (CANVAS_W - 12)) + 6;
    const sy = 10 + ((i * 37) % 105);
    const tw = 0.2 + 0.8 * Math.abs(Math.sin(t * 2.8 + i * 1.3));
    ctx.fillStyle = `rgba(255,248,214,${(tw * (afterDrop ? 0.88 : 0.45)).toFixed(2)})`;
    ctx.fillRect(sx, sy, i % 4 === 0 ? 2.5 : 1.5, i % 4 === 0 ? 2.5 : 1.5);
  }

  const sunX = CANVAS_W / 2 + (afterDrop ? crowdWhip * 8 : 0);
  const sunY = HORIZON_Y - 14;

  // 2. Crisp concert laser beams crisscrossing & snapping HARD left/right on every beat
  if (afterDrop) {
    const laserColors = [
      'rgba(45,212,191,0.34)',
      'rgba(250,204,21,0.30)',
      'rgba(251,113,133,0.34)',
      'rgba(232,121,249,0.28)',
    ];
    for (let i = 0; i < 6; i++) {
      const originX = i < 3 ? -8 + i * 44 : CANVAS_W + 8 - (i - 3) * 44;
      const side = i < 3 ? 1 : -1;
      const angle =
        side * (0.42 + (i % 3) * 0.22) +
        crowdWhip * (0.34 + (i % 2) * 0.14) * (i % 2 === 0 ? 1 : -1);
      ctx.save();
      ctx.translate(originX, HORIZON_Y + 4);
      ctx.rotate(angle - Math.PI / 2);
      const lg = ctx.createLinearGradient(0, 0, 290, 0);
      lg.addColorStop(0, laserColors[i % laserColors.length]);
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(290, -24 - beatPulse * 10);
      ctx.lineTo(290, 24 + beatPulse * 10);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 3. Giant striped retro-tropical sunset sun with pulsing shockwave halo
  const sunR = 72 + beatPulse * (afterDrop ? 10 : 3);
  const sunHalo = ctx.createRadialGradient(sunX, sunY, sunR * 0.55, sunX, sunY, sunR * 2.3);
  sunHalo.addColorStop(0, `rgba(254,224,102,${(0.45 + beatPulse * 0.3).toFixed(2)})`);
  sunHalo.addColorStop(0.5, 'rgba(255,95,120,0.2)');
  sunHalo.addColorStop(1, 'rgba(255,95,120,0)');
  ctx.fillStyle = sunHalo;
  ctx.fillRect(-20, -20, CANVAS_W + 40, HORIZON_Y + 35);

  // Expanding beat shockwave ring erupting from the sun!
  if (afterDrop) {
    const ringR = sunR + beatFrac * 92;
    ctx.strokeStyle = `rgba(254,240,138,${((1 - beatFrac) * 0.45).toFixed(2)})`;
    ctx.lineWidth = Math.max(1, 3.5 * (1 - beatFrac));
    ctx.beginPath();
    ctx.arc(sunX, sunY, ringR, Math.PI, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.clip();
  const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR * 0.65);
  sunGrad.addColorStop(0, '#FFFBEB');
  sunGrad.addColorStop(0.38, '#FACC15');
  sunGrad.addColorStop(0.75, '#FB7185');
  sunGrad.addColorStop(1, '#BE185D');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);

  if (afterDrop) {
    ctx.fillStyle = '#5E1159';
    for (let s = 0; s < 5; s++) {
      const sy = sunY - 28 + s * 9.5;
      ctx.fillRect(sunX - sunR, sy, sunR * 2, 1.5 + s * 1.15);
    }
  }
  ctx.restore();

  // 4. Festival Fireworks exploding on major hooks ("BABY JAMÁS", "MAMI JAMÁS", "CRIMINAL" & every 4 beats!)
  if (afterDrop) {
    const barIdx = Math.floor(beatFloat / 4);
    const barFrac = (beatFloat % 4) / 4;
    if (barFrac < 0.72) {
      const fp = barFrac / 0.72;
      const fx = barIdx % 2 === 0 ? 78 : CANVAS_W - 78;
      const fy = 68 + (barIdx % 3) * 18;
      drawFestivalFirework(ctx, fx, fy, fp, 48 + climaxBoost * 16, '#FACC15', '#FB7185');
    }
    const secFrac = ((beatFloat + 2) % 4) / 4;
    if (secFrac < 0.65 && (barIdx >= 1 || climaxBoost > 0)) {
      const fp = secFrac / 0.65;
      const fx = barIdx % 2 === 0 ? CANVAS_W - 92 : 92;
      const fy = 56 + ((barIdx + 1) % 3) * 20;
      drawFestivalFirework(ctx, fx, fy, fp, 42, '#2DD4BF', '#FEF08A');
    }
    // Triple boom right at "BABY JAMÁS" (10.184s)!
    if (dropElapsed < 1.1) {
      const bp = dropElapsed / 1.1;
      drawFestivalFirework(ctx, CANVAS_W / 2, 82, bp, 92, '#FACC15', '#FFFFFF');
      drawFestivalFirework(ctx, 64, 108, Math.max(0, bp - 0.1), 62, '#FB7185', '#FACC15');
      drawFestivalFirework(ctx, CANVAS_W - 64, 108, Math.max(0, bp - 0.1), 62, '#2DD4BF', '#FACC15');
    }
  }

  // 5. Shimmering Caribbean ocean & distant coastal hills
  ctx.fillStyle = '#240B38';
  ctx.beginPath();
  ctx.moveTo(-20, HORIZON_Y + 4);
  ctx.quadraticCurveTo(50, HORIZON_Y - 22, 125, HORIZON_Y + 2);
  ctx.quadraticCurveTo(CANVAS_W - 95, HORIZON_Y - 26, CANVAS_W + 20, HORIZON_Y + 4);
  ctx.closePath();
  ctx.fill();

  const sea = ctx.createLinearGradient(0, HORIZON_Y, 0, CANVAS_H + 20);
  sea.addColorStop(0, afterDrop ? '#0E607E' : '#163D5B');
  sea.addColorStop(0.24, '#0B2840');
  sea.addColorStop(0.65, '#130924');
  sea.addColorStop(1, '#07040F');
  ctx.fillStyle = sea;
  ctx.fillRect(-30, HORIZON_Y, CANVAS_W + 60, CANVAS_H - HORIZON_Y + 40);

  // Dancing golden/coral/turquoise water shimmer bands
  for (let i = 0; i < 16; i++) {
    const wy = HORIZON_Y + 6 + i * 11;
    const width = Math.max(26, 165 - i * 7 + Math.sin(t * 5.2 + i) * 20 + beatPulse * 18);
    const rx = sunX + Math.sin(t * 3.4 + i * 0.7) * 10 + crowdWhip * (i * 0.7);
    ctx.fillStyle =
      i % 3 === 0
        ? `rgba(253,224,71,${(0.38 - i * 0.017).toFixed(2)})`
        : i % 3 === 1
          ? `rgba(251,113,133,${(0.3 - i * 0.013).toFixed(2)})`
          : `rgba(45,212,191,${(0.26 - i * 0.012).toFixed(2)})`;
    ctx.fillRect(Math.round(rx - width / 2), wy, Math.round(width), 2);
  }

  // 6. Beach Club Horizon Boardwalk, DJ Booth & Twin Thumping Bass Subwoofers!
  const deckY = HORIZON_Y + 2;
  ctx.fillStyle = '#0F071E';
  ctx.fillRect(-20, deckY - 3, CANVAS_W + 40, 12);
  ctx.fillStyle = afterDrop
    ? `rgba(250,204,21,${(0.7 + beatPulse * 0.3).toFixed(2)})`
    : 'rgba(255,209,102,0.45)';
  ctx.fillRect(-20, deckY - 3, CANVAS_W + 40, 2);

  // Backline EQ skyscrapers flanking the DJ booth
  if (afterDrop) {
    for (let i = 0; i < 18; i++) {
      const side = i < 9 ? -1 : 1;
      const idx = i % 9;
      const barH = 8 + Math.abs(Math.sin(dropElapsed * 6.5 + idx * 0.8)) * (26 + beatPulse * 20);
      const bx = side < 0 ? 4 + idx * 12 : CANVAS_W - 12 - idx * 12;
      ctx.fillStyle = idx % 3 === 0 ? 'rgba(45,212,191,0.72)' : idx % 3 === 1 ? 'rgba(251,113,133,0.72)' : 'rgba(250,204,21,0.72)';
      ctx.fillRect(bx, deckY - 3 - barH, 8, barH);
    }
  }

  // Center DJ Booth + pumping twin bass speakers
  const djBounce = afterDrop ? beatPulse * 5 : 0;
  // Left & Right Subwoofer stacks
  for (const sx of [CANVAS_W / 2 - 58, CANVAS_W / 2 + 34]) {
    ctx.fillStyle = '#0A0514';
    ctx.fillRect(sx, deckY - 34, 24, 34);
    ctx.strokeStyle = afterDrop ? '#2DD4BF' : '#64748B';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx, deckY - 34, 24, 34);
    for (const wy of [deckY - 25, deckY - 11]) {
      const wr = 6.2 + (afterDrop ? beatPulse * 2.8 : 0);
      ctx.fillStyle = afterDrop ? '#FB7185' : '#334155';
      ctx.beginPath();
      ctx.arc(sx + 12, wy, wr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090512';
      ctx.beginPath();
      ctx.arc(sx + 12, wy, wr * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // DJ silhouette throwing hands up behind glowing turntable booth
  drawDancingPerson(ctx, CANVAS_W / 2, deckY - 12, 0.72, crowdWhip, beatFloat * Math.PI, 0, 2, '#0B0617', '#FACC15', afterDrop);
  ctx.fillStyle = '#120826';
  ctx.fillRect(CANVAS_W / 2 - 30, deckY - 18 - djBounce * 0.25, 60, 18);
  ctx.fillStyle = afterDrop ? (Math.floor(beatFloat) % 2 === 0 ? '#2DD4BF' : '#FB7185') : '#FACC15';
  ctx.fillRect(CANVAS_W / 2 - 28, deckY - 14 - djBounce * 0.25, 56, 3);

  // 7. Far & Midground Palm Forest (8 palms across horizon ridge!)
  const silFar = '#1E0A33';
  const silMid = '#140724';
  const silFore = '#0B0415';
  const rimGold = afterDrop ? 'rgba(253,224,71,0.82)' : 'rgba(255,180,107,0.48)';
  const rimCoral = afterDrop ? 'rgba(251,113,133,0.78)' : 'rgba(255,127,138,0.45)';
  const rimTeal = afterDrop ? 'rgba(45,212,191,0.72)' : 'rgba(45,212,191,0.35)';

  // Layer A: Distant horizon island palms (4)
  drawTropicalPalm(ctx, 88, deckY + 2, 72, 0.55, trunkWhip * 0.9, crownWhip * 1.1, silFar, rimCoral, false);
  drawTropicalPalm(ctx, 118, deckY + 4, 58, 0.35, trunkWhip * 0.85, crownWhip * 1.05, silFar, rimGold, false);
  drawTropicalPalm(ctx, CANVAS_W - 88, deckY + 2, 72, -0.55, trunkWhip * 0.9, crownWhip * 1.1, silFar, rimCoral, false);
  drawTropicalPalm(ctx, CANVAS_W - 118, deckY + 4, 58, -0.35, trunkWhip * 0.85, crownWhip * 1.05, silFar, rimGold, false);

  // Layer B: Midground lush palm grove framing the festival crowd (4)
  drawTropicalPalm(ctx, 42, HORIZON_Y + 38, 108, 0.82, trunkWhip * 1.02, crownWhip * 1.12, silMid, rimGold);
  drawTropicalPalm(ctx, 68, HORIZON_Y + 62, 92, 0.58, trunkWhip * 0.95, crownWhip * 1.06, silMid, rimTeal);
  drawTropicalPalm(ctx, CANVAS_W - 42, HORIZON_Y + 38, 108, -0.82, trunkWhip * 1.02, crownWhip * 1.12, silMid, rimGold);
  drawTropicalPalm(ctx, CANVAS_W - 68, HORIZON_Y + 62, 92, -0.58, trunkWhip * 0.95, crownWhip * 1.06, silMid, rimTeal);

  // 8. Swaying Festival String Lights (Festoon bulbs) strung across both sides
  const bulbColors = ['#FACC15', '#FB7185', '#2DD4BF', '#FEF08A'];
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -4 : CANVAS_W + 4;
    const x1 = side < 0 ? 115 : CANVAS_W - 115;
    const y0 = HORIZON_Y - 12 + trunkWhip * 14;
    const y1 = HORIZON_Y + 42 + trunkWhip * 8;
    const cx = (x0 + x1) * 0.5 + crowdWhip * 8;
    const cy = Math.max(y0, y1) + 18 + Math.abs(crowdWhip) * 6;
    ctx.strokeStyle = 'rgba(20,10,30,0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();

    for (let b = 1; b <= 6; b++) {
      const u = b / 7;
      const inv = 1 - u;
      const bx = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
      const by = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;
      ctx.fillStyle = bulbColors[(b + (afterDrop ? beatIdx : 0)) % bulbColors.length];
      ctx.beginPath();
      ctx.arc(bx, by + 2, afterDrop ? 2.5 + beatPulse * 1.1 : 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 9. Horizon & Mid-Boardwalk Animated DANCING CROWD ("personicas bailando"!)
  const crowdRow1: [number, number, number][] = [
    [26, 0.56, 0], [46, 0.6, 1], [68, 0.58, 2], [92, 0.55, 3], [116, 0.56, 0],
    [CANVAS_W - 116, 0.56, 1], [CANVAS_W - 92, 0.55, 2], [CANVAS_W - 68, 0.58, 3],
    [CANVAS_W - 46, 0.6, 0], [CANVAS_W - 26, 0.56, 1],
  ];
  const dancerNeons = ['#FACC15', '#2DD4BF', '#FB7185', '#E879F9'];
  for (const [dx, sc, st] of crowdRow1) {
    drawDancingPerson(
      ctx,
      dx,
      deckY + 12,
      sc,
      crowdWhip,
      beatFloat * Math.PI,
      dx * 0.05,
      st,
      '#0E061B',
      dancerNeons[st % dancerNeons.length],
      afterDrop,
    );
  }

  // 10. Highway deck with glowing coral & turquoise rails + animated moving beat chevrons
  const segs = 12;
  for (let s = 0; s < segs; s++) {
    const d0 = s / segs;
    const d1 = (s + 1) / segs;
    const y0 = projectY(d0);
    const y1 = projectY(d1);
    const c0 = getHighwayCurveOffset(track, d0, t);
    const c1 = getHighwayCurveOffset(track, d1, t);
    const l0 = laneCenterX('left', d0, c0) - laneHalfWidth(d0) - 5;
    const r0 = laneCenterX('right', d0, c0) + laneHalfWidth(d0) + 5;
    const l1 = laneCenterX('left', d1, c1) - laneHalfWidth(d1) - 5;
    const r1 = laneCenterX('right', d1, c1) + laneHalfWidth(d1) + 5;

    ctx.fillStyle = s % 2 === 0 ? 'rgba(16,8,34,0.84)' : 'rgba(26,11,48,0.84)';
    ctx.beginPath();
    ctx.moveTo(l0, y0);
    ctx.lineTo(r0, y0);
    ctx.lineTo(r1, y1);
    ctx.lineTo(l1, y1);
    ctx.closePath();
    ctx.fill();

    // Glowing coral-left & turquoise-right edge rails
    ctx.strokeStyle = afterDrop
      ? `rgba(251,113,133,${(0.65 + beatPulse * 0.35).toFixed(2)})`
      : 'rgba(251,146,60,0.45)';
    ctx.lineWidth = afterDrop ? 2.6 : 2;
    ctx.beginPath();
    ctx.moveTo(l0, y0);
    ctx.lineTo(l1, y1);
    ctx.stroke();

    ctx.strokeStyle = afterDrop
      ? `rgba(45,212,191,${(0.65 + beatPulse * 0.35).toFixed(2)})`
      : 'rgba(45,212,191,0.4)';
    ctx.beginPath();
    ctx.moveTo(r0, y0);
    ctx.lineTo(r1, y1);
    ctx.stroke();

    // Center dashed golden highway divider
    if (s % 2 === 0) {
      ctx.strokeStyle = afterDrop ? 'rgba(250,204,21,0.62)' : 'rgba(254,240,138,0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(CANVAS_W / 2 + c0, y0);
      ctx.lineTo(CANVAS_W / 2 + c1, y1);
      ctx.stroke();
    }
  }

  // Animated glowing speed chevrons marching along highway margins after drop
  if (afterDrop) {
    for (let k = 0; k < 5; k++) {
      const d = ((beatFloat * 0.5 + k * 0.2) % 1);
      const y = projectY(d);
      const c = getHighwayCurveOffset(track, d, t);
      const l = laneCenterX('left', d, c) - laneHalfWidth(d) - 10 - d * 8;
      const r = laneCenterX('right', d, c) + laneHalfWidth(d) + 10 + d * 8;
      const sz = 4 + d * 7;
      ctx.strokeStyle = `rgba(250,204,21,${(0.2 + d * 0.65).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(l - sz, y - sz * 0.45);
      ctx.lineTo(l, y);
      ctx.lineTo(l - sz, y + sz * 0.45);
      ctx.moveTo(r + sz, y - sz * 0.45);
      ctx.lineTo(r, y);
      ctx.lineTo(r + sz, y + sz * 0.45);
      ctx.stroke();
    }
  }

  // 11. Foreground Side Dancing People (bouncing right next to the player on BOTH flanks!)
  const crowdSide: [number, number, number, number][] = [
    [24, HORIZON_Y + 128, 0.88, 0],
    [54, HORIZON_Y + 102, 0.72, 1],
    [32, HORIZON_Y + 195, 1.05, 2],
    [CANVAS_W - 24, HORIZON_Y + 128, 0.88, 3],
    [CANVAS_W - 54, HORIZON_Y + 102, 0.72, 0],
    [CANVAS_W - 32, HORIZON_Y + 195, 1.05, 1],
  ];
  for (const [dx, dy, sc, st] of crowdSide) {
    drawDancingPerson(
      ctx,
      dx,
      dy,
      sc,
      crowdWhip,
      beatFloat * Math.PI,
      st * 1.15,
      st,
      silFore,
      dancerNeons[st % dancerNeons.length],
      afterDrop,
    );
  }

  // 12. Tall Hero Foreground Palm Forest (6 dramatic palms whipping HARD LEFT <-> RIGHT!)
  drawTropicalPalm(ctx, 14, HORIZON_Y + 135, 168, 0.92, trunkWhip, crownWhip, silFore, rimGold);
  drawTropicalPalm(ctx, -4, HORIZON_Y + 235, 195, 1.05, trunkWhip * 1.08, crownWhip * 1.16, silFore, rimCoral);
  drawTropicalPalm(ctx, 20, CANVAS_H - 58, 125, 0.88, trunkWhip * 0.94, crownWhip * 1.08, silFore, rimTeal);

  drawTropicalPalm(ctx, CANVAS_W - 14, HORIZON_Y + 135, 168, -0.92, trunkWhip, crownWhip, silFore, rimGold);
  drawTropicalPalm(ctx, CANVAS_W + 4, HORIZON_Y + 235, 195, -1.05, trunkWhip * 1.08, crownWhip * 1.16, silFore, rimCoral);
  drawTropicalPalm(ctx, CANVAS_W - 20, CANVAS_H - 58, 125, -0.88, trunkWhip * 0.94, crownWhip * 1.08, silFore, rimTeal);

  // 13. Colorful Festival Confetti & Tropical Sparkles surging left/right with the beat!
  if (afterDrop) {
    const confColors = ['#FACC15', '#FB7185', '#2DD4BF', '#FFFFFF', '#E879F9', '#FB923C'];
    for (let i = 0; i < 28; i++) {
      const px =
        (i * 47 + Math.sin(t * 2.2 + i) * 28 + crowdWhip * (18 + (i % 4) * 6) + CANVAS_W * 2) %
        CANVAS_W;
      const py = (t * (42 + (i % 5) * 14) + i * 53) % CANVAS_H;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 3 + i);
      ctx.fillStyle = confColors[i % confColors.length];
      ctx.globalAlpha = 0.72;
      if (i % 3 === 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-3.5, -1.6, 7, 3.2);
      }
      ctx.restore();
    }
  }

  ctx.restore(); // End micro-tilt & zoom bass punch transform

  // Full-screen warm flash pulse right on the "BABY JAMÁS" drop slam!
  if (afterDrop && dropElapsed < 0.48) {
    const flash = Math.pow(1 - dropElapsed / 0.48, 2);
    ctx.fillStyle = `rgba(254,240,138,${(flash * 0.48).toFixed(2)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

/**
 * Progressive, multi-animation synced lyric renderer placed cleanly
 * in the upper stage band (y = 148..194) above the horizon.
 */
function drawAnimatedLyrics(
  ctx: CanvasRenderingContext2D,
  lyrics: RhythmLyricLine[] | undefined,
  t: number,
  beatPulse: number,
) {
  if (!lyrics || lyrics.length === 0) return;

  let active: RhythmLyricLine | null = null;
  for (let i = 0; i < lyrics.length; i++) {
    if (t >= lyrics[i].start && t <= lyrics[i].end) {
      active = lyrics[i];
      break;
    }
  }
  if (!active) return;

  const duration = Math.max(0.25, active.end - active.start);
  const elapsed = t - active.start;
  const progress = Math.max(0, Math.min(1, elapsed / duration));
  const fadeIn = Math.min(1, elapsed / 0.14);
  const fadeOut = Math.min(1, (active.end - t) / 0.16);
  const baseAlpha = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
  const accent = active.accentColor ?? '#FACC15';

  // Wrap text cleanly into up to 2 lines within 312px max width
  ctx.font = 'bold 17px ui-monospace, SFMono-Regular, Menlo, monospace';
  const maxWidth = 312;
  const words = active.text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  const centerY = lines.length > 1 ? 160 : 170;
  const lineGap = 23;

  ctx.save();
  ctx.globalAlpha = baseAlpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Subtle dark stage strip behind lyric for effortless readability against lasers (skipped on boomSlam)
  if (active.anim !== 'boomSlam') {
    const boxH = lines.length > 1 ? 56 : 34;
    ctx.fillStyle = 'rgba(8,6,14,0.52)';
    ctx.fillRect(18, centerY - (lines.length > 1 ? 18 : 17), CANVAS_W - 36, boxH);
  }

  if (active.anim === 'boomSlam') {
    // Super-punchy impact lyric ("BABY JAMÁS" / "MAMI JAMÁS"):
    // Explodes MASSIVE on the beat, then smoothly shrinks down to compact size!
    const punchT = Math.min(1, elapsed / 0.55);
    const holdBig = elapsed < 0.2 ? 1 - (elapsed / 0.2) * 0.08 : 0.92 * Math.pow(1 - Math.min(1, (elapsed - 0.2) / 0.55), 2.1);
    const scale = 0.72 + holdBig * 1.48 + beatPulse * 0.08;
    const shakeX = elapsed < 0.24 ? Math.sin(t * 95) * 3.5 * (1 - elapsed / 0.24) : 0;
    const shakeY = elapsed < 0.24 ? Math.cos(t * 82) * 2.5 * (1 - elapsed / 0.24) : 0;

    // Expanding golden shockwave ring behind the huge impact text
    if (elapsed < 0.65) {
      const ringP = elapsed / 0.65;
      ctx.save();
      ctx.globalAlpha = baseAlpha * (1 - ringP) * 0.75;
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1, 5 * (1 - ringP));
      ctx.beginPath();
      ctx.ellipse(CANVAS_W / 2, centerY, 34 + ringP * 145, 16 + ringP * 54, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(CANVAS_W / 2 + shakeX, centerY + shakeY);
    ctx.scale(scale, scale);
    ctx.font = '900 22px system-ui, -apple-system, sans-serif';
    ctx.shadowColor = accent;
    ctx.shadowBlur = Math.max(0, 18 * (1 - punchT * 0.65));
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#09070F';
    for (let li = 0; li < lines.length; li++) {
      const ly = (li - (lines.length - 1) / 2) * 24;
      ctx.strokeText(lines[li], 0, ly);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(lines[li], 0, ly);
      ctx.fillStyle = accent;
      ctx.globalAlpha = baseAlpha * (0.4 + 0.6 * (1 - punchT * 0.5));
      ctx.fillText(lines[li], 0, ly);
      ctx.globalAlpha = baseAlpha;
    }
    ctx.restore();
  } else if (active.anim === 'typewriter') {
    const totalChars = active.text.length;
    const shownChars = Math.max(1, Math.ceil(totalChars * Math.min(1, progress * 1.15)));
    let remaining = shownChars;

    for (let li = 0; li < lines.length; li++) {
      const ly = centerY + li * lineGap;
      const lineText = lines[li];
      const slice = lineText.slice(0, Math.max(0, remaining));
      remaining -= lineText.length + 1;
      const cursor = remaining <= 0 && Math.floor(t * 10) % 2 === 0 ? '_' : '';
      const display = `${slice}${cursor}`;

      ctx.lineWidth = 4;
      ctx.strokeStyle = '#09090B';
      ctx.strokeText(display, CANVAS_W / 2, ly);
      ctx.fillStyle = accent;
      ctx.fillText(display, CANVAS_W / 2, ly);
    }
  } else if (active.anim === 'slam') {
    const slamT = Math.min(1, elapsed / 0.2);
    const scale = 1.65 - 0.65 * (1 - Math.pow(1 - slamT, 3)) + beatPulse * 0.06;
    const shakeX = slamT < 0.7 ? Math.sin(t * 85) * 2.5 * (1 - slamT) : 0;
    const shakeY = slamT < 0.7 ? Math.cos(t * 72) * 2.0 * (1 - slamT) : 0;

    ctx.translate(CANVAS_W / 2 + shakeX, centerY + (lines.length > 1 ? 10 : 0) + shakeY);
    ctx.scale(scale, scale);

    ctx.font = 'bold 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    let wordIdxGlobal = 0;
    const totalWords = words.length;
    for (let li = 0; li < lines.length; li++) {
      const ly = (li - (lines.length - 1) / 2) * 24;
      const rowWords = lines[li].split(' ');
      const spaceW = ctx.measureText(' ').width;
      const rowWidths = rowWords.map((w) => ctx.measureText(w).width);
      const totalW = rowWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, rowWords.length - 1);
      let cursorX = -totalW / 2;

      for (let wi = 0; wi < rowWords.length; wi++) {
        const w = rowWords[wi];
        const threshold = wordIdxGlobal / totalWords;
        const lit = progress >= threshold * 0.85;
        const wx = cursorX + rowWidths[wi] / 2;
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#09090B';
        ctx.strokeText(w, wx, ly);
        ctx.fillStyle = lit ? accent : '#94A3B8';
        ctx.fillText(w, wx, ly);
        cursorX += rowWidths[wi] + spaceW;
        wordIdxGlobal++;
      }
    }
  } else {
    // Progressive word-by-word reveal for slideUp, wave, glitch, and splitNeon
    let globalIdx = 0;
    const totalWords = words.length;

    for (let li = 0; li < lines.length; li++) {
      const ly = centerY + li * lineGap;
      const rowWords = lines[li].split(' ');
      const spaceW = ctx.measureText(' ').width;
      const rowWidths = rowWords.map((w) => ctx.measureText(w).width);
      const totalW = rowWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, rowWords.length - 1);
      let cursorX = CANVAS_W / 2 - totalW / 2;

      for (let wi = 0; wi < rowWords.length; wi++) {
        const w = rowWords[wi];
        const wordStart = (globalIdx / totalWords) * 0.78;
        const wordP = Math.max(0, Math.min(1, (progress - wordStart) / 0.24));
        const isCurrent = progress >= wordStart && progress <= wordStart + 1 / totalWords + 0.14;
        const wx = cursorX + rowWidths[wi] / 2;

        let dx = 0;
        let dy = 0;
        if (active.anim === 'slideUp') {
          dy = (1 - Math.pow(wordP, 0.55)) * 16;
        } else if (active.anim === 'wave') {
          dy = (1 - wordP) * 10 + Math.sin(t * 7.2 + globalIdx * 1.1) * 4.2 * wordP;
        } else if (active.anim === 'splitNeon') {
          const side = wi < rowWords.length / 2 ? -1 : 1;
          dx = side * (1 - Math.pow(wordP, 0.55)) * 42;
        } else if (active.anim === 'glitch') {
          const twitch = Math.sin(t * 64 + globalIdx * 5) > 0.72 ? (Math.cos(t * 95) * 3.5) : 0;
          dx = twitch;
        }

        if (wordP > 0.02) {
          ctx.save();
          ctx.globalAlpha = baseAlpha * wordP;

          if (active.anim === 'glitch' || active.anim === 'splitNeon') {
            ctx.fillStyle = 'rgba(34,211,238,0.85)';
            ctx.fillText(w, wx + dx - 2, ly + dy);
            ctx.fillStyle = 'rgba(244,63,94,0.85)';
            ctx.fillText(w, wx + dx + 2, ly + dy);
          }

          ctx.lineWidth = 4;
          ctx.strokeStyle = '#09090B';
          ctx.strokeText(w, wx + dx, ly + dy);
          ctx.fillStyle = isCurrent ? accent : '#F8FAFC';
          ctx.fillText(w, wx + dx, ly + dy);
          ctx.restore();
        }

        cursorX += rowWidths[wi] + spaceW;
        globalIdx++;
      }
    }
  }

  ctx.restore();
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getFallbackDailyStatus(): DailyRhythmStatus {
  const { dayKey, nextReset } = getDailyResetWindow();
  const track = getDailyRhythmTrack(dayKey);
  return {
    dayKey,
    nextResetAt: nextReset.toISOString(),
    dailyTrackId: track.id,
    dailyTrackTitle: track.title,
    rewardGzc: RHYTHM_DAILY_REWARD_GZC,
    claimedToday: false,
  };
}

function playHitClick(
  ctx: AudioContext | null,
  lane: RhythmLane,
  judgement: Judgement,
  muted: boolean,
): void {
  if (!ctx || muted || judgement === 'MISS' || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = lane === 'left' ? 520 : 660;
    osc.frequency.setValueAtTime(judgement === 'PERFECT' ? baseFreq * 1.15 : baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.045);

    gain.gain.setValueAtTime(judgement === 'PERFECT' ? 0.08 : 0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  } catch {
    // ignore transient Web Audio node errors
  }
}

interface RhythmBeatModalProps {
  onClose: () => void;
  onApplyState?: (state: BootstrapResponse) => void;
  onNotify?: (text: string) => void;
}

export const RhythmBeatModal: React.FC<RhythmBeatModalProps> = ({
  onClose,
  onApplyState,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);

  // Sample-accurate Web Audio refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  // AudioContext timestamp corresponding to songTime === 0.000s
  const songZeroCtxTimeRef = useRef<number>(0);

  const [dailyStatus, setDailyStatus] = useState<DailyRhythmStatus>(() => getFallbackDailyStatus());
  const [countdownText, setCountdownText] = useState<string>(() => {
    const fb = getFallbackDailyStatus();
    return formatCountdown(new Date(fb.nextResetAt).getTime() - Date.now());
  });
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [audioStatus, setAudioStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [muted, setMuted] = useState(() => !isSoundEnabled());
  const [bestScore, setBestScore] = useState<number>(() =>
    readBestScore(getFallbackDailyStatus().dailyTrackId),
  );
  const [results, setResults] = useState<ResultsSummary | null>(null);
  const [failSummary, setFailSummary] = useState<FailSummary | null>(null);
  const [rewardState, setRewardState] = useState<RewardClaimState>({ status: 'idle' });

  const activeTrack = useMemo<RhythmTrackDefinition>(
    () =>
      RHYTHM_TRACKS.find((t) => t.id === dailyStatus.dailyTrackId) ??
      getDailyRhythmTrack(dailyStatus.dayKey),
    [dailyStatus.dailyTrackId, dailyStatus.dayKey],
  );
  const activeTrackRef = useRef<RhythmTrackDefinition>(activeTrack);

  // Live game refs (zero React re-renders during 60fps play!)
  const phaseRef = useRef<GamePhase>('TITLE');
  const diffRef = useRef<RhythmDifficulty>(LOCKED_DIFFICULTY);
  const mutedRef = useRef<boolean>(false);
  const clockRef = useRef<number>(-activeTrack.leadInSec);
  const scoreRef = useRef<number>(0);
  const comboRef = useRef<number>(0);
  const maxComboRef = useRef<number>(0);
  const stepsRef = useRef<number>(0);
  const perfectRef = useRef<number>(0);
  const goodRef = useRef<number>(0);
  const missRef = useRef<number>(0);
  const offsetSamplesRef = useRef<number[]>([]);
  const notesRef = useRef<NoteState[]>([]);
  const beatTimesRef = useRef<number[]>(activeTrack.getBeatTimes());
  const particlesRef = useRef<Particle[]>([]);
  const judgementsRef = useRef<FloatingJudgement[]>([]);
  const pressedRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const happyTimerRef = useRef<{ left: number; right: number }>({ left: 0, right: 0 });
  const activePointersRef = useRef<Map<number, RhythmLane>>(new Map());

  const totalSteps = activeTrack.notes.length;

  const fetchDailyStatus = useCallback(async () => {
    try {
      const res = await authFetch('/api/rhythm/status', { method: 'GET' });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<DailyRhythmStatus>;
      if (data.dayKey && data.dailyTrackId && data.nextResetAt) {
        setDailyStatus({
          dayKey: data.dayKey,
          nextResetAt: data.nextResetAt,
          dailyTrackId: data.dailyTrackId,
          dailyTrackTitle:
            data.dailyTrackTitle ??
            RHYTHM_TRACKS.find((t) => t.id === data.dailyTrackId)?.title ??
            '',
          rewardGzc: typeof data.rewardGzc === 'number' ? data.rewardGzc : RHYTHM_DAILY_REWARD_GZC,
          claimedToday: Boolean(data.claimedToday),
        });
      }
    } catch {
      // keep fallback Madrid rotation if transient network error
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDailyStatus();
  }, [fetchDailyStatus]);

  // Live countdown to the next 10:00 AM Europe/Madrid reset; automatically refreshes when crossing 10:00 AM
  useEffect(() => {
    const updateTimer = () => {
      const remaining = new Date(dailyStatus.nextResetAt).getTime() - Date.now();
      setCountdownText(formatCountdown(remaining));
      if (remaining <= 0) {
        void fetchDailyStatus();
      }
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [dailyStatus.nextResetAt, fetchDailyStatus]);

  useEffect(() => {
    activeTrackRef.current = activeTrack;
    beatTimesRef.current = activeTrack.getBeatTimes();
    setBestScore(readBestScore(activeTrack.id));
  }, [activeTrack]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    return subscribeAudioSettings(() => {
      if (!isSoundEnabled()) setMuted(true);
    });
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setValueAtTime(muted ? 0 : 0.92, audioCtxRef.current.currentTime);
    }
  }, [muted]);

  const stopActiveSource = useCallback(() => {
    const src = sourceRef.current;
    if (src) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
      sourceRef.current = null;
    }
  }, []);

  const ensureAudioContext = useCallback((): AudioContext => {
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ latencyHint: 'interactive' });
      const gain = ctx.createGain();
      gain.gain.value = mutedRef.current ? 0 : 0.92;
      gain.connect(ctx.destination);
      audioCtxRef.current = ctx;
      masterGainRef.current = gain;
    }
    return audioCtxRef.current;
  }, []);

  // Preload and decode the active track's master MP3 into memory for zero-lag sample-accurate playback
  useEffect(() => {
    let cancelled = false;
    setAudioStatus('loading');
    audioBufferRef.current = null;

    const loadTrackAudio = async () => {
      try {
        const res = await fetch(activeTrack.src);
        if (!res.ok) throw new Error('Audio fetch failed');
        const arr = await res.arrayBuffer();
        const ctx = ensureAudioContext();
        const decoded = await ctx.decodeAudioData(arr.slice(0));
        if (cancelled) return;
        audioBufferRef.current = decoded;
        setAudioStatus('ready');
      } catch {
        if (!cancelled) setAudioStatus('error');
      }
    };

    void loadTrackAudio();
    return () => {
      cancelled = true;
    };
  }, [activeTrack.src, ensureAudioContext]);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      stopActiveSource();
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      masterGainRef.current = null;
      if (ctx) {
        void ctx.close().catch(() => {});
      }
    };
  }, [stopActiveSource]);

  /**
   * Computes sample-accurate song time directly from AudioContext hardware clock,
   * avoiding inflated OS outputLatency guesses while preserving user Sincronía offset.
   */
  const getAccurateSongTime = useCallback((domEventTimeStamp?: number): number => {
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== 'running') {
      return clockRef.current;
    }

    let eventBackOffset = 0;
    if (typeof domEventTimeStamp === 'number' && domEventTimeStamp > 0) {
      const diffMs = performance.now() - domEventTimeStamp;
      if (diffMs > 0 && diffMs < 120) {
        eventBackOffset = diffMs / 1000;
      }
    }

    return ctx.currentTime - eventBackOffset - songZeroCtxTimeRef.current;
  }, []);

  const scheduleBufferFromSongTime = useCallback(
    (songOffsetSec: number, leadInDelaySec = 0) => {
      stopActiveSource();
      const ctx = ensureAudioContext();
      const buffer = audioBufferRef.current;
      const gain = masterGainRef.current;
      if (!buffer || !gain) return;

      const startAtCtxTime = ctx.currentTime + Math.max(0.03, leadInDelaySec);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);

      if (songOffsetSec < 0) {
        // Negative songOffsetSec means lead-in countdown before t = 0.000s
        const audioStartTime = ctx.currentTime + Math.abs(songOffsetSec);
        songZeroCtxTimeRef.current = audioStartTime;
        src.start(audioStartTime, 0);
      } else {
        const clampedOffset = Math.max(0, Math.min(buffer.duration - 0.05, songOffsetSec));
        songZeroCtxTimeRef.current = startAtCtxTime - clampedOffset;
        src.start(startAtCtxTime, clampedOffset);
      }

      sourceRef.current = src;
    },
    [ensureAudioContext, stopActiveSource],
  );

  const spawnBurst = useCallback((lane: RhythmLane, color: string, count = 12) => {
    const cx = laneCenterX(lane, 1);
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI + Math.random() * Math.PI;
      const spd = 45 + Math.random() * 140;
      particlesRef.current.push({
        x: cx + (Math.random() - 0.5) * 44,
        y: HIT_Y - 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        size: 3 + Math.floor(Math.random() * 4),
        color,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
      });
    }
  }, []);

  const addJudgement = useCallback(
    (lane: RhythmLane, text: Judgement, hint?: 'TEMPRANO' | 'TARDE') => {
      const color =
        text === 'PERFECT' ? '#FDE047' : text === 'GOOD' ? '#38BDF8' : '#FB7185';
      judgementsRef.current.push({
        text,
        hint,
        lane,
        color,
        life: 0,
        maxLife: 0.58,
      });
    },
    [],
  );

  const triggerFail = useCallback(
    (lane: RhythmLane, hint?: 'TEMPRANO' | 'TARDE') => {
      if (phaseRef.current !== 'PLAYING') return;
      phaseRef.current = 'FAILED';
      stopActiveSource();
      addJudgement(lane, 'MISS', hint);
      setFailSummary({
        stepsHit: perfectRef.current + goodRef.current,
        totalSteps: notesRef.current.length,
        score: scoreRef.current,
        maxCombo: maxComboRef.current,
        perfect: perfectRef.current,
        good: goodRef.current,
      });
      setRewardState({ status: 'idle' });
      setPhase('FAILED');
    },
    [addJudgement, stopActiveSource],
  );

  const triggerLanePress = useCallback(
    (lane: RhythmLane, domEventTimeStamp?: number) => {
      pressedRef.current[lane] = true;
      if (phaseRef.current !== 'PLAYING') return;

      const cfg = RHYTHM_DIFFICULTY_CONFIG[diffRef.current];
      const t = getAccurateSongTime(domEventTimeStamp);

      let best: NoteState | null = null;
      let bestAbs = Infinity;
      let bestSigned = 0;
      for (const ns of notesRef.current) {
        if (ns.judged || ns.note.lane !== lane) continue;
        const signed = t - ns.note.time; // negative = early, positive = late
        const abs = Math.abs(signed);
        if (abs <= cfg.missWindow && abs < bestAbs) {
          best = ns;
          bestAbs = abs;
          bestSigned = signed;
        }
      }

      if (!best) return;

      best.judged = true;
      stepsRef.current += 1;

      if (bestAbs <= cfg.perfectWindow) {
        best.hitType = 'PERFECT';
        perfectRef.current += 1;
        comboRef.current += 1;
        offsetSamplesRef.current.push(bestSigned * 1000);
        scoreRef.current += Math.round((300 + comboRef.current * 10) * cfg.scoreMult);
        happyTimerRef.current[lane] = 0.28;
        const tr = activeTrackRef.current;
        const isGoldenShine = tr.theme === 'golden' && t >= (tr.shineAtSec ?? Infinity);
        const isVicioDrop = tr.theme === 'vicio' && t >= (tr.dropAtSec ?? Infinity);
        const isTropicalDrop = tr.theme === 'tropical' && t >= (tr.dropAtSec ?? Infinity);
        spawnBurst(
          lane,
          lane === 'left'
            ? isGoldenShine || isVicioDrop || isTropicalDrop
              ? '#FB7185'
              : '#F472B6'
            : isGoldenShine
              ? '#FACC15'
              : isVicioDrop
                ? '#22D3EE'
                : isTropicalDrop
                  ? '#2DD4BF'
                  : '#38BDF8',
          16,
        );
        if (tr.theme === 'golden') {
          spawnBurst(lane, '#FEF08A', isGoldenShine ? 14 : 5);
        } else if (isVicioDrop || isTropicalDrop) {
          spawnBurst(lane, '#FACC15', 10);
        }
        addJudgement(lane, 'PERFECT');
        playHitClick(audioCtxRef.current, lane, 'PERFECT', mutedRef.current);
      } else if (bestAbs <= cfg.goodWindow) {
        best.hitType = 'GOOD';
        goodRef.current += 1;
        comboRef.current += 1;
        offsetSamplesRef.current.push(bestSigned * 1000);
        scoreRef.current += Math.round((160 + comboRef.current * 5) * cfg.scoreMult);
        happyTimerRef.current[lane] = 0.2;
        spawnBurst(lane, '#FDE047', 10);
        addJudgement(lane, 'GOOD', bestSigned < 0 ? 'TEMPRANO' : 'TARDE');
        playHitClick(audioCtxRef.current, lane, 'GOOD', mutedRef.current);
      } else {
        best.hitType = 'MISS';
        missRef.current += 1;
        comboRef.current = 0;
        triggerFail(lane, bestSigned < 0 ? 'TEMPRANO' : 'TARDE');
        return;
      }

      if (comboRef.current > maxComboRef.current) {
        maxComboRef.current = comboRef.current;
      }

      if (best.note.kind === 'hold' && best.note.endTime > best.note.time) {
        best.holding = true;
      }
    },
    [addJudgement, getAccurateSongTime, spawnBurst, triggerFail],
  );

  const triggerLaneRelease = useCallback((lane: RhythmLane) => {
    pressedRef.current[lane] = false;
    for (const ns of notesRef.current) {
      if (ns.holding && ns.note.lane === lane) {
        ns.holding = false;
      }
    }
  }, []);

  const resetGameState = useCallback(() => {
    const track = activeTrackRef.current;
    clockRef.current = -track.leadInSec;
    scoreRef.current = 0;
    comboRef.current = 0;
    maxComboRef.current = 0;
    stepsRef.current = 0;
    perfectRef.current = 0;
    goodRef.current = 0;
    missRef.current = 0;
    offsetSamplesRef.current = [];
    const chartNotes = track.notes;
    notesRef.current = chartNotes.map((note) => ({
      note,
      judged: false,
      hitType: null,
      holding: false,
      holdCompleted: false,
      holdTickAccum: 0,
    }));
    particlesRef.current = [];
    judgementsRef.current = [];
    happyTimerRef.current = { left: 0, right: 0 };
    pressedRef.current = { left: false, right: false };
    setResults(null);
    setFailSummary(null);
    setRewardState({ status: 'idle' });
  }, []);

  const finishSong = useCallback(() => {
    if (phaseRef.current !== 'PLAYING') return;
    phaseRef.current = 'RESULTS';
    stopActiveSource();
    const trackId = activeTrackRef.current.id;
    const score = scoreRef.current;
    const perfect = perfectRef.current;
    const good = goodRef.current;
    const miss = missRef.current;
    const stepsHit = perfect + good;
    const totalStepsNow = notesRef.current.length;
    const total = Math.max(1, perfect + good + miss);
    const accuracy = Number((((perfect + good * 0.65) / total) * 100).toFixed(1));
    const samples = offsetSamplesRef.current;
    const avgOffsetMs =
      samples.length > 0
        ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length)
        : 0;
    const isNewBest = saveBestScore(trackId, score);
    const nextBest = Math.max(score, readBestScore(trackId));
    setBestScore(nextBest);
    setResults({
      score,
      stepsHit,
      totalSteps: totalStepsNow,
      perfect,
      good,
      miss,
      maxCombo: maxComboRef.current,
      accuracy,
      avgOffsetMs,
      isNewBest,
      bestScore: nextBest,
    });
    setPhase('RESULTS');

    if (miss === 0 && stepsHit === totalStepsNow) {
      setRewardState({ status: 'pending' });
      void (async () => {
        try {
          const res = await authFetch('/api/rhythm/complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              trackId,
              score: Math.max(1, score),
              stepsHit,
              totalSteps: totalStepsNow,
              miss,
            }),
          });
          const data = (await res.json()) as {
            rewarded?: boolean;
            alreadyClaimed?: boolean;
            rewardGzc?: number;
            error?: string;
            state?: BootstrapResponse;
          };
          if (!res.ok) {
            setRewardState({
              status: 'error',
              message: data.error ?? 'No se pudo validar la recompensa diaria.',
            });
            return;
          }
          if (data.state) {
            onApplyState?.(data.state);
          }
          if (data.rewarded) {
            const amount = data.rewardGzc ?? RHYTHM_DAILY_REWARD_GZC;
            setDailyStatus((prev) => ({ ...prev, claimedToday: true }));
            setRewardState({ status: 'rewarded', amount });
            onNotify?.(`¡Perfecto! Has ganado +${amount.toLocaleString('es-ES')} GZC en Pasos al Ritmo.`);
          } else if (data.alreadyClaimed) {
            setDailyStatus((prev) => ({ ...prev, claimedToday: true }));
            setRewardState({ status: 'already_claimed' });
          }
        } catch {
          setRewardState({
            status: 'error',
            message: 'Error de conexión al validar la recompensa.',
          });
        }
      })();
    }
  }, [onApplyState, onNotify, stopActiveSource]);

  const startGame = useCallback(async () => {
    resetGameState();
    const ctx = ensureAudioContext();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // ignore resume restrictions
      }
    }
    const leadIn = activeTrackRef.current.leadInSec;
    scheduleBufferFromSongTime(-leadIn, 0.04);
    lastFrameRef.current = performance.now();
    phaseRef.current = 'PLAYING';
    setPhase('PLAYING');
  }, [ensureAudioContext, resetGameState, scheduleBufferFromSongTime]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  // Keyboard bindings (no pause allowed during active playback!)
  useEffect(() => {
    const mapKey = (code: string): RhythmLane | null => {
      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'KeyF' || code === 'KeyZ') {
        return 'left';
      }
      if (code === 'ArrowRight' || code === 'KeyD' || code === 'KeyJ' || code === 'KeyM') {
        return 'right';
      }
      return null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (phaseRef.current !== 'PLAYING') {
          onClose();
        }
        return;
      }
      if (e.code === 'Space' && phaseRef.current === 'PLAYING') {
        e.preventDefault();
        return;
      }
      if (e.repeat) return;
      const lane = mapKey(e.code);
      if (lane) {
        e.preventDefault();
        triggerLanePress(lane, e.timeStamp);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const lane = mapKey(e.code);
      if (lane) triggerLaneRelease(lane);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [onClose, triggerLanePress, triggerLaneRelease]);

  // Multi-touch pointer handlers directly on canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'PLAYING') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const lane: RhythmLane = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, lane);
    triggerLanePress(lane, e.timeStamp);
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const lane = activePointersRef.current.get(e.pointerId);
    if (!lane) return;
    activePointersRef.current.delete(e.pointerId);
    const stillHeld = Array.from(activePointersRef.current.values()).includes(lane);
    if (!stillHeld) triggerLaneRelease(lane);
  };

  // Main 60fps canvas loop driven by AudioContext master clock
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let titleClock = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - (lastFrameRef.current || now)) / 1000));
      lastFrameRef.current = now;

      const phaseNow = phaseRef.current;
      const cfg = RHYTHM_DIFFICULTY_CONFIG[diffRef.current];
      const track = activeTrackRef.current;

      let visualTime = clockRef.current;
      if (phaseNow === 'TITLE') {
        titleClock += dt;
        visualTime = titleClock % track.duration;
      } else if (phaseNow === 'PLAYING') {
        const audioCtx = audioCtxRef.current;
        if (audioCtx && audioCtx.state === 'running' && audioBufferRef.current) {
          clockRef.current = getAccurateSongTime();
        } else {
          clockRef.current += dt;
        }
        visualTime = clockRef.current;

        // Auto-miss notes strictly past missWindow + score active hold ribbons
        for (const ns of notesRef.current) {
          if (!ns.judged && visualTime - ns.note.time > cfg.missWindow) {
            ns.judged = true;
            ns.hitType = 'MISS';
            missRef.current += 1;
            comboRef.current = 0;
            triggerFail(ns.note.lane);
            break;
          }
          if (ns.holding) {
            if (pressedRef.current[ns.note.lane] && visualTime <= ns.note.endTime) {
              happyTimerRef.current[ns.note.lane] = 0.14;
              ns.holdTickAccum += dt;
              if (ns.holdTickAccum >= 0.11) {
                ns.holdTickAccum = 0;
                scoreRef.current += Math.round(40 * cfg.scoreMult);
                const holdGold =
                  track.theme === 'golden' && visualTime >= (track.shineAtSec ?? Infinity);
                const holdVicio =
                  track.theme === 'vicio' && visualTime >= (track.dropAtSec ?? Infinity);
                spawnBurst(
                  ns.note.lane,
                  holdGold
                    ? '#FEF08A'
                    : holdVicio
                      ? ns.note.lane === 'left'
                        ? '#FB7185'
                        : '#22D3EE'
                      : ns.note.lane === 'left'
                        ? '#F472B6'
                        : '#38BDF8',
                  holdGold || holdVicio ? 7 : 4,
                );
              }
            } else {
              ns.holding = false;
              ns.holdCompleted = visualTime >= ns.note.endTime - 0.12;
            }
          }
        }

        if (phaseRef.current === 'PLAYING' && visualTime >= track.duration) {
          finishSong();
        }
      }

      // Decay happy eyes
      happyTimerRef.current.left = Math.max(0, happyTimerRef.current.left - dt);
      happyTimerRef.current.right = Math.max(0, happyTimerRef.current.right - dt);

      const safeBiomeTime = Math.max(0, visualTime);
      const biomeInfo = getBiomeAtTime(safeBiomeTime, track.biomes);

      // Pulse background directly on real song beat lines!
      let beatPulse = 0;
      const beats = beatTimesRef.current;
      for (let i = 0; i < beats.length; i++) {
        const d = visualTime - beats[i];
        if (d >= 0 && d < 0.25) {
          beatPulse = Math.max(beatPulse, Math.pow(1 - d / 0.25, 2.5));
          break;
        }
        if (beats[i] > visualTime) break;
      }

      const isGolden = track.theme === 'golden';
      const isVicio = track.theme === 'vicio';
      const isTropical = track.theme === 'tropical';
      const shineActive = isGolden && safeBiomeTime >= (track.shineAtSec ?? Infinity);
      const vicioDropActive = isVicio && safeBiomeTime >= (track.dropAtSec ?? Infinity);
      const tropicalDropActive = isTropical && safeBiomeTime >= (track.dropAtSec ?? Infinity);

      ctx.imageSmoothingEnabled = false;
      if (isGolden) {
        drawGoldenHourScene(ctx, track, safeBiomeTime, beatPulse);
      } else if (isVicio) {
        drawNoirVicioScene(ctx, track, safeBiomeTime, beatPulse);
      } else if (isTropical) {
        drawTropicalCosmeticosScene(ctx, track, safeBiomeTime, beatPulse);
      } else {
        drawBackground(ctx, biomeInfo.biome, safeBiomeTime, beatPulse);
      }

      // Synced animated lyrics in upper stage sky (never colliding with HUD or notes)
      if (phaseNow === 'PLAYING' && track.lyrics) {
        drawAnimatedLyrics(ctx, track.lyrics, safeBiomeTime, beatPulse);
      }

      // Draw crisp beat-grid horizon bars following the winding road curve
      if (phaseNow === 'PLAYING') {
        const approach = cfg.approachTime;
        for (let i = 0; i < beats.length; i++) {
          const timeToBeat = beats[i] - visualTime;
          if (timeToBeat > approach || timeToBeat < -0.08) continue;
          const depth = projectHighwayDepth(timeToBeat, approach);
          if (depth < 0 || depth > 1.08) continue;
          const y = projectY(depth);
          const curve = getHighwayCurveOffset(track, depth, safeBiomeTime);
          const lx = laneCenterX('left', depth, curve) - laneHalfWidth(depth);
          const rx = laneCenterX('right', depth, curve) + laneHalfWidth(depth);
          ctx.fillStyle = shineActive
            ? `rgba(254,240,138,${(0.24 + depth * 0.34).toFixed(3)})`
            : vicioDropActive
              ? `rgba(251,113,133,${(0.24 + depth * 0.34).toFixed(3)})`
              : tropicalDropActive
                ? `rgba(250,204,21,${(0.22 + depth * 0.34).toFixed(3)})`
                : `rgba(255,255,255,${(0.14 + depth * 0.2).toFixed(3)})`;
          ctx.fillRect(Math.round(lx), Math.round(y), Math.round(rx - lx), depth > 0.7 ? 2 : 1);
        }

        // Draw crisp continuous strike line across both lanes at EXACT HIT_Y (curve=0 at depth=1)
        const strikeLeft = laneCenterX('left', 1, 0) - laneHalfWidth(1) - 4;
        const strikeRight = laneCenterX('right', 1, 0) + laneHalfWidth(1) + 4;
        ctx.fillStyle = shineActive
          ? 'rgba(254,240,138,0.92)'
          : vicioDropActive
            ? 'rgba(34,211,238,0.92)'
            : tropicalDropActive
              ? 'rgba(253,224,71,0.95)'
              : 'rgba(255,255,255,0.65)';
        ctx.fillRect(Math.round(strikeLeft), HIT_Y - 1, Math.round(strikeRight - strikeLeft), shineActive || vicioDropActive || tropicalDropActive ? 3 : 2);
      }

      // Draw double-step connecting bars following the winding road curve
      if (phaseNow === 'PLAYING') {
        const approach = cfg.approachTime;
        const drawnDoubleTimes = new Set<number>();
        for (const ns of notesRef.current) {
          if (ns.judged || ns.note.kind !== 'double') continue;
          const timeToHit = ns.note.time - visualTime;
          if (timeToHit > approach || timeToHit < -cfg.missWindow) continue;
          if (drawnDoubleTimes.has(ns.note.time)) continue;
          drawnDoubleTimes.add(ns.note.time);
          const depth = projectHighwayDepth(timeToHit, approach);
          if (depth < 0 || depth > 1.35) continue;
          const curve = getHighwayCurveOffset(track, depth, safeBiomeTime);
          const y = projectY(depth);
          const lx = laneCenterX('left', depth, curve);
          const rx = laneCenterX('right', depth, curve);
          const barH = Math.max(2, Math.round(5 * Math.min(1.1, depth)));
          ctx.fillStyle = shineActive ? '#FEF08A' : '#F8FAFC';
          ctx.fillRect(Math.round(lx), Math.round(y - barH / 2), Math.round(rx - lx), barH);
        }
      }

      // Draw upcoming note tiles & hold beams using true perspective + curving highway
      if (phaseNow === 'PLAYING') {
        const approach = cfg.approachTime;
        for (const ns of notesRef.current) {
          const isHold = ns.note.kind === 'hold' && ns.note.endTime > ns.note.time;
          if (ns.judged && !ns.holding) continue;

          const startT = ns.holding ? visualTime : ns.note.time;
          const tHead = startT - visualTime;
          const tTail = ns.note.endTime - visualTime;
          if (tHead > approach || tTail < -cfg.missWindow) continue;

          const dHead = projectHighwayDepth(tHead, approach);
          const dTail = Math.max(0, projectHighwayDepth(tTail, approach));
          const clampedHead = Math.max(0, Math.min(1.32, dHead));
          const clampedTail = Math.max(0, Math.min(1.32, dTail));
          const curveH = getHighwayCurveOffset(track, clampedHead, safeBiomeTime);
          const curveT = getHighwayCurveOffset(track, clampedTail, safeBiomeTime);

          const color = ns.note.lane === 'left'
            ? shineActive || vicioDropActive || tropicalDropActive ? '#FB7185' : isVicio ? '#F59E0B' : isTropical ? '#FB923C' : '#F472B6'
            : shineActive ? '#FACC15' : isVicio ? '#22D3EE' : isTropical ? '#2DD4BF' : '#38BDF8';
          const dark = ns.note.lane === 'left'
            ? shineActive || vicioDropActive || tropicalDropActive ? '#881337' : isVicio ? '#78350F' : isTropical ? '#9A3412' : '#9D174D'
            : shineActive ? '#92400E' : isVicio ? '#155E75' : isTropical ? '#115E59' : '#0369A1';
          const light = ns.note.lane === 'left'
            ? shineActive || vicioDropActive || tropicalDropActive ? '#FFE4E6' : isVicio ? '#FEF3C7' : isTropical ? '#FFEDD5' : '#FBCFE8'
            : shineActive ? '#FEF9C3' : isVicio ? '#CFFAFE' : isTropical ? '#CCFBF1' : '#E0F2FE';

          if (isHold) {
            const xH = laneCenterX(ns.note.lane, clampedHead, curveH);
            const xT = laneCenterX(ns.note.lane, clampedTail, curveT);
            const wH = laneHalfWidth(clampedHead) * 0.62;
            const wT = laneHalfWidth(clampedTail) * 0.62;
            const yH = projectY(clampedHead);
            const yT = projectY(clampedTail);

            // Draw segmented hold ribbon so long holds bend smoothly along the curved road!
            const segs = track.curveAmplitude ? 8 : 1;
            for (let s = 0; s < segs; s++) {
              const f0 = s / segs;
              const f1 = (s + 1) / segs;
              const dd0 = clampedHead + (clampedTail - clampedHead) * f0;
              const dd1 = clampedHead + (clampedTail - clampedHead) * f1;
              const c0 = getHighwayCurveOffset(track, dd0, safeBiomeTime);
              const c1 = getHighwayCurveOffset(track, dd1, safeBiomeTime);
              const sx0 = segs === 1 ? xH : laneCenterX(ns.note.lane, dd0, c0);
              const sx1 = segs === 1 ? xT : laneCenterX(ns.note.lane, dd1, c1);
              const sy0 = segs === 1 ? yH : projectY(dd0);
              const sy1 = segs === 1 ? yT : projectY(dd1);
              const sw0 = segs === 1 ? wH : laneHalfWidth(dd0) * 0.62;
              const sw1 = segs === 1 ? wT : laneHalfWidth(dd1) * 0.62;

              ctx.fillStyle = dark;
              ctx.beginPath();
              ctx.moveTo(sx1 - sw1 - 2, sy1);
              ctx.lineTo(sx1 + sw1 + 2, sy1);
              ctx.lineTo(sx0 + sw0 + 2, sy0);
              ctx.lineTo(sx0 - sw0 - 2, sy0);
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = color;
              ctx.beginPath();
              ctx.moveTo(sx1 - sw1, sy1);
              ctx.lineTo(sx1 + sw1, sy1);
              ctx.lineTo(sx0 + sw0, sy0);
              ctx.lineTo(sx0 - sw0, sy0);
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = light;
              ctx.beginPath();
              ctx.moveTo(sx1 - sw1 * 0.35, sy1);
              ctx.lineTo(sx1 + sw1 * 0.35, sy1);
              ctx.lineTo(sx0 + sw0 * 0.35, sy0);
              ctx.lineTo(sx0 - sw0 * 0.35, sy0);
              ctx.closePath();
              ctx.fill();
            }
          }

          // Note head tile centered EXACTLY on projectY(dHead) so center crosses HIT_Y at tHead === 0
          const cx = laneCenterX(ns.note.lane, clampedHead, curveH);
          const hw = laneHalfWidth(clampedHead);
          const cy = projectY(clampedHead);
          const h = Math.max(4, Math.round(14 * Math.min(1.15, clampedHead)));
          const alpha = dHead > 1.04 ? Math.max(0.15, 1 - (dHead - 1.04) * 2.5) : 1;
          const inStrikeWindow = !ns.judged && Math.abs(tHead) <= cfg.perfectWindow;

          ctx.globalAlpha = alpha;
          ctx.fillStyle = dark;
          ctx.fillRect(Math.round(cx - hw), Math.round(cy - h / 2 + 2), Math.round(hw * 2), h + 3);
          ctx.fillStyle = inStrikeWindow ? '#FEF08A' : color;
          ctx.fillRect(Math.round(cx - hw), Math.round(cy - h / 2), Math.round(hw * 2), h);
          ctx.fillStyle = light;
          ctx.fillRect(
            Math.round(cx - hw + 2),
            Math.round(cy - h / 2 + 1),
            Math.round(hw * 2 - 4),
            Math.max(1, Math.round(h * 0.32)),
          );

          if (clampedHead > 0.3) {
            ctx.fillStyle = '#1E293B';
            const pw = Math.max(2, Math.round(5 * Math.min(1.1, clampedHead)));
            ctx.fillRect(Math.round(cx - pw / 2), Math.round(cy - 1), pw, Math.max(2, Math.round(4 * Math.min(1.1, clampedHead))));
          }
          ctx.globalAlpha = 1;
        }
      }

      // Hit zone target pads centered directly on HIT_Y with subtle beat pulse glow
      for (const lane of ['left', 'right'] as RhythmLane[]) {
        const isLeft = lane === 'left';
        const cx = laneCenterX(lane, 1, 0);
        const hw = laneHalfWidth(1);
        const isPressed = pressedRef.current[lane];
        const stroke = isLeft
          ? shineActive ? '#FB7185' : '#F472B6'
          : shineActive ? '#FACC15' : '#38BDF8';
        const idleAlpha = (0.3 + beatPulse * 0.14).toFixed(2);
        ctx.fillStyle = isPressed
          ? isLeft
            ? 'rgba(244,114,182,0.58)'
            : shineActive
              ? 'rgba(250,204,21,0.58)'
              : 'rgba(56,189,248,0.58)'
          : `rgba(15,23,42,${idleAlpha})`;
        ctx.fillRect(Math.round(cx - hw), HIT_Y - 12, Math.round(hw * 2), 24);
        if (!isPressed && beatPulse > 0.15) {
          ctx.fillStyle = isLeft
            ? `rgba(244,114,182,${(beatPulse * 0.22).toFixed(2)})`
            : shineActive
              ? `rgba(250,204,21,${(beatPulse * 0.22).toFixed(2)})`
              : `rgba(56,189,248,${(beatPulse * 0.22).toFixed(2)})`;
          ctx.fillRect(Math.round(cx - hw), HIT_Y - 12, Math.round(hw * 2), 24);
        }
        ctx.strokeStyle = stroke;
        ctx.lineWidth = isPressed ? 4 : 3;
        ctx.strokeRect(Math.round(cx - hw), HIT_Y - 12, Math.round(hw * 2), 24);
      }

      // Lead-in countdown overlay right before t = 0
      if (phaseNow === 'PLAYING' && visualTime < 0) {
        const count = Math.ceil(Math.abs(visualTime) / 0.6);
        if (count >= 1 && count <= 3) {
          ctx.textAlign = 'center';
          ctx.font = 'bold 52px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = '#0F172A';
          ctx.fillText(`${count}`, CANVAS_W / 2 + 2, 322);
          ctx.fillStyle = '#FEF08A';
          ctx.fillText(`${count}`, CANVAS_W / 2, 320);
        }
      }

      // Update & draw pixel hit particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        const alpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;

      // Floating judgements with Early/Late feedback
      for (let i = judgementsRef.current.length - 1; i >= 0; i--) {
        const j = judgementsRef.current[i];
        j.life += dt;
        if (j.life >= j.maxLife) {
          judgementsRef.current.splice(i, 1);
          continue;
        }
        const progress = j.life / j.maxLife;
        const cx = laneCenterX(j.lane, 1);
        const jy = HIT_Y - 34 - progress * 24;
        ctx.globalAlpha = 1 - progress;
        ctx.font = 'bold 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0F172A';
        ctx.fillText(j.text, cx + 1, jy + 1);
        ctx.fillStyle = j.color;
        ctx.fillText(j.text, cx, jy);

        if (j.hint) {
          ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = '#0F172A';
          ctx.fillText(j.hint, cx + 1, jy + 12);
          ctx.fillStyle = j.hint === 'TEMPRANO' ? '#A7F3D0' : '#FED7AA';
          ctx.fillText(j.hint, cx, jy + 11);
        }
      }
      ctx.globalAlpha = 1;

      // Pixel Feet characters with angel wings during Heaven, Golden Hour SHINE, Vicio climax, or active holds
      const leftHolding = notesRef.current.some((n) => n.holding && n.note.lane === 'left');
      const rightHolding = notesRef.current.some((n) => n.holding && n.note.lane === 'right');
      const heavenWings =
        biomeInfo.biome === 'heaven' || shineActive || biomeInfo.biome === 'noir_climax';
      drawPixelFoot(
        ctx,
        'left',
        laneCenterX('left', 1),
        HIT_Y + 20,
        pressedRef.current.left,
        happyTimerRef.current.left,
        heavenWings || leftHolding,
        safeBiomeTime,
      );
      drawPixelFoot(
        ctx,
        'right',
        laneCenterX('right', 1),
        HIT_Y + 20,
        pressedRef.current.right,
        happyTimerRef.current.right,
        heavenWings || rightHolding,
        safeBiomeTime,
      );

      // Center STEPS counter
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(`${stepsRef.current}`, CANVAS_W / 2 + 1, HIT_Y + 51);
      ctx.fillStyle = '#FEF08A';
      ctx.fillText(`${stepsRef.current}`, CANVAS_W / 2, HIT_Y + 50);
      ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('STEPS', CANVAS_W / 2, HIT_Y + 64);

      // Top waveform song header card inside canvas
      ctx.fillStyle = 'rgba(15,23,42,0.82)';
      ctx.fillRect(18, 18, CANVAS_W - 36, 56);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, CANVAS_W - 36, 56);

      // Spinning vinyl icon
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(46, 46, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = isVicio ? '#22D3EE' : '#F43F5E';
      ctx.beginPath();
      ctx.arc(46, 46, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.font = 'bold 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(track.title.slice(0, 26), 74, 36);

      const songProgress = Math.max(0, Math.min(1, safeBiomeTime / Math.max(1, track.duration)));
      const bars = track.waveformBars;
      const barStartX = 74;
      const barW = 246;
      const barStep = barW / bars.length;
      for (let i = 0; i < bars.length; i++) {
        const bh = Math.round(bars[i] * 0.55);
        const passed = i / bars.length <= songProgress;
        ctx.fillStyle = passed
          ? isGolden
            ? '#FACC15'
            : isVicio
              ? vicioDropActive
                ? '#F43F5E'
                : '#F59E0B'
              : isTropical
                ? tropicalDropActive
                  ? '#2DD4BF'
                  : '#FB923C'
                : '#FB7185'
          : 'rgba(148,163,184,0.45)';
        ctx.fillRect(
          Math.round(barStartX + i * barStep),
          Math.round(55 - bh / 2),
          Math.max(2, Math.floor(barStep - 2)),
          bh,
        );
      }

      // Score + combo + biome caption
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(
        `${cfg.label.toUpperCase()} · ${biomeInfo.label.toUpperCase()}`,
        CANVAS_W / 2 + 1,
        93,
      );
      ctx.fillStyle = '#FEF08A';
      ctx.fillText(
        `${cfg.label.toUpperCase()} · ${biomeInfo.label.toUpperCase()}`,
        CANVAS_W / 2,
        92,
      );

      if (phaseNow === 'PLAYING') {
        ctx.textAlign = 'left';
        ctx.font = 'bold 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = '#0F172A';
        ctx.fillText(`${scoreRef.current.toLocaleString('es-ES')} PTS`, 21, 117);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`${scoreRef.current.toLocaleString('es-ES')} PTS`, 20, 116);

        if (comboRef.current >= 2) {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#0F172A';
          ctx.fillText(`${comboRef.current}x COMBO`, CANVAS_W - 19, 117);
          ctx.fillStyle = '#FDE047';
          ctx.fillText(`${comboRef.current}x COMBO`, CANVAS_W - 20, 116);
        }
      }

      rafRef.current = window.requestAnimationFrame(frame);
    };

    lastFrameRef.current = performance.now();
    rafRef.current = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafRef.current);
    };
  }, [finishSong, getAccurateSongTime, spawnBurst, triggerFail]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-2 sm:p-4 select-none">
      <div className="relative flex flex-col items-center gap-3 w-full max-w-[420px] max-h-full">
        {/* Top bar controls */}
        <div className="w-full flex items-center justify-between gap-2 px-1">
          <div className="text-white min-w-0">
            <div className="text-sm font-bold truncate">Pasos al Ritmo</div>
            <div className="text-[11px] text-slate-300 tabular-nums truncate">
              {activeTrack.title} · Récord: {bestScore.toLocaleString('es-ES')}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Activar sonido' : 'Silenciar'}
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center transition"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar juego"
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-rose-600 text-white flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Arcade Canvas Frame */}
        <div className="relative rounded-2xl overflow-hidden border border-slate-700 shadow-2xl bg-slate-900">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={handleCanvasPointerDown}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            className="block touch-none max-h-[78vh] w-auto aspect-[9/16] cursor-pointer"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Title overlay */}
          {phase === 'TITLE' && (
            <div className="absolute inset-0 bg-slate-950/76 flex flex-col items-center justify-center p-4 text-center gap-3">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-white tracking-tight">Pasos al Ritmo</h2>
                <p className="text-xs text-slate-100 leading-snug max-w-[275px]">
                  Hoy ha tocado <strong className="text-amber-300">«{activeTrack.title}»</strong>,
                  <br />
                  <span className="text-sky-300 font-semibold">¿cuál será mañana?</span>
                </p>
                <p className="text-[11px] text-amber-300/95 font-semibold flex items-center justify-center gap-1.5 tabular-nums pt-0.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Nueva canción a las 10:00 h · {countdownText}</span>
                </p>
              </div>

              {/* Daily reward banner */}
              <div
                className={`w-full max-w-[290px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
                  dailyStatus.claimedToday
                    ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-200'
                    : 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  {dailyStatus.claimedToday ? (
                    <Trophy className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
                  ) : (
                    <Coins className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  )}
                  <span className="truncate">
                    {dailyStatus.claimedToday
                      ? 'Recompensa diaria reclamada'
                      : '0 fallos = Recompensa diaria'}
                  </span>
                </span>
                <span className="tabular-nums shrink-0 text-white">
                  {dailyStatus.claimedToday
                    ? 'Hecho'
                    : `+${dailyStatus.rewardGzc.toLocaleString('es-ES')} GZC`}
                </span>
              </div>

              {/* Song rotation list (today's song highlighted; upcoming kept mysterious) */}
              <div className="w-full max-w-[290px] space-y-1.5">
                {RHYTHM_TRACKS.map((tr) => {
                  const isToday = tr.id === activeTrack.id;
                  const activeClass =
                    tr.theme === 'golden'
                      ? 'bg-amber-400 text-slate-950'
                      : tr.theme === 'vicio'
                        ? 'bg-rose-500 text-white'
                        : tr.theme === 'tropical'
                          ? 'bg-gradient-to-r from-orange-400 to-teal-400 text-slate-950'
                          : 'bg-sky-400 text-slate-950';
                  return (
                    <div
                      key={tr.id}
                      className={`w-full px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between gap-2 ${
                        isToday
                          ? `${activeClass} shadow-md`
                          : 'bg-slate-900/75 text-slate-500 border border-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0 truncate">
                        {!isToday && <Lock className="w-3 h-3 shrink-0 opacity-80" />}
                        <span className="truncate">{isToday ? tr.title : '¿¿¿ Sorpresa ???'}</span>
                      </span>
                      <span className="text-[10px] shrink-0 tabular-nums font-semibold">
                        {isToday ? `HOY · ${tr.bpm} BPM` : 'Próximamente'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <p className="text-[11px] text-slate-200 leading-snug max-w-[270px]">
                Sin pausa · Si fallas <strong>1 sola nota</strong> pierdes al instante.
                <br />
                Controles: <strong>A / ← / F</strong> y <strong>D / → / J</strong> o toca cada pie.
              </p>

              {audioStatus === 'error' && (
                <p className="text-[11px] text-rose-300 max-w-[260px]">
                  No se pudo cargar el audio de la canción.
                </p>
              )}

              <button
                type="button"
                disabled={audioStatus !== 'ready' || statusLoading}
                onClick={() => void startGame()}
                className="px-7 py-3 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-sm font-bold transition min-h-[44px] flex items-center gap-2 disabled:opacity-55 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {statusLoading || audioStatus === 'loading' ? 'Cargando canción…' : 'Empezar'}
                </span>
              </button>
            </div>
          )}

          {/* Failed overlay (1 miss = instant loss) */}
          {phase === 'FAILED' && failSummary && (
            <div className="absolute inset-0 bg-slate-950/88 flex flex-col items-center justify-center p-5 text-center gap-4">
              <div className="space-y-1">
                <h3 className="text-2xl font-extrabold text-rose-400 tracking-tight">
                  Has perdido
                </h3>
                <p className="text-xs text-slate-200">
                  Has fallado una nota · Sin recompensa
                </p>
                <p className="text-[11px] text-amber-300/90">
                  Hoy ha tocado «{activeTrack.title}». ¿Cuál será mañana?
                </p>
              </div>

              <div className="w-full max-w-[260px] rounded-xl bg-slate-900/90 border border-rose-500/40 p-4 space-y-2 tabular-nums text-sm">
                <div className="flex justify-between text-slate-300">
                  <span>Progreso</span>
                  <strong className="text-white">
                    {failSummary.stepsHit} / {failSummary.totalSteps}
                  </strong>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Puntuación</span>
                  <strong className="text-yellow-300">
                    {failSummary.score.toLocaleString('es-ES')}
                  </strong>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Combo máx.</span>
                  <strong className="text-sky-300">{failSummary.maxCombo}x</strong>
                </div>
                <div className="pt-2 border-t border-slate-700 flex justify-between text-xs text-slate-300">
                  <span>Perfect: {failSummary.perfect}</span>
                  <span>Good: {failSummary.good}</span>
                  <span className="text-rose-400 font-bold">Fallos: 1</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void startGame()}
                  className="px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-sm font-bold transition flex items-center gap-2 whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reintentar</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold transition whitespace-nowrap"
                >
                  Salir
                </button>
              </div>
            </div>
          )}

          {/* Results overlay (only reached with 0 misses!) */}
          {phase === 'RESULTS' && results && (
            <div className="absolute inset-0 bg-slate-950/86 flex flex-col items-center justify-center p-5 text-center gap-3.5">
              <div className="space-y-1">
                <h3 className="text-2xl font-extrabold text-emerald-300 tracking-tight">
                  ¡Canción perfecta!
                </h3>
                <p className="text-xs text-slate-300 tabular-nums">
                  {results.stepsHit} / {results.totalSteps} pasos ·{' '}
                  {results.isNewBest
                    ? 'Nuevo récord personal'
                    : `Récord: ${results.bestScore.toLocaleString('es-ES')} pts`}
                </p>
                <p className="text-xs text-amber-200 pt-0.5 leading-snug max-w-[265px]">
                  Hoy ha tocado <strong>«{activeTrack.title}»</strong>, ¿cuál será mañana?
                  <span className="block text-[11px] text-sky-300 font-semibold tabular-nums">
                    Vuelve a las 10:00 h · {countdownText}
                  </span>
                </p>
              </div>

              {/* Reward status card */}
              <div
                className={`w-full max-w-[260px] rounded-xl px-3.5 py-2.5 border text-xs font-bold flex items-center justify-center gap-2 ${
                  rewardState.status === 'rewarded'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : rewardState.status === 'error'
                      ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                      : 'bg-slate-900 border-slate-700 text-slate-200'
                }`}
              >
                {rewardState.status === 'pending' && <span>Validando recompensa diaria…</span>}
                {rewardState.status === 'rewarded' && (
                  <>
                    <Coins className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>+{rewardState.amount.toLocaleString('es-ES')} GZC acreditados</span>
                  </>
                )}
                {rewardState.status === 'already_claimed' && (
                  <span>Ya cobraste los 3.000 GZC de hoy. Vuelve a las 10:00 h.</span>
                )}
                {rewardState.status === 'error' && <span>{rewardState.message}</span>}
              </div>

              <div className="w-full max-w-[260px] rounded-xl bg-slate-900/90 border border-slate-700 p-4 space-y-2 tabular-nums text-sm">
                <div className="flex justify-between text-slate-300">
                  <span>Puntuación</span>
                  <strong className="text-yellow-300">{results.score.toLocaleString('es-ES')}</strong>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Precisión</span>
                  <strong className="text-white">{results.accuracy}%</strong>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Combo máx.</span>
                  <strong className="text-sky-300">{results.maxCombo}x</strong>
                </div>
                <div className="pt-2 border-t border-slate-700 flex justify-between text-xs text-slate-300">
                  <span>Perfect: {results.perfect}</span>
                  <span>Good: {results.good}</span>
                  <span className="text-emerald-300 font-bold">Fallos: 0</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void startGame()}
                  className="px-5 py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-sm font-bold transition whitespace-nowrap"
                >
                  Practicar otra vez
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold transition whitespace-nowrap"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Dedicated large mobile-friendly foot buttons during play */}
        {phase === 'PLAYING' && (
          <div className="w-full grid grid-cols-2 gap-2.5 max-w-[360px]">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerLanePress('left', e.timeStamp);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                triggerLaneRelease('left');
              }}
              onPointerLeave={() => triggerLaneRelease('left')}
              className="min-h-[48px] rounded-xl bg-pink-500/90 active:bg-pink-400 text-white font-bold text-sm tracking-wide transition touch-none"
            >
              Pie izq. (A / ←)
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerLanePress('right', e.timeStamp);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                triggerLaneRelease('right');
              }}
              onPointerLeave={() => triggerLaneRelease('right')}
              className="min-h-[48px] rounded-xl bg-sky-500/90 active:bg-sky-400 text-white font-bold text-sm tracking-wide transition touch-none"
            >
              Pie der. (D / →)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
