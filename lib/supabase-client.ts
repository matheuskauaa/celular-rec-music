'use client';

import { useEffect, useState, useCallback, useSyncExternalStore } from 'react';
import { WorshipSession } from './worship-data';
import {
  ContinueListeningEntry,
  LocalFavoriteEntry,
  applyAccountSettingsLocally,
  clearWhatsappAccountSession,
  detectDeviceTypeLabel,
  getOrCreateDeviceId,
  isWhatsappAccountLoggedIn,
  markOnboardingV2Done,
  normalizeListeningPosition,
  readCurrentLocalSettings,
  readLocalContinueListening,
  readLocalDeviceName,
  readLocalFavorites,
  readLocalListenStats,
  readLocalUserPhone,
  replaceLocalContinueListening,
  replaceLocalFavorites,
  replaceLocalListenStats,
  saveLocalDeviceName,
  saveLocalUserPhone,
  setActiveDeviceId,
  subscribeListeningChanges,
  toggleLocalFavorite,
} from './listening-store';
import {
  AccountSettingsPayload,
  formatPhoneDisplay,
} from './whatsapp-account-utils';

export interface CloudUserProfile {
  device_id: string;
  device_name: string;
  device_type: string;
  phone_number?: string;
  ip_address: string;
  total_listen_seconds: number;
  total_plays: number;
  created_at?: string;
  updated_at?: string;
}

export interface WhatsappLoginResult {
  ok: boolean;
  isExisting?: boolean;
  accountId?: string;
  phoneNumber?: string;
  formattedPhone?: string;
  displayName?: string;
  error?: string;
}

export interface CloudFavoriteRow {
  device_id?: string;
  slug: string;
  title?: string;
  singer?: string;
  image_url?: string;
  created_at: string;
}

export interface CloudListeningRow {
  device_id?: string;
  slug: string;
  title?: string;
  singer?: string;
  image_url?: string;
  position_sec: number;
  duration_sec: number;
  play_count: number;
  listen_seconds: number;
  updated_at: string;
}

export const CLOUD_ACCOUNT_CHANGE_EVENT = 'rec-music-cloud-account-change';

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export async function toggleCloudFavorite(
  _deviceIdUnused: string,
  session: WorshipSession,
  _currentlyFavoriteUnused?: boolean
): Promise<boolean> {
  const deviceId = getOrCreateDeviceId();
  const title = session.titleParts.join(' + ');
  const singer = session.ministry?.name || 'Ministério';
  const imageUrl = session.ministry?.imageUrl || '';

  const localRes = toggleLocalFavorite({
    slug: session.slug,
    title,
    singer,
    image_url: imageUrl,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CLOUD_ACCOUNT_CHANGE_EVENT));
  }

  try {
    await fetch('/api/device/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'toggle_favorite',
        deviceId,
        deviceName: readLocalDeviceName(),
        deviceType: detectDeviceTypeLabel(),
        favorite: {
          slug: session.slug,
          title,
          singer,
          imageUrl,
          remove: !localRes.isFavorite,
        },
      }),
      keepalive: true,
    });
  } catch {
    // Local favorites already updated immediately
  }

  return localRes.isFavorite;
}

export async function renameDeviceProfile(newName: string): Promise<string> {
  const saved = saveLocalDeviceName(newName);
  const deviceId = getOrCreateDeviceId();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CLOUD_ACCOUNT_CHANGE_EVENT));
  }

  try {
    await fetch('/api/device/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'rename',
        deviceId,
        deviceName: saved,
        deviceType: detectDeviceTypeLabel(),
      }),
    });
  } catch {
    // Saved locally even if offline
  }
  return saved;
}

