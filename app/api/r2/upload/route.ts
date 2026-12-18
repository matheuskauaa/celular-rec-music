import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isAdminRequestAuthenticated } from '@/lib/admin-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 45 * 1024 * 1024; // 45 MB limit
const ALLOWED_MIME_TYPES = new Set([
  'audio/ogg',
  'audio/opus',
  'audio/webm',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/x-wav',
  'application/ogg',
]);

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

function getR2ConfigStatus(): {
  config: R2Config | null;
  missingVars: string[];
} {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || '').trim();
  const publicUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');

  const missingVars: string[] = [];
  if (!accountId || accountId.startsWith('YOUR_')) missingVars.push('R2_ACCOUNT_ID');
  if (!accessKeyId || accessKeyId.startsWith('YOUR_')) missingVars.push('R2_ACCESS_KEY_ID');
  if (!secretAccessKey || secretAccessKey.startsWith('YOUR_'))
    missingVars.push('R2_SECRET_ACCESS_KEY');
  if (!bucketName || bucketName.startsWith('YOUR_')) missingVars.push('R2_BUCKET_NAME');
  if (!publicUrl || publicUrl.includes('xxxxxxxxxxxxxxxx'))
    missingVars.push('R2_PUBLIC_URL');

  if (missingVars.length > 0) {
    return { config: null, missingVars };
  }

  return {
    config: { accountId, accessKeyId, secretAccessKey, bucketName, publicUrl },
    missingVars: [],
  };
}

function sanitizeSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986Path(pathStr: string): string {
  return pathStr
    .split('/')
    .map((segment) =>
      encodeURIComponent(segment).replace(
        /[!'()*]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
      )
    )
    .join('/');
}

function buildSigV4Headers(params: {
  method: string;
  host: string;
  canonicalUri: string;
  payload: Buffer;
  contentType: string;
  accessKeyId: string;
  secretAccessKey: string;
}): Record<string, string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const payloadHash = sha256Hex(params.payload);

  const canonicalHeaders =
    `content-type:${params.contentType}\n` +
    `host:${params.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    params.method,
    params.canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign)
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    Authorization: authorization,
    'Content-Type': params.contentType,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    'Cache-Control': 'public, max-age=31536000, immutable',
  };
}

export async function GET(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json({ ok: false, error: 'Não autorizado.' }, { status: 401 });
  }

  const { config, missingVars } = getR2ConfigStatus();
  return NextResponse.json({
    ok: true,
    configured: Boolean(config),
    bucketName: config?.bucketName || null,
    publicUrl: config?.publicUrl || null,
    missingVars,
  });
}

export async function POST(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json({ ok: false, error: 'Não autorizado.' }, { status: 401 });
  }

  const { config, missingVars } = getR2ConfigStatus();
  if (!config) {
    return NextResponse.json(
      {
        ok: false,
        needsConfig: true,
        missingVars,
        error: `Cloudflare R2 não configurado. Defina as variáveis: ${missingVars.join(', ')}.`,
      },
      { status: 412 }
    );
  }

  try {
    const formData = await req.formData();
    const fileEntry = formData.get('file');
    const rawSlug = String(formData.get('slug') || formData.get('title') || 'louvor');

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { ok: false, error: 'Nenhum arquivo de áudio recebido.' },
        { status: 400 }
      );
    }

    if (fileEntry.size === 0) {
      return NextResponse.json(
        { ok: false, error: 'O arquivo de áudio está vazio.' },
        { status: 400 }
      );
    }

    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'O arquivo excede o limite máximo de 45 MB.' },
        { status: 413 }
      );
    }

    const baseMime = (fileEntry.type || '').split(';')[0].trim().toLowerCase();
    const extLower = (fileEntry.name.split('.').pop() || '').toLowerCase();
    const safeMime = ALLOWED_MIME_TYPES.has(baseMime)
      ? baseMime
      : extLower === 'opus' || extLower === 'ogg'
      ? 'audio/ogg'
      : extLower === 'webm'
      ? 'audio/webm'
      : '';

    if (!safeMime) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Formato não permitido. Envie um arquivo de áudio (.opus, .ogg ou .webm).',
        },
        { status: 400 }
      );
    }

    const safeSlug = sanitizeSlug(rawSlug) || 'louvor';
    const stamp = Date.now();
    const objectKey = `remaster/${safeSlug}-${stamp}.opus`;
    const host = `${config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = encodeRfc3986Path(`/${config.bucketName}/${objectKey}`);
    const uploadEndpoint = `https://${host}${canonicalUri}`;

    const arrayBuf = await fileEntry.arrayBuffer();
    const payload = Buffer.from(arrayBuf);

    const headers = buildSigV4Headers({
      method: 'PUT',
      host,
      canonicalUri,
      payload,
      contentType: safeMime === 'audio/webm' ? 'audio/ogg' : safeMime,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    });

    const uploadRes = await fetch(uploadEndpoint, {
      method: 'PUT',
      headers,
      body: new Uint8Array(payload),
    });

    if (!uploadRes.ok) {
      const errBody = await uploadRes.text().catch(() => '');
      return NextResponse.json(
        {
          ok: false,
          error: `Falha ao enviar para o Cloudflare R2 (HTTP ${uploadRes.status}). ${errBody.slice(0, 180)}`,
        },
        { status: 502 }
      );
    }

    const publicFileUrl = `${config.publicUrl}/${objectKey}`;
    return NextResponse.json({
      ok: true,
      url: publicFileUrl,
      key: objectKey,
      sizeBytes: payload.byteLength,
      contentType: headers['Content-Type'],
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? `Erro no envio para o R2: ${err.message}`
            : 'Erro inesperado no envio para o R2.',
      },
      { status: 500 }
    );
  }
}
