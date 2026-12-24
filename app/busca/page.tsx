import { listRemotePublicHtmlCatalog } from '@/lib/posts-store';
import { getWeeklyTopSlugs } from '@/lib/analytics-store';
import { listRemoteChurchRecados } from '@/lib/recados-store';
import SearchExplorerShell from '@/components/SearchExplorerShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Busca & Calendário | REC Music',
  description:
    'Pesquise louvores por título, letra, quem ministra, data no calendário ou estilo de adoração.',
};

type SearchPanelParam =
  | 'overview'
  | 'calendar'
  | 'agenda'
  | 'ministries'
  | 'cultos'
  | 'styles'
  | 'harpa'
  | 'top'
  | 'pray'
  | 'celebrate'
  | 'ceia'
  | 'classic'
  | 'recent';

export default async function BuscaPage({
  searchParams,
}: {
  searchParams: Promise<{ panel?: string; culto?: string; style?: string }>;
}) {
  const params = await searchParams;
  const rawPanel = (params?.panel || '').toLowerCase();
  const initialCulto = typeof params?.culto === 'string' ? params.culto.trim() : '';
  const initialStyle = typeof params?.style === 'string' ? params.style.trim() : '';
  const validPanels = new Set<SearchPanelParam>([
    'overview',
    'calendar',
    'agenda',
    'ministries',
    'cultos',
    'styles',
    'harpa',
    'top',
    'pray',
    'celebrate',
    'ceia',
    'classic',
    'recent',
  ]);
  const initialPanel: SearchPanelParam = validPanels.has(rawPanel as SearchPanelParam)
    ? (rawPanel as SearchPanelParam)
    : 'overview';

  const [sessions, weeklyTopSlugs, recadosData] = await Promise.all([
    listRemotePublicHtmlCatalog(),
    getWeeklyTopSlugs(10),
    listRemoteChurchRecados(),
  ]);

  return (
    <SearchExplorerShell
      initialSessions={sessions}
      initialPanel={initialPanel}
      initialCulto={initialCulto || undefined}
      initialStyle={initialStyle || undefined}
      weeklyTopSlugs={weeklyTopSlugs}
      initialRecados={recadosData.recados}
    />
  );
}
