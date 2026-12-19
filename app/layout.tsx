import type { Metadata, Viewport } from 'next';
import {
  Anton,
  Barlow_Condensed,
  DM_Sans,
  Playfair_Display,
  Oswald,
  Space_Grotesk,
  Caveat,
} from 'next/font/google';
import { GlobalPlayerProvider } from '@/components/GlobalPlayerProvider';
import WorshipRouteSplash from '@/components/WorshipRouteSplash';
import './globals.css';

const anton = Anton({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-anton',
  display: 'swap',
});

const barlowCondensed = Barlow_Condensed({
  weight: ['500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-barlow-condensed',
  display: 'swap',
});

const dmSans = DM_Sans({
  weight: ['400', '500', '600', '700', '800'],
  subsets: ['latin'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const playfairDisplay = Playfair_Display({
  weight: ['600', '700', '800'],
  style: ['normal', 'italic'],
  subsets: ['latin'],
  variable: '--font-playfair',
  display: 'swap',
});

const oswald = Oswald({
  weight: ['600', '700'],
  subsets: ['latin'],
  variable: '--font-oswald',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  weight: ['600', '700'],
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const caveat = Caveat({
  weight: ['600', '700'],
  subsets: ['latin'],
  variable: '--font-caveat',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'REC Music - Sessão de Louvor',
  description:
    'Player mobile de adoração ao vivo com setlist sincronizado, letras expansíveis e onda sonora interativa.',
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
    <html
      lang="pt-BR"
      className={`${anton.variable} ${barlowCondensed.variable} ${dmSans.variable} ${playfairDisplay.variable} ${oswald.variable} ${spaceGrotesk.variable} ${caveat.variable}`}
    >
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
