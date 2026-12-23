'use client';

import {
  useState,
  useMemo,
  useEffect,
  useCallback,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Play,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Plus,
  Check,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  WorshipSession,
  PlayerThemeMode,
  GLOBAL_THEME_STORAGE_KEY,
  GLOBAL_THEME_CHANGE_EVENT,
  computeRelativeDateLabel,
  isWithinLastWeek,
  formatTime,
  resolveSessionDurationSec,
  resolveSessionRhythm,
  slugify,
} from '@/lib/worship-data';
import {
  readLocalContinueListening,
  subscribeListeningChanges,
  normalizeListeningPosition,
  normalizeSingerKey,
} from '@/lib/listening-store';
import { CatalogNavItem, setCustomQueueOrder } from '@/lib/shuffle-queue';
import {
  resolveEffectivePerfMode,
  subscribePerformanceChange,
} from '@/lib/performance-mode';
import { useSupabaseAccount, toggleCloudFavorite } from '@/lib/supabase-client';
import { useGlobalPlayer } from './GlobalPlayerProvider';
import {
  ChurchRecado,
  formatRecadoShortWeekday,
  getNextBannerRecadoWithin24h,
  getNextHighlightedRecadoWithin24h,
  getRecadoPalette,
  getUpcomingRecados,
} from '@/lib/recados-types';
import {
  AppTopHeader,
  CHURCH_LOGO_URL,
  WorshipTitleParts,
  getSizedImageUrl,
  useLongPressWorship,
} from './WorshipUIHelpers';
import ChurchNoticeBanner from './ChurchNoticeBanner';

const LEGACY_HOME_THEME_KEY = 'rec-music-home-theme-v2';

function subscribeHomeTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  };
}

function emptySubscribe() {
  return () => {};
}

function shuffleArray<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function parseSessionSortTs(s: WorshipSession): number {
  const raw = s.recordedIsoDate || s.recordedDate || s.createdAt || '';
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? ts : 0;
}

function getCoverCropStyle(
  crop?: { x: number; y: number; zoom: number },
  fallbackPosition = '50% 18%'
): React.CSSProperties {
  if (!crop) return { objectPosition: fallbackPosition };
  const x = Math.max(0, Math.min(100, crop.x));
  const y = Math.max(0, Math.min(100, crop.y));
  const zoom = Math.max(1, Math.min(2.5, crop.zoom || 1));
  return {
    objectPosition: `${x}% ${y}%`,
    ...(zoom > 1.01
      ? { transform: `scale(${zoom})`, transformOrigin: `${x}% ${y}%` }
      : {}),
  };
}

function withAutoplayHref(href?: string, slug?: string, keepQueue = false): string {
  const base = href || (slug ? `/p/${slug}` : '/');
  let next = base;
  if (!/(?:\?|&)autoplay=1(?:&|$)/.test(next)) {
    next = `${next}${next.includes('?') ? '&' : '?'}autoplay=1`;
  }
  if (!keepQueue && !/(?:\?|&)queue=fresh(?:&|$)/.test(next)) {
    next = `${next}${next.includes('?') ? '&' : '?'}queue=fresh`;
  }
  return next;
}

function SmartThumbImage({
  src,
  alt,
  size = 'card',
  priority = false,
  className = 'w-full h-full object-cover object-top',
  imgStyle,
  onAspectDetected,
}: {
  src?: string;
  alt: string;
  size?: 'thumb' | 'card' | 'full';
  priority?: boolean;
  className?: string;
  imgStyle?: React.CSSProperties;
  onAspectDetected?: (orientation: 'portrait' | 'square' | 'landscape') => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [inView, setInView] = useState(priority);

  const sizedSrc = getSizedImageUrl(src, size);

  useEffect(() => {
    if (priority || inView) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      const raf = requestAnimationFrame(() => setInView(true));
      return () => cancelAnimationFrame(raf);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '220px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [priority, inView]);

  // Immediately detect cached or already-complete images so Hero never flashes blank
  useEffect(() => {
    if (!inView || !sizedSrc) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoadedSrc(sizedSrc);
      if (onAspectDetected) {
        const ratio = img.naturalWidth / img.naturalHeight;
        if (ratio > 1.2) onAspectDetected('landscape');
        else if (ratio >= 0.85) onAspectDetected('square');
        else onAspectDetected('portrait');
      }
    }
  }, [inView, sizedSrc, onAspectDetected]);

  const showFallback = !sizedSrc || failedSrc === sizedSrc;
  const isImageReady = !showFallback && inView && (priority || loadedSrc === sizedSrc);

  if (showFallback) {
    return (
      <div
        ref={containerRef}
        className="w-full h-full bg-[#1C1613] flex items-center justify-center"
      >
        {logoFailed ? (
          <Disc3 className="w-6 h-6 text-[#E85D24]" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={CHURCH_LOGO_URL}
            alt={alt}
            referrerPolicy="no-referrer"
            decoding="async"
            draggable={false}
            onError={() => setLogoFailed(true)}
            className="w-[46%] h-[46%] max-w-[68px] max-h-[68px] object-contain rounded-full opacity-80"
          />
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-[#1C1613] flex items-center justify-center overflow-hidden"
    >
      {!priority && !isImageReady && !logoFailed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={CHURCH_LOGO_URL}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          decoding="async"
          draggable={false}
          onError={() => setLogoFailed(true)}
          className="absolute w-[46%] h-[46%] max-w-[68px] max-h-[68px] object-contain rounded-full opacity-75 pointer-events-none"
        />
      )}
      {inView && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src={sizedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          draggable={false}
          fetchPriority={priority ? 'high' : 'low'}
          style={imgStyle}
          onLoad={(e) => {
            const { naturalWidth, naturalHeight } = e.currentTarget;
            if (!naturalWidth || !naturalHeight) {
              setFailedSrc(sizedSrc);
              return;
            }
            setLoadedSrc(sizedSrc);
            if (!onAspectDetected) return;
            const ratio = naturalWidth / naturalHeight;
            if (ratio > 1.2) onAspectDetected('landscape');
            else if (ratio >= 0.85) onAspectDetected('square');
            else onAspectDetected('portrait');
          }}
          onError={() => setFailedSrc(sizedSrc)}
          className={`${className} ${
            priority
              ? 'opacity-100'
              : `transition-opacity duration-200 ${isImageReady ? 'opacity-100' : 'opacity-0'}`
          }`}
        />
      )}
    </div>
  );
}

/* ===========================
 * Mouse Click-and-Drag Scroll Container (clean edges, no lateral fade gradients)
 * =========================== */
function DraggableRail({
  children,
  className = '',
  showHeader = false,
  title,
  href,
  badge,
  isLite = false,
  innerClassName = 'flex gap-3.5 sm:gap-4',
}: {
  children: ReactNode;
  className?: string;
  showHeader?: boolean;
  title?: string;
  href?: string;
  badge?: ReactNode;
  isLite?: boolean;
  innerClassName?: string;
}) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });

  // Always guarantee every carousel starts from the left edge (scrollLeft = 0)
  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    const raf = requestAnimationFrame(() => {
      if (railRef.current) railRef.current.scrollLeft = 0;
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const scrollByDir = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    const step = Math.max(260, Math.floor(el.clientWidth * 0.72));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = railRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };

    const onMouseMove = (moveEv: MouseEvent) => {
      const target = railRef.current;
      if (!dragStateRef.current.active || !target) return;
      const dx = moveEv.clientX - dragStateRef.current.startX;
      if (Math.abs(dx) > 5) {
        dragStateRef.current.moved = true;
        target.style.cursor = 'grabbing';
      }
      if (dragStateRef.current.moved) {
        target.scrollLeft = dragStateRef.current.startScrollLeft - dx;
      }
    };

    const onMouseUp = () => {
      dragStateRef.current.active = false;
      if (railRef.current) {
        railRef.current.style.cursor = '';
      }
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      if (dragStateRef.current.moved) {
        window.setTimeout(() => {
          dragStateRef.current.moved = false;
        }, 60);
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragStateRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      dragStateRef.current.moved = false;
    }
  };

  const content = (
    <div className={`flex flex-col gap-3.5 ${className}`}>
      {showHeader && title && (
        <div className="px-5 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {href ? (
              <Link
                href={href}
                className="group inline-flex items-center gap-1 min-w-0 focus:outline-none"
              >
                <h2 className="font-sans text-[22px] sm:text-[26px] font-extrabold tracking-[-0.025em] text-on-surface dark:text-[#F5F1ED] leading-tight truncate">
                  {title}
                </h2>
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full inline-flex items-center justify-center text-secondary dark:text-[#FF8A5B] group-hover:translate-x-0.5 transition-transform shrink-0"
                >
                  <ChevronRight className="w-5 h-5" strokeWidth={2.8} />
                </span>
              </Link>
            ) : (
              <h2 className="font-sans text-[22px] sm:text-[26px] font-extrabold tracking-[-0.025em] text-on-surface dark:text-[#F5F1ED] leading-tight truncate flex items-center gap-2">
                {badge}
                <span>{title}</span>
              </h2>
            )}
          </div>

          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => scrollByDir(-1)}
              aria-label={`Voltar em ${title}`}
              className="w-9 h-9 rounded-full bg-black/[0.06] dark:bg-white/[0.09] hover:bg-black/[0.12] dark:hover:bg-white/[0.16] text-on-surface dark:text-[#F5F1ED] flex items-center justify-center transition-colors cursor-pointer active:scale-90"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={() => scrollByDir(1)}
              aria-label={`Avançar em ${title}`}
              className="w-9 h-9 rounded-full bg-black/[0.06] dark:bg-white/[0.09] hover:bg-black/[0.12] dark:hover:bg-white/[0.16] text-on-surface dark:text-[#F5F1ED] flex items-center justify-center transition-colors cursor-pointer active:scale-90"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2.5} />
            </button>
          </div>
        </div>
      )}

      {/* Fluid native momentum horizontal rail — always starts left, no scroll-snap lock */}
      <div className="relative max-w-7xl mx-auto w-full overflow-hidden">
        <div
          ref={railRef}
          onMouseDown={handleMouseDown}
          onClickCapture={handleClickCapture}
          className="rec-fluid-rail overflow-x-auto overflow-y-hidden no-scrollbar px-5 sm:px-6 lg:px-8 pb-2 select-none lg:cursor-grab"
        >
          <div className={`${innerClassName} justify-start w-max pr-5 sm:pr-6 lg:pr-8`}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );

  if (isLite) {
    return content;
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
    >
      {content}
    </motion.section>
  );
}

