import { isAdminServerCookieValid } from '@/lib/admin-auth';
import AdminLoginGate from '@/components/AdminLoginGate';
import PostBuilderStudio from '@/components/PostBuilderStudio';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Painel Admin & CRM | REC Music',
  description:
    'Acesso restrito administrativo: estatísticas, CRM de contas Google, visualizações e gerenciador de louvores.',
};

export default async function CriarPostPage() {
  const authenticated = await isAdminServerCookieValid();
  if (!authenticated) {
    return <AdminLoginGate />;
  }
  return <PostBuilderStudio />;
}
