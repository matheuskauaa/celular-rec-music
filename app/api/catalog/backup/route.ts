import { NextRequest, NextResponse } from 'next/server';
import { isAdminRequestAuthenticated } from '@/lib/admin-auth';
import {
  getGithubLouvoresUrl,
  listRemotePublicHtmlCatalog,
  parseBackupPayload,
  readRemoteBackupFile,
  writePublicBackupSessions,
} from '@/lib/posts-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const bypassCache = req.nextUrl.searchParams.get('fresh') === '1';
  const backup = await readRemoteBackupFile({ bypassCache });
  const publicCatalog = await listRemotePublicHtmlCatalog({ bypassCache });

  // Merge any legacy public/*.html entries if not yet in backup so manager sees everything
  const backupSlugs = new Set(backup.sessions.map((s) => s.slug));
  const legacyItems = publicCatalog.filter((item) => !backupSlugs.has(item.slug));

  return NextResponse.json(
    {
      sourceUrl: getGithubLouvoresUrl(),
      backup,
      sessions: [...backup.sessions, ...legacyItems],
      legacyCount: legacyItems.length,
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}

export async function POST(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as unknown;
    const rawSessions = Array.isArray(body)
      ? body
      : body && typeof body === 'object' && 'sessions' in body
      ? (body as { sessions: unknown }).sessions
      : null;

    if (!Array.isArray(rawSessions)) {
      return NextResponse.json(
        { error: 'Formato inválido. Envie um JSON com a lista "sessions".' },
        { status: 400 }
      );
    }

    const normalized = parseBackupPayload(rawSessions);
    const result = writePublicBackupSessions(normalized);

    return NextResponse.json({
      ok: true,
      persistedToPublic: result.persistedToPublic,
      backup: result.backup,
    });
  } catch (err) {
    console.error('Failed to update backup catalog:', err);
    return NextResponse.json(
      { error: 'Erro ao processar o arquivo de backup dos louvores.' },
      { status: 500 }
    );
  }
}
