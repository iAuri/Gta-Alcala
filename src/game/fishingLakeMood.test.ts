import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveFishingLakeMood } from './fishingLakeMood.ts';

test('returns day on clear or cloudy daylight before streetlamps turn on', () => {
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0, weatherPhase: 'clear', lampFactor: 0 }), 'day');
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0, weatherPhase: 'cloudy', lampFactor: 0.25 }), 'day');
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0.08, weatherPhase: 'clear', lampFactor: 0.44 }), 'day');
});

test('returns night once streetlamps turn on and weather is dry', () => {
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0, weatherPhase: 'clear', lampFactor: 0.45 }), 'night');
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0, weatherPhase: 'cloudy', lampFactor: 0.85 }), 'night');
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0.05, weatherPhase: 'clear', lampFactor: 1.0 }), 'night');
});

test('prioritizes rain over both day and night when raining or storming', () => {
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0.12, weatherPhase: 'clear', lampFactor: 0 }), 'rain');
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0.72, weatherPhase: 'rain', lampFactor: 0 }), 'rain');
  assert.equal(resolveFishingLakeMood({ rainIntensity: 1.0, weatherPhase: 'storm', lampFactor: 1.0 }), 'rain');
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0, weatherPhase: 'rain', lampFactor: 0.9 }), 'rain');
  assert.equal(resolveFishingLakeMood({ rainIntensity: 0, weatherPhase: 'storm', lampFactor: 0.2 }), 'rain');
});

test('handles NaN values safely by defaulting to day', () => {
  assert.equal(
    resolveFishingLakeMood({ rainIntensity: Number.NaN, weatherPhase: 'clear', lampFactor: Number.NaN }),
    'day',
  );
});
