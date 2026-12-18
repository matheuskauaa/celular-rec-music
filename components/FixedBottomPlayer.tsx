'use client';

import { useRef, useState, useEffect } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Heart,
  AudioLines,
  ListMusic,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MedleyTrack, formatTime } from '@/lib/worship-data';

interface FixedBottomPlayerProps {
  currentTrack: MedleyTrack;
  trackCount?: number;
  currentTrackIndex?: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  waveformPeaks?: number[];
  volume: number;
  isFavorite: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onVolumeChange: (val: number) => void;
  onToggleFavorite: () => void;
  onPrevWorship?: () => void;
  onNextWorship?: () => void;
  onOpenQueue?: () => void;
  prevWorshipTitle?: string;
  nextWorshipTitle?: string;
  previewMode?: boolean;
}

const DEFAULT_BOTTOM_WAVEFORM = [
  0.48, 0.62, 0.71, 0.78, 0.64, 0.88, 0.72, 0.65, 0.9, 0.92,
  0.84, 0.95, 0.75, 0.83, 0.58, 0.8, 0.85, 0.94, 0.79, 0.86,
  0.9, 0.98, 0.92, 0.97, 1.0, 0.85, 0.71, 0.68, 0.76, 0.93,
];

export default function FixedBottomPlayer({
  currentTrack,
  trackCount = 1,
  currentTrackIndex = 0,
  isPlaying,
  currentTime,
  duration,
  waveformPeaks = DEFAULT_BOTTOM_WAVEFORM,
  volume,
  isFavorite,
  onTogglePlay,
  onSeek,
  onPrevTrack,
  onNextTrack,
  onVolumeChange,
  onToggleFavorite,
  onPrevWorship,
  onNextWorship,
  onOpenQueue,
  prevWorshipTitle,
  nextWorshipTitle,
  previewMode = false,
}: FixedBottomPlayerProps) {
  const waveformRef = useRef<HTMLDivElement>(null);
  const volumeRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const [volumeOpen, setVolumeOpen] = useState(false);

  const safeDuration = duration > 0 ? duration : 1;
  const liveRatio = Math.max(0, Math.min(1, currentTime / safeDuration));
  const displayRatio = dragRatio !== null ? dragRatio : liveRatio;
  const displayTime = dragRatio !== null ? dragRatio * safeDuration : currentTime;

  useEffect(() => {
    if (!volumeOpen) return;
    function handleOutside(e: MouseEvent) {
      if (volumeRef.current && !volumeRef.current.contains(e.target as Node)) {
        setVolumeOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [volumeOpen]);

  function computeRatioFromClientX(clientX: number) {
    const el = waveformRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    setDragRatio(computeRatioFromClientX(e.clientX));
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging) return;
    setDragRatio(computeRatioFromClientX(e.clientX));
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging) return;
    const finalRatio = computeRatioFromClientX(e.clientX);
    setIsDragging(false);
    setDragRatio(null);
    onSeek(finalRatio * safeDuration);
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(10);
    }
  }

  return (
    <aside
      aria-label="Controle fixo do player de áudio"
      className={`${
        previewMode ? 'sticky bottom-0' : 'fixed bottom-0 inset-x-0 pb-safe'
      } z-50 bg-white/95 dark:bg-[#12100E]/95 backdrop-blur-xl border-t border-outline/60 dark:border-[#2A2420] shadow-[0_-8px_30px_rgba(0,0,0,0.07)] dark:shadow-[0_-10px_30px_rgba(0,0,0,0.6)] transition-colors`}
    >
      <div className="max-w-md lg:max-w-2xl mx-auto px-3.5 sm:px-4 pt-2.5 pb-1.5 flex flex-col gap-2">
        {/* Linha 1: Título da Faixa, Seletor discreto de medley (se > 1) & Timer Tabular */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <AudioLines
              className={`w-4 h-4 shrink-0 ${
                isPlaying
                  ? 'text-secondary dark:text-[#E85D24] animate-pulse'
                  : 'text-on-surface-variant dark:text-[#A69D95]'
              }`}
              strokeWidth={2.2}
            />
            <span className="font-sans text-[13px] font-semibold text-on-surface dark:text-[#F5F1ED] truncate">
              {currentTrack.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {trackCount > 1 && (
              <div className="inline-flex items-center rounded-full bg-surface-container-low dark:bg-[#1E1A17] border border-outline/50 dark:border-[#2C2622] px-1 py-0.5">
                <button
                  type="button"
                  onClick={onPrevTrack}
                  aria-label="Faixa anterior do medley"
                  title="Faixa anterior do medley"
                  className="w-5 h-5 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-condensed text-[10px] font-bold tracking-wider text-on-surface-variant dark:text-[#A69D95] px-1 tabular-nums">
                  {String(currentTrackIndex + 1).padStart(2, '0')}/
                  {String(trackCount).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={onNextTrack}
                  aria-label="Próxima faixa do medley"
                  title="Próxima faixa do medley"
                  className="w-5 h-5 rounded-full flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1 font-condensed text-[12px] tracking-wider tabular-nums shrink-0">
              <span className="text-secondary dark:text-[#E85D24] font-bold">
                {formatTime(displayTime)}
              </span>
              <span className="text-outline dark:text-[#4A413B]">/</span>
              <span className="text-on-surface-variant dark:text-[#A69D95]">
                {formatTime(duration)}
              </span>
            </div>
          </div>
        </div>

        {/* Linha 2: Onda Sonora Waveform Interativa */}
        <div
          ref={waveformRef}
          role="slider"
          tabIndex={0}
          aria-label="Progresso da faixa"
          aria-valuemin={0}
          aria-valuemax={Math.floor(duration)}
          aria-valuenow={Math.floor(displayTime)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              onSeek(Math.min(duration, currentTime + 5));
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              onSeek(Math.max(0, currentTime - 5));
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            setIsDragging(false);
            setDragRatio(null);
          }}
          className="relative w-full h-8 flex items-center justify-between gap-[2px] px-0.5 cursor-pointer select-none touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-md"
        >
          {waveformPeaks.map((peak, idx) => {
            const barProgress = (idx + 0.5) / waveformPeaks.length;
            const isFilled = barProgress <= displayRatio;
            const heightPx = Math.round(8 + peak * 22);

            return (
              <span
                key={idx}
                style={{ height: `${heightPx}px` }}
                className={`flex-1 max-w-[4px] rounded-full transition-colors duration-150 ${
                  isFilled
                    ? 'bg-secondary dark:bg-[#D94E18]'
                    : 'bg-outline/85 dark:bg-[#3A332E]'
                }`}
              />
            );
          })}
        </div>

        {/* Linha 3: Fila (e Volume no Desktop) | Anterior • Tocar/Pausar • Próximo | Favoritar visível */}
        <div className="flex items-center justify-between pt-0.5 gap-1.5 sm:gap-2">
          {/* Esquerda: Ver Fila Aleatória + Controle de Volume (apenas Desktop sm+, sem ícone de mutar) */}
          <div className="flex items-center gap-1 relative min-w-[42px] sm:min-w-[84px]" ref={volumeRef}>
            {onOpenQueue && (
              <button
                type="button"
                onClick={onOpenQueue}
                aria-label="Ver lista de reprodução aleatória"
                title="Lista de reprodução gerada"
                className="w-10 h-10 rounded-full bg-surface-container-low/80 dark:bg-[#1E1A17] border border-outline/50 dark:border-[#2C2622] flex items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24] active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <ListMusic className="w-[18px] h-[18px]" strokeWidth={1.9} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setVolumeOpen((v) => !v)}
              aria-label="Ajustar volume"
              aria-expanded={volumeOpen}
              className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center text-on-surface-variant dark:text-[#A69D95] hover:text-secondary dark:hover:text-[#E85D24] hover:bg-surface-container-low dark:hover:bg-[#221D1A] transition-colors cursor-pointer shrink-0"
            >
              <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.9} />
            </button>

            <AnimatePresence>
              {volumeOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="hidden sm:flex absolute bottom-12 left-0 bg-white dark:bg-[#1C1816] border border-outline/70 dark:border-[#2C2622] rounded-2xl shadow-[0_12px_30px_-6px_rgba(26,24,23,0.18)] dark:shadow-[0_14px_30px_-6px_rgba(0,0,0,0.65)] px-3.5 py-2.5 items-center gap-2.5 z-50"
                >
                  <Volume2 className="w-4 h-4 text-secondary dark:text-[#E85D24] shrink-0" />
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.02}
                    value={Math.max(0.05, volume)}
                    onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                    aria-label="Volume"
                    className="w-24 accent-[#C2410C] cursor-pointer"
                  />
                  <span className="font-condensed text-[11px] font-bold text-on-surface-variant dark:text-[#A69D95] tabular-nums w-8 text-right">
                    {Math.round(volume * 100)}%
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Centro: Louvor Anterior + Tocar/Pausar + Próximo Louvor */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={onPrevWorship || onPrevTrack}
              aria-label="Louvor anterior"
              title={prevWorshipTitle ? `Anterior: ${prevWorshipTitle}` : 'Louvor anterior'}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-surface-container-low dark:bg-[#1E1A17] border border-outline/70 dark:border-[#2E2723] shadow-xs flex items-center justify-center text-on-surface dark:text-[#F5F1ED] hover:border-secondary/60 dark:hover:border-[#E85D24]/60 hover:text-secondary dark:hover:text-[#E85D24] hover:bg-surface-container dark:hover:bg-[#26201C] active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <SkipBack className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" strokeWidth={2.1} />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausar música' : 'Reproduzir música'}
              className={`h-10 sm:h-11 px-4 sm:px-6 rounded-full bg-secondary dark:bg-[#D94E18] text-white flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isPlaying
                  ? 'shadow-[0_6px_18px_-2px_rgba(194,65,12,0.45)]'
                  : 'shadow-[0_4px_12px_-2px_rgba(194,65,12,0.3)]'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-white text-white" />
                  <span className="font-condensed text-[12px] tracking-wider uppercase font-semibold">
                    Pausar
                  </span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                  <span className="font-condensed text-[12px] tracking-wider uppercase font-semibold">
                    Tocar
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onNextWorship || onNextTrack}
              aria-label="Próximo louvor"
              title={nextWorshipTitle ? `Próximo: ${nextWorshipTitle}` : 'Próximo louvor'}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-surface-container-low dark:bg-[#1E1A17] border border-outline/70 dark:border-[#2E2723] shadow-xs flex items-center justify-center text-on-surface dark:text-[#F5F1ED] hover:border-secondary/60 dark:hover:border-[#E85D24]/60 hover:text-secondary dark:hover:text-[#E85D24] hover:bg-surface-container dark:hover:bg-[#26201C] active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <SkipForward className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" strokeWidth={2.1} />
            </button>
          </div>

          {/* Direita: Botão de Favorito bem visível no celular e PC */}
          <div className="flex items-center justify-end shrink-0">
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
              aria-pressed={isFavorite}
              className={`h-10 px-3 sm:px-3.5 rounded-full border flex items-center justify-center gap-1.5 font-condensed text-[11px] uppercase tracking-wider font-bold active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isFavorite
                  ? 'bg-secondary dark:bg-[#D94E18] border-secondary dark:border-[#E85D24] text-white shadow-[0_4px_14px_-3px_rgba(194,65,12,0.5)]'
                  : 'bg-secondary/10 dark:bg-[#D94E18]/15 border-secondary/35 dark:border-[#E85D24]/45 text-secondary dark:text-[#FF8A5B] hover:bg-secondary/15 dark:hover:bg-[#D94E18]/25'
              }`}
            >
              <Heart
                className={`w-[16px] h-[16px] transition-transform duration-200 ${
                  isFavorite ? 'fill-white text-white scale-105' : ''
                }`}
                strokeWidth={2.2}
              />
              <span>{isFavorite ? 'Salvo' : 'Favoritar'}</span>
            </button>
          </div>
        </div>

        {/* Indicador Home Bar discreto para mobile */}
        <div className="w-full flex justify-center pt-0.5 sm:hidden" aria-hidden="true">
          <div className="w-28 h-1 rounded-full bg-on-surface/15 dark:bg-white/15" />
        </div>
      </div>
    </aside>
  );
}
