'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
  useSyncExternalStore,
} from 'react';
import {
  LogOut,
  ListMusic,
  Heart,
  SkipBack,
  Rewind,
  Play,
  Pause,
  FastForward,
  SkipForward,
  Youtube,
  PenTool,
  Disc3,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  WorshipSession,
  MedleyTrack,
  formatTime,
  formatBrandName,
} from '@/lib/worship-data';
import {
  PRESENTATION_THEMES,
  resolveThemeIndexForSession,
} from '@/lib/presentation-themes';
import {
  getFullscreenElement,
  requestAppFullscreen,
  exitAppFullscreen,
  readPresentationFullscreenPref,
  writePresentationFullscreenPref,
  subscribeFullscreenChange,
} from '@/lib/fullscreen-pref';

interface PresentationModeOverlayProps {
  open: boolean;
  onClose: () => void;
  session: WorshipSession;
  tracks: MedleyTrack[];
  currentTrack: MedleyTrack;
  currentTrackIndex: number;
  isPlaying: boolean;
  isFavorite: boolean;
  currentTime: number;
  duration: number;
  computedRelativeDate: string;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onPrevWorship: () => void;
  onNextWorship: () => void;
  onSelectTrack: (track: MedleyTrack) => void;
  onOpenQueue: () => void;
  onToggleFavorite: () => void;
  onSeek?: (timeSec: number) => void;
}

const PRES_THEME_SESSION_KEY = 'rec-music-pres-theme-state-v2';
const PRES_THEME_CHANGE_EVENT = 'rec-music-pres-theme-change-v2';

function subscribePresTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(PRES_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(PRES_THEME_CHANGE_EVENT, callback);
  };
}

function buildStanzas(rawLines: string[]): string[][] {
  const stanzas: string[][] = [];
  let current: string[] = [];

  for (const raw of rawLines) {
    const line = raw.trim();
    if (!line || line === '-' || line === '—') {
      if (current.length > 0) {
        stanzas.push(current);
        current = [];
      }
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) {
    stanzas.push(current);
  }
  return stanzas;
}

const CURSOR_HIDE_DELAY_MS = 4000;
const TOP_BAR_HIDE_DELAY_MS = 5 * 60 * 1000; // 5 minutos sem mexer o cursor/mouse

function splitLyricsIntoColumns(stanzas: string[][]): string[][][] {
  if (stanzas.length === 0) return [];

  const totalLines = stanzas.reduce((sum, st) => sum + st.length, 0);
  const totalChars = stanzas.reduce(
    (sum, st) => sum + st.reduce((s, line) => s + line.length, 0),
    0
  );
  const estimatedVisualLines = stanzas.reduce(
    (sum, st) =>
      sum + st.reduce((s, line) => s + Math.max(1, Math.ceil(line.length / 44)), 0),
    0
  );

  // Short and medium songs stay in 1 balanced centered column with proportional font size
  if (
    (totalLines <= 12 && totalChars <= 520) ||
    (totalLines <= 14 && estimatedVisualLines <= 15)
  ) {
    return [stanzas];
  }

  // Try splitting on existing stanza breaks if it produces a balanced 2-column split
  if (stanzas.length >= 2) {
    let bestSplitIdx = -1;
    let bestDiff = Infinity;
    let acc = 0;

    for (let i = 0; i < stanzas.length - 1; i++) {
      acc += stanzas[i].length;
      const rem = totalLines - acc;
      const diff = Math.abs(acc - rem);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSplitIdx = i + 1;
      }
    }

    if (
      bestSplitIdx > 0 &&
      bestSplitIdx < stanzas.length &&
      bestDiff <= Math.max(3, Math.ceil(totalLines * 0.3))
    ) {
      const left = stanzas.slice(0, bestSplitIdx);
      const right = stanzas.slice(bestSplitIdx);
      if (left.length > 0 && right.length > 0) {
        return [left, right];
      }
    }
  }

  // Fallback for single-stanza or unevenly grouped extensive lyrics:
  // balance evenly while preserving stanza groupings inside each column
  const flatItems: { text: string; stanzaIdx: number }[] = [];
  stanzas.forEach((st, sIdx) => {
    st.forEach((line) => {
      flatItems.push({ text: line, stanzaIdx: sIdx });
    });
  });

  const targetCount = Math.ceil(flatItems.length / 2);
  const leftItems = flatItems.slice(0, targetCount);
  const rightItems = flatItems.slice(targetCount);

  const regroup = (items: { text: string; stanzaIdx: number }[]): string[][] => {
    const grouped: string[][] = [];
    let currentStanzaIdx = -1;
    for (const item of items) {
      if (item.stanzaIdx !== currentStanzaIdx || grouped.length === 0) {
        grouped.push([item.text]);
        currentStanzaIdx = item.stanzaIdx;
      } else {
        grouped[grouped.length - 1].push(item.text);
      }
    }
    return grouped;
  };

  const col1 = regroup(leftItems);
  const col2 = regroup(rightItems);
  return col2.length > 0 ? [col1, col2] : [col1];
}

