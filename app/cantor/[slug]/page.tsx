import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { listRemotePublicHtmlCatalog } from '@/lib/posts-store';
import { getMinistrySlug, parseFlexibleDate } from '@/lib/worship-data';
import SingerProfileShell from '@/components/SingerProfileShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function getSessionSortTs(
  recordedIsoDate?: string,
  recordedDate?: string,
  createdAt?: string
): number {
  const parsed = parseFlexibleDate(recordedIsoDate || recordedDate || createdAt);
  if (parsed) return parsed.getTime();
  if (createdAt) {
    const t = new Date(createdAt).getTime();
    if (Number.isFinite(t)) return t;
  }
  return 0;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const catalog = await listRemotePublicHtmlCatalog();
  const matched = catalog.filter(
    (s) => getMinistrySlug(s.ministry?.name) === slug
  );
  const name = matched[0]?.ministry?.name || 'Ministração';
  return {
    title: `${name} | REC Music`,
    description: `Ouça todas as ministrações de ${name} no REC Music — Igreja Reviver Em Cristo.`,
  };
}

export default async function CantorProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const allCatalog = await listRemotePublicHtmlCatalog();

  const singerSessions = allCatalog
    .filter((s) => getMinistrySlug(s.ministry?.name) === slug)
    .sort((a, b) => {
      const diff =
        getSessionSortTs(b.recordedIsoDate, b.recordedDate, b.createdAt) -
        getSessionSortTs(a.recordedIsoDate, a.recordedDate, a.createdAt);
      if (diff !== 0) return diff;
      return a.slug.localeCompare(b.slug);
    });

  if (singerSessions.length === 0) {
    notFound();
  }

  const singerName =
    singerSessions.find((s) => s.ministry?.name?.trim())?.ministry.name ||
    'Ministração';

  const latestPhotoUrl =
    singerSessions[0]?.ministry?.imageUrl?.trim() ||
    singerSessions.find((s) => s.ministry?.imageUrl?.trim())?.ministry.imageUrl ||
    singerSessions[0]?.styleCategory?.imageUrl ||
    '';

  return (
    <SingerProfileShell
      singerName={singerName}
      latestPhotoUrl={latestPhotoUrl}
      sessions={singerSessions}
      allCatalogSessions={allCatalog}
    />
  );
}
