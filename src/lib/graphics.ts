export type GraphicsQualityMode = 'auto' | 'sharp' | 'performance';

const STORAGE_KEY = 'alcala_graphics_quality_v1';

let currentMode: GraphicsQualityMode = (() => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'sharp' || raw === 'performance' || raw === 'auto') {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'auto';
})();

const listeners = new Set<() => void>();

export function getGraphicsQualityMode(): GraphicsQualityMode {
  return currentMode;
}

export function setGraphicsQualityMode(mode: GraphicsQualityMode): void {
  if (currentMode === mode) return;
  currentMode = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors
  }
  listeners.forEach((cb) => cb());
}

export function subscribeGraphicsSettings(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function isTouchMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    const uaMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
    const smallViewport = Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 920;
    return coarse || uaMobile || (touchPoints > 1 && smallViewport);
  } catch {
    return false;
  }
}

/**
 * Prevents 120Hz/144Hz gaming phones from halving the WebGL frame budget to 8.3ms
 * and thermal-throttling into violent frame-pacing stutters.
 */
export function shouldRenderPacedFrame(
  lastRenderAtMs: number,
  nowMs: number,
  maxFps: number,
): boolean {
  if (!Number.isFinite(maxFps) || maxFps <= 0) return true;
  if (lastRenderAtMs <= 0) return true;
  const minIntervalMs = 1000 / maxFps;
  // Allow tiny 1.4ms tolerance so 60Hz displays never accidentally drop alternate vsync ticks
  return nowMs - lastRenderAtMs >= minIntervalMs - 1.4;
}

export function computeTargetPixelRatio(
  isSoftwareGl: boolean,
  mode: GraphicsQualityMode = currentMode,
  isMobile = isTouchMobileDevice(),
  nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
): number {
  if (isSoftwareGl) return 1;
  const safeDpr = Math.max(1, Number.isFinite(nativeDpr) ? nativeDpr : 1);
  if (mode === 'sharp') {
    return Math.min(safeDpr, isMobile ? 2.0 : 2.25);
  }
  if (mode === 'performance') {
    return Math.min(safeDpr, isMobile ? 1.0 : 1.25);
  }
  return Math.min(safeDpr, isMobile ? 1.5 : 1.65);
}
