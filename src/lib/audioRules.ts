/**
 * Pure gating rules deciding when outdoor map rain, thunder, and wind/cricket
 * ambience are allowed to play.
 */
export const OUTDOOR_MAP_AUDIO_SCENES = new Set<string>([
  'map',
  'map-nature',
  'map-beach',
  'map-ranch',
  'map-feria',
]);

export const MAX_THUNDER_STRIKE_AGE_MS = 2500;
export const MAP_RETURN_THUNDER_GRACE_MS = 2600;

/** Returns true only when the active audio scene is an outdoor main-map zone. */
export function isOutdoorMapAudioScene(scene: string | null | undefined): boolean {
  if (!scene) return false;
  return OUTDOOR_MAP_AUDIO_SCENES.has(scene);
}

/** Returns true only if unmuted AND inside an outdoor main-map scene. */
export function shouldPlayMapWeatherAudio(
  soundEnabled: boolean,
  scene: string | null | undefined,
  hidden = false,
): boolean {
  if (!soundEnabled || hidden) return false;
  return isOutdoorMapAudioScene(scene);
}

export interface MapThunderGateInput {
  soundEnabled: boolean;
  scene: string | null | undefined;
  hidden?: boolean;
  audioRunning: boolean;
  nowMs: number;
  strikeTriggeredAtMs?: number;
  mapGraceUntilMs?: number;
}

/**
 * Blocks thunder when muted, hidden, inside interiors/activities, while the
 * AudioContext is suspended (preventing queued bursts on unlock), during the
 * short grace period after entering/returning to the map, or for stale strikes.
 */
export function shouldPlayMapThunder(input: MapThunderGateInput): boolean {
  if (!input.audioRunning) return false;
  if (!shouldPlayMapWeatherAudio(input.soundEnabled, input.scene, Boolean(input.hidden))) {
    return false;
  }
  if (typeof input.mapGraceUntilMs === 'number' && input.nowMs < input.mapGraceUntilMs) {
    return false;
  }
  if (typeof input.strikeTriggeredAtMs === 'number' && Number.isFinite(input.strikeTriggeredAtMs)) {
    const ageMs = input.nowMs - input.strikeTriggeredAtMs;
    if (ageMs > MAX_THUNDER_STRIKE_AGE_MS || ageMs < -MAX_THUNDER_STRIKE_AGE_MS) {
      return false;
    }
  }
  return true;
}

/** Computes the effective rain ambience intensity (0 when muted, hidden, or indoors/in an activity). */
export function getEffectiveMapRainIntensity(
  soundEnabled: boolean,
  scene: string | null | undefined,
  desiredIntensity: number,
  hidden = false,
): number {
  if (!shouldPlayMapWeatherAudio(soundEnabled, scene, hidden)) return 0;
  if (!Number.isFinite(desiredIntensity)) return 0;
  return Math.max(0, Math.min(1, desiredIntensity));
}

/** Returns true only when unmuted, music enabled, visible, and inside an outdoor map scene. */
export function shouldPlayMapAmbientAudio(
  soundEnabled: boolean,
  musicEnabled: boolean,
  scene: string | null | undefined,
  phase: string | null | undefined,
  hidden = false,
): boolean {
  if (!phase || !soundEnabled || !musicEnabled || hidden) return false;
  return isOutdoorMapAudioScene(scene);
}
