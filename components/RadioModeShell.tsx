'use client';

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Radio,
  Play,
  Pause,
  Sun,
  Moon,
  Shuffle,
  Disc3,
  AudioLines,
  SkipForward,
} from 'lucide-react';
import {
  WorshipSession,
  PlayerThemeMode,
  GLOBAL_THEME_STORAGE_KEY,
  GLOBAL_THEME_CHANGE_EVENT,
  classifyWorshipStyle,
  resolveSessionRhythm,
  formatTime,
} from '@/lib/worship-data';
import {
  CatalogNavItem,
  createFreshShuffleQueue,
  setCustomQueueOrder,
} from '@/lib/shuffle-queue';
import { useGlobalPlayer } from './GlobalPlayerProvider';

const CHURCH_LOGO_URL = 'https://i.ibb.co/bg5B2TgZ/logo.png';
const LEGACY_HOME_THEME_KEY = 'rec-music-home-theme-v2';

function subscribeHomeTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  };
}

interface RadioModeShellProps {
  initialSessions: WorshipSession[];
}

export default function RadioModeShell({ initialSessions }: RadioModeShellProps) {
  const {
    activeSession,
    currentTrack,
    isPlaying,
    playSession,
    togglePlay,
    navigateWorship,
    orderedQueueItems,
    jumpToQueueItem,
  } = useGlobalPlayer();

  const getThemeSnapshot = useCallback((): PlayerThemeMode => {
    try {
      const saved =
        localStorage.getItem(GLOBAL_THEME_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_HOME_THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage errors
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

  const sessionMap = useMemo(
    () => new Map(initialSessions.map((s) => [s.slug, s])),
    [initialSessions]
  );

  const catalogNav = useMemo<CatalogNavItem[]>(() => {
    return initialSessions.map((s) => {
      const rhythm = resolveSessionRhythm(s);
      return {
        slug: s.slug,
        href: s.href || `/p/${s.slug}`,
        title: s.titleParts.join(' + '),
        singer: s.ministry?.name || 'Ministração',
        recordedDate: s.recordedDate || '',
        recordedIsoDate: s.recordedIsoDate || '',
        sortTs: 0,
        rhythmStart: rhythm.start,
        rhythmEnd: rhythm.end,
      };
    });
  }, [initialSessions]);

  const stations = useMemo(() => {
    const calmList = initialSessions.filter((s) => {
      const r = resolveSessionRhythm(s);
      return r.start === 'calmo' || r.end === 'calmo';
    });
    const classicList = initialSessions.filter((s) => {
      const b = classifyWorshipStyle(s.styleCategory?.name);
      return b === 'classic' || b === 'harpa';
    });
    const contemporaryList = initialSessions.filter(
      (s) => classifyWorshipStyle(s.styleCategory?.name) === 'contemporary'
    );
    const jubilantList = initialSessions.filter((s) => {
      const r = resolveSessionRhythm(s);
      const b = classifyWorshipStyle(s.styleCategory?.name);
      return b === 'animated' || r.start === 'agitado' || r.end === 'agitado';
    });

    return [
      {
        id: 'adoracao-calma',
        title: 'Adoração Profunda',
        subtitle: 'Clima calmo, espontâneo e oração contínua',
        sessions: calmList.length > 0 ? calmList : initialSessions,
        gradient: 'from-[#1E293B] via-[#283645] to-[#0F172A]',
      },
      {
        id: 'contemporanea',
        title: 'Altar Contemporâneo',
        subtitle: 'Ministrações congregacionais ao vivo',
        sessions: contemporaryList.length > 0 ? contemporaryList : initialSessions,
        gradient: 'from-[#9A3412] via-[#C2410C] to-[#7C2D12]',
      },
      {
        id: 'classicos-harpa',
        title: 'Clássicos & Harpa',
        subtitle: 'Hinos históricos e adoração tradicional',
        sessions: classicList.length > 0 ? classicList : initialSessions,
        gradient: 'from-[#3F2E26] via-[#5A3D2B] to-[#241914]',
      },
      {
        id: 'jubilo',
        title: 'Júbilo & Celebração',
        subtitle: 'Louvores vibrantes e alegria no Espírito',
        sessions: jubilantList.length > 0 ? jubilantList : initialSessions,
        gradient: 'from-[#065F46] via-[#047857] to-[#064E3B]',
      },
    ];
  }, [initialSessions]);

  const startContinuousRadio = useCallback(
    (pool: WorshipSession[]) => {
      if (pool.length === 0) return;
      const shuffled = [...pool];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = tmp;
      }
      const first = shuffled[0];
      if (pool.length === initialSessions.length) {
        createFreshShuffleQueue(catalogNav, first.slug);
      } else {
        setCustomQueueOrder(
          shuffled.map((s) => s.slug),
          catalogNav,
          first.slug
        );
      }
      playSession(first, { startSec: 0, autoplay: true, freshQueue: false });
    },
    [catalogNav, initialSessions.length, playSession]
  );

  const upcomingSessions = useMemo(() => {
    if (orderedQueueItems.length > 0) {
      return orderedQueueItems
        .map((item) => sessionMap.get(item.slug))
        .filter((s): s is WorshipSession => Boolean(s))
        .slice(0, 10);
    }
    return initialSessions.slice(0, 10);
  }, [initialSessions, orderedQueueItems, sessionMap]);

  return (
    <div
      className={`${
        isDark ? 'dark' : ''
      } min-h-screen flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 pt-safe bg-white/95 dark:bg-[#12100E]/95 backdrop-blur-md border-b border-outline/50 dark:border-[#2A2420] transition-colors">
        <div className="h-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-9 h-9 rounded-full bg-white ring-1 ring-outline/60 dark:ring-white/20 p-0.5 flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={CHURCH_LOGO_URL}
                alt="REC Music"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-display text-[20px] sm:text-[22px] tracking-wide uppercase text-on-surface dark:text-[#F5F1ED] flex items-center gap-1">
                <span className="text-secondary dark:text-[#E85D24]">REC</span>
                <span>Music</span>
              </span>
              <span className="font-sans text-[10px] font-medium text-on-surface-variant dark:text-[#A69D95] hidden sm:block">
                Rádio Contínua
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
            className="h-10 px-3.5 rounded-full bg-surface-container-low dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] text-[12px] font-semibold flex items-center gap-2 hover:bg-surface-container dark:hover:bg-[#221D1A] transition-colors cursor-pointer"
          >
            {isDark ? (
              <>
                <Sun className="w-4 h-4 text-[#E85D24]" />
                <span className="hidden sm:inline">Modo Claro</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-secondary" />
                <span className="hidden sm:inline">Modo Escuro</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-44 flex flex-col gap-7">
        {/* Card Principal da Rádio REC */}
        <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#231B17] via-[#171311] to-[#3B170B] text-white p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(26,24,23,0.45)] border border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex flex-col gap-2 max-w-xl">
              <div className="flex items-center gap-2 text-[#FF8A5B] font-condensed text-[12px] uppercase tracking-[0.16em] font-bold">
                <Radio className="w-4 h-4" />
                <span>Estação Contínua</span>
              </div>

              <h1 className="font-display text-[32px] sm:text-[40px] leading-[1.02] uppercase tracking-wide [text-wrap:balance]">
                Rádio REC Music
              </h1>

              <p className="font-sans text-[13.5px] sm:text-[14.5px] text-white/80 leading-relaxed">
                Reprodução ininterrupta das ministrações ao vivo da Igreja Reviver Em Cristo. Dê play uma vez e continue navegando livremente pelo site.
              </p>

              {activeSession && currentTrack && (
                <div className="mt-1 flex items-center gap-2 text-[12.5px] text-white/90 font-sans">
                  <AudioLines
                    className={`w-4 h-4 text-[#FF8A5B] shrink-0 ${
                      isPlaying ? 'animate-pulse' : ''
                    }`}
                  />
                  <span className="truncate">
                    {isPlaying ? 'Tocando agora: ' : 'Pausado: '}
                    <strong>{currentTrack.title}</strong> · {activeSession.ministry.name}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {activeSession ? (
                <>
                  <button
                    type="button"
                    onClick={() => togglePlay('mini')}
                    className="h-12 px-6 rounded-full bg-white text-[#1A1817] font-sans text-[14px] font-bold inline-flex items-center gap-2 shadow-lg active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-4 h-4 fill-[#1A1817]" />
                        <span>Pausar Rádio</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-[#1A1817] ml-0.5" />
                        <span>Retomar Rádio</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateWorship(1, { navigateToPage: false })}
                    aria-label="Pular para próximo louvor da rádio"
                    title="Próximo louvor"
                    className="w-12 h-12 rounded-full bg-[#D94E18] hover:bg-[#E85D24] text-white flex items-center justify-center shadow-lg active:scale-95 transition-transform cursor-pointer"
                  >
                    <SkipForward className="w-5 h-5 fill-white" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => startContinuousRadio(initialSessions)}
                  className="h-12 px-6 rounded-full bg-[#D94E18] hover:bg-[#E85D24] text-white font-sans text-[14px] font-bold inline-flex items-center gap-2 shadow-lg active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-white ml-0.5" />
                  <span>Sintonizar Rádio</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Estações por Clima de Adoração */}
        <section className="flex flex-col gap-3.5">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-[22px] sm:text-[26px] leading-tight uppercase tracking-wide text-on-surface dark:text-[#F5F1ED]">
                Estações Temáticas
              </h2>
              <p className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95]">
                Escolha um clima de adoração para iniciar uma sequência automática
              </p>
            </div>
            <button
              type="button"
              onClick={() => startContinuousRadio(initialSessions)}
              className="h-9 px-3.5 rounded-full bg-surface-container-low dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] text-[12px] font-semibold text-secondary dark:text-[#E85D24] inline-flex items-center gap-1.5 hover:border-secondary cursor-pointer shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Misturar Tudo</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {stations.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => startContinuousRadio(st.sessions)}
                className={`group rounded-3xl p-5 bg-gradient-to-br ${st.gradient} text-white text-left shadow-sm hover:scale-[1.01] active:scale-[0.985] transition-transform cursor-pointer flex items-center justify-between gap-4 border border-white/10`}
              >
                <div className="min-w-0 flex flex-col gap-1">
                  <span className="font-condensed text-[11px] uppercase tracking-widest text-white/75 font-bold tabular-nums">
                    {st.sessions.length} {st.sessions.length === 1 ? 'louvor' : 'louvores'}
                  </span>
                  <h3 className="font-display text-[22px] leading-none uppercase tracking-wide">
                    {st.title}
                  </h3>
                  <p className="font-sans text-[12.5px] text-white/80 line-clamp-2 mt-0.5">
                    {st.subtitle}
                  </p>
                </div>

                <div className="w-12 h-12 rounded-full bg-white/15 group-hover:bg-white text-white group-hover:text-[#1A1817] flex items-center justify-center shrink-0 transition-colors">
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Programação na Fila */}
        <section className="flex flex-col gap-3.5">
          <div>
            <h2 className="font-display text-[22px] sm:text-[26px] leading-tight uppercase tracking-wide text-on-surface dark:text-[#F5F1ED]">
              Na Programação
            </h2>
            <p className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95]">
              Toque em qualquer ministração para sintonizar diretamente
            </p>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] divide-y divide-outline/40 dark:divide-[#2C2622] overflow-hidden">
            {upcomingSessions.map((sess, idx) => {
              const isCurrent = activeSession?.slug === sess.slug;
              return (
                <button
                  key={sess.slug}
                  type="button"
                  onClick={() => {
                    const navItem = catalogNav.find((n) => n.slug === sess.slug);
                    if (navItem) {
                      jumpToQueueItem(navItem, { navigateToPage: false });
                    } else {
                      playSession(sess, { autoplay: true });
                    }
                  }}
                  className={`w-full text-left p-3.5 flex items-center gap-3.5 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-secondary/10 dark:bg-[#D94E18]/15'
                      : 'hover:bg-surface-container-low/60 dark:hover:bg-[#221D1A]'
                  }`}
                >
                  <span
                    className={`w-6 text-center font-condensed text-[12px] font-bold tabular-nums shrink-0 ${
                      isCurrent
                        ? 'text-secondary dark:text-[#E85D24]'
                        : 'text-on-surface-variant dark:text-[#A69D95]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#191614] shrink-0">
                    {sess.ministry?.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={sess.ministry.imageUrl}
                        alt={sess.ministry.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-5 h-5 text-[#E85D24]" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`font-sans text-[14px] font-semibold truncate ${
                        isCurrent
                          ? 'text-secondary dark:text-[#E85D24]'
                          : 'text-on-surface dark:text-[#F5F1ED]'
                      }`}
                    >
                      {sess.titleParts.join(' + ')}
                    </p>
                    <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] truncate mt-0.5">
                      {sess.ministry?.name} · {formatTime(sess.defaultDurationSec)}
                    </p>
                  </div>

                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      isCurrent
                        ? 'bg-secondary dark:bg-[#D94E18] text-white'
                        : 'bg-surface-container-low dark:bg-[#221D1A] text-secondary dark:text-[#E85D24]'
                    }`}
                  >
                    {isCurrent && isPlaying ? (
                      <AudioLines className="w-4 h-4 animate-pulse" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
