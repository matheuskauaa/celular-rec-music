import { NextRequest, NextResponse } from 'next/server';
import { isAdminRequestAuthenticated } from '@/lib/admin-auth';
import { getAllWorshipViewStats } from '@/lib/analytics-store';
import { QUALIFIED_LISTEN_SECONDS } from '@/lib/listening-store';
import {
  getRuntimeSupabaseCredentials,
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from '@/lib/supabase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface CrmFavoriteItem {
  slug: string;
  title: string;
  singer: string;
  createdAt: string;
}

export interface CrmListeningItem {
  slug: string;
  title: string;
  singer: string;
  positionSec: number;
  durationSec: number;
  playCount: number;
  listenSeconds: number;
  updatedAt: string;
}

export interface CrmUserRecord {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  deviceType: string;
  ipAddress: string;
  totalListenSeconds: number;
  totalPlays: number;
  createdAt: string;
  updatedAt: string;
  favorites: CrmFavoriteItem[];
  listenedWorships: CrmListeningItem[];
}

export interface CrmAnalyticsPayload {
  byDay: {
    date: string;
    plays: number;
    listenSeconds: number;
    activeDevices: number;
  }[];
  bySinger: {
    singer: string;
    plays: number;
    listenSeconds: number;
    favorites: number;
  }[];
  byPlays: {
    slug: string;
    title: string;
    singer: string;
    plays: number;
    listenSeconds: number;
    views: number;
  }[];
  byFavorites: {
    slug: string;
    title: string;
    singer: string;
    favorites: number;
  }[];
}

