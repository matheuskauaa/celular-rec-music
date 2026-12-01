'use client';

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  Home,
  Star,
  MoreHorizontal,
  SkipBack,
  Rewind,
  Play,
  Pause,
  FastForward,
  SkipForward,
  Volume1,
  Volume2,
  Quote,
  ListMusic,
  AudioLines,
  MessageSquareQuote,
  ChevronRight,
  Clock,
  Disc3,
  Music2,
  Sparkles,
  ExternalLink,
  X,
  Repeat,
  Link2,
  Info,
  Video,
  Tv,
  Sun,
  Moon,
  Shuffle,
  GripVertical,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react';
import {
  WORSHIP_SESSION,
  WorshipSession,
  MedleyTrack,
  PlayerThemeMode,
  GLOBAL_THEME_STORAGE_KEY,
  GLOBAL_THEME_CHANGE_EVENT,
  formatTime,
  formatBrandName,
  computeRelativeDateLabel,
  formatRhythmBadgeLabel,
  getMinistrySlug,
} from '@/lib/worship-data';
import { CatalogNavItem } from '@/lib/shuffle-queue';
import {
  getFullscreenElement,
  exitAppFullscreen,
  requestAppFullscreen,
  readPresentationFullscreenPref,
  writePresentationFullscreenPref,
} from '@/lib/fullscreen-pref';
import { useGlobalPlayer, useGlobalPlayerTime } from './GlobalPlayerProvider';
import { WorshipTitleText } from './WorshipUIHelpers';
import AppleLyricsModal from './AppleLyricsModal';

const PresentationModeOverlay = dynamic(
  () => import('./PresentationModeOverlay'),
  { ssr: false }
);

type ActiveModal = 'none' | 'video' | 'ministry' | 'style' | 'session' | 'queue';

const emptySubscribe = () => () => {};

function subscribeTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  };
}

function subscribeDesktopTablet(callback: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia('(min-width: 768px)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function QueueReorderRow({
  item,
  index,
  isCurrent,
  totalCount,
  onSelect,
  onRemove,
  onDragCommit,
}: {
  item: CatalogNavItem;
  index: number;
  isCurrent: boolean;
  totalCount: number;
  onSelect: () => void;
  onRemove: () => void;
  onDragCommit: () => void;
}) {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={dragControls}
      onDragEnd={onDragCommit}
      whileDrag={{ scale: 1.02, zIndex: 20 }}
      className={`w-full px-2.5 py-2 rounded-2xl border backdrop-blur-md flex items-center justify-between gap-2.5 transition-colors select-none ${
        isCurrent
          ? 'bg-[#D94E18]/25 border-[#E85D24]/70 shadow-sm'
          : 'bg-white/[0.08] border-white/12 hover:bg-white/[0.13]'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer py-0.5"
      >
        <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-[#181B1E] border border-white/10 shrink-0">
          {item.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.imageUrl}
              alt={item.singer}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#2B201B] to-[#16181A]">
              <Disc3 className="w-4 h-4 text-[#E85D24]" />
            </div>
          )}
          <span
            className={`absolute bottom-0.5 right-0.5 px-1 rounded text-[9px] font-condensed font-bold tabular-nums leading-tight ${
              isCurrent
                ? 'bg-[#D94E18] text-white'
                : 'bg-black/70 text-white/85'
            }`}
          >
            {String(index + 1).padStart(2, '0')}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="font-sans text-[13px] font-bold uppercase text-white truncate">
            <WorshipTitleText title={item.title} />
          </div>
          <div className="font-sans text-[11px] text-white/65 truncate flex items-center gap-1.5 mt-0.5">
            <span className="truncate">{item.singer}</span>
            <span className="font-condensed text-[10px] uppercase tracking-wider font-semibold text-white/80 shrink-0">
              ·{' '}
              {formatRhythmBadgeLabel({
                start: item.rhythmStart,
                end: item.rhythmEnd,
              })}
            </span>
            {isCurrent && (
              <span className="font-condensed text-[10px] uppercase tracking-wider font-bold text-[#FF8A5B] shrink-0">
                · Tocando agora
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onRemove}
          disabled={isCurrent || totalCount <= 1}
          aria-label={`Remover ${item.title} da fila`}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-white/65 hover:bg-red-500/20 hover:text-red-400 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>

        <div
          role="button"
          tabIndex={0}
          aria-label={`Segure e arraste para reordenar ${item.title}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            dragControls.start(e);
          }}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 touch-none cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="w-4 h-4" />
        </div>
      </div>
    </Reorder.Item>
  );
}

interface WorshipPlayerShellProps {
  session?: WorshipSession;
  previewMode?: boolean;
  forcedTheme?: PlayerThemeMode;
  onPreviewThemeChange?: (mode: PlayerThemeMode) => void;
}

