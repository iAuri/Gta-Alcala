import * as THREE from 'three';
import { MEGALODON_SLUG } from '../shared/constants.ts';
import type { EffectiveFishingDifficulty, FishSpeciesDef } from '../shared/types.ts';

export type FishBehavior = 'tired' | 'dart_left' | 'dart_right' | 'surge';

export function rollTotalFatigueRounds(species: FishSpeciesDef): number {
  if (species.slug === MEGALODON_SLUG) return 7;
  if (species.rarity === 'legendario') return Math.random() < 0.5 ? 6 : 7;
  if (species.rarity === 'epico') return Math.random() < 0.5 ? 4 : 5;
  if (species.rarity === 'normal') return Math.random() < 0.5 ? 2 : 3;
  return 2; // común: siempre 2 veces
}

export function getTensionSweetZone(species: FishSpeciesDef | null): [number, number] {
  if (!species) return [30, 72];
  if (species.slug === MEGALODON_SLUG) return [48, 62]; // 14%
  if (species.rarity === 'legendario') return [45, 62]; // 17%
  if (species.rarity === 'epico') return [40, 64]; // 24%
  if (species.rarity === 'normal') return [34, 68]; // 34%
  return [30, 72]; // común: 42%
}

export interface FishingFightTickInput {
  dt: number;
  elapsed: number;
  species: FishSpeciesDef;
  diff: EffectiveFishingDifficulty;
  behavior: FishBehavior;
  tension: number;
  roundEnergy: number;
  fishDist: number;
  fishMaxDist: number;
  fishSideVel: number;
  fishAngleOffset: number;
  totalRounds: number;
  lakeRadius: number;
  pullLeft: boolean;
  pullRight: boolean;
  reelHeld: boolean;
}

export interface FishingFightTickOutput {
  tension: number;
  roundEnergy: number;
  fishDist: number;
  fishSideVel: number;
  fishAngleOffset: number;
  isCounterPull: boolean;
  isWrongPull: boolean;
  isOverReeling: boolean;
  reelingActive: boolean;
  inSweetZone: boolean;
  camShakeAdd: number;
}

/**
 * Pure deterministic physics step enforcing the strict 3-button fishing loop:
 * - Left (`pullLeft`) / Right (`pullRight`): ONLY pulling strictly OPPOSITE the fish's active dart drains fatigue,
 *   while tension continuously rises so you must balance/feather inside the rarity-scaled green sweet spot.
 * - Center (`reelHeld`): ONLY reels in when `behavior === 'tired'`; holding RECOGER while active spikes tension toward SNAP!
 */
