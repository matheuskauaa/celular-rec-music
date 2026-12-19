import { listRemotePublicHtmlCatalog } from '@/lib/posts-store';
import SearchExplorerShell from '@/components/SearchExplorerShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Busca & Calendário | REC Music',
  description:
    'Pesquise louvores por título, letra, quem ministra, data no calendário ou estilo de adoração.',
};

type SearchPanelParam = 'overview' | 'calendar' | 'ministries' | 'styles' | 'recent';

export default async function BuscaPage({
  searchParams,
}: {
  searchParams: Promise<{ panel?: string }>;
}) {
  const params = await searchParams;
  const rawPanel = (params?.panel || '').toLowerCase();
  const validPanels = new Set<SearchPanelParam>([
    'overview',
    'calendar',
    'ministries',
    'styles',
    'recent',
  ]);
  const initialPanel: SearchPanelParam = validPanels.has(rawPanel as SearchPanelParam)
    ? (rawPanel as SearchPanelParam)
    : 'overview';

  const sessions = await listRemotePublicHtmlCatalog();
  return (
    <SearchExplorerShell
      initialSessions={sessions}
      initialPanel={initialPanel}
    />
  );
}
