export type RaceRoomStatus = 'lobby' | 'countdown' | 'racing' | 'finished';

export interface RaceRoomMember {
  uid: string;
  userId: number;
  nickname: string;
  paintColor: string;
  neonColor: string;
  carStyle: string;
  carName: string;
  engineLevel: number;
  slotIndex: number; // 0 = front leader, 1..3 behind
  ready: boolean;
  lane: 0 | 1 | 2;
  x: number;
  distanceM: number;
  speedKmh: number;
  dodged: number;
  crashed: boolean;
  isBraking: boolean;
}

export interface RaceRoomSnapshot {
  roomId: string;
  hostUid: string;
  hostName: string;
  status: RaceRoomStatus;
  maxPlayers: number;
  trafficSeed: number;
  startAtMs: number;
  createdAtMs: number;
  members: RaceRoomMember[];
}

export interface RaceTrafficWaveDef {
  waveWorldDist: number;
  cars: Array<{
    lane: 0 | 1 | 2;
    kind: 'sedan' | 'van' | 'coupe' | 'taxi';
    colorIndex: number;
    zJitter: number;
    speedKmh: number;
    isBraking: boolean;
  }>;
}

export const RACE_MAX_PLAYERS = 4;
export const RACE_STAGGER_METERS = 10.5;
export const RACE_COUNTDOWN_MS = 3200;

/**
 * Deterministic 32-bit seeded PRNG (Mulberry32) shared across all racers in a
 * multiplayer room so every player encounters the exact same traffic waves.
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