export function stepFishingFight(input: FishingFightTickInput): FishingFightTickOutput {
  const { dt, elapsed, species, diff, behavior, totalRounds, fishMaxDist, lakeRadius } = input;
  const isMega = species.slug === MEGALODON_SLUG;
  const fishSpeedFactor = THREE.MathUtils.clamp(diff.fishSpeed / 66, 0.78, 2.15);
  const rarityDrainMult =
    isMega ? 0.62
      : species.rarity === 'legendario' ? 0.72
        : species.rarity === 'epico' ? 0.84
          : species.rarity === 'normal' ? 0.96
            : 1.12;

  const isTired = behavior === 'tired';
  const dartDir = behavior === 'dart_left' ? -1 : behavior === 'dart_right' ? 1 : 0;
  const bothPullPressed = input.pullLeft && input.pullRight;
  const playerPull = bothPullPressed ? 0 : (input.pullRight ? 1 : 0) - (input.pullLeft ? 1 : 0);
  const isCounterPull = !isTired && dartDir !== 0 && playerPull === -dartDir && !input.reelHeld;
  const isWrongPull = !isTired && dartDir !== 0 && playerPull === dartDir;
  const isOverReeling = !isTired && input.reelHeld;
  const [sweetMin, sweetMax] = getTensionSweetZone(species);
  const inSweetZone = input.tension >= sweetMin && input.tension <= sweetMax;

  let tension = input.tension;
  let roundEnergy = input.roundEnergy;
  let fishDist = input.fishDist;
  let fishSideVel = input.fishSideVel;
  let fishAngleOffset = input.fishAngleOffset;
  let reelingActive = isOverReeling;
  let camShakeAdd = 0;

  if (!isTired) {
    if (behavior === 'surge') {
      if (input.reelHeld || playerPull !== 0 || bothPullPressed) {
        roundEnergy = Math.min(100, roundEnergy + 12 * dt);
      }
    } else if (isCounterPull) {
      const zoneMult = inSweetZone ? 1.22 : tension > sweetMax ? 0.48 : 0.34;
      roundEnergy = Math.max(0, roundEnergy - 54 * zoneMult * rarityDrainMult * dt);
    } else if (isWrongPull || bothPullPressed) {
      roundEnergy = Math.min(100, roundEnergy + 20 * dt);
    } else {
      roundEnergy = Math.min(100, roundEnergy + 12 * dt);
    }

    const thrashWave = Math.sin(elapsed * (7.2 + fishSpeedFactor * 3.8)) * (7 + fishSpeedFactor * 5);
    let dTension = 0;
    if (input.reelHeld) {
      dTension = (behavior === 'surge' ? 78 : 62) * Math.min(1.55, 0.88 + fishSpeedFactor * 0.42);
      camShakeAdd = 0.18;
    } else if (isWrongPull || (bothPullPressed && dartDir !== 0)) {
      dTension = (48 + fishSpeedFactor * 16) + thrashWave * 0.6;
      camShakeAdd = 0.12;
    } else if (isCounterPull) {
      const climbBase = 32 + fishSpeedFactor * 12;
      dTension = climbBase + thrashWave;
    } else if (behavior === 'surge') {
      dTension = (playerPull !== 0 ? 38 : 6) + thrashWave * 0.7;
    } else {
      const coolRate = tension > sweetMax ? 36 : 26;
      dTension = -coolRate + thrashWave * 0.4;
    }
    tension = THREE.MathUtils.clamp(tension + dTension * dt, 0, 100);

    const pullResist = isCounterPull ? 0.24 : 1.0;
    fishSideVel = THREE.MathUtils.lerp(fishSideVel, dartDir * 0.56 * fishSpeedFactor * pullResist, Math.min(1, dt * 4.5));
    fishAngleOffset = THREE.MathUtils.clamp(fishAngleOffset + (fishSideVel + playerPull * 0.2) * dt * 0.5, -0.78, 0.78);
    fishDist = THREE.MathUtils.clamp(
      fishDist + (
        input.reelHeld ? 1.8
          : behavior === 'surge' ? 1.75
            : isWrongPull || bothPullPressed ? 2.2
              : isCounterPull && inSweetZone ? -0.25
                : 1.4
      ) * dt,
      2.4,
      Math.min(lakeRadius - 8, fishMaxDist + 5),
    );
  } else {
    // TIRED WINDOW: ONLY middle RECOGER reels in! Pressing IZQ/DER adds tension without reeling!
    fishSideVel = THREE.MathUtils.lerp(fishSideVel, 0, Math.min(1, dt * 5));
    fishAngleOffset = THREE.MathUtils.lerp(fishAngleOffset, 0, Math.min(1, dt * 1.4));

    if (input.reelHeld && playerPull === 0) {
      const usableSpan = Math.max(8, fishMaxDist - 2.2);
      const reelSpeed = Math.max(5.8, (usableSpan / Math.max(1, totalRounds)) * 0.72) * (diff.gainRate / 16.5);
      fishDist = Math.max(2.2, fishDist - reelSpeed * dt);
      const reelTensionLoad = isMega ? 20 : species.rarity === 'legendario' ? 16 : 10;
      tension = THREE.MathUtils.clamp(tension + reelTensionLoad * dt, 0, 96);
      reelingActive = true;
    } else {
      tension = Math.max(0, tension + (playerPull !== 0 ? 18 : -22) * dt);
    }
  }

  return {
    tension,
    roundEnergy,
    fishDist,
    fishSideVel,
    fishAngleOffset,
    isCounterPull,
    isWrongPull,
    isOverReeling,
    reelingActive,
    inSweetZone,
    camShakeAdd,
  };
}