export default function PresentationModeOverlay({
  open,
  onClose,
  session,
  tracks,
  currentTrack,
  currentTrackIndex,
  isPlaying,
  isFavorite,
  currentTime,
  duration,
  computedRelativeDate,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onPrevWorship,
  onNextWorship,
  onSelectTrack,
  onOpenQueue,
  onToggleFavorite,
  onSeek,
}: PresentationModeOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const lyricsContentRef = useRef<HTMLDivElement>(null);

  const [cursorIdle, setCursorIdle] = useState(false);
  const [topBarHidden, setTopBarHidden] = useState(false);
  const [infoMode, setInfoMode] = useState<'normal' | 'channel' | 'composer'>('normal');
  const [swappedSides, setSwappedSides] = useState(false);
  const [layoutFading, setLayoutFading] = useState(false);
  const [completedIntroKey, setCompletedIntroKey] = useState('');

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const topBarTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null);
  const wasBrowserFullscreenRef = useRef(false);

  const isBrowserFullscreen = useSyncExternalStore(
    subscribeFullscreenChange,
    () => Boolean(getFullscreenElement()),
    () => false
  );

  // Sync persistent fullscreen across worship page transitions until user disables it
  useEffect(() => {
    if (!open) return;

    if (getFullscreenElement()) {
      wasBrowserFullscreenRef.current = true;
    }

    let cleanupGesture: (() => void) | null = null;
    if (readPresentationFullscreenPref()) {
      writePresentationFullscreenPref(true);
      if (!getFullscreenElement()) {
        void requestAppFullscreen().then((entered) => {
          if (entered) {
            wasBrowserFullscreenRef.current = true;
            return;
          }
          const retryOnGesture = () => {
            if (!readPresentationFullscreenPref() || getFullscreenElement()) {
              cleanupGesture?.();
              return;
            }
            void requestAppFullscreen().then((ok) => {
              if (ok) {
                wasBrowserFullscreenRef.current = true;
                cleanupGesture?.();
              }
            });
          };
          window.addEventListener('pointerdown', retryOnGesture, { capture: true });
          window.addEventListener('keydown', retryOnGesture, { capture: true });
          cleanupGesture = () => {
            window.removeEventListener('pointerdown', retryOnGesture, { capture: true });
            window.removeEventListener('keydown', retryOnGesture, { capture: true });
          };
        });
      }
    }

    const onFsChange = () => {
      const active = Boolean(getFullscreenElement());
      if (active) {
        wasBrowserFullscreenRef.current = true;
      } else if (wasBrowserFullscreenRef.current) {
        wasBrowserFullscreenRef.current = false;
        writePresentationFullscreenPref(false);
      }
    };

    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    document.addEventListener('mozfullscreenchange', onFsChange);
    document.addEventListener('MSFullscreenChange', onFsChange);

    return () => {
      cleanupGesture?.();
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      document.removeEventListener('mozfullscreenchange', onFsChange);
      document.removeEventListener('MSFullscreenChange', onFsChange);
    };
  }, [open, session.slug]);

  const handleToggleFullscreen = useCallback(async () => {
    if (getFullscreenElement()) {
      wasBrowserFullscreenRef.current = false;
      writePresentationFullscreenPref(false);
      await exitAppFullscreen();
    } else {
      writePresentationFullscreenPref(true);
      const entered = await requestAppFullscreen();
      if (entered) {
        wasBrowserFullscreenRef.current = true;
      }
    }
  }, []);

  // Rotate background gradient per worship session
  useEffect(() => {
    if (!open) return;
    resolveThemeIndexForSession(session.slug);
    window.dispatchEvent(new Event(PRES_THEME_CHANGE_EVENT));
  }, [open, session.slug]);

  const getThemeIndexSnapshot = useCallback((): number => {
    try {
      const raw = sessionStorage.getItem(PRES_THEME_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { index?: number };
        if (typeof parsed.index === 'number') {
          const total = PRESENTATION_THEMES.length;
          return ((parsed.index % total) + total) % total;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return 0;
  }, []);

  const activeThemeIdx = useSyncExternalStore(
    subscribePresTheme,
    getThemeIndexSnapshot,
    () => 0
  );
  const activeTheme =
    PRESENTATION_THEMES[activeThemeIdx] || PRESENTATION_THEMES[0];

  // Phase 1 (5s Intro Transition) triggers on entering presentation mode and every track switch inside a worship
  const trackTransitionKey = open ? `${session.slug}::${currentTrack.id}` : '';
  const phase: 'intro' | 'stage' =
    open && trackTransitionKey && completedIntroKey !== trackTransitionKey
      ? 'intro'
      : 'stage';

  useEffect(() => {
    if (!open || !trackTransitionKey) {
      const resetTimer = setTimeout(() => {
        setCompletedIntroKey('');
      }, 0);
      return () => clearTimeout(resetTimer);
    }

    const introTimer = setTimeout(() => {
      setCompletedIntroKey(trackTransitionKey);
    }, 5000);

    return () => clearTimeout(introTimer);
  }, [open, trackTransitionKey]);

  // Reset to Normal spotlight (40s) at the start of every song/open
  useEffect(() => {
    if (!open || !trackTransitionKey) return;
    const resetModeTimer = setTimeout(() => {
      setInfoMode('normal');
    }, 0);
    return () => clearTimeout(resetModeTimer);
  }, [open, trackTransitionKey]);

  // Cycle info spotlight only during active stage:
  // Normal (quem está cantando) 40s -> Canal Oficial 20s -> Compositor 20s -> Normal 40s
  useEffect(() => {
    if (!open || phase !== 'stage') return;
    const delayMs = infoMode === 'normal' ? 40000 : 20000;
    const nextMode: 'normal' | 'channel' | 'composer' =
      infoMode === 'normal'
        ? 'channel'
        : infoMode === 'channel'
          ? 'composer'
          : 'normal';

    const modeTimer = setTimeout(() => {
      setInfoMode(nextMode);
    }, delayMs);

    return () => clearTimeout(modeTimer);
  }, [open, phase, infoMode]);

  // Every 60s swap Left/Right columns (Lyrics <-> Info)
  useEffect(() => {
    if (!open) return;
    let swapFadeTimer: ReturnType<typeof setTimeout> | null = null;

    const resetInit = setTimeout(() => {
      setSwappedSides(false);
      setLayoutFading(false);
    }, 0);

    const swapInterval = setInterval(() => {
      setLayoutFading(true);
      swapFadeTimer = setTimeout(() => {
        setSwappedSides((prev) => !prev);
        setLayoutFading(false);
      }, 280);
    }, 60000);

    return () => {
      clearTimeout(resetInit);
      clearInterval(swapInterval);
      if (swapFadeTimer) clearTimeout(swapFadeTimer);
    };
  }, [open]);

  // Cursor hides after 4s of inactivity; top bar hides after 5min idle & returns on mouse/key activity
  useEffect(() => {
    if (!open) return;

    const resetIdle = () => {
      setCursorIdle(false);
      setTopBarHidden(false);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (topBarTimerRef.current) clearTimeout(topBarTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        setCursorIdle(true);
      }, CURSOR_HIDE_DELAY_MS);
      topBarTimerRef.current = setTimeout(() => {
        setTopBarHidden(true);
      }, TOP_BAR_HIDE_DELAY_MS);
    };

    const onPointerMotion = (e: MouseEvent) => {
      const prev = lastMousePosRef.current;
      if (prev && prev.x === e.clientX && prev.y === e.clientY) {
        return;
      }
      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
      resetIdle();
    };

    const startIdle = setTimeout(resetIdle, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      resetIdle();
      if (e.key === 'Escape') {
        if (getFullscreenElement()) {
          wasBrowserFullscreenRef.current = false;
          writePresentationFullscreenPref(false);
          void exitAppFullscreen();
        } else {
          onClose();
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        onTogglePlay();
      }
    };

    window.addEventListener('mousemove', onPointerMotion, { passive: true });
    window.addEventListener('mousedown', resetIdle, { passive: true });
    window.addEventListener('touchstart', resetIdle, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimeout(startIdle);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (topBarTimerRef.current) clearTimeout(topBarTimerRef.current);
      window.removeEventListener('mousemove', onPointerMotion);
      window.removeEventListener('mousedown', resetIdle);
      window.removeEventListener('touchstart', resetIdle);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, onTogglePlay]);

  // Keep TV/PC screen awake via Wake Lock API
  useEffect(() => {
    if (!open) return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    let cancelled = false;

    const requestLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: {
            request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
          };
        };
        if (nav.wakeLock && !cancelled) {
          wakeLock = await nav.wakeLock.request('screen');
        }
      } catch {
        // Ignore if unsupported
      }
    };

    requestLock();
    const onVis = () => {
      if (document.visibilityState === 'visible') requestLock();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      if (wakeLock) wakeLock.release().catch(() => {});
    };
  }, [open]);

  // Parse stanzas cleanly (treating "-" lines as natural verse spacing)
  const stanzas = useMemo(
    () => buildStanzas(currentTrack.lyrics || []),
    [currentTrack.lyrics]
  );

  const totalLyricLines = useMemo(
    () => stanzas.reduce((sum, st) => sum + st.length, 0),
    [stanzas]
  );

  // Split extensive lyrics cleanly into 2 balanced columns so font stays large & easy to read on TV
  const stanzaColumns = useMemo(
    () => splitLyricsIntoColumns(stanzas),
    [stanzas]
  );

  const lockedMetricsRef = useRef<{
    trackId: string;
    viewportKey: string;
    fontSize: number;
    lineHeight: number;
    stanzaGap: number;
    lineGap: number;
  } | null>(null);

  // Auto-scale lyrics font size once per track + viewport size so swapping sides NEVER resizes lyrics
  useLayoutEffect(() => {
    if (!open || phase !== 'stage') return;
    const boxEl = lyricsContainerRef.current;
    const contentEl = lyricsContentRef.current;
    if (!boxEl || !contentEl) return;

    const applyTypography = (
      fs: number,
      lineHeight: number,
      stanzaGap: number,
      lineGap: number
    ) => {
      contentEl.style.fontSize = `${fs}px`;
      contentEl.style.lineHeight = String(lineHeight);

      const colEls = contentEl.querySelectorAll<HTMLElement>('[data-lyric-col="true"]');
      colEls.forEach((col) => {
        col.style.rowGap = `${stanzaGap}px`;
      });
      const stanzaEls = contentEl.querySelectorAll<HTMLElement>('[data-lyric-stanza="true"]');
      stanzaEls.forEach((st) => {
        st.style.rowGap = `${lineGap}px`;
      });
    };

    const fitLyrics = () => {
      if (totalLyricLines === 0) return;

      const viewportKey = `${window.innerWidth}x${window.innerHeight}`;
      const cached = lockedMetricsRef.current;
      if (
        cached &&
        cached.trackId === currentTrack.id &&
        cached.viewportKey === viewportKey
      ) {
        applyTypography(
          cached.fontSize,
          cached.lineHeight,
          cached.stanzaGap,
          cached.lineGap
        );
        return;
      }

      const style = window.getComputedStyle(boxEl);
      const padY =
        parseFloat(style.paddingTop || '0') +
        parseFloat(style.paddingBottom || '0');
      const padX =
        parseFloat(style.paddingLeft || '0') +
        parseFloat(style.paddingRight || '0');
      // Reserve 34px inside box for the composer label directly below lyrics
      const availH = Math.max(160, boxEl.clientHeight - padY - 34);
      const availW = Math.max(220, boxEl.clientWidth - padX);

      const isTwoCols = stanzaColumns.length > 1;
      const linesPerCol = isTwoCols
        ? Math.ceil(totalLyricLines / 2)
        : totalLyricLines;

      // Scale font ceiling proportionally to line count and available width so short/medium lyrics fill the TV space gracefully
      const heightGuidedCeiling =
        linesPerCol <= 6
          ? 56
          : linesPerCol <= 9
            ? 46
            : linesPerCol <= 12
              ? 38
              : linesPerCol <= 16
                ? 32
                : 26;
      const maxFont = isTwoCols ? Math.min(34, heightGuidedCeiling) : heightGuidedCeiling;
      const minFont = 13;

      for (let fs = maxFont; fs >= minFont; fs -= 0.5) {
        const lineHeight = fs >= 36 ? 1.24 : fs >= 24 ? 1.22 : 1.18;
        const stanzaGap = fs >= 32 ? 20 : fs >= 22 ? 14 : 10;
        const lineGap = fs >= 32 ? 7 : fs >= 22 ? 5 : 3;

        applyTypography(fs, lineHeight, stanzaGap, lineGap);

        if (contentEl.scrollHeight <= availH && contentEl.scrollWidth <= availW) {
          lockedMetricsRef.current = {
            trackId: currentTrack.id,
            viewportKey,
            fontSize: fs,
            lineHeight,
            stanzaGap,
            lineGap,
          };
          return;
        }
      }

      applyTypography(minFont, 1.16, 9, 3);
      lockedMetricsRef.current = {
        trackId: currentTrack.id,
        viewportKey,
        fontSize: minFont,
        lineHeight: 1.16,
        stanzaGap: 9,
        lineGap: 3,
      };
    };

    fitLyrics();
    const raf = requestAnimationFrame(fitLyrics);
    window.addEventListener('resize', fitLyrics);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fitLyrics);
    };
  }, [open, phase, currentTrack.id, totalLyricLines, stanzaColumns.length]);

  if (!open) return null;

  const safeDuration = Math.max(1, duration || session.defaultDurationSec || 1);
  const overallProgressPct = Math.max(
    0,
    Math.min(100, (currentTime / safeDuration) * 100)
  );

  const brandLabel = formatBrandName(session.headerBrand) || 'REC Music';
  const singerName = session.ministry?.name?.trim() || brandLabel;
  const singerCoverUrl =
    session.ministry?.imageUrl || session.styleCategory?.imageUrl || '';
  const channelThumbUrl =
    session.videoBroadcast?.thumbnailUrl || session.ministry?.imageUrl || '';
  const styleCoverUrl =
    session.styleCategory?.imageUrl || session.ministry?.imageUrl || '';
  const dateDisplayText = `${
    computedRelativeDate || session.recordedRelative || 'Ao vivo'
  } • ${session.recordedDate}`;

  const handleExit = () => {
    wasBrowserFullscreenRef.current = false;
    writePresentationFullscreenPref(false);
    if (getFullscreenElement()) {
      void exitAppFullscreen();
    }
    onClose();
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Modo Apresentação para TV"
      style={{
        backgroundColor: activeTheme.baseColor,
        color: activeTheme.textPrimary,
      }}
      className={`fixed inset-0 z-[100] overflow-hidden select-none flex flex-col transition-colors duration-1000 ${
        cursorIdle ? 'cursor-none' : 'cursor-default'
      }`}
    >
      {/* FUNDO ANIMADO LEVE PARA TV (GRADIENTES RADIAIS NATIVOS EM GPU, SEM BLUR PESADO NEM SVG NOISE) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        {activeTheme.blobs.map((blob, i) => (
          <motion.div
            key={`${activeTheme.id}-blob-${i}`}
            style={{ background: blob.gradient }}
            className={`absolute ${blob.positionClass} ${blob.sizeClass} rounded-full will-change-transform`}
            animate={{
              x: blob.moveX,
              y: blob.moveY,
              scale: blob.scale,
            }}
            transition={{
              duration: blob.durationSec,
              repeat: Infinity,
              repeatType: 'mirror',
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>

      {/* TRANSIÇÃO ENTRE AS 3 PARTES: APRESENTAÇÃO 5s (FADE IN / FADE OUT) <-> MENU SUPERIOR + PALCO DA LETRA */}
      <AnimatePresence mode="wait">
        {phase === 'intro' ? (
          /* PARTE 1: APRESENTAÇÃO & TRANSIÇÃO DE 5 SEGUNDOS */
          <motion.div
            key={`intro-${currentTrack.id}`}
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.01 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-20 flex-1 w-full h-full flex items-center justify-center px-8 sm:px-14"
          >
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-center">
              <h1
                style={{ color: activeTheme.textPrimary }}
                className="font-sans text-[28px] sm:text-[38px] lg:text-[46px] font-black uppercase tracking-tight leading-none"
              >
                {currentTrack.title}
              </h1>

              <span
                aria-hidden="true"
                style={{ backgroundColor: activeTheme.textSubtle }}
                className="hidden sm:inline-block w-[1.5px] h-9 rounded-full"
              />

              <span
                style={{ color: activeTheme.textMuted }}
                className="font-sans text-[19px] sm:text-[24px] lg:text-[28px] font-normal tracking-tight leading-none"
              >
                {session.badgeLabel}
              </span>
            </div>
          </motion.div>
        ) : (
          /* PARTE 2 & 3: PLAYER SUPERIOR + CAPA/INFOS + LETRA COM TROCA DE LADO & CONTEÚDO */
          <motion.div
            key={`stage-${currentTrack.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-20 flex-1 h-full w-full flex flex-col justify-center px-6 sm:px-10 lg:px-14 pt-16 pb-6 overflow-hidden"
          >
            {/* MENU SUPERIOR FLUTUANTE HARMONIZADO COM O FUNDO (OCULTA APÓS 5 MIN SEM MEXER O MOUSE) */}
            <header
              className={`fixed top-5 sm:top-6 inset-x-0 z-30 flex justify-center px-4 pointer-events-none transition-all duration-500 ${
                topBarHidden ? 'opacity-0 -translate-y-4' : 'opacity-100 translate-y-0'
              }`}
            >
              <div
                style={{
                  backgroundColor: activeTheme.topBarBg,
                  borderColor: activeTheme.topBarBorder,
                }}
                className={`max-w-full rounded-full border px-2.5 sm:px-3.5 py-2 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.55)] flex items-center gap-2 sm:gap-3 ${
                  topBarHidden ? 'pointer-events-none' : 'pointer-events-auto'
                }`}
              >
                {/* Botões Esquerda: Sair, Fila Aleatória, Curtir */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleExit}
                    aria-label="Sair do modo apresentação"
                    title="Sair do modo apresentação"
                    style={{
                      backgroundColor: activeTheme.controlBtnBg,
                      color: activeTheme.accent,
                    }}
                    className="w-9 h-9 rounded-full flex items-center justify-center hover:brightness-125 active:scale-95 transition-all cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 rotate-180" />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenQueue}
                    aria-label="Lista de reprodução"
                    title="Lista de reprodução"
                    style={{
                      backgroundColor: activeTheme.controlBtnBg,
                      color: activeTheme.textMuted,
                    }}
                    className="w-9 h-9 rounded-full flex items-center justify-center hover:brightness-125 active:scale-95 transition-all cursor-pointer"
                  >
                    <ListMusic className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onToggleFavorite}
                    aria-label={isFavorite ? 'Remover dos favoritos' : 'Curtir louvor'}
                    title={isFavorite ? 'Favoritado' : 'Curtir louvor'}
                    style={{
                      backgroundColor: isFavorite
                        ? activeTheme.badgeBg
                        : activeTheme.controlBtnBg,
                      color: isFavorite ? activeTheme.accent : activeTheme.textMuted,
                    }}
                    className="w-9 h-9 rounded-full flex items-center justify-center hover:brightness-125 active:scale-95 transition-all cursor-pointer"
                  >
                    <Heart
                      className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleFullscreen()}
                    aria-label={isBrowserFullscreen ? 'Sair da tela cheia' : 'Ativar tela cheia'}
                    title={isBrowserFullscreen ? 'Desativar tela cheia' : 'Ativar tela cheia'}
                    style={{
                      backgroundColor: isBrowserFullscreen
                        ? activeTheme.badgeBg
                        : activeTheme.controlBtnBg,
                      color: isBrowserFullscreen ? activeTheme.accent : activeTheme.textMuted,
                    }}
                    className="w-9 h-9 rounded-full flex items-center justify-center hover:brightness-125 active:scale-95 transition-all cursor-pointer"
                  >
                    {isBrowserFullscreen ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Centro: Indicação dos Louvores do Medley + Barra Fina de Progresso Geral */}
                <div
                  style={{ backgroundColor: activeTheme.trayBg }}
                  className="relative rounded-full px-3 sm:px-4 py-1.5 min-w-0 max-w-[44vw] lg:max-w-[540px] overflow-hidden"
                >
                  <div className="flex items-center gap-1.5 sm:gap-2.5 overflow-x-auto no-scrollbar">
                    {tracks.length > 0 ? (
                      tracks.map((tr, idx) => {
                        const isActive = idx === currentTrackIndex;
                        return (
                          <div
                            key={tr.id}
                            className="flex items-center gap-1.5 sm:gap-2.5 shrink-0"
                          >
                            {idx > 0 && (
                              <span
                                aria-hidden="true"
                                style={{ color: activeTheme.textSubtle }}
                                className="text-[10px]"
                              >
                                •
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectTrack(tr)}
                              style={
                                isActive
                                  ? {
                                      backgroundColor: activeTheme.activeTrackBg,
                                      color: activeTheme.textPrimary,
                                    }
                                  : {
                                      color: activeTheme.textSubtle,
                                    }
                              }
                              className={`font-sans text-[10.5px] sm:text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                                isActive
                                  ? 'font-bold shadow-xs'
                                  : 'font-semibold hover:opacity-90'
                              }`}
                            >
                              {tr.title}
                            </button>
                          </div>
                        );
                      })
                    ) : (
                      <span
                        style={{ color: activeTheme.textPrimary }}
                        className="font-sans text-[11px] uppercase tracking-wider font-bold px-2"
                      >
                        {currentTrack.title}
                      </span>
                    )}
                  </div>

                  {/* Fio fino de progresso na base da bandeja */}
                  <div
                    aria-hidden="true"
                    className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full overflow-hidden"
                    style={{ backgroundColor: activeTheme.progressTrack }}
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${overallProgressPct}%`,
                        backgroundColor: activeTheme.progressFill,
                      }}
                    />
                  </div>
                </div>

                {/* Direita: 5 Controles (Louvor Anterior | Música Anterior | Tocar/Pausar | Próxima Música | Próximo Louvor) */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onPrevWorship}
                    aria-label="Louvor completo anterior"
                    title="Trocar para o louvor anterior"
                    style={{
                      backgroundColor: activeTheme.controlBtnBg,
                      color: activeTheme.textMuted,
                    }}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center hover:brightness-125 active:scale-95 transition-all cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={onPrevTrack}
                    aria-label="Música anterior dentro do louvor"
                    title="Música anterior deste louvor"
                    style={{
                      backgroundColor: activeTheme.controlBtnBg,
                      color: activeTheme.textMuted,
                    }}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center hover:brightness-125 active:scale-95 transition-all cursor-pointer"
                  >
                    <Rewind className="w-3.5 h-3.5 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Pausar' : 'Tocar'}
                    style={{
                      backgroundColor: activeTheme.playBtnBg,
                      color: activeTheme.playBtnIcon,
                    }}
                    className="w-10 h-10 rounded-full flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform cursor-pointer mx-0.5"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onNextTrack}
                    aria-label="Próxima música dentro do louvor"
                    title="Próxima música deste louvor"
                    style={{
                      backgroundColor: activeTheme.controlBtnBg,
                      color: activeTheme.textMuted,
                    }}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center hover:brightness-125 active:scale-95 transition-all cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={onNextWorship}
                    aria-label="Próximo louvor completo"
                    title="Trocar para o próximo louvor"
                    style={{
                      backgroundColor: activeTheme.controlBtnBg,
                      color: activeTheme.textMuted,
                    }}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center hover:brightness-125 active:scale-95 transition-all cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              </div>
            </header>

            {/* CORPO PRINCIPAL CENTRALIZADO: ALTERNA LADOS A CADA 1 MINUTO */}
            <main
              className={`w-full max-w-[1320px] mx-auto flex items-center justify-center transition-opacity duration-300 ${
                layoutFading ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <div className="w-full grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 items-center">
                {/* COLUNA DE INFORMAÇÕES & CAPA (Normal 40s -> Canal Oficial 20s -> Compositor 20s) */}
                <section
                  className={`md:col-span-4 flex flex-col justify-center min-w-0 ${
                    swappedSides ? 'md:order-2' : 'md:order-1'
                  }`}
                >
                  <div className="flex flex-col gap-4 max-w-[350px] w-full mx-auto">
                    {/* Capa Dinâmica: Normal 1:1 (Quem canta) | Canal Oficial 16:9 | Compositor Estilo 1:1 */}
                    <AnimatePresence mode="wait">
                      {infoMode === 'channel' ? (
                        <motion.div
                          key="cover-channel"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                          style={{
                            borderColor: activeTheme.cardBorder,
                            backgroundColor: activeTheme.cardBg,
                          }}
                          className="relative aspect-video w-full rounded-2xl overflow-hidden border-[5px] shadow-[0_20px_48px_-14px_rgba(0,0,0,0.6)]"
                        >
                          {channelThumbUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={channelThumbUrl}
                              alt={session.videoBroadcast?.title || currentTrack.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Disc3
                                className="w-12 h-12"
                                style={{ color: activeTheme.accent }}
                              />
                            </div>
                          )}

                          <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-black/80 text-[10px] font-condensed uppercase tracking-wider font-bold text-white flex items-center gap-1.5">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: activeTheme.accent }}
                            />
                            <span>
                              {session.videoBroadcast?.badge || 'TRANSMISSÃO AO VIVO'}
                            </span>
                          </div>
                        </motion.div>
                      ) : infoMode === 'composer' ? (
                        <motion.div
                          key="cover-style"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                          style={{
                            borderColor: activeTheme.cardBorder,
                            backgroundColor: activeTheme.cardBg,
                          }}
                          className="relative aspect-square w-full rounded-2xl overflow-hidden border shadow-[0_26px_65px_-14px_rgba(0,0,0,0.68)]"
                        >
                          {styleCoverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={styleCoverUrl}
                              alt={session.styleCategory?.name || currentTrack.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Disc3
                                className="w-14 h-14"
                                style={{ color: activeTheme.accent }}
                              />
                            </div>
                          )}
                        </motion.div>
                      ) : (
                        <motion.div
                          key="cover-normal-singer"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                          style={{
                            borderColor: activeTheme.cardBorder,
                            backgroundColor: activeTheme.cardBg,
                          }}
                          className="relative aspect-square w-full rounded-2xl overflow-hidden border shadow-[0_26px_65px_-14px_rgba(0,0,0,0.68)]"
                        >
                          {singerCoverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={singerCoverUrl}
                              alt={singerName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Disc3
                                className="w-14 h-14"
                                style={{ color: activeTheme.accent }}
                              />
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Metadados + Título APENAS da música atual + Destaque de quem canta (Normal) ou Marca */}
                    <div className="flex flex-col gap-1.5 pt-0.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          style={{
                            backgroundColor: activeTheme.badgeBg,
                            color: activeTheme.badgeText,
                          }}
                          className="px-2.5 py-0.5 rounded-md font-condensed text-[10.5px] uppercase tracking-wider font-bold"
                        >
                          {session.badgeLabel}
                        </span>
                        <span
                          style={{ color: activeTheme.textMuted }}
                          className="font-sans text-[12px]"
                        >
                          {dateDisplayText}
                        </span>
                      </div>

                      <h2
                        style={{ color: activeTheme.textPrimary }}
                        className="font-sans text-[28px] sm:text-[34px] lg:text-[40px] font-black uppercase leading-[1.02] tracking-tight [text-wrap:balance]"
                      >
                        {currentTrack.title}
                      </h2>

                      {infoMode === 'normal' ? (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span
                            style={{ color: activeTheme.textPrimary }}
                            className="font-sans text-[16px] sm:text-[17px] font-semibold tracking-tight"
                          >
                            {singerName}
                          </span>
                          {singerName.toLowerCase() !== brandLabel.toLowerCase() && (
                            <span
                              style={{ color: activeTheme.textSubtle }}
                              className="font-sans text-[13.5px] font-normal"
                            >
                              • {brandLabel}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span
                          style={{ color: activeTheme.textMuted }}
                          className="font-sans text-[15px] sm:text-[16px] font-medium"
                        >
                          {brandLabel}
                        </span>
                      )}
                    </div>

                    {/* Cartão Extra apenas nos destaques de Canal Oficial (20s) e Compositor (20s) */}
                    <AnimatePresence mode="wait">
                      {infoMode === 'channel' ? (
                        <motion.div
                          key="card-channel"
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -5 }}
                          transition={{ duration: 0.35 }}
                          style={{
                            backgroundColor: activeTheme.cardBg,
                            borderColor: activeTheme.cardBorder,
                          }}
                          className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-[11.5px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Youtube
                              className="w-4 h-4 shrink-0"
                              style={{ color: activeTheme.accent }}
                            />
                            <span
                              style={{ color: activeTheme.textMuted }}
                              className="truncate"
                            >
                              Canal Oficial:{' '}
                              <strong style={{ color: activeTheme.textPrimary }}>
                                @recalagoas
                              </strong>
                            </span>
                          </div>
                          {session.videoBroadcast?.timestampLabel && (
                            <span
                              style={{
                                backgroundColor: activeTheme.trayBg,
                                color: activeTheme.textPrimary,
                              }}
                              className="px-2 py-0.5 rounded-md font-condensed text-[10.5px] tracking-wider shrink-0 tabular-nums"
                            >
                              {session.videoBroadcast.timestampLabel}
                            </span>
                          )}
                        </motion.div>
                      ) : infoMode === 'composer' ? (
                        <motion.div
                          key="card-composer"
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -5 }}
                          transition={{ duration: 0.35 }}
                          style={{
                            backgroundColor: activeTheme.cardBg,
                            borderColor: activeTheme.cardBorder,
                          }}
                          className="rounded-xl border px-3.5 py-2.5 flex items-center gap-2.5"
                        >
                          <span
                            style={{
                              backgroundColor: activeTheme.accent,
                              color: '#FFFFFF',
                            }}
                            className="px-2 py-0.5 rounded-md font-condensed text-[10px] uppercase tracking-wider font-bold inline-flex items-center gap-1 shrink-0"
                          >
                            <PenTool className="w-2.5 h-2.5" />
                            <span>Compositor</span>
                          </span>
                          <span
                            style={{ color: activeTheme.textPrimary }}
                            className="font-sans text-[12.5px] font-semibold truncate"
                          >
                            {currentTrack.artist}
                          </span>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>

                    {/* Barra de Progresso de TODO o louvor */}
                    <div className="flex flex-col gap-1.5 pt-1">
                      <div
                        role={onSeek ? 'slider' : undefined}
                        aria-label="Progresso total do louvor"
                        onClick={(e) => {
                          if (!onSeek) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const ratio = Math.max(
                            0,
                            Math.min(1, (e.clientX - rect.left) / rect.width)
                          );
                          onSeek(ratio * safeDuration);
                        }}
                        style={{ backgroundColor: activeTheme.progressTrack }}
                        className={`relative w-full h-1.5 rounded-full ${
                          onSeek ? 'cursor-pointer' : ''
                        }`}
                      >
                        <div
                          style={{
                            width: `${overallProgressPct}%`,
                            backgroundColor: activeTheme.progressFill,
                          }}
                          className="h-full rounded-full relative transition-[width] duration-300"
                        >
                          <span className="absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow-md" />
                        </div>
                      </div>

                      <div
                        style={{ color: activeTheme.textSubtle }}
                        className="flex items-center justify-between font-condensed text-[11.5px] tracking-wider tabular-nums"
                      >
                        <span>{formatTime(currentTime)}</span>
                        <span>{formatTime(safeDuration)}</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* COLUNA DA LETRA FLUTUANDO DIRETO NO FUNDO ANIMADO */}
                <section
                  className={`md:col-span-8 flex flex-col justify-center min-w-0 ${
                    swappedSides ? 'md:order-1' : 'md:order-2'
                  }`}
                >
                  <div
                    ref={lyricsContainerRef}
                    className="h-[clamp(300px,72vh,720px)] w-full flex flex-col items-center justify-center gap-5 overflow-hidden px-2 sm:px-4"
                  >
                    {totalLyricLines > 0 ? (
                      <div
                        ref={lyricsContentRef}
                        className={
                          stanzaColumns.length > 1
                            ? 'w-full grid grid-cols-2 gap-x-8 lg:gap-x-12 items-start'
                            : 'w-fit max-w-full mx-auto flex flex-col text-center'
                        }
                      >
                        {stanzaColumns.map((colStanzas, colIdx) => (
                          <div
                            key={`${currentTrack.id}-col-${colIdx}`}
                            data-lyric-col="true"
                            className={`flex flex-col ${
                              stanzaColumns.length > 1 ? 'items-start text-left' : 'items-center text-center'
                            }`}
                          >
                            {colStanzas.map((stanza, sIdx) => (
                              <div
                                key={`${currentTrack.id}-st-${colIdx}-${sIdx}`}
                                data-lyric-stanza="true"
                                className={`flex flex-col ${
                                  stanzaColumns.length > 1 ? 'items-start' : 'items-center'
                                }`}
                              >
                                {stanza.map((line, lIdx) => (
                                  <p
                                    key={`${currentTrack.id}-${colIdx}-${sIdx}-${lIdx}`}
                                    style={{ color: activeTheme.textPrimary }}
                                    className="font-sans font-bold tracking-tight"
                                  >
                                    {line}
                                  </p>
                                ))}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center text-center gap-2">
                        <p
                          style={{ color: activeTheme.textPrimary }}
                          className="font-sans text-[36px] sm:text-[46px] font-bold tracking-tight uppercase"
                        >
                          {currentTrack.title}
                        </p>
                        <p
                          style={{ color: activeTheme.textMuted }}
                          className="font-sans text-[20px]"
                        >
                          Ministrada ao vivo por {session.ministry.name}
                        </p>
                      </div>
                    )}

                    <div
                      style={{ color: activeTheme.textSubtle }}
                      className="font-condensed text-[11.5px] uppercase tracking-[0.16em] font-semibold text-center shrink-0"
                    >
                      COMPOSIÇÃO: {currentTrack.artist}
                    </div>
                  </div>
                </section>
              </div>
            </main>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
