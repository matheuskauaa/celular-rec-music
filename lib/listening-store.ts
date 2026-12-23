import {
  AccountSettingsPayload,
  isValidPhoneDigits,
  normalizePhoneDigits,
  sanitizeAccountSettings,
} from './whatsapp-account-utils';
import {
  PERF_MODE_STORAGE_KEY,
  PERF_MODE_CHANGE_EVENT,
  applyPerfModeToDocument,
  resolveEffectivePerfMode,
} from './performance-mode';
import {
  GLOBAL_THEME_STORAGE_KEY,
  GLOBAL_THEME_CHANGE_EVENT,
} from './worship-data';

export const CONTINUE_LISTENING_STORAGE_KEY = 'rec-music-continue-listening-v1';
export const LISTEN_STATS_STORAGE_KEY = 'rec-music-listen-stats-v1';
export const FAVORITES_STORAGE_KEY = 'rec-music-favorites-v1';
export const DEVICE_ID_STORAGE_KEY = 'rec-music-device-id-v1';
export const DEVICE_NAME_STORAGE_KEY = 'rec-music-device-name-v1';
export const ACCOUNT_NAME_PROMPT_DONE_KEY = 'rec-music-account-name-prompt-done-v1';
export const ONBOARDING_V2_DONE_KEY = 'rec-music-onboarding-v2-done';
export const PREFERRED_SINGERS_STORAGE_KEY = 'rec-music-preferred-singers-v1';
export const USER_PHONE_STORAGE_KEY = 'rec-music-user-phone-v1';
export const QUALIFIED_LISTEN_SECONDS = 30;
export const LISTENING_CHANGE_EVENT = 'rec-music-listening-change';

export interface ContinueListeningEntry {
  slug: string;
  title: string;
  singer: string;
  badgeLabel?: string;
  imageUrl?: string;
  positionSec: number;
  durationSec: number;
  playCount: number;
  listenSeconds: number;
  updatedAt: string;
}

export interface LocalListenStats {
  totalListenSeconds: number;
  totalPlays: number;
}

export interface LocalFavoriteEntry {
  slug: string;
  title?: string;
  singer?: string;
  image_url?: string;
  created_at: string;
}

export const NEAR_END_COMPLETION_THRESHOLD_SEC = 10;

export function detectDeviceTypeLabel(): string {
  if (typeof navigator === 'undefined') return 'Dispositivo';
  const ua = navigator.userAgent || '';
  if (/smart-tv|smarttv|tizen|web0s|webos|bravia|appletv|crkey|aft[a-z0-9]+/i.test(ua)) {
    return 'Smart TV';
  }
  if (/iphone/i.test(ua)) return 'iPhone';
  if (/ipad/i.test(ua)) return 'iPad';
  if (/android/i.test(ua)) {
    return /mobile/i.test(ua) ? 'Celular Android' : 'Tablet / TV Android';
  }
  if (/macintosh|mac os/i.test(ua)) return 'Mac';
  if (/windows/i.test(ua)) return 'Windows PC';
  if (/linux/i.test(ua)) return 'Linux';
  return 'Navegador';
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY) || '';
    if (!existing) {
      const cookieMatch = document.cookie.match(/(?:^|;\s*)rec_device_id=([^;]+)/);
      if (cookieMatch?.[1]) {
        existing = decodeURIComponent(cookieMatch[1]);
      }
    }
    if (!existing) {
      const rnd =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      existing = `dev-${rnd}`;
    }
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, existing);
    try {
      document.cookie = `rec_device_id=${encodeURIComponent(
        existing
      )}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // Ignore cookie write issues in restricted frames
    }
    return existing;
  } catch {
    return 'dev-local-fallback';
  }
}

export function setActiveDeviceId(id: string): void {
  if (typeof window === 'undefined') return;
  const clean = id.trim();
  if (!clean) return;
  try {
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, clean);
    try {
      document.cookie = `rec_device_id=${encodeURIComponent(
        clean
      )}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // Ignore cookie write issues in restricted frames
    }
    window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function isWhatsappAccountLoggedIn(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const phoneDigits = normalizePhoneDigits(readLocalUserPhone());
    const activeId = localStorage.getItem(DEVICE_ID_STORAGE_KEY) || '';
    return isValidPhoneDigits(phoneDigits) && activeId.startsWith('wa-');
  } catch {
    return false;
  }
}

