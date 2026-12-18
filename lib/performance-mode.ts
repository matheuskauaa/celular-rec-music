export type PerformancePref = 'auto' | 'lite' | 'ultra';
export type EffectivePerfMode = 'lite' | 'ultra';

export const PERF_MODE_STORAGE_KEY = 'rec-music-perf-mode-v1';
export const PERF_MODE_CHANGE_EVENT = 'rec-music-perf-mode-change';

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

interface NavigatorPerfLike {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  connection?: NetworkInformationLike;
  userAgent?: string;
}

export function detectDevicePerfMode(): EffectivePerfMode {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'ultra';
  }

  const nav = navigator as Navigator & NavigatorPerfLike;
  const ua = (nav.userAgent || '').toLowerCase();

  // Smart TVs / low-power embedded browsers
  const isSmartTv =
    /smart-tv|smarttv|tizen|web0s|webos|netcast|bravia|appletv|crkey|aft[a-z0-9]|hbbtv|viera|hisense|philips.*tv|roku/i.test(
      ua
    );
  if (isSmartTv) return 'lite';

  // User prefers reduced motion in OS
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 'lite';
    }
  } catch {
    // Ignore matchMedia errors
  }

  // Slow network or Data Saver mode
  const conn = nav.connection;
  if (conn?.saveData) return 'lite';
  if (
    conn?.effectiveType &&
    ['slow-2g', '2g', '3g'].includes(conn.effectiveType.toLowerCase())
  ) {
    return 'lite';
  }

  // Real hardware capability signals (no hardcoded device model lists)
  const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const cores =
    typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null;

  let weakSignals = 0;
  if (mem !== null && mem <= 3) weakSignals += 2;
  else if (mem !== null && mem <= 4) weakSignals += 1;

  if (cores !== null && cores <= 2) weakSignals += 2;
  else if (cores !== null && cores <= 4) weakSignals += 1;

  if (weakSignals >= 2) return 'lite';
  return 'ultra';
}

export function readPerformancePref(): PerformancePref {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = localStorage.getItem(PERF_MODE_STORAGE_KEY);
    if (raw === 'lite' || raw === 'ultra' || raw === 'auto') return raw;
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

export function resolveEffectivePerfMode(pref?: PerformancePref): EffectivePerfMode {
  const activePref = pref ?? readPerformancePref();
  if (activePref === 'lite') return 'lite';
  if (activePref === 'ultra') return 'ultra';
  return detectDevicePerfMode();
}

export function savePerformancePref(pref: PerformancePref): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PERF_MODE_STORAGE_KEY, pref);
    applyPerfModeToDocument(resolveEffectivePerfMode(pref));
    window.dispatchEvent(new Event(PERF_MODE_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function applyPerfModeToDocument(mode: EffectivePerfMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.perfMode = mode;
}

export function subscribePerformanceChange(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(PERF_MODE_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(PERF_MODE_CHANGE_EVENT, callback);
  };
}
