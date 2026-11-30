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
  Sun,
  Moon,
  Church,
  X,
  ListOrdered,
} from 'lucide-react';
import {
  WorshipSession,
  PlayerThemeMode,
  GLOBAL_THEME_STORAGE_KEY,
  GLOBAL_THEME_CHANGE_EVENT,
  formatTime,
  parseFlexibleDate,
  toIsoDateString,
  computeRelativeDateLabel,
  classifyWorshipStyle,
  isWithinLastWeek,
  resolveSessionRhythm,
} from '@/lib/worship-data';
import {
  CatalogNavItem,
  setCustomQueueOrder,
} from '@/lib/shuffle-queue';
import { useGlobalPlayer } from './GlobalPlayerProvider';

const CHURCH_LOGO_URL = 'https://i.ibb.co/bg5B2TgZ/logo.png';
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
      onError={() => setFailed(true)}
      className="w-full h-full object-cover object-top"
    />
  );
}

interface SearchExplorerShellProps {
  initialSessions: WorshipSession[];
}

export default function SearchExplorerShell({
  initialSessions,
}: SearchExplorerShellProps) {
  const router = useRouter();
  const { playSession } = useGlobalPlayer();
  const [query, setQuery] = useState('');
  const [activePanel, setActivePanel] = useState<ExplorerPanel>('overview');
  const [selectedMinistry, setSelectedMinistry] = useState<string | null>(null);
  const [selectedStyleBucket, setSelectedStyleBucket] = useState<string | null>(null);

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
    (orderedSessions: WorshipSession[]) => {
      if (orderedSessions.length === 0) return;
      const allNav = chronologicalDesc.map(toCatalogNavItem);
      const slugs = orderedSessions.map((s) => s.slug);
      setCustomQueueOrder(slugs, allNav, slugs[0]);
      playSession(orderedSessions[0], {
        autoplay: true,
        freshQueue: false,
      });
      router.push(
        withAutoplayHref(orderedSessions[0].href, orderedSessions[0].slug, false)
      );
    },
    [chronologicalDesc, playSession, router, toCatalogNavItem]
  );

  // Full local deterministic search across title, lyrics, ministry, date, style, category
  const searchResults = useMemo(() => {
    const normQuery = normalizeSearchText(query);
    if (!normQuery) return [];
    const tokens = normQuery.split(/\s+/).filter(Boolean);

    return chronologicalDesc
      .map((session) => {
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

        const allLyricsLines = session.tracks.flatMap((t) => t.lyrics || []);
        const haystackParts = [
          session.titleParts.join(' '),
          session.tracks.map((t) => `${t.title} ${t.artist}`).join(' '),
          allLyricsLines.join(' '),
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
        ];

        const fullNorm = normalizeSearchText(haystackParts.join(' '));
        const matchesAll = tokens.every((tk) => fullNorm.includes(tk));
        if (!matchesAll) return null;

        let matchedLyricLine: string | null = null;
        for (const line of allLyricsLines) {
          const normLine = normalizeSearchText(line);
          if (tokens.some((tk) => normLine.includes(tk))) {
            matchedLyricLine = line.trim();
            break;
          }
        }

        return { session, matchedLyricLine };
      })
      .filter(
        (
          item
        ): item is { session: WorshipSession; matchedLyricLine: string | null } =>
          item !== null
      );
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

  const activeMinistryGroup = useMemo(() => {
    if (!selectedMinistry) return ministriesList[0] || null;
    return (
      ministriesList.find((m) => m.name === selectedMinistry) ||
      ministriesList[0] ||
      null
    );
  }, [ministriesList, selectedMinistry]);

  const activeStyleGroup = useMemo(() => {
    if (!selectedStyleBucket) return stylesList[0] || null;
    return stylesList.find((g) => g.id === selectedStyleBucket) || stylesList[0] || null;
  }, [selectedStyleBucket, stylesList]);

  const isSearching = query.trim().length > 0;

  return (
    <div
      className={`${
        isDark ? 'dark' : ''
      } min-h-screen flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-40 pt-safe bg-white/95 dark:bg-[#12100E]/95 backdrop-blur-md border-b border-outline/50 dark:border-[#2A2420] transition-colors">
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
                Busca &amp; Descoberta
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="h-10 px-3.5 rounded-full bg-surface-container-low dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] text-[12px] font-semibold hidden sm:inline-flex items-center gap-1.5 hover:border-secondary dark:hover:border-[#E85D24] transition-colors"
            >
              <Church className="w-3.5 h-3.5 text-secondary dark:text-[#E85D24]" />
              <span>Catálogo</span>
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
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-40 flex flex-col gap-6">
        {/* Barra de Busca Universal Local */}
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
              placeholder="Ex: Tudo é perda, Sarah Oliveira, Harpa, outubro 2024, cálice..."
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

        {/* RESULTADOS DA BUSCA (quando usuário digita) */}
        {isSearching ? (
          <section className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-condensed text-[12px] uppercase tracking-wider font-bold text-secondary dark:text-[#E85D24] tabular-nums">
                {searchResults.length}{' '}
                {searchResults.length === 1 ? 'louvor encontrado' : 'louvores encontrados'}
              </span>

              {searchResults.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    launchOrderedPlayback(searchResults.map((r) => r.session))
                  }
                  className="h-9 px-4 rounded-full bg-secondary dark:bg-[#D94E18] text-white font-condensed text-[11px] uppercase tracking-wider font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Ouvir resultados em fila</span>
                </button>
              )}
            </div>

            {searchResults.length > 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] divide-y divide-outline/40 dark:divide-[#2C2622] overflow-hidden">
                {searchResults.map(({ session, matchedLyricLine }) => (
                  <Link
                    key={session.slug}
                    href={withAutoplayHref(session.href, session.slug)}
                    onClick={() =>
                      playSession(session, { autoplay: true, freshQueue: true })
                    }
                    className="group flex items-center gap-3.5 p-3.5 sm:p-4 hover:bg-surface-container-low/60 dark:hover:bg-[#221D1A] transition-colors"
                  >
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#191614] border border-outline/40 dark:border-[#2C2622] shrink-0">
                      <SessionThumb
                        src={session.ministry.imageUrl}
                        alt={session.ministry.name}
                        name={session.ministry.name}
                      />
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <h2 className="font-sans text-[14px] sm:text-[15px] font-bold text-on-surface dark:text-[#F5F1ED] group-hover:text-secondary dark:group-hover:text-[#E85D24] transition-colors truncate">
                        {session.titleParts.join(' + ')}
                      </h2>
                      <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-on-surface-variant dark:text-[#A69D95]">
                        <span className="font-medium text-on-surface/85 dark:text-[#D9D1C9]">
                          {session.ministry.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{session.styleCategory.name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{session.recordedDate}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatTime(session.defaultDurationSec)}
                        </span>
                      </div>
                      {matchedLyricLine && (
                        <p className="font-sans text-[11.5px] italic text-secondary dark:text-[#FF8A5B] truncate mt-0.5">
                          Letra: &ldquo;{matchedLyricLine}&rdquo;
                        </p>
                      )}
                    </div>
                    <div className="w-10 h-10 rounded-full bg-secondary/10 dark:bg-[#D94E18]/20 text-secondary dark:text-[#FF8A5B] flex items-center justify-center shrink-0 group-hover:bg-secondary dark:group-hover:bg-[#D94E18] group-hover:text-white transition-colors">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </Link>
                ))}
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
                  Navegue entre Clássicos, Contemporâneos, Harpa Cristã e Animados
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
          /* SUB-VIEWS DOS 4 QUADRADOS */
          <section className="flex flex-col gap-5">
            {/* Barra de retorno & troca rápida entre os 4 modos */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setActivePanel('overview')}
                className="h-10 px-3.5 rounded-full bg-white dark:bg-[#191614] border border-outline/70 dark:border-[#2C2622] text-[12px] font-semibold text-on-surface dark:text-[#F5F1ED] inline-flex items-center gap-1.5 hover:border-secondary dark:hover:border-[#E85D24] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                <span>Voltar aos 4 painéis</span>
              </button>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-container-low dark:bg-[#191614] border border-outline/50 dark:border-[#2C2622] overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'calendar', label: 'Calendário' },
                    { id: 'ministries', label: 'Vozes do Altar' },
                    { id: 'styles', label: 'Estilos' },
                    { id: 'recent', label: 'Novidades' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivePanel(tab.id)}
                    className={`h-8 px-3 rounded-lg text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      activePanel === tab.id
                        ? 'bg-secondary dark:bg-[#D94E18] text-white'
                        : 'text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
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
                          <Link
                            key={s.slug}
                            href={withAutoplayHref(s.href, s.slug)}
                            onClick={() =>
                              playSession(s, { autoplay: true, freshQueue: true })
                            }
                            className="group p-3 rounded-2xl bg-surface-container-low/70 dark:bg-[#141110] border border-outline/50 dark:border-[#2C2622] hover:border-secondary dark:hover:border-[#E85D24] flex items-center gap-3 transition-colors"
                          >
                            <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0">
                              <SessionThumb
                                src={s.ministry.imageUrl}
                                alt={s.ministry.name}
                                name={s.ministry.name}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-sans text-[13.5px] font-bold text-on-surface dark:text-[#F5F1ED] truncate group-hover:text-secondary dark:group-hover:text-[#E85D24]">
                                {s.titleParts.join(' + ')}
                              </p>
                              <p className="font-sans text-[11.5px] text-on-surface-variant dark:text-[#A69D95] truncate">
                                {s.ministry.name} · {s.recordedDate}
                              </p>
                            </div>
                            <Play className="w-4 h-4 text-secondary dark:text-[#E85D24] fill-current shrink-0" />
                          </Link>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* SUB-VIEW 2: VOZES DO ALTAR (Ministros / Cantores) */}
            {activePanel === 'ministries' && (
              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {ministriesList.map((m) => {
                    const active = activeMinistryGroup?.name === m.name;
                    return (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => setSelectedMinistry(m.name)}
                        className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                          active
                            ? 'bg-secondary dark:bg-[#D94E18] text-white border-transparent shadow-md'
                            : 'bg-white dark:bg-[#191614] border-outline/60 dark:border-[#2C2622] hover:border-secondary dark:hover:border-[#E85D24]'
                        }`}
                      >
                        <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 ring-2 ring-white/20">
                          <SessionThumb src={m.imageUrl} alt={m.name} name={m.name} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-sans text-[13px] font-bold truncate">{m.name}</p>
                          <p
                            className={`font-sans text-[11px] truncate ${
                              active
                                ? 'text-white/85'
                                : 'text-on-surface-variant dark:text-[#A69D95]'
                            }`}
                          >
                            {m.sessions.length}{' '}
                            {m.sessions.length === 1 ? 'louvor' : 'louvores'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeMinistryGroup && (
                  <div className="rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-4 sm:p-5 flex flex-col gap-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="font-condensed text-[11px] uppercase tracking-widest font-bold text-secondary dark:text-[#E85D24]">
                          Vozes do Altar
                        </span>
                        <h3 className="font-display text-[22px] sm:text-[26px] uppercase text-on-surface dark:text-[#F5F1ED]">
                          {activeMinistryGroup.name}
                        </h3>
                      </div>

                      {activeMinistryGroup.sessions.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            launchOrderedPlayback(activeMinistryGroup.sessions)
                          }
                          className="h-10 px-4 rounded-full bg-secondary dark:bg-[#D94E18] text-white font-condensed text-[12px] uppercase tracking-wider font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-white" />
                          <span>Ouvir tudo de {activeMinistryGroup.name}</span>
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-outline/40 dark:divide-[#2C2622]">
                      {activeMinistryGroup.sessions.map((s) => (
                        <Link
                          key={s.slug}
                          href={withAutoplayHref(s.href, s.slug)}
                          onClick={() =>
                            playSession(s, { autoplay: true, freshQueue: true })
                          }
                          className="group py-3 flex items-center justify-between gap-3 hover:opacity-90"
                        >
                          <div className="min-w-0">
                            <p className="font-sans text-[14px] font-bold text-on-surface dark:text-[#F5F1ED] group-hover:text-secondary dark:group-hover:text-[#E85D24] truncate">
                              {s.titleParts.join(' + ')}
                            </p>
                            <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] truncate">
                              {s.styleCategory.name} · {s.recordedDate} ·{' '}
                              {formatTime(s.defaultDurationSec)}
                            </p>
                          </div>
                          <Play className="w-4 h-4 text-secondary dark:text-[#E85D24] fill-current shrink-0" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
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
                        <Link
                          key={s.slug}
                          href={withAutoplayHref(s.href, s.slug)}
                          onClick={() =>
                            playSession(s, { autoplay: true, freshQueue: true })
                          }
                          className="group py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0">
                              <SessionThumb
                                src={s.ministry.imageUrl}
                                alt={s.ministry.name}
                                name={s.ministry.name}
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-sans text-[14px] font-bold text-on-surface dark:text-[#F5F1ED] group-hover:text-secondary dark:group-hover:text-[#E85D24] truncate">
                                {s.titleParts.join(' + ')}
                              </p>
                              <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] truncate">
                                {s.ministry.name} · {getRelativeLabel(s)}
                              </p>
                            </div>
                          </div>
                          <Play className="w-4 h-4 text-secondary dark:text-[#E85D24] fill-current shrink-0" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SUB-VIEW 4: NOVIDADES (Ordem cronológica do mais recente para o mais antigo + Botão Ouvir nessa ordem) */}
            {activePanel === 'recent' && (
              <div className="rounded-3xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-4 sm:p-6 shadow-sm flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline/50 dark:border-[#2C2622]">
                  <div>
                    <span className="font-condensed text-[11px] uppercase tracking-widest font-bold text-secondary dark:text-[#E85D24]">
                      Ordem Cronológica · Mais Recente → Mais Antigo
                    </span>
                    <h2 className="font-display text-[24px] sm:text-[28px] uppercase text-on-surface dark:text-[#F5F1ED]">
                      Novidades do Altar
                    </h2>
                  </div>

                  {chronologicalDesc.length > 0 && (
                    <button
                      type="button"
                      onClick={() => launchOrderedPlayback(chronologicalDesc)}
                      className="h-11 px-5 rounded-full bg-secondary dark:bg-[#D94E18] hover:opacity-95 text-white font-condensed text-[12px] uppercase tracking-wider font-bold inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(194,65,12,0.5)] cursor-pointer shrink-0"
                    >
                      <ListOrdered className="w-4 h-4" />
                      <span>Ouvir nesta ordem</span>
                    </button>
                  )}
                </div>

                <div className="divide-y divide-outline/40 dark:divide-[#2C2622]">
                  {chronologicalDesc.map((s, idx) => (
                    <Link
                      key={s.slug}
                      href={withAutoplayHref(s.href, s.slug)}
                      onClick={() =>
                        playSession(s, { autoplay: true, freshQueue: true })
                      }
                      className="group py-3.5 flex items-center gap-3.5 hover:bg-surface-container-low/40 dark:hover:bg-[#221D1A]/40 -mx-2 px-2 rounded-2xl transition-colors"
                    >
                      <span className="font-condensed text-[13px] font-bold text-secondary dark:text-[#E85D24] w-6 text-center tabular-nums shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden shrink-0">
                        <SessionThumb
                          src={s.ministry.imageUrl}
                          alt={s.ministry.name}
                          name={s.ministry.name}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-sans text-[14px] sm:text-[15px] font-bold text-on-surface dark:text-[#F5F1ED] group-hover:text-secondary dark:group-hover:text-[#E85D24] truncate">
                          {s.titleParts.join(' + ')}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-on-surface-variant dark:text-[#A69D95]">
                          <span className="font-medium text-on-surface/85 dark:text-[#D9D1C9]">
                            {s.ministry.name}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{s.recordedDate}</span>
                          <span aria-hidden="true">·</span>
                          <span>{getRelativeLabel(s)}</span>
                        </div>
                      </div>
                      <span className="hidden sm:inline-flex items-center gap-1 font-condensed text-[12px] text-on-surface-variant dark:text-[#A69D95] tabular-nums shrink-0">
                        <Clock className="w-3.5 h-3.5 text-secondary dark:text-[#E85D24]" />
                        {formatTime(s.defaultDurationSec)}
                      </span>
                      <div className="w-9 h-9 rounded-full bg-surface-container-low dark:bg-[#221D1A] border border-outline/50 dark:border-[#2C2622] flex items-center justify-center text-secondary dark:text-[#E85D24] group-hover:bg-secondary dark:group-hover:bg-[#D94E18] group-hover:text-white group-hover:border-transparent transition-colors shrink-0">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </div>
                    </Link>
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
