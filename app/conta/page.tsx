import { listRemotePublicHtmlCatalog } from '@/lib/posts-store';
import AccountProfileShell from '@/components/AccountProfileShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Minha Conta | REC Music',
  description:
    'Acesse seus louvores favoritos, continue de onde parou e veja suas estatísticas.',
};

export default async function ContaPage() {
  const sessions = await listRemotePublicHtmlCatalog();
  return <AccountProfileShell sessions={sessions} />;
}
