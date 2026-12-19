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

type ExplorerPanel = 'overview' | 'calendar' | 'ministries' | 'styles' | 'recent';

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
}

export default function SearchExplorerShell({
  initialSessions,
  initialPanel = 'overview',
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
  const [selectedStyleBucket, setSelectedStyleBucket] = useState<string | null>(null);

  useEffect(() => {
    primeSessionCache(initialSessions);
  }, [initialSessions, primeSessionCache]);

  useEffect(() => {
    const handleReset = () => {
      setQuery('');
      setActivePanel('overview');
      setSelectedStyleBucket(null);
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
    return stylesList.find((g) => g.id === selectedStyleBucket) || stylesList[0] || null;
  }, [selectedStyleBucket, stylesList]);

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
          /* QUATRO QUADRADOS: 2 COLUNAS × 2 LINHAS */
          <section className="grid grid-cols-2 gap-3.5 sm:gap-5">
            {/* 1. Calendário de Cultos */}
            <button
              type="button"
              onClick={() => setActivePanel('calendar')}
              className="group relative aspect-square sm:aspect-[5/4] rounded-3xl p-4 sm:p-6 text-left overflow-hidden bg-gradient-to-br from-[#C2410C] via-[#D94E18] to-[#9A3412] text-white shadow-[0_18px_40px_-14px_rgba(194,65,12,0.5)] hover:scale-[1.015] active:scale-[0.985] transition-transform cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
                  <Calendar className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </div>
                <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-white/85 tabular-nums">
                  {calendarData.byDay.size}{' '}
                  {calendarData.byDay.size === 1 ? 'data' : 'datas'}
                </span>
              </div>
              <div>
                <h2 className="font-display text-[22px] sm:text-[28px] leading-none uppercase tracking-wide">
                  Calendário
                </h2>
                <p className="font-sans text-[12px] sm:text-[13px] text-white/85 mt-1.5 line-clamp-2">
                  Escolha o dia exato do culto para ouvir os louvores daquela data
                </p>
              </div>
            </button>

            {/* 2. Vozes do Altar (Quem ministra) */}
            <button
              type="button"
              onClick={() => setActivePanel('ministries')}
              className="group relative aspect-square sm:aspect-[5/4] rounded-3xl p-4 sm:p-6 text-left overflow-hidden bg-gradient-to-br from-[#1E293B] via-[#0F172A] to-[#020617] text-white shadow-[0_18px_40px_-14px_rgba(15,23,42,0.45)] hover:scale-[1.015] active:scale-[0.985] transition-transform cursor-pointer flex flex-col justify-between border border-white/10"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/12 border border-white/15 flex items-center justify-center">
                  <Mic2 className="w-5 h-5 sm:w-6 sm:h-6 text-[#FF8A5B]" />
                </div>
                <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-white/80 tabular-nums">
                  {ministriesList.length}{' '}
                  {ministriesList.length === 1 ? 'ministro' : 'ministros'}
                </span>
              </div>
              <div>
                <h2 className="font-display text-[22px] sm:text-[28px] leading-none uppercase tracking-wide">
                  Vozes do Altar
                </h2>
                <p className="font-sans text-[12px] sm:text-[13px] text-white/80 mt-1.5 line-clamp-2">
                  Ouça as ministrações filtrando por quem conduziu o louvor
                </p>
              </div>
            </button>

            {/* 3. Estilos de Adoração */}
            <button
              type="button"
              onClick={() => setActivePanel('styles')}
              className="group relative aspect-square sm:aspect-[5/4] rounded-3xl p-4 sm:p-6 text-left overflow-hidden bg-gradient-to-br from-[#065F46] via-[#047857] to-[#064E3B] text-white shadow-[0_18px_40px_-14px_rgba(4,120,87,0.45)] hover:scale-[1.015] active:scale-[0.985] transition-transform cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
                  <Disc3 className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </div>
                <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-white/85 tabular-nums">
                  {stylesList.length} {stylesList.length === 1 ? 'estilo' : 'estilos'}
                </span>
              </div>
              <div>
                <h2 className="font-display text-[22px] sm:text-[28px] leading-none uppercase tracking-wide">
                  Estilos
                </h2>
                <p className="font-sans text-[12px] sm:text-[13px] text-white/85 mt-1.5 line-clamp-2">
                  {stylesSummaryText}
                </p>
              </div>
            </button>

            {/* 4. Novidades (Ordem cronológica mais recente -> mais antigo) */}
            <button
              type="button"
              onClick={() => setActivePanel('recent')}
              className="group relative aspect-square sm:aspect-[5/4] rounded-3xl p-4 sm:p-6 text-left overflow-hidden bg-gradient-to-br from-[#4338CA] via-[#3730A3] to-[#1E1B4B] text-white shadow-[0_18px_40px_-14px_rgba(55,48,163,0.45)] hover:scale-[1.015] active:scale-[0.985] transition-transform cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </div>
                <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-white/85 tabular-nums">
                  {chronologicalDesc.length} total
                </span>
              </div>
              <div>
                <h2 className="font-display text-[22px] sm:text-[28px] leading-none uppercase tracking-wide">
                  Novidades
                </h2>
                <p className="font-sans text-[12px] sm:text-[13px] text-white/85 mt-1.5 line-clamp-2">
                  Lista em ordem do culto mais recente para o mais antigo
                </p>
              </div>
            </button>
          </section>
        ) : (
          /* SUB-VIEWS DOS 4 QUADRADOS (Cabeçalho circular de voltar + título como referência) */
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
                  {activePanel === 'ministries' && 'Vozes do Altar'}
                  {activePanel === 'styles' && 'Estilos'}
                  {activePanel === 'recent' && 'Novidades'}
                </h1>
                <p className="font-sans text-[13px] text-on-surface-variant dark:text-[#A69D95] mt-1">
                  {activePanel === 'calendar' &&
                    'Escolha o dia exato do culto para ouvir os louvores daquela data'}
                  {activePanel === 'ministries' &&
                    'Escolha um ministro para ouvir suas ministrações'}
                  {activePanel === 'styles' && stylesSummaryText}
                  {activePanel === 'recent' &&
                    'Ordem cronológica do culto mais recente para o mais antigo'}
                </p>
              </div>
            </div>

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
          </section>
        )}
      </main>
    </div>
  );
}
