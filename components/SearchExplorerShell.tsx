'use client';

import {
  useState,
  useMemo,
  useEffect,
  useCallback,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Calendar,
  Mic2,
  Disc3,
  Sparkles,
  Play,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Clock,
  X,
  ListOrdered,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import {
  ChurchRecado,
  buildRecadoPlaylistHref,
  getUpcomingRecados,
} from '@/lib/recados-types';
import ChurchNoticeBanner, { ChurchCalendarCard } from './ChurchNoticeBanner';
import {
  WorshipSession,
  PlayerThemeMode,
  GLOBAL_THEME_STORAGE_KEY,
  GLOBAL_THEME_CHANGE_EVENT,
  formatTime,
  resolveSessionDurationSec,
  parseFlexibleDate,
  toIsoDateString,
  computeRelativeDateLabel,
  classifyWorshipStyle,
  isWithinLastWeek,
  resolveSessionRhythm,
  getMinistrySlug,
} from '@/lib/worship-data';
import {
  CatalogNavItem,
  setCustomQueueOrder,
} from '@/lib/shuffle-queue';
import { useGlobalPlayer } from './GlobalPlayerProvider';
import {
  AppTopHeader,
  SmartCoverImage,
  WorshipTitleParts,
  useLongPressWorship,
} from './WorshipUIHelpers';

const LEGACY_HOME_THEME_KEY = 'rec-music-home-theme-v2';
const emptySubscribe = () => () => {};

type ExplorerPanel =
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

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function subscribeHomeTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  };
}

function normalizeSearchText(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function getBucketLabel(
  session: WorshipSession,
  todayMidnightTs: number | null
): string[] {
  const labels: string[] = [];
  const bucket = classifyWorshipStyle(session.styleCategory?.name);
  if (bucket === 'classic') labels.push('Clássicos Inesquecíveis Clássico');
  if (bucket === 'contemporary') labels.push('Contemporâneos Contemporâneo');
  if (bucket === 'harpa') labels.push('Harpa Cristã');
  if (bucket === 'animated') labels.push('Animados Júbilo');
  const d = session.recordedIsoDate || session.recordedDate || session.createdAt;
  if (todayMidnightTs !== null && isWithinLastWeek(d, todayMidnightTs)) {
    labels.push('Última Semana Novidades Recente');
  }
  return labels;
}

function withAutoplayHref(
  href?: string,
  slug?: string,
  freshQueue = true
): string {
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

function getSessionIsoDay(session: WorshipSession): string | null {
  const parsed = parseFlexibleDate(
    session.recordedIsoDate || session.recordedDate || session.createdAt
  );
  if (!parsed) return null;
  return toIsoDateString(parsed);
}

function extractHarpaNumber(session: WorshipSession): number {
  const haystack = `${session.titleParts.join(' ')} ${session.tracks
    .map((t) => t.title)
    .join(' ')}`;
  const match =
    /(?:harpa(?:\s+crista)?|hc|hino)?\s*[#nº°.\-]*\s*(\d{1,3})\b/i.exec(haystack);
  if (match) {
    const n = Number(match[1]);
    if (Number.isFinite(n) && n > 0 && n <= 640) return n;
  }
  return 9999;
}

function pickUniqueImages(sessions: WorshipSession[], limit = 4): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of sessions) {
    const url = (s.ministry?.imageUrl || '').trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= limit) break;
  }
  return out;
}

