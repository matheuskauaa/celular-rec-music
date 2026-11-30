import { listRemotePublicHtmlCatalog } from '@/lib/posts-store';
import SearchExplorerShell from '@/components/SearchExplorerShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Busca & Calendário | REC Music',
  description:
    'Pesquise louvores por título, letra, quem ministra, data no calendário ou estilo de adoração.',
};

export default async function BuscaPage() {
  const sessions = await listRemotePublicHtmlCatalog();
  return <SearchExplorerShell initialSessions={sessions} />;
}