export async function GET(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const viewsMap = await getAllWorshipViewStats();
  const supabaseConfigured = isSupabaseAdminConfigured();
  const supabase = getSupabaseAdminClient();

  let users: CrmUserRecord[] = [];
  let supabaseError: string | null = null;

  if (supabase) {
    try {
      const [profilesRes, favsRes, progressRes] = await Promise.all([
        supabase
          .from('device_profiles')
          .select('*')
          .order('updated_at', { ascending: false }),
        supabase
          .from('device_favorites')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('device_listening_progress')
          .select('*')
          .order('updated_at', { ascending: false }),
      ]);

      if (profilesRes.error) {
        const rawMsg = profilesRes.error.message || 'Erro desconhecido';
        if (rawMsg.toLowerCase().includes('invalid api key')) {
          const { url, serviceKey } = getRuntimeSupabaseCredentials();
          let hint =
            'Confira se NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY na Netlify pertencem ao mesmo projeto (sem aspas) e faça "Clear cache and deploy site".';
          try {
            const parts = serviceKey.split('.');
            if (parts.length === 3) {
              const payload = JSON.parse(
                Buffer.from(parts[1], 'base64url').toString('utf-8')
              ) as { ref?: string; role?: string };
              const host = url ? new URL(url).hostname : '';
              if (payload.ref && host && !host.startsWith(`${payload.ref}.`)) {
                hint = `A chave SUPABASE_SERVICE_ROLE_KEY pertence ao projeto "${payload.ref}", mas NEXT_PUBLIC_SUPABASE_URL aponta para "${host}".`;
              } else if (payload.role && payload.role !== 'service_role') {
                hint = `A chave configurada em SUPABASE_SERVICE_ROLE_KEY tem permissão "${payload.role}" em vez de "service_role".`;
              }
            }
          } catch {
            // Keep generic hint if key is not a JWT
          }
          supabaseError = `${rawMsg} — ${hint}`;
        } else {
          supabaseError = rawMsg;
        }
      } else {
        const favsByDevice = new Map<string, CrmFavoriteItem[]>();
        for (const f of favsRes.data || []) {
          const did = String(f.device_id || '');
          if (!did) continue;
          const list = favsByDevice.get(did) || [];
          list.push({
            slug: String(f.slug || ''),
            title: String(f.title || f.slug || ''),
            singer: String(f.singer || ''),
            createdAt: String(f.created_at || ''),
          });
          favsByDevice.set(did, list);
        }

        const listenedByDevice = new Map<string, CrmListeningItem[]>();
        for (const p of progressRes.data || []) {
          const did = String(p.device_id || '');
          if (!did) continue;
          const list = listenedByDevice.get(did) || [];
          list.push({
            slug: String(p.slug || ''),
            title: String(p.title || p.slug || ''),
            singer: String(p.singer || ''),
            positionSec: Number(p.position_sec || 0),
            durationSec: Number(p.duration_sec || 0),
            playCount: Number(p.play_count || 1),
            listenSeconds: Number(p.listen_seconds || 0),
            updatedAt: String(p.updated_at || ''),
          });
          listenedByDevice.set(did, list);
        }

        users = (profilesRes.data || [])
          .map((prof) => {
            const id = String(prof.device_id || '');
            const dtype = String(prof.device_type || 'Dispositivo');
            const ip = String(prof.ip_address || '');
            const rawPhone = String(
              prof.phone_number || (id.startsWith('wa-') ? id.slice(3) : '')
            ).trim();
            const contactParts = [
              rawPhone ? `WhatsApp +${rawPhone}` : '',
              dtype,
              ip ? `IP ${ip}` : '',
            ].filter(Boolean);
            const totalListenSeconds = Number(prof.total_listen_seconds || 0);
            const totalPlays = Number(prof.total_plays || 0);
            return {
              id,
              email: contactParts.join(' · '),
              fullName: String(prof.device_name || dtype || 'Dispositivo'),
              avatarUrl: '',
              deviceType: dtype,
              ipAddress: ip,
              totalListenSeconds,
              totalPlays,
              createdAt: String(prof.created_at || ''),
              updatedAt: String(prof.updated_at || ''),
              favorites: favsByDevice.get(id) || [],
              listenedWorships: listenedByDevice.get(id) || [],
            };
          })
          .filter(
            (u) =>
              u.totalListenSeconds > QUALIFIED_LISTEN_SECONDS ||
              u.totalPlays >= 1
          );
      }
    } catch (err) {
      supabaseError =
        err instanceof Error ? err.message : 'Erro ao consultar Supabase';
    }
  }

  // Prepare aggregated analytics datasets for charts (day, singer, plays, favorites)
  const dayMap = new Map<
    string,
    { plays: number; listenSeconds: number; deviceIds: Set<string> }
  >();
  const singerMap = new Map<
    string,
    { singer: string; plays: number; listenSeconds: number; favorites: number }
  >();
  const playsMap = new Map<
    string,
    {
      slug: string;
      title: string;
      singer: string;
      plays: number;
      listenSeconds: number;
      views: number;
    }
  >();
  const favSlugMap = new Map<
    string,
    { slug: string; title: string; singer: string; favorites: number }
  >();

  for (const user of users) {
    for (const item of user.listenedWorships) {
      const dateKey = item.updatedAt ? item.updatedAt.slice(0, 10) : '';
      if (dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        const dayEntry = dayMap.get(dateKey) || {
          plays: 0,
          listenSeconds: 0,
          deviceIds: new Set<string>(),
        };
        dayEntry.plays += item.playCount;
        dayEntry.listenSeconds += item.listenSeconds;
        dayEntry.deviceIds.add(user.id);
        dayMap.set(dateKey, dayEntry);
      }

      const singerName = (item.singer || 'Ministério').trim();
      const sEntry = singerMap.get(singerName) || {
        singer: singerName,
        plays: 0,
        listenSeconds: 0,
        favorites: 0,
      };
      sEntry.plays += item.playCount;
      sEntry.listenSeconds += item.listenSeconds;
      singerMap.set(singerName, sEntry);

      const pEntry = playsMap.get(item.slug) || {
        slug: item.slug,
        title: item.title || item.slug,
        singer: singerName,
        plays: 0,
        listenSeconds: 0,
        views: viewsMap[item.slug]?.viewCount || 0,
      };
      pEntry.plays += item.playCount;
      pEntry.listenSeconds += item.listenSeconds;
      playsMap.set(item.slug, pEntry);
    }

    for (const fav of user.favorites) {
      const singerName = (fav.singer || 'Ministério').trim();
      const sEntry = singerMap.get(singerName) || {
        singer: singerName,
        plays: 0,
        listenSeconds: 0,
        favorites: 0,
      };
      sEntry.favorites += 1;
      singerMap.set(singerName, sEntry);

      const fEntry = favSlugMap.get(fav.slug) || {
        slug: fav.slug,
        title: fav.title || fav.slug,
        singer: singerName,
        favorites: 0,
      };
      fEntry.favorites += 1;
      favSlugMap.set(fav.slug, fEntry);
    }
  }

  for (const [slug, stat] of Object.entries(viewsMap)) {
    if (!playsMap.has(slug)) {
      playsMap.set(slug, {
        slug,
        title: slug,
        singer: '',
        plays: 0,
        listenSeconds: 0,
        views: stat.viewCount || 0,
      });
    }
  }

  const analytics: CrmAnalyticsPayload = {
    byDay: Array.from(dayMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, val]) => ({
        date,
        plays: val.plays,
        listenSeconds: val.listenSeconds,
        activeDevices: val.deviceIds.size,
      })),
    bySinger: Array.from(singerMap.values()).sort(
      (a, b) => b.listenSeconds - a.listenSeconds || b.plays - a.plays
    ),
    byPlays: Array.from(playsMap.values()).sort(
      (a, b) => b.plays - a.plays || b.listenSeconds - a.listenSeconds
    ),
    byFavorites: Array.from(favSlugMap.values()).sort(
      (a, b) => b.favorites - a.favorites
    ),
  };

  const totalViews = Object.values(viewsMap).reduce(
    (sum, item) => sum + (item.viewCount || 0),
    0
  );
  const totalUserListenSeconds = users.reduce(
    (sum, u) => sum + u.totalListenSeconds,
    0
  );
  const totalFavorites = users.reduce((sum, u) => sum + u.favorites.length, 0);

  return NextResponse.json({
    supabaseConfigured,
    supabaseError,
    viewsBySlug: viewsMap,
    totals: {
      totalViews,
      totalUsers: users.length,
      totalUserListenSeconds,
      totalFavorites,
    },
    analytics,
    users,
  });
}

export async function PATCH(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Supabase não configurado no servidor.' },
      { status: 400 }
    );
  }

  try {
    const body = (await req.json()) as {
      userId?: string;
      fullName?: string;
      resetStats?: boolean;
    };
    const deviceId = (body?.userId || '').trim();
    if (!deviceId) {
      return NextResponse.json({ error: 'deviceId obrigatório' }, { status: 400 });
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.fullName === 'string' && body.fullName.trim()) {
      patch.device_name = body.fullName.trim();
    }
    if (body.resetStats) {
      patch.total_listen_seconds = 0;
      patch.total_plays = 0;
    }

    const { error } = await supabase
      .from('device_profiles')
      .update(patch)
      .eq('device_id', deviceId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Falha ao atualizar dispositivo.' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Supabase não configurado no servidor.' },
      { status: 400 }
    );
  }

  try {
    const deviceId = req.nextUrl.searchParams.get('userId') || '';
    if (!deviceId) {
      return NextResponse.json({ error: 'deviceId obrigatório' }, { status: 400 });
    }

    const { error } = await supabase
      .from('device_profiles')
      .delete()
      .eq('device_id', deviceId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Falha ao remover dispositivo.' },
      { status: 400 }
    );
  }
}
