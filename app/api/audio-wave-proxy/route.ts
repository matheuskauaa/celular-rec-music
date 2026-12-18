import { NextRequest, NextResponse } from 'next/server';
import dns from 'node:dns/promises';
import net from 'node:net';
import { isAdminRequestAuthenticated } from '@/lib/admin-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_AUDIO_BYTES = 120 * 1024 * 1024; // 120 MB safety cap

function isPrivateOrDisallowedIp(ip: string): boolean {
  if (!net.isIP(ip)) return true;

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
    if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  const normalized = ip.toLowerCase();
  if (
    normalized === '::' ||
    normalized === '::1' ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd')
  ) {
    return true;
  }
  if (normalized.startsWith('::ffff:')) {
    const v4 = normalized.slice(7);
    return isPrivateOrDisallowedIp(v4);
  }
  return false;
}

async function validateExternalAudioUrl(rawUrl: string): Promise<URL | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return null;
  }

  if (net.isIP(host)) {
    return isPrivateOrDisallowedIp(host) ? null : parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateOrDisallowedIp(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const rawUrl = req.nextUrl.searchParams.get('url')?.trim() || '';
  if (!rawUrl) {
    return NextResponse.json({ error: 'Informe a URL do áudio.' }, { status: 400 });
  }

  let targetUrl = await validateExternalAudioUrl(rawUrl);
  if (!targetUrl) {
    return NextResponse.json({ error: 'URL de áudio não permitida.' }, { status: 400 });
  }

  try {
    let upstreamRes: Response | null = null;
    // Follow up to 3 redirects safely, validating each redirect hop against SSRF
    for (let hop = 0; hop < 4; hop++) {
      upstreamRes = await fetch(targetUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: {
          Accept: 'audio/*,application/octet-stream;q=0.9',
        },
        signal: AbortSignal.timeout(25_000),
      });

      if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
        const loc = upstreamRes.headers.get('location');
        if (!loc) break;
        const resolvedNext = new URL(loc, targetUrl).toString();
        const validatedNext = await validateExternalAudioUrl(resolvedNext);
        if (!validatedNext) {
          return NextResponse.json(
            { error: 'Redirecionamento de áudio não permitido.' },
            { status: 400 }
          );
        }
        targetUrl = validatedNext;
        continue;
      }
      break;
    }

    if (!upstreamRes || !upstreamRes.ok || !upstreamRes.body) {
      return NextResponse.json(
        { error: 'Não foi possível ler o áudio deste link.' },
        { status: 502 }
      );
    }

    const contentLength = Number(upstreamRes.headers.get('content-length') || '0');
    if (Number.isFinite(contentLength) && contentLength > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: 'Arquivo de áudio excede o limite de leitura para ondas.' },
        { status: 413 }
      );
    }

    const contentType =
      upstreamRes.headers.get('content-type') || 'application/octet-stream';

    return new NextResponse(upstreamRes.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        ...(contentLength > 0 ? { 'Content-Length': String(contentLength) } : {}),
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Falha ao carregar o áudio do link para gerar as ondas.' },
      { status: 502 }
    );
  }
}
