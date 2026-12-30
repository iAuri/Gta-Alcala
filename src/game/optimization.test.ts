import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCarLightMood } from './carLights3D.ts';
import { evaluateVisibleSectors, isWithinCullRadiusSq } from './worldCulling.ts';

test('car headlights and taillights remain clearly ON during midday and intensify at night/rain', () => {
  const dayMood = evaluateCarLightMood(0, 0);
  assert.ok(dayMood.headFlareOpacity > 0.5, 'Daytime headlight flare should stay clearly visible');
  assert.ok(dayMood.tailFlareOpacity > 0.5, 'Daytime taillight flare should stay clearly visible');
  assert.ok(dayMood.headBeamOpacity > 0.3, 'Daytime headlight beam should remain active like highway DRL/dipped beams');
  assert.ok(dayMood.frontPoolOpacity > 0.15, 'Daytime forward pool should remain visible');
  assert.ok(dayMood.rearPoolOpacity > 0.2, 'Daytime rear red glow pool should remain visible');
  assert.ok(dayMood.headEmissiveIntensity > 1.2);
  assert.ok(dayMood.tailEmissiveIntensity > 1.2);

  const nightMood = evaluateCarLightMood(1, 0);
  assert.ok(nightMood.headFlareOpacity > dayMood.headFlareOpacity);
  assert.ok(nightMood.tailFlareOpacity > dayMood.tailFlareOpacity);
  assert.ok(nightMood.headBeamOpacity > dayMood.headBeamOpacity);
  assert.ok(nightMood.frontPoolOpacity > dayMood.frontPoolOpacity);
  assert.ok(nightMood.rearPoolOpacity > dayMood.rearPoolOpacity);

  const wetNightMood = evaluateCarLightMood(1, 1);
  assert.ok(wetNightMood.frontPoolOpacity > nightMood.frontPoolOpacity);
  assert.ok(wetNightMood.rearPoolOpacity > nightMood.rearPoolOpacity);
});

test('evaluateCarLightMood clamps out-of-range and non-finite inputs safely', () => {
  const clampedLow = evaluateCarLightMood(-5, -2);
  const zero = evaluateCarLightMood(0, 0);
  assert.deepEqual(clampedLow, zero);

  const clampedHigh = evaluateCarLightMood(4, 3);
  const one = evaluateCarLightMood(1, 1);
  assert.deepEqual(clampedHigh, one);

  const safeNan = evaluateCarLightMood(Number.NaN, Number.POSITIVE_INFINITY);
  assert.deepEqual(safeNan, zero);
});

test('isWithinCullRadiusSq respects exact boundary and squared distance', () => {
  assert.equal(isWithinCullRadiusSq(0, 0, 30, 40, 50), true);
  assert.equal(isWithinCullRadiusSq(0, 0, 30, 41, 50), false);
  assert.equal(isWithinCullRadiusSq(-100, 50, -100, 50, 1), true);
});

test('evaluateVisibleSectors culls distant districts while hysteresis pad prevents boundary flicker', () => {
  const sectors = [
    { id: 'alcala_centro', wx: 0, wz: 0, radius: 140 },
    { id: 'jerez_city', wx: -220, wz: -40, radius: 150 },
    { id: 'north_sierra', wx: 15, wz: -145, radius: 120 },
  ];

  // Player near Alcalá centro: Alcalá and nearby sierra edge visible; far Jerez west side check
  const atAlcala = evaluateVisibleSectors(10, 10, sectors, 0);
  assert.equal(atAlcala.alcala_centro, true);
  assert.equal(atAlcala.jerez_city, false);

  // Hysteresis padding keeps borderline sectors mounted smoothly
  const onBorderWithoutPad = evaluateVisibleSectors(145, 0, sectors, 0);
  const onBorderWithPad = evaluateVisibleSectors(145, 0, sectors, 12);
  assert.equal(onBorderWithoutPad.alcala_centro, false);
  assert.equal(onBorderWithPad.alcala_centro, true);
});
