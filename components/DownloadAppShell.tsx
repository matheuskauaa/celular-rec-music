'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Download,
  Smartphone,
  ShieldCheck,
  FolderDown,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import {
  GLOBAL_THEME_CHANGE_EVENT,
  GLOBAL_THEME_STORAGE_KEY,
  PlayerThemeMode,
} from '@/lib/worship-data';
import { AppTopHeader } from './WorshipUIHelpers';
import { useGlobalPlayer } from './GlobalPlayerProvider';

/**
 * Atualize esta constante quando o link oficial do arquivo .apk estiver pronto.
 */
export const REC_MUSIC_APK_DOWNLOAD_URL = '';

const LEGACY_HOME_THEME_KEY = 'rec-music-home-theme-v2';

function subscribeHomeTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  };
}

const INSTALL_STEPS = [
  {
    number: '01',
    title: 'Baixe o aplicativo (.apk)',
    description:
      'Toque no botão abaixo para baixar o arquivo oficial do REC Music diretamente no seu celular Android.',
    Icon: FolderDown,
  },
  {
    number: '02',
    title: 'Permita a instalação',
    description:
      'Se o Android mostrar o aviso de segurança, toque em “Configurações” e ative “Permitir desta fonte” apenas para o seu navegador.',
    Icon: ShieldCheck,
  },
  {
    number: '03',
    title: 'Instale e abra',
    description:
      'Toque em “Instalar”. Em poucos segundos o ícone do REC Music aparecerá junto aos seus aplicativos.',
    Icon: Smartphone,
  },
  {
    number: '04',
    title: 'Ouça em segundo plano',
    description:
      'Pronto! Agora você pode navegar, bloquear a tela e continuar adorando com a reprodução contínua.',
    Icon: CheckCircle2,
  },
];

export default function DownloadAppShell() {
  const { openChurchModal } = useGlobalPlayer();

  const getThemeSnapshot = useCallback((): PlayerThemeMode => {
    try {
      const saved =
        localStorage.getItem(GLOBAL_THEME_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_HOME_THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore
    }
    return 'light';
  }, []);

  const themeMode = useSyncExternalStore(
    subscribeHomeTheme,
    getThemeSnapshot,
    () => 'light'
  );
  const isDark = themeMode === 'dark';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [isDark]);

  const handleToggleTheme = () => {
    const next: PlayerThemeMode = isDark ? 'light' : 'dark';
    try {
      localStorage.setItem(GLOBAL_THEME_STORAGE_KEY, next);
      window.dispatchEvent(new Event(GLOBAL_THEME_CHANGE_EVENT));
    } catch {
      // Ignore
    }
  };

  const hasApkLink = Boolean(REC_MUSIC_APK_DOWNLOAD_URL.trim());

  return (
    <div
      className={`${
        isDark ? 'dark' : ''
      } min-h-screen flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
    >
      <AppTopHeader
        variant="surface"
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onOpenChurchModal={openChurchModal}
        subtitle="Igreja Reviver Em Cristo"
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-36 flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="h-10 px-4 rounded-full bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] font-sans text-[13px] font-semibold inline-flex items-center gap-2 hover:border-secondary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </Link>
        </div>

        {/* Hero Download Card */}
        <section className="rounded-3xl bg-gradient-to-br from-[#231B17] via-[#171311] to-[#3B170B] text-white p-6 sm:p-8 border border-white/10 shadow-[0_20px_50px_-16px_rgba(26,24,23,0.45)] flex flex-col gap-4">
          <div className="inline-flex items-center gap-2 text-[#FF8A5B] font-condensed text-[11.5px] uppercase tracking-[0.16em] font-bold">
            <Sparkles className="w-4 h-4" />
            <span>Aplicativo Android</span>
          </div>

          <h1 className="font-display text-[30px] sm:text-[38px] leading-[1.03] uppercase tracking-wide [text-wrap:balance]">
            Instale o REC Music no seu celular
          </h1>

          <p className="font-sans text-[13.5px] sm:text-[14.5px] text-white/80 leading-relaxed max-w-xl">
            Siga o passo a passo abaixo para instalar o arquivo oficial (.apk) no seu Android e ouvir os louvores da Igreja Reviver Em Cristo com muito mais praticidade.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {hasApkLink ? (
              <a
                href={REC_MUSIC_APK_DOWNLOAD_URL}
                download
                className="h-12 px-6 rounded-full bg-[#D94E18] hover:bg-[#E85D24] text-white font-sans text-[14px] font-bold inline-flex items-center gap-2 shadow-lg active:scale-[0.98] transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Baixar REC Music (.apk)</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="h-12 px-6 rounded-full bg-white/15 border border-white/20 text-white/80 font-sans text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-not-allowed"
              >
                <Download className="w-4 h-4" />
                <span>Link do .apk em breve</span>
              </button>
            )}

            <span className="font-sans text-[12px] text-white/60">
              Compatível com Android 8.0 ou superior
            </span>
          </div>
        </section>

        {/* Step-by-step instructions */}
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-[22px] uppercase tracking-wide text-on-surface dark:text-[#F5F1ED]">
            Passo a passo
          </h2>

          <div className="flex flex-col gap-3">
            {INSTALL_STEPS.map((step) => {
              const Icon = step.Icon;
              return (
                <div
                  key={step.number}
                  className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-4 sm:p-5 flex items-start gap-4"
                >
                  <div className="w-11 h-11 rounded-2xl bg-secondary/10 dark:bg-[#D94E18]/15 border border-secondary/25 dark:border-[#E85D24]/35 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-secondary dark:text-[#E85D24]" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <span className="font-condensed text-[11px] uppercase tracking-[0.16em] font-bold text-secondary dark:text-[#E85D24]">
                      Passo {step.number}
                    </span>
                    <h3 className="font-sans text-[15px] font-bold text-on-surface dark:text-[#F5F1ED] mt-0.5">
                      {step.title}
                    </h3>
                    <p className="font-sans text-[13px] text-on-surface-variant dark:text-[#A69D95] leading-relaxed mt-1">
                      {step.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
