'use client';

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import {
  Play,
  Pause,
  Rewind,
  FastForward,
  ZoomIn,
  ZoomOut,
  Scissors,
  Trash2,
  Check,
  Upload,
  Maximize2,
  RotateCcw,
} from 'lucide-react';
import { formatTime } from '@/lib/worship-data';

export interface SplitTrackBoundary {
  startSec: number;
  endSec: number;
}

interface WaveformSplitEditorProps {
  audioUrl: string;
  initialFile?: File | null;
  initialDurationSec?: number;
  initialSplitPointsSec?: number[];
  onDone: (result: {
    durationSec: number;
    boundaries: SplitTrackBoundary[];
    splitPointsSec: number[];
  }) => void;
  onCancel?: () => void;
}

function buildFallbackPeaks(totalBars = 900): number[] {
  const out: number[] = [];
  for (let i = 0; i < totalBars; i++) {
    const wave =
      Math.sin(i * 0.14) * 0.22 +
      Math.sin(i * 0.037) * 0.18 +
      Math.cos(i * 0.41) * 0.12 +
      0.52;
    out.push(Math.max(0.14, Math.min(0.96, wave)));
  }
  return out;
}

async function decodePeaksFromSource(
  source: File | string,
  targetBars = 1400
): Promise<{ peaks: number[]; durationSec: number } | null> {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  let arrayBuffer: ArrayBuffer;
  if (source instanceof File) {
    arrayBuffer = await source.arrayBuffer();
  } else {
    const res = await fetch(source, { mode: 'cors' });
    if (!res.ok) throw new Error('Audio fetch blocked');
    arrayBuffer = await res.arrayBuffer();
  }

  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const durationSec = Math.max(1, Math.round(audioBuffer.duration));
    const channel = audioBuffer.getChannelData(0);
    const secondChannel =
      audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;

    const bars = Math.min(
      Math.max(400, durationSec * 3),
      Math.max(targetBars, 1800)
    );
    const step = Math.max(1, Math.floor(channel.length / bars));
    const stride = Math.max(1, Math.floor(step / 28));
    const rawPeaks: number[] = [];
    let maxVal = 0.01;

    for (let i = 0; i < bars; i++) {
      const start = i * step;
      const end = Math.min(channel.length, start + step);
      let peak = 0;
      for (let j = start; j < end; j += stride) {
        const v1 = Math.abs(channel[j]);
        const v2 = secondChannel ? Math.abs(secondChannel[j]) : 0;
        const v = v1 > v2 ? v1 : v2;
        if (v > peak) peak = v;
      }
      if (peak > maxVal) maxVal = peak;
      rawPeaks.push(peak);
    }

    const normalized = rawPeaks.map((p) =>
      Math.max(0.08, Math.min(1, Number((p / maxVal).toFixed(3))))
    );
    return { peaks: normalized, durationSec };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export default function WaveformSplitEditor({
  audioUrl,
  initialFile = null,
  initialDurationSec = 0,
  initialSplitPointsSec = [],
  onDone,
}: WaveformSplitEditorProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const containerWrapRef = useRef<HTMLDivElement>(null);

  const [tempFile, setTempFile] = useState<File | null>(initialFile);
  const [tempObjectUrl, setTempObjectUrl] = useState<string>(() =>
    initialFile && typeof URL !== 'undefined' ? URL.createObjectURL(initialFile) : ''
  );
  const tempObjectUrlRef = useRef<string>(tempObjectUrl);
  const [peaks, setPeaks] = useState<number[]>(() => buildFallbackPeaks(900));
  const [isFallbackWaveform, setIsFallbackWaveform] = useState(true);
  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeNotice, setDecodeNotice] = useState<string | null>(null);

  const [durationSec, setDurationSec] = useState<number>(
    Math.max(0, initialDurationSec)
  );
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [zoom, setZoom] = useState<number>(1);
  const [splitPoints, setSplitPoints] = useState<number[]>(() =>
    [...initialSplitPointsSec]
      .filter((n) => Number.isFinite(n) && n > 1)
      .sort((a, b) => a - b)
  );
  const [selectedMarkerIdx, setSelectedMarkerIdx] = useState<number | null>(null);
  const [draggingMarkerIdx, setDraggingMarkerIdx] = useState<number | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(760);

  const handleSelectTempFile = useCallback((nextFile: File | null) => {
    if (tempObjectUrlRef.current) {
      URL.revokeObjectURL(tempObjectUrlRef.current);
      tempObjectUrlRef.current = '';
    }
    setTempFile(nextFile);
    if (nextFile && typeof URL !== 'undefined') {
      const nextUrl = URL.createObjectURL(nextFile);
      tempObjectUrlRef.current = nextUrl;
      setTempObjectUrl(nextUrl);
    } else {
      setTempObjectUrl('');
    }
  }, []);

  useEffect(() => {
    return () => {
      if (tempObjectUrlRef.current) {
        URL.revokeObjectURL(tempObjectUrlRef.current);
        tempObjectUrlRef.current = '';
      }
    };
  }, []);

  const effectiveSrc = tempObjectUrl || audioUrl.trim();

  // Decode high-resolution waveform purely in RAM
  useEffect(() => {
    let cancelled = false;
    const source: File | string | null = tempFile
      ? tempFile
      : audioUrl.trim()
        ? audioUrl.trim()
        : null;

    if (!source) return;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setIsDecoding(true);
      setDecodeNotice(null);

      try {
        const res = await decodePeaksFromSource(source, 1600);
        if (cancelled || !res) return;
        setPeaks(res.peaks);
        setDurationSec(res.durationSec);
        setIsFallbackWaveform(false);
      } catch {
        if (cancelled) return;
        setIsFallbackWaveform(true);
        if (!(source instanceof File)) {
          setDecodeNotice(
            'Este servidor de áudio bloqueia leitura direta de ondas (CORS). Você pode reproduzir e marcar pelo tempo abaixo, ou carregar o arquivo local apenas na memória para visualizar a onda exata.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsDecoding(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [audioUrl, tempFile]);

  // Measure viewport width for responsive canvas zoom
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      setViewportWidth(Math.max(300, el.clientWidth));
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const safeDuration = Math.max(1, durationSec || 60);
  const timelineWidth = Math.round(viewportWidth * zoom);

  // Clean up play state cleanly on unmount
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
      }
    };
  }, []);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !effectiveSrc) return;
    if (audio.paused) {
      audio.play().catch(() => {});
      setIsPlaying(true);
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [effectiveSrc]);

  const seekTo = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(safeDuration, sec));
      setCurrentTime(clamped);
      if (audioRef.current) {
        audioRef.current.currentTime = clamped;
      }
    },
    [safeDuration]
  );

  const addSplitAt = useCallback(
    (sec: number) => {
      const rounded = Math.round(sec);
      if (rounded <= 2 || rounded >= safeDuration - 2) return;
      setSplitPoints((prev) => {
        if (prev.some((p) => Math.abs(p - rounded) < 2)) {
          return prev;
        }
        const next = [...prev, rounded].sort((a, b) => a - b);
        const addedIdx = next.indexOf(rounded);
        setSelectedMarkerIdx(addedIdx);
        return next;
      });
    },
    [safeDuration]
  );

  const removeMarker = useCallback((idx: number) => {
    setSplitPoints((prev) => prev.filter((_, i) => i !== idx));
    setSelectedMarkerIdx(null);
  }, []);

  const adjustZoom = useCallback(
    (nextZoom: number) => {
      const clamped = Math.max(1, Math.min(16, Math.round(nextZoom * 100) / 100));
      const scroller = scrollContainerRef.current;
      const ratioBefore = safeDuration > 0 ? currentTime / safeDuration : 0;
      setZoom(clamped);
      requestAnimationFrame(() => {
        if (!scroller) return;
        const nextWidth = viewportWidth * clamped;
        const playheadX = ratioBefore * nextWidth;
        scroller.scrollLeft = Math.max(0, playheadX - scroller.clientWidth * 0.4);
      });
    },
    [currentTime, safeDuration, viewportWidth]
  );

  // Keyboard shortcuts for Zoom (+/-/Arrows), Drop Split Bar (B/M/Enter), Play/Pause (Space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (
        e.key === '+' ||
        e.key === '=' ||
        e.key === 'ArrowUp'
      ) {
        e.preventDefault();
        adjustZoom(zoom >= 4 ? zoom + 2 : zoom * 1.5);
      } else if (e.key === '-' || e.key === '_' || e.key === 'ArrowDown') {
        e.preventDefault();
        adjustZoom(zoom >= 4 ? zoom - 2 : zoom / 1.5);
      } else if (
        e.key.toLowerCase() === 'b' ||
        e.key.toLowerCase() === 'm' ||
        e.key === 'Enter'
      ) {
        e.preventDefault();
        addSplitAt(audioRef.current?.currentTime ?? currentTime);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekTo((audioRef.current?.currentTime ?? currentTime) - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekTo((audioRef.current?.currentTime ?? currentTime) + 5);
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedMarkerIdx !== null
      ) {
        e.preventDefault();
        removeMarker(selectedMarkerIdx);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    addSplitAt,
    adjustZoom,
    currentTime,
    removeMarker,
    seekTo,
    selectedMarkerIdx,
    togglePlay,
    zoom,
  ]);

  // Draw crisp high-DPI waveform canvas + ruler
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const height = 164;
    canvas.width = Math.round(timelineWidth * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, timelineWidth, height);

    // Subtle vertical grid lines based on zoom level
    const stepSec =
      zoom >= 8 ? 5 : zoom >= 4 ? 10 : zoom >= 2 ? 15 : safeDuration > 480 ? 60 : 30;
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'top';

    for (let s = 0; s <= safeDuration; s += stepSec) {
      const x = (s / safeDuration) * timelineWidth;
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 22);
      ctx.lineTo(x, height);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      const label = formatTime(s);
      if (x + 36 < timelineWidth) {
        ctx.fillText(label, x + 4, 5);
      }
    }

    // Center baseline
    const waveTop = 26;
    const waveHeight = height - waveTop - 10;
    const midY = waveTop + waveHeight / 2;

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(timelineWidth, midY);
    ctx.stroke();

    // Draw symmetric waveform bars
    const totalBars = peaks.length;
    const barSlot = timelineWidth / totalBars;
    const barWidth = Math.max(1.5, Math.min(4, barSlot * 0.68));
    const playedRatio = currentTime / safeDuration;

    for (let i = 0; i < totalBars; i++) {
      const x = i * barSlot;
      const ratio = (i + 0.5) / totalBars;
      const amp = peaks[i] * (waveHeight * 0.46);
      const isPlayed = ratio <= playedRatio;
      ctx.fillStyle = isPlayed
        ? isFallbackWaveform
          ? '#FF8A5B'
          : '#E85D24'
        : isFallbackWaveform
          ? 'rgba(255,255,255,0.2)'
          : 'rgba(255,255,255,0.34)';

      const barH = Math.max(3, amp * 2);
      ctx.fillRect(x, midY - barH / 2, barWidth, barH);
    }
  }, [currentTime, isFallbackWaveform, peaks, safeDuration, timelineWidth, zoom]);

  const segmentBoundaries = useMemo<SplitTrackBoundary[]>(() => {
    const cleanPoints = [...splitPoints]
      .filter((p) => p > 0 && p < safeDuration)
      .sort((a, b) => a - b);
    const bounds: SplitTrackBoundary[] = [];
    let cursor = 0;
    for (const pt of cleanPoints) {
      bounds.push({ startSec: cursor, endSec: pt });
      cursor = pt;
    }
    bounds.push({ startSec: cursor, endSec: safeDuration });
    return bounds;
  }, [safeDuration, splitPoints]);

  const pointerToTimeSec = useCallback(
    (clientX: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return 0;
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return ratio * safeDuration;
    },
    [safeDuration]
  );

  // Dragging split marker handlers
  useEffect(() => {
    if (draggingMarkerIdx === null) return;
    const onMove = (e: PointerEvent) => {
      const nextSec = Math.round(pointerToTimeSec(e.clientX));
      setSplitPoints((prev) => {
        const minAllowed = draggingMarkerIdx > 0 ? prev[draggingMarkerIdx - 1] + 3 : 3;
        const maxAllowed =
          draggingMarkerIdx < prev.length - 1
            ? prev[draggingMarkerIdx + 1] - 3
            : safeDuration - 3;
        const clamped = Math.max(minAllowed, Math.min(maxAllowed, nextSec));
        return prev.map((v, idx) => (idx === draggingMarkerIdx ? clamped : v));
      });
    };
    const onUp = () => setDraggingMarkerIdx(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingMarkerIdx, pointerToTimeSec, safeDuration]);

  const handleComplete = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    // Clean temporary file from local component memory after emitting timestamps
    onDone({
      durationSec: safeDuration,
      boundaries: segmentBoundaries,
      splitPointsSec: splitPoints,
    });
  };

  return (
    <div ref={containerWrapRef} className="flex flex-col gap-4">
      <audio
        ref={audioRef}
        src={effectiveSrc || undefined}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDurationSec(Math.round(d));
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
      />

      {/* Barra Superior: Status da onda + Botão de carregar áudio local APENAS na memória */}
      <div className="rounded-2xl bg-[#111216] border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-condensed text-[11px] uppercase tracking-widest text-[#FF8A5B] font-bold">
            Divisor Visual de Ondas • Somente na Memória
          </span>
          <p className="text-[12px] text-white/60">
            {isDecoding
              ? 'Decodificando forma de onda precisa em memória...'
              : tempFile
                ? `Onda real carregada (${tempFile.name}) — será descartada ao concluir.`
                : isFallbackWaveform
                  ? 'Modo guia ativo. Para ver os picos reais da onda, carregue o arquivo local (nunca é enviado).'
                  : 'Onda sonora real carregada em memória.'}
          </p>
        </div>

        <label className="h-9 px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-[12px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0">
          <Upload className="w-3.5 h-3.5 text-[#8CA6FF]" />
          <span>{tempFile ? 'Trocar arquivo temporário' : 'Ler áudio local p/ onda'}</span>
          <input
            type="file"
            accept="audio/*,.mp3,.m4a,.wav,.aac"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              if (f) handleSelectTempFile(f);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>
      </div>

      {decodeNotice && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 px-3.5 py-2.5 text-[12px] text-amber-200">
          {decodeNotice}
        </div>
      )}

      {/* Barra de Ferramentas: Zoom & Divisão Rápida (Touch + Desktop) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-[#111216] border border-white/10 p-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => adjustZoom(zoom >= 4 ? zoom - 2 : zoom / 1.5)}
            disabled={zoom <= 1}
            aria-label="Diminuir zoom da onda"
            title="Diminuir zoom (Tecla - ou ↓)"
            className="h-9 px-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] disabled:opacity-35 text-white flex items-center gap-1 text-[12px] cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
            <span className="hidden sm:inline">-</span>
          </button>

          <span className="px-2.5 py-1 rounded-lg bg-[#09090B] border border-white/10 font-mono text-[11.5px] font-bold text-[#8CA6FF] tabular-nums">
            {zoom.toFixed(1)}x
          </span>

          <button
            type="button"
            onClick={() => adjustZoom(zoom >= 4 ? zoom + 2 : zoom * 1.5)}
            disabled={zoom >= 16}
            aria-label="Aumentar zoom da onda"
            title="Aumentar zoom (Tecla + ou ↑)"
            className="h-9 px-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] disabled:opacity-35 text-white flex items-center gap-1 text-[12px] cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
            <span className="hidden sm:inline">+</span>
          </button>

          {zoom > 1 && (
            <button
              type="button"
              onClick={() => adjustZoom(1)}
              title="Ver louvor inteiro"
              className="h-9 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] text-white/75 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">100%</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => addSplitAt(currentTime)}
            title="Adicionar barra divisória aqui (Atalho: B ou M)"
            className="h-10 px-4 rounded-full bg-[#E85D24] hover:bg-[#D94E18] text-white font-sans text-[12.5px] font-bold inline-flex items-center gap-1.5 shadow-md active:scale-95 transition-all cursor-pointer"
          >
            <Scissors className="w-4 h-4" />
            <span>Adicionar Barra ({formatTime(currentTime)})</span>
          </button>

          {splitPoints.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSplitPoints([]);
                setSelectedMarkerIdx(null);
              }}
              title="Limpar todas as barras"
              className="h-10 px-3 rounded-full bg-white/[0.06] hover:bg-red-500/20 text-white/70 hover:text-red-300 text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Limpar</span>
            </button>
          )}
        </div>
      </div>

      {/* Palco da Onda Sonora com Scroll Horizontal + Barras Arrastáveis */}
      <div className="rounded-2xl bg-[#09090B] border border-white/12 p-3 flex flex-col gap-2">
        <div
          ref={scrollContainerRef}
          className="relative w-full overflow-x-auto rounded-xl bg-[#0E0E12] select-none touch-pan-x"
        >
          <div
            style={{ width: `${timelineWidth}px`, height: '164px' }}
            className="relative"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('[data-split-handle]')) return;
              const t = pointerToTimeSec(e.clientX);
              seekTo(t);
            }}
          >
            {/* Faixas coloridas suaves mostrando quantas músicas estão sendo geradas */}
            {segmentBoundaries.map((seg, idx) => {
              const leftPct = (seg.startSec / safeDuration) * 100;
              const widthPct = ((seg.endSec - seg.startSec) / safeDuration) * 100;
              return (
                <div
                  key={`seg-${idx}`}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className={`absolute top-6 bottom-0 pointer-events-none border-r border-white/[0.03] ${
                    idx % 2 === 0 ? 'bg-white/[0.015]' : 'bg-[#6487FF]/[0.035]'
                  }`}
                >
                  <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono font-bold text-white/75">
                    Música {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
              );
            })}

            <canvas
              ref={canvasRef}
              style={{ width: `${timelineWidth}px`, height: '164px' }}
              className="block cursor-crosshair"
            />

            {/* Agulha do Player (Playhead) */}
            <div
              style={{ left: `${(currentTime / safeDuration) * 100}%` }}
              className="absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_10px_rgba(255,255,255,0.9)] pointer-events-none z-10"
            >
              <div className="w-2.5 h-2.5 -ml-[4px] rounded-full bg-white shadow" />
            </div>

            {/* Barras Divisórias Arrastáveis (Desktop Mouse & Mobile Touch) */}
            {splitPoints.map((sec, idx) => {
              const leftPct = (sec / safeDuration) * 100;
              const isSelected = selectedMarkerIdx === idx;
              return (
                <div
                  key={`marker-${idx}`}
                  data-split-handle="true"
                  style={{ left: `${leftPct}%` }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setSelectedMarkerIdx(idx);
                    setDraggingMarkerIdx(idx);
                  }}
                  className="absolute top-0 bottom-0 -translate-x-1/2 w-8 flex flex-col items-center cursor-ew-resize z-20 touch-none group"
                >
                  <div
                    className={`mt-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold shadow-lg whitespace-nowrap transition-transform ${
                      isSelected
                        ? 'bg-[#E85D24] text-white scale-110'
                        : 'bg-[#6487FF] text-white group-hover:scale-105'
                    }`}
                  >
                    {formatTime(sec)}
                  </div>
                  <div
                    className={`w-[3px] flex-1 ${
                      isSelected ? 'bg-[#E85D24]' : 'bg-[#6487FF]'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Atalhos discretos para PC + chips de barras para ajuste rápido no celular */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/50 px-1">
          <span className="hidden md:inline">
            Atalhos: <strong className="text-white/80">Espaço</strong> Tocar ·{' '}
            <strong className="text-white/80">B / M</strong> Adicionar barra ·{' '}
            <strong className="text-white/80">+ / -</strong> Zoom ·{' '}
            <strong className="text-white/80">← / →</strong> ±5s
          </span>
          <span className="md:hidden">
            Arraste as barras azuis para ajustar ou toque em &quot;Adicionar Barra&quot;.
          </span>
          <span className="font-mono text-[#8CA6FF] font-semibold">
            {splitPoints.length} {splitPoints.length === 1 ? 'barra' : 'barras'} ={' '}
            {segmentBoundaries.length}{' '}
            {segmentBoundaries.length === 1 ? 'música' : 'músicas'}
          </span>
        </div>
      </div>

      {/* Lista Compacta das Divisões (para excluir ou saltar fácil no celular) */}
      {splitPoints.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {splitPoints.map((sec, idx) => (
            <div
              key={`chip-bar-${idx}-${sec}`}
              className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full border text-[11.5px] font-mono ${
                selectedMarkerIdx === idx
                  ? 'bg-[#E85D24]/20 border-[#E85D24] text-white'
                  : 'bg-[#16161B] border-white/10 text-white/85'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedMarkerIdx(idx);
                  seekTo(sec);
                }}
                className="cursor-pointer font-semibold"
              >
                Corte {idx + 1}: {formatTime(sec)}
              </button>
              <button
                type="button"
                onClick={() => removeMarker(idx)}
                aria-label={`Remover barra ${idx + 1}`}
                className="w-5 h-5 rounded-full hover:bg-red-500/30 text-white/60 hover:text-red-300 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Player Minimalista (Mínimo de botões para audição rápida) */}
      <div className="rounded-2xl bg-[#16161B] border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
        <span className="font-mono text-[13px] font-bold text-[#FF8A5B] tabular-nums w-14">
          {formatTime(currentTime)}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => seekTo(currentTime - 5)}
            aria-label="Voltar 5 segundos"
            className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-white flex items-center justify-center active:scale-95 cursor-pointer"
          >
            <Rewind className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'}
            className="w-12 h-12 rounded-full bg-white text-[#111115] flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-5 h-5 fill-[#111115]" />
            ) : (
              <Play className="w-5 h-5 fill-[#111115] ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => seekTo(currentTime + 5)}
            aria-label="Avançar 5 segundos"
            className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-white flex items-center justify-center active:scale-95 cursor-pointer"
          >
            <FastForward className="w-4 h-4 fill-current" />
          </button>
        </div>

        <span className="font-mono text-[13px] text-white/55 tabular-nums w-14 text-right">
          {formatTime(safeDuration)}
        </span>
      </div>

      {/* Botão Concluído abaixo das ondas */}
      <button
        type="button"
        onClick={handleComplete}
        className="w-full h-12 rounded-full bg-white hover:bg-white/95 text-[#111115] font-sans text-[14px] font-bold flex items-center justify-center gap-2 shadow-xl active:scale-[0.99] transition-all cursor-pointer"
      >
        <Check className="w-4 h-4 text-[#E85D24]" strokeWidth={2.8} />
        <span>
          Concluído · Gerar {segmentBoundaries.length}{' '}
          {segmentBoundaries.length === 1 ? 'música' : 'músicas'}
        </span>
      </button>
    </div>
  );
}