export async function syncCloudListeningProgress(params: {
  userId?: string;
  slug: string;
  title: string;
  singer: string;
  imageUrl?: string;
  positionSec: number;
  durationSec: number;
  deltaSeconds: number;
  incrementPlay: boolean;
}): Promise<boolean> {
  const deviceId = params.userId || getOrCreateDeviceId();
  if (!deviceId) return false;

  const normalized = normalizeListeningPosition(
    params.positionSec,
    params.durationSec
  );

  try {
    const res = await fetch('/api/device/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'sync_progress',
        deviceId,
        deviceName: readLocalDeviceName(),
        deviceType: detectDeviceTypeLabel(),
        progress: {
          slug: params.slug,
          title: params.title,
          singer: params.singer,
          imageUrl: params.imageUrl || '',
          positionSec: normalized.positionSec,
          durationSec: normalized.durationSec,
          deltaSeconds: Math.max(0, Math.round(params.deltaSeconds)),
          incrementPlay: params.incrementPlay,
        },
      }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function loginWithWhatsappAccount(
  rawPhone: string
): Promise<WhatsappLoginResult> {
  const previousDeviceId = getOrCreateDeviceId();
  const currentLocalName = readLocalDeviceName();
  const hasRealLocalName =
    Boolean(currentLocalName) &&
    currentLocalName !== detectDeviceTypeLabel() &&
    currentLocalName !== 'Meu Dispositivo';

  try {
    const res = await fetch('/api/account/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'login',
        phone: rawPhone,
        previousDeviceId,
        displayName: hasRealLocalName ? currentLocalName : undefined,
        deviceType: detectDeviceTypeLabel(),
        settings: readCurrentLocalSettings(),
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      isExisting?: boolean;
      accountId?: string;
      phoneNumber?: string;
      formattedPhone?: string;
      profile?: CloudUserProfile;
      settings?: AccountSettingsPayload;
      favorites?: CloudFavoriteRow[];
      progress?: CloudListeningRow[];
    };

    if (!res.ok || !data.ok || !data.accountId || !data.phoneNumber) {
      return {
        ok: false,
        error: data.error || 'Não foi possível validar esse número de WhatsApp.',
      };
    }

    // Switch active account identity to this WhatsApp account
    setActiveDeviceId(data.accountId);
    saveLocalUserPhone(data.phoneNumber);

    if (data.profile?.device_name) {
      saveLocalDeviceName(data.profile.device_name);
    }

    if (data.isExisting) {
      // Load saved settings, favorites, progress, and stats from the account
      const nextFavs: LocalFavoriteEntry[] = Array.isArray(data.favorites)
        ? data.favorites.map((f) => ({
            slug: f.slug,
            title: f.title,
            singer: f.singer,
            image_url: f.image_url,
            created_at: f.created_at,
          }))
        : [];
      replaceLocalFavorites(nextFavs);

      const nextProg: ContinueListeningEntry[] = Array.isArray(data.progress)
        ? data.progress.map((row) => {
            const norm = normalizeListeningPosition(
              Number(row.position_sec || 0),
              Math.max(1, Number(row.duration_sec || 1))
            );
            return {
              slug: row.slug,
              title: row.title || row.slug,
              singer: row.singer || 'Ministério',
              imageUrl: row.image_url || undefined,
              positionSec: norm.positionSec,
              durationSec: norm.durationSec,
              playCount: Math.max(1, Number(row.play_count || 1)),
              listenSeconds: Math.max(0, Number(row.listen_seconds || 0)),
              updatedAt: row.updated_at || new Date().toISOString(),
            };
          })
        : [];
      replaceLocalContinueListening(nextProg);

      replaceLocalListenStats({
        totalListenSeconds: Number(data.profile?.total_listen_seconds || 0),
        totalPlays: Number(data.profile?.total_plays || 0),
      });

      if (data.settings) {
        applyAccountSettingsLocally(data.settings);
      }
      markOnboardingV2Done();
    } else if (data.settings) {
      applyAccountSettingsLocally(data.settings);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CLOUD_ACCOUNT_CHANGE_EVENT));
    }

    return {
      ok: true,
      isExisting: Boolean(data.isExisting),
      accountId: data.accountId,
      phoneNumber: data.phoneNumber,
      formattedPhone: data.formattedPhone || formatPhoneDisplay(data.phoneNumber),
      displayName: data.profile?.device_name,
    };
  } catch {
    return {
      ok: false,
      error: 'Sem conexão com o servidor. Tente novamente.',
    };
  }
}

