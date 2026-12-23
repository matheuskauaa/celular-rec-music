import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import {
  DEVICE_ID_PATTERN,
  AccountSettingsPayload,
  formatPhoneDisplay,
  isValidPhoneDigits,
  normalizePhoneDigits,
  phoneToAccountId,
  sanitizeAccountSettings,
} from '@/lib/whatsapp-account-utils';
import {
  getStoredWhatsappAccount,
  updateStoredAccountSettings,
  upsertStoredWhatsappAccount,
} from '@/lib/whatsapp-accounts-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  return (
    req.headers.get('x-real-ip')?.trim() ||
    req.headers.get('cf-connecting-ip')?.trim() ||
    ''
  );
}

function detectDeviceTypeFromUa(ua: string): string {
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
  return 'Dispositivo';
}

function isMissingColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  return (
    err.code === '42703' ||
    err.code === 'PGRST204' ||
    msg.includes('phone_number') ||
    msg.includes('settings_json')
  );
}

export async function POST(req: NextRequest) {
  const ipAddress = extractClientIp(req);
  const userAgent = req.headers.get('user-agent') || '';
  const detectedType = detectDeviceTypeFromUa(userAgent);

  let body: {
    action?: 'login' | 'save_settings';
    phone?: string;
    accountId?: string;
    previousDeviceId?: string;
    displayName?: string;
    deviceType?: string;
    settings?: unknown;
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Requisição inválida.' },
      { status: 400 }
    );
  }

  const action = body.action || 'login';
  const supabase = getSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  if (action === 'save_settings') {
    const rawAccountId = (body.accountId || '').trim();
    const resolvedAccountId =
      rawAccountId.startsWith('wa-') && DEVICE_ID_PATTERN.test(rawAccountId)
        ? rawAccountId
        : phoneToAccountId(body.phone || '');

    if (!resolvedAccountId) {
      return NextResponse.json(
        { ok: false, error: 'Conta WhatsApp inválida.' },
        { status: 400 }
      );
    }

    const cleanSettings = sanitizeAccountSettings(body.settings);
    const updatedLocal = updateStoredAccountSettings(
      resolvedAccountId,
      cleanSettings
    );
    const mergedSettings: AccountSettingsPayload =
      updatedLocal?.settings || cleanSettings;

    if (supabase) {
      try {
        const { data: existingProf } = await supabase
          .from('device_profiles')
          .select('device_id, settings_json')
          .eq('device_id', resolvedAccountId)
          .maybeSingle();

        const nextCloudSettings: AccountSettingsPayload = {
          ...sanitizeAccountSettings(existingProf?.settings_json),
          ...cleanSettings,
        };

        if (existingProf) {
          const { error } = await supabase
            .from('device_profiles')
            .update({
              settings_json: nextCloudSettings,
              updated_at: nowIso,
            })
            .eq('device_id', resolvedAccountId);

          if (error && !isMissingColumnError(error)) {
            await supabase
              .from('device_profiles')
              .update({ updated_at: nowIso })
              .eq('device_id', resolvedAccountId);
          }
        }
      } catch {
        // Keep local server store updated
      }
    }

    return NextResponse.json({
      ok: true,
      accountId: resolvedAccountId,
      settings: mergedSettings,
    });
  }

  // LOGIN / REGISTER BY WHATSAPP PHONE NUMBER
  const phoneDigits = normalizePhoneDigits(body.phone || '');
  if (!isValidPhoneDigits(phoneDigits)) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Digite um número de WhatsApp válido com DDD.',
      },
      { status: 400 }
    );
  }

  const accountId = `wa-${phoneDigits}`;
  const formattedPhone = formatPhoneDisplay(phoneDigits);
  const deviceType = (body.deviceType || detectedType).trim().slice(0, 60) || detectedType;
  const requestedName = (body.displayName || '').trim().slice(0, 60);
  const incomingSettings = sanitizeAccountSettings(body.settings);
  const previousDeviceId = (body.previousDeviceId || '').trim();
  const canMigrateGuest =
    DEVICE_ID_PATTERN.test(previousDeviceId) &&
    !previousDeviceId.startsWith('wa-') &&
    previousDeviceId !== accountId;

  const storedAccount = getStoredWhatsappAccount(accountId);

  let cloudProfile: Record<string, unknown> | null = null;
  let cloudFavorites: Record<string, unknown>[] = [];
  let cloudProgress: Record<string, unknown>[] = [];

  if (supabase) {
    try {
      const [profRes, favRes, progRes] = await Promise.all([
        supabase
          .from('device_profiles')
          .select('*')
          .eq('device_id', accountId)
          .maybeSingle(),
        supabase
          .from('device_favorites')
          .select('*')
          .eq('device_id', accountId)
          .order('created_at', { ascending: false }),
        supabase
          .from('device_listening_progress')
          .select('*')
          .eq('device_id', accountId)
          .order('updated_at', { ascending: false }),
      ]);

      cloudProfile = (profRes.data as Record<string, unknown> | null) || null;
      cloudFavorites = (favRes.data as Record<string, unknown>[]) || [];
      cloudProgress = (progRes.data as Record<string, unknown>[]) || [];
    } catch {
      // Fallback gracefully to local server store
    }
  }

  const isExisting = Boolean(cloudProfile || storedAccount);

  if (isExisting) {
    const cloudSettings = sanitizeAccountSettings(cloudProfile?.settings_json);
    const localSettings = sanitizeAccountSettings(storedAccount?.settings);
    const mergedSettings: AccountSettingsPayload = {
      ...localSettings,
      ...cloudSettings,
    };

    const resolvedName =
      String(cloudProfile?.device_name || '').trim() ||
      storedAccount?.displayName ||
      requestedName ||
      formattedPhone;

    // Keep local server store in sync with loaded cloud profile
    upsertStoredWhatsappAccount({
      accountId,
      phoneNumber: phoneDigits,
      displayName: resolvedName,
      deviceType,
      settings: mergedSettings,
    });

    if (supabase && cloudProfile) {
      try {
        const updateRes = await supabase
          .from('device_profiles')
          .update({
            device_type: deviceType,
            phone_number: phoneDigits,
            ip_address: ipAddress || String(cloudProfile.ip_address || ''),
            user_agent: userAgent.slice(0, 240),
            updated_at: nowIso,
          })
          .eq('device_id', accountId);

        if (isMissingColumnError(updateRes.error)) {
          await supabase
            .from('device_profiles')
            .update({
              device_type: deviceType,
              ip_address: ipAddress || String(cloudProfile.ip_address || ''),
              user_agent: userAgent.slice(0, 240),
              updated_at: nowIso,
            })
            .eq('device_id', accountId);
        }
      } catch {
        // Non-blocking profile touch
      }
    }

    return NextResponse.json({
      ok: true,
      isExisting: true,
      accountId,
      phoneNumber: phoneDigits,
      formattedPhone,
      profile: {
        device_id: accountId,
        device_name: resolvedName,
        device_type: String(cloudProfile?.device_type || deviceType),
        phone_number: phoneDigits,
        ip_address: String(cloudProfile?.ip_address || ipAddress),
        total_listen_seconds: Number(cloudProfile?.total_listen_seconds || 0),
        total_plays: Number(cloudProfile?.total_plays || 0),
        created_at: String(
          cloudProfile?.created_at || storedAccount?.createdAt || nowIso
        ),
        updated_at: nowIso,
      },
      settings: mergedSettings,
      favorites: cloudFavorites,
      progress: cloudProgress,
    });
  }

  // Brand new WhatsApp account: create with current visitor name/settings and optionally migrate guest data
  const initialName = requestedName || formattedPhone;
  const createdLocal = upsertStoredWhatsappAccount({
    accountId,
    phoneNumber: phoneDigits,
    displayName: initialName,
    deviceType,
    settings: incomingSettings,
  });

  if (supabase) {
    try {
      const baseInsert = {
        device_id: accountId,
        device_name: initialName,
        device_type: deviceType,
        ip_address: ipAddress,
        user_agent: userAgent.slice(0, 240),
        total_listen_seconds: 0,
        total_plays: 0,
        updated_at: nowIso,
      };

      const insertRes = await supabase
        .from('device_profiles')
        .upsert(
          {
            ...baseInsert,
            phone_number: phoneDigits,
            settings_json: incomingSettings,
          },
          { onConflict: 'device_id' }
        );

      if (isMissingColumnError(insertRes.error)) {
        await supabase
          .from('device_profiles')
          .upsert(baseInsert, { onConflict: 'device_id' });
      }

      if (canMigrateGuest) {
        const [guestProfRes, guestFavRes, guestProgRes] = await Promise.all([
          supabase
            .from('device_profiles')
            .select('total_listen_seconds, total_plays')
            .eq('device_id', previousDeviceId)
            .maybeSingle(),
          supabase
            .from('device_favorites')
            .select('slug, title, singer, image_url, created_at')
            .eq('device_id', previousDeviceId),
          supabase
            .from('device_listening_progress')
            .select(
              'slug, title, singer, image_url, position_sec, duration_sec, play_count, listen_seconds, updated_at'
            )
            .eq('device_id', previousDeviceId),
        ]);

        const guestFavs = guestFavRes.data || [];
        if (guestFavs.length > 0) {
          await supabase.from('device_favorites').upsert(
            guestFavs.map((f) => ({
              device_id: accountId,
              slug: f.slug,
              title: f.title,
              singer: f.singer,
              image_url: f.image_url,
              created_at: f.created_at,
            })),
            { onConflict: 'device_id,slug' }
          );
          cloudFavorites = guestFavs.map((f) => ({
            device_id: accountId,
            ...f,
          }));
        }

        const guestProgs = guestProgRes.data || [];
        if (guestProgs.length > 0) {
          await supabase.from('device_listening_progress').upsert(
            guestProgs.map((p) => ({
              device_id: accountId,
              slug: p.slug,
              title: p.title,
              singer: p.singer,
              image_url: p.image_url,
              position_sec: p.position_sec,
              duration_sec: p.duration_sec,
              play_count: p.play_count,
              listen_seconds: p.listen_seconds,
              updated_at: p.updated_at,
            })),
            { onConflict: 'device_id,slug' }
          );
          cloudProgress = guestProgs.map((p) => ({
            device_id: accountId,
            ...p,
          }));
        }

        if (guestProfRes.data) {
          const totalListen = Number(
            guestProfRes.data.total_listen_seconds || 0
          );
          const totalPlays = Number(guestProfRes.data.total_plays || 0);
          if (totalListen > 0 || totalPlays > 0) {
            await supabase
              .from('device_profiles')
              .update({
                total_listen_seconds: totalListen,
                total_plays: totalPlays,
                updated_at: nowIso,
              })
              .eq('device_id', accountId);
            cloudProfile = {
              total_listen_seconds: totalListen,
              total_plays: totalPlays,
            };
          }
        }
      }
    } catch {
      // Account still created safely in local server store
    }
  }

  return NextResponse.json({
    ok: true,
    isExisting: false,
    accountId,
    phoneNumber: phoneDigits,
    formattedPhone,
    profile: {
      device_id: accountId,
      device_name: createdLocal.displayName,
      device_type: deviceType,
      phone_number: phoneDigits,
      ip_address: ipAddress,
      total_listen_seconds: Number(cloudProfile?.total_listen_seconds || 0),
      total_plays: Number(cloudProfile?.total_plays || 0),
      created_at: createdLocal.createdAt,
      updated_at: nowIso,
    },
    settings: createdLocal.settings,
    favorites: cloudFavorites,
    progress: cloudProgress,
  });
}
