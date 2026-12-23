import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient, isSupabaseAdminConfigured } from '@/lib/supabase-admin';
import {
  QUALIFIED_LISTEN_SECONDS,
  normalizeListeningPosition,
} from '@/lib/listening-store';
import {
  DEVICE_ID_PATTERN,
  sanitizeAccountSettings,
} from '@/lib/whatsapp-account-utils';
import {
  getStoredWhatsappAccount,
  updateStoredAccountName,
  updateStoredAccountSettings,
} from '@/lib/whatsapp-accounts-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  const cfIp = req.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  return '';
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

export async function GET(req: NextRequest) {
  const deviceId = (req.nextUrl.searchParams.get('deviceId') || '').trim();
  const ipAddress = extractClientIp(req);
  const userAgent = req.headers.get('user-agent') || '';
  const deviceType = detectDeviceTypeFromUa(userAgent);

  if (!deviceId || !DEVICE_ID_PATTERN.test(deviceId)) {
    return NextResponse.json({
      configured: isSupabaseAdminConfigured(),
      ipAddress,
      deviceType,
      profile: null,
      settings: null,
      favorites: [],
      progress: [],
    });
  }

  const isWhatsappAccount = deviceId.startsWith('wa-');
  const storedWa = isWhatsappAccount ? getStoredWhatsappAccount(deviceId) : null;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({
      configured: false,
      ipAddress,
      deviceType,
      profile: storedWa
        ? {
            device_id: storedWa.accountId,
            device_name: storedWa.displayName,
            device_type: storedWa.deviceType || deviceType,
            ip_address: ipAddress,
            total_listen_seconds: 0,
            total_plays: 0,
            created_at: storedWa.createdAt,
            updated_at: storedWa.updatedAt,
          }
        : null,
      settings: storedWa?.settings || null,
      favorites: [],
      progress: [],
    });
  }

  try {
    const [profRes, favRes, progRes] = await Promise.all([
      supabase
        .from('device_profiles')
        .select('*')
        .eq('device_id', deviceId)
        .maybeSingle(),
      supabase
        .from('device_favorites')
        .select('*')
        .eq('device_id', deviceId)
        .order('created_at', { ascending: false }),
      supabase
        .from('device_listening_progress')
        .select('*')
        .eq('device_id', deviceId)
        .order('updated_at', { ascending: false }),
    ]);

    const mergedSettings = isWhatsappAccount
      ? {
          ...sanitizeAccountSettings(storedWa?.settings),
          ...sanitizeAccountSettings(
            (profRes.data as { settings_json?: unknown } | null)?.settings_json
          ),
        }
      : null;

    return NextResponse.json({
      configured: true,
      ipAddress,
      deviceType,
      profile: profRes.data || null,
      settings: mergedSettings,
      favorites: favRes.data || [],
      progress: progRes.data || [],
    });
  } catch {
    return NextResponse.json({
      configured: true,
      ipAddress,
      deviceType,
      profile: null,
      settings: storedWa?.settings || null,
      favorites: [],
      progress: [],
    });
  }
}

