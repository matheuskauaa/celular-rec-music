import { NextRequest, NextResponse } from 'next/server';
import { deletePostBySlug, getRemotePostBySlug } from '@/lib/posts-store';

export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const post = await getRemotePostBySlug(slug);
  if (!post) {
    return NextResponse.json({ error: 'Post não encontrado.' }, { status: 404 });
  }
  return NextResponse.json({ post });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const deleted = deletePostBySlug(slug);
  if (!deleted) {
    return NextResponse.json(
      { error: 'Post não encontrado ou protegido.' },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
