'use client';

import {
  useState,
  useMemo,
  useEffect,
  useCallback,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import {
  Play,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  Sparkles,
  Church,
  Instagram,
  X,
  MapPin,
  ExternalLink,
  Plus,
  Check,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  WorshipSession,
  PlayerThemeMode,
  GLOBAL_THEME_STORAGE_KEY,
  GLOBAL_THEME_CHANGE_EVENT,
  formatTime,
  computeRelativeDateLabel,
  isWithinLastWeek,
  classifyWorshipStyle,
} from '@/lib/worship-data';
import {
  useSupabaseAccount,
  toggleCloudFavorite,
} from '@/lib/supabase-client';
import {
  readLocalContinueListening,
  subscribeListeningChanges,
  normalizeListeningPosition,
} from '@/lib/listening-store';
import { useGlobalPlayer } from './GlobalPlayerProvider';

const CHURCH_LOGO_URL = 'https://i.ibb.co/bg5B2TgZ/logo.png';
const CHURCH_INSTAGRAM_URL = 'https://www.instagram.com/recalagoas/';

const LEGACY_HOME_THEME_KEY = 'rec-music-home-theme-v2';
const emptySubscribe = () => () => {};

function subscribeHomeTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(GLOBAL_THEME_CHANGE_EVENT, callback);
  };
}

interface ChurchLogoBadgeProps {
  sizeClass?: string;
}