export default function WorshipPlayerShell({
  session = WORSHIP_SESSION,
  previewMode = false,
  forcedTheme,
  onPreviewThemeChange,
}: WorshipPlayerShellProps) {
  const router = useRouter();
  const globalPlayer = useGlobalPlayer();
  const { currentTime: globalCurrentTime, duration: globalDuration } =
    useGlobalPlayerTime();

  // Preview-mode local audio & state (used strictly inside /criar studio preview)
  const previewAudioRef = useRef<HTMLAudioElement>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(session.defaultDurationSec);
  const [previewVolume, setPreviewVolume] = useState(0.9);
  const [previewLooping, setPreviewLooping] = useState(false);
  const [previewToast, setPreviewToast] = useState<string | null>(null);

  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const controlsSentinelRef = useRef<HTMLDivElement>(null);
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const heroSwipeRef = useRef<HTMLElement>(null);
  const touchGestureRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    axis: 'none' | 'vertical' | 'horizontal';
    lastDx: number;
    lastDy: number;
    canDismissDown: boolean;
  } | null>(null);

  const [draggingQueue, setDraggingQueue] = useState<CatalogNavItem[] | null>(null);
  const draggingQueueRef = useRef<CatalogNavItem[] | null>(null);

  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricsTrackIdx, setLyricsTrackIdx] = useState(0);

  const progressBarRef = useRef<HTMLDivElement>(null);
  const volumeBarRef = useRef<HTMLDivElement>(null);
  const [isDraggingProgress, setIsDraggingProgress] = useState(false);
  const [dragProgressRatio, setDragProgressRatio] = useState<number | null>(null);
  const [isDraggingVolume, setIsDraggingVolume] = useState(false);

  const [manualPresentation, setManualPresentation] = useState<boolean | null>(null);
  const [presentationDelayElapsed, setPresentationDelayElapsed] = useState(false);

  useEffect(() => {
    if (!previewMode) {
      globalPlayer.primeSessionCache([session]);
    }
  }, [globalPlayer, previewMode, session]);

  // Sync live route session into the global persistent audio engine
  useEffect(() => {
    if (previewMode) return;
    let startSec: number | undefined;
    let autoplay = false;
    let freshQueue = false;

    try {
      const url = new URL(window.location.href);
      const tParam = url.searchParams.get('t');
      if (tParam !== null) {
        const parsed = Number(tParam);
        if (Number.isFinite(parsed) && parsed >= 0) {
          startSec = parsed;
        }
      }
      if (url.searchParams.get('autoplay') === '1') {
        autoplay = true;
      }
      if (url.searchParams.get('queue') === 'fresh') {
        freshQueue = true;
        url.searchParams.delete('queue');
        window.history.replaceState(
          window.history.state,
          '',
          `${url.pathname}${url.search}${url.hash}`
        );
      }
    } catch {
      // Ignore URL errors
    }

    globalPlayer.syncRouteSession(session, {
      startSec,
      autoplay,
      freshQueue,
    });
    window.dispatchEvent(new Event('rec-player-ready'));
    // Intentionally depend on session.slug so route transitions sync cleanly once per slug
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode, session.slug]);

  // Track scroll position so mini-player docks neatly at bottom when scrolled down (Screenshot 3)
  useEffect(() => {
    if (previewMode) return;
    const onScroll = () => {
      const sentinel = controlsSentinelRef.current;
      if (sentinel) {
        const rect = sentinel.getBoundingClientRect();
        globalPlayer.setPlayerScrolledDown(rect.bottom < 72);
      } else {
        globalPlayer.setPlayerScrolledDown(window.scrollY > 380);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      globalPlayer.setPlayerScrolledDown(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode, session.slug]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [moreMenuOpen]);

  const defaultMode: PlayerThemeMode = session.defaultTheme || 'light';

  const getThemeSnapshot = useCallback((): PlayerThemeMode => {
    if (forcedTheme) return forcedTheme;
    try {
      const saved =
        localStorage.getItem(GLOBAL_THEME_STORAGE_KEY) ||
        localStorage.getItem('rec-music-home-theme-v2');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage errors
    }
    return defaultMode;
  }, [defaultMode, forcedTheme]);

  const themeMode = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => forcedTheme || defaultMode
  );
  const isDark = themeMode === 'dark';

  const todayMidnightTs = useSyncExternalStore(
    emptySubscribe,
    () => {
      const d = new Date();
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    },
    () => null
  );

  const computedRelativeDate = useMemo(() => {
    if (todayMidnightTs === null) {
      return session.recordedRelative;
    }
    const auto = computeRelativeDateLabel(
      session.recordedIsoDate || session.recordedDate,
      session.slug,
      todayMidnightTs
    );
    return auto || session.recordedRelative;
  }, [
    session.recordedDate,
    session.recordedIsoDate,
    session.recordedRelative,
    session.slug,
    todayMidnightTs,
  ]);

  const isDesktopOrTablet = useSyncExternalStore(
    subscribeDesktopTablet,
    () =>
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(min-width: 768px)').matches
        : false,
    () => false
  );

  const urlWantsPresentation = useSyncExternalStore(
    emptySubscribe,
    () => {
      try {
        return new URLSearchParams(window.location.search).get('presentation') === '1';
      } catch {
        return false;
      }
    },
    () => false
  );

  const presentationOpen =
    !previewMode &&
    isDesktopOrTablet &&
    (manualPresentation !== null ? manualPresentation : urlWantsPresentation);

  const canMountPresentation =
    presentationOpen &&
    (manualPresentation === true ||
      globalPlayer.audioStreamingReady ||
      presentationDelayElapsed);

  useEffect(() => {
    if (!presentationOpen || canMountPresentation) return;
    const fallbackTimer = setTimeout(() => {
      setPresentationDelayElapsed(true);
    }, 1400);
    return () => clearTimeout(fallbackTimer);
  }, [canMountPresentation, presentationOpen]);

  const openPresentation = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return;
    setManualPresentation(true);
  }, []);

  const closePresentation = useCallback(() => {
    setManualPresentation(false);
    writePresentationFullscreenPref(false);
    void exitAppFullscreen();
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.has('presentation')) {
        url.searchParams.delete('presentation');
        changed = true;
      }
      if (url.searchParams.has('fullscreen')) {
        url.searchParams.delete('fullscreen');
        changed = true;
      }
      if (changed) {
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    if (!presentationOpen) return;
    if (readPresentationFullscreenPref() && !getFullscreenElement()) {
      void requestAppFullscreen();
    }
  }, [presentationOpen, session.slug]);

  useEffect(() => {
    if (!previewToast) return;
    const t = setTimeout(() => setPreviewToast(null), 2400);
    return () => clearTimeout(t);
  }, [previewToast]);

  const showToast = useCallback(
    (msg: string) => {
      if (previewMode) {
        setPreviewToast(msg);
      } else {
        globalPlayer.showToast(msg);
      }
    },
    [globalPlayer, previewMode]
  );

  // Unified playback values (live global vs isolated preview)
  const isThisSessionActive =
    !previewMode && globalPlayer.activeSession?.slug === session.slug;

  const isPlaying = previewMode
    ? previewPlaying
    : isThisSessionActive
      ? globalPlayer.isPlaying
      : false;

  const currentTime = previewMode
    ? previewTime
    : isThisSessionActive
      ? globalCurrentTime
      : 0;

  const duration = previewMode
    ? previewDuration
    : isThisSessionActive && globalDuration > 0
      ? globalDuration
      : session.defaultDurationSec;

  const volume = previewMode ? previewVolume : globalPlayer.volume;
  const isLooping = previewMode ? previewLooping : globalPlayer.isLooping;
  const isFavorite = previewMode ? false : globalPlayer.isFavorite;

  const currentTrackIndex = useMemo(() => {
    if (session.tracks.length === 0) return 0;
    const idx = session.tracks.findIndex(
      (track, index) =>
        currentTime >= track.startSec &&
        (index === session.tracks.length - 1 ||
          currentTime < session.tracks[index + 1].startSec)
    );
    return idx >= 0 ? idx : 0;
  }, [currentTime, session.tracks]);

  const currentTrack: MedleyTrack = useMemo(
    () =>
      session.tracks[currentTrackIndex] || {
        id: 'fallback',
        number: '01',
        title: session.titleParts[0] || 'Louvor',
        artist: session.ministry.name,
        startSec: 0,
        endSec: session.defaultDurationSec,
        timeRangeLabel: `00:00 - ${formatTime(session.defaultDurationSec)}`,
        lyrics: [],
      },
    [
      currentTrackIndex,
      session.defaultDurationSec,
      session.ministry.name,
      session.titleParts,
      session.tracks,
    ]
  );

  // Unified Handlers
  const handleTogglePlay = useCallback(() => {
    if (previewMode) {
      const audio = previewAudioRef.current;
      if (!audio) return;
      if (audio.paused) {
        if (!session.audioSrc) {
          showToast('Nenhum arquivo de áudio configurado');
          return;
        }
        audio.volume = previewVolume;
        audio.loop = previewLooping;
        audio.play().then(() => setPreviewPlaying(true)).catch(() => setPreviewPlaying(false));
      } else {
        audio.pause();
        setPreviewPlaying(false);
      }
      return;
    }

    if (!isThisSessionActive) {
      globalPlayer.playSession(session, { autoplay: true });
    } else {
      globalPlayer.togglePlay('player');
    }
  }, [
    globalPlayer,
    isThisSessionActive,
    previewLooping,
    previewMode,
    previewVolume,
    session,
    showToast,
  ]);

  const handleSeek = useCallback(
    (timeSec: number) => {
      if (previewMode) {
        const audio = previewAudioRef.current;
        if (!audio) return;
        const clamped = Math.max(0, Math.min(duration || session.defaultDurationSec, timeSec));
        audio.currentTime = clamped;
        setPreviewTime(clamped);
        return;
      }
      if (!isThisSessionActive) {
        globalPlayer.playSession(session, { startSec: timeSec, autoplay: true });
      } else {
        globalPlayer.seek(timeSec);
      }
    },
    [duration, globalPlayer, isThisSessionActive, previewMode, session]
  );

  const handleSelectTrack = useCallback(
    (track: MedleyTrack) => {
      if (previewMode) {
        const audio = previewAudioRef.current;
        if (!audio) return;
        audio.currentTime = track.startSec;
        setPreviewTime(track.startSec);
        if (audio.paused) {
          audio.play().then(() => setPreviewPlaying(true)).catch(() => {});
        }
        return;
      }
      if (!isThisSessionActive) {
        globalPlayer.playSession(session, { startSec: track.startSec, autoplay: true });
      } else {
        globalPlayer.selectTrack(track);
      }
    },
    [globalPlayer, isThisSessionActive, previewMode, session]
  );

  const handlePrevTrack = useCallback(() => {
    if (previewMode) {
      if (session.tracks.length <= 1) {
        handleSeek(Math.max(0, previewTime - 15));
      } else if (currentTime - currentTrack.startSec > 4 || currentTrackIndex === 0) {
        handleSeek(currentTrack.startSec);
      } else {
        handleSelectTrack(session.tracks[currentTrackIndex - 1]);
      }
      return;
    }
    globalPlayer.prevTrack();
  }, [
    currentTime,
    currentTrack.startSec,
    currentTrackIndex,
    globalPlayer,
    handleSeek,
    handleSelectTrack,
    previewMode,
    previewTime,
    session.tracks,
  ]);

  const handleNextTrack = useCallback(() => {
    if (previewMode) {
      if (session.tracks.length <= 1) {
        handleSeek(Math.min(duration, previewTime + 15));
      } else {
        const nextIdx = (currentTrackIndex + 1) % session.tracks.length;
        handleSelectTrack(session.tracks[nextIdx]);
      }
      return;
    }
    globalPlayer.nextTrack();
  }, [
    currentTrackIndex,
    duration,
    globalPlayer,
    handleSeek,
    handleSelectTrack,
    previewMode,
    previewTime,
    session.tracks,
  ]);

  const handleNavigateWorship = useCallback(
    (direction: -1 | 1) => {
      if (previewMode) {
        showToast('Navegação entre louvores ativa na página publicada');
        return;
      }
      globalPlayer.navigateWorship(direction, {
        navigateToPage: true,
        keepPresentation: presentationOpen,
      });
    },
    [globalPlayer, presentationOpen, previewMode, showToast]
  );

  const handleTitleSkip = useCallback(() => {
    if (previewMode) {
      handleNextTrack();
      return;
    }
    if (!isThisSessionActive) {
      globalPlayer.playSession(session, { autoplay: true });
      return;
    }
    globalPlayer.skipByTitle();
  }, [globalPlayer, handleNextTrack, isThisSessionActive, previewMode, session]);

  const handleVolumeChange = useCallback(
    (val: number) => {
      const clamped = Math.max(0.02, Math.min(1, val));
      if (previewMode) {
        setPreviewVolume(clamped);
        if (previewAudioRef.current) {
          previewAudioRef.current.volume = clamped;
        }
        return;
      }
      globalPlayer.setVolume(clamped);
    },
    [globalPlayer, previewMode]
  );

  const handleToggleLoop = useCallback(() => {
    if (previewMode) {
      setPreviewLooping((prev) => {
        const next = !prev;
        if (previewAudioRef.current) previewAudioRef.current.loop = next;
        showToast(next ? 'Repetição ativada' : 'Repetição desativada');
        return next;
      });
      return;
    }
    globalPlayer.toggleLoop();
  }, [globalPlayer, previewMode, showToast]);

  const handleToggleTheme = useCallback(() => {
    const next: PlayerThemeMode = isDark ? 'light' : 'dark';
    if (previewMode && onPreviewThemeChange) {
      onPreviewThemeChange(next);
      return;
    }
    try {
      localStorage.setItem(GLOBAL_THEME_STORAGE_KEY, next);
      window.dispatchEvent(new Event(GLOBAL_THEME_CHANGE_EVENT));
    } catch {
      // Ignore
    }
  }, [isDark, onPreviewThemeChange, previewMode]);

  const handleToggleFavorite = useCallback(async () => {
    if (previewMode) {
      showToast('Favoritos salvos automaticamente na página publicada');
      return;
    }
    await globalPlayer.toggleFavorite(session);
  }, [globalPlayer, previewMode, session, showToast]);

  const handleShare = useCallback(async () => {
    const sec = Math.floor(currentTime);
    const url = new URL(window.location.href);
    url.searchParams.set('t', String(sec));
    const shareUrl = url.toString();

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${currentTrack.title} • ${formatBrandName(session.headerBrand)}`,
          text: `Ouça "${currentTrack.title}" (${formatTime(sec)})`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(`Link copiado em ${formatTime(sec)}`);
    } catch {
      showToast(`Tempo atual: ${formatTime(sec)}`);
    }
  }, [currentTime, currentTrack.title, session.headerBrand, showToast]);

  // Spacebar play/pause when no modal/input is open
  useEffect(() => {
    if (previewMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space' && activeModal === 'none' && !lyricsOpen) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'Escape' && activeModal !== 'none') {
        setActiveModal('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, handleTogglePlay, lyricsOpen, previewMode]);

  // Progress Bar Pointer Handlers
  const safeDuration = Math.max(1, duration || session.defaultDurationSec || 1);
  const liveRatio = Math.max(0, Math.min(1, currentTime / safeDuration));
  const displayRatio = dragProgressRatio !== null ? dragProgressRatio : liveRatio;
  const displayTime =
    dragProgressRatio !== null ? dragProgressRatio * safeDuration : currentTime;

  const computeProgressRatio = (clientX: number) => {
    const el = progressBarRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const computeVolumeRatio = (clientX: number) => {
    const el = volumeBarRef.current;
    if (!el) return volume;
    const rect = el.getBoundingClientRect();
    return Math.max(0.02, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const coverUrl = session.ministry?.imageUrl || session.styleCategory?.imageUrl || '';
  const styleCoverUrl = session.styleCategory?.imageUrl || coverUrl;
  const videoThumbUrl = session.videoBroadcast?.thumbnailUrl || coverUrl;
  const showVideo = session.videoBroadcast?.enabled !== false;

  const openLyricsForTrack = (trackIdx: number) => {
    setLyricsTrackIdx(trackIdx);
    setLyricsOpen(true);
  };

  const orderedQueueItems = globalPlayer.orderedQueueItems;
  const displayedQueueItems = draggingQueue ?? orderedQueueItems;
  const singerHref = `/cantor/${getMinistrySlug(session.ministry?.name)}`;

  const handleCloseModal = useCallback(() => {
    setDraggingQueue(null);
    draggingQueueRef.current = null;
    setActiveModal('none');
  }, []);

  const handleOpenMinistryPage = useCallback(() => {
    if (previewMode) {
      setActiveModal('ministry');
    } else {
      router.push(singerHref);
    }
  }, [previewMode, router, singerHref]);

  const handleTouchStartGesture = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (
        previewMode ||
        activeModal !== 'none' ||
        lyricsOpen ||
        presentationOpen ||
        moreMenuOpen ||
        e.touches.length !== 1
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="slider"], input, textarea, [data-no-gesture]')) {
        return;
      }
      const touch = e.touches[0];
      touchGestureRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        axis: 'none',
        lastDx: 0,
        lastDy: 0,
        canDismissDown: typeof window !== 'undefined' && window.scrollY <= 4,
      };
    },
    [activeModal, lyricsOpen, moreMenuOpen, presentationOpen, previewMode]
  );

  const handleTouchMoveGesture = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const g = touchGestureRef.current;
    if (!g || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - g.startX;
    const dy = touch.clientY - g.startY;
    g.lastDx = dx;
    g.lastDy = dy;

    if (g.axis === 'none') {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        g.axis = 'horizontal';
      } else if (dy > 0 && g.canDismissDown) {
        g.axis = 'vertical';
      } else {
        touchGestureRef.current = null;
        return;
      }
    }

    if (g.axis === 'vertical' && dy > 0 && pageContainerRef.current) {
      const clampedY = Math.min(280, dy * 0.78);
      const scale = Math.max(0.94, 1 - clampedY / 3600);
      pageContainerRef.current.style.transition = 'none';
      pageContainerRef.current.style.transform = `translate3d(0, ${clampedY}px, 0) scale(${scale})`;
    } else if (g.axis === 'horizontal' && heroSwipeRef.current) {
      const clampedX = Math.max(-72, Math.min(72, dx * 0.28));
      heroSwipeRef.current.style.transition = 'none';
      heroSwipeRef.current.style.transform = `translate3d(${clampedX}px, 0, 0)`;
    }
  }, []);

  const handleTouchEndGesture = useCallback(() => {
    const g = touchGestureRef.current;
    touchGestureRef.current = null;
    if (!g) return;

    const elapsed = Math.max(1, Date.now() - g.startTime);

    if (g.axis === 'vertical' && pageContainerRef.current) {
      const el = pageContainerRef.current;
      const velocityY = g.lastDy / elapsed;
      if (g.lastDy > 110 || (g.lastDy > 56 && velocityY > 0.55)) {
        el.style.transition =
          'transform 200ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease-out';
        el.style.transform = 'translate3d(0, 88vh, 0) scale(0.95)';
        el.style.opacity = '0';
        setTimeout(() => {
          router.push('/');
        }, 160);
      } else {
        el.style.transition = 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)';
        el.style.transform = 'translate3d(0, 0, 0) scale(1)';
      }
      return;
    }

    if (g.axis === 'horizontal' && heroSwipeRef.current) {
      const heroEl = heroSwipeRef.current;
      heroEl.style.transition = 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)';
      heroEl.style.transform = 'translate3d(0, 0, 0)';
      const velocityX = Math.abs(g.lastDx) / elapsed;
      if (Math.abs(g.lastDx) > 64 || (Math.abs(g.lastDx) > 36 && velocityX > 0.45)) {
        handleNavigateWorship(g.lastDx < 0 ? 1 : -1);
      }
    }
  }, [handleNavigateWorship, router]);

  const titlePartsDisplay =
    session.titleParts.length > 0 ? session.titleParts : [currentTrack.title];
  const activeTitleIdx = Math.max(
    0,
    Math.min(titlePartsDisplay.length - 1, currentTrackIndex)
  );

  return (
    <div
      ref={pageContainerRef}
      onTouchStart={handleTouchStartGesture}
      onTouchMove={handleTouchMoveGesture}
      onTouchEnd={handleTouchEndGesture}
      onTouchCancel={handleTouchEndGesture}
      className={`${
        previewMode ? 'min-h-full relative' : 'min-h-screen relative'
      } flex flex-col bg-[#1F262A] text-white overflow-x-hidden will-change-transform`}
    >
      {/* Isolated preview audio element (only in /criar studio preview) */}
      {previewMode && (
        <audio
          ref={previewAudioRef}
          src={session.audioSrc || undefined}
          preload="metadata"
          playsInline
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setPreviewDuration(d);
          }}
          onTimeUpdate={(e) => setPreviewTime(e.currentTarget.currentTime)}
          onPlay={() => setPreviewPlaying(true)}
          onPause={() => setPreviewPlaying(false)}
          onEnded={() => setPreviewPlaying(false)}
        />
      )}

      {/* FUNDO ADAPTADO À CAPA PRINCIPAL DO CANTOR */}
      <div
        className={`${
          previewMode ? 'absolute' : 'fixed'
        } inset-0 pointer-events-none overflow-hidden z-0`}
        aria-hidden="true"
      >
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center scale-125 blur-[42px] saturate-[1.35] brightness-[0.44] transform-gpu"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#2B201B] via-[#1E252A] to-[#121517]" />
        )}
        <div className="absolute inset-0 bg-[#1B2226]/45" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/30 to-black/75" />
      </div>

      {/* CONTEÚDO PRINCIPAL */}
      <div
        className={`relative z-10 w-full ${
          previewMode
            ? 'max-w-md mx-auto px-5 pt-4 pb-10'
            : 'max-w-[440px] lg:max-w-5xl mx-auto px-5 sm:px-6 pt-safe pt-2.5 pb-28'
        } flex flex-col gap-4 sm:gap-5`}
      >
        {/* TOPO: [Início] + Barra Central Apple + [TV Desktop] */}
        <header className="relative flex items-center justify-between h-11">
          <button
            type="button"
            onClick={() => {
              if (previewMode) {
                setActiveModal('session');
              } else {
                router.push('/');
              }
            }}
            className="h-9 px-3.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white text-[13px] font-medium inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <Home className="w-3.5 h-3.5 fill-white" />
            <span>Início</span>
          </button>

          {/* Grabber handle centralizado estilo sheet Apple */}
          <div
            aria-hidden="true"
            className="w-10 h-1 rounded-full bg-white/35 absolute left-1/2 -translate-x-1/2"
          />

          <div className="flex items-center gap-1.5 shrink-0">
            {!previewMode && (
              <button
                type="button"
                onClick={openPresentation}
                aria-label="Modo Apresentação (TV)"
                title="Modo Apresentação (TV)"
                className="hidden md:flex w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 items-center justify-center text-white active:scale-95 transition-all cursor-pointer"
              >
                <Tv className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* GRID RESPONSIVO: Mobile 1 coluna (exatamente como as imagens) | Desktop 2 colunas */}
        <div
          className={`grid grid-cols-1 ${
            previewMode ? '' : 'lg:grid-cols-12 lg:gap-10'
          } gap-8 items-start`}
        >
          {/* COLUNA PRINCIPAL DO PLAYER (CAPA + TÍTULO + CONTROLES) */}
          <section
            ref={heroSwipeRef}
            className={`${
              previewMode ? '' : 'lg:col-span-5 lg:sticky lg:top-8'
            } flex flex-col gap-4 will-change-transform`}
          >
            {/* CAPA PRINCIPAL QUADRADA (~15% MENOR PARA CABER MAIS NO PLAYER) */}
            <div className="w-full flex justify-center">
              <motion.div
                animate={{ scale: isPlaying ? 1 : 0.97 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="relative aspect-square w-full max-w-[298px] sm:max-w-[308px] lg:max-w-[340px] rounded-[22px] overflow-hidden bg-[#181B1E] shadow-[0_26px_65px_-14px_rgba(0,0,0,0.65)] ring-1 ring-white/10"
              >
                {coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={coverUrl}
                    alt={session.ministry.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#2B201B] to-[#16181A]">
                    <Disc3 className="w-16 h-16 text-[#D94E18]" />
                  </div>
                )}
              </motion.div>
            </div>

            {/* TÍTULO COMPLETO DO LOUVOR COM SOMA LARANJA + DESTAQUE DA FAIXA ATUAL + CANTOR */}
            <div className="flex items-start justify-between gap-3 pt-0.5">
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={handleTitleSkip}
                  title="Toque para pular música"
                  className="text-left group cursor-pointer active:opacity-75 transition-opacity max-w-full"
                >
                  <h1 className="font-sans text-[19px] sm:text-[21px] font-bold tracking-tight uppercase leading-[1.42]">
                    {titlePartsDisplay.map((part, idx) => {
                      const isCurrentPart = idx === activeTitleIdx;
                      return (
                        <span key={`${idx}-${part}`}>
                          {idx > 0 && <span className="text-[#E85D24]"> + </span>}
                          <span
                            className={
                              isCurrentPart
                                ? 'text-white underline decoration-[#D94E18] decoration-[2.5px] underline-offset-[7px] [box-decoration-break:clone]'
                                : 'text-white/55'
                            }
                          >
                            {part}
                          </span>
                        </span>
                      );
                    })}
                  </h1>
                </button>

                <button
                  type="button"
                  onClick={handleOpenMinistryPage}
                  className="mt-2 flex items-center gap-1 text-[15px] font-medium text-white/75 hover:text-white transition-colors cursor-pointer max-w-full"
                >
                  <span className="truncate">{session.ministry.name}</span>
                  <ChevronRight className="w-4 h-4 text-white/60 shrink-0" />
                </button>
              </div>

              {/* Botões circulares direita: ★ (Favorito) e ••• (Opções) */}
              <div className="flex items-center gap-2 shrink-0 pt-0.5" ref={moreMenuRef}>
                <button
                  type="button"
                  onClick={() => void handleToggleFavorite()}
                  aria-label={isFavorite ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                  aria-pressed={isFavorite}
                  className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center active:scale-90 transition-all cursor-pointer ${
                    isFavorite
                      ? 'bg-[#D94E18]/30 border-[#E85D24]/60 text-[#FF8A5B]'
                      : 'bg-white/15 hover:bg-white/25 border-white/15 text-white'
                  }`}
                >
                  <Star
                    className={`w-[18px] h-[18px] ${
                      isFavorite ? 'fill-[#FF8A5B] text-[#FF8A5B]' : ''
                    }`}
                    strokeWidth={2}
                  />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    aria-label="Mais opções"
                    aria-expanded={moreMenuOpen}
                    className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer"
                  >
                    <MoreHorizontal className="w-[18px] h-[18px]" strokeWidth={2.2} />
                  </button>

                  <AnimatePresence>
                    {moreMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute right-0 top-12 w-64 rounded-2xl bg-[#1F2326]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 z-50 text-white"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            handleToggleLoop();
                            setMoreMenuOpen(false);
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between text-left text-[13px] font-medium hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <Repeat className="w-4 h-4 text-[#FF8A5B]" />
                            Repetir medley
                          </span>
                          <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-[#FF8A5B]">
                            {isLooping ? 'Ativo' : 'Off'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            void handleShare();
                            setMoreMenuOpen(false);
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-left text-[13px] font-medium hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Link2 className="w-4 h-4 text-[#FF8A5B]" />
                          Copiar link com minutagem
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            setActiveModal('session');
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-left text-[13px] font-medium hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Info className="w-4 h-4 text-[#FF8A5B]" />
                          Ficha da gravação
                        </button>

                        {showVideo && (
                          <button
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false);
                              if (!previewMode) {
                                globalPlayer.pausePlayback();
                              } else if (previewAudioRef.current) {
                                previewAudioRef.current.pause();
                              }
                              setActiveModal('video');
                            }}
                            className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-left text-[13px] font-medium hover:bg-white/10 transition-colors cursor-pointer"
                          >
                            <Video className="w-4 h-4 text-[#FF8A5B]" />
                            Abrir culto em vídeo
                          </button>
                        )}

                        {!previewMode && (
                          <button
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false);
                              openPresentation();
                            }}
                            className="hidden md:flex w-full min-h-[42px] px-3 rounded-xl items-center gap-2.5 text-left text-[13px] font-medium hover:bg-white/10 transition-colors cursor-pointer"
                          >
                            <Tv className="w-4 h-4 text-[#FF8A5B]" />
                            Modo Apresentação (TV)
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            handleToggleTheme();
                            setMoreMenuOpen(false);
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between text-left text-[13px] font-medium hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            {isDark ? (
                              <Sun className="w-4 h-4 text-[#FF8A5B]" />
                            ) : (
                              <Moon className="w-4 h-4 text-[#FF8A5B]" />
                            )}
                            Tema da Home
                          </span>
                          <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-white/70">
                            {isDark ? 'Escuro' : 'Claro'}
                          </span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* BARRA DE PROGRESSO APPLE MUSIC + TIMESTAMPS */}
            <div className="flex flex-col gap-2 pt-1">
              <div
                ref={progressBarRef}
                role="slider"
                tabIndex={0}
                aria-label="Progresso da faixa"
                aria-valuemin={0}
                aria-valuemax={Math.floor(safeDuration)}
                aria-valuenow={Math.floor(displayTime)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    handleSeek(Math.min(duration, currentTime + 5));
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    handleSeek(Math.max(0, currentTime - 5));
                  }
                }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setIsDraggingProgress(true);
                  setDragProgressRatio(computeProgressRatio(e.clientX));
                }}
                onPointerMove={(e) => {
                  if (!isDraggingProgress) return;
                  setDragProgressRatio(computeProgressRatio(e.clientX));
                }}
                onPointerUp={(e) => {
                  if (!isDraggingProgress) return;
                  const finalRatio = computeProgressRatio(e.clientX);
                  setIsDraggingProgress(false);
                  setDragProgressRatio(null);
                  handleSeek(finalRatio * safeDuration);
                }}
                onPointerCancel={() => {
                  setIsDraggingProgress(false);
                  setDragProgressRatio(null);
                }}
                className="relative py-2 cursor-pointer select-none touch-none group"
              >
                <div
                  className={`w-full rounded-full bg-white/25 overflow-hidden transition-all ${
                    isDraggingProgress ? 'h-[9px]' : 'h-[7px]'
                  }`}
                >
                  <div
                    className="h-full rounded-full bg-white/95"
                    style={{ width: `${Math.round(displayRatio * 1000) / 10}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[12px] font-sans font-medium text-white/60 tabular-nums -mt-1">
                <span>{formatTime(displayTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* 5 CONTROLES CENTRAIS DE TRANSPORTE (|< << ▶ >> >|) */}
            <div
              ref={controlsSentinelRef}
              className="flex items-center justify-between max-w-[330px] mx-auto w-full py-1"
            >
              <button
                type="button"
                onClick={() => handleNavigateWorship(-1)}
                aria-label="Louvor anterior"
                title="Louvor anterior"
                className="w-11 h-11 rounded-full flex items-center justify-center text-white/90 hover:text-white active:scale-90 transition-all cursor-pointer"
              >
                <SkipBack className="w-[22px] h-[22px] fill-current" />
              </button>

              <button
                type="button"
                onClick={handlePrevTrack}
                aria-label={
                  session.tracks.length > 1
                    ? 'Música anterior do medley'
                    : 'Voltar 15 segundos'
                }
                className="w-12 h-12 rounded-full flex items-center justify-center text-white/95 hover:text-white active:scale-90 transition-all cursor-pointer"
              >
                <Rewind className="w-[26px] h-[26px] fill-current" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pausar música' : 'Reproduzir música'}
                className="w-16 h-16 rounded-full flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-10 h-10 fill-white" />
                ) : (
                  <Play className="w-10 h-10 fill-white ml-1" />
                )}
              </button>

              <button
                type="button"
                onClick={handleNextTrack}
                aria-label={
                  session.tracks.length > 1
                    ? 'Próxima música do medley'
                    : 'Avançar 15 segundos'
                }
                className="w-12 h-12 rounded-full flex items-center justify-center text-white/95 hover:text-white active:scale-90 transition-all cursor-pointer"
              >
                <FastForward className="w-[26px] h-[26px] fill-current" />
              </button>

              <button
                type="button"
                onClick={() => handleNavigateWorship(1)}
                aria-label="Próximo louvor"
                title="Próximo louvor"
                className="w-11 h-11 rounded-full flex items-center justify-center text-white/90 hover:text-white active:scale-90 transition-all cursor-pointer"
              >
                <SkipForward className="w-[22px] h-[22px] fill-current" />
              </button>
            </div>

            {/* BARRA DE VOLUME */}
            <div className="flex items-center gap-3 px-1">
              <Volume1 className="w-4 h-4 text-white/55 shrink-0" />
              <div
                ref={volumeBarRef}
                role="slider"
                tabIndex={0}
                aria-label="Volume"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(volume * 100)}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setIsDraggingVolume(true);
                  handleVolumeChange(computeVolumeRatio(e.clientX));
                }}
                onPointerMove={(e) => {
                  if (!isDraggingVolume) return;
                  handleVolumeChange(computeVolumeRatio(e.clientX));
                }}
                onPointerUp={() => setIsDraggingVolume(false)}
                onPointerCancel={() => setIsDraggingVolume(false)}
                className="flex-1 py-2.5 cursor-pointer select-none touch-none"
              >
                <div className="w-full h-[6px] rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white/75"
                    style={{ width: `${Math.round(volume * 100)}%` }}
                  />
                </div>
              </div>
              <Volume2 className="w-4 h-4 text-white/55 shrink-0" />
            </div>

            {/* AÇÕES INFERIORES: LETRAS (") & FILA (≡) — SEM BOTÃO DE DOWNLOAD */}
            <div className="flex items-center justify-around max-w-[240px] mx-auto w-full pt-1">
              <button
                type="button"
                onClick={() => openLyricsForTrack(currentTrackIndex)}
                aria-label="Abrir letras do louvor"
                title="Ver letra"
                className="w-12 h-11 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 active:scale-90 transition-all cursor-pointer"
              >
                <Quote className="w-5 h-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('queue')}
                aria-label="Ver fila de reprodução"
                title="Fila de reprodução"
                className="w-12 h-11 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 active:scale-90 transition-all cursor-pointer"
              >
                <ListMusic className="w-[22px] h-[22px]" strokeWidth={2} />
              </button>
            </div>
          </section>

          {/* COLUNA INFERIOR / DIREITA: MÚSICA DO LOUVOR + CARDS QUADRADOS + CULTO EM VÍDEO */}
          <section
            className={`${
              previewMode ? '' : 'lg:col-span-7'
            } flex flex-col gap-7 pt-2 lg:pt-0`}
          >
            {/* MÚSICA DO LOUVOR */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[22px] sm:text-[24px] tracking-wide uppercase text-white">
                  {session.tracks.length === 1 ? 'MÚSICA DO LOUVOR' : 'MÚSICAS DO LOUVOR'}
                </h2>
                <span className="px-3 py-1 rounded-full bg-white/[0.08] border border-white/10 font-condensed text-[11px] font-bold uppercase tracking-wider text-[#E85D24] tabular-nums">
                  {session.tracks.length}{' '}
                  {session.tracks.length === 1 ? 'MÚSICA' : 'MÚSICAS'}
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                {session.tracks.map((track, idx) => {
                  const isActiveTrack = track.id === currentTrack.id;
                  return (
                    <div
                      key={track.id}
                      onClick={() => handleSelectTrack(track)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectTrack(track);
                        }
                      }}
                      className={`rounded-2xl backdrop-blur-md border px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isActiveTrack
                          ? 'bg-white/[0.14] border-white/20'
                          : 'bg-white/[0.08] hover:bg-white/[0.12] border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <AudioLines
                          className={`w-5 h-5 shrink-0 ${
                            isActiveTrack
                              ? `text-[#E85D24] ${isPlaying ? 'animate-pulse' : ''}`
                              : 'text-white/55'
                          }`}
                          strokeWidth={2.2}
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="font-sans text-[15px] font-semibold text-white truncate">
                            {track.title}
                          </h3>
                          <p className="font-sans text-[12px] text-[#E85D24] truncate tabular-nums mt-0.5">
                            {track.timeRangeLabel} • {track.artist}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openLyricsForTrack(idx);
                        }}
                        aria-label={`Ver letra de ${track.title}`}
                        title="Abrir letra"
                        className="w-10 h-10 rounded-full bg-[#A84D28] hover:bg-[#D94E18] text-white flex items-center justify-center shrink-0 shadow-sm active:scale-90 transition-all cursor-pointer"
                      >
                        <MessageSquareQuote className="w-[18px] h-[18px]" strokeWidth={2} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2 QUADRADOS: MINISTRAÇÃO & ESTILO & RAIZ */}
            <div className="grid grid-cols-2 gap-3.5">
              {/* Card 1: Ministração -> abre página automática do cantor */}
              <button
                type="button"
                onClick={handleOpenMinistryPage}
                className="aspect-square relative rounded-2xl overflow-hidden bg-[#181B1E] border border-white/10 shadow-lg flex flex-col justify-end text-left group cursor-pointer"
              >
                {coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={coverUrl}
                    alt={session.ministry.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#390c00] to-[#1A1817] flex items-center justify-center">
                    <Music2 className="w-10 h-10 text-white/30" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                <div className="relative z-10 p-3.5 flex flex-col">
                  <span className="font-condensed text-[11px] tracking-widest uppercase text-[#E85D24] font-bold">
                    {session.ministry.kicker}
                  </span>
                  <h4 className="font-sans text-[15px] sm:text-[16px] font-bold text-white leading-tight mt-0.5 truncate">
                    {session.ministry.name}
                  </h4>
                  <span className="font-sans text-[12px] text-white/75 mt-0.5 truncate">
                    {session.ministry.role || 'REC Music'}
                  </span>
                </div>
              </button>

              {/* Card 2: Estilo & Raiz */}
              <button
                type="button"
                onClick={() => setActiveModal('style')}
                className="aspect-square relative rounded-2xl overflow-hidden bg-[#181B1E] border border-white/10 shadow-lg flex flex-col justify-end text-left group cursor-pointer"
              >
                {styleCoverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={styleCoverUrl}
                    alt={session.styleCategory.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#1A1817] to-[#C2410C]/60 flex items-center justify-center">
                    <Sparkles className="w-10 h-10 text-white/30" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                <div className="relative z-10 p-3.5 flex flex-col">
                  <span className="font-condensed text-[11px] tracking-widest uppercase text-[#E85D24] font-bold">
                    {session.styleCategory.kicker}
                  </span>
                  <h4 className="font-sans text-[15px] sm:text-[16px] font-bold text-white leading-tight mt-0.5 truncate">
                    {session.styleCategory.name}
                  </h4>
                  <span className="font-sans text-[12px] text-white/75 mt-0.5 truncate">
                    {session.styleCategory.subtitle}
                  </span>
                </div>
              </button>
            </div>

            {/* CULTO EM VÍDEO */}
            {showVideo && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-[22px] sm:text-[24px] tracking-wide uppercase text-white">
                    {session.videoBroadcast.title}
                  </h2>
                  <span className="font-sans text-[12px] text-white/65 truncate">
                    {session.videoBroadcast.subtitle}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!previewMode) {
                      globalPlayer.pausePlayback();
                    } else if (previewAudioRef.current) {
                      previewAudioRef.current.pause();
                    }
                    setActiveModal('video');
                  }}
                  className="w-full rounded-3xl bg-black/35 border border-white/10 p-3 flex flex-col gap-3 group cursor-pointer text-left hover:border-white/25 transition-colors"
                >
                  <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#121416]">
                    {videoThumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={videoThumbUrl}
                        alt={session.videoBroadcast.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-tr from-[#1A1817] to-[#C2410C]/40" />
                    )}

                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      <div className="w-14 h-14 rounded-full bg-black/45 backdrop-blur-md border border-white/60 flex items-center justify-center text-white shadow-xl group-hover:scale-110 transition-transform">
                        <Play className="w-6 h-6 fill-white ml-0.5" />
                      </div>
                    </div>
                  </div>

                  <div className="px-1 pb-0.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Clock className="w-4 h-4 text-[#E85D24] shrink-0" />
                      <span className="font-sans text-[12.5px] font-medium text-white/85 truncate">
                        {session.videoBroadcast.ctaText}
                      </span>
                    </div>
                    <span className="font-condensed text-[11px] font-bold px-2.5 py-1 rounded-md bg-[#C2410C] text-white uppercase tracking-wider shrink-0 tabular-nums">
                      {session.videoBroadcast.timestampLabel}
                    </span>
                  </div>
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Preview-mode toast */}
      <AnimatePresence>
        {previewMode && previewToast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="sticky bottom-4 mx-auto z-50 px-4 py-2 rounded-full bg-black/85 border border-white/15 text-white text-[12px] font-medium shadow-lg"
          >
            {previewToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* POPUP DE LETRAS ESTILO APPLE MUSIC */}
      <AppleLyricsModal
        open={lyricsOpen}
        onClose={() => setLyricsOpen(false)}
        session={session}
        tracks={session.tracks}
        activeTrackIndex={currentTrackIndex}
        selectedTrackIndex={lyricsTrackIdx}
        onSelectLyricsTrackIndex={setLyricsTrackIdx}
        onJumpAndPlayTrack={handleSelectTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        onTogglePlay={handleTogglePlay}
        onPrevTrack={handlePrevTrack}
        onNextTrack={handleNextTrack}
        onSeek={handleSeek}
      />

      {/* MODO APRESENTAÇÃO PARA TV (DESKTOP/TABLET) */}
      {!previewMode && canMountPresentation && (
        <PresentationModeOverlay
          open={presentationOpen}
          onClose={closePresentation}
          session={session}
          tracks={session.tracks}
          currentTrack={currentTrack}
          currentTrackIndex={currentTrackIndex}
          isPlaying={isPlaying}
          isFavorite={isFavorite}
          currentTime={currentTime}
          duration={duration}
          computedRelativeDate={computedRelativeDate}
          onTogglePlay={handleTogglePlay}
          onPrevTrack={handlePrevTrack}
          onNextTrack={handleNextTrack}
          onPrevWorship={() => handleNavigateWorship(-1)}
          onNextWorship={() => handleNavigateWorship(1)}
          onSelectTrack={handleSelectTrack}
          onOpenQueue={() => setActiveModal('queue')}
          onToggleFavorite={() => void handleToggleFavorite()}
          onSeek={handleSeek}
        />
      )}

      {/* MODAIS DE DETALHES (VÍDEO / MINISTRAÇÃO / ESTILO / FICHA / FILA) */}
      <AnimatePresence>
        {activeModal !== 'none' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={handleCloseModal}
            className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className={`relative overflow-hidden w-full ${
                activeModal === 'queue' ? 'sm:max-w-lg' : 'sm:max-w-md'
              } bg-[#1A2024]/95 text-white rounded-t-3xl sm:rounded-3xl border border-white/15 p-5 pb-safe shadow-2xl`}
            >
              {/* Adaptive frosted backdrop inside Queue / Info Sheet */}
              {activeModal === 'queue' && coverUrl && (
                <div
                  className="absolute inset-0 pointer-events-none overflow-hidden z-0"
                  aria-hidden="true"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={coverUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center scale-125 blur-[36px] saturate-[1.35] brightness-[0.38] transform-gpu"
                  />
                  <div className="absolute inset-0 bg-[#151A1E]/55" />
                </div>
              )}

              <div className="relative z-10">
                <div className="w-10 h-1 rounded-full bg-white/30 mx-auto mb-4 sm:hidden" />

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
                      {activeModal === 'video' && 'TRANSMISSÃO OFICIAL'}
                      {activeModal === 'ministry' && session.ministry.kicker}
                      {activeModal === 'style' && session.styleCategory.kicker}
                      {activeModal === 'session' && 'FICHA DA GRAVAÇÃO'}
                      {activeModal === 'queue' && 'FILA DE REPRODUÇÃO'}
                    </span>
                    <h2 className="font-sans text-[18px] font-bold text-white mt-0.5">
                      {activeModal === 'video' && session.videoBroadcast.title}
                      {activeModal === 'ministry' && session.ministry.name}
                      {activeModal === 'style' && session.styleCategory.name}
                      {activeModal === 'session' &&
                        `${formatBrandName(session.headerBrand)} • Sessão ao Vivo`}
                      {activeModal === 'queue' &&
                        `A Seguir (${displayedQueueItems.length})`}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseModal}
                    aria-label="Fechar"
                    className="w-10 h-10 -mr-1 -mt-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 flex items-center justify-center text-white/85 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {activeModal === 'queue' ? (
                  <>
                    <p className="mt-2 text-[12.5px] text-white/70 leading-relaxed">
                      Segure e arraste no ícone lateral para reordenar, ou toque para ouvir agora.
                    </p>

                    <div className="mt-3 max-h-[55vh] overflow-y-auto no-scrollbar pr-0.5">
                      {displayedQueueItems.length > 0 ? (
                        <Reorder.Group
                          axis="y"
                          values={displayedQueueItems}
                          onReorder={(nextOrder) => {
                            draggingQueueRef.current = nextOrder;
                            setDraggingQueue(nextOrder);
                          }}
                          className="flex flex-col gap-2"
                        >
                          {displayedQueueItems.map((item, idx) => {
                            const isCurrent = item.slug === session.slug;
                            return (
                              <QueueReorderRow
                                key={item.slug}
                                item={item}
                                index={idx}
                                isCurrent={isCurrent}
                                totalCount={displayedQueueItems.length}
                                onSelect={() => {
                                  handleCloseModal();
                                  if (!isCurrent && !previewMode) {
                                    globalPlayer.jumpToQueueItem(item, {
                                      navigateToPage: true,
                                      keepPresentation: presentationOpen,
                                    });
                                  }
                                }}
                                onRemove={() => globalPlayer.removeQueue(item.slug)}
                                onDragCommit={() => {
                                  const finalList = draggingQueueRef.current;
                                  if (finalList && finalList.length > 0) {
                                    globalPlayer.reorderQueueSlugs(
                                      finalList.map((i) => i.slug)
                                    );
                                  }
                                  draggingQueueRef.current = null;
                                  setDraggingQueue(null);
                                }}
                              />
                            );
                          })}
                        </Reorder.Group>
                      ) : (
                        <div className="py-6 text-center text-[13px] text-white/70 flex flex-col items-center gap-2">
                          <ListMusic className="w-5 h-5 text-[#FF8A5B]" />
                          <span>Carregando louvores do catálogo...</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          draggingQueueRef.current = null;
                          setDraggingQueue(null);
                          globalPlayer.reshuffleQueue();
                        }}
                        className="flex-1 h-11 rounded-full bg-[#D94E18] hover:bg-[#E85D24] text-white font-condensed text-[12px] tracking-wider uppercase font-semibold flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                      >
                        <Shuffle className="w-4 h-4" />
                        <span>Embaralhar nova ordem</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCloseModal}
                        className="h-11 px-4 rounded-full bg-white/10 hover:bg-white/15 text-white border border-white/15 font-condensed text-[12px] tracking-wider uppercase font-semibold transition-colors cursor-pointer"
                      >
                        Fechar
                      </button>
                    </div>
                  </>
                ) : (
                <>
                  <div className="mt-3 text-[14px] text-white/80 leading-relaxed">
                    {activeModal === 'video' && <p>{session.videoBroadcast.notes}</p>}
                    {activeModal === 'ministry' && <p>{session.ministry.bio}</p>}
                    {activeModal === 'style' && <p>{session.styleCategory.description}</p>}
                    {activeModal === 'session' && (
                      <div className="flex flex-col gap-2.5">
                        <p>
                          Gravação completa de {formatTime(duration)} capturada em{' '}
                          {session.recordedDate} ({computedRelativeDate.toLowerCase()}).
                        </p>
                        <div className="flex items-center gap-2 text-[12px] text-white font-medium pt-0.5">
                          <Music2 className="w-4 h-4 text-[#FF8A5B]" />
                          <span>
                            {session.tracks.length} faixas mapeadas com letras disponíveis
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[12px] text-white font-medium">
                          <Sparkles className="w-4 h-4 text-[#FF8A5B]" />
                          <span>
                            Toque no título sublinhado para pular de louvor rapidamente
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex items-center gap-2.5">
                    {activeModal === 'video' && session.videoBroadcast.videoUrl ? (
                      <a
                        href={session.videoBroadcast.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 h-11 rounded-full bg-[#D94E18] hover:bg-[#E85D24] text-white font-condensed text-[13px] tracking-wider uppercase font-semibold flex items-center justify-center gap-2 active:scale-95 transition-all"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Abrir transmissão</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModal('none');
                          if (!isPlaying) {
                            handleTogglePlay();
                          }
                        }}
                        className="flex-1 h-11 rounded-full bg-[#D94E18] hover:bg-[#E85D24] text-white font-condensed text-[13px] tracking-wider uppercase font-semibold flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        <span>{isPlaying ? 'Continuar ouvindo' : 'Ouvir gravação'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        void handleShare();
                        setActiveModal('none');
                      }}
                      className="h-11 px-4 rounded-full bg-white/10 hover:bg-white/15 text-white border border-white/15 font-condensed text-[12px] tracking-wider uppercase font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Link2 className="w-4 h-4 text-[#FF8A5B]" />
                      <span>Copiar link</span>
                    </button>
                  </div>
                </>
              )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