export function readLocalDeviceName(): string {
  if (typeof window === 'undefined') return 'Meu Dispositivo';
  try {
    const saved = localStorage.getItem(DEVICE_NAME_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // Ignore storage error
  }
  return detectDeviceTypeLabel();
}

export function saveLocalDeviceName(name: string): string {
  const clean = name.trim() || detectDeviceTypeLabel();
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(DEVICE_NAME_STORAGE_KEY, clean);
      window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
    } catch {
      // Ignore storage error
    }
  }
  return clean;
}

export function hasCompletedAccountNamePrompt(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(ACCOUNT_NAME_PROMPT_DONE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markAccountNamePromptDone(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACCOUNT_NAME_PROMPT_DONE_KEY, '1');
    window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
  } catch {
    // Ignore storage error
  }
}

export function readLocalUserPhone(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (localStorage.getItem(USER_PHONE_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveLocalUserPhone(phone: string): string {
  const clean = phone.trim();
  if (typeof window !== 'undefined') {
    try {
      if (clean) {
        localStorage.setItem(USER_PHONE_STORAGE_KEY, clean);
      } else {
        localStorage.removeItem(USER_PHONE_STORAGE_KEY);
      }
      window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
    } catch {
      // Ignore storage error
    }
  }
  return clean;
}

export function normalizeSingerKey(name?: string): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function readPreferredSingers(): string[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PREFERRED_SINGERS_STORAGE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return Array.from(
      new Set(
        parsed
          .filter((item): item is string => typeof item === 'string')
          .map((item) => normalizeSingerKey(item))
          .filter(Boolean)
      )
    );
  } catch {
    return null;
  }
}

export function savePreferredSingers(singers: string[]): string[] {
  const normalized = Array.from(
    new Set(singers.map((s) => normalizeSingerKey(s)).filter(Boolean))
  );
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(
        PREFERRED_SINGERS_STORAGE_KEY,
        JSON.stringify(normalized)
      );
      window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
    } catch {
      // Ignore storage error
    }
  }
  return normalized;
}

export function hasCompletedOnboardingV2(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(ONBOARDING_V2_DONE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markOnboardingV2Done(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ONBOARDING_V2_DONE_KEY, '1');
    localStorage.setItem(ACCOUNT_NAME_PROMPT_DONE_KEY, '1');
    window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
  } catch {
    // Ignore storage error
  }
}

export function isSingerAllowedByPreferences(singerName?: string): boolean {
  const prefs = readPreferredSingers();
  if (prefs === null || prefs.length === 0) return true;
  const key = normalizeSingerKey(singerName);
  if (!key) return true;
  return prefs.includes(key);
}

export function filterItemsByPreferredSingers<
  T extends { singer?: string; ministry?: { name?: string } }
>(items: T[]): T[] {
  if (items.length === 0) return items;
  const prefs = readPreferredSingers();
  if (prefs === null || prefs.length === 0) return items;
  const prefSet = new Set(prefs);
  const filtered = items.filter((item) => {
    const rawName = item.singer ?? item.ministry?.name ?? '';
    const key = normalizeSingerKey(rawName);
    return key ? prefSet.has(key) : true;
  });
  return filtered.length > 0 ? filtered : items;
}

export function readLocalFavorites(): LocalFavoriteEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LocalFavoriteEntry =>
        Boolean(item && typeof item === 'object' && typeof item.slug === 'string')
    );
  } catch {
    return [];
  }
}

export function toggleLocalFavorite(params: {
  slug: string;
  title?: string;
  singer?: string;
  image_url?: string;
}): { isFavorite: boolean; items: LocalFavoriteEntry[] } {
  const current = readLocalFavorites();
  const exists = current.some((f) => f.slug === params.slug);
  let next: LocalFavoriteEntry[];
  let isFavorite: boolean;

  if (exists) {
    next = current.filter((f) => f.slug !== params.slug);
    isFavorite = false;
  } else {
    const entry: LocalFavoriteEntry = {
      slug: params.slug,
      title: params.title || params.slug,
      singer: params.singer || 'Ministério',
      image_url: params.image_url || '',
      created_at: new Date().toISOString(),
    };
    next = [entry, ...current.filter((f) => f.slug !== params.slug)];
    isFavorite = true;
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
    } catch {
      // Ignore storage quota errors
    }
  }

  return { isFavorite, items: next };
}

