import type { Metadata } from 'next';
import DownloadAppShell from '@/components/DownloadAppShell';

export const metadata: Metadata = {
  title: 'Baixar App Android · REC Music',
  description:
    'Passo a passo simples para baixar e instalar o aplicativo REC Music (.apk) no seu celular Android.',
};

export default function DownloadPage() {
  return <DownloadAppShell />;
}
