import test from 'node:test';
import assert from 'node:assert/strict';
import { FISH_SPECIES_BY_SLUG, MEGALODON_SLUG, computeEffectiveFishingDifficulty } from '../shared/constants.ts';
import { getTensionSweetZone, rollTotalFatigueRounds, stepFishingFight } from './fishingFightRules.ts';

const commonFish = FISH_SPECIES_BY_SLUG.get('alburno-plateado')!;
const normalFish = FISH_SPECIES_BY_SLUG.get('black-bass-alcala')!;
const epicFish = FISH_SPECIES_BY_SLUG.get('esturion-andaluz')!;
const legFish = FISH_SPECIES_BY_SLUG.get('rey-del-barbate')!;
const megaFish = FISH_SPECIES_BY_SLUG.get(MEGALODON_SLUG)!;

test('green sweet zone shrinks strictly by fish rarity', () => {
  const span = (s: typeof commonFish) => {
    const [a, b] = getTensionSweetZone(s);
    return b - a;
  };
  assert.ok(span(commonFish) > span(normalFish));
  assert.ok(span(normalFish) > span(epicFish));
  assert.ok(span(epicFish) > span(legFish));
  assert.ok(span(legFish) >= span(megaFish));
});

test('fatigue rounds scale monotonically with rarity', () => {
  for (let i = 0; i < 15; i++) {
    assert.equal(rollTotalFatigueRounds(commonFish), 2);
    const nr = rollTotalFatigueRounds(normalFish);
    assert.ok(nr >= 2 && nr <= 3);
    const er = rollTotalFatigueRounds(epicFish);
    assert.ok(er >= 4 && er <= 5);
    const lr = rollTotalFatigueRounds(legFish);
    assert.ok(lr >= 6 && lr <= 7);
    assert.equal(rollTotalFatigueRounds(megaFish), 7);
  }
});

test('holding RECOGER while fish is active spikes tension to line snap and never tires fish', () => {
  const diff = computeEffectiveFishingDifficulty(normalFish, 'cana-bambu', 'anzuelo-hierro');
  let tension = 36;
  let roundEnergy = 100;
  let fishDist = 25;
  for (let i = 0; i < 40; i++) {
    const out = stepFishingFight({
      dt: 0.05,
      elapsed: i * 0.05,
      species: normalFish,
      diff,
      behavior: 'dart_left',
      tension,
      roundEnergy,
      fishDist,
      fishMaxDist: 25,
      fishSideVel: 0,
      fishAngleOffset: 0,
      totalRounds: 3,
      lakeRadius: 56,
      pullLeft: false,
      pullRight: false,
      reelHeld: true,
    });
    tension = out.tension;
    roundEnergy = out.roundEnergy;
    fishDist = out.fishDist;
    assert.equal(out.isOverReeling, true);
    assert.equal(out.isCounterPull, false);
  }
  assert.ok(tension >= 99.5, `expected snap tension >= 99.5, got ${tension}`);
  assert.equal(roundEnergy, 100, 'holding RECOGER early must never drain fatigue');
  assert.ok(fishDist >= 25, 'holding RECOGER early must not reel fish closer');
});

test('pressing IZQ/DER cannot advance distance when TIRED — center RECOGER is mandatory', () => {
  const diff = computeEffectiveFishingDifficulty(commonFish, 'cana-bambu', 'anzuelo-hierro');
  const sideOnly = stepFishingFight({
    dt: 0.5,
    elapsed: 1.0,
    species: commonFish,
    diff,
    behavior: 'tired',
    tension: 45,
    roundEnergy: 0,
    fishDist: 22,
    fishMaxDist: 24,
    fishSideVel: 0,
    fishAngleOffset: 0,
    totalRounds: 2,
    lakeRadius: 56,
    pullLeft: true,
    pullRight: false,
    reelHeld: false,
  });
  assert.equal(sideOnly.fishDist, 22, 'IZQ during tired must NOT reel the fish in');
  assert.equal(sideOnly.reelingActive, false);

  const centerOnly = stepFishingFight({
    dt: 0.5,
    elapsed: 1.0,
    species: commonFish,
    diff,
    behavior: 'tired',
    tension: 45,
    roundEnergy: 0,
    fishDist: 22,
    fishMaxDist: 24,
    fishSideVel: 0,
    fishAngleOffset: 0,
    totalRounds: 2,
    lakeRadius: 56,
    pullLeft: false,
    pullRight: false,
    reelHeld: true,
  });
  assert.ok(centerOnly.fishDist < 22, 'center RECOGER during tired must pull fish closer');
  assert.equal(centerOnly.reelingActive, true);
});

test('holding counter-pull blindly climbs tension toward snap, and fish stamina never regenerates', () => {
  const diff = computeEffectiveFishingDifficulty(commonFish, 'cana-bambu', 'anzuelo-hierro');
  let tension = 42;
  for (let i = 0; i < 60; i++) {
    const out = stepFishingFight({
      dt: 0.05,
      elapsed: i * 0.05,
      species: commonFish,
      diff,
      behavior: 'dart_left',
      tension,
      roundEnergy: 100,
      fishDist: 20,
      fishMaxDist: 24,
      fishSideVel: 0,
      fishAngleOffset: 0,
      totalRounds: 2,
      lakeRadius: 56,
      pullLeft: false,
      pullRight: true, // counter-pull!
      reelHeld: false,
    });
    tension = out.tension;
  }
  assert.ok(tension >= 95, `blind continuous counter-pull must threaten snap, got ${tension}`);

  const wrong = stepFishingFight({
    dt: 0.5,
    elapsed: 1.0,
    species: commonFish,
    diff,
    behavior: 'dart_left',
    tension: 40,
    roundEnergy: 60,
    fishDist: 20,
    fishMaxDist: 24,
    fishSideVel: 0,
    fishAngleOffset: 0,
    totalRounds: 2,
    lakeRadius: 56,
    pullLeft: true, // wrong side!
    pullRight: false,
    reelHeld: false,
  });
  assert.equal(wrong.roundEnergy, 60, 'pulling same side must never regenerate fish fatigue energy');
  assert.ok(wrong.fishDist > 20, 'pulling same side lets fish gain distance');

  const idle = stepFishingFight({
    dt: 1.0,
    elapsed: 1.2,
    species: commonFish,
    diff,
    behavior: 'dart_right',
    tension: 45,
    roundEnergy: 42,
    fishDist: 20,
    fishMaxDist: 24,
    fishSideVel: 0,
    fishAngleOffset: 0,
    totalRounds: 2,
    lakeRadius: 56,
    pullLeft: false,
    pullRight: false,
    reelHeld: false,
  });
  assert.equal(idle.roundEnergy, 42, 'idle wait must never regenerate fish fatigue energy');

  const surge = stepFishingFight({
    dt: 1.0,
    elapsed: 1.4,
    species: commonFish,
    diff,
    behavior: 'surge',
    tension: 45,
    roundEnergy: 35,
    fishDist: 20,
    fishMaxDist: 24,
    fishSideVel: 0,
    fishAngleOffset: 0,
    totalRounds: 2,
    lakeRadius: 56,
    pullLeft: true,
    pullRight: false,
    reelHeld: false,
  });
  assert.equal(surge.roundEnergy, 35, 'surge must never regenerate fish fatigue energy');
});

