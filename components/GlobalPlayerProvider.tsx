'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  Search,
  Radio,
  User,
  Play,
  Pause,
  FastForward,
  SkipForward,
  Disc3,
  Star,
  ListPlus,
  Calendar,
  MapPin,
  Instagram,
  ExternalLink,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  MedleyTrack,
  WorshipSession,
  formatBrandName,
  formatTime,
} from '@/lib/worship-data';
import {
  CatalogNavItem,
  ShuffleQueueState,
  SHUFFLE_QUEUE_STORAGE_KEY,
  SHUFFLE_QUEUE_CHANGE_EVENT,
  createFreshShuffleQueue,
  ensureShuffleQueueForCurrent,
  getQueueStepTarget,
  insertNextInQueue,
  moveQueueItem,
  removeQueueItem,
  setQueueOrderPreserveCurrent,
} from '@/lib/shuffle-queue';
import {
  QUALIFIED_LISTEN_SECONDS,
  filterItemsByPreferredSingers,
  isNearEndCompleted,
  normalizeListeningPosition,
  readLocalListenStats,
  upsertLocalListeningProgress,
} from '@/lib/listening-store';
import FirstVisitOnboardingModal from './FirstVisitOnboardingModal';
import ChurchNoticeBanner, {
  ChurchCalendarOverlay,
  hasSeenBannerToday,
  markBannerSeenToday,
} from './ChurchNoticeBanner';
import {
  ChurchRecado,
  getNextBannerRecadoWithin24h,
  getUpcomingRecados,
} from '@/lib/recados-types';
import { classifyWorshipStyle } from '@/lib/worship-data';
import {
  applyPerfModeToDocument,
  resolveEffectivePerfMode,
  subscribePerformanceChange,
} from '@/lib/performance-mode';
import {
  syncCloudListeningProgress,
  toggleCloudFavorite,
  useSupabaseAccount,
} from '@/lib/supabase-client';
import {
  getFullscreenElement,
  readPresentationFullscreenPref,
  writePresentationFullscreenPref,
} from '@/lib/fullscreen-pref';
import {
  CHURCH_INSTAGRAM_URL,
  ChurchLogoBadge,
  WorshipTitleParts,
  WorshipTitleText,
} from './WorshipUIHelpers';

function subscribeShuffleQueue(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(SHUFFLE_QUEUE_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(SHUFFLE_QUEUE_CHANGE_EVENT, callback);
  };
}

export interface PlaySessionOptions {
  startSec?: number;
  autoplay?: boolean;
  freshQueue?: boolean;
  fromMiniPlayer?: boolean;
}

interface GlobalPlayerTimeContextValue {
  currentTime: number;
  duration: number;
}

interface GlobalPlayerContextValue {
  activeSession: WorshipSession | null;
  isPlaying: boolean;
  audioStreamingReady: boolean;
  volume: number;
  isLooping: boolean;
  currentTrackIndex: number;
  currentTrack: MedleyTrack | null;
  isFavorite: boolean;
  isSlugFavorite: (slug: string) => boolean;
  catalogItems: CatalogNavItem[];
  queueState: ShuffleQueueState | null;
  orderedQueueItems: CatalogNavItem[];
  prevStep: { target: CatalogNavItem | null; nextCursor: number; wrappedToStart: boolean };
  nextStep: { target: CatalogNavItem | null; nextCursor: number; wrappedToStart: boolean };
  playerScrolledDown: boolean;
  setPlayerScrolledDown: (scrolled: boolean) => void;
  primeSessionCache: (sessions: WorshipSession[]) => void;
  playSession: (session: WorshipSession, opts?: PlaySessionOptions) => void;
  syncRouteSession: (session: WorshipSession, opts?: PlaySessionOptions) => void;
  playNextInQueue: (session: WorshipSession) => void;
  togglePlay: (source?: 'player' | 'mini') => void;
  pausePlayback: () => void;
  seek: (timeSec: number) => void;
  selectTrack: (track: MedleyTrack) => void;
  prevTrack: () => void;
  nextTrack: () => void;
  navigateWorship: (
    direction: -1 | 1,
    opts?: { navigateToPage?: boolean; keepPresentation?: boolean }
  ) => void;
  skipByTitle: () => void;
  jumpToQueueItem: (
    target: CatalogNavItem,
    opts?: { navigateToPage?: boolean; keepPresentation?: boolean }
  ) => void;
  setVolume: (val: number) => void;
  toggleLoop: () => void;
  presentationMode: boolean;
  setPresentationMode: (active: boolean) => void;
  toggleFavorite: (targetSession?: WorshipSession) => Promise<void>;
  reshuffleQueue: () => void;
  moveQueue: (slug: string, direction: -1 | 1) => void;
  reorderQueueSlugs: (orderedSlugs: string[]) => void;
  removeQueue: (slug: string) => void;
  startRadio: () => void;
  openWorshipContextMenu: (session: WorshipSession) => void;
  openChurchModal: () => void;
  openPreferencesModal: () => void;
  showToast: (msg: string) => void;
}

const GlobalPlayerContext = createContext<GlobalPlayerContextValue | null>(null);
const GlobalPlayerTimeContext = createContext<GlobalPlayerTimeContextValue>({
  currentTime: 0,
  duration: 0,
});

export function useGlobalPlayer(): GlobalPlayerContextValue {
  const ctx = useContext(GlobalPlayerContext);
  if (!ctx) {
    throw new Error('useGlobalPlayer must be used within GlobalPlayerProvider');
  }
  return ctx;
}

export function useGlobalPlayerTime(): GlobalPlayerTimeContextValue {
  return useContext(GlobalPlayerTimeContext);
}

