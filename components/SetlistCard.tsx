'use client';

import { useState } from 'react';
import { ListMusic, Volume2, Pause, BookOpen, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MedleyTrack, formatTime } from '@/lib/worship-data';

interface SetlistCardProps {
  tracks: MedleyTrack[];
  activeTrackId: string;
  isPlaying: boolean;
  totalDurationSec: number;
  onSelectTrack: (track: MedleyTrack) => void;
}

export default function SetlistCard({
  tracks,
  activeTrackId,
  isPlaying,
  totalDurationSec,
  onSelectTrack,
}: SetlistCardProps) {
  const [openLyricsIds, setOpenLyricsIds] = useState<Record<string, boolean>>({});

  function toggleLyrics(trackId: string, e: React.MouseEvent) {
    e.stopPropagation();
    setOpenLyricsIds((prev) => ({
      ...prev,
      [trackId]: !prev[trackId],
    }));
  }

  return (
    <section
      aria-label="Ordem do Medley"
      className="flex flex-col rounded-2xl bg-surface-container-lowest dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] shadow-[0_4px_20px_-8px_rgba(27,24,23,0.06)] dark:shadow-none overflow-hidden transition-colors"
    >
      <div className="px-3.5 py-2.5 border-b border-outline/40 dark:border-[#2C2622] bg-surface-container-low/50 dark:bg-[#151210] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-secondary dark:text-[#E85D24] shrink-0" strokeWidth={2} />
          <span className="font-condensed text-[13px] uppercase tracking-wider text-on-surface dark:text-[#F5F1ED] font-semibold">
            Ordem do Medley
          </span>
        </div>
        <span className="font-condensed text-secondary dark:text-[#E85D24] font-bold tracking-widest text-[11px] uppercase tabular-nums whitespace-nowrap">
          {tracks.length} {tracks.length === 1 ? 'Louvor' : 'Louvores'} • {formatTime(totalDurationSec)}
        </span>
      </div>

      <div className="divide-y divide-outline/30 dark:divide-[#2C2622]">
        {tracks.map((track) => {
          const isActive = track.id === activeTrackId;
          const isLyricsOpen = Boolean(openLyricsIds[track.id]);

          return (
            <article
              key={track.id}
              onClick={() => onSelectTrack(track)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTrack(track);
                }
              }}
              aria-current={isActive ? 'true' : undefined}
              className={`p-3 transition-colors flex flex-col gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-secondary ${
                isActive
                  ? 'bg-surface-container-low/50 dark:bg-[#221D1A]'
                  : 'hover:bg-surface-container-low/25 dark:hover:bg-[#1E1A17]'
              }`}
            >
              <div className="flex items-start justify-between gap-2 min-h-[44px]">
                <div className="flex items-center gap-2.5 min-w-0">
                  {isActive ? (
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        isPlaying
                          ? 'bg-secondary dark:bg-[#D94E18] text-white'
                          : 'bg-secondary/15 dark:bg-[#D94E18]/20 text-secondary dark:text-[#E85D24]'
                      }`}
                    >
                      {isPlaying ? (
                        <Volume2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                      ) : (
                        <Pause className="w-3.5 h-3.5" strokeWidth={2.2} />
                      )}
                    </div>
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-surface-container dark:bg-[#26211D] flex items-center justify-center shrink-0 text-on-surface-variant dark:text-[#A69D95] font-condensed text-[12px] font-semibold tabular-nums">
                      {track.number}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-sans text-[14px] font-semibold text-on-surface dark:text-[#F5F1ED] truncate">
                        {track.title}
                      </h3>
                      {isActive && (
                        <span className="font-condensed text-[10px] font-bold tracking-wider uppercase text-secondary dark:text-[#E85D24] whitespace-nowrap">
                          {isPlaying ? 'Tocando' : 'Pausado'}
                        </span>
                      )}
                    </div>
                    <p className="font-sans text-[11px] text-on-surface-variant dark:text-[#A69D95] truncate mt-0.5">
                      {track.artist}
                    </p>
                  </div>
                </div>

                <span
                  className={`font-condensed text-[11px] tracking-wider shrink-0 tabular-nums pt-1 ${
                    isActive
                      ? 'font-bold text-secondary dark:text-[#E85D24]'
                      : 'font-medium text-on-surface-variant dark:text-[#A69D95]'
                  }`}
                >
                  {track.timeRangeLabel}
                </span>
              </div>

              <div className="pl-9 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={(e) => toggleLyrics(track.id, e)}
                  aria-expanded={isLyricsOpen}
                  className={`inline-flex items-center gap-1.5 min-h-[32px] py-1 px-1 -ml-1 rounded-md text-[11px] font-medium transition-colors w-fit cursor-pointer ${
                    isActive
                      ? 'text-secondary dark:text-[#E85D24] hover:text-secondary-container'
                      : 'text-on-surface-variant dark:text-[#A69D95] hover:text-on-surface dark:hover:text-[#F5F1ED]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  <span>{isLyricsOpen ? 'Ocultar letra' : 'Ver letra'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isLyricsOpen ? 'rotate-180' : ''
                    }`}
                    strokeWidth={2}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isLyricsOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      onClick={(e) => e.stopPropagation()}
                      className="overflow-hidden"
                    >
                      <div className="rounded-lg bg-surface-container-low dark:bg-[#141110] p-2.5 border border-outline/40 dark:border-[#2C2622] text-on-surface/90 dark:text-[#E6DFD8] text-[12px] leading-relaxed italic font-sans">
                        {track.lyrics.length > 0 ? (
                          track.lyrics.map((line, idx) => (
                            <p key={idx} className={idx > 0 ? 'mt-1' : ''}>
                              {line}
                            </p>
                          ))
                        ) : (
                          <p>Letra não cadastrada para esta faixa.</p>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
