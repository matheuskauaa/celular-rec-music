import { listRemotePublicHtmlCatalog } from '@/lib/posts-store';
import NetflixHomeShell from '@/components/NetflixHomeShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function HomePage() {
  const sessions = await listRemotePublicHtmlCatalog();
  return <NetflixHomeShell initialSessions={sessions} />;
}
