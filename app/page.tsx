import { listRemotePublicHtmlCatalog } from '@/lib/posts-store';
import { getWeeklyTopSlugs } from '@/lib/analytics-store';
import NetflixHomeShell from '@/components/NetflixHomeShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function HomePage() {
  const [sessions, weeklyTopSlugs] = await Promise.all([
    listRemotePublicHtmlCatalog(),
    getWeeklyTopSlugs(10),
  ]);
  return (
    <NetflixHomeShell
      initialSessions={sessions}
      weeklyTopSlugs={weeklyTopSlugs}
    />
  );
}