export async function POST(req: NextRequest) {
  const supabase = getSupabaseAdminClient();
  const ipAddress = extractClientIp(req);
  const userAgent = req.headers.get('user-agent') || '';
  const detectedType = detectDeviceTypeFromUa(userAgent);

  if (!supabase) {
    return NextResponse.json({
      ok: true,
      cloudSynced: false,
      ipAddress,
      deviceType: detectedType,
    });
  }

  try {
    const body = (await req.json()) as {
      action?:
        | 'ensure'
        | 'rename'
        | 'toggle_favorite'
        | 'sync_progress'
        | 'save_settings';
      deviceId?: string;
      deviceName?: string;
      deviceType?: string;
      settings?: unknown;
      favorite?: {
        slug: string;
        title?: string;
        singer?: string;
        imageUrl?: string;
        remove?: boolean;
      };
      progress?: {
        slug: string;
        title?: string;
        singer?: string;
        imageUrl?: string;
        positionSec?: number;
        durationSec?: number;
        deltaSeconds?: number;
        incrementPlay?: boolean;
      };
    };

    const deviceId = (body.deviceId || '').trim();
    if (!deviceId || !DEVICE_ID_PATTERN.test(deviceId)) {
      return NextResponse.json({ error: 'deviceId inválido' }, { status: 400 });
    }
    const isWhatsappAccount = deviceId.startsWith('wa-');

    if (body.action === 'rename' && isWhatsappAccount && body.deviceName?.trim()) {
      updateStoredAccountName(deviceId, body.deviceName.trim());
    }
    if (body.action === 'save_settings' && isWhatsappAccount) {
      updateStoredAccountSettings(
        deviceId,
        sanitizeAccountSettings(body.settings)
      );
    }

    const nowIso = new Date().toISOString();
    const deviceType = (body.deviceType || detectedType).trim() || detectedType;
    const requestedName = (body.deviceName || '').trim();

    const { data: existingProf } = await supabase
      .from('device_profiles')
      .select('*')
      .eq('device_id', deviceId)
      .maybeSingle();

    const resolvedName =
      body.action === 'rename' && requestedName
        ? requestedName
        : existingProf?.device_name || requestedName || deviceType;

    const deltaSecInput =
      body.action === 'sync_progress'
        ? Math.max(0, Math.round(body.progress?.deltaSeconds || 0))
        : 0;
    const confirmedPlayInput =
      body.action === 'sync_progress' && Boolean(body.progress?.incrementPlay);
    const positionSecInput =
      body.action === 'sync_progress'
        ? Math.max(0, Number(body.progress?.positionSec || 0))
        : 0;
    const durationSecInput =
      body.action === 'sync_progress'
        ? Math.max(0, Number(body.progress?.durationSec || 0))
        : 0;
    const completedShortTrack =
      durationSecInput > 0 && positionSecInput >= durationSecInput * 0.85;
    const hasQualifiedListen =
      deltaSecInput > QUALIFIED_LISTEN_SECONDS ||
      (confirmedPlayInput && positionSecInput > QUALIFIED_LISTEN_SECONDS) ||
      positionSecInput > QUALIFIED_LISTEN_SECONDS ||
      completedShortTrack;

    if (!existingProf) {
      if (!isWhatsappAccount && (body.action !== 'sync_progress' || !hasQualifiedListen)) {
        return NextResponse.json({
          ok: true,
          cloudSynced: false,
          skippedReason: 'awaiting_first_listen',
          ipAddress,
          deviceType,
        });
      }

      const baseUpsert = {
        device_id: deviceId,
        device_name: resolvedName,
        device_type: deviceType,
        ip_address: ipAddress,
        user_agent: userAgent.slice(0, 240),
        total_listen_seconds: 0,
        total_plays: 0,
        updated_at: nowIso,
      };
      if (isWhatsappAccount) {
        const upRes = await supabase.from('device_profiles').upsert(
          {
            ...baseUpsert,
            phone_number: deviceId.slice(3),
            ...(body.action === 'save_settings'
              ? { settings_json: sanitizeAccountSettings(body.settings) }
              : {}),
          },
          { onConflict: 'device_id' }
        );
        if (upRes.error) {
          await supabase
            .from('device_profiles')
            .upsert(baseUpsert, { onConflict: 'device_id' });
        }
      } else {
        await supabase
          .from('device_profiles')
          .upsert(baseUpsert, { onConflict: 'device_id' });
      }
    } else if (
      body.action === 'rename' ||
      body.action === 'save_settings' ||
      (ipAddress && existingProf.ip_address !== ipAddress) ||
      existingProf.device_type !== deviceType
    ) {
      const basePatch = {
        device_name: resolvedName,
        device_type: deviceType,
        ip_address: ipAddress || existingProf.ip_address || '',
        user_agent: userAgent.slice(0, 240),
        updated_at: nowIso,
      };
      if (body.action === 'save_settings' && isWhatsappAccount) {
        const mergedCloudSettings = {
          ...sanitizeAccountSettings(
            (existingProf as { settings_json?: unknown }).settings_json
          ),
          ...sanitizeAccountSettings(body.settings),
        };
        const updRes = await supabase
          .from('device_profiles')
          .update({
            ...basePatch,
            settings_json: mergedCloudSettings,
          })
          .eq('device_id', deviceId);
        if (updRes.error) {
          await supabase
            .from('device_profiles')
            .update(basePatch)
            .eq('device_id', deviceId);
        }
      } else {
        await supabase
          .from('device_profiles')
          .update(basePatch)
          .eq('device_id', deviceId);
      }
    }

    if (body.action === 'toggle_favorite' && body.favorite?.slug) {
      const fav = body.favorite;
      if (fav.remove) {
        await supabase
          .from('device_favorites')
          .delete()
          .eq('device_id', deviceId)
          .eq('slug', fav.slug);
      } else {
        await supabase.from('device_favorites').upsert(
          {
            device_id: deviceId,
            slug: fav.slug,
            title: fav.title || fav.slug,
            singer: fav.singer || 'Ministério',
            image_url: fav.imageUrl || '',
            created_at: nowIso,
          },
          { onConflict: 'device_id,slug' }
        );
      }
    }

    if (body.action === 'sync_progress' && body.progress?.slug) {
      const prog = body.progress;
      const { data: existingProg } = await supabase
        .from('device_listening_progress')
        .select('play_count, listen_seconds')
        .eq('device_id', deviceId)
        .eq('slug', prog.slug)
        .maybeSingle();

      const incPlay = prog.incrementPlay ? 1 : 0;
      const deltaSec = Math.max(0, Math.round(prog.deltaSeconds || 0));
      const nextPlayCount = Math.max(
        1,
        (Number(existingProg?.play_count) || 0) + incPlay
      );
      const nextListenSeconds =
        (Number(existingProg?.listen_seconds) || 0) + deltaSec;

      const norm = normalizeListeningPosition(
        Number(prog.positionSec || 0),
        Math.max(1, Number(prog.durationSec || 1))
      );

      await supabase.from('device_listening_progress').upsert(
        {
          device_id: deviceId,
          slug: prog.slug,
          title: prog.title || prog.slug,
          singer: prog.singer || 'Ministério',
          image_url: prog.imageUrl || '',
          position_sec: norm.positionSec,
          duration_sec: norm.durationSec,
          play_count: nextPlayCount,
          listen_seconds: nextListenSeconds,
          updated_at: nowIso,
        },
        { onConflict: 'device_id,slug' }
      );

      if (deltaSec > 0 || incPlay > 0) {
        const { data: freshProf } = await supabase
          .from('device_profiles')
          .select('total_listen_seconds, total_plays')
          .eq('device_id', deviceId)
          .maybeSingle();

        await supabase
          .from('device_profiles')
          .update({
            total_listen_seconds:
              Number(freshProf?.total_listen_seconds || 0) + deltaSec,
            total_plays: Number(freshProf?.total_plays || 0) + incPlay,
            ip_address: ipAddress || existingProf?.ip_address || '',
            updated_at: nowIso,
          })
          .eq('device_id', deviceId);
      }
    }

    return NextResponse.json({
      ok: true,
      cloudSynced: true,
      ipAddress,
      deviceType,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Erro ao sincronizar dispositivo' },
      { status: 500 }
    );
  }
}
