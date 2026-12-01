'use client';

import { useEffect, useMemo, useRef } from 'react';
import {
  X,
  Play,
  Pause,
  Rewind,
  FastForward,
  Disc3,
  Music2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MedleyTrack, WorshipSession, formatTime } from '@/lib/worship-data';

interface AppleLyricsModalProps {
  open: boolean;
  onClose: () => void;
  session: WorshipSession;
  tracks: MedleyTrack[];
  activeTrackIndex: number;
  selectedTrackIndex: number;
  onSelectLyricsTrackIndex: (idx: number) => void;
  onJumpAndPlayTrack: (track: MedleyTrack) => void;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSeek: (sec: number) => void;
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

export default function AppleLyricsModal({
  open,
  onClose,
  session,
  tracks,
  activeTrackIndex,
  selectedTrackIndex,
  onSelectLyricsTrackIndex,
  onJumpAndPlayTrack,
  isPlaying,
  currentTime,
  duration,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onSeek,
}: AppleLyricsModalProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const safeIdx = Math.max(0, Math.min(tracks.length - 1, selectedTrackIndex));
  const displayedTrack: MedleyTrack | undefined = tracks[safeIdx] || tracks[0];
  const stanzas = useMemo(
    () => buildStanzas(displayedTrack?.lyrics || []),
    [displayedTrack?.lyrics]
  );

  useEffect(() => {
    if (open && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [open, safeIdx]);

  const coverUrl = session.ministry?.imageUrl || session.styleCategory?.imageUrl || '';
  const safeDuration = Math.max(1, duration || session.defaultDurationSec || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="apple-lyrics-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Letra do louvor"
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 36 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[115] flex flex-col overflow-hidden bg-[#181C1F] text-white"
        >
          {/* Fundo adaptado à capa principal do cantor (Apple Music frosted backdrop) */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={coverUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center scale-125 blur-[44px] saturate-[1.4] brightness-[0.42] transform-gpu"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#2B1F1B] via-[#1A1C20] to-[#39160A]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/25 to-black/75" />
          </div>

          {/* Handle + Cabeçalho estilo Apple Music */}
          <header className="relative z-10 pt-safe border-b border-white/10 backdrop-blur-md bg-black/20">
            <div className="px-5 sm:px-8 pt-4 pb-3.5 max-w-2xl mx-auto flex flex-col gap-3">
              <div className="w-10 h-1 rounded-full bg-white/35 mx-auto" aria-hidden="true" />

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-white/10 border border-white/15 shadow-md shrink-0">
                    {coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={coverUrl}
                        alt={session.ministry?.name || 'Capa'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-5 h-5 text-[#E85D24]" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <h2 className="font-sans text-[17px] sm:text-[18px] font-bold text-white leading-tight truncate">
                      {displayedTrack?.title || session.titleParts[0]}
                    </h2>
                    <p className="font-sans text-[13px] text-white/70 truncate mt-0.5">
                      {displayedTrack?.artist || session.ministry?.name}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar letras"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Seletor de faixas caso o medley tenha mais de 1 música */}
              {tracks.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {tracks.map((tr, idx) => {
                    const isSelected = idx === safeIdx;
                    const isCurrentPlaying = idx === activeTrackIndex;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => {
                          onSelectLyricsTrackIndex(idx);
                          onJumpAndPlayTrack(tr);
                        }}
                        className={`h-8 px-3 rounded-full text-[12px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-white text-[#1A1817] shadow-sm'
                            : 'bg-white/12 text-white/80 hover:bg-white/20'
                        }`}
                      >
                        <span className="font-condensed text-[11px] opacity-70 tabular-nums">
                          {tr.number}
                        </span>
                        <span>{tr.title}</span>
                        {isCurrentPlaying && (
                          <Music2
                            className={`w-3 h-3 ${
                              isSelected ? 'text-[#C2410C]' : 'text-[#FF8A5B]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </header>

          {/* Área de rolagem da letra estilo Apple Music */}
          <div
            ref={scrollContainerRef}
            className="relative z-10 flex-1 overflow-y-auto no-scrollbar px-6 sm:px-10 py-8"
          >
            <div className="max-w-2xl mx-auto">
              {stanzas.length > 0 ? (
                <div className="flex flex-col gap-7 pb-10">
                  {stanzas.map((stanza, sIdx) => (
                    <div key={sIdx} className="flex flex-col gap-2">
                      {stanza.map((line, lIdx) => (
                        <p
                          key={lIdx}
                          className="font-sans text-[23px] sm:text-[28px] leading-[1.35] font-bold tracking-tight text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.28)]"
                        >
                          {line}
                        </p>
                      ))}
                    </div>
                  ))}

                  <div className="pt-4 border-t border-white/10 text-[12.5px] font-sans text-white/55">
                    Ministração: {session.ministry?.name} · {session.badgeLabel}
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center">
                    <Music2 className="w-5 h-5 text-white/70" />
                  </div>
                  <p className="font-sans text-[18px] font-semibold text-white/90">
                    Letra não cadastrada para esta faixa
                  </p>
                  <p className="font-sans text-[13px] text-white/60 max-w-xs">
                    Continue adorando e acompanhando a ministração ao vivo.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Barra inferior compacta dentro do popup de letras */}
          <footer className="relative z-10 px-6 sm:px-10 pt-3 pb-5 pb-safe bg-gradient-to-t from-black/65 via-black/40 to-transparent backdrop-blur-md border-t border-white/10">
            <div className="max-w-2xl mx-auto flex flex-col gap-3">
              {/* Progresso interativo */}
              <div className="flex flex-col gap-1.5">
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Progresso do áudio"
                  aria-valuemin={0}
                  aria-valuemax={Math.floor(safeDuration)}
                  aria-valuenow={Math.floor(currentTime)}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(
                      0,
                      Math.min(1, (e.clientX - rect.left) / rect.width)
                    );
                    onSeek(ratio * safeDuration);
                  }}
                  className="w-full h-2 rounded-full bg-white/20 cursor-pointer overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-white/90 transition-[width] duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-sans font-medium text-white/60 tabular-nums">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-10">
                <button
                  type="button"
                  onClick={onPrevTrack}
                  aria-label="Música anterior"
                  className="w-11 h-11 rounded-full flex items-center justify-center text-white/85 hover:text-white active:scale-90 transition-all cursor-pointer"
                >
                  <Rewind className="w-6 h-6 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
                  className="w-14 h-14 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 flex items-center justify-center text-white active:scale-95 transition-all cursor-pointer"
                >
                  {isPlaying ? (
                    <Pause className="w-6 h-6 fill-white" />
                  ) : (
                    <Play className="w-6 h-6 fill-white ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onNextTrack}
                  aria-label="Próxima música"
                  className="w-11 h-11 rounded-full flex items-center justify-center text-white/85 hover:text-white active:scale-90 transition-all cursor-pointer"
                >
                  <FastForward className="w-6 h-6 fill-current" />
                </button>
              </div>
            </div>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
