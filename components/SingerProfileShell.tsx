'use client';

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Disc3, Play, Shuffle } from 'lucide-react';
import {
  WorshipSession,
  GLOBAL_THEME_STORAGE_KEY,
  GLOBAL_THEME_CHANGE_EVENT,
  PlayerThemeMode,
  resolveSessionRhythm,
  parseFlexibleDate,
} from '@/lib/worship-data';
import {
  CatalogNavItem,
  setCustomQueueOrder,
} from '@/lib/shuffle-queue';
import { useGlobalPlayer } from './GlobalPlayerProvider';
import { WorshipTitleParts, useLongPressWorship } from './WorshipUIHelpers';

const LEGACY_HOME_THEME_KEY = 'rec-music-home-theme-v2';

function subscribeHomeTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  };
}

function getSessionSortTs(session: WorshipSession): number {
  const parsed = parseFlexibleDate(
    session.recordedIsoDate || session.recordedDate || session.createdAt
  );
  if (parsed) return parsed.getTime();
  if (session.createdAt) {
    const t = new Date(session.createdAt).getTime();
    if (Number.isFinite(t)) return t;
  }
  return 0;
}

function withAutoplayHref(href?: string, slug?: string, freshQueue = false): string {
  const base = href || (slug ? `/p/${slug}` : '/');
  let next = base;
  if (!/(?:\?|&)autoplay=1(?:&|$)/.test(next)) {
    next = `${next}${next.includes('?') ? '&' : '?'}autoplay=1`;
  }
  if (freshQueue && !/(?:\?|&)queue=fresh(?:&|$)/.test(next)) {
    next = `${next}${next.includes('?') ? '&' : '?'}queue=fresh`;
  }
  return next;
}

function SingerTrackRow({
  session,
  onPlay,
  onLongPressTrigger,
}: {
  session: WorshipSession;
  onPlay: (session: WorshipSession) => void;
  onLongPressTrigger: (session: WorshipSession) => void;
}) {
  const { longPressBind, consumeTriggeredClick } = useLongPressWorship(
    session,
    onLongPressTrigger
  );
  const href = withAutoplayHref(session.href, session.slug, false);
  const thumbUrl = session.ministry?.imageUrl || session.styleCategory?.imageUrl || '';

  return (
    <Link
      href={href}
      {...longPressBind}
      onClick={(e) => {
        if (consumeTriggeredClick(e)) return;
        onPlay(session);
      }}
      className="group px-4 py-3.5 flex items-center gap-3.5 hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors select-none"
    >
      <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#16191D] border border-white/10 shrink-0">
        {thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbUrl}
            alt={session.titleParts.join(' + ')}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#2B201B] to-[#16181A]">
            <Disc3 className="w-6 h-6 text-[#E85D24]" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="font-sans text-[14px] sm:text-[15px] font-bold uppercase text-white leading-snug line-clamp-2 group-hover:text-[#FF8A5B] transition-colors">
          <WorshipTitleParts parts={session.titleParts} />
        </h2>
        <p className="font-sans text-[12px] text-white/65 truncate mt-0.5">
          {session.recordedDate} · {session.badgeLabel}
        </p>
      </div>

      <div className="w-10 h-10 rounded-full bg-white/[0.12] border border-white/10 text-white group-hover:bg-[#D94E18] group-hover:border-[#D94E18] flex items-center justify-center shrink-0 transition-colors">
        <Play className="w-4 h-4 fill-white ml-0.5" />
      </div>
    </Link>
  );
}

interface SingerProfileShellProps {
  singerName: string;
  latestPhotoUrl: string;
  sessions: WorshipSession[];
  allCatalogSessions: WorshipSession[];
}

