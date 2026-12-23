import { preload } from 'react-dom';
import { listRemotePublicHtmlCatalog } from '@/lib/posts-store';
import { getWeeklyTopSlugs } from '@/lib/analytics-store';
import { listRemoteChurchRecados } from '@/lib/recados-store';
import { parseFlexibleDate } from '@/lib/worship-data';
import NetflixHomeShell from '@/components/NetflixHomeShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function getSortTs(s: { recordedIsoDate?: string; recordedDate?: string; createdAt?: string }): number {
  const parsed = parseFlexibleDate(s.recordedIsoDate || s.recordedDate || s.createdAt);
  if (parsed) return parsed.getTime();
  if (s.createdAt) {
    const t = new Date(s.createdAt).getTime();
    if (Number.isFinite(t)) return t;
  }
  return 0;
}

export default async function HomePage() {
  const [sessions, weeklyTopSlugs, recadosData] = await Promise.all([
    listRemotePublicHtmlCatalog(),
    getWeeklyTopSlugs(10),
    listRemoteChurchRecados(),
  ]);

  // Preload the very first Hero highlight cover at highest priority so it renders first
  const newest = [...sessions].sort((a, b) => getSortTs(b) - getSortTs(a))[0];
  const heroCoverUrl = newest?.ministry?.imageUrl?.trim();
  if (heroCoverUrl) {
    preload(heroCoverUrl, {
      as: 'image',
      fetchPriority: 'high',
      referrerPolicy: 'no-referrer',
    });
  }

  return (
    <NetflixHomeShell
      initialSessions={sessions}
      weeklyTopSlugs={weeklyTopSlugs}
      initialRecados={recadosData.recados}
    />
  );
}