function deterministicRotate<T>(items: T[], seed: number): T[] {
  if (items.length <= 1) return items;
  const offset = Math.abs(seed) % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

function allocateUniqueTileImages(
  specs: { key: string; preferred: string[]; max: number }[],
  globalPool: string[]
): Record<string, string[]> {
  const uniqueGlobal: string[] = [];
  const globalSeen = new Set<string>();
  for (const url of globalPool) {
    const clean = (url || '').trim();
    if (!clean || globalSeen.has(clean)) continue;
    globalSeen.add(clean);
    uniqueGlobal.push(clean);
  }

  const used = new Set<string>();
  const result: Record<string, string[]> = {};
  for (const s of specs) {
    result[s.key] = [];
  }

  const maxSlots = specs.reduce((acc, s) => Math.max(acc, s.max), 0);

  // Pass 1: Fill round-robin using each tile's own unique images first (never repeating globally)
  for (let round = 0; round < maxSlots; round++) {
    for (const s of specs) {
      if (result[s.key].length >= s.max) continue;
      for (const candidate of s.preferred) {
        const clean = (candidate || '').trim();
        if (!clean || used.has(clean)) continue;
        used.add(clean);
        result[s.key].push(clean);
        break;
      }
    }
  }

  // Pass 2: Fill any remaining slots with varied unused images from the global pool (still zero repeats!)
  for (let round = 0; round < maxSlots; round++) {
    specs.forEach((s, idx) => {
      if (result[s.key].length >= s.max) return;
      const rotated = deterministicRotate(uniqueGlobal, (idx + 1) * 7 + round * 3);
      for (const candidate of rotated) {
        if (used.has(candidate)) continue;
        used.add(candidate);
        result[s.key].push(candidate);
        break;
      }
    });
  }

  return result;
}

function CollageTile({
  title,
  tintColor,
  gradientCss,
  images,
  onClick,
  wide = false,
}: {
  title: string;
  tintColor: string;
  gradientCss: string;
  images: string[];
  onClick: () => void;
  wide?: boolean;
}) {
  const maxAllowed = wide ? 2 : 4;
  const collageImgs: string[] = [];
  const localSeen = new Set<string>();
  for (const raw of images) {
    const clean = (raw || '').trim();
    if (!clean || localSeen.has(clean)) continue;
    localSeen.add(clean);
    collageImgs.push(clean);
    if (collageImgs.length >= maxAllowed) break;
  }

  const gridLayoutClass =
    collageImgs.length === 1
      ? 'grid-cols-1 grid-rows-1'
      : collageImgs.length === 2
      ? 'grid-cols-2 grid-rows-1'
      : 'grid-cols-2 grid-rows-2';

  return (
    <button
      type="button"
      onClick={onClick}
      style={{ backgroundColor: tintColor }}
      className={`group relative ${
        wide
          ? 'w-full h-[104px] sm:h-[118px] rounded-[22px]'
          : 'w-full aspect-[16/10] sm:aspect-[16/9.5] rounded-[20px]'
      } overflow-hidden text-left shadow-[0_12px_28px_-14px_rgba(0,0,0,0.4)] hover:scale-[1.015] active:scale-[0.985] transition-transform duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80`}
    >
      {/* Subtle tinted photo collage with strictly unique images (no duplicates) */}
      {collageImgs.length > 0 && (
        <div
          className={`absolute inset-0 grid ${gridLayoutClass} gap-[1.5px] opacity-55 mix-blend-luminosity scale-[1.01] group-hover:scale-[1.06] transition-transform duration-500 pointer-events-none`}
        >
          {collageImgs.map((src, idx) => (
            <div
              key={`${title}-img-${idx}`}
              className={`w-full h-full overflow-hidden ${
                collageImgs.length === 3 && idx === 2 ? 'col-span-2' : ''
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-top"
              />
            </div>
          ))}
        </div>
      )}

      {/* Color tint & bottom legibility wash */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ backgroundImage: gradientCss }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent pointer-events-none" />

      {/* Minimal crisp white title only */}
      <div
        className={`relative z-10 h-full w-full flex flex-col justify-end ${
          wide ? 'p-5 sm:p-6' : 'p-3.5 sm:p-4'
        }`}
      >
        <h2
          className={`font-sans ${
            wide ? 'text-[22px] sm:text-[26px]' : 'text-[16px] sm:text-[18.5px]'
          } font-extrabold text-white tracking-[-0.01em] leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]`}
        >
          {title}
        </h2>
      </div>
    </button>
  );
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

function SessionThumb({
  src,
  alt,
  name,
}: {
  src?: string;
  alt: string;
  name: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    const initials = name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#2B201B] via-[#1C1613] to-[#39160A] flex items-center justify-center text-[#FF8A5B] font-display text-sm">
        {initials || <Disc3 className="w-5 h-5" />}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover object-top"
    />
  );
}

function SearchSongLink({
  session,
  subtitle,
  lyricLine,
  rankIndex,
  rightSlot,
  onPlay,
  onLongPressTrigger,
  className,
}: {
  session: WorshipSession;
  subtitle: React.ReactNode;
  lyricLine?: string | null;
  rankIndex?: number;
  rightSlot?: React.ReactNode;
  onPlay: (session: WorshipSession) => void;
  onLongPressTrigger: (session: WorshipSession) => void;
  className?: string;
}) {
  const { longPressBind, consumeTriggeredClick } = useLongPressWorship(
    session,
    onLongPressTrigger
  );
  return (
    <Link
      href={withAutoplayHref(session.href, session.slug)}
      {...longPressBind}
      onClick={(e) => {
        if (consumeTriggeredClick(e)) return;
        onPlay(session);
      }}
      className={className}
    >
      {typeof rankIndex === 'number' && (
        <span className="font-condensed text-[13px] font-bold text-secondary dark:text-[#E85D24] w-6 text-center tabular-nums shrink-0">
          {String(rankIndex + 1).padStart(2, '0')}
        </span>
      )}
      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden bg-[#191614] border border-outline/40 dark:border-[#2C2622] shrink-0">
        <SessionThumb
          src={session.ministry.imageUrl}
          alt={session.ministry.name}
          name={session.ministry.name}
        />
      </div>
      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
        <p className="font-sans text-[14px] sm:text-[15px] font-bold text-on-surface dark:text-[#F5F1ED] group-hover:text-secondary dark:group-hover:text-[#E85D24] transition-colors truncate">
          <WorshipTitleParts parts={session.titleParts} />
        </p>
        <div className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] truncate">
          {subtitle}
        </div>
        {lyricLine && (
          <p className="font-sans text-[11.5px] italic text-secondary dark:text-[#FF8A5B] truncate mt-0.5">
            Letra: &ldquo;{lyricLine}&rdquo;
          </p>
        )}
      </div>
      {rightSlot}
    </Link>
  );
}

interface SearchExplorerShellProps {
  initialSessions: WorshipSession[];
  initialPanel?: ExplorerPanel;
  initialCulto?: string;
  initialStyle?: string;
  weeklyTopSlugs?: string[];
  initialRecados?: ChurchRecado[];
}

export default function SearchExplorerShell({
  initialSessions,
  initialPanel = 'overview',
  initialCulto,
  initialStyle,
  weeklyTopSlugs = [],
  initialRecados = [],
}: SearchExplorerShellProps) {
  const router = useRouter();
  const {
    playSession,
    primeSessionCache,
    openWorshipContextMenu,
    openChurchModal,
  } = useGlobalPlayer();
  const [query, setQuery] = useState('');
  const [activePanel, setActivePanel] = useState<ExplorerPanel>(initialPanel);
  const [selectedStyleBucket, setSelectedStyleBucket] = useState<string | null>(
    initialStyle || null
  );
  const [selectedCultoLabel, setSelectedCultoLabel] = useState<string | null>(
    initialCulto || null
  );
  const [recados, setRecados] = useState<ChurchRecado[]>(initialRecados);
  const [selectedRecadoBanner, setSelectedRecadoBanner] = useState<ChurchRecado | null>(
    null
  );
  const [nowTs, setNowTs] = useState<number | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setNowTs(Date.now()));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    let mounted = true;
    fetch('/api/recados', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { recados?: ChurchRecado[] } | null) => {
        if (!mounted || !Array.isArray(data?.recados)) return;
        setRecados(data.recados);
      })
      .catch(() => {
        // Keep initial SSR recados
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    primeSessionCache(initialSessions);
  }, [initialSessions, primeSessionCache]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setActivePanel(initialPanel);
      if (initialCulto !== undefined) setSelectedCultoLabel(initialCulto || null);
      if (initialStyle !== undefined) setSelectedStyleBucket(initialStyle || null);
    });
    return () => cancelAnimationFrame(raf);
  }, [initialPanel, initialCulto, initialStyle]);

  useEffect(() => {
    const handleReset = () => {
      setQuery('');
      setActivePanel('overview');
      setSelectedStyleBucket(null);
      setSelectedCultoLabel(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('rec-music-reset-search', handleReset);
    return () => window.removeEventListener('rec-music-reset-search', handleReset);
  }, []);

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
      // Ignore storage errors
    }
  };

  const todayMidnightTs = useSyncExternalStore(
    emptySubscribe,
    () => {
      const d = new Date();
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    },
    () => null
  );

  const getRelativeLabel = useCallback(
    (s: WorshipSession) => {
      if (todayMidnightTs === null) return s.recordedDate;
      return (
        computeRelativeDateLabel(
          s.recordedIsoDate || s.recordedDate || s.createdAt,
          s.slug,
          todayMidnightTs
        ) || s.recordedDate
      );
    },
    [todayMidnightTs]
  );

  // Catalog sorted newest -> oldest
  const chronologicalDesc = useMemo(() => {
    return [...initialSessions].sort((a, b) => {
      const diff = getSessionSortTs(b) - getSessionSortTs(a);
      if (diff !== 0) return diff;
      return a.slug.localeCompare(b.slug);
    });
  }, [initialSessions]);

  const toCatalogNavItem = useCallback(
    (s: WorshipSession): CatalogNavItem => {
      const rhythm = resolveSessionRhythm(s);
      return {
        slug: s.slug,
        href: s.href || `/p/${s.slug}`,
        title: s.titleParts.join(' + '),
        singer: s.ministry?.name || 'Ministração',
        imageUrl: s.ministry?.imageUrl || '',
        recordedDate: s.recordedDate || '',
        recordedIsoDate: s.recordedIsoDate || '',
        sortTs: getSessionSortTs(s),
        rhythmStart: rhythm.start,
        rhythmEnd: rhythm.end,
      };
    },
    []
  );

  const launchOrderedPlayback = useCallback(
    (orderedSessions: WorshipSession[], startSlug?: string) => {
      if (orderedSessions.length === 0) return;
      const allNav = chronologicalDesc.map(toCatalogNavItem);
      const slugs = orderedSessions.map((s) => s.slug);
      const chosenSlug =
        startSlug && slugs.includes(startSlug) ? startSlug : slugs[0];
      const chosenSession =
        orderedSessions.find((s) => s.slug === chosenSlug) || orderedSessions[0];
      setCustomQueueOrder(slugs, allNav, chosenSlug);
      playSession(chosenSession, {
        autoplay: true,
        freshQueue: false,
      });
      router.push(
        withAutoplayHref(chosenSession.href, chosenSession.slug, false)
      );
    },
    [chronologicalDesc, playSession, router, toCatalogNavItem]
  );

  // Recent worships grouped by culto (Culto de Ensino = Manhã, all others = Noite)
  const recentServiceGroups = useMemo(() => {
    const groups: {
      key: string;
      badgeLabel: string;
      turno: 'Manhã' | 'Noite';
      dateLabel: string;
      sessions: WorshipSession[];
    }[] = [];
    const indexByKey = new Map<string, number>();

    for (const s of chronologicalDesc) {
      const badgeLabel = (s.badgeLabel || 'Culto ao Vivo').trim();
      const normBadge = badgeLabel
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const turno: 'Manhã' | 'Noite' = normBadge.includes('ensino')
        ? 'Manhã'
        : 'Noite';
      const dateLabel = (s.recordedDate || '').trim();
      const dateKey = (s.recordedIsoDate || dateLabel || s.slug).slice(0, 10);
      const key = `${normBadge}::${dateKey}`;

      const existingIdx = indexByKey.get(key);
      if (existingIdx !== undefined) {
        groups[existingIdx].sessions.push(s);
      } else {
        indexByKey.set(key, groups.length);
        groups.push({
          key,
          badgeLabel,
          turno,
          dateLabel,
          sessions: [s],
        });
      }
    }

    return groups;
  }, [chronologicalDesc]);

  // Prioritized search: 1º "Louvores" (exact title match first, then partial title, then metadata)
  // 2º "Nas letras" (lyric-only matches with matched excerpt). Groups are never mixed.
  const searchGroups = useMemo(() => {
    const normQuery = normalizeSearchText(query);
    if (!normQuery) {
      return {
        titleResults: [] as { session: WorshipSession; rank: number }[],
        lyricResults: [] as { session: WorshipSession; matchedLyricLine: string }[],
        allSessions: [] as WorshipSession[],
      };
    }
    const tokens = normQuery.split(/\s+/).filter(Boolean);

    const titleResults: { session: WorshipSession; rank: number }[] = [];
    const lyricResults: { session: WorshipSession; matchedLyricLine: string }[] = [];

    for (const session of chronologicalDesc) {
      const joinedTitleNorm = normalizeSearchText(session.titleParts.join(' '));
      const titlePartsNorm = session.titleParts.map((p) => normalizeSearchText(p));
      const trackTitlesNorm = session.tracks.map((t) => normalizeSearchText(t.title));

      const exactTitleMatch =
        joinedTitleNorm === normQuery ||
        titlePartsNorm.some((p) => p === normQuery) ||
        trackTitlesNorm.some((t) => t === normQuery);

      const allTitlesHaystack = `${joinedTitleNorm} ${trackTitlesNorm.join(' ')}`;
      const phraseInTitle = allTitlesHaystack.includes(normQuery);
      const allTokensInTitle = tokens.every((tk) => allTitlesHaystack.includes(tk));

      if (exactTitleMatch || phraseInTitle || allTokensInTitle) {
        const rank = exactTitleMatch ? 0 : phraseInTitle ? 1 : 2;
        titleResults.push({ session, rank });
        continue;
      }

      const allLyricsLines = session.tracks.flatMap((t) => t.lyrics || []);
      const lyricsNorm = normalizeSearchText(allLyricsLines.join(' '));
      const matchesAllInLyrics = tokens.every((tk) => lyricsNorm.includes(tk));

      if (matchesAllInLyrics) {
        let matchedLyricLine = '';
        for (const line of allLyricsLines) {
          const normLine = normalizeSearchText(line);
          if (normLine.includes(normQuery)) {
            matchedLyricLine = line.trim();
            break;
          }
        }
        if (!matchedLyricLine) {
          for (const line of allLyricsLines) {
            const normLine = normalizeSearchText(line);
            if (tokens.some((tk) => normLine.includes(tk))) {
              matchedLyricLine = line.trim();
              break;
            }
          }
        }
        if (matchedLyricLine) {
          lyricResults.push({ session, matchedLyricLine });
          continue;
        }
      }

      const parsed = parseFlexibleDate(
        session.recordedIsoDate || session.recordedDate || session.createdAt
      );
      const brDate = parsed
        ? `${String(parsed.getDate()).padStart(2, '0')}/${String(
            parsed.getMonth() + 1
          ).padStart(2, '0')}/${parsed.getFullYear()}`
        : '';
      const monthYear = parsed
        ? `${MONTH_NAMES_PT[parsed.getMonth()]} ${parsed.getFullYear()}`
        : '';

      const metaHaystack = normalizeSearchText(
        [
          session.tracks.map((t) => t.artist).join(' '),
          session.ministry?.name || '',
          session.ministry?.role || '',
          session.badgeLabel || '',
          session.styleCategory?.name || '',
          session.styleCategory?.subtitle || '',
          session.recordedDate || '',
          session.recordedIsoDate || '',
          brDate,
          monthYear,
          ...getBucketLabel(session, todayMidnightTs),
        ].join(' ')
      );
      if (tokens.every((tk) => metaHaystack.includes(tk))) {
        titleResults.push({ session, rank: 3 });
      }
    }

    titleResults.sort((a, b) => a.rank - b.rank);

    const allSessions = [
      ...titleResults.map((r) => r.session),
      ...lyricResults.map((r) => r.session),
    ];

    return { titleResults, lyricResults, allSessions };
  }, [chronologicalDesc, query, todayMidnightTs]);

  // Calendar state grouped by YYYY-MM-DD and YYYY-MM
  const calendarData = useMemo(() => {
    const byDay = new Map<string, WorshipSession[]>();
    const monthsMap = new Map<string, { year: number; month: number; count: number }>();

    for (const s of chronologicalDesc) {
      const isoDay = getSessionIsoDay(s);
      if (!isoDay) continue;
      const list = byDay.get(isoDay) || [];
      list.push(s);
      byDay.set(isoDay, list);

      const ym = isoDay.slice(0, 7);
      const [yStr, mStr] = ym.split('-');
      const existing = monthsMap.get(ym);
      if (existing) {
        existing.count += 1;
      } else {
        monthsMap.set(ym, {
          year: Number(yStr),
          month: Number(mStr) - 1,
          count: 1,
        });
      }
    }

    const activeMonths = Array.from(monthsMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, val]) => ({ key, ...val }));

    return { byDay, activeMonths };
  }, [chronologicalDesc]);

  const initialCalMonth = calendarData.activeMonths[0] || {
    year: 2026,
    month: 10,
  };
  const [calYear, setCalYear] = useState<number>(initialCalMonth.year);
  const [calMonth, setCalMonth] = useState<number>(initialCalMonth.month);
  const [selectedCalDay, setSelectedCalDay] = useState<string | null>(() => {
    const firstDate = chronologicalDesc.find((s) => getSessionIsoDay(s));
    return firstDate ? getSessionIsoDay(firstDate) : null;
  });

  const shiftMonth = (delta: number) => {
    const nextDate = new Date(calYear, calMonth + delta, 1);
    setCalYear(nextDate.getFullYear());
    setCalMonth(nextDate.getMonth());
  };

  const monthCells = useMemo(() => {
    const firstWeekday = new Date(calYear, calMonth, 1).getDay();
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: ({ day: number; iso: string; sessions: WorshipSession[] } | null)[] =
      [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(
        d
      ).padStart(2, '0')}`;
      cells.push({
        day: d,
        iso,
        sessions: calendarData.byDay.get(iso) || [],
      });
    }
    return cells;
  }, [calMonth, calYear, calendarData.byDay]);

  const currentMonthSessions = useMemo(() => {
    const prefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-`;
    return chronologicalDesc.filter((s) => {
      const iso = getSessionIsoDay(s);
      return iso ? iso.startsWith(prefix) : false;
    });
  }, [calMonth, calYear, chronologicalDesc]);

  // Ministers ("Vozes do Altar") grouped dynamically
  const ministriesList = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        role: string;
        imageUrl: string;
        sessions: WorshipSession[];
      }
    >();
    for (const s of chronologicalDesc) {
      const name = (s.ministry?.name || 'Ministério de Louvor').trim();
      const key = normalizeSearchText(name);
      const ex = map.get(key);
      if (ex) {
        ex.sessions.push(s);
        if (!ex.imageUrl && s.ministry?.imageUrl) ex.imageUrl = s.ministry.imageUrl;
      } else {
        map.set(key, {
          name,
          role: s.ministry?.role || 'Ministração',
          imageUrl: s.ministry?.imageUrl || '',
          sessions: [s],
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.sessions.length - a.sessions.length
    );
  }, [chronologicalDesc]);

  // Styles grouped dynamically (showing only categories with sessions!)
  const stylesList = useMemo(() => {
    const groups: {
      id: string;
      label: string;
      description: string;
      accentBg: string;
      sessions: WorshipSession[];
    }[] = [
      {
        id: 'contemporary',
        label: 'Contemporâneos',
        description: 'Adoração congregacional e arranjos atuais gravados ao vivo',
        accentBg: 'from-[#C2410C] to-[#EA580C]',
        sessions: [],
      },
      {
        id: 'classic',
        label: 'Clássicos Inesquecíveis',
        description: 'Louvores clássicos e hinos marcantes da igreja',
        accentBg: 'from-[#7C2D12] to-[#B45309]',
        sessions: [],
      },
      {
        id: 'harpa',
        label: 'Harpa Cristã',
        description: 'Hinos tradicionais da Harpa Cristã ministrados ao vivo',
        accentBg: 'from-[#1E3A8A] to-[#2563EB]',
        sessions: [],
      },
      {
        id: 'animated',
        label: 'Animados',
        description: 'Canções de júbilo, celebração e alegria',
        accentBg: 'from-[#065F46] to-[#059669]',
        sessions: [],
      },
      {
        id: 'other',
        label: 'Outros Estilos',
        description: 'Demais ministrações gravadas nos cultos',
        accentBg: 'from-[#3F3F46] to-[#52525B]',
        sessions: [],
      },
    ];

    const byId = new Map(groups.map((g) => [g.id, g]));
    for (const s of chronologicalDesc) {
      const bucket = classifyWorshipStyle(s.styleCategory?.name);
      byId.get(bucket)?.sessions.push(s);
    }
    return groups.filter((g) => g.sessions.length > 0);
  }, [chronologicalDesc]);

  const stylesSummaryText = useMemo(() => {
    const labels = stylesList.map((g) => g.label.replace(' Inesquecíveis', ''));
    if (labels.length === 0) return 'Nenhum estilo cadastrado ainda';
    if (labels.length === 1) return `Explore louvores no estilo ${labels[0]}`;
    const last = labels[labels.length - 1];
    const head = labels.slice(0, -1).join(', ');
    return `Navegue entre ${head} e ${last}`;
  }, [stylesList]);

  const activeStyleGroup = useMemo(() => {
    if (!selectedStyleBucket) return stylesList[0] || null;
    const normTarget = normalizeSearchText(selectedStyleBucket);
    return (
      stylesList.find((g) => g.id === selectedStyleBucket) ||
      stylesList.find(
        (g) =>
          normalizeSearchText(g.id) === normTarget ||
          normalizeSearchText(g.label).includes(normTarget)
      ) ||
      stylesList[0] ||
      null
    );
  }, [selectedStyleBucket, stylesList]);

  // Upcoming church recados
  const upcomingRecados = useMemo(
    () => (nowTs === null ? [] : getUpcomingRecados(recados, nowTs)),
    [recados, nowTs]
  );

  // Tipos de culto grouped dynamically
  const cultoGroups = useMemo(() => {
    const map = new Map<string, WorshipSession[]>();
    for (const s of chronologicalDesc) {
      const label = (s.badgeLabel || 'Culto ao Vivo').trim();
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(s);
    }
    return Array.from(map.entries())
      .map(([label, sessions]) => ({ label, sessions }))
      .sort((a, b) => b.sessions.length - a.sessions.length);
  }, [chronologicalDesc]);

  const activeCultoGroup = useMemo(() => {
    if (!selectedCultoLabel) return cultoGroups[0] || null;
    const normTarget = normalizeSearchText(selectedCultoLabel);
    const shortTarget = normTarget.replace(/\bculto\s+(de|da|do)\b/g, '').trim();
    return (
      cultoGroups.find((g) => g.label === selectedCultoLabel) ||
      cultoGroups.find((g) => normalizeSearchText(g.label) === normTarget) ||
      (shortTarget
        ? cultoGroups.find((g) => normalizeSearchText(g.label).includes(shortTarget))
        : undefined) ||
      cultoGroups[0] ||
      null
    );
  }, [selectedCultoLabel, cultoGroups]);

  // Harpa Cristã: all sessions where any track lists "Harpa Cristã" as one of the composers
  const harpaSessions = useMemo(() => {
    return chronologicalDesc
      .filter((s) => {
        const hasHarpaComposer = s.tracks.some((t) => {
          const normArtist = normalizeSearchText(t.artist || '');
          return normArtist.includes('harpa crista') || normArtist.includes('harpa');
        });
        if (hasHarpaComposer) return true;
        if (classifyWorshipStyle(s.styleCategory?.name) === 'harpa') return true;
        const normTitleStyle = normalizeSearchText(
          `${s.styleCategory?.name || ''} ${s.titleParts.join(' ')}`
        );
        return normTitleStyle.includes('harpa crista');
      })
      .sort((a, b) => {
        const numDiff = extractHarpaNumber(a) - extractHarpaNumber(b);
        if (numDiff !== 0) return numDiff;
        return getSessionSortTs(b) - getSessionSortTs(a);
      });
  }, [chronologicalDesc]);

  // Top 10 mais vistos da semana
  const topWeeklySessions = useMemo(() => {
    const bySlug = new Map(chronologicalDesc.map((s) => [s.slug, s]));
    const picked: WorshipSession[] = [];
    const seen = new Set<string>();
    for (const slug of weeklyTopSlugs) {
      const found = bySlug.get(slug);
      if (found && !seen.has(found.slug)) {
        picked.push(found);
        seen.add(found.slug);
      }
      if (picked.length >= 10) break;
    }
    if (picked.length < 10) {
      for (const s of chronologicalDesc) {
        if (!seen.has(s.slug)) {
          picked.push(s);
          seen.add(s.slug);
        }
        if (picked.length >= 10) break;
      }
    }
    return picked.slice(0, 10);
  }, [chronologicalDesc, weeklyTopSlugs]);

  // Para orar (calmos)
  const praySessions = useMemo(() => {
    return chronologicalDesc.filter((s) => {
      const rhythm = resolveSessionRhythm(s);
      const rStart = normalizeSearchText(rhythm.start);
      const rEnd = normalizeSearchText(rhythm.end);
      return rStart.includes('calmo') || rEnd.includes('calmo');
    });
  }, [chronologicalDesc]);

  // Para celebrar (animados, avivamento e festa)
  const celebrateSessions = useMemo(() => {
    return chronologicalDesc.filter((s) => {
      const bucket = classifyWorshipStyle(s.styleCategory?.name);
      if (bucket === 'animated') return true;
      const rhythm = resolveSessionRhythm(s);
      const norm = normalizeSearchText(
        `${s.badgeLabel || ''} ${s.styleCategory?.name || ''} ${rhythm.start} ${
          rhythm.end
        }`
      );
      return (
        norm.includes('animad') ||
        norm.includes('avivamento') ||
        norm.includes('festa') ||
        norm.includes('celebrac') ||
        norm.includes('jubilo')
      );
    });
  }, [chronologicalDesc]);

  // Santa Ceia (ceia e comunhão)
  const ceiaSessions = useMemo(() => {
    return chronologicalDesc.filter((s) => {
      const norm = normalizeSearchText(
        `${s.badgeLabel || ''} ${s.styleCategory?.name || ''} ${s.titleParts.join(
          ' '
        )} ${s.tracks.map((t) => t.title).join(' ')}`
      );
      return norm.includes('ceia') || norm.includes('comunhao');
    });
  }, [chronologicalDesc]);

  // Clássicos (classic bucket)
  const classicSessions = useMemo(() => {
    return chronologicalDesc.filter(
      (s) => classifyWorshipStyle(s.styleCategory?.name) === 'classic'
    );
  }, [chronologicalDesc]);

  const handlePlayNoticePlaylist = useCallback(
    (targetRecado: ChurchRecado) => {
      setSelectedRecadoBanner(null);
      const href = buildRecadoPlaylistHref(targetRecado);
      const target = targetRecado.playlistTarget;
      const valNorm = normalizeSearchText(target.value || '');
      if (target.kind === 'culto' && target.value?.trim()) {
        if (valNorm.includes('harpa')) {
          setActivePanel('harpa');
        } else if (valNorm.includes('ceia')) {
          setActivePanel('ceia');
        } else {
          setActivePanel('cultos');
          setSelectedCultoLabel(target.value.trim());
        }
      } else if (target.kind === 'style' && target.value?.trim()) {
        if (valNorm.includes('harpa')) {
          setActivePanel('harpa');
        } else if (valNorm === 'classic' || valNorm.includes('classico')) {
          setActivePanel('classic');
        } else if (valNorm === 'animated' || valNorm.includes('animado')) {
          setActivePanel('celebrate');
        } else if (valNorm === 'calm' || valNorm === 'pray' || valNorm.includes('orar')) {
          setActivePanel('pray');
        } else {
          setActivePanel('styles');
          setSelectedStyleBucket(target.value.trim());
        }
      } else if (target.kind === 'recent') {
        setActivePanel('recent');
      } else {
        setActivePanel('cultos');
      }
      router.push(href);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [router]
  );

  // Globally unique collage images across Novidades (2 side-by-side) and all 10 cards (no repeats anywhere!)
  const { novidadesImages, exploreTiles } = useMemo(() => {
    const globalPool = [
      ...chronologicalDesc.map((s) => s.ministry?.imageUrl || ''),
      ...upcomingRecados.map((r) => r.imageUrl || ''),
      ...ministriesList.map((m) => m.imageUrl || ''),
    ];

    const specs = [
      {
        key: 'recent',
        max: 2,
        preferred: pickUniqueImages(chronologicalDesc, 8),
      },
      {
        key: 'ministries',
        max: 4,
        preferred: ministriesList.map((m) => m.imageUrl).filter(Boolean),
      },
      {
        key: 'calendar',
        max: 4,
        preferred: [
          ...upcomingRecados.map((r) => r.imageUrl).filter(Boolean),
          ...pickUniqueImages(chronologicalDesc, 12),
        ],
      },
      {
        key: 'cultos',
        max: 4,
        preferred: pickUniqueImages(
          cultoGroups.flatMap((g) => g.sessions.slice(0, 2)),
          12
        ),
      },
      {
        key: 'styles',
        max: 4,
        preferred: pickUniqueImages(
          stylesList.flatMap((g) => g.sessions.slice(0, 2)),
          12
        ),
      },
      {
        key: 'harpa',
        max: 4,
        preferred: pickUniqueImages(harpaSessions, 12),
      },
      {
        key: 'top',
        max: 4,
        preferred: pickUniqueImages(topWeeklySessions, 12),
      },
      {
        key: 'pray',
        max: 4,
        preferred: pickUniqueImages(praySessions, 12),
      },
      {
        key: 'celebrate',
        max: 4,
        preferred: pickUniqueImages(celebrateSessions, 12),
      },
      {
        key: 'ceia',
        max: 4,
        preferred: pickUniqueImages(ceiaSessions, 12),
      },
      {
        key: 'classic',
        max: 4,
        preferred: pickUniqueImages(classicSessions, 12),
      },
    ];

    const allocated = allocateUniqueTileImages(specs, globalPool);

    return {
      novidadesImages: allocated.recent || [],
      exploreTiles: [
        {
          panel: 'ministries' as ExplorerPanel,
          title: 'Ministros',
          tintColor: '#1E293B',
          gradientCss: 'linear-gradient(135deg, rgba(15,23,42,0.78), rgba(51,65,85,0.52))',
          images: allocated.ministries || [],
        },
        {
          panel: 'calendar' as ExplorerPanel,
          title: 'Calendário',
          tintColor: '#D94E18',
          gradientCss: 'linear-gradient(135deg, rgba(194,65,12,0.82), rgba(234,88,12,0.48))',
          images: allocated.calendar || [],
        },
        {
          panel: 'cultos' as ExplorerPanel,
          title: 'Tipos de culto',
          tintColor: '#9F1239',
          gradientCss: 'linear-gradient(135deg, rgba(136,19,55,0.82), rgba(225,29,72,0.45))',
          images: allocated.cultos || [],
        },
        {
          panel: 'styles' as ExplorerPanel,
          title: 'Estilos',
          tintColor: '#047857',
          gradientCss: 'linear-gradient(135deg, rgba(6,95,70,0.84), rgba(16,185,129,0.44))',
          images: allocated.styles || [],
        },
        {
          panel: 'harpa' as ExplorerPanel,
          title: 'Harpa Cristã',
          tintColor: '#1D4ED8',
          gradientCss: 'linear-gradient(135deg, rgba(30,58,138,0.84), rgba(59,130,246,0.46))',
          images: allocated.harpa || [],
        },
        {
          panel: 'top' as ExplorerPanel,
          title: 'Top mais vistos',
          tintColor: '#B45309',
          gradientCss: 'linear-gradient(135deg, rgba(146,64,14,0.84), rgba(245,158,11,0.48))',
          images: allocated.top || [],
        },
        {
          panel: 'pray' as ExplorerPanel,
          title: 'Para orar',
          tintColor: '#5B21B6',
          gradientCss: 'linear-gradient(135deg, rgba(76,29,149,0.84), rgba(139,92,246,0.46))',
          images: allocated.pray || [],
        },
        {
          panel: 'celebrate' as ExplorerPanel,
          title: 'Para celebrar',
          tintColor: '#BE185D',
          gradientCss: 'linear-gradient(135deg, rgba(157,23,77,0.84), rgba(236,72,153,0.45))',
          images: allocated.celebrate || [],
        },
        {
          panel: 'ceia' as ExplorerPanel,
          title: 'Santa Ceia',
          tintColor: '#7F1D1D',
          gradientCss: 'linear-gradient(135deg, rgba(69,10,10,0.86), rgba(185,28,28,0.48))',
          images: allocated.ceia || [],
        },
        {
          panel: 'classic' as ExplorerPanel,
          title: 'Clássicos',
          tintColor: '#7C2D12',
          gradientCss: 'linear-gradient(135deg, rgba(67,20,7,0.86), rgba(217,119,6,0.46))',
          images: allocated.classic || [],
        },
      ],
    };
  }, [
    upcomingRecados,
    chronologicalDesc,
    ministriesList,
    cultoGroups,
    stylesList,
    harpaSessions,
    topWeeklySessions,
    praySessions,
    celebrateSessions,
    ceiaSessions,
    classicSessions,
  ]);

  const isSearching = query.trim().length > 0;
  const isOverviewMode = activePanel === 'overview' || isSearching;

  return (
    <div
      className={`${
        isDark ? 'dark' : ''
      } min-h-screen flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
    >
      {/* Top Bar apenas no topo (não fixa durante rolagem) */}
      <AppTopHeader
        variant="surface"
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onOpenChurchModal={openChurchModal}
        subtitle="Igreja Reviver Em Cristo"
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 pb-40 flex flex-col gap-6">
        {/* Barra de Busca Universal Local (exibida na visão geral e durante digitação) */}
        {isOverviewMode && (
          <section className="flex flex-col gap-3">
            <div>
              <h1 className="font-display text-[28px] sm:text-[34px] leading-tight uppercase tracking-wide text-on-surface dark:text-[#F5F1ED]">
                Encontrar Louvores
              </h1>
              <p className="font-sans text-[13px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
                Busque por título, trecho da letra, quem ministra, data, estilo ou categoria.
              </p>
            </div>

            <div className="relative">
              <Search className="w-5 h-5 text-secondary dark:text-[#E85D24] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ex: Tudo é perda, Vinícius Diniz, Clássico, novembro 2026..."
                aria-label="Buscar louvores por título, letra, ministro, data ou estilo"
                className="w-full h-13 pl-12 pr-12 rounded-2xl bg-white dark:bg-[#191614] border border-outline/80 dark:border-[#2C2622] text-[14px] sm:text-[15px] text-on-surface dark:text-[#F5F1ED] placeholder:text-on-surface-variant/65 dark:placeholder:text-[#A69D95]/65 shadow-sm focus:outline-none focus:border-secondary dark:focus:border-[#E85D24] transition-colors"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpar busca"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:bg-surface-container-low dark:hover:bg-[#221D1A] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </section>
        )}

        {/* RESULTADOS DA BUSCA (quando usuário digita) */}
        {isSearching ? (
          <section className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-condensed text-[12px] uppercase tracking-wider font-bold text-secondary dark:text-[#E85D24] tabular-nums">
                {searchGroups.allSessions.length}{' '}
                {searchGroups.allSessions.length === 1
                  ? 'louvor encontrado'
                  : 'louvores encontrados'}
              </span>

              {searchGroups.allSessions.length > 1 && (
                <button
                  type="button"
                  onClick={() => launchOrderedPlayback(searchGroups.allSessions)}
                  className="h-9 px-4 rounded-full bg-secondary dark:bg-[#D94E18] text-white font-condensed text-[11px] uppercase tracking-wider font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Ouvir resultados em fila</span>
                </button>
              )}
            </div>

            {searchGroups.allSessions.length > 0 ? (
              <div className="flex flex-col gap-5">
                {searchGroups.titleResults.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h2 className="font-condensed text-[12px] uppercase tracking-widest font-bold text-on-surface-variant dark:text-[#A69D95] px-1">
                      Louvores ({searchGroups.titleResults.length})
                    </h2>
                    <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] divide-y divide-outline/40 dark:divide-[#2C2622] overflow-hidden">
                      {searchGroups.titleResults.map(({ session }) => (
                        <SearchSongLink
                          key={`title-${session.slug}`}
                          session={session}
                          onPlay={(s) =>
                            playSession(s, { autoplay: true, freshQueue: true })
                          }
                          onLongPressTrigger={openWorshipContextMenu}
                          subtitle={
                            <span>
                              <strong className="font-medium text-on-surface/85 dark:text-[#D9D1C9]">
                                {session.ministry.name}
                              </strong>{' '}
                              · {session.styleCategory.name} · {getRelativeLabel(session)} ·{' '}
                              <span className="tabular-nums">
                                {formatTime(resolveSessionDurationSec(session))}
                              </span>
                            </span>
                          }
                          rightSlot={
                            <div className="w-10 h-10 rounded-full bg-secondary/10 dark:bg-[#D94E18]/20 text-secondary dark:text-[#FF8A5B] flex items-center justify-center shrink-0 group-hover:bg-secondary dark:group-hover:bg-[#D94E18] group-hover:text-white transition-colors">
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </div>
                          }
                          className="group flex items-center gap-3.5 p-3.5 sm:p-4 hover:bg-surface-container-low/60 dark:hover:bg-[#221D1A] transition-colors select-none"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {searchGroups.lyricResults.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h2 className="font-condensed text-[12px] uppercase tracking-widest font-bold text-on-surface-variant dark:text-[#A69D95] px-1">
                      Nas letras ({searchGroups.lyricResults.length})
                    </h2>
                    <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] divide-y divide-outline/40 dark:divide-[#2C2622] overflow-hidden">
                      {searchGroups.lyricResults.map(({ session, matchedLyricLine }) => (
                        <SearchSongLink
                          key={`lyric-${session.slug}`}
                          session={session}
                          onPlay={(s) =>
                            playSession(s, { autoplay: true, freshQueue: true })
                          }
                          onLongPressTrigger={openWorshipContextMenu}
                          lyricLine={matchedLyricLine}
                          subtitle={
                            <span>
                              <strong className="font-medium text-on-surface/85 dark:text-[#D9D1C9]">
                                {session.ministry.name}
                              </strong>{' '}
                              · {session.styleCategory.name} · {getRelativeLabel(session)} ·{' '}
                              <span className="tabular-nums">
                                {formatTime(resolveSessionDurationSec(session))}
                              </span>
                            </span>
                          }
                          rightSlot={
                            <div className="w-10 h-10 rounded-full bg-secondary/10 dark:bg-[#D94E18]/20 text-secondary dark:text-[#FF8A5B] flex items-center justify-center shrink-0 group-hover:bg-secondary dark:group-hover:bg-[#D94E18] group-hover:text-white transition-colors">
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </div>
                          }
                          className="group flex items-center gap-3.5 p-3.5 sm:p-4 hover:bg-surface-container-low/60 dark:hover:bg-[#221D1A] transition-colors select-none"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-8 text-center flex flex-col items-center gap-2">
                <Search className="w-6 h-6 text-secondary dark:text-[#E85D24]" />
                <p className="font-sans text-[14px] font-semibold text-on-surface dark:text-[#F5F1ED]">
                  Nenhum louvor encontrado para &ldquo;{query}&rdquo;
                </p>
                <p className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95]">
                  Tente buscar por outra palavra da letra, nome do ministro, mês ou estilo.
                </p>
              </div>
            )}
          </section>
        ) : activePanel === 'overview' ? (
          /* NOVO VISUAL APPLE MUSIC: Barra Novidades + Grade 2 colunas com colagem 2×2 colorida e apenas o título */
          <section className="flex flex-col gap-3.5 sm:gap-4">
            <CollageTile
              wide
              title="Novidades"
              tintColor="#3730A3"
              gradientCss="linear-gradient(135deg, rgba(49,46,129,0.84), rgba(99,102,241,0.45))"
              images={novidadesImages}
              onClick={() => setActivePanel('recent')}
            />

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {exploreTiles.map((tile) => (
                <CollageTile
                  key={tile.panel}
                  title={tile.title}
                  tintColor={tile.tintColor}
                  gradientCss={tile.gradientCss}
                  images={tile.images}
                  onClick={() => setActivePanel(tile.panel)}
                />
              ))}
            </div>
          </section>
        ) : (
          /* SUB-VIEWS DOS CARDS (Cabeçalho circular de voltar + título limpo) */
          <section className="flex flex-col gap-5">
            <div className="flex items-start gap-3.5">
              <button
                type="button"
                onClick={() => setActivePanel('overview')}
                aria-label="Voltar"
                className="w-11 h-11 rounded-full bg-[#ECE5DF] dark:bg-[#221D1A] border border-outline/40 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] flex items-center justify-center hover:scale-95 active:scale-90 transition-all cursor-pointer shrink-0 mt-0.5"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div className="min-w-0 flex-1">
                <h1 className="font-display text-[26px] sm:text-[30px] leading-none uppercase tracking-wide text-on-surface dark:text-[#F5F1ED]">
                  {activePanel === 'calendar' && 'Calendário'}
                  {activePanel === 'agenda' && 'Agenda da Igreja'}
                  {activePanel === 'ministries' && 'Ministros'}
                  {activePanel === 'cultos' && 'Tipos de culto'}
                  {activePanel === 'styles' && 'Estilos'}
                  {activePanel === 'harpa' && 'Harpa Cristã'}
                  {activePanel === 'top' && 'Top mais vistos'}
                  {activePanel === 'pray' && 'Para orar'}
                  {activePanel === 'celebrate' && 'Para celebrar'}
                  {activePanel === 'ceia' && 'Santa Ceia'}
                  {activePanel === 'classic' && 'Clássicos'}
                  {activePanel === 'recent' && 'Novidades'}
                </h1>
                <p className="font-sans text-[13px] text-on-surface-variant dark:text-[#A69D95] mt-1">
                  {activePanel === 'calendar' &&
                    'Agenda da igreja e datas dos cultos gravados'}
                  {activePanel === 'agenda' &&
                    'Próximos cultos e recados especiais da igreja'}
                  {activePanel === 'ministries' &&
                    'Escolha um ministro para ouvir suas ministrações'}
                  {activePanel === 'cultos' &&
                    'Navegue pelos cultos gravados na igreja'}
                  {activePanel === 'styles' && stylesSummaryText}
                  {activePanel === 'harpa' &&
                    'Hinos da Harpa Cristã organizados por número'}
                  {activePanel === 'top' &&
                    'Os 10 louvores mais ouvidos na última semana'}
                  {activePanel === 'pray' &&
                    'Ministrações calmas para momentos de oração'}
                  {activePanel === 'celebrate' &&
                    'Louvores animados, avivamento e celebração'}
                  {activePanel === 'ceia' &&
                    'Louvores de Santa Ceia e comunhão'}
                  {activePanel === 'classic' &&
                    'Clássicos inesquecíveis gravados ao vivo'}
                  {activePanel === 'recent' &&
                    'Ordem cronológica do culto mais recente para o mais antigo'}
                </p>
              </div>

              {activePanel === 'agenda' && (
                <button
                  type="button"
                  onClick={openChurchModal}
                  className="h-9 px-3.5 rounded-full bg-[#ECE5DF] dark:bg-[#221D1A] border border-outline/40 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] font-sans text-[12px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 active:scale-95 transition-all cursor-pointer shrink-0 whitespace-nowrap mt-0.5"
                >
                  <span>Saiba mais</span>
                </button>
              )}
            </div>

            {/* SUB-VIEW AGENDA DA IGREJA (cards horizontais estilo referência, mais próximos primeiro) */}
            {(activePanel === 'agenda' ||
              (activePanel === 'calendar' && upcomingRecados.length > 0)) && (
              <div className="flex flex-col gap-3">
                {activePanel === 'calendar' && (
                  <h2 className="font-sans text-[16px] font-bold text-on-surface dark:text-[#F5F1ED]">
                    Semana da Igreja
                  </h2>
                )}
                {upcomingRecados.length === 0 ? (
                  <div className="rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-10 text-center flex flex-col items-center gap-2.5">
                    <Calendar className="w-7 h-7 text-secondary dark:text-[#E85D24]" />
                    <p className="font-sans text-[14px] font-semibold text-on-surface dark:text-[#F5F1ED]">
                      Nenhum culto ou recado pendente na agenda
                    </p>
                  </div>
                ) : (
                  <div className="max-w-[540px] w-full flex flex-col gap-4">
                    {upcomingRecados.map((item) => (
                      <ChurchCalendarCard
                        key={`agenda-card-${item.id}`}
                        recado={item}
                        onClick={() => setSelectedRecadoBanner(item)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SUB-VIEW 1: CALENDÁRIO COLORIDO E VISUAL */}
            {activePanel === 'calendar' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-4 sm:p-6 shadow-sm flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="font-condensed text-[11px] uppercase tracking-widest font-bold text-secondary dark:text-[#E85D24]">
                        Dias com cultos gravados
                      </span>
                      <h2 className="font-display text-[24px] sm:text-[28px] uppercase text-on-surface dark:text-[#F5F1ED]">
                        {MONTH_NAMES_PT[calMonth]} {calYear}
                      </h2>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => shiftMonth(-1)}
                        aria-label="Mês anterior"
                        className="w-10 h-10 rounded-full bg-surface-container-low dark:bg-[#221D1A] border border-outline/60 dark:border-[#2C2622] flex items-center justify-center hover:border-secondary cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => shiftMonth(1)}
                        aria-label="Próximo mês"
                        className="w-10 h-10 rounded-full bg-surface-container-low dark:bg-[#221D1A] border border-outline/60 dark:border-[#2C2622] flex items-center justify-center hover:border-secondary cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Meses com gravações disponíveis */}
                  {calendarData.activeMonths.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                      {calendarData.activeMonths.map((m) => {
                        const isCurMonth = m.year === calYear && m.month === calMonth;
                        return (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() => {
                              setCalYear(m.year);
                              setCalMonth(m.month);
                            }}
                            className={`h-8 px-3 rounded-lg text-[11.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              isCurMonth
                                ? 'bg-secondary dark:bg-[#D94E18] text-white'
                                : 'bg-surface-container-low dark:bg-[#221D1A] text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED]'
                            }`}
                          >
                            {MONTH_NAMES_PT[m.month].slice(0, 3)}/{m.year} ({m.count})
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Grade de dias da semana */}
                  <div className="grid grid-cols-7 gap-1.5 text-center">
                    {WEEKDAYS_PT.map((wd) => (
                      <div
                        key={wd}
                        className="font-condensed text-[11px] uppercase tracking-wider font-bold text-on-surface-variant dark:text-[#A69D95] py-1"
                      >
                        {wd}
                      </div>
                    ))}

                    {monthCells.map((cell, i) => {
                      if (!cell) {
                        return <div key={`empty-${i}`} className="aspect-square" />;
                      }
                      const hasSessions = cell.sessions.length > 0;
                      const isSelected = selectedCalDay === cell.iso;
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => setSelectedCalDay(cell.iso)}
                          className={`relative aspect-square rounded-2xl flex flex-col items-center justify-center text-[13px] font-bold transition-all cursor-pointer tabular-nums ${
                            hasSessions
                              ? isSelected
                                ? 'bg-[#1A1817] dark:bg-white text-white dark:text-[#12100E] ring-2 ring-secondary dark:ring-[#E85D24] scale-[1.04] shadow-md'
                                : 'bg-gradient-to-br from-[#D94E18] to-[#EA580C] text-white shadow-sm hover:brightness-110'
                              : isSelected
                              ? 'bg-surface-container dark:bg-[#2A2420] text-on-surface dark:text-[#F5F1ED] ring-1 ring-outline'
                              : 'bg-surface-container-low/60 dark:bg-[#141110] text-on-surface-variant/75 dark:text-[#A69D95]/60 hover:bg-surface-container dark:hover:bg-[#221D1A]'
                          }`}
                        >
                          <span>{cell.day}</span>
                          {hasSessions && (
                            <span className="mt-0.5 text-[9px] font-condensed uppercase tracking-wider opacity-90">
                              {cell.sessions.length}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Painel lateral com louvores da data selecionada ou do mês */}
                <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-4 sm:p-5 shadow-sm flex flex-col gap-3.5">
                  <div>
                    <span className="font-condensed text-[11px] uppercase tracking-widest font-bold text-secondary dark:text-[#E85D24]">
                      {selectedCalDay && (calendarData.byDay.get(selectedCalDay)?.length || 0) > 0
                        ? 'Louvores do dia selecionado'
                        : `Gravações em ${MONTH_NAMES_PT[calMonth]}`}
                    </span>
                    <h3 className="font-sans text-[17px] font-bold text-on-surface dark:text-[#F5F1ED] mt-0.5">
                      {selectedCalDay
                        ? selectedCalDay.split('-').reverse().join('/')
                        : `${MONTH_NAMES_PT[calMonth]} ${calYear}`}
                    </h3>
                  </div>

                  {(() => {
                    const dayList = selectedCalDay
                      ? calendarData.byDay.get(selectedCalDay) || []
                      : [];
                    const displayList =
                      dayList.length > 0 ? dayList : currentMonthSessions;
                    if (displayList.length === 0) {
                      return (
                        <p className="py-6 text-center text-[13px] text-on-surface-variant dark:text-[#A69D95]">
                          Nenhum culto colorido registrado nesta data. Selecione um dia laranja no calendário.
                        </p>
                      );
                    }
                    return (
                      <div className="flex flex-col gap-2.5">
                        {dayList.length === 0 && currentMonthSessions.length > 0 && (
                          <p className="text-[12px] text-on-surface-variant dark:text-[#A69D95]">
                            Sem registro exato nesse dia — mostrando cultos de {MONTH_NAMES_PT[calMonth]}:
                          </p>
                        )}
                        {displayList.map((s) => (
                          <SearchSongLink
                            key={s.slug}
                            session={s}
                            onPlay={(target) =>
                              playSession(target, { autoplay: true, freshQueue: true })
                            }
                            onLongPressTrigger={openWorshipContextMenu}
                            subtitle={`${s.ministry.name} · ${s.recordedDate}`}
                            rightSlot={
                              <Play className="w-4 h-4 text-secondary dark:text-[#E85D24] fill-current shrink-0" />
                            }
                            className="group p-3 rounded-2xl bg-surface-container-low/70 dark:bg-[#141110] border border-outline/50 dark:border-[#2C2622] hover:border-secondary dark:hover:border-[#E85D24] flex items-center gap-3 transition-colors select-none"
                          />
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* SUB-VIEW 2: VOZES DO ALTAR (Grade de fotos quadradas com foto mais recente de cada cantor -> abre /cantor/[slug]) */}
            {activePanel === 'ministries' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 sm:gap-5">
                {ministriesList.map((m) => {
                  const singerSlug = getMinistrySlug(m.name);
                  return (
                    <Link
                      key={m.name}
                      href={`/cantor/${singerSlug}`}
                      className="group flex flex-col gap-2 focus:outline-none"
                    >
                      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-[#191614] border border-outline/40 dark:border-[#2C2622] shadow-sm transition-transform duration-300 group-hover:scale-[1.02]">
                        <SessionThumb
                          src={m.imageUrl}
                          alt={m.name}
                          name={m.name}
                        />
                      </div>
                      <div className="px-0.5 min-w-0">
                        <p className="font-sans text-[14px] sm:text-[15px] font-bold text-on-surface dark:text-[#F5F1ED] group-hover:text-secondary dark:group-hover:text-[#E85D24] transition-colors truncate">
                          {m.name}
                        </p>
                        <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] truncate">
                          {m.sessions.length}{' '}
                          {m.sessions.length === 1 ? 'louvor' : 'louvores'}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {/* SUB-VIEW 3: ESTILOS DE ADORAÇÃO */}
            {activePanel === 'styles' && (
              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {stylesList.map((st) => {
                    const active = activeStyleGroup?.id === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSelectedStyleBucket(st.id)}
                        className={`p-4 rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          active
                            ? `bg-gradient-to-br ${st.accentBg} text-white shadow-md`
                            : 'bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] hover:border-secondary'
                        }`}
                      >
                        <span className="font-sans text-[14px] font-bold leading-tight">
                          {st.label}
                        </span>
                        <span
                          className={`font-condensed text-[11px] uppercase tracking-wider font-bold tabular-nums ${
                            active
                              ? 'text-white/85'
                              : 'text-secondary dark:text-[#E85D24]'
                          }`}
                        >
                          {st.sessions.length}{' '}
                          {st.sessions.length === 1 ? 'louvor' : 'louvores'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeStyleGroup && (
                  <div className="rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-4 sm:p-5 flex flex-col gap-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="font-condensed text-[11px] uppercase tracking-widest font-bold text-secondary dark:text-[#E85D24]">
                          Estilo Selecionado
                        </span>
                        <h3 className="font-display text-[22px] sm:text-[26px] uppercase text-on-surface dark:text-[#F5F1ED]">
                          {activeStyleGroup.label}
                        </h3>
                        <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95]">
                          {activeStyleGroup.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => launchOrderedPlayback(activeStyleGroup.sessions)}
                        className="h-10 px-4 rounded-full bg-secondary dark:bg-[#D94E18] text-white font-condensed text-[12px] uppercase tracking-wider font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>Ouvir estilo</span>
                      </button>
                    </div>

                    <div className="divide-y divide-outline/40 dark:divide-[#2C2622]">
                      {activeStyleGroup.sessions.map((s) => (
                        <SearchSongLink
                          key={s.slug}
                          session={s}
                          onPlay={(target) =>
                            playSession(target, { autoplay: true, freshQueue: true })
                          }
                          onLongPressTrigger={openWorshipContextMenu}
                          subtitle={`${s.ministry.name} · ${getRelativeLabel(s)}`}
                          rightSlot={
                            <Play className="w-4 h-4 text-secondary dark:text-[#E85D24] fill-current shrink-0" />
                          }
                          className="group py-3 flex items-center gap-3 select-none"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SUB-VIEW 4: NOVIDADES (Agrupado por culto com Manhã/Noite + lista limpa seguindo ordem exata) */}
            {activePanel === 'recent' && (
              <div className="rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-4 sm:p-6 shadow-sm flex flex-col gap-6">
                <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-outline/50 dark:border-[#2C2622]">
                  <div>
                    <h2 className="font-display text-[24px] sm:text-[28px] uppercase text-on-surface dark:text-[#F5F1ED] leading-tight">
                      Novidades
                    </h2>
                    <p className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
                      Agrupado por culto do mais recente para o mais antigo
                    </p>
                  </div>

                  {chronologicalDesc.length > 0 && (
                    <button
                      type="button"
                      onClick={() => launchOrderedPlayback(chronologicalDesc)}
                      className="h-9 px-3.5 rounded-full bg-surface-container-low dark:bg-[#221D1A] border border-outline/60 dark:border-[#2C2622] hover:border-secondary dark:hover:border-[#E85D24] text-on-surface-variant dark:text-[#D9D1C9] hover:text-secondary dark:hover:text-[#FF8A5B] font-sans text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <ListOrdered className="w-3.5 h-3.5" />
                      <span>Ouvir nesta ordem</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-7">
                  {recentServiceGroups.map((group) => (
                    <div key={group.key} className="flex flex-col gap-2">
                      <div className="flex items-baseline justify-between gap-3 pb-1.5 border-b border-outline/35 dark:border-[#2C2622]/80">
                        <h3 className="font-sans text-[17px] sm:text-[18px] font-bold tracking-tight text-on-surface dark:text-[#F5F1ED] truncate">
                          {group.badgeLabel}{' '}
                          <span className="font-medium text-on-surface-variant dark:text-[#A69D95]">
                            ({group.turno})
                          </span>
                          {group.dateLabel && (
                            <span className="font-medium text-on-surface-variant dark:text-[#A69D95]">
                              {' '}· {group.dateLabel}
                            </span>
                          )}
                        </h3>
                        <span className="font-sans text-[12px] font-medium text-on-surface-variant dark:text-[#A69D95] whitespace-nowrap shrink-0 tabular-nums">
                          ({group.sessions.length}{' '}
                          {group.sessions.length === 1 ? 'louvor' : 'louvores'})
                        </span>
                      </div>

                      <div className="flex flex-col divide-y divide-outline/30 dark:divide-[#2C2622]/60">
                        {group.sessions.map((s) => (
                          <button
                            key={s.slug}
                            type="button"
                            onClick={() =>
                              launchOrderedPlayback(chronologicalDesc, s.slug)
                            }
                            onContextMenu={(e) => {
                              e.preventDefault();
                              openWorshipContextMenu(s);
                            }}
                            className="group w-full py-2.5 px-1.5 -mx-1.5 rounded-xl flex items-center gap-3.5 text-left hover:bg-surface-container-low/60 dark:hover:bg-[#221D1A]/70 transition-colors cursor-pointer"
                          >
                            <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#1D1916] shrink-0 ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
                              <SmartCoverImage
                                src={s.ministry.imageUrl}
                                alt={s.titleParts.join(' + ')}
                                size="thumb"
                                className="w-full h-full object-cover object-top"
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="font-sans text-[14.5px] sm:text-[15px] font-bold text-on-surface dark:text-[#F5F1ED] leading-snug line-clamp-2 group-hover:text-secondary dark:group-hover:text-[#FF8A5B] transition-colors">
                                <WorshipTitleParts parts={s.titleParts} />
                              </p>
                              <p className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95] truncate mt-0.5">
                                {s.ministry.name}
                              </p>
                            </div>

                            <span className="font-sans text-[13px] font-medium text-on-surface-variant dark:text-[#A69D95] tabular-nums shrink-0 pl-2">
                              {formatTime(resolveSessionDurationSec(s))}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {/* SUB-VIEW TIPOS DE CULTO */}
            {activePanel === 'cultos' && (
              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {cultoGroups.map((cg) => {
                    const active = activeCultoGroup?.label === cg.label;
                    return (
                      <button
                        key={cg.label}
                        type="button"
                        onClick={() => setSelectedCultoLabel(cg.label)}
                        className={`p-4 rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          active
                            ? 'bg-gradient-to-br from-[#9F1239] to-[#E11D48] text-white shadow-md'
                            : 'bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] hover:border-secondary'
                        }`}
                      >
                        <span className="font-sans text-[14px] font-bold leading-tight">
                          {cg.label}
                        </span>
                        <span
                          className={`font-condensed text-[11px] uppercase tracking-wider font-bold tabular-nums ${
                            active
                              ? 'text-white/85'
                              : 'text-secondary dark:text-[#E85D24]'
                          }`}
                        >
                          {cg.sessions.length}{' '}
                          {cg.sessions.length === 1 ? 'louvor' : 'louvores'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeCultoGroup && (
                  <div className="rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-4 sm:p-5 flex flex-col gap-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-display text-[22px] sm:text-[26px] uppercase text-on-surface dark:text-[#F5F1ED]">
                        {activeCultoGroup.label}
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          launchOrderedPlayback(activeCultoGroup.sessions)
                        }
                        className="h-10 px-4 rounded-full bg-secondary dark:bg-[#D94E18] text-white font-condensed text-[12px] uppercase tracking-wider font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>Ouvir culto</span>
                      </button>
                    </div>
                    <div className="divide-y divide-outline/40 dark:divide-[#2C2622]">
                      {activeCultoGroup.sessions.map((s) => (
                        <SearchSongLink
                          key={s.slug}
                          session={s}
                          onPlay={(target) =>
                            launchOrderedPlayback(
                              activeCultoGroup.sessions,
                              target.slug
                            )
                          }
                          onLongPressTrigger={openWorshipContextMenu}
                          subtitle={`${s.ministry.name} · ${getRelativeLabel(s)}`}
                          rightSlot={
                            <Play className="w-4 h-4 text-secondary dark:text-[#E85D24] fill-current shrink-0" />
                          }
                          className="group py-3 flex items-center gap-3 select-none"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SUB-VIEWS TEMÁTICAS (Harpa, Top mais vistos, Para orar, Para celebrar, Santa Ceia, Clássicos) */}
            {(activePanel === 'harpa' ||
              activePanel === 'top' ||
              activePanel === 'pray' ||
              activePanel === 'celebrate' ||
              activePanel === 'ceia' ||
              activePanel === 'classic') && (() => {
              const listMap: Record<string, WorshipSession[]> = {
                harpa: harpaSessions,
                top: topWeeklySessions,
                pray: praySessions,
                celebrate: celebrateSessions,
                ceia: ceiaSessions,
                classic: classicSessions,
              };
              const list = listMap[activePanel] || [];
              return (
                <div className="rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-4 sm:p-6 shadow-sm flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline/40 dark:border-[#2C2622]">
                    <span className="font-condensed text-[12px] uppercase tracking-wider font-bold text-secondary dark:text-[#E85D24] tabular-nums">
                      {list.length} {list.length === 1 ? 'louvor' : 'louvores'}
                    </span>
                    {list.length > 0 && (
                      <button
                        type="button"
                        onClick={() => launchOrderedPlayback(list)}
                        className="h-9 px-4 rounded-full bg-secondary dark:bg-[#D94E18] text-white font-sans text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>Ouvir nesta ordem</span>
                      </button>
                    )}
                  </div>

                  {list.length === 0 ? (
                    <p className="py-10 text-center font-sans text-[14px] text-on-surface-variant dark:text-[#A69D95]">
                      Nenhum louvor encontrado nesta categoria ainda.
                    </p>
                  ) : (
                    <div className="divide-y divide-outline/40 dark:divide-[#2C2622]">
                      {list.map((s, idx) => (
                        <SearchSongLink
                          key={`${activePanel}-${s.slug}`}
                          session={s}
                          rankIndex={activePanel === 'top' ? idx : undefined}
                          onPlay={(target) =>
                            launchOrderedPlayback(list, target.slug)
                          }
                          onLongPressTrigger={openWorshipContextMenu}
                          subtitle={`${s.ministry.name} · ${
                            s.styleCategory.name
                          } · ${getRelativeLabel(s)}`}
                          rightSlot={
                            <span className="font-sans text-[12.5px] text-on-surface-variant dark:text-[#A69D95] tabular-nums shrink-0">
                              {formatTime(resolveSessionDurationSec(s))}
                            </span>
                          }
                          className="group py-3 flex items-center gap-3 select-none"
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </section>
        )}
      </main>

      <AnimatePresence>
        {selectedRecadoBanner && (
          <ChurchNoticeBanner
            recado={selectedRecadoBanner}
            allRecados={recados}
            unlimited
            onOpenChurchInfo={openChurchModal}
            onDismiss={() => setSelectedRecadoBanner(null)}
            onPlayTargetPlaylist={handlePlayNoticePlaylist}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