export default function SingerProfileShell({
  singerName,
  latestPhotoUrl,
  sessions,
  allCatalogSessions,
}: SingerProfileShellProps) {
  const router = useRouter();
  const { primeSessionCache, playSession, openWorshipContextMenu } =
    useGlobalPlayer();

  useEffect(() => {
    primeSessionCache(sessions);
  }, [primeSessionCache, sessions]);

  const getThemeSnapshot = useCallback((): PlayerThemeMode => {
    try {
      const saved =
        localStorage.getItem(GLOBAL_THEME_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_HOME_THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore
    }
    return 'dark';
  }, []);

  const themeMode = useSyncExternalStore(
    subscribeHomeTheme,
    getThemeSnapshot,
    () => 'dark'
  );
  const isDark = themeMode === 'dark';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [isDark]);

  const catalogNav = useMemo<CatalogNavItem[]>(() => {
    const source = allCatalogSessions.length > 0 ? allCatalogSessions : sessions;
    return source.map((s) => {
      const rhythm = resolveSessionRhythm(s);
      return {
        slug: s.slug,
        href: s.href || `/p/${s.slug}`,
        title: s.titleParts.join(' + '),
        singer: s.ministry?.name || singerName,
        imageUrl: s.ministry?.imageUrl || '',
        recordedDate: s.recordedDate || '',
        recordedIsoDate: s.recordedIsoDate || '',
        sortTs: getSessionSortTs(s),
        rhythmStart: rhythm.start,
        rhythmEnd: rhythm.end,
      };
    });
  }, [allCatalogSessions, sessions, singerName]);

  const startSingerPlayback = useCallback(
    (shuffleOrder: boolean) => {
      if (sessions.length === 0) return;
      const list = [...sessions];
      if (shuffleOrder && list.length > 1) {
        for (let i = list.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = list[i];
          list[i] = list[j];
          list[j] = tmp;
        }
      }
      const first = list[0];
      setCustomQueueOrder(
        list.map((s) => s.slug),
        catalogNav,
        first.slug
      );
      playSession(first, { autoplay: true, freshQueue: false });
      router.push(withAutoplayHref(first.href, first.slug, false));
    },
    [catalogNav, playSession, router, sessions]
  );

  const handleRowPlay = useCallback(
    (target: WorshipSession) => {
      setCustomQueueOrder(
        sessions.map((s) => s.slug),
        catalogNav,
        target.slug
      );
      playSession(target, { autoplay: true, freshQueue: false });
    },
    [catalogNav, playSession, sessions]
  );

  return (
    <div className="min-h-screen relative flex flex-col bg-[#1B2226] text-white overflow-x-hidden">
      {/* Adaptive frosted background from singer's latest photo */}
      <div
        className="fixed inset-0 pointer-events-none overflow-hidden z-0"
        aria-hidden="true"
      >
        {latestPhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={latestPhotoUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center scale-125 blur-[40px] saturate-[1.3] brightness-[0.42] transform-gpu"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#2B201B] via-[#1E252A] to-[#121517]" />
        )}
        <div className="absolute inset-0 bg-[#1B2226]/45" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/25 to-black/75" />
      </div>

      {/* Main Content */}
      <div className="relative z-10 w-full pt-safe">
      <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-44 flex flex-col gap-6">
        {/* Top back button */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              if (
                typeof window !== 'undefined' &&
                window.history.length > 1 &&
                (!document.referrer ||
                  document.referrer.startsWith(window.location.origin))
              ) {
                router.back();
              } else {
                router.push('/');
              }
            }}
            aria-label="Voltar"
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="font-condensed text-[11px] uppercase tracking-[0.16em] text-white/65 font-bold">
            {sessions.length} {sessions.length === 1 ? 'ministração' : 'ministrações'}
          </span>
        </div>

        {/* Avatar + Singer Name + Action Pills */}
        <section className="flex flex-col items-center text-center gap-4 pt-1">
          <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden bg-[#181B1E] ring-2 ring-white/20 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.7)]">
            {latestPhotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={latestPhotoUrl}
                alt={singerName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#2B201B] to-[#16181A]">
                <Disc3 className="w-12 h-12 text-[#E85D24]" />
              </div>
            )}
          </div>

          <h1 className="font-sans text-[24px] sm:text-[28px] font-bold tracking-tight text-white leading-tight">
            {singerName}
          </h1>

          {/* Two action pills: Aleatório & Ouvir ministrações (no download button) */}
          <div className="w-full flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => startSingerPlayback(true)}
              className="flex-1 max-w-[200px] h-12 px-4 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white font-sans text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4 text-[#FF8A5B] shrink-0" />
              <span>Ordem Aleatória</span>
            </button>

            <button
              type="button"
              onClick={() => startSingerPlayback(false)}
              className="flex-1 max-w-[205px] h-12 px-4 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white font-sans text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-white shrink-0" />
              <span>Ouvir ministrações</span>
            </button>
          </div>
        </section>

        {/* Frosted list container of singer's worship sessions */}
        <section className="rounded-3xl bg-white/[0.08] backdrop-blur-xl border border-white/12 divide-y divide-white/10 overflow-hidden shadow-xl">
          {sessions.map((s) => (
            <SingerTrackRow
              key={s.slug}
              session={s}
              onPlay={handleRowPlay}
              onLongPressTrigger={openWorshipContextMenu}
            />
          ))}
        </section>
      </div>
      </div>
    </div>
  );
}
