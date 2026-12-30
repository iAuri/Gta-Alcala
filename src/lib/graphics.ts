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

export function computeTargetPixelRatio(
  isSoftwareGl: boolean,
  mode: GraphicsQualityMode = currentMode,
): number {
  if (isSoftwareGl) return 1;
  const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  if (mode === 'sharp') {
    return Math.min(nativeDpr, 2.25);
  }
  if (mode === 'performance') {
    return Math.min(nativeDpr, 1.25);
  }
  return Math.min(nativeDpr, 1.65);
}