export function replaceLocalFavorites(items: LocalFavoriteEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function isNearEndCompleted(
  positionSec: number,
  durationSec: number
): boolean {
  const dur = Math.max(0, Number(durationSec || 0));
  const pos = Math.max(0, Number(positionSec || 0));
  if (dur <= 0 || pos <= 0) return false;
  const thresholdStart =
    dur > NEAR_END_COMPLETION_THRESHOLD_SEC
      ? dur - NEAR_END_COMPLETION_THRESHOLD_SEC
      : dur * 0.85;
  return pos >= thresholdStart;
}

export function normalizeListeningPosition(
  positionSec: number,
  durationSec: number
): {
  positionSec: number;
  durationSec: number;
  completed: boolean;
  percent: number;
} {
  const safeDur = Math.max(1, Number(durationSec || 1));
  const safePos = Math.max(0, Math.min(safeDur, Number(positionSec || 0)));
  const completed = isNearEndCompleted(safePos, safeDur);
  const effectivePos = completed ? safeDur : safePos;
  const percent = completed
    ? 100
    : Math.max(0, Math.min(99, Math.round((effectivePos / safeDur) * 100)));
  return {
    positionSec: effectivePos,
    durationSec: safeDur,
    completed,
    percent,
  };
}

export function formatListeningDuration(totalSec: number): string {
  const clean = Math.max(0, Math.floor(totalSec));
  if (clean < 60) return `${clean}s`;
  const mins = Math.floor(clean / 60);
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
}

export function readLocalContinueListening(): ContinueListeningEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CONTINUE_LISTENING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ContinueListeningEntry =>
          Boolean(item && typeof item === 'object' && typeof item.slug === 'string')
      )
      .map((item) => {
        const norm = normalizeListeningPosition(
          item.positionSec,
          item.durationSec
        );
        return {
          ...item,
          positionSec: norm.positionSec,
          durationSec: norm.durationSec,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      );
  } catch {
    return [];
  }
}

export function readLocalListenStats(): LocalListenStats {
  if (typeof window === 'undefined') {
    return { totalListenSeconds: 0, totalPlays: 0 };
  }
  try {
    const raw = localStorage.getItem(LISTEN_STATS_STORAGE_KEY);
    if (!raw) return { totalListenSeconds: 0, totalPlays: 0 };
    const parsed = JSON.parse(raw) as Partial<LocalListenStats>;
    return {
      totalListenSeconds: Math.max(0, Number(parsed.totalListenSeconds || 0)),
      totalPlays: Math.max(0, Number(parsed.totalPlays || 0)),
    };
  } catch {
    return { totalListenSeconds: 0, totalPlays: 0 };
  }
}

export function upsertLocalListeningProgress(params: {
  slug: string;
  title: string;
  singer: string;
  badgeLabel?: string;
  imageUrl?: string;
  positionSec: number;
  durationSec: number;
  deltaListenSeconds?: number;
  incrementPlayCount?: boolean;
}): ContinueListeningEntry {
  const existingList = readLocalContinueListening();
  const prev = existingList.find((item) => item.slug === params.slug);
  const deltaSec = Math.max(0, Math.round(params.deltaListenSeconds || 0));
  const incPlay = params.incrementPlayCount ? 1 : 0;

  const normalized = normalizeListeningPosition(
    Number(params.positionSec || 0),
    Number(params.durationSec || prev?.durationSec || 1)
  );

  const entry: ContinueListeningEntry = {
    slug: params.slug,
    title: params.title,
    singer: params.singer,
    badgeLabel: params.badgeLabel || prev?.badgeLabel,
    imageUrl: params.imageUrl || prev?.imageUrl,
    positionSec: normalized.positionSec,
    durationSec: normalized.durationSec,
    playCount: Math.max(1, (prev?.playCount || 0) + incPlay),
    listenSeconds: (prev?.listenSeconds || 0) + deltaSec,
    updatedAt: new Date().toISOString(),
  };

  const nextList = [
    entry,
    ...existingList.filter((item) => item.slug !== params.slug),
  ].slice(0, 40);

  try {
    localStorage.setItem(CONTINUE_LISTENING_STORAGE_KEY, JSON.stringify(nextList));
    if (deltaSec > 0 || incPlay > 0) {
      const prevStats = readLocalListenStats();
      localStorage.setItem(
        LISTEN_STATS_STORAGE_KEY,
        JSON.stringify({
          totalListenSeconds: prevStats.totalListenSeconds + deltaSec,
          totalPlays: prevStats.totalPlays + incPlay,
        })
      );
    }
    window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors
  }

  return entry;
}