export function GlobalPlayerProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement>(null);

  const [activeSession, setActiveSession] = useState<WorshipSession | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [pinnedWhilePaused, setPinnedWhilePaused] = useState(false);
  const [audioStreamingReady, setAudioStreamingReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.9);
  const [isLooping, setIsLooping] = useState(false);
  const [presentationMode, setPresentationModeState] = useState(false);
  const [catalogItems, setCatalogItems] = useState<CatalogNavItem[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [playerScrolledDown, setPlayerScrolledDown] = useState(false);
  const [contextMenuSession, setContextMenuSession] = useState<WorshipSession | null>(
    null
  );
  const [churchModalOpen, setChurchModalOpen] = useState(false);
  const [preferencesModalOpen, setPreferencesModalOpen] = useState(false);
  const [radioTuningLabel, setRadioTuningLabel] = useState<string | null>(null);
  const radioTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { deviceId, favorites, refresh: refreshAccount } = useSupabaseAccount({
    deferSyncMs: 700,
  });

  // Playback tracking refs
  const activeSessionRef = useRef<WorshipSession | null>(null);
  const activeSlugRef = useRef<string | null>(null);
  const pendingSeekSecRef = useRef<number | null>(null);
  const pendingAutoplayRef = useRef<boolean>(false);
  const isLoopingRef = useRef(false);
  const presentationModeRef = useRef(false);
  const volumeRef = useRef(0.9);
  const viewRecordedSlugRef = useRef<string | null>(null);
  const playCountedRef = useRef(false);
  const pendingCloudPlayIncRef = useRef(false);
  const completedFlushedRef = useRef(false);
  const lastTickTimeRef = useRef<number | null>(null);
  const lastTickWallMsRef = useRef<number | null>(null);
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const unsavedListenSecRef = useRef(0);
  const unsavedCloudListenSecRef = useRef(0);
  const lastLocalFlushAtRef = useRef(0);
  const lastCloudFlushAtRef = useRef(0);
  const sessionCacheRef = useRef<Map<string, WorshipSession>>(new Map());
  const [churchRecados, setChurchRecados] = useState<ChurchRecado[]>([]);
  const [calendarOverlayOpen, setCalendarOverlayOpen] = useState(false);
  const [recadoNowTs, setRecadoNowTs] = useState<number | null>(null);
  const [activeNoticeBanner, setActiveNoticeBanner] = useState<{
    recado: ChurchRecado;
    pendingPlay?: { session: WorshipSession; opts: PlaySessionOptions };
    unlimited: boolean;
  } | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setRecadoNowTs(Date.now()));
    const interval = window.setInterval(() => setRecadoNowTs(Date.now()), 60_000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(interval);
    };
  }, []);

  // Fetch church notices & preload closest 24h banner image immediately
  useEffect(() => {
    let mounted = true;
    fetch('/api/recados', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { recados?: ChurchRecado[] } | null) => {
        if (!mounted || !Array.isArray(data?.recados)) return;
        setChurchRecados(data.recados);
        const nextBanner = getNextBannerRecadoWithin24h(data.recados);
        if (nextBanner?.imageUrl) {
          const img = new Image();
          img.referrerPolicy = 'no-referrer';
          img.src = nextBanner.imageUrl;
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const setPresentationMode = useCallback((active: boolean) => {
    presentationModeRef.current = active;
    setPresentationModeState(active);
  }, []);

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  useEffect(() => {
    isLoopingRef.current = isLooping;
  }, [isLooping]);

  // Apply adaptive Lite / Ultra performance attribute silently
  useEffect(() => {
    const syncPerf = () => {
      applyPerfModeToDocument(resolveEffectivePerfMode());
    };
    syncPerf();
    return subscribePerformanceChange(syncPerf);
  }, []);

  useEffect(() => {
    return () => {
      if (radioTimerRef.current) clearTimeout(radioTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Fetch catalog once and keep fresh on slug transitions
  useEffect(() => {
    let mounted = true;
    const timer = setTimeout(() => {
      fetch('/api/catalog', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { items?: CatalogNavItem[] } | null) => {
          if (mounted && data && Array.isArray(data.items)) {
            setCatalogItems(data.items);
          }
        })
        .catch(() => {});
    }, 250);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [activeSession?.slug]);

  const rawQueueJson = useSyncExternalStore(
    subscribeShuffleQueue,
    () => {
      try {
        return sessionStorage.getItem(SHUFFLE_QUEUE_STORAGE_KEY);
      } catch {
        return null;
      }
    },
    () => null
  );

  const queueState = useMemo<ShuffleQueueState | null>(() => {
    if (!rawQueueJson) return null;
    try {
      const parsed = JSON.parse(rawQueueJson) as ShuffleQueueState;
      return parsed && Array.isArray(parsed.order) ? parsed : null;
    } catch {
      return null;
    }
  }, [rawQueueJson]);

  const activeSlug = activeSession?.slug || '';

  const favoriteSlugSet = useMemo(
    () => new Set(favorites.map((f) => f.slug)),
    [favorites]
  );

  const isFavorite = useMemo(
    () => Boolean(activeSlug && favoriteSlugSet.has(activeSlug)),
    [activeSlug, favoriteSlugSet]
  );

  const isSlugFavorite = useCallback(
    (slug: string) => Boolean(slug && favoriteSlugSet.has(slug)),
    [favoriteSlugSet]
  );

  const primeSessionCache = useCallback((sessions: WorshipSession[]) => {
    for (const s of sessions) {
      if (s?.slug) {
        sessionCacheRef.current.set(s.slug, s);
      }
    }
  }, []);

  const flushListeningProgress = useCallback(
    (forceCloud: boolean, explicitPos?: number, sessionOverride?: WorshipSession) => {
      const targetSession = sessionOverride || activeSessionRef.current;
      if (!targetSession) return;

      const audio = audioRef.current;
      const pos =
        typeof explicitPos === 'number'
          ? explicitPos
          : audio
            ? audio.currentTime
            : currentTimeRef.current;
      const dur =
        audio && Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : durationRef.current || targetSession.defaultDurationSec;

      if (!Number.isFinite(pos) || pos < 1) return;

      const normalized = normalizeListeningPosition(pos, dur);
      const localDeltaSec = Math.floor(unsavedListenSecRef.current);
      if (localDeltaSec > 0) {
        unsavedListenSecRef.current -= localDeltaSec;
      }

      let incrementPlay = false;
      if (
        !playCountedRef.current &&
        (pos >= 3 || localDeltaSec >= 3 || normalized.completed)
      ) {
        playCountedRef.current = true;
        pendingCloudPlayIncRef.current = true;
        incrementPlay = true;
      }

      const titleJoined = targetSession.titleParts.join(' + ');
      const ministryName = targetSession.ministry?.name || 'Ministério';
      const ministryImage = targetSession.ministry?.imageUrl;

      if (localDeltaSec > 0 || incrementPlay || forceCloud) {
        upsertLocalListeningProgress({
          slug: targetSession.slug,
          title: titleJoined,
          singer: ministryName,
          badgeLabel: targetSession.badgeLabel,
          imageUrl: ministryImage,
          positionSec: normalized.positionSec,
          durationSec: normalized.durationSec,
          deltaListenSeconds: localDeltaSec,
          incrementPlayCount: incrementPlay,
        });
      }

      const now = Date.now();
      const pendingCloudSec = Math.floor(unsavedCloudListenSecRef.current);
      const localStatsNow = readLocalListenStats();
      const qualifiedForCloud =
        localStatsNow.totalListenSeconds > QUALIFIED_LISTEN_SECONDS ||
        pendingCloudSec > QUALIFIED_LISTEN_SECONDS ||
        normalized.completed;
      const shouldFlushCloud =
        Boolean(deviceId) &&
        qualifiedForCloud &&
        ((forceCloud &&
          (pendingCloudSec > 0 || pendingCloudPlayIncRef.current || pos >= 2)) ||
          now - lastCloudFlushAtRef.current >= 12000);

      if (shouldFlushCloud && deviceId) {
        const cloudDeltaSec = Math.floor(unsavedCloudListenSecRef.current);
        unsavedCloudListenSecRef.current -= cloudDeltaSec;
        const cloudIncPlay = pendingCloudPlayIncRef.current;
        pendingCloudPlayIncRef.current = false;
        lastCloudFlushAtRef.current = now;

        void syncCloudListeningProgress({
          userId: deviceId,
          slug: targetSession.slug,
          title: titleJoined,
          singer: ministryName,
          imageUrl: ministryImage,
          positionSec: normalized.positionSec,
          durationSec: normalized.durationSec,
          deltaSeconds: cloudDeltaSec,
          incrementPlay: cloudIncPlay,
        }).then((ok) => {
          if (!ok) {
            unsavedCloudListenSecRef.current += cloudDeltaSec;
            if (cloudIncPlay) {
              pendingCloudPlayIncRef.current = true;
            }
          }
        });
      }
    },
    [deviceId]
  );

  // Persist listening progress on tab hide/close
  useEffect(() => {
    const onHide = () => flushListeningProgress(true);
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        flushListeningProgress(true);
      }
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [flushListeningProgress]);

  const recordSessionAnalyticsView = useCallback((slug: string) => {
    if (!slug || viewRecordedSlugRef.current === slug) return;
    viewRecordedSlugRef.current = slug;
    try {
      const dedupeKey = `rec-view-ts:${slug}`;
      const lastTs = Number(sessionStorage.getItem(dedupeKey) || 0);
      if (Date.now() - lastTs < 4000) return;
      sessionStorage.setItem(dedupeKey, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
    setTimeout(() => {
      fetch('/api/analytics/view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }),
        keepalive: true,
      }).catch(() => {});
    }, 650);
  }, []);

  const attemptAudioPlay = useCallback(
    (audio: HTMLAudioElement, targetSession?: WorshipSession) => {
      const sess = targetSession || activeSessionRef.current;
      if (!sess?.audioSrc) {
        showToast('Nenhum arquivo de áudio configurado');
        return;
      }
      audio.muted = false;
      audio.volume = volumeRef.current;
      audio.loop = isLoopingRef.current;
      const playPromise = audio.play();
      setIsPlaying(true);
      setPinnedWhilePaused(false);
      if (playPromise !== undefined) {
        playPromise.catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setIsPlaying(false);
        });
      }
    },
    [showToast]
  );

  const loadSessionIntoEngine = useCallback(
    (session: WorshipSession, opts: PlaySessionOptions = {}, isDirectClick = false) => {
      sessionCacheRef.current.set(session.slug, session);
      const audio = audioRef.current;
      const sameSlug = activeSlugRef.current === session.slug;

      if (catalogItems.length > 0) {
        const eligible = filterItemsByPreferredSingers(catalogItems);
        const queuePool = eligible.some((it) => it.slug === session.slug)
          ? eligible
          : [
              ...eligible,
              ...catalogItems.filter((it) => it.slug === session.slug),
            ];
        if (opts.freshQueue) {
          createFreshShuffleQueue(queuePool, session.slug);
        } else {
          ensureShuffleQueueForCurrent(queuePool, session.slug);
        }
      }

      if (sameSlug && activeSessionRef.current) {
        setActiveSession(session);
        if (
          typeof opts.startSec === 'number' &&
          Number.isFinite(opts.startSec) &&
          opts.startSec >= 0 &&
          audio
        ) {
          const maxDur =
            Number.isFinite(audio.duration) && audio.duration > 0
              ? audio.duration
              : session.defaultDurationSec;
          const clamped = Math.min(maxDur, Math.max(0, opts.startSec));
          if (audio.paused || Math.abs(audio.currentTime - clamped) > 2) {
            audio.currentTime = clamped;
            currentTimeRef.current = clamped;
            setCurrentTime(clamped);
          }
        }
        if (opts.autoplay && audio && audio.paused) {
          attemptAudioPlay(audio, session);
        }
        if (isDirectClick && opts.autoplay !== false) {
          setPinnedWhilePaused(false);
        }
        return;
      }

      // Switching to a different worship session: flush previous progress first
      if (activeSessionRef.current) {
        flushListeningProgress(true, undefined, activeSessionRef.current);
      }

      activeSlugRef.current = session.slug;
      activeSessionRef.current = session;
      playCountedRef.current = false;
      pendingCloudPlayIncRef.current = false;
      completedFlushedRef.current = false;
      lastTickTimeRef.current = null;
      lastTickWallMsRef.current = null;
      unsavedListenSecRef.current = 0;
      unsavedCloudListenSecRef.current = 0;

      const initialSec =
        typeof opts.startSec === 'number' && Number.isFinite(opts.startSec) && opts.startSec >= 0
          ? opts.startSec
          : 0;

      pendingSeekSecRef.current = initialSec > 0 ? initialSec : null;
      pendingAutoplayRef.current = Boolean(opts.autoplay);

      currentTimeRef.current = initialSec;
      durationRef.current = session.defaultDurationSec;
      setCurrentTime(initialSec);
      setDuration(session.defaultDurationSec);
      setAudioStreamingReady(false);
      setActiveSession(session);
      recordSessionAnalyticsView(session.slug);

      if (audio) {
        if (session.audioSrc) {
          audio.src = session.audioSrc;
          audio.load();
          if (initialSec > 0) {
            try {
              audio.currentTime = initialSec;
            } catch {
              // Will apply on loadedmetadata
            }
          }
          if (opts.autoplay) {
            attemptAudioPlay(audio, session);
          } else {
            setIsPlaying(false);
          }
        } else {
          audio.removeAttribute('src');
          audio.load();
          setIsPlaying(false);
        }
      }
    },
    [attemptAudioPlay, catalogItems, flushListeningProgress, recordSessionAnalyticsView]
  );

  const playSession = useCallback(
    (session: WorshipSession, opts: PlaySessionOptions = {}) => {
      const onAdminRoute = Boolean(pathname?.startsWith('/criar'));
      // Show church notice banner once per day before the very first song plays (if event is within 24h)
      if (!opts.fromMiniPlayer && !onAdminRoute && churchRecados.length > 0) {
        const nextBanner = getNextBannerRecadoWithin24h(churchRecados);
        if (nextBanner && !hasSeenBannerToday(nextBanner.id)) {
          markBannerSeenToday(nextBanner.id);
          setActiveNoticeBanner({
            recado: nextBanner,
            pendingPlay: {
              session,
              opts: { ...opts, autoplay: opts.autoplay ?? true },
            },
            unlimited: false,
          });
          return;
        }
      }
      loadSessionIntoEngine(
        session,
        { ...opts, autoplay: opts.autoplay ?? true },
        true
      );
    },
    [churchRecados, loadSessionIntoEngine, pathname]
  );

  const handleDismissNoticeBanner = useCallback(() => {
    const pending = activeNoticeBanner?.pendingPlay;
    setActiveNoticeBanner(null);
    if (pending) {
      loadSessionIntoEngine(pending.session, pending.opts, true);
    }
  }, [activeNoticeBanner, loadSessionIntoEngine]);

  const handlePlayNoticePlaylist = useCallback(
    (recado: ChurchRecado) => {
      setActiveNoticeBanner(null);
      const cached = Array.from(sessionCacheRef.current.values());
      const norm = (v: string) =>
        (v || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .trim();

      const target = recado.playlistTarget;
      let matching: WorshipSession[] = [];
      if (target.kind === 'culto' && target.value) {
        const q = norm(target.value);
        matching = cached.filter((s) => norm(s.badgeLabel || '').includes(q));
      } else if (target.kind === 'style' && target.value) {
        matching = cached.filter(
          (s) => classifyWorshipStyle(s.styleCategory?.name) === target.value
        );
      } else if (target.kind === 'recent') {
        matching = [...cached].sort(
          (a, b) =>
            Date.parse(b.recordedIsoDate || b.createdAt || '') -
            Date.parse(a.recordedIsoDate || a.createdAt || '')
        );
      } else {
        matching = cached;
      }

      if (matching.length > 0) {
        loadSessionIntoEngine(
          matching[0],
          { autoplay: true, freshQueue: true },
          true
        );
        return;
      }

      // Fallback cleanly to Search page filtered by that category
      if (target.kind === 'culto') {
        router.push('/busca?panel=cultos');
      } else if (target.kind === 'style') {
        router.push('/busca?panel=styles');
      } else if (target.kind === 'recent') {
        router.push('/busca?panel=recent');
      } else {
        router.push('/busca');
      }
    },
    [loadSessionIntoEngine, router]
  );

  const syncRouteSession = useCallback(
    (session: WorshipSession, opts: PlaySessionOptions = {}) => {
      loadSessionIntoEngine(session, opts, false);
    },
    [loadSessionIntoEngine]
  );

  const togglePlay = useCallback(
    (source: 'player' | 'mini' = 'player') => {
      const audio = audioRef.current;
      if (!audio || !activeSessionRef.current) return;
      if (audio.paused) {
        attemptAudioPlay(audio, activeSessionRef.current);
      } else {
        audio.pause();
        setIsPlaying(false);
        if (source === 'mini') {
          setPinnedWhilePaused(true);
        } else {
          setPinnedWhilePaused(false);
        }
      }
    },
    [attemptAudioPlay]
  );

  const pausePlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
    }
    setIsPlaying(false);
    setPinnedWhilePaused(false);
  }, []);

  // Derive active track index from a coarse-grained check so GlobalPlayerContext
  // does NOT invalidate 4x/sec unless the active medley track actually changes.
  const currentTrackIndex = useMemo(() => {
    if (!activeSession || activeSession.tracks.length <= 1) return 0;
    const idx = activeSession.tracks.findIndex(
      (track, index) =>
        currentTime >= track.startSec &&
        (index === activeSession.tracks.length - 1 ||
          currentTime < activeSession.tracks[index + 1].startSec)
    );
    return idx >= 0 ? idx : 0;
  }, [activeSession, currentTime]);

  const currentTrack: MedleyTrack | null = useMemo(() => {
    if (!activeSession) return null;
    return (
      activeSession.tracks[currentTrackIndex] || {
        id: 'fallback',
        number: '01',
        title: activeSession.titleParts[0] || 'Louvor',
        artist: activeSession.ministry.name,
        startSec: 0,
        endSec: activeSession.defaultDurationSec,
        timeRangeLabel: `00:00 - ${formatTime(activeSession.defaultDurationSec)}`,
        lyrics: [],
      }
    );
  }, [activeSession, currentTrackIndex]);

  const seek = useCallback(
    (timeSec: number) => {
      const audio = audioRef.current;
      const sess = activeSessionRef.current;
      if (!audio || !sess) return;
      const maxDur = durationRef.current || sess.defaultDurationSec || 1;
      const clamped = Math.max(0, Math.min(maxDur, timeSec));
      audio.currentTime = clamped;
      currentTimeRef.current = clamped;
      lastTickTimeRef.current = clamped;
      lastTickWallMsRef.current = Date.now();
      setCurrentTime(clamped);
    },
    []
  );

  const selectTrack = useCallback(
    (track: MedleyTrack) => {
      const audio = audioRef.current;
      const sess = activeSessionRef.current;
      if (!audio || !sess) return;
      audio.currentTime = track.startSec;
      currentTimeRef.current = track.startSec;
      lastTickTimeRef.current = track.startSec;
      lastTickWallMsRef.current = Date.now();
      setCurrentTime(track.startSec);
      if (audio.paused) {
        attemptAudioPlay(audio, sess);
      }
    },
    [attemptAudioPlay]
  );

  const prevTrack = useCallback(() => {
    const sess = activeSessionRef.current;
    if (!sess || sess.tracks.length === 0) return;
    if (sess.tracks.length === 1) {
      const target = Math.max(0, currentTimeRef.current - 15);
      seek(target);
      return;
    }
    const track = sess.tracks[currentTrackIndex] || sess.tracks[0];
    if (currentTimeRef.current - track.startSec > 4 || currentTrackIndex === 0) {
      seek(track.startSec);
    } else {
      selectTrack(sess.tracks[currentTrackIndex - 1]);
    }
  }, [currentTrackIndex, seek, selectTrack]);

  const nextTrack = useCallback(() => {
    const sess = activeSessionRef.current;
    if (!sess || sess.tracks.length === 0) return;
    if (sess.tracks.length === 1) {
      const maxDur = durationRef.current || sess.defaultDurationSec || 1;
      seek(Math.min(maxDur - 1, currentTimeRef.current + 15));
      return;
    }
    const nextIdx = (currentTrackIndex + 1) % sess.tracks.length;
    selectTrack(sess.tracks[nextIdx]);
  }, [currentTrackIndex, seek, selectTrack]);

  const prevStep = useMemo(
    () => getQueueStepTarget(queueState, catalogItems, -1, activeSlug),
    [activeSlug, catalogItems, queueState]
  );

  const nextStep = useMemo(
    () => getQueueStepTarget(queueState, catalogItems, 1, activeSlug),
    [activeSlug, catalogItems, queueState]
  );

  const orderedQueueItems = useMemo(() => {
    if (catalogItems.length === 0) return [];
    const itemMap = new Map(catalogItems.map((it) => [it.slug, it]));
    const slugs =
      queueState && queueState.order.length > 0
        ? queueState.order
        : catalogItems.map((it) => it.slug);
    const out: CatalogNavItem[] = [];
    for (const s of slugs) {
      const found = itemMap.get(s);
      if (found) out.push(found);
    }
    if (!queueState?.customized) {
      for (const item of catalogItems) {
        if (!out.some((o) => o.slug === item.slug)) {
          out.push(item);
        }
      }
    }
    return out;
  }, [catalogItems, queueState]);

  const fetchSessionAndPlay = useCallback(
    async (slug: string, autoplay = true): Promise<WorshipSession | null> => {
      const cached = sessionCacheRef.current.get(slug);
      if (cached) {
        loadSessionIntoEngine(cached, { autoplay }, true);
        return cached;
      }
      try {
        const res = await fetch(`/api/posts/${encodeURIComponent(slug)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { post?: WorshipSession };
        if (data.post) {
          sessionCacheRef.current.set(slug, data.post);
          loadSessionIntoEngine(data.post, { autoplay }, true);
          return data.post;
        }
      } catch {
        // Ignore network errors
      }
      return null;
    },
    [loadSessionIntoEngine]
  );

  const jumpToQueueItem = useCallback(
    (
      target: CatalogNavItem,
      opts: { navigateToPage?: boolean; keepPresentation?: boolean } = {}
    ) => {
      const shouldNavigate = opts.navigateToPage ?? Boolean(pathname?.startsWith('/p/'));
      const keepPres =
        typeof opts.keepPresentation === 'boolean'
          ? opts.keepPresentation
          : presentationModeRef.current;
      const keepFs =
        keepPres && (readPresentationFullscreenPref() || Boolean(getFullscreenElement()));
      if (keepFs) {
        writePresentationFullscreenPref(true);
      }

      if (shouldNavigate) {
        const sep = target.href.includes('?') ? '&' : '?';
        const presQuery = keepPres
          ? keepFs
            ? '&presentation=1&fullscreen=1'
            : '&presentation=1'
          : '';
        const dest = `${target.href}${sep}autoplay=1${presQuery}`;
        void fetchSessionAndPlay(target.slug, true);
        if (target.href.endsWith('.html')) {
          window.location.href = dest;
        } else {
          router.push(dest);
        }
      } else {
        void fetchSessionAndPlay(target.slug, true);
      }
    },
    [fetchSessionAndPlay, pathname, router]
  );

  const navigateWorship = useCallback(
    (
      direction: -1 | 1,
      opts: { navigateToPage?: boolean; keepPresentation?: boolean } = {}
    ) => {
      const step = direction < 0 ? prevStep : nextStep;
      const target = step.target;
      if (!target) {
        showToast('Nenhum outro louvor encontrado no catálogo');
        return;
      }
      if (catalogItems.length <= 1 && target.slug === activeSlugRef.current) {
        showToast('Apenas este louvor está disponível no momento');
        return;
      }
      if (step.wrappedToStart) {
        showToast('Lista aleatória concluída · Recomeçando do início');
      }
      jumpToQueueItem(target, {
        ...opts,
        keepPresentation:
          typeof opts.keepPresentation === 'boolean'
            ? opts.keepPresentation
            : presentationModeRef.current,
      });
    },
    [catalogItems.length, jumpToQueueItem, nextStep, prevStep, showToast]
  );

  const skipByTitle = useCallback(() => {
    const sess = activeSessionRef.current;
    if (!sess) return;
    if (sess.tracks.length > 1 && currentTrackIndex < sess.tracks.length - 1) {
      selectTrack(sess.tracks[currentTrackIndex + 1]);
      return;
    }
    if (catalogItems.length > 1) {
      navigateWorship(1, {
        navigateToPage: Boolean(pathname?.startsWith('/p/')),
        keepPresentation: presentationModeRef.current,
      });
      return;
    }
    if (sess.tracks.length > 1) {
      selectTrack(sess.tracks[0]);
    } else {
      seek(0);
    }
  }, [catalogItems.length, currentTrackIndex, navigateWorship, pathname, seek, selectTrack]);

  const handleRandomNextOnEnd = useCallback(() => {
    const curSlug = activeSlugRef.current || '';
    if (catalogItems.length === 0) return;
    const eligible = filterItemsByPreferredSingers(catalogItems);
    const pool = eligible.length > 0 ? eligible : catalogItems;
    const step = getQueueStepTarget(queueState, pool, 1, curSlug);
    const picked = step.target;
    if (!picked) return;
    if (pool.length <= 1 && picked.slug === curSlug) return;

    showToast(
      step.wrappedToStart
        ? `Lista concluída · Recomeçando: ${picked.title}`
        : `Próximo da fila: ${picked.title}`
    );

    const isOnPlayerPage = Boolean(pathname?.startsWith('/p/'));
    const keepPresentation = presentationModeRef.current;
    setTimeout(() => {
      jumpToQueueItem(picked, {
        navigateToPage: isOnPlayerPage,
        keepPresentation,
      });
    }, 650);
  }, [catalogItems, jumpToQueueItem, pathname, queueState, showToast]);

  const setVolume = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = false;
    }
  }, []);

  const toggleLoop = useCallback(() => {
    setIsLooping((prev) => {
      const next = !prev;
      isLoopingRef.current = next;
      if (audioRef.current) {
        audioRef.current.loop = next;
      }
      showToast(next ? 'Repetição do medley ativada' : 'Repetição desativada');
      return next;
    });
  }, [showToast]);

  const toggleFavorite = useCallback(
    async (targetSession?: WorshipSession) => {
      const sess = targetSession || activeSessionRef.current;
      if (!sess) return;
      const currentlyFav = favorites.some((f) => f.slug === sess.slug);
      const nextState = await toggleCloudFavorite(deviceId, sess, currentlyFav);
      await refreshAccount();
      showToast(nextState ? 'Adicionado aos favoritos' : 'Removido dos favoritos');
    },
    [deviceId, favorites, refreshAccount, showToast]
  );

  const reshuffleQueue = useCallback(() => {
    if (catalogItems.length === 0) return;
    const eligible = filterItemsByPreferredSingers(catalogItems);
    const cur = activeSlugRef.current || '';
    const pool =
      cur && !eligible.some((it) => it.slug === cur)
        ? [...eligible, ...catalogItems.filter((it) => it.slug === cur)]
        : eligible;
    createFreshShuffleQueue(pool, cur || pool[0].slug);
    showToast('Nova lista aleatória gerada');
  }, [catalogItems, showToast]);

  const startRadio = useCallback(() => {
    const runPick = (items: CatalogNavItem[]) => {
      const eligible = filterItemsByPreferredSingers(items);
      const pool = eligible.length > 0 ? eligible : items;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      if (!chosen) {
        setRadioTuningLabel(null);
        return;
      }
      createFreshShuffleQueue(pool, chosen.slug);
      setRadioTuningLabel(chosen.title);
      if (radioTimerRef.current) clearTimeout(radioTimerRef.current);
      radioTimerRef.current = setTimeout(() => {
        void fetchSessionAndPlay(chosen.slug, true);
        router.push(`/p/${chosen.slug}?autoplay=1`);
        window.setTimeout(() => setRadioTuningLabel(null), 260);
      }, 780);
    };

    if (catalogItems.length === 0) {
      setRadioTuningLabel('Sintonizando...');
      fetch('/api/catalog', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { items?: CatalogNavItem[] } | null) => {
          if (data && Array.isArray(data.items) && data.items.length > 0) {
            setCatalogItems(data.items);
            runPick(data.items);
          } else {
            setRadioTuningLabel(null);
            showToast('Não foi possível sintonizar a rádio agora.');
          }
        })
        .catch(() => {
          setRadioTuningLabel(null);
          showToast('Erro de conexão ao sintonizar a rádio.');
        });
      return;
    }

    setRadioTuningLabel('Sintonizando...');
    runPick(catalogItems);
  }, [catalogItems, fetchSessionAndPlay, router, showToast]);

  const moveQueue = useCallback(
    (slug: string, direction: -1 | 1) => {
      if (catalogItems.length === 0) return;
      moveQueueItem(
        queueState,
        catalogItems,
        slug,
        direction,
        activeSlugRef.current || ''
      );
    },
    [catalogItems, queueState]
  );

  const reorderQueueSlugs = useCallback(
    (orderedSlugs: string[]) => {
      if (catalogItems.length === 0 || orderedSlugs.length === 0) return;
      setQueueOrderPreserveCurrent(
        orderedSlugs,
        catalogItems,
        activeSlugRef.current || orderedSlugs[0]
      );
    },
    [catalogItems]
  );

  const playNextInQueue = useCallback(
    (session: WorshipSession) => {
      sessionCacheRef.current.set(session.slug, session);
      const curSlug = activeSlugRef.current;
      if (!curSlug) {
        playSession(session, { autoplay: true, freshQueue: true });
        return;
      }
      if (curSlug === session.slug) {
        showToast('Este louvor já está tocando agora');
        return;
      }
      if (catalogItems.length > 0) {
        insertNextInQueue(queueState, catalogItems, session.slug, curSlug);
      }
      showToast('Adicionado para tocar em seguida');
    },
    [catalogItems, playSession, queueState, showToast]
  );

  const removeQueue = useCallback(
    (slug: string) => {
      if (catalogItems.length === 0) return;
      if (slug === activeSlugRef.current) {
        showToast('Não é possível remover o louvor que está tocando agora');
        return;
      }
      if (orderedQueueItems.length <= 1) {
        showToast('Mantenha pelo menos 1 louvor na fila');
        return;
      }
      removeQueueItem(queueState, catalogItems, slug, activeSlugRef.current || '');
      showToast('Louvor removido da fila');
    },
    [catalogItems, orderedQueueItems.length, queueState, showToast]
  );

  const openWorshipContextMenu = useCallback((session: WorshipSession) => {
    sessionCacheRef.current.set(session.slug, session);
    setContextMenuSession(session);
  }, []);

  const openChurchModal = useCallback(() => {
    setChurchModalOpen(true);
  }, []);

  const openPreferencesModal = useCallback(() => {
    setPreferencesModalOpen(true);
  }, []);

  // Preload next worship cover image in active queue for instant transitions
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextUrl = nextStep.target?.imageUrl?.trim();
    if (!nextUrl) return;
    const img = new window.Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.src = nextUrl;
  }, [nextStep.target?.imageUrl]);

  useEffect(() => {
    if (!contextMenuSession && !churchModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenuSession(null);
        setChurchModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [churchModalOpen, contextMenuSession]);

  // MediaSession integration for iOS / Android lock screen & media keys
  useEffect(() => {
    if (!activeSession || !currentTrack) return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    const artworkUrl = activeSession.ministry?.imageUrl;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: activeSession.ministry?.name || currentTrack.artist,
      album: `${formatBrandName(activeSession.headerBrand)} • ${activeSession.badgeLabel}`,
      artwork: artworkUrl
        ? [{ src: artworkUrl, sizes: '512x512', type: 'image/png' }]
        : undefined,
    });

    navigator.mediaSession.setActionHandler('play', () => {
      if (audioRef.current) {
        attemptAudioPlay(audioRef.current, activeSessionRef.current || undefined);
      }
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      audioRef.current?.pause();
      setIsPlaying(false);
    });
    navigator.mediaSession.setActionHandler('previoustrack', () =>
      navigateWorship(-1, {
        navigateToPage: Boolean(pathname?.startsWith('/p/')),
        keepPresentation: presentationModeRef.current,
      })
    );
    navigator.mediaSession.setActionHandler('nexttrack', () =>
      navigateWorship(1, {
        navigateToPage: Boolean(pathname?.startsWith('/p/')),
        keepPresentation: presentationModeRef.current,
      })
    );
  }, [activeSession, attemptAudioPlay, currentTrack, navigateWorship, pathname]);

  // Reset scroll state when leaving /p/
  useEffect(() => {
    if (!pathname?.startsWith('/p/')) {
      const id = setTimeout(() => setPlayerScrolledDown(false), 0);
      return () => clearTimeout(id);
    }
  }, [pathname]);

  const isAdminRoute = Boolean(pathname?.startsWith('/criar'));
  const isPlayerRoute = Boolean(pathname?.startsWith('/p/'));
  const isTabRoute =
    pathname === '/' ||
    pathname === '/busca' ||
    Boolean(pathname?.startsWith('/cantor')) ||
    pathname === '/radio' ||
    pathname === '/conta' ||
    pathname === '/posts';

  // Mini-player visibility:
  // - Only appears after a song is playing (or was explicitly paused directly on the mini-player so user can resume)
  // - On /p/[slug], appears only when scrolled past main controls
  const miniPlayerActive = Boolean(
    activeSession && currentTrack && (isPlaying || pinnedWhilePaused)
  );
  const showMiniPlayerOnCurrentRoute =
    !isAdminRoute &&
    miniPlayerActive &&
    (isTabRoute || (isPlayerRoute && playerScrolledDown));

  const timeContextValue = useMemo<GlobalPlayerTimeContextValue>(
    () => ({ currentTime, duration }),
    [currentTime, duration]
  );

  const contextValue = useMemo<GlobalPlayerContextValue>(
    () => ({
      activeSession,
      isPlaying,
      audioStreamingReady,
      volume,
      isLooping,
      currentTrackIndex,
      currentTrack,
      isFavorite,
      isSlugFavorite,
      catalogItems,
      queueState,
      orderedQueueItems,
      prevStep,
      nextStep,
      playerScrolledDown,
      setPlayerScrolledDown,
      primeSessionCache,
      playSession,
      syncRouteSession,
      playNextInQueue,
      togglePlay,
      pausePlayback,
      seek,
      selectTrack,
      prevTrack,
      nextTrack,
      navigateWorship,
      skipByTitle,
      jumpToQueueItem,
      setVolume,
      toggleLoop,
      presentationMode,
      setPresentationMode,
      toggleFavorite,
      reshuffleQueue,
      moveQueue,
      reorderQueueSlugs,
      removeQueue,
      startRadio,
      openWorshipContextMenu,
      openChurchModal,
      openPreferencesModal,
      showToast,
    }),
    [
      activeSession,
      audioStreamingReady,
      catalogItems,
      currentTrack,
      currentTrackIndex,
      isFavorite,
      isLooping,
      isPlaying,
      isSlugFavorite,
      jumpToQueueItem,
      moveQueue,
      navigateWorship,
      nextStep,
      nextTrack,
      openChurchModal,
      openPreferencesModal,
      openWorshipContextMenu,
      orderedQueueItems,
      pausePlayback,
      playNextInQueue,
      playSession,
      playerScrolledDown,
      presentationMode,
      prevStep,
      prevTrack,
      primeSessionCache,
      queueState,
      removeQueue,
      reorderQueueSlugs,
      reshuffleQueue,
      seek,
      selectTrack,
      setPresentationMode,
      setVolume,
      showToast,
      skipByTitle,
      startRadio,
      syncRouteSession,
      toggleFavorite,
      toggleLoop,
      togglePlay,
      volume,
    ]
  );

  const hasUpcomingRecados = useMemo(
    () =>
      recadoNowTs === null
        ? false
        : getUpcomingRecados(churchRecados, recadoNowTs).length > 0,
    [churchRecados, recadoNowTs]
  );

  const activeNavTab: 'principal' | 'busca' | 'agenda' | 'radio' | 'conta' =
    calendarOverlayOpen
      ? 'agenda'
      : pathname === '/busca' || pathname?.startsWith('/cantor')
        ? 'busca'
        : pathname === '/radio'
          ? 'radio'
          : pathname === '/conta'
            ? 'conta'
            : 'principal';

  const navTabs: {
    id: 'principal' | 'busca' | 'agenda' | 'radio' | 'conta';
    label: string;
    href: string;
    Icon: typeof Home;
  }[] = hasUpcomingRecados
    ? [
        { id: 'principal', label: 'Principal', href: '/', Icon: Home },
        { id: 'busca', label: 'Busca', href: '/busca', Icon: Search },
        { id: 'agenda', label: 'Agenda', href: '/busca?panel=agenda', Icon: Calendar },
        { id: 'radio', label: 'Rádio', href: '/radio', Icon: Radio },
        { id: 'conta', label: 'Conta', href: '/conta', Icon: User },
      ]
    : [
        { id: 'principal', label: 'Principal', href: '/', Icon: Home },
        { id: 'busca', label: 'Busca', href: '/busca', Icon: Search },
        { id: 'radio', label: 'Rádio', href: '/radio', Icon: Radio },
        { id: 'conta', label: 'Conta', href: '/conta', Icon: User },
      ];

  return (
    <GlobalPlayerContext.Provider value={contextValue}>
      <GlobalPlayerTimeContext.Provider value={timeContextValue}>
      {/* Global persistent <audio> element that NEVER unmounts across navigation */}
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onLoadedMetadata={(e) => {
          const audio = e.currentTarget;
          const d = audio.duration;
          if (Number.isFinite(d) && d > 0) {
            durationRef.current = d;
            setDuration(d);
          }
          if (pendingSeekSecRef.current !== null) {
            const target = Math.min(
              Number.isFinite(d) && d > 0 ? d : 99999,
              Math.max(0, pendingSeekSecRef.current)
            );
            pendingSeekSecRef.current = null;
            audio.currentTime = target;
            currentTimeRef.current = target;
            setCurrentTime(target);
          }
          if (pendingAutoplayRef.current && audio.paused) {
            attemptAudioPlay(audio, activeSessionRef.current || undefined);
          }
        }}
        onLoadedData={(e) => {
          setAudioStreamingReady(true);
          if (pendingAutoplayRef.current && e.currentTarget.paused) {
            attemptAudioPlay(e.currentTarget, activeSessionRef.current || undefined);
          }
        }}
        onCanPlay={(e) => {
          setAudioStreamingReady(true);
          if (pendingAutoplayRef.current && e.currentTarget.paused) {
            pendingAutoplayRef.current = false;
            attemptAudioPlay(e.currentTarget, activeSessionRef.current || undefined);
          }
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          currentTimeRef.current = t;
          setCurrentTime(t);

          const sess = activeSessionRef.current;
          if (sess && !e.currentTarget.paused) {
            const nowMs = Date.now();
            const prev = lastTickTimeRef.current;
            const prevWallMs = lastTickWallMsRef.current;
            if (prev !== null) {
              const delta = t - prev;
              const wallDeltaSec =
                prevWallMs !== null ? Math.max(0, (nowMs - prevWallMs) / 1000) : 1;
              if (
                delta > 0 &&
                wallDeltaSec < 120 &&
                delta <= Math.max(4, wallDeltaSec * 1.6 + 1.5)
              ) {
                unsavedListenSecRef.current += delta;
                unsavedCloudListenSecRef.current += delta;
              }
            }
            lastTickTimeRef.current = t;
            lastTickWallMsRef.current = nowMs;

            const currentDur =
              Number.isFinite(e.currentTarget.duration) &&
              e.currentTarget.duration > 0
                ? e.currentTarget.duration
                : durationRef.current || sess.defaultDurationSec;

            if (isNearEndCompleted(t, currentDur)) {
              if (!completedFlushedRef.current) {
                completedFlushedRef.current = true;
                lastLocalFlushAtRef.current = nowMs;
                flushListeningProgress(true, currentDur);
              } else if (nowMs - lastLocalFlushAtRef.current >= 4000) {
                lastLocalFlushAtRef.current = nowMs;
                flushListeningProgress(false, currentDur);
              }
            } else {
              if (t < Math.max(0, currentDur - 15)) {
                completedFlushedRef.current = false;
              }
              if (nowMs - lastLocalFlushAtRef.current >= 4000) {
                lastLocalFlushAtRef.current = nowMs;
                flushListeningProgress(false, t);
              }
            }
          }
        }}
        onPlay={() => {
          setIsPlaying(true);
          setPinnedWhilePaused(false);
          pendingAutoplayRef.current = false;
          lastTickTimeRef.current = audioRef.current?.currentTime ?? null;
          lastTickWallMsRef.current = Date.now();
        }}
        onPause={() => {
          setIsPlaying(false);
          lastTickTimeRef.current = null;
          lastTickWallMsRef.current = null;
          flushListeningProgress(true);
        }}
        onSeeked={(e) => {
          const t = e.currentTarget.currentTime;
          const sess = activeSessionRef.current;
          currentTimeRef.current = t;
          lastTickTimeRef.current = t;
          lastTickWallMsRef.current = Date.now();
          if (sess) {
            const currentDur =
              Number.isFinite(e.currentTarget.duration) &&
              e.currentTarget.duration > 0
                ? e.currentTarget.duration
                : durationRef.current || sess.defaultDurationSec;
            if (isNearEndCompleted(t, currentDur)) {
              completedFlushedRef.current = true;
            } else if (t < Math.max(0, currentDur - 15)) {
              completedFlushedRef.current = false;
            }
            flushListeningProgress(true, t);
          }
        }}
        onEnded={(e) => {
          lastTickTimeRef.current = null;
          lastTickWallMsRef.current = null;
          completedFlushedRef.current = true;
          const sess = activeSessionRef.current;
          if (sess) {
            const currentDur =
              Number.isFinite(e.currentTarget.duration) &&
              e.currentTarget.duration > 0
                ? e.currentTarget.duration
                : durationRef.current || sess.defaultDurationSec;
            flushListeningProgress(true, currentDur);
          }
          if (!isLoopingRef.current) {
            setIsPlaying(false);
            setPinnedWhilePaused(false);
            handleRandomNextOnEnd();
          }
        }}
        onError={() => {
          if (activeSessionRef.current?.audioSrc) {
            setIsPlaying(false);
            showToast('Não foi possível reproduzir o arquivo de áudio');
          }
        }}
      />

      {children}

      {/* Global Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            role="status"
            className="fixed bottom-[152px] left-1/2 -translate-x-1/2 z-[125] px-4 py-2 rounded-full bg-[#1A1817]/90 backdrop-blur-md border border-white/15 text-white font-sans text-[12px] font-medium shadow-xl whitespace-nowrap pointer-events-none"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Persistent Floating Glassmorphic Bottom Stack (Mini-Player + 4-Tab Nav) */}
      {(isTabRoute || (isPlayerRoute && showMiniPlayerOnCurrentRoute)) && (
        <div className="fixed bottom-3 inset-x-0 z-40 pointer-events-none pb-safe px-3.5 sm:px-4">
          <div className="max-w-[430px] mx-auto flex flex-col gap-2.5">
            {/* PILL 1: Glassmorphic Mini-Player (Only when playing or pinned on mini-player pause) */}
            <AnimatePresence>
              {showMiniPlayerOnCurrentRoute && activeSession && currentTrack && (
                <motion.aside
                  key="global-mini-player"
                  aria-label="Reproduzindo agora"
                  initial={{ opacity: 0, y: 18, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 18, scale: 0.96 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className={`pointer-events-auto relative rounded-full pl-2 pr-3 py-1.5 flex items-center justify-between gap-2.5 overflow-hidden backdrop-blur-2xl backdrop-saturate-150 transition-colors ${
                    isPlayerRoute
                      ? 'bg-[#202326]/78 border border-white/15 shadow-[0_16px_42px_-10px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.14)] text-white'
                      : 'bg-[#F3EFEA]/75 dark:bg-[#1C1917]/78 border border-white/75 dark:border-white/15 shadow-[0_14px_36px_-10px_rgba(26,24,23,0.22),inset_0_1px_1px_rgba(255,255,255,0.85)] dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.12)] text-[#1A1817] dark:text-[#F5F1ED]'
                  }`}
                >
                  {/* Specular liquid-glass inner sheen */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 rounded-full ${
                      isPlayerRoute
                        ? 'bg-[radial-gradient(ellipse_at_50%_30%,rgba(255,255,255,0.12),transparent_68%)]'
                        : 'bg-[radial-gradient(ellipse_at_50%_30%,rgba(255,255,255,0.68),transparent_68%)] dark:bg-[radial-gradient(ellipse_at_50%_30%,rgba(255,255,255,0.09),transparent_68%)]'
                    }`}
                  />

                  {/* Left: Cover + Title/Singer (tap opens full player or scrolls to top) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (isPlayerRoute) {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      } else {
                        router.push(activeSession.href || `/p/${activeSession.slug}`);
                      }
                    }}
                    className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-[13px] overflow-hidden bg-[#191614] shrink-0 shadow-xs ring-1 ring-black/10 dark:ring-white/15">
                      {activeSession.ministry?.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={activeSession.ministry.imageUrl}
                          alt={activeSession.ministry.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Disc3 className="w-5 h-5 text-[#D94E18]" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-sans text-[14px] font-semibold tracking-tight leading-tight truncate">
                        <WorshipTitleText title={currentTrack.title} />
                      </p>
                      <p
                        className={`font-sans text-[12px] leading-tight truncate mt-0.5 ${
                          isPlayerRoute
                            ? 'text-white/70'
                            : 'text-[#5C5550] dark:text-[#A69D95]'
                        }`}
                      >
                        {activeSession.ministry?.name}
                      </p>
                    </div>
                  </button>

                  {/* Right: Play/Pause + FastForward + Orange SkipForward */}
                  <div className="relative z-10 flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePlay('mini')}
                      aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
                      className={`w-10 h-10 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer ${
                        isPlayerRoute
                          ? 'text-white hover:bg-white/10'
                          : 'text-[#1A1817] dark:text-[#F5F1ED] hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      {isPlaying ? (
                        <Pause className="w-[18px] h-[18px] fill-current" />
                      ) : (
                        <Play className="w-[18px] h-[18px] fill-current ml-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={nextTrack}
                      aria-label="Avançar faixa"
                      title="Próxima faixa do louvor"
                      className={`w-10 h-10 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer ${
                        isPlayerRoute
                          ? 'text-white hover:bg-white/10'
                          : 'text-[#1A1817] dark:text-[#F5F1ED] hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <FastForward className="w-[18px] h-[18px] fill-current" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        navigateWorship(1, { navigateToPage: isPlayerRoute })
                      }
                      aria-label="Próximo louvor"
                      title="Próximo louvor"
                      className="w-10 h-10 rounded-full flex items-center justify-center text-[#C2410C] dark:text-[#E85D24] hover:bg-[#C2410C]/10 active:scale-90 transition-transform cursor-pointer"
                    >
                      <SkipForward className="w-[18px] h-[18px] fill-current" />
                    </button>
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>

            {/* PILL 2: Glassmorphic 4-Tab (or 5-Tab with center Church icon when recados exist) Navigation Menu */}
            {isTabRoute && (
              <nav
                aria-label="Navegação principal"
                className={`pointer-events-auto relative grid ${
                  hasUpcomingRecados ? 'grid-cols-5' : 'grid-cols-4'
                } items-center gap-1 p-1.5 rounded-full overflow-hidden bg-[#F3EFEA]/80 dark:bg-[#1C1917]/82 backdrop-blur-xl backdrop-saturate-150 border border-white/75 dark:border-white/15 shadow-[0_14px_38px_-10px_rgba(26,24,23,0.25),inset_0_1px_1px_rgba(255,255,255,0.85)] dark:shadow-[0_18px_42px_-10px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.12)]`}
              >
                {/* Specular liquid-glass inner sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(ellipse_at_50%_25%,rgba(255,255,255,0.7),transparent_70%)] dark:bg-[radial-gradient(ellipse_at_50%_25%,rgba(255,255,255,0.08),transparent_70%)]"
                />

                {navTabs.map((tab) => {
                  const isActive = activeNavTab === tab.id;
                  const Icon = tab.Icon;

                  const content = (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="rec-nav-active-pill"
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded-full bg-white/70 dark:bg-white/12 border border-[#C2410C]/15 dark:border-[#E85D24]/25 shadow-[0_2px_10px_-2px_rgba(194,65,12,0.18)]"
                        />
                      )}
                      <Icon
                        className={`relative z-10 w-[20px] h-[20px] transition-colors ${
                          isActive
                            ? 'text-[#C2410C] dark:text-[#E85D24]'
                            : 'text-[#24211F] dark:text-[#D5CFC9]'
                        } ${tab.id === 'principal' && isActive ? 'fill-[#C2410C] dark:fill-[#E85D24]' : ''}`}
                        strokeWidth={isActive ? 2.2 : 1.9}
                      />
                      <span
                        className={`relative z-10 font-sans text-[10.5px] sm:text-[11px] leading-none tracking-tight ${
                          isActive
                            ? 'font-semibold text-[#C2410C] dark:text-[#E85D24]'
                            : 'font-medium text-[#24211F] dark:text-[#D5CFC9]'
                        }`}
                      >
                        {tab.label}
                      </span>
                    </>
                  );

                  if (tab.id === 'agenda') {
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCalendarOverlayOpen(true)}
                        aria-label="Semana da Igreja"
                        className="relative z-10 min-h-[50px] rounded-full flex flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {content}
                      </button>
                    );
                  }

                  if (tab.id === 'radio') {
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={startRadio}
                        className="relative z-10 min-h-[50px] rounded-full flex flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {content}
                      </button>
                    );
                  }

                  return (
                    <Link
                      key={tab.id}
                      href={tab.href}
                      onClick={() => {
                        setCalendarOverlayOpen(false);
                        if (tab.id === 'busca') {
                          window.dispatchEvent(new Event('rec-music-reset-search'));
                        }
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className="relative z-10 min-h-[50px] rounded-full flex flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 transition-colors whitespace-nowrap"
                    >
                      {content}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>
        </div>
      )}

      {/* Long-Press Context Menu Overlay (Favoritar / Tocar em seguida) */}
      <AnimatePresence>
        {contextMenuSession && (
          <motion.div
            key="worship-longpress-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Opções do louvor"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setContextMenuSession(null)}
            className="fixed inset-0 z-[130] bg-black/55 backdrop-blur-md flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[336px] flex flex-col gap-3"
            >
              {/* Card superior com capa, título com '+' laranja, cantor e duração */}
              <div className="rounded-[24px] bg-[#F3EFEA]/92 dark:bg-[#221E1C]/94 backdrop-blur-xl border border-white/60 dark:border-white/15 p-3.5 shadow-2xl flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#191614] shrink-0">
                  {contextMenuSession.ministry?.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={contextMenuSession.ministry.imageUrl}
                      alt={contextMenuSession.ministry.name}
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
                  <p className="font-sans text-[13.5px] font-bold uppercase text-[#1A1817] dark:text-[#F5F1ED] truncate leading-tight">
                    <WorshipTitleParts parts={contextMenuSession.titleParts} />
                  </p>
                  <p className="font-sans text-[12px] text-[#5C5550] dark:text-[#A69D95] truncate mt-0.5 tabular-nums">
                    {contextMenuSession.ministry?.name} ·{' '}
                    {formatTime(contextMenuSession.defaultDurationSec)}
                  </p>
                </div>
              </div>

              {/* Card inferior com opções: Favoritar & Tocar em seguida */}
              <div className="rounded-[24px] bg-[#F3EFEA]/94 dark:bg-[#221E1C]/95 backdrop-blur-xl border border-white/60 dark:border-white/15 shadow-2xl overflow-hidden divide-y divide-black/10 dark:divide-white/10">
                <button
                  type="button"
                  onClick={() => {
                    const target = contextMenuSession;
                    setContextMenuSession(null);
                    void toggleFavorite(target);
                  }}
                  className="w-full min-h-[54px] px-5 flex items-center justify-between gap-3 text-left text-[15px] font-medium text-[#1A1817] dark:text-[#F5F1ED] hover:bg-black/5 dark:hover:bg-white/10 active:bg-black/10 transition-colors cursor-pointer"
                >
                  <span>
                    {isSlugFavorite(contextMenuSession.slug)
                      ? 'Remover dos favoritos'
                      : 'Favoritar'}
                  </span>
                  <Star
                    className={`w-5 h-5 ${
                      isSlugFavorite(contextMenuSession.slug)
                        ? 'fill-[#D94E18] text-[#D94E18]'
                        : 'text-[#1A1817]/75 dark:text-[#F5F1ED]/80'
                    }`}
                    strokeWidth={1.9}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = contextMenuSession;
                    setContextMenuSession(null);
                    playNextInQueue(target);
                  }}
                  className="w-full min-h-[54px] px-5 flex items-center justify-between gap-3 text-left text-[15px] font-medium text-[#1A1817] dark:text-[#F5F1ED] hover:bg-black/5 dark:hover:bg-white/10 active:bg-black/10 transition-colors cursor-pointer"
                >
                  <span>Tocar em seguida</span>
                  <ListPlus className="w-5 h-5 text-[#D94E18]" strokeWidth={2.1} />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Church Info Modal (opened from top header Logo or REC MUSIC on any page) */}
      <AnimatePresence>
        {churchModalOpen && (
          <motion.div
            key="global-church-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-church-modal-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setChurchModalOpen(false)}
            className="fixed inset-0 z-[170] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white dark:bg-[#191614] rounded-t-3xl sm:rounded-3xl border border-outline/60 dark:border-[#2C2622] p-5 pb-safe shadow-2xl"
            >
              <div className="w-10 h-1 rounded-full bg-outline dark:bg-[#3A332E] mx-auto mb-4 sm:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ChurchLogoBadge sizeClass="w-12 h-12" />
                  <div>
                    <span className="font-condensed text-[11px] uppercase tracking-widest text-secondary dark:text-[#E85D24] font-bold">
                      MINISTÉRIO DE LOUVOR
                    </span>
                    <h2
                      id="global-church-modal-title"
                      className="font-sans text-[18px] font-bold text-on-surface dark:text-[#F5F1ED] leading-tight mt-0.5"
                    >
                      Igreja Reviver Em Cristo
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setChurchModalOpen(false)}
                  aria-label="Fechar"
                  className="w-10 h-10 -mr-1 -mt-1 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:bg-surface-container-low dark:hover:bg-[#221D1A] cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 flex flex-col gap-3 text-[13.5px] text-on-surface-variant dark:text-[#A69D95] leading-relaxed">
                <p>
                  A{' '}
                  <strong className="text-on-surface dark:text-[#F5F1ED]">
                    Igreja Reviver Em Cristo
                  </strong>{' '}
                  é uma comunidade cristã dedicada à adoração genuína, ao ensino da Palavra e ao avivamento, presente em várias unidades.
                </p>
                <p>
                  O{' '}
                  <strong className="text-on-surface dark:text-[#F5F1ED]">
                    REC Music
                  </strong>{' '}
                  reúne os momentos de louvor capturados ao vivo em nossos cultos para que toda a igreja possa reviver cada canção, acompanhar as letras e continuar adorando ao longo da semana.
                </p>

                <div className="flex items-center gap-2 text-[12px] font-medium text-on-surface dark:text-[#F5F1ED] bg-surface-container-low dark:bg-[#221D1A] rounded-xl px-3.5 py-2.5 border border-outline/40 dark:border-[#2C2622]">
                  <MapPin className="w-4 h-4 text-secondary dark:text-[#E85D24] shrink-0" />
                  <span>
                    Várias unidades — procure a igreja mais próxima de você pelo nosso Instagram
                  </span>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2.5">
                <a
                  href={CHURCH_INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 h-11 rounded-full bg-secondary dark:bg-[#D94E18] text-white font-condensed text-[12px] tracking-wider uppercase font-semibold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all"
                >
                  <Instagram className="w-4 h-4" />
                  <span>Instagram @recalagoas</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  type="button"
                  onClick={() => setChurchModalOpen(false)}
                  className="h-11 px-4 rounded-full bg-surface-container-low dark:bg-[#221D1A] text-on-surface dark:text-[#F5F1ED] border border-outline/60 dark:border-[#2C2622] font-condensed text-[12px] tracking-wider uppercase font-semibold cursor-pointer hover:bg-surface-container transition-colors"
                >
                  Fechar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Radio Tuning Wave Transition Overlay */}
      <AnimatePresence>
        {radioTuningLabel && (
          <motion.div
            key="radio-tuning-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-[150] bg-[#0F0D0C]/92 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-white text-center"
          >
            <div className="relative flex items-center justify-center mb-6">
              <span className="absolute w-28 h-28 rounded-full border border-[#E85D24]/40 animate-ping" />
              <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-[#FF7A45] to-[#C2410C] flex items-center justify-center shadow-[0_18px_50px_-8px_rgba(232,93,36,0.7)]">
                <Radio className="w-9 h-9 text-white" />
              </div>
            </div>

            <span className="font-condensed text-[11px] uppercase tracking-[0.2em] text-[#FF8A5B] font-bold">
              Rádio REC Music
            </span>
            <p className="font-display text-[26px] sm:text-[32px] uppercase tracking-wide mt-1 max-w-md [text-wrap:balance]">
              {radioTuningLabel}
            </p>

            <div className="mt-5 h-9 flex items-end gap-1.5" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                <span
                  key={idx}
                  className="w-1.5 h-8 rounded-full bg-[#FF8A5B] animate-rec-radio-wave"
                  style={{ animationDelay: `${idx * 0.09}s` }}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* First-visit onboarding modal (name + preferred singers) */}
      <FirstVisitOnboardingModal
        catalogItems={catalogItems}
        disabled={isAdminRoute}
        forceOpen={preferencesModalOpen}
        onClose={() => setPreferencesModalOpen(false)}
      />

      {/* Church Calendar ("Semana da Igreja") overlay triggered by the center Calendar icon in the dock */}
      <AnimatePresence>
        {calendarOverlayOpen && (
          <ChurchCalendarOverlay
            recados={churchRecados}
            onOpenChurchInfo={openChurchModal}
            onClose={() => setCalendarOverlayOpen(false)}
            onSelectRecado={(selected) => {
              setCalendarOverlayOpen(false);
              setActiveNoticeBanner({
                recado: selected,
                unlimited: true,
              });
            }}
          />
        )}
      </AnimatePresence>

      {/* Full-screen Church Notice / Recado banner (once per day before first song) */}
      <AnimatePresence>
        {activeNoticeBanner && (
          <ChurchNoticeBanner
            key={activeNoticeBanner.recado.id}
            recado={activeNoticeBanner.recado}
            allRecados={churchRecados}
            unlimited={activeNoticeBanner.unlimited}
            onOpenChurchInfo={openChurchModal}
            onDismiss={handleDismissNoticeBanner}
            onPlayTargetPlaylist={handlePlayNoticePlaylist}
          />
        )}
      </AnimatePresence>
      </GlobalPlayerTimeContext.Provider>
    </GlobalPlayerContext.Provider>
  );
}
