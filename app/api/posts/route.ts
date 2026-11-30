import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  getRemotePostBySlug,
  getUploadsDir,
  listRemoteCatalogEntries,
  savePost,
} from '@/lib/posts-store';
import { WorshipSession, slugify } from '@/lib/worship-data';
import { generateStandaloneWorshipHtml } from '@/lib/html-generator';

export const runtime = 'nodejs';

async function saveUploadedFile(file: File, prefix: string): Promise<string> {
  const uploadsDir = getUploadsDir();
  const originalExt = path.extname(file.name).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const fallbackExt = file.type.startsWith('audio/') ? '.mp3' : '.jpg';
  const ext = originalExt || fallbackExt;
  const uniqueId = crypto.randomBytes(6).toString('hex');
  const filename = `${prefix}-${Date.now()}-${uniqueId}${ext}`;
  const targetPath = path.join(uploadsDir, filename);

  const arrayBuffer = await file.arrayBuffer();
  fs.writeFileSync(targetPath, Buffer.from(arrayBuffer));
  return `/api/media/${filename}`;
}

export async function GET() {
  const posts = await listRemoteCatalogEntries();
  return NextResponse.json({ posts });
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const rawPayload = formData.get('payload');
    if (typeof rawPayload !== 'string') {
      return NextResponse.json(
        { error: 'Dados do post inválidos ou ausentes.' },
        { status: 400 }
      );
    }

    const incoming = JSON.parse(rawPayload) as WorshipSession;

    if (!incoming.titleParts || incoming.titleParts.length === 0) {
      return NextResponse.json(
        { error: 'Informe pelo menos um título para a sessão.' },
        { status: 400 }
      );
    }

    const audioFile = formData.get('audioFile');
    let audioSrc = incoming.audioSrc || '';
    if (audioFile instanceof File && audioFile.size > 0) {
      audioSrc = await saveUploadedFile(audioFile, 'audio');
    }

    if (!audioSrc) {
      return NextResponse.json(
        { error: 'Adicione um arquivo MP3 ou informe o link do áudio.' },
        { status: 400 }
      );
    }

    const ministryFile = formData.get('ministryImageFile');
    let ministryImageUrl = incoming.ministry?.imageUrl || '';
    if (ministryFile instanceof File && ministryFile.size > 0) {
      ministryImageUrl = await saveUploadedFile(ministryFile, 'ministry');
    }

    const styleFile = formData.get('styleImageFile');
    let styleImageUrl = incoming.styleCategory?.imageUrl || '';
    if (styleFile instanceof File && styleFile.size > 0) {
      styleImageUrl = await saveUploadedFile(styleFile, 'style');
    }

    const videoThumbFile = formData.get('videoThumbnailFile');
    let videoThumbnailUrl = incoming.videoBroadcast?.thumbnailUrl || '';
    if (videoThumbFile instanceof File && videoThumbFile.size > 0) {
      videoThumbnailUrl = await saveUploadedFile(videoThumbFile, 'video');
    }

    const baseSlug =
      slugify(incoming.slug || incoming.titleParts.join('-')) ||
      `sessao-${Date.now()}`;
    let finalSlug = baseSlug;
    let counter = 2;
    while ((await getRemotePostBySlug(finalSlug)) !== null) {
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const post: WorshipSession = {
      ...incoming,
      id: `post-${Date.now()}`,
      slug: finalSlug,
      isExample: false,
      createdAt: new Date().toISOString(),
      audioSrc,
      ministry: {
        ...incoming.ministry,
        imageUrl: ministryImageUrl,
      },
      styleCategory: {
        ...incoming.styleCategory,
        imageUrl: styleImageUrl,
      },
      videoBroadcast: {
        ...incoming.videoBroadcast,
        thumbnailUrl: videoThumbnailUrl,
      },
    };

    const htmlSnapshot = generateStandaloneWorshipHtml(post);
    savePost(post, htmlSnapshot);
    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    console.error('Failed to create worship post:', err);
    return NextResponse.json(
      { error: 'Erro interno ao salvar a página do louvor.' },
      { status: 500 }
    );
  }
}
