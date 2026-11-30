import { listRemotePublicHtmlCatalog } from '@/lib/posts-store';
import RadioModeShell from '@/components/RadioModeShell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Rádio Contínua | REC Music',
  description:
    'Ouça ministrações de louvor ao vivo em sequência contínua sem interrupções.',
};

export default async function RadioPage() {
  const sessions = await listRemotePublicHtmlCatalog();
  return <RadioModeShell initialSessions={sessions} />;
}
