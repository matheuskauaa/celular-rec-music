export const PRES_FULLSCREEN_STORAGE_KEY = 'rec-music-presentation-fullscreen-v1';
export const PRES_FULLSCREEN_CHANGE_EVENT = 'rec-music-presentation-fullscreen-change-v1';

interface VendorFullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
}

interface VendorFullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
}

export function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as VendorFullscreenDocument;
  return (
    doc.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.mozFullScreenElement ||
    doc.msFullscreenElement ||
    null
  );
}

export async function requestAppFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (getFullscreenElement()) return true;
  const el = document.documentElement as VendorFullscreenElement | null;
  if (!el) return false;
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen();
      return true;
    }
    if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
      return true;
    }
    if (el.mozRequestFullScreen) {
      await el.mozRequestFullScreen();
      return true;
    }
    if (el.msRequestFullscreen) {
      await el.msRequestFullscreen();
      return true;
    }
  } catch {
    // Browsers/TVs may block pre-gesture fullscreen on cold load
  }
  return false;
}

export async function exitAppFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  if (!getFullscreenElement()) return;
  const doc = document as VendorFullscreenDocument;
  try {
    if (doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    } else if (doc.mozCancelFullScreen) {
      await doc.mozCancelFullScreen();
    } else if (doc.msExitFullscreen) {
      await doc.msExitFullscreen();
    }
  } catch {
    // Ignore exit errors
  }
}

export function readPresentationFullscreenPref(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (localStorage.getItem(PRES_FULLSCREEN_STORAGE_KEY) === '1') {
      return true;
    }
    return new URLSearchParams(window.location.search).get('fullscreen') === '1';
  } catch {
    return false;
  }
}

export function writePresentationFullscreenPref(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      localStorage.setItem(PRES_FULLSCREEN_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(PRES_FULLSCREEN_STORAGE_KEY);
    }

    const url = new URL(window.location.href);
    const hasParam = url.searchParams.has('fullscreen');
    if (enabled && url.searchParams.get('presentation') === '1' && !hasParam) {
      url.searchParams.set('fullscreen', '1');
      window.history.replaceState({}, '', url.toString());
    } else if (!enabled && hasParam) {
      url.searchParams.delete('fullscreen');
      window.history.replaceState({}, '', url.toString());
    }

    window.dispatchEvent(new Event(PRES_FULLSCREEN_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function subscribePresentationFullscreenPref(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(PRES_FULLSCREEN_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(PRES_FULLSCREEN_CHANGE_EVENT, callback);
  };
}

export function subscribeFullscreenChange(callback: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  document.addEventListener('fullscreenchange', callback);
  document.addEventListener('webkitfullscreenchange', callback);
  document.addEventListener('mozfullscreenchange', callback);
  document.addEventListener('MSFullscreenChange', callback);
  return () => {
    document.removeEventListener('fullscreenchange', callback);
    document.removeEventListener('webkitfullscreenchange', callback);
    document.removeEventListener('mozfullscreenchange', callback);
    document.removeEventListener('MSFullscreenChange', callback);
  };
}
