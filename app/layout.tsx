import type { Metadata, Viewport } from 'next';
import { GlobalPlayerProvider } from '@/components/GlobalPlayerProvider';
import WorshipRouteSplash from '@/components/WorshipRouteSplash';
import './globals.css';

const CHURCH_LOGO_FAVICON = 'https://i.ibb.co/bg5B2TgZ/logo.png';
const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Anton&family=Barlow+Condensed:wght@500;600;700&family=Caveat:wght@600;700&family=DM+Sans:wght@400;500;600;700;800&family=Oswald:wght@600;700&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,600;1,700;1,800&family=Space+Grotesk:wght@600;700&display=swap';

export const metadata: Metadata = {
  title: 'REC Music - Sessão de Louvor',
  description:
    'Player mobile de adoração ao vivo com setlist sincronizado, letras expansíveis e onda sonora interativa.',
  icons: {
    icon: [{ url: CHURCH_LOGO_FAVICON, type: 'image/png' }],
    shortcut: [CHURCH_LOGO_FAVICON],
    apple: [{ url: CHURCH_LOGO_FAVICON, type: 'image/png' }],
  },
  openGraph: {
    title: 'REC Music - Sessão de Louvor',
    description:
      'Player mobile de adoração ao vivo com setlist sincronizado, letras expansíveis e onda sonora interativa.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'REC Music - Sessão de Louvor',
    description:
      'Player mobile de adoração ao vivo com setlist sincronizado, letras expansíveis e onda sonora interativa.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#FAF7F5',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="icon" href={CHURCH_LOGO_FAVICON} type="image/png" />
        <link rel="apple-touch-icon" href={CHURCH_LOGO_FAVICON} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link rel="stylesheet" href={GOOGLE_FONTS_URL} />
      </head>
      <body
        className="bg-surface text-on-surface font-sans antialiased selection:bg-secondary/15 selection:text-secondary"
        suppressHydrationWarning
      >
        <GlobalPlayerProvider>
          <WorshipRouteSplash />
          {children}
        </GlobalPlayerProvider>
      </body>
    </html>
  );
}
