'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Clock, Play, Music2, Sparkles } from 'lucide-react';
import { WorshipSession } from '@/lib/worship-data';

interface MediaGridProps {
  session: WorshipSession;
  onOpenMinistry: () => void;
  onOpenStyle: () => void;
  onOpenVideo: () => void;
}

function isNextImageCompatible(url: string): boolean {
  return (
    url.startsWith('https://lh3.googleusercontent.com/') ||
    url.startsWith('https://picsum.photos/')
  );
}

function SmartCardImage({
  src,
  alt,
  sizes,
  className,
  onError,
}: {
  src: string;
  alt: string;
  sizes: string;
  className: string;
  onError: () => void;
}) {
  if (!src) return null;
  if (isNextImageCompatible(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        referrerPolicy="no-referrer"
        onError={onError}
        className={className}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={onError}
      className={`absolute inset-0 w-full h-full ${className}`}
    />
  );
}

export default function MediaGrid({
  session,
  onOpenMinistry,
  onOpenStyle,
  onOpenVideo,
}: MediaGridProps) {
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const showVideo = session.videoBroadcast.enabled !== false;

  const markFailed = (src: string) => {
    setFailedSrcs((prev) => ({ ...prev, [src]: true }));
  };

  const ministryHasImg =
    Boolean(session.ministry.imageUrl) && !failedSrcs[session.ministry.imageUrl];
  const styleHasImg =
    Boolean(session.styleCategory.imageUrl) &&
    !failedSrcs[session.styleCategory.imageUrl];
  const videoHasImg =
    Boolean(session.videoBroadcast.thumbnailUrl) &&
    !failedSrcs[session.videoBroadcast.thumbnailUrl];

  return (
    <div className="flex flex-col gap-6">
      {/* Grid Simétrico de 2 Quadrados */}
      <section className="grid grid-cols-2 gap-3 w-full" aria-label="Ficha técnica do louvor">
        {/* Quadrado 1: Ministração */}
        <button
          type="button"
          onClick={onOpenMinistry}
          className="aspect-square relative rounded-2xl overflow-hidden bg-surface-container-low dark:bg-[#191614] border border-outline/40 dark:border-[#2C2622] shadow-sm flex flex-col justify-end text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          {ministryHasImg ? (
            <SmartCardImage
              src={session.ministry.imageUrl}
              alt={`${session.ministry.name} - Ministração de Louvor`}
              sizes="(max-width: 768px) 50vw, 240px"
              onError={() => markFailed(session.ministry.imageUrl)}
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#390c00] via-[#6e3a28] to-[#1A1817] flex items-center justify-center">
              <Music2 className="w-10 h-10 text-white/30" />
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
          <div className="relative z-10 p-3.5 flex flex-col">
            <span className="font-condensed text-[10px] tracking-widest uppercase text-secondary-fixed dark:text-[#FF8A5B] font-bold">
              {session.ministry.kicker}
            </span>
            <h4 className="font-sans text-[15px] font-semibold text-white leading-tight mt-0.5 truncate">
              {session.ministry.name}
            </h4>
            <span className="font-sans text-[11px] text-white/80 tracking-wide mt-0.5 truncate">
              {session.ministry.role}
            </span>
          </div>
        </button>

        {/* Quadrado 2: Estilo & Raiz */}
        <button
          type="button"
          onClick={onOpenStyle}
          className="aspect-square relative rounded-2xl overflow-hidden bg-surface-container-low dark:bg-[#191614] border border-outline/40 dark:border-[#2C2622] shadow-sm flex flex-col justify-end text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          {styleHasImg ? (
            <SmartCardImage
              src={session.styleCategory.imageUrl}
              alt={`${session.styleCategory.name} - ${session.styleCategory.subtitle}`}
              sizes="(max-width: 768px) 50vw, 240px"
              onError={() => markFailed(session.styleCategory.imageUrl)}
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#1A1817] via-[#4d4541] to-[#C2410C]/70 flex items-center justify-center">
              <Sparkles className="w-10 h-10 text-white/30" />
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
          <div className="relative z-10 p-3.5 flex flex-col">
            <span className="font-condensed text-[10px] tracking-widest uppercase text-secondary-fixed dark:text-[#FF8A5B] font-bold">
              {session.styleCategory.kicker}
            </span>
            <h4 className="font-sans text-[15px] font-semibold text-white leading-tight mt-0.5 truncate">
              {session.styleCategory.name}
            </h4>
            <span className="font-sans text-[11px] text-white/80 tracking-wide mt-0.5 truncate">
              {session.styleCategory.subtitle}
            </span>
          </div>
        </button>
      </section>

      {/* Link da Transmissão com Formato YouTube (16:9) */}
      {showVideo && (
        <section className="flex flex-col gap-2" aria-label="Culto em Vídeo">
          <div className="flex items-center justify-between gap-2">
            <span className="font-condensed text-[14px] uppercase tracking-wider text-on-surface dark:text-[#F5F1ED] font-semibold">
              {session.videoBroadcast.title}
            </span>
            <span className="font-sans text-[11px] text-on-surface-variant dark:text-[#A69D95] truncate">
              {session.videoBroadcast.subtitle}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenVideo}
            className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-sm border border-outline/50 dark:border-[#2C2622] group cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            {videoHasImg ? (
              <SmartCardImage
                src={session.videoBroadcast.thumbnailUrl}
                alt={session.videoBroadcast.title}
                sizes="(max-width: 768px) 100vw, 480px"
                onError={() => markFailed(session.videoBroadcast.thumbnailUrl)}
                className="object-cover group-hover:scale-[1.02] transition-transform duration-500 ease-out"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-tr from-[#1A1817] via-[#2b2421] to-[#C2410C]/40" />
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/40" />

            <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15">
              <span className="w-4 h-3 rounded-[3px] bg-[#FF0000] flex items-center justify-center">
                <Play className="w-2 h-2 text-white fill-white ml-0.5" />
              </span>
              <span className="font-condensed text-[10px] font-bold text-white tracking-widest uppercase">
                {session.videoBroadcast.badge}
              </span>
            </div>

            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-md border border-white/40 flex items-center justify-center text-white shadow-lg group-hover:scale-110 active:scale-95 transition-transform duration-200">
                <Play className="w-7 h-7 fill-white text-white ml-0.5" />
              </div>
            </div>

            <div className="absolute bottom-0 inset-x-0 p-3 bg-gradient-to-t from-black/90 to-transparent flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-white/95 min-w-0">
                <Clock className="w-4 h-4 text-secondary shrink-0" />
                <span className="font-sans text-[12px] font-medium truncate">
                  {session.videoBroadcast.ctaText}
                </span>
              </div>
              <span className="font-condensed text-[11px] font-bold px-2 py-0.5 rounded bg-secondary text-white uppercase tracking-wider shrink-0 tabular-nums">
                {session.videoBroadcast.timestampLabel}
              </span>
            </div>
          </button>
        </section>
      )}
    </div>
  );
}
