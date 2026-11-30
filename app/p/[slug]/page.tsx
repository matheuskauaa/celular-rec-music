import { notFound } from 'next/navigation';
import { getRemotePostBySlug } from '@/lib/posts-store';
import WorshipPlayerShell from '@/components/WorshipPlayerShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getRemotePostBySlug(slug);
  if (!post) {
    return { title: 'Post não encontrado | REC Music' };
  }
  const cleanBrand =
    post.headerBrand && post.headerBrand.trim() !== 'REC Music.'
      ? post.headerBrand.trim()
      : 'REC Music';
  return {
    title: `${post.titleParts.join(' + ')} | ${cleanBrand}`,
    description: `${post.badgeLabel} • ${post.ministry.name} — ${post.tracks.length} louvores.`,
  };
}

export default async function DynamicWorshipPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getRemotePostBySlug(slug);
  if (!post) {
    notFound();
  }
  return <WorshipPlayerShell key={post.slug} session={post} />;
}
