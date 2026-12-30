export type FishingLakeMood = 'day' | 'rain' | 'night';

export interface FishingLakeMoodInput {
  rainIntensity: number;
  weatherPhase: 'clear' | 'cloudy' | 'rain' | 'storm';
  /** 0 = full daylight (streetlamps off), 1 = dusk/night (streetlamps on). */
  lampFactor: number;
}

export const LAKE_RAIN_THRESHOLD = 0.12;
export const LAKE_NIGHT_LAMP_THRESHOLD = 0.45;

/**
 * Resolves the 3-mode visual atmosphere for the Fishing Lake:
 * - 'rain' when the synchronized world weather is raining/storming.
 * - 'night' when game streetlamps are switched on (and it is not raining).
 * - 'day' otherwise (preserves the exact original daytime shaders, light & colors).
 */
export function resolveFishingLakeMood(input: FishingLakeMoodInput): FishingLakeMood {
  const rain = Number.isFinite(input.rainIntensity) ? input.rainIntensity : 0;
  if (
    rain >= LAKE_RAIN_THRESHOLD ||
    input.weatherPhase === 'rain' ||
    input.weatherPhase === 'storm'
  ) {
    return 'rain';
  }
  const lamp = Number.isFinite(input.lampFactor) ? input.lampFactor : 0;
  if (lamp >= LAKE_NIGHT_LAMP_THRESHOLD) {
    return 'night';
  }
  return 'day';
}