export function replaceLocalContinueListening(entries: ContinueListeningEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    const sorted = entries
      .map((entry) => {
        const norm = normalizeListeningPosition(
          entry.positionSec,
          entry.durationSec
        );
        return {
          ...entry,
          positionSec: norm.positionSec,
          durationSec: norm.durationSec,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      );
    localStorage.setItem(
      CONTINUE_LISTENING_STORAGE_KEY,
      JSON.stringify(sorted.slice(0, 40))
    );
    window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function subscribeListeningChanges(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(LISTENING_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(LISTENING_CHANGE_EVENT, callback);
  };
}

export function replaceLocalListenStats(stats: LocalListenStats): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      LISTEN_STATS_STORAGE_KEY,
      JSON.stringify({
        totalListenSeconds: Math.max(0, Number(stats.totalListenSeconds || 0)),
        totalPlays: Math.max(0, Number(stats.totalPlays || 0)),
      })
    );
    window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function readCurrentLocalSettings(): AccountSettingsPayload {
  if (typeof window === 'undefined') return {};
  const settings: AccountSettingsPayload = {};
  try {
    const prefs = readPreferredSingers();
    if (prefs && prefs.length > 0) {
      settings.preferredSingers = prefs;
    }
    const rawPerf = localStorage.getItem(PERF_MODE_STORAGE_KEY);
    if (rawPerf === 'auto' || rawPerf === 'lite' || rawPerf === 'ultra') {
      settings.perfMode = rawPerf;
    }
    const rawTheme = localStorage.getItem(GLOBAL_THEME_STORAGE_KEY);
    if (rawTheme === 'light' || rawTheme === 'dark') {
      settings.themeMode = rawTheme;
    }
    if (localStorage.getItem(ONBOARDING_V2_DONE_KEY) === '1') {
      settings.onboardingDone = true;
    }
  } catch {
    // Ignore storage errors
  }
  return settings;
}

export function applyAccountSettingsLocally(input: unknown): void {
  if (typeof window === 'undefined') return;
  const settings = sanitizeAccountSettings(input);
  try {
    if (
      Array.isArray(settings.preferredSingers) &&
      settings.preferredSingers.length > 0
    ) {
      localStorage.setItem(
        PREFERRED_SINGERS_STORAGE_KEY,
        JSON.stringify(
          Array.from(
            new Set(
              settings.preferredSingers
                .map((s) => normalizeSingerKey(s))
                .filter(Boolean)
            )
          )
        )
      );
    }
    if (settings.perfMode) {
      localStorage.setItem(PERF_MODE_STORAGE_KEY, settings.perfMode);
      applyPerfModeToDocument(resolveEffectivePerfMode(settings.perfMode));
      window.dispatchEvent(new Event(PERF_MODE_CHANGE_EVENT));
    }
    if (settings.themeMode) {
      localStorage.setItem(GLOBAL_THEME_STORAGE_KEY, settings.themeMode);
      window.dispatchEvent(new Event(GLOBAL_THEME_CHANGE_EVENT));
    }
    if (settings.onboardingDone) {
      localStorage.setItem(ONBOARDING_V2_DONE_KEY, '1');
      localStorage.setItem(ACCOUNT_NAME_PROMPT_DONE_KEY, '1');
    }
    window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function clearWhatsappAccountSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(USER_PHONE_STORAGE_KEY);
    localStorage.removeItem(DEVICE_ID_STORAGE_KEY);
    localStorage.removeItem(FAVORITES_STORAGE_KEY);
    localStorage.removeItem(CONTINUE_LISTENING_STORAGE_KEY);
    localStorage.removeItem(LISTEN_STATS_STORAGE_KEY);
    localStorage.removeItem(PREFERRED_SINGERS_STORAGE_KEY);
    localStorage.removeItem(DEVICE_NAME_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  try {
    document.cookie = 'rec_device_id=; path=/; max-age=0; SameSite=Lax';
  } catch {
    // Ignore cookie errors
  }
  window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
}

export function resetLocalProfileAndPreferences(): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith('rec-music-')) {
        // Keep admin mastering presets & performance override intact unless user edits them
        if (key === 'rec-music-mastering-presets-v1') continue;
        keysToRemove.push(key);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
    sessionStorage.clear();
  } catch {
    // Ignore storage errors
  }
  try {
    document.cookie = 'rec_device_id=; path=/; max-age=0; SameSite=Lax';
  } catch {
    // Ignore cookie errors
  }
  window.dispatchEvent(new Event(LISTENING_CHANGE_EVENT));
}

