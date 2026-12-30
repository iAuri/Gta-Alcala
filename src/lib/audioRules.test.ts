import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getEffectiveMapRainIntensity,
  isOutdoorMapAudioScene,
  shouldPlayMapAmbientAudio,
  shouldPlayMapThunder,
  shouldPlayMapWeatherAudio,
} from './audioRules.ts';

test('allows weather audio only on outdoor main-map scenes', () => {
  for (const scene of ['map', 'map-nature', 'map-beach', 'map-ranch', 'map-feria']) {
    assert.equal(isOutdoorMapAudioScene(scene), true, `expected ${scene} to be outdoor`);
    assert.equal(shouldPlayMapWeatherAudio(true, scene, false), true);
  }
});

test('blocks rain and thunder inside mine, submarine, fishing, hunting, temple, interiors, and silent scenes', () => {
  const blocked = [
    null,
    undefined,
    'mine',
    'submarine',
    'fishing',
    'hunting',
    'pine-temple',
    'church',
    'lounge',
    'salon',
    'shop',
    'mercadona',
    'fairground',
    'surf',
    'highway',
    'platformer',
    'safehouse',
    'silent',
  ];
  for (const scene of blocked) {
    assert.equal(isOutdoorMapAudioScene(scene), false, `expected ${String(scene)} to block outdoor audio`);
    assert.equal(shouldPlayMapWeatherAudio(true, scene, false), false);
    assert.equal(getEffectiveMapRainIntensity(true, scene, 0.9, false), 0);
    assert.equal(shouldPlayMapAmbientAudio(true, true, scene, 'night', false), false);
  }
});

test('immediately zeroes rain and blocks thunder whenever game sound is muted', () => {
  assert.equal(shouldPlayMapWeatherAudio(false, 'map', false), false);
  assert.equal(getEffectiveMapRainIntensity(false, 'map', 1.0, false), 0);
  assert.equal(getEffectiveMapRainIntensity(false, 'map-ranch', 0.65, false), 0);
  assert.equal(shouldPlayMapAmbientAudio(false, true, 'map', 'day', false), false);
  assert.equal(shouldPlayMapAmbientAudio(true, false, 'map', 'night', false), false);
});

test('blocks weather audio while tab is hidden and clamps outdoor rain intensity to [0, 1]', () => {
  assert.equal(shouldPlayMapWeatherAudio(true, 'map', true), false);
  assert.equal(getEffectiveMapRainIntensity(true, 'map', 0.8, true), 0);
  assert.equal(getEffectiveMapRainIntensity(true, 'map', 1.6, false), 1);
  assert.equal(getEffectiveMapRainIntensity(true, 'map', -0.4, false), 0);
  assert.equal(getEffectiveMapRainIntensity(true, 'map', 0.55, false), 0.55);
  assert.equal(getEffectiveMapRainIntensity(true, 'map', Number.NaN, false), 0);
});

test('blocks queued thunder when AudioContext is suspended, stale, or during map return grace window', () => {
  const now = 100_000;
  assert.equal(
    shouldPlayMapThunder({ soundEnabled: true, scene: 'map', audioRunning: false, nowMs: now }),
    false,
  );
  assert.equal(
    shouldPlayMapThunder({
      soundEnabled: true,
      scene: 'map',
      audioRunning: true,
      nowMs: now,
      mapGraceUntilMs: now + 1500,
    }),
    false,
  );
  assert.equal(
    shouldPlayMapThunder({
      soundEnabled: true,
      scene: 'map',
      audioRunning: true,
      nowMs: now,
      strikeTriggeredAtMs: now - 4000,
    }),
    false,
  );
  assert.equal(
    shouldPlayMapThunder({
      soundEnabled: true,
      scene: 'fishing',
      audioRunning: true,
      nowMs: now,
      strikeTriggeredAtMs: now - 200,
    }),
    false,
  );
  assert.equal(
    shouldPlayMapThunder({
      soundEnabled: true,
      scene: 'map',
      audioRunning: true,
      nowMs: now,
      mapGraceUntilMs: now - 10,
      strikeTriggeredAtMs: now - 300,
    }),
    true,
  );
});
