import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCarLightMood } from './carLights3D.ts';
import {
  LOST_FOREST_CULL_BOUNDS,
  drainWarmupQueueBatch,
  evaluateVisibleSectors,
  extractUniqueTexturesFromTree,
  isWithinCullRadiusSq,
} from './worldCulling.ts';
import { computeTargetPixelRatio, shouldRenderPacedFrame } from '../lib/graphics.ts';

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

test('computeTargetPixelRatio caps mobile QHD+ fillrate safely while keeping desktop crisp', () => {
  assert.equal(computeTargetPixelRatio(true, 'sharp', true, 3), 1);
  assert.equal(computeTargetPixelRatio(false, 'auto', true, 3.5), 1.5);
  assert.equal(computeTargetPixelRatio(false, 'sharp', true, 3.5), 2.0);
  assert.equal(computeTargetPixelRatio(false, 'performance', true, 3.5), 1.0);
  assert.equal(computeTargetPixelRatio(false, 'auto', false, 3), 1.65);
  assert.equal(computeTargetPixelRatio(false, 'sharp', false, 3), 2.25);
  assert.equal(computeTargetPixelRatio(false, 'performance', false, 2), 1.25);
});

test('shouldRenderPacedFrame paces 120Hz mobile ticks cleanly to 60 FPS without dropping 60Hz vsync', () => {
  assert.equal(shouldRenderPacedFrame(0, 100, 60), true);
  // 120Hz intermediate tick (~8.3ms later) is skipped cleanly
  assert.equal(shouldRenderPacedFrame(100, 108.3, 60), false);
  // Next 120Hz tick (~16.6ms later) renders smoothly
  assert.equal(shouldRenderPacedFrame(100, 116.6, 60), true);
  // Slight 60Hz vsync jitter (~15.5ms) still renders so alternate frames aren't dropped
  assert.equal(shouldRenderPacedFrame(100, 115.5, 60), true);
});

test('extractUniqueTexturesFromTree deduplicates textures across nested materials', () => {
  const tMap = { id: 'map', isTexture: true };
  const tBump = { id: 'bump', isTexture: true };
  const tEmissive = { id: 'emissive', isTexture: true };
  const tRough = { id: 'rough', isTexture: true };
  const root = {
    children: [
      { material: { map: tMap, bumpMap: tBump } },
      {
        material: [
          { map: tMap, emissiveMap: tEmissive },
          { roughnessMap: tRough },
        ],
      },
    ],
  };

  const extracted = extractUniqueTexturesFromTree([root]);
  assert.deepEqual(extracted, [tMap, tBump, tEmissive, tRough]);
});

test('drainWarmupQueueBatch enforces count and time budgets while skipping duplicates', () => {
  const t1 = { id: 1 };
  const t2 = { id: 2 };
  const t3 = { id: 3 };
  const queue = [t1, t1, t2, t3];
  const warmed = new Set<typeof t1>();
  const uploaded: number[] = [];
  let fakeClock = 0;

  const first = drainWarmupQueueBatch(
    queue,
    warmed,
    (t) => {
      uploaded.push(t.id);
      fakeClock += 3;
    },
    3,
    2.5,
    () => fakeClock,
  );
  // Stops early once fakeClock hits 3ms >= 2.5ms budget
  assert.equal(first, 1);
  assert.deepEqual(uploaded, [1]);

  const second = drainWarmupQueueBatch(
    queue,
    warmed,
    (t) => {
      uploaded.push(t.id);
      fakeClock += 1;
    },
    4,
    5,
    () => fakeClock,
  );
  assert.equal(second, 2);
  assert.deepEqual(uploaded, [1, 2, 3]);
  assert.equal(queue.length, 0);
});

test('LOST_FOREST_CULL_BOUNDS keeps the east roundabout route visible south of the roundabout while culling in Alcala', () => {
  const worldScale = 0.08;
  const cx = LOST_FOREST_CULL_BOUNDS.x * worldScale;
  const cz = LOST_FOREST_CULL_BOUNDS.y * worldScale;
  const r = LOST_FOREST_CULL_BOUNDS.radius;

  const isVisibleAt = (mx: number, my: number) =>
    isWithinCullRadiusSq(mx * worldScale, my * worldScale, cx, cz, r);

  // Roundabout after exiting the sea (-1215, 970) and moving south below it
  assert.equal(isVisibleAt(-1215, 970), true);
  assert.equal(isVisibleAt(-1215, 1050), true);
  assert.equal(isVisibleAt(-1215, 1480), true);
  // Jerez north roundabout, west trailhead, and portal itself
  assert.equal(isVisibleAt(-2240, 460), true);
  assert.equal(isVisibleAt(-2505, -20), true);
  assert.equal(isVisibleAt(-2240, -415), true);
  // Still culled when standing across the sea in Alcalá center
  assert.equal(isVisibleAt(950, 720), false);
});