function ChurchLogoBadge({ sizeClass = 'w-10 h-10' }: ChurchLogoBadgeProps) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-secondary/10 border border-outline/50 dark:border-[#2C2622] flex items-center justify-center shrink-0`}
      >
        <Church className="w-5 h-5 text-secondary dark:text-[#E85D24]" />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-white ring-1 ring-outline/60 dark:ring-white/20 p-0.5 flex items-center justify-center shrink-0 shadow-sm overflow-hidden`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={CHURCH_LOGO_URL}
        alt="Logo oficial da Igreja Reviver Em Cristo"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover rounded-full"
      />
    </div>
  );
}

interface SingerCoverImageProps {
  src?: string;
  alt: string;
  singerName: string;
  className?: string;
  onAspectDetected?: (orientation: 'portrait' | 'square' | 'landscape') => void;
}

function SingerCoverImage({
  src,
  alt,
  singerName,
  className = 'w-full h-full object-cover',
  onAspectDetected,
}: SingerCoverImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showFallback = !src || failedSrc === src;

  if (showFallback) {
    const initials = singerName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#2B201B] via-[#1C1613] to-[#39160A] flex flex-col items-center justify-center gap-2 text-[#F5F1ED]/85 select-none">
        <Disc3 className="w-8 h-8 text-[#E85D24]" />
        {initials && (
          <span className="font-display text-lg tracking-wider text-[#F5F1ED]/70">
            {initials}
          </span>
        )}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onLoad={(e) => {
        if (!onAspectDetected) return;
        const { naturalWidth, naturalHeight } = e.currentTarget;
        if (!naturalWidth || !naturalHeight) return;
        const ratio = naturalWidth / naturalHeight;
        if (ratio > 1.2) {
          onAspectDetected('landscape');
        } else if (ratio >= 0.85) {
          onAspectDetected('square');
        } else {
          onAspectDetected('portrait');
        }
      }}
      onError={() => setFailedSrc(src || '')}
      className={className}
    />
  );
}

function withAutoplayHref(href?: string, slug?: string): string {
  const base = href || (slug ? `/p/${slug}` : '/');
  let next = base;
  if (!/(?:\?|&)autoplay=1(?:&|$)/.test(next)) {
    next = `${next}${next.includes('?') ? '&' : '?'}autoplay=1`;
  }
  if (!/(?:\?|&)queue=fresh(?:&|$)/.test(next)) {
    next = `${next}${next.includes('?') ? '&' : '?'}queue=fresh`;
  }
  return next;
}

function SpinningHalfVinyl({ singerName }: { singerName: string }) {
  return (
    <motion.div
      aria-hidden="true"
      animate={{ rotate: 360 }}
      transition={{ repeat: Infinity, duration: 14, ease: 'linear' }}
      className="pointer-events-none select-none w-[290px] h-[290px] xl:w-[328px] xl:h-[328px] rounded-full shadow-[0_24px_65px_-12px_rgba(0,0,0,0.92)] flex items-center justify-center will-change-transform"
      style={{
        background:
          'conic-gradient(from 40deg, #161412 0deg, #2B2521 50deg, #100E0D 110deg, #27211E 180deg, #12100F 250deg, #2E2723 310deg, #161412 360deg)',
      }}
    >
      {/* Sulcos concêntricos do vinil */}
      <div className="w-[92%] h-[92%] rounded-full border border-white/[0.08] flex items-center justify-center">
        <div className="w-[82%] h-[82%] rounded-full border border-white/[0.06] flex items-center justify-center">
          <div className="w-[70%] h-[70%] rounded-full border border-white/[0.07] flex items-center justify-center">
            <div className="w-[56%] h-[56%] rounded-full border border-white/[0.06] flex items-center justify-center">
              {/* Selo central laranja */}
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
    </motion.div>
  );
}

interface HeroSpotlightProps {
  sessions: WorshipSession[];
  getRelativeLabel: (session: WorshipSession) => string;
  isUserSignedIn: boolean;
  favoriteSlugs: Set<string>;
  onToggleFavorite: (session: WorshipSession, currentlyFav: boolean) => void;
  onRequireAuth: () => void;
  onPlaySession: (session: WorshipSession) => void;
}

function HeroSpotlight({
  sessions,
  getRelativeLabel,
  isUserSignedIn,
  favoriteSlugs,
  onToggleFavorite,
  onRequireAuth,
  onPlaySession,
}: HeroSpotlightProps) {
  const [heroIndex, setHeroIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [orientation, setOrientation] = useState<'portrait' | 'square' | 'landscape'>('portrait');

  useEffect(() => {
    if (sessions.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % sessions.length);
    }, 15000);
    return () => clearInterval(timer);
  }, [isPaused, sessions.length]);

  const activeIdx = sessions.length > 0 ? heroIndex % sessions.length : 0;
  const session = sessions[activeIdx];
  const isSavedFav = Boolean(session && isUserSignedIn && favoriteSlugs.has(session.slug));

  const toggleHeroFav = useCallback(() => {
    if (!session) return;
    if (!isUserSignedIn) {
      onRequireAuth();
      return;
    }
    onToggleFavorite(session, isSavedFav);
  }, [isSavedFav, isUserSignedIn, onRequireAuth, onToggleFavorite, session]);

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

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative w-full overflow-hidden bg-[#0F0D0C] border-b border-outline/40 dark:border-[#2A2420]"
    >
      {/* MOBILE HERO (< lg): Estilo cartaz vertical full-bleed limpo e centralizado */}
      <div className="lg:hidden relative min-h-[540px] h-[72svh] max-h-[670px] w-full flex flex-col justify-end overflow-hidden bg-[#0F0D0C]">
        <AnimatePresence mode="wait">
          <motion.div
            key={`mob-bg-${session.id}`}
            initial={{ opacity: 0.25, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.2 }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
            className="absolute inset-0"
          >
            <SingerCoverImage
              src={session.ministry.imageUrl}
              alt={session.ministry.name}
              singerName={session.ministry.name}
              className="w-full h-full object-cover object-top"
            />
          </motion.div>
        </AnimatePresence>

        {/* Gradientes verticais suaves para leitura nítida sem poluir */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-[#0B0A09]" />
        <div className="absolute inset-x-0 bottom-0 h-[66%] bg-gradient-to-t from-[#0B0A09] via-[#0B0A09]/85 to-transparent" />

        {/* Conteúdo Mobile Centralizado */}
        <div className="relative z-10 w-full px-5 pb-5 pt-24 flex flex-col items-center text-center gap-2.5">
          <AnimatePresence mode="wait">
            <motion.div
              key={`mob-copy-${session.id}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.4 }}
              className="w-full max-w-sm flex flex-col items-center gap-2"
            >
              <h1 className="font-display text-[32px] sm:text-[38px] leading-[1.02] tracking-wide uppercase text-white [text-wrap:balance] drop-shadow-md">
                {title}
              </h1>

              <div className="flex flex-wrap items-center justify-center gap-1.5 text-[12px] text-white/90 font-sans">
                <span className="w-5 h-5 rounded-full bg-secondary text-white font-condensed text-[9px] font-bold inline-flex items-center justify-center shrink-0">
                  REC
                </span>
                <span className="font-semibold text-white">
                  {session.styleCategory.name}
                </span>
                <span aria-hidden="true" className="text-white/45">
                  ·
                </span>
                <span className="text-white/85">{relativeLabel}</span>
                <span aria-hidden="true" className="text-white/45">
                  ·
                </span>
                <span className="tabular-nums text-white/85">
                  {formatTime(session.defaultDurationSec)}
                </span>
              </div>

              <p className="font-sans text-[12.5px] font-bold text-white tracking-tight">
                {session.badgeLabel} · {session.ministry.name}
              </p>

              {/* CTA Principal Branco + Botão Circular + Favorito */}
              <div className="w-full flex items-center justify-center gap-3 mt-1.5">
                <Link
                  href={href}
                  onClick={() => onPlaySession(session)}
                  className="flex-1 max-w-[244px] h-12 rounded-full bg-white hover:bg-white/95 text-[#1A1817] font-sans text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.65)] active:scale-[0.98] transition-all whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-[#1A1817] text-[#1A1817]" />
                  <span>Ouvir Agora</span>
                </Link>

                <button
                  type="button"
                  onClick={toggleHeroFav}
                  aria-label={
                    isSavedFav
                      ? 'Remover dos favoritos'
                      : 'Salvar nos favoritos'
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
                </button>
              </div>

              <span className="font-sans text-[11px] text-white/65 tracking-tight">
                {session.tracks.length}{' '}
                {session.tracks.length === 1
                  ? 'louvor gravado ao vivo · toque para iniciar'
                  : 'louvores neste medley · inicia automaticamente'}
              </span>
            </motion.div>
          </AnimatePresence>

          {/* Pontos indicadores centralizados */}
          {sessions.length > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              {sessions.map((item, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setHeroIndex(idx)}
                    aria-label={`Ver destaque ${idx + 1}: ${item.titleParts.join(' + ')}`}
                    className={`rounded-full transition-all duration-300 cursor-pointer ${
                      isActive
                        ? 'w-2.5 h-2.5 bg-white scale-110'
                        : 'w-2 h-2 bg-white/35 hover:bg-white/65'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* DESKTOP HERO (lg:+): Dinâmico a cada 15s com metade do disco de vinil girando atrás da foto */}
      <div className="hidden lg:flex relative min-h-[470px] items-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={`desk-bg-${session.id}`}
            initial={{ opacity: 0.25 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0.2 }}
            transition={{ duration: 0.85 }}
            className="absolute inset-0 bg-[#0F0D0C] overflow-hidden"
          >
            <SingerCoverImage
              src={session.ministry.imageUrl}
              alt={session.ministry.name}
              singerName={session.ministry.name}
              onAspectDetected={setOrientation}
              className="w-full h-full object-cover object-center scale-125 blur-3xl opacity-45 saturate-125"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F0D0C] via-[#0F0D0C]/65 to-[#0F0D0C]/45" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0F0D0C] via-[#0F0D0C]/80 to-[#0F0D0C]/25" />
          </motion.div>
        </AnimatePresence>

        <div className="relative z-10 w-full max-w-7xl mx-auto px-8 py-12">
          <div className="grid grid-cols-12 items-center gap-10">
            {/* Esquerda: Título e Ação */}
            <div className="col-span-7 flex flex-col gap-3">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`desk-copy-${session.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.45 }}
                  className="flex flex-col gap-3"
                >
                  <span className="font-condensed text-[12px] uppercase tracking-[0.16em] text-[#FF8A5B] font-bold">
                    {session.badgeLabel} · Em Destaque ({activeIdx + 1}/{sessions.length})
                  </span>

                  <h1 className="font-display text-[48px] xl:text-[54px] leading-[1.03] tracking-wide uppercase text-white [text-wrap:balance]">
                    {session.titleParts.map((part, idx) => (
                      <span key={idx}>
                        {idx > 0 && <span className="text-[#E85D24]"> + </span>}
                        {part}
                      </span>
                    ))}
                  </h1>

                  <div className="flex flex-wrap items-center gap-2 text-[14px] text-white/85 font-sans">
                    <span className="font-semibold text-white">
                      {session.ministry.name}
                    </span>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span>{session.styleCategory.name}</span>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span>{relativeLabel}</span>
                    <span aria-hidden="true" className="text-white/40">
                      ·
                    </span>
                    <span className="tabular-nums">
                      {formatTime(session.defaultDurationSec)}
                    </span>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center gap-3.5">
                    <Link
                      href={href}
                      onClick={() => onPlaySession(session)}
                      className="h-12 px-6 rounded-full bg-[#D94E18] hover:bg-[#E85D24] text-white font-condensed text-[13px] uppercase tracking-wider font-bold inline-flex items-center gap-2 shadow-[0_10px_28px_-4px_rgba(217,78,24,0.5)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Ouvir Agora</span>
                    </Link>

                    <span className="text-[12px] font-sans text-white/75 tabular-nums">
                      {session.tracks.length}{' '}
                      {session.tracks.length === 1
                        ? 'louvor neste momento'
                        : 'louvores neste medley'}
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Controles de troca do destaque a cada 15s */}
              {sessions.length > 1 && (
                <div className="pt-3 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setHeroIndex((prev) => (prev - 1 + sessions.length) % sessions.length)
                    }
                    aria-label="Destaque anterior"
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-2">
                    {sessions.map((item, idx) => {
                      const isActive = idx === activeIdx;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setHeroIndex(idx)}
                          aria-label={`Selecionar ${item.titleParts.join(' + ')}`}
                          className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                            isActive
                              ? 'w-8 bg-[#E85D24]'
                              : 'w-2 bg-white/30 hover:bg-white/60'
                          }`}
                        />
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setHeroIndex((prev) => (prev + 1) % sessions.length)}
                    aria-label="Próximo destaque"
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Direita: Capa do Cantor + Metade do Disco de Vinil girando atrás */}
            <div className="col-span-5 flex justify-center xl:justify-end pr-12 xl:pr-16">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`desk-cover-${session.id}`}
                  initial={{ opacity: 0, x: 18, scale: 0.97 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -12, scale: 0.98 }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  className="relative flex items-center"
                >
                  {/* Metade do Disco de Vinil aparecendo à direita da capa */}
                  <div className="absolute -right-24 xl:-right-28 top-1/2 -translate-y-1/2 z-0">
                    <SpinningHalfVinyl singerName={session.ministry.name} />
                  </div>

                  {/* Capa do Cantor em primeiro plano */}
                  <Link
                    href={href}
                    onClick={() => onPlaySession(session)}
                    aria-label={`Ouvir ${title}`}
                    className={`group relative z-10 ${desktopFrameClass} rounded-3xl overflow-hidden bg-[#191614] ring-1 ring-white/20 shadow-[0_30px_80px_-15px_rgba(0,0,0,0.95)] transition-all duration-500`}
                  >
                    <SingerCoverImage
                      src={session.ministry.imageUrl}
                      alt={`${session.ministry.name} — ${title}`}
                      singerName={session.ministry.name}
                      className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />

                    <div className="absolute top-4 right-4 w-11 h-11 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white group-hover:bg-[#D94E18] group-hover:border-[#D94E18] group-hover:scale-105 transition-all">
                      <Play className="w-4 h-4 fill-white ml-0.5" />
                    </div>

                    <div className="absolute inset-x-0 bottom-0 p-5 flex flex-col gap-0.5">
                      <span className="font-condensed text-[11px] uppercase tracking-[0.14em] font-bold text-[#FF8A5B]">
                        {session.ministry.kicker || 'MINISTRAÇÃO'}
                      </span>
                      <span className="font-sans text-[16px] font-bold text-white leading-tight truncate">
                        {session.ministry.name}
                      </span>
                      <span className="font-sans text-[12px] text-white/75 truncate">
                        {session.ministry.role || session.styleCategory.name}
                      </span>
                    </div>
                  </Link>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

type WorshipCardProps = {
  session: WorshipSession;
  relativeLabel: string;
  aspectClass?: string;
  onPlaySession?: (session: WorshipSession) => void;
};

function WorshipCoverCard({
  session,
  relativeLabel,
  aspectClass = 'aspect-[4/5]',
  onPlaySession,
}: WorshipCardProps) {
  const href = withAutoplayHref(session.href, session.slug);
  const title = session.titleParts.join(' + ');

  return (
    <Link
      href={href}
      onClick={() => onPlaySession?.(session)}
      className="group relative flex flex-col shrink-0 w-[168px] sm:w-[196px] md:w-[216px] snap-start focus:outline-none"
    >
      <div
        className={`relative w-full ${aspectClass} rounded-2xl overflow-hidden bg-[#191614] border border-outline/40 dark:border-[#2C2622] shadow-sm transition-transform duration-300 ease-out group-hover:-translate-y-1`}
      >
        <SingerCoverImage
          src={session.ministry.imageUrl}
          alt={`${session.ministry.name} — ${title}`}
          singerName={session.ministry.name}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/10" />

        <div className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white opacity-90 group-hover:bg-[#D94E18] group-hover:border-[#D94E18] group-hover:scale-105 transition-all">
          <Play className="w-4 h-4 fill-white ml-0.5" />
        </div>

        <div className="absolute inset-x-0 bottom-0 p-3.5 flex flex-col gap-1">
          <span className="font-condensed text-[11px] uppercase tracking-wider font-bold text-[#FF8A5B] truncate">
            {session.ministry.name}
          </span>
          <h3 className="font-display text-[17px] leading-[20px] tracking-wide uppercase text-white line-clamp-2">
            {title}
          </h3>
          <div className="flex items-center gap-1.5 text-[11px] text-white/75 font-sans mt-0.5 truncate">
            <span className="truncate">{relativeLabel || session.recordedDate}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums shrink-0">
              {formatTime(session.defaultDurationSec)}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

interface CategoryRailProps {
  id: string;
  title: string;
  subtitle: string;
  items: WorshipSession[];
  getRelativeLabel: (session: WorshipSession) => string;
  onPlaySession?: (session: WorshipSession) => void;
}

function CategoryRail({
  id,
  title,
  subtitle,
  items,
  getRelativeLabel,
  onPlaySession,
}: CategoryRailProps) {
  if (items.length === 0) return null;

  return (
    <section id={id} className="flex flex-col gap-3.5 scroll-mt-20">
      <div className="flex items-end justify-between gap-4 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        <div className="min-w-0">
          <h2 className="font-display text-[22px] sm:text-[26px] leading-tight tracking-wide uppercase text-on-surface dark:text-[#F5F1ED]">
            {title}
          </h2>
          <p className="font-sans text-[12px] sm:text-[13px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
            {subtitle}
          </p>
        </div>
        <span className="font-condensed text-[12px] uppercase tracking-widest font-bold text-secondary dark:text-[#E85D24] shrink-0 tabular-nums">
          {items.length} {items.length === 1 ? 'sessão' : 'sessões'}
        </span>
      </div>

      <div className="w-full overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-6 lg:scroll-pl-8 scroll-pr-4 sm:scroll-pr-6 lg:scroll-pr-8">
        <div className="flex gap-3.5 sm:gap-4 px-4 sm:px-6 lg:px-8 w-max min-w-full lg:max-w-7xl lg:mx-auto">
          {items.map((item) => (
            <WorshipCoverCard
              key={`${id}-${item.id}`}
              session={item}
              relativeLabel={getRelativeLabel(item)}
              onPlaySession={onPlaySession}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

interface NetflixHomeShellProps {
  initialSessions: WorshipSession[];
}

export default function NetflixHomeShell({
  initialSessions,
}: NetflixHomeShellProps) {
  const [churchModalOpen, setChurchModalOpen] = useState(false);
  const { deviceId, favorites, progress, refresh } = useSupabaseAccount();
  const { playSession } = useGlobalPlayer();

  const sessionMap = useMemo(
    () => new Map(initialSessions.map((s) => [s.slug, s])),
    [initialSessions]
  );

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

  const localContinueRaw = useSyncExternalStore(
    subscribeListeningChanges,
    () => JSON.stringify(readLocalContinueListening()),
    () => '[]'
  );

  const continueListeningItems = useMemo(() => {
    const sessionMap = new Map(initialSessions.map((s) => [s.slug, s]));
    const merged = new Map<
      string,
      {
        slug: string;
        title: string;
        singer: string;
        imageUrl?: string;
        positionSec: number;
        durationSec: number;
        updatedAt: string;
      }
    >();

    try {
      const localList = JSON.parse(localContinueRaw) as ReturnType<
        typeof readLocalContinueListening
      >;
      for (const item of localList) {
        if (!item?.slug) continue;
        const cat = sessionMap.get(item.slug);
        merged.set(item.slug, {
          slug: item.slug,
          title: item.title || cat?.titleParts.join(' + ') || item.slug,
          singer: item.singer || cat?.ministry?.name || 'Ministério',
          imageUrl: item.imageUrl || cat?.ministry?.imageUrl,
          positionSec: Number(item.positionSec || 0),
          durationSec: Math.max(
            1,
            Number(item.durationSec || cat?.defaultDurationSec || 1)
          ),
          updatedAt: item.updatedAt,
        });
      }
    } catch {
      // Ignore malformed JSON
    }

    for (const row of progress) {
      const cat = sessionMap.get(row.slug);
      merged.set(row.slug, {
        slug: row.slug,
        title: row.title || cat?.titleParts.join(' + ') || row.slug,
        singer: row.singer || cat?.ministry?.name || 'Ministério',
        imageUrl: row.image_url || cat?.ministry?.imageUrl,
        positionSec: Number(row.position_sec || 0),
        durationSec: Math.max(
          1,
          Number(row.duration_sec || cat?.defaultDurationSec || 1)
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
      .slice(0, 3);
  }, [initialSessions, localContinueRaw, progress]);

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

  useEffect(() => {
    if (!churchModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChurchModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [churchModalOpen]);

  const handleToggleTheme = () => {
    const next: PlayerThemeMode = isDark ? 'light' : 'dark';
    try {
      localStorage.setItem(GLOBAL_THEME_STORAGE_KEY, next);
      window.dispatchEvent(new Event(GLOBAL_THEME_CHANGE_EVENT));
    } catch {
      // Ignore storage errors
    }
  };

  // Browser today midnight timestamp (null on SSR to keep hydration clean)
  const todayMidnightTs = useSyncExternalStore(
    emptySubscribe,
    () => {
      const d = new Date();
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    },
    () => null
  );

  const currentYear = useSyncExternalStore(
    emptySubscribe,
    () => new Date().getFullYear(),
    () => 2026
  );

  const getRelativeLabel = useCallback(
    (s: WorshipSession) => {
      if (todayMidnightTs === null) {
        return s.recordedDate;
      }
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

  // Featured dynamic hero sessions (up to 8 latest)
  const heroSessions = useMemo(
    () => initialSessions.slice(0, 8),
    [initialSessions]
  );

  // Infinite carousel of up to 10 songs repeating seamlessly with singer's photo as cover
  const carouselRepeatedHalf = useMemo(() => {
    const upToTen = initialSessions.slice(0, 10);
    if (upToTen.length === 0) return [];
    const targetMinCards = Math.max(upToTen.length, 12);
    const out: { item: WorshipSession; key: string }[] = [];
    let loopIdx = 0;
    while (out.length < targetMinCards) {
      for (let i = 0; i < upToTen.length; i++) {
        out.push({
          item: upToTen[i],
          key: `c-${loopIdx}-${upToTen[i].id}`,
        });
      }
      loopIdx++;
    }
    return out;
  }, [initialSessions]);

  // 5 requested categories + remaining items list below
  const categorized = useMemo(() => {
    const lastWeek: WorshipSession[] = [];
    const classics: WorshipSession[] = [];
    const contemporary: WorshipSession[] = [];
    const harpa: WorshipSession[] = [];
    const animated: WorshipSession[] = [];
    const matchedIds = new Set<string>();

    for (const session of initialSessions) {
      const dateStr =
        session.recordedIsoDate || session.recordedDate || session.createdAt;
      if (
        todayMidnightTs !== null &&
        isWithinLastWeek(dateStr, todayMidnightTs)
      ) {
        lastWeek.push(session);
        matchedIds.add(session.id);
      }

      const bucket = classifyWorshipStyle(session.styleCategory.name);
      if (bucket === 'classic') {
        classics.push(session);
        matchedIds.add(session.id);
      } else if (bucket === 'contemporary') {
        contemporary.push(session);
        matchedIds.add(session.id);
      } else if (bucket === 'harpa') {
        harpa.push(session);
        matchedIds.add(session.id);
      } else if (bucket === 'animated') {
        animated.push(session);
        matchedIds.add(session.id);
      }
    }

    const others = initialSessions.filter((s) => !matchedIds.has(s.id));

    return {
      lastWeek,
      classics,
      contemporary,
      harpa,
      animated,
      others,
    };
  }, [initialSessions, todayMidnightTs]);

  const visibleCategoryNav = useMemo(() => {
    const list: { id: string; label: string; footerLabel: string }[] = [];
    if (categorized.lastWeek.length > 0) {
      list.push({
        id: 'ultima-semana',
        label: 'Última Semana',
        footerLabel: 'Última Semana',
      });
    }
    if (categorized.classics.length > 0) {
      list.push({
        id: 'classicos',
        label: 'Clássicos',
        footerLabel: 'Clássicos Inesquecíveis',
      });
    }
    if (categorized.contemporary.length > 0) {
      list.push({
        id: 'contemporaneos',
        label: 'Contemporâneos',
        footerLabel: 'Contemporâneos',
      });
    }
    if (categorized.harpa.length > 0) {
      list.push({
        id: 'harpa-crista',
        label: 'Harpa Cristã',
        footerLabel: 'Harpa Cristã',
      });
    }
    if (categorized.animated.length > 0) {
      list.push({
        id: 'animados',
        label: 'Animados',
        footerLabel: 'Animados',
      });
    }
    if (categorized.others.length > 0) {
      list.push({
        id: 'outros-louvores',
        label: 'Acervo Geral',
        footerLabel: 'Acervo Geral',
      });
    }
    return list;
  }, [categorized]);

  return (
    <div
      className={`${
        isDark ? 'dark' : ''
      } min-h-screen flex flex-col bg-surface dark:bg-[#0F0D0C] text-on-surface dark:text-[#F5F1ED] transition-colors`}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-40 pt-safe bg-white/95 dark:bg-[#12100E]/95 backdrop-blur-md border-b border-outline/50 dark:border-[#2A2420] transition-colors">
        <div className="h-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
          >
            <ChurchLogoBadge sizeClass="w-10 h-10" />
            <div className="flex flex-col leading-none">
              <span className="font-display text-[20px] sm:text-[22px] tracking-wide uppercase text-on-surface dark:text-[#F5F1ED] flex items-center gap-1">
                <span className="text-secondary dark:text-[#E85D24]">REC</span>
                <span>Music</span>
              </span>
              <span className="font-sans text-[10px] font-medium text-on-surface-variant dark:text-[#A69D95] tracking-tight hidden sm:block">
                Igreja Reviver Em Cristo
              </span>
            </div>
          </Link>

          <nav
            aria-label="Categorias de louvor"
            className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-on-surface-variant dark:text-[#A69D95]"
          >
            {visibleCategoryNav.map((cat) => (
              <a
                key={cat.id}
                href={`#${cat.id}`}
                className="hover:text-on-surface dark:hover:text-[#F5F1ED] transition-colors whitespace-nowrap shrink-0"
              >
                {cat.label}
              </a>
            ))}
          </nav>

          {/* Ações à direita: Ícone Igreja + Alternador Modo Claro/Escuro */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setChurchModalOpen(true)}
              aria-label="Sobre a Igreja Reviver Em Cristo"
              title="Igreja Reviver Em Cristo"
              className="w-10 h-10 rounded-full bg-surface-container-low dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] text-secondary dark:text-[#E85D24] flex items-center justify-center hover:bg-surface-container dark:hover:bg-[#221D1A] transition-colors cursor-pointer shrink-0"
            >
              <Church className="w-4 h-4" strokeWidth={2} />
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="h-10 px-3 sm:px-3.5 rounded-full bg-surface-container-low dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] text-[12px] font-semibold flex items-center gap-2 hover:bg-surface-container dark:hover:bg-[#221D1A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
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

      <main className="flex-1 flex flex-col gap-10 pb-16">
        {/* HERO SPOTLIGHT DINÂMICO (MUDA A CADA 15s) */}
        {heroSessions.length > 0 && (
          <HeroSpotlight
            sessions={heroSessions}
            getRelativeLabel={getRelativeLabel}
            isUserSignedIn={true}
            favoriteSlugs={favoriteSlugs}
            onToggleFavorite={(target, cur) =>
              void handleToggleHeroFav(target, cur)
            }
            onRequireAuth={() => {}}
            onPlaySession={(target) => handlePlayFromCard(target)}
          />
        )}

        {/* CONTINUAR DE ONDE PAROU (LOGO APÓS O HERO) */}
        {continueListeningItems.length > 0 && (
          <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full flex flex-col gap-3.5 pt-1">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-[22px] sm:text-[26px] leading-tight tracking-wide uppercase text-on-surface dark:text-[#F5F1ED] flex items-center gap-2">
                  <Clock className="w-5 h-5 text-secondary dark:text-[#E85D24]" />
                  <span>Continuar de Onde Parou</span>
                </h2>
                <p className="font-sans text-[12px] sm:text-[13px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
                  Toque para retomar exatamente no minuto em que você pausou
                </p>
              </div>
              <Link
                href="/conta"
                className="font-condensed text-[11px] uppercase tracking-widest font-bold text-secondary dark:text-[#E85D24] hover:underline shrink-0"
              >
                Ver conta
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {continueListeningItems.map((item) => {
                const norm = normalizeListeningPosition(
                  item.positionSec,
                  item.durationSec
                );
                const pct = norm.completed ? 100 : Math.max(4, norm.percent);
                const resumeHref = norm.completed
                  ? `/p/${item.slug}?autoplay=1&queue=fresh`
                  : `/p/${item.slug}?t=${Math.floor(norm.positionSec)}&autoplay=1&queue=fresh`;
                const matchedSession = sessionMap.get(item.slug);
                return (
                  <Link
                    key={`resume-${item.slug}`}
                    href={resumeHref}
                    onClick={() => {
                      if (matchedSession) {
                        handlePlayFromCard(
                          matchedSession,
                          norm.completed ? 0 : Math.floor(norm.positionSec)
                        );
                      }
                    }}
                    className="group rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] p-3 flex items-center gap-3.5 hover:border-secondary dark:hover:border-[#E85D24] shadow-xs transition-all"
                  >
                    <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-[#191614] shrink-0">
                      <SingerCoverImage
                        src={item.imageUrl}
                        alt={item.title}
                        singerName={item.singer}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full bg-white/95 text-[#1A1817] flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                          <Play className="w-3.5 h-3.5 fill-[#1A1817] ml-0.5" />
                        </div>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                      <h3 className="font-sans text-[14px] font-bold text-on-surface dark:text-[#F5F1ED] truncate group-hover:text-secondary dark:group-hover:text-[#E85D24] transition-colors">
                        {item.title}
                      </h3>
                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-on-surface-variant dark:text-[#A69D95]">
                        <span className="truncate">{item.singer}</span>
                        <span className="font-condensed font-bold text-secondary dark:text-[#FF8A5B] tabular-nums shrink-0">
                          {norm.completed
                            ? `100% · ${formatTime(norm.durationSec)}`
                            : `${formatTime(norm.positionSec)} / ${formatTime(norm.durationSec)}`}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-surface-container dark:bg-[#2A2420] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-secondary dark:bg-[#E85D24]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* CARROSSEL INFINITO DESTACADO (EM ALTA NO ALTAR) */}
        {carouselRepeatedHalf.length > 0 && (
          <section className="flex flex-col gap-3.5 py-5 bg-gradient-to-b from-[#FFF1E8] via-[#FAF7F5] to-transparent dark:from-[#1D130D] dark:via-[#120F0D] dark:to-transparent border-y border-secondary/15 dark:border-[#E85D24]/20">
            <div className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-[23px] sm:text-[28px] leading-tight tracking-wide uppercase text-[#B83B0A] dark:text-[#FF8552] flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#D94E18] dark:text-[#FF8552]" />
                  <span>Em Alta no Altar</span>
                </h2>
                <p className="font-sans text-[12px] sm:text-[13px] text-[#7C3A1D]/85 dark:text-[#D9B6A3] mt-0.5">
                  Toque em qualquer capa para abrir o player completo com letras e onda sonora
                </p>
              </div>
              <span className="font-condensed text-[11px] uppercase tracking-widest text-[#B83B0A] dark:text-[#FF8552] font-bold shrink-0">
                Top {Math.min(10, initialSessions.length)}
              </span>
            </div>

            <div className="relative w-full overflow-hidden py-1">
              <motion.div
                className="flex w-max will-change-transform"
                animate={{ x: ['0%', '-50%'] }}
                transition={{
                  x: {
                    repeat: Infinity,
                    repeatType: 'loop',
                    duration: Math.max(26, carouselRepeatedHalf.length * 2.6),
                    ease: 'linear',
                  },
                }}
              >
                <div className="flex shrink-0 gap-4 pr-4">
                  {carouselRepeatedHalf.map(({ item, key }) => (
                    <WorshipCoverCard
                      key={`half1-${key}`}
                      session={item}
                      relativeLabel={getRelativeLabel(item)}
                      onPlaySession={(target) => handlePlayFromCard(target)}
                    />
                  ))}
                </div>
                <div className="flex shrink-0 gap-4 pr-4" aria-hidden="true">
                  {carouselRepeatedHalf.map(({ item, key }) => (
                    <WorshipCoverCard
                      key={`half2-${key}`}
                      session={item}
                      relativeLabel={getRelativeLabel(item)}
                      onPlaySession={(target) => handlePlayFromCard(target)}
                    />
                  ))}
                </div>
              </motion.div>
            </div>
          </section>
        )}

        {/* CATEGORIAS (OCULTAS AUTOMATICAMENTE SE ESTIVEREM VAZIAS) */}
        <CategoryRail
          id="ultima-semana"
          title="Louvor da Última Semana"
          subtitle="Ministrações publicadas nos últimos 7 dias conforme o calendário de hoje"
          items={categorized.lastWeek}
          getRelativeLabel={getRelativeLabel}
          onPlaySession={(target) => handlePlayFromCard(target)}
        />

        <CategoryRail
          id="classicos"
          title="Clássicos Inesquecíveis"
          subtitle="Hinos e louvores clássicos que atravessam gerações"
          items={categorized.classics}
          getRelativeLabel={getRelativeLabel}
          onPlaySession={(target) => handlePlayFromCard(target)}
        />

        <CategoryRail
          id="contemporaneos"
          title="Contemporâneos"
          subtitle="Adoração congregacional e arranjos atuais gravados ao vivo"
          items={categorized.contemporary}
          getRelativeLabel={getRelativeLabel}
          onPlaySession={(target) => handlePlayFromCard(target)}
        />

        <CategoryRail
          id="harpa-crista"
          title="Harpa Cristã"
          subtitle="Os grandes hinos da Harpa Cristã ministrados pela igreja"
          items={categorized.harpa}
          getRelativeLabel={getRelativeLabel}
          onPlaySession={(target) => handlePlayFromCard(target)}
        />

        <CategoryRail
          id="animados"
          title="Animados"
          subtitle="Louvores de júbilo, celebração e alegria no Espírito"
          items={categorized.animated}
          getRelativeLabel={getRelativeLabel}
          onPlaySession={(target) => handlePlayFromCard(target)}
        />

        {/* LISTA DO ACERVO GERAL (OCULTA SE VAZIA) */}
        {categorized.others.length > 0 && (
          <section
            id="outros-louvores"
            className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full flex flex-col gap-4 pt-2 scroll-mt-20"
          >
            <div className="flex items-end justify-between gap-4 border-t border-outline/50 dark:border-[#2A2420] pt-8">
              <div>
                <h2 className="font-display text-[22px] sm:text-[26px] leading-tight tracking-wide uppercase text-on-surface dark:text-[#F5F1ED]">
                  Outros Louvores &amp; Acervo Geral
                </h2>
                <p className="font-sans text-[12px] sm:text-[13px] text-on-surface-variant dark:text-[#A69D95] mt-0.5">
                  Ministrações e estilos adicionais disponíveis para ouvir agora
                </p>
              </div>
              <span className="font-condensed text-[12px] uppercase tracking-widest font-bold text-secondary dark:text-[#E85D24] shrink-0 tabular-nums">
                {categorized.others.length}{' '}
                {categorized.others.length === 1 ? 'louvor' : 'louvores'}
              </span>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#191614] border border-outline/60 dark:border-[#2C2622] overflow-hidden divide-y divide-outline/40 dark:divide-[#2C2622]">
              {categorized.others.map((session, idx) => {
                const href = withAutoplayHref(session.href, session.slug);
                const title = session.titleParts.join(' + ');
                return (
                  <Link
                    key={session.id}
                    href={href}
                    onClick={() => handlePlayFromCard(session)}
                    className="group flex items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 hover:bg-surface-container-low/60 dark:hover:bg-[#221D1A] transition-colors"
                  >
                    <span className="font-condensed text-[13px] font-bold text-on-surface-variant dark:text-[#A69D95] w-6 text-center tabular-nums shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#191614] border border-outline/40 dark:border-[#2C2622] shrink-0">
                      <SingerCoverImage
                        src={session.ministry.imageUrl}
                        alt={session.ministry.name}
                        singerName={session.ministry.name}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <h3 className="font-sans text-[14px] sm:text-[15px] font-semibold text-on-surface dark:text-[#F5F1ED] group-hover:text-secondary dark:group-hover:text-[#E85D24] transition-colors truncate">
                        {title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-on-surface-variant dark:text-[#A69D95]">
                        <span className="font-medium text-on-surface/85 dark:text-[#D9D1C9] truncate">
                          {session.ministry.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{session.styleCategory.name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getRelativeLabel(session)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline-flex items-center gap-1 font-condensed text-[12px] text-on-surface-variant dark:text-[#A69D95] tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-secondary dark:text-[#E85D24]" />
                        {formatTime(session.defaultDurationSec)}
                      </span>
                      <div className="w-10 h-10 rounded-full bg-surface-container-low dark:bg-[#221D1A] border border-outline/50 dark:border-[#2C2622] flex items-center justify-center text-on-surface dark:text-[#F5F1ED] group-hover:bg-secondary dark:group-hover:bg-[#D94E18] group-hover:text-white group-hover:border-transparent transition-colors">
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* FOOTER COMPLETO & REFINADO (com folga extra abaixo para o menu + mini player) */}
      <footer className="bg-white dark:bg-[#141110] border-t border-outline/60 dark:border-[#2A2420] pb-40 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            {/* Coluna 1: Identidade da Igreja & REC Music */}
            <div className="md:col-span-5 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <ChurchLogoBadge sizeClass="w-12 h-12" />
                <div>
                  <div className="font-display text-[22px] leading-none tracking-wide uppercase text-on-surface dark:text-[#F5F1ED]">
                    <span className="text-secondary dark:text-[#E85D24]">REC</span>{' '}
                    Music
                  </div>
                  <p className="font-sans text-[12px] font-semibold text-on-surface dark:text-[#F5F1ED] mt-1">
                    Igreja Reviver Em Cristo
                  </p>
                </div>
              </div>

              <p className="font-sans text-[13px] text-on-surface-variant dark:text-[#A69D95] leading-relaxed max-w-md">
                Acervo oficial de ministrações de louvor e adoração gravadas ao vivo nos cultos da Igreja Reviver Em Cristo, com letras sincronizadas e player contínuo.
              </p>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-medium text-on-surface-variant dark:text-[#A69D95]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-secondary dark:text-[#E85D24] shrink-0" />
                  <span>Várias unidades · Procure a mais próxima de você</span>
                </span>
                <span aria-hidden="true">·</span>
                <a
                  href={CHURCH_INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-secondary dark:text-[#E85D24] hover:underline font-semibold"
                >
                  <Instagram className="w-3.5 h-3.5" />
                  <span>@recalagoas</span>
                </a>
              </div>
            </div>

            {/* Coluna 2: Categorias Ativas */}
            <div className="md:col-span-4 flex flex-col gap-3">
              <h3 className="font-condensed text-[12px] uppercase tracking-[0.14em] font-bold text-secondary dark:text-[#E85D24]">
                Categorias do Acervo
              </h3>
              {visibleCategoryNav.length > 0 ? (
                <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] font-sans text-on-surface-variant dark:text-[#A69D95]">
                  {visibleCategoryNav.map((cat) => (
                    <li key={`foot-${cat.id}`}>
                      <a
                        href={`#${cat.id}`}
                        className="hover:text-secondary dark:hover:text-[#E85D24] transition-colors"
                      >
                        {cat.footerLabel}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] font-sans text-on-surface-variant dark:text-[#A69D95]">
                  Use a aba Busca para explorar por calendário, voz ou estilo.
                </p>
              )}
            </div>

            {/* Coluna 3: Comunidade & Redes Sociais */}
            <div className="md:col-span-3 flex flex-col gap-3">
              <h3 className="font-condensed text-[12px] uppercase tracking-[0.14em] font-bold text-secondary dark:text-[#E85D24]">
                Igreja &amp; Comunidade
              </h3>

              <div className="flex flex-col gap-2">
                <a
                  href={CHURCH_INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 px-4 rounded-xl bg-surface-container-low dark:bg-[#1E1A17] border border-outline/60 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] text-[12px] font-semibold inline-flex items-center justify-between gap-2 hover:border-secondary dark:hover:border-[#E85D24] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Instagram className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                    <span>@recalagoas</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-on-surface-variant dark:text-[#A69D95]" />
                </a>

                <button
                  type="button"
                  onClick={() => setChurchModalOpen(true)}
                  className="h-10 px-4 rounded-xl bg-surface-container-low dark:bg-[#1E1A17] border border-outline/60 dark:border-[#2C2622] text-on-surface dark:text-[#F5F1ED] text-[12px] font-semibold inline-flex items-center justify-between gap-2 hover:border-secondary dark:hover:border-[#E85D24] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Church className="w-4 h-4 text-secondary dark:text-[#E85D24]" />
                    <span>Conhecer a Igreja</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-on-surface-variant dark:text-[#A69D95]" />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-outline/40 dark:border-[#26201D] flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-on-surface-variant dark:text-[#A69D95]">
            <span>
              © {currentYear} Igreja Reviver Em Cristo · REC Music
            </span>
            <span className="tabular-nums">
              {initialSessions.length}{' '}
              {initialSessions.length === 1
                ? 'louvor publicado no catálogo'
                : 'louvores publicados no catálogo'}
            </span>
          </div>
        </div>
      </footer>

      {/* MODAL DA IGREJA REVIVER EM CRISTO */}
      {churchModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="church-modal-title"
          onClick={() => setChurchModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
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
                    id="church-modal-title"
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
                A <strong className="text-on-surface dark:text-[#F5F1ED]">Igreja Reviver Em Cristo</strong> é uma comunidade cristã dedicada à adoração genuína, ao ensino da Palavra e ao avivamento, presente em várias unidades.
              </p>
              <p>
                O <strong className="text-on-surface dark:text-[#F5F1ED]">REC Music</strong> reúne os momentos de louvor capturados ao vivo em nossos cultos para que toda a igreja possa reviver cada canção, acompanhar as letras e continuar adorando ao longo da semana.
              </p>

              <div className="flex items-center gap-2 text-[12px] font-medium text-on-surface dark:text-[#F5F1ED] bg-surface-container-low dark:bg-[#221D1A] rounded-xl px-3.5 py-2.5 border border-outline/40 dark:border-[#2C2622]">
                <MapPin className="w-4 h-4 text-secondary dark:text-[#E85D24] shrink-0" />
                <span>Várias unidades — procure a igreja mais próxima de você pelo nosso Instagram</span>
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
          </div>
        </div>
      )}
    </div>
  );
}