/* ===========================
 * Spinning Half Vinyl (Desktop Hero restored!)
 * =========================== */
function SpinningHalfVinyl({ singerName }: { singerName: string }) {
  return (
    <div
      aria-hidden="true"
      className="animate-rec-vinyl pointer-events-none select-none w-[290px] h-[290px] xl:w-[328px] xl:h-[328px] rounded-full shadow-[0_24px_65px_-12px_rgba(0,0,0,0.92)] flex items-center justify-center"
      style={{
        background:
          'conic-gradient(from 40deg, #161412 0deg, #2B2521 50deg, #100E0D 110deg, #27211E 180deg, #12100F 250deg, #2E2723 310deg, #161412 360deg)',
      }}
    >
      <div className="w-[92%] h-[92%] rounded-full border border-white/[0.08] flex items-center justify-center">
        <div className="w-[82%] h-[82%] rounded-full border border-white/[0.06] flex items-center justify-center">
          <div className="w-[70%] h-[70%] rounded-full border border-white/[0.07] flex items-center justify-center">
            <div className="w-[56%] h-[56%] rounded-full border border-white/[0.06] flex items-center justify-center">
              <div className="w-[62%] h-[62%] rounded-full bg-gradient-to-br from-[#FF7A45] via-[#E85D24] to-[#9E3108] ring-4 ring-[#110F0E] flex flex-col items-center justify-center p-2 text-center shadow-inner">
                <span className="font-condensed text-[8px] uppercase tracking-[0.18em] font-bold text-white/90">
                  REC Music
                </span>
                <span className="font-sans text-[8px] font-semibold text-white/80 truncate max-w-[74px] mt-0.5">
                  {singerName}
                </span>
                <div className="w-3 h-3 rounded-full bg-[#0F0D0C] ring-2 ring-white/40 mt-1" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ===========================
 * 1. DESTAQUE (Mobile: minimalist 80% dark gradient + 2 glass pills; Desktop: restored spinning half vinyl!)
 *    Auto-rolls strictly every 7 seconds + mouse drag + touch swipe + arrows!
 * =========================== */
function HeroSpotlight({
  sessions,
  getRelativeLabel,
  favoriteSlugs,
  onToggleFavorite,
  onPlaySession,
  onLongPressTrigger,
  isDark,
  onToggleTheme,
  onOpenChurchModal,
  isLite,
}: {
  sessions: WorshipSession[];
  getRelativeLabel: (s: WorshipSession) => string;
  favoriteSlugs: Set<string>;
  onToggleFavorite: (session: WorshipSession, currentlyFav: boolean) => void;
  onPlaySession: (session: WorshipSession) => void;
  onLongPressTrigger: (session: WorshipSession) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenChurchModal: () => void;
  isLite: boolean;
}) {
  const [heroIndex, setHeroIndex] = useState(0);
  const [orientation, setOrientation] = useState<'portrait' | 'square' | 'landscape'>(
    'portrait'
  );
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragMovedRef = useRef(false);

  const stepHero = useCallback(
    (delta: -1 | 1) => {
      if (sessions.length <= 1) return;
      setHeroIndex((prev) => (prev + delta + sessions.length) % sessions.length);
    },
    [sessions.length]
  );

  // ALWAYS auto-advance every 7 seconds strictly
  useEffect(() => {
    if (sessions.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % sessions.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [sessions.length]);

  // Silently preload the second highlight slide so the first transition is instant
  useEffect(() => {
    const nextUrl = getSizedImageUrl(sessions[1]?.ministry?.imageUrl, 'full');
    if (!nextUrl || typeof Image === 'undefined') return;
    const img = new window.Image();
    img.referrerPolicy = 'no-referrer';
    img.src = nextUrl;
  }, [sessions]);

  const activeIdx = sessions.length > 0 ? heroIndex % sessions.length : 0;
  const session = sessions[activeIdx];
  const isSavedFav = Boolean(session && favoriteSlugs.has(session.slug));

  const { longPressBind, consumeTriggeredClick } = useLongPressWorship(
    session,
    onLongPressTrigger
  );

  if (!session) return null;

  const href = withAutoplayHref(session.href, session.slug);
  const title = session.titleParts.join(' + ');
  const relativeLabel = getRelativeLabel(session);

  const desktopFrameClass =
    orientation === 'landscape'
      ? 'aspect-[16/10] w-[360px] xl:w-[400px]'
      : orientation === 'square'
      ? 'aspect-square w-[320px] xl:w-[350px]'
      : 'aspect-[4/5] w-[285px] xl:w-[318px]';

  const onDragStart = (clientX: number, clientY: number) => {
    dragStartRef.current = { x: clientX, y: clientY };
    dragMovedRef.current = false;
  };
  const onDragEnd = (clientX: number, clientY: number) => {
    if (!dragStartRef.current) return;
    const dx = clientX - dragStartRef.current.x;
    const dy = clientY - dragStartRef.current.y;
    dragStartRef.current = null;
    // Only change slide when gesture is clearly horizontal (never hijack vertical page scroll)
    if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      dragMovedRef.current = true;
      stepHero(dx < 0 ? 1 : -1);
      window.setTimeout(() => {
        dragMovedRef.current = false;
      }, 80);
    }
  };

  return (
    <section
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (t) onDragStart(t.clientX, t.clientY);
      }}
      onTouchEnd={(e) => {
        const t = e.changedTouches[0];
        if (t) onDragEnd(t.clientX, t.clientY);
      }}
      onMouseDown={(e) => {
        if (e.button === 0) onDragStart(e.clientX, e.clientY);
      }}
      onMouseUp={(e) => onDragEnd(e.clientX, e.clientY)}
      onMouseLeave={() => {
        dragStartRef.current = null;
      }}
      onClickCapture={(e) => {
        if (dragMovedRef.current) {
          e.preventDefault();
          e.stopPropagation();
          dragMovedRef.current = false;
        }
      }}
      className="relative w-full overflow-hidden bg-[#0F0D0C] border-b border-black/15 dark:border-white/[0.06] select-none lg:cursor-grab lg:active:cursor-grabbing"
    >
      {/* Top Header kept intact */}
      <div className="absolute top-0 inset-x-0 z-30">
        <AppTopHeader
          variant="overlay"
          isDark={isDark}
          onToggleTheme={onToggleTheme}
          onOpenChurchModal={onOpenChurchModal}
        />
      </div>

      {/* Desktop prev/next arrows */}
      {sessions.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => stepHero(-1)}
            aria-label="Destaque anterior"
            className="hidden sm:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/35 hover:bg-black/60 backdrop-blur-md border border-white/20 text-white items-center justify-center transition-all cursor-pointer active:scale-90"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => stepHero(1)}
            aria-label="Próximo destaque"
            className="hidden sm:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/35 hover:bg-black/60 backdrop-blur-md border border-white/20 text-white items-center justify-center transition-all cursor-pointer active:scale-90"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* MOBILE HERO (< lg): Minimalist with 80% dark bottom gradient so title is unmistakable */}
      <div className="lg:hidden relative min-h-[540px] h-[72svh] max-h-[670px] w-full flex flex-col justify-end overflow-hidden bg-[#0F0D0C]">
        <AnimatePresence mode="wait">
          <motion.div
            key={`mob-bg-${session.id}`}
            initial={{ opacity: isLite ? 1 : 0.3, scale: isLite ? 1 : 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: isLite ? 1 : 0.2 }}
            transition={{ duration: isLite ? 0.12 : 0.5, ease: 'easeOut' }}
            className="absolute inset-0"
          >
            <SmartThumbImage
              src={session.ministry.imageUrl}
              alt={session.ministry.name}
              size="full"
              priority
              imgStyle={getCoverCropStyle(session.coverCrops?.hero, '50% 16%')}
              className="w-full h-full object-cover"
            />
          </motion.div>
        </AnimatePresence>

        {/* 80% strength dark bottom gradient for crisp contrast */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/80 pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-black/85 via-black/58 to-transparent pointer-events-none" />

        <div className="relative z-10 w-full px-6 sm:px-9 pb-7 pt-24 flex flex-col items-center text-center gap-3.5">
          <AnimatePresence mode="wait">
            <motion.div
              key={`mob-copy-${session.id}`}
              initial={{ opacity: isLite ? 1 : 0, y: isLite ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: isLite ? 1 : 0, y: isLite ? 0 : -6 }}
              transition={{ duration: isLite ? 0.1 : 0.3 }}
              className="w-full max-w-[390px] flex flex-col items-center gap-3.5"
            >
              <h1 className="font-display text-[25px] sm:text-[32px] leading-[1.09] tracking-[0.015em] uppercase text-white [text-wrap:balance] px-1.5 drop-shadow-[0_3px_18px_rgba(0,0,0,0.85)]">
                <WorshipTitleParts parts={session.titleParts} />
              </h1>

              {/* 2 rounded glass pills only */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white text-[12px] font-sans font-medium whitespace-nowrap">
                  {session.badgeLabel}
                </span>
                <span className="px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white text-[12px] font-sans font-medium whitespace-nowrap">
                  {relativeLabel}
                </span>
              </div>

              <div className="w-full flex items-center justify-center gap-3 pt-1">
                <motion.div whileTap={isLite ? undefined : { scale: 0.96 }} className="flex-1 max-w-[238px]">
                  <Link
                    href={href}
                    {...longPressBind}
                    onClick={(e) => {
                      if (consumeTriggeredClick(e)) return;
                      onPlaySession(session);
                    }}
                    aria-label={`Ouvir ${title}`}
                    className="w-full h-12 rounded-full bg-white hover:bg-white/95 text-[#1A1817] font-sans text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.65)] transition-all whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-[#1A1817] text-[#1A1817]" />
                    <span>Ouvir Agora</span>
                  </Link>
                </motion.div>

                <motion.button
                  type="button"
                  whileTap={isLite ? undefined : { scale: 0.9 }}
                  onClick={() => onToggleFavorite(session, isSavedFav)}
                  aria-label={
                    isSavedFav ? 'Remover dos favoritos' : 'Salvar nos favoritos'
                  }
                  className={`w-12 h-12 rounded-full backdrop-blur-md border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                    isSavedFav
                      ? 'bg-[#D94E18] border-[#E85D24] text-white'
                      : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                  }`}
                >
                  {isSavedFav ? (
                    <Check className="w-5 h-5" strokeWidth={2.5} />
                  ) : (
                    <Plus className="w-5 h-5" strokeWidth={2.3} />
                  )}
                </motion.button>
              </div>
            </motion.div>
          </AnimatePresence>

          {sessions.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-1">
              {sessions.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setHeroIndex(idx)}
                  aria-label={`Ir para destaque ${idx + 1}`}
                  className={`rounded-full transition-all duration-300 cursor-pointer ${
                    idx === activeIdx
                      ? 'w-5 h-1.5 bg-white'
                      : 'w-1.5 h-1.5 bg-white/40 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* DESKTOP / NOTEBOOK HERO (lg:+): Restored classic split layout with spinning half vinyl! */}
      <div className="hidden lg:flex relative min-h-[470px] items-center pt-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={`desk-bg-${session.id}`}
            initial={{ opacity: isLite ? 1 : 0.25 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: isLite ? 1 : 0.2 }}
            transition={{ duration: isLite ? 0.12 : 0.7 }}
            className="absolute inset-0 bg-[#0F0D0C] overflow-hidden"
          >
            <SmartThumbImage
              src={session.ministry.imageUrl}
              alt={session.ministry.name}
              size="full"
              priority
              onAspectDetected={setOrientation}
              className="w-full h-full object-cover object-center scale-125 blur-2xl opacity-45 saturate-125"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F0D0C] via-[#0F0D0C]/58 to-[#0F0D0C]/35" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0F0D0C] via-[#0F0D0C]/75 to-[#0F0D0C]/20" />
          </motion.div>
        </AnimatePresence>

        <div className="relative z-10 w-full max-w-7xl mx-auto px-14 xl:px-16 py-12">
          <div className="grid grid-cols-12 items-center gap-10">
            {/* Left Copy — Restored exact classic layout */}
            <div className="col-span-7 flex flex-col gap-3.5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`desk-copy-${session.id}`}
                  initial={{ opacity: isLite ? 1 : 0, y: isLite ? 0 : 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: isLite ? 1 : 0, y: isLite ? 0 : -8 }}
                  transition={{ duration: isLite ? 0.1 : 0.38 }}
                  className="flex flex-col gap-3.5"
                >
                  <p className="font-condensed text-[12px] uppercase tracking-[0.16em] font-bold text-[#FF8A5B]">
                    {session.badgeLabel} · EM DESTAQUE ({activeIdx + 1}/{sessions.length})
                  </p>

                  <h1 className="font-display text-[42px] xl:text-[52px] leading-[1.02] tracking-wide uppercase text-white [text-wrap:balance] drop-shadow-[0_4px_20px_rgba(0,0,0,0.65)]">
                    <WorshipTitleParts parts={session.titleParts} />
                  </h1>

                  <p className="font-sans text-[14.5px] text-white/85 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-bold text-white">{session.ministry.name}</span>
                    <span aria-hidden="true" className="text-white/45">·</span>
                    <span>{session.styleCategory.name}</span>
                    <span aria-hidden="true" className="text-white/45">·</span>
                    <span>{relativeLabel}</span>
                    <span aria-hidden="true" className="text-white/45">·</span>
                    <span className="tabular-nums">
                      {formatTime(resolveSessionDurationSec(session))}
                    </span>
                  </p>

                  <div className="pt-2 flex items-center gap-4">
                    <motion.div whileTap={isLite ? undefined : { scale: 0.96 }}>
                      <Link
                        href={href}
                        {...longPressBind}
                        onClick={(e) => {
                          if (consumeTriggeredClick(e)) return;
                          onPlaySession(session);
                        }}
                        className="h-12 px-7 rounded-full bg-[#D94E18] hover:bg-[#E85D24] text-white font-condensed text-[13.5px] uppercase tracking-[0.1em] font-bold inline-flex items-center gap-2 shadow-[0_12px_30px_-4px_rgba(217,78,24,0.6)] transition-all whitespace-nowrap shrink-0"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        <span>Ouvir Agora</span>
                      </Link>
                    </motion.div>

                    <span className="font-sans text-[13px] text-white/70">
                      {(() => {
                        const count = Math.max(1, session.tracks?.length || session.titleParts.length || 1);
                        return count === 1
                          ? '1 louvor neste momento'
                          : `${count} louvores neste medley`;
                      })()}
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Inline controls row: circular <, elongated active orange pill + dots, circular > */}
              {sessions.length > 1 && (
                <div className="flex items-center gap-2.5 pt-3">
                  <button
                    type="button"
                    onClick={() => stepHero(-1)}
                    aria-label="Destaque anterior"
                    className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/20 text-white/85 flex items-center justify-center transition-colors cursor-pointer active:scale-90 shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    {sessions.map((item, idx) => (
                      <button
                        key={`dot-desk-${item.id}`}
                        type="button"
                        onClick={() => setHeroIndex(idx)}
                        aria-label={`Ver destaque ${idx + 1}`}
                        className={`rounded-full transition-all duration-300 cursor-pointer ${
                          idx === activeIdx
                            ? 'w-7 h-1.5 bg-[#D94E18]'
                            : 'w-1.5 h-1.5 bg-white/35 hover:bg-white/65'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => stepHero(1)}
                    aria-label="Próximo destaque"
                    className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/20 text-white/85 flex items-center justify-center transition-colors cursor-pointer active:scale-90 shrink-0"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Right: Spinning Half Vinyl + Framed Cover */}
            <div className="col-span-5 flex items-center justify-center">
              <div className="relative flex items-center pr-20 xl:pr-24">
                <div className="absolute -right-2 xl:-right-4 top-1/2 -translate-y-1/2 z-0">
                  <SpinningHalfVinyl singerName={session.ministry.name} />
                </div>

                <Link
                  href={href}
                  {...longPressBind}
                  onClick={(e) => {
                    if (consumeTriggeredClick(e)) return;
                    onPlaySession(session);
                  }}
                  aria-label={`Ouvir ${title}`}
                  className={`group relative z-10 ${desktopFrameClass} rounded-3xl overflow-hidden bg-[#191614] ring-1 ring-white/20 shadow-[0_30px_80px_-15px_rgba(0,0,0,0.95)] transition-all duration-500`}
                >
                  <SmartThumbImage
                    src={session.ministry.imageUrl}
                    alt={`${session.ministry.name} — ${title}`}
                    size="full"
                    priority
                    imgStyle={getCoverCropStyle(session.coverCrops?.hero, '50% 16%')}
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                  <div className="absolute top-4 right-4 w-11 h-11 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white group-hover:bg-[#D94E18] group-hover:border-[#D94E18] group-hover:scale-105 transition-all">
                    <Play className="w-4 h-4 fill-white ml-0.5" />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-5 flex flex-col gap-0.5">
                    <span className="font-condensed text-[11px] uppercase tracking-[0.14em] font-bold text-[#FF8A5B]">
                      {session.ministry.name}
                    </span>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ===========================
 * 2. CONTINUE OUVINDO (Up to 8 covers, edge fades on mobile/desktop, click-and-drag popup!)
 * =========================== */
interface ContinueItem {
  slug: string;
  title: string;
  titleParts: string[];
  singer: string;
  imageUrl?: string;
  positionSec: number;
  durationSec: number;
  updatedAt: string;
}

function ContinueListeningSection({
  items,
  sessionMap,
  onPlayFromCard,
  isLite,
}: {
  items: ContinueItem[];
  sessionMap: Map<string, WorshipSession>;
  onPlayFromCard: (session: WorshipSession, startSec?: number) => void;
  isLite: boolean;
}) {
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const popupRailRef = useRef<HTMLDivElement | null>(null);
  const popupDragRef = useRef({ active: false, startX: 0, startScrollLeft: 0, moved: false });
  const trayRef = useRef<HTMLDivElement | null>(null);
  const trayDragRef = useRef({ active: false, startX: 0, startScrollLeft: 0, moved: false });

  useEffect(() => {
    const el = trayRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    const raf = requestAnimationFrame(() => {
      if (trayRef.current) trayRef.current.scrollLeft = 0;
    });
    return () => cancelAnimationFrame(raf);
  }, [items.length]);

  useEffect(() => {
    if (!expandedSlug) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedSlug(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expandedSlug]);

  useEffect(() => {
    if (!expandedSlug || !popupRailRef.current) return;
    const idx = items.findIndex((i) => i.slug === expandedSlug);
    if (idx < 0) return;
    const target = popupRailRef.current.children[idx] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: 'instant', inline: 'center', block: 'nearest' });
    }
  }, [expandedSlug, items]);

  if (items.length === 0) return null;

  const scrollPopup = (dir: -1 | 1) => {
    const el = popupRailRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 300, behavior: 'smooth' });
  };

  const handlePopupMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !popupRailRef.current) return;
    popupDragRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: popupRailRef.current.scrollLeft,
      moved: false,
    };
    const onMove = (ev: MouseEvent) => {
      if (!popupDragRef.current.active || !popupRailRef.current) return;
      const dx = ev.clientX - popupDragRef.current.startX;
      if (Math.abs(dx) > 6) popupDragRef.current.moved = true;
      popupRailRef.current.scrollLeft = popupDragRef.current.startScrollLeft - dx;
    };
    const onUp = () => {
      popupDragRef.current.active = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (popupDragRef.current.moved) {
        window.setTimeout(() => {
          popupDragRef.current.moved = false;
        }, 60);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleTrayMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !trayRef.current) return;
    trayDragRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: trayRef.current.scrollLeft,
      moved: false,
    };
    const onMove = (ev: MouseEvent) => {
      const target = trayRef.current;
      if (!trayDragRef.current.active || !target) return;
      const dx = ev.clientX - trayDragRef.current.startX;
      if (Math.abs(dx) > 5) {
        trayDragRef.current.moved = true;
        target.style.cursor = 'grabbing';
      }
      if (trayDragRef.current.moved) {
        target.scrollLeft = trayDragRef.current.startScrollLeft - dx;
      }
    };
    const onUp = () => {
      trayDragRef.current.active = false;
      if (trayRef.current) trayRef.current.style.cursor = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (trayDragRef.current.moved) {
        window.setTimeout(() => {
          trayDragRef.current.moved = false;
        }, 60);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const sectionInner = (
    <div className="flex flex-col gap-3.5">
      <div className="px-5 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
        <h2 className="font-sans text-[22px] sm:text-[26px] font-extrabold tracking-[-0.025em] text-on-surface dark:text-[#F5F1ED] leading-tight truncate">
          Continue Ouvindo
        </h2>
      </div>

      {/* Single horizontal scroll container (zero nested scroll traps!) */}
      <div className="px-5 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        <div
          ref={trayRef}
          onMouseDown={handleTrayMouseDown}
          onClickCapture={(e) => {
            if (trayDragRef.current.moved) {
              e.preventDefault();
              e.stopPropagation();
              trayDragRef.current.moved = false;
            }
          }}
          className="rec-fluid-rail relative rounded-[24px] bg-[#EFEAE4] dark:bg-[#191614] border border-black/[0.06] dark:border-white/[0.08] p-2.5 sm:p-3 overflow-x-auto overflow-y-hidden no-scrollbar select-none lg:cursor-grab"
        >
          <div className="flex items-center justify-start gap-2.5 sm:gap-3 w-max">
            {items.map((item) => {
              const pct = Math.min(
                100,
                Math.max(4, Math.round((item.positionSec / Math.max(1, item.durationSec)) * 100))
              );
              return (
                <motion.button
                  key={`cont-thumb-${item.slug}`}
                  type="button"
                  whileTap={isLite ? undefined : { scale: 0.94 }}
                  onClick={() => setExpandedSlug(item.slug)}
                  aria-label={`Abrir ${item.title}`}
                  className="group relative shrink-0 w-[76px] sm:w-[96px] md:w-[110px] aspect-[3/4] rounded-[15px] overflow-hidden bg-[#1D1916] shadow-xs cursor-pointer focus:outline-none"
                >
                  <SmartThumbImage
                    src={item.imageUrl}
                    alt={item.title}
                    size="thumb"
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-black/45">
                    <div
                      className="h-full bg-[#FF7A45]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Expanded Swipeable Popup Carousel (NO numbers!) */}
      <AnimatePresence>
        {expandedSlug && (
          <motion.div
            key="continue-expanded-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Continue Ouvindo"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: isLite ? 0.1 : 0.2 }}
            onClick={() => setExpandedSlug(null)}
            className="fixed inset-0 z-[135] bg-black/78 backdrop-blur-xl flex flex-col items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: isLite ? 1 : 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: isLite ? 1 : 0.92, opacity: 0 }}
              transition={{ duration: isLite ? 0.12 : 0.26, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-5xl flex flex-col gap-4"
            >
              <div className="flex items-center justify-between px-1">
                <h3 className="font-sans text-[22px] font-extrabold tracking-tight text-white">
                  Continue Ouvindo
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => scrollPopup(-1)}
                    aria-label="Anterior"
                    className="hidden sm:flex w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollPopup(1)}
                    aria-label="Próximo"
                    className="hidden sm:flex w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedSlug(null)}
                    aria-label="Fechar"
                    className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={popupRailRef}
                onMouseDown={handlePopupMouseDown}
                onClickCapture={(e) => {
                  if (popupDragRef.current.moved) {
                    e.preventDefault();
                    e.stopPropagation();
                    popupDragRef.current.moved = false;
                  }
                }}
                className="rec-fluid-rail flex gap-4 overflow-x-auto overflow-y-hidden no-scrollbar px-1 pb-2 lg:cursor-grab select-none"
              >
                {items.map((item) => {
                  const sess = sessionMap.get(item.slug);
                  const resumeHref = withAutoplayHref(sess?.href, item.slug);
                  return (
                    <Link
                      key={`exp-cont-${item.slug}`}
                      href={resumeHref}
                      onClick={() => {
                        setExpandedSlug(null);
                        if (sess) onPlayFromCard(sess, item.positionSec);
                      }}
                      className="group relative snap-center shrink-0 w-[262px] sm:w-[294px] aspect-[4/5] rounded-[24px] overflow-hidden bg-[#1D1916] shadow-2xl border border-white/12"
                    >
                      <SmartThumbImage
                        src={item.imageUrl}
                        alt={item.title}
                        size="card"
                        priority
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-black/88 via-black/48 to-transparent" />

                      <div className="absolute inset-x-0 bottom-0 p-5 flex flex-col items-center text-center">
                        <p className="font-sans text-[17.5px] font-bold text-white leading-snug line-clamp-2">
                          <WorshipTitleParts parts={item.titleParts} />
                        </p>
                        <p className="font-sans text-[13px] font-medium text-white/80 mt-1.5 tabular-nums">
                          {formatTime(item.positionSec)} / {formatTime(item.durationSec)}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (isLite) return sectionInner;

  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
    >
      {sectionInner}
    </motion.section>
  );
}

/* ===========================
 * 3. LOUVORES RECENTES (Taller card + taller frosted bottom bar fitting 2 full lines!)
 * =========================== */
function RecentWorshipCard({
  session,
  relativeLabel,
  onClick,
  onLongPressTrigger,
  isLite,
}: {
  session: WorshipSession;
  relativeLabel: string;
  onClick: () => void;
  onLongPressTrigger: (s: WorshipSession) => void;
  isLite: boolean;
}) {
  const { longPressBind, consumeTriggeredClick } = useLongPressWorship(
    session,
    onLongPressTrigger
  );
  const title = session.titleParts.join(' + ');

  return (
    <motion.button
      type="button"
      whileTap={isLite ? undefined : { scale: 0.96 }}
      {...longPressBind}
      onClick={(e) => {
        if (consumeTriggeredClick(e)) return;
        onClick();
      }}
      className="group relative snap-start shrink-0 w-[calc(100vw-68px)] max-w-[332px] sm:w-[336px] h-[264px] sm:h-[274px] rounded-[26px] overflow-hidden bg-[#1D1916] text-left shadow-md cursor-pointer focus:outline-none"
    >
      <SmartThumbImage
        src={session.ministry.imageUrl}
        alt={title}
        size="card"
        imgStyle={getCoverCropStyle(session.coverCrops?.card, '50% 16%')}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />

      {/* Taller inner frosted rectangle fitting 2 lines of bold larger title + orange '+' + singer · date */}
      <div className="absolute inset-x-3 bottom-3 rounded-[18px] bg-black/52 backdrop-blur-xl border border-white/22 px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-sans text-[16.5px] sm:text-[17px] font-extrabold text-white leading-[1.22] line-clamp-2">
            <WorshipTitleParts parts={session.titleParts} />
          </p>
          <p className="font-sans text-[12px] font-medium text-white/80 truncate mt-1">
            {session.ministry.name} · {relativeLabel}
          </p>
        </div>
        <span className="w-9 h-9 rounded-full bg-white text-[#1A1817] flex items-center justify-center shrink-0 shadow-sm">
          <Play className="w-4 h-4 fill-current ml-0.5" />
        </span>
      </div>
    </motion.button>
  );
}

/* ===========================
 * 4. TOP MAIS OUVIDOS (Bold showcase! ~1.3 per phone screen, title gracefully overlapping image!)
 * =========================== */
function TopWeeklyCard({
  rank,
  session,
  onPlaySession,
  onLongPressTrigger,
  isLite,
}: {
  rank: number;
  session: WorshipSession;
  onPlaySession: (s: WorshipSession) => void;
  onLongPressTrigger: (s: WorshipSession) => void;
  isLite: boolean;
}) {
  const { longPressBind, consumeTriggeredClick } = useLongPressWorship(
    session,
    onLongPressTrigger
  );
  const href = withAutoplayHref(session.href, session.slug);

  return (
    <motion.div
      whileTap={isLite ? undefined : { scale: 0.96 }}
      className="snap-start shrink-0 flex items-end"
    >
      <Link
        href={href}
        {...longPressBind}
        onClick={(e) => {
          if (consumeTriggeredClick(e)) return;
          onPlaySession(session);
        }}
        className="group relative flex items-end focus:outline-none"
      >
        <span
          aria-hidden="true"
          className={`rec-top10-number select-none shrink-0 z-20 -mr-6 sm:-mr-7 pb-1 leading-[0.82] tabular-nums ${
            rank >= 10
              ? 'text-[98px] sm:text-[118px] tracking-tighter'
              : 'text-[118px] sm:text-[140px]'
          }`}
        >
          {rank}
        </span>

        {/* Big vertical poster (~1.3 per mobile screen!) */}
        <div className="relative z-10 w-[62vw] max-w-[244px] sm:w-[238px] aspect-[3/4] rounded-[22px] overflow-hidden bg-[#1D1916] shadow-[0_18px_40px_-14px_rgba(217,78,24,0.38)] ring-1 ring-[#D94E18]/25 dark:ring-[#FF8A5B]/30">
          <SmartThumbImage
            src={session.ministry.imageUrl}
            alt={session.titleParts.join(' + ')}
            size="card"
            imgStyle={getCoverCropStyle(session.coverCrops?.card, '50% 16%')}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />

          {/* Bold title elegantly invading lower edge of the image */}
          <div className="absolute inset-x-0 bottom-0 h-[54%] bg-gradient-to-t from-[#120D0A]/94 via-[#120D0A]/62 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 p-4 pl-7 sm:pl-8 flex flex-col gap-0.5">
            <p className="font-sans text-[17.5px] sm:text-[18.5px] font-extrabold text-white leading-[1.16] line-clamp-2 drop-shadow-sm">
              <WorshipTitleParts parts={session.titleParts} />
            </p>
            <span className="font-sans text-[12px] font-medium text-white/80 truncate mt-0.5">
              {session.ministry.name}
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

/* ===========================
 * 5. OUÇA POR CULTOS (Unique typography identity per culto)
 * =========================== */
interface CultoIdentity {
  fontClass: string;
  gradientClass: string;
  displayText: string;
  trackingClass: string;
}

function getCultoIdentity(label: string, idx: number): CultoIdentity {
  const norm = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const short = label.replace(/^culto\s+(de|da|do)\s+/i, '').trim() || label;

  if (norm.includes('avivamento')) {
    return {
      fontClass: 'font-impact font-bold uppercase text-[28px] sm:text-[30px]',
      gradientClass:
        'bg-gradient-to-br from-[#3C1C0E] via-[#6B260F] to-[#1F120C] text-[#FFD8BE]',
      displayText: short,
      trackingClass: 'tracking-[0.06em]',
    };
  }
  if (norm.includes('celebracao')) {
    return {
      fontClass: 'font-script font-bold text-[38px] sm:text-[42px] leading-none',
      gradientClass:
        'bg-gradient-to-br from-[#1C2A39] via-[#243B55] to-[#141C24] text-white',
      displayText: short,
      trackingClass: 'tracking-normal',
    };
  }
  if (norm.includes('ensino')) {
    return {
      fontClass: 'font-editorial font-bold italic text-[30px] sm:text-[33px]',
      gradientClass:
        'bg-gradient-to-br from-[#232620] via-[#2E3829] to-[#171A15] text-[#F1F5EC]',
      displayText: short,
      trackingClass: 'tracking-tight',
    };
  }
  if (norm.includes('santa ceia') || norm.includes('ceia')) {
    return {
      fontClass: 'font-geo font-bold uppercase text-[25px] sm:text-[27px]',
      gradientClass:
        'bg-gradient-to-br from-[#311A22] via-[#4A2030] to-[#1A1014] text-[#FFE8EE]',
      displayText: short,
      trackingClass: 'tracking-[0.1em]',
    };
  }

  const fallbacks = [
    {
      fontClass: 'font-editorial font-bold text-[28px]',
      gradientClass: 'bg-gradient-to-br from-[#232329] to-[#141418] text-white',
      trackingClass: 'tracking-tight',
    },
    {
      fontClass: 'font-impact font-bold uppercase text-[27px]',
      gradientClass: 'bg-gradient-to-br from-[#2D231C] to-[#17120F] text-[#FCE7D6]',
      trackingClass: 'tracking-[0.07em]',
    },
    {
      fontClass: 'font-geo font-bold text-[25px]',
      gradientClass: 'bg-gradient-to-br from-[#1A2A2D] to-[#0F181A] text-[#E4F7FA]',
      trackingClass: 'tracking-wide',
    },
  ];
  const fb = fallbacks[idx % fallbacks.length];
  return { ...fb, displayText: short };
}

/* ===========================
 * 6 & 8. ESTILO SQUARE CARD (2 full lines of bold title + orange '+')
 * =========================== */
function StyleSquareCard({
  session,
  onPlaySession,
  onLongPressTrigger,
  isLite,
}: {
  session: WorshipSession;
  onPlaySession: (s: WorshipSession) => void;
  onLongPressTrigger: (s: WorshipSession) => void;
  isLite: boolean;
}) {
  const { longPressBind, consumeTriggeredClick } = useLongPressWorship(
    session,
    onLongPressTrigger
  );
  const href = withAutoplayHref(session.href, session.slug);

  return (
    <motion.div whileTap={isLite ? undefined : { scale: 0.96 }} className="snap-start shrink-0">
      <Link
        href={href}
        {...longPressBind}
        onClick={(e) => {
          if (consumeTriggeredClick(e)) return;
          onPlaySession(session);
        }}
        className="group w-[166px] sm:w-[186px] flex flex-col gap-2 focus:outline-none"
      >
        <div className="w-full aspect-square rounded-[22px] overflow-hidden bg-[#1D1916] shadow-xs ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
          <SmartThumbImage
            src={session.ministry.imageUrl}
            alt={session.titleParts.join(' + ')}
            size="card"
            imgStyle={getCoverCropStyle(session.coverCrops?.card, '50% 16%')}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        </div>
        <p className="font-sans text-[15px] sm:text-[15.5px] font-extrabold text-on-surface dark:text-[#F5F1ED] leading-[1.22] line-clamp-2 px-0.5 min-h-[2.44em]">
          <WorshipTitleParts parts={session.titleParts} />
        </p>
      </Link>
    </motion.div>
  );
}

/* ===========================
 * MAIN HOME SHELL
 * =========================== */
interface NetflixHomeShellProps {
  initialSessions: WorshipSession[];
  weeklyTopSlugs?: string[];
  initialRecados?: ChurchRecado[];
}

export default function NetflixHomeShell({
  initialSessions,
  weeklyTopSlugs = [],
  initialRecados = [],
}: NetflixHomeShellProps) {
  const router = useRouter();
  const { deviceId, favorites, progress, refresh } = useSupabaseAccount();
  const {
    playSession,
    primeSessionCache,
    openWorshipContextMenu,
    openChurchModal,
  } = useGlobalPlayer();

  const [recados, setRecados] = useState<ChurchRecado[]>(initialRecados);
  const [selectedCalendarRecado, setSelectedCalendarRecado] =
    useState<ChurchRecado | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/api/recados', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { recados?: ChurchRecado[] } | null) => {
        if (!mounted || !Array.isArray(data?.recados)) return;
        setRecados(data.recados);
      })
      .catch(() => {
        // Keep initial SSR recados on transient network error
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    primeSessionCache(initialSessions);
  }, [initialSessions, primeSessionCache]);

  const perfMode = useSyncExternalStore(
    subscribePerformanceChange,
    () => resolveEffectivePerfMode(),
    () => 'ultra'
  );
  const isLite = perfMode === 'lite';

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
        imageUrl: s.ministry?.imageUrl || '',
        recordedDate: s.recordedDate || '',
        recordedIsoDate: s.recordedIsoDate || '',
        sortTs: parseSessionSortTs(s),
        rhythmStart: rhythm.start,
        rhythmEnd: rhythm.end,
      };
    });
  }, [initialSessions]);

  const [randomStyleOrders, setRandomStyleOrders] = useState<Record<
    string,
    string[]
  > | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const byStyle: Record<string, string[]> = {};
      for (const s of initialSessions) {
        const key = (s.styleCategory?.name || 'Contemporâneo').trim();
        if (!byStyle[key]) byStyle[key] = [];
        byStyle[key].push(s.slug);
      }
      const randomized: Record<string, string[]> = {};
      for (const [k, list] of Object.entries(byStyle)) {
        randomized[k] = shuffleArray(list);
      }
      setRandomStyleOrders(randomized);
    });
    return () => cancelAnimationFrame(raf);
  }, [initialSessions]);

  const handlePlayFromCard = useCallback(
    (session: WorshipSession, startSec?: number) => {
      playSession(session, {
        startSec,
        autoplay: true,
        freshQueue: true,
      });
    },
    [playSession]
  );

  const handlePlayFromDateQueue = useCallback(
    (session: WorshipSession, orderedList: WorshipSession[]) => {
      setCustomQueueOrder(
        orderedList.map((s) => s.slug),
        catalogNav,
        session.slug
      );
      playSession(session, { autoplay: true, freshQueue: false });
      router.push(withAutoplayHref(session.href, session.slug, true));
    },
    [catalogNav, playSession, router]
  );

  const handlePlayCultoType = useCallback(
    (cultoList: WorshipSession[]) => {
      if (cultoList.length === 0) return;
      const chosen = cultoList[Math.floor(Math.random() * cultoList.length)];
      const shuffled = shuffleArray(cultoList);
      setCustomQueueOrder(
        shuffled.map((s) => s.slug),
        catalogNav,
        chosen.slug
      );
      playSession(chosen, { autoplay: true, freshQueue: false });
      router.push(withAutoplayHref(chosen.href, chosen.slug, true));
    },
    [catalogNav, playSession, router]
  );

  const favoriteSlugs = useMemo(
    () => new Set(favorites.map((f) => f.slug)),
    [favorites]
  );

  const handleToggleHeroFav = useCallback(
    async (targetSession: WorshipSession, currentlyFav: boolean) => {
      await toggleCloudFavorite(deviceId, targetSession, currentlyFav);
      await refresh();
    },
    [deviceId, refresh]
  );

  // Continue Ouvindo (expanded to 8!)
  const localContinueRaw = useSyncExternalStore(
    subscribeListeningChanges,
    () => JSON.stringify(readLocalContinueListening()),
    () => '[]'
  );

  const continueListeningItems = useMemo<ContinueItem[]>(() => {
    const merged = new Map<string, ContinueItem>();
    try {
      const localList = JSON.parse(localContinueRaw) as ReturnType<
        typeof readLocalContinueListening
      >;
      for (const item of localList) {
        if (!item?.slug) continue;
        const cat = sessionMap.get(item.slug);
        const title = item.title || cat?.titleParts.join(' + ') || item.slug;
        merged.set(item.slug, {
          slug: item.slug,
          title,
          titleParts: cat?.titleParts || title.split(/\s+\+\s+/),
          singer: item.singer || cat?.ministry?.name || 'Ministério',
          imageUrl: item.imageUrl || cat?.ministry?.imageUrl,
          positionSec: Number(item.positionSec || 0),
          durationSec: Math.max(
            1,
            Number(item.durationSec || (cat ? resolveSessionDurationSec(cat) : 1))
          ),
          updatedAt: item.updatedAt,
        });
      }
    } catch {
      // Ignore malformed JSON
    }
    for (const row of progress) {
      const cat = sessionMap.get(row.slug);
      const title = row.title || cat?.titleParts.join(' + ') || row.slug;
      merged.set(row.slug, {
        slug: row.slug,
        title,
        titleParts: cat?.titleParts || title.split(/\s+\+\s+/),
        singer: row.singer || cat?.ministry?.name || 'Ministério',
        imageUrl: row.image_url || cat?.ministry?.imageUrl,
        positionSec: Number(row.position_sec || 0),
        durationSec: Math.max(
          1,
          Number(row.duration_sec || (cat ? resolveSessionDurationSec(cat) : 1))
        ),
        updatedAt: row.updated_at,
      });
    }
    return Array.from(merged.values())
      .filter((it) => {
        if (it.positionSec < 2) return false;
        const norm = normalizeListeningPosition(it.positionSec, it.durationSec);
        return !norm.completed;
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      )
      .slice(0, 8);
  }, [localContinueRaw, progress, sessionMap]);

  // Theme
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

  // Relative dates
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

  const sessionsByDateDesc = useMemo(
    () => [...initialSessions].sort((a, b) => parseSessionSortTs(b) - parseSessionSortTs(a)),
    [initialSessions]
  );

  // 1. Destaques
  const heroSessions = useMemo(
    () => sessionsByDateDesc.slice(0, 8),
    [sessionsByDateDesc]
  );

  // 3. Louvores Recentes
  const { recentWorships, lastWeekSlugSet } = useMemo(() => {
    const lw: WorshipSession[] = [];
    const lwSet = new Set<string>();
    if (todayMidnightTs !== null) {
      for (const s of sessionsByDateDesc) {
        const d = s.recordedIsoDate || s.recordedDate || s.createdAt;
        if (isWithinLastWeek(d, todayMidnightTs)) {
          lw.push(s);
          lwSet.add(s.slug);
        }
      }
    }
    const list = lw.length > 0 ? lw : sessionsByDateDesc.slice(0, 8);
    if (lwSet.size === 0) {
      for (const s of list) lwSet.add(s.slug);
    }
    return { recentWorships: list, lastWeekSlugSet: lwSet };
  }, [sessionsByDateDesc, todayMidnightTs]);

  // 4. Top Mais Ouvidos (weekly top 10)
  const top10Weekly = useMemo(() => {
    const picked: WorshipSession[] = [];
    const seen = new Set<string>();

    for (const slug of weeklyTopSlugs) {
      const found = sessionMap.get(slug);
      if (found && !seen.has(found.slug)) {
        picked.push(found);
        seen.add(found.slug);
      }
      if (picked.length >= 10) break;
    }

    if (picked.length < 10) {
      for (const s of sessionsByDateDesc) {
        if (!seen.has(s.slug)) {
          picked.push(s);
          seen.add(s.slug);
        }
        if (picked.length >= 10) break;
      }
    }

    return picked.slice(0, 10);
  }, [sessionMap, sessionsByDateDesc, weeklyTopSlugs]);

  const top10SlugSet = useMemo(
    () => new Set(top10Weekly.map((s) => s.slug)),
    [top10Weekly]
  );

  const excludedFromStyles = useMemo(() => {
    const set = new Set<string>();
    for (const slug of lastWeekSlugSet) set.add(slug);
    for (const slug of top10SlugSet) set.add(slug);
    return set;
  }, [lastWeekSlugSet, top10SlugSet]);

  const [recadoNowTs, setRecadoNowTs] = useState<number | null>(null);

  useEffect(() => {
    const updateNow = () => setRecadoNowTs(Date.now());
    const raf = requestAnimationFrame(updateNow);
    const interval = window.setInterval(updateNow, 60_000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(interval);
    };
  }, []);

  const upcomingRecados = useMemo(
    () => (recadoNowTs === null ? [] : getUpcomingRecados(recados, recadoNowTs)),
    [recados, recadoNowTs]
  );

  const highlightedRecado24h = useMemo(
    () =>
      recadoNowTs === null
        ? null
        : getNextHighlightedRecadoWithin24h(recados, recadoNowTs),
    [recados, recadoNowTs]
  );

  // Preload upcoming 24h banner image silently on Home mount
  useEffect(() => {
    if (recadoNowTs === null || typeof Image === 'undefined') return;
    const target =
      getNextBannerRecadoWithin24h(recados, recadoNowTs) || highlightedRecado24h;
    if (!target?.imageUrl) return;
    const img = new window.Image();
    img.referrerPolicy = 'no-referrer';
    img.src = target.imageUrl;
  }, [recados, recadoNowTs, highlightedRecado24h]);

  const normalizeMatchKey = useCallback((raw: string) => {
    return (raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\bculto\s+(de|da|do)\b/g, '')
      .trim();
  }, []);

  // 5. Ouça por Cultos (if an upcoming recado within 24h matches, reorder that culto FIRST!)
  const cultoTypes = useMemo(() => {
    const map = new Map<string, WorshipSession[]>();
    for (const s of initialSessions) {
      const label = (s.badgeLabel || 'Culto ao Vivo').trim();
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(s);
    }
    const base = Array.from(map.entries())
      .map(([label, list]) => ({ label, list, isHighlighted: false }))
      .sort((a, b) => b.list.length - a.list.length);

    if (highlightedRecado24h) {
      const targetKey = normalizeMatchKey(
        highlightedRecado24h.serviceTypeMatch || highlightedRecado24h.title
      );
      if (targetKey) {
        const matchIdx = base.findIndex((item) => {
          const itemKey = normalizeMatchKey(item.label);
          return (
            itemKey.includes(targetKey) ||
            targetKey.includes(itemKey)
          );
        });
        if (matchIdx >= 0) {
          const [matched] = base.splice(matchIdx, 1);
          matched.isHighlighted = true;
          base.unshift(matched);
        }
      }
    }
    return base;
  }, [initialSessions, highlightedRecado24h, normalizeMatchKey]);

  const handlePlayNoticePlaylist = useCallback(
    (targetRecado: ChurchRecado) => {
      setSelectedCalendarRecado(null);
      const { kind, value } = targetRecado.playlistTarget;
      const normVal = normalizeMatchKey(value);
      let pool: WorshipSession[] = [];

      if (kind === 'culto' && normVal) {
        pool = initialSessions.filter((s) =>
          normalizeMatchKey(s.badgeLabel || '').includes(normVal)
        );
      } else if (kind === 'style' && normVal) {
        pool = initialSessions.filter((s) =>
          normalizeMatchKey(s.styleCategory?.name || '').includes(normVal)
        );
      } else if (kind === 'recent') {
        pool = sessionsByDateDesc.slice(0, 12);
      }
      if (pool.length === 0) {
        pool = sessionsByDateDesc;
      }
      if (pool.length === 0) return;

      const chosen = pool[0];
      setCustomQueueOrder(
        pool.map((s) => s.slug),
        catalogNav,
        chosen.slug
      );
      playSession(chosen, { autoplay: true, freshQueue: false });
      router.push(withAutoplayHref(chosen.href, chosen.slug, true));
    },
    [catalogNav, initialSessions, normalizeMatchKey, playSession, router, sessionsByDateDesc]
  );

  // 6 & 8. Top 2 Estilos (strictly deduplicated against Recentes & Top 10)
  const { primaryStyle, secondaryStyle } = useMemo(() => {
    const countMap = new Map<string, WorshipSession[]>();
    for (const s of initialSessions) {
      const name = (s.styleCategory?.name || 'Contemporâneo').trim();
      if (!countMap.has(name)) countMap.set(name, []);
      countMap.get(name)!.push(s);
    }

    const ranked = Array.from(countMap.entries())
      .map(([name, allItems]) => {
        const order = randomStyleOrders?.[name];
        const orderedAll = order
          ? order
              .map((slug) => sessionMap.get(slug))
              .filter((s): s is WorshipSession => Boolean(s))
          : allItems;
        return { name, orderedAll, totalCount: allItems.length };
      })
      .sort((a, b) => b.totalCount - a.totalCount);

    const usedInStyles = new Set<string>();
    const pickStyle = (entry?: (typeof ranked)[number]) => {
      if (!entry) return null;
      const filtered = entry.orderedAll.filter((s) => {
        if (excludedFromStyles.has(s.slug)) return false;
        if (usedInStyles.has(s.slug)) return false;
        return true;
      });
      for (const s of filtered) usedInStyles.add(s.slug);
      return { name: entry.name, items: filtered };
    };

    return { primaryStyle: pickStyle(ranked[0]), secondaryStyle: pickStyle(ranked[1]) };
  }, [excludedFromStyles, initialSessions, randomStyleOrders, sessionMap]);

  // 7. Ministros
  const ministers = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; slug: string; imageUrl: string; latestTs: number; count: number }
    >();
    for (const s of initialSessions) {
      const name = (s.ministry?.name || '').trim();
      const key = normalizeSingerKey(name);
      if (!name || !key) continue;
      const ts = parseSessionSortTs(s);
      const img = (s.ministry?.imageUrl || '').trim();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (img && (!existing.imageUrl || ts >= existing.latestTs)) {
          existing.imageUrl = img;
          existing.latestTs = ts;
        }
      } else {
        map.set(key, {
          key,
          name,
          slug: slugify(name) || key,
          imageUrl: img,
          latestTs: ts,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [initialSessions]);

  // 9. Mix do Pr. Vinícius Diniz
  const viniciusMix = useMemo(() => {
    return sessionsByDateDesc.filter((s) =>
      normalizeSingerKey(s.ministry?.name || '').includes('vinicius')
    );
  }, [sessionsByDateDesc]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`${
          isDark ? 'dark' : ''
        } min-h-screen w-full overflow-x-hidden flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
      >
        <main className="flex-1 w-full overflow-x-hidden flex flex-col gap-10 sm:gap-12 pb-36 sm:pb-40">
          {/* 1. DESTAQUES (auto-scrolls every 7s!) */}
          {heroSessions.length > 0 ? (
            <HeroSpotlight
              sessions={heroSessions}
              getRelativeLabel={getRelativeLabel}
              favoriteSlugs={favoriteSlugs}
              onToggleFavorite={(target, cur) =>
                void handleToggleHeroFav(target, cur)
              }
              onPlaySession={(target) => handlePlayFromCard(target)}
              onLongPressTrigger={openWorshipContextMenu}
              isDark={isDark}
              onToggleTheme={handleToggleTheme}
              onOpenChurchModal={openChurchModal}
              isLite={isLite}
            />
          ) : (
            <AppTopHeader
              variant="surface"
              isDark={isDark}
              onToggleTheme={handleToggleTheme}
              onOpenChurchModal={openChurchModal}
            />
          )}

          {/* 2. CONTINUE OUVINDO (até 8 capas) */}
          <ContinueListeningSection
            items={continueListeningItems}
            sessionMap={sessionMap}
            onPlayFromCard={handlePlayFromCard}
            isLite={isLite}
          />

          {/* 3. LOUVORES RECENTES */}
          {recentWorships.length > 0 && (
            <DraggableRail
              showHeader
              title="Louvores Recentes"
              href="/busca?panel=recent"
              isLite={isLite}
              innerClassName="flex gap-3.5 sm:gap-4"
            >
              {recentWorships.map((s) => (
                <RecentWorshipCard
                  key={`rec-${s.slug}`}
                  session={s}
                  relativeLabel={getRelativeLabel(s)}
                  onClick={() => handlePlayFromDateQueue(s, sessionsByDateDesc)}
                  onLongPressTrigger={openWorshipContextMenu}
                  isLite={isLite}
                />
              ))}
            </DraggableRail>
          )}

          {/* 4. TOP MAIS OUVIDOS (richer warm orange highlight backdrop, no flame icon) */}
          {top10Weekly.length > 0 && (
            <div className="py-8 sm:py-10 bg-gradient-to-b from-[#FFD8BC] via-[#FFE9D8] to-[#FAF7F5] dark:from-[#421B0A] dark:via-[#261209] dark:to-[#0F0D0C] border-y border-[#E85D24]/30 dark:border-[#FF7A45]/28">
              <DraggableRail
                showHeader
                title="Top Mais Ouvidos"
                isLite={isLite}
                innerClassName="flex gap-5 sm:gap-7"
              >
                {top10Weekly.map((s, idx) => (
                  <TopWeeklyCard
                    key={`top-${s.slug}`}
                    rank={idx + 1}
                    session={s}
                    onPlaySession={(target) => handlePlayFromCard(target)}
                    onLongPressTrigger={openWorshipContextMenu}
                    isLite={isLite}
                  />
                ))}
              </DraggableRail>
            </div>
          )}

          {/* 5. OUÇA POR CULTOS (always starts at left edge; highlights upcoming 24h culto first) */}
          {cultoTypes.length > 0 && (
            <DraggableRail
              showHeader
              title="Ouça por Cultos"
              isLite={isLite}
              innerClassName="flex gap-3.5 sm:gap-4"
            >
              {cultoTypes.map((ct, idx) => {
                const idn = getCultoIdentity(ct.label, idx);
                const highlightPalette =
                  ct.isHighlighted && highlightedRecado24h
                    ? getRecadoPalette(highlightedRecado24h.palettePreset)
                    : null;
                return (
                  <motion.button
                    key={`culto-${ct.label}`}
                    type="button"
                    whileTap={isLite ? undefined : { scale: 0.95 }}
                    onClick={() => handlePlayCultoType(ct.list)}
                    style={
                      highlightPalette
                        ? ({
                            backgroundImage: highlightPalette.cssGradient,
                            '--rec-pulse-glow': highlightPalette.glow,
                          } as React.CSSProperties)
                        : undefined
                    }
                    className={`snap-start shrink-0 w-[64vw] max-w-[260px] sm:w-[216px] aspect-[16/10] rounded-[20px] ${
                      highlightPalette
                        ? 'animate-rec-culto-highlight border border-white/30'
                        : `${idn.gradientClass} border border-white/10 shadow-md hover:shadow-xl`
                    } hover:scale-[1.02] transition-all flex items-center justify-center p-5 text-center cursor-pointer focus:outline-none`}
                  >
                    <span
                      className={`${idn.fontClass} ${idn.trackingClass} leading-none drop-shadow-sm`}
                    >
                      {idn.displayText}
                    </span>
                  </motion.button>
                );
              })}
            </DraggableRail>
          )}

          {/* AGENDA DA IGREJA (ocultada completamente quando não há recados futuros) */}
          {upcomingRecados.length > 0 && (
            <DraggableRail
              showHeader
              title="Semana da Igreja"
              href="/busca?panel=agenda"
              isLite={isLite}
              innerClassName="flex gap-3.5 sm:gap-4"
            >
              {upcomingRecados.map((item) => {
                const palette = getRecadoPalette(item.palettePreset);
                return (
                  <motion.button
                    key={`recado-home-${item.id}`}
                    type="button"
                    whileTap={isLite ? undefined : { scale: 0.96 }}
                    onClick={() => setSelectedCalendarRecado(item)}
                    className="group snap-start shrink-0 w-[148px] sm:w-[168px] text-left rounded-2xl overflow-hidden bg-white dark:bg-[#191614] border border-outline/40 dark:border-white/10 shadow-sm hover:shadow-md transition-all cursor-pointer focus:outline-none"
                  >
                    <div
                      className="relative aspect-[3/4] w-full overflow-hidden"
                      style={{ backgroundColor: palette.secondary }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl || CHURCH_LOGO_URL}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <div className="p-2.5 sm:p-3">
                      <p className="font-sans text-[13px] font-bold text-on-surface dark:text-[#F5F1ED] truncate leading-tight">
                        {item.prefixLabel ? `${item.prefixLabel} ` : ''}
                        {item.title}
                      </p>
                      <p className="font-sans text-[11.5px] text-on-surface-variant dark:text-[#A69D95] truncate mt-0.5 tabular-nums">
                        {formatRecadoShortWeekday(item, recadoNowTs ?? undefined)}
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </DraggableRail>
          )}

          {/* 6. ESTILO COM MAIS LOUVORES */}
          {primaryStyle && primaryStyle.items.length > 0 && (
            <DraggableRail
              showHeader
              title={primaryStyle.name}
              href="/busca?panel=styles"
              isLite={isLite}
              innerClassName="flex gap-3.5 sm:gap-4"
            >
              {primaryStyle.items.map((s) => (
                <StyleSquareCard
                  key={`st1-${s.slug}`}
                  session={s}
                  onPlaySession={(target) => handlePlayFromCard(target)}
                  onLongPressTrigger={openWorshipContextMenu}
                  isLite={isLite}
                />
              ))}
            </DraggableRail>
          )}

          {/* 7. MINISTROS (always starts at left edge!) */}
          {ministers.length > 0 && (
            <DraggableRail
              showHeader
              title="Ministros"
              href="/busca?panel=ministries"
              isLite={isLite}
              innerClassName="flex gap-5 sm:gap-7"
            >
              {ministers.map((m) => (
                <motion.div
                  key={`min-${m.key}`}
                  whileTap={isLite ? undefined : { scale: 0.94 }}
                  className="snap-start shrink-0"
                >
                  <Link
                    href={`/cantor/${m.slug}`}
                    className="group w-[112px] sm:w-[128px] flex flex-col items-center gap-2.5 text-center focus:outline-none"
                  >
                    <div className="w-[106px] h-[106px] sm:w-[122px] sm:h-[122px] rounded-full overflow-hidden bg-[#1D1916] ring-2 ring-black/[0.08] dark:ring-white/15 shadow-md group-hover:ring-secondary transition-all">
                      <SmartThumbImage
                        src={m.imageUrl}
                        alt={m.name}
                        size="thumb"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <span className="font-sans text-[13px] sm:text-[13.5px] font-bold text-on-surface dark:text-[#F5F1ED] leading-tight line-clamp-2">
                      {m.name}
                    </span>
                  </Link>
                </motion.div>
              ))}
            </DraggableRail>
          )}

          {/* 8. SEGUNDO ESTILO COM MAIS LOUVORES */}
          {secondaryStyle && secondaryStyle.items.length > 0 && (
            <DraggableRail
              showHeader
              title={secondaryStyle.name}
              href="/busca?panel=styles"
              isLite={isLite}
              innerClassName="flex gap-3.5 sm:gap-4"
            >
              {secondaryStyle.items.map((s) => (
                <StyleSquareCard
                  key={`st2-${s.slug}`}
                  session={s}
                  onPlaySession={(target) => handlePlayFromCard(target)}
                  onLongPressTrigger={openWorshipContextMenu}
                  isLite={isLite}
                />
              ))}
            </DraggableRail>
          )}

          {/* 9. MIX DO PR. VINÍCIUS DINIZ (3 rows, uniform height, 2 full lines of title + orange '+') */}
          {viniciusMix.length > 0 && (
            <DraggableRail
              showHeader
              title="Mix do Pr. Vinícius Diniz"
              href="/cantor/pr-vinicius-diniz"
              isLite={isLite}
              innerClassName="grid grid-flow-col grid-rows-3 auto-cols-[296px] sm:auto-cols-[336px] gap-x-5 gap-y-2.5"
            >
              {viniciusMix.map((s) => (
                <motion.button
                  key={`mix-${s.slug}`}
                  type="button"
                  whileTap={isLite ? undefined : { scale: 0.97 }}
                  onClick={() => handlePlayFromDateQueue(s, viniciusMix)}
                  className="group snap-start h-[80px] flex items-center gap-3.5 py-2 px-1.5 rounded-2xl hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left transition-colors cursor-pointer"
                >
                  <div className="w-[62px] h-[62px] rounded-[14px] overflow-hidden bg-[#1D1916] shrink-0 ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
                    <SmartThumbImage
                      src={s.ministry.imageUrl}
                      alt={s.titleParts.join(' + ')}
                      size="thumb"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0 flex-1 h-full flex flex-col justify-center border-b border-black/[0.07] dark:border-white/[0.08]">
                    <p className="font-sans text-[15.5px] font-extrabold text-on-surface dark:text-[#F5F1ED] leading-[1.18] line-clamp-2">
                      <WorshipTitleParts parts={s.titleParts} />
                    </p>
                    <p className="font-sans text-[12px] text-on-surface-variant dark:text-[#A69D95] truncate mt-0.5 tabular-nums">
                      {s.styleCategory.name} · {formatTime(resolveSessionDurationSec(s))}
                    </p>
                  </div>
                </motion.button>
              ))}
            </DraggableRail>
          )}
        </main>

        <AnimatePresence>
          {selectedCalendarRecado && (
            <ChurchNoticeBanner
              recado={selectedCalendarRecado}
              allRecados={recados}
              unlimited
              onDismiss={() => setSelectedCalendarRecado(null)}
              onPlayTargetPlaylist={handlePlayNoticePlaylist}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