export async function syncAccountSettings(
  settings: AccountSettingsPayload
): Promise<void> {
  const deviceId = getOrCreateDeviceId();
  if (!deviceId.startsWith('wa-')) return;
  try {
    await fetch('/api/account/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save_settings',
        accountId: deviceId,
        phone: readLocalUserPhone(),
        settings,
      }),
      keepalive: true,
    });
  } catch {
    // Saved locally even if offline
  }
}

export function logoutWhatsappAccount(): void {
  clearWhatsappAccountSession();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CLOUD_ACCOUNT_CHANGE_EVENT));
  }
}

export function useSupabaseAccount(options?: { deferSyncMs?: number }) {
  const deferSyncMs = options?.deferSyncMs ?? 0;

  const [cloudProfile, setCloudProfile] = useState<CloudUserProfile | null>(null);
  const [cloudFavorites, setCloudFavorites] = useState<CloudFavoriteRow[] | null>(
    null
  );
  const [cloudProgress, setCloudProgress] = useState<CloudListeningRow[] | null>(
    null
  );
  const [detectedIp, setDetectedIp] = useState<string>('');
  const [cloudConfigured, setCloudConfigured] = useState<boolean>(
    isSupabaseConfigured()
  );

  const localFavoritesRaw = useSyncExternalStore(
    subscribeListeningChanges,
    () => JSON.stringify(readLocalFavorites()),
    () => '[]'
  );

  const localContinueRaw = useSyncExternalStore(
    subscribeListeningChanges,
    () => JSON.stringify(readLocalContinueListening()),
    () => '[]'
  );

  const localStatsRaw = useSyncExternalStore(
    subscribeListeningChanges,
    () => JSON.stringify(readLocalListenStats()),
    () => '{"totalListenSeconds":0,"totalPlays":0}'
  );

  const deviceId = useSyncExternalStore(
    subscribeListeningChanges,
    () => getOrCreateDeviceId(),
    () => ''
  );

  const deviceName = useSyncExternalStore(
    subscribeListeningChanges,
    () => readLocalDeviceName(),
    () => 'Meu Dispositivo'
  );

  const isWhatsappLoggedIn = useSyncExternalStore(
    subscribeListeningChanges,
    () => isWhatsappAccountLoggedIn(),
    () => false
  );

  const userPhone = useSyncExternalStore(
    subscribeListeningChanges,
    () => readLocalUserPhone(),
    () => ''
  );

  const localFavorites: LocalFavoriteEntry[] = (() => {
    try {
      return JSON.parse(localFavoritesRaw) as LocalFavoriteEntry[];
    } catch {
      return [];
    }
  })();

  const localContinue: ContinueListeningEntry[] = (() => {
    try {
      return JSON.parse(localContinueRaw) as ContinueListeningEntry[];
    } catch {
      return [];
    }
  })();

  const localStats = (() => {
    try {
      return JSON.parse(localStatsRaw) as {
        totalListenSeconds: number;
        totalPlays: number;
      };
    } catch {
      return { totalListenSeconds: 0, totalPlays: 0 };
    }
  })();

  const refresh = useCallback(async () => {
    const id = getOrCreateDeviceId();
    if (!id) return;
    try {
      const res = await fetch(
        `/api/device/sync?deviceId=${encodeURIComponent(id)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        configured?: boolean;
        ipAddress?: string;
        profile?: CloudUserProfile | null;
        settings?: AccountSettingsPayload | null;
        favorites?: CloudFavoriteRow[];
        progress?: CloudListeningRow[];
      };

      setCloudConfigured(Boolean(data.configured));
      if (data.ipAddress) setDetectedIp(data.ipAddress);

      if (data.profile) {
        setCloudProfile(data.profile);
        if (
          data.profile.device_name &&
          data.profile.device_name !== readLocalDeviceName()
        ) {
          saveLocalDeviceName(data.profile.device_name);
        }
      }

      if (id.startsWith('wa-') && data.settings) {
        applyAccountSettingsLocally(data.settings);
      }

      if (Array.isArray(data.favorites) && data.favorites.length > 0) {
        // Merge cloud and local favorites without losing local clicks
        const currentLocal = readLocalFavorites();
        const mergedMap = new Map<string, LocalFavoriteEntry>();
        for (const f of data.favorites) {
          mergedMap.set(f.slug, {
            slug: f.slug,
            title: f.title,
            singer: f.singer,
            image_url: f.image_url,
            created_at: f.created_at,
          });
        }
        for (const f of currentLocal) {
          mergedMap.set(f.slug, f);
        }
        const merged = Array.from(mergedMap.values());
        setCloudFavorites(merged);
        replaceLocalFavorites(merged);
      } else {
        setCloudFavorites(null);
      }

      if (Array.isArray(data.progress) && data.progress.length > 0) {
        setCloudProgress(data.progress);
        const currentLocalProg = readLocalContinueListening();
        const mergedProg = new Map<string, ContinueListeningEntry>();
        for (const row of data.progress) {
          const norm = normalizeListeningPosition(
            Number(row.position_sec || 0),
            Math.max(1, Number(row.duration_sec || 1))
          );
          mergedProg.set(row.slug, {
            slug: row.slug,
            title: row.title || row.slug,
            singer: row.singer || 'Ministério',
            imageUrl: row.image_url || undefined,
            positionSec: norm.positionSec,
            durationSec: norm.durationSec,
            playCount: Math.max(1, Number(row.play_count || 1)),
            listenSeconds: Math.max(0, Number(row.listen_seconds || 0)),
            updatedAt: row.updated_at || new Date().toISOString(),
          });
        }
        for (const loc of currentLocalProg) {
          const prev = mergedProg.get(loc.slug);
          if (
            !prev ||
            new Date(loc.updatedAt || 0).getTime() >=
              new Date(prev.updatedAt || 0).getTime()
          ) {
            mergedProg.set(loc.slug, loc);
          }
        }
        replaceLocalContinueListening(Array.from(mergedProg.values()));
      } else {
        setCloudProgress(null);
      }
    } catch {
      // Offline / transient network error — keep local state seamlessly
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) {
        void refresh();
      }
    }, deferSyncMs);

    const onExternalRefresh = () => {
      if (active) {
        void refresh();
      }
    };
    window.addEventListener(CLOUD_ACCOUNT_CHANGE_EVENT, onExternalRefresh);

    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener(CLOUD_ACCOUNT_CHANGE_EVENT, onExternalRefresh);
    };
  }, [deferSyncMs, refresh]);

  const effectiveProfile: CloudUserProfile = cloudProfile || {
    device_id: deviceId,
    device_name: deviceName,
    device_type: detectDeviceTypeLabel(),
    ip_address: detectedIp,
    total_listen_seconds: localStats.totalListenSeconds,
    total_plays: localStats.totalPlays,
  };

  const effectiveFavorites: CloudFavoriteRow[] =
    cloudFavorites !== null
      ? cloudFavorites
      : localFavorites.map((f) => ({
          device_id: deviceId,
          slug: f.slug,
          title: f.title,
          singer: f.singer,
          image_url: f.image_url,
          created_at: f.created_at,
        }));

  const effectiveProgress: CloudListeningRow[] =
    cloudProgress !== null
      ? cloudProgress
      : localContinue.map((c) => ({
          device_id: deviceId,
          slug: c.slug,
          title: c.title,
          singer: c.singer,
          image_url: c.imageUrl,
          position_sec: c.positionSec,
          duration_sec: c.durationSec,
          play_count: c.playCount,
          listen_seconds: c.listenSeconds,
          updated_at: c.updatedAt,
        }));

  return {
    configured: cloudConfigured,
    loading: false,
    deviceId,
    deviceName,
    userPhone,
    isWhatsappLoggedIn,
    ipAddress: cloudProfile?.ip_address || detectedIp,
    profile: effectiveProfile,
    favorites: effectiveFavorites,
    progress: effectiveProgress,
    refresh,
  };
}
